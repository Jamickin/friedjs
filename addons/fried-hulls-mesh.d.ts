// Types for fried-hulls-mesh.js, for consumers written in TypeScript.
import type { Hulls } from "./fried-hulls.js";
import type { MeshModel } from "./fried-mesh.js";
export interface HullMeshOptions {
  /** By stuff, 0xRRGGBB. */
  colors?: Record<string, number>;
  /** A part's colour; null or nothing for what it is anyway. */
  paint?: ((part: number, hulls: Hulls) => number | null | undefined) | null;
  /** The colour of ropes, null for not drawn. */
  ropes?: number | null;
  /** How thick a rope is drawn, m. */
  thick?: number;
  id?: number | string;
  /** Handed on to its models: `ramp`, `shadow`, `reflect`. */
  [own: string]: any;
}
export interface HullMesh {
  /** For a scene's `meshes`: the same list every time. */
  readonly meshes: MeshModel[];
  readonly triangles: number;
  /** How thick ropes are drawn, m: it can be set before each picture. */
  thick: number;
  /** `alpha`: how far from the step before the last to the last one. `only`: false leaves a body out. */
  draw(alpha?: number, only?: ((body: number) => boolean) | null): HullMesh;
  /** Asks for every colour again. */
  repaint(): HullMesh;
}
export function createHullMesh(hulls: Hulls, options?: HullMeshOptions): HullMesh;
