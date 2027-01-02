// fried.flow.js -- optional addon: water, by one name: water you can stir, a sea seen from the side, an open one, and currents.
// (What draws the open sea, fried-sea-mesh.js, stands beside it, by its own file.)
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createFluid } from "./fried.flow.js";                // with the game
//   const flow = await import("./fried.flow.js");          // when it's needed: flow.createFluid(...)

export * from "./fried-fluid.js";
export * from "./fried-swell.js";
export * from "./fried-current.js";
export * from "./fried-sea.js";
