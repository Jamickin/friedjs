import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BODY, createEngine, createRevs, ENGINE, ENGINE_RULES, ENGINE_SOUNDS, ENGINES, enginePull, HANG, LIVELIER, renderEngine, soundEngine } from "../addons/fried-engine.js";
import { createSound, renderSound } from "../addons/fried-sound.js";
import { offline } from "./helpers/offline-audio.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { CARS, createApp, createDrive } from "../examples/engines/app.js";

const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
/** How strong the loop is at `order` (whole or half turns of the crank): it holds a whole number of rounds, so this is exact. */
function order(loop, o) {
  const { samples: a, rate, freq } = loop, w = 2 * Math.PI * o * 2 * freq / rate;
  let c = 0, s = 0; for (let i = 0; i < a.length; i++) { c += a[i] * Math.cos(w * i); s += a[i] * Math.sin(w * i); }
  return Math.hypot(c, s) / a.length * 2;
}
const share = (loop, firing, upTo = 12) => { let on = 0, all = 0; for (let k = 1; k <= upTo * 2; k++) { const p = order(loop, k / 2) ** 2; all += p; if (k % (firing * 2) === 0) on += p; } return on / all; };
/** How much of it lies over `hz`, 0..1. */
function above(a, rate, hz) { const k = 1 - Math.exp(-2 * Math.PI * hz / rate); let y = 0, z = 0, s = 0; for (const v of a) { y += (v - y) * k; const h = v - y; z += (h - z) * k; s += (h - z) ** 2; } return Math.sqrt(s / a.length) / rms(a); }
const made = new Map(), makeOf = (numbers) => { if (!made.has(numbers)) { const e = createEngine(numbers); e.work(Infinity); made.set(numbers, e); } return made.get(numbers); }, engineOf = (name) => makeOf(ENGINES[name]);
const fuller = Object.fromEntries(CARS.map((c) => [c.id, c.is])), fullOf = (name) => makeOf(fuller[name]);

test("engine: the cylinders pull as the maker says: the minibus within a twentieth, at both of its figures", () => {
  const pull = enginePull(ENGINES.minibus, 3800), power = enginePull(ENGINES.minibus, 4800);
  assert.ok(Math.abs(pull.torque / 241 - 1) < 0.05, `${pull.torque} Nm, 241 on paper`);
  assert.ok(Math.abs(power.power / 111 - 1) < 0.05, `${power.power} kW, 111 on paper`);
  assert.ok(pull.hot > 1000 && pull.hot < 1500);
  for (const e of Object.values(ENGINES)) assert.ok(enginePull(e, e.limit * 0.5, 1).torque > 3 * enginePull(e, e.limit * 0.5, 0).torque, "off the petrol it hardly pulls");
});

for (const name of Object.keys(ENGINES)) for (const now of [false, true]) test(`engine: ${name}${now ? ", livelier," : ""} is whole at every speed: no seam, never over the top, one loudness`, () => {
  const e = (now ? fullOf : engineOf)(name), n = e.numbers, { parts } = e.voice();
  for (const [k, p] of Object.entries(parts)) {
    if (!p.wave.samples || p.once) continue;
    const a = p.wave.samples, step = Math.max(...Array.from({ length: 2000 }, (_, i) => Math.abs(a[i + 1] - a[i])));
    assert.ok(a.every((v) => Math.abs(v) < 1), k);
    assert.ok(Math.abs(a[0] - a[a.length - 1]) <= step * 1.5 + 0.02, `${k}: a jump of ${Math.abs(a[0] - a[a.length - 1])} where it starts over`);
    assert.ok(rms(a) > 0.1 && rms(a) < 0.36, `${k}: ${rms(a)}`);
    assert.ok(Math.abs(a.reduce((s, v) => s + v, 0) / a.length) < 0.01, `${k} lies in the middle`);
    // Its pitch is what its samples say to the last bit, or neighbours drift apart in a few minutes.
    const rounds = p.wave.freq * a.length / p.wave.rate; assert.ok(Math.abs(rounds - Math.round(rounds)) < 1e-9 && rounds >= 3);
  }
  assert.ok(e.speeds[0] < n.idle / 2 && e.speeds.at(-1) >= n.limit);
});

test("engine: it sounds at the pitch its cylinders fire at: a four at twice the crank, an eight at four times, a single at half", () => {
  const four = renderEngine(ENGINES.minibus, { revs: 1300, load: 0.3 }), one = renderEngine(ENGINES.thumper, { revs: 1600, load: 1 });
  assert.ok(share(four, 2) > 0.7, `${share(four, 2)}`);
  assert.ok(order(one, 0.5) + order(one, 1.5) + order(one, 2.5) > 3 * order(four, 0.5) + order(four, 1.5));
  // A V8 with a cross for a crank burbles: its half turns are heard. With a flat one, each side fires evenly, and they aren't.
  const at = { revs: 700, load: 0 }, halves = (l) => [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5].reduce((s, o) => s + order(l, o) ** 2, 0) / rms(l.samples) ** 2 * 100;
  const cross = halves(renderEngine({ ...ENGINES.muscle, wear: 0 }, at)), flat = halves(renderEngine({ ...ENGINES.muscle, wear: 0, order: [1, 2, 3, 4, 5, 6, 7, 8] }, at));
  assert.ok(cross > 4 && cross > 4 * flat, `cross ${cross}%, flat ${flat}%`);
});

