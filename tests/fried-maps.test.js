import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createMaps, kindOf, loadMaps, normalFrom, readObj } from "../addons/fried-maps.js";
import { createGrid } from "../addons/fried-grid.js";
import { createLook } from "../addons/fried-look.js";
import { createBacking } from "../addons/fried-backing.js";
import { dayAt, sceneLight } from "../addons/fried-light.js";
import { createMesh, createMeshRenderer } from "../addons/fried-mesh.js";
import { createMouse } from "../addons/fried-probe.js";
import { bricks, cobbles, planks, plate, tiles, windows } from "../examples/maps/pictures.js";
import { createYard } from "../examples/maps/scene.js";
import { createApp } from "../examples/maps/app.js";

const look = createLook("scratch"), quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
const flat = (w, h, at) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4); return { width: w, height: h, data }; };
const wallAt = (z, w = 40) => createMesh(quad([-w, -w, z], [w, -w, z], [w, w, z], [-w, w, z]));
const eye = (z = 10) => ({ pos: [0, 0, z], look: [0, 0, 0], fov: 50 }), SUN = { dir: [0, 0, -1], power: 1 };
const draw = (meshes, { camera = eye(), cols = 60, rows = 30, scene = {}, ...options } = {}) => {
  const grid = createGrid(cols, rows).clear(" ", 0, look.ground), r = createMeshRenderer(), tones = new Float32Array(grid.n), hues = new Int32Array(grid.n);
  r.render(grid, { camera, meshes, sun: SUN, ambient: [0.2, 0.2, 0.2], outline: false, creases: 0, ...scene }, { look, aspect: 2, pick: (c) => { tones[c.y * cols + c.x] = c.tone; hues[c.y * cols + c.x] = c.albedo; return look.cell(c, { ch: 0, fg: 0 }); }, ...options });
  return { grid, tones, hues, depth: r.depth, at: (x, y) => y * cols + x };
};
const spread = (a) => Math.max(...a) - Math.min(...a);

test("fried-maps: a colour picture says what colour each spot has, the right way round and the right way up", () => {
  // Red at the left, blue at the right, the upper half darker; one picture over the whole wall, its middle at the wall's.
  const picture = flat(64, 64, (x, y) => (x < 32 ? [y < 32 ? 100 : 200, 0, 0] : [0, 0, y < 32 ? 100 : 200])), a = draw([{ mesh: wallAt(0), maps: createMaps({ color: picture, size: 40 }) }]);
  // (Corner of the picture in the world's middle: right of it and up comes first the picture's lower left.)
  assert.equal(a.hues[a.at(45, 8)], 0xc80000); assert.equal(a.hues[a.at(15, 8)], 0x0000c8); assert.equal(a.hues[a.at(45, 22)], 0x640000); assert.equal(a.hues[a.at(15, 22)], 0x000064);
  // Seen from behind it is not a mirror: the wall's other side is a side of its own.
  const b = draw([{ mesh: wallAt(0), maps: createMaps({ color: picture, size: 40 }) }], { camera: { pos: [0, 0, -10], look: [0, 0, 0], fov: 50 } }); assert.equal(b.hues[b.at(45, 8)], 0xc80000);
});

test("fried-maps: each map alone changes which characters are drawn", () => {
  const set = { ...bricks({ size: 64 }), light: windows({ size: 64 }).light }, plain = draw([{ mesh: wallAt(0), color: 0xa85030 }], { scene: { sun: { dir: [0.6, -0.4, -0.6], power: 0.9 } }, grain: () => 0.5 });
  assert.equal(new Set(plain.grid.ch).size, 1, "a bare wall is one character all over");
  for (const kind of ["color", "normal", "rough", "light"]) { const maps = createMaps({ [kind]: set[kind], size: 4 }), now = draw([{ mesh: wallAt(0), color: 0xa85030, maps }], { scene: { sun: { dir: [0.6, -0.4, -0.6], power: 0.9 }, lights: [{ p: [0, 0, 1.5], power: 1, r: 4 }] } }); assert.ok(new Set(now.grid.ch).size > 1, kind); assert.ok(spread(now.tones) > 0.09, `${kind}: ${spread(now.tones)}`); }
  const ao = draw([{ mesh: wallAt(0), maps: createMaps({ shade: flat(64, 1, (x) => (x > 31 ? [255, 255, 255] : [0, 0, 0])), size: 40 }) }]); assert.ok(ao.tones[ao.at(50, 15)] < 0.05 && ao.tones[ao.at(10, 15)] > 0.5, "no light gets where the shade picture is black");
});

