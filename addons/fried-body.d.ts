// Types for fried-body.js, for consumers written in TypeScript. Metres, seconds, kilograms, newtons, radians; y runs up, angles anticlockwise.
export type BodyProperty = "mass" | "radius" | "rim" | "bounce" | "grip" | "roll" | "stick" | "drag" | "lift" | "curl" | "float" | "pull"
  | "soft" | "wobble" | "settle" | "forceX" | "forceY" | "twist" | "push" | "brake" | "side" | "tail" | "trim" | "whirl" | "fades" | "sides" | "lies";
/** Every property of a body: [what it normally is, the least, the most]. */
export const BODY: Record<BodyProperty, [number, number, number]>;
/** `v` with `by` taken off, never past 0. */
export function slowed(v: number, by: number): number;
/** Multipliers of the body's own, 1 where nothing is said; `vx`: how fast the surface itself moves. Anything of the game's own beside them. */
export interface Surface { bounce?: number; grip?: number; roll?: number; stick?: number; /** m/s of its own, beside what the body has. */ tack?: number; vx?: number; [own: string]: any }
/** What is missing is the world's. */
/** `water`: how high it stands, `thick`: kg/m³, 1000 where nothing is said, `flowX`, `flowY`: how fast it goes; `forceX`, `forceY`: a push, N. */
export interface Place { gravity?: number; air?: number; windX?: number; windY?: number; water?: number; thick?: number; flowX?: number; flowY?: number; forceX?: number; forceY?: number; [own: string]: any }
/** In place of a number for `lift` or `drag`. `tilt`: how far its nose is above the way it flies, -PI to PI; `speed`: m/s through the air. Lift is towards its top. */
export type Flow = (tilt: number, speed: number, body: Body) => number;
export type Body = Record<Exclude<BodyProperty, "lift" | "drag">, number> & {
  /** (reads as a number, so that `body.lift += 0.1` stays what it is; one that was given a function has that) */
  get lift(): number; set lift(value: number | Flow);
  get drag(): number; set drag(value: number | Flow);
  x: number; y: number; vx: number; vy: number; angle: number; spin: number; wheels: boolean; held: boolean;
  readonly wasX: number; readonly wasY: number; readonly wasAngle: number;
  readonly on: boolean; readonly landed: number; readonly slip: number; readonly surface: any;
  readonly wide: number; readonly tall: number; readonly slant: number;
  /** Sleeping, and left out of the steps, until something happens to it: only where `rest` was given. */
  readonly asleep: boolean;
  /** How much of it is under water, 0 to 1. */
  readonly wet: number;
  /** The game's own. */
  data: any;
  /** 0, but in the step it is flattest after a blow: how wide it is then. */
  readonly flattest: number;
};
/** What `add` takes: any of a body's own. */
export type BodyStart = Partial<Omit<Body, "lift" | "drag">> & { lift?: number | Flow; drag?: number | Flow };
/** What a wing is: its lift at the best angle, that angle, the lift it has lying flat (as an angle), its drag edge on, what lift costs, and its drag across the air. */
export interface WingShape { most?: number; stall?: number; bulge?: number; drag?: number; cost?: number; broad?: number }
/** Lift and drag by how it lies. The shape is asked every time: an upgrade is `shape.most += 0.1`. */
export function wing(shape?: WingShape): { lift: (tilt: number) => number; drag: (tilt: number) => number };
/** Ready to throw: `add({ ...FLYERS.disc, y: 1.5, vx: 20 })`. */
export const FLYERS: Readonly<Record<"disc" | "glider", Readonly<BodyStart & { mass: number; radius: number }>>>;
export interface Seen { x: number; y: number; angle: number; wide: number; tall: number; slant: number }
export interface Bat { mass?: number; length?: number; sweet?: number; bounce?: number; grip?: number; speed?: number }
/** `speed`: the bat's own where it isn't said. */
export interface Swing { speed?: number; at?: number; dirX?: number; dirY?: number; faceX?: number; faceY?: number }
/** What became of the bat: its speed along the swing, below 0 when it springs back; how hard they met (m/s) and the kick (N·s). */
export interface Blow { speed: number; vx: number; vy: number; hard: number; kick: number; /** Of the blow, what stayed in the bat: 0 for something light, near 1 for a rock. */ share: number }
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
  add(from?: BodyStart): Body;
  remove(body: Body): boolean;
  place(body: Body, x: number, y: number, angle?: number): Body;
  step(): void;
  /** To sleep now, wherever it is: it stops, and is left out until something happens to it. */
  sleep(body: Body): Body;
  /** One of them, and what sleeps against it; or all, for when the world has changed under them. */
  wake(body?: Body | null): void;
  at(body: Body, alpha?: number, out?: Partial<Seen>): Seen;
  foot(body: Body, alpha?: number): number;
  shove(body: Body, jx: number, jy: number): Body;
  hit(body: Body, bat?: Bat, swing?: Swing, out?: Partial<Blow> | null): number;
  meet(a: Body, b: Body, out?: Partial<Meeting> | null): number;
  meetAll(each?: ((a: Body, b: Body, at: Meeting) => void) | null, may?: ((a: Body, b: Body) => boolean) | null): number;
  dent(body: Body, hard: number, nx?: number, ny?: number): Body;
  weigh(body: Body, mass: number, moving?: { vx?: number; vy?: number } | null): Body;
  crosses(body: Body, box: { x: number; y: number; w: number; h: number; vx?: number; vy?: number; mass?: number }, out?: Partial<Contact>): boolean;
  strike(body: Body, at: Contact, surface?: Surface | null): number;
  split(body: Body, options?: { share?: number; apart?: number; dirX?: number; dirY?: number; size?: boolean }): Body;
  join(body: Body, other: Body, options?: { size?: boolean }): Body;
  /** How much of its weight the air could hold now at its best angle: 1 is all of it. */
  carries(body: Body): number;
  energy(body: Body): number;
}
interface World { step?: number; /** Seconds something has to lie still before it sleeps; 0, as normal: it never does. */ rest?: number; gravity?: number; air?: number; windX?: number; windY?: number; place?: ((x: number, y: number, body: Body) => Place | null | undefined) | null }
export function createBodies(options?: World & { view?: "side"; ground?: SideGround | false }): Bodies;
export function createBodies(options: World & { view: "top"; ground?: TopGround | false }): Bodies;
