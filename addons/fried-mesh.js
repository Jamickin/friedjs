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

import { mixColor, scaleColor, quantize } from "./fried-grid.js";
import { createCamera, pickLit, lightOf, tint } from "./fried-march.js";
import { edgeGlyph } from "./fried-raster.js";
import { RAMPS } from "./fried-look.js";

const BLANK = 32;
const CLIP = [];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// -- reading -------------------------------------------------------------------------------------------------

/**
 * @typedef {{ name: string, triangles: number, positions: Float32Array, normals: Float32Array,
 *   min: number[], max: number[] }} Mesh
 */

/**
 * A mesh from a flat list of triangle corners (nine numbers a triangle: x, y, z three times), already Y up.
 * Each triangle's normal is worked out from its corners (files often leave theirs at zero); a triangle with
 * no area gets a zero normal and is never drawn.
 * @param {ArrayLike<number>} positions
 * @param {{ name?: string }} [options]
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
  return { name: options.name || "", triangles, positions: p, normals, min, max };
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
 * turns things the way an old machine would, a jump at a time, never smoothly.
 * @param {number} seconds
 * @param {{ step?: number, fps?: number }} [options]
 */
export function stepAngle(seconds, options = {}) {
  const step = options.step || 15, fps = options.fps || 4;
  return (Math.floor(Math.max(0, seconds) * fps) * step) % 360;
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
 * @typedef {{ top?: number, rows?: number, aspect?: number, look?: any, pick?: (cell: any) => { ch: number|string, fg: number },
 *   edgeInk?: (fg: number, albedo: number, fade: number) => number, ground?: number, grain?: (x: number, y: number, p?: number[]) => number,
 *   cull?: boolean, fade?: number }} MeshOptions
 */
/** @param {MeshOptions} [defaults] options every render starts from */
export function createMeshRenderer(defaults = {}) {
  let depth = null, ids = null, tri = null, mid = null, W = 0, H = 0, top = 0;

  /**
   * Draws `scene` into rows [top, top + rows) of `grid`. Returns `{ cells, hits, triangles }` (triangles: how many
   * show in at least one character).
   * scene: { camera: { pos, look, fov }, meshes: [{ mesh, color?, ramp?, id?, emit? }], sun?, lights?, ambient?,
   *   outline? (true), creases? (40: degrees between two faces that makes an edge a line; 0 for none),
   *   blur? (createBlur's, from fried-blur: what rushes past runs out into streaks; `blur: false` or `way` on a mesh) }.
   */
  function render(grid, scene, opts = {}) {
    const o = /** @type {MeshOptions} */ ({ ...defaults, ...opts });
    const look = o.look || null;
    W = grid.cols; top = o.top || 0; H = Math.max(0, Math.min(grid.rows - top, o.rows === undefined ? grid.rows - top : o.rows));
    const aspect = o.aspect || 2.1, fade = o.fade === undefined ? 1 : o.fade, cull = !!o.cull;
    const pick = o.pick || (look ? (c) => look.bare(c.ramp, c.albedo, c.tone, c.grain - 0.5, c.light) : pickLit);
    const edgeInk = o.edgeInk || (look ? (fg, albedo) => look.drawn(albedo, 0.55) : edgeLit);
    const ground = o.ground !== undefined ? o.ground : look ? look.ground : 0, grain = o.grain || grainOf;
    const n = W * H;
    if (!depth || depth.length !== n) { depth = new Float32Array(n); ids = new Int32Array(n); tri = new Int32Array(n); mid = new Int32Array(n); }
    const inv = depth; inv.fill(0); tri.fill(-1); mid.fill(-1); ids.fill(0);
    const cam = createCamera(scene.camera, { cols: W, rows: H, aspect });
    const pos = cam.pos, fw = cam.fw, rt = cam.rt, up = cam.up, focal = cam.focal;
    const meshes = scene.meshes || [];
    const sx = new Float64Array(3), sy = new Float64Array(3), iz = new Float64Array(3);
    // How near the eye a triangle that runs past it is cut off: a small part of the way to what is looked at.
    const cut = Math.max(1e-6, Math.hypot(scene.camera.look[0] - pos[0], scene.camera.look[1] - pos[1], scene.camera.look[2] - pos[2]) * 1e-3);
    // 1. Every triangle onto the characters whose middles it covers, nearest kept (by 1/depth, exact under perspective).
    for (let m = 0; m < meshes.length; m++) {
      const mesh = meshes[m].mesh, P = mesh.positions, N = mesh.normals;
      for (let t = 0; t < mesh.triangles; t++) {
        if (N[t * 3] === 0 && N[t * 3 + 1] === 0 && N[t * 3 + 2] === 0) continue;
        const o9 = t * 9;
        let behind = 0;
        for (let k = 0; k < 3; k++) {
          const vx = P[o9 + k * 3] - pos[0], vy = P[o9 + k * 3 + 1] - pos[1], vz = P[o9 + k * 3 + 2] - pos[2];
          const z = vx * fw[0] + vy * fw[1] + vz * fw[2];
          if (z <= 1e-6) behind++;
          sx[k] = (vx * rt[0] + vy * rt[1] + vz * rt[2]) * focal / z + W / 2;
          sy[k] = H / 2 - (vx * up[0] + vy * up[1] + vz * up[2]) * focal / z / aspect;
          iz[k] = 1 / z;
        }
        if (behind === 3) continue;
        // Partly behind the eye (a floor being stood on, the inside of a room): the part in front is drawn, as one
        // or two triangles. (Such a triangle used to be left out whole.)
        const at = CLIP;
        let parts = 1;
        if (behind) {
          at.length = 0;
          for (let k = 0; k < 3; k++) {
            const a = o9 + k * 3, b = o9 + ((k + 1) % 3) * 3;
            const ax = P[a] - pos[0], ay = P[a + 1] - pos[1], az = P[a + 2] - pos[2], bx = P[b] - pos[0], by = P[b + 1] - pos[1], bz = P[b + 2] - pos[2];
            const za = ax * fw[0] + ay * fw[1] + az * fw[2], zb = bx * fw[0] + by * fw[1] + bz * fw[2];
            if (za >= cut) at.push(ax, ay, az);
            if ((za >= cut) !== (zb >= cut)) { const u = (cut - za) / (zb - za); at.push(ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u); }
          }
          parts = at.length / 3 - 2;
        }
        for (let part = 0; part < parts; part++) {
          if (behind) for (let k = 0; k < 3; k++) {
            const o = k === 0 ? 0 : (part + k) * 3, vx = at[o], vy = at[o + 1], vz = at[o + 2], z = vx * fw[0] + vy * fw[1] + vz * fw[2];
            sx[k] = (vx * rt[0] + vy * rt[1] + vz * rt[2]) * focal / z + W / 2;
            sy[k] = H / 2 - (vx * up[0] + vy * up[1] + vz * up[2]) * focal / z / aspect;
            iz[k] = 1 / z;
          }
          let area = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
          if (Math.abs(area) < 1e-12) continue;
          // (Screen y runs down, so a triangle wound counter-clockwise toward the eye has a negative area here.)
          if (cull && area > 0) continue;
          const x0 = Math.max(0, Math.ceil(Math.min(sx[0], sx[1], sx[2]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(sx[0], sx[1], sx[2]) - 0.5));
          const y0 = Math.max(0, Math.ceil(Math.min(sy[0], sy[1], sy[2]) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(sy[0], sy[1], sy[2]) - 0.5));
          if (x0 > x1 || y0 > y1) continue;
          const s = area > 0 ? 1 : -1; area *= s;
          for (let cy = y0; cy <= y1; cy++) {
            const py = cy + 0.5;
            for (let cx = x0; cx <= x1; cx++) {
              const px = cx + 0.5;
              const w0 = s * ((sx[2] - sx[1]) * (py - sy[1]) - (sy[2] - sy[1]) * (px - sx[1]));
              if (w0 < 0) continue;
              const w1 = s * ((sx[0] - sx[2]) * (py - sy[2]) - (sy[0] - sy[2]) * (px - sx[2]));
              if (w1 < 0) continue;
              const w2 = area - w0 - w1;
              if (w2 < 0) continue;
              const z = (w0 * iz[0] + w1 * iz[1] + w2 * iz[2]) / area, i = cy * W + cx;
              if (z <= inv[i]) continue;
              inv[i] = z; tri[i] = t; mid[i] = m;
            }
          }
        }
      }
    }
    // 2. Light each character from the face it shows (facets: one light per triangle, which is the look of a
    //    model built of flat faces). Both sides of a face are lit, so a model wound the wrong way still shows.
    const amb = scene.ambient || [0.14, 0.14, 0.15], lights = (scene.lights || []).map(lightOf);
    const sun = scene.sun ? { ...scene.sun, col: tint(scene.sun.col) } : { dir: norm([rt[0] * 0.55 - up[0] * 0.75 + fw[0] * 0.4, rt[1] * 0.55 - up[1] * 0.75 + fw[1] * 0.4, rt[2] * 0.55 - up[2] * 0.75 + fw[2] * 0.4]), col: [1, 0.97, 0.92], power: 1.05 };
    const glyph = new Uint32Array(n), ink = new Uint32Array(n), alb = new Uint32Array(n), shine = new Uint8Array(n), nrm = new Float32Array(n * 3);
    // (An id may be a name, "lid": the lines and `ids` work on numbers, so a name is given one.)
    const names = [], idOf = (id, m) => { if (id === undefined) return m + 1; let k = names.indexOf(id); if (k < 0) k = names.push(id) - 1; return (1 << 20) + k; };
    // With `blur` the light and the grain are kept for every character, to be spread along the way it moves, and only
    // then (4) is a glyph chosen.
    const blur = scene.blur && scene.blur.on ? scene.blur : null, lit = blur ? new Float32Array(n * 3) : null, rough = blur ? new Float32Array(n) : null;
    if (blur && typeof blur.spread !== "function") throw new TypeError("fried-mesh: scene.blur is what createBlur() from fried-blur.js gives: const blur = createBlur({ way: [0, 0, 2] })");
    const choose = (i, cx, cy, lr, lg, lb, albedo, ramp, rub, p) => {
      const lum = lr * 0.3 + lg * 0.59 + lb * 0.11, tone = lum <= 0 ? 0 : 1 - Math.exp(-lum * 1.85);
      const r = pick({ x: cx, y: cy, tone, light: [lr, lg, lb], albedo, ramp, ch: 0, emit: 0, own: 0, fade, grain: rub, p });
      glyph[i] = cp(r.ch) || BLANK; ink[i] = r.fg; alb[i] = albedo;
    };
    let hits = 0;
    const seen = new Set();
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      const i = cy * W + cx;
      glyph[i] = BLANK; ink[i] = ground;
      if (tri[i] < 0) { depth[i] = Infinity; continue; }
      hits++;
      seen.add(mid[i] * 4294967296 + tri[i]);
      const entry = meshes[mid[i]], N = entry.mesh.normals, t = tri[i], zz = 1 / inv[i];
      depth[i] = zz;
      ids[i] = typeof entry.id === "number" ? entry.id : idOf(entry.id, mid[i]);
      const d = cam.ray(cx + 0.5, cy + 0.5), along = zz / (d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]);
      const p = [pos[0] + d[0] * along, pos[1] + d[1] * along, pos[2] + d[2] * along];
      let nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2];
      if (nx * d[0] + ny * d[1] + nz * d[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
      nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
      const albedo = entry.color === undefined ? 0xb8b0a0 : entry.color;
      if (entry.emit) { glyph[i] = star(entry.emit); ink[i] = look ? look.shine(albedo) : albedo; shine[i] = 1; if (blur) { lit[i * 3] = lit[i * 3 + 1] = lit[i * 3 + 2] = 1; alb[i] = albedo; rough[i] = 0.5; } continue; }
      let lr = amb[0], lg = amb[1], lb = amb[2];
      const sk = Math.max(0, -(nx * sun.dir[0] + ny * sun.dir[1] + nz * sun.dir[2])) * (sun.power === undefined ? 1 : sun.power);
      lr += sun.col[0] * sk; lg += sun.col[1] * sk; lb += sun.col[2] * sk;
      for (const L of lights) {
        const vx = L.p[0] - p[0], vy = L.p[1] - p[1], vz = L.p[2] - p[2], dist = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6;
        const nd = Math.max(0, (nx * vx + ny * vy + nz * vz) / dist);
        if (nd <= 0) continue;
        const k = L.power * nd / (1 + (dist / L.r) * (dist / L.r) * 4);
        lr += L.col[0] * k; lg += L.col[1] * k; lb += L.col[2] * k;
      }
      lr *= fade; lg *= fade; lb *= fade;
      if (blur) { lit[i * 3] = lr; lit[i * 3 + 1] = lg; lit[i * 3 + 2] = lb; alb[i] = albedo; rough[i] = grain(cx, cy, p); }
      else choose(i, cx, cy, lr, lg, lb, albedo, entry.ramp || RAMPS.dense, grain(cx, cy, p), p);
    }
    // 3. Lines: where a model stands in front of something farther off (or of nothing), and along a fold sharper
    //    than `creases` degrees, which way the line runs picked as fried-raster picks an edge's glyph.
    const mark = scene.outline !== false || blur ? new Uint32Array(n) : null;
    if (scene.outline !== false) {
      const farther = (a, b) => tri[b] < 0 || (ids[b] !== ids[a] && depth[b] - depth[a] > Math.max(1e-6, depth[a] * 0.02)) || (depth[b] - depth[a] > depth[a] * 0.12 && !runsOn(a, b));
      // Whether b only lies farther because one flat face runs away from the eye (a floor seen low along it, which
      // used to be ruled across at every row): facing the same way, and as deep as a's own face would be there.
      const runsOn = (a, b) => {
        if (tri[a] === tri[b] && mid[a] === mid[b]) return true;
        const nx = nrm[a * 3], ny = nrm[a * 3 + 1], nz = nrm[a * 3 + 2];
        if (nx * nrm[b * 3] + ny * nrm[b * 3 + 1] + nz * nrm[b * 3 + 2] < 0.99) return false;
        const f = cam.fw, da = cam.ray(a % W + 0.5, Math.floor(a / W) + 0.5), db = cam.ray(b % W + 0.5, Math.floor(b / W) + 0.5);
        const flat = (d) => (nx * d[0] + ny * d[1] + nz * d[2]) / (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]);
        return Math.abs(flat(da) / flat(db) * depth[a] - depth[b]) < depth[b] * 0.05;
      };
      const creaseCos = Math.cos((scene.creases === undefined ? 40 : scene.creases) * Math.PI / 180), creases = scene.creases !== 0;
      for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
        const i = cy * W + cx;
        if (tri[i] < 0 || shine[i]) continue;
        const fl = cx === 0 || farther(i, i - 1), fr = cx === W - 1 || farther(i, i + 1), fu = cy === 0 || farther(i, i - W), fd = cy === H - 1 || farther(i, i + W);
        if (fl || fr || fu || fd) {
          const ex = (fr ? 1 : 0) - (fl ? 1 : 0), ey = (fd ? 1 : 0) - (fu ? 1 : 0);
          mark[i] = (ex && ey ? (ex * ey > 0 ? "/" : "\\") : ex ? "|" : ey > 0 ? "_" : ey < 0 ? "‾" : fl && fr ? "|" : "-").codePointAt(0);
          continue;
        }
        if (!creases) continue;
        // A fold: this face and the one to the right or below it differ by more than the crease angle.
        for (const j of [cx < W - 1 ? i + 1 : -1, cy < H - 1 ? i + W : -1]) {
          if (j < 0 || tri[j] < 0 || tri[j] === tri[i] || mid[j] !== mid[i]) continue;
          const ax = nrm[i * 3], ay = nrm[i * 3 + 1], az = nrm[i * 3 + 2], bx = nrm[j * 3], by = nrm[j * 3 + 1], bz = nrm[j * 3 + 2];
          if (ax * bx + ay * by + az * bz >= creaseCos) continue;
          // The fold runs along a x b; on screen that is its right and up parts.
          const lx = ay * bz - az * by, ly = az * bx - ax * bz, lz = ax * by - ay * bx;
          const dx = lx * rt[0] + ly * rt[1] + lz * rt[2], dy = -(lx * up[0] + ly * up[1] + lz * up[2]) / aspect;
          mark[i] = (Math.abs(dx) + Math.abs(dy) < 1e-9 ? (j === i + 1 ? "|" : "-") : edgeGlyph(dx, dy, aspect)).codePointAt(0);
          break;
        }
      }
    }
    // 4. Speed: all that ran through each character while the shutter was open, and the glyphs for that. A line that
    //    lies along the way stays a line; one across it is gone.
    if (blur) {
      const pic = { W, H, aspect, cam, look: scene.camera.look, depth, mid, meshes, lit, alb, grain: rough, mark, shine, long: null, line: null, who: null, stroke: null, ramp: null };
      const moved = blur.spread(pic);
      for (let cy = 0, i = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++, i++) {
        const far = moved ? pic.long[i] : 0, m = far ? pic.who[i] : mid[i];
        if (far) { mark[i] = m >= 0 && pic.line[i] ? cp(pic.stroke(i)) : 0; if (m < 0) { glyph[i] = BLANK; ink[i] = ground; } }
        if (m < 0 || (shine[i] && !far)) continue;
        const d = cam.ray(cx + 0.5, cy + 0.5), along = (mid[i] < 0 ? 1 : depth[i]) / (d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]);
        choose(i, cx, cy, lit[i * 3], lit[i * 3 + 1], lit[i * 3 + 2], alb[i], (far && pic.ramp(i)) || meshes[m].ramp || (meshes[m].emit ? [star(meshes[m].emit), star(meshes[m].emit)] : RAMPS.dense), rough[i], [pos[0] + d[0] * along, pos[1] + d[1] * along, pos[2] + d[2] * along]);
      }
    }
    if (mark) for (let i = 0; i < n; i++) if (mark[i]) { glyph[i] = mark[i]; ink[i] = edgeInk(ink[i], alb[i], fade); }
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) { const i = cy * W + cx; grid.set(cx, top + cy, glyph[i], quantize(ink[i], 6), ground); }
    return { cells: n, hits, triangles: seen.size };
  }

  return {
    render,
    /** How far along the camera's line of sight each character's surface lies (Infinity: nothing), row by row. */
    get depth() { return depth; },
    /** Which model each character shows (its `id`, or its place in `meshes` plus one; 0: nothing). */
    get ids() { return ids; },
  };
}

const star = (emit) => (typeof emit === "object" && emit.ch ? cp(emit.ch) : 0x2a);
const cp = (c) => (typeof c === "number" ? c : typeof c === "string" ? c.codePointAt(0) || BLANK : BLANK);
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
