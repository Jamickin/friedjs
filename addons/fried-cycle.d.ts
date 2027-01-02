// Types for fried-cycle.js, for consumers written in TypeScript.
import type { Smooth } from "./fried-smooth.js";

export interface CycleRange { from: number; to: number; rate: number; reverse?: boolean }
export interface CycleGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array }
export interface CyclePicture { width: number; height: number; indices: ArrayLike<number> }
export interface Cycle {
  readonly cols: number;
  readonly rows: number;
  readonly palette: (number | null)[];
  readonly ranges: Required<CycleRange>[];
  readonly size: number;
  setPalette(palette: readonly (number | null)[], glyphs?: readonly (string | number | null)[] | null): Cycle;
  setRanges(ranges: readonly CycleRange[]): Cycle;
  shown(index: number, time: number): number;
  step(range: number, time: number): number;
  set(x: number, y: number, index: number, ch?: string | number | null): Cycle;
  get(x: number, y: number): number;
  unset(x: number, y: number): Cycle;
  clear(): Cycle;
  paint(picture: CyclePicture, opts?: { x?: number; y?: number; ch?: string | number | null }): Cycle;
  apply(grid: CycleGrid, time: number): number;
}
export function createCycle(
  cols: number,
  rows: number,
  opts?: { palette?: readonly (number | null)[]; glyphs?: readonly (string | number | null)[] | null; ranges?: readonly CycleRange[]; smooth?: Smooth | null }
): Cycle;
export function cycleRamp(stops: readonly number[], n: number, opts?: { back?: boolean }): number[];
export function readIndexedPng(bytes: Uint8Array | ArrayBuffer): Promise<{ width: number; height: number; palette: (number | null)[]; indices: Uint8Array }>;
export function ditherToPalette(
  picture: { width: number; height: number; pixels: ArrayLike<number> } | { width: number; height: number; data: ArrayLike<number> },
  palette: readonly (number | null)[],
  opts?: { dither?: "bayer4" | "bayer2" | "none"; spread?: number; use?: readonly number[] | null }
): { width: number; height: number; indices: Int16Array };
