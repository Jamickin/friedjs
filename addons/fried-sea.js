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
// that were measured for that wind. What isn't: waves pass through each other
// and don't wrap round an island, and no ship leaves a wake.
//
// Metres, seconds, y up. `toward` is degrees on the ground: 0 is where x grows, 90 where z grows.

const LN2 = 0.6931471805599453, G = 9.81, MOST = 32, STEEP = 0.142, PATCH = 1.5, PATCHES = 0.046, FULL = 1 / 6, GONE = 1 / 3;
const mod1 = (v) => v - Math.floor(v);
// Sine, powers and logarithms of its own: the browsers' differ in the last digit, and two players would see two seas in the end.
function exp(x) {
  if (x < -700) return 0; const n = Math.floor(x / LN2 + 0.5), r = x - n * LN2;
  let s = 1 + r * (1 + r * (1 / 2 + r * (1 / 6 + r * (1 / 24 + r * (1 / 120 + r * (1 / 720 + r * (1 / 5040 + r * (1 / 40320 + r * (1 / 362880 + r * (1 / 3628800 + r * (1 / 39916800 + r / 479001600)))))))))));
  for (let i = n; i > 0; i--) s *= 2; for (let i = n; i < 0; i++) s *= 0.5; return s;
}
function ln(x) { let n = 0; while (x > 1.5) { x /= 2; n++; } while (x < 0.75) { x *= 2; n--; } const s = (x - 1) / (x + 1), q = s * s; let t = s, sum = 0; for (let i = 1; i < 40; i += 2) { sum += t / i; t *= q; } return 2 * sum + n * LN2; }
const tanh = (x) => { if (x > 20) return 1; const e = exp(-2 * x); return (1 - e) / (1 + e); };
// The sine of t turns, for t from -1/4 to 1/4: right to seven digits.
const wave = (t) => { const q = t * t; return t * (6.283185307179586 - q * (41.341702240399755 - q * (81.60524927607504 - q * (76.70585975306136 - q * (42.05869394489765 - q * 15.094642576822984))))); };
const cosOf = (t) => { t -= Math.floor(t + 0.5); return wave(0.25 - (t < 0 ? -t : t)); };
const sinOf = (t) => { t -= Math.floor(t + 0.5); return wave(t > 0.25 ? 0.5 - t : t < -0.25 ? -0.5 - t : t); };
const hash = (n) => { let h = Math.imul(n ^ 0x5bd1e995, 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// How many radians a metre a wave has that comes by every so often, over ground `depth` down.
function turnsFor(w2, gravity, depth) { const deep = w2 / gravity; if (!(depth < 1e6)) return deep; let k = Math.max(deep, Math.sqrt(w2 / (gravity * depth))); for (let i = 0; i < 40; i++) k = (k + deep / tanh(k * depth)) / 2; return k; }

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
 * @typedef {{ long: number, high: number, toward?: number, at?: number }} Wave
 * @typedef {{ waves?: readonly Wave[], white?: number, tide?: number, depth?: number, gravity?: number, sharp?: number, water?: { density: number } | null, flow?: any }} SeaOptions
 */
/**
 * A sea. Everything in it can be changed later with `set`:
 * - `waves`: `[{ long, high, toward, at }]`: metres from crest to crest, metres from trough to crest, where it runs, and `at`, 0 to 1, how far on it is at the start (by itself: each somewhere else).
 * - `white`: how much of the sea is white with foam, 0 to 1. It lies where the waves are about to break.
 * - `tide`: how high the water stands when there are no waves (0). `depth`: metres to the ground (Infinity). `gravity`: 9.81.
 * - `sharp`: how much sharper crests are than troughs: 1 as they are, 0 for plain sines.
 * - `water`: what it is made of, a material of fried-materials, or `{ density }`. `flow(x, z, out)`: a current, `out.x` and `out.y` m/s along x and z: fried-current's `at`, seen from above.
 * @param {SeaOptions} [options]
 */
export function createSea(options = {}) {
  const f64 = () => new Float64Array(MOST), L = f64(), A = f64(), B = f64(), C2 = f64(), KX = f64(), KZ = f64(), F = f64(), P = f64(), PH = f64(), GOAL = f64(), PACE = f64(), WAY = f64(), DX = f64(), DZ = f64();
  let n = 0, time = 0, tide = 0, depth = Infinity, gravity = G, sharp = 1, white = 0, water = /** @type {any} */ (null), flow = /** @type {any} */ (null), changing = false, edge = Infinity, version = 0;
  const stream = { x: 0, y: 0 }; let rough = 0;
  // (Foam lies in patches: on some spots, a few metres wide, a wave breaks sooner than on others.)
  const dot = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
  const patch = (x, z) => { x /= PATCH; z /= PATCH; const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = dot(i, j), c = dot(i, j + 1); return rough * ((a + (dot(i + 1, j) - a) * u) * (1 - v) + (c + (dot(i + 1, j + 1) - c) * u) * v); };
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
    if (!changing) for (let i = 0; i < n; i++) if (A[i] > 0) { if (m !== i) for (const list of [L, A, B, C2, KX, KZ, F, P, GOAL, PACE, WAY, DX, DZ]) list[m] = list[i]; m++; }
    if (!changing) n = m; shape(); version++;
  }

  function level(x, z = 0, fine = 0) {
    let y = tide;
    for (let i = 0; i < n; i++) {
      let t = KX[i] * x + KZ[i] * z + PH[i]; t -= Math.floor(t + 0.5); t = 0.25 - Math.abs(t);
      const q = t * t, c = t * (6.283185307179586 - q * (41.341702240399755 - q * (81.60524927607504 - q * (76.70585975306136 - q * (42.05869394489765 - q * 15.094642576822984))))), v = A[i] * c + B[i] * (2 * c * c - 1);
      if (fine > 0 && L[i] < 2 * fine) { if (L[i] <= fine) break; y += v * (L[i] / fine - 1); } else y += v;
    }
    return y;
  }
  // The same for a row of spots, a step (dx, dz) apart. From one to the next a wave has turned by the same bit, so no sine is asked but the first two: a quarter of the time.
  function line(x, z, dx, dz, many, y, fine = 0, foam = null) {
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
    let v = 0;
    for (let i = 0; i < n; i++) {
      let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; }
      const t = KX[i] * x + KZ[i] * z + PH[i]; v += part * F[i] * sinOf(t) * (A[i] + 4 * B[i] * cosOf(t));
    }
    return v * 6.283185307179586;
  }
  function at(x, z, out = /** @type {any} */ ({}), fine = 0) {
    let y = tide, v = 0, sx = 0, sz = 0, g = 0;
    for (let i = 0; i < n; i++) {
      let part = 1; if (fine > 0) { const l = L[i]; if (l <= fine) break; if (l < 2 * fine) part = l / fine - 1; }
      const t = KX[i] * x + KZ[i] * z + PH[i], c = cosOf(t), d = part * sinOf(t) * (A[i] + 4 * B[i] * c), c2 = 2 * c * c - 1; y += part * (A[i] * c + B[i] * c2); v += F[i] * d; sx += KX[i] * d; sz += KZ[i] * d; g += part * F[i] * F[i] * (A[i] * c + 4 * B[i] * c2);
    }
    sx *= 6.283185307179586; sz *= 6.283185307179586; const l = 1 / Math.sqrt(1 + sx * sx + sz * sz); out.y = y; out.up = v * 6.283185307179586; out.nx = sx * l; out.ny = l; out.nz = sz * l; out.white = edge < Infinity && g + patch(x, z) > edge; return out;
  }
  function moves(x, y, z, out = /** @type {any} */ ({})) {
    let vx = 0, vy = 0, vz = 0; if (flow) { stream.x = stream.y = 0; const s = flow(x, z, stream) || stream; vx = +s.x || 0; vz = +s.y || 0; }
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
    /** The heights of `many` spots in a row, the first at (x, z) and each (dx, dz) further, into the list `y`: what `level` says of each, in a quarter of the time. `fine`: as `level`'s; or the way to the next row, `[x, z]`, for a picture: then the waves that rows so far apart would show as others, longer and false, are left out. `foam`: a list that gets numbers above 0 where it is white. */
    line,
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
    step(dt) { if (!(dt >= 0)) throw new TypeError(`fried-sea: step takes seconds (got ${dt})`); time += dt; if (changing) grow(dt); phases(); return sea; },
    /** Changes any of its options. With `seconds`, the waves come and go little by little in that time. */
    set(next = {}, seconds = 0) {
      for (const k of Object.keys(next)) if (!["waves", "white", "tide", "depth", "gravity", "sharp", "water", "flow"].includes(k)) throw new TypeError(`fried-sea: there is no ${k}; it takes waves, white, tide, depth, gravity, sharp, water and flow`);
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
      foam(); shape(); phases(); version++; return sea;
    },
    /** Seconds. It can be set: the sea of any moment, at once. */
    get time() { return time; }, set time(t) { time = number("time", t, -1e12, 1e12); phases(); },
    /** The waves as they are now, the longest first. */
    get waves() { return Array.from({ length: n }, (_, i) => ({ long: L[i], high: A[i] * 2, toward: WAY[i], at: P[i], speed: F[i] * L[i] })); },
    /** How high it goes, trough to crest, as sailors say it: the mean of the highest third. */
    get high() { let s = 0; for (let i = 0; i < n; i++) s += A[i] * A[i]; return 2 * Math.SQRT2 * Math.sqrt(s); },
    /** No spot of it ever stands further than this from the tide. */
    get most() { let s = 0; for (let i = 0; i < n; i++) s += A[i] + B[i]; return s; },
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
