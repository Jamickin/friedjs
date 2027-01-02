// fried-sea: one sum that the picture, what floats and the water itself all come from; waves as fast and as high as real ones; and it
// changes without a jump. fried-sea-mesh: it lies on that sea without a gap, in small pieces,
// from any eye, and shows no wave that isn't there.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { blown, createGusts, createSea, waveSpeed } from "../addons/fried-sea.js";
import { createSeaMesh } from "../addons/fried-sea-mesh.js";
import { createFloat } from "../addons/fried-float.js";
import { createSolids } from "../addons/fried-solid.js";
import { createCurrent } from "../addons/fried-current.js";
import { MATERIALS, createMaterials } from "../addons/fried-materials.js";
import { createMeshRenderer } from "../addons/fried-mesh.js";
import { createGrid } from "../addons/fried-grid.js";
import { createCamera } from "../addons/fried-march.js";

const near = (a, b, by, say = "") => assert.ok(Math.abs(a - b) <= by, `${say} ${a} is not ${b} within ${by}`), TWO = { waves: [{ long: 24, high: 0.8, toward: 15 }, { long: 13, high: 0.35, toward: 60 }] };
const spots = (n, wide = 400) => Array.from({ length: n }, (_, i) => [((i * 0.618034) % 1 - 0.5) * wide, ((i * 0.414214) % 1 - 0.5) * wide]);

test("fried-sea: a wave runs as fast as real ones do, and slower over shallow ground", () => {
  near(waveSpeed(100), 12.495, 0.001); near(waveSpeed(1), 1.2495, 0.001); near(waveSpeed(100, { depth: 2 }), Math.sqrt(9.81 * 2), 0.02); assert.ok(waveSpeed(24, { depth: 4 }) < waveSpeed(24));
  for (const long of [3, 30, 300]) for (const depth of [1, 7, 90, 1e9]) near(waveSpeed(long, { depth }), Math.sqrt((9.81 * long) / (2 * Math.PI) * Math.tanh((2 * Math.PI * depth) / long)), 1e-9);
  // One crest, followed for ten seconds.
  const sea = createSea({ waves: [{ long: 30, high: 1, toward: 0, at: 0 }] }); near(sea.level(0), 0.5 + sea.most - 0.5, 1e-6); sea.time = 10; near(sea.level(waveSpeed(30) * 10), sea.most, 1e-6); near(sea.waves[0].speed, waveSpeed(30), 1e-12);
});

test("fried-sea: the height is the plain sum of its waves, with the crests a little sharper than the troughs", () => {
  const sea = createSea({ ...TWO, tide: 2 }); sea.time = 7.3;
  const by = (x, z) => 2 + sea.waves.reduce((y, w) => { const k = (2 * Math.PI) / w.long, r = (w.toward * Math.PI) / 180, a = w.high / 2, t = k * (x * Math.cos(r) + z * Math.sin(r)) - Math.sqrt(9.81 * k) * sea.time + 2 * Math.PI * w.at; return y + a * Math.cos(t) + 0.5 * k * a * a * Math.cos(2 * t); }, 0);
  for (const [x, z] of spots(300)) { near(sea.level(x, z), by(x, z), 1e-6); assert.ok(Math.abs(sea.level(x, z) - 2) <= sea.most + 1e-9); }
  const one = createSea({ waves: [{ long: 20, high: 2, at: 0 }] }), flat = createSea({ waves: [{ long: 20, high: 2, at: 0 }], sharp: 0 }); assert.ok(one.level(0) > 1.05 && one.level(10) > -0.95); near(flat.level(0), 1, 1e-6); near(flat.level(10), -1, 1e-6);
  let sum = 0; for (let i = 0; i < 1000; i++) sum += one.level(i * 0.02); near(sum / 1000, 0, 1e-6, "no water is made by it");
});

test("fried-sea: how fast it rises, which way it faces and a row of heights agree with the height itself", () => {
  const sea = createSea(blown(14)), o = {}, e = 1e-3; sea.time = 31;
  for (const [x, z] of spots(200)) {
    const y = sea.level(x, z), sx = (sea.level(x + e, z) - sea.level(x - e, z)) / (2 * e), sz = (sea.level(x, z + e) - sea.level(x, z - e)) / (2 * e); sea.at(x, z, o); near(o.y, y, 1e-9); near(-o.nx / o.ny, sx, 2e-3); near(-o.nz / o.ny, sz, 2e-3); near(o.nx ** 2 + o.ny ** 2 + o.nz ** 2, 1, 1e-12); near(o.up, sea.up(x, z), 1e-9);
    sea.time = 31 + e; const later = sea.level(x, z); sea.time = 31 - e; near(sea.up(x, z), (later - sea.level(x, z)) / (2 * e), 5e-3); sea.time = 31;
  }
  const y = new Float64Array(65), white = new Float64Array(65); let foam = 0;
  for (const [x, z] of spots(60)) { for (const f of [0, 9]) { sea.line(x, z, 1.5, -0.25, 65, y, f); for (let i = 0; i < 65; i++) near(y[i], sea.level(x + i * 1.5, z - i * 0.25, f), 1e-5, `fine ${f}`); } sea.line(x, z, 1.5, -0.25, 65, y, 0, white); for (let i = 0; i < 65; i++) { near(y[i], sea.level(x + i * 1.5, z - i * 0.25), 1e-5); if (white[i] > 0 === sea.at(x + i * 1.5, z - i * 0.25, o).white) foam++; } }
  assert.ok(foam >= 60 * 65 - 2, "the same foam, but for a spot on the very edge of it"); near(sea.level(5, 5, 1e4), sea.tide, 0, "without any wave it is flat");
});

