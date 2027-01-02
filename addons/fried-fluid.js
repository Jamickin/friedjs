// fried-fluid.js -- optional addon: a water engine, in character cells.
//
// Water you can stir, small enough for a phone. It has a surface: a push piles
// the water up ahead of it, the heap runs out as a wave, and every bit of
// water the wave passes under is taken along. So a stroke drags the water
// beside it, sends a swell across the whole sea, and leaves eddies curling in
// its wake; waves bounce off walls and rocks and come back. Ink poured in is
// carried along, thins and fades.
//
// `draw` turns that into characters: dense ones where the ink is thick
// (@ # %), thin ones at its edges (. , :), slanted along a stream (/ - \ |),
// and a colour stepped down a ramp, never blended (unless you ask: `smooth`). Give it a `sea` and it
// draws the open water too: long dark swells whose very characters are
// dragged along by the current and lit by the waves. A colour always follows
// something the water is doing (how thick the ink, how fast the water, which
// way it spins, how steep the wave), so it never changes at random.
//
//   const water = createFluid(cols, rows, { halfLife: 6 });
//   // a finger went from (x0, y0) to (x1, y1), in cells, over dt seconds:
//   water.stir(x0, y0, x1, y1, { dt, ink: 0 });
//   // a fixed number of times a second (8 looks like an old game):
//   water.step(1 / 8);
//   water.draw(grid, { inks: [ramp0, ramp1, ramp2], sea: { colors: dark } });
//   renderer.draw(grid);
//
// Left alone it can still run: `current` gives the sea a slow stream of its own
// that never takes quite the same course twice, and parts round whatever is in
// it. `foam` whitens the water where it breaks: on a wave's crest, at the foot
// of a rock, down the wake behind it; flecks ride the stream and show its way.
// Rocks can be dragged, thrown, dropped in and sunk (`holdRock`, `moveRock`,
// `letGo`, `addRock`, `removeRock`); they knock into each other and the
// edges. One made with `float: true` drifts on the current, bobs and rolls on
// the waves, and is nudged by each ring that reaches it.
//
// Walls are given a character at a time (`setWalls`), for a room, a street or a ditch: water
// goes along them, and through a gap.
//
// Tip it and it runs: `gravityX` and `gravityY` are which way is down along the water,
// and may change at every step, as a phone in a hand does. With open edges it is a
// river, and `bed`, the ground under it, keeps it to a speed; between walls it runs to
// the low side, sloshes back and settles there, like a tank. Nothing in such a flow is
// drawn beforehand: water shears off round a rock, curls in behind it, first one way and
// then the other, and those eddies stir the water they drift through.
//
//   water.set({ borders: "open", gravityY: 4, bed: 0.02 }); // a river, down the page
//
// How it works: the shallow water equations on a staggered grid. A character
// is about twice as tall as it is wide, so one square of water is two
// characters across and one down; the ink is kept per character. Each step
// lets the water drag its neighbours (viscosity), feeds the eddies a little
// of what the grid loses (swirl), runs the waves in as many small steps as
// they need, then carries the velocities, the surface, the sea and the ink
// along. There is no pressure to solve for, which is where such engines
// spend their time: the waves are the pressure. Steps are stable however
// long, so a slow phone takes fewer, not an explosion.
//
// Plain data, runs in Node: the same pushes give the same water. ASCII only.
// Colours are 0xRRGGBB integers.
import { mixColor } from "./fried-grid.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mod = (a, n) => ((a % n) + n) % n;

/** What the edges do: keep the water in, let it out, or bring it back in on the other side. */
export const BORDERS = Object.freeze(["walls", "open", "wrap"]);
/** What an ink's colour can follow: how thick it is, how fast the water runs, which way it spins. */
export const FOLLOWS = Object.freeze(["ink", "speed", "spin"]);

/** The glyphs ink is drawn in, thinnest first: bands of a few glyphs of about one weight. ASCII only. */
export const INK_GLYPHS = Object.freeze([
  Object.freeze([".", ",", "'", "`"]),
  Object.freeze([":", ";", "-", "~"]),
  Object.freeze(["=", "+", "~", "i"]),
  Object.freeze(["*", "o", "x", "c"]),
  Object.freeze(["%", "&", "o", "S"]),
  Object.freeze(["#", "%", "@", "&"]),
]);
// A rock, from its dark side to its lit one.
const ROCK_GLYPHS = Object.freeze([":", "-", "=", "*", "%", "#", "@"]);
const LIT = ROCK_GLYPHS.length, FLOAT = 16;   // (in rockShade, a float's shades start at FLOAT)
const WALL = 255;                             // (and there: a wall, which the page draws itself)
const ROCK_CODES = ROCK_GLYPHS.map((c) => c.charCodeAt(0));
// Foam, thin to thick, and a fleck on the stream: its head by heading, then its tail.
const FOAM = [".'", "'*", "*o", "o%"].map((g) => [...g].map((c) => c.charCodeAt(0)));
const ARMS = 2, DRAIN = 0.08;
const FLECK = "'".charCodeAt(0), TAIL = 8;
// One swell of the sea, trough to crest and down again: its shade, and its character in three
// hands, so a crest is broken water and not a ruled line. (Sixteen of them: draw counts on it.)
const SWELL = Object.freeze([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 2, 1, 1, 0, 0, 0]);
const SWELL_GLYPHS = [". ..--~~~~--.. .", ".. .._-=~=~.-.. ", " ...,~~-=--~. .."].map((g) => [...g].map((c) => c.charCodeAt(0)));
// Water above the swell: a wave's lit face, brighter as it's steeper.
const CREST = ["~-~=", "=~^=", "^=*^", "*^#*"].map((g) => [...g].map((c) => c.charCodeAt(0)));
// The stroke for a heading, an eighth of a turn at a time: right, down-right, down, down-left, ...
const STREAK = ["-", "\\", "|", "/", "-", "\\", "|", "/"].map((c) => c.charCodeAt(0));
const HEAD_X = [1, 1, 0, -1, -1, -1, 0, 1], HEAD_Y = [0, 1, 1, 1, 0, -1, -1, -1];

