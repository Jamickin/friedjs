// Tests for addons/fried-backing.js: one switch for the colours behind a game's characters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createBacking, BARE, FILL, DENSE } from "../addons/fried-backing.js";
import { createGrid, luma, scaleColor, SMALL, TRANSPARENT } from "../addons/fried-grid.js";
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
  for (let y = 3; y < 8; y++) for (let x = 6; x < 15; x++) { const i = y * 24 + x; assert.notEqual(g.ch[i], 32, `a hole at ${x}, ${y}`); assert.ok(most(g.fg[i]) >= 80, "and bright enough to be seen"); }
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

test("fried-backing: on paper by day, white things keep a dark rim, and colours are strong enough to be seen", () => {
  const paper = 0xf4f0e6, g = createGrid(40, 16); g.clear(" ", 0, 0x9cc8e8); g.fill(4, 4, 10, 6, " ", 0, 0xffffff); g.fill(22, 4, 10, 6, " ", 0, 0xf8d850);
  createBacking({ own: true, flat: paper, on: false }).apply(g, { as: "scene" });
  const dark = (x, y) => luma(paper) - luma(g.fg[y * 40 + x]);
  let rim = 0; for (let y = 3; y <= 10; y++) for (let x = 3; x <= 14; x++) if ("()-.'".includes(row(g, y, x, 1)) && dark(x, y) > 0.55) rim++;
  assert.ok(rim >= 24, `${rim} characters of the rim`);
  for (let x = 23; x < 31; x++) { assert.ok("+=xo#".includes(row(g, 6, x, 1))); assert.ok(dark(x, 6) > 0.35); const c = g.fg[6 * 40 + x]; assert.ok((c >> 16) > (c & 255) * 2.5, "and it is yellow yet"); }
});

test("fried-backing: least says how dark a night may be", () => {
  const night = (least) => { const g = createGrid(30, 10); g.clear(" ", 0, 0x0c140c); g.fill(12, 3, 6, 4, " ", 0, 0x705030); createBacking({ own: true, flat: FLAT, on: false, ...least }).apply(g, { as: "thing" }); return [most(g.fg[1 * 30 + 4]), most(g.fg[5 * 30 + 15])]; };
  const [woods, hut] = night({ least: 40 }), [w80] = night({}), [w120] = night({ least: 120 });
  assert.ok(woods >= 38 && woods <= 42 && hut > woods * 2, `${woods} and ${hut}`); assert.ok(w80 >= 76 && w80 <= 84 && w120 >= 115);
  const b = createBacking({ flat: FLAT, least: 58 }); assert.equal(b.least, 58);
  assert.ok(Math.abs(most(b.seen(0x20304a)) - 92) <= 2); assert.ok(most(b.seen(0x101820)) >= 57); assert.ok(most(b.seen(0x101820, 140)) >= 138);
  const c = b.seen(0x20304a, 200); assert.ok((c & 255) > (c >> 8 & 255) && (c >> 8 & 255) > (c >> 16), "its hue kept");
  b.set({ least: 120 }); assert.ok(most(b.cell(" ", 0, 0x101820).fg) >= 118, "what was remembered goes when a setting changes");
});

test("fried-backing: coloured ink on a light ground keeps its colour, and only dark ink turns light", () => {
  const b = createBacking({ own: true, flat: FLAT, on: false }), red = b.cell("+", 0xff5040, 0xe8e0d0).fg;
  assert.ok((red >> 16) > 240 && (red & 255) < 110, red.toString(16)); assert.ok(luma(b.cell("+", 0x141010, 0xe8e0d0).fg) > 0.8);
});

test("fried-backing: a block through cell is one character, however bright", () => {
  const b = createBacking({ own: true, flat: FLAT, on: false });
  for (const c of [0xd0d8e0, 0x808890, 0x303840]) { assert.equal(b.cell("█", c).ch, 35); assert.equal(b.cell("█", c, 0x445566).ch, 35); }
});

test("fried-backing: as says how a sheet is read: far is fainter than a thing, an area is woven and stays with the world", () => {
  for (const flat of [FLAT, 0xf4f0e6]) {
    const b = createBacking({ own: true, flat, on: false }), read = (as, x = 0) => { const g = createGrid(24, 12); g.clear(" ", 0, 0x5a9050); return b.apply(g, { as, at: { x, y: 0 } }); }, i = 5 * 24 + 11;
    const off = (g) => Math.abs(luma(flat) - luma(g.fg[i])), bare = (g) => g.ch.filter((c) => c === 32).length;
    const thing = read("thing"), far = read("far"), area = read("area"), moved = read("area", 1);
    assert.ok(off(far) < off(thing) * 0.8); assert.ok(FILL.indexOf(row(far, 5, 11, 1)) / 7 <= DENSE.indexOf(row(thing, 5, 11, 1)) / 9);
    assert.equal(bare(thing), 0); assert.equal(bare(area), 144);
    for (let y = 0; y < 12; y++) assert.equal(row(moved, y, 0, 23), row(area, y, 1, 23));
  }
  assert.throws(() => createBacking({ own: true, on: false }).apply(createGrid(3, 3), { as: "near" }), /plain, scene, thing, area, far/);
});

