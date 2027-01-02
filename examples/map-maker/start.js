// The map the page starts with, and how its kinds look: painted from the side and from above, and as models.
import { block, cone, roof } from "../../addons/fried-world-mesh.js";

/** One street that nobody may change, as real map data would be, and a little of everything round it. */
export const STREETS = {
  covers: { box: [-100, -6, 100, 6] },
  lines: [{ id: "church-street", kind: "street", name: "Church Street", wide: 8, keep: 2, points: [[-100, -5], [-40, -3], [30, 3], [100, 2]] }],
};
export const START = {
  fried: "map 1", name: "Church Street", unit: "m", form: "land", seed: 7, size: [-100, -70, 100, 70],
  kinds: {
    house: { w: 11, d: 8, h: 6 }, church: { w: 9, d: 16, h: 17 }, tree: { w: 5, d: 5, h: 7.5 }, bush: { w: 2.4, d: 2.4, h: 1.5 }, lamp: { w: 0.5, d: 0.5, h: 5 },
    taxi: { w: 5, d: 2.2, h: 2.3 }, rock: { w: 3, d: 2.4, h: 1.7 }, eagle: { w: 4.5, d: 2, h: 1.2 }, crow: { w: 1.2, d: 1, h: 0.8 },
  },
  ground: { stuff: "grass", hills: [[7, 75]] },
  areas: [{ id: "pond", stuff: "water", poly: [[30, -52], [48, -56], [66, -44], [62, -28], [44, -24], [30, -34]], level: 1, soft: 14, deep: 4 }],
  lines: [{ id: "mill-lane", kind: "street", wide: 6, keep: 1.5, points: [[-20, -1.3], [-26, 28], [-12, 70]] }],
  props: [
    { id: "church", kind: "church", x: 14, y: 24, turn: 0, keep: 4 }, { id: "house-1", kind: "house", x: -48, y: 14, turn: 2 }, { id: "house-2", kind: "house", x: -66, y: 12, turn: 2 }, { id: "house-3", kind: "house", x: -44, y: -19, turn: 2 },
    { id: "house-4", kind: "house", x: 46, y: 18, turn: 4 }, { id: "house-5", kind: "house", x: 70, y: 17, turn: -2 }, { id: "house-6", kind: "house", x: -7, y: 49, turn: 70 },
    { id: "taxi-1", kind: "taxi", x: -34, y: -4.6, turn: 4 }, { id: "taxi-2", kind: "taxi", x: 58, y: 4.6, turn: 180 }, { id: "rock-1", kind: "rock", x: 24, y: -40, turn: 30 },
  ],
  zones: [
    { id: "tower", at: [14, 17], r: 15, holds: "eagle", when: "arrive", odds: 1, most: 1, rest: 3, edge: 2, spot: { where: "ahead", up: [14, 20] } },
    { id: "pond-side", at: [47, -41], r: 24, holds: "crow", when: "start", count: [4, 6], spot: { up: [3, 9] } },
  ],
  rules: [
    { id: "lamps", kind: "lamp", every: 26, beside: { line: "street", from: 1.2, side: "left" } },
    { id: "trees", kind: [["tree", 5], ["bush", 3], ["rock", 0.4]], every: 9.5, on: ["grass"], keep: 0.5, turn: "any", size: [0.75, 1.25] },
  ],
  endless: { on: false, roads: { kind: "street", wide: 8, keep: 2, every: 110, wander: 22, odds: 0.75 } },
};
export const NAMES = ["tree", "house", "lamp", "taxi", "rock", "bush", "church"];

