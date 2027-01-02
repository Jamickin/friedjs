import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/map-fill/app.js";
import { DATA, FILL, mapOf } from "../examples/map-fill/scene.js";
import { checkMap, createWorld } from "../addons/fried-world.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => { const w = c ?? a, h = d ?? b; return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }; } : none), set: (t, k, v) => ((t[k] = v), true) });
function open(w, h, more = {}) {
  const make = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const canvas = make(), over = make(); let ms = 0; const app = createApp({ canvas, over, size: () => ({ w, h, dpr: 2 }), loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: make }, ...more }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) { ms += 50; app.loop.tick(ms); } }, row = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => c || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => row(y)).join("\n");
  const press = (n) => { for (let y = 0; y < app.hud.rows; y++) { const x = row(y).indexOf(n); if (x >= 0) { const r = over.getBoundingClientRect(); mouse.click([r.left + (x + n.length / 2) * r.width / app.hud.cols, r.top + (y + 0.5) * r.height / app.hud.rows]); return run(0.15); } } throw new Error(`no ${n}`); };
  run(0.2); return { app, mouse, run, press, all };
}
const ALL = { drives: true, walls: true, trees: true, lamps: true, people: true }, NONE = {};

test("what the map leaves out: nothing is wrong with it, and nothing real moves when it is filled in", () => {
  assert.deepEqual(checkMap(mapOf(ALL), { locked: DATA }), []); const a = createWorld(mapOf(NONE), { locked: DATA }), b = createWorld(mapOf(ALL), { locked: DATA }), real = (w) => w.placed().filter((t) => t.by !== "rule").map((t) => [t.id, t.x, t.y, t.turn, t.w, t.d, t.h, t.ground]);
  assert.ok(real(a).length > 50); assert.deepEqual(real(a), real(b)); assert.deepEqual(a.lines(), b.lines().filter((l) => !l.path)); assert.ok(b.lines().some((l) => l.path));
});
test("what the map leaves out: each button is whole at every size, and says what it does", () => {
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [768, 1024], [1280, 800], [740, 360], [653, 280], [568, 320]]) {
    const s = open(w, h); for (const n of ["DATA ONLY", "FILLED IN", "DRIVES", "WALLS", "TREES", "LAMPS", "PEOPLE", "MAP"]) assert.ok(s.all().includes(n), `${n} at ${w} x ${h}`);
    assert.ok(s.all().includes("moved."), `the words end at ${w} x ${h}`); const b = s.app.box; assert.ok(b.w >= 30 && b.h >= 14, `${w} x ${h} leaves ${b.w} x ${b.h}`); s.press("MAP"); assert.equal(s.app.set.view, "map"); assert.ok(new Set(s.app.shown.bg).size > 2);
  }
});
test("what the map leaves out: data only takes all of it away, a part is switched by itself, and the taxi picks people up", () => {
  const s = open(360, 740), { app } = s, n = () => app.world.between(-200, 200, { y0: -200, y1: 200, out: [] }).filter((t) => t.by === "rule"); assert.ok(n().length > 300); s.press("DATA ONLY"); assert.equal(n().length, 0); assert.match(app.told, /Only what the map data has/);
  s.press("WALLS"); assert.ok(n().length > 300 && app.set.filled, "a part switched on fills in again"); s.press("WALLS"); assert.ok(!n().some((t) => t.kind === "wall")); assert.equal(FILL.walls.length, 1); s.run(18); assert.match(app.told, /(has|have) got in/); assert.ok(app.world.road(app.car.x, app.car.y, 0), "and it stays on the road");
});
test("what the map leaves out: a finger looks round, a tap stops the taxi, and nothing moves for whoever wants that", () => {
  const s = open(390, 844), { app, mouse } = s; mouse.drag([[200, 400], [260, 400], [300, 420]]); s.run(0.1); assert.notEqual(app.cam.turn, 0); const at = app.car.s; s.run(0.5); assert.ok(app.car.s > at); mouse.click([200, 400]); s.run(0.1); const b = app.car.s; s.run(1); assert.equal(app.car.s, b);
  const q = open(390, 844, { still: true }); q.run(1); assert.equal(q.app.car.s, 30);
});
