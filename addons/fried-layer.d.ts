// Types for fried-layer.js, for consumers written in TypeScript.
/** What a layer needs of a renderer: fried-grid's createGridRenderer gives all of it. */
export interface LayerRenderer {
  resize(cols: number, rows: number, cssWidth: number, cssHeight: number, dpr?: number): unknown;
  scroll?(dx: number, dy?: number): void;
  [more: string]: any;
}
export interface Layer<R extends LayerRenderer = LayerRenderer> {
  readonly renderer: R;
  /** How far the sheet goes for each character of the camera; [across, down] for one of each. May be changed. */
  speed: number | readonly number[];
  /** How big its grid has to be: the view and one character more. */
  readonly cols: number;
  readonly rows: number;
  /** The world's character in the sheet's top left corner. */
  readonly x: number;
  readonly y: number;
  /** Where the canvas lies now, in CSS pixels: 0 or less. */
  readonly left: number;
  readonly top: number;
  /** For a view of w by h CSS pixels and characters of about cw by ch. screen: device pixels to a CSS pixel; sharp: those the picture is drawn in, when fewer. */
  fit(w: number, h: number, cw: number, ch: number, screen?: number, sharp?: number): Layer<R>;
  /** Slides the sheet to the camera's top left corner, in characters of the world. True when a new sheet is due. */
  at(x: number, y?: number): boolean;
}
export function createLayer<R extends LayerRenderer>(options: { renderer: R; canvas: HTMLCanvasElement | readonly HTMLCanvasElement[]; speed?: number | readonly number[] }): Layer<R>;
