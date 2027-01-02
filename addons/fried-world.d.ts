// Types for fried-world.js, for consumers written in TypeScript.
import type { Shape, ShapeData } from "./fried-shape.js";
type Span = number | readonly number[];
type Choice = string | readonly (string | readonly [string, number])[];
export const FORMAT: string;
/** solid: in the way, for fried-blocked. floor: how high one floor is (3), for things that say `floors`. */
export interface KindSize { w?: number; d?: number; h?: number; keep?: number; solid?: boolean | "round"; floor?: number; [yours: string]: any }
export interface GroundData { stuff?: string; base?: number; hills?: readonly (readonly number[])[]; waves?: readonly (readonly number[])[]; points?: readonly (readonly number[])[]; grid?: readonly number[]; h?: readonly number[]; times?: number; steps?: boolean; mounds?: readonly { at: readonly number[]; r: number; high: number }[]; surface?: any; /** heights as a question, for data beside the map: a map itself is text */ at?: (x: number, y: number) => number; data?: any }
export interface AreaData extends ShapeData { id?: string; stuff?: string; level?: number; soft?: number; deep?: number; shore?: number; /** nothing is filled in here, and no wall is solid */ open?: boolean; [yours: string]: any }
export interface LineData {
  id: string; kind?: string; name?: string; wide?: number; keep?: number; points?: readonly (readonly number[])[]; /** in place of points: closed, and one way */ circle?: { at: readonly number[]; r: number; way?: "left" | "right" };
  /** from the kerb to what stands beside it: one number, or [left, right] */ verge?: number | readonly number[]; oneWay?: boolean;
  /** 0 on the ground; over (or under) the others with another number. up: how high over the ground, one number or one for each point */ level?: number; up?: number | readonly number[]; /** a wall or a fence, for fried-blocked */ solid?: boolean;
  [yours: string]: any }
/** Where: x and y, or so far (`s`) along a line, or where its outline lies. How big: its own w, d, h or floors, its outline, or what its kind says. */
export interface PropData {
  id: string; kind: string; x?: number; y?: number; up?: number; turn?: number; size?: number; keep?: number; layer?: string; w?: number; d?: number; h?: number; floors?: number;
  along?: string; s?: number; side?: "left" | "right" | "middle"; off?: number; poly?: readonly (readonly number[])[];
  [yours: string]: any }