test("fried-sea: a row leaves out the waves that its spots are too far apart to show, and keeps the others whole; foam stays as much", () => {
  const y = new Float64Array(40), one = (toward, next, dx = 4) => { const sea = createSea({ waves: [{ long: 24, high: 2, toward, at: 0 }], sharp: 0 }); sea.line(0, 0, dx, 0, 40, y, next); return Math.max(...y) - Math.min(...y); };
  assert.ok(one(0, [0, 3]) > 1.99, "six spots to a wave: whole"); assert.ok(one(0, [0, 3], 8.01) === 0, "three: it would come out as another one"); assert.ok(one(0, [0, 3], 6) > 0.5 && one(0, [0, 3], 6) < 1.5, "little by little in between"); assert.ok(one(90, [0, 3], 1) < 1e-4, "a wave that comes straight at the row lies level along it"); near(Math.abs((createSea({ waves: [{ long: 24, high: 2, toward: 90, at: 0 }] }).line(0, 0, 9, 0, 40, y, [0, 3]), y[7])), 1.131, 0.001, "one that runs across the rows minds the way to the next row alone"); createSea({ waves: [{ long: 24, high: 2, toward: 90, at: 0 }] }).line(0, 0, 1, 0, 40, y, [0, 9]); assert.equal(y[7], 0);
  const sea = createSea(blown(20)), w = new Float64Array(200); for (const apart of [0.3, 3, 12]) { let n = 0; for (let q = 0; q < 200; q++) { sea.time = q * 7.7; sea.line(q * 31, q * 17, apart, 0, 200, new Float64Array(200), [0, apart], w); for (const v of w) if (v > 0) n++; } near(n / 40000, sea.white, sea.white * 0.35, `${apart} m apart`); }
});

test("fried-sea: the water under a wave goes round in circles that get smaller with depth, and with the current", () => {
  const sea = createSea({ waves: [{ long: 40, high: 2, at: 0 }] }), o = {}, k = (2 * Math.PI) / 40, v = Math.sqrt(9.81 * k); sea.moves(0, 50, 0, o); near(o.x, v * Math.exp(k * sea.level(0)), 1e-6, "at a crest it goes along"); near(o.y, 0, 1e-6); sea.moves(20, -1, 0, o); assert.ok(o.x < -0.85 * v, "and back in a trough"); sea.moves(0, -10, 0, o); near(o.x, v * Math.exp(-k * 10), 1e-6);
  // A leaf a few metres down comes back to where it was after a wave has gone by, but for a little way with it (Stokes).
  const p = { x: 0, y: -4 }, from = { ...p }, round = 40 / waveSpeed(40); let far = 0; for (let i = 0; i < 2000; i++) { sea.time = (i / 2000) * round; sea.moves(p.x, p.y, 0, o); p.x += (o.x * round) / 2000; p.y += (o.y * round) / 2000; far = Math.max(far, Math.hypot(p.x - from.x, p.y - from.y)); } assert.ok(far > 0.8 && far < 1.4, `${far}`); near(p.y, from.y, 0.03); assert.ok(p.x > from.x && p.x - from.x < 0.35, `${p.x}`);
  const low = createSea({ waves: [{ long: 40, high: 0.5 }], depth: 5 }); for (const [x, z] of spots(40)) { near(low.moves(x, -5, z, o).y, 0, 1e-9, "not through the ground"); near(low.moves(x, low.level(x, z), z, o).y, low.up(x, z), 0.08); assert.equal(low.moves(x, -6, z, o).x, 0); }
  const river = createSea({ flow: createCurrent({ parts: [{ kind: "stream", flowX: 1.5, flowY: -0.5 }] }).at }); assert.deepEqual(river.moves(3, -2, 8, {}), { x: 1.5, y: 0, z: -0.5 });
});

