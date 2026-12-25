// A real AST-based patcher for fried.js apps -- no hand-rolled grammar,
// just acorn (a standard JS parser) to find the exact node a patch targets
// and magic-string to rewrite only that byte range, leaving everything
// else in the file untouched (comments, formatting, unrelated code).
//
// Addressing relies entirely on the two conventions fried.js's API
// encourages: action(name, fn) and ui(tag, {key, ...}, children). A patch
// never has to parse or understand the surrounding code, it just finds
// the one call site with a matching name/key.
import { parse, parseExpressionAt } from "acorn";
import * as walk from "acorn-walk";
import MagicString from "magic-string";
import { appendFriction } from "./friction-log.mjs";

export class PatchError extends Error {}

const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// -- Diagnostics -----------------------------------------------------------
// A patch that fails to find its target is the single most common way an
// AI (or a person) burns a retry on this codebase: the name was close but
// not exact, or just wrong, and "not found" alone gives nothing to correct
// from. Every lookup failure below is enriched with a "nearest:" suggestion
// computed from the names that actually exist at that lookup's scope --
// not a global search, since "nearest key in the whole file" is a worse
// answer than "nearest key among this element's actual children" when
// that's the scope of the lookup that failed.

/** Plain Levenshtein edit distance -- short identifiers only, so the
 * classic O(n*m) DP table is plenty fast and doesn't need a dependency. */
function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

/** Up to `limit` candidates closest to `target` by edit distance, dropping
 * anything so far off it'd be a misleading guess rather than a real typo
 * (the cutoff scales with word length: "cart" -> "wharf" is 3 edits on a
 * 4-letter word and should never be suggested; "checkoutButton" -> a
 * 3-edit typo on a 14-letter word plausibly still is one). */
function nearestMatches(target, candidates, limit = 3) {
  const pool = [...new Set(candidates)].filter((c) => c !== target);
  const maxDistance = Math.max(2, Math.floor(target.length / 2));
  return pool
    .map((c) => ({ c, d: editDistance(target, c) }))
    .filter(({ d }) => d <= maxDistance)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map(({ c }) => c);
}

/** Formats the optional "-- nearest: ..." suffix for an error message;
 * returns "" (not appended) when there's nothing close enough to suggest,
 * so a genuinely-empty scope doesn't produce a confusing empty suggestion. */
function suggestSuffix(target, candidates) {
  const near = nearestMatches(target, candidates);
  return near.length ? ` -- nearest: ${near.map((n) => JSON.stringify(n)).join(", ")}` : "";
}

/** Every static-literal ui(...) key anywhere in the file, for the
 * "nearest key" suggestion when a key lookup fails file-wide. */
function allStaticKeys(ast) {
  const keys = [];
  walk.simple(ast, {
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "ui") return;
      const propsArg = node.arguments[1];
      const keyProp = propsArg?.type === "ObjectExpression"
        ? propsArg.properties.find((p) => p.type === "Property" && p.key.type === "Identifier" && p.key.name === "key")
        : null;
      if (keyProp?.value.type === "Literal" && typeof keyProp.value.value === "string") keys.push(keyProp.value.value);
    },
  });
  return keys;
}

/** Every child of an inline children array literal, as a suggestable
 * string -- a literal value as-is, a nested ui(...)'s own key prefixed so
 * it reads unambiguously in a suggestion list. */
function childCandidateLabels(childrenArg) {
  const labels = [];
  for (const el of childrenArg.elements) {
    if (!el) continue;
    if (el.type === "Literal" && typeof el.value === "string") labels.push(el.value);
    else if (el.type === "CallExpression" && el.callee.type === "Identifier" && el.callee.name === "ui") {
      const propsArg = el.arguments[1];
      const keyProp = propsArg?.type === "ObjectExpression"
        ? propsArg.properties.find((p) => p.type === "Property" && p.key.type === "Identifier" && p.key.name === "key" && p.value.type === "Literal")
        : null;
      if (keyProp) labels.push(String(keyProp.value.value));
    }
  }
  return labels;
}

/** Every top-level `const`/`let`/`var` name and function-declaration name,
 * for addStatementAfter/removeStatement's "nearest name" suggestion. */
function topLevelNames(ast) {
  const names = [];
  for (const node of ast.body) {
    if (node.type === "FunctionDeclaration" && node.id) names.push(node.id.name);
    else if (node.type === "VariableDeclaration") {
      for (const d of node.declarations) if (d.id.type === "Identifier") names.push(d.id.name);
    }
  }
  return names;
}

/** Every distinct identifier name that's actually declared or referenced
 * anywhere in the file (not just top-level), for renameSymbol's "nearest
 * name" suggestion -- a typo'd rename target is just as likely to be a
 * local or a parameter as a top-level const. */
function allIdentifierNames(ast) {
  const names = new Set();
  walk.ancestor(ast, {
    Identifier(node) { names.add(node.name); },
    VariablePattern(node) { names.add(node.name); },
  });
  return [...names];
}

/** Object property keys like "data-testid" or "aria-label" aren't valid bare
 * identifiers — used to decide whether a prop name needs quoting when
 * inserted, and to match either form when looking one up. */
function propKeyMatches(propKey, name) {
  if (propKey.type === "Identifier") return propKey.name === name;
  if (propKey.type === "Literal") return propKey.value === name;
  return false;
}

function parseSource(source) {
  return parse(source, { ecmaVersion: "latest", sourceType: "module" });
}

/** Every `ui(tag, {key: "...", ...}, children)` call site, by key, within
 * `scopeNode` (an AST node to walk from -- the whole Program by default, or
 * a single function's node when a lookup is scoped `within` it). Scoping
 * matters once an app has more than one `.map()` render template: two
 * different templates each naturally reusing a readable per-slot key like
 * "label" for their own wrapper's child is completely normal, but an
 * unscoped file-wide lookup can only ever return one of them (whichever
 * comes last in source order), silently landing a patch meant for one
 * template onto the other's identically-keyed element -- see `within` on
 * the exported ops below and known-limitations.md. */
function findUiCallsByKey(scopeNode) {
  const found = new Map();
  walk.simple(scopeNode, {
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "ui") return;
      const propsArg = node.arguments[1];
      if (!propsArg || propsArg.type !== "ObjectExpression") return;
      const keyProp = propsArg.properties.find(
        (p) => p.type === "Property" && p.key.type === "Identifier" && p.key.name === "key" && p.value.type === "Literal"
      );
      if (keyProp) found.set(keyProp.value.value, node);
    },
  });
  return found;
}

/** Finds a top-level `function name(...) {...}` declaration, bare or
 * `export`ed -- the same lookup `replaceFunction` already did inline, now
 * shared with the template-addressing ops below (both need "find the named
 * top-level function", not just "replace its whole body"). */
function findFunctionDecl(ast, name) {
  let target = null;
  for (const node of ast.body) {
    const decl = node.type === "ExportNamedDeclaration" ? node.declaration : node;
    if (decl && decl.type === "FunctionDeclaration" && decl.id && decl.id.name === name) {
      target = decl;
    }
  }
  return target;
}

function requireFunctionDecl(ast, name) {
  const fn = findFunctionDecl(ast, name);
  if (!fn) {
    throw new PatchError(`no top-level function declaration named "${name}" found${suggestSuffix(name, topLevelNames(ast))}`);
  }
  return fn;
}

/** Resolves the AST subtree a key lookup should search: the whole file, or
 * (when `within` is given) just the named top-level function's body -- see
 * findUiCallsByKey's comment for why this scoping exists. */
function resolveScope(ast, within) {
  return within ? requireFunctionDecl(ast, within) : ast;
}

function requireUiNode(ast, key, within) {
  const scope = resolveScope(ast, within);
  const node = findUiCallsByKey(scope).get(key);
  if (!node) {
    const scopeDesc = within ? ` within function "${within}"` : "";
    throw new PatchError(`no ui(...) call found with key "${key}"${scopeDesc}${suggestSuffix(key, allStaticKeys(scope))}`);
  }
  return node;
}

