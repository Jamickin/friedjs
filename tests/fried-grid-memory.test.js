// What a character grid keeps in memory besides its own picture (0.35.1).
// Each renderer kept a sheet of glyphs of 2048 x 2048 pixels, 16 MB, however
// small its grid; the sheet now starts small and grows with what is drawn.
import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, createGridRenderer } from "../addons/fried-grid.js";

// A canvas that knows what was drawn where, a glyph to a spot: `at` holds
// "x,y" -> "glyph colour". Setting a size wipes it, as it does a real one.
function canvas(made) {
  let w = 0, h = 0;
  const at = new Map();
  const ctx = {
    fillStyle: "", font: "",
    fillText(s, x, y) { at.set(`${Math.floor(x / cell.w)},${Math.floor(y / cell.h)}`, `${s} ${ctx.fillStyle}`); },
    clearRect(x, y, rw, rh) { for (const k of [...at.keys()]) { const [cx, cy] = k.split(",").map((n, i) => n * (i ? cell.h : cell.w)); if (cx >= x && cy >= y && cx < x + rw && cy < y + rh) at.delete(k); } },
    fillRect(x, y, rw, rh) { ctx.clearRect(x, y, rw, rh); },
    drawImage(from, sx, sy, sw, sh, dx, dy) {
      if (from.width === 0 || from.height === 0) throw new Error("drawn from a canvas that was let go");
      if (sw === undefined) { for (const [k, v] of from.at) at.set(k, v); return; }
      if (dx === undefined) return;                   // (the old picture stretched to a new size, until the next draw)
      const v = from.at.get(`${sx / cell.w},${sy / cell.h}`);
      assert.ok(v, `nothing had been drawn at ${sx}, ${sy} of the sheet`);
      at.set(`${dx / cell.w},${dy / cell.h}`, v);
    },
    measureText: () => ({ width: 1 }), save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
  };
  const c = { at, style: {}, getContext: () => ctx, peak: 0 };
  const sized = () => { at.clear(); c.peak = Math.max(c.peak, w * h * 4); };
  Object.defineProperty(c, "width", { get: () => w, set: (v) => { w = v; sized(); } });
  Object.defineProperty(c, "height", { get: () => h, set: (v) => { h = v; sized(); } });
  ctx.canvas = c;
  if (made) made.push(c);
  return c;
}
let cell = { w: 0, h: 0 };
function make(cols, rows, cw, ch, opts = {}) {
  cell = { w: cw, h: ch };
  const made = [], screen = canvas(), r = createGridRenderer({ canvas: screen, makeCanvas: () => canvas(made), fonts: null, ...opts });
  r.resize(cols, rows, cols * cw, rows * ch, 1);
  return { r, made, screen, grid: createGrid(cols, rows).clear(" ", 0, 0x101010) };
}
const bytes = (made) => made.reduce((sum, c) => sum + c.width * c.height * 4, 0);
const MB = 1048576;
// Every cell of the canvas holds the glyph and the colour the grid says.
function matches({ screen, grid }, note) {
  for (let i = 0; i < grid.n; i++) {
    const want = grid.ch[i] === 32 ? undefined : `${String.fromCodePoint(grid.ch[i])} #${grid.fg[i].toString(16).padStart(6, "0")}`;
    assert.equal(screen.at.get(`${i % grid.cols},${Math.floor(i / grid.cols)}`), want, `${note}: cell ${i}`);
  }
}

test("fried-grid memory: a small grid keeps a small sheet of glyphs, and eleven of them hardly more than their pictures", () => {
  let all = 0;
  for (let k = 0; k < 11; k++) {
    const m = make(20, 10, 24, 48);
    assert.equal(bytes(m.made), 0, "nothing drawn, nothing kept");
    for (let i = 0; i < m.grid.n; i++) m.grid.set(i % 20, Math.floor(i / 20), " .:-=+*#%@"[i % 10], [0x601808, 0xc04010, 0xffa030, 0xfff0a0][i % 4]);
    m.r.draw(m.grid);
    matches(m, "grid " + k);
    all += bytes(m.made);
  }
  assert.ok(all < 6 * MB, (all / MB).toFixed(1) + " MB for eleven (it was 171)");
});

