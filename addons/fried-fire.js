// fried-fire.js -- optional addon: fire drawn in character cells, alive, and
// the sparks, embers and smoke that rise off it.
//
// Two parts, both plain data that runs in Node:
//
// createFire(cols, rows, opts) is a field of heat over the grid, stepped a
// fixed number of times a second. Fuel along a source row keeps it hot; each
// step the heat rises a row, spreads a little sideways, and cools by a
// cooling pattern that rises with it, so the fire breaks into tongues that
// lick up, part and join, never the same twice. `draw` turns heat into
// characters: sparse ones where it is thin (. ' `), denser ones as it gets
// hotter (^ * % #), slanted ones along a tongue's edge (/ \), and a colour
// from a ramp, deep at the tips to bright at the heart. Lay two or three
// fires over one another for depth: a wide dim one behind, the body, and a
// small hot heart in front, each drawn over the last.
//
// createSparks(opts) is a handful of particles: sparks that fly up, slow,
// flutter and fade; embers that drift; smoke that rises slowly and thins.
// Each changes glyph and colour as it ages. They are drawn as fried-grid
// sprites (smooth, between cells, on the renderer's overlay) or, with
// `draw`, into the grid's cells.
//
//   const fire = createFire(cols, rows, {
//     sources: [{ x: 30, y: rows - 3, width: 20 }],
//     height: 14,                                   // rows a full flame reaches
//   });
//   const sparks = createSparks();
//   // each frame:
//   fire.update(loop.time);
//   grid.copyFrom(still);
//   fire.draw(grid, { colors: [0x5a1a08, 0xb8360c, 0xf06a12, 0xffb52e, 0xfff0b0] });
//   if (Math.random() < 0.2) sparks.emit(1, { x: 40, y: fire.top(30, 50) });
//   sparks.update(loop.time);
//   renderer.draw(grid);
//   renderer.sprites(sparks.sprites());
//
// ASCII only by default. Colours are 0xRRGGBB integers. The same seed gives
// the same fire, step for step, so a test can pin a picture.

import { mixColor } from "./fried-grid.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mod = (a, n) => ((a % n) + n) % n;
// A setting, or `other` where it is missing or not a number (one NaN put the fire out for good).
const num = (v, other) => (v === null || v === undefined || Number.isNaN(+v) ? other : +v);

/** A small seeded random number generator (mulberry32): the same seed, the same numbers. */
export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A whole-number hash to 0..1, for picking a glyph that stays with the flame it is in.
function hash3(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise along one line: random values at whole numbers, eased between.
function noise1(x, s) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash3(i, 0, s) * (1 - u) + hash3(i + 1, 0, s) * u;
}

const checkBacks = (backs) => { if (backs && !(Array.isArray(backs) && backs.length)) throw new Error("fried-fire: backs is a list like colors, deep to bright, of 0xRRGGBB or null (the paper as it is)"); };
// What lies behind a character `v` hot. Smooth, it is between two of the ramp's colours, but never between one and the bare paper.
function behind(backs, v, bg, soft) {
  if (!backs) return bg;
  const n = backs.length, w = v * n, i = Math.max(0, Math.floor(w - 0.5));
  return soft && typeof backs[i] === "number" && typeof backs[Math.min(n - 1, i + 1)] === "number" ? soft.color(backs, v) : backs[Math.floor(w)] ?? bg;
}
// `smooth`, as a tool takes it: null, or what fried-smooth's createSmooth gives.
function smoothOf(s, who) {
  if (s === undefined || s === null) return null;
  if (typeof s.part !== "function" || typeof s.frame !== "function" || typeof s.color !== "function") throw new TypeError(`fried-fire: ${who} takes smooth: createSmooth({ value: 0.5 }), from fried-smooth.js, and got ${JSON.stringify(s)}`);
  return s;
}

// The last few steps of a fire, kept so that it can be drawn between them. Nothing is kept, or made, at 8-bit.
function createTrail() {
  const kept = [], went = [];                    // the heat after each step, and whatever its characters ride on
  let n = 0, part = 1, shown = null, blend = new Float32Array(0);
  const trail = {
    /** Between which two steps the picture is (`k` and the next), and how far on (`f`). */
    k: 0, f: 1,
    begin(heat, ride) { n = 0; part = 1; trail.add(heat, ride); },
    add(heat, ride) { if (!kept[n] || kept[n].length !== heat.length) kept[n] = new Float32Array(heat.length); kept[n].set(heat); went[n++] = ride; },
    drop() { n = 0; part = 1; },
    /** The picture is `p` of the way from the first of them to the last. Whether that is another one than it was. */
    at(p) { p = n > 1 ? clamp(num(p, 1), 0, 1) : 1; const other = p !== part; part = p; return other; },
    get part() { return part; },
    /** The picture at `time`, `steps` after the one before. Whether it is another one. */
    show(smooth, time, last, rate, steps) {
      const f = smooth !== null && smooth.value > 0 ? smooth.frame(time, rate) : null, other = trail.at(f === null ? 1 : smooth.part(time, last, rate));
      const moved = f === null ? steps > 0 || other : f !== shown;
      shown = f;
      return moved;
    },
    /** The heat to draw, or null where it is simply the heat there is. */
    look() {
      if (!(part < 1)) return null;
      const u = part * (n - 1), k = Math.min(n - 2, Math.floor(u)), f = u - k, a = kept[k], b = kept[k + 1];
      trail.k = k; trail.f = f;
      if (blend.length !== a.length) blend = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) blend[i] = a[i] + (b[i] - a[i]) * f;
      return blend;
    },
    ride(late) { return went[late ? trail.k + 1 : trail.k]; },
  };
  return trail;
}

/**
 * The glyphs fire is drawn in, by heat: a list of bands, coolest first, each a
 * few glyphs of about the same weight (a cell picks one and keeps it while its
 * flame rises). ASCII only.
 */
export const FIRE_GLYPHS = Object.freeze([
  Object.freeze([".", "'", "`", ","]),
  Object.freeze(["'", ":", ";", "`"]),
  Object.freeze(["^", "\"", "~", "'"]),
  Object.freeze(["^", "*", "i", "!"]),
  Object.freeze(["*", "x", "%", "&"]),
  Object.freeze(["%", "#", "&", "@"]),
]);

/** The glyphs for a dim fire behind another: thin all the way up. */
export const FIRE_GLYPHS_THIN = Object.freeze([
  Object.freeze([".", "`", ","]),
  Object.freeze(["'", ".", "`"]),
  Object.freeze([":", "'", ";"]),
  Object.freeze(["^", ":", "\""]),
]);

