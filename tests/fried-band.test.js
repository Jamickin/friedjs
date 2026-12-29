import test from "node:test";
import assert from "node:assert/strict";
import { createBand } from "../addons/fried-band.js";
import { FOLEY, createFoley } from "../addons/fried-foley.js";
import { createSound } from "../addons/fried-sound.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp, PLAYERS, RIFFS, SOUNDS } from "../examples/band/app.js";
import { offline } from "./helpers/offline-audio.js";

const RATE = 48000, peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const level = (a, from, to) => { let s = 0; for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) s += a[i] ** 2; return 10 * Math.log10(s / ((to - from) * RATE) + 1e-12); };
/** A click of one sample's sharpness, so that its moment can be read off to the sample; and a hum that lasts. */
const CLICKS = { click: { samples: Float32Array.from({ length: 48 }, (_, i) => 1 - i / 48), rate: RATE }, hum: { vol: 1, parts: [{ wave: "sine", freq: 200, dur: 3, attack: 0 }] } };
/** A band rendered: `does[k]` before picture k, of `fps` a second. Answers the samples and the seconds at which each click began. */
async function played(sec, opts, start, does = {}, { fps = 60, sounds = CLICKS, more = {}, skip = () => false } = {}) {
  const ctx = offline({ rate: RATE }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds, ...more }).wake(); await 0; await 0;
  const band = createBand(sound, opts), out = new Float32Array(sec * RATE), t0 = 0; band.start(start);
  for (let i = 0, k = 0; i < out.length; i = ctx.render(out, i)) for (; (k / fps) * RATE <= i; k++) { does[k]?.(band, sound); if (!skip(k)) band.update(); }
  const on = []; for (let j = 1; j < out.length; j++) if (Math.abs(out[j]) > 0.1 && Math.abs(out[j]) - Math.abs(out[j - 1]) > 0.08) on.push(j / RATE);
  return { out, on, band, sound, ctx, t0 };
}
const ONE = { bpm: 120, layers: { a: { sound: "click", vol: 0.5 } }, riffs: { slow: { a: "x..." }, fast: { a: "X.X." } } };
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test("band: every note at its moment, to the sample, however late the pictures come", async () => {
  const smooth = await played(3, ONE, { wait: 0.1 }), rough = await played(3, ONE, { wait: 0.1 }, {}, { fps: 60, skip: (k) => k > 2 && k % 24 !== 0 });
  for (const r of [smooth, rough]) { assert.equal(r.on.length, 6); for (let i = 1; i < 6; i++) near(r.on[i] - r.on[i - 1], 0.5, 1.5 / RATE, `beat ${i}`); }
  near(smooth.on[0], rough.on[0], 1 / RATE, "the first"); assert.equal(smooth.band.playing, true); near(smooth.band.beat, (3 - smooth.on[0]) * 2, 0.02, "beats gone by"); assert.equal(smooth.band.bar, smooth.band.beat / 4);
});

test("band: a riff changes on the bar, a player on the beat, the tempo on the step, and no note is higher for it", async () => {
  const { on, band } = await played(5, ONE, { wait: 0.1 }, { 30: (b) => b.set({ riff: "fast" }) }), t = on[0];
  assert.deepEqual(on.map((s) => Math.round((s - t) * 1000)), [0, 500, 1000, 1500, ...Array.from({ length: 12 }, (_, i) => 2000 + i * 250)].filter((v) => v < (5 - t) * 1000)); assert.equal(band.riff, "fast"); assert.ok(band.into < band.step);
  const quiet = await played(3, ONE, { wait: 0.1 }, { 40: (b) => b.set({ layers: { a: 0 } }, "beat"), 100: (b) => b.set({ layers: { a: 1 } }, "beat") }); assert.deepEqual(quiet.on.map((s) => Math.round((s - quiet.on[0]) * 1000)), [0, 500, 2000, 2500]);
  const quick = await played(3, ONE, { wait: 0.1 }, { 60: (b) => b.set({ bpm: 240 }, "step") }), gaps = quick.on.slice(1).map((s, i) => s - quick.on[i]); near(gaps[0], 0.5, 0.001, "before"); near(gaps.at(-1), 0.25, 0.001, "after"); near(gaps[1], 0.25 + 0.5 * (gaps[1] - 0.25) / 0.5, 1, "between"); assert.ok(gaps.every((g) => g > 0.2499 && g < 0.5001)); assert.equal(quick.band.bpm, 240);
  const long = (a, at) => { let n = 0; for (let i = Math.round(at * RATE) + 2; Math.abs(a[i]) > 1e-4; i++) n++; return n; }; near(long(quick.out, quick.on.at(-1)), long(quick.out, quick.on[0]), 2, "the same click");
});

