// addons/fried-fine.js, and what fried-mesh (part, only) and fried-grid (small) do for it.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createGrid, createGridRenderer, SMALL } from "../addons/fried-grid.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createCamera } from "../addons/fried-march.js";
import { createLook, RAMPS } from "../addons/fried-look.js";
import { createFar } from "../addons/fried-far.js";
import { createFine } from "../addons/fried-fine.js";
import { box, buildRoad, spot } from "../examples/far-road/road.js";
import { createScene } from "../examples/far-road/scene.js";

const look = createLook("scratch"), at = (t, x, y, z) => t.map((v, i) => v + [x, y, z][i % 3]);
const things = [[9, 3, 9, 14, 0, -3], [2, 6, 2, 20, -2, 4], [30, 1, 30, 18, -3, 0], [1, 1, 1, 9, 1, 1]].map(([a, b, c, x, y, z], i) => ({ mesh: createMesh(at(box(a, b, c), x, y, z)), color: [0xd8a060, 0x60a0d8, 0x508040, 0xffffff][i], ramp: Object.values(RAMPS)[i], id: i + 1 }));
const camera = { pos: [0, 4, 0], look: [10, 2, 0.5], fov: 60 }, scene = { camera, meshes: things, lights: [{ p: [12, 5, 2], col: [1, 0.7, 0.4], power: 2, r: 6 }] };

test("fried-mesh: a part of a picture is that part of it, character for character, lamps and depth too", () => {
  const whole = createGrid(120, 60).clear(" ", 0, 0), a = createMeshRenderer(), b = createMeshRenderer(), grain = () => 0.4;
  a.render(whole, scene, { look, aspect: 2, grain });
  for (const [x, y, w, h] of [[30, 20, 50, 25], [0, 0, 40, 60], [80, 30, 40, 30]]) {
    const g = createGrid(w, h).clear(" ", 0, 0); b.render(g, scene, { look, aspect: 2, grain, part: { x, y, cols: 120, rows: 60 } });
    // (Lines at the part's own edge lack a neighbour to be told by; none is ruled there, but where the picture ends too.)
    for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) { const i = cy * w + cx, j = (cy + y) * 120 + cx + x, edge = (cx === 0 && x > 0) || (cy === 0 && y > 0) || (cx === w - 1 && x + w < 120) || (cy === h - 1 && y + h < 60); assert.ok(Math.abs(b.depth[i] - a.depth[j]) < 1e-4 || b.depth[i] === a.depth[j]); assert.equal(b.ids[i], a.ids[j]); if (!edge) { assert.equal(g.ch[i], whole.ch[j], `${cx}, ${cy}`); assert.equal(g.fg[i], whole.fg[j]); } }
  }
});

test("fried-mesh: with `only`, the others are left as they were, and still stand in the way", () => {
  const all = createGrid(60, 30).clear(" ", 0, 0), some = createGrid(60, 30).clear("z", 7, 0), only = Uint8Array.from({ length: 1800 }, (_, i) => (i % 60 > 20 && i % 60 < 40 ? 1 : 0)), a = createMeshRenderer(), b = createMeshRenderer();
  let picks = 0; const pick = (c) => { picks++; return { ch: "x", fg: c.albedo }; };
  a.render(all, scene, { pick }); const every = picks; picks = 0; b.render(some, scene, { pick, only });
  assert.ok(picks < every / 2, "nothing is picked for the others"); 
  only.forEach((v, i) => { if (v) assert.equal(b.depth[i], a.depth[i]); assert.equal(some.ch[i], v ? all.ch[i] : 122); assert.equal(some.fg[i], v ? all.fg[i] : 7); });
});

