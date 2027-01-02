// Types for fried-swell.js: a sea seen from the side.
export type SwellBorders = "walls" | "open" | "wrap";
export interface SwellSettings {
  /** How fast a wave runs, in rows a second (a row is two characters). Default 28. */
  waves: number;
  /** Seconds until half its height has gone. Default 2.5. */
  waveLife: number;
  /** The same for how fast the water runs. Default 6. */
  stirLife: number;
  borders: SwellBorders;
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
