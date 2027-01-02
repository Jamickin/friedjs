// Types for fried-hulls.js, for consumers written in TypeScript.
import type { Sea } from "./fried-sea.js";
import type { ShipPlan } from "./fried-shipyard.js";
export interface HullPoint { x: number; y: number; z: number }
/** How it feels. All of it can be set at any time. */
export interface HullFeel {
  /** How many times faster water runs. */
  haste: number;
  /** How many times more everything bears. */
  tough: number;
  /** How much further a blast throws. */
  fling: number;
  /** A seam holds like a hinge once this much of it is left; 0: it snaps. */
  hinge: number;
  /** How much a bump damages. */
  ram: number;
}
export const FEELS: Readonly<{ real: Readonly<HullFeel>; arcade: Readonly<HullFeel> }>;
/** What ships are like when nothing is said. */
export const HULLS: Readonly<{ leak: number; powder: number; work: number; gas: number; damp: number; splinter: number; give: number; gravity: number; sea: number }>;
/** What the sums need to know of a stuff in fried-materials. */
export interface HullMatter { name: string; /** kg/m³ */ heavy: number; /** J for a m³ of shot hole */ stops: number; /** J to beat a m³ to bits */ smash: number; tough: number; /** Pa */ bends: number; grip: number; cloth: boolean }
export function matter(name: string, table?: any): HullMatter;
export interface HullOptions {
  /** What createSea() of fried-sea gives, or null for dry land. The game steps it. */
  sea?: Sea | null;
  /** How high the ground or the sea bed is, m. */
  ground?: number | ((x: number, z: number) => number) | null;
  /** Seconds (1/60). */
  step?: number;
  /** How often what touches is settled in a step (6). */
  rounds?: number;
  /** No more loose pieces than this at once (70). */
  most?: number;
  /** No more parts of a blast than this in one step (48). */
  batch?: number;
  seed?: number;
  /** What createMaterials() of fried-materials gives. */
  stuff?: any;
  /** Room for so many bodies (160) and parts (4096). */
  bodies?: number; parts?: number;
  feel?: Partial<HullFeel> | null;
}
/** One loose thing. */
export interface LooseThing { stuff?: string; matter?: HullMatter; at: readonly number[]; /** Half its size each way, m */ half: readonly number[]; /** Its three ways, one after the other. */ axes?: readonly number[] | Float64Array; /** kg */ mass?: number; /** m³ */ bulk?: number; /** m/s */ v?: readonly number[]; /** radians a second */ w?: readonly number[]; color?: number; mark?: number; light?: boolean; thin?: boolean; fixed?: boolean }
/** A stretch of a hull between two walls. Volumes in m³. */
export interface HullRoom { readonly body: number; readonly from: number; readonly to: number; readonly cells: any[]; readonly holes: any[]; water: number; readonly room: number; readonly level: number }
/** A ship that was launched. What breaks off her is a body of its own. */
export interface Ship {
  readonly id: number; readonly name: string; readonly plan: ShipPlan;
  /** Her parts by their place in `plan.list`. Ask `partOf`, which knows what is gone. */
  readonly part: Int32Array;
  /** The body that is the most of her now, -1 when nothing of her holds air. */
  readonly hull: number;
  readonly rooms: HullRoom[]; readonly cells: any[];
  /** kg of water in her. */
  readonly inside: number;
  /** How near she is to breaking her back: at 1 she does. */
  readonly strain: number;
  readonly holes: { slot: number; x: number; y: number; z: number; /** m² */ area: number }[];
  /** How easily she goes ahead, against sideways. */
  readonly sleek: number;
}
/** What happened, for the eye and the ear. */
export interface HullEvent {
  what: "hit" | "smash" | "snap" | "torn" | "back" | "parted" | "rope" | "bump" | "blast" | "splash" | "dust" | "fire" | (string & {});
  x: number; y: number; z: number; dx?: number; dy?: number; dz?: number;
  /** The stuff. */
  kind?: string; part?: number; /** J */ energy?: number; much?: number; many?: number; powder?: number; who?: number; ship?: number;
}
/** A rope, or a joint. Ends: parts, or -1 for the world. */
export interface HullTie { readonly a: number; readonly b: number; long: number; /** N */ strong: number; readonly hinge: boolean; /** fried-hulls-mesh doesn't draw it. */ hidden?: boolean }
/** The first part on a way. `share`: 0 to 1 of it; `past`: where it is out again; `thick`: how much of the way is stuff. It is the same object every time. */
export interface HullMet { part: number; body: number; share: number; past: number; thick: number }
export interface Hulls {
  /** One step of `stepTime` seconds. */
  step(): void;
  /** Her middle over (x, z), her bow `toward` degrees on the ground: 0 along x, 90 along z. `v`: m/s. null when there is no room. */
  launch(plan: ShipPlan, where?: { x?: number; y?: number; z?: number; toward?: number; v?: readonly number[] | null }): Ship | null;
  /** -> its body, -1 when there is no room. */
  add(thing: LooseThing): number;
  /** Something goes off. -> how many parts it will get to. */
  blast(x: number, y: number, z: number, options?: { /** kg (45) */ powder?: number; /** J */ energy?: number; /** N·s */ gas?: number; /** m/s */ speed?: number; /** m */ reach?: number }): number;
  /** A blow of `energy` J on a part, at a place in the world and going the way (dx, dy, dz). */
  hurt(part: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, energy: number, wide?: number): void;
  /** A hole of `area` m² in a part of somebody's skin. */
  hole(part: number, x: number, y: number, z: number, area: number): void;
  /** The first part on the way from a place along (dx, dy, dz). */
  meet(x: number, y: number, z: number, dx: number, dy: number, dz: number, past?: number): HullMet | null;
  /** N·s on a body, at a place in the world. */
  kick(body: number, jx: number, jy: number, jz: number, x: number, y: number, z: number): void;
  /** A rope from a place on part `a` (in the frame it was built in) to one on part `b`; -1: a place in the world. */
  tie(a: number, from: readonly number[], b: number, to: readonly number[], options?: { long?: number | null; strong?: number; hinge?: boolean; stretch?: number }): HullTie;
  untie(tie: HullTie): boolean;
  /** Takes a body away. */
  drop(body: number): void;
  /** Has `at`, `ax` and `box` of its parts worked out. */
  spread(body: number): void;
  /** A place in her own frame, in the world now; null when she is gone. */
  spot(ship: Ship, x: number, y: number, z: number, out?: HullPoint): HullPoint | null;
  back(ship: Ship, x: number, y: number, z: number, out?: HullPoint): HullPoint | null;
  placeOf(body: number, x: number, y: number, z: number, out: HullPoint): HullPoint;
  /** Lets so many kg of water out. -> how much it was. */
  pump(ship: Ship, kg: number): number;
  /** Every shot hole stopped, and pumped dry. */
  mend(ship: Ship): void;
  /** Takes parts off for good. */
  shed(parts: readonly number[]): void;
  /** The part that was number `i` of her list, -1 when it is gone. */
  partOf(ship: Ship, i: number): number;
  /** Is the water there inside a hull that is dry? For fried-sea-mesh's `skip`. */
  dry(x: number, z: number, wide?: number): boolean;
  heaviest(): number;
  set(next: Partial<HullFeel>): Hulls;
  readonly feel: HullFeel;
  /** The game empties it; of what nobody reads, the last 400 are kept. */
  readonly events: HullEvent[];
  tell(event: HullEvent): void;
  readonly ships: Ship[]; readonly ties: HullTie[]; readonly stepTime: number; readonly sea: Sea | null; readonly ground: HullOptions["ground"];
  /** Dice, 0 to 1, from the seed. */
  roll(): number;
  matter(name: string): HullMatter;
  readonly time: number; readonly count: number; readonly changed: number; readonly contacts: number; readonly pairs: number; readonly clipped: number;
  /** How many parts blasts have still to get to. */
  readonly due: number;
  // By body.
  readonly on: Uint8Array; readonly held: Uint8Array; readonly asleep: Uint8Array;
  readonly pos: Float64Array; readonly quat: Float64Array; readonly was: Float64Array; readonly before: Float64Array; readonly rot: Float64Array; readonly vel: Float64Array; readonly spin: Float64Array;
  readonly cm: Float64Array; /** One by its kg, 0 for what is fixed. */ readonly im: Float64Array; /** How much of it is under water, 0 to 1. */ readonly wet: Float64Array; readonly glide: Float64Array; /** Which ship it is of, -1 for none. */ readonly ship: Int32Array; readonly parts: number[][]; readonly wbox: Float64Array;
  // By part.
  readonly mass: Float64Array; /** Its body. */ readonly of: Int32Array; readonly used: Uint8Array; readonly serial: Int32Array; readonly rest: Float64Array; readonly axes: Float64Array; readonly half: Float64Array; readonly corners: Float64Array; readonly color: Int32Array; readonly mark: Int32Array; /** 1 whole, 0 gone. */ readonly hp: Float64Array; readonly flags: Uint8Array; readonly made: HullMatter[]; readonly at: Float64Array; readonly ax: Float64Array; readonly box: Float64Array;
}
export function createHulls(options?: HullOptions): Hulls;
/** A battle nobody sees, for while a game is loading, so that its first blast doesn't stutter. */
export function rehearse(plan: ShipPlan, options?: HullOptions & { times?: number }): void;
