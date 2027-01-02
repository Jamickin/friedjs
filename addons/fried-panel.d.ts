// Types for fried-panel.js, for consumers written in TypeScript.
import type { Plates } from "./fried-plates.js";
interface Common {
  /** A line or two under it. */
  about?: string;
  /** false: its value is copied, and not set again when a copied text is loaded. */
  keep?: boolean;
  /** false: using it doesn't begin a try, so the game goes on saving. For what isn't part of a game's saved state. */
  hold?: boolean;
}
// (One kind to a control: that is how an editor knows what `set` is given.)
type Kind = "switch" | "choice" | "slider" | "number" | "button" | "figure";
type Alone<K extends Kind> = { [k in Exclude<Kind, K>]?: undefined };
type Only<K extends Kind> = Alone<K> & { unset?: undefined };
export interface Switch extends Common, Only<"switch"> { switch: string; get(): boolean; set(on: boolean): void; /** What it costs, in ms a picture, where the game counts that itself. */ cost?(): number; /** The timing button tries it the other way round. */ time?: boolean }
export interface Choice<T = any> extends Common, Only<"choice"> { choice: string; of: readonly (readonly [T, string] | T)[]; get(): T; set(value: T): void; /** The timing button tries every other one, or these. */ time?: boolean | readonly T[] }
/** What any slider may have besides. */
interface Along {
  /** Moved to see what it does to the scene: the panel fades while it is in the hand, all but this one. */
  look?: boolean;
  /** Values with a word to press, under it: [[6, "dawn"], [12, "noon"]]. */
  stops?: readonly (readonly [number, string])[];
  /** The colour of the line at that value, 0xRRGGBB. */
  tint?(value: number): number;
}
export interface Slider extends Common, Along, Only<"slider"> { slider: string; min: number; max: number; step?: number; get(): number; set(value: number): void; /** How a value is written. */ say?(value: number): string; /** What it comes to after everything else has worked on it. */ real?(): number; time?: readonly number[] }
/** A slider that may also be left alone: `unset` is what that is called ("its own"). `get` gives null while it is, and `set(null)` leaves it alone again. */
export interface FreeSlider extends Common, Along, Alone<"slider"> { slider: string; min: number; max: number; step?: number; unset: string; get(): number | null; set(value: number | null): void; say?(value: number): string; real?(): number; time?: readonly (number | null)[] }
export interface NumberField extends Common, Only<"number"> { number: string; min?: number; max?: number; step?: number; get(): number; /** Called when the typing is done. */ set(value: number): void; say?(value: number): string; real?(): number; time?: readonly number[] }
export interface Button extends Common, Only<"button"> { button: string; press(): void }
export interface Figure extends Only<"figure"> { figure: string; get(): string | number }
export type Control = Switch | Choice | Slider | FreeSlider | NumberField | Button | Figure;

