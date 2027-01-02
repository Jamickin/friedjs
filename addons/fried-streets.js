// fried-streets.js -- optional addon: how a map's streets hang together.
//
// A fried-world knows its streets one by one. This finds where they meet,
// what leaves from there and which ends lead nowhere, so that a game can make
// lanes, a way from here to there, stops with the name of the next cross
// street, or lights on a crossing. It draws nothing and decides nothing: who
// keeps left and who goes first is the game's.
//
//   import { createNet } from "./fried-streets.js";
//   const net = createNet(world, { within: 2 });               // or a plain list of lines: { id, points, wide, oneWay, level }
//   net.joins;                                                 // [{ id, x, y, ways, arms: [{ line, s, end, ux, uy }] }]
//   net.next("main", 120);                                     // the next join on from there: { join, s, far }
//   net.cross("main", 120);                                    // the nearest street with another name: { name, line, join, far }
//   net.spot("main", 120, { side: "left", off: 1.7 });         // where somebody waits: { x, y, turn, ux, uy, s }
//
// Made once for the whole map, and not kept up to date: after `world.change`
// or `world.lock` make another. Streets of endless ground aren't in it, since
// they come and go with the pieces. Runs in Node.

import { kerb, nearestOn } from "./fried-shape.js";

const long = (x, y) => Math.sqrt(x * x + y * y), lengthOf = (P) => { let n = 0; for (let i = 1; i < P.length; i++) n += long(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return n; };

/**
 * @param {any} source a fried-world, or a list of lines
 * @param {{ within?: number, kinds?: string | readonly string[] | null }} [options]
 *   within: streets that come no nearer than this to each other are joined too: map data often stops short of the
 *   middle of the street it runs into. kinds: only lines of these; left out, all but the paths that rules laid.
 */
export function createNet(source, { within = 0.5, kinds = null } = {}) {
  const only = kinds ? new Set([].concat(kinds)) : null, all = (typeof source?.lines === "function" ? source.lines() : source ?? []).filter((l) => l?.points?.length > 1 && (only ? only.has(l.kind) : !l.path));
  const lines = new Map(all.map((l) => [l.id, { line: l, long: l.long ?? lengthOf(l.points), level: l.level || 0, at: [] }])), near = Math.max(within, 1e-6);

  /* ---- where two of them touch ---- */
  // Every stretch in squares as wide as a few streets, so that each is held against its neighbours alone.
  const parts = []; for (const q of lines.values()) { let s = 0; const P = q.line.points; for (let i = 1; i < P.length; i++) { const [ax, ay = 0] = P[i - 1], [bx, by = 0] = P[i], l = long(bx - ax, by - ay); if (l > 1e-9) parts.push({ q, ax, ay, bx, by, l, s, ux: (bx - ax) / l, uy: (by - ay) / l }); s += l; } }
  const size = Math.max(near * 4, parts.reduce((n, p) => n + p.l, 0) / Math.max(1, parts.length)), bins = new Map();
  parts.forEach((p, n) => { for (let i = Math.floor((Math.min(p.ax, p.bx) - near) / size); i <= Math.floor((Math.max(p.ax, p.bx) + near) / size); i++) for (let j = Math.floor((Math.min(p.ay, p.by) - near) / size); j <= Math.floor((Math.max(p.ay, p.by) + near) / size); j++) { const k = i + ":" + j, b = bins.get(k); if (b) b.push(n); else bins.set(k, [n]); } });
  const found = [], tell = (x, y, a, sa, b, sb) => { found.push({ x, y, a, sa, b, sb }); };
  const to = (p, x, y) => { const t = Math.max(0, Math.min(p.l, (x - p.ax) * p.ux + (y - p.ay) * p.uy)); return [t, long(x - p.ax - p.ux * t, y - p.ay - p.uy * t)]; };
  const seen = new Set();
  for (const b of bins.values()) for (let m = 0; m < b.length; m++) for (let n = m + 1; n < b.length; n++) {
    const p = parts[b[m]], o = parts[b[n]], k = b[m] * parts.length + b[n]; if (p.q === o.q || seen.has(k)) continue; seen.add(k);
    const level = p.q.level === o.q.level;
    // An end or a corner of the one on the other. (A deck and a street under it meet only where one of them ends.)
    for (const [u, v] of [[p, o], [o, p]]) for (const last of [false, true]) {
      const x = last ? u.bx : u.ax, y = last ? u.by : u.ay, s = last ? u.s + u.l : u.s; if (!level && s > 1e-6 && s < u.q.long - 1e-6) continue;
      const [t, d] = to(v, x, y); if (d <= near) tell(x, y, u.q, s, v.q, v.s + t);
    }
    // Or straight across each other.
    const det = p.ux * o.uy - p.uy * o.ux; if (!level || Math.abs(det) < 1e-9) continue; const dx = o.ax - p.ax, dy = o.ay - p.ay, t = (dx * o.uy - dy * o.ux) / det, w = (dx * p.uy - dy * p.ux) / det;
    if (t >= 0 && t <= p.l && w >= 0 && w <= o.l) tell(p.ax + p.ux * t, p.ay + p.uy * t, p.q, p.s + t, o.q, o.s + w);
  }

  /* ---- touches that lie together are one join ---- */
  const up = found.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, cell = new Map(), key = (i, j) => i + ":" + j;
  found.forEach((f, n) => { const i = Math.floor(f.x / near / 2), j = Math.floor(f.y / near / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of cell.get(key(i + a, j + b)) ?? []) if (long(found[m].x - f.x, found[m].y - f.y) <= near + 1e-9 && (found[m].a.level === f.a.level || found[m].b.level === f.b.level || found[m].a === f.b || found[m].b === f.a)) up[top(n)] = top(m); const k = key(i, j); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(n); });
  const groups = new Map(); found.forEach((f, n) => { const t = top(n); if (!groups.has(t)) groups.set(t, []); groups.get(t).push(f); });
  const joins = [...groups.values()].map((g) => {
    const arms = [], take = (q, s) => { const e = Math.max(near, 1e-3), was = arms.find((a) => a.q === q && Math.abs(a.s - s) <= e * 2); if (was) { was.sum += s; was.n++; was.low = Math.min(was.low, s); was.high = Math.max(was.high, s); } else arms.push({ q, s, sum: s, n: 1, low: s, high: s }); };
    for (const f of g) { take(f.a, f.sa); take(f.b, f.sb); }
    const e = Math.max(near, 1e-3), out = arms.map((a) => { const end = a.low <= e ? "first" : a.high >= a.q.long - e ? "last" : null, s = end === "first" ? 0 : end === "last" ? a.q.long : a.sum / a.n, k = kerb(a.q.line, s, { side: "middle" }); return { line: a.q.line, s, end, ux: k.ux, uy: k.uy }; }).sort((a, b) => (a.line.id < b.line.id ? -1 : a.line.id > b.line.id ? 1 : a.s - b.s));
    return { id: `${out[0].line.id}@${Math.round(out[0].s * 10) / 10}`, x: g.reduce((n, f) => n + f.x, 0) / g.length, y: g.reduce((n, f) => n + f.y, 0) / g.length, /* How many ways lead away: 2 is one street that goes on as another. */ ways: out.reduce((n, a) => n + (a.end ? 1 : 2), 0), arms: out };
  }).sort((a, b) => a.x - b.x || a.y - b.y);
  for (const j of joins) for (const a of j.arms) lines.get(a.line.id).at.push({ join: j, s: a.s });
  for (const q of lines.values()) q.at.sort((a, b) => a.s - b.s);

  const nameOf = (l) => l.name ?? l.id;
  const net = {
    joins,
    /** The joins along a street, in order: [{ join, s }]. */
    of: (id) => lines.get(id)?.at ?? [],
    /** The next join on from there (`way` 1), or back (-1): { join, s, far }, or null. */
    next(id, s, way = 1) { let best = null; for (const a of net.of(id)) if (way > 0 ? a.s > s + 1e-6 : a.s < s - 1e-6) { if (!best || (way > 0 ? a.s < best.s : a.s > best.s)) best = a; } return best && { join: best.join, s: best.s, far: Math.abs(best.s - s) }; },
    /** The nearest street with another name, as one says where a stop is: { name, line, join, far }, or null. */
    cross(id, s) { const own = lines.get(id); let best = null; if (own) for (const a of own.at) { const o = a.join.arms.find((q) => nameOf(q.line) !== nameOf(own.line)), far = Math.abs(a.s - s); if (o && (!best || far < best.far)) best = { name: nameOf(o.line), line: o.line, join: a.join, far }; } return best; },
    /** Ends that lead nowhere: [{ line, end: "first" | "last", x, y, ux, uy }]. ux, uy: on out of it. There streets could go on. */
    ends: () => [...lines.values()].flatMap((q) => (q.line.closed ? [] : ["first", "last"].filter((end) => !q.at.some((a) => a.join.arms.some((m) => m.line === q.line && m.end === end))).map((end) => { const k = kerb(q.line, end === "last" ? q.long : 0, { side: "middle" }), w = end === "last" ? 1 : -1; return { line: q.line, end, x: k.x, y: k.y, ux: k.ux * w, uy: k.uy * w }; }))),
    /** The spot so far along a street, on its middle or beside it, as `kerb` in fried-shape gives it. */
    spot: (id, s, options) => { const q = lines.get(id); return q ? kerb(q.line, s, options) : null; },
    /** Where a street comes nearest to a spot: { s, d, left, .. }. */
    nearest: (id, x, y) => { const q = lines.get(id); return q ? nearestOn(q.line, x, y) : null; },
  };
  return net;
}
