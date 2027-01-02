// fried-mesh.js -- optional addon: 3D models made of triangles (an STL file)
// drawn in character cells.
//
// fried-march draws a scene built from signed distance shapes: spheres,
// boxes, capsules. A model someone made in a modelling program or a slicer
// is not that: it is a list of triangles, usually in an STL file, often tens
// of thousands of them. This addon reads one and draws it into a fried-grid
// the way fried draws everything else: each character takes the glyph for
// how much light falls on the surface it shows, outlines where the model
// stands in front of what is behind it and along its sharp edges, and turns
// in steps (`stepAngle`), never smoothly.
//
//   import { readStl, meshInfo, orbitCamera, stepAngle, createMeshRenderer } from "./fried-mesh.js";
//   const mesh = readStl(new Uint8Array(await file.arrayBuffer()));   // binary or text STL; Z up in the file, Y up here
//   const info = meshInfo(mesh);                                       // size, volume, area, triangle count
//   const r = createMeshRenderer();
//   // each frame:
//   const camera = orbitCamera(info, { yaw: stepAngle(seconds), pitch: 25, cols: grid.cols, rows: grid.rows });
//   r.render(grid, { camera, meshes: [{ mesh, color: 0xc8a060 }] }, { look: createLook("colour") });
//
// It uses the camera fried-march uses (createCamera), so a model and a
// marched scene seen from one camera line up, and keeps its depth and which
// model each character shows (`depth`, `ids`) as fried-march does.
//
// Units are the file's own (millimetres for a print). Plain data and
// arithmetic: runs in Node.

import { mixColor, scaleColor, quantize, TRANSPARENT } from "./fried-grid.js";
import { createCamera, pickLit, lightOf, tint } from "./fried-march.js";
import { edgeGlyph } from "./fried-raster.js";
import { RAMPS } from "./fried-look.js";

const BLANK = 32;
const ON = new Float64Array(9);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// -- reading -------------------------------------------------------------------------------------------------

/**
 * @typedef {{ name: string, triangles: number, positions: Float32Array, normals: Float32Array,
 *   min: number[], max: number[], uv?: ArrayLike<number> }} Mesh
 */

/**
 * A mesh from a flat list of triangle corners (nine numbers a triangle: x, y, z three times), already Y up.
 * Each triangle's normal is worked out from its corners (files often leave theirs at zero); a triangle with
 * no area gets a zero normal and is never drawn. `uv`: where each corner lies in a picture, two numbers a corner, for fried-maps.
 * @param {ArrayLike<number>} positions
 * @param {{ name?: string, uv?: ArrayLike<number> | null }} [options]
 * @returns {Mesh}
 */
export function createMesh(positions, options = {}) {
  const triangles = Math.floor(positions.length / 9);
  const p = positions instanceof Float32Array && positions.length === triangles * 9 ? positions : Float32Array.from(Array.prototype.slice.call(positions, 0, triangles * 9));
  const normals = new Float32Array(triangles * 3);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) { const v = p[o + k + a]; if (v < min[a]) min[a] = v; if (v > max[a]) max[a] = v; }
    const ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2];
    const vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l > 0) { normals[t * 3] = nx / l; normals[t * 3 + 1] = ny / l; normals[t * 3 + 2] = nz / l; }
  }
  if (!triangles) { min.fill(0); max.fill(0); }
  return { name: options.name || "", triangles, positions: p, normals, min, max, ...(options.uv ? { uv: options.uv } : null) };
}

/**
 * Reads an STL file, binary or text. `up: "z"` (the default) is how printers and slicers write them: the file's Z
 * becomes Y here (x, y, z -> x, z, -y, a quarter turn, so the triangles keep their winding). `up: "y"` leaves the
 * corners as they are. Throws an Error if the bytes are not an STL.
 * @param {Uint8Array | ArrayBuffer | ArrayBufferView} bytes
 * @param {{ up?: "z" | "y" }} [options]
 * @returns {Mesh}
 */
export function readStl(bytes, options = {}) {
  const zUp = (options.up || "z") === "z";
  if (typeof bytes === "string") bytes = new TextEncoder().encode(bytes);
  if (!bytes || (bytes.byteLength === undefined && !Array.isArray(bytes))) throw new Error("readStl: give it the file's bytes, a Uint8Array or an ArrayBuffer: readStl(await file.arrayBuffer())");
  const u8 = bytes instanceof Uint8Array ? bytes : ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
  let name = "", out;
  // Binary: an 80-byte header, a count, 50 bytes a triangle. (Some binary files start "solid" too, so the size decides.)
  const count = u8.length >= 84 ? new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(80, true) : -1;
  // Exactly that long: binary for certain. Longer (some programs add a few bytes) or shorter (cut off): binary
  // too, unless it reads like the text kind.
  const isText = /^\s*solid[\s\S]*?(facet|endsolid)/i.test(new TextDecoder().decode(u8.subarray(0, 4096)));
  const room = Math.floor((u8.length - 84) / 50);
  // (Where the count should be, four letters: text of some other kind, most often a page saying "not found".)
  const letters = u8.length >= 84 && u8.subarray(80, 84).every((c) => (c >= 32 && c < 127) || c === 9 || c === 10 || c === 13);
  if (count > 0 && !isText && !letters && room < count && room > 0 && header(u8, true)) throw new Error(`readStl: the file is cut short (it says ${count} triangles and holds ${room})`);
  if (count >= 0 && (u8.length === 84 + count * 50 || (count > 0 && !isText && room >= count))) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    out = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) { const b = 84 + t * 50 + 12; for (let k = 0; k < 9; k++) out[t * 9 + k] = dv.getFloat32(b + k * 4, true); }
    name = header(u8);
  } else {
    const text = new TextDecoder().decode(u8);
    const head = /^\s*solid[ \t]*([^\r\n]*)/i.exec(text);
    if (!head) throw new Error("readStl: not an STL file (no binary triangle count that fits, and no \"solid\" at the start)");
    name = head[1].replace(/\s*facet\s+normal[^]*/i, "").trim();
    const nums = [];
    // (From the first facet on, and past the lines that name it: a model may be called "vertex test".)
    const re = /(?:end)?solid[^\r\n]*|vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)/gi;
    re.lastIndex = Math.max(0, text.search(/facet\s+normal/i));
    let m;
    while ((m = re.exec(text))) if (m[1] !== undefined) nums.push(+m[1], +m[2], +m[3]);
    if (nums.length % 9 || nums.some((v) => !Number.isFinite(v))) throw new Error("readStl: a text STL whose vertices do not come in whole, numeric triangles");
    if (!/endsolid/i.test(text)) {
      if (!nums.length) throw new Error("readStl: no triangles in it (a damaged file, or not an STL)");
      console.warn(`readStl: "${name}" has no endsolid line: the file may be cut short (${nums.length / 9} triangles read)`);
    }
    out = Float32Array.from(nums);
  }
  // One wild corner makes the whole model a dot in its own box, or its sizes NaN.
  for (let i = 0; i < out.length; i++) if (!(Math.abs(out[i]) < 1e12)) throw new Error(`readStl: corner ${Math.floor(i / 3)} is nowhere sensible (${out[i]}): a damaged file`);
  if (zUp) for (let i = 0; i < out.length; i += 3) { const y = out[i + 1]; out[i + 1] = out[i + 2]; out[i + 2] = -y + 0; }     // (+ 0: no minus zeros)
  return createMesh(out, { name });
}
// The printable start of a binary STL's header, as its name.
/** @returns {any} its name, or with `any` whether it looks like a header at all (text, or empty) */
function header(u8, any = false) {
  if (any) return u8.subarray(0, 80).every((c) => c === 0 || (c >= 32 && c < 127));
  let s = "";
  for (let i = 0; i < 80; i++) { const c = u8[i]; if (c < 32 || c > 126) break; s += String.fromCharCode(c); }
  return s.replace(/^solid\b/, "").trim();
}

