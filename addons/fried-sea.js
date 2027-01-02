// fried-sea.js -- optional addon: a sea in three dimensions, as one sum that everything asks.
//
// The picture draws it, a hull floats on it, a shot splashes into it and a
// swimmer is carried by it, and all of them ask the same question: how high
// does the water stand at (x, z)? So nothing ever rides a wave that isn't
// there. Rules only: no picture, no clock, no Math.random. Runs in Node, and
// the same calls give the same sea in any browser.
//
//   import { blown, createSea } from "./fried-sea.js";
//   const sea = createSea(blown(9));                     // the sea that 9 m/s of wind makes
//   sea.step(1 / 60);
//   boat.y = sea.level(boat.x, boat.z);                  // m, and sea.up(x, z): how fast it rises there, m/s
//   sea.moves(x, y, z, out);                             // how the water itself goes, also deep down
//   sea.set(blown(20, { toward: 30 }), 20);              // it blows up, over twenty seconds
//
// Or waves of your own: createSea({ waves: [{ long: 24, high: 0.8, toward: 15 }, { long: 9, high: 0.2, toward: 60 }] }).
// fried-sea-mesh.js draws it. For fried-float, which is seen from the side: createFloat(sea.slice()).
//
// What is real in it: long waves run faster than short ones, and all of them
// slower over shallow ground; the water under a wave goes round in circles
// that get smaller with depth; crests are sharper than troughs; a wave steeper
// than one in seven falls over, so there are none; and a wind makes the waves
// that were measured for that wind. What isn't: waves pass through each other,
// and no ship leaves a wake.
//
// With a coast, one question that the game answers (how high the ground is at x, z), the waves slow down, bend and
// rise over the shallows, break white on the beach, and leave it calm behind an island:
//   const sea = createSea({ ...blown(9), coast: { bed: (x, z) => ground(x, z), from: [-600, -600], to: [600, 600] } });
//   sea.deep(x, z)                                       // m of water there; below 0 it is land
//
// Metres, seconds, y up. `toward` is degrees on the ground: 0 is where x grows, 90 where z grows.

