// fried.js — fast, small, AI-first reactive UI runtime.
// Real JS, ES modules, no build step, no special syntax.
// API: mount state action ui uid css cssVar onRender nextTick render
//      createRoot island effect (0.27.0: independent roots)
//
// This file is a merge of two independently-evolved iterations of
// fried.js: the vnode-based rewrite (real virtual-node objects from
// ui(), DOM created lazily by createDom, SVG support, a prefix/suffix
// trim before the keyed-Map reconciliation fallback) is the base, because
// it is the more advanced runtime architecture of the two. Two real,
// independently-verified fixes from the other iteration are folded in on
// top of it -- see the comments at their call sites below for why each
// exists:
//   1. hydrateAttrs updating _friedKey/data-fried-key on prop change
//      (previously: a node's key was set once at creation and never
//      touched again, going stale across a keyed<->unkeyed transition at
//      the same list position).
//   2. hydrateChildren's keyed-Map fallback walking already-placed nodes
//      by object reference (cur.nextSibling) instead of indexing the live
//      childNodes list by position every iteration (previously O(n^2) at
//      list scale -- a ~50k-row rebuild measured at 35+ seconds before
//      this fix, a few hundred ms after).

// Kept equal to package.json "version" and the top CHANGELOG.md entry
// (asserted by tests/version.test.js).
export const VERSION = "0.31.0";

const perf = typeof performance !== "undefined" ? performance : null;
const t = () => perf?.now() ?? 0;

let root, renderFn, pendingRender = false, renderHooks = [];

// Drawn as SVG wherever they stand; every other tag is SVG when it stands
// inside an <svg> (createDom is told), so defs, ellipse, a gradient, use,
// title and the rest need no list here.
const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_TAGS = new Set(["svg", "path", "circle", "g", "rect", "line", "polygon", "polyline", "text"]);
// ui() lowers every tag, but SVG's names are case-sensitive.
const SVG_CASE = {};
for (const name of ("linearGradient radialGradient clipPath foreignObject textPath animateMotion animateTransform " +
  "feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap " +
  "feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode " +
  "feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence").split(" ")) SVG_CASE[name.toLowerCase()] = name;
// Is a child of this element an SVG element?
const svgInside = (el) => el != null && el.namespaceURI === SVG_NS && el._friedTag !== "foreignobject";

export function mount(fn, el)  { renderFn = fn; root = el; render(undefined); }
export function onRender(fn)   { renderHooks.push(fn); return () => { renderHooks = renderHooks.filter(h => h !== fn); }; }
export function nextTick(fn)   { return fn ? queueMicrotask(fn) : new Promise(r => queueMicrotask(() => r(undefined))); }
export function uid()          { return Math.random().toString(36).slice(2, 10); }

// -- Roots ----------------------------------------------------------------
// mount() keeps one root that redraws on every state change and every
// action, exactly as before 0.27.0. createRoot(), island() and effect()
// make scoped roots instead: while one runs, every state it reads is
// recorded, and it runs again only when one of those states is set (or
// when its own render() is called). A large app draws each area as its own
// root, so typing in one field no longer rebuilds every list on the page.

let current = null;              // the scoped root running right now, if any
const dirty = new Set();         // scoped roots waiting to run again
let mountDirty = false;          // the mount() root waits to redraw

function scheduleRender(all) {
  if (all) mountDirty = true;
  if (pendingRender) return;
  pendingRender = true;
  queueMicrotask(flush);
}

// Runs everything that is waiting: the mount() root, then the scoped roots.
// pendingRender stays true throughout, so a state set while this runs is
// picked up by this loop, not by a new microtask: that is what makes the
// 100-pass limit hold (a cycle that queued microtasks would never let the
// page draw or take a tap again). One root that throws doesn't stop the
// others; its error is thrown once they have all run.
function flush() {
  const errors = [];
  const run = (fn, r) => { try { fn(r); } catch (err) { errors.push(err); } };
  for (let pass = 0; (mountDirty || dirty.size > 0) && pass < 100; pass++) {
    if (mountDirty) { mountDirty = false; run(render, undefined); }
    const batch = [...dirty];
    dirty.clear();
    for (const r of batch) {
      if (r.el && r.seen && r.el.isConnected === false) { stopRoot(r); continue; }
      run(runRoot, r);
    }
  }
  pendingRender = false;
  if (mountDirty || dirty.size > 0) {
    mountDirty = false;
    dirty.clear();
    console.error("fried: stopped after 100 redraws in a row. Something that runs on every draw (a view, an effect, an onRender hook) sets a state that draws it again.");
  }
  if (errors.length > 0) throw errors[0];
}

