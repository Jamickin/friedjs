// fried-instruments.js -- optional addon: instruments a ship's crew could have had by 1720, for a band of `fried-riff`.
//
//   import { createSound } from "./fried-sound.js";
//   import { createBand } from "./fried-riff.js";
//   import { hurdyGurdy, fiddle, ropeDrum, together } from "./fried-instruments.js";
//
//   const crew = together(hurdyGurdy(), fiddle(), ropeDrum());        // what isn't named here is never worked out
//   const sound = createSound({ voices: 24, sounds: crew.sounds });
//   const band = createBand(sound, { bpm: 104, layers: crew.layers, riffs: {
//     deck: { gurdy: "0... 3.5. 7... 5.3.", drone: "0", buzz: "x... x... x... x.x.", drum: "X..x ..x. X..x x.x." },
//   } });
//   sound.ready();                                                   // works them out in idle moments, before the first tap
//
// No recordings: each is worked out from how it makes its sound, a string that sticks and slips under a wheel or a bow, a plucked string, a column of
// air, two skins and a gut string. An instrument is plain data, `{ sounds, layers }`: sounds for `createSound`, layers for `createBand`. Change any of it.
//
// They are all in D: a line's 0 is a D on each of them, in the octave where it's at home. `up` moves one by so many half tones.
// They come smooth. `bits: 5, hold: 2` gives them the grain of an old console, like the other sounds of fried.

const RATE = 22050, TAU = Math.PI * 2, D3 = 146.832;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---- what they are made with

/** Numbers 0..1 that are the same each time for the same seed. */
function dice(seed) {
  let s = (Math.imul(seed, 1597334677) ^ 0x5bd1e995) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SINE = Float32Array.from({ length: 4097 }, (_, i) => Math.sin((TAU * i) / 4096));

/** White noise between two pitches, `n` samples that go round: the end of it goes on into its start. */
function hiss(n, low, high, seed) {
  const any = dice(seed), white = Float32Array.from({ length: n }, () => any() * 2 - 1), a = new Float32Array(n);
  const k = 1 - Math.exp((-TAU * high) / RATE), j = 1 - Math.exp((-TAU * low) / RATE);
  let x = 0, y = 0, under = 0, sum = 0;
  for (let i = -Math.min(n, 2000); i < n; i++) { const w = white[(i + n) % n]; x += k * (w - x); y += k * (x - y); under += j * (y - under); if (i >= 0) sum += (a[i] = y - under) ** 2; }
  const own = 1 / Math.sqrt(sum / n || 1);
  for (let i = 0; i < n; i++) a[i] *= own;
  return a;
}

/** What a wooden body or a bell makes of each pitch: `peaks` of [Hz, how much, how wide], over a floor. A table, a number for every 8 Hz. */
function bodyOf(peaks, floor, top) {
  return Float32Array.from({ length: Math.ceil(RATE / 16) + 2 }, (_, i) => {
    const hz = i * 8; let v = floor;
    for (const [at, much, wide] of peaks) v += much / (1 + ((hz - at) / wide) ** 2);
    return v / (1 + (hz / top) ** 4);
  });
}

/** The same loudness for all, then the grain if it's wanted: samples held, and in steps. */
function finish(a, { bits = 0, hold = 1 }, peak = 0.9) {
  let most = 0; for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i]));
  const k = peak / (most || 1), steps = bits ? 2 ** (bits - 1) : 0;
  for (let i = 0; i < a.length; i++) { const v = a[i - (i % hold)] * (i % hold ? 1 : k); a[i] = steps ? Math.round(v * steps) / steps : v; }
  return a;
}

/** How a lasting note is laid out: `first` samples of beginning, then a `round` that holds a whole number of turns. */
function laidOut(freq, { lead, lap }) { const turns = Math.round(freq * lap); return { first: Math.round(lead * RATE), round: Math.round((turns / freq) * RATE), turns }; }

/**
 * A note that lasts: a beginning, and a piece that goes round without a seam. A sum of whole multiples of its pitch, each as
 * loud as `source(k)` has it and as the `body` makes it at the very pitch it has just then: that's what a vibrato is heard by.
 * - `lead`: seconds until it goes round; `lap`: about how long a round is. `rise`: seconds until it's there.
 * - `strings`: how many sound together, each of them a whole turn a round off the last, so they beat slowly and still meet.
 * - `shake`: a vibrato, [times a second, how far as a share of the pitch]. `bend`: how far off the pitch it begins. `wobble`: how much its loudness goes up and down once a round.
 * - `air`: [how loud, from, to (Hz)], the noise of bow or breath. `tongue`: how much of that there is more of at the beginning.
 * - `bright(t)`: how many multiples are open at a moment, for what opens up as it gets louder.
 */
