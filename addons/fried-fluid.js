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
// and a colour stepped down a ramp, never blended. Give it a `sea` and it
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
const ROCK_GLYPHS = Object.freeze([":", "=", "%", "#", "@"]);
// One swell of the sea, trough to crest and down again: its shade, and its character in three
// hands, so a crest is broken water and not a ruled line.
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
 */
export function createFluid(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 3 && Number.isInteger(rows) && rows > 3)) throw new Error(`fried-fluid: water needs whole cols and rows above 3 (got ${cols} x ${rows})`);
  const count = opts.inks ?? 3;
  if (!(Number.isInteger(count) && count >= 1 && count <= 8)) throw new Error(`fried-fluid: inks is how many inks there are, 1 to 8 (got ${count})`);

  const o = { viscosity: 0.1, speed: 1, halfLife: 6, stirLife: 6, swirl: 0.35, waves: 28, waveLife: 2.5, borders: "walls", maxSpeed: 60 };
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
  let rocks = [];
  /** @type {Float32Array[]} */ let inks = [];
  /** @type {Float32Array[]} */ let inks2 = [];
  let most = new Float32Array(count);   // the thickest each ink is anywhere (0: none, so it costs nothing)
  /** @type {Float32Array[]} */ let glow = [];
  let blur = new Float32Array(0);
  let quick = 0, ticks = 0, steep = 0, slid = 0;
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
    phase = new Uint8Array(m); hand = new Uint8Array(m); dice = new Uint8Array(m);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const at = y * cols + x;
      // Long swells: their crests wander across the water, and lie closer together further away.
      phase[at] = mod(Math.floor(y * (1.5 - 0.7 * (y / rows)) + 5 * Math.sin(x * 0.045 + y * 0.03) + 2.4 * Math.sin(x * 0.11 - y * 0.07)), SWELL.length);
      hand[at] = Math.floor(hash2(x + 7, y + 3) * SWELL_GLYPHS.length);
      dice[at] = Math.floor(hash2(x, y) * 256);
    }
    quick = steep = slid = 0;
    edges();
    openings();
  }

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

  // Nothing flows through a wall or a rock; beside a moving rock the water goes with it.
  function hold() {
    if (o.borders === "walls") {
      for (let j = 0; j < ny; j++) { u[j * U] = 0; u[j * U + nx] = 0; }
      for (let i = 0; i < nx; i++) { v[i] = 0; v[ny * nx + i] = 0; }
    }
    if (rocks.length) {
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
  // Thin water does it a little, thick water at once.
  function smooth(dt) {
    const k = (1.5 + o.viscosity * o.viscosity * 48) * dt;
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
    const e = o.swirl * 9 * dt * fresh;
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

  // The surface: water piles up where more flows in than out, and a slope pushes the water
  // down it (the shallow water equations). That is all a wave is, and it is how a push
  // reaches the rest of the water: a swell runs out ahead of it and takes the water it
  // passes under along, bounces off the walls and the rocks, and comes back. It also keeps
  // the flow honest: water can't bunch up for long, so there is nothing else to solve.
  // Waves run `waves` rows a second, so a step is cut into as many small ones as they need.
  function surge(dt) {
    const c = o.waves, wrap = o.borders === "wrap", open = o.borders === "open";
    const n = Math.max(1, Math.ceil(dt * c * 2.2)), t = dt / n, k = t * c * c;
    // (Everything a loop reads is held in a name of its own: this is where the time goes.)
    const w = nx, W = U, H = ny, last = w * H, uu = u, vv = v, h = high, fu = freeU, fv = freeV;
    for (let q = 0; q < n; q++) {
      // The slope pushes the water...
      for (let j = 0, r = 0, ru = 0; j < H; j++, r += w, ru += W) {
        let before = h[r];
        if (wrap) { uu[ru] -= k * fu[ru] * (before - h[r + w - 1]); uu[ru + w] = uu[ru]; }
        else if (open) { uu[ru] = -c * before; uu[ru + w] = c * h[r + w - 1]; }
        for (let at = r + 1, side = ru + 1, end = r + w; at < end; at++, side++) { const a = h[at]; uu[side] -= k * fu[side] * (a - before); before = a; }
      }
      for (let at = w; at < last; at++) vv[at] -= k * fv[at] * (h[at] - h[at - w]);
      if (wrap) for (let i = 0; i < w; i++) { vv[i] -= k * fv[i] * (h[i] - h[last - w + i]); vv[last + i] = vv[i]; }
      else if (open) for (let i = 0; i < w; i++) { vv[i] = -c * h[i]; vv[last + i] = c * h[last - w + i]; }
      // ...and where more flows in than out, it rises.
      for (let j = 0, at = 0, side = 0; j < H; j++, side++) for (let i = 0; i < w; i++, at++, side++) h[at] -= t * (uu[side + 1] - uu[side] + vv[at + w] - vv[at]);
    }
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

  // The velocities carried along by themselves: each side takes what was upstream of it.
  function carryFlow(dt, keep) {
    const wrap = o.borders === "wrap", w = nx, W = U, H = ny, most = o.maxSpeed, uu = u, vv = v, un = u2, vn = v2, ex = W - 1, ey = H - 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const r = j * w, l = i ? i - 1 : wrap ? w - 1 : 0, q = i < w ? i : wrap ? 0 : w - 1;
      const a = uu[j * W + i], b = (vv[r + l] + vv[r + q] + vv[r + w + l] + vv[r + w + q]) * 0.25;
      let x = i - a * dt, y = j - b * dt;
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
    const keep = Math.pow(0.5, dt / 2.2), wrap = o.borders === "wrap";
    const w = nx, H = ny, a0 = cu, b0 = cv, X = slidX, Y = slidY, X2 = slidX2, Y2 = slidY2, h = high, h2 = high2;
    let far = 0;
    for (let j = 0, c = 0; j < H; j++) for (let i = 0; i < w; i++, c++) {
      const mx = a0[c] * dt, my = b0[c] * dt;
      let x = i - mx, y = j - my;
      if (wrap) { x = mod(x, w); y = mod(y, H); } else { if (x < 0) x = 0; else if (x > w - 1) x = w - 1; if (y < 0) y = 0; else if (y > H - 1) y = H - 1; }
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * w + x0, px = x0 < w - 1 ? 1 : wrap ? -x0 : 0, py = y0 < H - 1 ? w : wrap ? -y0 * w : 0;
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      h2[c] = h[p] * wa + h[p + px] * wb + h[p + py] * wc + h[p + py + px] * wd;
      let a = (X[p] * wa + X[p + px] * wb + X[p + py] * wc + X[p + py + px] * wd + mx) * keep, b = (Y[p] * wa + Y[p + px] * wb + Y[p + py] * wc + Y[p + py + px] * wd + my) * keep;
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
        if (wrap) { sx = mod(sx, C); sy = mod(sy, R); }
        else if (open && (sx < 0 || sy < 0 || sx > C - 1 || sy > R - 1)) { from[at] = -1; continue; }
        else { if (sx < 0) sx = 0; else if (sx > C - 1) sx = C - 1; if (sy < 0) sy = 0; else if (sy > R - 1) sy = R - 1; }
        const xx = sx | 0, yy = sy | 0;
        from[at] = yy * C + xx; partX[at] = sx - xx; partY[at] = sy - yy;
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

  // The squares and characters each rock covers, and how lit each of its characters is.
  function layRocks() {
    solid.fill(0); su.fill(0); sv.fill(0); rockShade.fill(0);
    for (const r of rocks) {
      const cx = r.x / 2, R2 = r.r * r.r;
      const j0 = Math.max(0, Math.floor(r.y - r.r)), j1 = Math.min(ny - 1, Math.ceil(r.y + r.r));
      const i0 = Math.max(0, Math.floor(cx - r.r)), i1 = Math.min(nx - 1, Math.ceil(cx + r.r));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = i + 0.5 - cx, dy = j + 0.5 - r.y;
        if (dx * dx + dy * dy > R2) continue;
        const c = j * nx + i;
        solid[c] = 1; su[c] = r.vx; sv[c] = r.vy;
        for (let x = i * 2; x < Math.min(cols, i * 2 + 2); x++) {
          // Lit from the top left, like everything else fried draws round.
          const lx = ((x + 0.5) / 2 - cx) / r.r, light = clamp(0.5 - (lx * 0.6 + (dy / r.r) * 0.8) * 0.55, 0, 0.999);
          rockShade[j * cols + x] = 1 + Math.floor(light * ROCK_GLYPHS.length);
        }
      }
    }
    openings();
  }

  // One splat of a push: the water under it takes on its velocity, and the ink its thickness.
  function push(x, y, vx, vy, radius, force, ink, amount) {
    const wrap = o.borders === "wrap", cx = x / 2;
    let inv = 1 / (radius * radius);
    if (force > 0) {
      fresh = 1;
      // It takes along the water well beside it too, more gently the further off.
      const wide = radius * 2.8;
      inv = 1 / (wide * wide);
      const j0 = Math.floor(y - wide), j1 = Math.ceil(y + wide), i0 = Math.floor(cx - wide), i1 = Math.ceil(cx + wide);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        let jj = j, ii = i;
        if (wrap) { jj = mod(j, ny); ii = mod(i, nx); }
        const du = (i - cx) * (i - cx) + (j + 0.5 - y) * (j + 0.5 - y), dv = (i + 0.5 - cx) * (i + 0.5 - cx) + (j - y) * (j - y);
        if (jj >= 0 && jj < ny && ii >= 0 && ii <= nx) { const w = 1 - du * inv; if (w > 0) { const at = jj * U + ii; u[at] += (vx - u[at]) * w * w * force; } }
        if (jj >= 0 && jj <= ny && ii >= 0 && ii < nx) { const w = 1 - dv * inv; if (w > 0) { const at = jj * nx + ii; v[at] += (vy - v[at]) * w * w * force; } }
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
      if (w <= 0 || rockShade[at]) continue;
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
    get calm() { return quick < 0.12 && steep < 0.012 && slid < 0.25 && most.every((m) => m < 0.02); },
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
      if (next.borders !== undefined && next.borders !== o.borders) {
        if (!BORDERS.includes(next.borders)) throw new Error(`fried-fluid: borders is one of ${BORDERS.join(", ")} (got ${next.borders})`);
        o.borders = next.borders;
        edges();
        openings();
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
      ticks++;
      // Carried a long way at once, water would cut its corners: a long step is taken in short ones.
      const n = Math.max(1, Math.round(all / 0.125)), t = all / n, keep = Math.pow(0.5, t / o.stirLife) * Math.exp(-2 * o.viscosity * o.viscosity * t);
      for (let q = 0; q < n; q++) {
        smooth(t);
        hold();
        if (q === 0) middle();
        feed(t);
        hold();
        surge(t);
        carryFlow(t, keep);
        fresh *= keep;
        hold();
        middle();
      }
      // What drifts in it goes once, the whole way.
      carrySea(all);
      carryInk(all, Math.pow(0.5, all / o.halfLife));
      // A rock moved once stands still again until it is moved.
      if (rocks.some((r) => r.vx || r.vy)) { for (const r of rocks) r.vx = r.vy = 0; su.fill(0); sv.fill(0); }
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
      const r = Math.max(0.75, radius), fastest = far / Math.max(1e-3, dt), k = far > 0 ? Math.min(fastest, o.maxSpeed) / far : 0;
      const n = Math.min(200, Math.max(1, Math.ceil(far / (r * 0.5))));
      for (let q = 1; q <= n; q++) push(x0 + ((x1 - x0) * q) / n, y0 + (dy * q) / n, dx * k, dy * k, r, far > 0 ? clamp(force, 0, 1) : 0, ink, amount);
      return fluid;
    },
    /**
     * Something dropped in at (x, y): a disc of ink and `jets` pushes out from it (default
     * 5), `power` rows a second, the first heading `turn` (0..1 of a full turn).
     */
    splash(x, y, { ink = 0, amount = 1, radius = 3, power = 40, jets = 5, turn = 0 } = {}) {
      needInk(ink);
      const r = Math.max(0.75, radius);
      push(x, y, 0, 0, r * 1.3, 0, ink, amount);
      // It lands: the water it brings stands up in a heap and runs out from there, as a ring.
      const wide = r * 1.6, cx = x / 2, deep = Math.min(0.9, power / 60);
      for (let j = Math.max(0, Math.floor(y - wide)); j <= Math.min(ny - 1, Math.ceil(y + wide)); j++) for (let i = Math.max(0, Math.floor(cx - wide)); i <= Math.min(nx - 1, Math.ceil(cx + wide)); i++) {
        const w = 1 - ((i + 0.5 - cx) * (i + 0.5 - cx) + (j + 0.5 - y) * (j + 0.5 - y)) / (wide * wide), c = j * nx + i;
        if (w > 0 && !solid[c]) { high[c] = Math.min(1.6, high[c] + deep * w); if (high[c] > steep) steep = high[c]; }
      }
      for (let q = 0; q < jets; q++) {
        const a = (turn + q / jets) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        push(x + c * r * 1.6, y + s * r * 0.8, c * power, s * power, r * 0.75, 0.9, ink, amount * 0.8);
      }
      return fluid;
    },
    /** The rocks in it: [{ x, y, r }], x in characters, y and the radius in rows. Water goes round them. */
    setRocks(list = []) {
      rocks = list.map((r, k) => {
        if (!(Number.isFinite(r.x) && Number.isFinite(r.y) && r.r > 0)) throw new Error(`fried-fluid: rock ${k} needs x, y and a radius r above 0 (got ${JSON.stringify(r)})`);
        return { x: r.x, y: r.y, r: r.r, vx: 0, vy: 0 };
      });
      layRocks();
      return fluid;
    },
    get rocks() { return rocks.map(({ x, y, r }) => ({ x, y, r })); },
    /** Which rock is at a character, or -1. `slack` rows of room round it, for a finger. */
    rockAt(x, y, slack = 0) {
      for (let k = rocks.length - 1; k >= 0; k--) {
        const r = rocks[k], dx = (x - r.x) / 2, dy = y - r.y;
        if (dx * dx + dy * dy <= (r.r + slack) * (r.r + slack)) return k;
      }
      return -1;
    },
    /** Moves a rock to (x, y) over `dt` seconds; it shoves the water in its way. */
    moveRock(k, x, y, dt = 1 / 15) {
      const r = rocks[k];
      if (!r) throw new Error(`fried-fluid: there is no rock ${k} (there are ${rocks.length})`);
      const nxt = clamp(x, 0, cols), nyt = clamp(y, 0, rows), t = Math.max(1e-3, dt), top = o.maxSpeed * 0.6;
      r.vx = clamp(r.vx + (nxt - r.x) / 2 / t, -top, top); r.vy = clamp(r.vy + (nyt - r.y) / t, -top, top);
      r.x = nxt; r.y = nyt;
      layRocks();
      fresh = 1;
      return fluid;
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
    /** The velocity at a character at the last step, in rows a second: { x, y } (x in squares of water, as wide as a row is tall). */
    flow(x, y) {
      const c = clamp(Math.floor(y), 0, ny - 1) * nx + clamp(Math.floor(x / 2), 0, nx - 1);
      return { x: cu[c], y: cv[c] };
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
     * - `rock`: a ramp for the rocks, dark to lit.
     * - `glyphs`: bands of glyphs, thinnest first; `min`: the thinnest ink drawn.
     * Returns how many characters it drew.
     */
    draw(grid, { inks: ramps, follow = "ink", glow: shine = 0, glint = true, pixel = 0, relief = 0.6, sea = null, stream = null, rock = [0x1a1d22, 0x343a42, 0x5a636e], glyphs = INK_GLYPHS, min = 0.05 }) {
      if (!Array.isArray(ramps) || ramps.length < count || ramps.some((r) => !r || !r.length)) throw new Error(`fried-fluid: draw needs inks, a ramp of colours (deep to bright) for each of its ${count} inks`);
      if (!FOLLOWS.includes(follow)) throw new Error(`fried-fluid: follow is one of ${FOLLOWS.join(", ")} (got ${follow})`);
      if (!(Number.isInteger(pixel) && pixel >= 0 && pixel <= 16)) throw new Error(`fried-fluid: pixel is how many rows share one shade, 0 (each character its own) to 16 (got ${pixel})`);
      if (grid.cols !== cols || grid.rows !== rows) throw new Error(`fried-fluid: the grid is ${grid.cols} x ${grid.rows} and the water ${cols} x ${rows}`);
      if (sea && !(sea.colors && sea.colors.length >= 4)) throw new Error("fried-fluid: sea needs colors, a ramp of 4 or more: four for the swell, dark to light, then its waves");
      const bands = bandsOf(glyphs), nb = bands.length, rockCodes = ROCK_GLYPHS.map(code);
      const lie = sea ? sea.colors.length - 1 : 0, rolled = sea ? Math.floor(sea.rolled ?? 0) : 0, joined = o.borders === "wrap";
      const steepest = relief * 70, wavy = relief > 0 && steep > 0.004;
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
        const bright = glint && s > 5 && mod(Math.floor((x0 >> 1) / tall) * HEAD_X[turn] + Math.floor(y0 / tall) * HEAD_Y[turn] - ticks, 5) === 0;
        const inky = sum >= min;
        // Lit from the top left, like the rocks: a slope that faces that way catches the light.
        let face = 0;
        if (wavy) {
          const l = xm > 1 ? c - 1 : c, r = (xm >> 1) + 1 < nx ? c + 1 : c, up = ym ? c - nx : c, dn = ym + 1 < ny ? c + nx : c;
          face = Math.round(((high[r] - high[l]) * 0.8 + (high[dn] - high[up])) * steepest);
          if (face > 3) face = 3; else if (face < -2) face = -2;
        }
        let band = bands[0], color = 0, streaks = 0;
        if (inky) {
          const t = sum >= 1 ? 0.999 : (sum - min) / (1 - min);
          let ramp = ramps[k], g = t;
          if (follow === "speed") g = Math.min(0.999, 0.17 + Math.sqrt(s / 60));
          else if (follow === "spin") { ramp = ramps[count > 1 && curl[c] < 0 ? 1 : 0]; g = Math.min(0.999, 0.17 + Math.sqrt(Math.abs(curl[c]) / 18)); }
          let shade = Math.floor(g * ramp.length);
          if (bright) shade++;
          // (A wave shows on the ink too: a step brighter on its lit side, a step darker behind.)
          shade += face > 1 ? 1 : face < 0 ? -1 : 0;
          if (shade < 0) shade = 0; else if (shade >= ramp.length) shade = ramp.length - 1;
          band = bands[Math.floor(t * nb)];
          color = ramp[shade];
          if (s > 7 && t < 0.72) streaks = 0.75;
        } else if (stream !== null && s > 4) {
          color = bright ? mixColor(stream, 0xffffff, 0.25) : stream;
          streaks = 0.2 + s / 60;
        }
        // How far the sea here has slid, in whole characters, and how much it's lifted by its waves.
        let sx = 0, sy = 0, lift = 0;
        if (sea && !inky) {
          if (slid) { sx = Math.round(slidX[c] * 2); sy = Math.round(slidY[c]); }
          lift = face + (s > 16 ? 2 : s > 5 ? 1 : 0);
          if (s > 2) streaks = Math.min(0.75, 0.12 + s / 30);
        }
        let l = 0, light = 0;
        if (lit && !inky) {
          let best = 0, from = 0;
          for (let q = 0; q < count; q++) if (most[q] > 0 && glow[q][c] > best) { best = glow[q][c]; from = q; }
          // In whole steps, so the light has edges, and a small flicker redraws nothing.
          const near = best * shine * 2;
          if (near > 0.03) { l = Math.min(5, 1 + Math.floor(near * 5)) * 0.18; const r = ramps[from]; light = r[Math.min(r.length - 1, Math.floor(r.length * 0.6))]; }
        }
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const at = y * cols + x;
          if (rockShade[at]) {
            const face = rockShade[at] - 1;
            ch[at] = rockCodes[face]; fg[at] = rock[Math.min(rock.length - 1, Math.floor((face / ROCK_GLYPHS.length) * rock.length))];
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
              if (joined) { fx = mod(fx, cols); fy = mod(fy, rows); }
              else { if (fx < 0) fx = -fx; if (fx >= cols) fx = 2 * cols - 1 - fx; if (fy < 0) fy = -fy; if (fy >= rows) fy = 2 * rows - 1 - fy; if (!(fx >= 0 && fx < cols)) fx = x; if (!(fy >= 0 && fy < rows)) fy = y; }
            }
            const src = fy * cols + fx, p = mod(phase[src] - rolled, SWELL.length), h = dice[src] / 256;
            let shade = SWELL[p] + lift;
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
      return drawn;
    },
    /** Another size: the water starts again, still and clear. Rocks keep their place as a share of it. */
    resize(c, r) {
      if (!(Number.isInteger(c) && c > 3 && Number.isInteger(r) && r > 3)) throw new Error(`fried-fluid: water needs whole cols and rows above 3 (got ${c} x ${r})`);
      const fx = c / cols, fy = r / rows;
      cols = c; rows = r;
      alloc();
      if (rocks.length) { for (const k of rocks) { k.x *= fx; k.y *= fy; } layRocks(); }
      return fluid;
    },
    /** Still and clear again. The rocks stay. */
    clear() {
      for (const f of [u, v, u2, v2, cu, cv, curl, fast, high, slidX, slidY, ...inks, ...inks2]) f.fill(0);
      most.fill(0); quick = fresh = steep = slid = 0; inkTop = rows; inkEnd = -1;
      return fluid;
    },
  };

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
