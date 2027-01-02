import test from "node:test";
import assert from "node:assert/strict";
import { createLoop, IMPACTS } from "../addons/fried-loop.js";
import { createApp } from "../examples/impact/app.js";
import { state, mount, ui, onRender, nextTick } from "../fried.js";

// A hand-cranked animation frame source and clock.
function crank() {
  let t = 0, queued = null, id = 0;
  return {
    raf: (fn) => { queued = fn; return ++id; },
    caf: () => { queued = null; },
    now: () => t,
    frame(ms) { t += ms; const fn = queued; queued = null; if (fn) fn(t); },
    get pending() { return queued !== null; },
  };
}

test("fried-loop: a fixed step, however long the frames are", () => {
  const c = crank(), dts = [];
  let renders = 0, lastAlpha = -1;
  const loop = createLoop({ update: (dt) => dts.push(dt), render: (a) => { renders++; lastAlpha = a; }, step: 1 / 60, raf: c.raf, caf: c.caf, now: c.now, doc: null });
  loop.start();
  c.frame(1000 / 60);
  assert.equal(dts.length, 1);
  c.frame(1000 / 30);                    // a slow frame: two steps
  assert.equal(dts.length, 3);
  c.frame(1000 / 120);                   // a fast frame: no step yet, but still a render
  assert.equal(dts.length, 3);
  assert.equal(renders, 3);
  assert.ok(lastAlpha > 0.4 && lastAlpha < 0.6, "alpha says we are halfway to the next step");
  c.frame(1000 / 120);
  assert.equal(dts.length, 4);
  assert.ok(dts.every((d) => d === 1 / 60));
  assert.ok(Math.abs(loop.time - 4 / 60) < 1e-9);
  assert.equal(loop.frame, 4);
});

test("fried-loop: after a stall it drops time instead of spiralling", () => {
  const c = crank();
  let steps = 0;
  const loop = createLoop({ update: () => steps++, maxSteps: 5, raf: c.raf, caf: c.caf, now: c.now, doc: null }).start();
  c.frame(3000);
  assert.equal(steps, 5);
  assert.ok(loop.stats.dropped > 2.9);
  c.frame(1000 / 60);
  assert.equal(steps, 6);
});

test("fried-loop: stop() stops, start() resumes without a jump", () => {
  const c = crank();
  let steps = 0;
  const loop = createLoop({ update: () => steps++, raf: c.raf, caf: c.caf, now: c.now, doc: null }).start();
  c.frame(1000 / 60);
  loop.stop();
  assert.equal(loop.running, false);
  assert.equal(c.pending, false);
  c.frame(5000);
  assert.equal(steps, 1);
  loop.start();
  c.frame(1000 / 60);
  assert.equal(steps, 2, "the five seconds it was stopped are not simulated");
});

test("fried-loop: it pauses while the page is hidden", () => {
  const c = crank(), listeners = {};
  const doc = { hidden: false, addEventListener: (k, fn) => { listeners[k] = fn; }, removeEventListener: (k) => { delete listeners[k]; } };
  let steps = 0;
  const loop = createLoop({ update: () => steps++, raf: c.raf, caf: c.caf, now: c.now, doc }).start();
  c.frame(1000 / 60);
  doc.hidden = true; listeners.visibilitychange();
  assert.equal(c.pending, false, "no frame is waiting while hidden");
  c.frame(60000);
  doc.hidden = false; listeners.visibilitychange();
  c.frame(1000 / 60);
  assert.equal(steps, 2, "the minute it was hidden is not simulated");
  loop.stop();
  assert.equal(listeners.visibilitychange, undefined);
});

test("fried-loop: tick() can be driven by hand", () => {
  const seen = [];
  const loop = createLoop({ update: (dt, time) => seen.push(time), now: () => 0, doc: null });
  assert.equal(loop.tick(50), 3);
  assert.deepEqual(seen.map((t) => Math.round(t * 60)), [0, 1, 2]);
});

