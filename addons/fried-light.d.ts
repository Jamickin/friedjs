// Types for fried-light.js, for consumers written in TypeScript.
/** A light's colour: [r, g, b] with 1 for full, or 0xRRGGBB. */
export type LightColor = readonly [number, number, number] | readonly number[] | number;
/** A lamp: x, y in cells; h (6) and radius (20) in rows. */
export interface Lamp { id?: string | number; x: number; y: number; h?: number; radius?: number; color?: LightColor; power?: number; shadows?: boolean | "walk"; y0?: number; y1?: number }
/** A light worked out some other way, one number a cell. */
export interface LightField { r: Float32Array; g: Float32Array; b: Float32Array; cols?: number; rows?: number }
/** The light of a whole map. Open level ground gets sky + sun. */
export interface Daylight {
  sky?: LightColor;
  sun?: LightColor;
  /** Toward the sun on the picture: [x, y], up is negative. */
  from?: readonly [number, number] | readonly number[];
  /** How many rows the way to the sun climbs for a row along: 1 is a shadow as long as a thing is tall, less a longer one. */
  high?: number;
}
/** Somebody who walks about and throws a shadow: their left cell and the row they stand on. */
export interface Mover { x: number; foot: number; wide?: number; tall?: number }
export interface DaylightOptions extends Daylight {
  /** 0 is the same light all over, 1 the usual, 1.5 a lot. */
  strength?: number;
  /** How dark it is where things meet the ground (1); 0 is none. */
  contact?: number;
  /** The longest shadow, in rows (14). */
  longest?: number;
  movers?: readonly Mover[] | null;
  /** [x0, y0, x1, y1], both ends in: the part that is seen. Only it is worked out (all of it, left out). */
  view?: readonly [number, number, number, number] | readonly number[] | null;
}
export interface PaintOptions {
  /** 0 to 24 (12.5): the light of that hour. */
  hour?: number;
  /** Instead of `hour`: a light of your own. What it leaves out is noon's. */
  day?: Daylight | null;
  /** They come up as the day goes down. */
  lamps?: readonly Lamp[] | null;
  strength?: number;
  contact?: number;
  longest?: number;
  /** The one ground colour of art made of characters alone: left as it is. */
  flat?: number;
  /** One number a cell of the grid; not 0 leaves the cell alone. */
  keep?: ArrayLike<number> | null;
  /** 0 to 1: paler from high up, the ground more than what stands on it. */
  haze?: number;
  hazeColor?: number;
  /** [left, top]: the grid shows only a part of what is lit, from this cell on. */
  inset?: readonly [number, number] | readonly number[] | null;
  movers?: readonly Mover[] | null;
  /** Write into this grid (the same size) and leave the painting as it is. */
  to?: LitGrid | null;
}
/** A fried-grid grid, or the parts of one that are read. */
export interface LitGrid { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array }
export interface Lighting {
  readonly cols: number;
  readonly rows: number;
  readonly n: number;
  readonly aspect: number;
  /** How high what is in each cell stands, in rows. */
  height: Float32Array;
  /** What stands() was told, or null: see there. */
  foot: Float32Array | null;
  deep: Float32Array | null;
  upright: Float32Array | null;
  nx: Float32Array; ny: Float32Array; nz: Float32Array;
  r: Float32Array; g: Float32Array; b: Float32Array;
  lum: Float32Array;
  /** How much of a lamp still reaches a shadowed cell (0.22). */
  shade: number;
  maxHeight: number;
  /** What relight() keeps. */
  kept?: LightField;
  /** What daylight() keeps, or null: right where it is seen (`inset`, `view`). */
  day: LightField | null;
  clearHeights(): Lighting;
  /** Cell i is drawn up the screen: its thing stands `foot` rows below it, takes `deep` (2) rows of ground, and faces you (1) or not (0). deep 0: it is where it is drawn. */
  stands(i: number, foot: number, deep?: number, upright?: number): Lighting;
  normals(): Lighting;
  ambient(r: number, g?: number, b?: number): Lighting;
  addField(field: LightField, k?: number): Lighting;
  point(lamp: Lamp): Lighting;
  relight(options?: { ambient?: number | readonly number[]; fields?: readonly any[]; lights?: readonly Lamp[]; refresh?: boolean; movers?: readonly Mover[] | null; view?: readonly number[] | null }): { changed: boolean; x0: number; y0: number; x1: number; y1: number; full: number; partial: number; rays: number };
  restore(): Lighting;
  /** Works the daylight out into `day`, and only what changed since. */
  daylight(options?: DaylightOptions): { changed: boolean; whole: boolean; cells: number };
  /** Lights a grid that was painted flat: ink and the colour behind it together. Returns the grid that holds the result. */
  paint<G extends LitGrid>(grid: G, options?: PaintOptions & { to?: G | null }): G;
  /** The view went on by so many columns and rows: what was worked out goes with it, heights and stands() too. Then write the heights, or only the new edges. */
  slide(dx: number, dy: number): Lighting;
  /** The light on a cell after paint(), seen or not. */
  lightAt(x: number, y: number): [number, number, number];
  spill(emissive: ArrayLike<number>, k?: number, radius?: number): Lighting;
  finish(): Lighting;
}
export function createLighting(cols: number, rows: number, options?: { aspect?: number; /** Finer steps of light in paint(), and shadows of movers that glide. Left out: 8-bit. */ smooth?: { value: number } | null }): Lighting;
/** The light of an hour, 0 to 24, any part of one. */
export function dayAt(hour: number): Required<Daylight>;
/** The same light for a scene of models: spread it into fried-mesh's scene. turn: the sun's way turned, in degrees. front: the sun on our side, for a scene seen from the side (fried-relief). */
export function sceneLight(day?: number | Daylight, options?: { turn?: number; front?: boolean; glow?: number }): { sun: { dir: number[]; col: LightColor; power: number }; ambient: number[] };
export function shareLight<T extends Lamp>(lights: readonly T[], options?: { most?: number; aspect?: number }): T[];
export function toneGlyph<C>(chars: ArrayLike<C>, t: number, jitter?: number, bands?: number): C;
