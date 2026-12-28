// Tests for addons/fried-backing.js: one switch for the colours behind a game's characters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBacking, BARE, FILL } from "../addons/fried-backing.js";
import { createGrid, luma, SMALL, TRANSPARENT } from "../addons/fried-grid.js";
import { createLook, pixelsToCells, paintCells, LOOKS } from "../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createMarcher, ellipsoid } from "../addons/fried-march.js";
import { veil } from "../addons/fried-far.js";
import { createScene } from "../examples/far-road/scene.js";
import { createYard } from "../examples/backing/yard.js";

const FLAT = 0x070605, SKIN = 0xe0a878;
const copy = (g) => createGrid(g.cols, g.rows).copyFrom(g);
const same = (a, b) => { assert.deepEqual(a.ch, b.ch); assert.deepEqual(a.fg, b.fg); assert.deepEqual(a.bg, b.bg); };
const row = (g, y, x = 0, w = g.cols) => String.fromCodePoint(...g.ch.subarray(y * g.cols + x, y * g.cols + x + w));
const most = (c) => Math.max(c >> 16 & 255, c >> 8 & 255, c & 255);
/** A grid of anything at all: characters, blocks, grounds, see-through cells. */
function noise(cols, rows, seed, flat) {
  let s = seed; const next = () => ((s = Math.imul(s, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff), g = createGrid(cols, rows);
  for (let i = 0; i < g.n; i++) { const r = next(); g.ch[i] = r < 0.4 ? 32 : r < 0.5 ? 0x2580 + Math.floor(next() * 32) : r < 0.52 ? 0x2800 : r < 0.54 ? SMALL : 33 + Math.floor(next() * 90); g.fg[i] = Math.floor(next() * 0x1000000); g.bg[i] = next() < 0.3 ? flat : next() < 0.2 ? TRANSPARENT : Math.floor(next() * 0x1000000); }
  return g;
}

test("fried-backing: in the art's own look nothing is touched, whatever is in the picture", () => {
  for (const own of [true, false]) for (const flat of [FLAT, 0xf4f0e6]) {
    const b = createBacking({ own, flat }), g = noise(70, 40, 3, flat), was = copy(g);
    assert.equal(b.on, own);
    assert.equal(b.apply(g, { keep: [[1, 1, 5, 5]] }), g);
    same(g, was);
  }
});

test("fried-backing: off, a shape that was nothing but colour is still there", () => {
  const g = createGrid(24, 12); g.clear(" ", 0, FLAT); g.fill(6, 3, 9, 5, " ", 0, SKIN); g.set(8, 5, "o", 0x140c08, SKIN); g.set(12, 5, "o", 0x140c08, 0xffffff);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g);
  assert.ok(g.bg.every((c) => c === FLAT), "one ground everywhere");
  assert.equal(row(g, 3, 5, 11), " .-------. "); assert.equal(row(g, 7, 5, 11), " '-------' ");
  assert.equal(g.ch[4 * 24 + 6], 40); assert.equal(g.ch[4 * 24 + 14], 41);
  for (let y = 3; y < 8; y++) for (let x = 6; x < 15; x++) { const i = y * 24 + x; assert.notEqual(g.ch[i], 32, `a hole at ${x}, ${y}`); assert.ok(most(g.fg[i]) >= 120, "and bright enough to be seen"); }
  assert.ok(luma(g.fg[5 * 24 + 8]) > luma(SKIN), "a dark line on a light ground turns light");
  assert.equal(row(g, 0).trim(), "", "nothing where nothing was");
});

test("fried-backing: off on paper, light words on red become dark enough to read", () => {
  const paper = 0xf4f0e6, g = createGrid(20, 8); g.clear(" ", 0, paper); g.fill(2, 2, 12, 3, " ", 0, 0xd83428); g.put(4, 3, "BEST", 0xffffff, 0xd83428); g.fill(15, 2, 4, 3, " ", 0, 0xffffff);
  createBacking({ own: true, flat: paper, on: false }).apply(g);
  assert.equal(row(g, 3, 4, 4), "BEST");
  for (let x = 4; x < 8; x++) assert.ok(luma(paper) - luma(g.fg[3 * 20 + x]) > 0.3);
  assert.ok(g.bg.every((c) => c === paper));
});

test("fried-backing: off, blocks become characters of about their shape, and BARE stays bare", () => {
  const g = createGrid(9, 3); g.clear(" ", 0, FLAT); [..."▀▄▁▌▐"].forEach((c, i) => g.set(i, 1, c, SKIN)); g.set(6, 1, "█", SKIN); g.fill(7, 0, 2, 3, " ", 0, SKIN); g.set(8, 1, BARE, 0, 0xffffff);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g);
  assert.equal(row(g, 1, 0, 5), "'._)("); assert.ok(!"█ ".includes(row(g, 1, 6, 1))); assert.equal(row(g, 1, 8, 1), " ");
});

