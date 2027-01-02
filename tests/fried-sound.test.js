import test from "node:test";
import assert from "node:assert/strict";
import { createHearing, createSound, ELEMENT_SOUNDS, HEARING_RULES, renderSound, soundElements, SOUNDS, soundWind, WIND } from "../addons/fried-sound.js";
import { createElements } from "../addons/fried-elements.js";
import { createApp } from "../examples/elements/app.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp as createWindApp, flight, LOOPS } from "../examples/wind/app.js";
import { offline } from "./helpers/offline-audio.js";

const TAU = Math.PI * 2;

// ---- a sound device that writes down what it's told

function device({ state = "running" } = {}) {
  const made = [], log = { starts: [], stops: 0, resumes: 0, suspends: 0 };
  const param = (value) => ({ value, turns: 0, setTargetAtTime(v, at) { assert.ok(Number.isFinite(v) && Number.isFinite(at), `${v} at ${at}`); assert.ok(at >= ctx.currentTime); this.value = v; this.turns++; }, setValueAtTime(v, at) { this.setTargetAtTime(v, at); this.turns--; }, linearRampToValueAtTime(v, at) { this.setTargetAtTime(v, at); }, cancelScheduledValues() {} });
  const node = (kind, more = {}) => { const o = { kind, to: [], connect(q) { o.to.push(q); return q; }, disconnect() { o.to.length = 0; o.gone = true; }, ...more }; made.push(o); return o; };
  const source = (kind, more) => node(kind, { start(at) { log.starts.push({ kind, node: this, at }); }, stop() { log.stops++; }, ...more });
  const ctx = {
    state, currentTime: 0, sampleRate: 44100, destination: node("out"), made, log,
    createGain: () => node("gain", { gain: param(1) }),
    createBiquadFilter: () => node("filter", { frequency: param(350), Q: param(1) }),
    createStereoPanner: () => node("pan", { pan: param(0) }),
    createWaveShaper: () => node("bend"),
    createPeriodicWave: (real, imag) => ({ real, imag }),
    createOscillator: () => source("tone", { frequency: param(440), setPeriodicWave(w) { this.own = w; } }),
    createBuffer: (_, n, rate) => { const d = new Float32Array(n); return { duration: n / rate, getChannelData: () => d }; },
    createBufferSource: () => source("samples", { playbackRate: param(1) }),
    resume() { log.resumes++; ctx.state = "running"; return Promise.resolve(); },
    suspend() { log.suspends++; ctx.state = "suspended"; return Promise.resolve(); },
    close() { ctx.state = "closed"; },
  };
  return ctx;
}
/** A player that has been tapped, on such a device. */
function player(opts = {}, dev = device()) { const sound = createSound({ context: () => dev, rest: 0, ...opts }); return { sound: sound.wake(), dev }; }
const after = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

// ---- the samples

for (const [name, s] of Object.entries(SOUNDS)) test(`sound: "${name}" is there, whole, not lopsided, and ends in silence`, () => {
  for (let seed = 1; seed <= (s.takes ?? 1); seed++) {
    const a = renderSound(s, { seed });
    assert.ok(a.every((v) => v >= -1 && v <= 1));
    assert.ok(peak(a) > 0.95, "its loudest is 1");
    assert.ok(Math.abs(a.reduce((q, v) => q + v, 0) / a.length) < 0.03);
    if (s.loop) assert.ok(Math.abs(a[0] - a[a.length - 1]) < 0.4, "no jump where it starts over");
    else { assert.ok(Math.abs(a[a.length - 1]) < 0.02); assert.ok(peak(a.subarray(0, 800)) > 0.2, "it starts at once"); }
    assert.deepEqual(renderSound(s, { seed }), a, "the same seed, the same sound");
  }
});

test("sound: it goes in steps: coarse samples, held, and pitch and loudness a sixtieth at a time", () => {
  const a = renderSound([{ wave: "sine", freq: 300, to: 900, dur: 0.5 }], { hold: 4, bits: 3 });
  for (let i = 0; i < a.length; i += 4) assert.ok(a[i] === a[i + 1] && a[i] === a[i + 3]);
  assert.ok(new Set(a).size <= 9);
  const fine = renderSound([{ wave: "square", freq: 300, dur: 0.5 }], { hold: 1, bits: 16 }), loud = new Set(fine.map(Math.abs));
  assert.ok(loud.size <= 16, `${loud.size} levels`);
  assert.equal(renderSound([{ wave: "saw", freq: 100, dur: 0.5 }], { rate: 8000 }).length, 4000);
  // Noise is brighter the higher it's set, and a glide goes where it says.
  const turns = (b) => { let k = 0; for (let i = 1; i < b.length; i++) if (b[i] * b[i - 1] < 0) k++; return k; };
  assert.ok(turns(renderSound([{ wave: "noise", freq: 5000, dur: 0.3 }])) > 1.5 * turns(renderSound([{ wave: "noise", freq: 300, dur: 0.3 }])));
  const up = renderSound([{ wave: "square", freq: 100, to: 1600, dur: 1 }], { bits: 12 });
  assert.ok(turns(up.subarray(5000, 8000)) > 1.5 * turns(up.subarray(0, 3000)));
});

test("sound: a mistake in a sound says what is wrong", () => {
  assert.throws(() => renderSound({}), /needs parts/);
  assert.throws(() => renderSound([{ wave: "sin", freq: 100, dur: 1 }]), /noise, sine, triangle, saw, square \(got sin\)/);
  assert.throws(() => renderSound([{ wave: "sine", dur: 1 }]), /freq is a number/);
  assert.throws(() => renderSound([{ wave: "sine", freq: 100 }]), /dur is a number/);
});

// ---- places

test("hearing: louder near, silent far off, and left and right", () => {
  const h = createHearing(120, 60, { x: 60, y: 30 }), g = (x, y) => h.at(x, y).gain;
  assert.equal(g(60, 30), 1);
  for (let d = 1; d < 29; d++) assert.ok(g(60, 30 - d) <= g(60, 31 - d) && g(60 + d * 2, 30) <= g(58 + d * 2, 30));
  assert.equal(g(60 + 20, 30), g(60, 30 + 10), "a character is twice as high as wide");
  assert.ok(g(60, 40) < 0.8 && g(60, 40) > 0.4);
  assert.equal(createHearing(120, 60, { x: 0, y: 0 }).at(119, 59).gain, 0);
  assert.deepEqual([h.at(20, 30).pan, h.at(60, 5).pan, h.at(110, 30).pan], [-1, 0, 1]);
  assert.equal(h.at(60, 5).dull, 0);
  // Loudness goes in steps, and there are only so many of them.
  assert.ok(new Set(h.field.gain).size <= HEARING_RULES.levels + 1);
  assert.ok(h.at(-4, 30).gain > 0 && h.at(-4, 30).gain < h.at(20, 30).gain, "off the ground, too");
});

test("hearing: a wall is quieter and duller, an open door less so, and it hears of what is taken down", () => {
  const cols = 60, rows = 40, wall = new Float32Array(cols * rows), h = createHearing(cols, rows, { x: 30, y: 10 });
  const open = h.at(30, 20);
  for (let x = 0; x < cols; x++) wall[15 * cols + x] = 2;
  const shut = h.setWalls(wall).at(30, 20);
  assert.ok(shut.gain < open.gain * 0.35 && shut.gain > 0, `${shut.gain} of ${open.gain}`);
  assert.equal(shut.dull, 1);
  assert.equal(h.at(30, 12).dull, 0, "this side of it is as it was");
  wall[15 * cols + 40] = 0;
  const door = h.setWalls(wall).at(30, 20);
  assert.ok(door.gain > shut.gain && door.gain < open.gain && door.dull < 1 && door.dull > 0, JSON.stringify(door));
  assert.deepEqual(h.setWalls(null).at(30, 20), open);
  // One that is slanted, stones touching at their corners, is a wall as well.
  wall.fill(0);
  for (let k = 0; k < rows; k++) wall[k * cols + 10 + k] = 1;
  assert.equal(h.moveTo(45, 10).setWalls(wall).at(8, 30).dull, 1);
  // What burns in a wall's own place, or a listener in one, is still heard.
  assert.ok(h.moveTo(20, 10).at(21, 11).gain > 0.8);
});

test("hearing: worked out once, not for each that asks", () => {
  const h = createHearing(142, 44), f = h.field.gain, was = f[5];
  f[5] = 0.123;
  assert.ok(Math.abs(h.field.gain[5] - 0.123) < 1e-6);
  h.moveTo(h.x, h.y); h.setWalls(new Float32Array(142 * 44));
  assert.ok(Math.abs(h.field.gain[5] - 0.123) < 1e-6, "nothing has changed");
  assert.equal(h.moveTo(10, 10).moveTo(71, 22).field.gain[5], was);
  assert.throws(() => h.setWalls([1, 2]), /one number a character/);
  assert.throws(() => h.moveTo(NaN, 1), /numbers/);
  assert.throws(() => createHearing(0, 5), /whole cols and rows/);
});

// ---- the player

test("sound: nothing before the first tap, nothing where there is no sound, and it says what it doesn't know", async () => {
  const none = createSound();                      // (Node has no AudioContext)
  assert.equal(none.wake().play("tap"), false);
  none.voice("roar").set({ volume: 1 }).stop(); none.set({ on: false }); none.set({ on: true }); none.close();
  let asked = 0;
  const dev = device({ state: "suspended" }), sound = createSound({ context: () => { asked++; return dev; }, rest: 0 });
  assert.equal(sound.play("tap"), false);
  assert.equal(asked, 0, "no device is opened until it may be");
  assert.throws(() => sound.play("boom"), /no sound "boom": crackle, pop/);
  const target = new EventTarget(), undo = sound.attach(target);
  target.dispatchEvent(new Event("pointerup"));
  assert.equal(asked, 1);
  sound.play("tap");
  await after(0);
  assert.equal(dev.log.starts.length, 1, "the tap that woke it is heard");
  // A phone took the sound away: the next tap brings it back.
  dev.state = "interrupted";
  assert.equal(sound.awake, false);
  target.dispatchEvent(new Event("touchend")); await after(0);
  assert.equal(sound.awake, true);
  undo(); dev.state = "suspended";
  target.dispatchEvent(new Event("pointerup"));
  assert.equal(dev.log.resumes, 2);
});

