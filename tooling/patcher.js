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

// A patch that worked but may not be what was meant says so on stderr (never
// throws: the edit is made either way). Inside patch() they are held back
// until the last step, which may be the one that puts things right.
let holding = null;
function warn(message) {
  if (holding) holding.push(message); else console.warn(`fried patcher: ${message}`);
}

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
  const near = nearestMatches(String(target), candidates.map(String));
  return near.length ? ` -- nearest: ${near.map((n) => JSON.stringify(n)).join(", ")}` : "";
}

// -- Reading the source ----------------------------------------------------

const PARSE = { ecmaVersion: "latest", sourceType: "module", allowHashBang: true };

/** The file as it was handed over, before any edit. */
function parseSource(source) {
  if (typeof source !== "string") {
    throw new PatchError(`the first argument is the file's text (fs.readFileSync(path, "utf8")), got ${source === null ? "null" : typeof source}`);
  }
  if (/^[\w./\\: @~-]+\.[cm]?js$/.test(source.trim())) throw new PatchError("the first argument is the file's text, not its path: pass fs.readFileSync(path, \"utf8\")");
  try {
    return parse(source, PARSE);
  } catch (err) {
    throw Object.assign(new PatchError(`the source doesn't parse as it is, before any patch: ${err.message}. Fix that line first (validate(source) gives the position)`), { cause: err, loc: err.loc, pos: err.pos });
  }
}

const lineOf = (source, pos) => source.slice(0, pos).split("\n").length;
const isUi = (node) => node?.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === "ui";
const isFn = (node) => node?.type === "FunctionDeclaration" || node?.type === "FunctionExpression" || node?.type === "ArrowFunctionExpression";

/** The value of a string, number or `backticks` with nothing worked out in
 * them; undefined for anything else. */
function literalValue(node) {
  if (node?.type === "Literal") return node.value;
  if (node?.type === "TemplateLiteral" && !node.expressions.length) return node.quasis[0].value.cooked;
  return undefined;
}

/** Object property keys like "data-testid" or "aria-label" aren't valid bare
 * identifiers — used to decide whether a prop name needs quoting when
 * inserted, and to match either form when looking one up. */
function propKeyMatches(propKey, name) {
  if (propKey.type === "Identifier") return propKey.name === name;
  if (propKey.type === "Literal") return propKey.value === name;
  return false;
}

/** A ui(...) call's static key; undefined when it has none, or a worked-out one. */
function keyOf(node) {
  if (!isUi(node) || node.arguments[1]?.type !== "ObjectExpression") return undefined;
  const p = node.arguments[1].properties.find((x) => x.type === "Property" && !x.computed && propKeyMatches(x.key, "key"));
  return p && literalValue(p.value);
}

/** Every ui(...) call with a static key under `scope`, in the order the
 * patcher has always gone through them (an element after what is in it). */
function keyedCalls(scope) {
  const found = [];
  walk.simple(scope, { CallExpression(node) { const key = keyOf(node); if (key !== undefined && key !== null) found.push({ key, node }); } });
  return found;
}

/** The names a pattern binds: `a`, `{ a, b: c = 1 }`, `[a, ...b]`. */
function patternNames(p, out = []) {
  if (!p) return out;
  if (p.type === "Identifier") out.push(p.name);
  else if (p.type === "ObjectPattern") for (const x of p.properties) patternNames(x.type === "Property" ? x.value : x.argument, out);
  else if (p.type === "ArrayPattern") for (const x of p.elements) patternNames(x, out);
  else if (p.type === "AssignmentPattern") patternNames(p.left, out);
  else if (p.type === "RestElement") patternNames(p.argument, out);
  return out;
}

/** Every distinct identifier name declared or used anywhere in the file. */
function allIdentifierNames(ast) {
  const names = new Set();
  const add = (node) => { names.add(node.name); };
  walk.simple(ast, { Identifier: add, VariablePattern: add, ImportDeclaration(node) { for (const s of node.specifiers) names.add(s.local.name); } });
  return [...names];
}

/** Every statement that declares a name, with where it stands: `outer` is the
 * statement itself (with its `export`), `node` the declaration in it, `body`
 * the statements it is one of, `top` whether that is the file. */
function declarations(ast) {
  const found = [];
  const list = (body, top) => {
    for (const outer of body) {
      const node = /^Export(Named|Default)Declaration$/.test(outer.type) ? outer.declaration : outer;
      if (!node) continue;
      if (node.type === "ImportDeclaration") for (const s of node.specifiers) found.push({ name: s.local.name, kind: "import", outer, node, body, top });
      else if ((node.type === "FunctionDeclaration" || node.type === "ClassDeclaration") && node.id) found.push({ name: node.id.name, kind: "function", outer, node, body, top });
      else if (node.type === "VariableDeclaration") for (const d of node.declarations) for (const name of patternNames(d.id)) found.push({ name, kind: "const", outer, node, declarator: d, body, top });
    }
  };
  list(ast.body, true);
  walk.simple(ast, { BlockStatement(node) { list(node.body, false); } });
  return found;
}

const topLevelNames = (ast) => declarations(ast).filter((d) => d.top && d.kind !== "import").map((d) => d.name);

/** The one declaration of a name: the file's own, else the only one inside a
 * function. */
function requireDeclaration(source, ast, name, what, kinds = ["const", "function"]) {
  const all = declarations(ast).filter((d) => d.name === name && kinds.includes(d.kind));
  const tops = all.filter((d) => d.top), hits = tops.length ? tops : all;
  if (!hits.length) throw new PatchError(`no ${what} "${name}" found${suggestSuffix(name, topLevelNames(ast))}`);
  if (hits.length > 1) throw new PatchError(`"${name}" is declared in ${hits.length} places (lines ${hits.map((d) => lineOf(source, d.node.start)).join(", ")}) and none of them is the file's own -- edit it directly, or replaceFunction the function it is in`);
  return hits[0];
}

// -- Functions by name -------------------------------------------------------
// fried's functions come in several shapes: `function send() {}`, `const send
// = () => {}`, `const send = action("send", () => {})`, `a = { send:
// action("appSend", () => {}) }`, a tool's `run`, a route's handler; at the top
// of the file, or inside the function that builds the app. One name finds them
// all, nearest the top first.

/** The function in an expression: itself, the only one handed to a plain call
 * (action("x", fn), fresh(fn)), or a tool's run or a route's handler. */
function functionIn(node) {
  if (isFn(node)) return node;
  if (node?.type === "CallExpression" && node.callee.type === "Identifier") {
    const fns = node.arguments.filter(isFn);
    return fns.length === 1 ? fns[0] : null;
  }
  if (node?.type === "ObjectExpression") {
    const p = node.properties.find((x) => x.type === "Property" && (propKeyMatches(x.key, "run") || propKeyMatches(x.key, "handler")));
    return p ? functionIn(p.value) : null;
  }
  return null;
}

/** Every named function: { name, rank, fn, value, prop }. `value` is the
 * whole expression the name stands for (the action(...) call, say). */
function namedFunctions(ast) {
  const found = [];
  for (const d of declarations(ast)) {
    if (d.node.type === "FunctionDeclaration") found.push({ name: d.name, rank: d.top ? 0 : 2, fn: d.node, decl: true, outer: d.outer });
    else if (d.declarator?.id.type === "Identifier") {
      const fn = functionIn(d.declarator.init);
      if (fn && d.declarator.init.type !== "ObjectExpression") found.push({ name: d.name, rank: d.top ? 1 : 2, fn, value: d.declarator.init });
    }
  }
  walk.simple(ast, {
    CallExpression(node) {
      if (node.callee.type !== "Identifier" || node.callee.name !== "action") return;
      const name = literalValue(node.arguments[0]), fn = functionIn(node);
      if (typeof name === "string" && fn) found.push({ name, rank: 3, fn, value: node });
    },
    Property(node) {
      const name = propName(node), fn = name === null ? null : functionIn(node.value);
      if (fn) found.push({ name, rank: 3, fn, value: node.value, prop: node });
    },
  });
  return found;
}

/** The function with this name, or null; throws when several fit equally. */
function findFunction(source, ast, name, within) {
  let all = namedFunctions(ast);
  if (within) { const scope = resolveScope(source, ast, within); all = all.filter((f) => f.fn !== scope && f.fn.start >= scope.start && f.fn.end <= scope.end); }
  const hits = all.filter((f) => f.name === name);
  if (!hits.length) return null;
  const best = Math.min(...hits.map((f) => f.rank));
  // (One function can be found twice: `const save = action("save", fn)`.)
  const first = [...new Map(hits.filter((f) => f.rank === best).map((f) => [f.fn, f])).values()];
  if (first.length > 1) {
    const at = first.map((f) => {
      const round = all.filter((o) => o.fn !== f.fn && o.fn.start <= f.fn.start && o.fn.end >= f.fn.end).sort((a, b) => b.fn.start - a.fn.start)[0];
      return `line ${lineOf(source, f.fn.start)}${round ? ` in "${round.name}"` : ""}`;
    });
    throw new PatchError(`"${name}" names ${first.length} functions here (${at.join(", ")}) -- pass within: "<the function it is in>" to say which, or edit it directly`);
  }
  return first[0];
}

function requireFunction(source, ast, name, within) {
  const found = findFunction(source, ast, name, within);
  if (!found) {
    const other = declarations(ast).find((d) => d.name === name && d.kind === "const");
    if (other) throw new PatchError(`"${name}" (line ${lineOf(source, other.node.start)}) isn't a function -- use setConst to give it a new value`);
    throw new PatchError(`no function named "${name}" found${within ? ` in "${within}"` : ""}${suggestSuffix(name, namedFunctions(ast).map((f) => f.name))}`);
  }
  return found;
}

