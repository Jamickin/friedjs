// fried-smooth: one setting from 8-bit to smooth. The rules must never hear of it.
import test from "node:test";
import assert from "node:assert/strict";
import { createSmooth } from "../addons/fried-smooth.js";
import { createElements } from "../addons/fried-elements.js";
import { createFire, createFlame, createSparks, createUpright, stepAngle as turnTo } from "../addons/fried-fire.js";
import { createFluid } from "../addons/fried-fluid.js";
import { createCycle } from "../addons/fried-cycle.js";
import { stepAngle } from "../addons/fried-mesh.js";
import { createLighting } from "../addons/fried-light.js";
import { createGrid, mixColor } from "../addons/fried-grid.js";
import { createApp } from "../examples/smooth/app.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";

const REDS = [0x401000, 0x802000, 0xc05010, 0xffa030, 0xffe080], BLUES = [0x102040, 0x204080, 0x3070c0, 0x80c0ff], SEA = [0x081018, 0x0c1824, 0x102434, 0x183448, 0x285070, 0x4080a0, 0xa0d0e0];
const BED = [{ x: 5, y: 19, width: 30 }];
const VALUES = [undefined, 0, 0.25, 0.5, 0.9, 1], with_ = (v) => (v === undefined ? {} : { smooth: createSmooth({ value: v }) });
/** A picture as one number: two that are the same are the same picture. */
const look = (g) => { let h = 7; for (const a of [g.ch, g.fg]) for (const v of a) h = Math.imul(h ^ v, 16777619) ^ (h >>> 13); return h >>> 0; };
const all = (run) => { const first = run(VALUES[0]); for (const v of VALUES.slice(1)) assert.deepEqual(run(v), first, `at ${v}`); return first; };

test("smooth: a number from 0 to 1, and what it comes to in pictures a second", () => {
  const s = createSmooth();
  assert.equal(s.value, 0); assert.equal(s.pictures, 0);
  s.value = 0.5; assert.equal(s.pictures, 30);
  s.value = 0.25; assert.equal(s.pictures, 20);
  s.value = 7; assert.equal(s.value, 1); assert.equal(s.pictures, Infinity);
  s.value = -1; assert.equal(s.value, 0);
  for (const bad of ["1", NaN, null]) assert.throws(() => { s.value = /** @type {any} */ (bad); }, /number from 0/);
  assert.throws(() => createSmooth({ value: /** @type {any} */ ("half") }), /number from 0/);
});

test("smooth: steps, part and frame: whole at 8-bit, on the way when smoother, never ahead of the time", () => {
  const s = createSmooth();
  assert.equal(s.steps(1.24, 8), 9); assert.equal(s.part(1.24, 1.125, 8), 1); assert.equal(s.frame(1.24, 8), null);
  s.value = 1;
  assert.ok(Math.abs(s.steps(1.24, 8) - 9.92) < 1e-9); assert.ok(Math.abs(s.part(1.24, 1.125, 8) - 0.92) < 1e-9);
  assert.equal(s.part(9, 1, 8), 1); assert.equal(s.part(1, 1.1, 8), 0);
  s.value = 0.5;
  assert.ok(Math.abs(s.steps(1.24, 8) - (37 / 30) * 8) < 1e-9, "held to a thirtieth of a second");
  assert.equal(s.frame(1.24, 8), 37); assert.equal(s.frame(1.24, 30), null, "what steps as fast by itself keeps its steps"); assert.equal(s.steps(1.24, 40), 49);
});

test("smooth: a colour of a ramp: one of its own at 8-bit, between two of them when smoother", () => {
  const s = createSmooth();
  for (let u = 0; u < 1; u += 0.01) assert.equal(s.color(REDS, u), REDS[Math.floor(u * 5)]);
  assert.equal(s.color(REDS, 1), REDS[4]); assert.equal(s.color(REDS, -1), REDS[0]);
  s.value = 1;
  assert.equal(s.color(REDS, 0.1), REDS[0]); assert.equal(s.color(REDS, 0.9), REDS[4]); assert.equal(s.color(REDS, 0.5), REDS[2]);
  assert.equal(s.color(REDS, 0.4), mixColor(REDS[1], REDS[2], 0.5));
  const seen = new Set(); for (let u = 0; u < 1; u += 0.0005) seen.add(s.color(REDS, u));
  assert.ok(seen.size > 12 && seen.size <= 17, `a few colours, not hundreds (${seen.size})`);
  assert.equal(s.color([5], 0.7), 5);
});

