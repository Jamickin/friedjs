// Types for fried-shutter.js, for consumers written in TypeScript. Every length is in CSS pixels.
export interface ShutterSettings {
  on?: boolean;
  /** Times how far the picture runs; 0 is none. */
  amount?: number;
  /** The picture has nothing in it in places (a sheet over another one). Only without ground. */
  alpha?: boolean;
  /** The picture's own background, 0xrrggbb; null: not known, and thin strokes go dim. */
  ground?: number | null;
  /** How much of their strength thin strokes keep when they are spread out: 1 as an eye sees them, 0 none of it. */
  bright?: number;
  /** How far to each side of the way through `at` the picture stays sharp. */
  clear?: number;
  /** From how far on it is all smear. */
  full?: number;
  /** 0..1: how much of the smear the clear part gets all the same. */
  middle?: number;
  /** [from, to]: no smear shorter than the first, all of it from the second on. */
  start?: readonly [number, number] | readonly number[];
  /** How many pixels to a CSS pixel it is worked out in. */
  fine?: number;
  /** How many moments at most lie over one another. */
  moments?: number;
}
export interface ShutterWay {
  /** How far the picture runs over the screen while the shutter is open. */
  dx?: number;
  dy?: number;
  /** [x, y]: the point the clear way goes through; the middle when left out. */
  at?: readonly [number, number] | readonly number[] | null;
  /** [x, y, wide, high] of what stays sharp wherever it is: words. */
  keep?: readonly (readonly number[])[];
}
export interface Shutter extends Required<ShutterSettings> {
  /** Whether there is a smear on the screen now. */
  readonly shown: boolean;
  set(settings: ShutterSettings): Shutter;
  /** Lays the smear of the picture as it is now over it; true when there is one. */
  draw(way?: ShutterWay): boolean;
}
export function createShutter(options: { canvas: HTMLCanvasElement; from: HTMLCanvasElement } & ShutterSettings): Shutter;