function lasting(freq, /** @type {any} */ { lead, lap, rise, strings = 1, shake = [0, 0], bend = 0, wobble = 0, air = [0, 500, 4000], tongue = 0, source, body, bright, seed = 1 }) {
  const { first, round, turns } = laidOut(freq, { lead, lap }), n = first + round, seconds = round / RATE;
  const hz = turns / seconds, shakes = Math.round(shake[0] * seconds) / seconds, any = dice(seed), out = new Float32Array(n + 1);
  const many = clamp(Math.floor(Math.min(9500, RATE * 0.45) / (hz * (1 + shake[1]))), 1, 44), loud = Float32Array.from({ length: many + 1 }, (_, k) => (k ? source(k) : 0));
  const noise = air[0] ? hiss(round, air[1], air[2], seed + 7) : null;
  for (let s = 0; s < strings; s++) {
    const own = hz + s / seconds, off = Float32Array.from({ length: many + 1 }, () => any()); let at = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / RATE, grown = clamp((t - 0.35 * lead) / (0.65 * lead), 0, 1);
      const now = own * (1 + shake[1] * grown * (shakes ? SINE[Math.floor((((i - first) / round) * shakes * seconds + 64) % 1 * 4096)] : 0) + (bend ? bend * Math.exp(-t / 0.03) : 0));
      const open = bright ? bright(t) : Infinity;
      let sum = 0;
      for (let k = 1; k <= many; k++) {
        const p = at * k + off[k], shut = k / open;
        sum += loud[k] * body[(now * k) >> 3] * SINE[((p - Math.floor(p)) * 4096) | 0] / (open < Infinity ? 1 + shut * shut * shut : 1);
      }
      out[i] += sum;
      at += now / RATE; if (at > 1) at -= 1;
    }
  }
  let power = 0; for (let i = first; i < n; i++) power += out[i] ** 2;
  const level = Math.sqrt(power / round);
  for (let i = 0; i <= n; i++) {
    const t = i / RATE, up = t < rise ? 0.5 - 0.5 * Math.cos((Math.PI * t) / rise) : 1;
    const breath = noise ? level * air[0] * (1 + tongue * Math.exp(-t / 0.025)) * noise[(i - first + 8 * round) % round] * Math.min(1, t / 0.004) : 0;
    out[i] = out[i] * up * (1 + wobble * Math.sin((TAU * (i - first)) / round)) + breath;
  }
  return out.slice(0, n);
}

/**
 * Several pitches of one instrument, so that none is bent further than a few half tones. Answers `sound`, which pitch is which sound (`{ 0: "fiddle 0", 6: "fiddle 6" }`),
 * and the `sounds`, each worked out by `make(freq, up, take)` when it's wanted.
 */
function pitches(name, list, freq, grain, make, /** @type {any} */ { note = null, ...more } = {}) {
  const sounds = {}, sound = {};
  for (const up of list) {
    const f = freq * 2 ** (up / 12), key = `${name} ${up}`, it = note && laidOut(f, note);
    sound[up] = key;
    sounds[key] = { rate: RATE, ...more, ...(it ? { sustain: [it.first / RATE, (it.first + it.round) / RATE] } : {}), samples: (take) => finish(make(f, up, take), grain) };
  }
  return { sounds, sound };
}
const grainOf = ({ bits = 0, hold = 1 }) => {
  if (!(Number.isInteger(bits) && bits >= 0 && bits <= 16)) throw new Error(`fried-instruments: bits is a whole number from 1 to 16, or 0 for smooth (got ${bits})`);
  if (!(Number.isInteger(hold) && hold >= 1 && hold <= 16)) throw new Error(`fried-instruments: hold is a whole number from 1 to 16 (got ${hold})`);
  return { bits, hold };
};
const tuned = (up) => { if (!(Number.isFinite(up) && Math.abs(up) <= 24)) throw new Error(`fried-instruments: up is half tones, -24 to 24 (got ${up})`); return 2 ** (up / 12); };

