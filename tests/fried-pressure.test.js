// fried-pressure: what the air does after a blast. That it pulls back as measured ones do, goes slower without getting weaker, and changes nothing where it isn't used.
import test from "node:test";
import assert from "node:assert/strict";
import { createBodies } from "../addons/fried-body.js";
import { createBlasts } from "../addons/fried-blast.js";
import { createSolids } from "../addons/fried-solid.js";
import { createPressure, PRESSURE } from "../addons/fried-pressure.js";

const near = (a, b, by, what = "") => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const space = (o) => createBodies({ gravity: 0, air: 0, ground: false, ...o });
const go = (w, q, a, s, each) => { for (let i = 0; i < Math.round(s / w.stepTime); i++) { w.step(); w.meetAll(); q.step(); a?.step(); each?.(i * w.stepTime); } };
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** So heavy that it stays where it is: the push and the pull it gets, in N·s for a m². */
function felt(far, o = {}, blast = {}, step = 1 / 120) { const w = space({ step }), q = createBlasts(w, { up: 0, twirl: 0 }), a = createPressure(w, q, o), m = 2, b = w.add({ x: far + 0.1, radius: 0.1, mass: m }), area = Math.PI * 0.01; let out = 0, back = 0; const shove = w.shove; w.shove = (c, x, y) => { if (x > 0) out += x / area; else back -= x / area; return shove.call(w, c, x * 1e-3, y); }; q.set({ reach: 1000, speed: a.speed, ...blast }); go(w, q, a, 2.5); return { out, back, b }; }

test("the pull is a small part of the push close by and nearly all of it far off, as it was measured", () => {
  // (0.3 kg of TNT, 4, 6, 8 and 10 m off: 52.8, 39.9, 31.1 and 27.7 kPa·ms: Rigby and others, 2014. A kilogram's push at 1 m is 600, and its size goes by the square root of the power)
  const power = 600 * 0.3 ** (2 / 3); for (const [far, was] of [[4, 52.8], [6, 39.9], [8, 31.1], [10, 27.7]]) { const { back } = felt(far, {}, { power }); near(back, was, was * 0.17, `${far} m`); }
  const close = felt(0.6), off = felt(12); assert.ok(close.back < 0.35 * close.out && off.back > 0.8 * off.out && off.back < off.out, `${close.back / close.out} ${off.back / off.out}`);
});

test("slower, it is as strong: the same numbers, later and for longer, and the pull alone gets heavier", () => {
  const top = (slow) => { const w = space(), q = createBlasts(w), a = createPressure(w, q, { slow, pull: 1, long: 1 }); q.set({ speed: a.speed }); let high = 0, low = 0, at = 0, until = 0; for (let i = 0; i < 60000; i++) { q.step(1e-4); a.step(1e-4); const p = a.at(5, 0); if (p > high) { high = p; at = i * 1e-4; } if (p < low) low = p; if (p) until = i * 1e-4; } return { high, low, at, long: until - at }; };
  const life = top(0), slow = top(1); near(slow.high, life.high, life.high * 0.03); near(slow.low, life.low, 0.1); near(life.at, 5 / 340, 1e-3); near(slow.at, 5 / 20, 1e-3); near(slow.long / life.long, 17, 0.5); assert.ok(life.long < 0.02 && life.high > 40 && life.high < 80 && life.low < -8 && life.low > -20, JSON.stringify(life));
  near(felt(5, { slow: 1, pull: 1, long: 1 }).back, felt(5).back, 0.5, "and it pulls as much in all"); near(felt(5, { slow: 1 }).back / felt(5).back, PRESSURE.slow.pull, 0.01); near(felt(5, { slow: 0.4, pull: 0 }).back, 0, 0); near(felt(5, {}, {}, 1 / 30).back, felt(5, {}, {}, 1 / 480).back, 0.01, "whatever the step");
  const a = createPressure(space(), createBlasts(space())); near(a.speed, 340, 1e-9); a.slow = 1; near(a.speed, 20, 1e-9); a.slow = 0.5; near(a.speed, Math.sqrt(340 * 20), 1e-9, "even steps for the eye"); assert.equal(createPressure(space(), createBlasts(space()), { slow: 1, speed: 77 }).speed, 77);
});

