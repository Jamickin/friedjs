// Types for fried-maps.js, for consumers written in TypeScript.
import type { Mesh } from "./fried-mesh.js";
/** A picture as plain data, as a browser's ImageData: its first row first, 4, 3 or 1 numbers from 0 to 255 a pixel. */
export interface Picture { width: number; height: number; data: ArrayLike<number>; /** Another one: it was written to. */ stamp?: any }
export interface MapOptions {
  /** What colour each spot has, in place of the model's own. */
  color?: Picture | null;
  /** Which way each spot faces (the bluish picture). */
  normal?: Picture | null;
  /** How rough each spot is: black shines, white doesn't. */
  rough?: Picture | null;
  /** Light that lies on it: lit windows, a lamp's pool. */
  light?: Picture | null;
  /** How much light gets there ("AO"). */
  shade?: Picture | null;
  /** How much of the world one picture covers, in the model's units (1); or [across, up]. */
  size?: number | readonly number[];
  /** The pictures turned, in degrees. */
  turn?: number;
  /** How much of each (1; 0 is none). */
  bump?: number; shine?: number; glow?: number; dim?: number; contrast?: number;
  /** A colour that `color` is multiplied by. */
  tint?: number;
  /** The normal picture was made the other way up ("DX", not "GL"). */
  flip?: boolean;
  /** "axes": laid on along x, y and z even where the mesh has coordinates of its own. */
  by?: "" | "axes";
  /** The most pixels a side that are kept of a picture (256). */
  most?: number;
}
/** What a fried-mesh entry takes as `maps`. Every setting may be changed at any time. */
export interface Maps extends Required<MapOptions> {
  /** The mean of `color`, once drawn; 0 without. */
  readonly mean: number;
  /** For fried-mesh. */
  readonly out: Float64Array;
  /** For fried-card. */
  readonly card: { lines: string; set: any; frame(entry: any, t: number, to: Float32Array, at: number): boolean; numbers(to: Float32Array, o: number, layer: number): void; sheet(level: number, k: number): Float32Array };
  ready(): boolean;
  face(entry: any, t: number, nx: number, ny: number, nz: number, eye: Float64Array): void;
  spot(cx: number, cy: number, eye: Float64Array, ambient: ArrayLike<number>, sun: any, power: number, lights: readonly any[], fade: number, own: number, steps: number, light: number[]): number;
}
export function createMaps(options?: MapOptions): Maps;
/** What a picture can be made from in a browser. */
export type Source = string | URL | Blob | ImageBitmap | HTMLImageElement | HTMLCanvasElement | Picture;
export interface Sources { color?: Source | null; normal?: Source | null; rough?: Source | null; light?: Source | null; shade?: Source | null; flipped?: Source | null; gloss?: Source | null; height?: Source | null; packed?: Source | null }
export function loadMaps(sources: Source | Iterable<Source> | Sources, options?: MapOptions & { read?: (source: any, most: number) => Promise<Picture> | Picture }): Promise<Maps>;
export function kindOf(name: string): "" | "color" | "normal" | "flipped" | "rough" | "gloss" | "shade" | "light" | "height" | "packed" | "skip";
export function normalFrom(heights: Picture, options?: { deep?: number }): { width: number; height: number; data: Uint8ClampedArray };
export function readObj(text: string, options?: { up?: "y" | "z" }): { name: string; mesh: Mesh }[];
