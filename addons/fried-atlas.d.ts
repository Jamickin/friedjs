// Types for fried-atlas.js, for consumers written in TypeScript.
export type Sort = "void" | "sky" | "land" | "grass" | "sand" | "field" | "rock" | "trees" | "water" | "floor" | "path" | "rail" | "road" | "main" | "wall" | "building" | "thing";
export const SORTS: Readonly<Record<Sort, number>>;
export const SORT_NAMES: readonly Sort[];
/** A game's own map: fried's map data, or the same parts with functions in them. A world (an object with `map`, `between` and `height`) is taken as well. */
export interface MapParts {
  form?: "land" | "side"; size?: readonly number[]; high?: number; ground?: any; kinds?: Record<string, any>; locked?: Record<string, any>;
  areas?: readonly any[]; lines?: readonly any[]; props?: readonly any[];
  /** What the ground is at a spot, by the game's own name: for a map made of squares, or of a rule. */
  stuff?(x: number, y: number): string;
  height?(x: number, y: number): number;
  /** Another number when the map has changed: it is then painted anew. */
  stamp?: number;
  [yours: string]: any;
}
export interface MapSource { readonly isMapSource: true; readonly side: boolean; readonly map: any; readonly stamp: number; readonly box: readonly number[]; readonly height: ((x: number, y: number) => number) | null; readonly range: readonly number[]; readonly endless: boolean; readonly areas: readonly any[]; readonly lines: readonly any[]; [more: string]: any }
export function mapSource(map: MapParts | MapSource, options?: { as?: Record<string, Sort | null>; kinds?: Record<string, any> }): MapSource;

export interface ViewFrame { i: number; j: number; unit: number; rx: number; ry: number; fx: number; fy: number; aspect?: number }
export interface MapView {
  readonly box: readonly number[] | null;
  cols: number; rows: number; aspect: number; step: number; smooth: number; x: number; y: number; least: number; most: number;
  /** How much of the map one character is wide. */
  readonly unit: number;
  /** With `smooth`: how much larger to show the canvas, and by how many characters to move it. */
  readonly stretch: number; readonly slide: readonly number[];
  /** Which way is up, degrees clockwise from north. */
  turn: number;
  size(cols: number, rows: number): MapView;
  fit(box?: readonly number[] | null): MapView;
  pan(dx: number, dy: number): MapView;
  zoom(by: number, cx?: number, cy?: number): MapView;
  zoomTo(unit: number): MapView;
  look(x: number, y: number): MapView;
  to(x: number, y: number, out?: number[]): number[];
  at(cx: number, cy: number, out?: number[]): number[];
  frame(out?: ViewFrame): ViewFrame;
}
export interface MapViewOptions { box?: readonly number[] | null; cols: number; rows: number; x?: number; y?: number; unit?: number; least?: number; most?: number; step?: number; aspect?: number; turn?: number; smooth?: number | boolean }
export function createMapView(options: MapViewOptions): MapView;

/** One character of a map, as a look's `cell` gets it. It fills in ch, fg and bg. */
export interface AtlasCell {
  /** What it is, and what lies under a street or a thing: numbers of SORTS. */
  sort: number; under: number;
  /** Each smaller part of it, for a look with `sub`: row by row. */
  subs: Uint8Array;
  /** Its place over the whole map, and a number 0 to 1 that is always the same there. */
  x: number; y: number; grain: number;
  /** Which way a thin line runs, 0 to 7 in eighths of a half turn from level, -1 where it is none. */
  way: number;
  /** Which neighbours are the same, and which are streets or paths: 1 left, 2 right, 4 up, 8 down. */
  same: number; roads: number;
  /** The area, line or thing of the map, and a colour of its own or -1. */
  what: any; color: number;
  /** For a look with `high`: how high, the lowest and highest there is, how lit (0.72 is flat), and a height line (1 upright, 2 level, 3 and 4 leaning). */
  h: number; low: number; high: number; light: number; line: number;
  unit: number; back: boolean; side: boolean;
  ch: number | string; fg: number; bg: number;
}
export interface MapLook {
  cell(c: AtlasCell): void;
  ground: number; ink: number; mark?: number; label?: number | null; back?: boolean; word?(sort: number, back?: boolean): number;
  /** How many smaller parts across and down a character is read in: [2, 4] for Braille. */
  sub?: readonly [number, number] | readonly number[];
  thin?: boolean; high?: boolean; lift?: number; every?: number | ((unit: number, low: number, high: number) => number);
  id?: string; name?: string; [more: string]: any;
}
export interface Mark { x: number; y?: number; up?: number; ch?: string | number; fg?: number; bg?: number; turn?: number; blink?: number; hidden?: boolean; clear?: boolean; /** On a minimap: shown on its rim when it lies outside. */ rim?: boolean; far?: string; [yours: string]: any }
export interface Trail { points: readonly (readonly number[])[]; fg?: number; light?: number; ch?: string; run?: number; hop?: number }
export interface MapPlace { x: number; y?: number; up?: number; name: string; sort?: Sort; from?: number; drop?: number }
export interface MapName { name: string; sort: number; cx: number; cy: number; cells: string[]; s: number[] }
export interface AtlasDraw { x?: number; y?: number; mask?: ArrayLike<number> | null; marks?: readonly Mark[] | null; trails?: readonly Trail[] | null; names?: boolean; places?: readonly MapPlace[] | null; busy?: readonly (readonly number[])[] | null; time?: number }
export interface MapGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; set(x: number, y: number, ch: number | string, fg: number, bg?: number): void; [more: string]: any }
export interface Atlas {
  readonly source: MapSource; look: MapLook; backing: any; most: number; keep: number;
  readonly box: readonly number[]; readonly back: boolean; readonly last: { made: number; left: number };
  fresh(): Atlas;
  draw(grid: MapGrid, view: MapView, options?: AtlasDraw): boolean;
  cell(frame: ViewFrame, i: number, j: number, out?: { ch: number; fg: number; bg: number }): { ch: number; fg: number; bg: number } | null;
  named(view: MapView, options?: { own?: boolean; places?: readonly MapPlace[] | null; marks?: readonly Mark[] | null; mask?: ArrayLike<number> | null; busy?: readonly (readonly number[])[] | null }): MapName[];
}
export interface AtlasOptions { look: MapLook; as?: Record<string, Sort | null>; kinds?: Record<string, any>; colors?: Record<string, number>; backing?: any; most?: number; keep?: number; aspect?: number }
export function createAtlas(map: MapParts | MapSource, options: AtlasOptions): Atlas;
export const ARROWS: string;
export function arrowFor(turn: number, up?: number): string;
