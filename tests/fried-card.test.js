import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createCardRenderer } from "../addons/fried-card.js";
import { createGrid, TRANSPARENT } from "../addons/fried-grid.js";
import { createLook } from "../addons/fried-look.js";
import { createMaps } from "../addons/fried-maps.js";
import { createMesh } from "../addons/fried-mesh.js";
import { createReflections } from "../addons/fried-reflections.js";
import { createShadows } from "../addons/fried-shadows.js";
import { createApp } from "../examples/graphics-card/app.js";
import { createScene } from "../examples/graphics-card/scene.js";

// A card that takes every order and draws nothing: what fried-card asks of one can be counted, and nothing else is checked here.
// (What it draws is checked by the last test, on a software card where there is one.)
function noCard({ refuse = null, silent = false, aside = false } = {}) {
  const calls = {}, uniforms = [], asked = [], says = { lost: false, errors: [], making: false }; let id = 0;
  const own = {
    shaderSource: (x, text) => { x.text = text; }, getShaderParameter: (x) => !(refuse && refuse.test(x.text)), getShaderInfoLog: () => (silent ? "" : "0:7: no such thing"), attachShader: (p, x) => { (p.parts ||= []).push(x); }, getProgramParameter: (p, q) => { if (aside) asked.push(q); return q === "ACTIVE_UNIFORMS" ? 0 : q === 0x91b1 ? !says.making : !(refuse && p.parts.some((x) => refuse.test(x.text))); }, isContextLost: () => says.lost, getError: () => says.errors.shift() || 0, getExtension: (n) => (aside && n === "KHR_parallel_shader_compile" ? {} : null), getParameter: () => "none",
    // (As a browser: a card that is gone gives no mark to wait for, and asking about none is a mistake.)
    fenceSync: () => (says.lost ? null : { id: ++id }), clientWaitSync: (x) => { if (!x) throw new TypeError("parameter 1 is not of type 'WebGLSync'"); return "ALREADY_SIGNALED"; }, readPixels: (...a) => { if (ArrayBuffer.isView(a[6])) a[6].fill(0); }, getUniformLocation: () => ({}),
  };
  const gl = new Proxy(own, { get: (t, k) => { if (typeof k !== "string") return undefined; if (/^[A-Z][A-Z0-9_]*$/.test(k)) return /^TEXTURE0$/.test(k) ? 0 : k; return (...a) => { calls[k] = (calls[k] || 0) + 1; return t[k] ? t[k](...a) : /^create|^fence/.test(k) ? { id: ++id } : undefined; }; } });
  const heard = {}, canvas = { width: 0, height: 0, style: {}, getContext: (kind) => (kind === "webgl2" ? gl : null), addEventListener: (n, f) => { heard[n] = f; }, removeEventListener: (n) => { delete heard[n]; } };
  return { canvas, calls, gl, uniforms, asked, heard, says, fire: (n) => heard[n]({ preventDefault() {} }) };
}
const pen = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {}, fillRect() {}, measureText: () => ({ width: 1 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, createPattern: () => null };
const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: (kind) => (kind === "2d" ? pen : null) });
const wall = () => ({ mesh: createMesh([-1, -1, -5, 1, -1, -5, 1, 1, -5, -1, -1, -5, 1, 1, -5, -1, 1, -5]), color: 0x40a0c0, id: 3 });
const look = createLook(), camera = { pos: [0, 0, 0], look: [0, 0, -1], fov: 50 };
const make = (options = {}, o = {}) => { const it = noCard(o), card = createCardRenderer({ canvas: it.canvas, makeCanvas, fonts: null, ...options }); return { ...it, card }; };

test("fried-card: null where there is no WebGL2, and a plain word where the canvas isn't one", () => {
  assert.equal(createCardRenderer({ canvas: { getContext: () => null } }), null);
  assert.throws(() => createCardRenderer(/** @type {any} */ ({ canvas: null })), /canvas must be the <canvas> element itself/);
});

test("fried-card: nothing is drawn before it knows its size, and then every picture", () => {
  const { card, canvas, calls } = make(), scene = { camera, meshes: [wall()] };
  assert.equal(card.render(scene, { look }), false);
  assert.equal(card.resize(40, 20, 330, 330, 1), true);
  assert.deepEqual([canvas.width, canvas.height, canvas.style.width], [320, 320, "320px"], "whole pixels a character");
  assert.equal(card.resize(40, 20, 330, 330, 1), false, "the same size once more is no change");
  assert.equal(card.render(scene, { look }), true);
  assert.equal(calls.drawArrays, 3, "faces, characters, paint");
  card.render(scene, { look, small: { per: 2, from: 10 } });
  assert.equal(calls.drawArrays, 3 + 5, "with 2 x 2 small ones: faces twice, characters twice, paint");
  assert.throws(() => card.render(scene, /** @type {any} */ ({})), /takes its characters and inks from a look/);
});

