// Types for fried-wash.js: a wave that washes something off the page.
import type { Smooth } from "./fried-smooth.js";

/** What the wave wears. */
export interface WashLook {
  /** Behind the characters. */
  paper: number;
  /** Four shades of swell, then its waves up to the foam: seven in all. */
  sea: readonly number[];
  /** The ink poured in it, from its deep edge to its bright heart; its two brightest but one are the foam. */
  ink: readonly number[];
  /** 0..1, how far the ink shines. */
  glow: number;
  /** 0..1, how much the waves stand out. */
  relief: number;
}
export const WASH_LOOK: Readonly<WashLook>;

export interface WaveGrid { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array }
export interface WaveOptions extends Partial<WashLook> {
  /** Where it comes from, in rows (a character is half as wide as it is tall). */
  from?: { x: number; y: number };
  pictures?: number;
  /** The share of its time at which it has reached the farthest corner. */
  arrives?: number;
  /** The share of its time at which its back sets off. */
  leaves?: number;
  /** fried-smooth's setting. Left out: 8-bit. */
  smooth?: Smooth | null;
}
export interface Wave {
  readonly cols: number;
  readonly rows: number;
  readonly pictures: number;
  /** How far out its edges are in picture `i`, in rows: `front` is Infinity once it covers all, `back` below 0 until it sets off. The same object each time. */
  edges(i: number): { front: number; back: number };
  /** The water of picture `i`: once for each, in order. */
  step(i: number): Wave;
  draw<G extends WaveGrid>(grid: G, i?: number): G;
}
/** The wave without a page: numbers and a grid. */
export function createWave(cols: number, rows: number, options?: WaveOptions): Wave;

export interface WashOptions extends Partial<WashLook> {
  /** How long it takes (416). */
  ms?: number;
  /** How long each picture stands, in ms (32). */
  hold?: number;
  arrives?: number;
  leaves?: number;
  /** Where it comes from, as shares of the cover's width and height (the middle of its head). */
  from?: { x: number; y: number };
  /** How wide a character is, in px (6). */
  cell?: number;
  /** Characters at most; on a big screen they grow instead (12,000). */
  most?: number;
  /** fried-smooth's setting. Left out: 8-bit. */
  smooth?: Smooth | null;
  /** No wave now: a game's own setting for less motion. */
  still?: boolean | (() => boolean);
  font?: string;
}
export interface Wash {
  /** Draws one where nobody sees it, so that the real one is quick from its first picture. For this cover, or one as big as the window. */
  ready(cover?: HTMLElement | null): void;
  /** Washes the cover off the page, then calls `done`. False: no wave now, and nothing was done. */
  over(cover: HTMLElement, done: () => void): boolean;
  /** Ends it at once, wherever it has got to. */
  end(): void;
  readonly running: boolean;
  /** How the last one went: pictures drawn of how many, how long it took and its slowest picture, in ms. */
  readonly last: { pictures: number; of: number; ms: number; slowest: number } | null;
}
export function createWash(options?: WashOptions): Wash;