// ---- the rules are the same, step for step, and at 0 so is the picture

function burn(v, frames = 900, hz = 60) {
  const w = createElements(50, 24, { seed: 5, ...with_(v) });
  for (let y = 5; y < 20; y++) w.paint("fuel", 4, y, 44, y);
  w.paint("wall", 26, 2, 26, 12); w.addWick({ x: 47, y: 10 }); w.ignite(6, 8);
  const log = [], pictures = [], g = createGrid(50, 24);
  let drawn = 0;
  for (let f = 0; f < frames; f++) {
    if (f === 120) w.pour(16, 12, 20, 13, { dt: 0.1 });
    if (w.update(f / hz)) log.push([w.ticks, w.burning, ...["wet", "fuel", "burn", "ash", "hot"].map((k) => w[k].reduce((a, b, i) => a + b * (i % 7 + 1), 0)), JSON.stringify(w.happened)]);
    if (!w.moved) continue;
    drawn++;
    const L = w.relight();
    g.clear(); w.draw(g, { water: BLUES, fire: REDS });
    if (!v && drawn % 5 === 0) pictures.push(look(g) + L.lum.join());
  }
  return { log, drawn, pictures, w };
}
test("smooth: a fire spreads as fast and as far, burns as long and is put out the same at every setting; 0 is the picture it was", () => {
  const plain = burn(undefined), zero = burn(0);
  assert.ok(plain.log.length > 100 && plain.log.some((r) => r[1] > 60));
  assert.deepEqual(zero.log, plain.log); assert.deepEqual(zero.pictures, plain.pictures); assert.equal(zero.drawn, plain.drawn);
  const half = burn(0.5), full = burn(1);
  assert.deepEqual(half.log, plain.log); assert.deepEqual(full.log, plain.log);
  assert.ok(Math.abs(half.drawn - 450) <= 2, `30 pictures a second (${half.drawn / 15})`); assert.equal(full.drawn, 900);
});

test("smooth: water, fires and flames too, whatever is asked of them", () => {
  for (const o of [{ inks: 2 }, { inks: 2, current: 3, foam: 0.6 }, { inks: 2, borders: "open", gravityY: 5, bed: 0.02 }]) all((v) => {
    const w = createFluid(40, 20, { ...o, rocks: [{ x: 30, y: 8, r: 2, float: true }], ...with_(v) }), out = [], g = createGrid(40, 20);
    for (let f = 0; f < 300; f++) {
      if (f % 50 === 0) w.stir(8, 6, 22, 12, { dt: 0.1, ink: (f / 50) & 1 });
      const n = w.update(f / 60);
      if (w.moved) w.draw(g, { inks: [REDS, BLUES], glow: 0.4, sea: { colors: SEA, rolled: f / 20 } });
      if (n) { let sum = 0; for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) sum += (w.ink(x, y) + w.height(x, y) + w.flow(x, y).x) * (x + 1); out.push(sum); }
    }
    return out;
  });
  all((v) => { const f = createFire(30, 16, { sources: [{ x: 4, y: 15, width: 20 }], ...with_(v) }), out = []; for (let k = 0; k < 200; k++) { out.push(f.update(k / 60), f.top(), f.heat(12, 10)); } return out; });
  all((v) => { const f = createFlame(30, 16, { x: 15, y: 12, ...with_(v) }), out = []; for (let k = 0; k < 200; k++) { f.set({ up: k / 90 }); out.push(f.update(k / 60), JSON.stringify(f.tip()), f.heat(15, 8)); } return out; });
});

