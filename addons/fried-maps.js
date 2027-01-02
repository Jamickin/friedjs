// fried-maps.js -- optional addon: pictures stuck on fried-mesh's models, for the
// light as much as for the colour.
//
// A wall is two triangles. What makes it a brick wall is a set of pictures, the
// kind that is found ready made for any game: what colour each spot has, which
// way it faces, how rough it is, what light lies on it. This lays them on a
// model, any one of them or all, and the light falls on bricks: which character
// is drawn, how bright, in what ink.
//
//   import { loadMaps } from "./fried-maps.js";
//   const brick = await loadMaps(["brick_color.jpg", "brick_normal.jpg", "brick_roughness.jpg"], { size: 2 });
//   r.render(grid, { camera, meshes: [{ mesh: wall, maps: brick }] }, { look });
//
// A picture is plain data, { width, height, data }, up to four bytes a pixel, as
// a browser's ImageData is: load it, or make it in code and hand it to
// `createMaps`. `size` is how much of the world one picture covers, in the
// model's own units; beyond that it repeats.
//
// fried's models have no coordinates of their own for pictures (an STL file has
// none), so a picture is laid on along the axes: flat on the ground, upright on
// walls, up the slope of a roof. A mesh that has some, in `uv`, is laid by those:
// `readObj` reads them from a file. A thing that moves says how it was made,
// { mesh: moved, rest: mesh, maps }, or it would slide along under its pictures.
//
// What is small or far off is averaged, so a wall in the distance has the wall's
// mean colour and shade and doesn't flicker as one goes by. Where a picture's
// bumps get too small to see they turn into roughness, as they do to the eye.
//
// A model without `maps` is drawn as it always was, and costs nothing more.
// Plain data and arithmetic: runs in Node (`loadMaps` needs a browser, or a
// `read` of your own).

import { mixColor } from "./fried-grid.js";
import { createMesh } from "./fried-mesh.js";

const TINY = 1e-9, KINDS = { color: 3, normal: 3, light: 3, rough: 1, shade: 1 }, NAMES = Object.keys(KINDS);
const power2 = (v, most) => { let p = 1; while (p * 2 <= v && p < most) p *= 2; return p; };

// -- a set of pictures, and that set at half the size, and half of that ------------------------------------------

function check(picture, kind) {
  const { width: w, height: h, data } = picture, per = data ? data.length / (w * h) : 0;
  if (!(w > 0 && h > 0) || !(per === 4 || per === 3 || per === 1)) throw new TypeError(`fried-maps: ${kind} is a picture, { width, height, data }, with 4, 3 or 1 numbers from 0 to 255 for each pixel, and got ${w} x ${h} with ${data ? data.length : "no"} numbers. A file or an address goes through loadMaps.`);
  return per;
}
// The pictures of a set lie woven together, all that is known of a spot side by side: one look-up finds all of it. How each is averaged:
// colours and light by their squares, about as light adds up (a chequerboard seen from afar is brighter than the mean of its two
// numbers); directions as arrows, left as short as they come out: a rough wall far off has arrows every way, and little is left of them.
function weave(set, most) {
  let w = 1, h = 1, n = 0; const at = { color: -1, normal: -1, light: -1, rough: -1, shade: -1 };
  for (const kind of NAMES) if (set[kind]) { check(set[kind], kind); w = Math.max(w, power2(set[kind].width, most)); h = Math.max(h, power2(set[kind].height, most)); at[kind] = n; n += KINDS[kind]; }
  const first = new Float32Array(w * h * n), list = [{ w, h, a: first }];
  for (const kind of NAMES) if (set[kind]) {
    const { width: w0, height: h0, data } = set[kind], per = check(set[kind], kind), many = KINDS[kind], square = kind === "color" || kind === "light";
    for (let y = 0; y < h; y++) {
      const ya = Math.floor(y * h0 / h), yb = Math.max(ya + 1, Math.floor((y + 1) * h0 / h));
      for (let x = 0; x < w; x++) {
        const xa = Math.floor(x * w0 / w), xb = Math.max(xa + 1, Math.floor((x + 1) * w0 / w)), o = (y * w + x) * n + at[kind], share = 1 / ((xb - xa) * (yb - ya));
        for (let v = ya; v < yb; v++) for (let u = xa; u < xb; u++) for (let k = 0, i = (v * w0 + u) * per; k < many; k++) { const c = data[per === 1 ? i : i + k]; first[o + k] += (square ? c * c : kind === "normal" ? c / 127.5 - 1 : c / 255) * share; }
      }
    }
  }
  for (let p = list[0]; p.w > 1 || p.h > 1; p = list[list.length - 1]) {
    const w2 = Math.max(1, p.w >> 1), h2 = Math.max(1, p.h >> 1), b = new Float32Array(w2 * h2 * n), sx = p.w / w2, sy = p.h / h2, row = p.w * n;
    for (let y = 0, o = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const i = y * sy * row + x * sx * n, r = (sx - 1) * n, d = (sy - 1) * row; for (let k = 0; k < n; k++, o++) b[o] = (p.a[i + k] + p.a[i + r + k] + p.a[i + d + k] + p.a[i + d + r + k]) / 4; }
    list.push({ w: w2, h: h2, a: b });
  }
  const mean = list[list.length - 1].a, c = at.color, root = (k) => Math.sqrt(mean[c + k]);
  return { set, w, h, stamps: NAMES.map((k) => (set[k] ? set[k].stamp : undefined)), most, list, n, at, big: Math.max(w, h), mean: c < 0 ? 0 : Math.round(root(0)) << 16 | Math.round(root(1)) << 8 | Math.round(root(2)), bright: c < 0 ? 1 : Math.max(8, Math.sqrt(mean[c] * 0.3 + mean[c + 1] * 0.59 + mean[c + 2] * 0.11)) };
}
// Woven once, and remembered for as long as the pictures are: two walls with bricks of two sizes share them.
const known = new WeakMap();
function woven(maps) {
  const key = maps.color || maps.normal || maps.rough || maps.light || maps.shade; if (typeof key !== "object") check(key, NAMES.find((k) => maps[k])); let list = known.get(key); if (!list) known.set(key, list = []);
  for (let i = 0; i < list.length; i++) { const it = list[i]; if (it.most === maps.most && NAMES.every((k, j) => it.set[k] === (maps[k] || null) && it.stamps[j] === (maps[k] ? maps[k].stamp : undefined))) return it; }
  const it = weave({ color: maps.color || null, normal: maps.normal || null, rough: maps.rough || null, light: maps.light || null, shade: maps.shade || null }, maps.most); if (list.length > 7) list.shift(); list.push(it);
  return it;
}

