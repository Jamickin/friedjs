/** What the edge can say: the part still coming, how far it has got, and whether it's held up. */
export interface RaiseState {
  part: string | null;
  percent: number;
  stalled: boolean;
}

export interface RaiseOptions {
  /** What the page is made of, in the order it comes, each with its size (bytes, or a fair share). */
  parts?: Record<string, number>;
  /** How tall a row is, in px (8). */
  row?: number;
  edge?: "characters" | "line" | "none";
  say?: ((state: RaiseState) => string) | null;
  /** Says nothing before this many ms (700). */
  quiet?: number;
  /** Held up once nothing has come for this many ms (2500). */
  stall?: number;
}

export interface Raise {
  /** `n` more of a part is here. */
  got(name: string, n: number, bytes?: Uint8Array): void;
  /** This share of a part (0 to 1) is here. */
  reach(name: string, share: number): void;
  full(name: string): void;
  /** Fetches a file, counting its bytes as part of `name`. */
  read(url: string, name: string, init?: RequestInit): Promise<void>;
  /** The real page is under the drawing: hands over, at once or row by row from the top. */
  over(done: () => void, options?: { cover?: HTMLElement | null; steps?: number }): void;
  at(): { fraction: number; part: string | null; laid: number; stalled: boolean; since: number };
}

/** A loading screen that is the page itself, built from the top down as the page really arrives. */
export function raise(drawing: HTMLElement, options?: RaiseOptions): Raise;