test("smooth: at 0 the pictures of water, fire, sparks, colour cycles and a turn are those without it", () => {
  const draw = (v) => {
    const o = with_(v), out = [], w = createFluid(40, 20, { inks: 1, current: 3, foam: 0.5, ...o }), f = createFire(40, 20, { sources: BED, ...o }), s = createSparks(o), g = createGrid(40, 20);
    const c = createCycle(40, 20, { palette: [...REDS, null, ...BLUES], glyphs: ["#", null, "%", "*", "+", "-", null, "=", "~", "."], ranges: [{ from: 0, to: 5, rate: 6 }, { from: 6, to: 9, rate: 4, reverse: true }], ...o });
    for (let i = 0; i < 800; i++) c.set(i % 40, Math.floor(i / 40), i % 10);
    for (let k = 1; k < 120; k++) {
      const t = k / 40;
      if (k % 30 === 1) { w.stir(5, 5, 20, 12, { dt: 0.1 }); s.emit(8, { x: 20, y: 18, colors: REDS }); }
      w.update(t); f.update(t); s.update(t);
      w.draw(g, { inks: [BLUES], sea: { colors: SEA, rolled: t * 3 } }); f.draw(g, { colors: REDS }); out.push(look(g));
      g.clear(46, 0x223344); s.draw(g); out.push(JSON.stringify(s.sprites()), look(g)); c.apply(g, t); out.push(look(g), stepAngle(t, o));
    }
    return out;
  };
  assert.deepEqual(draw(0), draw(undefined));
});

// ---- between the steps

test("smooth: thin foam winks here and there, and never all of it at once", () => {
  // (Each fleck changed in its own time, but that went by the same number as its turn: all of a sea's foam went out together, and came back.)
  for (const v of [0.5, 1]) {
    const w = createFluid(80, 40, { inks: 1, foam: 0.6, smooth: createSmooth({ value: v }) }), g = createGrid(80, 40), many = [], ring = (a) => [40 + Math.cos(a) * 16, 20 + Math.sin(a) * 8];
    for (let k = 0; k < 42; k++) { if (k < 30) w.stir(...ring(k * 0.5), ...ring(k * 0.5 + 0.5), { dt: 1 / 8, ink: -1 }); w.step(1 / 8); }
    w.update(0);
    for (let k = 1; k <= 90; k++) { w.update(k / 60); w.draw(g, { inks: [BLUES], sea: { colors: SEA } }); many.push(g.ch.reduce((n, c, i) => n + (c === 39 && SEA.indexOf(g.fg[i]) >= 5 ? 1 : 0), 0)); }
    assert.ok(Math.min(...many) > Math.max(...many) * 0.5, `at ${v}: ${many.join(" ")}`);
  }
});

test("smooth: a whirl goes round between the steps too, evenly, and its water is the same at every setting", () => {
  const swirl = (o) => { const w = createFluid(100, 50, { inks: 1, whirlLife: 8, halfLife: 60, ...o }), ring = (a) => [50 + Math.cos(a) * 18, 25 + Math.sin(a) * 9]; for (let k = 0; k < 56; k++) { if (k < 40) w.stir(...ring(k * 0.4), ...ring(k * 0.4 + 0.4), { dt: 1 / 8, amount: 0.6 }); w.step(1 / 8); } return w; };
  all((v) => { const w = swirl(with_(v)); assert.equal(w.whirls.length, 1); return [w.whirls, w.ink(50, 30), w.height(44, 25)]; });
  const w = swirl({ smooth: createSmooth({ value: 1 }) }), steps = [], rest = [], g = createGrid(100, 50), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  let was = null;
  w.update(0);
  for (let k = 1; k <= 180; k++) { const n = w.update(k / 60); g.clear(); w.draw(g, { inks: [REDS], relief: 0, glint: false }); if (was) (n ? steps : rest).push(g.fg.reduce((a, c, i) => a + Math.abs(((c >> 8) & 255) - ((was[i] >> 8) & 255)), 0)); was = g.fg.slice(); }
  assert.ok(mean(steps) < mean(rest) * 1.4, `its arms jump: ${mean(steps)} at a step, ${mean(rest)} between`);
  w.set({ whirlLife: 0 }); w.step(1 / 8); w.between(0.5); assert.ok(w.draw(g, { inks: [REDS] }) >= 0, "one that is gone goes down on the way"); assert.equal(w.whirls.length, 0);
  w.clear(); g.clear(); w.between(0.5); w.draw(g, { inks: [REDS] }); assert.ok(g.ch.every((c) => c === 32));
});

