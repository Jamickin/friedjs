// fried-plates.js -- optional addon: worked metal under the words of a fried-grid-ui.
//
// fried-grid-ui draws buttons, boxes and sliders in lines. With plates they are metal, as on the screen of an old role-playing
// game: fried-ornate's shapes in characters finer than the words, on a canvas of their own that lies under them.
//
//   const plates = createPlates({ canvas: under });       // the canvas of the words lies over it, and is see-through
//   const ui = createGridUi(plates.theme); ui.skin = plates;
//   plates.resize(cols, rows, 8, devicePixelRatio);        // the words' own characters, the width of one in CSS pixels
//   // each time it is drawn:
//   grid.clear(" ", 0, TRANSPARENT); plates.begin(); ui.begin(grid, pointer);
//   ui.button("go", 2, 2, "sail", { box: true });          // as ever
//   ui.end(); plates.end(); words.draw(grid);
//
// Each plate is made once for its size and state, and put down after that, so a list that scrolls costs a few dozen small pictures
// and no characters. What a button is can be seen: resting, under the mouse, chosen, where the Tab key is, held, or off.
import { createGrid, createGridRenderer, mixColor, TRANSPARENT } from "./fried-grid.js";
import { paintGauge } from "./fried-gilt.js";
import { createRelief, curve } from "./fried-ornate.js";

/** Gold on black: the metal dark to bright, the same lit, and the words. */
export const PLATE_LOOK = Object.freeze({
  ground: 0x0b0806, inks: [0x4a2c12, 0x5e3a16, 0x74501c, 0x8a6022, 0xa07028, 0xc08838, 0xe0a850, 0xffd890], lit: [0x6a3410, 0x844214, 0xa0541a, 0xc07020, 0xe09030, 0xf8b848, 0xffd878, 0xfff2c0],
  ink: 0xf3dfb4, dim: 0xb8965e, faint: 0x6e5230, accent: 0xffe08a, fill: 0xc8582a, pressed: 0x3a1c0c,
});

/** A plate's shape, `w` by `h` CSS pixels: "slim", "button", "panel", "plaque" or "scene". Each is laid out for its size: nothing in it stretches. */
export function plateMetal(kind, w, h) {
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
  } else if (kind === "slim") {
    bar(2.2, 1.5); corners((x, y) => { m.gem(x(3.2), y(3.2), 4.2, 4.2, { high: 1.7 }); });
    // (a leaf on either side of the corner, where there is room for it)
    if (w > 60) for (const s of [0, 1]) for (const y of [2.2, h - 2.2]) { const x = s ? w : 0, q = s ? -1 : 1, d = y < h / 2 ? 1 : -1; m.stroke(curve([x + q * 8, y], [x + q * 12, y + d * 3.4], [x + q * 17, y + d * 2.6], [x + q * 20, y]), { r: 1.5, to: 0.7 }); }
  } else { bar(3, 1.8); corners((x, y) => m.dome(x(4), y(4), 3.6).dome(x(4), y(4), 1.6, { high: 1.9 })); }
  return m;
}

/**
 * The plates of one canvas. `look`: PLATE_LOOK, or what is other in it. The last two are for tests, which bring canvases of their own.
 * @param {any} options
 */
