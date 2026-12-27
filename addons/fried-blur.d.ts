// Types for fried-blur.js, for consumers written in TypeScript.
type Vec3 = readonly [number, number, number] | readonly number[];
export interface BlurSettings {
  on?: boolean;
  /** How far the camera goes while the shutter is open, in the scene's units: its speed times that many seconds. */
  way?: Vec3;
  /** Times `way`; 0 is none. */
  amount?: number;
  /** The longest smear, in characters. */
  most?: number;
  /** 0: a smear is drawn in the thing's own glyphs. More: from this length on, in STREAKS. */
  streaks?: number;
  /** 0..1: how rough streaks lie beside each other. */
  grit?: number;
  /** [from, to]: sharp within `from` of the line ahead, all of the blur from `to` on. */
  sides?: readonly [number, number] | null;
  /** How much of the blur a place gets, 0..1. */
  share?: ((p: readonly number[], x: number, y: number) => number) | null;
}
export interface Blur extends Required<BlurSettings> {
  /** How many characters the last picture had blurred. */
  readonly count: number;
  set(settings: BlurSettings): Blur;
  /** What fried-mesh calls; not for an app. */
  spread(picture: any): boolean;
}
export function createBlur(settings?: BlurSettings): Blur;
export const STREAKS: Readonly<Record<"|" | "-" | "/" | "\\", readonly string[]>>;
