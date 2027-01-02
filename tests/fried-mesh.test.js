import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, TRANSPARENT } from "../addons/fried-grid.js";
import { createLook, RAMPS } from "../addons/fried-look.js";
import { createCamera } from "../addons/fried-march.js";
import { pickLit } from "../addons/fried-march.js";
import { createShadows } from "../addons/fried-shadows.js";
import { createBacking } from "../addons/fried-backing.js";
import { createMesh, readStl, writeStl, meshInfo, orbitCamera, stepAngle, createMeshRenderer, groundGrain, hideBehind } from "../addons/fried-mesh.js";

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const text = (g) => { const rows = []; for (let y = 0; y < g.rows; y++) { let l = ""; for (let x = 0; x < g.cols; x++) l += String.fromCodePoint(g.ch[y * g.cols + x]); rows.push(l); } return rows; };

// A closed box from (x0, y0, z0) to (x1, y1, z1), Y up, wound outward (counter-clockwise seen from outside).
function boxTris(x0, y0, z0, x1, y1, z1) {
  const c = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const quads = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
  const out = [];
  for (const [a, b, cc, d] of quads) out.push(...c(a), ...c(b), ...c(cc), ...c(a), ...c(cc), ...c(d));
  return out;
}
// The same box as a text STL, Z up in the file (so the file's y is depth, its z height).
function textStl(tris, name = "cube") {
  let s = `solid ${name}\n`;
  for (let i = 0; i < tris.length; i += 9) {
    s += "  facet normal 0 0 0\n    outer loop\n";
    for (let k = 0; k < 9; k += 3) s += `      vertex ${tris[i + k]} ${-tris[i + k + 2]} ${tris[i + k + 1]}\n`;
    s += "    endloop\n  endfacet\n";
  }
  return new TextEncoder().encode(s + `endsolid ${name}\n`);
}

