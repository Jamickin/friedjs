// A small ship, sawn open lengthwise so that one can see into her: planks, three rooms, a keel full of iron, a mast and a sail. And what can be put on board.
import { box } from "../../addons/fried-solid.js";
import { createMaterials } from "../../addons/fried-materials.js";

// What she is built of. Another wood here, and she rides higher or lower and holds more or less.
const stuff = createMaterials(), WOOD = { ...stuff.part("oak"), deep: 3, kind: "plank" }, WALL = 0.3, HIGH = 1.4;
/** Her parts, in metres from the middle of her bottom; `rooms` are where the air is. */
export function shipParts() {
  const S = [], up = WALL + HIGH, row = (from, to, n, y, h, more = {}) => { for (let i = 0; i < n; i++) { const w = (to - from) / n; S.push({ ...WOOD, ...more, points: box(w, h, from + w * (i + 0.5), y + h / 2) }); } };
  row(-4, 4, 8, 0, WALL); row(-4.3, 4.3, 8, up, 0.25);                                        // bottom and deck
  for (const x of [-1.35, 1.35]) for (const k of [0, 1]) S.push({ ...WOOD, points: box(0.25, HIGH / 2, x, WALL + HIGH * (k / 2 + 0.25)) });
  // Bow and stern, in two halves each. Her bow leans forward.
  S.push({ ...WOOD, points: [-4, 0, -4, WALL, -4, 1, -4.3, 1] }, { ...WOOD, points: [-4.3, 1, -4, 1, -4, up, -4.3, up] });
  S.push({ ...WOOD, points: [4, 0, 4.9, 1, 4, 1] }, { ...WOOD, points: [4, 1, 4.9, 1, 5.3, up, 4, up] });
  row(-2, 2, 4, -0.35, 0.35, { ...stuff.part("wrought iron"), deep: 1, kind: "iron" });      // the keel: what holds her upright, and what takes her down
  S.push({ ...WOOD, points: box(0.5, 0.6, -3.9, up + 0.55) });                                // the rail aft
  for (let k = 0; k < 4; k++) S.push({ ...WOOD, deep: 0.3, kind: "mast", points: box(0.3, 1.1, 0.2, up + 0.25 + 1.1 * (k + 0.5)) });
  for (let k = 0; k < 2; k++) S.push({ density: 120, deep: 0.12, tough: 900, kind: "sail", grip: 0.5, points: k ? [0.35, 4.75, 1.9, 4.75, 1.7, 6.2, 0.35, 6.2] : [0.35, 3.3, 2.1, 3.3, 1.9, 4.75, 0.35, 4.75] });
  return S;
}
export const shipRooms = () => [[-4, -1.475], [-1.225, 1.225], [1.475, 4]].map(([a, b]) => ({ points: [a, WALL, b, WALL, b, WALL + HIGH, a, WALL + HIGH], deep: 3, water: 0, gaps: [] }));

/** What to load her with: kg a cubic metre is all that decides what floats. */
export const CARGO = [
  { kind: "crate", says: "crate, a third of water's weight", w: 0.9, h: 0.9, deep: 0.9, density: 330, tough: 1500 },
  { kind: "barrel", says: "barrel of rum, just lighter", radius: 0.45, deep: 1, density: 930, tough: 2500 },
  { kind: "gold", says: "chest of gold, ten times water", w: 0.7, h: 0.5, deep: 0.3, density: 10000 },
  { kind: "gun", says: "iron gun, seven times water", points: [-0.9, -0.2, 0.9, -0.14, 0.9, 0.14, -0.9, 0.2], deep: 0.4, ...stuff.part("cast iron"), tough: 0 },
];
export const BALL = { ...stuff.ball("cast iron", 0.09), kind: "ball", speed: 55 };
