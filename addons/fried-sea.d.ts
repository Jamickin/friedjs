// Types for fried-sea.js, for consumers written in TypeScript.
/** One wave: metres from crest to crest, metres from trough to crest, the way it runs (degrees: 0 along x, 90 along z), and how far on it is at the start, 0 to 1. */
export interface Wave { long: number; high: number; toward?: number; at?: number }
/** A current seen from above: m/s along x into `out.x`, along z into `out.y`, as fried-current's `at` does. */
export type SeaFlow = (x: number, z: number, out: { x: number; y: number }) => { x: number; y: number } | void;
/** The ground under it and beside it. `bed`: how high it is at (x, z), metres, under the water or above it. `from` and `to`: two corners, [x, z], of the place to ask it for. `cells`: into how many squares its longer side is cut (96). */
export interface SeaCoast { bed(x: number, z: number): number; from: readonly number[]; to: readonly number[]; cells?: number }
export interface SeaOptions {
  waves?: readonly Wave[];
  /** How much of it is white with foam, 0 to 1. */
  white?: number;
  /** How high it stands without waves (0). */
  tide?: number;
  /** Metres to the ground (Infinity). */
  depth?: number;
  gravity?: number;
  /** How much sharper crests are than troughs: 1 as they are, 0 plain sines. */
  sharp?: number;
  /** What it is made of: MATERIALS["sea water"] of fried-materials. */
  water?: { readonly density: number } | null;
  flow?: SeaFlow | null;
  /** null: ground nowhere, which costs nothing. */
  coast?: SeaCoast | null;
}
/** What `at` says of a spot of the surface. */
export interface SeaSpot { y: number; /** m/s */ up: number; nx: number; ny: number; nz: number; white: boolean }
/** A sea cut through, for createFloat of fried-float. */
export interface SeaSlice { level(x: number): number; flow(x: number, y: number, out: { x: number; y: number }): { x: number; y: number }; gravity: number; thick?: number }
export interface Sea {
  /** How high it stands there. `fine`: without the waves shorter than this. */
  level(x: number, z?: number, fine?: number): number;
  /** The same for a row of spots, a step (dx, dz) apart, into `y`. `fine`: a length, or the way to the next row, [x, z]: then without the waves that rows so far apart can't show. `foam` gets numbers above 0 where it is white. */
  line(x: number, z: number, dx: number, dz: number, many: number, y: Float64Array | Float32Array | number[], fine?: number | readonly [number, number] | readonly number[], foam?: Float64Array | Float32Array | number[] | null, deep?: Float64Array | Float32Array | number[] | null): Float64Array | Float32Array | number[];
  /** How much water there is without waves, m: below 0 it is land. */
  deep(x: number, z?: number): number;
  /** How fast it rises there, m/s. */
  up(x: number, z?: number, fine?: number): number;
  at<T extends object>(x: number, z: number, out: T, fine?: number): T & SeaSpot;
  at(x: number, z: number): SeaSpot;
  /** How the water goes at any depth, m/s. */
  moves<T extends object>(x: number, y: number, z: number, out: T): T & { x: number; y: number; z: number };
  moves(x: number, y: number, z: number): { x: number; y: number; z: number };
  slice(z?: number): SeaSlice;
  step(dt: number): Sea;
  /** `seconds`: the waves come and go little by little in that time. */
  set(next?: SeaOptions, seconds?: number): Sea;
  /** Seconds; it can be set. */
  time: number;
  /** As they are now, the longest first. `speed`: m/s. */
  readonly waves: (Required<Wave> & { speed: number })[];
  /** The mean height of the highest third, trough to crest. */
  readonly high: number;
  /** It never stands further than this from the tide. */
  readonly most: number;
  readonly tide: number; readonly depth: number; readonly gravity: number; readonly sharp: number; readonly white: number;
  readonly coast: SeaCoast | null;
  /** kg/m³, if `water` was given. */
  readonly thick: number | undefined;
  readonly changing: boolean;
  readonly version: number;
}
export function createSea(options?: SeaOptions): Sea;
/** The sea that a wind makes, m/s. `fetch`: metres of open water it has blown over (300,000). */
export function blown(wind: number, options?: { toward?: number; fetch?: number; many?: number; spread?: number; depth?: number; gravity?: number }): { waves: Required<Wave>[]; white: number };
/** How fast a wave runs, m/s. */
export function waveSpeed(long: number, options?: { depth?: number; gravity?: number }): number;
/** Patches where the wind is stronger. */
export interface Gusts { readonly toward: number; readonly speed: number; readonly size: number; /** How much of the sea they cover, 0 to 1. */ share: number; /** 0 to 1. */ at(x: number, z: number, time?: number): number;
  /** The same for `many` spots in a row, the first at (x, z) and each (dx, dz) further, into the list `out`. */
  line(x: number, z: number, dx: number, dz: number, many: number, out: Float64Array | Float32Array | number[], time?: number): Float64Array | Float32Array | number[] }
/** `toward`: where they run, degrees. `speed`: m/s. `size`: metres across. */
export function createGusts(options?: { toward?: number; speed?: number; size?: number; share?: number }): Gusts;
