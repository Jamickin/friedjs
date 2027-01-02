// fried-hulls-mesh.js -- optional addon: draws what fried-hulls holds, as models for fried-mesh and fried-card.
//
// All the planks of all the ships go into a handful of models, one for each
// colour, made once and with room that grows: each picture only writes corners
// into them. Every part is drawn with the very corners it was given, so what is
// seen is what floats and what is hit.
//
//   import { createHullMesh } from "./fried-hulls-mesh.js";
//   const wood = createHullMesh(hulls, { colors: { oak: 0x8a5a32, pine: 0xc69a5c, "cast iron": 0x3c4248, canvas: 0xe9dfc4 } });
//   wood.draw(alpha);                                     // each picture; alpha: how far it is from one step to the next, 1 for the last
//   renderer.render(grid, { camera, meshes: [...cloth.meshes, ...wood.meshes], ...sceneLight(hour) }, { look, backing });
//
// A part's own `color` in the list goes first, then what `paint(part, hulls)`
// says, then the colour of its stuff. So no sea is seen in a dry hold:
// createSeaMesh(sea, { skip: hulls.dry }).

const ROUND = [0, 1, 2, 3, 7, 6, 5, 4, 4, 5, 1, 0, 3, 2, 6, 7, 4, 0, 3, 7, 1, 5, 6, 2], WOOD = 0x9a6f42;

/**
 * @param {any} hulls
 * @param {{ colors?: Record<string, number>, paint?: ((part: number, hulls: any) => number | null | undefined) | null, ropes?: number | null, thick?: number, id?: number | string, [own: string]: any }} [options]
 * colors: by stuff, 0xRRGGBB. ropes: the colour of what `hulls.tie` holds, null for not drawn; thick: how thick a rope is drawn, m (0.1, as a real one wouldn't show in characters). id: as a model's. Anything else (`ramp`, `shadow`, `reflect`) is handed on to its models.
 */
