// fried-float: what the water does to things. Archimedes, and what a hull with a hole does.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createFloat, SEA } from "../addons/fried-float.js";

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || "value"}: ${a}, expected ${b} give or take ${by}`), box = (w, h, x = 0, y = 0) => [x - w / 2, y - h / 2, x + w / 2, y - h / 2, x + w / 2, y + h / 2, x - w / 2, y + h / 2];
// A thing with nothing of fried-solid in it: what floats has to do without.
function thing(parts, more = {}) {
  let mass = 0, x = 0, y = 0, I = 0; const P = parts.map((s) => { const xs = s.points.filter((_, i) => !(i % 2)), ys = s.points.filter((_, i) => i % 2), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2, m = w * h * s.deep * s.density; mass += m; x += m * cx; y += m * cy; return [w, h, cx, cy, m]; });
  x /= mass; y /= mass; for (const [w, h, cx, cy, m] of P) I += m * ((w * w + h * h) / 12 + (cx - x) ** 2 + (cy - y) ** 2); return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0, mass, turns: I, cx: x, cy: y, radius: 20, shapes: parts, ...more };
}
function run(sea, list, seconds, dt = 1 / 60) { for (let i = 0, n = Math.round(seconds / dt); i < n; i++) { sea.push(list, dt); for (const b of list) { if (!b.borne) b.vy -= 9.81 * dt; b.borne = false; b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt; } } }

test("fried-float: it lies as deep as it is heavy, to the millimetre", () => {
  for (const density of [50, 200, 800, 950]) { const sea = createFloat(), b = thing([{ points: box(3, 0.5), deep: 2, density }], { y: 0.4 }); run(sea, [b], 30); near(0.25 - b.y, 0.5 * sea.lies(density), 1e-3, `${density} kg/m³`); near(b.wet, density / 1000, 2e-3); near(b.vy, 0, 1e-4); }
  const heavy = thing([{ points: box(1, 1), deep: 1, density: 1100 }]); run(createFloat(), [heavy], 5); assert.ok(heavy.y < -3); near(heavy.vy, -Math.sqrt((2 * 100 * 9.81) / (1000 * (SEA.front + SEA.back))), 0.5, "as fast as the water lets it");
});

test("fried-float: a plank on its end falls flat, and a square beam half as heavy as water lies on its corner, as real ones do", () => {
  const plank = thing([{ points: box(2, 0.15), deep: 1, density: 600 }], { angle: 1.4, y: 0.5 }); run(createFloat(), [plank], 20); near(Math.sin(plank.angle), 0, 0.01);
  const beam = thing([{ points: box(1, 1), deep: 3, density: 500 }], { angle: 0.1 }); run(createFloat(), [beam], 40); near(Math.abs(Math.sin(2 * beam.angle)), 1, 0.01);
});

test("fried-float: it stays calm at any step and however light it is", () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 1 / 10]) for (const density of [1, 20, 500]) { const b = thing([{ points: box(1, 0.3), deep: 1, density }], { y: 2, angle: 0.5 }); let top = 0; run(createFloat(), [b], 1, dt); for (let i = 0; i < 30 / dt; i++) { run(createFloat(), [b], dt, dt); top = Math.max(top, b.y); } assert.ok(top < 2.01 && Math.abs(b.vy) < (dt < 0.05 ? 0.05 : 0.5), `${density} at ${dt}: up to ${top}, ${b.vy} m/s`); }
});

test("fried-float: the current takes it along and never faster than it goes", () => {
  const sea = createFloat({ flow: (x, y, out) => { out.x = 1.5; out.y = 0; return out; } }), b = thing([{ points: box(1, 1), deep: 1, density: 600 }]); let most = 0; for (let i = 0; i < 600; i++) { run(sea, [b], 0.1); most = Math.max(most, b.vx); } assert.ok(b.vx > 1.35 && most <= 1.5001, `${b.vx}, at most ${most}`);
});

test("fried-float: a slope in the sea sends it down", () => { const b = thing([{ points: box(1, 0.3), deep: 1, density: 500 }]), sea = createFloat({ level: (x) => -0.2 * x }); run(sea, [b], 1); assert.ok(b.vx > 0.8, `${b.vx}`); });

const hull = (more) => { const W = { deep: 3, density: 600 }, b = thing([{ ...W, points: box(8, 0.3, 0, 0.15) }, { ...W, points: box(0.3, 1.4, -3.85, 1) }, { ...W, points: box(0.3, 1.4, 3.85, 1) }, { ...W, points: box(0.3, 1.4, 0, 1) }, { points: box(3, 0.35, 0, -0.175), deep: 1.2, density: 7000 }], more); b.rooms = [{ points: box(3.55, 1.4, -1.925, 1), deep: 3, water: 0, gaps: [] }, { points: box(3.55, 1.4, 1.925, 1), deep: 3, water: 0, gaps: [] }]; return b; };
const bottom = (b) => b.y - b.cy;       // (while it lies level)

test("fried-float: a hull floats by the air in it, tilts with a hole on one side, and swims on with one room full", () => {
  const sea = createFloat(), b = hull({ y: 0.5 }); run(sea, [b], 15); const under = (b.mass / 1000 - 3 * 0.35 * 1.2) / (8 * 3); near(-bottom(b), under, 0.01, "its draught"); near(b.angle, 0, 1e-3); near(sea.air(b), 2 * 3.55 * 1.4 * 3, 1e-9);
  sea.hole(b.rooms[1], 2, 0.3, 0.4); run(sea, [b], 5); assert.ok(b.inside > 200 && b.angle < -0.01, "to the side of the hole"); run(sea, [b], 400); assert.ok(b.rooms[1].water > 5 && b.rooms[0].water === 0); assert.ok(b.y > -1.5, `it still swims at ${b.y}`);
  const in1 = b.rooms[1].water; run(sea, [b], 60); near(b.rooms[1].water, in1, 0.02, "the water in it stands as high as the sea");
  sea.hole(b.rooms[0], -2, 0.3, 0.4); run(sea, [b], 120); assert.ok(b.y < -6, "both, and it's gone"); near(sea.air(b), 0, 0.5);
});

test("fried-float: as much comes in by a hole as should, and a gap between two rooms levels them", () => {
  const sea = createFloat(), b = hull({ held: false, y: 0.5 }); run(sea, [b], 15); const deep = -bottom(b) - 0.3; sea.hole(b.rooms[0], -2, 0.3, 0.1, 0.1); run(sea, [b], 5); near(b.rooms[0].water, 0.6 * 0.01 * Math.sqrt(2 * 9.81 * deep) * 5, 0.008);
  b.rooms[0].gaps.length = 0; b.rooms[0].water = 4; b.rooms[1].water = 0; b.rooms[0].gaps.push({ x0: 0, y0: 0.35, x1: 0, y1: 0.9, deep: 0.5, to: 1 }); run(sea, [b], 60); near(b.rooms[0].water + b.rooms[1].water, 4, 1e-9, "nothing is lost"); near(b.rooms[0].water, 2, 0.15);
});

test("fried-float: what is high and dry pays nothing and keeps every bit of its speed", () => { const b = thing([{ points: box(1, 1), deep: 1, density: 500 }], { y: 50, vx: 3, radius: 1 }); createFloat().push([b], 1 / 60); assert.equal(b.vx, 3); assert.equal(b.vy, 0); assert.ok(!b.borne); assert.equal(b.wet, 0); });

test("fried-float: no number breaks it, and a word it doesn't know is an error", () => {
  assert.throws(() => createFloat({ tick: 3 }), /tick/); assert.throws(() => createFloat({ skin: -1 }), /skin/); const sea = createFloat({ level: (x) => (x > 3 ? NaN : Math.sin(9 * x) * 3), flow: (x, y, out) => { out.x = NaN; out.y = 1e9; return out; } }), b = hull({ y: 0 }); b.rooms[0].water = NaN; b.rooms[1].water = 1e9; for (let i = 0; i < 300; i++) { run(sea, [b], 1 / 60); assert.ok([b.x, b.y, b.vx, b.vy, b.spin].every(Number.isFinite), `at ${i}`); b.y = Math.max(-5, Math.min(5, b.y)); }
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-float: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/float.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("on a sea of fried-swell a raft lies level, rises with the wave that comes by, and goes with the current", async () => {
  const { createSolids } = await import("../addons/fried-solid.js"), { createSwell } = await import("../addons/fried-swell.js");
  const swell = createSwell(192, { borders: "wrap" }), sea = createFloat({ level: (x) => 5 * swell.height(x * 4), flow: (x, y, out) => { out.x = 1; out.y = 0; return out; } }), solids = createSolids({});
  const raft = solids.add({ x: 10, y: 0, w: 2, h: 0.4, density: 500, deep: 1 }); let top = -9; const run = (n) => { top = -9; for (let i = 0; i < n; i++) { swell.step(1 / 60); sea.push(solids.list, 1 / 60); solids.step(); top = Math.max(top, raft.y); } };
  run(600); assert.ok(Math.abs(raft.y) < 0.05 && Math.abs(raft.angle) < 0.01 && raft.vx > 0.5 && raft.vx < 1 && raft.x > 12); swell.splash(raft.x * 4 + 30, { wide: 4, deep: 0.3 }); run(240); assert.ok(top > 0.15 && top < 1, `${top}`);
});
