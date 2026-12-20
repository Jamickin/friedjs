// Types for fried-cycle.js, for consumers written in TypeScript.
export interface CycleRange { from: number; to: number; rate: number; reverse?: boolean }
export interface CycleGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array }
export interface Cycle {
  readonly cols: number;
  readonly rows: number;
  readonly palette: number[];
  readonly ranges: Required<CycleRange>[];
  readonly size: number;
  setPalette(palette: readonly number[], glyphs?: readonly (string | number | null)[] | null): Cycle;
  setRanges(ranges: readonly CycleRange[]): Cycle;
  shown(index: number, time: number): number;
  step(range: number, time: number): number;
  set(x: number, y: number, index: number, ch?: string | number | null): Cycle;
  get(x: number, y: number): number;
  unset(x: number, y: number): Cycle;
  clear(): Cycle;
  apply(grid: CycleGrid, time: number): number;
}
export function createCycle(
  cols: number,
  rows: number,
  opts?: { palette?: readonly number[]; glyphs?: readonly (string | number | null)[] | null; ranges?: readonly CycleRange[] }
): Cycle;
export function cycleRamp(stops: readonly number[], n: number, opts?: { back?: boolean }): number[];
