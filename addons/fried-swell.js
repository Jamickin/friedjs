// fried-swell.js: a sea seen from the side, as one row of water. Optional, and by itself: it imports nothing.
//
//   import { createSwell } from "./addons/fried-swell.js";
//   const swell = createSwell(192, { borders: "wrap" });
//   swell.splash(60, { wide: 4, deep: 0.8 });      // something fell in at column 60
//   swell.step(1 / 60);                            // a fixed number of times a second
//   const top = (x) => 30 - swell.height(x) * 6;   // the row its surface is on
//
// A sheet of water that can be stirred, with ink, rocks and eddies, is fried-fluid.js. This is the same waves
// (the shallow water equations) on a line, for the edge of a sea in a picture and for what floats on it. One
// square of water is two characters across. Plain data, runs in Node; the same calls give the same water.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mod = (a, n) => ((a % n) + n) % n;
const EDGES = ["walls", "open", "wrap"];

/**
 * The top of a sea seen from the side: one row of `fried-fluid`'s water, `cols` characters wide, and
 * none of the work for a sheet of it. What falls in heaps it up, the heap runs out to both sides
 * as waves, they pass through each other and come back from the edges. It draws nothing: ask it
 * how high it stands (`height`) and which way it leans (`slope`), for an edge and for whatever floats.
 * Options, all of which `set` changes later:
 * - `waves`: how fast a wave runs, in rows a second (default 28; a row is two characters).
 * - `waveLife`: seconds until half a wave's height has gone (default 2.5).
 * - `stirLife`: seconds until half the movement has died away (default 6).
 * - `borders`: "walls" (default: a tank, waves come back), "open" (they run off) or "wrap" (the ends are joined: a
 *   strip that can be laid along a road of any length, `height` takes any x).
 */
