import test from "node:test";
import assert from "node:assert/strict";
import { createCycle, cycleRamp } from "../addons/fried-cycle.js";
import { createGrid, countDirty } from "../addons/fried-grid.js";

const A = 0x110000, B = 0x220000, C = 0x330000, D = 0x440000, STILL = 0x777777;

test("fried-cycle: colours step through a range, whole steps only, and wrap", () => {
  const g = createGrid(4, 1);
  const cyc = createCycle(4, 1, { palette: [A, B, C, D], ranges: [{ from: 0, to: 3, rate: 4 }] });
  for (let x = 0; x < 4; x++) cyc.set(x, 0, x);
  const ink = () => Array.from(g.fg);
  assert.equal(cyc.apply(g, 0), 4, "first apply writes every set cell");
  assert.deepEqual(ink(), [A, B, C, D]);
  assert.equal(cyc.apply(g, 0.2), 0, "a fifth of a second at 4 steps a second: still the first step, nothing blended");
  assert.deepEqual(ink(), [A, B, C, D]);
  cyc.apply(g, 0.25);
  assert.deepEqual(ink(), [D, A, B, C], "forward: each entry takes the colour of the one before it, the last wraps to the first");
  cyc.apply(g, 0.5);
  assert.deepEqual(ink(), [C, D, A, B]);
  cyc.apply(g, 1);
  assert.deepEqual(ink(), [A, B, C, D], "a whole turn after len steps");
  assert.equal(cyc.step(0, 0.99), 3);
  assert.equal(cyc.shown(1, 0.25), 0);
});

test("fried-cycle: reverse runs the other way; entries outside every range stay put; ranges keep to themselves", () => {
  const g = createGrid(6, 1);
  const cyc = createCycle(6, 1, {
    palette: [A, B, C, D, STILL, 0x010203],
    ranges: [{ from: 0, to: 1, rate: 1 }, { from: 2, to: 3, rate: 2, reverse: true }],
  });
  [0, 1, 2, 3, 4].forEach((e, x) => cyc.set(x, 0, e));
  cyc.apply(g, 0.5);
  assert.deepEqual(Array.from(g.fg).slice(0, 5), [A, B, D, C, STILL], "range 0 not stepped yet at 1 a second; range 1 one step back");
  cyc.apply(g, 1);
  assert.deepEqual(Array.from(g.fg).slice(0, 5), [B, A, C, D, STILL]);
  assert.equal(g.fg[5], 0, "a cell never set is never written");
});

test("fried-cycle: glyphs cycle with their colours; a cell keeps its own glyph where its entry has none", () => {
  const g = createGrid(3, 1);
  g.put(0, 0, "xyz", 0);
  const cyc = createCycle(3, 1, { palette: [A, B, C], glyphs: ["~", "≈", null], ranges: [{ from: 0, to: 2, rate: 1 }] });
  cyc.set(0, 0, 0).set(1, 0, 1).set(2, 0, 2, "#");
  cyc.apply(g, 0);
  assert.equal(String.fromCodePoint(...g.ch), "~≈#");
  g.put(0, 0, "xyz", 0);                 // a game paints its scene each frame, then applies
  cyc.apply(g, 1);
  assert.equal(String.fromCodePoint(g.ch[0]), "x", "cell 0 now shows entry 2, which has no glyph, and it was given none: the grid's own glyph stays");
  assert.equal(String.fromCodePoint(g.ch[1]), "~");
  assert.equal(String.fromCodePoint(g.ch[2]), "≈");
  assert.deepEqual(Array.from(g.fg), [C, A, B]);
});

test("fried-cycle: only cells whose colour really changed count, so the renderer redraws only those", () => {
  const cols = 40, rows = 20, g = createGrid(cols, rows), prev = createGrid(cols, rows);
  const cyc = createCycle(cols, rows, { palette: [A, B, C, D, STILL], ranges: [{ from: 0, to: 3, rate: 8 }] });
  for (let y = 0; y < 10; y++) for (let x = 0; x < cols; x++) cyc.set(x, y, (x + y) % 4);
  for (let x = 0; x < cols; x++) cyc.set(x, 15, 4);
  cyc.apply(g, 0);
  prev.copyFrom(g);
  assert.equal(cyc.apply(g, 0.1), 0, "within one step nothing moves");
  assert.equal(countDirty(prev, g), 0);
  const changed = cyc.apply(g, 0.13);
  assert.equal(changed, 400, "one step: every cycling cell, never the still row");
  assert.equal(countDirty(prev, g), 400);
  assert.equal(cyc.size, 440);
});