test("engine: other numbers, another sound: each one changes what it should", () => {
  const at = { revs: 2000, load: 0.6 }, base = { ...ENGINES.minibus, wear: 0 }, one = renderEngine(base, at);
  assert.deepEqual(renderEngine(base, at).samples, one.samples, "the same numbers, the same sound");
  assert.notDeepEqual(renderEngine(base, { ...at, seed: 8 }).samples, one.samples);
  assert.ok(share(renderEngine({ ...base, wear: 1 }, at), 2) < share(one, 2), "a worn one is less even");
  // A diesel knocks.
  const clean = { exhaustLoud: 0, intakeLoud: 0, blockLoud: 1, fan: null, whine: [], idle: 750, limit: 4400 }, rest = { revs: 900, load: 0 };
  assert.ok(renderEngine({ ...ENGINES.pickup, ...clean }, rest).loud > 2 * renderEngine({ ...ENGINES.minibus, ...clean }, rest).loud);
  // Wool in the silencer takes the top off, and a longer pipe is another note.
  const pipe = (more) => renderEngine({ ...base, intakeLoud: 0, blockLoud: 0, exhaust: [{ long: 2, wide: 50 }, { long: 0.5, wide: 160, ...more }, { long: 1, wide: 48 }] }, at);
  assert.ok(above(pipe({ wool: 0.8 }).samples, 22050, 1000) < above(pipe({ wool: 0 }).samples, 22050, 1000));
  assert.ok(renderEngine(ENGINES.minibus, { revs: 3000, load: 1 }).loud > 1.6 * renderEngine(ENGINES.minibus, { revs: 3000, load: 0 }).loud, "louder on the petrol");
});

test("engine: near the limit it doesn't only hiss", () => {
  const e = engineOf("minibus"), { parts } = e.voice();
  for (const l of Object.keys(parts).filter((k) => /^pull/.test(k))) assert.ok(above(parts[l].wave.samples, 22050, 3000) < 0.35, `${l}: ${above(parts[l].wave.samples, 22050, 3000)}`);
});

