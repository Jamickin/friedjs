// A small consumer of fried-blast and fried-burst in TypeScript: tests/fried-blast.test.js has it compiled, it is never run.
import { createBodies, type Body } from "../../addons/fried-body.js";
import { createBlasts, BLAST, type Blast, type Cornered, type Reached } from "../../addons/fried-blast.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createSolids } from "../../addons/fried-solid.js";
import { createBursts, BURST_COLORS, type BurstGrid, type BurstView } from "../../addons/fried-burst.js";
import { createPressure, PRESSURE, type Pressure } from "../../addons/fried-pressure.js";
const bodies = createBodies(), broken: Body[] = [], cells = () => new Uint32Array(800), grid: BurstGrid = { cols: 40, rows: 20, ch: cells(), fg: cells(), bg: cells() }, view: BurstView = { unit: 0.1, floor: () => 0 };
const bursts = createBursts({ smooth: 0.5, colors: BURST_COLORS }), blasts = createBlasts(bodies, { power: BLAST.power * 2, shields: (x0, y0, x1, y1, b) => (b && x1 > x0 ? 0.5 : 1), onReach: (h: Reached) => { if (h.kick > 40) { broken.push(h.body); return false; } }, onBlast: (b) => { bursts.add({ x: b.x, y: b.y, size: 2 }, 1); } });
const one: Blast = blasts.set({ x: 1, data: 4 }); blasts.arm(bodies.add({ x: 2 }), { from: 9, wait: 0.1 }); blasts.arm(broken[0], null); if (blasts.felt(0, 0) > blasts.level(one, 3)) blasts.light(broken[0]); blasts.step().toFixed();
bursts.calm = true; bursts.draw(grid, 1, view).toFixed(); bursts.drawBurnt(grid, 1); bursts.drawFront(grid, 1, 1, one.front, view, 0.3); if (bursts.bed(new Float32Array(800), 40, 20, 1, view)) bursts.clear();
const hulls = createSolids(), plain: Cornered = hulls, cracks = createBreaks(hulls); createBlasts(plain, { shields: hulls.shields, onReach: (h) => { cracks.hit(h.body, { x: h.x, y: h.y, energy: h.energy, reach: 1.5 }); } }); createBlasts(hulls, { onReach: (h) => h.energy > 9 }).arm(hulls.list[0]);
const air: Pressure = createPressure(bodies, blasts, { slow: 0.5, pull: PRESSURE.life.pull * 2, shields: hulls.shields }); air.slow = 1; blasts.set({ speed: air.speed }); if (air.step() > air.list.length) bursts.drawAir(grid, air, 1, view, { mist: 0.3 }).toFixed(); bursts.add({ breath: air.ears(1, 2), slow: air.at(1, 2) + air.wind(1, 2).x + air.sway(0, 0).y }); createPressure(hulls, createBlasts(hulls)).clear();
// @ts-expect-error the air needs its blasts
createPressure(bodies);
// @ts-expect-error a world without things to push
createBlasts({});
// @ts-expect-error a blast has no force
blasts.set({ force: 3 });
// @ts-expect-error a picture has a grid
bursts.draw(1);