/**
 * Finds the single `ui(...)` call a `.map()`-style render template
 * function returns -- the "blueprint" a repeated list item is stamped
 * from. Its own wrapper necessarily has a *dynamic* key (`key: "item-" +
 * it.id`, needed by the runtime reconciler to track identity per rendered
 * instance), which is exactly why it's invisible to `requireUiNode`'s
 * static-literal-key lookup, and exactly why `addTemplateChild`/
 * `setTemplateProp` below address it by the template *function's* name
 * instead -- there's only ever one of those in the source, no matter how
 * many instances it renders at runtime.
 *
 * Only recognizes the common, directly-supported shape: a top-level
 * `function name(item) { return ui(...); }` (or `{ ...; return ui(...); }`
 * with other statements before the return) whose *last* top-level return
 * in the function body is a bare `ui(...)` call. A function that builds
 * the vnode across several variables (`const el = ui(...); return el;`) or
 * doesn't return a `ui(...)` call at all throws a specific, actionable
 * error rather than guessing.
 */
function requireTemplateReturn(ast, fnName) {
  const fn = requireFunctionDecl(ast, fnName);
  if (fn.body.type !== "BlockStatement") {
    throw new PatchError(`function "${fnName}" has no block body to find a return statement in`);
  }
  const returns = fn.body.body.filter((s) => s.type === "ReturnStatement");
  if (returns.length === 0) {
    throw new PatchError(`function "${fnName}" has no return statement -- expected it to end with "return ui(...)"`);
  }
  const last = returns[returns.length - 1];
  const arg = last.argument;
  if (!arg || arg.type !== "CallExpression" || arg.callee.type !== "Identifier" || arg.callee.name !== "ui") {
    throw new PatchError(
      `function "${fnName}" doesn't return a ui(...) call directly (found ${arg ? arg.type : "nothing"}) -- ` +
      `addTemplateChild/setTemplateProp only support "return ui(...)"; for anything built up across several ` +
      `statements, edit the function directly or use replaceFunction instead`
    );
  }
  return arg;
}

// Insertions go right before a closing "}" or "]". Whether a leading
// comma is needed depends on whether the source already ends in a
// trailing comma there (a real style choice callers may or may not have
// made), not just on whether the list is non-empty -- an earlier version
// of this got that wrong and produced a double comma when the source
// already had a trailing one. Caught by the patcher's own test suite.
// Computes where and what to insert to add one more item to an existing
// object's properties or an array's elements. Two things make this fiddly
// enough to need its own function and its own tests: whether the source
// already ends in a trailing comma before the closing bracket (adding a
// leading comma unconditionally double-commas), and whether the existing
// items are laid out one per line (jamming a new one onto the closing
// bracket's line is valid JS but ugly, and staying readable is the point).
function computeInsertion(source, containerNode, items, newText) {
  const closeAt = containerNode.end - 1; // position of the closing "}" / "]"
  if (items.length === 0) {
    return { insertAt: closeAt, text: newText };
  }
  // The last item ends at its closing parenthesis, if it stands in one
  // (acorn's node ends inside it), and only a comma that is code counts, not
  // one in a comment. `code` is the rest with its comments blanked out.
  let lastEnd = items[items.length - 1].end;
  const code = source.slice(lastEnd, closeAt).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));
  const paren = code.lastIndexOf(")") + 1;
  lastEnd += paren;
  const between = source.slice(lastEnd, closeAt);
  const commaMatch = code.slice(paren).match(/,/);
  const multiline = /\n/.test(between);
  let indent = "";
  if (multiline) {
    const lineStart = source.lastIndexOf("\n", items[items.length - 1].start) + 1;
    // (Its line's own white space: an earlier item on that line isn't indent.)
    indent = /^\s*/.exec(source.slice(lineStart, items[items.length - 1].start))[0];
  }
  if (commaMatch) {
    // A trailing comma already separates the last item from the closing
    // bracket -- insert right after it, so that existing comma/whitespace
    // leading into the bracket is left exactly as it was.
    const insertAt = lastEnd + commaMatch.index + 1;
    const text = multiline ? `\n${indent}${newText},` : ` ${newText},`;
    return { insertAt, text };
  }
  const text = multiline ? `,\n${indent}${newText}` : `, ${newText}`;
  return { insertAt: lastEnd, text };
}

// A property's new value. `{ onclick }` is its name and its value at once, so
// writing over the value alone would rename the prop.
function setExisting(ms, property, propName, newValueSource) {
  if (property.shorthand) ms.overwrite(property.start, property.end, `${propName}: ${newValueSource}`);
  else ms.overwrite(property.value.start, property.value.end, newValueSource);
}

// Children given by reference, with one more after them. A list is spread; a
// single text or ui(...) can't be (a string would come out a letter at a
// time, a node isn't iterable), so it goes in as it is.
function oneMoreChild(source, childrenArg, newChildSource) {
  const text = source.slice(childrenArg.start, childrenArg.end);
  const single = childrenArg.type === "Literal" || childrenArg.type === "TemplateLiteral" ||
    (childrenArg.type === "CallExpression" && childrenArg.callee.type === "Identifier" && childrenArg.callee.name === "ui");
  return single ? `[${text}, ${newChildSource}]` : `[...(${text}), ${newChildSource}]`;
}

/** Sets (or adds) a prop on the ui(...) call with the given key. `within`
 * (optional) scopes the key lookup to a single named top-level function --
 * pass the template function's name when the same key string is used by
 * more than one `.map()` render template and an unscoped lookup would be
 * ambiguous (see findUiCallsByKey's comment and known-limitations.md). */
function setProp(source, key, propName, newValueSource, within) {
  const ast = parseSource(source);
  const node = requireUiNode(ast, key, within);
  const propsArg = node.arguments[1];
  const existing = propsArg.properties.find(
    (p) => p.type === "Property" && propKeyMatches(p.key, propName)
  );
  const ms = new MagicString(source);
  if (existing) {
    setExisting(ms, existing, propName, newValueSource);
  } else {
    const keySource = IDENTIFIER_RE.test(propName) ? propName : JSON.stringify(propName);
    const { insertAt, text } = computeInsertion(source, propsArg, propsArg.properties, `${keySource}: ${newValueSource}`);
    ms.appendLeft(insertAt, text);
  }
  return ms.toString();
}

/**
 * Turns an actual JS *value* into source text safe to splice in as a
 * `ui(...)` prop -- the fix for the landmine documented in
 * known-limitations.md: `setProp`'s last argument is raw source text, so
 * `setProp(src, key, "data-testid", "task-toolbar")` (a plain string,
 * un-quoted) produces `data-testid: task-toolbar` in the output, which is
 * syntactically VALID JavaScript (a subtraction expression) and so passes
 * `validate()` silently, only breaking at runtime. This happened for real,
 * twice, while building the token-efficiency benchmark.
 *
 * A function can't be safely round-tripped this way (there's no data
 * representation of a closure) -- pass its source text to `setProp`
 * directly instead, same as before. Everything else a `ui(...)` prop
 * actually takes at runtime (a string, number, boolean, null, or a plain
 * array/object of those) serializes unambiguously.
 */
function serializeDataValue(value) {
  if (typeof value === "function") {
    throw new PatchError(`can't serialize a function as a data value -- pass its source text to setProp/setTemplateProp instead, e.g. setProp(source, key, "onclick", "() => doThing()")`);
  }
  if (typeof value === "bigint") {
    throw new PatchError(`can't serialize a BigInt as a data value -- pass its source text (e.g. "${value}n") to setProp/setTemplateProp instead`);
  }
  if (typeof value === "symbol") {
    throw new PatchError(`can't serialize a Symbol as a data value -- there's no source-text form of one to splice in`);
  }
  if (value === undefined) return "undefined";
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "NaN";
    if (value === Infinity) return "Infinity";
    if (value === -Infinity) return "-Infinity";
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch (err) {
    throw new PatchError(`couldn't serialize this value as JSON (${err.message}) -- pass source text to setProp/setTemplateProp instead`);
  }
}

/**
 * Same as `setProp`, but takes an actual JS *value* (a string, number,
 * boolean, null, or plain array/object of those) instead of raw source
 * text, and serializes it correctly -- so `setPropValue(source, key,
 * "data-testid", "task-toolbar")` always does the right thing, where the
 * equivalent `setProp` call requires remembering to pass
 * `JSON.stringify("task-toolbar")` instead. Prefer this whenever the new
 * value is genuinely just data; fall back to `setProp` only when it has to
 * be an expression (a function, a reference to something in scope).
 */
function setPropValue(source, key, propName, dataValue, within) {
  return setProp(source, key, propName, serializeDataValue(dataValue), within);
}