test("fried-backing: a ground named in keep stays, wherever it is", () => {
  const g = createGrid(20, 6); g.clear(" ", 0, 0x406080); g.fill(3, 1, 8, 3, " ", 0x202020, 0xfff8e0); g.put(4, 2, "Hello", 0x202020, 0xfff8e0); const was = copy(g);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g, { keep: [[0, 5, 2, 1], 0xfff8e0] });
  for (let i = 0; i < g.n; i++) if (was.bg[i] === 0xfff8e0 || (i >= 100 && i < 102)) assert.deepEqual([g.ch[i], g.fg[i], g.bg[i]], [was.ch[i], was.fg[i], was.bg[i]]); else assert.equal(g.bg[i], FLAT);
});

test("fried-backing: a wide stretch gets fewer and fainter characters than a thing before it", () => {
  const g = createGrid(80, 40), sky = 0x78b8e8; g.clear(" ", 0, sky); g.fill(36, 18, 7, 4, " ", 0, 0x90a0b8);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g, { as: "scene" });
  const at = (x, y) => FILL.indexOf(row(g, y, x, 1)), i = 5 * 80 + 9, j = 20 * 80 + 39;
  assert.ok(at(9, 5) >= 1 && at(9, 5) < at(39, 20)); assert.ok(most(g.fg[i]) < most(g.fg[j]));
});

test("fried-backing: a tuft of the art's own stays in a wide field, and nothing rims a head the game drew by itself", () => {
  const g = createGrid(60, 40), grass = 0x2c4a24; g.clear(" ", 0, grass); g.set(20, 20, "\"", 0x5a8040, grass); g.set(33, 9, "'", 0x5a8040, grass);
  g.put(40, 20, ".--.", SKIN, FLAT); g.put(40, 21, "(::)", SKIN, FLAT);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g, { as: "scene" });
  assert.equal(row(g, 20, 20, 1), "\""); assert.equal(row(g, 9, 33, 1), "'"); assert.equal(row(g, 20, 40, 4), ".--."); assert.equal(row(g, 21, 40, 4), "(::)");
  for (const [x, y] of [[39, 20], [39, 21], [44, 20], [44, 21], [41, 19], [42, 22]]) assert.ok(!"()-|".includes(row(g, y, x, 1)), `a rim at ${x}, ${y}: ${row(g, y, x, 1)}`);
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

test("fried-backing: on, a letter made of characters is one even colour, and a thin line gets none", () => {
  const flat = 0x0b0f0d, ink = 0x93eaae, H = ["##  ## ##", "#   ## ##", "#   #####", "#   ## ##", "##  ## ##"];
  for (const [w, h, at] of [[9, 5, 0], [21, 13, 4]]) {
    const g = createGrid(w, h); g.clear(" ", 0, flat); H.forEach((r, y) => [...r].forEach((c, x) => { if (c !== " ") g.set(x + at, y + at, c, ink); }));
    createBacking({ own: false, on: true, flat }).apply(g);
    const letter = new Set(); H.forEach((r, y) => [...r].forEach((c, x) => { const v = g.bg[(y + at) * w + x + at]; if (c === " ") assert.equal(v, flat, `the gap at ${x}, ${y}`); else if (x > 3) letter.add(v); }));
    assert.equal(letter.size, 1); assert.notEqual([...letter][0], flat);
  }
  // A box, a slope, a star and two dots by themselves.
  const g = createGrid(60, 24); g.clear(" ", 0, flat); g.put(4, 3, "+----------------+", ink); g.put(4, 9, "+----------------+", ink); for (let y = 4; y < 9; y++) { g.set(4, y, "|", ink); g.set(21, y, "|", ink); } for (let k = 0; k < 14; k++) { g.set(30 + k, 20 - k, "/", ink); if (k % 3 === 0) g.set(31 + k, 20 - k, "_", ink); } g.put(50, 4, "\\|/", ink); g.put(50, 5, "-*-", ink); g.put(50, 6, "/|\\", ink); g.put(8, 15, "..", ink);
  createBacking({ own: false, on: true, flat }).apply(g); assert.ok(g.bg.every((c) => c === flat));
});

test("fried-backing: SMALL is fried-grid's, though not asked of it, so an older fried-grid will do", async () => {
  const text = await readFile(new URL("../addons/fried-backing.js", import.meta.url), "utf8");
  assert.doesNotMatch(text.match(/import \{[^}]*\} from "\.\/fried-grid\.js"/)[0], /SMALL/); assert.equal(Number(text.match(/const SMALL = (0x[0-9a-f]+)/)[1]), SMALL);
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
  assert.ok(other < 59 * 30 * 0.03, `${other} of ${59 * 30} characters are others than before`);
});