test("sound: off is off at once, and on again brings back what lasts", async () => {
  const { sound, dev } = player(), roar = sound.voice("roar", { volume: 1 });
  sound.play("hiss");
  assert.equal(sound.sounding, 2);
  sound.set({ on: false });
  assert.deepEqual([sound.sounding, sound.awake, sound.play("tap")], [0, false, false]);
  assert.ok(dev.log.stops >= 2);
  await after(0.3);
  assert.equal(dev.state, "suspended", "the device sleeps too");
  sound.wake();
  assert.equal(dev.state, "suspended", "a tap doesn't turn it on");
  sound.set({ on: true }); await after(0);
  assert.equal(roar.sounding, true);
  sound.set({ volume: 0.3 });
  assert.equal(sound.volume, 0.3);
  assert.throws(() => sound.set({ volume: 3 }), /volume is a number from 0 to 1/);
});

test("sound: after a silence the device sleeps, and the next sound wakes it", async () => {
  const { sound, dev } = player({ rest: 0.05 });
  sound.play("tap");
  await after(0.12);
  assert.equal(dev.state, "suspended");
  assert.equal(sound.awake, true, "it can still be heard: it wakes by itself");
  const n = dev.log.starts.length;
  sound.play("tap"); await after(0);
  assert.equal(dev.log.starts.length, n + 1);
  const v = sound.voice("roar", { volume: 1 });
  await after(0.12);
  assert.equal(dev.state, "running", "never while something lasts");
  v.set({ volume: 0 }); await after(0.12);
  assert.equal(dev.state, "suspended");
  v.set({ volume: 1 }); await after(0);
  assert.equal(v.sounding, true);
  sound.close();
});

test("sound: however many are played, together they stay under the whole, and only so many sound", () => {
  const { sound, dev } = player({ voices: 6 }), roars = Array.from({ length: 30 }, () => sound.voice("roar", { volume: 1 }));
  for (let k = 0; k < 400; k++) { sound.play(k % 3 ? "pop" : "crackle", { volume: 0.2 + (k % 5) / 5 }); dev.currentTime += 0.004; assert.ok(sound.level <= 1, `${sound.level}`); assert.ok(sound.sounding <= 36); }
  assert.ok(dev.log.starts.length > 60);
  for (const r of roars) r.stop();
  assert.equal(sound.sounding <= 6, true);
  // Too faint to be heard: never started.
  const n = dev.log.starts.length;
  assert.equal(sound.play("tap", { volume: 0.001 }), false);
  assert.equal(dev.log.starts.length, n);
});

test("sound: a louder sound takes the faintest one's place, a fainter one doesn't", () => {
  const { sound, dev } = player({ voices: 2, sounds: { long: { vol: 0.5, parts: [{ wave: "sine", freq: 200, dur: 5 }] } } });
  assert.ok(sound.play("long", { volume: 0.1 }) && sound.play("long", { volume: 0.4 }));
  assert.equal(sound.play("long", { volume: 0.05 }), false);
  assert.equal(dev.log.stops, 0);
  assert.equal(sound.play("long", { volume: 0.5 }), true);
  assert.deepEqual([dev.log.stops, sound.sounding], [1, 2]);
});

test("sound: a place is loudness, side and dullness, and needs someone to hear it", () => {
  const cols = 60, wall = new Float32Array(60 * 30), hearing = createHearing(60, 30, { x: 10, y: 5 }), { sound, dev } = player({ hearing });
  const kinds = () => { const [last] = dev.log.starts.slice(-1); const list = []; for (let q = last.node; q.to.length; q = q.to[0]) list.push(q); return list; };
  sound.play("tap", { x: 40, y: 5 });
  let way = kinds();
  assert.ok(way.find((q) => q.kind === "pan").pan.value > 0.5);
  assert.equal(way.some((q) => q.kind === "filter"), false, "no filter where nothing is in the way");
  const clear = way.find((q) => q.kind === "gain").gain.value;
  for (let y = 0; y < 30; y++) wall[y * cols + 25] = 1;
  hearing.setWalls(wall); dev.currentTime = 2;
  sound.play("tap", { x: 40, y: 5 });
  way = kinds();
  assert.ok(way.find((q) => q.kind === "filter").frequency.value < 1000);
  assert.ok(way.find((q) => q.kind === "gain").gain.value < clear / 2);
  sound.hearing = null;
  assert.throws(() => sound.play("tap", { x: 1, y: 1 }), /needs someone to hear it/);
});

test("sound: the same sound isn't played twice within its gap, and each is a little different", () => {
  const { sound, dev } = player();
  assert.deepEqual([sound.play("hiss"), sound.play("hiss")], [true, false]);
  dev.currentTime = 0.2;
  assert.equal(sound.play("hiss"), true);
  for (let k = 0; k < 20; k++) { dev.currentTime += 1; sound.play("crackle"); }
  const s = dev.log.starts.slice(-20).map((q) => q.node);
  assert.ok(new Set(s.map((q) => q.playbackRate.value)).size > 15);
  assert.ok(new Set(s.map((q) => q.buffer)).size > 2);
});

// ---- voices that last

const HUM = { freq: 100, parts: { tone: { wave: [1, 0.5] }, own: { wave: (p) => (p < 0.5 ? 1 : 0), ratio: 2, vol: 0.5 }, air: { wave: "noise", filter: "band", cut: 800, vol: 0.5, pulse: { ratio: 4, depth: 0.5 } } } };

test("sound: a voice's parts follow it, and only what changed is sent on", () => {
  const { sound, dev } = player(), v = sound.voice({ ...HUM, drive: 0 });
  assert.equal(v.sounding, false);
  assert.equal(dev.log.starts.length, 0, "nothing is made for a voice nobody hears");
  v.set({ volume: 0.5 });
  const tones = dev.made.filter((q) => q.kind === "tone"), band = dev.made.find((q) => q.type === "bandpass");
  assert.deepEqual(tones.map((q) => q.frequency.value), [100, 200, 400]);
  assert.equal(band.frequency.value, 800);
  assert.ok(Math.abs(tones[1].own.imag[1] - 2 / Math.PI) < 0.01 && Math.abs(tones[1].own.real[1]) < 0.01, "one turn, as drawn");
  assert.equal(dev.made.filter((q) => q.kind === "bend").length, 2, "its drive, and the ceiling over everything");
  const sent = () => dev.made.flatMap((q) => Object.values(q)).reduce((k, p) => k + (p?.turns ?? 0), 0), was = sent();
  v.set({ volume: 0.5, freq: 100 });
  assert.equal(sent(), was);
  v.set({ freq: 150 });
  assert.equal(sent(), was + 3, "three tones, and nothing else");
  v.set({ pitch: 2, parts: { air: { cut: 500, rate: 30 }, own: { ratio: 3 } } });
  assert.deepEqual([...tones.map((q) => q.frequency.value), band.frequency.value], [300, 900, 60, 500]);
  // Down to nothing, its nodes go; up again, they are back.
  const n = dev.log.starts.length;
  v.set({ volume: 0 });
  assert.deepEqual([v.sounding, dev.log.stops], [false, 4]);
  v.set({ volume: 0.2 });
  assert.deepEqual([v.sounding, dev.log.starts.length], [true, n * 2]);
  v.stop(); v.set({ volume: 1 });
  assert.equal(v.sounding, false);
});

test("sound: loops of a game's own samples begin together, keep step, and follow the voice's pitch", () => {
  const { sound, dev } = player(), loop = (freq) => ({ samples: Float32Array.from({ length: 2205 }, (_, i) => 1.5 * Math.sin((i * 2 * Math.PI * freq) / 22050)), rate: 22050, freq });
  const v = sound.voice({ freq: 40, parts: { slow: { wave: loop(40), vol: 1 }, quick: { wave: loop(80), vol: 0 }, rain: { wave: { samples: new Float32Array(500).fill(0.1) }, vol: 0 } }, ready: true }, { volume: 1 });
  const s = dev.log.starts.map((q) => q.node), vol = () => dev.made.filter((q) => q.kind === "gain" && q.to[0]?.kind === "filter").map((q) => q.gain.value);
  assert.ok(dev.log.starts.every((q) => q.at === dev.log.starts[0].at && q.at > 0 && q.at < 0.02));
  assert.deepEqual(s.map((q) => q.playbackRate.value), [1, 0.5, 1]);
  assert.ok(Math.abs(vol()[0] - 1 / 1.5) < 1e-6 && vol()[1] === 0, "never over the top");
  v.set({ freq: 100, parts: { slow: { vol: 0.5 }, quick: { vol: 0.5 } } });
  assert.deepEqual(s.map((q) => q.playbackRate.value), [2.5, 1.25, 1], "the silent one kept step");
  assert.ok(Math.abs(vol()[0] - 0.5 / 1.5) < 1e-6, "the shares count as they are now");
  v.set({ parts: { slow: { vol: 0 }, quick: { vol: 1 } } });
  assert.deepEqual(vol().map((q) => +q.toFixed(3)), [0, 0.667, 0]);
  assert.throws(() => sound.voice({ parts: { a: { wave: { samples: new Float32Array(9), rate: 100 } } } }), /rate of "a" is a number from 8000/);
  assert.throws(() => sound.voice({ parts: { a: { wave: { samples: new Float32Array(0) } } } }), /needs a wave/);
});

