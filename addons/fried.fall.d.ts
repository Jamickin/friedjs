// Types for fried.fall.js: those of its parts.
export * from "./fried-body.js";
export * from "./fried-solid.js";
export * from "./fried-float.js";
export * from "./fried-break.js";
export * from "./fried-blast.js";
export * from "./fried-materials.js";
// (Both fried-body and fried-float have a type Flow. Here Flow is the body's, and the water's is WaterFlow.)
export type { Flow } from "./fried-body.js";
export type { Flow as WaterFlow } from "./fried-float.js";
