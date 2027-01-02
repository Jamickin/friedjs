// fried-sound.js -- optional addon: sounds made in code, heard from a place.
//
// No sound files: a sound is a short list of parts (a wave or noise, its pitch, how long),
// worked out once into samples and kept. Everything about it goes in steps, as an old
// console's did: the pitch and the loudness are held a sixtieth of a second at a time, and
// the samples are coarse.
//
//   const sound = createSound({ hearing: createHearing(cols, rows) });
//   sound.attach(window);                         // it wakes at the first tap: browsers allow none before
//   sound.ready();                                // worked out now, a little at a time, and not when they're first played
//   sound.play("tap");
//   sound.hearing.setWalls(wall);                 // the ground's walls, one number a character
//   sound.hearing.moveTo(10, 12);                 // where the listener stands
//   sound.play("crackle", { x: 30, y: 8 });       // further off is quieter, behind a wall quieter and duller
//   sound.set({ on: false });                     // and off
//
// And a sound that lasts, which a game changes as often as it likes, every frame too:
//
//   const hum = sound.voice({ freq: 90, parts: { tone: { wave: "saw", vol: 0.6 }, air: { wave: "noise", cut: 900, vol: 0.4 } } });
//   hum.set({ volume: 0.5, freq: 140, cut: 2000 });
//
// On a ground of fried-elements the fire crackles and the water hisses by themselves:
//
//   const heard = soundElements(sound, world);
//   if (world.update(loop.time)) heard.update();
//
// Many at once: whatever sounds is given its part of one whole, and what still comes out over
// three quarters is rounded off, never cut. What is too faint to hear is never started. A thousand burning characters are one low roar and
// a few crackles, not a thousand sounds. Where there is no Web Audio (Node, a test) every
// call does nothing. Nothing in here touches the page until `createSound` is called.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t) => t * t * (3 - 2 * t);

/** Numbers 0..1 that are the same each time for the same seed. */
function dice(seed) {
  let s = (Math.imul(seed | 0, 1597334677) ^ 0x5bd1e995) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- the sounds themselves

/**
 * The sounds it comes with. Each is plain data: `vol` how loud (0..1), `parts` what it is made of,
 * `pitch` the range each playing of it is picked from, `takes` how many different ones are made,
 * `gap` the least seconds between two of it, `loop` for one that goes on.
 * One with `samples` of its own can be a note that is held: `sustain: [from, to]`, the seconds of it that go round for as long as `play` says it's to
 * last (`long`), and `soft`, how softly it's let go and taken up, in seconds.
 */
export const SOUNDS = Object.freeze({
  crackle: { vol: 0.8, takes: 4, pitch: [0.6, 1.5], parts: [{ wave: "noise", freq: 3300, dur: 0.035 }] },
  pop: { vol: 0.8, takes: 3, pitch: [0.7, 1.3], parts: [{ wave: "noise", freq: 1300, dur: 0.06 }, { wave: "triangle", freq: 240, to: 90, dur: 0.07, vol: 0.7 }] },
  roar: { vol: 0.5, loop: true, parts: [{ wave: "noise", low: true, freq: 460, dur: 4, flutter: 0.45 }] },
  hiss: { vol: 0.8, takes: 3, pitch: [0.85, 1.15], gap: 0.12, parts: [{ wave: "noise", freq: 6000, to: 2600, dur: 0.8 }] },
  flare: { vol: 0.6, takes: 2, pitch: [0.9, 1.1], gap: 0.2, parts: [{ wave: "noise", freq: 400, to: 1900, dur: 0.3, attack: 0.08 }] },
  snuff: { vol: 0.7, takes: 2, gap: 0.2, parts: [{ wave: "noise", low: true, freq: 500, to: 150, dur: 0.25 }] },
  drip: { vol: 0.45, pitch: [0.7, 1.5], gap: 0.09, parts: [{ wave: "sine", freq: 800, to: 1400, dur: 0.08 }, { wave: "sine", freq: 1050, to: 1800, dur: 0.06, at: 0.06, vol: 0.6 }] },
  tap: { vol: 0.35, parts: [{ wave: "square", freq: 330, dur: 0.05 }, { wave: "square", freq: 495, dur: 0.07, at: 0.05 }] },
});

const WAVES = {
  sine: (p) => Math.sin(p * TAU),
  triangle: (p) => 4 * Math.abs(p - 0.5) - 1,
  saw: (p) => 2 * p - 1,
  square: (p) => (p < 0.5 ? 1 : -1),
};
const number = (what, v, least, most = Infinity) => { if (!(Number.isFinite(v) && v >= least && v <= most)) throw new Error(`fried-sound: ${what} is a number from ${least}${most < Infinity ? ` to ${most}` : " up"} (got ${v})`); return v; };

/**
 * Works a sound out into samples, -1..1, its loudest at 1: a Float32Array. Runs anywhere.
 * `sound` is one like those in `SOUNDS` (or just its parts). A part: `wave` ("sine",
 * "triangle", "saw", "square" or "noise"), `freq` (Hz; for noise, how bright), `to` (where the
 * pitch glides), `dur` (seconds), and if you like `at` (when it starts), `vol` (beside the other
 * parts), `attack` (seconds until its loudest), `low` (noise with nothing cut from below) and
 * `flutter` (0..1, how unevenly it holds, for a loop) and `drift` (seconds its flutter takes from one level to the
 * next, eased: gusts; without it a new one every six frames, at once: a fire).
 * - `rate`: samples a second (22050). `hold`: how many samples each is held for (2): the grain.
 * - `bits`: how finely its samples are kept (6). `frame`: steps a second of its pitch and loudness (60).
 * - `seed`: another seed, another noise.
 */
export function renderSound(sound, { rate = 22050, hold = 2, bits = 6, frame = 60, seed = 1 } = {}) {
  const parts = Array.isArray(sound) ? sound : sound?.parts, loop = !Array.isArray(sound) && !!sound?.loop;
  if (!parts?.length) throw new Error("fried-sound: a sound needs parts, a list with at least one");
  number("rate", rate, 3000); number("hold", hold, 1, 64); number("bits", bits, 1, 16); number("frame", frame, 1, 1000);
  const own = rate / hold, seam = loop ? 0.25 : 0;           // (a loop is made a little long, and its end laid over its start)
  let long = 0;
  for (const p of parts) long = Math.max(long, number("at", p.at ?? 0, 0) + number("dur", p.dur, 0.001, 60));
  const n = Math.max(2, Math.ceil((long + seam) * own)), a = new Float32Array(n), rng = dice(seed);
  for (const { wave = "square", freq, to = freq, dur, at = 0, vol = 1, attack = 0, low = false, flutter = 0, drift = 0 } of parts) {
    const shape = WAVES[wave];
    if (!shape && wave !== "noise") throw new Error(`fried-sound: a wave is noise, ${Object.keys(WAVES).join(", ")} (got ${wave})`);
    number("freq", freq, 1); number("to", to, 1); number("vol", vol, 0); number("attack", attack, 0); number("drift", drift, 0);
    const start = Math.floor(at * own), len = Math.min(n - start, Math.ceil((dur + (loop ? seam : 0)) * own));
    // A register that shifts and feeds itself back: how an old console made its noise.
    let bitsNow = 1 + Math.floor(rng() * 32766), phase = 0, near = 0, far = 0, was = -1, level = 0, turn = 0, cut = 0, before = 1, next = 1, leg = -1;
    for (let i = 0; i < len; i++) {
      const f = Math.floor((i / own) * frame);
      if (f !== was) {
        was = f;
        const t = f / frame, hz = freq * Math.pow(to / freq, Math.min(1, t / dur));
        turn = hz / own; cut = clamp((TAU * hz) / own, 0, 1);
        if (loop) { if (!drift && f % 6 === 0) level = 1 - flutter * rng(); }
        else level = Math.round((t < attack ? (t + 1 / frame) / (attack + 1 / frame) : Math.exp((-6.9 * (t - attack)) / Math.max(dur - attack, 0.001))) * 15) / 15;
      }
      if (loop && drift) {                                   // (from one level to the next, never at once)
        const at = i / own / drift, k = Math.floor(at);
        if (k !== leg) { leg = k; before = k ? next : 1 - flutter * rng(); next = 1 - flutter * rng(); }
        level = before + (next - before) * smooth(at - k);
      }
      let s;
      if (shape) { s = shape(phase); phase = (phase + turn) % 1; }
      else {
        bitsNow = (bitsNow >> 1) | (((bitsNow ^ (bitsNow >> 1)) & 1) << 14);
        near += cut * ((bitsNow & 1 ? 1 : -1) - near);
        far += cut * 0.5 * (near - far);
        s = low ? near : near - far;
      }
      a[start + i] += s * level * vol;
    }
  }
  let m = n;
  if (loop) {
    const lap = Math.min(n >> 1, Math.floor(seam * own));
    m = n - lap;
    for (let i = 0; i < lap; i++) { const k = i / lap; a[i] = a[i] * Math.sqrt(k) + a[m + i] * Math.sqrt(1 - k); }
  }
  let mean = 0, peak = 0;
  if (loop) { for (let i = 0; i < m; i++) mean += a[i]; mean /= m; }
  for (let i = 0; i < m; i++) peak = Math.max(peak, Math.abs(a[i] - mean));
  const grain = 2 ** (bits - 1), h = Math.round(hold), out = new Float32Array(m * h);
  if (peak > 0) for (let i = 0; i < m; i++) out.fill(Math.round(((a[i] - mean) / peak) * grain) / grain, i * h, (i + 1) * h);
  return out;
}

// ---- where a thing is heard from

/** How far sound carries and what a wall does to it: the defaults of `createHearing`. */
export const HEARING_RULES = Object.freeze({
  far: 40,             // rows away at which nothing is heard any more
  fade: 1.5,           // how quickly it gets there: 1 is an even slope, more is quieter in between
  through: 0.2,        // 0..1, how much comes straight through a wall
  bend: 8,             // rows of way round at which a sound is wholly dull
  wide: 16,            // rows to the side at which it's as far left or right as it goes
  levels: 16,          // steps of loudness between silence and full
});

/**
 * Where the listener stands on a ground of cols x rows characters, seen from above (a character
 * is twice as high as wide), and how each place sounds from there. Sound goes round walls the
 * shortest way it finds, and a little of it through them. Worked out once for the whole ground when the
 * listener or a wall has moved, so asking for a place costs nothing, however many ask.
 * Options: any of `HEARING_RULES`, and `x`, `y` (the middle, unless you say).
 */
export function createHearing(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 0 && Number.isInteger(rows) && rows > 0)) throw new Error(`fried-sound: a ground is whole cols and rows (got ${cols} x ${rows})`);
  const rules = { ...HEARING_RULES }, n = cols * rows;
  const solid = new Uint8Array(n), way = new Int32Array(n), gain = new Float32Array(n), dull = new Float32Array(n);
  let ex = Math.floor(opts.x ?? cols / 2), ey = Math.floor(opts.y ?? rows / 2), stale = true;
  const sweeps = Array.from({ length: 12 }, () => /** @type {number[]} */ ([]));

  const fall = (d) => (d >= rules.far ? 0 : Math.pow(1 - d / rules.far, rules.fade));
  const step = (g) => Math.round(g * rules.levels) / rules.levels;

  // The shortest way to each character, in tenths of a row: 5 to the side, 10 up or down, 11 aslant.
  function walk() {
    way.fill(-1);
    for (const s of sweeps) s.length = 0;
    const x0 = clamp(ex, 0, cols - 1), y0 = clamp(ey, 0, rows - 1), most = Math.ceil(rules.far * 10);
    sweeps[0].push(y0 * cols + x0);
    for (let d = 0, idle = 0; d <= most && idle < 12; d++) {
      const now = sweeps[d % 12];
      if (!now.length) { idle++; continue; }
      idle = 0;
      for (let k = 0; k < now.length; k++) {
        const i = now[k];
        if (way[i] >= 0) continue;
        way[i] = d;
        const x = i % cols, y = (i - x) / cols, l = x > 0, r = x < cols - 1, u = y > 0, b = y < rows - 1;
        const go = (j, cost) => { if (way[j] < 0 && !solid[j]) sweeps[(d + cost) % 12].push(j); };
        if (l) go(i - 1, 5);
        if (r) go(i + 1, 5);
        if (u) go(i - cols, 10);
        if (b) go(i + cols, 10);
        // (Not between two stones that touch at their corners: a slanted wall is a wall.)
        if (l && u && !(solid[i - 1] && solid[i - cols])) go(i - cols - 1, 11);
        if (r && u && !(solid[i + 1] && solid[i - cols])) go(i - cols + 1, 11);
        if (l && b && !(solid[i - 1] && solid[i + cols])) go(i + cols - 1, 11);
        if (r && b && !(solid[i + 1] && solid[i + cols])) go(i + cols + 1, 11);
      }
      now.length = 0;
    }
  }

  function work() {
    stale = false;
    walk();
    // (Only what lies near enough is worked out; the rest is silent.)
    gain.fill(0); dull.fill(0);
    const reach = rules.far, y1 = Math.min(rows - 1, Math.floor(ey + reach));
    for (let y = Math.max(0, Math.ceil(ey - reach)); y <= y1; y++) for (let ay = Math.abs(y - ey), wide = 2 * Math.sqrt(reach * reach - ay * ay), x = Math.max(0, Math.floor(ex - wide)), x1 = Math.min(cols - 1, Math.ceil(ex + wide)), i = y * cols + x; x <= x1; x++, i++) {
      const ax = Math.abs(x - ex), far = Math.sqrt(ax * ax / 4 + ay * ay);
      if (far >= reach) continue;
      let w = way[i];
      // (A thing that stands in a wall sounds on every side of it: it's as near as the nearest of them.)
      if (w < 0 && solid[i]) {
        if (x > 0 && way[i - 1] >= 0) w = way[i - 1] + 5;
        if (x < cols - 1 && way[i + 1] >= 0 && (w < 0 || way[i + 1] + 5 < w)) w = way[i + 1] + 5;
        if (y > 0 && way[i - cols] >= 0 && (w < 0 || way[i - cols] + 10 < w)) w = way[i - cols] + 10;
        if (y < rows - 1 && way[i + cols] >= 0 && (w < 0 || way[i + cols] + 10 < w)) w = way[i + cols] + 10;
      }
      const slant = Math.min(ax, ay), more = w < 0 ? Infinity : Math.max(0, (w - (slant * 11 + (ax - slant) * 5 + (ay - slant) * 10)) / 10);
      const d = Math.min(1, more / rules.bend), round = more < Infinity ? fall(far + more) * (1 - 0.4 * d) : 0, thin = more > 0 ? fall(far) * rules.through : 0;
      gain[i] = step(Math.max(round, thin));
      dull[i] = thin > round ? 1 : Math.round(d * 8) / 8;
    }
  }

  const hearing = {
    cols, rows,
    get rules() { return { ...rules }; },
    get x() { return ex; },
    get y() { return ey; },
    /** The listener goes to (x, y). */
    moveTo(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`fried-sound: the listener stands at numbers (got ${x}, ${y})`);
      const a = Math.floor(x), b = Math.floor(y);
      if (a !== ex || b !== ey) { ex = a; ey = b; stale = true; }
      return hearing;
    },
    /** What stands in the way: one number a character, above 0 for a wall. Cheap to call at every step; null for none. */
    setWalls(cells) {
      if (cells && cells.length !== n) throw new Error(`fried-sound: walls are one number a character, ${n} (got ${cells.length})`);
      for (let i = 0; i < n; i++) { const s = cells && cells[i] > 0 ? 1 : 0; if (s !== solid[i]) { solid[i] = s; stale = true; } }
      return hearing;
    },
    set(next = {}) {
      for (const k of Object.keys(HEARING_RULES)) if (next[k] !== undefined) { rules[k] = number(k, next[k], k === "through" ? 0 : k === "fade" ? 0.1 : 1, k === "through" ? 1 : 10000); stale = true; }
      return hearing;
    },
    /** How (x, y) sounds from here: `gain` 0..1, `dull` 0..1 (what a wall took off the top), `pan` -1..1. */
    at(x, y) {
      if (stale) work();
      const cx = Math.floor(x), cy = Math.floor(y), pan = Math.round(clamp((cx - ex) / 2 / rules.wide, -1, 1) * 8) / 8;
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return { gain: step(fall(Math.hypot((cx - ex) / 2, cy - ey))), dull: 0, pan };
      const i = cy * cols + cx;
      return { gain: gain[i], dull: dull[i], pan };
    },
    /** The same for the whole ground, one number a character: read them, don't write. */
    get field() { if (stale) work(); return { gain, dull }; },
  };
  return hearing.set(opts);
}