const LN2 = 0.6931471805599453, G = 9.81, MOST = 32, STEEP = 0.142, PATCH = 1.5, PATCHES = 0.046, HIGH = 2 * Math.SQRT2, HIGHEST = HIGH / 0.6, FULL = 1 / 6, GONE = 1 / 3;
// 2 to every whole power from -1010 up: what halving or doubling as often comes to, to the last digit.
const TWO = new Float64Array(2034); TWO[1010] = 1; for (let i = 1011; i < 2034; i++) TWO[i] = TWO[i - 1] * 2; for (let i = 1009; i >= 0; i--) TWO[i] = TWO[i + 1] * 0.5;
const mod1 = (v) => v - Math.floor(v);
// Sine, powers and logarithms of its own: the browsers' differ in the last digit, and two players would see two seas in the end.
function exp(x) {
  if (x < -700) return 0; const n = Math.floor(x / LN2 + 0.5), r = x - n * LN2;
  let s = 1 + r * (1 + r * (1 / 2 + r * (1 / 6 + r * (1 / 24 + r * (1 / 120 + r * (1 / 720 + r * (1 / 5040 + r * (1 / 40320 + r * (1 / 362880 + r * (1 / 3628800 + r * (1 / 39916800 + r / 479001600)))))))))));
  return n < 1024 ? s * TWO[n + 1010] : n > 1024 ? Infinity : s * TWO[2033] * 2;
}
function ln(x) { let n = 0; while (x > 1.5) { x /= 2; n++; } while (x < 0.75) { x *= 2; n--; } const s = (x - 1) / (x + 1), q = s * s; let t = s, sum = 0; for (let i = 1; i < 40; i += 2) { sum += t / i; t *= q; } return 2 * sum + n * LN2; }
const tanh = (x) => { if (x > 20) return 1; const e = exp(-2 * x); return (1 - e) / (1 + e); };
// The sine of t turns, for t from -1/4 to 1/4: right to seven digits.
const wave = (t) => { const q = t * t; return t * (6.283185307179586 - q * (41.341702240399755 - q * (81.60524927607504 - q * (76.70585975306136 - q * (42.05869394489765 - q * 15.094642576822984))))); };
const cosOf = (t) => { t -= Math.floor(t + 0.5); return wave(0.25 - (t < 0 ? -t : t)); };
const sinOf = (t) => { t -= Math.floor(t + 0.5); return wave(t > 0.25 ? 0.5 - t : t < -0.25 ? -0.5 - t : t); };
const hash = (n) => { let h = Math.imul(n ^ 0x5bd1e995, 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// How many radians a metre a wave has that comes by every so often, over ground `depth` down.
function turnsFor(w2, gravity, depth) { const deep = w2 / gravity; if (!(depth < 1e6)) return deep; let k = Math.max(deep, Math.sqrt(w2 / (gravity * depth))); for (let i = 0; i < 40; i++) { const was = k; k = (k + deep / tanh(k * depth)) / 2; if (k === was) break; } return k; }

/**
 * How fast a wave runs, m/s: `long` metres from crest to crest, over ground `depth` metres down.
 * @param {number} long
 * @param {{ depth?: number, gravity?: number }} [options]
 */
export function waveSpeed(long, { depth = Infinity, gravity = G } = {}) { const k = 6.283185307179586 / long; return Math.sqrt((gravity / k) * tanh(k * depth)); }

/**
 * The sea that a wind makes, for createSea and for `set`: `{ waves, white }`. `wind`: m/s, ten metres up.
 * `toward`: where it blows to. `fetch`: how much open water it has blown over, in metres (300,000: with that the waves are as
 * high as the Beaufort table says; 2,000 for a lake). `many`: how many waves it is made of (8; 5 for a slow phone). `spread`: how far they run to either side
 * of the wind, degrees (30). `depth` and `gravity`: as the sea has them.
 * @param {number} wind
 * @param {{ toward?: number, fetch?: number, many?: number, spread?: number, depth?: number, gravity?: number }} [options]
 */
export function blown(wind, { toward = 0, fetch = 300000, many = 8, spread = 30, depth = Infinity, gravity = G } = {}) {
  if (typeof wind !== "number" || !(wind >= 0 && wind <= 100) || !(fetch > 0) || !(depth > 0) || !(gravity > 0) || !Number.isFinite(toward + spread) || !(Number.isInteger(many) && many > 0 && many <= MOST)) throw new TypeError(`blown(wind, { toward, fetch, many, spread, depth, gravity }): wind is 0 to 100 m/s, many a whole number up to ${MOST}, and the others are numbers above 0 (got ${wind}, ${JSON.stringify({ toward, fetch, many, spread, depth, gravity })})`);
  if (wind < 0.5) return { waves: [], white: 0 };
  // As high as was measured in the North Sea (JONSWAP, 1973) for so much wind over so much water, and no higher than it gets in the end.
  const x = (gravity * fetch) / (wind * wind), high = Math.min(Math.min(0.2433, 0.0016 * Math.sqrt(x)) * wind * wind / gravity, depth * 0.6), peak = gravity / (wind * Math.min(8.134, 0.286 * exp(ln(x) / 3)));
  // The share of it that each wave carries (Bretschneider). They come by at the same few paces in any wind, so that a rising wind makes waves grow and doesn't swap them for others.
  const wide = ln(10) / many, first = Math.round(ln((peak * 0.72) / 0.01) / wide + 0.5), below = (f) => { const q = peak / f; return exp(-1.25 * q * q * q * q); }, list = [];
  let all = 0; for (let i = 0; i < many; i++) { const n = first + i, low = 0.01 * exp((n - 0.5) * wide), part = below(low * exp(wide)) - below(low); all += part; list.push({ n, part }); }
  const waves = list.map(({ n, part }) => {
    const u = hash(n * 2 + 1), f = 0.01 * exp((n + 0.5 * (u - 0.5)) * wide), w = 6.283185307179586 * f, k = turnsFor(w * w, gravity, depth);
    return { long: 6.283185307179586 / k, high: high * Math.sqrt(part / all / 2), toward: toward + (n % 2 ? spread : -spread) * (0.25 + 0.75 * hash(n * 2)), at: hash(n * 2 + 7919) };
  }).filter((w) => w.high > 1e-4);
  // How much of it is white: 1% at 10 m/s, 11% at 20 (Monahan and O'Muircheartaigh, 1980). In a hurricane nobody has counted: a third at most.
  return { waves, white: Math.min(0.33, 3.84e-6 * exp(3.41 * ln(wind))) };
}

/**
 * Gusts: where the wind is stronger for a while, as the dark patches that run over the water. `at(x, z, time)`: 0 to 1, for the picture (fried-sea-mesh's `gusts`) and for a game's sails alike.
 * `toward`: where they run, degrees; `speed`: m/s; `size`: metres across (70); `share`: how much of the sea they cover, 0 to 1 (0.3); that one can be changed at any time.
 * @param {{ toward?: number, speed?: number, size?: number, share?: number }} [options]
 */
export function createGusts({ toward = 0, speed = 8, size = 70, share = 0.3 } = {}) {
  if (!Number.isFinite(toward + speed) || !(size > 0) || !(share >= 0 && share <= 1)) throw new TypeError(`createGusts({ toward, speed, size, share }): size is metres above 0, share 0 to 1, the others are numbers (got ${JSON.stringify({ toward, speed, size, share })})`);
  const c = cosOf(mod1(toward / 360)), s = sinOf(mod1(toward / 360)), a = 1 / size, b = 2.3 / size;
  // (Two sheets of blots over each other, one a little slower: so they form and fade on their way.)
  const gusts = {
    toward, speed, size, share,
    at(x, z, time = 0) { ONE[0] = 0; gusts.line(x, z, 0, 0, 1, ONE, time); return ONE[0]; },
    /** The same for `many` spots in a row, the first at (x, z) and each (dx, dz) further, into the list `out`. */
    line(x, z, dx, dz, many, out, time = 0) {
      for (let i = 0; i < many; i++) {
        const px = x + dx * i, pz = z + dz * i, u = px * c + pz * s, v = pz * c - px * s, n = 0.5 + 1.35 * (0.68 * blot((u - speed * time) * a * 0.7, v * a) + 0.32 * blot((u - speed * 0.6 * time) * b + 31.7, v * b)), g = (n - 1 + gusts.share) * 5 + 0.5;
        out[i] = !(g > 0 && gusts.share > 0) ? 0 : g > 1 ? 1 : g;
      }
      return out;
    },
  };
  return gusts;
}
const ONE = new Float64Array(1);
// Smooth blots, -1/2 to 1/2, one to each square of 1.
const dot = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
function blot(x, z) { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = dot(i, j), c = dot(i, j + 1); return (a + (dot(i + 1, j) - a) * u) * (1 - v) + (c + (dot(i + 1, j + 1) - c) * u) * v; }

// ---- the coast
// The ground as the game says it is, asked once, on a net of squares. Past its edge it goes on as it is there.
function createBed({ bed, from, to, cells = 96 }) {
  const x0 = Math.min(from[0], to[0]), z0 = Math.min(from[1], to[1]), wide = Math.abs(to[0] - from[0]), tall = Math.abs(to[1] - from[1]), size = Math.max(wide, tall) / cells, nx = Math.max(2, Math.ceil(wide / size - 1e-9)), nz = Math.max(2, Math.ceil(tall / size - 1e-9)), w = nx + 1, H = new Float32Array(w * (nz + 1)), by = 1 / size; let top = -Infinity;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const h = bed(x0 + i * size, z0 + j * size); if (!Number.isFinite(h)) throw new TypeError(`fried-sea: coast.bed(x, z) says how high the ground is there, in metres (at ${x0 + i * size}, ${z0 + j * size} it said ${h})`); H[j * w + i] = h; if (h > top) top = h; }
  return { top, x0, z0, x1: x0 + nx * size, z1: z0 + nz * size, size, at(x, z) { let u = (x - x0) * by, v = (z - z0) * by; u = u > 0 ? (u < nx ? u : nx) : 0; v = v > 0 ? (v < nz ? v : nz) : 0; const i = u === nx ? nx - 1 : u | 0, j = v === nz ? nz - 1 : v | 0, o = j * w + i; u -= i; v -= j; const a = H[o] + (H[o + 1] - H[o]) * u, b = H[o + w] + (H[o + w + 1] - H[o + w]) * u; return a + (b - a) * v; } };
}
const PER = 5, STEPS = 48;
/**
 * What the ground makes of one wave: on a net that lies along its way, row by row as it runs in, five numbers a spot: how many turns it is behind the same wave on the open sea,
 * how much of its height it has, how sharp its crests are, how much shorter it is, and the least room it has had for its height on its way: what broke on a bar is gone behind it. It slows down in the shallows and so bends towards the shore, grows as it is
 * pushed together, leaves it calm behind land, and comes round the corner a little.
 */
function createField(bed, tide, { dx, dz, k0, w2, gravity, depth }) {
  const size = bed.size, by = 1 / size; let s0 = Infinity, s1 = -Infinity, n0 = Infinity, n1 = -Infinity; for (const x of [bed.x0, bed.x1]) for (const z of [bed.z0, bed.z1]) { const s = x * dx + z * dz, n = z * dx - x * dz; if (s < s0) s0 = s; if (s > s1) s1 = s; if (n < n0) n0 = n; if (n > n1) n1 = n; }
  const ns = Math.ceil((s1 - s0) * by) + 1, nn = Math.ceil((n1 - n0) * by) + 1, D = new Float32Array(ns * nn * PER), long = 1 / k0;
  // How long it is, how fast its strength runs and how sharp it gets, for depths up to half its length: deeper than that it feels no ground.
  const feels = long * 0.6, K = new Float64Array(STEPS + 1), C = new Float64Array(STEPS + 1), S = new Float64Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) { const d = Math.max(0.15, feels * (i / STEPS) * (i / STEPS)), k = turnsFor(w2, gravity, d), kd = k * d, e = exp(-4 * kd), th = tanh(kd); K[i] = k / 6.283185307179586; C[i] = (0.5 + (2 * kd * exp(-2 * kd)) / (1 - e)) / K[i]; S[i] = (k * (3 - th * th)) / (4 * th * th * th); }
  const kd0 = 6.283185307179586 * k0 * depth, open = (kd0 < 20 ? 0.5 + (2 * kd0 * exp(-2 * kd0)) / (1 - exp(-4 * kd0)) : 0.5) * long, look = (T, d) => { let t = Math.sqrt((d > 0 ? d : 0) / feels) * STEPS; if (t >= STEPS) return T[STEPS]; const i = t | 0; t -= i; return T[i] + (T[i + 1] - T[i]) * t; };
  let P = new Float64Array(nn), Q = new Float64Array(nn), P2 = new Float64Array(nn), Q2 = new Float64Array(nn), T = new Float64Array(nn), R = new Float64Array(nn).fill(1e4), R2 = new Float64Array(nn); const d = new Float64Array(nn), blur = Math.min(0.24, (0.16 * long + 0.06 * size) * by), back = size / (150 * long);
  for (let i = 0; i < nn; i++) Q[i] = open;
  for (let j = 0; j < ns; j++) {
    const s = s0 + j * size; for (let i = 0; i < nn; i++) { const n = n0 + i * size; d[i] = tide - bed.at(s * dx - n * dz, s * dz + n * dx); if (d[i] <= 0) Q[i] = 0; }
    for (let i = 0; i < nn; i++) { const o = (j * nn + i) * PER, q = Q[i] / look(C, d[i]); D[o] = P[i]; const g = D[o + 1] = q > 0 ? Math.min(2, Math.sqrt(q)) : 0; if (g > 0 && d[i] / g < R[i]) R[i] = d[i] / g; D[o + 4] = d[i] > 0 ? R[i] : 0; D[o + 2] = look(S, d[i]); D[o + 3] = look(K, d[i]) * long; }
    // On to the next row: across its crest it lags where it is slow (P), and its strength (Q) goes the way it faces.
    for (let i = 0; i < nn; i++) { const a = i > 0 ? i - 1 : 0, b = i + 1 < nn ? i + 1 : i, k = d[i] > 0 ? look(K, d[i]) : k0; let p = b > a ? (P[b] - P[a]) / ((b - a) * size) : 0; const most = 0.8 * k; p = p > most ? most : p < -most ? -most : p; const ks = Math.sqrt(k * k - p * p); P2[i] = P[i] + (ks - k0) * size; T[i] = p / ks > 1 ? 1 : p / ks < -1 ? -1 : p / ks; }
    for (let i = 0; i < nn; i++) { const a = i > 0 ? i - 1 : 0, b = i + 1 < nn ? i + 1 : i, l = (T[a] + T[i]) / 2, r = (T[i] + T[b]) / 2; Q2[i] = Q[i] - (r > 0 ? r * Q[i] : r * Q[b]) + (l > 0 ? l * Q[a] : l * Q[i]); if (Q2[i] < 0) Q2[i] = 0; }
    // (And it spreads to the sides: that is how it comes round a corner. What comes round brings its own beat along.)
    for (let i = 0; i < nn; i++) { const a = i > 0 ? i - 1 : 0, b = i + 1 < nn ? i + 1 : i, qa = Q2[a] * blur + 1e-9, qb = Q2[b] * blur + 1e-9, qi = Q2[i] * (1 - 2 * blur) + 1e-9, all = qa + qb + qi; Q[i] = all + (open - all) * back; P[i] = (P2[a] * qa + P2[b] * qb + P2[i] * qi) / all; R2[i] = Math.min(1e4, ((R[a] * qa + R[b] * qb + R[i] * qi) / all) * (1 + back)); }
    const r = R; R = R2; R2 = r;
  }
  return { s0, n0, by, ns: ns - 1, nn: nn - 1, D };
}