test("fried-mesh: whichever characters are asked for, they are those of the whole picture, lines and depth too", () => {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, a = createMeshRenderer(), b = createMeshRenderer(), grain = () => 0.4; let asked = 0;
  for (let k = 0; k < 60; k++) {
    const [w, h] = [20 + Math.floor(rnd() * 60), 10 + Math.floor(rnd() * 40)], all = createGrid(w, h).clear(" ", 0, 0), some = createGrid(w, h).clear(" ", 0, 0), many = [0.01, 0.1, 0.6][k % 3], only = Uint8Array.from({ length: w * h }, () => (rnd() < many ? 1 : 0));
    const meshes = Array.from({ length: 12 }, (_, i) => ({ mesh: createMesh(at(box(...[8, 5, 8].map((v) => rnd() * v + 0.1)), rnd() * 30 - 5, rnd() * 8 - 4, rnd() * 20 - 10)), color: 0x334455 * (i % 4 + 1) })), sc = { camera: { pos: [rnd() * 4 - 6, rnd() * 6 - 1, rnd() * 8 - 4], look: [10, rnd() * 4 - 2, 0], fov: 70 }, meshes };
    a.render(all, sc, { look, aspect: 2, grain }); b.render(some, sc, { look, aspect: 2, grain, only });
    only.forEach((v, i) => { if (v) { asked++; assert.ok(some.ch[i] === all.ch[i] && some.fg[i] === all.fg[i] && a.depth[i] === b.depth[i] && a.ids[i] === b.ids[i], `picture ${k}, character ${i}`); } });
  }
  assert.ok(asked > 10000);
});

// A canvas with pixels and no font: a glyph's first pixel takes all of the ink, the second half of it; a block takes all.
function canvas(log = []) {
  let inked = null;
  const c = { width: 0, height: 0, style: {}, log }, ctx = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img, x, y, ...box) => { c.img = img; log.push(box); },
    clearRect: () => { inked = null; }, fillText: (s) => { inked = s; }, fillRect: () => { inked = "block"; }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    getImageData: (x, y, w, h) => { const data = new Uint8ClampedArray(w * h * 4); if (inked === "block") data.fill(255); else if (inked !== null) { data[3] = 255; data[7] = 128; } return { data }; },
  };
  c.getContext = () => ctx;
  return c;
}
const renderer = (cols, rows, w, h) => { const c = canvas(), r = createGridRenderer({ canvas: c, makeCanvas: () => canvas(), pixels: true, fonts: null }); r.resize(cols, rows, cols * w, rows * h, 1); return { c, r }; };
const pixels = (c) => [...new Uint32Array(c.img.data.buffer)];

test("fried-grid: small characters in a cell are the pixels of a grid that is as fine all over", () => {
  let s = 3; const rnd = (n) => (s = (s * 16807) % 2147483647) % n;
  const fill = (g) => { for (let i = 0; i < g.n; i++) { g.ch[i] = [32, 120, 0x2588, 64][rnd(4)]; g.fg[i] = rnd(0xffffff); g.bg[i] = rnd(3) ? 0x101820 : rnd(0xffffff); } return g; };
  for (const [per, w, h] of [[3, 12, 24], [2, 8, 16], [4, 16, 32]]) {
    const big = createGrid(10, 6).clear(SMALL, 1, 2), fine = fill(createGrid(10 * per, 6 * per)), one = renderer(10, 6, w, h), two = renderer(10 * per, 6 * per, w / per, h / per), small = { per, grid: fine, x: 0, y: 0 };
    assert.equal(one.r.draw(big, { small }), 60); two.r.draw(fine); assert.deepEqual(pixels(one.c), pixels(two.c));
    assert.equal(one.r.draw(big, { small }), 0, "nothing changed, nothing drawn");
    fine.fg[7 * 10 * per + 5] ^= 0x111111; assert.equal(one.r.draw(big, { small }), 1); two.r.draw(fine); assert.deepEqual(pixels(one.c), pixels(two.c), "one of them changed: its cell");
  }
});

