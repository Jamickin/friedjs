// A small game in TypeScript that takes fried's names: tests/fried-names.test.js has it compiled, it is never run.
import { createBodies, type Body } from "../../addons/fried.fall.js";
import { createSound } from "../../addons/fried.band.js";
const ball: Body = createBodies().add({ mass: 4 }); ball.bounce += 0.1; createSound();
const later = async () => { const drive = await import("../../addons/fried.drive.js"), glow = await import("../../addons/fried.glow.js"); drive.createDrivers({ seed: 7 }); return glow.clockOf(6).length; };
later();
// @ts-expect-error
ball.weight = 3;