test("fried-mesh: a box made in code, its normals, box, volume, area and closedness", () => {
  const m = createMesh(boxTris(0, 0, 0, 2, 3, 4), { name: "brick" });
  assert.equal(m.triangles, 12); assert.equal(m.name, "brick");
  assert.deepEqual(m.min, [0, 0, 0]); assert.deepEqual(m.max, [2, 3, 4]);
  const top = [...Array(12).keys()].filter((t) => near(m.normals[t * 3 + 1], 1));
  assert.equal(top.length, 2, "two triangles face up, outward");
  const info = meshInfo(m);
  assert.ok(near(info.volume, 24) && near(info.area, 2 * (6 + 8 + 12)), `volume ${info.volume}, area ${info.area}`);
  assert.ok(info.closed, "every edge shared by two triangles");
  assert.deepEqual(info.size, [2, 3, 4]); assert.deepEqual(info.centre, [1, 1.5, 2]);
  assert.ok(near(info.radius, Math.hypot(1, 1.5, 2)), "radius: the farthest corner from the middle");
  const open = createMesh(boxTris(0, 0, 0, 1, 1, 1).slice(0, 9 * 11));
  assert.equal(meshInfo(open).closed, false, "a face short: not closed");
  const flat = createMesh([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual([...flat.normals], [0, 0, 0], "no area: a zero normal");
});

test("fried-mesh: STL text and binary read the same, Z up in the file becomes Y up", () => {
  const tris = boxTris(0, 0, 0, 2, 3, 4);
  const fromText = readStl(textStl(tris, "cube"));
  assert.equal(fromText.name, "cube"); assert.equal(fromText.triangles, 12);
  assert.deepEqual(fromText.min, [0, 0, 0]); assert.deepEqual(fromText.max, [2, 3, 4], "the file's Z (3 tall) is Y here");
  const bin = writeStl(fromText, { name: "cube" });
  assert.equal(bin.length, 84 + 12 * 50, "binary: header, count, 50 bytes a triangle");
  const fromBin = readStl(bin);
  assert.equal(fromBin.name, "cube");
  assert.deepEqual([...fromBin.positions], [...fromText.positions], "binary round trip keeps every corner");
  // A binary file whose header starts "solid" (many exporters do this) is still read as binary.
  const solid = new Uint8Array(bin); solid.set(new TextEncoder().encode("solid exported"), 0);
  assert.equal(readStl(solid).triangles, 12);
  // up: "y" leaves the corners as they are.
  assert.deepEqual(readStl(textStl(tris), { up: "y" }).max, [2, 0, 3], "the file's own axes: depth runs to -4 along its y, height 3 along its z");
  assert.ok(near(meshInfo(fromBin).volume, 24));
  // An ArrayBuffer, or a view into a bigger buffer, reads too.
  const big = new Uint8Array(bin.length + 16); big.set(bin, 8);
  assert.equal(readStl(new Uint8Array(big.buffer, 8, bin.length)).triangles, 12);
  assert.equal(readStl(bin.buffer.slice(0)).triangles, 12);
});

test("fried-mesh: what is not an STL is refused with a reason", () => {
  assert.throws(() => readStl(new TextEncoder().encode("hello")), /not an STL/);
  assert.throws(() => readStl(new TextEncoder().encode("solid x\n vertex 1 2 3\n vertex 4 5 6\nendsolid")), /whole, numeric triangles/);
  assert.throws(() => readStl(new TextEncoder().encode("solid x\n vertex 1 2 nope\n vertex 4 5 6\n vertex 7 8 9\nendsolid")), /whole, numeric triangles/);
  assert.equal(readStl(new TextEncoder().encode("solid empty\nendsolid empty")).triangles, 0, "an empty solid is an empty mesh");
});

test("fried-mesh: turning goes in whole steps, never smoothly", () => {
  assert.equal(stepAngle(0), 0);
  assert.equal(stepAngle(0.24), 0, "a quarter second at 4 steps a second: still the first step");
  assert.equal(stepAngle(0.26), 15);
  assert.equal(stepAngle(1.9), 105);
  assert.equal(stepAngle(10, { step: 45, fps: 1 }), 90, "10 steps of 45 wraps past 360");
  const seen = new Set(); for (let t = 0; t < 30; t += 0.01) seen.add(stepAngle(t));
  assert.ok([...seen].every((a) => a % 15 === 0), "every angle a multiple of the step");
});

test("fried-mesh: the orbit camera keeps the whole model in the picture from any side", () => {
  const info = meshInfo(createMesh(boxTris(-10, 0, -5, 10, 30, 5)));
  for (const [cols, rows] of [[60, 36], [160, 37], [40, 60]]) for (let yaw = 0; yaw < 360; yaw += 45) for (const pitch of [-40, 0, 25, 85, 120]) {
    const camera = orbitCamera(info, { yaw, pitch, cols, rows }), cam = createCamera(camera, { cols, rows });
    for (let i = 0; i < 8; i++) {
      const p = cam.project([i & 1 ? 10 : -10, i & 2 ? 30 : 0, i & 4 ? 5 : -5]);
      assert.ok(p && p[0] >= 0 && p[0] <= cols && p[1] >= 0 && p[1] <= rows, `corner ${i} at ${p} in ${cols}x${rows}, yaw ${yaw}, pitch ${pitch}`);
    }
  }
  const front = orbitCamera(info, { yaw: 0, pitch: 0 });
  assert.ok(near(front.pos[0], 0) && near(front.pos[1], 15) && front.pos[2] > 5, "yaw 0 looks from the front (+Z)");
  const side = orbitCamera(info, { yaw: 90, pitch: 0 });
  assert.ok(side.pos[0] > 10 && near(side.pos[2], 0, 1e-9), "yaw 90 from the right (+X)");
  assert.deepEqual(front.look, info.centre);
});

test("fried-mesh: a box drawn in cells: solid inside, outlined at its rim, nearest face wins", () => {
  const mesh = createMesh(boxTris(-1, -1, -1, 1, 1, 1)), g = createGrid(40, 20), r = createMeshRenderer();
  const res = r.render(g, { camera: { pos: [0, 0, 6], look: [0, 0, 0], fov: 40 }, meshes: [{ mesh }] });
  assert.ok(res.hits > 40 && res.triangles === 2, `only the front face's two triangles show (${res.triangles}), ${res.hits} cells`);
  const rows = text(g);
  assert.equal(rows[0].trim(), "", "nothing at the top"); assert.equal(rows[19].trim(), "", "or bottom");
  const mid = rows[10];
  assert.match(mid, /^\s+\|[^|\s]+\|\s+$/, "a row through the middle: a wall, the face, a wall: " + JSON.stringify(mid));
  assert.equal(r.ids[10 * 40 + 20], 1, "ids: the first mesh is 1");
  assert.equal(r.ids[0], 0, "nothing is 0");
  assert.ok(near(r.depth[10 * 40 + 20], 5, 1e-4), "depth: the front face is 5 along the line of sight, " + r.depth[10 * 40 + 20]);
  assert.equal(r.depth[0], Infinity);
  // A second, nearer box in front hides the first where they overlap, whatever order they come in.
  const small = createMesh(boxTris(-0.3, -0.3, 1.5, 0.3, 0.3, 2.1));
  for (const meshes of [[{ mesh, id: 7 }, { mesh: small, id: 9 }], [{ mesh: small, id: 9 }, { mesh, id: 7 }]]) {
    r.render(g, { camera: { pos: [0, 0, 6], look: [0, 0, 0], fov: 40 }, meshes });
    assert.equal(r.ids[10 * 40 + 20], 9, "the near box shows in the middle");
    assert.equal(r.ids[10 * 40 + 13], 7, "the far box round it");
  }
});

test("fried-mesh: lit faces, two-sided faces, culling, creases and the look", () => {
  const cube = boxTris(-1, -1, -1, 1, 1, 1), cam = { pos: [3, 2.5, 4], look: [0, 0, 0], fov: 40 };
  const g = createGrid(48, 24), r = createMeshRenderer();
  const scene = (mesh, extra = {}) => ({ camera: cam, meshes: [{ mesh, color: 0xc0c0c0 }], sun: { dir: [0, -1, 0], col: [1, 1, 1], power: 1.2 }, ...extra });
  r.render(g, scene(createMesh(cube)), { pick: (c) => ({ ch: 0x30 + Math.min(9, Math.round(c.tone * 9)), fg: 0xffffff }) });
  const digits = text(g).join("").replace(/[^0-9]/g, "");
  const top = Math.max(...digits.split("").map(Number)), side = Math.min(...digits.split("").map(Number));
  assert.ok(top >= side + 4, `the face the light falls on is brighter: ${top} vs ${side}`);
  // Wound inside out, it still draws and lights the same (both sides of a face are lit).
  const inside = []; for (let i = 0; i < cube.length; i += 9) inside.push(...cube.slice(i, i + 3), ...cube.slice(i + 6, i + 9), ...cube.slice(i + 3, i + 6));
  const a = createGrid(48, 24); r.render(a, scene(createMesh(cube))); const b = createGrid(48, 24); r.render(b, scene(createMesh(inside)));
  assert.deepEqual(text(b), text(a), "an inside-out model draws the same");
  // Culled, an inside-out model shows only its far faces.
  const c = createGrid(48, 24); const shown = r.render(c, scene(createMesh(inside)), { cull: true });
  assert.ok(shown.triangles > 0 && text(c).join("") !== text(a).join(""), "cull keeps only the faces turned toward the eye");
  // The cube's three visible faces meet in folds: lines inside it, not only at its rim. creases: 0 turns them off.
  const lines = (g2) => text(g2).join("").replace(/[^|/\\_‾-]/g, "").length;
  const off = createGrid(48, 24); r.render(off, scene(createMesh(cube), { creases: 0 }));
  assert.ok(lines(a) > lines(off) + 4, `folds drawn: ${lines(a)} line glyphs with creases, ${lines(off)} without`);
  const none = createGrid(48, 24); r.render(none, scene(createMesh(cube), { outline: false }));
  assert.ok(lines(none) < lines(off), "outline: false draws no lines at all");
  // A look: its ground under every cell, and the glyphs from its ramps.
  const look = createLook("colour"), lk = createGrid(48, 24);
  r.render(lk, scene(createMesh(cube)), { look });
  assert.ok([...lk.bg].every((v) => v === look.ground), "the look's paper under every cell");
  assert.ok(text(lk).join("").replace(/\s/g, "").length > 50, "and something drawn on it");
});

test("fried-mesh: a mesh behind the camera, or with no area, is skipped, not drawn wrong", () => {
  const g = createGrid(20, 10), r = createMeshRenderer();
  const res = r.render(g, { camera: { pos: [0, 0, 0], look: [0, 0, -1], fov: 40 }, meshes: [{ mesh: createMesh(boxTris(-1, -1, 2, 1, 1, 4)) }, { mesh: createMesh([0, 0, -2, 1, 1, -2, 2, 2, -2]) }] });
  assert.equal(res.hits, 0); assert.equal(text(g).join("").trim(), "");
});

test("fried-mesh: 200,000 triangles read, measured and drawn in reasonable time", () => {
  const R = 14, rr = 6, U = 500, V = 200, out = new Float32Array(U * V * 18);
  const at = (u, v) => { const a = (u / U) * Math.PI * 2, b = (v / V) * Math.PI * 2; return [(R + rr * Math.cos(b)) * Math.cos(a), rr * Math.sin(b), -(R + rr * Math.cos(b)) * Math.sin(a)]; };
  let o = 0;
  for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) { const A = at(u, v), B = at(u + 1, v), C = at(u + 1, v + 1), D = at(u, v + 1); for (const p of [A, B, C, A, C, D]) { out[o++] = p[0]; out[o++] = p[1]; out[o++] = p[2]; } }
  const t0 = performance.now();
  const mesh = readStl(writeStl(createMesh(out)), {}), info = meshInfo(mesh);
  assert.equal(mesh.triangles, 200000);
  assert.ok(info.closed, "a torus worked out in floats still closes at its seam");
  assert.ok(Math.abs(info.volume - 2 * Math.PI * Math.PI * R * rr * rr) / info.volume < 0.01, "volume within 1%");
  const g = createGrid(120, 50), r = createMeshRenderer();
  r.render(g, { camera: orbitCamera(info, { yaw: 30, pitch: 30, cols: 120, rows: 50 }), meshes: [{ mesh }] });
  const took = performance.now() - t0;
  assert.ok(took < 5000, `read, measured and drawn in ${took.toFixed(0)} ms`);
});

// A cube's twelve triangles, `s` a side, standing at `at`.
function crate(s = 10, at = [0, 0, 0]) {
  const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map((p) => p.map((c, i) => c * s + at[i]));
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]].flatMap((f) => f.flatMap((i) => v[i]));
}
const asText = (name, tris) => { let s = `solid ${name}\n`; for (let i = 0; i < tris.length; i += 9) { s += "facet normal 0 0 0\nouter loop\n"; for (let k = 0; k < 9; k += 3) s += `vertex ${tris[i + k]} ${tris[i + k + 1]} ${tris[i + k + 2]}\n`; s += "endloop\nendfacet\n"; } return s + `endsolid ${name}\n`; };