/**
 * Writes a mesh as a binary STL (Y up here back to Z up in the file unless `up: "y"`): to save one made in code.
 * @param {Mesh} mesh
 * @param {{ up?: "z" | "y", name?: string }} [options]
 * @returns {Uint8Array}
 */
export function writeStl(mesh, options = {}) {
  const zUp = (options.up || "z") === "z", n = mesh.triangles, out = new Uint8Array(84 + n * 50), dv = new DataView(out.buffer);
  // (Not starting "solid": many programs take that for the text kind. And plain letters only.)
  const name = (options.name || mesh.name || "fried").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^ -~]/g, "?").replace(/^\s*solid/i, "a $&").slice(0, 80);
  for (let i = 0; i < name.length; i++) out[i] = name.charCodeAt(i);
  dv.setUint32(80, n, true);
  const P = mesh.positions, N = mesh.normals;
  // (back to the file's axes: x, y, z here -> x, -z, y there)
  const put = (o, x, y, z) => { if (zUp) { dv.setFloat32(o, x, true); dv.setFloat32(o + 4, -z, true); dv.setFloat32(o + 8, y, true); } else { dv.setFloat32(o, x, true); dv.setFloat32(o + 4, y, true); dv.setFloat32(o + 8, z, true); } };
  for (let t = 0; t < n; t++) {
    const b = 84 + t * 50;
    put(b, N[t * 3], N[t * 3 + 1], N[t * 3 + 2]);
    for (let k = 0; k < 3; k++) put(b + 12 + k * 12, P[t * 9 + k * 3], P[t * 9 + k * 3 + 1], P[t * 9 + k * 3 + 2]);
  }
  return out;
}

const CLOSED_LIMIT = 1000000;       // (some 60 MB of working memory at that size, let go of at once)
const pow2 = (v) => { let p = 16; while (p < v) p *= 2; return p; };

// Whether every edge belongs to exactly two triangles. Corners are matched to a millionth of the model's size, so
// a seam worked out twice in floats still meets: a corner's place is the small box it falls in, or the one next
// door when it lies against the side between them. Numbers in flat tables, not strings in a Map: a tenth of the time.
function isClosed(mesh) {
  const P = mesh.positions, n = mesh.triangles, [mx, my, mz] = mesh.min;
  const inv = 1 / Math.max(Math.hypot(mesh.max[0] - mx, mesh.max[1] - my, mesh.max[2] - mz) * 1e-6, 1e-12), near = 0.1;
  // A closed model has at most three edges for every two triangles, and no more corners than that: more, and it is open.
  const most = Math.floor(n * 1.5), vMask = pow2(n * 2) - 1, table = new Int32Array(vMask + 1), X = new Int32Array(most + 1), Y = new Int32Array(most + 1), Z = new Int32Array(most + 1);
  const eMask = pow2(n * 2.5) - 1, ends = new Float64Array(eMask + 1), uses = new Uint8Array(eMask + 1);
  let corners = 0, edges = 0, pairs = 0;
  // The number of the corner in box (x, y, z): 0 if there is none, or a new one with \`add\`.
  const corner = (x, y, z, add) => {
    let i = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    for (i = Math.imul(i ^ (i >>> 15), 0x2c1b3c6d) >>> 7 & vMask; table[i]; i = (i + 1) & vMask) { const v = table[i]; if (X[v] === x && Y[v] === y && Z[v] === z) return v; }
    if (!add || corners >= most) return 0;
    table[i] = ++corners; X[corners] = x; Y[corners] = y; Z[corners] = z;
    return corners;
  };
  const find = (o) => {
    const fx = (P[o] - mx) * inv, fy = (P[o + 1] - my) * inv, fz = (P[o + 2] - mz) * inv, x = Math.floor(fx), y = Math.floor(fy), z = Math.floor(fz);
    const v = corner(x, y, z, false);
    if (v) return v;
    const x0 = Math.floor(fx - near), x1 = Math.floor(fx + near), y0 = Math.floor(fy - near), y1 = Math.floor(fy + near), z0 = Math.floor(fz - near), z1 = Math.floor(fz + near);
    if (x0 !== x1 || y0 !== y1 || z0 !== z1) for (let xx = x0; xx <= x1; xx++) for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) { const w = corner(xx, yy, zz, false); if (w) return w; }
    return corner(x, y, z, true);
  };
  const k = [0, 0, 0];
  for (let t = 0; t < n; t++) {
    for (let c = 0; c < 3; c++) if (!(k[c] = find(t * 9 + c * 3))) return false;
    if (k[0] === k[1] || k[1] === k[2] || k[2] === k[0]) continue;      // a sliver with two corners in one place has no sides
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3], lo = a < b ? a : b, hi = a < b ? b : a, id = lo * (most + 1) + hi;
      let i = Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b);
      for (i = (i ^ (i >>> 13)) & eMask; uses[i] && ends[i] !== id; i = (i + 1) & eMask);
      if (!uses[i]) { if (++edges > most) return false; ends[i] = id; uses[i] = 1; }
      else if (uses[i] === 1) { uses[i] = 2; pairs++; }
      else return false;
    }
  }
  return edges > 0 && pairs === edges;
}

/**
 * What a model is: its triangle count, its box (`min`, `max`, `size`, `centre`), the radius of the sphere round
 * its middle (the farthest corner from it), and its volume and surface area in the file's units (cubic and square millimetres for a print). The
 * volume is only right for a closed model (`closed`: every edge shared by exactly two triangles).
 * @param {Mesh} mesh
 */
export function meshInfo(mesh) {
  const P = mesh.positions, n = mesh.triangles;
  let vol = 0, area = 0;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    area += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
  }
  const closed = n > 0 && n <= CLOSED_LIMIT && isClosed(mesh);
  const size = [mesh.max[0] - mesh.min[0], mesh.max[1] - mesh.min[1], mesh.max[2] - mesh.min[2]];
  const centre = [(mesh.max[0] + mesh.min[0]) / 2, (mesh.max[1] + mesh.min[1]) / 2, (mesh.max[2] + mesh.min[2]) / 2];
  // (The farthest corner from the middle: a die fits a smaller sphere than its box does.)
  let r2 = 0;
  for (let i = 0; i < P.length; i += 3) { const dx = P[i] - centre[0], dy = P[i + 1] - centre[1], dz = P[i + 2] - centre[2], d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
  return { triangles: n, min: mesh.min.slice(), max: mesh.max.slice(), size, centre, radius: Math.sqrt(r2), volume: Math.abs(vol), area, closed };
}

// -- the camera ----------------------------------------------------------------------------------------------

/**
 * The angle a model has turned to after `seconds`, in whole steps: `step` degrees, `fps` steps a second. fried
 * turns things the way an old machine would, a jump at a time. With `smooth` (fried-smooth's setting) it is on its way
 * from one to the next, as fast round as before.
 * @param {number} seconds
 * @param {{ step?: number, fps?: number, smooth?: { value: number, steps(time: number, rate: number): number } | null }} [options]
 */
export function stepAngle(seconds, options = {}) {
  const step = options.step || 15, fps = options.fps || 4;
  return ((options.smooth && options.smooth.value > 0 ? options.smooth.steps(Math.max(0, seconds), fps) : Math.floor(Math.max(0, seconds) * fps)) * step) % 360;
}

/**
 * A camera (`{ pos, look, fov }`, as fried-march and createMeshRenderer take it) circling a model's middle:
 * `yaw` degrees round it (0 looks from the front, +Z), `pitch` degrees above it (kept within 85), far enough back
 * that the whole model fits in `cols` x `rows` cells with `margin` to spare. `info` is meshInfo's (or anything
 * with `centre` and `radius`).
 * @param {{ centre: number[], radius: number }} info
 * @param {{ yaw?: number, pitch?: number, fov?: number, margin?: number, cols?: number, rows?: number, aspect?: number }} [options]
 */
