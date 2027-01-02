// fried-body: things with weight. What it promises is measured against what a school book gives, and pushed far past anything sensible.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BODY, FLYERS, HITTERS, createBodies, slowed, wing } from "../addons/fried-body.js";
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

test("what hits is a thing too: a bat loses what it gives, springs back off a heavy thing, and its own speed counts when none is said", () => {
  const rnd = dice(21), out = {}; for (let k = 0; k < 400; k++) {
    const w = createBodies({ gravity: 0, air: 0, ground: false }), b = w.add({ mass: 0.2 + rnd() * 80, bounce: rnd(), grip: rnd(), vx: rnd() * 5, spin: rnd() * 9 }), bat = { mass: 0.5 + rnd() * 20, length: 0.9, sweet: 0.6, bounce: rnd(), speed: 10 + rnd() * 30 }, a = rnd(), vx = b.vx, vy = b.vy, E = w.energy(b) + (bat.mass * bat.speed ** 2) / 2;
    const gave = w.hit(b, bat, { dirX: 1, dirY: a, faceX: 1, faceY: a + rnd() }, out), l = Math.hypot(1, a); assert.ok(gave > 0 && out.hard > 0);
    near(b.mass * (b.vx - vx) + bat.mass * out.vx, (bat.mass * bat.speed) / l, 1e-9, "momentum"); near(b.mass * (b.vy - vy) + bat.mass * out.vy, (bat.mass * bat.speed * a) / l, 1e-9); near(out.kick, b.mass * gave, 1e-9); assert.ok(w.energy(b) + (bat.mass * (out.vx ** 2 + out.vy ** 2)) / 2 <= E * (1 + 1e-12), "energy"); near(out.speed, (out.vx + out.vy * a) / l, 1e-9);
  }
  const go = (o, kg, said = {}) => { const w = createBodies(), b = w.add({ y: 5, mass: kg, bounce: 0.6 }); w.hit(b, o, { dirX: 1, dirY: 0, ...said }, out); return b.vx; };
  near(go(HITTERS.bat, 65), (33 * 1.6) / 66, 1e-9, "a bat hardly moves 65 kg"); assert.ok(out.speed < -15, "it springs back"); assert.ok(go(HITTERS.hammer, 1) > 15 && out.speed > 10, "a hammer goes on through a light thing"); near(go(HITTERS.bat, 1, { speed: 10 }), 8, 1e-9); go(HITTERS.bat, 1, { speed: -3 }); assert.deepEqual([out.speed, out.vx, out.hard, out.kick], [-3, -3, 0, 0], "a miss: as it was");
});

test("two that meet: weight, momentum and turning are kept, nothing is gained, from the side and from above, at any speed", () => {
  const rnd = dice(31); let met = 0; for (let k = 0; k < 800; k++) {
    const view = rnd() < 0.7 ? "side" : "top", w = createBodies({ view, air: 0, ground: view === "side" && rnd() < 0.5 ? { height: (x) => Math.sin(x / 3) * 1.5 } : undefined }), high = view === "side" ? 3 : 0, fast = rnd() < 0.3 ? 400 : 15; let first = 0;
    const make = (x, v) => w.add({ x, y: 1 + high + rnd() * 4, vx: v, vy: (rnd() - 0.5) * 20, mass: 10 ** (rnd() * 4 - 1), radius: 0.05 + rnd(), bounce: rnd(), grip: rnd() * 2, stick: rnd() < 0.3 ? rnd() * 4 : 0, rim: rnd() < 0.3 ? Infinity : 0.4, spin: (rnd() - 0.5) * 60 }), a = make(0, rnd() * fast), b = make(1.5 + rnd() * 2, -rnd() * fast), all = () => w.energy(a) + w.energy(b) - a.owed * a.mass - b.owed * b.mass;
    for (let i = 0; i < 200; i++) { const E = all(), start = i ? 0 : E; w.step(); if (!i) first = start; assert.ok(all() <= first + 1e-9 * Math.abs(first) || view === "top", "never more than at the start"); const px = a.mass * a.vx + b.mass * b.vx, py = a.mass * a.vy + b.mass * b.vy, free = !a.touch && !b.touch && !a.landed && !b.landed; if (!w.meet(a, b)) continue; met++; assert.ok(all() - E <= 1e-9 * Math.max(1, Math.abs(E)) + (view === "side" ? 0.007 * (a.mass + b.mass) : 0), `${view} ${k}, step ${i}: from ${E} to ${all()}`); if (free) { near(a.mass * a.vx + b.mass * b.vx, px, 1e-9 * (1 + Math.abs(px))); near(a.mass * a.vy + b.mass * b.vy, py, 1e-9 * (1 + Math.abs(py))); } }
  }
  assert.ok(met > 400, `${met}`);
  const w = createBodies({ view: "top", gravity: 0, air: 0 }); for (let i = 0; i < 5; i++) w.add({ x: i * 1.0001, bounce: 1, grip: 0 }); const c = w.add({ x: -3, vx: 4, bounce: 1, grip: 0 }), at = {}; let told = 0; for (let i = 0; i < 240; i++) { w.step(); told += w.meetAll((a, b, o) => Object.assign(at, o)); }
  assert.equal(told, 5); assert.deepEqual(w.list.map((b) => +b.vx.toFixed(9)), [0, 0, 0, 0, 4, 0], "a row of five: the last one goes"); near(at.hard, 4, 1e-9); near(at.kick, 4, 1e-9); assert.deepEqual([at.nx, at.ny], [1, 0]); assert.equal(c.x, w.list[5].x);
  const f = createBodies({ gravity: 0, air: 0, ground: false }), p = f.add({ x: -500, radius: 0.05, vx: 20000, mass: 0.1 }), q = f.add({ radius: 0.05, mass: 0.1 }); let hits = 0; for (let i = 0; i < 40; i++) { f.step(); hits += f.meetAll(); } assert.equal(hits, 1, "20 km/s, 10 cm wide: it isn't missed"); near(p.vx, 5000, 1e-6); near(q.vx, 15000, 1e-6);
  p.spin = 40; p.x = -0.2; p.vx = 1; q.x = 0; q.vx = 0; q.y = p.y = 0; const L = () => 0.4 * 0.1 * 0.0025 * (p.spin + q.spin) + 0.1 * (p.x * p.vy - p.y * p.vx + q.x * q.vy - q.y * q.vx), was = L(); while (!f.meet(p, q)) f.step(); assert.ok(q.spin < -1 && q.vy !== 0, "its spin rubs off, the other way round, as with wheels"); near(L(), was, 1e-9, "turning");
});

test("a game with one body, or one that never asks who meets whom, gets what it got before", () => {
  const go = (more) => { const w = createBodies({ ground: { height: HILLS.hills } }), b = w.add({ y: 6, vx: 12, soft: 1 }); if (more) w.add({ x: 400, y: 9 }); for (let i = 0; i < 900; i++) { w.step(); if (more) w.meetAll(); } return JSON.stringify(b); }; assert.equal(go(true), go(false));
});

test("things that lie touching stay quiet, a pushed row comes to rest, and a heap from the side neither shakes nor sinks into itself", () => {
  const w = createBodies({ view: "top", air: 0 }); for (let i = 0; i < 40; i++) w.add({ x: (i % 8) * 0.05, y: Math.floor(i / 8) * 0.05, radius: 0.025, mass: 0.05, grip: 0.4, bounce: 0.6 }); const before = JSON.stringify(w.list.map((b) => [b.x, b.y])); let met = 0; for (let i = 0; i < 600; i++) { w.step(); met += w.meetAll(); } assert.equal(met, 0); assert.equal(JSON.stringify(w.list.map((b) => [b.x, b.y])), before);
  const worst = (q) => { let deep = 0; for (const a of q.list) for (const b of q.list) if (a !== b) deep = Math.max(deep, 1 - Math.hypot(a.x - b.x, a.y - b.y) / (a.radius + b.radius)); return deep; };
  w.add({ x: -0.4, y: 0.1, vx: 6, radius: 0.03, mass: 0.1, grip: 0.4, bounce: 0.6 }); for (let i = 0; i < 500; i++) { w.step(); met += w.meetAll(); } assert.ok(met > 40, "one stone sets the others going"); assert.ok(w.list.every((b) => b.vx === 0 && b.vy === 0), "and all of it stops"); assert.ok(worst(w) < 0.002);
  for (const height of [undefined, (x) => (x * x) / 8, (x) => (Math.abs(x) > 3 ? 6 : 0)]) { const q = createBodies({ ground: { height } }); for (let i = 0; i < 36; i++) q.add({ x: ((i * 7) % 5) - 2 + i * 0.01, y: 2 + i * 0.9, radius: 0.4 + (i % 3) * 0.07, mass: 1 + (i % 3), bounce: 0.4 }); for (let i = 0; i < 120 * 20; i++) { q.step(); q.meetAll(); } assert.ok(worst(q) < 0.12, `${worst(q)}`); assert.ok(q.list.every((b) => Math.hypot(b.vx, b.vy) < 1.5)); }
  const few = createBodies(), pit = few.add({ y: 0.5 }), top = few.add({ x: 0.02, y: 1.6, bounce: 0.3 }), E = few.energy(pit) + few.energy(top); let most = 0; for (let i = 0; i < 1200; i++) { few.step(); few.meetAll(); most = Math.max(most, few.energy(pit) + few.energy(top)); } assert.ok(most <= E); assert.ok(few.list.every((b) => b.vx === 0 && b.vy === 0 && b.on), "one falls on another, rolls off, and both lie still");
  few.shove(pit, 0, 5); few.step(); assert.ok(pit.vy > 4.5, "and it can be got going again");
});

