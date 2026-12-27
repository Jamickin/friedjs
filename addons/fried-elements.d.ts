// Types for fried-elements.js, for consumers written in TypeScript.
import type { Fire, FireDrawOptions, FireOptions } from "./fried-fire.js";
import type { Fluid, FluidDrawOptions, createFluid } from "./fried-fluid.js";

export interface ElementRules {
  burn: number; spread: number; ragged: number; soak: number; damp: number; dry: number; boil: number;
  flame: number; reach: number; lift: number; bright: number; lamps: number; shadows: number; glow: number; flicker: number; hold: number;
  /** 0xRRGGBB */
  color: number;
}
export const ELEMENT_RULES: Readonly<ElementRules>;
export type ElementField = "wet" | "fuel" | "burn" | "ash" | "wall";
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
  paint(field: ElementField, x0: number, y0: number, x1?: number, y1?: number, opts?: { radius?: number; to?: number }): Elements;
  pour(x0: number, y0: number, x1?: number, y1?: number, opts?: { dt?: number; radius?: number; amount?: number }): Elements;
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
