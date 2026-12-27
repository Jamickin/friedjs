import test from "node:test";
import assert from "node:assert/strict";
import { createRelief, paintRelief, scroll, curve, RELIEF_GLYPHS } from "../addons/fried-ornate.js";
import { createGrid, createGridRenderer, TRANSPARENT } from "../addons/fried-grid.js";

const at = (r, x, y) => r.z[y * r.width + x];
const cell = [1, 1];

test("fried-ornate: a bar stands highest along its middle, tapers, and leaves the rest at nothing", () => {
  const r = createRelief(60, 20).stroke([[5, 10], [55, 10]], { r: 4, to: 1 });
  assert.ok(at(r, 8, 10) > at(r, 8, 7) && at(r, 8, 7) > 0);
  assert.ok(at(r, 8, 10) > at(r, 50, 10), "thinner at its end");
  assert.equal(at(r, 50, 7), 0); assert.equal(at(r, 30, 1), 0);
});

test("fried-ornate: the higher of two shapes stands, and a cut digs into it, never below nothing", () => {
  const r = createRelief(30, 30).dome(15, 15, 10), top = at(r, 15, 15);
  r.dome(15, 15, 4);
  assert.equal(at(r, 15, 15), top);
  r.dome(15, 15, 4, { cut: true });
  assert.ok(at(r, 15, 15) < top && at(r, 15, 15) > 0);
  r.dome(15, 15, 14, { cut: true, high: 9 });
  assert.ok(r.z.every((v) => v >= 0));
});

test("fried-ornate: the side towards the light is brighter than the side away from it", () => {
  const c = createRelief(40, 40).dome(20, 20, 16).shade({ cell, inks: 8 }), ink = (x, y) => c.inks[y * c.cols + x];
  assert.ok(ink(11, 11) > ink(28, 28));
  const other = createRelief(40, 40).dome(20, 20, 16).shade({ cell, inks: 8, light: [0.55, 0.7, 0.6] });
  assert.ok(other.inks[28 * 40 + 28] > other.inks[11 * 40 + 11]);
  assert.equal(ink(0, 0), -1, "nothing there");
  for (const g of c.glyphs) assert.ok(RELIEF_GLYPHS.includes(g));
});

test("fried-ornate: mirrored, the right half is the left's, at an even width and an odd one, and its foot the top's", () => {
  for (const w of [40, 41]) {
    const r = createRelief(w, 12).stroke(curve([0, 2], [10, 12], [20, 6]), { r: 2 }).mirror();
    for (let y = 0; y < 12; y++) for (let x = 0; x < w; x++) assert.equal(at(r, x, y), at(r, w - 1 - x, y));
  }
  for (const h of [12, 13]) {
    const r = createRelief(20, h).stroke([[0, 2], [20, 5]], { r: 2 }).mirror(true);
    for (let y = 0; y < h; y++) for (let x = 0; x < 20; x++) assert.equal(at(r, x, y), at(r, x, h - 1 - y));
  }
});

test("fried-ornate: a hollow plate has an edge that stands and a floor with no glyph on it", () => {
  const c = createRelief(60, 24).plate(0, 0, 60, 24, { bevel: 4 }).hollow(6, 6, 48, 12).shade({ cell, inks: 4 }), mid = 12 * 60 + 30;
  assert.equal(c.glyphs[mid], " "); assert.equal(c.inks[mid], 0, "its paper still covers what is behind it");
  assert.notEqual(c.glyphs[2 * 60 + 30], " ");
  const g = createGrid(60, 24); g.clear(" ", 0, TRANSPARENT);
  paintRelief(g, c, [1, 2, 3, 4], [11, 12, 13, 14]);
  assert.equal(g.bg[mid], 11);
  const holed = createRelief(60, 24).plate(0, 0, 60, 24).clearCircle(30, 12, 8).clearBox(0, 0, 10, 24).shade({ cell });
  const h = createGrid(60, 24); h.clear(" ", 0, TRANSPARENT); paintRelief(h, holed, [1, 2, 3, 4], 9);
  assert.equal(h.bg[mid], TRANSPARENT); assert.equal(h.bg[12 * 60 + 4], TRANSPARENT); assert.equal(h.bg[12 * 60 + 15], 9);
});

test("fried-ornate: a scroll curls in from its outer radius to its inner one, either way round", () => {
  for (const turns of [1.5, -1.5]) {
    const p = scroll(20, 20, 10, 2, turns), far = ([x, y]) => Math.hypot(x - 20, y - 20);
    assert.ok(Math.abs(far(p[0]) - 10) < 1e-9 && Math.abs(far(p[p.length - 1]) - 2) < 1e-9);
    for (let i = 1; i < p.length; i++) assert.ok(far(p[i]) < far(p[i - 1]));
    assert.equal(Math.sign(p[1][1] - 20), Math.sign(turns));
  }
});

test("fried-ornate: shapes off the sheet, and a sheet of no size, are no trouble", () => {
  createRelief(10, 10).stroke([[-50, -50], [90, 90]], { r: 3 }).dome(-20, 4, 6).ring(5, 5, 40, 2).gem(99, 99, 3, 3).shade();
  assert.equal(createRelief(0, 0).shade().glyphs.length, 1);
});

test("fried-grid: `fill` draws a glyph larger in the same cell", () => {
  const sizes = [];
  const ctx = () => new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 1 }) : k === "canvas" ? {} : () => {}), set: (_, k, v) => { if (k === "font") sizes.push(parseInt(v.split(" ")[1])); return true; } });
  const canvas = () => { const c = ctx(); return { width: 0, height: 0, style: {}, getContext: () => c }; };
  const draw = (fill) => { sizes.length = 0; const r = createGridRenderer({ canvas: canvas(), makeCanvas: canvas, fonts: null, ...(fill ? { fill } : {}) }); r.resize(2, 1, 20, 20); const g = createGrid(2, 1); g.clear("#", 0xffffff, 0); r.draw(g); return sizes[0]; };
  assert.equal(draw(), 17); assert.equal(draw(1.3), 22);
});

test("fried-ornate: asked for its cells it gives exactly those, and an open sheet has no lit edge at its end", () => {
  const r = createRelief(30, 30).stroke([[-4, 15], [34, 15]], { r: 6 });
  const c = r.shade({ cell: [1.7, 3.4], inks: 8, cols: 18, rows: 9 });
  assert.equal(c.cols, 18); assert.equal(c.rows, 9); assert.equal(c.inks.length, 162);
  const end = (open) => { const s = r.shade({ cell, inks: 8, open }); return [s.inks[12 * 30 + 29], s.inks[12 * 30 + 15]]; };
  assert.equal(...end(true));
  assert.notEqual(...end(false));
});