test("sound: a loop nobody hears is put away, and comes back in step as if it had never stopped", () => {
  // Six loops with sharp edges, each for a pitch of its own, gone through quickly: out of step by a thousandth of a turn would show.
  const saw = (freq) => { const n = Math.round(22050 / freq) * Math.round(freq); return { samples: Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((Math.PI * 2 * 6 * i * Math.round(freq)) / n) + 0.3 * Math.sin((Math.PI * 2 * i * Math.round(freq)) / n)), rate: 22050, freq: (Math.round(freq) * 22050) / n }; };
  const pitches = [10, 14, 20, 28, 40, 56], waves = pitches.map(saw), long = 3;
  const play = (ready, burst, own = 1) => {
    const dev = offline({ burst }), v = createSound({ context: () => dev, rest: 0 }).wake().voice({ freq: 10, ready, parts: Object.fromEntries(waves.map((wave, k) => ["p" + k, { wave, vol: 0 }])) }), out = new Float32Array(long * 48000);
    let live = 0, turns = 0;
    for (let i = 0, f = 0; i < out.length;) {
      for (; f * 800 <= i; f++) {
        const t = f / 60, freq = t < 1 ? 10 + 42 * t : t < 1.2 ? 52 - 200 * (t - 1) : 12 + 25 * (t - 1.2), k = Math.min(4.999, Math.log(freq / 10) / Math.log(1.4)), a = Math.floor(k), parts = Object.fromEntries(pitches.map((_, j) => ["p" + j, { ...(j === 2 && t > 1.5 ? { ratio: own } : {}), vol: j === a ? Math.cos(((k - a) * Math.PI) / 2) : j === a + 1 ? Math.sin(((k - a) * Math.PI) / 2) : 0 }]));
        v.set({ volume: 0.8, freq, parts });
      }
      const was = dev.log.live; i = dev.render(out, i); live += (dev.log.live - was) / burst; turns++;
    }
    return { out, live: live / turns, calls: dev.log.calls };
  };
  for (const burst of [1, 8]) {
    const all = play(true, burst), few = play(false, burst);
    let off = 0, sum = 0;
    for (let i = 0; i < all.out.length; i++) { off += (all.out[i] - few.out[i]) ** 2; sum += all.out[i] ** 2; }
    assert.ok(sum > 100, "it is heard");
    assert.ok(off / sum < 1e-4, `${10 * Math.log10(off / sum)} dB between them, ${burst} blocks at once`);
    assert.ok(all.live > 5.9 && few.live < 3, `${few.live} running, for ${all.live}`);
    // (And one that goes a way of its own from some moment on.)
    const one = play(true, burst, 1.01), two = play(false, burst, 1.01);
    for (let i = off = sum = 0; i < one.out.length; i++) { off += (one.out[i] - two.out[i]) ** 2; sum += one.out[i] ** 2; }
    assert.ok(off / sum < 1e-4, `${10 * Math.log10(off / sum)} dB between them, one on its own`);
    assert.ok(few.calls < all.calls * 0.7, `${few.calls} calls for ${all.calls}`);
  }
});