/** Instruments as one band: all their sounds and all their layers. Two that go by the same name are an error: give one of them another `name`. */
export function together(...players) {
  const all = { sounds: {}, layers: {} };
  for (const p of players) for (const what of /** @type {const} */ (["sounds", "layers"])) for (const [name, v] of Object.entries(p?.[what] ?? {})) {
    if (name in all[what]) throw new Error(`fried-instruments: two of them are called "${name}"; give one another name: fiddle({ name: "second" })`);
    all[what][name] = v;
  }
  return all;
}

// ---- bowed, or rubbed by a wheel: a string that sticks, is taken along, and slips. That is a saw's shape, every multiple there

const GURDY_BODY = bodyOf([[330, 0.5, 120], [760, 1, 190], [1350, 1.7, 300], [2400, 2.6, 520], [3600, 2, 700]], 0.2, 6500);
/**
 * A hurdy gurdy, three layers:
 * - `gurdy`, the tune: two strings against one wheel, which slides from note to note and never stops for breath. Notes from 0 to about `o`.
 * - `drone`, the strings that sound on underneath: a D, the one below it and the fifth. It holds until its line says otherwise, and swells as the wheel goes round (`turn` beats a turn).
 * - `buzz`, the loose bridge that rattles when the wheel is jerked: `x`, and `X` for a hard one. It's what makes a dance of it.
 */
export function hurdyGurdy(/** @type {any} */ { name = "gurdy", drone = "drone", buzz = "buzz", up = 0, vol = 0.16, pan = -0.15, slide = 0.07, swell = 0.16, turn = 2, ...rest } = {}) {
  const grain = grainOf(rest), D = D3 * tuned(up), note = { lead: 0.12, lap: 1.3 }, source = (k) => 1 / k ** 0.85;
  const tune = pitches(name, [0, 6, 12, 18], 2 * D, grain, (f, at) => lasting(f, { ...note, rise: 0.014, strings: 2, wobble: 0.05, air: [0.05, 1200, 5000], tongue: 5, source, body: GURDY_BODY, seed: 11 + at }), { soft: 0.02, note });
  // (110 turns of the lowest string: the octave and a pure fifth come round with it, so all three go round without a seam.)
  const strings = () => {
    const lap = 220 / D, own = { lead: 0.02, lap, rise: 0.001, air: [0.03, 900, 4000], source, body: GURDY_BODY }, { first, round } = laidOut(D, own), a = new Float32Array(round);
    for (const [f, much, seed] of [[D / 2, 0.8, 3], [D, 1, 4], [1.5 * D, 0.55, 5]]) { const one = lasting(f, { ...own, seed, strings: f === D ? 2 : 1 }); for (let i = 0; i < round; i++) a[i] += much * one[first + i]; }
    return finish(a, grain);
  };
  return {
    sounds: {
      ...tune.sounds,
      [drone]: { rate: RATE, loop: true, samples: strings },
      [buzz]: { rate: RATE, takes: 3, samples: (take) => finish(rattle(2 * D, take), grain) },
    },
    layers: {
      [name]: { sound: tune.sound, vol, pan, one: true, slide, from: 0.06 },
      [drone]: { sound: drone, vol: vol * 0.42, pan, lasts: true, swell, turn },
      [buzz]: { sound: buzz, vol: vol * 0.6, pan },
    },
  };
}
/** The bridge that lifts off and knocks back, once a turn of its string: short knocks of high noise, and the string itself through them. */
function rattle(freq, take) {
  const n = Math.round(0.19 * RATE), a = new Float32Array(n), any = dice(71 + take), air = hiss(n, 1400, 6000, 72 + take);
  let at = 0, much = 1, ring = 0, was = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, loud = Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.06 - 0.01 * take) / 0.03);
    at += (freq * (1 + 0.01 * Math.exp(-t / 0.02))) / RATE;
    if (at >= 1) { at -= 1; much = 0.55 + 0.45 * any(); }
    // (A knock, and a wooden ring of some 1,900 Hz after it.)
    const knock = Math.exp(-at * 7) * much, next = 1.62 * ring - 0.9 * was + knock * (air[i] * 0.5 + (at < 0.06 ? 1.2 : 0)); was = ring; ring = clamp(next, -40, 40);
    a[i] = loud * (ring * 0.35 + air[i] * knock * 0.9 + (1 - 2 * at) * 0.35);
  }
  return a;
}

