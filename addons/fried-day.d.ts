// Types for fried-day.js, for consumers written in TypeScript.
import type { Slider } from "./fried-panel.js";
/** Where a slider has a word to press: dawn (6), noon (12), dusk (18.75), night (22). */
export const DAY: readonly (readonly [number, string])[];
/** Any number as an hour of the day: 25 is 1. */
export function hourOf(h: number): number;
/** "18:45". */
export function clockOf(h: number): string;
export function partOfDay(h: number): "night" | "dawn" | "morning" | "noon" | "afternoon" | "dusk";
/** 0xRRGGBB. */
export function dayColor(h: number): number;
/** The slider for it, as fried-panel takes one, or for a menu of your own. */
export function dayControl(own: { get(): number; set(hour: number): void } & Partial<Omit<Slider, "get" | "set">>): Slider & { step: number; say(h: number): string; stops: readonly (readonly [number, string])[]; tint(h: number): number };
export interface Day {
  /** What is chosen, 0 to 24. */
  hour: number;
  /** What to draw. */
  readonly seen: number;
  /** Seconds of the player's time. Returns whether there is another hour to draw. */
  update(dt: number): boolean;
  /** Drawn as chosen, at once. */
  settle(): void;
}
/** smooth: fried-smooth's setting, or anything with a `value`: 0 jumps, above it the hour drawn glides after the one chosen. time: seconds that two hours take (0.4); a way of twelve goes in 1.1. */
export function createDay(options?: { hour?: number; smooth?: { value: number; pictures?: number } | null; time?: number; reducedMotion?: boolean | (() => boolean) | null }): Day;