function forget(r) {
  for (const subs of r.deps) subs.delete(r);
  r.deps.clear();
}

function stopRoot(r) {
  if (!r.alive) return;
  r.alive = false;
  forget(r);
  dirty.delete(r);
  if (typeof r.cleanup === "function") { try { r.cleanup(); } catch (_) {} }
  r.cleanup = null;
}

function runRoot(r) {
  if (!r.alive) return;
  dirty.delete(r);
  forget(r);
  if (typeof r.cleanup === "function") { try { r.cleanup(); } catch (_) {} r.cleanup = null; }
  const prev = current;
  current = r;
  let out;
  try { out = r.fn(); } finally { current = prev; }
  if (!r.el) { r.cleanup = typeof out === "function" ? out : null; return; }
  paint(r.el, out);
  if (r.el.isConnected) r.seen = true;
}

// Draws a virtual tree into `el`, reusing whatever fried drew there last.
// A view may be plain text; text drawn before (or a "Loading…" written in the
// page) gives way to what is drawn now.
function paint(el, vnode) {
  if (typeof vnode === "string" || typeof vnode === "number") {
    if (el.textContent !== String(vnode) || el.firstElementChild) el.textContent = String(vnode);
    return;
  }
  if (!vnode) { el.textContent = ""; return; }
  if (el.firstElementChild) hydrate(el.firstElementChild, vnode);
  else { el.textContent = ""; el.appendChild(createDom(vnode, svgInside(el))); }
}

// createRoot(fn, el) -> { render, destroy, element }: draws fn() into el
// now, then again whenever a state fn() read is set. destroy() stops it and
// empties el.
export function createRoot(fn, el) {
  const r = { fn, el, deps: new Set(), alive: true, seen: false, cleanup: null };
  runRoot(r);
  return {
    render: () => runRoot(r),
    destroy: () => { stopRoot(r); if (el) el.textContent = ""; },
    get element() { return el; },
  };
}

// effect(fn) -> stop: runs fn now and again whenever a state it read is
// set, after the screen has been drawn. If fn returns a function, that is
// called before the next run and when it stops.
export function effect(fn) {
  const r = { fn, el: null, deps: new Set(), alive: true, seen: false, cleanup: null };
  runRoot(r);
  return () => stopRoot(r);
}

// island(key, fn, props?, tag?) -> a node for a parent's tree that fried
// leaves alone; its own root draws fn() inside it. The root starts when the
// element is made and stops when it leaves the page. `key` names the
// island and must be unique on the page. The island redraws when a state
// it read is set, not when its parent redraws.
const islands = new Map();
export function island(key, fn, props = {}, tag = "div") {
  let entry = islands.get(key);
  if (!entry) {
    entry = { fn, root: null, ref: null };
    entry.ref = (el) => {
      if (entry.root) { entry.root.destroy(); entry.root = null; }
      if (el) entry.root = createRoot(() => entry.fn(), el);
    };
    islands.set(key, entry);
  }
  entry.fn = fn;
  return ui(tag, { ...props, key, ref: entry.ref, own: true }, []);
}

export function render(undefined) {
  if (!root || !renderFn) return;
  const t0 = t(), nextVnode = renderFn(), tTree = t() - t0;
  const t1 = t();
  paint(root, nextVnode);
  if (!nextVnode) return;
  const tHydrate = t() - t1;
  for (const h of renderHooks) { try { h({ tTree, tHydrate, tTotal: tTree + tHydrate, timestamp: Date.now() }); } catch (_) {} }
}

// -- CSS Engine ----------------------------------------------------------
// css(rules) injects a <style> tag once, dedupes by content, returns class map.
// cssVar(name, val?) gets/sets CSS custom properties — zero re-render cost.

let _sheet = null;
const _cssCache = new Map(); // decl string → generated class name

function ensureSheet() {
  if (_sheet) return;
  const el = document.createElement("style");
  el.id = "fried-css";
  document.head.appendChild(el);
  _sheet = el.sheet;
}