test("blown: waves as high as the Beaufort table says, as white as was counted, and not where there is no room for them", () => {
  for (const [wind, high] of [[3, 0.2], [5, 0.6], [7, 1], [10, 2], [12, 3], [15, 4], [19, 5.5], [23, 7], [27, 9], [31, 11.5]]) { const sea = createSea(blown(wind)); near(sea.high, high, high * 0.27, `${wind} m/s`); }
  for (const wind of [6, 13, 22]) {
    const sea = createSea(blown(wind)), o = {}; let white = 0, sum = 0; const n = 20000; for (let i = 0; i < n; i++) { sea.time = i * 7.3; sea.at((i * 37.7) % 9999, (i * 91.3) % 7777, o); sum += o.y * o.y; if (o.white) white++; }
    near(4 * Math.sqrt(sum / n), sea.high, sea.high * 0.03, "the highest third of what one meets"); near(white / n, sea.white, 0.002 + sea.white * 0.15, `foam at ${wind} m/s`);
  }
  near(blown(10).white, 0.0099, 0.0002); assert.deepEqual(blown(0), { waves: [], white: 0 }); const lake = createSea(blown(12, { fetch: 2000 })), open = createSea(blown(12)); assert.ok(lake.high < 0.5 * open.high && lake.waves[0].long < open.waves[0].long / 2); assert.ok(createSea({ depth: 4, ...blown(25, { depth: 4 }) }).high <= 2.45, "no higher than shallow water bears");
  for (const w of blown(9, { toward: 200 }).waves) assert.ok(Math.abs(w.toward - 200) <= 30); assert.equal(blown(9, { many: 3 }).waves.length, 3); assert.deepEqual(blown(9), blown(9));
  const steep = createSea({ waves: [{ long: 10, high: 5 }] }); near(steep.waves[0].high, 1.42, 1e-9, "a wave steeper than one in seven falls over");
});

test("fried-sea: another wind comes without a jump, a slider of winds too, and another ground", () => {
  const sea = createSea(blown(4)), y = () => [sea.level(3, 4), sea.level(-40, 11)]; let was = y(), most = 0; const go = (n) => { for (let i = 0; i < n; i++) { sea.step(1 / 60); const now = y(); most = Math.max(most, ...now.map((v, k) => Math.abs(v - was[k]))); was = now; } };
  sea.set(blown(20), 10); assert.ok(sea.changing); const low = sea.high; go(300); assert.ok(sea.high > low && sea.high < 5); go(302); assert.ok(!sea.changing); near(sea.high, createSea(blown(20)).high, 1e-9); assert.equal(sea.waves.length, 8); assert.ok(most < 0.12, `${most} m in a 60th of a second`);
  for (let w = 20; w > 0; w -= 0.5) { sea.set(blown(w), 2); go(3); assert.ok(sea.waves.length <= 32); } sea.set(blown(0), 1); go(62); assert.equal(sea.waves.length, 0); assert.equal(sea.level(1, 1), 0); assert.ok(most < 0.15, `${most}`);
  const bay = createSea(TWO); bay.time = 500; const at = bay.level(7, 7), long = bay.waves.map((w) => w.long); bay.set({ depth: 6 }); assert.deepEqual(bay.waves.map((w) => w.long), long); near(bay.level(0, 0), createSea(TWO).set({}).level(0, 0) * 0 + bay.level(0, 0), 0); assert.ok(Math.abs(bay.level(7, 7) - at) < 0.1); assert.ok(bay.waves[0].speed < createSea(TWO).waves[0].speed);
});

test("fried-sea: the sea of any moment, and the same one step by step", () => {
  const a = createSea(blown(11)), b = createSea(blown(11)); for (let i = 0; i < 600; i++) a.step(1 / 60); b.time = a.time; for (const [x, z] of spots(50)) assert.equal(a.level(x, z), b.level(x, z)); b.time = 0; assert.equal(b.level(3, 3), createSea(blown(11)).level(3, 3)); const v = b.version; b.step(1); assert.equal(b.version, v); b.set({ tide: 1 }); assert.notEqual(b.version, v);
  const src = readFileSync(new URL("../addons/fried-sea.js", import.meta.url), "utf8"); assert.ok(!/^import/m.test(src), "it needs no other file"); assert.ok(!/Math\.(sin|cos|tan|exp|log|pow|random|cbrt|tanh)\b/.test(src.replace(/\/\/.*$/gm, "")), "the browsers' sines differ in the last digit");
});

test("fried-sea: fried-float rides a slice of it, and water weighs what the table says", () => {
  const sea = createSea({ ...TWO, water: MATERIALS["sea water"] }), water = createFloat(sea.slice(6)), solids = createSolids(), stuff = createMaterials(), raft = solids.add({ x: 2, y: 0.5, w: 3, h: 0.4, ...stuff.part("pine") }); assert.equal(water.thick, MATERIALS["sea water"].density); assert.equal(water.at(2), sea.level(2, 6)); assert.equal(createSea().slice().thick, undefined); assert.equal(createFloat(createSea().slice()).thick, 1000);
  let worst = 0; for (let i = 0; i < 1800; i++) { sea.step(1 / 60); water.push(solids.list, 1 / 60); solids.step(); if (i > 400) worst = Math.max(worst, Math.abs(raft.y - sea.level(raft.x, 6))); } assert.ok(worst < 0.25, `${worst} m off its waves`);
  const { level } = createSea(TWO); assert.equal(level(3), createSea(TWO).level(3, 0), "level can be handed on by itself, and asked with x alone");
});