test("fried-maps: a bump is lit from where the light comes, and flip turns it over", () => {
  // A picture that faces up in its lower half and down in its upper one.
  const slopes = flat(64, 64, (x, y) => (y < 32 ? [128, 60, 220] : [128, 196, 220])), lit = (options, dir) => { const a = draw([{ mesh: wallAt(0), maps: createMaps({ normal: slopes, size: 40, shine: 0, ...options }) }], { scene: { sun: { dir, power: 1 } }, steps: 0 }); return a.tones[a.at(45, 8)] - a.tones[a.at(45, 22)]; };
  assert.ok(lit({}, [0, -0.7, -0.7]) > 0.1, "what faces up is brighter under a high sun"); assert.ok(lit({}, [0, 0.7, -0.7]) < -0.1); assert.ok(lit({ flip: true }, [0, -0.7, -0.7]) < -0.1); assert.ok(Math.abs(lit({ bump: 0 }, [0, -0.7, -0.7])) < 1e-9);
});

test("fried-maps: what is smooth shines where the light glances off, what is rough doesn't", () => {
  const shine = (v) => { const a = draw([{ mesh: wallAt(0), color: 0x303030, maps: createMaps({ rough: flat(1, 1, () => [v, v, v]) }) }], { scene: { sun: { dir: [0, 0, -1], power: 0.5 } }, steps: 0 }); return [a.tones[a.at(30, 15)], a.tones[a.at(2, 2)], a.hues[a.at(30, 15)]]; };
  const [mid, edge, hue] = shine(20), dull = shine(255); assert.ok(mid > edge + 0.15); assert.ok(Math.abs(dull[0] - dull[1]) < 0.01); assert.notEqual(hue, 0x303030, "a highlight has the light's colour"); assert.equal(dull[2], 0x303030);
});

test("fried-maps: far off a wall has its mean colour and shade, and stays calm as the view moves", () => {
  const maps = createMaps({ ...bricks({ size: 128 }), size: 2 }), wall = [{ mesh: wallAt(0, 200), maps }], moved = (z, step) => { let changed = 0, n = 0, was = null; for (let k = 0; k < 6; k++) { const x = k * step, { grid } = draw(wall, { camera: { pos: [x, 0, z], look: [x, 0, 0], fov: 50 }, scene: { sun: { dir: [0.5, -0.5, -0.6] } } }); if (was) for (let i = 0; i < grid.n; i++) { n++; if (grid.ch[i] !== was.ch[i]) changed++; } was = grid; } return changed / n; };
  assert.ok(moved(6, 0.13) > 0.1, "near by one sees bricks go past"); assert.ok(moved(120, 0.13) < 0.01, `far off nothing flickers: ${moved(120, 0.13)}`);
  const a = draw(wall, { camera: eye(300) }), mean = maps.mean; for (const i of [a.at(5, 5), a.at(30, 15), a.at(50, 25)]) for (const s of [16, 8, 0]) assert.ok(Math.abs((a.hues[i] >> s & 255) - (mean >> s & 255)) < 6);
});

test("fried-maps: a model without maps is drawn as if there were none in the scene, and `maps: false` leaves them all out", () => {
  const maps = createMaps({ ...cobbles({ size: 32 }), size: 2 }), bare = { mesh: createMesh(quad([-8, -3, 1], [0, -3, 1], [0, 4, 1], [-8, 4, 1])), color: 0x40a060, id: 2 }, ground = { mesh: wallAt(0), color: 0x707070, id: 1 }, options = { backing: createBacking({ on: true, flat: look.ground }) };
  const with_ = draw([{ ...ground, maps }, bare], options), without = draw([ground, bare], options), off = draw([{ ...ground, maps }, bare], { ...options, maps: false });
  let same = 0, other = 0; for (let i = 0; i < with_.grid.n; i++) { const equal = ["ch", "fg", "bg"].every((k) => with_.grid[k][i] === without.grid[k][i]); if (with_.depth[i] < 9.5) { assert.ok(equal, "cell " + i); same++; } else if (!equal) other++; }
  assert.ok(same > 100 && other > 100); for (const k of ["ch", "fg", "bg"]) assert.deepEqual(off.grid[k], without.grid[k]);
});

