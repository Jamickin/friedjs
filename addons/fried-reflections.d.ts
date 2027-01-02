// Types for fried-reflections.js, for consumers written in TypeScript.
type V3 = readonly number[];
/** A lamp that lays a streak on wet ground and lights nothing. */
export interface Glow {
  p: V3;
  /** 0xRRGGBB, or three numbers from 0 to 1. */
  col?: V3 | number;
  power?: number;
  r?: number;
  /** Where it shines, for one that isn't seen from behind: a headlight. */
  way?: V3 | null;
}
export interface ReflectionOptions {
  /** false: none at all (true). */
  on?: boolean;
  /** 0 dry (as it comes), 1 a downpour: what faces up gets wet, and puddles grow. */
  rain?: number;
  /** The flat things that reflect exactly, a spot on each and the way it faces; four at most (the ground at 0). None: only the sky and the lamps. */
  mirrors?: readonly { at: V3; up: V3 }[];
  /** The colours of the sky overhead and at the horizon, 0xRRGGBB (null: from the scene's light). */
  sky?: { top: number; low: number } | null;
  /** Seconds, for water that moves. */
  time?: number;
  /** From 8-bit (0) to smooth (1), as fried-smooth counts. */
  soft?: number;
  /** All of it, times this (1). */
  much?: number;
  /** How large puddles are, in the world's units (2.4). */
  size?: number;
  /** Whether what is seen in a mirror has its shadows too (false). */
  shadows?: boolean;
  /** Models that show in a mirror and aren't in the picture. */
  also?: readonly { mesh: { triangles: number; positions: Float32Array; normals: Float32Array; [more: string]: any }; [more: string]: any }[] | null;
  /** Lamps that only lay streaks, sixteen at most. */
  glows?: readonly Glow[] | null;
}
/** What fried-mesh and fried-card take as `reflections`. Every setting may be changed at any time. */
export interface Reflections extends Required<ReflectionOptions> {
  /** Of the last picture in today's way: how many mirrors were drawn, and how many characters reflect. */
  readonly stats: { views: number; characters: number };
  /** For fried-mesh and fried-card. */
  readonly out: Float64Array;
  readonly has: Int8Array;
  readonly card: { start(...picture: any[]): any; mark(model: any): number; faces: string[]; glass: string; lines: string; most: number; levels: number };
  cast(...picture: any[]): any;
  spot(...character: any[]): number;
}
export function createReflections(options?: ReflectionOptions): Reflections;
