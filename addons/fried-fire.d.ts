// Types for fried-fire.js, for consumers written in TypeScript.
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
}
export interface Fire {
  readonly cols: number;
  readonly rows: number;
  readonly ticks: number;
  readonly sources: Required<FireSource>[];
  setSources(sources: readonly FireSource[]): Fire;
  set(opts: { height?: number; rate?: number; turbulence?: number; wind?: number; flicker?: number }): Fire;
  tick(n?: number): Fire;
  update(time: number): number;
  heat(x: number, y: number): number;
  top(x0?: number, x1?: number, min?: number): number;
  draw(grid: FireGrid, opts: FireDrawOptions): number;
  resize(cols: number, rows: number): Fire;
  clear(): Fire;
}
export function createFire(cols: number, rows: number, opts?: FireOptions): Fire;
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
}
export interface ParticleSprite { x: number; y: number; ch: string; color: number; alpha: number; scale: number; add: boolean }
export interface Sparks {
  readonly count: number;
  emit(n: number, opts: EmitOptions): number;
  update(time: number): Sparks;
  sprites(): ParticleSprite[];
  draw(grid: FireGrid, ground?: number): number;
  clear(): Sparks;
}
export function createSparks(opts?: { max?: number; seed?: number }): Sparks;

export interface UpVector { x: number; y: number; z: number }
export function upFrom(beta: number, gamma: number): UpVector;
export function uprightAngle(up: UpVector, screenDeg?: number, flat?: number): number | null;
export function stepAngle(target: number, current: number, step?: number, hold?: number): number;
export interface UprightOptions {
  step?: number;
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