test("fried-card: a model seen twice stays on the card, one that changes goes over again", () => {
  const { card, calls } = make(), a = wall(), b = wall(); card.resize(40, 20, 320, 320, 1);
  const draw = (...meshes) => { card.render({ camera, meshes }, { look }); return [card.stats.triangles, card.stats.moving, card.stats.held]; };
  assert.deepEqual(draw(a, b), [4, 4, 0]);
  assert.deepEqual(draw(a, b), [4, 0, 4]);
  assert.deepEqual(draw(a, wall()), [4, 2, 4], "a new one each time is sent each time");
  // Written anew where it lies, and in the same picture: else it would be drawn after all that is kept, and of two faces in one plane another one would show for a while.
  const none = calls.bufferSubData; for (const color of [0xff0000, 0x00ff00, 0xff0000]) { a.color = color; assert.deepEqual(draw(a), [2, 0, 4], "another colour: sent anew, and it stays"); assert.deepEqual(draw(a), [2, 0, 4]); }
  a.ramp = ["#", "%"]; assert.deepEqual(draw(a), [2, 0, 4]); a.emit = { ch: "*" }; assert.deepEqual(draw(a), [2, 0, 4]); assert.equal(calls.bufferSubData, none + 5, "once for each change, and not once more");
  a.ramp = ["#", "%"]; draw(a); assert.equal(calls.bufferSubData, none + 5, "a list made anew that says the same is no change");
  let sent = 0; for (let k = 0; k < 40; k++) { a.color = k; sent += draw(a)[1]; } assert.ok(sent >= 60, "one that changes in every picture goes over with the picture");
  for (let k = 0; k < 20; k++) draw(a); assert.deepEqual(draw(a), [2, 0, 4], "and is kept again, where it lay before");
});

test("fried-card: a model rewritten where it stands goes over again, and isn't kept while it moves", () => {
  const { card } = make(), a = wall(); card.resize(40, 20, 320, 320, 1);
  const draw = () => { card.render({ camera, meshes: [a] }, { look }); return card.stats.moving; };
  draw(); assert.equal(draw(), 0, "kept");
  for (let k = 0; k < 12; k++) { for (let i = 0; i < a.mesh.positions.length; i += 3) a.mesh.positions[i] += 0.01; assert.equal(draw(), 2, "moved: sent, picture " + k); }
  assert.equal(card.stats.held, 2, "and not kept anew each time");
  for (let k = 0; k < 40; k++) draw(); assert.equal(draw(), 0, "kept once it stands still");
  a.mesh.stamp = 1; assert.equal(draw(), 2, "a stamp of its own says so too"); a.emit = { ch: "*" }; assert.equal(draw(), 2, "so does a light of its own");
});

test("fried-card: what goes over with a picture takes room for itself, not for the most there ever was", () => {
  const it = noCard(), gl = it.canvas.getContext("webgl2"), rooms = [], canvas = { ...it.canvas, getContext: () => new Proxy({}, { get: (_, k) => (k === "bufferData" ? (at, room, kind) => { if (kind === "STREAM_DRAW") rooms.push(room); } : gl[k]) }) };
  const card = createCardRenderer({ canvas, makeCanvas, fonts: null }), many = Array.from({ length: 200 }, wall); card.resize(40, 20, 320, 320, 1);
  card.render({ camera, meshes: many }, { look }); card.render({ camera, meshes: [...many, wall()] }, { look });
  assert.equal(rooms.length, 2); assert.ok(rooms[0] >= 200 * 2 * 3 * 36); assert.equal(rooms[1], 256, "one wall, two triangles");
});

