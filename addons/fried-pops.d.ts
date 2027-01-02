// Types for fried-pops.js, for consumers written in TypeScript.
import type { Board, BoardPiece } from "./fried-board.js";
export type PopWay = "still" | "hop" | "burst" | "ring" | "splash" | "rise" | "fall";
export interface PopLook {
  /** 1 to 7: the same at any zoom. */
  size: number;
  /** In the game's own measure: bigger from nearer by. Over 0 it goes before `size`. */
  tall: number;
  /** 0xRRGGBB */
  color: number;
  /** Seconds. */
  long: number;
  way: PopWay;
  /** The same word again close by: counted up (true), left out ("once"), or another one (false). */
  gather: boolean | "once";
}
export const POP: Readonly<PopLook>;
export const POP_WAYS: readonly PopWay[];
export interface Pops extends BoardPiece {
  on: boolean;
  words: { [word: string]: Partial<PopLook> };
  readonly count: number;
  add(text: string, x: number, y: number, z?: number | null, how?: Partial<PopLook> | null, time?: number): boolean;
  clear(): void;
}
export function createPops(board: Board, options?: { words?: { [word: string]: Partial<PopLook> }; most?: number; near?: number; within?: number }): Pops;
export interface TrailLook { stretch?: string; size?: number; tall?: number; color?: number; /** Seconds that it hangs there at the end. */ long?: number }
export interface Trails extends BoardPiece {
  on: boolean;
  readonly count: number;
  start(text: string, x: number, y: number, z: number | null, how?: TrailLook | null, time?: number): number;
  to(id: number, x: number, y: number, z: number | null): void;
  end(id: number, time?: number): void;
  clear(): void;
}
export function createTrails(board: Board, options?: { most?: number; letters?: number; long?: number }): Trails;
