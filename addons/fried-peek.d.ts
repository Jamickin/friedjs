// Types for fried-peek.js, for consumers written in TypeScript.
/** In CSS px from the menu's top left corner. */
export interface Kept { x: number; y: number; w: number; h: number }
export type What = Kept | Element | null | (() => Kept | Element | null);
export interface PeekOptions {
  /** How much of the menu is left to see: 0 (none) to 1. */
  least?: number;
  /** In how many steps it goes (4). Infinity: smoothly. */
  steps?: number | (() => number);
  /** Seconds that takes (0.16). */
  time?: number;
  /** Seconds that a tap or a key shows the scene for (0.9). */
  glance?: number;
  /** Px left round an element that stays (4). */
  pad?: number;
  /** One step instead of a few. null: what the device asks for. */
  reducedMotion?: boolean | (() => boolean) | null;
  /** Told how far it is gone, 0 to 1, for a menu that draws its own fading. */
  changed?: ((at: number) => void) | null;
  clock?: () => number;
  /** null: the menu calls `step` itself, in its own frame. */
  raf?: ((fn: (t: number) => void) => number) | null;
  caf?: (id: number) => void;
}
export interface Peek {
  readonly at: number;
  readonly on: boolean;
  hold(what?: What): void;
  let(): void;
  glance(what?: What): void;
  end(): void;
  /** An <input type="range">, and what stays to be read while it is moved. Returns what stops it. */
  watch(input: HTMLElement, what?: What): () => void;
  /** ms. Returns whether it goes on. */
  step(t?: number): boolean;
  destroy(): void;
}
export function createPeek(el: HTMLElement | null, options?: PeekOptions): Peek;
