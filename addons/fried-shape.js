// fried-shape.js -- optional addon: where something is, as plain data, and dice that always fall the same way.
//
// A shape says which part of a world something is about: a round, a box, what
// a finger drew, a stretch of a street, a band of heights. fried-world and
// fried-zones both go by it; a game can use it alone.
//
//   import { createShape, roll } from "./fried-shape.js";
//   const nest = createShape({ at: [40, 0, 120], r: 30 });       // a ball in the air
//   nest.has(x, y, up);  nest.out(x, y, up);                     // in it? how far out of it (0: in it)
//   roll(seed, 3, 7);                                            // 0 to 1, the same for the same numbers
//
// x runs along, y away from you, `up` is the height above the ground; seen
// from the side (`form: "side"`) y does not count, and a drawn shape's points
// are [x, up]. Degrees. Nothing here uses Math.random or Math.cos, whose last
// digit differs between browsers: the same numbers give the same world on any
// machine. Plain functions: runs in Node.

/** A number for a piece of text, or for any whole numbers after one another: 32 bits, well mixed. */
export function code(...parts) {
  let h = 0x9e3779b9;
  for (const p of parts) {
    if (typeof p === "string") for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 0x5bd1e995) ^ (h >>> 15);
    else h = Math.imul(h ^ (p | 0), 0x5bd1e995) ^ (h >>> 15);
    h = Math.imul(h ^ (h >>> 13), 0x2c1b3c6d);
  }
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
/** 0 up to, not with, 1: always the same for the same four numbers. */
export function roll(a, b = 0, c = 0, d = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x5bd1e995); h = Math.imul(h ^ (h >>> 15) ^ (b | 0), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12) ^ (c | 0), 0x297a2d39); h = Math.imul(h ^ (h >>> 15) ^ (d | 0), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 0x2c1b3c6d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** One throw after another, from one number: `const next = dice(7); next(); next();` */
export function dice(seed) { let n = 0; return () => roll(seed, ++n); }

/** The sine of an angle in degrees, the same to the last digit everywhere. */
export function sin(deg) {
  let a = deg % 360; if (a < 0) a += 360;
  const sign = a >= 180 ? -1 : 1; if (a >= 180) a -= 180; if (a > 90) a = 180 - a;
  const x = a * 0.017453292519943295, q = x * x;
  return sign * x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156))))));
}
export const cos = (deg) => sin(deg + 90);

const num = (v) => typeof v === "number" && v === v && v !== Infinity && v !== -Infinity, nums = (l, n) => Array.isArray(l) && l.length >= n && l.every(num);
const long = (x, y) => Math.sqrt(x * x + y * y);

/** Which way (x, y) points, in degrees, 0 along x and round to the left. (Close enough for a thing's turn; the same everywhere.) */
export function wayOf(x, y) { const a = Math.abs(x), b = Math.abs(y); if (!a && !b) return 0; const t = Math.min(a, b) / Math.max(a, b), s = t * t; let d = t * (57.29578 + s * (-19.09859 + s * (11.45916 + s * (-8.1851 + s * (5.7 + s * (-3.3 + s * 1.15)))))); if (b > a) d = 90 - d; if (x < 0) d = 180 - d; if (y < 0) d = 360 - d; return Math.round(d * 10) / 10 % 360; }

/* ---- a spot on a line ---- */
/** How much lies between a line's kerb and what stands beside it: `verge`, one number, or [left, right] as one goes along it. */
export function vergeOf(line, left = true) { const v = line.verge, n = Array.isArray(v) ? v[left ? 0 : 1] : v; return n > 0 ? n : 0; }
/**
 * The spot so far along a line, on its middle or beside it: { x, y, turn, ux, uy, s }. ux, uy: the way the line goes there. turn: as it
 * would stand there, its back to the plots and its face to the street (on the middle: along the line).
 * @param {{ points: readonly (readonly number[])[], wide?: number, verge?: any }} line
 * @param {number} s
 * @param {{ side?: "left" | "right" | "middle" | string, off?: number, of?: "kerb" | "verge" | string }} [options] off: so far out from the kerb, or from the verge's outer edge
 */
