// fried-break: things that come apart where they are hit, for as much work as the cracks cost.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createBreaks, cut, TOUGH } from "../addons/fried-break.js";

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || "value"}: ${a}, expected ${b} give or take ${by}`), box = (w, h, x = 0, y = 0) => [x - w / 2, y - h / 2, x + w / 2, y - h / 2, x + w / 2, y + h / 2, x - w / 2, y + h / 2];
const areaOf = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
// The least a world has to be for it: things that lie where they were made.
const weigh = (b) => { b.mass = b.shapes.reduce((m, s) => m + areaOf(s.points) * s.density * s.deep, 0); return b; };
const world = () => ({ list: [], add(shapes, more) { const b = weigh({ shapes, vx: 0, vy: 0, ...more }); this.list.push(b); return b; }, back: (b, x, y, out) => { out.x = x; out.y = y; return out; }, part(b, pieces) { const all = pieces.map((p) => weigh({ vx: b.vx, vy: b.vy, ...p })).sort((p, q) => q.mass - p.mass); Object.assign(b, all[0]); all[0] = b; this.list.push(...all.slice(1)); return all; } });
const wall = (n, m, tough = TOUGH.stone) => { const s = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) s.push({ points: box(0.5, 0.25, i * 0.5, j * 0.25), density: 2000, deep: 0.3, tough }); return s; };
const sum = (l, f) => l.reduce((s, b) => s + f(b), 0), area = (b) => sum(b.shapes, (s) => areaOf(s.points));

test("fried-break: a shape cut in two is two shapes with the same area", () => {
  const two = cut(box(2, 1), 0.3, 0, 0.4, 1); assert.equal(two.length, 2); near(areaOf(two[0]) + areaOf(two[1]), 2, 1e-12); assert.ok(two.every((p) => areaOf(p) > 0.5)); assert.equal(cut(box(2, 1), 5, 0, 0, 1).length, 1, "the line goes past it");
});

test("fried-break: the seams between parts are found, each as long as they touch", () => {
  const w = world(), b = w.add(wall(4, 3)), k = createBreaks(w); k.frame(b); assert.equal(b.joints.length, 3 * 3 + 4 * 2); for (const j of b.joints) { near(j.long, j.b === j.a + 1 ? 0.25 : 0.5, 1e-9); const plain = TOUGH.stone * j.long * 0.3; assert.ok(j.holds >= plain * 0.66 && j.holds <= plain * 1.34); }
});

test("fried-break: a soft blow does nothing however often, a hard one breaks near where it falls, a harder one further out", () => {
  const broken = (energy, times = 1) => { const w = world(), b = w.add(wall(8, 6)), k = createBreaks(w, { seed: 4 }); let made = null; for (let i = 0; i < times; i++) made = k.hit(b, { x: 2, y: 0.5, energy }) || made; return { w, k, made, b }; };
  assert.equal(broken(0.5, 2000).made, null); const some = broken(60), many = broken(900); assert.ok(some.made && some.made.length >= 2); assert.ok(many.made.length > some.made.length + 3, `${some.made.length} and ${many.made.length}`);
  assert.equal(some.made[0], some.b, "the biggest is the one it was"); near(sum(some.w.list, area), 8 * 6 * 0.125, 0.05, "but for crumbs nothing is lost"); assert.ok(some.k.spent <= 60 && some.k.spent > 5);
  const worn = broken(5, 1); assert.equal(worn.made, null); assert.ok(worn.k.worn(worn.b) > 0, "a crack begins"); assert.ok(broken(5, 40).made, "and many of them break it in the end");
});

test("fried-break: a blow says its kick or its work; the same seed breaks the same way, another one otherwise", () => {
  const go = (seed, o) => { const w = world(), b = w.add(wall(6, 4)), k = createBreaks(w, { seed }); k.hit(b, { x: 1, y: 0.5, ...o }); return JSON.stringify(w.list.map((p) => p.shapes.map((s) => s.points))); }, kick = Math.sqrt(2 * 6 * 4 * 0.125 * 2000 * 0.3 * 200);
  assert.equal(go(1, { kick }), go(1, { energy: 200.0000001 })); assert.equal(go(5, { energy: 200 }), go(5, { energy: 200 })); assert.notEqual(go(5, { energy: 200 }), go(6, { energy: 200 }));
});

test("fried-break: what isn't tough never breaks, and iron holds what wood doesn't", () => {
  const w = world(), k = createBreaks(w), plain = w.add(wall(3, 3, 0)), iron = w.add(wall(3, 3, TOUGH.iron)); assert.equal(k.hit(plain, { x: 0, y: 0, energy: 1e12 }), null); assert.equal(k.hit(iron, { x: 0, y: 0, energy: 1500 }), null); assert.ok(k.hit(iron, { x: 0, y: 0, energy: 1e7 }));
  for (const bad of [{}, { kick: NaN }, { energy: -5 }, { energy: NaN, x: 2 }]) assert.equal(k.hit(w.add(wall(2, 2)), bad), null); assert.throws(() => createBreaks({}), /world/);
});

test("fried-break: a cannonball loses what the cracks cost and goes on, and no push is lost", () => {
  const w = world(), k = createBreaks(w, { seed: 2 }), b = w.add(wall(6, 6), {}), ball = { shapes: [{ points: box(0.1, 0.1) }], mass: 5, vx: 40, vy: 0 }, m = (5 * b.mass) / (5 + b.mass), at = { x: 1, y: 0.5, nx: 1, ny: 0, hard: 40, energy: (m * 1600) / 2 };
  assert.equal(k.meet(ball, b, at), false, "it goes through"); assert.ok(ball.vx < 40 && ball.vx > 0); let heard = 0; assert.equal(k.step((pieces) => (heard = pieces.length)), 1); assert.ok(heard > 2); near(5 * ball.vx + sum(w.list, (p) => p.mass * p.vx), 200, 0.5);
  assert.equal(k.step(), 0); assert.equal(k.meet(ball, b, { ...at, hard: 0.5, energy: 1 }), undefined, "a touch is no blow"); const bit = w.list.find((p) => p.lets === ball); assert.equal(k.meet(ball, bit, at), false, "its own splinters don't stop it");
});

test("fried-break: a room goes with the piece that has most of its walls, with a hole where it was shot and a side open where it tore", () => {
  const W = { density: 600, deep: 3, tough: TOUGH.wood }, shapes = [...[[-0.2, 1], [1, 2], [2, 3], [3, 4.2]].map(([a, b]) => ({ ...W, points: box(b - a, 0.2, (a + b) / 2, -0.1) })), { ...W, points: box(0.2, 1, -0.1, 0.5) }, { ...W, points: box(0.2, 1, 4.1, 0.5) }, { ...W, points: box(0.2, 1, 2, 0.5) }];
  const make = () => { const w = world(), b = w.add(shapes.map((s) => ({ ...s })), { rooms: [{ points: box(1.9, 1, 0.95, 0.5), deep: 3, water: 1, gaps: [] }, { points: box(1.9, 1, 3.05, 0.5), deep: 3, water: 0, gaps: [] }] }); return [w, b, createBreaks(w, { seed: 1, hole: 0.3 })]; };
  const [w, b, k] = make(); k.frame(b); assert.deepEqual(b.rooms.map((r) => r.gaps.length), [1, 1], "no deck: open above"); near(b.rooms[0].gaps[0].deep, 3, 0);
  k.hit(b, { x: 1.5, y: -0.1, energy: 7000, reach: 0.2 }); const r = w.list.flatMap((p) => p.rooms || []).find((q) => q.water === 1), shot = r.gaps.filter((g) => g.y0 === 0 && g.y1 === 0); assert.equal(shot.length, 1); near(shot[0].deep, 0.3, 1e-12); near(shot[0].x1 - shot[0].x0, 0.9, 0.11);
  const [, c, q] = make(); q.frame(c); const i = 6; c.joints.forEach((j) => { if (j.a === i || j.b === i) j.worn = j.holds; }); c.shapes[i].tough = 1; q.hit(c, { x: 2, y: 0.5, energy: 200, reach: 0.05 }); assert.ok(c.rooms[0].gaps.some((g) => g.to === 1) && c.rooms[1].gaps.some((g) => g.to === 0), "the wall between them gone, one runs into the other");
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-break: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/break.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
