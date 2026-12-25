// Types for fried-router.js, for consumers written in TypeScript.
import type { Cell, VNode } from "./fried.js";

export const currentRoute: Cell<string>;
export function href(path: string): string;
export const navigate: ((path: string, opts?: { replace?: boolean; keepScroll?: boolean }) => void) & { friedActionName: string };
export function linkRoute(event: MouseEvent, anchor: Element | null, origin: string): string | null;
export function routeByPath(opts?: { base?: string }): void;

export interface Route { path: string; query: Record<string, string> }
export function parseRoute(path: string): Route;

export interface RouteArgs extends Route { params: Record<string, string> }
export type RouteView = (args: RouteArgs) => VNode | string | number | boolean | null;
export function matchRoute(routes: Record<string, RouteView>, path: string): (RouteArgs & { view: RouteView; pattern: string }) | null;
export function router(routes: Record<string, RouteView>): ReturnType<RouteView>;
