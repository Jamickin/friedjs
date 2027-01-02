// Where everything is, how fast it goes and how it lies, in every step of a few scenes, boiled down to one number each: what a change for speed must leave as it was, to the last bit.
//   node tests/helpers/same-sums.mjs        prints them
//   node --expose-gc --min-semi-space-size=128 --max-semi-space-size=128 tests/helpers/same-sums.mjs --waste        how many KB a step throws away (run by tests/fried-same-sums.test.js)
import { createSolids, box } from "../../addons/fried-solid.js";
import { createFloat } from "../../addons/fried-float.js";
import { createBreaks, TOUGH } from "../../addons/fried-break.js";
import { createBlasts } from "../../addons/fried-blast.js";
import { createHulls, FEELS } from "../../addons/fried-hulls.js";
import { readShip } from "../../addons/fried-shipyard.js";
import { createShots, SHOT } from "../../addons/fried-shot.js";
import { createSea, blown } from "../../addons/fried-sea.js";
import { ketch } from "../../examples/hulls/ships.js";
import { BALL, shipParts, shipRooms } from "../../examples/ship/ship.js";

const dice = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647, f = new Float64Array(1), u = new Int32Array(f.buffer);
let h = 0; const mix = (v) => { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); };
const solids = (s) => { for (const b of s.list) { mix(b.x); mix(b.y); mix(b.vx); mix(b.vy); mix(b.angle); mix(b.spin); mix(b.landed); mix(b.wasX); } mix(s.touching); };

/** Each gives a step, and what to look at after it. */
export const SCENES = {
  // A ship in many parts on a swell, shot at till she breaks up.
  wreck() {
    const s = createSolids({ ground: { height: () => -9 } }), sea = createFloat({ level: (x) => 0.3 * Math.sin(x * 0.6 + s.time * 2.47), flow: (x, y, o) => { o.x = 0.3; o.y = 0; return o; } }), k = createBreaks(s, { seed: 3, hole: 0.8 }); s.meet = k.meet;
    k.frame(s.add({ y: 0.45, shapes: shipParts(), rooms: shipRooms(), data: { kind: "ship" } })); let i = 0;
    return [() => { if (i < 420 && i % 60 === 20) s.add({ ...BALL, x: -12, y: 1 + ((i / 60) % 3) * 0.5, vx: BALL.speed, vy: 1, data: { kind: "ball" }, shapes: undefined }); i++; sea.push(s.list, s.stepTime); s.step((a, b, t) => mix(t.kick)); k.step(); }, () => solids(s)];
  },
  // Boxes and balls of all sizes in a heap, one that is carried to and fro, and a belt.
  heap() {
    const r = dice(7), s = createSolids({ rest: 0, ground: { height: (x) => 0.2 * Math.sin(x), surface: (x) => (x > 4 ? { vx: 1, grip: 0.8, bounce: 1 } : null) } });
    for (let i = 0; i < 60; i++) s.add(i % 3 ? { x: (i % 12) * 1.1, y: 1 + i * 0.5, w: 0.5 + r(), h: 0.4 + r() * 0.4, angle: r() * 3, density: 200 + 900 * r() } : { x: (i % 12) * 1.1, y: 1 + i * 0.5, radius: 0.2 + 0.3 * r(), forceX: 20 * r() });
    const p = s.add({ x: -3, y: 1, w: 3, h: 0.3, held: true }); let i = 0; return [() => { i++; p.y = 1 + Math.sin(i * 0.05); p.angle += 0.01; s.step((a, b, t) => mix(t.hard)); }, () => solids(s)];
  },
  // A wall that is shot at and blown up.
  wall() {
    const s = createSolids({ ground: { height: () => 0 } }), k = createBreaks(s, { seed: 2 }), bl = createBlasts(s, { shields: s.shields }), shapes = []; s.meet = k.meet;
    for (let j = 0; j < 6; j++) for (let q = 0; q < 8; q++) shapes.push({ points: box(1, 0.5, q, j * 0.5 + 0.25), tough: TOUGH.stone, density: 2000 }); s.add({ x: 3.5, y: 1.5, shapes }); let i = 0;
    return [() => { i++; if (i % 120 === 10) bl.set({ x: -2 + i / 100, y: 0.5, power: 3000 }); if (i % 90 === 5) s.add({ x: -9, y: 1.5, radius: 0.1, density: 7200, vx: 90 }); s.step(); k.step(); bl.step(); }, () => solids(s)];
  },
  // Nine ketches on a fresh sea that fire at each other.
  fleet() {
    const plan = readShip(ketch()), sea = createSea(blown(8)), hulls = createHulls({ sea, ground: -40, bodies: 178, parts: 9 * plan.parts.length + 2000, feel: FEELS.arcade }), ships = Array.from({ length: 9 }, (_, i) => hulls.launch(plan, { x: (i % 3) * 35, z: Math.floor(i / 3) * 35, toward: i * 37 })), shots = createShots(hulls); let t = 0;
    return [() => {
      sea.step(1 / 60); if (t % 8 === 0) { const a = ships[((t / 8) * 7) % 9], b = ships[(((t / 8) * 7) % 9 + 1) % 9]; if (a.hull >= 0 && b.hull >= 0) { const p = hulls.spot(a, 8, 4, 0), q = hulls.spot(b, 8, 1, 0), at = [p.x, p.y + 3, p.z]; shots.fire({ at, v: shots.aim(at, [q.x, q.y, q.z]), ...SHOT[24] }); } }
      shots.step(); hulls.step(); t++; hulls.events.length = 0;
    }, () => { for (const s of ships) { if (s.hull < 0) continue; const b = s.hull * 3; mix(hulls.pos[b]); mix(hulls.pos[b + 1]); mix(hulls.vel[b + 2]); mix(hulls.quat[s.hull * 4]); mix(s.inside); mix(s.strain); } mix(hulls.count); }];
  },
};
export function sums(name, steps = 400) { h = 0; const [step, look] = SCENES[name](); for (let i = 0; i < steps; i++) { step(); look(); } return (h >>> 0).toString(16); }
function waste(name) {
  const [step] = SCENES[name](); for (let i = 0; i < 240; i++) step(); const half = [];
  for (let round = 0; round < 7; round++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; for (let i = 0; i < 4; i++) step(); half.push((process.memoryUsage().heapUsed - before) / 4096); }
  return Math.round(half.sort((a, b) => a - b)[3]);
}
if (process.argv[1]?.endsWith("same-sums.mjs")) { const all = {}; for (const name in SCENES) all[name] = process.argv.includes("--waste") ? waste(name) : sums(name); console.log(JSON.stringify(all)); }