test("smooth: from one step to the next in small parts: the biggest jump is a fraction of the 8-bit one", () => {
  const biggest = (make) => [0, 1].map((v) => {
    const smooth = createSmooth({ value: v }), { update, draw } = make(smooth), g = createGrid(40, 20), jumps = [];
    let was = null;
    for (let k = 0; k < 240; k++) { update(k / 60, k); g.clear(); draw(g, k / 60); if (k > 60) jumps.push(g.fg.reduce((a, c, i) => a + Math.abs(((c >> 8) & 255) - ((was[i] >> 8) & 255)), 0)); was = g.fg.slice(); }
    return jumps.sort((a, b) => a - b)[Math.floor(jumps.length * 0.97)];
  });
  const cases = {
    fire: (smooth) => { const f = createFire(40, 20, { sources: [{ x: 5, y: 19, width: 30 }], smooth }); return { update: (t) => f.update(t), draw: (g) => f.draw(g, { colors: REDS }) }; },
    water: (smooth) => { const w = createFluid(40, 20, { inks: 1, current: 3, smooth }); return { update: (t, k) => { if (k % 60 === 0) w.stir(5, 5, 25, 12, { dt: 0.1 }); w.update(t); }, draw: (g) => w.draw(g, { inks: [BLUES], sea: { colors: SEA } }) }; },
    cycle: (smooth) => { const c = createCycle(40, 20, { palette: [...SEA, ...SEA.slice(1, 6).reverse()], ranges: [{ from: 0, to: 11, rate: 6 }], smooth }); for (let i = 0; i < 800; i++) c.set(i % 40, Math.floor(i / 40), i % 12); return { update() {}, draw: (g, t) => c.apply(g, t) }; },
  };
  for (const [name, make] of Object.entries(cases)) { const [held, eased] = biggest(make); assert.ok(eased < held * 0.6, `${name}: ${eased} of ${held}`); }
});

test("smooth: a clock of your own: 0 is the picture before the step, 1 the one after it", () => {
  const smooth = createSmooth({ value: 1 }), g = createGrid(40, 20);
  const f = createFire(40, 20, { sources: BED, smooth }), w = createFluid(40, 20, { inks: 1, smooth }), e = createElements(40, 20, { smooth });
  w.stir(5, 5, 25, 12, { dt: 0.1 }); e.paint("fuel", 2, 10, 36, 10, { radius: 2 }); e.ignite(5, 10); e.pour(30, 10);
  const shots = { fire: [f, () => f.tick(), () => f.draw(g, { colors: REDS })], water: [w, () => w.step(1 / 8), () => w.draw(g, { inks: [BLUES], sea: { colors: SEA } })], elements: [e, () => e.step(), () => { const L = e.relight(); e.draw(g, { water: BLUES, fire: REDS }); for (let i = 0; i < g.fg.length; i++) g.fg[i] += Math.round(L.lum[i] * 50); }] };
  for (const [name, [tool, step, draw]] of Object.entries(shots)) {
    const shot = (p) => { tool.between(p); g.clear(); draw(); return look(g); };
    for (let k = 0; k < 6; k++) step();
    const before = shot(1); step(); const start = shot(0), mid = shot(0.5), end = shot(1);
    assert.equal(start, before, name); assert.notEqual(mid, start, name); assert.notEqual(mid, end, name); assert.notEqual(end, before, name);
    assert.equal(shot(1), end, `${name}: looking between changes nothing`);
  }
  assert.ok(e.seen.wet === e.wet); e.between(0.5); assert.ok(e.seen.wet !== e.wet);
  assert.ok(w.between(0.5).seen(20, 10) >= 0 && w.seen(-1, 5) === 0);
});

