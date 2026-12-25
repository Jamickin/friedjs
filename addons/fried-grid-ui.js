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
//   ui.tap(x, y);            // a click happened at these cells
//   ui.wheel(x, y, dy);
//   ui.key(event);           // returns true if a text field took it
//   ui.over(x, y);           // is anything of the UI under here? (so the game
//                            // behind it can ignore the press)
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
// Plain data, runs in Node.

export const BOX = { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│" };
export const BOX_PLAIN = { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" };

// Break text into lines no wider than `width` cells. Newlines are kept.
export function wrapText(text, width) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "", n = 0;                              // n: how many characters `line` is (counted once, not per word)
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const wl = /[\ud800-\udfff]/.test(word) ? [...word].length : word.length;
      if (n && n + 1 + wl > width) { out.push(line); line = word; n = wl; }
      else if (n) { line += " " + word; n += 1 + wl; }
      else { line = word; n = wl; }
      while (n > width && width > 0) { const cs = [...line]; out.push(cs.slice(0, width).join("")); line = cs.slice(width).join(""); n = cs.length - width; }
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
  };
  let grid = null, ptr = { x: -1, y: -1, down: false }, muted = false, modal = null;
  let taps = [], wheels = [], keys = [];
  let press = null, wasDown = false;               // where the press in progress began (null: none)
  const pulled = new Map();                        // lists being dragged: id -> where the finger and the list were
  let regions = [], lastRegions = [];
  const scroll = new Map();
  let fields = new Set();                          // the text fields drawn this frame
  const len = (s) => [...s].length;
  // The widgets answer to the left button; a region tells you which button it was.
  const left = (r) => r.clicked && (!r.tap || !r.tap.button);
  const inside = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

  ui.begin = (g, pointer = ptr) => {
    grid = g; ptr = pointer;
    if (ptr.down && !wasDown) press = { x: ptr.x, y: ptr.y };
    if (!ptr.down) { press = null; pulled.clear(); }
    wasDown = !!ptr.down;
    regions = []; ui.hot = null; muted = false; modal = null; fields = new Set();
  };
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
  ui.end = () => { modal = null; lastRegions = regions; taps = []; wheels = []; keys = []; if (ui.focus !== null && !fields.has(ui.focus)) ui.focus = null; };
  ui.tap = (x, y, button = 0) => { taps.push({ x, y, button }); };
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
  ui.region = (id, x, y, w, h, opts) => {
    const r = { id, x, y, w, h };
    regions.push(r);
    r.live = !(muted || (modal && !(x >= modal.x && y >= modal.y && x + w <= modal.x + modal.w && y + h <= modal.y + modal.h)));
    r.taps = r.live && id !== null && !(opts && opts.taps === false);
    if (!r.live) return { hot: false, clicked: false, wheel: 0, turns: 0, tap: null };
    const hot = inside(r, ptr.x, ptr.y);
    if (hot && id !== null) ui.hot = id;
    let clicked = false, wheel = 0, turns = 0, tap = null;
    if (!opts || opts.taps !== false) for (const t of taps) if (!t.used && inside(r, t.x, t.y) && id !== null) { clicked = true; t.used = true; tap = t; }
    for (const wv of wheels) if (!wv.used && inside(r, wv.x, wv.y) && id !== null) { wheel += wv.dy; turns += Math.sign(wv.dy); wv.used = true; }
    return { hot, clicked, wheel, turns, tap };
  };

  ui.text = (x, y, text, fg = ui.theme.ink, bg) => { grid.put(x, y, String(text), fg, bg, bg !== undefined); return len(String(text)); };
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
    grid.put(x, y, String(text), fg, opts.bg, opts.bg !== undefined);
    const cps = [...String(text)];
    let hit = null;
    marks.forEach((m, k) => {
      const r = ui.region(id + ":" + k, x + m.x, y, m.len, 1);
      const mfg = opts.markFg ? opts.markFg(m) : t.accent, mbg = r.hot ? t.select : opts.markBg ? opts.markBg(m) : opts.bg;
      for (let i = 0; i < m.len; i++) grid.set(x + m.x + i, y, cps[m.x + i] || " ", mfg, mbg);
      if (left(r) && !hit) hit = m;
    });
    return hit;
  };

  // A filled panel with a border, and a title set into its top edge.
  ui.box = (x, y, w, h, opts = {}) => {
    const t = ui.theme, b = opts.border === undefined ? BOX : opts.border, bg = opts.bg === undefined ? t.ground : opts.bg, fg = opts.fg === undefined ? t.faint : opts.fg;
    ui.region(opts.id === undefined ? null : opts.id, x, y, w, h);
    grid.fill(x, y, w, h, " ", t.ink, bg);
    if (b) {
      for (let i = 1; i < w - 1; i++) { grid.set(x + i, y, b.h, fg, bg); grid.set(x + i, y + h - 1, b.h, fg, bg); }
      for (let j = 1; j < h - 1; j++) { grid.set(x, y + j, b.v, fg, bg); grid.set(x + w - 1, y + j, b.v, fg, bg); }
      grid.set(x, y, b.tl, fg, bg); grid.set(x + w - 1, y, b.tr, fg, bg); grid.set(x, y + h - 1, b.bl, fg, bg); grid.set(x + w - 1, y + h - 1, b.br, fg, bg);
    }
    if (opts.title) grid.put(x + 2, y, " " + opts.title + " ", opts.titleFg === undefined ? t.accent : opts.titleFg, bg, true);
  };

  // A line of text you can click. opts: { w (pad to this width), fg, on (drawn as selected) }.
  ui.button = (id, x, y, label, opts = {}) => {
    label = String(label);
    const t = ui.theme, w = opts.w || len(label), r = ui.region(id, x, y, w, 1), on = opts.on || r.hot;
    const bg = on ? t.select : opts.bg;
    if (bg !== undefined) grid.fill(x, y, w, 1, " ", t.ink, bg);
    grid.put(x, y, label, on ? t.accent : (opts.fg === undefined ? t.ink : opts.fg), bg, bg !== undefined);
    return left(r);
  };

  // A row in a menu: a label on the left, a value on the right. Returns
  // -1 or +1 when it is clicked on its left or right half, 0 otherwise.
  ui.row = (id, x, y, w, label, value = "", opts = {}) => {
    value = value == null ? "" : String(value);
    const t = ui.theme, r = ui.region(id, x, y, w, 1), on = opts.on || r.hot, bg = on ? t.select : opts.bg === undefined ? t.ground : opts.bg;
    grid.fill(x, y, w, 1, " ", t.ink, bg);
    grid.put(x + 1, y, (on ? "▸ " : "  ") + label, on ? t.accent : t.ink, bg, true);
    if (value) grid.put(x + w - 1 - len(value), y, value, on ? t.accent : t.dim, bg, true);
    if (!left(r)) return 0;
    const at = r.tap ? r.tap.x : ptr.x, v0 = x + w - 1 - len(value);     // where the tap landed; where the value starts
    return value && at >= v0 && at < v0 + len(value) / 2 ? -1 : 1;
  };

  // A slider: [====----]. Returns the new value (0..1).
  ui.slider = (id, x, y, w, value, opts = {}) => {
    const t = ui.theme, r = ui.region(id, x, y, w, 1), inner = Math.max(0, w - 2);
    let v = Math.max(0, Math.min(1, value));
    // (A tap's own place: a finger has left by the time the frame runs. And a
    // press moves the slider only if it began on it, not one swiping past.)
    const held = r.hot && ptr.down && press && inside({ x, y, w, h: 1 }, press.x, press.y);
    if (left(r) || held) v = Math.max(0, Math.min(1, ((left(r) && r.tap ? r.tap.x : ptr.x) - x - 1) / Math.max(1, inner - 1)));
    v = Math.max(0, Math.min(1, v + (r.wheel ? -Math.sign(r.wheel) * 0.05 : 0)));
    const k = Math.round(v * inner);
    grid.put(x, y, "[" + "=".repeat(k) + "-".repeat(inner - k) + "]", r.hot ? t.accent : (opts.fg === undefined ? t.dim : opts.fg), opts.bg, opts.bg !== undefined);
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
  // live (true; false draws it and feels nothing, in "▕ ▏"), bg }.
  // It is n + 4 cells wide: arrow, space, the steps, space, arrow.
  ui.steps = (id, x, y, n, index, opts = {}) => {
    const t = ui.theme, live = opts.live !== false, arrows = opts.arrows !== false, bg = opts.bg;
    const src = opts.glyphs ? [...opts.glyphs] : [..."▁▂▃▄▅▆▇█"];
    const glyphAt = (i) => (opts.glyphs ? src[Math.min(src.length - 1, i)] : src[Math.round(i * (src.length - 1) / Math.max(1, n - 1))]);
    const ink = opts.ink || ((i, on) => (on ? t.accent : t.faint));
    let v = Math.max(0, Math.min(n - 1, index | 0));
    const at = arrows ? x + 2 : x;
    if (live) {
      if (arrows && ui.button(id + ":less", x, y, "◂", { fg: t.dim, bg })) v = Math.max(0, v - 1);
      const r = ui.region(id, at, y, n, 1);
      if (left(r)) v = Math.max(0, Math.min(n - 1, (r.tap ? r.tap.x : ptr.x) - at));
      if (r.turns) v = Math.max(0, Math.min(n - 1, v - r.turns));
      if (arrows && ui.button(id + ":more", at + n + 1, y, "▸", { fg: t.dim, bg })) v = Math.min(n - 1, v + 1);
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
  // pointer whose `down` is true while one is) }.
  ui.scroll = (id, x, y, w, h, total, opts = {}) => {
    const r = ui.region(id, x, y, w, h, { taps: false }), most = Math.max(0, total - h);
    let off = scroll.has(id) ? scroll.get(id) : (opts.end ? most : 0);
    if (opts.stick && scroll.get(id + ":total") !== total && off >= (scroll.get(id + ":most") || 0)) off = most;   // was at the end: stay there
    // A finger pulls the list: the line under it stays under it.
    if (opts.drag && ptr.down && press && inside({ x, y, w, h }, press.x, press.y) && !muted) {
      if (!pulled.has(id)) pulled.set(id, { y: press.y, off });
      const from = pulled.get(id);
      off = Math.round(from.off + from.y - ptr.y);
    }
    off = Math.max(0, Math.min(most, off + Math.sign(r.wheel) * 2));
    scroll.set(id, off); scroll.set(id + ":total", total); scroll.set(id + ":most", most);
    if (most > 0) {
      const t = ui.theme, bar = Math.max(1, Math.round(h * h / total)), at = Math.round((h - bar) * off / most);
      for (let j = 0; j < h; j++) grid.set(x + w - 1, y + j, j >= at && j < at + bar ? "┃" : "┆", j >= at && j < at + bar ? t.dim : t.faint);
    }
    return off;
  };
  ui.scrollTo = (id, off) => { scroll.set(id, off); };

  // A text field. Click to type in it; Enter or Escape leaves it. Returns the
  // (possibly edited) value. opts: { h (rows; wraps), placeholder, max }.
  ui.input = (id, x, y, w, value, opts = {}) => {
    const t = ui.theme, h = opts.h || 1, r = ui.region(id, x, y, w, h);
    fields.add(id);
    if (left(r)) ui.focus = id;
    else if (ui.focus === id && taps.some((p) => !inside({ x, y, w, h }, p.x, p.y))) ui.focus = null;
    let v = String(value == null ? "" : value);
    if (ui.focus === id) {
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
    const lines = wrapText(v, w - 1), from = Math.max(0, lines.length - h);
    if (!v && ui.focus !== id && opts.placeholder) grid.put(x, y, opts.placeholder, t.faint, bg, false);
    for (let i = from; i < lines.length; i++) grid.put(x, y + i - from, lines[i], t.ink, bg, false);
    if (ui.focus === id) {
      // The caret sits after what was typed, spaces at the end included (wrapping drops them).
      const last = lines[lines.length - 1] || "", trail = (/[ \t]+$/.exec(v.slice(v.lastIndexOf("\n") + 1)) || [""])[0].length;
      grid.set(Math.min(x + w - 1, x + len(last) + trail), y + Math.min(h - 1, lines.length - 1 - from), "▏", t.accent, bg);
    }
    return v;
  };

  return ui;
}
