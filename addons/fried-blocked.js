// fried-blocked.js -- optional addon: what on a map is in the way.
//
// A taxi asks this for its corners in every step: is there something solid
// here, how deep am I in it, and which way is out? Solid is what its kind says
// (`solid: true`, or `solid: "round"` for a tree), and a line that says so, a
// wall or a fence. An area with `open: true` and a path to somebody's house
// are holes in such a line.
//
//   import { createBlocked } from "./fried-blocked.js";
//   const blocked = createBlocked(world);                    // a fried-world
//   const hit = blocked.at(x, y);                            // null, or { deep, ux, uy, thing, line }
//   if (hit) { car.x += hit.ux * hit.deep; car.y += hit.uy * hit.deep; }
//
// What stands round a spot is looked up once, for a small square at a time, and
// kept; after that an answer takes well under a millionth of a second. The
// first look near something new makes the pieces round it, unless a walker has
// them already: let one run ahead of whoever drives fast. Runs in Node.

import { createShape, cos, sin } from "./fried-shape.js";

/**
 * @param {any} world
 * @param {{ cell?: number, solid?: ((kind: any, thing: any) => boolean | string | undefined) | null }} [options]
 *   cell: how wide a small square is. solid: the game's own say about a thing (undefined: what its kind says).
 */
export function createBlocked(world, { cell = world.piece / 16, solid = null } = {}) {
  const cells = new Map(), HIT = { deep: 0, ux: 1, uy: 0, thing: null, line: null }, near = []; let stamp = -1, last = null, li = NaN, lj = NaN;
  const side = world.form === "side";

  function look(i, j) {
    const x0 = i * cell, y0 = side ? -Infinity : j * cell, x1 = x0 + cell, y1 = side ? Infinity : y0 + cell, r = world.widest, mx = (x0 + x1) / 2, my = side ? 0 : (y0 + y1) / 2, half = cell * 0.7072, things = [], lines = [], holes = [];
    world.between(x0 - r, x1 + r, { y0: y0 - r, y1: y1 + r, out: near });
    for (const t of near) {
      const k = world.kind(t.kind), how = solid?.(k, t) ?? t.solid ?? k.solid; if (!how) continue; const reach = Math.sqrt(t.w * t.w + t.d * t.d) / 2; if (Math.abs(t.x - mx) > reach + half || (!side && Math.abs(t.y - my) > reach + half)) continue;
      things.push({ t, x: t.x, y: t.y, w: t.w / 2, d: t.d / 2, c: cos(t.turn), s: sin(t.turn), round: how === "round", lo: t.up, hi: t.up + t.h, poly: t.poly ?? null, shape: t.poly ? createShape({ poly: t.poly }) : null });
    }
    if (!side) {
      const [a, b] = world.where(x0, y0), [c, d] = world.where(x1, y1);
      for (let u = a; u <= c; u++) for (let v = b; v <= d; v++) for (const p of world.at(u, v).parts) {
        const l = p.line; if ((!l.solid && !l.path) || l.level) continue; const t = Math.max(0, Math.min(p.l, (mx - p.ax) * p.ux + (my - p.ay) * p.uy)), dx = mx - p.ax - p.ux * t, dy = my - p.ay - p.uy * t, e = l.half + half; if (dx * dx + dy * dy > e * e) continue;
        if (l.path) { if (!holes.includes(p)) holes.push(p); } else if (!lines.some((q) => q.p === p)) lines.push({ p, half: l.half, hi: l.h > 0 ? l.h : Infinity });
      }
      // (Only what may be holed need know of holes.)
      if (lines.length) for (const a of world.areas()) if (a.open === true) { const s = world.shape(a), q = s.box; if (q[2] >= x0 && q[0] <= x1 && q[3] >= y0 && q[1] <= y1) holes.push(s); }
    }
    return things.length || lines.length ? { things, lines, holes } : null;
  }
  const holed = (holes, x, y) => { for (const h of holes) { if (h.has) { if (h.has(x, y)) return true; continue; } const t = (x - h.ax) * h.ux + (y - h.ay) * h.uy, o = (y - h.ay) * h.ux - (x - h.ax) * h.uy, e = h.line.half; if (t >= -e && t <= h.l + e && o >= -e && o <= e) return true; } return false; };
  const put = (deep, ux, uy, thing, line) => { if (deep <= HIT.deep) return; HIT.deep = deep; HIT.ux = ux; HIT.uy = uy; HIT.thing = thing; HIT.line = line; };

  return {
    /**
     * What is in the way at a spot: { deep, ux, uy, thing, line }, or null. deep: how far in; ux, uy: the shortest way out. Of several things the one they
     * are deepest in. The same object each time. up: how high over the ground (a sign over the road is in nobody's way).
     */
    at(x, y = 0, up = 0) {
      if (stamp !== world.stamp) { stamp = world.stamp; cells.clear(); li = NaN; }
      const i = Math.floor(x / cell), j = side ? 0 : Math.floor(y / cell);
      if (i !== li || j !== lj) { const k = i * 67108864 + j; let c = cells.get(k); if (c === undefined) { if (cells.size > 50000) cells.clear(); cells.set(k, (c = look(i, j))); } last = c; li = i; lj = j; }
      if (!last) return null; HIT.deep = 0;
      const T = last.things; for (let n = 0; n < T.length; n++) {
        const q = T[n]; if (up < q.lo || up >= q.hi) continue; const dx = x - q.x, dy = y - q.y;
        if (q.poly) { const d = q.shape.deep(x, y); if (d > HIT.deep) out(q, x, y, d); continue; }
        if (q.round) { const d = Math.sqrt(dx * dx + dy * dy); if (d < q.w) put(q.w - d, d > 1e-9 ? dx / d : 1, d > 1e-9 ? dy / d : 0, q.t, null); continue; }
        const u = dx * q.c + dy * q.s, v = dy * q.c - dx * q.s, a = q.w - Math.abs(u), b = q.d - Math.abs(v); if (a <= 0 || b <= 0) continue;
        if (a < b || side) { const m = u < 0 ? -1 : 1; put(a, q.c * m, q.s * m, q.t, null); } else { const m = v < 0 ? -1 : 1; put(b, -q.s * m, q.c * m, q.t, null); }
      }
      const L = last.lines; for (let n = 0; n < L.length; n++) {
        const { p, half, hi } = L[n]; if (up < 0 || up >= hi) continue; const t = (x - p.ax) * p.ux + (y - p.ay) * p.uy; if (t < -half || t > p.l + half) continue; const o = (y - p.ay) * p.ux - (x - p.ax) * p.uy; if (o >= half || o <= -half || half - Math.abs(o) <= HIT.deep) continue;
        if (last.holes.length && holed(last.holes, x, y)) continue; const m = o < 0 ? -1 : 1; put(half - Math.abs(o), -p.uy * m, p.ux * m, null, p.line);
      }
      return HIT.deep > 0 ? HIT : null;
    },
  };
  // Out of an outline by its nearest wall.
  function out(q, x, y, deep) {
    const P = q.poly; let best = Infinity, ux = 1, uy = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], ay = P[j][1], ex = P[i][0] - ax, ey = P[i][1] - ay, l = ex * ex + ey * ey, t = l ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l)) : 0, dx = ax + ex * t - x, dy = ay + ey * t - y, d = dx * dx + dy * dy; if (d < best) { best = d; ux = dx; uy = dy; } }
    const l = Math.sqrt(best); put(deep, l > 1e-9 ? ux / l : 1, l > 1e-9 ? uy / l : 0, q.t, null);
  }
}
