// fried-burst: an explosion drawn in characters, from its age alone; and the page with both halves of one.
import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, luma } from "../addons/fried-grid.js";
import { BURST_COLORS, createBursts } from "../addons/fried-burst.js";
import { createBodies } from "../addons/fried-body.js";
import { createBlasts } from "../addons/fried-blast.js";
import { createPressure } from "../addons/fried-pressure.js";
import { createMouse } from "../addons/fried-probe.js";
import { createApp, EARS, SLIDERS, THINGS } from "../examples/blast/app.js";

const SKY = 0x5a93c6, GRASS = 0x3f6a2a, view = { x: 0, y: -1.2, unit: 0.12, aspect: 2, floor: () => 0 };
function field(cols = 100, rows = 50) { const g = createGrid(cols, rows); for (let i = 0; i < g.n; i++) g.bg[i] = yOf(g, i) < 0 ? GRASS : SKY; return g; }
const yOf = (g, i) => view.y + (g.rows - Math.floor(i / g.cols) - 0.5) * 0.24, xOf = (g, i) => ((i % g.cols) + 0.5) * 0.12;
const changed = (g) => [...g.bg].map((c, i) => [c, i]).filter(([c, i]) => c !== (yOf(g, i) < 0 ? GRASS : SKY)).map(([, i]) => i);
const shot = (q, t, v = view) => { const g = field(); q.drawBurnt(g, t, v); q.draw(g, t, v); return g; };

test("it swells, turns to smoke, thins out and is gone, and leaves a burnt patch", () => {
  const q = createBursts({ calm: true }); q.add({ x: 6, y: 0.4, size: 1.8 }, 5); const hot = (g) => [...g.bg].filter((c) => (c >> 16) > 150 && (c & 255) < 110).length, grey = (g) => [...g.bg].filter((c) => { const r = c >> 16, b = c & 255; return Math.abs(r - b) < 24 && r < 130 && r > 30; }).length;
  assert.equal(changed(shot(q, 4.9)).length, 0, "not before it goes off"); const early = hot(shot(q, 5)), big = hot(shot(q, 5.2)), late = hot(shot(q, 5.8)); assert.ok(big > early && big > 150 && late < big / 4, `${early} ${big} ${late}`); const thick = grey(shot(q, 5.9)), thin = grey(shot(q, 6.8)); assert.ok(thick > 150 && thick > 1.5 * thin, `smoke ${thick} ${thin}`);
  const after = shot(q, 9), marks = changed(after); assert.equal(q.list.length, 0); assert.ok(marks.length > 10 && marks.every((i) => yOf(after, i) < 0 && Math.abs(xOf(after, i) - 6) < 2.3 && luma(after.bg[i]) < luma(GRASS)), "only the ground is burnt, and only near it");
  const high = createBursts(); high.add({ x: 6, y: 4, size: 1 }, 0); assert.equal(changed(shot(high, 9)).length, 0, "up in the air it burns no ground"); q.clear(); assert.equal(changed(shot(q, 9)).length, 0);
});

test("it stays above the ground and in the picture, wherever that is, and seen from above there is no ground", () => {
  const q = createBursts({ calm: true, burnt: 0 }), g = field(); q.add({ x: 6, y: 0.1, size: 1.5 }, 0); q.draw(g, 0.3, view); const fire = [...g.ch].map((c, i) => [c, i]).filter(([c]) => c !== 32); assert.ok(fire.length > 50 && fire.every(([, i]) => yOf(g, i) > -0.01));
  for (const [x, y] of [[0, 0], [12, 0], [-5, 3], [6, 30], [1e12, -1e12]]) { const p = createBursts(); p.add({ x, y, size: 2 }, 0); for (const t of [0, 0.1, 0.5, 1, 2]) shot(p, t); } const above = createBursts({ calm: true }), h = field(); above.add({ x: 6, y: 3, size: 1.5 }, 0); above.draw(h, 0.2, { ...view, floor: null }); const ys = [...h.ch].map((c, i) => [c, i]).filter(([c]) => c !== 32).map(([, i]) => yOf(h, i) - 3); assert.ok(Math.min(...ys) < -0.8 && Math.max(...ys) > 0.8, "all round");
});

test("the same from its age alone: no stepping, a pause holds it, the same seed the same picture", () => {
  const a = createBursts({ seed: 3 }), b = createBursts({ seed: 3 }), c = createBursts({ seed: 4 }); for (const q of [a, b, c]) q.add({ x: 6, y: 0.5, size: 1.8 }, 2); for (const t of [2, 2.1, 2.2, 2.3]) shot(a, t); for (const k of ["bg", "fg", "ch"]) { assert.deepEqual([...shot(a, 2.5)[k]], [...shot(b, 2.5)[k]]); assert.deepEqual([...shot(a, 2.5)[k]], [...shot(a, 2.5)[k]]); } assert.notDeepEqual([...shot(a, 2.5).bg], [...shot(c, 2.5).bg]);
  const looks = (q) => { const seen = new Set(); for (let t = 2; t < 3; t += 1 / 60) seen.add([...shot(q, t).bg].join()); return seen.size; }; const jumps = looks(b); assert.ok(jumps >= 11 && jumps <= 14, `${jumps} pictures in a second`); b.smooth = 1; assert.ok(looks(b) > 50, "smooth, if asked");
});