// ---- the player

const EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
const EASE = 0.012;                    // how quickly what sounds goes over to a new value, in seconds: at once is a click
const LEAD = 0.01;                     // and how soon that begins: what is due already begins in the middle of things, and clicks
const GLIDE = 0.018;                   // a loop's speed gets there in a straight line this long: just over a sixtieth, so one follows on the last
const GONE = 0.12;                     // seconds until what was turned down to nothing is nothing
const FAINT = 1e-4;                    // a part's share under this is nothing
const LASTING = 0.6;                   // the most that lasting voices take away from the room for the others
const FILTERS = { low: "lowpass", high: "highpass", band: "bandpass" };
const SHELLS = { ...FILTERS, peak: "peaking", shelf: "highshelf" };
const SOFT = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 8));      // bends what is loud, and lets what is soft by
// The ceiling: up to three quarters all is as it was, above that it's rounded off towards 1. (It takes twice the whole.)
const CEILING = Float32Array.from({ length: 4097 }, (_, i) => { const v = (i - 2048) / 1024, a = Math.abs(v); return a <= 0.75 ? v : Math.sign(v) * (0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25)); });
const TURNS = { sine: "sine", triangle: "triangle", saw: "sawtooth", square: "square" };
/** A blow that dies away, once a turn: what a pulse is unless you say. */
const BLOW = (p) => Math.exp(-6 * p);

/**
 * How many turns a pitch has gone through, worked out and not asked, as a browser won't say: from it comes where each loop is.
 * The pitch goes along `line`, points of [time, Hz],
 * level before the first and after the last. The device reads a loop's speed once a `beat` (128 samples) and holds it, so
 * the turns after so many beats are a plain sum. So a loop can be put away while nobody hears it, and come back in step.
 */
function clockOf(beat, from, line, gone = 0) {
  const at = (t) => { let i = 0; while (i < line.length && line[i][0] <= t) i++; if (!i) return line[0][1]; const [t0, v0] = line[i - 1], next = line[i]; return next ? v0 + ((next[1] - v0) * (t - t0)) / (next[0] - t0) : v0; };
  /** Turns gone by at beat `k`: straight pieces, each the middle of its ends times how many beats. */
  const far = (k) => {
    let sum = gone, a = from;
    for (const [t] of line) { const b = Math.min(k, Math.ceil(t / beat)); if (b > a) { sum += ((at(a * beat) + at((b - 1) * beat)) / 2) * (b - a) * beat; a = b; } }
    return k > a ? sum + at(a * beat) * (k - a) * beat : sum;
  };
  return {
    at, far, copy: () => clockOf(beat, from, line.slice(), gone), get line() { return line; }, get goal() { return line[line.length - 1][1]; },
    /** On to `to`: nothing before `edge` can change any more. Answers what the device has to be told: from when to forget, and the new points. */
    steer(to, edge, over) {
      const k = Math.ceil(edge / beat) - 1;
      if (k > from) { gone = far(k); from = k; let i = 0; while (i + 1 < line.length && line[i + 1][0] <= k * beat) i++; line.splice(0, i); }
      let keep = line.findIndex(([t]) => t >= edge) + 1, forget = null;
      const more = [], held = !keep;
      if (held) { keep = line.length + 1; line.push([edge, line[line.length - 1][1]]); more.push(line[line.length - 1]); }
      if (line.length > keep) { forget = line[keep][0]; line.length = keep; }
      const [t0, v0] = line[line.length - 1], add = (t, v) => { const q = [t, v]; line.push(q); more.push(q); };
      if (over <= EASE) add(Math.max(edge + GLIDE, t0 + 0.006), to);
      else for (const x of [0.25, 0.5, 0.8, 1.2, 1.7, 2.4, 3.4, 5]) add(t0 + x * over, x === 5 ? to : to + (v0 - to) * Math.exp(-x));
      return { forget, more, held };
    },
  };
}