test("fried-mesh: closed is told right where a seam is a hair apart, and past a sliver with no width", () => {
  const f = new Float32Array(1), u = new Int32Array(f.buffer);
  // Every corner written down with its last bit up or down, as one worked out twice comes out.
  const shaken = Float32Array.from(torusCorners(48, 24), (v, i) => { f[0] = v; if (v !== 0) u[0] += ((Math.imul(i, 2654435761) >>> 0) % 3) - 1; return f[0]; });
  assert.equal(meshInfo(createMesh(shaken)).closed, true);
  assert.equal(meshInfo(createMesh(shaken.slice(9))).closed, false, "with a triangle gone it is open");
  const c = crate(), sliver = [...c, ...c.slice(0, 3), ...c.slice(0, 3), ...c.slice(3, 6)];
  assert.equal(meshInfo(createMesh(sliver)).closed, true);
  assert.equal(meshInfo(createMesh([...c, ...c.slice(0, 9)])).closed, false, "a triangle twice over is not");
});
function torusCorners(U, V) {
  const out = [], at = (u, v) => { const a = ((u % U) / U) * Math.PI * 2, b = ((v % V) / V) * Math.PI * 2; out.push((14 + 6 * Math.cos(b)) * Math.cos(a), 6 * Math.sin(b), -(14 + 6 * Math.cos(b)) * Math.sin(a)); };
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { at(i, j); at(i + 1, j); at(i + 1, j + 1); at(i, j); at(i + 1, j + 1); at(i, j + 1); }
  return out;
}