// Two kinds of key beyond a plain class name (added in 0.6.0, from friction
// building a game HUD: a hover state and a blinking caret had no home):
//   "btn:hover", "row::after", "item:not(:last-child)"
//       a state or pseudo-element of the class named before the first colon,
//       which must be a plain key of the same call. That class is then NOT
//       deduped by content: it gets a name of its own, so the pseudo rule
//       can't leak onto another name that happens to share its declarations.
//   "@keyframes blink", "@media (max-width: 700px)"
//       an at-rule, inserted once, verbatim; its value is the rule's body.
//   "bar@(min-width: 640px)"  (0.27.0)
//       the class named before the "@", changed at that width (any media
//       query in the brackets). Like a state, the class then gets a name of
//       its own. This is what a utility framework's "sm:" prefix gives: the
//       generated class names can't be written into a plain @media body.
// None of these kinds adds a key to the returned map.
const atWidth = (name) => {
  const at = name.indexOf("@");
  if (at <= 0) return -1;
  const colon = name.indexOf(":");
  return colon < 0 || at < colon ? at : -1;
};
// Where a state key's selector starts: the first ":" or "[" ("btn:hover",
// "tab[aria-current=page]"), or -1 for a plain name.
function stateCut(name) {
  const colon = name.indexOf(":"), bracket = name.indexOf("[");
  if (colon <= 0) return bracket;
  return bracket > 0 && bracket < colon ? bracket : colon;
}

export function css(rules) {
  ensureSheet();
  const out = {};
  const insert = (text) => _sheet.insertRule(text, _sheet.cssRules.length);
  let withStates = null;
  for (const name in rules) {
    const at = atWidth(name);
    const colon = stateCut(name);
    const cut = at > 0 ? at : colon > 0 && name.charAt(0) !== "@" ? colon : -1;
    if (cut > 0) (withStates || (withStates = new Set())).add(name.slice(0, cut));
  }
  for (const name in rules) {
    const decl = rules[name];
    if (name.charAt(0) === "@") {
      const key = name + "{" + decl;
      if (!_cssCache.has(key)) { _cssCache.set(key, ""); insert(`${name}{${decl}}`); }
      continue;
    }
    if (atWidth(name) > 0 || stateCut(name) > 0) continue;
    const own = withStates !== null && withStates.has(name);
    const key = own ? name + "{" + decl : decl;
    let cls = _cssCache.get(key);
    if (!cls) {
      cls = "f" + _cssCache.size.toString(36);
      _cssCache.set(key, cls);
      insert(`.${cls}{${decl}}`);
    }
    out[name] = cls;
  }
  if (withStates !== null) {
    for (const name in rules) {
      const at = atWidth(name);
      if (at > 0) {
        const base = out[name.slice(0, at)];
        if (!base) continue;
        const query = name.slice(at + 1).trim();
        const key = base + "@" + query + "{" + rules[name];
        if (!_cssCache.has(key)) { _cssCache.set(key, ""); insert(`@media ${query}{.${base}{${rules[name]}}}`); }
        continue;
      }
      const colon = stateCut(name);
      if (colon <= 0 || name.charAt(0) === "@") continue;
      const base = out[name.slice(0, colon)];
      if (!base) continue;
      const key = base + name.slice(colon) + "{" + rules[name];
      if (!_cssCache.has(key)) { _cssCache.set(key, ""); insert(`.${base}${name.slice(colon)}{${rules[name]}}`); }
    }
  }
  return out;
}

export function cssVar(name, value) {
  if (value === undefined) return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  document.documentElement.style.setProperty(name, String(value));
}

// -- DOM Reconciliation --------------------------------------------------
// ui(tag, props, children) returns a lightweight virtual node (a plain
// object), not a real DOM element -- createDom() below is the only place
// that actually touches the DOM to build one, and it's only called when
// hydrate/hydrateChildren decide a real new node is needed (an existing
// node with the same key/tag is reused in place instead). This keeps a
// render pass cheap even for subtrees that end up entirely reused.

// One listener per event for the life of an element; it calls whatever
// handler the element has now. `_friedOn` remembers which are in place: going
// by the current handlers instead added a second one when a handler was
// taken away and given back (a tap then ran it twice).
function listen(el, evt) {
  const on = el._friedOn || (el._friedOn = Object.create(null));
  if (on[evt]) return;
  on[evt] = true;
  el.addEventListener(evt, e => el._friedHandlers?.[evt]?.(e));
}

