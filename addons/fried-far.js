// fried-far.js -- optional addon: a big scene for fried-mesh, seen a long way.
//
// A character shows the more of the world the farther off it looks: a
// kilometre away it is metres wide. What is smaller than that can't be seen
// there, only flicker, and costs as much to work out as something near. So
// every piece of the world is drawn plainer the farther off it stands: faces
// that are only a part of a character go, floors that lie on in one plane are
// one piece, and what has to be seen however far (the edge of a road, a lamp)
// is never smaller than a character.
//
//   import { createFar, veil } from "./fried-far.js";
//   const far = createFar(tiles);                      // once: [{ meshes: [{ mesh, color, ramp, id, keep? }] }], a piece about 50 across
//   // each frame:
//   const eye = createCamera(camera, { cols, rows, aspect });                    // (fried-march's, as fried-mesh uses it)
//   r.render(grid, { camera, meshes: far.view(eye, { reach: 1000 }) }, options);
//   veil(grid, r.depth, { from: 800, to: 1000 });      // the world's end fades out instead of ending
//
// How plain a piece is goes by how wide a character is where it stands, so a
// finer grid sees farther by itself. It changes in steps, and a piece that has
// taken one stays with it until it is a good way back (`slack`): nothing flips
// to and fro. A piece is got ready the first time it is seen from afar, a few
// in each picture (`budget`); until then it is drawn whole.
//
// Units are the scene's own; the settings say "characters" where they go by
// the width of one. Plain data: runs in Node.

import { createMesh } from "./fried-mesh.js";
import { mixColor, quantize, TRANSPARENT } from "./fried-grid.js";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], long = (v) => Math.hypot(v[0], v[1], v[2]);

// The four-cornered faces in a list of triangles (a, b, c and a, c, d one after the other), and the triangles left over.
function facesOf(P, n) {
  const quads = [], rest = [], at = (o) => [P[o], P[o + 1], P[o + 2]], same = (a, b) => P[a] === P[b] && P[a + 1] === P[b + 1] && P[a + 2] === P[b + 2];
  for (let o = 0; o < n * 9;) {
    if (o + 18 <= n * 9 && same(o, o + 9) && same(o + 6, o + 12)) { quads.push([at(o), at(o + 3), at(o + 6), at(o + 15)]); o += 18; } else { rest.push([at(o), at(o + 3), at(o + 6)]); o += 9; }
  }
  return { quads, rest };
}

// Faces that lie on in one plane, edge to edge, made one: a floor of many squares, a kerb of many lengths. A corner that
// goes was at most `flat` too high or low and `even` to the side of where the longer edge runs now.
function joined(quads, flat, even) {
  // (A corner's number: where it lies in a box of 131,072 steps a side, in one number.)
  const lo = [Infinity, Infinity, Infinity]; let span = 0;
  for (const q of quads) for (const c of q) for (let i = 0; i < 3; i++) if (c[i] < lo[i]) lo[i] = c[i];
  for (const q of quads) for (const c of q) for (let i = 0; i < 3; i++) if (c[i] - lo[i] > span) span = c[i] - lo[i];
  const step = Math.max(flat / 4, span / 131000), ids = new Map(), id = (c) => { const k = (Math.round((c[0] - lo[0]) / step) * 131072 + Math.round((c[1] - lo[1]) / step)) * 131072 + Math.round((c[2] - lo[2]) / step); let v = ids.get(k); if (v === undefined) ids.set(k, v = ids.size); return v; };
  const faces = quads.map((q) => ({ q, k: q.map(id), gone: false })), edges = new Map(), key = (f, i) => { const a = f.k[i], b = f.k[(i + 1) % 4]; return a < b ? a * 4194304 + b : b * 4194304 + a; };
  for (const f of faces) for (let i = 0; i < 4; i++) { const k = key(f, i), l = edges.get(k); if (l) l.push(f); else edges.set(k, [f]); }
  // Whether p lies on the way from a to b, near enough.
  const on = (p, a, b) => { const d = sub(b, a), v = sub(p, a), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l; return t > 0 && t < 1 && Math.abs(v[1] - d[1] * t) <= flat && Math.hypot(v[0] - d[0] * t, v[2] - d[2] * t) <= even; };
  for (const f of faces) {
    if (f.gone) continue;
    for (let i = 0, tries = 0; tries < 4; i = (i + 1) % 4) {
      const l = edges.get(key(f, i)), g = l && l.length === 2 ? l[0] === f ? l[1] : l[0] : null, j = g && !g.gone && g !== f ? [0, 1, 2, 3].find((n) => g.k[n] === f.k[(i + 1) % 4] && g.k[(n + 1) % 4] === f.k[i]) : undefined;
      if (j === undefined) { tries++; continue; }
      const n = (i + 1) % 4, a = (j + 2) % 4, b = (j + 3) % 4;
      if (!on(f.q[i], f.q[(i + 3) % 4], g.q[a]) || !on(f.q[n], f.q[(i + 2) % 4], g.q[b])) { tries++; continue; }
      f.q = f.q.slice(); f.k = f.k.slice(); f.q[i] = g.q[a]; f.k[i] = g.k[a]; f.q[n] = g.q[b]; f.k[n] = g.k[b]; g.gone = true; tries = 0;
      for (let e = 0; e < 4; e++) { const k = key(f, e), m = edges.get(k); if (!m) edges.set(k, [f]); else if (!m.includes(f)) { const w = m.indexOf(g); if (w >= 0) m[w] = f; else m.push(f); } }
    }
  }
  return faces.filter((f) => !f.gone).map((f) => f.q);
}

