// fried-front.js -- optional addon: the front of an engine. What a person turns,
// something to try it on, and versions of their own.
//
// fried's engines have two faces. The back is their files, which a game and an
// AI work with. The front is this: a list of settings, drawn as sliders and
// choices in a worked frame, beside a small scene that shows at once what each
// of them does. What was set can be saved by a name, and tooling/fried-custom.mjs
// makes a file of it that a game imports in place of fried's own. fried's own
// never changes.
//
//   const front = createFront(FALL_FRONT, { shelf: browserShelf("fall") });   // the numbers: no page, runs in Node
//   front.set("bounce", 0.9); front.save("moon ball");
//   const screen = createFrontScreen({ front, picture, metal, words, size });   // the page: three canvases over each other
//   screen.loop.start();
//
// An engine's front is a file of data and a scene (see fried.fall.front.js):
//
//   defineFront({ id: "fall", of: "fried.fall", groups: [{ id: "world", label: "world", settings: [
//     { id: "gravity", type: "range", label: "gravity", min: 0, max: 30, default: 9.81, say: (v) => v.toFixed(1) },
//   ] }], scene, file });
//
// The settings are written as the Forge writes them (type, label, min, max,
// step, default, options, info), so that an editor can show them as well.
import { createGrid, createGridRenderer, mixColor, TRANSPARENT } from "./fried-grid.js";
import { createGridUi, wrapText } from "./fried-grid-ui.js";
import { createLoop } from "./fried-loop.js";
import { createPointer } from "./fried-pointer.js";
import { createRelief, curve } from "./fried-ornate.js";
import { paintGauge } from "./fried-gilt.js";
import { createSound } from "./fried-sound.js";

const KINDS = ["range", "select", "checkbox"], MOST_NAME = 18, STEPS_BACK = 60;
const isNumber = (v) => typeof v === "number" && v === v && Math.abs(v) < Infinity;

/** A name as a file can have it: "Moon ball!" is "moon-ball". "" where nothing of it is left. */
export const fileName = (name) => String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[-0-9]+|-+$/g, "");

/** Checks a front's list and hands it back with everything filled in. Says in words what is wrong with it. */
export function defineFront(def) {
  const where = `defineFront(${JSON.stringify(def?.id)})`, all = new Map();
  if (!def || !/^[a-z][a-z0-9]*$/.test(def.id ?? "")) throw new TypeError(`${where}: id is the engine's word, small letters: "fall"`);
  if (!Array.isArray(def.groups) || !def.groups.length) throw new TypeError(`${where}: groups is a list of { id, label, settings }`);
  const groups = def.groups.map((g) => ({ ...g, label: g.label ?? g.id, settings: g.settings.map((s) => {
    const at = `${where}: ${g.id}.${s.id}`;
    if (!/^[a-zA-Z]\w*$/.test(s.id ?? "")) throw new TypeError(`${at}: a setting's id is one word`);
    if (all.has(s.id)) throw new TypeError(`${at}: there are two of that id`);
    if (!KINDS.includes(s.type)) throw new TypeError(`${at}: type is ${JSON.stringify(s.type)}; it is one of ${KINDS.join(", ")}`);
    const o = { label: s.id, info: "", kept: !s.get, ...s };
    if (o.type === "range") {
      if (!(isNumber(o.min) && isNumber(o.max) && o.min < o.max && isNumber(o.default) && o.default >= o.min && o.default <= o.max)) throw new TypeError(`${at}: a range needs min, max and a default between them`);
      if (o.times && !(o.min > 0)) throw new TypeError(`${at}: with times the min is over 0`);
    }
    if (o.type === "select" && !(Array.isArray(o.options) && o.options.length && o.options.every((p) => p && typeof p === "object" && "value" in p && typeof p.label === "string"))) throw new TypeError(`${at}: options is a list of { value, label }`);
    if (o.type === "checkbox" && o.default === undefined) o.default = false;
    if (!!o.get !== !!o.set && o.get) throw new TypeError(`${at}: what has a get needs a set, which gives back what it changes: { gravity: 1.62 }`);
    all.set(o.id, o); return Object.freeze(o);
  }) }));
  return Object.freeze({ of: `fried.${def.id}`, name: def.id, scene: null, file: null, sounds: {}, ...def, groups, all });
}

/** Three figures are enough for a slider: 812.3377 is 812. */
const short = (v) => (v === 0 ? 0 : Number(v.toPrecision(3)));
/** A value as this setting can have it; what it can't be at all is undefined. */
function clean(s, v) {
  if (s.type === "range") return isNumber(v) ? Math.min(s.max, Math.max(s.min, v)) : undefined;
  if (s.type === "checkbox") return typeof v === "boolean" ? v : undefined;
  return s.options.some((o) => o.value === v) ? v : undefined;
}
/** Where on its slider, 0 to 1, a value lies, and the value at a place. `times`: as far from 1 to 10 as from 10 to 100. `bend`: 2 gives the low end more room. */
export const placeOf = (s, v) => (s.times ? Math.log(v / s.min) / Math.log(s.max / s.min) : ((v - s.min) / (s.max - s.min)) ** (1 / (s.bend ?? 1)));
export function valueAt(s, t) {
  t = Math.max(0, Math.min(1, t));
  const v = s.times ? s.min * (s.max / s.min) ** t : s.min + (s.max - s.min) * t ** (s.bend ?? 1);
  return Math.min(s.max, Math.max(s.min, s.step ? Number((Math.round(v / s.step) * s.step).toFixed(6)) : short(v)));
}

