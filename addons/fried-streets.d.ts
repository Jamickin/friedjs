// Types for fried-streets.js, for consumers written in TypeScript.
import type { World } from "./fried-world.js";
import type { LineLike } from "./fried-shape.js";
export interface Street extends LineLike { id: string; kind?: string; name?: string; oneWay?: boolean; level?: number; closed?: boolean; path?: boolean; [yours: string]: any }
/** end: the street begins ("first") or stops ("last") here; null: it goes through. ux, uy: the way it goes here. */
export interface Arm { line: Street; s: number; end: "first" | "last" | null; ux: number; uy: number }
/** ways: how many lead away from here. */
export interface Join { id: string; x: number; y: number; ways: number; arms: Arm[] }
export interface Net {
  joins: Join[];
  of(line: string): { join: Join; s: number }[];
  next(line: string, s: number, way?: number): { join: Join; s: number; far: number } | null;
  cross(line: string, s: number): { name: string; line: Street; join: Join; far: number } | null;
  ends(): { line: Street; end: "first" | "last"; x: number; y: number; ux: number; uy: number }[];
  spot(line: string, s: number, options?: { side?: "left" | "right" | "middle"; off?: number; of?: "kerb" | "verge" }): { x: number; y: number; turn: number; ux: number; uy: number; s: number } | null;
  nearest(line: string, x: number, y: number): { s: number; d: number; left: boolean; x: number; y: number; ux: number; uy: number } | null;
}
export function createNet(source: World | readonly Street[], options?: { within?: number; kinds?: string | readonly string[] | null }): Net;