test("engine: it's made in small pieces, and asked for too soon it says so", () => {
  const e = createEngine(ENGINES.thumper);
  assert.equal(e.progress, 0);
  assert.throws(() => e.voice(), /isn't ready yet/);
  assert.throws(() => e.mix({ revs: 2000 }), /isn't ready yet/);
  let frames = 0, last = 0;
  while (!e.ready) { const p = e.work(1); assert.ok(p >= last); last = p; frames++; }
  assert.ok(frames > 10, `${frames} frames`);
  assert.equal(e.work(1), 1);
});

test("engine: from one speed to the next, on and off the petrol, it stays as loud as it is", () => {
  const e = engineOf("minibus"), { parts } = e.voice(), names = Object.keys(parts), n = e.numbers, out = {};
  // Played as a browser would: all from their first sample, each as fast as its pitch says.
  const level = (state) => {
    const vols = e.mix(state), on = names.filter((k) => vols[k] > 0); let s = 0; const N = 22050;
    for (let i = 0; i < N; i++) { let v = 0; for (const k of on) { const w = parts[k].wave, x = (i * (state.revs / 120) / w.freq) % w.samples.length; v += vols[k] * w.samples[x | 0]; } s += v * v; }
    return 10 * Math.log10(s / N);
  };
  const got = []; for (let r = n.idle; r <= n.limit; r *= 1.07) got.push(level({ revs: r, load: 1 }), level({ revs: r, load: 0 }), level({ revs: r, load: 0.5 }));
  assert.ok(Math.max(...got) - Math.min(...got) < 4.5, `${Math.min(...got)} to ${Math.max(...got)} dB`);
  // No jump anywhere: a small step of revs or load is a small step of each loop.
  let was = { ...e.mix({ revs: 200, load: 0 }) };
  for (let i = 1; i <= 3000; i++) { const now = e.mix({ revs: 200 + i * 2, load: (1 - Math.cos(i / 90)) / 2 }, out); for (const k in now) assert.ok(Math.abs(now[k] - was[k]) < 0.12, `${k} at ${200 + i * 2}`); was = { ...now }; }
});

test("engine: what is heard when: the starter, at rest, pulling, rolling, and dead", () => {
  const e = engineOf("minibus"), on = (state) => Object.entries(e.mix(state)).filter(([, v]) => v > 0.02).map(([k]) => k.replace(/\d+/, "")).filter((k, i, a) => a.indexOf(k) === i).sort().join();
  assert.equal(on({ revs: 225, burning: false, starter: true }), "dead,starter");
  assert.equal(on({ revs: 750 }), "roll");
  assert.equal(on({ revs: 3000, load: 1 }), "pull");
  assert.equal(on({ revs: 3000, load: 0.5 }), "pull,roll");
  assert.equal(on({ revs: 500, burning: false }), "dead");
  assert.ok(e.loudness({ revs: 750 }) < 0.6 && e.loudness({ revs: 5400, load: 1 }) > 0.9);
  assert.ok(e.loudness({ revs: 750 }, 1) < e.loudness({ revs: 750 }, 0.3), "as it really is, rest is far quieter");
});

test("engine: off the petrol it's as loud as its number says: a little quieter at low revs, and heard in full when it's dragged up", () => {
  const e = engineOf("minibus"), beside = (revs) => e.loudness({ revs, load: 0 }) / e.loudness({ revs, load: 1 });
  assert.ok(beside(1000) < 0.82 && beside(1000) > 0.7, `${beside(1000)}`);
  assert.ok(beside(3000) > beside(1500) && beside(5000) > 0.95, `${beside(1500)}, ${beside(3000)}, ${beside(5000)}`);
  // Two gears down with the foot off: the revs jump from 2,700 to 4,900, and it's clearly louder. Switched off it's the same: nothing burnt before either.
  const jump = 20 * Math.log10(e.loudness({ revs: 4900 }) / e.loudness({ revs: 2700 }));
  assert.ok(jump > 3, `${jump} dB`);
  assert.equal(e.loudness({ revs: 4900 }), e.loudness({ revs: 4900, burning: false }));
  for (let r = 300, was = e.loudness({ revs: 300 }); r < 5800; r += 10) { const v = e.loudness({ revs: r }); assert.ok(Math.abs(v - was) < 0.02 && v <= 1); was = v; }
});

test("engine: what it sits in: booms by its size, takes off the top, and buzzes where the bangs meet a boom", () => {
  const { shell } = engineOf("minibus").voice(), cuts = shell.filters.map((f) => Math.round(f.cut));
  assert.deepEqual(cuts, [75, 101, 112, 500], "343 m/s, there and back in 4.6 m twice and three times, and once across 1.7");
  assert.ok(shell.filters[3].gain === -12 && shell.filters[0].gain > shell.filters[2].gain);
  const buzz = (id, revs, body = 1) => Object.entries(engineOf(id).mix({ revs, load: 1, body })).find(([k]) => k.startsWith("rattle"))?.[1];
  assert.ok(buzz("minibus", 2237) > 0.3 && buzz("minibus", 2700) === 0 && buzz("minibus", 2237, 0) === 0);
  assert.equal(buzz("thumper", 3000), undefined, "a helmet doesn't");
  // Without one all is as it was, and it says nothing of a shell.
  const bare = createEngine({ ...ENGINES.minibus, body: null }); bare.work(Infinity);
  assert.equal(bare.voice().shell, undefined);
  const a = bare.mix({ revs: 2237, load: 0.7 }), b = engineOf("minibus").mix({ revs: 2237, load: 0.7 });
  for (const k in a) { assert.equal(a[k], b[k]); assert.deepEqual(bare.voice().parts[k].wave.samples, engineOf("minibus").voice().parts[k].wave.samples); }
  for (const [wrong, says] of /** @type {[any, RegExp][]} */ ([[{ size: 3 }, /no number called size/], [{ muffle: -3 }, /muffle of a body/], [{ rings: [{ hz: 5, loud: 3 }] }, /hz of a ring/]])) assert.throws(() => createEngine({ body: wrong }), says);
  assert.deepEqual(createEngine({ body: {} }).numbers.body, { ...BODY });
});

for (const id of Object.keys(ENGINES)) test(`engine: ${id}: about as loud in its body as out of it, and never near the ceiling`, () => {
  const n = ENGINES[id], play = (revs, body) => {
    const dev = offline({ burst: 4 }), heard = soundEngine(createSound({ context: () => dev, rest: 0 }).wake(), engineOf(id), { hunt: 0, body }), out = new Float32Array(24000);
    for (let i = 0; i < out.length; i = dev.render(out, i)) heard.update({ revs, load: 1 }, 0.04);
    let bass = 0, sum = 0, most = 0; for (let i = 0; i < out.length; i++) { bass += (out[i] - bass) * 0.0117; if (i > 8000) { sum += (out[i] - 0.7 * bass) ** 2; most = Math.max(most, Math.abs(out[i])); } }
    return { loud: 10 * Math.log10(sum), most };
  };
  let all = 0;
  for (const share of [0.1, 0.3, 0.5, 0.7, 0.9]) { const revs = n.idle + share * (n.limit - n.idle), out = play(revs, 0), inside = play(revs, 1), d = inside.loud - out.loud; all += d / 5; assert.ok(Math.abs(d) < 5 && inside.most < 0.75, `${revs}: ${d} dB, ${inside.most}`); }
  assert.ok(Math.abs(all) < 1.6, `${all} dB`);
});

// ---- livelier

/** How much a loop is like itself, `ways` rounds on, from `lo` Hz up: 1 is the same again. */
function likeness(loop, hz, ways) {
  const { samples: a, rate, freq } = loop, k = 1 - Math.exp(-2 * Math.PI * hz / rate), b = new Float32Array(a.length), n = a.length; let y = 0, z = 0, same = 0, all = 0;
  for (let i = -3000; i < n; i++) { const v = a[(i + n) % n]; y += (v - y) * k; z += (v - y - z) * k; if (i >= 0) b[i] = v - y - z; }
  const far = Math.round(ways * rate / freq);
  for (let i = 0; i < n; i++) { same += b[i] * b[(i + far) % n]; all += b[i] ** 2; }
  return same / all;
}
const createEngineOf = (more) => { const e = createEngine({ ...ENGINES.muscle, ...LIVELIER.muscle, ...more }); e.work(Infinity); return e; };
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test("engine: livelier, no bang is like the last: a V8 at rest is as new each time, over 500 Hz, as recorded ones are", () => {
  const at = { revs: 780, load: 0 }, old = mean([1, 2, 3].map((k) => likeness(renderEngine(ENGINES.muscle, at), 500, k))), now = mean([1, 2, 3].map((k) => likeness(renderEngine(fuller.muscle, at), 500, k)));
  assert.ok(old > 0.5, `${old}`); assert.ok(now < 0.45, `${now}: recorded V8s have 0.15 to 0.28`);
  // And it has weight: at rest far less of it lies over 1,000 Hz, pulling the bangs stand over the hiss.
  for (const [at, least] of [[{ revs: 780, load: 0 }, 1.2], [{ revs: 2500, load: 1 }, 1.4]]) { const a = renderEngine(ENGINES.muscle, at), b = renderEngine(fuller.muscle, at); assert.ok(above(a.samples, 22050, 1000) > least * above(b.samples, 22050, 1000), `${above(a.samples, 22050, 1000)}, ${above(b.samples, 22050, 1000)}`); }
});

test("engine: the numbers that make it livelier are off unless you say, and the first ones are as they were", () => {
  for (const k of ["lively", "weight", "air", "crackle"]) assert.equal(ENGINE[k], 0);
  for (const e of Object.values(ENGINES)) for (const k of ["lively", "weight", "air", "crackle"]) assert.equal(e[k], undefined);
  const { parts } = engineOf("muscle").voice();
  for (const [k, p] of Object.entries(parts)) assert.ok(!p.once && !(p.wave.turns > 1) && !k.startsWith("in"), k);
  assert.deepEqual(engineOf("muscle").pops({ revs: 4000, load: 0 }), []);
  assert.deepEqual(Object.keys(LIVELIER).sort(), Object.keys(ENGINES).sort());
});

/** The pops of `runs` goes at a road of `[seconds, revs, load]` corners, each after `rest` seconds at rest: `[moment, pop]`, and what `pipe.why` said. */
function along(e, road, { runs = 20, dt = 1 / 60, rest = 8, more = {} } = {}) {
  const list = [], why = new Set(), { idle } = e.numbers;
  for (let run = 0; run < runs; run++) {
    for (let t = 0; t < rest; t += dt) { const n = e.pops({ revs: idle, load: 0, ...more }, dt).length; if (t > 1.5) assert.equal(n, 0, "none at rest"); }
    for (let t = 0; t < road.at(-1)[0]; t += dt) {
      const k = Math.max(0, road.findIndex((c) => c[0] > t) - 1), [a, b] = [road[k], road[k + 1]], m = (t - a[0]) / (b[0] - a[0]);
      for (const p of e.pops({ revs: a[1] + (b[1] - a[1]) * m, load: a[2] + (b[2] - a[2]) * m, ...more }, dt)) list.push([t, { ...p }]);
      why.add(e.pipe.why);
    }
  }
  return { list, why, each: list.length / runs };
}
const HARD = [[0, 1500, 1], [4, 5200, 1], [4.04, 5150, 0], [7, 1300, 0]];

test("engine: petrol pops in the pipe after a hard pull, one by one, never the same twice, and not for ever", () => {
  const e = fullOf("muscle"), { list, why, each } = along(e, HARD, { runs: 40 });
  assert.ok(each > 2.5 && each < 9, `${each} at each lift of the foot`);
  assert.ok(list.every(([t]) => t >= 4), "none while it pulls"); assert.ok(list.filter(([t]) => t < 5).length > list.length / 2, "most of them soon"); assert.ok(list.filter(([t]) => t > 6.2).length < 0.1 * list.length, "hardly any at the end");
  assert.equal(new Set(list.map(([, p]) => p.vol)).size, list.length);
  for (const [, p] of list) assert.ok(p.vol > 0.3 && p.vol <= 1.4 && p.pitch > 0.7 && p.pitch < 1.5 && p.wait >= 0 && p.wait < 0.02 && e.voice().parts[p.name].once);
  assert.deepEqual([...why].sort(), ["dry", "pop", "pulls", "soon"]);
});

test("engine: without the cause it doesn't pop, and says what's missing", () => {
  const e = fullOf("muscle"), quiet = (road, says, engine = e, opts = {}) => { const { list, why } = along(engine, road, opts); assert.equal(list.length, 0, says); assert.ok(why.has(says), `${says}: ${[...why]}`); };
  quiet([[0, 650, 0], [1, 650, 0]], "rest");
  quiet([[0, 700, 1], [0.45, 3800, 1], [0.49, 3700, 0], [2, 1500, 0]], "cold");                                     // one press on the petrol
  quiet([[0, 2000, 0.25], [6, 2600, 0.25], [6.04, 2600, 0], [8, 1500, 0]], "cold");                                 // an easy pace
  quiet([[0, 5000, 0.3], [6, 5000, 0.3]], "pulls");
  quiet(HARD, "clean", createEngineOf({ crackle: 0 })); quiet(HARD, "diesel", createEngineOf({ fuel: "diesel", squeeze: 18 }));
  quiet(HARD, "off", e, { more: { burning: false } });
  // Its petrol is cut a moment after the foot is off: what got through by then may still burn, and that's the end of it.
  const { list, why } = along(createEngineOf({ cut: 1500 }), HARD); assert.ok(why.has("cut") && list.length && list.every(([t]) => t < 5), `${list.map(([t]) => t.toFixed(2))}`);
  for (const k of ["minibus", "hatch", "pickup"]) assert.equal(along(fullOf(k), HARD, { runs: 5 }).list.length, 0, k);
});

test("engine: the hotter the pipe and the more petrol in it, the more and the louder it pops, at any frame rate", () => {
  const e = fullOf("muscle"), sum = (r) => r.list.reduce((a, [, p]) => a + p.vol, 0);
  const short = along(e, [[0, 3500, 1], [1.2, 4800, 1], [1.24, 4750, 0], [4.2, 1300, 0]], { runs: 60 }), long = along(e, [[0, 3500, 1], [6, 4800, 1], [6.04, 4750, 0], [9, 1300, 0]], { runs: 60 });
  assert.ok(long.each > 1.3 * short.each && sum(long) > sum(short), `${long.each}, ${short.each}`);
  const half = along(e, [[0, 3500, 0.6], [6, 4800, 0.6], [6.04, 4750, 0], [9, 1300, 0]], { runs: 60 }); assert.ok(half.each < 0.8 * long.each, `${half.each}, ${long.each}`);
  const slow = along(e, HARD, { runs: 80, dt: 1 / 20 }).each, fast = along(e, HARD, { runs: 80, dt: 1 / 120 }).each; assert.ok(Math.abs(slow / fast - 1) < 0.25, `${slow}, ${fast}`);
  // Its numbers are the game's: a pipe that lights at nothing pops after one press on the petrol, one that never gets hot doesn't at all.
  assert.ok(along(createEngineOf({ afterfire: { lights: 100, sure: 200 } }), [[0, 700, 1], [0.45, 3800, 1], [0.49, 3700, 0], [2, 1500, 0]]).list.length > 5);
  assert.equal(along(createEngineOf({ afterfire: { hot: 340 } }), HARD).list.length, 0);
  assert.throws(() => createEngineOf({ afterfire: { heat: 3 } }), /afterfire has no number called heat/); assert.throws(() => createEngineOf({ afterfire: { sure: 300 } }), /sure above/);
});

test("engine: a pop has a crack and a body, little ones snap and big ones boom, and it's over soon", () => {
  const pops = Object.entries(fullOf("muscle").voice().parts).filter(([, p]) => p.once).map(([, p]) => p.wave.samples); assert.equal(pops.length, 5);
  for (const a of pops) {
    const top = above(a, 22050, 2000); assert.ok(top > 0.1 && top < 0.45, `${top} of it over 2,000 Hz: not dull, not a click`);
    assert.ok(rms(a.subarray(2205, 4410)) < 0.1 * rms(a.subarray(0, 1100)) && a.every((v) => Math.abs(v) <= 1) && Math.abs(a[0]) < 0.05 && Math.abs(a.at(-1)) < 0.001);
  }
  assert.ok(above(pops[4], 22050, 400) < 0.85 * above(pops[0], 22050, 400), `${above(pops[4], 22050, 400)}, ${above(pops[0], 22050, 400)}`);
});

test("engine: a pop is heard where it belongs, and the foot going down gives it a push", () => {
  const sound = listener(), heard = soundEngine(sound, fullOf("muscle")), run = (sec, state) => { for (let t = 0; t < sec; t += 1 / 60) heard.update(state, 1 / 60); return sound.log.sets.at(-1).volume; };
  run(0.5, { revs: 3000, load: 0 }); assert.equal(sound.log.hits.length, 0, "nothing to burn yet");
  const first = run(0.15, { revs: 3000, load: 1 }), later = run(3, { revs: 3000, load: 1 }); assert.ok(first > 1.15 * later, `${first}, ${later}`);
  for (let i = 0; i < 8; i++) { run(1, { revs: 4800, load: 1 }); run(1, { revs: 4500, load: 0 }); }
  assert.ok(sound.log.hits.length > 5 && sound.log.hits.every((k) => /^pop/.test(k)));
  assert.ok(sound.log.sets.every((s) => !Object.keys(s.parts).some((k) => /^pop/.test(k))), "they aren't turned up and down as loops are");
  // And without them, at a word: the engine goes on as it was.
  const n = sound.log.hits.length; heard.set({ pops: 0 }); for (let i = 0; i < 4; i++) { run(2, { revs: 4800, load: 1 }); run(1, { revs: 4500, load: 0 }); } assert.equal(sound.log.hits.length, n);
  assert.equal(ENGINE_RULES.pops, 1); assert.equal(ENGINE_RULES.kick, null); assert.equal(heard.set({ kick: 0 }).rules.kick, 0);
});

test("engine: inside, the exhaust comes from behind and the engine from close by, with loops of their own and no more of them at a time", () => {
  const e = fullOf("minibus"), on = (state) => Object.entries(e.mix(state)).filter(([k, v]) => v > 0.02 && !k.startsWith("rattle")).map(([k]) => k.replace(/\d+/, "")).filter((k, i, a) => a.indexOf(k) === i).sort().join();
  assert.equal(on({ revs: 2600, load: 1, body: 1 }), "inpull"); assert.equal(on({ revs: 2600, load: 1 }), "pull"); assert.equal(on({ revs: 2600, load: 0, body: 1 }), "inroll"); assert.equal(on({ revs: 300, burning: false, body: 1 }), "indead");
  // Off, it's the same as with a body that has no seat in it.
  const { exhaust, behind, engine, ...plain } = fuller.minibus.body, bare = createEngine({ ...fuller.minibus, body: plain }); bare.work(Infinity);
  assert.deepEqual([exhaust, behind, engine], [0.5, 3.5, 1.8]);
  for (const [k, p] of Object.entries(bare.voice().parts)) assert.deepEqual(e.voice().parts[k].wave.samples, p.wave.samples, k);
  assert.equal(Object.keys(bare.voice().parts).some((k) => k.startsWith("in")), false);
  assert.throws(() => createEngine({ body: { behind: -1 } }), /behind of a body/);
});

// ---- how the revs go

const turn = (t, sec, state) => { const out = []; for (let i = 0; i < sec * 60; i++) out.push({ ...t.update(state, 1 / 60) }); return out; };

test("revs: from the starter to rest, up and down again, for every engine", () => {
  for (const [id, n] of Object.entries(ENGINES)) {
    const t = createRevs(n);
    assert.equal(turn(t, 0.2, {}).at(-1).burning, false, "nothing starts by itself");
    const start = turn(t, 1.2, { starter: true }); assert.ok(start.some((s) => !s.burning && s.revs > 0.1 * n.idle) && start.at(-1).burning, id);
    const rest = turn(t, 6, {}); assert.ok(Math.abs(rest.at(-1).revs / n.idle - 1) < 0.03 && rest.every((s) => s.burning), `${id} rests at ${rest.at(-1).revs}, not ${n.idle}`);
    assert.ok(rest.at(-1).load < 0.05);
    const up = turn(t, 2, { foot: 1 }); assert.ok(up.some((s) => s.revs >= n.limit) && up.every((s) => s.revs < n.limit * 1.06), `${id} ${Math.max(...up.map((s) => s.revs))}`); assert.ok(up[20].load > 0.7);
    const down = turn(t, 6, {}); assert.ok(down.at(-1).burning && Math.min(...down.map((s) => s.revs)) > 0.75 * n.idle, `${id} doesn't stall`);
    assert.ok(Math.abs(down.at(-1).revs / n.idle - 1) < 0.05);
    const off = turn(t, 6, { burning: false }); assert.equal(off.at(-1).revs, 0); assert.ok(!off[0].burning && off.at(-1).load === 0);
  }
});

test("revs: they don't fall in a straight line: quickest from high up, and a light engine quicker than a heavy one", () => {
  const fall = (n) => { const t = createRevs({ ...n, hang: null }); t.revs = n.limit * 0.95; t.update({ foot: 0.1, revs: n.limit * 0.95 }, 1 / 60); return turn(t, 6, {}).map((s) => s.revs); };
  const van = fall(ENGINES.minibus), small = fall(ENGINES.hatch), gone = (l, a, b) => l.findIndex((r) => r < b) - l.findIndex((r) => r < a);
  assert.ok(gone(van, 2500, 1500) > 1.3 * gone(van, 5000, 4000), `${gone(van, 5000, 4000)} frames from 5,000 to 4,000, ${gone(van, 2500, 1500)} from 2,500 to 1,500`);
  assert.ok(gone(small, 5000, 1500) < 0.85 * gone(van, 5000, 1500));
  assert.ok(createRevs({ inertia: 0.5 }).inertia === 0.5 && createRevs({ bore: 100 }).inertia > createRevs({}).inertia);
});

test("revs: the hang holds them for a moment, lets go gently, and can be changed or left out while it turns", () => {
  const t = createRevs(ENGINES.minibus), after = (hang) => { t.hang = hang; t.revs = 4000; turn(t, 0.2, { foot: 0.1, revs: 4000 }); return turn(t, 4, {}); };
  const none = after(null), some = after({ much: 0.85, hold: 0.2, close: 0.5 }), all = after({ much: 1, hold: 1, close: 0.5 });
  assert.ok(none[12].revs < 3850 && some[12].revs > 3880 && Math.abs(all[50].revs - 4000) < 160, `${none[12].revs} ${some[12].revs} ${all[50].revs}`);
  assert.ok(some[5].hanging === 1 && none.every((s) => !s.hanging) && some.at(-1).hanging === 0);
  assert.ok(none.findIndex((s) => s.revs < 1200) < some.findIndex((s) => s.revs < 1200));
  // Once it's gone it's gone: the next one needs the foot. And none at rest.
  assert.ok(turn(t, 1, {}).every((s) => !s.hanging)); turn(t, 0.05, { foot: 0.1 }); assert.ok(turn(t, 1, {}).every((s) => !s.hanging));
  t.hang = null; assert.equal(t.hang, null); t.hang = { hold: 1 }; assert.deepEqual(t.hang, { ...HANG, hold: 1 }); t.hang = { much: 0.5 }; assert.deepEqual(t.hang, { ...HANG, hold: 1, much: 0.5 });
  assert.throws(() => { t.hang = { hold: -1 }; }, /hold of hang/); assert.throws(() => createRevs({ inertia: 0 }), /inertia/);
});

test("revs: with the clutch out the wheels say, it brakes with the foot off, and stalls when they drag it down", () => {
  const t = createRevs(ENGINES.minibus);
  t.revs = 750; turn(t, 1, {});
  const pull = turn(t, 0.5, { foot: 1, revs: 3000 }).at(-1); assert.ok(pull.revs === 3000 && Math.abs(pull.torque - t.pull(3000)) < 8 && pull.torque > 200, `${pull.torque}, ${t.pull(3000)}`);
  const roll = turn(t, 2, { revs: 3000 }).at(-1); assert.ok(roll.torque < -30 && roll.load === 0 && roll.burning);
  assert.ok(Math.abs(t.pull(3000, 0) - roll.torque) < 3);
  // A clutch that slips holds it back.
  turn(t, 0.5, { foot: 0.3, revs: 2000 }); const free = turn(t, 0.3, { foot: 0.3 }).at(-1).revs; turn(t, 0.5, { foot: 0.3, revs: 2000 }); assert.ok(turn(t, 0.3, { foot: 0.3, drag: 60 }).at(-1).revs < free - 200);
  turn(t, 0.1, { revs: 150 }); const dead = turn(t, 1, {}); assert.ok(!dead.at(-1).burning && dead.at(-1).revs === 0);
  // One long frame is as several short ones, near enough.
  const a = createRevs(ENGINES.hatch), b = createRevs(ENGINES.hatch); a.revs = b.revs = 5000; for (let i = 0; i < 60; i++) a.update({}, 1 / 60); for (let i = 0; i < 6; i++) b.update({}, 1 / 6);
  assert.ok(Math.abs(a.revs - b.revs) < 40, `${a.revs}, ${b.revs}`);
});

test("engine: a slip in its numbers is said at once", () => {
  for (const [numbers, says] of [[{ cilinders: 4 }, /no number called cilinders/], [{ cylinders: 2.5 }, /whole number/], [{ order: [1, 2, 2, 3] }, /once/], [{ gaps: [100, 100, 100, 100] }, /720/], [{ fuel: "coal" }, /petrol or diesel/], [{ exhaust: [] }, /at least one/], [{ exhaust: [{ long: 1 }] }, /wide/], [{ wear: 2 }, /wear/], [{ rollLoud: 0.8 }, /two numbers/], [{ rollLoud: [1, 3] }, /rollLoud/], [{ limit: 700 }, /above idle/], [{ banks: [[1, 2], [2, 3]] }, /each cylinder once/]]) assert.throws(() => createEngine(numbers), says);
  assert.throws(() => renderEngine({}, { revs: NaN }), /revs/);
  assert.ok(Object.isFrozen(ENGINE) && Object.isFrozen(ENGINES.minibus));
});

test("engine: the kinds the guide names are engines too, and extremes don't break it", () => {
  const kinds = { three: { cylinders: 3, order: [1, 3, 2] }, six: { ...ENGINES.minibus, cylinders: 6, order: [1, 5, 3, 6, 2, 4], bore: 88, stroke: 82, limit: 6400, runners: [0.4, 0.36, 0.33, 0.33, 0.36, 0.4] }, twin: { cylinders: 2, gaps: [270, 450] }, flat: { ...ENGINES.muscle, order: [1, 2, 3, 4, 5, 6, 7, 8] }, tuned: { ...ENGINES.minibus, limit: 5700, boost: 0.4 }, moped: { cylinders: 1, bore: 39, stroke: 41, valves: 2, idle: 1700, limit: 9000 }, ship: { cylinders: 6, bore: 320, stroke: 400, fuel: "diesel", squeeze: 14, idle: 250, limit: 800, intake: [{ long: 1, wide: 200 }], exhaust: [{ long: 9, wide: 400 }], whine: [] }, worn: { ...ENGINES.minibus, wear: 1, pops: 1 }, bare: { exhaust: [{ long: 0.4, wide: 45 }] } };
  for (const [name, numbers] of Object.entries(kinds)) {
    const e = { ...ENGINE, ...numbers };
    for (const at of [{ revs: e.idle, load: 0 }, { revs: e.limit, load: 1 }, { revs: e.limit * 0.7, load: 0 }, { revs: 60, load: 0, burning: false }]) { const { samples, loud } = renderEngine(numbers, at); assert.ok(loud > 0 && rms(samples) > 0.05 && samples.every((v) => Math.abs(v) < 1), `${name} at ${at.revs}`); }
    const { torque } = enginePull(numbers, e.limit * 0.6), litres = Math.PI / 4 * e.bore ** 2 * e.stroke * e.cylinders / 1e6;
    assert.ok(torque / litres > 35 && torque / litres < 220, `${name}: ${torque / litres} Nm a litre`);
  }
  assert.ok(order(renderEngine(kinds.three, { revs: 1200, load: 0.3 }), 1.5) > 2 * order(renderEngine(kinds.three, { revs: 1200, load: 0.3 }), 2));
});

// ---- on a player that writes down what it's told

function listener() {
  const log = { played: [], sets: [], hits: [], stopped: 0, voices: 0 };
  return { log, names: Object.keys(ENGINE_SOUNDS), play(name, o) { log.played.push(name); assert.ok(o.volume <= 1); return true; }, voice(what) { log.voices++; log.what = what; return { set(v) { log.sets.push(JSON.parse(JSON.stringify(v))); }, hit(name) { log.hits.push(name); return true; }, stop() { log.stopped++; } }; } };
}
const quick = () => { const e = createEngine({ ...ENGINES.thumper, limit: 5000 }); e.work(Infinity); return e; };

test("engine: soundEngine makes the loops first, silent, and then follows the engine from the starter to a stall", () => {
  const sound = listener(), e = createEngine({ ...ENGINES.thumper, limit: 5000 }), heard = soundEngine(sound, e, { work: 3 });
  let frames = 0;
  while (!heard.ready) { heard.update({ revs: 0, burning: false }); frames++; }
  assert.ok(frames > 5 && sound.log.sets.every((s) => s.volume === 0));
  const run = (sec, state) => { for (let t = 0; t < sec; t += 1 / 60) heard.update(state, 1 / 60); return sound.log.sets.at(-1); };
  run(0.1, { revs: 0, burning: false });
  assert.equal(sound.log.sets.at(-1).volume, 0);
  const turning = run(0.4, { revs: 450, burning: false, starter: true });
  assert.ok(turning.volume > 0.1 && Math.abs(turning.freq - 450 / 120) < 1e-9);
  run(0.1, { revs: 900, burning: true });
  const rest = run(0.5, { revs: 1500 }), flat = run(0.5, { revs: 4800, load: 1 });
  assert.ok(flat.volume > rest.volume);
  assert.ok(Math.abs(rest.freq - 1500 / 120) > 0 && Math.abs(rest.freq / (1500 / 120) - 1) < 0.03, "at rest it wanders a little");
  assert.equal(flat.freq, 4800 / 120);
  run(0.1, { revs: 1000, burning: false }); run(0.2, { revs: 60, burning: false }); run(0.1, { revs: 0, burning: false });
  assert.equal(sound.log.sets.at(-1).volume, 0);
  assert.deepEqual(sound.log.played, ["engineClick", "engineCatch", "engineCough", "engineShudder"]);
  assert.equal(sound.log.voices, 1);
  heard.stop(); heard.update({ revs: 1500 });
  assert.equal(sound.log.stopped, 1);
});

test("engine: at the limit the petrol comes and goes, unless the game's own limiter does it", () => {
  for (const [stutter, turns] of [[13, true], [0, false]]) {
    const sound = listener(), heard = soundEngine(sound, quick(), { stutter });
    for (let i = 0; i < 60; i++) heard.update({ revs: 5000, load: 1 });
    const pulls = sound.log.sets.slice(20).map((s) => Object.entries(s.parts).some(([k, p]) => k.startsWith("pull") && p.vol > 0.1)), goes = pulls.filter((v, i) => i && v !== pulls[i - 1]).length;
    assert.ok(turns ? goes > 8 : goes === 0, `${goes}`);
  }
  assert.throws(() => soundEngine(listener(), quick(), { volume: -1 }), /volume/);
  assert.equal(ENGINE_RULES.stutter, 13);
});

test("engine: a turbo whistles as it spins up, and later than the foot", () => {
  const e = createEngine({ ...ENGINES.pickup, limit: 2400 }); e.work(Infinity);
  const sound = listener(), heard = soundEngine(sound, e), whistle = () => sound.log.sets.at(-1).parts.whistle;
  for (let i = 0; i < 6; i++) heard.update({ revs: 2300, load: 1 });
  const soon = whistle().vol; for (let i = 0; i < 180; i++) heard.update({ revs: 2300, load: 1 });
  assert.ok(whistle().vol > 5 * soon && whistle().freq > 6000);
  assert.ok(!("whistle" in engineOf("minibus").voice().parts));
});

test("engine: it goes into fried-sound as it is, and its one-offs are sounds like any other", () => {
  const sound = createSound({ sounds: { ...ENGINE_SOUNDS } }), heard = soundEngine(sound, quick());      // (no sound device in Node: every call does nothing)
  heard.update({ revs: 1500, load: 0.4 }).update({ revs: 0, burning: false });
  heard.stop();
  for (const s of Object.values(ENGINE_SOUNDS)) assert.ok(renderSound(s).length > 500);
});

test("engine: it needs no other module, and none knows of it", () => {
  assert.ok(!/^import /m.test(readFileSync(new URL("../addons/fried-engine.js", import.meta.url), "utf8")));
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.startsWith("fried-") && f.endsWith(".js") && f !== "fried-engine.js").map((f) => "../addons/" + f)]) assert.ok(!/from "[^"]*fried-engine/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
});

