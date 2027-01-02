// Types for fried-burst.js, for consumers written in TypeScript.
export interface BurstGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array }
/** What the picture shows: its left and bottom edge, how wide a character is, how much taller than wide, and how high the ground is at `x`. */
export interface BurstView { x?: number; y?: number; unit?: number; aspect?: number; floor?: ((x: number) => number) | null }
export interface Burst {
  x: number; y: number; size: number; time: number;
  /** Whether it lights up the picture: never more than two in a second do. */
  flash: boolean;
  /** How much the air draws it in again, 0 to 1. */
  breath: number;
}
/** What `drawAir` asks of the air: `createPressure` of `fried-pressure` has it. */
export interface BurstAir { readonly list: readonly { x: number; y: number; age: number; speed: number; front: number; behind: number }[]; press(wave: any, far: number): number }
export const BURST_COLORS: readonly number[];
export const BURST_SMOKE: readonly number[];
export interface BurstOptions { max?: number; burnt?: number; burns?: number; smooth?: number; calm?: boolean; seed?: number; colors?: readonly number[]; smoke?: readonly number[] }
export interface Bursts {
  /** 0, 12 pictures a second as 8-bit has it, to 1. */
  smooth: number;
  /** No flash. */
  calm: boolean;
  readonly list: Burst[];
  add(burst?: { x?: number; y?: number; size?: number; breath?: number; slow?: number }, time?: number): Burst;
  drawBurnt(grid: BurstGrid, time: number, view?: BurstView): void;
  draw(grid: BurstGrid, time: number, view?: BurstView): number;
  drawFront(grid: BurstGrid, x: number, y: number, r: number, view?: BurstView, much?: number): void;
  drawAir(grid: BurstGrid, air: BurstAir, time: number, view?: BurstView, how?: { bend?: number; mist?: number }): number;
  bed(cells: Float32Array | number[], cols: number, rows: number, time: number, view?: BurstView): boolean;
  clear(): void;
}
export function createBursts(options?: BurstOptions): Bursts;