test("fried-grid memory: the sheet grows as glyphs come, and every one stays the glyph it was", () => {
  const m = make(20, 10, 24, 48);
  let sizes = new Set(), colour = 0;
  for (let frame = 0; frame < 60; frame++) {
    // (a few new colours a frame, among cells that keep theirs and come back to old ones)
    for (let k = 0; k < 12; k++) m.grid.set((frame * 7 + k * 3) % 20, (frame + k) % 10, "abcdefgh"[(frame + k) % 8], k % 3 ? 0x203040 + colour++ : 0xffffff);
    m.r.draw(m.grid);
    matches(m, "frame " + frame);
    sizes.add(bytes(m.made));
    assert.equal(m.made.filter((c) => c.width > 0).length, 1, "one sheet at a time: the shorter one was let go");
  }
  assert.ok(sizes.size > 2 && sizes.size < 8, "it grew in a few steps, not at every glyph: " + [...sizes]);
});

test("fried-grid memory: a grid that never repeats a colour fills no more than its share, and is drawn right all the same", () => {
  for (const [cols, rows, cw, ch] of [[20, 10, 24, 48], [60, 20, 8, 16], [90, 70, 13, 27], [3, 2, 300, 600], [2, 2, 2100, 40], [1, 1, 5, 9]]) {
    const m = make(cols, rows, cw, ch);
    let colour = 0;
    const old = Math.max(8, Math.floor(2048 / cw)) * Math.max(8, Math.floor(2048 / ch)), most = Math.min(old, Math.max(4 * cols * rows, MB / (cw * ch)));
    const frames = Math.min(40, Math.ceil(old * 1.5 / (cols * rows)));
    for (let frame = 0; frame < frames; frame++) {
      for (let i = 0; i < m.grid.n; i++) m.grid.set(i % cols, Math.floor(i / cols), "x", ++colour);
      m.r.draw(m.grid);
    }
    matches(m, `${cols} x ${rows}`);
    assert.ok(m.r.stats.atlas <= Math.max(1, most), `${m.r.stats.atlas} glyphs kept, ${most} at most`);
    const row = Math.ceil(2048 / cw) * cw * ch * 4, peak = Math.max(...m.made.map((c) => c.peak));
    assert.ok(peak <= most * cw * ch * 4 + row, `${cols} x ${rows} of ${cw} x ${ch}: ${(peak / MB).toFixed(1)} MB`);
    assert.ok(m.made.every((c) => c.width <= Math.max(2048, cw)), "no wider than it was");
  }
});

test("fried-grid memory: a sheet, a mask and a kept picture give their memory back when they are done with", () => {
  for (const pixels of [false, true]) {
    const made = [], screen = canvas(), hear = [];
    cell = { w: 10, h: 20 };
    const make2 = () => { const c = canvas(made), x = c.getContext(); x.getImageData = (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }); return c; };
    const x = screen.getContext();
    x.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }); x.putImageData = () => {};
    const r = createGridRenderer({ canvas: screen, makeCanvas: make2, pixels, fonts: { addEventListener: (_, f) => hear.push(f), removeEventListener() {} } });
    const g = createGrid(12, 5).clear(" ", 0, 0), held = () => made.filter((c) => c.width > 0 || c.height > 0).length;
    g.put(0, 0, "hello", 0xffffff);
    r.resize(12, 5, 120, 100, 1); r.draw(g);
    assert.equal(held(), 1);
    cell = { w: 20, h: 40 };
    r.resize(12, 5, 240, 200, 1); r.draw(g);
    assert.equal(held(), 1, "a new size: the old sheet and the picture kept for the change are gone");
    r.setFont("Other"); r.draw(g);
    hear.forEach((f) => f({}));
    r.invalidate({ atlas: true }); r.draw(g);
    assert.equal(held(), 1, "and so with a new font, one that arrives, and glyphs drawn afresh");
    r.destroy();
    assert.equal(held(), 0, (pixels ? "pixels" : "canvas calls") + ": nothing is held once it is destroyed");
    assert.equal(r.draw(g), 0, "and drawing to it does nothing");
    r.resize(12, 5, 240, 200, 1);
    assert.equal(r.draw(g), 60, "until it is given a size again");
    r.destroy();
  }
});

test("fried-grid memory: a cell that is no character stops that draw, and spoils no glyph after it", () => {
  const m = make(4, 1, 10, 20);
  m.grid.set(0, 0, "a", 1); m.grid.set(1, 0, 0x7fffffff, 2); m.grid.set(2, 0, "b", 3);
  assert.throws(() => m.r.draw(m.grid), RangeError);
  m.grid.set(1, 0, "c", 2);
  m.r.invalidate(); m.r.draw(m.grid);
  matches(m, "drawn again");
});
