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

test("elements: a page at rest hears what is written into its fields", () => {
  for (const write of [(w) => { w.burn[at(20, 15)] = 1; }, (w) => { w.wet[at(20, 15)] = 1; }, (w) => { w.hot[at(20, 15)] = 1; }, (w) => w.paint("burn", 20, 15), (w) => w.paint("wet", 20, 15), (w) => w.warm(20, 15)]) {
    const w = createElements(W, H, { burn: 0.5, dry: 0.5 });
    w.paint("fuel", 18, 15, 22, 15);
    run(w, 1);
    assert.equal(w.calm, true, "it rests");
    write(w);
    assert.equal(w.calm, false, String(write));
    run(w, 20);
    assert.equal(w.calm, true, "and comes to rest again");
  }
  const w = createElements(W, H);
  w.fuel.fill(1); w.ash.fill(1); w.wall[3] = 2; w.dam[9] = 1; w.firebreak[7] = 1;
  assert.equal(w.calm, true, "what changes nothing by itself wakes nobody");
});

test("elements: warm ground isn't at rest until it has cooled, whoever warmed it, and one that waits for calm cools too", () => {
  const steps = (w) => { let k = 0; while (!w.calm && k < 200) { w.step(); k++; } return k; };
  const w = createElements(W, H);
  w.hot[at(20, 15)] = 0.5;
  const k = steps(w);
  assert.ok(k >= 19 && k <= 21, `a quarter a second: 2 seconds for a half (${k} steps)`);
  assert.equal(w.hot[at(20, 15)], 0);
  // What a fire that has gone out left warm: were it kept, the next one would run through it in no time.
  const f = createElements(W, H, { burn: 0.4, spread: 1 });
  f.paint("fuel", 10, 15, 14, 15); f.ignite(10, 15, 0);
  assert.ok(steps(f) < 200); assert.equal(count(f.hot), 0);
  // Weakly warmed by `warm`, and not again.
  const s = createElements(W, H);
  s.fuel.fill(1); s.warm(30, 15, { power: 0.5 });
  assert.equal(s.calm, false); steps(s); assert.ok(s.calm && count(s.hot) === 0 && s.burning === 0);
});

test("elements: warmed evenly, each character takes its own distance's time and no other, however ragged the ground", () => {
  const first = (o, spread = 2) => { const w = createElements(W, H, { ragged: 0.9, spread, burn: 1e6 }), at = new Float32Array(W * H); w.fuel.fill(1); for (let i = 1; i <= 80; i++) { w.warm(30, 15, { radius: 4, ...o }); w.step(); for (const c of w.happened.caught) at[c] = i; } return at; };
  const far = (i) => Math.hypot((i % W - 30) / 2, Math.floor(i / W) - 15);
  // (So slow a fire that what catches was lit by the warmth alone.)
  const even = first({ even: true, dt: 100 }, 1e3), ragged = first({ dt: 100 }, 1e3);
  const order = (at) => { let wrong = 0; for (let i = 0; i < W * H; i++) for (const j of [i + 1, i + W]) if (j < W * H && far(i) < 4 && far(j) < 4 && at[i] && at[j] && (far(i) - far(j)) * (at[i] - at[j]) < 0) wrong++; return wrong; };
  assert.equal(order(even), 0, "nearer is never later"); assert.ok(order(ragged) > 5);
  assert.ok(even[at(30, 15)] > 0 && even[at(28, 15)] === even[at(32, 15)] && even[at(30, 14)] === even[at(30, 16)]);
  // A weak one lights nothing, where the driest straw of a ragged ground would have caught.
  const weak = { power: 0.24, radius: 3 };
  assert.equal(count(first({ ...weak, even: true })), 0); assert.ok(count(first(weak)) > 0);
  assert.deepEqual(first({ even: false }), first({}));
});

