// Types for fried-ornate.js.
export type Point = readonly [number, number];
export interface Laid { high?: number; cut?: boolean }
export interface ShadeOptions {
  cell?: readonly [number, number]; cols?: number; rows?: number; light?: readonly [number, number, number];
  inks?: number; soft?: number; contrast?: number; glyphs?: string; open?: boolean;
}
export interface ReliefCells { cols: number; rows: number; glyphs: string[]; inks: Int8Array }
export interface Relief {
  readonly width: number; readonly height: number; readonly z: Float32Array;
  stroke(points: readonly Point[], opts?: Laid & { r?: number; to?: number }): Relief;
  dome(x: number, y: number, r: number, opts?: Laid): Relief;
  ring(x: number, y: number, r: number, thick: number, opts?: Laid): Relief;
  gem(x: number, y: number, rx: number, ry: number, opts?: { high?: number }): Relief;
  plate(x: number, y: number, w: number, h: number, opts?: { bevel?: number; point?: number; high?: number }): Relief;
  hollow(x: number, y: number, w: number, h: number, opts?: { point?: number; depth?: number }): Relief;
  clearCircle(x: number, y: number, r: number): Relief;
  clearBox(x: number, y: number, w: number, h: number): Relief;
  mirror(down?: boolean): Relief;
  shade(opts?: ShadeOptions): ReliefCells;
}
export function createRelief(width: number, height: number): Relief;
export function scroll(x: number, y: number, r0: number, r1: number, turns: number, from?: number): Point[];
export function curve(...points: Point[]): Point[];
export function paintRelief<G extends { cols: number; rows: number; set(x: number, y: number, ch: string, fg: number, bg?: number): void }>(
  grid: G, cells: ReliefCells, inks: readonly number[], paper?: number | readonly number[],
): G;
export const RELIEF_GLYPHS: string;
