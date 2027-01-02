// Types for fried-smooth.js, for consumers written in TypeScript.
export interface Smooth {
  /** 0 (8-bit) to 1 (every frame of the screen); it is kept between them. Change it at any time. */
  value: number;
  /** How many pictures a second it asks for: 0 at 8-bit (each tool's own steps), Infinity at 1. */
  readonly pictures: number;
  /** Steps taken by `time` seconds at `rate` a second: whole ones at 8-bit, with part of the next one when it is smoother. */
  steps(time: number, rate: number): number;
  /** A step of your own as big as it should be now: whole at 8-bit, none at 1. */
  step(size: number): number;
  /** How far from the step before the last (0) to the last (1) the picture at `time` is; 1 at 8-bit. */
  part(time: number, last: number, rate: number): number;
  /** Which picture is due at `time` for a thing that takes `rate` steps a second; null when its own steps are the pictures. */
  frame(time: number, rate?: number): number | null;
  /** A colour of a ramp at `u`, 0..1: one of its own at 8-bit, between two of them when it is smoother. */
  color(ramp: readonly number[], u: number): number;
}
export function createSmooth(options?: { value?: number }): Smooth;
