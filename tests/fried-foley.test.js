import test from "node:test";
import assert from "node:assert/strict";
import { BOOMS, createFoley, FOLEY, FOLEY_RULES, GROUNDS, GUSTS } from "../addons/fried-foley.js";
import { createSound, renderSound, SOUNDS } from "../addons/fried-sound.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { createApp, FARS, HITS } from "../examples/foley/app.js";
import { offline } from "./helpers/offline-audio.js";

const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** A player that writes down what it's asked. */
function listener() { const log = []; return { log, play(name, o) { log.push({ name, ...o }); return true; }, hush(o) { log.push({ name: "hush", ...o }); } }; }
/** What it says, rendered: `events` are `[second, (foley, sound) => ...]`. */
async function rendered(sec, events, { rules = {}, hum = 0, rate = 24000 } = {}) {
  const ctx = offline({ rate }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds: { ...FOLEY, ...BOOMS, ...GUSTS } }).wake(), foley = createFoley(sound, rules), out = new Float32Array(Math.round(sec * rate)), left = [...events];
  await 0; await 0; const v = sound.voice({ freq: 2000, parts: { a: { wave: "sine" } } });
  for (let i = 0, f = 0; i < out.length; i = ctx.render(out, i)) for (; (f / 60) * rate <= i; f++) { v.set({ volume: hum }); while (left.length && left[0][0] <= f / 60 + 1e-9) left.shift()[1](foley, sound); }
  return { out, at: (t, long = 0.02) => { const a = out.subarray(Math.round(t * rate), Math.round((t + long) * rate)); let s = 0; for (const x of a) s += x * x; return 10 * Math.log10(s / a.length + 1e-12); } };
}
/** Under which pitch half of it lies, and for how long it stands within 20 dB of its loudest. */
function shape(a, rate = 24000) {
  const under = (hz) => { const k = 1 - Math.exp((-2 * Math.PI * hz) / rate); let x = 0, y = 0, s = 0, all = 0; for (const v of a) { x += k * (v - x); y += k * (x - y); s += y * y; all += v * v; } return s / all; };
  let lo = 20, hi = 11000; for (let i = 0; i < 16; i++) { const m = Math.sqrt(lo * hi); if (under(m) < 0.5) lo = m; else hi = m; }
  const n = rate / 200, loud = Array.from({ length: Math.floor(a.length / n) }, (_, i) => { let s = 0; for (let j = 0; j < n; j++) s += a[i * n + j] ** 2; return Math.sqrt(s / n); }), top = Math.max(...loud), on = loud.map((v, i) => [v, i]).filter(([v]) => v > top / 10).map(([, i]) => i);
  return { mid: lo, long: (on.at(-1) - on[0]) / 200, most: loud.indexOf(top) / 200, top };
}

test("foley: its recipes are sounds like any other, and take no name of fried's own", () => {
  for (const [name, s] of Object.entries(FOLEY)) { assert.ok(!(name in SOUNDS), name); for (let seed = 1; seed <= s.takes; seed++) { const a = renderSound(s, { seed }); assert.ok(peak(a) <= 1 && a.length < 22050 * 1.5 && Math.abs(a.at(-1)) < 0.1, `${name} ${a.at(-1)}`); } }
});

test("foley: a thud is deeper and longer by weight, louder by speed, with no gap between two weights", async () => {
  const at = async (o) => shape((await rendered(1.6, [[0.05, (f) => f.thud(o)]])).out), s = [];
  for (const weight of [0, 0.25, 0.5, 0.75, 1]) s.push(await at({ weight }));
  for (let i = 1; i < 5; i++) assert.ok(s[i].mid < 0.92 * s[i - 1].mid, `${s.map((x) => Math.round(x.mid))}`);
  assert.ok(s[4].long > 2 * s[0].long, `${s.map((x) => x.long)}`); assert.ok(s[4].mid < 0.5 * s[0].mid, `${s.map((x) => Math.round(x.mid))}`);
  assert.ok((await at({ weight: 0.5, speed: 0.3 })).top < 0.5 * s[2].top);
  const l = listener(), f = createFoley(l); let last = null; for (let w = 0; w <= 1.0001; w += 0.01) { f.thud({ weight: Math.min(1, w) }); const p = l.log.at(-1), k = +p.name.slice(4), high = Math.log2(p.pitch) - ((k - 1) / 4) * 1.7; if (last !== null) assert.ok(high < last + 1e-9 && last - high < 0.05, `${w}`); last = high; }
});