/** A place that goes on: a sky in bands, hills, houses of several colours with a texture, a field in many shades, the earth. */
function street(g, cx, cy) {
  const h = (x, y, k = 0) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974711)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const dim = (c, k) => ((c >> 16 & 255) * k | 0) << 16 | ((c >> 8 & 255) * k | 0) << 8 | (c & 255) * k | 0;
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const w = x + cx, v = y + cy, lot = Math.floor(w / 44), at = w - lot * 44; let c = [0x78b8e8, 0x90c0e0, 0xa8c8d8, 0xc0d0d0][Math.max(0, Math.min(3, v >> 4))], ch = " ", ink = 0;
    if (v >= 52 - Math.round(Math.sin(w / 17) * 5)) c = 0x88b4a0;
    if (at > 4 && at < 20 + h(lot, 2) * 20 && v > 50 - h(lot, 1) * 18 && v < 66) { c = [0xf0dcb0, 0xc8503c, 0x7890a8, 0xe0a878][Math.floor(h(lot, 3) * 4)]; if (h(w, v, 5) < 0.3) { ch = "."; ink = dim(c, 0.66); } }
    if (v >= 66) { c = v > 90 ? 0x7c5230 : dim(0x70b850, 0.8 + 0.3 * h(w >> 2, v >> 1, 7)); if (h(w, v) < 0.08) { ch = "\""; ink = dim(c, 0.7); } }
    g.set(x, y, ch, ink, c);
  }
  return g;
}
test("fried-backing: a scene that slides step by step changes no character that was already there", () => {
  for (const [cols, rows] of [[90, 98], [213, 66]]) for (const flat of [FLAT, 0xf4f0e6]) for (const [dx, dy, steps] of [[1, 0, 120], [-2, 0, 60], [0, 1, 12]]) {
    const b = createBacking({ own: true, flat, on: false }); let before = null, turned = 0, all = 0;
    for (let s = 0; s < steps; s++) {
      const x0 = 500 + s * dx, y0 = s * dy, g = b.apply(street(createGrid(cols, rows), x0, y0), { as: "scene", at: { x: x0, y: y0 } });
      // (The outermost cells have no neighbour on one side: whether a shape ends there can't be known.)
      if (before) { let other = 0; for (let y = 1; y < rows - 1 - dy; y++) for (let x = 3; x < cols - 3; x++) { const i = y * cols + x, j = (y + dy) * cols + x + dx; all++; if (g.ch[i] !== before.ch[j] || g.fg[i] !== before.fg[j]) other++; } if (other) turned++; }
      before = g;
    }
    // (A field that comes in from below turns when there is enough of it to be one, its shades within a few steps of each other.)
    assert.ok(turned <= (dy ? 3 : 0), `${cols} x ${rows}, ${dx}, ${dy}: ${turned} of ${steps} steps changed something`); assert.ok(all > 5e4);
  }
});

/**
 * A village seen from above at night, as one that mixes a shade for every cell draws it: grass, a path through it that lamps shine
 * on, trees, huts with roofs, stones. what[i] names each cell.
 */
function village(g, cx, cy) {
  const h = (x, y, k = 0) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974711)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const dim = (c, k) => Math.min(255, (c >> 16 & 255) * k) << 16 | Math.min(255, (c >> 8 & 255) * k) << 8 | Math.min(255, (c & 255) * k), what = [];
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const u = x + cx, v = y + cy, a = ((u % 24) + 24) % 24, b = ((v % 16) + 16) % 16, lamp = Math.max(0, 1 - Math.hypot((((u % 30) + 30) % 30) - 15, (b - 12) * 2) / 14), k = (0.42 + 0.9 * lamp) * (0.85 + 0.3 * h(u, v, 1)), r = h(u, v, 2);
    const [name, ch, ink, ground] = b > 10 && b < 14 ? ["path", ".,:'"[Math.floor(r * 4)], 0xd0a878, 0x8a6a48] : a > 3 && a < 12 && b > 2 && b < 6 ? ["roof", "=/\\="[Math.floor(r * 4)], 0xc07850, 0x7a4430] : a > 3 && a < 12 && b > 5 && b < 9 ? ["wall", r < 0.3 ? "|" : " ", 0xd8c098, 0x8c7858] : a > 16 && a < 21 && b > 2 && b < 7 ? ["tree", "&%o*"[Math.floor(r * 4)], 0x70b058, 0x365a2c] : r < 0.03 ? ["stone", "o", 0xa8a8a0, 0x585850] : ["grass", r < 0.5 ? " " : "\"',."[Math.floor(r * 40) % 4], 0x6a9a50, 0x3c5c30];
    what.push(name); g.set(x, y, ch, dim(ink, k), dim(ground, k));
  }
  return what;
}
const seenAt = (g, i) => (g.ch[i] === 32 ? 0 : most(g.fg[i]));
test("fried-backing: with nothing said, every character the art drew stays, in the very ink it has by itself, though each cell has a shade of its own", () => {
  for (const [cols, rows] of [[98, 46], [40, 30], [213, 66]]) for (const least of [58, 80]) for (const as of [undefined, null, "plain"]) {
    const b = createBacking({ own: true, flat: 0x0b0908, least, on: false }), g = createGrid(cols, rows); village(g, 30, 7); const was = copy(g); b.apply(g, { as });
    for (let i = 0; i < g.n; i++) if (was.ch[i] !== 32) { const c = b.cell(was.ch[i], was.fg[i], was.bg[i]); assert.equal(g.ch[i], was.ch[i]); assert.equal(g.fg[i], c.fg); }
  }
});

