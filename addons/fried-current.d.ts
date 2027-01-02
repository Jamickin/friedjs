// Types for fried-current.js, for consumers written in TypeScript.
export const KINDS: readonly ("stream" | "swirl" | "tide")[];
export interface Stream { kind: "stream"; x: number; y: number; flowX: number; flowY: number; /** From bank to bank; Infinity: everywhere. */ wide: number; data?: any }
export interface Swirl { kind: "swirl"; x: number; y: number; /** m/s at `radius`, where it is fastest; below 0 clockwise. */ speed: number; radius: number; /** m/s towards its middle, there. */ pull: number; /** Nothing of it beyond this. */ reach: number; data?: any }
export interface Tide { kind: "tide"; flowX: number; flowY: number; /** Seconds from flood to flood. */ period: number; /** m it rises and falls. */ high: number; /** Seconds it is ahead. */ from: number; /** -1 to 1: how hard it runs now. */ readonly now: number; data?: any }
export type CurrentPart = Stream | Swirl | Tide;
export type NewPart = ({ kind: "stream" } & Partial<Omit<Stream, "kind">>) | ({ kind: "swirl" } & Partial<Omit<Swirl, "kind">>) | ({ kind: "tide" } & Partial<Omit<Tide, "kind" | "now">>);
export interface Current {
  readonly parts: CurrentPart[]; bed: number | ((x: number) => number) | null; top: number; strength: number; readonly high: number; time: number;
  add(part: NewPart): CurrentPart;
  remove(part: CurrentPart): boolean;
  step(dt: number): Current;
  at(x: number, y: number, out?: Partial<{ x: number; y: number }>): { x: number; y: number };
  drift<T extends { x: number; y: number }>(points: T[], dt: number): T[];
}
export function createCurrent(options?: { parts?: NewPart[]; bed?: number | ((x: number) => number) | null; top?: number }): Current;
/** The arrow for a flow, y up; slower than `least`: a dot. */
export function arrow(x: number, y: number, least?: number): string;
