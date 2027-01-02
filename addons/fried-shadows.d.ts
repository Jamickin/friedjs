// Types for fried-shadows.js, for consumers written in TypeScript.
export interface ShadowOptions {
  /** false: none at all (true). */
  on?: boolean;
  /** Whether the scene's sun throws shadows (true). */
  sun?: boolean;
  /** How many of the scene's lamps do, at most (2): those with `shadows: true`, or where none says so the first in the list. */
  lamps?: number;
  /** How wide the lights are: 0 a hard edge (one line to each light), up to 0.5 four lines, up to 1 eight. */
  soft?: number;
  /** How much of a light a shadow takes away (1: all of it). */
  dark?: number;
  /** Models that throw shadows and aren't in the picture. */
  also?: readonly { mesh: { triangles: number; positions: Float32Array; normals: Float32Array; [more: string]: any }; [more: string]: any }[] | null;
}
/** What fried-mesh and fried-card take as `shadows`. Every setting may be changed at any time. */
export interface Shadows extends Required<ShadowOptions> {
  /** Of the last picture in today's way: lines, spots, and triangles that stood near one. */
  readonly stats: { lines: number; spots: number; triangles: number };
  /** For fried-mesh and fried-card. */
  readonly out: { mask: Uint16Array | null; first: Uint8Array; last: Uint8Array; much: Float64Array[]; lines: number };
  readonly card: { throws: string[]; gets: string; most: number };
  lines(sun: any, lights: readonly any[]): { x: number; y: number; z: number; w: 0 | 1; light: number; reach: number }[];
  cast(...picture: any[]): any;
}
export function createShadows(options?: ShadowOptions): Shadows;