test("elements: something hot warms the ground: the nearest catches first, none past its reach, and what is wet dries first", () => {
  const burnt = (o, before) => { const w = createElements(W, H, { ragged: 0, burn: 60, spread: 4 }); w.fuel.fill(1); before?.(w); const order = []; for (let i = 0; i < 60 && order.length < 40; i++) { w.warm(30, 15, o); w.step(); order.push(...w.happened.caught); } return { w, order }; };
  const far = (i, x = 30) => Math.hypot((i % W - x) / 2, Math.floor(i / W) - 15);
  const { order } = burnt({ radius: 3 });
  assert.equal(order[0], at(30, 15));
  assert.ok(order.slice(0, 5).every((i) => far(i) <= 1), order.slice(0, 5).map(far).join());
  // Too weak to outdo the cooling, it never lights a thing.
  assert.equal(burnt({ radius: 3, power: 0.2 }).order.length, 0);
  // A thing with a size of its own: all of it is as hot as its middle.
  const wide = burnt({ size: 2, radius: 1 }).order;
  assert.ok(wide.slice(0, 13).every((i) => far(i) <= 2) && wide.slice(0, 13).some((i) => far(i) === 2));
  const spot = createElements(W, H, { ragged: 0, spread: 1000 });
  spot.fuel.fill(1);
  for (let i = 0; i < 20; i++) spot.warm(30, 15, { radius: 2, dt: 100 }).step();
  assert.ok(spot.burning > 5);
  for (let i = 0; i < spot.n; i++) if (spot.burn[i] > 0) assert.ok(far(i) < 2.5, `${far(i)}`);
  // Wet, it takes longer; behind chalk or a wall it stays cold.
  const dry = createElements(W, H, { boil: 1, dry: 1e6 }), first = (w) => { for (let i = 1; i < 90; i++) { w.warm(30, 15).step(); if (w.happened.caught.includes(at(30, 15))) return i; } return Infinity; };
  const wetted = createElements(W, H, { boil: 1, dry: 1e6 });
  for (const w of [dry, wetted]) w.fuel.fill(1);
  wetted.wet.fill(1);
  const a = first(dry), b = first(wetted);
  assert.ok(b > a + 5 && b < 90, `${a} dry, ${b} wet`);
  for (const line of ["wall", "firebreak"]) { const { w } = burnt({ radius: 5 }, (q) => q.paint(line, 34, 0, 34, H - 1)); assert.ok(w.burn[at(33, 15)] > 0); for (let y = 0; y < H; y++) for (let x = 34; x < W; x++) assert.ok(!(w.burn[at(x, y)] > 0) && w.hot[at(x, y)] === 0, `${line} ${x},${y}`); }
  assert.throws(() => dry.warm(NaN, 2), /warm needs numbers/);
});

test("elements: warmth stops at a field of the page's own, straight, slanted or round, and flames run across it", () => {
  const ring = new Float32Array(W * H), line = new Uint8Array(W * H), slant = new Uint8Array(W * H);
  for (let a = 0; a < 300; a++) ring[at(Math.round(30 + 8 * Math.cos(a / 47)), Math.round(15 + 4 * Math.sin(a / 47)))] = 1;
  for (let y = 0; y < H; y++) { line[at(33, y)] = 1; slant[at(26 + Math.floor(y / 2), y)] = 1; }
  const beyond = { ring: (x, y) => ((x - 30) / 8) ** 2 + ((y - 15) / 4) ** 2 > 1.3, line: (x) => x > 33, slant: (x, y) => x > 26 + Math.floor(y / 2) };
  for (const [name, stop] of Object.entries({ ring, line, slant })) {
    // (So slow a fire that all that catches was lit by the warmth: a flame warms its neighbours by next to nothing.)
    const w = createElements(W, H, { spread: 1e4, burn: 1e6 });
    w.fuel.fill(1);
    for (let i = 0; i < 40; i++) { w.warm(30, 15, { radius: 9, dt: 1e4, stop }); w.step(); }
    let lit = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = at(x, y); if (w.burn[i] > 0) lit++; if (stop[i] || beyond[name](x, y)) assert.ok(w.burn[i] === 0 && w.hot[i] < 0.01, `${name}: ${x},${y}`); }
    assert.ok(lit > 20, `${name}: ${lit}`);
    // And a flame of its own crosses it.
    w.set({ spread: 0.1 }); run(w, 6);
    assert.ok([[45, 15], [30, 15]].every(([x, y]) => w.burn[at(x, y)] > 0) && w.burn[at(33, 15)] > 0, `${name}: the fire runs on`);
  }
  // Left out, none, or empty: one and the same. A wall still stops it beside a field that doesn't.
  const same = [{}, { stop: null }, { stop: new Uint8Array(W * H) }].map((o) => { const w = createElements(W, H); w.fuel.fill(1); w.paint("wall", 34, 0, 34, H - 1); for (let i = 0; i < 30; i++) { w.warm(30, 15, { radius: 4, ...o }); w.step(); } assert.ok(w.burning > 0 && w.fuel[at(36, 15)] === 1); return [w.burn, w.hot, w.fuel]; });
  assert.deepEqual(same[1], same[0]); assert.deepEqual(same[2], same[0]);
  assert.throws(() => createElements(W, H).warm(3, 3, { stop: [1, 2] }), /stop is one number for each character/);
});

