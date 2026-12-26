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
export type Child = VNode | string | number | bigint | boolean | null | undefined | readonly Child[];
/** What a view returns: one node, text, or null for nothing. */
export type View = () => VNode | string | number | boolean | null;

/** Event handlers are on* functions; everything else is set as a property or attribute. */
export interface Props {
  key?: string | number;
  /** Called with the element once the drawing is in the page (null when another function takes its place). */
  ref?: ((el: any) => void) | null;
  /** fried leaves this element's children alone (set by island()); for what a ref or a library puts in. */
  own?: boolean;
  /** One string: [a, on && b].filter(Boolean).join(" "). */
  class?: string | false | null;
  /** Use `class`: fried sets attributes, and there is no "classname" attribute. */
  className?: never;
  /** Use `for`. */
  htmlFor?: never;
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

export function ui(tag: string, props?: Props | null, children?: Child): VNode;

export function mount(fn: View, el: Element | null): void;
export function render(): void;
export function onRender(fn: (timing: { tTree: number; tHydrate: number; tTotal: number; timestamp: number }) => void): () => void;
export function nextTick(): Promise<void>;
export function nextTick(fn: () => void): void;
export function uid(): string;

export interface Root { render(): void; destroy(): void; readonly element: Element | null }
export function createRoot(fn: View, el: Element | null): Root;
export function effect(fn: () => void | (() => void)): () => void;
export function island(key: string | number, fn: View, props?: Props, tag?: string): VNode;

export function css<K extends string>(rules: Record<K, string>): Record<K, string>;
/** Hears of every class `css()` has made and will make, states too. Returns a stop. */
export function onCss(fn: (selector: string, declarations: string) => void): () => void;
export function cssVar(name: string): string;
export function cssVar(name: string, value: string | number): void;
