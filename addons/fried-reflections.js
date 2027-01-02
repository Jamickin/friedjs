// fried-reflections: wet roads and puddles, water, windows and polished metal
// show what is round them. An add-on for fried-mesh and fried-card: neither
// knows more of it than where to ask, and a game that doesn't import this file
// draws what it drew.
//
//   const reflections = createReflections({ rain: 0.6 });
//   renderer.render(grid, scene, { look, reflections });     // or card.render(...)
//
// How much a thing reflects is one number of its model, { mesh, reflect: 0.7 },
// from 0 to 1, a mirror. Where it has a roughness picture (fried-maps), that
// says it for every spot. Rain is one number for the whole scene: what faces up
// gets a film of water, and puddles grow in it.
//
// How: the models are drawn once more, seen from behind the mirror, which is the
// ground unless the game names others. That is the whole scene, and not only what
// the picture itself happens to show, so nothing in a puddle comes and goes as
// one looks up or down. What lies flat in the mirror takes from it exactly what
// belongs there. What doesn't, a road over a hill, the bonnet of a car, looks into
// it the way its own face points: near enough to the eye. Where that leads out of
// the picture there is the sky, and the sun and the lamps glint on all of it.
//
// What it doesn't show: a thing in the side of a car that is behind the one who
// looks, and a mirror in a mirror.
//
// soft: 0 is water that moves in steps, and puddles that end where a character
// does. Up to 1 both get smoother. It is the number of fried-smooth.

import { lightOf } from "./fried-march.js";

const TINY = 1e-9, LEVELS = 6, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), DEFAULTS = { on: true, rain: 0, mirrors: [{ at: [0, 0, 0], up: [0, 1, 0] }], sky: null, time: 0, soft: 0, much: 1, size: 2.4, shadows: false, also: null, glows: null };
const GLOWS = 16;
// Waves: which way each runs, how many there are to a unit of the world, how fast, how high.
const WAVES = [[0.8, 0.6, 2.1, 1.3, 0.5], [-0.45, 0.89, 3.7, 1.9, 0.32], [0.97, -0.24, 6.3, 2.7, 0.22], [0.31, 0.95, 12.1, 3.9, 0.3]];
const hash = (x, z, k) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(k, 2147483) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 8) / 16777216; };
const tell = (x, z) => { A_[0] = x; A_[1] = z; noise(); return A_[7]; };
function noise() { const x = A_[0], z = A_[1], a = Math.floor(x), b = Math.floor(z); let u = x - a, v = z - b; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); A_[7] = (hash(a, b, 1) * (1 - u) + hash(a + 1, b, 1) * u) * (1 - v) + (hash(a, b + 1, 1) * (1 - u) + hash(a + 1, b + 1, 1) * u) * v; }

/**
 * What a scene is rendered with to have reflections in it: `render(grid, scene, { look, reflections })`, in fried-mesh and in fried-card.
 * Every setting may be changed at any time.
 * on: false leaves them all out. rain: 0 dry, 1 a downpour; what faces up gets wet, but for models with `reflect: false`. mirrors: the flat
 * things that reflect exactly, `[{ at, up }]`, a spot on each and the way it faces, and a view of the models for each (four at most): a
 * lake that lies higher, a row of windows. sky: `{ top, low }`, the colours overhead and at the horizon, where the game has a sky of its
 * own; or none, and it comes from the scene's light. time: seconds, for water that moves: a model with `ripple: 0 to 1`, and puddles in
 * the rain. soft: from 8-bit (0) to smooth (1), as fried-smooth counts. much: all of it, times this. size: how large puddles are, in the
 * world's units. shadows: whether what is seen in a mirror has its shadows too: on wet ground
 * hardly anybody sees that, and it costs as much again as the shadows do. also: models that show in it and aren't in the picture,
 * `[{ mesh }]`: a car on a layer of its own. glows: lamps that lay a streak on wet ground and light nothing, `[{ p, col, power, r, way }]` as the
 * scene's lights, sixteen at most: headlights, a neon sign, a lit window. way: where it shines, `[x, y, z]`, for one that isn't seen from behind.
 * @param {{ on?: boolean, rain?: number, mirrors?: { at: number[], up: number[] }[], sky?: { top: number, low: number } | null, time?: number, soft?: number, much?: number, size?: number, shadows?: boolean, also?: any[] | null, glows?: any[] | null }} [options]
 */