test("fried-grid: cells of any size are split without a gap; words go over small characters; other cells are drawn as ever", () => {
  const { c, r } = renderer(6, 3, 13, 25), g = createGrid(6, 3).clear(" ", 0, 5), fine = createGrid(6, 3).clear("█", 0xffffff, 0), small = { per: 3, grid: fine, x: 2, y: 1 };       // (cells 2 and 3 of rows 1 and on)
  for (const x of [1, 2, 3]) g.set(x, 1, SMALL, 0, 5);
  r.draw(g, { small }); const px = pixels(c), W = 6 * 13, on = (x, y) => px[y * W + x] === 0xffffffff;
  for (let y = 0; y < 75; y++) for (let x = 0; x < W; x++) assert.equal(on(x, y), x >= 26 && x < 52 && y >= 25 && y < 50, `${x}, ${y}: a cell no small grid reaches stays empty`);
  g.set(2, 1, "x", 0xff0000, 5); assert.equal(r.draw(g, { small }), 1); g.set(2, 1, SMALL, 0, 5); assert.equal(r.draw(g, { small }), 1, "and back");
  assert.deepEqual(pixels(c), px);
  // A renderer that draws by canvas calls says so, and leaves those cells empty.
  const warn = console.warn, said = []; console.warn = (m) => said.push(m);
  try { const p = canvas(); const q = createGridRenderer({ canvas: p, makeCanvas: () => Object.assign(canvas(), {}), fonts: null }); q.resize(6, 3, 60, 60, 1); q.draw(createGrid(6, 3).clear(SMALL, 0, 5), { small }); } finally { console.warn = warn; }
  assert.ok(said.some((m) => /pixels: true/.test(m)));
});

test("fried-fine: what is far off is split, with the sky right over it where something reaches up there, and nothing else", () => {
  const depth = new Float32Array(8 * 5).fill(Infinity), g = createGrid(8, 6).clear("a", 1, 0), fine = createFine({ per: 3, from: 100 });
  depth.fill(20, 32); depth.fill(400, 24, 28); depth[18] = 150;                                // (rows from the top: sky, sky, one tall thing, a far row, the near ground)
  const n = fine.draw(g, depth, ({ grid, part, only, from }) => {
    assert.equal(from, 100); assert.deepEqual([part.cols, part.rows, part.wide, grid.cols, part.high], [24, 15, 24, 24, grid.rows]); assert.equal(only.length, grid.n);
    assert.equal(only.reduce((a, b) => a + (b ? 1 : 0), 0), 9 * (4 + 1 + 1 + 3), "the far row, the tall thing, and the sky over each");
    const o = (3 * 3 - 1 - part.y) * grid.cols; grid.ch[o + 1] = 65;                              // (something reaches one small character up into the sky over cell 0 of row 3)
  }, { top: 1 });
  const cells = [...g.ch].map((c, i) => (c === SMALL ? `${i % 8},${Math.floor(i / 8) - 1}` : "")).filter(Boolean);
  assert.deepEqual(cells, ["2,2", "0,2", "0,3", "1,3", "2,3", "3,3"].sort((a, b) => a[2] - b[2] || a[0] - b[0])); assert.equal(n, 6);
  assert.equal(fine.y + Math.floor(fine.grid.rows / 3) <= 6, true);
  const part = createFine({ per: 2, from: 100 }), h = createGrid(8, 5).clear("a", 1, 0); part.draw(h, depth, () => {}, { columns: [1, 3] }); assert.deepEqual([...h.ch].map((c, i) => (c === SMALL ? i : -1)).filter((i) => i >= 0), [18, 25, 26]); assert.equal(part.x, 1);
});

test("fried-fine: turned off, on a screen with too few pixels, or with nothing far off, nothing is drawn twice", () => {
  const g = createGrid(8, 5).clear("a", 1, 0), far = new Float32Array(40).fill(500), never = () => assert.fail("painted"), fine = createFine({ per: 3, from: 100, least: 4 });
  assert.equal(fine.fit(13), 3); assert.equal(fine.fit(8.6), 2); assert.equal(fine.fit(6), 1); assert.equal(fine.draw(g, far, never), 0); fine.fit(13);
  assert.equal(fine.draw(g, new Float32Array(40).fill(50), never), 0); assert.equal(fine.draw(g, new Float32Array(40).fill(Infinity), never), 0); assert.equal(fine.set({ on: false }).draw(g, far, never), 0); assert.ok(g.ch.every((c) => c === 97));
  const { r, c } = renderer(8, 5, 6, 12), d = renderer(8, 5, 6, 12); r.draw(g, { small: fine }); d.r.draw(g); assert.deepEqual(pixels(c), pixels(d.c), "and drawn as without it");
});