test("foley: a swing is loudest as it passes, and fits what is left of the time", async () => {
  for (const o of [{ weight: 0, speed: 1 }, { weight: 1, speed: 1 }, { weight: 0.5, speed: 0.6 }]) { const s = shape((await rendered(1.2, [[0.1, (f) => f.swing({ ...o, wait: 0.4 })]])).out); assert.ok(Math.abs(s.most - 0.5) < 0.05, `${JSON.stringify(o)}: ${s.most}`); }
  const light = shape((await rendered(1.2, [[0.1, (f) => f.swing({ weight: 0, wait: 0.4 })]])).out), heavy = shape((await rendered(1.2, [[0.1, (f) => f.swing({ weight: 1, wait: 0.4 })]])).out); assert.ok(heavy.mid < 0.5 * light.mid && heavy.long > light.long, `${light.mid} ${heavy.mid}`); assert.ok(light.mid < 2600, `not shrill: ${light.mid}`);
  const l = listener(), f = createFoley(l), lead = f.lead({ weight: 1, speed: 1 }); assert.ok(lead > 0.05 && lead < 0.25 && f.lead({ weight: 1, speed: 0.4 }) > lead && f.lead({ weight: 0 }) < lead);
  f.swing({ weight: 1, speed: 1, wait: lead + 0.2 }); assert.ok(Math.abs(l.log[0].wait - 0.2) < 1e-9 && l.log[0].over === FOLEY_RULES.through && l.log[0].from === 0); f.swing({ weight: 1, wait: 0.01 }); assert.ok(l.log[1].wait === 0 && Math.abs(l.log[1].from - (lead - 0.01)) < 1e-9, "too late said, it begins at once, and in its middle"); f.swing({ weight: 1 }); assert.ok(l.log[2].wait === 0 && l.log[2].from === 0, "all of it, if nobody says when");
});

test("foley: a swing said later than its lead is still loudest as it passes, and begins without a click", async () => {
  // (The slime's: 0.092 seconds from letting go to the blow, whatever the bat weighs. The heavy one was loudest at 0.151.)
  const run = async (o, rules = { hush: 0 }) => { const { out } = await rendered(1, [[0.1, (f) => f.swing(o)]], { rate: 48000, rules }); let jump = 0; for (let i = 1; i < out.length; i++) jump = Math.max(jump, Math.abs(out[i] - out[i - 1])); return { ...shape(out, 48000), jump, out }; };
  for (const weight of [0, 0.2, 0.6, 1]) for (const wait of [0.05, 0.092]) { const s = await run({ weight, speed: 0.8, wait }), all = await run({ weight, speed: 0.8, wait: 0.4 }); assert.ok(Math.abs(s.most - 0.1 - wait) < 0.025, `weight ${weight}, ${wait}: loudest at ${s.most - 0.1}`); assert.ok(s.top > 0.85 * all.top && s.jump < 1.1 * all.jump, `${s.top} ${all.top}, ${s.jump} ${all.jump}`); }
  const { out } = await run({ weight: 1, speed: 0.8, wait: 0.092 }), whole = await run({ weight: 1, speed: 0.8, wait: 0.4 }); let first = 0, most = 0; for (let i = 0; i < 0.112 * 48000; i++) first = Math.max(first, Math.abs(out[i])); for (const v of whole.out) most = Math.max(most, Math.abs(v)); assert.ok(first < 0.1 * most, `it comes up from nothing: ${first} of ${most}`);
});

test("foley: the hush before a blow leaves its swing to be heard, however short the swing is", async () => {
  const loud = async (weight, wait, rules) => { const { at } = await rendered(1, [[0.1, (f) => { const o = { weight, speed: 0.8, wait }; f.swing(o); f.hush({ wait }); }]], { rate: 48000, rules }); return at(0.07 + wait, 0.03); };
  for (const weight of [0.2, 1]) for (const wait of [0.092, 0.3]) { const without = await loud(weight, wait, { hush: 0, deep: 0 }), now = await loud(weight, wait, {}), none = await loud(weight, wait, { through: 0 }); assert.ok(now > without - 6, `weight ${weight}, ${wait}: ${now} and ${without} without a hush`); assert.ok(none < now - 1, `${none} ${now}`); }
  const l = listener(), f = createFoley(l); for (const [wait, long] of [[0.092, 0.092 / 3], [0.15, 0.05], [0.3, 0.07]]) { l.log.length = 0; f.hit({ weight: 1, speed: 1, wait }); const h = l.log[0]; assert.ok(Math.abs(h.long - long) < 1e-9 && Math.abs(h.wait + h.long - wait) < 1e-9, `${wait}: ${h.long}`); }
  l.log.length = 0; f.hush({ wait: 0.4, long: 0.25 }); assert.ok(Math.abs(l.log[0].long - 0.25) < 1e-9, "one that is asked for is as long as it was asked to be");
  f.time = 0.5; l.log.length = 0; f.hit({ weight: 1, speed: 1, wait: 0.075 }); assert.ok(Math.abs(l.log[0].long - 0.05) < 1e-9, "a third of the real seconds");
});

