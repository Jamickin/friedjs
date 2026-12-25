import test from "node:test";
import assert from "node:assert/strict";
import { createGrid } from "../addons/fried-grid.js";
import { createMarcher, createCamera, ellipsoid, capsule, box, cylinder, plane, distance, local, pickLit } from "../addons/fried-march.js";
import { createLook } from "../addons/fried-look.js";

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const RAMP = [..." .:-=+*#%@"].map((c) => c.codePointAt(0));
// A glyph that is the tone itself, 0..9, so a test can read the light.
const toneDigit = (c) => (c.emit ? { ch: 0x45, fg: c.emit } : { ch: 0x30 + Math.min(9, Math.round(c.tone * 9)), fg: 0xffffff });
const at = (g, x, y) => String.fromCodePoint(g.ch[y * g.cols + x]);
const surface = (hit) => ({ ramp: RAMP, color: 0xc0c0c0, ...(hit.shape && hit.shape.look) });
const BACK = [plane([0, 0, 1], -1, { id: 900 }), plane([0, 1, 0], -0.5, { id: 901 })];     // a wall at z = -1, a floor at y = -0.5

test("fried-march: how far a point is from each shape, and a point in a shape's own frame", () => {
  const ball = ellipsoid([1, 2, 3], [0.5, 0.5, 0.5]);
  assert.ok(near(distance(ball, 1, 2, 4), 0.5, 1e-9), "a sphere: distance to centre less the radius");
  assert.ok(near(distance(ball, 1, 2, 3.25), -0.25, 1e-9), "inside: negative");
  const egg = ellipsoid([0, 0, 0], [2, 1, 1], { yaw: Math.PI / 2 });
  assert.ok(near(distance(egg, 0, 0, 2), 0, 1e-9) || near(distance(egg, 0, 0, -2), 0, 1e-9), "turned a quarter, its long way lies along z");
  assert.ok(distance(egg, 2, 0, 0) > 0.9, "and not along x");
  const rod = capsule([0, 0, 0], [0, 2, 0], 0.25);
  assert.ok(near(distance(rod, 1, 1, 0), 0.75) && near(distance(rod, 0, 3, 0), 0.75) && near(distance(rod, 0, -1, 0), 0.75), "a capsule: from its axis, or its ends");
  const crate = box([0, 0, 0], [1, 0.5, 0.25]);
  assert.ok(near(distance(crate, 3, 0, 0), 2) && near(distance(crate, 0, 0.75, 0), 0.25) && near(distance(crate, 0, 0, 0), -0.25), "a box: to its nearest face, inside negative");
  const turned = box([0, 0, 0], [1, 0.1, 0.1], { yaw: Math.PI / 2 });
  assert.ok(near(distance(turned, 0, 0, 1.5), 0.5, 1e-9), "a turned box is long along z");
  const lid = box([0, 0, 0], [1, 0.1, 1], { pitch: Math.PI / 2 });
  assert.ok(near(distance(lid, 0, 1.5, 0), 0.5, 1e-9), "tipped up on its hinge, it stands tall");
  const can = cylinder([0, 0, 0], 0.5, 2);
  assert.ok(near(distance(can, 1, 1, 0), 0.5) && near(distance(can, 0, 3, 0), 1) && near(distance(can, 0, -1, 0), 1), "a cylinder: to its side, its top, its bottom");
  const l = local(egg, [0, 0, 2]);
  assert.ok(near(Math.abs(l[0]), 2, 1e-9) && near(l[2], 0, 1e-9), "local undoes the yaw: " + l);
  const w = plane([0, 0, 1], -1);
  assert.deepEqual(w.n, [0, 0, 1]); assert.equal(w.offset, -1);
});

function ballScene(extra = {}) {
  return {
    camera: { pos: [0, 0, 3], look: [0, 0, 0], fov: 40 },
    shapes: [ellipsoid([0, 0, 0], [0.5, 0.5, 0.5], { id: 1 })],
    planes: BACK, surface, ambient: [0.3, 0.3, 0.3], ...extra,
  };
}