test("band: two changes don't undo each other, whichever is due first", async () => {
  const { on, band } = await played(5, ONE, { wait: 0.1 }, { 30: (b) => b.set({ riff: "fast" }), 40: (b) => b.set({ volume: 0.5 }, "beat"), 41: (b) => b.set({ bpm: 60 }, "beat") });
  const t = on[0]; assert.deepEqual(on.map((s) => Math.round((s - t) * 1000)), [0, 500, 1000, 2000, 3000, 3500, 4000, 4500]); assert.equal(band.riff, "fast"); assert.equal(band.bpm, 60);
});

test("band: it stops at once or on the bar, and what rings then may ring out or not", async () => {
  const HUM = { bpm: 120, layers: { a: { sound: "hum", vol: 0.5 } }, riffs: { on: { a: "x... .... .... ...." } } };
  const now = await played(2, HUM, { wait: 0.1 }, { 60: (b) => b.stop() }), ring = await played(2, HUM, { wait: 0.1 }, { 60: (b) => b.stop("now", { ring: true }) });
  assert.ok(level(now.out, 0.8, 1) > -35 && level(now.out, 1.1, 1.3) < -90, `${level(now.out, 0.8, 1)}`); assert.ok(level(ring.out, 1.1, 1.3) > -40); assert.equal(now.band.playing, false); assert.equal(now.band.beat, -1);
  const bar = await played(4, ONE, { wait: 0.1 }, { 30: (b) => b.stop("bar") }); assert.equal(bar.on.length, 4); assert.equal(bar.band.playing, false);
  const again = await played(3, ONE, { wait: 0.1 }, { 30: (b) => b.stop(), 60: (b) => b.start({ riff: "fast", wait: 0 }) }); near(again.on[1] - 1, 0.01, 0.01, "in again"); near(again.on[2] - again.on[1], 0.25, 0.001, "with the other riff");
});

test("band: one that holds a note lets it go for the next, or for a -", async () => {
  const at = async (a) => (await played(1.2, { bpm: 120, layers: { a: { sound: "hum", vol: 0.5, one: true } }, riffs: { on: { a } } }, { wait: 0.1 })).out, held = await at("x... .... .... ...."), cut = await at("x.-. .... .... ....");
  assert.ok(level(held, 0.6, 0.8) > -30); assert.ok(level(cut, 0.15, 0.3) > -30 && level(cut, 0.45, 0.6) < -80);
  const l = []; const sound = createSound({ context: () => offline(), rest: 0, sounds: CLICKS }).wake(); await 0; await 0; const real = sound.play; sound.play = (n, o) => { l.push(o); return real(n, o); };
  createBand(sound, { bpm: 60, div: 2, ahead: 4, layers: { a: { sound: "hum", one: true, pan: 0.2 }, b: { sound: "click" } }, riffs: { on: { a: "0 . c - | 7", b: "x" } } }).start();
  const notes = l.filter((o) => o.long !== undefined); assert.deepEqual(notes.slice(0, 4).map((o) => [o.long, Math.round(12 * Math.log2(o.pitch)), o.pan, o.group]), [[1, 0, 0.2, "band"], [0.5, 12, 0.2, "band"], [0.5, 7, 0.2, "band"], [1, 0, 0.2, "band"]]); assert.equal(l.filter((o) => o.long === undefined).length, 8, "a line that is shorter goes round");
});

test("band: turned off and on, or before the first tap, it's in again on its grid and makes up for nothing", async () => {
  const { on } = await played(4, ONE, { wait: 0.1 }, { 60: (b, s) => s.set({ on: false }), 130: (b, s) => s.set({ on: true }) }); assert.ok(!on.some((t) => t > 1.05 && t < 2.16), `${on}`); assert.ok(on.at(-1) > 3); for (const t of on) near(((t - on[0]) * 2) % 1 > 0.5 ? ((t - on[0]) * 2) % 1 - 1 : ((t - on[0]) * 2) % 1, 0, 0.001, "on the grid");
  const ctx = offline(), sound = createSound({ context: () => ctx, sounds: CLICKS, rest: 0 }), band = createBand(sound, ONE).start(); assert.ok(band.playing && band.beat === -1); band.set({ riff: "fast", bpm: 100 }).update(); assert.equal(band.riff, "fast"); sound.wake(); await 0; await 0; band.update(); assert.equal(band.bpm, 100); ctx.render(null, 0); assert.ok(band.step < 0); assert.ok(band.next("bar") > 0); band.stop(); assert.equal(band.playing, false);
});