test("foley: a hit is a hush, a thud, a slap and a ring, all of it when it lands", () => {
  const l = listener(), f = createFoley(l, { heavy: 10, fast: 50 }), hit = (o) => { l.log.length = 0; assert.equal(f.hit(o), true); return Object.fromEntries(l.log.map((p) => [p.name.replace(/\d/, ""), p])); };
  const hard = hit({ weight: 10, speed: 50, wet: 0.5, wait: 0.3, x: 4, y: 2 }); assert.deepEqual(Object.keys(hard), ["hush", "thud", "slap"]);
  assert.ok(Math.abs(hard.hush.wait + hard.hush.long - 0.3) < 1e-9 && hard.hush.long === FOLEY_RULES.hush); for (const k of ["thud", "slap"]) assert.ok(hard[k].wait === 0.3 && hard[k].over === true && hard[k].x === 4 && hard[k].y === 2 && !("wet" in hard[k]) && !("weight" in hard[k]));
  const light = hit({ weight: 1, speed: 20 }); assert.deepEqual(Object.keys(light), ["hush", "thud"]); assert.ok(light.thud.wait === 0 && light.hush.wait === 0 && light.hush.long < 0.05 && light.hush.deep < 0.6 * hard.hush.deep && light.thud.volume < hard.thud.volume, "one that comes unannounced isn't late for its hush");
  const best = hit({ weight: 8, speed: 50, perfect: true, wait: 0.3, still: 0.15 }); assert.ok(best.ring && best.thud.name === "thud5" && best.hush.long > hard.hush.long + 0.15 && Math.abs(best.hush.wait + best.hush.long - 0.45) < 1e-9, "quiet for as long as the game holds still");
  f.set({ hush: 0, volume: 0.5 }); const plain = hit({ weight: 10, speed: 50 }); assert.deepEqual(Object.keys(plain), ["thud"]); assert.ok(Math.abs(plain.thud.volume - 0.5 * hard.thud.volume) < 1e-9);
});

test("foley: the hush gives the blow its room: over a loud hum it stands out as it doesn't without", async () => {
  const blow = [[0.5, (f) => f.hit({ weight: 1, speed: 1, wet: 1, wait: 0.2 })]], on = await rendered(1.6, blow, { hum: 1 }), off = await rendered(1.6, blow, { hum: 1, rules: { hush: 0 } });
  assert.ok(on.at(0.68, 0.015) < off.at(0.68, 0.015) - 9, `${on.at(0.68, 0.015)} ${off.at(0.68, 0.015)}`); assert.ok(on.at(0.7, 0.1) - on.at(0.68, 0.015) > 10); assert.ok(Math.abs(on.at(1.5, 0.05) - off.at(1.5, 0.05)) < 1, "and all is as it was"); assert.ok(peak(on.out) < 1);
});

