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
// Each layer can be had alone: `thud`, `slap`, `ring`, `swing`, `hush`. With slow motion say every frame how
// fast the game's time goes, `foley.time = 0.3`: what begins then is deeper and longer.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, k) => a * (b / a) ** k;                 // (from a to b in even steps for an ear)
const noise = (freq, to, dur, more) => ({ wave: "noise", freq, to, dur, ...more }), tone = (wave, freq, to, dur, more) => ({ wave, freq, to, dur, ...more });

/** Weights a thud is made in, from a pebble to a boulder; what lies between is the nearest one, a little higher or lower. */
const THUDS = 5, SLAPS = 3, SWINGS = 3;
const at = (n, k) => k / (n - 1);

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
const several = (name, n, make) => Object.fromEntries(Array.from({ length: n }, (_, k) => [name + (k + 1), make(at(n, k))]));

/** The sounds themselves, for `createSound({ sounds: { ...FOLEY } })`: `createFoley` picks among them. */
export const FOLEY = Object.freeze({
  ...several("thud", THUDS, thud), ...several("slap", SLAPS, slap), ...several("swing", SWINGS, swing),
  // Hit just right: a bat that sings.
  ring: { vol: 1, takes: 1, pitch: [0.99, 1.01], parts: [tone("triangle", 1180, 1175, 0.5), tone("sine", 2960, 2950, 0.3, { vol: 0.4 }), tone("square", 590, 587, 0.16, { vol: 0.25 }), noise(3400, 1800, 0.02, { vol: 0.6 })] },
});

/** How `createFoley` goes about it: its defaults. */
export const FOLEY_RULES = Object.freeze({
  volume: 1,
  heavy: 1,            // the weight, in the game's own measure, from which on nothing sounds heavier
  fast: 1,             // and the speed from which on nothing sounds faster
  hush: 0.07,          // seconds of quiet before a hard blow, 0 for none. Half of it for a light one, half as much again for a perfect one
  deep: 0.85,          // 0..1, how quiet that is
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
  let time = 1;
  const share = (what, v, most) => { if (!(Number.isFinite(v) && v >= 0)) throw new Error(`fried-foley: ${what} is a number from 0 up (got ${v})`); return clamp(v / most, 0, 1); };
  // (While a game holds still for a blow, the blow itself is as it is: only slow motion makes it deeper.)
  const pace = () => (time < 0.05 ? 1 : time), pitch = () => Math.min(1, pace()) ** rules.slow, real = (wait) => share("wait", wait, 1e9) * 1e9 / pace();
  // The nearest of `n` weights, and how much higher or lower it has to be for the rest.
  const nearest = (n, w, octaves) => { const k = Math.round(w * (n - 1)); return { k: k + 1, bend: 2 ** ((at(n, k) - w) * octaves) }; };
  const play = (/** @type {string} */ name, volume, bend, wait, /** @type {any} */ { volume: v = 1, weight, speed, wait: _, wet, perfect, still, ...place }, over = true) => sound.play(name, { ...place, over, wait, pitch: bend * pitch(), volume: clamp(volume * v * rules.volume, 0, 1) });
  const it = {
    get rules() { return { ...rules }; },
    /** How fast the game's time goes: 1 as ever, 0.25 slow, 0 it holds still (then a blow sounds as it is: it is what it holds still for). */
    get time() { return time; },
    set time(v) { share("time", v, 1); time = v; },
    set(next = {}) {
      for (const k of Object.keys(FOLEY_RULES)) if (next[k] !== undefined) { const v = next[k], most = k === "deep" || k === "slow" ? 1 : Infinity; if (!(Number.isFinite(v) && v >= 0 && v <= most) || ((k === "heavy" || k === "fast" || k === "back") && v === 0)) throw new Error(`fried-foley: ${k} is a number ${most === 1 ? "from 0 to 1" : k === "heavy" || k === "fast" || k === "back" ? "over 0" : "from 0 up"} (got ${v})`); rules[k] = v; }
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
    /** Something is swung: `wait` until it passes. Faster is louder, shorter and a little higher; heavier is lower and longer. A swing has no part in a hush: it's what goes quiet. */
    swing(/** @type {any} */ o = {}) {
      const w = share("weight", o.weight ?? rules.heavy / 2, rules.heavy), s = share("speed", o.speed ?? rules.fast, rules.fast), { k, bend } = nearest(SWINGS, w, 1.45);
      return play("swing" + k, 0.4 * (0.75 + 0.25 * w) * s ** 1.4, bend * (0.75 + 0.5 * s), Math.max(0, real(o.wait ?? 0) - it.lead(o) / pace()), o, false);
    },
    /** All else is quiet for a moment: `long` real seconds, ending in `wait` seconds of the game's time (or beginning now, if that is sooner), and `still` seconds more. */
    hush({ wait = 0, long = rules.hush, deep = rules.deep, still = 0 } = {}) { const end = real(wait), from = Math.max(0, end - long); sound.hush({ wait: from, long: Math.max(end - from, 0.03) + still, deep, back: rules.back }); return it; },
    /**
     * A blow, all of it: a hush, a thud by `weight` and `speed`, a slap by `wet` (0..1), and with `perfect` a ring, more hush and more depth.
     * `still`: real seconds that the game holds still for it; so long all else stays quiet.
     * True if it's heard.
     */
    hit(/** @type {any} */ o = {}) {
      const weight = o.weight ?? rules.heavy / 2, speed = o.speed ?? rules.fast, hard = share("speed", speed, rules.fast) * (0.6 + 0.4 * share("weight", weight, rules.heavy)), best = !!o.perfect;
      if (rules.hush > 0) it.hush({ wait: o.wait, long: rules.hush * (0.5 + 0.5 * hard) * (best ? 1.5 : 1), deep: rules.deep * (0.4 + 0.6 * hard), still: o.still ?? 0 });
      const all = { ...o, weight: Math.min(rules.heavy, weight * (best ? 1.25 : 1)), speed }, heard = it.thud(all);
      if (o.wet) it.slap(all);
      if (best) it.ring(o);
      return heard;
    },
  };
  return it.set(opts);
}
