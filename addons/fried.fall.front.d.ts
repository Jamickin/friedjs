// Types for fried.fall.front.js.
import type { Front, FrontDef, FrontFile, FrontScene, FrontView } from "./fried-front.js";
export const FALL_FRONT: FrontDef;
export function fallFile(version: FrontFile): string;
export function createFallScene(given: { front: Front; sound: any; view: FrontView }): FrontScene;
