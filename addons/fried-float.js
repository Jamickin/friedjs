// fried-float.js -- optional addon: what the water does to things.
//
// It holds them up by what they push aside, part by part, so a plank lies flat,
// a hull tilts with its load and rides the waves, and a hull with a hole in it
// fills, lists and goes down. It carries them along with its flow and slows
// them by the faces they turn to it. Rules only: no picture, no clock, no
// Math.random. Runs in Node.
//
//   import { createFloat } from "./fried-float.js";
//   const sea = createFloat({ level: (x) => 0.3 * swell(x), flow: (x, y, out) => current.at(x, y, out) });
//   sea.push(solids.list, solids.stepTime);          // before every solids.step()
//   if (ship.inside > 2000) cry("She's going down!"); // kg of water in it
//
// A thing is any object with x, y, angle, vx, vy, spin, mass, turns, cx, cy and
// `shapes`: what fried-solid's `add` gives, or a game's own, as nothing of
// fried-solid is needed here. Where `borne` is true afterwards, its weight is in
// those speeds already: a game that moves things itself adds no gravity to it,
// and sets `borne` to false again. `rooms` are the hollow places of a hull:
//
//   ship.rooms = [{ points: [...], deep: 3, water: 0, gaps: [] }];
//   ship.rooms[0].gaps.push({ x0: 1, y0: 0, x1: 1.4, y1: 0, deep: 0.3 });   // a hole
//
// Water weighs 1000 kg a cubic metre. That is the whole trick: what weighs more
// than the water it pushes aside goes down, what weighs less comes up until the
// two are even. A hull is mostly air, so it pushes aside far more than it
// weighs; let the sea into that air, and it no longer does.
//
// All forces of a step go into one small sum that is solved at once, as they
// will be after the step and not as they were before: so a light box on thick
// water comes to rest in place of jumping off it, however large the step.

/** What the sea is when nothing is said. */
export const SEA = Object.freeze({
  thick: 1000,      // kg/m³; the sea is 1025, honey 1400
  gravity: 9.81,
  front: 1,         // how hard it is to push a face through it, against a flat plate's
  back: 0.3,        // and how much the water behind a face holds it back
  skin: 0.02,       // and how much what slides along a face does
  ripple: 0.25,     // what bobs sends waves out, and that is what brings it to rest: how much of it
  along: 0.5,       // the water that has to move when a thing does, as a share of what it pushes aside
  leak: 0.6,        // how much of the water that could come through a hole does: it narrows behind the edge
});

const WAY = { sin: 0.5, cos: 0.5 };
function turnTo(a) {
  const q = Math.round(a / 1.5707963267948966), x = a - q * 1.5707963267948966, z = x * x, k = ((q % 4) + 4) % 4;
  const s = x * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 - z / 39916800))))), c = 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z / 479001600)))));
  WAY.sin = k === 0 ? s : k === 1 ? c : k === 2 ? -s : -c; WAY.cos = k === 0 ? c : k === 1 ? -s : k === 2 ? -c : s;
}
// A ball as twelve corners with the area of the round one.
const ROUND = []; for (let i = 0; i < 12; i++) { turnTo((i * 3.141592653589793) / 6); ROUND.push(WAY.cos * 1.0233267079464885, WAY.sin * 1.0233267079464885); }

