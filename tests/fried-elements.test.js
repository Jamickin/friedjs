// fried-elements: fire, water, light and walls on one ground, checked by what they do to each other.
import test from "node:test";
import assert from "node:assert/strict";
import { createGrid } from "../addons/fried-grid.js";
import { createLighting } from "../addons/fried-light.js";
import { ELEMENT_FIELDS, ELEMENT_RULES, createElements } from "../addons/fried-elements.js";
import { toneOf } from "../addons/fried-look.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp } from "../examples/elements/app.js";

const W = 60, H = 30, at = (x, y) => y * W + x;
const run = (w, seconds) => { for (let i = 0; i < seconds * 10; i++) w.step(); return w; };
const count = (f, over = 0) => f.reduce((s, v) => s + (v > over ? 1 : 0), 0);
/** A trail of straw from one side to the other, alight at its left end. */
const trail = (opts) => { const w = createElements(W, H, opts); w.paint("fuel", 4, 20, 55, 20, { radius: 1 }); w.ignite(5, 20); return w; };

test("elements: fire runs along what burns, burns out and leaves ash; the same seed is the same fire", () => {
  const w = trail(), first = w.burning;
  assert.ok(first > 0);
  run(w, 3);
  assert.ok(w.burning > first, "it spreads");
  assert.equal(w.burn[at(50, 20)], 0, "but not all at once");
  run(w, 50);
  assert.equal(w.burning, 0);
  assert.equal(count(w.fuel), 0, "nothing left");
  assert.ok(w.ash[at(50, 20)] === 1);
  assert.equal(w.calm, true, "and then it rests");
  const a = run(trail({ seed: 9 }), 6), b = run(trail({ seed: 9 }), 6);
  assert.deepEqual(a.burn, b.burn);
  assert.notDeepEqual(run(trail({ seed: 10 }), 6).burn, a.burn);
});

test("elements: water puts fire out, and what it wet doesn't burn until it's dry", () => {
  const w = trail({ dry: 5 });
  run(w, 2);
  const burning = w.burning;
  w.pour(2, 20, 20, 20, { dt: 0.3, radius: 4 });
  let doused = 0;
  for (let i = 0; i < 20; i++) { w.step(); doused += w.happened.doused.length; }
  assert.equal(w.burning, 0, `all ${burning} are out`);
  assert.ok(doused > 0 && doused >= burning);
  assert.ok(w.fuel[at(8, 20)] > 0, "the straw is still there");
  assert.equal(w.ignite(8, 20), 0, "too wet to light");
  w.water.clear();
  run(w, 6);
  assert.equal(w.wet[at(8, 20)], 0);
  assert.ok(w.ignite(8, 20) > 0, "dry again");
});

test("elements: a spill across the trail stops the fire there, and it is dried from the side that burns", () => {
  const w = trail();
  w.paint("wet", 28, 17, 28, 23, { radius: 2 });
  const start = w.wet[at(25, 20)];
  let least = start;
  for (let i = 0; i < 300; i++) { w.step(); least = Math.min(least, w.wet[at(25, 20)]); }
  assert.equal(w.ash[at(20, 20)], 1, "it burnt up to the wet");
  assert.equal(count(w.burn.subarray(at(33, 20), at(56, 20))), 0);
  assert.ok(w.fuel[at(40, 20)] > 0.99, "and nothing beyond it caught");
  assert.ok(start - least > 30 / ELEMENT_RULES.dry * 0.5);
});