export function orbitCamera(info, options = {}) {
  const yaw = (options.yaw || 0) * Math.PI / 180, pitch = clamp(options.pitch === undefined ? 25 : options.pitch, -85, 85) * Math.PI / 180;
  const fov = options.fov || 35, margin = options.margin || 1.06, aspect = options.aspect || 2.1;
  const cols = options.cols || 80, rows = options.rows || 40;
  const tv = Math.tan(fov * Math.PI / 360), th = tv * cols / (rows * aspect);
  const half = Math.atan(Math.min(tv, th));
  const r = Math.max(info.radius, 1e-6) * margin, dist = r / Math.sin(half);
  const c = info.centre;
  return { pos: [c[0] + dist * Math.sin(yaw) * Math.cos(pitch), c[1] + dist * Math.sin(pitch), c[2] + dist * Math.cos(yaw) * Math.cos(pitch)], look: c.slice(), fov };
}

// -- drawing -------------------------------------------------------------------------------------------------

const edgeLit = (fg, albedo, fade) => mixColor(fg, scaleColor(mixColor(albedo, 0xffffff, 0.25), Math.max(0.15, fade)), 0.55);
const grainOf = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/**
 * Grain that lies on the ground and goes past with it, 0 to 1, for a `grain` or a `pick` of a game's own: at (x, y, z), `away` from the eye. Patches of 45 cm close by, twice as
 * large from 13 on, and twice as large again at 52, 104, 208 and so on, or far ground would only flicker. Not all of it at one line: round each of those, patch by patch. So ground that
 * is seen straight down, all of it as far off, doesn't roll its dice anew when the camera drifts a hand's breadth. high: other grain every 1 / high upwards, for walls. fried-card's rules have the same sum.
 */
export function groundGrain(x, y, z, away, high = 0) {
  const u = Math.log2(away / 26), line = u < 0 ? -1 : Math.max(1, Math.floor(u + 0.5)), over = (u - line) / SOFT + 0.5, wide = line < 0 ? 1.15 : 1.15 / 2 ** line;
  let k = wide * 2; if (over >= 1 || (over > 0 && patch(Math.floor(x * wide + 0.002), Math.floor(z * wide + 0.002), 977) < over)) k = wide;
  // (A little to one side: a floor or a wall that lies exactly on a line between two patches is in one of them, however the sums are rounded.)
  return patch(Math.floor(x * k + 0.002), Math.floor(z * k + 0.002), Math.floor(y * high + 0.02));
}
const SOFT = 0.3;
const patch = (x, z, y) => { let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(y, 2147483)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 8) / 16777216; };

// For a picture seen from behind a mirror: how near its glass lies at each character (three numbers: 1/depth is even across the screen), and the
// way it faces. What lies before the glass isn't in it, nor the back of what faces its way (the ground, from below).
let FLOOR = null;

// One triangle of model m, its corners on the screen and 1/depth at each (in ON): onto the characters whose middles it covers, nearest kept.
function lay(m, t, inv, tri, mid, W, H, cull) {
  const x0 = ON[0], y0 = ON[1], i0 = ON[2], x1 = ON[3], y1 = ON[4], i1 = ON[5], x2 = ON[6], y2 = ON[7], i2 = ON[8];
  const left = Math.max(0, Math.ceil((x0 < x1 ? (x0 < x2 ? x0 : x2) : x1 < x2 ? x1 : x2) - 0.5)), right = Math.min(W - 1, Math.floor((x0 > x1 ? (x0 > x2 ? x0 : x2) : x1 > x2 ? x1 : x2) - 0.5));
  if (!(left <= right)) return;
  const high = Math.max(0, Math.ceil((y0 < y1 ? (y0 < y2 ? y0 : y2) : y1 < y2 ? y1 : y2) - 0.5)), low = Math.min(H - 1, Math.floor((y0 > y1 ? (y0 > y2 ? y0 : y2) : y1 > y2 ? y1 : y2) - 0.5));
  if (!(high <= low)) return;
  let area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(area) < 1e-12) return;
  // (Screen y runs down, so a triangle wound counter-clockwise toward the eye has a negative area here.)
  if (cull && area > 0) return;
  const s = area > 0 ? 1 : -1; area *= s;
  const a0 = x2 - x1, b0 = y2 - y1, a1 = x0 - x2, b1 = y0 - y2, a2 = x1 - x0, b2 = y1 - y0, wide = right - left > 3;
  for (let cy = high; cy <= low; cy++) {
    const py = cy + 0.5, k0 = a0 * (py - y1), k1 = a1 * (py - y2);
    let from = left, to = right;
    // Where this row enters and leaves the triangle, a character to spare on both sides: the test below still decides.
    if (wide) {
      let lo = -Infinity, hi = Infinity;
      if (b0 !== 0) { const x = x1 + k0 / b0; if (b0 * s > 0) hi = x; else lo = x; }
      if (b1 !== 0) { const x = x2 + k1 / b1; if (b1 * s > 0) { if (x < hi) hi = x; } else if (x > lo) lo = x; }
      if (b2 !== 0) { const x = x0 + a2 * (py - y0) / b2; if (b2 * s > 0) { if (x < hi) hi = x; } else if (x > lo) lo = x; }
      if (lo - 1.5 > from) from = Math.floor(lo - 0.5);
      if (hi + 0.5 < to) to = Math.ceil(hi + 0.5);
    }
    for (let cx = from, i = cy * W + from; cx <= to; cx++, i++) {
      const px = cx + 0.5, w0 = s * (k0 - b0 * (px - x1));
      if (w0 < 0) continue;
      const w1 = s * (k1 - b1 * (px - x2));
      if (w1 < 0) continue;
      const w2 = area - w0 - w1;
      if (w2 < 0) continue;
      const z = (w0 * i0 + w1 * i1 + w2 * i2) / area;
      if (z <= inv[i]) continue;
      if (FLOOR && z >= FLOOR[0] * px + FLOOR[1] * py + FLOOR[2]) continue;
      inv[i] = z; tri[i] = t; mid[i] = m;
    }
  }
}

// What a picture is seen with is handed on as a list of numbers, E: the eye (0), ahead (3), right (6), up (9), focal (12), the middle of
// the picture in characters (13, 14), a character's height over its width (15), and how near the eye things are cut off (16). A number
// with a fraction that is handed on by itself, or changed inside a closure, is put in a box of its own each time, and the box thrown away.
const AT = new Float64Array(15), NEAR = new Float64Array(12);

