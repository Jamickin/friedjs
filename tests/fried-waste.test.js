// What a picture throws away. A phone stops now and then to clear it, and at sixty pictures a second that shows: up to 0.48.0 a
// picture of a street threw away 3 to 9 MB (evolution/EVOLUTION.md, entry 75).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createGrid } from "../addons/fried-grid.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createLook, LOOKS, RAMPS } from "../addons/fried-look.js";
import { pickLit } from "../addons/fried-march.js";
import { box } from "../examples/far-road/road.js";

for (const [cols, rows, cell, reach] of [[86, 80, 13, 1000], [126, 140, 8, 1000]]) test(`a picture of ${cols} x ${rows}, small characters and all, throws away less than 400 KB`, () => {
  const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=128", "--max-semi-space-size=128", fileURLToPath(new URL("helpers/waste.mjs", import.meta.url)), cols, rows, cell, reach].map(String), { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); const { kb, split } = JSON.parse(r.stdout);
  assert.ok(split > 20, "with small characters in it"); assert.ok(kb > 0 && kb < 400, `${kb} KB a picture`);
});

test("fried-mesh: `pick` is handed one cell, filled in anew for each character, whatever it did to it", () => {
  const mesh = createMesh(box(4, 4, 4)), g = createGrid(40, 20), r = createMeshRenderer(), seen = new Set(), told = [], lamp = [{ p: [3, 3, 6], power: 1, r: 5 }];
  const scene = { camera: { pos: [6, 5, 8], look: [0, 2, 0], fov: 45 }, meshes: [{ mesh, color: 0x336699, ramp: RAMPS.wall }], lights: lamp };
  r.render(g, scene, { grain: (x, y) => (x + y * 40) / 800, pick: (c) => { seen.add(c); told.push([c.x, c.y, c.tone, ...c.light, c.albedo, c.ramp, c.ch, c.emit, c.own, c.fade, c.grain]); c.tone = 9; c.albedo = 1; c.ramp = null; c.grain = 5; c.light[0] = 7; return { ch: "x", fg: 1 }; } });
  assert.equal(seen.size, 1); assert.ok(told.length > 50 && new Set(told.map((t) => t[2])).size > 20, "every character has a light of its own");
  for (const [x, y, tone, lr, , , albedo, ramp, ch, emit, own, fade, grain] of told) { assert.ok(tone < 1 && lr < 7); assert.deepEqual([albedo, ramp, ch, emit, own, fade, grain], [0x336699, RAMPS.wall, 0, 0, 0, 1, (x + y * 40) / 800]); }
});

test("fried-mesh: a pick may put a list of its own in `light`'s place, and write to every other field: the next character is as it would have been", () => {
  const mesh = createMesh(box(4, 4, 4)), scene = { camera: { pos: [6, 5, 8], look: [0, 2, 0], fov: 45 }, meshes: [{ mesh, color: 0x336699 }, { mesh: createMesh(box(1, 9, 1)), color: 0xaa7744, ramp: RAMPS.wall }], lights: [{ p: [3, 3, 6], power: 1, r: 5 }] };
  const told = (spoil) => { const all = [], g = createGrid(40, 20); createMeshRenderer().render(g, scene, { fade: 0.8, pick: (c) => { all.push({ ...c, light: [...c.light] }); spoil(c); return pickLit({ ...all[all.length - 1] }); } }); return { all, ch: [...g.ch], fg: [...g.fg] }; };
  const want = told(() => {}), own = [1, 0, 0];
  assert.ok(want.all.length > 50); assert.ok(want.all.every((c) => c.light.length === 3 && !c.light.includes(undefined)));
  assert.deepEqual(told((c) => { c.light = own; }), want); assert.deepEqual(own, [1, 0, 0], "the game's own list is never written to");
  assert.deepEqual(told((c) => { c.light = null; }), want);
  for (const k of Object.keys(want.all[0])) assert.deepEqual(told((c) => { c[k] = 77; }), want, k);
});

test("fried-look: `cell` answers as `bare` does, into what it is given; pickLit too", () => {
  let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const { id } of LOOKS) { const look = createLook(id), out = { ch: 1, fg: 1 }, { bare, cell } = look; for (let k = 0; k < 300; k++) { const c = { ramp: k % 2 ? RAMPS.dense : RAMPS.wall, albedo: Math.floor(rnd() * 0xffffff), tone: rnd(), grain: rnd(), light: k % 3 ? [rnd(), rnd(), rnd()] : null }, want = bare(c.ramp, c.albedo, c.tone, c.grain - 0.5, c.light); assert.equal(cell(c, out), out); assert.deepEqual(out, want); assert.notEqual(cell(c), out); assert.deepEqual(cell(c), want); } }
  const c = { ramp: RAMPS.dense, albedo: 0xffaa33, tone: 0.6, grain: 0.3, light: [1, 0.8, 0.5], fade: 1 }, out = {}; assert.equal(pickLit(c, out), out); assert.deepEqual(out, pickLit(c)); assert.notEqual(pickLit(c), pickLit(c));
});
