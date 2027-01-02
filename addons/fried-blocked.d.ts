// Types for fried-blocked.js, for consumers written in TypeScript.
import type { KindSize, Thing, World, WorldLine } from "./fried-world.js";
/** deep: how far in. ux, uy: the shortest way out. One of `thing` and `line` is what it is. */
export interface Hit { deep: number; ux: number; uy: number; thing: Thing | null; line: WorldLine | null }
export interface Blocked { at(x: number, y?: number, up?: number): Hit | null }
export function createBlocked(world: World, options?: { cell?: number; solid?: ((kind: KindSize, thing: Thing) => boolean | string | undefined) | null }): Blocked;