// Picks the option a <select>'s value names, if it has one. Its options are
// its children, so this only works once they are there.
function pickOption(el, value) {
  const want = value == null ? "" : String(value);
  if (el.value === want) return;
  const options = el.options || [];
  if (options.length === 0) { el.value = want; return; }
  for (const o of options) if (o.value === want) { el.value = want; return; }
}

function createDom(v, inSvg = false) {
  if (typeof v === "string" || typeof v === "number") return document.createTextNode(String(v));

  const isSvg = inSvg || SVG_TAGS.has(v.tag);
  const el = isSvg ? document.createElementNS(SVG_NS, SVG_CASE[v.tag] || v.tag) : document.createElement(v.tag);

  el._friedKey = v._friedKey;
  el._friedHandlers = v._friedHandlers;
  el._friedProps = v.props;
  el._friedTag = v.tag;
  if (v.props?.ref) v.props.ref(el);
  // Mirror the key onto a real DOM attribute (not just the internal
  // _friedKey property) so `[data-fried-key="..."]` queries -- used
  // throughout this project's own tests, verify scripts, and by anyone
  // debugging in devtools -- actually work.
  if (v._friedKey != null) el.setAttribute("data-fried-key", v._friedKey);

  for (const evt in v._friedHandlers) listen(el, evt);
  // A phone keyboard (and any IME) builds a word before it commits it;
  // writing the field's value in the middle of that breaks the word, so
  // hydrateAttrs leaves a field alone while it is composing.
  if (v.tag === "input" || v.tag === "textarea") {
    el.addEventListener("compositionstart", () => { el._friedComposing = true; });
    el.addEventListener("compositionend", () => { el._friedComposing = false; });
  }

  for (const k in v.props) {
    const val = v.props[k];
    if (k === "key" || k === "own" || k === "ref" || k === "value") continue;
    if (k === "class") {
      if (isSvg) el.setAttribute("class", val); else el.className = val;
    } else if (k === "checked") el.checked = !!val;
    else if (k.startsWith("on")) {}
    else if (val !== false && val != null) el.setAttribute(k, val);
  }

  // An element marked `own` belongs to another root (an island): its
  // children are that root's to draw.
  if (!v.props?.own) {
    const inside = isSvg && v.tag !== "foreignobject";
    for (let i = 0; i < v.children.length; i++) {
      el.appendChild(createDom(v.children[i], inside));
    }
  }

  // `value` goes on last: a <select> needs its options and a range its min,
  // max and step first, or the browser clamps or drops the value (a slider
  // from 0 to 200 at 150 came out at 100, a select always at its first
  // option). Written through the `.value` property, not setAttribute:
  // <textarea> has no "value" attribute to reflect, so a pre-filled one
  // would render empty. <input> does (defaultValue, form.reset()), so it is
  // set too, on everything else, and a fresh element resets to that value.
  if (v.props && "value" in v.props) {
    const val = v.props.value, vStr = val == null ? "" : String(val);
    if (v.tag === "select") pickOption(el, val);
    else {
      el.value = vStr;
      if (v.tag !== "textarea") el.setAttribute("value", vStr);
    }
  }
  return el;
}

const EMPTY = {};

function hydrate(o, n) {
  const isTextN = typeof n === "string" || typeof n === "number";
  if (o.nodeType === 3 && isTextN) {
    if (o.nodeValue != n) o.nodeValue = String(n);
    return o;
  }

  const tagO = o._friedTag ?? (o.tagName ? o.tagName.toLowerCase() : null);
  const tagN = isTextN ? null : n.tag; // n.tag is already lowercase from ui()

  if (o.nodeType !== (isTextN ? 3 : 1) || tagO !== tagN) {
    const newEl = createDom(n, svgInside(o.parentNode));
    o.replaceWith(newEl);
    return newEl;
  }

  // A <select> loses its choice when its options change, and can't take a
  // value whose option isn't there yet: settle it once they are drawn.
  const isSelect = tagN === "select" && n.props != null && n.props.value != null;
  const wasValue = isSelect ? o._friedProps?.value : null, wasShown = isSelect ? o.value : null;

  hydrateAttrs(o, n);
  if (!n.props?.own) hydrateChildren(o, n);
  if (isSelect && (wasValue !== n.props.value || o.value !== wasShown)) pickOption(o, n.props.value);
  return o;
}

