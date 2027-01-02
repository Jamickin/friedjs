// fried-current: streams, swirls and tides, and that they add up.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { arrow, createCurrent, KINDS } from "../addons/fried-current.js";

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || "value"}: ${a}, expected ${b} give or take ${by}`);

test("fried-current: a stream is fastest in its middle and nothing at its banks", () => {
  const c = createCurrent({ parts: [{ kind: "stream", x: 0, y: 5, flowX: 2, flowY: 0, wide: 4 }] }), at = (y) => c.at(77, y).x; near(at(5), 2, 1e-12); near(at(6), 1.5, 1e-12); near(at(7), 0, 1e-12); assert.equal(at(8), 0); c.strength = -0.5; near(at(5), -1, 1e-12);
  const s = createCurrent({ parts: [{ kind: "stream", flowX: 1, flowY: 1, wide: 2 }] }); near(s.at(9, 9).x, 1, 1e-12, "it runs the way it flows"); near(s.at(1, -1).x, 0, 1e-12);
});

test("fried-current: a swirl goes round its middle, fastest at its radius, gone at its reach, and draws in", () => {
  const c = createCurrent({ parts: [{ kind: "swirl", x: 3, y: -2, speed: 4, radius: 1.5, reach: 50, pull: 1 }] }), o = {}, go = (r) => { c.at(3 + r, -2, o); return Math.hypot(o.x, o.y); }; c.at(3 + 1.5, -2, o); near(o.y, 4, 0.01); near(o.x, -1, 0.01); for (const r of [0.5, 1, 2.2, 4, 10]) assert.ok(go(r) < go(1.5)); near(go(0), 0, 1e-12); near(go(50), 0, 1e-12);
  const leaf = [{ x: 7, y: -2 }]; let round = 0, a = 0; for (let i = 0; i < 1200; i++) { c.drift(leaf, 1 / 60); const b = Math.atan2(leaf[0].y + 2, leaf[0].x - 3); round += Math.atan2(Math.sin(b - a), Math.cos(b - a)); a = b; } assert.ok(round > 20, `${round}`); assert.ok(Math.hypot(leaf[0].x - 3, leaf[0].y + 2) < 0.3, "it ends in the middle");
  c.parts[0].pull = 0; leaf[0].x = 5; leaf[0].y = -2; for (let i = 0; i < 3600; i++) c.drift(leaf, 1 / 60); near(Math.hypot(leaf[0].x - 3, leaf[0].y + 2), 2, 0.1, "without a pull it stays on its round");
});

test("fried-current: a tide runs fastest at half height and stands still when it turns", () => {
  const c = createCurrent({ parts: [{ kind: "tide", flowX: 1, period: 40, high: 0.5 }, { kind: "stream", flowX: 0.25 }] }); near(c.at(0, 0).x, 1.25, 1e-12); near(c.high, 0, 1e-12); for (let i = 0; i < 100; i++) c.step(0.1); near(c.at(0, 0).x, 0.25, 1e-9); near(c.high, 0.5, 1e-9); c.time = 20; near(c.at(0, 0).x, -0.75, 1e-9); c.time = 30; near(c.high, -0.5, 1e-9);
});

test("fried-current: slower near the bottom, nothing in it", () => { const c = createCurrent({ bed: (x) => (x > 0 ? -2 : -10), top: 0, parts: [{ kind: "stream", flowX: 1 }] }); near(c.at(-1, 0).x, 1, 1e-12); near(c.at(-1, -5).x, 0.5 ** 0.125, 1e-12); assert.ok(c.at(-1, -9.9).x < 0.6); assert.equal(c.at(1, -3).x, 0); });

test("fried-current: an arrow for each way, and a dot for none", () => { assert.equal([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [0, 0.01]].map(([x, y]) => arrow(x, y)).join(""), "→↗↑↖←↙↓↘·"); });

test("fried-current: no number breaks it, a piece it doesn't know is an error, and at can be handed on by itself", () => {
  const c = createCurrent(); assert.deepEqual(KINDS, ["stream", "swirl", "tide"]); assert.throws(() => c.add({ kind: "river" }), /one of stream/); assert.throws(() => c.add({ kind: "swirl", flowX: 1 }), /has no flowX/); assert.throws(() => c.add({ kind: "tide", period: "2" }), /period is "2"/); assert.deepEqual(c.at(1, 1), { x: 0, y: 0 });
  const p = c.add({ kind: "swirl" }), { at } = c; for (const v of [NaN, Infinity, 0, -1, 1e300]) { for (const k of ["speed", "radius", "pull", "reach"]) { const was = p[k]; p[k] = v; const o = at(1, 1, {}); assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `${k} ${v}`); p[k] = was; } } assert.ok(c.remove(p)); assert.ok(!c.remove(p));
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-current: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/current.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