/**
 * Pictures for a model: what an entry of fried-mesh's `meshes` takes as `maps`. Every setting may be changed at any time.
 *   color     what colour each spot has, in place of the model's own
 *   normal    which way each spot faces (the bluish picture); flip: it was made the other way up ("DX" in its name, not "GL")
 *   rough     how rough each spot is: what is black shines, what is white doesn't
 *   light     light that lies on it, painted: lit windows, a lamp's pool. It adds to the light that falls there
 *   shade     how much light gets there ("AO", "occlusion"): black is a corner that none reaches
 *   size      how much of the world one picture covers, in the model's units; or [across, up]
 *   turn      the pictures turned, in degrees
 *   bump, shine, glow, dim, contrast   how much of each (1; 0 is none): the bumps of `normal`, highlights, `light`, `shade`, and the
 *             light and dark in `color`, which picks the character as light does
 *   tint      a colour that `color` is multiplied by
 *   by        "axes": laid on along x, y and z even where the mesh has coordinates of its own
 *   most      the most pixels a side that are kept of a picture (256: what a character shows is rarely smaller)
 * A picture that was written to needs another `stamp` to be seen.
 * @param {{ color?: any, normal?: any, rough?: any, light?: any, shade?: any, size?: number | number[], turn?: number, bump?: number, shine?: number,
 *   glow?: number, dim?: number, contrast?: number, tint?: number, flip?: boolean, by?: string, most?: number }} [options]
 */