/**
 * Replaces a literal string child of the ui(...) call with the given key.
 *
 * Handles both shapes fried.js accepts for a single static text child:
 * `ui(tag, props, ["text"])` (an inline array -- the recommended
 * convention) and the functionally-identical but previously-unreachable
 * `ui(tag, props, "text")` (a bare literal, no array at all). `addChild`
 * got the equivalent fix a while back; this closes the same gap here --
 * found while building the token-efficiency benchmark, worked around
 * there by rewriting the app source rather than fixing the patcher, now
 * actually fixed.
 *
 * `within` (optional): see setProp's doc comment -- same cross-template
 * key-collision scoping applies here.
 */
function setChildText(source, key, oldText, newText, within) {
  const ast = parseSource(source);
  const node = requireUiNode(ast, key, within);
  const childrenArg = node.arguments[2];
  const ms = new MagicString(source);

  if (childrenArg && childrenArg.type === "Literal" && childrenArg.value === oldText) {
    ms.overwrite(childrenArg.start, childrenArg.end, JSON.stringify(newText));
    return ms.toString();
  }

  if (!childrenArg || childrenArg.type !== "ArrayExpression") {
    const gotDesc = !childrenArg
      ? "no children argument at all"
      : childrenArg.type === "Literal"
        ? `a single bare literal child, ${JSON.stringify(childrenArg.value)}, which doesn't match ${JSON.stringify(oldText)}`
        : "a non-array, non-literal children expression (a variable, a .map() result, ...) -- there's no literal text in the source itself to replace";
    throw new PatchError(`ui(...) call with key "${key}" has ${gotDesc}`);
  }

  const target = childrenArg.elements.find((el) => el && el.type === "Literal" && el.value === oldText);
  if (!target) {
    const literalChildren = childrenArg.elements.filter((el) => el?.type === "Literal" && typeof el.value === "string").map((el) => el.value);
    throw new PatchError(`no literal child ${JSON.stringify(oldText)} found under key "${key}"${suggestSuffix(String(oldText), literalChildren)}`);
  }
  ms.overwrite(target.start, target.end, JSON.stringify(newText));
  return ms.toString();
}

/**
 * Appends a new child expression (given as source text) to the ui(...) call
 * with the given key.
 *
 * Found empirically (the fried-js stopwatch blind test) that an inline
 * array literal isn't the only way children get passed -- an ordinary,
 * common pattern is building the list elsewhere and passing it by
 * reference (`const rows = items.map(...); ui("div", {key}, rows)`), and a
 * .map() call has no array literal anywhere to find, only an array it
 * produces at runtime. So this no longer requires an inline array literal:
 * - if the children argument already IS one, insert into it directly
 *   (unchanged from before, keeps formatting matching the existing layout).
 * - otherwise (an identifier, a direct .map()/.filter() call, a ternary,
 *   anything), rewrite the call site itself: `<expr>` becomes
 *   `[...(<expr>), newChild]`. This works no matter how the original
 *   expression produces its array, without tracing it back to wherever it
 *   was built, and never touches code outside this one ui(...) call.
 * - if there's no third argument at all, add one.
 *
 * `within` (optional): see setProp's doc comment -- same cross-template
 * key-collision scoping applies here.
 */
function addChild(source, key, newChildSource, within) {
  const ast = parseSource(source);
  const node = requireUiNode(ast, key, within);
  const childrenArg = node.arguments[2];
  const ms = new MagicString(source);

  if (childrenArg && childrenArg.type === "ArrayExpression") {
    const { insertAt, text } = computeInsertion(source, childrenArg, childrenArg.elements, newChildSource);
    ms.appendLeft(insertAt, text);
    return ms.toString();
  }

  if (childrenArg) {
    ms.overwrite(childrenArg.start, childrenArg.end, oneMoreChild(source, childrenArg, newChildSource));
    return ms.toString();
  }

  const { insertAt, text } = computeInsertion(source, node, node.arguments, `[${newChildSource}]`);
  ms.appendLeft(insertAt, text);
  return ms.toString();
}

/** Inserts a new top-level statement right after `const <afterConstName> = ...`. */
function addStatementAfter(source, afterConstName, newStatementSource) {
  const ast = parseSource(source);
  let target = null;
  for (const node of ast.body) {
    if (
      node.type === "VariableDeclaration" &&
      node.declarations.some((d) => d.id.type === "Identifier" && d.id.name === afterConstName)
    ) {
      target = node;
    }
  }
  if (!target) {
    throw new PatchError(`no top-level const "${afterConstName}" found${suggestSuffix(afterConstName, topLevelNames(ast))}`);
  }
  const ms = new MagicString(source);
  ms.appendLeft(target.end, `\n\n${newStatementSource}`);
  return ms.toString();
}

// Shared by removeChild/removeStatement: deleting item[idx] from a
// comma-or-newline-separated list needs a range, not just the item's own
// start/end, or you leave a dangling separator behind (either a trailing
// ",\n  " orphaned after the previous item, or a leading one before the
// next). The fix that works uniformly whether the removed item is first,
// middle, or last: always delete from the item's own start up to the
// START of whatever comes next (the next item, or the container's closing
// bracket/brace if this was the last one). That consumes exactly the
// separator that *followed* this item and nothing else, which leaves
// correct formatting in all three positions -- verified by this file's
// own test suite, not just reasoned about.
function computeRemoval(source, containerEndPos, items, idx) {
  // Where the item from `from` to `itemStart` really starts: at the "(" it
  // stands in, if it does (acorn's node starts inside it).
  const opening = (from, itemStart) => {
    const code = source.slice(from, itemStart).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));
    const at = code.indexOf("(", code.lastIndexOf(",") + 1);
    return at < 0 ? itemStart : from + at;
  };
  const target = items[idx];
  const isLast = idx + 1 === items.length;
  const nextStart = isLast ? containerEndPos : opening(target.end, items[idx + 1].start);
  let start = idx > 0 && items[idx - 1] ? opening(items[idx - 1].end, target.start) : target.start;
  // (The first item has no neighbour to look back to: only a "(" right before it.)
  if (idx === 0) { const lead = /\(\s*$/.exec(source.slice(0, start)); if (lead && !/[\w$)\]]\s*$/.test(source.slice(0, lead.index))) start = lead.index; }
  if (isLast) {
    // Removing the last item leaves nothing after it to inherit the
    // indentation that used to lead into it (unlike the first/middle
    // case, where the *next* item's own leading indent naturally takes
    // over) -- so that indent would otherwise dangle between the new
    // last item's trailing comma and the closing bracket. Back up over
    // it (spaces/tabs only, stopping at the newline from the previous
    // item's own separator) so it doesn't.
    while (start > 0 && (source[start - 1] === " " || source[start - 1] === "\t")) start--;
  }
  return { start, end: nextStart };
}

/** Finds the index of a child in a ui(...) call's inline array literal,
 * matching either a literal value (string/number, like setChildText) or a
 * nested `ui(..., { key: "..." }, ...)` call by its own key. */
function findChildIndex(childrenArg, matcher) {
  return childrenArg.elements.findIndex((el) => {
    if (!el) return false;
    if (el.type === "Literal" && el.value === matcher) return true;
    if (el.type === "CallExpression" && el.callee.type === "Identifier" && el.callee.name === "ui") {
      const propsArg = el.arguments[1];
      const keyProp = propsArg?.type === "ObjectExpression"
        ? propsArg.properties.find((p) => p.type === "Property" && p.key.type === "Identifier" && p.key.name === "key" && p.value.type === "Literal")
        : null;
      if (keyProp && keyProp.value.value === matcher) return true;
    }
    return false;
  });
}

function requireChildrenArray(node, key) {
  const childrenArg = node.arguments[2];
  if (!childrenArg || childrenArg.type !== "ArrayExpression") {
    throw new PatchError(`ui(...) call with key "${key}" has no inline children array to edit`);
  }
  return childrenArg;
}

/**
 * Removes one child from the ui(...) call with the given key. `matcher` is
 * either the exact value of a literal string/number child (as passed to
 * setChildText), or the `key` of a nested ui(...) child.
 *
 * Only works when children are an inline array literal, same constraint as
 * setChildText/addChild's array-literal path -- a by-reference children
 * list (a variable, a .map() result) has no element in this file's AST to
 * remove, so there's nothing safe to do but say so.
 *
 * `within` (optional): see setProp's doc comment -- same cross-template
 * key-collision scoping applies here.
 */
