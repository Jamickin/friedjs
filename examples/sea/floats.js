// What floats in the page examples/sea: boxes of a real material that the sea holds up where they are under it. A small stand-in, to see the sea at
// work: no holes, no breaking, and they only push each other apart. Every number of the water comes from the sea, and every weight from fried-materials.
import { MATERIALS } from "../../addons/fried-materials.js";

const slab = (x, y, z, w, h, d) => { const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2, q = (...p) => [...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]]; return [...q([a, c, g], [b, c, g], [b, e, g], [a, e, g]), ...q([b, c, f], [a, c, f], [a, e, f], [b, e, f]), ...q([b, c, g], [b, c, f], [b, e, f], [b, e, g]), ...q([a, c, f], [a, c, g], [a, e, g], [a, e, f]), ...q([a, e, g], [b, e, g], [b, e, f], [a, e, f]), ...q([a, c, f], [b, c, f], [b, c, g], [a, c, g])]; };
// Round about x, or about y when `up`: rings of [place along it, radius].
function round(rings, n = 8, up = false, x = 0, y = 0, z = 0) {
  const all = [], at = (r, k) => { const a = (k / n) * 2 * Math.PI, u = r[1] * Math.cos(a), v = r[1] * Math.sin(a); return up ? [x + u, y + r[0], z - v] : [x + r[0], y + u, z + v]; };
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const a = at(rings[i], k), b = at(rings[i + 1], k), c = at(rings[i + 1], k + 1), d = at(rings[i], k + 1); all.push(...a, ...d, ...c, ...a, ...c, ...b); }
  for (const [r, flip] of [[rings[0], !up], [rings[rings.length - 1], up]]) for (let k = 1; k + 1 < n; k++) all.push(...at(r, 0), ...at(r, flip ? k : k + 1), ...at(r, flip ? k + 1 : k)); return all;
}
const logs = []; for (let i = 0; i < 7; i++) logs.push(...round([[-2.7 + (i % 2) * 0.2, 0.24], [2.7 - (i % 3) * 0.15, 0.24]], 6, false, 0, 0, (i - 3) * 0.5));

/**
 * size: metres. fill: how much of that box is stuff, the rest being air. cut: into how many pieces the water sees it. low: how far its weight lies below its middle.
 * @type {Record<string, any>}
 */
export const KINDS = {
  raft: { stuff: "pine", size: [5.4, 0.48, 3.5], fill: 0.78, full: 0.78, cut: [5, 1, 3], says: "pine logs: half under", look: [[0xb98546, logs], [0x7a5a30, [...slab(-1.7, 0.3, 0, 0.25, 0.14, 3.6), ...slab(1.7, 0.3, 0, 0.25, 0.14, 3.6)]], [0x8a6a3c, round([[0.2, 0.07], [3, 0.05]], 5, true)], [0xd8432f, [0.05, 3, 0, 0.05, 2.2, 0, 1.3, 2.6, 0.1]]] },
  crate: { stuff: "pine", size: [1.3, 1.3, 1.3], fill: 0.4, cut: [2, 2, 2], says: "a pine crate: a fifth under", look: [[0xd2a25c, slab(0, 0, 0, 1.24, 1.24, 1.24)], [0x8a5f2c, [-1, 1].flatMap((s) => [...slab(0, s * 0.56, 0, 1.34, 0.18, 1.34), ...slab(s * 0.56, 0, 0.56, 0.18, 1.3, 0.18), ...slab(s * 0.56, 0, -0.56, 0.18, 1.3, 0.18)])]] },
  cask: { stuff: "oak", size: [1.5, 1, 1], fill: 0.3, full: 0.8, cut: [3, 2, 2], says: "an oak cask: a quarter under", look: [[0xa8642c, round([[-0.75, 0.4], [-0.3, 0.5], [0.3, 0.5], [0.75, 0.4]], 9)], [0x3c4248, [-0.5, 0.5].flatMap((x) => round([[x - 0.06, 0.475], [x + 0.06, 0.475]], 9))]] },
  buoy: { stuff: "cork", size: [1.5, 1.2, 1.5], fill: 1, full: 0.8, cut: [3, 2, 3], low: 0.9, weight: 250, says: "cork over iron: it always gets up", look: [[0xd8432f, round([[-0.6, 0.55], [0, 0.75], [0.35, 0.75], [0.6, 0.4]], 8, true)], [0x50565e, round([[0.6, 0.1], [2.5, 0.06]], 5, true)], [0xffe9a0, slab(0, 2.6, 0, 0.3, 0.34, 0.3)]] },
  ice: { stuff: "ice", size: [2.6, 1.6, 2], fill: 1, cut: [3, 2, 3], says: "ice: nine tenths under water", look: [[0xd6eef4, round([[-0.8, 1.05], [0.1, 1.3], [0.8, 0.8]], 7, true)]] },
  cannon: { stuff: "cast iron", size: [2.2, 0.5, 0.5], fill: 0.5, full: 0.5, cut: [2, 1, 1], says: "cast iron: it's gone", look: [[0x484e56, round([[-1.1, 0.25], [0.1, 0.2], [1, 0.14], [1.1, 0.19]], 8)]] },
};
export const NAMES = Object.keys(KINDS);