test("fried-march: the nearest surface along each ray is what a character shows, whatever order the shapes are listed in", () => {
  const g = createGrid(40, 16), m = createMarcher();
  const r = m.render(g, ballScene());
  assert.equal(r.cells, 640); assert.ok(r.hits > 600, "every ray meets the ball, the wall or the floor");
  const c = 8 * 40 + 20;
  assert.equal(m.ids[c], 1, "the middle shows the ball");
  assert.ok(near(m.depth[c], 2.5, 0.01), "at the distance of its near face: " + m.depth[c]);
  assert.equal(m.ids[0], 900, "a corner shows the wall");
  assert.ok(m.depth[0] > m.depth[c], "and the wall is farther");
  // One ball behind another from the camera: the nearer wins, however they are listed.
  const two = (order) => ballScene({ shapes: order.map((k) => (k === 1 ? ellipsoid([0, 0, 0], [0.5, 0.5, 0.5], { id: 1 }) : ellipsoid([0, 0, -0.6], [0.3, 0.3, 0.3], { id: 2 }))) });
  const a = createGrid(40, 16), b = createGrid(40, 16), ma = createMarcher(), mb = createMarcher();
  ma.render(a, two([1, 2])); mb.render(b, two([2, 1]));
  assert.equal(ma.ids[c], 1); assert.equal(mb.ids[c], 1, "the ball in front hides the one behind it");
  assert.deepEqual([...a.ch], [...b.ch], "the same picture either way");
  // A shape no ray comes near changes nothing.
  const c2 = createGrid(40, 16), mc = createMarcher(), scene = ballScene();
  scene.shapes = [...scene.shapes, box([30, 30, 30], [1, 1, 1])];
  mc.render(c2, scene);
  const plain = createGrid(40, 16); createMarcher().render(plain, ballScene());
  assert.deepEqual([...c2.ch], [...plain.ch]);
});

test("fried-march: outlines where a thing stands in front of something farther off, and nowhere else", () => {
  const g = createGrid(40, 16), m = createMarcher();
  m.render(g, ballScene(), { pick: toneDigit });
  const EDGE = new Set([..."|/\\_‾-"]);
  let edges = 0, inner = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 40; x++) {
    const i = y * 40 + x, ch = at(g, x, y);
    if (m.ids[i] !== 1) { assert.ok(!EDGE.has(ch) || m.ids[i] === 901, `(${x},${y}) is not the ball and is not outlined`); continue; }
    // (On its rim: beside something else that lies well behind it. Where it sits on the floor they touch: no line.)
    const rim = [i - 1, i + 1, i - 40, i + 40].some((j) => j >= 0 && j < 640 && m.ids[j] !== 1 && m.depth[j] - m.depth[i] > 0.1);
    if (rim) { assert.ok(EDGE.has(ch), `(${x},${y}) is on the ball's rim and is outlined, not "${ch}"`); edges++; }
    else { assert.ok(!EDGE.has(ch), `(${x},${y}) is inside the ball`); inner++; }
  }
  assert.ok(edges > 12 && inner > 20, edges + " rim, " + inner + " inside");
  const topRow = [...Array(16).keys()].find((y) => m.ids[y * 40 + 20] === 1);
  assert.equal(at(g, 20, topRow), "‾", "the top of the rim is an overline");
  assert.equal(at(g, 20, topRow - 1), "4", "and the wall above it is plain wall");
  const off = createGrid(40, 16); createMarcher().render(off, ballScene({ outline: false }), { pick: toneDigit });
  assert.ok(![...off.ch].some((cp) => EDGE.has(String.fromCodePoint(cp))), "outline: false draws none");
});

test("fried-march: the side toward a light is brighter; a thing between a light and the floor shades it", () => {
  const g = createGrid(48, 18), m = createMarcher();
  m.render(g, ballScene({ ambient: [0, 0, 0], lights: [{ p: [-2, 0, 1], col: [1, 1, 1], power: 3, r: 4 }], outline: false }), { pick: toneDigit });
  const tone = (x, y) => Number(at(g, x, y));
  assert.ok(tone(19, 9) > tone(28, 9) + 2, `lit side ${tone(19, 9)} against the far side ${tone(28, 9)}`);
  // A light straight above a ball over the floor: right under the ball is darker than as far off to the side.
  const s = createGrid(48, 18), ms = createMarcher();
  ms.render(s, {
    camera: { pos: [0, 2, 2.5], look: [0, -0.5, 0], fov: 50 }, planes: [plane([0, 1, 0], -0.5, { id: 901 })],
    shapes: [ellipsoid([0, 0.2, 0], [0.3, 0.3, 0.3], { id: 1 })], surface, ambient: [0.02, 0.02, 0.02], outline: false,
    lights: [{ p: [0, 1.5, 0], col: [1, 1, 1], power: 2, r: 4, shadows: true }],
  }, { pick: toneDigit });
  const under = ms.project([0, -0.5, 0.45]), aside = ms.project([0.9, -0.5, 0.45]);
  assert.ok(ms.ids[under[1] * 48 + under[0]] === 901 && ms.ids[aside[1] * 48 + aside[0]] === 901, "both on the floor");
  const tu = Number(at(s, under[0], under[1])), ta = Number(at(s, aside[0], aside[1]));
  assert.ok(tu < ta, `in its shadow ${tu}, beside it ${ta}`);
  // The same with the ball made shadowless (a flame): no shadow.
  const f = createGrid(48, 18), mf = createMarcher();
  mf.render(f, {
    camera: { pos: [0, 2, 2.5], look: [0, -0.5, 0], fov: 50 }, planes: [plane([0, 1, 0], -0.5, { id: 901 })],
    shapes: [ellipsoid([0, 0.2, 0], [0.3, 0.3, 0.3], { id: 1, shadow: false })], surface, ambient: [0.02, 0.02, 0.02], outline: false,
    lights: [{ p: [0, 1.5, 0], col: [1, 1, 1], power: 2, r: 4, shadows: true }],
  }, { pick: toneDigit });
  assert.ok(Number(at(f, under[0], under[1])) >= ta - 1, "a shape with shadow: false throws none");
});