export interface ZoneData extends ShapeData {
  id: string; holds?: Choice; when?: "start" | "arrive"; odds?: number; count?: Span; most?: number; total?: number; every?: number; rest?: number; edge?: number;
  leave?: "stay" | "go"; needs?: string | readonly string[]; /** at: one of these places; from the side an x is enough. */ spot?: string | { where?: string; up?: Span; at?: readonly (number | readonly number[])[]; /** for "kerb" */ side?: "left" | "right" | "near" | "both"; off?: number };
  /** Its things come while the player is no farther off than this, not when they are in it. */ wake?: number; /** Nothing comes nearer to the player than this. */ unseen?: number; props?: readonly Partial<PropData>[]; data?: any;
}
export interface RuleData {
  id: string; kind?: Choice; zone?: Partial<ZoneData>; every?: number; in?: string | ShapeData | readonly (string | ShapeData)[]; not?: string | ShapeData | readonly (string | ShapeData)[]; on?: string | readonly string[];
  odds?: number; keep?: number; apart?: number; stray?: number; beside?: { line?: string; kind?: string; from?: number; to?: number; side?: "left" | "right" | "both"; /** what from and to are measured from */ of?: "kerb" | "verge"; /** not between the two halves of a street that lie no farther apart */ halves?: number; /** a wall: those next to each other may touch */ row?: boolean };
  /** In place of `kind`: a path from each thing of `beside.kind` to its street. */ path?: { kind: string; wide: number; stuff?: string; line?: string; along?: Span; gate?: string };
  y?: Span; up?: Span; turn?: Span | "any"; size?: Span; layer?: string; data?: any;
}
/** depth: how fast it goes by, beside the road. size: how much of it there is, in its own lengths; left out, what the map's size shows of it. */
export interface LayerData { id: string; /** left out: 1, as the road */ depth?: number; size?: readonly number[]; [yours: string]: any }
export interface LockedData { covers?: ShapeData; soft?: number; ground?: GroundData; areas?: readonly AreaData[]; lines?: readonly LineData[]; props?: readonly PropData[] }
export interface MapData {
  fried: string; name?: string; unit?: string; form?: "side" | "land"; seed?: number; size?: readonly number[]; high?: number; piece?: number;
  kinds?: Record<string, KindSize>; ground?: GroundData; areas?: readonly AreaData[]; lines?: readonly LineData[]; /** How wide the screen is, in the map's unit: so much more of each layer is filled at either end. */ view?: number; layers?: readonly LayerData[];
  props?: readonly PropData[]; zones?: readonly ZoneData[]; rules?: readonly RuleData[]; without?: readonly string[]; locked?: Record<string, LockedData>;
  endless?: { on?: boolean; needs?: string | readonly string[]; rules?: readonly string[]; roads?: { kind?: string; name?: string; wide?: number; keep?: number; every: number; wander?: number; odds?: number; /** the first stretch keeps the name, the width and the way of the street it goes on from */ carry?: boolean } };
  joins?: any; data?: any;
}
/** A thing as it stands in the world. */
export interface Thing { id: string; kind: string; x: number; y: number; up: number; turn: number; size: number; w: number; d: number; h: number; keep: number; /** How high the ground is under it. */ ground: number; by: "real" | "hand" | "rule"; from?: string; layer: string | null; /** its outline, where it has one */ poly?: number[][]; [yours: string]: any }
/** path: a rule laid it, from the thing `of` to the street `to`. */
export interface WorldLine extends LineData { points: readonly (readonly number[])[]; wide: number; keep: number; by: "real" | "hand" | "rule"; long: number; parts: LinePart[]; closed?: boolean; path?: boolean; of?: string; to?: string; s?: number; side?: "left" | "right" }
export interface LinePart { line: WorldLine; ax: number; ay: number; bx: number; by: number; l: number; s: number; ux: number; uy: number; u0?: number; u1?: number }
export interface Piece { key: string; i: number; j: number; x0: number; y0: number; x1: number; y1: number; props: Thing[]; parts: LinePart[]; zones: ZoneData[]; /** Which layer it is a piece of; null: the road. */ layer: string | null; /** It lies past the map: endless ground. */ grown: boolean; stamp: number }
export interface Walker { pieces: Map<string, Piece>; /** ms: no longer than about that; what isn't done goes on next time. */ move(x: number, y?: number, ms?: number): { came: Piece[]; went: Piece[]; left: number } }
export interface World {
  readonly map: MapData; readonly form: "side" | "land"; readonly seed: number; readonly size: readonly number[]; readonly high: number; readonly piece: number; readonly widest: number; readonly stamp: number; readonly growing: boolean; readonly problems: string[];
  readonly facts: Set<string>;
  met(needs?: string | readonly string[] | null): boolean;
  shape(data: ShapeData): Shape;
  height(x: number, y?: number): number;
  floor(x: number, y?: number): number;
  slope(x: number, y?: number, out?: number[]): number[];
  on(x: number, y?: number): any;
  stuff(x: number, y?: number): string;
  /** How high one stands there, on a deck too if it isn't higher than `from`. */
  stand(x: number, y?: number, from?: number): number;
  road(x: number, y?: number, reach?: number, kind?: string | null, level?: number): { line: WorldLine; d: number; x: number; y: number; along: number; ux: number; uy: number; left: boolean; past: number } | null;
  line(id: string): WorldLine | null;
  lines(): WorldLine[];
  /** The map's own areas and then those of real data, each as it was written; the later one lies on top. from: which real data. */
  areas(): (AreaData & { by: "hand" | "real"; from?: string })[];
  zones(): ZoneData[];
  kind(name: string): KindSize & { id: string; w: number; d: number; h: number; keep: number; missing: boolean };
  use(name: string, kind: KindSize): World;
  at(i: number, j?: number, layer?: string | null): Piece;
  layers(): (LayerData & { depth: number; box: number[] })[];
  parts(i: number, j?: number): LinePart[];
  where(x: number, y?: number): number[];
  between(x0: number, x1: number, options?: { y0?: number; y1?: number; layer?: string | null; out?: Thing[] }): Thing[];
  placed(): readonly Thing[];
  thing(id: string): Thing | null;
  inside(x: number, y?: number): boolean;
  lock(id: string, data: LockedData | null): World;
  change(map: MapData): World;
  walker(options?: { reach?: number; keep?: number; most?: number; layer?: string | null; now?: () => number }): Walker;
}
export function createWorld(map: MapData, options?: { kinds?: Record<string, KindSize>; locked?: Record<string, LockedData>; facts?: Iterable<string>; height?: ((x: number, y: number) => number) | null; piece?: number }): World;
export function checkMap(map: any, options?: { kinds?: Record<string, KindSize>; locked?: Record<string, LockedData> }): string[];
export function way(x: number, y: number): number;
