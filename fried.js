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
export const VERSION = "0.39.0";

const perf = typeof performance !== "undefined" ? performance : null;
const t = () => perf?.now() ?? 0;

let root, renderFn, pendingRender = false, renderHooks = [];

// -- Saying what is wrong -------------------------------------------------
// The people writing apps on fried are mostly AIs, with React's or Svelte's
// habits. What fried can't use is said once, in the console, with what to
// write instead; it is an error only where nothing could be drawn anyway.

const said = new Set();
function say(what, id = what, how = "warn") {
  if (said.has(id)) return;
  said.add(id);
  console[how]("fried: " + what);
}
// An error nobody is there to catch still reaches window.onerror.
const later = (err) => queueMicrotask(() => { throw err; });
const named = (tag, key) => `<${tag}${key == null ? "" : ` key="${key}"`}>`;

function describe(v) {
  if (v === undefined) return "undefined";
  if (Array.isArray(v)) return "a list";
  if (typeof v === "function") return `a function${v.name ? ` (${v.name})` : ""}: call it`;
  if (typeof v === "symbol") return "a symbol";
  if (typeof v !== "object" || v === null) return JSON.stringify(v);
  if (typeof v.then === "function") return "a Promise: wait for it first, keep what it gives in a state, and draw that";
  if (v._friedHandlers) return "what ui(...) gives";
  if (v instanceof Date) return "a Date: give it as the text you want";
  if (v.nodeType) return "a real element: make it with ui(), or put it in from a ref on an element with own: true";
  if (Object.getOwnPropertyDescriptor(v, "value")?.get) return "a state: write .value after it";
  return `an object with ${Object.keys(v).slice(0, 4).join(", ") || "nothing in it"}`;
}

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

export function mount(fn, el)  {
  if (fn != null) needFn("mount", fn); else say("mount() was given no function to draw with, so nothing is drawn.", "mount fn", "error");
  if (!el || typeof el === "string") noElement("mount", el);
  else {
    if (root && root !== el && root.isConnected && root.firstChild) say("mount() was called for a second element. It keeps one root, so the first one stops redrawing: use createRoot(fn, el) for each area.");
    if (el._friedRoot) { stopRoot(el._friedRoot); el._friedRoot = null; }
  }
  renderFn = fn; root = el; render(undefined);
}
function needFn(name, fn) {
  if (typeof fn !== "function") throw new TypeError(`${name}() takes the function that draws, not ${describe(fn).replace(": call it", "")}: ${name === "island" ? 'island("key", () => ui(...))' : name === "effect" ? "effect(() => { ... })" : `${name}(() => ui(...), element)`}`);
}
const noElement = (name, el) => {
  if (typeof el === "string") throw new TypeError(`${name}() takes an element, not "${el}": document.querySelector("${el}").`);
  say(`${name}() was given no element (null), so nothing is drawn. Is the id right, and is the element already in the page when this runs?`, name + " null", "error");
};
export function onRender(fn)   { madeInView("onRender()"); renderHooks.push(fn); return () => { renderHooks = renderHooks.filter(h => h !== fn); }; }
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

// Runs everything that is waiting: the mount() root, the scoped roots, then
// (once nothing is left to draw) the effects. pendingRender stays true
// throughout, so a state set while this runs is picked up by this loop, not
// by a new microtask: that is what makes the 100-pass limit hold (a cycle
// that queued microtasks would never let the page draw or take a tap again).
// One root that throws doesn't stop the others; its error is thrown once they
// have all run.
function flush() {
  const errors = [];
  const run = (fn, r) => {
    try { fn(r); }
    catch (err) {
      const text = String(err && err.message);
      if (errors.some((e) => String(e && e.message) === text)) return;
      errors.push(err);
      say(`${rootName(r)} threw, and what it drew before stays: ${text}`, undefined, "error");
    }
  };
  const runAll = (drawing) => {
    for (const r of [...dirty]) {
      if (!dirty.has(r) || (r.el != null) !== drawing) continue;
      dirty.delete(r);
      if (r.el && r.seen && r.el.isConnected === false) stopRoot(r);
      else run(runRoot, r);
    }
  };
  const toDraw = () => { if (mountDirty) return true; for (const r of dirty) if (r.el) return true; return false; };
  for (let pass = 0; (mountDirty || dirty.size > 0) && pass < 100; pass++) {
    if (mountDirty) { mountDirty = false; run(render, undefined); }
    runAll(true);
    if (!toDraw()) runAll(false);
  }
  pendingRender = false;
  if (mountDirty || dirty.size > 0) {
    const who = [...dirty].map(rootName).slice(0, 3).join(", ") || rootName(undefined);
    mountDirty = false;
    dirty.clear();
    console.error(`fried: stopped after 100 redraws in a row (${who}). Something that runs on every draw (a view, an effect, an onRender hook) sets a state that draws it again.`);
  }
  for (const err of errors.slice(1)) later(err);
  if (errors.length > 0) throw errors[0];
}