test("fried-march: a flat top met where the ray crosses it is the same picture as one marched to", () => {
  const table = box([0, -0.05, 0], [1, 0.05, 0.6], { id: 5 }), stone = ellipsoid([0.1, 0.03, 0.05], [0.08, 0.03, 0.06], { id: 6 });
  const scene = (withTop) => ({
    camera: { pos: [0.5, 0.08, 0.8], look: [0, 0.01, 0], fov: 40 }, shapes: [table, stone], planes: BACK, surface, ambient: [0.4, 0.4, 0.4], outline: false,
    top: withTop ? { shape: table, y: 0, x0: -1, x1: 1, z0: -0.6, z1: 0.6 } : undefined,
  });
  const a = createGrid(60, 20), b = createGrid(60, 20), ma = createMarcher(), mb = createMarcher();
  ma.render(a, scene(true)); mb.render(b, { ...scene(false), shapes: [table, stone] });
  let same = 0, close = 0, n = 0;
  for (let i = 0; i < 1200; i++) { if (!isFinite(ma.depth[i])) continue; n++; if (ma.ids[i] === mb.ids[i]) same++; if (Math.abs(ma.depth[i] - mb.depth[i]) < 0.01 * ma.depth[i] + 0.002) close++; }
  assert.ok(same >= n * 0.98, `what each character shows: ${same} of ${n} agree`);
  assert.ok(close >= n * 0.97, `how far: ${close} of ${n} agree`);
  assert.ok(ma.ids.some((v) => v === 6), "the stone on the table is seen");
});

test("fried-march: a point projects onto the character that shows it; loose glyphs behind something are hidden", () => {
  const g = createGrid(40, 16), m = createMarcher();
  m.render(g, ballScene(), { top: 2, rows: 12 });
  const p = m.project([0, 0, 0.5]);
  assert.ok(p, "in front of the camera");
  assert.ok(p[1] >= 2 && p[1] < 14, "the row is the grid's (the picture starts at row 2)");
  assert.equal(m.ids[(p[1] - 2) * 40 + p[0]], 1, "the ball's near face projects onto the ball");
  assert.equal(m.project([0, 0, 4]), null, "behind the camera: nowhere");
  const drawn = m.loose(g, [{ p: [0, 0, 0.8], ch: "*", color: 0xff0000 }, { p: [0, 0, -0.6], ch: "#", color: 0x00ff00 }]);
  assert.equal(drawn, 1, "the spark in front of the ball is drawn; the one behind it is not");
  const q = m.project([0, 0, 0.8]);
  assert.equal(at(g, q[0], q[1]), "*");
  assert.equal(m.visible(q[0], q[1], 99), false); assert.equal(m.visible(q[0], q[1], 1), true);
  assert.equal(m.visible(-1, 3, 1), false, "off the picture: not visible");
  for (let y = 0; y < 2; y++) for (let x = 0; x < 40; x++) assert.equal(at(g, x, y), " ", "rows above the picture are left alone");
});

