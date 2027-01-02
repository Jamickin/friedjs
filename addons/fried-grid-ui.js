// fried-grid-ui.js -- optional addon: a user interface drawn in character cells.
//
// When the whole screen is a character grid, the words, panels, menus and
// buttons belong in the grid too. The virtual DOM cannot help there, and a
// frame loop redraws everything anyway, so this is an immediate-mode UI:
// every frame you say what is on screen, and each call both draws it into a
// fried-grid cell buffer and tells you what happened to it.
//
//   const ui = createGridUi();
//   // each frame:
//   ui.begin(grid, { x, y, down });         // the pointer, in this grid's cells
//   ui.box(2, 2, 40, 8, { title: "Menu" });
//   if (ui.button("resume", 4, 4, "Back to the desk")) close();
//   volume = ui.slider("vol", 4, 6, 20, volume);
//   name = ui.input("name", 4, 8, 20, name);
//   level = ui.steps("level", 4, 10, 7, level);   // ◂ ▁▂▃▄▅▆█ ▸
//   const at = ui.tip(px, py, 20);  ui.text(at.x, at.y, " her amethyst ");
//   const name = ui.marks("page", 2, 12, line.text, line.marks);   // a tapped name, or null
//   ui.end();
//
//   // from the pointer and keyboard handlers:
//   ui.tap(x, y);            // a click happened at these cells (from a finger,
//                            // const p = ui.nearest(x, y); ui.tap(p.x, p.y);)
//   ui.wheel(x, y, dy);
//   ui.key(event);           // returns true if a text field took it
//   ui.over(x, y);           // is anything of the UI under here? (so the game
//                            // behind it can ignore the press)
//   ui.attach(canvas);       // once: a phone's keyboard for text fields, the
//                            // Tab key and screen readers for everything else
//
// A modal (a menu over everything else) is drawn last so it is on top, which
// would let what is under it take the click first. Say where it is before
// anything is drawn, and only what is inside it feels the pointer:
//   ui.begin(grid, ptr);
//   if (menuOpen && ui.modal("menu", 10, 4, 40, 12).outside) menuOpen = false;
//   drawTheScreen();  if (menuOpen) drawMenu();
//   ui.end();
// It takes every click and wheel outside it (and tells you of a click
// there), and ui.over() is true everywhere while it is up. For finer
// control, mute what it covers yourself:
//   ui.mute(menuOpen);  drawTheScreen();  ui.mute(false);  if (menuOpen) drawMenu();
// Muted widgets are drawn as usual but feel nothing: no hover, click or wheel.
//
// Widgets are identified by the id you pass, so a button keeps its hover
// state and a list keeps its scroll position from frame to frame. Colours
// come from ui.theme (0xRRGGBB); `ground` may be fried-grid's TRANSPARENT.
// Plain data, runs in Node (all but ui.attach, which is for a page).
import { cellsOf } from "./fried-grid.js";

export const BOX = { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│" };
export const BOX_PLAIN = { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" };

const len = (s) => cellsOf(s).length;

/** `text` in `room` cells: whole, or cut with "…" at its end, so that one can see that there is more. */
export function fitText(text, room) {
  const t = String(text); if (t.length <= room && !/[^\x20-\xac]/.test(t)) return t;
  const cs = cellsOf(t); return cs.length <= room ? t : room > 1 ? cs.slice(0, room - 1).join("").trimEnd() + "…" : room > 0 ? cs[0] : "";
}

// Break text into lines no wider than `width` cells. Newlines are kept.
export function wrapText(text, width) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "", n = 0;                              // n: how many characters `line` is (counted once, not per word)
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const wl = /[^\x20-\xac]/.test(word) ? len(word) : word.length;
      if (n && n + 1 + wl > width) { out.push(line); line = word; n = wl; }
      else if (n) { line += " " + word; n += 1 + wl; }
      else { line = word; n = wl; }
      if (n > width && width > 0) {                    // a word too long for a line: cut wherever the line ends
        const cs = cellsOf(line);
        let at = 0;
        for (; n - at > width; at += width) out.push(cs.slice(at, at + width).join(""));
        line = cs.slice(at).join(""); n -= at;
      }
    }
    out.push(line);
  }
  return out;
}

