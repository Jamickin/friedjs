import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createGrid } from "../addons/fried-grid.js";
import { createLook } from "../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createShadows } from "../addons/fried-shadows.js";
import { createMaps } from "../addons/fried-maps.js";
import { sceneLight } from "../addons/fried-light.js";
import { createMouse } from "../addons/fried-probe.js";
import { createCourt } from "../examples/shadows/scene.js";
import { createApp } from "../examples/shadows/app.js";

const look = createLook("scratch"), quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], SUN = { dir: [0.5, -0.7, -0.51], col: [1, 1, 1], power: 1 }, AMBIENT = [0.2, 0.2, 0.2];
const ground = { mesh: createMesh(quad([-40, 0, 40], [40, 0, 40], [40, 0, -40], [-40, 0, -40])), color: 0xc0c0c0, id: 1 };
function box(x, y, z, w, h, d) {
  const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
  return createMesh([...quad([a, c, g], [b, c, g], [b, e, g], [a, e, g]), ...quad([b, c, f], [a, c, f], [a, e, f], [b, e, f]), ...quad([a, c, f], [a, c, g], [a, e, g], [a, e, f]), ...quad([b, c, g], [b, c, f], [b, e, f], [b, e, g]), ...quad([a, e, g], [b, e, g], [b, e, f], [a, e, f]), ...quad([a, c, f], [b, c, f], [b, c, g], [a, c, g])]);
}
const eye = { pos: [0, 5, 9], look: [0, 0.5, 0], fov: 50 };
function draw(meshes, { cols = 100, rows = 40, scene = {}, ...options } = {}) {
  const grid = createGrid(cols, rows), r = createMeshRenderer(), tones = new Float64Array(cols * rows), lights = []; look.cell ||= null;
  r.render(grid, { camera: eye, meshes, sun: SUN, ambient: AMBIENT, outline: false, creases: 0, ...scene }, { look, aspect: 2, pick: (c) => { tones[c.y * cols + c.x] = c.tone; lights[c.y * cols + c.x] = [...c.light]; return look.cell(c, { ch: 0, fg: 0 }); }, ...options });
  return { grid, tones, lights, depth: r.depth, ids: r.ids, at: (x, y) => y * cols + x };
}
// Where character (x, y) looks: its spot in the world.
function spotOf({ depth }, x, y, camera, cols, rows, aspect = 2) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => a.map((v) => v / Math.hypot(...a));
  const f = unit(sub(camera.look, camera.pos)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), focal = rows * aspect / 2 / Math.tan(camera.fov * Math.PI / 360), z = depth[y * cols + x], sx = (x + 0.5 - cols / 2) / focal, sy = (rows / 2 - y - 0.5) * aspect / focal;
  return [0, 1, 2].map((i) => camera.pos[i] + (f[i] + r[i] * sx + u[i] * sy) * z);
}
// Whether anything stands between two places, asked of every triangle one after the other.
function blocked(from, way, far, meshes, lift) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const { mesh: { positions: P, triangles } } of meshes) for (let t = 0; t < triangles; t++) {
    const o = t * 9, a = [P[o], P[o + 1], P[o + 2]], e = [P[o + 3] - a[0], P[o + 4] - a[1], P[o + 5] - a[2]], f = [P[o + 6] - a[0], P[o + 7] - a[1], P[o + 8] - a[2]], h = cross(way, f), det = dot(e, h); if (Math.abs(det) < 1e-12) continue;
    const s = [from[0] - a[0], from[1] - a[1], from[2] - a[2]], u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e), v = dot(way, q) / det; if (v < 0 || u + v > 1) continue; const d = dot(f, q) / det; if (d > lift && d < far) return true;
  }
  return false;
}