test("elements: a wall stops fire and water, however thin or slanted, and takes the light away behind it", () => {
  for (const [x0, x1] of [[30, 30], [22, 38], [40, 26]]) {
    const w = createElements(W, H);
    w.fuel.fill(1);
    w.paint("wall", x0, 0, x1, H - 1);
    w.ignite(3, 15);
    for (let i = 0; i < 300; i++) { if (i < 40) w.pour(4, 15, 14, 12, { dt: 0.1 }); w.step(); }
    let caught = 0, washed = 0;
    for (let y = 0; y < H; y++) for (let x = Math.round(x0 + ((x1 - x0) * y) / (H - 1)) + 2; x < W; x++) { if (w.fuel[at(x, y)] < 1) caught++; washed = Math.max(washed, w.water.ink(x, y), w.wet[at(x, y)]); }
    assert.equal(caught, 0, `no fire past ${x0}-${x1}`);
    assert.equal(washed, 0, `no water past ${x0}-${x1}`);
  }
  const w = createElements(W, H);
  w.addWick({ x: 20, y: 15 });
  const open = w.relight().lum[at(36, 15)];
  w.paint("wall", 28, 10, 28, 20, { to: 5 });
  const shaded = w.relight().lum[at(36, 15)];
  assert.ok(shaded < open * 0.5, `${shaded} against ${open}`);
  w.paint("wall", 28, 10, 28, 20, { to: 0 });
  assert.equal(w.relight().lum[at(36, 15)], open, "and gives it back");
});

test("elements: fire throws light, more the more of it burns; none when it is out", () => {
  const w = createElements(W, H, { flicker: 0 });
  const dark = w.relight({ ambient: 0 }).lum[at(10, 12)];
  assert.equal(dark, 0);
  w.paint("fuel", 4, 20, 30, 20, { radius: 1 });
  w.ignite(6, 20, 0.5);
  w.step();
  const small = w.relight({ ambient: 0 }).lum[at(10, 12)];
  run(w, 3);
  const big = w.relight({ ambient: 0 }).lum[at(10, 12)];
  assert.ok(small > 0 && big > small, `${small} then ${big}`);
  assert.ok(w.lights().length <= ELEMENT_RULES.lamps);
  run(w, 40);
  assert.equal(w.relight({ ambient: 0 }).lum[at(10, 12)], 0);
  // A lighting of your own takes the same lamps.
  const own = createElements(W, H, { lighting: false });
  own.addWick({ x: 10, y: 10 });
  assert.equal(own.lighting, null);
  assert.throws(() => own.relight(), /lights\(\)/);
  const L = createLighting(W, H);
  L.relight({ lights: own.lights() });
  assert.ok(L.kept.r[at(12, 10)] > 0);
});

test("elements: a wick burns on, goes out in water, and is lit again by fire beside it", () => {
  const w = createElements(W, H, { dry: 3, water: { halfLife: 1 } }), id = w.addWick({ x: 30, y: 15 });
  run(w, 30);
  assert.equal(w.wicks[0].lit, true, "it never runs out");
  assert.equal(w.burning, 0, "and with nothing beside it, lights nothing");
  let out = [];
  w.pour(30, 15);
  for (let i = 0; i < 20; i++) { w.step(); out = out.concat(w.happened.out); }
  assert.deepEqual(out, [id]);
  assert.equal(w.lights().length, 0);
  assert.equal(w.ignite(30, 15), 0, "too wet");
  run(w, 15);
  w.paint("fuel", 10, 15, 34, 15);
  w.ignite(11, 15);
  let lit = [];
  for (let i = 0; i < 200; i++) { w.step(); lit = lit.concat(w.happened.lit); }
  assert.deepEqual(lit, [id]);
  // Moved to dry straw, it lights that.
  w.paint("fuel", 40, 22, 55, 22);
  w.setWick(id, { x: 45, y: 23 });
  run(w, 3);
  assert.ok(w.burning > 0);
  w.setWick(id, { lit: false });
  assert.equal(w.wicks[0].lit, false);
  w.removeWick(id);
  assert.equal(w.wicks.length, 0);
  assert.throws(() => w.setWick(id, {}), /no wick 1/);
});

test("elements: draw is plain ASCII, lights the water, and leaves walls and bare ground to the page", () => {
  const w = trail();
  w.paint("wall", 30, 2, 30, 28);
  w.pour(40, 10, 48, 10, { dt: 0.2 });
  run(w, 2);
  const grid = createGrid(W, H), blues = [0x102030, 0x204060, 0x4080c0], reds = [0x400000, 0xc04000, 0xffc040];
  grid.clear("w", 0x123456);
  w.relight();
  w.draw(grid, { water: blues, fire: reds });
  assert.ok(grid.ch.every((c) => c >= 32 && c < 127));
  assert.ok(grid.fg[at(6, 20)] !== 0x123456, "the fire");
  assert.ok(grid.fg[at(44, 10)] !== 0x123456, "the water");
  assert.equal(grid.fg[at(30, 5)], 0x123456, "the wall");
  assert.equal(grid.fg[at(20, 3)], 0x123456, "the floor");
  assert.throws(() => w.draw(createGrid(9, 9), { water: blues, fire: reds }), /9 x 9/);
  assert.throws(() => w.draw(grid, { fire: reds }), /ramp/);
});