test("foley: slow motion makes it deeper and later, a game that holds still doesn't, and what is wrong is said", () => {
  const l = listener(), f = createFoley(l); f.thud({ wait: 0.1 }); f.time = 0.25; f.thud({ wait: 0.1 }); const [a, b] = l.log; assert.ok(Math.abs(b.pitch / a.pitch - 0.5) < 1e-9 && Math.abs(b.wait - 0.4) < 1e-9);
  f.time = 0; f.thud(); assert.ok(l.log[2].pitch === a.pitch && l.log[2].wait === 0); f.time = 4; f.thud(); assert.equal(l.log[3].pitch, a.pitch); f.time = 0.25; f.set({ slow: 0 }).thud(); assert.equal(l.log[4].pitch, a.pitch); assert.equal(f.time, 0.25);
  f.time = 1; const lead = f.lead(); f.set({ slow: 0.5 }); f.time = 0.25; assert.ok(Math.abs(f.lead() - lead * 0.5) < 1e-9, "in the game's seconds a swing starts later, as its sound is only half as slow"); 
  assert.throws(() => f.thud({ weight: NaN }), /weight is a number/); assert.throws(() => f.hit({ speed: -1 }), /speed is a number/); assert.throws(() => { f.time = -1; }, /time is a number/); assert.throws(() => createFoley(l, { heavy: 0 }), /heavy is a number over 0/); assert.throws(() => createFoley(l, { deep: 2 }), /deep is a number from 0 to 1/);
  const quiet = createFoley(createSound({ sounds: FOLEY })); assert.equal(quiet.hit({ wet: 1, perfect: true }), false); quiet.swing(); quiet.hush();
});

test("foley: a splash is lower and longer by size, and its drops come after it", async () => {
  const at = async (o) => shape((await rendered(2.6, [[0.05, (f) => f.splash(o)]])).out), small = await at({ size: 0 }), some = await at({ size: 0.5 }), big = await at({ size: 1 });
  assert.ok(big.mid < 0.6 * small.mid && some.mid < small.mid, `${small.mid} ${some.mid} ${big.mid}`); assert.ok(big.long > 3 * small.long && some.long > small.long); assert.ok((await at({ size: 1, speed: 0.3 })).top < 0.7 * big.top);
  const l = listener(), f = createFoley(l, { big: 4 }); f.splash({ size: 4, wait: 0.5, x: 1, y: 2 }); assert.deepEqual(l.log.map((p) => p.name), ["splash4", "drops3"]); assert.ok(l.log[0].wait === 0.5 && l.log[1].wait > 0.8 && l.log[1].x === 1 && !("size" in l.log[0]));
  f.splash({ size: 4 }); assert.equal(l.log[3].name, "fall3", "not the same drops twice"); assert.ok(FOLEY.drops1.parts.length === 4 && FOLEY.drops3.parts.length === 20); assert.throws(() => f.splash({ size: -1 }), /size is a number/);
  const deaf = createFoley({ play(name) { l.log.push({ name }); return false; } }); l.log.length = 0; assert.equal(deaf.splash(), false); assert.equal(l.log.length, 1, "no drops of a splash that nobody hears");
});

test("foley: a combo climbs in tune, an octave from x1 to x32, and falls when it's lost", async () => {
  const pitchOf = async (step) => { const { out } = await rendered(0.7, [[0.05, (f) => { f.time = 0.3; f.combo({ step }); }]]), from = Math.round(0.26 * 24000), n = 2400; let best = 0, hz = 0; for (let q = 250; q < 700; q += 0.5) { let c = 0, d = 0; for (let i = 0; i < n; i++) { const v = out[from + i] * (1 - Math.cos((2 * Math.PI * i) / n)); c += v * Math.cos((2 * Math.PI * q * i) / 24000); d += v * Math.sin((2 * Math.PI * q * i) / 24000); } const s = Math.hypot(c, d); if (s > best) { best = s; hz = q; } } return hz; };
  const heard = []; for (const times of [1, 2, 4, 8, 16, 32]) heard.push(await pitchOf(Math.log2(times)));
  for (const [i, semi] of [0, 2, 4, 7, 9, 12].entries()) { const cents = 1200 * Math.log2(heard[i] / (293.66 * 2 ** (semi / 12))); assert.ok(Math.abs(cents) < 12, `step ${i}: ${heard[i]} Hz, ${cents} cents off`); }
  const l = listener(), f = createFoley(l); assert.equal(f.combo({ step: 0 }), true); assert.equal(l.log.length, 1); f.combo({ step: 3 }); assert.equal(l.log.length, 3); assert.ok(l.log[2].pitch > l.log[1].pitch && l.log[2].wait > l.log[1].wait);
  l.log.length = 0; f.combo({ step: 5, lost: true }); assert.ok(l.log.length === 4 && l.log.at(-1).name === "sag"); for (let i = 1; i < 4; i++) assert.ok(l.log[i].pitch < l.log[i - 1].pitch && l.log[i].wait > l.log[i - 1].wait);
  l.log.length = 0; f.combo({ lost: true }); assert.deepEqual(l.log.map((p) => p.name), ["sag"]); assert.throws(() => f.combo({ step: -1 }), /step is a number/); assert.ok(f.combo({ step: 1e6 }) && l.log.at(-1).pitch < 8);
});

