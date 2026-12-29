// Types for fried-fluid.js, for consumers written in TypeScript.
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
  set(next: Partial<FluidSettings>): Fluid;
  step(dt: number): Fluid;
  stir(x0: number, y0: number, x1: number, y1: number, opts?: { dt?: number; ink?: number; amount?: number; radius?: number; force?: number }): Fluid;
  /** Takes ink away along a stroke: `amount` is the share that goes, `ink` which one (-1, the default: all of them). */
  wipe(x0: number, y0: number, x1?: number, y1?: number, opts?: { radius?: number; amount?: number; ink?: number }): Fluid;
  splash(x: number, y: number, opts?: { ink?: number; amount?: number; radius?: number; power?: number; jets?: number; turn?: number; wide?: number; deep?: number }): Fluid;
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
  opts?: Partial<FluidSettings> & { inks?: number; rocks?: readonly FluidRock[] }
): Fluid;
export interface SwellSettings {
  /** How fast a wave runs, in rows a second (a row is two characters). Default 28. */
  waves: number;
  /** Seconds until half its height has gone. Default 2.5. */
  waveLife: number;
  /** The same for how fast the water runs. Default 6. */
  stirLife: number;
  borders: FluidBorders;
}
/** A sea seen from the side: one row of water. */
export interface Swell {
  readonly cols: number;
  readonly ticks: number;
  readonly calm: boolean;
  readonly settings: SwellSettings;
  set(next?: Partial<SwellSettings>): Swell;
  step(dt: number): Swell;
  /** Something falls in at x: the water stands `deep` high over `wide` rows either side. */
  splash(x: number, opts?: { wide?: number; deep?: number }): Swell;
  /** Something in it went from x0 to x1 over `dt` seconds. */
  stir(x0: number, x1: number, opts?: { dt?: number; radius?: number; force?: number }): Swell;
  /** How far the surface stands above its level at any x, as a share of the depth. */
  height(x: number): number;
  /** How much it rises from one character to the next. */
  slope(x: number): number;
  /** How fast the water runs, in rows a second, to the right. */
  flow(x: number): number;
  clear(): Swell;
}
export function createSwell(cols: number, opts?: Partial<SwellSettings>): Swell;
