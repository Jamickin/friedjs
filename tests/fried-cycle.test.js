import test from "node:test";
import assert from "node:assert/strict";
import { createCycle, cycleRamp, readIndexedPng, ditherToPalette } from "../addons/fried-cycle.js";
import { deflateSync } from "node:zlib";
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

test("fried-cycle: a see-through entry leaves the cell as the grid has it, so the scene under it shows", () => {
  const g = createGrid(3, 1);
  // Rain down a column: one bright drop and two see-through steps.
  const cyc = createCycle(3, 1, { palette: [A, null, null, STILL], glyphs: ["|", null, null, null], ranges: [{ from: 0, to: 2, rate: 1 }] });
  cyc.set(0, 0, 0).set(1, 0, 1).set(2, 0, 3);
  assert.deepEqual(cyc.palette, [A, null, null, STILL], "the palette reads back with its see-through entries");
  g.put(0, 0, "ab", D);
  assert.equal(cyc.apply(g, 0), 2, "the drop and the still cell are written; the see-through cell is not");
  assert.deepEqual(Array.from(g.fg), [A, D, STILL]);
  assert.equal(String.fromCodePoint(g.ch[0], g.ch[1]), "|b", "the see-through cell keeps the scene's glyph as well as its colour");
  g.put(0, 0, "ab", D);                  // the scene repainted, as a game does each frame
  cyc.apply(g, 1);
  assert.deepEqual(Array.from(g.fg).slice(0, 2), [D, A], "a step on, the drop has moved to the next cell and the first shows the scene again");
  assert.equal(String.fromCodePoint(g.ch[0], g.ch[1]), "a|");
  assert.throws(() => createCycle(1, 1, { palette: [A, "red"] }), /0xRRGGBB colour, or null/);
});