test("a push that lasts, one that is carried, and one that is stuck", () => {
  const push = (forceX) => { const w = createBodies(), b = w.add({ y: 0.5, mass: 65, bounce: 0.6 }), boot = w.add({ ...HITTERS.boot, forceX, x: -0.7, y: 0.5 }); let first = 0; for (let i = 0; i < 60 && boot.x < 0; i++) { w.step(); if (w.meet(boot, b) && !first) first = b.vx; } return [first, b.vx]; }; const [blow, after] = push(1200); near(blow, (3.5 * 20) / 68.5, 0.2, "the blow alone"); assert.ok(after > blow * 2, "the leg behind it does the rest"); assert.ok(push(0)[1] <= push(0)[0]);
  const w = createBodies({ gravity: 0, air: 0, ground: false }), paddle = w.add({ held: true, x: -1, bounce: 1 }), ball = w.add({ bounce: 1, grip: 0 }), at = {}; for (let i = 0; i < 60 && !ball.vx; i++) { paddle.x += 3 / 120; w.step(); w.meet(paddle, ball, at); } near(ball.vx, 6, 1e-9, "off a paddle that is carried at 3 m/s"); assert.equal(paddle.vx, 0); paddle.x = -3; assert.equal(w.meet(paddle, w.add({ held: true, x: -3 })), 0);
  const g = createBodies({ air: 0, ground: { height: (x) => (x > 5 ? 6 : 0) } }), b = g.add({ y: 2, vx: 9, vy: 3, stick: 9, grip: 1.5 }); run(g, 1); assert.ok(b.on); const c = g.add({ x: 2, y: b.y, vx: 1, mass: 0.01, pull: 0 }); for (let i = 0; i < 400; i++) { g.step(); g.meet(c, b); } assert.ok(b.on, "a tap leaves it there"); g.add({ x: b.x, y: b.y + 3, vy: -20, mass: 9 }); for (let i = 0; i < 60; i++) { g.step(); g.meetAll(); } assert.ok(b.y < 2, "a heavy one takes it off");
});

test("dent is the squash of a landing and nothing else; weigh changes weight and size, and says whose speed the rest had", () => {
  const w = createBodies({ air: 0 }), a = w.add({ y: 3, soft: 1, bounce: 0 }); while (!a.landed) w.step(); const g = createBodies({ air: 0 }), b = g.add({ y: 0.5, soft: 1 }); g.step(); b.flat = b.flatV = 0; const v = b.vy; g.dent(b, a.landed); assert.equal(b.vy, v); near(b.flatV, (2 * a.landed) / 0.5, 1e-9); g.dent(b, 3, 1, 0); near(b.flatV, (2 * a.landed) / 0.5 - 12, 1e-9, "from the side it gets tall"); g.dent(b, 2, 1, 1); assert.ok(b.skewV !== 0);
  const c = w.add({ y: 5, mass: 4, vx: 6, vy: 2 }); w.weigh(c, 9); near(c.radius, 0.75, 1e-12); assert.deepEqual([c.mass, c.vx, c.vy, c.y], [9, 6, 2, 5], "its speed stays"); w.weigh(c, 18, { vx: 0, vy: 0 }); near(c.vx, 3, 1e-12, "goo that lay still"); w.weigh(c, 17, { vx: -20 }); near(c.vx, (18 * 3 + 20) / 17, 1e-12, "squirted out behind"); w.weigh(c, NaN); assert.equal(c.mass, 17);
  const d = w.add({ y: 0.5 }); w.step(); w.weigh(d, 4); near(d.y, d.radius, 1e-12, "it grows from where it stands"); w.step(); assert.equal(d.landed, 0); w.weigh(d, 1); near(d.y, 0.5, 1e-12); w.step(); assert.ok(d.on);
});

test("the new calls with anything written into them: always numbers, never in the ground", () => {
  const rnd = dice(91), wild = () => [NaN, Infinity, -Infinity, 0, -1, 1e300, -1e300, 1e-300, undefined, null, "x", 1, 0.5, 1e4, 1e6, rnd(), rnd() * 100][Math.floor(rnd() * 17)], any = (l) => l[Math.floor(rnd() * l.length)], names = Object.keys(BODY), sound = (o) => { for (const k in o) assert.ok(Number.isFinite(o[k]), `${k} is ${o[k]}`); };
  for (let k = 0; k < 400; k++) {
    const view = rnd() < 0.7 ? "side" : "top", height = any([undefined, (x) => Math.sin(x) * 2, HILLS.steps, (x) => (x > 50 ? -Infinity : x * 0.3)]), w = createBodies({ view, ground: view === "side" ? { height } : undefined }); for (let i = 0; i < 4; i++) w.add({ x: rnd() * 4, y: 1 + rnd() * 4, vx: (rnd() - 0.5) * 50, mass: 10 ** (rnd() * 9 - 3) });
    for (let i = 0; i < 150; i++) {
      const b = any(w.list), o = {}; if (rnd() < 0.1) b[any(names)] = wild(); if (rnd() < 0.05) b[any(["x", "y", "vx", "vy", "spin"])] = wild(); if (rnd() < 0.03) b.held = !b.held; if (rnd() < 0.03) w.dent(b, wild(), wild(), wild()); if (rnd() < 0.03) w.place(b, wild(), wild(), wild()); if (rnd() < 0.03) w.weigh(b, wild(), rnd() < 0.5 ? null : { vx: wild(), vy: wild() }); if (rnd() < 0.03) { w.hit(b, { mass: wild(), speed: wild() }, { speed: wild(), dirX: wild(), at: wild() }, o); sound(o); }
      w.step(); w.meetAll((p, q, at) => sound(at)); for (const c of w.list) { for (const key of ["x", "y", "vx", "vy", "angle", "spin", "landed", "flatV", "skewV", "owed", "wide", "slant", "flattest", "stay", "waits", "base"]) assert.ok(Number.isFinite(c[key]), `${view} ${k}, step ${i}: ${key} is ${c[key]}`); if (view === "side" && !c.held && typeof c.radius === "number" && c.radius === c.radius && Math.abs(c.x) < 1e11) assert.ok(c.y - Math.min(1e4, Math.max(0.001, c.radius)) - (height ? height(c.x) : 0) >= -1e-6 * Math.max(1, Math.abs(c.y)), "in the ground"); }
    }
  }
});

test("place: it is there now and came from nowhere, so what lies beside it isn't flung away", () => {
  const desk = (o) => { const w = createBodies({ view: "top", air: 0 }); for (let i = 0; i < 8; i++) w.add({ x: 0.1 + i * 0.06, radius: 0.025, mass: 0.05, grip: 0.4, bounce: 0.6 }); return [w, w.add({ radius: 0.03, held: true, ...o })]; }, fastest = (w, hand) => { let most = 0; for (let i = 0; i < 60; i++) { w.step(); w.meetAll(); for (const b of w.list) if (b !== hand) most = Math.max(most, Math.hypot(b.vx, b.vy)); } return most; };
  // A page that stands still while nothing moves: the hand is somewhere else at the next step. Carried by `x` it has flown there; placed it hasn't.
  let [w, hand] = desk({ x: -1 }); w.step(); hand.x = 0.35; assert.ok(fastest(w, hand) > 20, "carried there in one step it hits like a shot"); [w, hand] = desk({ x: -1 }); w.step(); assert.equal(w.place(hand, 0.35, 0), hand); assert.equal(fastest(w, hand), 0, "held");
  assert.ok(w.list.every((b) => b === hand || Math.hypot(b.x - hand.x, b.y) > 0.054), "what it was put on lies beside it");
  [w, hand] = desk({}); w.place(hand, 0.35, 0); assert.equal(fastest(w, hand), 0, "put down after it was added"); [w, hand] = desk({ held: false, x: -1, vx: 0 }); w.step(); w.place(hand, 0.35, 0); assert.equal(fastest(w, hand), 0, "one that is free");
  w = createBodies(); const b = w.add({ y: 9, vx: 3, spin: 2, angle: 1 }), seen = {}; w.step(); const v = b.vx; w.place(b, 50, 7); assert.deepEqual([b.vx, b.spin], [v, 2], "it keeps its speed"); w.at(b, 0.3, seen); assert.equal(seen.x, 50); assert.equal(seen.y, 7); near(seen.angle, 1 + 2 / 120, 1e-9); assert.equal(w.crosses(b, { x: 25, y: 8, w: 1, h: 9 }), false, "nothing on the way was met"); w.place(b, 50, 7, 0.5); assert.equal(b.angle, 0.5); w.step(); assert.equal(b.wasX, 50); assert.equal(b.wasAngle, 0.5);
  const g = createBodies({ ground: { height: (x) => (x > 5 ? 6 : 0) } }), c = g.add({ y: 2, vx: 9, vy: 3, stick: 9, grip: 1.5 }); run(g, 1); assert.ok(c.on); g.place(c, 0, 4); assert.equal(c.on, false); run(g, 0.2); assert.ok(c.y < 4, "off the wall it stuck to, it falls"); g.place(c, NaN, undefined); assert.ok(Number.isFinite(c.x + c.y));
});