export function createReflections(options = {}) {
  for (const k in options) if (!(k in DEFAULTS)) throw new TypeError(`createReflections: there is no ${k}. There are ${Object.keys(DEFAULTS).join(", ")}.`);
  // out: what fried-mesh and `spot` tell each other of one character: its tone (0), how far off (1), the way its face points (2 to 4) and that with its
  // bumps (5 to 7), how smooth its picture says it is or -1 (8), how much of its grain it keeps (9), how much of the sun and of each lamp gets there (10 to 42), how many shades light has (43).
  const O = new Float64Array(44).fill(1), S = new Float64Array(8), V = new Float64Array(12), views = [];
  let has = new Int8Array(0), glows = [], list = [], E = null, W = 0, H = 0, sun = null, lights = [], amb = null, power = 1, top = null, low = null, now = 0;
  const reflections = { ...DEFAULTS, ...options, out: O, get has() { return has; }, cast, spot, card: { start: (...all) => start(...all), mark: (e) => mark(e), faces: FACES, glass: GLASS, lines: LINES, most: MIRRORS, levels: LEVELS }, stats: { views: 0, characters: 0 } };

  // How much each model reflects, by itself or for the rain: 0 for one that doesn't at all.
  const wants = (e, maps) => (e.emit || e.reflect === false ? 0 : (typeof e.reflect === "number" ? e.reflect > 0 : maps && e.maps && e.maps.shine > 0 && smooth(e.maps.rough)) || reflections.rain > 0 ? 1 : 0);
  // The sky as brightness (how dense its characters would be) and colour, that colour times the brightness.
  const colours = (c) => { const t = 0.35 + 0.45 * Math.max(...c); return [c[0] * t, c[1] * t, c[2] * t, t]; }, three = (c) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
  function skies(a, s) {
    const { sky } = reflections, col = s.col, p = s.power === undefined ? 1 : s.power;
    return sky ? [colours(three(sky.top)), colours(three(sky.low))] : [colours([0, 1, 2].map((k) => Math.min(1, a[k] * 0.8))), colours([0, 1, 2].map((k) => Math.min(1, a[k] + col[k] * p * 0.25)))];
  }
  // (8-bit: water moves eight times a second. Smoother, up to every picture.)
  const clock = () => { const { time, soft } = reflections; return soft >= 1 ? time : Math.floor(time * (8 + soft * 24)) / (8 + soft * 24); };

  const glowing = () => (reflections.glows || []).slice(0, GLOWS).map((L, k) => { const w = L.way || null, l = w ? Math.hypot(...w) || 1 : 1; return { ...lightOf(L, k), way: w && w.map((v) => v / l) }; });

  /** For fried-mesh, before a picture is lit: the views from behind each mirror that something in the picture looks into. Null when nothing reflects. */
  function cast(B, w, h, eye, light, draw) {
    const { meshes, only } = light, { tri, mid } = B; let any = false; if (!reflections.on || !(reflections.much > 0)) return null;
    if (has.length < meshes.length) has = new Int8Array(meshes.length * 2);
    for (let m = 0; m < meshes.length; m++) { has[m] = wants(meshes[m], light.maps); if (has[m]) any = true; }
    if (!any) return null;
    E = eye; W = w; H = h; list = meshes; ({ sun, lights, amb } = light); power = sun.power === undefined ? 1 : sun.power; [top, low] = skies(amb, sun); now = clock(); glows = glowing();
    const mirrors = (reflections.mirrors || []).slice(0, 4); while (views.length < mirrors.length) views.push({ E: new Float64Array(17), floor: new Float64Array(6), up: null, d: 0, used: 0, sheets: [], far: null, R: {}, w: 0, h: 0, x: 0, y: 0, x0: 0, x1: 0, y0: 0, y1: 0, free: false });
    views.forEach((v, k) => { v.used = 0; v.up = null; v.free = false; v.x0 = w; v.x1 = -1; v.y0 = h; v.y1 = -1; if (k < mirrors.length) { const { at, up } = mirrors[k], l = Math.hypot(...up) || 1; v.up = up.map((c) => c / l); v.d = at[0] * v.up[0] + at[1] * v.up[1] + at[2] * v.up[2]; } });
    let count = 0, wasM = -1, wasT = -1, which = null, flat = false;
    for (let cy = 0, i = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++, i++) {
      const t = tri[i]; if (t < 0 || (only && !only[i])) continue; const m = mid[i];
      if (t !== wasT || m !== wasM) {
        wasT = t; wasM = m; which = null; if (!has[m]) continue; const e = meshes[m], N = e.mesh.normals, P = e.mesh.positions; let nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2];
        if (nx * (P[t * 9] - eye[0]) + ny * (P[t * 9 + 1] - eye[1]) + nz * (P[t * 9 + 2] - eye[2]) > 0) { nx = -nx; ny = -ny; nz = -nz; }
        // (Only for the rain, and it runs off what stands upright.)
        if (typeof e.reflect !== "number" && !(e.maps && smooth(e.maps.rough)) && ny < 0.5) continue;
        A_[0] = nx; A_[1] = ny; A_[2] = nz; A_[3] = P[t * 9]; A_[4] = P[t * 9 + 1]; A_[5] = P[t * 9 + 2]; which = pick(); flat = S[0] === 1;
      }
      if (!which) continue; which.used++; count++; if (!flat) which.free = true;
      if (cx < which.x0) which.x0 = cx; if (cx > which.x1) which.x1 = cx; if (cy < which.y0) which.y0 = cy; if (cy > which.y1) which.y1 = cy;
    }
    reflections.stats.characters = count; reflections.stats.views = 0; if (!count) return reflections;
    for (const v of views) if (v.used) { look(v, draw); reflections.stats.views++; }
    return reflections;
  }
  // Which mirror a face looks into: the one it lies in (S[0] is 1 then), or else the first, if it doesn't face the other way. Null: only the sky.
  function pick() {
    const nx = A_[0], ny = A_[1], nz = A_[2], x = A_[3], y = A_[4], z = A_[5];
    let best = null; S[0] = 0;
    for (const v of views) {
      if (!v.up) continue; const u = v.up, c = nx * u[0] + ny * u[1] + nz * u[2], off = Math.abs(x * u[0] + y * u[1] + z * u[2] - v.d); if (E[0] * u[0] + E[1] * u[1] + E[2] * u[2] <= v.d + 1e-6) continue;
      if (c > 0.9999 && off < 0.02) { S[0] = 1; return v; }
      if (v === views[0] && c > -0.3) best = v;
    }
    return best;
  }

  // The models seen from behind the mirror v, and that picture averaged down to coarser and coarser ones, for what is rough.
  function look(v, draw) {
    const { up, d, E: M, floor, R } = v, high = E[0] * up[0] + E[1] * up[1] + E[2] * up[2] - d, n = W * H; M.set(E);
    for (let k = 0; k < 3; k++) M[k] = E[k] - 2 * high * up[k]; for (let o = 3; o < 12; o += 3) { const c = 2 * (E[o] * up[0] + E[o + 1] * up[1] + E[o + 2] * up[2]); for (let k = 0; k < 3; k++) M[o + k] = E[o + k] - c * up[k]; }
    // (How near the glass lies at each character: across, down, and at the corner. A hair is left before it, for what stands on it.)
    const at = (o) => (M[o] * up[0] + M[o + 1] * up[1] + M[o + 2] * up[2]) / high * 0.9995, a = at(6) / M[12], b = -at(9) * M[15] / M[12]; floor.set([a, b, at(3) - a * M[13] - b * M[14], ...up]);
    // (Only the part of the picture that shows it, and a little more: water shifts what it shows. The whole, where something curved looks into it.)
    const more = Math.ceil(E[12] * 0.03) + 2; v.x = v.free ? 0 : Math.max(0, v.x0 - more) & -32; v.y = v.free ? 0 : Math.max(0, v.y0 - more) & -32; const w = v.w = (v.free ? W : Math.min(W, v.x1 + 1 + more)) - v.x, h = v.h = (v.free ? H : Math.min(H, v.y1 + 1 + more)) - v.y;
    M[13] -= v.x; M[14] -= v.y; floor[2] += floor[0] * v.x + floor[1] * v.y;
    while (v.sheets.length < LEVELS) v.sheets.push({ w: 0, h: 0, a: new Float32Array(0) });
    for (let a = w, b = h, k = 0; k < LEVELS; k++, a = a + 1 >> 1, b = b + 1 >> 1) { const q = v.sheets[k]; q.w = a; q.h = b; if (q.a.length < a * b * 4) q.a = new Float32Array(a * b * 4); }
    const A = v.sheets[0].a, said = { ch: 32, fg: 0 }, take = (c) => { const o = (c.y * w + c.x) * 4, l = c.light, t = c.tone, q = t / (Math.max(l[0], l[1], l[2], 1e-3) * 255), k = c.albedo; A[o] = (k >> 16 & 255) * l[0] * q; A[o + 1] = (k >> 8 & 255) * l[1] * q; A[o + 2] = (k & 255) * l[2] * q; A[o + 3] = t; return said; };
    const all = draw(R, w, h, n, M, floor, reflections.also, take); v.far = R.depth;
    for (let cy = 0, i = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++, i++) {
      const o = i * 4;
      if (R.tri[i] < 0) { const x = (cx + 0.5 - M[13]) / M[12], y = (M[14] - cy - 0.5) * M[15] / M[12]; A_[3] = M[3] + M[6] * x + M[9] * y; A_[4] = M[4] + M[7] * x + M[10] * y; A_[5] = M[5] + M[8] * x + M[11] * y; heaven(); A[o] = S[1]; A[o + 1] = S[2]; A[o + 2] = S[3]; A[o + 3] = S[4]; }
      else if (R.shine[i]) { const c = all[R.mid[i]].color ?? 0xb8b0a0; A[o] = (c >> 16 & 255) / 255 * 2.5; A[o + 1] = (c >> 8 & 255) / 255 * 2.5; A[o + 2] = (c & 255) / 255 * 2.5; A[o + 3] = 2.5; }
    }
    for (let k = 1; k < LEVELS; k++) {
      const p = v.sheets[k - 1], q = v.sheets[k], f = p.a, g = q.a;
      for (let y = 0, o = 0; y < q.h; y++) { const r0 = Math.min(y * 2, p.h - 1) * p.w, r1 = Math.min(y * 2 + 1, p.h - 1) * p.w; for (let x = 0; x < q.w; x++, o += 4) { const c0 = Math.min(x * 2, p.w - 1), c1 = Math.min(x * 2 + 1, p.w - 1), i = (r0 + c0) * 4, j = (r0 + c1) * 4, l = (r1 + c0) * 4, m = (r1 + c1) * 4; g[o] = (f[i] + f[j] + f[l] + f[m]) / 4; g[o + 1] = (f[i + 1] + f[j + 1] + f[l + 1] + f[m + 1]) / 4; g[o + 2] = (f[i + 2] + f[j + 2] + f[l + 2] + f[m + 2]) / 4; g[o + 3] = (f[i + 3] + f[j + 3] + f[l + 3] + f[m + 3]) / 4; } }
    }
  }
  // The sky that way, into S (1 to 4).
  function heaven() {
    const x = A_[3], y = A_[4], z = A_[5];
    const l = Math.sqrt(x * x + y * y + z * z) || 1, h = y / l, u = h <= 0 ? 0 : h * 1.5 > 1 ? 1 : h * 1.5, dark = h < 0 ? Math.max(0.45, 1 + h * 3) : 1;
    for (let k = 0; k < 4; k++) S[1 + k] = (low[k] + (top[k] - low[k]) * u) * dark;
  }

  // What the mirror v shows at (x, y) of its picture, added into S (1 to 4), `much` of it, from the sheet that is averaged over `level`.
  function dip(v, level) {
    const x = A_[0], y = A_[1], much = A_[2];
    const s = v.sheets[level], p = 1 << level; let a = Math.floor(x / p), b = Math.floor(y / p); a = a < 0 ? 0 : a >= s.w ? s.w - 1 : a; b = b < 0 ? 0 : b >= s.h ? s.h - 1 : b;
    const o = (b * s.w + a) * 4, f = s.a; S[1] += f[o] * much; S[2] += f[o + 1] * much; S[3] += f[o + 2] * much; S[4] += f[o + 3] * much;
  }
  // Where a line from (x, y, z) that way comes out in the mirror's picture, `d` on, into S (5, 6). False: behind it.
  function out(M) {
    const d = A_[6], x = A_[0] + (A_[3] * d - M[0]), y = A_[1] + (A_[4] * d - M[1]), z = A_[2] + (A_[5] * d - M[2]); const q = x * M[3] + y * M[4] + z * M[5]; if (q <= 1e-6) return false;
    S[5] = (x * M[6] + y * M[7] + z * M[8]) * M[12] / q + M[13]; S[6] = M[14] - (x * M[9] + y * M[10] + z * M[11]) * M[12] / q / M[15]; return true;
  }

  /** For fried-mesh: character (cx, cy), which shows model m, with what it reflects. Its numbers in `out` and `light`, and its colour is the answer. */
  function spot(m, cx, cy, colour, light) {
    const e = list[m], zz = O[1], sx = (cx + 0.5 - E[13]) / E[12], sy = (E[14] - cy - 0.5) * E[15] / E[12], Nx = O[2], Ny = O[3], Nz = O[4]; O[9] = 1;
    let dx = E[3] + E[6] * sx + E[9] * sy, dy = E[4] + E[7] * sx + E[10] * sy, dz = E[5] + E[8] * sx + E[11] * sy; const x = E[0] + dx * zz, y = E[1] + dy * zz, z = E[2] + dz * zz, l = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); dx *= l; dy *= l; dz *= l;
    let nx = O[5], ny = O[6], nz = O[7], g = O[8] < 0 ? 0 : clamp((O[8] - 0.3) / 0.7, 0, 1) * Math.min(1, e.maps.shine), pool = 0, film = 0, rim = 0; if (typeof e.reflect === "number") g = O[8] < 0 ? e.reflect : g * e.reflect;
    const { rain, soft, size } = reflections, slant = Math.max(0.02, -(dx * Nx + dy * Ny + dz * Nz)), foot = zz / E[12] * E[15] / slant;       // (foot: how much of the ground one character shows, from near to far)
    if (rain > 0 && Ny > 0.5) {
      film = Math.min(1, rain * 2.5) * (Ny - 0.5) * 2;
      if (Ny > 0.9) {
        // (A puddle ends in a rim: a line of water that catches the sky, and wet ground round that. At least a character wide, or it is gone at some distances and there at others.)
        A_[0] = x / size; A_[1] = z / size; noise(); const far_ = A_[7] * 0.7; A_[0] = x / size * 2.7 + 9; A_[1] = z / size * 2.7; noise(); const v = far_ + A_[7] * 0.3 - 1.02 + rain * 0.72, wide = 0.012 + Math.min(foot, size) * 0.2 / size, blur = soft * wide;
        pool = soft === 0 ? (v >= 0 ? 1 : 0) : clamp(v / blur + 0.5, 0, 1); rim = v >= 0 ? Math.max(0, 1 - v / wide) : Math.max(-1, -1 - v / wide / 2); if (v < 0 && v < -wide * 2) rim = 0; if (soft === 0) rim = rim > 0 ? 1 : rim < 0 ? -1 : 0;
      }
      g = Math.max(g, film * 0.5 + pool * (0.85 - film * 0.5)); nx += (Nx - nx) * pool; ny += (Ny - ny) * pool; nz += (Nz - nz) * pool; O[0] *= 1 - 0.16 * film - 0.34 * pool - (rim < 0 ? 0.3 * -rim : 0);
    }
    if (g < 0.03) { if (O[43] > 0) O[0] = Math.round(O[0] * O[43]) / O[43]; return colour; }
    // Water moves: its waves tilt it a little and shift what it shows, whole characters to the side. What is too small to be seen from here is
    // left out, or it would flicker.
    const wave = Math.max(e.ripple > 0 ? e.ripple : 0, pool * rain * 0.6, film * rain * 0.2); let spread = 0, side = 0;
    if (Ny > 0.5 && wave > 0) {
      let px = 0, pz = 0;
      for (let k = 0; k < 4; k++) { const w = WAVES[k], see = clamp(6.283 / w[2] / foot * 0.5 - 0.6, 0, 1), c = Math.sin((x * w[0] + z * w[1]) * w[2] + now * w[3]) * w[4] * see; px += w[0] * c; pz += w[1] * c; side += c; spread += w[4] * 0.05 * wave * (1 - see); }
      side *= wave * 0.16 * E[12] / zz; px *= 0.1 * wave; pz *= 0.1 * wave; nx += px; nz += pz; const q = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= q; ny *= q; nz *= q;
    }
    let c = -(dx * nx + dy * ny + dz * nz); if (c < 0.02) c = 0.02;
    // How much of it is mirror: little where one looks straight down on it, much far off. Only a real one, reflect: 1, is that from everywhere.
    const g2 = g * g, least = g2 * (0.28 + 0.72 * g2 * g2 * g2), k = Math.min(1, (least + (Math.sqrt(g) - least) * (1 - c) * (1 - c)) * reflections.much); let rx = dx + 2 * c * nx, ry = dy + 2 * c * ny, rz = dz + 2 * c * nz;
    spread += (1 - g) * (1 - g) * 0.4;
    A_[0] = Nx; A_[1] = Ny; A_[2] = Nz; A_[3] = x; A_[4] = y; A_[5] = z; const v = pick(), flat = S[0] === 1; let there = 0; S[1] = S[2] = S[3] = S[4] = 0;
    if (v && v.used) {
      const M = v.E, w = v.w, h = v.h, u = v.up, rise = flat ? 1 : clamp((rx * u[0] + ry * u[1] + rz * u[2]) * 6 + 0.5, 0, 1); let d = 0, seen;
      if (flat) { const whole = soft === 0; S[5] = cx + 0.5 - v.x + (whole ? Math.floor(side + 0.5) : side); S[6] = cy + 0.5 - v.y + (whole ? Math.floor(side * 0.25 + 0.5) : side * 0.25); seen = true; }
      else if (rise === 0) seen = false;
      else {
        // (How far what it shows is: from where the mirror's picture has it at that spot, twice, and it is near enough.)
        d = zz; seen = true; A_[0] = x; A_[1] = y; A_[2] = z; A_[3] = rx; A_[4] = ry; A_[5] = rz; for (let t = 0; t < 2 && seen; t++) { A_[6] = d; seen = out(M); if (!seen) break; const a = Math.floor(S[5]), b = Math.floor(S[6]); if (a < 0 || b < 0 || a >= w || b >= h) break; const q = v.far[b * w + a]; if (q === Infinity) d = 1e6; else { const ux = (a + 0.5 - M[13]) / M[12], uy = (M[14] - b - 0.5) * M[15] / M[12]; d = Math.max(0, (M[0] + (M[3] + M[6] * ux + M[9] * uy) * q - x) * rx + (M[1] + (M[4] + M[7] * ux + M[10] * uy) * q - y) * ry + (M[2] + (M[5] + M[8] * ux + M[11] * uy) * q - z) * rz); } }
        if (seen) { A_[6] = d; seen = out(M); }
      }
      if (seen) {
        const X = S[5], Y = S[6], edge = Math.min(X / w, 1 - X / w, Y / h, 1 - Y / h) * 14 + 0.5; there = flat ? 1 : edge > 1 ? rise : edge < 0 ? 0 : edge * rise;
        if (there > 0) {
          A_[0] = X; if (spread < 0.01) { A_[1] = Y; A_[2] = 1; dip(v, 0); }
          else {
            // Rough: a streak toward the eye, as long as the roughness makes it there, five looks along it into a picture as coarse as they lie apart.
            const a = Math.floor(clamp(X, 0, w - 1)), b = Math.floor(clamp(Y, 0, h - 1)), q = v.far[b * w + a], away = q === Infinity ? 1 : clamp((q - zz) / q, 0, 1), long = Math.min(H * 0.22, spread * away * E[12] / E[15] * 2), level = Math.min(LEVELS - 1, Math.max(0, Math.round(Math.log2(Math.max(1, long / 2)))));
            for (let t = -2; t <= 2; t++) { A_[1] = Y + t * long / 2; A_[2] = t === 0 ? 0.32 : t === 1 || t === -1 ? 0.22 : 0.12; dip(v, level); }
          }
        }
      }
    }
    let r = S[1] * there, gg = S[2] * there, b = S[3] * there, t = S[4] * there; if (there < 1) { A_[3] = rx; A_[4] = ry; A_[5] = rz; heaven(); const u = 1 - there; r += S[1] * u; gg += S[2] * u; b += S[3] * u; t += S[4] * u; }
    // What a mirror shows is darker than the thing and paler, but for what shines; on the rim of a puddle it is the bright sky.
    { const u = 1 - g2 * g2 * g2, grey = (r + gg + b) / 3 * 0.35 * u, dim = 1 - 0.3 * u, s = 1 - 0.35 * u; r = (r * s + grey) * dim; gg = (gg * s + grey) * dim; b = (b * s + grey) * dim; t *= dim; }
    let much = k; if (rim > 0) { const u = rim * 0.7; r += (low[0] * 1.35 - r) * u; gg += (low[1] * 1.35 - gg) * u; b += (low[2] * 1.35 - b) * u; t += (Math.min(1, low[3] * 1.25) - t) * u; much = k + (0.7 - k) * u; }
    // What the thing itself shows, less what the mirror takes of it.
    const own = O[0] * (1 - much), top_ = Math.max(light[0], light[1], light[2], 1e-3) * 255; r = (colour >> 16 & 255) * light[0] / top_ * own + r * much; gg = (colour >> 8 & 255) * light[1] / top_ * own + gg * much; b = (colour & 255) * light[2] / top_ * own + b * much; t = own + t * much;
    // The sun and the lamps on it, as far as they get there. On what is wet and lies flat a lamp is a long streak toward the eye, broken into bars by the
    // ground's own roughness: worked out from the lamp alone, so it is there without any mirror too.
    if (O[8] < 0 || film > 0) {
      const sharp = 2 + g * 6.5, s = sun.dir; let c1 = 0;
      const lies = Ny > 0.9, many = lights.length, all = many + (lies ? glows.length : 0), ah = Math.sqrt(dx * dx + dz * dz) || 1, ax = dx / ah, az = dz / ah, across = 0.022 + 0.05 * (1 - g), along = 0.12 + 0.3 * (1 - g); let bars = 1;
      if (lies) { const see = clamp(0.5 / foot - 0.4, 0, 1); bars = see > 0 ? 1 + ((tell(x * 1.5 + now * wave, z * 5 - now * wave) > 0.5 ? 1.5 : 0.35) - 1) * see * (1 - 0.6 * pool) : 1; }
      if (power * O[10] > 0) {
        if (!lies) c1 = glance(-s[0] - dx, -s[1] - dy, -s[2] - dz, nx, ny, nz, sharp) * power * O[10] * k * 2;
        else if (s[1] < 0) { const hx = -s[0] - dx, hy = -s[1] - dy, hz = -s[2] - dz, h = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz + TINY), u = (hx * ax + hz * az) * h / along, p = (hz * ax - hx * az) * h / across * 0.6, a = u * u + p * p; if (a < 6) c1 = Math.exp(-a) * power * O[10] * g * bars; }
        if (c1 > 0) { r += sun.col[0] * c1; gg += sun.col[1] * c1; b += sun.col[2] * c1; t += c1 * Math.max(sun.col[0], sun.col[1], sun.col[2]); }
      }
      for (let j = 0; j < all; j++) {
        const L = j < many ? lights[j] : glows[j - many], vx = L.p[0] - x, vy = L.p[1] - y, vz = L.p[2] - z, q = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, w = q / L.r, open = j < many && j < 32 ? O[11 + j] : 1;
        if (lies) {
          if (vy <= 0) continue; const hx = vx / q - dx, hy = vy / q - dy, hz = vz / q - dz, h = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz + TINY), lean = (hx * ax + hz * az) * h, u = lean / (lean < 0 ? along * 2.2 : along), p = (hz * ax - hx * az) * h / across, a = u * u + p * p; if (a > 6) continue;
          c1 = Math.exp(-a) * Math.sqrt(L.power) / (1 + w * w * 0.12) * open * g * 1.5 * bars; if (j >= many && L.way) c1 *= clamp((-(vx * L.way[0] + vy * L.way[1] + vz * L.way[2]) / q - 0.1) * 2, 0, 1);
        } else c1 = glance(vx / q - dx, vy / q - dy, vz / q - dz, nx, ny, nz, sharp) * L.power / (1 + w * w * 4) * k * 2.5 * open;
        if (c1 > 0) { r += L.col[0] * c1; gg += L.col[1] * c1; b += L.col[2] * c1; t += c1; }
      }
    }
    // (The character goes in steps, as all of them do, but its colour doesn't: what a mirror shows changes a little all the time, and would flicker between two steps.)
    const full = t > 1 ? 1 : t, step = O[43] > 0 ? Math.round(full * O[43]) / O[43] : full, most = Math.max(t, r, gg, b, 1e-3) * Math.max(1, (0.2 + 1.55 * step) / (0.2 + 1.55 * full)), up = Math.max(1, Math.min((0.2 + 1.55 * full) / (0.2 + 1.55 * step), most / Math.max(r, gg, b, 1e-3))); r *= up; gg *= up; b *= up;
    O[0] = step; O[9] = 1 - much; light[0] = light[1] = light[2] = step || 1e-3;
    return (r / most * 255 | 0) << 16 | (gg / most * 255 | 0) << 8 | b / most * 255 | 0;
  }

  /**
   * For fried-card: what a picture of these models needs, seen by cam: a camera behind each mirror, how near its glass lies and the part of the picture
   * that shows it, and the numbers that LINES reads. Null when nothing reflects.
   */
  function start(meshes, cam, ambient, light, cols, rows, able) {
    if (!reflections.on || !(reflections.much > 0) || !meshes.some((e) => wants(e, true))) return null;
    const { pos, fw, rt, up, focal, aspect } = cam, [a, b] = skies(ambient, light), all = []; E ||= new Float64Array(17);
    const list = able ? (reflections.mirrors || []).slice(0, MIRRORS) : [], planes = new Float32Array(MIRRORS * 4), eyes = new Float32Array(MIRRORS * 12), parts = new Float32Array(MIRRORS * 4);
    list.forEach(({ at, up: way }, k) => {
      const l = Math.hypot(...way) || 1, u = way.map((c) => c / l), d = dot(at, u), high = dot(pos, u) - d; if (!(high > 1e-6)) return;
      // (The first is looked into from everywhere; another only from what lies in it.)
      const part = k === 0 ? [0, 0, cols, rows] : within(meshes, u, d, cam, cols, rows); if (!part) return;
      const over = (v) => { const c = 2 * dot(v, u); return v.map((x, i) => x - c * u[i]); }, eye = { pos: pos.map((x, i) => x - 2 * high * u[i]), fw: over(fw), rt: over(rt), up: over(up), focal }, near = (v) => dot(v, u) / high * 0.9995;
      planes.set([...u, d], k * 4); eyes.set([...eye.pos, ...eye.fw, ...eye.rt, ...eye.up], k * 12); parts.set(part, k * 4);
      all.push({ k, eye, up: u, part, floor: [near(eye.rt) / focal, -near(eye.up) * aspect / focal, near(eye.fw)] });
    });
    return { views: all, numbers: { rain: reflections.rain, soften: reflections.soft, pools: reflections.size, now: clock(), much: reflections.much, skyOver: a, skyFar: b, planes, eyes, parts, lensOf: [focal, cols / 2, rows / 2, aspect], glassSize: [cols, rows], ...shine() } };
  }
  const shine = () => { const all = glowing(), to = new Float32Array(GLOWS * 12); all.forEach((L, k) => to.set([...L.p, L.power, ...L.col, L.r, ...(L.way || [0, 0, 0]), L.way ? 1 : 0], k * 12)); return { glows: to, glowing: all.length }; };
  // The part of the picture that shows a mirror: round what lies in it. Null: nothing does, or not in view.
  function within(meshes, u, d, cam, cols, rows) {
    let x0 = cols, x1 = 0, y0 = rows, y1 = 0, whole = false;
    for (const e of meshes) {
      if (!(e.reflect > 0) && !(reflections.rain > 0 && u[1] > 0.5) && !(e.maps && smooth(e.maps.rough))) continue;
      const P = e.mesh.positions, N = e.mesh.normals; for (let t = 0; t < e.mesh.triangles; t++) {
        if (Math.abs(N[t * 3] * u[0] + N[t * 3 + 1] * u[1] + N[t * 3 + 2] * u[2]) < 0.9999 || Math.abs(P[t * 9] * u[0] + P[t * 9 + 1] * u[1] + P[t * 9 + 2] * u[2] - d) > 0.02) continue;
        for (let k = 0; k < 9; k += 3) { const q = cam.project([P[t * 9 + k], P[t * 9 + k + 1], P[t * 9 + k + 2]]); if (!q) { whole = true; continue; } if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      }
    }
    if (whole) return [0, 0, cols, rows]; const more = Math.ceil(cam.focal * 0.03) + 2; x0 = Math.max(0, Math.floor(x0) - more) & -32; y0 = Math.max(0, Math.floor(y0) - more) & -32; x1 = Math.min(cols, Math.ceil(x1) + more); y1 = Math.min(rows, Math.ceil(y1) + more);
    return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
  }
  // What fried-card notes of a model beside its colour: 0 for one that says nothing of it (the rain wets it), else how it reflects and ripples.
  const mark = (e) => { const own = typeof e.reflect === "number", say = e.emit || e.reflect === false ? 2 : own ? 1 : e.maps && e.maps.shine > 0 && smooth(e.maps.rough) ? 3 : 0; return say || e.ripple > 0 ? say | (own ? Math.round(clamp(e.reflect, 0, 1) * 255) : 0) << 2 | Math.round(clamp(e.ripple || 0, 0, 1) * 255) << 10 : 0; };
  return reflections;
}
const A_ = new Float64Array(8), MIRRORS = 4, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Whether a roughness picture has smooth spots worth speaking of: a brick wall's has none, and is left alone. Looked at once.
const known = new WeakMap();
function smooth(picture) {
  if (!picture) return false; let it = known.get(picture); if (it && it.stamp === picture.stamp) return it.yes;
  const { data, width, height } = picture, per = data.length / (width * height); let n = 0; for (let i = 0; i < data.length; i += per) if (data[i] < 128) n++;
  known.set(picture, it = { stamp: picture.stamp, yes: n * per > data.length * 0.03 }); return it.yes;
}
// How light glances off toward the eye: how near the spot faces to halfway between the two, to the power of 2 to the `sharp`.
function glance(hx, hy, hz, nx, ny, nz, sharp) {
  let c = (nx * hx + ny * hy + nz * hz) / Math.sqrt(hx * hx + hy * hy + hz * hz + TINY); if (c < 0.1) return 0;
  let k = sharp; for (; k >= 1; k--) c *= c;
  return c + (c * c - c) * k;
}

