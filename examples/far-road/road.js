// A long road between houses, made in code: what there is to see on it, and where the ground lies. No drawing here.
// Units are metres: `s` along the road, `o` to the side of its middle (right of the way it is driven), y up. It comes back to
// itself after LONG metres, and is built a good way past that, so that a car set back by LONG sees the same road ahead.
import { RAMPS } from "../../addons/fried-look.js";
import { createMesh } from "../../addons/fried-mesh.js";

export const LONG = 2000, TILE = 50, ROAD = 3.7, WALL = 7.6, SIDE = 85;
const TAU = Math.PI * 2;
/** The road's own bends and its ups and downs. */
const bend = (s) => 34 * Math.sin(TAU * s / LONG) + 11 * Math.sin(TAU * 3 * s / LONG + 1), rise = (s) => 9 * Math.sin(TAU * s / LONG) + 3 * Math.sin(TAU * 3 * s / LONG + 2);
/** The way it runs at `s`, in rad. */
export const headingAt = (s) => Math.atan2(bend(s + 0.5) - bend(s - 0.5), 1);
/** The spot `o` beside the road at `s`, `e` above the ground, which climbs a little to both sides. */
export function spot(s, o = 0, e = 0) { const a = headingAt(s), up = Math.max(0, Math.abs(o) - 12) / 73; return [s - Math.sin(a) * o, rise(s) + up * up * 9 + e, bend(s) + Math.cos(a) * o]; }

// keep: what has to be seen however far off, for fried-far: where the road goes.
const chars = (t) => [...t], flat = (t) => Object.assign([...t], { flat: true });      // (flat: ground, whose characters come from its own grain, not from the light)
export const STUFF = {
  grass: { color: 0x44782f, ramp: flat("  ..,,''\"vw") }, verge: { color: 0x75602f, ramp: flat("   ...,,;~") }, road: { color: 0x565b6a, ramp: flat("       ..:") },
  kerb: { color: 0xa8a294, ramp: chars("===="), keep: true }, line: { color: 0xe8e2cc, ramp: chars(" -==##"), keep: true },
  wallA: { color: 0xe2b98a, ramp: RAMPS.wall }, wallB: { color: 0xd9d4c4, ramp: RAMPS.wall }, wallC: { color: 0xc77e55, ramp: RAMPS.wall }, gate: { color: 0x7d8794, ramp: chars(" .:|||‖") },
  house: { color: 0xe6d7b8, ramp: RAMPS.wall }, roofA: { color: 0xd8623a, ramp: chars(" .-~=≈≡#") }, roofB: { color: 0x9c5a44, ramp: chars(" .-~=≈≡#") }, roofC: { color: 0x8a96a3, ramp: chars(" .-~=≈≡#") },
  trunk: { color: 0x8a6238, ramp: RAMPS.wood }, leafA: { color: 0x4fae4a, ramp: chars(" .:*%&&@") }, leafB: { color: 0x2f8a55, ramp: chars(" .:*%&&@") }, leafC: { color: 0x9cbf3a, ramp: chars(" .:*%&&@") },
  post: { color: 0xc9c0ae, ramp: RAMPS.wall, keep: true }, lamp: { color: 0xffd08a, emit: { ch: "o" }, keep: true },
};
// Numbers that look random and are the same every time.
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** The twelve triangles of a box standing on (0, 0, 0), `long` along x, `high`, `wide` along z; `top` is how much of that its lid keeps. */
export function box(long, high, wide, top = 1) {
  const p = (i) => { const k = i & 2 ? top : 1; return [(i & 1 ? 0.5 : -0.5) * long * k, i & 2 ? high : 0, (i & 4 ? 0.5 : -0.5) * wide * k]; }, out = [];
  for (const [a, b, c, d] of [[0, 4, 6, 2], [1, 3, 7, 5], [2, 6, 7, 3], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6]]) out.push(...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d));
  return out;
}