test("fried-march: what shines is drawn as bright as it is in the dark; a fixed glyph is lit; the default pick", () => {
  const g = createGrid(40, 16), m = createMarcher();
  const scene = ballScene({ ambient: [0, 0, 0], surface: (hit) => (hit.shape ? { ch: "@", emit: 0xffd27a } : { ramp: RAMP, color: 0x808080 }) });
  m.render(g, scene);
  assert.equal(at(g, 20, 8), "@"); assert.equal(g.fg[8 * 40 + 20], 0xffd27a & 0xfcfcfc, "in its own colour (to the 6 bits kept)");
  assert.equal(at(g, 0, 0), " ", "the unlit wall is dark");
  assert.deepEqual(pickLit({ x: 0, y: 0, tone: 0, light: [0, 0, 0], albedo: 0xffffff, ramp: RAMP, ch: 0, emit: 0, own: 0, fade: 1, grain: 0.5 }).ch, 32, "no light: a blank");
  const lit = pickLit({ x: 0, y: 0, tone: 0.9, light: [2, 2, 2], albedo: 0x808080, ramp: RAMP, ch: 0, emit: 0, own: 0, fade: 1, grain: 0.5 });
  assert.ok(lit.ch !== 32 && (lit.fg & 0xff) > 0x80, "bright: a dense glyph in a bright ink");
  const chalk = pickLit({ x: 0, y: 0, tone: 0.01, light: [0.01, 0.01, 0.01], albedo: 0xffffff, ramp: RAMP, ch: 0x2022, emit: 0, own: 0.35, fade: 1, grain: 0.5 });
  assert.equal(chalk.ch, 0x2022, "a pale mark (own) holds what light there is");
});

test("fried-march: createCamera is render()'s camera both ways: a point lands on the cell whose ray finds it; a cell's sight meets a plane where the point was; farther is smaller", () => {
  const camera = { pos: [0, 0.5, 0.8], look: [0, 0, 0], fov: 40 };
  const cam = createCamera(camera, { cols: 64, rows: 24 });
  const table = { n: [0, 1, 0], offset: 0 };
  for (const p of [[0, 0, 0], [0.2, 0, -0.3], [-0.25, 0, 0.2]]) {
    const s = cam.project(p), q = cam.unproject(s[0], s[1], table);
    assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-9, "on the table and back: " + p + " -> " + q);
  }
  // It agrees with what render() draws, cell for cell.
  const m = createMarcher(), g = createGrid(64, 24), c = [0.15, 0.05, -0.1];
  m.render(g, { camera, shapes: [ellipsoid(c, [0.04, 0.04, 0.04], { id: 7 })], planes: BACK, surface });
  const s = cam.project(c), cell = Math.floor(s[1]) * 64 + Math.floor(s[0]);
  assert.equal(m.ids[cell], 7, "the cell it lands on shows it");
  const mp = m.project(c);
  assert.deepEqual([mp[0], mp[1]], [Math.floor(s[0]), Math.floor(s[1])], "and the marcher's own project says the same cell");
  const r = cam.ray(s[0], s[1]), v = [c[0] - camera.pos[0], c[1] - camera.pos[1], c[2] - camera.pos[2]], l = Math.hypot(...v);
  assert.ok(Math.hypot(r[0] - v[0] / l, r[1] - v[1] / l, r[2] - v[2] / l) < 1e-9, "that cell's ray points straight at it");
  assert.ok(cam.scaleAt([0, 0, -0.5]) < cam.scaleAt([0, 0, 0.3]), "farther is smaller");
  assert.equal(cam.project([0, 0.6, 1.0]), null, "behind the eye: nowhere");
  assert.equal(cam.unproject(32, 23, { n: [0, 1, 0], offset: 5 }), null, "a sight that never meets the plane (a ceiling above the eye, looking down): nowhere");
});

test("fried-march: a camera low over a floor sees it to the horizon, and things on it down to their feet", () => {
  const scene = { camera: { pos: [0, 0.1, 1.2], look: [0, 0.05, 0], fov: 40 }, planes: [plane([0, 1, 0], 0, { id: 7 })], shapes: [cylinder([0, 0, 0], 0.05, 0.2, { id: 8 })], surface };
  const g = createGrid(70, 16), m = createMarcher();
  m.render(g, scene);
  const cam = createCamera(scene.camera, { cols: 70, rows: 16 });
  for (let y = 0; y < 16; y++) for (const x of [2, 60]) {
    const hit = cam.unproject(x + 0.5, y + 0.5, { n: [0, 1, 0], offset: 0 }), far = hit ? Math.hypot(hit[0], hit[1] - 0.1, hit[2] - 1.2) : Infinity;
    if (far < 100) { assert.equal(m.ids[y * 70 + x], 7, `row ${y}: the floor, ${far.toFixed(1)} away`); assert.ok(Math.abs(m.depth[y * 70 + x] - far) < far * 0.03 + 0.03); }
    else assert.equal(m.ids[y * 70 + x], 0, "row " + y + ": sky");
  }
  const post = []; for (let y = 0; y < 16; y++) if (m.ids[y * 70 + 35] === 8) post.push(y);
  assert.equal(post.length, post[post.length - 1] - post[0] + 1, "the post is whole");
  assert.equal(m.ids[(post[post.length - 1] + 1) * 70 + 35], 7, "and stands on the floor");
});