test("elements: rules are settings, kept in range; the clock steps it at its rate", () => {
  const w = createElements(W, H, { burn: 3, flicker: 9 });
  assert.equal(w.rules.burn, 3);
  assert.equal(w.rules.flicker, 1);
  w.set({ damp: 0.5, burn: undefined });
  assert.deepEqual([w.rules.damp, w.rules.burn], [0.5, 3]);
  assert.throws(() => w.set({ dry: "soon" }), /dry is a number/);
  assert.equal(w.update(5), 0);
  assert.equal(w.update(5.1), 1);
  assert.equal(w.update(5.15), 0);
  assert.equal(w.update(5.3), 2);
  assert.equal(w.update(60), 4, "a page that slept doesn't race to catch up");
  assert.equal(w.update(NaN), 0);
  const quick = trail({ burn: 1 }), slow = trail({ burn: 20 });
  run(quick, 4); run(slow, 4);
  assert.ok(count(quick.ash) > 0 && count(slow.ash) === 0);
});

test("elements: a ground with no water, cleared, and mistakes that say what is wrong", () => {
  const w = trail({ water: false });
  assert.equal(w.water, null);
  w.pour(5, 20); w.paint("wall", 20, 0, 20, 29); w.addWick({ x: 3, y: 3 });
  run(w, 2);
  assert.ok(w.burning > 0);
  w.clear();
  assert.ok(ELEMENT_FIELDS.every((f) => count(w[f]) === 0));
  assert.equal(w.calm, true);
  w.paint("fuel", 0, 0, 59, 29, { radius: 3 }); w.paint("fuel", 0, 0, 59, 29, { radius: 3, to: 0 });
  assert.equal(count(w.fuel), 0);
  assert.throws(() => createElements(3, 30), /whole cols and rows/);
  assert.throws(() => w.paint("oil", 1, 1), /wet, fuel, burn, ash, wall/);
  assert.throws(() => w.paint("wet", NaN, 1), /numbers/);
  assert.throws(() => w.addWick({ x: 1 }), /numbers/);
});

/** `many` fires (or torches) spread over a floor as big as a phone's, and where they are. */
function crowd(many, torches = false, opts = {}) {
  const c = 45, r = 60, w = createElements(c, r, { water: false, burn: 60, ...opts }), spots = [];
  const across = Math.ceil(Math.sqrt((many * c) / 2 / r)), down = Math.ceil(many / across);
  for (let k = 0; k < many; k++) {
    const x = Math.floor(((k % across) + 0.5) * (c / across)), y = Math.floor((Math.floor(k / across) + 0.5) * (r / down));
    spots.push([x, y]);
    if (torches) w.addWick({ x, y }); else { w.paint("fuel", x - 2, y, x + 2, y, { radius: 1 }); w.ignite(x, y); }
  }
  return { w, c, r, spots };
}

for (const many of [1, 4, 12, 30]) test(`elements: with ${many} fires, each lights the ground round it, and the light never leaps`, () => {
  const { w, c, r, spots } = crowd(many);
  let before = null;
  for (let step = 0; step < 60; step++) {
    w.step();
    const tones = Float32Array.from(w.relight().lum, toneOf);
    for (let i = 0; before && step > 5 && i < w.n; i++) if (!(w.burn[i] > 0)) assert.ok(Math.abs(tones[i] - before[i]) < 0.15, `step ${step}, ${i % c},${Math.floor(i / c)}: from ${before[i]} to ${tones[i]}`);
    before = tones;
  }
  const round = spots.map(([x, y]) => (before[Math.max(0, y - 3) * c + x] + before[Math.min(r - 1, y + 3) * c + x]) / 2), most = Math.max(...round);
  assert.ok(round.every((t) => t > most * 0.6 && t > 0.3), round.map((t) => t.toFixed(2)).join(" "));
});