/**
 * Plays sounds. Silent until the person has tapped (`attach`), off at a word (`set({ on: false })`),
 * asleep while the page is hidden or nothing has sounded for a while. Options:
 * - `sounds`: your own, by name, beside `SOUNDS` or in their place.
 * - `hearing`: a `createHearing`, for sounds that have a place.
 * - `on` (true), `volume` (0..1, 0.8).
 * - `voices`: how many sounds played once sound together at most (12). A louder one takes the place of the faintest.
 * - `least`: too faint to start (0.01). `rest`: seconds of silence before it sleeps (20; 0 for never).
 * - `rate`, `hold`, `bits`, `frame`: the grain, as in `renderSound`.
 * - `seed`: which takes and pitches come up.
 * - `latency`: how much the device keeps in reserve, "interactive" (the least, and what you get unless you say), "balanced",
 *   "playback" or seconds. More of it and a phone that is busy drawing doesn't break the sound up; all of it is heard that much later.
 * - `context`: makes the AudioContext (for tests, or one you have already).
 * @param {any} [opts]
 */
export function createSound({ sounds = {}, hearing = null, on = true, volume = 0.8, voices = 12, least = 0.01, rest = 20, seed = 1, latency = "interactive", context = null, ...grain } = {}) {
  const table = { ...SOUNDS, ...sounds }, rng = dice(seed), kept = new Map(), last = new Map(), turns = new Map();
  /** @type {any} */ let ctx = null;
  /** @type {any} */ let master = null;
  /** @type {any} */ let bus = null;                    // what all lasting voices go through, and share
  /** @type {any} */ let hush = null;                   // white noise, one for all of them
  /** @type {any} */ let still = null;                  // what all goes through but what is `over` a hush
  /** @type {any} */ let clear = null;
  /** @type {any} */ let dim = null;
  /** @type {any} */ let veil = null;                  // what takes the top off all of it, once that was asked for
  let quiet = { from: 0, to: 0, deep: 0, back: 1 };     // the last hush
  /** @type {Promise<void> | null} */ let waking = null;
  /** @type {any} */ let timer = null;
  let place = hearing, broken = false, asleep = false, closed = false;
  /** @type {any[]} */ let playing = [];
  const lasting = new Set();
  let shared = 1, lead = LEAD, sure = LEAD;               // how far ahead a change is set, and how far ahead the device surely hasn't worked yet
  let under = 0;
  /** @type {any} */ let door = null;                  // where others come in: see `out`
  let aside = 0;                                        // how much of the whole is theirs
  const keepers = new Set();                            // who wants it kept awake
  /** @type {any} */ let half = null;
  number("volume", volume, 0, 1); number("voices", voices, 1, 256);
  if (typeof latency === "number") number("latency", latency, 0, 1); else if (!["interactive", "balanced", "playback"].includes(latency)) throw new Error(`fried-sound: latency is interactive, balanced, playback or seconds (got ${latency})`);

  const recipe = (name) => { const s = Object.hasOwn(table, name) ? table[name] : null; if (!s) throw new Error(`fried-sound: there is no sound "${name}": ${Object.keys(table).join(", ")}`); return s; };
  const hidden = () => typeof document !== "undefined" && document.hidden;
  const make = () => {
    if (context) return context();
    const AC = globalThis.AudioContext || /** @type {any} */ (globalThis).webkitAudioContext;
    return typeof AC === "function" ? new AC({ latencyHint: latency }) : null;
  };

  /** A sound's samples as the device takes them, and how loud it still gets from each sixteenth of it on. */
  function take(name, k) {
    const t = work(name, k);
    if (!t.buffer) { t.buffer = ctx.createBuffer(t.data.length, t.data[0].length, t.rate); t.data.forEach((d, i) => t.buffer.getChannelData(i).set(d)); t.data = null; }
    return t;
  }
  // Samples of a game's own, played once: a list of them, or [left, right], or a function that makes either (it's given which take). As loud as they are, unless that's over the top.
  function recorded(name, k) {
    let a = table[name].samples; if (typeof a === "function") a = a(k);
    const both = Array.isArray(a) && typeof a[0] !== "number" ? a : [a];
    if (!(both.length === 1 || both.length === 2) || !both[0]?.length || both.some((d) => d?.length !== both[0].length)) throw new Error(`fried-sound: the samples of "${name}" are numbers, at least one, or [left, right], as many of each`);
    let peak = 1; for (const d of both) for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(number(`a sample of "${name}"`, d[i], -1e6)));
    return both.map((d) => (peak > 1 ? Float32Array.from(d, (v) => v / peak) : Float32Array.from(d)));
  }
  // The dear part of it, which needs no device: so it can be done before the first tap.
  function work(name, k) {
    const key = name + " " + k;
    let t = kept.get(key);
    if (!t) {
      const own = table[name].samples !== undefined, rate = own ? number(`the rate of "${name}"`, table[name].rate ?? 22050, 8000, 96000) : grain.rate ?? 22050;
      const data = own ? recorded(name, k) : [renderSound(table[name], { ...grain, seed: k + 1 })], n = data[0].length, after = new Float32Array(17);
      for (let i = n - 1, m = 0; i >= 0; i--) { for (const d of data) m = Math.max(m, Math.abs(d[i])); after[Math.floor((i / n) * 16)] = m; }
      const { sustain = null, soft } = table[name];
      if (soft !== undefined) number(`how soft "${name}" is`, soft, 0.001, 2);
      if (sustain && !(own && sustain.length === 2 && sustain[0] >= 0 && sustain[1] > sustain[0] && sustain[1] <= n / rate + 1e-6)) throw new Error(`fried-sound: the sustain of "${name}" is [from, to], in seconds of its own samples, which last ${(n / rate).toFixed(3)}`);
      // (`steady`: held, it's taken to be as loud as it ever gets, all the while.)
      kept.set(key, (t = { data, buffer: null, rate, after, long: n / rate, sustain, steady: sustain && new Float32Array(17).fill(after[0]), soft }));
    }
    return t;
  }
  // A moment when the page has nothing to do; a sixtieth later where the browser doesn't tell (Safari), so never two in one picture.
  const pause = () => new Promise((ok) => { const idle = /** @type {any} */ (globalThis).requestIdleCallback; if (typeof idle === "function") idle(() => ok(null), { timeout: 100 }); else setTimeout(ok, 17); });

  // How much of the whole is taken, now: each voice by what is left of it.
  const left = (v, now) => (now >= v.end ? 0 : now < v.at ? (v.planned ? 0 : v.gain) : v.gain * v.after[Math.min(16, Math.floor(((now - v.at) / v.long) * 16))]);
  function taken(now, then = now) {
    let sum = 0, over = 0;
    playing = playing.filter((v) => now < v.end);
    for (const v of playing) { const l = left(v, now); over += l * v.over; sum += l * (1 - v.over); }
    return (sum + steady()) * open(then) + over;
  }
  const steady = () => { const s = Math.min(LASTING, wanted()); return aside > 0 ? Math.min(0.8, s + aside) : s; };
  // How much a hush lets through at a moment: 1 is all.
  const open = (t) => (t < quiet.from ? 1 : t <= quiet.to ? 1 - quiet.deep : 1 - quiet.deep * Math.exp((-3 * (t - quiet.to)) / quiet.back));
  // How loud they are together, counted as sounds add up that have nothing to do with each other: two alike are 1.4 times one, not twice.
  const wanted = () => { let sum = 0; for (const b of lasting) sum += b.gain * b.gain; return Math.sqrt(sum); };
  // Lasting voices that want more than there is are all turned down alike, in one place.
  function share(now, by) { const to = 1 / Math.max(1, wanted()); if (Math.abs(to - shared) > 0.002) { ease(bus.gain, to, now, EASE, by); shared = to; } }

  // What stands between a source and the loudspeaker: only as much of it as is needed.
  function wire(src, gain, dull, pan, into = still) {
    const g = ctx.createGain(), nodes = { g, filter: null, pan: null };
    g.gain.value = gain;
    let end = src;
    // (Critically damped: a filter that rings over would take more than its part of the whole.)
    if (dull !== null) { nodes.filter = ctx.createBiquadFilter(); nodes.filter.type = "lowpass"; nodes.filter.Q.value = -6; nodes.filter.frequency.value = tone(dull); end.connect(nodes.filter); end = nodes.filter; }
    if (pan !== null && ctx.createStereoPanner) { nodes.pan = ctx.createStereoPanner(); nodes.pan.pan.value = pan; end.connect(nodes.pan); end = nodes.pan; }
    end.connect(g); g.connect(into);
    return nodes;
  }
  const tone = (dull) => Math.min(16000 * Math.pow(0.035, dull), ctx.sampleRate / 2);      // (all of it, down to about 560 Hz)
  // To another value without a click, from wherever it is now. (One such call after another needs nothing cancelled between.)
  const ease = (param, to, now, over = EASE, by = lead) => param.setTargetAtTime(to, now + by, over);

  /** One turn of a wave of your own as the device takes it, its loudest at 1; `mean` is what it lies above 0. */
  function turnOf(wave) {
    let t = turns.get(wave);
    if (t) return t;
    const size = 512, half = Array.isArray(wave) ? wave.length + 1 : size / 2, real = new Float32Array(half), imag = new Float32Array(half), a = new Float32Array(size);
    let mean = 0, peak = 0;
    if (Array.isArray(wave)) { for (let k = 1; k < half; k++) { imag[k] = number("a tone's part", wave[k - 1], -1e6); for (let i = 0; i < size; i++) a[i] += imag[k] * Math.sin((TAU * k * i) / size); } }
    else {
      for (let i = 0; i < size; i++) mean += a[i] = number("a wave's turn", wave(i / size), -1e6);
      mean /= size;
      for (let k = 1; k < half; k++) { for (let i = 0; i < size; i++) { real[k] += a[i] * Math.cos((TAU * k * i) / size); imag[k] += a[i] * Math.sin((TAU * k * i) / size); } real[k] *= 2 / size; imag[k] *= 2 / size; }
    }
    for (let i = 0; i < size; i++) peak = Math.max(peak, Math.abs(a[i] - mean));
    // (Cut off at so many tones, a sharp edge stands a little over: a tenth is kept for that.)
    const top = Array.isArray(wave) ? peak || 1 : 1.1 * (peak || 1);
    turns.set(wave, (t = { wave: ctx.createPeriodicWave(real, imag, { disableNormalization: true }), mean, peak: top }));
    return t;
  }

  /** Samples of your own as the device takes them. */
  function laid(wave) {
    let t = turns.get(wave.samples);
    if (t) return t;
    const { samples } = wave, buffer = ctx.createBuffer(1, samples.length, wave.rate ?? 22050);
    let peak = 1;                                         // (as loud as they are, unless that's over the top)
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(number("a sample", samples[i], -1e6)));
    buffer.getChannelData(0).set(samples);
    turns.set(samples, (t = { buffer, mean: 0, peak }));
    return t;
  }

  function hiss() {
    if (hush) return hush;
    hush = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = hush.getChannelData(0), any = dice(seed + 99);
    for (let i = 0; i < d.length; i++) d[i] = any() * 2 - 1;
    return hush;
  }

  // (Whatever has a side goes through a panner, in the middle too, or it would jump in loudness there.)
  /** @param {any} o */
  function heard({ x, y, volume: v = 1, dull = 0, pan = null }) {
    if (x === undefined && y === undefined) return { gain: v, dull, pan };
    if (!place) throw new Error("fried-sound: a sound with a place needs someone to hear it: createSound({ hearing: createHearing(cols, rows) })");
    const h = place.at(x, y);
    return { gain: v * h.gain, dull: Math.max(dull, h.dull), pan: h.pan };
  }

  // How loud it can be when there are some that were given a moment (`at`): what counts is what sounds together with it, and not what is still to come. At its
  // beginning it gets its part of what is free; and whatever begins while it sounds has to find the room it was given.
  function room(gain, begin, long, after) {
    const times = [begin]; for (const v of playing) if (v.at > begin && v.at < begin + long) times.push(v.at);
    for (const x of times) {
      let sum = steady(), past = 0;
      for (const v of playing) { const l = left(v, x); past += l * v.over; sum += l * (1 - v.over); }
      const free = 1 - sum * open(x) - past;
      gain = Math.min(gain, x === begin ? 0.7 * free : free / Math.max(1e-3, after[Math.min(16, Math.floor(((x - begin) / long) * 16))]));
    }
    return gain;
  }

  function start(name, s, wait, pitch, over, from, /** @type {any} */ { at, long: most = Infinity, group, slide } = {}) {
    const now = ctx.currentTime, planned = at !== undefined;
    if (planned) { if (at < now) return false; wait = at - now; }
    // (Begun in its middle it comes up from nothing within some milliseconds, and never so soon that the device is past the beginning of that.)
    if (from > 0 && wait < lead) { from += lead - wait; wait = lead; }
    const free = 1 - taken(now, now + wait), mixed = planned || playing.some((v) => v.planned), begin = now + wait - from;
    const t = mixed ? take(name, Math.floor(rng() * (table[name].takes ?? 1))) : null;
    const held = t?.sustain && most < Infinity, gain = mixed ? (held ? room(s.gain, begin + from, most, t.steady) : room(s.gain, begin, t.long / pitch, t.after)) : Math.min(s.gain, free * 0.7);            // (each gets less than what is free: together they never pass 1)
    if (gain < least) return false;
    const here = mixed ? playing.filter((v) => v.at <= now + wait && now + wait < v.end) : playing;
    if (here.length >= voices) {
      if (planned) return false;
      const faint = here.reduce((a, b) => (left(a, now) <= left(b, now) ? a : b));
      if (left(faint, now) >= s.gain) return false;
      ease(faint.g.gain, 0, now, 0.004);
      faint.src.stop(now + lead + 0.03);
      playing.splice(playing.indexOf(faint), 1);
    }
    return begun(name, t ?? take(name, Math.floor(rng() * (table[name].takes ?? 1))), gain, s, now, wait, pitch, over, from, planned, at, most, group, slide);
  }
  function begun(name, t, gain, s, now, wait, pitch, over, from, planned, at, most, group, slide) {
    const src = ctx.createBufferSource(), when = planned && !(from > 0) ? at : now + wait;                // (the very number it was given: to the sample)
    src.buffer = t.buffer; src.playbackRate.value = pitch;
    const held = t.sustain && most < Infinity, long = held ? most : t.long / pitch;
    if (held) { src.loop = true; [src.loopStart, src.loopEnd] = t.sustain; }
    if (slide) { src.playbackRate.setValueAtTime(slide.pitch, when); src.playbackRate.linearRampToValueAtTime(pitch, when + slide.over); }
    const nodes = wire(src, gain, s.dull > 0 ? s.dull : null, s.pan, over >= 1 ? master : still), v = { src, over, g: nodes.g, gain, when, at: held ? when : when - from, long, end: held ? Infinity : when - from + long, after: held ? t.steady : t.after, planned, group };
    src.onended = () => { nodes.g.disconnect(); };
    if (over > 0 && over < 1) { const past = ctx.createGain(), rest = ctx.createGain(); past.gain.value = over; rest.gain.value = 1 - over; nodes.g.disconnect(); nodes.g.connect(past); nodes.g.connect(rest); past.connect(master); rest.connect(still); src.onended = () => { nodes.g.disconnect(); past.disconnect(); rest.disconnect(); }; }
    if (from > 0) { nodes.g.gain.value = 0; nodes.g.gain.setTargetAtTime(gain, when, t.soft ?? 0.004); src.start(when, from * pitch); }
    else src.start(when);
    if (when + most < v.end) hold(v, when + most, t.soft ?? 0.006);
    // (Tied to the next, one comes up as softly as the other goes, so together they're never more than one. Counted twice, a tune would need double the room at every note.)
    if (held) v.end = when + most - 1e-4;
    playing.push(v);
    linger();
    return true;
  }

  // The hand is lifted: from `end` on it goes, without a click.
  function hold(v, end, soft) { v.g.gain.setTargetAtTime(0, end, soft); v.src.stop(end + soft * 7); v.end = Math.min(v.end, end + soft * 3); }

  function linger() {
    if (!(rest > 0)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (ctx && !keepers.size && ![...lasting].some((b) => b.runs)) { asleep = true; ctx.suspend(); } }, rest * 1000);
    timer?.unref?.();
  }

  // Runs `then` once the sound runs: at once if it does, and soon if it only slept. Never late:
  // a sound that couldn't be heard when it was due is dropped, not saved up.
  // `tapped`: from a tap or a key, where asking again is what gets it woken.
  function whenAwake(then, tapped = false) {
    if (!ctx || !sound.on || hidden()) return false;
    if (ctx.state === "running" && !asleep) return then();
    const due = Date.now();
    asleep = false;
    linger();
    if (tapped || !waking) waking = Promise.resolve(ctx.resume()).then(() => { waking = null; for (const b of lasting) b.apply(); }, () => { waking = null; });
    waking.then(() => { if (ctx.state === "running" && Date.now() - due < 250) then(); });
    return true;
  }

  // Everything through a wall, or under water: from what is clear to what is dull and back. (It's put in when it's first wanted. A filter that is
  // opened wide is never quite open, so what is clear goes past it.)
  function cover() {
    if (!ctx || (!veil && !under)) return;
    const now = ctx.currentTime;
    if (!veil) {
      veil = ctx.createBiquadFilter(); veil.type = "lowpass"; veil.Q.value = -6; veil.frequency.value = tone(under);
      clear = ctx.createGain(); dim = ctx.createGain(); dim.gain.value = 0; master.disconnect();
      master.connect(clear); clear.connect(half); master.connect(veil); veil.connect(dim); dim.connect(half);
    }
    if (under) ease(veil.frequency, tone(under), now, 0.02);
    ease(clear.gain, under ? 0 : 1, now, 0.02); ease(dim.gain, under ? 1 : 0, now, 0.02);
  }
  // `wait` counts from now, `at` is a moment: seconds from now either way, under 0 for a moment that is past.
  const later = (o, now) => { if (o.at === undefined) return Math.max(0, o.wait ?? 0); if (o.wait !== undefined) throw new Error("fried-sound: `wait` or `at`, not both"); return number("at", o.at, 0) - now; };
  const loudness = () => { if (ctx) ease(master.gain, sound.on ? volume : 0, ctx.currentTime); };
  const seen = () => {
    if (!ctx) return;
    if (hidden()) ctx.suspend();
    else if (sound.on && !asleep) whenAwake(() => true);
  };
  const onTap = () => { sound.wake(); };

  const sound = {
    on: !!on,
    get volume() { return volume; },
    /** How dull all of it is, 0..1: see `set`. */
    get dull() { return under; },
    /** True when a sound played now would be heard: woken by a tap, on, and the page in view. (Asleep after a silence counts: it wakes by itself.) */
    get awake() { return !!ctx && sound.on && !hidden() && (asleep || ctx.state === "running"); },
    /** The names it knows. */
    get names() { return Object.keys(table); },
    /** How many sound now, lasting ones too. */
    get sounding() { return ctx ? (taken(ctx.currentTime), playing.filter((v) => !v.planned || v.at <= ctx.currentTime).length) + [...lasting].filter((b) => b.runs).length : 0; },
    /** How much of the whole is taken now, 0..1. */
    get level() { return ctx ? taken(ctx.currentTime) : 0; },
    /** The sound device's own clock, in seconds, 0 until there is one: what `play(name, { at })` goes by. It stands still while the device sleeps, is off, or the page is out of view. */
    get time() { return ctx ? ctx.currentTime : 0; },
    /**
     * A way in for sound of your own making, an AudioNode to connect to (its `context` is the device), null until the first tap. What comes in there goes by the volume,
     * `on`, `dull`, a hush and the ceiling, as everything here does. Say with `set({ aside })` how much of the whole it's to have, and `keep()` it awake.
     */
    get out() { if (ctx && !door) { door = ctx.createGain(); door.connect(still); } return door; },
    /** Who hears it: a `createHearing`, or null. Give it another when the ground changes size. */
    get hearing() { return place; },
    set hearing(h) { place = h; },
    /** Listens for the first tap or key on `target` (the window), and wakes it again when a phone has put it to sleep. Returns what undoes it. */
    attach(target = globalThis) {
      const o = { capture: true, passive: true }, doc = typeof document !== "undefined" ? document : null;
      for (const e of EVENTS) target.addEventListener(e, onTap, o);
      doc?.addEventListener("visibilitychange", seen);
      return () => { for (const e of EVENTS) target.removeEventListener(e, onTap, o); doc?.removeEventListener("visibilitychange", seen); };
    },
    /** Wakes it: call it from a tap or a key (what `attach` does), or the browser won't let it. */
    wake() {
      if (!sound.on || broken || hidden()) return sound;
      if (ctx && ctx.state === "running" && !asleep) return sound;
      // (A finger that only came down isn't a tap yet, to the browser: it is when it goes up.)
      if (/** @type {any} */ (globalThis.navigator)?.userActivation?.hasBeenActive === false) return sound;
      if (!ctx) {
        try { ctx = make(); } catch { /* no sound device, or too many of them open */ }
        if (!ctx) { broken = true; return sound; }
        master = ctx.createGain(); master.gain.value = volume;
        const top = ctx.createWaveShaper(); half = ctx.createGain();
        half.gain.value = 0.5; top.curve = CEILING; master.connect(half); half.connect(top); top.connect(ctx.destination);
        still = ctx.createGain(); still.connect(master); bus = ctx.createGain(); bus.connect(still);
        cover();
        // (It works ahead by so much: sooner than that is too late. What nobody asked a reserve for changes as soon as ever; loops of your own are counted, and can't: see `voice`.)
        const real = Math.max(LEAD, Math.min(0.2, (ctx.baseLatency || 0) + 0.003));
        sure = real; if (latency !== "interactive") lead = real;
      }
      whenAwake(() => { for (const b of lasting) b.apply(); linger(); return true; }, true);
      return sound;
    },
    /**
     * Works sounds out before they're wanted, one take at a time in the page's idle moments: all of them, or those you name
     * (a name or a list). What isn't ready when it's first played is worked out there and then, which can cost a picture. Call it when the page
     * opens, before any tap: it needs no device. A promise that is kept when they're all ready; asked again, only what is missing is done.
     * @param {string | readonly string[]} [names]
     */
    ready(names = Object.keys(table)) {
      const due = [];
      for (const name of typeof names === "string" ? [names] : names) for (let k = 0, n = recipe(name).takes ?? 1; k < n; k++) due.push([name, k]);
      return (async () => { for (const [name, k] of due) { if (kept.has(name + " " + k)) continue; await pause(); if (closed) return; work(name, k); } })();
    },
    /**
     * Plays a sound once. `x`, `y`: where, as the `hearing` hears it. `volume` (0..1), `pitch` (1 is as
     * made), `wait` (seconds from now), and for a sound with no place `dull` and `pan`. `over`: a hush doesn't touch it, or with a number
     * (0..1) only the rest of it. `from`: seconds of its beginning to leave out, softly, for one that is said too late.
     * Or `at`: the very moment on `sound.time`, to the sample, for what has to be on a beat (one or the other, not both; a moment that is past isn't played). What was given a
     * moment takes room only while it sounds. `long`: seconds until it's let go. `group`: a name for `cut`.
     * `slide: { pitch, over }`: it begins at that `pitch` and slides to its own within `over` seconds.
     * True if it was started; false when off, asleep, too faint, too soon after the last, or not loud enough to push in.
     */
    play(name, o = {}) {
      const r = recipe(name);
      if (!ctx || !sound.on) return false;
      const s = heard(o), now = ctx.currentTime, wait = later(o, now);
      if (o.long !== undefined) number("long", o.long, 0);
      if (o.slide) { number("the pitch of a slide", o.slide.pitch, 0.1, 8); number("the seconds of a slide", o.slide.over, 0.001); }
      if (wait < 0) return false;
      s.gain *= r.vol ?? 1;
      if (!(s.gain >= least)) return false;
      const since = now + wait - (last.get(name) ?? -1e9);
      if (r.gap && (o.at === undefined ? since : Math.abs(since)) < r.gap) return false;
      const from = number("from", o.from ?? 0, 0), [lo, hi] = r.pitch ?? [1, 1], pitch = clamp((o.pitch ?? 1) * (lo + (hi - lo) * rng()), 0.1, 8);
      return whenAwake(() => { const ok = start(name, s, wait, pitch, clamp(Number(o.over ?? 0), 0, 1), from, o); if (ok) last.set(name, ctx.currentTime + wait); return ok; });
    },
    /**
     * Everything goes quiet for a moment, but for what is played with `over: true`: the breath before a blow, or while a game holds still.
     * It begins `wait` seconds from now (or `at` a moment on `sound.time`), lasts `long`, takes `deep` (0..1) of the loudness away and gives it back over `back` seconds.
     * What is played `over` it finds the room it left. Another hush takes the place of the last.
     */
    hush(/** @type {any} */ { wait: after, at, long = 0.08, deep = 1, back = 0.25 } = {}) {
      const wait = Math.max(0, later({ wait: after, at }, ctx ? ctx.currentTime : 0)); number("wait", wait, 0); number("long", long, 0); number("deep", deep, 0, 1); number("back", back, 0.001);
      if (!ctx || !sound.on) return sound;
      const from = ctx.currentTime + lead + wait, p = still.gain;
      quiet = { from: ctx.currentTime + wait, to: ctx.currentTime + wait + long, deep, back };
      p.cancelScheduledValues?.(ctx.currentTime + lead);
      p.setTargetAtTime(1 - deep, from, 0.006); p.setTargetAtTime(1, from + long, back / 3);
      return sound;
    },
    /**
     * Takes back what was played with that `group` (all of it, without one) from the moment `at` on (now): what hasn't begun by then never does, and what sounds is let go,
     * unless `ringing` is false. `soft`: how quickly, in seconds.
     * @param {{ group?: string, at?: number, ringing?: boolean, soft?: number }} [o]
     */
    cut({ group, at, ringing = true, soft = 0.01 } = {}) {
      if (!ctx) return sound;
      const now = ctx.currentTime, from = Math.max(at === undefined ? now : number("at", at, 0), now), gone = new Set(); number("soft", soft, 0.001);
      for (const v of playing) {
        if (group !== undefined && v.group !== group) continue;
        if (v.when > now && v.when >= from - 1e-6) { v.src.stop(now); v.g.disconnect(); gone.add(v); }
        else if (ringing && v.end > from) hold(v, Math.max(from, now + lead), soft);
      }
      if (gone.size) playing = playing.filter((v) => !gone.has(v));
      return sound;
    },
    /** Keeps the device awake though nothing of its own sounds, for what comes in at `out` or goes by `time`. Call what it returns when that is over. */
    keep() {
      const who = {}; keepers.add(who); whenAwake(() => true);
      return () => { if (keepers.delete(who)) linger(); };
    },
    /**
     * A sound that lasts, silent until its `set({ volume })` says how loud. `what` is the name of a sound
     * that has `loop`, or pieces stacked up: `{ freq, vol, cut, drive, ease, parts: { name: part, ... } }`. A part is one of
     * - a tone: `wave` "sine", "triangle", "saw" or "square", a list of how loud each of its whole
     *   multiples is ([1, 0.5, 0.25]), or a function of one turn (0..1 to -1..1). It sounds at the
     *   voice's `freq` times its `ratio` (1), or at a `freq` of its own;
     * - a loop of your own, `wave: { samples, rate, freq }`: `freq` is the pitch it has as it is, and it
     *   follows the voice from there; leave it out for one with no pitch, like rain;
     * - `wave: "noise"`; or `sound`, the name of one with `loop`.
     * A loop of your own that holds so many turns, each a little different (`wave: { ..., turns: 23 }`), is not heard over and over in the same
     * order: now and then it hops to another of its turns. `once: true` beside `wave: { samples, rate }` is a part that waits for `hit`.
     *
     * Any part takes `vol` (its share, counted by power: 0.71 and 0.71 are 1; past 1 all are turned down), `cut` (Hz) with
     * `filter` ("low", "high" or "band") and `q`, and `pulse`: it beats, at the voice's `freq`
     * times `pulse.ratio` or at `pulse.rate` a second, `depth` deep (0..1), `shape` one beat of it.
     *
     * `shell: { vol, filters: [{ filter, cut, q, gain }] }` beside `parts` is what it can be heard through: a cabin, a box, a wall. `filter` is
     * "low", "high", "band", "peak" (`gain` dB more round `cut`) or "shelf" (`gain` dB more above it, less if it's under 0).
     * `set({ shell: 1 })` puts it on and 0 takes it off, without a click; off it costs nothing.
     *
     * `cut` (Hz) takes the top off all of it, and `drive` (0 up; only if the voice was made with one)
     * pushes it until it grates.
     *
     * `set({ volume, freq, pitch, cut, drive, x, y, dull, pan, ease, shell, parts: { name: { vol, freq, ratio, cut, q, rate, depth } } })`
     * changes any of it while it sounds, every frame if you like, without a click. `hit(name, { vol, pitch, wait })` plays a part
     * that is `once`, through all the voice goes through; it answers false when the voice isn't heard. `stop()` ends it. What
     * can't be heard costs nothing: it's put away, and comes back by itself. So does each loop or noise in it whose `vol` is 0:
     * a loop of your own comes back in step with the others, as if it had never stopped. `ready: true` keeps them all running.
     * @param {any} what
     * @param {any} [first]
     */
    voice(what, first = {}) {
      const named = typeof what === "string", spec = named ? { parts: { it: { sound: what } } } : what, list = Object.entries(spec?.parts ?? {});
      if (!list.length) throw new Error("fried-sound: a voice needs the name of a sound, or parts, at least one");
      if (named && !recipe(what).loop) throw new Error(`fried-sound: "${what}" is played once; one that lasts has loop: true`);
      const parts = new Map();
      for (const [name, p] of list) {
        if (p.sound !== undefined ? !recipe(p.sound).loop : p.wave !== "noise" && !TURNS[p.wave] && !Array.isArray(p.wave) && typeof p.wave !== "function" && !p.wave?.samples?.length) throw new Error(`fried-sound: the part "${name}" needs a wave (noise, ${Object.keys(TURNS).join(", ")}, a list, a function or { samples }) or a sound that has loop`);
        if (p.once && !p.wave?.samples) throw new Error(`fried-sound: the part "${name}" is heard once: it needs { samples }`);
        if (p.wave?.turns !== undefined) number(`the turns of "${name}"`, p.wave.turns, 1);
        if (p.wave?.samples) { number(`the rate of "${name}"`, p.wave.rate ?? 22050, 8000, 96000); if (p.wave.freq !== undefined) number(`the freq of "${name}"`, p.wave.freq, 0.001); }
        if (p.filter && !FILTERS[p.filter]) throw new Error(`fried-sound: a filter is ${Object.keys(FILTERS).join(", ")} (got ${p.filter})`);
        parts.set(name, { ...p, pulse: p.pulse ? { ...p.pulse } : null });
      }
      const want = { volume: 0, freq: spec.freq ?? 220, pitch: 1, cut: spec.cut ?? Infinity, drive: spec.drive ?? 0, ease: spec.ease ?? EASE, shell: 0 }, vol = named ? recipe(what).vol ?? 1 : spec.vol ?? 1;
      const shell = spec.shell ?? null;
      if (shell) for (const f of shell.filters ?? []) { if (!SHELLS[f.filter]) throw new Error(`fried-sound: a shell's filter is ${Object.keys(SHELLS).join(", ")} (got ${f.filter})`); number("the cut of a shell's filter", f.cut, 10, 24000); }
      let done = false, run = null;
      // Loops of your own are kept in step by counting, and that only holds for a change the device still has before it. For all else, as soon as it's asked to.
      const loops = [...parts.values()].some((p) => p.wave?.samples), by = () => (loops ? sure : lead);

      // Each value that can change, with where it has to be: only what differs is sent on.
      const to = (param, v, now, over) => { const first = Number.isNaN(param.is); if (!first && Math.abs(v - param.is) <= Math.abs(param.is) * 1e-4) return; param.is = v; if (first) param.p.value = v; else ease(param.p, v, now, over, by()); };
      const slot = (p) => ({ p, is: NaN });
      const beat = () => (ctx.renderQuantumSize || 128) / ctx.sampleRate, ahead = (now) => Math.ceil((now + by()) / beat() - 1e-6);
      // (A filter works its curve out again for each new value: once in 128 samples is plenty, and a quarter of the work.)
      const coarse = (p) => { try { p.automationRate = "k-rate"; } catch { /* as fine as it likes */ } return slot(p); };
      // Loops and noise are put away while they can't be heard. What has a beat or is a tone goes on: it would come back out of step.
      const rests = (p) => !spec.ready && !p.pulse && (p.wave?.samples || p.sound !== undefined || p.wave === "noise");
      function build(now, sided) {
        const out = ctx.createGain(), side = (sided && ctx.createStereoPanner?.()) || null, dim = ctx.createBiquadFilter();
        out.gain.value = 0; dim.type = "lowpass"; dim.Q.value = -6;
        dim.connect(side ?? out); side?.connect(out);
        const dry = shell ? ctx.createGain() : null;
        if (dry) { out.connect(dry); dry.connect(bus); } else out.connect(bus);
        let into = dim, drive = null;
        if (spec.drive !== undefined) { const bend = ctx.createWaveShaper(), push = ctx.createGain(); bend.curve = SOFT; push.connect(bend); bend.connect(dim); into = push; drive = slot(push.gain); }
        const all = [...parts.values()].filter((p) => !p.once).map((p) => { if (p.wave?.samples) laid(p.wave); return { p, on: null, clock: null, quiet: 0, skip: 0, hop: 0, old: null }; });
        return { fresh: true, clock: null, sided, out: slot(out.gain), cut: coarse(dim.frequency), drive, pan: side && slot(side.pan), all, into, node: out, dry: dry && slot(dry.gain), wet: null };
      }
      /** Starts one part, silent: a loop of samples where it would be by beat `k` had it never stopped. */
      function begin(it, now, k) {
        const { p, clock } = it;
        const on = { src: null, gain: null, turn: null, cut: null, q: null, beat: null, deep: null, floor: null, pulse: null, node: ctx.createGain() };
        /** @type {any} */ let src;
        if (p.wave?.samples) {
          src = ctx.createBufferSource(); src.buffer = laid(p.wave).buffer; src.loop = true;
          const t = k * beat(), own = p.wave.freq ?? 1, v = clock.at(t) / own;
          src.playbackRate.value = v;
          // (The same points as the others have, where they can still change: then it changes as they do, and a change that follows at once sets out from the same place.)
          const past = clock.line.filter((q) => q[0] <= t), last = past[past.length - 1];
          if (last?.[0] >= now + by()) src.playbackRate.setValueAtTime(last[1] / own, last[0]); else if (past.length < clock.line.length) src.playbackRate.setValueAtTime(v, t);
          tell(src.playbackRate, clock.line.slice(past.length), own);
          // (On another of its turns than last time, and for a while of no fixed length.)
          const turns = Math.floor(p.wave.turns ?? 1), long = src.buffer.duration;
          if (turns > 1) { it.skip = (it.skip + 1 + Math.floor(rng() * (turns - 1))) % turns; it.hop = now + (0.35 + 0.5 * rng()) * long / Math.max(0.1, v); }
          src.start(t, (clock.far(k) / own + it.skip / turns * long) % long);
        } else if (p.sound !== undefined || p.wave === "noise") {
          src = ctx.createBufferSource(); src.buffer = p.sound !== undefined ? take(p.sound, 0).buffer : hiss(); src.loop = true;
          if (p.sound !== undefined) on.turn = slot(src.playbackRate);
          src.start(now, rng() * src.buffer.duration);
        } else {
          src = ctx.createOscillator();
          if (TURNS[p.wave]) src.type = TURNS[p.wave]; else src.setPeriodicWave(turnOf(p.wave).wave);
          on.turn = slot(src.frequency);
          src.start(now);
        }
        let end = src;
        if (p.pulse) {
          const beats = ctx.createOscillator(), deep = ctx.createGain(), amp = ctx.createGain();
          beats.setPeriodicWave(turnOf(p.pulse.shape ?? BLOW).wave); beats.connect(deep); deep.connect(amp.gain); end.connect(amp); end = amp;
          on.beat = slot(beats.frequency); on.deep = slot(deep.gain); on.floor = slot(amp.gain); on.pulse = beats;
          beats.start(now);
        }
        if (p.filter || p.cut !== undefined) {
          const fl = ctx.createBiquadFilter(); fl.type = FILTERS[p.filter ?? "low"];
          on.cut = coarse(fl.frequency); on.q = coarse(fl.Q); end.connect(fl); end = fl;
        }
        on.src = src; on.gain = slot(on.node.gain); end.connect(on.node); on.node.connect(run.into);
        return on;
      }
      // The shell round all of it, there only while it's heard: the filters one after another, beside the straight way.
      function cover() {
        const wet = ctx.createGain(); let end = run.node, first = null;
        for (const { filter, cut, q, gain } of shell.filters ?? []) { const f = ctx.createBiquadFilter(); f.type = SHELLS[filter]; f.frequency.value = Math.min(cut, ctx.sampleRate / 2); f.Q.value = q ?? 1; if (gain !== undefined) f.gain.value = gain; end.connect(f); end = f; first ??= f; }
        end.connect(wet); wet.connect(bus); wet.gain.value = 0;
        return { gain: { p: wet.gain, is: 0 }, first: first ?? wet, last: wet, quiet: 0 };
      }
      function wrap(now, over) {
        const much = clamp(want.shell, 0, 1), slow = Math.max(over, 0.03);
        if (much > 0) run.wet ??= cover();
        else if (run.wet && !run.wet.gain.is && now > run.wet.quiet) { run.node.disconnect(run.wet.first); run.wet.last.disconnect(); run.wet = null; }
        to(run.dry, 1 - much, now, slow);
        if (run.wet) { if (much || run.wet.gain.is) run.wet.quiet = now + 10 * slow; to(run.wet.gain, much * (shell.vol ?? 1), now, slow); }
      }
      const tell = (param, points, own) => { for (const [t, v] of points) param.linearRampToValueAtTime(v / own, t); };
      function put(now) {                                    // everything where it is wanted
        const over = want.ease, most = ctx.sampleRate / 2, hz = (v) => clamp(v, 0, most), s = heard(want), k = ahead(now);
        let sum = 0;
        for (const p of parts.values()) if (!p.once) sum += (p.vol ?? 1) ** 2;
        // One count for all loops that follow the voice, and one for each that goes its own way.
        const notes = new Map(), steer = (clock, hz) => { hz = Math.max(0, hz); if (Math.abs(hz - clock.goal) > clock.goal * 1e-4) notes.set(clock, clock.steer(hz, now + by(), over)); };
        const shared = (run.clock ??= clockOf(beat(), k, [[k * beat(), Math.max(0, want.freq * want.pitch)]])), alone = (p) => !p.wave.freq || p.freq !== undefined || p.ratio !== undefined;
        for (const it of run.all) if (it.clock === shared && alone(it.p)) it.clock = shared.copy();        // (from here on its own way)
        steer(shared, want.freq * want.pitch);
        for (const it of run.all) {
          const { p } = it, loop = p.wave?.samples, top = loop ? laid(p.wave).peak : Array.isArray(p.wave) || typeof p.wave === "function" ? turnOf(p.wave).peak : 1;
          const share = (p.vol ?? 1) / Math.max(1, Math.sqrt(sum)) / top, silent = share < FAINT, f = (p.freq ?? want.freq * (p.ratio ?? 1)) * want.pitch;
          if (loop) {
            // (A loop with a pitch of its own is played as much faster as the voice is higher; one with none, as it is.)
            const pitch = p.wave.freq ? f : want.pitch;
            if (!alone(p)) it.clock = shared; else if (it.clock) steer(it.clock, pitch); else it.clock = clockOf(beat(), k, [[k * beat(), pitch]]);
            // (Where it is goes on being counted while it's silent; only one that runs has to be told.)
            const news = notes.get(it.clock), own = p.wave.freq ?? 1;
            if (news) for (const param of [it.on?.src.playbackRate, it.old?.src.playbackRate]) if (param) { if (news.forget !== null) param.cancelScheduledValues(news.forget); if (news.held) param.setValueAtTime(news.more[0][1] / own, news.more[0][0]); tell(param, news.held ? news.more.slice(1) : news.more, own); }
          }
          if (it.old && now > it.old.quiet) { it.old.src.stop(now); it.old.node.disconnect(); it.old = null; }
          if (silent && rests(p)) {
            if (!it.on) continue;
            if (it.on.gain.is) it.quiet = now + Math.max(GONE, 10 * over);
            else if (now > it.quiet) { it.on.src.stop(now); it.on.node.disconnect(); it.on = null; continue; }
          }
          // Time to hop: another of the same comes in as this one goes, both in step
          if (it.on && it.hop && now > it.hop && !it.old && !silent) { it.old = it.on; it.old.quiet = now + by() + 7 * EASE; ease(it.old.gain.p, 0, now, EASE, by()); it.on = null; }
          const fresh = !it.on, on = (it.on ??= begin(it, now, k)), { gain, turn, cut, q, beat: pulse, deep, floor } = on;
          if (fresh && !run.fresh) gain.p.value = gain.is = 0;          // (it rises as the others fall)
          to(gain, silent && rests(p) ? 0 : share, now, it.old ? EASE : over);
          if (turn) to(turn, p.sound !== undefined ? clamp(want.pitch, 0.01, 16) : hz(f), now, over);
          if (cut) { to(cut, hz(p.cut ?? most), now, over); to(q, p.q ?? (p.filter === "band" ? 1 : -3), now, over); }
          if (pulse) {
            const { mean, peak } = turnOf(p.pulse.shape ?? BLOW), d = clamp(p.pulse.depth ?? 1, 0, 1), high = mean + peak / 1.1;
            to(pulse, hz((p.pulse.rate ?? want.freq * (p.pulse.ratio ?? 1)) * want.pitch), now, over); to(deep, d / high, now, over); to(floor, 1 - d + (d * mean) / high, now, over);
          }
        }
        to(run.cut, Math.min(tone(s.dull), Math.max(10, want.cut)), now, over);
        if (run.drive) to(run.drive, (1 + Math.max(0, want.drive)) / 8, now, over);
        if (run.pan) to(run.pan, s.pan ?? 0, now, over);
        if (run.dry) wrap(now, over);
      }
      const b = {
        gain: 0,
        get runs() { return !!run; },
        apply() {
          if (!ctx || done) return;
          const now = ctx.currentTime;
          const s = heard(want);
          let g = sound.on ? s.gain * vol : 0;
          if (!(g >= least)) g = 0;
          // (A panner makes the middle 3 dB quieter, so only what has a side goes through one.)
          if (run && g && s.pan !== null && !run.sided) putAway(now);
          if (!run) {
            if (!g) return;
            if (asleep || ctx.state !== "running") { if (asleep) whenAwake(() => true); return; }
            run = build(now, s.pan !== null);
          }
          if (g) put(now);
          run.fresh = false;
          const was = b.gain;
          b.gain = g;
          if (was !== g) { ease(run.out.p, g, now, g ? want.ease : EASE, by()); share(now, by()); }
          if (!g) { putAway(now); linger(); }
        },
      };
      function putAway(now) { const old = run; run = null; b.gain = 0; ease(old.out.p, 0, now, EASE, by()); const srcs = old.all.flatMap(({ on, old: gone }) => [on?.src, on?.pulse, gone?.src]).filter(Boolean); for (const q of srcs) q.stop(now + GONE); if (srcs[0]) srcs[0].onended = () => old.node.disconnect(); else old.node.disconnect(); }
      lasting.add(b);
      const handle = {
        set(next = {}) {
          if (done) return handle;
          for (const k of ["volume", "freq", "pitch", "cut", "drive", "x", "y", "dull", "pan", "ease", "shell"]) if (next[k] !== undefined) { if (Number.isNaN(next[k]) || typeof next[k] !== "number") throw new Error(`fried-sound: ${k} is a number (got ${next[k]})`); want[k] = next[k]; }
          for (const [name, change] of Object.entries(next.parts ?? {})) {
            const p = parts.get(name);
            if (!p) throw new Error(`fried-sound: this voice has no part "${name}": ${[...parts.keys()].join(", ")}`);
            if (change.wave !== undefined && change.wave !== p.wave) throw new Error(`fried-sound: the part "${name}" keeps the wave it was made with; make another voice`);
            for (const k of ["vol", "freq", "ratio", "cut", "q"]) if (Number.isFinite(change[k])) p[k] = change[k];
            if (p.pulse) for (const k of ["rate", "depth"]) if (Number.isFinite(change[k])) p.pulse[k] = change[k];
          }
          b.apply();
          return handle;
        },
        /** Plays a part that is `once`: `vol` beside its own, `pitch` (1 is as made), `wait` seconds. False when the voice isn't heard now. */
        hit(name, { vol: much = 1, pitch = 1, wait = 0 } = {}) {
          const p = parts.get(name);
          if (!p?.once) throw new Error(`fried-sound: this voice has no part "${name}" that is heard once: ${[...parts].filter(([, q]) => q.once).map(([n]) => n).join(", ")}`);
          if (!run || !ctx) return false;
          const { buffer, peak } = laid(p.wave), src = ctx.createBufferSource(), g = ctx.createGain();
          src.buffer = buffer; src.playbackRate.value = clamp(pitch, 0.1, 8); g.gain.value = (p.vol ?? 1) * much / peak;
          src.connect(g); g.connect(run.into); src.onended = () => g.disconnect(); src.start(ctx.currentTime + by() + Math.max(0, wait));
          return true;
        },
        /** Whether it sounds now. */
        get sounding() { return !!run; },
        stop() { want.volume = 0; b.apply(); done = true; lasting.delete(b); },
      };
      return handle.set(first);
    },
    /**
     * `on` (true or false), `volume` (0..1), and `dull` (0..1): how much of the top is taken off all of it at once, as under water. Turned off it stops what
     * sounds, and the device with it. `aside` (0..0.8): the part of the whole that is kept for what comes in at `out`; the rest get so much less.
     * @param {{ on?: boolean, volume?: number, dull?: number, aside?: number }} [next]
     */
    set({ on: next, volume: v, dull: d, aside: a } = {}) {
      if (a !== undefined) aside = number("aside", a, 0, 0.8);
      if (v !== undefined) volume = number("volume", v, 0, 1);
      if (d !== undefined && d !== under) { under = number("dull", d, 0, 1); cover(); }
      if (v === undefined && next === undefined) return sound;
      if (next !== undefined) sound.on = !!next;
      loudness();
      if (next !== undefined && ctx) {
        if (sound.on) { sound.wake(); linger(); }
        else {
          const now = ctx.currentTime;
          for (const b of lasting) b.apply();
          for (const p of playing) p.src.stop(now + GONE);
          playing = [];
          clearTimeout(timer);
          timer = setTimeout(() => { if (ctx && !sound.on) ctx.suspend(); }, GONE * 2000);
          timer?.unref?.();
        }
      }
      return sound;
    },
    /** Ends it for good and gives the device back. */
    close() { sound.on = false; closed = true; clearTimeout(timer); lasting.clear(); playing = []; const c = ctx; ctx = null; broken = true; c?.close?.(); },
  };
  return sound;
}

