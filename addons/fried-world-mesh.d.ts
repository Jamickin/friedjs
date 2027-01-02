// Types for fried-world-mesh.js, for consumers written in TypeScript.
import type { Mesh } from "./fried-far.js";
import type { Piece, Thing, World } from "./fried-world.js";
export interface StuffLook { color?: number; ramp?: any; dashes?: { color?: number; ramp?: any; wide?: number; every?: number; long?: number }; edge?: { color?: number; ramp?: any; wide?: number }; /** of a deck: how thick it is, and its colour from below */ thick?: number; under?: number }
export interface PlacedMesh { mesh: Mesh; color: number; ramp?: any; emit?: any }
export interface Models {
  piece(piece: Piece, options?: { skip?: ((thing: Thing) => boolean) | null }): { key: string; meshes: PlacedMesh[]; x0: number; y0: number; x1: number; y1: number };
  /** The ground and the streets of a box alone: for afar. */
  plain(box: readonly number[], options?: { step?: number }): { meshes: PlacedMesh[]; x0: number; y0: number; x1: number; y1: number };
  thing(thing: Thing): PlacedMesh[];
  spot(x: number, y: number, up?: number): number[];
  hit(pos: readonly number[], way: readonly number[], far?: number): { x: number; y: number } | null;
}
export function createModels(world: World, options?: { stuff?: Record<string, StuffLook>; step?: number; lift?: number; over?: number; height?: ((x: number, y: number) => number) | null }): Models;
export function block(w: number, h: number, d?: number, at?: number): Mesh;
export function roof(w: number, h: number, d?: number, at?: number, hip?: number): Mesh;
export function cone(w: number, h: number, options?: { at?: number; sides?: number; top?: number }): Mesh;
