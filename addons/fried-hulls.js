// fried-hulls.js -- optional addon: things made of parts, in three dimensions: they float, heel, flood, break where they are hit, and sink.
//
// Ships first of all, and rafts, wharves, walls and the pieces of all of them.
// Rules only: no picture, no clock, no Math.random. Runs in Node, and the same
// calls give the same battle in any browser.
//
//   import { createHulls } from "./fried-hulls.js";
//   import { readShip } from "./fried-shipyard.js";          // a ship from a list of parts
//   const hulls = createHulls({ sea, ground: -18 });         // the sea is fried-sea's, and it is the game that steps it
//   const ship = hulls.launch(readShip(list), { x: 0, z: 0, toward: 30 });
//   sea.step(1 / 60); hulls.step();                          // in every step of the game
//   hulls.blast(x, y, z, { powder: 45 });                    // kg
//   if (ship.inside > 50000) cry("She's going down!");       // kg of water in her
//
// fried-hulls-mesh.js draws them, fried-shot.js has the balls that hit them.
//
// How it works. A BODY is what moves as one: a whole ship of two hundred parts
// is one, until something breaks. It is made of PARTS, boxes at any angle, and
// they hold to each other by SEAMS that are worth so many joules. A blow wears
// the part it meets and the seams about it. A seam that is nearly worn through
// holds no longer stiffly but like a hinge: a mast that is shot through goes
// over the side before it parts, and a ship that breaks her back folds first.
// What hangs together by nothing any more is a body of its own.
//
// The sea sees a body as a few dozen lumps, each with so much stuff in it and
// such faces. A hull's hollow is cut into cells: each pushes up by as much of
// it as lies under the waves, less the water that is in it. Water comes in
// wherever the skin is gone, by its depth, and finds its level in each room
// however she lies. Nobody tells her to heel, trim or capsize.
//
// A blast goes outwards at its own speed, and no step has to do more than
// `batch` parts of it, so the worst step of a battle stays a short one.
//
// Metres, seconds, kilograms; y up. Quaternions are x, y, z, w.

import { MATERIALS } from "./fried-materials.js";

/**
 * What ships are like when nothing is said. Those marked tuned have no source: they were set so that whole ships carry any sea and shot ones sink in the time real ones did.
 * leak: how much of the water that could come through a hole does; powder: J in a kilogram of black powder; work: how much of that breaks things (tuned); gas: N·s a kilogram gives (tuned);
 * damp: how much of the water it can hold is in a ship's timber (tuned); splinter: m, wood that is beaten to bits tears open three faces in each such length (tuned); give: m, how far a seam stretches before it parts (tuned).
 */
export const HULLS = Object.freeze({ leak: 0.6, powder: 3e6, work: 0.25, gas: 1500, damp: 0.05, splinter: 0.0052, give: 0.1, gravity: 9.81, sea: 1025 });
/**
 * How it feels. All of them can be set at any time with `hulls.set`. `real` is as life is, `arcade` as in a film.
 * haste: how many times faster water runs; tough: how many times more everything bears; fling: how much further a blast throws; hinge: a seam holds like a hinge once this much of it is left (0: it snaps); ram: how much a bump damages.
 */
export const FEELS = Object.freeze({ real: Object.freeze({ haste: 1, tough: 1, fling: 1, hinge: 0.3, ram: 1 }), arcade: Object.freeze({ haste: 20, tough: 0.6, fling: 1.8, hinge: 0.3, ram: 1.5 }) });

const LUMP = 14, CON = 14, LIGHT = 1, THIN = 2, DRIFTS = 4, FIXED = 8, SHEET = 16, INSIDE = 32;
/** What the sums need to know of a stuff in fried-materials: `heavy` (kg/m³, a little damp), `stops` (J for a m³ of shot hole), `smash` (J to beat a m³ of it to bits; Infinity for what only gets knocked loose), `tough`, `bends` (Pa), `grip`. */
export function matter(name, table = null) {
  const m = table && table.get ? table.get(name) : (table || MATERIALS)[name]; if (!m) throw new TypeError(`fried-hulls: there is no stuff called ${JSON.stringify(name)} in the table of materials`);
  const wood = m.kind === "wood", heavy = m.density + (m.soaked > m.density ? HULLS.damp * (m.soaked - m.density) : 0); return { name, heavy, stops: m.stops || 0, smash: wood ? (3 * m.tough) / HULLS.splinter : m.kind === "stone" ? m.strong || Infinity : Infinity, tough: m.tough || 1, bends: m.strong || 0, grip: m.grip ?? 0.5, cloth: name === "canvas" || m.like === "canvas" };
}
// Sine and cosine of degrees out of plus and times: Math.sin isn't the same to the last digit in every browser.
function turnOf(degrees) { const a = (degrees * 3.141592653589793) / 360, q = Math.round(a / 1.5707963267948966), x = a - q * 1.5707963267948966, z = x * x, k = ((q % 4) + 4) % 4, s = x * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 - z / 39916800))))), c = 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z / 479001600))))); return k === 0 ? [s, c] : k === 1 ? [c, -s] : k === 2 ? [-s, -c] : [-c, s]; }
const cubeRoot = (v) => { let x = v > 1 ? v / 3 + 1 : 1; for (let i = 0; i < 24; i++) x -= (x * x * x - v) / (3 * x * x); return x; };
const abs = (v) => (v < 0 ? -v : v), unit01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * @param {{ sea?: any, ground?: number | ((x: number, z: number) => number) | null, step?: number, rounds?: number, most?: number, batch?: number, seed?: number, stuff?: any, bodies?: number, parts?: number, feel?: any }} [options]
 * sea: fried-sea's, or null for dry land. ground: how high the ground or the sea bed is, m: a number or a function. step: seconds (1/60). rounds: how often what touches is settled in a step (6).
 * most: no more loose pieces than this at once (70): first goes what lies on the bottom, then the smallest and oldest. batch: no more parts of a blast than this in one step (48).
 * stuff: a game's own table of materials. bodies, parts: room for so many (160, 4096). feel: FEELS.real, FEELS.arcade or any of their settings.
 */
