// Types for fried-board.js, for consumers written in TypeScript.
type V3 = readonly number[];
/** fried-smooth's setting. */
export interface BoardSmooth { readonly value: number; steps(time: number, rate: number): number }
/** A word as the board writes it: the numbers of its signs, how many, and how many dots wide it is. */
export interface BoardWord { readonly signs: Uint8Array; readonly n: number; readonly wide: number; readonly text: string }
/** In the canvas's own pixels. `z`: how far off; `unit`: how many of them go into 1 of the world there. One object, used again for the next. */
export interface BoardSpot { x: number; y: number; z: number; unit: number }
export interface BoardPiece { on?: boolean; draw(time: number): void; /** Called in place of `draw` while `on` is false. */ skip?(): void }
export interface BoardOptions { canvas: any; smooth?: BoardSmooth | null; calm?: boolean; loud?: number; edge?: number; font?: string; makeCanvas?: () => any }
export interface Board {
  /** null: 12 steps a second, in whole dots. */
  smooth: BoardSmooth | null;
  /** Nothing jumps, grows, shakes or climbs. */
  calm: boolean;
  /** 0 to 1: how much is said. */
  loud: number;
  on: boolean; edge: number;
  /** CSS pixels. */
  readonly width: number; readonly height: number; readonly ratio: number;
  resize(width: number, height: number, dpr?: number): boolean;
  look(camera: { pos: V3; look: V3; fov?: number }, size?: { cols: number; rows: number; aspect?: number } | null): void;
  flat(x: number, y: number, unit: number): void;
  project(x: number, y: number, z: number | null): BoardSpot | null;
  beat(time: number): number;
  word(text: string): BoardWord;
  color(color: number): number;
  dot(css: number): number;
  letter(sign: number, x: number, y: number, k: number, color: number, stage?: number): number;
  write(word: BoardWord, x: number, y: number, k: number, color: number, stage?: number): number;
  number(n: number, x: number, y: number, k: number, color: number, stage?: number): number;
  digits(n: number): number;
  box(x: number, y: number, w: number, h: number, color: number): void;
  fade(seen: number): void;
  touch(x0: number, y0: number, x1: number, y1: number): void;
  add<P extends BoardPiece>(piece: P): P;
  draw(time: number): void;
  ready(words: readonly (readonly [text: string, size?: number, color?: number])[]): void;
  readonly made: { letters: number; sheets: number };
  destroy(): void;
}
/** In how many stages a letter falls apart. */
export const STAGES: number;
/** Steps a second at 8-bit. */
export const BEATS: number;
/** The number of the sign between a word and how many of it there were. */
export const TIMES_SIGN: number;
export function spell(text: string): BoardWord;
export function wideOf(sign: number): number;
export function dotOf(board: Board, size: number): number;
export function createBoard(options: BoardOptions): Board;
export interface Signs extends BoardPiece { on: boolean; put(text: string, x: number, y: number, size?: number, color?: number, align?: "left" | "middle" | "right", number?: number | null): void }
export function createSigns(board: Board): Signs;
export interface Pins extends BoardPiece { on: boolean; put(x: number, y: number, z: number | null, sign?: string, color?: number, size?: number): void }
export function createPins(board: Board): Pins;