function rootName(r) {
  if (!r) return "the view given to mount()";
  if (r.key !== undefined) return `island "${r.key}"`;
  const name = r.fn.name ? ` ${r.fn.name}` : "";
  if (!r.el) return `an effect${name}`;
  return `the view${name} drawn in <${(r.el.tagName || "").toLowerCase()}${r.el.id ? ` id="${r.el.id}"` : ""}>`;
}

function forget(r) {
  for (const subs of r.deps) subs.delete(r);
  r.deps.clear();
}

function cleanUp(r) {
  const fn = r.cleanup;
  r.cleanup = null;
  if (typeof fn === "function") { try { fn(); } catch (err) { console.error("fried: the cleanup of " + rootName(r) + " threw", err); } }
}

function stopRoot(r) {
  if (!r.alive) return;
  r.alive = false;
  forget(r);
  dirty.delete(r);
  cleanUp(r);
}

// The view running right now, a mount() one too. What is made anew at every
// draw is lost or piles up (React's useState and useEffect stand in the
// component; fried's state and effect don't): said when six draws in a row
// each made one, so a state made once, or now and then, is left alone.
let view = null;
const mountView = { runs: 0, made: null };
function madeInView(what) {
  if (view === null) return;
  const made = view.made || (view.made = {});
  const m = made[what] || (made[what] = { run: 0, row: 0 });
  if (m.run === view.runs) return;
  m.row = m.run === view.runs - 1 ? m.row + 1 : 1;
  m.run = view.runs;
  if (m.row === 6) say(`${what} is called inside a view, and a view runs again at every change: each draw makes another one${what === "state()" ? ", so what it held is lost" : " and the old ones stay"}. Make it once, outside the view. (One kept for each new row of a list is fine.)`, what);
}

function runRoot(r) {
  if (!r.alive) return;
  dirty.delete(r);
  forget(r);
  cleanUp(r);
  const prev = current, prevView = view;
  current = r;
  view = r.el ? r : null;
  r.runs++;
  let out;
  try { out = r.fn(); } finally { current = prev; view = prevView; }
  if (!r.alive) { // it stopped itself while it ran
    forget(r);
    if (!r.el && typeof out === "function") { r.cleanup = out; cleanUp(r); }
    return;
  }
  if (!r.el) { r.cleanup = typeof out === "function" ? out : null; return; }
  paint(r.el, out, r);
  if (r.el.isConnected) r.seen = true;
}

// Empties an element fried drew in.
function empty(el) {
  if (islands.size > 0) for (let n = el.firstChild; n; n = n.nextSibling) n._friedGone = removedAny = true;
  el.textContent = "";
}

// Refs waiting for the draw that made their elements to end: [fn, el, ...].
let refs = [];

// Draws a virtual tree into `el`, reusing whatever fried drew there last.
// Then come the refs: by now their elements are in the page, with their
// attributes and children, so a ref can focus one or measure it.
function paint(el, vnode, r) {
  const outer = refs, mine = refs = [];
  let drawn = false;
  try { draw(el, vnode, r); drawn = true; }
  finally {
    refs = outer;
    let first = null;
    for (let i = 0; i < mine.length; i += 2) {
      if (typeof mine[i] !== "function") { say("ref takes a function that is called with the element, ref: (el) => { box = el; }, not an object with a current in it.", "ref", "error"); continue; }
      try { mine[i](mine[i + 1]); }
      catch (err) { if (first || !drawn) later(err); else first = { err }; }
    }
    if (islands.size > 0) sweepIslands();
    if (first) throw first.err;
  }
}

// A view may be plain text; text drawn before (or a "Loading…" written in the
// page) gives way to what is drawn now.
function draw(el, vnode, r) {
  if (typeof vnode === "string" || typeof vnode === "number") {
    if (el.textContent !== String(vnode) || el.firstElementChild) { empty(el); el.textContent = String(vnode); }
    return;
  }
  if (vnode === undefined) say(`${rootName(r)} returned nothing, so nothing is drawn. Return a ui(...), or null when that is meant.`);
  if (!vnode || vnode === true) { empty(el); return; }
  if (vnode.tag === undefined) throw new TypeError(`fried: ${rootName(r)} returned ${Array.isArray(vnode) ? 'a list: put it in one element, ui("div", {}, [...])' : describe(vnode)}. A view returns one ui(...), text, or null.`);
  if (el.firstElementChild) hydrate(el.firstElementChild, vnode);
  else { el.textContent = ""; el.appendChild(createDom(vnode, svgInside(el))); }
}

const makeRoot = (fn, el) => ({ fn, el, deps: new Set(), alive: true, seen: false, cleanup: null, runs: 0, made: null, key: undefined });

// The newest root on an element is the one that draws there.
function takeOver(r) {
  const el = r.el;
  if (el._friedRoot) stopRoot(el._friedRoot);
  if (el === root) root = renderFn = undefined;
  el._friedRoot = r;
}
function handleOf(r) {
  const el = r.el;
  return {
    render: () => runRoot(r),
    destroy: () => { stopRoot(r); if (el && el._friedRoot === r) { el._friedRoot = null; empty(el); if (islands.size > 0) sweepIslands(); } },
    get element() { return el; },
  };
}

