// Things with corners and ships in 3D, made quicker: every number in every step is what fried 0.105.0 gave, little is thrown away, and a few faults that were found on the way (evolution/EVOLUTION.md, entry 174).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sums } from "./helpers/same-sums.mjs";
import { box, createSolids } from "../addons/fried-solid.js";
import { createFloat } from "../addons/fried-float.js";
import { createBreaks } from "../addons/fried-break.js";
import { createHulls } from "../addons/fried-hulls.js";
import { createHullMesh } from "../addons/fried-hulls-mesh.js";
import { createMaterials } from "../addons/fried-materials.js";
import { createSea, blown } from "../addons/fried-sea.js";
import { readShip } from "../addons/fried-shipyard.js";
import { ketch } from "../examples/hulls/ships.js";

for (const [name, was] of Object.entries({ wreck: "ad01fe91", heap: "70c13f53", wall: "c5232ca4", fleet: "185d6dde" })) test(`${name}: 400 steps to the last bit as they were in 0.105.0`, () => assert.equal(sums(name), was));

test("a step throws little away", () => {
  const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=128", "--max-semi-space-size=128", fileURLToPath(new URL("helpers/same-sums.mjs", import.meta.url)), "--waste"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const kb = JSON.parse(r.stdout); // (0.105.0: 1,995, 1,490, 21,500 and 250)
  assert.ok(kb.wreck < 1200, `wreck: ${kb.wreck} KB`); assert.ok(kb.heap < 800, `heap: ${kb.heap} KB`); assert.ok(kb.wall < 3000, `wall: ${kb.wall} KB`); assert.ok(kb.fleet < 200, `fleet: ${kb.fleet} KB`);
});

test("fried-hulls: a ship that is taken away is gone, and doesn't take the next one's body for hers", () => {
  const plan = readShip(ketch()), hulls = createHulls({ sea: createSea(blown(4)), ground: -40 }), a = hulls.launch(plan, { x: 0 }); for (let i = 0; i < 5; i++) hulls.step();
  hulls.drop(a.hull); const b = hulls.launch(plan, { x: 100 }); hulls.step(); assert.equal(a.hull, -1); assert.ok(b.hull >= 0); assert.equal(hulls.spot(a, 0, 0, 0), null); assert.ok(hulls.spot(b, 0, 0, 0).x > 50);
});

test("fried-hulls: settings that would break the world are refused in words, and a stone without a strength stays whole", () => {
  for (const o of [{ rounds: 0 }, { rounds: NaN }, { batch: 0 }, { batch: NaN }]) assert.throws(() => createHulls({ ground: 0, ...o }), /rounds is .* and batch/); createHulls({ rounds: 1, batch: Infinity });
  const hulls = createHulls({ ground: 0, stuff: createMaterials({ tuff: { kind: "stone", density: 2000 } }) }), b = hulls.add({ stuff: "tuff", at: [0, 1, 0], half: [0.5, 0.5, 0.5] }), p = hulls.parts[b][0]; hulls.hurt(p, 0, 1, 0, 1, 0, 0, 1e6); assert.ok(!Number.isNaN(hulls.hp[p]));
});

test("fried-hulls-mesh: a colour that changes again and again leaves no models behind", () => {
  const hulls = createHulls({ ground: 0 }); hulls.launch(readShip(ketch())); let c = 1; const wood = createHullMesh(hulls, { paint: () => c }); wood.draw(1); const first = wood.meshes.length;
  for (; c < 60; c++) { wood.repaint(); wood.draw(1); } assert.ok(wood.meshes.length <= first + 1, `${wood.meshes.length} models`); assert.ok(wood.meshes.some((e) => e.color === 59 && e.mesh.triangles > 0));
});

test("fried-solid: pieces of a plank that lay in the water know that they are under it, and come to rest there", () => {
  const s = createSolids({ ground: { height: () => -5 } }), f = createFloat({ level: 0 }), k = createBreaks(s, { seed: 1 }), p = s.add({ x: 0, y: -1, shapes: [{ points: box(3, 0.4), tough: 8000, density: 1500 }] }), go = (n) => { for (let i = 0; i < n; i++) { f.push(s.list, s.stepTime); s.step(); } };
  go(60); k.hit(p, { x: p.x, y: p.y, energy: 60000 }); assert.ok(s.list.length > 1); go(1200); for (const b of s.list) { assert.ok(b.wet > 0.99, `${b.wet}`); assert.ok(b.asleep); }
});
