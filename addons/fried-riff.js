// fried-riff.js -- optional addon: music that is written down as text and goes along with a game.
//
//   const band = createBand(sound, {                       // a player of fried-sound, with your own sounds in it
//     bpm: 150,
//     layers: { kick: { sound: "kick", vol: 0.4 }, bass: { sound: "bass", vol: 0.3, one: true } },
//     riffs: {
//       calm:  { kick: "x... .... x... ....", bass: "0... .... 3... 5..." },
//       storm: { kick: "x.x. x.x. x.x. x.xx", bass: "00.0 0.00 33.3 55.7" },
//     },
//   });
//   band.start({ riff: "calm" });
//   band.update();                                         // every picture
//   band.set({ riff: "storm", bpm: 170 });                 // from the next bar on, and no note is higher for it
//   band.set({ layers: { bass: 0 } }, "beat");             // one of them holds still from the next beat on
//   band.stop();                                           // now
//
// And it goes along with how hard things are: a layer with `heat: [0.3, 0.5]` is silent up to 0.3 and wholly there from 0.5 on.
//
//   band.set({ heat: danger }, "beat");                    // 0 to 1, every picture if you like
//
// A character is a step: `x` a hit, `X` a louder one, `0` to `9` and `a` to `w` a note, so many half tones over the sound as it is, `-` lets go of
// what sounds, `.` nothing new. Blanks and `|` are there for the eye.
//
// It writes a little ahead, each note at its very moment on the device's clock, so a picture that comes late isn't heard. When something changes,
// what was written past that point is taken back and written again. The sounds are ordinary ones: they share the room with the rest of the game, and a
// hush, `dull`, the volume and `on` go for them too.

const SOON = 0.03;                                          // seconds: nothing nearer than this is changed
const NOTES = "0123456789abcdefghijklmnopqrstuvw";
const UNITS = ["step", "beat", "bar"];

/** The steps of a line: null for nothing new, "-", or { up, loud }. */
function read(text, where) {
  const steps = [];
  for (const c of String(text)) {
    if (c === " " || c === "|" || c === "\n") continue;
    if (c === ".") steps.push(null); else if (c === "-") steps.push("-"); else if (c === "x" || c === "X") steps.push({ up: 0, loud: c === "X" ? 1 : 0.7, hard: c === "X" });
    else if (NOTES.includes(c)) steps.push({ up: NOTES.indexOf(c), loud: 1 }); else throw new Error(`fried-riff: ${where} is written with x X . - 0 to 9 and a to w (got "${c}")`);
  }
  if (!steps.length) throw new Error(`fried-riff: ${where} has no steps`);
  return steps;
}
const HEATS = 50;                                           // so many steps of it between 0 and 1: for each new one what was written is written again
/** How much of a layer there is at a heat: none under the first, all from the second on; and with four, less from the third on, none from the fourth. */
function part(at, heat) {
  if (!at) return 1;
  const [from, full, going = Infinity, gone = Infinity] = at, up = heat >= full ? 1 : heat <= from ? 0 : (heat - from) / (full - from);
  return Math.min(up, heat <= going ? 1 : heat >= gone ? 0 : (gone - heat) / (gone - going));
}
const number = (what, v, least, most = Infinity) => { if (!(Number.isFinite(v) && v >= least && v <= most)) throw new Error(`fried-riff: ${what} is a number from ${least}${most < Infinity ? ` to ${most}` : " up"} (got ${v})`); return v; };

/**
 * A band on a player of `fried-sound`.
 * - `layers`: its players by name: `{ sound, vol, pan, one }`. `sound` is the name of a sound; `one`: it holds one note at a time, each until the next or a `-`.
 *   And if you like:
 *   - `sound: { 0: "low", 12: "high" }`: several pitches of it, by the note they were made at; each note takes the nearest. `hard`: the sound of an `X`.
 *   - `slide` (with `one`): seconds in which it gets to a note from the one before, unless a `-` stood between them or it was the same. `from`: seconds of a sound's beginning that are left out then.
 *   - `lasts`: a drone. Its `sound` is one with `loop`. It goes on, through every riff, until its line there has another note or a `-`, or there is no line for it.
 *   - `swell`: how much louder and softer it gets (0..1) as something turns, once in `turn` beats (2): a wheel, a breath.
 *   - `heat`: [from, full] or [from, full, going, gone], 0..1: how much of it there is at the band's `heat`.
 * - `riffs`: by name, a line of steps for each layer that plays in it. A line that is shorter than the longest is played again.
 * - `bpm`, `beats` to a bar (4), `div` steps to a beat (4), `volume`, `ahead` (seconds it writes ahead: more than a picture ever takes), `group` (for `sound.cut`).
 */
