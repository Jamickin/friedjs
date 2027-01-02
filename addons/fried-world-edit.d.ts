// Types for fried-world-edit.js, for consumers written in TypeScript.
import type { AreaData, LineData, MapData, PropData, RuleData, Thing, World, ZoneData } from "./fried-world.js";
type Without<T> = Omit<T, "id"> & { id?: string };
export interface MapEdit {
  readonly map: MapData; readonly canUndo: boolean; readonly canRedo: boolean;
  place(kind: string, at: Partial<PropData>): string;
  zone(zone: Without<ZoneData>): string;
  area(area: AreaData): string;
  line(line: Without<LineData>): string;
  rule(rule: Without<RuleData>): string;
  move(what: string | Thing, values: Record<string, any>): string | null;
  take(what: string | Thing): boolean;
  set(values: Partial<MapData>): void;
  begin(): void; end(): void;
  undo(): boolean; redo(): boolean;
  open(map: MapData): void;
}
export interface MapChange { part: string; id?: string; was?: any; now?: any }
export function createEdit(map: MapData, options?: { world?: World | null; undo?: number; changed?: ((map: MapData) => void) | null }): MapEdit;
export function toText(map: MapData): string;
export function fromText(text: string, options?: any): { map: MapData | null; problems: string[] };
export function diffMaps(a: MapData, b: MapData): MapChange[];
export function applyDiff(map: MapData, changes: readonly MapChange[]): MapData;
export function joinFaults(a: World, b: World, options?: { step?: number; steep?: number }): string[];
export function emptyStretches(world: World, most: number): string[];
