// Types for fried-minimap.js, for consumers written in TypeScript.
import type { Atlas, AtlasOptions, MapGrid, MapLook, MapParts, MapPlace, MapSource, MapView, Mark, Trail } from "./fried-atlas.js";
export interface MinimapOptions extends Partial<Omit<AtlasOptions, "most">> {
  look?: MapLook; cols?: number; rows?: number; unit?: number; up?: "north" | "ahead"; turns?: number; round?: boolean;
  rim?: boolean | Partial<Record<"h" | "v" | "a" | "b" | "c" | "d", string>>; north?: string; me?: Partial<Mark> | null; outside?: number | null; inside?: boolean;
  least?: number; most?: number; smooth?: number | boolean;
  /** How many tiles one draw may paint: createAtlas's `most`. */
  tiles?: number;
}
export interface Minimap {
  readonly atlas: Atlas; readonly view: MapView; readonly cols: number; readonly rows: number; unit: number; up: "north" | "ahead";
  at(x: number, y?: number, turn?: number): boolean;
  draw(grid: MapGrid, x?: number, y?: number, options?: { marks?: readonly Mark[] | null; trails?: readonly Trail[] | null; names?: boolean; places?: readonly MapPlace[] | null; time?: number }): boolean;
  hit(cx: number, cy: number): number[] | null;
  zoom(by: number): Minimap;
}
export function createMinimap(map: MapParts | MapSource | Atlas, options: MinimapOptions): Minimap;
