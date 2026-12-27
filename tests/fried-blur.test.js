import test from "node:test";
import assert from "node:assert/strict";
import { createBlur, STREAKS } from "../addons/fried-blur.js";
import { createGrid, countDirty } from "../addons/fried-grid.js";
import { createLook } from "../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp, SPEEDS } from "../examples/speed-blur/app.js";
import { createScene } from "../examples/speed-blur/scene.js";

const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
const flat = (x0, z0, x1, z1, y = 0) => quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
function box(x0, y0, z0, x1, y1, z1) {
  const c = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0], out = [];
  for (const [a, b, d, e] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) out.push(...quad(c(a), c(b), c(d), c(e)));
  return out;
}
// Straight down on a floor 40 up: a character is about half a unit wide and one tall, the top of the picture is -z.
const DOWN = { pos: [0, 40, 0], look: [0, 0, 0], fov: 40 }, COLS = 50, ROWS = 28;
const lit = { sun: { dir: [0, -1, 0], power: 0.6 }, ambient: [0.1, 0.1, 0.1] };
function draw(meshes, blur, { camera = DOWN, look = null, cols = COLS, rows = ROWS, grain = () => 0.5, ...scene } = {}) {
  const grid = createGrid(cols, rows).clear(" ", 0, look ? look.ground : 0), r = createMeshRenderer();
  r.render(grid, { camera, meshes, ...lit, ...scene, ...(blur ? { blur } : {}) }, { aspect: 2, grain, ...(look ? { look } : {}) });
  return Object.assign(grid, { depth: r.depth, ids: r.ids });
}
const FLOOR = { mesh: createMesh(flat(-60, -60, 60, 60)), color: 0x808080, id: 1 };
const red = (c) => ((c >> 16) & 255) - (c & 255);
// The lengths the smears came out at, read off the blur as fried-mesh uses it.
const spied = (settings) => { const b = createBlur(settings), was = b.spread; b.spread = (pic) => { const r = was(pic); b.long = r ? Uint8Array.from(pic.long) : new Uint8Array(pic.W * pic.H); return r; }; return b; };

test("fried-mesh without blur draws what 0.45.0 drew, to the last character", () => {
  const h = (g) => { let v = 2166136261; for (const a of [g.ch, g.fg, g.bg]) for (let i = 0; i < a.length; i++) v = Math.imul(v ^ a[i], 16777619) >>> 0; return v.toString(16); };
  const things = [FLOOR, { mesh: createMesh(box(-6, 0, -6, 2, 5, 3)), color: 0xc05030, id: "house" }, { mesh: createMesh(box(4, 0, 0, 5, 9, 1)), color: 0xffe080, emit: true }, { mesh: createMesh(box(7, 0, -8, 12, 2, -3)), ramp: [" ", ".", "x"] }];
  const camera = { pos: [-14, 18, 26], look: [0, 1, 0], fov: 45 }, lights = [{ p: [3, 7, 6], col: 0xffc080, power: 2, r: 9 }], own = { grain: undefined };
  const got = [h(draw(things, null, { camera, lights, ...own })), h(draw(things, null, { camera, look: createLook("scratch"), ...own })), h(draw(things, null, { camera, look: createLook("colour"), outline: false, ...own })), h(draw(things, null, { camera, creases: 0, cols: 90, rows: 40, ...own }))];
  assert.deepEqual(got, ["73decd61", "a5976304", "d4d0fb2c", "86457422"]);
});

test("fried-blur: off, at amount 0, standing still or creeping, nothing at all changes", () => {
  const things = [FLOOR, { mesh: createMesh(box(-6, 0, -6, 2, 5, 3)), color: 0xc05030 }, { mesh: createMesh(box(4, 0, 0, 5, 9, 1)), color: 0xffe080, emit: { ch: "o" } }], camera = { pos: [-14, 18, 26], look: [0, 1, 0], fov: 45 };
  for (const look of [null, createLook("scratch"), createLook("colour")]) {
    const o = { camera, look, grain: undefined }, plain = draw(things, null, o);
    for (const [name, blur] of Object.entries({ off: createBlur({ on: false, way: [0, 0, -9] }), none: createBlur({ amount: 0, way: [0, 0, -9] }), still: createBlur(), creeping: createBlur({ way: [0, 0, -0.3] }), short: createBlur({ most: 1, way: [0, 0, -9] }) })) {
      assert.equal(countDirty(plain, draw(things, blur, o)), 0, `${name}, ${look?.id}`);
      assert.equal(blur.count, 0);
    }
    const fast = createBlur({ way: [0, 0, -4] });
    assert.ok(countDirty(plain, draw(things, fast, o)) > 200 && fast.count > 200, "and at speed it does");
  }
});