test("fried-shadows: every character is lit or not as a line from its spot to the light says, asked of every triangle", () => {
  const court = createCourt({ size: 16 }), cols = 90, rows = 40, lights = [{ p: [2.5, 2.62, 0.4], power: 2.4, r: 3, col: [1, 1, 1] }, { p: [-1, 1.6, 0.8], power: 1.5, r: 3, col: [1, 1, 1] }], sun = { dir: [0.6, -0.6, -0.53], col: [1, 1, 1], power: 1 };
  for (const [name, turn, scene] of /** @type {[string, number, any][]} */ ([["sun", 0, { sun, lights: [] }], ["low sun", 0.5, { sun: { ...sun, dir: [-0.86, -0.2, -0.47] }, lights: [] }], ["lamps", -0.3, { sun: { ...sun, power: 0 }, lights }]])) {
    const { meshes } = court.at(cols, rows, 2).scene, all = meshes.filter((e) => !e.emit).map((e) => ({ ...e, maps: null })), camera = { ...court.camera(), pos: [turn * 8, 2.9, 5.4] };
    const shadows = createShadows(), out = draw(all, { cols, rows, scene: { ...scene, camera, meshes: all }, shadows }), { mask } = shadows.out; let wrong = 0, dark = 0, n = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = out.at(x, y); if (out.depth[i] === Infinity) continue; const p = spotOf(out, x, y, camera, cols, rows), lift = out.depth[i] * 2e-3;
      const e = all.find((m, k) => (m.id ?? k + 1) === out.ids[i]);
      (scene.lights.length ? lights : [null]).forEach((L, k) => {
        const to = L ? L.p.map((v, j) => v - p[j]) : sun === scene.sun || name === "low sun" ? scene.sun.dir.map((v) => -v / Math.hypot(...scene.sun.dir)) : null, far = L ? Math.hypot(...to) : 1e9, way = to.map((v) => (L ? v / far : v)), says = (!L || far < L.r * 0.5 * Math.sqrt(L.power * 100 - 1)) && blocked(p, way, far, all.filter((m) => m.shadow !== false), lift), cut = !!(mask[i] >> k & 1);
        n++; if (cut) dark++; if (says !== cut && !(says && !cut)) wrong++;
        // (A face turned away from the light isn't asked about: it is dark as it is.)
        if (says && !cut) { const N = e.mesh.normals; let turned = false; for (let t = 0; t < e.mesh.triangles && !turned; t++) { const a = t * 9, P = e.mesh.positions, f = [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]]; if (Math.abs((p[0] - P[a]) * f[0] + (p[1] - P[a + 1]) * f[1] + (p[2] - P[a + 2]) * f[2]) < 1e-3) { const s = (P[a] - camera.pos[0]) * f[0] + (P[a + 1] - camera.pos[1]) * f[1] + (P[a + 2] - camera.pos[2]) * f[2] > 0 ? -1 : 1; if (s * (f[0] * way[0] + f[1] * way[1] + f[2] * way[2]) <= 1e-9) turned = true; } } if (!turned) wrong++; }
      });
    }
    assert.ok(dark > n * 0.04, `${name}: ${dark} of ${n} in shadow`); assert.ok(wrong <= n * 0.001, `${name}: ${wrong} of ${n}`);
  }
});

const pole = { mesh: box(0, 0, 0, 0.6, 3, 0.6), color: 0x8090c0, id: 2 }, dimmer = (a, b) => Array.from(a.tones, (t, i) => (t < b.tones[i] - 1e-9 ? i : -1)).filter((i) => i >= 0);

test("fried-shadows: a thing throws its shadow away from the light, right from its foot, and only light is taken", () => {
  const bare = draw([ground, pole]), out = draw([ground, pole], { shadows: createShadows() }), dark = dimmer(out, bare), spots = dark.map((i) => spotOf(out, i % 100, Math.floor(i / 100), eye, 100, 40)).filter((_, k) => out.ids[dark[k]] === 1); assert.ok(spots.length > 20, String(spots.length));
  // The sun looks along (0.5, -0.7, -0.51): from every dark spot of the ground the way back to it meets the pole, 0 to 3 high.
  for (const [x, , z] of spots) { const t = (x / 0.5 + z / -0.51) / 2; assert.ok(t > -0.7 && t * 0.7 < 3.6, `${x}, ${z}`); assert.ok(Math.abs(x / 0.5 - z / -0.51) < 1.3); }
  assert.ok(Math.min(...spots.map(([x, , z]) => Math.hypot(x, z))) < 0.75, "no gap at its foot");
  for (let i = 0; i < out.tones.length; i++) { assert.ok(out.tones[i] <= bare.tones[i] + 1e-9); if (out.lights[i]) for (const v of out.lights[i]) assert.ok(v >= 0.2 - 1e-9, "the light from all round stays"); }
  // The side it turns to the light has no stripe and no spot on it.
  const lit = Array.from(out.ids, (id, i) => (id === 2 && bare.lights[i][0] > 0.3 ? i : -1)).filter((i) => i >= 0); assert.ok(lit.length > 20); for (const i of lit) assert.equal(out.tones[i], bare.tones[i]);
});