/**
 * A fire over a cols x rows grid. Options:
 * - `sources`: [{ x, y, width, power? }]: fuel along row `y` from column `x`,
 *   `width` columns wide, burning at `power` (0..1, default 1), hottest in the
 *   middle. The flames rise from that row.
 * - `height`: about how many rows a flame at full power reaches (default
 *   three quarters of `rows`).
 * - `rate`: steps a second (default 24). More is a livelier fire.
 * - `turbulence`: 0..1, how ragged the tongues are (default 0.55).
 * - `wind`: columns the flames lean a row, -2..2 (default 0). With characters about
 *   twice as tall as wide, 1 leans a flame about 27 degrees and 2 about 45. A change
 *   reaches the fuel row first and climbs the flame a row a step, so a flame bends.
 *   `setWind` gives each place one of its own.
 * - `flicker`: 0..1, how much the whole fire breathes up and down (default 0.35).
 * - `seed`: the same seed, the same fire.
 * - `warm`: steps run at once, so the first picture is already burning (default 48).
 * - `smooth`: fried-smooth's setting: drawn between its steps, which stay the same. Left out: 8-bit.
 */
export function createFire(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 0 && Number.isInteger(rows) && rows > 1)) throw new Error(`fried-fire: a fire needs whole cols > 0 and rows > 1 (got ${cols} x ${rows})`);
  const seed = opts.seed ?? 1;
  const rand = seeded(seed);
  let sources = [];
  let height = num(opts.height, Math.max(2, rows * 0.75));
  let rate = num(opts.rate, 24);
  let turbulence = clamp(num(opts.turbulence, 0.55), 0, 1);
  let wind = clamp(num(opts.wind, 0), -2, 2);
  let flicker = clamp(num(opts.flicker, 0.35), 0, 1);
  let heat = new Float32Array(cols * rows);
  let next = new Float32Array(cols * rows);
  let fuel = new Uint8Array(rows);            // rows that hold fuel this step
  // The cooling pattern: smooth bumps, twice as tall as the grid, that rise with the flames.
  let coolRows = rows * 2 + 8;
  let cool = new Float32Array(cols * coolRows);
  let scroll = 0, ticks = 0, last = null;
  /** @type {Float32Array | null} */ let bed = null;   // how hard each cell burns by itself, when the fuel is a whole ground and not rows
  /** @type {ArrayLike<number> | null} */ let winds = null;   // how far the flames lean at each cell, on top of `wind`
  // For `lift` alone, and only once it is asked: how much burns to the left of each column, the row it stands on, and the step that was at.
  /** @type {Float64Array | null} */ let burns = null;
  let foot = 0, burnsAt = -1;
  function weigh() {
    if (!burns || burns.length !== cols + 1) burns = new Float64Array(cols + 1);
    foot = -1;
    burns.fill(0);
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) if (heat[i] > 0.08) { burns[x + 1] += heat[i]; foot = y; }
    // (A flame at full power, `height` rows of it, cools evenly on its way: half of them is all of it.)
    const full = Math.max(1, Math.min(height, foot + 1) * 0.5);
    for (let x = 1; x <= cols; x++) burns[x] = burns[x - 1] + Math.min(1.2, burns[x] / full);
    burnsAt = ticks;
  }
  let smooth = smoothOf(opts.smooth, "createFire"), moved = false;
  const trail = createTrail(), easy = () => smooth !== null && smooth.value > 0;
  // `n` steps, of which the last `shown` are the way from one picture to the next.
  function steps(n, shown) {
    const keep = easy();
    if (!keep) trail.drop();
    for (let i = 0; i < n; i++) { if (keep && i === n - shown) trail.begin(heat, scroll); step(); if (keep && i >= n - shown) trail.add(heat, scroll); }
  }

  function makeCooling() {
    const r = seeded(seed * 7919 + 13);
    const a = new Float32Array(cols * coolRows);
    for (let i = 0; i < a.length; i++) a[i] = r();
    // Blur it twice so the bumps are a few cells across: tongues, not salt.
    const b = new Float32Array(a.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < coolRows; y++) {
        // (It wraps round both ways, so it can scroll for ever.)
        const row = y * cols, up = (y > 0 ? y - 1 : coolRows - 1) * cols, down = (y < coolRows - 1 ? y + 1 : 0) * cols;
        for (let x = 0; x < cols; x++) b[row + x] = (a[row + x] * 2 + a[row + (x > 0 ? x - 1 : cols - 1)] + a[row + (x < cols - 1 ? x + 1 : 0)] + a[up + x] + a[down + x]) / 6;
      }
      a.set(b);
    }
    // Stretch to 0..1 again, then around 1 by turbulence: 1 is even cooling, far from 1 ragged.
    let lo = Infinity, hi = -Infinity;
    for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < a.length; i++) {
      const v = (a[i] - lo) / (hi - lo || 1);
      cool[i] = Math.max(0, 1 + (v * 2 - 1) * (0.25 + 1.5 * turbulence));
    }
  }

  function setSources(list = []) {
    sources = list.map((s, k) => {
      if (!(Number.isFinite(s.x) && Number.isFinite(s.y) && s.width > 0)) throw new Error(`fried-fire: source ${k} needs x, y and a width above 0 (got ${JSON.stringify(s)})`);
      return { x: Math.round(s.x), y: Math.round(s.y), width: Math.max(1, Math.round(s.width)), power: Number.isFinite(s.power ?? 1) ? clamp(s.power ?? 1, 0, 1.5) : 1 };
    });
    fuel = new Uint8Array(rows);
    for (const s of sources) if (s.y >= 0 && s.y < rows) fuel[s.y] = 1;
    return fire;
  }

  // One step: the cooling rises a row, fuel burns, the heat rises a row.
  function step() {
    ticks++;
    scroll++;
    const t = ticks / 24;
    // Each row costs a flame about this much heat at even cooling.
    const k = 0.78 / Math.max(1, height);
    const breathe = 1 - flicker * 0.45 * noise1(t * 1.3, seed + 3);
    const lean = wind, blown = winds;
    for (let y = 0; y < rows; y++) {
      if (fuel[y]) continue;
      // (Every cell of the fire, every step: no functions and nothing made in here.)
      const row = y * cols, from = heat, chill = mod(y + scroll, coolRows) * cols;
      const b1 = y + 1 < rows ? (y + 1) * cols : -1, b2 = y + 2 < rows ? (y + 2) * cols : -1;
      // Right over the fuel there is nothing two rows down to draw from: the fuel row alone.
      const near = b2 < 0 || fuel[y + 1] === 1;
      for (let x = 0; x < cols; x++) {
        let sx = x - lean;
        if (blown && blown[row + x]) sx = x - clamp(lean + blown[row + x], -2, 2);
        // Lean by whole columns, the remainder by chance, so a light wind still shows.
        const base = Math.floor(sx), f = sx - base;
        sx = f > 0 && rand() < f ? base + 1 : base;
        const mid = sx >= 0 && sx < cols;
        const l = b1 >= 0 && sx >= 1 && sx <= cols ? from[b1 + sx - 1] : 0, m = b1 >= 0 && mid ? from[b1 + sx] : 0, r = b1 >= 0 && sx >= -1 && sx < cols - 1 ? from[b1 + sx + 1] : 0;
        const up = near ? (l + 2 * m + r) / 4 : (l + 2 * m + r + 1.2 * (mid ? from[b2 + sx] : 0)) / 5.2;
        const c = cool[chill + x] * k / breathe;
        next[row + x] = up > c ? up - c : 0;
      }
    }
    // Fuel: hottest in a source's middle, each cell flaring and dying on its own clock.
    for (let y = 0; y < rows; y++) if (fuel[y]) next.fill(0, y * cols, y * cols + cols);
    for (const s of sources) {
      if (s.y < 0 || s.y >= rows) continue;
      const row = s.y * cols;
      for (let i = 0; i < s.width; i++) {
        const x = s.x + i;
        if (x < 0 || x >= cols) continue;
        const u = s.width > 1 ? (i / (s.width - 1)) * 2 - 1 : 0;
        const shape = Math.sqrt(Math.max(0, 1 - u * u * 0.85));
        const wob = 0.62 + 0.48 * noise1(x * 0.45 + t * 2.1, seed + 11);
        const flare = rand() < 0.06 ? 0.35 : 0;
        next[row + x] = Math.max(next[row + x], Math.min(1.2, s.power * shape * (wob + flare)));
      }
    }
    // A burning ground: every cell of it is fuel, and what rises from the cells under it passes through.
    if (bed) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      const p = bed[i];
      if (!(p > 0)) continue;
      const v = Math.min(1.2, p * (0.62 + 0.48 * noise1(x * 0.45 + y * 2.7 + t * 2.1, seed + 11) + (rand() < 0.06 ? 0.35 : 0)));
      if (v > next[i]) next[i] = v;
    }
    const swap = heat; heat = next; next = swap;
  }

  function resize(c, r) {
    c = Math.floor(c); r = Math.floor(r);
    if (!(c >= 1 && r >= 2)) return fire;       // (a page not laid out yet is no size at all: it keeps the one it has)
    if (c === cols && r === rows) return fire;
    cols = c; rows = r;
    bed = winds = null;
    trail.drop();
    heat = new Float32Array(cols * rows);
    next = new Float32Array(cols * rows);
    // (Kept in step with the grid: a fire made taller and then shortened read
    // past the end of its cooling and went out every few seconds.)
    coolRows = rows * 2 + 8;
    cool = new Float32Array(cols * coolRows);
    burnsAt = -1;
    makeCooling();
    setSources(sources);
    return fire;
  }

  const fire = {
    get cols() { return cols; },
    get rows() { return rows; },
    /** Steps taken since the fire was made. */
    get ticks() { return ticks; },
    get sources() { return sources.map((s) => ({ ...s })); },
    setSources,
    /**
     * Fuel anywhere on the grid, for a ground that burns: one number a cell, 0 for none, up to
     * 1 (and a little over) for a full flame. Unlike a source's row, it lets the heat of what
     * burns below it pass. The array itself is read at every step, so change it in place; null
     * for none. A fire can have `sources` as well. `resize` lets go of it.
     */
    setBed(cells) {
      if (cells && cells.length !== cols * rows) throw new Error(`fried-fire: a bed is one number for each cell, ${cols * rows} of them for ${cols} x ${rows} (got ${cells.length})`);
      bed = cells || null;
      return fire;
    },
    /**
     * A wind that isn't the same everywhere: one number a cell, columns the flames lean a row
     * there, added to `wind` (together -2..2). A flame is blown by the cells it is in, so give it
     * the ones it will lean over and not its fuel alone. Read at every step, as a bed is, so
     * change it in place; null for none. `resize` lets go of it.
     */
    setWind(cells) {
      if (cells && cells.length !== cols * rows) throw new Error(`fried-fire: a wind is one number for each cell, ${cols * rows} of them for ${cols} x ${rows} (got ${cells.length})`);
      winds = cells || null;
      return fire;
    },
    /** Changes how the fire burns from the next step: { height, rate, turbulence, wind, flicker }, and `smooth`. */
    set(o = {}) {
      if (o.smooth !== undefined) smooth = smoothOf(o.smooth, "set");
      height = Math.max(1, num(o.height, height));
      rate = Math.max(0, num(o.rate, rate));
      wind = clamp(num(o.wind, wind), -2, 2);
      flicker = clamp(num(o.flicker, flicker), 0, 1);
      const ragged = clamp(num(o.turbulence, turbulence), 0, 1);
      if (ragged !== turbulence) { turbulence = ragged; makeCooling(); }
      return fire;
    },
    /** Takes `n` steps now. */
    tick(n = 1) { steps(n, n); return fire; },
    /**
     * For a fire with a clock of its own (`tick`) and a `smooth` that isn't at 8-bit: draws it `part` (0..1) of the way from how it
     * was before the last `tick` to how it is now, until the next one. `update` does it by itself.
     */
    between(part) { moved = trail.at(part); return fire; },
    /** Whether the last `update` made another picture: draw when it did. At 8-bit that is every step; with `smooth`, as many as it asks for. */
    get moved() { return moved; },
    /**
     * Steps the fire on to `time` seconds (a loop's clock): `rate` steps a
     * second, at most 6 at once, so a page that slept wakes to a fire, not a
     * fast-forward. Returns how many steps it took.
     */
    update(time) {
      moved = false;
      if (!Number.isFinite(time)) return 0;
      if (last === null || time < last) { last = time; moved = true; return 0; }
      const due = Math.floor((time - last) * rate + 1e-6);
      if (due <= 0) { moved = trail.show(smooth, time, last, rate, 0); return 0; }
      const n = Math.min(6, due);
      steps(n, 1);
      last = due > 6 ? time : last + due / rate;
      moved = trail.show(smooth, time, last, rate, n);
      return n;
    },
    /** Heat at a cell, 0 (cold) and up (1 is a flame at full power). */
    heat(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows ? heat[y * cols + x] : 0; },
    /** The highest row between columns x0 and x1 (inclusive) as hot as `min`, or -1. */
    top(x0 = 0, x1 = cols - 1, min = 0.15) {
      x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(cols - 1, Math.floor(x1));
      for (let y = 0; y < rows; y++) for (let x = x0; x <= x1; x++) if (heat[y * cols + x] >= min) return y;
      return -1;
    },
    /**
     * How hard the hot air lifts at (x, y), for a fire seen from the side: 0 not at all, about 1 over a flame at full power.
     * y is a row, and may lie above the grid; left out, it is right over the flames. As strong as what burns under it; the higher, the wider and the weaker,
     * and gone three flames up. It leans with `wind`, and comes and goes with the flames. A plain number, for whatever is up there:
     * times the newtons or the wind that a body is to feel (y up in there, down here).
     */
    lift(x, y) {
      if (burnsAt !== ticks) weigh();
      if (foot < 0) return 0;
      if (y === undefined) y = foot - height;
      if (!(y <= foot) || !(Math.abs(x) < Infinity)) return 0;   // (NaN too, and what is under the fire)
      const up = foot - y, over = Math.max(0, up / Math.max(1, height) - 1), left = 1 - over / 2;
      if (!(left > 0)) return 0;
      // (In columns: a cell is about half as wide as it's tall.)
      const w = 1 + up * 0.35, mid = x + 0.5 - wind * over * height, at = (q) => { q = clamp(q, 0, cols); const k = Math.min(cols - 1, Math.floor(q)); return burns[k] + (burns[k + 1] - burns[k]) * (q - k); };
      return ((at(mid + w) - at(mid - w)) / (2 * w)) * left;
    },
    /**
     * Draws the fire into a fried-grid grid (the same size): every cell at
     * least `min` hot takes a glyph from `glyphs` (bands, coolest first; a
     * cell keeps its pick while the flame rises through it) and a colour from
     * `colors` (deep to bright, by heat). Where a tongue's side runs steeply,
     * `/` or `\` (`edges: false` for none). `x`, `y` move it on the grid.
     * Cells colder than `min` are left as the grid has them. `backs` is a ramp
     * like `colors` for what lies behind the characters, so a flame shows on light
     * paper too; an entry of null leaves the paper as it is (or `bg`, the one colour
     * behind them all). Returns the cells drawn.
     */
    /** @param {any} grid @param {{ colors: number[], backs?: readonly (number | null)[] | null, glyphs?: readonly (readonly string[])[], min?: number, max?: number, edges?: boolean, x?: number, y?: number, bg?: number }} opts */
    draw(grid, opts) {
      const { colors, glyphs = FIRE_GLYPHS, min = 0.08, max = 1, edges = true, x: ox = 0, y: oy = 0, bg = undefined, backs = null } = opts || /** @type {any} */ ({});
      if (!Array.isArray(colors) || !colors.length) throw new Error("fried-fire: draw needs colors, a list of 0xRRGGBB from deep to bright");
      if (!Array.isArray(glyphs) || !glyphs.length || glyphs.some((b) => !b || !b.length)) throw new Error("fried-fire: glyphs is a list of bands, each a list of one or more glyphs");
      checkBacks(backs);
      const nb = glyphs.length, nc = colors.length, span = Math.max(1e-6, max - min), blended = trail.look(), hot = blended || heat, soft = easy() ? smooth : null;
      let drawn = 0;
      for (let y = 0; y < rows; y++) {
        const gy = y + oy;
        if (gy < 0 || gy >= grid.rows) continue;
        for (let x = 0; x < cols; x++) {
          const h = hot[y * cols + x];
          if (h < min) continue;
          const gx = x + ox;
          if (gx < 0 || gx >= grid.cols) continue;
          const v = clamp((h - min) / span, 0, 0.9999);
          const band = glyphs[Math.floor(v * nb)];
          // The pick rides up with the cooling pattern, so the texture rises with the flame.
          // (Between two steps each cell takes its next one in its own time, not all of them at once.)
          const up = blended ? trail.ride(hash3(x, y, seed + 2) < trail.f) : scroll;
          let ch = band[Math.floor(hash3(x, y + up, seed) * band.length)];
          if (edges && v > 0.15 && v < 0.6) {
            const l = x > 0 ? hot[y * cols + x - 1] : 0, r = x + 1 < cols ? hot[y * cols + x + 1] : 0;
            const d = r - l;
            if (Math.abs(d) > 0.6 * h && hash3(x, y + up, seed + 1) < 0.7) ch = d > 0 ? "/" : "\\";
          }
          const color = soft ? soft.color(colors, v) : colors[Math.min(nc - 1, Math.floor(v * nc))];
          grid.set(gx, gy, ch, color, behind(backs, v, bg, soft));
          drawn++;
        }
      }
      return drawn;
    },
    resize,
    /** Puts the fire out: all heat gone (the fuel lights it again on the next step). */
    clear() { heat.fill(0); next.fill(0); trail.drop(); burnsAt = -1; return fire; },
  };

  makeCooling();
  setSources(opts.sources ?? []);
  fire.tick(Math.max(0, opts.warm ?? 48));
  return fire;
}

