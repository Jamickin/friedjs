// fried-march.js -- optional addon: a 3D scene drawn in character cells.
//
// fried-raster draws flat figures and fried-light lights a height field: a
// picture seen from straight above. A camera that looks across a table, low
// along it, round a thing, needs the scene in three dimensions. This addon
// keeps it as SIGNED DISTANCE shapes (how far a point is from each surface)
// and marches one ray from the camera through every character until it
// meets one. The nearest surface along the ray is what the character shows,
// so depth is never a matter of drawing order: a hand in front of a stone
// hides it from any angle. Then it is lit (point lights with soft shadows, a
// distant light, ambient), fades with distance, is outlined where one thing
// stands in front of another, and becomes a glyph and an ink.
//
//   import { createMarcher, ellipsoid, capsule, box, cylinder, plane } from "./fried-march.js";
//   const m = createMarcher();
//   m.render(grid, {
//     camera: { pos: [0, 0.3, 0.6], look: [0, 0, 0], fov: 40 },
//     shapes: [box([0, -0.02, 0], [0.6, 0.02, 0.3], { material: "wood" }),
//              ellipsoid([0, 0.017, 0], [0.03, 0.017, 0.025], { material: "stone" })],
//     planes: [plane([0, 0, 1], -0.42, { material: "wall" })],
//     lights: [{ p: [-0.2, 0.08, -0.1], col: [1.2, 0.9, 0.6], power: 2, r: 0.6, shadows: true }],
//     surface: (hit) => ({ ramp: RAMPS[hit.shape.material], color: COLORS[hit.shape.material] }),
//   }, { top: 2, rows: 30 });
//   m.loose(grid, [{ p: [0, 0.05, 0], ch: "*", color: 0xffcc66 }]);    // sparks, depth-tested
//
// Units are yours (metres, say); y is up. A shape is a plain object made by
// one of the helpers below; anything else you put on it (`material`, `id`, a
// mark to draw on it) is kept and handed back on a hit. Give a shape
// `shadow: false` for something that shines and must not darken what it
// lights (a flame). `id`: shapes sharing one (the parts of a hand) are one
// thing to the outlines; without it each shape is its own.
//
// What a surface looks like is yours too: `surface(hit)` is called for each
// character that meets something, with `hit = { p, n, shape, plane, t, x, y }`
// (`shape` or `plane`, whichever was met; `p` the point, `t` how far along the
// ray), and returns `{ ramp, color }` -- a ramp of glyphs from dark to dense
// (code points) and the colour of the thing -- or `{ ch, color }` for a fixed
// glyph (a mark, a seam) lit like the rest, or `{ ch, emit }` for something
// that shines by itself and is drawn as bright as it is, whatever the light.
// `own: k` mixes k of the thing's own colour into its lit ink (chalk, which is
// pale, holds what light there is). `local(shape, p)` gives a point in a
// shape's own frame, to find a mark on its top.
//
// How each character's glyph and ink are chosen is replaceable: pass
// `pick(cell)` (cell: `{ x, y, tone, light, albedo, ramp, ch, emit, own, fade, grain }`,
// `tone` 0..1) and return `{ ch, fg }`; the default draws light on a dark
// ground, the way fried-light's consumers do. `edgeInk(fg, albedo, fade)`
// does the same for an outline.
//
// Speed: a ray only looks at the shapes whose bounding spheres it passes
// (worked out once per ray, not per step); `top` (a flat top, the table) is
// met where the ray crosses its plane instead of in ever smaller steps when a
// low camera skims it; a soft shadow is shared by neighbouring characters on
// one surface. A few thousand characters cost a few tens of milliseconds:
// draw it at 30 frames a second, not 60, if it is the whole screen.
//
// Plain data and arithmetic: runs in Node, so a scene can be tested by
// reading the grid back (fried-probe's gridText) or the depth buffer.

import { mixColor, scaleColor, litColor, quantize } from "./fried-grid.js";

