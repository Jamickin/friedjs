// Types for fried-blast.js, for consumers written in TypeScript.
import type { Bodies, Body } from "./fried-body.js";
export interface BlastRules {
  /** N·s for each square metre turned to it, at 1 m. About 600 for a kilogram of TNT on the ground. */
  power?: number;
  /** m: nothing is left of it there. */
  reach?: number;
  /** m/s that its front goes. */
  speed?: number;
  /** How much the ground turns it upwards (0 seen from above). */
  up?: number;
  /** How much of it spins what it hits. */
  twirl?: number;
  /** m: nearer than this counts as this. */
  near?: number;
  /** Seconds until it goes off. */
  wait?: number;
}
export const BLAST: Readonly<Required<BlastRules>>;
export interface Blast extends Required<BlastRules> {
  x: number; y: number; data: any;
  /** What went off, if it was something armed. */
  body: Body | null;
  /** Seconds since it went off, and how many metres its front has gone. */
  age: number; front: number;
  /** It has gone off; and it is past. */
  gone: boolean; over: boolean;
}
/** One object, used again for the next: copy what you want to keep. */
export interface Reached {
  body: Body; blast: Blast;
  /** N·s that reach it, and m/s that it gains by it: no more than the front goes. */
  kick: number; hard: number;
  /** Where it is caught, and the way it is pushed. */
  x: number; y: number; nx: number; ny: number;
  /** m from the middle of the blast to its side. */
  far: number;
}
export interface BlastOptions extends BlastRules {
  shields?: ((x0: number, y0: number, x1: number, y1: number, body: Body | null) => number) | null;
  onReach?: ((hit: Reached) => boolean | void) | null;
  onBlast?: ((blast: Blast) => void) | null;
  /** Seconds in which `felt` tells only of harder ones. */
  lull?: number;
  seed?: number;
}
export interface Blasts {
  readonly list: Blast[];
  set(blast?: BlastRules & { x?: number; y?: number; data?: any }): Blast;
  arm(body: Body, blast?: (BlastRules & { from?: number; data?: any }) | null): Body;
  isArmed(body: Body): boolean;
  isLit(body: Body): boolean;
  light(body: Body, wait?: number): boolean;
  step(dt?: number): number;
  felt(x: number, y: number): number;
  level(blast: Blast, far: number): number;
  clear(): void;
}
export function createBlasts(bodies: Bodies, options?: BlastOptions): Blasts;