test("fried-shadows: every setting does what it says, and may be changed at any time", () => {
  const lamps = [{ p: [3, 3, 2], power: 2, r: 4 }, { p: [-3, 3, 2], power: 2, r: 4 }], scene = { lights: lamps }, bare = draw([ground, pole], { scene }), s = createShadows(), many = () => dimmer(draw([ground, pole], { scene, shadows: s }), bare).length;
  const all = many(); assert.equal(s.stats.lines, 3); s.lamps = 1; const one = many(); assert.equal(s.stats.lines, 2); s.lamps = 0; const sun = many(); assert.ok(all > one && one > sun && sun > 20, `${all}, ${one}, ${sun}`); s.sun = false; assert.equal(many(), 0);
  s.lamps = 2; lamps[1] = { ...lamps[1], shadows: true }; draw([ground, pole], { scene, shadows: s }); assert.equal(s.stats.lines, 1, "the one that says so, and no other"); lamps[1] = { ...lamps[1], shadows: false }; assert.ok(many() > 0); assert.equal(s.stats.lines, 2);
  s.on = false; assert.equal(many(), 0); s.on = true; s.sun = true; s.lamps = 0; s.dark = 0.5; const i = dimmer(draw([ground, pole], { shadows: s }), draw([ground, pole])).find((k) => draw([ground, pole]).ids[k] === 1), half = draw([ground, pole], { shadows: s }).lights[i][0], full = draw([ground, pole]).lights[i][0]; assert.ok(Math.abs(half - (0.2 + (full - 0.2) / 2)) < 1e-9);
  assert.equal(dimmer(draw([ground, { ...pole, shadow: false }], { shadows: s }), draw([ground, pole])).length, 0); assert.equal(dimmer(draw([ground, { ...pole, emit: true }], { shadows: s }), draw([ground, { ...pole, emit: true }])).length, 0);
  // Something that isn't in the picture, and a scene without a sun of its own.
  assert.ok(dimmer(draw([ground], { shadows: createShadows({ also: [pole] }) }), draw([ground])).length > 20); assert.equal(dimmer(draw([ground, pole], { scene: { sun: undefined }, shadows: createShadows() }), draw([ground, pole], { scene: { sun: undefined } })).length, 0);
});

test("fried-shadows: soft edges have steps between lit and dark, softer the farther off the thing is, and 16 lines are the most", () => {
  const high = { mesh: box(0, 4, 0, 2, 0.2, 2), color: 0x8090c0, id: 2 }, low = { mesh: box(0, 0.5, 0, 2, 0.2, 2), color: 0x8090c0, id: 2 }, down = { sun: { ...SUN, dir: [0.05, -1, -0.02] }, camera: { pos: [0, 6, 12], look: [0, 0, 0], fov: 40 } };
  const shades = (thing, soft) => { const out = draw([ground, thing], { cols: 200, rows: 80, scene: down, shadows: createShadows({ soft }) }), all = Array.from(out.lights, (l, i) => (l && out.ids[i] === 1 ? l[0] : null)).filter((v) => v !== null), top = Math.max(...all); return { kinds: new Set(all.map((v) => v.toFixed(3))).size, between: all.filter((v) => v > 0.201 && v < top - 1e-3).length }; };
  assert.deepEqual([shades(high, 0).kinds, shades(high, 0.4).kinds, shades(high, 1).kinds], [2, 5, 9]); assert.ok(shades(high, 0.4).between > shades(low, 0.4).between * 2); assert.ok(shades(high, 1).between > shades(high, 0.6).between);
  const s = createShadows({ soft: 1, lamps: 5 }), lights = Array.from({ length: 5 }, (_, k) => ({ p: [k, 2, 0], power: 1, r: 1 })); assert.equal(s.lines(SUN, lights).length, 16); s.soft = 0.3; assert.equal(s.lines(SUN, lights).length, 16); s.soft = 0; assert.equal(s.lines(SUN, lights).length, 6);
});