test("fried-mesh: what is not an STL says so, and what is cut short is not passed off as whole", () => {
  assert.throws(() => readStl(new TextEncoder().encode("<!doctype html><title>404</title><p>That file is not here.</p>".repeat(20))), /not an STL file/, "a page saying not found");
  assert.throws(() => readStl(undefined), /arrayBuffer\(\)/);
  assert.equal(readStl(asText("typed in", crate())).triangles, 12, "text as a string is read too");
  assert.equal(readStl(asText("vertex one two three", crate())).triangles, 12, "whatever the model is called");
  const real = console.warn, said = []; console.warn = (m) => said.push(m);
  try { assert.equal(readStl(asText("half", crate()).split("facet normal").slice(0, 8).join("facet normal")).triangles, 7); } finally { console.warn = real; }
  assert.match(said[0], /cut short/);
});

test("fried-mesh: a binary STL never starts \"solid\", which many programs take for the text kind", () => {
  const head = (name) => String.fromCharCode(...writeStl(createMesh(crate()), { name }).subarray(0, 20)).replace(/\0+$/, "");
  assert.equal(head("solid gold"), "a solid gold");
  assert.equal(head("Café №1"), "Cafe No1", "plain letters");
});

test("fried-mesh: a triangle that runs past the eye is drawn as far as it can be seen, with no lines ruled across it", () => {
  const floor = createMesh([-100, 0, 100, 100, 0, 100, 100, 0, -100, -100, 0, 100, 100, 0, -100, -100, 0, -100]), g = createGrid(44, 16), r = createMeshRenderer();
  const camera = { pos: [0, 2, 0], look: [0, 1, -10], fov: 60 };
  r.render(g, { camera, meshes: [{ mesh: floor }] });
  const cam = createCamera(camera, { cols: 44, rows: 16 });
  let seen = 0, lines = 0;
  for (let y = 0; y < 16; y++) for (let x = 1; x < 43; x++) {
    const p = cam.unproject(x + 0.5, y + 0.5, { n: [0, 1, 0], offset: 0 }), i = y * 44 + x, on = !!p && Math.abs(p[0]) < 100 && Math.abs(p[2]) < 100;
    assert.equal(r.ids[i], on ? 1 : 0, `cell ${x}, ${y}`);
    if (!on) continue;
    seen++;
    assert.ok(Math.abs(r.depth[i] / ((p[0] - 0) * cam.fw[0] + (p[1] - 2) * cam.fw[1] + p[2] * cam.fw[2]) - 1) < 1e-3, "as deep as the floor is there");
    if ("‾_|/\\-".includes(String.fromCodePoint(g.ch[i])) && y < 15 && r.ids[i - 44]) lines++;
  }
  assert.ok(seen > 250); assert.equal(lines, 0);
});

