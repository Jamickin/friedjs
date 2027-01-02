// fried-zones.js -- optional addon: places where something can happen.
//
// A zone is a shape and a few numbers: what it holds, how likely that is, how
// many at once, and whether it is there from the start or comes when somebody
// arrives. This says that it happens, and where; what an eagle is and does
// is the game's.
//
//   import { createZones } from "./fried-zones.js";
//   const zones = createZones(world);                       // a fried-world, or a plain list of zones
//   for (const e of zones.step(dt, { x, y, up })) {         // in every step of the rules
//     if (e.type === "come" && e.kind === "eagle") hatch(e);      // { x, y, up, id, zone }
//     if (e.type === "gone") away(e.id);
//   }
//   zones.done(id);                                         // that eagle is dealt with: there is room for another
//
// Every throw belongs to the seed, the zone's name and how often it was tried:
// one more zone elsewhere changes nothing here, and the same walk gives the
// same things. Somebody who goes through a zone between two steps was in it.
// No clock, no Math.random. Runs in Node.

import { code, createShape, roll, shapeFault } from "./fried-shape.js";

const num = (v) => typeof v === "number" && v === v, real = (o) => !!o && typeof o === "object" && !Array.isArray(o);

/**
 * @param {any} source a fried-world, or a list of zones
 * @param {{ seed?: number, form?: string, facts?: Set<string>, odds?: ((zone: any, tries: number) => number | undefined) | null, reach?: number,
 *   line?: (id: string) => any }} [options]
 *   odds: the game's own say in how likely it is just now (undefined: what the zone says). reach: how far round the player
 *   the zones are looked up that a world's rules laid. seed, form, facts, line: for a plain list; a world brings its own.
 */
