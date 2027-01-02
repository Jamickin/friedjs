// Types for fried-plates.js.
import type { Relief } from "./fried-ornate.js";
export type PlateKind = "slim" | "button" | "panel" | "plaque" | "scene";
/** "" resting, "hot" under the mouse, "on" chosen, "key" where the Tab key is, "held" in the hand, "off" can't be pressed now. */
export type PlateState = "" | "hot" | "on" | "key" | "held" | "off";
export interface PlateLook { ground: number; inks: readonly number[]; lit: readonly number[]; ink: number; dim: number; faint: number; accent: number; fill: number; pressed: number }
export const PLATE_LOOK: Readonly<PlateLook>;
export function plateMetal(kind: PlateKind, w: number, h: number): Relief;
export interface Plates {
  readonly look: PlateLook;
  /** For fried-grid-ui's `theme`: its words on a canvas that is see-through. */
  readonly theme: { ink: number; dim: number; faint: number; accent: number; ground: number; select: number };
  /** How many small pictures it has carved and still keeps. */
  readonly kept: number;
  resize(cols: number, rows: number, wide: number, ratio?: number): void;
  begin(): void; end(): boolean;
  within(from?: number, to?: number): void;
  plate(kind: PlateKind, x: number, y: number, w: number, h: number, state?: PlateState): void;
  slider(x: number, y: number, w: number, value: number, options?: { state?: PlateState; mark?: number; tint?: readonly number[] | null; tall?: number }): void;
  fill(x: number, y: number, w: number, h: number, color?: number, much?: number): void;
  clear(x: number, y: number, w: number, h: number): void;
  ink(state?: PlateState): number;
  destroy(): void;
}
export function createPlates(options: { canvas: HTMLCanvasElement; look?: Partial<PlateLook>; makeCanvas?(): HTMLCanvasElement; rendererOptions?: any }): Plates;
