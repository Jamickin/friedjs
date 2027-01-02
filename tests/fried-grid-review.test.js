// What the review of 25 Dec 2026 found in the character-grid add-ons
// (0.30.0). Each of these failed before its fix.
import test from "node:test";
import assert from "node:assert/strict";
import { createPointer } from "../addons/fried-pointer.js";
import { createLoop } from "../addons/fried-loop.js";
import { createGrid, createGridRenderer, createLight, shade, TRANSPARENT } from "../addons/fried-grid.js";
import { createGridUi } from "../addons/fried-grid-ui.js";
import { strokeEllipse, fillRect, fillPoly } from "../addons/fried-raster.js";
import { createCycle } from "../addons/fried-cycle.js";
import { pixelsToCells } from "../addons/fried-look.js";

function fingers(opts = {}) {
  const said = [];
  const say = (name) => (p) => said.push(`${name} ${p.x},${p.y}`);
  const ptr = createPointer({ setTimer: () => 0, clearTimer() {}, now: () => 0, onTap: say("tap"), onDragStart: say("start"), onDrag: say("drag"), onDragEnd: say("end"), ...opts });
  const send = (name, id, x, y, extra = {}) => ptr.props["on" + name]({ pointerId: id, isPrimary: id === 1, pointerType: "touch", button: name === "pointermove" ? -1 : 0, buttons: name === "pointerup" ? 0 : 1, clientX: x, clientY: y, ...extra });
  return { said, send, ptr };
}

test("fried-pointer: a second finger leaves the first one's drag alone", () => {
  const { said, send, ptr } = fingers();
  send("pointerdown", 1, 0, 0); send("pointermove", 1, 40, 0);
  send("pointerdown", 2, 300, 300); send("pointermove", 2, 280, 300);
  send("pointermove", 1, 60, 0);
  send("pointerup", 2, 280, 300); send("lostpointercapture", 2, 280, 300);
  send("pointermove", 1, 80, 0); send("pointerup", 1, 80, 0);
  assert.deepEqual(said, ["start 0,0", "drag 40,0", "drag 60,0", "drag 80,0", "end 80,0"]);
  assert.equal(ptr.presses.size, 0);
  // A new first finger after an end that never came starts afresh.
  send("pointerdown", 1, 0, 0);
  send("pointerdown", 3, 5, 5, { isPrimary: true }); send("pointerup", 3, 5, 5);
  assert.equal(said.at(-1), "tap 5,5");
});

test("fried-pointer: a finger may wobble and still tap; a mouse is held to 4 px", () => {
  const wobble = (extra, opts) => { const { said, send } = fingers(opts); send("pointerdown", 1, 0, 0, extra); send("pointermove", 1, 9, 0, extra); send("pointerup", 1, 9, 0, extra); return said[0]; };
  assert.equal(wobble({}), "tap 9,0");
  assert.equal(wobble({ pointerType: "mouse" }), "start 0,0");
  assert.equal(wobble({}, { dragPx: 4 }), "start 0,0", "a dragPx you give is yours");
});

test("fried-loop: stopping and starting inside an update leaves one loop, not two", () => {
  let queue = [], t = 0, updates = 0;
  const loop = createLoop({ raf: (fn) => queue.push(fn), caf() {}, now: () => t, doc: { hidden: false }, update() { updates++; if (updates === 2) { loop.stop(); loop.start(); } } });
  loop.start();
  for (let i = 0; i < 6; i++) { t += 17; const now = queue; queue = []; for (const fn of now) fn(t); }
  assert.equal(queue.length, 1);
  let steps = 0;
  const slow = createLoop({ raf: () => 1, caf() {}, now: () => 0, doc: { hidden: false }, step: 0.01, update() { steps++; slow.stop(); } });
  slow.start(); slow.tick(50);
  assert.equal(steps, 1, "stop() means no more steps this frame either");
});

test("fried-loop: an update that throws doesn't store up steps", () => {
  let bad = true, steps = 0;
  const loop = createLoop({ raf: () => 1, caf() {}, now: () => 0, doc: { hidden: false }, step: 0.01, maxSteps: 5, update() { if (bad) throw new Error("x"); steps++; } });
  for (let ms = 20; ms <= 2000; ms += 20) assert.throws(() => loop.tick(ms));
  bad = false; loop.tick(2020);
  assert.ok(steps <= 5, steps + " steps");
});

function fakeCanvas() {
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ data: { buffer: new ArrayBuffer(64) } })), set: (o, k, v) => { o[k] = v; return true; } });
  return { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) };
}

