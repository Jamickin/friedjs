// fried-world-mesh.js -- optional addon: a fried-world in 3D, as models for fried-mesh (and for the far view and the graphics card, which take the same).
//
//   import { createModels } from "./fried-world-mesh.js";
//   const models = createModels(world, { stuff: { grass: { color: 0x4c8a3a }, street: { color: 0x50545e } } });
//   const walk = world.walker({ reach: 300, most: 2 }), shown = new Map();
//   const { came, went } = walk.move(x, y);
//   for (const p of went) shown.delete(p.key);
//   for (const p of came) shown.set(p.key, models.piece(p));           // { meshes: [{ mesh, color, ramp }], .. }: as the far view takes them too
//   renderer.render(grid, { camera, meshes: [...shown.values()].flatMap((p) => p.meshes) });
//
// How a kind looks is the game's, by name, and anybody can put in their own:
//   world.use("tree", { w: 4, h: 6, model: readStl(bytes), fit: true });       // an STL, made to fit that size
//   world.use("roof", { w: 14, d: 10, h: 4, model: [{ mesh: walls, color: 0xe6d7b8 }, { mesh: tiles, color: [0xd8623a, 0x9c5a44] }] });
// A kind without one is a plain box of its size, so a map can be walked through
// before there is a single model. Everything of one look in a piece becomes one
// mesh, which is what keeps a street of a hundred trees quick.
//
// A spot (x, y) with its height h is [x, h, -y] in fried-mesh's space. Nothing
// is drawn here. Plain data: runs in Node.

import { createMesh } from "./fried-mesh.js";
import { code, cos, roll, sin } from "./fried-shape.js";

/* ---- plain shapes, for a start: w along x, d away, h high, standing on 0 ---- */
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
/** A box. */
export function block(w, h, d = w, at = 0) { const x = w / 2, z = d / 2, y = at + h, p = (X, Y, Z) => [X, Y, Z]; return createMesh([...quad(p(-x, at, z), p(x, at, z), p(x, y, z), p(-x, y, z)), ...quad(p(x, at, -z), p(-x, at, -z), p(-x, y, -z), p(x, y, -z)), ...quad(p(x, at, z), p(x, at, -z), p(x, y, -z), p(x, y, z)), ...quad(p(-x, at, -z), p(-x, at, z), p(-x, y, z), p(-x, y, -z)), ...quad(p(-x, y, z), p(x, y, z), p(x, y, -z), p(-x, y, -z)), ...quad(p(-x, at, -z), p(x, at, -z), p(x, at, z), p(-x, at, z))]); }
/** A roof: a ridge along its longer side, `hip` in from each end (0: gables). */
export function roof(w, h, d = w, at = 0, hip = 0) {
  const x = w / 2, z = d / 2, y = at + h, a = [-x, at, z], b = [x, at, z], c = [x, at, -z], e = [-x, at, -z], [p, q] = w >= d ? [[-x + hip, y, 0], [x - hip, y, 0]] : [[0, y, z - hip], [0, y, -z + hip]];
  return createMesh(w >= d ? [...quad(a, b, q, p), ...quad(c, e, p, q), ...b, ...c, ...q, ...e, ...a, ...p] : [...quad(b, c, q, p), ...quad(e, a, p, q), ...a, ...b, ...p, ...c, ...e, ...q]);
}
/** A cone with `sides` sides, or with `top` (0 to 1 of its foot) a tapered pillar. */
export function cone(w, h, { at = 0, sides = 6, top = 0 } = {}) {
  const out = [], r = w / 2, p = (k, s, y) => [cos(k / sides * 360) * r * s, y, -sin(k / sides * 360) * r * s];
  for (let k = 0; k < sides; k++) { const a = p(k, 1, at), b = p(k + 1, 1, at); if (top > 0) { const c = p(k + 1, top, at + h), e = p(k, top, at + h); out.push(...quad(a, b, c, e), ...e, ...c, 0, at + h, 0); } else out.push(...a, ...b, 0, at + h, 0); } return createMesh(out);
}
/** An outline, [x, y] each, as triangles of its points' numbers, whatever its corners are (ears cut off one by one). */
function flat(P) {
  let turn = 0; const n = P.length, out = []; for (let i = 0, j = n - 1; i < n; j = i++) turn += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  const L = P.map((_, i) => i); if (turn < 0) L.reverse(); const cross = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  while (L.length > 3) {
    let cut = -1; for (let i = 0; i < L.length && cut < 0; i++) { const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length]; if (cross(a, b, c) <= 1e-12) continue; if (!L.some((q) => q !== a && q !== b && q !== c && cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0)) cut = i; }
    if (cut < 0) cut = L.findIndex((b, i) => Math.abs(cross(L[(i + L.length - 1) % L.length], b, L[(i + 1) % L.length])) <= 1e-12); else out.push([L[(cut + L.length - 1) % L.length], L[cut], L[(cut + 1) % L.length]]);
    if (cut < 0) break; L.splice(cut, 1);
  }
  if (L.length === 3) out.push([L[0], L[1], L[2]]); return { triangles: out, left: turn >= 0 };
}
const isMesh = (m) => !!m && !!m.positions && m.triangles >= 0;

