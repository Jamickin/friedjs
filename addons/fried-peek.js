// fried-peek.js -- optional addon: a menu that gets out of the way while something in it is moved, so that one sees what it does.
//
// A slider for the light, the fog or how far one sees stands in a menu, and the menu stands before the very thing it changes. With this
// the menu fades while the slider is in the hand, all of it but that slider, and comes back when it is let go.
//
//   import { createPeek } from "./fried-peek.js";
//   const peek = createPeek(menu);          // the outermost element of the menu, its ground included
//   peek.watch(slider, row);                // <input type="range">, and what stays to be read: its row
//
// For a menu that is drawn on a canvas: peek.hold({ x, y, w, h }) while it is moved, peek.let() when it is let go, peek.glance(...)
// for a tap or a key. The fade goes in a few steps; with reduced motion it is one. The menu still gets every press while it can't be seen,
// so a finger that strays lands on nothing of the game's.

const FULL = "linear-gradient(#000,#000)", KEYS = ["Image", "Position", "Size", "Repeat"];

/**
 * @param {any} el the menu (a canvas is one too), or null: then only `at` and `changed` say how far it is gone
 * @param {any} [options]
 */
export function createPeek(el, {
  least = 0, steps = 4, time = 0.16, glance = 0.9, pad = 4, reducedMotion = null, changed = null,
  clock = () => performance.now(), raf = (fn) => requestAnimationFrame(fn), caf = (id) => cancelAnimationFrame(id),
} = /** @type {any} */ ({})) {
  let keep = null, held = false, began = 0, until = -Infinity, pos = 0, shown = 0, was = null, handle = 0, last = "", own = null; const off = new Set();
  const calm = () => (reducedMotion === null ? typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches : !!(typeof reducedMotion === "function" ? reducedMotion() : reducedMotion));
  // What stays, in px from the menu's top left corner: a rectangle, or where an element lies now (a list may have moved under it).
  function rect() {
    const k = typeof keep === "function" ? keep() : keep; if (!k || !k.getBoundingClientRect) return k || null;
    const a = el.getBoundingClientRect(), b = k.getBoundingClientRect(), s = (el.offsetWidth && a.width / el.offsetWidth) || 1;
    return { x: (b.left - a.left) / s - pad, y: (b.top - a.top) / s - pad, w: b.width / s + pad * 2, h: b.height / s + pad * 2 };
  }
  function put(values) { for (const k of KEYS) { const v = values ? values[k] : ""; el.style["mask" + k] = v; el.style["webkitMask" + k] = v; } }
  function show() {
    if (el) {
      const r = shown > 0 ? rect() : null, a = +(1 - shown * (1 - least)).toFixed(3), key = shown > 0 ? [a, r && [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 10) / 10)].join() : "";
      if (key !== last) {
        if (!last) { own = {}; for (const k of KEYS) own[k] = el.style["mask" + k] || ""; }                                    // (the menu's own mask, if it has one, is put back)
        last = key; const px = (v) => `${Math.round(v * 10) / 10}px`, rest = `linear-gradient(rgba(0,0,0,${a}),rgba(0,0,0,${a}))`;
        put(!key ? own : r ? { Image: `${FULL},${rest}`, Position: `${px(r.x)} ${px(r.y)},0 0`, Size: `${px(r.w)} ${px(r.h)},100% 100%`, Repeat: "no-repeat" } : { Image: rest, Position: "0 0", Size: "100% 100%", Repeat: "no-repeat" });
      }
    }
    if (changed) changed(shown);
  }
  /** Takes the fade on to that moment, in ms. Only for a menu made with `raf: null`, which has a frame of its own. Returns whether it goes on. */
  function step(t = clock()) {
    const to = held || t < until ? 1 : 0, dt = was === null ? 16 : Math.max(0, t - was); was = t;
    if (pos !== to) pos = calm() || !(time > 0) ? to : to ? Math.min(1, pos + dt / 1000 / time) : Math.max(0, pos - dt / 1000 / time);
    const many = typeof steps === "function" ? steps() : steps, n = Math.max(1, many), k = many === Infinity ? pos : (to ? Math.ceil(pos * n - 1e-9) : Math.floor(pos * n + 1e-9)) / n;
    if (k !== shown || (shown > 0 && el)) { shown = k; show(); }
    const on = pos !== to || to === 1; if (!on) { was = null; keep = null; } return on;
  }
  const turn = () => { handle = 0; if (step()) handle = raf(turn); };
  const go = () => { if (raf && !handle) turn(); };
  const peek = {
    /** 0: the menu is there. 1: gone, but for what stays. */
    get at() { return shown; },
    /** Whether anything is seen of it now, or will be with the next step. */
    get on() { return held || shown > 0 || clock() < until; },
    /** It fades, and stays so until `let()`. what: { x, y, w, h } in px from the menu's corner, an element, a function that gives one of them, or null: nothing stays. */
    hold(what = keep) { keep = what; if (!held) { held = true; began = clock(); } go(); },
    /** It comes back; after a mere touch not before `glance` seconds have gone. */
    let() { if (!held) return; held = false; until = Math.max(until, began + glance * 1000); go(); },
    /** For what is over at once, a tap or a key: `glance` seconds from now. */
    glance(what = keep) { keep = what; until = clock() + glance * 1000; go(); },
    /** It is there again, at once. */
    end() { held = false; until = -Infinity; pos = shown = 0; was = null; keep = null; if (handle) caf(handle); handle = 0; if (last || changed) show(); },
    /** Does all of it for an <input type="range">: `what` stays, or the slider alone. Returns the function that stops it. */
    watch(input, what = input) {
      const win = input.ownerDocument && input.ownerDocument.defaultView || window; let down = false;
      const on = [[input, "pointerdown", () => { down = true; }], [input, "input", () => (down ? peek.hold(what) : peek.glance(what))], ...["pointerup", "pointercancel", "blur"].map((type) => [win, type, () => { down = false; peek.let(); }])];
      for (const [who, type, fn] of on) who.addEventListener(type, fn, { passive: true });
      const stop = () => { for (const [who, type, fn] of on) who.removeEventListener(type, fn); off.delete(stop); if (down) peek.end(); }; off.add(stop); return stop;
    },
    step,
    destroy() { for (const f of [...off]) f(); peek.end(); },
  };
  return peek;
}
