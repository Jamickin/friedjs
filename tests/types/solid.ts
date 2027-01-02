// A small consumer of fried-solid in TypeScript: compiled by tests/fried-solid.test.js, never run.
import { box, createSolids, measure, SOLID, type Solid, type Touch } from "../../addons/fried-solid.js";
const solids = createSolids({ step: 1 / 60, ground: { height: (x) => x * 0.1, surface: (x, b) => (b.vx > 3 ? { grip: 0.1 } : null) }, meet: (a, b, at) => (at.hard > 9 ? false : undefined) });
const crate: Solid = solids.add({ y: 3, w: 1, h: 1, density: SOLID.density, data: { id: "crate" } }), hull = solids.add({ shapes: [{ points: box(4, 0.3), deep: 3, kind: "plank" }, { radius: 0.2, x: 1, y: 1 }] });
solids.step((a, b, at: Touch) => { if (a) a.mass.toFixed(); at.kick.toFixed(); }); const seen = {}; solids.at(crate, 0.5, seen).angle.toFixed(); solids.shove(crate, 1, 2, 3, 4); solids.part(hull, [{ shapes: [hull.shapes[0]] }]); const hit = {}; solids.ray(0, 0, 9, 0, hit)?.mass.toFixed(); solids.shields(0, 0, 1, 1).toFixed(); measure({ radius: 1 }).turns.toFixed(); solids.wake(); crate.forceX = 3;
// @ts-expect-error
crate.mass = 3;
// @ts-expect-error
createSolids({ view: "top" });