test("fried-backing: a wide stretch gets fewer and fainter characters than a thing before it", () => {
  const g = createGrid(80, 40), sky = 0x78b8e8; g.clear(" ", 0, sky); g.fill(36, 18, 7, 4, " ", 0, 0x90a0b8);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g);
  const at = (x, y) => FILL.indexOf(row(g, y, x, 1)), i = 5 * 80 + 9, j = 20 * 80 + 39;
  assert.ok(at(9, 5) >= 1 && at(9, 5) < at(39, 20)); assert.ok(most(g.fg[i]) < most(g.fg[j]));
});

test("fried-backing: words and boxes that are to be read keep their ground", () => {
  for (const own of [true, false]) {
    const g = noise(40, 20, 9, FLAT), was = copy(g); createBacking({ own, on: !own, flat: FLAT }).apply(g, { keep: [[4.5, 3, 10, 4], [-3, 18, 6, 9], [90, 90, 2, 2]] });
    for (const [x0, y0, x1, y1] of [[4, 3, 15, 7], [0, 18, 3, 20]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * 40 + x; assert.deepEqual([g.ch[i], g.fg[i], g.bg[i]], [was.ch[i], was.fg[i], was.bg[i]]); }
  }
});

test("fried-backing: on, characters that lie together get their colour behind them, and one by itself doesn't", () => {
  const g = createGrid(40, 16); g.clear(" ", 0, FLAT); g.fill(4, 3, 14, 9, "#", 0x40a040); g.set(9, 7, " ", 0); g.set(30, 4, "*", 0xffffff); g.put(24, 10, "a line", 0xc0c0c0);
  createBacking({ own: false, flat: FLAT, on: true }).apply(g);
  const at = (x, y) => g.bg[y * 40 + x], leaf = at(8, 5);
  assert.ok((leaf >> 8 & 255) > (leaf >> 16 & 255) * 1.5, "green"); assert.ok(luma(leaf) < luma(0x40a040) * 0.75, "and darker than its characters");
  assert.ok(luma(at(9, 7)) > 0.05, "the gap between them is filled"); assert.equal(at(30, 4), FLAT); assert.equal(at(26, 10), FLAT); assert.equal(at(20, 5), FLAT);
});

test("fried-backing: doing it twice changes nothing more, and `to` leaves the picture as it was", () => {
  for (const own of [true, false]) for (const flat of [FLAT, 0xf4f0e6]) {
    const g = noise(50, 24, 5, flat), was = copy(g), b = createBacking({ own, on: !own, flat }), out = createGrid(50, 24);
    assert.equal(b.apply(g, { to: out }), out); same(g, was);
    b.apply(g); same(g, out);
    if (own) { b.apply(g); same(g, out); }
    b.on = own; b.apply(was, { to: out }); same(out, was);
  }
});

test("fried-backing: a camera that moves takes the characters with it", () => {
  const b = createBacking({ own: true, flat: FLAT, on: false }), world = (x) => (x % 40 < 20 ? 0x608050 : 0x705040);
  const see = (cam) => { const g = createGrid(60, 30); for (let y = 0; y < 30; y++) for (let x = 0; x < 60; x++) g.set(x, y, " ", 0, world(x + cam)); return b.apply(g, { at: { x: cam, y: 0 } }); };
  const a = see(100), c = see(101); let other = 0;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 59; x++) if (a.ch[y * 60 + x + 1] !== c.ch[y * 60 + x]) other++;
  assert.ok(other < 59 * 30 * 0.05, `${other} of ${59 * 30} characters are others than before`);
});