// A palette PNG, written here so the test needs no file: each row with a
// different filter, so reading undoes all five.
function crc32(bytes) {
  let c = ~0;
  for (const v of bytes) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function chunk(kind, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = kind.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function makePng({ width, height, depth = 8, type = 3, interlace = 0, palette = [], alpha = null, indices }) {
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height); ihdr[8] = depth; ihdr[9] = type; ihdr[12] = interlace;
  const stride = Math.ceil((width * depth) / 8), rows = new Uint8Array(stride * height), per = 8 / depth;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows[y * stride + Math.floor(x / per)] |= indices[y * width + x] << ((per - 1 - (x % per)) * depth);
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const f = y % 5, o = y * (stride + 1);
    raw[o] = f;
    for (let x = 0; x < stride; x++) {
      const v = rows[y * stride + x], a = x ? rows[y * stride + x - 1] : 0, u = y ? rows[(y - 1) * stride + x] : 0, c = x && y ? rows[(y - 1) * stride + x - 1] : 0;
      const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c);
      const pred = [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f];
      raw[o + 1 + x] = (v - pred) & 255;
    }
  }
  const plte = new Uint8Array(palette.flatMap((c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255]));
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr)];
  if (palette.length) parts.push(chunk("PLTE", plte));
  if (alpha) parts.push(chunk("tRNS", new Uint8Array(alpha)));
  const z = deflateSync(raw);
  parts.push(chunk("IDAT", z.subarray(0, 5)), chunk("IDAT", z.subarray(5)), chunk("IEND", new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  parts.reduce((o, p) => (out.set(p, o), o + p.length), 0);
  return out;
}

test("fried-cycle: readIndexedPng reads a palette PNG's colours, its see-through entries and every pixel's entry", async () => {
  const palette = [0x102030, 0xff8800, 0x00ff00, 0xffffff];
  for (const depth of [2, 4, 8]) {
    const width = 7, height = 6, indices = Array.from({ length: width * height }, (_, i) => (i * 7 + (i >> 3)) % 4);
    const pic = await readIndexedPng(makePng({ width, height, depth, palette, alpha: [255, 0, 255], indices }));
    assert.equal(pic.width, 7); assert.equal(pic.height, 6);
    assert.deepEqual(pic.palette, [0x102030, null, 0x00ff00, 0xffffff], `${depth} bits: entry 1 is see-through (alpha 0), entry 3 is past tRNS so solid`);
    assert.deepEqual(Array.from(pic.indices), indices, `${depth} bits: every pixel, through all five row filters`);
  }
  const one = await readIndexedPng(makePng({ width: 9, height: 2, depth: 1, palette: [0, 0xffffff], indices: [1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0] }));
  assert.deepEqual(Array.from(one.indices), [1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], "1 bit, a row not a whole number of bytes");
  const pic = await readIndexedPng(makePng({ width: 2, height: 1, palette, indices: [3, 0] }).buffer);
  assert.deepEqual(Array.from(pic.indices), [3, 0], "an ArrayBuffer works too");
  // Straight into a cycle.
  const cyc = createCycle(4, 2, { palette: one.palette }).paint(one, { x: -2, ch: "█" });
  assert.equal(cyc.get(0, 0), 1, "pixel (2, 0) lands in cell (0, 0)");
  assert.equal(cyc.size, 8, "pixels 2..5 of each row land on the 4 x 2 grid; the rest, off it, are left out");
});

test("fried-cycle: readIndexedPng names what it can't read", async () => {
  await assert.rejects(readIndexedPng(new Uint8Array([1, 2, 3])), /not a PNG/);
  await assert.rejects(readIndexedPng(makePng({ width: 1, height: 1, type: 2, indices: [0] })), /truecolour.*ditherToPalette/);
  await assert.rejects(readIndexedPng(makePng({ width: 1, height: 1, palette: [0], interlace: 1, indices: [0] })), /interlaced/);
  await assert.rejects(readIndexedPng(makePng({ width: 1, height: 1, indices: [0] })), /no palette/);
  await assert.rejects(readIndexedPng(makePng({ width: 2, height: 1, palette: [0], indices: [0, 3] })), /past the palette/);
});

test("fried-cycle: ditherToPalette picks the nearest entry, or stipples two in a fixed pattern", () => {
  const BLACK = 0x000000, WHITE = 0xffffff, GREY = 0x808080;
  const flat = { width: 3, height: 1, pixels: Int32Array.from([0x101010, 0xf0f0f0, -1]) };
  assert.deepEqual(Array.from(ditherToPalette(flat, [BLACK, WHITE], { dither: "none" }).indices), [0, 1, -1], "nearest, and nothing stays nothing");
  // A mid grey between black and white, dithered as wide as the gap: half and half, the same 4 x 4 pattern every tile.
  const w = 8, h = 8, mid = { width: w, height: h, pixels: new Int32Array(w * h).fill(GREY) };
  const d = ditherToPalette(mid, [BLACK, WHITE], { spread: 255 }).indices;
  const whites = d.reduce((s, v) => s + v, 0);
  assert.ok(whites >= 28 && whites <= 36, `about half white (${whites} of 64)`);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(d[y * w + x], d[(y % 4) * w + (x % 4)], "the pattern repeats every 4 pixels");
  assert.ok(Array.from(ditherToPalette(mid, [BLACK, WHITE], { spread: 0 }).indices).every((v) => v === 1), "no spread, no stipple: the grey rounds to white everywhere");
  // RGBA bytes (a canvas's ImageData): alpha below 128 is nothing.
  const img = { width: 2, height: 1, data: Uint8ClampedArray.from([250, 250, 250, 255, 0, 0, 0, 40]) };
  assert.deepEqual(Array.from(ditherToPalette(img, [BLACK, WHITE], { dither: "none" }).indices), [1, -1]);
  // `use` limits the choice; see-through entries are never picked.
  assert.deepEqual(Array.from(ditherToPalette(flat, [null, BLACK, WHITE, GREY], { dither: "none", use: [0, 1, 3] }).indices), [1, 3, -1]);
  assert.throws(() => ditherToPalette(flat, [null]), /at least one colour/);
  assert.throws(() => ditherToPalette(flat, [BLACK], { dither: "floyd" }), /bayer4/);
});

test("fried-cycle: paint marks a cell for each pixel of a picture and skips the empty ones", () => {
  const g = createGrid(3, 2);
  const cyc = createCycle(3, 2, { palette: [A, B], ranges: [{ from: 0, to: 1, rate: 1 }] });
  cyc.paint({ width: 2, height: 2, indices: Int16Array.from([0, -1, 1, 0]) }, { x: 1, ch: "█" });
  assert.equal(cyc.size, 3);
  assert.equal(cyc.get(2, 0), -1, "an index of -1 marks nothing");
  cyc.apply(g, 0);
  assert.equal(String.fromCodePoint(g.ch[1]), "█");
  assert.deepEqual([g.fg[1], g.fg[4], g.fg[5]], [A, B, A]);
  assert.throws(() => cyc.paint({ width: 2, height: 2 }), /width, height, indices/);
});

test("fried-cycle: the palette-picture example builds in both modes, moves only colours, and fits a phone", async () => {
  const { buildScene, fit, W, H } = await import("../examples/palette-picture/scene.js");
  for (const mode of ["blocks", "chars"]) {
    const { still, scene, rain } = buildScene(mode), g = createGrid(W, H), before = createGrid(W, H);
    assert.ok(scene.size > 800 && rain.size > 1000, `${mode}: the sea, lamp, beam and rain cycle`);
    g.copyFrom(still); scene.apply(g, 0); rain.apply(g, 0); before.copyFrom(g);
    g.copyFrom(still); scene.apply(g, 0.5); rain.apply(g, 0.5);
    const moved = countDirty(before, g);
    assert.ok(moved > 100 && moved < W * H / 2, `${mode}: half a second on, some cells changed (${moved}), not the whole picture`);
    for (let i = 0; i < W * H; i++) if (scene.get(i % W, Math.floor(i / W)) < 0 && rain.get(i % W, Math.floor(i / W)) < 0) assert.equal(g.fg[i], still.fg[i], "a cell neither cycle marks is the still picture");
  }
  for (const [w, h] of [[280, 600], [360, 640], [390, 844]]) {
    const box = fit(W, H, w, h, 140);
    assert.ok(box.width <= w - 24 && box.height <= h - 24 - 140 && box.cell >= 4, `fits ${w} x ${h} with cells of ${box.cell.toFixed(1)} px`);
  }
});

test("fried-cycle: apply with no time is the first step, not every cell in the first colour", () => {
  const g = createGrid(4, 1), cyc = createCycle(4, 1, { palette: [A, B, C, D], ranges: [{ from: 0, to: 3, rate: 4 }] });
  for (let x = 0; x < 4; x++) cyc.set(x, 0, x);
  cyc.apply(g, undefined); assert.deepEqual([...g.fg], [A, B, C, D]);
  cyc.apply(g, NaN); assert.deepEqual([...g.fg], [A, B, C, D]);
});

test("fried-cycle: ditherToPalette given an image rather than its pixels says what to do", () => {
  assert.throws(() => ditherToPalette({ width: 2, height: 2 }, [A]), /getImageData/);
});
