// Types for fried-engine.js, for consumers written in TypeScript.
import type { Sound, SoundRecipe, VoiceSpec } from "./fried-sound.js";

/** A piece of pipe: metres long, millimetres wide, `wool` 0..1 in it. */
export interface PipePiece { long: number; wide: number; wool?: number }
/** What an engine sits in: metres, dB, Hz. `rings` are booms of your own. */
export interface EngineBody { long: number; wide: number; boom: number; muffle: number; from: number; rattle: number; rings: readonly { hz: number; loud: number; q?: number }[]; exhaust: number; behind: number; engine: number }
export const BODY: Readonly<EngineBody>;
/** Petrol that burns in the exhaust: how hot the pipe must be, how it warms and cools, how long the intake stays wet. */
export interface EngineAfterfire { lights: number; sure: number; cool: number; hot: number; warms: number; cools: number; wet: number; dries: number }
export const AFTERFIRE: Readonly<EngineAfterfire>;
/** What keeps the revs up once the foot is off: how much of it, and for how many seconds it stays and lets go. */
export interface EngineHang { much: number; hold: number; close: number }
export const HANG: Readonly<EngineHang>;
/** An engine as numbers. Millimetres for what is wide, metres for what is long, revs a minute. */
export interface EngineNumbers {
  cylinders: number; order: readonly number[] | null; gaps: readonly number[] | null;
  bore: number; stroke: number; squeeze: number; valves: number; opens: number; shuts: number;
  fuel: "petrol" | "diesel"; boost: number;
  idle: number; limit: number; cut: number;
  runners: readonly number[]; runner: number; banks: readonly (readonly number[])[] | null; second: number; exhaust: readonly PipePiece[]; intake: readonly PipePiece[];
  turbo: { high: number; loud: number; spool?: number } | null;
  wear: number; pops: number; crackle: number; afterfire: Partial<EngineAfterfire> | null; lively: number; weight: number; air: number; inertia: number | null; hang: Partial<EngineHang> | null; fan: { blades: number; ratio: number; loud: number } | null; whine: readonly { order: number; loud: number }[]; teeth: number;
  exhaustLoud: number; intakeLoud: number; blockLoud: number; rollLoud: readonly [number, number] | null; body: Partial<EngineBody> | null;
}
export const ENGINE: Readonly<EngineNumbers>;
export const ENGINES: Readonly<Record<"minibus" | "hatch" | "pickup" | "muscle" | "thumper", Readonly<Partial<EngineNumbers>>>>;
export const LIVELIER: typeof ENGINES;

/** `torque` in Nm, `power` in kW, `hot`: the gas in the exhaust, kelvin. */
export function enginePull(numbers: Partial<EngineNumbers>, revs: number, load?: number): { torque: number; power: number; hot: number };
export interface EngineLoop { samples: Float32Array; rate: number; freq: number; loud: number; power: number }
export function renderEngine(numbers: Partial<EngineNumbers>, at: { revs: number; load?: number; burning?: boolean; seed?: number }): EngineLoop;

/** What the engine does at this moment. */
export interface EngineState { revs: number; load?: number; burning?: boolean; starter?: boolean; /** 0..1: heard through its body. */ body?: number }
export type EnginePipeWhy = "pop" | "soon" | "pulls" | "cold" | "dry" | "cut" | "clean" | "rest" | "off" | "diesel";
export interface Engine {
  readonly numbers: EngineNumbers;
  readonly ready: boolean;
  readonly progress: number;
  readonly speeds: number[];
  work(ms?: number): number;
  voice(): VoiceSpec;
  mix(state: EngineState, into?: Record<string, number>): Record<string, number>;
  pops(state: EngineState, dt?: number): readonly { name: string; vol: number; pitch: number; wait: number }[];
  /** The exhaust as `pops` last left it: °C, petrol in it unburnt 0..1, and why it pops now or doesn't. */
  readonly pipe: { readonly heat: number; readonly fuel: number; readonly why: EnginePipeWhy };
  loudness(state: EngineState, even?: number): number;
}
export function createEngine(numbers?: Partial<EngineNumbers>, opts?: { seed?: number; steps?: number }): Engine;

/** What the revs do by themselves. `torque`: Nm at the crank; `hanging` 0..1. */
export interface TurningState { revs: number; load: number; burning: boolean; starter: boolean; torque: number; hanging: number }
export interface Turning {
  readonly inertia: number;
  revs: number;
  get hang(): EngineHang | null;
  set hang(v: Partial<EngineHang> | null);
  pull(revs: number, foot?: number): number;
  update(now: { foot?: number; /** what the wheels make of it, while the clutch is out */ revs?: number; burning?: boolean; starter?: boolean; drag?: number }, dt?: number): Readonly<TurningState>;
}
export function createRevs(numbers?: Partial<EngineNumbers>): Turning;

export const ENGINE_SOUNDS: Readonly<Record<"engineClick" | "engineCatch" | "engineCough" | "engineShudder", SoundRecipe>>;
export interface EngineRules { volume: number; even: number; work: number; foot: number; body: number; hunt: number; kick: number | null; pops: number; stutter: number }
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
