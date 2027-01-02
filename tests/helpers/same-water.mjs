// Seas, their cloths, fluids with walls and flames, boiled down to one number each: what a change for speed must leave as it was. `node tests/helpers/same-water.mjs` prints them; with `--waste` and
// --expose-gc --min-semi-space-size=128 --max-semi-space-size=128 how many KB a picture throws away (run by tests/fried-same-water.test.js).
import { createSea, blown, createGusts } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createFluid } from "../../addons/fried-fluid.js";
import { createElements } from "../../addons/fried-elements.js";
import { createFlame } from "../../addons/fried-fire.js";

const f = new Float64Array(1), u = new Int32Array(f.buffer); let h = 0;
const mix = (v) => { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); h ^= h >>> 15; }, all = (l, n = l.length) => { for (let i = 0; i < n; i++) mix(l[i]); };
const bed = (x, z) => Math.max(-25, 6 - Math.sqrt((x - 60) * (x - 60) + (z + 40) * (z + 40)) * 0.16 + ((x * 7) % 5) * 0.1), COAST = { bed, from: [-250, -250], to: [250, 250] };
const where = (i) => [((i * 37.7) % 400) - 200, ((i * 91.3) % 400) - 200];
const sea = (coast) => () => { const s = createSea({ ...blown(9), coast }), out = {}; return [() => s.step(1 / 60), () => { for (let i = 0; i < 300; i++) { const [x, z] = where(i); mix(s.level(x, z)); mix(s.up(x, z)); s.at(x, z, out); mix(out.y + out.up * 3 + out.nx * 7 + out.ny * 11 + out.nz * 13 + (out.white ? 1 : 0)); } }]; };
const cloth = (coast, gusts) => () => {
  const s = createSea({ ...blown(9), coast }), c = createSeaMesh(s, coast ? { shallows: [0xd9d2a0, 0x8fd0b4, 0x4fb3ae], clear: 11, gusts: gusts ? createGusts({ size: 55, speed: 7 }) : null } : {}), cam = { pos: [0, 7, 0], look: [30, 0, -18], fov: 60 };
  return [() => { s.step(1 / 60); cam.pos[0] += 0.05; c.draw(cam, { cols: 100, rows: 90, aspect: 2 }); }, () => { for (const m of c.meshes) { mix(m.mesh.triangles); all(m.mesh.positions, m.mesh.triangles * 9); all(m.mesh.normals, m.mesh.triangles * 3); } }];
};
const grid = (cols, rows) => { const n = cols * rows, g = { cols, rows, ch: new Uint32Array(n), fg: new Uint32Array(n), bg: new Uint32Array(n), set(x, y, c, a, b) { const i = y * cols + x; g.ch[i] = typeof c === "string" ? c.charCodeAt(0) : c; g.fg[i] = a; if (b !== undefined) g.bg[i] = b; } }; return g; };
export const SCENES = {
  open: sea(null), coast: sea(COAST), cloth: cloth(null), shore: cloth(COAST, false), gusts: cloth(COAST, true),
  fluid() { const w = createFluid(70, 36), walls = new Uint8Array(70 * 36); for (let y = 4; y < 30; y++) walls[y * 70 + 30 + (y >> 2)] = 1; w.setWalls(walls); let t = 0; return [() => { if (t % 20 === 0) w.splash(12 + (t % 50), 18, { ink: t % 3 }); w.stir(10, 9, 20 + (t % 9), 14); w.step(1 / 15); t++; }, () => { for (let y = 0; y < 36; y += 3) for (let x = 0; x < 70; x += 3) { mix(w.ink(x, y)); mix(w.height(x, y)); } }]; },
  elements() { const e = createElements(60, 30, { ragged: 0 }); e.paint("fuel", 0, 10, 59, 10, { radius: 2 }); e.paint("wall", 20, 20, 50, 20, { radius: 1 }); e.ignite(2, 10); const g = grid(60, 30); return [() => e.step(), () => { all(e.fuel); all(e.burn); all(e.hot); }]; },
  flame() { const w = createFlame(40, 30), g = grid(40, 30); let t = 0; return [() => { t += 1 / 15; w.update(t); w.draw(g, { colors: [0x401000, 0xa03008, 0xffa030, 0xfff0c0] }); }, () => { all(g.ch); all(g.fg); all(g.bg); }]; },
};
export function sums(name, steps = 40) { h = 0; const [step, look] = SCENES[name](); for (let i = 0; i < steps; i++) { step(); look(); } return (h >>> 0).toString(16); }
function waste(name) { const [step] = SCENES[name](); for (let i = 0; i < 200; i++) step(); const half = []; for (let r = 0; r < 7; r++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; for (let i = 0; i < 4; i++) step(); half.push((process.memoryUsage().heapUsed - before) / 4096); } return Math.round(half.sort((a, b) => a - b)[3]); }
if (process.argv[1]?.endsWith("same-water.mjs")) { const o = {}; for (const n in SCENES) o[n] = process.argv.includes("--waste") ? waste(n) : sums(n); console.log(JSON.stringify(o)); }