function removeChild(source, key, matcher, within) {
  const ast = parseSource(source);
  const node = requireUiNode(ast, key, within);
  const childrenArg = requireChildrenArray(node, key);
  const idx = findChildIndex(childrenArg, matcher);
  if (idx === -1) {
    throw new PatchError(`no child matching ${JSON.stringify(matcher)} found under key "${key}"${suggestSuffix(String(matcher), childCandidateLabels(childrenArg))}`);
  }
  const { start, end } = computeRemoval(source, childrenArg.end - 1, childrenArg.elements, idx);
  const ms = new MagicString(source);
  ms.remove(start, end);
  return ms.toString();
}

/**
 * Replaces one child of the ui(...) call with the given key -- the same
 * lookup as removeChild (a literal value or a nested ui(...)'s key), but
 * overwrites it with new source text instead of deleting it. Unlike
 * setChildText, the replacement isn't limited to a literal string: it can
 * be any expression, including a whole new nested ui(...) call.
 *
 * `within` (optional): see setProp's doc comment -- same cross-template
 * key-collision scoping applies here.
 */
function replaceChild(source, key, matcher, newChildSource, within) {
  const ast = parseSource(source);
  const node = requireUiNode(ast, key, within);
  const childrenArg = requireChildrenArray(node, key);
  const idx = findChildIndex(childrenArg, matcher);
  if (idx === -1) {
    throw new PatchError(`no child matching ${JSON.stringify(matcher)} found under key "${key}"${suggestSuffix(String(matcher), childCandidateLabels(childrenArg))}`);
  }
  const target = childrenArg.elements[idx];
  const ms = new MagicString(source);
  ms.overwrite(target.start, target.end, newChildSource);
  return ms.toString();
}

/**
 * Removes a top-level `const <name> = ...` (or `function <name>(...) {}`)
 * statement entirely -- the delete-counterpart to addStatementAfter.
 */
function removeStatement(source, name) {
  const ast = parseSource(source);
  const idx = ast.body.findIndex((node) => {
    if (node.type === "VariableDeclaration") {
      return node.declarations.some((d) => d.id.type === "Identifier" && d.id.name === name);
    }
    if (node.type === "FunctionDeclaration") {
      return node.id?.name === name;
    }
    return false;
  });
  if (idx === -1) {
    throw new PatchError(`no top-level const or function named "${name}" found${suggestSuffix(name, topLevelNames(ast))}`);
  }
  const target = ast.body[idx];
  if (target.type === "VariableDeclaration" && target.declarations.length > 1) {
    throw new PatchError(`"${name}" is declared together with ${target.declarations.filter((d) => d.id.name !== name).map((d) => `"${d.id.name}"`).join(", ")} in one statement; give each its own, then remove it`);
  }
  let start = target.start;
  let end;
  if (idx + 1 < ast.body.length) {
    // (Up to the next statement, or to the comment that stands over it.)
    end = ast.body[idx + 1].start;
    const between = source.slice(target.end, end), note = /\/[/*]/.exec(between.replace(/^[^\n]*/, (line) => " ".repeat(line.length)));
    if (note) end = target.end + note.index;
  } else {
    // Last statement in the file: nothing after it to anchor on, so just
    // consume the statement itself plus one trailing newline (if any) so
    // removal doesn't leave a blank line at the end of the file.
    end = target.end;
    if (source[end] === "\n") end += 1;
  }
  const ms = new MagicString(source);
  ms.remove(start, end);
  return ms.toString();
}

/**
 * Replaces an entire top-level function declaration's source, body and
 * signature both, in one call. Coarser-grained than every other op here
 * on purpose: addStatementAfter/removeStatement/renameSymbol are all
 * built for small, targeted edits, but a function whose internals change
 * substantially (more than a couple of statements' worth) doesn't have a
 * clean way to express that as a handful of those -- this fills that gap
 * with "just give me the whole new function," while everything else in
 * the file (imports, other functions, ui() call sites) stays untouched.
 * Only matches a top-level `function name(...) {...}` declaration
 * (bare or `export`ed) -- not a `const name = () => {...}` arrow, which
 * has no single AST node type this could target unambiguously the same
 * way. `newFunctionSource` always starts with `function`, never `export
 * function`, even when replacing an exported one: the matched range
 * starts right after the `export` keyword (which stays put, untouched),
 * not at `export` itself.
 */
function replaceFunction(source, fnName, newFunctionSource) {
  const ast = parseSource(source);
  const target = requireFunctionDecl(ast, fnName);
  const ms = new MagicString(source);
  ms.overwrite(target.start, target.end, newFunctionSource);
  return ms.toString();
}

// -- Dynamic-template addressing --------------------------------------
//
// Everything above addresses a `ui(...)` call by a *static* key -- which,
// by design, a `.map()` render template's own wrapper never has (its key
// has to be built from the item, `"item-" + it.id`, for the runtime
// reconciler to track identity across renders). That's correct and not a
// limitation of the runtime; it did used to be a hard limitation of the
// *patcher*, though: there was no way to reach a template's own wrapper at
// all, only the already-statically-keyed children inside it (which
// requireUiNode/findUiCallsByKey already find today, since they walk the
// whole file, template function bodies included -- nothing new needed for
// that half).
//
// The fix doesn't need a new key convention. A `.map()` template function
// is already required to be a uniquely-named top-level `function` (so
// `replaceFunction` can find it) -- that name is already a perfectly good
// static, unique handle for its own wrapper, since there's exactly one
// copy of the template in *source*, however many instances it renders at
// *runtime*. addTemplateChild/setTemplateProp below just use that handle
// instead of a `key`.

/**
 * Appends a new child to a `.map()` render template's own returned
 * `ui(...)` call -- e.g. "add a delete button to every row" -- found by
 * the template *function's* name (see the comment above), not a `key`,
 * since the template's own wrapper necessarily has a dynamic one.
 *
 * Same array-literal-vs-by-reference handling as addChild (inserts
 * directly into an inline array; rewrites a by-reference expression as
 * `[...(<expr>), newChild]`; adds a third argument if there isn't one).
 */
function addTemplateChild(source, fnName, newChildSource) {
  const ast = parseSource(source);
  const node = requireTemplateReturn(ast, fnName);
  const childrenArg = node.arguments[2];
  const ms = new MagicString(source);

  if (childrenArg && childrenArg.type === "ArrayExpression") {
    const { insertAt, text } = computeInsertion(source, childrenArg, childrenArg.elements, newChildSource);
    ms.appendLeft(insertAt, text);
    return ms.toString();
  }

  if (childrenArg) {
    ms.overwrite(childrenArg.start, childrenArg.end, oneMoreChild(source, childrenArg, newChildSource));
    return ms.toString();
  }

  const { insertAt, text } = computeInsertion(source, node, node.arguments, `[${newChildSource}]`);
  ms.appendLeft(insertAt, text);
  return ms.toString();
}

/**
 * Sets (or adds) a prop on a `.map()` render template's own returned
 * `ui(...)` call -- e.g. "give every row a data-testid" or "add a class to
 * every card" -- found by the template *function's* name, same reasoning
 * as addTemplateChild above. Never touches `key` itself (refused, same as
 * renameSymbol refusing fried.js API names): the template's key expression
 * is load-bearing for the runtime reconciler, not a cosmetic prop, and
 * overwriting it here would likely just break per-item identity tracking
 * rather than do anything the caller meant.
 */
function setTemplateProp(source, fnName, propName, newValueSource) {
  if (propName === "key") {
    throw new PatchError(`refusing to set "key" via setTemplateProp -- it's the runtime's per-item identity expression, not a cosmetic prop; edit the template function directly if it genuinely needs to change`);
  }
  const ast = parseSource(source);
  const node = requireTemplateReturn(ast, fnName);
  const propsArg = node.arguments[1];
  const ms = new MagicString(source);
  const existing = propsArg?.type === "ObjectExpression"
    ? propsArg.properties.find((p) => p.type === "Property" && propKeyMatches(p.key, propName))
    : null;
  if (existing) {
    setExisting(ms, existing, propName, newValueSource);
    return ms.toString();
  }
  if (!propsArg || propsArg.type !== "ObjectExpression") {
    throw new PatchError(`function "${fnName}"'s ui(...) call has no props object literal to add "${propName}" to`);
  }
  const keySource = IDENTIFIER_RE.test(propName) ? propName : JSON.stringify(propName);
  const { insertAt, text } = computeInsertion(source, propsArg, propsArg.properties, `${keySource}: ${newValueSource}`);
  ms.appendLeft(insertAt, text);
  return ms.toString();
}