/** Versions kept nowhere but here: for a test, or a page that keeps nothing. */
export function memoryShelf(list = []) {
  const all = new Map(list.map((v) => [v.id, v]));
  return { where: "nowhere", all: () => [...all.values()], put: (v) => { all.set(v.id, v); return true; }, drop: (id) => all.delete(id) };
}
/** Versions kept in this browser, on this device. Where the browser keeps nothing they last as long as the page. */
export function browserShelf(key, storage = undefined) {
  const box = () => { try { return storage ?? globalThis.localStorage; } catch { return null; } }, name = `fried-front:${key}`, held = memoryShelf();
  /** @type {Set<string>} */ let stored = new Set();                // (the ids that the browser is known to have)
  const read = () => { try { const list = JSON.parse(box()?.getItem(name) ?? "[]"); return Array.isArray(list) ? list.filter((v) => v && v.id) : null; } catch { return null; } };
  const write = (list) => { try { const b = box(); if (!b) return false; b.setItem(name, JSON.stringify(list)); stored = new Set(list.map((v) => v.id)); return true; } catch { return false; } };
  // Another tab may have saved or removed something since: that is taken in first, or this one would write over it.
  const fresh = () => { const list = read(); if (!list) return; const there = new Set(list.map((v) => v.id)); for (const id of stored) if (!there.has(id)) held.drop(id); for (const v of list) held.put(v); stored = there; };
  fresh();
  return { where: "this browser", all: held.all, put: (v) => { fresh(); held.put(v); return write(held.all()); }, drop: (id) => { fresh(); held.drop(id); return write(held.all()); } };
}

/**
 * The numbers of a front: what they are now, what was changed, the way back, and the versions that were saved. No page needed.
 * `shelf`: where versions are kept (`memoryShelf`, `browserShelf`, or your own of the same four).
 */
export function createFront(def, { shelf = memoryShelf(), today = () => new Date() } = {}) {
  const kept = [...def.all.values()].filter((s) => s.kept), own = () => Object.fromEntries(kept.map((s) => [s.id, s.default]));
  let values = own(), /** @type {any} */ at = null, back = [], settled = JSON.stringify(values);
  const /** @type {Set<(what: string) => void>} */ ears = new Set(), tell = (what) => { for (const f of ears) f(what); };
  const setting = (id) => def.all.get(id) ?? (() => { throw new TypeError(`${def.of}: there is no setting ${JSON.stringify(id)}; there are ${[...def.all.keys()].join(", ")}`); })();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), only = (v) => Object.fromEntries(kept.filter((s) => v[s.id] !== s.default).map((s) => [s.id, v[s.id]]));
  /** Everything of `set` that this front knows, over fried's own. */
  const filled = (set) => { const v = own(); for (const s of kept) { const c = clean(s, set?.[s.id]); if (c !== undefined) v[s.id] = c; } return v; };

  const front = {
    def, shelf,
    /** What they are now. A copy. */
    get values() { return { ...values }; },
    get: (id) => { const s = setting(id); return s.get ? s.get(values) : values[id]; },
    /** Sets one; a setting that stands for several (a planet: gravity and air) sets those. Returns whether anything is different now. */
    set(id, v) {
      const s = setting(id), next = { ...values }, patch = s.set ? s.set({ ...values }, v) : { [id]: v };
      for (const [k, w] of Object.entries(patch ?? {})) { const o = setting(k), c = clean(o, w); if (c === undefined) throw new TypeError(`${def.of}: ${k} can't be ${JSON.stringify(w)}`); next[k] = c; }
      if (same(next, values)) return false;
      values = next; tell(id); return true;
    },
    /** All of them at once, as they were put away somewhere: what isn't a value here is fried's own. */
    restore(set) { values = filled(set); front.settle(); tell("load"); return front; },
    /** One turn of a slider is done: from here `undo` comes back to what was before it. */
    settle() { const now = JSON.stringify(values); if (now === settled) return false; back.push(settled); if (back.length > STEPS_BACK) back.shift(); settled = now; tell("settle"); return true; },
    undo() { front.settle(); if (!back.length) return false; settled = back.pop(); values = JSON.parse(settled); tell("undo"); return true; },
    get canUndo() { return back.length > 0 || JSON.stringify(values) !== settled; },
    /** Only what isn't fried's own: what a version holds. */
    changed: () => only(values),
    /** That in words: "gravity 1.6, bounce 90%". */
    says(set = only(values)) {
      const v = filled(set), out = [];
      for (const s of kept) if (v[s.id] !== s.default) out.push(s.type === "checkbox" ? `${v[s.id] ? "" : "no "}${s.label}` : `${s.label} ${front.show(s.id, v)}`);
      return out.join(", ");
    },
    /** One of them as it reads on the screen. */
    show(id, of = values) {
      const s = setting(id), v = s.get ? s.get(of) : of[id];
      if (s.say) return s.say(v, of); return s.type === "select" ? s.options.find((o) => o.value === v)?.label ?? "" : s.type === "checkbox" ? (v ? "on" : "off") : String(short(v));
    },

    // ---- versions
    /** The version that is open: { id, name, set, on }, or null for fried's own. `edited`: something was turned since. */
    get open() { return at; },
    get edited() { return !same(only(values), at ? at.set : {}); },
    versions: () => shelf.all().filter((v) => v && v.of === def.of && typeof v.name === "string").sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)),
    /** A name that is free: "my ball", "my ball 2". */
    free(word = `my ${def.thing ?? def.id}`) { const taken = new Set(front.versions().map((v) => fileName(v.name))); let n = 1, name = word; while (taken.has(fileName(name))) name = `${word} ${++n}`; return name; },
    /** Keeps what is set now under a name. One of the same name is replaced. Returns what was kept, with `held`: whether it will still be there tomorrow. */
    save(name = at?.name) {
      name = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, MOST_NAME).trim(); const word = fileName(name);
      if (!word) throw new TypeError(`${def.of}: a version needs a name with a letter in it`);
      front.settle(); const day = today(), on = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      const v = { id: `${def.id}-${word}`, of: def.of, name, set: only(values), on }; at = v; const held = shelf.put(v) !== false; tell("save"); return { ...v, held };
    },
    /** Opens a version, by its id or as it is; null is fried's own. */
    load(which) {
      const v = which === null ? null : typeof which === "object" ? which : front.versions().find((o) => o.id === which);
      if (v === undefined) throw new TypeError(`${def.of}: there is no version ${JSON.stringify(which)}`);
      front.settle(); values = filled(v?.set); at = v && { ...v, set: only(values) }; front.settle(); tell("load"); return front;
    },
    remove(id) { shelf.drop(id); if (at?.id === id) at = null; tell("remove"); },
    /** A version as one line of text, for tooling/fried-custom.mjs or to send to somebody; and back. */
    text: (v = null) => JSON.stringify({ front: def.of, name: v?.name ?? at?.name ?? "", set: v ? v.set : only(values) }),
    read(text) { const v = readFront(def, text); front.load({ id: `${def.id}-${fileName(v.name)}`, of: def.of, on: "", ...v }); return front; },
    /** `f(what)` after every change. Returns what stops it. */
    listen(f) { ears.add(f); return () => { ears.delete(f); }; },
  };
  return front;
}

