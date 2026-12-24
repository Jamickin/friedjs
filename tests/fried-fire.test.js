import test from "node:test";
import assert from "node:assert/strict";
import { createFire, createSparks, FIRE_GLYPHS, FIRE_GLYPHS_THIN, PARTICLE_KINDS, seeded } from "../addons/fried-fire.js";
import { createGrid } from "../addons/fried-grid.js";

const COLORS = [0x401008, 0x902010, 0xe05010, 0xffa020, 0xfff0a0];
const text = (g) => {
  const lines = [];
  for (let y = 0; y < g.rows; y++) lines.push(String.fromCodePoint(...g.ch.subarray(y * g.cols, (y + 1) * g.cols)));
  return lines.join("\n");
};
const draw = (fire, opts = {}) => {
  const g = createGrid(fire.cols, fire.rows);
  g.clear();
  fire.draw(g, { colors: COLORS, ...opts });
  return g;
};
const camp = (opts = {}) => createFire(60, 24, { sources: [{ x: 20, y: 21, width: 20 }], height: 14, ...opts });

test("fried-fire: a fire burns up from its fuel, hottest low and in the middle, nothing below the fuel", () => {
  const fire = camp();
  const top = fire.top(20, 39);
  assert.ok(top >= 0 && top < 21, "the flames stand above the fuel row");
  assert.ok(21 - top >= 6, `a height-14 fire reaches at least 6 rows (reached ${21 - top})`);
  for (let x = 0; x < 60; x++) for (const y of [22, 23]) assert.equal(fire.heat(x, y), 0, "nothing burns under the fuel");
  // Averaged over time, heat falls off with height and toward the sides.
  const sum = (x0, x1, y) => { let s = 0; for (let i = 0; i < 60; i++) { fire.tick(); for (let x = x0; x <= x1; x++) s += fire.heat(x, y); } return s; };
  assert.ok(sum(26, 33, 18) > sum(26, 33, 12), "hotter low than high");
  assert.ok(sum(26, 33, 16) > sum(5, 12, 16), "hotter in the middle than off to the side");
});

test("fried-fire: taller with more height, and a bigger fire has more cells alight", () => {
  const low = camp({ height: 6, seed: 4 }), high = camp({ height: 18, seed: 4 });
  let a = 0, b = 0;
  for (let i = 0; i < 40; i++) { low.tick(); high.tick(); a += 21 - low.top(20, 39); b += 21 - high.top(20, 39); }
  assert.ok(b > a * 1.4, `height 18 burns well above height 6 (${b / 40} rows against ${a / 40})`);
  const wide = createFire(60, 24, { sources: [{ x: 5, y: 21, width: 50 }], height: 14 });
  assert.ok(draw(wide).ch.filter((c) => c !== 32).length > draw(camp()).ch.filter((c) => c !== 32).length);
});

test("fried-fire: it moves: each step changes the picture, but only where the fire is", () => {
  const fire = camp();
  const g1 = draw(fire);
  fire.tick();
  const g2 = draw(fire);
  let changed = 0, outside = 0;
  for (let i = 0; i < g1.ch.length; i++) {
    if (g1.ch[i] !== g2.ch[i] || g1.fg[i] !== g2.fg[i]) { changed++; if (i % 60 < 4 || i % 60 > 55) outside++; }
  }
  assert.ok(changed > 20, `a step moves many cells (${changed})`);
  assert.equal(outside, 0, "the far sides never light");
  // Two steps on, the flames' outline is not what it was: tongues rise, part and join.
  const tops = () => Array.from({ length: 20 }, (_, i) => { for (let y = 0; y < 24; y++) if (fire.heat(20 + i, y) >= 0.15) return y; return -1; }).join();
  const before = tops();
  fire.tick(2);
  assert.notEqual(tops(), before);
});

test("fried-fire: drawn in ASCII, sparse glyphs where thin and dense ones where hot, colours deep to bright", () => {
  const fire = camp();
  const g = draw(fire);
  const all = text(g);
  for (const c of g.ch) assert.ok(c < 128, "ASCII only");
  const dense = new Set(FIRE_GLYPHS[FIRE_GLYPHS.length - 1]), thin = new Set(FIRE_GLYPHS[0]);
  // The hottest cells (the fuel row's middle) draw dense; the coolest drawn cells thin.
  let hot = 0, cool = 0, hotDense = 0, coolThin = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 60; x++) {
    const h = fire.heat(x, y), ch = String.fromCodePoint(g.ch[y * 60 + x]);
    if (h > 0.95) { hot++; if (dense.has(ch)) hotDense++; }
    if (h >= 0.08 && h < 0.2) { cool++; if (thin.has(ch) || ch === "/" || ch === "\\") coolThin++; }
    if (h >= 0.08) assert.ok(COLORS.includes(g.fg[y * 60 + x]));
  }
  assert.ok(hot > 0 && hotDense / hot > 0.6, "the heart is dense");
  assert.ok(cool > 0 && coolThin / cool > 0.8, "the tips are thin");
  assert.ok(/[\/\\]/.test(all), "a tongue's steep side is drawn slanted");
  assert.ok(!/[\/\\]/.test(text(draw(fire, { edges: false }))), "edges: false draws none");
  assert.ok(g.fg.includes(COLORS[COLORS.length - 1]) && g.fg.includes(COLORS[0]), "both ends of the colours show");
});