// -- shapes ------------------------------------------------------------------------------------------
// Each keeps the sphere round it (cx, cy, cz, br): a point farther from that than
// the nearest surface found so far cannot be nearer to the shape.
const ELL = 0, CAP = 1, BOX = 2, CYL = 3;

/** An ellipsoid with radii r = [rx, ry, rz], turned by `yaw` (radians) about the vertical. */
export function ellipsoid(c, r, data = {}) {
  const yaw = data.yaw || 0;
  return { ...data, k: ELL, x: c[0], y: c[1], z: c[2], rx: r[0], ry: r[1], rz: r[2], cs: Math.cos(yaw), sn: Math.sin(yaw), cx: c[0], cy: c[1], cz: c[2], br: Math.max(r[0], r[1], r[2]) };
}
/** A rod with round ends from a to b, of radius r. */
export function capsule(a, b, r, data = {}) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  return { ...data, k: CAP, ax: a[0], ay: a[1], az: a[2], bx, by, bz, inv: 1 / (bx * bx + by * by + bz * bz || 1e-12), r, cx: a[0] + bx / 2, cy: a[1] + by / 2, cz: a[2] + bz / 2, br: Math.hypot(bx, by, bz) / 2 + r };
}
/** A box of half-sizes h = [hx, hy, hz] centred at c, its edges rounded by `round`, turned by `yaw` about the vertical and then tipped by `pitch` about its own x (a lid on a hinge). */
export function box(c, h, data = {}) {
  const yaw = data.yaw || 0, pitch = data.pitch || 0, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const M = yaw || pitch ? [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp] : null;      // world -> its own frame
  return { ...data, k: BOX, x: c[0], y: c[1], z: c[2], hx: h[0], hy: h[1], hz: h[2], rr: data.round || 0, M, cx: c[0], cy: c[1], cz: c[2], br: Math.hypot(h[0], h[1], h[2]) };
}
/** An upright cylinder standing on `base` (its bottom's middle), radius r, height h. */
export function cylinder(base, r, h, data = {}) {
  return { ...data, k: CYL, x: base[0], y: base[1], z: base[2], r, h, cx: base[0], cy: base[1] + h / 2, cz: base[2], br: Math.hypot(r, h / 2) };
}
/** An endless flat surface: the points p with n . p = offset, facing along n (n of length 1). A wall, a floor. */
export function plane(n, offset, data = {}) { return { ...data, n, offset }; }

/** How far (x, y, z) is from the surface of `q`: negative inside. */
export function distance(q, px, py, pz) {
  switch (q.k) {
    case ELL: {
      let x = px - q.x, z = pz - q.z;
      const y = py - q.y;
      if (q.sn) { const xx = x * q.cs - z * q.sn, zz = x * q.sn + z * q.cs; x = xx; z = zz; }
      const a = x / q.rx, b = y / q.ry, c = z / q.rz, k0 = Math.sqrt(a * a + b * b + c * c), a2 = a / q.rx, b2 = b / q.ry, c2 = c / q.rz, k1 = Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2);
      return k1 > 1e-12 ? k0 * (k0 - 1) / k1 : -Math.min(q.rx, q.ry, q.rz);
    }
    case CAP: {
      const ax = px - q.ax, ay = py - q.ay, az = pz - q.az;
      let h = (ax * q.bx + ay * q.by + az * q.bz) * q.inv;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const x = ax - q.bx * h, y = ay - q.by * h, z = az - q.bz * h;
      return Math.sqrt(x * x + y * y + z * z) - q.r;
    }
    case BOX: {
      let x = px - q.x, y = py - q.y, z = pz - q.z;
      if (q.M) { const m = q.M, xx = m[0] * x + m[1] * y + m[2] * z, yy = m[3] * x + m[4] * y + m[5] * z, zz = m[6] * x + m[7] * y + m[8] * z; x = xx; y = yy; z = zz; }
      const dx = Math.abs(x) - q.hx + q.rr, dy = Math.abs(y) - q.hy + q.rr, dz = Math.abs(z) - q.hz + q.rr;
      const ox = dx > 0 ? dx : 0, oy = dy > 0 ? dy : 0, oz = dz > 0 ? dz : 0;
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(dx, dy, dz), 0) - q.rr;
    }
    default: {
      const x = px - q.x, z = pz - q.z, y = py - (q.y + q.h / 2);
      const dr = Math.sqrt(x * x + z * z) - q.r, dy = Math.abs(y) - q.h / 2, ox = dr > 0 ? dr : 0, oy = dy > 0 ? dy : 0;
      return Math.min(Math.max(dr, dy), 0) + Math.sqrt(ox * ox + oy * oy);
    }
  }
}
/** A point p in the shape's own frame (its middle at 0, its yaw and pitch undone). */
export function local(q, p) {
  let x = p[0] - q.x, y = p[1] - q.y, z = p[2] - q.z;
  if (q.k === ELL && q.sn) { const xx = x * q.cs - z * q.sn, zz = x * q.sn + z * q.cs; x = xx; z = zz; }
  if (q.k === BOX && q.M) { const m = q.M, xx = m[0] * x + m[1] * y + m[2] * z, yy = m[3] * x + m[4] * y + m[5] * z, zz = m[6] * x + m[7] * y + m[8] * z; x = xx; y = yy; z = zz; }
  return [x, y, z];
}

