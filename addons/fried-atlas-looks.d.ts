// Types for fried-atlas-looks.js, for consumers written in TypeScript.
import type { AtlasCell, MapLook, Sort } from "./fried-atlas.js";
type Colors = Partial<Record<Sort, number>>;
export function plain(options?: { look?: any; colors?: Colors }): MapLook;
export function streets(options?: { night?: boolean; colors?: Colors }): MapLook;
export function ink(options?: { paper?: number; ink?: number; colors?: Colors }): MapLook;
export function relief(options?: { every?: number; ramp?: readonly number[]; colors?: Colors }): MapLook;
export function radar(options?: { color?: number; ground?: number }): MapLook;
export function blocks(options?: { colors?: Colors }): MapLook;
export const MAP_LOOKS: Readonly<Record<"plain" | "streets" | "ink" | "relief" | "radar" | "blocks", (options?: any) => MapLook>>;
export function roadSign(c: AtlasCell, wide?: boolean): string;
export function edgeSign(c: AtlasCell): string;
export function mapSign(c: AtlasCell): string;
export function roundStep(high: number, parts?: number): number;
