// Types for fried-mesh.js, for consumers written in TypeScript.
type V3 = readonly number[];
/** A model: triangles in flat lists. Y is up. */
export interface Mesh {
  name: string;
  triangles: number;
  /** Nine numbers a triangle: x, y, z of each corner. */
  positions: Float32Array;
  /** Three numbers a triangle: the way it faces. */
  normals: Float32Array;
  min: number[];
  max: number[];
  /** Where each corner lies in a picture, two numbers a corner (fried-maps). */
  uv?: ArrayLike<number>;
  /** For fried-card: once a mesh has one, it alone says whether its corners changed: another value whenever they do. */
  stamp?: any;
}
/** What of a mesh is needed to draw it. */
export interface MeshShape { triangles: number; positions: Float32Array; normals: Float32Array; uv?: ArrayLike<number>; stamp?: any }
export function createMesh(positions: ArrayLike<number>, options?: { name?: string; uv?: ArrayLike<number> | null }): Mesh;
/** From a printer's file, Z up in it unless `up: "y"`. Throws if the bytes are no STL. */
export function readStl(bytes: string | Uint8Array | ArrayBuffer | ArrayBufferView, options?: { up?: "z" | "y" }): Mesh;
export function writeStl(mesh: Mesh, options?: { up?: "z" | "y"; name?: string }): Uint8Array;
/** `closed`: every edge belongs to exactly two triangles; only then is `volume` right. */
export interface MeshInfo { triangles: number; min: number[]; max: number[]; size: number[]; centre: number[]; radius: number; volume: number; area: number; closed: boolean }
export function meshInfo(mesh: Mesh): MeshInfo;
/** Degrees turned to after `seconds`, in steps of `step` degrees, `fps` of them a second. `smooth`: fried-smooth's setting. */
export function stepAngle(seconds: number, options?: { step?: number; fps?: number; smooth?: { readonly value: number; steps(time: number, rate: number): number } | null }): number;
/** Grain that lies on the ground, 0 to 1, at (x, y, z), `away` from the eye: patches that get larger farther off, one by one and not all at a line. high: other grain every 1 / high upwards. fried-card's `rules` have the same. */
export function groundGrain(x: number, y: number, z: number, away: number, high?: number): number;
export interface MeshCamera { pos: V3; look: V3; /** Degrees from top to bottom (40). */ fov?: number }
/** Round a model's middle, far enough off that all of it fits. `info`: meshInfo's. */
export function orbitCamera(info: { centre: V3; radius: number }, options?: { yaw?: number; pitch?: number; fov?: number; margin?: number; cols?: number; rows?: number; aspect?: number }): { pos: number[]; look: number[]; fov: number };

export interface MeshModel {
  mesh: MeshShape;
  /** 0xRRGGBB. */
  color?: number;
  /** Its characters, from dark to light. */
  ramp?: string | readonly (string | number)[];
  /** What `ids` says of it (its place in the list plus one). A name is given a number. */
  id?: number | string;
  /** It shines: as bright as its colour, whatever the light. `ch`: the character for it. */
  emit?: boolean | { ch?: string | number } | null;
  /** fried-maps' createMaps. */
  maps?: { ready(): boolean } | null;
  /** The same mesh as it was made, for one that moves: its pictures go with it. */
  rest?: MeshShape | null;
  /** false: it throws no shadow. */
  shadow?: boolean;
  /** How much it reflects, 0 to 1 (fried-reflections); false: rain doesn't wet it either. */
  reflect?: number | boolean;
  /** Water: how high its waves go, 0 to 1. */
  ripple?: number;
}
export interface MeshLight { p: V3; /** Three numbers from 0 to 1, or 0xRRGGBB. */ col?: V3 | number; power?: number; /** How far it reaches. */ r?: number; wrap?: number; /** It throws shadows (fried-shadows). */ shadows?: boolean }
export interface MeshScene {
  camera: MeshCamera;
  meshes?: readonly MeshModel[];
  /** `dir`: the way the light goes. */
  sun?: { dir: V3; col?: V3 | number; power?: number } | null;
  lights?: readonly MeshLight[];
  ambient?: V3;
  /** Lines where a model ends and along its folds (true). */
  outline?: boolean;
  /** Degrees between two faces that make a line of an edge (40; 0 for none). */
  creases?: number;
}
/** A character as `pick` is handed it: the same object each time, filled in anew. What is written into it stays for the ground colour. */
export interface MeshCell { x: number; y: number; /** 0 dark, 1 full light. */ tone: number; light: number[]; albedo: number; ramp: string | readonly (string | number)[]; ch: number; emit: number; own: number; fade: number; grain: number }
/** A look of fried-look's, as far as this needs it. */
export interface MeshLook { readonly ground: number; readonly mono: boolean; bare(...cell: any[]): { ch: number; fg: number }; cell?(...cell: any[]): { ch: number; fg: number }; drawn(...ink: any[]): number; shine(emit: number): number }
/** fried-grid's grid, as far as this needs it. */
export interface MeshGrid { cols: number; rows: number; set(x: number, y: number, ch: any, fg?: number, bg?: number): any }
export interface MeshOptions {
  /** The rows of the grid that the picture goes into (all). */
  top?: number; rows?: number;
  /** How much higher than wide a character is (2.1). */
  aspect?: number;
  look?: MeshLook | null;
  /** The character and the inks, in place of the look's. */
  pick?: (cell: MeshCell) => { ch: number | string; fg: number; bg?: number };
  /** The game's fried-backing setting. */
  backing?: { readonly on: boolean; behind(albedo: number, tone?: number, light?: any): number } | null;
  edgeInk?: (fg: number, albedo: number, fade: number) => number;
  ground?: number;
  /** 0 to 1 for a character, for what isn't even. */
  grain?: (x: number, y: number) => number;
  /** Only faces that are turned to the eye. */
  cull?: boolean;
  fade?: number;
  /** false: every model without its maps. */
  maps?: boolean;
  /** How many shades light has (10 on models with maps, as it falls on the others; 0 is smooth). */
  steps?: number;
  /** fried-shadows' createShadows. */
  shadows?: { cast(...picture: any[]): any } | null;
  /** fried-reflections' createReflections. */
  reflections?: { cast(...picture: any[]): any } | null;
  /** The grid shows this part of a picture that is `cols` x `rows`. */
  part?: { x: number; y: number; cols: number; rows: number } | null;
  /** Only the characters that aren't 0 here. */
  only?: ArrayLike<number> | null;
  /** The `depth` of a picture by the same camera: only what is nearer is drawn, and the rest is left transparent. */
  before?: ArrayLike<number> | null;
}
export interface MeshRenderer {
  /** `triangles`: how many show in at least one character. */
  render(grid: MeshGrid, scene: MeshScene, options?: MeshOptions): { cells: number; hits: number; triangles: number };
  /** How far off each character's surface is, row by row (Infinity: nothing). null before the first picture. */
  readonly depth: Float32Array | null;
  /** Which model each character shows, by its `id` (0: nothing). null before the first picture. */
  readonly ids: Int32Array | null;
}
/** `defaults`: options that every picture starts from. */
export function createMeshRenderer(defaults?: MeshOptions): MeshRenderer;
/** Empties the characters of `grid` that something stands before. Returns how many. */
export function hideBehind(grid: { n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array }, at: ArrayLike<number>, depth: ArrayLike<number>, slack?: number): number;