// -- small vector helpers ------------------------------------------------------------------------------
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// -- the camera, for code that is not marching ---------------------------------------------------------
// The renderer's own camera as plain arithmetic, both ways, for a picture drawn some other way (a flat
// top-down room drawn cell by cell) that must still be seen from ONE eye: where a point lands on the
// grid, the way a cell looks, and where a cell's line of sight meets a flat surface (a click finding
// the table). Positions are continuous cells: cell (i, j) spans [i, i+1) x [j, j+1), its middle at
// (i + 0.5, j + 0.5), exactly where render() sends that cell's ray. `camera` is render()'s
// { pos, look, fov }; `rows` the picture's height in cells; cells `aspect` times taller than wide.
//
//   const cam = createCamera({ pos: [0, 0.5, 0.6], look: [0, 0, 0], fov: 40 }, { cols: 136, rows: 42 });
//   cam.project([0.1, 0, -0.2])            // -> [x, y, depth] in cells, or null behind the eye
//   cam.unproject(x, y, { n: [0, 1, 0], offset: 0 })   // -> where that cell's sight meets y = 0
//   cam.scaleAt([0.1, 0, -0.2])            // cells across per unit there (things farther are smaller)
/**
 * @param {{ pos: number[], look: number[], fov?: number }} camera
 * @param {{ cols: number, rows: number, aspect?: number }} size
 */
export function createCamera(camera, size) {
  const { cols, rows, aspect = 2.1 } = size;
  const pos = camera.pos;
  const fw = norm3([camera.look[0] - pos[0], camera.look[1] - pos[1], camera.look[2] - pos[2]]), rt = across(fw), up = cross(rt, fw);
  const focal = (rows * aspect / 2) / Math.tan((camera.fov || 40) * Math.PI / 360);
  const ray = (x, y) => { const sx = x - cols / 2, sy = (rows / 2 - y) * aspect; return norm3([fw[0] * focal + rt[0] * sx + up[0] * sy, fw[1] * focal + rt[1] * sx + up[1] * sy, fw[2] * focal + rt[2] * sx + up[2] * sy]); };
  return {
    pos, fw, rt, up, focal, cols, rows, aspect, ray,
    project(p) {
      const v = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], z = dot3(v, fw);
      if (z <= 1e-9) return null;
      return [dot3(v, rt) * focal / z + cols / 2, rows / 2 - (dot3(v, up) * focal / z) / aspect, z];
    },
    unproject(x, y, plane) {
      const d = ray(x, y), den = dot3(plane.n, d);
      if (Math.abs(den) < 1e-12) return null;
      const t = (plane.offset - dot3(plane.n, pos)) / den;
      return t > 0 ? [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t] : null;
    },
    scaleAt(p) { const z = dot3([p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], fw); return z > 1e-9 ? focal / z : 0; },
  };
}
// A camera's right and up for the way it looks. The world's up is +y, except
// for one looking straight down (or up), which has no "right" from that: then
// the top of the picture is -z, as on a map.
const across = (fw) => norm3(cross(fw, Math.abs(fw[1]) > 0.99999 ? [0, 0, -1] : [0, 1, 0]));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const grainOf = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BLANK = 32;