test("thrown off and drawn back: a crate comes to lie nearer, slow and heavy it is dragged back, and what is light doesn't shoot through", () => {
  const way = (slow, on, o) => { const w = createBodies(), q = createBlasts(w), a = createPressure(w, q, { slow }), b = w.add({ x: 5, y: 0.38, radius: 0.38, mass: 25, bounce: 0.15, roll: 0.2, sides: 4, ...o }); q.set({ y: 0.3, power: 1800, reach: 14, speed: a.speed }); let top = 0, back = 0; go(w, q, on ? a : null, 5, () => { top = Math.max(top, b.x); back = Math.min(back, b.vx); }); return { top, end: b.x, back }; };
  for (const slow of [0, 0.5, 1]) { const off = way(slow, false), on = way(slow, true); assert.ok(on.top > 5.2 && on.end < off.end - 2, `${slow}: ${on.end} ${off.end}`); } const heavy = way(1, true); assert.ok(heavy.back < -2 && heavy.end < heavy.top - 1, JSON.stringify(heavy)); const ball = way(1, true, { radius: 0.24, mass: 0.6 }); assert.ok(ball.back < -5 && ball.back > -PRESSURE.slow.speed, JSON.stringify(ball));
});

test("the wind goes out and comes back, the camera sways with it, and the ears are dull and clear again", () => {
  const w = space(), q = createBlasts(w), a = createPressure(w, q, { slow: 0.7, back: 2 }), out = {}; q.set({ x: 2, power: 1800, speed: a.speed }); let out1 = 0, in1 = 0, left = 0, sways = [0, 0], dull = 0, when = 0; go(w, q, a, 1.5, (t) => { const v = a.wind(6, 0, out); assert.equal(v, out); out1 = Math.max(out1, v.x); in1 = Math.min(in1, v.x); left = Math.min(left, a.wind(-2, 0).x); const s = a.sway(6, 0); sways = [Math.min(sways[0], s.x), Math.max(sways[1], s.x)]; assert.ok(Math.hypot(s.x, s.y) <= 1 + 1e-9); const d = a.ears(6, 0); if (d > dull) { dull = d; when = t; } });
  assert.ok(out1 > 5 && in1 < -2 && in1 > -out1, `${out1} ${in1}`); near(left, -out1, out1 * 0.1, "and on the other side the other way"); assert.ok(sways[1] > 0.4 && sways[0] < -0.4, `${sways}`); assert.ok(dull > 0.7, `${dull}`); near(when, 4 / a.speed, 0.02); assert.ok(a.ears(6, 0) < 0.5 * dull); go(w, q, a, 1, () => a.ears(6, 0)); assert.equal(a.ears(6, 0), 0);
  assert.equal(a.list.length, 0, "over and forgotten"); assert.deepEqual([a.at(3, 0), a.wind(3, 0).x, a.sway(3, 0).x], [0, 0, 0]); q.set({ power: 20 }); let soft = 0; go(w, q, a, 1, () => { soft = Math.max(soft, a.ears(6, 0)); }); assert.equal(soft, 0, "a little one leaves them alone");
  const b = createPressure(w, q, { pull: 50 }); q.set({ power: 1e4 }); let low = 0; go(w, q, b, 1, () => { low = Math.min(low, b.at(9, 0)); }); assert.ok(low === -100, "there is no less than no air: " + low);
});

test("where it isn't used nothing changes, and a wave that pulls nothing leaves all as it was, to the last bit", () => {
  const path = (o, slow) => { const w = createBodies({ rest: 0.5 }), q = createBlasts(w, { seed: 4 }), a = o && createPressure(w, q, o), rnd = dice(9), out = []; for (let i = 0; i < 14; i++) q.arm(w.add({ x: 12 * rnd(), y: 1 + 3 * rnd(), mass: 5 + 40 * rnd() }), i % 3 ? null : { speed: slow }); q.set({ x: 6, wait: 1, speed: slow }); go(w, q, a, 4); for (const b of w.list) out.push(b.x, b.y, b.vx, b.angle); return out; };
  assert.deepEqual(path({ pull: 0 }, 60), path(null, 60)); assert.deepEqual(path({ slow: 1 }, 60), path({ slow: 1 }, 60)); assert.notDeepEqual(path({ slow: 1 }, 60), path(null, 60));
  const w = createBodies({ rest: 0.5 }), q = createBlasts(w), a = createPressure(w, q), b = w.add({ x: 3, y: 0.5 }); go(w, q, a, 2); assert.ok(b.asleep, "what sleeps sleeps on"); assert.equal(a.step(), 0);
});

