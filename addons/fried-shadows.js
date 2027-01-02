// fried-shadows: models of fried-mesh throw shadows, on each other and on the
// ground, from the scene's own sun and lamps. An add-on for fried-mesh and
// fried-card: neither knows more of it than where to ask, and a game that
// doesn't import this file draws what it drew.
//
//   const shadows = createShadows({ lamps: 2 });
//   renderer.render(grid, scene, { look, shadows });     // or card.render(...)
//
// How: each character shows one spot of one face. From that spot a line goes to
// the sun, and to each lamp that throws shadows, and if a triangle stands in the
// way that light doesn't get there. The usual way is a picture of the scene as
// the light sees it, and all that goes wrong with it comes from that picture's
// own points: edges in blocks that crawl when anything moves, stripes on what
// should be lit, light that seeps in at the foot of a wall. Here there is no such
// picture. The question is asked of the triangles themselves, once for each
// character, so an edge is as sharp as the characters are, whatever their size.
//
// To ask it of every triangle for every character would take seconds. The spots
// are sorted by where they lie as the light sees them, and a triangle looks only
// at those it covers from there.
//
// soft: 0 is one line to each light, a hard edge. Up to 1 the sun and the lamps
// have a width, four lines or eight go to each, and an edge gets softer the
// farther off the thing is that throws it. It is the number of fried-smooth.

const MOST = 16, BINS = 128, SIDE = 32, TINY = 1e-12, LEAN = 1e-4, LIFT = 2e-3;
// Where on a light of some width the lines go to, once a line for the hard edge isn't enough: on a disc for the sun, on a ball for a lamp.
const DISC = { 4: [[-0.35, -0.75], [0.75, -0.35], [0.35, 0.75], [-0.75, 0.35]], 8: Array.from({ length: 8 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 8), a = i * 2.39996323; return [r * Math.cos(a), r * Math.sin(a)]; }) };
const BALL = { 4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((x) => x * 0.577)), 8: Array.from({ length: 8 }, (_, i) => [i & 1 ? 0.577 : -0.577, i & 2 ? 0.577 : -0.577, i & 4 ? 0.577 : -0.577]) };

/**
 * What a scene is rendered with to have shadows in it: `render(grid, scene, { look, shadows })`, in fried-mesh and in fried-card. Every
 * setting may be changed at any time.
 * on: false leaves them all out. sun: whether the scene's `sun` throws any. lamps: how many of its `lights` do at most: those that say
 * `shadows: true`, as for fried-march, or where none says so the first ones in the list. soft: how wide the lights are, 0 (a hard edge) to 1, as fried-smooth counts. dark: how much of
 * a light a shadow takes away, 1 all of it. also: models that throw shadows and aren't in the picture, `[{ mesh }]`: what stands behind
 * the one who looks. A model with `shadow: false`, and one that shines (`emit`), throws none.
 * @param {{ on?: boolean, sun?: boolean, lamps?: number, soft?: number, dark?: number, also?: any[] | null }} [options]
 */
