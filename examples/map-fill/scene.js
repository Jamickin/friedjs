// A few streets as map data has them (lines, houses, heights), and the rules that fill in the rest. The streets are made up.
import { kerb, nearestOn, roll } from "../../addons/fried-shape.js";
import { block, cone } from "../../addons/fried-world-mesh.js";
import { MODELS as VILLAGE, shade, STUFF as GROUND } from "../map-maker/start.js";

const A = [-90, 62], B = [90, 60], C = [90, -62], D = [-90, -64], street = (id, name, points) => ({ id, name, kind: "street", wide: 7, verge: 3.5, points });
export const LINES = [
  street("north", "Jakaranda Street", [[-198, 56], A, [0, 70], B, [198, 66]]), street("south", "Mielie Road", [[-198, -70], D, [0, -56], C, [198, -66]]),
  street("west", "Kerk Lane", [[-96, 198], A, [-98, 0], D, [-88, -140]]), street("east", "Mill Lane", [[97, 198], B, [82, 0], C, [94, -140]]),
  { id: "long-e", name: "Long Avenue", kind: "avenue", wide: 7, oneWay: true, verge: [0, 3.5], points: [[-198, -152], [198, -152]].reverse() },
  { id: "long-w", name: "Long Avenue", kind: "avenue", wide: 7, oneWay: true, verge: [0, 3.5], points: [[-198, -140], [198, -140]] },
  { id: "bridge", name: "The motorway", kind: "motorway", wide: 13, level: 1, up: [6.5, 7.5, 6.5], points: [[22, -199], [30, 0], [20, 199]] },
];
export const ROUTE = { points: [A, [0, 70], B, [82, 0], C, [0, -56], D, [-98, 0], A], wide: 0 };
export const height = (x, y) => 3.5 * Math.sin(x / 75 + 0.6) + 2.5 * Math.cos(y / 62);
const BIG = [{ id: "school", kind: "big", floors: 3, poly: [[-62, -22], [-22, -22], [-22, 14], [-36, 14], [-36, -6], [-62, -6]] }, { id: "hall", kind: "big", floors: 2, poly: [[50, 6], [60, 20], [52, 32], [42, 30], [40, 14]] }];
// Houses stand in rows along the streets, no two alike: to the page they are data as any other.
function houses() {
  const out = []; let n = 0; for (const l of LINES) if (l.kind === "street") for (let k = 0; k < 20; k++) for (const side of ["left", "right"]) {
    n++; const w = 10 + roll(5, n, 1) * 7, d = 8 + roll(5, n, 2) * 4, q = kerb(l, 9 + k * 21 + roll(5, n, 3) * 4, { side, of: "verge", off: 3.5 + d / 2 + roll(5, n, 4) * 6 }), r = Math.hypot(w, d) / 2;
    if (Math.abs(q.x) > 185 || Math.abs(q.y) > 185 || roll(5, n, 6) < 0.15) continue;
    if (LINES.some((o) => nearestOn(o, q.x, q.y).d < o.wide / 2 + r + (o.level ? 2 : 3.6)) || out.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < r + 9) || BIG.some((b) => b.poly.some(([x, y]) => Math.hypot(x - q.x, y - q.y) < r + 12))) continue;
    out.push({ id: `house-${out.length}`, kind: "house", x: q.x, y: q.y, turn: Math.round((q.turn + 180) % 360 + (roll(5, n, 7) - 0.5) * 8), w, d, ...(roll(5, n, 8) < 0.25 ? { h: 7.5 } : {}) });
  } return out;
}
// The motorway's pillars, so far along it, wherever no street runs under it.
const PILLARS = Array.from({ length: 13 }, (_, i) => ({ id: `pillar-${i}`, kind: "pillar", along: "bridge", s: 14 + i * 30, side: "middle" })).filter((p) => { const q = kerb(LINES[6], p.s, { side: "middle" }); return LINES.every((l) => l.level || nearestOn(l, q.x, q.y).d > l.wide / 2 + 5); });
/** What the map data has. It stands beside the map, and nothing changes it. */
export const DATA = { heights: { ground: { at: height } }, streets: { covers: { box: [-200, -200, 200, 200] }, lines: LINES }, houses: { props: [...houses(), ...BIG, ...PILLARS] } };