test("fried-card: a stamped model goes by its stamp alone, one without is looked at", () => {
  const { card } = make(), a = wall(), draw = () => { card.render({ camera, meshes: [a] }, { look }); return card.stats.moving; }, move = () => { for (let i = 0; i < 18; i++) a.mesh.positions[i] += 0.1; }; card.resize(40, 20, 320, 320, 1);
  // Its corners are read when it goes over, and not again while its stamp stays.
  let read = 0; const P = a.mesh.positions; a.mesh.positions = new Proxy(P, { get: (t, k) => { if (typeof k === "string" && /^\d+$/.test(k)) read++; const v = t[k]; return typeof v === "function" ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  a.mesh.stamp = 1; for (let k = 0; k < 4; k++) draw(); read = 0; assert.equal(draw(), 0); assert.equal(read, 0, "not one corner looked at");
  move(); read = 0; assert.equal(draw(), 0, "moved under the same stamp: that isn't seen"); assert.equal(read, 0); a.mesh.stamp = 2; assert.equal(draw(), 2, "another stamp: sent"); a.color = 0x123456; assert.equal(draw(), 2, "its colour is still seen");
  delete a.mesh.stamp; for (let k = 0; k < 40; k++) draw(); assert.equal(draw(), 0); move(); assert.equal(draw(), 2, "without a stamp it is looked at again");
});

test("fried-card: a list of characters is known by what is in it, however often it is made anew", () => {
  const { card } = make(), a = wall(); card.resize(40, 20, 320, 320, 1);
  for (let k = 0; k < 200; k++) { a.ramp = [" ", ".", "#"]; card.render({ camera, meshes: [a] }, { look }); }
  assert.equal(card.stats.moving, 0, "the same list made anew is no change");
  assert.equal(card.ramp([" ", ".", "#"]), card.ramp(a.ramp)); assert.notEqual(card.ramp([" ", ".", "#"]), card.ramp(Object.assign([" ", ".", "#"], { flat: true })), "ground that takes its characters from its grain is another");
  assert.equal(card.ramp(" .#"), card.ramp(a.ramp), "a word is a list too");
  for (let k = 0; k < 150; k++) card.ramp(["a", String.fromCodePoint(200 + k)]);
});

test("fried-card: a game's own pictures go to the card once, and what was changed in them after that", () => {
  const { card, calls } = make(), scene = { camera, meshes: [wall()] }, spots = { width: 8, height: 4, data: new Uint8Array(32) }; card.resize(40, 20, 320, 320, 1); card.render(scene, { look });
  const own = { spots, unit: 3 }, sent = () => { calls.texSubImage2D = 0; card.render(scene, { look, rules: { own } }); return calls.texSubImage2D; };
  const none = (card.render(scene, { look }), calls.texSubImage2D = 0, card.render(scene, { look }), calls.texSubImage2D);
  assert.equal(sent(), none + 1); assert.equal(sent(), none); card.put(spots, 2, 1, 3, 2); assert.equal(sent(), none + 1); assert.equal(sent(), none); spots.stamp = 1; assert.equal(sent(), none + 1);
  assert.throws(() => card.render(scene, { look, rules: { own: { spots: { width: 8, height: 4, data: new Uint8Array(7) } } } }), /spots.*8 x 4/);
});

test("fried-card: a layer smeared by itself, for what is seen from a thing that moves along", () => {
  const { card, calls } = make(), scene = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1);
  const draws = (layer) => { calls.drawArrays = 0; card.render(scene, { look, layer }); return calls.drawArrays; }, car = { meshes: [wall()] };
  const sharp = draws(car); assert.equal(draws({ ...car, blur: { by: [30, 0] } }), sharp + 1); assert.equal(draws({ ...car, blur: { by: [0.5, 0] } }), sharp);
});

test("fried-card: what lies over the picture has to be as large as it, and an empty sheet costs nothing", () => {
  const { card, calls } = make(), scene = { camera, meshes: [wall()] }, over = createGrid(40, 20).clear(" ", 0, TRANSPARENT); card.resize(40, 20, 320, 320, 1);
  card.render(scene, { look, over }); assert.equal(calls.drawArrays, 3);
  over.put(3, 3, "word", 0xffffff, TRANSPARENT); card.render(scene, { look, over: { grid: over, at: new Float32Array(800) } }); assert.equal(calls.drawArrays, 7);
  assert.throws(() => card.render(scene, { look, over: createGrid(10, 10) }), /over is 10 x 10 characters and the picture 40 x 20/);
  assert.throws(() => card.render(scene, { look, behind: createGrid(10, 10) }), /behind is 10 characters wide and the picture 40/);
  assert.equal(card.draw(createGrid(10, 10)), false); assert.equal(card.draw(createGrid(40, 20)), true); assert.equal(card.again(), true);
});

test("fried-card: a blur too small to see isn't drawn", () => {
  const { card, calls } = make(), scene = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1);
  for (const [blur, steps] of [[{ grow: 0.1 }, 4], [{ grow: 0.001 }, 3], [{ by: [1, 0] }, 3], [{ by: [30, 0], clear: 40, full: 90 }, 4], [{ grow: 0.1, much: 0 }, 3]]) { calls.drawArrays = 0; card.render(scene, { look, blur }); assert.equal(calls.drawArrays, steps, JSON.stringify(blur)); }
});

test("fried-card: a lost card says so, draws nothing, and mends itself", () => {
  let told = 0; const { card, fire, heard } = make({ changed: () => told++ }), scene = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1); card.render(scene, { look, ask: true });
  const star = card.glyph("*"), list = ["a", "b"], ramp = card.ramp(list);
  fire("webglcontextlost"); assert.equal(card.lost, true); assert.equal(card.render(scene, { look }), false); assert.equal(card.draw(createGrid(40, 20)), false); assert.equal(card.again(), false); assert.equal(card.last, null);
  fire("webglcontextrestored"); assert.equal(card.lost, false); assert.equal(card.render(scene, { look }), true); assert.equal(told, 2);
  assert.deepEqual([card.glyph("*"), card.ramp(list)], [star, ramp], "the numbers a game wrote into its own lines still hold");
  card.destroy(); assert.deepEqual(heard, {}); assert.equal(card.lost, true);
});