/**
 * @typedef {{ long: number, high: number, toward?: number, at?: number }} Wave
 * @typedef {{ waves?: readonly Wave[], white?: number, tide?: number, depth?: number, gravity?: number, sharp?: number, water?: { density: number } | null, flow?: any, coast?: { bed: (x: number, z: number) => number, from: readonly number[], to: readonly number[], cells?: number } | null }} SeaOptions
 */
/**
 * A sea. Everything in it can be changed later with `set`:
 * - `waves`: `[{ long, high, toward, at }]`: metres from crest to crest, metres from trough to crest, where it runs, and `at`, 0 to 1, how far on it is at the start (by itself: each somewhere else).
 * - `white`: how much of the sea is white with foam, 0 to 1. It lies where the waves are about to break.
 * - `tide`: how high the water stands when there are no waves (0). `depth`: metres to the ground (Infinity). `gravity`: 9.81.
 * - `sharp`: how much sharper crests are than troughs: 1 as they are, 0 for plain sines.
 * - `water`: what it is made of, a material of fried-materials, or `{ density }`. `flow(x, z, out)`: a current, `out.x` and `out.y` m/s along x and z: fried-current's `at`, seen from above.
 * - `coast`: `{ bed, from, to, cells }`: `bed(x, z)` says how high the ground is there, above the water or under it, in the same metres as `tide`; fried-world's is `(x, z) => world.floor(x, -z)`. `from` and `to`, `[x, z]`, are two corners of the
 *   place to ask it for, and past them it goes on as at the edge; `cells` 96: into how many squares the longer side is cut. Without it there is ground nowhere, and it costs nothing.
 * @param {SeaOptions} [options]
 */