test("fried-far: the pieces behind others, left out of the small picture, would not have shown", () => {
  const tiles = buildRoad(900), far = createFar(tiles), all = createFar(tiles); far.ready(); all.ready();
  const R = [1, 2, 3].map(() => createMeshRenderer()); let small = 0, differ = 0, fewer = 0;
  for (let k = 0; k < 12; k++) {
    const cam = { pos: spot(40 + k * 21, -1.8, 4.5), look: spot(50 + k * 21, -1.8, 2.6), fov: 70 }, g = createGrid(86, 80).clear(" ", 0, 0), fine = createFine({ per: 3, from: 100 });
    R[0].render(g, { camera: cam, meshes: far.view(createCamera(cam, { cols: 86, rows: 80, aspect: 2 })) }, { aspect: 2 });
    fine.draw(g, R[0].depth, ({ grid, part, only, from }) => {
      const eye = createCamera(cam, { cols: part.cols, rows: part.rows, aspect: 2 }), h = createGrid(grid.cols, grid.rows).clear(" ", 0, 0);
      R[1].render(grid, { camera: cam, meshes: far.view(eye, { part, from }) }, { aspect: 2, part, only }); R[2].render(h, { camera: cam, meshes: all.view(eye, { part: { ...part, shows: null }, from }) }, { aspect: 2, part, only });
      if (far.stats.triangles < all.stats.triangles) fewer++;
      only.forEach((v, i) => { if (v) { small++; if (grid.ch[i] !== h.ch[i]) differ++; } });
    });
  }
  assert.ok(small > 3000 && fewer > 6); assert.ok(differ < small / 1000, `${differ} of ${small}`);
});

test("far road: the road past 100 m gets several times the characters, and standing still none of them changes", () => {
  const s = createScene({ length: 900 }); s.far.ready(); s.fine.fit(13); const g = createGrid(86, 80); let big = 0, now = 0;
  for (let k = 0; k < 20; k++) { s.s = 60 + k * 30; s.draw(g); const r = s.road(100); big += r.big; now += r.now; }
  assert.ok(now > big * 5, `${big} and ${now}`);
  s.others.forEach((o) => { o.speed = 0; }); s.draw(g); const was = g.ch.slice(), tiny = s.fine.grid.ch.slice(); s.draw(g); assert.deepEqual([...g.ch], [...was]); assert.deepEqual([...s.fine.grid.ch], [...tiny]);
  s.fine.set({ on: false }); s.draw(g); assert.ok(!g.ch.includes(SMALL)); assert.deepEqual(s.road(100).now, s.road(100).big);
});

test("fried-far: `tiny` leaves small faces out of the small picture alone, and few of its characters are other ones", () => {
  const plain = createScene({ length: 900, far: { budget: 1e9 } }), as = createScene({ length: 900, far: { budget: 1e9, tiny: 0.3 } }), a = createGrid(86, 80), b = createGrid(86, 80); let small = 0, differ = 0, faces = [0, 0];
  for (const s of [plain, as]) { s.far.ready(); s.fine.fit(13); }
  for (let k = 0; k < 12; k++) {
    plain.s = as.s = 60 + k * 41; plain.draw(a); faces[0] += plain.far.stats.triangles; as.draw(b); faces[1] += as.far.stats.triangles; assert.deepEqual([...a.ch], [...b.ch], "the big picture is the same"); assert.deepEqual([...a.fg], [...b.fg]);
    plain.fine.only.forEach((v, i) => { if (v) { small++; if (plain.fine.grid.ch[i] !== as.fine.grid.ch[i]) differ++; } });
  }
  assert.ok(faces[0] < faces[1] * 0.95, String(faces)); assert.ok(small > 3000 && differ < small * 0.04, `${differ} of ${small}`);
});

test("fried-fine: no other module knows of it", () => {
  for (const f of readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "fried-fine.js")) assert.ok(!/from "\.\/fried-fine/.test(readFileSync(new URL("../addons/" + f, import.meta.url), "utf8")), f);
});