function hydrateAttrs(o, n) {
  const op = o._friedProps || EMPTY, np = n.props || EMPTY;
  const isSvg = o.namespaceURI === "http://www.w3.org/2000/svg";
  let valueSkipped = false;

  for (const k in np) {
    const nv = np[k];
    if (op[k] === nv) continue;
    if (k === "class") {
      if (isSvg) o.setAttribute("class", nv || "");
      else o.className = nv || "";
    } else if (k === "checked") o.checked = !!nv;
    else if (k === "value")   {} // after the loop
    else if (k === "own")     {}
    else if (k === "ref")     { if (op.ref !== nv) { if (op.ref) op.ref(null); if (nv) nv(o); } }
    // Fixed: this used to be lumped in with the "skip, key is set only at
    // creation" branch below, so a node's key could go stale forever once
    // it was reused across a render where the key itself changed (most
    // visibly: a slot flipping between a keyed and an unkeyed ui() call).
    // Now the key is treated like any other prop and kept in sync, both
    // the internal _friedKey and the DOM-visible data-fried-key attribute.
    else if (k === "key")     { o._friedKey = nv; if (nv == null) o.removeAttribute("data-fried-key"); else o.setAttribute("data-fried-key", nv); }
    else if (k.startsWith("on")) { if (typeof nv === "function") listen(o, k.slice(2).toLowerCase()); }
    else if (nv === false || nv == null)   o.removeAttribute(k);
    else                                   o.setAttribute(k, nv);
  }

  // Last, so a range already has its new min, max and step. writeValue may
  // hold the write back (someone is typing): then `nv` was never applied and
  // must not become the tracked value below, or a later render with the same
  // `nv` would believe the field already shows it.
  // (A <select>'s is settled in hydrate, once its options are drawn.)
  if ("value" in np && op.value !== np.value && n.tag !== "select") { if (!writeValue(o, op.value, np.value)) valueSkipped = true; }

  for (const k in op) {
    if (k in np) continue;
    if (k === "class") {
      if (isSvg) o.removeAttribute("class");
      else o.className = "";
    } else if (k === "checked") o.checked = false;
    else if (k === "key")     { o._friedKey = undefined; o.removeAttribute("data-fried-key"); }
    else if (k === "ref")     { if (op.ref) op.ref(null); }
    else if (k === "own")     {}
    else if (!k.startsWith("on")) o.removeAttribute(k);
  }

  o._friedHandlers = n._friedHandlers;
  // If the value write above was skipped (input focused), keep the tracked
  // value at what's actually on screen rather than adopting `nv` -- so the
  // next render, if `nv` is still different from the real DOM value, tries
  // the write again instead of believing it already happened.
  o._friedProps = valueSkipped ? { ...np, value: op.value } : np;
}

// Writes a field's value after the app changed it (0.27.0). Returns false
// when the write was held back, so the caller keeps tracking the old value
// and tries again on a later render.
//   - Not focused: write.
//   - Composing (a phone keyboard mid-word): hold back.
//   - Focused, typed into, and the app's new value is a non-empty start of
//     what is in the field: the app is behind the typing (a debounced state), hold back.
//   - Focused otherwise: the app means it (cleared on send, a suggestion
//     put in), so write, and keep the cursor where it was relative to the
//     text after it when that text is unchanged.
const PICKED = new Set(["range", "color", "date", "month", "week", "time", "datetime-local", "checkbox", "radio", "button", "submit", "reset"]);
// Is this a field someone types into? A menu or a slider is picked from, so
// "1" for a slider at "10" is the app's own choice, not the app lagging.
const isTyped = (o) => o._friedTag === "textarea" || (o._friedTag === "input" && !PICKED.has(o._friedProps?.type));

function writeValue(o, prev, next) {
  const vStr = next == null ? "" : String(next);
  const shown = o.value;
  if (shown === vStr) return true;
  const focused = typeof document !== "undefined" && o === document.activeElement;
  if (!focused) { o.value = vStr; return true; }
  if (o._friedComposing) return false;
  if (vStr !== "" && shown.startsWith(vStr) && isTyped(o)) return false;
  let tail = null;
  try { tail = shown.slice(o.selectionEnd ?? shown.length); } catch (_) {}
  o.value = vStr;
  if (tail !== null && tail.length > 0 && vStr.endsWith(tail)) {
    const at = vStr.length - tail.length;
    try { o.setSelectionRange(at, at); } catch (_) {}
  }
  return true;
}

