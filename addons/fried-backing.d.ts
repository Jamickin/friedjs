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
  /** On a dark ground, how bright the ink is at least that stands for a colour, 0 to 255 (80). */
  least?: number;
  /** How far a "far" sheet is mixed into the flat ground, 0 to 1; null, or left out: 0.32 on paper, 0.5 on a dark ground. */
  away?: number | null;
  /** A character by itself on a "far" sheet, a star, isn't mixed away (false). */
  stars?: boolean;
  /** How bright a "thing" looks at least on a dark ground, by its luma, 0 to 1 (0: `least` alone). */
  bright?: number;
  /** An "area" keeps as much more of its hue on a dark ground as a "thing" does, and has `bright` too (false). */
  vivid?: boolean;
  /** On paper, how far a dark line on a pale thing is mixed into the black of a pen, 0 to 1 (0). */
  pen?: number;
  /** A "far" or an "area" sheet is one thing: no rim where two of its own colours meet, and what is only a shade of its ground gives way (false). */
  whole?: boolean;
  /** Denser characters for an "area", a "far" sheet, and a "thing" on a dark ground, unless `ramp` is yours (false). Best with `whole`, but for ground at night. */
  full?: boolean;
}
/** A fried-grid grid, or the parts of one that are needed here. */
export interface GridLike { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; copyFrom(other: any): any }
export interface Backing {
  on: boolean;
  readonly own: boolean;
  readonly flat: number;
  readonly strength: number;
  readonly least: number;
  readonly away: number | null;
  readonly stars: boolean;
  readonly bright: number;
  readonly vivid: boolean;
  readonly pen: number;
  readonly whole: boolean;
  readonly full: boolean;
  set(settings: BackingSettings): Backing;
  /** What lies behind a cell of a surface of colour `albedo`, at `tone` 0..1 and in `light`'s colour. */
  behind(albedo: number, tone?: number, light?: readonly number[] | null): number;
  /** A colour as ink that can be seen by itself on the flat ground. */
  seen(color: number, least?: number): number;
  /** One cell without its ground, for a game that draws part of that look itself. */
  cell(ch: string | number, fg: number, bg?: number, out?: { ch: number; fg: number }): { ch: number; fg: number };
  /** Turns a finished picture into the look that is on. Returns the grid that holds it: `to`, or the one it was given. */
  apply<G extends GridLike>(grid: G, options?: {
    /** Another grid of the same size to write into. */
    to?: G | null;
    /** What stays as it is: [x, y, wide, high] in cells, or the colour of a ground, 0xRRGGBB. */
    keep?: readonly (readonly number[] | number)[] | null;
    /** The world's character in the grid's top left corner. */
    at?: { x: number; y: number } | null;
    /** How it is read without its colours. "plain", also when left out: the art's own characters stay. "scene": wide stretches in flat colours are found. The others are for a sheet drawn by itself. */
    as?: "plain" | "scene" | "thing" | "area" | "far" | null;
    /** The sheet lies over another: the cells round what stands on it are closed too. */
    over?: boolean;
    own?: boolean;
    flat?: number;
  }): G;
}
export const FILL: readonly string[];
/** The same for a sheet read as a "thing": denser. */
export const DENSE: readonly string[];
/** A character with nothing in it: its cell stays bare when its ground goes. */
export const BARE: string;
export function createBacking(options?: BackingSettings): Backing;
