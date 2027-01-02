// Types for fried-shipyard.js, for consumers written in TypeScript.
import type { MaterialName } from "./fried-materials.js";
/** A place in her own frame, metres: x from stern to bow, y up, z to starboard. */
export type ShipPoint = readonly number[];
/** What a part does. "skin", "deck", "wall" and "keel" carry her; anything else doesn't. */
export type PartRole = "skin" | "deck" | "wall" | "keel" | "rail" | "mast" | "sail" | "load" | "crew" | (string & {});
export interface PartBase {
  name?: string; group?: string; role?: PartRole;
  /** A name in fried-materials, or in the table of your own that `readShip` is given. */
  stuff: MaterialName | (string & {});
  /** The same again on the other side. */
  mirror?: boolean;
  /** kg, where it isn't a box of its stuff. */
  mass?: number;
  /** m³ of water it pushes away. */
  bulk?: number;
  /** J that it takes to get it loose, when that is less than its seams would take. */
  held?: number;
  /** It comes loose when her mast points less than this upwards: 1 upright, 0 on her side. */
  lean?: number;
  /** It floats out of a flooded hold. */
  drifts?: boolean;
  /** Nothing bumps into it. */
  light?: boolean;
  /** Shot flies by it. */
  thin?: boolean;
  /** It stands on the ground and never moves. */
  fixed?: boolean;
  /** 0xRRGGBB */
  color?: number;
  mark?: number;
}
/** A stretch of planking: four corners on the outside, round about. `fill`: how much of its thickness is wood, 1 for all of it. */
export interface PanelPart extends PartBase { panel: readonly [ShipPoint, ShipPoint, ShipPoint, ShipPoint] | readonly ShipPoint[]; thick: number; fill?: number; beam?: undefined; block?: undefined }
/** A keel, a mast: from one end to the other. `tip`: how wide it is at the far end. */
export interface BeamPart extends PartBase { beam: readonly [ShipPoint, ShipPoint] | readonly ShipPoint[]; wide: number; high: number; tip?: number; panel?: undefined; block?: undefined }
/** A gun, a cask: its middle, and its size along x, up and across. */
export interface BlockPart extends PartBase { block: ShipPoint; size: ShipPoint; panel?: undefined; beam?: undefined }
export type ShipPart = PanelPart | BeamPart | BlockPart;
/** A ship, a raft, a wharf: plain data. */
export interface ShipList {
  name?: string; format?: 1; parts: readonly ShipPart[];
  /** Ways in that are always open. */
  hatches?: readonly { at: ShipPoint; /** m² */ area: number }[];
  ropes?: readonly { from: ShipPoint; to: ShipPoint; /** N */ strong?: number; /** m */ long?: number }[];
  /** Metres from stern to bow, when x = 0 is her stern; otherwise it is measured. */
  long?: number;
  /** Into how many stretches her hollow is cut; otherwise one for each two metres. */
  sections?: number;
  /** m³ a second that comes through a wall, for a metre of water against it. */
  seep?: number;
}
/** A part as a box: its middle, half its size each way, its three ways one after the other, and eight corners. */
export interface PartShape { at: number[]; half: number[]; axes: number[]; corners: number[][]; area: number; inner?: number[][] }
/** What `readShip` makes of a list: everything else about her. Launch it as often as you like. */
export interface ShipPlan {
  readonly name: string; readonly ship: ShipList;
  /** Her parts with both sides written out: the numbers of `partOf`, `mark` and `checkShip` are places in it. */
  readonly list: ShipPart[];
  readonly parts: any[]; readonly shapes: PartShape[];
  /** What holds to what, and how many J it takes to part them. */
  readonly bonds: { a: number; b: number; strong: number; at: number[] }[];
  readonly rings: { x: number; y: number; area: number; bonds: any[] }[];
  readonly skin: { section: number; at: number[]; area: number; part: number }[];
  readonly walls: { ring: number; part: number }[];
  readonly cells: { at: number[]; half: number[]; size: number; section: number; side: number }[];
  readonly holds: [part: number, cell: number, room: number][];
  readonly hatches: { at: number[]; area: number; section: number }[];
  readonly groups: Map<string, number[]>;
  readonly ropes: NonNullable<ShipList["ropes"]>;
  readonly sections: number; readonly long: number; readonly from: number;
  /** kg */
  readonly mass: number;
  /** How far up from y = 0 the water stands on her. */
  readonly floats: number;
  /** She weighs more than she carries. */
  readonly sinks: boolean;
  /** m³ between her skin and her deck. */
  readonly hollow: number;
  readonly bends: number; readonly seep: number; readonly sleek: number;
  /** How high her lowest planks stand there, NaN where there are none; and her deck. */
  bottomAt(x: number, z: number): number; lidAt(x: number, z: number): number;
}
/** One thing that is wrong with a list. `part`: its place in `bothSides(parts)`, -1 for all of her. */
export interface ShipFault { says: string; part: number; at: number[] | null }
/** How she is put together; tuned against real ships' ends. */
export const YARD: Readonly<{ /** J for a metre of seam in oak */ seam: number; bends: number; seep: number; gap: number; layers: number; pace: number }>;
export function shapeOf(part: ShipPart, inside?: (middle: number[], out?: number[]) => number[]): PartShape;
/** The list with every `mirror`ed part written out on both sides. */
export function bothSides(parts: readonly ShipPart[]): ShipPart[];
/** Throws, in words, at the first part that can't be one. `stuff`: what createMaterials() of fried-materials gives. */
export function readShip(ship: ShipList, options?: { stuff?: any }): ShipPlan;
/** What is wrong with a list, in plain words, worst first; empty for a sound ship. */
export function checkShip(ship: ShipList, options?: { stuff?: any }): ShipFault[];
