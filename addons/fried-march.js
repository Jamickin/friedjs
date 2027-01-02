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
// Units are yours, with things between about 0.01 and 100 of them in size (metres
// for a table or a room: a ray stops within a third of a millimetre of a surface,
// and gives up `maxT`, 100, away); y is up. A shape is a plain object made by
// one of the helpers below; anything else you put on it (`material`, `id`, a
// mark to draw on it) is kept and handed back on a hit. Give a shape
// `shadow: false` for something that shines and must not darken what it
// lights (a flame). `id`: shapes sharing one (the parts of a hand) are one
// thing to the outlines; without it each shape is its own.
//
// What a surface looks like is yours too. Put `color` and `ramp` on the shapes
// themselves, or give `surface(hit)`, which is called for each
// character that meets something, with `hit = { p, n, shape, plane, t, x, y }`
// (`shape` or `plane`, whichever was met; `p` the point, `t` how far along the
// ray), and returns `{ ramp, color }` -- a ramp of glyphs from dark to dense
// (fried-look's RAMPS, a string, or code points) and the colour of the thing -- or `{ ch, color }` for a fixed
// glyph (a mark, a seam) lit like the rest, or `{ ch, emit }` for something
// that shines by itself and is drawn as bright as it is, whatever the light.
// `own: k` mixes k of the thing's own colour into its lit ink (chalk, which is
// pale, holds what light there is). `local(shape, p)` gives a point in a
// shape's own frame, to find a mark on its top.
//
// `look` (a createLook from fried-look) draws it in one of fried's looks, on its
// ground. How each character's glyph and ink are chosen is replaceable: pass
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
export function plane(n, offset, data = {}) {
  // (A normal of another length says the same plane in other units, and would send the march through it.)
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return Math.abs(l - 1) < 1e-6 ? { ...data, n, offset } : { ...data, n: [n[0] / l, n[1] / l, n[2] / l], offset: offset / l };
}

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
const BLANK = 32, NONE = [];
const cp = (c) => (typeof c === "number" ? c : typeof c === "string" ? c.codePointAt(0) || BLANK : BLANK);
const WHITE = [1, 1, 1];
// (These two are fried-mesh's as well, so a light says the same thing to both.)
// A light's colour: [r, g, b] with 1 for full, or 0xRRGGBB as colours are everywhere else in fried.
export const tint = (c) => (c === undefined || c === null ? WHITE : typeof c === "number" ? [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255] : c);
// Each light with everything it needs. (A power or a reach left out made every sum with it NaN: a black picture.)
/** @param {any} L @param {number} i its place in the list, for the message */
export const lightOf = (L, i) => {
  if (!L.p || !Number.isFinite(L.p[0] + L.p[1] + L.p[2])) throw new Error(`fried: light ${i} needs p: [x, y, z], where it is (then col: [r, g, b] or 0xRRGGBB, power, and r, how far it reaches)`);
  return { p: L.p, col: tint(L.col), power: L.power ?? 1, r: L.r ?? 1, wrap: L.wrap || 0, shadows: !!L.shadows };
};
let toldEmpty = false;

/** The default glyph and ink: light picked out of a dark ground, in the light's own colour. */
export function pickLit(cell, out = { ch: 0, fg: 0 }) {
  if (cell.emit) return { ch: cell.ch || 0x2a, fg: scaleColor(cell.emit, Math.max(0.15, cell.fade)) };
  const [lr, lg, lb] = cell.light, m = Math.max(lr, lg, lb, 1e-3), tone = cell.tone;
  if (cell.ch) {
    let fg = litColor(cell.albedo, lr * (0.42 + 1.4 * tone) / m, lg * (0.42 + 1.4 * tone) / m, lb * (0.42 + 1.4 * tone) / m);
    if (cell.own) fg = mixColor(fg, cell.albedo, cell.own);
    return { ch: tone < 0.04 && !cell.own ? BLANK : cell.ch, fg };
  }
  const rp = cell.ramp, last = rp.length - 1;
  litFace(cell, LIT);
  const k = Math.floor(LIT.at + (cell.grain - 0.5) * LIT.by);
  out.ch = rp[k < 0 ? 0 : k > last ? last : k]; out.fg = LIT.fg;
  return out;
}
// What holds for a whole face: its ink, and how the grain chooses among the ramp's glyphs (fried-look's `cell.face` answers the same way).
// (Grain only where there is light to have it: the dark stays dark, not a field of dots.)
function litFace(cell, out) {
  const light = cell.light, lr = light[0], lg = light[1], lb = light[2], tone = cell.tone, dark = tone < 0.06, v = (0.2 + 1.55 * tone) / Math.max(lr, lg, lb, 1e-3);
  out.at = dark ? 0 : tone * (cell.ramp.length - 1) + 0.5; out.by = dark || !(tone > 0.14) ? 0 : 0.8; out.round = false; out.low = 0;
  out.fg = litColor(cell.albedo, lr * v, lg * v, lb * v);
  return out;
}
const LIT = { at: 0.5, by: 0.5, round: false, low: 0, fg: 0 };
Object.defineProperty(pickLit, "face", { value: litFace });
// The same in a look of fried's own (a createLook from fried-look), any of which may be on paper.
const pickLook = (look, c) => (c.emit ? { ch: c.ch || 0x2a, fg: look.shine(c.emit) } : c.ch ? { ch: c.ch, fg: look.drawn(c.albedo, c.tone, c.light) } : look.bare(c.ramp, c.albedo, c.tone, c.grain - 0.5, c.light));
const edgeLit = (fg, albedo, fade) => mixColor(fg, scaleColor(mixColor(albedo, 0xffffff, 0.25), Math.max(0.15, fade)), 0.55);

