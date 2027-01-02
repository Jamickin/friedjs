// Types for fried-far.js, for consumers written in TypeScript. Lengths are in the scene's own units.
/** What fried-mesh's createMesh and readStl give. */
export interface Mesh { name: string; triangles: number; positions: Float32Array; normals: Float32Array; min: number[]; max: number[]; /** As fried-card reads it. A plainer copy of a mesh that has one gets one of its own. */ stamp?: any }
export interface FarMesh {
  mesh: Mesh;
  color?: number;
  /** It has to be seen however far off: it is never drawn smaller than a character. */
  keep?: boolean;
  [more: string]: any;
}
export interface FarSettings {
  /** false: everything whole; only what is out of sight is left out. */
  on?: boolean;
  /** How far is drawn at all. */
  reach?: number;
  /** A piece is drawn plainer where a character is at least this wide. */
  from?: number;
  /** And plainer still each time that is `times` as wide. */
  times?: number;
  /** A face that is less than this much of a character goes. */
  small?: number;
  /** The same in fried-fine's picture of small characters. */
  tiny?: number;
  /** How much nearer than where it took a step a piece has to come to take it back: 0.15 is 15%. */
  slack?: number;
  /** How much higher or lower a floor made one piece may lie: less than what lies on it. */
  flat?: number;
  /** The same, sideways. */
  even?: number;
  /** A character's height over its width. */
  aspect?: number;
  /** How many ms in a picture may go into getting pieces ready. */
  budget?: number;
  now?: () => number;
}
/** fried-march's createCamera(camera, { cols, rows, aspect }). */
export interface FarEye { pos: readonly number[]; fw: readonly number[]; rt: readonly number[]; up: readonly number[]; focal: number; cols: number; rows: number; aspect: number }
/** fried-fine's part of a picture, in characters. */
export interface FarPart { x: number; y: number; wide: number; high: number; shows?: ((x0: number, y0: number, x1: number, y1: number, z: number) => boolean) | null }
export interface FarPiece { at: number[]; r: number; meshes: FarMesh[]; step: number; small: number }
export interface Far {
  readonly stats: { pieces: number; triangles: number; waiting: number };
  readonly settings: Required<FarSettings>;
  set(settings: FarSettings): void;
  /** The meshes for this picture, for fried-mesh's `meshes`. */
  view(eye: FarEye, options?: { reach?: number; from?: number; part?: FarPart | null }): FarMesh[];
  /** Pieces got ready before they are asked for, for a page that is loading: for `ms` at most, or all of them. Returns how many are left. */
  ready(ms?: number): number;
  /** Whether a ball round `at` can be in the picture, or in a part of it, no farther than `reach`. */
  sees(eye: FarEye, at: readonly number[], r: number, reach?: number, part?: FarPart | null): boolean;
  /** A thing that moves, ready for `of`: its meshes round (0, 0, 0). */
  piece(meshes: FarMesh[]): FarPiece;
  /** What a piece shows from `distance` away, for the game to put in its place. small: in fried-fine's picture of small characters. */
  of(piece: FarPiece, distance: number, focal: number, small?: boolean): FarMesh[];
}
export function createFar(pieces: { meshes: FarMesh[] }[], options?: FarSettings): Far;
export function sorted(mesh: Mesh, options?: { flat?: number; even?: number }): { mesh: Mesh; faces: { q: number[][]; size: number }[]; over(size: number): number };
export function veil(grid: { cols: number; fg: Uint32Array; bg: Uint32Array }, depth: ArrayLike<number>, options: { from: number; to: number; color?: number | null; steps?: number; top?: number }): void;