test("fried-card: a card that goes away in the middle of a picture, before the browser says so, is a picture less and no more", () => {
  for (const when of ["linkProgram", "fenceSync", "drawArrays"]) {
    const { card, says, fire, calls } = make(), scene = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1);
    // (it goes at its first step, at its last, and while it draws)
    Object.defineProperty(calls, when, { configurable: true, set() { says.lost = true; }, get: () => 0 });
    assert.equal(card.render(scene, { look, ask: true }), false, when); assert.equal(card.render(scene, { look, ask: true }), false); assert.equal(card.lost, true); assert.match(card.trouble.say, /took the graphics card away/); assert.equal(card.trouble.times, 1);
    delete calls[when]; fire("webglcontextlost"); assert.equal(card.trouble.times, 1, "told once"); says.lost = false; fire("webglcontextrestored"); assert.equal(card.render(scene, { look, ask: true }), true, when + ": goes on");
  }
});

test("fried-card: a picture that the card refuses is tried again, and the third in a row is the last", () => {
  const { card, says } = make(), scene = { camera, meshes: [wall()] }, still = []; card.resize(40, 20, 320, 320, 1); card.render(scene, { look }); assert.equal(card.trouble, null);
  // (not asked at every picture, for that holds the page up; but again after another size or a step that is new)
  says.errors = [0x502]; assert.equal(card.render(scene, { look }), true); card.resize(50, 20, 400, 320, 1); assert.equal(card.render(scene, { look }), false); assert.match(card.trouble.say, /refused to draw/); assert.equal(card.render(scene, { look }), true);
  says.errors = [0x502]; assert.equal(card.render(scene, { look, layer: { meshes: [wall()] } }), false, "a step of its own for the layer"); assert.equal(card.render(scene, { look, layer: { meshes: [wall()] } }), true);
  card.resize(60, 20, 480, 320, 1); for (let k = 0; k < 2; k++) { says.errors = [0x505]; still.push(card.render(scene, { look })); } assert.deepEqual(still, [false, false]);
  says.errors = [0x505]; assert.throws(() => card.render(scene, { look }), (e) => /refused a step \(0x505\)/.test(e.message) && /^The graphics card/.test(e.say) && /Card: none\n/.test(e.more) && /60 x 20 characters/.test(e.more) && /the light on the scene \d+ ms/.test(e.more));
});

test("fried-card: an extra that the card doesn't do is left out, and the rest is drawn", () => {
  const maps = createMaps({ color: { width: 2, height: 2, data: new Uint8Array(16).fill(90) } }), scene = { camera, meshes: [{ ...wall(), maps }] }, plain = { camera, meshes: [wall()] };
  const { card } = make({}, { refuse: /mapPictures/ }); card.resize(40, 20, 320, 320, 1); assert.equal(card.render(plain, { look }), true); assert.deepEqual(card.without, []);
  assert.equal(card.render(scene, { look }), true, "in the same picture"); assert.deepEqual(card.without, ["maps"]); assert.match(card.trouble.say, /doesn't do the pictures on models, so they are left out/); assert.match(card.trouble.more, /no such thing/); assert.equal(card.render(scene, { look }), true); assert.equal(card.trouble.times, 1, "asked for once");
  card.retry(); assert.deepEqual(card.without, []); card.render(scene, { look }); assert.equal(card.trouble.times, 2);
  // Of several, only the one that it doesn't do: shadows go, maps stay.
  const some = make({}, { refuse: /linesOf/ }), sunny = { ...scene, sun: { dir: [0, -1, 0] } }; some.card.resize(40, 20, 320, 320, 1); assert.equal(some.card.render(sunny, { look, shadows: createShadows() }), true); assert.deepEqual(some.card.without, ["shadows"]); assert.match(some.card.trouble.more, /with maps and shadows/);
  // (wet ground by itself, then together with all else: whichever step has it in it)
  for (const [refuse, o, without] of [[/glowing/, {}, ["reflections"]], [/floor_/, {}, ["reflections"]], [/linesOf[^]*glowing|glowing[^]*linesOf/, { shadows: createShadows() }, ["reflections"]], [/glowing|linesOf/, { shadows: createShadows() }, ["reflections", "shadows"]]]) {
    const wet = make({}, { refuse }); wet.gl.getExtension = (n) => (n === "EXT_color_buffer_float" ? {} : null); wet.card.resize(40, 20, 320, 320, 1); assert.equal(wet.card.render(sunny, { look, ...o, reflections: createReflections({ rain: 0.5, mirrors: [{ at: [0, -1, 0], up: [0, 1, 0] }] }) }), true, String(refuse)); assert.deepEqual([...wet.card.without].sort(), without, String(refuse));
  }
  // (as a setting: whoever wants to hear of it hears of it)
  const strict = make({ spare: false }, { refuse: /mapPictures/ }).card; strict.resize(40, 20, 320, 320, 1); assert.throws(() => strict.render(scene, { look }), /with maps: 0:7/); assert.deepEqual(strict.without, []);
  // A card lost right after an extra came: without it from then on. Long after: nobody knows why, and it stays.
  for (const [wait, without] of [[3, ["maps"]], [40, []]]) { const it = make(); it.card.resize(40, 20, 320, 320, 1); it.card.render(plain, { look }); for (let k = 0; k < wait; k++) it.card.render(scene, { look }); it.says.lost = true; assert.equal(it.card.render(scene, { look }), false); it.fire("webglcontextlost"); it.says.lost = false; it.fire("webglcontextrestored"); assert.equal(it.card.render(scene, { look }), true); assert.deepEqual(it.card.without, without); }
});

test("fried-card: what was asked comes back at a later picture, and nothing is hidden until then", () => {
  const { card } = make(), scene = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1);
  assert.equal(card.hides([0, 0, -9]), false);
  card.render(scene, { look, ask: true }); assert.equal(card.last, null); card.render(scene, { look, ask: true });
  assert.equal(card.last.picture, 1); assert.equal(card.picture, 2); assert.equal(card.last.depth.length, 800); assert.equal(card.last.fg, null);
  card.last.depth.fill(5); assert.equal(card.hides([0, 0, -9]), true); assert.equal(card.hides([0, 0, -9], 5), false); assert.equal(card.hides([0, 0, -4]), false); assert.equal(card.hides([90, 0, -9]), false, "off the picture"); assert.equal(card.hides([0, 0, 9]), false, "behind the eye");
});