export function createSea(options = {}) {
  const f64 = () => new Float64Array(MOST), L = f64(), A = f64(), B = f64(), C2 = f64(), KX = f64(), KZ = f64(), F = f64(), P = f64(), PH = f64(), GOAL = f64(), PACE = f64(), WAY = f64(), DX = f64(), DZ = f64();
  let coast = /** @type {any} */ (null), bed = /** @type {any} */ (null), fields = new Map(), E = new Float64Array(0), Y2 = E, UP = E, UP2 = E, D = E, S = E, W = E; const FIELD = /** @type {any[]} */ ([]), GA = f64(), GB = f64(), GT = f64(), GX = f64(), GZ = f64(), GK = f64();
  let n = 0, time = 0, tide = 0, depth = Infinity, gravity = G, sharp = 1, white = 0, water = /** @type {any} */ (null), flow = /** @type {any} */ (null), changing = false, edge = Infinity, version = 0;
  const stream = { x: 0, y: 0 }; let rough = 0;
  // (Foam lies in patches: on some spots, a few metres wide, a wave breaks sooner than on others.)
  const patch = (x, z) => rough * blot(x / PATCH, z / PATCH);
  const phases = () => { for (let i = 0; i < n; i++) PH[i] = mod1(P[i] - F[i] * time); };
  // What a crest has more than a trough, for waves of this height.
  const shape = () => { for (let i = 0; i < n; i++) { const b = C2[i] * A[i] * A[i]; B[i] = sharp * (b < A[i] / 4 ? b : A[i] / 4); } };
  const number = (name, v, lo, hi) => { if (!(typeof v === "number" && v >= lo && v <= hi)) throw new TypeError(`fried-sea: ${name} is a number from ${lo} to ${hi} (got ${JSON.stringify(v)})`); return v; };

  // From what acceleration on the water turns white, so that this much of it is: asked of two thousand spots.
  function foam() {
    edge = Infinity; if (!(white > 0) || !n) return; const all = new Float64Array(2000); let seed = 1, sum = 0;
    for (let i = 0; i < n; i++) { const a = GOAL[i] * F[i] * F[i]; sum += a * a; } rough = 2.5 * Math.sqrt(sum / 2);
    for (let q = 0; q < all.length; q++) { seed = (seed * 16807) % 2147483647; let g = patch((seed % 9973) * 0.7, (seed % 7919) * 0.9); for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; const c = cosOf(seed / 2147483647), a = GOAL[i], b = Math.min(C2[i] * a * a, a / 4) * sharp, w = F[i] * F[i]; g += w * (a * c + 4 * b * (2 * c * c - 1)); } all[q] = g; }
    all.sort(); edge = all[Math.min(all.length - 1, Math.floor((1 - white) * all.length))];
  }
  function lay(i, long, toward, at) {
    const k = 1 / long, turn = mod1(toward / 360), c = cosOf(turn), s = sinOf(turn), kd = 6.283185307179586 * k * depth, th = tanh(kd);
    L[i] = long; WAY[i] = toward; DX[i] = c; DZ[i] = s; KX[i] = k * c; KZ[i] = k * s; F[i] = Math.sqrt((gravity * k * th) / 6.283185307179586); C2[i] = (3.141592653589793 * k * (3 - th * th)) / (2 * th * th * th); P[i] = at;
  }
  const tallest = (long) => STEEP * long * tanh((6.283185307179586 * depth) / long);
  function setWaves(list, seconds) {
    if (!Array.isArray(list)) throw new TypeError(`fried-sea: waves is a list, [{ long: 24, high: 0.8, toward: 15 }] (got ${JSON.stringify(list)})`); if (list.length > MOST) throw new RangeError(`fried-sea: ${MOST} waves at most (got ${list.length})`);
    for (const w of list) if (!w || !(w.long > 0 && w.long < 1e5) || !(w.high >= 0 && w.high < 1e3) || !Number.isFinite((w.toward || 0) + (w.at || 0))) throw new TypeError(`fried-sea: a wave is { long, high, toward, at }, long and high in metres (got ${JSON.stringify(w)})`);
    const now = []; for (let i = 0; i < n; i++) now.push({ long: L[i], toward: WAY[i], at: P[i], a: A[i], goal: 0, from: -1 });
    list.forEach((w, k) => {
      const toward = w.toward || 0, goal = Math.min(w.high, tallest(w.long)) / 2, was = now.find((o) => o.from < 0 && Math.abs(o.long - w.long) < 1e-9 * w.long && o.toward === toward);
      if (was) { was.goal = goal; was.from = k; } else now.push({ long: w.long, toward, at: w.at === undefined ? mod1(0.618034 * (k + 1)) : mod1(w.at), a: seconds > 0 ? 0 : goal, goal, from: k });
    });
    for (const o of now) if (!(seconds > 0)) o.a = o.goal;
    // (The longest first: who leaves out the small ones can stop at the first of them. And no more than there is room for: what goes, goes smallest first.)
    const all = now.filter((o) => o.from >= 0 || o.a > 0); if (all.length > MOST) { const going = all.filter((o) => o.from < 0).sort((a, b) => a.a - b.a); for (const o of going.slice(0, all.length - MOST)) all.splice(all.indexOf(o), 1); }
    all.sort((a, b) => b.long - a.long || a.from - b.from); n = all.length; changing = false;
    all.forEach((o, i) => { lay(i, o.long, o.toward, o.at); A[i] = o.a; GOAL[i] = o.goal; PACE[i] = seconds > 0 ? Math.abs(o.goal - o.a) / seconds : 0; if (o.a !== o.goal) changing = true; });
  }
  function grow(dt) {
    changing = false; let m = 0;
    for (let i = 0; i < n; i++) { const way = GOAL[i] - A[i], by = PACE[i] * dt; if (way !== 0) { A[i] = way > by ? A[i] + by : way < -by ? A[i] - by : GOAL[i]; if (A[i] !== GOAL[i]) changing = true; } }
    if (!changing) for (let i = 0; i < n; i++) if (A[i] > 0) { if (m !== i) for (const list of [L, A, B, C2, KX, KZ, F, P, GOAL, PACE, WAY, DX, DZ, FIELD]) list[m] = list[i]; m++; }
    if (!changing) n = m; shape(); version++;
  }

  // ---- with a coast: the same sum, and each wave asks its own net what the ground has made of it
  // (Those that are there already keep theirs. And a wave that nowhere comes near the ground needs none.)
  function survey() {
    const kept = new Map(); FIELD.length = 0; if (bed) for (let i = 0; i < n; i++) {
      if (tide - bed.top > 0.6 * L[i]) { FIELD[i] = null; continue; }
      const key = [L[i], WAY[i], tide, depth, gravity].join(), f = fields.get(key) || createField(bed, tide, { dx: DX[i], dz: DZ[i], k0: 1 / L[i], w2: F[i] * F[i] * 39.47841760435743, gravity, depth }); kept.set(key, f); FIELD[i] = f;
    }
    fields = kept;
  }
  // How high (GA), how much sharper (GB), how far on (GT), which way (GX, GZ: turns a metre) and how short (GK) each wave is at a spot. Gives how much of it all is left where it breaks: waves get no higher than six tenths of the depth.
  // (`worn`, `rush` and `tall` are in a list, LEFT, and so is the spot, SPOT: a number with a fraction that two functions share, or hand to each other, is a new little thing to throw away each time it is written.)
  const LEFT = new Float64Array(3), SPOT = new Float64Array(2), WORN = 0, RUSH = 1, TALL = 2;
  function feel(slopes) {
    const x = SPOT[0], z = SPOT[1], d = tide - bed.at(x, z); LEFT[WORN] = LEFT[RUSH] = LEFT[TALL] = 0; if (!(d > 0)) return false; let e = 0, past = 0;
    for (let i = 0; i < n; i++) {
      const f = FIELD[i], kx = KX[i], kz = KZ[i], a0 = A[i]; let g = 1, p = 0, c2 = C2[i], r = d; if (slopes) { GX[i] = kx; GZ[i] = kz; GK[i] = 1; }
      if (f) {
        const V = f.D, ex = DX[i], ez = DZ[i], ns = f.ns, nn = f.nn, w = (nn + 1) * PER; let u = ((x * ex + z * ez) - f.s0) * f.by, v = ((z * ex - x * ez) - f.n0) * f.by; u = u > 0 ? (u < ns ? u : ns) : 0; v = v > 0 ? (v < nn ? v : nn) : 0; const a = u === ns ? ns - 1 : u | 0, b = v === nn ? nn - 1 : v | 0, o = a * w + b * PER, q = o + w; u -= a; v -= b; const A0 = (1 - u) * (1 - v), B0 = (1 - u) * v, A1 = u * (1 - v), B1 = u * v;
        p = V[o] * A0 + V[o + 5] * B0 + V[q] * A1 + V[q + 5] * B1; g = V[o + 1] * A0 + V[o + 6] * B0 + V[q + 1] * A1 + V[q + 6] * B1; c2 = V[o + 2] * A0 + V[o + 7] * B0 + V[q + 2] * A1 + V[q + 7] * B1;
        r = V[o + 4] * A0 + V[o + 9] * B0 + V[q + 4] * A1 + V[q + 9] * B1;
        if (slopes) { GK[i] = V[o + 3] * A0 + V[o + 8] * B0 + V[q + 3] * A1 + V[q + 8] * B1; const ps = ((V[q] - V[o]) * (1 - v) + (V[q + 5] - V[o + 5]) * v) * f.by, pn = ((V[o + 5] - V[o]) * (1 - u) + (V[q + 5] - V[q]) * u) * f.by; GX[i] = kx + (ps * ex - pn * ez); GZ[i] = kz + (ps * ez + pn * ex); }
      }
      const a = a0 * g, b = c2 * a * a; GA[i] = a; GB[i] = sharp * (b < a / 4 ? b : a / 4); GT[i] = kx * x + kz * z + PH[i] + p; e += a * a; if (g > 0) { const w = a0 / (r > 1e-3 ? r : 1e-3); past += (w * w * g * g) / (g * g + 0.05); }
    }
    // (What is as good as gone there says nothing. And foam is where they break now, not where they broke before.)
    const here = e / (d * d), q = (8 / 0.36) * (past > here ? past : here), worn = 1 / Math.sqrt(Math.sqrt(1 + q * q)); LEFT[WORN] = worn; if (slopes) { LEFT[RUSH] = past > here ? HIGHEST * Math.sqrt(here) * Math.sqrt(here / past) : HIGHEST * Math.sqrt(here); LEFT[TALL] = HIGH * Math.sqrt(e) * worn; } return true;
  }
  // Above 0 where a breaker is white: `crest`, how high over the rest it stands just there, for waves `high`, over ground `room` times as deep as waves like that need to stay whole. Going down by the depth, so that
  // between two corners of a cloth the edge of the white follows the ground. `seen`: how much of the waves a picture can show; of the rest it shows the white where there is most of it.
  // (`spot`: the blot that lies there, as much of it as the picture can show. What `surf` is asked lies in SURF, in that order, and what it says comes last in it.)
  const SURF = new Float64Array(6);
  function surf() {
    const room = SURF[1], high = SURF[2], seen = SURF[4];
    SURF[5] = Math.max(-1, Math.min(0.6, SURF[0] + SURF[3] - seen * (room > 1.43 ? 1.1 + (room - 1.43) * 3 : room > 0.77 ? 0.5 + (room - 0.77) * 0.91 : room > 0.25 ? 0.5 : 0.5 - (0.25 - room) * 6) - (1 - seen) * (room - 0.31) * 3 - (high < 0.15 ? (0.15 - high) * 20 : 0)));
  }
  function coastLevel(x, z, fine) {
    SPOT[0] = x; SPOT[1] = z; if (!feel(false)) return tide; const worn = LEFT[WORN]; let y = 0, y2 = 0;
    for (let i = 0; i < n; i++) { let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; } const c = cosOf(GT[i]); y += part * GA[i] * c; y2 += part * GB[i] * (2 * c * c - 1); }
    return tide + worn * y + worn * worn * y2;
  }
  function coastLine(x, z, dx, dz, many, y, fine, foam, wet) {
    if (E.length < many) { E = new Float64Array(many * 2); Y2 = new Float64Array(many * 2); UP = new Float64Array(many * 2); UP2 = new Float64Array(many * 2); D = new Float64Array(many * 2); }
    const next = typeof fine !== "number" ? fine : null, short = next ? 0 : fine; let any = false; for (let j = 0; j < many; j++) { const d = tide - bed.at(x + j * dx, z + j * dz); D[j] = d; if (d > 0) any = true; y[j] = E[j] = Y2[j] = UP[j] = UP2[j] = 0; }
    if (S.length < E.length) { S = new Float64Array(E.length); W = new Float64Array(E.length); } S.fill(0, 0, many); W.fill(0, 0, many); let whole = 0, kept = 0; const deep = D, e2 = E, y2 = Y2, up = UP, up2 = UP2, sure = S, worst = W, pointed = sharp, across = next ? Math.hypot(dx, dz) : 0, along = next ? Math.hypot(next[0], next[1]) : 0;
    if (any) for (let i = 0; i < n; i++) {
      const a0 = A[i], w = F[i] * F[i], kx = KX[i], kz = KZ[i], f = FIELD[i], l = L[i], turn = kx * dx + kz * dz; if (a0 === 0) continue; let part = 1, turns = Math.abs(turn);
      if (next) { turns = Math.max(turns, Math.abs(kx * next[0] + kz * next[1])); part = turns >= GONE ? 0 : turns > FULL ? (GONE - turns) / (GONE - FULL) : 1; } else if (short > 0) part = l <= short ? 0 : l < 2 * short ? l / short - 1 : 1;
      whole += a0 * a0 * w * w; kept += part * part * a0 * a0 * w * w; let t = kx * x + kz * z + PH[i], u = 0, v = 0, du = 0, dv = 0, V = null, wide = 0;
      if (f) { V = f.D; wide = f.nn + 1; u = ((x * DX[i] + z * DZ[i]) - f.s0) * f.by; v = ((z * DX[i] - x * DZ[i]) - f.n0) * f.by; du = (dx * DX[i] + dz * DZ[i]) * f.by; dv = (dz * DX[i] - dx * DZ[i]) * f.by; }
      const c0 = C2[i];
      for (let j = 0; j < many; j++, t += turn, u += du, v += dv) {
        if (!(deep[j] > 0)) continue; let a = a0, c2 = c0, p = 0, q = part;
        if (V) {
          const uu = u > 0 ? (u < f.ns ? u : f.ns) : 0, vv = v > 0 ? (v < f.nn ? v : f.nn) : 0, m = uu === f.ns ? f.ns - 1 : uu | 0, b = vv === f.nn ? f.nn - 1 : vv | 0, o = (m * wide + b) * PER, r = o + wide * PER, s = uu - m, h = vv - b, A0 = (1 - s) * (1 - h), B0 = (1 - s) * h, A1 = s * (1 - h), B1 = s * h;
          const g = V[o + 1] * A0 + V[o + 6] * B0 + V[r + 1] * A1 + V[r + 6] * B1; a *= g; if (!(a > 0)) continue; e2[j] += a * a; const least = V[o + 4] * A0 + V[o + 9] * B0 + V[r + 4] * A1 + V[r + 9] * B1, w0 = a0 / (least > 1e-3 ? least : 1e-3); worst[j] += (w0 * w0 * g * g) / (g * g + 0.05);
          // (Where it is shorter it can show falsely sooner.)
          if (next) { const k = turns * (V[o + 3] * A0 + V[o + 8] * B0 + V[r + 3] * A1 + V[r + 8] * B1); if (k > FULL) q = k >= GONE ? 0 : (GONE - k) / (GONE - FULL); } if (q === 0) continue;
          p = V[o] * A0 + V[o + 5] * B0 + V[r] * A1 + V[r + 5] * B1; c2 = V[o + 2] * A0 + V[o + 7] * B0 + V[r + 2] * A1 + V[r + 7] * B1;
        } else { e2[j] += a * a; const w0 = a / deep[j]; worst[j] += (w0 * w0) / 1.05; }
        if (q === 0) continue; let b = c2 * a * a; b = pointed * (b < a / 4 ? b : a / 4); const c = cosOf(t + p), e = 2 * c * c - 1; sure[j] += q * a * a; a *= q; b *= q; y[j] += a * c; y2[j] += b * e; up[j] += a * w * c; up2[j] += 4 * b * w * e;
      }
    }
    if (wet) for (let j = 0; j < many; j++) wet[j] = D[j];
    const white = edge < Infinity, apart = Math.max(across, along), part = apart > PATCH ? 0 : apart > PATCH / 2 ? 2 - apart / (PATCH / 2) : 1, own = PATCHES * rough * rough, from = white ? edge * Math.sqrt((kept + 2 * part * part * own) / (whole + 2 * own || 1)) : 0;
    for (let j = 0; j < many; j++) {
      const d = D[j]; if (!(d > 0)) { y[j] = tide; if (foam) foam[j] = -0.15; continue; }
      const e = Math.sqrt(E[j]), here = E[j] / (d * d), past = W[j], q = (8 / 0.36) * (past > here ? past : here), left = 1 / Math.sqrt(Math.sqrt(1 + q * q)), sx = x + j * dx, sz = z + j * dz;
      if (foam) {
        let r = HIGHEST * Math.sqrt(here); if (past > here) r *= Math.sqrt(here / past);
        const spot = part > 0 ? blot(sx / PATCH, sz / PATCH) : 0, g = white ? (left * UP[j] + left * left * UP2[j] + (part > 0 ? part * (rough * spot) : 0) - from) * (1.5 / edge) : -1;
        SURF[0] = e > 0 ? y[j] / e : 0; SURF[1] = r > 0 ? 1 / r : 1e9; SURF[2] = HIGH * e * left; SURF[3] = part > 0 ? part * 0.5 * spot : 0; SURF[4] = e > 0 ? S[j] / E[j] : 1; surf(); const s = SURF[5]; foam[j] = s > g ? s : g; }
      y[j] = tide + left * y[j] + left * left * Y2[j];
    }
    // (Up to the waterline, and not only up to the last spot that is under water.)
    if (foam) for (let j = 0; j < many; j++) if (!(D[j] > 0) && ((j > 0 && D[j - 1] > 0 && foam[j - 1] > 0) || (j + 1 < many && D[j + 1] > 0 && foam[j + 1] > 0))) foam[j] = 0.3;
    return y;
  }

  function level(x, z = 0, fine = 0) {
    if (bed) return coastLevel(x, z, fine); let y = tide;
    for (let i = 0; i < n; i++) {
      let t = KX[i] * x + KZ[i] * z + PH[i]; t -= Math.floor(t + 0.5); t = 0.25 - Math.abs(t);
      const q = t * t, c = t * (6.283185307179586 - q * (41.341702240399755 - q * (81.60524927607504 - q * (76.70585975306136 - q * (42.05869394489765 - q * 15.094642576822984))))), v = A[i] * c + B[i] * (2 * c * c - 1);
      if (fine > 0 && L[i] < 2 * fine) { if (L[i] <= fine) break; y += v * (L[i] / fine - 1); } else y += v;
    }
    return y;
  }
  // The same for a row of spots, a step (dx, dz) apart. From one to the next a wave has turned by the same bit, so no sine is asked but the first two: a quarter of the time.
  function line(x, z, dx, dz, many, y, fine = 0, foam = null, deep = null) {
    if (bed) return coastLine(x, z, dx, dz, many, y, fine, foam, deep); if (deep) deep.fill(depth, 0, many);
    const next = typeof fine !== "number" ? fine : null, short = next ? 0 : fine;
    for (let j = 0; j < many; j++) y[j] = tide; const wet = foam !== null && edge < Infinity; if (foam) foam.fill(wet ? 0 : -1, 0, many); let kept = 0, whole = 0;
    for (let i = 0; i < n; i++) {
      const l = L[i], kx = KX[i], kz = KZ[i], w = F[i] * F[i], turn = kx * dx + kz * dz; let part = 1;
      // (A wave that turns too far between two spots, or between this row and the next, would show as another one, longer and false: two fences seen through each other.)
      if (next) { const v = Math.abs(kx * next[0] + kz * next[1]), u = Math.abs(turn), q = u > v ? u : v; part = q >= GONE ? 0 : q > FULL ? (GONE - q) / (GONE - FULL) : 1; } else if (short > 0) { if (l <= short) part = 0; else if (l < 2 * short) part = l / short - 1; }
      const share = A[i] * w; whole += share * share; if (part === 0 || share === 0) continue; kept += part * part * share * share;
      const t = kx * x + kz * z + PH[i], tc = cosOf(turn), ts = sinOf(turn), a = part * A[i], b = part * B[i]; let c = cosOf(t), s = sinOf(t);
      if (!wet) for (let j = 0; j < many; j++) { y[j] += a * c + b * (2 * c * c - 1); const e = c * tc - s * ts; s = s * tc + c * ts; c = e; }
      else { const aw = a * w, bw = 4 * b * w; for (let j = 0; j < many; j++) { const c2 = 2 * c * c - 1; y[j] += a * c + b * c2; foam[j] += aw * c + bw * c2; const e = c * tc - s * ts; s = s * tc + c * ts; c = e; } }
    }
    // (Of fewer waves the same share has to be white, and patches too small to show are left out as waves are.)
    if (wet) {
      const apart = next ? Math.max(Math.abs(dx) + Math.abs(dz), Math.abs(next[0]) + Math.abs(next[1])) : 0, part = apart > PATCH ? 0 : apart > PATCH / 2 ? 2 - apart / (PATCH / 2) : 1, own = PATCHES * rough * rough, from = edge * Math.sqrt((kept + 2 * part * part * own) / (whole + 2 * own || 1));
      for (let j = 0; j < many; j++) foam[j] += (part > 0 ? part * patch(x + j * dx, z + j * dz) : 0) - from;
    }
    return y;
  }
  function up(x, z = 0, fine = 0) {
    let v = 0; if (bed) { SPOT[0] = x; SPOT[1] = z; if (!feel(false)) return 0; const worn = LEFT[WORN]; for (let i = 0; i < n; i++) { let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; } v += part * F[i] * sinOf(GT[i]) * (GA[i] + 4 * worn * GB[i] * cosOf(GT[i])); } return v * worn * 6.283185307179586; }
    for (let i = 0; i < n; i++) {
      let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; }
      const t = KX[i] * x + KZ[i] * z + PH[i]; v += part * F[i] * sinOf(t) * (A[i] + 4 * B[i] * cosOf(t));
    }
    return v * 6.283185307179586;
  }
  function at(x, z, out = /** @type {any} */ ({}), fine = 0) {
    let y = tide, v = 0, sx = 0, sz = 0, g = 0, white = false; const spot = bed || edge < Infinity ? blot(x / PATCH, z / PATCH) : 0;
    if (bed) {
      let crest = 0, e = 0; SPOT[0] = x; SPOT[1] = z; const any = feel(true), worn = LEFT[WORN], rush = LEFT[RUSH], tall = LEFT[TALL]; if (any) for (let i = 0; i < n; i++) {
        let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; }
        const a = part * worn * GA[i], b = part * worn * worn * GB[i], c = cosOf(GT[i]), d = sinOf(GT[i]) * (a + 4 * b * c), c2 = 2 * c * c - 1; y += a * c + b * c2; v += F[i] * d; sx += GX[i] * d; sz += GZ[i] * d; g += F[i] * F[i] * (a * c + 4 * b * c2); crest += part * GA[i] * c; e += GA[i] * GA[i];
      }
      if (tall > 0) { SURF[0] = crest / Math.sqrt(e); SURF[1] = rush > 0 ? 1 / rush : 1e9; SURF[2] = tall; SURF[3] = 0.5 * spot; SURF[4] = 1; surf(); white = SURF[5] > 0; } if (!(worn > 0)) g = -Infinity;
    } else for (let i = 0; i < n; i++) {
      let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; }
      const t = KX[i] * x + KZ[i] * z + PH[i], c = cosOf(t), d = part * sinOf(t) * (A[i] + 4 * B[i] * c), c2 = 2 * c * c - 1; y += part * (A[i] * c + B[i] * c2); v += F[i] * d; sx += KX[i] * d; sz += KZ[i] * d; g += part * F[i] * F[i] * (A[i] * c + 4 * B[i] * c2);
    }
    sx *= 6.283185307179586; sz *= 6.283185307179586; const l = 1 / Math.sqrt(1 + sx * sx + sz * sz); out.y = y; out.up = v * 6.283185307179586; out.nx = sx * l; out.ny = l; out.nz = sz * l; out.white = white || (edge < Infinity && g + rough * spot > edge); return out;
  }
  function moves(x, y, z, out = /** @type {any} */ ({})) {
    let vx = 0, vy = 0, vz = 0; if (flow) { stream.x = stream.y = 0; const s = flow(x, z, stream) || stream; vx = +s.x || 0; vz = +s.y || 0; }
    if (bed) {
      const ground = bed.at(x, z), d0 = tide - ground; if (!(d0 > 0)) { out.x = out.y = out.z = 0; return out; } const h = Math.min(y, level(x, z)) - tide; SPOT[0] = x; SPOT[1] = z; feel(true); const worn = LEFT[WORN]; let rides = 0;
      if (!(h < -d0)) for (let i = 0; i < n; i++) {
        const t = GT[i], c = cosOf(t), turn = Math.sqrt(GX[i] * GX[i] + GZ[i] * GZ[i]) || 1, k = (6.283185307179586 * GK[i]) / L[i], deep = k * d0, a = worn * GA[i]; let across, rise;
        if (deep < 20) { const d = ((h - rides) * d0) / Math.max(d0 * 0.1, d0 + rides), e = exp(k * d), far = exp(-2 * k * (d + d0)), all = 1 - exp(-2 * deep); across = (e * (1 + far)) / all; rise = (e * (1 - far)) / all; } else across = rise = exp(k * (h - rides));
        const v = a * F[i] * 6.283185307179586, u = v * across * c; vx += (u * GX[i]) / turn; vz += (u * GZ[i]) / turn; vy += v * rise * sinOf(t); rides += a * c + worn * worn * GB[i] * (2 * c * c - 1);
      }
      out.x = vx; out.y = vy; out.z = vz; return out;
    }
    const top = level(x, z) - tide, h = y - tide < top ? y - tide : top; let rides = 0;
    if (!(h < -depth)) for (let i = 0; i < n; i++) {
      // (A wave rides on those longer than itself, so its depth is measured from those: from the water at rest, a ripple on top of a swell would fly off.)
      const t = KX[i] * x + KZ[i] * z + PH[i], c = cosOf(t), k = 6.283185307179586 / L[i], deep = k * depth; let across, rise;
      if (deep < 20) { const d = ((h - rides) * depth) / Math.max(depth * 0.1, depth + rides), e = exp(k * d), far = exp(-2 * k * (d + depth)), all = 1 - exp(-2 * deep); across = (e * (1 + far)) / all; rise = (e * (1 - far)) / all; } else across = rise = exp(k * (h - rides));
      const v = A[i] * F[i] * 6.283185307179586, a = v * across * c; vx += a * DX[i]; vz += a * DZ[i]; vy += v * rise * sinOf(t); rides += A[i] * c + B[i] * (2 * c * c - 1);
    }
    out.x = vx; out.y = vy; out.z = vz; return out;
  }

  const sea = {
    /** How high the water stands at (x, z), m. `fine`: leave out the waves shorter than this (and, little by little, those up to twice that). */
    level,
    /** The heights of `many` spots in a row, the first at (x, z) and each (dx, dz) further, into the list `y`: what `level` says of each, in a quarter of the time. `fine`: as `level`'s; or the way to the next row, `[x, z]`, for a picture: then the waves that rows so far apart would show as others, longer and false, are left out. `foam`: a list that gets numbers above 0 where it is white; `deep`: one that gets what `deep` says of each. */
    line,
    /** How much water there is at (x, z) when there are no waves, m: below 0 it is land, by so much. */
    deep(x, z = 0) { return bed ? tide - bed.at(x, z) : depth; },
    /** How fast it rises there, m/s. */
    up,
    /** All there is to know of the surface at a spot, in one go: `y`, `up`, which way it faces (`nx`, `ny`, `nz`), and whether it is `white` there. */
    at,
    /** How the water at a spot goes, m/s, deep down too: round and round under the waves, and with the current. Above the surface: as at it. */
    moves,
    /** The sea along x, cut through at `z`, for whatever is seen from the side: createFloat(sea.slice()). */
    slice(z = 0) {
      const v = { x: 0, y: 0, z: 0 }, side = { level: (x) => level(x, z), flow: (x, y, out) => { moves(x, y, z, v); out.x = v.x; out.y = v.y; return out; }, gravity };
      return water ? { ...side, thick: water.density } : side;
    },
    /** `dt` seconds later. */
    step(dt) { if (!(dt >= 0 && dt < Infinity)) throw new TypeError(`fried-sea: step takes seconds (got ${dt})`); time += dt; if (changing) grow(dt); phases(); return sea; },
    /** Changes any of its options. With `seconds`, the waves come and go little by little in that time. */
    set(next = {}, seconds = 0) {
      for (const k of Object.keys(next)) if (!["waves", "white", "tide", "depth", "gravity", "sharp", "water", "flow", "coast"].includes(k)) throw new TypeError(`fried-sea: there is no ${k}; it takes waves, white, tide, depth, gravity, sharp, water, flow and coast`);
      number("seconds", seconds, 0, 1e6);
      if (next.tide !== undefined) tide = number("tide", next.tide, -1e6, 1e6);
      if (next.sharp !== undefined) sharp = number("sharp", next.sharp, 0, 1);
      if (next.white !== undefined) white = number("white", next.white, 0, 1);
      if (next.flow !== undefined) { if (next.flow !== null && typeof next.flow !== "function") throw new TypeError("fried-sea: flow is a function (x, z, out), such as fried-current's at, or null"); flow = next.flow; }
      if (next.water !== undefined) { if (next.water !== null && !(next.water.density > 0)) throw new TypeError(`fried-sea: water is a material with a density, MATERIALS["sea water"] of fried-materials (got ${JSON.stringify(next.water)})`); water = next.water; }
      const g = next.gravity === undefined ? gravity : number("gravity", next.gravity, 1e-3, 1e3), d = next.depth === undefined ? depth : number("depth", next.depth, 1e-2, Infinity);
      // (Over other ground the waves that are there run on from where they are, at another pace.)
      if (g !== gravity || d !== depth) { gravity = g; depth = d; for (let i = 0; i < n; i++) { const now = PH[i]; lay(i, L[i], WAY[i], 0); P[i] = mod1(now + F[i] * time); GOAL[i] = Math.min(GOAL[i], tallest(L[i]) / 2); A[i] = Math.min(A[i], tallest(L[i]) / 2); } }
      if (next.waves !== undefined) setWaves(next.waves, seconds);
      if (next.coast !== undefined) { const c = next.coast, two = (v) => Array.isArray(v) && Number.isFinite(v[0] + v[1]); if (c !== null && (typeof c.bed !== "function" || !two(c.from) || !two(c.to) || c.from[0] === c.to[0] || c.from[1] === c.to[1] || !(c.cells === undefined || (c.cells >= 4 && c.cells <= 1024)))) throw new TypeError("fried-sea: coast is { bed: (x, z) => how high the ground is there, from: [x, z], to: [x, z], cells: 96 }, or null"); coast = c; bed = c && createBed(c); fields.clear(); }
      if (bed || FIELD.length) survey(); if (next.waves !== undefined || next.white !== undefined || next.sharp !== undefined || next.depth !== undefined || next.gravity !== undefined) foam(); shape(); phases(); version++; return sea;
    },
    /** Seconds. It can be set: the sea of any moment, at once. */
    get time() { return time; }, set time(t) { time = number("time", t, -1e12, 1e12); phases(); },
    /** The waves as they are now, the longest first. */
    get waves() { return Array.from({ length: n }, (_, i) => ({ long: L[i], high: A[i] * 2, toward: WAY[i], at: P[i], speed: F[i] * L[i] })); },
    /** How high it goes, trough to crest, as sailors say it: the mean of the highest third. */
    get high() { let s = 0; for (let i = 0; i < n; i++) s += A[i] * A[i]; return 2 * Math.SQRT2 * Math.sqrt(s); },
    /** No spot of it ever stands further than this from the tide. (Over the shallows a wave can be twice as high as out at sea.) */
    get most() { let s = 0; for (let i = 0; i < n; i++) s += A[i] + B[i]; return bed ? 2.5 * s : s; },
    /** The coast it was given, or null. */
    get coast() { return coast; },
    get tide() { return tide; }, get depth() { return depth; }, get gravity() { return gravity; }, get sharp() { return sharp; }, get white() { return white; },
    /** kg/m³ of what it is made of; undefined if nobody said. */
    get thick() { return water ? water.density : undefined; },
    /** Whether the waves are on their way to being others. */
    get changing() { return changing; },
    /** Another number whenever anything but the time has changed. */
    get version() { return version; },
  };
  return /** @type {typeof sea} */ (sea.set({ waves: [], ...options }));
}