test("fried-mesh: a light with only a place, a colour as 0xRRGGBB, and names for ids", () => {
  const mesh = createMesh(crate()), camera = orbitCamera(meshInfo(mesh), { yaw: 30, cols: 44, rows: 16 });
  const draw = (light) => { const g = createGrid(44, 16); createMeshRenderer().render(g, { camera, meshes: [{ mesh }], lights: [light] }); return [...g.ch, ...g.fg]; };
  assert.deepEqual(draw({ p: [20, 20, 20] }), draw({ p: [20, 20, 20], col: [1, 1, 1], power: 1, r: 1 }));
  assert.deepEqual(draw({ p: [20, 20, 20], col: 0xff0000, r: 20 }), draw({ p: [20, 20, 20], col: [1, 0, 0], r: 20, power: 1 }));
  const r = createMeshRenderer();
  r.render(createGrid(44, 16), { camera, meshes: [{ mesh, id: "crate" }, { mesh: createMesh(crate(4, [3, 10, 3])), id: "lid" }] });
  assert.equal(new Set([...r.ids].filter(Boolean)).size, 2);
});

// What fried 0.46.0 drew: twelve pictures, each summed up in one number, so that making it faster can't quietly make it other.
const DRAWN = [2336445025,1136365916,3545023061,4081790767,3889529679,3002246147,1716101832,511319150,1991381936,4046431875,2972270941,4041233491];
function pictures(mesh) {
  let s = 11; const r = (a, b) => a + (s = (s * 16807) % 2147483647) / 2147483647 * (b - a), out = [];
  for (let k = 0; k < 12; k++) {
    const meshes = Array.from({ length: 9 }, (_, i) => { const x = r(-6, 6), y = r(-6, 6), z = r(-6, 6); return { mesh: mesh.createMesh(i % 4 === 3 ? Array.from({ length: 90 }, () => r(-7, 7)) : boxTris(x, y, z, x + r(0.1, 8), y + r(0.1, 8), z + r(0.1, 8))), color: i ? Math.floor(r(0, 0xffffff)) : undefined, ramp: i % 2 ? RAMPS.wall : undefined, id: [undefined, "lid", 3][i % 3], emit: i === 5 ? { ch: "o" } : undefined }; });
    const g = createGrid(70, 32), m = mesh.createMeshRenderer(), eye = [r(-12, 12), r(-12, 12), r(-12, 12)];
    const res = m.render(g, { camera: { pos: eye, look: [r(-2, 2), r(-2, 2), r(-2, 2)], fov: r(20, 90) }, meshes, outline: k !== 4, creases: [undefined, 0, 20][k % 3], sun: k % 2 ? { dir: [0.4, -0.8, 0.45], col: 0xffeecc } : undefined, lights: k % 4 === 1 ? [{ p: eye, col: [1, 0.7, 0.4], power: 2, r: 5 }] : undefined }, { look: k % 3 ? createLook(["scratch", "colour"][k % 2]) : null, aspect: 2, cull: k % 5 === 2, fade: k === 7 ? 0.6 : 1, top: k === 8 ? 3 : 0 });
    let h = res.hits * 31 + res.triangles;
    for (let i = 0; i < g.n; i++) h = Math.imul(h ^ g.ch[i], 16777619) ^ g.fg[i] ^ g.bg[i];
    for (const id of m.ids) h = Math.imul(h ^ id, 16777619);
    out.push(h >>> 0);
  }
  return out;
}
test("fried-mesh: twelve pictures come out as 0.46.0 drew them, character for character", () => {
  assert.deepEqual(pictures({ createMesh, createMeshRenderer }), DRAWN);
});