// ---- a flame whose up is any angle

/**
 * A flame off a round core, like a ball of fire, whose way up can be any
 * angle and can change while it burns: a fire on a phone that keeps burning
 * up however the phone is turned. Nothing is rotated. Each step the heat
 * itself moves one row's length along up, across the cells, so when up
 * changes the flame's root goes the new way at once, what already burns
 * drifts over after it, and the flame bends round and trails, as a torch's
 * does. Its tongues sway, draw together over the core and break off.
 *
 * Options:
 * - `x`, `y`: the core's middle, in cells (default the grid's middle).
 * - `radius`: half the core's height, in rows (default an eighth of `rows`).
 * - `wide`: how many times wider than tall the core is, across up (default 1.3).
 * - `up`: radians, clockwise from the grid's top (default 0; a quarter turn
 *   burns to the right).
 * - `aspect`: how many times taller than wide a cell is (default 2).
 * - `height`: about how many rows the flame reaches past the core's middle
 *   (default half of `rows`).
 * - `sway`: 0..2, how far the tongues swing from side to side (default 0.6).
 * - `power`, `rate`, `turbulence`, `flicker`, `seed`, `warm`, `smooth`: as `createFire`.
 *
 * `set` changes any of `x`, `y`, `radius`, `wide`, `up`, `height`, `sway`,
 * `power`, `rate`, `turbulence` and `flicker` from the next step.
 */
