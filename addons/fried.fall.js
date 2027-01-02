// fried.fall.js -- optional addon: physics, by one name: things with weight, with corners, afloat, in pieces and blown about.
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createBodies } from "./fried.fall.js";                // with the game
//   const fall = await import("./fried.fall.js");          // when it's needed: fall.createBodies(...)

export * from "./fried-body.js";
export * from "./fried-solid.js";
export * from "./fried-float.js";
export * from "./fried-break.js";
export * from "./fried-blast.js";
/** @typedef {import("./fried-body.js").Flow} Flow -- fried-float has a type Flow too: through this door it is WaterFlow. */
/** @typedef {import("./fried-float.js").Flow} WaterFlow */
