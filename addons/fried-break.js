// fried-break.js -- optional addon: things that come apart where they are hit.
//
// A thing made of parts holds together at the seams between them. A blow brings
// work, in joules, and a crack costs work: so many for every square metre torn
// open. Near the blow the cracks are paid for first, then further out, until
// the work is used up; what no longer hangs together is another thing, with a
// weight of its own, and floats or sinks by itself. Rules only, no picture, no
// Math.random: the same seed and the same blows break it the same way. Runs in Node.
//
//   import { createBreaks, TOUGH } from "./fried-break.js";
//   const breaks = createBreaks(solids, { seed: 7 });
//   const wall = solids.add({ shapes: bricks.map((points) => ({ points, tough: TOUGH.stone })) });
//   solids.meet = breaks.meet;                       // what flies into it breaks it
//   solids.step(); breaks.step((pieces) => crash(pieces.length));
//   breaks.hit(wall, { x: 3, y: 1, kick: 900 });     // or a blow of the game's own -> null, or the pieces
//
// Only parts that have `tough` break. Rooms in a hull (see fried-float) go with
// the piece that has most of their walls, and wherever a wall is missing there
// is a gap that the sea comes in by.

/** What it costs to tear a square metre open, J/m². Real ones, roundly: iron bends before it tears, glass hardly minds. */
export const TOUGH = Object.freeze({ glass: 10, ice: 5, stone: 120, wood: 8000, iron: 150000 });

const NEAR = 5e-3;          // m: edges so near each other touch
const LEAST = 0.1;          // a crack that gets less than this share of what it costs doesn't even begin

/** Cuts a shape without inward corners in two, along the line through (x, y) that runs (dx, dy). -> one or two lists of points */
export function cut(points, x, y, dx, dy) {
  const a = [], b = [], n = points.length;
  for (let i = 0; i < n; i += 2) {
    const px = points[i], py = points[i + 1], qx = points[(i + 2) % n], qy = points[(i + 3) % n], s = dx * (py - y) - dy * (px - x), t = dx * (qy - y) - dy * (qx - x);
    if (s >= 0) a.push(px, py); if (s <= 0) b.push(px, py); if ((s > 0 && t < 0) || (s < 0 && t > 0)) { const k = s / (s - t), cx = px + (qx - px) * k, cy = py + (qy - py) * k; a.push(cx, cy); b.push(cx, cy); }
  }
  return [a, b].filter((p) => p.length >= 6 && areaOf(p) > 1e-9);
}
function areaOf(p) { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }
function boxOf(p) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }
function middleOf(p) { let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; } return [(x * 2) / p.length, (y * 2) / p.length]; }
function within(p, x, y, by = 0) { for (let i = 0, n = p.length; i < n; i += 2) { const ex = p[(i + 2) % n] - p[i], ey = p[(i + 3) % n] - p[i + 1]; if (((x - p[i]) * ey - (y - p[i + 1]) * ex) / Math.sqrt(ex * ex + ey * ey) > by) return false; } return true; }
const cornersOf = (s) => { if (s.points) return s.points; const r = s.radius, x = s.x || 0, y = s.y || 0, k = 0.7071067811865476; return [[1, 0], [k, k], [0, 1], [-k, k], [-1, 0], [-k, -k], [0, -1], [k, -k]].flatMap(([a, b]) => [x + a * r, y + b * r]); };
/** The longest way across a shape, as a direction, and how thick it is across that. */
function grainOf(p) {
  let far = 0, dx = 1, dy = 0; for (let i = 0; i < p.length; i += 2) { const ex = p[(i + 2) % p.length] - p[i], ey = p[(i + 3) % p.length] - p[i + 1], d = ex * ex + ey * ey; if (d > far) { far = d; dx = ex; dy = ey; } }
  const L = Math.sqrt(far); return { x: dx / L, y: dy / L, long: L, thick: areaOf(p) / L };
}
// Where the edge from (ax, ay), L long along (ex, ey), runs against an edge of `q`: [from, to] along it, or nothing. `facing`: 1 where the two look at each other, -1 where they look the same way.
function against(ax, ay, ex, ey, L, q, facing, into) {
  for (let j = 0, m = q.length; j < m; j += 2) {
    const bx = q[j] - ax, by = q[j + 1] - ay, cx = q[(j + 2) % m] - ax, cy = q[(j + 3) % m] - ay; if (Math.abs(bx * ey - by * ex) > NEAR || Math.abs(cx * ey - cy * ex) > NEAR) continue;
    let t0 = bx * ex + by * ey, t1 = cx * ex + cy * ey; if (facing > 0 ? t1 >= t0 : t0 >= t1) continue; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; } t0 = Math.max(0, t0); t1 = Math.min(L, t1); if (t1 - t0 > NEAR) into.push([t0, t1]);
  }
  return into;
}