test("elements: a firebreak stops flames and lets water by, a dam the other way round; neither throws a shadow", () => {
  for (const [line, fire, wash] of [["firebreak", false, true], ["dam", true, false]]) for (const [x0, x1] of [[30, 30], [22, 38]]) {
    const past = (f) => { let k = 0; for (let y = 0; y < H; y++) for (let x = Math.round(x0 + ((x1 - x0) * y) / (H - 1)) + 2; x < W; x++) if (f(x, y)) k++; return k; };
    const w = createElements(W, H, { spread: 0.3 });
    w.fuel.fill(1); w.paint(line, x0, 0, x1, H - 1); w.ignite(3, 15);
    run(w, 25);
    assert.equal(past((x, y) => w.fuel[at(x, y)] < 1) > 0, fire, `${line} ${x0}-${x1}: fire past it`);
    const q = createElements(W, H);
    q.paint(line, x0, 0, x1, H - 1);
    for (let i = 0; i < 80; i++) { if (i < 40) q.pour(6, 15, 18, 15, { dt: 0.1 }); q.step(); }
    assert.equal(past((x, y) => q.wet[at(x, y)] > 0) > 0, wash, `${line} ${x0}-${x1}: water past it`);
    if (line === "firebreak") assert.ok(q.wet[at(x0 + Math.round((x1 - x0) / 2), 15)] > 0, "and it gets wet itself");
  }
  const w = createElements(W, H, { flicker: 0 });
  w.addWick({ x: 20, y: 15 });
  const lum = Float32Array.from(w.relight().lum);
  w.paint("firebreak", 28, 10, 28, 20); w.paint("dam", 26, 10, 26, 20);
  assert.deepEqual(w.relight().lum, lum);
  // What already burns there goes out; a candle doesn't reach over it; and gone, it stops nothing.
  const c = createElements(W, H);
  c.fuel.fill(1); c.addWick({ x: 20, y: 15 });
  for (const x of [19, 21]) c.paint("firebreak", x, 0, x, H - 1);
  run(c, 6);
  assert.ok([17, 18, 22, 23].every((x) => c.fuel[at(x, 15)] === 1) && c.fuel[at(20, 14)] < 1);
  c.firebreak.fill(0); c.fuel.fill(1);
  run(c, 6);
  assert.ok(c.fuel[at(23, 15)] < 1);
  // Laid and taken away, a dam leaves water that runs as if it had never been.
  const p = createElements(W, H), q = createElements(W, H);
  p.paint("dam", 30, 0, 30, H - 1); p.step(); p.paint("dam", 30, 0, 30, H - 1, { to: 0 });
  q.step();
  for (const k of [p, q]) { k.pour(26, 15, 34, 15, { dt: 0.2 }); run(k, 1); }
  assert.deepEqual(p.wet, q.wet);
});

test("elements: a rag takes the water and the wet it left, there and nowhere else", () => {
  const make = () => { const w = createElements(W, H, { dry: 1e6 }); w.wet.fill(1); for (const y of [8, 15, 22]) w.pour(6, y, 54, y, { dt: 5, radius: 3 }); return w; };
  const w = make(), same = make(), ink = same.water.ink(30, 15);
  assert.ok(ink > 0.5);
  w.wipe(10, 15.5, 50, 15.5, { radius: 1 });
  assert.equal(w.water.ink(30, 15), 0); assert.equal(w.wet[at(30, 15)], 0);
  for (const y of [8, 13, 22]) { assert.equal(w.water.ink(30, y), same.water.ink(30, y)); assert.equal(w.wet[at(30, y)], 1); }
  const half = make().wipe(10, 15.5, 50, 15.5, { radius: 1, amount: 0.5 });
  assert.ok(Math.abs(half.water.ink(30, 15) - ink / 2) < 1e-6); assert.equal(half.wet[at(30, 15)], 0.5);
  const walled = make();
  walled.paint("wall", 0, 15, W - 1, 15).wipe(10, 14, 50, 14, { radius: 3 });
  assert.ok(walled.wet[at(30, 13)] === 0 && walled.wet[at(30, 16)] === 1 && walled.water.ink(30, 16) > 0, "not through a wall");
  createElements(W, H, { water: false }).wipe(3, 3);
  assert.throws(() => w.wipe(1, "x"), /wipe needs numbers/);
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