const FIDDLE_BODY = bodyOf([[275, 0.55, 45], [460, 0.8, 60], [560, 0.75, 65], [900, 0.8, 200], [1250, 1.1, 240], [2600, 3, 700]], 0.4, 6000);
/** A fiddle, layer `fiddle`: a bow's scratch, then a note that begins to shake. Tied notes slide a little; a `-` between them lifts the bow. Notes from 0 (the D string) to about `t`; `up: -7` for the lower strings. */
export function fiddle(/** @type {any} */ { name = "fiddle", up = 0, vol = 0.125, pan = 0.25, slide = 0.035, ...rest } = {}) {
  const grain = grainOf(rest), note = { lead: 0.34, lap: 0.9 };
  const it = pitches(name, [0, 6, 12, 18, 24], 2 * D3 * tuned(up), grain, (f, at) => lasting(f, { ...note, rise: 0.045, shake: [5.6, 0.0055], bend: -0.012, wobble: 0.03, air: [0.07, 1500, 6000], tongue: 4, source: (k) => 1 / k, body: FIDDLE_BODY, seed: 31 + at }), { soft: 0.025, note });
  return { sounds: it.sounds, layers: { [name]: { sound: it.sound, vol, pan, one: true, slide, from: 0.1 } } };
}

// ---- blown

const OPEN = new Float32Array(Math.ceil(RATE / 16) + 2).fill(1);
/** A fife, layer `fife`: small, hard and high, the breath heard before the note. Its 0 is the D an octave over the fiddle's; it gets to about `o`. */
export function fife(/** @type {any} */ { name = "fife", up = 0, vol = 0.07, pan = 0.1, ...rest } = {}) {
  const grain = grainOf(rest), note = { lead: 0.2, lap: 0.6 }, tones = [0, 1, 0.42, 0.26, 0.09, 0.05, 0.02];
  const it = pitches(name, [0, 7, 14, 21], 4 * D3 * tuned(up), grain, (f, at) => lasting(f, { ...note, rise: 0.03, shake: [5, 0.003], bend: -0.02, wobble: 0.05, air: [0.09, 900, 5200], tongue: 5, source: (k) => tones[k] ?? 0, body: OPEN, seed: 51 + at }), { soft: 0.018, note });
  return { sounds: it.sounds, layers: { [name]: { sound: it.sound, vol, pan, one: true } } };
}

const BELL = bodyOf([[1150, 1.2, 650], [2200, 0.5, 700]], 0.18, 5500);
/** What a trumpet with no valves has in D, as steps of a line from its 0 on: 0 4 7 a c e g j o. (The `a` lies a third of a half tone under a fiddle's.) Nothing stops a line from asking for others. */
export const TRUMPET_NOTES = "047acegjo";
/** A natural trumpet, layer `trumpet`: a long tube and lips. It opens up as it gets louder, so it blares; the pitch falls into place. */
export function naturalTrumpet(/** @type {any} */ { name = "trumpet", up = 0, vol = 0.12, pan = 0.35, ...rest } = {}) {
  const grain = grainOf(rest), note = { lead: 0.22, lap: 0.7 };
  const it = pitches(name, [0, 7, 14, 21], 2 * D3 * tuned(up), grain, (f, at) => lasting(f, {
    ...note, rise: 0.035, shake: [4.8, 0.0018], bend: 0.018, wobble: 0.02, air: [0.02, 800, 4000], tongue: 6, source: (k) => 1 / k ** 0.25, body: BELL, seed: 61 + at,
    bright: (t) => Math.max(1, (2600 / f) * (0.25 + 0.75 * Math.min(1, t / 0.07) + 0.35 * Math.exp(-(((t - 0.09) / 0.04) ** 2)))),
  }), { soft: 0.025, note });
  return { sounds: it.sounds, layers: { [name]: { sound: it.sound, vol, pan, one: true } } };
}

// ---- plucked

