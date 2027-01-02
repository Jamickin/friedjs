// fried-blast: what a push that falls off with distance does to bodies, chains that end, and that nothing else changes.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createBodies } from "../addons/fried-body.js";
import { BLAST, createBlasts } from "../addons/fried-blast.js";

const near = (a, b, by, what = "") => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const space = (o) => createBodies({ gravity: 0, air: 0, ground: false, ...o });
const go = (w, q, s) => { for (let i = 0; i < Math.round(s * 120); i++) { w.step(); w.meetAll(); q.step(); } };
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("a kick by how big it is, over its weight: one over the distance, and nothing where it ends", () => {
  const kick = (far, o = {}, rules = {}) => { const w = space(), q = createBlasts(w, { up: 0, twirl: 0, ...rules }), b = w.add({ x: far + 0.5, radius: 0.5, mass: 10, ...o }); q.set({ reach: 40, power: 100 }); go(w, q, 0.3); return b.vx; }, one = (100 * Math.PI * 0.25) / 10;
  near(kick(1), one, 1e-9, "at 1 m"); near(kick(2), one / 2, 1e-9); near(kick(10), one / 10, 1e-9); near(kick(30), (one / 30) * 0.5, 1e-9, "the last half of its reach"); assert.equal(kick(41), 0); near(kick(0.1), 2 * one, 1e-9, "near is as 0.5 m");
  near(kick(1, { mass: 20 }), one / 2, 1e-9); const w = space(), q = createBlasts(w, { up: 0, twirl: 0 }), b = w.add({ x: 2, radius: 1, mass: 10 }); q.set({ power: 100 }); go(w, q, 0.1); near(b.vx, 4 * one, 1e-9, "twice as wide is four times as much");
});

test("the front takes its time, near ones go first, and each is reached once", () => {
  const w = space(), said = [], q = createBlasts(w, { speed: 30, onReach: (h) => { said.push([w.list.indexOf(h.body), w.time, h.kick, h.hard, h.far]); } }); for (const x of [9, 3, 6]) w.add({ x, radius: 0.1, mass: 2 });
  q.set({ reach: 20 }); go(w, q, 1); assert.deepEqual(said.map((s) => s[0]), [1, 2, 0]); for (const [i, at, kick, hard, far] of said) { near(at, far / 30, 1 / 60, `${i}`); near(hard, kick / 2, 1e-12); } assert.equal(q.list.length, 0, "over and forgotten");
  const t = createBodies({ view: "top" }), p = createBlasts(t), c = t.add({ x: 0, y: 3, mass: 5 }); p.set(); go(t, p, 0.1); assert.ok(c.vy > 1 && Math.abs(c.vx) < 1e-9, "seen from above it isn't turned up");
});

test("it lifts on the ground, spins what rolls, squashes what is soft, leaves what is held, and right in the middle it is upwards", () => {
  const w = createBodies(), q = createBlasts(w), b = w.add({ x: 2, y: 0.5, mass: 20, soft: 1 }), held = w.add({ x: -2, y: 0.5, held: true }), slides = w.add({ x: 4, y: 0.5, mass: 20, rim: Infinity }); let flat = 0;
  q.set({ y: 0.5 }); for (let i = 0; i < 12; i++) { w.step(); q.step(); flat = Math.max(flat, Math.abs(b.wide - 1)); } assert.ok(b.y > 0.6 && b.vx > 3 && b.spin !== 0 && flat > 0.05, `${b.y} ${b.spin} ${flat}`); assert.equal(held.x, -2); assert.equal(slides.spin, 0);
  const v = space(), r = createBlasts(v, { twirl: 0 }), c = v.add({ mass: 9 }); r.set(); go(v, r, 0.1); assert.ok(c.vy > 1 && c.vx === 0);
});