test("meetAll asks, if it may, which pairs count", () => {
  const go = (may) => { const w = createBodies({ view: "top", gravity: 0, air: 0 }), stone = w.add({ x: -2, vx: 4 }), cloth = w.add({ x: 0, radius: 1 }), cup = w.add({ x: 3 }), far = w.add({ x: 0, y: 40 }), asked = new Set(); for (let i = 0; i < 240; i++) { w.step(); w.meetAll(null, may && ((a, b) => { asked.add([w.list.indexOf(a), w.list.indexOf(b)].sort().join()); return may(a, b, cloth); })); } return { stone, cloth, cup, far, asked }; };
  const none = go(), all = go(() => true), over = go((a, b, cloth) => a !== cloth && b !== cloth); assert.ok(none.cloth.vx > 0); assert.deepEqual([all.stone, all.cloth, all.cup], [none.stone, none.cloth, none.cup], "all of them count: as without"); assert.equal(over.cloth.vx, 0, "it passes over the cloth"); assert.ok(over.cup.vx > 1, "and meets the cup"); assert.ok(![...over.asked].some((k) => k.includes("3")), "nobody asks about one that is far off");
});

test("flattest: once after a blow, in the step it is flattest, how wide it is then", () => {
  const w = createBodies(), b = w.add({ y: 6, soft: 1, wobble: 2.6, bounce: 0.5 }), told = [], wide = []; let landed = -1; for (let i = 0; i < 1200; i++) { w.step(); wide.push(b.wide); if (b.landed && landed < 0) landed = i; if (b.flattest) told.push([i, b.flattest]); }
  const [i, much] = told[0], most = Math.max(...wide.slice(0, i + 40)); assert.ok(i > landed + 3 && i < landed + 20, `${i - landed} steps after the touch`); near(much, most, 0.02 * most, "as wide as it gets"); near(b.flattest, 0, 0); assert.ok(told.length < 12, `${told.length} for a handful of bounces`);
  const hard = createBodies(), c = hard.add({ y: 6 }); for (let k = 0; k < 600; k++) { hard.step(); assert.equal(c.flattest, 0, "a stiff one never"); }
  const g = createBodies({ gravity: 0, air: 0, ground: false }), d = g.add({ soft: 1 }), said = []; g.dent(d, 6, 1, 0); for (let k = 0; k < 240; k++) { g.step(); if (d.flattest) said.push([d.flattest, d.tall]); } assert.equal(said.length, 1, "by hand, from the side: once, and not again as it swings"); near(said[0][0], said[0][1], 0.03 * said[0][1], "flat against a wall it is tall");
  g.hit(d, HITTERS.bat, { dirX: 1, dirY: 1 }); let n = 0; for (let k = 0; k < 240; k++) { g.step(); if (d.flattest) n++; } assert.equal(n, 1, "a bat");
});

test("foot: for drawing, it stays on what it landed on until it is flattest and lets go over a tenth of a second; the body never knows", () => {
  const go = (o, { ground, ask = true, seconds = 5, box = null } = {}) => { const w = createBodies({ ground }), b = w.add({ y: 6, soft: 1, wobble: 2.6, bounce: 0.6, ...o }), at = {}, seen = [], r = b.radius; let last = null; for (let i = 0; i < seconds * 120; i++) { w.step(); if (box && w.crosses(b, box, at)) w.strike(b, at); if (ask) for (const a of [0.5, 1]) { const real = w.at(b, a, at).y - r, foot = w.foot(b, a); seen.push({ i, a, real, foot, x: at.x, jump: last === null ? 0 : foot - last, wide: b.wide, landed: b.landed, flattest: b.flattest, vy: b.vy }); last = foot; } } return { b, seen, w }; };
  assert.equal(JSON.stringify(go({ vx: 3 }).b), JSON.stringify(go({ vx: 3 }, { ask: false }).b), "asking changes nothing");
  const { seen } = go({}), touch = seen.findIndex((s) => s.landed), flat = seen.findIndex((s) => s.flattest), free = seen.findIndex((s, k) => k > flat && s.foot === s.real); assert.ok(seen.slice(0, touch - 1).every((s) => s.foot === s.real), "in the air as it is");
  assert.ok(seen.slice(touch + 1, flat - 1).every((s) => Math.abs(s.foot) < 1e-9), "on the ground while it gives way"); assert.ok(seen[flat].real > 0.2 && seen[flat].foot < 0.03, `the pancake: ${seen[flat].real} up as it is, drawn at ${seen[flat].foot}`); assert.ok((free - flat) / 2 <= 13 && free > flat, "and free again a tenth of a second later"); assert.ok(seen.every((s) => s.foot <= s.real + 1e-12 && s.foot >= -1e-9 && s.jump < 0.09), "never above itself or in the ground, and no jump");
  // What three lines in a game got wrong: a stiff one, one that sways for seconds, a small hop after a big one, hills.
  assert.ok(go({ soft: 0 }).seen.every((s) => s.foot === s.real), "a stiff one isn't held"); const slow = go({ wobble: 0.3 }).seen; let held = 0, most = 0; for (const s of slow) { held = s.real - s.foot > 1e-9 ? held + 1 : 0; most = Math.max(most, held); } assert.ok(most <= 2 * 120 * 0.26, `${most / 240} s`);
  const height = (x) => Math.sin(x / 3) * 1.5; assert.ok(go({ vx: 9, y: 9 }, { ground: { height } }).seen.every((s) => s.foot - height(s.x) >= -0.05 && s.foot <= s.real + 1e-12), "along a slope and not through it");
  const boxed = go({}, { box: { x: 0, y: 2, w: 4, h: 1 } }).seen, up = boxed.findIndex((s) => s.flattest); assert.ok(boxed[up].real > 2.6 && boxed[up].foot < 2.55 && boxed[up].foot >= 2.5 - 1e-9, "on a box too");
  const q = go({}, { seconds: 1 }); while (!q.b.flattest) q.w.step(); assert.ok(q.w.foot(q.b) < q.b.y - 0.5 - 0.05, "held"); q.w.shove(q.b, 0, 9); for (let i = 0; i < 13; i++) q.w.step(); assert.equal(q.w.foot(q.b), q.b.y - 0.5, "a kick lets it go"); q.w.place(q.b, 0, 9); assert.equal(q.w.foot(q.b, 0.2), 8.5);
});