test("fried-backing: one cell by itself", () => {
  const b = createBacking({ own: true, flat: FLAT, on: false });
  assert.deepEqual(b.cell(" ", 0), { ch: 32, fg: FLAT }); assert.deepEqual(b.cell("x", 0x123456), { ch: 120, fg: 0x123456 });
  assert.equal(b.cell(BARE, 0, 0xffffff).ch, 32); assert.equal(b.cell("▀", SKIN).ch, 39); assert.ok(FILL.includes(String.fromCodePoint(b.cell(" ", 0, SKIN).ch)));
  assert.ok(luma(b.cell("o", 0x140c08, SKIN).fg) > 0.7);
  const out = { ch: 0, fg: 0 }; assert.equal(b.cell("x", 1, 2, out), out);
});

test("fried-backing: settings, and what is wrong is said", () => {
  const b = createBacking({ own: false }); b.on = 1; assert.equal(b.on, true); assert.equal(b.set({ flat: 0x102030, on: false }), b); assert.equal(b.flat, 0x102030); assert.equal(b.on, false);
  assert.throws(() => createBacking({ flat: "#000" }), /0xRRGGBB/); assert.throws(() => b.set({ flat: null }), /0xRRGGBB/);
  b.on = true; assert.throws(() => b.apply(createGrid(3, 3), { to: createGrid(4, 3) }), /same size/);
  const told = [], warn = console.warn; console.warn = (t) => told.push(t);
  try { createBacking({ onn: true }); createBacking({ onn: true }); } finally { console.warn = warn; }
  assert.equal(told.length, 1); assert.match(told[0], /no setting "onn"/);
});

test("fried-backing: a surface's colour is darker than its ink on a dark ground, lighter on paper, and in few steps", () => {
  const inks = [0xf0e0c0, 0xe0a020, 0x44782f, 0x565b6a, 0xc84030];
  for (const { id } of LOOKS) {
    const look = createLook(id), b = createBacking({ on: true, flat: look.ground });
    for (const c of inks) for (const t of [0.15, 0.3, 0.5, 0.8, 1]) {
      const light = [1, 0.9, 0.7], ink = look.bare(["#", "#"], c, t, 0, light).fg, under = look.mono ? b.behind(ink, t) : b.behind(c, t, light);
      if (look.paper) assert.ok(luma(under) > luma(ink) + 0.06, `${id} ${c.toString(16)} at ${t}: ${luma(under)} under ${luma(ink)}`); else assert.ok(luma(under) < luma(ink) * 0.8, `${id} ${c.toString(16)} at ${t}: ${luma(under)} under ${luma(ink)}`);
    }
  }
  const b = createBacking({ on: true }), seen = new Set(); for (let i = 0; i <= 1000; i++) seen.add(b.behind(0x808890, i / 1000)); assert.ok(seen.size <= 21);
  const grey = b.behind(0x565b6a, 0.4); assert.ok((grey & 255) >= (grey >> 8 & 255) && (grey >> 8 & 255) >= (grey >> 16 & 255), "a bluish grey stays one");
});

const quad = (x0, x1, y0, y1, z) => [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];
const wall = () => ({ camera: { pos: [0, 0, 10], look: [0, 0, 0], fov: 50 }, meshes: [{ mesh: createMesh(quad(-2, 2, -2, 2, 0)), color: 0xd06040 }, { mesh: createMesh(quad(2.5, 3.5, -1, 1, 0)), color: 0xfff0c0, emit: true }] });

test("fried-mesh: `backing` lays each surface's own colour, blank cells too; off or left out the picture is the same", () => {
  const look = createLook(), draw = (o) => { const g = createGrid(60, 30); createMeshRenderer().render(g, wall(), { look, ...o }); return g; }, b = createBacking({ flat: look.ground });
  const plain = draw({}); same(draw({ backing: b }), plain); same(draw({ backing: null }), plain);
  b.on = true;
  const r = createMeshRenderer(), g = createGrid(60, 30); r.render(g, wall(), { look, backing: b });
  assert.deepEqual(g.ch, plain.ch); assert.deepEqual(g.fg, plain.fg);
  let n = 0; for (let i = 0; i < g.n; i++) if (r.depth[i] === Infinity) assert.equal(g.bg[i], look.ground); else { n++; assert.notEqual(g.bg[i], look.ground); }
  assert.ok(n > 100);
  // The game's own pick may name the colour, and what it does to the light counts.
  const mid = 15 * 60 + 30, own = draw({ backing: b, pick: (c) => ({ ch: "x", fg: 0xffffff, bg: 0x123456 }) }), dim = draw({ backing: b, pick: (c) => { c.tone *= 0.4; return look.cell(c); } });
  assert.equal(own.bg[mid], 0x123456); assert.ok(luma(dim.bg[mid]) < luma(g.bg[mid]));
  // Ink set afterwards leaves the ground where it is.
  g.set(30, 15, "o", 0xffffff); assert.notEqual(g.bg[mid], look.ground);
});