test("foley: a roll goes by speed, weight and ground, dies away when it lies still, and doesn't click", async () => {
  const ride = async (o, sec = 1.5) => { const ctx = offline({ rate: 24000 }), sound = createSound({ context: () => ctx, rest: 0, volume: 1, sounds: FOLEY }).wake(), f = createFoley(sound), roll = f.roll(), out = new Float32Array(sec * 24000); let i = 0, k = 0; while (i < out.length) { for (; (k / 60) * 24000 <= i; k++) roll.update({ ...o, speed: k / 60 < sec - 0.5 ? (o.speed ?? 1) : 0 }, 1 / 60); i = ctx.render(out, i); } return { ...shape(out.slice(6000, (sec - 0.5) * 24000)), out, roll, power: (a, b) => { let s = 0; for (let j = Math.round(a * 24000); j < Math.round(b * 24000); j++) s += out[j] ** 2; return 10 * Math.log10(s / ((b - a) * 24000) + 1e-12); } }; };
  const knocks = (r) => { const n = 240, e = []; for (let i = 6000; i < 24000 - n; i += n) { let s = 0; for (let j = 0; j < n; j++) s += r.out[i + j] ** 2; e.push(10 * Math.log10(s / n + 1e-9)); } const m = e.reduce((a, b) => a + b) / e.length; return Math.sqrt(e.reduce((a, b) => a + (b - m) ** 2, 0) / e.length); };
  const fast = await ride({}), slow = await ride({ speed: 0.2 }), heavy = await ride({ weight: 1 }), light = await ride({ weight: 0 }), sand = await ride({ ground: "sand" }), stone = await ride({ ground: "stone" }), slide = await ride({ slide: 1 });
  assert.ok(fast.power(0.3, 1) > slow.power(0.3, 1) + 6); assert.ok(heavy.mid < light.mid, `${heavy.mid} ${light.mid}`); assert.ok(knocks(stone) > knocks(sand) + 1.5, `stone knocks, sand doesn't: ${knocks(stone)} ${knocks(sand)}`); assert.ok(slide.mid > 1.5 * fast.mid);
  assert.ok(fast.power(1.35, 1.5) < -80, `${fast.power(1.35, 1.5)}`); assert.equal(fast.roll.sounding, false); for (const r of [fast, stone, slide]) assert.ok(peak(r.out) < 0.8, `${peak(r.out)}`);
  const f = createFoley(createSound()), roll = f.roll(); for (const ground of [...Object.keys(GROUNDS), { hard: 0.5, rough: 0.5 }]) roll.update({ speed: 1, ground }); assert.throws(() => roll.update({ ground: "cheese" }), /a ground is grass, sand/); assert.throws(() => roll.update({ speed: NaN }), /speed is a number/); assert.throws(() => roll.update({ ground: { hard: 0.5 } }), /rough is a number/); roll.stop();
});

/** How loud it is in every hundredth of a second, in dB. */
const curve = (a, rate = 24000) => Array.from({ length: Math.floor(a.length / (rate / 100)) }, (_, i) => { const n = rate / 100; let s = 0; for (let j = 0; j < n; j++) s += a[i * n + j] ** 2; return 10 * Math.log10(s / n + 1e-12); });

test("foley: a blast is louder, lower and longer by size, and its sounds are a list of their own", async () => {
  for (const [name, s] of Object.entries(BOOMS)) { assert.ok(!(name in SOUNDS) && !(name in FOLEY), name); for (let seed = 1; seed <= s.takes; seed++) { const a = renderSound(s, { seed }); assert.ok(peak(a) <= 1 && a.length < 22050 * 3.5 && Math.abs(a.at(-1)) < 0.1, `${name} ${a.length}`); } }
  const at = async (size) => { const { out } = await rendered(5, [[0.1, (f) => f.boom({ size })]]), c = curve(out); return { mid: shape(out).mid, top: Math.max(...c), long: c.findLastIndex((v) => v > Math.max(...c) - 30) / 100 - 0.1, peak: peak(out) }; };
  const s = []; for (const size of [0, 0.5, 1]) s.push(await at(size));
  assert.ok(s[0].mid > 1.7 * s[1].mid && s[1].mid > 1.7 * s[2].mid, `${s.map((x) => Math.round(x.mid))}`); assert.ok(s[1].top > s[0].top + 1 && s[2].top > s[1].top + 1, `${s.map((x) => x.top)}`); assert.ok(s[1].long > 1.3 * s[0].long && s[2].long > 1.3 * s[1].long && s[2].long > 1, `${s.map((x) => x.long)}`);
  for (const x of s) assert.ok(x.peak < 0.95, `${x.peak}`);
  const without = createFoley(createSound({ sounds: FOLEY })); assert.throws(() => without.boom(), /boom needs its sounds/); assert.equal(createFoley(createSound({ sounds: { ...FOLEY, ...BOOMS } })).boom({ size: 1, wet: 0.5 }), false, "and where there's no sound it does nothing");
  const deaf = [], f = createFoley({ play(name) { deaf.push(name); return false; }, hush() {} }); assert.equal(f.boom(), false); assert.equal(deaf.length, 1, "no tail and no bits of a blast that nobody hears");
});

