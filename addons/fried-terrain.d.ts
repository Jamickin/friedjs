// Types for fried-terrain.js.
export interface GroundSpot { h: number; known: number }
export interface Ground {
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  readonly cell: number; readonly nx: number; readonly ny: number;
  readonly height: Float32Array; readonly known: Float32Array;
  readonly low: number; readonly high: number;
  lay(points: readonly (readonly number[])[], opts: { reach: number; soft?: number; weight?: number }): Ground;
  settle(): Ground;
  at(x: number, y: number, out?: GroundSpot): GroundSpot;
}
export function createGround(opts: { x: number; y: number; w: number; h: number; cell: number; most?: number }): Ground;

export interface ViewOptions {
  cols: number; rows: number; aspect?: number;
  x: number; y: number; unit: number;
  turn?: number; tilt?: number; lift?: number; base?: number;
}
export interface Projected { cx: number; cy: number; far: number }
export interface TerrainView extends Required<ViewOptions> {
  readonly rx: number; readonly ry: number; readonly fx: number; readonly fy: number;
  readonly up: number; readonly tall: number; readonly row: number;
  project(x: number, y: number, h: number, out?: Projected): Projected;
  ground(cx: number, cy: number): { x: number; y: number };
  snap(): TerrainView;
}
export function terrainView(opts: ViewOptions): TerrainView;

export interface TerrainCell {
  x: number; y: number; h: number; known: number; light: number; side: number; line: boolean;
  ch: number; fg: number;
}
export interface TerrainLook {
  ramp?: readonly number[]; every?: number; slopes?: string; dark?: number;
  low?: number; high?: number; floor?: number | null; edge?: number;
  lines?: { h?: string; v?: string; up?: string; down?: string };
  cell?: ((cell: TerrainCell) => void) | null;
}
export interface Land {
  cols: number; rows: number;
  h: Float32Array; known: Float32Array; far: Float32Array; light: Float32Array; side: Float32Array;
}
export interface CellSink { set(x: number, y: number, ch: number, fg: number): void }
export function drawTerrain(grid: CellSink, ground: Ground, view: TerrainView, look?: TerrainLook): Land;
export function lattice(land: Land, view: TerrainView, height: number, every: number, put: (cx: number, cy: number, i: number, j: number) => void): void;
export function drape(land: Land, view: TerrainView, points: readonly (readonly number[] | null)[], put: (cx: number, cy: number, i: number, t: number, hidden: boolean) => void): void;