test("foot: sent off again right after a landing, a dent ends its wait as a shove does", () => {
  const go = (how, after) => { const w = createBodies(), b = w.add({ y: 6, soft: 1, wobble: 2.6, bounce: 0.6 }); while (!b.landed) w.step(); for (let i = 1; i < after; i++) w.step();
    assert.ok(w.foot(b) < 0.01 && b.stay === 1, "still waiting"); if (how === "shove") w.shove(b, 12 * b.mass, 14 * b.mass); else { b.vx = 12; b.vy = 14; if (how === "dent") w.dent(b, 0.5, 0.7, 8); }
    let last = 0, most = 0; for (let i = 1; i < 60; i++) { w.step(); const trails = b.y - b.radius - w.foot(b); if (trails > 0) last = i; most = Math.max(most, trails); } return { last, most, end: b.x }; };
  for (const after of [2, 8]) { const dent = go("dent", after), hand = go("hand", after); assert.ok(dent.last <= 13, `free after ${dent.last} steps, by hand ${hand.last}`); assert.ok(dent.most < hand.most, `${dent.most} m, by hand ${hand.most}`); assert.equal(dent.end, hand.end, "the way it goes is the same"); assert.ok(go("shove", after).last <= 13); }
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

const thrown = (o, { step = 1 / 120, seconds = 60, each = null, ...world } = {}) => {
  const w = createBodies({ step, ...world }), b = w.add({ y: 1.5, ...o }), seen = { b, w, t: 0, high: b.y, low: Infinity, most: -Infinity, gained: 0 }; let E = w.energy(b);
  while (seen.t < seconds && !b.landed) { w.step(); seen.t += step; const e = w.energy(b); seen.gained = Math.max(seen.gained, (e - E) / E); E = e; seen.high = Math.max(seen.high, b.y); seen.low = Math.min(seen.low, b.angle); seen.most = Math.max(seen.most, b.angle); each?.(seen); } return seen;
};
const level = (v, up = 0.12, lies = up + 0.05) => ({ vx: v * Math.cos(up), vy: v * Math.sin(up), angle: lies });

test("a wing: the lift and the drag of the rule it was asked for, a stall, and nothing left across the air or backwards", () => {
  const shape = { most: 2.3, stall: 0.42, bulge: 0.1, drag: 0.075, cost: 0.075, broad: 1.1 }, { lift, drag } = wing(shape), ease = (t) => t * t * (3 - 2 * t);
  for (let u = -1.5; u <= 1.5; u += 0.01) { const a = Math.abs(u), cl = 2.3 * Math.sign(u) * (a <= 1 ? (a * (3 - a * a)) / 2 : 1 - 0.45 * ease((a - 1) / 0.5)), t = u * 0.42 - 0.1; near(lift(t), cl, 1e-9, `lift at ${u}`); near(drag(t), 0.075 + 0.075 * cl * cl + 1.1 * Math.max(0, a - 1), 1e-9, `drag at ${u}`); near(lift(t + Math.PI), lift(-t), 1e-9, "backwards, with the same side up"); }
  near(lift(Math.PI / 2), 0, 1e-9); near(lift(-Math.PI / 2), 0, 1e-9); near(drag(Math.PI / 2), 1.175, 1e-9); shape.most = 3; near(lift(0.32), 3, 1e-9, "an upgrade counts at once");
  for (const odd of [{}, undefined, { most: NaN, stall: 0, drag: -5, broad: Infinity }, { stall: 9, bulge: 9, cost: "a" }]) for (let t = -3.2; t < 3.2; t += 0.1) { const q = wing(odd); assert.ok(Number.isFinite(q.lift(t)) && q.drag(t) >= 0); }
});

test("a function for lift and drag is told how it lies and how fast it is, whichever way it flies, and a plain number is the same number from a function", () => {
  const told = [], tell = (t, v) => { told.push([t, v]); return 0; }, lies = (vx, vy, angle, more) => { told.length = 0; const w = createBodies({ gravity: 0, ground: false, ...more }); w.add({ vx, vy, angle, lift: tell }); w.step(); return told[0]; };
  for (const a of [-1.2, -0.3, 0, 0.2, 1, 1.5]) for (const way of [-1, 0, 0.7]) { if (Math.abs(way + a) > 1.5) continue; const [t, v] = lies(12 * Math.cos(way), 12 * Math.sin(way), way + a); near(t, a, 1e-12, "tilt"); near(v, 12, 1e-12); near(lies(-12 * Math.cos(way), 12 * Math.sin(way), Math.PI - way - a)[0], a, 1e-12, "to the left"); near(lies(12 * Math.cos(way), 12 * Math.sin(way), way + a + 20 * Math.PI)[0], a, 1e-9, "after ten turns"); }
  near(lies(5, 0, 0, { windX: -7 })[1], 12, 1e-12, "against the wind"); for (let a = -3.1; a < 3.1; a += 0.05) near(lies(Math.cos(a), Math.sin(a), 0)[0], -a, 1e-12, "all the way round");
  const path = (o, more) => { const w = createBodies(more), b = w.add({ y: 9, vx: 20, vy: 6, spin: -0.1, curl: 0.4, ...o }); run(w, 4); return [b.x, b.y, b.vx, b.vy, b.angle, b.spin]; };
  assert.deepEqual(path({ lift: () => 0.05, drag: () => 0.3 }, { ground: false }), path({ lift: 0.05, drag: 0.3 }, { ground: false })); for (const wheels of [false, true]) assert.deepEqual(path({ drag: () => 0.3, wheels }, { view: "top" }), path({ drag: 0.3, wheels }, { view: "top" }));
  for (const vx of [-20, 20]) for (const angle of [0, 1, 2, Math.PI, 4]) { const lift = path({ vx, angle, spin: 0, lift: () => 0.5 }, { ground: false, gravity: 0 }), plain = path({ vx, angle, spin: 0, lift: 0.5 }, { ground: false, gravity: 0 }); if (Math.abs(Math.cos(angle)) > 0.7) near(lift[3] > 6, plain[3] > 6, 0, `held up, nose first or tail first: ${vx}, ${angle}`); }
  const up = (o) => { const w = createBodies({ ground: false }), b = w.add({ y: 50, ...o }); run(w, 0.5); return b.vy; }; for (const vx of [-20, 20]) for (const angle of [0, Math.PI]) near(up({ vx, angle, lift: () => 0.5 }), up({ vx, angle, lift: 0.5 }), 1e-12, `${vx}, ${angle}`);
  for (const a of [-0.2, 0.2]) { const plate = wing({ most: 1, stall: 0.5 }); near(up({ vx: 20, angle: a, ...plate }), up({ vx: -20, angle: -a, ...plate }), 1e-9, "a wing flies tail first as it does nose first"); assert.ok(up({ vx: 20, angle: a, ...plate }) > up({ vx: 20, angle: 0, ...plate }) === a > 0); }
  assert.deepEqual(path({ lift: () => NaN, drag: () => "much" }), path({}), "what is no number counts as the normal one");
});

test("a disc: its whirl holds it as it was thrown and it carries; without one it tumbles and drops", () => {
  for (const v of [14, 20, 28]) { const held = thrown({ ...FLYERS.disc, ...level(v), whirl: v * 6 }), loose = thrown({ ...FLYERS.disc, ...level(v), whirl: 0 }); assert.ok(held.b.x > 1.8 * loose.b.x, `${v} m/s: ${held.b.x} and ${loose.b.x} m`); assert.ok(held.most - held.low < 0.6, `held within ${held.most - held.low}`); assert.ok(loose.most - loose.low > 2, `tumbles by ${loose.most - loose.low}`); }
  const { b, t } = thrown({ ...FLYERS.disc, ...level(20) }); assert.ok(b.x > 30 && b.x < 45 && t > 2.5 && t < 4.5, `a good throw: ${b.x} m in ${t} s`);
  let w = createBodies({ gravity: 0, ground: false, air: 0 }), d = w.add({ whirl: 60, fades: 3, spin: 2 }); run(w, 3); near(d.whirl, 60 / Math.E, 0.1, "a third left"); near(d.spin, 0, 1e-9, "held where nothing blows as well"); w = createBodies({ air: 0 }); d = w.add({ y: 0.5, whirl: 60, vx: 3 }); run(w, 4); assert.equal(d.whirl, 0, "scraped off on the ground");
});

test("a tail: it comes round to its trim, doesn't swing past however stiff, to the left as to the right, and a glider finds its own way", () => {
  for (const tail of [0.3, 5, 1000]) for (const trim of [-0.3, 0, 0.2]) { const w = createBodies({ gravity: 0, ground: false }), b = w.add({ vx: 30, angle: 1, tail, trim, drag: 0, mass: 50 }), c = w.add({ vx: -30, angle: Math.PI - 1, tail, trim, drag: 0, mass: 50 }); run(w, 40); assert.ok(b.vx > 28.4, `what the turning takes: ${b.vx}`); near(b.angle, trim, 0.01, `tail ${tail}`); near(c.angle, Math.PI - trim, 0.01, "to the left"); }
  const quick = (tail, v) => { const w = createBodies({ gravity: 0, ground: false }), b = w.add({ radius: 1, mass: 4, drag: 0, vx: v, tail, trim: 0.4 }); let t = 0, most = 0; for (let i = 0; i < 400; i++) { w.step(); if (b.angle < 0.36) t += 1 / 120; most = Math.max(most, b.angle); } assert.ok(tail < 0.3 || most < 0.4001, `tail ${tail} swings to ${most}`); return t; };
  assert.ok(quick(1, 20) < 0.2 && quick(4, 20) < 0.1 && quick(0.1, 20) > 0.35, `a stiffer one is quicker: ${[0.1, 1, 4].map((k) => quick(k, 20))}`); for (const v of [5, 10, 40]) near(quick(1 * (20 / v) ** 2, v), quick(1, 20), 0.03, `as quick at ${v} m/s with a tail by 1 over its speed squared`);
  const { b, high, gained } = thrown({ ...FLYERS.glider, ...level(5, 0, 0.1) }); assert.ok(b.x > 8 * 1.4, `glides ${b.x} m from 1.5 m`); assert.ok(high < 1.8 && gained <= 1e-12);
  const swoops = thrown({ ...FLYERS.glider, ...level(8, 0.2), y: 6 }); assert.ok(swoops.high > 7.5 && swoops.b.x > 20); const again = thrown({ ...FLYERS.glider, ...level(8, 0.2), y: 6 }, { step: 1 / 960 }); near(swoops.b.x, again.b.x, 1, "with steps an eighth as long");
  // Fast enough it loops, over the top and round again: what was its top as it set out stays its top. And thrown to the left it does the same.
  const loops = thrown({ ...FLYERS.glider, ...level(20, 0) }); assert.ok(loops.most > 2 * Math.PI && loops.b.x > 15, `${loops.most}`); const left = thrown({ ...FLYERS.glider, vx: -20, angle: Math.PI - 0.05 }); near(left.b.x, -loops.b.x, 1e-6); near(left.t, loops.t, 1e-9);
});

test("nothing gains energy in still air, whatever a function says, however stiff the tail, and it stays numbers", () => {
  const rnd = dice(91), wild = [() => 1e9, () => -1e9, () => (rnd() - 0.5) * 100, (t) => t * 50, () => NaN, () => undefined, (t, v) => v * v, () => Infinity], any = (l) => l[Math.floor(rnd() * l.length)];
  for (let k = 0; k < 400; k++) {
    const calm = k % 4 > 0, b = { y: 4 + rnd() * 50, vx: (rnd() - 0.5) * 10 ** (1 + rnd() * 4), vy: (rnd() - 0.5) * 100, angle: rnd() * 9, spin: (rnd() - 0.5) * 100, mass: 10 ** (rnd() * 5 - 2), radius: 10 ** (rnd() * 2 - 1.5), lift: rnd() < 0.7 ? any(wild) : rnd() * 9, drag: rnd() < 0.7 ? any(wild) : 0, tail: (rnd() - 0.5) * 10 ** (rnd() * 4), trim: rnd() - 0.5, whirl: rnd() < 0.5 ? (rnd() - 0.5) * 300 : 0 };
    const { gained, b: q } = thrown(b, { seconds: 4, air: rnd() < 0.2 ? 1000 : 1.2, ...(calm ? {} : { windX: 40, windY: 9 }) }); if (calm) assert.ok(gained <= 1e-9, `${k}: ${gained}`); for (const key of ["x", "y", "vx", "vy", "angle", "spin", "whirl"]) assert.ok(Number.isFinite(q[key]), `${key} is ${q[key]}`); assert.ok(q.y >= q.radius - 1e-9);
  }
  for (const key of ["tail", "trim", "whirl", "fades"]) for (const v of [NaN, Infinity, -Infinity, 1e30, "a", null]) { const w = createBodies(), b = w.add({ ...FLYERS.disc, ...level(20) }); b[key] = v; run(w, 2); assert.ok(Number.isFinite(b.x + b.angle + b.whirl), `${key} ${v}`); }
});

test("what wing() made can't be added to: it is said, once, and it flies on as with the normal number", () => {
  const was = console.warn, said = []; console.warn = (t) => said.push(t); try {
    for (const spoil of [(b) => { b.drag += 0.1; }, (b) => { b.lift *= 0.5; }]) { said.length = 0; const w = createBodies(), b = w.add({ ...wing({}), y: 5, vx: 9 }); w.step(); assert.equal(said.length, 0); spoil(b); run(w, 1); assert.equal(said.length, 1); assert.match(said[0], /^fried-body: (drag has become a string, so it counts as 0.47|lift has become NaN, so it counts as 0)\. .*the shape you gave it/); assert.ok(Number.isFinite(b.x + b.y)); }
  } finally { console.warn = was; }
});

test("carries: whether the air can hold it, and whether it glides at all", () => {
  // At the best angle, flying level, what is over 1 lifts it, by just so much.
  for (const v of [3, 4.2, 6, 12]) { const w = createBodies(), b = w.add({ ...FLYERS.glider, tail: 0, y: 50, vx: v, angle: 0.3 }), c = w.carries(b); w.step(); near(b.vy, (c - 1) * 9.81 * w.stepTime, 9.81 * w.stepTime * 0.03 * Math.max(1, c), `${v} m/s: ${c}`); }
  const w = createBodies(), brick = w.add({ mass: 2.5, radius: 0.1, vx: 20 }), ball = w.add({ lift: 0.5, vx: 20, mass: 3 }); assert.equal(w.carries(brick), 0); near(w.carries(ball), (0.6 * Math.PI * 0.25 * 0.5 * 400) / 3 / 9.81, 1e-12); ball.pull = 0; assert.equal(w.carries(ball), Infinity); ball.pull = 1; w.air = 0; assert.equal(w.carries(ball), 0);
  // The rule with it: over 1 for 0.12 s it glides, under 0.8 for 0.2 s it doesn't. A disc that slows down says so once and not in flickers.
  let glides = false, waits = 0, turned = 0; const long = thrown({ ...FLYERS.disc, ...level(20), y: 30 }, { each: ({ b, w }) => { const c = w.carries(b); waits = glides ? (c < 0.8 ? waits + w.stepTime : 0) : c > 1 ? waits + w.stepTime : 0; if (waits > (glides ? 0.2 : 0.12)) { glides = !glides; waits = 0; turned++; } } }); assert.ok(turned >= 1 && turned <= 4, `${turned} in ${long.t} s`);
});

const still = (w, n) => { for (let i = 0; i < 120 * n; i++) { w.step(); w.meetAll(); } };
test("asleep: only where it is asked for, once it has lain still, and it wakes as the same body from whatever happens to it", () => {
  const never = createBodies(), n = never.add({ y: 0.5 }); run(never, 5); assert.equal(n.asleep, false);
  const ways = { force: (b) => (b.forceX = 30), speed: (b) => (b.vx = 2), moved: (b) => (b.y += 3), turned: (b) => (b.angle += 1), held: (b) => (b.held = true), hit: (b, w) => w.hit(b, { mass: 1 }, { speed: 20 }), shove: (b, w) => w.shove(b, 5, 5), dent: (b, w) => w.dent(b, 4), weigh: (b, w) => w.weigh(b, 9), place: (b, w) => w.place(b, 4, 4), split: (b, w) => w.split(b), wake: (b, w) => w.wake(b), all: (b, w) => w.wake(), gravity: (b, w) => (w.gravity = 3), strike: (b, w) => w.strike(b, { nx: 1, ny: 0, vx: 4, mass: 2 }) };
  for (const [name, go] of Object.entries(ways)) { const w = createBodies({ rest: 0.5 }), b = w.add({ x: 3, y: 2, mass: 5, bounce: 0.4, soft: 1 }), c = w.add({ x: 30, y: 0.5 }); run(w, 6); assert.ok(b.asleep && c.asleep && b.vx === 0 && b.landed === 0, name); go(b, w); w.step(); assert.equal(b.asleep, false, name); assert.equal(w.list[0], b); if (!["all", "gravity"].includes(name)) assert.equal(c.asleep, true, "and nobody else"); }
  const w = createBodies({ rest: 0.5 }), b = w.add({ y: 0.5 }); run(w, 0.4); assert.equal(b.asleep, false); run(w, 0.3); assert.equal(b.asleep, true); assert.equal(w.hit(b, { mass: 1 }, { speed: -20 }), 0); assert.equal(b.asleep, true, "a miss wakes nobody"); const again = createBodies({ rest: 0.5 }).add(JSON.parse(JSON.stringify(b))); assert.equal(again.asleep, true);
  for (const o of [{ vx: 1, roll: 0, grip: 0 }, { y: 50 }]) { const q = createBodies({ rest: 0.5, air: 0 }), s = q.add({ y: 0.5, ...o }); run(q, 2); assert.equal(s.asleep, false, "what slides or falls doesn't"); }
});

test("asleep: what moves wakes what it touches, a heap goes to sleep, a knock doesn't wake all of it, and nothing is left hanging", () => {
  let w = createBodies({ rest: 0.5 }), a = w.add({ y: 0.5, mass: 5 }), b = w.add({ x: -4, y: 0.5, mass: 5, vx: 0 }); run(w, 1); assert.ok(a.asleep && b.asleep); w.shove(b, 15, 0); still(w, 2); assert.ok(!a.asleep && a.x > 0.05, `pushed to ${a.x}`); still(w, 12); assert.ok(a.asleep && b.asleep);
  // The blow it wakes from is the blow it would have had awake.
  const blow = (rest) => { const q = createBodies({ rest }), l = q.add({ y: 0.5, mass: 5 }); run(q, 1); const r = q.add({ x: -3, y: 0.5, mass: 2, vx: 20 }); still(q, 0.5); return [l.x, l.vx, r.x, r.vx]; }; blow(0.5).forEach((v, i) => near(v, blow(0)[i], 1e-9));
  w = createBodies({ rest: 0.5 }); for (let i = 0; i < 12; i++) w.add({ x: ((i * 7) % 5) * 0.05, y: 1 + i * 1.02, mass: 1 + (i % 3), bounce: 0.3, soft: i % 2 }); still(w, 20); assert.ok(w.list.every((q) => q.asleep), "twelve"); w.shove(w.list[0], 4, 3); still(w, 0.02); assert.ok(w.list.filter((q) => q.asleep).length >= 6); still(w, 8); assert.ok(w.list.every((q) => q.asleep));
  w = createBodies({ rest: 0.5, ground: false }); w.add({ y: -20, radius: 20, held: true }); const p = [0, 1, 2, 3].map((i) => w.add({ y: 0.5 + i * 0.999, mass: 2, bounce: 0, roll: 5 })); still(w, 6); assert.ok(p.every((q) => q.asleep), "a column on something held"); w.remove(p[0]); still(w, 4); near(p[1].y, 0.5, 0.05); near(p[3].y, 2.5, 0.1);
});

test("wedged between two it falls asleep as well, however steep they hold it, and a heap does where all but a few turned on the spot", () => {
  for (const d of [1.2, 1.5, 1.8, 1.9]) { const w = createBodies({ rest: 0.5 }); for (const x of [-d / 2, d / 2]) w.add({ x, y: 0.5, held: true }); const b = w.add({ x: 0.02, y: 2 }); let at = 0; for (let i = 0; i < 1200 && !at; i++) { w.step(); w.meetAll(); if (b.asleep) at = i / 120; } assert.ok(at && at < 4 && b.y > 0.7, `${d} m apart: ${at} s, ${b.y}`); }
  let awake = 0; for (let k = 1; k <= 6; k++) { const rnd = dice(k), w = createBodies({ rest: 0.5, ground: { height: (x) => (Math.abs(x) > 9 ? 3 : 0) } }); for (let i = 0; i < 15; i++) w.add({ x: rnd() * 4 - 2, y: 1 + i * 0.5, radius: 0.2 + rnd() * 0.2, bounce: 0.3 }); for (let i = 0; i < 40 * 120; i++) { w.step(); w.meetAll(); } awake += w.list.filter((b) => !b.asleep).length; } assert.ok(awake <= 6, `${awake} of 90 awake after 40 s`);
});

test("put to sleep by hand it stops where it is, in the air too, until something happens to it, with or without rest", () => {
  for (const rest of [0, 0.5]) { const w = createBodies({ rest }), b = w.add({ y: 5, vx: 4, soft: 1, bounce: 0.6 }), c = w.add({ x: 30, y: 5 }); run(w, 0.3); const { x, y } = b; assert.equal(w.sleep(b), b); run(w, 2); assert.deepEqual([b.x, b.y, b.vx, b.vy, b.wide], [x, y, 0, 0, 1]); assert.ok(b.asleep && !(c.y > 4)); if (!rest) assert.ok(!c.asleep, "nobody else falls asleep"); w.shove(b, 1, 0); run(w, 0.1); assert.ok(!b.asleep && b.y < y); }
  const w = createBodies({ gravity: 0, air: 0 }), still = w.add({ x: 5, y: 9 }), ball = w.add({ y: 9, vx: 6 }); w.sleep(still); for (let i = 0; i < 240; i++) { w.step(); w.meetAll(); } assert.ok(!still.asleep && still.vx > 3, "hit, it flies on"); w.sleep(still); w.gravity = 5; run(w, 0.5); assert.ok(!still.asleep && still.vy < 0, "a changed gravity wakes it"); still.held = true; w.sleep(still); assert.equal(still.asleep, false, "what is held stays held");
});

test("something with sides comes round on top of the water, and lies on the side it is told to", () => {
  for (const angle of [0.7, -0.7, 2.2, 0.2]) { const w = createBodies({ ground: { height: () => -5 }, place: () => ({ water: 0 }) }), b = w.add({ y: 1, angle, sides: 4, radius: 0.4, mass: 134, float: 1 }); run(w, 6); const q = Math.PI / 2; near(b.angle, Math.round(angle / q) * q, 0.01, `in at ${angle}`); near(b.wet, 0.5, 0.01); }
  const lie = (o, angle) => { const w = createBodies(), b = w.add({ y: 2, angle, rim: 1, ...o }); run(w, 4); return ((b.angle % Math.PI) + Math.PI) % Math.PI; }; for (const a of [0.3, 1.2, 2, 2.9]) { const flat = lie({ sides: 2 }, a); assert.ok(flat < 0.01 || flat > Math.PI - 0.01, `${flat}`); near(lie({ sides: 2, lies: Math.PI / 2 }, a), Math.PI / 2, 0.01, "one drawn upright"); }
  const w = createBodies({ place: () => ({ water: true }) }), a = w.add({ y: 0.9, float: 1 }); run(w, 0.1); assert.equal(a.wet, 0, "a mark of a game's own is no level");
});

test("the ground's own glue holds what isn't sticky itself, on the flat, on a wall and hanging", () => {
  let w = createBodies({ ground: { surface: () => ({ tack: 9 }) } }), b = w.add({ y: 3 }), top = 0, down = false; for (let i = 0; i < 400; i++) { w.step(); down ||= b.landed > 0; if (down) top = Math.max(top, b.y); } near(top, 0.5, 1e-9); w.shove(b, 0, 5); run(w, 0.1); near(b.y, 0.5, 1e-9); w.shove(b, 0, 12); run(w, 0.1); assert.ok(b.y > 0.7, "a kick harder than the glue takes it off");
  const hung = (on) => { const q = createBodies({ air: 0 }), c = q.add({ y: 5, vx: 3 }); q.strike(c, { nx: -1, ny: 0 }, on); run(q, 1); return c.y; }; near(hung({ tack: 9, bounce: 0 }), 5, 1e-9); assert.ok(hung({ bounce: 0 }) < 1);
  const path = (on, stick) => { const q = createBodies({ ground: { surface: () => on } }), c = q.add({ y: 6, vx: 4, bounce: 0.8, stick }); run(q, 3); return [c.x, c.y, c.vx, c.spin]; }; assert.deepEqual(path({ tack: 2 }, 0), path({}, 2), "the same as if it were its own"); assert.deepEqual(path({ tack: 1 }, 1), path({}, 2));
});

test("water with a level: it lies as deep as it is heavy and lies still, sinks when it is too heavy, drifts with the flow, and a cork doesn't jump about", () => {
  const sea = { water: 0 }, V = (r) => (4 / 3) * Math.PI * r ** 3, drop = (part, r, more = {}) => { const w = createBodies({ ground: { height: () => -6 }, place: () => sea, ...more }), b = w.add({ y: 2, radius: r, mass: part * 1000 * V(r), float: 1 }); run(w, 25); let hi = -9, lo = 9; for (let i = 0; i < 600; i++) { w.step(); hi = Math.max(hi, b.y); lo = Math.min(lo, b.y); } assert.ok(hi - lo < 1e-5 * Math.max(1, r), `${part} of ${r}: still by ${hi - lo}`); return b; };
  for (const r of [0.05, 0.5, 3]) for (const part of [0.01, 0.1, 0.5, 0.9]) near(drop(part, r).wet, part, 0.0015, `${part} as heavy as water, ${r} m`); near(drop(0.5, 0.5).y, 0, 0.001, "half as heavy: half under"); assert.equal(drop(1.2, 0.5).y, -5.5, "on the bottom"); near(drop(0.5, 0.5, { gravity: 78 }).wet, 0.5, 0.001, "in a game's own units too");
  const w = createBodies({ ground: { height: () => -6 }, place: () => ({ water: 0, flowX: 2 }) }), b = w.add({ y: 0, mass: 200, float: 1 }); run(w, 10); near(b.vx, 2, 0.05, "drifts"); const oil = createBodies({ ground: false, place: () => ({ water: 1, thick: 800 }) }), c = oil.add({ y: 1, mass: 400 * V(0.5), float: 1 }); run(oil, 20); near(c.wet, 0.5, 0.002);
  const dry = (p) => { const q = createBodies({ place: () => p }), d = q.add({ y: 9, vx: 5, float: 1 }); run(q, 4); return [d.x, d.y, d.vx, d.wet]; }; assert.deepEqual(dry({ water: -1 }), dry({})); assert.deepEqual(dry({ water: NaN }), dry({}));
});

test("place may answer a push, and hands it to whoever is there", () => {
  const warm = { forceY: 60, forceX: 5 }, w = createBodies({ air: 0, place: (x) => (x > 10 ? warm : null) }), a = w.add({ x: 20, y: 5, mass: 5 }), b = w.add({ y: 5, mass: 5 }); w.step(); near(a.vy, (60 / 5 - 9.81) / 120, 1e-12); near(a.vx, 1 / 120, 1e-12); near(b.vy, -9.81 / 120, 1e-12); a.forceX = 5; w.step(); near(a.vx, 3 / 120, 1e-12, "beside its own");
});

test("a game's own mark is taken by add, kept by split, and goes round through JSON", () => {
  const w = createBodies(), gnome = { hat: "red" }, b = w.add({ y: 3, mass: 4, data: gnome }), c = w.split(b); assert.equal(b.data, gnome); assert.equal(c.data, gnome); assert.equal(w.add({}).data, null); assert.deepEqual(w.add(JSON.parse(JSON.stringify(b))).data, gnome); assert.equal(w.join(b, w.add({ data: "other" })).data, gnome); w.remove(b); assert.equal(w.add(b).data, gnome); assert.throws(() => w.add({ tag: "gnome" }), /no tag/);
});

test("hit says what share stayed in the bat; crosses takes a box's own speed and forgets it again", () => {
  const w = createBodies(), out = {}, hit = (mass, at) => { const b = w.add({ y: 3, mass }); w.hit(b, { mass: 2, length: 1, sweet: 0.7 }, { speed: 30, at }, out); return out.share; }; near(hit(2, 0.7), 0.5, 1e-12); near(hit(0.02, 0.7), 0.02 / 2.02, 1e-12); assert.ok(hit(1e5, 0.7) > 0.999 && hit(2, 0.2) > 0.6, "away from the sweet spot more of it stays"); w.hit(w.add({ y: 3 }), { mass: 2 }, { speed: -30 }, out); assert.equal(out.share, 0);
  const at = {}, b = w.add({ y: 3, vx: 30 }), box = { x: 0.7, y: 3, w: 0.2, h: 2 }; w.step(); assert.ok(w.crosses(b, { ...box, vx: -5, mass: 2 }, at)); assert.deepEqual([at.vx, at.vy, at.mass], [-5, 0, 2]); assert.ok(w.crosses(b, box, at)); assert.deepEqual([at.vx, at.vy, at.mass], [0, 0, Infinity]); const own = { vy: 30, mass: 2 }; w.crosses(b, box, own); assert.deepEqual([own.vy, own.mass], [30, 2], "what the game wrote there itself is the game's, as before");
});

test("sides: it tumbles over its corners, lies down on one, and slides instead of rolling", () => {
  for (const sides of [2, 3, 4, 6]) for (const slope of [0, 0.2]) { const w = createBodies({ rest: 0.5, ground: { height: (x) => x * slope, slope: () => slope } }), b = w.add({ y: 3, vx: 5, sides, angle: 0.4, spin: -2, bounce: 0.2, grip: 0.8 }); run(w, 6); const turn = (2 * Math.PI) / sides, off = (b.angle - Math.atan(slope)) / turn; near(off, Math.round(off), 1e-9, `${sides} sides on ${slope}`); assert.equal(b.spin, 0); assert.ok(b.asleep, "and still"); }
  const roll = (sides) => { const w = createBodies({ air: 0 }), b = w.add({ y: 0.5, vx: 6, spin: -12, sides }); run(w, 30); return b.x; }; assert.ok(roll(4) < 0.35 * roll(0) && roll(4) > 1, `${roll(4)} and ${roll(0)} m`); assert.ok(roll(4) < roll(8));
  for (const sides of [NaN, 1, -3, 99, "a"]) { const w = createBodies(), b = w.add({ y: 2, vx: 3 }); b.sides = sides; run(w, 3); assert.ok(Number.isFinite(b.x + b.angle)); }
});

test("nothing new gains energy or breaks, all of it at once, however far a game goes", () => {
  const rnd = dice(17); for (let k = 0; k < 250; k++) {
    const sea = { water: rnd() < 0.7 ? rnd() * 4 - 2 : undefined, thick: 10 ** (rnd() * 6 - 1), flowX: rnd() < 0.3 ? rnd() * 1e6 : 0 }, on = { tack: rnd() < 0.5 ? rnd() * 20 : 0 }, w = createBodies({ rest: rnd() * 0.5, place: () => sea, ground: { height: (x) => Math.sin(x / 4) - 2, surface: () => on } });
    for (let i = 0; i < 5; i++) w.add({ x: rnd() * 5, y: rnd() * 6, vx: (rnd() - 0.5) * 60, mass: 10 ** (rnd() * 6 - 3), radius: 0.1 + rnd(), float: rnd() * 3, sides: Math.floor(rnd() * 7), soft: rnd(), stick: rnd() });
    for (let i = 0; i < 480; i++) { w.step(); w.meetAll(); if (i % 90 === 50) { const b = w.list[Math.floor(rnd() * 5)]; w.shove(b, rnd() * b.mass * 9, rnd() * b.mass * 9); } } for (const b of w.list) { assert.ok(Number.isFinite(b.x + b.y + b.vx + b.vy + b.angle + b.spin + b.wet + b.wide), `${k}`); assert.ok(b.y - b.radius >= Math.sin(b.x / 4) - 2 - 1e-6); }
  }
  for (const part of [0.001, 0.3, 0.95]) { const w = createBodies({ air: 0, ground: false, place: () => ({ water: 0 }) }), b = w.add({ y: 3, mass: part * 523.6, float: 1 }); let top = 3, was = 1; for (let i = 0; i < 2400; i++) { w.step(); if (b.vy <= 0 && was > 0) { assert.ok(b.y <= top + 1e-9, `${part}: ${b.y} after ${top}`); top = b.y; } was = b.vy; } }
});

test("mistakes are told: a name it doesn't know, what isn't a number, a view there isn't, a step of nothing", () => {
  const w = createBodies(); assert.throws(() => w.add({ weight: 3 }), /no weight; it has .*mass/); assert.throws(() => w.add({ mass: "3" }), /mass is "3"; it is a number, normally 1/); assert.throws(() => w.add({ x: NaN }), /x is/); assert.throws(() => createBodies({ view: "front" }), /"side".*"top"/); assert.throws(() => createBodies({ step: 0 }), /1 \/ 120/);
  assert.equal(slowed(3, 5), 0); assert.equal(slowed(-3, 1), -2); assert.equal(w.list.length, 0); const b = w.add(); assert.ok(w.remove(b)); assert.equal(w.remove(b), false);
  for (const [name, [normal, least, most]] of Object.entries(BODY)) { assert.equal(b[name], normal, name); assert.ok(least <= normal && normal <= most); }
});

test("a step throws next to nothing away, with one body or with 36", () => {
  for (const [count, view] of [[1, "side"], [36, "side"], [36, "top"], [36, "meet"]]) {
    const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=64", "--max-semi-space-size=64", fileURLToPath(new URL("helpers/body-cost.mjs", import.meta.url)), String(count), view], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr); const { bytes, us } = JSON.parse(r.stdout); assert.ok(bytes < 400 * count, `${bytes} bytes a step for ${count}`); assert.ok(us < 100 * Math.max(1, count / 4), `${us} µs a step for ${count}`);
  }
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("its types: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/body.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

// ---- the pages
const { createApp, PICKS, SLIDERS } = await import("../examples/body/app.js"), glide = await import("../examples/glide/app.js"), pond = await import("../examples/pond/app.js");
const { createMouse } = await import("../addons/fried-probe.js");
function page(w, h, make = createApp) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = make({ canvas: canvas(), over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick((ms += 50)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => c || 32)), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]; };
  const find = (name) => { for (let y = name.startsWith("sound") ? 0 : app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) return [x, y]; } assert.fail(`no ${name}`); };
  const sliders = () => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) if (/kg/.test(line(y))) return y; return -1; };
  return { app, run, line, spot, find, mouse, over, sliders, press(name) { const [x, y] = find(name); mouse.click(spot(x + 1, y)); run(0.1); } };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-body's page at ${w} x ${h}: every slider and button whole, big enough for a finger, and each does its work`, () => {
  const p = page(w, h), { app } = p; p.run(0.5); const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w); assert.ok((3 * r.height) / app.hud.rows >= 40); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`);
  for (const s of SLIDERS) {
    while (!app.shown.includes(s)) p.press("more"); const name = s.id === "heft" || s.id === "fast" ? "bat" : s.id, y0 = s.id === "fast" && w < 700 ? 3 : 0, [x, y] = s.id === "fast" && w >= 700 ? [p.line(p.sliders()).indexOf("bat", 9), p.sliders()] : s.id === "heft" || s.id === "fast" ? [1, p.sliders() + y0] : p.find(s.id); p.mouse.drag([p.spot(x, y), p.spot(x + 5, y + 1), p.spot(x + 99, y + 5)]); p.run(0.1); assert.equal(app.set[s.id], s.to, `${s.id} all the way up, though the finger strays`); assert.ok(p.line(y).includes(name) && p.line(y).includes(s.say(s.to)));
    p.mouse.click(p.spot(x, y + 1)); p.run(0.1); assert.equal(app.set[s.id], s.from, "and a tap at its left end puts it down"); app.set[s.id] = s.at;
  }
  app.start(); p.run(0.5); p.press("HIT IT"); p.run(2); assert.ok(app.mine[0].x > 8, "hit, it flies"); assert.match(p.line(0), /^ GRASS .* m, best \d+ $/);
  p.press("split"); p.press("split"); assert.equal(app.bodies.list.length, 4); p.press("join"); assert.equal(app.bodies.list.length, 1); near(app.mine[0].mass, 4, 1e-9); near(app.mine[0].radius, 0.5, 1e-9);
  p.press("+35"); assert.equal(app.bodies.list.length, 36); assert.match(p.line(2), /^ 36 bodies: /); p.run(3); p.press("-35"); assert.equal(app.bodies.list.length, 1); p.press("start"); near(app.mine[0].x, 4, 1e-6);
  p.mouse.click(p.spot(app.hud.cols >> 1, 9)); p.run(1); assert.ok(app.mine[0].x > 5, "a tap on the picture hits it too"); p.press("sound on"); assert.equal(app.sound.on, false); p.press("sound off"); assert.equal(app.sound.on, true);
  const line2 = () => p.line(2).trim(); for (const [id, light, heavy] of [["bat", /back 9\.0, it 11 m/, /back 19, it 0\.8/], ["hammer", /hammer 5\.6, it 13 m/, /back 5\.9, it 1\.7/], ["boot", /boot 1\d, it 1\d/, /boot [345]\.\d, it [34]\.\d/], ["cannon", /cannon 1\d\d, it 2\d\d/, /back \d+, it 2\d m/], ["car", /car 14, it 18/, /car 13, it 1\d m/]]) for (const [kg, says] of [[4, light], [65, heavy]]) { app.start(); app.set.weight = kg; const y = Array.from({ length: app.hud.rows }, (_, i) => i).find((i) => /bat.*hammer.*boot/.test(p.line(i))); p.mouse.click(p.spot(p.line(y).indexOf(id) + 1, y)); p.run(0.1); app.start(); p.press("HIT IT"); p.run(1.2); assert.match(line2(), says, `${id} on ${kg} kg`); assert.ok(line2().length < app.hud.cols); } app.set.weight = 4; app.start(); for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols);
});

test("fried-body's page: over every kind of ground, with anything on the sliders, it stays in the picture", () => {
  const p = page(360, 740), { app } = p, rnd = dice(3), names = new Set(); p.run(0.1); for (let k = 0; k < 60; k++) { app.choose(PICKS[k % 5]); for (const s of SLIDERS) app.set[s.id] = s.from + (s.to - s.from) * rnd(); app.start(); app.mine[0].x = 340 * rnd(); app.mine[0].y = 12; p.press("HIT IT"); p.run(1.5); names.add(p.line(0).trim().split("  ")[0]); const b = app.mine[0]; assert.ok(Number.isFinite(b.x + b.y)); assert.ok([...app.grid.bg].some((c) => c === 0xfff8ea || c === 0x2a1208) || b.radius < 0.45 || app.zoom > 1, "its face can be seen"); }
  assert.equal(names.size, 7, [...names].join());
});

for (const [w, h] of [[280, 653], [280, 560], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the page with four things to throw at ${w} x ${h}: sliders and buttons whole, each does its work, and every throw stays in the picture`, () => {
  const p = page(w, h, glide.createApp), { app } = p; p.run(0.3); const near0 = app.zoom, r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && (3 * r.height) / app.hud.rows >= 40); assert.ok(app.grid.n <= 20000, `${app.grid.n} characters`); assert.match(p.line(2), /tap the field to throw it/);
  for (const t of glide.THINGS) {
    p.press(t.id); assert.equal(app.pick, t);
    for (const s of glide.SLIDERS) { const [x, y] = p.find(s.id), start = app.sets[t.id][s.id]; for (const [to, v] of [[99, s.to], [-99, s.from]]) { p.mouse.drag([p.spot(x + 3, y), p.spot(x + 5, y + 1), p.spot(x + to, y + 1)]); p.run(0.1); assert.equal(app.sets[t.id][s.id], v, `${t.id} ${s.id}`); assert.match(p.line(y), new RegExp(`(^| )${s.id} +${s.say(v).replace("+", "\\+")}( |$)`)); } app.sets[t.id][s.id] = start; }
    p.press("THROW IT"); p.run(0.5); assert.match(p.line(2), t.id === "brick" || t.id === "ball" ? /air holds none/ : /air holds \d+%/); p.run(12); assert.ok(app.now.down && !app.now.b, "it comes to rest"); assert.match(p.line(1), / [\d.]+ m /); assert.match(p.line(2), t.id === "brick" || t.id === "ball" ? /it only fell/ : /it glided/);
  }
  const far = Object.fromEntries(app.throws.map((n) => [n.thing.id, n.far])); assert.ok(far.disc > far.ball && far.ball > far.brick && far.glider > 12, JSON.stringify(far)); p.press("clear"); assert.equal(app.throws.length, 0); assert.equal(app.zoom, near0);
  p.mouse.click(p.spot(app.hud.cols >> 1, 8)); assert.equal(app.throws.length, 1, "a tap on the field throws too"); const rnd = dice(5);
  for (let k = 0; k < 24; k++) { const t = glide.THINGS[k % 4]; p.press(t.id); for (const s of glide.SLIDERS) app.sets[t.id][s.id] = s.from + (s.to - s.from) * rnd(); p.press("THROW IT"); for (let i = 0; i < 12; i++) { p.run(0.5); const at = app.where(); assert.ok(at.x > 0 && at.x < app.grid.cols && at.y > 0 && at.y < app.grid.rows, `${t.id} at ${JSON.stringify(at)}`); } for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols); assert.ok(app.throws.length <= 5); }
});

