// Types for fried-elements.js, for consumers written in TypeScript.
import type { Fire, FireDrawOptions, FireOptions } from "./fried-fire.js";
import type { Smooth } from "./fried-smooth.js";
import type { Fluid, FluidDrawOptions, createFluid } from "./fried-fluid.js";

export interface ElementRules {
  burn: number; spread: number; ragged: number; soak: number; damp: number; dry: number; boil: number;
  flame: number; reach: number; lift: number; bright: number; lamps: number; shadows: number; glow: number; flicker: number; hold: number;
  /** 0xRRGGBB */
  color: number;
}
export const ELEMENT_RULES: Readonly<ElementRules>;
export type ElementField = "wet" | "fuel" | "burn" | "ash" | "wall" | "hot" | "firebreak" | "dam";
export const ELEMENT_FIELDS: readonly ElementField[];
export interface Wick { id: number; x: number; y: number; tall: number; power: number; reach: number; color: number; lit: boolean }
/** A lamp as fried-light's `relight` and `point` take it. */
export interface ElementLamp { id?: string | number; x: number; y: number; h?: number; radius?: number; color?: number | readonly number[]; power?: number; shadows?: boolean }
export interface ElementOptions extends Partial<ElementRules> {
  rate?: number;
  seed?: number;
  water?: false | Parameters<typeof createFluid>[2];
  fire?: FireOptions;
  lighting?: false;
  /** Flames, water, light and ground drawn between the steps, which stay the same. Left out: 8-bit. */
  smooth?: Smooth | null;
}
export interface Elements {
  readonly cols: number;
  readonly rows: number;
  readonly n: number;
  readonly wet: Float32Array;
  readonly fuel: Float32Array;
  readonly burn: Float32Array;
  readonly ash: Float32Array;
  /** How high a wall stands, in rows; 0 for none. */
  readonly wall: Float32Array;
  /** How near each is to catching: cools by itself, lights at 1. */
  readonly hot: Float32Array;
  /** Over 0: stops flames, lets water by. */
  readonly firebreak: Float32Array;
  /** Over 0: stops water, lets flames by. */
  readonly dam: Float32Array;
  readonly water: Fluid | null;
  readonly fire: Fire;
  /** What fried-light's `createLighting` returns, or null. */
  readonly lighting: any;
  readonly rules: ElementRules;
  readonly ticks: number;
  readonly burning: number;
  readonly calm: boolean;
  readonly happened: { caught: number[]; doused: number[]; burnt: number[]; lit: number[]; out: number[] };
  readonly wicks: Wick[];
  set(next: Partial<ElementRules>): Elements;
  step(dt?: number): Elements;
  update(time: number): number;
  /** Whether the last `update` made another picture. */
  readonly moved: boolean;
  /** With `step` and `smooth`: how far on from before the last step (0) to now (1) all of it is drawn. */
  between(part: number): Elements;
  /** The ground as it is in the picture now, to draw it by; the fields themselves at 8-bit. */
  readonly seen: { readonly wet: Float32Array; readonly burn: Float32Array; readonly ash: Float32Array };
  paint(field: ElementField, x0: number, y0: number, x1?: number, y1?: number, opts?: { radius?: number; to?: number }): Elements;
  pour(x0: number, y0: number, x1?: number, y1?: number, opts?: { dt?: number; radius?: number; amount?: number }): Elements;
  /** Takes the share `amount` of the water along a stroke, and of the wet it left. */
  wipe(x0: number, y0: number, x1?: number, y1?: number, opts?: { radius?: number; amount?: number }): Elements;
  /** Something hot there for `dt` seconds: what burns within `radius` rows of its rim warms, dries and catches. */
  warm(x: number, y: number, opts?: {
    radius?: number; power?: number; size?: number; dt?: number;
    /** A field of your own that stops this warmth, and no flame, where it is over 0. */
    stop?: ArrayLike<number> | null;
    /** By distance alone, whatever `ragged` says (false). */
    even?: boolean;
  }): Elements;
  ignite(x: number, y: number, radius?: number): number;
  addWick(wick: { x: number; y: number } & Partial<Omit<Wick, "id">>): number;
  setWick(id: number, next: Partial<Omit<Wick, "id">>): Elements;
  removeWick(id: number): Elements;
  lights(): ElementLamp[];
  relight(opts?: { ambient?: number | readonly number[]; lights?: readonly ElementLamp[]; fields?: readonly any[] }): any;
  draw(grid: any, opts: { water: readonly number[] | FluidDrawOptions; fire: readonly number[] | FireDrawOptions; least?: number }): Elements;
  clear(): Elements;
}
export function createElements(cols: number, rows: number, opts?: ElementOptions): Elements;
