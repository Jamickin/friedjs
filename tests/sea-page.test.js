// The page examples/sea: every button and bar whole and doing its work at every size, with a graphics card and without, and what floats keeps floating.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp, forceOf } from "../examples/sea/app.js";
import { createFloats, KINDS, NAMES } from "../examples/sea/floats.js";
import { COAST, createLand, ground } from "../examples/sea/land.js";
import { blown, createSea } from "../addons/fried-sea.js";
import { MATERIALS } from "../addons/fried-materials.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
function page(w, h, makeCard = null, still = false) {
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const c = canvas(), over = canvas(), cardCanvas = makeCard ? canvas() : null; let ms = 0; const app = createApp({ canvas: c, cardCanvas, over, size: () => ({ w, h, dpr: 1 }), still, clock: () => (ms += 0.01), loopOptions: { raf: () => 0, caf: none }, makeCanvas: canvas, rendererOptions: { fonts: null, makeCanvas: canvas }, ...(makeCard ? { makeCard } : {}) }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) app.loop.tick((ms += 1000 / 60)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (k) => k || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + (x * r.width) / app.hud.cols, r.top + (y * r.height) / app.hud.rows]; }, press = (name) => { for (let y = app.hud.rows - 1; y > 1; y--) { const x = line(y).indexOf(name); if (x >= 0) { mouse.click(spot(x + 1.5, y + 0.5)); run(0.5); assert.equal(line(1).trim(), app.says, "the whole line can be read"); return; } } assert.fail(`no ${name}`); };
  const bar = (id, t) => { const b = app.bars.find((o) => o.id === id); mouse.click(spot(b.x + 1 + t * (b.w - 3), b.y + 1.5)); run(0.5); }; run(1); return { app, c, over, cardCanvas, mouse, run, line, all, spot, press, bar };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the sea's page at ${w} x ${h}: nothing spills over, and each button and bar does its work`, () => {
  const drawn = { on: 0, fail: false }, p = page(w, h, () => /** @type {any} */ ({ lost: false, resize: none, finish: none, render(scene, o) { if (drawn.fail) throw new Error("no such thing"); assert.ok(scene.meshes.length > 10 && scene.sun && o.rules.own.skyRows > 0); drawn.on++; return true; } })), { app } = p, r = p.over.getBoundingClientRect(), q = p.c.getBoundingClientRect();
  assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h); assert.ok((3 * r.height) / app.hud.rows >= 40 && app.plan.each * (r.width / app.hud.cols) >= 44, "big enough for a finger"); assert.ok(app.grid.cols * app.grid.rows <= 27000); assert.ok((app.hud.rows - 2 - app.plan.foot) / app.hud.rows > 0.4, "room for the sea"); assert.ok(q.top >= (2 * r.height) / app.hud.rows - 1);
  for (const name of ["+ crate", "beside", "mirror", "8-bit", "measure", "coast", "card", "Wind", "Hour", "Characters", "Fresh breeze"]) assert.ok(p.all().includes(name), name);
  // No button's words run into its edge, and none lies over another.
  const foot = Array.from({ length: app.plan.foot }, (_, y) => p.line(app.hud.rows - app.plan.foot + y)).join("\n"); for (const name of ["crate", "beside", "mirror", "8-bit", "measure", "coast", "card"]) assert.equal(foot.split(name).length, 2, name);
  const n = app.floats.list.length; p.press("+ crate"); assert.equal(app.floats.list.length, n + 1); assert.match(p.line(1), /pine crate/); p.press("beside"); assert.equal(app.set.view, "ride"); p.press("ride"); assert.equal(app.set.view, "above"); assert.ok(app.eye.pos[1] > 50); p.press("above"); assert.equal(app.set.view, "beside"); p.press("mirror"); assert.ok(app.last.scene.meshes[0].reflect > 0); p.press("mirror"); assert.equal(app.last.scene.meshes[0].reflect, undefined); p.press("8-bit"); assert.ok(p.all().includes("smooth")); p.press("smooth");
  p.press("coast"); assert.ok(app.sea.coast && app.cloth.triangles > 100 && app.last.scene.meshes.some((e) => e.mesh.name === "land")); assert.ok(p.all().includes("open sea")); for (const v of ["beside", "ride", "above"]) { p.run(0.3); p.press(v); } p.press("open sea"); assert.ok(!app.sea.coast && !app.last.scene.meshes.some((e) => e.mesh.name === "land"));
  p.press("card"); assert.ok(app.onCard && drawn.on > 0); assert.equal(p.c.style.visibility, "hidden"); assert.equal(p.cardCanvas.style.visibility, "visible"); drawn.fail = true; p.run(0.5); assert.ok(!app.onCard && p.c.style.visibility === "visible", "a card that can't is left"); drawn.fail = false;
  p.bar("wind", 1); assert.equal(app.set.wind, 32); p.run(3.2); assert.match(p.line(0), /^ Violent storm .*waves 9\.0 m $/); p.bar("wind", 0); p.run(3.2); assert.match(p.line(0), /^ Calm .*waves 0 m $/); p.bar("hour", 0.5); assert.equal(app.set.hour, 12); assert.ok(p.all().includes("12:00")); p.bar("width", 0.99); assert.ok(app.set.width <= 4); p.bar("width", 0.01); assert.equal(app.set.width, 12); p.bar("width", 0.65); p.bar("wind", 0.4);
  // Dragging turns the eye, and a tap on the water drops something there.
  const { yaw } = app.set, k = app.floats.list.length, [x, y] = p.spot(app.hud.cols / 2, 8); p.mouse.drag([[x, y], [x + 30, y], [x + 60, y]]); p.run(0.1); assert.notEqual(app.set.yaw, yaw); assert.equal(app.floats.list.length, k); p.mouse.click(p.spot(app.hud.cols / 2, app.hud.rows - app.plan.foot - 3)); assert.equal(app.floats.list.length, k + 1);
  // Measuring ends by itself, says every part, and goes away.
  p.press("measure"); for (let i = 0; i < 400 && app.busy; i++) p.run(0.05); assert.ok(!app.busy && app.told.length >= 6); p.run(0.5); for (const s of app.told) assert.ok(s.length <= app.hud.cols - 2 && !/NaN|undefined/.test(s), s); for (const s of ["sea, ", "200 ships asking", "things afloat", "by the card", "16.7"]) assert.ok(p.all().includes(s), s); p.mouse.click([w / 2, h / 3]); p.run(0.5); assert.equal(app.told, null);
  for (let i = 0; i < app.hud.rows; i++) assert.equal(p.line(i).length, app.hud.cols);
});

