// Types for fried-fine.js, for consumers written in TypeScript.
export interface FineSettings {
  /** How many small characters stand side by side in the place of one (3). */
  per?: number;
  /** How far off a thing has to be, in the scene's units (100). */
  from?: number;
  /** The fewest screen pixels a small character may be wide (4): where they'd have fewer, there are fewer of them, or none. */
  least?: number;
  on?: boolean;
}
/** Where the small grid lies in the whole picture, all of it counted in small characters: fried-mesh's `part`, and fried-far's. */
export interface FinePart { x: number; y: number; wide: number; high: number; cols: number; rows: number; shows(x0: number, y0: number, x1: number, y1: number, z: number): boolean }
/** fried-grid's grid, as far as this needs it. */
export interface FineGrid { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; [more: string]: any }
export interface Small {
  /** Already cleared to the picture's own ground. */
  grid: FineGrid;
  part: FinePart;
  /** Which of its characters will show: fried-mesh's `only`. */
  only: Uint8Array;
  /** How far off a thing has to be to be in it. */
  from: number;
}
export interface Fine {
  /** How many side by side in the last picture (1: none). With grid, x and y: what fried-grid's draw(grid, { small }) takes. */
  readonly per: number;
  readonly grid: FineGrid | null;
  readonly only: Uint8Array | null;
  readonly x: number;
  readonly y: number;
  readonly stats: { split: number; rows: number };
  readonly settings: Required<FineSettings>;
  set(settings: FineSettings): Fine;
  /** How wide a character is, in the screen's own pixels: after every resize. Returns how many small ones will stand side by side in it (1: none). */
  fit(pixels: number): number;
  /** Splits what shows something far off, and has `paint` draw it small. top: the row of the grid the picture begins at. columns: only between these two. Returns how many were split. */
  draw(grid: FineGrid, depth: Float32Array, paint: (small: Small) => void, options?: { top?: number; columns?: readonly [number, number] | null }): number;
}
export function createFine(options?: FineSettings): Fine;
