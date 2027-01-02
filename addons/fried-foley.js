// fried-foley.js -- optional addon: the sounds of things that hit, by plain numbers.
//
// A blow is heard by what it weighs and how fast it comes. So a game says that, and not the name
// of a sound:
//
//   const sound = createSound({ sounds: { ...FOLEY } });       // of fried-sound: these are recipes like any other
//   sound.attach(window); sound.ready();
//   const foley = createFoley(sound, { heavy: 12, fast: 40 }); // what is heavy and what is fast here, in the game's own measure
//   foley.swing({ weight: 4, speed: 30, wait: 0.12 });         // the bat passes in 0.12 seconds: there the whoosh is loudest
//   foley.hit({ weight: 9, speed: 34, wet: 1, wait: 0.12 });   // and there it hits: a hush, a thud, a wet slap on it
//
//   foley.splash({ size: 9, speed: 20 });                      // into water, with drops after; under it `sound.set({ dull: 0.8 })` dulls all there is
//   const roll = foley.roll();  roll.update({ speed, weight, ground: "grass" }, dt);     // every frame while it's on the ground
//   foley.combo({ step: 3 });                                  // a row of good things: one step up a scale for each
//   foley.boom({ size: 200, far: 60 });                        // something blows up, 60 off (its recipes are a list of their own: `sounds: { ...FOLEY, ...BOOMS }`)
//
// Each layer can be had alone: `thud`, `slap`, `ring`, `swing`, `hush`. With slow motion say every frame how
// fast the game's time goes, `foley.time = 0.3`: what begins then is deeper and longer.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, k) => a * (b / a) ** k;                 // (from a to b in even steps for an ear)
const noise = (freq, to, dur, more) => ({ wave: "noise", freq, to, dur, ...more }), tone = (wave, freq, to, dur, more) => ({ wave, freq, to, dur, ...more });