for (const [w, h] of [[280, 653], [280, 560], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the page with mud and a pond at ${w} x ${h}: what is dropped sticks, floats or sinks, falls asleep and is knocked awake`, () => {
  const p = page(w, h, pond.createApp), { app } = p; p.run(0.3); const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && (3 * r.height) / app.hud.rows >= 40); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`); assert.match(p.line(0), /^ 0 things, 0 asleep/); assert.match(p.line(2), /tap the sky to drop one/);
  for (const s of pond.SLIDERS) { const [x, y] = p.find(s.id), start = app.set[s.id]; for (const [to, v] of [[99, s.to], [-99, s.from]]) { p.mouse.drag([p.spot(x + 1, y), p.spot(x + 3, y + 1), p.spot(x + to, y + 1)]); p.run(0.1); near(app.set[s.id], v, 1e-9); assert.ok(p.line(y).includes(s.say(v).split(" ").slice(0, 2).join(" "))); } app.change(s, start); }
  p.press("clear"); for (const [id, x] of [["ball", 0.15], ["crate", 0.45], ["stone", 0.55], ["cork", 0.85]]) { p.press(id); assert.equal(app.pick.id, id); app.drop(app.wide * x, 3 + app.bodies.list.length * 0.4); }
  p.run(25); const [ball, crate, stone, cork] = app.bodies.list; assert.ok(ball.asleep && cork.asleep && stone.asleep, "asleep on the mud, on the grass and down in the pond"); assert.ok(!crate.asleep && crate.wet > 0.3 && crate.wet < 0.75, `the crate lies half under: ${crate.wet}`); assert.ok(stone.y < -1.5); assert.match(p.line(0), /^ 4 things, 3 asleep/); assert.match(p.line(1), /^ 1 being worked out/); const zs = []; for (let y = 3; y < app.hud.rows - app.foot; y++) if (/z/.test(p.line(y))) zs.push(y); assert.ok(zs.length, "a z over who sleeps");
  const seat = p.over.getBoundingClientRect(), uw = seat.width / app.hud.cols, zy = zs.find((y) => p.line(y).indexOf("z") < app.hud.cols * 0.3), zx = p.line(zy).indexOf("z"); p.mouse.click(p.spot(zx, zy + Math.max(1, Math.round((ball.radius / app.eye.u) * (w / app.grid.cols) / (uw * 2))))); p.run(0.1); assert.ok(!ball.asleep && ball.vy > 1, "a tap on a sleeping one knocks it awake"); assert.equal(app.bodies.list.length, 4);
  p.mouse.click(p.spot(app.hud.cols >> 1, 5)); assert.equal(app.bodies.list.length, 5, "a tap in the sky drops one"); p.press("shake"); assert.ok(app.bodies.list.every((b) => !b.asleep));
  for (let k = 0; k < 5; k++) { p.press("DROP 12"); p.run(3); for (const b of app.bodies.list) assert.ok(b.x > 0 && b.x < app.wide && b.y > -3.2, `${b.data.id} at ${b.x}, ${b.y}`); for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols); } assert.equal(app.bodies.list.length, 40); p.press("clear"); p.run(0.1); assert.match(p.line(0), /^ 0 things/);
});