function hydrateChildren(op, np) {
  const oc = op.childNodes, nc = np.children;
  const ol = oc.length, nl = nc.length;

  if (ol === nl) {
    let seq = true;
    for (let i = 0; i < ol; i++) {
      const oNode = oc[i], nNode = nc[i];
      const nKey = typeof nNode === "object" ? nNode._friedKey : undefined;
      const isTextN = typeof nNode === "string" || typeof nNode === "number";
      const tagN = isTextN ? null : nNode.tag;
      const tagO = oNode._friedTag ?? (oNode.tagName ? oNode.tagName.toLowerCase() : null);

      if (oNode._friedKey !== nKey || oNode.nodeType !== (isTextN ? 3 : 1) || tagO !== tagN) { seq = false; break; }
    }
    if (seq) {
      for (let i = 0; i < ol; i++) hydrate(oc[i], nc[i]);
      return;
    }
  }

  // Two-ended prefix/suffix trim: a pure append/prepend/truncate is
  // resolved here with zero Map allocation and no O(n^2) risk (each
  // insertBefore below targets a single fixed anchor node computed once,
  // not a live, shifting index). Only a genuine reorder (items remaining
  // on both trimmed sides) falls through to the keyed-Map algorithm
  // below. Two unkeyed nodes only pair up when they are the same kind:
  // otherwise a message drawn in front of an unkeyed field would take the
  // field's element, and the field, its text and the phone's keyboard with
  // it would be made again.
  const kindOf = (oNode) => oNode.nodeType === 3 ? "#text" : oNode._friedTag ?? (oNode.tagName ? oNode.tagName.toLowerCase() : null);
  const kindOfNew = (nVal) => typeof nVal === "object" ? nVal.tag : "#text";
  const sameSlot = (oNode, nVal) => {
    const k = typeof nVal === "object" ? nVal._friedKey : undefined;
    return k != null ? oNode._friedKey === k : oNode._friedKey == null && kindOf(oNode) === kindOfNew(nVal);
  };
  const minLen = Math.min(ol, nl);
  let start = 0;
  while (start < minLen && sameSlot(oc[start], nc[start])) { hydrate(oc[start], nc[start]); start++; }

  let oEnd = ol - 1, nEnd = nl - 1;
  while (oEnd >= start && nEnd >= start && sameSlot(oc[oEnd], nc[nEnd])) { hydrate(oc[oEnd], nc[nEnd]); oEnd--; nEnd--; }

  if (start > oEnd && start > nEnd) return;
  const inSvg = svgInside(op);
  if (start > oEnd) {
    const ref = oc[oEnd + 1] || null;
    for (let i = start; i <= nEnd; i++) op.insertBefore(createDom(nc[i], inSvg), ref);
    return;
  }
  if (start > nEnd) {
    for (let n = oEnd - start + 1; n > 0; n--) oc[start].remove();
    return;
  }

  // Keyed fallback: insertions, deletions and genuine reorders between the
  // trimmed ends. Every old node in that span is in one of two pools: by key,
  // or, for the unkeyed, by kind (in order). A new child takes its node from
  // the pools or is created; whatever is left in them at the end is removed
  // by name. (Until 0.30.0 an unkeyed child took the node standing at the
  // cursor and the leftovers were cut from the end, which left children in
  // the wrong order whenever keyed and unkeyed ones moved past each other. A
  // key of 0 or "" counted as no key at all, so a list keyed by index
  // reversed wrongly.)
  //
  // `cur` walks the still-unplaced nodes by reference (cur.nextSibling),
  // never by index: indexing a live NodeList while insertBefore changes it
  // is O(n) an access, O(n^2) in all (a ~50k-row rebuild took 35+ seconds).
  // It only advances past a node that is placed, or one that is skipped: a
  // skipped node is still in a pool, so it is moved or removed later.
  const stop = oc[oEnd + 1] || null;
  const byKey = new Map(), byKind = new Map();
  for (let node = oc[start], i = start; i <= oEnd; i++) {
    const next = node.nextSibling, k = node._friedKey;
    if (k != null) {
      if (byKey.has(k)) byKey.get(k).remove(); // two siblings had this key
      byKey.set(k, node);
    } else {
      const kind = kindOf(node), pool = byKind.get(kind);
      if (pool) pool.nodes.push(node); else byKind.set(kind, { nodes: [node], next: 0 });
    }
    node = next;
  }

  const seenKeys = new Set();
  for (let i = 0; i < nl; i++) {
    const k = typeof nc[i] === "object" ? nc[i]._friedKey : undefined;
    if (k == null) continue;
    if (seenKeys.has(k)) console.error(`Duplicate key detected: "${k}". Keys must be unique among siblings.`);
    seenKeys.add(k);
  }
  let cur = oc[start];
  for (let i = start; i <= nEnd; i++) {
    const child = nc[i];
    const k = typeof child === "object" ? child._friedKey : undefined;
    let match;
    if (k != null) {
      match = byKey.get(k);
      if (match) byKey.delete(k);
    } else {
      const pool = byKind.get(kindOfNew(child));
      match = pool && pool.nodes[pool.next];
      if (match) pool.next++;
    }

    if (!match) { op.insertBefore(createDom(child, inSvg), cur); continue; }
    if (match === cur) cur = cur.nextSibling;
    else if (cur !== stop && cur.nextSibling === match) cur = match.nextSibling;
    else if (cur !== stop && cur.nextSibling !== stop && cur.nextSibling.nextSibling === match) cur = match.nextSibling;
    else op.insertBefore(match, cur);
    hydrate(match, child);
  }
  byKey.forEach(node => node.remove());
  byKind.forEach(pool => { for (let i = pool.next; i < pool.nodes.length; i++) pool.nodes[i].remove(); });
}