test("fried-backing: a lit path at night is the brightest thing in the grass, whole and in its own dots", () => {
  const b = createBacking({ own: true, flat: 0x0b0908, least: 58, on: false }), g = createGrid(98, 46), what = village(g, 0, 0), was = copy(g); b.apply(g);
  const mean = (of, name) => { let t = 0, n = 0; what.forEach((w, i) => { if (w === name) { t += of(i); n++; } }); return t / n; };
  let holes = 0; what.forEach((w, i) => { if (w === "path" && g.ch[i] !== was.ch[i]) holes++; }); assert.equal(holes, 0);
  assert.ok(mean((i) => seenAt(g, i), "path") > 1.8 * mean((i) => seenAt(g, i), "grass"));
  // Where a lamp stands the path is brighter than between two, as it was with its colours.
  const under = (at) => { let t = 0; for (let y = 11; y < 14; y++) for (let x = at - 3; x <= at + 3; x++) t += seenAt(g, y * 98 + x); return t / 21; }; assert.ok(under(45) > 1.7 * under(30));
  // Roofs, walls and trees keep their brightness: none falls under what its ink had.
  what.forEach((w, i) => { if (w !== "grass" && was.ch[i] !== 32) assert.ok(seenAt(g, i) >= Math.min(250, most(was.fg[i])) - 3, `${w} at ${i}: ${seenAt(g, i)} where the ink had ${most(was.fg[i])}`); });
});

test("fried-backing: that village sliding by, no character and no brightness changes, whichever way and however far a step goes", () => {
  for (const [cols, rows] of [[98, 46], [40, 60]]) for (const flat of [0x0b0908, 0xf4f0e6]) for (const [dx, dy] of [[1, 0], [-3, 0], [0, 1], [2, -1]]) {
    const b = createBacking({ own: true, flat, on: false }); let before = null, all = 0;
    for (let s = 0; s < 40; s++) {
      const x0 = s * dx, y0 = s * dy, g = createGrid(cols, rows); village(g, x0, y0); b.apply(g, { at: { x: x0, y: y0 } });
      if (before) for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) { const u = x + dx, v = y + dy; if (u < 1 || v < 1 || u >= cols - 1 || v >= rows - 1) continue; const i = y * cols + x, j = v * cols + u; all++; if (g.ch[i] !== before.ch[j] || g.fg[i] !== before.fg[j]) assert.fail(`step ${s} of ${dx}, ${dy}: another character at ${x}, ${y}`); }
      before = g;
    }
    assert.ok(all > 5e4);
  }
});

test("fried-backing: what a scene does isn't done to a picture that says nothing: a sky stays whole, and nothing is kept from the one before", () => {
  const sky = () => { const g = createGrid(60, 30); g.clear(" ", 0, 0x78b8e8); return g; }, b = createBacking({ own: true, flat: FLAT, on: false });
  const first = b.apply(sky()); assert.ok(!first.ch.includes(32)); assert.ok(b.apply(sky(), { as: "scene" }).ch.includes(32)); same(b.apply(sky()), first);
});

test("fried-backing: a colour with dots on it is as strong as the colour alone, and a face keeps its eyes and mouth", () => {
  for (const flat of [FLAT, 0xf4f0e6]) for (const [wash, dots, as] of [[0xffcc28, 0x9e7e18, "scene"], [0xc03028, 0x501410, "scene"], [0xffcc28, 0x1a1410, "thing"]]) {
    const read = (c) => { const g = createGrid(30, 14); g.clear(" ", 0, flat); g.fill(5, 3, 20, 8, c, dots, wash); createBacking({ own: true, flat, on: false }).apply(g, { as }); const i = 7 * 30 + 15; return [g.ch[i], g.fg[i]]; };
    assert.deepEqual(read("."), read(" ")); assert.ok("=xo#%0&8".includes(String.fromCodePoint(read(".")[0])));
  }
  const g = createGrid(20, 10); g.clear(" ", 0, FLAT); g.fill(4, 2, 9, 6, " ", 0, SKIN); g.put(6, 4, ": . :", 0x140c08, SKIN); for (const x of [7, 9]) g.set(x, 4, " ", 0, SKIN); g.put(7, 6, "---", 0x140c08, SKIN);
  createBacking({ own: true, flat: FLAT, on: false }).apply(g, { as: "scene" });
  assert.equal(row(g, 4, 6, 1) + row(g, 4, 8, 1) + row(g, 4, 10, 1), ":.:"); assert.equal(row(g, 6, 7, 3), "---"); assert.ok(luma(g.fg[4 * 20 + 6]) > luma(g.fg[4 * 20 + 7]));
});