test("fried-maps: no other module imports it, so an app without it has nothing of it", () => {
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "fried-maps.js").map((f) => "../addons/" + f)]) assert.ok(!/from "[^"]*fried-maps\.js"/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
});

test("fried-maps: light in as many shades as a page asks for, or smooth", () => {
  const maps = createMaps({ ...cobbles({ size: 64 }), size: 5 }), many = (steps) => new Set(Array.from(draw([{ mesh: wallAt(0), maps }], { scene: { sun: { dir: [0.5, -0.5, -0.5] } }, steps }).tones, (t) => t.toFixed(5))).size;
  assert.ok(many(undefined) <= 11); assert.ok(many(4) <= 5); assert.ok(many(0) > 100);
  const lamp = { lights: [{ p: [0, 0, 2], power: 2, r: 3 }] }, tones = (steps) => new Set(Array.from(draw([{ mesh: wallAt(0) }], { scene: lamp, steps }).tones, (t) => t.toFixed(5))).size; assert.ok(tones(undefined) > 50, "a bare model is as it was"); assert.ok(tones(6) <= 7, "unless the page asks");
});

test("fried-maps: a mesh with coordinates of its own is laid by those, and one that moves takes its pictures along", () => {
  const picture = flat(32, 32, (x, y) => [[200, 0, 0], [0, 200, 0], [0, 0, 200], [200, 200, 0]][(y >> 4) * 2 + (x >> 4)]), square = quad([-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]), uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], corners = (a) => [[22, 10], [37, 10], [22, 19], [37, 19]].map(([x, y]) => a.hues[a.at(x, y)]);
  const maps = createMaps({ color: picture, contrast: 0 }), own = draw([{ mesh: createMesh(square, { uv }), maps }], { camera: eye(9) }); assert.deepEqual(corners(own), [0xc80000, 0x00c800, 0x0000c8, 0xc8c800]);
  // The same square somewhere else, turned a quarter: with `rest` the picture turns with it.
  const grown = createMaps({ color: flat(32, 32, (x, y) => [x * 8, y * 8, 0]), size: 2.9 }), rest = createMesh(square), turned = createMesh(Float32Array.from(square, (_, i) => { const k = i - i % 3; return [-square[k + 1] + 31.3, square[k] + 7.7, 0][i % 3]; })), there = { camera: { pos: [31.3, 7.7, 9], look: [31.3, 7.7, 0], fov: 50, up: [0, 1, 0] } };
  const a = draw([{ mesh: rest, maps: grown }], { camera: eye(9), cols: 60, rows: 30 }), b = draw([{ mesh: turned, rest, maps: grown }], there), c = draw([{ mesh: turned, maps: grown }], there), near = (p, q) => [16, 8, 0].every((s) => Math.abs((p >> s & 255) - (q >> s & 255)) < 24);
  // (A cell at (x, y) from the middle, two units high for one across, lies at (-y, x) after a quarter turn.)
  let same = 0, slid = 0, n = 0; for (let y = -3; y <= 3; y++) for (let x = -6; x <= 6; x += 2) { const i = a.at(30 + x, 15 + y), j = a.at(30 + 2 * y, 15 - x / 2); n++; if (near(a.hues[i], b.hues[j])) same++; if (near(a.hues[i], c.hues[j])) slid++; }
  assert.ok(same > n * 0.6, `${same} of ${n}`); assert.ok(slid < same * 0.7, `${slid} without`);
});

test("fried-maps: part of a picture comes out as the whole one does there", () => {
  const maps = createMaps({ ...planks({ size: 64 }), size: 3 }), mesh = [{ mesh: wallAt(0), maps }], whole = draw(mesh), grid = createGrid(20, 10); createMeshRenderer().render(grid, { camera: eye(), meshes: mesh, sun: SUN, ambient: [0.2, 0.2, 0.2], outline: false, creases: 0 }, { look, aspect: 2, part: { x: 25, y: 12, cols: 60, rows: 30 } });
  for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) assert.equal(grid.ch[y * 20 + x], whole.grid.ch[whole.at(25 + x, 12 + y)]);
});

