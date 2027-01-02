// Types for fried-raise.js: a loading screen that is the page itself.
/** What the edge can say: the part still coming, how far it has got, and whether it's held up. */
export interface RaiseState {
  part: string | null;
  percent: number;
  stalled: boolean;
}

export interface RaiseOptions {
  /** What the page is made of, in the order it comes, each with its size (bytes, or a fair share). */
  parts?: Record<string, number>;
  /** The files are on the device already: `shares` counts in place of `parts` (false). */
  kept?: boolean;
  /** How much of the wait each part is when `kept`, in the order they come. A part left out counts for nothing. */
  shares?: Record<string, number> | null;
  /** How tall a row of the edge is, in px (8). */
  row?: number;
  /** How far it moves at a time, in px (half a row). */
  step?: number;
  /** How long it takes to catch up with what has come, in ms (360). */
  follow?: number;
  edge?: "characters" | "line" | "none";
  say?: ((state: RaiseState) => string) | null;
  /** Says nothing before this many ms (700). */
  quiet?: number;
  /** Held up once nothing has come for this many ms (2500). */
  stall?: number;
}

/** Takes `cover` off the page in its own way, then calls `done`. False: not this time, and nothing was done. */
export type Takeover = (cover: HTMLElement, done: () => void) => boolean;

export interface Raise {
  /** `n` more of a part is here. */
  got(name: string, n: number, bytes?: Uint8Array): void;
  /** This share of a part (0 to 1) is here. */
  reach(name: string, share: number): void;
  full(name: string): void;
  /** Fetches a file, counting its bytes as part of `name`. */
  read(url: string, name: string, init?: RequestInit): Promise<void>;
  /** A part that is work: lets the browser show how far it has got, does the work, then counts it. */
  work<T>(name: string, make: () => T | Promise<T>): Promise<T>;
  /** The real page is under the drawing: hands over, the way of `by`, or at once, or from the top down in `ms`. */
  over(done: () => void, options?: { by?: Takeover | null; cover?: HTMLElement | null; ms?: number }): void;
  at(): { fraction: number; part: string | null; laid: number; stalled: boolean; since: number };
}

/** A loading screen that is the page itself, built from the top down as the page really arrives. */
export function raise(drawing: HTMLElement, options?: RaiseOptions): Raise;