// createRoot(fn, el) -> { render, destroy, element }: draws fn() into el
// now, then again whenever a state fn() read is set. destroy() stops it and
// empties el.
export function createRoot(fn, el) {
  needFn("createRoot", fn);
  madeInView("createRoot()");
  const r = makeRoot(fn, el);
  if (el && typeof el !== "string") takeOver(r); else noElement("createRoot", el);
  runRoot(r);
  return handleOf(r);
}

// effect(fn) -> stop: runs fn now and again whenever a state it read is
// set, after the screen has been drawn. If fn returns a function, that is
// called before the next run and when it stops.
export function effect(fn) {
  needFn("effect", fn);
  madeInView("effect()");
  const r = makeRoot(fn, null);
  runRoot(r);
  return () => stopRoot(r);
}

// island(key, fn, props?, tag?) -> a node for a parent's tree that fried
// leaves alone; its own root draws fn() inside it. The root starts when the
// element is in the page and stops when it leaves it. `key` names the
// island and must be unique on the page. The island redraws when a state
// it read is set, not when its parent redraws. An island that throws leaves
// its own place empty; the page round it is drawn all the same.
const islands = new Map();
export function island(key, fn, props = {}, tag = "div") {
  needFn("island", fn);
  let entry = islands.get(key);
  if (!entry) {
    entry = { fn, el: null, root: null, ref: null };
    entry.ref = (el) => {
      const was = entry.el;
      if (entry.root) { entry.root.destroy(); entry.root = null; }
      entry.el = el;
      if (!el) return;
      islands.set(key, entry);
      // Whatever stood in the element before (it was a plain one with the
      // same key) is not the island's.
      if (el.firstChild) empty(el);
      const r = makeRoot(() => entry.fn(), el);
      r.key = key;
      takeOver(r);
      entry.root = handleOf(r);
      try { runRoot(r); }
      catch (err) { say(`${rootName(r)} threw, and stays empty; the page round it goes on: ${err && err.message}`, undefined, "error"); later(err); }
      // Once everything is drawn: is the element it had before still there?
      if (was && was !== el) queueMicrotask(() => {
        if (was.isConnected && entry.el === el) say(`two islands on the page are named "${key}", and only the last one is drawn. Give each a key of its own.`, "island " + key, "error");
      });
    };
    islands.set(key, entry);
  }
  entry.fn = fn;
  return ui(tag, { ...props, key, ref: entry.ref, own: true }, []);
}

// Lets go of the islands whose element fried has taken out of the page. (One
// that is out of the page because the app took it out may come back.)
let removedAny = false;
function sweepIslands() {
  if (!removedAny) return;
  removedAny = false;
  for (const [key, entry] of islands) {
    if (!entry.el || entry.el.isConnected) continue;
    for (let n = entry.el; n; n = n.parentNode) {
      if (!n._friedGone) continue;
      islands.delete(key);
      if (entry.root) entry.root.destroy();
      entry.root = entry.el = null;
      break;
    }
  }
}
function take(node) {
  if (islands.size > 0) node._friedGone = removedAny = true;
  const parent = node.parentNode;
  if (node._friedTag === undefined && node.nodeType === 1 && parent && parent._friedTag !== undefined) {
    say(`took out a <${(node.tagName || "").toLowerCase()}> that something else had put into ${named(parent._friedTag, parent._friedKey)}, since the view doesn't draw it. Give that element own: true and fried leaves what is inside it alone.`, "foreign " + parent._friedTag + parent._friedKey);
  }
  node.remove();
}

export function render(undefined) {
  if (!root || !renderFn) return;
  const t0 = t(), prevView = view;
  view = mountView;
  mountView.runs++;
  let nextVnode;
  try { nextVnode = renderFn(); } finally { view = prevView; }
  const tTree = t() - t0;
  const t1 = t();
  paint(root, nextVnode, undefined);
  if (!nextVnode) return;
  const tHydrate = t() - t1;
  for (const h of renderHooks) {
    try { h({ tTree, tHydrate, tTotal: tTree + tHydrate, timestamp: Date.now() }); }
    catch (err) { if (!h._friedSaid) { h._friedSaid = true; console.error("fried: an onRender hook threw (said once)", err); } }
  }
}

// -- CSS Engine ----------------------------------------------------------
// css(rules) injects a <style> tag once, dedupes by content, returns class map.
// cssVar(name, val?) gets/sets CSS custom properties — zero re-render cost.

let _sheet = null;
const _cssCache = new Map(); // decl string → generated class name

// Who hears of every class css() makes: onCss().
const _cssHear = new Set();
const heard = (sel, decl) => { for (const fn of _cssHear) fn(sel, decl); };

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

// A rule the browser refuses (a pseudo-element only another browser has, a
// slip in a selector) is left out, and said, instead of stopping the app.
function insertRule(text) {
  try { _sheet.insertRule(text, _sheet.cssRules.length); }
  catch (_) { say(`css(): this browser doesn't take the rule ${text}, so it is left out.`); }
}

