// fried-solid: things with corners. Measured against what a school book gives, and pushed past anything sensible.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { box, createSolids, measure, SOLID } from "../addons/fried-solid.js";

const flat = { height: () => 0 }, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || "value"}: ${a}, expected ${b} give or take ${by}`);
const run = (w, seconds, each) => { for (let i = 0, n = Math.round(seconds / w.stepTime); i < n; i++) w.step(each); };
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test("fried-solid: weight, middle and how hard it is to turn, out of the shape", () => {
  const q = measure({ points: box(2, 1, 3, 4) }); near(q.area, 2, 1e-12); near(q.x, 3, 1e-12); near(q.y, 4, 1e-12); near(q.turns, (4 + 1) / 12, 1e-12);
  const w = createSolids(), b = w.add({ shapes: [{ points: box(1, 1, 0, 0), density: 100 }, { points: box(1, 1, 1, 0), density: 300 }] });
  near(b.mass, 400, 1e-9); near(b.cx, 0.75, 1e-12); near(b.turns, 400 / 6 + 100 * 0.75 ** 2 + 300 * 0.25 ** 2, 1e-9);
  const ball = w.add({ radius: 0.5, density: 1000 }); near(ball.mass, (1000 * 4 * Math.PI * 0.125) / 3, 1e-9, "a ball weighs what a ball does");
  const wound = w.add({ points: [0, 0, 0, 1, 1, 1, 1, 0] }); near(wound.mass, SOLID.density, 1e-9, "points the other way round are turned");
});

test("fried-solid: it falls as in the school book, and lies still on its side", () => {
  const w = createSolids(), b = w.add({ y: 100 }); run(w, 2); near(b.y, 100 - 0.5 * 9.81 * 4, 0.1);
  const g = createSolids({ ground: flat }), c = g.add({ y: 3, angle: 0.3, w: 1, h: 0.5 }); run(g, 4); near(c.y, 0.25, 0.006); near(Math.sin(2 * c.angle), 0, 1e-3); assert.ok(c.asleep); assert.equal(c.vx, 0);
});

test("fried-solid: on a slope it stays under its grip and slides over it, as fast as it should", () => {
  for (const deg of [15, 25, 30, 40]) {
    const a = (deg * Math.PI) / 180, k = Math.tan(a), w = createSolids({ ground: { height: (x) => -k * x, slope: () => -k }, rest: 0 }), b = w.add({ y: 0.5 / Math.cos(a), angle: -a });
    run(w, 2); const gone = Math.hypot(b.x, b.y - 0.5 / Math.cos(a)), should = Math.max(0, 9.81 * (Math.sin(a) - 0.5 * Math.cos(a)) * 2); near(gone, should, 0.02 + should * 0.08, `${deg} degrees`);
  }
});

test("fried-solid: a tower of twelve and a pyramid of 105 stand, and fall asleep", () => {
  const w = createSolids({ ground: flat }), tower = []; for (let i = 0; i < 12; i++) tower.push(w.add({ x: i % 2 ? 0.05 : 0, y: 0.5 + i })); run(w, 5);
  for (const [i, b] of tower.entries()) { near(b.y, 0.5 + i, 0.1); near(b.x, i % 2 ? 0.05 : 0, 0.01); assert.ok(b.asleep); }
  const p = createSolids({ ground: flat }); for (let r = 0; r < 14; r++) for (let i = 0; i < 14 - r; i++) p.add({ x: (i - (14 - r) / 2) * 1.05, y: 0.5 + r }); run(p, 5); const top = p.list[104]; near(top.y, 13.5, 0.15); near(top.x, -0.525, 0.05); assert.ok(p.list.every((b) => b.asleep));
});

test("fried-solid: what slides over the seams of a deck made of planks doesn't catch on them", () => {
  const w = createSolids(), deck = w.add({ held: true, y: 1, shapes: Array.from({ length: 20 }, (_, i) => ({ points: box(1, 0.2, i - 9.5, 0) })) }), crate = w.add({ x: -8, y: 1.35, w: 0.5, h: 0.5, vx: 8, grip: 0.1 }); run(w, 2);
  near(crate.vx, 8 - 9.81 * Math.sqrt(0.05) * 2, 0.01); near(crate.angle, 0, 1e-3);
  const ball = w.add({ x: -9, y: 1.35, radius: 0.25, vx: 4 }); let high = 0; for (let i = 0; i < 120; i++) { w.step(); high = Math.max(high, ball.y); } assert.ok(high < 1.351, `the ball hopped to ${high}`); assert.ok(ball.x > -4); assert.equal(deck.y, 1);
});

test("fried-solid: a cannonball at 300 m/s doesn't go through a plank without touching it", () => {
  for (const x of [-5, -5.3, -6.1, -7.77]) { const w = createSolids(), wall = w.add({ x: 5, w: 0.1, h: 3, pull: 0 }), ball = w.add({ x, radius: 0.05, density: 7200, vx: 300, pull: 0 }), met = []; run(w, 0.2, (a, b, at) => met.push(at.hard)); near(met[0], 300, 1); assert.ok(wall.vx > 1); assert.ok(ball.vx < 100); }
  const g = createSolids({ ground: flat }), b = g.add({ y: 5, radius: 0.05, vy: -400, vx: 100 }); for (let i = 0; i < 30; i++) { g.step(); assert.ok(b.y > -0.02, `under the ground at ${b.y}`); }
});

test("fried-solid: two that meet in the air share their push, and nothing is gained", () => {
  const w = createSolids({ gravity: 0 }), a = w.add({ x: -3, vx: 6, bounce: 1, spin: 1 }), b = w.add({ x: 3, y: 0.3, vx: -2, density: 200, bounce: 1, angle: 0.4 });
  const px = () => a.mass * a.vx + b.mass * b.vx, py = () => a.mass * a.vy + b.mass * b.vy, L = () => [a, b].reduce((s, o) => s + o.turns * o.spin + o.mass * (o.x * o.vy - o.y * o.vx), 0), E = () => w.energy(a) + w.energy(b), was = [px(), py(), L(), E()]; let met = 0;
  run(w, 2, () => met++); assert.ok(met >= 1); near(px(), was[0], 1e-6 * Math.abs(was[0])); near(py(), was[1], 1e-6 * Math.abs(was[0])); near(L(), was[2], 0.02 * Math.abs(was[0])); assert.ok(E() <= was[3] * 1.02, `energy ${was[3]} became ${E()}`); assert.ok(E() > was[3] * 0.6);
});

test("fried-solid: a heap comes to rest and nobody sinks into another", () => {
  const w = createSolids({ ground: flat }), r = dice(5); for (let i = 0; i < 60; i++) w.add({ x: (r() - 0.5) * 6, y: 1 + i * 0.5, angle: r() * 6, ...(i % 4 ? { w: 0.3 + r() * 0.7, h: 0.3 + r() * 0.4 } : { radius: 0.15 + r() * 0.2 }) }); run(w, 15);
  assert.ok(w.list.every((b) => b.y0 > -0.03)); assert.ok(w.list.filter((b) => b.asleep).length >= 58, `${w.list.filter((b) => b.asleep).length} sleep; a ball may roll away`);
});

test("fried-solid: what sleeps costs nothing and wakes by a touch, a shove, or when what it leaned on goes", () => {
  const w = createSolids({ ground: flat }), low = w.add({ y: 0.5 }), high = w.add({ y: 1.5 }); run(w, 2); assert.ok(low.asleep && high.asleep); const y = high.y; w.step(); assert.equal(high.y, y);
  w.remove(low); run(w, 1); near(high.y, 0.5, 0.01); run(w, 1); assert.ok(high.asleep); w.shove(high, high.mass * 2, 0); near(high.vx, 2, 1e-9); run(w, 0.2); assert.ok(high.x > 0.1); run(w, 2); assert.ok(high.asleep); const x = high.x;
  w.add({ x: x - 3, y: 0.3, radius: 0.3, vx: 9 }); run(w, 0.6); assert.ok(high.x > x + 0.01, "the ball woke it"); run(w, 3); high.vy = 4; w.step(); assert.ok(!high.asleep, "a speed wakes it");
});

test("fried-solid: meet is asked first, and hears how hard it will be; no lets them through each other", () => {
  const asked = [], w = createSolids({ gravity: 0, meet: (a, b, at) => { asked.push([at.hard, at.energy, at.partA === a.shapes[0]]); return false; } }), a = w.add({ x: -2, vx: 5 }); w.add({ x: 2, held: true }); run(w, 2);
  assert.equal(asked.length, 1); near(asked[0][0], 5, 1e-9); near(asked[0][1], (a.mass * 25) / 2, 1e-6); assert.ok(asked[0][2]); near(a.x, 8, 1e-6); near(a.vx, 5, 1e-12);
});

test("fried-solid: one that is carried pushes as fast as it is carried", () => {
  const w = createSolids({ ground: flat }), hand = w.add({ x: -2, y: 0.5, held: true }), crate = w.add({ y: 0.5 }); for (let i = 0; i < 90; i++) { hand.x += 2 / 60; w.step(); } near(crate.x - hand.x, 1, 0.03); near(crate.vx, 2, 0.1);
});

test("fried-solid: apart, each piece goes on as its place in the whole did", () => {
  const w = createSolids({ gravity: 0 }), shapes = [0, 1, 2, 3].map((i) => ({ points: box(1, 0.5, i, 0), density: 100 * (i + 1) })), b = w.add({ x: 1, y: 2, vx: 3, vy: -1, spin: 2, angle: 0.5, shapes, data: "mast" });
  const sum = () => w.list.reduce((s, o) => [s[0] + o.mass, s[1] + o.mass * o.vx, s[2] + o.mass * o.vy, s[3] + o.turns * o.spin + o.mass * (o.x * o.vy - o.y * o.vx), s[4] + w.energy(o)], [0, 0, 0, 0, 0]), was = sum(), end = w.spot(b, 3.5, 0), made = w.part(b, [{ shapes: [b.shapes[0]] }, { shapes: b.shapes.slice(1) }]);
  assert.equal(made.length, 2); assert.equal(made[0], b); assert.equal(made[1].data, "mast"); sum().forEach((v, i) => near(v, was[i], 1e-9 * Math.abs(was[i]) + 1e-9)); const now = w.spot(b, 3.5, 0); near(now.x, end.x, 1e-9); near(now.y, end.y, 1e-9); near(w.back(b, now.x, now.y).x, 3.5, 1e-9);
  assert.deepEqual(w.part(b, []), []); assert.equal(w.list.length, 1); assert.throws(() => { w.meet = () => w.part(w.list[0], []); w.add({ x: w.list[0].x, y: w.list[0].y }); run(w, 0.1); }, /not while the step is running/);
});

test("fried-solid: a ray, a place, and what stands between two places", () => {
  const w = createSolids(), a = w.add({ x: 0 }), b = w.add({ x: 5 }), c = w.add({ x: 10, radius: 0.5 }); const at = {}; assert.equal(w.ray(-3, 0, 20, 0, at), a); near(at.x, -0.5, 1e-9); assert.equal(at.nx, -1); assert.equal(at.part, a.shapes[0]); assert.equal(w.ray(0, 0, 4, 0), null); assert.equal(w.ray(7, 0, 20, 0, at), c); near(at.x, 9.5, 1e-9);
  assert.equal(w.pick(5.2, 0.1), b); assert.equal(w.pick(3, 0), null); assert.equal(w.shields(0, 0, 10, 0), 0); assert.equal(w.shields(0, 0, 5, 0), 1); assert.equal(w.shields(0, 2, 10, 2), 1); const hoop = w.add({ x: 30, shapes: [{ points: box(0.2, 3, -2, 0) }, { points: box(0.2, 3, 2, 0) }] }); assert.equal(w.shields(26, 0, 30, 0), 0); assert.equal(w.shields(26, 0, 30, 0, hoop), 1, "what it is meant for doesn't shield itself");
  const plank = w.add({ y: 20, w: 4, h: 0.2, deep: 0.5 }); near(w.facing(plank, 0, 0), 2, 1e-9); near(w.facing(plank, -50, 20), 0.1, 1e-9);
});

test("fried-solid: a surface can be slippery, springy or a belt", () => {
  const go = (on) => { const w = createSolids({ ground: { ...flat, surface: () => on } }), b = w.add({ y: 0.5, vx: 4 }); run(w, 1); return b; }; assert.ok(go({ grip: 0 }).x > 3.9); assert.ok(go(null).x < 1.9); near(go({ vx: 2, grip: 2 }).vx, 2, 0.05);
  const w = createSolids({ ground: { ...flat, surface: () => ({ bounce: 2 }) } }), b = w.add({ y: 5, radius: 0.5, bounce: 0.4 }); let up = 0, was = -1; for (let i = 0; i < 200; i++) { w.step(); if (was < 0 && b.vy > 0) up = b.vy; was = b.vy; if (up) break; } near(up, 0.8 * Math.sqrt(2 * 9.81 * 4.5), 0.4);
});

test("fried-solid: the same calls give the same path, and nothing written into it breaks it", () => {
  const go = () => { const w = createSolids({ ground: { height: (x) => Math.round(x) * 0.1 } }), r = dice(9); for (let i = 0; i < 30; i++) w.add({ x: r() * 8, y: 2 + i * 0.6, angle: r() * 6, w: 0.3 + r(), h: 0.4 }); run(w, 4); return JSON.stringify(w.list.map((b) => [b.x, b.y, b.angle])); }; assert.equal(go(), go());
  const bad = [NaN, Infinity, -Infinity, 1e300, -1e300, undefined, null, "x", 0], r = dice(3), w = createSolids({ ground: { height: (x) => (x > 50 ? NaN : Math.sin(x)) } }); for (let i = 0; i < 12; i++) w.add({ x: i, y: 2 });
  for (let i = 0; i < 3000; i++) { const b = w.list[Math.floor(r() * 12)], k = ["x", "y", "vx", "vy", "angle", "spin", "forceX", "forceY", "twist", "pull"][Math.floor(r() * 10)]; if (i % 3 === 0) b[k] = bad[Math.floor(r() * bad.length)]; w.step(); for (const o of w.list) assert.ok([o.x, o.y, o.vx, o.vy, o.angle, o.spin].every(Number.isFinite), `${k} at ${i}: ${JSON.stringify([o.x, o.y, o.vx, o.vy, o.angle, o.spin])}`); }
});

test("fried-solid: what can't be a thing says why", () => {
  const w = createSolids(); assert.throws(() => w.add({ points: [0, 0, 1, 0] }), /three corners/); assert.throws(() => w.add({ points: [0, 0, 4, 0, 4, 4, 2, 1] }), /points inward/); assert.throws(() => w.add({ density: -1 }), /density/); assert.throws(() => w.add({ x: "3" }), /x is "3"/); assert.throws(() => w.add({ shapes: [] }), /one part or more/); assert.throws(() => w.add({ points: [0, 0, 1, 1, 2, 2] }), /no area/); assert.throws(() => createSolids({ step: 1 }), /0.1 at most/); assert.throws(() => createSolids({ slices: 0 }), /slices/);
});

test("fried-solid: put away as JSON and taken out again it goes on", () => {
  const w = createSolids({ ground: flat }), b = w.add({ y: 3, angle: 0.4, shapes: [{ points: box(1, 0.3) }, { points: box(0.3, 1, 0, 0.65), density: 200 }] }); run(w, 0.3); const v = createSolids({ ground: flat }), c = v.add(JSON.parse(JSON.stringify(b))); near(c.mass, b.mass, 1e-9); run(w, 0.3); run(v, 0.3); near(c.y, b.y, 1e-9); near(c.angle, b.angle, 1e-9);
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-solid: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/solid.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
