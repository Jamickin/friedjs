// Types for fried-sea-mesh.js, for consumers written in TypeScript.
import type { MeshCamera, MeshModel } from "./fried-mesh.js";
/** What it needs of a sea: fried-sea's createSea gives it. */
export interface SeaToDraw { time: number; readonly tide: number; readonly most: number; readonly high: number; readonly white: number; readonly version: number; readonly waves: readonly { long: number }[]; line(...row: any[]): any; readonly coast?: unknown; deep?(x: number, z: number): number }
/** What else is said here (`reflect`, `ripple`, `ramp`, `shadow`) is handed on to its models. */
export interface SeaMeshOptions extends Partial<Omit<MeshModel, "mesh" | "color" | "maps" | "rest">> {
  /** From the troughs to the crests. */
  colors?: readonly number[];
  /** null: no foam. */
  foam?: number | null;
  /** How many characters wide each piece is; null: 6, and more in a wide picture. */
  grain?: number | null;
  /** Metres: no corners closer together than this (0.4). */
  near?: number;
  /** Metres: up to where there are waves at most (4000). */
  far?: number;
  /** Metres from the first colour to the last. */
  span?: number | null;
  /** How much steeper than they are the waves take the light (2). */
  relief?: number;
  /** How it looks over the ground, from the waterline out. */
  shallows?: readonly number[];
  /** From how many metres on no ground shows (12). */
  clear?: number;
  /** How far it goes on under the land, metres of height (0.5); 0 ends it at the waterline. */
  under?: number;
  /** Dark patches: createGusts() of fried-sea, or whatever says 0 to 1 of a spot. */
  gusts?: { at(x: number, z: number, time?: number): number; share?: number } | null;
  /** How much darker they are (0.22). */
  dark?: number;
  /** true where no water is to be drawn. */
  skip?: ((x: number, z: number) => boolean) | null;
}
export interface SeaMesh {
  readonly meshes: MeshModel[];
  readonly triangles: number;
  skip: ((x: number, z: number) => boolean) | null; span: number | null; relief: number; grain: number | null; near: number; far: number;
  /** false: nothing has changed since the last time. */
  draw(camera: MeshCamera, view?: { cols?: number; rows?: number; aspect?: number; time?: number }): boolean;
}
export function createSeaMesh(sea: SeaToDraw, options?: SeaMeshOptions): SeaMesh;
