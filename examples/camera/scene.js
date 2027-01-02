// The world of the page examples/camera, without a page: a bay with an island, a fort and seven ships, drawn in as much detail as the zoom asks for.
// From far off a ship is a hull and two sails. Nearer she is built of every plank in her list, and nearer still somebody stands on her deck, and a cat sits on the house.
import { shapeOf, bothSides } from "../../addons/fried-shipyard.js";
import { ketch } from "../hulls/ships.js";

const ISLAND = { x: 46, z: -58, r: 40, high: 12 }, WATER = 1.25;                        // WATER: how deep a ketch sits
const NAMES = ["Wandering Gull", "Salt Biscuit", "Patient Widow", "Copper Kettle", "Second Chance", "Lazy Tuesday", "Honest Liar"];
export const EDGES = [2.5, 9, 24];                                                     // pixels to a metre, from which there is more to see

/** How high the land is, for the camera too: it stays above it. */
export function ground(x, z) {
  const dx = x - ISLAND.x, dz = z - ISLAND.z, a = Math.atan2(dz, dx), r = ISLAND.r * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7)), d = Math.sqrt(dx * dx + dz * dz) / r;
  if (d >= 1) return 0; const s = 1 - d * d; return ISLAND.high * s * s + 1.6 * Math.min(1, s * 5) - 0.6 * (1 - Math.min(1, s * 8));
}