export function createSwell(cols, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 3)) throw new Error(`fried-swell: a swell needs whole cols above 3 (got ${cols})`);
  const n = Math.ceil(cols / 2), o = { waves: 28, waveLife: 2.5, stirLife: 6, borders: "walls" };
  const u = new Float32Array(n + 1);                       // the sides of the squares: how fast the water runs through each
  let h = new Float32Array(n), h2 = new Float32Array(n);   // the squares: how far the surface stands above its level, as a share of the depth
  let steep = 0, quick = 0, ticks = 0;
  const wraps = () => o.borders === "wrap";
  const number = (name, ...at) => { if (!at.every(Number.isFinite)) throw new Error(`fried-swell: ${name} needs numbers for where (got ${at.join(", ")})`); };

  function run(t) {
    const k = t * o.waves * o.waves, last = n - 1, a = h;
    // The slope pushes the water, and where more flows in than out, it rises.
    if (o.borders === "wrap") u[0] = u[n] = u[0] - k * (a[0] - a[last]);
    else if (o.borders === "open") { u[0] = -o.waves * a[0]; u[n] = o.waves * a[last]; }
    else u[0] = u[n] = 0;
    for (let i = 1, before = a[0]; i < n; i++) { const c = a[i]; u[i] -= k * (c - before); before = c; }
    for (let i = 0, into = u[0]; i < n; i++) { const out = u[i + 1]; a[i] -= t * (out - into); into = out; }
  }

  const swell = {
    get cols() { return cols; },
    /** Steps taken since it was made. */
    get ticks() { return ticks; },
    /** Flat, as far as anybody can see: it needn't be stepped or drawn again. */
    get calm() { return steep < 0.012 && quick < 0.12; },
    get settings() { return { ...o }; },
    /** Changes any of the options. Left-out and undefined ones stay. */
    set(next = {}) {
      for (const [name, lo, hi] of [["waves", 2, 120], ["waveLife", 0.05, Infinity], ["stirLife", 0.05, Infinity]]) {
        if (next[name] === undefined) continue;
        if (typeof next[name] !== "number" || Number.isNaN(next[name])) throw new Error(`fried-swell: ${name} is a number (got ${next[name]})`);
        o[name] = clamp(next[name], lo, hi);
      }
      if (next.borders !== undefined) { if (!EDGES.includes(next.borders)) throw new Error(`fried-swell: borders is one of ${EDGES.join(", ")} (got ${next.borders})`); o.borders = next.borders; }
      return swell;
    },
    /** One step of `dt` seconds. Call it a fixed number of times a second. Lying flat it costs nothing. */
    step(dt) {
      const all = clamp(dt, 0, 0.5);
      if (!(all > 0)) return swell;
      ticks++;
      if (steep === 0 && quick === 0) return swell;
      const parts = Math.max(1, Math.ceil(all * o.waves * 1.1)), wrap = wraps();
      for (let q = 0; q < parts; q++) run(all / parts);
      // Ripples a square long are the grid's, not the water's: smoothed off, as in the sheet of it.
      const keep = Math.pow(0.5, all / o.waveLife), slow = Math.pow(0.5, all / o.stirLife), blur = Math.min(0.2, all * 0.4), a = h, b = h2, last = n - 1;
      steep = quick = 0;
      for (let i = 0; i < n; i++) {
        const c = a[i], l = i ? a[i - 1] : wrap ? a[last] : c, r = i < last ? a[i + 1] : wrap ? a[0] : c;
        let v = (c + blur * (l + r - 2 * c)) * keep;
        if (v < -1.2) v = -1.2; else if (v > 1.6) v = 1.6;
        b[i] = v;
        if (v < 0) v = -v;
        if (v > steep) steep = v;
      }
      h = b; h2 = a;
      for (let i = 0; i <= n; i++) { let v = (u[i] *= slow); if (v < 0) v = -v; if (v > quick) quick = v; }
      if (steep < 1e-3 && quick < 1e-2) { h.fill(0); u.fill(0); steep = quick = 0; }
      return swell;
    },
    /**
     * Something falls in at x: the water stands `deep` high (up to 1.6 of its depth, default 0.6; below 0 it is
     * drawn down, -1.2 at most) over `wide` rows either side (default 5), and runs out from there.
     */
    splash(x, { wide = 5, deep = 0.6 } = {}) {
      number("splash", x, wide, deep);
      const cx = x / 2, w = Math.max(1, wide), wrap = wraps();
      for (let i = Math.floor(cx - w); i <= Math.ceil(cx + w); i++) {
        const at = wrap ? mod(i, n) : i, d = (i + 0.5 - cx) / w, k = 1 - d * d;
        if (!(k > 0) || at < 0 || at >= n) continue;
        h[at] = clamp(h[at] + deep * k, -1.2, 1.6);
        steep = Math.max(steep, Math.abs(h[at]));
      }
      return swell;
    },
    /**
     * Something in it went from x0 to x1 over `dt` seconds (a boat, a hand, a wheel in a ford): the water goes with it, and piles
     * up before it. `radius` is how deep it reaches, in rows (default 2), `force` 0..1 how firmly it takes the water along (default 0.9).
     */
    stir(x0, x1, { dt = 1 / 30, radius = 2, force = 0.9 } = {}) {
      number("stir", x0, x1, dt, radius, force);
      const dx = (x1 - x0) / 2, wide = Math.max(0.75, radius) * 2.8, v = clamp(dx / Math.max(1e-3, dt), -60, 60), f = clamp(force, 0, 1), wrap = wraps();
      if (!(dx !== 0 && f > 0)) return swell;
      const parts = Math.min(200, Math.max(1, Math.ceil(Math.abs(dx) / (wide * 0.2))));
      for (let q = 1; q <= parts; q++) {
        const cx = (x0 + ((x1 - x0) * q) / parts) / 2;
        for (let i = Math.floor(cx - wide); i <= Math.ceil(cx + wide); i++) {
          const at = wrap ? mod(i, n) : i, d = (i - cx) / wide, w = 1 - d * d;
          if (w > 0 && at >= 0 && at <= n) u[at] += (v - u[at]) * w * w * f;
        }
      }
      if (wrap) u[n] = u[0];
      quick = Math.max(quick, Math.abs(v) * f);
      return swell;
    },
    /** How far the surface stands above its level (0) at x, as a share of the depth: any x, also between two characters. Times the rows a whole heap stands high in your picture. */
    height(x) {
      const q = x / 2 - 0.5;
      if (wraps()) { const k = Math.floor(q), a = h[mod(k, n)]; return a + (h[mod(k + 1, n)] - a) * (q - k); }
      if (!(q > 0)) return h[0];
      if (q >= n - 1) return h[n - 1];
      const k = Math.floor(q), a = h[k];
      return a + (h[k + 1] - a) * (q - k);
    },
    /** How much it rises from one character to the next at x: which way whatever floats there tips, and slides. */
    slope(x) { return (swell.height(x + 2) - swell.height(x - 2)) / 4; },
    /** How fast the water runs at x, in rows a second, to the right. */
    flow(x) {
      const q = x / 2, at = wraps() ? mod(q, n) : clamp(q, 0, n), k = Math.min(n - 1, Math.floor(at)), a = u[k];
      return a + (u[k + 1] - a) * (at - k);
    },
    /** Flat again. */
    clear() { h.fill(0); u.fill(0); steep = quick = 0; return swell; },
  };
  return swell.set(opts);
}
