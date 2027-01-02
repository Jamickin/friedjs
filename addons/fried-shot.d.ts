// Types for fried-shot.js, for consumers written in TypeScript.
import type { Hulls } from "./fried-hulls.js";
/** Round shot by its weight in pounds. */
export const SHOT: Readonly<Record<4 | 6 | 9 | 12 | 18 | 24, Readonly<{ /** kg */ mass: number; /** m */ radius: number }>>>;
export const BALL: Readonly<{ in: number; out: number; spar: number; cloth: number; stopped: number; water: number; skips: number; flat: number; air: number; sound: number; lasts: number }>;
/** What `shots.pace` takes: how fast the eye sees shot fly, by how fast it does. */
export const PACE: Readonly<{ real: number; arcade: number }>;
/** How hard air holds a ball back at a speed in m/s. */
export function ballDrag(speed: number): number;
export interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; readonly mass: number; readonly radius: number; who: number; readonly age: number; readonly hits: number; readonly wet: boolean; /** So many metres of its way lie straight behind it. */ readonly straight: number }
export interface Shots {
  /** The balls in the air. */
  readonly list: Shot[];
  fire(shot: { at: readonly number[]; /** m/s */ v: readonly number[]; mass: number; radius: number; who?: number }): Shot;
  /** How to fire so that a ball from `a` comes down on `b`: its speed along x, y and z. */
  aim(a: readonly number[], b: readonly number[], options?: { /** m/s (450) */ speed?: number; mass?: number; radius?: number }): [number, number, number];
  step(): void;
  readonly stepTime: number;
  /** 1 as life is, 0.1 for the eye: the same way, the same damage, and ten times as long. vx, vy and vz stay true: times this, they are what is seen. */
  pace: number;
}
export function createShots(hulls: Hulls, options?: { most?: number; gravity?: number; pace?: number }): Shots;
