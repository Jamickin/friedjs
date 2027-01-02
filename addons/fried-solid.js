// fried-solid.js -- optional addon: things with corners.
//
// Planks, crates, hulls, cannonballs: they fall, lie on each other, stack,
// slide, tip over and turn. `fried-body` is for what is round and alone (a ball,
// a slime, a car); this is for what has edges and lies on other things. Rules
// only: no picture, no clock, no Math.random. Runs in Node.
//
//   import { createSolids } from "./fried-solid.js";
//   const solids = createSolids({ ground: { height: (x) => 0 } });
//   const crate = solids.add({ x: 0, y: 3, w: 1, h: 1, density: 300 });
//   const ball = solids.add({ x: -9, y: 1, radius: 0.1, density: 7200, vx: 90 });
//   solids.step((a, b, at) => thud(at.hard));       // in every step of the game
//   solids.at(crate, alpha, seen);                  // in every picture
//
// Metres, seconds, kilograms, newtons, radians; y up, angles and spin
// anticlockwise. The picture is a slice: `deep` is how far a thing goes into
// it, so a plank's weight is its area times `deep` times `density`.
//
// How it works, in three sieves. A list of all of them from left to right finds
// who is near whom; the box round each part throws out most of what is left;
// only then are corners compared with edges. What touches pushes back like a
// stiff damped spring, worked out in `slices` small pieces of each step, and
// starts from what it pushed with a step ago: that is what keeps a stack still.
// Only plus, minus, times, divide and the square root are used, so the same
// calls give the same path in any browser.

/** What a part is when nothing is said: wood of 600 kg/m³, one metre deep. */
export const SOLID = Object.freeze({ density: 600, deep: 1, grip: 0.5, bounce: 0.1 });

const MARGIN = 0.02, SLOP = 0.004;        // m: so near counts as about to touch; so deep they may lie in each other
const STILL = 0.05, FASTEST = 1e4, SPREAD = 64;
const PUSH_OUT = 3;                       // m/s: no faster are two taken out of each other

// Sine and cosine out of plus and times: Math.sin isn't the same to the last digit in every browser.
const WAY = { sin: 0.5, cos: 0.5 };
function turnTo(a) {
  const q = Math.round(a / 1.5707963267948966), x = a - q * 1.5707963267948966, z = x * x, k = ((q % 4) + 4) % 4;
  const s = x * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 - z / 39916800))))), c = 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z / 479001600)))));
  WAY.sin = k === 0 ? s : k === 1 ? c : k === 2 ? -s : -c; WAY.cos = k === 0 ? c : k === 1 ? -s : k === 2 ? -c : s;
}

/** A box round (x, y), as points: anticlockwise, as every shape here. */
export const box = (w, h, x = 0, y = 0) => [x - w / 2, y - h / 2, x + w / 2, y - h / 2, x + w / 2, y + h / 2, x - w / 2, y + h / 2];

/** Area, middle and how hard it is to turn (per kg, about its middle) of a shape: `{ points }` or `{ x, y, radius }`. */
export function measure(shape) {
  if (shape.radius > 0) { const r = shape.radius; return { area: 3.141592653589793 * r * r, x: shape.x || 0, y: shape.y || 0, turns: (r * r) / 2 }; }
  const p = shape.points, n = p.length, ox = p[0], oy = p[1]; let area = 0, x = 0, y = 0, I = 0;
  for (let i = 2; i + 3 < n; i += 2) {
    const ax = p[i] - ox, ay = p[i + 1] - oy, bx = p[i + 2] - ox, by = p[i + 3] - oy, t = (ax * by - ay * bx) / 2;
    area += t; x += (t * (ax + bx)) / 3; y += (t * (ay + by)) / 3; I += (t * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by)) / 6;
  }
  if (!(area > 0)) return { area, x: ox, y: oy, turns: 0 };
  x /= area; y /= area; return { area, x: ox + x, y: oy + y, turns: I / area - x * x - y * y };
}

// The points as they are to be: numbers, anticlockwise, every corner outward.
function checked(points, what) {
  const p = Array.from(points, Number), n = p.length;
  if (n < 6 || n % 2 || p.some((v) => v !== v || Math.abs(v) > 1e9)) throw new TypeError(`${what}: points is a list of x, y, x, y, ... with three corners or more`);
  if (n / 2 > 16) throw new RangeError(`${what}: a shape has 16 corners at most, this one has ${n / 2}; make it of several`);
  if (measure({ points: p }).area < 0) for (let i = 0, j = n - 2; i < j; i += 2, j -= 2) { [p[i], p[j]] = [p[j], p[i]]; [p[i + 1], p[j + 1]] = [p[j + 1], p[i + 1]]; }
  if (!(measure({ points: p }).area > 1e-9)) throw new RangeError(`${what}: these points have no area between them`);
  for (let i = 0; i < n; i += 2) {
    const ax = p[(i + 2) % n] - p[i], ay = p[(i + 3) % n] - p[i + 1], bx = p[(i + 4) % n] - p[(i + 2) % n], by = p[(i + 5) % n] - p[(i + 3) % n];
    if (ax * by - ay * bx < -1e-7 * (Math.abs(ax) + Math.abs(ay)) * (Math.abs(bx) + Math.abs(by))) throw new RangeError(`${what}: the corner at ${p[(i + 2) % n]}, ${p[(i + 3) % n]} points inward; make it of several shapes that don't`);
  }
  return p;
}

// Which edges of a thing made of parts are covered by a neighbour all the way: nothing can touch those, and a crate that slides over the seam must not catch on them.
function findInner(shapes) {
  const B = shapes.map(({ points: p }) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; if (p) for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01]; });
  for (let at = 0; at < shapes.length; at++) {
    const s = shapes[at], A = B[at]; s.inner = []; if (!s.points) continue; const p = s.points, n = p.length, beside = shapes.filter((o, k) => o !== s && o.points && A[0] <= B[k][2] && B[k][0] <= A[2] && A[1] <= B[k][3] && B[k][1] <= A[3]);
    for (let i = 0; i < n; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[(i + 2) % n] - ax, ey = p[(i + 3) % n] - ay, L = Math.sqrt(ex * ex + ey * ey); let covered = 0;
      for (const o of beside) {
        const q = o.points, m = q.length;
        for (let j = 0; j < m; j += 2) {
          const bx = q[j] - ax, by = q[j + 1] - ay, cx = q[(j + 2) % m] - ax, cy = q[(j + 3) % m] - ay, d0 = (bx * ey - by * ex) / L, d1 = (cx * ey - cy * ex) / L;
          if (Math.abs(d0) > 2e-3 || Math.abs(d1) > 2e-3) continue;
          const t0 = (bx * ex + by * ey) / L, t1 = (cx * ex + cy * ey) / L; if (t1 < t0) covered += Math.max(0, Math.min(L, t0) - Math.max(0, t1));
        }
      }
      s.inner.push(covered >= L * 0.99);
    }
    s.seams = s.inner.includes(true);
  }
}