/** Resolves the part of the file a lookup should search: all of it, or
 * (when `within` is given) one function, or the element with that key. */
function resolveScope(source, ast, within) {
  if (!within) return ast;
  if (typeof within !== "string") throw new PatchError(`within is a function's name or an element's key, a string, got ${typeof within}`);
  const fn = findFunction(source, ast, within);
  if (fn) return fn.fn;
  const calls = keyedCalls(ast).filter((c) => c.key === within);
  if (calls.length === 1) return calls[0].node;
  if (calls.length > 1) throw new PatchError(`within: "${within}" is a key on ${calls.length} elements (lines ${calls.map((c) => lineOf(source, c.node.start)).join(", ")}) -- name one of the functions they are in`);
  throw new PatchError(`within: "${within}" is no function or key in this file${suggestSuffix(within, [...namedFunctions(ast).map((f) => f.name), ...keyedCalls(ast).map((c) => c.key)])}`);
}

// -- Elements by key ---------------------------------------------------------

/**
 * The ui(...) call with this key. The same key may stand on several: `has`
 * (does this one hold the child that was named?) picks among them, and when
 * that leaves more than one the last is used, as it always was, with a
 * warning that says which that is and how to name another.
 */
function requireUiNode(source, ast, key, within, has) {
  const scope = resolveScope(source, ast, within);
  const all = keyedCalls(scope).filter((c) => c.node !== scope || !within), same = all.filter((c) => c.key === key);
  if (!same.length) {
    // (The element that `within` names itself: `within` its own key.)
    if (keyOf(scope) === key) return scope;
    const where = within ? ` within "${within}"` : "";
    const fn = namedFunctions(ast).some((f) => f.name === key) ? ` ("${key}" is a function: for the element it returns, use addTemplateChild or setTemplateProp)` : "";
    throw new PatchError(`no ui(...) call found with key "${key}"${where}${fn}${suggestSuffix(key, all.map((c) => c.key))}`);
  }
  const having = has && same.length > 1 ? same.filter((c) => has(c.node)) : same;
  const hits = having.length ? having : same, last = hits[hits.length - 1].node;
  if (hits.length > 1) {
    const at = hits.map((c) => lineOf(source, c.node.start));
    const inside = [...new Set(hits.map((c) => around(ast, c.node, c.key)).filter(Boolean))];
    warn(`key "${key}" is on ${hits.length} elements (lines ${at.join(", ")}); this went to the one on line ${lineOf(source, last.start)}. ${inside.length > 1 ? `To pick another, pass within: ${inside.map((n) => `"${n}"`).join(" or ")}` : "Give each a key of its own to pick another"}`);
  }
  return last;
}

/** What to pass as `within` to reach this element alone: the nearest element
 * round it with a key of its own, else the function it is in. */
function around(ast, node, key) {
  const count = (k) => keyedCalls(ast).filter((c) => c.key === k).length;
  const rings = keyedCalls(ast).filter((c) => c.node !== node && c.node.start <= node.start && c.node.end >= node.end && typeof c.key === "string" && c.key !== key)
    .sort((a, b) => b.node.start - a.node.start).filter((c) => count(c.key) === 1 && keyedCalls(c.node).filter((x) => x.key === key).length === 1);
  const named = namedFunctions(ast), alone = (f) => named.every((o) => o.name !== f.name || o.fn === f.fn);
  const fns = named.filter((f) => f.fn.start <= node.start && f.fn.end >= node.end && alone(f)).sort((a, b) => b.fn.start - a.fn.start);
  return rings[0]?.key ?? fns[0]?.name ?? null;
}

/**
 * The ui(...) call a render function returns -- the "blueprint" a repeated
 * list item is stamped from. Its own wrapper has a *dynamic* key (`key:
 * "item-" + it.id`), which is why it can't be found by key, and why
 * addTemplateChild/setTemplateProp address it by its function's name: there's
 * one of those in the source, however many instances it renders.
 *
 * Takes `return ui(...)` as the function's last statement of that kind, or an
 * arrow's `=> ui(...)`; anything built up across several statements throws
 * rather than guesses.
 */
function requireTemplateReturn(source, ast, fnName) {
  const { fn } = requireFunction(source, ast, fnName);
  if (fn.body.type !== "BlockStatement") {
    if (isUi(fn.body)) return fn.body;
    throw new PatchError(`function "${fnName}" doesn't return a ui(...) call directly (found ${fn.body.type}) -- edit it directly or use replaceFunction instead`);
  }
  const returns = fn.body.body.filter((s) => s.type === "ReturnStatement");
  if (returns.length === 0) {
    throw new PatchError(`function "${fnName}" has no return statement -- expected it to end with "return ui(...)"`);
  }
  const arg = returns[returns.length - 1].argument;
  if (!isUi(arg)) {
    throw new PatchError(
      `function "${fnName}" doesn't return a ui(...) call directly (found ${arg ? arg.type : "nothing"}) -- ` +
      `addTemplateChild/setTemplateProp only support "return ui(...)"; for anything built up across several ` +
      `statements, edit the function directly or use replaceFunction instead`
    );
  }
  const others = [];
  walk.ancestor(fn.body, { ReturnStatement(node, _state, ancestors) { if (isUi(node.argument) && node.argument !== arg && !ancestors.some(isFn)) others.push(node); } });
  if (others.length) warn(`"${fnName}" also returns another element, on line ${others.map((r) => lineOf(source, r.start)).join(" and ")}; only the last one, on line ${lineOf(source, arg.start)}, was changed`);
  return arg;
}

// -- Lists: arguments, children, properties ----------------------------------
// Putting an item in a list or taking one out has to leave the rest as it
// stood: the comma style, one item a line or all on one, an item's own
// comment (at the end of its line, or on the lines right above it), and the
// parentheses an item may stand in (acorn's node starts inside them).

const blankComments = (text) => text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));
const indentAt = (source, pos) => /^[ \t]*/.exec(source.slice(source.lastIndexOf("\n", pos - 1) + 1, pos))[0];

