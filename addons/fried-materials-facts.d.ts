// Types for fried-materials-facts.js, for consumers written in TypeScript.
import type { MaterialName } from "./fried-materials.js";
/** `low` and `high` are NaN where only one figure was found. `from`: keys of SOURCES. */
export interface Fact { readonly how: "measured" | "worked out" | "estimate"; readonly low: number; readonly high: number; readonly from: readonly string[]; readonly note: string }
export const SOURCES: Readonly<Record<string, { title: string; url: string }>>;
export const FACTS: Readonly<Record<MaterialName, Readonly<Record<string, Fact>>>>;