test("fried-maps: a picture that was written to is seen with another stamp; two sets share what is the same", () => {
  const color = flat(4, 4, () => [100, 0, 0]), maps = createMaps({ color }), hue = () => { const a = draw([{ mesh: wallAt(0), maps }]); return a.hues[0]; };
  assert.equal(hue(), 0x640000); color.data.fill(200); assert.equal(hue(), 0x640000); color.stamp = 1; assert.equal(hue(), 0xc8c8c8); maps.tint = 0xff8000; assert.equal(hue(), 0xc86400); maps.color = null; assert.equal(hue(), 0xb8b0a0);
});

test("fried-maps: a plain word where something is not what it should be", () => {
  assert.throws(() => createMaps(/** @type {any} */ ({ colour: 1 })), /there is no colour\. The pictures are color, normal/); assert.throws(() => draw([{ mesh: wallAt(0), maps: createMaps({ color: /** @type {any} */ ("a.jpg") }) }]), /color is a picture.*loadMaps/s); assert.throws(() => draw([{ mesh: wallAt(0), maps: { color: 1 } }]), /maps come from fried-maps/);
  assert.throws(() => readObj("hello"), /no faces/); assert.throws(() => readObj("v 0 0 0\nf 1 2 3"), /corner 2, and there are 1/);
});

test("fried-maps: downloaded sets are sorted by their names", async () => {
  const says = { "Bricks076_1K-JPG_Color.jpg": "color", "Bricks076_1K-JPG_NormalGL.jpg": "normal", "Bricks076_1K-JPG_NormalDX.jpg": "flipped", "Bricks076_1K-JPG_Roughness.jpg": "rough", "Bricks076_1K-JPG_AmbientOcclusion.jpg": "shade", "Bricks076_1K-JPG_Displacement.jpg": "height", "red_brick_03_diff_1k.jpg": "color", "red_brick_03_nor_gl_1k.jpg": "normal", "red_brick_03_nor_dx_1k.jpg": "flipped", "red_brick_03_arm_1k.jpg": "packed", "metal_plate_rough_1k.jpg": "rough", "Metal032_1K-JPG_Color.jpg": "color", "Metal032_1K-JPG_Metalness.jpg": "skip", "https://a.b/c/T_Wall_BaseColor.png?normal": "color", "lightmap.png": "light", "holiday.jpg": "" };
  for (const n in says) assert.equal(kindOf(n), says[n], n);
  const seen = [], read = async (s) => { seen.push(typeof s === "string" ? s : s.name); return flat(2, 2, () => [10, 200, 30]); };
  const maps = await loadMaps(["w_diff.jpg", "w_nor_dx.jpg", { name: "w_arm.jpg", size: 9 }, "w_metal.jpg"], { size: 3, read });
  assert.deepEqual(seen.sort(), ["w_arm.jpg", "w_diff.jpg", "w_nor_dx.jpg"]); assert.equal(maps.flip, true); assert.equal(maps.size, 3); assert.equal(maps.shade.data[0], 10); assert.equal(maps.rough.data[0], 200); assert.ok(maps.color && maps.normal);
  const high = await loadMaps({ height: "h.png", gloss: "g.png", color: flat(1, 1, () => [1, 2, 3]) }, { read }); assert.ok(high.normal.data.length === 16 && high.rough.data[0] === 245 && high.color.width === 1);
  assert.ok((await loadMaps("holiday.jpg", { read })).color); await assert.rejects(loadMaps(["a_metal.png"], { read }), /none of these/); await assert.rejects(loadMaps({ bump: "a" }, { read }), /there is no bump/);
});

test("fried-maps: heights make a normal picture, and an OBJ file brings its own coordinates", () => {
  const slope = normalFrom({ width: 8, height: 8, data: Uint8Array.from({ length: 64 }, (_, i) => (i % 8) * 30) }, { deep: 1 }), mid = 4 * (8 * 3 + 3); assert.ok(slope.data[mid] < 100, "what climbs to the right faces left"); assert.equal(slope.data[mid + 1], 128);
  const parts = readObj("# a square and a corner\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nusemtl brick wall\nf 1/1 2/2 3/3 4/4\nusemtl bare\nf -4 -3 -2\n");
  assert.deepEqual(parts.map((p) => [p.name, p.mesh.triangles, !!p.mesh.uv]), [["brick wall", 2, true], ["bare", 1, false]]); assert.deepEqual([...parts[0].mesh.uv], [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]); assert.deepEqual([...parts[0].mesh.normals.slice(0, 3)], [0, 0, 1]);
  assert.deepEqual([...readObj("v 0 0 1\nv 1 0 1\nv 1 2 1\nf 1 2 3", { up: "z" })[0].mesh.positions], [0, 1, -0, 1, 1, -0, 1, 1, -2]);
});

