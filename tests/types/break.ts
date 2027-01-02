// A small consumer of fried-break in TypeScript: compiled by tests/fried-break.test.js, never run.
import { createBreaks, cut, TOUGH, type Breakable } from "../../addons/fried-break.js";
declare const world: Breakable; const breaks = createBreaks(world, { seed: 3, hole: 0.4 }), wall = { shapes: [{ points: [0, 0, 1, 0, 1, 1], tough: TOUGH.stone }] };
breaks.frame(wall).shapes.length.toFixed(); const made = breaks.hit(wall, { x: 1, y: 2, kick: 300 }); if (made) made[0].mass.toFixed(); breaks.step((pieces, at) => pieces.length + at.hard); breaks.worn(wall).toFixed(); cut([0, 0, 1, 0, 1, 1], 0.5, 0, 0, 1)[0].length.toFixed();
// @ts-expect-error
breaks.hit(wall, { power: 3 });