/** Weights a thud is made in, from a pebble to a boulder; what lies between is the nearest one, a little higher or lower. */
const THUDS = 5, SLAPS = 3, SWINGS = 3, SPLASHES = 4, DROPS = 3;
const at = (n, k) => k / (n - 1);
/** Numbers 0..1 that are the same each time for the same seed. */
function dice(seed) {
  let s = (Math.imul(seed | 0, 1597334677) ^ 0x5bd1e995) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A thud: it gives way at once (a tone that drops), goes on low, and grates a little, which is all that a telephone's loudspeaker has of a low tone. */
function thud(w) {
  const low = mix(165, 62, w), long = mix(0.22, 1.2, w), drop = mix(0.05, 0.11, w);
  return { vol: 1, takes: 2, pitch: [0.97, 1.03], parts: [
    tone("sine", low * 3, low, drop, { vol: 0.5 }), tone("sine", low, low * 0.8, long, { attack: 0.012 }), tone("square", low * 2, low, long * 0.4, { vol: 0.42 }),
    noise(mix(1100, 800, w), mix(400, 170, w), long * 0.4, { low: true, vol: 0.5 }), noise(mix(1800, 1100, w), mix(900, 400, w), mix(0.02, 0.05, w), { vol: 0.3 })] };
}
/** Something soft and wet that meets something flat: a smack, another as the rest of it arrives, and what sucks loose again. */
function slap(w) {
  const long = mix(0.09, 0.2, w), late = mix(0.012, 0.035, w);
  return { vol: 1, takes: 3, pitch: [0.93, 1.07], parts: [
    noise(mix(2200, 1200, w), mix(500, 220, w), long * 0.8, { low: true }), noise(mix(2000, 1200, w), mix(700, 300, w), long * 0.5, { vol: 0.35 }), noise(mix(1700, 900, w), mix(450, 200, w), long, { at: late, low: true, vol: 0.8 }),
    tone("sine", mix(330, 190, w), mix(760, 430, w), long * 0.8, { at: late + long * 0.7, vol: 0.35 }), noise(mix(1000, 700, w), mix(400, 220, w), long * 0.7, { at: late + long * 0.8, low: true, vol: 0.4 })] };
}
/** What is swung goes past: it comes up, is loudest as it passes, and goes. `passes`: seconds until then. */
const passes = (w) => mix(0.075, 0.17, w);
function swing(w) {
  const top = passes(w), hz = mix(1250, 420, w);
  return { vol: 1, takes: 3, pitch: [0.95, 1.05], parts: [
    noise(hz * 0.35, hz, top, { attack: top * 0.96, low: true }), noise(hz, hz * 0.3, top * 1.7, { at: top, low: true }), noise(hz * 0.6, hz * 1.2, top, { attack: top * 0.96, vol: 0.3 }), noise(hz * 1.2, hz * 0.4, top, { at: top, vol: 0.3 })] };
}
/** Water that something falls into: the smack of it, what is thrown up, and a little later the hole it made as it closes, lower and later the bigger it was. */
function splash(w) {
  const long = mix(0.16, 0.95, w), shut = mix(0.03, 0.17, w), deep = mix(560, 85, w);
  return { vol: 1, takes: 2, pitch: [0.94, 1.06], parts: [
    noise(mix(2600, 1000, w), mix(900, 260, w), mix(0.04, 0.16, w), { low: true }), noise(mix(2900, 1200, w), mix(1300, 380, w), long, { attack: mix(0.012, 0.05, w), vol: 0.6 }), noise(mix(900, 500, w), mix(400, 160, w), long * 0.6, { at: shut, low: true, vol: 0.7 }),
    tone("sine", deep, deep * 1.9, mix(0.07, 0.34, w), { at: shut, vol: 0.9 }), tone("triangle", deep * 2, deep * 0.9, mix(0.05, 0.22, w), { vol: 0.5 })] };
}
/** What falls back: each drop a small bubble, which goes up in pitch. More of them, for longer, and bigger ones, the bigger the splash. */
function drops(w, seed) {
  const any = dice(seed), long = mix(0.3, 1.2, w), n = Math.round(mix(4, 20, w));
  return { vol: 1, takes: 1, pitch: [0.85, 1.2], parts: Array.from({ length: n }, (_, k) => {
    const at = long * ((k + 0.8 * any()) / n) ** 1.4, hz = mix(mix(1100, 620, w), 2500, any());
    return tone("sine", hz, hz * (1.5 + 0.4 * any()), mix(0.07, 0.035, any()), { at, vol: (0.35 + 0.65 * any()) * (1 - 0.6 * (at / long)) });
  }) };
}
const several = (name, n, make) => Object.fromEntries(Array.from({ length: n }, (_, k) => [name + (k + 1), make(at(n, k))]));

/** The sounds themselves, for `createSound({ sounds: { ...FOLEY } })`: `createFoley` picks among them. */
export const FOLEY = Object.freeze({
  ...several("thud", THUDS, thud), ...several("slap", SLAPS, slap), ...several("swing", SWINGS, swing),
  // Hit just right: a bat that sings.
  ring: { vol: 1, takes: 1, pitch: [0.99, 1.01], parts: [tone("triangle", 1180, 1175, 0.5), tone("sine", 2960, 2950, 0.3, { vol: 0.4 }), tone("square", 590, 587, 0.16, { vol: 0.25 }), noise(3400, 1800, 0.02, { vol: 0.6 })] },
  ...several("splash", SPLASHES, splash), ...several("drops", DROPS, (w) => drops(w, 7)), ...several("fall", DROPS, (w) => drops(w, 8)),
  // A step of a combo, at 440 Hz and bent from there: no pitch picked by chance, or it wouldn't be in tune. And the last of one that is lost: it sags.
  note: { vol: 1, takes: 1, parts: [tone("square", 440, 440, 0.24, { vol: 0.45 }), tone("triangle", 440, 440, 0.32), tone("triangle", 880, 880, 0.12, { vol: 0.4 })] },
  sag: { vol: 1, takes: 1, parts: [tone("square", 440, 330, 0.4, { vol: 0.35 }), tone("triangle", 440, 330, 0.5)] },
});

// ---- what blows up

const CRACKS = 3, THUMPS = 4, TAILS = 3, BITS = 3, DEEPS = 3;
/** The front itself, heard from near by: over at once, and all of it high. */
const crack = (w) => ({ vol: 1, takes: 2, pitch: [0.94, 1.06], parts: [
  noise(6000, 1400, mix(0.035, 0.07, w)), noise(mix(3400, 2200, w), mix(900, 420, w), mix(0.05, 0.12, w), { low: true }), tone("square", mix(900, 560, w), 110, mix(0.03, 0.055, w), { vol: 0.5 })] });
/** The thump: it drops away as the gas gives out, and goes on low. The bigger the lower and longer. What a telephone's loudspeaker has of it is the noise and the square wave. */
function thump(w) {
  const low = mix(92, 36, w), long = mix(0.6, 2.4, w), drop = mix(0.08, 0.17, w);
  return { vol: 1, takes: 2, pitch: [0.96, 1.04], parts: [
    tone("sine", low * 4.5, low, drop, { vol: 0.7 }), tone("sine", low * 1.25, low * 0.8, long, { attack: 0.02, vol: 0.9 }), tone("square", low * 3, low * 0.9, long * 0.45, { vol: 0.3 }),
    noise(mix(1900, 1100, w), mix(330, 130, w), long * 0.7, { low: true }), noise(mix(1300, 800, w), mix(300, 130, w), long * 0.45, { vol: 0.35 })] };
}
/** The tail: what comes back from all around, one piece over another, each duller. */
const tail = (w) => ({ vol: 1, takes: 2, pitch: [0.92, 1.08], parts: Array.from({ length: 5 }, (_, k) => {
  const long = mix(0.9, 3, w), hz = mix(760, 400, w) * 0.86 ** k;
  return noise(hz, hz * 0.34, long * 0.5, { at: long * 0.5 * (k / 4) ** 1.3, attack: 0.05 + 0.04 * k, low: true, vol: 1 - 0.14 * k });
}) });
/** What falls down again: splinters and stones, a few big ones among many small, most of them soon. */
function bits(w, seed) {
  const any = dice(seed), long = mix(0.4, 1.5, w), n = Math.round(mix(6, 20, w));
  return { vol: 1, takes: 1, pitch: [0.85, 1.15], parts: Array.from({ length: n }, (_, k) => {
    const at = long * ((k + 0.9 * any()) / n) ** 1.3, big = any() ** 2, loud = (0.3 + 0.7 * any()) * (1 - 0.6 * (at / long)), hz = mix(1900, 420, big);
    return k % 3 ? noise(hz * 1.8, hz * 0.7, mix(0.018, 0.05, big), { at, vol: loud }) : tone("triangle", hz, hz * 0.6, mix(0.03, 0.08, big), { at, vol: loud });
  }) };
}
/** Under water: a knock with no crack to it, and the bubble it blows, which falls shut, springs open and falls shut again, each time sooner and weaker. */
function deep(w) {
  const low = mix(150, 58, w), shut = mix(0.07, 0.27, w), at = [shut, shut * 1.75, shut * 2.32];
  return { vol: 1, takes: 2, pitch: [0.95, 1.05], parts: [
    noise(mix(1700, 1000, w), mix(420, 170, w), mix(0.07, 0.16, w), { low: true }), tone("sine", low * 2.6, low * 0.9, mix(0.16, 0.5, w)), tone("square", low * 3, low, mix(0.05, 0.12, w), { vol: 0.35 }),
    ...at.flatMap((t, k) => [tone("sine", low * 1.1, low * 1.7, shut * 0.9, { at: t * 0.86, attack: shut * 0.25, vol: 0.75 * 0.62 ** k }), noise(mix(800, 420, w), mix(260, 130, w), shut * 0.8, { at: t, low: true, vol: 0.7 * 0.62 ** k })])] };
}
/** The sounds of `boom`, a list of their own, so that a game in which nothing blows up has nothing to work out for it: `createSound({ sounds: { ...FOLEY, ...BOOMS } })`. */
export const BOOMS = Object.freeze({ ...several("crack", CRACKS, crack), ...several("thump", THUMPS, thump), ...several("tail", TAILS, tail), ...several("bits", BITS, (w) => bits(w, 11)), ...several("shards", BITS, (w) => bits(w, 12)), ...several("deep", DEEPS, deep) });

const RUSHES = 4;
/** The air coming back after a blast: it swells until it is there, and falls shut with a low knock. `long`: seconds until then. */
const draws = (w) => mix(0.22, 1, w);
function rush(w) {
  const long = draws(w), low = mix(140, 78, w);
  return { vol: 1, takes: 2, pitch: [0.97, 1.03], parts: [
    noise(mix(420, 240, w), mix(1500, 900, w), long, { attack: long * 0.94, low: true }), noise(mix(900, 500, w), mix(2600, 1700, w), long, { attack: long * 0.96, vol: 0.3 }), tone("sine", low * 0.7, low * 1.6, long, { attack: long * 0.94, vol: 0.5 }),
    tone("sine", low * 2.4, low, mix(0.07, 0.14, w), { at: long, vol: 0.9 }), noise(mix(1300, 800, w), mix(300, 180, w), mix(0.06, 0.13, w), { at: long, low: true, vol: 0.8 })] };
}
/** The sounds of `rush`, a list of their own as well: `createSound({ sounds: { ...FOLEY, ...BOOMS, ...GUSTS } })`. */
export const GUSTS = Object.freeze({ ...several("rush", RUSHES, rush) });

/** Grounds by name, for `roll`: `hard` 0..1 (how bright a knock on it is) and `rough` 0..1 (how big its bumps). A ground of your own is such a pair. */
export const GROUNDS = Object.freeze({
  grass: { hard: 0.15, rough: 0.45 }, sand: { hard: 0.05, rough: 0.2 }, snow: { hard: 0, rough: 0.3 }, earth: { hard: 0.3, rough: 0.6 }, wood: { hard: 0.55, rough: 0.35 },
  tiles: { hard: 0.9, rough: 0.3 }, stone: { hard: 0.85, rough: 0.7 }, gravel: { hard: 0.9, rough: 1 }, metal: { hard: 1, rough: 0.1 }, ice: { hard: 0.8, rough: 0 },
});

// What a roll is made of, as loops: knocks of all strengths at uneven distances, for a ground that goes by under it (a loop that is played faster is a ground that goes by
// faster), and a scrape. Both in few levels, as an old console had them.
/** @type {{ knocks: Float32Array, scrape: Float32Array } | null} */ let grounds = null;
function groundwork() {
  const any = dice(41), knocks = new Float32Array(47981), scrape = new Float32Array(39989);
  for (let i = 0; i < knocks.length - 200; i += Math.round(8000 * (0.025 + 0.09 * any() ** 2))) { const loud = 0.3 + 0.7 * any() ** 1.5, turn = 18 + Math.floor(24 * any()); for (let k = 0; k < 200; k++) { const click = any() < 0.5 ? -0.8 : 0.8; knocks[i + k] += Math.round(((k % turn < turn / 2 ? 1 : -1) * Math.exp(-k / 45) + click * Math.exp(-k / 22)) * loud * 8) / 8; } }
  let low = 0; for (let i = 0; i < scrape.length; i++) { const v = any() < 0.5 ? -1 : 1; low += 0.3 * (v - low); scrape[i] = Math.round((v - low) * 3) / 4; }
  return { knocks, scrape };
}
/** The steps of a combo: five of them to an octave, and none that rubs on another, whichever sound together. */
const SCALE = [0, 2, 4, 7, 9];
const semis = (step) => 12 * Math.floor(step / 5) + SCALE[step % 5];

/** How `createFoley` goes about it: its defaults. */
export const FOLEY_RULES = Object.freeze({
  volume: 1,
  heavy: 1,            // the weight, in the game's own measure, from which on nothing sounds heavier
  fast: 1,             // and the speed from which on nothing sounds faster
  big: 1,              // the size from which on no splash is bigger
  blast: 1,            // and the size from which on nothing blows up louder or deeper
  near: 20,            // how far off a blast is half as loud, in the game's own measure: metres, if it counts in them
  travels: 340,        // and how far its sound goes in a second of the game's time; 0: it's heard everywhere at once
  key: 293.66,         // Hz, the first step of a combo: a D, as the ring of a perfect blow is one
  hush: 0.07,          // seconds of quiet before a hard blow, 0 for none. Half of it for a light one, half as much again for a perfect one
  deep: 0.85,          // 0..1, how quiet that is
  through: 0.5,        // 0..1, how much of a swing is heard through it: at 0 its loudest part, just before the blow, is gone
  back: 0.25,          // seconds until all else is as loud as it was
  slow: 0.5,           // how far sounds go along with slow motion: 0 not at all, 1 as a tape would, which at a quarter of the speed is two octaves
});

/**
 * Sounds by plain numbers, on a player of `fried-sound` that knows the `FOLEY`. Each call takes an object:
 * - `weight`, `speed`: in the game's own measure; the rules `heavy` and `fast` say what is a lot.
 * - `wait`: seconds of the game's time until it happens. A game that knows that a blow is coming says so before: then there's room for the hush.
 * - `volume`, `x`, `y`, `pan`, `dull`: as for `sound.play`.
 * Options: any of `FOLEY_RULES`.
 */
export function createFoley(sound, opts = {}) {
  const rules = /** @type {Record<keyof typeof FOLEY_RULES, number>} */ ({ ...FOLEY_RULES });
  let time = 1, turn = false, rolls = { at: -1e9, much: 0, long: 0 }, gusts = { ...rolls };      // (the last blast's tail: when, how loud, how long; and the last air that came back)
  const share = (what, v, most) => { if (!(Number.isFinite(v) && v >= 0)) throw new Error(`fried-foley: ${what} is a number from 0 up (got ${v})`); return clamp(v / most, 0, 1); };
  // (While a game holds still for a blow, the blow itself is as it is: only slow motion makes it deeper.)
  const pace = () => (time < 0.05 ? 1 : time), pitch = () => Math.min(1, pace()) ** rules.slow, real = (wait) => share("wait", wait, 1e9) * 1e9 / pace();
  // The nearest of `n` weights, and how much higher or lower it has to be for the rest.
  const nearest = (n, w, octaves) => { const k = Math.round(w * (n - 1)); return { k: k + 1, bend: 2 ** ((at(n, k) - w) * octaves) }; };
  const play = (/** @type {string} */ name, volume, bend, wait, /** @type {any} */ { volume: v = 1, weight, speed, wait: _, wet, perfect, still, ...place }, /** @type {boolean | number} */ over = true) => sound.play(name, { ...place, over, wait, pitch: bend * pitch(), volume: clamp(volume * v * rules.volume, 0, 1) });
  const it = {
    get rules() { return { ...rules }; },
    /** How fast the game's time goes: 1 as ever, 0.25 slow, 0 it holds still (then a blow sounds as it is: it is what it holds still for). */
    get time() { return time; },
    set time(v) { share("time", v, 1); time = v; },
    set(next = {}) {
      for (const k of Object.keys(FOLEY_RULES)) if (next[k] !== undefined) { const v = next[k], most = k === "deep" || k === "slow" || k === "through" ? 1 : Infinity; if (!(Number.isFinite(v) && v >= 0 && v <= most) || ((k === "heavy" || k === "fast" || k === "big" || k === "blast" || k === "near" || k === "key" || k === "back") && v === 0)) throw new Error(`fried-foley: ${k} is a number ${most === 1 ? "from 0 to 1" : k !== "volume" && k !== "hush" && k !== "travels" ? "over 0" : "from 0 up"} (got ${v})`); rules[k] = v; }
      return it;
    },
    /** Something lands on something: deeper and longer by `weight`, louder by `speed`. */
    thud(/** @type {any} */ o = {}) {
      const w = share("weight", o.weight ?? rules.heavy / 2, rules.heavy), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(THUDS, w, 1.7);
      return play("thud" + k, 0.68 * (0.7 + 0.3 * w) * s ** 0.8, bend * (0.94 + 0.12 * s), real(o.wait ?? 0), o);
    },
    /** Something soft and wet meets something flat. `wet` 0..1. */
    slap(/** @type {any} */ o = {}) {
      const w = share("weight", o.weight ?? rules.heavy / 2, rules.heavy), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(SLAPS, w, 0.8);
      return play("slap" + k, 0.3 * share("wet", o.wet ?? 1, 1) * s ** 0.7, bend * (0.92 + 0.16 * s), real(o.wait ?? 0), o);
    },
    /** The ring of a blow that is just right. */
    ring(/** @type {any} */ o = {}) { return play("ring", 0.18, 1, real(o.wait ?? 0), o); },
    /** Seconds of the game's time from the start of a swing's sound until it passes: call `swing` so long before, with that `wait`, and nothing of it is lost. */
    lead(/** @type {any} */ o = {}) { const w = share("weight", o.weight ?? rules.heavy / 2, rules.heavy), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(SWINGS, w, 1.45); return passes(at(SWINGS, k - 1)) / (bend * (0.75 + 0.5 * s) * pitch()) * pace(); },
    /** Something is swung: `wait` until it passes. Faster is louder, shorter and a little higher; heavier is lower and longer. A hush takes only a part of it: `through` is what is left.
     * Said later than its `lead`, it begins in its middle, so that it still is loudest as it passes. Without `wait` all of it is heard, from now on. */
    swing(/** @type {any} */ o = {}) {
      const w = share("weight", o.weight ?? rules.heavy / 2, rules.heavy), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(SWINGS, w, 1.45);
      const begins = o.wait === undefined ? 0 : real(o.wait) - it.lead(o) / pace();
      return play("swing" + k, 0.4 * (0.75 + 0.25 * w) * s ** 1.4, bend * (0.75 + 0.5 * s), Math.max(0, begins), { ...o, from: Math.max(0, -begins) }, rules.through);
    },
    /** All else is quiet for a moment that ends in `wait` seconds of the game's time, and `still` real seconds more. It's `long` real seconds, or if you don't say, as the rule `hush` has it and
     * never more than the last third of `wait`. Without `wait` it begins now. */
    hush({ wait = 0, long = NaN, deep = rules.deep, still = 0 } = {}) { const end = real(wait), from = Math.max(0, end - (long >= 0 ? long : Math.min(rules.hush, end / 3))); sound.hush({ wait: from, long: Math.max(end - from, 0.03) + still, deep, back: rules.back }); return it; },
    /**
     * A blow, all of it: a hush, a thud by `weight` and `speed`, a slap by `wet` (0..1), and with `perfect` a ring, more hush and more depth.
     * `still`: real seconds that the game holds still for it; so long all else stays quiet.
     * True if it's heard.
     */
    hit(/** @type {any} */ o = {}) {
      const weight = o.weight ?? rules.heavy / 2, speed = o.speed ?? rules.fast, hard = share("speed", speed, rules.fast) * (0.6 + 0.4 * share("weight", weight, rules.heavy)), best = !!o.perfect;
      if (rules.hush > 0) it.hush({ wait: o.wait, long: Math.min(rules.hush * (0.5 + 0.5 * hard) * (best ? 1.5 : 1), real(o.wait ?? 0) / 3), deep: rules.deep * (0.4 + 0.6 * hard), still: o.still ?? 0 });
      const all = { ...o, weight: Math.min(rules.heavy, weight * (best ? 1.25 : 1)), speed }, heard = it.thud(all);
      if (o.wet) it.slap(all);
      if (best) it.ring(o);
      return heard;
    },
    /**
     * Into water: a smack, spray, the hole closing, and drops that fall back after it. `size` as the rule `big` measures it; bigger is lower, longer and has more drops.
     * True if it's heard.
     */
    splash(/** @type {any} */ o = {}) {
      const { size, ...rest } = o, w = share("size", size ?? rules.big / 2, rules.big), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(SPLASHES, w, 1.2), much = clamp(w * (0.6 + 0.4 * s), 0, 1), wait = real(o.wait ?? 0);
      const heard = play("splash" + k, 0.6 * (0.55 + 0.45 * w) * s ** 0.6, bend * (0.94 + 0.12 * s), wait, rest);
      if (heard) play((turn = !turn) ? "drops" + nearest(DROPS, much, 0).k : "fall" + nearest(DROPS, much, 0).k, 0.16 * s ** 0.5, 1, wait + mix(0.12, 0.42, w) / pitch(), rest);
      return heard;
    },
    /**
     * Something blows up: a crack, a low thump, a tail that rolls off, and bits that fall after it. `size` as the rule `blast` measures it; bigger is louder, lower and longer.
     * `far`: how far off. Then it comes later, quieter and duller, the crack is the first to go and the tail the last. With `x` and `y` the sound's own hearing says how loud
     * and how dull, and `far` only how late.
     * `wet` 0..1: how much of it is under water. There's no crack there, but the bubble that falls shut and springs open again, and the water that was thrown up comes down.
     * All else is quiet under it, by the rule `hush`. Several at once share one tail and one fall of bits, or nothing of the next would be heard.
     * It needs the `BOOMS`: `createSound({ sounds: { ...FOLEY, ...BOOMS } })`. True if it's heard.
     */
    boom(/** @type {any} */ o = {}) {
      const { size, far = 0, ...rest } = o, w = share("size", size ?? rules.blast / 2, rules.blast), wet = share("wet", o.wet ?? 0, 1), off = share("far", far, 1e9) * 1e9, placed = o.x !== undefined || o.y !== undefined;
      if (sound.names && !sound.names.includes("thump1")) throw new Error("fried-foley: boom needs its sounds: createSound({ sounds: { ...FOLEY, ...BOOMS } })");
      // (Sound goes some four times as fast in water.)
      const late = (o.wait ?? 0) + (rules.travels ? off / (rules.travels * (1 + 3.3 * wet)) : 0), at = real(late), air = 1 - wet, loud = placed ? 1 : 1 / (1 + off / rules.near);
      const dull = placed ? o.dull ?? 0 : 1 - (1 - share("dull", o.dull ?? 0, 1)) * (1 - 0.9 * (1 - 1 / (1 + off / (8 * rules.near)))), put = { ...rest, dull }, big = 0.55 + 0.45 * w;
      if (rules.hush > 0) it.hush({ wait: late, long: Math.min(rules.hush, at / 3), deep: rules.deep * loud * big, still: mix(0.08, 0.3, w) * loud });
      const a = nearest(THUMPS, w, 1.35), b = nearest(DEEPS, w, 1.37);
      let heard = false;
      if (air > 0) heard = play("thump" + a.k, 0.62 * big * loud * air ** 0.5, a.bend, at, put);
      if (wet > 0) heard = play("deep" + b.k, 0.62 * big * loud * wet ** 0.5, b.bend, at, { ...put, dull: Math.max(dull, 0.45 * wet) }) || heard;
      if (!heard) return false;
      if (air > 0) play("crack" + nearest(CRACKS, w, 0).k, 0.42 * big * loud ** 2 * air, 1, at, put);
      // One tail for all that goes off within its first third, unless this one is a good deal louder.
      const now = (sound.time ?? 0) + at, much = big * loud, long = mix(0.9, 3, w) / pitch();
      if (sound.time && Math.abs(now - rolls.at) < rolls.long / 3 && much < 1.5 * rolls.much) return true;
      rolls = { at: now, much, long };
      play("tail" + nearest(TAILS, w, 0).k, 0.5 * big * loud ** 0.7 * (1 - 0.6 * wet), 1, at + mix(0.05, 0.14, w) / pitch(), { ...put, dull: Math.max(dull, 0.45 * wet) });
      if (air > 0 && loud > 0.25) play(((turn = !turn) ? "bits" : "shards") + nearest(BITS, w, 0).k, 0.2 * loud ** 2 * air, 1, at + mix(0.22, 0.6, w) / pitch(), put);
      if (wet > 0 && loud > 0.25) { const fall = at + mix(0.45, 1.1, w) / pitch(), k = nearest(SPLASHES, w, 0).k; play("splash" + k, 0.3 * big * loud * wet, 0.9, fall, put); play("drops" + nearest(DROPS, w, 0).k, 0.12 * loud * wet, 0.9, fall + mix(0.12, 0.42, w) / pitch(), put); }
      return true;
    },
    /**
     * The air that comes back after a blast: it swells for `long` seconds of the game's time and falls shut with a low knock. `size`, `far` and `wait` as for `boom`.
     * Right under a loud blast there's no room for it, and its beginning is next to nothing: so call it a third of the way in, with `past`, the seconds of it that are over. Far off there's nothing of it. It needs the `GUSTS`: `createSound({ sounds: { ...FOLEY, ...BOOMS, ...GUSTS } })`. True if it's heard.
     */
    rush(/** @type {any} */ o = {}) {
      const { size, far = 0, long = 0.4, past = 0, ...rest } = o, w = share("size", size ?? rules.blast / 2, rules.blast), off = share("far", far, 1e9) * 1e9, lasts = share("long", long, 1e9) * 1e9;
      if (sound.names && !sound.names.includes("rush1")) throw new Error("fried-foley: rush needs its sounds: createSound({ sounds: { ...FOLEY, ...BOOMS, ...GUSTS } })");
      const placed = o.x !== undefined || o.y !== undefined, loud = placed ? 1 : 1 / (1 + off / rules.near) ** 2; if (loud < 0.1) return false;
      // (the nearest length there is, and played a little faster or slower for the rest)
      const u = clamp(Math.log(Math.max(0.01, lasts) / draws(0)) / Math.log(draws(1) / draws(0)), 0, 1), k = Math.round(u * (RUSHES - 1)) + 1;
      // (Of a row of them one is enough.)
      const begins = (o.wait ?? 0) + (rules.travels ? off / rules.travels : 0), now = (sound.time ?? 0) + real(begins), much = (0.55 + 0.45 * w) * loud; if (sound.time && now >= gusts.at && now < gusts.at + gusts.long / 2 && much < 1.5 * gusts.much) return true;
      const heard = play("rush" + k, 0.42 * much, clamp(draws(at(RUSHES, k - 1)) / Math.max(0.01, lasts), 0.6, 1.8), real(begins), { ...rest, from: real(share("past", past, 1e9) * 1e9) }); if (heard) gusts = { at: now, much, long: real(lasts) }; return heard;
    },
    /**
     * A row of good things without a miss: each `step` (0, 1, 2 ...) is one higher in the same key, five to an octave, so that any two of them go together.
     * For a multiplier that doubles, that's `Math.log2(times)`: x1 is 0 and x32 is 5, the octave. With `lost` it falls from that step back to the first.
     * Slow motion doesn't touch it, or it would be out of tune.
     */
    combo({ step = 0, lost = false, wait = 0.09, volume = 1 } = {}) {
      share("step", step, 1);
      const n = Math.min(15, Math.round(step)), hz = (k) => (rules.key * 2 ** (semis(k) / 12)) / 440, say = (name, k, loud, w) => sound.play(name, { over: true, pitch: hz(k), wait: w, volume: clamp(loud * volume * rules.volume, 0, 1) });
      const from = share("wait", wait, 1e9) * 1e9;
      if (!lost) { if (n) say("note", n - 1, 0.1, from); return say("note", n, 0.16 + 0.012 * Math.min(n, 5), from + (n ? 0.065 : 0)); }
      // (Three notes at the most on its way, however high it was: it's over quickly.)
      const way = [...new Set([n, Math.round((n * 2) / 3), Math.round(n / 3)])].filter((k) => k > 0);
      way.forEach((k, i) => say("note", k, 0.13, from + i * 0.08));
      return say("sag", 0, 0.16, from + way.length * 0.08);
    },
    /**
     * Something that rolls or slides, for as long as it does: `update({ speed, weight, ground, slide }, dt)` every frame, with `speed: 0` when it lies still or
     * is in the air, and `stop()` when it's no longer needed. `ground` is a name of `GROUNDS` or `{ hard, rough }`, `slide` 0..1 how much of it is sliding.
     * Faster is louder with more knocks, heavier lower. With it go `volume`, `x`, `y`, `pan` and `dull`.
     */
    roll() {
      const { knocks, scrape } = (grounds ??= groundwork()), voice = sound.voice({ cut: 5000, ease: 0.012, parts: { knocks: { wave: { samples: knocks, rate: 8000, freq: 100 }, freq: 100, cut: 1000, vol: 0.8 }, rumble: { wave: { samples: scrape, rate: 8000, freq: 100 }, freq: 30, cut: 160, vol: 0.5 }, scrape: { wave: { samples: scrape, rate: 16000 }, cut: 3000, vol: 0 } } });
      const change = { knocks: {}, rumble: {}, scrape: {} };
      let v = 0, round = 0;
      const one = {
        /** How fast it sounds now, 0..1. */
        get speed() { return v; },
        get sounding() { return voice.sounding; },
        update({ speed = 0, weight = rules.heavy / 2, ground = "earth", slide = 0, volume = 1, ...place } = {}, dt = 1 / 60) {
          const g = typeof ground === "string" ? GROUNDS[ground] : ground, w = share("weight", weight, rules.heavy), to = share("speed", Math.abs(speed), rules.fast), slip = share("slide", slide, 1);
          if (!g) throw new Error(`fried-foley: a ground is ${Object.keys(GROUNDS).join(", ")} or { hard, rough } (got ${ground})`);
          const hard = share("hard", g.hard, 1), rough = share("rough", g.rough, 1);
          v += (to - v) * (1 - Math.exp(-dt / (to > v ? 0.02 : 0.05)));
          if (to === 0 && v < 0.02) v = 0;
          // (What is round comes round: a little louder once in each turn, and the heavier it is the bigger, so the slower.)
          round = (round + dt * v * mix(14, 5, w)) % 1;
          const turns = 1 + 0.35 * (1 - slip) * Math.sin(round * 2 * Math.PI), soft = 1 - hard;
          change.knocks.freq = 100 * mix(0.4, 1.9, v ** 0.7) * mix(1.4, 0.85, rough) * mix(0.8, 1.25, hard) * mix(1.15, 0.8, w); change.knocks.cut = mix(320, 5000, hard) * mix(1.3, 0.75, w); change.knocks.vol = (0.35 + 0.65 * rough) * (1 - 0.7 * slip) * turns;
          change.rumble.freq = 100 * mix(0.2, 0.6, v); change.rumble.cut = mix(330, 150, w); change.rumble.vol = (0.12 + 0.3 * w) * (1 - 0.7 * slip) * (0.5 + 0.5 * turns);
          change.scrape.cut = mix(1900, 5000, hard) * mix(0.6, 1, v); change.scrape.vol = (0.28 * slip + 0.12 * soft * (1 - slip)) * (0.6 + 0.4 * turns);
          voice.set({ ...place, pitch: pitch(), volume: clamp(0.8 * volume * rules.volume * (0.6 + 0.4 * w) * v ** 0.9, 0, 1), parts: change });
          return one;
        },
        stop() { voice.stop(); },
      };
      return one;
    },
  };
  return it.set(opts);
}