export function createFlame(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 0 && Number.isInteger(rows) && rows > 1)) throw new Error(`fried-fire: a flame needs whole cols > 0 and rows > 1 (got ${cols} x ${rows})`);
  const seed = opts.seed ?? 1;
  const rand = seeded(seed);
  const aspect = opts.aspect > 0 ? opts.aspect : 2;
  const at = {
    x: cols / 2, y: rows / 2, radius: Math.max(1, rows / 8), wide: 1.3, up: 0, height: rows / 2,
    sway: 0.6, power: 1, rate: 24, turbulence: 0.55, flicker: 0.35,
  };
  const least = { radius: 0.5, wide: 0.2, height: 1, sway: 0, power: 0, rate: 0, turbulence: 0, flicker: 0 };
  const most = { sway: 2, power: 1.5, turbulence: 1, flicker: 1 };
  const take = (o) => {
    for (const k of Object.keys(at)) if (Number.isFinite(o[k])) at[k] = clamp(o[k], least[k] ?? -Infinity, most[k] ?? Infinity);
  };
  take(opts);
  let heat = new Float32Array(cols * rows);
  let next = new Float32Array(cols * rows);
  let ticks = 0, last = null;
  // How far everything has drifted, in whole cells (for a texture that rides with the flame),
  // and the part of a cell not moved yet: carried on to the next step, so a flame at any angle
  // goes exactly its own way without being blurred by it.
  let gone = { x: 0, y: 0 }, owed = { x: 0, y: 0 };
  let smooth = smoothOf(opts.smooth, "createFlame"), moved = false;
  const trail = createTrail(), easy = () => smooth !== null && smooth.value > 0;
  function steps(n, shown) {
    const keep = easy();
    if (!keep) trail.drop();
    for (let i = 0; i < n; i++) { if (keep && i === n - shown) trail.begin(heat, { ...gone }); step(); if (keep && i >= n - shown) trail.add(heat, { ...gone }); }
  }

  // The cooling pattern, in the flame's own frame: smooth bumps, across by along.
  const CW = 96, CH = 128;
  const bumps = (() => {
    const r = seeded(seed * 7919 + 13), a = new Float32Array(CW * CH), b = new Float32Array(CW * CH);
    for (let i = 0; i < a.length; i++) a[i] = r();
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const up = ((y + CH - 1) % CH) * CW, down = ((y + 1) % CH) * CW, row = y * CW;
        b[row + x] = (a[row + x] * 2 + a[row + ((x + CW - 1) % CW)] + a[row + ((x + 1) % CW)] + a[up + x] + a[down + x]) / 6;
      }
      a.set(b);
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < a.length; i++) a[i] = ((a[i] - lo) / (hi - lo || 1)) * 2 - 1;
    return a;
  })();

  function step() {
    ticks++;
    const t = ticks / 24;
    const sin = Math.sin(at.up), cos = Math.cos(at.up);
    // One row's length along up, in cells: the whole cells of it now, the rest owed.
    owed.x += sin * aspect; owed.y -= cos;
    const mx = Math.round(owed.x), my = Math.round(owed.y);
    owed.x -= mx; owed.y -= my;
    gone.x += mx; gone.y += my;
    const k = 0.78 / Math.max(1, at.height);
    const breathe = 1 - at.flicker * 0.45 * noise1(t * 1.3, seed + 3);
    const ragged = 0.25 + 1.5 * at.turbulence;
    // The sway, by how far along the flame: a wave that travels up it. One throw of the dice a
    // step decides which way a part of a cell goes, so a tongue moves as one.
    const reach = rows + cols;
    const dice = rand();
    const swing = (along) => at.sway * Math.min(1.4, Math.max(0, along) / Math.max(2, at.height * 0.6))
      * ((noise1(along * 0.34 - t * 7.5, seed + 21) - 0.5) * 2.2 + Math.sin(along * 0.5 - t * 9) * 0.35);
    const sways = new Float32Array(reach * 2 + 1);
    for (let i = -reach; i <= reach; i++) sways[i + reach] = swing(i);
    const rx = at.radius * at.wide, ry = at.radius;
    for (let y = 0; y < rows; y++) {
      const dy = y + 0.5 - at.y;
      for (let x = 0; x < cols; x++) {
        const dx = (x + 0.5 - at.x) / aspect;
        // Where this cell is in the flame's own frame, in rows: along up, and across it.
        const along = dx * sin - dy * cos, across = dx * cos + dy * sin;
        // The flame draws together over its core, so it ends in points and not a flat top.
        const draw = along > 0 ? clamp(across / Math.max(1, rx), -1.5, 1.5) * 0.42 * Math.min(1, along / Math.max(1, at.height * 0.5)) : 0;
        const side = sways[clamp(Math.round(along), -reach, reach) + reach] + draw;
        // (Rows across, as cells: from the side it's blown from.)
        const ox = Math.floor(side * cos * aspect * 0.5 + dice), oy = Math.floor(side * sin * 0.5 + dice);
        const sx = x - mx + ox, sy = y - my + oy;
        let up = 0;
        if (sx >= 0 && sy >= 0 && sx < cols && sy < rows) {
          const i = sy * cols + sx;
          up = heat[i] * 0.42;
          // Spread as far each way on the screen, whichever way is up (a row is two columns).
          if (sx > 0) up += heat[i - 1] * 0.23;
          if (sx + 1 < cols) up += heat[i + 1] * 0.23;
          if (sy > 0) up += heat[i - cols] * 0.06;
          if (sy + 1 < rows) up += heat[i + cols] * 0.06;
        }
        // (Where nothing is hot there is nothing to cool: most of the cells.)
        let h = 0;
        if (up > 0) {
          const cu = mod(Math.round(across * aspect), CW), cv = mod(Math.round(-along) + ticks, CH);
          const c = Math.max(0, 1 + bumps[cv * CW + cu] * ragged) * k / breathe;
          h = up > c ? up - c : 0;
        }
        // The core: fuel, hottest in its middle, each part flaring and dying on its own clock.
        const e = (across / rx) ** 2 + (along / ry) ** 2;
        if (e < 1) {
          const wob = 0.62 + 0.48 * noise1(across * 0.9 + along * 0.4 + t * 2.1, seed + 11);
          const flare = rand() < 0.05 ? 0.3 : 0;
          h = Math.max(h, Math.min(1.2, at.power * Math.sqrt(1 - e * 0.85) * (wob + flare)));
        }
        next[y * cols + x] = h;
      }
    }
    const swap = heat; heat = next; next = swap;
  }

  // The glyph that points the way the flame goes, for '^', by eighths of a turn.
  const POINTS = ["^", "/", ">", "\\", "v", "/", "<", "\\"];
  const flame = {
    get cols() { return cols; },
    get rows() { return rows; },
    /** Steps taken since the flame was made. */
    get ticks() { return ticks; },
    /** Which way is up, as set (radians). */
    get up() { return at.up; },
    /** Changes how the flame burns from the next step. */
    set(o = {}) { take(o); if (o.smooth !== undefined) smooth = smoothOf(o.smooth, "set"); return flame; },
    /** Takes `n` steps now. */
    tick(n = 1) { steps(n, n); return flame; },
    /** As a fire's: draws it `part` of the way from before the last `tick` to now. */
    between(part) { moved = trail.at(part); return flame; },
    /** Whether the last `update` made another picture, as a fire's. */
    get moved() { return moved; },
    /** Steps the flame on to `time` seconds at `rate`, at most 6 steps at once. Returns how many. */
    update(time) {
      moved = false;
      if (!Number.isFinite(time)) return 0;
      if (last === null || time < last) { last = time; moved = true; return 0; }
      const due = Math.floor((time - last) * at.rate + 1e-6);
      if (due <= 0) { moved = trail.show(smooth, time, last, at.rate, 0); return 0; }
      const n = Math.min(6, due);
      steps(n, 1);
      last = due > 6 ? time : last + due / at.rate;
      moved = trail.show(smooth, time, last, at.rate, n);
      return n;
    },
    /** Heat at a cell, 0 (cold) and up (1 is the core at full power). */
    heat(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows ? heat[y * cols + x] : 0; },
    /** Where the flame's furthest point is now, as hot as `min`: { x, y, reach } in cells, and rows from the core; null when it's out. */
    tip(min = 0.15) {
      const sin = Math.sin(at.up), cos = Math.cos(at.up);
      let best = null;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        if (heat[y * cols + x] < min) continue;
        const reach = ((x + 0.5 - at.x) / aspect) * sin - (y + 0.5 - at.y) * cos;
        if (!best || reach > best.reach) best = { x, y, reach };
      }
      return best;
    },
    /**
     * Draws the flame into a fried-grid grid, as a fire's `draw` does: a glyph from `glyphs` and
     * a colour from `colors` by heat, colder cells left as they are. A `^` points the way the
     * flame goes. `inside(x, y)` keeps it to some of the cells (the glass of an orb).
     */
    /** @param {any} grid @param {{ colors: number[], glyphs?: readonly (readonly string[])[], min?: number, max?: number, bg?: number, backs?: readonly (number | null)[] | null, inside?: (x: number, y: number) => boolean }} opts */
    draw(grid, opts) {
      const { colors, glyphs = FIRE_GLYPHS, min = 0.08, max = 1, bg = undefined, backs = null, inside = null } = opts || /** @type {any} */ ({});
      if (!Array.isArray(colors) || !colors.length) throw new Error("fried-fire: draw needs colors, a list of 0xRRGGBB from deep to bright");
      checkBacks(backs);
      const nb = glyphs.length, nc = colors.length, span = Math.max(1e-6, max - min), blended = trail.look(), hot = blended || heat, soft = easy() ? smooth : null;
      const point = POINTS[mod(Math.round(at.up / (Math.PI / 4)), 8)];
      let drawn = 0;
      for (let y = 0; y < Math.min(rows, grid.rows); y++) for (let x = 0; x < Math.min(cols, grid.cols); x++) {
        const h = hot[y * cols + x];
        if (h < min || (inside && !inside(x, y))) continue;
        const v = clamp((h - min) / span, 0, 0.9999);
        const band = glyphs[Math.floor(v * nb)];
        // The pick rides with the flame, so its texture goes the way it burns.
        const far = blended ? trail.ride(hash3(x, y, seed + 2) < trail.f) : gone, ch = band[Math.floor(hash3(x - far.x, y - far.y, seed) * band.length)];
        grid.set(x, y, ch === "^" ? point : ch, soft ? soft.color(colors, v) : colors[Math.min(nc - 1, Math.floor(v * nc))], behind(backs, v, bg, soft));
        drawn++;
      }
      return drawn;
    },
    /** Puts the flame out: the core lights it again on the next step. */
    clear() { heat.fill(0); next.fill(0); trail.drop(); return flame; },
  };
  flame.tick(Math.max(0, opts.warm ?? 48));
  return flame;
}

