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

/**
 * A cloth for one eye. `colors`: from the troughs to the crests. `foam`: the colour of what is white, null for none.
 * `grain`: how many characters wide each piece is, 4 for finer and 12 for quicker (by itself 6, and in a picture wider than 192 characters a 32nd of it). `near`: no corners closer together than this, metres (0.4). `far`: up to where there are waves at most (4000).
 * `span`: metres from the first colour to the last (as high as the sea goes).
 * `relief`: how much steeper than they are the waves take the light (2; 1 is as they are): a real sea shows its waves by what it mirrors, and characters can't show that much.
 * `skip(x, z)`: true where no water is to be drawn: inside a hull. `id`: as a model's. Everything else (`reflect`, `ripple`, `ramp`, `shadow`) is handed on to its models.
 * @param {any} sea
 * @param {{ colors?: readonly number[], foam?: number | null, grain?: number | null, near?: number, far?: number, span?: number | null, relief?: number, skip?: ((x: number, z: number) => boolean) | null, id?: number | string, [own: string]: any }} [options]
 */
export function createSeaMesh(sea, { colors = [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam = 0xe9fbff, grain = null, near = 0.4, far = 4000, span = null, relief = 2, skip = null, id = 1514, ...own } = {}) {
  if (!sea || typeof sea.line !== "function") throw new TypeError("fried-sea-mesh: the first thing it takes is a sea, createSea() of fried-sea.js");
  if (!(near > 0 && far > near) || !colors.length || !(grain === null || (grain >= 1 && grain <= 64))) throw new TypeError(`fried-sea-mesh: near and far are metres, near the smaller one, grain is 1 to 64 characters, and colors is a list of at least one (got ${near}, ${far}, ${grain}, ${JSON.stringify(colors)})`);
  // A model for each colour, with room that grows: P its corners, N the way its triangles face, n how many there are.
  const fills = [...colors, ...(foam === null ? [] : [foam])].map((color) => { const P = new Float32Array(9 * 512), N = new Float32Array(3 * 512); return { n: 0, room: 512, P, N, entry: { mesh: { name: "sea", triangles: 0, positions: P, normals: N, stamp: 0 }, color, id, ...own } }; }), bands = colors.length, froth = fills[bands];
  const last = new Float64Array(16), next = [0, 0], list = () => new Float64Array(64); let drawn = -1, rows = { a: { x: 0, z: 0, step: 0, y: list(), w: list() }, b: { x: 0, z: 0, step: 0, y: list(), w: list() } };

  // One triangle of the cloth, cut along the borders of its colours and of the foam.
  let step = 1, base = 0, lean = 1, frothy = false;
  function lay(ax, ay, az, aw, bx, by, bz, bw, cx, cy, cz, cw) {
    const ux = bx - ax, uy = (by - ay) * lean, uz = bz - az, vx = cx - ax, vy = (cy - ay) * lean, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
    if (!frothy || (aw <= 0 && bw <= 0 && cw <= 0)) { shade(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    if (aw > 0 && bw > 0 && cw > 0) { tri(froth, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    piece[0] = ax; piece[1] = ay; piece[2] = az; piece[3] = aw; piece[4] = bx; piece[5] = by; piece[6] = bz; piece[7] = bw; piece[8] = cx; piece[9] = cy; piece[10] = cz; piece[11] = cw; cut(piece, 3, one, two);
    for (let i = 8; i < got[0] * 4; i += 4) tri(froth, one[0], one[1], one[2], one[i - 4], one[i - 3], one[i - 2], one[i], one[i + 1], one[i + 2], nx, ny, nz);
    for (let i = 8; i < got[1] * 4; i += 4) shade(two[0], two[1], two[2], two[i - 4], two[i - 3], two[i - 2], two[i], two[i + 1], two[i + 2], nx, ny, nz);
  }
  const band = (y) => { const k = Math.ceil(y * step + base) - 1; return k < 0 ? 0 : k >= bands ? bands - 1 : k; };
  function shade(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) {
    const ka = band(ay), kb = band(by), kc = band(cy); if (ka === kb && kb === kc) { tri(fills[ka], ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz); return; }
    // From its lowest corner up: a, then b, then c. `flip`: they go round the other way now.
    let flip = false, x, y, z; if (by < ay) { x = ax; y = ay; z = az; ax = bx; ay = by; az = bz; bx = x; by = y; bz = z; flip = !flip; } if (cy < by) { x = bx; y = by; z = bz; bx = cx; by = cy; bz = cz; cx = x; cy = y; cz = z; flip = !flip; if (by < ay) { x = ax; y = ay; z = az; ax = bx; ay = by; az = bz; bx = x; by = y; bz = z; flip = !flip; } }
    const top = band(cy); let px = ax, py = ay, pz = az, qx = ax, qy = ay, qz = az, under = true, first = true, k = band(ay);
    // (p climbs along the long side, q along the two short ones, and what lies between two borders goes to its colour.)
    for (; k < top; k++) {
      const h = (k + 1 - base) / step, t = (h - ay) / (cy - ay), f = fills[k], ex = ax + (cx - ax) * t, ez = az + (cz - az) * t, past = h > by; let gx, gz; if (past) { const u = (h - by) / (cy - by); gx = bx + (cx - bx) * u; gz = bz + (cz - bz) * u; } else { const u = (h - ay) / (by - ay); gx = ax + (bx - ax) * u; gz = az + (bz - az) * u; }
      if (past && under) { under = false; if (!first) out(f, flip, px, py, pz, qx, qy, qz, bx, by, bz, nx, ny, nz); out(f, flip, px, py, pz, bx, by, bz, gx, h, gz, nx, ny, nz); } else if (!first) out(f, flip, px, py, pz, qx, qy, qz, gx, h, gz, nx, ny, nz);
      out(f, flip, px, py, pz, gx, h, gz, ex, h, ez, nx, ny, nz); first = false; px = ex; py = h; pz = ez; qx = gx; qy = h; qz = gz;
    }
    const f = fills[top]; if (under) { out(f, flip, px, py, pz, qx, qy, qz, bx, by, bz, nx, ny, nz); out(f, flip, px, py, pz, bx, by, bz, cx, cy, cz, nx, ny, nz); } else out(f, flip, px, py, pz, qx, qy, qz, cx, cy, cz, nx, ny, nz);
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
      const [ex, ey, ez] = camera.pos, now = [ex, ey, ez, camera.look[0], camera.look[1], camera.look[2], camera.fov || 0, cols, tall, aspect, time, cloth.span || 0, cloth.near, cloth.far, cloth.relief, cloth.grain || 0]; let same = drawn === sea.version && !cloth.skip;
      for (let i = 0; i < now.length; i++) { if (last[i] !== now[i]) same = false; last[i] = now[i]; } if (same) return false; drawn = sea.version;
      const back = sea.time; if (time !== back) sea.time = time; for (const f of fills) f.n = 0;
      const { far: end, skip: gone } = cloth, tide = sea.tide, most = sea.most; frothy = froth !== undefined && sea.white > 0; lean = cloth.relief; step = bands / (cloth.span || Math.max(0.5, sea.high * 0.9)); base = (bands >> 1) + 0.5 - tide * step;
      const cam = createCamera(/** @type {any} */ (camera), { cols, rows: tall, aspect }), { fw, rt, up, focal } = cam, tx = cols / 2 / focal, ty = (tall * aspect) / 2 / focal, dy = tide - ey;
      // A picture's right is always level. So each of its lines meets the water in a line too, along which a character is the same number of metres wide: the rows of the cloth.
      // (gx, gz) is the way over the water from one to the next, up the picture; `go` metres along it lie `go * df + dy * fw[1]` in front of the eye.
      const r0 = rt[0], r2 = rt[2], gx = r2, gz = -r0, df = gx * fw[0] + gz * fw[2], du = gx * up[0] + gz * up[2], f1 = fw[1], u1 = up[1];
      // The nearest water there can be at the picture's lower edge, and the furthest at its upper one, whichever way the waves stand.
      const edge = (h, t) => { const den = du - t * df; return den < 0.01 ? Infinity : (-h * (u1 - t * f1)) / den; };
      let from = Infinity; for (const h of [dy - most, dy + most]) { const at = h < -0.2 ? edge(h, -ty) : Infinity; from = Math.min(from, at < Infinity ? at : 0.3 / Math.max(df, 0.05)); }
      const top = dy - most < -0.2 ? edge(dy - most, ty) : Infinity, to = top < end ? top : end, open = !(top < end), wide = cloth.grain || Math.max(6, cols / 32), many = Math.ceil(cols / wide) + 3, size = wide / focal;
      // (Seen from low over it a slope shows more of itself than flat water would.)
      const high = Math.max(-dy, most * 0.5, 0.5), deep = (go) => Math.max(0.3, go * df + dy * f1), stride = (go) => { const d = deep(go); return Math.max(cloth.near, (d * size) / Math.min(1, high / Math.hypot(d, high) + 0.05)); };
      for (const r of [rows.a, rows.b]) if (r.y.length < many) { r.y = new Float64Array(many * 2); r.w = new Float64Array(many * 2); }
      let go = from, count = 0, before = null, half = 0;
      while (go < Infinity && count < ROWS) {
        let on = go + stride(go); const done = go >= to || count === ROWS - 1; if (open && on > to && !done) on = to; const r = before === rows.a ? rows.b : rows.a; half = tx * (deep(go) + most * Math.abs(f1)) * 1.03 + 0.2; r.step = (2 * half) / (many - 1);
        r.x = ex + gx * go - r0 * half; r.z = ez + gz * go - r2 * half; next[0] = gx * (on - go); next[1] = gz * (on - go); sea.line(r.x, r.z, r0 * r.step, r2 * r.step, many, r.y, next, frothy ? r.w : null);
        if (done && open) { r.y.fill(tide, 0, many); r.w.fill(-1, 0, many); }
        if (before) {
          const a = before, ay = a.y, aw = a.w, ry = r.y, rw = r.w, sx = r0 * a.step, sz = r2 * a.step, tX = r0 * r.step, tZ = r2 * r.step;
          for (let i = 0; i + 1 < many; i++) {
            const x0 = a.x + sx * i, z0 = a.z + sz * i, x1 = a.x + sx * (i + 1), z1 = a.z + sz * (i + 1), x2 = r.x + tX * i, z2 = r.z + tZ * i, x3 = r.x + tX * (i + 1), z3 = r.z + tZ * (i + 1); if (gone && gone((x0 + x3) / 2, (z0 + z3) / 2)) continue;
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