/** Same as `setTemplateProp`, but takes an actual JS *value* instead of
 * raw source text -- see `setPropValue`'s doc comment for the reasoning
 * (the same raw-source landmine applies here). */
function setTemplatePropValue(source, fnName, propName, dataValue) {
  return setTemplateProp(source, fnName, propName, serializeDataValue(dataValue));
}

// -- CSS rule addressing ------------------------------------------------
//
// css({...}) (see docs/framework-api.md) takes a plain object mapping a
// name to a CSS declaration string and returns generated class names --
// CLAUDE.md's own conventions section names "CSS rule additions" as one
// of the things to "edit directly and say so" about rather than
// force-fitting the patch API, since nothing here addressed it. It fits
// the same pattern as setProp/addTemplateChild -- find one call site,
// touch one property -- so there's no real reason it should be the one
// carve-out left. Only recognizes the common, conventional shape: a
// top-level `const <varName> = css({...})`, matching the same "top-level
// const" constraint addStatementAfter/removeStatement already have.
//
// Unlike setProp/setTemplateProp, these take a plain CSS declaration
// *string* directly rather than raw source text -- css()'s values are
// always strings, never an expression or a function, so there's no
// legitimate case for a raw-source form here, and building that
// distinction in from the start avoids ever needing setCssRule's own
// "Value" variant the way setProp needed setPropValue after the fact.

function findCssCall(ast, varName) {
  for (const node of ast.body) {
    if (node.type !== "VariableDeclaration") continue;
    for (const d of node.declarations) {
      if (
        d.id.type === "Identifier" && d.id.name === varName &&
        d.init && d.init.type === "CallExpression" &&
        d.init.callee.type === "Identifier" && d.init.callee.name === "css"
      ) {
        const arg = d.init.arguments[0];
        if (arg && arg.type === "ObjectExpression") return arg;
      }
    }
  }
  return null;
}

function requireCssCall(ast, varName) {
  const obj = findCssCall(ast, varName);
  if (!obj) {
    throw new PatchError(`no top-level "const ${varName} = css({...})" call found${suggestSuffix(varName, topLevelNames(ast))}`);
  }
  return obj;
}

function cssRuleNames(propsArg) {
  return propsArg.properties
    .filter((p) => p.type === "Property")
    .map((p) => (p.key.type === "Identifier" ? p.key.name : p.key.value));
}

/**
 * Sets (or adds) one rule's declaration string in a top-level
 * `const <varName> = css({...})` call -- e.g. `setCssRule(source,
 * "styles", "button", "padding: 8px 16px; border-radius: 4px;")`.
 * `declText` is a plain CSS declaration string, always quoted correctly;
 * there's no raw-source form of this one (see the section comment above).
 */
function setCssRule(source, varName, ruleName, declText) {
  if (typeof declText !== "string") {
    throw new PatchError(`setCssRule's declText must be a plain CSS declaration string, got ${typeof declText}`);
  }
  const ast = parseSource(source);
  const propsArg = requireCssCall(ast, varName);
  const ms = new MagicString(source);
  const existing = propsArg.properties.find((p) => p.type === "Property" && propKeyMatches(p.key, ruleName));
  if (existing) {
    ms.overwrite(existing.value.start, existing.value.end, JSON.stringify(declText));
    return ms.toString();
  }
  const keySource = IDENTIFIER_RE.test(ruleName) ? ruleName : JSON.stringify(ruleName);
  const { insertAt, text } = computeInsertion(source, propsArg, propsArg.properties, `${keySource}: ${JSON.stringify(declText)}`);
  ms.appendLeft(insertAt, text);
  return ms.toString();
}

/** Removes one rule from a top-level `const <varName> = css({...})` call --
 * the delete-counterpart to setCssRule. */
function removeCssRule(source, varName, ruleName) {
  const ast = parseSource(source);
  const propsArg = requireCssCall(ast, varName);
  const idx = propsArg.properties.findIndex((p) => p.type === "Property" && propKeyMatches(p.key, ruleName));
  if (idx === -1) {
    throw new PatchError(`no css rule "${ruleName}" found in "${varName}"${suggestSuffix(ruleName, cssRuleNames(propsArg))}`);
  }
  const { start, end } = computeRemoval(source, propsArg.end - 1, propsArg.properties, idx);
  const ms = new MagicString(source);
  ms.remove(start, end);
  return ms.toString();
}

const FRIED_RESERVED = new Set([
  "state", "action", "ui", "uid", "mount", "css", "cssVar", "onRender", "nextTick", "createDatabase",
]);

/**
 * Renames every real reference to `oldName` (a declared variable, action,
 * or function -- its declaration AND every place that reads it) to
 * `newName` throughout the file.
 *
 * Deliberately narrower than a full IDE rename, but gets its precision
 * for free from acorn-walk's own base grammar rather than from ad hoc
 * checks: acorn-walk's base visitors simply never walk into a
 * non-computed member property (`obj.oldName`) or a non-computed
 * object-literal key (`{ oldName: 1 }`) at all -- those bytes never reach
 * this function, so they can't accidentally get renamed. What it does
 * have to handle itself is that acorn-walk dispatches a *binding*
 * identifier (a `const`/`let`/`function`/parameter/destructured name)
 * through a different visitor type than an ordinary reference -- "Identifier"
 * covers uses (the right-hand side, a call argument), "VariablePattern"
 * covers declarations -- so both are registered below, or `const oldName
 * = ...` would silently be left unrenamed while every reference to it
 * changed.
 *
 * A *shorthand* property or destructured binding (`{ oldName }`) is the
 * one case where the same identifier is simultaneously the property name
 * and the variable -- renaming the variable there has to expand it to
 * `{ oldName: newName }` to keep the property name unchanged, which is
 * what the shorthand branch below does. A shorthand entry *with a default*
 * (`{ oldName = 0 }`) is refused rather than silently mishandled: the
 * identifier there sits one level deeper (inside an AssignmentPattern),
 * where renaming it in place would rename the extracted property, not
 * just the local binding -- a real ambiguity, not something to guess at.
 *
 * Refuses to rename any of fried.js's own API names (state, action, ui,
 * ...) since that would silently break every call site in the file
 * rather than the one thing actually being renamed.
 */
function renameSymbol(source, oldName, newName) {
  if (FRIED_RESERVED.has(oldName)) {
    throw new PatchError(`refusing to rename "${oldName}" -- it's a fried.js API name, not something a patch should touch`);
  }
  const ast = parseSource(source);
  const ms = new MagicString(source);
  let count = 0;

  // acorn-walk's base.ObjectPattern walks straight into a property's
  // `value` (`c(prop.value, st, "Pattern")`) without ever visiting the
  // Property node itself the way base.ObjectExpression does -- so for a
  // destructured `{ oldName }`, the Property (and its `shorthand` flag)
  // never appears in the ancestors chain at all; the identifier's
  // immediate parent is the ObjectPattern directly. This looks the
  // Property back up by searching the nearest object node's `properties`
  // for the one whose `value` is this node (the plain case) or this
  // node's immediate parent (the `{ oldName = default }` case, where the
  // value is an AssignmentPattern wrapping the identifier).
  function ownerProperty(node, parent, grandparent) {
    if (parent?.type === "Property") return parent; // object-expression shorthand: Property IS the parent
    if (parent?.type === "ObjectPattern") {
      return parent.properties.find((p) => p.type === "Property" && p.value === node) || null;
    }
    if (parent?.type === "AssignmentPattern" && grandparent?.type === "ObjectPattern") {
      return grandparent.properties.find((p) => p.type === "Property" && p.value === parent) || null;
    }
    return null;
  }

  function handle(node, ancestors) {
    if (node.name !== oldName) return;
    const parent = ancestors[ancestors.length - 2];
    const grandparent = ancestors[ancestors.length - 3];
    const owner = ownerProperty(node, parent, grandparent);

    if (owner?.shorthand) {
      if (owner.value !== node) {
        // { oldName = default }: the property's value is an
        // AssignmentPattern wrapping this identifier, not the identifier
        // itself -- renaming the local binding and renaming the
        // extracted property name are two different edits here, and
        // guessing which one is meant would be exactly the kind of
        // silent-wrong-behavior this project has been burned by before.
        throw new PatchError(
          `can't safely rename "${oldName}" -- it's a shorthand destructured property with a default value ` +
          `({ ${oldName} = ... }), where renaming the local binding and renaming the extracted property name ` +
          `are two different edits. Rewrite it to the explicit form ({ ${oldName}: localName = ... }) by hand first.`
        );
      }
      // { oldName } -- key and value are the same identifier (as a plain
      // value, or as a destructured binding). Renaming the variable has
      // to keep the property name, so expand to the explicit form.
      ms.overwrite(node.start, node.end, `${oldName}: ${newName}`);
      count++;
      return;
    }
    ms.overwrite(node.start, node.end, newName);
    count++;
  }

  walk.ancestor(ast, {
    Identifier(node, _state, ancestors) { handle(node, ancestors); },
    VariablePattern(node, _state, ancestors) { handle(node, ancestors); },
  });

  // The names in import { a } and export { a }, which acorn-walk passes over:
  // the name on the other side of the module stays, so what was one name
  // becomes two ("a as b").
  for (const node of ast.body) {
    const importing = node.type === "ImportDeclaration";
    if (!importing && !(node.type === "ExportNamedDeclaration" && !node.source)) continue;
    for (const s of node.specifiers) {
      if (s.local.name !== oldName) continue;
      const outside = importing ? s.imported : s.exported;
      if (outside && outside.start === s.local.start) ms.overwrite(s.start, s.end, importing ? `${oldName} as ${newName}` : `${newName} as ${oldName}`);
      else ms.overwrite(s.local.start, s.local.end, newName);
      count++;
    }
  }

  if (count === 0) {
    throw new PatchError(`no reference to "${oldName}" found to rename${suggestSuffix(oldName, allIdentifierNames(ast))}`);
  }
  return ms.toString();
}

