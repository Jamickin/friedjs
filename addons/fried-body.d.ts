// Types for fried-body.js, for consumers written in TypeScript. Metres, seconds, kilograms, newtons, radians; y runs up, angles anticlockwise.
export type BodyProperty = "mass" | "radius" | "rim" | "bounce" | "grip" | "roll" | "stick" | "drag" | "lift" | "curl" | "float" | "pull"
  | "soft" | "wobble" | "settle" | "forceX" | "forceY" | "twist" | "push" | "brake" | "side";
/** Every property of a body: [what it normally is, the least, the most]. */
export const BODY: Record<BodyProperty, [number, number, number]>;
/** `v` with `by` taken off, never past 0. */
export function slowed(v: number, by: number): number;
/** Multipliers of the body's own, 1 where nothing is said; `vx`: how fast the surface itself moves. Anything of the game's own beside them. */
export interface Surface { bounce?: number; grip?: number; roll?: number; stick?: number; vx?: number; [own: string]: any }
/** What is missing is the world's. */
export interface Place { gravity?: number; air?: number; windX?: number; windY?: number; [own: string]: any }
export type Body = Record<BodyProperty, number> & {
  x: number; y: number; vx: number; vy: number; angle: number; spin: number; wheels: boolean; held: boolean;
  readonly wasX: number; readonly wasY: number; readonly wasAngle: number;
  readonly on: boolean; readonly landed: number; readonly slip: number; readonly surface: any;
  readonly wide: number; readonly tall: number; readonly slant: number;
  /** 0, but in the step it is flattest after a blow: how wide it is then. */
  readonly flattest: number;
};
export interface Seen { x: number; y: number; angle: number; wide: number; tall: number; slant: number }
export interface Bat { mass?: number; length?: number; sweet?: number; bounce?: number; grip?: number; speed?: number }
/** `speed`: the bat's own where it isn't said. */
export interface Swing { speed?: number; at?: number; dirX?: number; dirY?: number; faceX?: number; faceY?: number }
/** What became of the bat: its speed along the swing, below 0 when it springs back; how hard they met (m/s) and the kick (N·s). */
export interface Blow { speed: number; vx: number; vy: number; hard: number; kick: number }
/** Where two of them met, which way is off the first, how hard (m/s) and the kick (N·s). */
export interface Meeting { x: number; y: number; nx: number; ny: number; hard: number; kick: number }
/** Real weights and speeds. `bat` and `hammer` are for `hit`, the others for `add` and `meet`. */
export const HITTERS: Readonly<Record<"bat" | "hammer", Readonly<Required<Bat>>> & Record<"boot" | "cannonball" | "car", Readonly<Partial<Body> & { mass: number; radius: number; vx: number }>>>;
/** Where it met something, and which way is off it. `left`: what was left of the step; `vx`, `vy`, `mass`: the thing's own, if it moves. */
export interface Contact { x?: number; y?: number; nx: number; ny: number; left?: number; vx?: number; vy?: number; mass?: number }
export interface SideGround { height?(x: number): number; slope?(x: number): number; surface?(x: number, body: Body): Surface | null | undefined }
export interface TopGround { slope?(x: number, y: number): ArrayLike<number>; surface?(x: number, y: number, body: Body): Surface | null | undefined }
export interface Bodies {
  readonly view: "side" | "top"; gravity: number; air: number; windX: number; windY: number;
  readonly stepTime: number; readonly time: number; readonly list: Body[];
  add(from?: Partial<Body>): Body;
  remove(body: Body): boolean;
  place(body: Body, x: number, y: number, angle?: number): Body;
  step(): void;
  at(body: Body, alpha?: number, out?: Partial<Seen>): Seen;
  foot(body: Body, alpha?: number): number;
  shove(body: Body, jx: number, jy: number): Body;
  hit(body: Body, bat?: Bat, swing?: Swing, out?: Partial<Blow> | null): number;
  meet(a: Body, b: Body, out?: Partial<Meeting> | null): number;
  meetAll(each?: ((a: Body, b: Body, at: Meeting) => void) | null, may?: ((a: Body, b: Body) => boolean) | null): number;
  dent(body: Body, hard: number, nx?: number, ny?: number): Body;
  weigh(body: Body, mass: number, moving?: { vx?: number; vy?: number } | null): Body;
  crosses(body: Body, box: { x: number; y: number; w: number; h: number }, out?: Partial<Contact>): boolean;
  strike(body: Body, at: Contact, surface?: Surface | null): number;
  split(body: Body, options?: { share?: number; apart?: number; dirX?: number; dirY?: number; size?: boolean }): Body;
  join(body: Body, other: Body, options?: { size?: boolean }): Body;
  energy(body: Body): number;
}
interface World { step?: number; gravity?: number; air?: number; windX?: number; windY?: number; place?: ((x: number, y: number, body: Body) => Place | null | undefined) | null }
export function createBodies(options?: World & { view?: "side"; ground?: SideGround | false }): Bodies;
export function createBodies(options: World & { view: "top"; ground?: TopGround | false }): Bodies;