test("fried-mesh: a layer draws what is nearer than another picture, ends where that begins, and leaves the rest empty", () => {
  const flat = (x0, x1, z) => createMesh([x0, -9, z, x1, -9, z, x1, 9, z, x0, -9, z, x1, 9, z, x0, 9, z]), camera = { pos: [0, 0, 0], look: [0, 0, -1], fov: 60 };
  const grid = createGrid(40, 20).clear(" ", 0, 0x101010), top = createGrid(40, 20), back = createMeshRenderer(), front = createMeshRenderer();
  back.render(grid, { camera, meshes: [{ mesh: flat(-9, 0, -4), id: 1 }] }, { ground: 0 });                              // a wall on the left, 4 off
  front.render(top, { camera, meshes: [{ mesh: flat(-1.5, 1.5, -6), id: 2 }] }, { ground: 0x202020, before: back.depth });   // a strip 6 off: its left half is behind the wall
  const y = 10, at = (x) => y * 40 + x; let left = 0, right = 0;
  for (let x = 0; x < 40; x++) if (top.bg[at(x)] !== TRANSPARENT) { if (x < 20) left++; else right++; }
  assert.equal(left, 0); assert.ok(right > 3); assert.equal(top.bg[at(20)], 0x202020); assert.equal(top.ch[at(5)], 32);
  assert.ok(Math.abs(front.depth[at(5)] - 4) < 1e-5 && Math.abs(front.depth[at(20)] - 6) < 1e-5 && front.depth[at(39)] === Infinity, "how far off the two together are");
  // The same as drawn in one picture and taken out of it.
  const all = createGrid(40, 20), one = createMeshRenderer(); one.render(all, { camera, meshes: [{ mesh: flat(-9, 0, -4), id: 1 }, { mesh: flat(-1.5, 1.5, -6), id: 2 }] }, { ground: 0x202020 });
  for (let i = 0; i < 800; i++) if (one.ids[i] === 2) { assert.equal(top.ch[i], all.ch[i]); assert.equal(top.fg[i], all.fg[i]); } else assert.equal(top.bg[i], TRANSPARENT);
});