test("fried-backing: a thing by itself: its colours are read and only its lines and capitals stay, so an open mouth turns red", () => {
  // Mixed characters, each a shade of the colour under it, as pixel art with a wash comes out; an outline in black round it.
  const make = (flat, open) => { const g = createGrid(20, 12); g.clear(" ", 0, TRANSPARENT); for (let y = 2; y < 10; y++) for (let x = 3; x < 17; x++) { const mouth = x > 8 && y > 3 && y < (open ? 8 : 5), c = mouth ? 0xc82818 : 0x8a7f78; g.set(x, y, ".o:x#,="[(x * 3 + y) % 7], mouth ? 0x7c180e : 0x5a534e, c); } for (let y = 2; y < 10; y++) { g.set(2, y, "(", 0x1a1410); g.set(3, y, "/", 0x1a1410, 0x8a7f78); } g.put(5, 8, "RAT", 0x5a534e, 0x8a7f78); return createBacking({ own: true, flat, on: false }).apply(g, { as: "thing", over: true }); };
  for (const flat of [0xf2ecdc, 0x1b1e26]) {
    const red = (g) => g.fg.filter((c, i) => g.ch[i] !== 32 && (c >> 16) > 100 && (c >> 16) > (c >> 8 & 255) * 2.2).length, shut = make(flat, false), wide = make(flat, true);
    assert.equal(red(shut), 8); assert.equal(red(wide), 32); assert.equal(row(wide, 8, 5, 3), "RAT"); assert.equal(row(wide, 5, 2, 2), "(/");
    for (let y = 5; y < 7; y++) for (let x = 10; x < 15; x++) assert.ok(DENSE.indexOf(row(wide, y, x, 1)) >= 4, `${row(wide, y, x, 1)} at ${x}, ${y}`);
  }
  // At night a dark line keeps the colour it stood on; left to itself a picture turns it nearly white, as before.
  const line = (as) => { const g = createGrid(9, 5); g.clear(" ", 0, FLAT); g.fill(2, 1, 5, 3, " ", 0, 0x5878d8); g.set(4, 2, "/", 0x0c0c10, 0x5878d8); createBacking({ own: true, flat: FLAT, on: false }).apply(g, { as }); const c = g.fg[2 * 9 + 4]; return (c & 255) - (c >> 16); };
  assert.ok(line("thing") > 110); assert.ok(line(null) < 90);
  // Left to itself a character that is a shade keeps its place: a woven coat, a tiled roof.
  const coat = createGrid(12, 6); coat.clear(" ", 0, FLAT); coat.fill(3, 2, 6, 3, "#", 0xe0705c, 0x7b3e33); createBacking({ own: true, flat: FLAT, on: false }).apply(coat); assert.equal(row(coat, 3, 3, 6), "######");
});