test("smooth: with the time standing still nothing moves, at any setting: less motion is less motion", () => {
  for (const v of [0, 0.5, 1]) {
    const smooth = createSmooth({ value: v }), e = createElements(40, 20, { smooth }), g = createGrid(40, 20), f = createFire(40, 20, { sources: BED, smooth }), w = createFluid(40, 20, { smooth });
    e.paint("fuel", 2, 10, 36, 10); e.ignite(5, 10); w.stir(5, 5, 25, 12, { dt: 0.1 });
    for (let k = 0; k < 40; k++) { e.update(k / 60); f.update(k / 60); w.update(k / 60); }
    const shot = () => { g.clear(); e.relight(); e.draw(g, { water: BLUES, fire: REDS }); f.draw(g, { colors: REDS }); w.draw(g, { inks: [REDS, BLUES, REDS] }); return look(g); }, was = shot();
    for (let k = 0; k < 20; k++) { assert.equal(e.update(39 / 60), 0); f.update(39 / 60); w.update(39 / 60); assert.ok(!e.moved && !f.moved && !w.moved, `at ${v}`); assert.equal(shot(), was); }
  }
});

test("smooth: changed while it runs, cleared and made another size in between", () => {
  const smooth = createSmooth({ value: 1 }), e = createElements(40, 20, { smooth }), f = createFire(40, 20, { sources: BED, smooth }), w = createFluid(40, 20, { inks: 1, smooth }), g = createGrid(40, 20), h = createGrid(30, 12);
  e.paint("fuel", 2, 10, 36, 10); e.ignite(5, 10);
  for (let k = 0; k < 30; k++) { e.update(k / 60); f.update(k / 60); w.update(k / 60); }
  smooth.value = 0;
  e.update(30 / 60 + 0.001); assert.ok(e.moved, "the picture goes on to the last step"); assert.ok(e.seen.wet === e.wet);
  e.update(31 / 60); assert.ok(!e.moved, "and is held there");
  smooth.value = 0.7;
  for (let k = 32; k < 60; k++) { e.update(k / 60); e.draw(g, { water: BLUES, fire: REDS }); }
  w.stir(3, 3, 9, 9); w.update(0.99); w.resize(30, 12); w.draw(h, { inks: [BLUES] }); w.clear().draw(h, { inks: [BLUES] }); w.update(1.4); w.draw(h, { inks: [BLUES] });
  f.resize(30, 12); f.draw(h, { colors: REDS }); f.clear(); h.clear(); assert.equal(f.between(0.4).draw(h, { colors: REDS }), 0, "cleared is cleared");
  e.clear(); g.clear(); e.relight(); e.draw(g, { water: BLUES, fire: REDS }); assert.ok(g.ch.every((c) => c === 32)); assert.ok(e.calm);
});

test("smooth: a ground is calm once its picture has caught up, and what a step didn't touch is not shown again", () => {
  const e = createElements(40, 20, { smooth: createSmooth({ value: 1 }), burn: 1, dry: 1, boil: 0.5 }), g = createGrid(40, 20);
  e.paint("fuel", 10, 10, 14, 10); e.ignite(12, 10);
  let k = 0, last = 0;
  for (; k < 3000 && !e.calm; k++) { e.update(k / 60); if (e.moved) { g.clear(); e.draw(g, { water: BLUES, fire: REDS }); last = look(g); } }
  assert.ok(k < 2900, "it rests"); assert.ok(g.ch.every((c) => c === 32), "with nothing left on the screen"); assert.equal(e.seen.ash[10 * 40 + 12], 1);
  for (let q = 0; q < 60; q++) { e.update((k + q) / 60); g.clear(); e.draw(g, { water: BLUES, fire: REDS }); assert.equal(look(g), last); }
});

