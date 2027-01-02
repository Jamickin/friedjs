// fried.land.js -- optional addon: maps and ground, by one name: a map as plain data, its zones, and a map drawn in any look, large or in the corner.
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createAtlas } from "./fried.land.js";                // with the game
//   const land = await import("./fried.land.js");          // when it's needed: land.createAtlas(...)
//
// fried-terrain.js, fried-atlas-tilt.js, fried-world-mesh.js, fried-streets.js and fried-blocked.js belong to it too, and are fetched by their own files.

export * from "./fried-atlas.js";
export * from "./fried-atlas-looks.js";
export * from "./fried-minimap.js";
export * from "./fried-world.js";
export * from "./fried-zones.js";
export * from "./fried-shape.js";
export * from "./fried-world-edit.js";
