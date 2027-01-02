// A small consumer of fried-sea and fried-sea-mesh in TypeScript: compiled by tests/fried-sea.test.js, never run.
import { blown, createGusts, createSea, waveSpeed, type Sea, type SeaCoast, type Wave } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createFloat } from "../../addons/fried-float.js";
import { createCurrent } from "../../addons/fried-current.js";
import { MATERIALS } from "../../addons/fried-materials.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
const mine: Wave[] = [{ long: 24, high: 0.8, toward: 15 }], sea: Sea = createSea({ waves: mine, water: MATERIALS["sea water"], flow: createCurrent().at, depth: 8 }), { level } = sea;
sea.set(blown(12, { toward: 40, fetch: 5e4 }), 10).step(1 / 60); const y: number = level(1) + sea.up(1, 2) + sea.at(1, 2).nx + sea.moves(1, -3, 2, { x: 0, y: 0, z: 0 }).z + waveSpeed(20, { depth: 3 }); sea.time = 4; const row = new Float64Array(8); sea.line(0, 0, 1, 0, 8, row, [0, 2], new Float64Array(8));
createFloat(sea.slice(3)).push([], 0.1);
const camera = { pos: [0, 4, 9], look: [0, 0, 0] }, cloth = createSeaMesh(sea, { colors: [1, 2], foam: null, grain: 8, reflect: 0.8 }), grid = { cols: 8, rows: 4, set() {} }; if (cloth.draw(camera, { cols: 8, rows: 4, time: 2 })) createMeshRenderer().render(grid, { camera, meshes: cloth.meshes });
const coast: SeaCoast = { bed: (x, z) => x * 0.05 - z, from: [-9, -9], to: [9, 9] }, gusts = createGusts({ size: 40 }); sea.set({ coast }); gusts.share = sea.deep(1, 2) > 0 ? 0.2 : 0; createSeaMesh(sea, { shallows: [1, 2], clear: 9, under: 0, gusts, dark: 0.3 }); sea.set({ coast: null });
// @ts-expect-error a coast says where
createSea({ coast: { bed: () => 1 } });
// @ts-expect-error a wave has a length
createSea({ waves: [{ high: 1 }] });
// @ts-expect-error its height can't be set
sea.high = y;
