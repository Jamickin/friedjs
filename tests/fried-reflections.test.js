import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createGrid } from "../addons/fried-grid.js";
import { createLook } from "../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createReflections } from "../addons/fried-reflections.js";
import { createShadows } from "../addons/fried-shadows.js";
import { createMaps } from "../addons/fried-maps.js";
import { createMouse } from "../addons/fried-probe.js";
import { createStreet } from "../examples/reflections/scene.js";
import { createApp } from "../examples/reflections/app.js";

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
const pole = { mesh: box(0, 0, -1, 0.8, 3, 0.8), color: 0x8090c0, id: 2 }, glass = { ...ground, reflect: 1 }, SKY = { top: 0x304060, low: 0x8090a0 };
const colours = (out) => Array.from(out.grid.fg), sum = (c) => (c >> 16 & 255) + (c >> 8 & 255) + (c & 255), count = (list, is) => list.reduce((n, v, i) => n + (is(v, i) ? 1 : 0), 0);

test("fried-reflections: a mirror shows what stands on it as if it stood there upside down, each character", () => {
  // The same thing made upside down, with the sun from below: what the mirror has to show, for a mirror that takes nothing away.
  const P = pole.mesh.positions, over = new Float32Array(P.length); for (let t = 0; t < P.length; t += 9) for (const [k, j] of [[0, 0], [1, 2], [2, 1]]) { over[t + k * 3] = P[t + j * 3]; over[t + k * 3 + 1] = -P[t + j * 3 + 1]; over[t + k * 3 + 2] = P[t + j * 3 + 2]; }
  const plain = draw([ground, pole]), out = draw([glass, pole], { reflections: createReflections({ sky: SKY }) }), real = draw([{ ...pole, mesh: createMesh(over) }], { scene: { sun: { ...SUN, dir: [SUN.dir[0], -SUN.dir[1], SUN.dir[2]] } } }); let n = 0, off = 0;
  for (let i = 0; i < 4000; i++) { if (plain.ids[i] !== 1 || real.ids[i] !== 2) continue; n++; if (Math.abs(out.tones[i] - real.tones[i]) > 1e-6) off++; } assert.ok(n > 40, String(n)); assert.ok(off <= n * 0.02, `${off} of ${n}`);
  // Everywhere else it is the sky, and the thing itself is as it was.
  for (let i = 0; i < 4000; i++) if (plain.ids[i] === 2) assert.equal(out.grid.fg[i], plain.grid.fg[i]);
  const sky = Array.from(out.ids, (id, i) => i).filter((i) => out.ids[i] === 1 && real.ids[i] !== 2); assert.ok(sky.length > 1000); for (const i of sky) { const c = out.grid.fg[i]; assert.ok((c & 255) >= (c >> 16 & 255), c.toString(16)); }
});

test("fried-reflections: what lies under the mirror, or in it, isn't in it; and a thing off to the side of the picture's foot is", () => {
  const sunk = { mesh: box(0, -3, -1, 2, 2.5, 2), color: 0xff0000, id: 3 }, clear = draw([glass], { reflections: createReflections({ sky: SKY }) }); assert.deepEqual(colours(draw([glass, sunk], { reflections: createReflections({ sky: SKY }) })), colours(clear));
  // Taller than the picture: its top isn't in view, and shows in the mirror all the same.
  const tower = { mesh: box(0, 0, -6, 2, 30, 2), color: 0xff2020, id: 4 }, low = { camera: { pos: [0, 2, 12], look: [0, -3, 0], fov: 40 } }, out = draw([glass, tower], { scene: low, reflections: createReflections({ sky: SKY }) }), red = Array.from(out.grid.fg, (c, i) => (out.ids[i] === 1 && (c >> 16 & 255) > (c & 255) * 2 ? i : -1)).filter((i) => i >= 0);
  assert.ok(Math.max(...red) >= 38 * 100, "down to the last row");
});