export function createHulls({ sea = null, ground = null, step: dt = 1 / 60, rounds = 6, most = 70, batch = 48, seed = 1, stuff = null, bodies: MB = 160, parts: MP = 4096, feel = null } = {}) {
  if (sea && (typeof sea.at !== "function" || typeof sea.moves !== "function")) throw new TypeError("createHulls: sea is what createSea() of fried-sea.js gives, or null"); if (!(dt > 0 && dt <= 0.1)) throw new RangeError(`createHulls: step is ${dt}; it is how many seconds one step covers, 0.1 at most: 1 / 60`);
  if (!(rounds >= 1 && rounds <= 100 && batch >= 1)) throw new RangeError(`createHulls: rounds is ${rounds} and batch ${batch}; each is a number from 1 up, normally 6 and 48`);
  if (ground !== null && typeof ground !== "function" && !Number.isFinite(ground)) throw new TypeError("createHulls: ground is a height in metres, or a function (x, z) that gives one"); if (!(most >= 1 && MB >= 4 && MP >= 8 && MB <= 2048)) throw new RangeError("createHulls: most is 1 or more, bodies 4 to 2048, parts 8 or more");
  const f64 = (n) => new Float64Array(n), i32 = (n) => new Int32Array(n), G = sea ? sea.gravity : HULLS.gravity, THICK = (sea && sea.thick) || HULLS.sea, rules = { ...FEELS.real }, MK = MP * 8, MC = 1600, hilly = typeof ground === "function";
  // Bodies. `rest` of a part is its place in the frame it was built in, and `cm` of a body the middle of its weight in that same frame.
  const on = new Uint8Array(MB), held = new Uint8Array(MB), asleep = new Uint8Array(MB), pos = f64(MB * 3), quat = f64(MB * 4), was = f64(MB * 3), before = f64(MB * 4), vel = f64(MB * 3), spin = f64(MB * 3), rot = f64(MB * 9), im = f64(MB), ii = f64(MB * 9), iw = f64(MB * 9), cm = f64(MB * 3), calm = f64(MB), airy = f64(MB), wet = f64(MB), glide = f64(MB).fill(1), ship = i32(MB).fill(-1), clan = i32(MB), born = i32(MB), low = f64(MB * 3), high = f64(MB * 3), wbox = f64(MB * 6), laid = i32(MB).fill(-1), moved = i32(MB), torn = new Uint8Array(MB), grounded = i32(MB).fill(-99), apart = new Uint8Array(MB * MB);
  /** @type {number[][]} */ const parts = Array.from({ length: MB }, () => []); /** @type {Float64Array[]} */ const lumps = Array.from({ length: MB }, () => f64(0));
  const used = new Uint8Array(MP), flags = new Uint8Array(MP), serial = i32(MP), of = i32(MP), mark = i32(MP), slot = i32(MP), wallAt = i32(MP), rest = f64(MP * 3), axes = f64(MP * 9), half = f64(MP * 3), corners = f64(MP * 24), lazy = f64(MP * 6), mass = f64(MP), bulk = f64(MP), hp = f64(MP), lean = f64(MP), color = i32(MP), at = f64(MP * 3), ax = f64(MP * 9), box = f64(MP * 6), /** @type {any[]} */ made = new Array(MP).fill(null), first = i32(MP).fill(-1), seen = i32(MP);
  // Seams, each in two chains: of all those of its one part and of all those of its other.
  const KA = i32(MK), KB = i32(MK), NA = i32(MK), NB = i32(MK), left = f64(MK), whole = f64(MK), kx = f64(MK), ky = f64(MK), kz = f64(MK), marked = i32(MK);
  const freeParts = [], freeSeams = []; for (let i = MP - 1; i >= 0; i--) freeParts.push(i); for (let i = MK - 1; i >= 0; i--) freeSeams.push(i);
  /** @type {any[]} */ const ships = [], events = [], blasts = [], ties = [], bumps = []; let tick = 0, time = 0, count = 0, stamp = 0, serials = 0, changed = 0, clipped = 0, pairs = 0, dice = seed >>> 0 || 1;
  const roll = () => { dice ^= dice << 13; dice >>>= 0; dice ^= dice >>> 17; dice ^= dice << 5; dice >>>= 0; return dice / 4294967296; }, tell = (e) => { if (events.length >= 400) events.shift(); events.push(e); }, stuffOf = new Map(), known = (name) => { if (!stuffOf.has(name)) stuffOf.set(name, matter(name, stuff)); return stuffOf.get(name); };

  // ---- parts and seams
  function newPart(p, m) {
    const i = freeParts.pop(); if (i === undefined) return -1; used[i] = 1; serial[i] = ++serials; made[i] = m; first[i] = -1; slot[i] = p.slot ?? -1; wallAt[i] = p.wall ?? -1; mark[i] = p.mark ?? -1; color[i] = p.color ?? -1; lean[i] = p.lean ?? -2; hp[i] = p.hp ?? 1; flags[i] = (p.light ? LIGHT : 0) | (p.thin ? THIN : 0) | (p.drifts ? DRIFTS : 0) | (p.fixed ? FIXED : 0) | (p.sheet ? SHEET : 0);
    const q = i * 3, j = i * 9, A = p.axes || ONE, H = p.half; for (let a = 0; a < 3; a++) { rest[q + a] = p.at[a]; half[q + a] = H[a]; } for (let a = 0; a < 9; a++) axes[j + a] = A[a]; const room = H[0] * H[1] * H[2] * 8 * (p.fill || 1); mass[i] = p.mass || room * m.heavy; bulk[i] = p.bulk || (p.mass ? p.mass / m.heavy : room);
    if (p.corners) for (let a = 0; a < 24; a++) corners[i * 24 + a] = p.corners[a]; else for (let c = 0; c < 8; c++) { const e = c < 4 ? 1 : -1, s = c % 4 === 1 || c % 4 === 2 ? 1 : -1, t = c % 4 > 1 ? 1 : -1; for (let a = 0; a < 3; a++) corners[i * 24 + c * 3 + a] = p.at[a] + A[a] * H[0] * s + A[3 + a] * H[1] * t + A[6 + a] * H[2] * e; }
    const w = mass[i] / 3, I0 = w * (H[1] * H[1] + H[2] * H[2]), I1 = w * (H[0] * H[0] + H[2] * H[2]), I2 = w * (H[0] * H[0] + H[1] * H[1]); let k = i * 6; for (const [r, c] of SIX) lazy[k++] = I0 * A[r] * A[c] + I1 * A[3 + r] * A[3 + c] + I2 * A[6 + r] * A[6 + c]; return i;
  }
  function connect(a, b, strong, x, y, z) { const k = freeSeams.pop(); if (k === undefined) return -1; KA[k] = a; KB[k] = b; left[k] = whole[k] = strong; kx[k] = x; ky[k] = y; kz[k] = z; NA[k] = first[a]; first[a] = k; NB[k] = first[b]; first[b] = k; return k; }
  const after = (k, p) => (KA[k] === p ? NA[k] : NB[k]), other = (k, p) => (KA[k] === p ? KB[k] : KA[k]);
  function unchain(k, p) { const next = after(k, p); if (first[p] === k) { first[p] = next; return; } for (let q = first[p]; q >= 0; q = after(q, p)) if (after(q, p) === k) { if (KA[q] === p) NA[q] = next; else NB[q] = next; return; } }
  function cut(k) { unchain(k, KA[k]); unchain(k, KB[k]); KA[k] = KB[k] = -1; left[k] = 0; freeSeams.push(k); }
  const stiff = (k) => left[k] > rules.hinge * whole[k];
  function wear(k, J) { const held_ = stiff(k); left[k] -= J / rules.tough; const b = of[KA[k]]; if (left[k] <= 0) { cut(k); torn[b] = 1; } else if (held_ && !stiff(k)) torn[b] = 1; }
  function lose(p) { while (first[p] >= 0) cut(first[p]); used[p] = 0; made[p] = null; freeParts.push(p); }

  // ---- bodies
  function newBody(family) { for (let b = 0; b < MB; b++) if (!on[b]) { on[b] = 1; count++; parts[b].length = 0; born[b] = tick; calm[b] = 0; asleep[b] = 0; held[b] = 0; ship[b] = -1; wet[b] = 0; glide[b] = 1; torn[b] = 0; grounded[b] = -99; clan[b] = family; for (let c = 0; c < MB; c++) apart[b * MB + c] = apart[c * MB + b] = on[c] && clan[c] === family && family !== 0 ? 0 : 1; for (let a = 0; a < 3; a++) vel[b * 3 + a] = spin[b * 3 + a] = 0; return b; } return -1; }
  // (Her rooms and her `hull` go by bodies: a ship that had some of this one has to look again, or she would take the next body that gets its number for herself.)
  function drop(b) { const S = on[b] && ship[b] >= 0 ? ships[ship[b]] : null; stir(b); for (const p of parts[b]) lose(p); parts[b].length = 0; if (on[b]) { on[b] = 0; count--; } torn[b] = 0; changed++; if (S && (S.hull === b || S.own.includes(b))) frame(S); }
  // Its weight, its middle and how hard it is to turn, out of its parts; and the lumps that the sea sees.
  function weigh(b) {
    const L = parts[b]; let m = 0, x = 0, y = 0, z = 0, fixed = false; for (const p of L) { const q = mass[p]; m += q; x += q * rest[p * 3]; y += q * rest[p * 3 + 1]; z += q * rest[p * 3 + 2]; if (flags[p] & FIXED) fixed = true; } x /= m; y /= m; z /= m;
    let a = 0, c = 0, d = 0, e = 0, f = 0, g = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const p of L) {
      const q = mass[p], dx = rest[p * 3] - x, dy = rest[p * 3 + 1] - y, dz = rest[p * 3 + 2] - z, k = p * 6; a += q * (dy * dy + dz * dz) + lazy[k]; c += q * (dx * dx + dz * dz) + lazy[k + 1]; d += q * (dx * dx + dy * dy) + lazy[k + 2]; e += lazy[k + 3] - q * dx * dy; f += lazy[k + 4] - q * dx * dz; g += lazy[k + 5] - q * dy * dz;
      for (let i = p * 24, n = i + 24; i < n; i += 3) { const u = corners[i], v = corners[i + 1], w = corners[i + 2]; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (w < z0) z0 = w; if (w > z1) z1 = w; }
    }
    const A = c * d - g * g, B = f * g - e * d, C = e * g - c * f, D = 1 / (a * A + e * B + f * C), o = b * 9; ii[o] = A * D; ii[o + 1] = ii[o + 3] = B * D; ii[o + 2] = ii[o + 6] = C * D; ii[o + 4] = (a * d - f * f) * D; ii[o + 5] = ii[o + 7] = (e * f - a * g) * D; ii[o + 8] = (a * c - e * e) * D;
    const i = b * 3; held[b] = fixed ? 1 : 0; im[b] = fixed ? 0 : 1 / m; cm[i] = x; cm[i + 1] = y; cm[i + 2] = z; low[i] = x0; low[i + 1] = y0; low[i + 2] = z0; high[i] = x1; high[i + 1] = y1; high[i + 2] = z1; lump(b);
  }
  // What the sea sees of a body: pieces of one or a few parts, each with its middle, how far it goes each way, how much water it pushes away and the faces it turns to each side.
  const sums = new Map();
  function lump(b) {
    const L = parts[b]; let all_ = 0; for (const p of L) { const q = p * 3; all_ += half[q] * half[q + 1] + half[q + 1] * half[q + 2] + half[q] * half[q + 2]; } airy[b] = 1.6 * all_; if (held[b] || !sea) { lumps[b] = f64(0); return; }
    if (L.length <= 6) {
      const out = []; for (const p of L) { const q = p * 3, j = p * 9, h = [half[q], half[q + 1], half[q + 2]], far = Math.max(h[0], h[1], h[2]), n = h.map((v) => (v > 0.12 && v > far * 0.45 && !(h[0] === h[1] && h[1] === h[2] && v < 0.3) ? 2 : 1)), all = n[0] * n[1] * n[2], F = [0, 1, 2].map((e) => [0, 1, 2].reduce((s, k) => s + abs(axes[j + k * 3 + e]) * h[(k + 1) % 3] * h[(k + 2) % 3] * 4, 0));
        for (let u = 0; u < n[0]; u++) for (let v = 0; v < n[1]; v++) for (let w = 0; w < n[2]; w++) { const s = [n[0] > 1 ? u - 0.5 : 0, n[1] > 1 ? v - 0.5 : 0, n[2] > 1 ? w - 0.5 : 0].map((k, c) => k * h[c]), g = h.map((k, c) => k / n[c]); for (let c = 0; c < 3; c++) out.push(rest[q + c] + axes[j + c] * s[0] + axes[j + 3 + c] * s[1] + axes[j + 6 + c] * s[2]); for (let c = 0; c < 3; c++) out.push(Math.max(0.01, abs(axes[j + c]) * g[0] + abs(axes[j + 3 + c]) * g[1] + abs(axes[j + 6 + c]) * g[2])); out.push(bulk[p] / all, F[0] / all, F[1] / all, F[2] / all, -1, 0, 0, 0); } }
      lumps[b] = heaved(b, Float64Array.from(out)); return;
    }
    const S = ship[b] >= 0 ? ships[ship[b]] : null, n = S ? S.plan.sections : 1, L0 = S ? S.plan.from : 0, pace = S ? S.plan.long / n : 2; sums.clear();
    for (const p of L) {
      if (flags[p] & INSIDE) continue; const q = p * 3, j = p * 9, x = rest[q], y = rest[q + 1], z = rest[q + 2], i = Math.floor((x - L0) / pace), key = (i + 64) * 4096 + (Math.floor(y / 0.9) + 64) * 4 + (abs(z) < 0.2 ? 0 : z > 0 ? 1 : 2); let s = sums.get(key); if (!s) { s = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, i < 0 ? 0 : i >= n ? n - 1 : i, 0]; sums.set(key, s); }
      // (Of planking only the broad side meets the water: its edges lie against the next plank.)
      const v = bulk[p]; s[11] += v; for (let e = 0; e < 3; e++) { const c = rest[q + e], r = abs(axes[j + e]) * half[q] + abs(axes[j + 3 + e]) * half[q + 1] + abs(axes[j + 6 + e]) * half[q + 2]; s[e] += v * c; s[3 + e] += v * (c * c + (r * r) / 3); for (let k = flags[p] & SHEET ? 2 : 0; k < 3; k++) s[7 + e] += abs(axes[j + k * 3 + e]) * half[q + ((k + 1) % 3)] * half[q + ((k + 2) % 3)] * 4; }
    }
    const out = f64(sums.size * LUMP); let o = 0; for (const s of sums.values()) { const v = s[11]; for (let e = 0; e < 3; e++) { const c = s[e] / v; out[o + e] = c; out[o + 3 + e] = Math.max(0.02, Math.sqrt(3 * Math.max(0, s[3 + e] / v - c * c))); out[o + 7 + e] = s[7 + e]; } out[o + 6] = v; out[o + 10] = S ? s[10] : -1; o += LUMP; } lumps[b] = heaved(b, out);
  }
  // How easily each lump of it is moved along x, y and z by a push right there: at the end of a light spar much more easily than all of it.
  function heaved(b, L) { const i = b * 3, o = b * 9, m = im[b]; for (let k = 0; k < L.length; k += LUMP) { const x = L[k] - cm[i], y = L[k + 1] - cm[i + 1], z = L[k + 2] - cm[i + 2]; L[k + 11] = m + z * z * ii[o + 4] - 2 * y * z * ii[o + 5] + y * y * ii[o + 8]; L[k + 12] = m + z * z * ii[o] - 2 * x * z * ii[o + 2] + x * x * ii[o + 8]; L[k + 13] = m + y * y * ii[o] - 2 * x * y * ii[o + 1] + x * x * ii[o + 4]; } return L; }
  const T9 = f64(9);
  // Which way it is turned, how hard it is to turn that way, and the box round all of it.
  function place(b) {
    const q = b * 4, x = quat[q], y = quat[q + 1], z = quat[q + 2], w = quat[q + 3], o = b * 9, R = rot, r0 = (R[o] = 1 - 2 * (y * y + z * z)), r1 = (R[o + 1] = 2 * (x * y - w * z)), r2 = (R[o + 2] = 2 * (x * z + w * y)), r3 = (R[o + 3] = 2 * (x * y + w * z)), r4 = (R[o + 4] = 1 - 2 * (x * x + z * z)), r5 = (R[o + 5] = 2 * (y * z - w * x)), r6 = (R[o + 6] = 2 * (x * z - w * y)), r7 = (R[o + 7] = 2 * (y * z + w * x)), r8 = (R[o + 8] = 1 - 2 * (x * x + y * y));
    const i = b * 3, hx = (high[i] - low[i]) / 2, hy = (high[i + 1] - low[i + 1]) / 2, hz = (high[i + 2] - low[i + 2]) / 2, cx = low[i] + hx - cm[i], cy = low[i + 1] + hy - cm[i + 1], cz = low[i + 2] + hz - cm[i + 2], X = pos[i] + r0 * cx + r1 * cy + r2 * cz, Y = pos[i + 1] + r3 * cx + r4 * cy + r5 * cz, Z = pos[i + 2] + r6 * cx + r7 * cy + r8 * cz, ex = abs(r0) * hx + abs(r1) * hy + abs(r2) * hz, ey = abs(r3) * hx + abs(r4) * hy + abs(r5) * hz, ez = abs(r6) * hx + abs(r7) * hy + abs(r8) * hz, l = b * 6;
    wbox[l] = X - ex; wbox[l + 1] = Y - ey; wbox[l + 2] = Z - ez; wbox[l + 3] = X + ex; wbox[l + 4] = Y + ey; wbox[l + 5] = Z + ez; moved[b]++;
    if (held[b]) { for (let k = 0; k < 9; k++) iw[o + k] = 0; return; } const t = T9, I = ii; for (let r = 0; r < 9; r += 3) { const a = R[o + r], c = R[o + r + 1], d = R[o + r + 2]; t[r] = a * I[o] + c * I[o + 3] + d * I[o + 6]; t[r + 1] = a * I[o + 1] + c * I[o + 4] + d * I[o + 7]; t[r + 2] = a * I[o + 2] + c * I[o + 5] + d * I[o + 8]; }
    for (let r = 0; r < 9; r += 3) { iw[o + r] = t[r] * r0 + t[r + 1] * r1 + t[r + 2] * r2; iw[o + r + 1] = t[r] * r3 + t[r + 1] * r4 + t[r + 2] * r5; iw[o + r + 2] = t[r] * r6 + t[r + 1] * r7 + t[r + 2] * r8; }
  }
  // Where each of its parts is, and the box round each. Only for those who ask: a whole ship far from any other needs none of it to sail.
  function spread(b) {
    if (laid[b] === moved[b]) return; laid[b] = moved[b]; const o = b * 9, R = rot, px = pos[b * 3], py = pos[b * 3 + 1], pz = pos[b * 3 + 2], cx = cm[b * 3], cy = cm[b * 3 + 1], cz = cm[b * 3 + 2], r0 = R[o], r1 = R[o + 1], r2 = R[o + 2], r3 = R[o + 3], r4 = R[o + 4], r5 = R[o + 5], r6 = R[o + 6], r7 = R[o + 7], r8 = R[o + 8], L = parts[b];
    for (let n = 0; n < L.length; n++) {
      const p = L[n], i = p * 3, j = p * 9, l = p * 6, x = rest[i] - cx, y = rest[i + 1] - cy, z = rest[i + 2] - cz, X = px + r0 * x + r1 * y + r2 * z, Y = py + r3 * x + r4 * y + r5 * z, Z = pz + r6 * x + r7 * y + r8 * z; at[i] = X; at[i + 1] = Y; at[i + 2] = Z; let ex = 0, ey = 0, ez = 0;
      for (let k = 0; k < 3; k++) { const e = j + k * 3, u = axes[e], v = axes[e + 1], w = axes[e + 2], h = half[i + k], a = r0 * u + r1 * v + r2 * w, c = r3 * u + r4 * v + r5 * w, d = r6 * u + r7 * v + r8 * w; ax[e] = a; ax[e + 1] = c; ax[e + 2] = d; ex += abs(a) * h; ey += abs(c) * h; ez += abs(d) * h; }
      box[l] = X - ex; box[l + 1] = Y - ey; box[l + 2] = Z - ez; box[l + 3] = X + ex; box[l + 4] = Y + ey; box[l + 5] = Z + ez;
    }
  }
  const wake = (b) => { calm[b] = 0; asleep[b] = 0; }, fast = (b) => held[b] | asleep[b];
  // What sleeps against something that breaks or goes wakes up, or it would stay hanging in the air.
  function stir(b) { const l = b * 6; for (let c = 0; c < MB; c++) { const o = c * 6; if (asleep[c] && wbox[o] < wbox[l + 3] + 0.1 && wbox[o + 3] > wbox[l] - 0.1 && wbox[o + 1] < wbox[l + 4] + 0.1 && wbox[o + 4] > wbox[l + 1] - 0.1 && wbox[o + 2] < wbox[l + 5] + 0.1 && wbox[o + 5] > wbox[l + 2] - 0.1) wake(c); } }
  // A push in N·s at a place `r` from its middle.
  function push(b, rx, ry, rz, jx, jy, jz) { const i = b * 3, o = b * 9, m = im[b], tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx; vel[i] += jx * m; vel[i + 1] += jy * m; vel[i + 2] += jz * m; spin[i] += iw[o] * tx + iw[o + 1] * ty + iw[o + 2] * tz; spin[i + 1] += iw[o + 3] * tx + iw[o + 4] * ty + iw[o + 5] * tz; spin[i + 2] += iw[o + 6] * tx + iw[o + 7] * ty + iw[o + 8] * tz; }
  // A place in the frame a body was built in, in the world, and the other way.
  const spotOf = (b, x, y, z, out) => { const o = b * 9, i = b * 3; x -= cm[i]; y -= cm[i + 1]; z -= cm[i + 2]; out.x = pos[i] + rot[o] * x + rot[o + 1] * y + rot[o + 2] * z; out.y = pos[i + 1] + rot[o + 3] * x + rot[o + 4] * y + rot[o + 5] * z; out.z = pos[i + 2] + rot[o + 6] * x + rot[o + 7] * y + rot[o + 8] * z; return out; };
  const backOf = (b, x, y, z, out) => { const o = b * 9, i = b * 3; x -= pos[i]; y -= pos[i + 1]; z -= pos[i + 2]; out.x = cm[i] + rot[o] * x + rot[o + 3] * y + rot[o + 6] * z; out.y = cm[i + 1] + rot[o + 1] * x + rot[o + 4] * y + rot[o + 7] * z; out.z = cm[i + 2] + rot[o + 2] * x + rot[o + 5] * y + rot[o + 8] * z; return out; };
  const spot = { x: 0, y: 0, z: 0 }, here = { x: 0, y: 0, z: 0 };

  /** One loose thing: `{ stuff, at, half, axes, mass, bulk, v, w, color, mark }`. -> its body, or -1 when there is no room. */
  function add(p, family = 0) {
    if (count >= MB - 2) return -1; const m = p.matter || known(p.stuff), b = newBody(family); if (b < 0) return -1; const A = p.axes || ONE, i = newPart({ ...p, at: [0, 0, 0], axes: ONE, corners: null }, m); if (i < 0) { on[b] = 0; count--; return -1; } of[i] = b; parts[b].push(i); weigh(b);
    for (let a = 0; a < 3; a++) { pos[b * 3 + a] = p.at[a]; vel[b * 3 + a] = p.v ? p.v[a] : 0; spin[b * 3 + a] = p.w ? p.w[a] : 0; } facing(A, b * 4); place(b); remember(b); return b;
  }
  // The turn that lays x, y and z along these three ways.
  function facing(A, q) { const a = A[0], b = A[4], c = A[8], t = a + b + c; let x, y, z, w; if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (A[5] - A[7]) / s; y = (A[6] - A[2]) / s; z = (A[1] - A[3]) / s; } else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; w = (A[5] - A[7]) / s; x = s / 4; y = (A[3] + A[1]) / s; z = (A[6] + A[2]) / s; } else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; w = (A[6] - A[2]) / s; x = (A[3] + A[1]) / s; y = s / 4; z = (A[7] + A[5]) / s; } else { const s = Math.sqrt(1 + c - a - b) * 2; w = (A[1] - A[3]) / s; x = (A[6] + A[2]) / s; y = (A[7] + A[5]) / s; z = s / 4; } quat[q] = x; quat[q + 1] = y; quat[q + 2] = z; quat[q + 3] = w; }
  function remember(b) { for (let a = 0; a < 3; a++) was[b * 3 + a] = pos[b * 3 + a]; for (let a = 0; a < 4; a++) before[b * 4 + a] = quat[b * 4 + a]; }

  /**
   * A ship (or a raft, or a wharf) from a plan of fried-shipyard: her middle over (x, z), her bow `toward` degrees on the ground (0 along x, 90 along z). She is laid on the water as deep as she floats; a list with `fixed` parts stands where its own y = 0 is at `y`.
   * @param {any} plan
   */
  function launch(plan, { x = 0, y = 0, z = 0, toward = 0, v = null } = {}) {
    if (!plan || !plan.parts || !plan.bonds) throw new TypeError("launch: it takes a plan, readShip(list) of fried-shipyard.js"); if (freeParts.length < plan.parts.length || count >= MB - 1) return null;
    const b = newBody(ships.length + 1), id = Int32Array.from(plan.parts, (p) => { const i = newPart(p, p.matter); of[i] = b; parts[b].push(i); return i; }), [s, c] = turnOf(-toward); for (const h of plan.holds) flags[id[h[0]]] |= INSIDE;
    const S = { id: ships.length, name: plan.name, plan, part: id, sign: Int32Array.from(id, (i) => serial[i]), seam: Int32Array.from(plan.bonds, (k) => connect(id[k.a], id[k.b], k.strong, k.at[0], k.at[1], k.at[2])), cells: plan.cells.map((e) => ({ x: e.at[0], y: e.at[1], z: e.at[2], hx: e.half[0], hy: e.half[1], hz: e.half[2], size: e.size, section: e.section, room: e.size, water: 0, body: b, X: 0, Y: 0, Z: 0, r: 1, sub: 0 })), /** @type {any[]} */ rooms: [], /** @type {any[]} */ passes: [], hull: b, inside: 0, strain: 0, load: f64(plan.sections), heavy: f64(plan.sections), /** @type {any[]} */ holes: [], own: i32(plan.sections).fill(-1), sleek: plan.sleek, sail: 1 };
    ship[b] = S.id; ships.push(S); weigh(b); const i = b * 3; quat[b * 4 + 1] = s; quat[b * 4 + 3] = c; quat[b * 4] = quat[b * 4 + 2] = 0; pos[i] = x; pos[i + 1] = held[b] ? y + cm[i + 1] : cm[i + 1] - plan.floats + y + (sea ? sea.level(x, z, 4) : 0); pos[i + 2] = z; if (v) for (let a = 0; a < 3; a++) vel[i + a] = v[a]; else if (sea && !held[b]) { sea.moves(x, pos[i + 1], z, flow); vel[i] = flow.x; vel[i + 1] = flow.y; vel[i + 2] = flow.z; } place(b); remember(b); frame(S);
    for (const r of plan.ropes) tie(nearest(S, r.from), r.from, nearest(S, r.to), r.to, r); return S;
  }
  const nearest = (S, q) => { let best = -1, far = Infinity; for (const p of S.part) { const d = (rest[p * 3] - q[0]) ** 2 + (rest[p * 3 + 1] - q[1]) ** 2 + (rest[p * 3 + 2] - q[2]) ** 2; if (d < far) { far = d; best = p; } } return best; };
  const there = (S, k) => { const p = S.part[k]; return p >= 0 && used[p] && serial[p] === S.sign[k] ? p : -1; };

  // Which body has which stretch of her now, the rooms that makes, and every place where the sea can come in.
  function frame(S) {
    const { plan, cells } = S, n = plan.sections, own = S.own; changed++; S.heavy.fill(0); if (!cells.length) { const many = new Map(); let top = 0; S.hull = -1; for (let k = 0; k < S.part.length; k++) { const p = there(S, k); if (p < 0) continue; const m = (many.get(of[p]) || 0) + mass[p]; many.set(of[p], m); if (m > top) { top = m; S.hull = of[p]; } } return; }
    // A stretch belongs to the body that has most of its skin, and at least a third: a few planks by themselves hold no air.
    const tally = Array.from({ length: n }, () => new Map()), all = i32(n); for (const q of plan.skin) { all[q.section]++; const p = there(S, q.part); if (p >= 0) tally[q.section].set(of[p], (tally[q.section].get(of[p]) || 0) + 1); } for (let s = 0; s < n; s++) { let b = -1, top = 0; for (const [k, v] of tally[s]) if (v > top) { top = v; b = k; } own[s] = top * 3 >= all[s] && top ? b : -1; if (own[s] >= 0 && ship[own[s]] < 0) ship[own[s]] = S.id; }
    for (const c of cells) { c.body = own[c.section]; c.room = c.size; if (c.body < 0) c.water = 0; } for (const [i, k, v] of plan.holds) { const p = there(S, i), c = cells[k]; if (p >= 0 && of[p] === c.body && flags[p] & INSIDE) c.room = Math.max(c.size * 0.1, c.room - v); else if (p >= 0 && flags[p] & INSIDE) { flags[p] &= ~INSIDE; lump(of[p]); } }
    const shut = new Uint8Array(n + 1); for (const w of plan.walls) { const p = there(S, w.part); if (p >= 0 && own[w.ring] >= 0 && of[p] === own[w.ring]) shut[w.ring] = 1; }
    const past = S.rooms; S.rooms = []; S.passes = []; const has = new Uint8Array(n); for (const c of cells) has[c.section] = 1;
    for (let s = 0; s < n; s++) {
      const b = own[s]; if (b < 0 || !has[s]) continue; let e = s; while (e + 1 < n && own[e + 1] === b && has[e + 1] && !shut[e + 1]) e++;
      const R = { body: b, from: s, to: e, cells: cells.filter((c) => c.section >= s && c.section <= e), /** @type {any[]} */ holes: [], water: 0, room: 0, level: -1e9 }; for (const c of R.cells) { R.water += c.water; R.room += c.room; } R.water = Math.min(R.water, R.room); for (const q of past) if (q.body === b && q.from <= e && q.to >= s && q.level > R.level) R.level = q.level;
      plan.skin.forEach((q, k) => { if (q.section < s || q.section > e) return; const p = there(S, q.part); if (p < 0 || of[p] !== b) R.holes.push({ x: q.at[0], y: q.at[1], z: q.at[2], area: q.area }); else for (const h of S.holes) if (h.slot === k) R.holes.push(h); });
      for (const [r, t] of [[s, s - 1], [e + 1, e + 1]]) if (t >= 0 && t < n && has[t] && own[t] !== b) { const o = plan.rings[r]; if (!shut[r] && o.area > 0) R.holes.push({ x: o.x, y: o.y, z: 0, area: o.area * 0.7 }); } for (const h of plan.hatches) if (h.section >= s && h.section <= e) R.holes.push({ x: h.at[0], y: h.at[1], z: h.at[2], area: h.area });
      if (S.rooms.length && S.rooms[S.rooms.length - 1].to === s - 1 && S.rooms[S.rooms.length - 1].body === b) S.passes.push([S.rooms[S.rooms.length - 1], R]); S.rooms.push(R); s = e;
    }
    let big = -1, most_ = 0; for (const R of S.rooms) { let v = 0; for (const Q of S.rooms) if (Q.body === R.body) v += Q.room; if (v > most_) { most_ = v; big = R.body; } } S.hull = big; if (big < 0) return;
    for (const p of parts[big]) { const s = Math.floor(((rest[p * 3] - plan.from) / plan.long) * n); S.heavy[s < 0 ? 0 : s >= n ? n - 1 : s] += mass[p]; } let skin = 0; for (const q of plan.skin) { const p = there(S, q.part); if (p >= 0 && of[p] === big) skin++; } glide[big] = 1 - (1 - S.sleek) * (skin / plan.skin.length) ** 2;
  }

  // ---- coming apart
  const queue = i32(MP);
  function split(b) {
    torn[b] = 0; if (!on[b]) return; stir(b); const L = parts[b], groups = []; if (!L.length) { drop(b); return; } stamp++;
    for (const p of L) { if (seen[p] === stamp) continue; let n = 1, m = 0; queue[0] = p; seen[p] = stamp; for (let h = 0; h < n; h++) { const a = queue[h]; m += mass[a]; for (let k = first[a]; k >= 0; k = after(k, a)) { const c = other(k, a); if (seen[c] !== stamp && stiff(k)) { seen[c] = stamp; queue[n++] = c; } } } groups.push({ list: Array.from(queue.subarray(0, n)), mass: m, body: b }); }
    const S = ship[b] >= 0 ? ships[ship[b]] : null, ox = cm[b * 3], oy = cm[b * 3 + 1], oz = cm[b * 3 + 2], i = b * 3, px = pos[i], py = pos[i + 1], pz = pos[i + 2], vx = vel[i], vy = vel[i + 1], vz = vel[i + 2], sx = spin[i], sy = spin[i + 1], sz = spin[i + 2], o = b * 9;
    groups.sort((p, q) => q.mass - p.mass); const settle = (n) => { weigh(n); const j = n * 3, x = cm[j] - ox, y = cm[j + 1] - oy, z = cm[j + 2] - oz, rx = rot[o] * x + rot[o + 1] * y + rot[o + 2] * z, ry = rot[o + 3] * x + rot[o + 4] * y + rot[o + 5] * z, rz = rot[o + 6] * x + rot[o + 7] * y + rot[o + 8] * z; pos[j] = px + rx; pos[j + 1] = py + ry; pos[j + 2] = pz + rz; if (!held[n]) { vel[j] = vx + sy * rz - sz * ry; vel[j + 1] = vy + sz * rx - sx * rz; vel[j + 2] = vz + sx * ry - sy * rx; spin[j] = sx; spin[j + 1] = sy; spin[j + 2] = sz; } else for (let a = 0; a < 3; a++) vel[j + a] = spin[j + a] = 0; wake(n); };
    for (let g = 1; g < groups.length; g++) { const q = groups[g], few = q.list.length < 3 && q.mass < 400 && count >= most + 20, n = few ? -1 : newBody(clan[b]); q.body = n; if (n < 0) { for (const p of q.list) lose(p); continue; } if (S) ship[n] = S.id; born[n] = tick; for (const p of q.list) { parts[n].push(p); of[p] = n; } for (let a = 0; a < 4; a++) quat[n * 4 + a] = quat[b * 4 + a]; }
    // What is nearly worn through holds on like a hinge: the strongest few of such seams between any two.
    if (groups.length > 1) { const found = new Map(); for (let g = 1; g < groups.length; g++) if (groups[g].body >= 0) for (const p of groups[g].list) for (let k = first[p], next; k >= 0; k = next) { next = after(k, p); const c = other(k, p); if (of[c] === of[p]) continue; const key = Math.min(of[c], of[p]) * MB + Math.max(of[c], of[p]); if (groups[g].mass < 50) { cut(k); continue; } const list = found.get(key); if (!list) found.set(key, [k]); else if (!list.includes(k)) list.push(k); } for (const list of found.values()) { list.sort((p, q) => left[q] - left[p] || p - q); list.forEach((k, n) => { if (n < 3 && ties.length < 64) ties.push({ a: KA[k], sa: serial[KA[k]], b: KB[k], sb: serial[KB[k]], ax: kx[k], ay: ky[k], az: kz[k], bx: kx[k], by: ky[k], bz: kz[k], long: 0, strong: left[k] / HULLS.give, work: left[k], hinge: true, jx: 0, jy: 0, jz: 0, on: false }); cut(k); }); } }
    parts[b].length = 0; for (const p of groups[0].list) parts[b].push(p); if (held[b] && !groups[0].list.some((p) => flags[p] & FIXED)) for (let c = 0; c < MB; c++) if (on[c]) wake(c); for (const q of groups) if (q.body >= 0) settle(q.body); for (const q of groups) if (q.body >= 0) { place(q.body); if (q.body !== b) remember(q.body); }
    if (groups.length > 1 && groups[1].body >= 0 && groups[1].list.length > 12) tell({ what: "torn", x: pos[groups[1].body * 3], y: pos[groups[1].body * 3 + 1], z: pos[groups[1].body * 3 + 2], many: groups[1].list.length }); if (S) { frame(S); for (const q of groups) if (q.body >= 0) lump(q.body); }
  }
  /**
   * A blow of `energy` J on a part, at a place in the world and going the way (dx, dy, dz): it wears the part, and the seams within `wide` metres share as much again.
   */
  function hurt(p, x, y, z, dx, dy, dz, energy, wide = 1.2) {
    if (!used[p] || !(energy > 0)) return; const b = of[p], m = made[p]; wake(b); hp[p] -= energy / (m.smash * (mass[p] / m.heavy) * rules.tough); backOf(b, x, y, z, here); stamp++; let all = 0, n = 0;
    const look = (q) => { for (let k = first[q]; k >= 0; k = after(k, q)) { if (marked[k] === stamp) continue; marked[k] = stamp; const ex = kx[k] - here.x, ey = ky[k] - here.y, ez = kz[k] - here.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez); if (d < wide && n < 128) { near[n] = k; nearBy[n++] = 1 - d / wide; all += 1 - d / wide; } } };
    look(p); for (let k = first[p]; k >= 0; k = after(k, p)) look(other(k, p)); for (let i = 0; i < n; i++) wear(near[i], (energy * nearBy[i]) / Math.max(1, all)); if (hp[p] <= 0) { if (!snap(p, x, y, z)) shatter(p, x, y, z, dx, dy, dz, energy); }
  }
  const near = i32(128), nearBy = f64(128);
  // A spar or a beam goes through in the middle, and its two ends hold on by a few fibres.
  function snap(p, x, y, z) {
    const i = p * 3, h = [half[i], half[i + 1], half[i + 2]], g = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2, a = h[(g + 1) % 3], c = h[(g + 2) % 3]; if (hp[p] < -1.5 || h[g] < 4 * Math.max(a, c) || h[g] < 0.5 || made[p].cloth || freeParts.length < 2) return false; const b = of[p], j = p * 9, A = Array.from(axes.subarray(j, j + 9)), two = [];
    for (const s of [-1, 1]) { const H = h.slice(); H[g] /= 2; two.push(newPart({ at: [0, 1, 2].map((k) => rest[i + k] + A[g * 3 + k] * h[g] * 0.5 * s), half: H, axes: A, mass: mass[p] / 2, bulk: bulk[p] / 2, hp: 0.6, color: color[p], mark: mark[p], light: flags[p] & LIGHT, thin: flags[p] & THIN, lean: lean[p], fixed: flags[p] & FIXED }, made[p])); }
    for (const q of two) { of[q] = b; parts[b].push(q); flags[q] |= flags[p] & INSIDE; } const toEnd = (X, Y, Z) => two[(X - rest[i]) * A[g * 3] + (Y - rest[i + 1]) * A[g * 3 + 1] + (Z - rest[i + 2]) * A[g * 3 + 2] > 0 ? 1 : 0];
    for (let k = first[p]; k >= 0; k = first[p]) { const q = other(k, p), J = left[k], W = whole[k], X = kx[k], Y = ky[k], Z = kz[k]; cut(k); const e = connect(toEnd(X, Y, Z), q, W, X, Y, Z); if (e >= 0) left[e] = J; } for (const t of ties) { if (t.a === p && t.sa === serial[p]) { t.a = toEnd(t.ax, t.ay, t.az); t.sa = serial[t.a]; } if (t.b === p && t.sb === serial[p]) { t.b = toEnd(t.bx, t.by, t.bz); t.sb = serial[t.b]; } }
    const J = made[p].smash * 4 * a * c * 0.05, k = connect(two[0], two[1], Math.min(J, 4e5), rest[i], rest[i + 1], rest[i + 2]); if (k >= 0) left[k] *= Math.min(0.9, rules.hinge) * 0.9; if (k >= 0 && !(left[k] > 0)) cut(k);
    for (const S of ships) if (ship[b] === S.id) { const e = S.part.indexOf(p); if (e >= 0) { S.part[e] = two[0]; S.sign[e] = serial[two[0]]; } } parts[b].splice(parts[b].indexOf(p), 1); lose(p); torn[b] = 1; laid[b] = -1; tell({ what: "snap", x, y, z, kind: made[two[0]].name }); return true;
  }
  // What is beaten through: two or three pieces of it fly, the rest is splinters for the eye.
  function shatter(p, x, y, z, dx, dy, dz, energy) {
    const b = of[p]; spread(b); const i = p * 3, j = p * 9, m = made[p], h = [half[i], half[i + 1], half[i + 2]], c = [at[i], at[i + 1], at[i + 2]], A = Array.from(ax.subarray(j, j + 9)), v = [vel[b * 3], vel[b * 3 + 1], vel[b * 3 + 2]], kg = mass[p] * 0.85, ink = color[p], tag = mark[p], sorted = [0, 1, 2].sort((a, e) => h[e] - h[a]), long = sorted[0], flat = h[sorted[2]] < 0.2 && h[sorted[1]] > 2 * h[sorted[2]], n = mass[p] < 40 ? 0 : flat ? 3 : 2, way = flat ? sorted[1] : long, fast = Math.min(7, 1.5 + energy / 40e3);
    parts[b].splice(parts[b].indexOf(p), 1); lose(p); torn[b] = 1; tell({ what: "smash", x, y, z, dx, dy, dz, kind: m.name });
    for (let q = 0; q < n && count < most; q++) { const e = (((q - (n - 1) / 2) / n) * 2) * h[way], g = h.slice(); g[way] = Math.max(0.03, (h[way] / n) * 0.9); if (way !== long) g[long] *= 0.55 + 0.45 * roll(); const t = way === long ? 0 : (h[long] - g[long]) * (roll() * 2 - 1); add({ matter: m, mark: tag, color: ink, mass: kg / n, at: [0, 1, 2].map((a) => c[a] + A[way * 3 + a] * e + A[long * 3 + a] * t), half: g, axes: A, v: [v[0] + dx * fast * (0.4 + roll()), v[1] + dy * fast + 1 + 2 * roll(), v[2] + dz * fast * (0.4 + roll())], w: [roll() * 4 - 2, roll() * 4 - 2, roll() * 4 - 2] }, clan[b]); }
  }
  /** A hole of so many m² in a part of somebody's skin, at a place in the world. */
  function hole(p, x, y, z, area) { const b = of[p], S = ship[b] >= 0 ? ships[ship[b]] : null; if (!S || slot[p] < 0 || !(area > 0)) return; backOf(b, x, y, z, here); const h = { slot: slot[p], x: here.x, y: here.y, z: here.z, area }; S.holes.push(h); for (const R of S.rooms) if (R.body === b && S.plan.skin[h.slot].section >= R.from && S.plan.skin[h.slot].section <= R.to) R.holes.push(h); }

  // ---- blasts
  /**
   * Something goes off: `powder` kg of black powder (or `energy` J and `gas` N·s of your own). Its front goes outwards at `speed` m/s; each part it gets to takes the share of it that its face catches. -> how many parts it will get to.
   */
  function blast(x, y, z, { powder = 45, energy = powder * HULLS.powder * HULLS.work, gas = powder * HULLS.gas, speed = 340, reach = Math.min(14, 2.2 * cubeRoot(energy / (HULLS.powder * HULLS.work))) } = {}) {
    const list = []; let all = 0; for (let b = 0; b < MB; b++) { const l = b * 6; if (!on[b] || wbox[l] > x + reach || wbox[l + 3] < x - reach || wbox[l + 1] > y + reach || wbox[l + 4] < y - reach || wbox[l + 2] > z + reach || wbox[l + 5] < z - reach) continue; spread(b); for (const p of parts[b]) { const dx = at[p * 3] - x, dy = at[p * 3 + 1] - y, dz = at[p * 3 + 2] - z, d = Math.max(0.5, Math.sqrt(dx * dx + dy * dy + dz * dz)); if (d >= reach) continue; const a = half[p * 3], c = half[p * 3 + 1], e = half[p * 3 + 2], face = 4 * Math.max(a * c, c * e, a * e), k = Math.min(0.2, face / (12.566 * d * d)); all += k; list.push({ p, s: serial[p], d, k, dx: dx / d, dy: dy / d, dz: dz / d }); } }
    list.sort((p, q) => p.d - q.d || p.p - q.p); blasts.push({ x, y, z, energy, gas, speed, reach, front: 0, next: 0, list, share: all > 1 ? 1 / all : 1 }); tell({ what: "blast", x, y, z, much: reach, powder }); return list.length;
  }
  // (First all that breaks in this step breaks, and then each part is pushed as what it hangs on by then: a plank that came off flies, one that held shoves the ship.)
  const due = []; function burst() {
    let n = 0; due.length = 0; for (let i = blasts.length - 1; i >= 0; i--) { const B = blasts[i]; B.front += B.speed * dt; while (B.next < B.list.length && B.list[B.next].d <= B.front && n < batch) { const q = B.list[B.next++]; n++; if (!used[q.p] || serial[q.p] !== q.s) continue; const p = q.p; spread(of[p]); due.push(q, B); hurt(p, at[p * 3] - q.dx * 0.3, at[p * 3 + 1] - q.dy * 0.3, at[p * 3 + 2] - q.dz * 0.3, q.dx, q.dy, q.dz, B.energy * q.k * B.share, 1.6); } if (B.next >= B.list.length) blasts.splice(i, 1); } if (!n) return; tear();
    for (let i = 0; i < due.length; i += 2) { const q = due[i], B = due[i + 1], p = q.p; if (!used[p] || serial[p] !== q.s) continue; const b = of[p]; if (held[b]) continue; spread(b); const J = Math.min(B.gas * q.k * rules.fling, (30 * rules.fling) / im[b]); push(b, at[p * 3] - pos[b * 3], at[p * 3 + 1] - pos[b * 3 + 1], at[p * 3 + 2] - pos[b * 3 + 2], q.dx * J, q.dy * J + (parts[b].length < 12 ? J * 0.25 : 0), q.dz * J); const v = vel[b * 3] ** 2 + vel[b * 3 + 1] ** 2 + vel[b * 3 + 2] ** 2, top = 30 * rules.fling; if (v > top * top) { const c = top / Math.sqrt(v); vel[b * 3] *= c; vel[b * 3 + 1] *= c; vel[b * 3 + 2] *= c; }
      // (And its ends don't whirl faster than that either.)
      const w = spin[b * 3] ** 2 + spin[b * 3 + 1] ** 2 + spin[b * 3 + 2] ** 2, far = ((high[b * 3] - low[b * 3]) ** 2 + (high[b * 3 + 1] - low[b * 3 + 1]) ** 2 + (high[b * 3 + 2] - low[b * 3 + 2]) ** 2) / 4; if (w * far > top * top) { const c = top / Math.sqrt(w * far); spin[b * 3] *= c; spin[b * 3 + 1] *= c; spin[b * 3 + 2] *= c; } }
  }
  const tear = () => { for (let b = 0; b < MB; b++) if (torn[b]) split(b); };

  // ---- the sea: looked at on a few spots round each body, and in between them by halves
  const NODE = 72, gy = f64(NODE), gx = f64(NODE), gz = f64(NODE), gu = f64(NODE), face = { y: 0, up: 0, nx: 0, ny: 1, nz: 0, white: false }, flow = { x: 0, y: 0, z: 0 }, FX = f64(3), FY = f64(3), FZ = f64(3); let na = 1, nc = 1, wn = 1;
  // (Numbers in one object are written over in place; as variables of their own each leaves a new one behind, and `look` writes four for every lump of every ship. topmost: the highest water near this body; sy, sx, sz, su: how high, how steep and how fast upwards it is where `look` looked last, which is x, z.)
  const W = { hx: 0.5, hz: 0.5, ox: 0.5, oz: 0.5, da: 0.5, dc: 0.5, topmost: 0.5, sy: 0.5, sx: 0.5, sz: 0.5, su: 0.5, wa: 0.5, x: 0.5, z: 0.5 };
  function node(k, x, z, fine) { sea.at(x, z, face, fine); let y = face.y; if (sea.deep && hilly) { const g = ground(x, z); if (y < g) y = g - 0.05; } gy[k] = y; gx[k] = face.nx / face.ny; gz[k] = face.nz / face.ny; gu[k] = face.up; if (y > W.topmost) W.topmost = y; }
  // -> false when no water can be near it
  function survey(b) {
    const l = b * 6, i = b * 3, o = b * 9; if (wbox[l + 1] > sea.tide + sea.most) return false; W.topmost = -Infinity; const bottom = wbox[l + 1], X = (wbox[l] + wbox[l + 3]) / 2, Z = (wbox[l + 2] + wbox[l + 5]) / 2, e0 = (high[i] - low[i]) / 2, e1 = (high[i + 1] - low[i + 1]) / 2, e2 = (high[i + 2] - low[i + 2]) / 2;
    W.hx = rot[o]; W.hz = rot[o + 6]; const s = Math.sqrt(W.hx * W.hx + W.hz * W.hz); if (s > 0.3) { W.hx /= s; W.hz /= s; } else { W.hx = 1; W.hz = 0; } const ea = abs(rot[o] * W.hx + rot[o + 6] * W.hz) * e0 + abs(rot[o + 1] * W.hx + rot[o + 7] * W.hz) * e1 + abs(rot[o + 2] * W.hx + rot[o + 8] * W.hz) * e2, ec = abs(rot[o + 6] * W.hx - rot[o] * W.hz) * e0 + abs(rot[o + 7] * W.hx - rot[o + 1] * W.hz) * e1 + abs(rot[o + 8] * W.hx - rot[o + 2] * W.hz) * e2;
    const pace = Math.max(2.4, ea / 3.4, ec / 2.4); na = ea < 0.8 ? 1 : Math.min(9, Math.ceil((2 * ea) / pace) + 1); nc = ec < 0.8 ? 1 : Math.min(7, Math.ceil((2 * ec) / pace) + 1); W.da = na > 1 ? (2 * ea) / (na - 1) : 1; W.dc = nc > 1 ? (2 * ec) / (nc - 1) : 1; const fine = na * nc > 1 ? Math.min(W.da, 4) * 0.8 : 0;
    W.ox = X - (na > 1 ? ea * W.hx : 0) + (nc > 1 ? ec * W.hz : 0); W.oz = Z - (na > 1 ? ea * W.hz : 0) - (nc > 1 ? ec * W.hx : 0); for (let a = 0; a < na; a++) for (let c = 0; c < nc; c++) node(a * nc + c, W.ox + a * W.da * W.hx - c * W.dc * W.hz, W.oz + a * W.da * W.hz + c * W.dc * W.hx, fine); if (bottom > W.topmost + (na * nc > 1 ? 0.3 : 1)) return false;
    // How the water goes: asked at both ends of a long one and in its middle, half as deep as it lies.
    wn = ea > 4 ? 3 : 1; W.wa = wn > 1 ? ea : 1; for (let k = 0; k < wn; k++) { const t = wn > 1 ? (k - 1) * ea : 0; sea.moves(X + t * W.hx, Math.min(W.topmost, (bottom + Math.min(W.topmost, wbox[l + 4])) / 2), Z + t * W.hz, flow); FX[k] = flow.x; FY[k] = flow.y; FZ[k] = flow.z; } return true;
  }
  function look() {
    if (na * nc === 1) { const dx = W.x - W.ox, dz = W.z - W.oz; W.sy = gy[0] - gx[0] * dx - gz[0] * dz; W.sx = gx[0]; W.sz = gz[0]; W.su = gu[0]; return; }
    const dx = W.x - W.ox, dz = W.z - W.oz; let a = 0, c = 0, u = 0, v = 0; if (na > 1) { u = (dx * W.hx + dz * W.hz) / W.da; a = u < 0 ? 0 : u >= na - 1 ? na - 2 : u | 0; u = unit01(u - a); } if (nc > 1) { v = (dz * W.hx - dx * W.hz) / W.dc; c = v < 0 ? 0 : v >= nc - 1 ? nc - 2 : v | 0; v = unit01(v - c); }
    const p = a * nc + c, q = na > 1 ? p + nc : p, r = nc > 1 ? 1 : 0, w0 = (1 - u) * (1 - v), w1 = (1 - u) * v, w2 = u * (1 - v), w3 = u * v; W.sy = gy[p] * w0 + gy[p + r] * w1 + gy[q] * w2 + gy[q + r] * w3; W.sx = gx[p] * w0 + gx[p + r] * w1 + gx[q] * w2 + gx[q + r] * w3; W.sz = gz[p] * w0 + gz[p + r] * w1 + gz[q] * w2 + gz[q + r] * w3; W.su = gu[p] * w0 + gu[p + r] * w1 + gu[q] * w2 + gu[q + r] * w3;
  }
  // The water on the outside of it: it holds each lump up by what that pushes aside, down the slope of the waves too, and drags at its faces.
  function float(b, S) {
    const L = lumps[b], n = L.length, i = b * 3, o = b * 9, m = im[b], small = parts[b].length <= 6, cd = small ? 615 : 260, along = glide[b], r0 = rot[o], r1 = rot[o + 1], r2 = rot[o + 2], r3 = rot[o + 3], r4 = rot[o + 4], r5 = rot[o + 5], r6 = rot[o + 6], r7 = rot[o + 7], r8 = rot[o + 8], cx = cm[i], cy = cm[i + 1], cz = cm[i + 2], X = pos[i], Y = pos[i + 1], Z = pos[i + 2], mx = (wbox[b * 6] + wbox[b * 6 + 3]) / 2, mz = (wbox[b * 6 + 2] + wbox[b * 6 + 5]) / 2, tell_ = S && S.weighs ? S.load : null; let under = 0, vol = 0;
    for (let k = 0; k < n; k += LUMP) {
      const x = L[k] - cx, y = L[k + 1] - cy, z = L[k + 2] - cz, ry = r3 * x + r4 * y + r5 * z, r = abs(r3) * L[k + 3] + abs(r4) * L[k + 4] + abs(r5) * L[k + 5], V = L[k + 6]; vol += V; if (Y + ry - r > W.topmost) continue; const rx = r0 * x + r1 * y + r2 * z, rz = r6 * x + r7 * y + r8 * z; W.x = X + rx; W.z = Z + rz; look(); const s = unit01((W.sy - Y - ry + r) / (2 * r)); if (s <= 0) continue; const v = V * s, f = THICK * G * v * dt; under += v;
      let fx = FX[0], fy = FY[0], fz = FZ[0]; if (wn > 1) { let t = ((X + rx - mx) * W.hx + (Z + rz - mz) * W.hz) / W.wa + 1; t = t < 0 ? 0 : t > 2 ? 2 : t; const e = t >= 1 ? 1 : 0, w = t - e; fx = FX[e] + (FX[e + 1] - FX[e]) * w; fy = FY[e] + (FY[e + 1] - FY[e]) * w; fz = FZ[e] + (FZ[e + 1] - FZ[e]) * w; }
      const wx = spin[i], wy = spin[i + 1], wz = spin[i + 2]; const ux = vel[i] + wy * rz - wz * ry - fx, uy = vel[i + 1] + wz * rx - wx * rz - fy, uz = vel[i + 2] + wx * ry - wy * rx - fz;
      // (Each face by itself, and as it will be after the step: so what is light comes to rest in thick water in place of jumping off it. With 1.5 the three together never give back more than they take.)
      const a = ux * r0 + uy * r3 + uz * r6, c = ux * r1 + uy * r4 + uz * r7, d = ux * r2 + uy * r5 + uz * r8, ca = L[k + 7] * s * cd * along * (abs(a) + 0.25) * dt, cc = L[k + 8] * s * cd * (abs(c) + 0.25) * dt, cd_ = L[k + 9] * s * cd * (abs(d) + 0.25) * dt, ja = (ca / (1 + ca * L[k + 11] * 1.5)) * a, jc = (cc / (1 + cc * L[k + 12] * 1.5)) * c, jd = (cd_ / (1 + cd_ * L[k + 13] * 1.5)) * d;
      push(b, rx, ry, rz, f * W.sx - r0 * ja - r1 * jc - r2 * jd, f - r3 * ja - r4 * jc - r5 * jd, f * W.sz - r6 * ja - r7 * jc - r8 * jd); if (tell_ && L[k + 10] >= 0) tell_[L[k + 10]] += THICK * G * v;
    }
    wet[b] = vol > 0 ? under / vol : 0; if (small && under > 0) { const k = 1 / (1 + dt * 1.6 * wet[b]); spin[i] *= k; spin[i + 1] *= k; spin[i + 2] *= k; }
  }
  // Her hollow: what it carries, the water in it, and what comes in and goes out.
  function flood(S, b) {
    const weighs = S.weighs && b === S.hull, i = b * 3, o = b * 9, m = im[b], X = pos[i], Y = pos[i + 1], Z = pos[i + 2];
    for (const R of S.rooms) {
      if (R.body !== b) continue; const cells = R.cells, n = cells.length; for (let k = 0; k < n; k++) { const c = cells[k], x = c.x - cm[i], y = c.y - cm[i + 1], z = c.z - cm[i + 2]; c.X = X + rot[o] * x + rot[o + 1] * y + rot[o + 2] * z; c.Y = Y + rot[o + 3] * x + rot[o + 4] * y + rot[o + 5] * z; c.Z = Z + rot[o + 6] * x + rot[o + 7] * y + rot[o + 8] * z; c.r = abs(rot[o + 3]) * c.hx + abs(rot[o + 4]) * c.hy + abs(rot[o + 5]) * c.hz; }
      // How high the water in this room stands, however she lies: the level under which there is just that much room. (From where it stood a step ago it takes two or three guesses.)
      if (R.water > 1e-3) { let lo = Infinity, hi = -Infinity; for (let k = 0; k < n; k++) { const c = cells[k]; if (c.Y - c.r < lo) lo = c.Y - c.r; if (c.Y + c.r > hi) hi = c.Y + c.r; } let h = R.level > lo && R.level < hi ? R.level : (lo + hi) / 2; for (let g = 0; g < 14; g++) { let v = 0, a = 0; for (let k = 0; k < n; k++) { const c = cells[k], f = (h - c.Y + c.r) / (2 * c.r); if (f >= 1) v += c.room; else if (f > 0) { v += c.room * f; a += c.room / (2 * c.r); } } const off = v - R.water; if (abs(off) < 2e-4 * R.room) break; if (off > 0) hi = h; else lo = h; const t = a > 0 ? h - off / a : (lo + hi) / 2; h = t > lo && t < hi ? t : (lo + hi) / 2; } R.level = h; } else R.level = -1e9;
      for (let k = 0; k < n; k++) {
        const c = cells[k], f = R.level > -1e8 ? unit01((R.level - c.Y + c.r) / (2 * c.r)) : 0, rx = c.X - X, ry = c.Y - Y, rz = c.Z - Z; c.water = c.room * f; let F = -THICK * G * c.water, q = 0; c.sub = 0; if (c.Y - c.r < W.topmost) { W.x = c.X; W.z = c.Z; look(); c.sub = unit01((W.sy - c.Y + c.r) / (2 * c.r)); } const held_ = THICK * G * c.size * c.sub; F += held_; if (weighs) { S.load[c.section] += F; }
        if (c.sub > 0) { const uy = vel[i + 1] + spin[i + 2] * rx - spin[i] * rz - W.su, w = c.sub * c.size * 900; q = (w / (1 + dt * w * m * 3)) * uy; push(b, rx, ry, rz, held_ * W.sx * dt, (F - q) * dt, held_ * W.sz * dt); } else if (F !== 0) push(b, rx, ry, rz, 0, F * dt, 0);
      }
      let q = 0; for (const h of R.holes) { const x = h.x - cm[i], y = h.y - cm[i + 1], z = h.z - cm[i + 2], hy = Y + rot[o + 3] * x + rot[o + 4] * y + rot[o + 5] * z; let out = 0; if (hy < W.topmost) { W.x = X + rot[o] * x + rot[o + 1] * y + rot[o + 2] * z; W.z = Z + rot[o + 6] * x + rot[o + 7] * y + rot[o + 8] * z; look(); if (W.sy > hy) out = W.sy - hy; } const inn = R.level > hy ? R.level - hy : 0, d = out - inn; if (d !== 0) q += HULLS.leak * h.area * (d > 0 ? Math.sqrt(2 * G * d) : -Math.sqrt(-2 * G * d)); }
      R.water += q * dt * rules.haste; if (R.water < 0) R.water = 0; else if (R.water > R.room) R.water = R.room;
    }
    // Her walls are never quite tight: what is in one room seeps into the next.
    for (const [A, B] of S.passes) { if (A.body !== b) continue; const d = (A.level < -1e8 ? Math.min(Y - 3, B.level) : A.level) - (B.level < -1e8 ? Math.min(Y - 3, A.level) : B.level), q = d > 0 ? Math.min(S.plan.seep * Math.sqrt(d) * dt * rules.haste, A.water, B.room - B.water) : -Math.min(S.plan.seep * Math.sqrt(-d) * dt * rules.haste, B.water, A.room - A.water); A.water -= q; B.water += q; }
  }
  // Does she break her back? The bending at each ring, from what weighs on her and what carries her there, against what wood still crosses it.
  function backbone(S) {
    const b = S.hull, { plan, load: F, heavy } = S, n = plan.sections, L = plan.long / n; if (b < 0 || held[b]) return; let M = 0, N = 0, Q = 0; const w = (s) => heavy[s]; for (let s = 0; s < n; s++) { F[s] -= w(s) * G; M += w(s); N += F[s]; Q += w(s) * s; } for (const c of S.cells) if (c.body === b) { M += c.water * THICK; Q += c.water * THICK * c.section; }
    // (What is left when all of her speeds up together bends nothing.)
    Q /= M; let I = 0, T = 0; const kg = heavyNow; for (let s = 0; s < n; s++) kg[s] = w(s); for (const c of S.cells) if (c.body === b) kg[c.section] += c.water * THICK; for (let s = 0; s < n; s++) { I += kg[s] * (s - Q) * (s - Q); T += F[s] * (s - Q); } const a = N / M, t = I > 0 ? T / I : 0; for (let s = 0; s < n; s++) F[s] -= kg[s] * (a + t * (s - Q));
    const up = Math.max(0.3, abs(rot[b * 9 + 4])); let worst = 0, where = -1, way = 0;
    for (let k = 1; k < n; k++) {
      let A = 0, Ay = 0, Ayy = 0, top = -Infinity, foot = Infinity; for (const q of plan.rings[k].bonds) { const p = there(S, q.a), r = there(S, q.b), e = S.seam[q.bond]; if (p < 0 || r < 0 || of[p] !== b || of[r] !== b || !joined(p, r, e)) continue; A += q.area; Ay += q.area * q.y; Ayy += q.area * q.y * q.y; if (q.y > top) top = q.y; if (q.y < foot) foot = q.y; } if (!(A > 0)) continue;
      const mid = Ay / A, can = (plan.bends * rules.tough * (Ayy - Ay * mid + A * 0.01)) / Math.max(0.3, top - mid, mid - foot); let B = 0; for (let s = 0; s < k; s++) B += F[s] * (k - s - 0.5) * L; const strain = (abs(B) * up) / can; if (strain > worst) { worst = strain; where = k; way = B; }
    }
    S.strain = Math.max(worst, S.strain * 0.98); if (worst > 1) fold(S, where, way);
  }
  const heavyNow = f64(256), joined = (p, r, e) => { if (e >= 0 && ((KA[e] === p && KB[e] === r) || (KA[e] === r && KB[e] === p))) return stiff(e); for (let k = first[p]; k >= 0; k = after(k, p)) if (other(k, p) === r) return stiff(k); return false; };
  // All that crosses the ring parts, but for a few seams on the side that is pressed together: about those she folds.
  function fold(S, k, way) {
    const b = S.hull, x = S.plan.rings[k].x, list = []; stamp++; for (const p of parts[b]) for (let e = first[p]; e >= 0; e = after(e, p)) { if (marked[e] === stamp) continue; marked[e] = stamp; const u = rest[KA[e] * 3] < x - 1e-6, v = rest[KB[e] * 3] < x - 1e-6; if (u !== v) list.push(e); }
    list.sort((p, q) => (way > 0 ? ky[q] - ky[p] : ky[p] - ky[q]) || p - q); const keep = rules.hinge > 0 ? Math.min(3, list.length >> 2) : 0; let n = 0; for (const e of list) { if (n < keep && mass[KA[e]] > 60 && mass[KB[e]] > 60 && whole[e] > 2e4) { left[e] = Math.min(left[e], rules.hinge * whole[e] * 0.999); n++; } else cut(e); } torn[b] = 1; const o = spotOf(b, x, S.plan.rings[k].y, 0, spot); tell({ what: "back", x: o.x, y: o.y, z: o.z, ship: S.id });
  }
  // What stands loose on her goes when she leans too far, and what is in her hold when it is open to the sea.
  function loosen(S) {
    const b = S.hull; if (b < 0 || !on[b]) return; const up = rot[b * 9 + 4]; for (const p of parts[b]) {
      let go = false; if (lean[p] > -2 && (up < lean[p] || (sea && spotOf(b, rest[p * 3], rest[p * 3 + 1], rest[p * 3 + 2], spot).y < W.topmost - 0.3 && spot.y < sea.level(spot.x, spot.z) - 0.3))) go = true; else if (flags[p] & DRIFTS && tick % 30 < 6) for (const R of S.rooms) if (R.body === b && R.water > 0.6 * R.room && R.cells.some((c) => abs(c.x - rest[p * 3]) < 2)) { go = true; break; }
      if (go && count < most + 20) { while (first[p] >= 0) cut(first[p]); torn[b] = 1; if (flags[p] & DRIFTS) break; }
    }
  }

  // ---- what touches
  const C = f64(MC * CON), CA = i32(MC), CB = i32(MC), CK = i32(MC), HELD = 2047, heldAt = i32(HELD + 1).fill(-9), heldKey = i32(HELD + 1), heldBy = f64(HELD + 1); let nc_ = 0, pair = 0, nth = 0;
  // (What held a thing up a step ago most likely does so now: each contact starts from there, by which two parts they are and the how manieth between them. Without that a stack trembles, and falls in the end.)
  const begins = (p, q) => { pair = (Math.imul(p + 1, 73856093) ^ Math.imul(q + 2, 19349663)) | 0; nth = 0; };
  function resist(b, rx, ry, rz, nx, ny, nz) { const o = b * 9, a = ry * nz - rz * ny, c = rz * nx - rx * nz, d = rx * ny - ry * nx; return im[b] + a * (iw[o] * a + iw[o + 1] * c + iw[o + 2] * d) + c * (iw[o + 3] * a + iw[o + 4] * c + iw[o + 5] * d) + d * (iw[o + 6] * a + iw[o + 7] * c + iw[o + 8] * d); }
  // (n goes from a to b; b = -1 is the ground.)
  function contact(a, b, x, y, z, nx, ny, nz, deep, grip) {
    if (nc_ >= MC) return; const c = nc_ * CON, A = a * 3, rx = x - pos[A], ry = y - pos[A + 1], rz = z - pos[A + 2]; CA[nc_] = a; CB[nc_] = b; C[c] = rx; C[c + 1] = ry; C[c + 2] = rz; let k = fast(a) ? 0 : resist(a, rx, ry, rz, nx, ny, nz); if (b >= 0) { const B = b * 3, sx_ = x - pos[B], sy_ = y - pos[B + 1], sz_ = z - pos[B + 2]; C[c + 3] = sx_; C[c + 4] = sy_; C[c + 5] = sz_; if (!fast(b)) k += resist(b, sx_, sy_, sz_, nx, ny, nz); }
    if (!(k > 0)) return; C[c + 6] = nx; C[c + 7] = ny; C[c + 8] = nz; C[c + 9] = deep < 0 ? deep / dt : Math.min(1.5, Math.max(0, deep - 0.02) * 8); const key = pair + nth++ * 7919, s = key & HELD; CK[nc_] = key; C[c + 10] = heldAt[s] === tick - 1 && heldKey[s] === key ? heldBy[s] * 0.9 : 0; C[c + 11] = k; C[c + 12] = grip; C[c + 13] = (fast(a) ? 0 : 1) + (b < 0 || fast(b) ? 0 : 2); nc_++;
  }
  // How fast the two come together at a contact, m/s.
  function rush(n) { const c = n * CON, a = CA[n] * 3, nx = C[c + 6], ny = C[c + 7], nz = C[c + 8]; let u = (vel[a] + spin[a + 1] * C[c + 2] - spin[a + 2] * C[c + 1]) * nx + (vel[a + 1] + spin[a + 2] * C[c] - spin[a] * C[c + 2]) * ny + (vel[a + 2] + spin[a] * C[c + 1] - spin[a + 1] * C[c]) * nz; if (CB[n] >= 0) { const b = CB[n] * 3; u -= (vel[b] + spin[b + 1] * C[c + 5] - spin[b + 2] * C[c + 4]) * nx + (vel[b + 1] + spin[b + 2] * C[c + 3] - spin[b] * C[c + 5]) * ny + (vel[b + 2] + spin[b] * C[c + 4] - spin[b + 1] * C[c + 3]) * nz; } return u; }
  // A hard bump is a blow: half of what it was worth for each of the two.
  function bump(from, p, q) { if (!(rules.ram > 0)) return; let best = 1, n = -1; for (let k = from; k < nc_; k++) { const u = rush(k); if (u > best) { best = u; n = k; } } if (n < 0) return; const c = n * CON, E = ((best * best) / C[c + 11]) * 0.25 * rules.ram; if (E < 1500 || bumps.length > 40) return; const a = CA[n] * 3; bumps.push({ p, sp: serial[p], q, sq: q >= 0 ? serial[q] : 0, x: pos[a] + C[c], y: pos[a + 1] + C[c + 1], z: pos[a + 2] + C[c + 2], nx: C[c + 6], ny: C[c + 7], nz: C[c + 8], E }); }
  const D9 = f64(9), A9 = f64(9), CL0 = f64(48), CL1 = f64(48), P3 = f64(3), Q3 = f64(3);
  // Two boxes at any angle: along which of fifteen ways do they lie least deep in each other? Then where they touch. -> how deep, 0 for not at all. `only`: no more than that.
  function boxes(a, p, b, q, only) {
    const i = p * 3, j = q * 3, I = p * 9, J = q * 9, tx = at[j] - at[i], ty = at[j + 1] - at[i + 1], tz = at[j + 2] - at[i + 2]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const u = I + r * 3, v = J + c * 3, d = ax[u] * ax[v] + ax[u + 1] * ax[v + 1] + ax[u + 2] * ax[v + 2]; D9[r * 3 + c] = d; A9[r * 3 + c] = abs(d) + 1e-7; }
    const a0 = half[i], a1 = half[i + 1], a2 = half[i + 2], b0 = half[j], b1 = half[j + 1], b2 = half[j + 2]; let least = Infinity, way = -1, sign = 1;
    for (let r = 0; r < 3; r++) { const u = I + r * 3, t = tx * ax[u] + ty * ax[u + 1] + tz * ax[u + 2], d = half[i + r] + b0 * A9[r * 3] + b1 * A9[r * 3 + 1] + b2 * A9[r * 3 + 2] - abs(t); if (d <= 0) return 0; if (d < least) { least = d; way = r; sign = t < 0 ? -1 : 1; } }
    for (let c = 0; c < 3; c++) { const v = J + c * 3, t = tx * ax[v] + ty * ax[v + 1] + tz * ax[v + 2], d = half[j + c] + a0 * A9[c] + a1 * A9[3 + c] + a2 * A9[6 + c] - abs(t); if (d <= 0) return 0; if (d < least * 0.98) { least = d; way = 3 + c; sign = t < 0 ? -1 : 1; } }
    let ex = 0, ey = 0, ez = 0, edge = -1;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const u = I + r * 3, v = J + c * 3, x = ax[u + 1] * ax[v + 2] - ax[u + 2] * ax[v + 1], y = ax[u + 2] * ax[v] - ax[u] * ax[v + 2], z = ax[u] * ax[v + 1] - ax[u + 1] * ax[v], l = Math.sqrt(x * x + y * y + z * z); if (l < 0.05) continue; const t = (tx * x + ty * y + tz * z) / l, r1 = (r + 1) % 3, r2 = (r + 2) % 3, c1 = (c + 1) % 3, c2 = (c + 2) % 3, d = (half[i + r1] * A9[r2 * 3 + c] + half[i + r2] * A9[r1 * 3 + c] + half[j + c1] * A9[r * 3 + c2] + half[j + c2] * A9[r * 3 + c1]) / l - abs(t); if (d <= 0) return 0; if (d < least * 0.9) { least = d; edge = r * 3 + c; const s = t < 0 ? -1 : 1; ex = (x / l) * s; ey = (y / l) * s; ez = (z / l) * s; } }
    // (Where a face lies all but flat on the other, it is the face that bears, on all its corners, and not two edges that cross on it.)
    if (edge >= 0) { const n = way < 3 ? I + way * 3 : J + (way - 3) * 3; if (abs(ax[n] * ex + ax[n + 1] * ey + ax[n + 2] * ez) > 0.97) edge = -1; } if (only) return least; begins(p, q); const grip = (made[p].grip + made[q].grip) / 2;
    if (edge >= 0) { // edge on edge: the nearest places of the two
      const r = (edge / 3) | 0, c = edge % 3, P = P3, Q = Q3; for (let k = 0; k < 3; k++) { P[k] = at[i + k]; Q[k] = at[j + k]; } for (let k = 0; k < 3; k++) { if (k !== r) { const u = I + k * 3, s = ax[u] * ex + ax[u + 1] * ey + ax[u + 2] * ez > 0 ? half[i + k] : -half[i + k]; P[0] += ax[u] * s; P[1] += ax[u + 1] * s; P[2] += ax[u + 2] * s; } if (k !== c) { const v = J + k * 3, s = ax[v] * ex + ax[v + 1] * ey + ax[v + 2] * ez > 0 ? -half[j + k] : half[j + k]; Q[0] += ax[v] * s; Q[1] += ax[v + 1] * s; Q[2] += ax[v + 2] * s; } }
      const u = I + r * 3, v = J + c * 3, wx = Q[0] - P[0], wy = Q[1] - P[1], wz = Q[2] - P[2], k = D9[edge], g = wx * ax[u] + wy * ax[u + 1] + wz * ax[u + 2], h = wx * ax[v] + wy * ax[v + 1] + wz * ax[v + 2], n = 1 - k * k, s = n > 1e-4 ? (g - k * h) / n : 0, t = n > 1e-4 ? (k * g - h) / n : 0; contact(a, b, (P[0] + ax[u] * s + Q[0] + ax[v] * t) / 2, (P[1] + ax[u + 1] * s + Q[1] + ax[v + 1] * t) / 2, (P[2] + ax[u + 2] * s + Q[2] + ax[v + 2] * t) / 2, ex, ey, ez, least, grip); return least;
    }
    // A face on something: the other's face that looks at it, cut to its edges.
    const onA = way < 3, f = onA ? way : way - 3, R = onA ? I : J, Ri = onA ? i : j, O = onA ? J : I, Oi = onA ? j : i, s = onA ? sign : -sign, nx = ax[R + f * 3] * s, ny = ax[R + f * 3 + 1] * s, nz = ax[R + f * 3 + 2] * s; let g = 0, best = 0; for (let k = 0; k < 3; k++) { const d = ax[O + k * 3] * nx + ax[O + k * 3 + 1] * ny + ax[O + k * 3 + 2] * nz; if (abs(d) > abs(best)) { best = d; g = k; } }
    const gs = best > 0 ? -1 : 1, g1 = O + ((g + 1) % 3) * 3, g2 = O + ((g + 2) % 3) * 3, h1 = half[Oi + ((g + 1) % 3)], h2 = half[Oi + ((g + 2) % 3)], w = gs * half[Oi + g], f1 = R + ((f + 1) % 3) * 3, f2 = R + ((f + 2) % 3) * 3; let n = 4, from = CL0, to = CL1;
    for (let k = 0; k < 4; k++) { const u = (k === 0 || k === 3 ? 1 : -1) * h1, v = (k < 2 ? 1 : -1) * h2, x = at[Oi] + ax[O + g * 3] * w + ax[g1] * u + ax[g2] * v - at[Ri], y = at[Oi + 1] + ax[O + g * 3 + 1] * w + ax[g1 + 1] * u + ax[g2 + 1] * v - at[Ri + 1], z = at[Oi + 2] + ax[O + g * 3 + 2] * w + ax[g1 + 2] * u + ax[g2 + 2] * v - at[Ri + 2]; from[k * 3] = x * ax[f1] + y * ax[f1 + 1] + z * ax[f1 + 2]; from[k * 3 + 1] = x * ax[f2] + y * ax[f2 + 1] + z * ax[f2 + 2]; from[k * 3 + 2] = x * nx + y * ny + z * nz; }
    for (let e = 0; e < 4 && n; e++) { const d = e >> 1, sg = e & 1 ? -1 : 1, h = half[Ri + ((f + 1 + d) % 3)]; let m = 0; for (let k = 0; k < n; k++) { const l = ((k + 1) % n) * 3, o = k * 3, u = h - sg * from[o + d], v = h - sg * from[l + d]; if (u >= 0) { to[m * 3] = from[o]; to[m * 3 + 1] = from[o + 1]; to[m * 3 + 2] = from[o + 2]; m++; } if (u >= 0 !== v >= 0) { const t = u / (u - v); for (let c = 0; c < 3; c++) to[m * 3 + c] = from[o + c] + (from[l + c] - from[o + c]) * t; m++; } } n = m; const t = from; from = to; to = t; }
    // (Of more than four corners only the outermost four bear.)
    const H = half[Ri + f]; let m0 = 0, m1 = 0, m2 = 0, m3 = 0; if (n > 4) for (let k = 1; k < n; k++) { const u = from[k * 3] + from[k * 3 + 1], v = from[k * 3] - from[k * 3 + 1]; if (u > from[m0 * 3] + from[m0 * 3 + 1]) m0 = k; if (u < from[m1 * 3] + from[m1 * 3 + 1]) m1 = k; if (v > from[m2 * 3] - from[m2 * 3 + 1]) m2 = k; if (v < from[m3 * 3] - from[m3 * 3 + 1]) m3 = k; }
    for (let k = 0; k < (n > 4 ? 4 : n); k++) { nth = k; if (n > 4 && ((k === 1 && m1 === m0) || (k === 2 && (m2 === m0 || m2 === m1)) || (k === 3 && (m3 === m0 || m3 === m1 || m3 === m2)))) continue; const o = (n > 4 ? (k === 0 ? m0 : k === 1 ? m1 : k === 2 ? m2 : m3) : k) * 3, deep = H - from[o + 2]; if (deep < -0.01) continue; contact(a, b, at[Ri] + ax[f1] * from[o] + ax[f2] * from[o + 1] + nx * from[o + 2], at[Ri + 1] + ax[f1 + 1] * from[o] + ax[f2 + 1] * from[o + 1] + ny * from[o + 2], at[Ri + 2] + ax[f1 + 2] * from[o] + ax[f2 + 2] * from[o + 1] + nz * from[o + 2], onA ? nx : -nx, onA ? ny : -ny, onA ? nz : -nz, deep, grip); } return least;
  }
  const order = [], LA = i32(MP), LB = i32(MP), speed2 = (b) => { const i = b * 3, r = Math.min(4, (high[i] - low[i]) ** 2 + (high[i + 1] - low[i + 1]) ** 2 + (high[i + 2] - low[i + 2]) ** 2); return vel[i] ** 2 + vel[i + 1] ** 2 + vel[i + 2] ** 2 + (spin[i] ** 2 + spin[i + 1] ** 2 + spin[i + 2] ** 2) * r * 0.1; };
  // Of body b the parts that reach into the box round c.
  function reaching(b, c, out) { spread(b); const L = parts[b], l = c * 6, x0 = wbox[l], y0 = wbox[l + 1], z0 = wbox[l + 2], x1 = wbox[l + 3], y1 = wbox[l + 4], z1 = wbox[l + 5]; let n = 0; for (let k = 0; k < L.length; k++) { const p = L[k], o = p * 6; if (!(flags[p] & LIGHT) && box[o] < x1 && box[o + 3] > x0 && box[o + 1] < y1 && box[o + 4] > y0 && box[o + 2] < z1 && box[o + 5] > z0) out[n++] = p; } return n; }
  const tied = (a, b) => { for (const t of ties) if (t.hinge && t.on && ((of[t.a] === a && of[t.b] === b) || (of[t.a] === b && of[t.b] === a))) return t; return null; };
  function touchGround(a) {
    const l = a * 6, deepest = hilly ? null : /** @type {number} */ (ground); if (deepest !== null && wbox[l + 1] > deepest) return; if (hilly) { const X = (wbox[l] + wbox[l + 3]) / 2, Z = (wbox[l + 2] + wbox[l + 5]) / 2, r = (wbox[l + 3] - wbox[l] + wbox[l + 5] - wbox[l + 2]) / 4; if (wbox[l + 1] > Math.max(ground(X, Z), ground(X + r, Z), ground(X - r, Z), ground(X, Z + r), ground(X, Z - r)) + 0.5) return; }
    spread(a); const L = parts[a], few = L.length < 8; let k = 0; for (let q = 0; q < L.length && k < 24; q++) {
      const p = L[q], i = p * 3, j = p * 9; if (flags[p] & LIGHT && !few) continue; const g0 = hilly ? ground(at[i], at[i + 2]) : deepest; if (box[p * 6 + 1] > g0 + (hilly ? 0.5 : 0)) continue; begins(p, -1); const was_ = nc_, s0 = ax[j + 1] > 0 ? -half[i] : half[i], s1 = ax[j + 4] > 0 ? -half[i + 1] : half[i + 1], s2 = ax[j + 7] > 0 ? -half[i + 2] : half[i + 2];
      // (Its lowest corner, and of what is small the four lowest: all but those on the far side of the way that reaches up most. On a slope any of its eight may be the one.)
      const e0 = abs(ax[j + 1] * s0), e1 = abs(ax[j + 4] * s1), e2 = abs(ax[j + 7] * s2), up = e0 > e1 && e0 > e2 ? 0 : e1 > e2 ? 1 : 2, many = few ? (hilly ? 8 : 4) : 1;
      for (let c = 0; c < many; c++) { const m = hilly ? c : up === 0 ? c << 1 : up === 1 ? (c & 1) | ((c & 2) << 1) : c, u = m & 1 ? -s0 : s0, v = m & 2 ? -s1 : s1, w = m & 4 ? -s2 : s2, x = at[i] + ax[j] * u + ax[j + 3] * v + ax[j + 6] * w, y = at[i + 1] + ax[j + 1] * u + ax[j + 4] * v + ax[j + 7] * w, z = at[i + 2] + ax[j + 2] * u + ax[j + 5] * v + ax[j + 8] * w, g = hilly ? ground(x, z) : g0; if (!(y < g)) continue; let nx = 0, nz = 0, ny = -1; if (hilly) { nx = (ground(x + 0.5, z) - ground(x - 0.5, z)); nz = (ground(x, z + 0.5) - ground(x, z - 0.5)); const d = 1 / Math.sqrt(1 + nx * nx + nz * nz); nx *= d; nz *= d; ny = -d; } contact(a, -1, x, y, z, nx, ny, nz, (g - y) * -ny, made[p].grip); }
      if (nc_ > was_) { k++; grounded[a] = tick; bump(was_, p, -1); }
    }
  }
  function findContacts() {
    nc_ = 0; pairs = 0; order.length = 0; for (let b = 0; b < MB; b++) if (on[b]) order.push(b); order.sort((a, b) => wbox[a * 6] - wbox[b * 6] || a - b);
    for (let n = 0; n < order.length; n++) {
      const first_ = order[n], f0 = first_ * 6; if (ground !== null && !asleep[first_] && !held[first_]) touchGround(first_);
      for (let m = n + 1; m < order.length; m++) {
        const next = order[m]; if (wbox[next * 6] > wbox[f0 + 3]) break; const a = first_ < next ? first_ : next, b = first_ < next ? next : first_, l = a * 6, o = b * 6; if ((asleep[a] || held[a]) && (asleep[b] || held[b])) continue; if (wbox[o + 1] > wbox[l + 4] || wbox[o + 4] < wbox[l + 1] || wbox[o + 2] > wbox[l + 5] || wbox[o + 5] < wbox[l + 2]) continue;
        // What came out of each other doesn't touch until it has been apart; what hangs on by a seam, not near that seam.
        const kin = !apart[a * MB + b]; if (kin && (tick + a + b) % 5) continue; const t = ties.length ? tied(a, b) : null; if (t && parts[a].length > 12 && parts[b].length > 12) continue; const ka = reaching(a, b, LA), kb = ka ? reaching(b, a, LB) : 0; let met = 0; const from = nc_; if (t) spotOf(of[t.a], t.ax, t.ay, t.az, spot);
        for (let u = 0; u < ka && nc_ - from < 24; u++) { const p = LA[u], e = p * 6; if (t && near2(p) < 1.7) continue; for (let v = 0; v < kb; v++) { const q = LB[v], f = q * 6; if (box[e] > box[f + 3] || box[e + 3] < box[f] || box[e + 1] > box[f + 4] || box[e + 4] < box[f + 1] || box[e + 2] > box[f + 5] || box[e + 5] < box[f + 2] || (t && near2(q) < 1.7)) continue; pairs++; const c = nc_, deep = boxes(a, p, b, q, kin); if (deep > (kin ? 0.05 : 0)) { met++; if (kin) break; bump(c, p, q); } } if (kin && met) break; }
        if (kin) { if (!met) apart[a * MB + b] = apart[b * MB + a] = 1; } else if (met) { if (asleep[a] && speed2(b) > 0.05) wake(a); if (asleep[b] && speed2(a) > 0.05) wake(b); if (fast(a)) grounded[b] = tick; if (fast(b)) grounded[a] = tick; }
      }
    }
  }
  const near2 = (p) => { const x = at[p * 3] - spot.x, y = at[p * 3 + 1] - spot.y, z = at[p * 3 + 2] - spot.z; return Math.sqrt(x * x + y * y + z * z) - Math.max(half[p * 3], half[p * 3 + 1], half[p * 3 + 2]) * 0.5; };

  // ---- ropes, and seams that hold on like hinges
  /**
   * A rope between two places: `a` and `b` are parts (or -1 for the world), and each place is in the frame its part was built in (or of the world). long: m (as far apart as they are now); strong: N that it bears (200 kN, a stout cable). `hinge`: no rope but a joint, that holds both ways. -> the tie; `hulls.untie(it)`.
   */
  function tie(a, from, b, to, { long = null, strong = 2e5, hinge = false, stretch = 0.5 } = {}) {
    const t = { a, sa: a >= 0 ? serial[a] : 0, b, sb: b >= 0 ? serial[b] : 0, ax: from[0], ay: from[1], az: from[2], bx: to[0], by: to[1], bz: to[2], long: 0, strong, work: strong * (hinge ? HULLS.give : stretch), hinge, jx: 0, jy: 0, jz: 0, on: false }; if ((a >= 0 && !used[a]) || (b >= 0 && !used[b]) || (a < 0 && b < 0)) throw new TypeError("tie: one end at least is a part that is there"); if (long === null) { ends(t); long = hinge ? 0 : Math.sqrt((E1.x - E0.x) ** 2 + (E1.y - E0.y) ** 2 + (E1.z - E0.z) ** 2); } t.long = long; ties.push(t); return t;
  }
  const E0 = { x: 0, y: 0, z: 0 }, E1 = { x: 0, y: 0, z: 0 }, ends = (t) => { if (t.a >= 0) spotOf(of[t.a], t.ax, t.ay, t.az, E0); else { E0.x = t.ax; E0.y = t.ay; E0.z = t.az; } if (t.b >= 0) spotOf(of[t.b], t.bx, t.by, t.bz, E1); else { E1.x = t.bx; E1.y = t.by; E1.z = t.bz; } };
  const untie = (t) => { const i = ties.indexOf(t); if (i >= 0) ties.splice(i, 1); return i >= 0; };
  function readyTies() {
    for (let n = ties.length - 1; n >= 0; n--) {
      const t = ties[n]; if ((t.a >= 0 && (!used[t.a] || serial[t.a] !== t.sa)) || (t.b >= 0 && (!used[t.b] || serial[t.b] !== t.sb)) || t.work <= 0) { ties.splice(n, 1); if (t.work <= 0) { ends(t); tell({ what: t.hinge ? "parted" : "rope", x: E0.x, y: E0.y, z: E0.z }); } continue; }
      const a = t.a >= 0 ? of[t.a] : -1, b = t.b >= 0 ? of[t.b] : -1; t.on = false; if (a === b || ((a < 0 || asleep[a] || held[a]) && (b < 0 || asleep[b] || held[b]))) { t.jx = t.jy = t.jz = 0; continue; } ends(t); const dx = E1.x - E0.x, dy = E1.y - E0.y, dz = E1.z - E0.z, far = Math.sqrt(dx * dx + dy * dy + dz * dz); if (!t.hinge && far <= t.long) { t.jx = t.jy = t.jz = 0; continue; } if (t.hinge && far > 1.2) { t.work = 0; continue; }
      t.on = true; t.A = a; t.B = b; t.r = t.r || f64(6); const r = t.r; if (a >= 0) { r[0] = E0.x - pos[a * 3]; r[1] = E0.y - pos[a * 3 + 1]; r[2] = E0.z - pos[a * 3 + 2]; wake(a); } if (b >= 0) { r[3] = E1.x - pos[b * 3]; r[4] = E1.y - pos[b * 3 + 1]; r[5] = E1.z - pos[b * 3 + 2]; wake(b); }
      if (t.hinge) { const k = 0.2 / dt; t.px = dx * k; t.py = dy * k; t.pz = dz * k; const l = Math.sqrt(t.px * t.px + t.py * t.py + t.pz * t.pz); if (l > 3) { t.px *= 3 / l; t.py *= 3 / l; t.pz *= 3 / l; } heft(t); t.jx *= 0.8; t.jy *= 0.8; t.jz *= 0.8; give(t, t.jx, t.jy, t.jz); } else { t.nx = dx / far; t.ny = dy / far; t.nz = dz / far; t.mx = weightAt(t, t.nx, t.ny, t.nz); t.px = Math.min(3, ((far - t.long) * 0.2) / dt); t.jx = 0; }
    }
  }
  const weightAt = (t, x, y, z) => { const r = t.r, k = (t.A >= 0 ? resist(t.A, r[0], r[1], r[2], x, y, z) : 0) + (t.B >= 0 ? resist(t.B, r[3], r[4], r[5], x, y, z) : 0); return k > 0 ? 1 / k : 0; };
  // What a joint has to push to move its two ends apart by so much: all three ways at once, as a push along one turns a long thing so that it gives along the others too.
  const H6 = f64(6);
  function heft(t) {
    const h = H6, r = t.r; h.fill(0); for (let e = 0; e < 2; e++) { const b = e ? t.B : t.A; if (b < 0) continue; const o = b * 9, x = r[e * 3], y = r[e * 3 + 1], z = r[e * 3 + 2], a = iw[o], c = iw[o + 1], d = iw[o + 2], f = iw[o + 4], g = iw[o + 5], k = iw[o + 8], m = im[b]; h[0] += m + z * z * f - 2 * y * z * g + y * y * k; h[1] += y * z * d - z * z * c - x * y * k + x * z * g; h[2] += y * z * c - y * y * d + x * y * g - x * z * f; h[3] += m + z * z * a - 2 * x * z * d + x * x * k; h[4] += x * y * d - x * x * g - y * z * a + x * z * c; h[5] += m + y * y * a - 2 * x * y * c + x * x * f; }
    const [a, b, c, d, e, f] = h, A = d * f - e * e, B = c * e - b * f, C_ = b * e - c * d, D = a * A + b * B + c * C_, k = D > 0 ? 1 / D : 0, q = t.q || (t.q = f64(6)); q[0] = A * k; q[1] = B * k; q[2] = C_ * k; q[3] = (a * f - c * c) * k; q[4] = (b * c - a * e) * k; q[5] = (a * d - b * b) * k;
  }
  const give = (t, x, y, z) => { const r = t.r; if (t.A >= 0 && !held[t.A]) push(t.A, r[0], r[1], r[2], x, y, z); if (t.B >= 0 && !held[t.B]) push(t.B, r[3], r[4], r[5], -x, -y, -z); };
  const V3 = f64(3); function parting(t) { const r = t.r; let x = 0, y = 0, z = 0; if (t.B >= 0) { const b = t.B * 3; x = vel[b] + spin[b + 1] * r[5] - spin[b + 2] * r[4]; y = vel[b + 1] + spin[b + 2] * r[3] - spin[b] * r[5]; z = vel[b + 2] + spin[b] * r[4] - spin[b + 1] * r[3]; } if (t.A >= 0) { const a = t.A * 3; x -= vel[a] + spin[a + 1] * r[2] - spin[a + 2] * r[1]; y -= vel[a + 1] + spin[a + 2] * r[0] - spin[a] * r[2]; z -= vel[a + 2] + spin[a] * r[1] - spin[a + 1] * r[0]; } V3[0] = x; V3[1] = y; V3[2] = z; }
  function pull(t, last) {
    const most_ = t.strong * dt * rules.tough; if (!t.hinge) { parting(t); const u = V3[0] * t.nx + V3[1] * t.ny + V3[2] * t.nz, had = t.jx; let j = had + (u + t.px) * t.mx; j = j < 0 ? 0 : j > most_ ? most_ : j; t.jx = j; const d = j - had; give(t, t.nx * d, t.ny * d, t.nz * d); if (last && j >= most_ && u > 0) t.work -= t.strong * u * dt; return; }
    const ox_ = t.jx, oy_ = t.jy, oz_ = t.jz; parting(t); const q = t.q, u = V3[0] + t.px, v = V3[1] + t.py, w = V3[2] + t.pz; let x = ox_ + q[0] * u + q[1] * v + q[2] * w, y = oy_ + q[1] * u + q[3] * v + q[4] * w, z = oz_ + q[2] * u + q[4] * v + q[5] * w; const l = Math.sqrt(x * x + y * y + z * z), over = l > most_; if (over) { x *= most_ / l; y *= most_ / l; z *= most_ / l; } t.jx = x; t.jy = y; t.jz = z; give(t, x - ox_, y - oy_, z - oz_);
    if (last) { if (over) { parting(t); t.work -= t.strong * Math.sqrt(V3[0] * V3[0] + V3[1] * V3[1] + V3[2] * V3[2]) * dt; } // And it is stiff to bend, which wears it too.
      const a = t.A * 3, b = t.B * 3, A = t.A * 9, B = t.B * 9, ta = t.A >= 0 && !held[t.A], tb = t.B >= 0 && !held[t.B], sx_ = (tb ? spin[b] : 0) - (ta ? spin[a] : 0), sy_ = (tb ? spin[b + 1] : 0) - (ta ? spin[a + 1] : 0), sz_ = (tb ? spin[b + 2] : 0) - (ta ? spin[a + 2] : 0), ia = ta ? (iw[A] + iw[A + 4] + iw[A + 8]) / 3 : 0, ib = tb ? (iw[B] + iw[B + 4] + iw[B + 8]) / 3 : 0, w = (2 * dt) / (ia + ib || 1); t.work -= w * (sx_ * sx_ + sy_ * sy_ + sz_ * sz_) * 0.02; if (ta) { spin[a] += sx_ * w * ia; spin[a + 1] += sy_ * w * ia; spin[a + 2] += sz_ * w * ia; } if (tb) { spin[b] -= sx_ * w * ib; spin[b + 1] -= sy_ * w * ib; spin[b + 2] -= sz_ * w * ib; } }
  }
  function solve() {
    for (let n = 0; n < nc_; n++) { const c = n * CON, j = C[c + 10]; if (!(j > 0)) continue; const a = CA[n], b = CB[n], x = C[c + 6] * j, y = C[c + 7] * j, z = C[c + 8] * j; if (C[c + 13] & 1) push(a, C[c], C[c + 1], C[c + 2], -x, -y, -z); if (C[c + 13] & 2) push(b, C[c + 3], C[c + 4], C[c + 5], x, y, z); }
    for (let r = 0; r < rounds; r++) {
      for (let n = 0; n < ties.length; n++) if (ties[n].on) pull(ties[n], r === rounds - 1);
      for (let n = 0; n < nc_; n++) {
        const c = n * CON, a = CA[n], b = CB[n], A = a * 3, B = b * 3, px = C[c], py = C[c + 1], pz = C[c + 2], qx = C[c + 3], qy = C[c + 4], qz = C[c + 5], nx = C[c + 6], ny = C[c + 7], nz = C[c + 8]; let ux = -(vel[A] + spin[A + 1] * pz - spin[A + 2] * py), uy = -(vel[A + 1] + spin[A + 2] * px - spin[A] * pz), uz = -(vel[A + 2] + spin[A] * py - spin[A + 1] * px); if (b >= 0) { ux += vel[B] + spin[B + 1] * qz - spin[B + 2] * qy; uy += vel[B + 1] + spin[B + 2] * qx - spin[B] * qz; uz += vel[B + 2] + spin[B] * qy - spin[B + 1] * qx; }
        const un = ux * nx + uy * ny + uz * nz, k = 1 / C[c + 11], had = C[c + 10]; let j = (C[c + 9] - un) * k; if (had + j < 0) j = -had; C[c + 10] = had + j; let jx = nx * j, jy = ny * j, jz = nz * j;
        // Rubbing, no more than the press allows.
        const tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz, s = Math.sqrt(tx * tx + ty * ty + tz * tz); if (s > 1e-4) { const f = Math.min(s * k * 0.6, C[c + 12] * C[c + 10]) / s; jx -= tx * f; jy -= ty * f; jz -= tz * f; } if (C[c + 13] & 1) push(a, px, py, pz, -jx, -jy, -jz); if (C[c + 13] & 2) push(b, qx, qy, qz, jx, jy, jz);
      }
    }
    for (let n = 0; n < nc_; n++) { const k = CK[n] & HELD; heldAt[k] = tick; heldKey[k] = CK[n]; heldBy[k] = C[n * CON + 10]; }
  }

  // ---- a step
  function step() {
    tick++; time += dt; for (const S of ships) { S.weighs = tick % 6 === S.id % 6 && S.cells.length > 0; if (S.weighs) S.load.fill(0); } burst();
    for (let b = 0; b < MB; b++) { if (!on[b]) continue; remember(b); if (asleep[b] || held[b]) continue; vel[b * 3 + 1] -= G * dt; if (!sea || !survey(b)) { wet[b] = 0; if (ship[b] >= 0 && ships[ship[b]].cells.length) { W.topmost = -Infinity; flood(ships[ship[b]], b); } continue; } const S = ship[b] >= 0 ? ships[ship[b]] : null; float(b, S && b === S.hull ? S : null); if (S && S.cells.length) flood(S, b); if (S && b === S.hull && S.weighs) { backbone(S); loosen(S); } }
    for (const S of ships) { let v = 0; for (const R of S.rooms) if (R.body === S.hull) v += R.water; S.inside = v * THICK; } tear(); bumps.length = 0; findContacts(); readyTies(); solve();
    for (const e of bumps) { if (used[e.p] && serial[e.p] === e.sp) { staved(e.p, e); hurt(e.p, e.x, e.y, e.z, -e.nx, -e.ny, -e.nz, e.E); } if (e.q >= 0 && used[e.q] && serial[e.q] === e.sq) { staved(e.q, e); hurt(e.q, e.x, e.y, e.z, e.nx, e.ny, e.nz, e.E); } } if (bumps.length) { let top = bumps[0]; for (const e of bumps) if (e.E > top.E) top = e; tell({ what: "bump", x: top.x, y: top.y, z: top.z, energy: top.E }); }
    for (let b = 0; b < MB; b++) {
      if (!on[b] || asleep[b] || held[b]) continue; const i = b * 3, q = b * 4, k = glide[b] < 1 ? 1 : 1 / (1 + dt * (0.03 + airy[b] * im[b] * (1 - wet[b]) * Math.sqrt(vel[i] ** 2 + vel[i + 1] ** 2 + vel[i + 2] ** 2))), w2 = spin[i] ** 2 + spin[i + 1] ** 2 + spin[i + 2] ** 2, lim = w2 > 144 ? 12 / Math.sqrt(w2) : 1; for (let a = 0; a < 3; a++) { vel[i + a] *= k; spin[i + a] *= lim / (1 + dt * 0.03); }
      const v2 = vel[i] ** 2 + vel[i + 1] ** 2 + vel[i + 2] ** 2; if (v2 > 3600) { const c = 60 / Math.sqrt(v2); vel[i] *= c; vel[i + 1] *= c; vel[i + 2] *= c; clipped++; } else if (!(v2 >= 0)) { drop(b); continue; } for (let a = 0; a < 3; a++) pos[i + a] += vel[i + a] * dt;
      const x = (spin[i] * dt) / 2, y = (spin[i + 1] * dt) / 2, z = (spin[i + 2] * dt) / 2, a = quat[q], c = quat[q + 1], d = quat[q + 2], e = quat[q + 3], n0 = a + x * e + y * d - z * c, n1 = c + y * e + z * a - x * d, n2 = d + z * e + x * c - y * a, n3 = e - x * a - y * c - z * d, l = 1 / Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3); quat[q] = n0 * l; quat[q + 1] = n1 * l; quat[q + 2] = n2 * l; quat[q + 3] = n3 * l; place(b);
      if (tick - grounded[b] < 3 && speed2(b) < 0.004) { calm[b] += dt; if (calm[b] > 1.2) { asleep[b] = 1; for (let n = 0; n < 3; n++) vel[i + n] = spin[i + n] = 0; } } else calm[b] = 0;
    }
    tear(); if (tick % 30 === 0) tidy();
  }
  // Planks that are run onto something are stove in before they go altogether (tuned: a square metre for 4 MJ).
  const staved = (p, e) => { if (slot[p] >= 0 && e.E > 2e4) hole(p, e.x, e.y, e.z, Math.min(0.5, e.E / 4e6)); };
  function tidy() { if (count <= most) return; const L = []; for (let b = 0; b < MB; b++) if (on[b] && !held[b] && parts[b].length < 4) L.push([b, (asleep[b] ? -1e6 : 0) + born[b] / 2 + 40 * Math.min(10, 0.01 / im[b])]); L.sort((p, q) => p[1] - q[1] || p[0] - q[0]); for (const [b] of L) { if (count <= most) break; drop(b); } }

  // ---- what others ask
  const met = { part: -1, body: -1, share: 1, thick: 0, past: 1 };
  /** The first part on the way from (x, y, z) along (dx, dy, dz): `{ part, body, share (0 to 1 of the way), past (where it is out again), thick (of the way, how much of its stuff lies in it) }`, or null. `past`: a part it is to go by. */
  function meet(x, y, z, dx, dy, dz, past = -1) {
    let best = 1, found = -1, thick = 0; const X0 = Math.min(x, x + dx), X1 = Math.max(x, x + dx), Y0 = Math.min(y, y + dy), Y1 = Math.max(y, y + dy), Z0 = Math.min(z, z + dz), Z1 = Math.max(z, z + dz);
    for (let b = 0; b < MB; b++) { const l = b * 6; if (!on[b] || wbox[l] > X1 || wbox[l + 3] < X0 || wbox[l + 1] > Y1 || wbox[l + 4] < Y0 || wbox[l + 2] > Z1 || wbox[l + 5] < Z0) continue; spread(b); const L = parts[b]; for (let q = 0; q < L.length; q++) { const p = L[q], o = p * 6; if (p === past || flags[p] & THIN || box[o] > X1 || box[o + 3] < X0 || box[o + 1] > Y1 || box[o + 4] < Y0 || box[o + 2] > Z1 || box[o + 5] < Z0) continue; const i = p * 3, j = p * 9, ex = x - at[i], ey = y - at[i + 1], ez = z - at[i + 2]; let t0 = 0, t1 = Infinity; for (let a = 0; a < 3 && t0 <= t1; a++) { const u = ax[j + a * 3], v = ax[j + a * 3 + 1], w = ax[j + a * 3 + 2], e = ex * u + ey * v + ez * w, d = dx * u + dy * v + dz * w, h = half[i + a]; if (abs(d) < 1e-9) { if (abs(e) > h) t1 = -1; } else { const q0 = (-h - e) / d, q1 = (h - e) / d; t0 = Math.max(t0, Math.min(q0, q1)); t1 = Math.min(t1, Math.max(q0, q1)); } } if (t0 <= t1 && t0 < best) { best = t0; found = p; thick = t1 - t0; } } }
    if (found < 0) return null; met.part = found; met.body = of[found]; met.share = best; met.past = best + thick; met.thick = thick * Math.min(1, bulk[found] / (half[found * 3] * half[found * 3 + 1] * half[found * 3 + 2] * 8)); return met;
  }
  const hulls = {
    /** One step of the world, `stepTime` seconds. The sea is the game's to step. */
    step, launch, add, tie, untie, blast, hurt, hole, meet, drop, spread,
    /** A push of (jx, jy, jz) N·s on a body, at a place in the world. */
    kick(b, jx, jy, jz, x, y, z) { if (!on[b] || held[b]) return; wake(b); push(b, x - pos[b * 3], y - pos[b * 3 + 1], z - pos[b * 3 + 2], jx, jy, jz); },
    /** A place on a ship, in her own frame, in the world now. */
    spot(S, x, y, z, out = { x: 0, y: 0, z: 0 }) { return S.hull < 0 ? null : spotOf(S.hull, x, y, z, out); },
    /** And a place in the world in her own frame. */
    back(S, x, y, z, out = { x: 0, y: 0, z: 0 }) { return S.hull < 0 ? null : backOf(S.hull, x, y, z, out); },
    /** The same for any body: a place in the frame it was built in, in the world. */
    placeOf: spotOf,
    /** Lets so many kg of water out of her, the lowest room first. */
    pump(S, kg) { let v = kg / THICK; for (const R of [...S.rooms].sort((a, b) => b.water - a.water)) { if (R.body !== S.hull) continue; const q = Math.min(v, R.water); R.water -= q; v -= q; } return kg - v * THICK; },
    /** Every shot hole stopped, and pumped dry. What is gone stays gone. */
    mend(S) { S.holes.length = 0; for (const c of S.cells) c.water = 0; for (const R of S.rooms) R.water = 0; frame(S); },
    /** Takes parts off for good, as somebody with an axe does. */
    shed(list) { for (const p of list) if (used[p]) { const b = of[p]; parts[b].splice(parts[b].indexOf(p), 1); lose(p); torn[b] = 1; wake(b); } tear(); },
    /** The part of a ship that was number `i` of her list (with both sides written out), or -1 when it is gone. */
    partOf(S, i) { return there(S, i); },
    /** Is the water round (x, z) inside a hull that is dry there, as far as `wide` metres to each side? For fried-sea-mesh's `skip`: no sea is to be seen in an open hold. */
    dry(x, z, wide = 0.7) { if (!sea) return false; for (const S of ships) { const b = S.hull, l = b * 6; if (b < 0 || !on[b] || wbox[l] > x - wide || wbox[l + 3] < x + wide || wbox[l + 2] > z - wide || wbox[l + 5] < z + wide || !S.cells.length) continue; const y = sea.level(x, z); let in_ = true; for (let c = 0; c < 5 && in_; c++) { backOf(b, x + (c === 1 ? wide : c === 2 ? -wide : 0), y, z + (c === 3 ? wide : c === 4 ? -wide : 0), here); in_ = here.y > S.plan.bottomAt(here.x, here.z) && here.y < S.plan.lidAt(here.x, here.z); } if (!in_) continue; backOf(b, x, y, z, here); for (const R of S.rooms) if (R.body === b && here.x >= S.plan.rings[R.from].x && here.x <= S.plan.rings[R.to + 1].x && R.level < y - 0.15) return true; } return false; },
    /** The heaviest body there is, -1 for none. */
    heaviest() { let b = -1, m = 0; for (let i = 0; i < MB; i++) if (on[i] && !held[i] && 1 / im[i] > m) { m = 1 / im[i]; b = i; } return b; },
    /** Changes how it feels: any of haste, tough, fling, hinge, ram. */
    set(next) { for (const k of Object.keys(next || {})) { if (!(k in rules)) throw new TypeError(`fried-hulls: there is no ${k}; it takes ${Object.keys(rules).join(", ")}`); if (!(next[k] >= 0 && next[k] < 1e6) || (k === "tough" && !(next[k] > 0)) || (k === "hinge" && next[k] >= 1)) throw new RangeError(`fried-hulls: ${k} is ${JSON.stringify(next[k])}; it is a number from 0 up${k === "hinge" ? " and under 1" : ""}`); rules[k] = next[k]; } return hulls; },
    /** What it is set to now. */
    get feel() { return { ...rules }; },
    /** What happened, for the eye and the ear: { what: "hit" | "smash" | "snap" | "torn" | "back" | "parted" | "rope" | "bump" | "blast" | "splash", x, y, z, ... }. The game empties it; of what nobody reads, the last 400 are kept. */
    events, tell, ships, ties, stepTime: dt, sea, ground, roll, matter: known,
    get time() { return time; }, /** How many bodies there are. */ get count() { return count; }, /** Another number whenever something has come apart. */ get changed() { return changed; }, get contacts() { return nc_; }, get pairs() { return pairs; }, /** How often something had to be held back from flying faster than 60 m/s. */ get clipped() { return clipped; }, /** How many parts blasts have still to get to. */ get due() { return blasts.reduce((n, b) => n + b.list.length - b.next, 0); },
    // The numbers themselves, by body (b) or by part (p), for who draws them or plays with them. `at`, `ax` and `box` of parts are fresh after spread(b).
    on, held, asleep, pos, quat, was, before, rot, vel, spin, cm, mass, im, wet, glide, ship, parts, of, used, serial, rest, axes, half, corners, color, mark, hp, flags, made, at, ax, box, wbox,
  };
  if (feel) hulls.set(feel); return hulls;
}
const ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1], SIX = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];

/**
 * A battle nobody sees, for while a game is loading: a browser runs code slowly the first few times, and the first blast of a game would stutter. `plan`: the largest ship there will be; `options`: as createHulls has them. Takes a tenth of a second or two.
 * It touches nothing that is in the game: `sea` is looked at and not stepped.
 */
export function rehearse(plan, { times = 3, ...options } = {}) {
  for (let n = 0; n < times; n++) { const h = createHulls({ bodies: 120, parts: Math.max(2048, plan.parts.length * 3), ...options, seed: n + 1 }), S = h.launch(plan), b = S.hull; for (let i = 0; i < 6; i++) h.step(); const o = b * 3; h.blast(h.pos[o] + plan.long * 0.2 * (n - 1), h.pos[o + 1], h.pos[o + 2], { powder: 40 * (1 + 3 * n) }); for (let i = 0; i < 40; i++) h.step(); }
}