test("foley: a blast further off is later, quieter and duller, and its crack is the first to go", async () => {
  const at = async (far, more) => { const { out } = await rendered(4, [[0.1, (f) => f.boom({ size: 0.7, far, ...more })]]), c = curve(out), top = Math.max(...c); return { from: c.findIndex((v) => v > top - 20) / 100, top, mid: shape(out).mid, bright: shape(out.map((v, i) => (i ? v - out[i - 1] : 0))).mid }; };
  const here = await at(0), near = await at(34), off = await at(170), away = await at(510);
  assert.ok(Math.abs(here.from - 0.1) < 0.03 && Math.abs(near.from - 0.2) < 0.03 && Math.abs(off.from - 0.6) < 0.04 && Math.abs(away.from - 1.6) < 0.06, `${[here, near, off, away].map((x) => x.from)}`);
  assert.ok(near.top < here.top - 5 && off.top < near.top - 5 && away.top < off.top - 5 && away.top > -50, `${[here, near, off, away].map((x) => x.top)}`); assert.ok(off.bright < 0.7 * here.bright && away.bright < off.bright, `${[here, near, off, away].map((x) => x.bright)}`);
  const l = listener(), f = createFoley(l, { near: 10, travels: 40, blast: 200 }), said = (name) => l.log.find((p) => p.name.startsWith(name)); f.boom({ size: 200, far: 20, wait: 0.5, pan: -0.4 });
  assert.ok(Math.abs(said("thump").wait - 1) < 1e-9 && said("thump").name === "thump4" && said("thump").pan === -0.4 && !("size" in said("thump")) && !("far" in said("thump"))); assert.ok(said("crack").volume < 0.5 * said("thump").volume && said("thump").dull > 0.1 && said("tail").wait > 1 && said("bits").wait > said("tail").wait);
  assert.ok(said("hush").wait < 1 && said("hush").wait + said("hush").long > 1, "what else sounds makes room for it when it's heard, not when it's seen");
  l.log.length = 0; f.boom({ size: 200, far: 20, x: 3, y: 4 }); assert.ok(said("thump").dull === 0 && Math.abs(said("thump").volume - 0.62) < 1e-9 && Math.abs(said("thump").wait - 0.5) < 1e-9, "with a place, the hearing says how loud and how dull"); l.log.length = 0; f.set({ travels: 0 }).boom({ far: 900 }); assert.equal(said("thump").wait, 0);
  for (const bad of [{ size: -1 }, { far: NaN }, { wet: "much" }, { dull: -1 }]) assert.throws(() => f.boom(bad), /is a number/); assert.throws(() => f.set({ near: 0 }), /near is a number over 0/); assert.throws(() => f.set({ travels: -1 }), /travels is a number from 0 up/);
});