const SPARK = Object.freeze({ glyphs: ["*", "+", "'", "."], rise: 9, drag: 1.4, flutter: 2.5, vy: -7, spread: 3, life: [0.6, 1.3], scale: 1, add: true });
const EMBER = Object.freeze({ glyphs: ["o", "*", ".", "."], rise: 3, drag: 0.8, flutter: 4, vy: -3, spread: 2, life: [1.2, 2.4], scale: 1, add: true });
const SMOKE = Object.freeze({ glyphs: ["~", "-", "~", "."], rise: 1.5, drag: 0.6, flutter: 1.2, vy: -2.5, spread: 1.5, life: [1.8, 3.2], scale: 1.3, add: false });

/** The kinds of particle `emit` knows: sparks (quick, bright), embers (slow, drifting), smoke. */
export const PARTICLE_KINDS = Object.freeze({ spark: SPARK, ember: EMBER, smoke: SMOKE });

// What `emit` takes. Anything else does nothing, and is said on the console once.
const EMITS = new Set([...Object.keys(SPARK), "kind", "x", "y", "w", "h", "vx", "colors", "gravity"]), said = new Set();
function unknown(where, name, known) { if (!said.has(where + name)) { said.add(where + name); console.warn(`fried-fire: ${where} knows no "${name}", so it does nothing. It takes ${[...known].join(", ")}.`); } }