test("what stands between, and who says it isn't pushed", () => {
  const w = space(), asked = [], q = createBlasts(w, { up: 0, twirl: 0, shields: (...a) => { asked.push(a); return a[2] > 0 ? 0.25 : a[2] < -3 ? 0 : 1; }, onReach: (h) => h.body !== spared }), a = w.add({ x: 2 }), b = w.add({ x: -2 }), behind = w.add({ x: -4 }), spared = w.add({ y: 2 });
  q.set({ power: 10 }); go(w, q, 0.1); near(a.vx, -b.vx / 4, 1e-9); assert.equal(behind.vx, 0); assert.equal(spared.vy, 0); assert.deepEqual(asked[0], [0, 0, 2, 0, a]);
});

test("a chain: each goes off once, a little later, where it is by then, and it ends", () => {
  const w = createBodies(), off = [], q = createBlasts(w, { onBlast: (b) => off.push([w.time, b.x, b.body]) }), row = []; for (let i = 0; i < 12; i++) row.push(q.arm(w.add({ x: 3 + i * 2, y: 0.45, radius: 0.45, mass: 60 }), { reach: 6 })); const dud = q.arm(w.add({ x: 4, y: 3, mass: 60 }), { from: 1e9 });
  q.set(); go(w, q, 4); assert.equal(off.length, 13); assert.deepEqual(w.list, [dud]); assert.ok(q.isArmed(dud)); assert.equal(new Set(off.map((o) => o[2])).size, 13); for (let i = 1; i < 13; i++) assert.ok(off[i][0] > off[0][0] && off[i][0] >= off[i - 1][0]); assert.ok(off[12][0] > 0.15 && off[12][0] < 2, `${off[12][0]} s`); assert.equal(q.list.length, 0);
  assert.equal(q.light(row[0]), false, "it is gone"); assert.ok(q.light(dud, 0.5)); assert.ok(q.isArmed(dud)); go(w, q, 0.4); assert.equal(off.length, 13); go(w, q, 0.2); assert.equal(off.length, 14);
  const again = q.arm(w.add({ x: 1 })); q.arm(again, null); q.set(); go(w, q, 1); assert.ok(w.list.includes(again), "disarmed"); q.arm(again, { wait: 0.3 }); q.set({ x: again.x }); go(w, q, 0.1); w.remove(again); const n = off.length; go(w, q, 1); assert.equal(off.length, n, "taken away meanwhile, it doesn't go off");
});

test("what breaks: its pieces get the kick it would have had, by their size, and no more", () => {
  const whole = (breaks) => { const w = space(), q = createBlasts(w, { up: 0, twirl: 0, onReach: breaks ? (h) => { if (h.body.mass < 30) return; w.remove(h.body); for (let i = 0; i < 4; i++) w.add({ x: h.body.x, y: h.body.y + (i - 1.5) * 1e-6, radius: h.body.radius / 2, mass: h.body.mass / 4 }); return false; } : null }); w.add({ x: 5, radius: 0.5, mass: 40 }); q.set({ reach: 1000 }); for (let i = 0; i < 30; i++) { w.step(); q.step(); } return w.list.reduce((s, b) => s + b.mass * b.vx, 0); };
  near(whole(true), whole(false), whole(false) * 0.06, "their sides lie a little further off"); const w = space(), endless = createBlasts(w, { onReach: (h) => { if (w.list.length < 5000) w.add({ x: h.body.x, radius: 0.1 }); } }); w.add({ x: 1 }); endless.set(); go(w, endless, 0.02); assert.ok(w.list.length < 2000, "a game that makes more of them for ever doesn't hang the page");
});