test("foley: under water a blast has no crack; its bubble falls shut, each time weaker, and sooner than the last", async () => {
  const l = listener(), f = createFoley(l); f.boom({ size: 1, wet: 1 }); const names = l.log.map((p) => p.name); assert.ok(names.includes("deep3") && names.includes("splash4") && !names.some((n) => /crack|thump|bits|shards/.test(n)), `${names}`); assert.ok(l.log.filter((p) => p.name !== "hush" && !/splash|drops/.test(p.name)).every((p) => p.dull >= 0.4 || p.name.startsWith("splash")));
  l.log.length = 0; f.boom({ size: 1, far: 340, wet: 1 }); assert.ok(l.log.find((p) => p.name === "deep3").wait < 0.3, "sound is faster there"); l.log.length = 0; f.boom({ size: 1, wet: 0.5 }); assert.ok(l.log.some((p) => p.name === "thump4") && l.log.some((p) => p.name === "deep3"), "half under: both");
  const air = shape((await rendered(3, [[0.1, (g) => g.boom({ size: 1 })]])).out.map((v, i, a) => (i ? v - a[i - 1] : 0))).mid, under = shape((await rendered(3, [[0.1, (g) => g.boom({ size: 1, wet: 1 })]])).out.map((v, i, a) => (i ? v - a[i - 1] : 0))).mid; assert.ok(under < 0.6 * air, `${under} ${air}`);
  for (const k of [1, 2, 3]) { const shuts = BOOMS["deep" + k].parts.filter((p) => p.wave === "sine" && p.at > 0); assert.equal(shuts.length, 3); assert.ok(shuts[0].at > shuts[1].at - shuts[0].at && shuts[1].at - shuts[0].at > shuts[2].at - shuts[1].at); assert.ok(shuts[0].vol > shuts[1].vol && shuts[1].vol > shuts[2].vol); }
});

test("foley: a row of blasts: each is heard over the last, they share a tail, and it never goes over the whole", async () => {
  for (const gap of [0.1, 0.2]) { const { out, at } = await rendered(4, Array.from({ length: 12 }, (_, i) => [0.1 + i * gap, (f) => f.boom({ size: 0.5 })])); let up = 0; for (let i = 1; i < 12; i++) up += at(0.1 + i * gap + 0.003, 0.025) - at(0.1 + i * gap - 0.02, 0.018); assert.ok(up / 11 > (gap === 0.1 ? 2.5 : 6), `${gap}: ${up / 11} dB`); assert.ok(peak(out) < 0.95); }
  const { out } = await rendered(3, [[0.1, (f) => { for (let i = 0; i < 40; i++) f.boom({ size: i / 40, far: i }); }]]); assert.ok(peak(out) < 0.95, `${peak(out)}`);
  const l = listener(), clock = Object.assign(l, { time: 1 }), f = createFoley(clock), tails = () => l.log.filter((p) => p.name.startsWith("tail")).length; f.boom({ size: 1 }); clock.time = 1.1; f.boom({ size: 1 }); assert.equal(tails(), 1); clock.time = 1.2; f.boom({ size: 0.1, far: 400 }); assert.equal(tails(), 2, "one that is heard a good deal later has its own"); clock.time = 4; f.boom({ size: 1 }); assert.equal(tails(), 3);
  clock.time = 9; f.boom({ size: 0, far: 60 }); f.boom({ size: 1 }); assert.equal(tails(), 5, "and so has one that is much louder");
  const slow = listener(), g = createFoley(slow); g.time = 0.25; g.boom({ size: 1, far: 34 }); assert.ok(Math.abs(slow.log.find((p) => p.name === "thump4").wait - 0.4) < 1e-9 && slow.log.find((p) => p.name === "thump4").pitch < 0.6, "slow motion: later and deeper");
});