/** What a front's line of text holds: { name, set }, with only what is this front's, within its limits. Throws in words when it isn't one. */
export function readFront(def, text) {
  let o; try { o = typeof text === "string" ? JSON.parse(text) : text; } catch { throw new TypeError("that isn't a saved version: it's a line that begins with {\"front\""); }
  if (!o || typeof o !== "object" || o.front !== def.of) throw new TypeError(`that is a version of ${JSON.stringify(o?.front)}, and not of ${def.of}`);
  const set = {}; for (const [k, v] of Object.entries(o.set ?? {})) { const s = def.all.get(k), c = s && s.kept ? clean(s, v) : undefined; if (c === undefined) throw new TypeError(`${def.of}: ${k} can't be ${JSON.stringify(v)}`); if (c !== s.default) set[k] = c; }
  return { name: String(o.name ?? ""), set };
}

// ---- the page

/** Gold on black: the metal dark to bright, the same lit, and the words. */
export const FRONT_LOOK = Object.freeze({
  ground: 0x0b0806, inks: [0x4a2c12, 0x5e3a16, 0x74501c, 0x8a6022, 0xa07028, 0xc08838, 0xe0a850, 0xffd890], lit: [0x6a3410, 0x844214, 0xa0541a, 0xc07020, 0xe09030, 0xf8b848, 0xffd878, 0xfff2c0],
  ink: 0xf3dfb4, dim: 0xb8965e, faint: 0x6e5230, accent: 0xffe08a, fill: 0xc8582a, pressed: 0x3a1c0c,
});
const FINE = [4, 3], ROW = 3, HEAD = 3, FOOT = 3, PANEL = 42, WIDE = 78, LEAST = 18;

// A box of metal, `w` by `h` CSS pixels. Each is laid out for its size: nothing in it stretches.
function boxMetal(kind, w, h) {
  const m = createRelief(w, h), bar = (at, r) => m.stroke([[at, at], [w - at, at], [w - at, h - at], [at, h - at], [at, at]], { r }), corners = (each) => { for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) each((px) => x + px * sx, (py) => y + py * sy); };
  if (kind === "scene") {
    bar(4, 2.7);
    const pearls = (from, to, put) => { const n = Math.max(1, Math.floor((to - from) / 9)); for (let i = 0; i <= n; i++) put(from + ((to - from) * i) / n); };
    pearls(34, w - 34, (x) => { m.dome(x, 4, 3.3, { high: 1.6 }).dome(x, h - 4, 3.3, { high: 1.6 }); }); pearls(34, h - 34, (y) => { m.dome(4, y, 3.3, { high: 1.6 }).dome(w - 4, y, 3.3, { high: 1.6 }); });
    corners((x, y) => {
      m.stroke(curve([x(9), y(6)], [x(22), y(4)], [x(31), y(9)], [x(28), y(17)]).concat(curve([x(28), y(17)], [x(24), y(21)], [x(19), y(18)], [x(21), y(13)])), { r: 3, to: 1.3 });
      m.stroke(curve([x(6), y(9)], [x(4), y(22)], [x(9), y(31)], [x(17), y(28)]).concat(curve([x(17), y(28)], [x(21), y(24)], [x(18), y(19)], [x(13), y(21)])), { r: 3, to: 1.3 });
      m.gem(x(9), y(9), 9, 9, { high: 1.7 });
    });
    // A stone in the middle of the top and the bottom, a leaf to either side of it.
    for (const y of [5, h - 5]) { const way = y < h / 2 ? 1 : -1; for (const s of [-1, 1]) m.stroke(curve([w / 2 + s * 8, y], [w / 2 + s * 16, y + way * 7], [w / 2 + s * 26, y + way * 7], [w / 2 + s * 30, y]), { r: 2.6, to: 1 }); m.gem(w / 2, y, 11, 5, { high: 1.9 }); }
  } else if (kind === "plaque") {
    const c = 13, line = (d, r) => m.stroke([[c + d, d], [w - c - d, d], [w - d, c + d], [w - d, h - c - d], [w - c - d, h - d], [c + d, h - d], [d, h - c - d], [d, c + d], [c + d, d]], { r }); line(3, 2.3); line(8, 0.9);
    corners((x, y) => m.gem(x(7), y(7), 6.5, 6.5, { high: 1.8 })); m.gem(4, h / 2, 4, 7, { high: 1.8 }).gem(w - 4, h / 2, 4, 7, { high: 1.8 });
  } else if (kind === "panel") {
    bar(4, 2.4); corners((x, y) => { m.stroke(curve([x(8), y(5)], [x(15), y(4)], [x(20), y(8)], [x(16), y(12)]), { r: 2.2, to: 1.1 }).stroke(curve([x(5), y(8)], [x(4), y(15)], [x(8), y(20)], [x(12), y(16)]), { r: 2.2, to: 1.1 }).dome(x(6), y(6), 5.6).dome(x(6), y(6), 2.6, { high: 1.9 }); });
  } else { bar(3, 1.8); corners((x, y) => m.dome(x(4), y(4), 3.6).dome(x(4), y(4), 1.6, { high: 1.9 })); }
  return m;
}