export function createMaps(options = {}) {
  for (const k in options) if (!(k in DEFAULTS)) throw new TypeError(`createMaps: there is no ${k}. The pictures are ${NAMES.join(", ")}; the settings ${Object.keys(DEFAULTS).filter((n) => !NAMES.includes(n)).join(", ")}.`);
  // F, of the face in hand: U and V, the way each runs in the world, one picture long (0, 3); where the eye lies in them (6, 7); U, V
  // and the facing N along what the eye sees ahead, right and up (8 to 16); U and V in the face, a unit long (17 to 22); N (23).
  // G: that before turning. S: a spot. O: what fried-mesh reads back, tone (0), and what it writes, how far off the spot is (1). From 2 on, how much of the sun
  // and of each lamp gets there: all of it, 1, until something that throws shadows says less.
  const F = new Float64Array(26), G = new Float64Array(8), S = new Float64Array(11), O = new Float64Array(39).fill(1);
  let set = null, C = -1, D = -1, L = -1, R = -1, A = -1, bump = 1, down = 1, shine = 1, glow = 1, dim = 1, contrast = 1, tint = 0xffffff, tints = false;
  const maps = { ...DEFAULTS, ...options, out: O, mean: 0, ready, face, shade: options.shade || null, spot, card: { lines: LINES, frame: (e, t, to, at) => { if (!frame(e, t)) return false; to.set(G, at); return true; }, numbers, sheet, get set() { return set; } } };

  // Once a picture: which pictures there are now, and what is wanted of them.
  // (A character shows the mean of a few spots, and that is flatter than each of them: 1.7 gives the bumps back what the mean took.)
  function ready() {
    if (!(maps.color || maps.normal || maps.rough || maps.light || maps.shade)) { set = null; C = D = L = R = A = -1; maps.mean = 0; return false; }
    set = woven(maps); const { at } = set; C = at.color; D = maps.bump ? at.normal : -1; L = maps.glow ? at.light : -1; R = at.rough; A = maps.dim ? at.shade : -1; shine = R >= 0 || D >= 0 ? maps.shine * 1.6 : 0; bump = maps.bump * 1.7; down = maps.flip ? -bump : bump; glow = maps.glow * 1.6 / 65025; dim = +maps.dim; contrast = +maps.contrast; tint = maps.tint; tints = tint !== 0xffffff; maps.mean = set.mean;
    return true;
  }

  // How a picture lies on triangle t of the entry e by coordinates of its own, or as it was made: U, V and where they begin into G, before
  // `turn` and `size`. False where it has neither: then it lies by the way the face looks (`axes`).
  function frame(e, t) {
    const { mesh, rest } = e, P = mesh.positions, o = t * 9; let a0 = 0, b0 = 0, a1 = 0, b1 = 0, a2 = 0, b2 = 0;
    if (maps.by !== "axes" && mesh.uv) { const q = mesh.uv, i = t * 6; a0 = q[i]; b0 = q[i + 1]; a1 = q[i + 2]; b1 = q[i + 3]; a2 = q[i + 4]; b2 = q[i + 5]; }
    else if (rest && rest !== mesh && rest.triangles === mesh.triangles) {
      // (A thing that moves: its pictures are laid on as it was made.)
      const Q = rest.positions, N = rest.normals; axes(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]);
      a0 = X[0] * Q[o] + X[2] * Q[o + 2]; b0 = X[4] * Q[o + 1] + X[5] * Q[o + 2]; a1 = X[0] * Q[o + 3] + X[2] * Q[o + 5]; b1 = X[4] * Q[o + 4] + X[5] * Q[o + 5]; a2 = X[0] * Q[o + 6] + X[2] * Q[o + 8]; b2 = X[4] * Q[o + 7] + X[5] * Q[o + 8];
    } else return false;
    // Solved from the corners: how u and v grow over the face, as an arrow that lies in it.
    const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2], aa = ax * ax + ay * ay + az * az, bb = bx * bx + by * by + bz * bz, ab = ax * bx + ay * by + az * bz, det = aa * bb - ab * ab || TINY;
    let s = ((a1 - a0) * bb - (a2 - a0) * ab) / det, r = ((a2 - a0) * aa - (a1 - a0) * ab) / det; G[0] = ax * s + bx * r; G[1] = ay * s + by * r; G[2] = az * s + bz * r;
    s = ((b1 - b0) * bb - (b2 - b0) * ab) / det; r = ((b2 - b0) * aa - (b1 - b0) * ab) / det; G[4] = ax * s + bx * r; G[5] = ay * s + by * r; G[6] = az * s + bz * r;
    G[3] = a0 - (P[o] * G[0] + P[o + 1] * G[1] + P[o + 2] * G[2]); G[7] = b0 - (P[o] * G[4] + P[o + 1] * G[5] + P[o + 2] * G[6]);
    return true;
  }
  // Which face comes next: triangle t of the entry e, which faces N, seen by E (fried-mesh's list of what a picture is seen with).
  function face(e, t, nx, ny, nz, E) {
    const { size } = maps, across = typeof size === "number" ? size : size[0], high = typeof size === "number" ? size : size[1]; F[23] = nx; F[24] = ny; F[25] = nz;
    if (!frame(e, t)) { axes(nx, ny, nz); G[0] = X[0]; G[1] = G[3] = G[4] = G[7] = 0; G[2] = X[2]; G[5] = X[4]; G[6] = X[5]; }
    let ux = G[0], uy = G[1], uz = G[2], u0 = G[3], vx = G[4], vy = G[5], vz = G[6], v0 = G[7];
    if (maps.turn) { const a = maps.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = ux, y = uy, z = uz, q = u0; ux = c * x + s * vx; uy = c * y + s * vy; uz = c * z + s * vz; u0 = c * q + s * v0; vx = c * vx - s * x; vy = c * vy - s * y; vz = c * vz - s * z; v0 = c * v0 - s * q; }
    ux /= across; uy /= across; uz /= across; u0 /= across; vx /= high; vy /= high; vz /= high; v0 /= high;
    F[6] = u0 + ux * E[0] + uy * E[1] + uz * E[2]; F[7] = v0 + vx * E[0] + vy * E[1] + vz * E[2];
    F[8] = ux * E[3] + uy * E[4] + uz * E[5]; F[9] = ux * E[6] + uy * E[7] + uz * E[8]; F[10] = ux * E[9] + uy * E[10] + uz * E[11];
    F[11] = vx * E[3] + vy * E[4] + vz * E[5]; F[12] = vx * E[6] + vy * E[7] + vz * E[8]; F[13] = vx * E[9] + vy * E[10] + vz * E[11];
    F[14] = nx * E[3] + ny * E[4] + nz * E[5]; F[15] = nx * E[6] + ny * E[7] + nz * E[8]; F[16] = nx * E[9] + ny * E[10] + nz * E[11];
    if (D >= 0) {
      // (U and V as they lie in the face: what the picture's red and green push along.)
      let d = ux * nx + uy * ny + uz * nz; ux -= d * nx; uy -= d * ny; uz -= d * nz; d = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; F[17] = ux / d; F[18] = uy / d; F[19] = uz / d;
      d = vx * nx + vy * ny + vz * nz; vx -= d * nx; vy -= d * ny; vz -= d * nz; d = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1; F[20] = vx / d; F[21] = vy / d; F[22] = vz / d;
    }
  }

  // The spot that character (cx, cy) shows on that face, O[1] off, lit as fried-mesh lights it: its tone into O[0], its light into `light`,
  // and its colour (`own` where no picture says) is the answer.
  function spot(cx, cy, E, amb, sun, power, lights, fade, own, steps, light) {
    const z = O[1], f = E[12], sx = (cx + 0.5 - E[13]) / f, sy = (E[14] - cy - 0.5) * E[15] / f, ur = F[8] + F[9] * sx + F[10] * sy, vr = F[11] + F[12] * sx + F[13] * sy, u = F[6] + ur * z, v = F[7] + vr * z;
    // How far it is to the spots that the next characters show, to the right and down: along the face, which runs on to where those look.
    const nr = F[14] + F[15] * sx + F[16] * sy, k = z / f, turned = nr > TINY || nr < -TINY, zx = turned ? -F[15] / nr : 0, zy = turned ? F[16] / nr : 0, k2 = k * E[15];
    const ax = (F[9] + ur * zx) * k, ay = (F[12] + vr * zx) * k, bx = (ur * zy - F[10]) * k2, by = (vr * zy - F[13]) * k2, la = ax * ax + ay * ay, lb = bx * bx + by * by, wider = la > lb;
    // Of a picture as fine as that is across, as many spots as it is longer: at most three.
    const long = Math.sqrt(wider ? la : lb), ratio = long / (Math.sqrt(wider ? lb : la) + TINY), many = ratio < 1.5 ? 1 : ratio < 2.5 ? 2 : 3, px = long / many * set.big, du = wider ? ax : bx, dv = wider ? ay : by, n = set.n;
    let level = 0; if (px > 1.42) { level = px < 2.83 ? 1 : px < 5.66 ? 2 : Math.round(Math.log2(px)); if (level >= set.list.length) level = set.list.length - 1; }
    const { w, h, a } = set.list[level]; for (let j = 0; j < n; j++) S[j] = 0;
    for (let s = 0; s < many; s++) {
      const t = many === 1 ? 0 : (s + 0.5) / many - 0.5, x = (u + du * t) * w - 0.5, y = -(v + dv * t) * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, xa = x0 & w - 1, xb = x0 + 1 & w - 1, ya = (y0 & h - 1) * w, yb = (y0 + 1 & h - 1) * w;
      const p = (ya + xa) * n, q = (ya + xb) * n, r = (yb + xa) * n, c = (yb + xb) * n, wp = (1 - fx) * (1 - fy) / many, wq = fx * (1 - fy) / many, wr = (1 - fx) * fy / many, wc = fx * fy / many;
      for (let j = 0; j < n; j++) S[j] += a[p + j] * wp + a[q + j] * wq + a[r + j] * wr + a[c + j] * wc;
    }
    let nx = F[23], ny = F[24], nz = F[25], rough = R < 0 ? 0.6 : S[R], open = 1;
    if (D >= 0) {
      const p = S[D], q = S[D + 1], c = S[D + 2], i = p * bump, j = q * down, straight = Math.sqrt(p * p + q * q + c * c), x = F[17] * i + F[20] * j + nx * c, y = F[18] * i + F[21] * j + ny * c, e = F[19] * i + F[22] * j + nz * c, l = Math.sqrt(x * x + y * y + e * e) || 1; nx = x / l; ny = y / l; nz = e / l;
      // (A slope sees less of the world than the top does, whichever way the light comes: without this a wall lit from the front is flat.)
      open = 0.45 + 0.55 * c / l;
      // (Where the arrows within one character point every way, it is rough to the eye, however smooth each bit of it is.)
      if (straight < 1) { rough += (1 - straight) * 1.5; if (rough > 1) rough = 1; }
    }
    // The way from the eye to the spot, needed for highlights and lamps.
    O[35] = R < 0 ? -1 : 1 - rough; O[36] = nx; O[37] = ny; O[38] = nz; const gloss = 1 - rough, shines = shine > 0 && gloss > 0.05, sees = lights.length > 0; let dx = 0, dy = 0, dz = 0, x = 0, y = 0, q = 0, strong = 0, sharp = 0;
    if (shines || sees) { dx = E[3] + E[6] * sx + E[9] * sy; dy = E[4] + E[7] * sx + E[10] * sy; dz = E[5] + E[8] * sx + E[11] * sy; x = E[0] + dx * z; y = E[1] + dy * z; q = E[2] + dz * z; const l = 1 / Math.sqrt(1 + sx * sx + sy * sy); dx *= l; dy *= l; dz *= l; }
    if (shines) { strong = shine * gloss * gloss; sharp = 1 + gloss * 7; }
    // (The light from all round comes a little more from above: bumps show in the shade too, and the whole face stays as bright as it was.)
    const sky = (1 + 0.7 * (ny - F[24])) * open; let r = amb[0] * sky, g = amb[1] * sky, b = amb[2] * sky, hr = 0, hg = 0, hb = 0; const way = sun.dir, s = -(nx * way[0] + ny * way[1] + nz * way[2]) * power * O[2] * open;
    if (s > 0) { r += sun.col[0] * s; g += sun.col[1] * s; b += sun.col[2] * s; if (shines) { const c = strong * power * O[2] * glance(-way[0] - dx, -way[1] - dy, -way[2] - dz, nx, ny, nz, sharp); hr = sun.col[0] * c; hg = sun.col[1] * c; hb = sun.col[2] * c; } }
    for (let j = 0; j < lights.length; j++) {
      const one = lights[j], vx = one.p[0] - x, vy = one.p[1] - y, vz = one.p[2] - q, d = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, c = (nx * vx + ny * vy + nz * vz) / d; if (c <= 0) continue;
      const e = d / one.r, far = one.power / (1 + e * e * 4) * (j < 32 ? O[3 + j] : 1), t = far * c; r += one.col[0] * t; g += one.col[1] * t; b += one.col[2] * t;
      if (shines) { const t2 = strong * far * glance(vx / d - dx, vy / d - dy, vz / d - dz, nx, ny, nz, sharp); hr += one.col[0] * t2; hg += one.col[1] * t2; hb += one.col[2] * t2; }
    }
    if (A >= 0) { const m = 1 - dim + dim * S[A]; r *= m; g *= m; b *= m; hr *= m; hg *= m; hb *= m; }
    if (L >= 0) { r += S[L] * glow; g += S[L + 1] * glow; b += S[L + 2] * glow; }
    // How bright the spot's own colour is beside the picture's mean is light and dark too: it picks the character as light does.
    let lum = r * 0.3 + g * 0.59 + b * 0.11, c = own; const high = (hr * 0.3 + hg * 0.59 + hb * 0.11) * fade;
    if (C >= 0) {
      const cr = S[C], cg = S[C + 1], cb = S[C + 2]; if (contrast !== 0) lum *= Math.max(0.1, 1 + (Math.sqrt(cr * 0.3 + cg * 0.59 + cb * 0.11) / set.bright - 1) * contrast);
      c = !tints ? (Math.sqrt(cr) | 0) << 16 | (Math.sqrt(cg) | 0) << 8 | Math.sqrt(cb) | 0 : (Math.sqrt(cr) * (tint >> 16 & 255) / 255 | 0) << 16 | (Math.sqrt(cg) * (tint >> 8 & 255) / 255 | 0) << 8 | (Math.sqrt(cb) * (tint & 255) / 255 | 0);
    }
    lum = lum * fade + high; const tone = lum <= 0 ? 0 : 1 - Math.exp(-lum * 1.85); O[0] = steps > 0 ? Math.round(tone * steps) / steps : tone;
    light[0] = (r + hr) * fade; light[1] = (g + hg) * fade; light[2] = (b + hb) * fade;
    // (A highlight has the light's colour, not the thing's.)
    return high > 0.02 ? mixColor(c, 0xffffff, high > 0.85 ? 0.85 : high) : c;
  }

  // For fried-card, which has the graphics card do the same: the settings as its LINES read them, five points of four; and one size of the
  // woven pictures as three sheets of four numbers a point: colour and roughness, facing and shade, light.
  function numbers(to, o, layer) {
    const { size, turn } = maps, { w, h, list } = set, wide = typeof size === "number" ? size : size[0], high = typeof size === "number" ? size : size[1], a = (turn || 0) * Math.PI / 180;
    to.set([w, h, list.length, layer, (C >= 0 ? 1 : 0) | (D >= 0 ? 2 : 0) | (L >= 0 ? 4 : 0) | (R >= 0 ? 8 : 0) | (A >= 0 ? 16 : 0), bump, down, shine, glow, dim, contrast, set.bright, wide, high, Math.cos(a), Math.sin(a), (tint >> 16 & 255) / 255, (tint >> 8 & 255) / 255, (tint & 255) / 255, 0], o);
  }
  function sheet(level, k) {
    const { list, n, at } = set, { w, h, a } = list[level], out = new Float32Array(w * h * 4), from = [at.color, at.normal, at.light][k], last = [at.rough, at.shade, -1][k];
    for (let i = 0; i < w * h; i++) { if (from >= 0) for (let c = 0; c < 3; c++) out[i * 4 + c] = a[i * n + from + c]; if (last >= 0) out[i * 4 + 3] = a[i * n + last]; }
    return out;
  }
  return maps;
}
const DEFAULTS = { color: null, normal: null, rough: null, light: null, shade: null, size: 1, turn: 0, bump: 1, shine: 1, glow: 1, dim: 1, contrast: 1, tint: 0xffffff, flip: false, by: "", most: 256 };
// How light glances off toward the eye: how near the spot faces to halfway between the two, (hx, hy, hz), to the power of 2 to the `sharp`.
// (By squaring, and between two of those in proportion: a real power takes as long as all the rest of a spot.)
function glance(hx, hy, hz, nx, ny, nz, sharp) {
  let c = (nx * hx + ny * hy + nz * hz) / Math.sqrt(hx * hx + hy * hy + hz * hz + TINY); if (c < 0.1) return 0;
  let k = sharp; for (; k >= 1; k--) c *= c;
  return c + (c * c - c) * k;
}
// How a picture is laid on a face that has no coordinates of its own: u along (X0, 0, X2), v along (0, X4, X5).
const X = new Float64Array(6);
function axes(nx, ny, nz) {
  const level = Math.abs(ny); X.fill(0);
  if (level > 0.93) { X[0] = 1; X[5] = -1; return; }                             // the ground: north is up
  if (Math.abs(nx) > Math.abs(nz)) X[2] = nx > 0 ? -1 : 1; else X[0] = nz > 0 ? 1 : -1;
  X[4] = level > 0.4 ? 1.4 : 1;                                                  // a wall, or a roof: up its slope, about as long as that is
}