test("fried-reflections: rain wets what faces up, more and more of it, and nothing that says it stays dry", () => {
  const at = (rain, e = ground, more = {}) => draw([e, pole], { reflections: createReflections({ rain, sky: SKY, ...more }) }), dry = draw([ground, pole]), none = createReflections({ rain: 0 }), still = draw([ground, pole], { reflections: none });
  assert.deepEqual(colours(still), colours(dry)); assert.deepEqual(still.tones, dry.tones); assert.equal(none.stats.characters, 0);
  assert.deepEqual(colours(at(0.8, { ...ground, reflect: false })).filter((_, i) => dry.ids[i] === 1), colours(dry).filter((_, i) => dry.ids[i] === 1));
  const wet = [0.2, 0.5, 0.9].map((r) => at(r)); let sides = 0; for (const w of wet) for (let i = 0; i < 4000; i++) if (dry.ids[i] === 2 && dry.lights[i]) { if (w.grid.fg[i] === dry.grid.fg[i]) sides++; } assert.ok(sides > 100, "the pole's sides stay as they are");
  // The pole in the puddles: the more rain the more of it.
  const blue = wet.map((w) => count(colours(w), (c, i) => w.ids[i] === 1 && Math.abs(sum(c) - sum(dry.grid.fg[i])) > 90)); assert.ok(blue[0] < blue[1] && blue[1] < blue[2], blue.join());
  for (const w of wet) for (const t of w.tones) assert.ok(t >= 0 && t <= 1);
});

test("fried-reflections: a lamp lays a streak on wet ground toward the eye, without any mirror, and only where it shines", () => {
  const lamp = { p: [0, 2.4, -4], col: [1, 0.8, 0.5], power: 2, r: 3 }, night = { sun: { ...SUN, power: 0 }, ambient: [0.1, 0.1, 0.15] }, of = (more, lights = []) => draw([ground], { scene: { ...night, lights }, reflections: createReflections({ rain: 0.4, mirrors: [], sky: { top: 0x080810, low: 0x101018 }, ...more }) });
  const middle = (out) => { let inside = 0, beside = 0; for (let y = 16; y < 38; y++) { for (let x = 48; x < 52; x++) inside += out.tones[y * 100 + x]; for (let x = 20; x < 24; x++) beside += out.tones[y * 100 + x]; } return inside / beside; };
  const none = middle(of({})), lit = middle(of({ glows: [lamp] })); assert.ok(none < 1.2, String(none)); assert.ok(lit > 2, String(lit)); assert.ok(middle(of({}, [lamp])) > 1.5);
  assert.ok(middle(of({ glows: [{ ...lamp, way: [0, 0, 1] }] })) > 2, "headlights that come"); assert.ok(middle(of({ glows: [{ ...lamp, way: [0, 0, -1] }] })) < 1.2, "and that go");
  // Long rather than wide.
  const out = of({ glows: [lamp] }), bright = Array.from(out.tones, (t, i) => (t > 0.45 ? i : -1)).filter((i) => i >= 0), xs = bright.map((i) => i % 100), ys = bright.map((i) => Math.floor(i / 100)); assert.ok(Math.max(...ys) - Math.min(...ys) > (Math.max(...xs) - Math.min(...xs)) * 0.9, `${Math.max(...xs) - Math.min(...xs)} wide`);
});

test("fried-reflections: water moves in steps, eight a second, and with every picture when it is smooth", () => {
  const lake = { ...ground, reflect: 0.9, ripple: 1 }, s = createReflections({ sky: SKY }), at = (time, soft = 0) => { s.time = time; s.soft = soft; return colours(draw([lake, pole], { reflections: s })).join(); };
  assert.equal(at(1.01), at(1.11)); assert.notEqual(at(1.01), at(1.3)); assert.notEqual(at(1.01, 1), at(1.03, 1)); assert.equal(at(2), at(2));
});