export function createHullMesh(hulls, { colors = {}, paint = null, ropes = 0xd9c9a0, thick = 0.1, id = 1517, ...own } = {}) {
  if (!hulls || !hulls.corners || !hulls.quat) throw new TypeError("createHullMesh: it takes the hulls, what createHulls() of fried-hulls.js gives");
  const fills = new Map(), /** @type {any[]} */ meshes = [], C = new Float64Array(24), { on, pos, was, quat, before, cm, parts, corners, made, color, serial } = hulls;
  // What a part looks like from each of its six sides, kept as long as it is there: which way the side faces, in the frame it was built in, and in which colour it is.
  const most = serial.length, sides = new Float32Array(most * 18), order = new Uint8Array(most * 24), known = new Int32Array(most).fill(-1), /** @type {any[]} */ of = new Array(most).fill(null);
  function fillOf(c) { let f = fills.get(c); if (!f) { f = { n: 0, room: 256, P: new Float32Array(2304), N: new Float32Array(768), entry: null }; f.entry = { mesh: { name: "hulls", triangles: 0, positions: f.P, normals: f.N, stamp: 0 }, color: c, id, ...own }; fills.set(c, f); meshes.push(f.entry); } return f; }
  function grow(f) { const { mesh } = f.entry, P = f.P, N = f.N; f.room *= 2; mesh.positions = f.P = new Float32Array(9 * f.room); mesh.normals = f.N = new Float32Array(3 * f.room); f.P.set(P); f.N.set(N); }
  function learn(p) {
    known[p] = serial[p]; const c = p * 24; let mx = 0, my = 0, mz = 0; for (let k = 0; k < 24; k += 3) { mx += corners[c + k] / 8; my += corners[c + k + 1] / 8; mz += corners[c + k + 2] / 8; }
    for (let s = 0; s < 6; s++) {
      const q = [0, 1, 2, 3].map((k) => ROUND[s * 4 + k]), at = (k) => c + q[k] * 3, a = at(0), b = at(1), d = at(2), e = at(3), ux = corners[d] - corners[a], uy = corners[d + 1] - corners[a + 1], uz = corners[d + 2] - corners[a + 2], vx = corners[e] - corners[b], vy = corners[e + 1] - corners[b + 1], vz = corners[e + 2] - corners[b + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const out = (corners[a] + corners[d] - 2 * mx) * nx + (corners[a + 1] + corners[d + 1] - 2 * my) * ny + (corners[a + 2] + corners[d + 2] - 2 * mz) * nz < 0 ? -1 : 1; if (out < 0) q.reverse(); nx *= out / l; ny *= out / l; nz *= out / l; const o = p * 18 + s * 3; sides[o] = nx; sides[o + 1] = ny; sides[o + 2] = nz; for (let k = 0; k < 4; k++) order[p * 24 + s * 4 + k] = q[k] * 3;
    }
    const mine = paint ? paint(p, hulls) : null; of[p] = fillOf(mine ?? (color[p] >= 0 ? color[p] : colors[made[p].name] ?? WOOD));
  }
  // A rope in five stretches, hanging through by what it is longer than the way.
  function rope(f, t, alpha) {
    const a = end(t.a, t.ax, t.ay, t.az, alpha, E0), b = end(t.b, t.bx, t.by, t.bz, alpha, E1), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], far = Math.sqrt(dx * dx + dy * dy + dz * dz), slack = t.long > far ? Math.sqrt(0.375 * far * (t.long - far)) : 0, flat = Math.sqrt(dx * dx + dz * dz), h = wood.thick * 0.5, sx = flat > 1e-3 ? (-dz / flat) * h : h, sz = flat > 1e-3 ? (dx / flat) * h : 0; let x = a[0], y = a[1], z = a[2];
    for (let k = 1; k <= 5; k++) { const u = k / 5, X = a[0] + dx * u, Y = a[1] + dy * u - slack * 4 * u * (1 - u), Z = a[2] + dz * u; while (f.n + 4 > f.room) grow(f); two(f, x - sx, y, z - sz, x + sx, y, z + sz, X + sx, Y, Z + sz, X - sx, Y, Z - sz, 0, 1, 0); two(f, x, y - h, z, x, y + h, z, X, Y + h, Z, X, Y - h, Z, sx / h, 0, sz / h); x = X; y = Y; z = Z; }
  }
  const E0 = [0, 0, 0], E1 = [0, 0, 0], out = { x: 0, y: 0, z: 0 };
  function end(p, x, y, z, alpha, e) { if (p < 0) { e[0] = x; e[1] = y; e[2] = z; return e; } const b = hulls.of[p], i = b * 3; hulls.placeOf(b, x, y, z, out); e[0] = out.x + (was[i] - pos[i]) * (1 - alpha); e[1] = out.y + (was[i + 1] - pos[i + 1]) * (1 - alpha); e[2] = out.z + (was[i + 2] - pos[i + 2]) * (1 - alpha); return e; }
  function two(f, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) { const P = f.P, N = f.N, o = f.n * 9, m = f.n * 3; f.n += 2; P[o] = P[o + 9] = ax; P[o + 1] = P[o + 10] = ay; P[o + 2] = P[o + 11] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = P[o + 12] = cx; P[o + 7] = P[o + 13] = cy; P[o + 8] = P[o + 14] = cz; P[o + 15] = dx; P[o + 16] = dy; P[o + 17] = dz; N[m] = N[m + 3] = nx; N[m + 1] = N[m + 4] = ny; N[m + 2] = N[m + 5] = nz; }
  const wood = {
    /** What to draw, for a scene's `meshes`: the same list every time, and a colour more when one turns up. */
    meshes,
    /** How thick ropes are drawn, m. Set it to the width of a character where they are, and no rope comes out as a row of dots. */
    thick,
    /** How many triangles there are in it now. */
    triangles: 0,
    /** Writes all of them as they are `alpha` of the way from the step before the last to the last one. `only(body)`: false leaves a body out. */
    draw(alpha = 1, only = null) {
      for (const f of fills.values()) f.n = 0;
      for (let b = 0; b < on.length; b++) {
        if (!on[b] || (only && !only(b))) continue; const i = b * 3, q = b * 4; let x = quat[q], y = quat[q + 1], z = quat[q + 2], w = quat[q + 3], px = pos[i], py = pos[i + 1], pz = pos[i + 2];
        if (alpha < 1) { const d = x * before[q] + y * before[q + 1] + z * before[q + 2] + w * before[q + 3] < 0 ? -1 : 1, u = (1 - alpha) * d; x = x * alpha + before[q] * u; y = y * alpha + before[q + 1] * u; z = z * alpha + before[q + 2] * u; w = w * alpha + before[q + 3] * u; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); x *= l; y *= l; z *= l; w *= l; px = was[i] + (px - was[i]) * alpha; py = was[i + 1] + (py - was[i + 1]) * alpha; pz = was[i + 2] + (pz - was[i + 2]) * alpha; }
        const r0 = 1 - 2 * (y * y + z * z), r1 = 2 * (x * y - w * z), r2 = 2 * (x * z + w * y), r3 = 2 * (x * y + w * z), r4 = 1 - 2 * (x * x + z * z), r5 = 2 * (y * z - w * x), r6 = 2 * (x * z - w * y), r7 = 2 * (y * z + w * x), r8 = 1 - 2 * (x * x + y * y), cx = cm[i], cy = cm[i + 1], cz = cm[i + 2], L = parts[b];
        for (let n = 0; n < L.length; n++) {
          const p = L[n]; if (known[p] !== serial[p]) learn(p); const f = of[p], c = p * 24; while (f.n + 12 > f.room) grow(f); for (let k = 0; k < 24; k += 3) { const u = corners[c + k] - cx, v = corners[c + k + 1] - cy, e = corners[c + k + 2] - cz; C[k] = px + r0 * u + r1 * v + r2 * e; C[k + 1] = py + r3 * u + r4 * v + r5 * e; C[k + 2] = pz + r6 * u + r7 * v + r8 * e; }
          const P = f.P, N = f.N; let o = f.n * 9, m = f.n * 3; f.n += 12; for (let s = 0; s < 6; s++) { const e = p * 18 + s * 3, u = sides[e], v = sides[e + 1], t = sides[e + 2], nx = r0 * u + r1 * v + r2 * t, ny = r3 * u + r4 * v + r5 * t, nz = r6 * u + r7 * v + r8 * t, h = c + s * 4, a = order[h], d = order[h + 1], g = order[h + 2], j = order[h + 3]; P[o] = P[o + 9] = C[a]; P[o + 1] = P[o + 10] = C[a + 1]; P[o + 2] = P[o + 11] = C[a + 2]; P[o + 3] = C[d]; P[o + 4] = C[d + 1]; P[o + 5] = C[d + 2]; P[o + 6] = P[o + 12] = C[g]; P[o + 7] = P[o + 13] = C[g + 1]; P[o + 8] = P[o + 14] = C[g + 2]; P[o + 15] = C[j]; P[o + 16] = C[j + 1]; P[o + 17] = C[j + 2]; o += 18; N[m] = N[m + 3] = nx; N[m + 1] = N[m + 4] = ny; N[m + 2] = N[m + 5] = nz; m += 6; }
        }
      }
      if (ropes !== null) for (const t of hulls.ties) if (!t.hinge && (t.a < 0 || hulls.used[t.a]) && (t.b < 0 || hulls.used[t.b])) rope(fillOf(ropes), t, alpha);
      wood.triangles = 0; for (const f of fills.values()) { f.entry.mesh.triangles = f.n; f.entry.mesh.stamp++; wood.triangles += f.n; } return wood;
    },
    /** Looks at every part's colour again: after `paint` has come to say something else. */
    repaint() { known.fill(-1); return wood; },
  };
  return wood;
}