test("fried-card: a mistake in a game's own lines says whose they are", () => {
  const { card } = make({ pick: "void pick(inout Cell c) { nonsense; }" }, { refuse: /nonsense/ }); card.resize(40, 20, 320, 320, 1);
  assert.throws(() => card.render({ camera, meshes: [wall()] }, { look }), (e) => /doesn't take its instructions.*with your `pick`.*no such thing/.test(e.message) && /doesn't take one of the steps/.test(e.say) && /the light on the scene/.test(e.more));
  // (A browser that gives no reason is losing the card: the next picture asks again.)
  const quiet = make({}, { refuse: /./, silent: true }); quiet.card.resize(40, 20, 320, 320, 1); assert.equal(quiet.card.render({ camera, meshes: [wall()] }, { look }), false); assert.match(quiet.card.trouble.more, /no reason given/);
});

test("fried-card: maps go to the card once, a longer step is made for them only when one comes, and a lost card gets them again", () => {
  const { card, calls, fire } = make(), bare = { camera, meshes: [wall()] }; card.resize(40, 20, 320, 320, 1); card.render(bare, { look }); const made = calls.createProgram; card.render(bare, { look });
  assert.equal(calls.createProgram, made); assert.equal(calls.texStorage3D, undefined, "without maps, nothing of them");
  const picture = (v, side = 8) => ({ width: side, height: side, data: new Uint8Array(side * side * 4).fill(v) }), maps = createMaps({ color: picture(90) }), scene = { camera, meshes: [{ ...wall(), maps }] };
  for (let k = 0; k < 4; k++) card.render(scene, { look }); assert.equal(calls.createProgram, made + 1); assert.equal(calls.texStorage3D, 1); assert.equal(calls.texSubImage3D, 4 * 3, "four sizes of it, three sheets each");
  // The same pictures laid another way, and other settings: nothing new to send. Written to, or larger ones: sent.
  scene.meshes.push({ ...wall(), maps: createMaps({ color: maps.color, size: 3, tint: 0xff0000 }) }); maps.bump = 2; card.render(scene, { look }); assert.equal(calls.texSubImage3D, 12);
  maps.color = picture(40); card.render(scene, { look }); assert.equal(calls.texSubImage3D, 24); assert.equal(calls.texStorage3D, 1);
  maps.color = picture(40, 32); card.render(scene, { look }); assert.equal(calls.texStorage3D, 2, "a larger one needs a larger place, and those in use go over again"); const sent = calls.texSubImage3D; assert.equal(sent, 24 + (6 + 4) * 3);
  card.render(scene, { look, maps: false }); card.render(bare, { look }); assert.equal(calls.texSubImage3D, sent); assert.equal(calls.createProgram, made + 1);
  fire("webglcontextlost"); fire("webglcontextrestored"); card.render(scene, { look }); assert.equal(calls.texSubImage3D, sent + 30);
  assert.throws(() => card.render({ camera, meshes: [{ ...wall(), maps: /** @type {any} */ ({ color: 1 }) }] }, { look }), /a model's maps come from fried-maps/);
});

test("fried-card: maps that no model of a picture shows cost it nothing, also after they were shown", () => {
  const { card, calls } = make(), a = wall(), maps = createMaps({ color: { width: 2, height: 2, data: new Uint8Array(16).fill(90) } }); card.resize(40, 20, 320, 320, 1);
  const { ready } = maps; let asked = 0; maps.ready = () => { asked++; return ready(); };
  const draw = () => { const was = { ...calls }; asked = 0; card.render({ camera, meshes: [a] }, { look }); const now = {}; for (const n in calls) if (calls[n] !== was[n]) now[n] = calls[n] - (was[n] || 0); return now; };
  for (let k = 0; k < 4; k++) draw(); const before = draw();
  a.maps = maps; draw(); assert.notDeepEqual(draw(), before); assert.equal(asked, 1, "asked once a picture, however many models show them");
  a.maps = undefined; draw(); assert.deepEqual(draw(), before, "the same calls as before there were any"); assert.equal(asked, 0);
});

test("fried-card: a model with maps that stands still is kept, one that moves goes over with the way its pictures lie", () => {
  const { card } = make(), maps = createMaps({ color: { width: 2, height: 2, data: new Uint8Array(16).fill(90) } }), still = { ...wall(), maps }, rest = wall().mesh; card.resize(40, 20, 320, 320, 1);
  still.mesh = createMesh(still.mesh.positions, { uv: new Float32Array(12) }); const moved = () => ({ mesh: createMesh(rest.positions.map((v) => v + 0.5)), rest, maps, id: 4, color: 1 });
  for (let k = 0; k < 5; k++) assert.equal(card.render({ camera, meshes: [still, moved()] }, { look }), true); assert.deepEqual([card.stats.held, card.stats.moving], [2, 2]);
  maps.size = 3; card.render({ camera, meshes: [still, moved()] }, { look }); assert.equal(card.stats.moving, 2, "its settings are not part of the model");
  still.maps = null; card.render({ camera, meshes: [still] }, { look }); assert.equal(card.stats.moving, 0, "without them it is written anew where it lies");
});

test("fried-card: shadows cost nothing until they are asked for, and a lost card gets them again", () => {
  const { card, calls, fire } = make(), shadows = createShadows(), sun = { dir: [0, -1, 0] }, lights = [{ p: [0, 2, 0] }, { p: [1, 2, 0] }, { p: [2, 2, 0] }], scene = { camera, sun, lights, meshes: [wall(), { ...wall(), emit: true }, { ...wall(), shadow: false }] }, drawn = (o = {}) => { const was = calls.drawArraysInstanced || 0; assert.equal(card.render(scene, { look, ...o }), true); return (calls.drawArraysInstanced || 0) - was; };
  card.resize(40, 20, 320, 320, 1); assert.equal(drawn(), 0); const made = calls.createProgram; assert.equal(drawn({ shadows: createShadows({ on: false }) }), 0); assert.equal(calls.createProgram, made);
  assert.equal(drawn({ shadows }), 3, "the wall alone, to the sun and to two lamps"); assert.equal(calls.createProgram, made + 2); shadows.lamps = 0; assert.equal(drawn({ shadows }), 1); assert.equal(drawn({ shadows, layer: { meshes: [wall()] } }), 4, "the scene's and the layer's, onto each other"); assert.equal(drawn({ shadows: createShadows({ lamps: 0, also: [wall()] }) }), 2); const more = calls.createProgram; assert.equal(drawn(), 0); assert.equal(calls.createProgram, more);
  fire("webglcontextlost"); fire("webglcontextrestored"); assert.equal(drawn({ shadows }), 1); assert.throws(() => card.render(scene, { look, shadows: /** @type {any} */ ({}) }), /shadows come from fried-shadows/);
});

test("fried-card: reflections cost nothing until something reflects, a view for each mirror that shows, and none on a card that can't keep one", () => {
  const { card, calls, fire, gl } = make(), low = { at: [0, -1, 0], up: [0, 1, 0] }, s = createReflections({ rain: 0.5, mirrors: [low] }), floor = { mesh: createMesh([-9, -1, 9, 9, -1, 9, 9, -1, -9, -9, -1, 9, 9, -1, -9, -9, -1, -9]) }, scene = { camera, meshes: [wall(), floor] }, drawn = (o = {}) => { const was = calls.drawArrays; assert.equal(card.render(scene, { look, ...o }), true); return calls.drawArrays - was; }, none = () => null;
  card.resize(40, 20, 320, 320, 1); drawn(); const plain = drawn(), made = calls.createProgram; assert.equal(drawn({ reflections: createReflections() }), plain); assert.equal(calls.createProgram, made, "dry, and nothing says it reflects");
  gl.getExtension = (n) => (n === "EXT_color_buffer_float" ? {} : null); const one = drawn({ reflections: s }) - plain; assert.ok(one > 0); assert.equal(calls.createProgram, made + 3, "the mirror's faces, its light, and characters that reflect"); s.mirrors = [...s.mirrors, { at: [0, 50, 0], up: [0, 1, 0] }]; assert.equal(drawn({ reflections: s }) - plain, one, "nothing lies in the second");
  s.mirrors = []; assert.equal(drawn({ reflections: s }), plain); s.mirrors = [low]; gl.getExtension = none; assert.equal(drawn({ reflections: s }), plain, "the sky and the lamps are all it has then");
  fire("webglcontextlost"); fire("webglcontextrestored"); drawn(); assert.deepEqual(card.without, ["reflections"], "the card went right after they came"); card.retry(); assert.ok(drawn({ reflections: s }) >= plain); assert.throws(() => card.render(scene, { look, reflections: /** @type {any} */ ({}) }), /reflections come from fried-reflections/);
});

test("the graphics card example: both ways draw the same drive, and without a card it says so", () => {
  const scene = createScene({ length: 300 }), { card } = make(), grid = createGrid(60, 24); while (scene.ready()); card.resize(60, 24, 480, 384, 1); scene.small = 60;
  scene.present(grid, { cell: 8 }); assert.ok(grid.ch.some((c) => c !== 32)); assert.equal(scene.onCard(card, 60, 24, { per: 2, blur: 0.1 }), true); assert.ok(card.stats.triangles > 100);
  const dress = () => ({ ...makeCanvas(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 600 }) });
  const app = createApp({ canvas: /** @type {any} */ (dress()), cardCanvas: /** @type {any} */ (dress()), over: /** @type {any} */ (dress()), size: () => ({ w: 280, h: 600, dpr: 2 }), rendererOptions: { makeCanvas, fonts: null }, sceneOptions: { length: 300 }, makeCanvas, makeCard: () => null, loopOptions: { raf: () => 0, caf: () => {}, doc: /** @type {any} */ ({}) } });
  for (let t = 16; t < 400; t += 16) app.loop.tick(t);
  assert.equal(app.way, "today"); assert.match(app.trouble, /no WebGL2/);
});