test("fried-reflections: maps say how smooth each spot is; bricks are left alone; and shadows, a part of a picture and another mirror work with it", () => {
  const rough = (v) => createMaps({ color: { width: 1, height: 1, data: [160, 160, 160] }, rough: { width: 1, height: 1, data: [v] }, contrast: 0 }), s = createReflections({ sky: SKY }), of = (maps, more = {}) => draw([{ ...ground, maps }, pole], { reflections: s, ...more });
  of(rough(200)); assert.equal(s.stats.characters, 0, "nothing smooth in it"); const shiny = of(rough(10)); assert.ok(s.stats.characters > 1000); assert.notDeepEqual(colours(shiny), colours(draw([{ ...ground, maps: rough(10) }, pole])));
  assert.notDeepEqual(colours(of(rough(10), { shadows: createShadows() })), colours(shiny));
  const pane = { mesh: createMesh(quad([-4, 0, -4], [4, 0, -4], [4, 5, -4], [-4, 5, -4])), color: 0x203040, id: 5, reflect: 1 }, ball = { mesh: box(0, 0, 2, 1, 1, 1), color: 0xff2020, id: 6 }, red = (o) => count(colours(o), (c, i) => o.ids[i] === 5 && (c >> 16 & 255) > (c & 255) * 2);
  assert.equal(red(draw([ground, pane, ball], { reflections: createReflections({ sky: SKY }) })), 0); assert.ok(red(draw([ground, pane, ball], { reflections: createReflections({ sky: SKY, mirrors: [{ at: [0, 0, -4], up: [0, 0, 2] }] }) })) > 5);
  assert.ok(red(draw([ground, pane], { reflections: createReflections({ sky: SKY, mirrors: [{ at: [0, 0, -4], up: [0, 0, 1] }], also: [ball] }) })) > 5, "one that isn't in the picture");
  const grid = createGrid(50, 20), whole = createGrid(100, 40), r = createMeshRenderer(), scene = { camera: eye, meshes: [glass, pole], sun: SUN, ambient: AMBIENT, outline: false, creases: 0 }; r.render(grid, scene, { look, aspect: 2, reflections: createReflections({ sky: SKY }), part: { x: 30, y: 20, cols: 100, rows: 40 } }); r.render(whole, scene, { look, aspect: 2, reflections: createReflections({ sky: SKY }) });
  for (let y = 0; y < 20; y++) for (let x = 0; x < 50; x++) assert.equal(grid.fg[y * 50 + x], whole.fg[(y + 20) * 100 + x + 30]);
});

test("fried-reflections: walking through the rain, characters don't jump there and back", () => {
  const street = createStreet({ size: 16 }), cols = 120, rows = 40, g = createGrid(cols, rows), n = g.n, seen = []; Object.assign(street.set, { go: true, walk: false, shadows: false }); let back = 0;
  for (let k = 0; k < 24; k++) { street.set.time = 2 + k / 20; street.draw(g); seen.push(Float32Array.from(g.fg, (c, i) => sum(c) + sum(g.bg[i]))); if (k > 1) { const [a, b, c] = seen.slice(-3); for (let i = 0; i < n; i++) if (Math.abs(c[i] - b[i]) > 72 && Math.abs(b[i] - a[i]) > 72 && Math.abs(c[i] - a[i]) < 36) back++; } }
  assert.ok(back / 22 / n < 0.002, (back / 22 / n).toFixed(4));
});

test("fried-reflections: no other module imports it, and a plain word where something is not what it should be", () => {
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "fried-reflections.js").map((f) => "../addons/" + f)]) assert.ok(!/from "[^"]*fried-reflections\.js"/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  assert.throws(() => createReflections(/** @type {any} */ ({ wet: 1 })), /there is no wet\. There are on, rain, mirrors/); assert.throws(() => draw([ground], { reflections: { rain: 1 } }), /reflections come from fried-reflections/);
  const off = createReflections({ rain: 1, on: false }); assert.deepEqual(colours(draw([ground, pole], { reflections: off })), colours(draw([ground, pole])));
});

