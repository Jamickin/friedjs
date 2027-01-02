// The page examples/camera: everything fits at every size and does its work, a pinch goes right up to a ship, and the pictures hold what they should.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/camera/app.js";
import { ground } from "../examples/camera/scene.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
function page(w, h, calm = false) {
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const c = canvas(), over = canvas(); let ms = 0; const app = createApp({ canvas: c, over, size: () => ({ w, h, dpr: 1 }), calm, clock: () => ms, pointerOptions: { now: () => ms }, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } }), [a, b] = [1, 2].map((id) => createMouse(app.hands.props, { target: over, type: "touch", id }));
  const run = (s) => { const hz = s < 0.5 ? 30 : 15; for (let i = 0; i < Math.max(1, Math.round(s * hz)); i++) app.loop.tick((ms += 1000 / hz)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (k) => k || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const press = (name, wait = 0.3) => { for (let y = app.hud.rows - 1; y > 1; y--) { const x = line(y).search(name); if (x >= 0) { const r = over.getBoundingClientRect(); a.click([r.left + ((x + 1.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]); run(wait); assert.equal(line(1).trim(), app.says, "the whole line can be read"); return; } } assert.fail(`no ${name}`); };
  const pinch = (x, y, by) => { a.down(0, [x - 24, y]); b.down(0, [x + 24, y + 8]); for (let i = 1; i <= 24; i++) { const d = 24 * by ** (i / 24); a.move([x - d, y]); b.move([x + d, y + 8]); run(1 / 60); } b.up(); a.up(); run(0.6); };
  const where = (s, up = 3) => { const q = app.cam.project(s.x, s.y + up, s.z); return [app.box.left + q.x, app.box.top + q.y]; }; run(0.5); return { app, c, over, a, b, run, line, all, press, pinch, where };
}
const NAMES = [/a ship/, /the cat/, /all ships|all/, /island/, /from above|map/, /blast/, /back/, /smooth/, /finer/];

for (const [w, h] of [[280, 653], [360, 657], [390, 844], [740, 360], [768, 1024], [1440, 900]]) test(`the camera's page at ${w} x ${h}: nothing spills over, and each button does its work`, () => {
  const p = page(w, h), { app } = p, { cam } = app, r = p.over.getBoundingClientRect(), box = app.box; assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h); assert.ok((3 * r.height) / app.hud.rows >= 40 && app.plan.each * (r.width / app.hud.cols) >= 44, "big enough for a finger"); assert.ok((app.hud.rows - 2 - app.plan.foot) / app.hud.rows > 0.5, "room for the picture"); assert.ok(box.left <= 0 && box.left + box.w >= w);
  for (const name of NAMES) assert.match(p.all(), name); const first = cam.view(), inPicture = ([x, y]) => x >= 0 && x <= w && y >= box.top && y <= box.top + box.h - box.hidden - (app.chosen ? 80 : 0) + 1;
  p.press(/a ship/, 2.6); const ship = app.chosen; assert.equal(cam.following, ship); assert.ok(inPicture(p.where(ship))); assert.ok(ship.stage >= 2); assert.match(p.all(), new RegExp(ship.name)); assert.match(p.all(), /let go/); p.press(/with her/, 2); assert.ok(cam.keeps); p.press(/let go/, 0.5); assert.equal(app.chosen, null); assert.equal(cam.following, null);
  p.press(/the cat/, 2.6); assert.equal(app.world.ships[0].stage, 3); assert.ok(cam.away < 3); p.press(/back/, 2.6); assert.ok(cam.away > 5); p.press(/all ships|all/, 2.6); for (const s of app.world.ships) assert.ok(inPicture(p.where(s)), s.name);
  p.press(/island/, 2.6); assert.ok(cam.away < 81 && cam.away > 79); p.press(/from above|map/, 2.6); assert.ok(cam.tilt > 88); p.press(/back/, 2.6); assert.ok(cam.tilt < 40); const look = [...cam.camera.look]; p.press(/blast/, 0.15); assert.ok(Math.hypot(...cam.camera.look.map((v, i) => v - look[i])) > 0.05); p.run(3); assert.equal(app.world.blasts.length, 0);
  p.press(/smooth/); assert.ok(cam.smooth); assert.match(p.all(), /8-bit/); p.press(/8-bit/); assert.equal(cam.smooth, null); const many = app.view.cols; p.press(/finer/); assert.ok(app.view.cols > many); p.press(/finer/); p.press(/finer/); assert.equal(app.view.cols, many);
  for (let i = 0; i < 9 && cam.back(); i++) p.run(2.6); const now = cam.view(); for (const k of ["x", "z", "away", "tilt"]) assert.ok(Math.abs(now[k] - first[k]) < 0.1, `${k} ${now[k]} ${first[k]}`);
  for (let i = 0; i < app.hud.rows; i++) assert.equal(p.line(i).length, app.hud.cols);
});

test("the camera's page: three pinches from the bay to her deck, a tap on her, and a look at the land from the side without going under", () => {
  const p = page(360, 657), { app } = p, { cam } = app, s = app.world.ships[0]; for (let k = 0; k < 3; k++) { const [x, y] = p.where(s); p.pinch(x, y, 3.4); const q = p.where(s); assert.ok(Math.abs(q[0] - x) < 40 && Math.abs(q[1] - y) < 50, `she stays there: ${[x, y]} ${q}`); p.a.drag([q, [180, 220], [180, 220]], 0, { between: () => p.run(0.3) }); p.run(1.5); } assert.ok(cam.away < 7, `${cam.away}`); assert.ok(cam.y > 1, `up on her: ${cam.y}`); assert.equal(s.stage, 3);
  p.press(/all/, 2.6); const [x, y] = p.where(app.world.ships[1]); p.a.click([x, y]); p.run(2); assert.equal(app.chosen, app.world.ships[1]);
  p.press(/island/, 2.6); cam.turnBy(0, -60); for (let i = 0; i < 24; i++) { cam.turnBy(15); p.run(0.5); const [a, b, c] = cam.camera.pos; assert.ok(b > ground(a, c), "over the land"); }
});

test("the camera's page: sailing with her, a thumb that pulls and then holds turns the picture evenly", () => {
  const p = page(360, 657), { app } = p; p.press(/a ship/, 2.6); const ship = app.chosen; p.press(/with her/, 2.6); const off = () => ((app.cam.yaw + (ship.yaw * 180) / Math.PI + 540 + 3600) % 360) - 180; let was = off(), most = 0;
  p.a.down(0, [180, 260]); for (let i = 0; i < 60; i++) { if (i < 30 || i % 3 === 0) p.a.move([180 + Math.min(i, 30) * 2, 260 + (i % 2) * 0.2]); p.run(0.03); const v = ((off() - was + 540) % 360) - 180; most = Math.max(most, Math.abs(v)); assert.ok(v < 0.1, `back by ${v}`); was = off(); } p.a.up(); assert.ok(most < 9, `${most} degrees in one picture`); assert.equal(app.cam.following, ship);
});

test("the camera's page for who wants less motion: each place at once, and nothing shakes", () => { const p = page(360, 657, true); p.press(/island/, 0.05); assert.ok(Math.abs(p.app.cam.away - 80) < 0.01); const look = [...p.app.cam.camera.look]; p.press(/blast/, 0.15); assert.deepEqual(p.app.cam.camera.look, look); });
