import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createGrid } from "../addons/fried-grid.js";
import { createCamera } from "../addons/fried-march.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createFar, sorted, veil } from "../addons/fried-far.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp, FINE, REACH, SPEEDS } from "../examples/far-road/app.js";
import { createScene } from "../examples/far-road/scene.js";
import { box, buildRoad, LONG, spot } from "../examples/far-road/road.js";

const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], at = (t, x, y, z) => t.map((v, i) => v + [x, y, z][i % 3]);
const SIZE = { cols: 120, rows: 40, aspect: 2 }, camera = { pos: [0, 4, 0], look: [10, 3, 0], fov: 60 }, eye = createCamera(camera, SIZE);
const draw = (meshes, cam = camera, r = createMeshRenderer()) => { const g = createGrid(SIZE.cols, SIZE.rows).clear(" ", 0, 0x070605); r.render(g, { camera: cam, meshes }, { aspect: 2 }); return { g, r }; };
const apart = (a, b) => { let n = 0; for (let i = 0; i < a.n; i++) if (a.ch[i] !== b.ch[i] || a.fg[i] !== b.fg[i]) n++; return n; };
// How wide a character is, in scene units, at a distance.
const unit = (d) => d / eye.focal;

test("fried-far: a floor of many squares is one face, also on a slope, and one with a step in it stays apart", () => {
  const floor = (h) => { const t = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) t.push(...quad([i * 5, h(i * 5, j * 5), j * 5], [i * 5 + 5, h(i * 5 + 5, j * 5), j * 5], [i * 5 + 5, h(i * 5 + 5, j * 5 + 5), j * 5 + 5], [i * 5, h(i * 5, j * 5 + 5), j * 5 + 5])); return createMesh(t); };
  for (const h of [() => 0, (x, z) => x * 0.1 - z * 0.05]) {
    const s = sorted(floor(h));
    assert.equal(s.mesh.triangles, 2); assert.ok(Math.abs(s.faces[0].size - 40 * 30) < 20, "as big as all of them: " + s.faces[0].size);
    for (let i = 0; i < 3; i++) { assert.ok(Math.abs(s.mesh.min[i] - floor(h).min[i]) < 1e-4); assert.ok(Math.abs(s.mesh.max[i] - floor(h).max[i]) < 1e-4); }
  }
  assert.ok(sorted(floor((x) => (x > 20 ? 1 : 0))).mesh.triangles > 2, "a bank between two levels is not smoothed away");
  const bent = sorted(floor((x) => 0.002 * x * x));
  for (const f of bent.faces) for (const p of f.q) assert.ok(Math.abs(p[1] - 0.002 * p[0] * p[0]) < 1e-4, "corners stay on the ground");
});

test("fried-far: faces come biggest first, none is lost, and a box is whole", () => {
  const s = sorted(createMesh([...box(1, 1, 1), ...at(box(6, 3, 4), 9, 0, 0), 0, 9, 0, 1, 9, 0, 0, 9, 1]));
  assert.equal(s.mesh.triangles, 25); assert.equal(s.over(0), 25); assert.equal(s.over(1e9), 0); assert.equal(s.over(10), 12, "the big box");
  for (let i = 1; i < s.faces.length; i++) assert.ok(s.faces[i].size <= s.faces[i - 1].size);
});

test("fried-far: near, and with it turned off, the picture is the one drawn without it, character for character", () => {
  const tiles = buildRoad(400), all = tiles.flatMap((t) => t.meshes), cam = { pos: spot(120, -1.8, 4.5), look: spot(130, -1.8, 3), fov: 60 }, e = createCamera(cam, SIZE), plain = draw(all, cam);
  const far = createFar(tiles, { on: false });
  assert.equal(apart(plain.g, draw(far.view(e), cam).g), 0, "off: only what is out of sight is left out"); assert.ok(far.stats.pieces < tiles.length);
  far.set({ on: true }); far.ready();
  const { g, r } = draw(far.view(e), cam); let near = 0;
  for (let i = 0; i < g.n; i++) if (plain.r.depth[i] < 60 * 0.25 && (g.ch[i] !== plain.g.ch[i] || g.fg[i] !== plain.g.fg[i])) near++;
  assert.equal(near, 0); assert.ok(r.depth.length === g.n);
});