/** The road and all beside it, `length` metres of it, as tiles: `[{ meshes: [{ kind, mesh, color, ramp, id }] }]`, each about TILE metres square. */
export function buildRoad(length = LONG + 4100) {
  const tiles = new Map();
  const add = (what, tris) => {
    for (let o = 0; o < tris.length; o += 9) {
      const k = Math.floor((tris[o] + tris[o + 3] + tris[o + 6]) / 3 / TILE) + "," + Math.floor((tris[o + 2] + tris[o + 5] + tris[o + 8]) / 3 / TILE);
      let t = tiles.get(k); if (!t) tiles.set(k, t = {});
      const lot = t[what] || (t[what] = []); for (let q = 0; q < 9; q++) lot.push(tris[o + q]);
    }
  };
  const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], strip = (what, s0, s1, o0, o1, e) => add(what, quad(spot(s0, o0, e), spot(s1, o0, e), spot(s1, o1, e), spot(s0, o1, e)));
  const stand = (what, s, o, turn, long, high, wide, lift = 0, top = 1) => { const t = box(long, high, wide, top), a = headingAt(s) + turn, c = Math.cos(a), n = Math.sin(a), at = spot(s, o, lift); for (let i = 0; i < t.length; i += 3) { const x = t[i], z = t[i + 2]; t[i] = at[0] + x * c - z * n; t[i + 1] += at[1]; t[i + 2] = at[2] + x * n + z * c; } add(what, t); };
  const bands = [WALL, 14, 21, 29, 38, 48, 59, 71, SIDE];
  for (let block = 0; block * 25 < length + 100; block++) {
    const s0 = block * 25 - 100, r = random(((s0 + LONG) % LONG) / 25 + 7), pick = (a) => a[Math.floor(r() * a.length)];
    for (let k = 0; k < 4; k++) for (const side of [-1, 1]) for (let b = 0; b + 1 < bands.length; b++) strip("grass", s0 + k * 6.25, s0 + k * 6.25 + 6.25, side * bands[b], side * bands[b + 1], 0);
    for (const s of [s0, s0 + 12.5]) { strip("verge", s, s + 12.5, -WALL, WALL, 0.1); strip("road", s, s + 12.5, -ROAD, ROAD, 0.2); }
    for (let k = 0; k < 4; k++) strip("line", s0 + k * 6.25, s0 + k * 6.25 + 2.4, -0.12, 0.12, 0.3);
    for (const side of [-1, 1]) {
      const wall = pick(["wallA", "wallB", "wallC"]), tall = 1.5 + r() * 0.8, gate = Math.floor(r() * 5);
      for (let k = 0; k < 5; k++) { const s = s0 + k * 5; strip("kerb", s, s + 5, side * ROAD, side * (ROAD + 0.5), 0.3); stand(k === gate ? "gate" : wall, s + 2.5, side * WALL, 0, 5.05, (k === gate ? 1.5 : tall) + 0.7, 0.45, -0.7); }
      for (const o of [17, 40, 62]) {
        if (r() < 0.2) continue;
        const w = 8 + r() * 6, d = 7 + r() * 5, hi = r() < 0.3 ? 5.6 : 2.9, s = s0 + 12 + r() * 3, turn = (r() - 0.5) * 0.3, roof = pick(["roofA", "roofA", "roofB", "roofC"]);
        stand("house", s, side * (o + r() * 4), turn, w, hi + 2.4, d, -2.4); stand(roof, s, side * (o + r() * 2), turn, w + 1, 2.3, d + 1, hi, 0.45);
      }
      for (let k = 0; k < 7; k++) { const o = side * (11 + r() * 60), s = s0 + r() * 25, size = 1.5 + r() * 1.4, t = 1.3 + r() * 1.2, a = r() * 3, leaf = pick(["leafA", "leafA", "leafB", "leafC"]); stand("trunk", s, o, a, 0.6, t + 0.6, 0.6); stand(leaf, s, o, a, size * 2, size * 1.15, size * 2, t); stand(leaf, s, o, a + 0.5, size * 1.25, size * 0.8, size * 1.25, t + size * 1.15, 0.8); }
    }
    if (block % 2 === 0) { const o = (block % 4 ? 1 : -1) * (WALL - 0.9); stand("post", s0 + 4, o, 0, 0.3, 5, 0.3); stand("lamp", s0 + 4, o * 0.86, 0, 0.5, 0.35, 0.9, 5); }
  }
  const names = Object.keys(STUFF);
  return [...tiles.values()].map((lots) => ({ meshes: Object.entries(lots).map(([kind, tris]) => ({ kind, mesh: createMesh(Float32Array.from(tris)), ...STUFF[kind], id: 1 + names.indexOf(kind) })) }));
}
