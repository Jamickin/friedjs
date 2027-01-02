// Types for fried-instruments.js, for consumers written in TypeScript.
import type { SampleRecipe } from "./fried-sound.js";
import type { BandLayer } from "./fried-riff.js";

/** What an instrument is: sounds for `createSound`, layers for `createBand`. */
export interface Instrument<L extends string = string> { sounds: Record<string, SampleRecipe>; layers: Record<L, BandLayer> }
/** `bits` and `hold`: the grain of an old console (5 and 2, say); smooth without. `vol`, `pan`: where it stands. */
export interface InstrumentOptions { vol?: number; pan?: number; bits?: number; hold?: number }
/** `name`: of its layer, for two of a kind. `up`: so many half tones higher, -24 to 24. */
export interface TunedOptions<N extends string> extends InstrumentOptions { name?: N; up?: number }

/** Three layers: the tune, the strings that sound on, and the bridge that buzzes. `swell`, `turn`: the wheel, 0..1 and beats a turn. */
export function hurdyGurdy<N extends string = "gurdy", D extends string = "drone", B extends string = "buzz">(opts?: TunedOptions<N> & { drone?: D; buzz?: B; slide?: number; swell?: number; turn?: number }): Instrument<N | D | B>;
export function fiddle<N extends string = "fiddle">(opts?: TunedOptions<N> & { slide?: number }): Instrument<N>;
export function fife<N extends string = "fife">(opts?: TunedOptions<N>): Instrument<N>;
/** What a trumpet with no valves has in D, as the steps of a line. */
export const TRUMPET_NOTES: string;
export function naturalTrumpet<N extends string = "trumpet">(opts?: TunedOptions<N>): Instrument<N>;
/** Two layers: single notes, and all its strings. `chord`: which those sound, in half tones over D. */
export function spanishGuitar<N extends string = "guitar", S extends string = "strum">(opts?: TunedOptions<N> & { strum?: S; chord?: readonly number[] }): Instrument<N | S>;
/** Two layers: strokes, and a roll that lasts until its line says `-`. */
export function ropeDrum<N extends string = "drum", R extends string = "roll">(opts?: InstrumentOptions & { name?: N; roll?: R }): Instrument<N | R>;
export function footStamps<N extends string = "stamp">(opts?: InstrumentOptions & { name?: N }): Instrument<N>;

type LayersOf<P> = P extends Instrument<infer L> ? L : never;
/** Instruments as one band. Two that go by the same name are an error. */
export function together<P extends readonly Instrument<any>[]>(...players: P): Instrument<LayersOf<P[number]>>;