// ---- fire and water that are heard

/** How a ground of fire and water sounds: the defaults of `soundElements`. */
export const ELEMENT_SOUNDS = Object.freeze({
  roar: 1,             // how loud a big fire's low roar is
  crackles: 14,        // crackles a second off a big fire
  crackle: 1,          // how loud they are
  pops: 0.15,          // 0..1, how many of them are the deeper pop of a log
  half: 12,            // how many burning characters, right here, are half of a big fire
  wick: 0.3,           // what a lit wick counts for, beside a burning character; 0 for a candle that burns in silence
  hiss: 1,             // how loud water is that puts a fire out
  snuff: 1,            // a wick that goes out
  flare: 1,            // and one that catches
});

/**
 * Lets a ground of `fried-elements` be heard: what burns roars and crackles, water that puts it out
 * hisses, wicks catch and go out. Call `update()` after each `world.update` that took a step, and
 * `stop()` when you're done with that ground. It only reads the ground. With a `hearing` on the
 * sound (as big as the ground) it takes the ground's walls and everything is heard from its place.
 * Options: any of `ELEMENT_SOUNDS`; `seed`.
 */
export function soundElements(sound, world, opts = {}) {
  const rules = { ...ELEMENT_SOUNDS }, rng = dice(opts.seed ?? 7), bed = sound.voice("roar"), { cols, n } = world;
  /** @type {number[]} */ const cells = [];
  /** @type {number[]} */ const sums = [];           // what burns, and how loud all of it is up to there
  let due = 0;
  // One of them, the likelier the louder it is here.
  const any = () => { const at = rng() * sums[sums.length - 1]; let a = 0, b = sums.length - 1; while (a < b) { const m = (a + b) >> 1; if (sums[m] > at) b = m; else a = m + 1; } return cells[a]; };
  const it = {
    get rules() { return { ...rules }; },
    set(next = {}) { for (const k of Object.keys(ELEMENT_SOUNDS)) if (next[k] !== undefined) rules[k] = number(k, next[k], 0); return it; },
    /** `dt`: the seconds that went by (a tenth). */
    update(dt = 0.1) {
      const ear = sound.hearing;
      if (ear && (ear.cols !== cols || ear.rows !== world.rows)) throw new Error(`fried-sound: the hearing is ${ear.cols} x ${ear.rows} and the ground ${cols} x ${world.rows}`);
      if (!sound.awake) { if (sound.on) bed.set({ volume: 0 }); due = 0; return it; }
      ear?.setWalls(world.wall);
      const field = ear?.field, { burn, happened } = world, loud = (i) => (field ? field.gain[i] : 1);
      // Everything that burns, by how loud it is here.
      let sum = 0, side = 0, dim = 0;
      cells.length = sums.length = 0;
      const wide = ear ? ear.rules.wide * 2 : 1, ex = ear ? ear.x : 0;
      const add = (i, much) => {
        const g = much * loud(i);
        if (!(g > 0)) return;
        sum += g;
        if (ear) { side += g * clamp(((i % cols) - ex) / wide, -1, 1); dim += g * field.dull[i]; }
        cells.push(i); sums.push(sum);
      };
      if (world.burning) for (let i = 0; i < n; i++) if (burn[i] > 0) add(i, burn[i]);
      if (rules.wick > 0) for (const w of world.wicks) { const x = Math.floor(w.x), y = Math.floor(w.y); if (w.lit && x >= 0 && y >= 0 && x < cols && y < world.rows) add(y * cols + x, rules.wick * w.power); }
      const big = sum / (sum + rules.half), steps = (v) => Math.round(v * 8) / 8;
      bed.set({ volume: Math.min(1, rules.roar * Math.round(big * 16) / 16), pan: sum ? steps(side / sum) : 0, dull: sum ? steps(dim / sum) : 0 });
      const put = (name, i, much, wait = 0) => sound.play(name, { ...(ear ? { x: i % cols, y: Math.floor(i / cols) } : {}), volume: Math.min(1, much), wait });
      // Crackles, each at a moment of its own.
      due = Math.min(3, due + rules.crackles * big * dt * (0.4 + 1.2 * rng()));
      for (; due >= 1; due--) if (cells.length) put(rng() < rules.pops ? "pop" : "crackle", any(), rules.crackle * (0.35 + 0.65 * rng() * rng()), rng() * dt);
      // Water on fire: one hiss for all that went out at this step, where it's heard best.
      let most = -1, wet = 0;
      for (const i of happened.doused) { wet += loud(i); if (most < 0 || loud(i) > loud(most)) most = i; }
      if (most >= 0) put("hiss", most, rules.hiss * Math.min(1, 0.35 + 0.15 * Math.sqrt(wet)));
      for (const [ids, name, much] of /** @type {[number[], string, number][]} */ ([[happened.out, "snuff", rules.snuff], [happened.lit, "flare", rules.flare]])) for (const id of ids) {
        const w = world.wicks.find((q) => q.id === id);
        if (w) put(name, clamp(Math.floor(w.y), 0, world.rows - 1) * cols + clamp(Math.floor(w.x), 0, cols - 1), much);
      }
      return it;
    },
    /** Silence: for a ground that's put away. */
    stop() { bed.stop(); },
  };
  return it.set(opts);
}

