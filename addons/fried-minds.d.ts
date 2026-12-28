// Types for fried-minds.js, for consumers written in TypeScript.
/** A number from 0 up to 1, the same for the same three. */
export function dice(seed: number, id: number, k?: number): number;
/** [from, to], and a third number above 1 to have most of them near `from`. */
export type TraitRange = readonly number[];
export interface Minds {
  readonly max: number;
  readonly seed: number;
  /** 1 where there is one, by slot. */
  readonly on: Uint8Array;
  /** One list for each trait, by slot. */
  readonly traits: Record<string, Float64Array>;
  add(id: number, time?: number, own?: Record<string, number> | null): number;
  remove(id: number): void;
  due(id: number, time: number): boolean;
  again(id: number, time: number, seconds: number): void;
  since(id: number, time: number): number;
  roll(id: number): number;
}
export function createMinds(options?: { seed?: number; max?: number; traits?: Record<string, TraitRange> }): Minds;