export function createShadows(options = {}) {
  for (const k in options) if (!(k in DEFAULTS)) throw new TypeError(`createShadows: there is no ${k}. There are ${Object.keys(DEFAULTS).join(", ")}.`);
  // Of each character that shows something: where its spot is, how far the spot lifts off its face, which way that faces. mask: one bit for each line that something stands in.
  let room = 0, X = null, Y = null, Z = null, U = null, NX = null, NY = null, NZ = null, mask = null, spots = null, whose = null, A = null, B = null, D = null, a_ = null, b_ = null, d_ = null, bin = null, order = null, many = 0;
  const starts = new Int32Array(Math.max(BINS * BINS, SIDE * SIDE * 6) + 1), ends = new Int32Array(starts.length), deep = new Float64Array(starts.length), sole = new Int32Array(starts.length), rim = new Float64Array(BINS + 1);
  // much[j]: how much of light j (0 the sun, 1 the first lamp) there is, by the bits of its lines: `much[mask >> first[j] & last[j]]`.
  const out = { mask: null, first: new Uint8Array(33), last: new Uint8Array(33), much: Array.from({ length: 33 }, () => ONE), lines: 0 };
  const shadows = { ...DEFAULTS, ...options, out, cast, lines, card: { throws: THROWS, gets: GETS, most: MOST }, stats: { lines: 0, spots: 0, triangles: 0 } };

  /**
   * The lines of a picture: to each light that throws shadows as many as `soft` wants. Four numbers a line, the way to the sun (0) or the
   * place of a lamp (1), and eight more of what it is a line to: which light, and how far that reaches.
   */
  function lines(sun, lights) {
    const all = [], soft = Math.max(0, Math.min(1, +shadows.soft || 0)), n = soft === 0 ? 1 : soft <= 0.5 ? 4 : 8; out.much.fill(ONE); out.lines = 0;
    const take = (j, make) => { if (all.length + n > MOST) return; out.first[j] = all.length; out.last[j] = (1 << n) - 1; out.much[j] = shares(n, shadows.dark); for (let k = 0; k < n; k++) all.push(make(k)); };
    if (!shadows.on) return all;
    if (sun && shadows.sun && sun.power !== 0) {
      const l = Math.hypot(...sun.dir) || 1, x = -sun.dir[0] / l, y = -sun.dir[1] / l, z = -sun.dir[2] / l, h = Math.hypot(x, z), a = h > 1e-6 ? [z / h, 0, -x / h] : [1, 0, 0], b = [y * a[2] - z * a[1], z * a[0] - x * a[2], x * a[1] - y * a[0]], wide = soft * 0.06;
      take(0, (k) => { if (n === 1) return { x, y, z, w: 0, light: 0, reach: Infinity }; const [p, q] = DISC[n][k], c = [x, y, z].map((v, i) => v + (a[i] * p + b[i] * q) * wide), m = Math.hypot(...c); return { x: c[0] / m, y: c[1] / m, z: c[2] / m, w: 0, light: 0, reach: Infinity }; });
    }
    const said = lights.some((L) => L.shadows); let left = shadows.lamps; for (let j = 0; j < lights.length && j < 32 && left > 0; j++) {
      const L = lights[j]; if ((said && !L.shadows) || !(L.power > 0)) continue; left--;
      // (Past that it gives a hundredth of what light there is by day: nobody sees a shadow in it.)
      const reach = L.r * 0.5 * Math.sqrt(Math.max(0, L.power * 100 - 1)), wide = soft * 0.12 * L.r;
      take(j + 1, (k) => { const o = n === 1 ? [0, 0, 0] : BALL[n][k]; return { x: L.p[0] + o[0] * wide, y: L.p[1] + o[1] * wide, z: L.p[2] + o[2] * wide, w: 1, light: j + 1, reach }; });
    }
    out.lines = all.length; return all;
  }

  /** For fried-mesh: which light gets to each character of the picture in B, seen by E. Null when nothing throws a shadow. */
  function cast(B, W, H, E, meshes, sun, lights, only) {
    const all = lines(sun, lights), n = W * H; if (!all.length) return null;
    if (room < n) { room = n; X = new Float64Array(n); Y = new Float64Array(n); Z = new Float64Array(n); U = new Float64Array(n); NX = new Float32Array(n); NY = new Float32Array(n); NZ = new Float32Array(n); A = new Float64Array(n); B2(n); }
    const { tri, mid, depth: inv } = B, focal = E[12], aspect = E[15]; mask.fill(0, 0, n); many = 0;
    // (Every triangle of the scene has a number, and each spot that of the one it lies on: a large flat face needn't be asked about what lies on it.)
    const base = []; let all_ = 0; for (const e of meshes) { base.push(all_); all_ += e.mesh.triangles; }
    let wasM = -1, wasT = -1, nx = 0, ny = 0, nz = 0, skip = false, own = 0;
    for (let cy = 0, i = 0; cy < H; cy++) {
      const sy = (E[14] - cy - 0.5) * aspect / focal, ax = E[3] + E[9] * sy, ay = E[4] + E[10] * sy, az = E[5] + E[11] * sy;
      for (let cx = 0; cx < W; cx++, i++) {
        const t = tri[i]; if (t < 0 || (only && !only[i])) continue;
        const m = mid[i], z = 1 / inv[i], sx = (cx + 0.5 - E[13]) / focal;
        if (m !== wasM || t !== wasT) {
          const e = meshes[m], N = e.mesh.normals, P = e.mesh.positions; skip = !!e.emit; wasM = m; wasT = t; own = base[m] + faceOf(P, N, t); nx = N[t * 3]; ny = N[t * 3 + 1]; nz = N[t * 3 + 2];
          if (nx * (P[t * 9] - E[0]) + ny * (P[t * 9 + 1] - E[1]) + nz * (P[t * 9 + 2] - E[2]) > 0) { nx = -nx; ny = -ny; nz = -nz; }
        }
        if (skip) continue;
        const k = many++; spots[k] = i; whose[k] = own; X[k] = E[0] + (ax + E[6] * sx) * z; Y[k] = E[1] + (ay + E[7] * sx) * z; Z[k] = E[2] + (az + E[8] * sx) * z; U[k] = z * LIFT; NX[k] = nx; NY[k] = ny; NZ[k] = nz;
      }
    }
    const throwers = [], throws = (e) => !e.emit && e.shadow !== false; meshes.forEach((e, m) => { if (throws(e)) throwers.push({ mesh: e.mesh, first: base[m] }); }); for (const e of shadows.also || []) if (throws(e)) throwers.push({ mesh: e.mesh, first: -1e9 });
    let tested = 0; all.forEach((line, k) => { tested += line.w ? fromLamp(line, 1 << k, throwers) : fromSun(line, 1 << k, throwers, E); });
    shadows.stats.lines = all.length; shadows.stats.spots = many; shadows.stats.triangles = tested; out.mask = mask; return out;
  }
  function B2(n) { B = new Float64Array(n); D = new Float64Array(n); bin = new Int32Array(n); order = new Int32Array(n); spots = new Int32Array(n); whose = new Int32Array(n); a_ = new Float64Array(n); b_ = new Float64Array(n); d_ = new Float64Array(n); mask = new Uint16Array(n); }

  // The spots in the order of their bins, what is known of each beside each other. deep: the farthest from the light in a bin, sole: the triangle that all in it lie on, or -1.
  function sort(bins) {
    let at = 0; for (let b = 0; b < bins; b++) { const n = ends[b]; starts[b] = at; ends[b] = at; at += n; }
    for (let k = 0; k < many; k++) { const b = bin[k]; if (b < 0) continue; const j = ends[b]++; order[j] = k; a_[j] = A[k]; b_[j] = B[k]; d_[j] = D[k]; if (j === starts[b]) sole[b] = whose[k]; else if (sole[b] !== whose[k]) sole[b] = -1; }
  }

  function fromSun({ x: lx, y: ly, z: lz }, bit, throwers, E) {
    // As the sun sees it: a to one side, b up, and d how far down from it.
    const h = Math.hypot(lx, lz), ax = h > 1e-6 ? lz / h : 1, az = h > 1e-6 ? -lx / h : 0, bx = ly * az, by = lz * ax - lx * az, bz = -ly * ax, a0 = E[0] * ax + E[2] * az, b0 = E[0] * bx + E[1] * by + E[2] * bz;
    // (Near the eye many spots lie close together. The bins are narrow there, and wide far off: x / (c + |x|) of how far they are.)
    let sum = 0, n = 0; for (let k = 0; k < many; k += 61) { sum += 1 / (1e-3 + Math.abs(X[k] * ax + Z[k] * az - a0) + Math.abs(X[k] * bx + Y[k] * by + Z[k] * bz - b0)); n++; } const c = n ? n / sum : 1;
    const bins = Math.max(24, Math.min(BINS, Math.sqrt(many) * 1.2 | 0)), half = bins / 2 - 1e-6; ends.fill(0, 0, bins * bins); deep.fill(-Infinity, 0, bins * bins); let lit = 0, a1 = bins, a2 = -1, b1 = bins, b2 = -1, last = -Infinity;
    for (let k = 0; k < many; k++) {
      if (NX[k] * lx + NY[k] * ly + NZ[k] * lz <= 0) { bin[k] = -1; continue; }
      const a = X[k] * ax + Z[k] * az - a0, b = X[k] * bx + Y[k] * by + Z[k] * bz - b0, d = -(X[k] * lx + Y[k] * ly + Z[k] * lz) - U[k], p = (1 + a / (c + (a < 0 ? -a : a))) * half | 0, q = (1 + b / (c + (b < 0 ? -b : b))) * half | 0, o = q * bins + p;
      A[k] = a; B[k] = b; D[k] = d; bin[k] = o; ends[o]++; if (d > deep[o]) deep[o] = d; if (d > last) last = d; if (p < a1) a1 = p; if (p > a2) a2 = p; if (q < b1) b1 = q; if (q > b2) b2 = q; lit++;
    }
    if (!lit) return 0; sort(bins * bins); let tested = 0;
    for (let k = 0; k <= bins; k++) { const r = k / half - 1, l = 1 - (r < 0 ? -r : r); rim[k] = l < 1e-6 ? (r < 0 ? -1e9 : 1e9) * c : c * r / l; }
    for (const { mesh, first } of throwers) {
      const P = mesh.positions, N = mesh.normals, end = mesh.triangles * 9;
      for (let o = 0, t = 0; o < end; o += 9, t++) {
        const px = P[o], py = P[o + 1], pz = P[o + 2], qx = P[o + 3], qy = P[o + 4], qz = P[o + 5], rx = P[o + 6], ry = P[o + 7], rz = P[o + 8];
        const pa = px * ax + pz * az - a0, qa = qx * ax + qz * az - a0, ra = rx * ax + rz * az - a0, pb = px * bx + py * by + pz * bz - b0, qb = qx * bx + qy * by + qz * bz - b0, rb = rx * bx + ry * by + rz * bz - b0, area = (qa - pa) * (rb - pb) - (qb - pb) * (ra - pa);
        if (area < TINY && area > -TINY) continue;
        let l = pa < qa ? (pa < ra ? pa : ra) : qa < ra ? qa : ra, r = pa > qa ? (pa > ra ? pa : ra) : qa > ra ? qa : ra; const p0 = (1 + l / (c + (l < 0 ? -l : l))) * half | 0, p1 = (1 + r / (c + (r < 0 ? -r : r))) * half | 0; if (p0 > a2 || p1 < a1) continue;
        l = pb < qb ? (pb < rb ? pb : rb) : qb < rb ? qb : rb; r = pb > qb ? (pb > rb ? pb : rb) : qb > rb ? qb : rb; const q0 = (1 + l / (c + (l < 0 ? -l : l))) * half | 0, q1 = (1 + r / (c + (r < 0 ? -r : r))) * half | 0; if (q0 > b2 || q1 < b1) continue;
        const pd = -(px * lx + py * ly + pz * lz), qd = -(qx * lx + qy * ly + qz * lz), rd = -(rx * lx + ry * ly + rz * lz), near = pd < qd ? (pd < rd ? pd : rd) : qd < rd ? qd : rd; if (near >= last) continue;
        const e1 = (rb - pb) / area, f1 = (pa - ra) / area, e2 = (pb - qb) / area, f2 = (qa - pa) / area, g1 = qd - pd, g2 = rd - pd, own = first + faceOf(P, N, t), gx = g1 * e1 + g2 * e2, gy = g1 * f1 + g2 * f2, ex = e1 + e2, ey = f1 + f2; tested++;
        for (let q = q0 < b1 ? b1 : q0, qe = q1 > b2 ? b2 : q1; q <= qe; q++) {
          // (Of a bin's four rims those are asked where the triangle could still be met: most bins that a long thin one lies across it doesn't touch.)
          const y0 = rim[q] - pb, y1 = rim[q + 1] - pb, vy = (f1 > 0 ? y1 : y0) * f1 + LEAN, wy = (f2 > 0 ? y1 : y0) * f2 + LEAN, sy = (ey > 0 ? y0 : y1) * ey - LEAN - 1, dy = (gy > 0 ? y0 : y1) * gy + pd;
          for (let u = p0 < a1 ? a1 : p0, ue = p1 > a2 ? a2 : p1, i = q * bins + u; u <= ue; u++, i++) {
            if (deep[i] <= near || sole[i] === own) continue; const x0 = rim[u] - pa, x1 = rim[u + 1] - pa;
            if ((e1 > 0 ? x1 : x0) * e1 + vy < 0 || (e2 > 0 ? x1 : x0) * e2 + wy < 0 || (ex > 0 ? x0 : x1) * ex + sy > 0 || (gx > 0 ? x0 : x1) * gx + dy >= deep[i]) continue;
            for (let j = starts[i]; j < ends[i]; j++) {
              const x = a_[j] - pa, y = b_[j] - pb, v = x * e1 + y * f1; if (v < -LEAN) continue; const w = x * e2 + y * f2; if (w < -LEAN || v + w > 1 + LEAN || pd + x * gx + y * gy >= d_[j]) continue;
              mask[spots[order[j]]] |= bit; const z = --ends[i]; order[j] = order[z]; a_[j] = a_[z]; b_[j] = b_[z]; d_[j--] = d_[z];
            }
          }
        }
      }
    }
    return tested;
  }

  function fromLamp({ x: lx, y: ly, z: lz, reach }, bit, throwers) {
    // As the lamp sees it: six pictures, one to each side, as on the inside of a die. A, B, D: the way from the lamp to the spot.
    const bins = SIDE * SIDE * 6, half = SIDE / 2 - 1e-6; ends.fill(0, 0, bins); deep.fill(0, 0, bins); let lit = 0, last = 0; const far = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < many; k++) {
      const x = X[k] - lx, y = Y[k] - ly, z = Z[k] - lz, d = Math.sqrt(x * x + y * y + z * z); if (d >= reach || NX[k] * x + NY[k] * y + NZ[k] * z >= 0) { bin[k] = -1; continue; }
      const ex = x < 0 ? -x : x, ey = y < 0 ? -y : y, ez = z < 0 ? -z : z; let s = 0, u = 0, v = 0, w = 1; if (ey >= ex && ey >= ez) { s = y > 0 ? 2 : 3; u = x; v = z; w = ey; } else if (ex >= ez) { s = x > 0 ? 0 : 1; u = z; v = y; w = ex; } else { s = z > 0 ? 4 : 5; u = x; v = y; w = ez; }
      const o = (s * SIDE + ((1 + v / w) * half | 0)) * SIDE + ((1 + u / w) * half | 0); A[k] = x; B[k] = y; D[k] = z; bin[k] = o; ends[o]++; if (w > deep[o]) deep[o] = w; if (w > far[s]) far[s] = w; if (d > last) last = d; lit++;
    }
    if (!lit) return 0; sort(bins); let tested = 0;
    for (const { mesh, first } of throwers) {
      const P = mesh.positions, N = mesh.normals, end = mesh.triangles * 9;
      for (let o = 0, t = 0; o < end; o += 9, t++) {
        const ax = P[o] - lx, ay = P[o + 1] - ly, az = P[o + 2] - lz, bx = P[o + 3] - lx, by = P[o + 4] - ly, bz = P[o + 5] - lz, cx = P[o + 6] - lx, cy = P[o + 7] - ly, cz = P[o + 8] - lz;
        if ((ax > last && bx > last && cx > last) || (ax < -last && bx < -last && cx < -last) || (ay > last && by > last && cy > last) || (ay < -last && by < -last && cy < -last) || (az > last && bz > last && cz > last) || (az < -last && bz < -last && cz < -last)) continue;
        const ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az, nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, along = ax * nx + ay * ny + az * nz; if (along < TINY && along > -TINY) continue;
        const px = fy * az - fz * ay, py = fz * ax - fx * az, pz = fx * ay - fy * ax, qx = ay * ez - az * ey, qy = az * ex - ax * ez, qz = ax * ey - ay * ex, own = first + faceOf(P, N, t); tested++;
        for (let s = 0; s < 6; s++) {
          if (!far[s]) continue; const up = s & 1 ? -1 : 1, wa = up * (s < 2 ? ax : s < 4 ? ay : az), wb = up * (s < 2 ? bx : s < 4 ? by : bz), wc = up * (s < 2 ? cx : s < 4 ? cy : cz), near = wa < wb ? (wa < wc ? wa : wc) : wb < wc ? wb : wc; if (near >= far[s] || (wa <= 0 && wb <= 0 && wc <= 0)) continue;
          const ua = s < 2 ? az : ax, ub = s < 2 ? bz : bx, uc = s < 2 ? cz : cx, va = s < 2 || s > 3 ? ay : az, vb = s < 2 || s > 3 ? by : bz, vc = s < 2 || s > 3 ? cy : cz;
          if ((ua > wa && ub > wb && uc > wc) || (-ua > wa && -ub > wb && -uc > wc) || (va > wa && vb > wb && vc > wc) || (-va > wa && -vb > wb && -vc > wc)) continue;
          let u0 = 0, u1 = SIDE - 1, v0 = 0, v1 = SIDE - 1;
          if (near > 1e-6) { const a = ua / wa, b = ub / wb, c = uc / wc, d = va / wa, e = vb / wb, f = vc / wc, l = Math.min(a, b, c), r = Math.max(a, b, c), g = Math.min(d, e, f), h = Math.max(d, e, f); if (l > -1) u0 = (1 + l) * half | 0; if (r < 1) u1 = (1 + r) * half | 0; if (g > -1) v0 = (1 + g) * half | 0; if (h < 1) v1 = (1 + h) * half | 0; }
          for (let v = v0; v <= v1; v++) for (let u = (s * SIDE + v) * SIDE + u0, ue = (s * SIDE + v) * SIDE + u1; u <= ue; u++) {
            if (deep[u] <= near || sole[u] === own) continue;
            for (let j = starts[u]; j < ends[u]; j++) {
              // (Where the way from the lamp to the spot, (x, y, z), goes through the triangle's face: after `t` of it, and how far along its two sides.)
              const x = a_[j], y = b_[j], z = d_[j], det = x * nx + y * ny + z * nz; if (det === 0) continue; const t = along / det; if (t <= 0 || t >= 1) continue;
              const g = (x * px + y * py + z * pz) / det; if (g < -LEAN) continue; const h = (x * qx + y * qy + z * qz) / det; if (h < -LEAN || g + h > 1 + LEAN || (1 - t) * Math.sqrt(x * x + y * y + z * z) <= U[order[j]]) continue;
              mask[spots[order[j]]] |= bit; const e = --ends[u]; order[j] = order[e]; a_[j] = a_[e]; b_[j] = b_[e]; d_[j--] = d_[e];
            }
          }
        }
      }
    }
    return tested;
  }
  return shadows;
}
// Which face a triangle belongs to: a four-sided one is two triangles in a row, and goes by its first.
const faceOf = (P, N, t) => { if (!(t & 1)) return t; const a = t * 3, o = t * 9; return N[a] === N[a - 3] && N[a + 1] === N[a - 2] && N[a + 2] === N[a - 1] && P[o] === P[o - 9] && P[o + 1] === P[o - 8] && P[o + 2] === P[o - 7] ? t - 1 : t; };
const DEFAULTS = { on: true, sun: true, lamps: 2, soft: 0, dark: 1, also: null }, ONE = new Float64Array(256).fill(1), kept = new Map();
// How much of a light is left when some of its n lines are cut, by which ones are.
function shares(n, dark) {
  const key = n + " " + dark; let list = kept.get(key);
  if (!list) { list = new Float64Array(256); for (let i = 0; i < 256; i++) { let cut = 0; for (let k = 0; k < n; k++) cut += i >> k & 1; list[i] = 1 - dark * cut / n; } if (kept.size > 64) kept.clear(); kept.set(key, list); }
  return list;
}

