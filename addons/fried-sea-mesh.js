// fried-sea-mesh.js -- optional addon: draws a fried-sea, as models for fried-mesh and fried-card.
//
// A cloth of triangles laid over the water that the picture shows, each a few
// characters large: small near the eye, large far off, from low over the water
// as from straight above, and through a spyglass. Its corners are asked of the
// sea itself, so what a ship floats on is what is seen. Waves too small for
// the characters at a spot are left out there, or they would show as diamonds
// and lines that aren't in the sea.
//
//   import { createSeaMesh } from "./fried-sea-mesh.js";
//   const cloth = createSeaMesh(sea, { colors: [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam: 0xe9fbff });
//   // each picture, before it is drawn:
//   cloth.draw(camera, { cols: grid.cols, rows: grid.rows, aspect });
//   renderer.render(grid, { camera, meshes: [...cloth.meshes, ...ships], ...sceneLight(hour) }, { look, backing });
//
// Off a coast (the sea's `coast`) it ends where the land begins, and is paler
// the shallower it is, in steps whose edges follow the ground:
//   createSeaMesh(sea, { shallows: [0xd9d2a0, 0x8fd0b4, 0x4fb3ae, 0x2f97a4], clear: 12, gusts: createGusts({ toward: 30 }) })
//
// How the light falls on it is the scene's: `sun` and `ambient` (fried-light's
// sceneLight), fried-reflections (`reflect` and `ripple`), and a look.

import { createCamera } from "./fried-march.js";

const ROWS = 300;
// Twice the room in a model.
function more(f) { const { mesh } = f.entry, P = f.P, N = f.N; f.room *= 2; mesh.positions = f.P = new Float32Array(9 * f.room); mesh.normals = f.N = new Float32Array(3 * f.room); f.P.set(P); f.N.set(N); }
// The spots a triangle is made of, three numbers each, and at WAY the way it faces. Every function below is told WHERE in this list a corner is, and never the
// numbers themselves: one with a fraction that is handed on is a new little thing to throw away, twelve for each triangle.
const Q = new Float64Array(24), CA = 0, CB = 3, CC = 6, LONG = 9, SHORT = 12, CUT1 = 15, CUT2 = 18, WAY = 21;
const spot = (to, x, y, z) => { Q[to] = x; Q[to + 1] = y; Q[to + 2] = z; };
// One triangle, its corners in the order that makes it face up, and the way it faces, for the light.
function tri(f, a, b, c) {
  if (f.n === f.room) more(f); const P = f.P, N = f.N, k = f.n * 3, o = f.n * 9; f.n++;
  P[o] = Q[a]; P[o + 1] = Q[a + 1]; P[o + 2] = Q[a + 2]; P[o + 3] = Q[b]; P[o + 4] = Q[b + 1]; P[o + 5] = Q[b + 2]; P[o + 6] = Q[c]; P[o + 7] = Q[c + 1]; P[o + 8] = Q[c + 2]; N[k] = Q[WAY]; N[k + 1] = Q[WAY + 1]; N[k + 2] = Q[WAY + 2];
}
const out = (f, flip, a, b, c) => { if (flip) tri(f, a, c, b); else tri(f, a, b, c); };
// Three corners of a piece, into the list.
function pick(p, a, b) { Q[CA] = p[0]; Q[CA + 1] = p[1]; Q[CA + 2] = p[2]; Q[CB] = p[a]; Q[CB + 1] = p[a + 1]; Q[CB + 2] = p[a + 2]; Q[CC] = p[b]; Q[CC + 1] = p[b + 1]; Q[CC + 2] = p[b + 2]; }
// The way the piece between the three corners faces, its heights `lean` times as high as they are.
function turn(lean) {
  const ux = Q[CB] - Q[CA], uy = (Q[CB + 1] - Q[CA + 1]) * lean, uz = Q[CB + 2] - Q[CA + 2], vx = Q[CC] - Q[CA], vy = (Q[CC + 1] - Q[CA + 1]) * lean, vz = Q[CC + 2] - Q[CA + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
  Q[WAY] = nx * l; Q[WAY + 1] = ny * l; Q[WAY + 2] = nz * l;
}
// A flat piece of corners (x, y, z, w) cut where w is 0: what lies above goes to `over`, the rest to `under`. How many corners each has is in `got`.
const got = [0, 0], piece = new Float64Array(24), one = new Float64Array(24), two = new Float64Array(24);
function cut(from, n, over, under) {
  let o = 0, u = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 4, b = (i + 1 === n ? 0 : i + 1) * 4, va = from[a + 3], vb = from[b + 3], up = va > 0, to = up ? over : under; let k = (up ? o++ : u++) * 4; to[k] = from[a]; to[k + 1] = from[a + 1]; to[k + 2] = from[a + 2];
    if (up === vb > 0) continue;
    // (Always from the lower end to the higher: the piece on the other side of this edge has to find the very same spot.)
    const p = up ? b : a, q = up ? a : b, t = from[p + 3] / (from[p + 3] - from[q + 3]), x = from[p] + (from[q] - from[p]) * t, y = from[p + 1] + (from[q + 1] - from[p + 1]) * t, z = from[p + 2] + (from[q + 2] - from[p + 2]) * t;
    k = o++ * 4; over[k] = x; over[k + 1] = y; over[k + 2] = z; k = u++ * 4; under[k] = x; under[k + 1] = y; under[k + 2] = z;
  }
  got[0] = o; got[1] = u;
}