test("fried-far: far off a thing is what is left of it, and what is to be kept shows at any distance", () => {
  const house = createMesh([...box(10, 6, 8), ...at(box(0.4, 0.4, 0.4), 0, 6, 0)]), lamp = createMesh(at(box(0.5, 0.35, 0.9), 0, 5, 0));
  const far = createFar([]), h = far.piece([{ mesh: house }]);
  far.of(h, 0, 1); assert.equal(far.of(h, 100, eye.focal)[0].mesh.triangles, 24, "until it is ready it shows whole");
  const seen = (keep) => { const f = createFar([{ meshes: [{ mesh: createMesh([0, -99, 0, 1, -99, 0, 0, -99, 1]) }] }]), p = f.piece([{ mesh: lamp, keep, emit: { ch: "o" } }]); let most = 0, gone = 0, n = 0; f.of(p, 1e4, eye.focal); f.view(eye); for (let d = 40; d < 3000; d *= 1.013) { const placed = f.of(p, d, eye.focal).map((e) => ({ ...e, mesh: createMesh(at([...e.mesh.positions.subarray(0, e.mesh.triangles * 9)], d, 0, d / 9)) })), { g } = draw(placed); let c = 0; for (const v of g.ch) if (v === 111) c++; if (!c) gone++; if (d > 200 && c > most) most = c; n++; } return { gone: gone / n, most }; };
  const kept = seen(true), left = seen(false);
  assert.equal(kept.gone, 0, "a lamp never goes out"); assert.ok(kept.most <= 6, "nor becomes a blot: " + kept.most); assert.ok(left.gone > 0.5, "where without `keep` it shows only by chance");
});

test("fried-far: a piece that has taken a step stays with it until it is a good way back", () => {
  const far = createFar([]), p = far.piece([{ mesh: createMesh(box(5, 5, 5)) }]), step = (u) => { far.of(p, u * 100, 100); return p.step; };
  const edge = far.settings.from / 4 * far.settings.times ** 3;
  assert.equal(step(edge * 0.99), 3); assert.equal(step(edge * 1.01), 4); for (let k = 0; k < 20; k++) assert.equal(step(edge * (k % 2 ? 1.02 : 0.9)), 4, "back and forth over the edge changes nothing");
  assert.equal(step(edge * 0.84), 3); assert.equal(step(edge * 0.99), 3); assert.equal(step(0), 0); assert.equal(step(1e5), step(1e5));
});

test("fried-far: with the camera still nothing changes, and driving, the steps alone change next to nothing", () => {
  const tiles = buildRoad(1600), a = createFar(tiles), b = createFar(tiles); a.ready(); b.ready();
  const cam = (s) => ({ pos: spot(s, -1.8, 4.5), look: spot(s + 10, -1.8, 2.8), fov: 60 }), look = (s) => createCamera(cam(s), SIZE), r = createMeshRenderer();
  const one = draw(a.view(look(300)), cam(300), r).g; for (let k = 0; k < 3; k++) assert.equal(apart(one, draw(a.view(look(300)), cam(300), r).g), 0);
  let sum = 0, most = 0; const n = 60;
  for (let f = 0; f < n; f++) { const s = 300 + f * 1.02; b.view(look(s)); const was = b.view(look(s), {}).slice(), now = draw(b.view(look(s + 1.02)), cam(s + 1.02), r).g, held = draw(was, cam(s + 1.02), r).g; let d = 0; for (let i = 0; i < now.n; i++) if (now.ch[i] !== held.ch[i] && r.depth[i] > 1) d++; sum += d; most = Math.max(most, d); }
  assert.ok(sum / n < 6, `${sum / n} of ${SIZE.cols * SIZE.rows} characters a picture, tiles that come into view counted in`); assert.ok(most < 60, "never many at once: " + most);
});

test("fried-far: 2,000 m costs less than twice the triangles of 300 m, where drawn whole it is six times", () => {
  const tiles = buildRoad(2600), far = createFar(tiles); far.ready();
  const cam = { pos: spot(100, -1.8, 4.5), look: spot(110, -1.8, 2.8), fov: 60 }, e = createCamera(cam, SIZE), count = (reach, on) => { far.set({ on }); far.view(e, { reach }); return far.stats.triangles; };
  assert.ok(count(2000, true) < 2.2 * count(300, true), `${count(300, true)} and ${count(2000, true)}`); assert.ok(count(2000, false) > 5 * count(300, false));
});