/** @param {any} world  what holds the bodies: fried-solid's `createSolids`, or anything with `part(body, pieces)` and `back(body, x, y, out)` */
export function createBreaks(world, { seed = 1, hole = 0.3, shards = 4, crumb = 0.003, reach = 0.5 } = {}) {
  if (!world || typeof world.part !== "function" || typeof world.back !== "function") throw new TypeError("createBreaks: it takes the world the things are in, what createSolids gives");
  let state = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) | 0; const /** @type {any[]} */ due = [], spot = { x: 0, y: 0 };
  const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const toughOf = (s) => (s.tough > 0 ? s.tough : 0);
  const breakable = (b) => !!b && b.shapes.some(toughOf);

  // What it costs to break a part across.
  const across = (s) => toughOf(s) * grainOf(cornersOf(s)).thick * (s.deep || 1);

  /** The seams of a thing, worked out once; `breaks` does it by itself at the first blow. Call it beforehand for a hull with open sides, so that its gaps are known. */
  function frame(b) {
    const S = b.shapes, joints = [], P = S.map(cornersOf), B = P.map(boxOf);          // (most pairs are nowhere near each other: the box round each says so at once)
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const p = P[i], n = p.length; if (B[i][0] > B[j][2] + 0.02 || B[j][0] > B[i][2] + 0.02 || B[i][1] > B[j][3] + 0.02 || B[j][1] > B[i][3] + 0.02) continue;
      for (let e = 0; e < n; e += 2) {
        const ax = p[e], ay = p[e + 1]; let ex = p[(e + 2) % n] - ax, ey = p[(e + 3) % n] - ay; const L = Math.sqrt(ex * ex + ey * ey); ex /= L; ey /= L;
        // (no two seams are quite as good: a third more or less, by the seed)
        for (const [t0, t1] of against(ax, ay, ex, ey, L, P[j], 1, [])) joints.push({ a: i, b: j, x: ax + (ex * (t0 + t1)) / 2, y: ay + (ey * (t0 + t1)) / 2, long: t1 - t0, holds: Math.min(toughOf(S[i]) || Infinity, toughOf(S[j]) || Infinity) * (t1 - t0) * Math.min(S[i].deep || 1, S[j].deep || 1) * (0.67 + 0.66 * random()), worn: 0 });
      }
    }
    b.joints = joints; if (b.rooms) for (const r of b.rooms) r.gaps = gapsOf(r, P, b.rooms, [], r.gaps || []); return b;
  }

  // Where a room has no wall. A wall that was shot away leaves a hole `hole` metres across; one that tore off along its seams leaves the whole side open.
  function gapsOf(room, walls, rooms, shot, old) {
    const p = room.points, n = p.length, gaps = old.filter((g) => g.own !== true);
    for (let e = 0; e < n; e += 2) {
      const ax = p[e], ay = p[e + 1]; let ex = p[(e + 2) % n] - ax, ey = p[(e + 3) % n] - ay; const L = Math.sqrt(ex * ex + ey * ey); ex /= L; ey /= L;
      const has = []; for (const q of walls) against(ax, ay, ex, ey, L, q, 1, has); has.sort((s, t) => s[0] - t[0]); has.push([L, L]); let at = 0;
      for (const [t0, t1] of has) {
        if (t0 - at > 0.02) {
          const m = (at + t0) / 2, x = ax + ex * m, y = ay + ey * m, was = old.find((g) => g.own && Math.abs((g.x0 + g.x1) / 2 - x) < 0.02 && Math.abs((g.y0 + g.y1) / 2 - y) < 0.02), g = { x0: ax + ex * at, y0: ay + ey * at, x1: ax + ex * t0, y1: ay + ey * t0, deep: was ? was.deep : shot.some((q) => within(q, x, y, 0.05)) ? Math.min(hole, room.deep || 1) : room.deep || 1, own: true, to: -1 };
          for (const far of [0.05, 0.15, 0.3]) { const k = rooms.findIndex((r) => r !== room && within(r.points, x + ey * far, y - ex * far)); if (k >= 0) { g.to = k; break; } }
          gaps.push(g);
        }
        at = Math.max(at, t1);
      }
    }
    return gaps;
  }
  const perimeter = (p) => { let L = 0; for (let i = 0, n = p.length; i < n; i += 2) { const x = p[(i + 2) % n] - p[i], y = p[(i + 3) % n] - p[i + 1]; L += Math.sqrt(x * x + y * y); } return L; };
  function walled(room, walls) { const p = room.points, n = p.length; let sum = 0; for (let e = 0; e < n; e += 2) { const ex = p[(e + 2) % n] - p[e], ey = p[(e + 3) % n] - p[e + 1], L = Math.sqrt(ex * ex + ey * ey); for (const q of walls) for (const [s, t] of against(p[e], p[e + 1], ex / L, ey / L, L, q, 1, [])) sum += t - s; } return sum; }

  const out = { spent: 0, struck: false };
  // The blow spreads from where it fell. The nearest crack is offered all of it, those further off less and less of what is left; a crack that gets what it costs goes right through, one that gets less has begun.
  function strike(b, x, y, work, far) {
    out.spent = 0; out.struck = false; if (!(work > 0) || !breakable(b)) return out; if (!b.joints) frame(b); const S = b.shapes, gone = b.gone || (b.gone = new Set());
    let at = -1, near = Infinity; for (let i = 0; i < S.length; i++) { if (gone.has(i)) continue; const s = S[i], p = cornersOf(s); let d = 0; if (!within(p, x, y)) { d = Infinity; for (let e = 0, n = p.length; e < n; e += 2) { const ex = p[(e + 2) % n] - p[e], ey = p[(e + 3) % n] - p[e + 1], t = Math.max(0, Math.min(1, ((x - p[e]) * ex + (y - p[e + 1]) * ey) / (ex * ex + ey * ey))), qx = x - p[e] - ex * t, qy = y - p[e + 1] - ey * t; d = Math.min(d, qx * qx + qy * qy); } } if (d < near) { near = d; at = i; } }
    if (at < 0) return out; const s = S[at], open = []; let left = work;
    if (toughOf(s)) open.push({ part: s, holds: across(s), far: 0 });
    for (const j of b.joints) if (j.worn < j.holds && j.holds < Infinity) { const d2 = ((j.x - x) * (j.x - x) + (j.y - y) * (j.y - y)) / (far * far); if (d2 < 16) open.push({ joint: j, holds: j.holds, far: d2 }); }
    open.sort((p, q) => p.far - q.far);
    for (const c of open) {
      const j = c.joint, of = j || c.part; if (j && (gone.has(j.a) || gone.has(j.b))) continue;              // (the seams of a part that is gone needn't be torn any more)
      const offer = left / ((1 + c.far) * (1 + c.far)), need = c.holds - (of.worn || 0);
      if (offer >= need) { left -= need; of.worn = c.holds; if (c.part) { gone.add(at); b.hitAt = [x, y, work / c.holds]; out.struck = true; } } else if (offer >= LEAST * c.holds) { of.worn = (of.worn || 0) + offer; left -= offer; }
    }
    out.spent = work - Math.max(0, left); return out;
  }

  // A part that is hit through breaks across its grain: first where it was hit, then the biggest piece that is left.
  function shatter(s, x, y, strength) {
    const p = cornersOf(s), g = grainOf(p), c = middleOf(p); let list = [p]; const n = Math.max(1, Math.min(shards, 1 + Math.floor(strength)) - 1); if (!within(p, x, y, -0.15 * g.thick)) { const t = Math.max(-0.35, Math.min(0.35, ((x - c[0]) * g.x + (y - c[1]) * g.y) / g.long)) * g.long; x = c[0] + g.x * t; y = c[1] + g.y * t; }
    for (let i = 0; i < n; i++) {
      list.sort((a, b) => areaOf(b) - areaOf(a)); const big = list[0], h = grainOf(big), m = middleOf(big), t = i ? (random() - 0.5) * 0.5 * h.long : 0, lean = (random() - 0.5) * 1.6, px = i ? m[0] + h.x * t : x, py = i ? m[1] + h.y * t : y;
      const two = cut(big, px, py, -h.y + h.x * lean, h.x + h.y * lean); if (two.length === 2) list.splice(0, 1, ...two);
    }
    return list.filter((q) => areaOf(q) > crumb).map((points) => ({ ...s, points, radius: 0, worn: 0 }));
  }

  // What hangs together still? Everything else is a thing of its own from now on.
  function apart(b, kick) {
    const S = b.shapes, gone = b.gone || new Set(), n = S.length, up = S.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; }, hit = b.hitAt; b.gone = undefined; b.hitAt = undefined;
    for (const j of b.joints) if (j.worn < j.holds && !gone.has(j.a) && !gone.has(j.b)) up[root(j.a)] = root(j.b);
    const groups = new Map(); for (let i = 0; i < n; i++) if (!gone.has(i)) { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
    if (!gone.size && groups.size < 2) return null;
    const shot = [...gone].map((i) => cornersOf(S[i])), /** @type {any[]} */ pieces = [...groups.values()].map((ids) => {
      const at = new Map(ids.map((i, k) => [i, k])); return { shapes: ids.map((i) => S[i]), joints: b.joints.filter((j) => j.worn < j.holds && at.has(j.a) && at.has(j.b)).map((j) => ({ ...j, a: at.get(j.a), b: at.get(j.b) })), rooms: [], walls: ids.map((i) => cornersOf(S[i])) };
    });
    for (const r of b.rooms || []) { let most = 0, best = null; for (const p of pieces) { const w = walled(r, p.walls); if (w > most) { most = w; best = p; } } if (best && most > 0.25 * perimeter(r.points)) best.rooms.push(r); }
    for (const p of pieces) { for (const r of p.rooms) r.gaps = gapsOf(r, p.walls, p.rooms, shot, r.gaps || []); delete p.walls; }
    const bits = []; for (const i of gone) for (const q of shatter(S[i], hit ? hit[0] : 0, hit ? hit[1] : 0, hit ? hit[2] : 1)) { const t = { shapes: [q], joints: [], rooms: [] }; bits.push(t); pieces.push(t); }
    const made = world.part(b, pieces);
    // What the blow was stopped by flies off with half of its push; the rest went into the whole.
    if (kick && kick.by) { let m = 0; const light = made.filter((o) => bits.some((t) => t.shapes[0].points.length && o.joints === t.joints)); for (const o of light) m += o.mass; for (const o of light) { Object.defineProperty(o, "lets", { value: kick.by, writable: true, configurable: true }); o.vx += kick.x / m; o.vy += kick.y / m; } }
    return made;
  }
  const workOf = (b, o) => (o.energy !== undefined ? +o.energy : ((+o.kick || 0) * (+o.kick || 0)) / (2 * b.mass));

  const breaks = {
    frame,
    /**
     * A blow at a point of the world: `kick` in N·s, or `energy` in J; `reach`, how far it spreads (m).
     * -> null if it held, or the things it is now, the biggest first. That one is the same object as before. They have the speed they had: a push is the game's to give.
     */
    hit(body, o = /** @type {any} */ ({})) { world.back(body, o.x ?? body.x, o.y ?? body.y, spot); strike(body, spot.x, spot.y, workOf(body, o), o.reach > 0 ? +o.reach : reach); return body.joints ? apart(body, null) : null; },
    /** J that the last blow used up in cracks. */
    get spent() { return out.spent; },

    /** For `solids.meet`: two that begin to touch. What is hit hard enough breaks in `breaks.step()`, and the other goes on through it with what it has left. */
    meet(a, b, at) {
      if ((b && b.lets === a && a) || (a && a.lets === b)) return false; if (at.hard < 1) return undefined;
      const one = breakable(a), two = breakable(b); if (!one && !two) return undefined; const work = one && two ? at.energy / 2 : at.energy; let spent = 0, through = false;
      for (const [me, by, way] of [[a, b, -1], [b, a, 1]]) {
        if (!(me === a ? one : two)) continue; world.back(me, at.x, at.y, spot); strike(me, spot.x, spot.y, work, reach); if (!out.spent) continue; spent += out.spent; let d = due.find((q) => q.body === me); if (!d) { d = { body: me, by: null, x: 0, y: 0, at: { x: at.x, y: at.y, hard: at.hard } }; due.push(d); }
        if (out.struck) { through = true; d.by = by; d.way = way; }
      }
      if (!through) return undefined;
      // As much slower as the cracks cost. That push goes half into the splinters, half into what is left standing.
      const k = at.hard * (1 - Math.sqrt(Math.max(0, 1 - spent / at.energy))), mass = (2 * at.energy) / (at.hard * at.hard), j = mass * k;
      for (const [me, way] of [[a, -1], [b, 1]]) { if (!me || me.held) continue; const d = due.find((q) => q.body === me && q.by), f = d ? 0.5 : 1; me.vx += (way * j * f * at.nx) / me.mass; me.vy += (way * j * f * at.ny) / me.mass; if (d) { d.x += way * j * 0.5 * at.nx; d.y += way * j * 0.5 * at.ny; } }
      return false;
    },
    /** After `solids.step()`: what was hit in it comes apart. `each(pieces, at)` hears of every one that did. -> how many */
    step(each = null) { let n = 0; for (const d of due.splice(0)) { const made = apart(d.body, d.by ? d : null); if (made) { n++; if (each) each(made, d.at); } } return n; },
    /** 0 to 1: how much of it is cracked. */
    worn(b) { if (!b.joints) return 0; let all = 0, got = 0; for (const j of b.joints) if (j.holds < Infinity) { all += j.holds; got += Math.min(j.holds, j.worn); } for (const q of b.shapes) if (toughOf(q)) { const h = across(q); all += h; got += Math.min(h, q.worn || 0); } return all ? got / all : 0; },
  };
  return breaks;
}