test("the reflections example: nothing runs off the page, every button does its work, and both ways are timed where there is room", () => {
  const pen = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {}, fillRect() {}, strokeRect() {}, measureText: () => ({ width: 1 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {}, setTransform() {}, createPattern: () => null };
  const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: (kind) => (kind === "2d" ? pen : null) });
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [620, 800], [768, 1024], [1280, 800], [1920, 1080]]) {
    const dress = () => ({ ...makeCanvas(), getBoundingClientRect: () => ({ left: 0, top: 0, width: Math.floor(w / 8) * 8, height: Math.floor(h / 16) * 16 }) }), over = dress(), cardCanvas = dress(), seen = []; let t = 0;
    const app = createApp({ canvas: /** @type {any} */ (dress()), cardCanvas: /** @type {any} */ (cardCanvas), over: /** @type {any} */ (over), size: () => ({ w, h, dpr: 1 }), clock: () => (t += 2), makeCanvas, rendererOptions: { makeCanvas, fonts: null }, loopOptions: { raf: () => 0, caf: () => {}, doc: /** @type {any} */ ({}) }, makeCard: () => /** @type {any} */ ({ lost: false, resize() {}, finish() {}, render(scene, o) { seen.push(o.reflections.on); return true; } }) });
    let ms = 0; const run = (n = 2) => { for (let k = 0; k < n; k++) app.loop.tick(ms += 50); }, row = (y) => Array.from(app.hud.ch.slice(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => String.fromCodePoint(c || 32)).join(""), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
    const find = (name) => { for (let y = app.hud.rows - app.plan.foot; y < app.hud.rows; y++) { const x = row(y).indexOf(name); if (x >= 0) return [x, y]; } return null; }, press = (name) => { const at = find(name); assert.ok(at, `${w}: no ${name}`); mouse.click([at[0] * 8 + 12, at[1] * 16 + 8]); run(); };
    run(); for (const name of ["REFLECT", "LAMPS", "SHADE", "GO", "YARD", "Hour", "Rain", "Smooth", "Characters"]) assert.ok(find(name), `${w}: ${name}`);
    for (const b of app.bars) assert.ok(b.x >= 0 && b.x + b.w <= app.hud.cols && b.y + 2 <= app.hud.rows, `${w}: ${b.id}`); for (let k = 1; k < app.bars.length; k++) { const a = app.bars[k - 1], b = app.bars[k]; assert.ok(a.y !== b.y || a.x + a.w <= b.x); }
    for (const [name, k] of [["REFLECT", "reflections"], ["LAMPS", "lamp"], ["SHADE", "shadows"], ["GO", "go"]]) { const was = app.set[k]; press(name); assert.equal(app.set[k], !was, `${w}: ${name}`); } press("REFLECT"); const street = app.court; press("YARD"); assert.notEqual(app.court, street); press("YARD"); assert.equal(app.court, street);
    const rain = app.bars[1]; mouse.click([(rain.x + rain.w / 2) * 8, rain.y * 16 + 20]); run(); assert.ok(app.set.rain > 0.35 && app.set.rain < 0.65); assert.equal(app.court.reflections.rain, app.set.rain);
    const both = w >= 608; assert.equal(!!find("TIME BOTH"), both); if (!both) continue; for (const b of app.bars) assert.ok(b.y !== find("CARD")[1] - 1 || b.x > find("TIME BOTH")[0] + 9);
    press("CARD"); assert.equal(app.onCard, true); assert.equal(cardCanvas.style.visibility, "visible"); seen.length = 0; press("TIME BOTH"); run(60); assert.equal(app.timing, false); assert.ok(seen.includes(true) && seen.includes(false)); assert.match(app.note, /^4x8 without \/ with reflections: today \d.*card \d.* ms$/); assert.ok(app.note.length <= app.hud.cols - 2, `${w}: ${app.note.length}`); assert.equal(app.set.reflections, true);
  }
});
