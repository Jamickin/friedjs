// The page examples/materials: whole at every size, each test ends with an answer for every material, and no word is cut off.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/materials/app.js";
import { LOOKS, POOLS } from "../examples/materials/scene.js";
import { MATERIALS } from "../addons/fried-materials.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
function page(w, h) {
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const c = canvas(), over = canvas(); let ms = 0; const app = createApp({ canvas: c, over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) app.loop.tick((ms += 1000 / 60)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (k) => k || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const press = (name) => { for (let y = app.hud.rows - 1; y >= 0; y--) { const x = line(y).indexOf(name); if (x >= 0) { const r = over.getBoundingClientRect(); mouse.click([r.left + ((x + 1.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]); run(0.05); return; } } assert.fail(`no ${name} in\n${all()}`); };
  run(1); return { app, c, over, run, line, press, all, mouse };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the materials' page at ${w} x ${h}: nothing spills over, and each button does its work`, () => {
  const p = page(w, h), { app } = p, r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h); assert.ok((3 * r.height) / app.hud.rows >= 40, "big enough for a finger"); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`);
  assert.ok(app.eye.x < -3.6 && app.eye.x + app.grid.cols * app.eye.u > 3.6, "all three lanes are in the picture"); for (const name of ["float", "hit", "load", "sea", "dry", "2 m", "numbers", "8-bit", "sound"]) assert.ok(p.all().includes(name), name);
  p.run(12); assert.match(p.line(1), /710 kg +1 250 kg +7 200 kg/); assert.match(p.line(2), /69% under +sinks +sinks|70% under +sinks +sinks/); p.press("dry"); p.run(12); assert.match(p.line(2), /sinks +sinks +sinks/); p.press("soaked"); p.press("sea"); assert.equal(app.pool, "fresh water"); p.press("fresh"); p.press("oil"); p.press("honey"); p.run(12); assert.doesNotMatch(p.line(2), /sinks/); p.press("mercury");
  p.press("hit"); p.run(3); assert.match(p.line(2), /\d pieces +\d pieces +\d pieces/); p.press("2 m"); p.press("8 m"); p.run(3); assert.match(p.line(2), /cracked +cracked +\d pieces/); p.press("load"); p.run(12); assert.match(p.line(2), /3 300 kg +5 100 kg +9 500 kg/); p.press("8-bit"); p.press("smooth"); p.press("sound"); p.press("no sound");
  // Picking another, and the numbers of it to their very end.
  p.press(w === 1280 ? "lignum vitae" : "vitae"); assert.equal(app.sheet, "pick"); for (const word of ["balsa", "wrought", "limestone", "canvas", "back"]) assert.ok(p.all().includes(word), word); p.press("gold"); assert.deepEqual(app.names, ["oak", "gold", "cast iron"]); assert.equal(app.sheet, ""); p.press("numbers"); assert.ok(p.all().includes("19 300 kg/m³")); assert.match(p.all(), /measured, real ones/);
  app.gui.scrollTo("facts", 999); p.press("gold"); app.gui.scrollTo("facts", 999); p.mouse.wheel?.(0, 0); app.gui.wheel(5, 8, 9); p.press("back"); assert.equal(app.sheet, "");
});

test("the materials' page: every material comes through every test with an answer, and looks like something", () => {
  const solid = Object.keys(MATERIALS).filter((n) => MATERIALS[n].kind !== "liquid"); assert.deepEqual(Object.keys(LOOKS), solid); for (const n of Object.keys(POOLS)) assert.equal(MATERIALS[n].kind, "liquid"); const { app, run, press } = page(360, 740);
  const go = (s, want) => { for (let i = 0; i < solid.length; i += 3) { for (let k = 0; k < 3; k++) app.names[k] = solid[i + k]; app.again(); run(s); for (const q of app.lanes) assert.match(app.news(q)[0], want, `${q.name}: ${app.news(q)[0]}`); for (const b of app.solids.list) assert.ok(Number.isFinite(b.x + b.y + b.angle) && Math.abs(b.x) < 9 && b.y > -0.5 && b.y < 12, `${b.data.kind} at ${b.x}, ${b.y}`); } };
  go(25, /^(\d+% under|sinks)$/); press("hit"); go(3, /^(\d pieces|cracked|holds)$/); press("load"); go(12, /^([\d ]+ kg|bends)$/);
});