/** @param {{ level?: number | ((x: number) => number), flow?: any, thick?: number, gravity?: number, front?: number, back?: number, skin?: number, ripple?: number, along?: number, leak?: number }} [options] */
export function createFloat({ level = 0, flow = null, ...rules } = {}) {
  for (const k of Object.keys(rules)) if (!(k in SEA) || !(rules[k] >= 0)) throw new TypeError(`createFloat: ${k} is ${JSON.stringify(rules[k])}; it takes level, flow and ${Object.keys(SEA).join(", ")}, each a number from 0 up`);
  const P = new Float64Array(64), C = new Float64Array(80), stream = { x: 0, y: 0 };            // a shape in the world; what of it is under water
  const under = { n: 0, area: 0, x: 0, y: 0, x0: 0, x1: 0, line: 0, lineX: 0 };
  const T = { fx: 0, fy: 0, tw: 0, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, x: 0, y: 0, cos: 1, sin: 0 };       // what pushes, and how it changes with speed: a symmetric 3 by 3
  const levelAt = (x) => { const l = sea.level, y = typeof l === "function" ? l(x) : l; return y === y ? y : -1e15; };

  // The part of a shape below the line through (x0, y0) that rises `k` a metre: its corners into C, its area and middle into `under`.
  function cut(p, n, x0, y0, k) {
    let m = 0, line = 0, lineX = 0, last = 0, got = false; under.n = 0; under.area = 0; under.line = 0;
    for (let i = 0; i < n; i += 2) {
      const ax = p[i], ay = p[i + 1], j = (i + 2) % n, bx = p[j], by = p[j + 1], da = y0 + k * (ax - x0) - ay, db = y0 + k * (bx - x0) - by;
      if (da >= 0) { C[m++] = ax; C[m++] = ay; }
      if (da >= 0 !== db >= 0) { const t = da / (da - db), x = ax + (bx - ax) * t; C[m++] = x; C[m++] = ay + (by - ay) * t; if (got) { line = Math.abs(x - last); lineX = (x + last) / 2; } last = x; got = true; }
    }
    if (m < 6) return 0; let area = 0, x = 0, y = 0; const ox = C[0], oy = C[1];
    for (let i = 2; i + 3 < m; i += 2) { const ax = C[i] - ox, ay = C[i + 1] - oy, bx = C[i + 2] - ox, by = C[i + 3] - oy, t = (ax * by - ay * bx) / 2; area += t; x += (t * (ax + bx)) / 3; y += (t * (ay + by)) / 3; }
    if (!(area > 1e-12)) return 0; under.n = m; under.area = area; under.x = ox + x / area; under.y = oy + y / area; under.line = line; under.lineX = lineX; return area;
  }
  function world(b, pts, n) { for (let i = 0; i < n; i += 2) { const rx = pts[i] - b.cx, ry = pts[i + 1] - b.cy; P[i] = b.x + rx * T.cos - ry * T.sin; P[i + 1] = b.y + rx * T.sin + ry * T.cos; } return n; }
  function shapeIn(b, s) { if (!(s.radius > 0)) return world(b, s.points, s.points.length); const rx = (s.x || 0) - b.cx, ry = (s.y || 0) - b.cy, x = b.x + rx * T.cos - ry * T.sin, y = b.y + rx * T.sin + ry * T.cos; for (let i = 0; i < 24; i += 2) { P[i] = x + ROUND[i] * s.radius; P[i + 1] = y + ROUND[i + 1] * s.radius; } return 24; }
  const force = (b, x, y, fx, fy) => { T.fx += fx; T.fy += fy; T.tw += (x - b.x) * fy - (y - b.y) * fx; };
  // It gives way along (jx, jy) at (x, y), `k` N for every m/s.
  function gives(b, x, y, jx, jy, k) { const r = (x - b.x) * jy - (y - b.y) * jx; T.a += k * jx * jx; T.b += k * jx * jy; T.c += k * jx * r; T.d += k * jy * jy; T.e += k * jy * r; T.f += k * r * r; }

  // One part, or one room with the air in it: held up by what it pushes aside. -> m³ of it under water
  function lift(b, n, deep, dt) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity; for (let i = 0; i < n; i += 2) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; }
    const l0 = levelAt(x0), l1 = levelAt(x1); if (y0 > l0 && y0 > l1) return 0; let k = x1 - x0 > 1e-9 ? (l1 - l0) / (x1 - x0) : 0; if (k > 3) k = 3; else if (k < -3) k = -3;
    const area = cut(P, n, x0, l0, k); if (!area) return 0; const up = sea.thick * sea.gravity * area * deep;
    if (flow) { stream.x = 0; stream.y = 0; const out = flow(under.x, under.y, stream) || stream; stream.x = +out.x || 0; stream.y = +out.y || 0; }
    // (on a slope of the sea the push leans with it: that is what sends a raft down the face of a wave)
    force(b, under.x, under.y, -up * k, up);
    // Deeper, and it is pushed harder: as stiff as it is wide at the waterline.
    if (under.line > 0) {
      const L = under.line, q = (L * L) / 12, stiff = sea.thick * sea.gravity * L * deep * dt, out = sea.ripple * sea.thick * L * deep * Math.sqrt(sea.gravity * L), v = b.vy + b.spin * (under.lineX - b.x) - stream.y;
      force(b, under.lineX, under.y, 0, -out * v); T.tw -= out * q * b.spin; gives(b, under.lineX, under.y, 0, 1, stiff + out); T.f += (stiff + out) * q;
    }
    under.x0 = x0; under.x1 = x1; return area * deep;
  }
  // The faces it turns to the water: what goes against it is held back, and what slides along it a little.
  function drag(b, deep, inner, whole, pts, n) {
    const m = under.n, half = (sea.thick * deep) / 2;
    for (let i = 0; i < m; i += 2) {
      const ax = C[i], ay = C[i + 1], j = (i + 2) % m, ex = C[j] - ax, ey = C[j + 1] - ay, L = Math.sqrt(ex * ex + ey * ey); if (L < 1e-6) continue;
      const nx = ey / L, ny = -ex / L, x = ax + ex / 2, y = ay + ey / 2; let skip = true;
      // (the cut itself is no face, and a face against a neighbour isn't one either)
      for (let e = 0; e < n; e += 2) { const d = (x - pts[e]) * (pts[(e + 3) % n] - pts[e + 1]) - (y - pts[e + 1]) * (pts[(e + 2) % n] - pts[e]); if (Math.abs(d) < 1e-7 * (1 + Math.abs(x) + Math.abs(y))) { skip = !whole && inner && inner[e >> 1]; break; } } if (skip) continue;
      const vx = b.vx - b.spin * (y - b.y) - stream.x, vy = b.vy + b.spin * (x - b.x) - stream.y, vn = vx * nx + vy * ny, vt = vy * nx - vx * ny, kn = half * L * Math.abs(vn) * (vn > 0 ? sea.front : sea.back), kt = half * L * Math.abs(vt) * sea.skin;
      force(b, x, y, -kn * vn * nx + kt * vt * ny, -kn * vn * ny - kt * vt * nx); gives(b, x, y, nx, ny, kn); gives(b, x, y, -ny, nx, kt);
      // A face that turns is fast at its ends and not in its middle: that much is held back of its spin.
      const ks = (half * L * L * L * L * Math.abs(b.spin) * sea.front) / 64; T.tw -= ks * b.spin; T.f += ks;
    }
  }

  // ---- water in a room
  const areaOf = (pts) => { let a = 0; for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length; a += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]; } return Math.abs(a) / 2; };
  // How high it stands in there: level, however the hull lies. Halved down to less than a hair.
  function surfaceIn(b, r) {
    const n = world(b, r.points, r.points.length); let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i += 2) { if (P[i + 1] < lo) lo = P[i + 1]; if (P[i + 1] > hi) hi = P[i + 1]; }
    const want = r.water / r.deep; if (!(want > 0)) { r.level = lo; return 0; } if (want >= r.size) { r.level = hi; cut(P, n, 0, hi + 1, 0); return under.area; }
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (cut(P, n, 0, mid, 0) < want) lo = mid; else hi = mid; } r.level = hi; cut(P, n, 0, hi, 0); return under.area;
  }
  function flood(b, rooms, dt) {
    const g = sea.gravity;
    for (let k = 0; k < rooms.length; k++) {
      const r = rooms[k]; if (!r.gaps || !r.gaps.length) continue; const full = r.size * r.deep;
      for (let q = 0; q < r.gaps.length; q++) {
        const gap = r.gaps[q], to = gap.to >= 0 && gap.to !== k ? rooms[gap.to] : null, ex = gap.x1 - gap.x0, ey = gap.y1 - gap.y0, part = (Math.sqrt(ex * ex + ey * ey) / 3) * (gap.deep ?? r.deep) * sea.leak; let sum = 0, head = 0;
        for (let i = 0; i < 3; i++) {
          const rx = gap.x0 + (ex * (i + 0.5)) / 3 - b.cx, ry = gap.y0 + (ey * (i + 0.5)) / 3 - b.cy, x = b.x + rx * T.cos - ry * T.sin, y = b.y + rx * T.sin + ry * T.cos;
          const out = Math.max(0, (to ? to.level : levelAt(x)) - y), within = Math.max(0, r.level - y), d = out - within; sum += d > 0 ? Math.sqrt(2 * g * d) : -Math.sqrt(-2 * g * d); if (Math.abs(d) > Math.abs(head)) head = d;
        }
        // (no more than brings the two level, or it would swing to and fro through a wide gap)
        let v = part * sum * dt; const most = Math.abs(head) * (r.size / Math.max(0.1, r.tall)) * r.deep * 0.3; if (v > most) v = most; else if (v < -most) v = -most;
        if (to) { const w = to.size * to.deep; v = Math.min(v, to.water, full - r.water); v = Math.max(v, -r.water, to.water - w); to.water -= v; } else v = Math.max(-r.water, Math.min(full - r.water, v));
        r.water += v;
      }
    }
  }

  function onto(b, dt) {
    turnTo(b.angle); T.cos = WAY.cos; T.sin = WAY.sin; const rooms = b.rooms && b.rooms.length ? b.rooms : null; b.wasWet = b.wet || 0;
    const r = b.radius || 0, top = Math.max(levelAt(b.x - r), levelAt(b.x), levelAt(b.x + r)); let wetness = 0, all = 0, water = 0;
    if (r && !rooms && b.y - r > top + r * 0.5) { b.wet = 0; return; }
    T.fx = T.fy = T.tw = T.a = T.b = T.c = T.d = T.e = T.f = 0; let moved = 0, mx = 0, my = 0, turn = 0;
    const aside = (v) => { moved += v; mx += v * under.x; my += v * under.y; const w = under.x1 - under.x0; turn += v * ((under.x - b.x) * (under.x - b.x) + (under.y - b.y) * (under.y - b.y) + (w * w) / 12); };
    for (let k = 0; k < b.shapes.length; k++) {
      const s = b.shapes[k], n = shapeIn(b, s), v = lift(b, n, s.deep, dt); all += s.deep * (s.radius > 0 ? 3.141592653589793 * s.radius * s.radius : s.size || (s.size = areaOf(s.points))); if (!v) continue;
      wetness += v; aside(v); drag(b, s.deep, s.inner, s.radius > 0, P, n);
    }
    if (rooms) {
      for (const q of rooms) { if (!(q.size > 0)) { q.size = areaOf(q.points); let lo = Infinity, hi = -Infinity; for (let i = 1; i < q.points.length; i += 2) { lo = Math.min(lo, q.points[i]); hi = Math.max(hi, q.points[i]); } q.tall = hi - lo; } if (!(q.deep > 0)) q.deep = 1; if (!(q.water >= 0)) q.water = 0; surfaceIn(b, q); }
      flood(b, rooms, dt);
      for (const q of rooms) {
        const v = lift(b, world(b, q.points, q.points.length), q.deep, dt); if (v) aside(v);
        if (q.water > 0) { surfaceIn(b, q); const kg = q.water * sea.thick; water += kg; force(b, under.x, under.y, 0, -kg * sea.gravity); turn += q.water * ((under.x - b.x) * (under.x - b.x) + (under.y - b.y) * (under.y - b.y)) / Math.max(sea.along, 1e-9); }
      }
    }
    b.wet = all > 0 ? wetness / all : 0; b.inside = water; if (!moved && !water) return;
    // What has to be moved: the thing, the water in it, and some of the water round it.
    const g = sea.gravity * (b.pull ?? 1), m = b.mass + water + sea.thick * moved * sea.along, I = b.turns + sea.thick * turn * sea.along;
    T.fy -= b.mass * g;                                         // (its own weight goes in here, as it has to move all of that; `borne` says so, and the step leaves it out)
    const a = m + T.a * dt, bb = T.b * dt, c = T.c * dt, d = m + T.d * dt, e = T.e * dt, f = I + T.f * dt, x = T.fx * dt, y = T.fy * dt, z = T.tw * dt;
    const A = d * f - e * e, B = c * e - bb * f, D = bb * e - c * d, det = a * A + bb * B + c * D; if (!(det > 0)) return; b.borne = true;
    b.vx += (A * x + B * y + D * z) / det; b.vy += (B * x + (a * f - c * c) * y + (bb * c - a * e) * z) / det; b.spin += (D * x + (bb * c - a * e) * y + (a * d - bb * bb) * z) / det;
  }

  const sea = {
    /** How high it stands: a number, or a function of x. All of these can be changed at any time. */
    level, ...SEA, ...rules,
    /** What the water does to each of them in `dt` seconds. Before the step that moves them. */
    push(list, dt) { for (let i = 0; i < list.length; i++) { const b = list[i]; if (!b.held && !b.asleep) onto(b, dt); } return sea; },
    /** How high the water stands at x. */
    at: levelAt,
    /** A hole in a room, there where (x, y) of the thing's own coordinates is, `long` metres. */
    hole(room, x, y, long = 0.2, deep = long) { const gap = { x0: x - long / 2, y0: y, x1: x + long / 2, y1: y, deep }; (room.gaps || (room.gaps = [])).push(gap); return gap; },
    /** m³ of air left in its rooms. */
    air(b) { let v = 0; for (const r of b.rooms || []) v += areaOf(r.points) * (r.deep || 1) - (r.water || 0); return v; },
    /** 0 to 1: how deep a part of this density lies. Over 1 it goes down. */
    lies: (density) => density / sea.thick,
  };
  return sea;
}
