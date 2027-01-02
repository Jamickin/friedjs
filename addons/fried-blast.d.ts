// Types for fried-blast.js, for consumers written in TypeScript.
import type { Bodies, Body } from "./fried-body.js";
/** What a blast asks of a world of things with corners, as `fried-solid` has it. */
export interface Cornered {
  readonly list: any[]; readonly stepTime: number;
  shove(body: any, jx: number, jy: number): unknown;
  remove(body: any): unknown;
  /** m² it turns to a point. */
  facing(body: any, x: number, y: number): number;
  /** From its own drawing to the world, and back. */
  spot(body: any, x: number, y: number, out?: any): { x: number; y: number };
  back(body: any, x: number, y: number, out?: any): { x: number; y: number };
}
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
  body: any;
  /** Seconds since it went off, and how many metres its front has gone. */
  age: number; front: number;
  /** It has gone off; and it is past. */
  gone: boolean; over: boolean;
}
/** One object, used again for the next: copy what you want to keep. */
export interface Reached {
  /** A body of `fried-body`, or a thing of the world that the blasts are in. */
  body: any; blast: Blast;
  /** N·s that reach it, and m/s that it gains by it: no more than the front goes. */
  kick: number; hard: number;
  /** J that this does to its parts: what it has for breaking. */
  energy: number;
  /** Where it is caught, and the way it is pushed. */
  x: number; y: number; nx: number; ny: number;
  /** m from the middle of the blast to its side. */
  far: number;
}
export interface BlastOptions extends BlastRules {
  shields?: ((x0: number, y0: number, x1: number, y1: number, body: any) => number) | null;
  onReach?: ((hit: Reached) => boolean | void) | null;
  onBlast?: ((blast: Blast) => void) | null;
  /** Seconds in which `felt` tells only of harder ones. */
  lull?: number;
  seed?: number;
}
export interface Blasts {
  readonly list: Blast[];
  set(blast?: BlastRules & { x?: number; y?: number; data?: any }): Blast;
  arm<B extends object = Body>(body: B, blast?: (BlastRules & { from?: number; data?: any }) | null): B;
  isArmed(body: object): boolean;
  isLit(body: object): boolean;
  light(body: object, wait?: number): boolean;
  step(dt?: number): number;
  felt(x: number, y: number): number;
  level(blast: Blast, far: number): number;
  clear(): void;
}
export function createBlasts(bodies: Bodies | Cornered, options?: BlastOptions): Blasts;