// -- the same on the graphics card -----------------------------------------------------------------------------------

// `spot` in the card's own language, for fried-card's step that lights characters. mapPictures: the woven pictures, three sheets to a set, in
// the size their name says or the ones below it. mapList: the settings, five points to a set. mapFrames: how a picture lies on a triangle that
// has its own coordinates. The two have to say the same: tests/helpers/card-compare.mjs draws both ways and compares.
const LINES = `
uniform highp sampler2DArray mapPictures; uniform sampler2D mapList, mapFrames; uniform int mapSide;
float glance(vec3 h, vec3 n, float sharp) { float c = dot(n, h) / sqrt(dot(h, h) + 1e-9); if (c < .1) return 0.; for (int k = 0; k < 9 && sharp >= 1.; k++) { c *= c; sharp -= 1.; } return c + (c * c - c) * sharp; }
float mapped(int m, uint tri, vec3 N, float z, vec3 at, ivec2 p, inout vec3 colour, out vec3 light) {
  vec4 A = texelFetch(mapList, ivec2(0, m), 0), B = texelFetch(mapList, ivec2(1, m), 0), C = texelFetch(mapList, ivec2(2, m), 0), D = texelFetch(mapList, ivec2(3, m), 0), T = texelFetch(mapList, ivec2(4, m), 0); int has = int(B.x);
  vec3 U = vec3(0.), V = vec3(0.); float u0 = 0., v0 = 0.;
  if ((tri & 0x40000000u) != 0u) { int f = int(tri & 0x3fffffffu); vec4 a = texelFetch(mapFrames, ivec2(f % 512 * 2, f / 512), 0), b = texelFetch(mapFrames, ivec2(f % 512 * 2 + 1, f / 512), 0); U = a.xyz; u0 = a.w; V = b.xyz; v0 = b.w; }
  else if (abs(N.y) > .93) { U.x = 1.; V.z = -1.; }
  else { if (abs(N.x) > abs(N.z)) U.z = N.x > 0. ? -1. : 1.; else U.x = N.z > 0. ? 1. : -1.; V.y = abs(N.y) > .4 ? 1.4 : 1.; }
  { vec4 a = vec4(U, u0), b = vec4(V, v0); a = (D.z * vec4(U, u0) + D.w * vec4(V, v0)) / D.x; b = (D.z * vec4(V, v0) - D.w * vec4(U, u0)) / D.y; U = a.xyz; u0 = a.w; V = b.xyz; v0 = b.w; }
  vec2 s = (vec2(p) + .5 - view.yz) / view.x * vec2(1., -view.w); vec3 d = ahead + right * s.x + up * s.y; float ur = dot(U, d), vr = dot(V, d), u = u0 + dot(U, eye) + ur * z, v = v0 + dot(V, eye) + vr * z;
  float nr = dot(N, d), k = z / view.x * float(step_), k2 = k * view.w; bool turned = abs(nr) > 1e-9; float zx = turned ? -dot(N, right) / nr : 0., zy = turned ? dot(N, up) / nr : 0.;
  vec2 a = vec2(dot(U, right) + ur * zx, dot(V, right) + vr * zx) * k, b = vec2(ur * zy - dot(U, up), vr * zy - dot(V, up)) * k2; float la = dot(a, a), lb = dot(b, b); bool wider = la > lb;
  float longer = sqrt(wider ? la : lb), ratio = longer / (sqrt(wider ? lb : la) + 1e-9); int many = ratio < 1.5 ? 1 : ratio < 2.5 ? 2 : 3; float px = longer / float(many) * max(A.x, A.y); vec2 way = wider ? a : b;
  int level = px > 1.42 ? (px < 2.83 ? 1 : px < 5.66 ? 2 : int(floor(log2(px) + .5))) : 0; level = min(level, int(A.z) - 1); ivec2 size = max(ivec2(1), ivec2(A.xy) >> level); int lod = level, side = mapSide; for (int j = 0; j < 12 && side > int(max(A.x, A.y)); j++) { side /= 2; lod++; }
  vec4 S0 = vec4(0.), S1 = vec4(0.), S2 = vec4(0.); int layer = int(A.w);
  for (int j = 0; j < many; j++) {
    float t = many == 1 ? 0. : (float(j) + .5) / float(many) - .5; vec2 q = vec2(fract(u + way.x * t), fract(-(v + way.y * t))) * vec2(size) - .5, o = floor(q), f = q - o; ivec2 q0 = ivec2(o) & (size - 1), q1 = (ivec2(o) + 1) & (size - 1);
    vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y) / float(many);
    for (int c = 0; c < 4; c++) { ivec2 e = ivec2((c & 1) == 0 ? q0.x : q1.x, c < 2 ? q0.y : q1.y); if ((has & 9) != 0) S0 += texelFetch(mapPictures, ivec3(e, layer), lod) * w[c]; if ((has & 18) != 0) S1 += texelFetch(mapPictures, ivec3(e, layer + 1), lod) * w[c]; if ((has & 4) != 0) S2 += texelFetch(mapPictures, ivec3(e, layer + 2), lod) * w[c]; }
  }
  vec3 n = N; float rough = (has & 8) != 0 ? S0.a : .6, open = 1.;
  if ((has & 2) != 0) {
    vec3 tu = U - N * dot(U, N), tv = V - N * dot(V, N); float straight = length(S1.xyz); n = tu / max(length(tu), 1e-12) * S1.x * B.y + tv / max(length(tv), 1e-12) * S1.y * B.z + N * S1.z; float l = length(n); n /= l == 0. ? 1. : l; open = .45 + .55 * S1.z / (l == 0. ? 1. : l);
    if (straight < 1.) rough = min(1., rough + (1. - straight) * 1.5);
  }
  bent = n; glossy = (has & 8) != 0 ? 1. - rough : -1.; shiny = min(1., B.w / 1.6); float gloss = 1. - rough, strong = B.w > 0. && gloss > .05 ? B.w * gloss * gloss : 0., sharp = 1. + gloss * 7.; vec3 e = normalize(d), sum = shade * (1. + .7 * (n.y - N.y)) * open, high = vec3(0.);
  float c = -dot(n, sun) * open * gets(0); if (c > 0.) { sum += sunlight * c; if (strong > 0.) high = sunlight * open * gets(0) * strong * glance(-sun - e, n, sharp); }
  for (int j = 0; j < lit_; j++) { vec3 g = lamps[j * 2].xyz - at; float l = max(1e-6, length(g)), t = dot(n, g) / l, r = l / lamps[j * 2 + 1].w; if (t <= 0.) continue; vec3 far = lamps[j * 2 + 1].rgb * (lamps[j * 2].w / (1. + r * r * 4.) * gets(j + 1)); sum += far * t; if (strong > 0.) high += far * strong * glance(g / l - e, n, sharp); }
  if ((has & 16) != 0) { float t = 1. - C.y + C.y * S1.a; sum *= t; high *= t; }
  if ((has & 4) != 0) sum += S2.rgb * C.x;
  float lum = dot(sum, vec3(.3, .59, .11)), shine = dot(high, vec3(.3, .59, .11)) * fade;
  if ((has & 1) != 0) { if (C.z != 0.) lum *= max(.1, 1. + (sqrt(dot(S0.rgb, vec3(.3, .59, .11))) / C.w - 1.) * C.z); colour = floor(sqrt(S0.rgb) * T.rgb + 1e-3); }
  lum = lum * fade + shine; float tone = lum <= 0. ? 0. : 1. - exp(-lum * 1.85); if (shades > 0.) tone = floor(tone * shades + .5) / shades;
  light = (sum + high) * fade; if (shine > .02) colour = vec3(mixed(ivec3(colour), ivec3(255), min(.85, shine)));
  return tone;
}`;