/** @param {{ step?: number, slices?: number, gravity?: number, rest?: number, ground?: any, meet?: any }} [options] */
export function createSolids({ step: dt = 1 / 60, slices = 4, gravity = 9.81, rest = 0.5, ground = null, meet = null } = {}) {
  if (!(dt > 0 && dt <= 0.1)) throw new RangeError(`createSolids: step is ${dt}; it is how many seconds one step covers, 0.1 at most: 1 / 60`);
  if (!(slices >= 1 && slices <= 32)) throw new RangeError(`createSolids: slices is ${slices}; it is 1 to 32, normally 4`);
  slices = Math.round(slices); const h = dt / slices;
  /** @type {any[]} */ const list = [], /** @type {any[]} */ row = [];        // row: the same ones from left to right
  /** @type {Map<number, any>} */ const known = new Map();                     // the pairs of parts that are near each other
  /** @type {any[]} */ const live = [], spare = [], /** @type {any[]} */ quick = [];
  let steps = 0, shapeIds = 0, naps = 0, working = false;
  const heightOf = ground && ground.height, slopeOf = ground && ground.slope, surfaceOf = ground && ground.surface;
  /** @type {any} */ const EARTH = { id: 0, held: true, earth: true, x: 0, y: 0, vx: 0, vy: 0, spin: 0, w: 0, iw: 0, row: 0, rowAt: 0, shapes: [], asleep: false, mass: Infinity };
  const EARTH_SHAPE = { id: 0, body: EARTH };

  const heightAt = (x) => { const y = heightOf(x); return y === y ? y : -1e15; };
  const slopeAt = (x) => { const s = slopeOf ? slopeOf(x) : (heightAt(x + 0.01) - heightAt(x - 0.01)) / 0.02; return s > 50 ? 50 : s < -50 ? -50 : s === s ? s : 0; };

  // ---- what a thing is made of
  function part(o, from) {
    const s = { points: null, radius: 0, x: 0, y: 0, density: 0, deep: 0, grip: 0, bounce: 0, ...o }; if (s.size !== undefined) s.size = 0;          // (fried-float's note of its area: a piece of a part has another)
    for (const k of ["density", "deep", "grip", "bounce"]) { const v = o[k] ?? from[k] ?? (k === "deep" && o.radius > 0 ? (o.radius * 4) / 3 : SOLID[k]); if (!(v >= 0 && v < 1e9) || (!v && (k === "density" || k === "deep"))) throw new TypeError(`add: ${k} is ${JSON.stringify(v)}; it is a number${k === "density" ? ", kg in a cubic metre" : k === "deep" ? ", metres into the picture" : ""}`); s[k] = v; }
    if (s.radius) { if (!(s.radius > 0 && s.radius < 1e6)) throw new TypeError(`add: radius is ${JSON.stringify(s.radius)}; it is metres`); s.points = null; } else s.points = checked(s.points || [], "add");
    return s;
  }
  const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false });
  // Its weight, its middle and how hard it is to turn, out of its parts. What is only for reckoning is kept out of sight, so that JSON puts away what matters.
  function make(b, shapes) {
    let m = 0, x = 0, y = 0, I = 0; const ms = shapes.map((s) => { const q = measure(s), w = q.area * s.density * s.deep; m += w; x += w * q.x; y += w * q.y; return [q, w]; });
    x /= m; y /= m; for (const [q, w] of ms) I += w * (q.turns + (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y));
    b.shapes = shapes; b.mass = m; b.turns = I; b.cx = x; b.cy = y; let far = 0, small = Infinity;
    for (const s of shapes) {
      hide(s, "id", ++shapeIds); hide(s, "body", b); hide(s, "x0", 0); hide(s, "y0", 0); hide(s, "x1", 0); hide(s, "y1", 0); hide(s, "inner", []); hide(s, "seams", false);
      const p = s.points ? s.points : [s.x, s.y], n = p.length, at = new Float64Array(n), face = new Float64Array(n); let lx = Infinity, hx = -Infinity, ly = Infinity, hy = -Infinity;
      for (let i = 0; i < n; i += 2) { at[i] = p[i] - x; at[i + 1] = p[i + 1] - y; lx = Math.min(lx, p[i]); hx = Math.max(hx, p[i]); ly = Math.min(ly, p[i + 1]); hy = Math.max(hy, p[i + 1]); far = Math.max(far, Math.sqrt(at[i] * at[i] + at[i + 1] * at[i + 1]) + s.radius); }
      if (s.points) for (let i = 0; i < n; i += 2) { const ex = p[(i + 2) % n] - p[i], ey = p[(i + 3) % n] - p[i + 1], L = Math.sqrt(ex * ex + ey * ey); face[i] = ey / L; face[i + 1] = -ex / L; }
      small = Math.min(small, s.radius || Math.min(hx - lx, hy - ly) / 2);
      hide(s, "own", at); hide(s, "ownFace", face); hide(s, "pts", new Float64Array(n)); hide(s, "face", new Float64Array(n));
    }
    if (shapes.length > 1) findInner(shapes); else if (shapes[0].points) shapes[0].inner = shapes[0].points.map(() => false);
    b.radius = far; b.small = small;
  }
  // Where its parts are now, and the box round each.
  function put(b) {
    turnTo(b.angle); const c = WAY.cos, s = WAY.sin; b.c = c; b.s = s; let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
    for (let k = 0; k < b.shapes.length; k++) {
      const sh = b.shapes[k], o = sh.own, f = sh.ownFace, p = sh.pts, q = sh.face, r = sh.radius; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < o.length; i += 2) { const x = b.x + o[i] * c - o[i + 1] * s, y = b.y + o[i] * s + o[i + 1] * c; p[i] = x; p[i + 1] = y; q[i] = f[i] * c - f[i + 1] * s; q[i + 1] = f[i] * s + f[i + 1] * c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      sh.x0 = x0 - r; sh.y0 = y0 - r; sh.x1 = x1 + r; sh.y1 = y1 + r;
      if (sh.x0 < X0) X0 = sh.x0; if (sh.y0 < Y0) Y0 = sh.y0; if (sh.x1 > X1) X1 = sh.x1; if (sh.y1 > Y1) Y1 = sh.y1;
    }
    b.x0 = X0; b.y0 = Y0; b.x1 = X1; b.y1 = Y1;
  }
  const num = (v, or) => (typeof v === "number" && v === v ? (v > 1e9 ? 1e9 : v < -1e9 ? -1e9 : v) : or);
  // Whatever the game wrote into it: numbers again, and not beyond all bounds.
  function mend(b) {
    b.x = num(b.x, b.wasX); b.y = num(b.y, b.wasY); b.angle = num(b.angle, 0); b.vx = num(b.vx, 0); b.vy = num(b.vy, 0); b.spin = num(b.spin, 0);
    if (Math.abs(b.x) > 1e9) b.x = Math.sign(b.x) * 1e9; if (Math.abs(b.y) > 1e9) b.y = Math.sign(b.y) * 1e9; if (Math.abs(b.angle) > 1e9) b.angle = 0;
    const v2 = b.vx * b.vx + b.vy * b.vy; if (v2 > FASTEST * FASTEST) { const k = v2 < Infinity ? FASTEST / Math.sqrt(v2) : 0; b.vx *= k; b.vy *= k; }
    const most = FASTEST / Math.max(b.radius, 0.1); if (Math.abs(b.spin) > most) b.spin = Math.sign(b.spin) * most;
  }

  // ---- who touches whom, and where: (nx, ny) from the first to the second, and up to two points
  const M = { n: 0, nx: 0.5, ny: 0.5, x0: 0.5, y0: 0.5, s0: 0.5, i0: 0, x1: 0.5, y1: 0.5, s1: 0.5, i1: 0 }, F = { gap: 0.5, edge: 0 };
  function againstSeam(s, nx, ny) { const f = s.face; let k = 0, turned = Infinity; for (let i = 0; i < f.length; i += 2) { const d = f[i] * nx + f[i + 1] * ny; if (d < turned) { turned = d; k = i; } } return turned < -0.7 && s.inner[k >> 1]; }
  // The edge of `a` that `b` is furthest outside of. An edge that lies against a neighbour can keep two apart, and is never what they touch.
  function furthest(a, b) {
    const p = a.pts, f = a.face, q = b.pts, inner = a.inner; let best = -Infinity, edge = -1, apart = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const nx = f[i], ny = f[i + 1]; let low = Infinity; for (let j = 0; j < q.length; j += 2) { const d = (q[j] - p[i]) * nx + (q[j + 1] - p[i + 1]) * ny; if (d < low) low = d; }
      if (low > MARGIN) { F.gap = low; F.edge = i; return; } if (low > apart) apart = low; if (low > best && !inner[i >> 1] && !(b.seams && againstSeam(b, nx, ny))) { best = low; edge = i; }
    }
    F.gap = best; F.edge = edge;
  }
  function corners(a, b) {
    furthest(a, b); const ga = F.gap, ea = F.edge; if (ga > MARGIN) return; furthest(b, a); const gb = F.gap, eb = F.edge; if (gb > MARGIN || (ea < 0 && eb < 0)) return;
    const flip = ea < 0 || (eb >= 0 && gb > ga + 0.1 * SLOP), r = flip ? b : a, o = flip ? a : b, e = flip ? eb : ea, p = r.pts, n = p.length, q = o.pts, m = q.length, nx = r.face[e], ny = r.face[e + 1];
    let k = 0, turned = Infinity; for (let i = 0; i < m; i += 2) { const d = o.face[i] * nx + o.face[i + 1] * ny; if (d < turned) { turned = d; k = i; } }
    // The edge of the other that looks most against it, cut off where this one ends.
    const k1 = (k + 2) % m, ax = p[e], ay = p[e + 1], tx = -ny, ty = nx, long = (p[(e + 2) % n] - ax) * tx + (p[(e + 3) % n] - ay) * ty;
    let ux = q[k], uy = q[k + 1], vx = q[k1], vy = q[k1 + 1]; const tu = (ux - ax) * tx + (uy - ay) * ty, tv = (vx - ax) * tx + (vy - ay) * ty, d = tu - tv;
    if (tu < 0 || tv > long) return; const bx = ux, by = uy, gx = vx - ux, gy = vy - uy;
    if (d > 1e-12) { if (tu > long) { const t = (tu - long) / d; ux = bx + gx * t; uy = by + gy * t; } if (tv < 0) { const t = tu / d; vx = bx + gx * t; vy = by + gy * t; } }
    const su = (ux - ax) * nx + (uy - ay) * ny, sv = (vx - ax) * nx + (vy - ay) * ny, way = (flip ? 4096 : 0) + e * 64 + k * 2;
    M.nx = flip ? -nx : nx; M.ny = flip ? -ny : ny;
    // (the point is half way between the two surfaces)
    if (su <= MARGIN) { M.x0 = ux - (nx * su) / 2; M.y0 = uy - (ny * su) / 2; M.s0 = su; M.i0 = way; M.n = 1; }
    if (sv <= MARGIN && d > 1e-9) { if (M.n) { M.x1 = vx - (nx * sv) / 2; M.y1 = vy - (ny * sv) / 2; M.s1 = sv; M.i1 = way + 1; M.n = 2; } else { M.x0 = vx - (nx * sv) / 2; M.y0 = vy - (ny * sv) / 2; M.s0 = sv; M.i0 = way + 1; M.n = 1; } }
  }
  const one = (nx, ny, x, y, gap) => { M.nx = nx; M.ny = ny; M.x0 = x; M.y0 = y; M.s0 = gap; M.i0 = 1; M.n = 1; };
  function balls(a, b) {
    const dx = b.pts[0] - a.pts[0], dy = b.pts[1] - a.pts[1], d = Math.sqrt(dx * dx + dy * dy), gap = d - a.radius - b.radius; if (gap > MARGIN) return;
    const nx = d > 1e-9 ? dx / d : 0, ny = d > 1e-9 ? dy / d : 1; one(nx, ny, a.pts[0] + nx * (a.radius + gap / 2), a.pts[1] + ny * (a.radius + gap / 2), gap);
  }
  function ballOn(a, b) {                                   // `a` has corners, `b` is the ball
    const p = a.pts, f = a.face, n = p.length, x = b.pts[0], y = b.pts[1], r = b.radius; let best = -Infinity, e = -1, all = -Infinity;
    for (let i = 0; i < n; i += 2) { const d = (x - p[i]) * f[i] + (y - p[i + 1]) * f[i + 1]; if (d > r + MARGIN) return; if (d > all) all = d; if (d > best && !a.inner[i >> 1]) { best = d; e = i; } }
    if (e < 0) return; if (all > 0 && best <= 0) return;      // (it is beside this part, over a seam: the neighbour has it)
    const ax = p[e], ay = p[e + 1], bx = p[(e + 2) % n], by = p[(e + 3) % n], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey; let t = ((x - ax) * ex + (y - ay) * ey) / L2; if (best > 0 && a.inner[t < 0 ? ((e - 2 + n) % n) >> 1 : t > 1 ? ((e + 2) % n) >> 1 : e >> 1]) return;
    let nx = f[e], ny = f[e + 1], gap = best - r;
    if (best > 0 && (t < 0 || t > 1)) { t = t < 0 ? 0 : 1; const dx = x - ax - ex * t, dy = y - ay - ey * t, d = Math.sqrt(dx * dx + dy * dy); gap = d - r; if (gap > MARGIN) return; if (d > 1e-9) { nx = dx / d; ny = dy / d; } }
    one(nx, ny, x - nx * (r + gap / 2), y - ny * (r + gap / 2), gap);
  }
  function onEarth(s) {                                     // the ground comes first: (nx, ny) up out of it
    const p = s.pts, r = s.radius; M.n = 0;
    if (r) { const g = slopeAt(p[0]), L = Math.sqrt(1 + g * g), gap = (p[1] - heightAt(p[0])) / L - r; if (gap <= MARGIN) one(-g / L, 1 / L, p[0] + (g / L) * (r + gap / 2), p[1] - (r + gap / 2) / L, gap); return; }
    let low = Infinity, k = -1, far = 0, k1 = -1;
    for (let i = 0; i < p.length; i += 2) { const d = p[i + 1] - heightAt(p[i]); if (d < low) { low = d; k = i; } }
    if (low > MARGIN * 2) return; const g = slopeAt(p[k]), L = Math.sqrt(1 + g * g); let gap = low / L; if (gap > MARGIN) return;
    one(-g / L, 1 / L, p[k], p[k + 1] - low / 2, gap); M.i0 = k;
    for (let i = 0; i < p.length; i += 2) { const d = Math.abs(p[i] - p[k]); if (i !== k && d > far && (p[i + 1] - heightAt(p[i])) / L <= MARGIN) { far = d; k1 = i; } }
    if (k1 >= 0) { const d = p[k1 + 1] - heightAt(p[k1]); M.x1 = p[k1]; M.y1 = p[k1 + 1] - d / 2; M.s1 = d / L; M.i1 = k1; M.n = 2; }
  }
  const point = () => ({ id: -1, ax: 0.5, ay: 0.5, bx: 0.5, by: 0.5, gap: 0.5, jn: 0.5, jt: 0.5, top: 0.5, mn: 0.5, mt: 0.5, rv: 0.5 });
  const meeting = () => ({ key: 0, a: null, b: null, sa: null, sb: null, ra: 0, rb: 0, n: 0, nx: 0.5, ny: 0.5, grip: 0.5, bounce: 0.5, belt: 0.5, off: false, fresh: true, seen: 0, touches: false, p: [point(), point()], x: 0.5, y: 0.5 });

  // Two parts are near: what they are to each other now. Keeps what each point pushed with a step ago.
  function near(sa, sb, earth) {
    M.n = 0; if (earth) onEarth(sb); else if (sa.radius) { if (sb.radius) balls(sa, sb); else { ballOn(sb, sa); M.nx = -M.nx; M.ny = -M.ny; } } else if (sb.radius) ballOn(sa, sb); else corners(sa, sb);
    const key = sa.id * 67108864 + sb.id; let c = known.get(key);
    if (!M.n) { if (c && c.off && !earth && sa.x0 < sb.x1 && sb.x0 < sa.x1 && sa.y0 < sb.y1 && sb.y0 < sa.y1) { c.seen = steps; c.n = 0; } return; }
    if (!c) { c = spare.pop() || meeting(); c.key = key; c.a = sa.body; c.b = sb.body; c.sa = sa; c.sb = sb; c.off = false; c.fresh = true; c.n = 0; c.p[0].id = c.p[1].id = -1; known.set(key, c); live.push(c); }
    c.seen = steps; const p0 = c.p[0], p1 = c.p[1], o0 = c.n > 0 ? p0.id : -1, o1 = c.n > 1 ? p1.id : -1, n0 = p0.jn, t0 = p0.jt, n1 = p1.jn, t1 = p1.jt;
    c.n = M.n; c.nx = M.nx; c.ny = M.ny; c.belt = 0; let g = Math.sqrt(sa.grip * sb.grip || 0), e = Math.max(sa.bounce, sb.bounce);
    if (earth) { const on = surfaceOf && surfaceOf(M.x0, sb.body); g = sb.grip * num(on && on.grip, 1); e = Math.min(1, sb.bounce * num(on && on.bounce, 1)); c.belt = num(on && on.vx, 0); }
    c.grip = g; c.bounce = Math.min(1, e);
    fill(c, p0, M.x0, M.y0, M.s0, M.i0, o0, o1, n0, t0, n1, t1); if (M.n > 1) fill(c, p1, M.x1, M.y1, M.s1, M.i1, o0, o1, n0, t0, n1, t1);
  }
  function fill(c, p, x, y, gap, id, o0, o1, n0, t0, n1, t1) {
    p.id = id; p.ax = x - c.a.x; p.ay = y - c.a.y; p.bx = x - c.b.x; p.by = y - c.b.y; p.gap = gap; p.top = 0;
    if (id === o0) { p.jn = n0; p.jt = t0; } else if (id === o1) { p.jn = n1; p.jt = t1; } else { p.jn = 0; p.jt = 0; }
  }
  function drop(c) { known.delete(c.key); c.a = c.b = c.sa = c.sb = null; if (spare.length < 4096) spare.push(c); }
  const asks = { x: 0, y: 0, nx: 0, ny: 0, hard: 0, energy: 0, kick: 0, partA: null, partB: null };
  function told(c, kick) {
    const p = c.p[0], q = c.p[1], two = c.n > 1; asks.x = c.a.x + (two ? (p.ax + q.ax) / 2 : p.ax); asks.y = c.a.y + (two ? (p.ay + q.ay) / 2 : p.ay); asks.nx = c.nx; asks.ny = c.ny; asks.hard = Math.max(0, -p.rv, two ? -q.rv : 0);
    const a = c.a, b = c.b, ra = (asks.x - a.x) * c.ny - (asks.y - a.y) * c.nx, rb = (asks.x - b.x) * c.ny - (asks.y - b.y) * c.nx, w = a.w + b.w + a.iw * ra * ra + b.iw * rb * rb;
    asks.energy = w > 0 ? (asks.hard * asks.hard) / (2 * w) : 0; asks.kick = kick; asks.partA = c.sa.id ? c.sa : null; asks.partB = c.sb; return asks;
  }

  // ---- what flies further in a step than it is big: how far it gets before something stands in its way
  const hitBy = { far: 1, body: null, shape: null, nx: 0, ny: 0 };
  function cast(x0, y0, x1, y1, may) {
    const dx = x1 - x0, dy = y1 - y0, lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1); hitBy.far = 1; hitBy.body = null; hitBy.shape = null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b.x0 > hx || b.x1 < lx || b.y0 > hy || b.y1 < ly || !may(b, null)) continue;
      for (let k = 0; k < b.shapes.length; k++) {
        const s = b.shapes[k]; if (s.x0 > hx || s.x1 < lx || s.y0 > hy || s.y1 < ly || !may(b, s)) continue; let t0 = 0, t1 = hitBy.far, nx = 0, ny = 0;
        if (s.radius) {
          const ox = x0 - s.pts[0], oy = y0 - s.pts[1], A = dx * dx + dy * dy, B = ox * dx + oy * dy, C = ox * ox + oy * oy - s.radius * s.radius, D = B * B - A * C; if (C < 0 || A === 0 || D < 0 || B > 0) continue;
          t0 = (-B - Math.sqrt(D)) / A; if (t0 > t1) continue; nx = (ox + dx * t0) / s.radius; ny = (oy + dy * t0) / s.radius;
        } else {
          const p = s.pts, f = s.face; let out = false;
          for (let j = 0; j < p.length; j += 2) { const d = (p[j] - x0) * f[j] + (p[j + 1] - y0) * f[j + 1], v = dx * f[j] + dy * f[j + 1]; if (v === 0) { if (d < 0) { out = true; break; } } else { const t = d / v; if (v < 0) { if (t > t0) { t0 = t; nx = f[j]; ny = f[j + 1]; } } else if (t < t1) t1 = t; if (t0 > t1) { out = true; break; } } }
          if (out || (nx === 0 && ny === 0)) continue;            // (it starts inside: that is for the corners to settle)
        }
        hitBy.far = t0; hitBy.body = b; hitBy.shape = s; hitBy.nx = nx; hitBy.ny = ny;
      }
    }
    return hitBy.body !== null;
  }
  let flying = null; const others = (b, s) => b !== flying && !(s && passes(flying.shapes[0], s)), passes = (a, b) => { const c = known.get(a.id < b.id ? a.id * 67108864 + b.id : b.id * 67108864 + a.id); return !!c && c.off; };
  function leap(b) {
    const dx = b.vx * dt, dy = b.vy * dt; flying = b; let far = cast(b.x, b.y, b.x + dx, b.y + dy, others) ? hitBy.far : 2;
    if (heightOf) { const n = Math.min(SPREAD, Math.ceil(Math.sqrt(dx * dx + dy * dy) / b.small)); let lo = 0; for (let i = 1; i <= n; i++) { const t = i / n; if (b.y + dy * t < heightAt(b.x + dx * t)) { let hi = t; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (b.y + dy * m < heightAt(b.x + dx * m)) hi = m; else lo = m; } if (lo < far) far = lo; break; } lo = t; } }
    if (far > 1) return; b.leapt = true; b.x += dx * far; b.y += dy * far; put(b);
  }

  // ---- who sleeps
  const top = (b) => { let r = b; while (r.up !== r) r = r.up; while (b.up !== r) { const n = b.up; b.up = r; b = n; } return r; };
  function wakeUp(b) { if (!b.asleep) return; const nap = b.nap; for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.asleep && o.nap === nap) { o.asleep = false; o.still = 0; } } b.asleep = false; b.still = 0; }
  const stirred = (b) => b.vx !== 0 || b.vy !== 0 || b.spin !== 0 || b.forceX !== 0 || b.forceY !== 0 || b.twist !== 0 || b.x !== b.lieX || b.y !== b.lieY || b.angle !== b.lieAngle;

  // ---- pushing back. Soft as a spring of so many swings a second, and damped well over: what lies in each other comes apart without a jump.
  const soft = (hertz) => { const w = 6.283185307179586 * hertz, a1 = 20 + h * w, a2 = h * w * a1, a3 = 1 / (1 + a2); return { rate: w / a1, mass: a2 * a3, keep: a3 }; };
  const SPRING = soft(Math.min(30, 0.25 / h)), HARD = soft(Math.min(60, 0.5 / h));
  // How fast they come together at each point, before anybody is asked anything.
  function rush(c) { const a = c.a, b = c.b, nx = c.nx, ny = c.ny, ax = a.vx, ay = a.vy, as = a.spin, bx = b.vx, by = b.vy, bs = b.spin; for (let i = 0; i < c.n; i++) { const p = c.p[i]; p.rv = (bx - bs * p.by - ax + as * p.ay) * nx + (by + bs * p.bx - ay - as * p.ax) * ny; } }
  function prepare(c) {
    const a = (c.ra = rowOf(c.a) * ROW), b = (c.rb = rowOf(c.b) * ROW), v = V, nx = c.nx, ny = c.ny, tx = ny, ty = -nx;
    for (let i = 0; i < c.n; i++) {
      const p = c.p[i], na = p.ax * ny - p.ay * nx, nb = p.bx * ny - p.by * nx, ta = p.ax * ty - p.ay * tx, tb = p.bx * ty - p.by * tx, ia = v[a + IW], ib = v[b + IW], k = v[a + W] + v[b + W], kn = k + ia * na * na + ib * nb * nb, kt = k + ia * ta * ta + ib * tb * tb;
      p.mn = kn > 0 ? 1 / kn : 0; p.mt = kt > 0 ? 1 / kt : 0; p.rv = (v[b] - v[b + SPIN] * p.by - v[a] + v[a + SPIN] * p.ay) * nx + (v[b + VY] + v[b + SPIN] * p.bx - v[a + VY] - v[a + SPIN] * p.ax) * ny;
    }
  }
  // While the slices run, what moves is a row of numbers in V and not the body itself: bodies come in many makes (one has rooms, another a `lets`, a third what the game hung on it),
  // and to read a number with a fraction off such a mixture makes a new one each time: 9 MB a step for a ship in three hundred pieces. Nobody else looks at a body in the meantime.
  const ROW = 13, VX = 0, VY = 1, SPIN = 2, PX = 3, PY = 4, DC = 5, DS = 6, W = 7, IW = 8, ANGLE = 9, AX = 10, AY = 11, TWIST = 12; let V = new Float64Array(64 * ROW), rows = 0; /** @type {any[]} */ const rowed = [];
  function rowOf(b) {
    if (b.rowAt === steps && rowed[b.row] === b) return b.row; if ((rows + 1) * ROW > V.length) { const more = new Float64Array(V.length * 2); more.set(V); V = more; }
    const k = rows * ROW; b.row = rows; b.rowAt = steps; rowed[rows] = b; V[k] = b.vx; V[k + VY] = b.vy; V[k + SPIN] = b.spin; V[k + PX] = 0; V[k + PY] = 0; V[k + DC] = 1; V[k + DS] = 0; V[k + W] = b.w; V[k + IW] = b.iw; return rows++;
  }
  function kicked(c, p, jx, jy) { const a = c.ra, b = c.rb, v = V, wa = v[a + W], wb = v[b + W]; v[a] -= jx * wa; v[a + VY] -= jy * wa; v[a + SPIN] -= (p.ax * jy - p.ay * jx) * v[a + IW]; v[b] += jx * wb; v[b + VY] += jy * wb; v[b + SPIN] += (p.bx * jy - p.by * jx) * v[b + IW]; }
  function press(c, biased) {
    const v = V, a = c.ra, b = c.rb, nx = c.nx, ny = c.ny, tx = ny, ty = -nx, S = v[a + W] === 0 || v[b + W] === 0 ? HARD : SPRING;
    for (let i = 0; i < c.n; i++) {
      const p = c.p[i];
      // How far apart they are by now: each has moved and turned since the step began.
      const gap = p.gap + (v[b + PX] - v[a + PX] + p.bx * (v[b + DC] - 1) - p.by * v[b + DS] - p.ax * (v[a + DC] - 1) + p.ay * v[a + DS]) * nx + (v[b + PY] - v[a + PY] + p.bx * v[b + DS] + p.by * (v[b + DC] - 1) - p.ax * v[a + DS] - p.ay * (v[a + DC] - 1)) * ny + SLOP;
      const vn = (v[b] - v[b + SPIN] * p.by - v[a] + v[a + SPIN] * p.ay) * nx + (v[b + VY] + v[b + SPIN] * p.bx - v[a + VY] - v[a + SPIN] * p.ax) * ny; let bias = 0, mass = 1, keep = 0;
      if (gap > 0) bias = gap / h; else if (biased) { bias = Math.max(S.rate * gap, -PUSH_OUT); mass = S.mass; keep = S.keep; }
      const now = Math.max(0, p.jn - p.mn * mass * (vn + bias) - keep * p.jn), j = now - p.jn; p.jn = now; if (now > p.top) p.top = now; if (j !== 0) kicked(c, p, j * nx, j * ny);
    }
    for (let i = 0; i < c.n; i++) {
      const p = c.p[i], vt = (v[b] - v[b + SPIN] * p.by - v[a] + v[a + SPIN] * p.ay) * tx + (v[b + VY] + v[b + SPIN] * p.bx - v[a + VY] - v[a + SPIN] * p.ax) * ty - c.belt * tx, most = c.grip * p.jn;
      let now = p.jt - p.mt * vt; now = now > most ? most : now < -most ? -most : now; const j = now - p.jt; p.jt = now; if (j !== 0) kicked(c, p, j * tx, j * ty);
    }
  }
  function bounceBack(c) {
    if (!(c.bounce > 0)) return; const v = V, a = c.ra, b = c.rb;
    for (let i = 0; i < c.n; i++) {
      const p = c.p[i]; if (p.rv > -1 || p.top === 0) continue; const vn = (v[b] - v[b + SPIN] * p.by - v[a] + v[a + SPIN] * p.ay) * c.nx + (v[b + VY] + v[b + SPIN] * p.bx - v[a + VY] - v[a + SPIN] * p.ax) * c.ny;
      const now = Math.max(0, p.jn - p.mn * (vn + c.bounce * p.rv)), j = now - p.jn; p.jn = now; if (now > p.top) p.top = now; kicked(c, p, j * c.nx, j * c.ny);
    }
  }

  const GIVEN = ["x", "y", "vx", "vy", "angle", "spin", "forceX", "forceY", "twist", "pull", "held", "data", "asleep", "on", "landed", "rooms", "joints"];
  const solids = {
    gravity, meet,
    /** Seconds in one step, and how many have gone by since the start. */
    stepTime: dt, get time() { return steps * dt; },
    /** All of them. */
    list,
    /** How many points touched in the last step. */
    get touching() { let n = 0; for (const c of live) if (c.touches) n += c.n; return n; },

    /**
     * A thing, there from the next step on. A box: `w`, `h`. A ball: `radius`. Any shape without an inward corner: `points`. Made of several: `shapes`, each with points or a radius.
     * `x`, `y` is where the middle of its weight is; `spot` finds any other point of it.
     */
    add(o = /** @type {any} */ ({})) {
      const given = o.shapes || [o.points ? { points: o.points } : o.radius ? { radius: o.radius } : { points: box(num(o.w, 1), num(o.h, 1)) }];
      if (o.stuff !== undefined && !o.shapes) { given[0].stuff = o.stuff; if (o.tough !== undefined) given[0].tough = o.tough; }          // (what fried-materials says it is made of)
      if (!given.length) throw new TypeError("add: shapes is empty; a thing is made of one part or more");
      // (Every body is of one make, with room from the start for what fried-float and fried-break write on it, and each number begins as one with a fraction: reading a mixture costs three times as much.)
      /** @type {any} */ const b = { x: 0.5, y: 0.5, vx: 0.5, vy: 0.5, angle: 0.5, spin: 0.5, forceX: 0.5, forceY: 0.5, twist: 0.5, pull: 0.5, held: false, data: undefined, asleep: false, on: false, landed: 0.5, shapes: null, mass: 0.5, turns: 0.5, cx: 0.5, cy: 0.5, radius: 0.5, wasX: 0.5, wasY: 0.5, wasAngle: 0.5, rooms: undefined, joints: undefined, wasWet: 0.5, wet: 0.5, inside: 0.5 };
      b.x = b.y = b.vx = b.vy = b.angle = b.spin = b.forceX = b.forceY = b.twist = b.landed = b.wasWet = b.wet = b.inside = 0; b.pull = 1;
      for (const k of GIVEN) if (o[k] !== undefined) { if (typeof b[k] === "number" && !(typeof o[k] === "number" && Math.abs(o[k]) < Infinity)) throw new TypeError(`add: ${k} is ${JSON.stringify(o[k])}; it is a number`); b[k] = o[k]; }
      for (const k of ["w", "iw", "c", "s", "x0", "y0", "x1", "y1", "lieX", "lieY", "lieAngle"]) hide(b, k, 0.5); for (const k of ["nap", "next", "row", "rowAt"]) hide(b, k, 0); for (const k of ["still", "calm"]) hide(b, k, 0.5); b.still = 0; hide(b, "up", b); hide(b, "leapt", false); hide(b, "borne", false); hide(b, "swims", false); hide(b, "small", 0.5); for (const k of ["gone", "hitAt", "lets"]) hide(b, k, undefined);
      b.asleep = false; make(b, given.map((s) => part(s, o))); b.wasX = b.x; b.wasY = b.y; b.wasAngle = b.angle; mend(b); put(b); list.push(b); row.push(b); return b;
    },
    remove(b) {
      const i = list.indexOf(b); if (i < 0) return false; list.splice(i, 1); row.splice(row.indexOf(b), 1);
      for (let k = live.length - 1; k >= 0; k--) { const c = live[k]; if (c.a === b || c.b === b) { const o = c.a === b ? c.b : c.a; if (c.touches && !o.earth) wakeUp(o); live.splice(k, 1); drop(c); } } return true;
    },

    /**
     * It comes apart. `pieces`: for each piece `{ shapes }` out of `body.shapes` (or new ones, in the same coordinates), and anything else the piece is to have.
     * -> the bodies, the biggest first: that one is the same object as before. Each goes on as its place in the whole did, so nothing is gained or lost.
     */
    part(body, pieces) {
      if (working) throw new Error("part: not while the step is running; note it down in meet and do it after step()");
      const { x, y, vx, vy, spin, angle, cx, cy } = body; turnTo(angle); const c = WAY.cos, s = WAY.sin, weight = (p) => p.shapes.reduce((m, q) => m + measure(q).area * (q.density ?? SOLID.density) * (q.deep ?? SOLID.deep), 0);
      const all = pieces.filter((p) => p.shapes && p.shapes.length).map((p) => [weight(p), p]).sort((p, q) => q[0] - p[0]).map((p) => p[1]), made = [];
      solids.wakeNear(body);
      for (let k = live.length - 1; k >= 0; k--) { const q = live[k]; if (q.a === body || q.b === body) { live.splice(k, 1); drop(q); } }
      if (!all.length) { solids.remove(body); return made; }
      for (const p of all) {
        const { shapes, ...more } = p, first = p === all[0], b = first ? body : solids.add({ shapes, angle, pull: body.pull, data: body.data, ...more });
        if (first) { make(b, shapes.map((q) => part(q, {}))); Object.assign(b, more); }
        const rx = (b.cx - cx) * c - (b.cy - cy) * s, ry = (b.cx - cx) * s + (b.cy - cy) * c; b.x = b.wasX = x + rx; b.y = b.wasY = y + ry; b.angle = b.wasAngle = angle; b.vx = vx - spin * ry; b.vy = vy + spin * rx; b.spin = spin; b.asleep = false; b.still = 0; put(b); made.push(b);
      }
      return made;
    },
    /** What leans on it wakes, and it too. */
    wakeNear(b) { wakeUp(b); for (const c of live) if (c.touches) { if (c.a === b && !c.b.earth) wakeUp(c.b); else if (c.b === b && !c.a.earth) wakeUp(c.a); } },

    /** One step for all of them. `each(a, b, at)` hears of every two that begin to touch: where, which way (from a to b), how hard (m/s) and the kick (N·s). Where it is the ground, `a` is null. */
    step(each = null) {
      if (working) throw new Error("step: it is running already; not from inside meet or each"); steps++; working = true;
      try { onward(each); } finally { working = false; }
    },

    /** Where it is `alpha` (0 to 1) of the way from the step before to this one: into `out`, for drawing. */
    at(b, alpha = 1, out = /** @type {any} */ ({})) { const a = alpha > 0 ? (alpha < 1 ? alpha : 1) : 0; out.x = b.wasX + (b.x - b.wasX) * a; out.y = b.wasY + (b.y - b.wasY) * a; out.angle = b.wasAngle + (b.angle - b.wasAngle) * a; return out; },
    /** A point of the thing, in the coordinates its shapes were made in, as a point of the world; `back` the other way round. */
    spot(b, x, y, out = /** @type {any} */ ({})) { turnTo(b.angle); const rx = x - b.cx, ry = y - b.cy; out.x = b.x + rx * WAY.cos - ry * WAY.sin; out.y = b.y + rx * WAY.sin + ry * WAY.cos; return out; },
    back(b, x, y, out = /** @type {any} */ ({})) { turnTo(b.angle); const rx = x - b.x, ry = y - b.y; out.x = b.cx + rx * WAY.cos + ry * WAY.sin; out.y = b.cy - rx * WAY.sin + ry * WAY.cos; return out; },

    /** A kick in N·s at a point of the world; through its middle where none is said. */
    shove(b, jx, jy, x = b.x, y = b.y) { if (b.held) return b; wakeUp(b); b.vx += num(jx, 0) / b.mass; b.vy += num(jy, 0) / b.mass; b.spin += ((x - b.x) * num(jy, 0) - (y - b.y) * num(jx, 0)) / b.turns; mend(b); return b; },
    /** It is there now and came from nowhere. Its speed stays. */
    place(b, x, y, angle = b.angle) { solids.wakeNear(b); b.x = x; b.y = y; b.angle = angle; mend(b); b.wasX = b.x; b.wasY = b.y; b.wasAngle = b.angle; put(b); return b; },
    /** After the ground has changed: all of them, or one. */
    wake(b) { if (b) wakeUp(b); else for (const o of list) { o.asleep = false; o.still = 0; } },

    /** Which one is at this point of the world, the last added first; `part`, in `out`, is which part of it. */
    pick(x, y, out = /** @type {any} */ ({})) {
      for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue; for (const s of b.shapes) if (inside(s, x, y)) { out.part = s; return b; } } out.part = null; return null;
    },
    /** The first thing on the way from one point to another, or null. `out`: `x`, `y`, `nx`, `ny` (off it), `far` (0 to 1), `part`. What the way begins in doesn't count. */
    ray(x0, y0, x1, y1, out = /** @type {any} */ ({})) {
      if (!cast(x0, y0, x1, y1, () => true)) return null; out.far = hitBy.far; out.x = x0 + (x1 - x0) * hitBy.far; out.y = y0 + (y1 - y0) * hitBy.far; out.nx = hitBy.nx; out.ny = hitBy.ny; out.part = hitBy.shape; return hitBy.body;
    },
    /** For a blast: how much gets from one point to another, 1 or 0. The things that hold either point don't count, nor does `body`: the one it is meant for, whose middle may be a room with nothing in it. */
    shields(x0, y0, x1, y1, body = null) { const a = solids.pick(x0, y0), b = solids.pick(x1, y1); return cast(x0, y0, x1, y1, (o) => o !== a && o !== b && o !== body) ? 0 : 1; },
    /** For a blast or a wind: how many m² it turns to a point, as broad as it is seen from there times as deep as its deepest part. */
    facing(b, x, y) {
      const dx = b.x - x, dy = b.y - y, L = Math.sqrt(dx * dx + dy * dy), nx = L > 1e-9 ? -dy / L : 1, ny = L > 1e-9 ? dx / L : 0; let lo = Infinity, hi = -Infinity, deep = 0;
      for (const s of b.shapes) { if (s.deep > deep) deep = s.deep; for (let i = 0; i < s.pts.length; i += 2) { const d = (s.pts[i] - b.x) * nx + (s.pts[i + 1] - b.y) * ny; if (d - s.radius < lo) lo = d - s.radius; if (d + s.radius > hi) hi = d + s.radius; } }
      return (hi - lo) * deep;
    },
    /** Joules: what it has by moving, turning and being high up. */
    energy: (b) => (b.mass * (b.vx * b.vx + b.vy * b.vy) + b.turns * b.spin * b.spin) / 2 + b.mass * solids.gravity * b.pull * b.y,
  };
  function inside(s, x, y) { if (s.radius) return (x - s.pts[0]) * (x - s.pts[0]) + (y - s.pts[1]) * (y - s.pts[1]) <= s.radius * s.radius; for (let i = 0; i < s.pts.length; i += 2) if ((x - s.pts[i]) * s.face[i] + (y - s.pts[i + 1]) * s.face[i + 1] > 0) return false; return true; }

  function onward(each) {
    quick.length = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b.asleep) { if (stirred(b)) wakeUp(b); else { b.wasX = b.x; b.wasY = b.y; b.wasAngle = b.angle; b.w = 0; b.iw = 0; continue; } }
      mend(b);
    }
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; b.up = b; b.landed = 0; b.on = false; b.leapt = false; if (b.asleep) continue;
      // (one that is held has been carried since the last step: it goes as fast as that, and hits so)
      if (b.held) { b.vx = (b.x - b.wasX) / dt; b.vy = (b.y - b.wasY) / dt; b.spin = (b.angle - b.wasAngle) / dt; b.w = b.iw = 0; }
      else { b.w = 1 / b.mass; b.iw = 1 / b.turns; const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (v * dt > b.small * 0.9) quick.push(b); }
      b.wasX = b.x; b.wasY = b.y; b.wasAngle = b.angle; put(b);
    }
    for (let i = 0; i < quick.length; i++) leap(quick[i]);

    // First sieve: from left to right. They hardly change places from one step to the next, so putting them in order again costs next to nothing.
    for (let i = 1; i < row.length; i++) { const b = row[i], x = b.x0; let j = i - 1; while (j >= 0 && row[j].x0 > x) { row[j + 1] = row[j]; j--; } row[j + 1] = b; }
    for (let i = 0; i < row.length; i++) {
      const a = row[i], right = a.x1 + MARGIN, sleeps = a.asleep || a.held;
      if (heightOf && !a.asleep) for (let k = 0; k < a.shapes.length; k++) near(EARTH_SHAPE, a.shapes[k], true);
      for (let j = i + 1; j < row.length; j++) {
        const b = row[j]; if (b.x0 > right) break; if (a.y0 > b.y1 + MARGIN || b.y0 > a.y1 + MARGIN || (sleeps && (b.asleep || b.held))) continue;
        for (let k = 0; k < a.shapes.length; k++) {
          const s = a.shapes[k]; if (s.x0 > b.x1 + MARGIN || b.x0 > s.x1 + MARGIN || s.y0 > b.y1 + MARGIN || b.y0 > s.y1 + MARGIN) continue;
          for (let l = 0; l < b.shapes.length; l++) { const q = b.shapes[l]; if (s.x0 > q.x1 + MARGIN || q.x0 > s.x1 + MARGIN || s.y0 > q.y1 + MARGIN || q.y0 > s.y1 + MARGIN) continue; if (s.id < q.id) near(s, q, false); else near(q, s, false); }
        }
      }
    }
    // What is no longer near is forgotten. Two that both sleep keep what they had.
    let n = 0; for (let i = 0; i < live.length; i++) { const c = live[i]; if (c.seen === steps || ((c.a.asleep || c.a.held) && (c.b.asleep || c.b.held) && (c.a.asleep || c.b.asleep))) live[n++] = c; else { if (c.touches && !c.a.earth) { wakeUp(c.a); wakeUp(c.b); } drop(c); } } live.length = n;
    const ask = solids.meet;
    for (let i = 0; i < live.length; i++) {
      const c = live[i]; if (c.seen !== steps) continue; rush(c); c.touches = false;
      for (let k = 0; k < c.n; k++) if (c.p[k].gap + Math.min(0, c.p[k].rv) * dt <= 0) c.touches = true;
      if (!c.touches || c.off) continue;
      if (c.fresh && ask && ask(c.a.earth ? null : c.a, c.b, told(c, 0)) === false) { c.off = true; c.touches = false; continue; }
      // Whoever moves and touches a sleeper wakes it, and all that fell asleep with it.
      if (c.a.asleep) rouse(c.a); if (c.b.asleep) rouse(c.b);
    }
    n = 0; rows = 0; for (let i = 0; i < live.length; i++) { const c = live[i]; if (c.seen === steps && !c.off) { work[n++] = c; prepare(c); if (c.touches && c.a.w > 0 && c.b.w > 0) { const p = top(c.a), q = top(c.b); if (p !== q) p.up = q; } } } work.length = n;

    // (What pushes from outside is the same in every slice. `moves`: the rows of those that are free to go.)
    const g = solids.gravity; let free = 0;
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.asleep || b.held) continue; const r = rowOf(b), k = r * ROW, v = V; v[k + ANGLE] = b.angle; v[k + AX] = num(b.forceX, 0) * b.w * h; v[k + AY] = (num(b.forceY, 0) * b.w - (b.borne ? 0 : g * num(b.pull, 1))) * h; v[k + TWIST] = num(b.twist, 0) * b.iw * h; moves[free++] = b.leapt ? -1 - k : k; }
    for (let s = 0; s < slices; s++) {
      const v = V; for (let i = 0; i < free; i++) { const m = moves[i], k = m < 0 ? -1 - m : m; v[k] += v[k + AX]; v[k + VY] += v[k + AY]; v[k + SPIN] += v[k + TWIST]; }
      for (let i = 0; i < n; i++) { const c = work[i], tx = c.ny, ty = -c.nx; for (let k = 0; k < c.n; k++) { const p = c.p[k]; if (p.jn !== 0 || p.jt !== 0) kicked(c, p, p.jn * c.nx + p.jt * tx, p.jn * c.ny + p.jt * ty); } }
      for (let i = 0; i < n; i++) press(work[i], true);
      for (let i = 0; i < free; i++) {
        const k = moves[i]; if (k < 0) continue;
        v[k + PX] += v[k] * h; v[k + PY] += v[k + VY] * h; const w = v[k + SPIN] * h, dc = v[k + DC], ds = v[k + DS], c = dc - w * ds, s1 = ds + w * dc, L = Math.sqrt(c * c + s1 * s1); v[k + DC] = c / L; v[k + DS] = s1 / L; v[k + ANGLE] += w;
      }
      for (let i = 0; i < n; i++) press(work[i], false);
    }
    for (let i = 0; i < n; i++) bounceBack(work[i]);
    for (let i = 0; i < list.length; i++) { const b = list[i]; b.swims = b.borne && !(b.wet > 0.999); b.borne = false; if (b.asleep || b.held) continue; const k = b.row * ROW, v = V; b.vx = v[k]; b.vy = v[k + VY]; b.spin = v[k + SPIN]; b.angle = v[k + ANGLE]; b.x += v[k + PX]; b.y += v[k + PY]; mend(b); }
    rowed.length = 0;

    for (let i = 0; i < n; i++) {
      const c = work[i], a = c.a, b = c.b, p = c.p[0], q = c.p[1], two = c.n > 1, kick = p.top + (two ? q.top : 0); if (!(kick > 0)) { if (!c.touches) c.fresh = true; continue; }
      a.on = b.on = true; c.touches = true; const hard = Math.max(0, -p.rv, two ? -q.rv : 0); if (hard > a.landed && !a.earth) a.landed = hard; if (hard > b.landed) b.landed = hard;
      // (a round thing that rolls is slowed a little by what it rolls over, or it would never lie still)
      if (c.sb.radius && b.iw) b.spin = slowed(b.spin, 0.01 * p.top * c.sb.radius * b.iw); if (c.sa.radius && a.iw) a.spin = slowed(a.spin, 0.01 * p.top * c.sa.radius * a.iw);
      if (c.fresh) { c.fresh = false; if (each) { const t = told(c, kick); each(a.earth ? null : a, b, t); } }
    }
    sleep();
  }
  const slowed = (v, by) => (Math.abs(v) <= by ? 0 : v - Math.sign(v) * by);
  /** @type {any[]} */ const work = [], /** @type {number[]} */ moves = [];
  // (in the middle of a step: what they pushed on each other with still counts, or they would drop a hair)
  function rouse(b) {
    wakeUp(b); for (let i = 0; i < list.length; i++) { const o = list[i]; if (!o.asleep && o.w === 0 && !o.held) { o.w = 1 / o.mass; o.iw = 1 / o.turns; } }
    for (let i = 0; i < live.length; i++) { const c = live[i]; if (c.seen !== steps && !c.a.asleep && !c.b.asleep) c.seen = steps; }
  }
  // A heap sleeps as a whole, once the liveliest in it has lain still long enough. What swims never does: the sea may move at any time.
  function sleep() {
    if (!(rest > 0)) return;
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.asleep || b.held) continue; const r = b.spin * b.radius; b.still = b.vx * b.vx + b.vy * b.vy + r * r < STILL * STILL && b.forceX === 0 && b.forceY === 0 && b.twist === 0 && b.on && !b.swims ? b.still + dt : 0; b.calm = Infinity; }
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.asleep || b.held) continue; const r = top(b); if (b.still < r.calm) r.calm = b.still; }
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.asleep || b.held) continue; const r = top(b); if (r.calm >= rest) { if (r.calm !== Infinity && !r.next) { r.next = ++naps; } b.nap = r.next; } }
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.asleep || b.held) continue; if (top(b).calm >= rest) { b.asleep = true; b.vx = b.vy = b.spin = 0; b.lieX = b.x; b.lieY = b.y; b.lieAngle = b.angle; } }
    for (let i = 0; i < list.length; i++) list[i].next = 0;
  }
  return solids;
}
