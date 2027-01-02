// Types for fried-riff.js, for consumers written in TypeScript.
import type { Sound } from "./fried-sound.js";

/** `one`: it holds one note at a time, each until the next one or a `-`. */
export interface BandLayer {
  /** The name of a sound, or several by the note each was made at: `{ 0: "low", 12: "high" }`. */
  sound: string | Record<number, string>;
  vol?: number; pan?: number; one?: boolean;
  /** The sound of an `X`. */
  hard?: string;
  /** Seconds in which it gets to a note from the one before, and how much of the sound's beginning is left out then. With `one`. */
  slide?: number; from?: number;
  /** A drone: a sound with `loop` that goes on until its line says otherwise. */
  lasts?: boolean;
  /** How much louder and softer it gets (0..1), once in `turn` beats. */
  swell?: number; turn?: number;
  /** How much of it there is at the band's `heat`: [from, full] or [from, full, going, gone]. */
  heat?: readonly [number, number] | readonly [number, number, number, number];
}
export interface BandChange<L extends string = string, R extends string = string> { riff?: R; bpm?: number; volume?: number; /** How hard things are, 0..1, for layers with `heat`. */ heat?: number; /** How loud each is; 0 for not at all. */ layers?: Partial<Record<L, number>> }
export interface BandOptions<L extends string = string, R extends string = string> {
  layers: Record<L, BandLayer>;
  /** A line of steps for each layer that plays: `x` `X` a hit, `0`-`9` `a`-`w` a note, `-` lets go, `.` nothing new. */
  riffs: Record<R, Partial<Record<L, string>>>;
  bpm?: number; beats?: number; div?: number; volume?: number; heat?: number; ahead?: number; group?: string;
}
export interface Band<L extends string = string, R extends string = string> {
  readonly playing: boolean;
  /** So many have gone by, with the fraction; under 0 before the first note. */
  readonly step: number; readonly beat: number; readonly bar: number;
  /** Steps since the riff that is heard began. */
  readonly into: number;
  readonly riff: R; readonly bpm: number; readonly heat: number;
  /** The moment on `sound.time` at which the next one begins. */
  next(unit?: "step" | "beat" | "bar"): number;
  start(now?: BandChange<L, R> & { wait?: number }): Band<L, R>;
  set(change?: BandChange<L, R>, when?: "step" | "beat" | "bar"): Band<L, R>;
  stop(when?: "now" | "step" | "beat" | "bar", opts?: { ring?: boolean }): Band<L, R>;
  update(): Band<L, R>;
}
export function createBand<L extends string, R extends string>(sound: Sound, opts: BandOptions<L, R>): Band<L, R>;