test("the sea's page without a graphics card: six buttons, and the same sea", () => { const p = page(360, 740); assert.equal(p.app.card, null); assert.equal(p.app.plan.many, 6); assert.ok(!/ card /.test(p.all())); p.press("measure"); for (let i = 0; i < 400 && p.app.busy; i++) p.run(0.05); assert.ok(p.app.told && !p.app.told.some((s) => /card/.test(s))); });

test("what floats lies as deep as its weight says, gets up again, and what is heavier than water is gone", () => {
  const sea = createSea({ water: MATERIALS["sea water"] }), floats = createFloats(sea); NAMES.forEach((name, i) => floats.add(name, i * 8, 0)); for (let i = 0; i < 1800; i++) { sea.step(1 / 60); floats.step(1 / 60); }
  for (const b of floats.list) { const due = b.mass / (b.room * sea.thick); assert.ok(Math.abs(b.wet - due) < 0.03, `${b.name}: ${b.wet} of it under, not ${due}`); } assert.equal(floats.list.length, NAMES.length - 1); assert.ok(!floats.list.some((b) => b.name === "cannon"));
  const buoy = floats.list.find((b) => b.name === "buoy"); buoy.turn = [0.95, 0, 0, 0.31]; for (let i = 0; i < 1200; i++) { sea.step(1 / 60); floats.step(1 / 60); } assert.ok(buoy.R[4] > 0.95, "the buoy stands up again"); assert.ok(Object.values(KINDS).every((k) => MATERIALS[k.stuff]));
});

test("the sea's page: pounded in a hurricane for two minutes, nothing gets lost in numbers and no more than fourteen float", () => {
  const p = page(280, 653), { app } = p; p.bar("wind", 1); let n = 11; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) { app.drop(r(), r()); if (i % 10 === 0) p.press(app.set.view); if (i % 25 === 0) p.bar("wind", r()); p.run(1); assert.ok(app.floats.list.length <= 14); for (const b of app.floats.list) assert.ok(Number.isFinite(b.at[0] + b.at[1] + b.at[2] + b.turn[3]) && b.at[1] < sea(app, b) + 9, `${b.name} at ${b.at}`); assert.ok(Number.isFinite(app.eye.pos[0] + app.eye.pos[1]) && app.eye.pos[1] > app.sea.level(app.eye.pos[0], app.eye.pos[2]) - 1, "the eye keeps above the water"); } assert.equal(forceOf(33), "hurricane");
});
const sea = (app, b) => app.sea.level(b.at[0], b.at[2]);

test("the sea's page with its coast: what floats is washed ashore and stays there, and who wants less motion gets a sea that waits", () => {
  const sea = createSea({ ...blown(12), water: MATERIALS["sea water"], coast: COAST }), floats = createFloats(sea); floats.add("crate", 82, 36); floats.add("cask", 80, 30); floats.add("raft", 0, 0); floats.add("cannon", 88, 0);
  for (let i = 0; i < 60 * 120; i++) { sea.step(1 / 60); floats.step(1 / 60); for (const b of floats.list) assert.ok(Math.hypot(...b.v) < 12 && b.at[1] > ground(b.at[0], b.at[2]) - 1, `${b.name} at ${b.at}`); } assert.equal(floats.list.length, 4); const [crate] = floats.list; assert.ok(sea.deep(crate.at[0], crate.at[2]) < 1.2, "the crate came to the beach");
  const p = page(360, 740, null, true); p.run(1); assert.equal(p.app.sea.time, 0); p.press("coast"); p.run(1); assert.ok(p.app.sea.time > 0.5);
  let n = 0; for (const e of createLand()) { assert.ok(e.mesh.triangles > 50); for (let t = 0; t < e.mesh.triangles * 3; t++) { const [x, y, z] = e.mesh.positions.subarray(t * 3); if (Math.abs(x) <= 260 && Math.abs(z) <= 260) { assert.ok(Math.abs(y - ground(x, z)) < 1e-4); n++; } } } assert.ok(n > 1000);
});