/** The default glyph and ink: light picked out of a dark ground, in the light's own colour. */
export function pickLit(cell) {
  if (cell.emit) return { ch: cell.ch || 0x2a, fg: scaleColor(cell.emit, Math.max(0.15, cell.fade)) };
  const [lr, lg, lb] = cell.light, m = Math.max(lr, lg, lb, 1e-3), tone = cell.tone;
  if (cell.ch) {
    let fg = litColor(cell.albedo, lr * (0.42 + 1.4 * tone) / m, lg * (0.42 + 1.4 * tone) / m, lb * (0.42 + 1.4 * tone) / m);
    if (cell.own) fg = mixColor(fg, cell.albedo, cell.own);
    return { ch: tone < 0.04 && !cell.own ? BLANK : cell.ch, fg };
  }
  const rp = cell.ramp, last = rp.length - 1;
  // (Grain only where there is light to have it: the dark stays dark, not a field of dots.)
  let k = Math.floor(tone * last + 0.5 + (tone > 0.14 ? (cell.grain - 0.5) * 0.8 : 0));
  k = k < 0 ? 0 : k > last ? last : k;
  if (tone < 0.06) k = 0;
  const v = (0.2 + 1.55 * tone) / m;
  return { ch: rp[k], fg: litColor(cell.albedo, lr * v, lg * v, lb * v) };
}
const edgeLit = (fg, albedo, fade) => mixColor(fg, scaleColor(mixColor(albedo, 0xffffff, 0.25), Math.max(0.15, fade)), 0.55);

// -- the marcher -------------------------------------------------------------------------------------------
/**
 * @typedef {{ top?: number, rows?: number, aspect?: number, fade?: number,
 *   pick?: (cell: any) => { ch: number, fg: number }, edgeInk?: (fg: number, albedo: number, fade: number) => number,
 *   ground?: number, grain?: (x: number, y: number) => number, steps?: number, shadowSteps?: number, maxT?: number }} MarchOptions
 */