const GREENS = [0x4c9a46, 0x3f8550, 0x6aa843, 0x58924a], TILES = [0xc8603c, 0x9c5a44, 0x8a96a3, 0xb8743c], WALLS = [0xe6d7b8, 0xd9c7a0, 0xe2b98a];
/** What the ground and the streets look like. */
export const STUFF = { grass: { color: 0x6a9a48, ramp: [" ", ".", ",", "'", "\"", "v"] }, water: { color: 0x4a86b0, ramp: [" ", "~", "-", "~"] }, street: { color: 0x6c6e74, ramp: [" ", " ", ".", ":"], dashes: { color: 0xe8e2cc, every: 7, long: 3, wide: 0.45 }, edge: { color: 0xa8a294, wide: 0.5 } } };
const pick = (l, n) => l[n % l.length];
/**
 * How a kind is painted. side(u, v, n): u from -1 to 1 across, v from 0 (its foot) to 1; top(u, v, n): from above, both -1 to 1,
 * u the way it faces. The colour there, or -1 where it isn't. n: a number of its own, for which green or which roof.
 */
export const LOOKS = {
  tree: { side: (u, v, n) => (v < 0.28 ? (Math.abs(u) < 0.13 ? 0x7a5433 : -1) : Math.abs(u) < (v > 0.62 ? 0.72 * (1 - v) / 0.38 + 0.12 : 1 - (v - 0.28) * 1.05) ? shade(pick(GREENS, n), 1.16 - (u + 1) * 0.2 + (v - 0.5) * 0.3) : -1), top: (u, v, n) => (u * u + v * v < 1 ? shade(pick(GREENS, n), 1.18 - (u * u + v * v) * 0.34) : -1) },
  bush: { side: (u, v, n) => (u * u + v * v * 0.9 < 0.95 ? shade(pick(GREENS, n + 1), 0.85 + v * 0.3) : -1), top: (u, v, n) => (u * u + v * v < 1 ? pick(GREENS, n + 1) : -1) },
  house: { side: (u, v, n) => (v > 0.55 ? (Math.abs(u) < 1 - (v - 0.55) * 0.9 ? shade(pick(TILES, n), 1.05 - (v - 0.55) * 0.4) : -1) : Math.abs(u) > 0.92 ? -1 : Math.abs(u) < 0.14 && v < 0.38 ? 0x5a3c28 : Math.abs(Math.abs(u) - 0.55) < 0.16 && v > 0.18 && v < 0.4 ? 0x6c94ac : pick(WALLS, n)), top: (u, v, n) => shade(pick(TILES, n), v > 0.08 ? 1.12 : v < -0.08 ? 0.82 : 1.3) },
  church: { side: (u, v) => (Math.abs(u) < 0.34 ? (v > 0.66 ? (Math.abs(u) < 0.34 * (1 - v) / 0.34 ? 0x5f7480 : -1) : Math.abs(u) < 0.1 && v > 0.48 && v < 0.58 ? 0x4a5a66 : Math.abs(u) < 0.12 && v < 0.16 ? 0x5a3c28 : 0xe8e0cc) : v < 0.24 ? (Math.abs(Math.abs(u) - 0.66) < 0.1 && v > 0.08 && v < 0.19 ? 0x6c94ac : 0xdcd2ba) : v < 0.4 && Math.abs(u) < 1 - (v - 0.24) * 3 ? 0x7c8a90 : -1), top: (u, v) => (v < -0.42 && Math.abs(u) < 0.5 ? (Math.abs(u) + Math.abs(v + 0.7) < 0.14 ? 0xf0e8d0 : 0x5f7480) : Math.abs(u) < 0.86 ? shade(0x8c9a9e, u < -0.06 ? 1.12 : u > 0.06 ? 0.84 : 1.3) : -1) },
  lamp: { side: (u, v) => (v > 0.88 ? 0xffe09a : Math.abs(u) < 1 ? 0x59606a : -1), top: () => 0xffe09a },
  taxi: { side: (u, v) => (v < 0.2 ? (Math.abs(Math.abs(u) - 0.6) < 0.17 ? 0x23242a : -1) : v > 0.55 ? (Math.abs(u + 0.04) < 0.88 ? (v < 0.86 && Math.abs(u) < 0.8 && Math.abs((Math.abs(u * 2.4) % 1) - 0.5) < 0.38 ? 0x49616f : 0xf4f0e4) : -1) : v < 0.4 && v > 0.3 ? 0xf0b62c : 0xf4f0e4), top: (u, v) => (u > 0.5 && u < 0.78 ? 0x49616f : Math.abs(v) > 0.8 ? 0xf0b62c : 0xf4f0e4) },
  rock: { side: (u, v, n) => (Math.abs(u) < 1 - v * v * 0.8 ? shade(0x8e8a82, 0.9 + v * 0.25 - u * 0.1) : -1), top: (u, v) => (u * u + v * v < 1 ? shade(0x96928a, 1.05 - v * 0.14) : -1) },
};
export function shade(c, f) { const q = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return (q(c >> 16) << 16) | (q((c >> 8) & 255) << 8) | q(c & 255); }