// ---- the page (examples/engines), run whole on a canvas that isn't there

function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), app = createApp({ canvas, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make }, make: makeOf, ...options });
  const mouse = createMouse(app.ptr.props, { target: canvas, type: "touch" });
  let ms = 0;
  const run = (s) => { for (let i = 0; i < s * 60; i++) app.loop.tick((ms += 1000 / 60)); };
  const px = (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.grid.cols, r.top + ((y + 0.5) * r.height) / app.grid.rows]; };
  // (a button's name is the last place it stands: what is said above may hold the word too)
  const press = (name) => { let p = null; for (let k = 0, q; (q = findText(app.grid, name, k)); k++) p = q; assert.ok(p, `"${name}" is on the screen:\n${gridText(app.grid)}`); mouse.click(px(p.x + 1, p.y)); run(0.1); };
  return { app, canvas, run, press, mouse, px, text: () => gridText(app.grid) };
}

test("engine page: the old sound and the new at one press, without a stop, and it runs on as it was", () => {
  const { app, press, run, text } = page(390, 844);
  press("start"); run(3);
  const was = app.heard, revs = app.now.revs; press("new sound"); assert.ok(app.old && text().includes("old sound") && app.heard !== was && app.heard.ready && app.now.burning); assert.ok(Math.abs(app.now.revs - revs) < 60);
  assert.equal(app.engine, engineOf("minibus")); press("old sound"); assert.ok(!app.old && app.engine === fullOf("minibus"));
  press("hang on"); assert.ok(!app.hang && text().includes("hang off")); press("muscle"); assert.ok(!app.hang, "a V8 of its day has none"); press("hang off"); assert.ok(app.hang); press("minibus"); assert.ok(app.hang);
});