/**
 * The page of a front: the scene in its frame, the settings, and the buttons. Three canvases lie over each other: `picture` (the scene),
 * `metal` (frames and sliders, drawn only when something changes) and `words`. `size()` -> { w, h, dpr } in CSS pixels.
 */
export function createFrontScreen({ front, picture, metal, words, size, look = FRONT_LOOK, copy = null, after = null, clock = () => performance.now(), loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const def = front.def, scenic = createGridRenderer({ canvas: picture, pixels: true, fill: 1.1, ...rendererOptions }), metallic = createGridRenderer({ canvas: metal, pixels: true, alpha: true, fill: 1.3, weight: "700", ...rendererOptions }), lettered = createGridRenderer({ canvas: words, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi({ ink: look.ink, dim: look.dim, faint: look.faint, accent: look.accent, ground: TRANSPARENT, select: TRANSPARENT }), sound = createSound({ sounds: def.sounds, volume: 0.7, ...soundOptions });
  /** What is only about looking: it isn't saved with a version. */
  const view = { beside: true, smooth: false, sound: true, slow: false };
  const VIEWS = [["beside", "fried's too", "Show fried's own beside yours"], ["slow", "slow", "A quarter of the speed"], ["smooth", "smooth", "As many pictures as the screen can, in place of fifteen a second"], ["sound", "sound", "Sound"]];
  const scene = def.scene({ front, sound, view }), groups = [...def.groups, { id: "view", label: "view", settings: [] }];
  let hud = null, base = null, plate = null, grid = null, fine = 4, uw = 8, box = {}, tab = groups[0].id, every = false, dirty = true, worded = false, under = "", laid = "", drawn = -1e9, says = "", saysUntil = 0, over = "", naming = "", sure = "", leaf = 0, holding = -1, typed = false;
  const metals = new Map();

  // ---- where everything goes, in characters of the words: 8 by 16 CSS pixels
  const controls = () => { const list = []; for (const g of groups) { if (!every && g.id !== tab) continue; list.push({ head: g }); if (g.id === "view") VIEWS.forEach((v) => list.push({ view: v })); else g.settings.forEach((s) => list.push({ s })); } return list; };
  /** `n` next to each other over `w`, none more than a character wider than another. */
  const spread = (x, w, n, each) => { for (let i = 0; i < n; i++) { const a = Math.round((i * w) / n); each(x + a, Math.round(((i + 1) * w) / n) - a, i); } };
  function lay() {
    const { cols, rows } = hud, wide = cols >= WIDE, B = { wide, cols, rows, head: { x: 0, y: 0, w: cols, h: HEAD }, foot: { x: 0, y: rows - FOOT, w: cols, h: FOOT }, list: [], tabs: [] };
    const tall = (all) => { let n = 0; for (const g of groups) { if (!all && g.id === "view") continue; const k = g.id === "view" ? VIEWS.length : g.settings.length, full = g.settings.filter((s) => s.type === "select").length, r = (Math.ceil((k - full) / 2) + full) * ROW; n = all ? n + r + 1 : Math.max(n, r); } return n; };
    const room = rows - HEAD - FOOT; every = wide && tall(true) + 1 <= room; const need = every ? 0 : ROW + tall(false);
    const pw = wide ? Math.min(PANEL + (cols > 140 ? 6 : 0), cols - 30) : cols, px = cols - pw, py = wide ? HEAD : rows - FOOT - need;
    B.scene = wide ? { x: 0, y: HEAD, w: px, h: room - 1 } : { x: 0, y: HEAD, w: cols, h: py - HEAD - 1 }; B.says = { x: B.scene.x + 1, y: B.scene.y + B.scene.h, w: B.scene.w - 2 };
    let y = py; if (!every) { spread(px, pw, groups.length, (x, w, i) => B.tabs.push({ id: groups[i].id, label: groups[i].label, x, y, w, h: ROW })); y += ROW; } else y += Math.max(0, Math.floor((room - tall(true)) / 2));
    let left = true; const half = Math.floor(pw / 2);
    for (const c of controls()) {
      if (c.head) { if (!left) { y += ROW; left = true; } if (every) { B.list.push({ ...c, x: px + 1, y, w: pw - 2, h: 1 }); y += 1; } continue; }
      if (c.s?.type === "select") { if (!left) { y += ROW; left = true; } B.list.push({ ...c, x: px, y, w: pw, h: ROW }); y += ROW; continue; }
      B.list.push({ ...c, x: left ? px : px + half, y, w: left ? half : pw - half, h: ROW }); if (!left) y += ROW; left = !left;
    }
    const own = scene.buttons.map((b) => ({ id: `do-${b.id}`, label: b.label, name: b.name ?? b.label, go: () => { b.press(); } }));
    const all = [...own, { id: "undo", label: "undo", name: "Undo the last change", go: () => { front.undo(); scene.changed(); scene.again(); }, off: () => !front.canUndo }, { id: "save", label: "save", name: "Save this version", go: save, lit: () => front.edited }];
    const wd = Math.min(cols, 120); B.buttons = []; spread(Math.floor((cols - wd) / 2), wd, all.length, (x, w, i) => B.buttons.push({ ...all[i], x, y: rows - FOOT, w, h: FOOT }));
    box = B; laid = "";
  }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    // A character of the words is a whole number of screen pixels that the metal's finer ones divide. (A phone on its side with the
    // browser's bars on it has no room for them at their full size.)
    const low = h < LEAST * 16, near = (low ? h / LEAST / 2 : 8) * dpr, tries = []; for (let n = Math.max(3, Math.floor(near) - 2); n <= Math.ceil(near) + 2; n++) for (const k of FINE) if (n % k === 0 && n / k >= 2 && !(low && n > near)) tries.push([n, k]); tries.sort((a, b) => Math.abs(a[0] - near) - Math.abs(b[0] - near) || b[1] - a[1]); const [n, k] = tries[0];
    fine = k; uw = n / dpr; const cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(LEAST, Math.floor(h / (uw * 2) + 1e-6));
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; }, x0 = (w - cols * uw) / 2, y0 = Math.max(0, (h - rows * uw * 2) / 2);
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows); if (!plate || plate.cols !== cols * k || plate.rows !== rows * k) { plate = createGrid(cols * k, rows * k); base = createGrid(cols * k, rows * k); }
    metals.clear(); lay(); lettered.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(words, x0, y0); metallic.resize(cols * k, rows * k, cols * uw, rows * uw * 2, dpr); put(metal, x0, y0);
    // The scene lies under its frame: characters of its own, about six thousand on a phone and more where there is room.
    const s = box.scene, edge = 3, sw = s.w * uw - edge * 2, sh = s.h * uw * 2 - edge * 2, cw = Math.max(2, Math.round(Math.max(3.4, Math.sqrt((sw * sh) / 2 / (sw > 600 ? 15000 : 6500))) * dpr)) / dpr, c = Math.max(8, Math.floor(sw / cw + 1e-6)), r = Math.max(4, Math.floor(sh / (cw * 2) + 1e-6));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); scenic.resize(c, r, c * cw, r * cw * 2, dpr); put(picture, x0 + s.x * uw + edge + (sw - c * cw) / 2, y0 + s.y * uw * 2 + edge + (sh - r * cw * 2) / 2);
    scene.resize(c, r, scenic.cell ? scenic.cell.h / scenic.cell.w : 2); dirty = true; drawn = -1e9;
  }

  // ---- metal
  function stamp(to, kind, b, lit, fill) {
    const key = `${kind} ${b.w} ${b.h} ${lit ? 1 : 0}`, k = fine; let cells = metals.get(key);
    if (!cells) { const cw = uw / k; cells = boxMetal(kind, b.w * uw, b.h * uw * 2).shade({ cell: [cw, cw * 2], cols: b.w * k, rows: b.h * k, inks: 8 }); metals.set(key, cells); }
    const inks = lit ? look.lit : look.inks, x0 = b.x * k, y0 = b.y * k;
    for (let y = 0; y < cells.rows; y++) for (let x = 0; x < cells.cols; x++) {
      const i = cells.inks[y * cells.cols + x]; if (i >= 0) to.set(x0 + x, y0 + y, cells.glyphs[y * cells.cols + x], inks[i], mixColor(look.ground, inks[i], 0.5));
      else if (fill !== undefined && x > 1 && y > 0 && x < cells.cols - 2 && y < cells.rows - 1) to.set(x0 + x, y0 + y, " ", 0, fill);
    }
  }
  const gauge = { g: /** @type {any} */ (null) };
  function slider(to, b, t, mark, held) {
    const k = fine, cols = (b.w - 2) * k; if (gauge.g?.cols !== cols || gauge.g.rows !== k) gauge.g = createGrid(cols, k); const g = paintGauge(gauge.g, { fill: t, ink: look.fill, inks: held ? look.lit : look.inks, ground: look.ground });
    const inner = cols - 4, at = 2 + Math.round(t * (inner - 1)), m = 2 + Math.round(mark * (inner - 1)), bright = held ? look.lit : look.inks;
    for (let y = 0; y < k; y++) { if (Math.abs(m - at) > 2) g.set(m, y, y === 0 || y === k - 1 ? "#" : "|", look.ink, mixColor(look.ground, look.ink, 0.35)); for (let d = -2; d <= 2; d++) { const x = at + d; if (x < 0 || x >= cols) continue; g.set(x, y, Math.abs(d) === 2 ? "+" : "#", bright[Math.max(2, 7 - Math.abs(d) - (y === k - 1 ? 2 : 0))], mixColor(look.ground, bright[5], 0.55)); } }
    for (let y = 0; y < k; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; to.set((b.x + 1) * k + x, (b.y + 1) * k + y, g.ch[i], g.fg[i], g.bg[i]); }
  }
  const pop = () => { if (over === "name") { const w = Math.min(box.cols - 2, 40); return { x: Math.floor((box.cols - w) / 2), y: Math.max(0, Math.min(6, Math.floor((box.rows - 11) / 3))), w, h: 11 }; } const o = over === "versions" ? shelfBox() : pickBox(); return o; };
  function pickBox() {
    const s = def.all.get(over), n = s.options.length, each = Math.max(...s.options.map((o) => o.label.length)) + 4, most = Math.max(1, Math.floor((Math.min(box.cols - 2, 110) - 2) / each)), at = (high) => Math.ceil(n / Math.floor((box.rows - 4) / high));
    const high = at(3) <= most ? 3 : 2, across = Math.min(n, Math.max(Math.min(most, n > 8 ? 2 : 1), at(high))), down = Math.ceil(n / across), w = Math.min(box.cols - 2, Math.max(24, across * Math.min(20, Math.floor((box.cols - 4) / across)) + 2)), h = down * high + 4;
    return { x: Math.floor((box.cols - w) / 2), y: Math.max(0, Math.floor((box.rows - h) / 2)), w, h, across, high, down };
  }
  const perLeaf = () => Math.max(1, Math.floor((box.rows - 3 - ROW * 2 - 3) / ROW));
  function shelfBox() { const list = front.versions(), per = perLeaf(), shown = Math.min(per, Math.max(1, list.length)), w = Math.min(box.cols - 2, 60), h = 3 + ROW * (1 + shown) + ROW + 1; return { x: Math.floor((box.cols - w) / 2), y: Math.max(0, Math.floor((box.rows - h) / 2)), w, h, per, shown }; }

  function plates() {
    const lit = box.buttons.map((b) => (b.lit?.() ? 1 : 0)).join(""), key = [box.cols, box.rows, tab, every, lit, over, over && JSON.stringify(pop()), JSON.stringify(view), front.open?.id].join(" ");
    if (key !== laid) {
      laid = key; base.clear(" ", 0, TRANSPARENT); const k = fine;
      // Everything but the scene stands on black.
      base.fill(0, 0, base.cols, base.rows, " ", 0, look.ground); const s = box.scene; for (let y = s.y * k; y < (s.y + s.h) * k; y++) for (let x = s.x * k; x < (s.x + s.w) * k; x++) base.set(x, y, " ", 0, TRANSPARENT);
      stamp(base, "scene", s, false); stamp(base, "plaque", box.head, false); for (const t of box.tabs) stamp(base, "button", t, t.id === tab, t.id === tab ? look.pressed : undefined); for (const b of box.buttons) stamp(base, "button", b, !!b.lit?.(), b.lit?.() ? look.pressed : undefined);
      for (const c of box.list) if (c.s?.type === "select") stamp(base, "button", c, false); else if (c.view) stamp(base, "button", c, view[c.view[0]], view[c.view[0]] ? look.pressed : undefined);
    }
    plate.copyFrom(base);
    for (const c of box.list) if (c.s?.type === "range") slider(plate, c, placeOf(c.s, front.get(c.s.id)), placeOf(c.s, c.s.default), holding >= 0 && box.list[holding] === c);
    if (over) { const p = pop(), k = fine; for (let i = 0; i < plate.n; i++) { if (plate.bg[i] !== TRANSPARENT) { plate.bg[i] = mixColor(look.ground, plate.bg[i], 0.45); plate.fg[i] = mixColor(look.ground, plate.fg[i], 0.45); } } for (let y = p.y * k; y < (p.y + p.h) * k; y++) for (let x = p.x * k; x < (p.x + p.w) * k; x++) plate.set(x, y, " ", 0, look.ground); stamp(plate, "panel", p, false); for (const b of popped) stamp(plate, "button", b, b.lit, b.lit ? look.pressed : undefined); }
    metallic.draw(plate);
  }

  // ---- words, and what a tap does
  let popped = [];
  const tell = (text, seconds = 3.5) => { says = text; saysUntil = clock() + seconds * 1000; dirty = true; };
  const clip = (text, w) => (text.length <= w ? text : w > 1 ? text.slice(0, w - 1) + "…" : "");
  function save() { if (front.open && front.edited) done(front.save()); else { naming = front.open ? front.open.name : front.free(); over = "name"; typed = false; } }
  function done(v) { over = ""; tell(v.held ? `saved: ${v.name}` : `${v.name} is kept until you close this page`, 5); after?.(v); }
  function text(x, y, w, s, ink, { middle = false, right = false } = {}) { s = clip(s, w); gui.text(middle ? x + Math.floor((w - s.length) / 2) : right ? x + w - s.length : x, y, s, ink); }
  function button(id, b, label, name, go, { lit = false, off = false, ink = undefined } = {}) {
    const r = gui.region(id, b.x, b.y, b.w, b.h, { label: name ?? label }); text(b.x + 1, b.y + Math.floor((b.h - 1) / 2), b.w - 2, label, ink ?? (off ? look.faint : lit ? look.accent : r.hot ? look.ink : look.dim), { middle: true }); if (r.clicked && !off) { go(); return true; } return false;
  }
  function widgets() {
    let pressed = false; const act = (v) => { if (v) pressed = true; }; hud.clear(" ", 0, TRANSPARENT); popped = [];
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false }); gui.mute(!!over);
    const head = box.head, open = front.open, name = open ? open.name : "fried's own", star = front.edited ? " *" : "", r = gui.region("versions", head.x, head.y, head.w, head.h, { label: `${def.of}, ${name}${star && ", changed"}. Your versions` }), deep = Math.min(30, Math.floor(head.w * 0.5), head.w - 9 - def.of.length);
    text(3, 1, 12, def.of, look.dim); text(head.w - 5 - deep, 1, deep, clip(name, deep - star.length) + star, r.hot ? look.ink : look.accent, { right: true }); gui.text(head.w - 4, 1, "▾", look.accent); if (r.clicked) { over = "versions"; sure = ""; leaf = 0; pressed = true; }
    const line = clock() < saysUntil ? says : scene.says(); text(box.says.x, box.says.y, box.says.w, line, clock() < saysUntil ? look.accent : look.ink, { middle: true });
    for (const t of box.tabs) act(button(`tab-${t.id}`, t, t.label, `Settings: ${t.label}`, () => { tab = t.id; lay(); }, { lit: t.id === tab }));
    for (const c of box.list) {
      if (c.head) { const s = ` ${c.head.label} `, w = Math.floor((c.w - s.length) / 2); text(c.x, c.y, c.w, "-".repeat(w) + s + "-".repeat(w), look.faint); text(c.x + w, c.y, s.length, s, look.accent); continue; }
      if (c.view) { const [id, label, about] = c.view, on = view[id]; act(button(`view-${id}`, c, `${label}: ${on ? "on" : "off"}`, `${about}, ${on ? "on" : "off"}`, () => { view[id] = !on; if (id === "sound") sound.set({ on: view.sound }); if (id === "slow") loop.speed = view.slow ? 0.25 : 1; }, { lit: on })); continue; }
      const s = c.s, idle = s.idle?.(front.values) ?? "", value = idle ? "off" : front.show(s.id), own = s.kept && front.values[s.id] === s.default;
      if (s.type === "select") { const o = gui.region(s.id, c.x, c.y, c.w, c.h, { label: `${s.label}: ${value}. ${s.info}` }); text(c.x + 2, c.y + 1, 12, s.label, look.dim); text(c.x + 13, c.y + 1, c.w - 18, value, o.hot ? look.ink : look.accent, { right: true }); gui.text(c.x + c.w - 4, c.y + 1, "▾", look.accent); if (o.clicked) { over = s.id; pressed = true; } continue; }
      const f = gui.region(s.id, c.x, c.y, c.w, c.h, { label: `${s.label}, ${idle ? `off: ${idle}` : value}. ${s.info}`, role: "slider", now: Math.round(placeOf(s, front.get(s.id)) * 100), most: 100, taps: false });
      text(c.x + 1, c.y, c.w - 3 - value.length, s.label, look.dim); text(c.x + 1, c.y, c.w - 2, value, idle ? look.faint : own ? look.ink : look.accent, { right: true });
      if (f.turns || f.wheel) { turn(s, placeOf(s, front.get(s.id)) - Math.sign(f.wheel || f.turns) * 0.04, false); front.settle(); scene.again(); pressed = true; }
    }
    for (const b of box.buttons) act(button(b.id, b, b.label, b.name, b.go, { lit: !!b.lit?.(), off: !!b.off?.() }));
    gui.mute(false); if (over) act(popup()); gui.end(); return pressed;
  }
  function popup() {
    const p = pop(), x = p.x + 1, w = p.w - 2; let pressed = false; const act = (v) => { if (v) pressed = true; }, shut = () => { over = ""; };
    for (let y = p.y; y < p.y + p.h; y++) for (let i = p.x; i < p.x + p.w; i++) hud.set(i, y, " ", 0, TRANSPARENT);
    const m = gui.modal(`pop-${over}`, p.x, p.y, p.w, p.h); if (m.outside) { shut(); return true; }
    const put = (id, b, label, name, go, o = {}) => { popped.push({ ...b, lit: !!o.lit }); act(button(id, b, label, name, go, o)); };
    if (over === "name") {
      text(x + 1, p.y + 1, w - 2, "name your version", look.accent, { middle: true }); popped.push({ x: x + 1, y: p.y + 2, w: w - 2, h: 3, lit: true });
      const was = naming; naming = gui.input("name", x + 3, p.y + 3, w - 6, naming, { max: MOST_NAME, label: "The name of your version", fg: look.ink, bg: look.pressed }); if (naming !== was) typed = true;
      const word = fileName(naming), there = word && front.versions().find((v) => fileName(v.name) === word), note = !word ? "a letter, please" : there ? (front.open?.id === there.id ? "the same name keeps it there" : "there is one: this replaces it") : front.says() || "nothing is changed yet";
      wrapText(note, w - 2).slice(0, 2).forEach((t, i, all) => text(x + 1, p.y + 5 + i, w - 2, i === 1 && wrapText(note, w - 2).length > 2 ? t.slice(0, w - 4) + "…" : t, look.dim, { middle: true })); const half = Math.floor((w - 2) / 2), y = p.y + 7;
      put("name-no", { x: x + 1, y, w: half, h: 3 }, "not now", "Close without saving", shut); put("name-yes", { x: x + 1 + half, y, w: half, h: 3 }, "save", "Save it", () => done(front.save(naming)), { lit: true, off: !word }); return pressed;
    }
    if (over === "versions") {
      const list = front.versions(), leaves = Math.max(1, Math.ceil(list.length / p.per)); leaf = Math.min(leaf, leaves - 1); text(x, p.y + 1, w, "your versions", look.accent, { middle: true });
      const row = (v, y) => {
        const id = v ? v.id : "own", on = (front.open?.id ?? null) === (v ? v.id : null), cut = v ? 6 : 0, b = { x, y, w: w - cut, h: ROW }, o = gui.region(`open-${id}`, b.x, b.y, b.w, b.h, { label: v ? `Open ${v.name}: ${front.says(v.set)}` : "Open fried's own" }); popped.push({ ...b, lit: on });
        const title = v ? v.name : "fried's own", about = sure === id && v ? "tap x again to remove it" : v ? front.says(v.set) || "nothing changed" : "never changes", asks = sure === id && v && b.w - 5 - title.length < 12;
        // (beside a long name there is no room to ask: then the question stands in its place)
        if (asks) text(x + 2, y + 1, b.w - 4, "tap x again to remove", look.accent); else text(x + 2, y + 1, MOST_NAME, title, on ? look.accent : o.hot ? look.ink : look.dim); if (!asks) text(x + 3 + title.length, y + 1, b.w - 5 - title.length, about, sure === id ? look.accent : look.dim, { right: true });
        if (o.clicked) { front.load(v ? v.id : null); scene.changed(); scene.again(); shut(); pressed = true; }
        if (v) put(`drop-${id}`, { x: x + w - cut, y, w: cut, h: ROW }, "x", sure === id ? `Remove ${v.name} for good` : `Remove ${v.name}`, () => { if (sure === id) { front.remove(id); sure = ""; tell(`removed: ${v.name}`); } else sure = id; }, { lit: sure === id });
      };
      row(null, p.y + 2); const shown = list.slice(leaf * p.per, (leaf + 1) * p.per); shown.forEach((v, i) => row(v, p.y + 2 + ROW * (i + 1))); if (!list.length) text(x + 1, p.y + 2 + ROW + 1, w - 2, "none yet: turn something, then save", look.dim, { middle: true });
      const acts = [["save as", "Save this under another name", () => { naming = front.free(front.open?.name); over = "name"; }]]; if (copy) acts.push(["copy", "Copy this version as text", () => { Promise.resolve(copy(front.text())).then((ok) => tell(ok === false ? "this page may not copy" : "copied: a line for fried-custom"), () => tell("this page may not copy")); shut(); }]); if (leaves > 1) acts.push([`${leaf + 1} of ${leaves}`, "The next ones", () => { leaf = (leaf + 1) % leaves; }]); acts.push(["close", "Close", shut]);
      spread(x, w, acts.length, (bx, bw, i) => { const [label, name, go] = acts[i]; put(`act-${i}`, { x: bx, y: p.y + p.h - ROW - 1, w: bw, h: ROW }, label, name, go); }); return pressed;
    }
    const s = def.all.get(over), now = front.get(s.id), each = Math.floor(w / p.across); text(x, p.y + 1, w, s.title ?? s.label, look.accent, { middle: true });
    s.options.forEach((o, i) => { const b = { x: x + Math.floor(i / p.down) * each, y: p.y + (p.high === 3 ? 2 : 3) + (i % p.down) * p.high, w: each, h: p.high }, go = () => { front.set(s.id, o.value); front.settle(); scene.changed(); scene.again(); shut(); }; if (p.high === 3) put(`pick-${i}`, b, o.label, o.label, go, { lit: o.value === now }); else { act(button(`pick-${i}`, b, o.label, o.label, go, { lit: o.value === now })); if (o.value === now) gui.text(b.x, b.y, ">", look.accent); } }); return pressed;
  }

  // ---- fingers
  const inScene = (p) => { const s = box.scene; return p.x >= s.x + 0.5 && p.x < s.x + s.w - 0.5 && p.y >= s.y + 0.3 && p.y < s.y + s.h - 0.3 ? { x: (p.x - s.x) / s.w, y: (p.y - s.y) / s.h } : null; };
  const spot = (p) => { const s = box.scene; return { x: Math.max(0, Math.min(1, (p.x - s.x) / s.w)), y: Math.max(0, Math.min(1, (p.y - s.y) / s.h)) }; };
  function turn(s, t, snap = true) { const own = placeOf(s, s.default); if (snap && Math.abs(t - own) < 0.018) front.set(s.id, s.default); else front.set(s.id, valueAt(s, t)); scene.changed(); dirty = true; const why = s.idle?.(front.values); if (why) tell(why, 2); }
  const slide = (k, x) => { const c = box.list[k]; turn(c.s, (x - c.x - 1 - 2.5 / fine) / (c.w - 2 - 5 / fine)); };
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => lettered.cellAt(x, y), dragPx: (b, press) => (press.data ? 1 : 12),
    onDown(p, press) {
      press.data = null; if (over) return; const k = box.list.findIndex((c) => c.s?.type === "range" && p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h);
      if (k >= 0) { press.data = { k }; holding = k; slide(k, p.x); } else { const at = inScene(p); if (at && scene.down(at.x, at.y)) press.data = { scene: true }; }
    },
    onDrag(p, press) { if (press.data?.k >= 0) slide(press.data.k, p.x); else if (press.data?.scene) { const at = spot(p); scene.drag(at.x, at.y); } },
    // (what the mouse is over is drawn in another ink: only the words, and only when it comes to another character)
    onMove(p, e) { if (e?.pointerType !== "mouse") return; const at = `${Math.floor(p.x)} ${Math.floor(p.y)}`; if (at !== under) { under = at; worded = true; } }, onLeave() { under = ""; worded = true; },
    onUp(p, press) { if (press.data?.k >= 0) { holding = -1; dirty = true; if (front.settle()) scene.again(); } else if (press.data?.scene) scene.up(); },
    onTap(p, press) { if (press.data) return; const at = !over && inScene(p); if (at) { scene.tap(at.x, at.y); dirty = true; return; } const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  let counted = "", spoken = "";
  const loop = createLoop({
    step: 1 / 120, maxSteps: 12, update: (dt) => scene.step(dt), ...loopOptions,
    render(alpha) {
      if (!hud) return; const t = clock();
      if (view.smooth || t - drawn >= 1000 / 15 - 1) { scene.draw(grid, view.smooth ? alpha : 1); scenic.draw(grid); drawn = t; }
      const line = t < saysUntil ? "!" + says : scene.says(), now = `${front.edited} ${front.canUndo}`; if (now !== counted) { counted = now; dirty = true; } if (line !== spoken) { spoken = line; worded = true; }
      // (where only the line under the picture is another, or what the mouse is over, the metal stays as it is)
      if (dirty || worded) { let metal = dirty; dirty = worded = false; if (widgets()) { metal = true; lay(); widgets(); } lettered.draw(hud); if (metal) plates(); }
    },
  });
  const stop = front.listen(() => { dirty = true; }), detach = words.ownerDocument ? gui.attach(words, () => { dirty = true; }) : () => {};
  scene.changed(); fit(); scene.again();
  return {
    fit, loop, ptr, gui, sound, scene, view, front, tell, get hud() { return hud; }, get plate() { return plate; }, get grid() { return grid; }, get box() { return box; }, get over() { return over; }, redraw() { dirty = true; },
    /** Takes it off the page again. */
    remove() { loop.stop(); stop(); detach(); ptr.cancel(); for (const r of [scenic, metallic, lettered]) r.destroy(); },
  };
}
