// Types for fried-rings.js, for consumers written in TypeScript.
import type { MeshCamera, MeshModel } from "./fried-mesh.js";
export interface RingLook { color: number; dashes: number; share: number; thin: number; turns: number; dark: boolean; grows: number; closes: boolean }
export const RINGS: Readonly<Record<"select" | "target" | "better" | "reach", Readonly<RingLook>>>;
export interface RingOptions { height?: ((x: number, z: number) => number) | null; lift?: number; kinds?: { [kind: string]: Partial<RingLook> }; smooth?: { steps(time: number, rate: number): number } | null; calm?: boolean; ramp?: string; id?: number }
export interface Rings {
  on: boolean; smooth: { steps(time: number, rate: number): number } | null; calm: boolean;
  readonly count: number;
  put(id: any, x: number, y: number, z: number, r: number, kind?: string, color?: number | null): void;
  draw(camera: MeshCamera, view: { cols: number; rows: number; aspect?: number }, time?: number): MeshModel[];
}
export function createRings(options?: RingOptions): Rings;