// Model m's triangles onto the characters of the picture.
function place(m, mesh, E, { depth: inv, tri, mid }, W, H, cull, wanted) {
  const px0 = E[0], py0 = E[1], pz0 = E[2], fx = E[3], fy = E[4], fz = E[5], rx = E[6], ry = E[7], rz = E[8], ux = E[9], uy = E[10], uz = E[11], focal = E[12], midX = E[13], midY = E[14], aspect = E[15];
  const P = mesh.positions, N = mesh.normals, n = mesh.triangles, edge = W - 0.5, under = H - 0.5;
  for (let t = 0, o = 0; t < n; t++, o += 9) {
    if (N[t * 3] === 0 && N[t * 3 + 1] === 0 && N[t * 3 + 2] === 0) continue;
    if (FLOOR && N[t * 3] * FLOOR[3] + N[t * 3 + 1] * FLOOR[4] + N[t * 3 + 2] * FLOOR[5] > 0.3 && N[t * 3] * (P[o] - px0) + N[t * 3 + 1] * (P[o + 1] - py0) + N[t * 3 + 2] * (P[o + 2] - pz0) > 0) continue;
    const ax = P[o] - px0, ay = P[o + 1] - py0, az = P[o + 2] - pz0, bx = P[o + 3] - px0, by = P[o + 4] - py0, bz = P[o + 5] - pz0, cx = P[o + 6] - px0, cy = P[o + 7] - py0, cz = P[o + 8] - pz0;
    const za = ax * fx + ay * fy + az * fz, zb = bx * fx + by * fy + bz * fz, zc = cx * fx + cy * fy + cz * fz;
    if (za > 1e-6 && zb > 1e-6 && zc > 1e-6) {
      const x0 = (ax * rx + ay * ry + az * rz) * focal / za + midX, x1 = (bx * rx + by * ry + bz * rz) * focal / zb + midX, x2 = (cx * rx + cy * ry + cz * rz) * focal / zc + midX;
      // (Between two middles across, or off to a side: nothing of it shows. In a big scene that is most of them.)
      const x = x0 < x1 ? (x0 < x2 ? x0 : x2) : x1 < x2 ? x1 : x2, to = x0 > x1 ? (x0 > x2 ? x0 : x2) : x1 > x2 ? x1 : x2;
      if (to < 0.5 || x > edge || Math.ceil(x - 0.5) > Math.floor(to - 0.5)) continue;
      const y0 = midY - (ax * ux + ay * uy + az * uz) * focal / za / aspect, y1 = midY - (bx * ux + by * uy + bz * uz) * focal / zb / aspect, y2 = midY - (cx * ux + cy * uy + cz * uz) * focal / zc / aspect;
      const y = y0 < y1 ? (y0 < y2 ? y0 : y2) : y1 < y2 ? y1 : y2, down = y0 > y1 ? (y0 > y2 ? y0 : y2) : y1 > y2 ? y1 : y2;
      if (down < 0.5 || y > under || Math.ceil(y - 0.5) > Math.floor(down - 0.5)) continue;
      // (Only some characters are asked for, and it covers none of those, nor one beside them.)
      if (wanted) {
        const l = x < 0.5 ? 0 : Math.ceil(x - 0.5), r = to > edge ? W : Math.floor(to - 0.5) + 1, a = (y < 0.5 ? 0 : Math.ceil(y - 0.5)) * (W + 1), b = (down > under ? H : Math.floor(down - 0.5) + 1) * (W + 1);
        if (wanted[b + r] - wanted[a + r] - wanted[b + l] + wanted[a + l] === 0) continue;
      }
      ON[0] = x0; ON[1] = y0; ON[2] = 1 / za; ON[3] = x1; ON[4] = y1; ON[5] = 1 / zb; ON[6] = x2; ON[7] = y2; ON[8] = 1 / zc;
      lay(m, t, inv, tri, mid, W, H, cull);
    } else if (za > 1e-6 || zb > 1e-6 || zc > 1e-6) {
      // Partly behind the eye (a floor being stood on, the inside of a room): the part in front is drawn, as one or two triangles.
      NEAR[0] = ax; NEAR[1] = ay; NEAR[2] = az; NEAR[3] = za; NEAR[4] = bx; NEAR[5] = by; NEAR[6] = bz; NEAR[7] = zb; NEAR[8] = cx; NEAR[9] = cy; NEAR[10] = cz; NEAR[11] = zc;
      const k = cutOff(E[16]);
      for (let j = 3; j + 3 < k; j += 3) { corner(0, 0, E); corner(3, j, E); corner(6, j + 3, E); lay(m, t, inv, tri, mid, W, H, cull); }
    }
  }
}
// How many of the characters up to each (left of it and above) are asked for or lie beside one that is: four of these numbers tell
// whether a box holds any.
function asked(only, W, H, B) {
  const w = W + 1, size = w * (H + 1);
  if (!B.sums || B.sums.length < size) B.sums = new Uint32Array(size);
  const S = B.sums;
  S.fill(0, 0, w);
  for (let y = 0, i = 0; y < H; y++) {
    S[(y + 1) * w] = 0;
    for (let x = 0, sum = 0, o = (y + 1) * w + 1; x < W; x++, i++, o++) {
      if (only[i] || (x > 0 && only[i - 1]) || (x < W - 1 && only[i + 1]) || (y > 0 && only[i - W]) || (y < H - 1 && only[i + W])) sum++;
      S[o] = S[o - w] + sum;
    }
  }
  return S;
}
// What of the triangle in NEAR lies at least `cut` ahead: its corners into AT. Returns how many numbers that is.
function cutOff(cut) {
  let k = 0;
  for (let p = 0; p < 12; p += 4) {
    const q = p === 8 ? 0 : p + 4, zp = NEAR[p + 3], zq = NEAR[q + 3], x = NEAR[p], y = NEAR[p + 1], z = NEAR[p + 2];
    if (zp >= cut) { AT[k] = x; AT[k + 1] = y; AT[k + 2] = z; k += 3; }
    if ((zp >= cut) !== (zq >= cut)) { const u = (cut - zp) / (zq - zp); AT[k] = x + (NEAR[q] - x) * u; AT[k + 1] = y + (NEAR[q + 1] - y) * u; AT[k + 2] = z + (NEAR[q + 2] - z) * u; k += 3; }
  }
  return k;
}
// Corner j of AT onto the screen, as corner k of the triangle to be laid.
function corner(k, j, E) {
  const x = AT[j], y = AT[j + 1], z = AT[j + 2], d = x * E[3] + y * E[4] + z * E[5];
  ON[k] = (x * E[6] + y * E[7] + z * E[8]) * E[12] / d + E[13]; ON[k + 1] = E[14] - (x * E[9] + y * E[10] + z * E[11]) * E[12] / d / E[15]; ON[k + 2] = 1 / d;
}

