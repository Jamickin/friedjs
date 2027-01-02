// What was made quicker must draw what it drew before: thousands of pictures, each boiled down to one number, which fried 0.105.0 gave too. And how little each throws away (evolution/EVOLUTION.md, entry 164).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { pixels, outlines, bursts, models } from "./helpers/same-picture.mjs";
import { createBacking } from "../addons/fried-backing.js";
import { createReflections } from "../addons/fried-reflections.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createGrid } from "../addons/fried-grid.js";
import { strokeEllipse } from "../addons/fried-raster.js";
import { box } from "../examples/far-road/road.js";

test("fried-grid: 320 pictures, pixel for pixel as they were in 0.105.0", () => assert.equal(pixels(), "80d95ad5"));
test("fried-raster: 9,000 outlines and fills as they were in 0.105.0, glyph, place, angle and order", () => assert.equal(outlines(), "42e6c0a7"));
test("fried-burst: fire, smoke, glow, burnt ground and bent air as they were in 0.105.0", () => assert.equal(bursts(), "b8db9336"));
test("fried-mesh: models in every look, with colours behind them and a mirror below, as they were in 0.105.0", () => assert.equal(models(), "d39e7dd5"));

test("a picture throws little away: outlines, a blast, mirrors shared by two sizes, colours behind", () => {
  const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=128", "--max-semi-space-size=128", fileURLToPath(new URL("helpers/waste-parts.mjs", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const kb = JSON.parse(r.stdout); // (0.105.0: 922, 1,403, 1,586 and 79)
  assert.ok(kb.outlines < 120, `outlines: ${kb.outlines} KB`); assert.ok(kb.blast < 120, `blast: ${kb.blast} KB`); assert.ok(kb.mirror < 600, `mirror: ${kb.mirror} KB`); assert.ok(kb.coloured < 60, `coloured: ${kb.coloured} KB`);
});

test("fried-backing: `behind` asked for a whole cell says what it says for its parts, and a backing of a game's own without that still works", () => {
  const backing = createBacking({ on: true }); for (let k = 0; k < 200; k++) { const c = { albedo: (k * 7919) & 0xffffff, tone: k / 180, light: k % 3 ? [1, 0.7, k / 200] : null }; assert.equal(/** @type {any} */ (backing.behind).cell(c), backing.behind(c.albedo, c.tone, c.light)); }
  const own = { on: true, behind: (albedo, tone) => (tone > 0.5 ? 0x112233 : 0x332211) }, g = createGrid(30, 20); createMeshRenderer().render(g, { camera: { pos: [4, 4, 6], look: [0, 0, 0] }, meshes: [{ mesh: createMesh(box(3, 3, 3)) }] }, { backing: own });
  assert.ok(g.bg.includes(0x112233) || g.bg.includes(0x332211));
});

test("fried-raster: an outline drawn from inside another one's put has its own memory", () => {
  const plain = [], nested = [], inner = []; strokeEllipse((x, y, c) => plain.push([x, y, c]), 20, 20, 9, 7); let once = true;
  strokeEllipse((x, y, c) => { nested.push([x, y, c]); if (once) { once = false; strokeEllipse((a, b, d) => inner.push([a, b, d]), 5, 5, 4, 3); } }, 20, 20, 9, 7);
  assert.deepEqual(nested, plain); assert.ok(inner.length > 10);
});

test("fried-reflections: with `only` it looks at no character but those asked for", () => {
  const reflections = createReflections(), g = createGrid(60, 40), only = new Uint8Array(g.n); only.fill(1, 20 * 60, 24 * 60); const floor = createMesh(box(40, 0.2, 40)), scene = { camera: { pos: [6, 3, 9], look: [0, 1, 0], fov: 50 }, meshes: [{ mesh: floor, color: 0x667788, reflect: 0.7 }, { mesh: createMesh(box(2, 3, 2)), pos: [0, 1.6, 0] }] };
  const all = createGrid(60, 40); createMeshRenderer().render(all, scene, { reflections: createReflections() }); createMeshRenderer().render(g, scene, { reflections, only });
  for (let i = 20 * 60; i < 24 * 60; i++) assert.equal(g.ch[i], all.ch[i], `character ${i}`);
});