/** Past what is left of a line: spaces, and any comment that starts on it. */
function restOfLine(source, pos, limit) {
  let at = pos;
  for (;;) {
    const m = /^[ \t]*(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/.exec(source.slice(at, limit));
    if (!m) return at;
    at += m[0].length;
  }
}

/** The start of the comments standing right before `pos` on its line and on
 * the lines right above it (no empty line between), or `pos`; never above
 * `from`. */
function withCommentAbove(source, from, pos) {
  const beside = /(?:\/\*(?:(?!\*\/)[^\n])*\*\/[ \t]*)+$/.exec(source.slice(from, pos));
  let start = beside ? from + beside.index : pos;
  for (;;) {
    const line = source.lastIndexOf("\n", start - 1);
    if (line < from || source.slice(line + 1, start).trim()) return start;
    const m = /(?:^|\n)([ \t]*)(\/\/[^\n]*|\/\*(?:(?!\*\/)[\s\S])*\*\/)[ \t]*$/.exec(source.slice(from, line));
    if (!m) return start;
    start = from + m.index + m[0].indexOf(m[2]);
  }
}

/** Each item of a list with its whole extent: `start`/`end` with the
 * parentheses round it, `comma` just past its comma (0: it has none), `tail`
 * just past its comment at the end of the line. `from` is where the list
 * begins and `to` its closing bracket. */
function listItems(source, from, to, nodes) {
  const items = nodes.filter(Boolean).map((n) => ({ node: n, start: n.start, end: n.end, comma: 0, tail: 0 }));
  items.forEach((it, i) => {
    const next = items[i + 1], code = blankComments(source.slice(it.end, next ? next.node.start : to)), at = code.indexOf(",");
    it.end += code.slice(0, at < 0 ? undefined : at).lastIndexOf(")") + 1;
    if (at >= 0) it.comma = it.node.end + at + 1;
    if (next && at >= 0) { const open = code.indexOf("(", at); if (open >= 0) next.start = it.node.end + open; }
    it.tail = restOfLine(source, it.comma || it.end, next ? next.start : to);
    // (A comment after the comma with the next item behind it is that item's.)
    if (it.comma && next && !source.slice(it.tail, next.start).includes("\n")) it.tail = it.comma;
  });
  // (The first has no neighbour to look back to.)
  if (items.length) { const open = blankComments(source.slice(from, items[0].node.start)).indexOf("("); if (open >= 0) items[0].start = from + open; }
  return items;
}

const bracketList = (source, node, nodes) => ({ from: node.start + 1, to: node.end - 1, items: listItems(source, node.start + 1, node.end - 1, nodes) });

/** Puts `text` in a list, after item `after` (default the last) or before
 * item `before`. */
function insertItem(ms, source, list, text, { before, after } = {}) {
  const { from, to, items } = list;
  if (!items.length) { ms.appendLeft(to, fitIndent(text, indentAt(source, to))); return; }
  if (before !== undefined) {
    const it = items[before], prev = items[before - 1], at = withCommentAbove(source, prev ? prev.tail : restOfLine(source, from, it.start), it.start);
    const onOwnLine = !source.slice(source.lastIndexOf("\n", at - 1) + 1, at).trim(), indent = indentAt(source, at);
    ms.appendLeft(at, onOwnLine ? `${fitIndent(text, indent)},\n${indent}` : `${fitIndent(text, indent)}, `);
    return;
  }
  const i = after ?? items.length - 1, it = items[i], next = items[i + 1];
  const own = source.slice(it.end, next ? next.start : to).includes("\n");
  const indent = indentAt(source, it.start), fitted = fitIndent(text, indent);
  if (!own) { ms.appendLeft(it.comma || it.end, it.comma ? ` ${fitted},` : `, ${fitted}`); return; }
  if (it.comma) { ms.appendLeft(it.tail, `\n${indent}${fitted},`); return; }
  // (No comma after the last: one goes right behind it, the item after its comment.)
  if (it.tail === it.end) ms.appendLeft(it.end, `,\n${indent}${fitted}`);
  else { ms.appendLeft(it.end, ","); ms.appendLeft(it.tail, `\n${indent}${fitted}`); }
}

/** Takes item `i` out, with its comma and its own comments. */
function removeItem(ms, source, list, i) {
  const { from, to, items } = list, it = items[i], prev = items[i - 1], next = items[i + 1];
  const start = withCommentAbove(source, prev ? prev.tail : from, it.start);
  if (next) { ms.remove(start, withCommentAbove(source, it.tail, next.start)); return; }
  if (!prev) {
    // The only one: nothing is left to keep in line, unless a comment is.
    if (source.slice(from, start).trim() || source.slice(it.tail, to).trim()) ms.remove(start, it.tail); else ms.remove(from, to);
    return;
  }
  // The last: what led up to it goes too, and the comma before it when it had none itself.
  ms.remove(prev.tail + /\s*$/.exec(source.slice(prev.tail, start)).index, it.tail);
  if (!it.comma) ms.remove(prev.comma - 1, prev.comma);
}

/** Source text of several lines, moved over so that its last line stands at
 * `indent`; text inside `backticks` stays as it is. */
function fitIndent(text, indent) {
  if (!text.includes("\n")) return text;
  const lines = text.split("\n"), had = /^[ \t]*/.exec(lines[lines.length - 1])[0];
  if (had === indent) return text;
  const fixed = new Set();                       // lines that begin inside a template literal
  if (text.includes("`")) {
    try {
      walk.simple(parse(`(${text}\n)`, PARSE), { TemplateElement(node) { for (let p = text.indexOf("\n", node.start - 1); p >= 0 && p < node.end - 1; p = text.indexOf("\n", p + 1)) fixed.add(lineOf(text, p + 1) - 1); } });
    } catch { return text; }
  }
  return lines.map((l, i) => (!i || !l.trim() || fixed.has(i) ? l : indent + (l.startsWith(had) ? l.slice(had.length) : l.trimStart()))).join("\n");
}

// -- What is put in ----------------------------------------------------------

/** What `text` is once it stands between `before` and `after` in the file;
 * a PatchError that says what to write when that is no JavaScript. */
function parsePiece(text, before, after, op, what) {
  const hint = typeof text === "string" ? "" : ` (got ${text === null ? "null" : typeof text})`;
  if (typeof text !== "string" || !text.trim()) throw new PatchError(`${op}: the new ${what} is source text, as you would type it in the file${hint}`);
  try {
    return parse(before + text + after, PARSE);
  } catch (err) {
    const at = typeof err.pos === "number" ? ` at character ${Math.max(0, err.pos - before.length)} of it` : "";
    const quote = /^[\w\s.,#%:;-]+$/.test(text) && what === "value" ? `. For plain text use ${op.replace("Prop", "PropValue")}, which quotes it for you` : "";
    throw new PatchError(`${op}: the new ${what} isn't JavaScript on its own (${err.message.replace(/ \(\d+:\d+\)$/, "")}${at})${quote}`);
  }
}

// Names a page, a worker or Node has without declaring them, beyond what this Node has itself.
const PAGE_GLOBALS = new Set(("window document self top parent frames location history screen localStorage sessionStorage indexedDB IDBKeyRange requestAnimationFrame " +
  "cancelAnimationFrame requestIdleCallback cancelIdleCallback getComputedStyle getSelection matchMedia addEventListener removeEventListener dispatchEvent alert confirm prompt open close print " +
  "scrollTo scrollBy scrollX scrollY pageXOffset pageYOffset innerWidth innerHeight outerWidth outerHeight devicePixelRatio visualViewport Image Audio Option Node NodeList Text Element HTMLElement SVGElement DocumentFragment " +
  "HTMLInputElement HTMLCanvasElement HTMLImageElement Event CustomEvent KeyboardEvent MouseEvent PointerEvent TouchEvent WheelEvent InputEvent DragEvent ClipboardEvent FocusEvent " +
  "DeviceOrientationEvent DeviceMotionEvent MutationObserver ResizeObserver IntersectionObserver DOMParser XMLSerializer XMLHttpRequest FileReader FileList CSS CSSStyleSheet Worker SharedWorker OffscreenCanvas Path2D ImageData " +
  "createImageBitmap AudioContext webkitAudioContext OfflineAudioContext DOMMatrix DOMRect FontFace speechSynthesis SpeechSynthesisUtterance Notification caches customElements " +
  "ServiceWorker importScripts postMessage onmessage arguments require module exports __dirname __filename chrome browser").split(" "));
const isGlobal = (name) => name in globalThis || PAGE_GLOBALS.has(name);

/** The names used in a piece that the file (nor a page) has nowhere: almost
 * always text that was meant to be quoted, or an import that is missing. */
function warnUnknown(ast, piece, op, instead) {
  if (holding) return;                           // patch() looks once, at the end
  const known = new Set(allIdentifierNames(ast));
  const unknown = freeNames(piece).filter((n) => !known.has(n));
  if (!unknown.length) return;
  const text = instead && plainWords(piece) ? ` If that was meant as text, use ${instead}, which quotes it.` : "";
  warn(`${op} put in ${unknown.map((n) => `"${n}"`).join(", ")}, which this file neither imports nor declares.${text || " Add it (addImport, addStatementAfter), or the page stops with a ReferenceError."}`);
}

/** A piece that is only words and hyphens: `primary`, `task-toolbar`. */
function plainWords(piece) {
  let plain = true;
  walk.simple(piece, { CallExpression() { plain = false; }, MemberExpression() { plain = false; }, Function() { plain = false; } });
  return plain;
}

// -- Names and where they reach ------------------------------------------------

/** Which names each part of the file declares: Map(node -> Set of names). */
function scopes(ast) {
  const map = new Map();
  const add = (node, names) => { if (!map.has(node)) map.set(node, new Set()); for (const n of names) map.get(node).add(n); };
  const near = (ancestors, from, ok) => { for (let i = from; i >= 0; i--) if (ok(ancestors[i])) return ancestors[i]; return ast; };
  const block = (n) => /^(BlockStatement|Program|For\w*Statement|SwitchStatement|StaticBlock)$/.test(n.type);
  const fn = (node, _state, ancestors) => {
    add(node, node.params.flatMap((p) => patternNames(p)));
    if (node.id) add(node.type === "FunctionDeclaration" ? near(ancestors, ancestors.length - 2, block) : node, [node.id.name]);
  };
  walk.ancestor(ast, {
    VariableDeclaration(node, _state, ancestors) {
      add(near(ancestors, ancestors.length - 2, node.kind === "var" ? (n) => isFn(n) || n.type === "Program" : block), node.declarations.flatMap((d) => patternNames(d.id)));
    },
    FunctionDeclaration: fn, FunctionExpression: fn, ArrowFunctionExpression: fn,
    ClassDeclaration(node, _state, ancestors) { if (node.id) add(near(ancestors, ancestors.length - 2, block), [node.id.name]); },
    ClassExpression(node) { if (node.id) add(node, [node.id.name]); },
    CatchClause(node) { add(node, patternNames(node.param)); },
    ImportDeclaration(node) { add(ast, node.specifiers.map((s) => s.local.name)); },
  });
  return map;
}

/** Calls `see(node, ancestors, home)` for every use and declaration of a
 * variable; `home` is the part of the file that declares it, null for none
 * (a global). acorn-walk leaves out property names (`obj.name`, `{ name: 1
 * }`), so those are never mistaken for the variable. */
function eachName(ast, see) {
  const map = scopes(ast);
  const visit = (node, _state, ancestors) => {
    let i = ancestors.length - 2;
    // (A declaration's own name stands outside what it declares.)
    if (/^(Function|Class)Declaration$/.test(ancestors[i]?.type) && ancestors[i].id === node) i--;
    while (i >= 0 && !map.get(ancestors[i])?.has(node.name)) i--;
    see(node, ancestors, i < 0 ? null : ancestors[i]);
  };
  walk.ancestor(ast, { Identifier: visit, VariablePattern: visit });
}

/** Names used but declared nowhere, and not a page's or Node's own. */
function freeNames(ast) {
  const names = new Set();
  eachName(ast, (node, ancestors, home) => {
    // (`typeof x` is how a file asks whether there is an x.)
    const up = ancestors[ancestors.length - 2];
    if (!home && !isGlobal(node.name) && !(up?.type === "UnaryExpression" && up.operator === "typeof")) names.add(node.name);
  });
  return [...names];
}

// -- Props -----------------------------------------------------------------------

// A property's new value. `{ onclick }` is its name and its value at once, so
// writing over the value alone would rename the prop.
function setExisting(ms, source, property, propName, newValueSource) {
  if (property.shorthand || property.method) ms.overwrite(property.start, property.end, `${propName}: ${newValueSource}`);
  else ms.overwrite(property.value.start, property.value.end, newValueSource);
}

const keySource = (name) => (IDENTIFIER_RE.test(name) ? name : JSON.stringify(name));

function writeProp(source, ast, node, propName, newValueSource, op) {
  if (typeof propName !== "string" || !propName) throw new PatchError(`${op}: the prop's name is a string such as "class", got ${JSON.stringify(propName) ?? typeof propName}`);
  const piece = parsePiece(newValueSource, `({${keySource(propName)}:`, "\n})", op, "value");
  warnUnknown(ast, piece, op, `${op}Value`);
  const value = fitIndent(newValueSource, indentAt(source, node.start));
  const ms = new MagicString(source), props = node.arguments[1];
  if (!props || (props.type === "Literal" && props.value === null)) {
    // ui("hr"), ui("hr", null): the props come with it.
    const text = `{ ${keySource(propName)}: ${value} }`;
    if (props) ms.overwrite(props.start, props.end, text); else ms.appendLeft(node.arguments[0].end, `, ${text}`);
    return ms.toString();
  }
  if (props.type !== "ObjectExpression") {
    // A variable or a call: spread, with the prop after it.
    ms.overwrite(props.start, props.end, `{ ...${source.slice(props.start, props.end)}, ${keySource(propName)}: ${value} }`);
    return ms.toString();
  }
  const existing = props.properties.findLast((p) => p.type === "Property" && !p.computed && propKeyMatches(p.key, propName));
  // (What is spread after it would win over it.)
  const spread = existing && props.properties.slice(props.properties.indexOf(existing) + 1).find((p) => p.type === "SpreadElement");
  if (spread) warn(`${op} changed "${propName}", but ${source.slice(spread.start, spread.end).slice(0, 40)} comes after it and wins if it has one too`);
  if (existing) setExisting(ms, source, existing, propName, value);
  else insertItem(ms, source, bracketList(source, props, props.properties), `${keySource(propName)}: ${value}`);
  return ms.toString();
}

/** Sets (or adds) a prop on the ui(...) call with the given key. `within`
 * (optional) is the name of the function, or the key of the element, to look
 * in: for a key that is on more than one element. */
function setProp(source, key, propName, newValueSource, within) {
  const ast = parseSource(source);
  return writeProp(source, ast, requireUiNode(source, ast, key, within), propName, newValueSource, "setProp");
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

// -- Children --------------------------------------------------------------------

const isNothing = (node) => (node.type === "Literal" && (node.value === null || node.value === false || node.value === "")) || (node.type === "Identifier" && node.name === "undefined");

/** The array literals a children argument is made of: itself, `[...].filter(Boolean)`,
 * or each side of `a ? [...] : [...]`. */
function childArrays(arg) {
  if (arg?.type === "ArrayExpression") return [arg];
  if (arg?.type === "ConditionalExpression") return [...childArrays(arg.consequent), ...childArrays(arg.alternate)];
  const c = arg?.type === "CallExpression" ? arg.callee : null;
  if (c?.type === "MemberExpression" && !c.computed && c.property.name === "filter" && arg.arguments[0]?.type === "Identifier" && arg.arguments[0].name === "Boolean") return childArrays(c.object);
  return [];
}

/** What a child can turn out to be: itself, or each side of `a ? b : c` and
 * `a && b`. */
function outcomes(el) {
  if (el?.type === "ConditionalExpression") return [...outcomes(el.consequent), ...outcomes(el.alternate)];
  if (el?.type === "LogicalExpression") return el.operator === "&&" ? outcomes(el.right) : [...outcomes(el.left), ...outcomes(el.right)];
  return el ? [el] : [];
}

/** The child `matcher` names, as { array, index, el, target, alone }: by its text
 * or key first, then a helper call that was handed that text (btn("save",
 * ...)), then its own source text (`footer()`). `el` is the whole item and
 * `target` what matched in it (they differ in `busy ? ui("p", { key: "wait" })
 * : null`); `alone`: when it isn't there, nothing is. Null when there's none. */
function findChild(source, node, matcher) {
  const all = [];
  for (const array of childArrays(node.arguments[2])) array.elements.forEach((el, index) => { if (el) all.push({ array, index, el }); });
  const single = node.arguments[2];
  if (!all.length && single && single.type !== "ArrayExpression") all.push({ array: null, index: 0, el: single });
  const tests = [
    (t) => literalValue(t) === matcher && matcher !== undefined,
    (t) => keyOf(t) === matcher && matcher !== undefined,
    (t) => t.type === "CallExpression" && !isUi(t) && t.arguments.some((a) => literalValue(a) === matcher),
    (t) => typeof matcher === "string" && source.slice(t.start, t.end) === matcher.trim(),
  ];
  for (const test of tests) {
    const hits = all.flatMap((c) => outcomes(c.el).filter(test).map((target) => ({ ...c, target, alone: outcomes(c.el).every((o) => o === target || isNothing(o)) })));
    if (!hits.length && typeof matcher === "string" && test === tests[3]) return all.map((c) => ({ ...c, target: c.el, alone: true })).find((c) => source.slice(c.el.start, c.el.end) === matcher.trim()) ?? null;
    if (hits.length > 1 && test === tests[2]) throw new PatchError(`"${matcher}" is in ${hits.length} of the calls there (lines ${hits.map((h) => lineOf(source, h.el.start)).join(", ")}) -- name one by its whole source text`);
    if (hits.length) return hits[0];
  }
  return null;
}

/** Every child's name, for the "nearest" suggestion. */
function childLabels(node) {
  return childArrays(node.arguments[2]).flatMap((a) => a.elements).flatMap((el) => outcomes(el)).flatMap((t) => {
    const v = keyOf(t) ?? literalValue(t);
    if (typeof v === "string" && v) return [v];
    return t.type === "CallExpression" ? t.arguments.slice(0, 2).map(literalValue).filter((x) => typeof x === "string" && x) : [];
  });
}

/** The element with this key, and in it the child that `matcher` names. */
function requireChild(source, ast, key, matcher, within) {
  const node = requireUiNode(source, ast, key, within, (n) => findChild(source, n, matcher));
  const found = findChild(source, node, matcher);
  if (found) return { node, ...found };
  if (!childArrays(node.arguments[2]).length) throw new PatchError(`ui(...) call with key "${key}" has no inline children array to edit`);
  // The right element under the wrong parent: say whose child it is.
  const parent = keyedCalls(ast).find((c) => c.node !== node && findChild(source, c.node, matcher) && (keyOf(findChild(source, c.node, matcher).target) === matcher));
  throw new PatchError(`no child matching ${JSON.stringify(matcher)} found under key "${key}"${parent ? ` (it is a child of "${parent.key}")` : ""}${suggestSuffix(matcher, childLabels(node))}`);
}

/** Text in the quotes the old text had. */
function quoteLike(source, node, text) {
  const q = source[node.start], json = JSON.stringify(text);
  return q === "'" && !/['\\]/.test(text) && json.length === text.length + 2 ? `'${text}'` : json;
}

/**
 * Replaces a text child of the ui(...) call with the given key: in its
 * children array, on its own (`ui(tag, props, "text")`), or on one side of a
 * condition (`[busy ? "Saving" : "Save"]`). `within`: see setProp.
 */
function setChildText(source, key, oldText, newText, within) {
  const ast = parseSource(source);
  const textIn = (n) => (n.arguments[2] ? [...childArrays(n.arguments[2]).flatMap((a) => a.elements), n.arguments[2]] : []).flatMap((el) => outcomes(el)).filter((t) => literalValue(t) !== undefined);
  const node = requireUiNode(source, ast, key, within, (n) => textIn(n).some((t) => literalValue(t) === oldText));
  const texts = textIn(node), target = texts.find((t) => literalValue(t) === oldText);
  if (!target) {
    if (!texts.length && !childArrays(node.arguments[2]).length) {
      throw new PatchError(`ui(...) call with key "${key}" has ${node.arguments[2] ? "a children expression with no literal text in it (a variable, a .map() result, ...)" : "no children argument at all"}: nothing to replace`);
    }
    // The text may be there as part of something worked out, or in a child.
    const inner = keyedCalls(node).find((c) => c.node !== node && textIn(c.node).some((t) => literalValue(t) === oldText));
    const part = !inner && typeof oldText === "string" && oldText && source.slice(node.start, node.end).includes(oldText);
    throw new PatchError(`no literal child ${JSON.stringify(oldText)} found under key "${key}"${inner ? ` (it is the text of "${inner.key}")` : part ? " (it is part of a longer text or an expression there: use replaceChild, or setChildText with the whole text)" : ""}${suggestSuffix(oldText, texts.map(literalValue).filter((v) => typeof v === "string"))}`);
  }
  const ms = new MagicString(source);
  ms.overwrite(target.start, target.end, typeof newText === "string" ? quoteLike(source, target, newText) : serializeDataValue(newText));
  return ms.toString();
}

/** `within` as a name, or { within, before, after }. */
function readPlace(op, place) {
  if (place === undefined || place === null || typeof place === "string") return { within: place ?? undefined };
  const odd = typeof place === "object" ? Object.keys(place).filter((k) => !["within", "before", "after"].includes(k)) : ["?"];
  if (odd.length || (place.before !== undefined && place.after !== undefined)) throw new PatchError(`${op}: say where with { before: "<child>" } or { after: "<child>" }, and within: "<function or key>" if the key is on more than one element`);
  return place;
}

/** Adds a child to a ui(...) call, wherever its children come from. */
function putChild(source, ast, node, key, text, place, op) {
  const piece = parsePiece(text, "[", "]", op, "child");
  if (!piece.body[0].expression?.elements?.length) throw new PatchError(`${op}: the new child is one expression, such as ui("p", { key: "hint" }, ["Hello"])`);
  warnUnknown(ast, piece, op);
  const ms = new MagicString(source), child = text.trim(), arg = node.arguments[2];
  if (place.before !== undefined || place.after !== undefined) {
    const matcher = place.before ?? place.after, found = findChild(source, node, matcher);
    if (!found?.array) throw new PatchError(`no child matching ${JSON.stringify(matcher)} found under ${key} to put it ${place.before !== undefined ? "before" : "after"}${suggestSuffix(matcher, childLabels(node))}`);
    const list = bracketList(source, found.array, found.array.elements), i = list.items.findIndex((it) => it.node === found.el);
    insertItem(ms, source, list, child, place.before !== undefined ? { before: i } : { after: i });
    return ms.toString();
  }
  const arrays = childArrays(arg);
  if (arrays.length === 1 && arg.type !== "ConditionalExpression") {
    insertItem(ms, source, bracketList(source, arrays[0], arrays[0].elements), child);
  } else if (arg) {
    // Children given by reference, with one more after them. A list is
    // spread; a single text or ui(...) can't be (a string would come out a
    // letter at a time, a node isn't iterable), so it goes in as it is.
    const single = literalValue(arg) !== undefined || arg.type === "TemplateLiteral" || isUi(arg);
    ms.appendLeft(arg.start, single ? "[" : "[...(");
    ms.appendRight(arg.end, `${single ? "" : ")"}, ${fitIndent(child, indentAt(source, arg.end))}]`);
  } else {
    const from = node.arguments[0].start, args = node.arguments.length < 2 ? `{}, [${child}]` : `[${child}]`;
    insertItem(ms, source, { from, to: node.end - 1, items: listItems(source, from, node.end - 1, node.arguments) }, args);
  }
  return ms.toString();
}

/**
 * Adds a child (source text) to the ui(...) call with the given key: last, or
 * where the fourth argument says, { before: "save" } or { after: "title" },
 * which name a child as removeChild does. The fourth argument may also be the
 * `within` of setProp, on its own or as { within, before }.
 *
 * Children that aren't an inline array (a variable, a .map(), a condition)
 * become `[...(<them>), newChild]` at this one call, whatever they come from.
 */
function addChild(source, key, newChildSource, within) {
  const ast = parseSource(source), place = readPlace("addChild", within);
  const beside = place.before ?? place.after;
  const node = requireUiNode(source, ast, key, place.within, beside === undefined ? undefined : (n) => findChild(source, n, beside));
  return putChild(source, ast, node, `key "${key}"`, newChildSource, place, "addChild");
}

/**
 * Removes one child from the ui(...) call with the given key. `matcher` is a
 * text child's exact value, the `key` of a ui(...) child, a string handed to a
 * helper (`"save"` for btn("save", ...)), or the child's own source text
 * (`"footer()"`). A child behind a condition goes with the condition; when the
 * condition shows something else instead, that stays and this side is null.
 */
function removeChild(source, key, matcher, within) {
  const ast = parseSource(source);
  const { array, el, target, alone } = requireChild(source, ast, key, matcher, within);
  const ms = new MagicString(source);
  if (!alone) ms.overwrite(target.start, target.end, "null");
  else if (!array) ms.overwrite(el.start, el.end, "[]");
  else { const list = bracketList(source, array, array.elements); removeItem(ms, source, list, list.items.findIndex((it) => it.node === el)); }
  return ms.toString();
}

/**
 * Replaces one child (found as removeChild finds it) with new source text:
 * any expression, a whole nested ui(...) call included. To wrap the child,
 * pass a function: it gets the child's source and returns the new one,
 * `(old) => \`ui("div", { key: "wrap" }, [${old}])\``. A condition round the
 * child stays.
 */
function replaceChild(source, key, matcher, newChildSource, within) {
  const ast = parseSource(source);
  const { target } = requireChild(source, ast, key, matcher, within);
  const text = typeof newChildSource === "function" ? newChildSource(source.slice(target.start, target.end)) : newChildSource;
  warnUnknown(ast, parsePiece(text, "(", ")", "replaceChild", "child"), "replaceChild");
  const ms = new MagicString(source);
  ms.overwrite(target.start, target.end, typeof newChildSource === "function" ? text.trim() : fitIndent(text.trim(), indentAt(source, target.start)));
  return ms.toString();
}

/** Moves a child of the ui(...) call with the given key to stand before or
 * after another of its children: moveChild(source, "bar", "save", { before:
 * "undo" }). Both are named as removeChild names one. */
function moveChild(source, key, matcher, place) {
  const where = readPlace("moveChild", place), beside = where.before ?? where.after;
  if (beside === undefined) throw new PatchError(`moveChild: say where to, { before: "<child>" } or { after: "<child>" }`);
  const ast = parseSource(source);
  const { node, array, el } = requireChild(source, ast, key, matcher, where.within);
  const to = findChild(source, node, beside);
  if (!to) throw new PatchError(`no child matching ${JSON.stringify(beside)} found under key "${key}" to move it next to${suggestSuffix(beside, childLabels(node))}`);
  if (!array || to.array !== array) throw new PatchError(`"${matcher}" and "${beside}" aren't in the same list of children -- use removeChild and addChild`);
  if (to.el === el) return source;
  const list = bracketList(source, array, array.elements), { items } = list;
  const from = items.findIndex((it) => it.node === el), at = items.findIndex((it) => it.node === to.el);
  if (where.before !== undefined ? from === at - 1 : from === at + 1) return source;
  // Its own comments go with it: what is moved is the item with them, the comma left out.
  const it = items[from], start = withCommentAbove(source, from ? items[from - 1].tail : list.from, it.start);
  const own = source.slice(start, it.comma ? it.comma - 1 : it.end).trimEnd(), tail = source.slice(it.comma || it.end, it.tail), line = source.slice(source.lastIndexOf("\n", start - 1) + 1, start).trim() === "";
  const ms = new MagicString(source);
  removeItem(ms, source, list, from);
  if (tail.trim() && line) {
    // (A comment after the comma: put the line back as it stood.)
    const indent = indentAt(source, start), goal = items[at], text = `${own}${where.before !== undefined || goal.comma ? "," : ""}${tail}`;
    if (where.before !== undefined) ms.appendLeft(withCommentAbove(source, at ? items[at - 1].tail : restOfLine(source, list.from, goal.start), goal.start), `${text}\n${indent}`);
    else { if (!goal.comma) ms.appendLeft(goal.end, ","); ms.appendLeft(goal.tail, `\n${indent}${text}`); }
  } else insertItem(ms, source, list, own + tail.trimEnd().replace(/\/\/[ \t]*([^\n]*)$/, (_, words) => `/* ${words.replaceAll("*/", "* /").trim()} */`), where.before !== undefined ? { before: at } : { after: at });
  return ms.toString();
}

// -- Statements ------------------------------------------------------------------

/** Checks a statement (or a few) and warns about names it needs. */
function checkStatement(ast, text, op) {
  warnUnknown(ast, parsePiece(text, "", "", op, "statement"), op);
}

/** Puts a new statement right after the one that declares `afterConstName`: a
 * const, a function, a class, or an import (then after the last import). One
 * inside a function is found too, when only one place declares the name. */
function addStatementAfter(source, afterConstName, newStatementSource) {
  const ast = parseSource(source);
  const { outer, kind, body, top } = requireDeclaration(source, ast, afterConstName, "top-level const", ["const", "function", "import"]);
  if (top) checkStatement(ast, newStatementSource, "addStatementAfter");
  const target = kind === "import" ? body.findLast((n) => n.type === "ImportDeclaration") : outer;
  const next = body[body.indexOf(target) + 1];
  const at = restOfLine(source, target.end, next ? next.start : source.length);
  const indent = indentAt(source, target.start);
  const ms = new MagicString(source);
  ms.appendLeft(at, `${top ? "\n\n" : "\n"}${indent}${fitIndent(newStatementSource, indent)}`);
  return ms.toString();
}

/**
 * Removes the `const <name> = ...` or `function <name>() {}` statement with
 * the comment right above it, the delete-counterpart to addStatementAfter.
 * Warns when something in the file still uses the name.
 */
function removeStatement(source, name) {
  const ast = parseSource(source);
  const { outer, node, body } = requireDeclaration(source, ast, name, "top-level const or function named");
  if (node.type === "VariableDeclaration") {
    const names = node.declarations.flatMap((d) => patternNames(d.id)).filter((n) => n !== name);
    if (names.length) throw new PatchError(`"${name}" is declared together with ${names.map((n) => `"${n}"`).join(", ")} in one statement; give each its own, then remove it`);
  }
  const i = body.indexOf(outer), prev = body[i - 1], next = body[i + 1];
  const limit = next ? next.start : source.length;
  let end = restOfLine(source, outer.end, limit);
  let start = outer.start;
  // The comment over it goes too, unless it stands over the statement below as
  // well (no empty line between them), or opens the file.
  const joined = next && !/\n[ \t]*\r?\n/.test(source.slice(end, withCommentAbove(source, end, next.start)));
  if (prev && !joined) start = withCommentAbove(source, restOfLine(source, prev.end, outer.start), start);
  if (next) end += /^\s*/.exec(source.slice(end, limit))[0].length;
  else if (source[end] === "\n") end += 1;
  const used = [];
  eachName(ast, (n, _ancestors, home) => { if (n.name === name && home && (n.start < start || n.start >= end) && (home.body === body || home.body?.body === body)) used.push(lineOf(source, n.start)); });
  if (used.length && !holding) warn(`removed "${name}", which is still used on line ${[...new Set(used)].slice(0, 6).join(", ")}${new Set(used).size > 6 ? ", ..." : ""}`);
  const ms = new MagicString(source);
  ms.remove(start, end);
  return ms.toString();
}

/** Gives a const (or let) a new value: setConst(source, "LIMIT", "20"). The
 * value is source text; its comment and the rest of the line stay. */
function setConst(source, name, newValueSource) {
  const ast = parseSource(source);
  const { node, declarator } = requireDeclaration(source, ast, name, "const", ["const", "function"]);
  if (!declarator) throw new PatchError(`"${name}" is a ${node.type === "ClassDeclaration" ? "class: edit it directly" : "function: use replaceFunction"}`);
  if (declarator.id.type !== "Identifier") throw new PatchError(`"${name}" is taken out of something ({ ${name} } = ...) -- edit it directly`);
  warnUnknown(ast, parsePiece(newValueSource, "(", ")", "setConst", "value"), "setConst");
  const ms = new MagicString(source), text = fitIndent(newValueSource.trim(), indentAt(source, node.start));
  if (declarator.init) ms.overwrite(declarator.init.start, declarator.init.end, text); else ms.appendLeft(declarator.id.end, ` = ${text}`);
  return ms.toString();
}

/** Adds names to the file's import from `from`, or a new import after the
 * last: addImport(source, ["css", "uid"], "./fried.js"). "a as b" works; a
 * name already imported from there is left alone. */
function addImport(source, names, from) {
  const wanted = (Array.isArray(names) ? names : String(names).split(",")).map((n) => String(n).trim()).filter(Boolean);
  if (!wanted.length || !wanted.every((n) => /^[\w$]+(\s+as\s+[\w$]+)?$/.test(n)) || typeof from !== "string" || !from) {
    throw new PatchError(`addImport takes the names and where they come from: addImport(source, ["css", "uid"], "./fried.js")`);
  }
  const ast = parseSource(source), locals = new Map(), imports = ast.body.filter((n) => n.type === "ImportDeclaration");
  for (const d of declarations(ast)) if (d.top) locals.set(d.name, d);
  const missing = wanted.filter((n) => {
    const [outside, local = outside] = n.split(/\s+as\s+/), had = locals.get(local);
    if (!had) return true;
    const spec = had.kind === "import" && had.node.source.value === from && had.node.specifiers.find((s) => s.local.name === local);
    if (spec && (spec.imported?.name ?? "default") === outside) return false;
    throw new PatchError(`"${local}" is already ${had.kind === "import" ? `imported from ${JSON.stringify(had.node.source.value)}` : "declared"} on line ${lineOf(source, had.node.start)} -- import it under another name: "${outside} as <name>"`);
  });
  if (!missing.length) return source;
  const ms = new MagicString(source);
  const same = imports.find((n) => n.source.value === from && n.specifiers.some((s) => s.type === "ImportSpecifier"));
  if (same) {
    const specs = same.specifiers.filter((s) => s.type === "ImportSpecifier"), open = source.indexOf("{", same.start) + 1;
    const to = open + blankComments(source.slice(open, same.end)).indexOf("}");
    insertItem(ms, source, { from: open, to, items: listItems(source, open, to, specs) }, missing.join(", "));
    return ms.toString();
  }
  const last = imports[imports.length - 1], q = last?.source.raw[0] ?? '"', line = `import { ${missing.join(", ")} } from ${q}${from}${q};`;
  if (last) ms.appendLeft(restOfLine(source, last.end, source.length), `\n${line}`);
  else { const first = ast.body[0]; ms.appendLeft(first ? first.start : source.length, `${line}\n\n`); }
  return ms.toString();
}

/**
 * Replaces a whole function with new source, signature and body both; the
 * rest of the file stays. `fnName` is how the file knows it: `function
 * send()`, `const send = () => ...`, `const send = action("send", ...)` (the
 * const's name or the action's), a property (`setTab: action(...)`), a tool
 * (its `run`), a route ("GET /api/state"); at the top of the file or inside
 * another function. `newFunctionSource` is the function alone, `function
 * send(e) { ... }` for a declaration and `(e) => { ... }` for the others: what
 * is round it (`export`, `const send =`, `action("send", ...)`) stays.
 * `within` names the function to look in, for a name used more than once.
 */
function replaceFunction(source, fnName, newFunctionSource, within) {
  const ast = parseSource(source);
  const { fn, decl, value, prop, outer } = requireFunction(source, ast, fnName, within);
  const ms = new MagicString(source);
  if (decl) {
    let text = String(newFunctionSource ?? "").trim();
    // (`export` stands in front of what is replaced, and stays.)
    if (outer !== fn) text = text.replace(/^export\s+(default\s+)?/, "");
    const piece = parsePiece(text, "", "", "replaceFunction", "function");
    if (!piece.body.some((n) => (n.declaration ?? n).type === "FunctionDeclaration")) throw new PatchError(`replaceFunction: "${fnName}" is a function declaration, so the new source starts with "function ${fnName}("`);
    warnUnknown(ast, piece, "replaceFunction");
    ms.overwrite(fn.start, fn.end, fitIndent(text, indentAt(source, fn.start)));
    return ms.toString();
  }
  // The function alone, or the whole statement it was copied with.
  let text = String(newFunctionSource ?? "").trim().replace(/^(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*=\s*/, "");
  if (text !== String(newFunctionSource ?? "").trim()) text = text.replace(/;\s*$/, "");
  const piece = parsePiece(text, "(", ")", "replaceFunction", "function"), given = piece.body[0].expression;
  warnUnknown(ast, piece, "replaceFunction");
  text = fitIndent(text, indentAt(source, fn.start));
  // (Something else than a function, action("send", ...) say: it stands for all of it.)
  const target = isFn(given) ? fn : value;
  if (prop?.method) ms.overwrite(prop.start, prop.end, `${source.slice(prop.key.start, prop.key.end)}: ${text}`);
  else ms.overwrite(target.start, target.end, text);
  return ms.toString();
}

// -- Dynamic-template addressing --------------------------------------
//
// A `.map()` render template's own wrapper never has a static key (its key
// has to be built from the item, `"item-" + it.id`, for the runtime
// reconciler to track identity across renders). Its function's name is
// already a static, unique handle for it, since there's exactly one copy of
// the template in *source*, however many instances it renders at *runtime*:
// these two use that instead of a `key`. What is inside the template, with
// static keys of its own, every op above already reaches.

/** Adds a child to the ui(...) call a render function returns ("a delete
 * button on every row"). `place` as in addChild: { before } or { after }. */
function addTemplateChild(source, fnName, newChildSource, place) {
  const ast = parseSource(source);
  return putChild(source, ast, requireTemplateReturn(source, ast, fnName), `function "${fnName}"`, newChildSource, readPlace("addTemplateChild", place), "addTemplateChild");
}

/**
 * Sets (or adds) a prop on the ui(...) call a render function returns
 * ("a class on every card"). Never touches `key` itself: the template's key
 * expression is load-bearing for the runtime reconciler, not a cosmetic
 * prop, and overwriting it here would likely just break per-item identity.
 */
function setTemplateProp(source, fnName, propName, newValueSource) {
  if (propName === "key") {
    throw new PatchError(`refusing to set "key" via setTemplateProp -- it's the runtime's per-item identity expression, not a cosmetic prop; edit the template function directly if it genuinely needs to change`);
  }
  const ast = parseSource(source);
  return writeProp(source, ast, requireTemplateReturn(source, ast, fnName), propName, newValueSource, "setTemplateProp");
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
// name to a CSS declaration string and returns generated class names. These
// take a plain CSS declaration *string* rather than raw source text: css()'s
// values are always strings, never an expression or a function.

function requireCssCall(ast, varName) {
  const calls = declarations(ast).filter((d) => d.declarator?.init?.type === "CallExpression" && d.declarator.init.callee.name === "css" && d.declarator.init.arguments[0]?.type === "ObjectExpression");
  const hit = calls.find((d) => d.name === varName);
  if (!hit) {
    const only = calls.length === 1 ? ` (this file's css({...}) is "${calls[0].name}")` : "";
    throw new PatchError(`no top-level "const ${varName} = css({...})" call found${only}${suggestSuffix(varName, topLevelNames(ast))}`);
  }
  return hit.declarator.init.arguments[0];
}

/**
 * Sets (or adds) one rule's declaration string in a `const <varName> =
 * css({...})` call -- e.g. `setCssRule(source, "styles", "button", "padding:
 * 8px 16px; border-radius: 4px;")`. `declText` is a plain CSS declaration
 * string, always quoted correctly; there's no raw-source form of this one.
 */
function setCssRule(source, varName, ruleName, declText) {
  if (typeof declText !== "string") {
    throw new PatchError(`setCssRule's declText must be a plain CSS declaration string, got ${typeof declText}`);
  }
  if (/^\s*[.#]?[\w-]*\s*\{[^{}]*\}\s*$/.test(declText) && !String(ruleName).startsWith("@")) warn(`setCssRule: declText is what goes between the braces ("padding: 8px;"); this one has a selector or braces of its own`);
  const ast = parseSource(source);
  const propsArg = requireCssCall(ast, varName);
  const ms = new MagicString(source);
  const existing = propsArg.properties.find((p) => p.type === "Property" && propKeyMatches(p.key, ruleName));
  if (existing) ms.overwrite(existing.value.start, existing.value.end, quoteLike(source, existing.value, declText));
  else insertItem(ms, source, bracketList(source, propsArg, propsArg.properties), `${keySource(ruleName)}: ${JSON.stringify(declText)}`);
  return ms.toString();
}

/** Removes one rule from a `const <varName> = css({...})` call -- the
 * delete-counterpart to setCssRule. */
function removeCssRule(source, varName, ruleName) {
  const ast = parseSource(source);
  const propsArg = requireCssCall(ast, varName);
  const idx = propsArg.properties.findIndex((p) => p.type === "Property" && propKeyMatches(p.key, ruleName));
  if (idx === -1) {
    throw new PatchError(`no css rule "${ruleName}" found in "${varName}"${suggestSuffix(ruleName, propsArg.properties.map(propName).filter((n) => n !== null))}`);
  }
  const ms = new MagicString(source);
  removeItem(ms, source, bracketList(source, propsArg, propsArg.properties), idx);
  return ms.toString();
}

const FRIED_RESERVED = new Set([
  "state", "action", "ui", "uid", "mount", "css", "onCss", "cssVar", "onRender", "nextTick", "createDatabase",
]);

/**
 * Renames a variable, action or function: its declaration and every place
 * that reads it. The one renamed is the file's own (top-level or imported)
 * `oldName`; another variable of the same name inside a function (a
 * parameter, a local) is a different one and stays. When only functions have
 * the name, all of those are renamed; `within` names the function to keep to.
 *
 * Property names (`obj.oldName`, `{ oldName: 1 }`) aren't the variable and
 * stay; a shorthand `{ oldName }`, where one word is both, becomes `{ oldName:
 * newName }`. Refuses a new name that something else in reach already has
 * (the two would become one), and fried.js's own API names.
 */
function renameSymbol(source, oldName, newName, within) {
  if (FRIED_RESERVED.has(oldName)) {
    throw new PatchError(`refusing to rename "${oldName}" -- it's a fried.js API name, not something a patch should touch`);
  }
  try { if (parse(`let ${newName}`, PARSE).body[0].declarations[0].id.name !== newName) throw 0; } catch { throw new PatchError(`can't rename "${oldName}" to ${JSON.stringify(newName)}: that is no name a variable can have`); }
  const ast = parseSource(source);
  if (oldName === newName) return source;
  const range = within ? resolveScope(source, ast, within) : ast;
  const inRange = (n) => n.start >= range.start && n.end <= range.end;
  const olds = [], news = [];
  eachName(ast, (node, ancestors, home) => {
    if (node.name === oldName) olds.push({ node, home, ancestors: [...ancestors] });
    else if (node.name === newName) news.push({ node, home, ancestors: [...ancestors] });
  });
  const homes = new Set(olds.map((o) => o.home));
  const top = scopes(ast).get(ast)?.has(oldName);
  const targets = olds.filter((o) => (within ? o.home && o.home !== ast && inRange(o.home) : top ? o.home === ast : true));
  const specifiers = [];                         // import { a }, export { a }: acorn-walk passes over them
  if (top && !within) {
    for (const node of ast.body) {
      const importing = node.type === "ImportDeclaration";
      if (importing || (node.type === "ExportNamedDeclaration" && !node.source)) for (const s of node.specifiers) if (s.local.name === oldName) specifiers.push({ s, importing });
    }
  }
  if (!targets.length && !specifiers.length) {
    throw new PatchError(within && olds.length
      ? `"${oldName}" isn't declared inside "${within}"${top ? " (it is the file's own: leave out within to rename it everywhere)" : ""}`
      : `no reference to "${oldName}" found to rename${within ? ` within "${within}"` : ""}${suggestSuffix(oldName, allIdentifierNames(ast))}`);
  }
  if (!top && !within && homes.size > 1) warn(`"${oldName}" is ${homes.size} separate variables, each inside its own function; all were renamed. Pass within: "<function>" to rename one`);

  // Would the new name mean something else where the old one is used, or the
  // renamed variable stand in front of something already called that?
  const map = scopes(ast), mine = new Set(targets.map((o) => o.home ?? ast));
  if (specifiers.length) mine.add(ast);
  const inside = (o, home) => o.ancestors.includes(home);
  const clash = [...mine].find((h) => map.get(h)?.has(newName)) ? news.find((n) => mine.has(n.home)) ?? { node: ast }
    : targets.map((o) => o.ancestors.slice(o.ancestors.lastIndexOf(o.home ?? ast) + 1).find((a) => map.get(a)?.has(newName))).filter(Boolean).map((node) => ({ node }))[0]
      ?? news.find((n) => [...mine].some((h) => inside(n, h) && !(n.home && n.ancestors.indexOf(n.home) > n.ancestors.indexOf(h))));
  if (clash) throw new PatchError(`can't rename "${oldName}" to "${newName}": "${newName}" already means something else there (line ${lineOf(source, clash.node.start)}) -- pick another name`);

  const ms = new MagicString(source);
  for (const { node, ancestors } of targets) {
    // Shorthand, `{ oldName }` or `{ oldName = 1 }`: one word that is the
    // property's name and the variable's. The property's stays. (acorn-walk
    // goes from an ObjectPattern to a property's value without the Property.)
    const up = ancestors[ancestors.length - 2], over = ancestors[ancestors.length - 3];
    const holder = up?.type === "AssignmentPattern" && up.left === node && over?.type === "ObjectPattern" ? over : up;
    const shorthand = up?.type === "Property" ? up.shorthand : holder?.type === "ObjectPattern" && holder.properties.some((p) => p.type === "Property" && p.shorthand && p.key.start === node.start);
    ms.overwrite(node.start, node.end, shorthand ? `${oldName}: ${newName}` : newName);
  }
  // The name on the other side of the module stays: "a as b".
  for (const { s, importing } of specifiers) {
    const outside = importing ? s.imported : s.exported;
    if (outside && outside.start === s.local.start) ms.overwrite(s.start, s.end, importing ? `${oldName} as ${newName}` : `${newName} as ${oldName}`);
    else ms.overwrite(s.local.start, s.local.end, newName);
  }
  // `export const total`: other files import it by that name.
  const exported = !within && ast.body.find((n) => n.type === "ExportNamedDeclaration" && n.declaration && (n.declaration.id ? n.declaration.id.name === oldName : n.declaration.declarations?.some((d) => patternNames(d.id).includes(oldName))));
  if (exported) warn(`"${oldName}" is exported: a file that imports it needs "${newName}" now`);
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
  for (const g of scope) for (const t of g.tools) if (t.name === toolName) hits.push({ ...t, group: g.group, holder: g.node });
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
  return hits[0];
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
    throw new PatchError(`tool "${toolName}" already exists in "${targetGroup}" -- use setToolDescription, setToolInput, or replaceFunction (its run)`);
  }
  warnUnknown(ast, parse(`(${toolDefSource}\n)`, PARSE), "addTool");
  const ms = new MagicString(source);
  insertItem(ms, source, bracketList(source, group.node, group.node.properties), `${keySource(toolName)}: ${toolDefSource.trim()}`);
  return ms.toString();
}

/** Removes a tool (or a route: see below) with its comments. */
function removeEntry(source, holder, prop) {
  const list = bracketList(source, holder, holder.properties), ms = new MagicString(source);
  removeItem(ms, source, list, list.items.findIndex((it) => it.node === prop));
  return ms.toString();
}

/** Removes a tool, by name (and group, as in setToolDescription). */
function removeTool(source, toolName, withinGroup) {
  const { prop, holder } = requireTool(parseSource(source), toolName, withinGroup);
  return removeEntry(source, holder, prop);
}

// -- Routes ------------------------------------------------------------------
// fried-serve's route table: `routes: { "GET /api/state": handler }`, or a
// `const routes = {...}`. (A handler is changed with replaceFunction, which
// finds it by its route.)

const ROUTE_RE = /^(?:(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) )?\/\S*$/;

function requireRoutes(source, ast) {
  const tables = [];
  walk.ancestor(ast, { ObjectExpression(node, _state, ancestors) { if (ownerName(node, ancestors[ancestors.length - 2]) === "routes" && ancestors[ancestors.length - 2].type !== "CallExpression") tables.push(node); } });
  if (tables.length === 1) return tables[0];
  throw new PatchError(tables.length
    ? `this file has ${tables.length} routes objects (lines ${tables.map((t) => lineOf(source, t.start)).join(", ")}) -- edit it directly`
    : `no routes object found (routes: { "GET /api/state": handler }, or const routes = {...}); a server that tests the path itself is edited directly`);
}

/** Adds a route: addRoute(source, "POST /api/say", "async ({ body }) => ({ ok: true })"). */
function addRoute(source, route, handlerSource) {
  if (typeof route !== "string" || !ROUTE_RE.test(route)) throw new PatchError(`addRoute's route is a method in capitals and a path, "GET /api/state", or a path alone for every method`);
  const ast = parseSource(source), table = requireRoutes(source, ast);
  if (table.properties.some((p) => propName(p) === route)) throw new PatchError(`route "${route}" is already there -- replaceFunction(source, "${route}", ...) gives it a new handler`);
  warnUnknown(ast, parsePiece(handlerSource, "(", ")", "addRoute", "handler"), "addRoute");
  const ms = new MagicString(source);
  insertItem(ms, source, bracketList(source, table, table.properties), `${JSON.stringify(route)}: ${handlerSource.trim()}`);
  return ms.toString();
}

/** Removes a route from the table. */
function removeRoute(source, route) {
  const table = requireRoutes(source, parseSource(source)), prop = table.properties.find((p) => propName(p) === route);
  if (!prop) throw new PatchError(`no route "${route}" found${suggestSuffix(route, table.properties.map(propName).filter(Boolean))}`);
  return removeEntry(source, table, prop);
}

/** Replaces a tool's description with a plain string (quoted for you, like
 * setCssRule's declText). `withinGroup` is required when the tool name is
 * in more than one group. */
function setToolDescription(source, toolName, newDescription, withinGroup) {
  if (typeof newDescription !== "string" || !newDescription) {
    throw new PatchError(`setToolDescription's newDescription must be a non-empty string, got ${typeof newDescription}`);
  }
  const ast = parseSource(source);
  const def = requireTool(ast, toolName, withinGroup).prop.value;
  const ms = new MagicString(source);
  const existing = findProp(def, ["description"]);
  if (existing) {
    ms.overwrite(existing.value.start, existing.value.end, quoteLike(source, existing.value, newDescription));
  } else {
    insertItem(ms, source, bracketList(source, def, def.properties), `description: ${JSON.stringify(newDescription)}`);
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
  const def = requireTool(ast, toolName, withinGroup).prop.value;
  const ms = new MagicString(source);
  const existing = findProp(def, ["input", "inputSchema"]);
  if (existing) {
    ms.overwrite(existing.value.start, existing.value.end, fitIndent(newInputSource.trim(), indentAt(source, existing.start)));
  } else {
    insertItem(ms, source, bracketList(source, def, def.properties), `input: ${newInputSource.trim()}`);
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
  const ms = new MagicString(source);
  insertItem(ms, source, bracketList(source, agents, agents.elements), agentSource);
  return ms.toString();
}

const OPS = {
  setProp, setPropValue, setChildText, addChild, addStatementAfter, removeChild, replaceChild,
  moveChild, removeStatement, setConst, addImport, renameSymbol, replaceFunction, addTemplateChild,
  setTemplateProp, setTemplatePropValue, setCssRule, removeCssRule, addTool, removeTool,
  setToolDescription, setToolInput, addRoute, removeRoute, addRosterAgent,
};

// What each op takes after the source, `within` and `place` being optional:
// for the check that every one was given, and for the shape of a call in the
// friction log.
const PARAMS = {
  setProp: ["key", "prop", "value", "within"],
  setPropValue: ["key", "prop", "value", "within"],
  setChildText: ["key", "oldText", "newText", "within"],
  addChild: ["key", "child", "within"],
  addStatementAfter: ["afterConst", "statement"],
  removeChild: ["key", "matcher", "within"],
  replaceChild: ["key", "matcher", "child", "within"],
  moveChild: ["key", "matcher", "place"],
  removeStatement: ["name"],
  setConst: ["name", "value"],
  addImport: ["names", "from"],
  replaceFunction: ["fnName", "function", "within"],
  addTemplateChild: ["fnName", "child", "place"],
  setTemplateProp: ["fnName", "prop", "value"],
  setTemplatePropValue: ["fnName", "prop", "value"],
  setCssRule: ["varName", "rule", "decl"],
  removeCssRule: ["varName", "rule"],
  renameSymbol: ["oldName", "newName", "within"],
  addTool: ["group", "toolName", "toolDef"],
  removeTool: ["toolName", "within"],
  setToolDescription: ["toolName", "description", "within"],
  setToolInput: ["toolName", "input", "within"],
  addRoute: ["route", "handler"],
  removeRoute: ["route"],
  addRosterAgent: ["agent"],
  patch: ["ops"],
  validate: [],
};

function checkArgs(op, args) {
  const names = PARAMS[op], missing = names.filter((n, i) => n !== "within" && n !== "place" && i + 1 >= args.length);
  if (missing.length && args.length) throw new PatchError(`${op}(source, ${names.map((n) => (n === "within" || n === "place" ? `${n}?` : n)).join(", ")}) is missing ${missing.join(", ")}`);
}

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
 * transaction: each op re-parses the previous op's output. Fails on the
 * first op that throws, with the step number and op name in the error, and
 * always validates the final result before returning it -- a batch that
 * produces broken source is not a successful patch. What a step uses and a
 * later one declares is fine; a name nothing declares in the end is warned
 * about.
 */
function patch(source, ops) {
  if (!Array.isArray(ops)) throw new PatchError(`patch(source, ops): ops is an array of { op: "setProp", args: ["save", "disabled", "true"] }, got ${ops === null ? "null" : typeof ops}`);
  let current = source;
  const held = holding = [];
  try {
    ops.forEach((step, i) => {
      const fn = Object.hasOwn(OPS, step?.op) ? OPS[step.op] : null;
      if (!fn) {
        throw new PatchError(`unknown patch op "${step?.op}" (step ${i})${suggestSuffix(step?.op, Object.keys(OPS))}`);
      }
      try {
        if (!Array.isArray(step.args)) throw new PatchError(`a step is { op: "${step.op}", args: [${PARAMS[step.op].filter((n) => n !== "within" && n !== "place").join(", ")}] }`);
        checkArgs(step.op, [current, ...step.args]);
        current = fn(current, ...step.args);
      } catch (err) {
        throw new PatchError(`step ${i} ("${step.op}") failed: ${err.message}`);
      }
    });
  } finally { holding = null; }
  const result = validate(current);
  if (!result.ok) {
    const where = typeof result.line === "number" ? ` at line ${result.line}, column ${result.column}` : "";
    throw new PatchError(`batched patch produced invalid source${where}: ${result.error}`);
  }
  held.forEach(warn);
  if (ops.length && !/^\s*\{/.test(current)) {
    const before = freeNames(parse(source, PARSE)), after = freeNames(parse(current, PARSE)).filter((n) => !before.includes(n));
    if (after.length) warn(`after these steps the file uses ${after.map((n) => `"${n}"`).join(", ")}, which it neither imports nor declares: the page stops there with a ReferenceError`);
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
 *
 * A file that parses can still name something it doesn't have. For a file
 * with imports, those names come back as `undeclared` (left out when there
 * are none; `ok` stays true, since a page may define globals of its own).
 */
function validate(source) {
  try {
    if (typeof source !== "string") throw new PatchError(`validate takes the file's text, got ${source === null ? "null" : typeof source}`);
    const ast = parse(source, PARSE), undeclared = ast.body.some((n) => n.type === "ImportDeclaration") ? freeNames(ast) : [];
    return undeclared.length ? { ok: true, undeclared } : { ok: true };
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
// var and calls the op, after checking that its arguments are all there and
// taking a file's Windows line endings off (they go back on). With it set, each call also appends one line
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

const NEAREST_WINDOW_MS = 60_000;
const lastFailure = new Map();

function frictionShape(op, args) {
  if (op === "patch") {
    const steps = Array.isArray(args[1]) ? args[1] : [];
    const names = steps.map((s) => (s && Object.hasOwn(OPS, s.op) ? s.op : "?"));
    return `patch(ops:${names.join(",")})`.slice(0, 300);
  }
  const names = PARAMS[op].filter((_, i) => args[i + 1] !== undefined);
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

function instrument(op, run) {
  // A file with Windows line endings throughout keeps them, new lines included.
  const impl = (...args) => {
    checkArgs(op, args);
    const source = args[0];
    if (op === "validate" || typeof source !== "string" || !source.includes("\r\n") || /(^|[^\r])\n/.test(source)) return run(...args);
    return run(source.replaceAll("\r\n", "\n"), ...args.slice(1)).replaceAll(/\r?\n/g, "\r\n");
  };
  const wrapped = {
    [op](...args) {
      const file = typeof process === "undefined" ? undefined : process.env.FRIED_FRICTION_LOG;
      if (!file) return impl(...args);
      return callLogged(file, op, impl, args);
    },
  }[op];
  Object.defineProperty(wrapped, "length", { value: run.length });
  return wrapped;
}

const setPropExport = instrument("setProp", setProp);
const setPropValueExport = instrument("setPropValue", setPropValue);
const setChildTextExport = instrument("setChildText", setChildText);
const addChildExport = instrument("addChild", addChild);
const moveChildExport = instrument("moveChild", moveChild);
const addStatementAfterExport = instrument("addStatementAfter", addStatementAfter);
const removeChildExport = instrument("removeChild", removeChild);
const replaceChildExport = instrument("replaceChild", replaceChild);
const removeStatementExport = instrument("removeStatement", removeStatement);
const setConstExport = instrument("setConst", setConst);
const addImportExport = instrument("addImport", addImport);
const replaceFunctionExport = instrument("replaceFunction", replaceFunction);
const addTemplateChildExport = instrument("addTemplateChild", addTemplateChild);
const setTemplatePropExport = instrument("setTemplateProp", setTemplateProp);
const setTemplatePropValueExport = instrument("setTemplatePropValue", setTemplatePropValue);
const setCssRuleExport = instrument("setCssRule", setCssRule);
const removeCssRuleExport = instrument("removeCssRule", removeCssRule);
const renameSymbolExport = instrument("renameSymbol", renameSymbol);
const addToolExport = instrument("addTool", addTool);
const removeToolExport = instrument("removeTool", removeTool);
const setToolDescriptionExport = instrument("setToolDescription", setToolDescription);
const setToolInputExport = instrument("setToolInput", setToolInput);
const addRouteExport = instrument("addRoute", addRoute);
const removeRouteExport = instrument("removeRoute", removeRoute);
const addRosterAgentExport = instrument("addRosterAgent", addRosterAgent);
const patchExport = instrument("patch", patch);
const validateExport = instrument("validate", validate);

export {
  setPropExport as setProp,
  setPropValueExport as setPropValue,
  setChildTextExport as setChildText,
  addChildExport as addChild,
  moveChildExport as moveChild,
  addStatementAfterExport as addStatementAfter,
  removeChildExport as removeChild,
  replaceChildExport as replaceChild,
  removeStatementExport as removeStatement,
  setConstExport as setConst,
  addImportExport as addImport,
  replaceFunctionExport as replaceFunction,
  addTemplateChildExport as addTemplateChild,
  setTemplatePropExport as setTemplateProp,
  setTemplatePropValueExport as setTemplatePropValue,
  setCssRuleExport as setCssRule,
  removeCssRuleExport as removeCssRule,
  renameSymbolExport as renameSymbol,
  addToolExport as addTool,
  removeToolExport as removeTool,
  setToolDescriptionExport as setToolDescription,
  setToolInputExport as setToolInput,
  addRouteExport as addRoute,
  removeRouteExport as removeRoute,
  addRosterAgentExport as addRosterAgent,
  patchExport as patch,
  validateExport as validate,
};