test("fried-backing: a thing has a rim round it and none between two of its colours; a plain picture has both", () => {
  // A dress in three bands of light, on a sheet of its own.
  const make = (as) => { const g = createGrid(14, 12); g.clear(" ", 0, FLAT); [0x58c0c8, 0x2c8088, 0x184850].forEach((c, k) => g.fill(3, 1 + k * 3, 8, 3, " ", 0, c)); return createBacking({ own: true, flat: FLAT, on: false }).apply(g, { as }); };
  const thing = make("thing"), plain = make("plain"), inner = (g, y) => row(g, y, 4, 6);
  assert.equal(row(thing, 1, 3, 8), ".------."); assert.equal(row(thing, 9, 3, 8), "'------'"); for (let y = 2; y < 9; y++) { assert.equal(row(thing, y, 3, 1), "("); assert.equal(row(thing, y, 10, 1), ")"); assert.ok(!/[-=|()'.]/.test(inner(thing, y)), `a line across the dress: ${inner(thing, y)}`); }
  assert.ok([3, 4, 6, 7].some((y) => /-{6}/.test(inner(plain, y))), "left to itself the bands have rims");
});

test("fried-backing: at night a thing's hues are half as strong again, no darker and no other hue; seen() and cell() keep theirs", () => {
  const spread = (c) => (most(c) - Math.min(c >> 16, c >> 8 & 255, c & 255)) / most(c), at = (as, c, least) => { const g = createGrid(9, 7); g.clear(" ", 0, FLAT); g.fill(2, 1, 5, 5, " ", 0, c); return createBacking({ own: true, flat: FLAT, least, on: false }).apply(g, { as }).fg[3 * 9 + 4]; };
  for (const least of [80, 130]) for (const c of [0x9a5048, 0x507860, 0x4a5a80, 0x8a7a50, 0x30302c]) {
    const thing = at("thing", c, least), plain = at("plain", c, least), b = createBacking({ flat: FLAT, least });
    assert.ok(spread(thing) > spread(plain) * 1.25, `${c.toString(16)}: ${spread(thing)} and ${spread(plain)}`); assert.ok(Math.abs(most(thing) - most(plain)) <= 3); assert.ok(most(thing) >= least - 2);
    const order = (v) => [v >> 16, v >> 8 & 255, v & 255].map((p, i) => [p, i]).sort((x, y) => y[0] - x[0])[0][1]; assert.equal(order(thing), order(c));
    assert.equal(b.seen(c), plain); assert.equal(b.cell(" ", 0, c).fg, plain);
  }
  // The same setting used for both, turn about, gives each its own.
  const b = createBacking({ own: true, flat: FLAT, on: false }), read = (as) => { const g = createGrid(9, 7); g.clear(" ", 0, FLAT); g.fill(2, 1, 5, 5, " ", 0, 0x9a5048); return b.apply(g, { as }).fg[3 * 9 + 4]; };
  const one = read("thing"), two = read("plain"); assert.notEqual(one, two); assert.equal(read("thing"), one); assert.equal(read("plain"), two);
});

test("fried-backing: over closes the cells round what stands on a sheet, and leaves the rest see-through", () => {
  const make = (over) => { const g = createGrid(12, 7); g.clear(" ", 0, TRANSPARENT); g.set(5, 3, "(", 0x1c1614); g.fill(6, 3, 2, 1, " ", 0, 0xc03028); return createBacking({ own: true, flat: 0xf4f0e6, on: false }).apply(g, { as: "thing", over }); };
  const shut = (g) => Array.from(g.bg, (c, i) => (c === TRANSPARENT ? -1 : i)).filter((i) => i >= 0);
  assert.deepEqual(shut(make(false)), [41, 42, 43]);
  const all = shut(make(true)); assert.equal(all.length, 15); for (const i of all) { assert.ok(i % 12 >= 4 && i % 12 <= 8 && i >= 24 && i < 60); assert.equal(make(true).bg[i], 0xf4f0e6); }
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
    const g = createGrid(cols, rows); yard.draw(g, tick); const was = copy(g); b.apply(g, { as: tick ? "scene" : "plain", keep: yard.keep });
    const kept = (x, y) => yard.keep.some(([a, c, w, h]) => x >= a && x < a + w && y >= c && y < c + h);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; if (kept(x, y)) assert.equal(g.bg[i], was.bg[i]); else { assert.equal(g.bg[i], FLAT); if (g.ch[i] !== 32) assert.ok(most(g.fg[i]) > 40, `too dark at ${x}, ${y}`); } }
  }
  const setting = createBacking({ flat: createLook().ground }), a = createGrid(72, 80), c = createGrid(72, 80), one = createScene({ length: 400 }), two = createScene({ length: 400, backing: setting });
  one.far.ready(1e9); two.far.ready(1e9); one.draw(a); two.draw(c); same(a, c);
  setting.on = true; two.sky = 0x403040; two.draw(c); assert.ok(c.bg.filter((v) => v !== createLook().ground).length > c.n * 0.95);
});

// ---- the page
const { createApp } = await import("../examples/backing/app.js");
const { createMouse } = await import("../addons/fried-probe.js");
function page(w, h, options = {}) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = createApp({ canvas: canvas(), over, size: () => ({ w, h, dpr: 1 }), sceneOptions: { length: 500 }, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick(ms += 50); }, line = (y) => row(app.hud, y), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n"), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const tap = (x, y) => { const r = over.getBoundingClientRect(); mouse.click([r.left + (x + 0.5) * r.width / app.hud.cols, r.top + (y + 0.5) * r.height / app.hud.rows]); run(0.1); };
  const press = (name) => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) return tap(x + 1, y); } assert.fail(`no ${name} in\n${all()}`); };
  return { app, run, line, all, press, tap, over };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-backing's page at ${w} x ${h}: every word and button whole, big enough to tap, and nothing wider than the screen`, () => {
  const p = page(w, h), { app } = p; p.run(0.5);
  const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w); assert.ok(3 * r.height / app.hud.rows >= 40); assert.ok(app.grid.n <= 9900, `${app.grid.n} characters`);
  for (const [name, own] of [["yard", true], ["road", false]]) {
    p.press(name); assert.equal(app.which, name); assert.equal(app.settings[name].on, own); assert.match(p.line(1), /This is how it was made\./);
    const grounds = () => new Set(app.grid.bg).size, was = grounds();
    p.press("COLOURS"); assert.equal(app.settings[name].on, !own); assert.match(p.line(1), own ? /fried took the colours out\./ : /fried laid the colours in\./); p.run(0.4);
    if (own) assert.ok(was > 20 && grounds() <= 2); else assert.ok(was === 1 && grounds() > 20);
    assert.ok(p.all().includes(own ? "COLOURS: OFF" : "COLOURS: ON")); for (const y of [0, 1, 2]) assert.equal(p.line(y).at(-1), " ", "room left at the end of the line");
    if (own) { assert.ok(luma(app.settings.yard.flat) > 0.8, "the day stands on paper"); p.press("on paper"); p.run(0.4); assert.ok(luma(app.settings.yard.flat) < 0.1 && p.all().includes("on black")); }
    p.tap(app.hud.cols >> 1, app.hud.rows >> 1); assert.equal(app.settings[name].on, own, "a tap on the picture turns it too");
  }
});