test("felt: once as it comes by, by how hard it is there, and a chain isn't felt twenty times", () => {
  const w = space(), q = createBlasts(w), felt = []; const run = (s, x = 5) => { for (let i = 0; i < s * 120; i++) { w.step(); q.step(); const f = q.felt(x, 0); if (f) felt.push(f); } };
  q.set(); run(0.2); near(felt[0], BLAST.power / 5, 1e-9); assert.equal(felt.length, 1); run(1); q.set({ reach: 1 }); run(0.5, 0.3); assert.equal(felt.length, 2, "over within one step it is felt as well"); run(1); felt.length = 0;
  for (let i = 0; i < 20; i++) q.set({ wait: 0.05 * i, power: i === 7 ? 900 : 600 }); run(0.9); assert.deepEqual(felt.map(Math.round), [120, 180]); run(1); q.set(); run(0.2); assert.equal(felt.length, 3, "after a lull again"); assert.equal(q.felt(1e9, 0), 0);
});

test("the same every time, the same with shorter steps, and with none of them nothing changes", () => {
  const path = (blast, step = 1 / 120, seed = 4) => { const w = createBodies({ step }), q = createBlasts(w, { seed }), rnd = dice(9); for (let i = 0; i < 12; i++) q.arm(w.add({ x: 12 * rnd(), y: 1 + 3 * rnd(), mass: 5 + 40 * rnd(), soft: 1 }), i % 3 ? null : {}); for (let i = 0; i < 3 / step; i++) { if (blast && i === Math.round(1 / step)) q.set({ x: 6 }); w.step(); w.meetAll(); if (blast !== null) q.step(); } return w.list.map((b) => [b.x, b.y, b.vx, b.angle]); };
  assert.deepEqual(path(true), path(true)); assert.notDeepEqual(path(true), path(true, 1 / 120, 5), "another seed spins them another way"); assert.deepEqual(path(false), path(null)); assert.equal(path(true, 1 / 480).length, path(true).length);
});

test("whatever it is given, everything stays a number and a blast comes to an end", () => {
  const rnd = dice(3), odd = () => [NaN, Infinity, -5, "x", undefined, 0, 1e300, rnd() * 100][Math.floor(rnd() * 8)]; for (let k = 0; k < 300; k++) {
    const w = createBodies({ view: rnd() < 0.3 ? "top" : "side" }), q = createBlasts(w, { shields: () => odd(), lull: 1 }); for (let i = 0; i < 6; i++) { const b = w.add({ x: rnd() * 10, y: rnd() * 5, mass: 10 ** (rnd() * 6 - 3), radius: 10 ** (rnd() * 4 - 2) }); if (rnd() < 0.3) b.mass = odd(); if (rnd() < 0.3) b.rim = odd(); if (rnd() < 0.4) q.arm(b, { power: odd(), reach: rnd() * 20, wait: rnd() * 0.2 }); }
    q.set({ x: odd(), y: odd(), power: odd(), reach: rnd() * 30, speed: 50 + rnd() * 300, up: odd(), twirl: odd(), near: odd() }); go(w, q, 1.5); for (const b of w.list) for (const key of ["x", "y", "vx", "vy", "angle", "spin"]) assert.ok(Number.isFinite(b[key]), `${k}: ${key} is ${b[key]}`); assert.equal(q.list.length, 0);
  }
});

test("mistakes are told, and clear forgets all of it", () => {
  assert.throws(() => createBlasts(/** @type {any} */ ({})), /the bodies that createBodies made/); const w = space(); assert.throws(() => createBlasts(w, /** @type {any} */ ({ force: 3 })), /a blast has no force; it has power/); const q = createBlasts(w); assert.throws(() => q.set(/** @type {any} */ ({ size: 3 })), /set: a blast has no size; it has x, y, data, power/); assert.throws(() => q.arm(w.add(), /** @type {any} */ ({ x: 3 })), /arm: a blast has no x/);
  const b = w.add({ x: 2 }); q.arm(b); q.set({ wait: 0.1 }); q.set(); q.clear(); go(w, q, 1); assert.equal(b.vx, 0); assert.equal(q.isArmed(b), false); assert.equal(q.set().over, false);
});

