// Types for fried-front.js.
import type { Loop } from "./fried-loop.js";
import type { PlateLook } from "./fried-plates.js";
/** A grid of fried-grid.js. */
export interface FrontGrid { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; set(x: number, y: number, ch: string | number, fg: number, bg?: number): void; [more: string]: any }
export type FrontValue = number | string | boolean;
export type FrontValues = Record<string, any>;
interface SettingBase {
  /** One word: what the engine calls it. */
  id: string; label?: string;
  /** A line of help, and what a screen reader says. */
  info?: string;
  /** How a value reads: "1.6", "none". `of`: all the values. */
  say?(value: any, of: FrontValues): string;
  /** A setting that stands for several: what it is now, and what choosing it changes. It isn't kept itself unless `kept` says so. */
  get?(values: FrontValues): any; set?(values: FrontValues, value: any): FrontValues; kept?: boolean;
  /** Why it does nothing just now, or "". */
  idle?(values: FrontValues): string;
}
export type FrontSetting = SettingBase & (
  /** `times`: as far from 1 to 10 as from 10 to 100. `bend`: 2 gives the low end more room. */
  | { type: "range"; min: number; max: number; default: number; step?: number; times?: boolean; bend?: number }
  | { type: "select"; options: { value: any; label: string }[]; default?: any; title?: string }
  | { type: "checkbox"; default?: boolean });
export interface FrontScene {
  buttons: { id: string; label: string; name?: string; press(): void }[];
  /** The line under the picture: what came of it. */
  says(): string;
  step(dt: number): void;
  draw(grid: FrontGrid, alpha: number): void;
  resize(cols: number, rows: number, aspect: number): void;
  /** A setting is another one now. */
  changed(): void;
  /** The last thing once more, now that a slider was let go. */
  again(): void;
  /** A finger in the picture, 0 to 1 from the top left. `down` returns whether it took hold of something. */
  down(x: number, y: number): boolean; drag(x: number, y: number): void; up(): void; tap(x: number, y: number): void;
  [own: string]: any;
}
export interface FrontVersion { id: string; of: string; name: string; set: FrontValues; on: string }
export interface FrontFile { name: string; set: FrontValues; main: string; on?: string; fried?: string }
export interface FrontPlan {
  /** The engine's word: "fall". */
  id: string; of?: string; name?: string; thing?: string;
  groups: { id: string; label?: string; settings: FrontSetting[] }[];
  sounds?: Record<string, any>;
  scene?: ((given: { front: Front; sound: any; view: FrontView }) => FrontScene) | null;
  /** The file a game imports in place of the engine, as text. */
  file?: ((version: FrontFile) => string) | null;
}
export type FrontDef = Readonly<Required<Omit<FrontPlan, "thing">> & { thing?: string; all: Map<string, any> }>;
export interface FrontView { beside: boolean; smooth: boolean; sound: boolean; slow: boolean }
/** Where versions are kept. `put` returns whether it will still be there tomorrow. */
export interface FrontShelf { readonly where: string; all(): FrontVersion[]; put(version: FrontVersion): boolean; drop(id: string): unknown }
export interface Front {
  readonly def: FrontDef; readonly shelf: FrontShelf; readonly values: FrontValues;
  get(id: string): any; set(id: string, value: FrontValue): boolean; restore(set: FrontValues): Front;
  settle(): boolean; undo(): boolean; readonly canUndo: boolean;
  changed(): FrontValues; says(set?: FrontValues): string; show(id: string, of?: FrontValues): string;
  readonly open: FrontVersion | null; readonly edited: boolean;
  versions(): FrontVersion[]; free(word?: string): string;
  save(name?: string): FrontVersion & { held: boolean }; load(which: string | FrontVersion | null): Front; remove(id: string): void;
  text(version?: FrontVersion | null): string; read(text: string): Front;
  listen(heard: (what: string) => void): () => void;
}
export function defineFront(plan: FrontPlan): FrontDef;
export function createFront(def: FrontDef, options?: { shelf?: FrontShelf; today?: () => Date }): Front;
export function readFront(def: FrontDef, text: string | object): { name: string; set: FrontValues };
export function memoryShelf(list?: FrontVersion[]): FrontShelf;
export function browserShelf(key: string, storage?: Pick<Storage, "getItem" | "setItem">): FrontShelf;
export function fileName(name: string): string;
export function placeOf(setting: any, value: number): number;
export function valueAt(setting: any, place: number): number;
export type FrontLook = PlateLook;
export const FRONT_LOOK: Readonly<FrontLook>;
export interface FrontScreen {
  fit(): void; redraw(): void; remove(): void;
  /** Says something in the line under the picture for a moment. */
  tell(text: string, seconds?: number): void;
  readonly front: Front; readonly scene: FrontScene; readonly view: FrontView; readonly loop: Loop; readonly ptr: any; readonly gui: any; readonly sound: any;
  readonly hud: FrontGrid; readonly plate: FrontGrid; readonly grid: FrontGrid; readonly box: any; readonly over: string;
  /** The ornate look, on or off while it runs. */
  ornate: boolean;
}
export function createFrontScreen(options: {
  front: Front; picture: HTMLCanvasElement; metal: HTMLCanvasElement; words: HTMLCanvasElement; size(): { w: number; h: number; dpr: number };
  look?: Readonly<FrontLook>;
  /** Finer metal, a stone to hold each slider by, and buttons that say by their look whether they are chosen, under the mouse or off. */
  ornate?: boolean;
  /** Puts a line of text on the clipboard; without it there is no copy button. */
  copy?: ((text: string) => unknown) | null;
  /** After a version was saved. */
  after?: ((version: FrontVersion & { held: boolean }) => void) | null;
  clock?(): number; loopOptions?: any; pointerOptions?: any; rendererOptions?: any; soundOptions?: any;
}): FrontScreen;