test("fried-backing: a stronger look without colours: clouds, stars, lines, grass and a red mouth, each by its own setting", () => {
  const one = (o, as, cell, flat = 0x14161c) => { const g = createGrid(12, 6).clear(" ", flat, flat); cell(g); createBacking({ own: true, on: false, flat, ...o }).apply(g, { as }); return g; };
  const paper = 0xdfeef6, l = (c) => luma(c), hue = (c) => Math.max(c >> 16, c >> 8 & 255, c & 255) - Math.min(c >> 16, c >> 8 & 255, c & 255);
  const line = (g) => { g.fill(0, 0, 12, 6, " ", 0, 0xf6f0e4); g.set(5, 3, "A", 0x4a4038, 0xf6f0e4); }, star = (g) => { g.set(5, 3, "+", 0xd8dcf0); }, red = (g) => g.fill(0, 0, 12, 6, " ", 0, 0x981418), grass = (g) => g.fill(0, 0, 12, 6, " ", 0, 0x1c4a24);
  const ink = (g, i = 3 * 12 + 5) => g.fg[i];
  // Far things by day, less far away; a star at night, not at all.
  assert.ok(l(ink(one({ away: 0.1 }, "far", line, paper))) < l(ink(one({}, "far", line, paper))) - 0.05);
  assert.equal(ink(one({ away: 0.32 }, "far", line, paper)), ink(one({}, "far", line, paper)));
  assert.equal(ink(one({ away: null }, "far", star)), ink(one({ away: 0.5 }, "far", star)));
  assert.equal(ink(one({ stars: true }, "far", star)), 0xd8dcf0); assert.ok(l(ink(one({}, "far", star))) < 0.6);
  // A dark line on a pale thing, as with a pen.
  assert.ok(l(ink(one({ pen: 0.6 }, "thing", line, paper))) < l(ink(one({}, "thing", line, paper))) - 0.05);
  // A red that looks as bright as asked, or as bright as a red gets; and no other hue.
  const was = ink(one({}, "thing", red)), now = ink(one({ bright: 0.28 }, "thing", red));
  assert.ok(l(was) < 0.28 && l(now) >= 0.27 && l(now) < 0.3, `${l(was)}, ${l(now)}`); assert.ok((now >> 16) > (now & 255) * 4);
  assert.equal(ink(one({ bright: 1 }, "thing", red)) >> 16, 255);
  // Grass: more of its hue, and a thing's settings leave it alone without it.
  assert.ok(hue(ink(one({ vivid: true }, "area", grass))) > hue(ink(one({}, "area", grass))) * 1.2);
  assert.equal(ink(one({ bright: 0.5 }, "area", grass)), ink(one({}, "area", grass)));
});

test("fried-backing: whole: a hill in bands has no line inside it, keeps its rim, and its texture gives way", () => {
  const C = 24, R = 12, paper = 0xf4e4c4, night = 0x14161c;
  const hill = (flat, o, as) => {
    const g = createGrid(C, R).clear(" ", flat, flat), dark = flat === night ? 0.6 : 1;
    for (let y = 1; y < 11; y++) for (let x = 2; x < 22; x++) { const c = scaleColor(y < 6 ? 0xe07850 : 0x803c28, dark); g.set(x, y, x % 5 === 2 ? "-" : " ", scaleColor(c, 0.75), c); }
    g.set(9, 3, "H", 0x5a3020, scaleColor(0xe07850, dark)); g.set(12, 8, "o", 0xffffff, scaleColor(0x803c28, dark));
    return createBacking({ own: true, on: false, flat, ...o }).apply(g, { as });
  };
  for (const flat of [paper, night]) for (const as of ["far", "area"]) {
    const was = hill(flat, {}, as), now = hill(flat, { whole: true }, as), rims = (g, y) => row(g, y, 3, 18).split("-").length - 1;
    // (FILL has a "=" of its own, so the dashes are counted.)
    assert.ok(rims(was, 5) + rims(was, 6) > 8, "a rim across the hill where its shades meet");
    for (let y = 2; y < 10; y++) assert.equal(rims(now, y), 0, `${as}, row ${y}: ${row(now, y)}`);
    for (const y of [1, 10]) assert.equal(row(now, y, 3, 18), row(was, y, 3, 18), "its own top and foot are as they were");
    assert.equal(row(now, 3, 9, 1), "H"); assert.equal(row(now, 8, 12, 1), "o", "a capital and a light line stay");
  }
  // A thing and a plain picture have no use for it.
  for (const as of ["thing", "plain", "scene"]) same(hill(paper, { whole: true, full: true }, as), hill(paper, {}, as));
});