test("fried-shadows: the hour moves them, and none crawl: what turns dark stays so until the shadow has gone by", () => {
  const cols = 100, rows = 40, flips = new Uint8Array(cols * rows); let was = null, ever = 0; const s = createShadows(), reach = [];
  for (let k = 0; k < 40; k++) { const out = draw([ground, pole], { scene: sceneLight(14 + k / 40), shadows: s }); for (let i = 0; i < flips.length; i++) if (was && (s.out.mask[i] & 1) !== was[i]) flips[i]++; was = Uint8Array.from(s.out.mask, (m) => m & 1); assert.ok(out.grid.n > 0); }
  for (const f of flips) if (f) ever++; assert.ok(ever > 30, String(ever)); assert.ok(flips.every((f) => f <= 2));
  for (const hour of [13, 17, 18.5]) { const out = draw([ground, pole], { scene: { ...sceneLight(hour), camera: { pos: [0, 20, 20], look: [0, 0, 0], fov: 60 } }, shadows: s }); reach.push(Math.max(...Array.from(s.out.mask.slice(0, 4000), (m, i) => (m & 1 && out.ids[i] === 1 ? Math.hypot(...spotOf(out, i % 100, Math.floor(i / 100), { pos: [0, 20, 20], look: [0, 0, 0], fov: 60 }, 100, 40)) : 0)))); }
  assert.ok(reach[0] < reach[1] && reach[1] < reach[2], reach.join());
});

test("fried-shadows: a model with maps goes dark the same, its highlights too, and part of a picture comes out as the whole one", () => {
  const maps = createMaps({ color: { width: 2, height: 2, data: new Uint8Array(16).fill(200) }, rough: { width: 1, height: 1, data: [20] }, contrast: 0 }), laid = { ...ground, maps }, with_ = draw([laid, pole], { shadows: createShadows() }), without = draw([laid, pole]), s = createShadows(), plain = draw([ground, pole], { shadows: s });
  let n = 0; for (let i = 0; i < 4000; i++) if (plain.ids[i] === 1) { if (s.out.mask[i]) { n++; assert.ok(Math.abs(with_.lights[i][0] - 0.2) < 1e-6); } else assert.deepEqual(with_.lights[i], without.lights[i]); } assert.ok(n > 20, String(n));
  const back = draw([laid, pole]); assert.deepEqual(back.tones, without.tones, "and is as light as it was without them");
  const grid = createGrid(50, 20), r = createMeshRenderer(); r.render(grid, { camera: eye, meshes: [ground, pole], sun: SUN, ambient: AMBIENT, outline: false, creases: 0 }, { look, aspect: 2, shadows: createShadows(), part: { x: 30, y: 12, cols: 100, rows: 40 } }); const whole = createGrid(100, 40); r.render(whole, { camera: eye, meshes: [ground, pole], sun: SUN, ambient: AMBIENT, outline: false, creases: 0 }, { look, aspect: 2, shadows: createShadows() });
  for (let y = 0; y < 20; y++) for (let x = 0; x < 50; x++) assert.equal(grid.fg[y * 50 + x], whole.fg[(y + 12) * 100 + x + 30]);
});

test("fried-shadows: no other module imports it, and a plain word where something is not what it should be", () => {
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.startsWith("fried-") && f.endsWith(".js") && f !== "fried-shadows.js").map((f) => "../addons/" + f)]) assert.ok(!/from "[^"]*fried-shadows\.js"/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  assert.ok(!/^import/m.test(readFileSync(new URL("../addons/fried-shadows.js", import.meta.url), "utf8")), "it needs none itself"); assert.throws(() => createShadows(/** @type {any} */ ({ softness: 1 })), /there is no softness\. There are on, sun, lamps/); assert.throws(() => draw([ground], { shadows: { soft: 1 } }), /shadows come from fried-shadows/);
});