// Lights each character by the face it shows and has `pick` choose its glyph and ink.
function shade(B, W, H, E, { meshes, amb, sun, lights, fade, look, ground, pick, grain, only, offX, offY, backing, steps, bare, cast, re, face }) {
  const { depth, ids, tri, mid, glyph, ink, alb, shine, nrm, cell, light, paper } = B, inv = depth, px0 = E[0], py0 = E[1], pz0 = E[2], focal = E[12], aspect = E[15];
  alb.fill(0, 0, W * H); shine.fill(0, 0, W * H);
  // (An id may be a name, "lid": the lines and `ids` work on numbers, so a name is given one.)
  const names = [], idOf = (id, m) => { if (typeof id === "number") return id; if (id === undefined) return m + 1; let k = names.indexOf(id); if (k < 0) k = names.push(id) - 1; return (1 << 20) + k; };
  // (Which triangles show, one byte for each in the scene. `first`: where each model's begin.)
  let all = 0;
  for (const e of meshes) all += e.mesh.triangles;
  if (B.shows.length < all) B.shows = new Uint8Array(all); else B.shows.fill(0, 0, all);
  if (!B.first || B.first.length < meshes.length) B.first = new Int32Array(meshes.length * 2);
  const shows = B.shows, first = B.first;
  for (let m = 0, at = 0; m < meshes.length; m++) { first[m] = at; at += meshes[m].mesh.triangles; }
  // (Nothing mirrors, no model has pictures on it, and the characters are chosen fried's own way: then a face is worked out at once.)
  if (face && !re && !meshes.some((e) => e.maps && !bare && !e.emit)) return flat(B, W, H, E, { meshes, amb, sun, lights, fade, look, ground, grain, only, backing, steps, cast, idOf, face });
  const power = sun.power === undefined ? 1 : sun.power, sees = lights.length > 0, finely = steps === undefined ? 10 : steps;
  const lies = backing ? backing.behind.cell || ((c) => backing.behind(c.albedo, c.tone, c.light)) : null;
  // (Shadows: how much of light j gets to character i, 0 the sun and 1 the first lamp, is much[j][mask[i] >> from[j] & with_[j]]. A mask of 0: all of all.)
  const mask = cast ? cast.mask : null, from = cast ? cast.first : null, with_ = cast ? cast.last : null, much = cast ? cast.much : null;
  for (const e of meshes) if (e.maps && typeof e.maps.ready !== "function") throw new TypeError("fried-mesh: a model's maps come from fried-maps: { mesh, maps: createMaps({ color, normal, rough, size: 2 }) }");
  // (Reflections: which models have any, `re.has[m]`, and what they make of a character, by the numbers in `re.out`.)
  const RO = re ? re.out : null;
  let hits = 0, count = 0, wet = false, fine = finely, shades = steps;
  // The model and the triangle of the character before, and what holds for all of it: most of a row is a few triangles.
  let wasM = -1, wasT = -1, entry = null, maps = null, id = 0, albedo = 0, nx = 0, ny = 0, nz = 0, r0 = 0, g0 = 0, b0 = 0, tone = -1, bits = 0;
  for (let cy = 0, i = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++, i++) {
    const t = tri[i];
    glyph[i] = BLANK; ink[i] = ground;
    if (t < 0) { depth[i] = inv[i] > 0 ? 1 / inv[i] : Infinity; continue; }
    hits++;
    const m = mid[i], zz = 1 / inv[i];
    if (m !== wasM || t !== wasT) {
      if (m !== wasM) { entry = meshes[m]; id = idOf(entry.id, m); albedo = entry.color === undefined ? 0xb8b0a0 : entry.color; maps = entry.maps && !bare && !entry.emit && entry.maps.ready() ? entry.maps : null; if (maps && !mask) maps.out.fill(1, 2, 35); if (re) { wet = re.has[m] > 0; fine = wet ? 0 : finely; shades = wet ? 0 : steps; } }
      wasM = m; wasT = t;
      if (!shows[first[m] + t]) { shows[first[m] + t] = 1; count++; }
      const N = entry.mesh.normals, P = entry.mesh.positions;
      nx = N[t * 3]; ny = N[t * 3 + 1]; nz = N[t * 3 + 2];
      if (nx * (P[t * 9] - px0) + ny * (P[t * 9 + 1] - py0) + nz * (P[t * 9 + 2] - pz0) > 0) { nx = -nx; ny = -ny; nz = -nz; }
      const sk = Math.max(0, -(nx * sun.dir[0] + ny * sun.dir[1] + nz * sun.dir[2])) * power;
      tone = -1; r0 = amb[0] + sun.col[0] * sk; g0 = amb[1] + sun.col[1] * sk; b0 = amb[2] + sun.col[2] * sk;
      if (maps) maps.face(entry, t, nx, ny, nz, E);
    }
    depth[i] = zz;
    ids[i] = id;
    nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
    if (only && !only[i]) continue;                         // (not asked for: it only stands in the way of others)
    if (entry.emit) { glyph[i] = (typeof entry.emit === "object" && entry.emit.ch ? cp(entry.emit.ch) : 0x2a); ink[i] = look ? look.shine(albedo) : albedo; shine[i] = 1; if (backing) paper[i] = backing.behind(look && look.mono ? ink[i] : albedo, 0.6); continue; }
    if (mask) bits = mask[i];
    if (maps) {
      if (mask) { maps.out[2] = much[0][bits >> from[0] & with_[0]]; for (let k = 0; k < lights.length && k < 32; k++) maps.out[3 + k] = much[k + 1][bits >> from[k + 1] & with_[k + 1]]; }
      // A model with pictures on it: what they say of this very spot (fried-maps). Its characters come from the light alone, unless the
      // page brings a grain of its own: the usual one would hide what the pictures show.
      maps.out[1] = zz; const c = maps.spot(cx, cy, E, amb, sun, power, lights, fade, albedo, fine, light);
      let c2 = c; if (wet) { const M = maps.out; RO[0] = M[0]; RO[1] = zz; RO[2] = nx; RO[3] = ny; RO[4] = nz; RO[5] = M[36]; RO[6] = M[37]; RO[7] = M[38]; RO[8] = M[35]; if (mask) for (let k = 0; k <= lights.length && k < 33; k++) RO[10 + k] = M[2 + k]; RO[43] = finely; c2 = re.spot(m, cx, cy, c, light); M[0] = RO[0]; }
      cell.x = cx; cell.y = cy; cell.tone = maps.out[0]; cell.light = light; cell.albedo = c2; cell.ramp = entry.ramp || RAMPS.dense; cell.ch = 0; cell.emit = 0; cell.own = 0; cell.fade = fade; cell.grain = grain === grainOf ? 0.5 : grain(cx, cy);
      const r = pick(cell);
      glyph[i] = cp(r.ch) || BLANK; ink[i] = r.fg; alb[i] = maps.mean || albedo;
      if (backing) paper[i] = r.bg !== undefined ? r.bg : look && look.mono ? backing.behind(r.fg, cell.tone) : lies(cell);
      continue;
    }
    let lr = r0, lg = g0, lb = b0;
    if (bits) { const s = much[0][bits >> from[0] & with_[0]]; lr = amb[0] + (r0 - amb[0]) * s; lg = amb[1] + (g0 - amb[1]) * s; lb = amb[2] + (b0 - amb[2]) * s; }
    if (sees) {
      // (The way a ray goes through this character's middle, as the camera's `ray` has it.)
      const sx = cx + 0.5 - E[13], sy = (E[14] - (cy + 0.5)) * aspect;
      let dx = E[3] * focal + E[6] * sx + E[9] * sy, dy = E[4] * focal + E[7] * sx + E[10] * sy, dz = E[5] * focal + E[8] * sx + E[11] * sy;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
      const along = zz / (dx * E[3] + dy * E[4] + dz * E[5]), x = px0 + dx * along, y = py0 + dy * along, z = pz0 + dz * along;
      for (let k = 0; k < lights.length; k++) {
        const L = lights[k], vx = L.p[0] - x, vy = L.p[1] - y, vz = L.p[2] - z, dist = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6;
        const nd = Math.max(0, (nx * vx + ny * vy + nz * vz) / dist);
        if (nd <= 0) continue;
        let f = L.power * nd / (1 + (dist / L.r) * (dist / L.r) * 4); if (bits && k < 32) f *= much[k + 1][bits >> from[k + 1] & with_[k + 1]];
        lr += L.col[0] * f; lg += L.col[1] * f; lb += L.col[2] * f;
      }
    }
    lr *= fade; lg *= fade; lb *= fade;
    // (Without lamps a face is as bright all over: its tone is worked out once.)
    let t0 = tone; if (sees || bits || tone < 0) { const lum = lr * 0.3 + lg * 0.59 + lb * 0.11; t0 = lum <= 0 ? 0 : 1 - Math.exp(-lum * 1.85); if (shades > 0) t0 = Math.round(t0 * shades) / shades; if (!bits) tone = t0; }
    let own = albedo, rough = 1; light[0] = lr; light[1] = lg; light[2] = lb;
    if (wet) {
      RO[0] = t0; RO[1] = zz; RO[2] = RO[5] = nx; RO[3] = RO[6] = ny; RO[4] = RO[7] = nz; RO[8] = -1; if (mask) for (let k = 0; k <= lights.length && k < 33; k++) RO[10 + k] = much[k][bits >> from[k] & with_[k]];
      RO[43] = steps || 0; own = re.spot(m, cx, cy, albedo, light); t0 = RO[0]; rough = RO[9];
    }
    // (Every field, each time: a pick may have written to any of them, or put a list of its own in `light`'s place.)
    cell.x = cx; cell.y = cy; cell.tone = t0; cell.light = light; cell.albedo = own; cell.ramp = entry.ramp || RAMPS.dense; cell.ch = 0; cell.emit = 0; cell.own = 0; cell.fade = fade; cell.grain = rough === 1 ? grain(cx, cy) : 0.5 + (grain(cx, cy) - 0.5) * rough;
    const r = pick(cell);
    glyph[i] = cp(r.ch) || BLANK; ink[i] = r.fg; alb[i] = albedo;
    // (By the tone and the light as `pick` left them: evening air and headlights lie on the ground colour too.)
    if (backing) paper[i] = r.bg !== undefined ? r.bg : look && look.mono ? backing.behind(r.fg, cell.tone) : lies(cell);
  }
  return { hits, triangles: count };
}

