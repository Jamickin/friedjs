// Types for fried-atlas-tilt.js, for consumers written in TypeScript.
import type { Atlas, MapGrid, MapPlace, MapView, Mark, Trail } from "./fried-atlas.js";
export interface TiltOptions { x?: number; y?: number; tilt?: number; lift?: number; light?: number; edge?: number; marks?: readonly Mark[] | null; trails?: readonly Trail[] | null; names?: boolean; places?: readonly MapPlace[] | null; time?: number; most?: number }
export interface TiltedMap { readonly land: any; readonly left: number; at(cx: number, cy: number): number[] | null; to(x: number, y: number): number[] }
export function drawTilted(grid: MapGrid, atlas: Atlas, view: MapView, options?: TiltOptions): TiltedMap;