test("fried-loop: many state changes in one frame make one FriedJS render", async () => {
  // A stand-in root: render() only needs firstElementChild / appendChild on it,
  // and createDom needs a document. Keep it honest but tiny.
  const made = [];
  globalThis.document = globalThis.document || {
    createElement: (tag) => ({ tagName: tag.toUpperCase(), nodeType: 1, childNodes: [], _attrs: {}, setAttribute(k, v) { this._attrs[k] = v; }, removeAttribute(k) { delete this._attrs[k]; }, appendChild(c) { this.childNodes.push(c); made.push(c); return c; }, addEventListener() {}, get firstElementChild() { return this.childNodes[0] || null; } }),
    createTextNode: (s) => ({ nodeType: 3, nodeValue: s }),
  };
  const root = document.createElement("div");
  const a = state(0), b = state(0);
  mount(() => ui("div", { key: "r" }, []), root);
  let renders = 0;
  const off = onRender(() => renders++);
  const c = crank();
  const loop = createLoop({ update: () => { a.value++; b.value++; }, render: () => { a.value++; }, raf: c.raf, caf: c.caf, now: c.now, doc: null }).start();
  c.frame(1000 / 20);                    // three steps and a render: seven state writes
  await nextTick();
  assert.equal(renders, 1);
  loop.stop(); off();
});

test("fried-loop: a frame that throws does not kill the loop", () => {
  const c = crank();
  let n = 0;
  const loop = createLoop({ update: () => { if (++n === 1) throw new Error("one bad step"); }, step: 1 / 60, raf: c.raf, caf: c.caf, now: c.now, doc: null });
  loop.start();
  assert.throws(() => c.frame(17), /one bad step/);
  assert.ok(c.pending, "the next frame was still asked for");
  c.frame(17);
  assert.ok(n >= 2 && loop.running);
  loop.stop();
});

// -- a blow: time stands still, goes on slowly and comes back ----------------------------------------------------------------
// Three seconds of the wall clock at so many pictures a second; `hits` says at which update which blow lands.
function played(hz, hits, { speed = 1, step = 1 / 60, seconds = 3, touch = () => {} } = {}) {
  let t = 0, n = 0; const at = [], pictures = [], took = [], went = [];
  const loop = createLoop({ step, raf: () => 1, caf() {}, now: () => t, doc: null, reducedMotion: false, update() { n++; at.push(t); if (hits[n]) took.push(loop.impact(hits[n])); }, render(alpha, dt) { pictures.push({ t, n, alpha, now: loop.now, pace: loop.pace }); went.push(dt); } });
  loop.speed = speed; loop.start(); for (let k = 1; k <= Math.round((seconds * hz) / speed); k++) { t = (k * 1000) / hz; touch(loop, t, k); loop.tick(t); }
  return { loop, at, pictures, took, went, n, end: loop.now };
}

test("fried-loop: a blow holds back as much time as it says, and the updates are the same ones", () => {
  for (const [name, b] of Object.entries(IMPACTS)) {
    const { pictures, end, went, loop } = played(240, { 60: b }), slow = b.slow ?? 1, takes = b.still + ((b.hold ?? 0) + (b.back ?? 0) / 2) * (1 - slow);
    // (The next update is due as soon as time goes on, so the picture of the blow stands for `still`.)
    assert.ok(Math.abs(3 - end - (takes - 1 / 60)) < 1e-6, `${name}: ${3 - end}`);
    const hit = pictures.findIndex((p) => p.n === 60), still = pictures.filter((p) => p.n === 60); assert.ok(Math.abs(still.length / 240 - b.still) < 0.01, name); assert.ok(still.every((p) => p.alpha > 0.999 && p.pace === 0 || p === still.at(-1)), "the picture that stands is the one of the blow");
    for (let i = 1; i < pictures.length; i++) assert.ok(pictures[i].now >= pictures[i - 1].now - 1e-12, "the game's time never goes back"); assert.ok(pictures[hit + 5].now === pictures[hit + 1].now);
    assert.ok(Math.abs(went.reduce((a, v) => a + v, 0) - end) < 1e-6, "and render is told what has passed"); assert.equal(loop.pace, 1);
  }
});