test("the shadows example: nothing runs off the page, every button does its work, and both ways are timed where there is room", () => {
  const pen = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {}, fillRect() {}, strokeRect() {}, measureText: () => ({ width: 1 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {}, setTransform() {}, createPattern: () => null };
  const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: (kind) => (kind === "2d" ? pen : null) });
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [620, 800], [768, 1024], [1280, 800], [1920, 1080]]) {
    const dress = () => ({ ...makeCanvas(), getBoundingClientRect: () => ({ left: 0, top: 0, width: Math.floor(w / 8) * 8, height: Math.floor(h / 16) * 16 }) }), over = dress(), cardCanvas = dress(), seen = []; let t = 0;
    const app = createApp({ canvas: /** @type {any} */ (dress()), cardCanvas: /** @type {any} */ (cardCanvas), over: /** @type {any} */ (over), size: () => ({ w, h, dpr: 1 }), clock: () => (t += 2), makeCanvas, rendererOptions: { makeCanvas, fonts: null }, loopOptions: { raf: () => 0, caf: () => {}, doc: /** @type {any} */ ({}) }, makeCard: () => /** @type {any} */ ({ lost: false, resize() {}, finish() {}, render(scene, o) { seen.push(o.shadows.on); return true; } }) });
    let ms = 0; const run = (n = 2) => { for (let k = 0; k < n; k++) app.loop.tick(ms += 50); }, row = (y) => Array.from(app.hud.ch.slice(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => String.fromCodePoint(c || 32)).join(""), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
    const find = (name) => { for (let y = app.hud.rows - app.plan.foot; y < app.hud.rows; y++) { const x = row(y).indexOf(name); if (x >= 0) return [x, y]; } return null; }, press = (name) => { const at = find(name); assert.ok(at, `${w}: no ${name}`); mouse.click([at[0] * 8 + 12, at[1] * 16 + 8]); run(); };
    run(); for (const name of ["SHADOWS", "LAMP", "WALK", "BRICKS", "Sun", "Edge", "Characters"]) assert.ok(find(name), `${w}: ${name}`);
    for (const b of app.bars) assert.ok(b.x >= 0 && b.x + b.w <= app.hud.cols && b.y + 2 <= app.hud.rows, `${w}: ${b.id}`); for (let k = 1; k < app.bars.length; k++) { const a = app.bars[k - 1], b = app.bars[k]; assert.ok(a.y !== b.y || a.x + a.w <= b.x); }
    for (const [name, k] of [["SHADOWS", "shadows"], ["LAMP", "lamp"], ["WALK", "walk"], ["BRICKS", "maps"]]) { const was = app.set[k]; press(name); assert.equal(app.set[k], !was, `${w}: ${name}`); } press("SHADOWS");
    const edge = app.bars[1]; mouse.click([(edge.x + edge.w / 2) * 8, edge.y * 16 + 20]); run(); assert.ok(app.set.soft > 0.35 && app.set.soft < 0.65); assert.equal(app.court.shadows.soft, app.set.soft);
    const both = w >= 608; assert.equal(!!find("TIME BOTH"), both); if (!both) continue; for (const b of app.bars) assert.ok(b.y !== find("CARD")[1] - 1 || b.x > find("TIME BOTH")[0] + 9);
    press("CARD"); assert.equal(app.onCard, true); assert.equal(cardCanvas.style.visibility, "visible"); seen.length = 0; press("TIME BOTH"); run(60); assert.equal(app.timing, false); assert.ok(seen.includes(true) && seen.includes(false)); assert.match(app.note, /^4x8 without \/ with shadows: today \d.*card \d.* ms$/); assert.ok(app.note.length <= app.hud.cols - 2, `${w}: ${app.note.length}`); assert.equal(app.set.shadows, true);
  }
});
