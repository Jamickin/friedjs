// fried-virtual.js — optional windowed-list helper for fried.js.
//
// The reconciler diff itself is O(n) in list size (fixed in fried.js — it
// used to be O(n^2) due to live-NodeList indexing under mutation). But
// fried.js has no component boundaries: renderApp() reruns in full on
// EVERY state change, rebuilding every ui() node in the tree before the
// diff even starts. A scrollable list with a small, frequently-changing
// bit of state next to it (a clock, an input, a hover flag) pays full
// list-size cost on every one of those unrelated changes. That's the
// remaining "browser scale" ceiling: not a bug, just what a whole-tree
// rebuild model costs once the tree is thousands of real DOM nodes.
//
// The fix isn't in the reconciler — it's not creating that many real DOM
// nodes in the first place. This renders only the rows inside (plus a
// small overscan around) the current scroll viewport, so the "whole tree"
// renderApp() rebuilds each time stays viewport-sized (tens of nodes)
// regardless of how many items are in the underlying array.
//
// Not part of the core API (CLAUDE.md's "don't invent new framework
// functions" convention governs fried.js's own frozen surface); this is a
// separate opt-in module, same precedent as fried-db.js. Only reach for it
// when a single list in an app is large enough (a few hundred rows+) that
// its rebuild cost is the thing making the app feel slow.

import { state } from "../fried.js";

/**
 * createVirtualList(opts) -> a reactive scroll window over an array you
 * pass in fresh on every render (this holds no copy of the data itself).
 *
 * opts.itemHeight: fixed px height of one row (required). This is a
 *   fixed-row-height virtualizer, not a measuring one — that covers the
 *   large majority of list UIs and keeps this small; a variable-height
 *   list needs a different approach and isn't what this is for.
 * opts.overscan: extra rows kept rendered above/below the viewport, so
 *   fast scrolling doesn't flash empty space before the next render
 *   catches up (default 6).
 * opts.viewportHeight: px height of the scrolling container, if known
 *   up front, for the first draw. From when `attach()` sees the container
 *   its own `clientHeight` counts, and is followed as it changes.
 *
 * Returns { attach(scrollEl), slice(items) }.
 */
export function createVirtualList(opts) {
  const itemHeight = opts.itemHeight;
  if (!(itemHeight > 0)) throw new Error("createVirtualList: opts.itemHeight is the height of one row in px, as a number (24, not \"24px\")");
  const overscan = opts.overscan ?? 6;

  // The first row in view, not the scroll position: a scroll that stays inside
  // one row changes nothing to draw, so it draws nothing.
  const firstRow = state(0);
  const readScroll = () => { if (el) firstRow.value = Math.floor((el.scrollTop || 0) / itemHeight); };
  const viewportH = state(opts.viewportHeight || 0);
  let el = null;
  let ticking = false;
  let sized = null;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      readScroll();
    });
  }

  /**
   * Give it to the scrolling element as its ref: `ref: list.attach` (the one
   * with a fixed height and `overflow: auto` in your own markup). Calling it
   * yourself at every render, from an onRender hook, works too, but onRender
   * only hears of mount()'s draws, not of a createRoot's. No-ops if it's the same element as last time, so
   * calling it every render is cheap and is the intended usage (fried.js
   * keyed reconciliation reuses the same real DOM node across renders as
   * long as the key doesn't change, but this doesn't assume that; it just
   * re-attaches if the element identity ever does change).
   */
  function attach(scrollEl) {
    if (el === scrollEl) return;
    if (el) el.removeEventListener("scroll", onScroll);
    if (sized) { sized.disconnect(); sized = null; }
    el = scrollEl || null;
    if (!el) return;
    el.addEventListener("scroll", onScroll, { passive: true });
    // (A new element starts where it is scrolled to, not where the last was.)
    readScroll();
    // Measured even when a height was given: one that turns out taller than
    // that would stay empty at the bottom. It changes too: a phone turned, a
    // keyboard opened, a tab shown.
    // (A box with no height of its own is as tall as all its rows: then the
    // height that was given counts, or every row would be drawn.)
    const measure = () => {
      if (!el) return;
      const h = el.clientHeight, loose = opts.viewportHeight && h > (globalThis.innerHeight || Infinity) && el.scrollHeight <= h;
      viewportH.value = (loose ? 0 : h) || opts.viewportHeight || 0;
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      sized = new ResizeObserver(measure);
      sized.observe(el);
    }
  }

  /**
   * slice(items) -> { start, end, top, bottom, rows }.
   * `rows` is the slice of `items` to actually build ui() nodes for.
   * `top`/`bottom` are px heights for two spacer elements (or a single
   * wrapper's padding-top/padding-bottom) around `rows`, so the container
   * still scrolls as if all of `items` were really there.
   */
  function slice(items) {
    const total = items.length;
    // (Not measured yet, or hidden: a screenful, never the whole list. With no
    // screen either, as in Node, all of it.)
    const vh = viewportH.value || opts.viewportHeight || globalThis.innerHeight || 0;
    const visibleCount = vh ? Math.ceil(vh / itemHeight) : total;
    // The window never starts past the end: a list filtered down to a few rows
    // while scrolled far down shows its last ones, not nothing.
    const span = visibleCount + overscan * 2;
    const start = Math.max(0, Math.min(firstRow.value - overscan, total - span));
    const end = Math.min(total, start + span);
    return {
      start,
      end,
      top: start * itemHeight,
      bottom: Math.max(0, (total - end) * itemHeight),
      rows: items.slice(start, end),
    };
  }

  return { attach, slice };
}