test("fried-far: pieces are got ready a few in each picture, never all in one", () => {
  let t = 0; const far = createFar(buildRoad(1200), { now: () => (t += 0.5), budget: 1.5 }), e = createCamera({ pos: spot(0, 0, 5), look: spot(10, 0, 4), fov: 60 }, SIZE);
  far.view(e); let was = far.stats.waiting; assert.ok(was > 20);
  assert.equal(createFar(buildRoad(300)).ready(), 0, "or all of them, when asked"); const some = far.ready(3); assert.ok(some > was - 20 && some > 0, "or for a while"); far.view(e); was = far.stats.waiting;
  while (far.stats.waiting) { far.view(e); assert.ok(was - far.stats.waiting <= 4 && far.stats.waiting < was, "a few, and always one"); was = far.stats.waiting; }
});

test("fried-far: what is out of sight is told from what is in it", () => {
  const far = createFar([]), [ahead, behind, left, over] = [[50, 4, 0], [-50, 4, 0], [10, 4, -60], [10, 90, 0]];
  assert.ok(far.sees(eye, ahead, 1)); assert.ok(!far.sees(eye, behind, 1)); assert.ok(far.sees(eye, behind, 60)); assert.ok(!far.sees(eye, left, 2)); assert.ok(!far.sees(eye, over, 2)); assert.ok(!far.sees(eye, ahead, 1, 40)); assert.ok(far.sees(eye, ahead, 12, 40));
  // Nothing that would have drawn a character is ever called out of sight.
  let s = 5; const rnd = (a, b) => a + (s = (s * 16807) % 2147483647) / 2147483647 * (b - a);
  for (let k = 0; k < 400; k++) { const c = [rnd(-20, 60), rnd(-30, 40), rnd(-60, 60)], m = createMesh(at(box(2, 2, 2), c[0], c[1] - 1, c[2])), { r } = draw([{ mesh: m }]); if (r.ids.some((v) => v)) assert.ok(far.sees(eye, c, Math.sqrt(3))); }
});

test("fried-far: a plainer copy of a stamped mesh has a stamp of its own, and one of a mesh without has none", () => {
  const far = createFar([]), thing = (stamp) => far.piece([{ mesh: createMesh(box(8, 6, 8)) }, { mesh: createMesh(box(1, 4, 1)), keep: true }].map((e) => { if (stamp !== undefined) e.mesh.stamp = stamp; return e; }));
  // (Got ready by the picture after the one that asked for it.)
  const from = (p, u) => { far.of(p, u * eye.focal, eye.focal); far.view(eye); return far.of(p, u * eye.focal, eye.focal); };
  const p = thing(7); assert.deepEqual(far.of(p, 0.01, eye.focal).map((e) => e.mesh.stamp), [7, 7], "near it is the mesh itself");
  const steps = [1.1, 1.8, 2.6].map((u) => from(p, u)), all = steps.flat().map((e) => e.mesh.stamp);
  assert.equal(all.length, 6); assert.ok(all.every((v) => typeof v === "number"), "stamps: " + all); assert.equal(new Set(all).size, 6, "none twice"); assert.equal(from(p, 2.6), steps[2], "and the same copy while the step is the same");
  for (const e of from(thing(), 2.6)) assert.equal("stamp" in e.mesh, false);
});

test("fried-far: the veil takes far characters to the ground in steps, and leaves the near ones and the sky", () => {
  const g = createGrid(6, 2).clear("x", 0xffffff, 0x000000), depth = Float32Array.from([10, 50, 75, 100, 500, Infinity]);
  veil(g, depth, { from: 50, to: 100, steps: 4, top: 1 });
  assert.deepEqual([...g.fg.subarray(0, 6)], Array(6).fill(0xffffff), "another row is not touched");
  assert.deepEqual([...g.fg.subarray(6, 12)].map((c) => c >> 16), [255, 255, 124, 0, 0, 255]);
  g.fg.fill(0xffffff); veil(g, depth, { from: 50, to: 100, color: 0x8090a0, steps: 2 }); assert.equal(g.fg[3], 0x8090a0); assert.equal(g.fg[0], 0xffffff);
});

test("fried-far: no other module knows of it, so an app without it draws as it did", () => {
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.startsWith("fried-") && f.endsWith(".js") && f !== "fried-far.js").map((f) => "../addons/" + f)]) assert.ok(!/fried-far/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
});