// (A browser on Windows writes every part out at every place that calls it, and takes four times as long over twice the length: a step of 80 lines held one page for seconds.)
test("fried-card: a step that lights characters has each long part in it once, holds one look, and draws on one picture", () => {
  const taken = [], it = noCard(), was = it.gl.shaderSource, gl = new Proxy(it.gl, { get: (t, k) => (k === "shaderSource" ? (x, text) => { taken.push(text); return was(x, text); } : t[k]) });
  const card = createCardRenderer({ canvas: { ...it.canvas, getContext: () => gl }, makeCanvas, fonts: null, pick: "void pick(inout Cell c) { c.tone *= .5; }" }); card.resize(20, 10, 160, 160, 1);
  const camera = { pos: [0, 0, 0], look: [0, 0, -1], fov: 50 }, scene = { camera, sun: { dir: [0, -1, 0] }, meshes: [wall()] }, lights = () => taken.filter((t) => t.includes("Cell c = "));
  card.render(scene, { look: createLook("scratch") }); assert.equal(lights().length, 1);
  card.render(scene, { look: createLook("scratch"), shadows: createShadows(), layer: { meshes: [wall()] } }); card.render(scene, { look: createLook("phosphor") }); card.render(scene, { look: createLook("phosphor") });
  assert.equal(lights().length, 4, "one for the look, one with shadows, one for the layer, one for the other look, and none made twice");
  for (const text of lights()) {
    const main = text.slice(text.lastIndexOf("void main()")), calls = (k) => main.split(new RegExp("\\b" + k + "\\(")).length - 1;
    for (const k of ["pick", "ruled", "backed", "band"]) assert.equal(calls(k), 1, k); assert.ok(calls("surface") <= 2); assert.equal(calls("fold") + calls("farther"), 0);
    assert.equal(text.match(/layout\(location = \d\) out/g).length, 1); assert.match(text, /const int kind = [0-3];/); assert.doesNotMatch(text, /uniform int kind/);
  }
  const all = new Map(); for (const t of taken) all.set(t, (all.get(t) || 0) + 1); assert.ok([...all].every(([t, n]) => n === 1 || /gl_Position/.test(t)));
  card.destroy();
});