// -- the same on the graphics card -----------------------------------------------------------------------------------

// 1. Which face each character of the mirror's picture shows: fried-card's own step, but what lies before the glass is left out, and the backs of what
// faces its way.
const FACES = [`
layout(location = 0) in vec3 at; layout(location = 1) in vec3 facing; layout(location = 2) in uvec3 who;
uniform vec3 eye, ahead, right, up, lens, glassUp;
flat out vec3 normal; flat out uvec3 what; out float far;
void main() {
  vec3 d = at - eye; float z = dot(d, ahead); bool back = dot(facing, d) > 0.; far = z;
  gl_Position = facing == vec3(0.) || (back && dot(facing, glassUp) > .3) ? vec4(2., 2., 2., 1.) : vec4(dot(d, right) * lens.x, -dot(d, up) * lens.y, z - 2. * lens.z, z);
  normal = back ? -facing : facing; what = who;
}`, `
flat in vec3 normal; flat in uvec3 what; in float far; uniform vec3 lens, floor_; uniform vec2 middle;
layout(location = 0) out uvec4 face; layout(location = 1) out uvec4 id;
void main() {
  if (1. / far >= dot(floor_, vec3(gl_FragCoord.xy - middle, 1.))) discard;
  gl_FragDepth = sqrt(sqrt(lens.z / far));
  face = uvec4(floatBitsToUint(normal), floatBitsToUint(far)); id = uvec4(what, 1u);
}`];
const SKY = `
uniform vec4 skyOver, skyFar;
vec4 heaven(vec3 v) { float h = normalize(v).y; return mix(skyFar, skyOver, clamp(h * 1.5, 0., 1.)) * (h < 0. ? max(.45, 1. + h * 3.) : 1.); }`;
// 2. Those lit, as brightness and colour and how far off, and not yet as characters.
const GLASS = `${SKY}
void main() {
  ivec2 p = min(ivec2(gl_FragCoord.xy), textureSize(faces, 0) - 1); Spot a = spot(p); reach = vec4(1e30);
  if (!a.has) { shown = heaven(world(p, 1.) - eye); return; }
  uvec4 m = material(a.id.x, 0), m2 = material(a.id.x, 1); vec3 colour = vec3(rgb(m.x)); reach = vec4(a.z);
  if (m.w != 0u) { shown = vec4(colour / 255. * 2.5, 2.5); return; }
  vec3 at = world(p, a.z); lay(p); shades = 0.; vec3 light = shade + sunlight * (max(0., -dot(a.n, sun)) * gets(0));
  for (int k = 0; k < lit_; k++) { vec3 v = lamps[k * 2].xyz - at; float d = max(1e-6, length(v)), n = dot(a.n, v) / d, r = d / lamps[k * 2 + 1].w; if (n > 0.) light += lamps[k * 2 + 1].rgb * (lamps[k * 2].w * n / (1. + r * r * 4.) * gets(k + 1)); }
  light *= fade; float lum = dot(light, vec3(.3, .59, .11)), tone = lum <= 0. ? 0. : 1. - exp(-lum * 1.85);
  onto(int(m2.w), a.id.z, a.n, a.z, at, p, colour, light, tone);
  shown = vec4(colour * light * (tone / (top(light) * 255.)), tone);
}`;
// 3. `spot` in the card's own language, for fried-card's step that makes characters. The two have to say the same: tests/helpers/card-compare.mjs draws both ways.
const LINES = `${SKY}
uniform highp sampler2DArray glass; uniform float rain, soften, pools, now, much; uniform vec4 planes[${MIRRORS}], parts[${MIRRORS}], lensOf; uniform vec3 eyes[${MIRRORS * 4}]; uniform vec2 glassSize; uniform vec4 glows[${GLOWS * 3}]; uniform int glowing;
float hashed(int x, int z, int k) { int h = x * 374761393 + z * 668265263 + k * 2147483; h = (h ^ int(uint(h) >> 13)) * 1274126177; return float(uint(h ^ int(uint(h) >> 16)) >> 8) / 16777216.; }
float noise(vec2 q) { vec2 f = floor(q), u = q - f; int a = int(f.x), b = int(f.y); u *= u * (3. - 2. * u); return mix(mix(hashed(a, b, 1), hashed(a + 1, b, 1), u.x), mix(hashed(a, b + 1, 1), hashed(a + 1, b + 1, 1), u.x), u.y); }
float glanced(vec3 h, vec3 n, float sharp) { float c = dot(n, h) / sqrt(dot(h, h) + 1e-9); if (c < .1) return 0.; for (int k = 0; k < 9 && sharp >= 1.; k++) { c *= c; sharp -= 1.; } return c + (c * c - c) * sharp; }
bool comes(int k, vec3 at, vec3 r, float d, out vec2 q) { vec3 v = at + r * d - eyes[k * 4]; float z = dot(v, eyes[k * 4 + 1]); q = vec2(-1.); if (z <= 1e-6) return false; q = vec2(dot(v, eyes[k * 4 + 2]), -dot(v, eyes[k * 4 + 3]) / lensOf.w) * lensOf.x / z + lensOf.yz; return true; }
vec4 dip(int k, vec2 q, int level) { ivec2 a = ivec2(clamp(floor(q), parts[k].xy, parts[k].zw - 1.)) >> level; return texelFetch(glass, ivec3(a, k * 2), level); }
float distant(int k, vec2 q) { return texelFetch(glass, ivec3(ivec2(clamp(floor(q), parts[k].xy, parts[k].zw - 1.)), k * 2 + 1), 0).r; }
float stepped(float t) { return shades > 0. ? floor(t * shades + .5) / shades : t; }
float gleam(uint m, vec3 N, float z, vec3 at, vec2 me, inout vec3 colour, inout vec3 light, inout float tone) {
  uint say = m & 3u; float own = float(m >> 2 & 255u) / 255., ripple = float(m >> 10 & 255u) / 255.; if (say == 2u) { tone = stepped(tone); return 1.; }
  vec3 d = normalize(at - eye), n = bent; float g = glossy < 0. ? 0. : clamp((glossy - .3) / .7, 0., 1.) * shiny, pool = 0., film = 0., rim = 0.; if (say == 1u) g = glossy < 0. ? own : g * own; else if (say != 3u) g = 0.;
  float foot = z / lensOf.x * lensOf.w / max(.02, -dot(d, N));
  if (rain > 0. && N.y > .5) {
    film = min(1., rain * 2.5) * (N.y - .5) * 2.;
    if (N.y > .9) {
      float v = noise(at.xz / pools) * .7 + noise(at.xz / pools * 2.7 + vec2(9., 0.)) * .3 - 1.02 + rain * .72, wide = .012 + min(foot, pools) * .2 / pools;
      pool = soften == 0. ? (v >= 0. ? 1. : 0.) : clamp(v / (soften * wide) + .5, 0., 1.); rim = v >= 0. ? max(0., 1. - v / wide) : v < -wide * 2. ? 0. : max(-1., -1. - v / wide / 2.); if (soften == 0.) rim = sign(rim);
    }
    g = max(g, film * .5 + pool * (.85 - film * .5)); n += (N - n) * pool; tone *= 1. - .16 * film - .34 * pool - (rim < 0. ? .3 * -rim : 0.);
  }
  if (g < .03) { tone = stepped(tone); return 1.; }
  float wave = max(ripple, max(pool * rain * .6, film * rain * .2)), spread = 0., side = 0.;
  if (N.y > .5 && wave > 0.) {
    vec2 push = vec2(0.); vec2 to[4] = vec2[4](${WAVES.map((w) => `vec2(${w[0]}, ${w[1]})`).join(", ")}); vec3 how[4] = vec3[4](${WAVES.map((w) => `vec3(${w[2]}, ${w[3]}, ${w[4]})`).join(", ")});
    for (int k = 0; k < 4; k++) { float see = clamp(6.283 / how[k].x / foot * .5 - .6, 0., 1.), c = sin(dot(at.xz, to[k]) * how[k].x + now * how[k].y) * how[k].z * see; push += to[k] * c; side += c; spread += how[k].z * .05 * wave * (1. - see); }
    side *= wave * .16 * lensOf.x / z; push *= .1 * wave; n = normalize(n + vec3(push.x, 0., push.y));
  }
  float c = max(.02, -dot(d, n)), g2 = g * g, u = g2 * g2 * g2, least = g2 * (.28 + .72 * u), k = min(1., (least + (sqrt(g) - least) * (1. - c) * (1. - c)) * much); vec3 r = d + 2. * c * n;
  spread += (1. - g) * (1. - g) * .4;
  int v = -1; bool lies = false; for (int j = 0; j < ${MIRRORS} && !lies; j++) { if (parts[j].z <= 0.) continue; float t = dot(N, planes[j].xyz); if (t > .9999 && abs(dot(at, planes[j].xyz) - planes[j].w) < .02) { lies = true; v = j; } else if (j == 0 && t > -.3) v = 0; }
  vec4 sum = vec4(0.); float there = 0.;
  if (v >= 0) {
    vec2 q; float rise = lies ? 1. : clamp(dot(r, planes[v].xyz) * 6. + .5, 0., 1.); bool seen = rise > 0.;
    if (lies) { vec2 to = vec2(side, side * .25); q = me + (soften == 0. ? floor(to + .5) : to); }
    else if (seen) {
      float far = z; for (int j = 0; j < 2 && seen; j++) { seen = comes(v, at, r, far, q); if (!seen || q.x < 0. || q.y < 0. || q.x >= glassSize.x || q.y >= glassSize.y) break; float t = distant(v, q); vec2 s = (floor(q) + .5 - lensOf.yz) / lensOf.x * vec2(1., -lensOf.w); far = t > 1e29 ? 1e6 : max(0., dot(eyes[v * 4] + (eyes[v * 4 + 1] + eyes[v * 4 + 2] * s.x + eyes[v * 4 + 3] * s.y) * t - at, r)); }
      if (seen) seen = comes(v, at, r, far, q);
    }
    if (seen) {
      vec2 e = min(q / glassSize, 1. - q / glassSize); there = lies ? 1. : clamp(min(e.x, e.y) * 14. + .5, 0., 1.) * rise;
      if (there > 0.) {
        if (spread < .01) sum = dip(v, q, 0);
        else {
          float t = distant(v, q), away = t > 1e29 ? 1. : clamp((t - z) / t, 0., 1.), tall = min(glassSize.y * .22, spread * away * lensOf.x / lensOf.w * 2.); int level = clamp(int(floor(log2(max(1., tall / 2.)) + .5)), 0, ${LEVELS - 1});
          for (int j = -2; j <= 2; j++) sum += dip(v, q + vec2(0., float(j) * tall / 2.), level) * (j == 0 ? .32 : abs(j) == 1 ? .22 : .12);
        }
      }
    }
  }
  sum *= there; if (there < 1.) sum += heaven(r) * (1. - there);
  u = 1. - u; sum.rgb = (sum.rgb * (1. - .35 * u) + (sum.r + sum.g + sum.b) / 3. * .35 * u); sum *= 1. - .3 * u; float take = k;
  if (rim > 0.) { sum = mix(sum, vec4(skyFar.rgb * 1.35, min(1., skyFar.a * 1.25)), rim * .7); take = k + (.7 - k) * rim * .7; }
  float mine = tone * (1. - take); sum = vec4(colour * light / (top(light) * 255.) * mine, mine) + sum * take;
  if (glossy < 0. || film > 0.) {
    float sharp = 2. + g * 6.5, s = 0.;
    bool flat_ = N.y > .9; vec2 a = d.xz / max(1e-6, length(d.xz)); float across = .022 + .05 * (1. - g), along = .12 + .3 * (1. - g), bars = 1.;
    int all = lit_ + (flat_ ? glowing : 0); if (flat_) { float see = clamp(.5 / foot - .4, 0., 1.); if (see > 0.) bars = 1. + ((noise(vec2(at.x * 1.5 + now * wave, at.z * 5. - now * wave)) > .5 ? 1.5 : .35) - 1.) * see * (1. - .6 * pool); }
    if (!flat_) s = glanced(-sun - d, n, sharp) * k * 2.; else if (sun.y < 0.) { vec3 h = -sun - d; h /= sqrt(dot(h, h) + 1e-9); vec2 e = vec2(dot(h.xz, a) / along, (h.z * a.x - h.x * a.y) / across * .6); float f = dot(e, e); if (f < 6.) s = exp(-f) * g * bars; }
    sum += vec4(sunlight, max(sunlight.r, max(sunlight.g, sunlight.b))) * (s * gets(0));
    for (int j = 0; j < all; j++) {
      bool own_ = j < lit_; int o = (j - lit_) * 3; vec4 P = own_ ? lamps[j * 2] : glows[o], C = own_ ? lamps[j * 2 + 1] : glows[o + 1]; vec3 w = P.xyz - at; float q = max(1e-6, length(w)), t = q / C.w, l;
      if (flat_) {
        if (w.y <= 0.) continue; vec3 h = w / q - d; h /= sqrt(dot(h, h) + 1e-9); float lean = dot(h.xz, a), e = lean / (lean < 0. ? along * 2.2 : along), f = (h.z * a.x - h.x * a.y) / across; e = e * e + f * f; if (e > 6.) continue;
        l = exp(-e) * sqrt(P.w) / (1. + t * t * .12) * g * 1.5 * bars; if (!own_ && glows[o + 2].w > 0.) l *= clamp((-dot(w, glows[o + 2].xyz) / q - .1) * 2., 0., 1.);
      } else l = glanced(w / q - d, n, sharp) * P.w / (1. + t * t * 4.) * k * 2.5;
      sum += vec4(C.rgb, 1.) * (own_ ? l * gets(j + 1) : l);
    }
  }
  float full = min(1., sum.a), most = max(max(sum.a, 1e-3), max(sum.r, max(sum.g, sum.b))); tone = stepped(full);
  float up = (.2 + 1.55 * full) / (.2 + 1.55 * tone); most *= max(1., 1. / up); sum.rgb *= max(1., min(up, most / max(1e-3, max(sum.r, max(sum.g, sum.b)))));
  colour = floor(sum.rgb / most * 255. + 1e-3); light = vec3(max(tone, 1e-3)); return 1. - take;
}`;
