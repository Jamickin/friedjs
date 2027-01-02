import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as I from "../addons/fried-instruments.js";
import { createBand } from "../addons/fried-riff.js";
import { createSound } from "../addons/fried-sound.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp } from "../examples/instruments/app.js";
import { crewOf, HEAT, PLAYERS, RIFFS } from "../examples/instruments/crew.js";
import { offline } from "./helpers/offline-audio.js";

const RATE = 22050, D4 = 293.665, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const level = (a, from, to, rate = RATE) => { let s = 0; for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) s += a[i] ** 2; return 10 * Math.log10(s / ((to - from) * rate) + 1e-12); };
/** How much of a pitch there is in `long` seconds from `at` on. */
const much = (a, hz, at, long, rate = RATE) => { let x = 0, y = 0; const from = Math.round(at * rate), n = Math.round(long * rate); for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), p = (2 * Math.PI * hz * i) / rate; x += w * a[from + i] * Math.cos(p); y += w * a[from + i] * Math.sin(p); } return Math.hypot(x, y) / n; };
/** How many cents off `hz` it is. */
const off = (a, hz, at, long, rate) => { let best = 0, where = 0; for (let c = -60; c <= 60; c += 2) { const m = much(a, hz * 2 ** (c / 1200), at, long, rate); if (m > best) { best = m; where = c; } } return where; };
/** A band rendered: `does[k]` before picture k. */
async function played(sec, sounds, opts, start = {}, does = {}) {
  const ctx = offline({ rate: RATE }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, voices: 32, sounds }).wake(); await 0; await 0;
  const asked = [], real = sound.play; sound.play = (name, o) => { const ok = real(name, o); asked.push({ name, ...o, ok }); return ok; };
  const band = createBand(sound, opts), out = new Float32Array(Math.round(sec * RATE)); band.start({ wait: 0.05, ...start });
  for (let i = 0, k = 0; i < out.length; i = ctx.render(out, i)) for (; (k / 60) * RATE <= i; k++) { does[k]?.(band, sound); band.update(); }
  return { out, band, sound, asked };
}
const sine = (hz, sec) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => 0.9 * Math.sin((2 * Math.PI * hz * i) / RATE));
// 441 Hz: fifty samples a turn, so any whole number of them goes round.
const PLAIN = { note: { samples: () => sine(441, 0.5), sustain: [44 / 441, 220 / 441], soft: 0.02 }, hum: { samples: () => sine(441, 0.5), loop: true }, tick: { samples: [1, 0.5, 0.2] }, tock: { samples: [0.5, 0.2] } };

test("instruments: every sound of them is whole, within bounds, goes round without a seam, and lies round nothing", () => {
  for (const [name, r] of Object.entries(crewOf().sounds)) for (let k = 0; k < (r.takes ?? 1); k++) {
    const a = r.samples(k); let jump = 0, sum = 0; for (let i = 1; i < a.length; i++) { jump = Math.max(jump, Math.abs(a[i] - a[i - 1])); sum += a[i]; }
    assert.ok(a.every(Number.isFinite), name); near(peak(a), 0.9, 0.001, `${name} peak`); assert.ok(Math.abs(sum / a.length) < 0.02, `${name} mean ${sum / a.length}`); assert.ok(a.length < 1.6 * RATE, name);
    if (r.sustain) { const [from, to] = r.sustain.map((t) => Math.round(t * RATE)); assert.equal(to, a.length, name); assert.ok(Math.abs(a[from] - a[to - 1]) <= jump, `${name}: a seam`); }
    else if (r.loop) assert.ok(Math.abs(a[0] - a.at(-1)) <= jump, `${name}: a seam`); else assert.ok(level(a, a.length / RATE - 0.02, a.length / RATE) < level(a, 0, 0.1) - 14, `${name} ends softly`);
  }
});

test("instruments: a line's 0 is a D on each, and all of them agree", () => {
  const { sounds, layers } = crewOf(), zero = { gurdy: D4, fiddle: D4, fife: 2 * D4, trumpet: D4, guitar: D4 / 2 };
  for (const [n, hz] of Object.entries(zero)) for (const [up, name] of Object.entries(layers[n].sound)) { const r = sounds[name], from = r.sustain ? r.sustain[0] : 0.1, long = r.sustain ? r.sustain[1] - from : 0.5, f = hz * 2 ** (up / 12); near(off(r.samples(0), f, from, long), 0, 6, `${name}, cents`); }
  const d = sounds.drone.samples(0), long = d.length / RATE; for (const hz of [D4 / 4, D4 / 2, 0.75 * D4]) { near(off(d, hz, 0, long), 0, 4, `the drone at ${hz}`); assert.ok(much(d, hz, 0, long) > 10 * much(d, hz * 1.06, 0, long)); }
  near(off(I.fiddle({ up: -5 }).sounds["fiddle 0"].samples(0), D4 * 2 ** (-5 / 12), 0.34, 0.8), 0, 4, "lower by five half tones");
});

