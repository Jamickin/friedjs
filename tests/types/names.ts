// A small game in TypeScript that takes fried's names: tests/fried-names.test.js has it compiled, it is never run.
import { createBodies, createSolids, createFloat, createBreaks, createBlasts, createMaterials, type Body, type Material, type Flow, type WaterFlow } from "../../addons/fried.fall.js";
import { createSound } from "../../addons/fried.band.js";
const ball: Body = createBodies().add({ mass: 4 }); ball.bounce += 0.1; createSound();
const later = async () => { const drive = await import("../../addons/fried.drive.js"), glow = await import("../../addons/fried.glow.js"); drive.createDrivers({ seed: 7 }); return glow.clockOf(6).length; };
later();
const lift: Flow = (tilt, speed, who) => tilt * speed * who.mass, stream: WaterFlow = (x, y, out) => { out.x = x; out.y = y; return out; };
ball.lift = lift; createFloat({ flow: stream }); createSolids(); createBreaks; createBlasts(createBodies());
const stuff = createMaterials(), oak: Material = stuff.get("oak"); createBodies().add(stuff.body("rubber", 0.1)); oak.density.toFixed();
import { createCurrent, createSea, blown, type Sea } from "../../addons/fried.flow.js";
import { createBursts } from "../../addons/fried.burn.js";
import { createWorld, createZones, createEdit, createShape } from "../../addons/fried.land.js";
const sea: Sea = createSea(blown(8)); sea.level(1, 2).toFixed(); createBursts(); [createCurrent, createWorld, createZones, createEdit, createShape].length.toFixed();
// @ts-expect-error
ball.weight = 3;