/** What fills in the rest: each of these is a switch on the page. */
export const FILL = {
  drives: [{ id: "drives", path: { kind: "drive", wide: 3.2, along: [-0.3, 0.3], gate: "gate" }, beside: { kind: "house", to: 30 } }],
  walls: [{ id: "walls", kind: "wall", every: 4, beside: { line: "street", of: "verge", from: 0.3, row: true } }],
  lamps: [{ id: "lamps", kind: "lamp", every: 32, beside: { line: "street", from: 0.9, side: "left" } }, { id: "lamps-long", kind: "lamp", every: 32, beside: { line: "avenue", from: 0.9, halves: 12 } }],
  trees: [{ id: "kerb-trees", kind: "tree", every: 18, odds: 0.6, size: [0.65, 0.9], beside: { line: "street", from: 2.2 } }, { id: "garden-trees", kind: [["tree", 3], ["bush", 2]], every: 13, odds: 0.75, size: [0.7, 1.2], turn: "any", keep: 0.4 }],
};
const STOP = (id, along, from) => ({ id, along, from, to: from + 9, holds: "person", when: "arrive", count: [2, 3], most: 3, every: 6, wake: 190, unseen: 75, spot: { where: "kerb", side: "left", off: 1.4 } });
export const mapOf = (on) => ({
  fried: "map 1", name: "What the map leaves out", unit: "metre", form: "land", seed: 11, size: [-200, -200, 200, 200], ground: { stuff: "grass" },
  kinds: { house: { w: 11, d: 8, h: 5.4, solid: true }, big: { w: 20, h: 9, solid: true }, wall: { w: 4, d: 0.35, h: 1.9, solid: true }, gate: { w: 3.2, d: 0.2, h: 1.6 }, lamp: { w: 0.5, h: 5, solid: "round" }, tree: { w: 5, h: 7.5, solid: "round" }, bush: { w: 2.4, h: 1.5 }, person: { w: 0.7, h: 1.8 }, pillar: { w: 1.4, d: 7, h: 6, solid: true }, taxi: { w: 5, d: 2.2, h: 2.3 } },
  zones: on.people ? [STOP("church-stop", "north", 262), STOP("mill-stop", "south", 190)] : [], rules: ["drives", "walls", "lamps", "trees"].flatMap((k) => (on[k] ? FILL[k] : [])),
});

const CLOTHES = [0xd0482e, 0x2f6f8f, 0xe0a030, 0x3f8550];
export const MODELS = {
  ...VILLAGE, big: { color: [0xd9c7a0, 0xcbb08a], roof: 0x8a8f94 }, wall: { model: [{ mesh: block(4, 1.9, 0.35), color: 0xd8c8a6 }] }, gate: { model: [{ mesh: block(3.2, 1.6, 0.14), color: 0x3c4048 }] },
  pillar: { model: [{ mesh: block(1.4, 6, 7), color: 0x6a6c70 }] },
  person: { model: [{ mesh: block(0.55, 0.85, 0.4), color: 0x34415a }, { mesh: cone(0.95, 0.75, { at: 0.8, top: 0.7 }), color: CLOTHES }, { mesh: block(0.42, 0.42, 0.42, 1.5), color: 0x8a5a3c }] },
};
export const STUFF = { ...GROUND, drive: { color: 0x9a8a76, ramp: [" ", ".", ":"] }, avenue: { ...GROUND.street }, motorway: { color: 0x5c5f66, under: 0x4a4c50, thick: 1, ramp: [" ", " ", ".", ":"], dashes: { color: 0xe8e2cc, every: 9, long: 4, wide: 0.5 }, edge: { color: 0xc8c2b2, wide: 0.7 } } };
export { shade };
