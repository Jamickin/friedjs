import type { Cell } from "./fried.js";

/** How far a preload has got. */
export interface PreloadProgress {
  loaded: number;
  failed: number;
  total: number;
}

export interface PreloadOptions {
  /** How many parts load at once (default 4). */
  concurrency?: number;
  /** How many more tries a failed part gets (default 1). */
  retries?: number;
  /** Called after each part loads or fails. */
  onProgress?: (progress: PreloadProgress) => void;
}

/** Loads every part now, a few at a time; `done` resolves once each has loaded or failed. */
export function preload<T = unknown>(
  loaders: Iterable<() => Promise<T>>,
  options?: PreloadOptions
): { progress: Cell<PreloadProgress>; done: Promise<(T | undefined)[]> };

/** 0 to 1, counting failed parts as finished; an empty list is 1. */
export function preloadFraction(progress: PreloadProgress | null | undefined): number;