const GUITAR_BODY = [[105, 0.99, 0.35], [205, 0.985, 0.3], [400, 0.975, 0.25]];
/** One pluck of a gut string, added to `a` from sample `from` on: a short noise that goes round a loop as long as its pitch, and loses its top each time. */
function pluck(a, freq, { from = 0, loud = 1, ring = 2.4, soft = 0.25, seed = 1, where = 0.17 }) {
  const any = dice(seed), long = RATE / freq - 0.5, n = Math.floor(long), part = long - n, line = new Float32Array(n + 1), mild = (1 - part) / (1 + part), keep = 0.001 ** (1 / (freq * ring));
  let x = 0; for (let i = 0; i <= n; i++) { x += (1 - soft) * (any() * 2 - 1 - x); line[i] = x; }
  const comb = Math.max(1, Math.round(n * where)), first = line.slice(); for (let i = 0; i <= n; i++) line[i] -= first[(i - comb + n + 1) % (n + 1)];      // (Plucked there, the multiples that lie still at that place are missing.)
  let at = 0, was = 0, pass = 0, out = 0;
  for (let i = from; i < a.length; i++) {
    const v = line[at], low = (v + was) * 0.5 * keep; was = v;
    out = mild * (low - out) + pass; pass = low;
    line[at] = out; at = at === n - 1 ? 0 : at + 1;
    a[i] += v * loud;
  }
}
/** The box of it: a few low rings on top of the strings. */
function boxed(a) {
  const out = a.slice();
  // (What a string has of a mean, which isn't a sound, first goes.)
  for (let i = 0, slow = 0; i < a.length; i++) { slow += 0.008 * (a[i] - slow); out[i] = a[i] -= slow; }
  for (const [hz, keep, much] of GUITAR_BODY) { const c = 2 * keep * Math.cos((TAU * hz) / RATE), d = keep * keep, g = (1 - keep) * 2 * much; let y = 0, z = 0; for (let i = 0; i < a.length; i++) { const v = a[i] + c * y - d * z; z = y; y = v; out[i] += v * g; } }
  return out;
}
/**
 * A Spanish guitar of its time, gut strings in pairs, two layers:
 * - `guitar`, one note at a time or one over another. Notes from 0 (the D string) to about `t`.
 * - `strum`, all of them: `x` up, light and quick, `X` down. A number strums that much higher. `chord` says which: a D and its fifth, which goes with everything.
 */
export function spanishGuitar(/** @type {any} */ { name = "guitar", strum = "strum", up = 0, vol = 0.13, pan = -0.3, chord = [0, 7, 12, 19, 24], ...rest } = {}) {
  const grain = grainOf(rest), D = D3 * tuned(up), n = Math.round(1.5 * RATE);
  if (!(chord.length && chord.every((c) => Number.isFinite(c) && c >= -12 && c <= 36))) throw new Error("fried-instruments: a chord is half tones over D, each from -12 to 36");
  const fade = (a) => { const last = Math.round(0.08 * RATE); for (let i = 0; i < last; i++) a[a.length - 1 - i] *= i / last; return a; };
  const pair = (a, f, more) => { pluck(a, f, more); pluck(a, f * 1.0022, { ...more, from: (more.from ?? 0) + 110, loud: 0.7 * (more.loud ?? 1), seed: more.seed + 50 }); };
  const it = pitches(name, [0, 6, 12, 18], D, grain, (f, at) => { const a = new Float32Array(n); pair(a, f, { seed: 81 + at }); return fade(boxed(a)); });
  const all = (down) => (take) => {
    const a = new Float32Array(n), list = down ? chord : chord.slice(-3).reverse(), gap = (down ? 0.011 : 0.007) * RATE;
    list.forEach((c, i) => pair(a, D * 2 ** (c / 12), { from: Math.round(i * gap), loud: down ? 1 : 0.8, soft: down ? 0.35 : 0.2, ring: down ? 1.7 : 0.8, seed: 91 + 7 * i + 31 * take, where: 0.1 }));
    return finish(fade(boxed(a)), grain);
  };
  return {
    sounds: { ...it.sounds, [`${strum} up`]: { rate: RATE, takes: 2, samples: all(false) }, [`${strum} down`]: { rate: RATE, takes: 2, samples: all(true) } },
    layers: { [name]: { sound: it.sound, vol, pan }, [strum]: { sound: `${strum} up`, hard: `${strum} down`, vol: vol * 0.9, pan } },
  };
}

// ---- struck