export function createPlates({ canvas, look = {}, makeCanvas = () => document.createElement("canvas"), rendererOptions = {} }) {
  const L = { ...PLATE_LOOK, ...look }, pen = canvas.getContext("2d"), made = new Map(), dull = L.inks.map((c) => mixColor(L.ground, c, 0.45)), rest = mixColor(L.ground, L.dim, 0.62);
  let n = 0, dpr = 1, fine = 2, edge = 0, list = /** @type {any[]} */ ([]), said = /** @type {any} */ (null), clip = /** @type {any} */ (null), scratch = /** @type {any} */ (null), press = /** @type {any} */ (null);

  /** As many characters as the words have; `wide`: one of them in CSS pixels, twice as high. */
  function resize(cols, rows, wide, ratio = 1) {
    const px = Math.max(1, Math.round(wide * ratio)), W = cols * px, H = rows * px * 2;
    if (px !== n || ratio !== dpr) { made.clear(); n = px; dpr = ratio; fine = Math.max(1, Math.round(px / 6)); edge = Math.round(px * 0.3); }
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = W / ratio + "px"; canvas.style.height = H / ratio + "px"; said = null; }
  }

  // A small picture of its own, `w` by `h` of the screen's pixels: `paint` says what stands in its fine characters.
  function picture(w, h, paint) {
    const cols = Math.max(1, Math.floor(w / fine)), rows = Math.max(1, Math.floor(h / fine / 2)), W = cols * fine, H = rows * fine * 2, out = makeCanvas(), grid = createGrid(cols, rows); out.width = w; out.height = h;
    if (!press) { scratch = makeCanvas(); press = createGridRenderer({ canvas: scratch, pixels: true, alpha: true, fill: 1.3, weight: "700", makeCanvas, ...rendererOptions }); }
    grid.clear(" ", 0, TRANSPARENT); paint(grid, fine / dpr); press.resize(cols, rows, W / dpr, H / dpr, dpr); press.draw(grid);
    out.getContext("2d").drawImage(scratch, 0, 0, W, H, (w - W) >> 1, (h - H) >> 1, W, H); return out;
  }
  // (At most a few hundred: a page that gives its boxes ever other sizes begins anew.)
  const keep = (key, make) => { let it = made.get(key); if (!it) { if (made.size > 300) made.clear(); made.set(key, it = make()); } return it; };
  function carve(grid, cell, shape, inks, fill) {
    const cells = shape(grid.cols * cell, grid.rows * cell * 2).shade({ cell: [cell, cell * 2], cols: grid.cols, rows: grid.rows, inks: inks.length });
    for (let y = 0; y < grid.rows; y++) for (let x = 0; x < grid.cols; x++) {
      const k = y * grid.cols + x, i = cells.inks[k];
      if (i >= 0) grid.set(x, y, cells.glyphs[k], inks[i], mixColor(L.ground, inks[i], 0.5)); else if (fill !== undefined && x > 1 && y > 0 && x < grid.cols - 2 && y < grid.rows - 1) grid.set(x, y, " ", 0, fill);
    }
  }
  const metal = (state) => (state === "off" ? dull : state ? L.lit : L.inks), filled = (state) => (state === "on" || state === "held" ? L.pressed : undefined);
  const plateOf = (p) => keep(`${p.kind} ${p.w} ${p.h} ${p.state}`, () => picture(p.w * n, p.h * n * 2 - (p.kind === "slim" ? 2 * edge : 0), (grid, cell) => carve(grid, cell, (w, h) => plateMetal(p.kind, w, h), metal(p.state), filled(p.state))));
  const barOf = (w, full, state, tint) => keep(`bar ${w} ${full} ${state} ${tint || ""}`, () => picture(w * n, n * 2, (grid) => {
    paintGauge(grid, { fill: full, ink: L.fill, inks: metal(state), ground: L.ground });
    if (tint) for (let x = 2; x < grid.cols - 2; x++) { const c = tint[Math.min(tint.length - 1, Math.floor((x - 2) / (grid.cols - 4) * tint.length))]; for (let y = 1; y < grid.rows - 1; y++) grid.set(x, y, y & 1 ? "=" : "-", mixColor(c, 0xffffff, 0.2), mixColor(L.ground, c, 0.75)); }
  }));
  // (The stone: a gem in a setting, higher than the bar, so that it is found and can be held.)
  const knobOf = (state) => keep(`knob ${state}`, () => picture(Math.round(n * 1.9), Math.round(n * 3.6), (grid, cell) => carve(grid, cell, (w, h) => { const m = createRelief(w, h); m.stroke([[w / 2, 1], [w - 1.4, h / 2], [w / 2, h - 1], [1.4, h / 2], [w / 2, 1]], { r: 1.4 }); m.gem(w / 2, h / 2, w * 0.36, h * 0.38, { high: 2.2 }); return m; }, L.lit, state === "held" ? L.fill : L.pressed)));

  function put(p) {
    if (p.clip) { pen.save(); pen.beginPath(); pen.rect(0, p.clip[0] * n * 2, canvas.width, (p.clip[1] - p.clip[0]) * n * 2); pen.clip(); }
    const x = p.x * n, y = p.y * n * 2;
    // (A slim one leaves a little room above and below it, so that two rows of them don't touch.)
    if (p.kind !== "slider") pen.drawImage(plateOf(p), x, y + (p.kind === "slim" ? edge : 0));
    else {
      const wide = p.w * n, run = wide - n * 2, at = Math.round(x + n + run * p.value);
      pen.drawImage(barOf(p.w, 0, p.state, p.tint), x, y); if (p.value > 0 && !p.tint) pen.drawImage(barOf(p.w, 1, p.state), 0, 0, at - x, n * 2, x, y, at - x, n * 2);
      if (p.mark >= 0) { pen.fillStyle = "#" + L.ink.toString(16).padStart(6, "0"); pen.fillRect(Math.round(x + n + run * p.mark), y, Math.max(1, Math.round(dpr)), n * 2); }
      if (p.value >= 0) { const knob = knobOf(p.state); pen.drawImage(knob, at - (knob.width >> 1), y + n - (knob.height >> 1)); }
    }
    if (p.clip) pen.restore();
  }

  return {
    look: L, theme: { ink: L.ink, dim: L.dim, faint: L.faint, accent: L.accent, ground: TRANSPARENT, select: TRANSPARENT }, resize,
    /** What follows is a new picture. */
    begin() { list = []; clip = null; },
    /** Only between these rows of the words, until it is called without any: for a list that scrolls. */
    within(from, to) { clip = from === undefined ? null : [from, to]; },
    /** A plate under `w` by `h` characters of the words. state: "" resting, "hot", "on", "key", "held" or "off". */
    plate(kind, x, y, w, h, state = "") { list.push({ kind, x, y, w, h, state, clip }); },
    /** A bar one row high, filled as far as `value` (0 to 1; below 0 it is empty and has no stone), with a stone to hold it by. `mark`: a line at a place of its own, below 0 for none. `tint`: colours from one end to the other, in place of the filling. */
    slider(x, y, w, value, { state = "", mark = -1, tint = null } = {}) { list.push({ kind: "slider", x, y, w, h: 1, state, value: value < 0 ? -1 : Math.min(1, value), mark, tint, clip }); },
    /** What the words on a plate are written in. */
    ink: (state) => (state === "on" || state === "held" ? L.accent : state === "off" ? rest : state ? L.ink : L.dim),
    /** Draws them, if anything is other than last time. Returns whether it was. */
    end() { const now = JSON.stringify(list); if (now === said) return false; said = now; pen.clearRect(0, 0, canvas.width, canvas.height); for (const p of list) put(p); return true; },
    destroy() { if (press) press.destroy(); press = scratch = null; made.clear(); said = null; },
  };
}
