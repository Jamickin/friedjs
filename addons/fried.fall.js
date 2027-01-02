// fried.fall.js -- optional addon: physics, by one name: things with weight, with corners, afloat, in pieces and blown about, and what they are made of.
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createBodies } from "./fried.fall.js";                // with the game
//   const fall = await import("./fried.fall.js");          // when it's needed: fall.createBodies(...)
//
// Beside it, by its own file: fried-materials-facts.js (where the numbers of fried-materials come from: to read, not to play with),
// fried-pressure.js (the air after a blast, which pulls back), and for 3D fried-hulls.js, fried-shipyard.js, fried-shot.js and
// fried-hulls-mesh.js (ships made of parts, which float, flood, break and sink).

export * from "./fried-body.js";
export * from "./fried-solid.js";
export * from "./fried-float.js";
export * from "./fried-break.js";
export * from "./fried-blast.js";
export * from "./fried-materials.js";
/** @typedef {import("./fried-body.js").Flow} Flow -- fried-float has a type Flow too: through this door it is WaterFlow. */
/** @typedef {import("./fried-float.js").Flow} WaterFlow */