export function createGridUi(theme = {}) {
  const ui = {
    theme: { ink: 0xcdbfa0, dim: 0x8a8069, faint: 0x4a4335, accent: 0xe0a458, ground: 0x0b0908, select: 0x1e1811, ...theme },
    focus: null,               // id of the text field being typed in
    hot: null,                 // id under the pointer this frame
    /** What draws boxes, sliders and the buttons that have a box, in place of lines: fried-plates, or null. @type {any} */
    skin: null,
  };
  let grid = null, ptr = { x: -1, y: -1, down: false }, muted = false, modal = null;
  let taps = [], wheels = [], keys = [];
  let press = null, wasDown = false;               // where the press in progress began (null: none)
  const pulled = new Map();                        // lists being dragged: id -> where the finger and the list were
  const gliding = new Map();                       // lists let go of in full swing: id -> { off, v (rows a second), box }
  let time = 0, gone = 0, caught = null;           // now, the seconds since the last frame, and the list a finger has just stopped
  let regions = [], lastRegions = [], panels = [];
  const scroll = new Map();
  let fields = new Set();                          // the text fields drawn this frame
  let page = null, keyed = null;                   // what ui.attach made; the id the Tab key is on
  // The widgets answer to the left button; a region tells you which button it was.
  const left = (r) => r.clicked && (!r.tap || !r.tap.button);
  const inside = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

  // now: the time in seconds (the page's own clock), for a list that runs on after a flick.
  ui.begin = (g, pointer = ptr, now = performance.now() / 1000) => {
    grid = g; ptr = pointer;
    gone = Math.max(0, Math.min(0.1, now - time)); time = now;
    if (ptr.down && !wasDown) { press = { x: ptr.x, y: ptr.y }; caught = stop(ptr.x, ptr.y); }
    if (!ptr.down) { press = null; for (const [id, p] of pulled) if (p.trail) letGo(id, p); pulled.clear(); }
    wasDown = !!ptr.down;
    regions = []; panels = []; ui.hot = null; muted = false; modal = null; fields = new Set();
  };
  // How fast the finger was over its last tenth of a second: one that stood still before it lifted throws nothing.
  function letGo(id, { trail, box }) {
    const last = trail[trail.length - 1], first = trail.find((q) => time - q.t <= 0.12);
    if (!first || last.t - first.t < 0.005 || time - last.t > 0.1) return;
    const v = Math.max(-300, Math.min(300, (first.y - last.y) / (last.t - first.t)));
    if (Math.abs(v) >= 4) gliding.set(id, { off: last.off, v, box, seen: true });
  }
  // A finger on a list that runs stops it. Returns that list's place, or null.
  function stop(x, y) { for (const [id, l] of gliding) if (inside(l.box, x, y)) { gliding.delete(id); return l.box; } return null; }
  /** True while a list still runs on after a flick: a page that draws only when something changed has to go on drawing. */
  Object.defineProperty(ui, "moving", { get: () => gliding.size > 0 });
  ui.mute = (on = true) => { muted = !!on; };
  // A modal at (x, y, w, h) for the rest of this frame: only widgets wholly
  // inside it feel the pointer. Taps and wheel turns outside it are taken
  // here; returns { outside, tap }: whether a tap landed outside it this
  // frame, and that tap ({ x, y, button }), so a click away can close it.
  ui.modal = (id, x, y, w, h) => {
    modal = { id, x, y, w, h };
    regions.push({ id: null, x: 0, y: 0, w: grid ? grid.cols : Infinity, h: grid ? grid.rows : Infinity });
    let tap = null;
    for (const t of taps) if (!t.used && !inside(modal, t.x, t.y)) { t.used = true; if (!tap) tap = t; }
    for (const wv of wheels) if (!wv.used && !inside(modal, wv.x, wv.y)) wv.used = true;
    return { outside: !!tap, tap };
  };
  // (A field that was being typed in and is no longer drawn lets go of the
  // keyboard, or every key after would vanish into it.)
  ui.end = () => {
    for (const [id, l] of gliding) { if (!l.seen) gliding.delete(id); l.seen = false; }       // (a list that is no longer drawn)
    modal = null; lastRegions = regions; taps = []; wheels = []; keys = [];
    if (ui.focus !== null && !fields.has(ui.focus)) ui.focus = null;
    if (page) page.sync();
  };
  ui.tap = (x, y, button = 0) => {
    // (The finger that stopped a list meant to stop it, and not what happened to run by under it.)
    const stopped = stop(x, y) || caught;
    caught = null;
    if (stopped && inside(stopped, x, y)) return;
    taps.push({ x, y, button });
    // (A phone opens its keyboard only while the tap itself is being handled,
    // not in the frame that follows it.)
    if (page && !button) { const r = lastRegions.find((q) => q.taps && inside(q, x, y)); if (r && r.field) page.open(r); }
  };
  ui.wheel = (x, y, dy) => { wheels.push({ x, y, dy }); };
  // Is any part of the UI under these cells? (As of the last frame drawn.)
  ui.over = (x, y) => lastRegions.some((r) => inside(r, x, y));
  // For a finger: where a tap at (x, y) was meant to go. A button is one row
  // tall and a fingertip is two or three, so a tap that lands on nothing goes
  // to the nearest thing within `rows` rows and `cols` columns of it (as of
  // the last frame drawn). Returns { x, y }, the same spot when something is
  // under it already or nothing is near:
  //   const p = ui.nearest(x, y); ui.tap(p.x, p.y);
  ui.nearest = (x, y, { rows = 2, cols = 3 } = {}) => {
    let best = null, bestD = Infinity;
    for (const r of lastRegions) {
      if (!r.taps) continue;
      if (inside(r, x, y)) return { x, y };
      const nx = Math.max(r.x, Math.min(r.x + r.w - 1, x)), ny = Math.max(r.y, Math.min(r.y + r.h - 1, y));
      const dx = Math.abs(nx - x), dy = Math.abs(ny - y), d = dx + dy * 2;
      if (dx <= cols && dy <= rows && d < bestD) { best = { x: nx, y: ny }; bestD = d; }
    }
    return best || { x, y };
  };
  // A key press. Returns true when a focused text field used it.
  ui.key = (e) => {
    if (page && e.target && e.target === page.field) return true;     // (typed into the page's own field: see attach)
    if (ui.focus === null) return false;
    keys.push({ key: e.key, ctrl: !!(e.ctrlKey || e.metaKey) });
    return true;
  };

  // Mark a rectangle as belonging to the UI and report what the pointer is
  // doing to it: { hot, clicked, wheel, turns, tap }. `wheel` is the wheel's
  // movement added up; `turns` how many times it turned (each +1 or -1, so a
  // thing that moves a step a turn moves as far as the wheel did). `tap` is
  // the tap that clicked it ({ x, y, button }), or null.
  // opts.taps false: the region feels the wheel but leaves taps to whatever
  // is declared inside it after it (a scrolling list of rows: see scroll).
  // opts.label: its name, for the Tab key and a screen reader (see attach);
  // a region without one is not offered to them.
  ui.region = (id, x, y, w, h, opts) => {
    const r = { id, x, y, w, h };
    if (opts) { r.label = opts.label; r.role = opts.role; r.now = opts.now; r.most = opts.most; r.at = opts.at; r.back = opts.back; r.field = opts.field; r.on = opts.on; r.off = opts.off; }
    regions.push(r);
    r.live = !(muted || (modal && !(x >= modal.x && y >= modal.y && x + w <= modal.x + modal.w && y + h <= modal.y + modal.h)));
    r.taps = r.live && id !== null && !(opts && opts.taps === false);
    if (!r.live) return { hot: false, clicked: false, wheel: 0, turns: 0, tap: null };
    const hot = inside(r, ptr.x, ptr.y) || (keyed !== null && keyed === id);
    if (hot && id !== null) ui.hot = id;
    let clicked = false, wheel = 0, turns = 0, tap = null;
    const covered = (p) => panels.some((b) => inside(b, p.x, p.y) && !(x >= b.x && y >= b.y && x + w <= b.x + b.w && y + h <= b.y + b.h));
    if (!opts || opts.taps !== false) for (const t of taps) if (!t.used && inside(r, t.x, t.y) && id !== null && !covered(t)) { clicked = true; t.used = true; tap = t; }
    for (const wv of wheels) if (!wv.used && inside(r, wv.x, wv.y) && id !== null && !covered(wv)) { wheel += wv.dy; turns += Math.sign(wv.dy); wv.used = true; }
    return { hot, clicked, wheel, turns, tap };
  };

  const last = () => regions[regions.length - 1];                       // the region just declared

  ui.text = (x, y, text, fg = ui.theme.ink, bg) => { grid.put(x, y, text, fg, bg, bg !== undefined); return len(text); };
  // Wrapped text; returns how many rows it used. opts: { fg, bg, max, from }.
  ui.wrap = (x, y, w, text, opts = {}) => {
    const lines = wrapText(text, w), from = opts.from || 0, max = opts.max === undefined ? lines.length : opts.max;
    let row = 0;
    for (let i = from; i < lines.length && row < max; i++, row++) grid.put(x, y + row, lines[i], opts.fg === undefined ? ui.theme.ink : opts.fg, opts.bg, false);
    return row;
  };
  ui.fill = (x, y, w, h, bg = ui.theme.ground, ch = " ", fg = ui.theme.ink) => { grid.fill(x, y, w, h, ch, fg, bg); };

  // A line of text with spans in it that can be tapped (the names in a page
  // of a book, words that are links). `marks` are [{ x, len, id, ... }], x
  // counted from the line's start. The text is drawn in `fg`, each mark in
  // `markFg(mark)` (default the accent) and, while the pointer is on it, on
  // the select colour. Each mark is a region of its own (id + ":" + its
  // index). Returns the mark tapped this frame (the object you passed), or
  // null. opts: { fg, bg, markFg(mark), markBg(mark) }.
  ui.marks = (id, x, y, text, marks = [], opts = {}) => {
    const t = ui.theme, fg = opts.fg === undefined ? t.ink : opts.fg;
    grid.put(x, y, text, fg, opts.bg, opts.bg !== undefined);
    // (m.x and m.len count characters, and an accent typed apart from its
    // letter is one with no cell: so where a mark falls is counted in cells.)
    const cs = [...String(text)], cellAt = (n) => (n >= cs.length ? len(text) + n - cs.length : len(cs.slice(0, n).join("")));
    let hit = null;
    marks.forEach((m, k) => {
      const from = cellAt(m.x), w = cellAt(m.x + m.len) - from, word = cellsOf(cs.slice(m.x, m.x + m.len).join(""));
      const r = ui.region(id + ":" + k, x + from, y, w, 1, { label: word.join("") });
      const mfg = opts.markFg ? opts.markFg(m) : t.accent, mbg = r.hot ? t.select : opts.markBg ? opts.markBg(m) : opts.bg;
      for (let i = 0; i < w; i++) grid.set(x + from + i, y, word[i] || " ", mfg, mbg);
      if (left(r) && !hit) hit = m;
    });
    return hit;
  };

  function border(b, x, y, w, h, fg, bg) {
    for (let i = 1; i < w - 1; i++) { grid.set(x + i, y, b.h, fg, bg); grid.set(x + i, y + h - 1, b.h, fg, bg); }
    for (let j = 1; j < h - 1; j++) { grid.set(x, y + j, b.v, fg, bg); grid.set(x + w - 1, y + j, b.v, fg, bg); }
    grid.set(x, y, b.tl, fg, bg); grid.set(x + w - 1, y, b.tr, fg, bg); grid.set(x, y + h - 1, b.bl, fg, bg); grid.set(x + w - 1, y + h - 1, b.br, fg, bg);
  }

  // A filled panel with a border, and a title set into its top edge.
  ui.box = (x, y, w, h, opts = {}) => {
    const t = ui.theme, b = opts.border === undefined ? BOX : opts.border, bg = opts.bg === undefined ? t.ground : opts.bg, fg = opts.fg === undefined ? t.faint : opts.fg;
    // (The UI. With an id it also keeps what is under it from the taps and the
    // wheel: only what is drawn wholly inside it feels them.)
    if (ui.region(null, x, y, w, h).hot && opts.id !== undefined) ui.hot = opts.id;
    if (opts.id !== undefined && last().live) panels.push({ x, y, w, h });
    if (ui.skin && b) { ui.skin.plate(opts.plate || "panel", x, y, w, h, opts.state); if (opts.title) grid.put(x + 2, y, " " + opts.title + " ", opts.titleFg === undefined ? t.accent : opts.titleFg, undefined, false); return; }
    grid.fill(x, y, w, h, " ", t.ink, bg);
    if (b) border(b, x, y, w, h, fg, bg);
    if (opts.title) grid.put(x + 2, y, " " + opts.title + " ", opts.titleFg === undefined ? t.accent : opts.titleFg, bg, true);
  };

  // A line of text you can click. opts: { w (pad to this width), fg, on (drawn
  // as selected), label (its name for a screen reader, when what is drawn is a
  // sign: "Close" for "×"), h (rows high, 1: a thumb wants about 44 CSS pixels,
  // three rows of most grids; the words stand in the middle one), box (true, or
  // one of BOX and BOX_PLAIN: a border round it, 3 rows and 4 columns more than
  // its words unless you say; the words stand in the middle), edge (the
  // border's ink), off (true: it is there, and can't be pressed now) }.
  ui.button = (id, x, y, label, opts = {}) => {
    label = String(label);
    const b = opts.box === true ? BOX : opts.box || null, t = ui.theme, w = opts.w || len(label) + (b ? 4 : 0), h = opts.h || (b ? 3 : 1);
    const off = !!opts.off, r = ui.region(id, x, y, w, h, { label: opts.label === undefined ? label : opts.label, on: opts.on, off }), on = !off && (opts.on || r.hot), here = keyed !== null && keyed === id;
    label = fitText(label, b ? w - (ui.skin ? 2 : 1) : w);          // (a line of the frame gives way to the words, metal doesn't)
    const at = b ? x + Math.max(1, Math.floor((w - len(label)) / 2)) : x, mid = y + ((h - 1) >> 1);
    if (ui.skin && b) {
      const state = off ? "off" : opts.on ? "on" : here ? "key" : r.hot ? "hot" : ""; ui.skin.plate(opts.plate || "slim", x, y, w, h, state);
      grid.put(at, mid, label, opts.fg === undefined || state ? ui.skin.ink(state) : opts.fg, undefined, false);
    } else {
      const bg = on ? t.select : opts.bg;
      if (bg !== undefined) grid.fill(x, y, w, h, " ", t.ink, bg);
      if (b) border(b, x, y, w, h, on ? t.accent : off ? t.faint : opts.edge === undefined ? t.dim : opts.edge, bg);
      grid.put(at, mid, label, on ? t.accent : off ? t.faint : (opts.fg === undefined ? t.ink : opts.fg), bg, bg !== undefined);
    }
    // (Where the Tab key is, a mark before the words: beside a button that is chosen nothing else would say it.)
    if (b && here && at > x + 1) grid.put(at - 2 > x ? at - 2 : at - 1, mid, "▸", t.accent, undefined, false);
    return left(r) && !off;
  };

  // A row in a menu: a label on the left, a value on the right. Returns
  // -1 or +1 when it is clicked on its left or right half, 0 otherwise.
  ui.row = (id, x, y, w, label, value = "", opts = {}) => {
    value = value == null ? "" : String(value);
    const t = ui.theme, v0 = x + w - 1 - len(value);                     // where the value starts
    const r = ui.region(id, x, y, w, 1, { label: value ? label + ": " + value : String(label), at: x, back: value ? v0 : undefined }), on = opts.on || r.hot, bg = on ? t.select : opts.bg === undefined ? t.ground : opts.bg;
    grid.fill(x, y, w, 1, " ", t.ink, bg);
    grid.put(x + 1, y, (on ? "▸ " : "  ") + label, on ? t.accent : t.ink, bg, true);
    if (value) grid.put(v0, y, value, on ? t.accent : t.dim, bg, true);
    if (!left(r)) return 0;
    const at = r.tap ? r.tap.x : ptr.x;                                  // where the tap landed
    return value && at >= v0 && at < v0 + len(value) / 2 ? -1 : 1;
  };

  // A slider: [====----]. Returns the new value (0..1). opts: { h, fg, bg, label }.
  // h: how many rows take a finger (1; a thumb wants about 44 CSS pixels, so 3 of
  // 16). The bar is in the middle one, and a knob stands through all of them.
  ui.slider = (id, x, y, w, value, opts = {}) => {
    let v = Math.max(0, Math.min(1, value));
    const t = ui.theme, h = Math.max(1, Math.round(opts.h || 1)), r = ui.region(id, x, y, w, h, { label: opts.label === undefined ? String(id) : opts.label, role: "slider", now: Math.round(v * 100), most: 100 }), inner = Math.max(0, w - 2);
    // (A tap's own place: a finger has left by the time the frame runs. And a
    // press moves the slider only if it began on it, not one swiping past; it
    // goes on moving it when the finger strays off the row, as one row is
    // thinner than any finger.)
    const own = last(), held = own.live && ptr.down && press && inside({ x, y, w, h }, press.x, press.y);
    if (left(r) || held) v = Math.max(0, Math.min(1, ((left(r) && r.tap ? r.tap.x : ptr.x) - x - 1) / Math.max(1, inner - 1)));
    v = Math.max(0, Math.min(1, v + (r.wheel ? -Math.sign(r.wheel) * 0.05 : 0)));
    own.now = Math.round(v * 100);
    if (ui.skin) { ui.skin.slider(x, y + ((h - 1) >> 1), w, v, { state: held ? "held" : r.hot ? "hot" : "", mark: opts.mark }); return v; }
    const k = Math.round(v * inner), fg = r.hot ? t.accent : (opts.fg === undefined ? t.dim : opts.fg);
    if (h > 1 && opts.bg !== undefined) grid.fill(x, y, w, h, " ", fg, opts.bg);
    grid.put(x, y + ((h - 1) >> 1), "[" + "=".repeat(k) + "-".repeat(inner - k) + "]", fg, opts.bg, opts.bg !== undefined);
    if (h > 1 && inner > 0) for (let row = 0; row < h; row++) grid.put(x + 1 + Math.round(v * (inner - 1)), y + row, "|", fg, opts.bg, opts.bg !== undefined);
    return v;
  };

  // A setting that goes in steps (off, low, high...): one cell a step, each
  // its own glyph and ink, with ◂ and ▸ either side. A click on a step
  // chooses it; the arrows move one step, the wheel a step a turn (up: higher).
  // Returns the new index (0..n-1). Steps up to `index` are "on": a gauge
  // that rises to the setting, the steps above still drawn, dimmer, so the
  // whole range and where it changes always show.
  // opts: { glyphs (a string or array, one a step; default "▁▂▃▄▅▆▇█" spread
  // over n), ink(i, on) (default accent on, faint off), arrows (true),
  // live (true; false draws it and feels nothing, in "▕ ▏"), bg, label }.
  // It is n + 4 cells wide: arrow, space, the steps, space, arrow.
  ui.steps = (id, x, y, n, index, opts = {}) => {
    const t = ui.theme, live = opts.live !== false, arrows = opts.arrows !== false, bg = opts.bg;
    const src = opts.glyphs ? [...opts.glyphs] : [..."▁▂▃▄▅▆▇█"];
    const glyphAt = (i) => (opts.glyphs ? src[Math.min(src.length - 1, i)] : src[Math.round(i * (src.length - 1) / Math.max(1, n - 1))]);
    const ink = opts.ink || ((i, on) => (on ? t.accent : t.faint));
    let v = Math.max(0, Math.min(n - 1, index | 0));
    const at = arrows ? x + 2 : x;
    if (live) {
      if (arrows && ui.button(id + ":less", x, y, "◂", { fg: t.dim, bg, label: null })) v = Math.max(0, v - 1);
      const r = ui.region(id, at, y, n, 1, { label: opts.label === undefined ? String(id) : opts.label, role: "slider", now: v, most: n - 1 }), own = last();
      if (left(r)) v = Math.max(0, Math.min(n - 1, (r.tap ? r.tap.x : ptr.x) - at));
      if (r.turns) v = Math.max(0, Math.min(n - 1, v - r.turns));
      if (arrows && ui.button(id + ":more", at + n + 1, y, "▸", { fg: t.dim, bg, label: null })) v = Math.min(n - 1, v + 1);
      own.now = v;
    } else if (arrows) { grid.set(x, y, "▕", t.faint, bg); grid.set(at + n + 1, y, "▏", t.faint, bg); }
    if (arrows && bg !== undefined) { grid.set(x + 1, y, " ", t.ink, bg); grid.set(at + n, y, " ", t.ink, bg); }
    for (let i = 0; i < n; i++) grid.set(at + i, y, glyphAt(i), ink(i, i <= v), bg);
    return v;
  };

  // A label standing over a point, with a ▾ under it pointing at the point:
  // the name of what the pointer has rested on, a value just changed. Places
  // a `w`-wide bar `rise` rows above (x, y), kept inside `bounds` ({ x, y, w,
  // h }, default the grid), fills it with `bg` and draws the pointer; you
  // draw what goes in it at the { x, y } it returns.
  // opts: { bounds, rise (3), bg (theme ground), fg (pointer ink; theme accent), solid (true) }.
  ui.tip = (x, y, w, opts = {}) => {
    const t = ui.theme, b = opts.bounds || { x: 0, y: 0, w: grid.cols, h: grid.rows }, rise = opts.rise === undefined ? 3 : opts.rise;
    const px = Math.round(x), tx = Math.max(b.x, Math.min(b.x + b.w - w, Math.round(x - w / 2))), ty = Math.max(b.y, Math.round(y) - rise);
    if (opts.solid !== false) grid.fill(tx, ty, w, 1, " ", t.ink, opts.bg === undefined ? t.ground : opts.bg);
    grid.set(px, ty + 1, "▾", opts.fg === undefined ? t.accent : opts.fg);
    return { x: tx, y: ty };
  };

  // A window onto a list of lines taller than it. Returns the index of the
  // first line shown (it keeps its own scroll position, moved by the wheel);
  // draws a scroll bar in the last column when the list does not fit. It
  // takes no taps, so rows and buttons drawn in it after it get theirs.
  // opts: { end (start at the end), stick (stay at the end as lines arrive),
  // drag (a press that begins on it pulls it, for a finger: give ui.begin a
  // pointer whose `down` is true while one is), flick (the same, and let go of in
  // full swing it runs on, slower and slower; a finger put on it stops it. Go on
  // drawing while ui.moving is true), label }.
  ui.scroll = (id, x, y, w, h, total, opts = {}) => {
    const most = Math.max(0, total - h);
    let off = scroll.has(id) ? scroll.get(id) : (opts.end ? most : 0);
    const r = ui.region(id, x, y, w, h, { taps: false, label: most ? (opts.label === undefined ? String(id) : opts.label) : undefined, role: "scrollbar", now: Math.min(off, most), most });
    if (opts.stick && scroll.get(id + ":total") !== total && off >= (scroll.get(id + ":most") || 0)) off = most;   // was at the end: stay there
    // A finger pulls the list: the line under it stays under it.
    const run = gliding.get(id), box = { x, y, w, h };
    if ((opts.drag || opts.flick) && ptr.down && press && inside({ x, y, w, h }, press.x, press.y) && last().live) {
      if (!pulled.has(id)) pulled.set(id, { y: press.y, off });
      const from = pulled.get(id);
      off = Math.round(from.off + from.y - ptr.y);
      if (opts.flick) { from.box = box; from.trail = from.trail || []; from.trail.push({ t: time, y: ptr.y, off }); if (from.trail.length > 12) from.trail.shift(); }
    } else if (run && r.wheel) gliding.delete(id);
    else if (run) {
      run.off += run.v * gone; run.v *= Math.exp(-gone / 0.33); run.seen = true; run.box = box;
      off = Math.round(run.off);
      if (Math.abs(run.v) < 3 || run.off <= 0 || run.off >= most) gliding.delete(id);
    }
    off = Math.max(0, Math.min(most, off + Math.sign(r.wheel) * 2));
    scroll.set(id, off); scroll.set(id + ":total", total); scroll.set(id + ":most", most);
    if (most > 0) {
      const t = ui.theme, bar = Math.max(1, Math.round(h * h / total)), at = Math.round((h - bar) * off / most);
      for (let j = 0; j < h; j++) grid.set(x + w - 1, y + j, j >= at && j < at + bar ? "┃" : "┆", j >= at && j < at + bar ? (keyed === id ? t.accent : t.dim) : t.faint);
    }
    return off;
  };
  ui.scrollTo = (id, off) => { gliding.delete(id); scroll.set(id, off); };

  // A text field. Click to type in it; Enter or Escape leaves it. Returns the
  // (possibly edited) value. opts: { h (rows; wraps), placeholder, max, label
  // (its name for a screen reader; default the placeholder), inputMode (which
  // keyboard a phone shows: "numeric", "decimal", "email", "tel"...) }. A
  // phone shows its keyboard only after ui.attach.
  ui.input = (id, x, y, w, value, opts = {}) => {
    const t = ui.theme, h = opts.h || 1, field = { value: String(value == null ? "" : value), h, max: opts.max, inputMode: opts.inputMode };
    const r = ui.region(id, x, y, w, h, { label: opts.label || opts.placeholder || String(id), field });
    fields.add(id);
    if (left(r)) ui.focus = id;
    else if (ui.focus === id && taps.some((p) => !inside({ x, y, w, h }, p.x, p.y))) ui.focus = null;
    let v = field.value;
    if (page && page.typing(id)) field.value = v = page.read(field);
    else if (ui.focus === id) {
      for (const k of keys) {
        if (ui.focus !== id) break;                // (Enter or Escape left it: the rest isn't for this field)
        if (k.key === "Enter" && h === 1) ui.focus = null;
        else if (k.key === "Enter") v += "\n";
        else if (k.key === "Escape") ui.focus = null;
        else if (k.key === "Backspace") v = [...v].slice(0, -1).join("");
        else if ([...k.key].length === 1 && !k.ctrl && (opts.max === undefined || len(v) < opts.max)) v += k.key;
      }
    }
    const bg = opts.bg === undefined ? t.select : opts.bg;
    grid.fill(x, y, w, h, " ", t.ink, bg);
    field.value = v;
    const lines = wrapText(v, w - 1), from = Math.max(0, lines.length - h);
    if (!v && ui.focus !== id && opts.placeholder) grid.put(x, y, opts.placeholder, t.faint, bg, false);
    for (let i = from; i < lines.length; i++) grid.put(x, y + i - from, lines[i], t.ink, bg, false);
    if (ui.focus === id || keyed === id) {
      // The caret (dim: the Tab key is on it, and Enter would start typing).
      // sits after what was typed, spaces at the end included (wrapping drops them).
      const last = lines[lines.length - 1] || "", trail = (/[ \t]+$/.exec(v.slice(v.lastIndexOf("\n") + 1)) || [""])[0].length;
      grid.set(Math.min(x + w - 1, x + len(last) + trail), y + Math.min(h - 1, lines.length - 1 - from), "▏", ui.focus === id ? t.accent : t.dim, bg);
    }
    return v;
  };

  /** For a screen reader: what has just happened ("Copied"), which a canvas can't tell it. Nothing is drawn, and before ui.attach nothing is said. */
  ui.say = (text) => { if (page) page.say(String(text)); };

  // On a page, a canvas is one picture: a phone opens no keyboard for a text
  // field drawn in it, Tab finds no button, a screen reader says nothing.
  // ui.attach(canvas, changed) lays a real element over each widget, there
  // but not seen, and never in the pointer's way:
  //   - tapping a text field opens the phone's keyboard, and typing, paste,
  //     autocorrect and Chinese or Japanese input all reach it;
  //   - Tab goes from widget to widget (the one it is on is drawn as if the
  //     pointer were), Enter or Space presses it, the arrow keys move a
  //     slider, a setting or a list;
  //   - a screen reader reads each by its label.
  // Call ui.tap from inside the pointer's own handler, not later in the frame:
  // a phone opens its keyboard only then. `changed` is called when something
  // happened that the canvas's own events don't tell of, for an app that draws
  // only when it has to. Returns a function that takes it all away again.
  ui.attach = (canvas, changed = () => {}) => {
    if (page) page.remove();
    const doc = canvas.ownerDocument, host = doc.createElement("div"), field = doc.createElement("textarea"), els = new Map();
    let typing = null, unread = false, composing = false, pressing = false, byKey = false, at = "";
    host.style.cssText = "position:fixed;overflow:hidden;opacity:0;pointer-events:none;margin:0;";
    // (16px: a smaller one, and an iPhone zooms the page in to it.)
    field.style.cssText = "position:absolute;resize:none;border:0;padding:0;margin:0;font-size:16px;opacity:0;pointer-events:none;";
    (canvas.closest("dialog") || doc.body).append(host);
    const place = (el, r) => {
      const to = `${r.x}|${r.y}|${r.w}|${r.h}|${grid.cols}|${grid.rows}`;
      if (el.fried === to) return;
      el.fried = to;
      el.style.left = r.x / grid.cols * 100 + "%"; el.style.top = r.y / grid.rows * 100 + "%"; el.style.width = r.w / grid.cols * 100 + "%"; el.style.height = r.h / grid.rows * 100 + "%";
    };
    const attr = (el, name, v) => { if (v === undefined || v === null) { if (el.hasAttribute(name)) el.removeAttribute(name); } else if (el.getAttribute(name) !== String(v)) el.setAttribute(name, v); };
    const fits = (v, f) => { if (f.h === 1) v = v.replace(/\s*\n/g, " "); return f.max !== undefined && len(v) > f.max ? cellsOf(v).slice(0, f.max).join("") : v; };
    const over = () => { const r = canvas.getBoundingClientRect(), to = `${r.left}|${r.top}|${r.width}|${r.height}`; if (to !== at) { at = to; host.style.left = r.left + "px"; host.style.top = r.top + "px"; host.style.width = r.width + "px"; host.style.height = r.height + "px"; } };

    function open(r) {
      if (typing === r.id && doc.activeElement === field) return;
      const el = els.get(r.id);
      typing = null; unread = composing = false; byKey = pressing;       // (null while the field moves: moving it blurs it)
      field.value = r.field.value;
      attr(field, "inputmode", r.field.inputMode); attr(field, "enterkeyhint", r.field.h === 1 ? "done" : null); attr(field, "aria-label", r.label);
      over(); place(field, r);
      if (el) { el.after(field); el.tabIndex = -1; } else host.append(field);       // (in its button's place, so that Tab goes on from there)
      field.focus();
      typing = ui.focus = r.id;
      field.setSelectionRange(field.value.length, field.value.length);
    }
    function close(left) {
      const id = typing, back = left && byKey;               // (opened from the keyboard: Tab goes on from here)
      typing = null;
      if (ui.focus === id) ui.focus = null;
      const el = els.get(id);
      if (el) el.tabIndex = 0;
      if (back && el) el.focus();
      field.remove();
    }
    field.oninput = () => { unread = true; changed(); };
    field.oncompositionstart = () => { composing = true; };
    field.oncompositionend = () => { composing = false; };
    field.onblur = () => { if (typing !== null && doc.activeElement !== field) { close(false); changed(); } };   // (not when the whole window lost it)
    field.onkeydown = (e) => {
      const f = typing !== null && lastRegions.find((r) => r.id === typing), leave = !e.isComposing && (e.key === "Escape" || (e.key === "Enter" && f && f.field.h === 1));
      if (leave) { e.preventDefault(); close(true); changed(); }
      // The letters are this field's: a game behind it must not walk on "w",
      // and an app that prevents what ui.key took would prevent the typing.
      // (Enter and Escape go on, for an app that sends or closes on them.)
      else {
        e.stopPropagation();
        if (/^(Arrow|Home$|End$|Page)/.test(e.key) && !e.isComposing) e.preventDefault();      // (the caret drawn is at the end: it stays there)
      }
    };
    // A finger's tap is followed by a mouse press that would take the focus,
    // and the keyboard, away again.
    const hold = (e) => { if (typing !== null) e.preventDefault(); };
    canvas.addEventListener("mousedown", hold);

    function button(id) {
      const el = doc.createElement("button");
      el.type = "button";
      el.style.cssText = "position:absolute;border:0;padding:0;margin:0;opacity:0;pointer-events:none;font-size:16px;overflow:hidden;";
      const cell = () => lastRegions.find((r) => r.id === id && r.live);
      const press = (r, x) => { pressing = true; ui.tap(x === undefined ? r.x + (r.w >> 1) : x, r.y); pressing = false; changed(); };
      el.onfocus = () => { keyed = id; changed(); };
      el.onblur = () => { if (keyed === id) keyed = null; changed(); };
      el.onclick = (e) => { e.stopPropagation(); const r = cell(); if (r && !r.role) press(r, r.at); };
      el.onkeydown = (e) => {
        const r = cell(), step = { ArrowUp: -1, ArrowRight: -1, ArrowDown: 1, ArrowLeft: 1 }[e.key];
        if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); return; }              // (they come as a click)
        if (!r || !step || e.ctrlKey || e.metaKey || e.altKey) return;
        if (r.role) ui.wheel(r.x, r.y, step);
        else if (r.back !== undefined && /Left|Right/.test(e.key)) press(r, step > 0 ? r.back : r.at);
        else return;
        e.preventDefault(); e.stopPropagation(); changed();
      };
      return el;
    }

    // After each frame: the elements are the widgets it drew, in that order.
    function sync() {
      over();
      const seen = new Set();
      let next = host.firstChild;
      for (const r of lastRegions) {
        if (!r.live || r.id === null || !r.label || seen.has(r.id)) continue;
        seen.add(r.id);
        let el = els.get(r.id);
        if (!el) els.set(r.id, el = button(r.id));
        if (next === field) next = next.nextSibling;
        if (el === next) next = next.nextSibling; else { const had = doc.activeElement === el; host.insertBefore(el, next); if (had) el.focus(); }
        place(el, r);
        attr(el, "aria-label", r.field && r.field.value ? r.label + ": " + r.field.value : r.label);
        attr(el, "aria-pressed", r.on === undefined ? null : !!r.on); attr(el, "aria-disabled", r.off ? true : null);
        attr(el, "role", r.role); attr(el, "aria-valuemin", r.role && 0); attr(el, "aria-valuenow", r.role && r.now); attr(el, "aria-valuemax", r.role && r.most);
      }
      for (const [id, el] of els) if (!seen.has(id)) { els.delete(id); if (keyed === id) keyed = null; el.remove(); }
      if (typing !== null && ui.focus !== typing) close(false);
      else if (ui.focus !== null && typing === null) { const r = lastRegions.find((q) => q.id === ui.focus && q.field); if (r) open(r); }      // (the app put the focus there)
    }

    /** @type {any} */ let status = null;
    page = {
      field, open, sync,
      say(text) {
        if (!status) { status = doc.createElement("div"); status.setAttribute("role", "status"); status.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;"; (canvas.closest("dialog") || doc.body).append(status); }
        if (status.textContent !== text) status.textContent = text;
      },
      typing: (id) => typing === id,
      // What is typed so far; or, when the app itself has changed the text, the app's.
      read(f) {
        const v = unread ? fits(field.value, f) : f.value;
        if (field.value !== v && !composing) field.value = v;
        unread = false;
        return v;
      },
      remove() { typing = null; keyed = null; page = null; canvas.removeEventListener("mousedown", hold); field.onblur = null; host.remove(); if (status) status.remove(); },
    };
    return page.remove;
  };

  return ui;
}
