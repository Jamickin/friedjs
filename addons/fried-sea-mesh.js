// fried-sea-mesh.js -- optional addon: draws a fried-sea, as models for fried-mesh and fried-card.
//
// A cloth of triangles round the eye: small ones near it, twice as large at
// every ring further out, and flat to the horizon behind that. Their corners
// are asked of the sea itself, so what a ship floats on is what is seen. The
// corners stay where they are in the world as the eye goes by, or the whole
// sea would creep along with it. Only what the eye can see is worked out.
//
//   import { createSeaMesh } from "./fried-sea-mesh.js";
//   const cloth = createSeaMesh(sea, { colors: [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam: 0xe9fbff });
//   // each picture, before it is drawn:
//   cloth.draw(camera, { cols: grid.cols, rows: grid.rows, aspect });
//   renderer.render(grid, { camera, meshes: [...cloth.meshes, ...ships], ...sceneLight(hour) }, { look, backing });
//
// It draws in characters as coarse as the grid's; how the light falls on it is
// the scene's: `sun` and `ambient` (fried-light's sceneLight), fried-reflections
// (`reflect` and `ripple`), and a look.

import { createCamera } from "./fried-march.js";

const PART = 4;
// Twice the room in a model.
function more(f) { const { mesh } = f.entry, P = f.P, N = f.N; f.room *= 2; mesh.positions = f.P = new Float32Array(9 * f.room); mesh.normals = f.N = new Float32Array(3 * f.room); f.P.set(P); f.N.set(N); }
// One triangle, its corners in the order that makes it face up; (sx, sz) is how it slopes, for the light.
function tri(f, ax, ay, az, bx, by, bz, cx, cy, cz, sx, sz) {
  if (f.n === f.room) more(f); const P = f.P, N = f.N, k = f.n * 3, o = f.n * 9, l = 1 / Math.sqrt(1 + sx * sx + sz * sz); f.n++;
  P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz; N[k] = -sx * l; N[k + 1] = l; N[k + 2] = -sz * l;
}
// The squares of one ring that are to be drawn, two triangles each, into the model whose height they have.
function fill(fills, bands, { Y, white, seen }, wide, x0, z0, s, step, base, relief, gone) {
  const w = wide + 1, by = step / 3, top = bands - 1, each = relief / s;
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) {
    if (seen[j * wide + i] === 0) continue; const a = j * w + i, c = a + w, x = (x0 + i) * s, X = (x0 + i + 1) * s, z = (z0 + j) * s, Z = (z0 + j + 1) * s; if (gone && gone((x + X) / 2, (z + Z) / 2)) continue;
    // (Cut across one way and the other in turn, or all of it would have a grain.)
    const A = Y[a], B = Y[a + 1], C = Y[c], D = Y[c + 1], turned = ((x0 + i + z0 + j) & 1) === 1; let k = bands, m = bands;
    if (white === null || white[a] === 0) { k = Math.floor((A + C + (turned ? B : D)) * by + base); m = Math.floor((B + D + (turned ? C : A)) * by + base); k = k < 0 ? 0 : k > top ? top : k; m = m < 0 ? 0 : m > top ? top : m; }
    const f = fills[k], g = fills[m], n = (B - A) * each, e = (D - B) * each, u = (C - A) * each, v = (D - C) * each;
    if (turned) { tri(f, x, A, z, x, C, Z, X, B, z, n, u); tri(g, X, B, z, x, C, Z, X, D, Z, v, e); } else { tri(f, x, A, z, x, C, Z, X, D, Z, v, u); tri(g, x, A, z, X, D, Z, X, B, z, n, e); }
  }
}

/**
 * A cloth for one eye. `colors`: from the troughs to the crests. `foam`: the colour of what is white, null for none.
 * `cells`: how fine, as the number of triangles' sides from the eye to the end of each ring: 12 as it comes, 16 to 24 for a large screen of small characters.
 * `near`: how long those sides are close by, metres (1). `far`: up to where there are waves at most (1000). `span`: metres from the first colour to the last (as high as the sea goes).
 * `relief`: how much steeper than they are the waves take the light (2; 1 is as they are): a real sea shows its waves by what it mirrors, and characters can't show that much.
 * `skip(x, z)`: true where no water is to be drawn: inside a hull. `id`: as a model's. Everything else (`reflect`, `ripple`, `ramp`, `shadow`) is handed on to its models.
 * @param {any} sea
 * @param {{ colors?: readonly number[], foam?: number | null, cells?: number, near?: number, far?: number, span?: number | null, relief?: number, skip?: ((x: number, z: number) => boolean) | null, id?: number | string, [own: string]: any }} [options]
 */
