import test from "node:test";
import assert from "node:assert/strict";
import {
  GILT_FRAMES, GILT_MARK, GILT_WALL, barMetal, createGilt, drawMetal, frameMetal, framePicture, giltRules, knot, letterMetal, markMetal,
  metalPicture, paintGauge, plait, ruleMetal, wallMetal, weave,
} from "../addons/fried-gilt.js";
import { createRelief } from "../addons/fried-ornate.js";
import { createGrid } from "../addons/fried-grid.js";

const inks = [0x201008, 0x402810, 0x604018, 0x805820, 0xa07028, 0xc08838, 0xe0a850, 0xffd890];
const at = (m, x, y) => m.z[Math.floor(y) * m.width + Math.floor(x)];
const char = (g, x, y) => String.fromCodePoint(g.ch[y * g.cols + x]);
const row = (g, y) => Array.from({ length: g.cols }, (_, x) => char(g, x, y)).join("");

test("fried-gilt: a frame is the same at its four corners, open in the middle, and its edge runs on into itself", () => {
  for (const weight of Object.keys(GILT_FRAMES)) for (const ornate of [true, false]) {
    const { corner, edge } = GILT_FRAMES[weight], m = frameMetal(weight, ornate), side = m.width;
    assert.equal(side, corner * 2 + edge); assert.equal(m.height, side);
    assert.equal(at(m, side / 2, side / 2), 0, `${weight}: nothing in its middle`);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      assert.ok(Math.abs(at(m, x, y) - at(m, side - 1 - x, y)) < 1e-4);
      assert.ok(Math.abs(at(m, x, y) - at(m, x, side - 1 - y)) < 1e-4);
    }
    // What repeats: the piece between the corners starts as it ends.
    let high = 0;
    for (let y = 0; y < corner / 2; y++) {
      high = Math.max(high, at(m, side / 2, y));
      assert.ok(Math.abs(at(m, corner, y) - at(m, corner + edge - 1, y)) < 1e-4, `${weight} joins`);
    }
    assert.ok(high > 0);
  }
});

test("fried-gilt: the plain frames have less on them than the ornate ones", () => {
  const sum = (m) => m.z.reduce((a, b) => a + b, 0);
  for (const weight of Object.keys(GILT_FRAMES)) assert.ok(sum(frameMetal(weight, true)) > sum(frameMetal(weight, false)));
  assert.ok(sum(barMetal(true)) > sum(barMetal(false)));
});

test("fried-gilt: the marks say what they do: go points on, less has no upright, x crosses", () => {
  const { wide, tall } = GILT_MARK, mid = tall / 2, count = (m, x) => { let n = 0; for (let y = 0; y < tall; y++) if (at(m, x, y) > 0) n++; return n; };
  assert.ok(at(markMetal("go"), wide - 4, mid) > 0 && at(markMetal("go"), wide - 4, 3) === 0);
  assert.ok(count(markMetal("more"), wide / 2) > count(markMetal("less"), wide / 2) * 1.5);
  assert.ok(at(markMetal("x"), 5, 6) > 0 && at(markMetal("x"), wide - 5, 6) > 0 && at(markMetal("x"), 3, mid) === 0);
  const line = ruleMetal(120);
  assert.ok(at(line, 60, 4) > at(line, 6, 4));
});

test("fried-gilt: a strand goes over where it is high and under where it is low", () => {
  const flat = [[2, 20, 1], [38, 20, 1]], up = [[20, 2, -1], [20, 38, -1]];
  const fine = (p) => Array.from({ length: 37 }, (_, i) => [0, 1, 2].map((k) => p[0][k] + (p[1][k] - p[0][k]) * i / 36));
  const m = weave(createRelief(40, 40), [fine(flat), fine(up)], { r: 3, gap: 3 });
  assert.ok(at(m, 20, 20) > 0, "the one over is whole");
  assert.equal(at(m, 20, 15), 0, "the one under stops short of it");
  assert.ok(at(m, 20, 6) > 0);
});

