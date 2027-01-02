// Types for fried-fire.js, for consumers written in TypeScript.
import type { Smooth } from "./fried-smooth.js";

export interface FireGrid {
  cols: number;
  rows: number;
  set(x: number, y: number, ch: string | number, fg: number, bg?: number): void;
}
export interface FireSource { x: number; y: number; width: number; power?: number }
export interface FireOptions {
  sources?: readonly FireSource[];
  height?: number;
  rate?: number;
  turbulence?: number;
  wind?: number;
  flicker?: number;
  seed?: number;
  warm?: number;
  /** Drawn between its steps, which stay the same. Left out: 8-bit. */
  smooth?: Smooth | null;
}
export interface FireDrawOptions {
  colors: readonly number[];
  glyphs?: readonly (readonly string[])[];
  min?: number;
  max?: number;
  edges?: boolean;
  x?: number;
  y?: number;
  bg?: number;
  /** What lies behind the characters, deep to bright by heat, like `colors`; null leaves the paper as it is (or `bg`). */
  backs?: readonly (number | null)[] | null;
}
export interface Fire {
  readonly cols: number;
  readonly rows: number;
  readonly ticks: number;
  readonly sources: Required<FireSource>[];
  setSources(sources: readonly FireSource[]): Fire;
  /** Fuel anywhere: one number a cell, read again at every step; null for none. */
  setBed(cells: Float32Array | readonly number[] | null): Fire;
  /** A wind of its own for each cell, columns a row, added to `wind`; read again at every step; null for none. */
  setWind(cells: Float32Array | readonly number[] | null): Fire;
  set(opts: { height?: number; rate?: number; turbulence?: number; wind?: number; flicker?: number; smooth?: Smooth | null }): Fire;
  tick(n?: number): Fire;
  update(time: number): number;
  /** Whether the last `update` made another picture. */
  readonly moved: boolean;
  /** With `tick` and `smooth`: how far on from before the last `tick` (0) to now (1) it is drawn. */
  between(part: number): Fire;
  heat(x: number, y: number): number;
  top(x0?: number, x1?: number, min?: number): number;
  /** How hard the hot air lifts at (x, y): 0 not at all, about 1 over a flame at full power, gone three flames up. `y` left out: right over the flames. */
  lift(x: number, y?: number): number;
  draw(grid: FireGrid, opts: FireDrawOptions): number;
  resize(cols: number, rows: number): Fire;
  clear(): Fire;
}
export function createFire(cols: number, rows: number, opts?: FireOptions): Fire;
export interface FlameSettings {
  x?: number;
  y?: number;
  radius?: number;
  wide?: number;
  /** Which way is up: radians, clockwise from the grid's top. */
  up?: number;
  height?: number;
  sway?: number;
  power?: number;
  rate?: number;
  turbulence?: number;
  flicker?: number;
}
export interface FlameDrawOptions {
  colors: readonly number[];
  glyphs?: readonly (readonly string[])[];
  min?: number;
  max?: number;
  bg?: number;
  /** What lies behind the characters, deep to bright by heat, like `colors`; null leaves the paper as it is (or `bg`). */
  backs?: readonly (number | null)[] | null;
  /** Keeps the flame to some of the cells (the glass of an orb). */
  inside?: (x: number, y: number) => boolean;
}
export interface Flame {
  readonly cols: number;
  readonly rows: number;
  readonly ticks: number;
  readonly up: number;
  set(opts: FlameSettings & { smooth?: Smooth | null }): Flame;
  tick(n?: number): Flame;
  update(time: number): number;
  readonly moved: boolean;
  between(part: number): Flame;
  heat(x: number, y: number): number;
  tip(min?: number): { x: number; y: number; reach: number } | null;
  draw(grid: FireGrid, opts: FlameDrawOptions): number;
  clear(): Flame;
}
/** A flame off a round core whose way up can be any angle, and change while it burns. */
export function createFlame(cols: number, rows: number, opts?: FlameSettings & { aspect?: number; seed?: number; warm?: number; smooth?: Smooth | null }): Flame;
export const FIRE_GLYPHS: readonly (readonly string[])[];
export const FIRE_GLYPHS_THIN: readonly (readonly string[])[];
export function seeded(seed?: number): () => number;

export type ParticleKind = "spark" | "ember" | "smoke";
export interface ParticleSettings {
  glyphs: readonly string[];
  rise: number;
  drag: number;
  flutter: number;
  vy: number;
  spread: number;
  life: number | readonly [number, number];
  scale: number;
  add: boolean;
}
export const PARTICLE_KINDS: Readonly<Record<ParticleKind, Readonly<ParticleSettings>>>;
export interface EmitOptions extends Partial<ParticleSettings> {
  kind?: ParticleKind;
  colors: readonly number[];
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  vx?: number;
  /** How hard they are pulled down, rows a second each second. */
  gravity?: number;
}
export interface ParticleSprite { x: number; y: number; ch: string; color: number; alpha: number; scale: number; add: boolean }
export interface Sparks {
  readonly count: number;
  /** Which way they rise from now on: `up` in radians, clockwise from the grid's top. */
  set(opts: { up?: number; aspect?: number; smooth?: Smooth | null }): Sparks;
  emit(n: number, opts: EmitOptions): number;
  update(time: number): Sparks;
  /** out: a list of yours, whose place they take, the same objects each time. from: the picture's corner in the world; with w and h only what is near it. */
  sprites(out?: ParticleSprite[] | null, from?: { x?: number; y?: number; w?: number; h?: number }): ParticleSprite[];
  draw(grid: FireGrid, ground?: number): number;
  clear(): Sparks;
}
export function createSparks(opts?: { max?: number; seed?: number; smooth?: Smooth | null }): Sparks;

export interface UpVector { x: number; y: number; z: number }
export function upFrom(beta: number, gamma: number): UpVector;
export function uprightAngle(up: UpVector, screenDeg?: number, flat?: number): number | null;
export function stepAngle(target: number, current: number, step?: number, hold?: number): number;
export interface UprightOptions {
  /** Radians; or a function that gives them, asked at each reading. */
  step?: number | (() => number);
  smooth?: number;
  flat?: number;
  target?: { addEventListener(type: string, fn: (e: any) => void, opts?: unknown): void; removeEventListener(type: string, fn: (e: any) => void): void; orientation?: number };
}
export interface Upright {
  angle(): number;
  readonly supported: boolean;
  readonly needsPermission: boolean;
  start(): boolean;
  ask(): Promise<boolean>;
  /** Whether the browser asks first and no reading has come yet: a tap should call `ask()`. */
  waiting(): boolean;
  onChange(fn: (angle: number) => void): () => void;
  stop(): void;
  /** What the sensors have said so far, to show whether they work. */
  status(): { listening: boolean; readings: number; source: "orientation" | "motion" | null; last: UpVector | null; angle: number };
  /** Calls `fn()` after every reading (and when listening starts). Returns a stop. */
  watch(fn: () => void): () => void;
  feed(e: { beta: number | null; gamma: number | null }): void;
  feedMotion(e: { accelerationIncludingGravity: { x: number | null; y: number | null; z: number | null } | null }): void;
}
export function createUpright(opts?: UprightOptions): Upright;
export function floatingSources(o: { x: number; y: number; width: number; depth?: number; power?: number }): FireSource[];
