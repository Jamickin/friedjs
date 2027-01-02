// Types for fried-relief.js, for consumers written in TypeScript.
import type { LightColor } from "./fried-light.js";

/** A fried-grid grid, or a picture with the same arrays. filled: one number a character, not 0 where the thing is. */
export interface FlatPicture { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; filled?: ArrayLike<number | boolean> }
/** What light() hands back: the picture's own plain fields (not its functions), with lit colours. */
export type LitPicture<P extends FlatPicture = FlatPicture> = { [K in keyof P as P[K] extends (...args: any[]) => any ? never : K]: P[K] } & { n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array };
export interface ReliefOptions {
  /** Where the thing is, one number a character. Left out: the picture's own `filled`, or whatever has ink or a colour behind it. */
  filled?: ArrayLike<number | boolean> | null;
  /** The one ground colour of a grid: a blank on it is no part of the thing. */
  flat?: number;
  /** How far in from its outline it bends, in columns; 0 (the usual): all the way, a ball. */
  rim?: number;
  /** How much higher than wide a character is (2). */
  aspect?: number;
  /** How often the skin is gone over; 16: each costs as much as the last, and the first guess is near. */
  sweeps?: number;
}
/** A sun, in fried-mesh's words: dir is the way its light goes, [x, y, z], y up and z towards us. */
export interface ReliefSun { dir: ArrayLike<number>; col?: LightColor; power?: number }
/** A lamp in fried-light's words: x, y in characters of the picture (y down), h (6) in rows towards us, radius (20) in rows. Or one with a dir and no place. */
export interface ReliefLamp { x?: number; y?: number; h?: number; radius?: number; dir?: ArrayLike<number>; color?: LightColor; power?: number }
/** A tone that mixes toward a colour: `much` of `to` (0.5), over what `of` leaves (all of it). */
export interface ReliefMix { to: LightColor; much?: number; of?: number | LightColor }
export interface ReliefLight {
  /** null: none. Left out: noon, from the upper left. */
  sun?: ReliefSun | null;
  /** The light on the far side too. */
  ambient?: LightColor;
  lamps?: readonly ReliefLamp[] | null;
  /** In how many steps a light goes from none to all of it (3: four tones); 0 smooth. */
  steps?: number;
  /** How far round a light reaches (0.35); 0: what is turned away from it by a right angle gets nothing. */
  wrap?: number;
  /** 0 flat, 1 the usual, more is rounder than round. */
  strength?: number;
  /** How far a thing keeps its own hue in the shade (1): cream stays cream under a blue sky, and nothing turns purple. 0: colours are multiplied by the light and no more. */
  hue?: number;
  /** The game's own tones in place of sun and ambient, the dark side first: what each leaves of a colour, a number or [r, g, b], or a colour it mixes toward. */
  tones?: readonly (number | LightColor | ReliefMix)[] | null;
  /** One number a character; not 0 leaves it alone. */
  keep?: ArrayLike<number> | null;
  /** The last word on a colour: its own, the light on it (one array, used again), how much of the sun it gets (0 to 1), what it would be, which character (its place in the picture's arrays), and whether it is that one's ink or its ground. */
  pick?: ((color: number, light: [number, number, number], tone: number, lit: number, i: number, ink: boolean) => number) | null;
  /** Another number when the picture's colours, or keep's, have changed under it. */
  stamp?: number;
  /** Write into this grid of the same size. */
  to?: FlatPicture | null;
}
export interface Relief<P extends FlatPicture = FlatPicture> {
  readonly cols: number; readonly rows: number; readonly n: number;
  /** Which way each character faces: three numbers each, -127 to 127, x right, y up, z towards us. */
  readonly normals: Int8Array;
  /** How far towards us it stands out, in rows. */
  readonly high: Float32Array;
  /** 1 where the thing is. */
  readonly own: Uint8Array;
  light(options?: ReliefLight): LitPicture<P>;
  /** The outline has changed: read it again, from this picture or another of the same size. */
  update(next?: P): Relief<P>;
  /** Heights and normals into a fried-light sheet, left top corner at (x, y). Then its point(), not its normals(). */
  into<L extends { cols: number; rows: number; height: Float32Array; nx: Float32Array; ny: Float32Array; nz: Float32Array }>(lighting: L, x?: number, y?: number): L;
}
export function createRelief<P extends FlatPicture>(picture: P, options?: ReliefOptions): Relief<P>;