test("engine page: it says why the V8 pops or doesn't, and pops go off and on at a press", () => {
  for (const [w, h] of [[280, 600], [390, 844], [800, 360]]) {
    const { app, press, run, text } = page(w, h, { cars: [CARS[1], CARS[3]] }), has = (words) => text().replace(/\s+/g, " ").includes(words);
    press("start"); run(3); assert.ok(has("no pops: at rest"));
    press("lift"); run(1); assert.ok(has("no pops: all the petrol burns in the cylinders"));
    let seen = 0; for (let i = 0; i < 14; i++) { press("lift"); for (let t = 0; t < 7.5; t += 0.2) { run(0.2); if (has("POP: a cylinder didn't fire, its petrol burns in the hot pipe")) { seen++; assert.ok(!app.now.foot); } } if (seen > 4) break; }
    assert.ok(seen > 4, `${w}: ${seen}`); assert.ok(app.script === null || app.now.revs);
    press("pops"); assert.equal(app.pops, false); assert.equal(app.heard.rules.pops, 0);
    press("lift"); let hush = 0; for (let t = 0; t < 7.5; t += 0.2) { run(0.2); assert.ok(!has("POP:")); if (has("pops are switched off")) hush++; } assert.ok(hush > 0);
    press("pops"); assert.ok(app.pops); press("pickup"); run(1); assert.ok(has("a diesel gets no fuel")); press("muscle");
    press("new"); assert.ok(app.old && has("the old pops: part of the sound itself")); assert.equal(app.heard.rules.pops, 1);
  }
});