// ---- the wind that something fast hears

/** How the wind sounds past something that flies or falls: the defaults of `soundWind`. */
export const WIND = Object.freeze({
  volume: 1,           // how loud it is at `full`
  full: 1,             // the speed, in the game's own measure, at which it's as loud and as full as it gets
  rise: 1.2,           // how steeply it gets louder on the way there: 1 is evenly, 2 is as in the open air
  tone: 0.8,           // how high all of it lies, whatever the speed: 1 is lighter, 1.3 for something small, 0.6 is a rumble that a phone's loudspeaker has little of
  gusts: 0.25,         // 0..1, how far it drops by itself now and then, over a second or so
  flutter: 0.3,        // 0..1, how much it beats against the ears, some 5 to 10 times a second
  swell: 0.15,         // seconds it takes to come up
  fade: 0.25,          // and to die away
});

// White noise in three lengths that share no measure, so that together they don't come round again within an hour. It lies under 4,000 Hz, which is all that's wanted of it,
// and nothing under some 80, which only few loudspeakers play and all of them pay for.
/** @type {Float32Array[] | null} */ let airs = null;
const LAPS = [39989, 47981, 55987];
/** What a wind is made of: how high each goes (Hz) and how much of it there is, standing nearly still and at full speed. */
const LAYERS = /** @type {const} */ ({ low: [240, 0.6, 0.38], body: [600, 0.6, 0.76], air: [1300, 0.1, 0.5] });
/** One of them. (Twice round, so that its end goes on into its start.) */
function gust(n, k) {
  const any = dice(k + 31), a = Float32Array.from({ length: n }, () => any() * 2 - 1), step = 1 - Math.exp((-TAU * 80) / 8000);
  let low = 0;
  for (let i = 0; i < n; i++) low += step * (a[i] - low);
  for (let i = 0; i < n; i++) { low += step * (a[i] - low); a[i] -= low; }
  return a;
}
/** Goes up and down between -1 and 1 for ever, about `t` once, and never the same way: numbers from a seed with smooth ways between them. */
const sway = (t, seed) => { const i = Math.floor(t), a = dice(seed + i * 7919)(), b = dice(seed + (i + 1) * 7919)(); return 2 * (a + (b - a) * smooth(t - i)) - 1; };

