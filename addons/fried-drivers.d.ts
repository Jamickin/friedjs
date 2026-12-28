// Types for fried-drivers.js, for consumers written in TypeScript. Metres, seconds; `Infinity` where there is nothing.
export const LINE: { free: 0; robot: 1; stop: 2; yield: 3 };
export const LIGHT: { green: 0; amber: 1; red: 2; off: 3 };
export const KIND: { car: 0; player: 1; rival: 2; thing: 3 };
export const LIGHTS: { none: 0; hazards: 2; flash: 3 };
export const DOING: readonly string[];
export type DriverTrait = "pace" | "push" | "gap" | "patience" | "wake" | "stubborn" | "kind" | "temper";
export const TRAITS: Record<DriverTrait, number[]>;
export interface Beside { is: number; good: number; aheadRoom: number; aheadV: number; backRoom: number; backV: number }
/** What a driver is told before it thinks. */
export interface See {
  time: number; id: number; far: number; v: number; long: number; pull: number; brake: number; still: number;
  limit: number; bend: number; bendRoom: number; laneLeft: number; next: number; side: number; changing: number;
  aheadRoom: number; aheadV: number; aheadPull: number; aheadKind: number; aheadStill: number; aheadHazards: number;
  lineRoom: number; lineWhy: number; light: number; lightFor: number; clear: number; need: number; mine: number; full: number; taken: number; waiting: number;
  gotRoom: number; gotLight: number;
  left: Beside; right: Beside;
  hootAgo: number; hootRoom: number; hootFrom: number; hootKind: number; hootCount: number;
  hitAgo: number; hitBy: number; hitHard: number;
}
/** What it wants. */
export interface Wish { pull: number; go: number; lane: number; side: number; hoot: number; lights: number; mood: number; turn: number; doing: number }
export interface Drivers {
  readonly max: number;
  readonly seed: number;
  readonly traits: Record<string, Float64Array>;
  /** 0 calm to 1 fed up, by slot. */
  readonly mood: Float64Array;
  add(id: number, time?: number, own?: Partial<Record<DriverTrait, number>> | null): number;
  remove(id: number): void;
  due(id: number, time: number): boolean;
  think(id: number, see: See, wish: Wish): void;
  stand(id: number, time: number, seconds: number): void;
  see(): See;
  wish(): Wish;
}
export function createDrivers(options?: { seed?: number; max?: number; traits?: Partial<Record<DriverTrait, readonly number[]>> }): Drivers;
export interface Crossing {
  came(line: number, id: number, time: number): void;
  first(line: number, id: number, can?: ((line: number, id: number) => boolean) | null): boolean;
  taken(line: number): boolean;
  ask(line: number, id: number): boolean;
  has(line: number, id: number): boolean;
  inside(line: number): readonly number[];
  leave(line: number, id: number): void;
}
export function createCrossing(crosses: readonly (readonly number[])[]): Crossing;