test("fried-loop: a blow is the same at any number of pictures a second, and at any speed of the whole", () => {
  const hits = { 30: IMPACTS.perfect, 33: IMPACTS.light, 36: IMPACTS.heavy, 45: IMPACTS.perfect, 80: { still: 0, slow: 0.5, back: 0.3 } }, want = played(60, hits); assert.ok(want.took.includes(true) && want.took.includes(false));
  for (const hz of [30, 72, 90, 120, 144, 240]) { const got = played(hz, hits); assert.ok(Math.abs(got.end - want.end) < 1e-6, `${hz}: ${got.end}, not ${want.end}`); assert.deepEqual(got.took, want.took); assert.ok(got.at.every((t, i) => want.at[i] === undefined || Math.abs(t - want.at[i]) <= 1000 / 30 + 1e-6)); }
  for (const speed of [0.25, 3]) assert.ok(Math.abs(played(60, hits, { speed }).end - want.end) < 1e-6, "slowed for a look, all of it is slowed");
});

test("fried-loop: a stronger blow takes over, a weaker one cuts nothing short", () => {
  const end = (hits) => { const p = played(120, hits); return [3 - p.end, p.took]; }, [heavy] = end({ 60: IMPACTS.heavy }), [perfect] = end({ 60: IMPACTS.perfect });
  assert.deepEqual(end({ 60: IMPACTS.perfect, 61: IMPACTS.light })[1], [true, false]); assert.ok(Math.abs(end({ 60: IMPACTS.perfect, 61: IMPACTS.light })[0] - perfect) < 1e-9);
  const [both, took] = end({ 60: IMPACTS.heavy, 61: IMPACTS.perfect }); assert.deepEqual(took, [true, true]); assert.ok(both > perfect && both < heavy + perfect);
  // Two in one update: the greater, whichever comes first; and the same one twice is one.
  for (const [a, b] of [["light", "perfect"], ["perfect", "light"], ["perfect", "perfect"]]) { let t = 0, n = 0; const loop = createLoop({ raf: () => 1, caf() {}, now: () => t, doc: null, reducedMotion: false, update() { if (++n === 60) { loop.impact(IMPACTS[a]); loop.impact(IMPACTS[b]); } } }).start(); for (let k = 1; k <= 360; k++) loop.tick((t = k * 1000 / 120)); assert.ok(Math.abs(3 - loop.now - perfect) < 1e-6, `${a}, ${b}`); }
  let left = 0; const p = played(120, { 60: IMPACTS.perfect }, { touch: (loop, t) => { if (t === 1200) { loop.impact(null); left = loop.pace; } } }); assert.equal(left, 1); assert.ok(3 - p.end < perfect, "null ends it");
});

test("fried-loop: a blow with a pause, one update by hand, a stall, and a call between two frames", () => {
  // Paused in the middle of it, the rest of it is still to come.
  let held = 0; const whole = played(60, { 60: IMPACTS.perfect }).end, paused = played(60, { 60: IMPACTS.perfect }, { seconds: 4, touch: (loop, t, k) => { if (k === 65) loop.speed = 0; if (k === 100) held = loop.pace; if (k === 125) loop.speed = 1; } }); assert.equal(held, 0); assert.ok(Math.abs(paused.end - whole) < 1e-6, `${paused.end} ${whole}`);
  // One update by hand while it stands still is one update.
  let n = 0; played(60, { 60: { still: 1 } }, { touch: (loop, t, k) => { if (k === 70) loop.once(); if (k === 72) n = Math.round(loop.time * 60); } }); assert.equal(n, 61);
  // A stall is a stall: the clock on the wall has gone on, and so has the blow.
  let t = 0; const loop = createLoop({ raf: () => 1, caf() {}, now: () => t, doc: null, reducedMotion: false }).start(); loop.tick((t = 16)); assert.equal(loop.impact({ still: 0.1 }), true); loop.tick((t = 1016)); assert.equal(loop.pace, 1); assert.ok(loop.now < 0.11); assert.ok(loop.stats.dropped > 0.7);
  // From a tap, 6 ms after a picture: those 6 ms were still at full speed.
  const now = loop.now; t = 1022; loop.impact({ still: 0.05 }); assert.equal(loop.pace, 0); loop.tick((t = 1040)); assert.ok(Math.abs(loop.now - now - 0.006) < 1e-9); loop.tick((t = 1060)); assert.ok(Math.abs(loop.now - now - 0.006) < 1e-9); loop.tick((t = 1080)); assert.ok(Math.abs(loop.now - now - 0.014) < 1e-9);
  // Where the updates are far apart a blow never makes the next one come sooner.
  for (const still of [0.05, 0.12, 0.2]) assert.ok(played(60, { 5: { still } }, { step: 1 / 8 }).at[5] >= played(60, {}, { step: 1 / 8 }).at[5] - 1e-6);
});