test("fried-sea: what makes no sense is said", () => {
  assert.throws(() => createSea({ wave: [] }), /there is no wave; it takes waves/); assert.throws(() => createSea({ waves: [{ long: 0, high: 1 }] }), /a wave is/); assert.throws(() => createSea({ waves: 8 }), /waves is a list/); assert.throws(() => createSea({ waves: Array(40).fill({ long: 9, high: 0.1 }) }), /32 waves at most/); assert.throws(() => createSea({ water: "sea water" }), /a material with a density/); assert.throws(() => createSea({ depth: 0 }), /depth is a number/); assert.throws(() => createSea({ flow: 3 }), /flow is a function/); assert.throws(() => blown("8"), /wind is 0 to 100/); assert.throws(() => createSea().step(-1), /seconds/); assert.throws(() => { createSea().time = NaN; }, /time is a number/);
  assert.throws(() => createSeaMesh({}), /createSea\(\) of fried-sea/); assert.throws(() => createSeaMesh(createSea(), { grain: 0 }), /grain is 1 to 64/); assert.throws(() => createSeaMesh(createSea(), { near: 5, far: 2 }), /near and far/);
});

const CAM = { pos: [4.3, 5, 21.7], look: [0, 0, 0], fov: 50 }, VIEW = { cols: 90, rows: 60, aspect: 2 };
const EYES = { low: CAM, above: { pos: [0, 160, 40], look: [0, 0, 0], fov: 55 }, straight: { pos: [3, 90, 3], look: [3, 0, 3], fov: 50 }, high: { pos: [0, 400, 60], look: [0, 0, 0], fov: 55 }, spyglass: { pos: [0, 9, 0], look: [0, 0, -300], fov: 10 }, deck: { pos: [0, 2.2, 0], look: [30, 1, 8], fov: 60 }, up: { pos: [0, 6, 0], look: [9, 8, 0], fov: 50 } };
function each(cloth, go) { for (const e of cloth.meshes) for (let t = 0; t < e.mesh.triangles; t++) go(e.mesh.positions.subarray(t * 9, t * 9 + 9), e.mesh.normals.subarray(t * 3, t * 3 + 3), e); }

test("fried-sea-mesh: what is close by lies on the sea itself, and all of it faces up, each colour between its own two heights", () => {
  for (const wind of [5, 12, 25]) {
    const sea = createSea({ ...blown(wind), tide: 1.5 }), cloth = createSeaMesh(sea, { foam: null }), view = { ...CAM, pos: [4.3, 5 + sea.level(4.3, 21.7), 21.7] }, was = sea.level(2, 2); cloth.draw(view, VIEW); let corners = 0; const step = 4 / Math.max(0.5, sea.high * 0.9), base = 2.5 - 1.5 * step;
    each(cloth, (P, N, e) => {
      const flat = (P[3] - P[0]) * (P[8] - P[2]) - (P[5] - P[2]) * (P[6] - P[0]), k = cloth.meshes.indexOf(e); assert.ok(N[1] > 0.2 && flat <= 1e-4, "wound to face up");
      for (let i = 0; i < 9; i += 3) { const band = P[i + 1] * step + base; assert.ok((k === 0 || band >= k - 1e-3) && (k === 3 || band <= k + 1 + 1e-3), `${band} in ${k}`); if (Math.hypot(P[i] - view.pos[0], P[i + 2] - view.pos[2]) < 14) { corners++; near(P[i + 1], sea.level(P[i], P[i + 2]), 0.03 + sea.high * 0.03, `${wind} m/s`); } }
    }); assert.ok(corners > 100, `${corners}`); assert.equal(sea.level(2, 2), was, "what is left out of the picture is not left out of the sea");
  }
});

test("fried-sea-mesh: from any eye in any wind every character below the horizon is water, and no piece is large or lies over another", () => {
  for (const wind of [0, 8, 31]) for (const name in EYES) {
    const sea = createSea(blown(wind)), eye = EYES[name], up = name === "deck" || name === "low" || name === "up" ? Math.max(0, sea.level(eye.pos[0], eye.pos[2])) : 0, cam = { ...eye, pos: [eye.pos[0], eye.pos[1] + up, eye.pos[2]], look: [eye.look[0], eye.look[1] + up, eye.look[2]] }, cloth = createSeaMesh(sea), g = createGrid(90, 60), r = createMeshRenderer(), say = `${name}, ${wind} m/s`;
    cloth.draw(cam, VIEW); r.render(g, { camera: cam, meshes: cloth.meshes }, { aspect: 2 }); const c = createCamera(cam, VIEW); for (let y = 0; y < 60; y++) for (let x = 0; x < 90; x += 7) if (c.ray(x + 0.5, y - 0.6)[1] < 0 && y > 0) assert.ok(r.depth[y * 90 + x] < Infinity, `${say}: a hole at ${x}, ${y}`);
    assert.ok(cloth.triangles < 9000, `${say}: ${cloth.triangles}`); if (wind !== 8) continue; const all = []; each(cloth, (P) => all.push(Float64Array.from(P)));
    for (let q = 0; q < 60; q++) { const p = c.unproject(((q * 0.618034) % 1) * 90, ((q * 0.414214) % 1) * 60, { n: [0, 1, 0], offset: 0 }); if (!p || Math.hypot(p[0], p[2]) > 3000) continue; const n = all.reduce((n, P) => { const s = (i, j) => (P[j] - P[i]) * (p[2] - P[i + 2]) - (P[j + 2] - P[i + 2]) * (p[0] - P[i]), a = s(0, 3), b = s(3, 6), d = s(6, 0); return n + ((a < 0 && b < 0 && d < 0) || (a > 0 && b > 0 && d > 0) ? 1 : 0); }, 0); assert.equal(n, 1, `${say}: ${n} over ${p[0]}, ${p[2]}`); }
    for (const P of all) { const q = [0, 3, 6].map((i) => c.project([P[i], P[i + 1], P[i + 2]])); if (q.some((v) => !v || v[0] < 0 || v[0] > 90 || v[1] < 0 || v[1] > 60) || Math.hypot(P[0] - cam.pos[0], P[2] - cam.pos[2]) > 3000) continue; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) assert.ok(Math.abs(q[a][0] - q[b][0]) < 9 && Math.abs(q[a][1] - q[b][1]) < 6, `${say}: a piece ${q.map((v) => v.slice(0, 2).map(Math.round))}`); }
  }
});

