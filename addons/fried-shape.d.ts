// Types for fried-shape.js, for consumers written in TypeScript.
/** Where something is. One of: round (`at`, `r`), a ball (`at` with a third number), a box, a stretch (`x`, `y`), drawn (`poly`), along a line; `up` is a band of heights. */
export interface ShapeData {
  at?: readonly number[]; r?: number;
  box?: readonly number[]; turn?: number;
  x?: readonly number[] | number; y?: readonly number[] | number;
  poly?: readonly (readonly number[])[];
  along?: string; from?: number; to?: number; wide?: number;
  up?: readonly number[] | number;
}
export interface Shape {
  readonly kind: "all" | "round" | "box" | "stretch" | "drawn" | "along";
  /** [x0, y0, x1, y1] */
  readonly box: readonly number[];
  readonly least: number;
  readonly up: readonly number[] | null;
  readonly ball: boolean;
  out(x: number, y?: number, up?: number): number;
  deep(x: number, y?: number, up?: number): number;
  has(x: number, y?: number, up?: number, more?: number): boolean;
  spot(next: () => number): number[] | null;
}
export function createShape(data: ShapeData, options?: { form?: string; line?: (id: string) => { points: readonly (readonly number[])[]; wide?: number } | null | undefined }): Shape;
export function shapeFault(data: ShapeData, side?: boolean): string;
export function code(...parts: (string | number)[]): number;
export function roll(a: number, b?: number, c?: number, d?: number): number;
export function dice(seed: number): () => number;
export function sin(degrees: number): number;
export function cos(degrees: number): number;
