// Types for fried-sound.js, for consumers written in TypeScript.
import type { Elements } from "./fried-elements.js";

export type Wave = "sine" | "triangle" | "saw" | "square" | "noise";
/** One part of a sound that is played once (or of one with `loop`). */
export interface SoundPart { wave?: Wave; freq: number; to?: number; dur: number; at?: number; vol?: number; attack?: number; low?: boolean; flutter?: number; /** Seconds its flutter takes from one level to the next, eased. */ drift?: number }
export interface SoundRecipe { vol?: number; parts: readonly SoundPart[]; pitch?: readonly [number, number]; takes?: number; gap?: number; loop?: boolean }
/** Samples of your own, played once (or with `loop`, for `voice`): numbers -1..1, `[left, right]`, or what makes either, given which take. */
export interface SampleRecipe { samples: ArrayLike<number> | readonly [ArrayLike<number>, ArrayLike<number>] | ((take: number) => ArrayLike<number> | readonly [ArrayLike<number>, ArrayLike<number>]); rate?: number; vol?: number; pitch?: readonly [number, number]; takes?: number; gap?: number; loop?: boolean; /** The seconds that go round while it's held: see `long` of `play`. */ sustain?: readonly [number, number]; /** Seconds: how softly it's let go and taken up. */ soft?: number }
export const SOUNDS: Readonly<Record<"crackle" | "pop" | "roar" | "hiss" | "flare" | "snuff" | "drip" | "tap", SoundRecipe>>;
export interface Grain { rate?: number; hold?: number; bits?: number; frame?: number }
export function renderSound(sound: SoundRecipe | readonly SoundPart[], opts?: Grain & { seed?: number }): Float32Array;

export interface HearingRules { far: number; fade: number; through: number; bend: number; wide: number; levels: number }
export const HEARING_RULES: Readonly<HearingRules>;
export interface Hearing {
  readonly cols: number;
  readonly rows: number;
  readonly rules: HearingRules;
  readonly x: number;
  readonly y: number;
  moveTo(x: number, y: number): Hearing;
  setWalls(cells: ArrayLike<number> | null): Hearing;
  set(next: Partial<HearingRules>): Hearing;
  at(x: number, y: number): { gain: number; dull: number; pan: number };
  readonly field: { gain: Float32Array; dull: Float32Array };
}
export function createHearing(cols: number, rows: number, opts?: Partial<HearingRules> & { x?: number; y?: number }): Hearing;

/** One part of a voice that lasts: a tone, noise, or a sound that has `loop`. */
export interface VoicePart {
  wave?: Wave | readonly number[] | ((turn: number) => number) | { samples: Float32Array; rate?: number; freq?: number; /** how many turns it holds, each a little different: it hops between them */ turns?: number };
  /** Waits for `hit`. */
  once?: boolean;
  sound?: string;
  vol?: number; freq?: number; ratio?: number;
  cut?: number; filter?: "low" | "high" | "band"; q?: number;
  pulse?: { ratio?: number; rate?: number; depth?: number; shape?: (turn: number) => number };
}
/** What a voice can be heard through: `gain` in dB. */
export interface Shell { vol?: number; filters?: readonly { filter: "low" | "high" | "band" | "peak" | "shelf"; cut: number; q?: number; gain?: number }[] }
export interface VoiceSpec { ready?: boolean; shell?: Shell | null; freq?: number; vol?: number; cut?: number; drive?: number; ease?: number; parts: Record<string, VoicePart> }
export interface VoiceChange {
  volume?: number; freq?: number; pitch?: number; cut?: number; drive?: number; ease?: number; shell?: number;
  x?: number; y?: number; dull?: number; pan?: number;
  parts?: Record<string, { vol?: number; freq?: number; ratio?: number; cut?: number; q?: number; rate?: number; depth?: number }>;
}
export interface Voice { set(next?: VoiceChange): Voice; hit(name: string, opts?: { vol?: number; pitch?: number; wait?: number }): boolean; readonly sounding: boolean; stop(): void }