test("fried-light: the hour of the day lights a scene of models as it lights a map", () => {
  const noon = sceneLight(12.5), day = dayAt(12.5), up = -noon.sun.dir[1] * noon.sun.power; for (let k = 0; k < 3; k++) assert.ok(Math.abs(noon.ambient[k] + noon.sun.col[k] * up - day.sky[k] - day.sun[k]) < 0.05, "open ground gets sky and sun");
  assert.ok(sceneLight(7).sun.dir[0] > 0 && sceneLight(18).sun.dir[0] < 0, "in the morning it comes from the left"); assert.ok(sceneLight(7).sun.dir[1] > noon.sun.dir[1], "and lower"); for (let h = 0; h < 24; h++) assert.ok(sceneLight(h).sun.dir[1] < 0);
  const a = sceneLight(9).sun.dir, b = sceneLight(9, { turn: 180 }).sun.dir; assert.ok(Math.abs(a[0] + b[0]) < 1e-9 && Math.abs(a[2] + b[2]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9); assert.deepEqual(sceneLight({ sky: 0xff0000 }).ambient, [1, 0, 0]);
});

test("the maps example: its pictures run on without a seam, and every map can be switched", () => {
  for (const make of [bricks, cobbles, planks, tiles, plate, windows]) {
    const { color } = make({ size: 64 }), at = (x, y) => color.data[(y * 64 + x) * 4], jump = (f) => { let s = 0; for (let i = 0; i < 64; i++) s += f(i); return s / 64; };
    const inside = Math.max(...Array.from({ length: 63 }, (_, x) => jump((y) => Math.abs(at(x, y) - at(x + 1, y))))), seam = jump((y) => Math.abs(at(63, y) - at(0, y))); assert.ok(seam <= inside * 1.5 + 1, `${make.name}: ${seam} against ${inside}`);
  }
  const yard = createYard({ size: 32 }), pictures = new Set(), grid = createGrid(80, 30); for (const on of [[1, 1, 1, 1], [0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]) { ["color", "normal", "rough", "light"].forEach((k, i) => { yard.set[k] = !!on[i]; }); yard.draw(grid); pictures.add(grid.ch.join() + grid.bg.join()); } assert.equal(pictures.size, 6);
});

test("the maps example: on a wide screen it is drawn by the card too and both ways are timed, and it goes on where the card can't", () => {
  const pen = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {}, fillRect() {}, strokeRect() {}, measureText: () => ({ width: 1 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {}, setTransform() {}, createPattern: () => null };
  const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: (kind) => (kind === "2d" ? pen : null) });
  for (const [w, both] of [[360, false], [620, true], [1280, true], [1920, true]]) {
    const dress = () => ({ ...makeCanvas(), getBoundingClientRect: () => ({ left: 0, top: 0, width: Math.floor(Number(w) / 8) * 8, height: 800 }) }), over = dress(), cardCanvas = dress(), drawn = { card: 0, done: 0, fail: false }; let t = 0;
    const app = createApp({ canvas: /** @type {any} */ (dress()), cardCanvas: /** @type {any} */ (cardCanvas), over: /** @type {any} */ (over), size: () => ({ w: Number(w), h: 800, dpr: 1 }), clock: () => (t += 2), makeCanvas, rendererOptions: { makeCanvas, fonts: null }, loopOptions: { raf: () => 0, caf: () => {}, doc: /** @type {any} */ ({}) },
      makeCard: () => /** @type {any} */ ({ lost: false, resize() {}, finish() { drawn.done++; }, render(scene, o) { if (drawn.fail) throw new Error("no such thing"); assert.ok(scene.meshes.length > 10 && scene.sun && o.rules.own.skyRows > 0); drawn.card++; return true; } }) });
    let ms = 0; const run = (n = 2) => { for (let k = 0; k < n; k++) app.loop.tick(ms += 50); }, row = (y) => Array.from(app.hud.ch.slice(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => String.fromCodePoint(c || 32)).join(""), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
    const find = (name) => { for (let y = app.hud.rows - app.plan.foot; y < app.hud.rows; y++) { const x = row(y).indexOf(name); if (x >= 0) return [x, y]; } return null; }, press = (name) => { const [x, y] = find(name); mouse.click([x * 8 + 12, y * 16 + 8]); run(); };
    run(); assert.equal(!!find("TIME BOTH"), both); assert.equal(!!find("CARD"), both); assert.equal(app.onCard, false); if (!both) continue;
    for (const b of app.bars) assert.ok(b.x + b.w <= app.hud.cols && !(b.y === find("CARD")[1] - 1 && b.x < find("TIME BOTH")[0] + 10), `${w}: ${b.id}`);
    press("CARD"); assert.equal(app.onCard, true); assert.ok(drawn.card > 0); assert.equal(cardCanvas.style.visibility, "visible"); app.set.rough = false;
    press("TIME BOTH"); assert.equal(app.timing, true); run(60); assert.equal(app.timing, false); assert.equal(drawn.done, 56); assert.match(app.note, /^4x8 without \/ with maps: today \d.*card \d.* ms$/); assert.ok(app.note.length <= app.hud.cols - 2); assert.equal(app.onCard, true); assert.deepEqual([app.set.color, app.set.rough], [true, false]);
    drawn.fail = true; press("LAMP"); run(); assert.equal(app.onCard, false); assert.equal(cardCanvas.style.visibility, "hidden"); assert.match(app.note, /can't draw this: no such thing/); run(); assert.equal(find("TIME BOTH"), null);
  }
});

test("the maps example: nothing runs off the page, every button does its work, and pictures of one's own go on the wall", async () => {
  const pen = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {}, fillRect() {}, strokeRect() {}, measureText: () => ({ width: 1 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {}, setTransform() {}, createPattern: () => null };
  const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: (kind) => (kind === "2d" ? pen : null) });
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [768, 1024], [1280, 800], [1920, 1080]]) {
    const dress = () => ({ ...makeCanvas(), getBoundingClientRect: () => ({ left: 0, top: 0, width: Math.floor(w / 8) * 8, height: Math.floor(h / 16) * 16 }) }), over = dress(); let asked = 0;
    const app = createApp({ canvas: /** @type {any} */ (dress()), over: /** @type {any} */ (over), size: () => ({ w, h, dpr: 1 }), choose: () => asked++, load: (files, o) => loadMaps(files, { ...o, read: async () => flat(2, 2, () => [9, 9, 9]) }), rendererOptions: { makeCanvas, fonts: null }, loopOptions: { raf: () => 0, caf: () => {}, doc: /** @type {any} */ ({}) } });
    let ms = 0; const run = () => { for (let k = 0; k < 2; k++) app.loop.tick(ms += 50); }, row = (y) => Array.from(app.hud.ch.slice(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => String.fromCodePoint(c || 32)).join(""), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
    const find = (name) => { for (let y = app.hud.rows - app.plan.foot; y < app.hud.rows; y++) { const x = row(y).indexOf(name); if (x >= 0) return [x, y]; } throw new Error(`${w}: no ${name}`); }, press = (name) => { const [x, y] = find(name); mouse.click([x * 8 + 12, y * 16 + 8]); run(); };
    run(); for (const name of ["COLOUR", "NORMAL", "ROUGH", "LIGHT", "NONE", "LAMP", "YOUR OWN", "Sun", "Characters", "Light", "shades"]) find(name);
    for (const b of app.bars) assert.ok(b.x >= 0 && b.x + b.w <= app.hud.cols && b.y + 2 <= app.hud.rows, `${w}: ${b.id}`); for (let k = 1; k < app.bars.length; k++) { const a = app.bars[k - 1], b = app.bars[k]; assert.ok(a.y !== b.y || a.x + a.w <= b.x); }
    press("ROUGH"); assert.equal(app.set.rough, false); press("NONE"); assert.equal(app.set.color, false); press("ALL"); assert.equal(app.set.rough, true); press("LAMP"); assert.equal(app.set.lamp, true); press("YOUR OWN"); assert.equal(asked, 1);
    const hour = app.bars[0]; mouse.click([(hour.x + hour.w - 3) * 8, hour.y * 16 + 20]); run(); assert.ok(app.set.hour > 20, `${w}: ${app.set.hour}`);
    await app.own(["mine_color.png", "mine_rough.png"]); run(); assert.match(app.note, /On the wall and the ball: colour, rough/); press("BACK"); assert.equal(app.note, "");
    await app.own(["mine_metal.png"]); assert.match(app.note, /none of these/);
  }
});
