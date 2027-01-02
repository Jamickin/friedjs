// Types for fried-loop.js, for consumers written in TypeScript.
/** What a blow does to the game's time. Lengths are in seconds of the clock on the wall (at `loop.speed` 1). */
export interface Impact {
  /** How long it stands still. */
  still?: number;
  /** How fast it goes after that, 0 to 1 (1). */
  slow?: number;
  /** How long it goes at `slow`. */
  hold?: number;
  /** How long it takes from `slow` to full speed. */
  back?: number;
  /** In how many jumps it comes back; 0 is smoothly. */
  steps?: number;
}
/** Three to start from, to copy and change. */
export const IMPACTS: Readonly<Record<"light" | "heavy" | "perfect", Readonly<Impact>>>;
export interface LoopStats { fps: number; frameMs: number; updateMs: number; renderMs: number; steps: number; /** Seconds left out after stalls. */ dropped: number }
export interface LoopOptions {
  update?: ((dt: number, time: number) => void) | null;
  render?: ((alpha: number, frameDt: number) => void) | null;
  /** Seconds one update covers (1 / 60). */
  step?: number;
  maxSteps?: number;
  /** true: no impacts, false: always. Left out: as the device asks. */
  reducedMotion?: boolean | null;
  raf?: ((fn: (ms: number) => void) => number) | null;
  caf?: ((id: number) => void) | null;
  now?: (() => number) | null;
  doc?: any;
}
export interface Loop {
  /** Seconds of the game's time that updates have covered. */
  time: number;
  frame: number;
  step: number;
  /** How fast the game's time goes: 0 stands still, 1 is as ever. */
  speed: number;
  reducedMotion: boolean | null;
  readonly stats: LoopStats;
  readonly running: boolean;
  /** The game's time in this picture, between two updates as well: for sparks, flames and colours. */
  readonly now: number;
  /** How fast it goes just now, `speed` and a blow together: 0 while it stands still. */
  readonly pace: number;
  start(): Loop;
  stop(): Loop;
  /** One frame by hand, given the clock's reading in ms. Returns how many updates it took. */
  tick(ms: number): number;
  /** So many updates at the next frame, whatever the speed. */
  once(n?: number): Loop;
  /** A blow: time stands still, goes on slowly and comes back. Returns whether it took hold. `null` ends the one that runs. */
  impact(what?: Impact | null): boolean;
}
export function createLoop(options?: LoopOptions): Loop;
