// Types for fried-camera-hands.js, for consumers written in TypeScript.
import type { GameCamera } from "./fried-camera.js";
export interface HandsSettings {
  /** Whether fingers, the mouse and the keys may turn, and tilt. */
  turn: boolean; tilt: boolean;
  /** How much zoom a pinch gives: 1 as the fingers say. */
  strength: number;
  /** How much closer two quick taps go; 0: they are two taps for the game. */
  twice: number;
  /** How much a notch of the wheel zooms; 0: the wheel is the game's. */
  wheel: number;
  keys: boolean;
}
export interface HandsOptions extends Partial<HandsSettings> {
  /** false leaves this press to the game. `p` is what `toLocal` gives. */
  takes?: ((p: any, press: any) => boolean | void) | null;
  /** Client pixels to CSS pixels of the picture, and whatever else the game wants in `p`. */
  toLocal?: ((clientX: number, clientY: number, element: any) => { x: number; y: number; [more: string]: any }) | null;
  now?: () => number;
  onTap?: (p: any, press: any, event: any) => void;
  /** Two quick taps, in place of going closer. If it gives back false, the camera goes closer after all. */
  onTwice?: (p: any, press: any, event: any) => boolean | void;
  onHold?: (p: any, press: any) => void;
  /** And the rest of createPointer's options. */
  [more: string]: any;
}
export interface CameraHands {
  readonly ptr: any;
  /** For the element: `ui("canvas", { ...hands.props })`. */
  readonly props: Record<string, (event: any) => void>;
  /** A keydown or keyup. True if it was the camera's. */
  key(event: any): boolean;
  release(): void;
  readonly set: HandsSettings & { /** false leaves everything to the game. */ on: boolean };
  readonly busy: boolean;
  /** Listens on the element, and for keys on its window. Returns what stops it. */
  attach(element: any, win?: any): () => void;
}
export function createCameraHands(camera: GameCamera, options?: HandsOptions): CameraHands;
