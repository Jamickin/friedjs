// Types for fried-card.js, for consumers written in TypeScript.
type V3 = readonly number[];
/** fried-grid's grid, as far as this needs it. */
export interface CardGrid { cols: number; rows: number; n: number; ch: Uint32Array; fg: Uint32Array; bg: Uint32Array; [more: string]: any }
/** fried-mesh's own. `id` has to be a number for `ids` to give it back. */
export interface CardModel { mesh: { triangles: number; positions: Float32Array; normals: Float32Array; /** Once a mesh has one, it alone says whether its corners changed: another value whenever they do. */ stamp?: any; [more: string]: any }; color?: number; ramp?: string | readonly (string | number)[]; id?: any; emit?: any; /** fried-maps' createMaps. */ maps?: any; /** The same mesh as it was made, for one that moves: its pictures go with it. */ rest?: any; /** false: it throws no shadow. */ shadow?: boolean; /** How much it reflects, 0 to 1 (`fried-reflections`); false: rain doesn't wet it either. */ reflect?: number | boolean; /** Water: how high its waves go, 0 to 1. */ ripple?: number }
export interface CardScene {
  camera: { pos: V3; look: V3; fov?: number };
  meshes: readonly CardModel[];
  sun?: { dir: V3; col?: V3 | number; power?: number };
  lights?: readonly { p: V3; col?: V3 | number; power?: number; r?: number; /** It throws shadows (`fried-shadows`); where none says so, the first ones do. */ shadows?: boolean }[];
  ambient?: V3;
  outline?: boolean;
  creases?: number;
}
/** Ids from `from` up to, but not with, `to`. */
export interface CardLift { from: number; to: number; least: number; times: number }
export interface CardBreath { from: number; to?: number; within?: number }
export interface CardRules {
  from?: number;
  evenly?: number;
  high?: number;
  air?: { from?: number; over: number; keep?: number };
  veil?: { from: number; to: number };
  beam?: { at: V3; way: V3; reach: number; wide: number; spread: number; under?: number; times: number };
  height?: { at: number; over: number };
  lift?: CardLift | readonly CardLift[];
  band?: { ramp: readonly (string | number)[]; from?: number; over?: number; lit?: number; times?: number };
  breath?: CardBreath | readonly CardBreath[];
  /** The uniforms of the game's own `pick` and `sky`, by name. */
  own?: { [name: string]: number | boolean | ArrayLike<number> | readonly V3[] | CardPicture };
}
/** A picture for a `sampler2D`: one to four numbers a point, its first row first. */
export interface CardPicture { width: number; height: number; data: Uint8Array | Uint8ClampedArray | Float32Array; smooth?: boolean; repeat?: boolean; stamp?: any }
/** CSS pixels. `grow`: out from `at`, by that part of the picture; `by`: along a way. */
export interface CardBlur { at?: V3 | null; grow?: number; by?: V3; clear?: number; full?: number; much?: number; middle?: number; ground?: number | null; gain?: number | null; taps?: number }
export interface CardOptions {
  /** A look of fried-look's. */
  look: any;
  /** The game's fried-backing setting. */
  backing?: any;
  ground?: number;
  cull?: boolean;
  fade?: number;
  small?: { per: number; from?: number; to?: number; more?: number; outline?: boolean; creases?: number } | null;
  behind?: CardGrid | null;
  layer?: { meshes: readonly CardModel[]; blur?: CardBlur | null } | null;
  over?: CardGrid | { grid: CardGrid; at: Float32Array } | null;
  blur?: CardBlur | null;
  ask?: boolean | "colours";
  rules?: CardRules;
  /** false: every model without its maps. */
  maps?: boolean;
  /** How many shades light has: 10 on models with maps, as it falls on the others; 0 is smooth. */
  steps?: number;
  /** fried-shadows' createShadows. */
  shadows?: any;
  /** fried-reflections' createReflections. */
  reflections?: any;
}
/** `say`: a sentence for the page. `more`: what there is to know, in lines to copy. `times`: how often in a row it was this. */
export interface CardTrouble { say: string; more: string; times: number }
/** What `render` and `draw` throw where the card won't do it. */
export interface CardRefusal extends Error { say: string; more: string }
export interface CardSeen { cols: number; rows: number; depth: Float32Array; ids: Int32Array; fg: Uint32Array | null; bg: Uint32Array | null; eye: { project(p: V3): number[] | null; [more: string]: any }; picture: number }
export interface CardRenderer {
  resize(cols: number, rows: number, cssWidth: number, cssHeight: number, ratio?: number): boolean;
  /** false: this picture wasn't drawn (no size yet, the card's memory is lost, or it refused once): draw it the other way and ask again at the next. What is no use to ask again is thrown: a `CardRefusal`. */
  render(scene: CardScene, options: CardOptions): boolean;
  draw(grid: CardGrid, options?: { small?: any; blur?: CardBlur | null; over?: CardGrid | { grid: CardGrid } | null }): boolean;
  again(): boolean;
  hides(p: V3, slack?: number): boolean;
  /** Part of a picture in `rules.own` was written to. */
  put(picture: CardPicture, x?: number, y?: number, width?: number, height?: number): void;
  glyph(ch: string | number): number;
  ramp(list: string | readonly (string | number)[]): number;
  finish(): Uint8Array;
  destroy(): void;
  readonly last: CardSeen | null;
  readonly picture: number;
  readonly lost: boolean;
  /** What went wrong last. */
  readonly trouble: CardTrouble | null;
  /** Extras that the card didn't do and that are left out since, by the names of `render`'s options: `["maps"]`. */
  readonly without: readonly string[];
  /** Those once more, from the next picture on. */
  retry(): void;
  readonly cell: { w: number; h: number };
  readonly name: string;
  readonly stats: { triangles: number; calls: number; moving: number; held: number };
}
/** null where the browser gives no WebGL2. */
export function createCardRenderer(options: { canvas: any; font?: string; weight?: string | number; fill?: number; pick?: string; sky?: string; makeCanvas?: (() => any) | null; changed?: (() => void) | null; fonts?: any; /** false: an extra that the card doesn't do is thrown, and not left out. */ spare?: boolean; /** true: the card's steps are made beside the page; until they are there `render` says false. */ beside?: boolean }): CardRenderer | null;