test("sound: a shell is heard through or not, without a click, and off it's as if it weren't there", () => {
  const tones = { samples: Float32Array.from({ length: 22050 }, (_, i) => 0.3 * Math.sin((TAU * 100 * i) / 22050) + 0.1 * Math.sin((TAU * 3000 * i) / 22050)), rate: 22050 };
  const shell = { vol: 1.1, filters: [{ filter: "peak", cut: 100, q: 3, gain: 6 }, { filter: "shelf", cut: 700, gain: -18 }] };
  const play = (spec, on) => {
    const dev = offline(), v = createSound({ context: () => dev, rest: 0 }).wake().voice({ freq: 1, parts: { a: { wave: tones } }, ...spec }), out = new Float32Array(3 * 48000);
    for (let i = 0, f = 0; i < out.length; i = dev.render(out, i)) for (; f * 800 <= i; f++) v.set({ volume: 0.7, ...(on ? { shell: on(f / 60) } : {}) });
    return out;
  };
  const strength = (a, hz, from, to) => { let c = 0, s = 0; for (let i = from; i < to; i++) { c += a[i] * Math.cos((TAU * hz * i) / 48000); s += a[i] * Math.sin((TAU * hz * i) / 48000); } return (2 * Math.hypot(c, s)) / (to - from); };
  const none = play({}), off = play({ shell }, () => 0), flip = play({ shell }, (t) => (t >= 1 && t < 2 ? 1 : 0));
  assert.deepEqual(off, none);
  const low = strength(flip, 100, 72000, 96000) / strength(flip, 100, 24000, 48000), high = strength(flip, 3000, 72000, 96000) / strength(flip, 3000, 24000, 48000);
  assert.ok(low > 1.9 && low < 2.3 && high < 0.2 && high > 0.1, `${low} and ${high}`);
  // (A click is a step no wave here would make.)
  let edge = 0, own = 0;
  for (let i = 24000; i < flip.length; i++) { edge = Math.max(edge, Math.abs(flip[i] - 2 * flip[i - 1] + flip[i - 2])); own = Math.max(own, Math.abs(none[i] - 2 * none[i - 1] + none[i - 2])); }
  assert.ok(edge < own * 1.1, `${edge} for ${own}`);
  for (let i = 120000; i < flip.length; i++) assert.ok(Math.abs(flip[i] - none[i]) < 1e-5, "off again, it is as it was");
  assert.throws(() => player().sound.voice({ parts: { a: { wave: "sine" } }, shell: { filters: [{ filter: "peek", cut: 100 }] } }), /a shell's filter is low, high, band, peak, shelf/);
});

test("sound: a loop of several turns hops between them, in step, and doesn't come round again as it was", () => {
  // Eleven turns of one tone at one pitch, each with a hum of its own over it that says which turn it is.
  const size = 22000, turnsIn = 11, any = Array.from({ length: turnsIn }, (_, k) => ((k * 7) % turnsIn) / turnsIn), samples = Float32Array.from({ length: size }, (_, i) => 0.3 * Math.sin((TAU * turnsIn * i) / size) + 0.1 * any[Math.floor((i / size) * turnsIn)] * Math.sin((TAU * turnsIn * 40 * i) / size));
  const play = (turns) => {
    const dev = offline(), v = createSound({ context: () => dev, rest: 0 }).wake().voice({ freq: 11, parts: { a: { wave: { samples, rate: 22000, freq: 11, turns } } } }), out = new Float32Array(9 * 48000);
    for (let i = 0, f = 0; i < out.length; i = dev.render(out, i)) for (; f * 800 <= i; f++) v.set({ volume: 1 });
    return { out, live: (dev.log.live * 128) / out.length, starts: dev.log.starts };
  };
  const once = play(1), hops = play(turnsIn), same = (a, hz) => { const w = 48000 / 11, list = []; for (let k = 5; k < 95; k++) { let c = 0, s = 0; for (let i = Math.round(k * w); i < (k + 1) * w; i++) { c += a[i] * Math.cos((TAU * hz * i) / 48000); s += a[i] * Math.sin((TAU * hz * i) / 48000); } list.push(Math.hypot(c, s) / w * 2); } return list; };
  const apart = (l, far) => l.slice(far).reduce((sum, v, i) => sum + Math.abs(v - l[i]), 0) / (l.length - far);
  assert.equal(once.starts, 1); assert.ok(hops.starts > 8 && hops.starts < 28, `${hops.starts} starts in nine seconds`); assert.ok(hops.live < 1.35, `${hops.live} running`);
  assert.ok(apart(same(once.out, 440), 11) < 1e-3, "one that doesn't hop is back after a second"); assert.ok(apart(same(hops.out, 440), 11) > 0.01, `${apart(same(hops.out, 440), 11)}`);
  const low = same(hops.out, 11), was = same(once.out, 11); low.forEach((v, k) => assert.ok(Math.abs(v / was[k] - 1) < 0.03, `turn ${k}: ${v} for ${was[k]}: the tone goes on through it`));
  assert.throws(() => player().sound.voice({ parts: { a: { wave: { samples, turns: 0 } } } }), /turns of "a"/);
});

test("sound: a part that waits is heard at a hit, through all the voice goes through, as loud as it says", () => {
  const bang = { samples: Float32Array.from({ length: 2205 }, (_, i) => 0.8 * Math.sin((TAU * 300 * i) / 22050) * (1 - i / 2205)), rate: 22050 }, dev = offline(), sound = createSound({ context: () => dev, rest: 0 }).wake();
  const v = sound.voice({ freq: 10, parts: { hush: { wave: { samples: new Float32Array(2205), rate: 22050, freq: 10 } }, bang: { once: true, wave: bang, vol: 0.5 } } }), out = new Float32Array(48000);
  assert.equal(v.hit("bang"), false, "nobody hears the voice yet");
  v.set({ volume: 1 }); let i = 0; const to = (t) => { while (i < t * 48000) i = dev.render(out, i); }, most = (a, b) => out.subarray(a * 48000, b * 48000).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  to(0.2); assert.equal(most(0, 0.2), 0, "it waits"); assert.equal(v.hit("bang", { vol: 0.5 }), true); to(0.5); v.hit("bang", { vol: 1, pitch: 2, wait: 0.1 }); to(1);
  assert.ok(most(0.2, 0.35) > 0.1 && most(0.2, 0.35) < 0.25); assert.equal(most(0.35, 0.59), 0); assert.ok(Math.abs(most(0.6, 0.7) / most(0.2, 0.35) - 2) < 0.2 && most(0.68, 1) === 0, "twice as loud, twice as short");
  assert.throws(() => v.hit("hush"), /no part "hush" that is heard once: bang/); assert.throws(() => sound.voice({ parts: { a: { once: true, wave: "sine" } } }), /needs \{ samples \}/);
});

test("sound: noise nobody hears isn't started, a tone is, to keep its beat", () => {
  const { sound, dev } = player(), v = sound.voice({ freq: 90, parts: { tone: { wave: "saw" }, high: { wave: "sine", ratio: 2, vol: 0 }, air: { wave: "noise", cut: 800, vol: 0 } } }, { volume: 1 });
  assert.deepEqual(dev.log.starts.map((q) => q.kind), ["tone", "tone"]);
  v.set({ parts: { air: { vol: 0.5 } } });
  assert.deepEqual(dev.log.starts.map((q) => q.kind), ["tone", "tone", "samples"]);
  v.set({ parts: { air: { vol: 0 } } });
  assert.equal(dev.log.stops, 0, "it fades first");
  dev.currentTime = 1; v.set({ freq: 91 });
  assert.deepEqual([dev.log.stops, v.sounding], [1, true]);
  v.stop();
  assert.equal(dev.log.stops, 3);
});

test("sound: how much the device keeps in reserve is passed on, and it's told that much ahead", () => {
  const asked = [], was = globalThis.AudioContext, dev = Object.assign(device(), { baseLatency: 0.04 });
  globalThis.AudioContext = /** @type {any} */ (function (o) { asked.push(o); return dev; });
  try { createSound({ rest: 0 }).wake(); createSound({ latency: 0.04, rest: 0 }).wake(); createSound({ latency: "balanced", rest: 0 }).wake(); } finally { globalThis.AudioContext = was; }
  assert.deepEqual(asked, [{ latencyHint: "interactive" }, { latencyHint: 0.04 }, { latencyHint: "balanced" }]);
  assert.throws(() => createSound({ latency: "low" }), /interactive, balanced, playback or seconds/);
  const { sound } = player({}, dev);
  sound.voice({ parts: { a: { wave: { samples: new Float32Array(900).fill(0.2) } } } }, { volume: 1 });
  assert.ok(dev.log.starts[0].at >= 0.043, `${dev.log.starts[0].at}`);
});

test("sound: going over from one loop to the next at equal power, a voice stays as loud as it was", () => {
  const { sound, dev } = player(), wave = () => ({ samples: new Float32Array(400).fill(0.5), rate: 22050, freq: 50 });
  const v = sound.voice({ freq: 50, parts: { a: { wave: wave(), vol: 1 }, b: { wave: wave(), vol: 0 } }, ready: true }, { volume: 1 });
  const vols = () => dev.made.filter((q) => q.kind === "gain" && q.to[0]?.kind === "filter").map((q) => q.gain.value);
  for (let k = 0; k <= 20; k++) {
    const turn = (k / 20) * (Math.PI / 2);
    v.set({ parts: { a: { vol: Math.cos(turn) }, b: { vol: Math.sin(turn) } } });
    const [a, b] = vols();
    assert.ok(Math.abs(Math.hypot(a, b) - 1) < 1e-3, `${a} and ${b}`);
  }
  // Only what is more than the whole is turned down.
  v.set({ parts: { a: { vol: 1 }, b: { vol: 1 } } });
  assert.ok(vols().every((q) => Math.abs(q - Math.SQRT1_2) < 1e-6));
});

test("sound: a voice is as loud as it's told, and another one beside it hardly turns it down", () => {
  const { sound, dev } = player({ volume: 1 }), room = () => dev.made.find((q) => q.kind === "gain" && q.to[0] === dev.made.find((m) => m.kind === "gain")).gain;
  const low = sound.voice(HUM, { volume: 1 }), high = sound.voice(HUM);
  assert.equal(room().value, 1, "the whole of it");
  assert.equal(dev.made.some((q) => q.kind === "pan"), false, "and nothing lost to a panner it doesn't need");
  high.set({ volume: 0.4 });
  assert.ok(room().value > 0.92, `${room().value}`);
  // Given a side later, it goes there.
  low.set({ pan: -0.5 });
  assert.equal(dev.made.find((q) => q.kind === "pan").pan.value, -0.5);
  assert.equal(low.sounding, true);
  low.stop(); high.stop();
  assert.equal(room().value, 1);
});

test("sound: the ceiling leaves what is under three quarters alone, and nothing gets past 1", () => {
  const { sound, dev } = player(), { curve } = dev.made.find((q) => q.kind === "bend"), half = dev.made.find((q) => q.to[0]?.kind === "bend").gain.value;
  sound.play("tap");
  const out = (v) => { const x = ((Math.max(-1, Math.min(1, v * half)) + 1) / 2) * (curve.length - 1), i = Math.min(curve.length - 2, Math.floor(x)); return curve[i] + (curve[i + 1] - curve[i]) * (x - i); };
  for (let v = -0.75; v <= 0.75; v += 0.013) assert.ok(Math.abs(out(v) - v) < 1e-6, `${v} became ${out(v)}`);
  for (let v = 0.76, was = out(0.75); v < 6; v += 0.05) { assert.ok(out(v) >= was && out(v) <= 1); assert.ok(Math.abs(out(-v) + out(v)) < 1e-6); was = out(v); }
});

test("sound: mistakes in a voice say what is wrong", () => {
  const { sound } = player(), v = sound.voice(HUM);
  assert.throws(() => sound.voice("tap"), /played once/);
  assert.throws(() => sound.voice({ parts: {} }), /at least one/);
  assert.throws(() => sound.voice({ parts: { a: { wave: "sinus" } } }), /part "a" needs a wave/);
  assert.throws(() => sound.voice({ parts: { a: { wave: "sine", filter: "lowpass", cut: 1 } } }), /low, high, band/);
  assert.throws(() => v.set({ freq: NaN }), /freq is a number/);
  assert.throws(() => v.set({ parts: { ton: { vol: 1 } } }), /no part "ton": tone, own, air/);
});

test("sound: many voices that last share one place, turned down alike", () => {
  const { sound } = player(), all = Array.from({ length: 40 }, () => sound.voice(HUM, { volume: 1 }));
  assert.ok(sound.level <= 0.6 + 1e-9, "and leave room for the rest");
  assert.equal(sound.play("crackle"), true);
  for (const v of all) v.stop();
  assert.ok(sound.level < 0.5);
});

// ---- fire and water

/** A ground with a trail of `n` burning characters round (x, y), and a player that hears it. */
function hearth({ x = 40, y = 15, ear = [36, 13], n = 8, rules = {} } = {}) {
  const world = createElements(80, 30, { seed: 2, burn: 30 }), hearing = createHearing(80, 30, { x: ear[0], y: ear[1], far: 30 }), { sound, dev } = player({ hearing });
  const played = {}, play = sound.play;
  sound.play = (name, o) => { const ok = play(name, o); if (ok) played[name] = (played[name] ?? 0) + 1; return ok; };
  world.paint("fuel", x - n, y, x + n, y, { radius: 1 }); world.ignite(x, y, n);
  const it = soundElements(sound, world, rules), run = (s) => { for (let k = 0; k < s * 10; k++) { world.step(); it.update(); dev.currentTime += 0.1; } };
  return { world, sound, dev, hearing, it, run, played };
}

test("elements heard: a fire roars and crackles, more of both the nearer it is", () => {
  const near = hearth(), far = hearth({ ear: [4, 2] });
  near.run(10); far.run(10);
  assert.ok(near.played.crackle > 40 && near.played.crackle < 160, `${near.played.crackle}`);
  assert.ok(far.played.crackle < near.played.crackle * 0.75, `${far.played.crackle}`);
  assert.ok(near.sound.level > far.sound.level);
  assert.ok(near.played.pop > 0 && near.played.pop < near.played.crackle);
  assert.equal(near.played.hiss, undefined);
});

test("elements heard: water on fire hisses, and then it's quiet", () => {
  const h = hearth();
  h.run(1);
  for (let k = 0; k < 6; k++) { h.world.pour(24, 15, 56, 15, { dt: 0.1, radius: 3 }); h.run(0.1); }
  h.run(3);
  assert.equal(h.world.burning, 0);
  assert.ok(h.played.hiss >= 1 && h.played.hiss <= 9, `${h.played.hiss}`);
  assert.equal(h.sound.sounding, 0);
  assert.equal(h.sound.level, 0);
});

test("elements heard: a floor that burns all over is no more sounds than a hearth", () => {
  const h = hearth();
  h.world.fuel.fill(1); h.world.burn.fill(1);
  let most = 0;
  for (let k = 0; k < 60; k++) { h.run(0.1); most = Math.max(most, h.sound.sounding); assert.ok(h.sound.level <= 1); }
  assert.ok(h.world.burning > 1500 && most <= 8, `${most}`);
  assert.ok(h.played.crackle + h.played.pop < 140);
});

test("elements heard: wicks catch and go out, a silent candle is silent, and a ground of another size is said", () => {
  const h = hearth({ n: 0, rules: { wick: 0 } });
  h.world.clear();
  const id = h.world.addWick({ x: 38, y: 14 });
  h.run(3);
  assert.deepEqual([h.played.crackle, h.sound.sounding], [undefined, 0].map((v, k) => (k ? v : h.played.crackle)));
  const before = h.played.crackle ?? 0;
  h.it.set({ wick: 3 }); h.run(5);
  assert.ok((h.played.crackle ?? 0) > before, "a torch isn't");
  h.world.wet.fill(1); h.run(0.2);
  assert.equal(h.world.wicks.find((w) => w.id === id).lit, false);
  assert.equal(h.played.snuff, 1);
  h.sound.hearing = createHearing(10, 10);
  assert.throws(() => h.it.update(), /hearing is 10 x 10 and the ground 80 x 30/);
  assert.throws(() => h.it.set({ roar: "loud" }), /roar is a number/);
  assert.ok(Object.keys(ELEMENT_SOUNDS).every((k) => k in h.it.rules));
});

test("elements heard: turned off, or not tapped yet, the ground goes on as it did", () => {
  const run = (heard) => {
    const w = createElements(60, 30, { seed: 3 }), sound = createSound(), it = heard && soundElements(sound, w);
    w.paint("fuel", 4, 20, 50, 20, { radius: 1 }); w.ignite(5, 20);
    for (let k = 0; k < 50; k++) { w.step(); it && it.update(); }
    return [w.burn, w.fuel, w.wet];
  };
  assert.deepEqual(run(true), run(false));
});

// ---- the page

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360]]) test(`elements page at ${w} x ${h}: it is heard, and the sound button turns it off and on`, async () => {
  const canvas = { style: {}, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {} };
  const pen = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  canvas.getContext = () => pen;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: parseFloat(canvas.style.width), height: parseFloat(canvas.style.height) });
  const dev = device();
  let size = { w, h, dpr: 1 }, ms = 0;
  const app = createApp({ canvas, size: () => size, loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: () => ({ width: 0, height: 0, getContext: () => pen }) }, soundOptions: { context: () => dev, rest: 0 } });
  const run = (s) => { for (let i = 0; i < s * 20; i++) { app.loop.tick((ms += 50)); dev.currentTime += 0.05; } };
  const press = () => { const p = findText(app.grid, "sound"); assert.ok(p, gridText(app.grid)); app.gui.tap(p.x + 2, p.y); app.loop.tick((ms += 50)); app.loop.tick((ms += 100)); };
  run(2);
  assert.equal(dev.log.starts.length, 0, "silent until it's tapped");
  app.sound.wake(); run(4);
  assert.ok(dev.log.starts.length > 3);
  assert.deepEqual([app.sound.hearing.x, app.sound.hearing.y], [app.scene.candle.x, app.scene.candle.y], "heard from the candle");
  assert.ok(findText(app.grid, "=on=="));
  press(); run(0.2);
  const n = dev.log.starts.length;
  assert.ok(app.sound.on === false && findText(app.grid, "-off-") && !findText(app.grid, "=on=="), gridText(app.grid));
  run(2);
  assert.equal(dev.log.starts.length, n);
  press(); await after(0); run(2);
  assert.ok(app.sound.on && dev.log.starts.length > n);
  assert.ok(findText(app.grid, "again"));
  // The words beside it, whole: every one of them fits in the three rows there are.
  size = { w: h, h: w, dpr: 1 }; app.fit(); run(1);
  assert.equal(app.sound.hearing.cols, app.grid.cols, "turned round, it is heard still");
  assert.equal([...gridText(app.grid)].every((c) => c === "\n" || (c >= " " && c < "\x7f")), true, "ASCII alone");
});