// The same for a coast, where a corner is (x, y, z, white, deep, gust): cut where number `by` of them passes `at`, and the others go along.
const SIX = 6, room = () => new Float64Array(12 * SIX), dry = room(), wet = room(), calmer = room(), windy = room(), plain = room(), white = room(), deeps = [room(), room()], split = [0, 0];
function part(from, n, by, at, over, under) {
  let o = 0, u = 0;
  for (let i = 0; i < n; i++) {
    const a = i * SIX, b = (i + 1 === n ? 0 : i + 1) * SIX, va = from[a + by] - at, vb = from[b + by] - at, up = va > 0, to = up ? over : under, k = (up ? o++ : u++) * SIX; for (let j = 0; j < SIX; j++) to[k + j] = from[a + j];
    if (up === vb > 0) continue;
    const p = up ? b : a, q = up ? a : b, t = (at - from[p + by]) / (from[q + by] - from[p + by]), k1 = o++ * SIX, k2 = u++ * SIX; for (let j = 0; j < SIX; j++) over[k1 + j] = under[k2 + j] = from[p + j] + (from[q + j] - from[p + j]) * t;
  }
  split[0] = o; split[1] = u;
}
// A colour between two, or past them: channel by channel.
const blend = (a, b, t) => { let c = 0; for (const k of [16, 8, 0]) { const v = (a >> k & 255) + ((b >> k & 255) - (a >> k & 255)) * t; c |= Math.max(0, Math.min(255, Math.round(v))) << k; } return c; };

/**
 * A cloth for one eye. `colors`: from the troughs to the crests. `foam`: the colour of what is white, null for none.
 * `grain`: how many characters wide each piece is, 4 for finer and 12 for quicker (by itself 6, and in a picture wider than 192 characters a 32nd of it; off a coast 4, or a 40th). `near`: no corners closer together than this, metres (0.4). `far`: up to where there are waves at most (4000).
 * `span`: metres from the first colour to the last (as high as the sea goes).
 * `relief`: how much steeper than they are the waves take the light (2; 1 is as they are): a real sea shows its waves by what it mirrors, and characters can't show that much.
 * For a sea with a `coast`: `shallows`: how the water looks over the ground, from the waterline out (none: as everywhere), and `clear`: from how many metres on no ground shows (12). `under`: how far the water goes on under the land, in metres of
 * height (0.5), so that no gap shows beside a ground that is drawn a little differently; 0 ends it at the waterline, for a game that draws no ground.
 * `gusts`: dark patches where the wind is stronger, fried-sea's createGusts() or whatever has an `at(x, z, time)` from 0 to 1, and `dark`: how much darker (0.22).
 * `skip(x, z)`: true where no water is to be drawn: inside a hull. `id`: as a model's. Everything else (`reflect`, `ripple`, `ramp`, `shadow`) is handed on to its models.
 * @param {any} sea
 * @param {{ colors?: readonly number[], foam?: number | null, grain?: number | null, near?: number, far?: number, span?: number | null, relief?: number, skip?: ((x: number, z: number) => boolean) | null, shallows?: readonly number[], clear?: number, under?: number, gusts?: { at(x: number, z: number, time?: number): number, line?: Function, share?: number } | null, dark?: number, id?: number | string, [own: string]: any }} [options]
 */