test("smooth: a model turns as fast round at every setting, in smaller parts", () => {
  for (const v of [0, 0.25, 0.5, 1]) { const smooth = createSmooth({ value: v }); for (let t = 0; t < 12; t += 0.25) assert.ok(Math.abs(stepAngle(t, { smooth }) - stepAngle(t)) < 4, `at ${v}, ${t} s`); }
  const turns = (v) => { const smooth = createSmooth({ value: v }), s = new Set(); for (let k = 0; k < 60; k++) s.add(stepAngle(k / 60, { smooth }).toFixed(4)); return s.size; };
  assert.deepEqual([0, 0.5, 1].map(turns), [4, 30, 60]);
});

test("smooth: light: at 0 the picture it was; finer steps, and a walker's shadow that passes from cell to cell", () => {
  const flat = createGrid(40, 30); flat.clear(46, 0x9ab86a, 0x5c8a3c);
  const film = (v, hour = 9) => {
    const L = createLighting(40, 30, with_(v)), to = createGrid(40, 30), out = [], jumps = [];
    let was = null;
    for (let x = 8; x < 20; x++) for (let y = 4; y < 9; y++) { L.height[y * 40 + x] = 3; L.stands(y * 40 + x, 8 - y, 3, 0); }
    for (let k = 0; k < 60; k++) {
      L.paint(flat, { hour: hour + k / 100, movers: [{ x: 18 + k / 10, foot: 15 + k / 30, wide: 2 }], lamps: [{ id: 1, x: 10, y: 20, h: 3, radius: 9 }], to });
      if (was) { let m = 0; for (let i = 0; i < to.n; i++) m = Math.max(m, Math.abs(((to.bg[i] >> 8) & 255) - ((was[i] >> 8) & 255))); jumps.push(m); }
      was = to.bg.slice(); out.push(look({ ch: to.fg, fg: to.bg }));
    }
    return { out, big: jumps.sort((a, b) => a - b)[54], shades: new Set(was).size };
  };
  for (const hour of [9, 18.2, 23]) assert.deepEqual(film(0, hour).out, film(undefined, hour).out);
  const held = film(0), eased = film(1);
  assert.ok(eased.big < held.big * 0.75, `${eased.big} of ${held.big}`); assert.ok(eased.shades > held.shades);
  // Standing on a cell they throw the shadow they threw.
  const stood = (v) => { const L = createLighting(40, 30, with_(v)); L.paint(flat, { movers: [{ x: 18, foot: 15, wide: 2 }], to: createGrid(40, 30) }); return [...L.day.g]; };
  assert.deepEqual(stood(1), stood(undefined));
  assert.throws(() => createLighting(4, 4, { smooth: /** @type {any} */ (1) }), /createSmooth/);
});

test("smooth: a step of your own, down to none: a flame that leans with the phone", () => {
  const s = createSmooth(), step = Math.PI / 12;
  assert.equal(s.step(4), 4); assert.equal(turnTo(0.4, 0, s.step(step)), turnTo(0.4, 0, step));
  s.value = 0.5; assert.equal(s.step(4), 2); s.value = 1; assert.equal(s.step(4), 0); assert.ok(Math.abs(turnTo(0.4, 0, s.step(step)) - 0.4) < 1e-12);
  const up = createUpright({ step: () => s.step(step), smooth: 1, target: {} }), lean = (gamma) => { up.feed({ beta: 60, gamma }); return up.angle(); };
  const eased = lean(13); assert.ok(Math.abs(eased / step - Math.round(eased / step)) > 0.01, "where the phone is");
  s.value = 0; const held = lean(40); assert.ok(held !== eased && Math.abs(held / step - Math.round(held / step)) < 1e-9, "a whole step");
});

test("smooth: something else in its place says what was wanted", () => {
  const bad = /** @type {any} */ (0.5);
  for (const f of [() => createElements(40, 20, { smooth: bad }), () => createFire(40, 20, { smooth: bad }), () => createFlame(40, 20, { smooth: bad }), () => createFluid(40, 20, { smooth: bad }), () => createCycle(40, 20, { smooth: bad }), () => createSparks({ smooth: bad })]) assert.throws(f, /createSmooth\(\{ value: 0\.5 \}\)/);
});