test("sound: made ready, a sound isn't worked out when it's played, and it's the same sound", async (t) => {
  const sounds = { thump: { takes: 3, parts: [{ wave: "noise", freq: 900, to: 90, dur: 0.3 }] }, ping: { parts: [{ wave: "sine", freq: 900, dur: 0.1 }] } }, turns = [], was = globalThis.requestIdleCallback;
  t.after(() => { globalThis.requestIdleCallback = was; });
  globalThis.requestIdleCallback = (fn) => { turns.push(fn); return 1; };
  const dev = device(), fill = Float32Array.prototype.fill; let worked = 0;        // (a sound that is worked out fills its samples in, piece by piece)
  Float32Array.prototype.fill = function (...a) { worked++; return fill.apply(this, a); }; t.after(() => { Float32Array.prototype.fill = fill; });
  const sound = createSound({ context: () => dev, rest: 0, sounds }), turn = async () => { turns.shift()?.({ timeRemaining: () => 10 }); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
  let kept = false; const all = sound.ready(["thump", "ping"]).then(() => { kept = true; });
  assert.equal(worked, 0, "nothing at once"); await turn(); assert.ok(worked > 0, "before any tap, with no device"); assert.equal(kept, false);
  for (let k = 0; k < 3; k++) { const n = worked; await turn(); assert.ok(worked > n, "a take a turn"); } await all; assert.equal(turns.length, 0, "four takes, four turns");
  sound.wake(); worked = 0;
  for (let k = 0; k < 12; k++) { dev.currentTime += 1; assert.equal(sound.play("thump"), true); } sound.play("ping"); assert.equal(worked, 0, "nothing is worked out when they're played");
  sound.play("tap"); assert.ok(worked > 0, "what wasn't asked for is, as ever");
  await sound.ready("thump"); assert.equal(turns.length, 0, "asked again, there's nothing left to do");
  // The same samples as without it, and the same takes in the same order.
  const other = device(), plain = createSound({ context: () => other, rest: 0, sounds }).wake(), of = (d) => d.log.starts.slice(0, 12).map((s) => [...s.node.buffer.getChannelData(0)]);
  for (let k = 0; k < 12; k++) { other.currentTime += 1; plain.play("thump"); } assert.deepEqual(of(dev), of(other));
  assert.throws(() => sound.ready("thud"), /no sound "thud"/);
  const shut = createSound({ context: () => device(), rest: 0 }), rest = shut.ready(); shut.close(); worked = 0; turns.shift()({}); await rest; assert.equal(worked, 0, "closed: it stops");
});

test("sound: ready goes on where the browser tells of no idle moments", async () => {
  const sound = createSound({ rest: 0, sounds: { ping: { parts: [{ wave: "sine", freq: 900, dur: 0.05 }] } } }); await sound.ready("ping"); assert.equal(sound.play("ping"), false, "and with no sound device at all");
});

test("sound: latency is asked of the device, and what changes begins that much later; not asked for, nothing does", () => {
  const asked = [], was = globalThis.AudioContext, at = [], dev = () => { const d = Object.assign(device(), { baseLatency: 0.04 }), gain = d.createGain; d.createGain = () => { const g = gain(), set = g.gain.setTargetAtTime; g.gain.setTargetAtTime = function (v, when, ...o) { at.push(when); return set.call(this, v, when, ...o); }; return g; }; return d; };
  globalThis.AudioContext = /** @type {any} */ (function (o) { asked.push(o); return dev(); });
  try {
    for (const o of [{}, { latency: 0.04 }, { latency: "balanced" }]) { at.length = 0; createSound({ rest: 0, ...o }).wake().set({ volume: 0.5 }); assert.ok(Math.abs(at[0] - (o.latency ? 0.043 : 0.01)) < 1e-9, `${at[0]}`); }
  } finally { globalThis.AudioContext = was; }
  assert.deepEqual(asked, [{ latencyHint: "interactive" }, { latencyHint: 0.04 }, { latencyHint: "balanced" }]);
  assert.throws(() => createSound({ latency: "low" }), /interactive, balanced, playback or seconds/); assert.throws(() => createSound({ latency: 2 }), /latency is a number/);
});

// ---- the wind, rendered: how loud it is, and where in the pitches it lies

const loudOf = (a, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i] ** 2; return 10 * Math.log10(s / (to - from) + 1e-12); };
/** `sec` seconds of a wind at `speed(t)`, at 24,000 samples; `old` for one whose pitch climbs. */
async function blown(sec, speed, { old = false, rules = {}, dt = 1 / 60 } = {}) {
  const rate = 24000, ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds: LOOPS }).wake(), wind = old ? sound.voice("oldWind") : soundWind(sound, rules), out = new Float32Array(sec * rate);
  for (let i = 0, f = 0; i < out.length; i = ctx.render(out, i)) for (; f * dt * rate <= i; f++) { const v = speed(f * dt); if (old) wind.set({ volume: v, pitch: 0.7 + 1.5 * v }); else wind.update({ speed: v }, dt); }
  return { out, wind, ctx, rate };
}
/** The pitch half of it lies under, by splitting it lower and lower. */
function middle(a, rate) {
  const under = (hz) => { const k = 1 - Math.exp((-2 * Math.PI * hz) / rate); let x = 0, y = 0, s = 0, all = 0; for (const v of a) { x += k * (v - x); y += k * (x - y); s += y * y; all += v * v; } return s / all; };
  let lo = 40, hi = 11000; for (let i = 0; i < 16; i++) { const m = Math.sqrt(lo * hi); if (under(m) < 0.5) lo = m; else hi = m; } return lo;
}

test("wind: faster is louder and fuller, and hardly higher, where a pitch that climbs goes up threefold", async () => {
  const at = async (v, more) => { const { out, rate } = await blown(5, () => v, more), a = out.subarray(rate); return { loud: loudOf(a), mid: middle(a, rate) }; };
  const slow = await at(0.25), half = await at(0.5), full = await at(1);
  assert.ok(half.loud - slow.loud > 5 && full.loud - half.loud > 6 && full.loud - half.loud < 12, `${slow.loud} ${half.loud} ${full.loud}`);
  assert.ok(full.mid > slow.mid && full.mid < 1.6 * slow.mid, `${slow.mid} to ${full.mid} Hz`); assert.ok(full.mid < 900, "it's low");
  const oldSlow = await at(0.25, { old: true }), oldFull = await at(1, { old: true });
  assert.ok(oldFull.mid > 1.6 * oldSlow.mid && oldFull.mid > 2.5 * full.mid, `the other kind: ${oldSlow.mid} to ${oldFull.mid} Hz`);
  const deep = await at(1, { rules: { tone: 0.5 } }), light = await at(1, { rules: { tone: 1 } }); assert.ok(deep.mid < 0.75 * full.mid && light.mid > 1.12 * full.mid, "it starts deep, " + `${deep.mid} ${full.mid} ${light.mid}`);
});