// A face made at least `wide` along both its sides, round its own middle (`tall` where a side stands up).
function grown(q, wide, tall) {
  q = q.map((p) => p.slice());
  for (const [a, b, c, d] of [[0, 1, 3, 2], [0, 3, 1, 2]]) for (const [s, e] of [[a, b], [c, d]]) {
    const v = sub(q[e], q[s]), l = long(v), want = Math.abs(v[1]) > l * 0.7 ? tall : wide;
    if (l > 0 && l < want) { const k = (want / l - 1) / 2; for (let i = 0; i < 3; i++) { q[s][i] -= v[i] * k; q[e][i] += v[i] * k; } }
  }
  return q;
}

const put = (out, q) => { out.push(...q[0], ...q[1], ...q[2]); if (q[3]) out.push(...q[0], ...q[2], ...q[3]); };
/**
 * A mesh got ready to be drawn plainer: its floors joined, its biggest faces first. `over(size)` is how many triangles belong to
 * faces of at least `size` (long side times short side, in square scene units), so a plainer copy is this one, cut off there.
 * flat: how much higher or lower a joined floor may lie: less than what lies on it (a line on a road). even: the same, sideways.
 */
export function sorted(mesh, { flat = 0.02, even = 0.1 } = {}) {
  const { quads, rest } = facesOf(mesh.positions, mesh.triangles), side = (q, a, b) => long(sub(q[b], q[a]));
  const faces = [...joined(quads, flat, even).map((q) => ({ q, size: Math.max(side(q, 0, 1), side(q, 3, 2)) * Math.max(side(q, 1, 2), side(q, 0, 3)) })), ...rest.map((q) => ({ q, size: Math.max(side(q, 0, 1), side(q, 1, 2), side(q, 2, 0)) ** 2 / 2 }))];
  faces.sort((a, b) => b.size - a.size);
  const out = [];
  for (const f of faces) put(out, f.q);
  return { mesh: createMesh(Float32Array.from(out), { name: mesh.name }), faces, over(size) { let n = 0; for (const f of faces) { if (f.size < size) break; n += f.q.length - 2; } return n; } };
}

let stamps = 0;
// The ball round a piece's meshes.
function ball(meshes) {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (const { mesh } of meshes) if (mesh.triangles) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], mesh.min[i]); b[i] = Math.max(b[i], mesh.max[i]); }
  return a[0] <= b[0] ? { at: a.map((v, i) => (v + b[i]) / 2), r: long(sub(b, a)) / 2, box: [a, b] } : { at: [0, 0, 0], r: 0, box: null };
}

/**
 * pieces: `[{ meshes: [...] }]`, each piece a part of the world (a tile of it), its meshes as fried-mesh takes them; `keep: true`
 * on one says it has to be seen however far off. options:
 *   reach   how far is drawn at all (everything)
 *   from    a piece is drawn plainer where a character is at least this wide, in scene units (1)
 *   times   and plainer still each time that is `times` as wide (1.5)
 *   small   a face that is less than this much of a character goes (0.3)
 *   tiny    the same in fried-fine's picture of small characters (1.5): what is under one of those can't be read there
 *   slack   how much nearer than where it took a step a piece has to come to take it back (0.15: 15%)
 *   flat, even   see `sorted`
 *   budget  how many ms in a picture may go into getting pieces ready (1.5)
 *   on      false: everything whole, as if this module weren't there but for what is out of sight
 */
