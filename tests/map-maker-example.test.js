import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/map-maker/app.js";
import { START, STREETS } from "../examples/map-maker/start.js";
import { checkMap, createWorld } from "../addons/fried-world.js";
import { fromText } from "../addons/fried-world-edit.js";
import { createMouse } from "../addons/fried-probe.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => { const w = c ?? a, h = d ?? b; return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }; } : none), set: (t, k, v) => ((t[k] = v), true) });
function open(w, h, more = {}) {
  const make = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const canvas = make(), over = make(); let ms = 0; const app = createApp({ canvas, over, size: () => ({ w, h, dpr: 2 }), loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: make }, ...more }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) { ms += 50; app.loop.tick(ms); } }, row = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => c || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => row(y)).join("\n");
  const press = (n) => { for (let y = 0; y < app.hud.rows; y++) { const x = row(y).indexOf(n); if (x >= 0) { const r = over.getBoundingClientRect(); mouse.click([r.left + (x + n.length / 2) * r.width / app.hud.cols, r.top + (y + 0.5) * r.height / app.hud.rows]); return run(0.15); } } throw new Error(`no button says ${n}`); };
  const on = (x, y) => { const u = [0.5, 0.8, 1, 1.6, 2][app.cam.above], g = app.shown, r = canvas.getBoundingClientRect(); return [r.left + (x / u - Math.round(app.cam.x / u - g.cols / 2)) * r.width / g.cols, r.top + (Math.round(app.cam.y / u / 2 + g.rows / 2) - y / u / 2) * r.height / g.rows]; };
  run(0.3); return { app, mouse, run, press, all, row, on };
}

test("the map maker: its first map has nothing wrong with it, and its street is real data", () => {
  assert.deepEqual(checkMap(START, { locked: { city: STREETS } }), []); assert.equal(createWorld(START, { locked: { city: STREETS } }).line("church-street").by, "real");
});
test("the map maker: every button is whole at every size, in every view", () => {
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [768, 1024], [1280, 800], [740, 360], [653, 280], [568, 320]]) {
    const s = open(w, h); for (const v of ["ABOVE", "SIDE", "3D"]) { s.press(v); for (const n of ["WALK", "PLACE", "ZONE", "TAKE", "SEED 7", "8-BIT", "COLOURS", "UNDO", "ENDLESS", "TEXT"]) assert.ok(s.all().includes(n), `${n} at ${w} x ${h}`); }
    const b = s.app.box; assert.ok(b.w >= 30 && b.h >= 14, `${w} x ${h} leaves ${b.w} x ${b.h}`); s.press("PLACE"); assert.ok(s.all().includes("TREE")); s.press("ABOVE"); s.press("ZONE"); s.app.scene.zone = "tower"; s.app.loop.tick(1e6); s.run(0.2);
    for (const n of ["EAGLE", "ALWAYS", "ARRIVING"]) assert.ok(s.all().includes(n), `${n} at ${w} x ${h}`);
  }
});
test("the map maker: place, drag, draw a zone, walk in, and an eagle comes; real streets stay", () => {
  const s = open(360, 740), { app, mouse } = s; s.press("PLACE"); mouse.click(s.on(14, -16)); s.run(0.1); const id = app.world.map.props.at(-1).id; assert.equal(id, "tree-1");
  mouse.drag([s.on(14, -16), s.on(6, -18), s.on(-4, -22)]); s.run(0.1); assert.ok(Math.hypot(app.world.thing(id).x + 4, app.world.thing(id).y + 22) < 1.6); mouse.click(s.on(40, 3)); assert.match(app.told, /Streets stay clear/);
  s.press("ZONE"); mouse.drag(Array.from({ length: 30 }, (_, k) => s.on(-20 + 14 * Math.cos(k / 29 * 6.28), 16 + 14 * Math.sin(k / 29 * 6.28)))); s.run(0.1); const z = app.world.map.zones.at(-1); assert.ok(z.poly.length > 8); assert.equal(app.scene.zone, z.id);
  s.press("WALK"); mouse.click(s.on(-20, 15)); s.run(2.5); assert.ok(app.scene.birds.some((b) => b.zone === z.id && b.kind === "eagle")); assert.match(app.told, /eagle/); s.run(14); assert.ok(!app.scene.birds.some((b) => b.zone === z.id), "and is off again");
  s.press("TAKE"); mouse.click(s.on(-10, 22)); s.run(0.1); while (app.edit.undo()); assert.equal(app.world.map, START);
});
test("the map maker: endless is off, and on it goes on; the same walk in 3D and from the side", () => {
  const s = open(360, 740), { app } = s; app.scene.goal = { x: 200, y: 0 }; assert.equal(app.world.inside(200, 0), false); s.press("ENDLESS"); assert.equal(app.world.inside(200, 0), true); s.run(17); assert.ok(app.me.x > 190); s.press("3D"); s.run(1); const g = app.shown; assert.ok(new Set(g.bg).size > 12); s.press("SIDE"); s.run(0.2); s.press("ENDLESS"); assert.ok(Math.abs(app.me.x) < 9, "back on the map");
});
test("the map maker: the map as text, and one from text; what can't be read leaves yours alone", () => {
  let text = "", kept = ""; const store = { get: () => kept, set: (t) => { kept = t; } }, s = open(360, 740, { sheet: (t) => { text = t; }, store }); s.press("TEXT"); assert.deepEqual(fromText(text).map, START); assert.ok(s.app.use("{ no").length); assert.equal(s.app.world.map, START);
  assert.deepEqual(s.app.use(JSON.stringify({ ...START, seed: 12, props: [] })), []); assert.equal(s.app.world.map.props.length, 0); s.run(0.2); assert.equal(open(360, 740, { store }).app.world.map.seed, 12, "it is there at the next visit"); s.app.fresh(); assert.equal(s.app.world.map, START); s.press("UNDO"); assert.equal(s.app.world.map.seed, 12); kept = "rubbish"; assert.equal(open(360, 740, { store }).app.world.map, START);
});