test("wind: nothing in it whistles: no pitch stands out over its neighbours", async () => {
  const { out, rate } = await blown(9, () => 1, { rules: { gusts: 0, flutter: 0 } }), a = out.subarray(rate), n = 480;
  // How strong each 50 Hz is, over many short pieces: noise with no tone goes smoothly from one to the next.
  const p = Array.from({ length: 30 }, (_, k) => { const w = (2 * Math.PI * (k + 2) * 50) / rate; let sum = 0; for (let s = 0; s + n <= a.length; s += n) { let c = 0, d = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); c += h * a[s + i] * Math.cos(w * i); d += h * a[s + i] * Math.sin(w * i); } sum += c * c + d * d; } return 10 * Math.log10(sum); });
  for (let k = 1; k < p.length - 1; k++) assert.ok(p[k] - (p[k - 1] + p[k + 1]) / 2 < 2, `${(k + 2) * 50} Hz stands ${(p[k] - (p[k - 1] + p[k + 1]) / 2).toFixed(1)} dB out`);
});

test("wind: a whole flight starts and ends softly, without a click, at any frame rate, and is put away after", async () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
    const { out, wind, rate } = await blown(3, (t) => (t < 0.5 || t > 2 ? 0 : 1 - 0.4 * (t - 0.5)), { dt }), piece = (t, long = 0.05) => loudOf(out, Math.round(t * rate), Math.round((t + long) * rate));
    assert.ok(piece(0.4) < -100 && piece(0.5, 0.015) < piece(0.8, 0.7) - 10, `${piece(0.5, 0.015)} then ${piece(0.8, 0.7)}`);
    assert.ok(piece(2.06) > -60 && piece(2.06) < piece(1.9) + 3 && piece(2.7) < -90, `${piece(1.9)} ${piece(2.06)} ${piece(2.7)}`); assert.equal(wind.sounding, false); assert.equal(wind.speed, 0);
    let step = 0; for (let i = 1; i < out.length; i++) step = Math.max(step, Math.abs(out[i] - out[i - 1])); assert.ok(step < 0.12, `${step} from one sample to the next at ${dt}`);
    assert.ok(peak(out) < 0.9);
  }
});

test("wind: it doesn't come round again: no second is like one some seconds on", async () => {
  const { out, rate } = await blown(24, () => 1, { rules: { gusts: 0, flutter: 0 } }), a = out.subarray(rate), n = rate;
  // (Each of its three noises does, after 5, 6 and 7 seconds; there the others are elsewhere.)
  for (const lag of [39989, 47981, 55987, 39989 * 2, 47981 * 2]) { const d = (lag / 8000) * rate; let best = 0; for (let j = Math.round(d) - 2; j <= d + 2; j++) { let xy = 0, x = 0, y = 0; for (let i = 0; i < n * 8; i++) { xy += a[i] * a[i + j]; x += a[i] ** 2; y += a[i + j] ** 2; } best = Math.max(best, xy / Math.sqrt(x * y)); } assert.ok(best < 0.7, `${(lag / 8000).toFixed(1)} s on: ${best}`); }
});

test("sound: a loop's flutter goes in steps, or with drift from one level to the next, slowly and without an end", () => {
  const made = (more) => renderSound({ loop: true, parts: [{ wave: "square", freq: 2000, dur: 6, flutter: 0.6, ...more }] }, { hold: 1, bits: 16 }), level = (a) => Array.from({ length: Math.floor(a.length / 44) }, (_, i) => peak(a.subarray(i * 44, i * 44 + 44)));
  const jump = (l) => l.slice(1).reduce((m, v, i) => Math.max(m, Math.abs(v - l[i])), 0), hard = level(made({})), soft = level(made({ drift: 0.7 }));
  assert.ok(jump(hard) > 0.3, `${jump(hard)}`); assert.ok(jump(soft) < 0.05, `${jump(soft)}`); assert.ok(Math.max(...soft) - Math.min(...soft) > 0.2, "and it does swell");
  assert.ok(Math.abs(soft[0] - soft.at(-1)) < 0.05, "its end goes on into its start"); assert.throws(() => made({ drift: -1 }), /drift is a number/);
});

test("sound: a hush takes all but what is over it, gives it back, and leaves that its room", async () => {
  const rate = 24000, run = async (hushed) => { const ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, seed: 3, sounds: { low: { vol: 1, parts: [{ wave: "sine", freq: 300, dur: 0.4 }] } } }).wake(), hum = sound.voice({ freq: 1000, parts: { a: { wave: "sine" } } }, { volume: 0.6 }), out = new Float32Array(1.6 * rate); let i = 0;
    while (i < 0.5 * rate) i = ctx.render(out, i);
    if (hushed) sound.hush({ wait: 0.1, long: 0.1, deep: 0.9, back: 0.2 }); hum.set({ volume: 0.6 });
    while (i < 0.7 * rate) i = ctx.render(out, i);
    if (hushed !== null) sound.play("low", { over: true }); while (i < out.length) i = ctx.render(out, i); return out; };
  const with_ = await run(true), without = await run(false), hum = await run(null), piece = (a, t, long = 0.03) => loudOf(a, Math.round(t * rate), Math.round((t + long) * rate));
  assert.ok(Math.abs(piece(with_, 0.55) - piece(hum, 0.55)) < 0.1, "nothing before its time"); assert.ok(piece(with_, 0.65) < piece(hum, 0.65) - 15, `${piece(with_, 0.65)} ${piece(hum, 0.65)}`); assert.ok(Math.abs(piece(with_, 1.5) - piece(hum, 1.5)) < 0.3, "and back");
  const low = (a) => { let c = 0, d = 0; for (let i = 0; i < 0.02 * rate; i++) { const v = a[Math.round(0.715 * rate) + i], w = (TAU * 300 * i) / rate; c += v * Math.cos(w); d += v * Math.sin(w); } return Math.hypot(c, d); };
  assert.ok(low(with_) > 1.5 * low(without), `what is over it gets the room: ${low(with_)}, ${low(without)}`); assert.ok(peak(with_) < 1);
  const bare = createSound(); assert.equal(bare.hush(), bare); assert.throws(() => bare.hush({ deep: 2 }), /deep is a number from 0 to 1/);
});

test("sound: `from` leaves the beginning out softly, and a hush takes only the rest of what is partly `over`", async () => {
  const rate = 24000, sounds = { up: { vol: 1, parts: [{ wave: "sine", freq: 300, dur: 0.3, attack: 0.2 }] }, low: { vol: 1, parts: [{ wave: "sine", freq: 300, dur: 0.6 }] } };
  const run = async (does) => { const ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds }).wake(), out = new Float32Array(0.8 * rate); let i = 0; while (i < 0.1 * rate) i = ctx.render(out, i); const t = i / rate; does(sound); while (i < out.length) i = ctx.render(out, i); return { out, t, at: (s, long = 0.01) => loudOf(out, Math.round((t + s) * rate), Math.round((t + s + long) * rate)) }; };
  const all = await run((s) => s.play("up")), late = await run((s) => s.play("up", { from: 0.12 })), fast = await run((s) => s.play("up", { from: 0.06, pitch: 2 }));
  assert.ok(late.at(0, 0.008) < -80, "nothing before the device is ready for it"); for (const [a, b] of [[0.04, 0.16], [0.07, 0.19]]) assert.ok(Math.abs(late.at(a) - all.at(b)) < 1, `${a}: ${late.at(a)} ${all.at(b)}`); assert.ok(Math.abs(fast.at(0.03) - all.at(0.18)) < 1.2, `seconds as they are heard, at any pitch: ${fast.at(0.03)} ${all.at(0.18)}`);
  let jump = 0, was = 0; for (let i = 1; i < all.out.length; i++) { jump = Math.max(jump, Math.abs(late.out[i] - late.out[i - 1])); was = Math.max(was, Math.abs(all.out[i] - all.out[i - 1])); } assert.ok(jump < 1.05 * was, "no click");
  const hushed = async (over) => (await run((s) => { s.hush({ long: 0.3, deep: 1 }); s.play("low", { over }); })).at(0.15, 0.05), full = await hushed(true), half = await hushed(0.5), none = await hushed(false); assert.ok(Math.abs(full - half - 6) < 0.5 && none < -80, `${full} ${half} ${none}`);
  const bare = createSound({ context: () => offline() }).wake(); assert.throws(() => bare.play("pop", { from: -1 }), /from is a number from 0 up/);
});

/** A player with a click, and what it renders: `does` is a list of `[second, (sound) => ...]`. */
async function clicked(sec, does, { sounds = {}, ...more } = {}) {
  const rate = 24000, ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, ...more, sounds: { click: { samples: Float32Array.from({ length: 24 }, (_, i) => 1 - i / 24), rate }, hum: { parts: [{ wave: "sine", freq: 300, dur: 2, attack: 1.9 }] }, ...sounds } }).wake(), out = new Float32Array(sec * rate), left = [...does]; await 0; await 0;
  for (let i = 0; i < out.length; i = ctx.render(out, i)) while (left.length && left[0][0] <= i / rate) left.shift()[1](sound);
  const on = []; for (let j = 1; j < out.length; j++) if (Math.abs(out[j]) > 0.01 && Math.abs(out[j]) - Math.abs(out[j - 1]) > 0.008) on.push(j); return { out, on, sound, ctx, rate };
}