// -- Server files: tool registries and rosters --------------------------
//
// addons/server/fried-tools.js declares tools as plain object literals,
// `{ <toolName>: { description, input, run } }`, usually grouped by role
// (`const master = {...}`, `const musician = {...}`) and handed to
// createToolRegistry. A tool has no ui() key, but it has a name, and the
// object holding it has a name too, so these ops address a tool by
// (toolName, group). A tool name that exists in more than one group
// (Orchestra's fried_friction is in both master and musician) is refused
// unless the group is given: unlike a UI key, an edit landing on the
// wrong role's tool silently changes what a different caller sees.

const TOOL_FIELDS = [["description"], ["input", "inputSchema"], ["run"]];

function propName(p) {
  if (p.type !== "Property" || p.computed) return null;
  return p.key.type === "Identifier" ? p.key.name : typeof p.key.value === "string" ? p.key.value : null;
}

function findProp(objNode, names) {
  return objNode.properties.find((p) => names.includes(propName(p))) || null;
}

/** A tool definition: an object literal with at least two of
 * description, input (or inputSchema) and run. */
function isToolDef(node) {
  if (!node || node.type !== "ObjectExpression") return false;
  return TOOL_FIELDS.filter((names) => findProp(node, names)).length >= 2;
}

/** The name an object literal is known by: `const X = {...}`, `X: {...}`,
 * or the registry name in `createToolRegistry("X", {...})`. */
function ownerName(node, parent) {
  if (!parent) return null;
  if (parent.type === "VariableDeclarator" && parent.init === node && parent.id.type === "Identifier") return parent.id.name;
  if (parent.type === "Property" && parent.value === node) return propName(parent);
  if (parent.type === "AssignmentExpression" && parent.right === node && parent.left.type === "Identifier") return parent.left.name;
  if (parent.type === "CallExpression" && parent.callee.type === "Identifier" && parent.callee.name === "createToolRegistry") {
    const n = parent.arguments[0];
    return n?.type === "Literal" && typeof n.value === "string" ? n.value : null;
  }
  return null;
}

/** Every object literal holding at least one tool definition, as
 * { group, node, tools: [{ name, prop }] }, in source order. */
function findToolGroups(ast) {
  const groups = [];
  walk.ancestor(ast, {
    ObjectExpression(node, _state, ancestors) {
      const tools = node.properties
        .filter((p) => propName(p) !== null && isToolDef(p.value))
        .map((p) => ({ name: propName(p), prop: p }));
      if (!tools.length) return;
      groups.push({ group: ownerName(node, ancestors[ancestors.length - 2]), node, tools });
    },
  });
  return groups.sort((a, b) => a.node.start - b.node.start);
}

/** Names passed to createToolRegistry that aren't holding a tool yet:
 * `const musician = {}` handed over as `createToolRegistry("x", { musician })`. */
function emptyRegisteredGroups(ast) {
  const registered = new Set();
  walk.simple(ast, {
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "createToolRegistry") return;
      const arg = node.arguments[1];
      if (arg?.type === "Identifier") registered.add(arg.name);
      if (arg?.type === "ObjectExpression") {
        for (const p of arg.properties) if (p.type === "Property" && p.value.type === "Identifier") registered.add(p.value.name);
      }
    },
  });
  const found = [];
  walk.simple(ast, {
    VariableDeclarator(d) {
      if (d.id.type === "Identifier" && registered.has(d.id.name) && d.init?.type === "ObjectExpression" && d.init.properties.length === 0) {
        found.push({ group: d.id.name, node: d.init, tools: [] });
      }
    },
  });
  return found;
}

function allToolGroupNames(groups) {
  return groups.map((g) => g.group).filter((g) => g !== null);
}

function requireToolGroup(groups, group) {
  const matches = groups.filter((g) => g.group === group);
  if (!matches.length) {
    throw new PatchError(`no tool registry or group "${group}" found${suggestSuffix(group, allToolGroupNames(groups))}`);
  }
  if (matches.length > 1) {
    throw new PatchError(`more than one tool group is named "${group}" in this file -- rename one, or edit it directly`);
  }
  return matches[0];
}

function requireTool(ast, toolName, withinGroup) {
  const groups = findToolGroups(ast);
  const scope = withinGroup == null ? groups : [requireToolGroup(groups, withinGroup)];
  const hits = [];
  for (const g of scope) for (const t of g.tools) if (t.name === toolName) hits.push({ ...t, group: g.group });
  if (!hits.length) {
    const candidates = scope.flatMap((g) => g.tools.map((t) => t.name));
    throw new PatchError(`no tool named "${toolName}" found${withinGroup != null ? ` in "${withinGroup}"` : ""}${suggestSuffix(toolName, candidates)}`);
  }
  if (hits.length > 1) {
    const names = [...new Set(hits.map((h) => h.group ?? "(unnamed)"))];
    if (names.length > 1) {
      throw new PatchError(`tool "${toolName}" exists in multiple groups (${names.join(", ")}) -- pass withinGroup as the 4th argument to disambiguate`);
    }
    throw new PatchError(`tool "${toolName}" is defined more than once in "${names[0]}" -- edit it directly`);
  }
  return hits[0].prop.value;
}

/** Parses `text` as exactly one JS expression; throws acorn's own error otherwise. */
function parseOneExpression(text) {
  const node = parseExpressionAt(text, 0, { ecmaVersion: "latest", sourceType: "module" });
  if (text.slice(node.end).trim() !== "") {
    throw new SyntaxError(`unexpected text after the expression at position ${node.end}`);
  }
  return node;
}

/**
 * Adds one tool to a tool group: `addTool(source, "musician", "ping",
 * "{ description: 'Reply pong', input: obj({}), run: async () => 'pong' }")`.
 * `toolDefSource` is raw source text (a tool's `run` is a function, so
 * there's no data-value form of it), checked to be an object literal with
 * description, input (or inputSchema) and run before anything is written.
 */
function addTool(source, targetGroup, toolName, toolDefSource) {
  if (typeof toolName !== "string" || !toolName) {
    throw new PatchError(`addTool's toolName must be a non-empty string, got ${typeof toolName}`);
  }
  let def = null;
  try { def = typeof toolDefSource === "string" ? parseOneExpression(toolDefSource) : null; } catch { def = null; }
  if (!def || def.type !== "ObjectExpression" || !TOOL_FIELDS.every((names) => findProp(def, names))) {
    throw new PatchError(`addTool's toolDefSource for "${toolName}" must be an object literal with description, input, and run properties`);
  }
  const ast = parseSource(source);
  const group = requireToolGroup([...findToolGroups(ast), ...emptyRegisteredGroups(ast)], targetGroup);
  if (group.node.properties.some((p) => propName(p) === toolName)) {
    throw new PatchError(`tool "${toolName}" already exists in "${targetGroup}" -- use setToolDescription, setToolInput, or replace it explicitly`);
  }
  const keySource = IDENTIFIER_RE.test(toolName) ? toolName : JSON.stringify(toolName);
  const { insertAt, text } = computeInsertion(source, group.node, group.node.properties, `${keySource}: ${toolDefSource.trim()}`);
  const ms = new MagicString(source);
  ms.appendLeft(insertAt, text);
  return ms.toString();
}

