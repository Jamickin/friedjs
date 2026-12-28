// fried-grid's sprites in a space of their own: spriteView, and
// renderer.sprites(list, view) (evolution/EVOLUTION.md entry 51).
import test from "node:test";
import assert from "node:assert/strict";
import { createGridRenderer, spriteView } from "../addons/fried-grid.js";

// A canvas whose overlay context writes down every glyph drawn, with its font.
function recordingCanvas() {
  const texts = [];
  const ctx = new Proxy({ texts }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "fillText") return (ch, x, y) => texts.push({ ch, x, y, font: t.font, alpha: t.globalAlpha });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return { width: 0, height: 0, style: {}, texts, getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 200 }) };
}

test("spriteView: units in a window land on the cells under them", () => {
  // A desk 40 x 20 base cells; a phone sees 10 x 5 of it from (20, 8), on a grid of 80 x 40.
  const v = spriteView({ x: 20, y: 8, w: 10, h: 5 }, 80, 40);
  assert.equal(v.kx, 8); assert.equal(v.ky, 8);
  assert.deepEqual(v.place({ x: 20, y: 8 }), { x: 3.5, y: 3.5, scale: 8 }, "the window's first unit: its middle is half a unit in, 4 cells");
  assert.deepEqual(v.place({ x: 29, y: 12, scale: 0.5 }), { x: 75.5, y: 35.5, scale: 4 });
  // back undoes place, from the point in the middle of the cell.
  for (const s of [{ x: 20, y: 8 }, { x: 24.25, y: 9.5 }, { x: 31, y: 7 }]) {
    const p = v.place(s), b = v.back(p.x + 0.5, p.y + 0.5);
    assert.ok(Math.abs(b.x - s.x) < 1e-9 && Math.abs(b.y - s.y) < 1e-9, JSON.stringify(b));
  }
  // The whole desk on a grid of its own size: nothing moves, nothing grows.
  const same = spriteView({ x: 0, y: 0, w: 40, h: 20 }, 40, 20);
  assert.deepEqual(same.place({ x: 7.25, y: 3, scale: 1.5 }), { x: 7.25, y: 3, scale: 1.5 });
  // Reusing one object for every sprite.
  const out = { x: 0, y: 0, scale: 1 };
  assert.equal(v.place({ x: 21, y: 8 }, out), out);
  assert.equal(out.x, 11.5);
});

test("spriteView: how much a glyph grows, held between min and max", () => {
  assert.equal(spriteView({ w: 10, h: 10, grow: 0 }, 80, 80).size, 1, "grow 0: one cell big however close");
  assert.equal(spriteView({ w: 10, h: 10 }, 40, 40).size, 4, "grow 1: as much as the view");
  assert.ok(Math.abs(spriteView({ w: 10, h: 10, grow: 0.5 }, 40, 40).size - 2) < 1e-12);
  // Spellcraft's own rule (main.js): Math.min(2.2, Math.max(1, Math.pow(G.cols / VIEW.w, 0.7))).
  const k = 140 / 46;
  assert.equal(spriteView({ w: 46, h: 20, grow: 0.7, min: 1, max: 2.2 }, 140, 61).size, Math.min(2.2, Math.max(1, Math.pow(k, 0.7))));
  assert.equal(spriteView({ w: 10, h: 10, grow: 0.7, min: 1, max: 2.2 }, 200, 200).size, 2.2);
  assert.equal(spriteView({ w: 100, h: 100, min: 1 }, 20, 20).size, 1, "zoomed out: never smaller than min");
  assert.equal(spriteView({ w: 100, h: 100 }, 20, 20).size, 0.2, "and smaller than a cell when nothing holds it");
  assert.throws(() => spriteView({ w: 0, h: 5 }, 10, 10), /w and h/);
  assert.throws(() => spriteView({ h: 5 }, 10, 10), /w and h/);
});

test("spriteView: snap puts sprites on steps and sizes on quarter steps", () => {
  const v = spriteView({ w: 10, h: 10, snap: 1 }, 37, 37);           // 3.7 cells a unit
  assert.equal(v.size, 3.75);
  for (let x = 0; x < 3; x += 0.1) {
    const p = v.place({ x, y: x });
    assert.equal(p.x, Math.round(p.x), "in the middle of a cell: " + p.x);
  }
  const same = spriteView({ w: 10, h: 10, snap: 1 }, 10, 10).place({ x: 5, y: 3 });
  assert.deepEqual([same.x, same.y], [5, 3], "a view that changes nothing leaves whole cells where they are");
  const half = spriteView({ w: 10, h: 10, snap: 2 }, 37, 37).place({ x: 1.3, y: 0 });
  assert.equal(half.x * 2, Math.round(half.x * 2));
  assert.equal(spriteView({ w: 100, h: 100, snap: 1 }, 10, 10).size, 0.25, "never snapped to nothing");
  assert.equal(spriteView({ w: 10, h: 10, grow: 0.7, min: 1, max: 2.2, snap: 1 }, 200, 200).size, 2, "a quarter step that would pass max stays under it");
  assert.equal(spriteView({ w: 10, h: 10, min: 1.1, snap: 1 }, 1, 1).size, 1.25, "nor falls short of min");
});

