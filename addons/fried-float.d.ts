// Types for fried-float.js, for consumers written in TypeScript.
/** An opening in a room, from (x0, y0) to (x1, y1) in the thing's own coordinates; `deep`: metres into the picture; `to`: the room behind it, by its number, the sea if left out. */
export interface Gap { x0: number; y0: number; x1: number; y1: number; deep?: number; to?: number; own?: boolean }
/** A hollow place in a hull. `water`: m³ in it; `level`: how high that stands, in the world. */
export interface Room { points: number[]; deep?: number; water?: number; gaps?: Gap[]; readonly level?: number; [own: string]: any }
/** What floats: fried-solid's things are such, and so is anything of a game's own with these. */
export interface Floats {
  x: number; y: number; angle: number; vx: number; vy: number; spin: number; readonly mass: number; readonly turns: number; readonly cx: number; readonly cy: number; readonly radius?: number;
  readonly shapes: readonly { points?: number[] | null; x?: number; y?: number; radius?: number; deep: number; [own: string]: any }[];
  rooms?: Room[]; held?: boolean; asleep?: boolean; pull?: number;
  /** 0 to 1, how much of it is under water, and kg of water in its rooms. */
  wet?: number; wasWet?: number; inside?: number;
  /** Its weight is in its speed already: don't add gravity in this step, and set it to false. */
  borne?: boolean;
}
export interface SeaRules { thick: number; gravity: number; front: number; back: number; skin: number; ripple: number; along: number; leak: number }
export const SEA: Readonly<SeaRules>;
export type Flow = (x: number, y: number, out: { x: number; y: number }) => { x: number; y: number } | void;
export interface Sea extends SeaRules {
  level: number | ((x: number) => number);
  push(list: readonly Floats[], dt: number): Sea;
  at(x: number): number;
  hole(room: Room, x: number, y: number, long?: number, deep?: number): Gap;
  air(body: Floats): number;
  lies(density: number): number;
}
export function createFloat(options?: Partial<SeaRules> & { level?: number | ((x: number) => number); flow?: Flow | null }): Sea;
