// Types for fried-materials.js, for consumers written in TypeScript.
export type MaterialName = "balsa" | "cork" | "pine" | "cedar" | "oak" | "live oak" | "lignum vitae" | "cast iron" | "wrought iron" | "steel" | "bronze" | "lead" | "silver" | "gold" | "granite" | "limestone" | "brick" | "glass" | "ice" | "rubber" | "canvas" | "fresh water" | "sea water" | "olive oil" | "honey" | "mercury" | "air";
/** density and soaked kg/m³, strong Pa, tough J/m², stops J/m³, grip and bounce as fried-solid and fried-body have them. A game's own can hold anything else beside them. */
export interface Material { readonly kind?: string; readonly density: number; readonly soaked?: number; readonly strong?: number; readonly tough?: number; readonly stops?: number; readonly grip?: number; readonly bounce?: number; readonly [more: string]: unknown }
export const MATERIALS: Readonly<Record<MaterialName, Material>>;
/** What is new or different: `like` says what the rest is taken from. */
export type OwnMaterial = Partial<Material> & { like?: string };
export interface PartOfIt { density: number; grip: number; bounce: number; tough: number; stuff: string }
export interface Materials {
  get(name: string | Material): Material;
  has(name: string): boolean;
  names(kind?: string): string[];
  set(name: string, rules: OwnMaterial): Material;
  density(name: string | Material, wet?: number): number;
  part(name: string | Material, options?: { wet?: number }): PartOfIt;
  ball(name: string | Material, radius: number, options?: { wet?: number }): PartOfIt & { radius: number };
  body(name: string | Material, radius: number, options?: { wet?: number }): { radius: number; mass: number; bounce: number; grip: number };
  lies(name: string | Material, on?: string | Material, wet?: number): number;
  carries(name: string | Material, beam: { long: number; wide: number; thick: number; wet?: number }): number;
  breaks(name: string | Material, across: { wide: number; thick: number }): number;
  pierced(name: string | Material, shot: { mass: number; radius: number; speed: number }): number;
}
export function createMaterials(own?: Record<string, OwnMaterial>): Materials;