/**
 * Particles that rise off a fire: `emit` some, `update` to a time, then draw
 * them with `sprites()` (fried-grid's renderer) or `draw(grid)`.
 * Options: `max` particles alive at once (default 240), `seed`, and `smooth`, fried-smooth's setting: they glide at any value,
 * and with it their colours go from one to the next instead of changing at once.
 */
export function createSparks({ max = 240, seed = 7, smooth: soft = null } = {}) {
  let smooth = smoothOf(soft, "createSparks");
  const rand = seeded(seed);
  let live = [], now = null;
  let up = 0, aspect = 2;
  const pool = [];                                   // (the sprites handed out into a list of the game's, used again)
  const pick = (r) => (Array.isArray(r) ? r[0] + rand() * (r[1] - r[0]) : r);

  const sparks = {
    /** Particles alive now. */
    get count() { return live.length; },
    /**
     * Which way they rise, from now on: `up` in radians, clockwise from the grid's top
     * (default 0), and `aspect`, how many times taller than wide a cell is (default 2).
     */
    set(o = {}) {
      if (Number.isFinite(o.up)) up = o.up;
      if (o.aspect > 0) aspect = o.aspect;
      if (o.smooth !== undefined) smooth = smoothOf(o.smooth, "set");
      return sparks;
    },
    /**
     * Throws `n` particles from cell (`x`, `y`), spread over `w` x `h` cells.
     * `kind` is "spark" (default), "ember" or "smoke"; any of its settings can
     * be given too: `vx`, `vy` (cells a second, up is negative), `spread`
     * (how far their speeds differ), `life` (seconds, or [least, most]),
     * `rise` (how hard they are carried up, in rows a second each second; under 0 they fall),
     * `gravity` (how hard they are pulled down: the same the other way, and with it the kind's
     * own `rise` is left out), `drag` (how fast they slow),
     * `flutter` (sideways wobble), `glyphs` (by age, young first), `colors`
     * (by age, young first), `scale`, `add` (glow, drawn additively).
     * Returns how many were thrown (none past `max`).
     */
    emit(n, o = {}) {
      const kind = PARTICLE_KINDS[o.kind ?? "spark"];
      if (!kind) throw new Error(`fried-fire: no particle kind "${o.kind}"; use ${Object.keys(PARTICLE_KINDS).join(", ")}`);
      for (const name in o) if (!EMITS.has(name)) unknown("emit", name, EMITS);
      const k = { ...kind, ...o };
      if (o.gravity !== undefined) k.rise = (o.rise ?? 0) - o.gravity;
      if (!Array.isArray(k.colors) || !k.colors.length) throw new Error("fried-fire: emit needs colors, a list of 0xRRGGBB from young to old");
      let thrown = 0;
      for (let i = 0; i < n && live.length < max; i++, thrown++) {
        // (Thrown along up, spread across it.)
        const side = (o.vx ?? 0) + (rand() - 0.5) * 2 * k.spread, rise = k.vy + (rand() - 0.5) * k.spread;
        live.push({
          x: (o.x ?? 0) + rand() * (o.w ?? 0), y: (o.y ?? 0) + rand() * (o.h ?? 0),
          vx: side * Math.cos(up) - rise * Math.sin(up) * aspect, vy: rise * Math.cos(up) + side * Math.sin(up) / aspect,
          age: 0, life: Math.max(0.05, pick(k.life)), phase: rand() * Math.PI * 2, freq: 2 + rand() * 3,
          rise: k.rise, drag: k.drag, flutter: k.flutter, glyphs: k.glyphs, colors: k.colors, scale: k.scale, add: k.add,
        });
      }
      return thrown;
    },
    /** Moves every particle on to `time` seconds; those past their life are gone. */
    update(time) {
      if (!Number.isFinite(time)) return sparks;
      if (now === null || time < now) { now = time; return sparks; }
      let dt = time - now;
      now = time;
      if (dt <= 0) return sparks;
      dt = Math.min(dt, 0.1);
      const sin = Math.sin(up), cos = Math.cos(up);
      for (const p of live) {
        p.age += dt;
        const slow = Math.exp(-p.drag * dt);
        p.vy = (p.vy - p.rise * cos * dt) * slow;
        p.vx = (p.vx + p.rise * sin * aspect * dt) * slow;
        const flutter = Math.sin(p.phase + p.age * p.freq) * p.flutter;
        p.x += (p.vx + flutter * cos) * dt;
        p.y += (p.vy + flutter * sin / aspect) * dt;
      }
      let n = 0;
      for (const p of live) if (p.age < p.life) live[n++] = p;
      live.length = n;
      return sparks;
    },
    /**
     * The particles as fried-grid sprites: { x, y, ch, color, alpha, scale, add }.
     * With a list of yours, `out`, they take the place of what is in it, and the same objects are filled in anew at
     * each call: nothing is left to be cleared away. Push your own sprites after them.
     * `from`: { x, y }, the corner of the picture in the world, taken off each place: they stay where they were thrown
     * while a camera runs past. With { w, h } too, only those within that many cells of it (and 2 round it).
     */
    sprites(out = null, { x = 0, y = 0, w = Infinity, h = Infinity } = {}) {
      const list = out || [];
      const window = w < Infinity || h < Infinity;
      let n = 0;
      for (const p of live) {
        const px = p.x - x, py = p.y - y;
        if (window && (px < -2 || py < -2 || px > w + 2 || py > h + 2)) continue;
        const a = p.age / p.life, s = (out && pool[n]) || { x: 0, y: 0, ch: " ", color: 0, alpha: 1, scale: 1, add: false };
        if (out) pool[n] = s;
        s.x = px; s.y = py;
        s.ch = p.glyphs[Math.min(p.glyphs.length - 1, Math.floor(a * p.glyphs.length))];
        s.color = smooth && smooth.value > 0 ? smooth.color(p.colors, a) : p.colors[Math.min(p.colors.length - 1, Math.floor(a * p.colors.length))];
        s.alpha = clamp(1 - a * a, 0, 1); s.scale = p.scale; s.add = p.add;
        list[n++] = s;
      }
      list.length = n;
      return list;
    },
    /** The particles drawn into the cells they are in (the youngest on top), fading into `ground` (black; give the paper's colour on paper). Returns how many. */
    draw(grid, ground = 0) {
      let n = 0;
      for (const s of sparks.sprites().reverse()) {
        const x = Math.floor(s.x), y = Math.floor(s.y);
        if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) continue;
        grid.set(x, y, s.ch, s.alpha < 1 ? mixColor(ground, s.color, s.alpha) : s.color);
        n++;
      }
      return n;
    },
    clear() { live = []; return sparks; },
  };
  return sparks;
}