test("elements: many torches don't wash the ground out, shadows stay, and one that stands alone is what it was", () => {
  const { w } = crowd(40, true);
  w.paint("wall", 10, 30, 34, 30, { to: 4 });
  const L = w.relight(), tones = [...L.lum].filter((_, i) => !w.wall[i]).map(toneOf).sort((a, b) => a - b);
  assert.ok(tones[Math.floor(tones.length * 0.95)] < 0.95, `${tones[Math.floor(tones.length * 0.95)]}`);
  assert.ok(tones[0] < tones[tones.length >> 1] * 0.85, "not all alike");
  const alone = createElements(W, H, { flicker: 0 });
  alone.addWick({ x: 10, y: 10, power: 1 }); alone.addWick({ x: 55, y: 10, reach: 8 });
  assert.deepEqual(alone.lights().map((q) => q.power), [0.9, 0.9]);
  // More light allowed, or less.
  const top = (bright) => { w.set({ bright }); return Math.max(...w.relight().lum); };
  assert.ok(top(3) > top(1.6) && top(1.6) > top(0.8));
});

test("elements: fire on one side of a wall is a lamp on that side alone, though the wall runs through one square", () => {
  const w = createElements(W, H, { flicker: 0, glow: 0 });
  w.paint("wall", 30, 0, 30, H - 1, { to: 6 });
  for (const x of [26, 34]) { w.paint("fuel", x, 14, x, 16); w.ignite(x, 15, 0); }
  w.step();
  const { lum } = w.relight({ ambient: 0 }), xs = w.lights().map((q) => q.x).sort((a, b) => a - b);
  assert.ok(xs.length === 2 && xs[0] < 30 && xs[1] > 31, xs.join());
  assert.ok(lum[at(24, 15)] > 0.1 && lum[at(36, 15)] > 0.1);
  // One of them out: its side is dark again.
  w.burn.fill(0, at(0, 0)); w.fuel[at(34, 15)] = w.fuel[at(34, 14)] = w.fuel[at(34, 16)] = 0; w.ignite(26, 15);
  const left = w.relight({ ambient: 0 }).lum;
  assert.ok(left[at(36, 15)] < left[at(24, 15)] * 0.3);
});

test("elements: however wide it burns, it is no more lamps than the rule says, and none at 0", () => {
  for (const [c, r] of [[45, 60], [160, 50], [240, 120]]) {
    const w = createElements(c, r, { water: false });
    w.fuel.fill(1); w.burn.fill(1); w.step();
    for (const lamps of [96, 10, 1]) { w.set({ lamps }); const n = w.lights().length; assert.ok(n > 0 && n <= lamps, `${c} x ${r}: ${n} for ${lamps}`); }
    w.set({ lamps: 96, shadows: 5 }); w.lights();
    assert.equal(w.lights().filter((q) => q.shadows).length, 5);
    w.set({ lamps: 0 });
    assert.equal(w.lights().length, 0);
  }
  // A maze has more nooks than squares: still not a lamp for each.
  const w = createElements(45, 60, { water: false });
  for (let i = 0; i < w.n; i++) if ((i % 45) % 2 || Math.floor(i / 45) % 2) w.wall[i] = 2; else w.fuel[i] = w.burn[i] = 1;
  w.step();
  assert.ok(w.burning > 600 && w.lights().length <= 96);
});

test("elements: a flame's light holds a while between jumps", () => {
  const changes = (hold) => { const w = createElements(W, H, { hold, flicker: 1 }); w.addWick({ x: 9, y: 9 }); let was = 0, k = 0; for (let i = 0; i < 60; i++) { w.step(); const p = w.lights()[0].power; if (p !== was) k++; was = p; } return k; };
  const quick = changes(1), slow = changes(6);
  assert.ok(quick > 40 && slow >= 5 && slow <= 11, `${quick}, ${slow}`);
});

// ---- the page (examples/elements), run whole on a canvas that isn't there

