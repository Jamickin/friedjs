// Types for fried-pressure.js, for consumers written in TypeScript.
import type { Bodies } from "./fried-body.js";
import type { Blast, Blasts, Cornered } from "./fried-blast.js";
export interface Pace {
  /** m/s of the front. */
  speed: number;
  /** How strong the pull is, 1 as in life. */
  pull: number;
  /** How long it lasts, over what the speed of the front makes of it. */
  long: number;
}
export const PRESSURE: Readonly<{ life: Readonly<Pace>; slow: Readonly<Pace> }>;
export interface PressureOptions extends Partial<Pace> {
  /** 0 as in life, to 1, slow and heavy. */
  slow?: number;
  /** Seconds until the ears are clear again. */
  back?: number;
  shields?: ((x0: number, y0: number, x1: number, y1: number, body: any) => number) | null;
  /** How many waves at once, the oldest goes first. */
  max?: number;
}
export interface Wave {
  readonly blast: Blast;
  readonly x: number; readonly y: number;
  /** m/s of its front, seconds since it went off, m that its front has gone. */
  readonly speed: number; readonly age: number; readonly front: number;
  /** m from the front back to where the air is normal again. */
  readonly behind: number;
  /** Seconds that the push and the pull take at one place. */
  readonly push: number; readonly dip: number;
}
export interface Pressure {
  slow: number;
  /** m/s, for `speed` of a blast. */
  readonly speed: number;
  readonly list: Wave[];
  step(dt?: number): number;
  /** kPa over what is normal, or under it. */
  at(x: number, y: number): number;
  /** m/s. */
  wind(x: number, y: number, out?: any): { x: number; y: number };
  /** -1 to 1 each way. */
  sway(x: number, y: number, out?: any): { x: number; y: number };
  /** 0 to 1. */
  ears(x: number, y: number): number;
  press(wave: Wave, far: number): number;
  clear(): void;
}
export function createPressure(bodies: Bodies | Cornered, blasts: Blasts, options?: PressureOptions): Pressure;