// ---- the page (examples/smooth), run whole on canvases that aren't there

function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const canvas = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const view = canvas(), words = canvas();
  let ms = 0;
  const app = createApp({ view, words, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const px = (c, grid, x, y) => { const r = c.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / grid.cols, r.top + ((y + 0.5) * r.height) / grid.rows]; };
  return { app, view, words, px, run: (s) => { for (let i = 0; i < s * 60; i++) app.loop.tick((ms += 1000 / 60)); }, mouse: (c, props) => createMouse(props, { target: c, type: "touch" }) };
}
for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800]]) test(`smooth page at ${w} x ${h}: four pictures and one slider, and all of it fits`, () => {
  const p = page(w, h), { app } = p;
  p.run(1.2);
  for (const c of [p.view, p.words]) { const r = c.getBoundingClientRect(); assert.ok(r.left >= 0 && r.top >= 0 && r.left + r.width <= w && r.top + r.height <= h, "inside the screen"); }
  assert.ok(p.view.getBoundingClientRect().height <= p.words.getBoundingClientRect().top + 1, "one under the other");
  app.scene.forEach((s, k) => { const o = app.places[k]; assert.ok(o.x >= 0 && o.x + s.grid.cols <= app.grid.cols && o.y + s.grid.rows <= app.grid.rows); assert.ok(s.grid.ch.some((c) => c !== 32), s.name); });
  const mouse = p.mouse(p.words, app.hand.props), press = (name) => { const q = findText(app.text, name); assert.ok(q, `${name} is there`); mouse.click(p.px(p.words, app.text, q.x + 1, q.y)); p.run(0.1); };
  press("smooth"); assert.equal(app.smooth.value, 1); press("half"); assert.equal(app.smooth.value, 0.5); press("8-bit"); assert.equal(app.smooth.value, 0);
  // Dragged, from a row beside it, as a thumb does; it stops at the end by itself.
  const rail = gridText(app.text).split("\n").findIndex((l) => l.includes("[")), left = gridText(app.text).split("\n")[rail].indexOf("["), right = gridText(app.text).split("\n")[rail].indexOf("]");
  mouse.down(0, p.px(p.words, app.text, left + 2, rail + 1)); p.run(0.05); mouse.move(p.px(p.words, app.text, Math.round(left + (right - left) * 0.7), rail)); p.run(0.05); assert.ok(app.smooth.value > 0.6 && app.smooth.value < 0.8, String(app.smooth.value));
  mouse.move(p.px(p.words, app.text, right, rail)); p.run(0.05); mouse.up(0); p.run(0.05); assert.equal(app.smooth.value, 1);
  const lines = gridText(app.text).split("\n"), tall = lines.filter((l, y) => y >= rail - 1 && y <= rail + 1 && l[right - 1] === "|").length; assert.equal(tall, 3); assert.ok((tall * parseFloat(p.words.style.height)) / app.text.rows >= 44, "44 px for a finger");
});

test("smooth page: a finger stirs the water; a device that asks for less motion gets a still picture until it is touched", () => {
  const p = page(360, 740, { still: true, value: 1 }), { app } = p;
  p.run(0.5);
  const was = gridText(app.grid); p.run(1); assert.equal(gridText(app.grid), was); assert.ok(gridText(app.text).includes("less motion"));
  const o = app.places[1], sea = app.scene[1].sea, mouse = p.mouse(p.view, app.pond.props);
  mouse.down(0, p.px(p.view, app.grid, o.x + 6, 8)); for (let k = 1; k < 8; k++) { mouse.move(p.px(p.view, app.grid, o.x + 6 + k * 2, 8)); p.run(0.05); } mouse.up(0); p.run(0.2);
  assert.ok(sea.ink(14, 7) > 0.1, "ink where the finger went"); assert.notEqual(gridText(app.grid), was);
});