function page(w, h) {
  const style = {}, canvas = { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {} };
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  canvas.getContext = () => context;
  canvas.getBoundingClientRect = () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) });
  let size = { w, h, dpr: 1 }, ms = 0;
  const app = createApp({ canvas, size: () => size, loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: () => ({ width: 0, height: 0, getContext: () => context }) } });
  const mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" });
  const px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + (x + 0.5) * r.width / app.grid.cols, r.top + (y + 0.5) * r.height / app.grid.rows]; };
  const run = (s) => { for (let i = 0; i < s * 20; i++) app.loop.tick((ms += 50)); };
  const press = (name) => { const p = findText(app.grid, name); assert.ok(p, `"${name}" is on the screen:\n${gridText(app.grid)}`); mouse.click(px(p.x + 1, p.y)); run(0.1); };
  const drag = (a, b) => { mouse.down(0, px(...a)); for (let k = 1; k <= 8; k++) { mouse.move(px(a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8)); run(0.05); } mouse.up(0); run(0.1); };
  return { app, mouse, px, run, press, drag, resize: (a, b) => { size = { w: a, h: b, dpr: 1 }; app.fit(); run(0.1); } };
}

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360]]) test(`elements page at ${w} x ${h}: every tool does what it says, and all of it fits`, () => {
  const p = page(w, h), { app } = p;
  p.run(0.2);
  const { cols, rows } = app.grid;
  assert.ok(cols * 8 <= w && rows * 16 <= h, "nothing wider or taller than the screen");
  const text = gridText(app.grid);
  for (const word of ["water", "flame", "straw", "wall", "again"]) assert.ok(text.includes(word), word);
  assert.ok([...text].every((c) => c === "\n" || (c >= " " && c < "\x7f")), "ASCII alone");
  const world = app.scene.world, floor = app.scene.floor, mid = Math.floor((floor.y0 + floor.y1) / 2);
  assert.ok(world.burning > 0, "the flame");
  assert.ok(count(world.wet, 0.25) > 5, "the spill");
  assert.equal(app.scene.candle.lit, true, "the candle");
  // The candle goes with the finger, and its light with it.
  const c = app.scene.candle;
  p.drag([c.x, c.y], [4, floor.y0 + 4]);
  assert.ok(Math.abs(app.scene.candle.x - 4) <= 1 && Math.abs(app.scene.candle.y - floor.y0 - 4) <= 1);
  p.press("wall");
  p.drag([cols - 12, floor.y0 + 3], [cols - 4, floor.y0 + 3]);
  assert.ok(world.wall[(floor.y0 + 3) * cols + cols - 8] > 0);
  p.drag([cols - 12, floor.y0 + 3], [cols - 4, floor.y0 + 3]);
  assert.equal(world.wall[(floor.y0 + 3) * cols + cols - 8], 0, "drawn over again, it comes down");
  world.fuel.fill(0);
  p.press("straw");
  p.drag([cols - 12, floor.y0 + 2], [cols - 4, floor.y0 + 2]);
  assert.ok(world.fuel[(floor.y0 + 2) * cols + cols - 8] > 0);
  p.press("flame");
  p.mouse.click(p.px(cols - 11, floor.y0 + 2)); p.run(1);
  assert.ok(world.burning > 0);
  p.mouse.click(p.px(3, mid + 1)); p.run(0.1);
  assert.match(app.words, /Nothing to burn|Too wet/);
  p.press("water");
  p.drag([cols - 14, floor.y0 + 2], [cols - 3, floor.y0 + 2]);
  p.mouse.down(0, p.px(cols - 8, floor.y0 + 2)); p.run(1.5); p.mouse.up(0);
  p.run(1);
  assert.equal(world.burning, 0, "out");
  // A screen a little shorter keeps what was built; "again" sets it all up afresh.
  app.scene.world.paint("ash", 6, mid);
  p.resize(w, h - 48);
  assert.equal(app.grid.rows, rows - 3);
  assert.equal(app.scene.world.ash[mid * cols + 6], 1);
  p.press("again");
  assert.ok(app.scene.world.burning > 0);
});