export interface Speed<T = number> { /** From standing still (0) to fast, with the words on the buttons. */ list: readonly (readonly [T, string])[]; get(): T; set(value: T): void; step?(): void }
export interface Try { name: string; /** Controls by their words ("Shadows", or "Heading/Shadows"), and the value each gets. */ set?: Record<string, any>; /** What no control does. The game puts it back itself, in `timing.end`. */ go?(): void }
export interface Timing {
  /** The canvases a picture is made of. */
  canvases?(): unknown;
  /** Draws one picture, with the game moved on. Left out: one turn of the loop. */
  picture?(): void;
  /** Waits until all is drawn, for a renderer that has a way of its own. */
  finish?(): void;
  start?(mode: "cost" | "smooth"): void;
  end?(): void;
  /** Before each try: back to the start line. */
  again?(): void;
  tries?: readonly Try[];
  /** While it runs in real time, at every picture: the game's own hands on the wheel. t: seconds since the try began. */
  during?(t: number, name: string): void;
  /** What the last picture took, by its parts: { "worked out": 3.1, "put up": 2.2 }. */
  parts?(): Record<string, number>;
  /** Seconds that don't count (1.5), and that do (5). */
  warm?: number;
  take?: number;
}
export interface PanelOptions {
  name?: string;
  version?: string;
  /** The game's own colours, 0xRRGGBB, as fried-grid-ui's `ui.theme`. */
  theme?: { ink?: number; dim?: number; faint?: number; accent?: number; ground?: number; select?: number } | null;
  /** `createPlates` of fried-plates.js, or a function that calls it with colours of your own: the panel can then wear worked metal. */
  plates?: ((options: any) => Plates) | null;
  /** Whether it does from the start; `panel.ornate` turns it on and off. */
  ornate?: boolean;
  font?: string | null;
  /** A fried-loop. */
  loop?: any;
  /** The game's own clock; the loop's `speed` if left out. */
  speed?: Speed<any> | null;
  /** A fried-backing setting, or anything with `on`. */
  backing?: { on: boolean } | null;
  fine?: Omit<Slider, "slider"> & { slider?: string } | null;
  /** The hour of the day in the game, 0 to 24: a slider for it (see fried-day.js). Left out, there is none. */
  hour?: Partial<Omit<Slider, "get" | "set">> & { get(): number; set(hour: number): void } | null;
  /** How things move, from in steps (0, 8-bit) to smooth (1): anything with a `value`, or a slider's `get` and `set`. Left out, there is none. */
  smooth?: { value: number } | Partial<Omit<Slider, "get" | "set">> & { get(): number; set(value: number): void } | null;
  /** How the panel fades for a slider with `look`: see fried-peek.js. */
  peek?: { least?: number; steps?: number | (() => number); time?: number; glance?: number; reducedMotion?: boolean | (() => boolean) | null };
  /** How many pictures were really drawn so far, for a game that draws only when something changed. */
  pictures?: (() => number) | null;
  figures?: (() => Record<string, string | number>) | null;
  timing?: Timing;
  /** The whole state of the game as one plain object, out and in. `load` returns false, or throws, when it won't have it. `hold(true)`: save nothing until `hold(false)`. */
  save?: { copy(): any; load(state: any): boolean | void; hold?(on: boolean): void } | null;
  /** The last try, a throw or a drive, as one small object, and that same one once more. */
  last?: { copy(): any; play(last: any): void; say?(last: any): string } | null;
  groups?: Record<string, readonly Control[]>;
  changed?: (what: string) => void;
  /** The element it is put in; the page's body. */
  into?: HTMLElement | null;
  /** On a wide screen: the side it stands on ("right"), for a game with a panel of its own. */
  side?: "left" | "right" | (() => "left" | "right");
  [forTests: string]: any;
}
export interface Cost { name: string; ms: number; /** The part before the wait: the processor's. */ own: number; /** How many pictures. */ n: number }
export interface Smooth { name: string; /** ms from one picture to the next: the usual, the one 1 in 20 goes over, the longest. */ gap: number; slow: number; longest: number; /** How many were over 50 ms. */ late: number; n: number; parts: Record<string, number> }
export interface Panel {
  readonly shown: "no" | "line" | "open";
  readonly theme: Record<string, number>;
  /** Worked metal in place of lines; needs `plates`. */
  ornate: boolean;
  /** The line at the top. */
  readonly says: string;
  /** Whether what is played now is a try, which isn't saved. */
  readonly tried: boolean;
  readonly times: (Cost | Smooth)[] | null;
  open(): void;
  /** While a try runs, its line asks first: "put back" or "keep". Returns whether it is shut. */
  close(): boolean;
  toggle(): void;
  /** Only the line at the top. */
  fold(on?: boolean): void;
  add(heading: string, controls: readonly Control[]): () => void;
  listen(options?: { key?: string | null; fingers?: number; tab?: boolean | string }): () => void;
  report(): string;
  load(text: string): { set: number; not: string[]; save: boolean };
  measure(options?: { smooth?: false }): Promise<Cost[]>;
  measure(options: { smooth: true }): Promise<Smooth[]>;
  /** The player's own game back, as it was before the first try. */
  giveBack(): boolean;
  /** The try becomes the player's own. */
  keep(): void;
  /** The last try once more. */
  again(): void;
  draw(): void;
  remove(): void;
  readonly grid: any;
  readonly gui: any;
  readonly canvas: any;
  readonly pointer: any;
}
export function createPanel(options?: PanelOptions): Panel;
export function createWait(makeCanvas?: () => any): ((canvas: any) => void) & { destroy(): void } | null;