test("never more than two flashes in a second, however many go off, and none for who wants it calm", () => {
  const q = createBursts(), times = []; for (let i = 0; i < 60; i++) { const t = i * 0.05; if (q.add({ x: i, size: 1 }, t).flash) times.push(t); } assert.ok(times.length >= 5); for (const t of times) assert.ok(times.filter((o) => o > t - 1 && o <= t).length <= 2); const calm = createBursts({ calm: true }); assert.equal(calm.add({}, 0).flash, false); calm.calm = false; assert.equal(calm.add({}, 0).flash, true);
  const bright = (o) => { const p = createBursts(o); p.add({ x: 6, y: 0.5, size: 1.8 }, 0); const g = shot(p, 0); return [...g.bg].reduce((s, c) => s + luma(c), 0) / g.n; }; assert.ok(bright({}) > bright({ calm: true }) + 0.05);
});

test("what still burns is fuel for a fire, on the ground and near it, and it goes out", () => {
  const q = createBursts({ burns: 3 }), cells = new Float32Array(5000).fill(9), g = field(); q.add({ x: 6, y: 0.4, size: 1.8 }, 0); assert.equal(q.bed(cells, 100, 50, 0.2, view), true); const lit = [...cells].map((v, i) => [v, i]).filter(([v]) => v > 0); assert.ok(lit.length > 5 && lit.every(([v, i]) => v <= 1 && Math.abs(xOf(g, i) - 6) < 1.9 && yOf(g, i) > 0 && yOf(g, i) < 0.25)); assert.equal(q.bed(cells, 100, 50, 3.1, view), false); assert.ok(cells.every((v) => v === 0));
  const before = field(), ring = field(); q.drawFront(ring, 6, 0, 3, view); const on = changed(ring); assert.ok(on.length > 40 && on.every((i) => Math.abs(Math.hypot(xOf(before, i) - 6, yOf(before, i)) - 3) < 0.25));
});

// A wave of fried-pressure, `s` seconds after it went off in the middle of the field.
function wave(s, n = 1, o = {}) { const w = createBodies(), b = createBlasts(w), air = createPressure(w, b, { slow: 0.7, ...o }); for (let i = 0; i < n; i++) b.set({ x: 6 + i * 0.1, y: 0.3, power: 1800, reach: 14, speed: air.speed }); for (let i = 0; i < s * 120; i++) { b.step(); air.step(); } return air; }
test("the air bends the picture and hangs a mist in the pull, only where the wave is; with calm nothing of it, and no more than two mists in a second", () => {
  const q = createBursts(), lines = () => { const g = field(); for (let i = 0; i < g.n; i++) g.ch[i] = 48 + ((i % g.cols) % 10); return g; }, was = lines(), a = lines(), air = wave(0.1); assert.equal(q.drawAir(a, air, 0.1, view), 1); const bent = [...a.ch].map((c, i) => [c, i]).filter(([c, i]) => c !== was.ch[i]).map(([, i]) => i), R = air.list[0].front; assert.ok(bent.length > 100 && bent.every((i) => Math.hypot(xOf(a, i) - 6, yOf(a, i) - 0.3) < R + 0.01), `${bent.length}`);
  const pale = (g) => [...g.bg].map((c, i) => [c, i]).filter(([c, i]) => yOf(g, i) > 0 && luma(c) > luma(SKY) + 0.02).length, b = lines(); q.drawAir(b, wave(0.2), 0.2, view); assert.ok(pale(b) > 300, `${pale(b)}`); const none = lines(); q.drawAir(none, wave(0.2), 5, view, { mist: 0, bend: 0 }); assert.deepEqual([...none.bg], [...was.bg]); assert.deepEqual([...none.ch], [...was.ch]);
  const calm = createBursts({ calm: true }), c = lines(); assert.equal(calm.drawAir(c, air, 0.1, view), 0); assert.deepEqual([...c.bg], [...was.bg]); assert.equal(q.drawAir(c, wave(3), 3, view), 0, "over");
  const many = createBursts(); let mists = 0; for (let i = 0; i < 20; i++) { const g = lines(); many.drawAir(g, wave(0.2), i * 0.1, view); if (pale(g) > 300) mists++; } assert.ok(mists >= 2 && mists <= 4, `${mists} in two seconds`); const g = lines(); assert.equal(createBursts().drawAir(g, wave(0.1, 9), 0.1, view), 4, "the four youngest"); for (const v of [{ ...view, x: 1e9 }, { ...view, floor: null }, { ...view, unit: 1e-3 }, {}]) createBursts({ smooth: 1 }).drawAir(lines(), wave(0.2), 0.2, v);
});