/** One stroke on a deep drum with ropes: the skin's own pitches, which have no order, the stick, and the gut string under it that rattles for as long as the skin moves. */
function stroke(a, { from = 0, hard = 1, seed = 1, long: lasts = 0.5 }) {
  const any = dice(seed), air = hiss(4096, 1300, 5200, seed), base = 104 * (1 + 0.02 * (any() - 0.5)), skin = [[1, 1, 0.2], [1.59, 0.7, 0.13], [2.14, 0.45, 0.1], [2.65, 0.3, 0.075], [3.16, 0.22, 0.06], [4.15, 0.16, 0.04]].map(([k, much, long]) => [k, much * (0.8 + 0.4 * any()), long, any()]);
  const end = Math.min(a.length, from + Math.round(lasts * RATE));
  for (let i = from; i < end; i++) {
    const t = (i - from) / RATE, turns = base * (t + 0.0035 * hard * (1 - Math.exp(-t / 0.02)) * 2);      // (hit hard, it begins higher)
    let s = 0; for (const [k, much, long, off] of skin) s += much * Math.exp(-t / long) * SINE[(((turns * k + off) % 1) * 4096) | 0];
    const moves = Math.min(1, t / 0.0025) * (0.75 * Math.exp(-t / 0.045) + 0.3 * Math.exp(-t / 0.14)), buzz = air[(i * 7 + 13) & 4095] * 0.25 + air[i & 4095] * 0.75;
    a[i] += hard * (s * 0.62 * Math.min(1, t / 0.0012) + buzz * moves * (0.3 + 0.28 * hard) + 0.9 * buzz * Math.exp(-t / 0.0035));
  }
}
/**
 * A marching drum with ropes, two layers:
 * - `drum`: `x` a stroke, `X` a hard one.
 * - `roll`: a `x` begins it, a `-` ends it (or the next one), and it goes round as long as it's wanted.
 */
export function ropeDrum(/** @type {any} */ { name = "drum", roll = "roll", vol = 0.19, pan = 0, ...rest } = {}) {
  const grain = grainOf(rest), hit = (hard) => (take) => { const a = new Float32Array(Math.round(0.5 * RATE)); stroke(a, { hard, seed: 101 + take + 10 * hard }); return finish(a, grain); };
  // (22 strokes a second, left and right not quite alike, laid round in a ring: what still sounds at the end of it is heard at its start. Before it a few more, which come up.)
  const beat = Math.round(RATE / 22), round = beat * 16, lead = beat * 6;
  const rolling = () => {
    const long = new Float32Array(round + RATE), a = new Float32Array(lead + round);
    for (let k = 0; k < 16; k++) stroke(long, { from: k * beat, hard: (k % 2 ? 0.5 : 0.62) * (0.94 + 0.12 * dice(k + 1)()), seed: 131 + k, long: 0.4 });
    for (let i = round; i < long.length; i++) long[i - round] += long[i];
    for (let i = 0; i < a.length; i++) a[i] = long[(i - lead + round) % round] * (i < lead ? 0.5 + (0.5 * i) / lead : 1) * Math.min(1, i / 60);
    return finish(a, grain);
  };
  return {
    sounds: {
      [name]: { rate: RATE, takes: 3, samples: hit(0.55) }, [`${name} hard`]: { rate: RATE, takes: 2, samples: hit(1) },
      [roll]: { rate: RATE, samples: rolling, sustain: [lead / RATE, (lead + round) / RATE], soft: 0.03 },
    },
    layers: { [name]: { sound: name, hard: `${name} hard`, vol, pan }, [roll]: { sound: roll, vol: vol * 0.45, pan, one: true } },
  };
}

/** Boots on a deck, layer `stamp`: a few people, never quite together. `x`, and `X` for all of them. */
export function footStamps(/** @type {any} */ { name = "stamp", vol = 0.14, pan = 0, ...rest } = {}) {
  const grain = grainOf(rest), boots = (many) => (take) => {
    const a = new Float32Array(Math.round(0.42 * RATE)), any = dice(171 + take + 10 * many), air = hiss(4096, 700, 3200, 172 + take);
    for (let k = 0; k < many; k++) {
      const from = k ? Math.round((0.004 + 0.022 * any()) * RATE) : 0, loud = k ? 0.5 + 0.4 * any() : 1;
      const boards = [[62, 1, 0.085], [118, 0.9, 0.07], [187, 0.7, 0.05], [310, 0.45, 0.032], [520, 0.3, 0.02]].map(([hz, much, long]) => [hz * (0.92 + 0.16 * any()), much, long, 0.25 * any()]);
      for (let i = from; i < a.length; i++) {
        const t = (i - from) / RATE; let s = 0;
        for (const [hz, much, long, off] of boards) s += much * Math.exp(-t / long) * SINE[(((hz * t + off) % 1) * 4096) | 0];
        a[i] += loud * Math.min(1, t / 0.0015) * (s + air[(i + k * 977) & 4095] * (0.8 * Math.exp(-t / 0.006) + 0.12 * Math.exp(-t / 0.04)));
      }
    }
    return finish(a, grain);
  };
  return { sounds: { [name]: { rate: RATE, takes: 3, samples: boots(3) }, [`${name} all`]: { rate: RATE, takes: 2, samples: boots(6) } }, layers: { [name]: { sound: name, hard: `${name} all`, vol, pan } } };
}