// A world of things with corners, as little of one as a blast asks for. `fried-solid` is the whole of it.
const box = (w, h, x = 0, y = 0) => [x - w / 2, y - h / 2, x + w / 2, y - h / 2, x + w / 2, y + h / 2, x - w / 2, y + h / 2];
function cornered(things) {
  const list = things.map((t) => ({ x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0, cx: 0, cy: 0, mass: 1000, turns: 5000, radius: 4.6, held: false, ...t })), turn = (b, x, y, way) => [x * Math.cos(b.angle) - way * y * Math.sin(b.angle), way * x * Math.sin(b.angle) + y * Math.cos(b.angle)];
  const w = { list, stepTime: 1 / 60, remove: (b) => list.splice(list.indexOf(b), 1), shove: (b, jx, jy) => { b.vx += jx / b.mass; b.vy += jy / b.mass; },
    spot: (b, x, y, out = {}) => { const [p, q] = turn(b, x - b.cx, y - b.cy, 1); out.x = b.x + p; out.y = b.y + q; return out; }, back: (b, x, y, out = {}) => { const [p, q] = turn(b, x - b.x, y - b.y, -1); out.x = b.cx + p; out.y = b.cy + q; return out; },
    facing(b, x, y) { const L = Math.hypot(b.x - x, b.y - y) || 1, nx = -(b.y - y) / L, ny = (b.x - x) / L, at = b.shapes.flatMap((s) => { const a = []; for (let i = 0; i < s.points.length; i += 2) { const p = w.spot(b, s.points[i], s.points[i + 1]); a.push(p.x * nx + p.y * ny); } return a; }); return (Math.max(...at) - Math.min(...at)) * b.shapes[0].deep; } };
  return w;
}
const planks = (n = 9, deep = 2) => Array.from({ length: n }, (_, i) => ({ points: box(1, 0.3, i - (n - 1) / 2), deep, density: 600, radius: 0, x: 0, y: 0 }));

test("a thing with corners: by what it turns to the blast, from where it is nearest, and a bomb under one end lifts that end", () => {
  const kick = (x, y, more = {}, angle = 0) => { const w = cornered([{ shapes: planks(), angle, ...more }]), said = []; const q = createBlasts(w, { up: 0, twirl: 0, onReach: (h) => { said.push({ ...h }); } }); q.set({ x, y, reach: 1000, speed: 1e6 }); q.step(); return [w.list[0], said[0]]; };
  const [flat, under] = kick(0, -10); near(under.far, 9.85, 1e-9, "its bottom, and not the circle round it"); near(under.x, 0, 1e-9); near(under.y, -0.15, 1e-9); near(under.kick, (600 / 10.3) * 18, 25, "9 m by 2 m, and its ends are further off"); assert.ok(flat.vy > 0 && Math.abs(flat.vx) < 1e-9 && Math.abs(flat.spin) < 1e-9);
  const [, end] = kick(-14.5, 0); near(end.far, 10, 1e-9); assert.ok(end.kick < under.kick / 10, "end on it is hardly hit: " + end.kick); near(end.nx, 1, 1e-9);
  const [stands, side] = kick(10, 0, {}, Math.PI / 2); near(side.kick, under.kick, 1e-6, "turned, and from the side, it is the same"); near(stands.vx, -flat.vy, 1e-9);
  const [bow, low] = kick(4, -1); assert.ok(bow.vy > 0 && bow.spin > 0.01, `${bow.spin}`); near(low.x, 4, 1e-9); const [stern] = kick(-4, -1); near(stern.spin, -bow.spin, 1e-9);
  const [within, inside] = kick(0.2, 0.05); assert.equal(inside.far, 0); near(inside.x, 0.2, 1e-9); assert.ok(inside.energy > (within.vx ** 2 + within.vy ** 2) * 500, "what pulls it both ways tears at it, though it hardly goes"); const ball = cornered([{ x: 3, mass: 50, turns: 2, radius: 0.5, shapes: [{ radius: 0.5, x: 0, y: 0, deep: 1, density: 60, points: null }] }]); ball.facing = () => 1; createBlasts(ball, { up: 0, twirl: 0 }).set({ speed: 1e6, reach: 1000 }); const q = createBlasts(ball, { up: 0, twirl: 0 }); q.set({ speed: 1e6, reach: 1000 }); q.step(); near(ball.list[0].vx, 240 / 50, 1e-9, "a ball among them");
});

