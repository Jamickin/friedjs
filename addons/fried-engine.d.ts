// Types for fried-engine.js, for consumers written in TypeScript.
import type { Sound, SoundRecipe, VoiceSpec } from "./fried-sound.js";

/** A piece of pipe: metres long, millimetres wide, `wool` 0..1 in it. */
export interface PipePiece { long: number; wide: number; wool?: number }
/** What an engine sits in: metres, dB, Hz. `rings` are booms of your own. */
export interface EngineBody { long: number; wide: number; boom: number; muffle: number; from: number; rattle: number; rings: readonly { hz: number; loud: number; q?: number }[] }
export const BODY: Readonly<EngineBody>;
/** An engine as numbers. Millimetres for what is wide, metres for what is long, revs a minute. */
export interface EngineNumbers {
  cylinders: number; order: readonly number[] | null; gaps: readonly number[] | null;
  bore: number; stroke: number; squeeze: number; valves: number; opens: number; shuts: number;
  fuel: "petrol" | "diesel"; boost: number;
  idle: number; limit: number; cut: number;
  runners: readonly number[]; runner: number; banks: readonly (readonly number[])[] | null; second: number; exhaust: readonly PipePiece[]; intake: readonly PipePiece[];
  turbo: { high: number; loud: number; spool?: number } | null;
  wear: number; pops: number; fan: { blades: number; ratio: number; loud: number } | null; whine: readonly { order: number; loud: number }[]; teeth: number;
  exhaustLoud: number; intakeLoud: number; blockLoud: number; rollLoud: readonly [number, number] | null; body: Partial<EngineBody> | null;
}
export const ENGINE: Readonly<EngineNumbers>;
export const ENGINES: Readonly<Record<"minibus" | "pickup" | "muscle" | "thumper", Readonly<Partial<EngineNumbers>>>>;

/** `torque` in Nm, `power` in kW, `hot`: the gas in the exhaust, kelvin. */
export function enginePull(numbers: Partial<EngineNumbers>, revs: number, load?: number): { torque: number; power: number; hot: number };
export interface EngineLoop { samples: Float32Array; rate: number; freq: number; loud: number; power: number }
export function renderEngine(numbers: Partial<EngineNumbers>, at: { revs: number; load?: number; burning?: boolean; seed?: number }): EngineLoop;

/** What the engine does at this moment. */
export interface EngineState { revs: number; load?: number; burning?: boolean; starter?: boolean; /** 0..1: heard through its body. */ body?: number }
export interface Engine {
  readonly numbers: EngineNumbers;
  readonly ready: boolean;
  readonly progress: number;
  readonly speeds: number[];
  work(ms?: number): number;
  voice(): VoiceSpec;
  mix(state: EngineState, into?: Record<string, number>): Record<string, number>;
  loudness(state: EngineState, even?: number): number;
}
export function createEngine(numbers?: Partial<EngineNumbers>, opts?: { seed?: number; steps?: number }): Engine;

export const ENGINE_SOUNDS: Readonly<Record<"engineClick" | "engineCatch" | "engineCough" | "engineShudder", SoundRecipe>>;
export interface EngineRules { volume: number; even: number; work: number; foot: number; body: number; hunt: number; stutter: number }
export const ENGINE_RULES: Readonly<EngineRules>;
export interface EngineSound {
  readonly ready: boolean;
  readonly progress: number;
  readonly rules: EngineRules;
  set(next: Partial<EngineRules>): EngineSound;
  update(now: EngineState & { volume?: number; pitch?: number; pan?: number; dull?: number; x?: number; y?: number }, dt?: number): EngineSound;
  stop(): void;
}
export function soundEngine(sound: Sound, engine: Engine, opts?: Partial<EngineRules>): EngineSound;