test("fried-gilt: a plait and a knot come back to where they started", () => {
  const [a, b] = plait(20, 0, 112, { wide: 8, turn: 28 });
  assert.ok(Math.abs(a[0][0] - a.at(-1)[0]) < 1e-6 && Math.abs(b[0][2] - b.at(-1)[2]) < 1e-6);
  for (const loops of [3, 4, 5]) {
    const [k] = knot(50, 50, 30, loops);
    assert.ok(Math.hypot(k[0][0] - k.at(-1)[0], k[0][1] - k.at(-1)[1]) < 1e-6);
    for (const [x, y] of k) assert.ok(Math.hypot(x - 50, y - 50) < 32);
  }
});

test("fried-gilt: the wall's sides mirror each other, and a strip runs on into the next at every width", () => {
  for (const w of [280, 360, 390]) {
    const parts = Array.from({ length: GILT_WALL.parts }, (_, i) => wallMetal(w, i));
    for (const [i, m] of parts.entries()) {
      assert.equal(m.height, GILT_WALL.tall);
      // (The knot in the middle isn't: what's over on one side is under on the other.)
      for (let y = 0; y < m.height; y += 7) for (let x = 0; x < w * 0.28; x += 3) assert.ok(Math.abs(at(m, x, y) - at(m, w - 1 - x, y)) < 1e-4);
      const next = parts[(i + 1) % parts.length];
      // (No more than one row of a strip differs from the next.)
      let off = 0;
      for (let x = 0; x < w; x++) off = Math.max(off, Math.abs(at(m, x, m.height - 1) - at(next, x, 0)));
      assert.ok(off < 2.5, `strip ${i} at ${w} joins (${off})`);
    }
  }
});

test("fried-gilt: a bar fills from its left to where it's got to, between its end stones", () => {
  const wet = (g) => { let n = 0; for (let x = 2; x < g.cols - 2; x++) if (!" .".includes(char(g, x, 1))) n++; return n; };
  const draw = (fill) => paintGauge(createGrid(44, 4), { fill, ink: 0x40c0ff, inks });
  assert.equal(wet(draw(0)), 0);
  assert.equal(wet(draw(0.5)), 20);
  assert.equal(wet(draw(1)), 40); assert.equal(wet(draw(9)), 40); assert.equal(wet(draw(-1)), 0);
  assert.match(row(draw(0.5), 0), /^.{2}[=*]+.{2}$/, "a rail over it");
  assert.equal(row(draw(0.5), 0), row(draw(0), 0), "and what holds it doesn't change");
});

test("fried-gilt: the rules name every frame and mark, only inside their scope", () => {
  const text = giltRules("[data-x]", "[data-drawn] [data-x]");
  for (const w of [...Object.keys(GILT_FRAMES), "lit", "solid"]) assert.ok(text.includes(`[data-x] [data-frame][data-frame=${w}]{border-image:var(--frame-${w},none)}`));
  for (const k of ["more", "less", "x"]) assert.ok(text.includes(`[data-drawn] [data-x] [data-mark=${k}]`));
  for (const rule of text.split("}").filter(Boolean)) assert.ok(rule.startsWith("[data-"));
});

test("fried-gilt: a word's frame is smaller than a row's, takes no room in its line, and a seal has no square corner", () => {
  for (const w of ["tag", "seal"]) assert.ok(GILT_FRAMES[w].corner < GILT_FRAMES.light.corner);
  assert.ok(giltRules("[data-x]").includes("[data-x] :is([data-frame=tag],[data-frame=seal]){border-width:0}"));
  assert.ok(at(frameMetal("tag"), 1, 1) > 0);
  assert.equal(at(frameMetal("seal"), 1, 1), 0);
});

test("fried-gilt: with nothing to draw on it says so, and a page keeps its plain lines", () => {
  const gilt = createGilt({ inks });
  assert.equal(gilt.vars(), ""); assert.equal(gilt.apply(), false);
  assert.equal(metalPicture(frameMetal("light"), { inks }), null);
  assert.equal(framePicture("light", { inks }), null);
  assert.equal(drawMetal({}, frameMetal("light"), { inks }), null);
  assert.equal(gilt.wallPart({}, 360, 0), null);
  assert.equal(letterMetal("Ada"), null);
});