export function createSeaMesh(sea, { colors = [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam = 0xe9fbff, cells = 12, near = 1, far = 1000, span = null, relief = 2, skip = null, id = 1514, ...own } = {}) {
  if (!sea || typeof sea.line !== "function") throw new TypeError("fried-sea-mesh: the first thing it takes is a sea, createSea() of fried-sea.js");
  if (!(Number.isInteger(cells) && cells >= 4 && cells <= 128 && cells % 4 === 0)) throw new TypeError(`fried-sea-mesh: cells is a number that four goes into, 4 to 128 (got ${cells})`);
  if (!(near > 0 && far > near) || !colors.length) throw new TypeError(`fried-sea-mesh: near and far are metres, near the smaller one, and colors is a list of at least one (got ${near}, ${far}, ${JSON.stringify(colors)})`);
  const wide = 2 * cells, w = wide + 1, Y = new Float64Array(w * w), white = new Uint8Array(w * w), low = new Int32Array(w), high = new Int32Array(w), seen = new Uint8Array(wide * wide), fine = new Float64Array(w), rowY = new Float64Array(w), rowW = new Uint8Array(w), held = { Y, white, seen }, calm = { Y, white: null, seen };
  // A model for each colour, with room that grows: P its corners, N the way its triangles face, n how many there are.
  const fills = [...colors, ...(foam === null ? [] : [foam])].map((color) => { const P = new Float32Array(9 * 512), N = new Float32Array(3 * 512); return { n: 0, room: 512, P, N, entry: { mesh: { name: "sea", triangles: 0, positions: P, normals: N, stamp: 0 }, color, id, ...own } }; }), bands = colors.length;
  const last = new Float64Array(15); let drawn = -1, longest = 0;

  const cloth = {
    /** What to draw, for a scene's `meshes`. The same list every time. */
    meshes: fills.map((f) => f.entry),
    /** How many triangles there are in it now. */
    triangles: 0,
    /** All of these can be changed at any time. */
    skip, span, relief, near, far,
    /**
     * Lays the cloth for this eye. Without `cols` and `rows` all round it, and not only where it looks. `time`: the sea of another moment than `sea.time`, in between two steps or held back to
     * move in steps. false: nothing has changed since the last time, and the models are as they were.
     * @param {{ pos: readonly number[], look: readonly number[], fov?: number }} camera
     * @param {{ cols?: number, rows?: number, aspect?: number, time?: number }} [view]
     */
    draw(camera, { cols = 0, rows = 0, aspect = 2.1, time = sea.time } = {}) {
      const [ex, ey, ez] = camera.pos, now = [ex, ey, ez, camera.look[0], camera.look[1], camera.look[2], camera.fov || 0, cols, rows, aspect, time, cloth.span || 0, cloth.near, cloth.far, cloth.relief]; let same = drawn === sea.version && !cloth.skip;
      for (let i = 0; i < now.length; i++) { if (last[i] !== now[i]) same = false; last[i] = now[i]; } if (same) return false; if (drawn !== sea.version) { const w = sea.waves; longest = w.length ? w[0].long : 0; } drawn = sea.version;
      const back = sea.time; if (time !== back) sea.time = time;
      const { near: unit, far: end, skip: gone } = cloth, tide = sea.tide, most = sea.most, frothy = foam !== null && sea.white > 0, step = bands / (cloth.span || Math.max(0.5, sea.high * 0.9)), half = (bands >> 1) + 0.5, up = Math.abs(ey - tide), all = !(cols > 0 && rows > 0);
      // What the eye sees: ahead, and no further to the sides than the picture goes.
      const cam = createCamera(/** @type {any} */ (camera), { cols: cols || 1, rows: rows || 1, aspect }), { fw, rt, up: over } = cam, tx = cols / 2 / cam.focal, ty = (rows * aspect) / 2 / cam.focal, lx = Math.sqrt(1 + tx * tx), ly = Math.sqrt(1 + ty * ty);
      const f0 = fw[0], f1 = fw[1], f2 = fw[2], r0 = rt[0], r2 = rt[2], u0 = over[0], u1 = over[1], u2 = over[2], dy = tide - ey;
      // Whether any of a ball round a spot of the sea is in the picture. (A picture's right is always level.)
      const sees = (x, z, r) => { if (all) return true; const dx = x - ex, dz = z - ez, d = dx * f0 + dy * f1 + dz * f2; return d > -r && Math.abs(dx * r0 + dz * r2) < d * tx + r * lx && Math.abs(dx * u0 + dy * u1 + dz * u2) < d * ty + r * ly; };
      for (const f of fills) f.n = 0;
      // Flat from the last ring to the horizon: four sheets of two.
      const rim = (l, r, n, m) => {
        const e = Math.max(4 * end, up * 400), f = fills[Math.min(bands - 1, bands >> 1)], flat = (ax, az, bx, bz, cx, cz, dx, dz) => { tri(f, ax, tide, az, bx, tide, bz, cx, tide, cz, 0, 0); tri(f, ax, tide, az, cx, tide, cz, dx, tide, dz, 0, 0); };
        flat(l - e, n - e, l, n, r, n, r + e, n - e); flat(l - e, m + e, r + e, m + e, r, m, l, m); flat(l - e, n - e, l - e, m + e, l, m, l, n); flat(r + e, n - e, r, n, r, m, r + e, m + e);
      };
      // (From high up the smallest triangles would be too small to see: it starts with larger ones.)
      let s = unit; while (s * 2 * cells < up * 1.5) s *= 2;
      for (let ring = 0; ; ring++, s *= 2) {
        // (Nothing stands out of the water any more from here on, for triangles of this size: the rest is flat.)
        if (ring > 0 && s * 1.25 >= longest) { const r = s / 2, x = Math.round(ex / s) * s, z = Math.round(ez / s) * s; rim(x - cells * r, x + cells * r, z - cells * r, z + cells * r); break; }
        const mx = Math.round(ex / (2 * s)) * 2, mz = Math.round(ez / (2 * s)) * 2, x0 = mx - cells, z0 = mz - cells, outer = s * cells >= end;
        // The ring before this one, in this one's squares: there is no water there, it is laid already.
        const hx = Math.round(ex / s) - cells / 2 - x0, hz = Math.round(ez / s) - cells / 2 - z0, hole = ring > 0, reach = s * 0.71 + most; low.fill(w); high.fill(-1);
        // (Looked for by fours first: most of it is behind the eye or off to a side.)
        seen.fill(0); for (let J = 0; J < wide; J += PART) for (let I = 0; I < wide; I += PART) {
          if (!sees((x0 + I + PART / 2) * s, (z0 + J + PART / 2) * s, s * PART * 0.71 + most)) continue;
          for (let j = J; j < J + PART; j++) for (let i = I; i < I + PART; i++) if (!(hole && i >= hx && i < hx + cells && j >= hz && j < hz + cells) && sees((x0 + i + 0.5) * s, (z0 + j + 0.5) * s, reach)) seen[j * wide + i] = 1;
        }
        for (let j = 0; j < wide; j++) { const o = j * wide; let a = 0, b = wide - 1; while (a < wide && !seen[o + a]) a++; if (a === wide) continue; while (!seen[o + b]) b--; a = a > 0 ? a - 1 : 0; b = b + 2 > wide ? wide : b + 2; for (let v = j > 0 ? j - 1 : 0; v <= j + 2 && v <= wide; v++) { if (a < low[v]) low[v] = a; if (b > high[v]) high[v] = b; } }
        // The corners. The further off, the more of the small waves are left out: between two corners there would be no telling them.
        for (let j = 0; j < w; j++) {
          const from = low[j], many = high[j] - from + 1; if (many < 1) continue; const z = (z0 + j) * s, dz = (z - ez) * (z - ez) + up * up;
          for (let i = 0; i < many; i++) { const dx = (x0 + from + i) * s - ex; fine[i] = Math.sqrt(dx * dx + dz) * 2.5 / cells; }
          sea.line((x0 + from) * s, z, s, 0, many, rowY, fine, frothy ? rowW : null); const o = j * w + from; for (let i = 0; i < many; i++) Y[o + i] = rowY[i]; if (frothy) for (let i = 0; i < many; i++) white[o + i] = rowW[i];
        }
        // Where this ring meets the next, every other corner has none of the next ring's beside it: it lies between its neighbours, or there would be a gap.
        if (outer) for (let k = 0; k < w; k++) Y[k] = Y[wide * w + k] = Y[k * w] = Y[k * w + wide] = tide;
        else for (let k = 1; k < w; k += 2) { Y[k] = (Y[k - 1] + Y[k + 1]) / 2; let o = wide * w + k; Y[o] = (Y[o - 1] + Y[o + 1]) / 2; o = k * w; Y[o] = (Y[o - w] + Y[o + w]) / 2; o += wide; Y[o] = (Y[o - w] + Y[o + w]) / 2; }
        fill(fills, bands, frothy ? held : calm, wide, x0, z0, s, step, half - tide * step, cloth.relief, gone);
        if (outer) { rim(x0 * s, (x0 + wide) * s, z0 * s, (z0 + wide) * s); break; }
      }
      if (time !== back) sea.time = back;
      cloth.triangles = 0; for (const f of fills) { f.entry.mesh.triangles = f.n; f.entry.mesh.stamp++; cloth.triangles += f.n; } return true;
    },
  };
  return cloth;
}