test("fried-mesh: a layer on a piece of the picture shows that piece of it", () => {
  const strip = createMesh([-1, -9, -6, 1, -9, -6, 1, 9, -6, -1, -9, -6, 1, 9, -6, -1, 9, -6]), camera = { pos: [0, 0, 0], look: [0, 0, -1], fov: 60 }, depth = new Float32Array(800).fill(Infinity); for (let i = 0; i < 400; i++) depth[i] = 2;
  const whole = createGrid(40, 20), piece = createGrid(16, 12), a = createMeshRenderer(), b = createMeshRenderer(), scene = { camera, meshes: [{ mesh: strip }] };
  a.render(whole, scene, { before: depth }); b.render(piece, scene, { before: depth, part: { x: 12, y: 5, cols: 40, rows: 20 } });
  for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) assert.equal(piece.bg[y * 16 + x] === TRANSPARENT, whole.bg[(y + 5) * 40 + x + 12] === TRANSPARENT, x + "," + y);
  assert.equal(piece.bg[0 * 16 + 8], TRANSPARENT, "behind what lay there"); assert.notEqual(piece.bg[8 * 16 + 8], TRANSPARENT);
});

test("fried-mesh: hideBehind empties the characters that something stands before", () => {
  const g = createGrid(4, 1).clear(" ", 0, TRANSPARENT); g.put(0, 0, "abcd", 0xffffff, 0x102030);
  assert.equal(hideBehind(g, [5, 5, 5, 5], [4, 6, Infinity, 4.5], 0.6), 1);
  assert.deepEqual([...g.ch], [32, 98, 99, 100]); assert.equal(g.bg[0], TRANSPARENT);
  assert.equal(hideBehind(g, [5, 5, 5, 5], [4, 6, Infinity, 4.5]), 1, "an empty one isn't counted again");
});

// A face is worked out at once where nothing stands against it, and character by character where a game brings a `pick` of its own.
// Both have to make the same picture, to the last character.
test("fried-mesh: a face at once is the same picture as a character at a time", () => {
  const ball = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) { const p = (a, b) => { const u = a / 9 * Math.PI, v = b / 14 * Math.PI * 2; return [Math.sin(u) * Math.cos(v), Math.cos(u) + 1, Math.sin(u) * Math.sin(v)]; }; ball.push(...p(i, j), ...p(i, j + 1), ...p(i + 1, j), ...p(i + 1, j), ...p(i, j + 1), ...p(i + 1, j + 1)); }
  const meshes = [{ mesh: createMesh(boxTris(-6, -1, -6, 6, 0, 6)), color: 0x40a060 }, { mesh: createMesh(ball), color: 0xd08040, ramp: " .oO@", id: "ball" }, { mesh: createMesh(boxTris(2, 0, -2, 3, 2, 0)), color: 0xffffff, emit: { ch: "+" } }, { mesh: createMesh(boxTris(-4, 0, 1, -3, 1, 2)), emit: true }, { mesh: createMesh(boxTris(-3, 0, -3, -2, 3, -2)), color: 0x3050c0, ramp: RAMPS.stone }];
  const camera = { pos: [4, 6, 9], look: [0, 0.5, 0], fov: 45 }, lamps = [{ p: [3, 3, 3], col: [1, 0.7, 0.4], power: 2, r: 5 }, { p: [-3, 1.5, 0], col: 0x80a0ff, r: 4, shadows: true }], sun = { dir: [-0.5, -0.8, -0.3], col: [1, 1, 0.9], power: 1.1 };
  let pictures = 0;
  for (const id of [null, "scratch", "phosphor", "woodcut", "colour"]) for (const lights of [[], lamps]) for (const steps of [undefined, 6, 2.5]) for (const more of [{}, { shadows: createShadows() }, { backing: createBacking({ on: true }), fade: 0.5 }, { backing: createBacking({ on: true }), grain: (x, y) => ((x * 7 + y * 3) % 10) / 10 }]) {
    const look = id ? createLook(id) : null, scene = { camera, meshes, lights, sun }, a = createGrid(70, 34), b = createGrid(70, 34), r1 = createMeshRenderer(), r2 = createMeshRenderer();
    const one = r1.render(a, scene, { look, steps, aspect: 2, ...more }), two = r2.render(b, scene, { look, steps, aspect: 2, ...more, pick: look ? (c) => look.cell(c) : (c) => pickLit(c) });
    assert.deepEqual(one, two); assert.deepEqual(a.ch, b.ch, `${id} ${lights.length} ${steps} ${Object.keys(more)}`); assert.deepEqual(a.fg, b.fg); assert.deepEqual(a.bg, b.bg); assert.deepEqual(r1.depth, r2.depth); assert.deepEqual(r1.ids, r2.ids); pictures++;
  }
  assert.equal(pictures, 120);
});