test("foley: the air that comes back swells for as long as it is said to, falls shut, and is heard under the blast", async () => {
  for (const [name, s] of Object.entries(GUSTS)) { assert.ok(!(name in SOUNDS) && !(name in FOLEY) && !(name in BOOMS), name); for (let seed = 1; seed <= s.takes; seed++) { const a = renderSound(s, { seed }); assert.ok(peak(a) <= 1 && Math.abs(a.at(-1)) < 0.1, name); } }
  for (const long of [0.2, 0.35, 0.6, 1]) { const { out, at } = await rendered(2, [[0.1, (f) => f.rush({ size: 1, long })]]), s = shape(out); assert.ok(Math.abs(s.most - 0.1 - long) < 0.12 * long + 0.04, `${long}: loudest at ${s.most - 0.1}`); assert.ok(at(0.1 + long * 0.85, 0.03) > at(0.1 + long * 0.25, 0.03) + 6, "it swells"); assert.ok(at(0.1 + long + 0.5) < -50 && peak(out) < 0.9); }
  const both = await rendered(2.5, [[0.1, (f) => f.boom({ size: 1 })], [0.3, (f) => f.rush({ size: 1, long: 0.6, past: 0.2 })]]), alone = await rendered(2.5, [[0.1, (f) => f.boom({ size: 1 })]]); assert.ok(peak(both.out) < 0.95); assert.ok(both.at(0.68, 0.06) > alone.at(0.68, 0.06) + 1.5, `${both.at(0.68, 0.06)} ${alone.at(0.68, 0.06)}`);
  const l = listener(), f = createFoley(l); assert.equal(f.rush({ far: 400 }), false, "far off there is nothing of it"); assert.equal(l.log.length, 0); f.rush({ far: 10, wait: 0.1, pan: 0.5 }); assert.ok(Math.abs(l.log[0].wait - 0.1 - 10 / 340) < 1e-9 && l.log[0].from === 0 && l.log[0].pan === 0.5 && !("long" in l.log[0]) && !("size" in l.log[0])); const clock = Object.assign(listener(), { time: 1 }), g = createFoley(clock); for (let i = 0; i < 5; i++) g.rush({ long: 0.6 }); assert.equal(clock.log.length, 1, "of a row of them one is enough"); clock.time = 1.4; g.rush(); assert.equal(clock.log.length, 2); assert.throws(() => f.rush({ long: NaN }), /long is a number/); assert.throws(() => createFoley(createSound({ sounds: FOLEY })).rush(), /rush needs its sounds/);
});

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [1280, 800], [800, 360]]) test(`foley page at ${w} x ${h}: each hit, each layer, wind and slow motion, and all of it fits`, () => {
  const ctx = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), app = createApp({ canvas, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make } }), mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" }), text = () => gridText(app.grid);
  let ms = 0; const run = (s) => { for (let i = 0; i < s * 60; i++) app.loop.tick((ms += 1000 / 60)); }, px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.grid.cols, r.top + ((y + 0.5) * r.height) / app.grid.rows]; };
  const press = (name) => { let p = null; for (let k = 0, q; (q = findText(app.grid, name, k)); k++) p = q; assert.ok(p, `"${name}" is on the screen:\n${text()}`); mouse.click(px(p.x + 1, p.y)); run(0.05); };
  run(0.2); assert.ok(parseFloat(canvas.style.width) <= w && parseFloat(canvas.style.height) <= h); assert.ok((3 * parseFloat(canvas.style.height)) / app.grid.rows >= 40, "a finger finds the buttons"); assert.ok(text().includes("(o)"));
  for (const [name, hit] of Object.entries(HITS)) { press(name); assert.equal(app.last, name); assert.equal(app.values.weight, hit.weight); let struck = false; for (let i = 0; i < 40; i++) { run(1 / 60); struck ||= /\)\|\(/.test(text()); } assert.ok(struck, "it hits"); run(3); assert.ok(text().includes("(o)")); }
  for (const name of ["swing", "thud", "slap", "ring", "hush"]) { press(name); assert.equal(app.last, name); run(1); } assert.ok(app.windy, "a hush needs something to hush"); press("wind"); assert.ok(!app.windy);
  for (const n of ["1", "2", "4", "8", "16", "32", "32"]) { press("combo"); assert.ok(text().includes(`combo: x${n}`), text()); } press("lost"); assert.equal(app.rank, -1); press("splash"); run(0.3); assert.ok(text().includes("~~~") && text().includes("'")); run(4);
  press("roll"); assert.equal(app.ground, "grass"); run(0.4); assert.ok(app.roller.speed > 0); press("roll"); assert.equal(app.ground, "sand"); run(4); assert.equal(app.roller.speed, 0); press("under"); assert.ok(app.under && app.sound.dull === 0.8); press("under"); assert.equal(app.sound.dull, 0);
  for (const far of [...FARS, 0]) { press("boom"); assert.equal(app.far, far); run(0.1); assert.ok(text().includes(far ? `${far} m off` : "right here"), text()); if (!far) assert.match(text(), /\*'\*|%%%/); } run(4); assert.ok(app.last === "boom" && text().includes("(o)"));
  press("slow"); assert.ok(app.slow); run(0.1); assert.equal(app.foley.time, 0.3); press("slow"); run(0.1); assert.equal(app.foley.time, 1);
  const s = findText(app.grid, "weight"); mouse.click(px(s.x + 2, s.y + 1)); run(0.1); assert.ok(app.values.weight < 0.1);
  const top = findText(app.grid, "sound"); mouse.click(px(top.x + 1, top.y)); run(0.1); assert.equal(app.sound.on, false);
});
