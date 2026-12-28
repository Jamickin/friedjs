// fried-body: things with weight. What it promises is measured against what a school book gives, and pushed far past anything sensible.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BODY, createBodies, slowed } from "../addons/fried-body.js";
import { createLoop } from "../addons/fried-loop.js";

const near = (a, b, by, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, wanted ${b} within ${by}`);
const run = (w, seconds) => { for (let i = Math.round(seconds / w.stepTime); i > 0; i--) w.step(); };
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const HILLS = { hills: (x) => Math.sin(x / 7) * 3 + Math.sin(x / 2.3) * 0.4, steps: (x) => (Math.floor(x / 9) % 2) * 2, cliff: (x) => (x % 200 > 150 ? -40 : 0), sharp: (x) => Math.sin(x * 3) * 0.5 };

test("falling, bouncing, sliding, rolling and the speed it falls at in the end are the book's", () => {
  let w = createBodies({ air: 0 }), b = w.add({ y: 10.5, bounce: 0.7 }); while (!b.landed) w.step();
  near(b.landed, Math.sqrt(2 * 9.81 * 10), 1e-9, "lands at"); let top = 0; while (b.landed || b.vy > 0) { w.step(); top = Math.max(top, b.y); } near(top - 0.5, 4.9, 1e-3, "comes up to");
  w = createBodies({ air: 0 }); b = w.add({ y: 0.5, vx: 10, grip: 0.5, roll: 0, rim: Infinity }); run(w, 4); near(b.x, 100 / (2 * 0.5 * 9.81), 1e-3, "slides"); assert.equal(b.vx, 0); assert.equal(b.spin, 0);
  w = createBodies({ air: 0, ground: { height: (x) => -0.3 * x } }); b = w.add({ y: 0.5, grip: 1, roll: 0, bounce: 0 }); run(w, 2); near(Math.hypot(b.vx, b.vy), (2 * 9.81 * 0.3) / Math.sqrt(1.09) / 1.4, 1e-9, "rolls down at"); near(b.slip, 0, 1e-9);
  w = createBodies({ air: 0, ground: { height: (x) => -0.3 * x } }); b = w.add({ y: 0.5, grip: 0.4, rim: Infinity, bounce: 0 }); run(w, 5); near(b.x, 0, 1e-3, "stands on a slope that its grip can bear"); b.grip = 0.2; run(w, 1); assert.ok(b.x > 0.3, "and slides once it can't");
  w = createBodies({ ground: false }); b = w.add({ mass: 4 }); run(w, 60); near(-b.vy, Math.sqrt((4 * 9.81) / (0.6 * 0.47 * Math.PI * 0.25)), 0.1, "ends up falling at");
});

test("the taxi's grip and weight, written on this, are the taxi's own numbers", () => {
  // His Joburg taxi's rules for brakes, tyres and hills, in its own words (areyeng, car.js, 28 Dec 2026).
  const taxi = (c, people, brake, slope, under, dt) => {
    const G = 9.81, m = 2140 + 70 * people, mu = 0.86 * (1 - (0.13 * people) / 15) * under.grip, cos = Math.cos(c.heading), sin = Math.sin(c.heading), [gx, gy] = slope;
    let along = c.vx * cos + c.vy * sin, across = c.vx * sin - c.vy * cos; along += -G * (gx * cos + gy * sin) * dt;
    const slow = ((0.013 * under.roll * m * G + 0.4 * along * along + Math.min(mu * m * G, brake)) / m) * dt; along = Math.abs(along) <= slow ? 0 : along - Math.sign(along) * slow;
    across += -G * (gx * sin - gy * cos) * dt; const hold = mu * G * 1.5 * dt; across = Math.abs(across) <= hold ? 0 : across - Math.sign(across) * hold;
    c.vx = along * cos + across * sin; c.vy = along * sin - across * cos; c.heading -= c.yaw * dt; c.x += c.vx * dt; c.y += c.vy * dt;
  };
  const rnd = dice(5), tar = { grip: 1, roll: 1 }, wet = { grip: 0.55, roll: 1.3 }; let slid = 0, far = 0;
  for (const people of [0, 8, 15]) for (let k = 0; k < 12; k++) {
    const slope = [(rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16], surface = (x) => (Math.floor(x / 60) % 2 ? wet : tar), v = 8 + rnd() * 25, w = createBodies({ view: "top", ground: { slope: () => slope, surface } });
    const c = { x: 0, y: 0, vx: v, vy: 0, heading: 0, yaw: 0 }, b = w.add({ vx: v, wheels: true, mass: 2140 + 70 * people, grip: 0.86 * (1 - (0.13 * people) / 15), side: 1.5, roll: 0.013, radius: 2, drag: 0.4 / (0.6 * Math.PI * 4) });
    for (let i = 0; i < 120 * 20; i++) {
      if (i % 40 === 0) { c.yaw = (rnd() - 0.5) * 3; b.brake = rnd() < 0.3 ? rnd() * 30000 : 0; b.spin = -c.yaw; }
      taxi(c, people, b.brake, slope, surface(c.x), 1 / 120); w.step(); slid = Math.max(slid, b.slip); far = Math.max(far, Math.hypot(b.x - c.x, b.y - c.y), Math.hypot(b.vx - c.vx, b.vy - c.vy));
    }
  }
  assert.ok(far < 1e-8, `they part by ${far}`); assert.ok(slid > 3, "and it did slide");
});

test("the same start and the same calls give the same path, whatever the frame rate", () => {
  const go = (fps) => {
    const w = createBodies({ ground: { height: HILLS.hills } }), b = w.add({ y: 6, soft: 1, curl: 0.5 }); w.hit(b, { mass: 2 }, { speed: 30, dirX: 1, dirY: 1, faceX: 1, faceY: 0.6 }); let n = 0, told = "";
    const loop = createLoop({ step: w.stepTime, maxSteps: 10, update() { if (n === 200) w.shove(b, 3, 6); if (n === 600) b.bounce = 0.9; w.step(); if (++n === 1500) told = JSON.stringify(b); } });
    for (let ms = 0, k = 0; !told; k++) { loop.tick(ms); ms += (1000 / fps) * (1 + 0.3 * Math.sin(k)); } return told;
  };
  const one = go(60); for (const fps of [20, 30, 90, 144]) assert.equal(go(fps), one, `${fps} a second`);
  const w = createBodies({ ground: { height: HILLS.hills } }), b = w.add({ y: 6, vx: 9, soft: 1 }); run(w, 1); const c = createBodies({ ground: { height: HILLS.hills } }), d = c.add(JSON.parse(JSON.stringify(b))); run(w, 3); run(c, 3); assert.deepEqual(d, b, "put away and taken out again it goes on as it would have");
});

test("nothing gains energy: not in an hour of perfect bounces, not over hills, not on a trampoline", () => {
  let w = createBodies({ air: 0 }), b = w.add({ y: 5, bounce: 1, grip: 0 }), E = w.energy(b), most = 0; for (let i = 0; i < 120 * 3600; i++) { w.step(); most = Math.max(most, w.energy(b) / E); }
  assert.ok(most <= 1 + 1e-12); near(w.energy(b) / E, 1, 1e-9, "and loses none either");
  w = createBodies({ air: 0, ground: { height: (x) => (x * x) / 10 } }); b = w.add({ x: 6, y: 4.1, bounce: 0, grip: 0, roll: 0 }); run(w, 1); E = w.energy(b); run(w, 300); assert.ok(w.energy(b) <= E * (1 + 1e-12)); near(w.energy(b) / E, 1, 1e-6, "to and fro in a bowl");
  const rnd = dice(9);
  for (const [name, height] of Object.entries(HILLS)) for (let k = 0; k < 60; k++) {
    const on = { bounce: rnd() * 3, grip: rnd() * 2, stick: rnd() < 0.3 ? rnd() * 3 : 0 }; w = createBodies({ air: 0, ground: { height, surface: () => on } });
    b = w.add({ x: rnd() * 30, y: 6, vx: (rnd() - 0.5) * 2000, vy: -rnd() * 2000, bounce: rnd(), grip: rnd() * 2, stick: rnd(), radius: 0.1 + rnd(), rim: rnd() < 0.3 ? Infinity : 0.4, spin: (rnd() - 0.5) * 200 }); let e = w.energy(b);
    for (let i = 0; i < 900; i++) { w.step(); const now = w.energy(b) - b.owed; assert.ok(now - e <= 1e-9 * Math.max(1, Math.abs(e)), `${name} ${k}, step ${i}: from ${e} to ${now}`); e = now; assert.ok(b.y - b.radius - height(b.x) >= -1e-9 * Math.max(1, Math.abs(b.y)), `${name}: in the ground`); }
  }
});

test("no property, surface, place or bat breaks it, whatever is written into it, and nothing ends up in the ground", () => {
  const rnd = dice(77), wild = () => [NaN, Infinity, -Infinity, 0, -1, 1e300, -1e300, 1e-300, undefined, null, "x", 1, 0.5, 1e4, 1e6, rnd(), rnd() * 100][Math.floor(rnd() * 17)], names = Object.keys(BODY), any = (list) => list[Math.floor(rnd() * list.length)];
  for (let k = 0; k < 500; k++) {
    const view = rnd() < 0.7 ? "side" : "top", height = any([undefined, (x) => Math.sin(x) * 2, HILLS.steps, HILLS.sharp, (x) => (x > 50 ? -Infinity : x * 0.3), (x) => Math.abs(x) * 5]), on = {}, spot = {}, slope = [0, 0];
    const w = createBodies({ view, ground: view === "side" ? { height, surface: () => on } : { slope: () => slope, surface: () => on }, place: () => spot }), b = w.add({ x: rnd() * 20, y: 3 + rnd() * 20 });
    for (let i = 0; i < 300; i++) {
      if (rnd() < 0.1) b[any(names)] = wild(); if (rnd() < 0.05) b[any(["x", "y", "vx", "vy", "angle", "spin"])] = wild(); if (rnd() < 0.05) slope[0] = wild();
      if (rnd() < 0.05) on[any(["bounce", "grip", "roll", "stick", "vx"])] = wild(); if (rnd() < 0.05) spot[any(["gravity", "air", "windX", "windY"])] = wild(); if (rnd() < 0.03) b.held = !b.held; if (rnd() < 0.03) b.wheels = !b.wheels;
      if (rnd() < 0.05) w.hit(b, { mass: wild(), length: wild(), sweet: wild(), bounce: wild(), grip: wild() }, { speed: wild(), at: wild(), dirX: wild(), dirY: wild(), faceX: wild(), faceY: wild() });
      if (rnd() < 0.05) w.shove(b, wild(), wild()); if (rnd() < 0.03) w.strike(b, { x: wild(), y: wild(), nx: wild(), ny: wild(), vx: wild(), vy: wild(), mass: wild(), left: wild() }, { bounce: wild(), stick: wild() });
      if (rnd() < 0.02) { const c = w.split(b, { share: wild(), apart: wild(), dirX: wild(), dirY: wild() }); if (rnd() < 0.7) w.join(b, c); else w.remove(c); }
      w.step(); const seen = w.at(b, wild());
      for (const key of ["x", "y", "vx", "vy", "angle", "spin", "landed", "slip", "wide", "tall", "slant", "flat", "flatV", "skew", "skewV", "owed"]) assert.ok(Number.isFinite(b[key]), `${view} ${k}, step ${i}: ${key} is ${b[key]}`);
      for (const key in seen) assert.ok(Number.isFinite(seen[key]), key); assert.ok(b.wide >= 0.5 && b.wide <= 2);
      if (view === "side" && !b.held) { const r = Number.isFinite(b.radius) || Math.abs(b.radius) === Infinity ? Math.min(1e4, Math.max(0.001, b.radius)) : 0.5; assert.ok(b.y - r - (height ? height(b.x) : 0) >= -1e-6 * Math.max(1, Math.abs(b.y)), `step ${i}: in the ground`); }
    }
  }
});

test("surfaces: bounce, grip and stickiness multiply the body's own, a belt carries it along, and the game gets its own object back", () => {
  const ice = { grip: 0.1, id: "ice" }, felt = { grip: 2, bounce: 0, id: "felt" }, tramp = { bounce: 9 }, go = (on, o) => { const w = createBodies({ air: 0, ground: { surface: () => on } }), b = w.add({ y: 3.5, vx: 5, rim: Infinity, ...o }); while (!b.landed) w.step(); return { w, b }; };
  let { w, b } = go(ice, {}); assert.equal(b.surface, ice); assert.ok(b.vx > 4); assert.ok(go(felt, {}).b.vx < 1); assert.equal(go(felt, {}).b.on, true);
  ({ b } = go(tramp, { bounce: 0.3 })); near(b.vy, b.landed, 0.1, "all of it comes back, and no more");
  const glue = { stick: 2 }; ({ b } = go(glue, { bounce: 0.5, stick: 2.5, grip: 0 })); assert.equal(b.on, true, "slower than what sticks: it stays"); ({ b } = go(glue, { bounce: 0.5, stick: 1, grip: 0 })); near(Math.hypot(b.vy), Math.sqrt((b.landed * 0.5) ** 2 - 4), 0.1, "faster: it gets away with less");
  w = createBodies({ ground: { surface: () => ({ vx: 3 }) } }); b = w.add({ y: 0.5, rim: Infinity }); run(w, 4); near(b.vx, 3, 0.05, "on a belt");
});

test("it sticks to a wall and to a ceiling while it can bear its weight, and comes off when kicked or when the stickiness goes", () => {
  let w = createBodies({ air: 0, ground: { height: (x) => (x > 5 ? 6 : 0) } }), b = w.add({ y: 2, vx: 9, vy: 3, stick: 9, grip: 1.5, soft: 1 }); run(w, 1); const y = b.y; assert.ok(b.on && y > 1.5); near(b.x, 5, 1e-6); run(w, 1); assert.equal(b.y, y); w.shove(b, -12, 0); assert.ok(b.vx < -5); run(w, 0.3); assert.ok(b.x < 4);
  w = createBodies(); b = w.add({ y: 3, vy: 6, stick: 7 }); const box = { x: 0, y: 5, w: 4, h: 0.4 }, at = {}; for (let i = 0; i < 240; i++) { w.step(); if (w.crosses(b, box, at)) w.strike(b, at); } near(b.y, 4.3, 1e-9); assert.ok(b.on); b.stick = 0; run(w, 2); assert.ok(b.y < 1);
  w = createBodies({ air: 0, ground: { height: (x) => (x > 5 ? 6 : 0) } }); b = w.add({ y: 2, vx: 9, vy: 3 }); run(w, 0.6); assert.ok(b.vx < -4, "one that doesn't stick bounces off it");
});

test("gravity, air and wind change by place, and the place is told who asks", () => {
  const moon = { gravity: 1.62, air: 0 }, windy = { windX: 12 }, water = { air: 1000 }; let asked = null, w = createBodies({ ground: false, place: (x, y, b) => ((asked = b), x > 100 ? moon : null) });
  const b = w.add({ x: 200 }), c = w.add({}); w.step(); near(b.vy, -1.62 / 120, 1e-12); near(c.vy, -9.81 / 120, 1e-3); assert.equal(asked, c);
  w = createBodies({ ground: false, gravity: 0, place: () => windy }); const d = w.add({}); run(w, 60); assert.ok(d.vx > 10 && d.vx < 12);
  w = createBodies({ ground: { height: () => -20 }, place: (x, y) => (y < 0 ? water : null) }); const cork = w.add({ y: 3, mass: 200, float: 1 }); run(w, 60); assert.ok(Math.abs(cork.y) < 0.3, "it floats"); const stone = w.add({ y: 3, mass: 2000, float: 1 }); run(w, 20); near(stone.y, -19.5, 0.01, "it lies on the bottom");
  w = createBodies({ gravity: 9.81 }); const e = w.add({ y: 5, pull: 0.5 }); w.step(); near(e.vy, -9.81 / 240, 1e-3); w.gravity = 0; e.vy = 0; w.step(); assert.equal(e.vy, 0, "live");
});

test("lift holds it up whichever way it flies, backspin too, topspin presses it down, and none of them makes it faster", () => {
  const go = (o) => { const w = createBodies({}), b = w.add({ y: 1, vx: 25, vy: 15, mass: 8, ...o }); let top = 0, e = w.energy(b); while (!b.landed) { w.step(); top = Math.max(top, b.y); const now = w.energy(b); assert.ok(now <= e + 1e-9); e = now; } return [Math.abs(b.x), top, w.time]; };
  const plain = go({}), back = go({ spin: 40, curl: 0.5 }), over = go({ spin: -40, curl: 0.5 }), wing = go({ lift: 0.5 });
  assert.ok(back[2] > plain[2] * 1.2 && over[2] < plain[2] * 0.8 && wing[2] > plain[2] * 1.2); assert.deepEqual(go({ lift: 0.5, vx: -25 }), wing);
});

test("a bat: its weight and speed count, the sweet spot is the best place for them, its face gives spin, and a body already faster is missed", () => {
  const go = (bat, swing, o = {}) => { const w = createBodies(), b = w.add({ y: 5, mass: 4, bounce: 0.6, ...o }), gave = w.hit(b, bat, { speed: 30, dirX: 1, dirY: 0, ...swing }); return { b, gave }; };
  near(go({ mass: 2 }).gave, (30 * 1.6 * 2) / 6, 1e-9, "what the book says"); assert.ok(go({ mass: 4 }).gave > go({ mass: 2 }).gave); assert.ok(go({ mass: 2 }, { speed: 40 }).gave > go({ mass: 2 }).gave);
  const bat = { mass: 2, length: 0.85, sweet: 0.6 }, gave = [0.1, 0.3, 0.5, 0.62, 0.84].map((at) => go(bat, { at }).gave); assert.ok(gave[0] < gave[1] && gave[1] < gave[2] && gave[2] < gave[3] && gave[4] < gave[3], gave.join(" "));
  assert.equal(go({ mass: 2 }).b.spin, 0); const cut = go({ mass: 2 }, { faceX: 1, faceY: 0.6 }).b; assert.ok(cut.spin > 1 && cut.vy > 1, "struck from below it goes up with backspin"); assert.equal(go({ mass: 2 }, {}, { vx: 50 }).gave, 0);
  assert.ok(go({ mass: 1e6 }, {}, { bounce: 1 }).b.vx <= 60 + 1e-9, "never more than twice as fast as the bat");
});

test("split and join: weight, momentum and spin stay the same, the radius follows the weight", () => {
  const w = createBodies({ ground: false, gravity: 0, air: 0 }), b = w.add({ y: 3, vx: 4, vy: 1, mass: 5, spin: 2, bounce: 0.8, forceX: 10 }), c = w.split(b, { share: 0.3, apart: 3, dirX: 1, dirY: 2 });
  near(b.mass + c.mass, 5, 1e-12); near(c.mass, 1.5, 1e-12); near(b.mass * b.vx + c.mass * c.vx, 20, 1e-12); near(b.mass * b.vy + c.mass * c.vy, 5, 1e-12); near(Math.hypot(c.vx - b.vx, c.vy - b.vy), 3, 1e-12); near(b.radius ** 2 + c.radius ** 2, 0.25, 1e-12); assert.equal(c.bounce, 0.8); near(b.forceX + c.forceX, 10, 1e-12); assert.equal(w.list.length, 2);
  run(w, 1); const L = (a) => a.mass * (a.x * a.vy - a.y * a.vx) + 0.4 * a.mass * a.radius ** 2 * a.spin, E = w.energy(b) + w.energy(c), px = b.mass * b.vx + c.mass * c.vx, before = L(b) + L(c); assert.equal(w.join(b, c), b);
  assert.equal(w.list.length, 1); near(b.mass, 5, 1e-12); near(b.mass * b.vx, px, 1e-9); near(b.radius, 0.5, 1e-12); near(L(b), before, 1e-9, "turning"); assert.ok(w.energy(b) <= E + 1e-9); assert.throws(() => w.join(b, c), /both in the list/); assert.throws(() => w.join(b, b), /two bodies/);
  const big = w.add({ mass: 2 }), bit = w.split(big, { size: false }); assert.equal(big.radius, 0.5); assert.equal(bit.radius, 0.5); w.join(big, bit, { size: false }); assert.equal(big.radius, 0.5);
  const g = createBodies(), x = g.add({ y: 0.5, mass: 1 }), y = g.add({ x: 1, y: 0.5, mass: 3 }); g.step(); g.join(x, y); near(x.x, 0.75, 1e-9); near(x.y, x.radius, 1e-12, "and it lies on the ground, not in it");
});

test("crosses: nothing is too fast or too thin to be met, and a thing it leaves isn't met again", () => {
  const w = createBodies({ gravity: 0, air: 0, ground: false }), b = w.add({ y: 5, vx: 3000 }), wall = { x: 100.3, y: 5, w: 0.01, h: 1 }, at = {}; let met = 0;
  for (let i = 0; i < 40; i++) { w.step(); if (w.crosses(b, wall, at)) { met++; near(at.x, 99.795, 1e-9); assert.deepEqual([at.nx, at.ny], [-1, 0]); near(w.strike(b, at), 3000, 1e-9); } } assert.equal(met, 1); assert.equal(b.vx, -1500);
  b.x = 0; b.y = 9; b.vx = 3000; run(w, 0.1); assert.equal(w.crosses(b, wall, at), false, "over it");
  // Lying on a thing: met at every step, and it neither sinks in nor creeps up.
  const g = createBodies({}), c = g.add({ y: 4, vx: 2, bounce: 0.4, rim: Infinity, grip: 0.1, roll: 0 }), table = { x: 1, y: 2, w: 6, h: 0.5 }; let on = 0; for (let i = 0; i < 600; i++) { g.step(); if (g.crosses(c, table, at)) { g.strike(c, at); on += c.on ? 1 : 0; } } near(c.y, 2.75, 1e-6); assert.ok(on > 400); assert.equal(c.vx, 0, "its grip has stopped it");
  const m = createBodies({ gravity: 0, air: 0, ground: false }), ball = m.add({ bounce: 1 }); near(m.strike(ball, { nx: 1, ny: 0, vx: 10, mass: 1 }), 10, 1e-9); near(ball.vx, 10, 1e-9, "struck by one as heavy that moves");
});

test("held: the game carries it, it is drawn smoothly between, meets what it is carried through, and leaves with the speed it has", () => {
  const w = createBodies(), b = w.add({ y: 5 }), out = {}; w.step(); b.held = true; w.step(); const y = b.y;
  for (let i = 1; i <= 5; i++) { b.x = i; b.vx = 7; b.vy = 2; w.step(); assert.equal(w.at(b, 0.5, out).x, i - 0.5); assert.equal(w.at(b, 1, out).x, i); assert.equal(b.y, y); assert.equal(b.on, false); }
  b.x = 9; w.step(); assert.ok(w.crosses(b, { x: 7, y, w: 0.1, h: 1 }, out)); b.held = false; w.step(); assert.ok(b.x > 9 && b.vx > 6.9 && b.vy > 1.8);
  b.x = 500; w.step(); assert.ok(w.at(b, 0, out).x === 500, "one that is free and put somewhere else is there at once");
});

test("its shape: 1 at rest in the air, flat when it lands, drawn out in flight, always as much of it, and stiff unless it is soft", () => {
  const w = createBodies({ gravity: 0, air: 0 }), b = w.add({ y: 5, soft: 1 }); run(w, 1); assert.equal(b.wide, 1); assert.equal(b.slant, 0); b.vy = 20; run(w, 1); assert.ok(b.tall > 1.05); b.vy = 0; b.vx = 20; run(w, 1); assert.ok(b.wide > 1.05); b.vy = 20; run(w, 1); assert.ok(b.slant > 0.05, "leaning the way it flies");
  const g = createBodies({}), c = g.add({ y: 6, soft: 1, bounce: 0.3 }), d = g.add({ y: 6 }), s = g.add({ y: 6, soft: 0.5, bounce: 0.3 }); let wide = 0, half = 0; for (let i = 0; i < 1200; i++) { g.step(); wide = Math.max(wide, c.wide); half = Math.max(half, s.wide); near(c.wide * c.tall, 1, 1e-12); assert.equal(d.wide, 1); } assert.ok(wide > 1.4 && wide < 2, `${wide}`); assert.ok(half > 1.1 && half < wide); near(c.wide, 1.05, 0.03, "lying, it sags a little");
  const free = createBodies({ gravity: 0, air: 0 }), f = free.add({ y: 5, soft: 1, settle: 0 }); f.flatV = 5; let late = 0; for (let i = 0; i < 6000; i++) { free.step(); if (i > 5800) late = Math.max(late, f.flat); } near(late, 5 / (2 * Math.PI * 3), 0.01, "settle 0 never dies down");
});

test("seen from above: a crate slides alike every way, wheels hold across and roll along, and wind pushes a cart", () => {
  let w = createBodies({ view: "top", air: 0 }), b = w.add({ vx: 10, vy: 5, spin: 6, mass: 20, grip: 0.5, roll: 0 }); run(w, 5); near(Math.hypot(b.x, b.y), 125 / 9.81, 0.06); near(b.y / b.x, 0.5, 1e-9); assert.equal(b.vx, 0); assert.equal(b.spin, 0);
  w = createBodies({ view: "top", air: 0 }); b = w.add({ vx: 10, vy: 5, wheels: true, grip: 0.8, roll: 0.01 }); run(w, 3); assert.equal(b.vy, 0); near(b.vx, 10 - 3 * 0.01 * 9.81, 1e-9); b.brake = 1e9; run(w, 0.5); near(b.vx, 9.7057 - 0.5 * 0.81 * 9.81, 0.01, "no brake is stronger than the tyres"); b.brake = 0; b.push = 3; const v = b.vx; run(w, 1); near(b.vx, v + 3 - 0.0981, 1e-9);
  w = createBodies({ view: "top", windX: 10 }); b = w.add({ wheels: true, mass: 20, roll: 0.001, radius: 1 }); run(w, 30); assert.ok(b.vx > 8 && b.vx < 10);
  w = createBodies({ view: "top" }); b = w.add({ twist: 0.05, mass: 1, grip: 0 }); run(w, 1); near(b.spin, 0.05 / (0.4 * 0.25), 1e-9, "a turning force");
});

test("mistakes are told: a name it doesn't know, what isn't a number, a view there isn't, a step of nothing", () => {
  const w = createBodies(); assert.throws(() => w.add({ weight: 3 }), /no weight; it has .*mass/); assert.throws(() => w.add({ mass: "3" }), /mass is "3"; it is a number, normally 1/); assert.throws(() => w.add({ x: NaN }), /x is/); assert.throws(() => createBodies({ view: "front" }), /"side".*"top"/); assert.throws(() => createBodies({ step: 0 }), /1 \/ 120/);
  assert.equal(slowed(3, 5), 0); assert.equal(slowed(-3, 1), -2); assert.equal(w.list.length, 0); const b = w.add(); assert.ok(w.remove(b)); assert.equal(w.remove(b), false);
  for (const [name, [normal, least, most]] of Object.entries(BODY)) { assert.equal(b[name], normal, name); assert.ok(least <= normal && normal <= most); }
});

test("a step throws next to nothing away, with one body or with 36", () => {
  for (const [count, view] of [[1, "side"], [36, "side"], [36, "top"]]) {
    const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=64", "--max-semi-space-size=64", fileURLToPath(new URL("helpers/body-cost.mjs", import.meta.url)), String(count), view], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr); const { bytes, us } = JSON.parse(r.stdout); assert.ok(bytes < 400 * count, `${bytes} bytes a step for ${count}`); assert.ok(us < 100 * Math.max(1, count / 4), `${us} µs a step for ${count}`);
  }
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("its types: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/body.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

// ---- the page
const { createApp, SLIDERS } = await import("../examples/body/app.js");
const { createMouse } = await import("../addons/fried-probe.js");
function page(w, h) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = createApp({ canvas: canvas(), over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick((ms += 50)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => c || 32)), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]; };
  const find = (name) => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) return [x, y]; } assert.fail(`no ${name}`); };
  return { app, run, line, spot, find, mouse, over, press(name) { const [x, y] = find(name); mouse.click(spot(x + 1, y)); run(0.1); } };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-body's page at ${w} x ${h}: every slider and button whole, big enough for a finger, and each does its work`, () => {
  const p = page(w, h), { app } = p; p.run(0.5); const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w); assert.ok((3 * r.height) / app.hud.rows >= 40); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`);
  for (const s of SLIDERS) {
    const [x, y] = p.find(s.id); p.mouse.drag([p.spot(x, y), p.spot(x + 5, y + 1), p.spot(x + 99, y + 5)]); p.run(0.1); assert.equal(app.set[s.id], s.to, `${s.id} all the way up, though the finger strays`); assert.ok(p.line(y).includes(s.id) && p.line(y).includes(s.say(s.to)));
    p.mouse.click(p.spot(x, y + 1)); p.run(0.1); assert.equal(app.set[s.id], s.from, "and a tap at its left end puts it down"); app.set[s.id] = s.at;
  }
  app.start(); p.run(0.5); p.press("HIT IT"); p.run(2); assert.ok(app.mine[0].x > 10, "hit, it flies"); assert.match(p.line(0), /^ GRASS .* m, best \d+ $/);
  p.press("split"); p.press("split"); assert.equal(app.bodies.list.length, 4); p.press("join"); assert.equal(app.bodies.list.length, 1); near(app.mine[0].mass, 12, 1e-9); near(app.mine[0].radius, 1, 1e-9);
  p.press("+35"); assert.equal(app.bodies.list.length, 36); assert.match(p.line(2), /^ 36 bodies: /); p.run(3); p.press("-35"); assert.equal(app.bodies.list.length, 1); p.press("start"); near(app.mine[0].x, 4, 1e-6);
  p.mouse.click(p.spot(app.hud.cols >> 1, 9)); p.run(1); assert.ok(app.mine[0].x > 5, "a tap on the picture hits it too"); for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols);
});

test("fried-body's page: over every kind of ground, with anything on the sliders, it stays in the picture", () => {
  const p = page(360, 740), { app } = p, rnd = dice(3), names = new Set(); p.run(0.1); for (let k = 0; k < 60; k++) { for (const s of SLIDERS) app.set[s.id] = s.from + (s.to - s.from) * rnd(); app.start(); app.mine[0].x = 340 * rnd(); app.mine[0].y = 12; p.press("HIT IT"); p.run(1.5); names.add(p.line(0).trim().split("  ")[0]); const b = app.mine[0]; assert.ok(Number.isFinite(b.x + b.y)); assert.ok([...app.grid.bg].some((c) => c === 0xfff8ea || c === 0x2a1208) || b.radius < 0.7 || app.zoom > 1, "its face can be seen"); }
  assert.equal(names.size, 7, [...names].join());
});