export function createSeaMesh(sea, { colors = [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam = 0xe9fbff, grain = null, near = 0.4, far = 4000, span = null, relief = 2, skip = null, shallows = [], clear = 12, under = 0.5, gusts = null, dark = 0.22, id = 1514, ...own } = {}) {
  if (!sea || typeof sea.line !== "function") throw new TypeError("fried-sea-mesh: the first thing it takes is a sea, createSea() of fried-sea.js");
  if (!(near > 0 && far > near) || !colors.length || !(grain === null || (grain >= 1 && grain <= 64))) throw new TypeError(`fried-sea-mesh: near and far are metres, near the smaller one, grain is 1 to 64 characters, and colors is a list of at least one (got ${near}, ${far}, ${grain}, ${JSON.stringify(colors)})`);
  if (!Array.isArray(shallows) || !(clear > 0) || !(under >= 0) || !(dark >= 0 && dark <= 1) || (gusts && typeof gusts.at !== "function")) throw new TypeError("fried-sea-mesh: shallows is a list of colours from the waterline out, clear and under are metres, dark is 0 to 1, and gusts has an at(x, z, time), as createGusts() of fried-sea.js has");
  // Every colour there can be: the waves' own, then those over each step of the ground, then all of these again under a gust, and the foam last.
  const mid = colors[colors.length >> 1], over = [...colors, ...shallows.flatMap((c) => colors.map((w) => { const t = blend(c, w, 0.25), m = blend(c, mid, 0.25); return blend(m, t, 1.6); }))], all = gusts ? [...over, ...over.map((c) => blend(c, 0x0a2a44, dark))] : over, steps = shallows.map((_, i) => clear * ((i + 1) / shallows.length) * ((i + 1) / shallows.length));
  // A model for each colour, with room that grows: P its corners, N the way its triangles face, n how many there are.
  const first = over.length === colors.length && !gusts ? 512 : 64, fills = [...all, ...(foam === null ? [] : [foam])].map((color) => { const P = new Float32Array(9 * first), N = new Float32Array(3 * first); return { n: 0, room: first, P, N, entry: { mesh: { name: "sea", triangles: 0, positions: P, normals: N, stamp: 0 }, color, id, ...own } }; }), bands = colors.length, froth = fills[all.length];
  const last = new Float64Array(17), next = [0, 0], list = () => new Float64Array(64); let drawn = -1, row = () => ({ x: 0.5, z: 0.5, dx: 0.5, dz: 0.5, y: list(), w: list(), d: list(), g: list(), s: list() }), rows = { a: row(), b: row() };

  // Corner `i` of a row of the cloth, into the list. (A row starts at x, z, and each corner lies dx, dz further.)
  let step = 1, base = 0, lean = 1, frothy = false, off = 0;
  function corners(a, i, b, j, c, k) { Q[CA] = a.x + a.dx * i; Q[CA + 1] = a.y[i]; Q[CA + 2] = a.z + a.dz * i; Q[CB] = b.x + b.dx * j; Q[CB + 1] = b.y[j]; Q[CB + 2] = b.z + b.dz * j; Q[CC] = c.x + c.dx * k; Q[CC + 1] = c.y[k]; Q[CC + 2] = c.z + c.dz * k; turn(lean); }
  // One triangle of the cloth, between three corners of two rows, cut along the borders of its colours and of the foam.
  function lay(a, i, b, j, c, k) {
    corners(a, i, b, j, c, k); const foam = frothy ? (a.w[i] > 0 ? 1 : 0) + (b.w[j] > 0 ? 1 : 0) + (c.w[k] > 0 ? 1 : 0) : 0;
    if (foam === 0) { shade(); return; } if (foam === 3) { tri(froth, CA, CB, CC); return; }
    for (let q = 0; q < 3; q++) { piece[q * 4] = Q[q * 3]; piece[q * 4 + 1] = Q[q * 3 + 1]; piece[q * 4 + 2] = Q[q * 3 + 2]; } piece[3] = a.w[i]; piece[7] = b.w[j]; piece[11] = c.w[k]; cut(piece, 3, one, two);
    for (let q = 8; q < got[0] * 4; q += 4) { pick(one, q - 4, q); tri(froth, CA, CB, CC); }
    for (let q = 8; q < got[1] * 4; q += 4) { pick(two, q - 4, q); shade(); }
  }
  // And one off a coast, or under a gust: cut where the land begins, along the steps of the ground, along the gusts and along the foam, and each piece goes to its colour.
  function layAll() {
    let from = corner, n = 3; const d0 = corner[4], d1 = corner[10], d2 = corner[16], least = Math.min(d0, d1, d2);
    if (least <= -under) { if (Math.max(d0, d1, d2) <= -under) return; part(from, n, 4, -under, wet, dry); from = wet; n = split[0]; }
    for (let k = 0, q = 0; k < steps.length; k++) {
      let some = false, rest = false; for (let i = 0; i < n; i++) if (from[i * SIX + 4] > steps[k]) rest = true; else some = true; if (!some) continue; if (!rest) { gust(from, n, k + 1); return; }
      const to = deeps[q]; q = 1 - q; part(from, n, 4, steps[k], to, calmer); const left = split[0]; gust(calmer, split[1], k + 1); from = to; n = left;
    }
    gust(from, n, 0);
  }
  function gust(from, n, k) {
    if (!gusts) { crests(from, n, k * bands); return; } let some = false, rest = false; for (let i = 0; i < n; i++) if (from[i * SIX + 5] > 0.5) some = true; else rest = true;
    if (!some || !rest) { crests(from, n, (some ? over.length : 0) + k * bands); return; } part(from, n, 5, 0.5, windy, still); const left = split[1]; crests(windy, split[0], over.length + k * bands); crests(still, left, k * bands);
  }
  function crests(from, n, to) {
    let some = false, rest = false; if (frothy) for (let i = 0; i < n; i++) if (from[i * SIX + 3] > 0) some = true; else rest = true; if (some && !rest) { fan(from, n, true); return; }
    off = to; if (some) { part(from, n, 3, 0, white, plain); fan(plain, split[1], false); fan(white, split[0], true); } else fan(from, n, false); off = 0;
  }
  function fan(p, n, foamy) { for (let i = 2; i < n; i++) { const a = (i - 1) * SIX, b = i * SIX; pick(p, a, b); if (foamy) tri(froth, CA, CB, CC); else shade(); } }
  const corner = new Float64Array(3 * SIX), still = room();
  const take = (k, r, i) => { const o = k * SIX, q = k * 3; corner[o] = Q[q]; corner[o + 1] = Q[q + 1]; corner[o + 2] = Q[q + 2]; corner[o + 3] = r.w[i]; corner[o + 4] = r.d[i]; corner[o + 5] = r.g[i]; };
  // (Most pieces lie whole in one colour's water, and go straight there.)
  function three(a, i, b, j, c, k) {
    const s = a.s[i], foam = (a.w[i] > 0 ? 1 : 0) + (b.w[j] > 0 ? 1 : 0) + (c.w[k] > 0 ? 1 : 0); corners(a, i, b, j, c, k);
    if (s >= 0 && s === b.s[j] && s === c.s[k] && (!frothy || foam === 0 || foam === 3)) { if (frothy && foam === 3) tri(froth, CA, CB, CC); else { off = s; shade(); off = 0; } return; }
    take(0, a, i); take(1, b, j); take(2, c, k); layAll();
  }
  // Which of the waves' colours the spot at `at` has.
  const band = (at) => { const k = Math.ceil(Q[at + 1] * step + base) - 1; return k < 0 ? 0 : k >= bands ? bands - 1 : k; };
  // The three corners' own piece, cut along the borders between the waves' colours.
  function shade() {
    let a = CA, b = CB, c = CC; const ka = band(a), kb = band(b), kc = band(c); if (ka === kb && kb === kc) { tri(fills[off + ka], a, b, c); return; }
    // From its lowest corner up: a, then b, then c. `flip`: they go round the other way now.
    let flip = false, t = 0; if (Q[b + 1] < Q[a + 1]) { t = a; a = b; b = t; flip = !flip; } if (Q[c + 1] < Q[b + 1]) { t = b; b = c; c = t; flip = !flip; if (Q[b + 1] < Q[a + 1]) { t = a; a = b; b = t; flip = !flip; } }
    const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], bx = Q[b], by = Q[b + 1], bz = Q[b + 2], cx = Q[c], cy = Q[c + 1], cz = Q[c + 2], top = band(c); let under = true, first = true, k = band(a), p = a, q = a, g = CUT1, e = CUT2;
    // (p climbs along the long side, q along the two short ones, and what lies between two borders goes to its colour.)
    for (; k < top; k++) {
      const h = (k + 1 - base) / step, t = (h - ay) / (cy - ay), f = fills[off + k], past = h > by; Q[e] = ax + (cx - ax) * t; Q[e + 1] = h; Q[e + 2] = az + (cz - az) * t; Q[g + 1] = h;
      if (past) { const u = (h - by) / (cy - by); Q[g] = bx + (cx - bx) * u; Q[g + 2] = bz + (cz - bz) * u; } else { const u = (h - ay) / (by - ay); Q[g] = ax + (bx - ax) * u; Q[g + 2] = az + (bz - az) * u; }
      if (past && under) { under = false; if (!first) out(f, flip, p, q, b); out(f, flip, p, b, g); } else if (!first) out(f, flip, p, q, g);
      out(f, flip, p, g, e); if (first) { first = false; p = LONG; q = SHORT; } const P = p, S = q; p = e; q = g; e = P; g = S;
    }
    const f = fills[off + top]; if (under) { out(f, flip, p, q, b); out(f, flip, p, b, c); } else out(f, flip, p, q, c);
  }

  const cloth = {
    /** What to draw, for a scene's `meshes`. The same list every time. */
    meshes: fills.map((f) => f.entry),
    /** How many triangles there are in it now. */
    triangles: 0,
    /** All of these can be changed at any time. */
    skip, span, relief, grain, near, far,
    /**
     * Lays the cloth for this eye and a picture of so many characters, `aspect` times as high as wide. `time`: the sea of another moment than `sea.time`, in between two steps or held back to
     * move in steps. false: nothing has changed since the last time, and the models are as they were.
     * @param {{ pos: readonly number[], look: readonly number[], fov?: number }} camera
     * @param {{ cols?: number, rows?: number, aspect?: number, time?: number }} [view]
     */
    draw(camera, { cols = 80, rows: tall = 40, aspect = 2.1, time = sea.time } = {}) {
      const [ex, ey, ez] = camera.pos, now = [ex, ey, ez, camera.look[0], camera.look[1], camera.look[2], camera.fov || 0, cols, tall, aspect, time, cloth.span || 0, cloth.near, cloth.far, cloth.relief, cloth.grain || 0, (gusts && gusts.share) || 0]; let same = drawn === sea.version && !cloth.skip, shore = !!sea.coast, rich = shore || !!gusts;
      for (let i = 0; i < now.length; i++) { if (last[i] !== now[i]) same = false; last[i] = now[i]; } if (same) return false; drawn = sea.version;
      const back = sea.time; if (time !== back) sea.time = time; for (const f of fills) f.n = 0;
      const { far: end, skip: gone } = cloth, tide = sea.tide, most = sea.most; frothy = froth !== undefined && (sea.white > 0 || shore); lean = cloth.relief; step = bands / (cloth.span || Math.max(0.5, sea.high * 0.9)); base = (bands >> 1) + 0.5 - tide * step;
      const cam = createCamera(/** @type {any} */ (camera), { cols, rows: tall, aspect }), { fw, rt, up, focal } = cam, tx = cols / 2 / focal, ty = (tall * aspect) / 2 / focal, dy = tide - ey;
      // A picture's right is always level. So each of its lines meets the water in a line too, along which a character is the same number of metres wide: the rows of the cloth.
      // (gx, gz) is the way over the water from one to the next, up the picture; `go` metres along it lie `go * df + dy * fw[1]` in front of the eye.
      const r0 = rt[0], r2 = rt[2], gx = r2, gz = -r0, df = gx * fw[0] + gz * fw[2], du = gx * up[0] + gz * up[2], f1 = fw[1], u1 = up[1];
      // The nearest water there can be at the picture's lower edge, and the furthest at its upper one, whichever way the waves stand.
      const edge = (h, t) => { const den = du - t * df; return den < 0.01 ? Infinity : (-h * (u1 - t * f1)) / den; };
      let from = Infinity; for (const h of [dy - most, dy + most]) { const at = h < -0.2 ? edge(h, -ty) : Infinity; from = Math.min(from, at < Infinity ? at : 0.3 / Math.max(df, 0.05)); }
      const top = dy - most < -0.2 ? edge(dy - most, ty) : Infinity, to = top < end ? top : end, open = !(top < end), wide = cloth.grain || (shore ? Math.max(4, cols / 40) : Math.max(6, cols / 32)), many = Math.ceil(cols / wide) + 3, size = wide / focal;
      // (Seen from low over it a slope shows more of itself than flat water would.)
      const high = Math.max(-dy, most * 0.5, 0.5), deep = (go) => Math.max(0.3, go * df + dy * f1), stride = (go) => { const d = deep(go); return Math.max(cloth.near, (d * size) / Math.min(1, high / Math.hypot(d, high) + 0.05)); };
      for (const r of [rows.a, rows.b]) if (r.y.length < many) for (const k of ["y", "w", "d", "g", "s"]) r[k] = new Float64Array(many * 2);
      let go = from, count = 0, before = null, half = 0;
      while (go < Infinity && count < ROWS) {
        let on = go + stride(go); const done = go >= to || count === ROWS - 1; if (open && on > to && !done) on = to; const r = before === rows.a ? rows.b : rows.a; half = tx * (deep(go) + most * Math.abs(f1)) * 1.03 + 0.2; const gap = (2 * half) / (many - 1); r.dx = r0 * gap; r.dz = r2 * gap;
        r.x = ex + gx * go - r0 * half; r.z = ez + gz * go - r2 * half; next[0] = gx * (on - go); next[1] = gz * (on - go); if (shore) r.d[0] = NaN; sea.line(r.x, r.z, r.dx, r.dz, many, r.y, next, frothy ? r.w : null, shore ? r.d : null);
        if (rich) { const told = shore && r.d[0] === r.d[0], blown = gusts && typeof gusts.line === "function"; if (blown) gusts.line(r.x, r.z, r.dx, r.dz, many, r.g, time); else if (!gusts) r.g.fill(0, 0, many); for (let i = 0; i < many; i++) { const x = r.x + r.dx * i, z = r.z + r.dz * i; if (!told) r.d[i] = shore ? sea.deep(x, z) : Infinity; if (gusts && !blown) r.g[i] = gusts.at(x, z, time); let k = r.d[i] > -under ? 0 : -1; if (!k && steps.length && r.d[i] <= steps[steps.length - 1]) { while (r.d[i] > steps[k]) k++; k++; } r.s[i] = k < 0 ? -1 : k * bands + (r.g[i] > 0.5 ? over.length : 0); } }
        if (done && open) { r.y.fill(tide, 0, many); r.w.fill(-1, 0, many); }
        if (before) {
          const a = before;
          for (let i = 0; i + 1 < many; i++) {
            if (gone && gone((a.x + a.dx * i + (r.x + r.dx * (i + 1))) / 2, (a.z + a.dz * i + (r.z + r.dz * (i + 1))) / 2)) continue;
            // (Cut across one way and the other in turn, or all of it would have a grain.)
            if ((i + count) & 1) { if (rich) { three(a, i, a, i + 1, r, i); three(a, i + 1, r, i + 1, r, i); } else { lay(a, i, a, i + 1, r, i); lay(a, i + 1, r, i + 1, r, i); } }
            else if (rich) { three(a, i, a, i + 1, r, i + 1); three(a, i, r, i + 1, r, i); } else { lay(a, i, a, i + 1, r, i + 1); lay(a, i, r, i + 1, r, i); }
          }
        }
        before = r; count++; if (done) break; go = on;
      }
      // Flat from there to the horizon.
      if (open && before) { const e = Math.max(4 * end, high * 400), w = tx * deep(go + e) * 1.03, f = fills[bands >> 1], x = ex + gx * (go + e), z = ez + gz * (go + e), lx = ex + gx * go, lz = ez + gz * go; spot(CA, lx - r0 * half, tide, lz - r2 * half); spot(CB, lx + r0 * half, tide, lz + r2 * half); spot(CC, x + r0 * w, tide, z + r2 * w); spot(LONG, x - r0 * w, tide, z - r2 * w); spot(WAY, 0, 1, 0); tri(f, CA, CB, CC); tri(f, CA, CC, LONG); }
      if (time !== back) sea.time = back;
      cloth.triangles = 0; for (const f of fills) { f.entry.mesh.triangles = f.n; f.entry.mesh.stamp++; cloth.triangles += f.n; } return true;
    },
  };
  return cloth;
}