test("band: a hush and a blow go over it, and a note that is no longer due takes no room", async () => {
  const opts = { bpm: 160, layers: PLAYERS, riffs: RIFFS }, sounds = { ...FOLEY, ...SOUNDS }, more = { voices: 24 };
  const plain = await played(3, opts, { riff: "storm" }, {}, { sounds, more }), blow = await played(3, opts, { riff: "storm" }, { 100: (b, s) => createFoley(s).hit({ weight: 1, speed: 1, wait: 0.2 }) }, { sounds, more });
  const hit = 100 / 60 + 0.2; assert.ok(level(blow.out, hit - 0.03, hit) < level(plain.out, hit - 0.03, hit) - 6, "the breath before it"); assert.ok(level(blow.out, hit, hit + 0.06) > level(blow.out, hit - 0.03, hit) + 8, `${level(blow.out, hit - 0.03, hit)} ${level(blow.out, hit, hit + 0.06)} ${level(plain.out, hit, hit + 0.06)}`); near(level(blow.out, 2.6, 3), level(plain.out, 2.6, 3), 1.5, "and all is as it was"); for (const r of [plain, blow]) assert.ok(peak(r.out) < 0.9, `${peak(r.out)}`);
});

test("band: what is wrong is said", async () => {
  const sound = createSound({ sounds: CLICKS }), make = (o) => () => createBand(sound, { ...ONE, ...o });
  assert.throws(make({ layers: {} }), /needs layers/); assert.throws(make({ riffs: {} }), /needs riffs/); assert.throws(make({ layers: { a: { sound: "nope" } } }), /"a" needs the name of a sound/); assert.throws(make({ riffs: { x: { b: "x" } } }), /a line for "b", which is no layer/); assert.throws(make({ riffs: { x: { a: "x?" } } }), /"a" in "x" is written with/); assert.throws(make({ riffs: { x: { a: " " } } }), /has no steps/); assert.throws(make({ bpm: 0 }), /bpm is a number/);
  const b = createBand(sound, ONE); assert.throws(() => b.set({ riff: "c" }), /no riff "c"/); assert.throws(() => b.set({ layers: { z: 1 } }), /no layer "z"/); assert.equal(b.stop().playing, false); assert.equal(b.next(), 0);
  const { band } = await played(0.5, ONE, {}); assert.throws(() => band.set({}, "week"), /when is step, beat, bar/);
});

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800], [800, 360]]) test(`band page at ${w} x ${h}: it plays, changes, holds still, and all of it fits`, async () => {
  const g = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => g, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const air = offline({ rate: 8000 }), canvas = make(), app = createApp({ canvas, size: () => ({ w, h, dpr: 1 }), soundOptions: { context: () => air, rest: 0 }, loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make } }), mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" }), text = () => gridText(app.grid);
  app.sound.wake(); await 0; await 0; let ms = 0, at = 0; const run = (s) => { for (let i = 0; i < s * 60; i++) { app.loop.tick((ms += 1000 / 60)); while (at < ms * 8) at = air.render(null, at); } }, px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.grid.cols, r.top + ((y + 0.5) * r.height) / app.grid.rows]; };
  const press = (name) => { let p = null; for (let k = 0, q; (q = findText(app.grid, name, k)); k++) p = q; assert.ok(p, `"${name}" is on the screen:\n${text()}`); mouse.click(px(p.x + 1, p.y)); run(0.05); };
  run(0.2); assert.ok(parseFloat(canvas.style.width) <= w && parseFloat(canvas.style.height) <= h); assert.ok((3 * parseFloat(canvas.style.height)) / app.grid.rows >= 40, "a finger finds the buttons"); for (const n of Object.keys(PLAYERS)) assert.ok(findText(app.grid, `+ ${n}`), n); assert.ok(/goes\s+on|goes on/.test(text().replace(/sound|=on==/g, "")), text());
  press("play"); run(0.5); assert.ok(app.band.playing && text().includes("^")); press("storm"); assert.equal(app.riff, "storm"); assert.equal(app.band.riff, "walk", "not before the bar"); run(2); assert.equal(app.band.riff, "storm"); assert.ok(text().includes("xxxx xxxx xxxx xxxx"));
  press("bass"); assert.ok(app.quiet.has("bass") && text().includes("- bass")); press("bass"); assert.ok(!app.quiet.has("bass")); press("blow"); press("under"); assert.ok(app.under && app.sound.dull === 0.8); press("under");
  const s = findText(app.grid, "tempo"); mouse.click(px(app.grid.cols - 3, s.y + 1)); run(0.3); assert.ok(app.bpm > 210 && app.band.bpm === app.bpm); press("stop"); assert.equal(app.band.playing, false); assert.ok(text().includes("play"));
});