test("sound: a clock, and what is played `at` a moment begins on that very sample", async () => {
  const times = [0.25, 0.3337, 0.5], { on, sound, ctx } = await clicked(0.8, [[0, (s) => { for (const at of times) assert.equal(s.play("click", { at, volume: 0.2 }), true); }]]);
  assert.deepEqual(on, times.map((t) => Math.ceil(t * 24000 - 1e-6))); assert.equal(sound.time, ctx.currentTime);
  assert.throws(() => sound.play("click", { at: 2, wait: 1 }), /`wait` or `at`, not both/); assert.throws(() => sound.hush({ at: 2, wait: 1 }), /not both/); assert.throws(() => sound.play("click", { at: NaN }), /at is a number/); assert.equal(sound.play("click", { at: 0.1 }), false, "what is past isn't played");
  const bare = createSound(); assert.equal(bare.time, 0); assert.equal(bare.out, null); assert.equal(bare.cut(), bare); bare.keep()();
  const drip = createSound({ context: () => ctx, rest: 0 }).wake(); await 0; await 0; const t = drip.time; assert.ok(drip.play("drip", { at: t + 1 })); assert.equal(drip.play("drip", { at: t + 0.95 }), false, "its gap holds both ways"); assert.ok(drip.play("drip", { at: t + 0.5 }));
});

test("sound: what is planned takes room only while it sounds, and keeps the room it was given", async () => {
  // (Sixteen taps a tenth of a second from each other: with `wait` the first four took it all.)
  const got = []; await clicked(0.1, [[0, (s) => { for (let i = 0; i < 16; i++) got.push(s.play("tap", { at: 0.5 + i * 0.1 }), s.sounding); }]]); assert.ok(got.every((v, i) => (i % 2 ? v === 0 : v === true)), `${got}`);
  const sounds = { full: { samples: new Float32Array(4800).fill(1), rate: 24000 } }, both = async (first, then) => (await clicked(0.6, [[0, (s) => { s.play("full", first); s.play("full", then); }]], { sounds })).out;
  for (const [a, b] of [[{ at: 0.1 }, { at: 0.2 }], [{ at: 0.2 }, { at: 0.1 }], [{ at: 0.2 }, {}], [{}, { at: 0.1 }]]) { const out = await both(a, b); assert.ok(peak(out) < 0.95, `${JSON.stringify([a, b])}: ${peak(out)}`); }
  const ends = await both({ at: 0.1 }, { at: 0.31 }); assert.ok(Math.abs(ends[Math.round(0.15 * 24000)] - ends[Math.round(0.4 * 24000)]) < 0.01, "one after the other, as loud as each other");
  let n = 0; await clicked(0.1, [[0, (s) => { for (let i = 0; i < 6; i++) n += s.play("hum", { at: 0.5, volume: 0.05 }); assert.ok(s.play("click", { at: 3 })); assert.ok(s.play("pop")); }]], { voices: 4 }); assert.equal(n, 4, "no more together than there are voices");
});

test("sound: `long` lets go, and `cut` takes back what a group has planned", async () => {
  const flat = { flat: { samples: Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 12)), rate: 24000 } }, at = (o, a, b) => loudOf(o, a * 24000, b * 24000);
  const { out, on } = await clicked(1.2, [[0, (s) => { s.play("flat", { at: 0.1, long: 0.3, volume: 0.5 }); }]], { sounds: flat }); assert.ok(at(out, 0.2, 0.4) > -15 && at(out, 0.46, 0.6) < -80); let jump = 0; for (let i = 0.35 * 24000; i < 0.5 * 24000; i++) jump = Math.max(jump, Math.abs(out[i + 1] - out[i])); assert.ok(jump < 0.045, `without a click: ${jump}`);
  const plan = (s) => { for (const t of [0.3, 0.5, 0.7]) { s.play("click", { at: t, volume: 0.2, group: "a" }); s.play("click", { at: t + 0.1, volume: 0.2, group: "b" }); } }, when = (r) => r.on.map((j) => Math.round((j / 24000) * 100) / 100);
  assert.deepEqual(when(await clicked(1, [[0, plan], [0.2, (s) => s.cut({ group: "a", at: 0.5 })]])), [0.3, 0.4, 0.6, 0.8]); assert.deepEqual(when(await clicked(1, [[0, plan], [0.45, (s) => s.cut()]])), [0.3, 0.4]);
  const go = async (o) => (await clicked(1, [[0, (s) => s.play("flat", { volume: 0.5 })], [0.3, (s) => s.cut(o)]], { sounds: flat })).out, now = await go({}), later = await go({ at: 0.6 }), rings = await go({ ringing: false }), other = await go({ group: "x" });
  assert.ok(at(now, 0.4, 0.6) < -80); assert.ok(at(later, 0.4, 0.6) > -15 && at(later, 0.7, 0.8) < -80); for (const o of [rings, other]) assert.ok(at(o, 0.7, 0.8) > -15); assert.ok(on.length > 0);
});

test("sound: samples of your own play once, in stereo too, made when they're first wanted", async () => {
  let made = 0; const rate = 24000, wide = { rate, takes: 2, samples: (take) => { made++; return [new Float32Array(2400).fill(0.5 + take * 0), new Float32Array(2400).fill(0.25)]; } };
  const ear = async (side) => { const ctx = offline({ rate }), old = ctx.createBuffer; ctx.createBuffer = (n, len, r) => { const d = Array.from({ length: n }, () => new Float32Array(len)), b = old(n, len, r); b.getChannelData = (c = Math.min(side, n - 1)) => d[c]; b.numberOfChannels = n; return b; }; const sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds: { wide } }).wake(), out = new Float32Array(1200); await sound.ready("wide"); assert.equal(sound.play("wide", { volume: 0.4 }), true); for (let i = 0; i < out.length; ) i = ctx.render(out, i); return out[600]; };
  const [l, r] = [await ear(0), await ear(1)]; assert.ok(Math.abs(l / r - 2) < 0.02 && Math.abs(l - 0.2) < 0.005, `${l} ${r}`); assert.equal(made, 4, "each take once for each player");
  const loud = await clicked(0.2, [[0, (s) => s.play("over", { volume: 0.5 })]], { sounds: { over: { samples: [0, 4, 4, 4], rate: 24000 } } }); assert.ok(Math.abs(peak(loud.out) - 0.5) < 0.01, "over the top is brought down to it");
  for (const samples of [[], [[1, 2], [1]], [[1], [1], [1]], null, () => undefined]) { const s = createSound({ context: () => offline(), sounds: { bad: { samples } } }).wake(); await 0; await 0; assert.throws(() => s.play("bad"), /the samples of "bad"/); }
});

test("sound: what comes in at `out` goes by the volume, the hush, the dull and on and off, and has its part of the whole", async () => {
  const rate = 24000, run = async (does, more) => { const ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, ...more }).wake(), out = new Float32Array(rate); await 0; await 0; const o = ctx.createOscillator(); o.frequency.value = 5000; const g = ctx.createGain(); g.gain.value = 0.4; o.connect(g); g.connect(sound.out); assert.equal(sound.out, sound.out); o.start(0); let i = 0; while (i < 0.5 * rate) i = ctx.render(out, i); does(sound); while (i < rate) i = ctx.render(out, i); return [loudOf(out, 0.2 * rate, 0.4 * rate), loudOf(out, 0.65 * rate, 0.75 * rate), loudOf(out, 0.9 * rate, rate)]; };
  const [a, b] = await run(() => {}); assert.ok(Math.abs(a - b) < 0.1 && Math.abs(a - 20 * Math.log10(0.4 / Math.SQRT2)) < 0.3); const quiet = (r, i, by) => assert.ok(r[i] < r[0] - by, `${r}`);
  quiet(await run((s) => s.set({ volume: 0.1 })), 1, 18); quiet(await run((s) => s.set({ on: false })), 1, 60); quiet(await run((s) => s.set({ dull: 0.8 })), 1, 20); const hushed = await run((s) => s.hush({ at: s.time + 0.1, long: 0.2, back: 0.05 })); quiet(hushed, 1, 40); assert.ok(Math.abs(hushed[2] - hushed[0]) < 0.5);
  const louds = async (aside) => { const sounds = { full: { samples: new Float32Array(4800).fill(1), rate } }; return peak((await clicked(0.2, [[0, (s) => { s.set({ aside }); s.play("full"); }]], { sounds })).out); }; assert.ok(Math.abs((await louds(0.4)) / (await louds(0)) - 0.6) < 0.02); assert.throws(() => createSound().set({ aside: 1 }), /aside is a number from 0 to 0.8/);
});

test("sound: `keep` holds the device awake until it's given back, and a voice's part can't silently be given another wave", async () => {
  const ctx = offline(); let slept = 0; ctx.suspend = async () => { slept++; }; const sound = createSound({ context: () => ctx, rest: 0.02 }).wake(); await 0; await 0; const back = sound.keep(); sound.play("tap"); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(slept, 0); back(); back(); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(slept, 1); sound.close();
  const wave = { samples: new Float32Array(64), rate: 8000 }, v = createSound().voice({ parts: { a: { wave } } }); v.set({ parts: { a: { wave, vol: 0.5 } } }); assert.throws(() => v.set({ parts: { a: { wave: { ...wave } } } }), /keeps the wave it was made with/);
});

