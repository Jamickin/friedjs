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
// One triangle, its corners in the order that makes it face up, and the way it faces, for the light.
function tri(f, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) {
  if (f.n === f.room) more(f); const P = f.P, N = f.N, k = f.n * 3, o = f.n * 9; f.n++;
  P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz; N[k] = nx; N[k + 1] = ny; N[k + 2] = nz;
}
function out(f, flip, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) { if (flip) tri(f, ax, ay, az, cx, cy, cz, bx, by, bz, nx, ny, nz); else tri(f, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); }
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
 * @param {{ colors?: readonly number[], foam?: number | null, grain?: number | null, near?: number, far?: number, span?: number | null, relief?: number, skip?: ((x: number, z: number) => boolean) | null, shallows?: readonly number[], clear?: number, under?: number, gusts?: { at(x: number, z: number, time?: number): number, share?: number } | null, dark?: number, id?: number | string, [own: string]: any }} [options]
 */
export function createSeaMesh(sea, { colors = [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam = 0xe9fbff, grain = null, near = 0.4, far = 4000, span = null, relief = 2, skip = null, shallows = [], clear = 12, under = 0.5, gusts = null, dark = 0.22, id = 1514, ...own } = {}) {
  if (!sea || typeof sea.line !== "function") throw new TypeError("fried-sea-mesh: the first thing it takes is a sea, createSea() of fried-sea.js");
  if (!(near > 0 && far > near) || !colors.length || !(grain === null || (grain >= 1 && grain <= 64))) throw new TypeError(`fried-sea-mesh: near and far are metres, near the smaller one, grain is 1 to 64 characters, and colors is a list of at least one (got ${near}, ${far}, ${grain}, ${JSON.stringify(colors)})`);
  if (!Array.isArray(shallows) || !(clear > 0) || !(under >= 0) || !(dark >= 0 && dark <= 1) || (gusts && typeof gusts.at !== "function")) throw new TypeError("fried-sea-mesh: shallows is a list of colours from the waterline out, clear and under are metres, dark is 0 to 1, and gusts has an at(x, z, time), as createGusts() of fried-sea.js has");
  // Every colour there can be: the waves' own, then those over each step of the ground, then all of these again under a gust, and the foam last.
  const mid = colors[colors.length >> 1], over = [...colors, ...shallows.flatMap((c) => colors.map((w) => { const t = blend(c, w, 0.25), m = blend(c, mid, 0.25); return blend(m, t, 1.6); }))], all = gusts ? [...over, ...over.map((c) => blend(c, 0x0a2a44, dark))] : over, steps = shallows.map((_, i) => clear * ((i + 1) / shallows.length) * ((i + 1) / shallows.length));
  // A model for each colour, with room that grows: P its corners, N the way its triangles face, n how many there are.
  const first = over.length === colors.length && !gusts ? 512 : 64, fills = [...all, ...(foam === null ? [] : [foam])].map((color) => { const P = new Float32Array(9 * first), N = new Float32Array(3 * first); return { n: 0, room: first, P, N, entry: { mesh: { name: "sea", triangles: 0, positions: P, normals: N, stamp: 0 }, color, id, ...own } }; }), bands = colors.length, froth = fills[all.length];
  const last = new Float64Array(17), next = [0, 0], list = () => new Float64Array(64); let drawn = -1, rows = { a: { x: 0, z: 0, step: 0, y: list(), w: list(), d: list(), g: list(), s: list() }, b: { x: 0, z: 0, step: 0, y: list(), w: list(), d: list(), g: list(), s: list() } };

  // One triangle of the cloth, cut along the borders of its colours and of the foam.
  let step = 1, base = 0, lean = 1, frothy = false, off = 0;
  function lay(ax, ay, az, aw, bx, by, bz, bw, cx, cy, cz, cw) {
    const ux = bx - ax, uy = (by - ay) * lean, uz = bz - az, vx = cx - ax, vy = (cy - ay) * lean, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
    if (!frothy || (aw <= 0 && bw <= 0 && cw <= 0)) { shade(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    if (aw > 0 && bw > 0 && cw > 0) { tri(froth, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    piece[0] = ax; piece[1] = ay; piece[2] = az; piece[3] = aw; piece[4] = bx; piece[5] = by; piece[6] = bz; piece[7] = bw; piece[8] = cx; piece[9] = cy; piece[10] = cz; piece[11] = cw; cut(piece, 3, one, two);
    for (let i = 8; i < got[0] * 4; i += 4) tri(froth, one[0], one[1], one[2], one[i - 4], one[i - 3], one[i - 2], one[i], one[i + 1], one[i + 2], nx, ny, nz);
    for (let i = 8; i < got[1] * 4; i += 4) shade(two[0], two[1], two[2], two[i - 4], two[i - 3], two[i - 2], two[i], two[i + 1], two[i + 2], nx, ny, nz);
  }
  // And one off a coast, or under a gust: cut where the land begins, along the steps of the ground, along the gusts and along the foam, and each piece goes to its colour.
  function layAll(nx, ny, nz) {
    let from = corner, n = 3; const d0 = corner[4], d1 = corner[10], d2 = corner[16], least = Math.min(d0, d1, d2);
    if (least <= -under) { if (Math.max(d0, d1, d2) <= -under) return; part(from, n, 4, -under, wet, dry); from = wet; n = split[0]; }
    for (let k = 0, q = 0; k < steps.length; k++) {
      let some = false, rest = false; for (let i = 0; i < n; i++) if (from[i * SIX + 4] > steps[k]) rest = true; else some = true; if (!some) continue; if (!rest) { gust(from, n, k + 1, nx, ny, nz); return; }
      const to = deeps[q]; q = 1 - q; part(from, n, 4, steps[k], to, calmer); const left = split[0]; gust(calmer, split[1], k + 1, nx, ny, nz); from = to; n = left;
    }
    gust(from, n, 0, nx, ny, nz);
  }
  function gust(from, n, k, nx, ny, nz) {
    if (!gusts) { crests(from, n, k * bands, nx, ny, nz); return; } let some = false, rest = false; for (let i = 0; i < n; i++) if (from[i * SIX + 5] > 0.5) some = true; else rest = true;
    if (!some || !rest) { crests(from, n, (some ? over.length : 0) + k * bands, nx, ny, nz); return; } part(from, n, 5, 0.5, windy, still); const left = split[1]; crests(windy, split[0], over.length + k * bands, nx, ny, nz); crests(still, left, k * bands, nx, ny, nz);
  }
  function crests(from, n, to, nx, ny, nz) {
    let some = false, rest = false; if (frothy) for (let i = 0; i < n; i++) if (from[i * SIX + 3] > 0) some = true; else rest = true; if (some && !rest) { fan(from, n, true, nx, ny, nz); return; }
    off = to; if (some) { part(from, n, 3, 0, white, plain); fan(plain, split[1], false, nx, ny, nz); fan(white, split[0], true, nx, ny, nz); } else fan(from, n, false, nx, ny, nz); off = 0;
  }
  function fan(p, n, foamy, nx, ny, nz) { for (let i = 2; i < n; i++) { const a = (i - 1) * SIX, b = i * SIX; if (foamy) tri(froth, p[0], p[1], p[2], p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], nx, ny, nz); else shade(p[0], p[1], p[2], p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], nx, ny, nz); } }
  const corner = new Float64Array(3 * SIX), still = room();
  // Three corners of two rows, and the way the piece between them faces.
  function take(k, r, i, r0, r2) { const o = k * SIX; corner[o] = r.x + r0 * r.step * i; corner[o + 1] = r.y[i]; corner[o + 2] = r.z + r2 * r.step * i; corner[o + 3] = r.w[i]; corner[o + 4] = r.d[i]; corner[o + 5] = r.g[i]; }
  // (Most pieces lie whole in one colour's water, and go straight there.)
  function three(a, i, b, j, c, k, r0, r2) {
    const s = a.s[i], foam = (a.w[i] > 0 ? 1 : 0) + (b.w[j] > 0 ? 1 : 0) + (c.w[k] > 0 ? 1 : 0);
    if (s >= 0 && s === b.s[j] && s === c.s[k] && (!frothy || foam === 0 || foam === 3)) {
      const ax = a.x + r0 * a.step * i, az = a.z + r2 * a.step * i, ay = a.y[i], bx = b.x + r0 * b.step * j, bz = b.z + r2 * b.step * j, by = b.y[j], cx = c.x + r0 * c.step * k, cz = c.z + r2 * c.step * k, cy = c.y[k], ux = bx - ax, uy = (by - ay) * lean, uz = bz - az, vx = cx - ax, vy = (cy - ay) * lean, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (frothy && foam === 3) tri(froth, ax, ay, az, bx, by, bz, cx, cy, cz, nx * l, ny * l, nz * l); else { off = s; shade(ax, ay, az, bx, by, bz, cx, cy, cz, nx * l, ny * l, nz * l); off = 0; } return;
    }
    take(0, a, i, r0, r2); take(1, b, j, r0, r2); take(2, c, k, r0, r2); const p = corner, ux = p[6] - p[0], uy = (p[7] - p[1]) * lean, uz = p[8] - p[2], vx = p[12] - p[0], vy = (p[13] - p[1]) * lean, vz = p[14] - p[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    layAll(nx * l, ny * l, nz * l);
  }
  const band = (y) => { const k = Math.ceil(y * step + base) - 1; return k < 0 ? 0 : k >= bands ? bands - 1 : k; };
  function shade(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) {
    const ka = band(ay), kb = band(by), kc = band(cy); if (ka === kb && kb === kc) { tri(fills[off + ka], ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    // From its lowest corner up: a, then b, then c. `flip`: they go round the other way now.
    let flip = false, x, y, z; if (by < ay) { x = ax; y = ay; z = az; ax = bx; ay = by; az = bz; bx = x; by = y; bz = z; flip = !flip; } if (cy < by) { x = bx; y = by; z = bz; bx = cx; by = cy; bz = cz; cx = x; cy = y; cz = z; flip = !flip; if (by < ay) { x = ax; y = ay; z = az; ax = bx; ay = by; az = bz; bx = x; by = y; bz = z; flip = !flip; } }
    const top = band(cy); let px = ax, py = ay, pz = az, qx = ax, qy = ay, qz = az, under = true, first = true, k = band(ay);
    // (p climbs along the long side, q along the two short ones, and what lies between two borders goes to its colour.)
    for (; k < top; k++) {
      const h = (k + 1 - base) / step, t = (h - ay) / (cy - ay), f = fills[off + k], ex = ax + (cx - ax) * t, ez = az + (cz - az) * t, past = h > by; let gx, gz; if (past) { const u = (h - by) / (cy - by); gx = bx + (cx - bx) * u; gz = bz + (cz - bz) * u; } else { const u = (h - ay) / (by - ay); gx = ax + (bx - ax) * u; gz = az + (bz - az) * u; }
      if (past && under) { under = false; if (!first) out(f, flip, px, py, pz, qx, qy, qz, bx, by, bz, nx, ny, nz); out(f, flip, px, py, pz, bx, by, bz, gx, h, gz, nx, ny, nz); } else if (!first) out(f, flip, px, py, pz, qx, qy, qz, gx, h, gz, nx, ny, nz);
      out(f, flip, px, py, pz, gx, h, gz, ex, h, ez, nx, ny, nz); first = false; px = ex; py = h; pz = ez; qx = gx; qy = h; qz = gz;
    }
    const f = fills[off + top]; if (under) { out(f, flip, px, py, pz, qx, qy, qz, bx, by, bz, nx, ny, nz); out(f, flip, px, py, pz, bx, by, bz, cx, cy, cz, nx, ny, nz); } else out(f, flip, px, py, pz, qx, qy, qz, cx, cy, cz, nx, ny, nz);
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
        let on = go + stride(go); const done = go >= to || count === ROWS - 1; if (open && on > to && !done) on = to; const r = before === rows.a ? rows.b : rows.a; half = tx * (deep(go) + most * Math.abs(f1)) * 1.03 + 0.2; r.step = (2 * half) / (many - 1);
        r.x = ex + gx * go - r0 * half; r.z = ez + gz * go - r2 * half; next[0] = gx * (on - go); next[1] = gz * (on - go); sea.line(r.x, r.z, r0 * r.step, r2 * r.step, many, r.y, next, frothy ? r.w : null);
        if (rich) for (let i = 0; i < many; i++) { const x = r.x + r0 * r.step * i, z = r.z + r2 * r.step * i; r.d[i] = shore ? sea.deep(x, z) : Infinity; r.g[i] = gusts ? gusts.at(x, z, time) : 0; let k = r.d[i] > -under ? 0 : -1; if (!k && steps.length && r.d[i] <= steps[steps.length - 1]) { while (r.d[i] > steps[k]) k++; k++; } r.s[i] = k < 0 ? -1 : k * bands + (r.g[i] > 0.5 ? over.length : 0); }
        if (done && open) { r.y.fill(tide, 0, many); r.w.fill(-1, 0, many); }
        if (before) {
          const a = before, ay = a.y, aw = a.w, ry = r.y, rw = r.w, sx = r0 * a.step, sz = r2 * a.step, tX = r0 * r.step, tZ = r2 * r.step;
          for (let i = 0; i + 1 < many; i++) {
            const x0 = a.x + sx * i, z0 = a.z + sz * i, x1 = a.x + sx * (i + 1), z1 = a.z + sz * (i + 1), x2 = r.x + tX * i, z2 = r.z + tZ * i, x3 = r.x + tX * (i + 1), z3 = r.z + tZ * (i + 1); if (gone && gone((x0 + x3) / 2, (z0 + z3) / 2)) continue;
            if (rich) { if ((i + count) & 1) { three(a, i, a, i + 1, r, i, r0, r2); three(a, i + 1, r, i + 1, r, i, r0, r2); } else { three(a, i, a, i + 1, r, i + 1, r0, r2); three(a, i, r, i + 1, r, i, r0, r2); } continue; }
            // (Cut across one way and the other in turn, or all of it would have a grain.)
            if ((i + count) & 1) { lay(x0, ay[i], z0, aw[i], x1, ay[i + 1], z1, aw[i + 1], x2, ry[i], z2, rw[i]); lay(x1, ay[i + 1], z1, aw[i + 1], x3, ry[i + 1], z3, rw[i + 1], x2, ry[i], z2, rw[i]); }
            else { lay(x0, ay[i], z0, aw[i], x1, ay[i + 1], z1, aw[i + 1], x3, ry[i + 1], z3, rw[i + 1]); lay(x0, ay[i], z0, aw[i], x3, ry[i + 1], z3, rw[i + 1], x2, ry[i], z2, rw[i]); }
          }
        }
        before = r; count++; if (done) break; go = on;
      }
      // Flat from there to the horizon.
      if (open && before) { const e = Math.max(4 * end, high * 400), w = tx * deep(go + e) * 1.03, f = fills[bands >> 1], x = ex + gx * (go + e), z = ez + gz * (go + e), lx = ex + gx * go, lz = ez + gz * go; tri(f, lx - r0 * half, tide, lz - r2 * half, lx + r0 * half, tide, lz + r2 * half, x + r0 * w, tide, z + r2 * w, 0, 1, 0); tri(f, lx - r0 * half, tide, lz - r2 * half, x + r0 * w, tide, z + r2 * w, x - r0 * w, tide, z - r2 * w, 0, 1, 0); }
      if (time !== back) sea.time = back;
      cloth.triangles = 0; for (const f of fills) { f.entry.mesh.triangles = f.n; f.entry.mesh.stamp++; cloth.triangles += f.n; } return true;
    },
  };
  return cloth;
}
