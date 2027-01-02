// Types for fried-comic.js, for consumers written in TypeScript.
import type { Board, BoardPiece } from "./fried-board.js";
import type { Pops, PopWay, Trails } from "./fried-pops.js";
export type ComicKind = "hit" | "break" | "splash" | "blast" | "burn" | "crackle" | "douse" | "roll" | "shot" | "fly" | "fall";
/** Words from soft to loud, and how they look. */
export interface ComicWords { words: readonly string[]; color: number; way: PopWay; long: number; /** The letter of a trail that comes again. */ stretch?: string }
/** By a material of fried-materials, its kind, or `any`. `from`, `to`: joules of the first word and the last. */
export type ComicRow = { readonly from: number; readonly to: number } & { readonly [stuff: string]: ComicWords | number };
export const COMIC: Readonly<Record<ComicKind, ComicRow>>;
export const COMIC_KINDS: readonly ComicKind[];
export interface ComicRules { tall: number; big: number; quiet: number; slow: number; fast: number; air: number; lull: number }
export const COMIC_RULES: Readonly<ComicRules>;
/** A game's own: false is silence, a list only other words. */
export type OwnWords = { [what: string]: false | { from?: number; to?: number; [stuff: string]: false | string | readonly string[] | Partial<ComicWords> | number | undefined } };
export interface ComicOptions { words?: OwnWords | null; rules?: Partial<ComicRules> | null; materials?: any; foley?: any; pops?: Pops | null; trails?: Trails | null; most?: number; trail?: number }
export interface Comic extends BoardPiece {
  on: boolean;
  /** Whether `foley` is heard. */
  sound: boolean;
  readonly pops: Pops; readonly trails: Trails;
  /** May be changed at any time. */
  readonly rules: ComicRules;
  happens(what: string, x: number, y: number, z: number | null, energy: number, stuff?: string | null, hard?: number, mass?: number): boolean;
  shot(key: any, x: number, y: number, z: number | null, energy: number, what?: string): boolean;
  fly(key: any, x: number, y: number, z: number | null): void;
  landed(key: any): void;
  touch(a: any, b: any, hit: { x: number; y: number; hard: number; energy: number; partA: any; partB: any }): void;
  broke(pieces: readonly any[], hit: { x: number; y: number; hard: number }): void;
  blast(blast: { x: number; y: number; power: number }): void;
  water(list: readonly any[], liquid?: string | null): void;
  moves(list: readonly any[]): void;
  fire(world: { readonly cols: number; readonly burning: number; readonly ticks: number; readonly happened: { readonly caught: readonly number[]; readonly doused: readonly number[] } }, place: (x: number, y: number) => { x: number; y: number; z?: number | null }): void;
  say(words: OwnWords | null): void;
  clear(): void;
}
export function createComic(board: Board, options?: ComicOptions): Comic;
