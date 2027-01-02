// Types for fried-world.js, for consumers written in TypeScript.
import type { Shape, ShapeData } from "./fried-shape.js";
type Span = number | readonly number[];
type Choice = string | readonly (string | readonly [string, number])[];
export const FORMAT: string;
export interface KindSize { w?: number; d?: number; h?: number; keep?: number; [yours: string]: any }
export interface GroundData { stuff?: string; base?: number; hills?: readonly (readonly number[])[]; waves?: readonly (readonly number[])[]; points?: readonly (readonly number[])[]; grid?: readonly number[]; h?: readonly number[]; times?: number; steps?: boolean; mounds?: readonly { at: readonly number[]; r: number; high: number }[]; surface?: any; data?: any }
export interface AreaData extends ShapeData { id?: string; stuff?: string; level?: number; soft?: number; deep?: number; shore?: number; [yours: string]: any }
export interface LineData { id: string; kind?: string; name?: string; wide?: number; keep?: number; points: readonly (readonly number[])[]; [yours: string]: any }
export interface PropData { id: string; kind: string; x: number; y?: number; up?: number; turn?: number; size?: number; keep?: number; layer?: string; [yours: string]: any }
export interface ZoneData extends ShapeData {
  id: string; holds?: Choice; when?: "start" | "arrive"; odds?: number; count?: Span; most?: number; total?: number; every?: number; rest?: number; edge?: number;
  leave?: "stay" | "go"; needs?: string | readonly string[]; /** at: one of these places; from the side an x is enough. */ spot?: string | { where?: string; up?: Span; at?: readonly (number | readonly number[])[] }; props?: readonly Partial<PropData>[]; data?: any;
}
export interface RuleData {
  id: string; kind?: Choice; zone?: Partial<ZoneData>; every?: number; in?: string | ShapeData | readonly (string | ShapeData)[]; not?: string | ShapeData | readonly (string | ShapeData)[]; on?: string | readonly string[];
  odds?: number; keep?: number; apart?: number; stray?: number; beside?: { line?: string; kind?: string; from?: number; to?: number; side?: "left" | "right" | "both" };
  y?: Span; up?: Span; turn?: Span | "any"; size?: Span; layer?: string; data?: any;
}
/** depth: how fast it goes by, beside the road. size: how much of it there is, in its own lengths; left out, what the map's size shows of it. */
export interface LayerData { id: string; /** left out: 1, as the road */ depth?: number; size?: readonly number[]; [yours: string]: any }
export interface LockedData { covers?: ShapeData; soft?: number; ground?: GroundData; areas?: readonly AreaData[]; lines?: readonly LineData[]; props?: readonly PropData[] }
export interface MapData {
  fried: string; name?: string; unit?: string; form?: "side" | "land"; seed?: number; size?: readonly number[]; high?: number; piece?: number;
  kinds?: Record<string, KindSize>; ground?: GroundData; areas?: readonly AreaData[]; lines?: readonly LineData[]; /** How wide the screen is, in the map's unit: so much more of each layer is filled at either end. */ view?: number; layers?: readonly LayerData[];
  props?: readonly PropData[]; zones?: readonly ZoneData[]; rules?: readonly RuleData[]; without?: readonly string[]; locked?: Record<string, LockedData>;
  endless?: { on?: boolean; needs?: string | readonly string[]; rules?: readonly string[]; roads?: { kind?: string; name?: string; wide?: number; keep?: number; every: number; wander?: number; odds?: number } };
  joins?: any; data?: any;
}
/** A thing as it stands in the world. */
export interface Thing { id: string; kind: string; x: number; y: number; up: number; turn: number; size: number; w: number; d: number; h: number; keep: number; /** How high the ground is under it. */ ground: number; by: "real" | "hand" | "rule"; from?: string; layer: string | null; [yours: string]: any }
export interface WorldLine extends LineData { wide: number; keep: number; by: "real" | "hand" | "rule"; long: number; parts: LinePart[] }
export interface LinePart { line: WorldLine; ax: number; ay: number; bx: number; by: number; l: number; s: number; ux: number; uy: number }
export interface Piece { key: string; i: number; j: number; x0: number; y0: number; x1: number; y1: number; props: Thing[]; parts: LinePart[]; zones: ZoneData[]; /** Which layer it is a piece of; null: the road. */ layer: string | null; /** It lies past the map: endless ground. */ grown: boolean; stamp: number }
export interface Walker { pieces: Map<string, Piece>; move(x: number, y?: number): { came: Piece[]; went: Piece[]; left: number } }
export interface World {
  readonly map: MapData; readonly form: "side" | "land"; readonly seed: number; readonly size: readonly number[]; readonly high: number; readonly piece: number; readonly stamp: number; readonly growing: boolean; readonly problems: string[];
  readonly facts: Set<string>;
  met(needs?: string | readonly string[] | null): boolean;
  shape(data: ShapeData): Shape;
  height(x: number, y?: number): number;
  floor(x: number, y?: number): number;
  slope(x: number, y?: number, out?: number[]): number[];
  on(x: number, y?: number): any;
  stuff(x: number, y?: number): string;
  road(x: number, y?: number, reach?: number, kind?: string | null): { line: WorldLine; d: number; x: number; y: number; along: number; ux: number; uy: number } | null;
  line(id: string): WorldLine | null;
  lines(): WorldLine[];
  /** The map's own areas and then those of real data, each as it was written; the later one lies on top. from: which real data. */
  areas(): (AreaData & { by: "hand" | "real"; from?: string })[];
  zones(): ZoneData[];
  kind(name: string): KindSize & { id: string; w: number; d: number; h: number; keep: number; missing: boolean };
  use(name: string, kind: KindSize): World;
  at(i: number, j?: number, layer?: string | null): Piece;
  layers(): (LayerData & { depth: number; box: number[] })[];
  where(x: number, y?: number): number[];
  between(x0: number, x1: number, options?: { y0?: number; y1?: number; layer?: string | null; out?: Thing[] }): Thing[];
  thing(id: string): Thing | null;
  inside(x: number, y?: number): boolean;
  lock(id: string, data: LockedData | null): World;
  change(map: MapData): World;
  walker(options?: { reach?: number; keep?: number; most?: number; layer?: string | null }): Walker;
}
export function createWorld(map: MapData, options?: { kinds?: Record<string, KindSize>; locked?: Record<string, LockedData>; facts?: Iterable<string>; height?: ((x: number, y: number) => number) | null; piece?: number }): World;
export function checkMap(map: any, options?: { kinds?: Record<string, KindSize>; locked?: Record<string, LockedData> }): string[];
export function way(x: number, y: number): number;
