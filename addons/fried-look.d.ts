// Types for fried-look.js, for consumers written in TypeScript.
export interface LookTheme { ink: number; dim: number; faint: number; accent: number; ground: number; select: number }
export interface LookInfo { id: string; name: string; note: string; ground: number; paper: boolean; mono: boolean; lit?: boolean; ui: LookTheme }
export interface Look {
  id: string; name: string; note: string; ground: number; ink: number; paper: boolean; mono: boolean; lit: boolean; ui: LookTheme;
  bare(ramp: readonly (string | number)[], albedo: number, t: number, grain?: number, light?: readonly [number, number, number] | null): { ch: number; fg: number };
  /** The same for a cell as fried-mesh hands it to `pick`. out: filled in and returned, in place of a new object. */
  cell(cell: { ramp: readonly (string | number)[]; albedo: number; tone: number; grain: number; light?: readonly number[] | null }, out?: { ch: number; fg: number }): { ch: number; fg: number };
  drawn(albedo: number, t: number, light?: readonly [number, number, number] | null): number;
  shine(emit: number): number;
  css(): Record<string, string>;
}
export interface Cells { cols: number; rows: number; ch: Uint32Array; fg: Uint32Array; filled: Uint8Array; bg?: Uint32Array }
/** What of a fried-backing setting is needed here: createBacking gives it. */
export interface BackingLike { readonly on: boolean; behind(albedo: number, tone?: number, light?: readonly number[] | null): number }
export interface Pixels { width: number; height: number; pixels: ArrayLike<number> }
export const FONTS: readonly { id: string; name: string; css: string }[];
export const RAMPS: Readonly<Record<'plain' | 'wood' | 'wall' | 'floor' | 'cloth' | 'stone' | 'skin' | 'fur' | 'wax' | 'page' | 'leather' | 'metal' | 'dense', readonly string[]>>;
export const LOOKS: readonly LookInfo[];
export const DEFAULT_LOOK: 'scratch';
export function amber(t: number): number;
export function toneOf(light: number): number;
/** One of your own, begun from one of the four. Colours are 0xRRGGBB. */
export interface OwnLook { from?: string; ground?: number; ink?: number; ui?: Partial<LookTheme>; id?: string; name?: string; note?: string }
export function createLook(id?: string | OwnLook): Look;
export interface Box { x: number; y: number; w: number; h: number }
export function shadePixels(pixels: Pixels, opts?: { box?: Box | null }): { width: number; height: number; pixels: Int32Array };
export function pixelsToCells(pixels: Pixels, opts?: { look?: Look | string; ramp?: readonly (string | number)[] | null; light?: number; down?: number; outline?: boolean; fine?: boolean; shade?: boolean | null; box?: Box | null; backing?: BackingLike | null }): Cells;
export function fineGlyph(mask: number): string;
export function paletteRows(rows: readonly string[], palette: Readonly<Record<string, string | number>>): { width: number; height: number; pixels: Int32Array };
export function paintCells(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  cells: Cells,
  opts: { x?: number; y?: number; cw: number; chh: number; font?: string; weight?: string; ground?: number | null; groundAlpha?: number }
): void;
