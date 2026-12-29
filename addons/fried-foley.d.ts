// Types for fried-foley.js, for consumers written in TypeScript.
import type { Sound, SoundRecipe } from "./fried-sound.js";

/** Recipes for `createSound({ sounds: { ...FOLEY } })`. */
export const FOLEY: Readonly<Record<string, SoundRecipe>>;
export interface FoleyRules { volume: number; heavy: number; fast: number; hush: number; deep: number; back: number; slow: number }
export const FOLEY_RULES: Readonly<FoleyRules>;
/** What happens, in the game's own measure. `wait`: seconds of the game's time until then. */
export interface FoleyBlow { weight?: number; speed?: number; wait?: number; volume?: number; x?: number; y?: number; pan?: number; dull?: number }
export interface Foley {
  readonly rules: FoleyRules;
  /** How fast the game's time goes: 1 as ever, 0.3 slow, 0 it holds still. */
  time: number;
  set(next: Partial<FoleyRules>): Foley;
  thud(o?: FoleyBlow): boolean;
  slap(o?: FoleyBlow & { wet?: number }): boolean;
  ring(o?: FoleyBlow): boolean;
  swing(o?: FoleyBlow): boolean;
  /** Seconds of the game's time from the start of a swing's sound until it passes. */
  lead(o?: { weight?: number; speed?: number }): number;
  hush(o?: { wait?: number; long?: number; deep?: number; still?: number }): Foley;
  /** All of it: hush, thud, slap by `wet`, a ring if `perfect`. `still`: real seconds the game holds still for it. */
  hit(o?: FoleyBlow & { wet?: number; perfect?: boolean; still?: number }): boolean;
}
export function createFoley(sound: Sound, opts?: Partial<FoleyRules>): Foley;