/** A world of them on a sea of fried-sea: add(name, x, z), step(dt), draw(part) -> models. */
export function createFloats(sea, { most = 14 } = {}) {
  const list = [], s = { y: 0, up: 0, nx: 0, ny: 1, nz: 0, white: false }, w = { x: 0, y: 0, z: 0 };
  function turned(b) { const [x, y, z, c] = b.turn, R = b.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - c * z); R[2] = 2 * (x * z + c * y); R[3] = 2 * (x * y + c * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - c * x); R[6] = 2 * (x * z - c * y); R[7] = 2 * (y * z + c * x); R[8] = 1 - 2 * (x * x + y * y); }
  // A push (jx, jy, jz), N·s, at (x, y, z) from its middle.
  function push(b, jx, jy, jz, x, y, z) {
    const { v, spin, R, lazy, mass } = b, tx = y * jz - z * jy, ty = z * jx - x * jz, tz = x * jy - y * jx; v[0] += jx / mass; v[1] += jy / mass; v[2] += jz / mass;
    const a = (R[0] * tx + R[3] * ty + R[6] * tz) / lazy[0], c = (R[1] * tx + R[4] * ty + R[7] * tz) / lazy[1], d = (R[2] * tx + R[5] * ty + R[8] * tz) / lazy[2]; spin[0] += R[0] * a + R[1] * c + R[2] * d; spin[1] += R[3] * a + R[4] * c + R[5] * d; spin[2] += R[6] * a + R[7] * c + R[8] * d;
  }
  function soak(b, dt) {
    const { at, v, spin, R, bits, half, room } = b, each = room / (bits.length / 3), thick = sea.thick, e = Math.abs(R[3]) * half[0] + Math.abs(R[4]) * half[1] + Math.abs(R[5]) * half[2], share = b.mass / (bits.length / 3); let wet = 0;
    for (let k = 0; k < bits.length; k += 3) {
      const p = bits[k], q = bits[k + 1], r = bits[k + 2], x = R[0] * p + R[1] * q + R[2] * r, y = R[3] * p + R[4] * q + R[5] * r, z = R[6] * p + R[7] * q + R[8] * r, X = at[0] + x, Y = at[1] + y, Z = at[2] + z;
      // Off a coast the ground holds it up too, and holds on to it.
      const into = sea.tide - sea.deep(X, Z) - (Y - e); if (into > 0) { const ux = v[0] + spin[1] * z - spin[2] * y, uy = v[1] + spin[2] * x - spin[0] * z, uz = v[2] + spin[0] * y - spin[1] * x, grip = 1 - Math.exp(-5 * dt); push(b, -ux * share * grip, share * Math.max(0, Math.min(into, 0.5) * 60 * dt - uy * 0.25), -uz * share * grip, x, y, z); }
      sea.at(X, Z, s); const under = Math.max(0, Math.min(1, (s.y - Y + e) / (2 * e))); if (!under) continue; wet += under;
      // Held up by the water it pushes aside, which on a slope of the sea pushes down the slope as well.
      const f = (thick * sea.gravity * each * under * dt) / s.ny; push(b, f * s.nx, f * s.ny, f * s.nz, x, y, z);
      sea.moves(X, Math.min(Y, s.y), Z, w); const ux = v[0] + spin[1] * z - spin[2] * y - w.x, uy = v[1] + spin[2] * x - spin[0] * z - w.y, uz = v[2] + spin[0] * y - spin[1] * x - w.z, fast = Math.sqrt(ux * ux + uy * uy + uz * uz), hold = thick * under * (0.5 * Math.cbrt(each) ** 2 * fast + 0.35 * each) * dt, j = hold / (1 + hold / share);
      push(b, -ux * j, -uy * j, -uz * j, x, y, z);
    }
    b.wet = wet / (bits.length / 3);
  }
  const floats = {
    list,
    add(name, x, z, high = 1.2) {
      const kind = KINDS[name], [l, h, d] = kind.size, full = kind.full || 1, room = l * h * d * full, mass = l * h * d * kind.fill * MATERIALS[kind.stuff].density + (kind.weight || 0), low = kind.low || 0, [nx, ny, nz] = kind.cut, bits = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) bits.push(((i + 0.5) / nx - 0.5) * l, ((j + 0.5) / ny - 0.5) * h + low * 0.4, ((k + 0.5) / nz - 0.5) * d);
      const a = list.length * 2.4, flat = name === "raft" ? 0 : 0.35, n = Math.sqrt(1 + flat * flat), models = kind.look.map(([color, local]) => ({ local, entry: { mesh: { name, triangles: local.length / 9, positions: new Float32Array(local.length), normals: new Float32Array(local.length / 3), stamp: 0 }, color, id: 20 + NAMES.indexOf(name) } }));
      const b = { name, kind, mass, room, bits, half: [l / nx / 2, h / ny / 2, d / nz / 2], lift: low * 0.4, reach: Math.cbrt(l * h * d) * 0.62, lazy: [mass * (h * h + d * d) / 12, mass * (l * l + d * d) / 12, mass * (l * l + h * h) / 12].map((q) => q * 1.3), at: [x, Math.max(sea.level(x, z), sea.tide - sea.deep(x, z)) + (name === "raft" ? 0.1 : high + h), z], was: [0, 0, 0], v: [0, name === "raft" ? 0 : -1, 0], spin: [0, 0, 0], turn: [flat * Math.cos(a) / n, 0, flat * Math.sin(a) / n, 1 / n], before: [0, 0, 0, 1], R: new Float64Array(9), wet: 0, models };
      b.was = [...b.at]; b.before = [...b.turn]; turned(b); if (list.length >= most) { const i = list.findIndex((o) => o.name !== "raft"); list.splice(i < 0 ? 0 : i, 1); } list.push(b); return b;
    },
    step(dt) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].at[1] < -25) list.splice(i, 1);
      for (const b of list) { for (let k = 0; k < 3; k++) b.was[k] = b.at[k]; for (let k = 0; k < 4; k++) b.before[k] = b.turn[k]; b.v[1] -= sea.gravity * dt; soak(b, dt); }
      for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { const a = list[i], b = list[j], x = a.at[0] - b.at[0], y = a.at[1] - b.at[1], z = a.at[2] - b.at[2], far = Math.sqrt(x * x + y * y + z * z) || 1, in_ = a.reach + b.reach - far; if (in_ <= 0) continue; const m = (a.mass * b.mass) / (a.mass + b.mass), rush = ((a.v[0] - b.v[0]) * x + (a.v[1] - b.v[1]) * y + (a.v[2] - b.v[2]) * z) / far, J = Math.max(0, m * (in_ * 4 - rush) * 0.3) / far; push(a, x * J, y * J, z * J, 0, 0, 0); push(b, -x * J, -y * J, -z * J, 0, 0, 0); }
      for (const b of list) { const { at, v, spin, turn: q } = b; for (let k = 0; k < 3; k++) at[k] += v[k] * dt; const [x, y, z, c] = q, [a, d, e] = spin, h = dt / 2; q[0] += h * (a * c + d * z - e * y); q[1] += h * (d * c + e * x - a * z); q[2] += h * (e * c + a * y - d * x); q[3] -= h * (a * x + d * y + e * z); const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); for (let k = 0; k < 4; k++) q[k] /= l; turned(b); }
    },
    /** Their models as they stand `part` of the way from the step before to this one. */
    draw(part = 1) {
      const meshes = [], R = new Float64Array(9), g = { turn: [0, 0, 0, 1], R };
      for (const b of list) {
        let same = 0; for (let k = 0; k < 4; k++) same += b.before[k] * b.turn[k]; let l = 0; for (let k = 0; k < 4; k++) { g.turn[k] = b.before[k] * (same < 0 ? -1 : 1) * (1 - part) + b.turn[k] * part; l += g.turn[k] ** 2; } l = Math.sqrt(l); for (let k = 0; k < 4; k++) g.turn[k] /= l; turned(g);
        const x = b.was[0] + (b.at[0] - b.was[0]) * part, y = b.was[1] + (b.at[1] - b.was[1]) * part, z = b.was[2] + (b.at[2] - b.was[2]) * part;
        for (const { local, entry } of b.models) {
          const P = entry.mesh.positions, N = entry.mesh.normals; for (let i = 0; i < local.length; i += 3) { const p = local[i], q = local[i + 1] + b.lift, r = local[i + 2]; P[i] = x + R[0] * p + R[1] * q + R[2] * r; P[i + 1] = y + R[3] * p + R[4] * q + R[5] * r; P[i + 2] = z + R[6] * p + R[7] * q + R[8] * r; }
          for (let o = 0; o < P.length; o += 9) { const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; N[o / 3] = nx / n; N[o / 3 + 1] = ny / n; N[o / 3 + 2] = nz / n; }
          entry.mesh.stamp++; meshes.push(entry);
        }
      }
      return meshes;
    },
  };
  return floats;
}