export function createBand(sound, { layers, riffs, bpm = 120, beats = 4, div = 4, volume = 1, heat = 0, ahead = 0.5, group = "band" }) {
  number("beats", beats, 1, 64); number("div", div, 1, 64); number("ahead", ahead, 0.05, 10);
  const names = Object.keys(layers ?? {}), songs = new Map(), size = { step: 1, beat: div, bar: beats * div };
  if (!names.length) throw new Error("fried-riff: a band needs layers, at least one");
  const known = new Set(sound.names), roots = new Map();
  for (const n of names) {
    const { sound: own, hard, slide, from, one, lasts, swell, turn, heat: at } = layers[n];
    const list = (own && typeof own === "object" ? Object.entries(own) : [[0, own]]).map(([up, name]) => ({ up: Number(up), name }));
    if (!list.length || list.some(({ up }) => !Number.isFinite(up))) throw new Error(`fried-riff: the sounds of "${n}" go by the note they were made at: { 0: "low", 12: "high" }`);
    for (const { name } of hard === undefined ? list : [...list, { name: hard }]) if (!known.has(name)) throw new Error(`fried-riff: the layer "${n}" needs the name of a sound (got ${name})`);
    if (slide !== undefined && !one) throw new Error(`fried-riff: "${n}" slides from one note to the next, so it holds one at a time: one: true`);
    if (lasts && list.length > 1) throw new Error(`fried-riff: "${n}" lasts, so it is one sound`);
    number(`the slide of "${n}"`, slide ?? 0, 0); number(`from of "${n}"`, from ?? 0, 0); number(`the swell of "${n}"`, swell ?? 0, 0, 1); number(`the turn of "${n}"`, turn ?? 1, 0.01);
    if (at && !([2, 4].includes(at.length) && at.every((v, i) => v >= 0 && v <= 1 && (!i || v >= at[i - 1])))) throw new Error(`fried-riff: the heat of "${n}" is [from, full] or [from, full, going, gone], each 0 to 1 and none under the one before`);
    roots.set(n, list);
  }
  for (const [name, lines] of Object.entries(riffs ?? {})) {
    for (const n of Object.keys(lines)) if (!layers[n]) throw new Error(`fried-riff: the riff "${name}" has a line for "${n}", which is no layer: ${names.join(", ")}`);
    songs.set(name, Object.entries(lines).map(([n, text]) => ({ layer: n, steps: read(text, `"${n}" in "${name}"`) })));
  }
  if (!songs.size) throw new Error("fried-riff: a band needs riffs, at least one");

  // What goes on from step 0, and what changes at which step. (So whatever was taken back is written again as it has to be there.)
  let base = { step: 0, time: 0, bpm, riff: songs.keys().next().value, from: 0, levels: /** @type {Record<string, number>} */ ({}), volume, heat };
  /** @type {{ step: number, change: any }[]} */ let changes = [];
  let playing = false, begun = false, delay = 0, written = 0, end = Infinity, lost = false, awake = () => {};
  // What lasts: each with its voice and the note it's on. `heard`: the step up to which their lines are read. `asked`: the heat it was last told.
  const drones = names.filter((n) => layers[n].lasts).map((name) => ({ name, note: /** @type {any} */ (null), voice: /** @type {any} */ (null) }));
  let heard = -1, asked = heat;

  const each = (s) => 60 / s.bpm / div;
  const moved = (s, { step, change }) => ({ step, time: s.time + (step - s.step) * each(s), bpm: change.bpm ?? s.bpm, riff: change.riff ?? s.riff, from: change.riff === undefined ? s.from : step, levels: change.layers ? { ...s.levels, ...change.layers } : s.levels, volume: change.volume ?? s.volume, heat: change.heat ?? s.heat });
  /** What holds at a step. */
  function state(n) { let s = base; for (const c of changes) { if (c.step > n) break; s = moved(s, c); } return s; }
  const timeOf = (n) => { const s = state(n); return s.time + (n - s.step) * each(s); };
  /** Which step it is at a moment, with its fraction. */
  function stepAt(t) { let s = base; for (const c of changes) { const next = moved(s, c); if (next.time > t) break; s = next; } return s.step + (t - s.time) / each(s); }
  const following = (unit) => { if (!UNITS.includes(unit)) throw new Error(`fried-riff: when is ${UNITS.join(", ")} or now (got ${unit})`); return Math.max(0, Math.ceil(stepAt(sound.time + SOON) / size[unit] - 1e-6) * size[unit]); };

  function check(/** @type {any} */ { riff, bpm: b, layers: l, volume: v, heat: h }) {
    if (riff !== undefined && !songs.has(riff)) throw new Error(`fried-riff: there is no riff "${riff}": ${[...songs.keys()].join(", ")}`);
    if (b !== undefined) number("bpm", b, 1, 1000); if (v !== undefined) number("volume", v, 0); if (h !== undefined) number("heat", h, 0, 1);
    for (const n of Object.keys(l ?? {})) { if (!layers[n]) throw new Error(`fried-riff: there is no layer "${n}": ${names.join(", ")}`); number(n, l[n], 0); }
  }
  /** All that is written from a step on is taken back. What sounds goes on. */
  function back(n) { if (n < written) { sound.cut({ group, at: timeOf(n) - 1e-4, ringing: false }); written = n; } }

  /** How loud a layer is, `n` steps into the music. */
  function loudness(name, s, n) {
    const it = layers[name], turning = it.swell ? 1 + it.swell * Math.sin((2 * Math.PI * n) / div / (it.turn ?? 2)) : 1;
    return (it.vol ?? 1) * (s.levels[name] ?? 1) * s.volume * part(it.heat, s.heat) * turning;
  }
  /** The note that step `k` of a line slides away from: the one before, if that is still held and is another. `most`: how many steps back there are. */
  function before(steps, k, most) {
    for (let far = 1; far < steps.length && far <= most; far++) {
      const was = steps[(k - far + steps.length) % steps.length];
      if (was) return was === "-" || was.up === steps[k].up ? null : was;
    }
    return null;
  }
  function write(n) {
    const s = state(n), at = timeOf(n);
    for (const { layer, steps } of songs.get(s.riff) ?? []) {
      const it = layers[layer], k = (n - s.from) % steps.length, note = steps[k];
      if (!note || note === "-" || it.lasts) continue;
      const loud = loudness(layer, s, n);
      if (!(loud > 0)) continue;
      let long;
      if (it.one) { let far = 1; while (far < steps.length && steps[(k + far) % steps.length] === null) far++; long = far * each(s); }
      const list = roots.get(layer); let root = list[0];
      for (const r of list) if (Math.abs(r.up - note.up) < Math.abs(root.up - note.up)) root = r;
      const pitch = (up) => Math.min(8, Math.max(0.1, 2 ** ((up - root.up) / 12))), was = it.slide ? before(steps, k, n - s.from) : null;
      sound.play(note.hard && it.hard ? it.hard : root.name, {
        at, group, long, pan: it.pan, pitch: pitch(note.up), volume: Math.min(1, loud * note.loud),
        ...(was ? { slide: { pitch: pitch(was.up), over: Math.min(it.slide, 0.6 * long) }, from: it.from } : {}),
      });
    }
  }
  /** What lasts: on to the note that is due, and as loud as it has to be now. */
  function hold(now) {
    const at = stepAt(now), n = Math.floor(at + 1e-6);
    if (!drones.length || n < 0) return;
    for (let k = Math.max(heard + 1, n - 256); k <= n; k++) {
      const s = state(k), lines = songs.get(s.riff) ?? [];
      if (k >= s.from) for (const d of drones) { const line = lines.find((l) => l.layer === d.name), note = line ? line.steps[(k - s.from) % line.steps.length] : "-"; if (note) d.note = note === "-" ? null : note; }
    }
    heard = Math.max(heard, n);
    const s = state(n);
    for (const d of drones) {
      if (d.note) d.voice ??= sound.voice(layers[d.name].sound, { ease: 0.05, pan: layers[d.name].pan });
      d.voice?.set(d.note ? { pitch: 2 ** (d.note.up / 12), volume: Math.min(1, loudness(d.name, s, at) * d.note.loud) } : { volume: 0 });
    }
  }
  function rest() { for (const d of drones) { d.voice?.stop(); d.voice = d.note = null; } heard = -1; }
  function over() { playing = begun = false; rest(); awake(); awake = () => {}; }

  const band = {
    /** Whether it plays (or will, once there is a sound device). */
    get playing() { return playing; },
    /** How many steps, beats or bars have gone by, with the fraction; under 0 until the first note. For whatever moves along. */
    get step() { return begun ? stepAt(sound.time) : -1; },
    get beat() { return begun ? stepAt(sound.time) / div : -1; },
    get bar() { return begun ? stepAt(sound.time) / size.bar : -1; },
    /** How many steps into its riff it is, with the fraction. */
    get into() { const n = band.step; return n < 0 ? 0 : n - state(n).from; },
    /** What is heard now. */
    get riff() { return state(Math.max(0, band.step)).riff; },
    get bpm() { return state(Math.max(0, band.step)).bpm; },
    /** How hard things are, as it plays now. */
    get heat() { return state(Math.max(0, band.step)).heat; },
    /** The moment on `sound.time` at which the next "step", "beat" or "bar" begins, for a sound of your own on it: `sound.play("crash", { at: band.next("bar") })`. */
    next(unit = "bar") { return begun ? timeOf(following(unit)) : 0; },
    /** From the beginning: `riff`, `bpm`, `layers`, `volume` and `heat` as in `set`, and `wait`, seconds until the first note. Before the first tap it waits for the sound device. */
    start(/** @type {any} */ { wait = 0.05, ...now } = {}) {
      check(now); number("wait", wait, 0);
      if (playing) { sound.cut({ group }); rest(); }
      if (now.heat !== undefined) asked = now.heat;
      base = moved({ ...base, step: 0, time: 0, from: 0 }, { step: 0, change: now }); changes = [];
      if (!playing) awake = sound.keep();
      playing = true; begun = false; delay = wait; written = 0; end = Infinity;
      return band.update();
    },
    /**
     * `riff` (it starts at its beginning), `bpm`, `layers` (how loud each is, 0 for not at all: `{ lead: 0 }`), `volume` and `heat` (0..1), all of it from the next "bar", "beat"
     * or "step" on. What isn't said stays as it is. The same `heat` again costs nothing, so a game can say it every picture.
     */
    set(change = {}, when = "bar") {
      check(change);
      if (change.heat !== undefined) {
        const h = Math.round(change.heat * HEATS) / HEATS, same = h === asked; asked = h;
        if (same && Object.keys(change).length === 1) return band;
        change = { ...change, heat: h };
      }
      if (!begun) { base = moved(base, { step: 0, change }); return band; }
      const n = following(when), later = changes.findIndex((c) => c.step > n), at = later < 0 ? changes.length : later, last = changes[at - 1];
      back(n);
      // (Two for the same step are one: a dial that is turned would pile them up.)
      if (last?.step === n) last.change = { ...last.change, ...change, layers: last.change.layers || change.layers ? { ...last.change.layers, ...change.layers } : undefined };
      else changes.splice(at, 0, { step: n, change });
      return band.update();
    },
    /** Ends it: "now", all of it, or with the next "bar", "beat" or "step". `ring`: what sounds then may ring out. */
    stop(when = "now", { ring = false } = {}) {
      if (!playing) return band;
      if (when === "now" || !begun) { sound.cut({ group, ringing: !ring }); over(); return band; }
      end = Math.min(end, following(when)); back(end);
      if (!ring) sound.cut({ group, at: timeOf(end) });
      return band;
    },
    /** Every picture. */
    update() {
      if (!playing) return band;
      if (!sound.on) { lost = begun; return band; }         // (what was written is gone then)
      if (!sound.awake) return band;
      const now = sound.time;
      if (!begun) { begun = true; base.time = now + delay; }
      if (now >= timeOf(Math.min(end, 1e9)) && end < Infinity) { over(); return band; }
      while (changes.length && moved(base, changes[0]).time <= now) base = moved(base, /** @type {any} */ (changes.shift()));
      // (After a long gap it's in again on the next step, and makes up for nothing.)
      if (lost || timeOf(written) < now) { lost = false; written = Math.max(0, Math.ceil(stepAt(now + SOON) - 1e-6)); }
      while (written < end && timeOf(written) < now + ahead) write(written++);
      hold(now);
      return band;
    },
  };
  check({ bpm, volume, heat });
  return band;
}
