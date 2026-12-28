// Types for fried-backing.js, for consumers written in TypeScript.
export interface BackingSettings {
  /** Whether the game's art has colours behind its characters by itself. */
  own?: boolean;
  /** Whether they show now; `own` unless told. */
  on?: boolean;
  /** The one ground colour of the look without them, 0xRRGGBB. */
  flat?: number;
  /** How much of a thing's colour lies behind it where fried works it out, 0 to 1 (0.6). */
  strength?: number;
  /** Glyphs from nothing to dense, for cells that were only ground. */
  ramp?: readonly (string | number)[];
}
/** A fried-grid grid, or the parts of one that are needed here. */
export interface GridLike { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; copyFrom(other: any): any }
export interface Backing {
  on: boolean;
  readonly own: boolean;
  readonly flat: number;
  readonly strength: number;
  set(settings: BackingSettings): Backing;
  /** What lies behind a cell of a surface of colour `albedo`, at `tone` 0..1 and in `light`'s colour. */
  behind(albedo: number, tone?: number, light?: readonly number[] | null): number;
  /** One cell without its ground, for a game that draws part of that look itself. */
  cell(ch: string | number, fg: number, bg?: number, out?: { ch: number; fg: number }): { ch: number; fg: number };
  /** Turns a finished picture into the look that is on. Returns the grid that holds it: `to`, or the one it was given. */
  apply<G extends GridLike>(grid: G, options?: {
    /** Another grid of the same size to write into. */
    to?: G | null;
    /** What stays as it is: [x, y, wide, high] in cells. */
    keep?: readonly (readonly number[])[] | null;
    /** The world's character in the grid's top left corner. */
    at?: { x: number; y: number } | null;
    own?: boolean;
    flat?: number;
  }): G;
}
export const FILL: readonly string[];
/** A character with nothing in it: its cell stays bare when its ground goes. */
export const BARE: string;
export function createBacking(options?: BackingSettings): Backing;