/**
 * @param {any} world a fried-world
 * @param {{ stuff?: Record<string, any>, step?: number, lift?: number, over?: number, kinds?: Record<string, any>, height?: ((x: number, y: number) => number) | null, mark?: any }} [options]
 *   stuff: how each ground and each kind of line looks: { color, ramp }, and for a line `dashes` ({ color, wide, every, long }) and `edge` ({ color, wide }).
 *   step: how long the sides of the ground's squares are. lift: how many times as steep hills are drawn. over: how far
 *   streets lie over the ground. height: where things stand, if the game draws its ground itself (step 0: none is made).
 */
export function createModels(world, { stuff = {}, step = world.piece / 8, lift = 1, over = 0.12, height = null } = {}) {
  const high = height ?? ((x, y) => world.height(x, y) * lift), GREY = { color: 0x8a8a84 }, fitted = new Map(), side = world.form === "side";
  // A kind's parts, each with its corners ready to be put anywhere.
  function parts(k) {
    const was = fitted.get(k.id); if (was && was.model === k.model && was.w === k.w && was.h === k.h && was.d === k.d && was.color === k.color) return was.parts;
    const m = k.model, l = isMesh(m) ? [{ mesh: m, color: k.color, ramp: k.ramp }] : Array.isArray(m) ? m.filter((q) => isMesh(q?.mesh)) : []; if (!l.length) l.push({ mesh: block(k.w, k.h, side ? k.w : k.d), color: k.color ?? GREY.color, ramp: k.ramp });
    let fit = null; if (k.fit && m) { const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; for (const q of l) for (let c = 0; c < 3; c++) { a[c] = Math.min(a[c], q.mesh.min[c]); b[c] = Math.max(b[c], q.mesh.max[c]); } const s = Math.min(...[[k.w, 0], [k.h, 1], [side ? k.w : k.d, 2]].map(([v, c]) => v / Math.max(b[c] - a[c], 1e-9))); fit = { s, x: (a[0] + b[0]) / 2, y: a[1], z: (a[2] + b[2]) / 2 }; }
    const out = l.map((q) => ({ look: q, P: fit ? Float32Array.from(q.mesh.positions, (v, i) => (i % 3 === 0 ? v - fit.x : i % 3 === 1 ? v - fit.y : v - fit.z) * fit.s) : q.mesh.positions })); fitted.set(k.id, { model: m, w: k.w, h: k.h, d: k.d, color: k.color, parts: out }); return out;
  }
  const colorOf = (q, t, n) => (Array.isArray(q.color) ? q.color[Math.floor(roll(code(String(t.id)), n) * q.color.length)] : q.color ?? GREY.color);
  // Corners gathered by look; each look becomes one mesh.
  const gather = () => { const by = new Map(); return { into(color, ramp, more) { const k = color + "|" + (ramp ?? "") + (more ? "|" + JSON.stringify(more) : ""); let g = by.get(k); if (!g) by.set(k, (g = { color, ramp, more, P: [] })); return g.P; }, done: () => [...by.values()].filter((g) => g.P.length).map((g) => ({ mesh: createMesh(g.P), color: g.color, ...(g.ramp ? { ramp: g.ramp } : {}), ...(g.more ?? {}) })) }; };
  function stand(t, G) {
    const k = world.kind(t.kind), c = cos(t.turn), s = sin(t.turn), y0 = high(t.x, t.y) + t.up;
    if (t.poly && !side) return outline(t, k, y0, G);
    // (One that says itself how big it is: its kind's model, made to that.)
    const big = (own, kind) => (kind > 0 && Math.abs(own - kind * t.size) > 1e-9 ? own / kind : t.size), sx = big(t.w, k.w), sy = big(t.h, k.h), sz = side ? t.size : big(t.d, k.d);
    parts(k).forEach(({ look, P }, n) => { const out = G.into(colorOf(look, t, n), look.ramp, look.emit ? { emit: look.emit } : null); for (let i = 0; i < P.length; i += 3) { const u = P[i] * sx, v = -P[i + 2] * sz; out.push(t.x + u * c - v * s, y0 + P[i + 1] * sy, -(t.y + u * s + v * c)); } });
  }
  // A building by its outline: its walls, from the lowest ground at its corners up, and a flat roof. (A kind's `roof` is the colour of that.)
  function outline(t, k, y0, G) {
    const P = t.poly, { triangles, left } = flat(P), top = y0 + t.h, foot = P.reduce((m, [x, y]) => Math.min(m, high(x, y)), y0), look = { color: k.color }, W = G.into(colorOf(look, t, 0), k.ramp); let low = foot; if (t.up > 0) low = y0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = left ? P[j] : P[i], b = left ? P[i] : P[j]; W.push(...quad([a[0], low, -a[1]], [b[0], low, -b[1]], [b[0], top, -b[1]], [a[0], top, -a[1]])); }
    const R = G.into(k.roof === undefined ? colorOf(look, t, 0) : colorOf({ color: k.roof }, t, 1), k.ramp); for (const q of triangles) for (const n of q) R.push(P[n][0], top, -P[n][1]);
  }
  const V = (x, y, e = 0) => [x, high(x, y) + e, -y];
  function ground(p, G) {
    if (!(step > 0) || side) return; const n = Math.max(1, Math.round((p.x1 - p.x0) / step)), d = (p.x1 - p.x0) / n, H = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H.push(high(p.x0 + i * d, p.y0 + j * d));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = p.x0 + i * d, y = p.y0 + j * d; if (!world.inside(x + d / 2, y + d / 2)) continue; const q = groundStuff(x + d / 2, y + d / 2), at = (a, b) => [x + a * d, H[(j + b) * (n + 1) + i + a], -(y + b * d)]; G.into(q.color ?? GREY.color, q.ramp).push(...quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1))); }
  }
  const groundStuff = (x, y) => { const q = world.on(x, y); return stuff[q.parts ? world.map.ground?.stuff : q.stuff ?? world.map.ground?.stuff] ?? GREY; };
  // (bare: the surfaces alone, without kerbs and dashes, for afar.)
  function streets(p, G, bare = false) {
    G_ = (q) => G.into(q.under ?? q.color ?? GREY.color, q.ramp);
    // (Where another street crosses, neither kerb nor dashes go on.)
    const crossed = (s, x, y, deep) => { const r = world.road(x, y, 0, null, s.line.level || 0); return !!r && r.line !== s.line && r.line.half - r.d > deep; };
    const inside = (x, y) => x >= p.x0 && x < p.x1 && y >= p.y0 && y < p.y1, long = step > 0 ? step : world.piece / 8;
    for (const s of p.parts) {
      const q = stuff[s.line.stuff ?? s.line.kind] ?? GREY, half = s.line.half; if (!half) continue; const n = Math.max(1, Math.ceil(s.l / long));
      const deck = s.u0 !== undefined && !!s.line.level, lift_ = (t) => (deck ? (s.u0 + (s.u1 - s.u0) * Math.max(0, Math.min(1, t / s.l))) * lift : 0);
      const strip = (o0, o1, a, b, e, look) => { const at = (t, o) => V(s.ax + s.ux * t - s.uy * o, s.ay + s.uy * t + s.ux * o, e + lift_(t)); G.into(look.color ?? GREY.color, look.ramp).push(...quad(at(a, o1), at(a, o0), at(b, o0), at(b, o1))); };
      for (let k = 0; k < n; k++) { const a = s.l * k / n, b = s.l * (k + 1) / n, m = (a + b) / 2; if (!inside(s.ax + s.ux * m, s.ay + s.uy * m)) continue; strip(-half, 0, a, b, over, q); strip(0, half, a, b, over, q); if (deck) under(s, q, half, a, b, lift_); if (q.edge && !bare) { const w = q.edge.wide ?? 0.4, e = Math.max(1, Math.ceil((b - a) / Math.max(w * 2, 1))); for (let c = 0; c < e; c++) for (const o of [-half, half - w]) { const t0 = a + (b - a) * c / e, t1 = a + (b - a) * (c + 1) / e, t = (t0 + t1) / 2, h = o + w / 2; if (!crossed(s, s.ax + s.ux * t - s.uy * h, s.ay + s.uy * t + s.ux * h, w)) strip(o, o + w, t0, t1, over * 1.5, q.edge); } } }
      if (q.dashes && !bare) { const w = (q.dashes.wide ?? 0.3) / 2, e = q.dashes.every ?? 6, l = q.dashes.long ?? 2.4; for (let k = Math.ceil(s.s / e); k * e < s.s + s.l; k++) { const a = k * e - s.s, b = Math.min(s.l, a + l); const t = (a + b) / 2, x = s.ax + s.ux * t, y = s.ay + s.uy * t; if (b > a && inside(x, y) && !crossed(s, x, y, 0)) strip(-w, w, a, b, over * 2, q.dashes); } }
      // (A round where two parts meet, so that a bend has no gap.)
      if (!s.line.path) for (const [x, y, t] of [[s.ax, s.ay, 0], [s.bx, s.by, s.l]]) if (inside(x, y)) { const over_ = over + lift_(t); const P = G.into(q.color ?? GREY.color, q.ramp); for (let k = 0; k < 10; k++) P.push(...V(x, y, over_), ...V(x + cos(k * 36) * half, y + sin(k * 36) * half, over_), ...V(x + cos(k * 36 + 36) * half, y + sin(k * 36 + 36) * half, over_)); }
    }
  }
  // A deck's two sides and what one sees from below it, `thick` deep.
  function under(s, q, half, a, b, lift_) {
    const deep = q.thick ?? 0.6, at = (t, o, e) => V(s.ax + s.ux * t - s.uy * o, s.ay + s.uy * t + s.ux * o, over + lift_(t) + e), P = G_(q);
    P.push(...quad(at(a, -half, 0), at(a, -half, -deep), at(b, -half, -deep), at(b, -half, 0)), ...quad(at(b, half, 0), at(b, half, -deep), at(a, half, -deep), at(a, half, 0)), ...quad(at(a, -half, -deep), at(a, half, -deep), at(b, half, -deep), at(b, -half, -deep)));
  }
  let G_ = (q) => [];
  return {
    /**
     * The ground and the streets of any box, with nothing on them: what is far off, or hasn't been filled in yet. Coarser with a larger `step`.
     * { meshes, x0, y0, x1, y1 }, as a piece has them.
     */
    plain([x0, y0, x1, y1], { step: wide = Math.max(x1 - x0, y1 - y0) / 4 } = {}) {
      const G = gather(), parts = new Set(), was = step; for (let i = Math.floor(x0 / world.piece); i * world.piece < x1; i++) for (let j = Math.floor(y0 / world.piece); j * world.piece < y1; j++) for (const p of world.parts(i, j)) parts.add(p);
      step = wide; const p = { x0, y0, x1, y1, parts: [...parts] }; ground(p, G); streets(p, G, true); step = was; return { meshes: G.done(), x0, y0, x1, y1 };
    },
    /** A piece of the world: { key, meshes, x0, y0, x1, y1 }, the ground, the streets and all that stands on them. `skip(thing)`: what the game draws itself. */
    piece(p, { skip = null } = {}) { const G = gather(); ground(p, G); streets(p, G); for (const t of p.props) if (!t.layer && !(skip && skip(t))) stand(t, G); return { key: p.key, meshes: G.done(), x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1 }; },
    /** One thing alone, where it stands: for what is being moved, or is picked. */
    thing(t) { const G = gather(); stand(t, G); return G.done(); },
    /** Where a spot is in fried-mesh's space, `up` over the ground. */
    spot: (x, y, up = 0) => V(x, y, up),
    /**
     * The spot on the ground that a way from the eye hits: { x, y }, or null. `pos` and `way` in fried-mesh's space, as
     * fried-march's camera gives them. For a finger on a picture.
     */
    hit(pos, way_, far = 2000) {
      const l = Math.sqrt(way_[0] ** 2 + way_[1] ** 2 + way_[2] ** 2) || 1, d = way_.map((v) => v / l), over_ = (t) => pos[1] + d[1] * t - high(pos[0] + d[0] * t, -(pos[2] + d[2] * t)); let a = 0, step_ = Math.max(0.5, world.piece / 64); if (over_(0) < 0) return null;
      for (let t = step_; t < far; t += step_, step_ *= 1.03) { if (over_(t) <= 0) { let b = t; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (over_(m) > 0) a = m; else b = m; } return { x: pos[0] + d[0] * b, y: -(pos[2] + d[2] * b) }; } a = t; } return null;
    },
  };
}