test("fried-loop: no blow where less motion is asked for, and a clear word for one that makes no sense", () => {
  const was = globalThis.matchMedia, make = (reducedMotion) => createLoop({ raf: () => 1, caf() {}, now: () => 0, doc: null, reducedMotion }); let less = true; globalThis.matchMedia = /** @type {any} */ (() => ({ matches: less }));
  try { const loop = make(); assert.equal(loop.impact(IMPACTS.perfect), false); assert.equal(loop.pace, 1); less = false; assert.equal(loop.impact(IMPACTS.perfect), true); less = true; assert.equal(make(false).impact(IMPACTS.heavy), true); less = false; assert.equal(make(true).impact(IMPACTS.heavy), false); } finally { if (was) globalThis.matchMedia = was; else delete globalThis.matchMedia; }
  assert.equal(make(false).impact({ still: 0 }), false); assert.equal(make(false).impact(), true); for (const bad of [{ still: NaN }, { still: -1 }, { slow: Infinity }, { back: "x" }]) assert.throws(() => make(false).impact(bad), /impact: \w+ is/);
});

test("fried-loop: what is pressed while time stands still is there for the next update", () => {
  let pressed = false, seen = 0; played(60, { 60: { still: 0.2 } }, { touch: (loop, t, k) => { if (k === 64) { pressed = true; assert.equal(loop.pace, 0); } if (pressed && loop.time * 60 > 60.5 && !seen) seen = k; } }); assert.ok(seen > 70 && seen < 76, String(seen));
});

test("fried-loop: the example: the ball lands where it lands without a hit stop, only later, and a press while it stands still is swung", () => {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true }), canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 653 }) });
  const make = () => { let t = 0; const app = createApp({ canvas: canvas(), over: canvas(), size: () => ({ w: 280, h: 653, dpr: 1 }), clock: () => t, loopOptions: { raf: () => 1, caf: none, now: () => t, doc: null, reducedMotion: false }, rendererOptions: { fonts: null, makeCanvas: canvas }, soundOptions: { context: () => null } }); app.loop.start(); return { app, go(until) { for (let k = 0; k < 4000 && !until(app); k++) app.loop.tick((t += app.bodies.stepTime * 1000)); return t; }, text: () => Array.from(app.hud.ch, (c) => String.fromCodePoint(c || 32)).join("") }; };
  const fly = (stop) => { const p = make(); p.go((a) => a.loop.frame > 1); if (!stop) { const at = p.text().indexOf("stop on"); assert.ok(at > 0); p.app.gui.tap(at % p.app.hud.cols, Math.floor(at / p.app.hud.cols)); p.go((a) => !a.stops); } const t0 = p.app.loop.time; p.app.swing("perfect"); const from = p.go((a) => a.last === "perfect"), to = p.go((a) => a.ball.landed > 0); return { x: p.app.ball.x, took: to - from, steps: p.app.loop.time - t0 }; };
  const on = fly(true), off = fly(false); assert.ok(on.x > 20); assert.equal(on.x, off.x); assert.ok(on.took - off.took > 500 && on.took - off.took < 640, `${on.took} ${off.took}`);
  const p = make(); p.app.swing("heavy"); p.go((a) => a.last === "heavy"); assert.equal(p.app.loop.pace, 0); p.app.swing("light"); p.go(() => /pressed: light/.test(p.text())); assert.equal(p.app.loop.pace, 0, "seen at once"); p.go((a) => a.last === "light"); assert.equal(p.app.last, "light");
});