test("fried-backing: full: more ink in ground, in hills and in things at night, and none in a row of one's own", () => {
  const paper = 0xf4e4c4, night = 0x14161c, W = " .,:-+=xo%0&8#", weight = (g) => { let k = 0; for (const c of g.ch) k += W.indexOf(String.fromCodePoint(c)); return k; };
  const one = (o, as, c, flat) => { const g = createGrid(40, 20).clear(" ", c, c); return createBacking({ own: true, on: false, flat, ...o }).apply(g, { as }); };
  for (const [as, flat, c] of [["area", paper, 0x78b850], ["area", paper, 0xd8a868], ["area", paper, 0x4898d0], ["area", night, 0x36532a], ["thing", night, 0x2c5a1e], ["thing", night, 0x981418], ["far", paper, 0x8a6a58], ["far", paper, 0xd06848], ["far", night, 0x5a4a40], ["far", night, 0x3a5058], ["far", night, 0xc8a030]])
    assert.ok(weight(one({ full: true }, as, c, flat)) > weight(one({}, as, c, flat)) * 1.15, `${as}, ${c.toString(16)}`);
  // Ground that is hardly there: bare on paper, still a field at night.
  assert.equal(weight(one({ full: true }, "area", 0xf0e2c6, paper)), 0);
  assert.equal(weight(one({ full: true }, "area", 0xfbe6b8, 0xe6f2dc)), 0, "a cream wall");
  // A house front at night in two near shades is one wall: no step of more than a character between them.
  const row0 = one({ full: true, whole: true }, "far", 0x44585e, night), row1 = one({ full: true, whole: true }, "far", 0x4a6066, night), steps = " :+xxoo%%0", mid = (g) => steps.indexOf(String.fromCodePoint(g.ch[10 * 40 + 20]));
  assert.ok(mid(row0) > 0 && mid(row1) >= mid(row0) && mid(row1) - mid(row0) <= 1);
  assert.ok(weight(one({ full: true }, "area", 0x2c3034, night)) > 0);
  // A thing on paper, the plain and the scene, and a row of the game's own, are left alone.
  same(one({ full: true }, "thing", 0x78b850, paper), one({}, "thing", 0x78b850, paper));
  same(one({ full: true }, "plain", 0x5a4a40, night), one({}, "plain", 0x5a4a40, night));
  same(one({ full: true }, "scene", 0x5a4a40, night), one({}, "scene", 0x5a4a40, night));
  for (const as of ["area", "thing", "far"]) same(one({ full: true, ramp: [" ", "a", "b"] }, as, 0x4898d0, night), one({ ramp: [" ", "a", "b"] }, as, 0x4898d0, night));
  // Heard at once.
  const b = createBacking({ own: true, on: false, flat: paper }); assert.deepEqual([b.whole, b.full], [false, false]);
  b.set({ whole: true, full: true }); assert.deepEqual([b.whole, b.full], [true, true]);
  const g = createGrid(40, 20).clear(" ", 0x78b850, 0x78b850); same(b.apply(g, { as: "area" }), one({ whole: true, full: true }, "area", 0x78b850, paper));
});

test("fried-backing: those five change nothing left out, are heard at once when set, and say what they take", () => {
  const flat = 0x14161c, make = () => { const g = createGrid(12, 6).clear(" ", flat, flat); g.fill(2, 1, 8, 4, " ", 0, 0x981418); g.set(0, 0, ".", 0xffffff); return g; };
  const same = (a, b) => { assert.deepEqual(a.ch, b.ch); assert.deepEqual(a.fg, b.fg); };
  const b = createBacking({ own: true, on: false, flat }), plain = make(), later = make(), back = make();
  assert.deepEqual([b.away, b.stars, b.bright, b.vivid, b.pen], [null, false, 0, false, 0]);
  for (const as of ["plain", "scene", "thing", "area", "far"]) { const p = make(), q = make(); createBacking({ own: true, on: false, flat }).apply(p, { as }); createBacking({ own: true, on: false, flat, away: null, stars: false, bright: 0, vivid: false, pen: 0 }).apply(q, { as }); same(p, q); }
  b.apply(plain, { as: "thing" });
  b.set({ bright: 0.35 }).apply(later, { as: "thing" });
  assert.notDeepEqual(later.fg, plain.fg, "not the colour it remembered");
  b.set({ bright: 0 }).apply(back, { as: "thing" });
  same(back, plain);
  assert.throws(() => createBacking({ away: 2 }), /away.*0 to 1/); assert.throws(() => b.set({ pen: "dark" }), /pen.*0 to 1/);
});