/** Replaces a tool's description with a plain string (quoted for you, like
 * setCssRule's declText). `withinGroup` is required when the tool name is
 * in more than one group. */
function setToolDescription(source, toolName, newDescription, withinGroup) {
  if (typeof newDescription !== "string" || !newDescription) {
    throw new PatchError(`setToolDescription's newDescription must be a non-empty string, got ${typeof newDescription}`);
  }
  const ast = parseSource(source);
  const def = requireTool(ast, toolName, withinGroup);
  const ms = new MagicString(source);
  const existing = findProp(def, ["description"]);
  if (existing) {
    ms.overwrite(existing.value.start, existing.value.end, JSON.stringify(newDescription));
  } else {
    const { insertAt, text } = computeInsertion(source, def, def.properties, `description: ${JSON.stringify(newDescription)}`);
    ms.appendLeft(insertAt, text);
  }
  return ms.toString();
}

/** Replaces a tool's input schema with `newInputSource`, raw source text
 * for one expression (`obj({ id: str('Task id') }, ['id'])`, or a plain
 * JSON-schema object literal). */
function setToolInput(source, toolName, newInputSource, withinGroup) {
  try {
    if (typeof newInputSource !== "string") throw new Error(`got ${typeof newInputSource}, not a string`);
    parseOneExpression(newInputSource);
  } catch (err) {
    throw new PatchError(`setToolInput's newInputSource must be a valid JS expression (${err.message})`);
  }
  const ast = parseSource(source);
  const def = requireTool(ast, toolName, withinGroup);
  const ms = new MagicString(source);
  const existing = findProp(def, ["input", "inputSchema"]);
  if (existing) {
    ms.overwrite(existing.value.start, existing.value.end, newInputSource.trim());
  } else {
    const { insertAt, text } = computeInsertion(source, def, def.properties, `input: ${newInputSource.trim()}`);
    ms.appendLeft(insertAt, text);
  }
  return ms.toString();
}

/** The value of a literal-only expression (strings, numbers, booleans,
 * null, arrays and objects of those); `undefined` for anything else. */
function staticValue(node) {
  const NOPE = undefined;
  switch (node?.type) {
    case "Literal":
      return node.regex || typeof node.value === "bigint" ? NOPE : node.value;
    case "TemplateLiteral":
      return node.expressions.length ? NOPE : node.quasis[0].value.cooked;
    case "UnaryExpression":
      if (node.operator === "-" && node.argument.type === "Literal" && typeof node.argument.value === "number") return -node.argument.value;
      return NOPE;
    case "ArrayExpression": {
      const out = [];
      for (const el of node.elements) {
        const v = staticValue(el);
        if (v === undefined) return NOPE;
        out.push(v);
      }
      return out;
    }
    case "ObjectExpression": {
      const out = {};
      for (const p of node.properties) {
        const name = propName(p);
        const v = name === null || p.kind !== "init" || p.method ? undefined : staticValue(p.value);
        if (v === undefined) return NOPE;
        out[name] = v;
      }
      return out;
    }
    default:
      return NOPE;
  }
}

/** The `agents` array: a JSON roster's `{ "agents": [...] }`, or a JS
 * module's `agents: [...]` property or `const agents = [...]`. */
function findAgentsArray(root) {
  let found = null;
  walk.simple(root, {
    Property(p) {
      if (!found && propName(p) === "agents" && p.value.type === "ArrayExpression") found = p.value;
    },
    VariableDeclarator(d) {
      if (!found && d.id.type === "Identifier" && d.id.name === "agents" && d.init?.type === "ArrayExpression") found = d.init;
    },
  });
  return found;
}

/**
 * Appends one agent to a roster's `agents` array: Orchestra's roster.json
 * (kept valid JSON) or a JS module that declares one. `agent` is a plain
 * object, or object-literal source text. Needs string id, name and kind;
 * refuses a duplicate id and a `handoff` entry naming an agent that isn't
 * in the roster.
 */
function addRosterAgent(source, agentValueOrSource) {
  const isJson = source.trimStart().startsWith("{");
  let root;
  try {
    root = isJson ? parseOneExpression(source) : parseSource(source);
  } catch (err) {
    throw new PatchError(`couldn't parse the roster source (${err.message})`);
  }
  const agents = findAgentsArray(root);
  if (!agents) throw new PatchError('no "agents" array found in source');

  let agent;
  let agentSource = null;
  if (typeof agentValueOrSource === "string") {
    let node = null;
    try { node = parseOneExpression(agentValueOrSource); } catch { node = null; }
    if (node?.type !== "ObjectExpression") {
      throw new PatchError('addRosterAgent requires an agent object with string "id", "name", and "kind" fields');
    }
    agent = staticValue(node);
    if (agent === undefined) {
      if (isJson) throw new PatchError("addRosterAgent can only add literal values (strings, numbers, booleans, null, arrays, objects) to a JSON roster");
      // A JS roster may hold expressions; only the fields checked below need to be literals.
      agent = {};
      for (const k of ["id", "name", "kind", "handoff"]) {
        const p = findProp(node, [k]);
        if (p) agent[k] = staticValue(p.value);
      }
    }
    if (!isJson) agentSource = agentValueOrSource.trim();
  } else {
    agent = agentValueOrSource;
  }
  if (!agent || typeof agent !== "object" || Array.isArray(agent) ||
      !["id", "name", "kind"].every((k) => typeof agent[k] === "string" && agent[k])) {
    throw new PatchError('addRosterAgent requires an agent object with string "id", "name", and "kind" fields');
  }
  const existingIds = agents.elements
    .map((el) => (el?.type === "ObjectExpression" ? staticValue(findProp(el, ["id"])?.value) : undefined))
    .filter((id) => typeof id === "string");
  if (existingIds.includes(agent.id)) {
    throw new PatchError(`agent with id "${agent.id}" already exists in roster (existing: ${existingIds.map((x) => JSON.stringify(x)).join(", ")})`);
  }
  if (agent.handoff !== undefined) {
    const list = Array.isArray(agent.handoff) ? agent.handoff : [agent.handoff];
    const bad = list.find((h) => typeof h !== "string" || (h !== agent.id && !existingIds.includes(h)));
    if (bad !== undefined) {
      throw new PatchError(`agent "${agent.id}" hands off to unknown agent "${bad}"${suggestSuffix(String(bad), existingIds)}`);
    }
  }

  if (agentSource === null) {
    try {
      agentSource = JSON.stringify(agent, null, 2);
    } catch (err) {
      throw new PatchError(`couldn't serialize this agent as JSON (${err.message})`);
    }
  }
  // Match the array's item indentation, so a multi-line agent lines up.
  const last = agents.elements[agents.elements.length - 1];
  const indent = last ? source.slice(source.lastIndexOf("\n", last.start) + 1, last.start) : "";
  const text = /^\s*$/.test(indent) ? agentSource.split("\n").join("\n" + indent) : agentSource;
  const insertion = computeInsertion(source, agents, agents.elements, text);
  const ms = new MagicString(source);
  ms.appendLeft(insertion.insertAt, insertion.text);
  return ms.toString();
}

const OPS = {
  setProp, setPropValue, setChildText, addChild, addStatementAfter, removeChild, replaceChild,
  removeStatement, renameSymbol, replaceFunction, addTemplateChild, setTemplateProp,
  setTemplatePropValue, setCssRule, removeCssRule, addTool, setToolDescription, setToolInput,
  addRosterAgent,
};

/**
 * Applies several patch ops in sequence, e.g.
 *   patch(source, [
 *     { op: "setProp", args: ["save", "disabled", "true"] },
 *     { op: "setChildText", args: ["save", "Save", "Saved!"] },
 *   ])
 * Each op is the same function above, just data-described instead of
 * called directly -- useful when an AI is producing a list of edits and
 * it's simpler to emit a compact op list than a sequence of function
 * calls. This is honestly just a loop, not a single coordinated AST
 * transaction: each op re-parses the previous op's output. That's the
 * simple, correct thing to do here (these files are small; re-parsing is
 * cheap) rather than something cleverer that would need every op above to
 * share one MagicString instance. Fails on the first op that throws, with
 * the step number and op name in the error, and always validates the
 * final result before returning it -- a batch that produces broken source
 * is not a successful patch.
 */