// The same picture as `shade` makes, with less asked twice. Under the sun alone a face is as bright all over: its light, ink and ground colour are
// worked out once for each row that runs into it (and for each way it is shaded), and only the grain picks among the glyphs from there. Lamps
// fall on each character by itself, so with any of them that much is done for each.
// (A tone in steps, without the power worked out: how much light each step begins at, found once by halving.)
const STEPS = new Map();
function stepsOf(n) {
  let list = STEPS.get(n);
  if (!list) {
    list = new Float64Array(n + 1);
    for (let k = 1; k <= n; k++) { let a = 0, b = 64; for (;;) { const c = (a + b) / 2; if (c <= a || c >= b) break; if (Math.round((1 - Math.exp(-c * 1.85)) * n) >= k) b = c; else a = c; } list[k] = b; }
    STEPS.set(n, list);
  }
  return list;
}
const FACE = { low: 0, round: false, at: 0.5, by: 0.5, fg: 0 };
function flat(B, W, H, E, { meshes, amb, sun, lights, fade, look, ground, grain, only, backing, steps, cast, idOf, face }) {
  const { depth, ids, tri, mid, glyph, ink, alb, shine, nrm, cell, light, paper, shows, first } = B, px0 = E[0], py0 = E[1], pz0 = E[2], power = sun.power === undefined ? 1 : sun.power, usual = grain === grainOf;
  const lies = backing ? backing.behind.cell || ((c) => backing.behind(c.albedo, c.tone, c.light)) : null;
  const mask = cast ? cast.mask : null, from = cast ? cast.first : null, with_ = cast ? cast.last : null, much = cast ? cast.much : null, lists = new Map(), lamps = lights.length, focal = E[12], aspect = E[15], edges = steps > 0 && steps <= 32 && Number.isInteger(steps) ? stepsOf(steps) : null;
  let hits = 0, count = 0, wasM = -1, wasT = -1, wasBits = -1, entry = null, glows = false, glyphs = null, ramp = null, id = 0, albedo = 0, nx = 0, ny = 0, nz = 0, r0 = 0, g0 = 0, b0 = 0, fg = 0, bg = 0, ch = -1, last = 0, at = 0.5, by = 0.5, low = 0, round = false;
  for (let cy = 0, i = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++, i++) {
    const t = tri[i];
    if (t < 0) { glyph[i] = BLANK; ink[i] = ground; depth[i] = depth[i] > 0 ? 1 / depth[i] : Infinity; continue; }
    hits++;
    const m = mid[i];
    if (m !== wasM || t !== wasT) {
      if (m !== wasM) { entry = meshes[m]; id = idOf(entry.id, m); albedo = entry.color === undefined ? 0xb8b0a0 : entry.color; glows = !!entry.emit; }
      wasM = m; wasT = t; wasBits = -1;
      if (!shows[first[m] + t]) { shows[first[m] + t] = 1; count++; }
      const N = entry.mesh.normals, P = entry.mesh.positions;
      nx = N[t * 3]; ny = N[t * 3 + 1]; nz = N[t * 3 + 2];
      if (nx * (P[t * 9] - px0) + ny * (P[t * 9 + 1] - py0) + nz * (P[t * 9 + 2] - pz0) > 0) { nx = -nx; ny = -ny; nz = -nz; }
      const sk = Math.max(0, -(nx * sun.dir[0] + ny * sun.dir[1] + nz * sun.dir[2])) * power;
      r0 = amb[0] + sun.col[0] * sk; g0 = amb[1] + sun.col[1] * sk; b0 = amb[2] + sun.col[2] * sk;
    }
    const zz = 1 / depth[i];
    depth[i] = zz;
    ids[i] = id;
    nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
    if (only && !only[i]) { glyph[i] = BLANK; ink[i] = ground; continue; }
    const bits = mask ? mask[i] : 0;
    if (bits !== wasBits || (lamps > 0 && !glows)) {
      wasBits = bits;
      if (glows) { ch = typeof entry.emit === "object" && entry.emit.ch ? cp(entry.emit.ch) : 0x2a; fg = look ? look.shine(albedo) : albedo; if (backing) bg = backing.behind(look && look.mono ? fg : albedo, 0.6); }
      else {
        ch = -1; let lr = r0, lg = g0, lb = b0;
        if (bits) { const s = much[0][bits >> from[0] & with_[0]]; lr = amb[0] + (r0 - amb[0]) * s; lg = amb[1] + (g0 - amb[1]) * s; lb = amb[2] + (b0 - amb[2]) * s; }
        if (lamps) {
          // (The way a ray goes through this character's middle, as the camera's `ray` has it.)
          const sx = cx + 0.5 - E[13], sy = (E[14] - (cy + 0.5)) * aspect;
          let dx = E[3] * focal + E[6] * sx + E[9] * sy, dy = E[4] * focal + E[7] * sx + E[10] * sy, dz = E[5] * focal + E[8] * sx + E[11] * sy;
          const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
          const along = zz / (dx * E[3] + dy * E[4] + dz * E[5]), x = px0 + dx * along, y = py0 + dy * along, z = pz0 + dz * along;
          for (let k = 0; k < lamps; k++) {
            const L = lights[k], p = L.p, vx = p[0] - x, vy = p[1] - y, vz = p[2] - z, across = nx * vx + ny * vy + nz * vz;
            if (!(across > 0)) continue;
            const dist = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, far = dist / L.r;
            let q = L.power * (across / dist) / (1 + far * far * 4); if (bits && k < 32) q *= much[k + 1][bits >> from[k + 1] & with_[k + 1]];
            lr += L.col[0] * q; lg += L.col[1] * q; lb += L.col[2] * q;
          }
        }
        lr *= fade; lg *= fade; lb *= fade;
        const lum = lr * 0.3 + lg * 0.59 + lb * 0.11; let tone = 0;
        if (edges) { let k = 0; while (k < steps && lum >= edges[k + 1]) k++; tone = k / steps; } else { tone = lum <= 0 ? 0 : 1 - Math.exp(-lum * 1.85); if (steps > 0) tone = Math.round(tone * steps) / steps; }
        light[0] = lr; light[1] = lg; light[2] = lb; cell.light = light; cell.tone = tone; cell.albedo = albedo; cell.ramp = entry.ramp || RAMPS.dense;
        face(cell, FACE); at = FACE.at; by = FACE.by; low = FACE.low; round = FACE.round; fg = FACE.fg;
        if (cell.ramp !== ramp) { ramp = cell.ramp; glyphs = lists.get(ramp); if (!glyphs) lists.set(ramp, glyphs = Uint32Array.from(ramp, (c) => cp(c) || BLANK)); last = glyphs.length - 1; }
        if (backing) bg = look && look.mono ? backing.behind(fg, tone) : lies(cell);
      }
    }
    ink[i] = fg; if (backing) paper[i] = bg;
    if (ch >= 0) { glyph[i] = ch; shine[i] = 1; continue; }
    alb[i] = albedo;
    const v = at + ((usual ? grainOf(cx, cy) : grain(cx, cy)) - 0.5) * by, k = round ? Math.round(v) : Math.floor(v);
    glyph[i] = glyphs[k > last ? last : k < low ? low : k];
  }
  return { hits, triangles: count };
}