// The example's page, with canvases that take everything and draw nothing.
function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), over = make(); let ms = 0;
  const app = createApp({ canvas, over, size: () => ({ w, h, dpr: w < 500 ? 3 : 1 }), loopOptions: { raf: () => 0, caf: () => {} }, now: () => ms, rendererOptions: { fonts: null, makeCanvas: make }, sceneOptions: { length: 700 }, ...options });
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" }), run = (s) => { for (let i = 0; i < s * 20; i++) app.loop.tick((ms += 50)); };
  const press = (name) => { const p = findText(app.hud, name); assert.ok(p, `"${name}" is on the screen:\n${gridText(app.hud)}`); const r = over.getBoundingClientRect(); mouse.click([r.left + ((p.x + 1.5) * r.width) / app.hud.cols, r.top + ((p.y + 0.5) * r.height) / app.hud.rows]); run(0.1); };
  return { app, canvas, over, run, press, says: () => gridText(app.hud) };
}

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360], [1920, 1080]]) test(`far road page at ${w} x ${h}: every button works, and all of it fits`, () => {
  const { app, over, run, press, says } = page(w, h), { scene } = app;
  run(1);
  assert.ok(parseFloat(over.style.width) <= w && parseFloat(over.style.height) <= h, "nothing wider or taller than the screen");
  assert.ok((3 * parseFloat(over.style.height)) / app.hud.rows >= 40, "a finger finds the buttons");
  for (const word of ["nearer", "farther", "on", "slower", "faster", "fine", "100 km/h, 1000 m in view", "apart", "work"]) assert.ok(says().includes(word), word + "\n" + says());
  const from = scene.s; run(1); assert.ok(Math.abs(scene.s - from - 100 / 3.6) < 3, "28 metres a second");
  for (const _ of REACH) press("farther"); assert.equal(app.reach, 4000); for (const _ of REACH) press("nearer"); assert.equal(app.reach, 100); assert.equal(scene.reach, 100);
  const many = scene.far.settings; press("LOD on"); assert.equal(many.on, false); press("LOD off"); assert.equal(many.on, true);
  // Small characters far off: on a phone, whose characters have the pixels for it.
  // The times, of pictures 50 ms apart here, with small characters and without: one stays while the other is measured.
  run(3); assert.match(says(), / 50\.0 +50\.0 +\d/);
  assert.ok(says().includes("road past 100, 300, 1000 m:") && / characters/.test(says()), says());
  if (scene.fine.per > 1) { assert.match(says(), /tiny: off +not measured/); press("tiny on"); assert.equal(scene.fine.settings.on, false); run(3); assert.match(says(), /tiny: on +50\.0/); assert.match(says(), /tiny: off +50\.0/); press("tiny off"); assert.equal(scene.fine.settings.on, true); } else { assert.ok(w > 500 && h < 500); assert.ok(says().includes("too few pixels")); press("no tiny"); }
  const before = app.grid.n; press("fine"); assert.equal(app.fine, "finer"); assert.ok(app.grid.n > before); press("finer"); assert.equal(app.fine, "finest"); press("finest"); assert.equal(app.fine, FINE[0].name);
  for (const _ of SPEEDS) press("faster"); assert.equal(app.speed, 220); for (const _ of SPEEDS) press("slower"); assert.equal(app.speed, 0);
  const still = createGrid(app.grid.cols, app.grid.rows).copyFrom(app.grid); scene.others.forEach((o) => { o.speed = 0; }); run(0.2); still.copyFrom(app.grid); run(0.5); assert.equal(apart(still, app.grid), 0, "standing still, nothing moves");
});

test("far road page: with motion turned down it waits for a tap; the road comes back to itself", () => {
  const { app, run, press, says } = page(360, 740, { still: true });
  const from = app.scene.s; run(1); assert.equal(app.scene.s, from); assert.ok(says().includes("Tap a button")); press("faster"); run(1); assert.ok(app.scene.s > from + 20);
  for (const o of [0, 5, -40]) spot(100, o).forEach((v, i) => assert.ok(Math.abs(v + (i ? 0 : LONG) - spot(100 + LONG, o)[i]) < 1e-6));
  const scene = createScene({ length: 300 }); assert.ok(scene.draw(createGrid(60, 30)).hits > 200);
});
