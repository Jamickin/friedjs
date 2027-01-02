// Types for fried-solid.js, for consumers written in TypeScript. Metres, seconds, kilograms, newtons, radians; y runs up, angles anticlockwise.
/** One part of a thing: corners as x, y, x, y, ... with none that points inward, or a ball. `deep`: metres into the picture. Anything of the game's own beside them stays on it. */
export interface Shape { points?: number[] | null; x?: number; y?: number; radius?: number; density?: number; deep?: number; grip?: number; bounce?: number; [own: string]: any }
export const SOLID: Readonly<{ density: number; deep: number; grip: number; bounce: number }>;
/** A box round (x, y), as points. */
export function box(w: number, h: number, x?: number, y?: number): number[];
/** Area, middle, and how hard it is to turn for each kg. */
export function measure(shape: Shape): { area: number; x: number; y: number; turns: number };
export interface Solid {
  x: number; y: number; vx: number; vy: number; angle: number; spin: number;
  forceX: number; forceY: number; twist: number; pull: number; held: boolean; data: any;
  readonly mass: number; readonly turns: number; readonly radius: number; readonly cx: number; readonly cy: number; readonly shapes: Required<Shape>[];
  readonly wasX: number; readonly wasY: number; readonly wasAngle: number;
  readonly asleep: boolean; readonly on: boolean; readonly landed: number;
  /** The box round it, as of the last step. */
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  [own: string]: any;
}
export interface NewSolid { x?: number; y?: number; vx?: number; vy?: number; angle?: number; spin?: number; forceX?: number; forceY?: number; twist?: number; pull?: number; held?: boolean; data?: any; w?: number; h?: number; radius?: number; points?: number[]; shapes?: Shape[]; density?: number; deep?: number; grip?: number; bounce?: number; rooms?: any[]; joints?: any[]; [own: string]: any }
/** Where two touched, which way from the first to the second, how hard (m/s), the work in it (J) and the kick (N·s, 0 while `meet` is asked). One object, used again for the next. */
export interface Touch { x: number; y: number; nx: number; ny: number; hard: number; energy: number; kick: number; partA: Required<Shape> | null; partB: Required<Shape> }
/** `a` is null where it is the ground. */
export type Meet = (a: Solid | null, b: Solid, at: Touch) => boolean | void | undefined;
export interface SolidGround { height(x: number): number; slope?(x: number): number; surface?(x: number, body: Solid): { grip?: number; bounce?: number; vx?: number; [own: string]: any } | null | undefined }
export interface Hit { x: number; y: number; nx: number; ny: number; far: number; part: Required<Shape> }
export interface Solids {
  gravity: number; meet: Meet | null;
  readonly stepTime: number; readonly time: number; readonly list: Solid[]; readonly touching: number;
  add(from?: NewSolid): Solid;
  remove(body: Solid): boolean;
  part(body: Solid, pieces: { shapes: Shape[]; [own: string]: any }[]): Solid[];
  step(each?: ((a: Solid | null, b: Solid, at: Touch) => void) | null): void;
  at(body: Solid, alpha?: number, out?: Partial<{ x: number; y: number; angle: number }>): { x: number; y: number; angle: number };
  spot(body: Solid, x: number, y: number, out?: Partial<{ x: number; y: number }>): { x: number; y: number };
  back(body: Solid, x: number, y: number, out?: Partial<{ x: number; y: number }>): { x: number; y: number };
  shove(body: Solid, jx: number, jy: number, x?: number, y?: number): Solid;
  place(body: Solid, x: number, y: number, angle?: number): Solid;
  wake(body?: Solid): void;
  wakeNear(body: Solid): void;
  pick(x: number, y: number, out?: { part?: any }): Solid | null;
  ray(x0: number, y0: number, x1: number, y1: number, out?: Partial<Hit>): Solid | null;
  shields(x0: number, y0: number, x1: number, y1: number, body?: Solid | null): number;
  facing(body: Solid, x: number, y: number): number;
  energy(body: Solid): number;
}
export function createSolids(options?: { step?: number; slices?: number; gravity?: number; rest?: number; ground?: SolidGround | null; meet?: Meet | null }): Solids;
