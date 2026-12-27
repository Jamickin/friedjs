// Types for fried-gilt.js.
import type { Point, Relief } from "./fried-ornate.js";
export type GiltFrame = "heavy" | "medium" | "light" | "plaque" | "tag" | "seal";
export type GiltMark = "go" | "more" | "less" | "x";
export type Strand = readonly (readonly [number, number, number])[];
export const GILT_FRAMES: Record<GiltFrame, { corner: number; edge: number; over: number }>;
export const GILT_BAR: { wide: number; tall: number };
export const GILT_MARK: { wide: number; tall: number };
export const GILT_WALL: { tall: number; parts: number };
export function frameMetal(weight: GiltFrame, ornate?: boolean): Relief;
export function barMetal(ornate?: boolean): Relief;
export function ruleMetal(width: number, tall?: number): Relief;
export function markMetal(kind: GiltMark): Relief;
export function wallMetal(width: number, part?: number): Relief;
export function weave(relief: Relief, strands: readonly Strand[], opts?: { r?: number; gap?: number; high?: number }): Relief;
export function plait(x: number, y0: number, y1: number, opts?: { wide?: number; turn?: number; count?: number }): [number, number, number][][];
export function knot(x: number, y: number, size: number, loops?: number): [number, number, number][][];
export interface MetalLook {
  /** Dark to bright, 0xRRGGBB. */
  inks: readonly number[]; ground?: number;
  /** A character's width in CSS pixels, half its height. */
  cell?: number;
  /** How much of an ink is in the dark behind it, or null for none. */
  dark?: number | null;
  ratio?: number; font?: string; weight?: string; open?: boolean;
}
export function drawMetal(canvas: HTMLCanvasElement, metal: Relief, look: MetalLook): { cell: number; ratio: number } | null;
export function metalPicture(metal: Relief, look: MetalLook): { url: string; wide: number; tall: number; cell: number; ratio: number } | null;
export function framePicture(weight: GiltFrame, look: MetalLook, opts?: { ornate?: boolean; solid?: readonly [number, number] | null }): string | null;
export interface GiltLook {
  inks: readonly number[]; lit?: readonly number[]; ground?: number; solid?: number; ornate?: boolean; cell?: number;
}
export interface Gilt {
  vars(): string;
  apply(scope?: string, id?: string): boolean;
  wallPart(canvas: HTMLCanvasElement, width: number, part: number, opts?: { strength?: number; ratio?: number }): { cell: number; ratio: number } | null;
}
export function createGilt(look: GiltLook): Gilt;
export function giltRules(scope?: string, drawn?: string): string;
export function letterMetal(text: string, opts?: { size?: number; most?: number; font?: string; least?: number }): Relief | null;
export interface GaugeLook { fill: number; ink: number; inks: readonly number[]; ground?: number; tick?: number }
export function paintGauge<G extends { cols: number; rows: number; clear(ch?: string | number, fg?: number, bg?: number): unknown; set(x: number, y: number, ch: string, fg: number, bg?: number): void }>(grid: G, look: GaugeLook): G;
export function drawGauge(canvas: HTMLCanvasElement, look: GaugeLook & { width: number; rows?: number; cell?: number; ratio?: number; font?: string }): boolean;
export type { Point };