// A heap of triangles in one colour, written anew in every picture.
function heap(color, more = {}, room = 256) {
  let P = new Float32Array(room * 9), N = new Float32Array(room * 3);
  const entry = { mesh: { name: "heap", triangles: 0, positions: P, normals: N, stamp: 0 }, color, ...more }, h = {
    n: 0, entry,
    tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
      if ((h.n + 1) * 9 > P.length) { const p = new Float32Array(P.length * 2), n = new Float32Array(N.length * 2); p.set(P); n.set(N); P = entry.mesh.positions = p; N = entry.mesh.normals = n; }
      const o = h.n * 9, u = bx - ax, v = by - ay, w = bz - az, q = cx - ax, r = cy - ay, s = cz - az, nx = v * s - w * r, ny = w * q - u * s, nz = u * r - v * q, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz;
      N[h.n * 3] = nx / l; N[h.n * 3 + 1] = ny / l; N[h.n * 3 + 2] = nz / l; h.n++;
    },
    /** The triangles of T, turned (c, s: the cosine and sine) and moved to (x, y, z). */
    put(T, x, y, z, c, s) { for (let i = 0; i < T.length; i += 9) h.tri(x + T[i] * c - T[i + 2] * s, y + T[i + 1], z + T[i] * s + T[i + 2] * c, x + T[i + 3] * c - T[i + 5] * s, y + T[i + 4], z + T[i + 3] * s + T[i + 5] * c, x + T[i + 6] * c - T[i + 8] * s, y + T[i + 7], z + T[i + 6] * s + T[i + 8] * c); },
    close() { entry.mesh.triangles = h.n; entry.mesh.stamp++; return entry; },
  };
  return h;
}
// Eight corners, 0 to 3 round one face and 4 to 7 behind it, as twelve triangles that face outwards.
const FACES = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
function solid(q) {
  const m = [0, 1, 2].map((k) => q.reduce((s, p) => s + p[k], 0) / 8), out = [];
  for (const f of FACES) {
    const [a, b, c, d] = f.map((i) => q[i]), n = [0, 1, 2].map((k) => { const i = (k + 1) % 3, j = (k + 2) % 3; return (c[i] - a[i]) * (d[j] - b[j]) - (c[j] - a[j]) * (d[i] - b[i]); }), away = [0, 1, 2].reduce((s, k) => s + n[k] * ((a[k] + b[k] + c[k] + d[k]) / 4 - m[k]), 0);
    out.push(...(away >= 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
  }
  return out;
}
const block = (x, y, z, w, h, d, top = 1) => { const at = (sx, sy, sz) => [x + (sx * w * (sy > 0 ? top : 1)) / 2, y + (sy > 0 ? h : 0), z + (sz * d * (sy > 0 ? top : 1)) / 2]; return solid([at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1)]); };
/** Lists of triangles by colour. */
const byColor = (pairs) => { const m = new Map(); for (const [color, T] of pairs) { if (!m.has(color)) m.set(color, []); m.get(color).push(...T); } return [...m].map(([color, T]) => ({ color, T: new Float32Array(T) })); };

// ---- a ship, in three ways
const HULL = [[0.3, 3.1, 1.7], [4, 2.6, 2.3], [11, 2.7, 2.1], [16.2, 3.4, 0.2]];
function far(side, sail) {
  const T = [], deck = [], q = (L, a, b, c, d) => L.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < 3; i++) { const [x, h, w] = HULL[i], [X, H, W] = HULL[i + 1]; for (const s of [-1, 1]) q(T, [x, h, s * w], [x, 0.4, s * w * 0.6], [X, 0.4, s * W * 0.6], [X, H, s * W]); q(deck, [x, h - 0.3, w], [X, H - 0.3, W], [X, H - 0.3, -W], [x, h - 0.3, -w]); }
  q(T, [0.3, 3.1, -1.7], [0.3, 3.1, 1.7], [0.3, 0.4, 1], [0.3, 0.4, -1]); const S = []; q(S, [9.4, 4.4, 0], [3.8, 4.7, 0.2], [5, 12.8, 0.2], [9.4, 10.4, 0]); q(S, [2.5, 4.4, 0], [-1.4, 4.5, 0.1], [2.1, 9.1, 0], [2.5, 9.2, 0]);
  return byColor([[side, T], [0xcfa76a, deck], [sail, S], [0xb98a4e, block(9.6, 2, 0, 0.35, 13, 0.35)], [0xb98a4e, block(2.6, 2, 0, 0.25, 7.6, 0.25)]]);
}
function near(side, sail) { return byColor(bothSides(ketch().parts).filter((p) => p.role !== "wall" && !/cask|ballast/.test(p.name)).map((p) => [p.color === 0x2f6f8f ? side : p.role === "sail" && p.color !== 0xc8553d ? sail : p.color ?? 0xb98a4e, solid(shapeOf(p).corners)])); }
// Somebody 1.7 m tall, facing along x.
const person = (x, y, z, shirt, hat) => [[0x3a3f52, block(x, y, z - 0.11, 0.17, 0.8, 0.17)], [0x3a3f52, block(x, y, z + 0.11, 0.17, 0.8, 0.17)], [shirt, block(x, y + 0.8, z, 0.28, 0.58, 0.46, 0.9)], [shirt, block(x + 0.14, y + 0.92, z - 0.28, 0.42, 0.13, 0.13)], [shirt, block(x + 0.14, y + 0.92, z + 0.28, 0.42, 0.13, 0.13)], [0xd9a06c, block(x, y + 1.4, z, 0.22, 0.25, 0.22)], [hat, block(x, y + 1.62, z, 0.46, 0.05, 0.46)], [hat, block(x, y + 1.66, z, 0.25, 0.14, 0.25)], [0x20252c, block(x + 0.115, y + 1.53, z - 0.05, 0.02, 0.04, 0.04)], [0x20252c, block(x + 0.115, y + 1.53, z + 0.05, 0.02, 0.04, 0.04)]];
/** Where the cat sits, on the house of the first ship, in her own frame. */
export const CAT = { x: 5.9, y: 3.98, z: 0.35 };
const cat = (x, y, z) => { const fur = 0xe08a3c, pale = 0xf6e3c4, dark = 0x2a1c14; return [[fur, block(x - 0.08, y, z, 0.3, 0.3, 0.2, 0.7)], [fur, block(x + 0.05, y + 0.24, z, 0.2, 0.18, 0.2, 0.92)], [fur, block(x + 0.05, y + 0.41, z - 0.065, 0.04, 0.09, 0.06, 0.1)], [fur, block(x + 0.05, y + 0.41, z + 0.065, 0.04, 0.09, 0.06, 0.1)], [pale, block(x + 0.155, y + 0.25, z, 0.04, 0.07, 0.1)], [dark, block(x + 0.18, y + 0.3, z, 0.02, 0.02, 0.03)], [dark, block(x + 0.15, y + 0.345, z - 0.05, 0.015, 0.035, 0.025)], [dark, block(x + 0.15, y + 0.345, z + 0.05, 0.015, 0.035, 0.025)], [pale, block(x + 0.1, y, z - 0.05, 0.08, 0.05, 0.05)], [pale, block(x + 0.1, y, z + 0.05, 0.08, 0.05, 0.05)], [fur, block(x - 0.27, y, z + 0.1, 0.32, 0.06, 0.06)], [pale, block(x - 0.42, y, z + 0.1, 0.08, 0.065, 0.065)]]; };
function crew(i) {
  const shirts = [0xb9493a, 0xe8e0c8, 0x4f7f6a, 0xd1a13c], lamp = [[0x30363c, block(0.5, 4.1, 0, 0.3, 0.06, 0.3)], [0x30363c, block(0.5, 4.52, 0, 0.3, 0.1, 0.3, 0.4)], [0x5b3b22, block(0.5, 2.9, 0, 0.1, 1.2, 0.1)]], rope = [[0xe2d3a4, block(12.9, 2.75, 0.5, 0.6, 0.12, 0.6)], [0x8a6a3a, block(12.9, 2.87, 0.5, 0.3, 0.02, 0.3)]];
  return byColor([...person(1.6, 2.72, 0.1, shirts[i % 4], 0x5b3b22), ...person(13.2, 2.75, -0.5, shirts[(i + 2) % 4], 0x2f3b4a), ...lamp, ...rope, ...(i === 0 ? cat(CAT.x, CAT.y, CAT.z) : [])]);
}
const LIGHT = new Float32Array(block(0.5, 4.16, 0, 0.2, 0.36, 0.2));

