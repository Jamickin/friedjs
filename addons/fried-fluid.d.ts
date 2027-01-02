// Types for fried-fluid.js, for consumers written in TypeScript.
import type { Smooth } from "./fried-smooth.js";

export type FluidBorders = "walls" | "open" | "wrap";
export type FluidFollow = "ink" | "speed" | "spin";
export const BORDERS: readonly FluidBorders[];
export const FOLLOWS: readonly FluidFollow[];
export const INK_GLYPHS: readonly (readonly string[])[];
export interface FluidGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array }
export interface FluidSettings {
  viscosity: number;
  speed: number;
  halfLife: number;
  stirLife: number;
  swirl: number;
  /** How fast a wave runs, in rows a second. */
  waves: number;
  waveLife: number;
  borders: FluidBorders;
  maxSpeed: number;
  /** Rows a second the sea runs by itself; 0: it lies still. */
  current: number;
  /** 0..1, how readily the water breaks into foam. */
  foam: number;
  /** Which way is downhill and how steeply: rows a second faster each second, to the right. 0: level. */
  gravityX: number;
  /** The same, down the rows. */
  gravityY: number;
  /** 0..1, the share of its speed the ground takes back for every row the water runs. */
  bed: number;
  /** Seconds until half the turn of a whirlpool has gone; 0: none form. */
  whirlLife: number;
}
/** `float`: it drifts and bobs instead of staying put. `seed` picks a rock's outline. */
export interface FluidRock { x: number; y: number; r: number; float?: boolean; seed?: number }
export interface FluidDrawOptions {
  inks: readonly (readonly number[])[];
  follow?: FluidFollow;
  glow?: number;
  glint?: boolean;
  /** Rows (and twice as many columns) that share one shade and change together, 0 (default: none do) .. 16. */
  pixel?: number;
  /** The open water: four shades of swell, then its waves up to foam; `rolled` steps the swell has rolled on. */
  sea?: { colors: readonly number[]; rolled?: number } | null;
  relief?: number;
  stream?: number | null;
  rock?: readonly number[];
  float?: readonly number[] | null;
  glyphs?: readonly (readonly string[])[];
  min?: number;
}
export interface Fluid {
  readonly cols: number;
  readonly rows: number;
  readonly inks: number;
  readonly ticks: number;
  readonly top: number;
  readonly calm: boolean;
  /** Nothing but its own current, or gravity, is stirring it. */
  readonly idle: boolean;
  readonly settings: FluidSettings;
  readonly rocks: Required<FluidRock>[];
  /** The whirlpools in it now: where the eye of each is, how wide it is in rows and how fast it turns (above 0: clockwise). */
  readonly whirls: { x: number; y: number; r: number; spin: number }[];
  set(next: Partial<FluidSettings>): Fluid;
  step(dt: number): Fluid;
  /** Steps on to a loop's clock, `rate` times a second; returns how many it took. */
  update(time: number): number;
  /** Whether the last `update` made another picture. */
  readonly moved: boolean;
  /** With `step` and `smooth`: how far on from before the last step (0) to now (1) it is drawn. */
  between(part: number): Fluid;
  stir(x0: number, y0: number, x1: number, y1: number, opts?: { dt?: number; ink?: number; amount?: number; radius?: number; force?: number }): Fluid;
  /** Takes ink away along a stroke: `amount` is the share that goes, `ink` which one (-1, the default: all of them). */
  wipe(x0: number, y0: number, x1?: number, y1?: number, opts?: { radius?: number; amount?: number; ink?: number }): Fluid;
  splash(x: number, y: number, opts?: { ink?: number; amount?: number; radius?: number; power?: number; jets?: number; turn?: number; wide?: number; deep?: number; over?: number; mouth?: number }): Fluid;
  setRocks(rocks?: readonly FluidRock[]): Fluid;
  /** Walls the page draws itself: one number a character, 0 for none; null for no walls. */
  setWalls(cells: Uint8Array | Float32Array | readonly number[] | null): Fluid;
  rockAt(x: number, y: number, slack?: number): number;
  holdRock(k: number): Fluid;
  moveRock(k: number, x: number, y: number, dt?: number): Fluid;
  letGo(k: number): Fluid;
  addRock(rock: FluidRock, opts?: { splash?: boolean }): number;
  removeRock(k: number): Fluid;
  ink(x: number, y: number, k?: number): number;
  /** All the ink at a character in the picture as it is drawn now. */
  seen(x: number, y: number): number;
  /** How fast the water runs, in rows a second. Fills `out` and returns it; without one, a new object at every call. */
  flow<T extends { x: number; y: number }>(x: number, y: number, out: T): T;
  flow(x: number, y: number): { x: number; y: number };
  height(x: number, y: number): number;
  draw(grid: FluidGrid, opts: FluidDrawOptions): number;
  resize(cols: number, rows: number): Fluid;
  clear(): Fluid;
}
export function createFluid(
  cols: number,
  rows: number,
  opts?: Partial<FluidSettings> & { inks?: number; rocks?: readonly FluidRock[]; rate?: number; smooth?: Smooth | null }
): Fluid;