test("fried-grid: zooming the browser resizes the canvas on the page; destroy lets the fonts go", () => {
  const listeners = new Set();
  const fonts = { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const canvas = fakeCanvas();
  const r = createGridRenderer({ canvas, makeCanvas: fakeCanvas, fonts });
  r.resize(40, 20, 800, 400, 1);
  assert.equal(canvas.style.width, "800px");
  r.resize(40, 20, 400, 200, 2);                  // 200%: half the CSS size, the same device pixels
  assert.equal(canvas.style.width, "400px");
  assert.equal(canvas.style.height, "200px");
  assert.equal(listeners.size, 1);
  r.destroy();
  assert.equal(listeners.size, 0);
});

test("fried-grid: light leaves see-through paper see-through, and falls in no cell it isn't over", () => {
  const g = createGrid(2, 1), out = createGrid(2, 1), L = createLight(2, 1);
  g.set(0, 0, "a", 0xffffff, TRANSPARENT); g.set(1, 0, "b", 0xffffff, 0x808080);
  L.clear(1);
  shade(g, L, out);
  assert.equal(out.bg[0], TRANSPARENT);
  assert.notEqual(out.bg[1], TRANSPARENT);
  L.clear(0); L.add(-0.5, 0, 1, 1, 1);
  assert.equal(L.r[0], 0);
});

test("fried-grid-ui: a slider `h` rows high takes a finger in each of them, and draws what it did without", () => {
  const ui = createGridUi(), draw = (v, opts, p = { x: -1, y: -1, down: false }) => { const g = createGrid(16, 7); ui.begin(g, p); const out = ui.slider("s", 1, 1, 14, v, opts); ui.end(); return [out, g]; };
  const line = (g, y) => String.fromCharCode(...g.ch.slice(y * 16, y * 16 + 16)), one = draw(0.5)[1], same = draw(0.5, { h: 1 })[1];
  assert.equal(line(one, 1), " [======------] "); for (const k of ["ch", "fg", "bg"]) assert.deepEqual([...same[k]], [...one[k]]);
  const tall = draw(0.5, { h: 3 })[1]; assert.equal(line(tall, 1), line(tall, 3)); assert.equal(line(tall, 1).trim(), "|"); assert.match(line(tall, 2), /^ \[=+\|-+\] $/); assert.equal(line(tall, 4).trim(), "");
  for (const y of [1, 2, 3]) { ui.tap(13, y); assert.equal(draw(0, { h: 3 })[0], 1, `row ${y}`); } ui.tap(13, 4); assert.equal(draw(0, { h: 3 })[0], 0, "and not under it");
  ui.tap(13, 2); assert.equal(draw(0)[0], 0, "one row without it");
  assert.equal(draw(0.2, { h: 3 }, { x: 2, y: 3, down: true })[0], 0); assert.equal(draw(0.2, { h: 3 }, { x: 13, y: 6, down: true })[0], 1, "held, off its rows"); draw(0, { h: 3 });
  assert.equal(line(draw(1, { h: 4, bg: 0x223344 })[1], 2), " [===========|] "); assert.equal(draw(1, { h: 4, bg: 0x223344 })[1].bg[4 * 16 + 5], 0x223344);
});

test("fried-grid-ui: a slider goes where it was tapped, and isn't caught by a swipe across it", () => {
  const g = createGrid(30, 6), ui = createGridUi();
  let v = 0;
  const frame = (p) => { ui.begin(g, p); v = ui.slider("s", 0, 2, 12, v); ui.end(); };
  ui.tap(9, 2); frame({ x: -1, y: -1, down: false });
  assert.ok(Math.abs(v - 8 / 9) < 1e-9, "where the finger was, though it has gone: " + v);
  const was = v;
  frame({ x: 3, y: 5, down: true }); frame({ x: 3, y: 2, down: true }); frame({ x: 3, y: 0, down: false });
  assert.equal(v, was, "a press that began elsewhere");
  frame({ x: 9, y: 2, down: true }); frame({ x: 1, y: 2, down: true });
  assert.equal(v, 0, "a press that began on it");
});

test("fried-grid-ui: a finger pulls a list that asks for it", () => {
  const g = createGrid(30, 8), ui = createGridUi();
  const frame = (p, opts) => { ui.begin(g, p); const off = ui.scroll("l", 0, 0, 20, 5, 50, opts); ui.end(); return off; };
  frame({ x: 4, y: 4, down: true }, { drag: true });
  assert.equal(frame({ x: 4, y: 1, down: true }, { drag: true }), 3, "the line under the finger stays under it");
  assert.equal(frame({ x: 4, y: -20, down: true }, { drag: true }), 24, "also past its edge");
  assert.equal(frame({ x: 4, y: 0, down: false }, { drag: true }), 24, "and stays where it was let go");
  frame({ x: 4, y: 0, down: true }, { drag: true });
  assert.equal(frame({ x: 4, y: 4, down: true }, { drag: true }), 20);
  frame({ x: 4, y: 0, down: false }); frame({ x: 4, y: 0, down: true });
  assert.equal(frame({ x: 4, y: 4, down: true }), 20, "not unless it asks");
});

test("fried-grid-ui: numbers for labels, a value of 0, and keys after Enter", () => {
  const g = createGrid(30, 3), ui = createGridUi();
  ui.begin(g); ui.button("b", 0, 0, /** @type {any} */ (5)); ui.row("r", 0, 1, 20, "Lives", /** @type {any} */ (0)); ui.end();
  assert.equal(String.fromCodePoint(g.ch[0]), "5");
  assert.equal(String.fromCodePoint(g.ch[30 + 18]), "0");
  ui.focus = "f";
  for (const key of ["a", "Enter", "b"]) ui.key({ key });
  ui.begin(g); const text = ui.input("f", 0, 2, 10, ""); ui.end();
  assert.equal(text, "a");
});

test("fried-raster: shapes with no size or no place draw nothing; one cell wide stays one cell wide", () => {
  let n = 0;
  const put = () => { n++; };
  for (const [cx, cy, rx, ry] of [[5, 5, Infinity, 3], [NaN, 5, 3, 3], [5, 5, 0, 3], [5, 5, 3, -1]]) strokeEllipse(put, cx, cy, rx, ry);
  fillRect(put, 0, 0, Infinity, 1);
  assert.equal(n, 0);
  for (const at of [1, 1.25, 1.5, 1.75]) {
    n = 0; fillRect(put, at, at, at + 1, at + 1); assert.equal(n, 1, "a rect at " + at);
    n = 0; fillPoly(put, [[at, 0], [at + 1, 0], [at + 1, 1], [at, 1]]); assert.equal(n, 1, "a poly at " + at);
  }
});

test("fried-cycle: a cell marked again and again is one cell; a palette too short for the cells is refused", () => {
  const g = createGrid(4, 4), c = createCycle(4, 4, { palette: [1, 2, 3], ranges: [{ from: 0, to: 2, rate: 1 }] });
  for (let i = 0; i < 1000; i++) { c.set(1, 1, 2); c.unset(1, 1); c.set(1, 1, 2); c.apply(g, i); }
  assert.equal(c.size, 1);
  c.setRanges([]);
  assert.throws(() => c.setPalette([1, 2]), /takes entry 2/);
  c.clear().setPalette([1, 2]);
  c.set(1, 1, 1);
  assert.equal(c.size, 1);
});

test("fried-look: art drawn a pixel a cell keeps its shading", () => {
  const cells = pixelsToCells({ width: 3, height: 3, pixels: new Int32Array(9).fill(0xffffff) }, { down: 1 });
  const middle = String.fromCodePoint(cells.ch[4]);
  assert.ok(!["'", "`", "."].includes(middle), "the middle of a white block came out as " + middle);
});

test("grid-ui: a finger that just misses a button still presses it", () => {
  const ui = createGridUi(), grid = createGrid(30, 12);
  const frame = () => {
    ui.begin(grid, { x: -1, y: -1, down: false });
    const got = { a: ui.button("a", 2, 2, "one"), b: ui.button("b", 2, 6, "two") };
    ui.scroll("list", 10, 0, 20, 12, 50);          // (feels the wheel, takes no taps: never the nearest)
    ui.end();
    return got;
  };
  frame();
  assert.deepEqual(ui.nearest(3, 2), { x: 3, y: 2 }, "on it: the same spot");
  assert.deepEqual(ui.nearest(6, 3), { x: 4, y: 2 }, "beside it: its nearest cell");
  assert.deepEqual(ui.nearest(3, 5), { x: 3, y: 6 }, "between two: the nearer");
  assert.deepEqual(ui.nearest(3, 10), { x: 3, y: 10 }, "too far from anything");
  const p = ui.nearest(5, 7);
  ui.tap(p.x, p.y);
  assert.deepEqual(frame(), { a: false, b: true });
  // what a modal covers is never the nearest
  ui.begin(grid, { x: -1, y: -1, down: false });
  ui.modal("m", 10, 4, 10, 5);
  ui.button("a", 2, 2, "one");
  ui.button("ok", 12, 6, "ok");
  ui.end();
  assert.deepEqual(ui.nearest(3, 3), { x: 3, y: 3 });
  assert.deepEqual(ui.nearest(12, 8), { x: 12, y: 6 });
});