// ---- floating: a fire with no ground under it

/**
 * The fuel for a fire that floats, like magic: not one flat row but a lens of
 * rows, widest at `y` and narrowing for `depth` rows beneath it, each a little
 * weaker, so the fire's underside is rounded and it hangs in the air with no
 * flat bottom edge. `x` is the left of the widest row. Pass the result as a
 * fire's `sources`.
 */
export function floatingSources({ x, y, width, depth = 3, power = 1 }) {
  const out = [];
  const mid = x + width / 2;
  for (let i = 0; i <= depth; i++) {
    const share = Math.cos(((i / (depth + 1)) * Math.PI) / 2);
    const w = Math.max(2, Math.round(width * share));
    out.push({ x: Math.round(mid - w / 2), y: y + i, width: w, power: power * (1 - (0.45 * i) / (depth + 1)) });
  }
  return out;
}

// ---- upright: which way is up, so a fire on a phone always burns up

/**
 * Which way is up, in the device's own frame (x to its right, y to its top,
 * z out of its screen), from a deviceorientation event's `beta` and `gamma`
 * (degrees). Gravity alone decides it, so `alpha` (the compass) isn't needed.
 * A phone held upright gives { x: 0, y: 1, z: 0 }; lying face up, z is 1.
 */
export function upFrom(beta, gamma) {
  const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180;
  return { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) };
}

/**
 * The angle (radians, clockwise on the screen) to turn a fire by so it burns
 * up: 0 when up is the screen's top, a quarter turn when up is its right.
 * `screenDeg` is how far the screen has turned from the device's natural way
 * up (screen.orientation.angle). Null when the device lies too flat for up to
 * be anywhere on the screen (`flat`, 0..1, the share of gravity through the
 * screen past which it counts as flat).
 */
export function uprightAngle(up, screenDeg = 0, flat = 0.9) {
  const len = Math.hypot(up.x, up.y, up.z) || 1;
  if (Math.abs(up.z / len) > flat) return null;
  let a = Math.atan2(up.x, up.y) - (screenDeg * Math.PI) / 180;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  return a;
}