// Whether b only lies farther because one flat face runs away from the eye (a floor seen low along it, which used to be ruled
// across at every row): facing the same way, and as deep as a's own face would be there.
function runsOn(a, b, { depth, tri, mid, nrm }, W, E) {
  if (tri[a] === tri[b] && mid[a] === mid[b]) return true;
  const nx = nrm[a * 3], ny = nrm[a * 3 + 1], nz = nrm[a * 3 + 2];
  if (nx * nrm[b * 3] + ny * nrm[b * 3 + 1] + nz * nrm[b * 3 + 2] < 0.99) return false;
  const f = (nx * E[3] + ny * E[4] + nz * E[5]) * E[12], r = nx * E[6] + ny * E[7] + nz * E[8], u = (nx * E[9] + ny * E[10] + nz * E[11]) * E[15], ya = Math.floor(a / W), yb = Math.floor(b / W);
  const flatA = f + r * (a - ya * W + 0.5 - E[13]) + u * (E[14] - ya - 0.5), flatB = f + r * (b - yb * W + 0.5 - E[13]) + u * (E[14] - yb - 0.5);
  return Math.abs(flatA / flatB * depth[a] - depth[b]) < depth[b] * 0.05;
}
function farther(a, b, B, W, E) {
  const near = B.depth[a], by = B.depth[b] - near;
  if (by <= near * 0.02) return false;                  // (most of them)
  return B.tri[b] < 0 || (B.ids[b] !== B.ids[a] && by > 1e-6) || (by > near * 0.12 && !runsOn(a, b, B, W, E));
}
// Which way the fold between the faces at a and b runs on the screen, as a glyph; 0 where they meet more bluntly than that.
function fold(i, j, { nrm }, W, E, creaseCos) {
  const ax = nrm[i * 3], ay = nrm[i * 3 + 1], az = nrm[i * 3 + 2], bx = nrm[j * 3], by = nrm[j * 3 + 1], bz = nrm[j * 3 + 2];
  if (ax * bx + ay * by + az * bz >= creaseCos) return 0;
  // The fold runs along a x b; on screen that is its right and up parts.
  const lx = ay * bz - az * by, ly = az * bx - ax * bz, lz = ax * by - ay * bx;
  const dx = lx * E[6] + ly * E[7] + lz * E[8], dy = -(lx * E[9] + ly * E[10] + lz * E[11]) / E[15];
  return (Math.abs(dx) + Math.abs(dy) < 1e-9 ? (j === i + 1 ? "|" : "-") : edgeGlyph(dx, dy, E[15])).codePointAt(0);
}
// Which characters are lines, and which glyph each is, into B.mark. ends: the sides (1 left, 2 right, 4 up, 8 down) where the picture ends.
function rule(B, W, H, E, angle, ends, only) {
  const { tri, mid, shine, mark, depth, nrm } = B, creaseCos = Math.cos(angle * Math.PI / 180), creases = angle !== 0, right = W - 1, low = H - 1;
  // (Nearly every neighbour lies no farther, or folds no sharper, than is worth a line: that is seen here, and only the rest is asked about.)
  const off = (i, j) => { const near = depth[i]; return depth[j] - near > near * 0.02 && farther(i, j, B, W, E); };
  const bent = (i, j) => nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2] >= creaseCos ? false : true;
  mark.fill(0);
  for (let cy = 0, i = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++, i++) {
    const t = tri[i], m = mid[i];
    if (t < 0 || shine[i] || (only && !only[i])) continue;
    const r = cx < right, d = cy < low, sameR = r && tri[i + 1] === t && mid[i + 1] === m, sameD = d && tri[i + W] === t && mid[i + W] === m;
    // (The same face on all four sides: no line and no fold can be here. In a fine picture that is most of it.)
    if (sameR && sameD && cx > 0 && cy > 0 && tri[i - 1] === t && tri[i - W] === t && mid[i - 1] === m && mid[i - W] === m) continue;
    const fl = cx === 0 ? (ends & 1) !== 0 : off(i, i - 1), fr = r ? !sameR && off(i, i + 1) : (ends & 2) !== 0, fu = cy === 0 ? (ends & 4) !== 0 : off(i, i - W), fd = d ? !sameD && off(i, i + W) : (ends & 8) !== 0;
    if (fl || fr || fu || fd) {
      const ex = (fr ? 1 : 0) - (fl ? 1 : 0), ey = (fd ? 1 : 0) - (fu ? 1 : 0);
      mark[i] = (ex && ey ? (ex * ey > 0 ? "/" : "\\") : ex ? "|" : ey > 0 ? "_" : ey < 0 ? "‾" : fl && fr ? "|" : "-").codePointAt(0);
      continue;
    }
    if (!creases) continue;
    // A fold: this face and the one to the right or below it differ by more than the crease angle.
    if (r && !sameR && mid[i + 1] === m && tri[i + 1] >= 0 && bent(i, i + 1)) mark[i] = fold(i, i + 1, B, W, E, creaseCos);
    if (!mark[i] && d && !sameD && mid[i + W] === m && tri[i + W] >= 0 && bent(i, i + W)) mark[i] = fold(i, i + W, B, W, E, creaseCos);
  }
}

// A list of numbers for each of a picture's n characters, all empty, and with room for `most`.
function roomFor(B, n, most, grow = false) {
  if (!B.depth || (grow ? B.depth.length < most : B.depth.length !== most)) {
    B.depth = new Float32Array(most); B.ids = new Int32Array(most); B.tri = new Int32Array(most); B.mid = new Int32Array(most);
    B.glyph = new Uint32Array(most); B.ink = new Uint32Array(most); B.alb = new Uint32Array(most); B.shine = new Uint8Array(most); B.nrm = new Float32Array(most * 3); B.mark = new Uint32Array(most);
  }
  B.depth.fill(0, 0, n); B.tri.fill(-1, 0, n); B.mid.fill(-1, 0, n); B.ids.fill(0, 0, n);
}

/**
 * @typedef {{ top?: number, rows?: number, aspect?: number, look?: any, pick?: (cell: any) => { ch: number|string, fg: number, bg?: number },
 *   backing?: { on: boolean, behind: (albedo: number, tone?: number, light?: number[] | null) => number } | null,
 *   edgeInk?: (fg: number, albedo: number, fade: number) => number, ground?: number, grain?: (x: number, y: number) => number,
 *   cull?: boolean, fade?: number, maps?: boolean, steps?: number, shadows?: any, reflections?: any, part?: { x: number, y: number, cols: number, rows: number } | null, only?: ArrayLike<number> | null, before?: ArrayLike<number> | null }} MeshOptions
 */