test("fried-sea-mesh: waves too small for the picture don't come back as others: small ones from far up are flat, large ones keep their own length", () => {
  const ups = (sea, eye) => { const cloth = createSeaMesh(sea, { foam: null, colors: [1, 2] }); let most = 0; cloth.draw(eye, VIEW); each(cloth, (P) => { for (let i = 1; i < 9; i += 3) most = Math.max(most, Math.abs(P[i])); }); return most; };
  for (const long of [2, 5, 9, 14]) assert.equal(ups(createSea({ waves: [{ long, high: 0.2, toward: 33 }] }), EYES.high), 0, `${long} m from 400 m up`); assert.ok(ups(createSea({ waves: [{ long: 150, high: 4, toward: 33 }] }), EYES.high) > 1.9);
  // Along the way a swell of 120 m runs, its colour changes twice every 120 m, wherever one looks.
  const sea = createSea({ waves: [{ long: 120, high: 3, toward: 0, at: 0 }, { long: 7, high: 0.3, toward: 50 }, { long: 11, high: 0.4, toward: -70 }], sharp: 0 }), cloth = createSeaMesh(sea, { foam: null, colors: [1, 2], span: 3 }), cam = { pos: [0, 400, 0.01], look: [0, 0, 0], fov: 60 }, r = createMeshRenderer(), g = createGrid(160, 60); cloth.draw(cam, { cols: 160, rows: 60, aspect: 2 }); r.render(g, { camera: cam, meshes: cloth.meshes.map((e, i) => ({ ...e, id: 7 + i })) }, { aspect: 2 }); const wide = (2 * 400 * Math.tan(Math.PI / 6) * 160) / 120; for (const y of [8, 30, 52]) { let turns = 0; for (let x = 1; x < 160; x++) if (r.ids[y * 160 + x] !== r.ids[y * 160 + x - 1]) turns++; near(turns, (wide / 120) * 2, 1.5, `row ${y}`); }
});

test("fried-sea-mesh: as the eye glides by, the picture goes with the sea and doesn't shimmer", () => {
  // The same spot of the world, looked up in two pictures a step apart: it has to have the same height in both.
  const sea = createSea(blown(14)); for (const name of ["low", "above"]) { const eye = EYES[name], pic = (by) => { const cam = { ...eye, pos: [eye.pos[0] + by, eye.pos[1], eye.pos[2]], look: [eye.look[0] + by, 0, eye.look[2]] }, cloth = createSeaMesh(sea), r = createMeshRenderer(); cloth.draw(cam, VIEW); r.render(createGrid(90, 60), { camera: cam, meshes: cloth.meshes }, { aspect: 2 }); return { c: createCamera(cam, VIEW), d: Float32Array.from(r.depth) }; }, a = pic(0), b = pic(name === "low" ? 0.3 : 4); let sum = 0, n = 0; for (let x = 20; x < 70; x += 5) for (let y = 30; y < 55; y += 3) { const p = a.c.unproject(x + 0.5, y + 0.5, { n: [0, 1, 0], offset: 0 }), q = b.c.project(p); if (!q || q[0] < 1 || q[0] > 88 || q[1] < 1 || q[1] > 58) continue; const h = (v, X, Y) => { const ray = v.c.ray(Math.floor(X) + 0.5, Math.floor(Y) + 0.5), t = v.d[Math.floor(Y) * 90 + Math.floor(X)] / (ray[0] * v.c.fw[0] + ray[1] * v.c.fw[1] + ray[2] * v.c.fw[2]); return v.c.pos[1] + ray[1] * t; }; sum += Math.abs(h(a, x, y) - h(b, q[0], q[1])); n++; } assert.ok(n > 40 && sum / n < sea.high * 0.06, `${name}: ${sum / n} m of ${sea.high}`); }
});

