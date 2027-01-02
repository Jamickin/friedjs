// Types for fried-camera.js, for consumers written in TypeScript.
/** A place. In 3D x, y, z (y left out: the ground there); on a flat map x and y. */
export interface CameraPlace { x?: number; y?: number | null; z?: number }
/** A thing with a place of its own, read anew in every picture. */
export interface CameraThing { x: number; y?: number | null; z?: number }
/** How a place is seen. What is left out stays as it is. */
export interface CameraView {
  /** How far off the eye is from it. */
  away?: number;
  /** Instead: how many CSS pixels go into 1 of the world there. The one to use on a flat map. */
  unit?: number;
  /** Instead: how much of the world the picture is wide there. */
  wide?: number;
  /** Instead: 0 at its farthest, 1 at its nearest. */
  zoom?: number;
  /** Degrees round it, 0 in front. */
  yaw?: number;
  /** 90 straight down, 20 low over the ground. */
  tilt?: number;
  fov?: number;
}
export interface CameraMove extends CameraView {
  /** How long it takes; 0 is at once. Left out: as long as such a way takes. */
  seconds?: number;
  /** false: a long way isn't flown higher up. */
  rise?: boolean;
  /** false: `back` doesn't come back to what was before this. */
  note?: boolean;
  /** At the end, or with false when somebody took over on the way. */
  done?: ((there: boolean) => void) | null;
}
export interface CameraFollow extends Omit<CameraMove, "yaw"> {
  /** A number, or a function for one that turns with the thing. */
  yaw?: number | (() => number);
  /** Pulled, it turns round the thing instead of letting go. */
  keep?: boolean;
  /** Looks so many seconds ahead of where it goes. */
  ahead?: number;
  /** So much above the thing. */
  up?: number;
}
export interface CameraSmooth { frame(time: number, rate?: number): number | null }
/** Settings that can be changed at any time, by the same names on the camera. */
export interface CameraSettings {
  /** How close it goes, and how far (flat: CSS pixels to 1 of the map, near being the more). */
  near: number; far: number;
  /** How low and how high it can be tilted, degrees. */
  low: number; high: number;
  /** How many degrees lower it stands at its nearest than at its farthest. */
  lean: number;
  /** The land it stays over: least x, least z, most x, most z (flat: x and y, as atlas.box). Or a function that gives it, for how much of the world the picture is wide. */
  within: readonly number[] | ((wide: number) => readonly number[] | null) | null;
  /** 1 keeps the edge of that out of the picture, 0 lets the middle go up to it. */
  inside: number;
  ground: number | ((x: number, z: number) => number);
  /** How far above the ground the eye stays. */
  clear: number;
  /** What is under a place on the screen: how far off it is, or where; null for the ground. */
  pick: ((px: number, py: number) => number | { x: number; y: number; z: number } | null) | null;
  /** Seconds: how closely it follows a finger, and how long it runs on when let go. */
  hand: number; fling: number;
  /** Less motion: nothing runs on or shakes, and `go` is there at once. */
  calm: boolean;
  /** A fried-smooth setting, or null for every picture. */
  smooth: CameraSmooth | null;
}
export interface CameraOptions extends Partial<CameraSettings>, CameraPlace, Omit<CameraView, "zoom" | "wide"> {
  /** A flat map, and which way y grows on it. Left out: 3D. */
  flat?: "up" | "down" | null;
  width?: number; height?: number;
}
export interface GameCamera extends CameraSettings {
  /** For the renderers. The same object in every picture. */
  readonly camera: { pos: number[]; look: number[]; fov: number };
  before: (() => void) | null;
  readonly x: number; readonly y: number; readonly z: number;
  readonly away: number; readonly unit: number; readonly wide: number; readonly zoom: number;
  readonly yaw: number; readonly tilt: number; readonly fov: number;
  readonly width: number; readonly height: number; readonly flat: "up" | "down" | null;
  readonly moving: boolean; readonly going: boolean; readonly following: any; readonly keeps: boolean;
  /** True if the picture is another. */
  step(dt: number): boolean;
  tick(ms: number): boolean;
  size(width: number, height: number, grid?: { cols: number; rows: number; aspect?: number } | null): boolean;
  go(to: CameraPlace | null, view?: CameraMove): GameCamera;
  put(to: CameraPlace | null, view?: CameraMove): GameCamera;
  follow(thing: CameraThing | (() => CameraThing | null), view?: CameraFollow): GameCamera;
  letGo(): GameCamera;
  frame(things: (CameraThing & { r?: number }) | readonly (CameraThing & { r?: number })[], view?: CameraMove & { pad?: number }): GameCamera;
  room(sides?: { top?: number; right?: number; bottom?: number; left?: number }): GameCamera;
  shake(strong?: number, at?: (CameraThing & { reach?: number }) | null, seconds?: number): GameCamera;
  back(view?: CameraMove): boolean;
  view(): { x: number; y: number; z: number; yaw: number; tilt: number; fov: number; away?: number; unit?: number };
  zoomBy(by: number, px?: number, py?: number, seconds?: number): GameCamera;
  zoomTo(zoom: number, px?: number, py?: number): GameCamera;
  turnBy(turn?: number, tilt?: number, seconds?: number): GameCamera;
  steer(right?: number, ahead?: number, closer?: number, turn?: number, tilt?: number): GameCamera;
  hold(): GameCamera;
  grab(px?: number, py?: number): GameCamera;
  pull(px: number, py: number, by?: number, turn?: number, tilt?: number): GameCamera;
  drop(run?: boolean): GameCamera;
  project(x: number, y?: number, z?: number): { x: number; y: number; depth: number; unit: number } | null;
  under(px: number, py: number, at?: number): { x: number; y: number; z: number } | null;
  sees(x: number, y: number, z?: number, r?: number): boolean;
  stage(edges: readonly number[], was?: number, at?: number): number;
  edge(): { x: number; y: number; unit: number };
  toMap<V extends { cols: number; turn: number; zoomTo(unit: number): any; look(x: number, y: number): any }>(view: V): V;
}
export function createGameCamera(options?: CameraOptions): GameCamera;