test("fried-march: the same", () => {
  const scene = { camera: { pos: [0, 0, 6], look: [0, 0, 0], fov: 40 }, shapes: [ellipsoid([0, 0, 0], [1.4, 1.4, 1.4], { color: 0x4080e0 })], lights: [{ p: [3, 4, 5], r: 9, color: [1, 1, 1], power: 2 }] }, look = createLook();
  const draw = (o) => { const g = createGrid(50, 24); createMarcher().render(g, scene, { look, ...o }); return g; }, b = createBacking({ flat: look.ground }), plain = draw({});
  same(draw({ backing: b }), plain); b.on = true; const g = draw({ backing: b });
  assert.deepEqual(g.ch, plain.ch); assert.deepEqual(g.fg, plain.fg); assert.notEqual(g.bg[12 * 50 + 25], look.ground); assert.equal(g.bg[0], look.ground);
});

test("fried-far: with it, the colours behind far things fade as their characters do", () => {
  const g = createGrid(2, 1), depth = Float32Array.from([95, Infinity]); g.fill(0, 0, 2, 1, "x", 0xffffff, 0x808080);
  veil(g, depth, { from: 50, to: 100, color: 0, backing: { on: false } }); assert.equal(g.bg[0], 0x808080);
  veil(g, depth, { from: 50, to: 100, color: 0x203040, backing: createBacking({ on: true }) }); assert.equal(g.bg[0], 0x203040); assert.equal(g.bg[1], 0x808080);
});

test("fried-look: pixel art gets its own colours behind it, and is painted with them", () => {
  const picture = { width: 8, height: 8, pixels: Array.from({ length: 64 }, (_, i) => (i % 8 < 6 ? 0xc06030 : -1)) }, b = createBacking({ on: true }), look = createLook();
  for (const fine of [false, true]) {
    const plain = pixelsToCells(picture, { look, fine }), cells = pixelsToCells(picture, { look, fine, backing: b });
    assert.equal(plain.bg, undefined); assert.equal(pixelsToCells(picture, { look, fine, backing: createBacking() }).bg, undefined);
    assert.deepEqual(cells.ch, plain.ch); assert.deepEqual(cells.fg, plain.fg);
    cells.filled.forEach((f, i) => assert.equal(cells.bg[i] !== TRANSPARENT, !!f));
    const rects = [], ctx = { save() {}, restore() {}, fillText() {}, fillRect(...r) { rects.push([this.fillStyle, ...r]); } };
    paintCells(ctx, cells, { cw: 8, chh: 16 }); assert.equal(rects.length, cells.rows); assert.equal(rects[0][3], (fine ? 3 : 6) * 8);
  }
});

test("fried-backing: the example's yard and road, both ways, at the sizes of phones and a desktop", () => {
  const yard = createYard(), b = createBacking({ own: true, flat: FLAT, on: false });
  for (const [cols, rows] of [[64, 80], [90, 98], [200, 60]]) for (const tick of [0, 37, 90]) {
    const g = createGrid(cols, rows); yard.draw(g, tick); const was = copy(g); b.apply(g, { keep: yard.keep });
    const kept = (x, y) => yard.keep.some(([a, c, w, h]) => x >= a && x < a + w && y >= c && y < c + h);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; if (kept(x, y)) assert.equal(g.bg[i], was.bg[i]); else { assert.equal(g.bg[i], FLAT); if (g.ch[i] !== 32) assert.ok(most(g.fg[i]) > 40, `too dark at ${x}, ${y}`); } }
  }
  const setting = createBacking({ flat: createLook().ground }), a = createGrid(72, 80), c = createGrid(72, 80), one = createScene({ length: 400 }), two = createScene({ length: 400, backing: setting });
  one.far.ready(1e9); two.far.ready(1e9); one.draw(a); two.draw(c); same(a, c);
  setting.on = true; two.sky = 0x403040; two.draw(c); assert.ok(c.bg.filter((v) => v !== createLook().ground).length > c.n * 0.95);
});