test("instruments: nothing is worked out before it's wanted, and only what a game names", () => {
  const one = I.together(I.fiddle(), I.ropeDrum()); assert.deepEqual(Object.keys(one.layers), ["fiddle", "drum", "roll"]); assert.ok(Object.values(one.sounds).every((r) => typeof r.samples === "function"));
  assert.throws(() => I.together(I.fiddle(), I.fiddle()), /two of them are called "fiddle/); assert.equal(Object.keys(I.together(I.fiddle(), I.fiddle({ name: "second" })).layers).length, 2);
  assert.throws(() => I.fiddle({ bits: 1.5 }), /bits is a whole number/); assert.throws(() => I.fife({ up: 40 }), /up is half tones/); assert.throws(() => I.spanishGuitar({ chord: [] }), /a chord is half tones/);
  const rough = I.fife({ bits: 5, hold: 2 }).sounds["fife 0"].samples(0); assert.ok(new Set(rough).size <= 32); for (let i = 0; i < 2000; i += 2) assert.equal(rough[i], rough[i + 1]);
  for (const c of I.TRUMPET_NOTES) assert.ok("0123456789abcdefghijklmnopqrstuvw".includes(c));
});

test("instruments: a bow shakes its note, a trumpet opens as it gets louder, a drum has its rattle and a hard stroke more of it", () => {
  const { sounds } = crewOf(), high = (a, from, to) => { let s = 0, all = 0; for (let i = Math.round(from * RATE) + 1; i < to * RATE; i++) { s += (a[i] - a[i - 1]) ** 2; all += a[i] ** 2; } return s / all; };
  const f = sounds["fiddle 12"].samples(0), at = (t) => off(f, 2 * D4, t, 0.06); const heights = Array.from({ length: 20 }, (_, i) => at(0.4 + i * 0.04)); assert.ok(Math.max(...heights) - Math.min(...heights) >= 10 && Math.max(...heights) - Math.min(...heights) <= 40, `${heights}`);
  const t = sounds["trumpet 0"].samples(0); const open = (x) => much(t, 6 * D4, x, 0.03) / much(t, D4, x, 0.03); assert.ok(open(0.075) > 1.5 * open(0.005), `${open(0.005)} ${open(0.075)}`);
  const soft = sounds.drum.samples(0), hard = sounds["drum hard"].samples(0); assert.ok(high(hard, 0.02, 0.15) > high(soft, 0.02, 0.15));
});

test("sound: a note that is held goes on past its samples, is let go when it's said, and slides", async () => {
  const ctx = offline({ rate: RATE }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds: PLAIN }).wake(); await 0; await 0; const out = new Float32Array(4 * RATE);
  assert.ok(sound.play("note", { at: 0.1, long: 2 })); assert.ok(sound.play("note", { at: 2.5, long: 1, pitch: 2, slide: { pitch: 1, over: 0.4 } })); for (let i = 0; i < out.length; ) i = ctx.render(out, i);
  near(level(out, 1.7, 2), level(out, 0.3, 0.5), 0.3, "as loud after two seconds"); assert.ok(level(out, 2.3, 2.45) < -60, "let go"); near(off(out, 441, 0.3, 1.7), 0, 3, "with no seam");
  assert.ok(much(out, 882, 3, 0.4) > 20 * much(out, 441, 3, 0.4), "there"); assert.ok(much(out, 441 * 1.5, 2.67, 0.06) > 3 * much(out, 441, 2.67, 0.06), "half way");
  assert.throws(() => sound.play("note", { slide: { pitch: 0, over: 1 } }), /pitch of a slide/); assert.throws(() => createSound({ context: () => offline(), sounds: { a: { samples: [0, 1], sustain: [0, 9] } } }).wake().play("a"), /sustain of "a" is \[from, to\]/);
});

