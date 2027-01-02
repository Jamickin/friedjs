// Types for fried-painter.js, for consumers written in TypeScript.
import type { CardOptions, CardScene } from "./fried-card.js";
import type { MeshOptions } from "./fried-mesh.js";

export type PainterWay = "auto" | "card" | "processor";
export interface PainterFigures { /** From one picture to the next, ms. */ apart: number; /** Of the page's own time, ms. */ took: number }
export interface PainterSetup {
  /** What the processor draws on. */
  canvas: any;
  /** What the card draws on, in the same place. Left out: the processor draws everything. */
  cardCanvas?: any;
  way?: PainterWay;
  /** What `found` named on an earlier visit: it goes on without a trial first. */
  start?: "card" | "processor" | null;
  /** How long a picture may take on the processor before the card is tried, ms (6). */
  few?: number;
  /** How much sooner the other way's pictures have to come, as a part (0.15). */
  sooner?: number;
  /** How far apart pictures may come, ms, with nothing tried again (20). */
  smooth?: number;
  found?: ((way: "card" | "processor") => void) | null;
  changed?: (() => void) | null;
  /** As fried-grid's and fried-card's renderers take them. */
  font?: string; weight?: any; fill?: number; makeCanvas?: (() => any) | null; fonts?: any;
  /** The card's alone. */
  pick?: string; sky?: string; spare?: boolean;
  clock?: () => number;
  makeCard?: (options: any) => any;
}
/** What both ways take, and under `card` what only the card does. `then`: for what a game writes over the models itself, when the processor draws. */
export interface PainterOptions extends Omit<MeshOptions, "look"> {
  look?: any;
  card?: Partial<CardOptions> | null;
  then?: ((grid: any, mesh: any) => void) | null;
}
export interface Painter {
  resize(cols: number, rows: number, cssWidth: number, cssHeight: number, ratio?: number): void;
  /** The way this picture was drawn; "" before the first `resize`. */
  render(scene: CardScene, options?: PainterOptions): "card" | "processor" | "";
  way: PainterWay;
  readonly now: "card" | "processor";
  readonly settled: boolean;
  weigh(): void;
  readonly known: { processor?: PainterFigures; card?: PainterFigures };
  readonly trouble: { say: string; more: string } | null;
  readonly grid: any;
  readonly mesh: any;
  readonly plain: any;
  readonly card: any;
  destroy(): void;
}
export function createPainter(setup: PainterSetup): Painter;
