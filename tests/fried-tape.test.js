import test from "node:test";
import assert from "node:assert/strict";
import { createGrid } from "../addons/fried-grid.js";
import { createTapeWriter, readTape, gzip, gunzip } from "../addons/fried-tape.js";

// A small moving picture: a band of glyphs drifting right, a colour that changes slowly, a cut half way.
function paint(g, f) {
  g.clear(" ", 0, 0x070605);
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const cut = f >= 20, v = cut ? (x * 7 + y * 3) % 5 : (x + f) % 8;
    if (v < 3) g.set(x, y, "·-=~"[v + (cut ? 1 : 0)], ((x * 9 + f * (cut ? 0 : 3)) & 255) << 16 | (y * 20) << 8 | 0x40);
  }
}
const same = (a, b, w, h, ax = 0, ay = 0, bx = 0, by = 0, mask = 0xffffff) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (ay + y) * a.cols + ax + x, j = (by + y) * b.cols + bx + x;
    if (a.ch[i] !== b.ch[j] || (a.fg[i] & mask) !== (b.fg[j] & mask)) return `(${x},${y}): ${String.fromCodePoint(a.ch[i])}/${a.fg[i].toString(16)} against ${String.fromCodePoint(b.ch[j])}/${b.fg[j].toString(16)}`;
  }
  return null;
};

test("fried-tape: every frame played back is the frame recorded (inks to 8 bits: exactly)", () => {
  const g = createGrid(30, 8), w = createTapeWriter({ cols: 30, rows: 8, fps: 12, bits: 8, keyEvery: 6 });
  for (let f = 0; f < 40; f++) { paint(g, f); w.add(g); }
  assert.equal(w.frames, 40);
  const tape = readTape(w.finish());
  assert.deepEqual([tape.cols, tape.rows, tape.fps, tape.frames], [30, 8, 12, 40]);
  assert.ok(Math.abs(tape.seconds - 40 / 12) < 1e-9);
  const out = createGrid(30, 8), want = createGrid(30, 8);
  for (let f = 0; f < 40; f++) { paint(want, f); tape.draw(f, out); assert.equal(same(out, want, 30, 8), null, "frame " + f); }
});

test("fried-tape: going back, jumping ahead and playing on all give the same frame", () => {
  const g = createGrid(24, 6), w = createTapeWriter({ cols: 24, rows: 6, bits: 8, keyEvery: 10 });
  for (let f = 0; f < 40; f++) { paint(g, f); w.add(g); }
  const tape = readTape(w.finish()), out = createGrid(24, 6), want = createGrid(24, 6);
  for (const f of [39, 3, 17, 18, 5, 30, 29, 0, 25, 25]) { paint(want, f); tape.draw(f, out); assert.equal(same(out, want, 24, 6), null, "frame " + f); }
  assert.equal(tape.frameAt(0), 0); assert.equal(tape.frameAt(1), 30); assert.equal(tape.frameAt(99), 39, "past the end: the last frame"); assert.equal(tape.frameAt(-1), 0);
});

test("fried-tape: inks are kept to `bits` a channel; an unchanged frame costs a few bytes; a cut is stored whole", () => {
  const g = createGrid(40, 10), w5 = createTapeWriter({ cols: 40, rows: 10 });
  paint(g, 0); w5.add(g);
  const t = readTape(w5.finish()), out = createGrid(40, 10);
  t.draw(0, out);
  assert.equal(same(out, g, 40, 10, 0, 0, 0, 0, 0xf8f8f8), null, "the same to five bits");
  for (let i = 0; i < out.fg.length; i++) assert.equal(out.fg[i] & 0x070707, 0, "and nothing below them");
  // Ten still frames after the first: each a handful of bytes.
  const still = createTapeWriter({ cols: 40, rows: 10, keyEvery: 1000 }), one = createTapeWriter({ cols: 40, rows: 10 });
  paint(g, 0); one.add(g); for (let f = 0; f <= 10; f++) still.add(g);
  assert.ok(still.finish().length - one.finish().length < 40, "ten unchanged frames: a few bytes in all");
  // A tape across a cut is smaller than storing every frame whole would be, and plays back right after the cut.
  const across = createTapeWriter({ cols: 40, rows: 10, bits: 8, keyEvery: 1000 }), allWhole = createTapeWriter({ cols: 40, rows: 10, bits: 8, keyEvery: 1 });
  for (let f = 0; f < 30; f++) { paint(g, f); across.add(g); allWhole.add(g); }
  assert.ok(across.finish().length < allWhole.finish().length);
  const tp = readTape(across.finish()), want = createGrid(40, 10);
  paint(want, 20); tp.draw(20, out); assert.equal(same(out, want, 40, 10), null, "the frame after the cut");
});

test("fried-tape: a region of a bigger grid is recorded, and played into a region of another, with its paper", () => {
  const big = createGrid(50, 20).clear("#", 0xff0000, 0), w = createTapeWriter({ cols: 10, rows: 4, bits: 8 });
  for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) big.set(5 + x, 3 + y, String.fromCharCode(97 + x), 0x123456);
  w.add(big, 5, 3);
  const out = createGrid(30, 10).clear(".", 0, 0);
  readTape(w.finish()).draw(0, out, 12, 2, 0x222222);
  assert.equal(same(out, big, 10, 4, 12, 2, 5, 3), null, "the region, where it was put");
  assert.equal(out.bg[2 * 30 + 12], 0x222222, "on the paper given");
  assert.equal(String.fromCodePoint(out.ch[0]), ".", "the rest of the grid untouched");
  // Cells past the grid's edge are blank on the tape, and cells past the target's edge are skipped.
  const edge = createTapeWriter({ cols: 4, rows: 2, bits: 8 }); edge.add(big, 48, 19);
  const t2 = readTape(edge.finish()), small = createGrid(3, 3).clear(".", 0, 0);
  t2.draw(0, small, 1, 2);
  assert.equal(String.fromCodePoint(small.ch[2 * 3 + 1]), "#"); assert.equal(String.fromCodePoint(small.ch[2 * 3 + 2]), "#");
});

test("fried-tape: gzip and back; a tape that is not one, or is cut short, is refused", async () => {
  const g = createGrid(20, 5), w = createTapeWriter({ cols: 20, rows: 5 });
  for (let f = 0; f < 12; f++) { paint(g, f); w.add(g); }
  const raw = w.finish(), z = await gzip(raw);
  assert.ok(z.length < raw.length, `gzipped ${z.length} < ${raw.length}`);
  assert.deepEqual(await gunzip(z), raw);
  assert.throws(() => readTape(new Uint8Array([1, 2, 3, 4, 5])), /not a tape/);
  assert.throws(() => readTape(raw.slice(0, raw.length - 7)), /ends early/);
  const v2 = raw.slice(); v2[4] = 9;
  assert.throws(() => readTape(v2), /version 9/);
});

test("fried-tape: a size that is not whole cells is refused; bytes still gzipped say so; an ArrayBuffer reads", async () => {
  assert.throws(() => createTapeWriter({ rows: 4 }), /needs cols and rows/);
  assert.throws(() => createTapeWriter({ cols: 4.5, rows: 4 }), /whole numbers/);
  const w = createTapeWriter({ cols: 4, rows: 2 }); w.add(createGrid(4, 2));
  const bytes = w.finish(), zipped = await gzip(bytes);
  assert.throws(() => readTape(zipped), /gunzip/);
  assert.equal(readTape(bytes.slice().buffer).frames, 1);
  assert.deepEqual(await gunzip(zipped), bytes);
  assert.deepEqual(await gunzip(bytes), bytes, "already unpacked on the way by the browser");
});