test("things with corners are pulled by what they turn to it, held ones and what stands behind something aren't", () => {
  const w = createSolids({ gravity: 0 }), q = createBlasts(w, { up: 0, twirl: 0 }), a = createPressure(w, q, { slow: 1, shields: (x0, y0, x1) => (x1 < -1 ? 0 : 1) }), slab = (x, y, wide, high, o) => w.add({ x, y, w: wide, h: high, density: 400, ...o }), tall = slab(5, 0, 0.5, 2), thin = slab(0, 5, 0.5, 2), held = slab(0, -5, 1, 1, { held: true }), behind = slab(-5, 0, 0.5, 2);
  const got = new Map(), shove = w.shove; let n = 0; q.set({ speed: a.speed, reach: 30 }); for (let i = 0; i < 240; i++) { w.step(); q.step(); w.shove = (b, x, y, ...at) => { got.set(b, (got.get(b) ?? 0) + Math.hypot(x, y)); return shove.call(w, b, x, y, ...at); }; n += a.step(); w.shove = shove; }
  assert.ok(n > 30 && got.size === 2, `${n} ${got.size}`); assert.ok(got.get(tall) > 2.5 * got.get(thin) && got.get(thin) > 0, `${got.get(tall)} ${got.get(thin)}`); assert.equal(held.y, -5); assert.ok(-behind.vx > tall.vx + 1, `${behind.vx} ${tall.vx}`);
});

test("whatever it is given, everything stays a number and every wave comes to an end", () => {
  const rnd = dice(5), odd = () => [NaN, Infinity, -5, "x", undefined, 0, 1e300, rnd() * 100][Math.floor(rnd() * 8)]; for (let k = 0; k < 250; k++) {
    const w = createBodies({ view: rnd() < 0.3 ? "top" : "side" }), q = createBlasts(w), a = createPressure(w, q, { slow: odd(), speed: rnd() < 0.5 ? undefined : odd(), pull: odd(), long: rnd() < 0.7 ? undefined : rnd() * 3, back: odd(), shields: () => odd() }); for (let i = 0; i < 6; i++) { const b = w.add({ x: rnd() * 10, y: rnd() * 5, mass: 10 ** (rnd() * 6 - 3), radius: 10 ** (rnd() * 4 - 2) }); if (rnd() < 0.3) b.mass = odd(); if (rnd() < 0.3) b.radius = odd(); }
    q.set({ x: odd(), y: odd(), power: odd(), reach: rnd() * 30, speed: 50 + rnd() * 300, near: odd() }); q.set({ x: 3, speed: 1e9 }); go(w, q, a, 0.6, () => { for (const v of [a.at(3, 1), a.wind(3, 1).x, a.sway(1, 1).y, a.ears(4, 1), a.at(NaN, 0) * 0 || 0]) assert.ok(Number.isFinite(v), `${k}: ${v}`); }); go(w, q, a, 3.5); for (const b of w.list) for (const key of ["x", "y", "vx", "vy"]) assert.ok(Number.isFinite(b[key]), `${k}: ${key} is ${b[key]}`); assert.ok(a.list.length <= 1, `${a.list.length}`);
  }
  const w = space(), q = createBlasts(w), a = createPressure(w, q, { max: 4 }); for (let i = 0; i < 30; i++) q.set({ x: i, speed: 50 }); go(w, q, a, 0.05); assert.equal(a.list.length, 4, "no more than it was told, and none of the old ones comes back"); a.clear(); go(w, q, a, 0.05); assert.equal(a.list.length, 0); q.set({ speed: 1e9 }); go(w, q, a, 1 / 120); assert.equal(a.list.length, 1, "over within one step, it still has its pull");
});

test("mistakes are told", () => {
  const w = space(), q = createBlasts(w); assert.throws(() => createPressure(/** @type {any} */ (null), q), /first the bodies/); assert.throws(() => createPressure(w, /** @type {any} */ (w)), /then the blasts/); assert.throws(() => createPressure(w, q, /** @type {any} */ ({ slowly: 1 })), /it has no slowly; it has slow, speed/);
});