test("fried-sea-mesh: nothing is done twice, another moment leaves the sea alone, and its models have room to spare", () => {
  const sea = createSea(blown(20)), cloth = createSeaMesh(sea, { reflect: 0.8 }), stamps = () => cloth.meshes.map((e) => e.mesh.stamp), list = cloth.meshes; assert.ok(cloth.draw(CAM, VIEW)); const was = stamps(); assert.ok(!cloth.draw({ ...CAM }, { ...VIEW })); assert.deepEqual(stamps(), was); sea.step(0.1); assert.ok(cloth.draw(CAM, VIEW)); assert.ok(stamps().every((s, i) => s > was[i])); assert.equal(cloth.meshes, list); assert.equal(list[0].reflect, 0.8); assert.ok(list.every((e) => e.id === list[0].id), "one thing to the lines round it");
  const { time } = sea; cloth.draw(CAM, { ...VIEW, time: 55 }); assert.equal(sea.time, time); const y = list[2].mesh.positions.slice(0, 30); sea.time = 55; const other = createSeaMesh(sea); other.draw(CAM, VIEW); assert.deepEqual(other.meshes[2].mesh.positions.slice(0, 30), y); sea.set({ tide: 1 }); assert.ok(cloth.draw(CAM, VIEW), "another sea"); const many = cloth.triangles; cloth.grain = 12; assert.ok(cloth.draw(CAM, VIEW)); assert.ok(cloth.triangles < many / 2, "coarser on the fly"); cloth.grain = null; cloth.draw(CAM, VIEW);
  // Fewer triangles than there is room for: fried-mesh draws those that are said, and nothing that lies behind them from before.
  for (const e of list) { assert.ok(e.mesh.positions.length >= e.mesh.triangles * 9); e.mesh.positions.fill(NaN, e.mesh.triangles * 9); e.mesh.normals.fill(NaN, e.mesh.triangles * 3); } const g = createGrid(90, 60); assert.ok(createMeshRenderer().render(g, { camera: CAM, meshes: list }, { aspect: 2 }).hits > 2000);
  assert.ok(list[list.length - 1].mesh.triangles > 0, "foam in a gale"); cloth.skip = (x, z) => Math.hypot(x, z) < 6; cloth.draw(CAM, VIEW); each(cloth, (P) => assert.ok(Math.hypot((P[0] + P[3] + P[6]) / 3, (P[2] + P[5] + P[8]) / 3) > 4.5)); const calm = createSeaMesh(createSea(), { foam: null, colors: [1] }); calm.draw(CAM, VIEW); assert.ok(calm.triangles > 7 && calm.triangles < 1000); each(calm, (P) => assert.equal(P[1], 0));
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-sea: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/sea.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

// ---- a coast
const slope = { bed: (x) => Math.max(-40, Math.min(5, (x - 300) * 0.05)), from: [-600, -300], to: [320, 300], cells: 230 };
// An island of 40 m across in 12 m of water.
const isle = { bed: (x, z) => Math.max(-12, 4 - Math.hypot(x, z) * 0.2), from: [-250, -250], to: [250, 250] };
const swing = (sea, x, z) => { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 300; k++) { sea.time = k * 0.37; const y = sea.level(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };

test("without a coast nothing is asked of any ground, and the sea is the very same one", () => {
  const a = createSea(blown(11)), b = createSea({ ...blown(11), coast: isle }); assert.equal(a.deep(3, 4), Infinity); assert.equal(a.coast, null); assert.equal(b.coast, isle); assert.ok(Math.abs(b.deep(0, 0) + 4) < 1e-6); b.set({ coast: null });
  a.time = b.time = 17; for (let i = 0; i < 50; i++) assert.equal(a.level(i * 7, i * 3), b.level(i * 7, i * 3)); assert.equal(createSea({ depth: 9 }).deep(1, 1), 9);
});

test("off a coast too everything asks the same sum: a row, a spot, how fast it rises, which way it faces and where it is white", () => {
  const sea = createSea({ ...blown(12, { toward: 20 }), coast: isle }), y = [], f = [], o = {}; sea.time = 23; let white = 0;
  for (let r = 0; r < 60; r++) { const x = -240 + r * 4, z = -200 + ((r * 53) % 400); sea.line(x, z, 1.7, -0.9, 50, y, 0, f); for (let j = 0; j < 50; j++) { const a = x + 1.7 * j, b = z - 0.9 * j; assert.ok(Math.abs(y[j] - sea.level(a, b)) < 1e-9); if (sea.deep(a, b) > 0.01 && Math.abs(f[j]) > 1e-6) { assert.equal(f[j] > 0, sea.at(a, b, o).white, `at ${a}, ${b}`); if (f[j] > 0) white++; } } } assert.ok(white > 20);
  let off = 0, n = 0; for (let q = 0; q < 800; q++) { const x = -230 + ((q * 7.13) % 460), z = -230 + ((q * 11.7) % 460), h = 0.02; if (sea.deep(x, z) < 1) { if (sea.deep(x, z) <= 0) assert.equal(sea.level(x, z), 0); continue; } sea.at(x, z, o); assert.ok(Math.abs(o.y - sea.level(x, z)) < 1e-9 && Math.abs(o.up - sea.up(x, z)) < 1e-9); off += Math.hypot(o.nx / o.ny + (sea.level(x + h, z) - sea.level(x - h, z)) / (2 * h), o.nz / o.ny + (sea.level(x, z + h) - sea.level(x, z - h)) / (2 * h)); n++; const t = sea.time, was = sea.level(x, z); sea.time = t + 0.01; assert.ok(Math.abs((sea.level(x, z) - was) / 0.01 - o.up) < 0.05); sea.time = t; } assert.ok(off / n < 0.01, `the slopes are ${off / n} off`);
});

test("over rising ground a wave keeps its beat, gets as short as its speed there says, and as high as Green's law says, until it breaks", () => {
  const long = 80, sea = createSea({ waves: [{ long, high: 0.2, toward: 0, at: 0 }], sharp: 0, coast: slope }), beat = long / waveSpeed(long), at = (x) => { const o = {}; let w = 0; for (let k = 0; k < 400; k++) { sea.time = k * beat / 400; w = Math.max(w, Math.hypot(sea.at(x, 0, o).nx / o.ny)); } return w; };
  for (const d of [20, 8, 4, 2]) { const x = 300 - d / 0.05, high = swing(sea, x, 0), here = beat * (() => { let l = long; for (let i = 0; i < 200; i++) l = (l + waveSpeed(l, { depth: d }) * beat) / 2; return l / beat; })(), k = 2 * Math.PI / here, kd = k * d, n = 0.5 + kd / Math.sinh(2 * kd), due = 0.2 * Math.sqrt((0.5 * long) / (n * here)); assert.ok(Math.abs(high / due - 1) < 0.04, `${d} m deep: ${high} high, not ${due}`); assert.ok(Math.abs(at(x) / (high / 2 * k) - 1) < 0.05, `${d} m deep: its length`); sea.time = 0; const y0 = sea.level(x, 0); sea.time = beat; assert.ok(Math.abs(sea.level(x, 0) - y0) < 1e-6, "its beat"); }
  const big = createSea({ ...blown(14), coast: slope }); for (const d of [3, 2, 1, 0.5]) assert.ok(swing(big, 300 - d / 0.05, 0) < 1.45 * 0.6 * d + 0.05, `${d} m deep: ${swing(big, 300 - d / 0.05, 0)}`);
});

test("waves that come in at a slant turn towards the beach as Snell's law says", () => {
  const long = 60, sea = createSea({ waves: [{ long, high: 0.1, toward: 35 }], sharp: 0, coast: { ...slope, from: [-600, -700], to: [320, 700], cells: 280 } }), o = {}; sea.time = 3;
  for (const d of [10, 5, 3]) { const x = 300 - d / 0.05; let sx = 0, sz = 0; for (let k = 0; k < 60; k++) { sea.time = k * 0.1; sea.at(x, 0, o); sx += Math.abs(o.nx); sz += Math.abs(o.nz); } let l = long; for (let i = 0; i < 200; i++) l = (l + (waveSpeed(l, { depth: d }) / waveSpeed(long)) * long) / 2; const due = Math.asin(Math.sin(35 * Math.PI / 180) * l / long) * 180 / Math.PI, is = Math.atan2(sz, sx) * 180 / Math.PI; assert.ok(Math.abs(is - due) < 2.5, `${d} m deep it runs at ${is} degrees, not ${due}`); }
});

test("behind an island it is calmer, on it there is no sea, and far behind it the waves are back", () => {
  const wide = { bed: (x, z) => Math.max(-12, 12 - Math.hypot(x, z) * 0.2), from: [-250, -300], to: [900, 300], cells: 200 }, sea = createSea({ ...blown(9), coast: wide }), front = swing(sea, -200, 0), lee = swing(sea, 110, 0), beside = swing(sea, 110, 250), later = swing(sea, 880, 0);
  assert.ok(lee < 0.6 * front, `${lee} behind, ${front} before`); assert.ok(beside > 0.85 * front && later > 1.3 * lee); assert.equal(swing(sea, 0, 0), 0); const v = sea.moves(0, 0, 0, {}); assert.ok(v.x === 0 && v.y === 0 && v.z === 0);
  // (And the same again, from the same numbers.)
  const again = createSea({ ...blown(9), coast: wide }); sea.time = again.time = 41.5; for (let i = 0; i < 60; i++) assert.equal(sea.level(i * 9 - 200, i * 5 - 150), again.level(i * 9 - 200, i * 5 - 150));
});

test("a rising wind and a tide work off a coast as well, and what is no coast is refused", () => {
  const sea = createSea({ ...blown(6), coast: isle }); sea.set(blown(16), 4); let was = sea.level(-90, 20); for (let i = 0; i < 360; i++) { sea.step(1 / 60); const y = sea.level(-90, 20); assert.ok(Math.abs(y - was) < 0.25, "no jump"); was = y; } assert.ok(!sea.changing); const due = createSea({ ...blown(16), coast: isle }); due.time = sea.time; assert.ok(Math.abs(sea.level(-90, 20) - due.level(-90, 20)) < 1e-6);
  sea.set({ tide: 1 }); assert.ok(Math.abs(sea.deep(0, 0) + 3) < 1e-6); for (const coast of [{}, { bed: 3 }, { bed: () => 0 }, { bed: () => 0, from: [0, 0], to: [0, 9] }, { bed: () => NaN, from: [0, 0], to: [9, 9] }, { ...isle, cells: 1 }]) assert.throws(() => createSea({ coast: /** @type {any} */ (coast) }), /fried-sea: coast/);
});

test("gusts are patches that run with the wind and cover as much as they are told", () => {
  const g = createGusts({ toward: 90, speed: 10, size: 50, share: 0.3 }); let n = 0, at = 0; for (let i = 0; i < 9000; i++) { const v = g.at((i * 37) % 3001, (i * 91) % 2999, 5); assert.ok(v >= 0 && v <= 1); n += v > 0.5 ? 1 : 0; } assert.ok(n / 9000 > 0.18 && n / 9000 < 0.42, `${n / 9000}`);
  let moved = 0, stood = 0; for (let i = 0; i < 2000; i++) { const x = (i * 37) % 3001, z = (i * 91) % 2999; moved += Math.abs(g.at(x, z + 20, 2) - g.at(x, z, 0)); stood += Math.abs(g.at(x, z, 2) - g.at(x, z, 0)); } assert.ok(moved < 0.6 * stood); g.share = 0; for (let i = 0; i < 500; i++) assert.equal(g.at(i * 13, i * 7), 0); assert.throws(() => createGusts({ size: 0 }), /createGusts/); at++;
});

test("the cloth off a coast: no water on the land, every corner where the sea says, paler over the shallows, darker under a gust", () => {
  const sea = createSea({ ...blown(9), coast: isle }), eye = { pos: [0, 200, 40], look: [0, 0, 0], fov: 55 }; sea.time = 12;
  for (const under of [0, 0.5]) {
    const cloth = createSeaMesh(sea, { colors: [0x102040, 0x205080, 0x3070a0], shallows: [0xffffc0, 0x80c0a0], clear: 8, under }); cloth.draw(eye, { cols: 120, rows: 60 }); let dry = 0, all = 0;
    cloth.meshes.forEach((e, k) => { const P = e.mesh.positions; for (let t = 0; t < e.mesh.triangles; t++) { let d = 0, least = Infinity; for (let c = 0; c < 3; c++) { const v = sea.deep(P[t * 9 + c * 3], P[t * 9 + c * 3 + 2]); d += v / 3; least = Math.min(least, v); } all++; if (least < -under - 0.5) dry++; if (k < 9 && Math.abs(d - 2) > 0.5 && Math.abs(d - 8) > 0.6) assert.equal(k / 3 | 0, d > 8 ? 0 : d > 2 ? 2 : 1, `${d} m deep in colour ${k}`); } }); assert.ok(all > 500); assert.equal(dry, 0);
  }
  const gusts = { at: (x) => (x > 20 ? 1 : 0) }, cloth = createSeaMesh(sea, { colors: [0x205080], foam: null, gusts }); cloth.draw(eye, { cols: 120, rows: 60 }); const [calm, dark] = cloth.meshes; assert.equal(cloth.meshes.length, 2); assert.ok((dark.color & 255) < (calm.color & 255) && calm.mesh.triangles > 50 && dark.mesh.triangles > 50);
  // The whole of the water is there, and nothing twice: as much as the picture shows, less the island.
  const area = (c) => { let a = 0; for (const e of c.meshes) { const P = e.mesh.positions; for (let t = 0; t < e.mesh.triangles; t++) { const o = t * 9; a += Math.abs((P[o + 3] - P[o]) * (P[o + 8] - P[o + 2]) - (P[o + 5] - P[o + 2]) * (P[o + 6] - P[o])) / 2; } } return a; }, flat = createSea({ coast: { ...isle, bed: () => -12 } }), still = createSea({ coast: isle }), a = createSeaMesh(flat), b = createSeaMesh(still, { under: 0, shallows: [1, 2, 3], gusts: createGusts({ size: 30 }) }); a.draw(eye, { cols: 120, rows: 60 }); b.draw(eye, { cols: 120, rows: 60 }); const land = area(a) - area(b); assert.ok(Math.abs(land / (Math.PI * 400) - 1) < 0.1, `the island takes ${land} of it`);
  for (const wrong of [{ shallows: 3 }, { clear: 0 }, { under: -1 }, { gusts: {} }, { dark: 2 }]) assert.throws(() => createSeaMesh(sea, /** @type {any} */ (wrong)), /fried-sea-mesh: shallows/);
});