test("fried-cycle: unset and clear stop cells cycling; writes off the grid are ignored", () => {
  const g = createGrid(3, 1);
  const cyc = createCycle(3, 1, { palette: [A, B], ranges: [{ from: 0, to: 1, rate: 1 }] });
  cyc.set(0, 0, 0).set(1, 0, 0).set(-1, 0, 0).set(9, 9, 1);
  assert.equal(cyc.size, 2);
  cyc.unset(1, 0);
  assert.equal(cyc.get(1, 0), -1);
  cyc.apply(g, 1);
  assert.deepEqual(Array.from(g.fg), [B, 0, 0]);
  cyc.clear();
  assert.equal(cyc.size, 0);
  assert.equal(cyc.apply(g, 2), 0);
  // Many unset cells are dropped from the list on the next apply, and the rest still cycle.
  const big = createCycle(100, 1, { palette: [A, B], ranges: [{ from: 0, to: 1, rate: 1 }] }), bg = createGrid(100, 1);
  for (let x = 0; x < 100; x++) big.set(x, 0, 0);
  for (let x = 0; x < 90; x++) big.unset(x, 0);
  assert.equal(big.size, 10);
  assert.equal(big.apply(bg, 1), 10);
});

test("fried-cycle: a new palette (another look) takes effect on the next apply, with the glyphs kept", () => {
  const g = createGrid(2, 1);
  const cyc = createCycle(2, 1, { palette: [A, B], glyphs: ["-", "="], ranges: [{ from: 0, to: 1, rate: 1 }] });
  cyc.set(0, 0, 0).set(1, 0, 1);
  cyc.apply(g, 0);
  cyc.setPalette([C, D]);
  assert.equal(cyc.apply(g, 0), 2);
  assert.deepEqual(Array.from(g.fg), [C, D]);
  assert.equal(String.fromCodePoint(...g.ch), "-=");
});

test("fried-cycle: mistakes are named", () => {
  assert.throws(() => createCycle(2, 2, { palette: [A, B], ranges: [{ from: 0, to: 2, rate: 1 }] }), /within the palette/);
  assert.throws(() => createCycle(2, 2, { palette: [A, B, C], ranges: [{ from: 0, to: 1, rate: 1 }, { from: 1, to: 2, rate: 1 }] }), /may not overlap/);
  assert.throws(() => createCycle(2, 2, { palette: [A, B], glyphs: ["-"] }), /one per colour/);
  assert.throws(() => createCycle(2, 2, { palette: [A], ranges: [{ from: 0, to: 0, rate: -1 }] }), /rate/);
  assert.throws(() => createCycle(2, 2, { palette: [A] }).set(0, 0, 3), /not in the palette/);
  assert.throws(() => createCycle(2, 2, { palette: [A] }).apply(createGrid(3, 3), 0), /2 x 2/);
  assert.throws(() => createCycle(1, 1, { palette: new Array(257).fill(A) }), /256/);
});

test("fried-cycle: cycleRamp steps evenly through its stops, and back", () => {
  assert.deepEqual(cycleRamp([0x000000, 0xff0000], 3), [0x000000, 0x7f0000, 0xff0000]);
  assert.deepEqual(cycleRamp([0x000000, 0x00ff00, 0x0000ff], 3), [0x000000, 0x00ff00, 0x0000ff]);
  assert.deepEqual(cycleRamp([0x000000, 0xff0000], 3, { back: true }), [0x000000, 0x7f0000, 0xff0000, 0x7f0000], "back: down again without repeating either end");
  assert.deepEqual(cycleRamp([0x123456], 2), [0x123456, 0x123456]);
  assert.deepEqual(cycleRamp([], 3), []);
});

test("fried-cycle: the colour-cycling example paints, moves only what cycles, and fits a phone", async () => {
  const { paintScene, fit, COLS, ROWS } = await import("../examples/colour-cycling/scene.js");
  const { createLook } = await import("../addons/fried-look.js");
  for (const id of ["scratch", "colour"]) {
    const g = createGrid(COLS, ROWS), cyc = paintScene(g, createLook(id));
    cyc.apply(g, 0);
    const still = createGrid(COLS, ROWS).copyFrom(g);
    let moved = 0;
    for (let f = 1; f <= 60; f++) moved = Math.max(moved, cyc.apply(g, f / 60));
    assert.ok(cyc.size > 300 && moved > 0, `${id}: the water, fire and stars cycle`);
    assert.ok(countDirty(still, g) <= cyc.size, `${id}: nothing but the cycling cells ever changes`);
  }
  for (const [w, h] of [[360, 640], [390, 844], [1280, 800]]) {
    const box = fit(w, h, 30);
    assert.ok(box.width <= w - 24 && box.height + 30 <= h - 24, `fits ${w} x ${h}`);
    assert.equal(box.height, box.width / COLS * 2 * ROWS, "cells twice as tall as wide");
  }
});