// -- where pictures come from --------------------------------------------------------------------------------------

/**
 * The normal picture of a height picture, for whoever has only that or makes one in code: white stands highest. deep: how high that is,
 * as a part of the picture's width. It runs on over the edges, as the pictures do.
 * @param {{ width: number, height: number, data: ArrayLike<number> }} heights
 * @param {{ deep?: number }} [options]
 */
export function normalFrom(heights, { deep = 0.03 } = {}) {
  const per = check(heights, "a height picture"), { width: w, height: h, data } = heights, out = new Uint8ClampedArray(w * h * 4), k = deep * w / 510, at = (x, y) => data[((y + h) % h * w + (x + w) % w) * per];
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const a = (at(x - 1, y) - at(x + 1, y)) * k, b = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.sqrt(a * a + b * b + 1); out[o] = (a / l + 1) * 127.5; out[o + 1] = (b / l + 1) * 127.5; out[o + 2] = (1 / l + 1) * 127.5; out[o + 3] = 255;
  }
  return { width: w, height: h, data: out };
}

// What the names of downloaded pictures say. The last word of a name that says anything counts (Metal_Color is a colour), and of two the longer. packed: three in one, red shade, green rough (Poly Haven's "arm", others' "orm").
const SAYS = [["skip", /(^|[^a-z])(preview|thumb|thumbnail|render|sphere)([^a-z]|$)/], ["packed", /(^|[^a-z])(arm|orm|aorm)([^a-z]|$)|occlusionroughness/], ["flipped", /(nor|norm|normal|nrm)s?[^a-z]?(dx|directx)([^a-z]|$)/], ["normal", /normal|(^|[^a-z])(nor|norm|nrm|nml)([^a-z]|$)/], ["rough", /rough|(^|[^a-z])(rgh)([^a-z]|$)/], ["gloss", /gloss|smoothness/], ["shade", /occlusion|(^|[^a-z])ao([^a-z]|$)/], ["light", /light|emissi|glow/], ["height", /height|displace|bump|(^|[^a-z])(disp|depth)([^a-z]|$)/], ["skip", /metal|opacity|alpha|specular|(^|[^a-z])(spec|mask)([^a-z]|$)/], ["color", /colou?r|albedo|diffuse|(^|[^a-z])(col|diff|base|alb)([^a-z]|$)/]];
/** What a picture is by its name: "color", "normal", "flipped" (a normal picture made the other way up), "rough", "gloss", "shade", "light", "height", "packed", "skip" (one that has no use here), or "" where the name doesn't say. */
export function kindOf(name) {
  const text = String(name).replace(/[?#].*$/, "").replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]+$/i, "").replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase(); let kind = "", end = 0;
  for (const word of [text, text.replace(/_/g, "")]) { for (const [k, says] of SAYS) for (const m of word.matchAll(new RegExp(says, "g"))) if (m.index + m[0].replace(/[^a-z]$/, "").length > end) { end = m.index + m[0].replace(/[^a-z]$/, "").length; kind = /** @type {string} */ (k); } if (kind) break; }
  return kind;
}

/**
 * Pictures from files or addresses, ready to be laid on: `await loadMaps(["wall_color.jpg", "wall_normal.jpg"], { size: 2 })`. A list is sorted
 * by its names, as they come from wherever they were downloaded ("Bricks_NormalGL.jpg", "wood_rough_1k.png", "stone_arm.jpg"); or say which
 * is which: { color, normal, rough, light, shade }. Each may be an address, a File (from an <input> or dropped on the page: it stays on the
 * device), a Blob, an image, a canvas, or a picture as plain data. Large ones are made smaller on the way in.
 * options: as createMaps; and read(source, most): how to get a picture out of a source, for where there is no browser.
 * @param {any} sources
 * @param {any} [options]
 */
export async function loadMaps(sources, { read = readPicture, ...options } = {}) {
  const most = options.most || DEFAULTS.most, want = {}, set = {}, unknown = [];
  if (sources && typeof sources === "object" && !(Symbol.iterator in sources) && !("size" in sources)) for (const k in sources) { if (!sources[k]) continue; if (!(k in KINDS) && !["flipped", "gloss", "height", "packed"].includes(k)) throw new TypeError(`loadMaps: there is no ${k}. The pictures are ${NAMES.join(", ")}, and flipped, gloss, height and packed for what some sets have instead.`); want[k] = sources[k]; }
  else for (const s of typeof sources === "string" || "size" in Object(sources) ? [sources] : sources) { const name = typeof s === "string" ? s : s.name || "", kind = kindOf(name); if (kind === "skip") continue; if (!kind) unknown.push(s); else if (!want[kind]) want[kind] = s; }
  // (One whose name says nothing is most likely the colour.)
  if (unknown.length && !want.color) want.color = unknown[0];
  if (want.normal) delete want.flipped;
  const kinds = Object.keys(want); if (!kinds.length) throw new Error("loadMaps: none of these is a picture to lay on. A name says what it is: wall_color.jpg, wall_normal.jpg, wall_rough.jpg, wall_light.jpg, wall_ao.jpg.");
  const all = await Promise.all(kinds.map(async (k) => { const s = want[k], picture = s.data && s.width ? s : await read(s, most); check(picture, k); return picture; }));
  const one = (p, channel, turned = false) => { const per = check(p, "a picture"), n = p.width * p.height, data = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) { const v = p.data[i * per + (per === 1 ? 0 : channel)]; data[i] = turned ? 255 - v : v; } return { width: p.width, height: p.height, data }; };
  kinds.forEach((k, i) => { const p = all[i]; if (k in KINDS) set[k] = p; else if (k === "flipped") { set.normal = p; set.flip = true; } else if (k === "gloss") set.rough ||= one(p, 0, true); else if (k === "packed") { set.shade ||= one(p, 0); set.rough ||= one(p, 1); } });
  if (want.height && !set.normal) set.normal = normalFrom(all[kinds.indexOf("height")]);
  return createMaps({ ...set, ...options });
}
async function readPicture(source, most) {
  let image = source;
  if (typeof source === "string" || source instanceof URL) {
    let answer; try { answer = await fetch(source); } catch { throw new Error(`loadMaps: ${source} can't be reached. A picture on another site has to be allowed by that site (CORS): keep a copy beside the page.`); }
    if (!answer.ok) throw new Error(`loadMaps: ${source} isn't there (${answer.status}).`); image = await answer.blob();
  }
  if (typeof Blob !== "undefined" && image instanceof Blob) { try { image = await createImageBitmap(image, { colorSpaceConversion: "none", premultiplyAlpha: "none" }); } catch { throw new Error(`loadMaps: ${typeof source === "string" ? source : source.name || "a file"} isn't a picture this browser can read (jpg, png, webp).`); } }
  // (Halved until it is near: a browser that shrinks a large picture in one go leaves out most of it, and what is left flickers.)
  const side = (v) => Math.max(1, Math.round(v * Math.min(1, most / Math.max(image.width, image.height)))), w = side(image.width), h = side(image.height); let from = image, a = image.width, b = image.height;
  for (;;) {
    const c = document.createElement("canvas"); c.width = a = Math.max(w, Math.ceil(a / 2)); c.height = b = Math.max(h, Math.ceil(b / 2)); if (image.width <= most && image.height <= most) { c.width = a = w; c.height = b = h; }
    const x = c.getContext("2d", { willReadFrequently: a === w && b === h }); x.imageSmoothingQuality = "high"; x.drawImage(from, 0, 0, a, b); from = c;
    if (a === w && b === h) { if (image.close) image.close(); return x.getImageData(0, 0, w, h); }
  }
}

/**
 * Models from an OBJ file with where their corners lie in their pictures: a list of { name, mesh }, one for each material it names
 * (`usemtl`), so that each can have maps of its own: `readObj(text).map(({ name, mesh }) => ({ mesh, maps: maps[name] }))`.
 * up: "y" (most) or "z" (from CAD), turned as fried-mesh's readStl does.
 * @param {string} text
 * @param {{ up?: "y" | "z" }} [options]
 */
export function readObj(text, { up = "y" } = {}) {
  const at = [], uv = [], parts = new Map(); let part = null, name = "";
  for (const line of String(text).replace(/\\\r?\n/g, " ").split("\n")) {
    const w = line.trim().split(/\s+/), a = Number(w[1]), b = Number(w[2]), c = Number(w[3]);
    if (w[0] === "v") { if (up === "z") at.push(a, c, -b); else at.push(a, b, c); } else if (w[0] === "vt") uv.push(a, w[2] === undefined ? 0 : b);
    else if (w[0] === "usemtl") { name = w.slice(1).join(" "); part = null; }
    else if (w[0] === "f") {
      if (!part && !(part = parts.get(name))) parts.set(name, part = { P: [], T: [], laid: true });
      // (A number below 0 counts back from the last one so far. A face of more corners is cut into triangles from its first.)
      const all = w.slice(1).filter((s) => s[0] !== "#").map((s) => s.split("/").map((v, k) => { const n = parseInt(v, 10); return n < 0 ? n + (k ? uv.length / 2 : at.length / 3) : n - 1; }));
      for (let k = 2; k < all.length; k++) for (const i of [0, k - 1, k]) { const [p, t] = all[i]; if (!(p >= 0 && p * 3 < at.length)) throw new Error(`readObj: a face names corner ${p + 1}, and there are ${at.length / 3}.`); part.P.push(at[p * 3], at[p * 3 + 1], at[p * 3 + 2]); if (t >= 0 && t * 2 < uv.length) part.T.push(uv[t * 2], uv[t * 2 + 1]); else { part.T.push(0, 0); part.laid = false; } }
    }
  }
  if (!parts.size) throw new Error("readObj: there are no faces in this. An OBJ file is text, with lines that begin with v, vt and f.");
  return [...parts].map(([name, { P, T, laid }]) => ({ name, mesh: createMesh(P, { name, uv: laid ? Float32Array.from(T) : null }) }));
}