export function css(rules) {
  ensureSheet();
  const out = {};
  // The name a state or width key belongs to -> all of its own such rules.
  let withStates = null;
  const keys = Object.keys(rules);
  for (const name of keys) {
    if (typeof rules[name] !== "string") say(`css(): "${name}" should be CSS text ("color: red; padding: 8px"), not ${describe(rules[name])}.`);
    if (name.charAt(0) === "@") continue;
    const at = atWidth(name), cut = at > 0 ? at : stateCut(name);
    if (cut > 0) {
      const base = name.slice(0, cut);
      if (!withStates) withStates = new Map();
      withStates.set(base, (withStates.get(base) || "") + "}" + name + "{" + rules[name]);
      if (rules[base] === undefined) say(`css(): "${name}" is left out: it needs a plain "${base}" in the same css({ ... }) (its text may be empty).`);
    } else {
      const first = /^([\w-]+)[\s>+~.#]+\S/.exec(name);
      if (first && rules[first[1]] !== undefined) say(`css(): "${name}" is taken as one name, not a selector. Give the inner element a class of its own, or nest it: ${first[1]}: "...; & ${name.slice(first[1].length).trim()} { ... }".`);
    }
  }
  for (const name of keys) {
    const decl = rules[name];
    if (name.charAt(0) === "@") {
      const key = name + "{" + decl;
      if (!_cssCache.has(key)) { _cssCache.set(key, ""); insertRule(`${name}{${decl}}`); }
      continue;
    }
    if (atWidth(name) > 0 || stateCut(name) > 0) continue;
    // A class with states is shared only with one that has the same states:
    // two files may both have a "btn" that looks alike until it is hovered.
    const states = withStates !== null ? withStates.get(name) : undefined;
    const key = states !== undefined ? name + "{" + decl + states : decl;
    let cls = _cssCache.get(key);
    if (!cls) {
      cls = "f" + _cssCache.size.toString(36);
      _cssCache.set(key, cls);
      insertRule(`.${cls}{${decl}}`);
      heard(`.${cls}`, decl);
      if (_cssCache.size === 3000) say("css() has made 3,000 rules and never takes one away. Give a value that keeps changing (a position, a width) to style or cssVar() instead.");
    }
    out[name] = cls;
  }
  if (withStates !== null) {
    for (const name of keys) {
      if (name.charAt(0) === "@") continue;
      const at = atWidth(name), cut = at > 0 ? at : stateCut(name);
      if (cut <= 0) continue;
      const plain = name.slice(0, cut), base = out[plain];
      if (!base) continue;
      // "btn:hover, btn:focus" names the class again after the comma.
      const rest = at > 0 ? name.slice(at + 1).trim() : name.slice(cut).replace(/(,\s*)([\w-]+)(?=[:[])/g, (all, comma, word) => (word === plain ? comma + "." + base : all));
      const key = base + (at > 0 ? "@" : "") + rest + "{" + rules[name];
      if (_cssCache.has(key)) continue;
      _cssCache.set(key, "");
      insertRule(at > 0 ? `@media ${rest}{.${base}{${rules[name]}}}` : `.${base}${rest}{${rules[name]}}`);
      if (at < 0) heard(`.${base}${rest}`, rules[name]);
    }
  }
  return out;
}

// Hears of every class css() has made and every one to come, states too
// (".f3:hover"), with its declarations: fn(selector, declarations). A whole-app
// look can then dress what already reads the same ("every box with an edge")
// from one place, with rules of its own, and no component names it. Not told
// of at-rules or width keys. Returns a stop.
export function onCss(fn) {
  for (const [key, cls] of _cssCache) {
    if (!cls) {
      const state = /^([\w-]+[:[][^{]*)\{([^]*)$/.exec(key);
      if (state) fn(`.${state[1]}`, state[2]);
    } else fn(`.${cls}`, key.replace(/^[\w-]+\{([^}]*)[^]*$/, "$1"));
  }
  _cssHear.add(fn);
  return () => { _cssHear.delete(fn); };
}

export function cssVar(name, value) {
  if (!String(name).startsWith("--")) say(`cssVar("${name}") is a style of the whole page, not a variable: a CSS variable's name starts with two dashes, "--${name}".`);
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
const attach = (el, evt) => el.addEventListener(evt, e => el._friedHandlers?.[evt]?.(e));
function listen(el, evt) {
  if (el._friedOn && evt in el._friedOn) return;
  el._friedOn = { __proto__: null, ...el._friedOn, [evt]: true };
  attach(el, evt);
}

const composeStart = (e) => { e.target._friedComposing = true; };
function composeEnd(e) {
  const el = e.target;
  el._friedComposing = false;
  // The app changed the value in the middle of the word (it sent the message
  // and cleared the field): that was held back, and is written now.
  if (el._friedHeld === undefined) return;
  const next = el._friedHeld;
  el._friedHeld = undefined;
  if (writeValue(el, next)) el._friedProps = { ...el._friedProps, value: next };
}

// Props written by habit from React, Svelte or Vue that would do nothing
// here: what to write instead. Looked at once for each name.
const seenProps = new Set(), flagged = new Set();
const HABITS = {
  className: "class", htmlFor: "for", defaultValue: "value", defaultChecked: "checked", srcObject: "a ref that sets it",
  children: "the third argument, ui(tag, props, [children])",
  innerHTML: "a ref that sets it, on an element with own: true", dangerouslySetInnerHTML: "a ref that sets innerHTML, on an element with own: true",
  textContent: "the text as a child, ui(tag, props, [text])", innerText: "the text as a child, ui(tag, props, [text])",
};
const SVG_DASHED = /^((stroke|fill|font)[A-Z]\w*|(stop|flood)(Color|Opacity)|text(Anchor|Decoration|Rendering)|clip(Path|Rule)|marker(Start|Mid|End)|dominantBaseline|alignmentBaseline|baselineShift|letterSpacing|wordSpacing|(shape|image)Rendering|vectorEffect|paintOrder|pointerEvents|xlinkHref|xmlSpace)$/;
function lookAtProp(k, v, el) {
  seenProps.add(k);
  const spot = named(v.tag, v._friedKey), tell = (what, id) => { flagged.add(k); say(what, id); };
  if (/^\d+$|^(props|_friedHandlers)$/.test(k)) tell(`${named(v.tag)} was given its children where its props go, so they aren't drawn: ui("${v.tag}", {}, [...]).`, "children as props");
  else if (Object.hasOwn(HABITS, k)) tell(`"${k}" on ${spot} does nothing: write ${HABITS[k]}.`);
  else if (/^(on:|@|v-on:)/.test(k)) tell(`"${k}" on ${spot} does nothing: write on${k.replace(/^(on:|@|v-on:)/, "").split(/[.|]/)[0].toLowerCase()}.`);
  else if (/^(bind|use|class|style|v-[a-z]+|v-bind|):|^v-(if|for|show|model|html|text)$/.test(k)) tell(`"${k}" on ${spot} does nothing: fried has no directives, only plain JavaScript.`);
  else if (/^on\w+Capture$/.test(k) && !/PointerCapture$/.test(k)) tell(`"${k}" on ${spot} never runs: there are no Capture handlers. Add the listener in a ref.`);
  else if (k === "onChange") {
    if (v.tag === "textarea" || (v.tag === "input" && !PICKED.has(v.props.type))) tell(`onChange on ${spot} runs when the field is left, as the browser's change event does: write oninput to hear of every key.`);
    else seenProps.delete(k); // fine here; the next may be a text field
  }
  else if (k.toLowerCase() === "ondoubleclick") tell(`"${k}" on ${spot} never runs: the browser's event is ondblclick.`);
  else if (el.namespaceURI === SVG_NS && SVG_DASHED.test(k)) tell(`"${k}" on ${spot} does nothing: SVG writes it ${k.replace(/[A-Z]/g, (c) => (/^x/.test(k) ? ":" : "-") + c.toLowerCase())}.`);
}
// An object where text goes would be written as "[object Object]".
function lookAtValue(k, val, v) {
  if (flagged.has(k)) return; // said already
  const text = String(val);
  if (typeof val === "object" && !text.startsWith("[object") && k !== "class" && k !== "value") return; // a URL, a Date
  const spot = named(v.tag, v._friedKey);
  if (k === "class") say(`class on ${spot} is ${describe(val)}: give it one string, [a, on && b].filter(Boolean).join(" ").`, "class value");
  else if (k === "style") say(`style on ${spot} is ${describe(val)}: give it CSS text, "color: red; padding: 8px".`, "style value");
  else say(`${k} on ${spot} is ${describe(val)}. It is written as "${text.slice(0, 40)}".`, "value " + k + describe(val));
}

// Picks the option a <select>'s value names, if it has one. Its options are
// its children, so this only works once they are there.
function pickOption(el, value) {
  if (Array.isArray(value) && el.multiple) {
    const all = value.map(String);
    for (const o of el.options) o.selected = all.includes(o.value);
    return;
  }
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
  if (v.props.ref) refs.push(v.props.ref, el);
  // Mirror the key onto a real DOM attribute (not just the internal
  // _friedKey property) so `[data-fried-key="..."]` queries -- used
  // throughout this project's own tests, verify scripts, and by anyone
  // debugging in devtools -- actually work.
  if (v._friedKey != null) el.setAttribute("data-fried-key", v._friedKey);

  if (v._friedHandlers !== EMPTY) {
    el._friedOn = v._friedHandlers;
    for (const evt in v._friedHandlers) attach(el, evt);
  }
  // A phone keyboard (and any IME) builds a word before it commits it;
  // writing the field's value in the middle of that breaks the word, so
  // hydrateAttrs leaves a field alone while it is composing.
  if (v.tag === "input" || v.tag === "textarea") {
    el.addEventListener("compositionstart", composeStart);
    el.addEventListener("compositionend", composeEnd);
  }

  for (const k in v.props) {
    const val = v.props[k];
    if (k === "key" || k === "own" || k === "ref" || k === "value") continue;
    if (k === "class") {
      if (!val) continue;
      if (typeof val === "object") lookAtValue(k, val, v);
      if (isSvg) el.setAttribute("class", val); else el.className = val;
      continue;
    }
    if (!seenProps.has(k)) lookAtProp(k, v, el);
    if (k === "checked") el.checked = !!val;
    else if (isEvent(k)) {
      if (val && typeof val !== "function") say(`${k} on ${named(v.tag, v._friedKey)} is ${describe(val)}, not a function, so nothing happens: write ${k}: () => ...`, "handler " + k);
    } else if (val !== false && val != null) setAttr(el, k, val, v);
    else if (k === "muted" || k === "indeterminate") el[k] = false;
  }

  // An element marked `own` belongs to another root (an island): its
  // children are that root's to draw.
  if (!v.props.own) {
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
  if ("value" in v.props) {
    const val = v.props.value, vStr = val == null ? "" : String(val);
    if (typeof val === "object" && val !== null && !el.multiple) lookAtValue("value", val, v);
    if (v.tag === "select") pickOption(el, val);
    else {
      el.value = vStr;
      if (v.tag !== "textarea") el.setAttribute("value", vStr);
    }
  }
  return el;
}

const EMPTY = {};
const isEvent = (k) => k.charCodeAt(0) === 111 && k.charCodeAt(1) === 110; // "on..."

function setAttr(el, k, val, v) {
  const kind = typeof val;
  if (kind === "object" || kind === "function") lookAtValue(k, val, v);
  // These two are a property only: the attribute alone leaves a video loud
  // (and a phone then refuses to autoplay it).
  if (k === "muted" || k === "indeterminate") el[k] = true;
  // (SVG's names are case-sensitive, and ui() gives a clickable one tabIndex.)
  el.setAttribute(k === "tabIndex" ? "tabindex" : k, val);
}

function hydrate(o, n) {
  const isTextN = typeof n === "string" || typeof n === "number";
  if (o.nodeType === 3 && isTextN) {
    // (As text: "1.0" and 1, or "" and 0, are equal to != and look different.)
    const text = typeof n === "string" ? n : String(n);
    if (o.nodeValue !== text) o.nodeValue = text;
    return o;
  }

  const tagO = o._friedTag ?? (o.tagName ? o.tagName.toLowerCase() : null);
  const tagN = isTextN ? null : n.tag; // n.tag is already lowercase from ui()

  if (o.nodeType !== (isTextN ? 3 : 1) || tagO !== tagN) {
    const newEl = createDom(n, svgInside(o.parentNode));
    if (islands.size > 0) o._friedGone = removedAny = true;
    o.replaceWith(newEl);
    return newEl;
  }

  // A <select> loses its choice when its options change, and can't take a
  // value whose option isn't there yet: settle it once they are drawn.
  const isSelect = tagN === "select" && n.props != null && n.props.value != null;
  const wasValue = isSelect ? o._friedProps?.value : null, wasShown = isSelect ? o.value : null;

  hydrateAttrs(o, n);
  if (!n.props.own) hydrateChildren(o, n);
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
    // (Let go of the old one now, before the children change: an island
    // empties its element. The new one is called when the draw is done.)
    else if (k === "ref")     { if (op.ref) letGo(op.ref); if (nv) refs.push(nv, o); }
    // Fixed: this used to be lumped in with the "skip, key is set only at
    // creation" branch below, so a node's key could go stale forever once
    // it was reused across a render where the key itself changed (most
    // visibly: a slot flipping between a keyed and an unkeyed ui() call).
    // Now the key is treated like any other prop and kept in sync, both
    // the internal _friedKey and the DOM-visible data-fried-key attribute.
    else if (k === "key")     { o._friedKey = nv; if (nv == null) o.removeAttribute("data-fried-key"); else o.setAttribute("data-fried-key", nv); }
    else if (isEvent(k)) { if (typeof nv === "function") listen(o, k.slice(2).toLowerCase()); }
    else if (nv === false || nv == null) {
      o.removeAttribute(k === "tabIndex" ? "tabindex" : k);
      if (k === "muted" || k === "indeterminate") o[k] = false;
    }
    else                                   setAttr(o, k, nv, n);
  }

  // Last, so a range already has its new min, max and step. writeValue may
  // hold the write back (someone is typing): then `nv` was never applied and
  // must not become the tracked value below, or a later render with the same
  // `nv` would believe the field already shows it.
  // (A <select>'s is settled in hydrate, once its options are drawn.)
  if ("value" in np && n.tag !== "select") {
    if (op.value !== np.value && !writeValue(o, np.value)) valueSkipped = true;
    if (o._friedComposing) o._friedHeld = valueSkipped ? np.value : undefined;
  }

  for (const k in op) {
    if (k in np) continue;
    if (k === "class") {
      if (isSvg) o.removeAttribute("class");
      else o.className = "";
    } else if (k === "checked") o.checked = false;
    else if (k === "key")     { o._friedKey = undefined; o.removeAttribute("data-fried-key"); }
    else if (k === "ref")     { if (op.ref) letGo(op.ref); }
    else if (k === "own")     {}
    else if (!isEvent(k))     { o.removeAttribute(k === "tabIndex" ? "tabindex" : k); if (k === "muted" || k === "indeterminate") o[k] = false; }
  }

  o._friedHandlers = n._friedHandlers;
  // If the value write above was skipped (input focused), keep the tracked
  // value at what's actually on screen rather than adopting `nv` -- so the
  // next render, if `nv` is still different from the real DOM value, tries
  // the write again instead of believing it already happened.
  o._friedProps = valueSkipped ? { ...np, value: op.value } : np;
}

// A ref told that its element is no longer its own. One that throws (an
// `el => el.focus()` that forgot the null) doesn't stop the draw half-way.
function letGo(ref) {
  if (typeof ref === "function") try { ref(null); } catch (err) { later(err); }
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
//     text after it when that text is unchanged, or where it was when only
//     letters were swapped for others (a field that writes in capitals).
const PICKED = new Set(["range", "color", "date", "month", "week", "time", "datetime-local", "checkbox", "radio", "button", "submit", "reset", "file"]);
// Is this a field someone types into? A menu or a slider is picked from, so
// "1" for a slider at "10" is the app's own choice, not the app lagging.
const isTyped = (o) => o._friedTag === "textarea" || (o._friedTag === "input" && !PICKED.has(o._friedProps?.type));

function writeValue(o, next) {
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
  if (tail !== null && tail.length > 0 && (vStr.length === shown.length || vStr.endsWith(tail))) {
    const at = vStr.length - tail.length;
    try { o.setSelectionRange(at, at); } catch (_) {}
  }
  return true;
}

const kindOf = (oNode) => oNode.nodeType === 3 ? "#text" : oNode._friedTag ?? (oNode.tagName ? oNode.tagName.toLowerCase() : null);
const kindOfNew = (nVal) => typeof nVal === "object" ? nVal.tag : "#text";
const sameSlot = (oNode, nVal) => {
  const k = typeof nVal === "object" ? nVal._friedKey : undefined;
  return k != null ? oNode._friedKey === k : oNode._friedKey == null && kindOf(oNode) === kindOfNew(nVal);
};

// Moves a child to stand before `at`. An element taken out and put back
// loses the focus, and with it the phone's keyboard, so the one that holds
// it moves by moveBefore where the browser has that (it keeps the focus), or
// is given its focus and cursor back.
function move(op, node, at, focused) {
  if (focused === null || !node.contains?.(focused)) { op.insertBefore(node, at); return; }
  if (op.moveBefore) { try { op.moveBefore(node, at); return; } catch (_) {} }
  let from = null, to = null, dir;
  try { from = focused.selectionStart; to = focused.selectionEnd; dir = focused.selectionDirection; } catch (_) {}
  op.insertBefore(node, at);
  focused.focus?.({ preventScroll: true });
  if (from != null) { try { focused.setSelectionRange(from, to, dir); } catch (_) {} }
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
    for (let n = oEnd - start + 1; n > 0; n--) take(oc[start]);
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
      if (byKey.has(k)) take(byKey.get(k)); // two siblings had this key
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
    if (seenKeys.has(k)) say(`Duplicate key detected: "${k}", twice in ${named(np.tag, np._friedKey)}. Keys must be unique among siblings.`, "key " + k + np.tag + np._friedKey, "error");
    seenKeys.add(k);
  }
  let cur = oc[start];
  const active = document.activeElement;
  const focused = active && active !== op && op.contains?.(active) ? active : null;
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
    else move(op, match, cur, focused);
    hydrate(match, child);
  }
  byKey.forEach(take);
  byKind.forEach(pool => { for (let i = pool.next; i < pool.nodes.length; i++) take(pool.nodes[i]); });
}

// -- Reactive Primitives -------------------------------------------------

let acting = 0; // inside an action(), which redraws the mount() root anyway
const lengthOf = (v) => (Array.isArray(v) ? v.length : -1);

export function state(initial) {
  if (view !== null) madeInView("state()");
  let v = initial, length = lengthOf(v);
  const subs = new Set();
  return {
    get value() {
      if (current) { subs.add(current); current.deps.add(subs); }
      return v;
    },
    set value(next) {
      if (v === next) {
        // Svelte's `list.push(x); list = list`: the same list is no change.
        if (length !== lengthOf(v) && (acting === 0 || subs.size > 0)) {
          length = lengthOf(v);
          say("a list was changed in place and set to the state it was already in, which fried doesn't see as a change. Set a new one: s.value = [...s.value, item].", "same list");
        }
        return;
      }
      if (next !== next && v !== v) return; // NaN again
      v = next;
      length = lengthOf(v);
      for (const r of subs) dirty.add(r);
      scheduleRender(true);
    },
  };
}

export function store(initial) {
  const s = {};
  for (const k in initial) {
    const cell = state(initial[k]);
    // Enumerable, so JSON.stringify(s) and {...s} hold what it holds.
    Object.defineProperty(s, k, { enumerable: true, get: () => cell.value, set: (v) => { cell.value = v; } });
  }
  return s;
}

export function derived(deps, fn) {
  if (!Array.isArray(deps) || typeof fn !== "function") say("derived() takes the states it reads first, then the function: derived([price, count], () => price.value * count.value).", "derived", "error");
  let cached, ran = false;
  let lastVals = [];
  return {
    get value() {
      const curVals = deps.map(d => d.value);
      if (!ran || curVals.some((v, i) => !Object.is(v, lastVals[i]))) {
        cached = fn();
        lastVals = curVals;
        ran = true;
      }
      return cached;
    }
  };
}

export function action(name, fn) {
  if (typeof fn !== "function") say(`action() takes a name, then the function: action("save", () => { ... }), not action(${describe(name).replace(": call it", "")}, ${describe(fn).replace(": call it", "")}).`, undefined, "error");
  const w = (...args) => {
    let r;
    acting++;
    try { r = fn(...args); } finally { acting--; }
    scheduleRender(true);
    return r;
  };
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
// leaves behind) draw nothing. Anything else that isn't text or a ui(...) is
// a mistake, and is caught here, where the stack still shows whose it is.
function flatten(list, out, tag, props) {
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (typeof c === "string" || typeof c === "number") out.push(c);
    else if (c == null || c === false || c === true) continue;
    else if (Array.isArray(c)) flatten(c, out, tag, props);
    else if (typeof c === "bigint") out.push(String(c));
    else if (typeof c === "object" && c.tag !== undefined) out.push(c);
    else throw new TypeError(`fried: a child of ${named(tag, props.key)} is ${describe(c)}. A child is text, a number, a ui(...), or a list of those.`);
  }
  return out;
}

// A ui("div", { onclick }) says it is a button, so for someone who has moved
// to it with Tab, Enter and Space press it, as they do a real one. Only then:
// a page that takes its keys itself (a game a person has clicked on) keeps
// them, and so does a div with an onkeydown of its own.
let tabbed = false, keysOn = false;
function pressWithKeys() {
  keysOn = true;
  if (typeof document === "undefined" || !document.addEventListener) return;
  document.addEventListener("pointerdown", () => { tabbed = false; }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) tabbed = true;
    if (!tabbed || e.defaultPrevented || e.repeat || (e.key !== "Enter" && e.key !== " ") || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = /** @type {any} */ (e.target), on = el && el._friedHandlers;
    // (One round it that takes keys has had this one already.)
    for (let p = on && el.parentNode; p; p = p.parentNode) if (p._friedHandlers && (p._friedHandlers.keydown || p._friedHandlers.keyup || p._friedHandlers.keypress)) return;
    if (!on || !on.click || on.keydown || on.keyup || on.keypress || PRESSABLE.has(el._friedTag) || el._friedTag === "canvas" || el._friedProps.role !== "button") return;
    e.preventDefault(); // Space would scroll the page
    el.click();
  });
}

export function ui(tag, props = {}, children = [], more = undefined) {
  if (typeof tag !== "string" || tag === "") {
    throw new TypeError(tag === "" ? "fried: ui() needs a tag name. There are no fragments: a list of ui(...) may stand among the children as it is."
      : `fried: ui() takes a tag name, not ${typeof tag === "function" ? `a function${tag.name ? `. Call it: ${tag.name}({ ... })` : ": call it"}` : describe(tag)}.`);
  }
  if (typeof props !== "object" || props === null) {
    if (props) throw new TypeError(`fried: ui("${tag}", ...) takes props second and children third: ui("${tag}", {}, [${describe(props)}]).`);
    props = {};
  }
  if (more !== undefined) say(`ui("${tag}", ...) was given more than one child outside a list, and only the first is drawn: ui("${tag}", {}, [a, b, c]).`, "more " + tag);
  if (!Array.isArray(children)) children = [children];

  let handlers = EMPTY;
  for (const k in props) {
    if (isEvent(k) && typeof props[k] === "function") {
      if (handlers === EMPTY) handlers = {};
      handlers[k.slice(2).toLowerCase()] = props[k];
    }
  }
  if (tag === "img") {
    props = { loading: "lazy", decoding: "async", ...props };
  } else if (handlers !== EMPTY && props.onclick && !PRESSABLE.has(tag)) {
    props = { role: "button", tabIndex: 0, ...props };
    if (!keysOn) pressWithKeys();
  }

  for (let i = 0; i < children.length; i++) {
    const c = children[i], kind = typeof c;
    if (kind === "string" || kind === "number" || (kind === "object" && c !== null && c.tag !== undefined)) continue;
    children = flatten(children, [], tag, props);
    break;
  }

  return { tag: lowerTag(tag), props, children, _friedKey: props.key, _friedHandlers: handlers };
}