test("it breaks as it is reached: what is left of it gets its own push, and nothing gets the same blast twice", () => {
  const w = cornered([{ shapes: planks() }]), ship = w.list[0]; let whole = 0; const q = createBlasts(w, { up: 0, twirl: 0, onReach: (h) => { if (h.body !== ship) return; whole = h.kick; const S = ship.shapes; Object.assign(ship, { shapes: S.slice(0, 1), mass: 100, turns: 9, radius: 0.6, cx: -4, x: ship.x - 4 }); for (let i = 1; i < 9; i++) w.list.push({ ...ship, shapes: [S[i]], cx: i - 4, x: ship.x + 4 + i - 4 }); return true; } });
  q.set({ y: -3, reach: 1000 }); q.step(); const all = w.list.reduce((s, b) => s + 100 * Math.hypot(b.vx, b.vy), 0); assert.equal(w.list.length, 9); near(all, whole, whole * 0.15, "together what the whole would have had"); const fast = w.list.map((b) => Math.hypot(b.vx, b.vy)); assert.ok(fast[0] < fast[4], "the one that was the ship is no faster than the nearest");
  const late = { ...ship, x: 1, vx: 0, vy: 0 }, ahead = { ...ship, x: 9, vx: 0, vy: 0 }; w.list.push(late, ahead); q.step(); q.step(); assert.equal(late.vx, 0, "it came apart after the front had gone by"); assert.ok(ahead.vx > 0, "and this one is still before it");
  const b = space(), p = createBlasts(b, { up: 0, twirl: 0, onReach: (h) => { h.body.mass = 2; h.body.radius = 0.25; } }), ball = b.add({ x: 5.5, mass: 20, radius: 0.5 }); p.set({ reach: 1000 }); go(b, p, 0.1); near(ball.vx, (600 / 5.25) * Math.PI * 0.0625 / 2, 1e-9, "round ones too");
});

const ships = ["solid", "break"].map((name) => fileURLToPath(new URL(`../addons/fried-${name}.js`, import.meta.url)));
test("with fried-solid and fried-break: a wall is blown to pieces that fly no faster than the front", { skip: !ships.every(existsSync) && "they aren't here yet" }, async () => {
  const [{ createSolids }, { createBreaks, TOUGH }] = await Promise.all(ships.map((f) => import(f))), run = (power) => { const w = createSolids({ gravity: 0 }), cracks = createBreaks(w, { seed: 7 }), shapes = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) shapes.push({ points: box(0.5, 0.25, x * 0.5, y * 0.25), density: 2000, deep: 0.3, tough: TOUGH.stone }); const wall = w.add({ shapes });
    w.meet = cracks.meet; const q = createBlasts(w, { onReach: (h) => { if (h.body === wall) cracks.hit(h.body, { x: h.x, y: h.y, energy: h.energy, reach: 1.5 }); } }); q.set({ x: -2, y: 0, power }); for (let i = 0; i < 6; i++) { w.step(); cracks.step(); q.step(); } return w.list; };
  assert.equal(run(1).length, 1, "a little one doesn't break it"); const list = run(3000); assert.ok(list.length > 3, `${list.length}`); for (const b of list) assert.ok(Math.hypot(b.vx, b.vy) < BLAST.speed * 1.2 && Number.isFinite(b.spin)); assert.deepEqual(run(3000).map((b) => b.x), list.map((b) => b.x));
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("its types, and fried-burst's: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/blast.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