/** @param {MeshOptions} [defaults] options every render starts from */
export function createMeshRenderer(defaults = {}) {
  let W = 0, H = 0, top = 0;
  // What a picture is worked out in, kept from one to the next: a phone stops now and then to clear away what was thrown out, and at sixty
  // pictures a second that adds up. (cell: what `pick` is handed, filled anew for each character. mine: what fried's own picks answer in.)
  const E = new Float64Array(17), mine = { ch: 0, fg: 0 };
  const B = { depth: null, ids: null, tri: null, mid: null, glyph: null, ink: null, alb: null, shine: null, nrm: null, mark: null, paper: null, shows: new Uint8Array(0), light: [0.5, 0.5, 0.5], cell: { x: 0, y: 0, tone: 0.5, light: [0.5, 0.5, 0.5], albedo: 0, ramp: null, ch: 0, emit: 0, own: 0, fade: 0.5, grain: 0.5 } };

  /**
   * Draws `scene` into rows [top, top + rows) of `grid`. Returns `{ cells, hits, triangles }` (triangles: how many
   * show in at least one character).
   * scene: { camera: { pos, look, fov }, meshes: [{ mesh, color?, ramp?, id?, emit?, maps?, rest?, shadow?, reflect?, ripple? }], sun?, lights?, ambient?,
   *   outline? (true), creases? (40: degrees between two faces that makes an edge a line; 0 for none) }.
   * before: the `depth` of a whole picture seen by the same camera, another renderer's: only what is nearer than that is drawn,
   *   and every other character is left empty and TRANSPARENT. For models on a layer of their own, a car that stays sharp while
   *   the road smears. `depth` is then that of the two together. (With `part`: where in that picture the grid lies.)
   */
  function render(grid, scene, opts = {}) {
    const o = /** @type {MeshOptions} */ ({ ...defaults, ...opts });
    const look = o.look || null;
    W = grid.cols; top = o.top || 0; H = Math.max(0, Math.min(grid.rows - top, o.rows === undefined ? grid.rows - top : o.rows));
    const aspect = o.aspect || 2.1, fade = o.fade === undefined ? 1 : o.fade, cull = !!o.cull;
    const pick = o.pick || (look ? (look.cell ? (c) => look.cell(c, mine) : (c) => look.bare(c.ramp, c.albedo, c.tone, c.grain - 0.5, c.light)) : (c) => pickLit(c, mine));
    // (Of fried's own ways to choose a character, each knows what holds for a whole face: see `flat`.)
    const face = o.pick ? null : look ? (look.cell && look.cell.face) || null : pickLit.face;
    const edgeInk = o.edgeInk || (look ? (fg, albedo) => look.drawn(albedo, 0.55) : edgeLit);
    const ground = o.ground !== undefined ? o.ground : look ? look.ground : 0, grain = o.grain || grainOf;
    // (fried-backing: with it on, each character stands on some of its surface's own colour. Off, or not given, on `ground`.)
    const backing = o.backing && o.backing.on ? o.backing : null;
    const n = W * H;
    roomFor(B, n, n);
    if (backing) { if (!B.paper || B.paper.length !== n) B.paper = new Uint32Array(n); }
    // (The grid may show a part of a picture that is larger: the camera is the whole picture's, and only its corner lies elsewhere.)
    const part = o.part || null, wideW = part ? part.cols : W, tallH = part ? part.rows : H, offX = part ? part.x : 0, offY = part ? part.y : 0, only = o.only || null;
    const cam = createCamera(scene.camera, { cols: wideW, rows: tallH, aspect });
    const { pos, fw, rt, up } = cam, meshes = scene.meshes || [];
    E.set(pos); E.set(fw, 3); E.set(rt, 6); E.set(up, 9); E[12] = cam.focal; E[13] = wideW / 2 - offX; E[14] = tallH / 2 - offY; E[15] = aspect;
    // How near the eye a triangle that runs past it is cut off: a small part of the way to what is looked at.
    E[16] = Math.max(1e-6, Math.hypot(scene.camera.look[0] - pos[0], scene.camera.look[1] - pos[1], scene.camera.look[2] - pos[2]) * 1e-3);
    const wanted = only ? asked(only, W, H, B) : null, before = o.before || null;
    // (A layer: what lies there already, and how far off. What of these models is nearer shows, and ends where that begins.)
    if (before) for (let cy = Math.max(0, -offY), i = 0; cy < Math.min(H, tallH - offY); cy++) for (let cx = Math.max(0, -offX); cx < Math.min(W, wideW - offX); cx++) { i = cy * W + cx; B.depth[i] = 1 / before[(cy + offY) * wideW + cx + offX]; }
    // 1. Every triangle onto the characters whose middles it covers, nearest kept (by 1/depth, exact under perspective).
    for (let m = 0; m < meshes.length; m++) place(m, meshes[m].mesh, E, B, W, H, cull, wanted);
    // 2. Light each character from the face it shows (facets: one light per triangle, which is the look of a
    //    model built of flat faces). Both sides of a face are lit, so a model wound the wrong way still shows.
    const amb = scene.ambient || [0.14, 0.14, 0.15], lights = (scene.lights || []).map(lightOf);
    const sun = scene.sun ? { ...scene.sun, col: tint(scene.sun.col) } : { dir: norm([rt[0] * 0.55 - up[0] * 0.75 + fw[0] * 0.4, rt[1] * 0.55 - up[1] * 0.75 + fw[1] * 0.4, rt[2] * 0.55 - up[2] * 0.75 + fw[2] * 0.4]), col: [1, 0.97, 0.92], power: 1.05 };
    // (What a light doesn't reach, because something stands in the way: fried-shadows says it, once for the whole picture.)
    const shadows = o.shadows || null; if (shadows && typeof shadows.cast !== "function") throw new TypeError("fried-mesh: shadows come from fried-shadows: render(grid, scene, { shadows: createShadows() })");
    // (What shines shows what is round it: fried-reflections asks for the same models seen from behind the mirror, before this picture itself is lit.)
    const reflections = o.reflections || null; if (reflections && typeof reflections.cast !== "function") throw new TypeError("fried-mesh: reflections come from fried-reflections: render(grid, scene, { reflections: createReflections() })");
    const re = reflections ? reflections.cast(B, W, H, E, { meshes, amb, sun, lights, fade, maps: o.maps !== false, only }, (R, w, h, most, eye, floor, also, take) => {
      const all = also && also.length ? meshes.concat(also) : meshes, S = reflections.shadows ? shadows : null; roomFor(R, w * h, most, true); if (!R.shows) { R.shows = new Uint8Array(0); R.light = [0, 0, 0]; R.cell = { ...B.cell }; }
      FLOOR = floor; try { for (let m = 0; m < all.length; m++) place(m, all[m].mesh, eye, R, w, h, false, null); } finally { FLOOR = null; }
      shade(R, w, h, eye, { meshes: all, amb, sun, lights, fade, look: null, face: null, ground, pick: take, grain, only: null, offX: 0, offY: 0, backing: null, steps: 0, bare: o.maps === false, cast: S ? S.cast(R, w, h, eye, all, scene.sun ? sun : null, lights, null) : null, re: null });
      return all;
    }) : null;
    const cast = shadows ? shadows.cast(B, W, H, E, meshes, scene.sun ? sun : null, lights, only) : null;
    const tally = shade(B, W, H, E, { meshes, amb, sun, lights, fade, look, ground, pick, grain, only, offX, offY, backing, steps: o.steps, bare: o.maps === false, cast, re, face });
    // 3. Lines: where a model stands in front of something farther off (or of nothing), and along a fold sharper
    //    than `creases` degrees, which way the line runs picked as fried-raster picks an edge's glyph.
    if (scene.outline !== false) {
      // (A line where the picture ends, but not where only this part of it does.)
      const ends = (offX <= 0 ? 1 : 0) | (offX + W >= wideW ? 2 : 0) | (offY <= 0 ? 4 : 0) | (offY + H >= tallH ? 8 : 0);
      rule(B, W, H, E, scene.creases === undefined ? 40 : scene.creases, ends, only);
      const { mark, glyph, ink, alb } = B;
      for (let i = 0; i < n; i++) if (mark[i]) { glyph[i] = mark[i]; ink[i] = edgeInk(ink[i], alb[i], fade); }
    }
    const { tri, paper, glyph, ink } = B;
    if (grid.direct && grid.direct === grid.set) {
      const { ch, fg, bg } = grid;
      for (let i = 0, k = top * W; i < n; i++, k++) if (!only || only[i]) { ch[k] = glyph[i]; fg[k] = ink[i] & 0xfcfcfc; bg[k] = before && tri[i] < 0 ? TRANSPARENT : backing && tri[i] >= 0 ? paper[i] : ground; }
    } else for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) { const i = cy * W + cx; if (!only || only[i]) grid.set(cx, top + cy, glyph[i], quantize(ink[i], 6), before && tri[i] < 0 ? TRANSPARENT : backing && tri[i] >= 0 ? paper[i] : ground); }
    return { cells: n, hits: tally.hits, triangles: tally.triangles };
  }

  return {
    render,
    /** How far along the camera's line of sight each character's surface lies (Infinity: nothing), row by row. */
    get depth() { return B.depth; },
    /** Which model each character shows (its `id`, or its place in `meshes` plus one; 0: nothing). */
    get ids() { return B.ids; },
  };
}

/**
 * Empties the characters of `grid` that something stands before: at[i] says how far off (along the line of sight) character i
 * is, `depth` how far off the picture is there, a mesh renderer's own. For words and smoke that hang in the world, drawn on a
 * grid of their own. slack: how much nearer the picture has to be. Returns how many it emptied.
 * @param {{ n: number, ch: Uint32Array, fg: Uint32Array, bg: Uint32Array }} grid
 * @param {ArrayLike<number>} at
 * @param {ArrayLike<number>} depth
 * @param {number} [slack]
 */
export function hideBehind(grid, at, depth, slack = 0) {
  let n = 0;
  for (let i = 0; i < grid.n; i++) if (depth[i] < at[i] - slack && (grid.ch[i] !== BLANK || grid.bg[i] !== TRANSPARENT)) { grid.ch[i] = BLANK; grid.fg[i] = 0; grid.bg[i] = TRANSPARENT; n++; }
  return n;
}

const cp = (c) => (typeof c === "number" ? c : typeof c === "string" ? c.codePointAt(0) || BLANK : BLANK);
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