test("fried-fire: layered, a dim fire behind and a hot heart in front, each drawn over the last", () => {
  const back = createFire(60, 24, { sources: [{ x: 16, y: 21, width: 28, power: 0.8 }], height: 18, seed: 2 });
  const heart = createFire(60, 24, { sources: [{ x: 26, y: 21, width: 8 }], height: 5, seed: 3 });
  const g = createGrid(60, 24);
  g.clear(" ", 7);
  const n1 = back.draw(g, { colors: [1, 2], glyphs: FIRE_GLYPHS_THIN, min: 0.1 });
  const n2 = heart.draw(g, { colors: [9], min: 0.4 });
  assert.ok(n1 > n2 && n2 > 0);
  assert.ok(g.fg.includes(9) && g.fg.includes(1), "both layers show");
  assert.equal(g.fg[0], 7, "a cell no fire reaches keeps what the grid had");
  for (let x = 0; x < 60; x++) if (heart.heat(x, 20) >= 0.4) assert.equal(g.fg[20 * 60 + x], 9, "the front layer wins where it burns");
});

test("fried-fire: the same seed, the same fire; update steps at the rate, and a long sleep wakes to a fire, not a fast-forward", () => {
  assert.equal(text(draw(camp({ seed: 11 }))), text(draw(camp({ seed: 11 }))));
  assert.notEqual(text(draw(camp({ seed: 11 }))), text(draw(camp({ seed: 12 }))));
  const fire = camp({ rate: 20 });
  const t0 = fire.ticks;
  assert.equal(fire.update(10), 0, "the first update only sets the clock");
  assert.equal(fire.update(10.04), 0);
  assert.equal(fire.update(10.05), 1);
  assert.equal(fire.update(10.25), 4);
  assert.equal(fire.update(500), 6, "at most 6 steps at once");
  assert.equal(fire.update(500.05), 1, "and the clock caught up");
  assert.equal(fire.ticks - t0, 12);
  assert.ok(createFire(10, 10, { warm: 0 }).ticks === 0 && camp().ticks === 48, "warm steps run at once");
});

test("fried-fire: resize, set, clear and mistakes", () => {
  const fire = camp();
  fire.resize(30, 12).setSources([{ x: 5, y: 10, width: 20 }]).tick(30);
  assert.equal(fire.cols, 30);
  assert.ok(fire.top() >= 0 && fire.top() < 10);
  fire.set({ wind: 1, height: 3 });
  fire.clear();
  assert.equal(fire.top(), -1);
  assert.equal(fire.heat(-1, 0), 0);
  assert.throws(() => createFire(0, 10), /whole cols/);
  assert.throws(() => camp().setSources([{ x: 1, y: 1 }]), /source 0 needs/);
  assert.throws(() => camp().draw(createGrid(60, 24), {}), /colors/);
  assert.throws(() => camp().draw(createGrid(60, 24), { colors: [1], glyphs: [[]] }), /bands/);
});

test("fried-fire: sparks rise, slow, flutter, fade and are gone; never more than max", () => {
  const sparks = createSparks({ max: 50, seed: 1 });
  assert.equal(sparks.emit(80, { x: 10, y: 20, w: 4, colors: [0xffffff, 0xff8000, 0x400000] }), 50, "no more than max");
  sparks.update(0);
  const start = sparks.sprites();
  sparks.update(0.1).update(0.2).update(0.3);
  const later = sparks.sprites();
  assert.ok(later.length > 0);
  const meanY = (l) => l.reduce((s, p) => s + p.y, 0) / l.length;
  assert.ok(meanY(later) < meanY(start) - 1, "they rise (y goes up the screen, toward 0)");
  assert.ok(later.every((p) => p.alpha <= 1 && p.alpha >= 0));
  assert.ok(Math.max(...later.map((p) => p.alpha)) < 1, "they fade as they age");
  for (let t = 0.4; t < 3; t += 0.1) sparks.update(t);
  assert.equal(sparks.count, 0, "and are gone");
  // Glyph and colour by age: young first.
  const one = createSparks({ seed: 2 });
  one.emit(1, { x: 0, y: 5, life: 1, glyphs: ["*", "."], colors: [1, 2] });
  one.update(0);
  assert.deepEqual([one.sprites()[0].ch, one.sprites()[0].color], ["*", 1]);
  one.update(0.1).update(0.2).update(0.3).update(0.4).update(0.5).update(0.6);
  assert.deepEqual([one.sprites()[0].ch, one.sprites()[0].color], [".", 2]);
});

test("fried-fire: embers and smoke rise slower than sparks; particles draw into cells; mistakes named", () => {
  const rise = (kind) => {
    const p = createSparks({ seed: 3 });
    p.emit(30, { kind, x: 10, y: 30, colors: [5] });
    p.update(0);
    for (let t = 0.1; t <= 0.81; t += 0.1) p.update(t);
    const l = p.sprites();
    return 30 - l.reduce((s, q) => s + q.y, 0) / l.length;
  };
  assert.ok(rise("spark") > rise("ember") && rise("ember") > 0 && rise("smoke") > 0);
  assert.ok(PARTICLE_KINDS.smoke.add === false && PARTICLE_KINDS.spark.add === true);
  const p = createSparks();
  p.emit(5, { x: 3, y: 3, colors: [0xffffff], spread: 0, vy: 0, rise: 0, flutter: 0 });
  p.update(0);
  const g = createGrid(8, 8);
  assert.equal(p.draw(g), 5);
  assert.equal(String.fromCodePoint(g.ch[3 * 8 + 3]), "*");
  for (const s of p.sprites()) assert.ok(s.ch.codePointAt(0) < 128);
  assert.throws(() => p.emit(1, { kind: "rain", colors: [1] }), /no particle kind "rain"/);
  assert.throws(() => p.emit(1, {}), /colors/);
  const r = seeded(5);
  assert.equal(r(), seeded(5)());
});