test("fried-mesh: a look with a `cell` of its own, and a grid with a `set` of its own, are asked as before", () => {
  const scene = { camera: { pos: [0, 2, 6], look: [0, 0, 0], fov: 40 }, meshes: [{ mesh: createMesh(boxTris(-1, -1, -1, 1, 1, 1)), color: 0x8090a0 }] }, look = createLook("scratch"); let asked = 0, set = 0;
  const g = createGrid(30, 15); createMeshRenderer().render(g, scene, { look: { ...look, cell: (c) => { asked++; return look.cell(c); } } }); assert.ok(asked > 20);
  const plain = g.set; g.set = (...a) => { set++; return plain(...a); }; createMeshRenderer().render(g, scene, { look }); assert.equal(set, 450);
  const own = { cols: 30, rows: 15, got: 0, set() { this.got++; } }; createMeshRenderer().render(own, scene, { look }); assert.equal(own.got, 450);
  // Into some rows of a larger grid, and only some characters of them.
  const wide = createGrid(30, 20).clear("x", 1, 2), only = Uint8Array.from({ length: 450 }, (_, i) => i % 2); createMeshRenderer().render(wide, scene, { look, top: 3, rows: 15, only });
  assert.equal(wide.ch[0], 120); assert.equal(wide.ch[3 * 30], 120); assert.notEqual(wide.bg[3 * 30 + 1], 2); assert.equal(wide.ch[18 * 30 + 1], 120);
});

test("groundGrain: even dice, patches that double with distance one by one, and steady at the lines where they do", () => {
  const plane = (line, away) => { const all = []; for (let x = 0; x < 120; x++) for (let z = 0; z < 120; z++) all.push(groundGrain(x * line * 0.01 - 30.3, 0, z * line * 0.01 - 20.7, away)); return all; };
  for (const line of [13, 52, 104, 208, 416, 832]) { const a = plane(line, line - 0.01), b = plane(line, line + 0.01), n = a.filter((v, i) => v !== b[i]).length; assert.ok(n < a.length * 0.03, `${n} of ${a.length} at ${line}`); assert.ok(Math.abs(a.reduce((s, v) => s + v, 0) / a.length - 0.5) < 0.1); }
  // Well between two lines all patches are of one size, as they always were: 2.3, 1.15 and 0.575 to a metre.
  const size = (away) => { let n = 0, was = -1; for (let x = 0; x < 400; x += 0.01) { const g = groundGrain(x, 0, 5, away); if (g !== was) { n++; was = g; } } return n / 400; };
  for (const [away, k] of [[5, 2.3], [30, 1.15], [70, 0.575], [150, 0.2875]]) assert.ok(Math.abs(size(away) - k) < 0.02, `${size(away)} at ${away}`);
  // A floor at a whole number of steps, and a wall at 0: rounded up or down it is the same patch.
  for (const e of [-1e-3, 1e-3]) { assert.equal(groundGrain(3.3, 1.25 + e, 4.4, 30, 1.6), groundGrain(3.3, 1.25, 4.4, 30, 1.6)); assert.equal(groundGrain(e, 2, 4.4, 30), groundGrain(0, 2, 4.4, 30)); }
});