export function kerb(line, s, { side = "left", off = 0, of = "kerb" } = {}) {
  const P = line.points; let at = Math.max(0, s), q = null, gone = 0;
  for (let i = 1; i < P.length; i++) { const [ax, ay = 0] = P[i - 1], [bx, by = 0] = P[i], l = long(bx - ax, by - ay); if (!(l > 1e-9)) continue; q = { ax, ay, ux: (bx - ax) / l, uy: (by - ay) / l, l }; if (at <= l) break; if (i < P.length - 1) { at -= l; gone += l; } }
  if (!q) return null; const t = Math.min(at, q.l), k = side === "right" ? -1 : 1, mid = side === "middle", o = mid ? 0 : k * ((line.wide ?? 0) / 2 + (of === "verge" ? vergeOf(line, k > 0) : 0) + off);
  return { x: q.ax + q.ux * t - q.uy * o, y: q.ay + q.uy * t + q.ux * o, turn: (wayOf(q.ux, q.uy) + (mid || k < 0 ? 0 : 180)) % 360, ux: q.ux, uy: q.uy, s: gone + t };
}
/** Where a line comes nearest to a spot: { s, d, left, x, y, ux, uy }. d: from its middle. left: whether the spot lies to the left of it. */
export function nearestOn(line, x, y = 0) {
  const P = line.points; let best = Infinity, out = null, gone = 0;
  for (let i = 1; i < P.length; i++) { const [ax, ay = 0] = P[i - 1], [bx, by = 0] = P[i], l = long(bx - ax, by - ay); if (!(l > 1e-9)) continue; const ux = (bx - ax) / l, uy = (by - ay) / l, t = Math.max(0, Math.min(l, (x - ax) * ux + (y - ay) * uy)), px = ax + ux * t, py = ay + uy * t, d = (x - px) * (x - px) + (y - py) * (y - py); if (d < best - 1e-12) { best = d; out = { s: gone + t, d, left: ux * (y - ay) - uy * (x - ax) >= 0, x: px, y: py, ux, uy }; } gone += l; }
  if (out) out.d = Math.sqrt(out.d); return out;
}

/** What is wrong with a shape, in a few words, or "" if nothing is. */
export function shapeFault(s, side = false) {
  if (s.at !== undefined) { if (!nums(s.at, side ? 1 : 2)) return `at has to be ${side ? "[x]" : "[x, y]"}`; if (!num(s.r) || s.r <= 0) return "r has to be more than 0"; }
  else if (s.box !== undefined) { if (!nums(s.box, side ? 2 : 4)) return `box has to be ${side ? "[x0, x1]" : "[x0, y0, x1, y1]"}`; }
  else if (s.poly !== undefined) { if (!Array.isArray(s.poly) || s.poly.length < 3 || !s.poly.every((p) => nums(p, 2))) return "poly has to be three points or more, [x, y] each"; }
  else if (s.along !== undefined && typeof s.along !== "string") return "along has to be the id of a line";
  else for (const k of ["x", "y"]) if (Array.isArray(s[k]) && !(nums(s[k], 2) && s[k][1] >= s[k][0])) return `${k} has to be [from, to]`;
  if (s.up !== undefined && s.at?.length !== 3 && !(nums(s.up, 2) && s.up[1] >= s.up[0])) return "up has to be [lowest, highest]";
  return "";
}

/**
 * @typedef {{ at?: number[], r?: number, x?: any, y?: any, box?: number[], turn?: number, poly?: number[][], along?: string, from?: number, to?: number, wide?: number, up?: any }} ShapeData
 * @param {ShapeData} data
 * @param {{ form?: string, line?: (id: string) => ({ points: number[][], wide?: number } | null | undefined) }} [options] line: where a line's points are, for `along`
 */