test("band: a tied note slides from the one before, a lifted or repeated one doesn't, and what is taken back is gone", async () => {
  const opts = { bpm: 60, div: 2, layers: { a: { sound: { 0: "note", 12: "note" }, one: true, slide: 0.1, from: 0.1 } }, riffs: { on: { a: "0 7 . - 7 7 c 0" }, off: { a: "-" } } };
  const { asked } = await played(4.2, PLAIN, opts), slid = asked.slice(0, 6).map((o) => (o.slide ? Math.round(12 * Math.log2(o.slide.pitch)) : null)); assert.deepEqual(slid, [null, -12, null, null, 7 - 12, 12]); assert.equal(asked[1].from, 0.1); assert.equal(asked[0].from, undefined);
  const cut = await played(3, PLAIN, { ...opts, riffs: { on: { a: "0 7 0 7" }, off: { a: "-" } } }, {}, { 45: (b) => b.set({ riff: "off" }, "beat") }); assert.ok(level(cut.out, 0.7, 0.95) > -30); assert.ok(level(cut.out, 1.2, 2.9) < -80, `${level(cut.out, 1.2, 2.9)}`);
});

test("band: two tied notes take the room of one", async () => {
  const layers = { a: { sound: "note", vol: 0.6, one: true, slide: 0.05, from: 0.1 } }, { asked, out } = await played(3, PLAIN, { bpm: 240, layers, riffs: { on: { a: "0 2 4 5" } } });
  assert.ok(asked.length > 40 && asked.every((o) => o.ok)); assert.ok(peak(out) < 0.66, `${peak(out)}`); assert.ok(level(out, 2, 2.8) > level(out, 0.15, 0.2) - 2);
});

test("band: what lasts holds through a change of riff, goes where its line says, swells, and is let go", async () => {
  const layers = { d: { sound: "hum", vol: 0.5, lasts: true }, t: { sound: "tick", vol: 0.1 } }, riffs = { one: { d: "0", t: "x..." }, two: { d: ".... .... .... ....", t: "x." }, high: { d: "c", t: "x" }, none: { t: "x" } };
  const { out, band } = await played(9, PLAIN, { bpm: 120, layers, riffs }, { riff: "one" }, { 60: (b) => b.set({ riff: "two" }), 200: (b) => b.set({ riff: "high" }), 320: (b) => b.set({ riff: "none" }) });
  const levels = Array.from({ length: 18 }, (_, i) => level(out, 0.5 + i * 0.2, 0.7 + i * 0.2)); assert.ok(Math.max(...levels) - Math.min(...levels) < 0.5, `no gap: ${levels.map(Math.round)}`);
  assert.ok(much(out, 882, 4.8, 0.5) > 20 * much(out, 441, 4.8, 0.5), "an octave up"); assert.ok(level(out, 6.5, 8.5) < -30, "and gone"); assert.equal(band.riff, "none");
  const wheel = await played(4.1, PLAIN, { bpm: 60, layers: { d: { ...layers.d, swell: 0.4, turn: 2 } }, riffs: { one: { d: "0" } } }); near(level(wheel.out, 2.45, 2.65) - level(wheel.out, 3.45, 3.65), 20 * Math.log10(1.4 / 0.6), 1, "the wheel");
  const stopped = await played(2, PLAIN, { bpm: 120, layers, riffs }, {}, { 60: (b) => b.stop() }); assert.ok(level(stopped.out, 1.2, 2) < -80);
});

test("band: with the heat players come and go, and saying it every picture costs nothing", async () => {
  const layers = { a: { sound: "tick", heat: [0.2, 0.4] }, b: { sound: "tock", heat: [0, 0, 0.5, 0.7] }, c: { sound: "tick", hard: "tock", vol: 0.5 } }, riffs = { on: { a: "x", b: "x", c: "X.x." } };
  const at = async (heat) => { const { asked } = await played(0.4, PLAIN, { bpm: 120, layers, riffs }, { heat }); return [...new Set(asked.filter((o) => o.at < 0.06).map((o) => `${o.name} ${o.volume.toFixed(2)}`))]; };
  assert.deepEqual(await at(0), ["tock 0.70", "tock 0.50"]); assert.deepEqual(await at(0.3), ["tick 0.35", "tock 0.70", "tock 0.50"]); assert.deepEqual(await at(0.6), ["tick 0.70", "tock 0.35", "tock 0.50"]); assert.deepEqual(await at(1), ["tick 0.70", "tock 0.50"]);
  const still = await played(3, PLAIN, { bpm: 120, layers, riffs }, { heat: 0.3 }), said = await played(3, PLAIN, { bpm: 120, layers, riffs }, { heat: 0.3 }, Object.fromEntries(Array.from({ length: 180 }, (_, k) => [k, (b) => b.set({ heat: 0.3 }, "beat")]))); assert.equal(said.asked.length, still.asked.length); assert.deepEqual(said.out, still.out);
  const dial = await played(3, PLAIN, { bpm: 120, layers, riffs }, {}, Object.fromEntries(Array.from({ length: 120 }, (_, k) => [k, (b) => b.set({ heat: k / 120, layers: { c: 1 } }, "beat")]))); near(dial.band.heat, 1, 0.03, "where the dial is"); assert.ok(dial.asked.length < 12 * still.asked.length);
});