test("sound: `dull` takes the top off all of it at once, and all is as it was when it's taken back", async () => {
  const rate = 24000, run = async (steps) => { const ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1 }).wake(), low = sound.voice({ freq: 200, parts: { a: { wave: "sine" } } }, { volume: 0.4 }), high = sound.voice({ freq: 6000, parts: { a: { wave: "sine" } } }, { volume: 0.4 }), out = new Float32Array(1.5 * rate); let i = 0;
    for (const [until, dull] of steps) { if (dull !== null) sound.set({ dull }); while (i < until * rate) i = ctx.render(out, i); } low.set({}); high.set({}); return { out, sound }; };
  const strong = (a, hz, t) => { let c = 0, d = 0; const n = 0.1 * rate; for (let i = 0; i < n; i++) { const v = a[Math.round(t * rate) + i], w = (2 * Math.PI * hz * i) / rate; c += v * Math.cos(w); d += v * Math.sin(w); } return (2 * Math.hypot(c, d)) / n; };
  const { out, sound } = await run([[0.5, null], [1, 0.8], [1.5, 0]]), bare = (await run([[1.5, null]])).out;
  assert.ok(strong(out, 6000, 0.85) < 0.1 * strong(out, 6000, 0.3)); assert.ok(strong(out, 200, 0.85) > 0.7 * strong(out, 200, 0.3)); assert.ok(Math.abs(strong(out, 6000, 1.4) / strong(out, 6000, 0.3) - 1) < 0.02, `${strong(out, 6000, 1.4)} ${strong(out, 6000, 0.3)}`);
  assert.deepEqual(out.slice(0, 0.5 * rate), bare.slice(0, 0.5 * rate)); let jump = 0; for (let i = 1; i < out.length; i++) jump = Math.max(jump, Math.abs(out[i] - out[i - 1])); let was = 0; for (let i = 1; i < bare.length; i++) was = Math.max(was, Math.abs(bare[i] - bare[i - 1])); assert.ok(jump < 1.05 * was, "no click on the way");
  assert.equal(sound.dull, 0); assert.throws(() => sound.set({ dull: 2 }), /dull is a number from 0 to 1/); assert.equal(createSound().set({ dull: 0.5 }).dull, 0.5, "asked for before the first tap, it holds from then on");
});

test("wind: it takes the game's own measure of speed, its settings, a side and a wall, and says what is wrong", () => {
  const log = [], voice = { sounding: true, set(n) { log.push(structuredClone(n)); return voice; }, stop() { log.push("stop"); } }, wind = soundWind({ voice: () => voice }, { full: 460, swell: 0, fade: 0, gusts: 0 }), last = () => log.at(-1);
  wind.update({ speed: 460 }, 0.1); assert.equal(wind.speed, 1); assert.ok(last().volume > 0.99); const full = last();
  wind.update({ speed: -230 }, 0.1); assert.equal(wind.speed, 0.5); assert.ok(Math.abs(last().volume - 0.5 ** WIND.rise) < 1e-9); assert.ok(last().parts.air.vol < full.parts.air.vol && last().parts.air.cut === full.parts.air.cut, "less of it, no lower");
  wind.update({ speed: 4600, volume: 0.5, pan: -0.5, dull: 0.3 }, 0.1); assert.equal(wind.speed, 1); assert.equal(last().volume, 0.5); assert.equal(last().pan, -0.5); assert.equal(last().dull, 0.3);
  wind.set({ tone: 2, volume: 0 }).update({ speed: 460 }, 0.1); assert.ok(Math.abs(last().parts.body.cut * WIND.tone - 2 * full.parts.body.cut) < 1e-9); assert.equal(last().volume, 0); assert.equal(wind.rules.tone, 2);
  wind.set({ volume: 1, gusts: 1, flutter: 1 }); const vols = []; for (let i = 0; i < 2000; i++) { wind.update({ speed: 460 }, 1 / 60); vols.push(last().volume); for (const p of Object.values(last().parts)) assert.ok(p.vol >= 0); } assert.ok(Math.max(...vols) <= 1 && Math.min(...vols) < 0.5, "a gust never goes over the whole");
  wind.update(); assert.equal(wind.speed, 0); wind.stop(); assert.equal(last(), "stop");
  assert.throws(() => wind.update({ speed: NaN }), /speed is a number/); assert.throws(() => soundWind({ voice: () => voice }, { full: 0 }), /full is a number/); assert.throws(() => wind.set({ gusts: 2 }), /gusts is a number from 0 to 1/);
  const { sound, dev } = player(); soundWind(sound).update({ speed: 1 }, 1); assert.equal(dev.log.starts.length, 3); const off = createSound(); assert.ok(soundWind(off).update({ speed: 1 }).sounding === false, "and where there's no sound it does nothing");
});

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800], [800, 360]]) test(`wind page at ${w} x ${h}: the speed, a flight, both winds, and all of it fits`, () => {
  const ctx = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), app = createWindApp({ canvas, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make } }), mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" }), text = () => gridText(app.grid);
  let ms = 0; const run = (s) => { for (let i = 0; i < s * 60; i++) app.loop.tick((ms += 1000 / 60)); }, px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.grid.cols, r.top + ((y + 0.5) * r.height) / app.grid.rows]; };
  const press = (name) => { let p = null; for (let k = 0, q; (q = findText(app.grid, name, k)); k++) p = q; assert.ok(p, `"${name}" is on the screen:\n${text()}`); mouse.click(px(p.x + 1, p.y)); run(0.1); };
  run(0.2); assert.ok(parseFloat(canvas.style.width) <= w && parseFloat(canvas.style.height) <= h); assert.ok((3 * parseFloat(canvas.style.height)) / app.grid.rows >= 40, "a finger finds the buttons");
  press("hit it"); run(1); assert.ok(app.flying && app.values.speed > 0.3 && /\(o\)/i.test(text())); press("stop"); assert.ok(!app.flying && app.values.speed === 0);
  press("hit it"); run(7); assert.ok(!app.flying && app.values.speed === 0, "it comes to rest by itself"); assert.ok(text().includes("hit it"));
  const s = findText(app.grid, "speed 0%"); mouse.down(0, px(s.x + 20, s.y + 1)); run(0.2); const v = app.values.speed; assert.ok(v > 0.1 && v < 0.8); mouse.up(0); run(1); assert.equal(app.values.speed, v, "it stays where the finger left it");
  press("old"); assert.equal(app.wind, "old"); assert.ok(text().includes("pitch")); press("new"); assert.equal(app.wind, "new"); const tone = findText(app.grid, "deeper"); assert.ok(Math.abs(app.toneOf(app.values.tone) - WIND.tone) < 1e-9, "it starts as the wind does"); mouse.click(px(tone.x + 3, tone.y + 1)); run(0.1); assert.ok(app.values.tone < 0.15);
  const top = findText(app.grid, "sound"); mouse.click(px(top.x + 1, top.y)); run(0.1); assert.equal(app.sound.on, false);
});

test("wind page: its flight is fast at both ends, slower at the top, and over in six seconds", () => {
  assert.ok(flight(0).speed === 1 && flight(0).at === 0 && flight(1.7).speed < 0.6 && flight(1.7).at === 1 && flight(3.3).speed > flight(1.7).speed && flight(6.1) === null);
  for (let t = 0; t < 5.9; t += 0.05) assert.ok(flight(t).speed > 0 && flight(t).speed <= 1 && flight(t).at >= 0 && flight(t).at <= 1);
});

test("sound: with no reserve asked for, a tap, a hiss and a tone change as soon as ever; a voice with loops of its own as far ahead as the device works", () => {
  const loop = { samples: new Float32Array(2205).fill(0.1), rate: 22050, freq: 10 }, said = (latency, parts) => {
    const at = [], d = Object.assign(device(), { baseLatency: 0.04 }), was = globalThis.AudioContext, spy = (make) => () => { const node = make.call(d); for (const p of Object.values(node)) if (p?.setTargetAtTime) { const set = p.setTargetAtTime; p.setTargetAtTime = function (v, when, ...o) { at.push(when); return set.call(this, v, when, ...o); }; } return node; };
    for (const k of ["createGain", "createBiquadFilter", "createOscillator"]) d[k] = spy(d[k]);
    globalThis.AudioContext = /** @type {any} */ (function () { return d; });
    try { const v = createSound({ rest: 0, ...(latency === undefined ? {} : { latency }) }).wake().voice({ freq: 10, parts }, { volume: 0.5 }); at.length = 0; v.set({ volume: 0.7, freq: 11, parts: { a: { vol: 0.5 } } }); v.stop(); } finally { globalThis.AudioContext = was; }
    assert.ok(at.length > 2); assert.ok(at.every((t) => Math.abs(t - at[0]) < 1e-9), `${at}`); return +at[0].toFixed(6);
  };
  for (const wave of ["sine", "noise"]) { assert.equal(said(undefined, { a: { wave } }), 0.01, wave); assert.equal(said("interactive", { a: { wave } }), 0.01); assert.equal(said(0.04, { a: { wave } }), 0.043); }
  assert.equal(said(undefined, { a: { wave: loop } }), 0.043); assert.equal(said(0.04, { a: { wave: loop } }), 0.043, "asked for or not, the same");
});

test("sound: loops come back in step on a device that works far ahead, with no reserve asked for", () => {
  // Eight blocks at once are 21 ms, and the page may ask the time just before the device does its next eight: 10 ms ahead is too late there. One loop goes away and comes back while the pitch climbs, beside the same with both kept running.
  const tone = (n) => ({ samples: Float32Array.from({ length: 22000 }, (_, i) => 0.4 * Math.sin((TAU * n * i) / 2200)), rate: 22000, freq: 10 });
  const play = (ready) => {
    const dev = offline({ burst: 8 }), late = Object.create(dev, { currentTime: { get: () => Math.max(0, dev.currentTime - 1024 / 48000) } }), v = createSound({ context: () => late, rest: 0 }).wake().voice({ freq: 10, ready, parts: { a: { wave: tone(9) }, b: { wave: tone(9) } } }), out = new Float32Array(4 * 48000);
    for (let i = 0, f = 0; i < out.length; i = dev.render(out, i)) for (; f * 800 <= i; f++) { const t = f / 60, away = t > 1 && t < 2.5; v.set({ volume: 0.7, freq: 10 + 6 * Math.sin(t * 2), parts: { a: { vol: away ? 0 : 0.7 }, b: { vol: 0.7 } } }); }
    return out;
  };
  const all = play(true), few = play(false); let off = 0, sum = 0; for (let i = 0; i < all.length; i++) { off += (all[i] - few[i]) ** 2; sum += all[i] ** 2; }
  assert.ok(sum > 100 && off / sum < 1e-4, `${10 * Math.log10(off / sum)} dB between them`);
});