export function createShape(data, { form = "land", line = () => null } = {}) {
  const side = form === "side", band = nums(data.up, 2) ? data.up : null, lo = band ? band[0] : -Infinity, hi = band ? band[1] : Infinity;
  const over = (up) => (up < lo ? lo - up : up > hi ? up - hi : 0);
  // flat: how far a spot is from the shape, below 0 in it. box: what it lies in. least: how thin it is, for whoever goes through it fast.
  /** @type {(x: number, y: number, up: number) => number} */ let flat = () => -Infinity;
  let box = [-Infinity, -Infinity, Infinity, Infinity], least = Infinity, spot = null, ball = false, kind = "all";
  if (data.at) {
    const [cx, b = 0, c] = data.at, r = data.r, cy = side ? 0 : b; kind = "round"; ball = data.at.length > 2; least = r * 2;
    if (ball) { flat = (x, y, up) => { const dx = x - cx, dy = side ? 0 : y - cy, dz = up - c; return Math.sqrt(dx * dx + dy * dy + dz * dz) - r; }; }
    else flat = side ? (x) => Math.abs(x - cx) - r : (x, y) => long(x - cx, y - cy) - r;
    box = [cx - r, cy - r, cx + r, cy + r];
  } else if (data.box) {
    const b = data.box, x0 = Math.min(b[0], side ? b[1] : b[2]), x1 = Math.max(b[0], side ? b[1] : b[2]), y0 = side ? 0 : Math.min(b[1], b[3]), y1 = side ? 0 : Math.max(b[1], b[3]); kind = "box"; least = side ? x1 - x0 : Math.min(x1 - x0, y1 - y0);
    const t = side ? 0 : data.turn || 0, c = cos(t), s = sin(t), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = (x1 - x0) / 2, d = (y1 - y0) / 2;
    flat = side ? (x) => Math.max(x0 - x, x - x1) : (x, y) => { const px = x - mx, py = y - my, u = Math.abs(px * c + py * s) - w, v = Math.abs(py * c - px * s) - d; return u > 0 && v > 0 ? long(u, v) : Math.max(u, v); };
    const W = w * Math.abs(c) + d * Math.abs(s), D = w * Math.abs(s) + d * Math.abs(c); box = [mx - W, my - D, mx + W, my + D];
  } else if (nums(data.x, 2) || (!side && nums(data.y, 2))) {
    const X = nums(data.x, 2) ? data.x : [-Infinity, Infinity], Y = !side && nums(data.y, 2) ? data.y : [-Infinity, Infinity]; kind = "stretch"; least = Math.min(X[1] - X[0], Y[1] - Y[0]); box = [X[0], Y[0], X[1], Y[1]];
    flat = (x, y) => { const u = Math.max(X[0] - x, x - X[1]), v = Math.max(Y[0] - y, y - Y[1]); return u > 0 && v > 0 ? long(u, v) : Math.max(u, v); };
  } else if (data.poly) {
    const P = data.poly, n = P.length; kind = "drawn"; box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of P) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    least = Math.min(box[2] - box[0], box[3] - box[1]) / 2;
    const far = (x, y) => {
      let inside = false, best = Infinity;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey, t = l ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l)) : 0, dx = x - ax - ex * t, dy = y - ay - ey * t;
        best = Math.min(best, dx * dx + dy * dy); if ((by > y) !== (ay > y) && x < (ax - bx) * (y - by) / (ay - by) + bx) inside = !inside;
      }
      return inside ? -Math.sqrt(best) : Math.sqrt(best);
    };
    ball = side; flat = side ? (x, y, up) => far(x, up) : far;
  } else if (data.along !== undefined) {
    const L = line(data.along); kind = "along";
    if (!L) { flat = () => Infinity; box = [0, 0, 0, 0]; spot = () => null; least = 0; }
    else {
      const half = (data.wide ?? L.wide ?? 0) / 2, from = data.from ?? 0, to = data.to ?? Infinity, parts = []; let s = 0; box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 1; i < L.points.length; i++) {
        const [ax, ay = 0] = L.points[i - 1], [bx, by = 0] = L.points[i], l = long(bx - ax, by - ay), a = Math.max(0, from - s), b = Math.min(l, to - s); s += l;
        if (!l || b <= a) continue; const ux = (bx - ax) / l, uy = (by - ay) / l, p = { x: ax + ux * a, y: ay + uy * a, ux, uy, l: b - a }; parts.push(p);
        for (const [x, y] of [[p.x, p.y], [p.x + ux * p.l, p.y + uy * p.l]]) { box[0] = Math.min(box[0], x - half); box[1] = Math.min(box[1], y - half); box[2] = Math.max(box[2], x + half); box[3] = Math.max(box[3], y + half); }
      }
      least = half * 2; if (!parts.length) box = [0, 0, 0, 0];
      flat = (x, y) => { let best = Infinity; for (const p of parts) { const t = Math.max(0, Math.min(p.l, (x - p.x) * p.ux + (y - p.y) * p.uy)), dx = x - p.x - p.ux * t, dy = y - p.y - p.uy * t; best = Math.min(best, dx * dx + dy * dy); } return Math.sqrt(best) - half; };
      const all = parts.reduce((n, p) => n + p.l, 0);
      spot = (next) => { let at = next() * all, p = parts[0]; if (!p) return null; for (p of parts) { if (at <= p.l) break; at -= p.l; } const o = (next() * 2 - 1) * half; return [p.x + p.ux * at - p.uy * o, p.y + p.uy * at + p.ux * o]; };
    }
  }
  const out = (x, y = 0, up = 0) => Math.max(0, flat(x, y, up), ball && !band ? 0 : over(up));
  return {
    kind, box, least: band ? Math.min(least, hi - lo) : least, up: band, ball,
    /** How far (x, y, up) is out of it, or 0. */
    out,
    /** How far in from its edge (x, y, up) lies, below 0 outside: how deep a lake is by then. */
    deep: (x, y = 0, up = 0) => -flat(x, y, up),
    /** Whether it is in it, or no farther than `more` out of it. */
    has: (x, y = 0, up = 0, more = 0) => out(x, y, up) <= more,
    /**
     * A spot in it, by dice: [x, y, up], or null where there is none (a line that isn't there, everywhere).
     * @param {() => number} next
     */
    spot(next) {
      if (kind === "all" || box[2] - box[0] === Infinity || (!side && box[3] - box[1] === Infinity)) return null;
      const height = () => (band ? lo + (hi - lo) * next() : 0);
      if (spot) { const p = spot(next); return p && [p[0], p[1], height()]; }
      // (Thrown until it lies in the shape: no angles, and every spot is as likely as any other.)
      let x = (box[0] + box[2]) / 2, y = side ? 0 : (box[1] + box[3]) / 2, up = ball && data.at ? data.at[2] : 0;
      for (let k = 0; k < 40; k++) {
        const a = box[0] + (box[2] - box[0]) * next(), b = side && !data.poly ? 0 : box[1] + (box[3] - box[1]) * next();
        if (side && data.poly) { if (flat(a, 0, b) <= 0) return [a, 0, b]; continue; }
        const u = ball ? data.at[2] + (next() * 2 - 1) * data.r : height();
        if (out(a, b, u) === 0) return [a, b, u];
      }
      return side && data.poly ? null : [x, y, up || (band ? (lo + hi) / 2 : 0)];
    },
  };
}