test("fried-march: fried-look's ramps, a string ramp, and colours on the shapes themselves", () => {
  const draw = (over) => { const g = createGrid(40, 16); createMarcher().render(g, { ...ballScene({ lights: [{ p: [1, 2, 3], power: 2, r: 4 }] }), ...over }); return g; };
  const codes = draw({ surface: () => ({ ramp: RAMP, color: 0xffffff }) });
  assert.deepEqual([...draw({ surface: () => ({ ramp: RAMP.map((c) => String.fromCodePoint(c)), color: 0xffffff }) }).ch], [...codes.ch], "a list of strings, as RAMPS holds");
  assert.deepEqual([...draw({ surface: () => ({ ramp: " .:-=+*#%@", color: 0xffffff }) }).ch], [...codes.ch], "a string");
  const own = { ramp: " .:-=+*#%@", color: 0xffffff };
  const g = draw({ surface: undefined, shapes: [ellipsoid([0, 0, 0], [0.5, 0.5, 0.5], own)], planes: BACK.map((p) => ({ ...p, ...own })) });
  assert.deepEqual([...g.ch], [...codes.ch], "with no surface, what is on the shapes");
});

test("fried-march: names for ids are told apart; a light with only a place is a light; a colour may be 0xRRGGBB", () => {
  const g = createGrid(40, 16), m = createMarcher();
  m.render(g, ballScene({ shapes: [ellipsoid([-0.25, 0, 0], [0.4, 0.4, 0.4], { id: "a" }), ellipsoid([0.3, 0, -0.8], [0.4, 0.4, 0.4], { id: "b" })] }));
  const names = new Set([...m.ids].filter((v) => v > 1000));
  assert.equal(names.size, 2, "two names, two things");
  const lit = (light) => { const h = createGrid(40, 16); createMarcher().render(h, ballScene({ ambient: [0, 0, 0], lights: [light] }), { pick: toneDigit }); return h; };
  assert.deepEqual([...lit({ p: [1, 2, 3] }).ch], [...lit({ p: [1, 2, 3], col: [1, 1, 1], power: 1, r: 1 }).ch]);
  assert.ok([...lit({ p: [1, 2, 3], power: 5, r: 3 }).ch].some((c) => c > 0x33), "and it lights");
  assert.deepEqual([...lit({ p: [1, 2, 3], col: 0xff0000, power: 3 }).ch], [...lit({ p: [1, 2, 3], col: [1, 0, 0], power: 3 }).ch]);
  assert.throws(() => lit({ x: 1, y: 2, z: 3 }), /light 0 needs p: \[x, y, z\]/);
  assert.throws(() => createMarcher().render(g, { shapes: [] }), /needs camera/);
});

test("fried-march: a plane whose normal is not of length 1 is the same plane", () => {
  const a = createGrid(40, 16), b = createGrid(40, 16);
  createMarcher().render(a, ballScene({ planes: [plane([0, 3, 4], -2)] })); createMarcher().render(b, ballScene({ planes: [plane([0, 0.6, 0.8], -0.4)] }));
  assert.deepEqual([...a.ch], [...b.ch]);
});

test("fried-march: in one of fried's looks, on its ground", () => {
  const g = createGrid(40, 16), look = createLook("colour");
  createMarcher().render(g, ballScene({ lights: [{ p: [1, 2, 3], power: 2, r: 4 }] }), { look });
  assert.ok(g.bg.every((c) => c === look.ground));
  assert.ok([...g.ch].filter((c) => c !== 32).length > 500, "on paper nothing is left bare");
});

test("fried-march: a scene too far away for its rays says so, once", () => {
  const real = console.warn, said = []; console.warn = (m) => said.push(m);
  try {
    const far = ballScene({ camera: { pos: [0, 0, 400], look: [0, 0, 0] }, planes: [] }), m = createMarcher(), g = createGrid(20, 8);
    m.render(g, far); m.render(g, far);
  } finally { console.warn = real; }
  assert.equal(said.length, 1); assert.match(said[0], /maxT/);
});
