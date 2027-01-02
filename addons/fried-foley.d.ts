// Types for fried-foley.js, for consumers written in TypeScript.
import type { Sound, SoundRecipe } from "./fried-sound.js";

/** Recipes for `createSound({ sounds: { ...FOLEY } })`. */
export const FOLEY: Readonly<Record<string, SoundRecipe>>;
/** Recipes for `boom`, beside those: `createSound({ sounds: { ...FOLEY, ...BOOMS } })`. */
export const BOOMS: Readonly<Record<string, SoundRecipe>>;
/** Recipes for `rush`, beside those: `createSound({ sounds: { ...FOLEY, ...BOOMS, ...GUSTS } })`. */
export const GUSTS: Readonly<Record<string, SoundRecipe>>;
/** Grounds by name, for `roll`: how hard (0..1) and how rough (0..1). */
export const GROUNDS: Readonly<Record<"grass" | "sand" | "snow" | "earth" | "wood" | "tiles" | "stone" | "gravel" | "metal" | "ice", { hard: number; rough: number }>>;
export interface FoleyRules { volume: number; heavy: number; fast: number; big: number; blast: number; near: number; travels: number; key: number; hush: number; deep: number; through: number; back: number; slow: number }
export const FOLEY_RULES: Readonly<FoleyRules>;
/** What happens, in the game's own measure. `wait`: seconds of the game's time until then. */
export interface FoleyBlow { weight?: number; speed?: number; wait?: number; volume?: number; x?: number; y?: number; pan?: number; dull?: number }
/** Something that rolls or slides, for as long as it does. */
export interface FoleyRoll {
  readonly speed: number; readonly sounding: boolean;
  /** Every frame; `speed: 0` when it lies still or is in the air. `slide` 0..1: how much of it slides. `dt`: seconds since the last one. */
  update(now?: { speed?: number; weight?: number; ground?: keyof typeof GROUNDS | { hard: number; rough: number }; slide?: number; volume?: number; x?: number; y?: number; pan?: number; dull?: number }, dt?: number): FoleyRoll;
  stop(): void;
}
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
  /** Into water, with drops after. `size` as the rule `big` measures it. */
  splash(o?: Omit<FoleyBlow, "weight"> & { size?: number }): boolean;
  /** Something blows up. `size` as the rule `blast` measures it; `far`: how far off, so later, quieter and duller; `wet` 0..1: how much of it is under water. Needs the `BOOMS`. */
  boom(o?: Omit<FoleyBlow, "weight" | "speed"> & { size?: number; far?: number; wet?: number }): boolean;
  /** The air that comes back after a blast: it swells for `long` seconds and falls shut. `past`: how many of those are over. Far off there's nothing of it. */
  rush(o?: Omit<FoleyBlow, "weight" | "speed"> & { size?: number; far?: number; long?: number; past?: number }): boolean;
  /** `step` 0, 1, 2 ... up a scale (for a multiplier that doubles: `Math.log2(times)`); `lost`: down again from there. */
  combo(o?: { step?: number; lost?: boolean; wait?: number; volume?: number }): boolean;
  roll(): FoleyRoll;
  /** All of it: hush, thud, slap by `wet`, a ring if `perfect`. `still`: real seconds the game holds still for it. */
  hit(o?: FoleyBlow & { wet?: number; perfect?: boolean; still?: number }): boolean;
}
export function createFoley(sound: Sound, opts?: Partial<FoleyRules>): Foley;
