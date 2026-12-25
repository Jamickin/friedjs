// Types for fried.js, for consumers written in TypeScript.
// fried itself stays plain JavaScript. These live in types/, not beside
// fried.js, so fried's own JavaScript check keeps reading the code; a
// consumer points its bundler at fried.js and its type checker here (see
// docs/framework-api.md). tests/types.test.js checks that every name
// fried.js exports is declared here, and nothing more.

export const VERSION: string;

/** A virtual node, as ui() returns it. */
export interface VNode {
  tag: string;
  props: Props;
  children: Child[];
  key?: string | number;
}
export type Child = VNode | string | number | null | undefined | false | Child[];

/** Event handlers are on* functions; everything else is set as a property or attribute. */
export interface Props {
  key?: string | number;
  ref?: (el: HTMLElement | null) => void;
  /** fried leaves this element's children alone (set by island()). */
  own?: boolean;
  class?: string | null;
  /** Use `class`: fried sets attributes, and there is no "classname" attribute. */
  className?: never;
  /** CSS text ("color: red"), not an object. */
  style?: string | null;
  [prop: string]: unknown;
}

export interface Cell<T> { value: T }
export interface ReadCell<T> { readonly value: T }

export function state<T>(initial: T): Cell<T>;
export function store<T extends Record<string, unknown>>(initial: T): T;
export function derived<T>(deps: readonly ReadCell<unknown>[], fn: () => T): ReadCell<T>;
export function action<A extends unknown[], R>(name: string, fn: (...args: A) => R): ((...args: A) => R) & { friedActionName: string };

export function ui(tag: string, props?: Props, children?: Child[]): VNode;

export function mount(fn: () => VNode | null, el: Element): void;
export function render(): void;
export function onRender(fn: (timing: { tTree: number; tHydrate: number; tTotal: number; timestamp: number }) => void): () => void;
export function nextTick(): Promise<void>;
export function nextTick(fn: () => void): void;
export function uid(): string;

export interface Root { render(): void; destroy(): void; readonly element: Element | null }
export function createRoot(fn: () => VNode | null, el: Element): Root;
export function effect(fn: () => void | (() => void)): () => void;
export function island(key: string, fn: () => VNode | null, props?: Props, tag?: string): VNode;

export function css<K extends string>(rules: Record<K, string>): Record<K, string>;
export function cssVar(name: string): string;
export function cssVar(name: string, value: string | number): void;