test("band: what is wrong with a player is said", () => {
  const sound = createSound({ sounds: PLAIN }), make = (a) => () => createBand(sound, { layers: { a: { sound: "note", ...a } }, riffs: { on: { a: "0" } } });
  assert.throws(make({ slide: 0.1 }), /holds one at a time/); assert.throws(make({ sound: {} }), /go by the note/); assert.throws(make({ sound: { 0: "nope" } }), /needs the name of a sound/); assert.throws(make({ hard: "nope" }), /needs the name of a sound/);
  assert.throws(make({ heat: [0.5, 0.2] }), /the heat of "a"/); assert.throws(make({ heat: [0.5] }), /the heat of "a"/); assert.throws(make({ lasts: true, sound: { 0: "hum", 5: "hum" } }), /one sound/); assert.throws(() => make({})().set({ heat: 2 }), /heat is a number/);
});

test("the crew: from calm to battle no note is lost for want of room, and it never gets too loud", async () => {
  const { sounds, layers } = crewOf(), warm = Object.fromEntries(Object.entries(layers).map(([n, l]) => [n, { ...l, heat: HEAT[n] }]));
  let before = 0; for (const heat of [0, 0.5, 1]) { const { out, asked } = await played(6, sounds, { bpm: 104, beats: 2, div: 6, layers: warm, riffs: RIFFS }, { riff: "deck", heat }), lost = asked.filter((o) => !o.ok).length; assert.ok(lost <= 1, `${asked.filter((o) => !o.ok).map((o) => `${o.name} ${o.at.toFixed(2)}`)} of ${asked.length} at ${heat}`); assert.ok(peak(out) < 0.75, `${peak(out)}`); assert.ok(asked.length > before, "more to hear"); before = asked.length * 0.6; }
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("a game in TypeScript gets their types", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", fileURLToPath(new URL("types/instruments.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout);
});

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800], [800, 360]]) test(`instruments page at ${w} x ${h}: each alone, all of them, the dial, and all of it fits`, async () => {
  const g = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => g, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const air = offline({ rate: 8000 }), canvas = make(), app = createApp({ canvas, size: () => ({ w, h, dpr: 1 }), soundOptions: { context: () => air, rest: 0 }, loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make } }), mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" }), text = () => gridText(app.grid);
  app.sound.wake(); await 0; await 0; let ms = 0, at = 0, loud = 0; const some = new Float32Array(128), run = (s) => { loud = 0; for (let i = 0; i < s * 60; i++) { app.loop.tick((ms += 1000 / 60)); while (at < ms * 8) { at += air.render(some, 0); loud = Math.max(loud, peak(some)); } } }, px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.grid.cols, r.top + ((y + 0.5) * r.height) / app.grid.rows]; };
  const press = (name) => { let p = null; for (let k = 0, q; (q = findText(app.grid, name, k)); k++) p = q; assert.ok(p, `"${name}" is on the screen:\n${text()}`); mouse.click(px(p.x + 1, p.y)); run(0.05); };
  run(0.1); assert.ok(parseFloat(canvas.style.width) <= w && parseFloat(canvas.style.height) <= h); assert.ok((3 * parseFloat(canvas.style.height)) / app.grid.rows >= 40, "a finger finds the buttons"); assert.ok(text().replace(/sound|=on==/g, "").includes("hear"), text());
  for (const n of Object.keys(PLAYERS)) { press(n); run(0.6); assert.equal(app.who, n); assert.ok(app.band().playing && loud > 0.02, `${n} ${loud}`); assert.ok(text().includes(`> ${n}`)); } press("trumpet"); assert.equal(app.who, "");
  press("play"); run(0.3); const s = findText(app.grid, "calm"); assert.equal(app.does("trumpet").much, 0); mouse.click(px(app.grid.cols - 2, s.y + 1)); run(1.5); assert.ok(app.heat > 0.95 && app.band().heat > 0.95); assert.equal(app.does("trumpet").much, 1); assert.equal(app.does("guitar").layer, "strum"); assert.ok(app.says === "battle" && app.band().bpm === 120, `${app.band().bpm}`);
  press("boom"); press("stop"); run(1.2); run(0.2); assert.ok(loud < 0.05, `${loud}`); assert.ok(text().includes("play"));
});