test("with breath the fire swells, is drawn in and lets go, slow takes as much longer, and without them it is as it was", () => {
  const wide = (o, t) => { const q = createBursts({ calm: true }), g = (q.add({ x: 6, y: 0.5, size: 1.8, ...o }, 0), shot(q, t)), xs = changed(g).filter((i) => g.ch[i] !== 32 && yOf(g, i) > 0).map((i) => xOf(g, i)); return xs.length; }; assert.ok(wide({ breath: 1 }, 0.2) > 1.15 * wide({}, 0.2) && wide({ breath: 1 }, 0.55) < 0.75 * wide({}, 0.55), `${wide({ breath: 1 }, 0.2)} ${wide({}, 0.2)} ${wide({ breath: 1 }, 0.55)} ${wide({}, 0.55)}`);
  const a = createBursts(), b = createBursts(); a.add({ x: 6 }, 0); b.add({ x: 6, breath: 0, slow: 1 }, 0); for (const t of [0.1, 0.4, 1]) assert.deepEqual([...shot(a, t).bg], [...shot(b, t).bg]); const c = createBursts(); c.add({ x: 6, slow: 2 }, 0); shot(c, 3); assert.equal(c.list.length, 1); shot(c, 5); assert.equal(c.list.length, 0); c.add({ x: 6, breath: NaN, slow: -3 }, 9); shot(c, 9.01);
});

test("mistakes are told, and many at once stay within bounds", () => {
  assert.throws(() => createBursts({ colors: [1] }), /colors is a list of two or more/); assert.throws(() => createBursts({ smoke: [1] }), /smoke is two colours/); const q = createBursts({ max: 5 }); for (let i = 0; i < 50; i++) q.add({ x: NaN, y: "a", size: i ? -1 : Infinity }, 0); assert.equal(q.list.length, 5); shot(q, 0.2); assert.ok(BURST_COLORS.length > 2);
});