test("fried-grid: sprites through a view are drawn where their cells are, grown, and culled off the grid", () => {
  const canvas = recordingCanvas(), overlay = recordingCanvas();
  const r = createGridRenderer({ canvas, overlay, makeCanvas: recordingCanvas, fonts: null });
  r.resize(40, 20, 400, 200, 1);                                    // 10 x 10 pixel cells
  const font = (t) => +/(\d+)px/.exec(t.font)[1];
  // No view: as before, in cells.
  assert.equal(r.sprites([{ x: 1.5, y: 2, ch: "*", color: 0xffffff }]), 1);
  const plain = overlay.texts.pop();
  assert.equal(plain.x, 20); assert.ok(Math.abs(plain.y - 25.4) < 1e-9);
  const base = font(plain);
  // A view of 20 x 10 units on 40 x 20 cells: two cells a unit.
  const view = { x: 0, y: 0, w: 20, h: 10, grow: 1 };
  const n = r.sprites([
    { x: 0, y: 0, ch: "a", color: 0xffffff },
    { x: 9.5, y: 4.5, ch: "b", color: 0xff0000, scale: 0.5 },
    { x: 60, y: 4, ch: "c", color: 0xffffff },                       // far off to the right
    { x: -3, y: 4, ch: "d", color: 0xffffff },                       // just off to the left
    { x: 5, y: 5, ch: "e", color: 0xffffff, alpha: 0 },              // invisible
  ], view);
  assert.equal(n, 2, "a and b; c and d lie off the grid, e is not to be seen");
  const [a, b] = overlay.texts.splice(-2);
  assert.equal(a.ch, "a"); assert.equal(a.x, 10, "unit 0's middle is half a unit in: one cell, 10 px");
  assert.equal(font(a), Math.round(base * 2), "grown with the view");
  assert.equal(b.x, 200); assert.equal(font(b), Math.round(base * 1), "scale 0.5 times a zoom of 2");
  // A glyph whose middle is just off the edge but which reaches in is still drawn.
  assert.equal(r.sprites([{ x: -0.9, y: 4, ch: "f", color: 0xffffff, scale: 2 }], view), 1);
  // A sprite shrunk to nothing is gone, not back at full size.
  assert.equal(r.sprites([{ x: 1, y: 1, ch: "g", color: 0xffffff, scale: 0 }], view), 0);
  assert.equal(r.sprites([{ x: 1, y: 1, ch: "g", color: 0xffffff, scale: 0 }]), 0);
  // Without an overlay there is nowhere to draw.
  const lone = createGridRenderer({ canvas: recordingCanvas(), makeCanvas: recordingCanvas, fonts: null });
  lone.resize(4, 4, 40, 40, 1);
  assert.equal(lone.sprites([{ x: 0, y: 0, ch: "x", color: 0 }], view), 0);
});

test("sprites: an edge is drawn under the ink, and a word's edges all under its letters", () => {
  const drawn = [], ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "fillText" ? (ch) => drawn.push(`${ch} ${t.fillStyle}`) : k === "strokeText" ? (ch) => drawn.push(`(${ch}) ${t.strokeStyle} ${t.lineWidth} ${t.lineJoin}`) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const over = { width: 0, height: 0, style: {}, getContext: () => ctx }, r = createGridRenderer({ canvas: recordingCanvas(), overlay: over, makeCanvas: recordingCanvas, fonts: null }); r.resize(40, 20, 400, 400, 1);
  const n = r.sprites([{ x: 1, y: 1, ch: "a", color: 0xff0000, scale: 4, edge: 0xffffff }, { x: 5, y: 1, ch: "b", color: 0xff0000, scale: 4, edge: 0xffffff }, { x: 9, y: 1, ch: "c", color: 0x00ff00 }, { x: 10, y: 1, ch: "d", color: 0x0000ff, edge: 0x000000, thick: 0.5 }, { x: 10, y: 1, ch: "e", color: 0x0000ff, edge: 0x000000, alpha: 0 }]);
  assert.deepEqual(drawn, ["(a) #ffffff 12 round", "(b) #ffffff 12 round", "a #ff0000", "b #ff0000", "c #00ff00", "(d) #000000 10 round", "d #0000ff"]);
  assert.equal(n, 4, "an edge is no sprite of its own");
});