export interface SoundOptions extends Grain {
  sounds?: Record<string, SoundRecipe | SampleRecipe>;
  hearing?: Hearing | null;
  on?: boolean; volume?: number; voices?: number; least?: number; rest?: number; seed?: number;
  /** How much the device keeps in reserve; a number is seconds. */
  latency?: "interactive" | "balanced" | "playback" | number;
  context?: () => BaseAudioContext | null;
}
export interface Sound {
  on: boolean;
  readonly volume: number;
  readonly dull: number;
  /** The device's clock in seconds, 0 until there is one. */
  readonly time: number;
  /** A way in for sound of your own making, null until the first tap. */
  readonly out: AudioNode | null;
  readonly awake: boolean;
  readonly names: string[];
  readonly sounding: number;
  readonly level: number;
  hearing: Hearing | null;
  attach(target?: EventTarget): () => void;
  wake(): Sound;
  /** Works sounds out before they're wanted, a little at a time: all, or those named. */
  ready(names?: string | readonly string[]): Promise<void>;
  play(name: string, opts?: { /** The moment on `time`, to the sample; not with `wait`. */ at?: number; /** Seconds until it's let go. */ long?: number; /** A name for `cut`. */ group?: string; x?: number; y?: number; volume?: number; pitch?: number; wait?: number; dull?: number; pan?: number; /** A hush doesn't touch it, or only the rest of it (0..1). */ over?: boolean | number; /** Seconds of its beginning to leave out. */ from?: number; /** It begins at this pitch and slides to its own, in so many seconds. */ slide?: { pitch: number; over: number } }): boolean;
  /** All but what is played `over` goes quiet for a moment: seconds, and how deep (0..1). */
  hush(opts?: { wait?: number; at?: number; long?: number; deep?: number; back?: number }): Sound;
  /** Takes back what was planned from `at` on, and lets go of what sounds (unless `ringing` is false). */
  cut(opts?: { group?: string; at?: number; ringing?: boolean; soft?: number }): Sound;
  /** Keeps the device awake until what it returns is called. */
  keep(): () => void;
  voice(what: string | VoiceSpec, first?: VoiceChange): Voice;
  set(next?: { on?: boolean; volume?: number; /** 0..1: the top off all of it at once, as under water. */ dull?: number; /** 0..0.8: the part of the whole kept for `out`. */ aside?: number }): Sound;
  close(): void;
}
export function createSound(opts?: SoundOptions): Sound;

export interface ElementSoundRules { roar: number; crackles: number; crackle: number; pops: number; half: number; wick: number; hiss: number; snuff: number; flare: number }
export const ELEMENT_SOUNDS: Readonly<ElementSoundRules>;
export interface ElementSounds { readonly rules: ElementSoundRules; set(next: Partial<ElementSoundRules>): ElementSounds; update(dt?: number): ElementSounds; stop(): void }
export function soundElements(sound: Sound, world: Elements, opts?: Partial<ElementSoundRules> & { seed?: number }): ElementSounds;

/** How a wind sounds: how loud, by what speed, how high, how unsteady, and how soon it comes and goes. */
export interface WindRules { volume: number; full: number; rise: number; tone: number; gusts: number; flutter: number; swell: number; fade: number }
export const WIND: Readonly<WindRules>;
export interface Wind {
  readonly rules: WindRules;
  /** How fast it sounds now, 0..1. */
  readonly speed: number;
  readonly sounding: boolean;
  set(next: Partial<WindRules>): Wind;
  update(now?: { speed?: number; volume?: number; pan?: number; dull?: number; x?: number; y?: number }, dt?: number): Wind;
  stop(): void;
}
/** The wind past something fast: louder and fuller with the speed, and no higher. */
export function soundWind(sound: Sound, opts?: Partial<WindRules> & { seed?: number }): Wind;
