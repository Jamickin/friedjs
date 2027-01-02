// A front in TypeScript: tests/fried-front.test.js has it compiled, it is never run.
import { createFront, createFrontScreen, defineFront, memoryShelf, readFront, type FrontVersion } from "../../addons/fried-front.js";
import { FALL_FRONT, fallFile } from "../../addons/fried.fall.front.js";
const front = createFront(FALL_FRONT, { shelf: memoryShelf() }); front.set("bounce", 0.9); const v: FrontVersion = front.save("x"); fallFile({ ...v, main: "./fried.fall.js" }).length;
const canvas = document.createElement("canvas"), screen = createFrontScreen({ front, picture: canvas, metal: canvas, words: canvas, size: () => ({ w: 1, h: 1, dpr: 1 }) }); screen.loop.start(); screen.tell("hello");
defineFront({ id: "x", groups: [{ id: "g", settings: [{ id: "a", type: "range", min: 0, max: 1, default: 0, say: (n) => n.toFixed(1) }, { id: "b", type: "checkbox" }] }] }).groups.length; readFront(FALL_FRONT, "").set;
// @ts-expect-error
defineFront({ id: "x", groups: [{ id: "g", settings: [{ id: "a", type: "range", min: 0 }] }] });