export function createZones(source, { seed, form, facts, odds = null, reach = 0, line } = {}) {
  const world = source && !Array.isArray(source) && typeof source.at === "function" ? source : null, state = new Map(), events = [], list = new Map();
  const first = seed ?? world?.seed ?? 1, side = (form ?? world?.form) === "side", known = facts ?? world?.facts ?? new Set(), lineOf = line ?? (world ? (id) => world.line(id) : () => null);
  let who = null, stamp = -1, pi = NaN, pj = NaN, row = null, run = 0, dx = 1, dy = 0, du = 0;
  const met = (needs) => needs === undefined || needs === null || [].concat(needs).every((n) => known.has(n));
  // Each zone holds what has happened in it (`s`) by the hand: fifty of them are asked in every step.
  const again = () => { for (const q of list.values()) { q.s = of(q.z.id); q.inside = false; } };
  const of = (id) => { let s = state.get(id); if (!s) state.set(id, (s = { tries: 0, made: 0, wait: 0, rest: 0, began: false, alive: [] })); return s; };

  function add(z) {
    if (!real(z) || typeof z.id !== "string" || shapeFault(z, side)) return;
    const holds = z.holds === undefined ? [] : typeof z.holds === "string" ? [[z.holds, 1]] : z.holds.map((h) => (Array.isArray(h) ? h : [h, 1])), was = list.get(z.id);
    const shape = createShape(z, { form: side ? "side" : "land", line: lineOf }), [x0, y0, x1, y1] = shape.box; row = null;
    list.set(z.id, { z, s: of(z.id), shape, x0, x1, y0: side ? -Infinity : y0, y1: side ? Infinity : y1, free: z.needs === undefined || z.needs === null, code: code(first, z.id), holds, sum: holds.reduce((n, h) => n + h[1], 0), inside: was ? was.inside : false, edge: z.edge > 0 ? z.edge : 0 });
  }
  function drop(id) { const q = list.get(id); if (q) { if (q.inside) leave(q); list.delete(id); row = null; } }

  const A = { x: 0, y: 0, up: 0 }, B = { x: 0, y: 0, up: 0 };       // (where the player is and was, in turns)

  /* ---- what happens ---- */
  const say = (type, q, more) => { events.push({ type, zone: q.z, ...more }); };
  function gone(q, s) { for (const id of s.alive) say("gone", q, { id }); s.alive.length = 0; }
  function leave(q) { q.inside = false; const s = q.s; s.rest = q.z.rest > 0 ? q.z.rest : 0; if (q.z.leave === "go") gone(q, s); say("out", q); }
  function spotIn(q, next, used) {
    const how = real(q.z.spot) ? q.z.spot : { where: q.z.spot }, at = who ?? { x: 0, y: 0, up: 0 }; let p = null;
    if (Array.isArray(how.at) && how.at.length) {
      // One of a few places: none of them twice in one go while another is free.
      const n = how.at.length; if (used.length >= n) used.length = 0; let k = Math.min(n - 1, Math.floor(next() * n)); while (used.includes(k)) k = (k + 1) % n; used.push(k);
      const c = how.at[k], up = num(c) ? undefined : c[2]; return [num(c) ? c : c[0], num(c) || side ? 0 : c[1], up ?? (Array.isArray(how.up) ? how.up[0] + (how.up[1] - how.up[0]) * next() : num(how.up) ? how.up : 0)];
    }
    if (how.where === "player") p = [at.x, at.y, at.up];
    else if (how.where === "middle") { const b = q.shape.box; p = b[2] - b[0] < Infinity && b[3] - b[1] < Infinity ? (side && q.z.poly ? [(b[0] + b[2]) / 2, 0, (b[1] + b[3]) / 2] : [(b[0] + b[2]) / 2, side ? 0 : (b[1] + b[3]) / 2, q.z.at?.[2] ?? q.shape.up?.[0] ?? 0]) : null; }
    else if (how.where === "ahead") { let best = -Infinity; for (let k = 0; k < 10; k++) { const c = q.shape.spot(next); if (!c) break; const far = (c[0] - at.x) * dx + (c[1] - at.y) * dy; if (far > best) { best = far; p = c; } } }
    p ??= q.shape.spot(next) ?? [at.x, at.y, at.up];
    if (Array.isArray(how.up)) p[2] = how.up[0] + (how.up[1] - how.up[0]) * next(); else if (num(how.up)) p[2] = how.up;
    return p;
  }
  function fire(q) {
    const { z, s } = q, t = ++s.tries; let n = 0; const next = () => roll(q.code, t, ++n, run);
    const chance = (odds ? odds(z, t) : undefined) ?? z.odds ?? 1; if (!(next() < chance)) return;
    const room = () => s.alive.length < (z.most ?? Infinity) && s.made < (z.total ?? Infinity), come = (kind, x, y, up, more) => { const id = `${z.id}#${run ? run + "." : ""}${++s.made}`; s.alive.push(id); say("come", q, { ...more, kind, x, y, up, id }); };
    for (const p of Array.isArray(z.props) ? z.props : []) if (room() && real(p)) come(p.kind, p.x, p.y ?? 0, p.up ?? 0, p);
    if (!q.sum) return;
    const c = z.count ?? 1, used = [], many = Array.isArray(c) ? c[0] + Math.floor(next() * (c[1] - c[0] + 1)) : c;
    for (let k = 0; k < many && room(); k++) { let w = next() * q.sum, kind = q.holds[q.holds.length - 1][0]; for (const h of q.holds) if ((w -= h[1]) < 0) { kind = h[0]; break; } const p = spotIn(q, next, used); come(kind, p[0], p[1], p[2]); }
  }
  // Whether they are in it, or went through it since the last step: looked at as often as it is thin.
  function passes(q, a, b) {
    if (q.shape.has(b.x, b.y, b.up)) return true;
    const l = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.up - a.up) ** 2), n = Math.min(256, Math.ceil(l / Math.max(q.shape.least / 4, 1e-6))); if (!(l > 0)) return false;
    for (let k = 1; k < n; k++) { const t = k / n; if (q.shape.has(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.up + (b.up - a.up) * t)) return true; } return false;
  }

  /* ---- which zones there are: the map's own, and those that rules laid near the player ---- */
  function look(x, y) {
    if (!world) return; const s = world.stamp, S = world.piece, i_ = Math.floor(x / S), j_ = side ? 0 : Math.floor(y / S); if (s === stamp && i_ === pi && j_ === pj) return;
    const changed = s !== stamp; stamp = s; pi = i_; pj = j_; const now = new Set(), take = (z) => { now.add(z.id); if (changed || !list.has(z.id)) add(z); };
    world.zones().forEach(take); const r = reach || world.piece, a = world.where(x - r, y - r), b = world.where(x + r, y + r);
    for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) world.at(i, j).zones.forEach(take);
    for (const id of [...list.keys()]) if (!now.has(id)) drop(id);
  }
  if (!world) for (const z of source ?? []) add(z);

  return {
    /** What happened in `dt` seconds, with the player now at `at` ({ x, y, up }): the same list each time, filled anew. */
    step(dt, at) {
      events.length = 0; const now = who === A ? B : A, x = (now.x = at.x), y = (now.y = at.y ?? 0); now.up = at.up ?? 0; look(x, y); const was = who ?? now;
      const l = Math.sqrt((x - was.x) ** 2 + (y - was.y) ** 2); if (l > 1e-9) { dx = (x - was.x) / l; dy = (y - was.y) / l; } who = now;
      const x0 = was.x < x ? was.x : x, x1 = was.x < x ? x : was.x, y0 = was.y < y ? was.y : y, y1 = was.y < y ? y : was.y;
      row ??= [...list.values()];
      for (let i = 0; i < row.length; i++) {
        const q = row[i], s = q.s, ok = q.free || met(q.z.needs);
        if (!s.began && ok && q.z.when === "start") { s.began = true; fire(q); }
        if (!q.inside) {
          // (Most of them are somewhere else, and that is two or four numbers to look at.)
          const came = ok && x1 >= q.x0 && x0 <= q.x1 && y1 >= q.y0 && y0 <= q.y1 && passes(q, was, now); if (s.rest > 0) s.rest -= dt; if (!came) continue;
          q.inside = true; say("in", q); if (q.z.when !== "start" && s.rest <= 0) fire(q); s.wait = q.z.every > 0 ? q.z.every : 0;
        } else if (q.z.every > 0 && ok && (s.wait -= dt) <= 0) { s.wait += q.z.every; if (s.wait < 0) s.wait = q.z.every; fire(q); }
        if (!ok || !q.shape.has(x, y, now.up, q.edge)) leave(q);
      }
      return events;
    },
    /** Puts the player somewhere else without having gone there: no zone on the way counts. */
    jump(x, y = 0, up = 0) { who = { x, y, up }; },
    /**
     * A new run, a flight say: nothing has come yet, limits count from 0, and what is there from the start is thrown anew. The
     * same number gives the same run again. What was still there is the game's to clear away; the next `step` begins it.
     */
    run(n = run + 1) { run = n | 0; state.clear(); who = null; again(); },
    /** What came with this id is dealt with: there is room for another. True if it was one of ours. */
    done(id) { for (const s of state.values()) { const k = s.alive.indexOf(id); if (k >= 0) { s.alive.splice(k, 1); return true; } } return false; },
    add(z) { add(z); }, drop,
    /** The zones known just now, as the map has them; `inside`: only those the player is in. */
    zones: (inside = false) => [...list.values()].filter((q) => !inside || q.inside).map((q) => q.z),
    inside: (id) => list.get(id)?.inside ?? false,
    /** What has happened so far, for a saved game: plain data. `load` takes it back. */
    save: () => ({ run, zones: Object.fromEntries([...state].map(([id, s]) => [id, { ...s, alive: s.alive.slice() }])) }),
    load(data) { state.clear(); run = data?.run | 0; for (const [id, s] of Object.entries(data?.zones ?? {})) if (real(s)) state.set(id, { tries: s.tries | 0, made: s.made | 0, wait: num(s.wait) ? s.wait : 0, rest: num(s.rest) ? s.rest : 0, began: !!s.began, alive: Array.isArray(s.alive) ? s.alive.slice() : [] }); again(); },
  };
}