/**
 * Steps an angle like an old game: it moves only in whole `step`s (radians),
 * and only once `target` is past the step's middle by `hold` of a step, so a
 * shaky hand doesn't make it flick back and forth. Returns the new angle.
 */
export function stepAngle(target, current, step = Math.PI / 12, hold = 0.2) {
  const d = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  if (!(step > 1e-3)) return Math.atan2(Math.sin(target), Math.cos(target));       // (no steps at all)
  if (Math.abs(d) < step * (0.5 + hold)) return current;
  const snapped = Math.round(target / step) * step;
  return Math.atan2(Math.sin(snapped), Math.cos(snapped));
}

/**
 * Follows the device's motion sensors and says how far to turn a fire so it
 * always burns up, however the phone is held: `angle()` in radians, stepped
 * (see stepAngle), smoothed against shaky readings. Where there is no sensor,
 * no permission, or the phone lies flat with no up on its screen, the angle
 * stays where it was (0 to start: the fire upright on the screen).
 *
 * Options: `step` (radians, default a 24th of a turn; or a function that gives them, asked at
 * each reading: `step: () => smooth.step(Math.PI / 12)` with fried-smooth), `smooth` (0..1, how
 * much of each new reading is taken, default 0.25), `flat` (see uprightAngle),
 * `target` (what to listen on, default the window).
 *
 * Some browsers (Safari on iPhone) ask before they share the sensors, and only
 * from a tap: `needsPermission` says so, and `ask()` (call it from a tap)
 * asks, then starts. Elsewhere `start()` begins at once.
 *
 * @param {{ step?: number | (() => number), smooth?: number, flat?: number, target?: any }} [options]
 */
export function createUpright({ step = Math.PI / 12, smooth = 0.25, flat = 0.9, target } = {}) {
  const win = target ?? (typeof window !== "undefined" ? window : null);
  /** @type {any} (requestPermission is not in TypeScript's own list) */
  const Orientation = typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null;
  const Motion = typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : null;
  let angle = 0, sx = 0, sy = 1, sz = 0, on = false, seen = false;
  // What the sensors have said so far: how many readings, from which event, and the last up.
  let readings = 0, source = null, last = null, oriented = false;
  const listeners = new Set();
  const watchers = new Set();
  const screenDeg = () => {
    try {
      const s = typeof screen !== "undefined" ? screen : null;
      if (s?.orientation && typeof s.orientation.angle === "number") return s.orientation.angle;
      if (win && typeof win.orientation === "number") return win.orientation;
    } catch {}
    return 0;
  };
  const take = (u, from) => {
    readings++;
    source = from;
    last = { x: u.x, y: u.y, z: u.z };
    // Smoothed as a direction, so it never swings the long way round.
    const k = seen ? smooth : 1;
    seen = true;
    sx += (u.x - sx) * k; sy += (u.y - sy) * k; sz += (u.z - sz) * k;
    const a = uprightAngle({ x: sx, y: sy, z: sz }, screenDeg(), flat);
    if (a !== null) {
      const next = stepAngle(a, angle, typeof step === "function" ? step() : step);
      if (next !== angle) {
        angle = next;
        for (const fn of listeners) fn(angle);
      }
    }
    for (const fn of watchers) fn();
  };
  const read = (e) => {
    if (e.beta == null || e.gamma == null) return;
    oriented = true;
    take(upFrom(e.beta, e.gamma), "orientation");
  };
  // Some phones send orientation events with no angles in them (or none at all) but do send
  // motion: gravity, read straight off the accelerometer, says which way is up just as well.
  // Only where the browser doesn't ask first (Safari's motion axes point the other way).
  const readMotion = (e) => {
    if (oriented) return;
    const g = e.accelerationIncludingGravity;
    if (!g || g.x == null || g.y == null || g.z == null) return;
    const len = Math.hypot(g.x, g.y, g.z);
    if (len < 1) return;
    take({ x: g.x / len, y: g.y / len, z: g.z / len }, "motion");
  };
  const listen = (withMotion) => {
    win.addEventListener("deviceorientation", read, { passive: true });
    win.addEventListener("deviceorientationabsolute", read, { passive: true });
    if (withMotion && Motion) win.addEventListener("devicemotion", readMotion, { passive: true });
    on = true;
    for (const fn of watchers) fn();
  };
  const upright = {
    /** How far to turn the fire (radians, clockwise on the screen). */
    angle: () => angle,
    /** Whether the device has motion sensors this page can use. */
    supported: !!(win && (Orientation || Motion) && typeof win.addEventListener === "function"),
    /** Whether the browser asks before sharing them (start them from a tap with `ask`). */
    needsPermission: !!(Orientation && typeof Orientation.requestPermission === "function"),
    /**
     * Starts listening. Where the browser asks first (Safari, and newer Chrome on Android), it
     * listens anyway, so readings come at once if the sensors were allowed before; until one
     * comes, `waiting()` says a tap should `ask()`. Returns whether it is listening.
     */
    start() {
      if (on || !upright.supported) return on;
      listen(!upright.needsPermission);
      return on;
    },
    /** Whether the browser asks first and no reading has come yet: a tap should call `ask()`. */
    waiting: () => upright.needsPermission && readings === 0,
    /**
     * Asks for the sensors (call it from a tap), then listens. Asks again on each tap until a
     * reading comes. Resolves whether it is allowed and listening.
     */
    async ask() {
      if (!upright.supported) return false;
      if (upright.needsPermission && readings === 0) {
        let answer = "denied";
        try {
          answer = await Orientation.requestPermission();
        } catch {
          return false;
        }
        if (answer !== "granted") return false;
        if (!on) listen(false);
        return true;
      }
      return upright.start();
    },
    /** Calls `fn(angle)` each time the angle steps. Returns a stop. */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /**
     * What the sensors have said, to show someone whether they work: whether it's listening,
     * how many readings have come, from which event ("orientation" or "motion"), the last
     * up it read ({ x, y, z }, or null) and the angle.
     */
    status() {
      return { listening: on, readings, source, last, angle };
    },
    /** Calls `fn()` after every reading (and when listening starts). Returns a stop. */
    watch(fn) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
    /** Stops listening; the angle goes back to 0. */
    stop() {
      if (on) {
        win.removeEventListener("deviceorientation", read);
        win.removeEventListener("deviceorientationabsolute", read);
        if (Motion) win.removeEventListener("devicemotion", readMotion);
      }
      on = false;
      seen = false;
      oriented = false;
      angle = 0;
      sx = 0; sy = 1; sz = 0;
    },
    /** A reading by hand (tests, or another sensor): { beta, gamma }. */
    feed: read,
    /** A motion reading by hand: { accelerationIncludingGravity: { x, y, z } }. */
    feedMotion: readMotion,
  };
  return upright;
}