// -- Reactive Primitives -------------------------------------------------

export function state(initial) {
  let v = initial;
  const subs = new Set();
  return {
    get value() {
      if (current) { subs.add(current); current.deps.add(subs); }
      return v;
    },
    set value(next) {
      if (v === next) return;
      v = next;
      for (const r of subs) dirty.add(r);
      scheduleRender(true);
    },
  };
}

export function store(initial) {
  const s = {};
  for (const k in initial) {
    const cell = state(initial[k]);
    Object.defineProperty(s, k, { get: () => cell.value, set: (v) => { cell.value = v; } });
  }
  return s;
}

export function derived(deps, fn) {
  let cached, ran = false;
  let lastVals = [];
  return {
    get value() {
      const curVals = deps.map(d => d.value);
      if (!ran || curVals.some((v, i) => v !== lastVals[i])) {
        cached = fn();
        lastVals = curVals;
        ran = true;
      }
      return cached;
    }
  };
}

export function action(name, fn) {
  const w = (...args) => { const r = fn(...args); scheduleRender(true); return r; };
  w.friedActionName = name;
  return w;
}

// -- Element Builder -----------------------------------------------------

// A tag is nearly always written lower case already. Lowering it anyway
// made a new string for every ui() call, and on Node v26 (V8 14.6) that
// alone made ui() about twice as slow as on v24 (evolution/EVOLUTION.md
// entry 48). So it is lowered only when it holds a capital (or anything
// past ASCII, so the result is exactly toLowerCase's).
function lowerTag(tag) {
  for (let i = 0; i < tag.length; i++) {
    const c = tag.charCodeAt(i);
    if ((c >= 65 && c <= 90) || c > 127) return tag.toLowerCase();
  }
  return tag;
}

// Tags a browser already makes clickable and focusable.
const PRESSABLE = new Set(["button", "a", "input", "select", "textarea", "label", "summary", "option"]);

// Children may hold lists in lists; null, false and true (what `a && b`
// leaves behind) draw nothing.
function flatten(list, out) {
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (Array.isArray(c)) flatten(c, out);
    else if (c != null && c !== false && c !== true) out.push(c);
  }
  return out;
}

export function ui(tag, props = {}, children = []) {
  if (props === null) props = {};
  if (!Array.isArray(children)) children = [children];
  if (tag === "img") {
    props = { loading: "lazy", decoding: "async", ...props };
  } else if (props.onclick && !PRESSABLE.has(tag)) {
    props = { role: "button", tabIndex: 0, ...props };
  }

  let flatChildren = children;
  for (let i = 0; i < children.length; i++) {
    const c = children[i];
    if (c == null || c === false || c === true || Array.isArray(c)) {
      flatChildren = flatten(children, []);
      break;
    }
  }

  let handlers = EMPTY;
  for (const k in props) {
    if (k.startsWith("on") && typeof props[k] === "function") {
      if (handlers === EMPTY) handlers = {};
      handlers[k.slice(2).toLowerCase()] = props[k];
    }
  }

  return { tag: lowerTag(tag), props, children: flatChildren, _friedKey: props.key, _friedHandlers: handlers };
}