/** @param {MarchOptions} [defaults] options every render starts from */
export function createMarcher(defaults = {}) {
  let depth = null, ids = null, glyph = null, ink = null, alb = null, shine = null, W = 0, H = 0, top = 0;
  let cam = null, fw = null, rt = null, up = null, focal = 1, aspect = 2.1;
  let shapes = [], planes = [], topSurf = null, list = [], skipTop = false, hitShape = null, hitPlane = null;
  const cand = [], shadowCand = [];

  // The nearest surface to a point, among the planes, `top`'s shape and the shapes in `list`.
  function near(px, py, pz) {
    let best = Infinity; hitShape = null; hitPlane = null;
    for (let i = 0; i < planes.length; i++) { const q = planes[i], d = q.n[0] * px + q.n[1] * py + q.n[2] * pz - q.offset; if (d < best) { best = d; hitPlane = q; } }
    if (topSurf && !(skipTop && py > topSurf.y && px > topSurf.x0 && px < topSurf.x1 && pz > topSurf.z0 && pz < topSurf.z1)) {
      const d = distance(topSurf.shape, px, py, pz); if (d < best) { best = d; hitShape = topSurf.shape; hitPlane = null; }
    }
    for (let i = 0; i < list.length; i++) {
      const q = list[i], dx = px - q.cx, dy = py - q.cy, dz = pz - q.cz;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) - q.br >= best) continue;
      const d = distance(q, px, py, pz);
      if (d < best) { best = d; hitShape = q; hitPlane = null; }
    }
    return best;
  }
  // The shapes whose spheres a ray from o along d passes through within `far`.
  function along(o, d, far, out, forShadow) {
    out.length = 0;
    for (let i = 0; i < shapes.length; i++) {
      const q = shapes[i];
      if (forShadow && q.shadow === false) continue;
      const vx = q.cx - o[0], vy = q.cy - o[1], vz = q.cz - o[2], tca = vx * d[0] + vy * d[1] + vz * d[2];
      if (tca < -q.br || tca - q.br > far) continue;
      if (vx * vx + vy * vy + vz * vz - tca * tca <= q.br * q.br) out.push(q);
    }
    return out;
  }
  function normalAt(p) {
    const keep = list, e = 0.0006; list = shapes;
    const a = near(p[0] + e, p[1] - e, p[2] - e), b = near(p[0] - e, p[1] - e, p[2] + e), c = near(p[0] - e, p[1] + e, p[2] - e), d = near(p[0] + e, p[1] + e, p[2] + e);
    list = keep;
    return norm3([a - b - c + d, -a - b + c + d, -a + b - c + d]);
  }
  function softShadow(p, L, far, steps) {
    const keep = list; list = along(p, L, far, shadowCand, true);
    let res = 1, t = 0.004;
    for (let i = 0; i < steps && t < far; i++) {
      const h = near(p[0] + L[0] * t, p[1] + L[1] * t, p[2] + L[2] * t);
      if (h < 0.0004) { list = keep; return 0; }
      res = Math.min(res, 9 * h / t);
      t += Math.max(0.005, h);
    }
    list = keep;
    return clamp01(res);
  }

  /**
   * Draws `scene` into rows [top, top + rows) of `grid`, all columns. Returns `{ cells, hits }`.
   * opts: top, rows, aspect (cell height / width, 2.1), fade (0..1, a fade to black), pick, edgeInk,
   * ground (the paper colour written under every glyph), grain(x, y) (0..1, a cell's own grain),
   * steps (72), shadowSteps (16), maxT (100: how far a ray goes before it is given up as meeting nothing).
   */
  function render(grid, scene, opts = {}) {
    const o = /** @type {MarchOptions} */ ({ ...defaults, ...opts });
    W = grid.cols; top = o.top || 0; H = Math.max(0, Math.min(grid.rows - top, o.rows === undefined ? grid.rows - top : o.rows)); aspect = o.aspect || 2.1;
    const fade = o.fade === undefined ? 1 : o.fade, pick = o.pick || pickLit, edgeInk = o.edgeInk || edgeLit, ground = o.ground === undefined ? 0 : o.ground, grain = o.grain || grainOf;
    const steps = o.steps || 72, shadowSteps = o.shadowSteps || 16, maxT = o.maxT || 100, n = W * H;
    if (!depth || depth.length !== n) { depth = new Float32Array(n); ids = new Int32Array(n); glyph = new Uint32Array(n); ink = new Uint32Array(n); alb = new Uint32Array(n); shine = new Uint8Array(n); }
    shapes = scene.shapes || []; planes = scene.planes || []; topSurf = scene.top || null;
    // Which thing each shape is part of, for the outlines: its `id`, or one of its own.
    let nextId = 1 << 20;
    const idOf = new Map();
    const thing = (q) => { if (!q) return 0; if (q.id !== undefined) return q.id; let v = idOf.get(q); if (v === undefined) { v = nextId++; idOf.set(q, v); } return v; };
    cam = scene.camera;
    fw = norm3([cam.look[0] - cam.pos[0], cam.look[1] - cam.pos[1], cam.look[2] - cam.pos[2]]); rt = across(fw); up = cross(rt, fw);
    focal = (H * aspect / 2) / Math.tan((cam.fov || 40) * Math.PI / 360);
    const pos = cam.pos, lights = scene.lights || [], sun = scene.sun, amb = scene.ambient || [0.04, 0.04, 0.05];
    const fog = scene.fog || { from: Infinity, k: 0 }, vig = scene.vignette || 0, outline = scene.outline !== false;
    // (One shadow remembered for each light: sharing one between them gave every other column another light's.)
    const shadowAt = new Int32Array(lights.length).fill(-2), shadowWas = new Float32Array(lights.length);
    let hits = 0;
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        const di = cy * W + cx, sx = cx + 0.5 - W / 2, sy = (H / 2 - cy - 0.5) * aspect;
        const d = norm3([fw[0] * focal + rt[0] * sx + up[0] * sy, fw[1] * focal + rt[1] * sx + up[1] * sy, fw[2] * focal + rt[2] * sx + up[2] * sy]);
        // Where this ray crosses the flat top, if it does within its bounds.
        let tTop = Infinity;
        if (topSurf && d[1] < 0 && pos[1] > topSurf.y) { const td = (topSurf.y - pos[1]) / d[1], x = pos[0] + d[0] * td, z = pos[2] + d[2] * td; if (x > topSurf.x0 && x < topSurf.x1 && z > topSurf.z0 && z < topSurf.z1) tTop = td; }
        list = along(pos, d, Math.min(maxT, tTop + 0.01), cand, false);
        skipTop = true;
        let t = 0.01, hit = false;
        for (let k = 0; k < steps; k++) {
          const h = near(pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t);
          if (h < 0.0003 + t * 0.0011) { hit = true; break; }
          if (tTop < Infinity && t + h >= tTop) { t = tTop; hit = true; hitShape = topSurf.shape; hitPlane = null; break; }
          t += h * 0.95;
          if (t > maxT) break;
        }
        skipTop = false;
        depth[di] = hit ? t : Infinity; ids[di] = 0; glyph[di] = BLANK; ink[di] = ground; alb[di] = 0; shine[di] = 0;
        if (!hit) continue;
        hits++;
        const shape = hitShape, pl = hitPlane, p = [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t];
        ids[di] = pl ? (pl.id !== undefined ? pl.id : -1 - planes.indexOf(pl)) : thing(shape);
        // (A plane and the flat top have a normal that is known.)
        const nrm = pl ? pl.n : topSurf && shape === topSurf.shape && p[1] > topSurf.y - 0.0008 ? [0, 1, 0] : normalAt(p);
        const look = scene.surface({ p, n: nrm, shape: pl ? null : shape, plane: pl, t, x: cx, y: cy }) || {};
        const albedo = look.color ?? 0x808080;
        let lr = amb[0], lg = amb[1], lb = amb[2];
        if (!look.emit) {
          if (sun) { const s = Math.max(0, -(nrm[0] * sun.dir[0] + nrm[1] * sun.dir[1] + nrm[2] * sun.dir[2])) * (sun.power === undefined ? 1 : sun.power); lr += sun.col[0] * s; lg += sun.col[1] * s; lb += sun.col[2] * s; }
          for (let li = 0; li < lights.length; li++) {
            const L = lights[li];
            const vx = L.p[0] - p[0], vy = L.p[1] - p[1], vz = L.p[2] - p[2], dist = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, Ld = [vx / dist, vy / dist, vz / dist];
            const w = L.wrap || 0, nd = Math.max(0, (nrm[0] * Ld[0] + nrm[1] * Ld[1] + nrm[2] * Ld[2] + w) / (1 + w));     // (wrapped: light reaches a little round the side)
            if (nd <= 0) continue;
            let k = L.power * nd / (1 + (dist / L.r) * (dist / L.r) * 4);
            if (k < 0.004) continue;
            if (L.shadows) {
              // A shadow is soft: a character on the same thing as the one before it, at nearly the same depth, shares its shadow.
              const key = ids[di];
              let sv;
              if (cx % 2 === 1 && shadowAt[li] === di - 1 && ids[di - 1] === key && Math.abs(depth[di - 1] - t) < 0.01) sv = shadowWas[li];
              else sv = softShadow([p[0] + nrm[0] * 0.0015, p[1] + nrm[1] * 0.0015, p[2] + nrm[2] * 0.0015], Ld, dist - 0.012, shadowSteps);
              shadowAt[li] = di; shadowWas[li] = sv;
              k *= 0.08 + 0.92 * sv;
            }
            lr += L.col[0] * k; lg += L.col[1] * k; lb += L.col[2] * k;
          }
          // Farther is fainter, and so are the picture's edges.
          const vx2 = sx / (W / 2), vy2 = (cy + 0.5 - H / 2) / (H / 2);
          const k = Math.exp(-Math.max(0, t - fog.from) * fog.k) * fade * (1 - vig * (vx2 * vx2 * 0.7 + vy2 * vy2 * 0.5));
          lr *= k; lg *= k; lb *= k;
        }
        const lum = lr * 0.3 + lg * 0.59 + lb * 0.11, tone = lum <= 0 ? 0 : 1 - Math.exp(-lum * 1.85);
        const ch = typeof look.ch === "string" ? look.ch.codePointAt(0) : look.ch || 0;
        const r = pick({ x: cx, y: cy, tone, light: [lr, lg, lb], albedo, ramp: look.ramp || [BLANK, 0x2e, 0x3a, 0x2b, 0x23], ch, emit: look.emit || 0, own: look.own || 0, fade, grain: grain(cx, cy) });
        glyph[di] = r.ch || BLANK; ink[di] = r.fg; alb[di] = look.emit ? 0 : albedo; shine[di] = look.emit ? 1 : 0;
      }
    }
    // OUTLINES: where a thing stands in front of a different thing farther off (or of nothing), its edge is a
    // line in its own colour, and which line by which way the farther side lies.
    if (outline) {
      const farther = (a, b) => b < 0 || !isFinite(depth[b]) || (ids[b] !== ids[a] && depth[b] - depth[a] > Math.max(0.006, depth[a] * 0.025));
      for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
        const di = cy * W + cx;
        if (!isFinite(depth[di]) || shine[di]) continue;
        const fl = cx > 0 && farther(di, di - 1), fr = cx < W - 1 && farther(di, di + 1), fu = cy > 0 && farther(di, di - W), fd = cy < H - 1 && farther(di, di + W);
        if (!(fl || fr || fu || fd)) continue;
        const ex = (fr ? 1 : 0) - (fl ? 1 : 0), ey = (fd ? 1 : 0) - (fu ? 1 : 0);
        glyph[di] = (ex && ey ? (ex * ey > 0 ? "/" : "\\") : ex ? "|" : ey > 0 ? "_" : ey < 0 ? "‾" : fl && fr ? "|" : "-").codePointAt(0);
        ink[di] = edgeInk(ink[di], alb[di], fade);
      }
    }
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) { const di = cy * W + cx; grid.set(cx, top + cy, glyph[di], quantize(ink[di], 6), ground); }
    return { cells: n, hits };
  }

  /** Where a point falls in the picture last rendered: [column, row, distance] (row counted in the grid), or null behind the camera. */
  function project(p) {
    if (!cam) return null;
    const v = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]], z = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2];
    if (z <= 0.01) return null;
    const x = (v[0] * rt[0] + v[1] * rt[1] + v[2] * rt[2]) * focal / z, y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) * focal / z;
    return [Math.floor(x + W / 2), top + Math.floor(H / 2 - y / aspect), Math.hypot(v[0], v[1], v[2])];
  }
  /** Whether something `dist` away is in front of whatever the picture shows at (column, grid row). */
  function visible(x, y, dist) {
    const yy = y - top;
    if (x < 0 || yy < 0 || x >= W || yy >= H) return false;
    return dist <= depth[yy * W + x] + 0.004;
  }
  /** Loose glyphs in the scene (sparks, dust, smoke): `{ p, ch, color }` each, drawn where they fall, unless something nearer hides them. */
  function loose(grid, dots, ground) {
    let drawn = 0;
    for (const dt of dots) {
      const s = project(dt.p);
      if (!s || !visible(s[0], s[1], s[2])) continue;
      grid.set(s[0], s[1], dt.ch, dt.color, ground);
      drawn++;
    }
    return drawn;
  }
  return {
    render, project, visible, loose,
    /** The distance along each character's ray to what it shows (Infinity: nothing), row by row over the rendered rows. */
    get depth() { return depth; },
    /** Which thing each character shows (a shape's `id`, a plane's, or one made up per shape; 0: nothing). */
    get ids() { return ids; },
  };
}