// -- the marcher -------------------------------------------------------------------------------------------
/**
 * @typedef {{ top?: number, rows?: number, aspect?: number, fade?: number, look?: any,
 *   pick?: (cell: any) => { ch: number, fg: number, bg?: number }, backing?: { on: boolean, behind: (albedo: number, tone?: number, light?: number[] | null) => number } | null, edgeInk?: (fg: number, albedo: number, fade: number) => number,
 *   ground?: number, grain?: (x: number, y: number) => number, steps?: number, shadowSteps?: number, maxT?: number }} MarchOptions
 */
/** @param {MarchOptions} [defaults] options every render starts from */
export function createMarcher(defaults = {}) {
  let depth = null, ids = null, glyph = null, ink = null, alb = null, shine = null, paper = null, W = 0, H = 0, top = 0;
  let cam = null, fw = null, rt = null, up = null, focal = 1, aspect = 2.1;
  let shapes = [], planes = [], topSurf = null, list = [], skipTop = false, hitShape = null, hitPlane = null;
  const cand = [], shadowCand = [], close = [];
  // The shapes as this render sees them: records that all have the same fields, kept from frame to frame. Yours
  // carry whatever you put on them, and reading objects of many layouts is most of what a step along a ray costs.
  const records = [];
  let topRec = null;
  function record(q, i) {
    const o = records[i] || (records[i] = { k: 0, cx: 0, cy: 0, cz: 0, br: 0, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, cs: 0, sn: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, inv: 0, r: 0, h: 0, hx: 0, hy: 0, hz: 0, rr: 0, M: null, shadow: true, src: null });
    o.k = q.k; o.cx = q.cx; o.cy = q.cy; o.cz = q.cz; o.br = q.br; o.shadow = q.shadow !== false; o.src = q; o.M = null;
    if (q.k === CAP) { o.ax = q.ax; o.ay = q.ay; o.az = q.az; o.bx = q.bx; o.by = q.by; o.bz = q.bz; o.inv = q.inv; o.r = q.r; return o; }
    o.x = q.x; o.y = q.y; o.z = q.z;
    if (q.k === ELL) { o.rx = q.rx; o.ry = q.ry; o.rz = q.rz; o.cs = q.cs; o.sn = q.sn; }
    else if (q.k === BOX) { o.hx = q.hx; o.hy = q.hy; o.hz = q.hz; o.rr = q.rr; o.M = q.M; }
    else { o.r = q.r; o.h = q.h; }
    return o;
  }

  // The nearest surface to a point, among the planes, `top`'s shape and the shapes in `list`.
  function near(px, py, pz) {
    let best = Infinity; hitShape = null; hitPlane = null;
    for (let i = 0; i < planes.length; i++) { const q = planes[i], n = q.n, d = n[0] * px + n[1] * py + n[2] * pz - q.offset; if (d < best) { best = d; hitPlane = q; } }
    if (topSurf && !(skipTop && py > topSurf.y && px > topSurf.x0 && px < topSurf.x1 && pz > topSurf.z0 && pz < topSurf.z1)) {
      const d = distance(topRec, px, py, pz); if (d < best) { best = d; hitShape = topRec; hitPlane = null; }
    }
    for (let i = 0; i < list.length; i++) {
      const q = list[i], dx = px - q.cx, dy = py - q.cy, dz = pz - q.cz, reach = best + q.br;
      if (reach <= 0 || dx * dx + dy * dy + dz * dz >= reach * reach) continue;
      const d = distance(q, px, py, pz);
      if (d < best) { best = d; hitShape = q; hitPlane = null; }
    }
    return best;
  }
  // The shapes whose spheres a ray from (ox, oy, oz) along (dx, dy, dz) passes through within `far`.
  function along(ox, oy, oz, dx, dy, dz, far, out, forShadow) {
    out.length = 0;
    for (let i = 0; i < shapes.length; i++) {
      const q = shapes[i];
      if (forShadow && !q.shadow) continue;
      const vx = q.cx - ox, vy = q.cy - oy, vz = q.cz - oz, tca = vx * dx + vy * dy + vz * dz;
      if (tca < -q.br || tca - q.br > far) continue;
      if (vx * vx + vy * vy + vz * vz - tca * tca <= q.br * q.br) out.push(q);
    }
    return out;
  }
  // The way a surface faces at (x, y, z), `h` from it. Only the shapes that could be the nearest thing within the
  // few hair's breadths the four looks are apart are looked at.
  function normalAt(x, y, z, h) {
    const keep = list, e = 0.0006, reach = Math.max(0, h) + 0.0025;
    close.length = 0;
    for (let i = 0; i < shapes.length; i++) { const q = shapes[i], dx = x - q.cx, dy = y - q.cy, dz = z - q.cz, k = reach + q.br; if (dx * dx + dy * dy + dz * dz <= k * k) close.push(q); }
    list = close;
    const a = near(x + e, y - e, z - e), b = near(x - e, y - e, z + e), c = near(x - e, y + e, z - e), d = near(x + e, y + e, z + e);
    list = keep;
    return norm3([a - b - c + d, -a - b + c + d, -a + b - c + d]);
  }
  function softShadow(px, py, pz, lx, ly, lz, far, steps) {
    const keep = list; list = along(px, py, pz, lx, ly, lz, far, shadowCand, true);
    let res = 1, t = 0.004;
    for (let i = 0; i < steps && t < far; i++) {
      const h = near(px + lx * t, py + ly * t, pz + lz * t);
      if (h < 0.0004) { list = keep; return 0; }
      res = Math.min(res, 9 * h / t);
      t += Math.max(0.005, h);
    }
    list = keep;
    return clamp01(res);
  }

  /**
   * Draws `scene` into rows [top, top + rows) of `grid`, all columns. Returns `{ cells, hits }`.
   * opts: top, rows, aspect (cell height / width, 2.1), fade (0..1, a fade to black), look (a createLook:
   * its glyphs, inks and ground), pick, edgeInk,
   * ground (the paper colour written under every glyph), grain(x, y) (0..1, a cell's own grain),
   * steps (72), shadowSteps (16), maxT (100: how far a ray goes before it is given up as meeting nothing).
   */
  function render(grid, scene, opts = {}) {
    const o = /** @type {MarchOptions} */ ({ ...defaults, ...opts });
    W = grid.cols; top = o.top || 0; H = Math.max(0, Math.min(grid.rows - top, o.rows === undefined ? grid.rows - top : o.rows)); aspect = o.aspect || 2.1;
    const fade = o.fade === undefined ? 1 : o.fade, lk = o.look || null, pick = o.pick || (lk ? (c) => pickLook(lk, c) : pickLit), edgeInk = o.edgeInk || (lk ? (fg, albedo) => lk.drawn(albedo, 0.55) : edgeLit), ground = o.ground !== undefined ? o.ground : lk ? lk.ground : 0, grain = o.grain || grainOf;
    const steps = o.steps || 72, shadowSteps = o.shadowSteps || 16, maxT = o.maxT || 100, n = W * H;
    if (!depth || depth.length !== n) { depth = new Float32Array(n); ids = new Int32Array(n); glyph = new Uint32Array(n); ink = new Uint32Array(n); alb = new Uint32Array(n); shine = new Uint8Array(n); }
    const backing = o.backing && o.backing.on ? o.backing : null;      // (fried-backing: some of each surface's own colour behind its characters)
    if (backing && (!paper || paper.length !== n)) paper = new Uint32Array(n);
    const given = scene.shapes || [];
    shapes.length = 0;
    for (let i = 0; i < given.length; i++) shapes.push(record(given[i], i + 1));
    planes = scene.planes || []; topSurf = scene.top || null;
    topRec = topSurf ? record(topSurf.shape, 0) : null;
    // Which thing each shape is part of, for the outlines: its `id`, or one of its own.
    let nextId = 1 << 20;
    const idOf = new Map();
    // (An id may be a name, "stone": the outlines and `ids` work on numbers, so a name is given one.)
    const thing = (q) => { if (typeof q.id === "number") return q.id; if (q.id !== undefined) q = q.id; let v = idOf.get(q); if (v === undefined) { v = nextId++; idOf.set(q, v); } return v; };
    cam = scene.camera;
    if (!cam || !cam.pos || !cam.look) throw new Error("fried-march: a scene needs camera: { pos: [x, y, z], look: [x, y, z], fov }");
    fw = norm3([cam.look[0] - cam.pos[0], cam.look[1] - cam.pos[1], cam.look[2] - cam.pos[2]]); rt = across(fw); up = cross(rt, fw);
    focal = (H * aspect / 2) / Math.tan((cam.fov || 40) * Math.PI / 360);
    const pos = cam.pos, lights = (scene.lights || []).map(lightOf), sun = scene.sun ? { ...scene.sun, col: tint(scene.sun.col) } : null, amb = scene.ambient || [0.04, 0.04, 0.05];
    const fog = scene.fog || { from: Infinity, k: 0 }, vig = scene.vignette || 0, outline = scene.outline !== false;
    // (One shadow remembered for each light: sharing one between them gave every other column another light's.)
    const shadowAt = new Int32Array(lights.length).fill(-2), shadowWas = new Float32Array(lights.length);
    let hits = 0;
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        const di = cy * W + cx, sx = cx + 0.5 - W / 2, sy = (H / 2 - cy - 0.5) * aspect;
        let dx = fw[0] * focal + rt[0] * sx + up[0] * sy, dy = fw[1] * focal + rt[1] * sx + up[1] * sy, dz = fw[2] * focal + rt[2] * sx + up[2] * sy;
        const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        dx /= dl; dy /= dl; dz /= dl;
        // Where this ray crosses the flat top, if it does within its bounds.
        let tTop = Infinity;
        if (topSurf && dy < 0 && pos[1] > topSurf.y) { const td = (topSurf.y - pos[1]) / dy, x = pos[0] + dx * td, z = pos[2] + dz * td; if (x > topSurf.x0 && x < topSurf.x1 && z > topSurf.z0 && z < topSurf.z1) tTop = td; }
        list = along(pos[0], pos[1], pos[2], dx, dy, dz, Math.min(maxT, tTop + 0.01), cand, false);
        skipTop = true;
        let t = 0.01, h = 0, hit = false;
        for (let k = 0; k < steps; k++) {
          h = near(pos[0] + dx * t, pos[1] + dy * t, pos[2] + dz * t);
          if (h < 0.0003 + t * 0.0011) { hit = true; break; }
          if (tTop < Infinity && t + h >= tTop) { t = tTop; h = 0; hit = true; hitShape = topRec; hitPlane = null; break; }
          t += h * 0.95;
          if (t > maxT) break;
        }
        skipTop = false;
        if (!hit && t <= maxT) {
          // Out of steps: a ray that skims a floor closes on it by ever smaller ones, and used to give up, so the
          // floor stopped short of the horizon with whatever stood on it cut off at the feet. Where it meets a flat
          // surface is known outright; up to there only the shapes can be in the way.
          let tFlat = Infinity, flat = null;
          for (let i = 0; i < planes.length; i++) { const n = planes[i].n, den = n[0] * dx + n[1] * dy + n[2] * dz, td = den < 0 ? (planes[i].offset - n[0] * pos[0] - n[1] * pos[1] - n[2] * pos[2]) / den : Infinity; if (td < tFlat && td > 0) { tFlat = td; flat = planes[i]; } }
          const keep = planes, end = Math.min(maxT, tFlat);
          planes = NONE;
          for (let k = 0; k < steps * 4 && t < end; k++) {
            h = near(pos[0] + dx * t, pos[1] + dy * t, pos[2] + dz * t);
            if (h < 0.0003 + t * 0.0011) { hit = true; break; }
            t += h * 0.95;
          }
          planes = keep;
          if (!hit && t >= tFlat && tFlat <= maxT) { t = tFlat; h = 0; hit = true; hitShape = null; hitPlane = flat; }
        }
        depth[di] = hit ? t : Infinity; ids[di] = 0; glyph[di] = BLANK; ink[di] = ground; alb[di] = 0; shine[di] = 0;
        if (!hit) continue;
        hits++;
        const shape = hitShape ? hitShape.src : null, pl = hitPlane, p = [pos[0] + dx * t, pos[1] + dy * t, pos[2] + dz * t];
        ids[di] = pl ? (pl.id !== undefined ? thing(pl) : -1 - planes.indexOf(pl)) : thing(shape);
        // (A plane and the flat top have a normal that is known.)
        const nrm = pl ? pl.n : topSurf && shape === topSurf.shape && p[1] > topSurf.y - 0.0008 ? [0, 1, 0] : normalAt(p[0], p[1], p[2], h);
        const own = pl || shape, look = scene.surface ? scene.surface({ p, n: nrm, shape: pl ? null : shape, plane: pl, t, x: cx, y: cy }) || {} : own;
        const albedo = look.color ?? 0x808080;
        let lr = amb[0], lg = amb[1], lb = amb[2];
        if (!look.emit) {
          if (sun) { const s = Math.max(0, -(nrm[0] * sun.dir[0] + nrm[1] * sun.dir[1] + nrm[2] * sun.dir[2])) * (sun.power === undefined ? 1 : sun.power); lr += sun.col[0] * s; lg += sun.col[1] * s; lb += sun.col[2] * s; }
          for (let li = 0; li < lights.length; li++) {
            const L = lights[li];
            const vx = L.p[0] - p[0], vy = L.p[1] - p[1], vz = L.p[2] - p[2], dist = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, lx = vx / dist, ly = vy / dist, lz = vz / dist;
            const w = L.wrap, nd = Math.max(0, (nrm[0] * lx + nrm[1] * ly + nrm[2] * lz + w) / (1 + w));     // (wrapped: light reaches a little round the side)
            if (nd <= 0) continue;
            let k = L.power * nd / (1 + (dist / L.r) * (dist / L.r) * 4);
            if (k < 0.004) continue;
            if (L.shadows) {
              // A shadow is soft: a character on the same thing as the one before it, at nearly the same depth, shares its shadow.
              const key = ids[di];
              let sv;
              if (cx % 2 === 1 && shadowAt[li] === di - 1 && ids[di - 1] === key && Math.abs(depth[di - 1] - t) < 0.01) sv = shadowWas[li];
              else sv = softShadow(p[0] + nrm[0] * 0.0015, p[1] + nrm[1] * 0.0015, p[2] + nrm[2] * 0.0015, lx, ly, lz, dist - 0.012, shadowSteps);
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
        const ch = look.ch ? cp(look.ch) : 0;
        const cell = { x: cx, y: cy, tone, light: [lr, lg, lb], albedo, ramp: look.ramp || [BLANK, 0x2e, 0x3a, 0x2b, 0x23], ch, emit: look.emit || 0, own: look.own || 0, fade, grain: grain(cx, cy) }, r = pick(cell);
        if (backing) paper[di] = r.bg !== undefined ? r.bg : lk && lk.mono ? backing.behind(r.fg, look.emit ? 0.6 : cell.tone) : look.emit ? backing.behind(look.emit, 0.6) : backing.behind(cell.albedo, cell.tone, cell.light);
        glyph[di] = cp(r.ch) || BLANK; ink[di] = r.fg; alb[di] = look.emit ? 0 : albedo; shine[di] = look.emit ? 1 : 0;
      }
    }
    // (Nothing drawn, and nothing could have been: say why, once, instead of a blank screen.)
    if (!hits && n && shapes.length && !toldEmpty) {
      const same = cam.pos[0] === cam.look[0] && cam.pos[1] === cam.look[1] && cam.pos[2] === cam.look[2];
      const nearest = shapes.reduce((m, q) => Math.min(m, Math.hypot(q.cx - pos[0], q.cy - pos[1], q.cz - pos[2]) - q.br), Infinity);
      if (same || nearest > maxT) {
        toldEmpty = true;
        console.warn(same ? "fried-march: the camera's pos and look are the same point, so it looks nowhere and nothing is drawn" : `fried-march: nothing is drawn: the nearest shape is ${Math.round(nearest)} away and a ray gives up at maxT (${maxT}). Pass a larger maxT, or build the scene in larger units (metres, not millimetres)`);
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
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) { const di = cy * W + cx; grid.set(cx, top + cy, glyph[di], quantize(ink[di], 6), backing && isFinite(depth[di]) ? paper[di] : ground); }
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