function page(w, h, more = {}) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = createApp({ canvas: canvas(), over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none, reducedMotion: false }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...more });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick((ms += 50)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (c) => c || 32)), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.hud.cols, r.top + ((y + 0.5) * r.height) / app.hud.rows]; }, find = (name) => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) return [x, y]; } assert.fail(`no ${name}`); };
  return { app, run, line, spot, find, mouse, over, press(name) { const [x, y] = find(name); mouse.click(spot(x + 1, y)); run(0.1); } };
}
for (const [w, h] of [[280, 653], [280, 560], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the page with things that go off at ${w} x ${h}: sliders and buttons whole, each does its work, and a chain runs to its end`, () => {
  const p = page(w, h), { app } = p; p.run(0.5); const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && (3 * r.height) / app.hud.rows >= 40); assert.ok(app.grid.n <= 27000, `${app.grid.n} characters`); assert.match(p.line(0), /^ nothing went off yet/); const things = app.bodies.list.length;
  for (const s of SLIDERS) { const [x, y] = p.find(s.id), start = app.set[s.id]; for (const [to, v] of [[99, s.to], [-99, s.from]]) { p.mouse.drag([p.spot(x + 1, y), p.spot(x + 3, y + 1), p.spot(x + to, y + 1)]); p.run(0.1); assert.equal(app.set[s.id], v); assert.ok(p.line(y).includes(` ${s.say(v)} `) || (w < 300 && p.line(y).includes(` ${s.short(v)} `)), p.line(y)); } app.change(s, start); }
  p.press("SET IT OFF"); p.run(7); assert.equal(app.told.off, 3, "all three barrels"); assert.equal(app.bodies.list.length, things - 3); assert.match(p.line(0), /^ 3 went off/); assert.match(p.line(1), /^ (ball|crate|barrel) at \d+(\.\d)? m\/s/); assert.equal(app.blasts.list.length, 0); assert.equal(app.bursts.list.length, 0);
  p.press("SET IT OFF"); p.run(1); assert.equal(app.told.off, 4, "with none left, one in the middle"); p.press("again"); assert.equal(app.bodies.list.length, things); assert.equal(app.told.off, 0);
  for (const t of THINGS.slice(1)) { p.press(t.id); assert.equal(app.pick, t); const n = app.bodies.list.length; p.mouse.click(p.spot(app.hud.cols >> 1, 5)); assert.equal(app.bodies.list.length, n + 1); assert.equal(app.kinds.get(app.bodies.list[n]), t); p.run(0.3); } p.press("bomb"); p.mouse.click(p.spot(app.hud.cols >> 1, app.hud.rows - app.foot - 4)); assert.equal(app.told.off, 1, "a tap sets one off at once"); p.run(3);
  for (let k = 0; k < 12; k++) { p.mouse.click(p.spot((k * 7) % app.hud.cols, 4 + k % 5)); if (k % 4 === 3) p.press("again"); p.run(0.4); for (const b of app.bodies.list) assert.ok(b.x > -0.5 && b.x < app.wide + 0.5 && b.y > 0, `${b.x}, ${b.y}`); for (let y = 0; y < app.hud.rows; y++) assert.equal(p.line(y).length, app.hud.cols); }
  p.press("barrel"); for (let k = 0; k < 50; k++) p.mouse.click(p.spot((k * 11) % app.hud.cols, 4)); assert.equal(app.bodies.list.length, 40); p.press("SET IT OFF"); p.run(6); assert.ok(!app.bodies.list.some((b) => app.kinds.get(b).id === "barrel"), "forty of them come to an end too");
});

test("each one is heard once the page was touched: from near by at once, from far off later and quieter, under water, and not when it is off", () => {
  const heard = (k, off) => { const p = page(390, 844), { app } = p, log = []; p.run(0.1); assert.equal(app.ear, EARS[0]); if (k) p.press(EARS[k].id); assert.equal(app.ear, EARS[k]); app.sound.hush = () => app.sound; app.sound.play = (name, o) => { if (app.sound.on) log.push({ name, ...o }); return app.sound.on; }; if (off) { p.mouse.click(p.spot(app.hud.cols - 4, 1)); p.run(0.1); } app.bang(5, 1); return log; };
  const [near, far, wet] = EARS.map((_, k) => heard(k)); assert.ok(near[0].name.startsWith("thump") && near[0].wait < 0.1, JSON.stringify(near[0])); assert.ok(far[0].wait > 0.5 && far[0].wait < 0.7 && far[0].volume < near[0].volume / 2 && far[0].dull > near[0].dull); assert.ok(wet[0].name.startsWith("deep") && wet[0].dull > 0.3); assert.deepEqual(heard(0, true), []);
  let asked = 0; const p = page(390, 844, { soundOptions: { context: () => { asked++; throw new Error("not yet"); } } }); p.run(0.1); p.app.bang(5, 1); p.run(0.5); assert.equal(asked, 0, "no device before a touch");
});

test("the page with the air: on and off, the slider, what it writes down, and the sound of it coming back", () => {
  for (const [w, h] of [[280, 560], [390, 844], [740, 360], [1280, 800]]) { const p = page(w, h), { app } = p; p.run(0.2); assert.ok(app.airy); const log = []; app.sound.play = (name, o) => { log.push({ name, ...o }); return true; }; app.change(SLIDERS[1], 0.8); app.bang(app.wide * 0.6, 0.3); p.run(1.2); assert.ok(app.gauge.high > 50 && app.gauge.low < -10, `${app.gauge.high} ${app.gauge.low}`); assert.match(p.line(3), /^ air, middle: \+\d+ -\d+ kPa /); assert.ok(app.gauge.list.some((v) => v > 0) && app.gauge.list.some((v) => v < 0)); const rush = log.filter((s) => s.name.startsWith("rush")); assert.ok(rush.length >= 1 && rush.every((s) => s.volume > 0.05)); assert.ok(app.sound.dull > 0.2, "the ears"); p.run(4); assert.equal(app.sound.dull, 0);
    const before = log.length; p.press(" off "); assert.equal(app.airy, false); app.bang(app.wide * 0.6, 0.3); p.run(1); assert.ok(log.length > before && !log.slice(before).some((s) => s.name.startsWith("rush"))); assert.equal(app.gauge.high, 0); assert.equal(app.air.list.length, 0); assert.doesNotMatch(p.line(3), /kPa/); p.press(" on "); assert.ok(app.airy); for (const x of app.leaves.x) assert.ok(x >= 0 && x <= app.wide); }
  const still = page(390, 844, { calm: true }), { app } = still; still.run(0.2); app.bang(5, 0.3); const x = app.view.x; let drawn = 0; const was = app.bursts.drawAir; app.bursts.drawAir = (...a) => (drawn += was(...a)); still.run(1); assert.equal(drawn, 0); assert.equal(app.view.x, x);
});

test("the page asked for less motion: nothing flashes and the picture doesn't shake", () => { const p = page(390, 844, { calm: true }); p.run(0.1); p.press("SET IT OFF"); for (let i = 0; i < 20; i++) { p.run(0.05); assert.ok(p.app.bursts.list.every((b) => !b.flash)); } });
