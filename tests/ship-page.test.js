// The page examples/ship: every button whole and doing its work at every size, and a ship that can be holed, loaded, blown up and sunk.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/ship/app.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
function page(w, h) {
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const c = canvas(), over = canvas(); let ms = 0; const app = createApp({ canvas: c, over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) app.loop.tick((ms += 1000 / 60)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (k) => k || 32));
  const press = (name) => { for (let y = app.hud.rows - 1; y > 2; y--) { const x = line(y).indexOf(name); if (x >= 0) { const r = over.getBoundingClientRect(); mouse.click([r.left + ((x + 1.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]); run(0.05); assert.equal(line(1).trim(), app.says, "the whole line can be read"); return; } } assert.fail(`no ${name}`); };
  const at = (x, y) => { const r = c.getBoundingClientRect(), e = app.eye; mouse.click([r.left + ((x - e.x) / e.u / app.grid.cols) * r.width, r.top + (1 - (y - e.y) / e.v / app.grid.rows) * r.height]); run(0.05); };
  run(1); return { app, c, over, run, line, press, at };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the ship's page at ${w} x ${h}: nothing spills over, and each button does its work`, () => {
  const p = page(w, h), { app } = p, r = p.over.getBoundingClientRect(), q = p.c.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h); assert.ok((3 * r.height) / app.hud.rows >= 40, "big enough for a finger"); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`); assert.ok(q.top >= (3 * r.height) / app.hud.rows - 1);
  const all = () => Array.from({ length: app.hud.rows }, (_, y) => p.line(y)).join("\n"); for (const name of ["cannon", "powder", "load", "current", "swell", "pump", "new ship", "8-bit", "sound"]) assert.ok(all().includes(name), name);
  // The whole ship is in the picture, and some sea on either side.
  const wide = app.grid.cols * app.eye.u, tall = app.grid.rows * app.eye.v; assert.ok(app.ship.x0 > app.eye.x && app.ship.x1 < app.eye.x + wide); assert.ok(app.ship.y1 < app.eye.y + tall && app.ship.y0 > app.eye.y);
  p.press("current"); assert.match(p.line(1), /1\.3 metres/); p.press("right"); p.press("left"); assert.match(p.line(1), /whirl/); p.press("whirl"); assert.equal(app.current.parts.length, 0); p.press("swell"); assert.ok(all().includes("storm")); p.press("storm"); p.press("calm"); p.press("8-bit"); p.press("pump"); p.press("pump"); assert.ok(all().includes("smooth")); p.press("smooth"); p.press("sound"); assert.ok(all().includes("no sound")); p.press("no sound");
  p.press("load"); p.at(app.ship.x - 2, 4); assert.equal(app.solids.list.length, 2); p.run(3); assert.match(p.line(0), /^ afloat 2 of 2/); p.press("cannon"); const before = app.ship.shapes.length; p.at(app.ship.x + 3, app.ship.y - 0.3); p.run(1); assert.ok(app.ship.shapes.length < before, "shot"); assert.ok(app.ship.rooms.some((o) => o.gaps.length)); p.press("powder"); p.at(app.ship.x - 1, app.ship.y - 0.4); p.run(1); assert.ok(app.solids.list.length > 8); p.press("new ship"); assert.equal(app.solids.list.length, 1);
  for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols);
});

test("the ship: left alone she floats upright and dry; one room full she swims, and the pump brings her up; two and she goes down", () => {
  const { app, run, press } = page(390, 844), low = () => app.ship.y; app.setWaves("calm"); run(20); const y = low(); assert.ok(Math.abs(app.ship.angle) < 0.06, `${app.ship.angle}`); assert.equal(app.ship.inside, 0);
  const [a, , b] = app.ship.rooms; app.sea.hole(b, 2, 0.3, 0.8, 0.6); run(50); assert.ok(app.ship.inside > 3000 && app.ship.angle < -0.05); assert.ok(low() > y - 1.5, "she still swims"); const was = app.ship.inside; b.gaps.length = 0; press("pump"); run(20); assert.ok(app.ship.inside < was - 3000 || app.ship.inside === 0); press("pump"); app.sea.hole(b, 2, 0.3, 0.8, 0.6); app.sea.hole(a, -2, 0.3, 0.8, 0.6); app.sea.hole(app.ship.rooms[1], 0, 0.3, 0.8, 0.6); run(90); assert.ok(app.ship.y1 < 0, `gone at ${app.ship.y1}`); assert.match(app.says, /gone down/);
});

test("the ship: pounded with all there is for a minute she keeps to the sea and the page to its number of things", () => {
  const { app, run, press, at } = page(360, 740); press("swell"); let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 60; i++) { if (i % 12 === 11) press("new ship"); press(["cannon", "powder", "load"][i % 3]); at(app.eye.x + 3 + r() * 9, app.eye.y + 6 + r() * 9); run(1); assert.ok(app.solids.list.length <= 70); for (const b of app.solids.list) assert.ok(Number.isFinite(b.x + b.y + b.angle) && b.y > -11, `${b.data && b.data.kind} at ${b.x}, ${b.y}`); assert.ok(app.ship.x0 < app.eye.x + app.grid.cols * app.eye.u && app.ship.x1 > app.eye.x, "she is in the picture"); }
});
