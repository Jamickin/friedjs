// Types for fried-zones.js, for consumers written in TypeScript.
import type { World, ZoneData } from "./fried-world.js";
export interface ZoneEvent { type: "in" | "come" | "gone" | "out"; zone: ZoneData; kind?: string; id?: string; x?: number; y?: number; up?: number; [yours: string]: any }
export interface Zones {
  step(dt: number, at: { x: number; y?: number; up?: number }): ZoneEvent[];
  jump(x: number, y?: number, up?: number): void;
  run(n?: number): void;
  done(id: string): boolean;
  add(zone: ZoneData): void;
  drop(id: string): void;
  zones(inside?: boolean): ZoneData[];
  inside(id: string): boolean;
  save(): any;
  load(data: any): void;
}
export function createZones(source: World | readonly ZoneData[], options?: { seed?: number; form?: string; facts?: Set<string>; odds?: ((zone: ZoneData, tries: number) => number | undefined) | null; reach?: number; line?: (id: string) => any }): Zones;