const code = (ch) => (typeof ch === "string" ? ch.charCodeAt(0) : ch);
/** A cell's own number, 0..1, always the same: which glyph of a band it takes. */
function hash2(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth hills and hollows, 0..1, a square of them to each whole step. */
function noise(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, fx = a * a * (3 - 2 * a), fy = b * b * (3 - 2 * b), h = (i, j) => hash2(x0 + i + seed * 101, y0 + j + seed * 57);
  return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy;
}

/**
 * Water over a cols x rows grid of characters. Options (all but `inks` can be
 * changed later with `set`):
 * - `inks`: how many inks can be in it at once (default 3).
 * - `viscosity`: 0 (thin as water) .. 1 (thick as honey). Default 0.1.
 * - `speed`: how fast time runs in it (default 1).
 * - `halfLife`: seconds until half the ink has gone (default 6; Infinity keeps it).
 * - `stirLife`: seconds until half the movement has died away (default 6).
 * - `swirl`: 0..1, how lively the eddies stay (default 0.35).
 * - `waves`: how fast a wave runs, in rows a second (default 28): the faster, the
 *   further and sooner a push is felt.
 * - `waveLife`: seconds until half a wave's height has gone (default 2.5).
 * - `borders`: "walls" (default), "open" or "wrap".
 * - `maxSpeed`: rows a second nothing runs faster than (default 60).
 * - `current`: rows a second the sea runs by itself (default 0: it lies still). Inside
 *   walls it goes round and round in two wandering turns, with a stream between them;
 *   with open or joined edges it runs on through.
 * - `foam`: 0..1, how readily the water breaks into foam (default 0: never).
 * - `gravityX`, `gravityY`: which way is downhill, and how steeply: rows a second faster
 *   each second, right and down (default 0: it lies flat). Between walls the water runs to
 *   the low side, piles up there, sloshes and settles, like a tank tipped over; with open
 *   edges it is a river, coming in at the high side and leaving at the low one.
 * - `bed`: how much the ground under it holds it back: the share of its speed water gives
 *   up for every row it runs (default 0). With gravity it sets how fast a river gets:
 *   the square root of gravity / bed, or a little under. It's uneven, so a river has fast
 *   threads and slack water, and eddies turn between them.
 * - `whirlLife`: seconds until half the turn of a whirlpool has gone (default 0: none form). What `stir` takes
 *   round and round, clockwise or not, is gathered into one round whirl that goes on
 *   turning by itself: a dip with two arms of foam, that draws in what floats, drifts with the
 *   current and breaks on a rock. A stroke that doesn't go round leaves the water as it always did.
 * And two for `update`, which `set` leaves alone:
 * - `rate`: how many steps a second it takes (default 8).
 * - `smooth`: fried-smooth's setting: drawn between its steps, which stay the same. Left out: 8-bit.
 */
export function createFluid(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 3 && Number.isInteger(rows) && rows > 3)) throw new Error(`fried-fluid: water needs whole cols and rows above 3 (got ${cols} x ${rows})`);
  const count = opts.inks ?? 3;
  if (!(Number.isInteger(count) && count >= 1 && count <= 8)) throw new Error(`fried-fluid: inks is how many inks there are, 1 to 8 (got ${count})`);

  const soft = opts.smooth ?? null, rate = opts.rate > 0 ? opts.rate : 8;
  if (soft && (typeof soft.part !== "function" || typeof soft.frame !== "function" || typeof soft.color !== "function")) throw new TypeError(`fried-fluid: smooth is createSmooth({ value: 0.5 }), from fried-smooth.js, and got ${JSON.stringify(soft)}`);
  const easy = () => soft !== null && soft.value > 0;
  /** @type {any} */ let past = null;   // the water before its last step, kept only for `smooth`
  /** @type {any} */ let mid = null;    // and what lies between that and now
  let part = 1, moved = false, last = null, shown = null;   // how far on from it the picture is, and `update`'s clock

  const o = { viscosity: 0.1, speed: 1, halfLife: 6, stirLife: 6, swirl: 0.35, waves: 28, waveLife: 2.5, borders: "walls", maxSpeed: 60, current: 0, foam: 0, gravityX: 0, gravityY: 0, bed: 0, whirlLife: 0 };
  // nx x ny squares of water. u is kept on their left and right sides, v on their tops and bottoms.
  let nx = 0, ny = 0, U = 0;
  let u, v, u2, v2;                 // sides: (nx + 1) x ny and nx x (ny + 1)
  let cu, cv, curl, fast;           // squares: the velocity in the middle, its spin, its speed
  let right, below;                 // the side after each square, wrapped round when the edges are
  let solid, su, sv;                // squares: 1 where a rock is, and how fast that rock moves
  let high, high2;                  // squares: how far the surface stands above its level (0), as a share of the depth
  let freeU, freeV;                 // sides: 1 where there is water on both
  let slidX, slidY, slidX2, slidY2; // squares: how far the water there has come from where it lay, in squares
  let from, partX, partY;           // characters: which character its ink came from, and how far past it
  let inkTop = 0, inkEnd = -1;      // the rows with ink in them
  const live = new Uint8Array(count);
  let phase, hand, dice;            // characters: its place in the swell, its set of glyphs, its own number
  let rockShade;                    // characters: 0 for water, or 1 + how lit the rock is there
  let gloom;                        // characters: 1 in a rock's shadow on the water
  let runU, runV;                   // sides: the sea's own current, which its movement dies away to
  let heavy = false;                // whether gravity or a bed is at work: none of the next few lines are used until then
  let level, wave;                  // squares: the surface with its waves smoothed out, and how far they stand above it
  let rough;                        // squares: how the bed holds the water back there, about 1
  let riverX = 0, riverY = 0;       // how fast the same water runs with nothing in its way: what comes in at an open edge
  let ranX = 0, ranY = 0;           // how far that has carried the sea
  let pulled = 0;                   // how much gravity has changed since that was last begun
  let rested = 0;                   // seconds since it was last pushed or tipped another way
  let restless = 0;                 // seconds left to feel a change of gravity, before the water may call itself calm
  let time = 0, course = -1;        // seconds of water time, and when the current's course was last worked out
  let white, white2, whitest = 0;   // squares: foam, and the most there is anywhere
  let shore = [];                   // squares of water against a rock
  let flecks = new Float32Array(0), fleckLife = new Float32Array(0), shed = 0; // TAIL places each, in squares; how long each has left
  let rocks = [];
  /** @type {Uint8Array | null} */ let walls = null;   // characters: 1 where a wall stands (null: none anywhere, and none of it costs anything)
  /** @type {Float32Array[]} */ let inks = [];
  /** @type {Float32Array[]} */ let inks2 = [];
  let most = new Float32Array(count);   // the thickest each ink is anywhere (0: none, so it costs nothing)
  /** @type {Float32Array[]} */ let glow = [];
  let blur = new Float32Array(0);
  let quick = 0, ticks = 0, steep = 0, slid = 0;
  let spin = new Float32Array(0), spin2 = spin, psi = spin, psi2 = spin, far2 = spin;   // corners: the turning a stroke left there, and room to work in
  let worked = new Uint8Array(0);   // corners: 1 where the water was pushed since the last step
  /** @type {{ x: number, y: number, fromX: number, fromY: number, way: number, turned: number, age: number }[]} */
  let trails = [];                  // the strokes going on: where each is, which way it went, and how far it has turned lately
  let pushed = false;               // whether any of it was
  let turning = 0;                  // the most of that there is anywhere (0: none, and it costs nothing)
  /** @type {{ x: number, y: number, r: number, spin: number, turn: number }[]} */
  let eyes = [];                    // the middle of each whirl, in squares: how wide it is, how fast it turns there, how far it has
  /** @type {{ x: number, y: number, r: number, much: number, age: number, over: number, ink: number, amount: number, pour: number }[]} */
  let springs = [];                 // where water is welling up now
  let fresh = 0;                    // 1 at a push, halved every stirLife: how much the eddies are fed

  function alloc() {
    nx = Math.ceil(cols / 2); ny = rows; U = nx + 1;
    u = new Float32Array(U * ny); u2 = new Float32Array(U * ny);
    v = new Float32Array(nx * (ny + 1)); v2 = new Float32Array(nx * (ny + 1));
    const n = nx * ny, m = cols * rows;
    cu = new Float32Array(n); cv = new Float32Array(n); curl = new Float32Array(n); fast = new Float32Array(n);
    solid = new Uint8Array(n); su = new Float32Array(n); sv = new Float32Array(n);
    rockShade = new Uint8Array(m);
    inks = Array.from({ length: count }, () => new Float32Array(m));
    inks2 = Array.from({ length: count }, () => new Float32Array(m));
    glow = Array.from({ length: count }, () => new Float32Array(n));
    blur = new Float32Array(n);
    most = new Float32Array(count);
    high = new Float32Array(n); high2 = new Float32Array(n);
    freeU = new Float32Array(U * ny); freeV = new Float32Array(nx * (ny + 1));
    slidX = new Float32Array(n); slidY = new Float32Array(n); slidX2 = new Float32Array(n); slidY2 = new Float32Array(n);
    from = new Int32Array(m); partX = new Float32Array(m); partY = new Float32Array(m);
    inkTop = rows; inkEnd = -1;
    gloom = new Uint8Array(m); white = new Float32Array(n); white2 = new Float32Array(n); whitest = 0; shore = [];
    runU = new Float32Array(U * ny); runV = new Float32Array(nx * (ny + 1)); course = -1;
    level = new Float32Array(n); wave = new Float32Array(n); rough = new Float32Array(n);
    const k = U * (ny + 1);
    spin = new Float32Array(k); spin2 = new Float32Array(k); psi = new Float32Array(k); psi2 = new Float32Array(k); far2 = new Float32Array(k); worked = new Uint8Array(k); turning = 0; pushed = false; springs = []; eyes = []; trails = [];
    riverX = riverY = ranX = ranY = 0;
    // Shoals and channels, from the length of a rock to a good part of the water.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) rough[j * nx + i] = Math.pow(4, 2 * (0.6 * noise(i / 17, j / 17, 3) + 0.4 * noise(i / 7, j / 7, 8)) - 1);
    const fl = Math.min(400, Math.round(m / 60));
    flecks = new Float32Array(fl * TAIL * 2); fleckLife = new Float32Array(fl); shed = 0;
    phase = new Uint8Array(m); hand = new Uint8Array(m); dice = new Uint8Array(m);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const at = y * cols + x;
      // Long swells: their crests wander across the water, and lie closer together further away.
      phase[at] = mod(Math.floor(y * (1.5 - 0.7 * (y / rows)) + 5 * Math.sin(x * 0.045 + y * 0.03) + 2.4 * Math.sin(x * 0.11 - y * 0.07)), SWELL.length);
      hand[at] = Math.floor(hash2(x + 7, y + 3) * SWELL_GLYPHS.length);
      dice[at] = Math.floor(hash2(x, y) * 256);
    }
    quick = steep = slid = 0;
    past = mid = null; part = 1;
    edges();
    openings();
  }

  // The water as it is before a step, kept to draw between it and the next. Its arrays are made once.
  const KEPT = () => [cu, cv, curl, fast, high, slidX, slidY, white, level, wave, flecks, fleckLife, ...inks];
  function keepPast(dt) {
    const now = KEPT();
    if (!past) { past = { of: now.map((a) => new Float32Array(a.length)) }; mid = now.map((a) => new Float32Array(a.length)); }
    for (let k = 0; k < now.length; k++) past.of[k].set(now[k]);
    Object.assign(past, { ranX, ranY, most: most.slice(), steep, slid, whitest, quick, turning, dt, eyes: eyes.map((e) => ({ of: e, x: e.x, y: e.y, r: e.r, spin: e.spin, turn: e.turn })) });
    if (turning > 0) (past.spin ??= new Float32Array(spin.length)).set(spin);
  }
  // The whirls on the way from there to here: each goes on round by as much of the step. One that is new comes up, one that is gone goes down.
  function turned(f) {
    const all = eyes.map((e) => {
      const a = past.eyes.find((p) => p.of === e), to = (k) => a[k] + (e[k] - a[k]) * f;
      return a ? { x: to("x"), y: to("y"), r: to("r"), spin: to("spin"), turn: to("turn") } : { ...e, spin: e.spin * f, turn: e.turn - e.spin * 0.5 * past.dt * (1 - f) };
    });
    for (const a of past.eyes) if (!eyes.includes(a.of)) all.push({ ...a, spin: a.spin * (1 - f), turn: a.turn + a.spin * 0.5 * past.dt * f });
    return all;
  }
  // Has `paint` draw the water `part` of the way from there to here, and puts everything back.
  function between(paint) {
    const was = KEPT(), own = { ranX, ranY, most, steep, slid, whitest, quick }, f = part;
    const use = (a, i) => { [cu, cv, curl, fast, high, slidX, slidY, white, level, wave, flecks, fleckLife] = a; inks = a.slice(12); ({ ranX, ranY, most, steep, slid, whitest, quick } = i); };
    for (let k = 0; k < was.length; k++) {
      const a = past.of[k], b = was[k], to = mid[k];
      if (k === 10) {
        // (A fleck that has begun again somewhere else is there at once.)
        for (let q = 0; q < fleckLife.length; q++) { const back = fleckLife[q] > past.of[11][q]; for (let z = q * TAIL * 2, end = z + TAIL * 2; z < end; z++) to[z] = back ? b[z] : a[z] + (b[z] - a[z]) * f; }
      } else if (k === 11) to.set(b);
      else for (let q = 0; q < to.length; q++) to[q] = a[q] + (b[q] - a[q]) * f;
    }
    const way = (a, b, size) => a + (mod(b - a + size / 2, size) - size / 2) * f, more = (name) => Math.max(past[name], own[name]);
    use(mid, { ranX: way(past.ranX, ranX, nx * 2), ranY: way(past.ranY, ranY, ny * 2), most: most.map((m, k) => Math.max(m, past.most[k])), steep: more("steep"), slid: more("slid"), whitest: more("whitest"), quick: more("quick") });
    const whirls = { spin, turning, eyes };
    if (turning > 0 || past.turning > 0) {
      const a = past.turning > 0 ? past.spin : null, b = turning > 0 ? spin : null, to = past.midSpin ??= new Float32Array(spin.length);
      for (let q = 0; q < to.length; q++) { const z = a ? a[q] : 0; to[q] = z + ((b ? b[q] : 0) - z) * f; }
      eyes = turned(f); spin = to; turning = Math.max(turning, past.turning);
    }
    try { return paint(); } finally { use(was, own); ({ spin, turning, eyes } = whirls); }
  }
  const BETWEEN = () => part < 1 && past !== null;

  // Which side or square is next to which, at the edges too.
  function edges() {
    const wrap = o.borders === "wrap";
    right = new Int32Array(nx); below = new Int32Array(ny);
    for (let i = 0; i < nx; i++) right[i] = i + 1 === nx && wrap ? 0 : i + 1;
    for (let j = 0; j < ny; j++) below[j] = j + 1 === ny && wrap ? 0 : j + 1;
  }

  // Where water can pass from one square to the next.
  function openings() {
    const wrap = o.borders === "wrap";
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
      const a = i ? i - 1 : wrap ? nx - 1 : -1, b = i < nx ? i : wrap ? 0 : -1;
      freeU[j * U + i] = a >= 0 && b >= 0 && !solid[j * nx + a] && !solid[j * nx + b] ? 1 : 0;
    }
    for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
      const a = j ? j - 1 : wrap ? ny - 1 : -1, b = j < ny ? j : wrap ? 0 : -1;
      freeV[j * nx + i] = a >= 0 && b >= 0 && !solid[a * nx + i] && !solid[b * nx + i] ? 1 : 0;
    }
  }

  // With the edges joined, the last side is the first one: kept the same.
  function join() {
    if (o.borders !== "wrap") return;
    for (let j = 0; j < ny; j++) u[j * U + nx] = u[j * U];
    for (let i = 0; i < nx; i++) v[ny * nx + i] = v[i];
  }

  // A number that isn't one (NaN, for the most part, out of a game's own sum) would spread through all of the water in a few steps and leave nothing of it: what was asked
  // for is left out then, and said once.
  const said = new Set();
  function odd(what, numbers) {
    for (const k in numbers) if (!Number.isFinite(numbers[k])) {
      if (!said.has(what + k)) { said.add(what + k); console.warn(`fried-fluid: ${what} was given ${k} ${numbers[k]}, which is no number to work with, so nothing was done.`); }
      return true;
    }
    return false;
  }

  // How far along the straight way from one place to another (in characters) no wall is in the
  // way: 1 is all of it. A step across a corner between two wall characters is stopped too, so
  // a wall one character thick holds at any slant. (`carryInk` and `carryFlow` ask it for what is carried far
  // enough to leave its character, and only for that: most of the water isn't.)
  function walled(x, y) {
    if (o.borders === "wrap") { x = mod(x, cols); y = mod(y, rows); }
    return x >= 0 && y >= 0 && x < cols && y < rows && /** @type {Uint8Array} */ (walls)[y * cols + x] === 1;
  }
  function clearTo(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
    let px = Math.floor(x0), py = Math.floor(y0);
    for (let q = 1; q <= n; q++) {
      const x = Math.floor(x0 + (dx * q) / n), y = Math.floor(y0 + (dy * q) / n);
      if (walled(x, y) || (x !== px && y !== py && walled(x, py) && walled(px, y))) return (q - 1) / n;
      px = x; py = y;
    }
    return 1;
  }

  // The sea's own course: a stream function, so as much always flows in as out. It wanders:
  // each part of it swells and fades in its own time, and the whole is never the same twice.
  function chart() {
    course = time;
    const k = o.current, T = time, w = nx, h = ny, pi = Math.PI, sin = Math.sin;
    if (!(k > 0)) { runU.fill(0); runV.fill(0); return; }
    const psi = new Float32Array((w + 1) * (h + 1));
    if (o.borders === "walls") {
      // Two turns, side by side across the shorter way, with the stream between them; one more
      // turn over both sways it, and two smaller ones bend it.
      const tall = h >= w, len = k * (tall ? w : h) / (2 * pi);
      const a = 0.8 + 0.2 * sin(T / 37), b = 0.75 * sin(T / 23 + 0.6), c = 0.5 * sin(T / 31 + 1.2), d = 0.4 * sin(T / 17 + 2);
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const p = (tall ? i / w : j / h) * pi, q = (tall ? j / h : i / w) * pi;
        const f = a * sin(2 * p) * Math.sqrt(sin(q) < 0 ? 0 : sin(q)) + b * sin(p) * sin(q) + c * sin(p) * sin(2 * q) + d * sin(2 * p) * sin(3 * q);
        psi[j * (w + 1) + i] = (tall ? f : -f) * len;
      }
    } else {
      // Straight through, down and across, swinging slowly, with eddies that fit the joined edges.
      const way = 1.15 + 0.5 * sin(T / 41) + 0.25 * sin(T / 19 + 1), cx = Math.cos(way) * k * 0.8, cy = sin(way) * k * 0.8, e = k * 0.45 * Math.min(w, h) / (2 * pi);
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const p = (i / w) * 2 * pi, q = (j / h) * 2 * pi;
        psi[j * (w + 1) + i] = cx * j - cy * i + e * (sin(p + T / 29) * sin(q - T / 23) + 0.5 * sin(2 * p - T / 17) * sin(q + 1));
      }
    }
    for (let j = 0; j < h; j++) for (let i = 0; i <= w; i++) runU[j * U + i] = psi[(j + 1) * (w + 1) + i] - psi[j * (w + 1) + i];
    for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) runV[j * w + i] = -(psi[j * (w + 1) + i + 1] - psi[j * (w + 1) + i]);
  }
  // Movement dies away to the current, not to a standstill.
  function flowOn(keep) {
    const give = 1 - keep, a = u, b = v, ra = runU, rb = runV;
    for (let q = 0; q < a.length; q++) a[q] += ra[q] * give;
    for (let q = 0; q < b.length; q++) b[q] += rb[q] * give;
  }

  // Nothing flows through a wall or a rock; beside a moving rock the water goes with it.
  function hold() {
    if (o.borders === "walls") {
      for (let j = 0; j < ny; j++) { u[j * U] = 0; u[j * U + nx] = 0; }
      for (let i = 0; i < nx; i++) { v[i] = 0; v[ny * nx + i] = 0; }
    }
    if (rocks.length || walls) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = j * nx + i;
        if (!solid[c]) continue;
        u[j * U + i] = su[c]; u[j * U + right[i]] = su[c];
        v[j * nx + i] = sv[c]; v[below[j] * nx + i] = sv[c];
      }
    }
    join();
  }

  // Water drags the water beside it along: each side takes on some of its neighbours' speed.
  // Thin water does it a little, thick water at once. (On a slope
  // it is left thinner: there a current has to be able to curl round behind what it meets.)
  function smooth(dt) {
    const k = ((heavy ? 0.3 : 1.5) + o.viscosity * o.viscosity * 48) * dt;
    if (k <= 0.002) return;
    const passes = Math.min(6, Math.ceil(k / 0.2)), a = Math.min(0.2, k / passes);
    for (let p = 0; p < passes; p++) {
      spread(u, u2, U, ny, a); let s = u; u = u2; u2 = s;
      spread(v, v2, nx, ny + 1, a); s = v; v = v2; v2 = s;
    }
  }
  function spread(from, to, w, h, a) {
    for (let y = 0; y < h; y++) {
      const up = (y ? y - 1 : 0) * w, r = y * w, dn = (y + 1 < h ? y + 1 : y) * w;
      for (let x = 0; x < w; x++) {
        const c = from[r + x], l = x ? from[r + x - 1] : c, q = x + 1 < w ? from[r + x + 1] : c;
        to[r + x] = c + a * (l + q + from[up + x] + from[dn + x] - 4 * c);
      }
    }
  }

  // The velocity in the middle of each square, its speed and its spin.
  function middle() {
    const w = nx, W = U, H = ny, uu = u, vv = v, a0 = cu, b0 = cv, f = fast, z = curl;
    let top = 0;
    for (let j = 0; j < H; j++) for (let i = 0, c = j * w, r = j * W; i < w; i++, c++, r++) {
      const a = (uu[r] + uu[r + 1]) * 0.5, b = (vv[c] + vv[c + w]) * 0.5, s = Math.sqrt(a * a + b * b);
      a0[c] = a; b0[c] = b; f[c] = s;
      if (s > top) top = s;
    }
    quick = top;
    for (let j = 0; j < H; j++) {
      const up = j ? -w : 0, dn = j + 1 < H ? w : 0;
      for (let i = 0, c = j * w; i < w; i++, c++) z[c] = (b0[i + 1 < w ? c + 1 : c] - b0[i ? c - 1 : c] - a0[c + dn] + a0[c + up]) * 0.5;
    }
  }

  // Carrying things along a grid blurs the eddies away; this pushes each one round again
  // (vorticity confinement: a push along the edge of a spin, in its own direction). Fed for
  // ever, small eddies would never die and the water never rest: so less and less, after a push.
  function feed(dt) {
    const e = o.swirl * 9 * dt * Math.max(fresh, Math.min(0.6, o.current * 0.12), heavy ? Math.min(0.6, quick * 0.05) : 0);
    if (e <= 1e-4) return;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i, w = curl[c];
      if ((w < 0 ? -w : w) < 0.4) continue;
      const gx = Math.abs(curl[c + 1]) - Math.abs(curl[c - 1]), gy = Math.abs(curl[c + nx]) - Math.abs(curl[c - nx]);
      const len = Math.sqrt(gx * gx + gy * gy) + 1e-3;
      const fx = (gy / len) * w * e * 0.5, fy = (-gx / len) * w * e * 0.5;
      const r = j * U + i;
      u[r] += fx; u[r + 1] += fx;
      v[c] += fy; v[c + nx] += fy;
    }
  }

  // Whirls. Left to the steps alone, turning water loses its turn to the grid in a second or two,
  // and what the eddies are fed draws it in to a speck. So what a push sets turning is noted, corner
  // by corner (how fast it turns: its vorticity), carried along with the water and slowly forgotten
  // (`whirlLife`); and water that turns slower than is noted there is turned on a little. Each
  // such turn is worked out as a stream function, so it heaps the water up nowhere. The dip in
  // the middle, the arms and the drift of it are the water's own doing.
  function whirl(dt) {
    const life = o.whirlLife, w = nx, H = ny, W = U, uu = u, vv = v, S = spin, T = spin2;
    pushed = false;
    if (!(life > 0)) { if (turning > 0) { S.fill(0); worked.fill(0); turning = 0; eyes = []; } return; }
    const keep = Math.pow(0.5, dt / life), take = 1 - Math.exp(-dt * 8), far = 3;
    let most = 0;
    for (let j = 1; j < H; j++) for (let i = 1; i < w; i++) {
      const c = j * W + i, at = j * w + i;
      let z = 0;
      if (turning > 0) {
        // What was upstream of it comes along.
        let x = i - (uu[c] + uu[c - W]) * 0.5 * dt, y = j - (vv[at] + vv[at - 1]) * 0.5 * dt;
        if (x < 0) x = 0; else if (x > w) x = w; if (y < 0) y = 0; else if (y > H) y = H;
        const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * W + x0, px = x0 < w ? 1 : 0, py = y0 < H ? W : 0;
        z = ((S[p] * (1 - fx) + S[p + px] * fx) * (1 - fy) + (S[p + py] * (1 - fx) + S[p + py + px] * fx) * fy) * keep;
      }
      if (worked[c]) {
        // Only what goes round: a stroke shears the water beside it just as hard, but that isn't a whirl.
        // (Looked at some way across, so the finger's own wobble isn't taken for one.)
        const l = i > far ? far : i - 1, q = i + far < w ? far : w - 1 - i, n = j > far ? far : j - 1, m = j + far < H ? far : H - 1 - j;
        const vx = (vv[at + q] - vv[at - 1 - l]) / (l + q + 1), uy = (uu[c + m * W] - uu[c - W - n * W]) / (n + m + 1), ux = (uu[c + q] + uu[c + q - W] - uu[c - l] - uu[c - l - W]) / (2 * (l + q) || 1);
        const turn = vx - uy, bend = vx + uy, more = (worked[c] === 1) === turn > 0 && turn * turn > bend * bend + 4 * ux * ux ? turn : 0;
        z += (more - z) * take;
        worked[c] = 0;
      }
      if ((z < 0 ? -z : z) < 0.04 || solid[at] || solid[at - 1] || solid[at - w] || solid[at - w - 1]) z = 0;
      T[c] = z;
      if (z < 0) z = -z;
      if (z > most) most = z;
    }
    spin = T; spin2 = S; turning = most;
    watch(dt);
    if (!(most > 0)) return;
    // How far short of it the water is...
    const need = spin2;
    for (let j = 1; j < H; j++) for (let i = 1; i < w; i++) {
      const c = j * W + i, at = j * w + i, z = T[c];
      let d = 0;
      if (z !== 0) { const turn = vv[at] - vv[at - 1] - uu[c] + uu[c - W]; d = z > 0 ? (turn < z ? z - turn : 0) : turn > z ? z - turn : 0; }
      need[c] = d;
    }
    // ...and the push that makes it up, spread out as far as it has to be: worked out on every
    // other corner first, which reaches twice as far for a quarter of the work, and then on all.
    // (An even number of passes: a grid's checkerboard is left alone.)
    const cw = w >> 1, ch = H >> 1;
    let A = psi, B = psi2;
    A.fill(0); B.fill(0);
    for (let j = 1; j < ch; j++) for (let i = 1; i < cw; i++) {
      const c = 2 * (j * W + i);
      far2[j * W + i] = need[c] + (need[c - 1] + need[c + 1] + need[c - W] + need[c + W]) * 0.5 + (need[c - W - 1] + need[c - W + 1] + need[c + W - 1] + need[c + W + 1]) * 0.25;
    }
    for (let p = 0; p < 12; p++) {
      for (let j = 1; j < ch; j++) for (let c = j * W + 1, end = j * W + cw; c < end; c++) B[c] = (A[c - 1] + A[c + 1] + A[c - W] + A[c + W] + far2[c]) * 0.25;
      const t = A; A = B; B = t;
    }
    B.fill(0);
    for (let j = 1; j < H; j++) for (let i = 1; i < w; i++) {
      const c = (j >> 1) * W + (i >> 1), r = i & 1, d = j & 1 ? W : 0;
      if (i > 2 * cw || j > 2 * ch) continue;
      B[j * W + i] = (A[c] + A[c + r] + A[c + d] + A[c + d + r]) * 0.25;
    }
    for (let p = 0; p < 2; p++) {
      const t = A; A = B; B = t;
      for (let j = 1; j < H; j++) for (let c = j * W + 1, end = j * W + w; c < end; c++) B[c] = (A[c - 1] + A[c + 1] + A[c - W] + A[c + W] + need[c]) * 0.25;
    }
    psi = B; psi2 = A;
    const P = psi;
    for (let j = 0; j < H; j++) for (let i = 1; i < w; i++) { const c = j * W + i; uu[c] += (P[c + W] - P[c]) * freeU[c]; }
    for (let j = 1; j < H; j++) for (let i = 0; i < w; i++) { const c = j * W + i; vv[j * w + i] -= (P[c + 1] - P[c]) * freeV[j * w + i]; }
  }

  // The eye of each whirl: kept in the middle of what turns round it, a handful at most.
  function watch(dt) {
    const W = U, S = spin, widest = Math.max(3, Math.min(nx, ny) * 0.15), keep = Math.pow(0.5, dt / o.whirlLife);
    // (The mean of what turns the same way within reach of a place: where its middle is, how much, how far it reaches.)
    const middleOf = (e, reach) => {
      const way = e.spin < 0 ? -1 : 1;
      let all = 0, x = 0, y = 0, far = 0, top = 0;
      for (let j = Math.max(1, Math.ceil(e.y - reach)); j <= Math.min(ny - 1, e.y + reach); j++) for (let i = Math.max(1, Math.ceil(e.x - reach)); i <= Math.min(nx - 1, e.x + reach); i++) {
        const z = S[j * W + i] * way, d = (i - e.x) * (i - e.x) + (j - e.y) * (j - e.y);
        if (z <= 0 || d > reach * reach) continue;
        if (z > top) top = z;
        all += z; x += z * i; y += z * j; far += z * d;
      }
      if (!(all > 0)) { e.spin = 0; return; }
      e.x = x / all; e.y = y / all;
      // (As a round hill of it would: this wide, and this high in the middle, but never more than there is.)
      e.r = clamp(Math.sqrt(far / all), 1.5, widest);
      e.spin = way * Math.min(top, all / (Math.PI * e.r * e.r));
    };
    for (const e of eyes) {
      const c = Math.min(ny - 1, e.y | 0) * nx + Math.min(nx - 1, e.x | 0);
      e.x = clamp(e.x + cu[c] * dt * 0.5, 1, nx - 1); e.y = clamp(e.y + cv[c] * dt * 0.5, 1, ny - 1);
      // (The grid blurs it a little at every step, and that isn't the water's doing: it keeps nearly all it had,
      // unless there is much less of it left, as when it meets a rock.)
      const wide = e.r, had = e.spin * keep;
      middleOf(e, e.r * 2.2 + 1);
      if (e.spin && e.spin / had < 1) { const lost = 1 - Math.exp(-dt * (e.spin / had < 0.4 ? 3 : 0.3)); e.spin = had + (e.spin - had) * lost; e.r = wide + (e.r - wide) * lost; }
      // (Carried out over an open edge, it's gone.)
      if (o.borders !== "walls" && (e.x < 2 || e.y < 2 || e.x > nx - 2 || e.y > ny - 2)) e.spin = 0;
      e.turn += e.spin * 0.5 * dt;
    }
    eyes = eyes.filter((e, k) => Math.abs(e.spin) > 0.2 && !eyes.some((o, q) => q < k && Math.hypot(o.x - e.x, o.y - e.y) < (o.r + e.r) * 1.2));
    // What was stirred by hand is ragged, and has water turning the other way all round it, which
    // would tear it in two: it gathers into one round whirl.
    const gather = 1 - Math.exp(-dt * 2.5);
    for (const e of eyes) {
      const reach = e.r * 2.8;
      for (let j = Math.max(1, Math.ceil(e.y - reach)); j <= Math.min(ny - 1, e.y + reach); j++) for (let i = Math.max(1, Math.ceil(e.x - reach)); i <= Math.min(nx - 1, e.x + reach); i++) {
        const d = ((i - e.x) * (i - e.x) + (j - e.y) * (j - e.y)) / (e.r * e.r), c = j * W + i, at = j * nx + i;
        if (d > 7.84 || solid[at] || solid[at - 1] || solid[at - nx] || solid[at - nx - 1]) continue;
        S[c] += (e.spin * Math.exp(-d) - S[c]) * gather;
      }
    }
    if (!(turning > 1) || eyes.length >= 6) return;
    let top = 1, at = -1;
    for (let j = 2; j < ny - 1; j += 2) for (let i = 2; i < nx - 1; i += 2) {
      const z = S[j * W + i], a = z < 0 ? -z : z;
      if (a > top && !eyes.some((e) => (e.x - i) * (e.x - i) + (e.y - j) * (e.y - j) < e.r * e.r * 9)) { top = a; at = j * W + i; }
    }
    if (at < 0) return;
    const e = { x: at % W, y: (at / W) | 0, r: 4, spin: S[at], turn: 0 };
    for (const reach of [5, 9, 12]) if (e.spin) middleOf(e, reach);
    if (Math.abs(e.spin) > 0.7) eyes.push(e);
  }

  // How thick ink shows there, for a whirl: it lies along the arms, with open water between them and
  // none in the eye. Without this, ink stirred round and round is one bright disc and the whirl under it unseen.
  function wound(x0, x1, y0, y1) {
    const x = (x0 + x1) / 4, y = (y0 + y1) / 2;
    for (const e of eyes) {
      const dx = x - e.x, dy = y - e.y, d = Math.sqrt(dx * dx + dy * dy) / e.r;
      if (d > 2.6) continue;
      const way = e.spin < 0 ? -1 : 1, arm = Math.cos(ARMS * (Math.atan2(dy, dx) - e.turn * 0.55 + way * d * 1.5));
      const strong = Math.min(1, Math.abs(e.spin) * 0.7) * Math.min(1, (2.6 - d) / 0.8);
      return 1 - strong * (1 - clamp(0.5 + arm * 0.9, 0, 1) * clamp((d - 0.15) * 4, 0, 1));
    }
    return 1;
  }

  // The surface: water piles up where more flows in than out, and a slope pushes the water
  // down it (the shallow water equations). That is all a wave is, and it is how a push
  // reaches the rest of the water: a swell runs out ahead of it and takes the water it
  // passes under along, bounces off the walls and the rocks, and comes back. It also keeps
  // the flow honest: water can't bunch up for long, so there is nothing else to solve.
  // Waves run `waves` rows a second, so a step is cut into as many small ones as they need.
  function surge(dt) {
    const c = o.waves, wrap = o.borders === "wrap", open = o.borders === "open";
    const n = Math.max(1, Math.ceil(dt * c * 1.7)), t = dt / n, k = t * c * c;
    // (Everything a loop reads is held in a name of its own: this is where the time goes.)
    const w = nx, W = U, H = ny, last = w * H, uu = u, vv = v, h = high, fu = freeU, fv = freeV, ru0 = runU, rv0 = runV, mx = riverX, my = riverY;
    // How much the surface falls from a square to the next when it is at rest: level, downhill of here is deeper.
    const [sx, sy] = lie();
    // A whirl drains: water goes down its eye, and the rest is drawn in after it, and all that floats.
    const wells = [];
    for (const e of eyes) {
      const pull = DRAIN * Math.abs(e.spin) * 0.5 * e.r * 2 * Math.PI * e.r;
      mouth(wells, e.x, e.y, 1.5, -pull * t);
    }
    // And where something fell in, it wells up: gently, then hard, then gently, and sinks back a little.
    for (const p of springs) {
      const gone = (age) => { const k = clamp(age / p.over, 0, 1); return 0.5 - 0.5 * Math.cos(Math.PI * k); };
      mouth(wells, p.x, p.y, p.r, (p.much * (gone(p.age + dt) - gone(p.age))) / n);
      p.age += dt;
    }
    for (let q = 0; q < n; q++) {
      for (let z = 0; z < wells.length; z += 2) { const at = wells[z]; h[at] = clamp(h[at] + wells[z + 1], -1.2, 1.6); }
      // The slope pushes the water...
      for (let j = 0, r = 0, ru = 0; j < H; j++, r += w, ru += W) {
        let before = h[r];
        if (wrap) { uu[ru] -= k * fu[ru] * (before - h[r + w - 1] - sx); uu[ru + w] = uu[ru]; }
        else if (open) { uu[ru] = ru0[ru] + mx - c * before; uu[ru + w] = ru0[ru + w] + mx + c * h[r + w - 1]; }
        for (let at = r + 1, side = ru + 1, end = r + w; at < end; at++, side++) { const a = h[at]; uu[side] -= k * fu[side] * (a - before - sx); before = a; }
      }
      for (let at = w; at < last; at++) vv[at] -= k * fv[at] * (h[at] - h[at - w] - sy);
      if (wrap) for (let i = 0; i < w; i++) { vv[i] -= k * fv[i] * (h[i] - h[last - w + i] - sy); vv[last + i] = vv[i]; }
      else if (open) for (let i = 0; i < w; i++) { vv[i] = rv0[i] + my - c * h[i]; vv[last + i] = rv0[last + i] + my + c * h[last - w + i]; }
      // ...and where more flows in than out, it rises.
      for (let j = 0, at = 0, side = 0; j < H; j++, side++) for (let i = 0; i < w; i++, at++, side++) h[at] -= t * (uu[side + 1] - uu[side] + vv[at + w] - vv[at]);
    }
    if (heavy) return even(dt, sx, sy);
    // Ripples a square or two long are the grid's, not the water's: smoothed off, or they'd feed
    // on each other and the sea would never rest.
    const z = high2;
    spread(h, z, w, H, 0.05);
    high = z; high2 = h;
    const keep = Math.pow(0.5, dt / o.waveLife);
    steep = 0;
    for (let at = 0; at < last; at++) {
      let a = solid[at] ? 0 : z[at] * keep;
      if (a < -1.2) a = -1.2; else if (a > 1.6) a = 1.6;
      z[at] = a;
      if (a < 0) a = -a;
      if (a > steep) steep = a;
    }
    if (steep < 1e-4) high.fill(0);
  }

  // The squares water comes up or goes down through, round a place: each and its share, added to `list`.
  function mouth(list, x, y, r, much) {
    const from = list.length;
    let all = 0;
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(ny - 1, Math.floor(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(nx - 1, Math.floor(x + r)); i++) {
      const w = 1 - ((i + 0.5 - x) * (i + 0.5 - x) + (j + 0.5 - y) * (j + 0.5 - y)) / (r * r);
      if (w > 0 && !solid[j * nx + i]) { list.push(j * nx + i, w); all += w; }
    }
    for (let z = from; z < list.length; z += 2) list[z + 1] *= much / all;
  }

  // Water at rest on a slope lies deeper downhill: by how much, a square along and a square
  // down. Between walls no steeper than leaves some water at the top.
  function lie() {
    let x = o.gravityX / (o.waves * o.waves), y = o.gravityY / (o.waves * o.waves);
    if (o.borders === "walls") { const most = (Math.abs(x) * nx + Math.abs(y) * ny) / 1.6; if (most > 1) { x /= most; y /= most; } }
    return [x, y];
  }

  // What `surge` ends with once there's gravity: waves die away, but the water that has run
  // downhill stays there, and none is lost or made.
  function even(dt, sx, sy) {
    const w = nx, W = U, H = ny, wrap = o.borders === "wrap", h = high, z = high2, L = level, fu = freeU, fv = freeV, top = (H - 1) * w;
    const keep = Math.pow(0.5, dt / o.waveLife), take = 1 - Math.exp(-dt / 1.2);
    let most = 0, sum = 0, wet = 0;
    for (let j = 0, at = 0, side = 0; j < H; j++, side++) for (let i = 0; i < w; i++, at++, side++) {
      const c = h[at], l = i ? h[at - 1] : wrap ? h[at + w - 1] : c, q = i + 1 < w ? h[at + 1] : wrap ? h[at + 1 - w] : c, up = j ? h[at - w] : wrap ? h[top + i] : c, dn = j + 1 < H ? h[at + w] : wrap ? h[i] : c;
      if (solid[at]) { const a = (l + q + up + dn) * 0.25; z[at] = a; L[at] += (a - L[at]) * take; continue; }
      let a = c + 0.05 * (fu[side] * (l - c + sx) + fu[side + 1] * (q - c - sx) + fv[at] * (up - c + sy) + fv[at + w] * (dn - c - sy));
      const b = L[at] += (a - L[at]) * take;
      a = b + (a - b) * keep;
      if (a < -1.2) a = -1.2; else if (a > 1.6) a = 1.6;
      z[at] = a; sum += a; wet++;
      a -= b;
      if (a < 0) a = -a;
      if (a > most) most = a;
    }
    steep = most;
    high = z; high2 = h;
    // (What a splash brought, or the rounding of all this: taken back evenly, which pushes nothing.)
    if (o.borders !== "open" && wet) { const off = (sum / wet) * take; for (let at = 0; at < z.length; at++) { z[at] -= off; L[at] -= off; } }
  }

  // The ground holds the water back, the faster it runs the harder (that is why a river
  // doesn't run faster and faster), and more here than there.
  function rub(dt) {
    const g = o.bed * dt, w = nx, W = U, H = ny, uu = u, vv = v, f = fast, d = blur;
    if (o.borders !== "walls") {
      riverX += o.gravityX * dt; riverY += o.gravityY * dt;
      const less = 1 / (1 + g * Math.sqrt(riverX * riverX + riverY * riverY));
      riverX *= less; riverY *= less;
    } else riverX = riverY = 0;
    if (!(g > 0)) return;
    for (let c = 0; c < d.length; c++) d[c] = 0.5 / (1 + g * rough[c] * f[c]);
    for (let j = 0, c = 0, r = 0; j < H; j++, c += w, r += W) {
      uu[r] *= d[c] * 2; uu[r + w] *= d[c + w - 1] * 2;
      for (let i = 1; i < w; i++) uu[r + i] *= d[c + i - 1] + d[c + i];
    }
    const last = w * H;
    for (let i = 0; i < w; i++) { vv[i] *= d[i] * 2; vv[last + i] *= d[last - w + i] * 2; }
    for (let at = w; at < last; at++) vv[at] *= d[at - w] + d[at];
  }

  // The velocities carried along by themselves: each side takes what was upstream of it.
  function carryFlow(dt, keep) {
    const wrap = o.borders === "wrap", w = nx, W = U, H = ny, most = o.maxSpeed, uu = u, vv = v, un = u2, vn = v2, ex = W - 1, ey = H - 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const r = j * w, l = i ? i - 1 : wrap ? w - 1 : 0, q = i < w ? i : wrap ? 0 : w - 1;
      const a = uu[j * W + i], b = (vv[r + l] + vv[r + q] + vv[r + w + l] + vv[r + w + q]) * 0.25;
      let x = i - a * dt, y = j - b * dt;
      if (walls && Math.abs(x - i) + Math.abs(y - j) > 0.75) { const k = clearTo(i * 2, j + 0.5, x * 2, y + 0.5); x = i + (x - i) * k; y = j + (y - j) * k; }
      if (wrap) { x = mod(x, w); y = mod(y, H); } else { if (x < 0) x = 0; else if (x > ex) x = ex; if (y < 0) y = 0; else if (y > ey) y = ey; }
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * W + x0, px = x0 < ex ? 1 : 0, py = y0 < ey ? W : wrap ? -y0 * W : 0;
      const n = uu[p] + (uu[p + px] - uu[p]) * fx, m = uu[p + py] + (uu[p + py + px] - uu[p + py]) * fx;
      const z = (n + (m - n) * fy) * keep;
      un[j * W + i] = z > most ? most : z < -most ? -most : z;
    }
    for (let j = 0; j <= H; j++) for (let i = 0; i < w; i++) {
      const up = (j ? j - 1 : wrap ? ey : 0) * W + i, dn = (j < H ? j : wrap ? 0 : ey) * W + i;
      const b = vv[j * w + i], a = (uu[up] + uu[up + 1] + uu[dn] + uu[dn + 1]) * 0.25;
      let x = i - a * dt, y = j - b * dt;
      if (walls && Math.abs(x - i) + Math.abs(y - j) > 0.75) { const k = clearTo(i * 2 + 1, j, x * 2 + 1, y); x = i + (x - i) * k; y = j + (y - j) * k; }
      if (wrap) { x = mod(x, w); y = mod(y, H); } else { if (x < 0) x = 0; else if (x > w - 1) x = w - 1; if (y < 0) y = 0; else if (y > H) y = H; }
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * w + x0, px = x0 < w - 1 ? 1 : wrap ? -x0 : 0, py = y0 < H ? w : 0;
      const n = vv[p] + (vv[p + px] - vv[p]) * fx, m = vv[p + py] + (vv[p + py + px] - vv[p + py]) * fx;
      const z = (n + (m - n) * fy) * keep;
      vn[j * w + i] = z > most ? most : z < -most ? -most : z;
    }
    u = un; u2 = uu; v = vn; v2 = vv;
    join();
  }

  // How far the water in each square has come: carried along with it, a little further each
  // step, and slowly forgotten, so the sea closes over again. The sea is drawn by it.
  function carrySea(dt) {
    if (quick < 0.05 && slid === 0) return;
    // (A river carries the whole sea with it; each square then keeps only what it does besides.)
    const ox = riverX * dt, oy = riverY * dt;
    ranX = mod(ranX + ox, nx * 2); ranY = mod(ranY + oy, ny * 2);
    const keep = Math.pow(0.5, dt / 2.2), wrap = o.borders === "wrap";
    const w = nx, H = ny, a0 = cu, b0 = cv, X = slidX, Y = slidY, X2 = slidX2, Y2 = slidY2, h = high, h2 = high2;
    // (What lies deeper only because it is downhill stays where it is.)
    const [fallX, fallY] = o.borders === "walls" ? lie() : [0, 0];
    let far = 0;
    for (let j = 0, c = 0; j < H; j++) for (let i = 0; i < w; i++, c++) {
      const mx = a0[c] * dt, my = b0[c] * dt;
      let x = i - mx, y = j - my;
      if (wrap) { x = mod(x, w); y = mod(y, H); } else { if (x < 0) x = 0; else if (x > w - 1) x = w - 1; if (y < 0) y = 0; else if (y > H - 1) y = H - 1; }
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * w + x0, px = x0 < w - 1 ? 1 : wrap ? -x0 : 0, py = y0 < H - 1 ? w : wrap ? -y0 * w : 0;
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      h2[c] = h[p] * wa + h[p + px] * wb + h[p + py] * wc + h[p + py + px] * wd + fallX * (wrap ? mx : i - x) + fallY * (wrap ? my : j - y);
      let a = (X[p] * wa + X[p + px] * wb + X[p + py] * wc + X[p + py + px] * wd + mx - ox) * keep, b = (Y[p] * wa + Y[p + px] * wb + Y[p + py] * wc + Y[p + py + px] * wd + my - oy) * keep;
      X2[c] = a; Y2[c] = b;
      if (a < 0) a = -a; if (b < 0) b = -b;
      if (a > far) far = a; if (b > far) far = b;
    }
    slid = far;
    let s = slidX; slidX = slidX2; slidX2 = s;
    s = slidY; slidY = slidY2; slidY2 = s;
    high = h2; high2 = h;
    // (Under a quarter of a character nothing shows.)
    if (slid < 0.12) { slid = 0; slidX.fill(0); slidY.fill(0); }
  }

  // Foam: made where a wave is steep enough to break and where water meets a rock, carried
  // along, and soon gone.
  function carryFoam(dt) {
    if (!(o.foam > 0)) { if (whitest > 0) { white.fill(0); whitest = 0; } return; }
    const keep = Math.pow(0.5, dt / 1.8), wrap = o.borders === "wrap", w = nx, H = ny, a0 = cu, b0 = cv, F = white, F2 = white2, h = heavy ? wave : high, more = o.foam * dt * 14;
    const some = whitest > 0, breaking = steep > 0.08;
    if (!some) F2.fill(0);
    if (some || breaking) for (let j = 0, c = 0; j < H; j++) {
      const up = j ? -w : 0, dn = j < H - 1 ? w : 0;
      for (let i = 0; i < w; i++, c++) {
        let val = 0;
        if (some) {
          let x = i - a0[c] * dt, y = j - b0[c] * dt, held = keep;
          if (turning > 0) {
            // Going round, it came by a bend and not straight; and where it goes round fast foam is soon drawn under, so what is left shows the arms.
            const z = spin[j * U + i], i1 = clamp(Math.round((i + x) / 2), 0, w - 1), j1 = clamp(Math.round((j + y) / 2), 0, H - 1), m = j1 * w + i1;
            if (z !== 0) { x = i - a0[m] * dt; y = j - b0[m] * dt; held = Math.pow(keep, 1 + 3 * Math.min(1, z < 0 ? -z : z)); }
          }
          if (wrap) { x = mod(x, w); y = mod(y, H); } else { if (x < 0) x = 0; else if (x > w - 1) x = w - 1; if (y < 0) y = 0; else if (y > H - 1) y = H - 1; }
          const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * w + x0, px = x0 < w - 1 ? 1 : wrap ? -x0 : 0, py = y0 < H - 1 ? w : wrap ? -y0 * w : 0;
          const m = F[p] + (F[p + px] - F[p]) * fx;
          val = (m + (F[p + py] + (F[p + py + px] - F[p + py]) * fx - m) * fy) * held;
        }
        // (Only a crest breaks, not a trough.)
        if (breaking && h[c] > 0.08) {
          const gx = h[i < w - 1 ? c + 1 : c] - h[i ? c - 1 : c], gy = h[c + dn] - h[c + up], g = (gx < 0 ? -gx : gx) + (gy < 0 ? -gy : gy);
          if (g > 0.08) val += (g - 0.08) * more;
        }
        F2[c] = solid[c] ? 0 : val;
      }
    }
    const lap = o.foam * dt;
    for (const c of shore) F2[c] += lap * Math.min(6, 0.2 + fast[c] * 0.6 + Math.abs(h[c]) * 6);
    // Where a current shears off round a rock, or two run side by side, it froths.
    if (heavy && quick > 4) for (let c = 0; c < F2.length; c++) { const z = curl[c] < 0 ? -curl[c] : curl[c]; if (z > 1.6 && !solid[c] && !(turning > 0 && Math.abs(spin[c + ((c / w) | 0)]) > 0.1)) F2[c] += lap * Math.min(3, (z - 1.6) * 1.2); }
    // A whirl sheds foam at its rim, in two places that go round slower than the water: wound up, they are its arms.
    for (const e of eyes) for (let q = 0; q < ARMS; q++) {
      const way = e.spin < 0 ? -1 : 1, much = lap * 5 * Math.min(1, Math.abs(e.spin));
      // (Each trails behind as it comes in from the rim, thinner out there.)
      for (let d = 0.35; d < 2.3; d += 0.6 / e.r) for (let z = 0; z < 2; z++) {
        const a = e.turn * 0.55 + (q / ARMS) * 2 * Math.PI - way * (d * 1.5 + z / (e.r * d + 1));
        const i = Math.floor(e.x + Math.cos(a) * e.r * d), j = Math.floor(e.y + Math.sin(a) * e.r * d);
        if (i >= 0 && j >= 0 && i < w && j < H && !solid[j * w + i]) F2[j * w + i] += much * (1.3 - d * 0.35);
      }
    }
    white = F2; white2 = F;
    let top = 0;
    for (let c = 0; c < F2.length; c++) { let a = F2[c]; if (a < 0.02) a = 0; else if (a > 1) a = 1; F2[c] = a; if (a > top) top = a; }
    whitest = top;
  }

  // Flecks: small things adrift, that show which way the stream runs, and how it bends.
  function carryFlecks(dt) {
    if (!(o.current > 0) && !(heavy && quick > 0.5)) return;
    const wrap = o.borders === "wrap", n = fleckLife.length;
    for (let k = 0; k < n; k++) {
      const at = k * TAIL * 2;
      let x = flecks[at], y = flecks[at + 1], fresh = false;
      if ((fleckLife[k] -= dt) > 0) {
        for (let q = at + TAIL * 2 - 1; q > at + 1; q--) flecks[q] = flecks[q - 2];
        // Half way, then the whole way: round a bend, not across it.
        const c = Math.min(ny - 1, y | 0) * nx + Math.min(nx - 1, x | 0);
        const mx = clamp(x + cu[c] * dt * 0.5, 0, nx - 0.01), my = clamp(y + cv[c] * dt * 0.5, 0, ny - 0.01), m = (my | 0) * nx + (mx | 0);
        x += cu[m] * dt; y += cv[m] * dt;
        const inside = x >= 0 && y >= 0 && x < nx && y < ny;
        if (!inside && wrap) { x = mod(x, nx); y = mod(y, ny); fresh = true; }
        else if (!inside || solid[(y | 0) * nx + (x | 0)]) fleckLife[k] = 0;
      }
      if (!(fleckLife[k] > 0)) {
        // Another, somewhere else.
        shed = (shed + 1) % 1e6;
        x = hash2(shed, 17) * nx; y = hash2(shed, 91) * ny; fresh = true;
        fleckLife[k] = 2.5 + hash2(shed, 5) * 4;
        if (solid[(y | 0) * nx + (x | 0)]) fleckLife[k] = 0.01;
      }
      flecks[at] = x; flecks[at + 1] = y;
      if (fresh) for (let q = 1; q < TAIL; q++) { flecks[at + q * 2] = x; flecks[at + q * 2 + 1] = y; }
    }
  }

  // The inks carried along. Where each character's ink came from is worked out once for all of them.
  function carryInk(dt, keep) {
    let n = 0;
    for (let k = 0; k < count; k++) if (most[k] > 0) live[n++] = k;
    if (!n) { inkTop = rows; inkEnd = -1; return; }
    const wrap = o.borders === "wrap", open = o.borders === "open", w = nx, C = cols, R = rows, U0 = cu, V0 = cv, shade = rockShade, all = R * C;
    // Only the rows ink can have reached: the rest of the sea has none to carry.
    const far = Math.ceil(quick * dt) + 1, y0s = wrap ? 0 : Math.max(0, inkTop - far), y1s = wrap ? R - 1 : Math.min(R - 1, inkEnd + far);
    let first = R, final = -1;
    for (let q = 0; q < n; q++) {
      const k = live[q], f = inks[k], to = inks2[k];
      let peak = 0;
      if (q === 0) for (let y = y0s, at = y0s * C; y <= y1s; y++) for (let x = 0; x < C; x++, at++) {
        if (shade[at]) { from[at] = -1; continue; }
        // The velocity here: between this square's and the one the character leans towards.
        const i = x >> 1, c = y * w + i, near = x & 1 ? (i + 1 < w ? c + 1 : c) : i ? c - 1 : c;
        const a = U0[c] * 0.75 + U0[near] * 0.25, b = V0[c] * 0.75 + V0[near] * 0.25;
        // It came round a bend, not in a straight line: half way back, look again.
        let mi = Math.round((x - a * dt - 0.5) / 2), mj = Math.round(y - b * dt * 0.5);
        if (mi < 0) mi = 0; else if (mi >= w) mi = w - 1; if (mj < 0) mj = 0; else if (mj >= R) mj = R - 1;
        const m = mj * w + mi;
        let sx = x - (a + U0[m]) * dt, sy = y - (b + V0[m]) * 0.5 * dt;
        // (It can't have come through a wall: from as far as there was a way.)
        if (walls) { const k = Math.floor(sx + 0.5) === x && Math.floor(sy + 0.5) === y ? 1 : clearTo(x + 0.5, y + 0.5, sx + 0.5, sy + 0.5); sx = x + (sx - x) * k; sy = y + (sy - y) * k; }
        if (wrap) { sx = mod(sx, C); sy = mod(sy, R); }
        else if (open && (sx < 0 || sy < 0 || sx > C - 1 || sy > R - 1)) { from[at] = -1; continue; }
        else { if (sx < 0) sx = 0; else if (sx > C - 1) sx = C - 1; if (sy < 0) sy = 0; else if (sy > R - 1) sy = R - 1; }
        const xx = sx | 0, yy = sy | 0;
        from[at] = yy * C + xx; partX[at] = sx - xx; partY[at] = sy - yy;
        if (walls) {
          // Between two characters of a wall, corner to corner: what lies on this side of it alone.
          const p = from[at], x1 = xx + 1 < C ? 1 : wrap ? 1 - C : 0, y1 = yy + 1 < R ? C : wrap ? C - all : 0;
          if ((walls[p] && walls[p + y1 + x1]) || (walls[p + x1] && walls[p + y1])) { partX[at] = Math.round(partX[at]); partY[at] = Math.round(partY[at]); }
        }
      }
      for (let y = y0s, at = y0s * C; y <= y1s; y++) {
        let any = 0;
        for (let x = 0; x < C; x++, at++) {
          const p = from[at];
          if (p < 0) { to[at] = 0; continue; }
          const fx = partX[at];
          // (Past the last column and row: the same one again, or the first where the edges join.)
          const px = fx === 0 ? 0 : wrap && (p + 1) % C === 0 ? 1 - C : 1, py = p + C < all ? C : wrap ? C - all : 0;
          const f0 = f[p], f1 = f[p + px], f2 = f[p + py], f3 = f[p + py + px];
          if (f0 + f1 + f2 + f3 === 0) { to[at] = 0; continue; }
          const a = f0 + (f1 - f0) * fx, val = (a + (f2 + (f3 - f2) * fx - a) * partY[at]) * keep;
          // (Too thin to show, ever again: none, so it needn't be worked out.)
          if (val < 0.003) { to[at] = 0; continue; }
          to[at] = val;
          if (val > any) any = val;
        }
        if (any > 0.004) { if (y < first) first = y; if (y > final) final = y; if (any > peak) peak = any; }
        else to.fill(0, at - C, at);
      }
      if (y0s > 0) to.fill(0, 0, y0s * C);
      if (y1s < R - 1) to.fill(0, (y1s + 1) * C);
      inks[k] = to; inks2[k] = f;
      most[k] = peak;
      // Too thin to be drawn anywhere: gone, so it costs nothing from here on.
      if (peak < 0.01) { most[k] = 0; to.fill(0); }
    }
    inkTop = first; inkEnd = final;
  }

  // How far out a rock's side is, all the way round, as a share of its radius: a float is
  // round, a rock is worn into a shape of its own.
  const SIDES = 32;
  function outline(seed, float) {
    const out = new Float32Array(SIDES + 1);
    for (let q = 0; q <= SIDES; q++) {
      const a = (q / SIDES) * Math.PI * 2, t = (n) => hash2(seed, n) * Math.PI * 2;
      out[q] = float ? 1 : 0.93 + 0.1 * Math.sin(2 * a + t(1)) + 0.07 * Math.sin(3 * a + t(2)) + 0.05 * Math.sin(5 * a + t(3));
    }
    return out;
  }

  // The squares and characters each rock covers, and how lit each of its characters is.
  function layRocks() {
    solid.fill(0); su.fill(0); sv.fill(0); rockShade.fill(0); gloom.fill(0);
    const wrap = o.borders === "wrap";
    for (const r of rocks) {
      const cx = r.x / 2, top = r.r * 1.15, edge = r.edge;
      // Its lit side turns as it rolls on the waves.
      const lx = -0.5 + r.rollX, ly = -0.62 + r.rollY;
      for (let j = Math.floor(r.y - top); j <= Math.ceil(r.y + top + 1); j++) for (let i = Math.floor(cx - top); i <= Math.ceil(cx + top + 1); i++) {
        let ii = i, jj = j;
        if (wrap) { ii = mod(i, nx); jj = mod(j, ny); } else if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const c = jj * nx + ii, dy = j + 0.5 - r.y, ox = i + 0.5 - cx;
        if (ox * ox + dy * dy > (top + 2) * (top + 2)) continue;
        const inside = (dx) => {
          const d = Math.sqrt(dx * dx + dy * dy) / r.r;
          return d <= 0.75 ? d : d / edge[Math.round((Math.atan2(dy, dx) / Math.PI + 1) * (SIDES / 2))];
        };
        const mine = inside(ox) <= 1;
        if (mine) { solid[c] = 1; su[c] = r.vx; sv[c] = r.vy; }
        for (let x = ii * 2, q = 0; q < 2 && x < cols; x++, q++) {
          const at = jj * cols + x, dx = i + (q + 0.5) / 2 - cx, d = inside(dx);
          if (!mine) {
            // Its shadow lies on the water beside it, down and to the right.
            const sx = dx - 0.9, sy = dy - 0.9;
            if (sx * sx + sy * sy < r.r * r.r) gloom[at] = 1;
            continue;
          }
          // Round, and lit from the top left, like everything else fried draws round.
          const e = Math.min(1, d), nz = Math.sqrt(1 - e * e), k = 1 / r.r;
          let light = (dx * k * lx + dy * k * ly) * 0.74 + nz * 0.58 + 0.24;
          // A rock is rough; a float is smooth, with a pale band round its middle.
          if (!r.float) light += (hash2(i * 2 + q - Math.round(r.x) + 999, j - Math.round(r.y) + 999) - 0.5) * 0.26;
          let level = Math.min(LIT - 1, Math.floor(clamp(light, 0, 0.999) * LIT));
          if (r.float && Math.abs(dy * k - r.rollX * 0.8 * dx * k - r.rollY * 0.5) < 0.2) level = Math.max(level, 3) + LIT;
          rockShade[at] = 1 + level + (r.float ? FLOAT : 0);
        }
      }
      r.laidX = r.x; r.laidY = r.y; r.laidA = r.rollX; r.laidB = r.rollY; r.laidU = r.vx; r.laidV = r.vy;
    }
    if (walls) for (let y = 0, at = 0; y < rows; y++) for (let x = 0; x < cols; x++, at++) {
      if (!walls[at]) continue;
      const c = y * nx + (x >> 1);
      solid[c] = 1; su[c] = sv[c] = 0; rockShade[at] = WALL;
    }
    shore = [];
    if (rocks.length || walls) for (let j = 0, c = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) {
      if (!solid[c] && ((i && solid[c - 1]) || (i < nx - 1 && solid[c + 1]) || (j && solid[c - nx]) || (j < ny - 1 && solid[c + nx]))) shore.push(c);
    }
    openings();
  }

  // Where a rock may be: whole inside walls, round again with the edges joined. An open edge
  // lets a float out, and another drifts in where the current comes from.
  function keepIn(r) {
    const w = nx * 2, bx = Math.min(r.r * 2, w / 2), by = Math.min(r.r, rows / 2);
    if (o.borders === "wrap") { r.x = mod(r.x, w); r.y = mod(r.y, rows); return; }
    if (o.borders === "open" && r.float && !r.held) {
      const out = r.x < -bx || r.x > w + bx || r.y < -by || r.y > rows + by;
      if (out) {
        shed++;
        if (r.x < -bx || r.x > w + bx) { r.x = r.x < 0 ? w + bx * 0.9 : -bx * 0.9; r.y = by + hash2(shed, 3) * (rows - by * 2); }
        else { r.y = r.y < 0 ? rows + by * 0.9 : -by * 0.9; r.x = bx + hash2(shed, 3) * (w - bx * 2); }
      }
      return;
    }
    if (r.x < bx) { r.x = bx; if (r.goX < 0) r.goX *= -0.5; } else if (r.x > w - bx) { r.x = w - bx; if (r.goX > 0) r.goX *= -0.5; }
    if (r.y < by) { r.y = by; if (r.goY < 0) r.goY *= -0.5; } else if (r.y > rows - by) { r.y = rows - by; if (r.goY > 0) r.goY *= -0.5; }
  }

  // Rocks that touch push each other off: a float gives way to anything, a rock only to a
  // rock, and the one in hand to none, unless what it pushes is up against the wall.
  function knock() {
    const wrap = o.borders === "wrap", n = rocks.length;
    let hit = false;
    for (let pass = 0; pass < 8; pass++) {
      let any = false;
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const p = rocks[a], q = rocks[b];
        let dx = (q.x - p.x) / 2, dy = q.y - p.y;
        if (wrap) { dx -= Math.round(dx / nx) * nx; dy -= Math.round(dy / ny) * ny; }
        const near = p.r + q.r, d2 = dx * dx + dy * dy;
        if (d2 >= near * near) continue;
        const d = Math.sqrt(d2) || 1e-3, mx = d2 ? dx / d : 1, my = d2 ? dy / d : 0;
        let gp = p.held ? 0 : p.float ? 1 : q.float && !q.held ? 0 : 0.5, gq = q.held ? 0 : q.float ? 1 : p.float && !p.held ? 0 : 0.5;
        if (pass > 3 && p.held !== q.held) { gp = p.held ? 1 : 0; gq = 1 - gp; }
        else if (!(gp + gq)) gp = gq = 1;
        const share = (near - d + 0.01) / (gp + gq);
        p.x -= mx * share * gp * 2; p.y -= my * share * gp; q.x += mx * share * gq * 2; q.y += my * share * gq;
        // The knock itself: what they close at goes into sending them apart.
        const pvx = p.held ? p.vx : p.goX, pvy = p.held ? p.vy : p.goY, qvx = q.held ? q.vx : q.goX, qvy = q.held ? q.vy : q.goY;
        const close = (qvx - pvx) * mx + (qvy - pvy) * my;
        if (close < 0) { const j = (-1.5 * close) / (gp + gq); p.goX -= mx * j * gp; p.goY -= my * j * gp; q.goX += mx * j * gq; q.goY += my * j * gq; if (close < -2) hit = true; }
        keepIn(p); keepIn(q);
        any = true;
      }
      if (!any) break;
    }
    return hit;
  }

  // Rocks on the move: one let go slides to a stop, a float goes with the water, rides up and
  // down on its waves and leans with their slope.
  function sail(dt) {
    if (!rocks.length) return;
    let moving = false;
    const surf = heavy ? wave : high;
    for (const r of rocks) {
      if (r.held || r.moved) { r.goX = r.goY = 0; if (r.vx || r.vy) moving = true; continue; }
      if (r.float) {
        // What the water does just outside it, all the way round.
        let a = 0, b = 0, sx = 0, sy = 0, up = 0, n = 0;
        for (let q = 0; q < 12; q++) {
          const c = Math.cos((q / 6) * Math.PI), s = Math.sin((q / 6) * Math.PI), far = r.r + 1.6;
          let i = Math.floor(r.x / 2 + c * far), j = Math.floor(r.y + s * far);
          if (o.borders === "wrap") { i = mod(i, nx); j = mod(j, ny); } else if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
          const at = j * nx + i;
          if (solid[at]) continue;
          a += cu[at]; b += cv[at]; sx += surf[at] * c; sy += surf[at] * s; up += surf[at]; n++;
        }
        if (n) {
          const take = 1 - Math.exp(-dt * 2.4);
          sx /= n; sy /= n; a /= n; b /= n; up /= n;
          // A crest shoves it on harder than the trough behind it draws it back.
          // (Not where it goes round: there the dip holds it on its round, and draws it in to the eye.)
          const e = eyes.find((e) => Math.hypot(r.x / 2 - e.x, r.y - e.y) < e.r * 3.5);
          if (e) {
            const x = e.x - r.x / 2, y = e.y - r.y, d = Math.hypot(x, y), pace = a * a + b * b, near = 1 - d / (e.r * 3.5);
            const hold = Math.min(d / dt, pace / Math.max(d, 1) + Math.abs(e.spin) * near * 3) / (d || 1);
            r.goX += x * hold * dt; r.goY += y * hold * dt;
          } else if (up > 0) { const more = 1 + Math.min(4, up * 60); a *= more; b *= more; }
          r.goX += (a - r.goX) * take - sx * 60 * dt; r.goY += (b - r.goY) * take - sy * 60 * dt;
          const lean = 1 - Math.exp(-dt * 6);
          r.rollX += (clamp(-sx * 6 - r.goX * 0.03, -0.7, 0.7) - r.rollX) * lean; r.rollY += (clamp(-sy * 6 - r.goY * 0.03, -0.7, 0.7) - r.rollY) * lean;
        }
      } else {
        const keep = Math.exp(-dt * 3.2);
        r.goX *= keep; r.goY *= keep;
        if (r.goX * r.goX + r.goY * r.goY < 0.16) r.goX = r.goY = 0;
      }
      const fast = Math.sqrt(r.goX * r.goX + r.goY * r.goY), top = o.maxSpeed * 0.6;
      if (fast > top) { r.goX *= top / fast; r.goY *= top / fast; }
      r.x += r.goX * dt * 2; r.y += r.goY * dt;
      keepIn(r);
    }
    knock();
    for (const r of rocks) {
      if (!r.held && !r.moved) {
        r.vx = r.goX; r.vy = r.goY;
        // (It bobs where it lies without pushing anything.)
        if (r.float && r.vx * r.vx + r.vy * r.vy < 0.04) r.vx = r.vy = 0;
      }
      if ((!r.float && (r.vx || r.vy)) || Math.abs(r.x - r.laidX) > 0.5 || Math.abs(r.y - r.laidY) > 0.25 || Math.abs(r.rollX - r.laidA) + Math.abs(r.rollY - r.laidB) > 0.12) moving = true;
      // (One that has slowed down, or come up against something, must stop pushing the water too.)
      else if (r.float && Math.abs(r.vx - r.laidU) + Math.abs(r.vy - r.laidV) > 0.05) moving = true;
    }
    if (moving) layRocks();
  }

  // The surface heaved up (or let drop) round a place: it runs out from there as a ring.
  function heave(x, y, wide, deep) {
    const cx = x / 2;
    for (let j = Math.max(0, Math.floor(y - wide)); j <= Math.min(ny - 1, Math.ceil(y + wide)); j++) for (let i = Math.max(0, Math.floor(cx - wide)); i <= Math.min(nx - 1, Math.ceil(cx + wide)); i++) {
      const w = 1 - ((i + 0.5 - cx) * (i + 0.5 - cx) + (j + 0.5 - y) * (j + 0.5 - y)) / (wide * wide), c = j * nx + i;
      if (w > 0 && !solid[c] && !(walls && clearTo(x, y, i * 2 + 1, j + 0.5) < 1)) { high[c] = clamp(high[c] + deep * w, -1.2, 1.6); if (Math.abs(high[c]) > steep) steep = Math.abs(high[c]); }
    }
  }

  function mark(cx, y, wide, round) {
    for (let j = Math.max(1, Math.ceil(y - wide)); j <= Math.min(ny - 1, Math.floor(y + wide)); j++) for (let i = Math.max(1, Math.ceil(cx - wide)); i <= Math.min(nx - 1, Math.floor(cx + wide)); i++) {
      if ((i - cx) * (i - cx) + (j - y) * (j - y) < wide * wide) { worked[j * U + i] = round > 0 ? 1 : 2; pushed = true; }
    }
  }

  // Does a stroke go round? It takes up where an earlier one ended, and has turned the same way for
  // most of a half turn lately: 1 clockwise, -1 the other way, 0 no. (A stroke straight across leaves eddies
  // on both sides, which die down by themselves: only what was swirled is kept turning.)
  function goesRound(x0, y0, x1, y1) {
    if (!(o.whirlLife > 0)) return 0;
    let t = trails.find((t) => Math.abs(t.x - x0) < 0.5 && Math.abs(t.y - y0) < 0.5);
    if (!t) { t = { x: x0, y: y0, fromX: x0, fromY: y0, way: NaN, turned: 0, age: 0 }; trails.push(t); if (trails.length > 12) trails.shift(); }
    t.x = x1; t.y = y1; t.age = 0;
    const dx = (x1 - t.fromX) / 2, dy = y1 - t.fromY;
    // (Not from a shaking hand: a row's way at a time.)
    if (dx * dx + dy * dy >= 1) {
      const way = Math.atan2(dy, dx), bend = mod(way - t.way + Math.PI, 2 * Math.PI) - Math.PI;
      if (Math.abs(bend) < 2.4) t.turned = clamp(t.turned + bend, -6, 6); else if (bend === bend) t.turned = 0;
      t.way = way; t.fromX = x1; t.fromY = y1;
    }
    return Math.abs(t.turned) > 2.4 ? Math.sign(t.turned) : 0;
  }

  // One splat of a push: the water under it takes on its velocity, and the ink its thickness.
  function push(x, y, vx, vy, radius, force, ink, amount, round = 0) {
    const wrap = o.borders === "wrap", cx = x / 2;
    let inv = 1 / (radius * radius);
    if (force > 0) {
      fresh = 1;
      // It takes along the water well beside it too, more gently the further off.
      const wide = radius * 2.8;
      inv = 1 / (wide * wide);
      // (Where it may leave a whirl: see `whirl`.)
      if (round) mark(cx, y, wide, round);
      const j0 = Math.floor(y - wide), j1 = Math.ceil(y + wide), i0 = Math.floor(cx - wide), i1 = Math.ceil(cx + wide);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        let jj = j, ii = i;
        if (wrap) { jj = mod(j, ny); ii = mod(i, nx); }
        const du = (i - cx) * (i - cx) + (j + 0.5 - y) * (j + 0.5 - y), dv = (i + 0.5 - cx) * (i + 0.5 - cx) + (j - y) * (j - y);
        if (jj >= 0 && jj < ny && ii >= 0 && ii <= nx) { const w = 1 - du * inv; if (w > 0 && !(walls && clearTo(x, y, i * 2, j + 0.5) < 1)) { const at = jj * U + ii; u[at] += (vx - u[at]) * w * w * force; } }
        if (jj >= 0 && jj <= ny && ii >= 0 && ii < nx) { const w = 1 - dv * inv; if (w > 0 && !(walls && clearTo(x, y, i * 2 + 1, j) < 1)) { const at = jj * nx + ii; v[at] += (vy - v[at]) * w * w * force; } }
      }
    }
    if (ink < 0 || !(amount > 0)) return;
    inv = 1 / (radius * radius);
    const f = inks[ink];
    if (wrap) { inkTop = 0; inkEnd = rows - 1; }
    inkTop = Math.max(0, Math.min(inkTop, Math.floor(y - radius))); inkEnd = Math.min(rows - 1, Math.max(inkEnd, Math.ceil(y + radius)));
    for (let yy = Math.floor(y - radius); yy <= Math.ceil(y + radius); yy++) for (let xx = Math.floor(x - radius * 2); xx <= Math.ceil(x + radius * 2); xx++) {
      let gx = xx, gy = yy;
      if (wrap) { gx = mod(xx, cols); gy = mod(yy, rows); } else if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
      const dx = (xx + 0.5 - x) / 2, dy = yy + 0.5 - y, w = 1 - (dx * dx + dy * dy) * inv;
      const at = gy * cols + gx;
      if (w <= 0 || rockShade[at] || (walls && clearTo(x, y, xx + 0.5, yy + 0.5) < 1)) continue;
      const ww = w * w;
      if (f[at] < amount) f[at] += (amount - f[at]) * ww;
      if (f[at] > most[ink]) most[ink] = f[at];
      // Fresh ink pushes the others aside, so two inks meet at an edge and don't pile up.
      for (let k = 0; k < count; k++) if (k !== ink && most[k] > 0) inks[k][at] *= 1 - ww * 0.8;
    }
  }

  const needInk = (ink) => {
    if (!(Number.isInteger(ink) && ink >= -1 && ink < count)) throw new Error(`fried-fluid: ink is which ink to pour, 0 to ${count - 1}, or -1 for none (got ${ink})`);
  };

  const needRock = (k) => {
    const r = rocks[k];
    if (!r) throw new Error(`fried-fluid: there is no rock ${k} (there are ${rocks.length})`);
    return r;
  };
  const asRock = (r, k) => {
    if (!(r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.r > 0)) throw new Error(`fried-fluid: rock ${k} needs x, y and a radius r above 0 (got ${JSON.stringify(r)})`);
    const float = !!r.float, seed = r.seed ?? k + 1;
    return { x: r.x, y: r.y, r: r.r, float, seed, edge: outline(seed, float), vx: 0, vy: 0, goX: 0, goY: 0, flingX: 0, flingY: 0, held: false, moved: false, rollX: 0, rollY: 0, laidX: r.x, laidY: r.y, laidA: 0, laidB: 0 };
  };
  const land = (r, deep) => { heave(r.x, r.y, r.r * 1.7, deep); fresh = 1; };

  const fluid = {
    get cols() { return cols; },
    get rows() { return rows; },
    /** How many inks it holds. */
    get inks() { return count; },
    /** Steps taken since it was made. */
    get ticks() { return ticks; },
    /** The fastest the water runs anywhere, in rows a second, at the last step. */
    get top() { return quick; },
    /** Nothing in it moves or shows: a step would change nothing, so a page can rest. */
    get calm() { return !(o.current > 0) && !springs.length && !(turning > 0) && !(restless > 0) && quick < (heavy ? 0.2 : 0.12) && steep < 0.012 && slid < 0.25 && most.every((m) => m < 0.02); },
    /** Nothing but its own current is stirring it: no ink, no push lately. A page can take it slowly. */
    get idle() { return !springs.length && !(turning > 0.3) && fresh < 0.25 && steep < 0.12 && most.every((m) => m < 0.05) && !rocks.some((r) => r.held || (!r.float && (r.goX || r.goY))); },
    get settings() { return { ...o }; },
    /** Changes any of the options from the next step on. Left-out and undefined ones stay. */
    set(next = {}) {
      const num = (name, lo, hi) => {
        if (next[name] === undefined) return;
        if (typeof next[name] !== "number" || Number.isNaN(next[name])) throw new Error(`fried-fluid: ${name} is a number (got ${next[name]})`);
        o[name] = clamp(next[name], lo, hi);
      };
      num("viscosity", 0, 1); num("speed", 0, 8); num("halfLife", 0.05, Infinity); num("stirLife", 0.05, Infinity);
      num("swirl", 0, 1); num("waves", 2, 120); num("waveLife", 0.05, Infinity); num("maxSpeed", 1, 400);
      if (next.current !== undefined && next.current !== o.current) { num("current", 0, 30); course = -1; }
      num("foam", 0, 1); num("bed", 0, 1); num("whirlLife", 0, 600);
      const gx = o.gravityX, gy = o.gravityY;
      num("gravityX", -100, 100); num("gravityY", -100, 100);
      if (Math.abs(o.gravityX - gx) + Math.abs(o.gravityY - gy) > 0) {
        // (Small changes add up: it is felt until they stop.)
        pulled += Math.abs(o.gravityX - gx) + Math.abs(o.gravityY - gy);
        if (pulled > 0.1) { pulled = 0; restless = 2; }
      }
      if (next.borders !== undefined && next.borders !== o.borders) {
        if (!BORDERS.includes(next.borders)) throw new Error(`fried-fluid: borders is one of ${BORDERS.join(", ")} (got ${next.borders})`);
        o.borders = next.borders;
        edges();
        course = -1;
        if (rocks.length || walls) { for (const r of rocks) keepIn(r); layRocks(); } else openings();
      }
      return fluid;
    },
    /**
     * One step of `dt` seconds (times `speed`). Call it a fixed number of times a
     * second; when it is late, give it the longer time it really was.
     */
    step(dt) {
      const all = clamp(dt * o.speed, 0, 0.5);
      if (!(all > 0)) return fluid;
      if (easy()) keepPast(all); else past = null;
      part = 1;
      ticks++;
      time += all;
      const flowing = o.current > 0, was = heavy;
      heavy = o.gravityX !== 0 || o.gravityY !== 0 || o.bed > 0;
      if (was && !heavy) { level.fill(0); wave.fill(0); riverX = riverY = 0; }
      if (restless > 0) restless -= all;
      if (course < 0 || (flowing && time - course > 1)) {
        const first = course < 0 && quick === 0;
        chart();
        // (A sea that has only just been made is already running.)
        if (first && flowing) { u.set(runU); v.set(runV); }
      }
      sail(all);
      // Carried a long way at once, water would cut its corners: a long step is taken in short ones.
      // (Left to itself it runs slowly, and longer ones do.)
      // On a slope it is thinner, and steps of a fifth of a second would set it going by themselves.
      const n = heavy ? Math.ceil(all / 0.15) : Math.max(1, Math.round(all / (fluid.idle && quick < 12 ? 0.25 : 0.125))), t = all / n;
      // Water with nowhere to run, in a tank or lying flat, comes to rest: the longer it is let be, the sooner.
      rested = restless > 0 || fresh > 0.5 ? 0 : rested + all;
      const still = heavy && (o.borders === "walls" || Math.abs(o.gravityX) + Math.abs(o.gravityY) < 0.05) ? clamp((rested - 6) * 0.04, 0, 1) : 0;
      const keep = Math.pow(0.5, t / o.stirLife) * Math.exp(-(2 * o.viscosity * o.viscosity + still) * t);
      for (let q = 0; q < n; q++) {
        smooth(t);
        hold();
        if (q === 0) middle();
        feed(t);
        if (heavy) rub(t);
        hold();
        surge(t);
        carryFlow(t, keep);
        if (flowing) flowOn(keep);
        if (heavy) { riverX *= keep; riverY *= keep; }
        fresh *= keep;
        if (trails.length) { for (const t of trails) { t.age += dt; t.turned *= Math.pow(0.5, dt / 0.8); } trails = trails.filter((t) => t.age < 0.6); }
        if (q === n - 1 && (turning > 0 || pushed)) whirl(all);
        hold();
        middle();
      }
      // What drifts in it goes once, the whole way.
      carrySea(all);
      if (heavy) for (let c = 0; c < wave.length; c++) wave[c] = high[c] - level[c];
      carryInk(all, Math.pow(0.5, all / o.halfLife));
      // (Ink comes up with the water, and reaches as far as that has pushed it.)
      if (springs.length) {
        for (const p of springs) if (p.ink >= 0) push(p.x * 2, p.y, 0, 0, p.r + (p.pour - p.r) * Math.sqrt(Math.min(1, p.age / p.over)), 0, p.ink, p.amount);
        springs = springs.filter((p) => p.age < p.over);
      }
      carryFoam(all);
      carryFlecks(all);
      // A rock moved once stands still again until it is moved.
      let stop = false;
      for (const r of rocks) {
        if (r.moved) r.moved = false; else r.flingX = r.flingY = 0;
        if ((r.held || !r.float) && (r.vx || r.vy)) { r.vx = r.vy = 0; stop = true; }
      }
      if (stop) for (let c = 0; c < solid.length; c++) if (solid[c]) su[c] = sv[c] = 0;
      return fluid;
    },
    /**
     * A finger (or anything) moved from (x0, y0) to (x1, y1), in characters and rows,
     * over `dt` seconds: the water along it goes with it. `ink` is the ink it pours (-1 for
     * none; default 0), `amount` how thick (default 1), `radius` how wide in rows (default
     * 3), `force` 0..1 how firmly it takes the water along (default 0.9).
     */
    stir(x0, y0, x1, y1, { dt = 1 / 30, ink = 0, amount = 1, radius = 3, force = 0.9 } = {}) {
      needInk(ink);
      const dx = (x1 - x0) / 2, dy = y1 - y0, far = Math.sqrt(dx * dx + dy * dy);
      if (!Number.isFinite(far)) throw new Error(`fried-fluid: stir needs numbers for where it went (got ${x0}, ${y0}, ${x1}, ${y1})`);
      if (odd("stir", { radius, force, amount, dt: dt === Infinity ? 0 : dt })) return fluid;
      const r = Math.max(0.75, radius), fastest = far / Math.max(1e-3, dt), k = far > 0 ? Math.min(fastest, o.maxSpeed) / far : 0;
      const n = Math.min(200, Math.max(1, Math.ceil(far / (r * 0.5)))), round = far > 0 ? goesRound(x0, y0, x1, y1) : 0;
      for (let q = 1; q <= n; q++) push(x0 + ((x1 - x0) * q) / n, y0 + (dy * q) / n, dx * k, dy * k, r, far > 0 ? clamp(force, 0, 1) : 0, ink, amount, round);
      return fluid;
    },
    /**
     * A rag, a sponge, a drain: takes ink away along a stroke, `radius` rows wide (default 3),
     * a little less at its rim. `amount` is the share of it that goes, 0..1 (default 1: all),
     * `ink` which one (default -1: every ink). The water itself isn't moved: `stir` with
     * `ink: -1` does that. Nothing is wiped from the other side of a wall.
     */
    wipe(x0, y0, x1 = x0, y1 = y0, { radius = 3, amount = 1, ink = -1 } = {}) {
      if (!(Number.isInteger(ink) && ink >= -1 && ink < count)) throw new Error(`fried-fluid: wipe's ink is which ink to take, 0 to ${count - 1}, or -1 for all (got ${ink})`);
      const dx = (x1 - x0) / 2, dy = y1 - y0, far = Math.sqrt(dx * dx + dy * dy), r = Math.max(0.75, radius), wrap = o.borders === "wrap";
      if (!Number.isFinite(far + r)) throw new Error(`fried-fluid: wipe needs numbers for where it went (got ${x0}, ${y0}, ${x1}, ${y1})`);
      const gone = clamp(amount, 0, 1);
      if (!(gone > 0) || most.every((m) => !(m > 0))) return fluid;
      // (Each character once, by how near the stroke came to it: gone over twice it would lose twice.)
      const long = dx * dx + dy * dy;
      for (let yy = Math.floor(Math.min(y0, y1) - r); yy <= Math.ceil(Math.max(y0, y1) + r); yy++) for (let xx = Math.floor(Math.min(x0, x1) - r * 2); xx <= Math.ceil(Math.max(x0, x1) + r * 2); xx++) {
        let gx = xx, gy = yy;
        if (wrap) { gx = mod(xx, cols); gy = mod(yy, rows); } else if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
        const px = (xx + 0.5 - x0) / 2, py = yy + 0.5 - y0, t = long > 0 ? clamp((px * dx + py * dy) / long, 0, 1) : 0;
        const w = 1 - ((px - dx * t) * (px - dx * t) + (py - dy * t) * (py - dy * t)) / (r * r);
        if (w <= 0 || (walls && clearTo(x0 + (x1 - x0) * t, y0 + dy * t, xx + 0.5, yy + 0.5) < 1)) continue;
        const keep = 1 - gone * Math.min(1, w * 3), at = gy * cols + gx;
        for (let k = 0; k < count; k++) if ((ink < 0 || k === ink) && most[k] > 0) inks[k][at] *= keep;
      }
      return fluid;
    },
    /**
     * Something dropped in at (x, y): a disc of ink and `jets` pushes out from it (default
     * 5), `power` rows a second, the first heading `turn` (0..1 of a full turn). The water it
     * brings stands `deep` high (0..1.6, default by its power) over `wide` rows (default 1.6
     * times its radius), and runs out as a ring: a real wave, that bounces off what it meets.
     * With `over` it isn't there all at once: the same water wells up over that many seconds
     * (0.5, say) out of a `mouth` that many rows wide (default a third of its radius), with the
     * ink in it, and all that shows further out has run there from that place. (No jets then.)
     */
    splash(x, y, { ink = 0, amount = 1, radius = 3, power = 40, jets = 5, turn = 0, wide = 0, deep = 0, over = 0, mouth: from = 0 } = {}) {
      needInk(ink);
      if (odd("splash", { x, y, amount, radius, power, jets, turn, wide, deep, mouth: from, over: over === Infinity ? 0 : over })) return fluid;
      const r = Math.max(0.75, radius);
      if (over > 0) {
        // (As much water as the heap would hold: a dome's worth.)
        const w = wide > 0 ? wide : r * 1.6, h = deep > 0 ? Math.min(1.6, deep) : Math.min(0.9, power / 60), m = Math.max(1.2, from > 0 ? from : r / 3);
        springs.push({ x: x / 2, y, r: m, much: (h * Math.PI * w * w) / 2, age: 0, over, ink, amount, pour: Math.max(m, r * 1.3) });
        fresh = 1;
        return fluid;
      }
      push(x, y, 0, 0, r * 1.3, 0, ink, amount);
      // It lands: the water it brings stands up in a heap and runs out from there, as a ring.
      heave(x, y, wide > 0 ? wide : r * 1.6, deep > 0 ? Math.min(1.6, deep) : Math.min(0.9, power / 60));
      for (let q = 0; q < jets; q++) {
        const a = (turn + q / jets) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        push(x + c * r * 1.6, y + s * r * 0.8, c * power, s * power, r * 0.75, 0.9, ink, amount * 0.8);
      }
      return fluid;
    },
    /**
     * The rocks in it: [{ x, y, r, float, seed }], x in characters, y and the radius in rows.
     * Water goes round them. A `float` isn't fixed to the bottom: it drifts, bobs and is
     * pushed about. `seed` picks a rock's outline (default: by its place in the list).
     */
    setRocks(list = []) {
      rocks = list.map(asRock);
      layRocks();
      return fluid;
    },
    /**
     * Walls: one number for each character of the grid, 0 for none (null: no walls at all).
     * Water, waves and ink stop at them, however thin or slanted they stand; ink under a new
     * one is gone. They're not drawn: `draw` leaves their characters as the grid has them.
     * They are copied, so call it again when they change. (A float doesn't feel them.)
     */
    setWalls(cells) {
      if (cells && cells.length !== cols * rows) throw new Error(`fried-fluid: walls are one number for each character, ${cols * rows} of them for ${cols} x ${rows} (got ${cells.length})`);
      const had = walls;
      walls = null;
      if (cells) for (let at = 0; at < cells.length; at++) if (cells[at] > 0) { if (!walls) walls = new Uint8Array(cols * rows); walls[at] = 1; for (const f of inks) f[at] = 0; }
      if (had || walls) { layRocks(); hold(); for (let c = 0; c < high.length; c++) if (solid[c]) high[c] = 0; }
      return fluid;
    },
    /** The whirls in it now: where the eye of each is, how wide it is (rows) and how fast it turns (above 0: clockwise). */
    get whirls() { return eyes.map((e) => ({ x: e.x * 2, y: e.y, r: e.r, spin: e.spin })); },
    get rocks() { return rocks.map(({ x, y, r, float, seed }) => ({ x, y, r, float, seed })); },
    /** One more rock. With `splash` (the default) it drops in, and the water it shoves aside runs out as a ring. Returns which it is. */
    addRock(rock, { splash = true } = {}) {
      const r = asRock(rock, rocks.length);
      rocks.push(r);
      keepIn(r); knock(); layRocks();
      if (splash) land(r, 0.9);
      return rocks.length - 1;
    },
    /** Sinks a rock: the water closes over it, and a ring runs out. The ones after it move up a place. */
    removeRock(k) {
      const r = needRock(k);
      rocks.splice(k, 1);
      layRocks();
      land(r, -1);
      return fluid;
    },
    /** Which rock is at a character, or -1: the nearest, where several are. `slack` rows of room round it, for a finger. */
    rockAt(x, y, slack = 0) {
      let best = -1, near = slack;
      rocks.forEach((r, k) => {
        let dx = (x - r.x) / 2, dy = y - r.y;
        if (o.borders === "wrap") { dx -= Math.round(dx / nx) * nx; dy -= Math.round(dy / ny) * ny; }
        const d = Math.sqrt(dx * dx + dy * dy) - r.r;
        if (d <= near) { near = d; best = k; }
      });
      return best;
    },
    /** Takes hold of a rock: it stays where `moveRock` puts it, however the water runs, until `letGo`. */
    holdRock(k) { const r = needRock(k); r.held = true; r.vx = r.vy = r.goX = r.goY = r.flingX = r.flingY = 0; return fluid; },
    /**
     * Moves a rock to (x, y) over `dt` seconds. It shoves the water in its way, all along the
     * way it came, and any rock that is in it.
     */
    moveRock(k, x, y, dt = 1 / 15) {
      if (odd("moveRock", { x, y, dt: dt === Infinity ? 0 : dt })) return fluid;
      const r = needRock(k), t = Math.max(1e-3, dt), top = o.maxSpeed * 0.6, x0 = r.x, y0 = r.y, held = r.held;
      r.x = clamp(x, 0, cols); r.y = clamp(y, 0, rows);
      let vx = r.vx + (r.x - x0) / 2 / t, vy = r.vy + (r.y - y0) / t;
      const fast = Math.sqrt(vx * vx + vy * vy);
      if (fast > top) { vx *= top / fast; vy *= top / fast; }
      r.vx = r.flingX = vx; r.vy = r.flingY = vy;
      r.held = r.moved = true;
      if (o.borders === "walls") keepIn(r);
      knock();
      const round = goesRound(x0, y0, r.x, r.y);
      if (round) mark(r.x / 2, r.y, r.r * 1.8, round);
      // A long way at once is a sweep, not a jump: the water between is taken along too.
      const far = Math.hypot((r.x - x0) / 2, r.y - y0), n = Math.min(24, Math.floor(far / (r.r * 0.6)));
      for (let q = 1; q <= n; q++) push(x0 + ((r.x - x0) * q) / (n + 1), y0 + ((r.y - y0) * q) / (n + 1), vx, vy, r.r * 0.5, 0.6, -1, 0, round);
      r.held = held;
      layRocks();
      fresh = 1;
      return fluid;
    },
    /** Lets go of a rock: it goes on the way it was going (a rock soon stops, a float sails on), and settles into the water with a ring. */
    letGo(k) {
      const r = needRock(k), fast = Math.hypot(r.flingX, r.flingY);
      r.held = r.moved = false;
      r.goX = r.flingX; r.goY = r.flingY; r.flingX = r.flingY = r.vx = r.vy = 0;
      land(r, Math.min(0.8, 0.35 + fast * 0.02));
      return fluid;
    },
    /**
     * Steps on to `time` seconds (a loop's clock), `rate` times a second, at most 4 at once. Returns how many it took.
     * For water with no clock of its own: with one, `step` and `between`.
     */
    update(time) {
      moved = false;
      if (!Number.isFinite(time)) return 0;
      if (last === null || time < last) { last = time; moved = true; return 0; }
      const due = Math.max(0, Math.floor((time - last) * rate + 1e-6)), n = Math.min(4, due);
      for (let q = 0; q < n; q++) fluid.step(1 / rate);
      if (n) last = due > 4 ? time : last + due / rate;
      const f = easy() ? soft.frame(time, rate) : null, before = part;
      part = f === null ? 1 : soft.part(time, last, rate);
      moved = f === null ? n > 0 || part !== before : f !== shown;
      shown = f;
      return n;
    },
    /** Whether the last `update` made another picture: draw when it did. At 8-bit that is every step; with `smooth`, as many as it asks for. */
    get moved() { return moved; },
    /** For a clock of your own, and a `smooth` that isn't at 8-bit: draws the water `part` (0..1) of the way from before the last `step` to now, until the next one. */
    between(p) { part = p >= 0 && p < 1 ? p : 1; return fluid; },
    /** How thick the ink is at a character in the picture `draw` makes now: `ink`, but between two steps with `smooth`. */
    seen(x, y) {
      const b = fluid.ink(x, y);
      if (!BETWEEN() || !(x >= 0 && y >= 0 && x < cols && y < rows)) return b;
      let a = 0;
      for (let k = 0, at = Math.floor(y) * cols + Math.floor(x); k < count; k++) a += past.of[12 + k][at];
      return a + (b - a) * part;
    },
    /** How thick the ink is at a character: one ink's, or all of them together. */
    ink(x, y, k = -1) {
      if (!(x >= 0 && y >= 0 && x < cols && y < rows)) return 0;
      const at = Math.floor(y) * cols + Math.floor(x);
      if (k >= 0) return inks[k][at];
      let sum = 0;
      for (const f of inks) sum += f[at];
      return sum;
    },
    /**
     * The velocity at a character at the last step, in rows a second: { x, y } (x in squares of water, as wide as a row is tall).
     * Give it an object of yours as `out` and it fills that: nothing new is made, for one asked many times a picture.
     */
    flow(x, y, out = { x: 0, y: 0 }) {
      const c = clamp(Math.floor(y), 0, ny - 1) * nx + clamp(Math.floor(x / 2), 0, nx - 1);
      out.x = cu[c]; out.y = cv[c];
      return out;
    },
    /** How far the surface stands above its level (0) at a character, as a share of the depth. */
    height(x, y) { return high[clamp(Math.floor(y), 0, ny - 1) * nx + clamp(Math.floor(x / 2), 0, nx - 1)]; },
    /**
     * Draws the water. With a `sea` it fills the grid; without, it goes over what's there.
     * - `inks`: a ramp of colours for each ink, deep to bright.
     * - `follow`: what the colour follows: "ink" (how thick), "speed", or "spin" (one
     *   way takes the first ramp, the other way the second).
     * - `glow`: 0..1, how far bright ink lights the characters round it. It only ever
     *   colours characters that are there: nothing is filled in.
     * - `glint`: glints that step downstream where the water runs (default true).
     * - `pixel`: how many rows share one shade, and twice as many columns: the picture is
     *   made of squares that change all at once, like a game's big pixels, while every
     *   character in them stays its own. 0 (default): each character has its own shade.
     * - `sea`: { colors, rolled }: draws the open water as well, over the whole grid. `colors`
     *   is a ramp: four dark shades for the swell, trough to crest, then any more for its
     *   waves and currents, up to foam. `rolled` is how many steps the swell has rolled on
     *   (count it up a few times a second; left alone, it lies still).
     * - `relief`: 0..1, how strongly the waves are lit (default 0.6).
     * - `stream`: without a `sea`, a colour for clear water that is moving (null: only ink shows).
     * - `rock`: a ramp for the rocks, dark to lit; `float`: one for the floats (default: the last ink's).
     * - `glyphs`: bands of glyphs, thinnest first; `min`: the thinnest ink drawn.
     * Returns how many characters it drew.
     */
    draw(grid, opts) { return BETWEEN() ? between(() => paint(grid, opts, ticks - 1 + part)) : paint(grid, opts, ticks); },
    /** Another size: the water starts again, still and clear. Rocks keep their place as a share of it; walls go (`setWalls` again). */
    resize(c, r) {
      if (!(Number.isInteger(c) && c > 3 && Number.isInteger(r) && r > 3)) throw new Error(`fried-fluid: water needs whole cols and rows above 3 (got ${c} x ${r})`);
      const fx = c / cols, fy = r / rows;
      cols = c; rows = r;
      walls = null;
      alloc();
      if (rocks.length) { for (const k of rocks) { k.x *= fx; k.y *= fy; keepIn(k); } layRocks(); }
      return fluid;
    },
    /** Still and clear again. The rocks and walls stay. */
    clear() {
      for (const f of [u, v, u2, v2, cu, cv, curl, fast, high, slidX, slidY, white, level, wave, flecks, fleckLife, ...inks, ...inks2]) f.fill(0);
      past = null; part = 1;
      spin.fill(0); worked.fill(0); pushed = false; turning = 0; springs = []; eyes = []; trails = [];
      riverX = riverY = rested = 0; most.fill(0); quick = fresh = steep = slid = whitest = 0; course = -1; inkTop = rows; inkEnd = -1;
      return fluid;
    },
  };

  // What `lift` comes to when nothing is rounded: the same steps, with slopes between them.
  const rise = (s, at) => clamp((s / at - 0.8) / 0.4, 0, 1);
  const HEIGHTS = [0.005, 0.013, 0.028, 0.055, 0.13, 0.2], LIFTS = [-2, 0.5, 1.5, 2.5, 3.5, 4];
  function liftOf(face, up) {
    if (up < 0) return face + (Math.min(face, -1) - face) * clamp((-up - 0.03) / 0.04, 0, 1);
    let k = 1;
    while (k < 5 && up > HEIGHTS[k]) k++;
    return Math.max(face, up <= HEIGHTS[0] ? -2 : LIFTS[k - 1] + (LIFTS[k] - LIFTS[k - 1]) * Math.min(1, (up - HEIGHTS[k - 1]) / (HEIGHTS[k] - HEIGHTS[k - 1])));
  }

  // The picture itself, of whatever the arrays hold; T is how many steps it has taken by then.
  function paint(grid, { inks: ramps, follow = "ink", glow: shine = 0, glint = true, pixel = 0, relief = 0.6, sea = null, stream = null, rock = [0x1a1d22, 0x343a42, 0x5a636e], float = null, glyphs = INK_GLYPHS, min = 0.05 }, T) {
    if (!Array.isArray(ramps) || ramps.length < count || ramps.some((r) => !r || !r.length)) throw new Error(`fried-fluid: draw needs inks, a ramp of colours (deep to bright) for each of its ${count} inks`);
    if (!FOLLOWS.includes(follow)) throw new Error(`fried-fluid: follow is one of ${FOLLOWS.join(", ")} (got ${follow})`);
    if (!(Number.isInteger(pixel) && pixel >= 0 && pixel <= 16)) throw new Error(`fried-fluid: pixel is how many rows share one shade, 0 (each character its own) to 16 (got ${pixel})`);
    if (grid.cols !== cols || grid.rows !== rows) throw new Error(`fried-fluid: the grid is ${grid.cols} x ${grid.rows} and the water ${cols} x ${rows}`);
    if (sea && !(sea.colors && sea.colors.length >= 4)) throw new Error("fried-fluid: sea needs colors, a ramp of 4 or more: four for the swell, dark to light, then its waves");
    const bands = bandsOf(glyphs), nb = bands.length, buoy = float ?? ramps[count - 1];
    const lie = sea ? sea.colors.length - 1 : 0, E = easy(), roll = sea ? sea.rolled ?? 0 : 0, rolled = Math.floor(roll), rolling = E ? roll - rolled : 0, joined = o.borders === "wrap";
    const steepest = relief * 70, wavy = relief > 0 && steep > 0.004, river = heavy ? Math.sqrt(riverX * riverX + riverY * riverY) : 0, brisk = Math.max(5, o.current * 1.5, river * 1.1), wild = Math.max(16, river * 1.45), spark = Math.max(5, river), slack = river > 3 ? river * 0.45 : 0, up1 = heavy ? wave : high, foamy = sea && whitest > 0.05, wink = Math.floor(T / 3) * 89;
    const { ch, fg } = grid;
    const lit = shine > 0 && lightUp(shine);
    // What is worked out once and shared: a character, or a square of them.
    const wide = pixel ? pixel * 2 : 1, tall = pixel || 1;
    let drawn = 0;
    for (let y0 = 0; y0 < rows; y0 += tall) for (let x0 = 0; x0 < cols; x0 += wide) {
      const x1 = Math.min(cols, x0 + wide), y1 = Math.min(rows, y0 + tall);
      let sum = 0, k = 0, thick = -1;
      for (let q = 0; q < count; q++) {
        let a = 0;
        if (most[q] > 0) {
          const d = inks[q];
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a += d[y * cols + x];
          a /= (x1 - x0) * (y1 - y0);
        }
        sum += a;
        if (a > thick) { thick = a; k = q; }
      }
      const xm = (x0 + x1 - 1) >> 1, ym = (y0 + y1 - 1) >> 1, c = ym * nx + (xm >> 1), s = fast[c];
      // Eight headings; the water's own squares are square, so the angle is true.
      const turn = s > 2 ? Math.round((Math.atan2(cv[c], cu[c]) / Math.PI) * 4) & 7 : 0;
      // A glint: every fifth step along the current, moving down it a step at a time.
      const beat = glint && s > spark ? mod(Math.floor((x0 >> 1) / tall) * HEAD_X[turn] + Math.floor(y0 / tall) * HEAD_Y[turn] - T, 5) : 2.5;
      // (Smoother, it is on its way from one to the next: one goes out as the next lights up.)
      const bright = E ? Math.max(0, 1 - Math.min(beat, 5 - beat)) : beat === 0 ? 1 : 0;
      if (sum >= min && turning > 0) sum *= wound(x0, x1, y0, y1);
      const inky = sum >= min;
      // Lit from the top left, like the rocks: a slope that faces that way catches the light.
      let face = 0;
      if (wavy) {
        const l = xm > 1 ? c - 1 : c, r = (xm >> 1) + 1 < nx ? c + 1 : c, up = ym ? c - nx : c, dn = ym + 1 < ny ? c + nx : c;
        face = ((up1[r] - up1[l]) * 0.8 + (up1[dn] - up1[up])) * steepest;
        if (!E) face = Math.round(face);
        if (face > 3) face = 3; else if (face < -2) face = -2;
      }
      let band = bands[0], color = 0, streaks = 0;
      if (inky) {
        const t = sum >= 1 ? 0.999 : (sum - min) / (1 - min);
        let ramp = ramps[k], g = t;
        if (follow === "speed") g = Math.min(0.999, 0.17 + Math.sqrt(s / 60));
        else if (follow === "spin") { ramp = ramps[count > 1 && curl[c] < 0 ? 1 : 0]; g = Math.min(0.999, 0.17 + Math.sqrt(Math.abs(curl[c]) / 18)); }
        if (E) color = soft.color(ramp, g + (bright + clamp(face * 0.6, -1, 1)) / ramp.length);
        let shade = Math.floor(g * ramp.length);
        if (bright) shade++;
        // (A wave shows on the ink too: a step brighter on its lit side, a step darker behind.)
        shade += face > 1 ? 1 : face < 0 ? -1 : 0;
        if (shade < 0) shade = 0; else if (shade >= ramp.length) shade = ramp.length - 1;
        band = bands[Math.floor(t * nb)];
        if (!E) color = ramp[shade];
        if (s > 7 && t < 0.72) streaks = 0.75;
      } else if (stream !== null && s > 4) {
        color = bright ? mixColor(stream, 0xffffff, 0.25 * bright) : stream;
        streaks = 0.2 + s / 60;
      }
      // How far the sea here has slid, in whole characters, and how much it's lifted by its waves.
      let sx = 0, sy = 0, lift = 0, pool = 0, arm = 0;
      if (sea && !inky) {
        if (slid || heavy) { sx = Math.round((slidX[c] + ranX) * 2); sy = Math.round(slidY[c] + ranY); }
        // Where the water has run to, it stands fuller.
        if (heavy) pool = level[c] > 0.08 ? 1 : level[c] < -0.08 ? -1 : 0;
        // A crest is lit for its height too, so a ring shows all the way round.
        const up = wavy ? up1[c] * relief : 0;
        if (E) { lift = liftOf(face, up) + rise(s, brisk) + rise(s, wild) - (slack > 0 ? 1 - rise(s, slack) : 0); if (heavy) pool = clamp((Math.abs(level[c]) - 0.04) / 0.08, 0, 1) * Math.sign(level[c]); }
        else lift = (up < -0.05 ? Math.min(face, -1) : Math.max(face, up > 0.13 ? 4 : up > 0.055 ? 3 : up > 0.028 ? 2 : up > 0.013 ? 1 : -2)) + (s > wild ? 2 : s > brisk ? 1 : s < slack ? -1 : 0);
        if (s > 2) streaks = Math.min(0.75, 0.12 + s / 30);
        if (turning > 0) {
          // A whirl: its far side catches the light, all the way down into the eye, and the sea's own swells show as the arms it winds them into.
          let z = spin[ym * U + (xm >> 1)];
          if (z < 0) z = -z;
          if (E) {
            // (The same, with no step from one to the next.)
            const inside = clamp(z * 20 - 0.5, 0, 1);
            arm = inside + clamp(z * 2.5 - 0.5, 0, 1) + clamp(z - 0.5, 0, 1);
            lift += (face - lift) * inside * clamp(-up * 20 - 0.5, 0, 1) * clamp(face, 0, 1) + (rise(s, 5) + rise(s, 10)) * inside;
          } else if (z > 0.05) { arm = z > 1 ? 3 : z > 0.4 ? 2 : 1; if (up < -0.05 && face > 0) lift = face; if (s > 5) lift += s > 10 ? 2 : 1; }
        }
      }
      let l = 0, light = 0;
      if (lit && !inky) {
        let best = 0, from = 0;
        for (let q = 0; q < count; q++) if (most[q] > 0 && glow[q][c] > best) { best = glow[q][c]; from = q; }
        // In whole steps, so the light has edges, and a small flicker redraws nothing.
        const near = best * shine * 2;
        if (near > 0.03) { l = E ? Math.min(20, Math.round(near * 20 + 1)) * 0.045 : Math.min(5, 1 + Math.floor(near * 5)) * 0.18; const r = ramps[from]; light = r[Math.min(r.length - 1, Math.floor(r.length * 0.6))]; }
      }
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const at = y * cols + x;
        if (rockShade[at]) {
          if (rockShade[at] === WALL) continue;
          const adrift = rockShade[at] > FLOAT, level = rockShade[at] - 1 - (adrift ? FLOAT : 0), band = level >= LIT, face = band ? level - LIT : level, r = adrift ? buoy : rock;
          ch[at] = ROCK_CODES[face];
          fg[at] = band ? r[r.length - 1] : r[Math.min(r.length - 1, Math.floor((face / LIT) * r.length))];
          drawn++;
          continue;
        }
        if (inky) {
          const h = dice[at] / 256;
          ch[at] = h < streaks ? STREAK[turn] : band[Math.floor(h * band.length)];
          fg[at] = color;
          drawn++;
          continue;
        }
        let moved = false;
        if (sea) {
          // The very characters that lay upstream, carried here.
          let fx = x - sx, fy = y - sy;
          if (sx || sy) {
            // (Folded over at the edges, as often as it takes: the sea has no seam.)
            if (heavy) { fx = mod(fx, 2 * cols); if (fx >= cols) fx = 2 * cols - 1 - fx; fy = mod(fy, 2 * rows); if (fy >= rows) fy = 2 * rows - 1 - fy; }
            else if (joined) { fx = mod(fx, cols); fy = mod(fy, rows); }
            else { if (fx < 0) fx = -fx; if (fx >= cols) fx = 2 * cols - 1 - fx; if (fy < 0) fy = -fy; if (fy >= rows) fy = 2 * rows - 1 - fy; if (!(fx >= 0 && fx < cols)) fx = x; if (!(fy >= 0 && fy < rows)) fy = y; }
          }
          const src = fy * cols + fx, h = dice[src] / 256, swell = phase[src] - rolled, p = (rolling > h ? swell - 1 : swell) & 15;
          // Foam is finer than the squares: each character has its own, and it winks.
          const froth = foamy ? white[y * nx + (x >> 1)] : 0;
          if (froth > 0.05 && ((dice[at] + (E ? Math.floor(T / 3 + dice[dice.length - 1 - at] / 256) * 89 : wink)) & 255) / 256 < froth * 0.8) {
            const thick = Math.min(FOAM.length - 1, Math.floor(froth * FOAM.length));
            ch[at] = FOAM[thick][dice[at] & 1];
            fg[at] = sea.colors[thick > 1 ? lie : Math.max(0, lie - 1)];
            drawn++;
            continue;
          }
          if (E) {
            // (The same, with nothing rounded off; the character is that of the nearest shade.)
            const flat = SWELL[swell & 15] + (SWELL[(swell - 1) & 15] - SWELL[swell & 15]) * rolling;
            const deep = Math.min(lie, clamp((pool ? clamp(flat + pool, 0, 3) : flat) + lift - gloom[at] * 2 + arm * clamp(flat - 1, 0, 1), 0, lie) + bright), near = Math.round(deep);
            ch[at] = h < streaks ? STREAK[turn] : near > 3 ? CREST[Math.min(CREST.length - 1, near - 4)][Math.floor(h * 4)] : SWELL_GLYPHS[hand[src]][p];
            fg[at] = soft.color(sea.colors, (deep + 0.5) / (lie + 1));
            if (l > 0) fg[at] = mixColor(fg[at], light, l);
            drawn++;
            continue;
          }
          let shade = (pool ? Math.max(0, Math.min(3, SWELL[p] + pool)) : SWELL[p]) + lift - gloom[at] * 2 + (arm && SWELL[p] > 1 ? arm : 0);
          if (shade < 0) shade = 0; else if (shade > lie) shade = lie;
          if (bright && shade < lie) shade++;
          ch[at] = h < streaks ? STREAK[turn] : shade > 3 ? CREST[Math.min(CREST.length - 1, shade - 4)][Math.floor(h * 4)] : SWELL_GLYPHS[hand[src]][p];
          fg[at] = sea.colors[shade];
          moved = lift !== 0 || slid > 0;
        } else {
          moved = streaks > 0 && dice[at] / 256 < streaks;
          if (moved) { ch[at] = STREAK[turn]; fg[at] = color; }
        }
        if (l > 0) fg[at] = mixColor(fg[at], light, l);
        if (moved || l > 0) drawn++;
      }
    }
    if (sea && (o.current > 0 || (heavy && quick > 0.5))) drawn += drawFlecks(ch, fg, sea.colors, min);
    return drawn;
  }

  // Each fleck: a short dash along the way it came, brightest at its head.
  function drawFlecks(ch, fg, colors, min) {
    const lie = colors.length - 1, inky = most.some((m) => m >= min);
    let drawn = 0;
    for (let k = 0; k < fleckLife.length; k++) {
      const at = k * TAIL * 2, left = fleckLife[k];
      if (!(left > 0)) continue;
      const c = Math.min(ny - 1, flecks[at + 1] | 0) * nx + Math.min(nx - 1, flecks[at] | 0), s = fast[c];
      if (s < 0.25) continue;
      const head = Math.min(lie, (left < 0.6 ? 3 : 5) + (s > 14 ? 1 : 0));
      for (let q = TAIL - 1; q > 0; q--) {
        const x1 = flecks[at + q * 2] * 2, y1 = flecks[at + q * 2 + 1], x0 = flecks[at + q * 2 - 2] * 2, y0 = flecks[at + q * 2 - 1], dx = x0 - x1, dy = y0 - y1;
        const n = Math.min(24, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        if (!n) continue;
        const turn = Math.round((Math.atan2(dy, dx / 2) / Math.PI) * 4) & 7, color = colors[Math.max(0, head - (q > 4 ? 2 : q > 2 ? 1 : 0))];
        for (let z = 1; z <= n; z++) {
          const x = (x1 + (dx * z) / n) | 0, y = (y1 + (dy * z) / n) | 0;
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const to = y * cols + x;
          if (rockShade[to]) continue;
          // (Under ink it doesn't show: looked at once a dash.)
          if (inky && z === 1) { let sum = 0; for (let i = 0; i < count; i++) if (most[i] > 0) sum += inks[i][to]; if (sum >= min) break; }
          ch[to] = q === 1 && z === n ? FLECK : STREAK[turn]; fg[to] = color;
          drawn++;
        }
      }
    }
    return drawn;
  }

  // How bright each ink is round about: its thickness above a threshold, blurred outwards.
  function lightUp(shine) {
    let any = false;
    const reach = 1 + Math.round(shine * 4), w = nx, C = cols, bl = blur;
    // Only the rows with ink in them, and as far round them as it reaches.
    const lo = Math.max(0, inkTop - reach), hi = Math.min(ny - 1, inkEnd + reach), at = lo * w, h = hi - lo + 1;
    for (let k = 0; k < count; k++) {
      const f = inks[k], g = glow[k];
      if (!(most[k] > 0.15) || h < 1) { if (most[k] > 0) g.fill(0); continue; }
      any = true;
      g.fill(0, 0, at); g.fill(0, at + h * w);
      for (let j = lo, c = at; j <= hi; j++) for (let i = 0, p = j * C; i < w; i++, c++, p += 2) {
        const val = i * 2 + 1 < C ? (f[p] + f[p + 1]) * 0.5 : f[p];
        g[c] = val > 0.15 ? Math.min(1.2, (val - 0.15) * 1.6) : 0;
      }
      box(g, bl, w, h, 1, w, reach, at); box(bl, g, h, w, w, 1, reach, at);
    }
    return any;
  }
  // A running average `reach` either side, along lines of `len` (`step` apart) of which there are `lines`.
  function box(from, to, len, lines, step, line, reach, start) {
    const size = 2 * reach + 1;
    for (let l = 0; l < lines; l++) {
      const s = start + l * line;
      let sum = 0;
      for (let q = -reach; q <= reach; q++) if (q >= 0 && q < len) sum += from[s + q * step];
      for (let q = 0; q < len; q++) {
        to[s + q * step] = sum / size;
        const out = q - reach, into = q + reach + 1;
        if (out >= 0) sum -= from[s + out * step];
        if (into < len) sum += from[s + into * step];
      }
    }
  }

  alloc();
  fluid.set(opts);
  if (opts.rocks) fluid.setRocks(opts.rocks);
  return fluid;
}

// Bands of glyphs as character codes, worked out once for each list.
const bandCache = new WeakMap();
function bandsOf(glyphs) {
  let b = bandCache.get(glyphs);
  if (b) return b;
  if (!Array.isArray(glyphs) || !glyphs.length || glyphs.some((g) => !g || !g.length)) throw new Error("fried-fluid: glyphs is a list of bands, each a list of one or more glyphs");
  b = glyphs.map((g) => g.map(code));
  bandCache.set(glyphs, b);
  return b;
}
