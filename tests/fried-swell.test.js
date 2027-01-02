// A sea from the side (fried-swell), and what a fire gives to paper and to the air (fried-fire's backs and lift).
import test from "node:test";
import assert from "node:assert/strict";
import { createFluid } from "../addons/fried-fluid.js";
import { createSwell } from "../addons/fried-swell.js";
import { createFire, createFlame } from "../addons/fried-fire.js";
import { createBodies } from "../addons/fried-body.js";
import { createElements } from "../addons/fried-elements.js";
import { createGrid } from "../addons/fried-grid.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp } from "../examples/swell-fire/app.js";

const REDS = [0x401000, 0x802000, 0xc05010, 0xffa030, 0xffe080], near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ""}: ${a} is not ${b}`);
const run = (w, s, hz = 60) => { for (let i = 0; i < Math.round(s * hz); i++) w.step(1 / hz); return w; };
/** Where the highest water is between two characters. */
const crest = (w, a, b) => { let at = a; for (let x = a; x <= b; x += 0.5) if (w.height(x) > w.height(at)) at = x; return at; };

test("swell: what falls in runs out to both sides, as fast as `waves` says, and goes flat", () => {
  const w = createSwell(200).splash(100, { wide: 4, deep: 0.8 });
  near(w.height(100), 0.8, 0.03, "a heap"); assert.equal(w.height(120), 0);
  run(w, 1);
  assert.ok(w.height(100) < 0.1, "gone from where it fell");
  near(crest(w, 100, 199) - 100, 56, 5, "28 rows a second are 56 characters"); near(100 - crest(w, 0, 100), 56, 5, "to the left as well");
  for (let x = 1; x < 100; x += 7) near(w.height(100 + x), w.height(100 - x), 1e-5, "the same both ways");
  assert.ok(!w.calm); run(w, 25); assert.ok(w.calm); run(w, 30); assert.equal(w.height(100), 0, "flat, and not nearly");
});

test("swell: much the same waves as four rows of the sheet it stands in for", () => {
  const o = { borders: "wrap", waves: 30, waveLife: 1.5, stirLife: 1 }, line = createSwell(192, o).splash(96, { wide: 5, deep: 0.8 }), sheet = createFluid(192, 4, { ...o, inks: 1, swirl: 0, viscosity: 0 }).splash(96, 2, { ink: -1, jets: 0, wide: 5, deep: 0.8 });
  for (let k = 0; k < 9; k++) { line.step(1 / 15); sheet.step(1 / 15); }
  const at = (g) => { let best = 96; for (let x = 96; x < 190; x += 2) if (g(x) > g(best)) best = x; return best; }, a = at((x) => line.height(x)), b = at((x) => sheet.height(x, 1));
  near(a, b, 14, "as far"); near(line.height(a), sheet.height(b, 1), 0.12, "as high");
});

test("swell: walls send it back, an open end lets it go, joined ends bring it round", () => {
  const after = (borders, s) => run(createSwell(100, { borders, waveLife: 100, stirLife: 100 }).splash(80, { deep: 0.8, wide: 3 }), s);
  assert.ok(after("walls", 0.75).height(80) > 0.2, "back from the wall, 20 characters off");
  assert.ok(Math.abs(after("open", 0.75).height(80)) < 0.03 && after("open", 6).calm);
  const round = after("wrap", 0.75);
  assert.ok(round.height(22) > 0.2, "past the end and in at the other"); near(round.height(122), round.height(22), 1e-9, "any x"); near(round.height(-78), round.height(22), 1e-9);
  // No water is made or lost, but for the waves dying away.
  for (const borders of ["walls", "wrap"]) { const sum = (w) => { let s = 0; for (let x = 1; x < 100; x += 2) s += w.height(x); return s; }, w = createSwell(100, { borders, waveLife: Infinity, stirLife: Infinity }).splash(30), was = sum(w); near(sum(run(w, 3)), was, 0.02, borders); }
});

test("swell: smooth between characters, and it says which way it leans and runs", () => {
  const w = run(createSwell(120).splash(60, { deep: 1 }), 0.3), c = crest(w, 60, 119);
  let far = 0; for (let x = 0; x < 119; x += 0.1) far = Math.max(far, Math.abs(w.height(x + 0.1) - w.height(x)));
  assert.ok(far < 0.03, `no jumps (${far})`);
  assert.ok(w.slope(c - 5) > 0 && w.slope(c + 5) < 0, "up to the crest and down again"); assert.ok(w.flow(c) > 1 && w.flow(120 - c) < -1, "with the wave");
  assert.equal(w.height(-50), w.height(0)); assert.equal(w.height(500), w.height(120));
});

test("swell: what goes along in it takes the water with it, and piles it up before it; deep below 0 draws it down", () => {
  const w = createSwell(120);
  for (let k = 0; k < 20; k++) { w.stir(30 + k, 31 + k, { dt: 1 / 30 }); w.step(1 / 30); }
  assert.ok(w.height(56) > 0.05 && w.height(36) < -0.02, `${w.height(56)} before, ${w.height(36)} behind`); assert.ok(w.flow(50) > 3);
  const ring = createSwell(80, { borders: "wrap" }).stir(78, 84, { dt: 0.1 }); assert.ok(ring.flow(1) > 5 && ring.flow(79) > 5, "across the join");
  assert.ok(createSwell(60).splash(30, { deep: -0.7 }).height(30) < -0.6);
  near(createSwell(60).splash(30, { deep: 90 }).height(30), 1.6, 1e-5);
});

test("swell: the same calls give the same water; nothing wild gets it out of bounds; mistakes say so", () => {
  const go = () => { const w = createSwell(90); for (let k = 0; k < 400; k++) { if (k % 9 === 0) w.splash((k * 7) % 90, { deep: 3, wide: 1 + (k % 5) }); if (k % 11 === 0) w.stir(k % 90, (k * 3) % 90, { dt: 0.001 }); w.step(k % 50 ? 1 / 30 : 9); } return Array.from({ length: 90 }, (_, x) => w.height(x)); };
  const a = go(); assert.deepEqual(go(), a); assert.ok(a.every((v) => v > -1.2001 && v < 1.6001));
  const w = createSwell(40), flat = w.step(NaN).step(-1).step(0); assert.equal(flat.ticks, 0); w.step(1); assert.equal(w.ticks, 1);
  for (const [f, say] of [[() => createSwell(3), /cols above 3/], [() => createSwell(40.5), /cols above 3/], [() => createSwell(40, { waves: "fast" }), /waves is a number/], [() => createSwell(40, { borders: "round" }), /borders is one of/], [() => w.splash("here"), /splash needs numbers/], [() => w.stir(1, NaN), /stir needs numbers/]]) assert.throws(f, say);
  assert.equal(w.set({ waves: 999, waveLife: undefined }).settings.waves, 120); assert.equal(w.settings.waveLife, 2.5);
  assert.equal(w.splash(20).clear().height(20), 0); assert.ok(w.calm); assert.equal(createSwell(41).cols, 41);
});

test("fluid: flow fills an object of yours, and still makes one for who gives none", () => {
  const w = createFluid(40, 20); w.stir(5, 5, 25, 12, { dt: 0.1 }); w.step(1 / 8);
  const mine = { x: 9, y: 9, own: 1 }, given = w.flow(15, 8, mine);
  assert.equal(given, mine); assert.equal(mine.own, 1); assert.deepEqual({ x: mine.x, y: mine.y }, w.flow(15, 8)); assert.notEqual(w.flow(15, 8), w.flow(15, 8)); assert.ok(Math.abs(mine.x) > 0.1);
});

test("fire: backs: a ramp behind the characters, by heat; null leaves the paper; without them as it was", () => {
  const f = createFire(40, 20, { sources: [{ x: 5, y: 19, width: 30 }] }), PAPER = 0xf4ecd8, B = [null, 0xf6b06a, 0xf49038, 0xffb830];
  const shot = (o) => { const g = createGrid(40, 20); g.clear(32, 0, PAPER); f.draw(g, { colors: REDS, ...o }); return g; }, plain = shot({}), backed = shot({ backs: B });
  assert.deepEqual([...backed.ch], [...plain.ch]); assert.deepEqual([...backed.fg], [...plain.fg]); assert.ok(plain.bg.every((c) => c === PAPER));
  let bare = 0, on = 0;
  for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) { const h = f.heat(x, y), v = Math.min(0.9999, (h - 0.08) / 0.92), want = h < 0.08 ? PAPER : B[Math.floor(v * 4)] ?? PAPER; assert.equal(backed.bg[y * 40 + x], want); if (want === PAPER) bare++; else on++; }
  assert.ok(bare > 100 && on > 100);
  assert.ok(shot({ backs: B, bg: 0x123456 }).bg.includes(0x123456), "the one colour, where they have none"); assert.deepEqual([...shot({ backs: null }).bg], [...plain.bg]);
  for (const bad of [[], 0xff0000]) assert.throws(() => shot({ backs: /** @type {any} */ (bad) }), /backs is a list like colors/);
  const flame = createFlame(30, 16, { x: 15, y: 12 }), g = createGrid(30, 16); g.clear(32, 0, PAPER); flame.draw(g, { colors: REDS, backs: B }); assert.ok(B.slice(1).every((c) => g.bg.includes(c)));
  const e = createElements(30, 16), q = createGrid(30, 16); e.paint("fuel", 3, 10, 25, 10); e.ignite(10, 10); for (let k = 0; k < 20; k++) e.step();
  e.draw(q, { water: REDS, fire: { colors: REDS, backs: B } }); assert.ok(q.bg.includes(B[2]), "through fried-elements as well");
});

const mean = (f, x, y, n = 200) => { let s = 0; for (let k = 0; k < n; k++) { f.tick(); s += f.lift(x, y); } return s / n; };
test("fire: lift: about 1 over a full flame, weaker the higher, gone at three flames and beside it, and it asks nothing of the fire", () => {
  const make = (o) => createFire(60, 40, { sources: [{ x: 20, y: 39, width: 20 }], height: 10, ...o }), f = make();
  near(mean(f, 30), 1, 0.2, "right over it");
  const up = [30, 25, 20, 15].map((y) => mean(f, 30, y)); for (let k = 1; k < 4; k++) assert.ok(up[k] < up[k - 1] - 0.1, up.join());
  assert.equal(mean(f, 30, 8), 0); assert.equal(mean(f, 5, 34), 0); assert.equal(f.lift(30, 60), 0, "under it"); assert.equal(f.lift(NaN, 30), 0); assert.equal(f.lift(30, NaN), 0); assert.ok(f.lift(30, -1) === 0 && f.lift(900, 20) === 0);
  assert.ok(mean(make({ sources: [{ x: 20, y: 39, width: 20, power: 0.4 }] }), 30) < 0.6, "a low fire lifts less"); assert.ok(mean(make({ sources: [{ x: 29, y: 39, width: 2 }] }), 30, 24) < 0.2, "a candle hardly");
  const blown = make({ wind: 1, sources: [{ x: 20, y: 39, width: 12 }] }); assert.ok(mean(blown, 38, 20) > mean(blown, 14, 20) + 0.1, "with the wind");
  assert.equal(f.clear().lift(30), 0); assert.equal(createFire(20, 10).lift(10), 0, "nothing burns"); f.resize(20, 10); f.tick(30); assert.ok(f.lift(10, 2) >= 0);
  // Asked or not, the fire burns the same.
  const a = make(), b = make(); for (let k = 0; k < 60; k++) { a.tick(); b.tick(); b.lift(k, 20); for (let x = 0; x < 60; x += 7) assert.equal(a.heat(x, 33), b.heat(x, 33)); }
});

test("fire and body: a ball of paper hangs in the hot air, a stone falls through it, and both fall when it is out", () => {
  const f = createFire(40, 30, { sources: [{ x: 10, y: 29, width: 20 }], height: 8 }), air = createBodies({ step: 1 / 120, ground: { height: () => 0 } });
  const paper = air.add({ x: 20, y: 14, mass: 0.05 }), stone = air.add({ x: 20, y: 14, mass: 5 }), hang = [];
  const go = (s) => { for (let k = 0; k < s * 120; k++) { if (k % 5 === 0) f.tick(); for (const b of air.list) b.forceY = 1.2 * f.lift(b.x, 29 - b.y); air.step(); hang.push(paper.y); } };
  go(8); const last = hang.slice(-360); assert.ok(Math.min(...last) > 4 && Math.max(...last) < 24, `${Math.min(...last)} to ${Math.max(...last)}`); assert.ok(stone.y < 1);
  f.setSources([]); go(14); assert.ok(paper.y < 1, "down with the fire");
});

test("fire and body: an endless push holds anything up, fading with the rise doesn't cure it, wind lets what is heavy fall, a push with an end lets all of them down", () => {
  const after = (mass, rule) => {
    const f = createFire(60, 40, { sources: [{ x: 20, y: 39, width: 20 }], height: 10, seed: 3 }), w = createBodies({ step: 1 / 120, ground: { height: () => 0 }, place: (x, y) => (rule === "wind" ? { windY: 14 * f.lift(x, 39 - y) } : null) }), b = w.add({ x: 30, y: 12, mass });
    for (let k = 0, over = 0; k < 20 * 120; k++) {
      if (k % 5 === 0) f.tick();
      const l = f.lift(b.x, 39 - b.y); over = l > 0 ? over + 1 / 120 : 0;
      b.forceY = rule === "wind" || (rule === "end" && over > 0.5) ? 0 : mass * 30 * l * (rule === "fades" ? Math.max(0, 1 - Math.max(0, b.vy) / 4) : 1);
      w.step();
    }
    return b.y;
  };
  for (const m of [0.05, 70]) { assert.ok(after(m, "push") > 5); assert.ok(after(m, "fades") > 5); assert.ok(after(m, "end") < 1, `${m} kg comes down`); }
  assert.ok(after(0.05, "wind") > 5, "paper hangs in it"); assert.ok(after(70, "wind") < 1, "a man doesn't");
});

// ---- the page (examples/swell-fire), run whole on canvases that aren't there

function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const canvas = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const view = canvas(), words = canvas();
  let ms = 0;
  const app = createApp({ view, words, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const px = (c, grid, x, y) => { const r = c.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / grid.cols, r.top + ((y + 0.5) * r.height) / grid.rows]; };
  return { app, view, words, px, run: (s) => { for (let i = 0; i < s * 60; i++) app.loop.tick((ms += 1000 / 60)); }, mouse: (c, props) => createMouse(props, { target: c, type: "touch" }) };
}
for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800]]) test(`swell page at ${w} x ${h}: all of it fits, a stone makes waves, the button takes the colours away`, () => {
  const p = page(w, h), { app } = p;
  p.run(0.5);
  for (const c of [p.view, p.words]) { const r = c.getBoundingClientRect(); assert.ok(r.left >= 0 && r.top >= 0 && r.left + r.width <= w && r.top + r.height <= h, "inside the screen"); }
  assert.ok(p.view.getBoundingClientRect().height <= p.words.getBoundingClientRect().top + 1);
  const text = gridText(app.text).replace(/\s+/g, " "); assert.ok(text.includes("drop a stone") && text.includes("paper ball."), text);
  const s = app.scene, tap = p.mouse(p.view, app.ptr.props), at = Math.floor(app.grid.cols * 0.7);
  tap.click(p.px(p.view, app.grid, at, s.shore + 1)); p.run(1.2); assert.ok(!s.swell.calm, "waves");
  const n = s.balls.length; tap.click(p.px(p.view, app.grid, 6, 3)); p.run(0.1); assert.equal(s.balls.length, n + 1);
  for (let k = 0; k < 20; k++) tap.click(p.px(p.view, app.grid, 6 + k, 3)); p.run(8); assert.ok(s.balls.length <= 12); assert.ok(s.raft.x >= 5 && s.raft.x <= app.grid.cols - 6);
  const backs = () => new Set([...app.grid.bg].filter((_, i) => i < s.shore * app.grid.cols)).size, on = backs(), q = findText(app.text, "colour behind");
  p.mouse(p.words, app.hand.props).click(p.px(p.words, app.text, q.x + 2, q.y)); p.run(0.1); assert.equal(s.colours, false); assert.ok(backs() < on);
});

test("swell page: a device that asks for less motion gets a still picture until it is touched", () => {
  const p = page(360, 740, { still: true }); p.run(0.3); const was = gridText(p.app.grid); p.run(1); assert.equal(gridText(p.app.grid), was); assert.ok(gridText(p.app.text).includes("less motion"));
  p.mouse(p.view, p.app.ptr.props).click(p.px(p.view, p.app.grid, 10, 5)); p.run(0.5); assert.notEqual(gridText(p.app.grid), was);
});