export function createScene({ level }) {
  const S = { time: 0, ships: /** @type {any[]} */ ([]), blasts: /** @type {any[]} */ ([]), drawn: 0, triangles: 0, parts: [0, 0, 0, 0] };
  const SIDES = [0x2f6f8f, 0x7a4d28, 0x8f3f35, 0x2f7f5f, 0x6a5a8f, 0x9a7a2c, 0x46525e], SAILS = [0xf0e6cc, 0xe8d0a8, 0xf0e6cc, 0xd9826a, 0xf0e6cc, 0xbfd0d8, 0xf0e6cc];
  // Two at anchor, five that go round.
  const PLACE = [[6, 8, 0.5, 0], [-34, -22, 2.2, 0], [-58, 34, 18, 2.4], [22, 46, 16, 2.8], [ISLAND.x, ISLAND.z, 54, 3.4], [-72, -52, 22, -2.6], [-34, -104, 20, 3]];
  PLACE.forEach(([x, z, r, pace], i) => S.ships.push({ i, name: NAMES[i], cx: x, cz: z, round: pace ? r : 0, pace, a: i * 2.1 + (i === 4 ? 3 : 0), yaw: pace ? 0 : r, x, y: 0, z, r: 9, stage: -1, forms: [far(SIDES[i], SAILS[i]), near(SIDES[i], SAILS[i]), crew(i)] }));
  const heaps = new Map(), put = (form, x, y, z, c, s) => { for (const { color, T } of form) { let h = heaps.get(color); if (!h) heaps.set(color, (h = heap(color, { id: 10 + heaps.size }, 1024))); h.put(T, x, y, z, c, s); } };
  const glow = heap(0xffd070, { id: 5, emit: { ch: "*" }, shadow: false }), fire = heap(0xffa030, { id: 6, emit: { ch: "#" }, shadow: false }), smoke = heap(0xe8e4da, { id: 7, shadow: false }, 1024), spray = heap(0xf4fdff, { id: 8, shadow: false }, 1024);

  // ---- the island: rings of land, a fort, huts, palms and a few people
  const land = (() => {
    const sand = heap(0xe6cf94, { id: 1 }, 1024), grass = heap(0x6fa34a, { id: 2 }, 2048), rock = heap(0x8d8f7c, { id: 3 }, 512), at = (a, d) => { const x = ISLAND.x + Math.cos(a) * d * ISLAND.r * 1.24, z = ISLAND.z + Math.sin(a) * d * ISLAND.r * 1.24; return [x, ground(x, z) || -1.5, z]; }, many = 44, rings = 16;
    for (let i = 0; i < many; i++) for (let j = 0; j < rings; j++) { const a = (i / many) * Math.PI * 2, b = ((i + 1) / many) * Math.PI * 2, p = at(a, j / rings), q = at(b, j / rings), r = at(b, (j + 1) / rings), s = at(a, (j + 1) / rings), high = (p[1] + q[1] + r[1] + s[1]) / 4, h = high < 2.1 ? sand : high > 11.8 ? rock : grass; h.tri(...p, ...q, ...r); h.tri(...p, ...r, ...s); }
    const made = [], on = (x, z, parts) => { const y = ground(x, z); for (const [color, T] of parts) made.push([color, T.map((v, k) => (k % 3 === 0 ? v + x : k % 3 === 1 ? v + y : v + z))]); };
    const stone = 0xb5ae9c, dark = 0x3a3630; on(ISLAND.x, ISLAND.z, [[stone, block(0, -2, 0, 15, 6, 15, 0.93)], [dark, block(0, 0.4, 7.25, 2, 2.8, 0.4)], ...[-1, 1].flatMap((u) => [-1, 1].map((v) => [stone, block(u * 6.6, -2, v * 6.6, 3.6, 8.2, 3.6, 0.9)])), ...[-4.4, -2.2, 0, 2.2, 4.4].flatMap((u) => [[stone, block(u, 4, 6.6, 1.2, 1, 0.8)], [stone, block(6.6, 4, u, 0.8, 1, 1.2)], [stone, block(-6.6, 4, u, 0.8, 1, 1.2)]]), [0x6b4a2c, block(0, 4, 0, 0.3, 9, 0.3)], [0x20252c, block(1.7, 11.2, 0, 3.2, 1.9, 0.1)], [0xf4f0e0, block(1.7, 11.9, 0.06, 0.8, 0.8, 0.06)]]);
    for (const [x, z, w, roof] of [[-23, 21, 4.4, 0xc8693a], [-17, 27, 5, 0xb9493a], [-10, 30, 4.2, 0xd08a3c], [0, 32, 5.2, 0xb9493a], [9, 30, 4.4, 0xc8693a], [-25, 12, 4, 0xd08a3c]]) on(ISLAND.x + x, ISLAND.z + z, [[0xefe2c2, block(0, -1, 0, w, 3.6, w * 0.8)], [roof, block(0, 2.6, 0, w * 1.16, 1.8, w, 0.12)], [0x5b3b22, block(0.3, 0, w * 0.4, 0.9, 1.8, 0.12)], [0x47697a, block(-w * 0.28, 1, w * 0.4, 0.7, 0.7, 0.12)]]);
    for (let i = 0; i < 16; i++) { const a = i * 2.4 + 0.4, d = 0.62 + 0.17 * ((i * 7) % 5) / 5, x = ISLAND.x + Math.cos(a) * ISLAND.r * d, z = ISLAND.z + Math.sin(a) * ISLAND.r * d, tall = 4.6 + (i % 3) * 0.8; if (ground(x, z) < 0.8) continue; on(x, z, [[0x8a6a3a, block(0, -0.3, 0, 0.42, tall + 0.3, 0.42, 0.7)], ...[0, 1, 2, 3, 4, 5].map((k) => { const b = k * 1.047 + i, c = Math.cos(b), s = Math.sin(b), w = 0.45, T = [], e = [0, tall, 0], m = [c * 1.5, tall + 0.55, s * 1.5], f = [c * 2.9, tall - 0.7, s * 2.9], g = [-s * w, 0, c * w], p = (u, sg) => [u[0] + g[0] * sg, u[1], u[2] + g[2] * sg]; T.push(...e, ...p(m, 1), ...p(m, -1), ...p(m, 1), ...f, ...p(m, -1)); return [k % 2 ? 0x3f8a3a : 0x56a044, T]; })]); }
    on(ISLAND.x - 12, ISLAND.z + 35, person(0, 0, 0, 0xe8e0c8, 0xd1a13c)); on(ISLAND.x - 5, ISLAND.z + 36, person(0, 0, 0, 0x4f7f6a, 0x5b3b22)); return { ground: [sand, grass, rock].map((h) => h.close()), made: byColor(made) };
  })();
  for (const { color, T } of land.made) { const h = heap(color, { id: 40 + land.ground.length }, Math.max(64, T.length / 9)); h.put(T, 0, 0, 0, 1, 0); land.ground.push(h.close()); }

  S.step = (dt) => {
    S.time += dt;
    for (const s of S.ships) { if (s.round) { s.a += (s.pace / s.round) * dt; s.x = s.cx + Math.cos(s.a) * s.round; s.z = s.cz + Math.sin(s.a) * s.round; s.yaw = s.a + (s.pace > 0 ? Math.PI / 2 : -Math.PI / 2); } s.y = level(s.x, s.z) * 0.5; }
    while (S.blasts.length && S.time - S.blasts[0].t > 2.2) S.blasts.shift();
  };
  /** Her own (x, y, z), 0 at the stern, in the world: -> { x, y, z }, the same object each time. */
  const spot = { x: 0.5, y: 0.5, z: 0.5 }; S.aboard = (s, x, y, z, out = spot) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), a = x - 8; out.x = s.x + a * c - z * n; out.y = s.y + y - WATER; out.z = s.z + a * n + z * c; return out; };
  S.blast = (x, z) => { S.blasts.push({ x, z, t: S.time }); };
  const star = (h, x, y, z, r) => { h.tri(x - r, y - r * 0.5, z, x + r, y - r * 0.5, z, x, y + r, z); h.tri(x - r, y + r * 0.4, z, x, y - r, z, x + r, y + r * 0.4, z); h.tri(x, y - r * 0.5, z - r, x, y - r * 0.5, z + r, x, y + r, z); h.tri(x - r, y, z - r, x + r, y, z + r, x + r, y, z - r); h.tri(x - r, y, z - r, x - r, y, z + r, x + r, y, z + r); };
  const out = [];
  /** cam: the fried-camera. What can't be in the picture is left out, and what is small in it is drawn simply. */
  S.draw = (cam) => {
    out.length = 0; for (const h of heaps.values()) h.n = 0; glow.n = fire.n = smoke.n = spray.n = 0; S.drawn = 0; S.parts.fill(0);
    for (const s of S.ships) {
      if (!cam.sees(s.x, s.y + 5, s.z, 13)) { s.stage = -1; continue; } const at = cam.project(s.x, s.y + 2, s.z), stage = (s.stage = cam.stage(EDGES, s.stage, at ? at.unit : 1e9)); S.drawn++; S.parts[stage]++;
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), x = s.x - 8 * c, y = s.y - WATER, z = s.z - 8 * n; put(s.forms[stage >= 2 ? 1 : 0], x, y, z, c, n); if (stage >= 3) { put(s.forms[2], x, y, z, c, n); glow.put(LIGHT, x, y, z, c, n); }
    }
    for (const b of S.blasts) { const t = S.time - b.t; if (t < 0.4) for (let k = 0; k < 7; k++) star(k & 1 ? fire : glow, b.x + Math.cos(k * 0.9) * t * 9, 1.5 + t * (4 + k * 1.6), b.z + Math.sin(k * 0.9) * t * 9, 0.7 + t * 4); if (t < 1.6) for (let k = 0; k < 9; k++) { const a = k * 0.7, r = t * (3 + (k % 3) * 1.6), y = 12 * t * (1 + (k % 4) * 0.22) - 9.8 * t * t; if (y > -1) star(spray, b.x + Math.cos(a) * r, y, b.z + Math.sin(a) * r, 0.9 - t * 0.3); } for (let k = 0; k < 4; k++) star(smoke, b.x + Math.cos(k * 1.7) * t * 2, 3 + t * (4 + k * 1.3), b.z + Math.sin(k * 1.7) * t * 2, (1 + t * 1.9) * Math.max(0.05, 1 - t / 2.2)); }
    if (cam.sees(ISLAND.x, 4, ISLAND.z, ISLAND.r * 1.3)) out.push(...land.ground); for (const h of heaps.values()) if (h.n) out.push(h.close()); for (const h of [glow, fire, smoke, spray]) if (h.n) out.push(h.close());
    S.triangles = out.reduce((a, e) => a + e.mesh.triangles, 0); return out;
  };
  /** The ship that was tapped: the nearest one to that place on the screen. */
  S.nearest = (cam, x, y) => { let best = null, least = Infinity; for (const s of S.ships) { const p = cam.project(s.x, s.y + 3, s.z); if (!p) continue; const d = Math.hypot(p.x - x, p.y - y) - 7 * p.unit; if (d < 26 && d < least) { least = d; best = s; } } return best; };
  S.step(0); return S;
}
export const HOMES = { island: { x: ISLAND.x, y: 4, z: ISLAND.z + 8 } };
