// fried.glow.js -- optional addon: light, by one name: lamps, a sun, the hour of the day, and the shadows they throw.
// A door, nothing more: what its parts export, they export through it, the very same things.
//
//   import { createLighting } from "./fried.glow.js";                // with the game
//   const glow = await import("./fried.glow.js");          // when it's needed: glow.createLighting(...)
//
// fried-reflections.js and fried-relief.js belong to it too, and are fetched by their own files.

export * from "./fried-light.js";
export * from "./fried-day.js";
export * from "./fried-shadows.js";