test("engine page: a drive goes up through three gears, the revs falling at each change", () => {
  for (const id of ["minibus", "thumper"]) {
    const n = ENGINES[id], t = createRevs(n), drive = createDrive(t, n), revs = []; t.revs = n.idle; let s, sec = 0;
    while ((s = drive(1 / 60))) { revs.push(t.update({ ...s }, 1 / 60).revs); sec += 1 / 60; assert.ok(sec < 40); }
    let drops = 0; for (let i = 20, high = 0; i < revs.length; i++) { high = Math.max(high, revs[i]); if (revs[i] < 0.75 * high) { drops++; high = revs[i]; } }
    assert.ok(drops >= 3 && sec > 5, `${id}: ${drops} drops in ${sec} s`); assert.ok(revs.every((r) => r > 0.7 * n.idle && r < 1.05 * n.limit));
    for (let i = 1; i < revs.length; i++) assert.ok(Math.abs(revs[i] - revs[i - 1]) < 0.09 * n.limit, `${id}: a jump at ${i}`);
  }
});

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360]]) test(`engine page at ${w} x ${h}: start, sweep, shift, blip, stall, every engine, and all of it fits`, () => {
  const { app, canvas, run, press, mouse, px, text } = page(w, h);
  run(0.3);
  assert.ok(parseFloat(canvas.style.width) <= w && parseFloat(canvas.style.height) <= h, "nothing wider or taller than the screen");
  assert.ok((3 * parseFloat(canvas.style.height)) / app.grid.rows >= 40, "a finger finds the buttons");
  assert.ok(text().includes("Press start"));
  press("sweep"); assert.equal(app.script, null, "a dead one can only be started");
  press("start"); assert.ok(text().includes("starter")); run(3);
  const n = app.engine.numbers; const near = (a, b) => Math.abs(a / b - 1) < 0.12; assert.ok(near(app.now.revs, n.idle)); assert.ok(text().includes("at rest"));
  // The petrol is a pedal: the revs climb while a finger is on it, and fall by themselves once it's gone.
  const row = (word) => { for (let k = 0, p; (p = findText(app.grid, word, k)); k++) if (p.y > 5) return p; }, revs = row("revs"), petrol = row("petrol"), far = w >= 800 ? 20 : app.grid.cols - 8;
  mouse.down(0, px(petrol.x + far, petrol.y + 1)); run(0.8); assert.ok(app.now.foot > 0.4 && app.now.revs > 2 * n.idle, `${app.now.foot} ${app.now.revs}`); mouse.up(0); run(0.1); assert.equal(app.now.foot, 0); assert.ok(text().includes("still hang")); run(5); assert.ok(near(app.now.revs, n.idle));
  mouse.down(0, px(revs.x + far, revs.y + 1)); run(1.5); const there = app.now.revs; assert.ok(there > 3 * n.idle && there < n.limit && text().includes("pulling")); run(0.5); assert.equal(app.now.revs, there, "held where the finger is"); mouse.up(0); run(5); assert.ok(near(app.now.revs, n.idle));
  press("sweep"); run(7.4); assert.equal(app.now.revs, n.limit); assert.ok(text().includes("at its limit")); run(7); assert.ok(near(app.now.revs, n.idle));
  press("shift"); run(2.2); const rolling = app.now.revs; assert.equal(app.now.foot, 0); run(0.4); assert.ok(app.now.revs > 1.6 * rolling && app.now.foot === 0, "dragged up with the foot off"); assert.ok(text().includes("changing down")); run(7);
  press("body"); assert.equal(app.body, 1); assert.ok(w < 300 || text().includes("body on")); press("body"); assert.equal(app.body, 0); assert.ok(w < 300 || text().includes("body off"));
  press("drive"); run(1); assert.equal(app.script, "drive"); assert.ok(app.now.foot === 1);
  press("blip"); run(0.35); assert.ok(app.now.revs > 1.6 * n.idle); run(6);
  for (const c of CARS) { press(c.id); assert.equal(app.car, c.id); run(0.3); assert.ok(text().includes("#") || text().includes(":"), "its sound is drawn"); assert.ok(app.now.revs > 0.8 * app.engine.numbers.idle); }
  press("stall"); run(5); assert.equal(app.now.revs, 0); assert.ok(text().includes("Press start"));
  const top = findText(app.grid, "sound"); mouse.click(px(top.x + 1, top.y)); run(0.1); assert.equal(app.sound.on, false);
});