// -- the same on the graphics card -----------------------------------------------------------------------------------

// All that a triangle keeps a light from is a wedge: the triangle at one end, and from its three edges on away from the light without end. Each
// wedge is drawn onto the picture that says which face each character shows, and each character in it asks for itself, with the very sum
// that `cast` does. (Only the wedge's far sides are drawn: the eye may stand in it.) A character gets one mark for each line that is cut.
const THROWS = [`
layout(location = 0) in vec3 a; layout(location = 1) in vec3 b; layout(location = 2) in vec3 c;
uniform vec3 eye, ahead, right, up; uniform vec3 lens; uniform vec4 line;        // line: the way to the sun (w 0) or where a lamp is (w 1), from the eye
flat out vec3 A, E1, E2;
void main() {
  A = a - eye; E1 = b - a; E2 = c - a; vec3 n = cross(E1, E2), to = line.xyz - A * line.w; float side = dot(n, to);
  vec3 P[3] = vec3[3](A, side < 0. ? c - eye : b - eye, side < 0. ? b - eye : c - eye);
  // (24 corners: the triangle itself, the same far away, and three sides of two triangles.)
  int k = gl_VertexID, i = k, away = 0;
  if (k >= 6) { int e = (k - 6) / 6, m = (k - 6) % 6; i = m == 1 || m == 2 || m == 4 ? e : (e + 1) % 3; away = m == 2 || m > 3 ? 1 : 0; } else if (k >= 3) { i = 5 - k; away = 1; }
  vec3 p = P[i]; float w = 1.; if (away == 1) { p = p * line.w - line.xyz; w = 0.; }
  gl_Position = side == 0. ? vec4(2., 2., 2., 1.) : vec4(dot(p, right) * lens.x, -dot(p, up) * lens.y, 0., dot(p, ahead));
}`, `
flat in vec3 A, E1, E2;
uniform usampler2D faces; uniform vec3 ahead, right, up; uniform vec4 view, line; uniform float reach; uniform int mark;
layout(location = 0) out vec4 cut[4];
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy); uvec4 f = texelFetch(faces, q, 0); vec3 n = uintBitsToFloat(f.xyz); float z = uintBitsToFloat(f.w); if (z == 0.) discard;
  vec2 s = (vec2(q) + .5 - view.yz) / view.x * z; vec3 p = ahead * z + right * s.x - up * s.y * view.w, way = line.xyz - p * line.w;
  if (dot(n, way) <= 0.) discard; float far = length(way); if (line.w > 0. && far >= reach) discard;
  vec3 h = cross(way, E2); float det = dot(E1, h); if (det == 0.) discard; vec3 o = p - A; float u = dot(o, h) / det; if (u < -1e-4) discard;
  vec3 g = cross(o, E1); float v = dot(way, g) / det; if (v < -1e-4 || u + v > 1.0001) discard; float t = dot(E2, g) / det; if (t * far <= z * 2e-3 || (line.w > 0. && t >= 1.)) discard;
  cut[0] = vec4(equal(ivec4(0, 1, 2, 3), ivec4(mark))); cut[1] = vec4(equal(ivec4(4, 5, 6, 7), ivec4(mark))); cut[2] = vec4(equal(ivec4(8, 9, 10, 11), ivec4(mark))); cut[3] = vec4(equal(ivec4(12, 13, 14, 15), ivec4(mark)));
}`];
// For the step that lights characters: how much of light j (0 the sun, 1 the first lamp) gets to the one in hand, whose marks `marks` has read.
const GETS = `
uniform highp sampler2DArray cuts; uniform ivec2 linesOf[33]; uniform float darkness; uniform int sheets; float cutAt[16];
void marks(ivec2 p) { for (int k = 0; k < 4; k++) { vec4 v = k < sheets ? texelFetch(cuts, ivec3(p, k), 0) : vec4(0.); cutAt[k * 4] = v.r; cutAt[k * 4 + 1] = v.g; cutAt[k * 4 + 2] = v.b; cutAt[k * 4 + 3] = v.a; } }
float gets(int j) { ivec2 l = linesOf[j]; if (l.y == 0) return 1.; float n = 0.; for (int k = 0; k < l.y; k++) n += cutAt[l.x + k]; return 1. - darkness * n / float(l.y); }`;
