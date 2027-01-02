// Types for fried-break.js, for consumers written in TypeScript.
/** Joules to tear a square metre open. */
export const TOUGH: Readonly<Record<"glass" | "ice" | "stone" | "wood" | "iron", number>>;
/** Cuts a shape without inward corners in two, along the line through (x, y) that runs (dx, dy). */
export function cut(points: readonly number[], x: number, y: number, dx: number, dy: number): number[][];
/** A seam between the parts `a` and `b` (their numbers in `shapes`): where its middle is, how long, the work it holds and how much of that is gone. */
export interface Joint { a: number; b: number; x: number; y: number; long: number; holds: number; worn: number }
/** The world the things are in, as far as breaking needs it. */
export interface Breakable { part(body: any, pieces: any[]): any[]; back(body: any, x: number, y: number, out: { x: number; y: number }): { x: number; y: number } }
/** `kick` in N·s, or `energy` in J; `reach`: how far it spreads, m. A place in the world. */
export interface BreakBlow { x?: number; y?: number; kick?: number; energy?: number; reach?: number }
export interface Breaks {
  frame<T>(body: T): T;
  hit(body: any, blow?: BreakBlow): any[] | null;
  readonly spent: number;
  meet(a: any, b: any, at: { x: number; y: number; nx: number; ny: number; hard: number; energy: number }): boolean | undefined;
  step(each?: ((pieces: any[], at: { x: number; y: number; hard: number }) => void) | null): number;
  worn(body: any): number;
}
export function createBreaks(world: Breakable, options?: { seed?: number; hole?: number; shards?: number; crumb?: number; reach?: number }): Breaks;