/**
 * The wind past something fast: low soft noise that gets louder and fuller with the speed, and no higher. Call
 * `update({ speed }, seconds)` every frame, with `speed: 0` once it lies still (it dies away, and then costs nothing), and `stop()`
 * when it's no longer needed. `speed` is in the game's own measure: `full` says which one is the fastest.
 * With it go `x`, `y`, `pan`, `dull` and `volume`, as for any voice. Options: any of `WIND`; `seed`.
 */
export function soundWind(sound, { seed = 5, ...opts } = {}) {
  const rules = { ...WIND };
  airs ??= LAPS.map(gust);
  const names = /** @type {(keyof typeof LAYERS)[]} */ (Object.keys(LAYERS)), parts = {}, change = {};
  names.forEach((name, k) => { parts[name] = { wave: { samples: airs?.[k], rate: 8000 }, cut: LAYERS[name][0], vol: LAYERS[name][1] }; change[name] = { vol: 0, cut: 0 }; });
  // (Three that let the low through and nothing that lets a band through: there's nothing in it that can whistle.)
  const voice = sound.voice({ cut: 1800, parts });
  let v = 0, time = 0, beat = 0;
  const it = {
    get rules() { return { ...rules }; },
    /** How fast it sounds now, 0..1: it follows the speed by `swell` and `fade`. */
    get speed() { return v; },
    get sounding() { return voice.sounding; },
    set(next = {}) {
      for (const k of Object.keys(WIND)) if (next[k] !== undefined) rules[k] = number(k, next[k], k === "full" ? 1e-9 : k === "tone" || k === "rise" ? 0.1 : 0, k === "gusts" || k === "flutter" ? 1 : k === "tone" ? 8 : Infinity);
      return it;
    },
    /** `dt`: the seconds since the last one. */
    update({ speed = 0, volume = 1, ...place } = {}, dt = 1 / 60) {
      const to = clamp(number("speed", Math.abs(speed), 0) / rules.full, 0, 1), over = to > v ? rules.swell : rules.fade;
      v = over > 0 ? v + (to - v) * (1 - Math.exp((-3 * dt) / over)) : to;
      if (to === 0 && v < 0.02) v = 0;
      time += dt; beat += dt * (5 + 5 * v);
      // A lull is wind that is slower for a moment, so all of it follows; what beats is mostly the low of it.
      const fast = v * (1 - 0.5 * rules.gusts * (1 - 0.7 * sway(time * 0.9, seed) - 0.3 * sway(time * 2.3, seed + 1))), knock = 1 + rules.flutter * sway(beat, seed + 2), much = fast;
      for (const name of names) { const [cut, least, most] = LAYERS[name]; change[name].vol = (least + (most - least) * much) * (name === "low" ? knock : 1 + (knock - 1) * 0.4); change[name].cut = cut * rules.tone; }
      voice.set({ ...place, cut: 1800 * rules.tone, volume: clamp(rules.volume * volume * fast ** rules.rise, 0, 1), parts: change });
      return it;
    },
    stop() { voice.stop(); },
  };
  return it.set(opts);
}