function patch(source, ops) {
  let current = source;
  ops.forEach((step, i) => {
    const fn = OPS[step.op];
    if (!fn) {
      throw new PatchError(`unknown patch op "${step.op}" (step ${i})${suggestSuffix(step.op, Object.keys(OPS))}`);
    }
    try {
      current = fn(current, ...(step.args || []));
    } catch (err) {
      throw new PatchError(`step ${i} ("${step.op}") failed: ${err.message}`);
    }
  });
  const result = validate(current);
  if (!result.ok) {
    const where = typeof result.line === "number" ? ` at line ${result.line}, column ${result.column}` : "";
    throw new PatchError(`batched patch produced invalid source${where}: ${result.error}`);
  }
  return current;
}

/**
 * Never trust a patched file without re-parsing it first. On failure,
 * returns the structured position (line/column/pos, straight off acorn's
 * own SyntaxError) alongside the message, not just a string to re-parse
 * by hand -- the message alone already has "(line:col)" baked in by
 * acorn, so `error` stays exactly that compact one-liner; `line`/`column`/
 * `pos` are there for anything (an editor jump, an AI) that wants the
 * position as data instead of parsing it back out of English text.
 */
function validate(source) {
  try {
    parseSource(source);
    return { ok: true };
  } catch (err) {
    const result = { ok: false, error: err.message };
    if (typeof err.loc?.line === "number") result.line = err.loc.line;
    if (typeof err.loc?.column === "number") result.column = err.loc.column;
    if (typeof err.pos === "number") result.pos = err.pos;
    return result;
  }
}

// -- Friction instrumentation ---------------------------------------------
// Every op above is exported through a thin wrapper. With
// FRIED_FRICTION_LOG unset (the normal case) the wrapper reads that one env
// var and calls the op: same arguments, same return value, same thrown
// error, no other code runs. With it set, each call also appends one line
// to that file through tooling/friction-log.mjs (format in
// evolution/README.md): the op, its outcome, the error message, and the
// argument SHAPE (parameter names of the arguments passed, never their
// values and never the source text). Ops called by other ops (patch's
// steps, setPropValue's setProp, patch's validate) run unwrapped, so one
// public call is one line.
//
// outcome is "ok", "failed" (threw, or validate returned ok:false), or
// "nearest-used": best effort, the call succeeded and its key/name
// argument (2nd or 3rd) is one of the "nearest:" suggestions in the error
// of the last failed call of the same op in this process within 60 s --
// i.e. the suggestion was taken. Only the last failure per op is
// remembered, in memory.

const FRICTION_PARAMS = {
  setProp: ["key", "prop", "value", "within"],
  setPropValue: ["key", "prop", "value", "within"],
  setChildText: ["key", "oldText", "newText", "within"],
  addChild: ["key", "child", "within"],
  addStatementAfter: ["afterConst", "statement"],
  removeChild: ["key", "matcher", "within"],
  replaceChild: ["key", "matcher", "child", "within"],
  removeStatement: ["name"],
  replaceFunction: ["fnName", "function"],
  addTemplateChild: ["fnName", "child"],
  setTemplateProp: ["fnName", "prop", "value"],
  setTemplatePropValue: ["fnName", "prop", "value"],
  setCssRule: ["varName", "rule", "decl"],
  removeCssRule: ["varName", "rule"],
  renameSymbol: ["oldName", "newName"],
  addTool: ["group", "toolName", "toolDef"],
  setToolDescription: ["toolName", "description", "within"],
  setToolInput: ["toolName", "input", "within"],
  addRosterAgent: ["agent"],
  patch: ["ops"],
  validate: [],
};

const NEAREST_WINDOW_MS = 60_000;
const lastFailure = new Map();

function frictionShape(op, args) {
  if (op === "patch") {
    const steps = Array.isArray(args[1]) ? args[1] : [];
    const names = steps.map((s) => (s && Object.hasOwn(OPS, s.op) ? s.op : "?"));
    return `patch(ops:${names.join(",")})`.slice(0, 300);
  }
  const names = FRICTION_PARAMS[op].filter((_, i) => args[i + 1] !== undefined);
  return `${op}(${names.join(",")})`;
}

function nearestSuggestions(message) {
  const m = /-- nearest: (.*)$/.exec(message);
  if (!m) return [];
  return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((q) => {
    try { return JSON.parse(`"${q[1]}"`); } catch { return q[1]; }
  });
}

function logFriction(file, op, args, outcome, error) {
  const env = process.env;
  appendFriction({
    consumer: env.FRIED_CONSUMER || "unknown",
    agent: env.FRIED_AGENT || "unknown",
    want: "patcher op",
    tried: frictionShape(op, args),
    error: error == null ? null : String(error).slice(0, 500),
    workaround: null,
    file: null,
    op,
    source: "patcher",
    outcome,
  }, { file });
}

function callLogged(file, op, impl, args) {
  let result;
  try {
    result = impl(...args);
  } catch (err) {
    const message = err && err.message !== undefined ? String(err.message) : String(err);
    const nearest = nearestSuggestions(message);
    if (nearest.length) lastFailure.set(op, { at: Date.now(), nearest });
    else lastFailure.delete(op);
    logFriction(file, op, args, "failed", message);
    throw err;
  }
  if (op === "validate" && result && result.ok === false) {
    logFriction(file, op, args, "failed", result.error);
    return result;
  }
  let outcome = "ok";
  const prev = lastFailure.get(op);
  if (prev) {
    lastFailure.delete(op);
    if (Date.now() - prev.at <= NEAREST_WINDOW_MS
        && [args[1], args[2]].some((a) => typeof a === "string" && prev.nearest.includes(a))) {
      outcome = "nearest-used";
    }
  }
  logFriction(file, op, args, outcome, null);
  return result;
}

function instrument(op, impl) {
  const wrapped = {
    [op](...args) {
      const file = typeof process === "undefined" ? undefined : process.env.FRIED_FRICTION_LOG;
      if (!file) return impl(...args);
      return callLogged(file, op, impl, args);
    },
  }[op];
  Object.defineProperty(wrapped, "length", { value: impl.length });
  return wrapped;
}

const setPropExport = instrument("setProp", setProp);
const setPropValueExport = instrument("setPropValue", setPropValue);
const setChildTextExport = instrument("setChildText", setChildText);
const addChildExport = instrument("addChild", addChild);
const addStatementAfterExport = instrument("addStatementAfter", addStatementAfter);
const removeChildExport = instrument("removeChild", removeChild);
const replaceChildExport = instrument("replaceChild", replaceChild);
const removeStatementExport = instrument("removeStatement", removeStatement);
const replaceFunctionExport = instrument("replaceFunction", replaceFunction);
const addTemplateChildExport = instrument("addTemplateChild", addTemplateChild);
const setTemplatePropExport = instrument("setTemplateProp", setTemplateProp);
const setTemplatePropValueExport = instrument("setTemplatePropValue", setTemplatePropValue);
const setCssRuleExport = instrument("setCssRule", setCssRule);
const removeCssRuleExport = instrument("removeCssRule", removeCssRule);
const renameSymbolExport = instrument("renameSymbol", renameSymbol);
const addToolExport = instrument("addTool", addTool);
const setToolDescriptionExport = instrument("setToolDescription", setToolDescription);
const setToolInputExport = instrument("setToolInput", setToolInput);
const addRosterAgentExport = instrument("addRosterAgent", addRosterAgent);
const patchExport = instrument("patch", patch);
const validateExport = instrument("validate", validate);

export {
  setPropExport as setProp,
  setPropValueExport as setPropValue,
  setChildTextExport as setChildText,
  addChildExport as addChild,
  addStatementAfterExport as addStatementAfter,
  removeChildExport as removeChild,
  replaceChildExport as replaceChild,
  removeStatementExport as removeStatement,
  replaceFunctionExport as replaceFunction,
  addTemplateChildExport as addTemplateChild,
  setTemplatePropExport as setTemplateProp,
  setTemplatePropValueExport as setTemplatePropValue,
  setCssRuleExport as setCssRule,
  removeCssRuleExport as removeCssRule,
  renameSymbolExport as renameSymbol,
  addToolExport as addTool,
  setToolDescriptionExport as setToolDescription,
  setToolInputExport as setToolInput,
  addRosterAgentExport as addRosterAgent,
  patchExport as patch,
  validateExport as validate,
};