test("fried-blur: what lies along the way stays, what lies across it runs together", () => {
  // Bars a unit and a half wide, once along z and once along x.
  const bars = (along) => { const t = []; for (let k = -30; k < 30; k += 3) t.push(...(along ? flat(k, -60, k + 1.5, 60, 0.05) : flat(-60, k, 60, k + 1.5, 0.05))); return { mesh: createMesh(t), color: 0xff2000, id: 2 }; };
  const spread = (g) => { let lo = 255, hi = 0; for (let y = 8; y < ROWS - 8; y++) for (let x = 10; x < COLS - 10; x++) { const v = red(g.fg[y * COLS + x]); if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
  const o = { outline: false }, blur = createBlur({ way: [0, 0, -7] });
  const [a0, a1, b0, b1] = [draw([FLOOR, bars(true)], null, o), draw([FLOOR, bars(true)], blur, o), draw([FLOOR, bars(false)], null, o), draw([FLOOR, bars(false)], blur, o)].map(spread);
  assert.equal(a1, a0, "bars along the way are as they were");
  assert.ok(b1 < b0 * 0.45, `bars across it: ${b0} before, ${b1} after`);
  // The same for lines: a kerb along the way is a line still, one across it is gone.
  const kerb = (g, ch) => [...g.ch].filter((c) => ch.includes(String.fromCodePoint(c))).length;
  const long = { mesh: createMesh(box(3, 0, -60, 4, 3, 60)), color: 0xffffff }, cross = { mesh: createMesh(box(-60, 0, 2, 60, 3, 3)), color: 0xffffff }, quick = createBlur({ way: [0, 0, -7], streaks: 0 });
  assert.ok(kerb(draw([FLOOR, long], quick), "|") >= kerb(draw([FLOOR, long], null), "|") * 0.8);
  assert.ok(kerb(draw([FLOOR, cross], null), "_‾-") > 40);
  assert.equal(kerb(draw([FLOOR, cross], quick), "_‾"), 0);
});

test("fried-blur: strokes lie along the way, whichever way that is, and only when asked for", () => {
  const texture = (x, y) => (Math.imul(x * 31 + y * 17, 0x9e3779b1) >>> 0) / 4294967296;
  for (const [way, stroke] of [[[0, 0, -8], "|"], [[4, 0, 0], "-"], [[-3, 0, -3], "\\"], [[3, 0, -3], "/"]]) {
    const g = draw([FLOOR], createBlur({ way, streaks: 5, grit: 1 }), { grain: texture }), seen = new Map();
    for (const c of g.ch) seen.set(c, (seen.get(c) || 0) + 1);
    const count = (list) => list.reduce((n, c) => n + (seen.get(c.codePointAt(0)) || 0), 0);
    const strokes = { "|": ["|", "¦", "‖"], "-": ["~", "≡"], "/": ["/"], "\\": ["\\"] };
    assert.ok(count(strokes[stroke]) > g.n * (stroke === "-" ? 0.02 : 0.2), `${way}: ${gridText(g)}`);
    for (const other in strokes) if (other !== stroke) assert.equal(count(strokes[other]), 0, `${way} has no ${other}`);
    const own = draw([FLOOR], createBlur({ way }), { grain: texture, outline: false });
    assert.ok([...own.ch].every((c) => " .:-=+*#%@".includes(String.fromCodePoint(c))), "unasked, it keeps the thing's own glyphs");
  }
  for (const ramp of Object.values(STREAKS)) assert.ok(ramp[0] === " " && ramp.every((c) => [...c].length === 1));
});

test("fried-blur: near things run further than far ones, never past `most`, and a whole character at a time", () => {
  const table = { mesh: createMesh(flat(-60, -60, 0, 60, 20)), color: 0x808080 };          // the left half lies 20 nearer
  const at = (g, x) => g[14 * COLS + x];
  let blur = spied({ way: [0, 0, -4] }); draw([FLOOR, table], blur);
  const far = at(blur.long, 40), near = at(blur.long, 8);
  assert.ok(near === far * 2 && far >= 3, `${near} and ${far}`);
  blur = spied({ way: [0, 0, -40], most: 9 }); draw([FLOOR, table], blur);
  assert.equal(at(blur.long, 40), 9);
  let last = 0;
  for (let v = 0; v <= 8; v += 0.05) { blur = spied({ way: [0, 0, -v] }); draw([FLOOR], blur); const l = at(blur.long, 25); assert.ok(l === last || (l > last && l - last <= 2), `${last} to ${l}`); last = l; }
  // amount is a plain times.
  const a = spied({ way: [0, 0, -2], amount: 2 }), b = spied({ way: [0, 0, -4] }); draw([FLOOR], a); draw([FLOOR], b);
  assert.deepEqual(a.long, b.long);
});

test("fried-blur: a thing left out stays as it was, and leaves nothing of itself around it", () => {
  const car = { mesh: createMesh(box(-3, 0, -4, 3, 3, 4)), color: 0xff0000, id: 7 }, blur = createBlur({ way: [0, 0, -8] });
  const plain = draw([FLOOR, car], null), left = draw([FLOOR, { ...car, blur: false }], blur), smeared = draw([FLOOR, car], blur), empty = draw([FLOOR], blur);
  let outside = 0, tail = 0;
  for (let i = 0; i < plain.n; i++) {
    if (plain.ids[i] === 7) { assert.ok(left.ch[i] === plain.ch[i] && left.fg[i] === plain.fg[i]); continue; }
    outside++;
    assert.ok(red(left.fg[i]) <= 0, "no red on the ground");
    // (And no hole: the ground round it is the ground that would be there without it.)
    assert.ok(left.ch[i] === empty.ch[i] || Math.abs((i % COLS) - 25) < 9);
    if (red(smeared.fg[i]) > 8) tail++;
  }
  assert.ok(outside > 900 && tail > 20, "not left out, it does smear over the ground");
});

test("fried-blur: half for one thing, and a thing's own way", () => {
  const car = { mesh: createMesh(box(-6, 0, -8, 6, 1, 8)), color: 0xff0000, id: 7 }, mid = 14 * COLS + 25;
  const long = (extra) => { const b = spied({ way: [0, 0, -6] }); draw([FLOOR, { ...car, ...extra }], b); return b.long[mid]; };
  const full = long({});
  assert.ok(Math.abs(long({ blur: 0.5 }) - full / 2) <= 0.5);
  assert.equal(long({ way: [0, 0, -6] }), 0, "going the same way as fast: it stands still on the screen");
  assert.ok(Math.abs(long({ way: [0, 0, 4] }) - (full * 10) / 6) <= 1, "coming the other way: longer");
});

test("fried-blur: `sides` keeps the way ahead sharp, `share` is a rule of your own", () => {
  const rows = (settings) => { const b = spied({ way: [0, 0, -8], ...settings }); draw([FLOOR], b); return [...b.long.slice(14 * COLS, 15 * COLS)]; };
  const r = rows({ sides: [3, 10] }), all = rows({});
  assert.ok(r.slice(21, 29).every((v) => v === 0), r.join(" "));
  assert.equal(r[1], all[1]);
  for (let x = 1; x < 25; x++) assert.ok(r[x] <= r[x - 1], "less and less towards the middle");
  const s = rows({ share: (p) => (p[0] > 0 ? 1 : 0) });
  assert.ok(s.slice(0, 25).every((v) => v === 0) && s.slice(25).every((v) => v > 0));
  assert.deepEqual(rows({ share: () => NaN }), Array(COLS).fill(0));
});

test("fried-blur: a near thing smears over what is behind it, and over nothing", () => {
  // Looking level along -z at a post, going sideways.
  const camera = { pos: [0, 2, 20], look: [0, 2, 0], fov: 40 }, post = { mesh: createMesh(box(-1, -3, 9, 1, 8, 10)), color: 0xff0000 }, blur = createBlur({ way: [1.4, 0, 0] });
  const wall = { mesh: createMesh(quad([-60, -40, -20], [60, -40, -20], [60, 40, -20], [-60, 40, -20])), color: 0x0040ff };
  const wide = (g, y = 14) => { let k = 0; for (let x = 0; x < COLS; x++) if (g.ch[y * COLS + x] !== 32 && red(g.fg[y * COLS + x]) > 0) k++; return k; };
  const before = wide(draw([post], null, { camera }));
  assert.ok(wide(draw([post], blur, { camera })) > before + 2, "over the empty sky");
  assert.ok(wide(draw([wall, post], blur, { camera })) >= before, "over the wall");
  const g = draw([post], blur, { camera });
  assert.ok(g.ch[14 * COLS + 2] === 32 && g.ch[14 * COLS + 47] === 32, "far from it the sky is empty");
});

test("fried-blur: lamps leave a trail of their own light, on every look", () => {
  const lamp = { mesh: createMesh(box(-0.6, 0, -0.6, 0.6, 1, 0.6)), color: 0xffe000, emit: { ch: "o" } };
  for (const id of ["scratch", "phosphor", "woodcut", "colour"]) {
    const look = createLook(id), blur = createBlur({ way: [0, 0, -7] }), a = draw([FLOOR, lamp], null, { look }), b = draw([FLOOR, lamp], blur, { look }), c = draw([FLOOR], blur, { look });
    const rows = (g, from) => new Set([...Array(g.n).keys()].filter((i) => g.fg[i] !== from.fg[i] || g.ch[i] !== from.ch[i]).map((i) => Math.floor(i / COLS))).size;
    assert.ok(rows(b, c) > rows(a, draw([FLOOR], null, { look })) + 2, id);
    assert.ok([...b.bg].every((v) => v === look.ground));
  }
});

test("fried-blur: a camera that moves in whole steps, some frames none, makes no flicker", () => {
  // Grain that lies on the ground. The game gives the speed; the camera stands on the nearest whole character.
  const grain = (x, y, p) => { let h = Math.imul(Math.floor(p[0] * 2) * 31 + Math.floor(p[2]) * 1009, 0x9e3779b1); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  const one = (2 * 40 * Math.tan((20 * Math.PI) / 180)) / ROWS, r = createMeshRenderer(), blur = createBlur({ way: [0, 0, -7] }), slow = createBlur({ way: [0, 0, -0.2] });
  const run = (b, speed) => { let was = null, stood = 0, changed = 0, at = NaN; for (let f = 0; f < 60; f++) { const z = -Math.round((f * speed) / 60 / one) * one, g = createGrid(COLS, ROWS); r.render(g, { camera: { pos: [0, 40, z], look: [0, 0, z], fov: 40 }, meshes: [FLOOR], ...lit, ...(b ? { blur: b } : {}) }, { aspect: 2, grain }); if (was) { const d = countDirty(was, g); if (z === at) stood += d; else changed += d; } was = g; at = z; } return { stood, changed }; };
  const fast = run(blur, 20), sharp = run(null, 20);
  assert.equal(fast.stood, 0, "on a frame with no step nothing changes");
  assert.ok(fast.changed > 0 && sharp.changed > 0);
  assert.deepEqual(run(slow, 1), run(null, 1), "at walking pace it is the sharp picture");
});

test("fried-blur: the same scene twice is the same picture; one blur serves grids of any size", () => {
  const blur = createBlur({ way: [2, 0, -6] }), things = [FLOOR, { mesh: createMesh(box(-6, 0, -6, 2, 5, 3)), color: 0xc05030 }];
  const a = draw(things, blur), small = draw(things, blur, { cols: 20, rows: 9 }), b = draw(things, blur);
  assert.equal(countDirty(a, b), 0);
  assert.equal(small.n, 180);
  assert.equal(draw([], blur).ch.every((c) => c === 32), true, "an empty scene");
  assert.equal(draw([FLOOR], blur, { rows: 0 }).n, 0);
});

test("fried-blur: set takes its settings and nothing else, and what is no blur is said", () => {
  const blur = createBlur({ amount: 2, sides: [1, 2] });
  assert.equal(blur.set({ amount: undefined, streaks: 3, count: 9, spread: 1 }), blur);
  assert.deepEqual([blur.amount, blur.streaks, blur.count, typeof blur.spread], [2, 3, 0, "function"]);
  assert.equal(blur.set({ sides: null }).sides, null);
  assert.throws(() => draw([FLOOR], { on: true, way: [0, 0, 1] }), /createBlur\(\)/);
});

test("fried-mesh: grain and pick are told where in the scene a character lies", () => {
  const seen = [], grid = createGrid(COLS, ROWS), blur = createBlur({ way: [0, 0, -6] });
  for (const b of [undefined, blur]) {
    seen.length = 0;
    createMeshRenderer().render(grid, { camera: DOWN, meshes: [FLOOR], blur: b }, { aspect: 2, grain: (x, y, p) => { assert.ok(Math.abs(p[1]) < 1e-4); return 0.5; }, pick: (c) => { if (c.x === 30 && c.y === 10) seen.push(c.p); return { ch: "x", fg: 1 }; } });
    assert.equal(seen.length, 1);
    assert.ok(Math.abs(seen[0][1]) < 1e-4 && Math.abs(seen[0][0] - 2.86) < 0.01 && Math.abs(seen[0][2] + 3.64) < 0.01);
  }
});

// ---- the page (examples/speed-blur), run whole on canvases that aren't there

function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), over = make();
  let ms = 0;
  const app = createApp({ canvas, over, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make }, ...options });
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < s * 20; i++) app.loop.tick((ms += 50)); };
  const press = (name) => { const p = findText(app.hud, name); assert.ok(p, `"${name}" is on the screen:\n${gridText(app.hud)}`); const r = over.getBoundingClientRect(); mouse.click([r.left + ((p.x + 1.5) * r.width) / app.hud.cols, r.top + ((p.y + 0.5) * r.height) / app.hud.rows]); run(0.1); };
  return { app, over, run, press };
}

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360]]) test(`speed-blur page at ${w} x ${h}: every button works, and all of it fits`, () => {
  const { app, over, run, press } = page(w, h), { scene } = app;
  run(1);
  assert.ok(parseFloat(over.style.width) <= w && parseFloat(over.style.height) <= h, "nothing wider or taller than the screen");
  assert.ok(scene.blur.on && scene.blur.count > 200, "it starts blurred");
  const shown = () => gridText(app.hud);
  for (const word of ["soft", "less", "more", "behind", "slower", "faster", "90 km/h"]) assert.ok(shown().includes(word), word);
  const much = scene.blur.count;
  press("more"); press("more"); assert.equal(scene.blur.amount, 2); press("more"); assert.equal(scene.blur.amount, 2);
  run(0.2); assert.ok(scene.blur.count > much);
  press("less"); assert.equal(scene.blur.amount, 1.5);
  press("less"); assert.equal(scene.blur.amount, 1);
  press("behind"); assert.equal(app.view, "behind"); run(0.2); assert.ok(scene.blur.count > 0);
  press("above"); assert.equal(app.view, "above");
  const before = scene.far; run(1); assert.ok(Math.abs(scene.far - before - 25) < 2, "25 metres a second");
  for (const _ of SPEEDS) press("slower");
  assert.equal(app.speed, SPEEDS[0]); run(0.2); assert.equal(scene.blur.count, 0, "at 5 km/h it is sharp");
  for (const _ of SPEEDS) press("faster");
  assert.equal(app.speed, SPEEDS.at(-1));
  // The first button goes round: a soft blur, one in strokes, none. (The words at the top name it too: the button is the last one.)
  const next = () => { const lines = shown().split("\n"), y = lines.findLastIndex((l) => l.includes("less")); app.gui.tap(4, y); run(0.1); };
  next(); assert.ok(scene.blur.on && scene.blur.streaks > 0 && shown().includes("strokes"));
  next(); assert.equal(scene.blur.on, false); assert.ok(shown().includes("no blur")); run(0.2);
  next(); assert.ok(scene.blur.on && scene.blur.streaks === 0 && shown().includes("soft"));
});

test("speed-blur page: with motion turned down it waits for a tap", () => {
  const { app, run, press } = page(360, 740, { still: true });
  run(1); assert.equal(app.scene.far, 40); assert.ok(gridText(app.hud).includes("Tap a button"));
  press("slower"); run(1); assert.ok(app.scene.far > 45);
});

test("speed-blur scene: the player's own car is as sharp with blur as without", () => {
  const a = createScene(), b = createScene(), ga = createGrid(76, 64), gb = createGrid(76, 64);
  a.speed = b.speed = 30; a.blur.on = false;
  for (const view of ["above", "behind"]) {
    a.draw(ga, { view }); b.draw(gb, { view });
    let own = 0, other = 0;
    for (let i = 0; i < ga.n; i++) { const same = ga.ch[i] === gb.ch[i] && ga.fg[i] === gb.fg[i]; if (b.mesh.ids[i] === 9) { own++; assert.ok(same); } else if (!same) other++; }
    assert.ok(own > 10 && other > 300, `${view}: ${own}, ${other}`);
  }
});
