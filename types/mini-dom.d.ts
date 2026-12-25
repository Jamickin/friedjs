// Types for tests/helpers/mini-dom.js, for apps on fried that test their
// screens in TypeScript. The DOM it makes is small, so its nodes are typed
// loosely: what a test reads (textContent, value, attributes, tagName) and
// does (dispatch an event, focus).
export interface MiniNode {
  nodeType: number;
  tagName?: string;
  childNodes: MiniNode[];
  parentNode: MiniNode | null;
  textContent: string;
  value: string;
  className: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  appendChild<T extends MiniNode>(child: T): T;
  append(...children: (MiniNode | string)[]): void;
  focus(): void;
  blur(): void;
  dispatch(type: string, extra?: Record<string, unknown>): { defaultPrevented: boolean };
  [key: string]: unknown;
}
export interface MiniDocument {
  body: MiniNode;
  head: { childNodes: MiniNode[] };
  activeElement: MiniNode | null;
  createElement(tag: string): MiniNode;
}
export interface MiniWindow {
  location: { href: string; origin: string; pathname: string; search: string; hash: string };
  history: { pushState(s: unknown, t: string, url: string): void; replaceState(s: unknown, t: string, url: string): void; back(): void };
}
export function installMiniDom(): MiniDocument;
export function installMiniWindow(url?: string): MiniWindow;
export function findAll(node: MiniNode, test: (node: MiniNode) => boolean): MiniNode[];
export function settle(): Promise<void>;