/** The same kinds as models. Anybody's STL goes here in the same way: `{ model: readStl(bytes), fit: true }`. */
export const MODELS = {
  tree: { model: [{ mesh: block(0.6, 2.2), color: 0x7a5433 }, { mesh: cone(5, 4, { at: 1.9 }), color: GREENS }, { mesh: cone(3.4, 3.2, { at: 4.3 }), color: GREENS }] },
  bush: { model: [{ mesh: cone(2.4, 1.5, { top: 0.5 }), color: GREENS }] },
  house: { model: [{ mesh: block(10.2, 3.4, 7.2), color: WALLS }, { mesh: block(1.5, 2.3, 7.5), color: 0x5a3c28 }, { mesh: roof(11, 2.6, 8, 3.4, 1.6), color: TILES }] },
  church: { model: [{ mesh: shift(block(7.5, 4.4, 11), 0, -2), color: 0xdcd2ba }, { mesh: shift(roof(8, 3, 11.4, 4.4), 0, -2), color: 0x7c8a90 }, { mesh: shift(block(4.4, 11, 4.4), 0, 5.6), color: 0xe8e0cc }, { mesh: shift(cone(6, 6, { at: 11, sides: 4 }), 0, 5.6), color: 0x5f7480 }] },
  lamp: { model: [{ mesh: block(0.25, 4.6), color: 0x59606a }, { mesh: block(0.8, 0.5, 0.8, 4.6), color: 0xffe09a, emit: true }] },
  taxi: { model: [{ mesh: block(5, 1, 2.1, 0.45), color: 0xf4f0e4 }, { mesh: block(4.5, 0.8, 1.95, 1.45), color: 0x49616f }, { mesh: block(4.6, 0.12, 2, 2.2), color: 0xf4f0e4 }, { mesh: block(5.06, 0.28, 2.16, 0.85), color: 0xf0b62c }, { mesh: block(0.8, 0.7, 2.2), color: 0x23242a }] },
  rock: { model: [{ mesh: cone(3, 1.7, { sides: 5, top: 0.45 }), color: 0x8e8a82 }] },
  eagle: { model: [{ mesh: block(1.9, 0.5, 0.6), color: 0x5a4030 }, { mesh: block(0.9, 0.12, 4.6, 0.3), color: 0x6e5038 }, { mesh: block(0.5, 0.4, 0.4, 0.3), color: 0xf4f0e4 }] },
  crow: { model: [{ mesh: block(0.8, 0.35, 0.3), color: 0x26282e }, { mesh: block(0.4, 0.08, 1.5, 0.2), color: 0x30333a }] },
  me: { w: 1, d: 1, h: 1.9, model: [{ mesh: block(0.8, 0.8, 0.6), color: 0x3c5a80 }, { mesh: block(1, 0.7, 0.7, 0.8), color: 0xe0563a }, { mesh: block(0.6, 0.55, 0.6, 1.5), color: 0xe8b890 }] },
};
function shift(m, x, z) { const P = m.positions; for (let i = 0; i < P.length; i += 3) { P[i] += x; P[i + 2] += z; } m.min[0] += x; m.max[0] += x; m.min[2] += z; m.max[2] += z; return m; }