export function createFar(pieces, options = {}) {
  const set = { on: true, reach: Infinity, from: 1, times: 1.5, small: 0.3, tiny: 1.5, slack: 0.15, flat: 0.02, even: 0.1, aspect: 2, budget: 1.5, now: () => performance.now(), ...options };
  const list = pieces.map((p) => piece(p.meshes)), stats = { pieces: 0, triangles: 0, waiting: 0 };
  let waiting = [], many = [0, 0];

  // (small: the step it is at in the picture of small characters, fried-fine's, which is another picture and has steps of its own.)
  function piece(meshes) { return { ...ball(meshes), meshes, base: null, copies: [], tinies: [], away: 0.5, step: 0, small: 0, asked: false }; }
  const get = (p) => { p.base = p.meshes.map((e) => sorted(e.mesh, set)); };
  // (The steps begin four times nearer than `from`: what is to be kept is small, and thinner than a character long before a house is.)
  const wide = (step) => set.from / 4 * set.times ** (step - 1);
  // What a piece is at a step: its biggest faces, and all of what is to be kept, grown to a character as it will be at the step's far end.
  // (A mesh with a `stamp` says that it is told by that alone whether it changed, see fried-card. Its copies never change: each gets one of its own, or the card would look at every one of them in every picture.)
  const stamped = (mesh, of) => { if (of.stamp !== undefined && of.stamp !== null) mesh.stamp = ++stamps; return mesh; };
  function copy(p, step, tiny) {
    const u = wide(step), least = (tiny ? set.tiny : set.small) * u * u * set.aspect, w = u * set.times;
    return ((tiny ? p.tinies : p.copies)[step] = p.meshes.map((e, i) => {
      const b = p.base[i];
      if (e.keep) { const out = []; for (const f of b.faces) put(out, f.q[3] ? grown(f.q, w, w * set.aspect) : f.q); return { ...e, mesh: stamped(createMesh(Float32Array.from(out), { name: e.mesh.name }), e.mesh) }; }
      if (u < set.from) return e;
      const n = b.over(least);
      return n ? { ...e, mesh: stamped({ ...b.mesh, triangles: n }, e.mesh) } : null;
    }).filter(Boolean));
  }
  /** What a piece shows from `distance` away: for a thing that moves, made with `piece`, which the game then puts in its place. */
  function of(p, distance, focal, small = false) { p.away = distance; return plain(p, focal, small); }
  // (Its distance is on the piece, `away`, and not handed on: a number with a fraction would be put in a box of its own, thousands of them a picture.)
  function plain(p, focal, small) {
    const as = small ? "small" : "step";
    if (!set.on) { p[as] = 0; return p.meshes; }
    const unit = Math.max(0, p.away) / focal;
    while (unit >= wide(p[as] + 1)) p[as]++;
    while (p[as] > 0 && unit < wide(p[as]) * (1 - set.slack)) p[as]--;
    if (!p[as]) return p.meshes;
    if (!p.base) { if (!p.asked) { p.asked = true; waiting.push(p); } return p.meshes; }
    return (small ? p.tinies : p.copies)[p[as]] || copy(p, p[as], small);
  }
  /** Whether a ball round `at` can be in the picture, no farther than `reach`; or in a part of it: { x, y, wide, high }, in characters. */
  function sees(eye, at, r, reach = set.reach, part = null) { return inSight(eye, { at, r }, reach, part); }
  function inSight(eye, ball, reach, part) {
    const { at, r } = ball, x = at[0] - eye.pos[0], y = at[1] - eye.pos[1], z = at[2] - eye.pos[2], { fw, rt, up, focal } = eye, d = x * fw[0] + y * fw[1] + z * fw[2], w = eye.cols / 2, h = eye.rows * eye.aspect / 2;
    if (d < -r || x * x + y * y + z * z > (reach + r) * (reach + r)) return false;
    if (part) {
      const a = x * rt[0] + y * rt[1] + z * rt[2], b = x * up[0] + y * up[1] + z * up[2], right = part.x + part.wide - w, left = w - part.x, over = h - part.y * eye.aspect, under = (part.y + part.high) * eye.aspect - h;
      return a * focal - d * right <= r * Math.sqrt(focal * focal + right * right) && -a * focal - d * left <= r * Math.sqrt(focal * focal + left * left) && b * focal - d * over <= r * Math.sqrt(focal * focal + over * over) && -b * focal - d * under <= r * Math.sqrt(focal * focal + under * under);
    }
    return Math.abs(x * rt[0] + y * rt[1] + z * rt[2]) * focal - d * w <= r * Math.sqrt(focal * focal + w * w) && Math.abs(x * up[0] + y * up[1] + z * up[2]) * focal - d * h <= r * Math.sqrt(focal * focal + h * h);
  }
  // Whether a piece's box can show in the picture of small characters, whose `part` knows what stands in front of what.
  function shown(eye, box, part) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, near = Infinity;
    const { pos, fw, rt, up, focal } = eye;
    for (let k = 0; k < 8; k++) {
      const x = box[k & 1][0] - pos[0], y = box[k >> 1 & 1][1] - pos[1], z = box[k >> 2][2] - pos[2], d = x * fw[0] + y * fw[1] + z * fw[2];
      if (d < 1e-3) return true;
      const a = (x * rt[0] + y * rt[1] + z * rt[2]) * focal / d, b = -(x * up[0] + y * up[1] + z * up[2]) * focal / d / eye.aspect;
      if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (d < near) near = d;
    }
    return part.shows(x0 + eye.cols / 2, y0 + eye.rows / 2, x1 + eye.cols / 2, y1 + eye.rows / 2, near);
  }
  // Pieces got ready until the time is up; always one at least, or a slow machine would never get there.
  function work(ms) {
    const until = set.now() + ms;
    while (waiting.length) { const p = waiting.shift(); p.asked = false; if (!p.base) get(p); if (set.now() >= until) break; }
  }

  return {
    stats, settings: set, of,
    /** Settings changed, at once. */
    set(o) { Object.assign(set, o); for (const p of list) { p.copies = []; p.tinies = []; p.step = p.small = 0; } },
    /** A thing that moves, ready for `of`: its meshes round (0, 0, 0). */
    piece,
    /** Pieces got ready before they are asked for, for a page that is loading: for `ms` at most, or all of them. Returns how many are left. */
    ready(ms = Infinity) { waiting = list.filter((p) => !p.base); work(ms); return (stats.waiting = waiting.length); },
    sees,
    /**
     * The meshes for this picture, for fried-mesh's `meshes`. eye: fried-march's createCamera of the camera it is drawn with.
     * from, part: for fried-fine's picture of small characters: only what is at least so far off and shows in that part.
     */
    view(eye, { reach = set.reach, from = 0, part = null } = {}) {
      // (As long as last time's from the start: a list that grows is copied again and again.)
      const as = part ? 1 : 0, out = new Array(many[as]);
      let n = 0;
      stats.pieces = stats.triangles = 0;
      for (const p of list) {
        if (!inSight(eye, p, reach, part)) continue;
        const dx = p.at[0] - eye.pos[0], dy = p.at[1] - eye.pos[1], dz = p.at[2] - eye.pos[2], away = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (away + p.r < from || (part && part.shows && p.box && !shown(eye, p.box, part))) continue;
        stats.pieces++;
        // (Its nearest point decides: a piece one stands on is never a plain one.)
        p.away = away - p.r;
        const meshes = plain(p, eye.focal, !!part);
        for (let i = 0; i < meshes.length; i++) { out[n++] = meshes[i]; stats.triangles += meshes[i].mesh.triangles; }
      }
      out.length = many[as] = n;
      if (waiting.length) work(set.budget);
      stats.waiting = waiting.length;
      return out;
    },
  };
}

/**
 * Far things fade into `color` (the grid's own ground if none is given), from `from` to `to` along the line of sight, in
 * `steps`. depth: the renderer's, of the picture just drawn. What shows no model (the sky) is left alone. backing: the
 * game's fried-backing setting: with it on, the colours behind the characters fade too (into its flat ground if no color is given).
 */
export function veil(grid, depth, { from, to, color = null, steps = 6, top = 0, backing = null }) {
  const both = !!backing && backing.on, end = both && color === null ? backing.flat : color;
  for (let i = 0, o = top * grid.cols; i < depth.length; i++, o++) {
    const z = depth[i];
    if (z <= from || z === Infinity) continue;
    const t = Math.ceil(Math.min(1, (z - from) / (to - from)) * steps) / steps;
    grid.fg[o] = quantize(mixColor(grid.fg[o], end === null ? grid.bg[o] : end, t), 6);
    if (both && grid.bg[o] !== TRANSPARENT) grid.bg[o] = quantize(mixColor(grid.bg[o], end, t), 6);
  }
}
