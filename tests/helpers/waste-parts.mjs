// How much each of these throws away, in KB a picture: outlines, a blast, a mirror looked into by pictures of two sizes, models with colours behind them.
//   node --expose-gc --min-semi-space-size=128 --max-semi-space-size=128 tests/helpers/waste-parts.mjs      (run by tests/fried-same-picture.test.js)
import { createGrid } from "../../addons/fried-grid.js";
import { strokeEllipse, strokePoly } from "../../addons/fried-raster.js";
import { createBursts } from "../../addons/fried-burst.js";
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook } from "../../addons/fried-look.js";
import { box } from "../../examples/far-road/road.js";

const g = createGrid(90, 80), small = createGrid(60, 50), put = (x, y, c) => g.set(x, y, c, 0xffffff), corners = [[10, 10], [40, 14], [34, 40], [12, 30]];
const bursts = createBursts(), renderer = createMeshRenderer(), reflections = createReflections({ rain: 0.5 }), look = createLook("scratch"), backing = createBacking({ on: true });
const floor = createMesh(box(40, 0.2, 40)), thing = createMesh(box(2, 3, 2)); let t = 0;
const scene = (mirror) => ({ camera: { pos: [7 + Math.sin(t / 50), 3, 9], look: [0, 1, 0], fov: 50 }, meshes: [{ mesh: floor, color: 0x667788, reflect: mirror }, { mesh: thing, color: 0xcc7733, pos: [0, 1.6, 0] }], lights: [{ p: [3, 3, 3], power: 2, r: 9 }], sun: { dir: [-0.4, -0.8, -0.3], power: 0.8 }, ambient: [0.2, 0.2, 0.25] });
const wet = scene(0.7), dry = scene(false);
const work = {
  outlines: () => { for (let k = 0; k < 10; k++) { strokeEllipse(put, 40, 40, 12 + k, 8, {}); strokePoly(put, corners, {}); } },
  blast: () => { if (t % 40 === 0) bursts.add({ x: 0, y: 0, size: 3 }, t / 60); bursts.drawBurnt(g, t / 60, { x: -11, y: -4, unit: 0.25, floor: () => 0 }); bursts.draw(g, t / 60, { x: -11, y: -4, unit: 0.25, floor: () => 0 }); },
  mirror: () => { for (const on of [g, small]) renderer.render(on, wet, { look, reflections, time: t / 60 }); },
  coloured: () => { renderer.render(g, dry, { look, backing }); },
};
const told = {}, half = [];                                    // (the middle one of fifteen rounds: the engine may still be settling in the first few)
for (const name in work) {
  const f = work[name]; for (let i = 0; i < 400; i++, t++) f(); half.length = 0;
  for (let round = 0; round < 15; round++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; for (let i = 0; i < 4; i++, t++) f(); half.push((process.memoryUsage().heapUsed - before) / 4096); }
  told[name] = Math.round(half.sort((a, b) => a - b)[7]);
}
console.log(JSON.stringify(told));
