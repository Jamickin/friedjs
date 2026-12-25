// Small edits to one element of a Shopify theme file, found by its
// data-ai-key (shopify-injector.js puts those in). Text in, text out: read
// the file, call these, write it back. See CLAUDE-SHOPIFY.md.
export class PatchError extends Error {}

export const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

// Parts of a theme file that hold no HTML of the page: a "<" in a script, a
// section's schema or a comment is not a tag.
const NOT_HTML = /<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|\{%-?\s*(schema|javascript|stylesheet|style|comment|raw|doc)\b[\s\S]*?\{%-?\s*end\1\s*-?%\}|\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g;
/** The [start, end) of every part of `source` that isn't the page's HTML. */
export const notHtml = (source) => [...source.matchAll(NOT_HTML)].map((m) => [m.index, m.index + m[0].length]);

// Where the tag that begins at `from` ends: at a ">" that is neither in a
// quoted value nor in Liquid ({% if a > 1 %}).
function tagEnd(source, from) {
  let quote = '';
  for (let i = from; i < source.length; i++) {
    const two = source.slice(i, i + 2);
    if (two === '{%' || two === '{{') {
      const close = source.indexOf(two === '{%' ? '%}' : '}}', i + 2);
      if (close === -1) return -1;
      i = close + 1;
    } else if (quote) { if (source[i] === quote) quote = ''; }
    else if (source[i] === '"' || source[i] === "'") quote = source[i];
    else if (source[i] === '>') return i;
  }
  return -1;
}

// Finds the start and end indices of the opening tag that has this key.
function findOpeningTag(source, key) {
  const keys = [...source.matchAll(/data-ai-key=(["'])(.*?)\1/g)], hits = keys.filter((m) => m[2] === key);
  if (!hits.length) {
    const names = [...new Set(keys.map((m) => m[2]))];
    throw new PatchError(`Key "${key}" not found. ${names.length ? `This file has ${shortKeys(names)}.` : 'This file has no keys: run shopify-injector.js on the theme first.'}`);
  }
  if (hits.length > 1) throw new PatchError(`Key "${key}" is on ${hits.length} elements in this file (a copied piece keeps its keys): run shopify-injector.js again, which gives the copies keys of their own.`);

  // (The "<" of the tag it stands in, not one in Liquid between the two.)
  let startIdx = -1;
  for (let i = source.lastIndexOf('<', hits[0].index); i >= 0; i = source.lastIndexOf('<', i - 1)) if (/^<[a-zA-Z]/.test(source.slice(i, i + 2)) && tagEnd(source, i) > hits[0].index) { startIdx = i; break; }
  if (startIdx === -1) throw new PatchError(`Malformed tag for key "${key}": its "<" or ">" is missing.`);
  const endIdx = tagEnd(source, startIdx), tagName = /^<([a-zA-Z0-9-]+)/.exec(source.slice(startIdx))[1].toLowerCase();
  return { start: startIdx, end: endIdx + 1, tagName, isVoid: VOID_TAGS.has(tagName) || source[endIdx - 1] === '/' };
}

// The second and later branches of every {% if %}, {% unless %} and {% case
// %}: a theme often opens a tag once in each branch and closes it once for
// all, so only the first branch counts. (Not one that `from` stands in.)
function otherBranches(source, from) {
  const out = [], open = [];
  for (const m of source.matchAll(/\{%-?\s*(if|unless|case|elsif|else|when|endif|endunless|endcase)\b[\s\S]*?%\}/g)) {
    const word = m[1], top = open[open.length - 1];
    if (/^(if|unless|case)$/.test(word)) { open.push({ word, seen: 0, start: -1 }); continue; }
    if (!top) continue;
    if (top.start >= 0) { if (!(top.start <= from && from <= m.index)) out.push([top.start, m.index]); top.start = -1; }
    if (word.startsWith('end')) { open.pop(); continue; }
    // (A case's first {% when %} opens its first branch.)
    if (top.word !== 'case' || top.seen++) top.start = m.index;
  }
  return out;
}

// Finds the closing tag for a given opening tag
function findClosingTag(source, openingTagInfo, key) {
  const tag = openingTagInfo.tagName;
  const skip = [...notHtml(source), ...otherBranches(source, openingTagInfo.end)];
  const tagRegex = new RegExp(`<(/)?${tag}(?![\\w-])`, 'gi');
  tagRegex.lastIndex = openingTagInfo.end;
  let depth = 1, match;
  while ((match = tagRegex.exec(source)) !== null) {
    if (skip.some(([a, b]) => a <= match.index && match.index < b)) continue;
    const end = tagEnd(source, match.index);
    if (end === -1) break;
    if (match[1]) depth--; else if (source[end - 1] !== '/') depth++;
    if (depth === 0) return { start: match.index, end: end + 1 };
  }
  throw new PatchError(`Could not find the closing </${tag}> for key "${key}": it may be closed in another file, or in a Liquid branch. Edit this one by hand.`);
}

function requireInside(source, key) {
  const op = findOpeningTag(source, key);
  if (op.isVoid) throw new PatchError(`Key "${key}" is a <${op.tagName}>, which can't hold anything: use setAttr, or addChild on the element round it.`);
  return { op, cl: findClosingTag(source, op, key) };
}

/** The attributes of an opening tag: name, whole range, and whether Liquid decides if it is there. */
function attributes(source, op) {
  const out = [], piece = '(?:\\{%[\\s\\S]*?%\\}|\\{\\{[\\s\\S]*?\\}\\}|', at = op.start + 1 + op.tagName.length;
  const re = new RegExp(`\\{%-?\\s*(end)?(if|unless|case|for)\\b[\\s\\S]*?%\\}|\\{%[\\s\\S]*?%\\}|\\{\\{[\\s\\S]*?\\}\\}|([^\\s"'<>/={]+)(?:\\s*=\\s*("${piece}[^"])*"|'${piece}[^'])*'|${piece}[^\\s"'>])+))?`, 'g');
  re.lastIndex = at;
  let depth = 0, m;
  while ((m = re.exec(source)) !== null && m.index < op.end - 1) {
    if (m[2]) depth += m[1] ? -1 : 1;
    else if (m[3]) out.push({ name: m[3].toLowerCase(), start: m.index, end: m.index + m[0].length, conditional: depth > 0 });
  }
  return out;
}

// A value as it stands between double quotes. Quotes inside Liquid are
// Liquid's own; one outside it would end the attribute early.
const quoted = (value) => String(value).replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|"/g, (m) => (m === '"' ? '&quot;' : m));

/** Sets an attribute, or adds it: however it was written before (in single
 * quotes, with no quotes, with no value). */
export function setAttr(source, key, attrName, attrValue) {
  const op = findOpeningTag(source, key), text = `${attrName}="${quoted(attrValue)}"`;
  const same = attributes(source, op).filter((a) => a.name === attrName.toLowerCase()), had = same.find((a) => !a.conditional) ?? same[0];
  if (had) {
    if (had.conditional) console.warn(`shopify-patcher: "${attrName}" of "${key}" stands inside a Liquid condition, so the new value only counts when that is true`);
    return source.slice(0, had.start) + text + source.slice(had.end);
  }
  const at = source[op.end - 2] === '/' ? op.end - 2 : op.end - 1;
  return source.slice(0, at).trimEnd() + ' ' + text + source.slice(at);
}

/** Replaces everything inside the element with `newText` (HTML or Liquid as well as text). */
export function setChildText(source, key, newText) {
  const { op, cl } = requireInside(source, key);
  return source.slice(0, op.end) + newText + source.slice(cl.start);
}

/** Puts `html` at the end of the element: on a line of its own when the
 * closing tag has one, else right before that tag (a new line there would show
 * as a space). */
export function addChild(source, key, html) {
  const { op, cl } = requireInside(source, key);
  const line = source.lastIndexOf('\n', cl.start - 1) + 1, indent = source.slice(line, cl.start);
  if (line <= op.start || indent.trim()) return source.slice(0, cl.start) + html + source.slice(cl.start);
  const before = source.slice(op.end, line).trimEnd().split('\n'), last = before[before.length - 1];
  const inner = before.length > 1 && last.trim() ? /^\s*/.exec(last)[0] : indent + '  ';
  // (Deeper than the closing tag, whatever a child before it did.)
  const pad = inner.length > indent.length ? inner : indent + '  ', eol = source.includes('\r\n') ? '\r\n' : '\n';
  return source.slice(0, line) + pad + html.split(/\r?\n/).join(eol + pad) + eol + source.slice(line);
}

/** Keys in few words: "header-1..8 header-patched-1". */
export function shortKeys(keys) {
  const out = [];
  for (const key of keys) {
    const m = /^(.*)-(\d+)$/.exec(key), last = out[out.length - 1];
    if (m && last?.base === m[1] && Number(m[2]) === last.to + 1) last.to++;
    else out.push(m ? { base: m[1], from: Number(m[2]), to: Number(m[2]) } : { key });
  }
  return out.map((r) => r.key ?? (r.from === r.to ? `${r.base}-${r.from}` : `${r.base}-${r.from}..${r.to}`)).join(' ');
}