test("fried-card: with beside the steps are made while the page goes on, all those of a picture at once, and nothing is asked that waits", () => {
  const look = createLook("scratch"), scene = { camera: { pos: [0, 0, 0], look: [0, 0, -1], fov: 50 }, sun: { dir: [0, -1, 0] }, meshes: [wall()] }, on = (o, how = {}) => { const it = noCard(o), card = createCardRenderer({ canvas: it.canvas, makeCanvas, fonts: null, beside: true, ...how }); card.resize(20, 10, 160, 160, 1); return { ...it, card }; };
  const { card, calls, says, asked } = on({ aside: true }); says.making = true;
  for (let k = 0; k < 30; k++) assert.equal(card.render(scene, { look }), false); assert.equal(calls.linkProgram, 2, "the faces and the painting, begun once"); assert.ok(asked.every((q) => q === 0x91b1)); assert.equal(calls.getShaderParameter || 0, 0); assert.equal(card.trouble, null);
  says.making = false; assert.equal(card.render(scene, { look }), true); assert.equal(calls.linkProgram, 3);
  // An extra, with a layer: its four steps at once. And the picture without them is there all the while.
  says.making = true; const shadows = createShadows(), more = { look, shadows, layer: { meshes: [wall()] } }, drawn = calls.drawArrays; assert.equal(card.render(scene, more), false); assert.equal(calls.linkProgram, 7); assert.equal(calls.drawArrays, drawn, "nothing is drawn of a picture that waits");
  assert.equal(card.render(scene, { look }), true); for (let k = 0; k < 30; k++) card.render(scene, more); assert.equal(calls.linkProgram, 7); says.making = false; assert.equal(card.render(scene, more), true); assert.equal(calls.linkProgram, 7);
  // (It came with this picture, however long it was waited for: a card that goes right after it goes for it.)
  says.lost = true; assert.equal(card.render(scene, more), false); assert.deepEqual(card.without, ["shadows"]); card.destroy();
  // A step that is refused is left out as ever, and made once.
  const sore = on({ aside: true, refuse: /linesOf/ }); assert.equal(sore.card.render(scene, { look, shadows }), true); assert.deepEqual(sore.card.without, ["shadows"]); sore.card.destroy();
  const bad = on({ aside: true, refuse: /Cell c = / }); assert.throws(() => bad.card.render(scene, { look }), /doesn't take its instructions/); const n = bad.calls.linkProgram; assert.throws(() => bad.card.render(scene, { look })); assert.equal(bad.calls.linkProgram, n); bad.card.destroy();
  // A browser that can't: at once. And a page that didn't ask for it is never told to wait.
  const old = on({}); old.says.making = true; assert.equal(old.card.render(scene, { look }), true); old.card.destroy();
  const plain = on({ aside: true }, { beside: false }); plain.says.making = true; assert.equal(plain.card.render(scene, { look }), true); assert.ok(!plain.asked.includes(0x91b1)); plain.card.destroy();
});

test("fried-card: many still models go over in one order where the browser has one for it, the same runs as one by one", () => {
  const camera = { pos: [0, 0, 0], look: [0, 0, -1], fov: 50 }, all = Array.from({ length: 5 }, wall), look = createLook("scratch"), runs = [[], []];
  for (const multi of [0, 1]) {
    const it = noCard(), own = it.gl.getExtension, gl = new Proxy(it.gl, { get: (t, k) => (k === "getExtension" ? (n) => (multi && n === "WEBGL_multi_draw" ? { multiDrawArraysWEBGL: (_, f, a, c, b, n) => { for (let k = 0; k < n; k++) runs[1].push([f[a + k], c[b + k]]); } } : own(n)) : k === "drawArrays" ? (_, f, n) => { if (!multi) runs[0].push([f, n]); } : t[k]) });
    const card = createCardRenderer({ canvas: { ...it.canvas, getContext: () => gl }, makeCanvas, fonts: null }); card.resize(20, 10, 160, 160, 1);
    card.render({ camera, meshes: all }, { look }); card.render({ camera, meshes: all }, { look }); runs[multi].length = 0; card.render({ camera, meshes: [all[0], all[2], all[4]] }, { look }); card.destroy();
  }
  const still = runs[0].slice(0, 3); assert.deepEqual(still.map((r) => r[1]), [6, 6, 6]); assert.deepEqual(runs[1], still);
});

test("fried-card draws what fried-mesh and fried-grid draw (on Mesa's software card, where there is one)", { timeout: 180000 }, (t) => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL("./helpers/card-compare.mjs", import.meta.url)), "--json"], { encoding: "utf8" });
  if (run.status === 77) return t.skip(run.stdout.trim());
  assert.equal(run.status, 0, run.stderr.slice(0, 2000));
  const rows = JSON.parse(run.stdout.trim().split("\n").pop()); assert.ok(rows.length > 25);
  // (Which triangle covers a character's middle right at an edge, and a colour that lies on the border of two steps, may differ. With maps more colours lie there.)
  for (const r of rows) { assert.ok(r.near >= 99.7, `${r.name}: ${r.near}% about the same`); assert.ok(r.same >= (/wet|water/.test(r.name) ? 94 : r.name.includes("maps") ? 97 : 98), `${r.name}: ${r.same}% the same`); assert.ok(r.depth >= 99.9 && r.ids >= 99.9, `${r.name}: how far ${r.depth}%, whose ${r.ids}%`); assert.equal(r.error, 0, r.name); }
});
