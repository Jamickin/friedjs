// fried.land.js -- optional addon: maps and ground, by one name: a map drawn in any look, large or in the corner.
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createAtlas } from "./fried.land.js";                // with the game
//   const land = await import("./fried.land.js");          // when it's needed: land.createAtlas(...)
//
// fried-terrain.js and fried-atlas-tilt.js belong to it too, and are fetched by their own files.

export * from "./fried-atlas.js";
export * from "./fried-atlas-looks.js";
export * from "./fried-minimap.js";
