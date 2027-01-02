// A page for the tests of what lies over a page while it loads (fried-raise, fried-wash, examples/loading):
// elements that hold what was put on them, canvases that draw nothing, and a clock, frames, timers and
// events that the test turns by hand. Not a browser: what it can't do isn't checked.
const KEYS = ["window", "document", "matchMedia", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout", "performance"];

let open = null;                                  // (one page at a time: another one closes the one before)

/** `w` x `h`: the window. `browser`: elements can `animate`. `calm`: the device asks for less motion. `frames: false`: none ever come. */
export function loadingStage({ w = 360, h = 800, browser = false, calm = false, frames = true } = {}) {
  open?.close();
  const was = Object.fromEntries(KEYS.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  let now = 0, asked = [], timers = [], ids = 0;
  const moves = [], made = [];
  const none = () => {}, ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
  const hears = (o = {}) => {
    const on = [];
    return Object.assign(o, {
      on, addEventListener: (type, fn) => on.push([type, fn]),
      removeEventListener(type, fn) { const k = on.findIndex((q) => q[0] === type && q[1] === fn); if (k >= 0) on.splice(k, 1); },
      fire(type, more = {}) { for (const [t, fn] of [...on]) if (t === type) fn({ type, ...more }); },
    });
  };
  function styles() {
    const own = {};
    return new Proxy(own, {
      get: (t, k) => t[k] ?? "",
      set(t, k, v) {
        if (k === "cssText") for (const part of String(v).split(";")) { const at = part.indexOf(":"); if (at > 0) t[part.slice(0, at).trim().replace(/-(\w)/g, (_, c) => c.toUpperCase())] = part.slice(at + 1).trim(); } else t[k] = v;
        return true;
      },
    });
  }
  function element(tag = "div") {
    const attrs = {}, el = hears({
      tagName: tag, style: styles(), className: "", textContent: "", children: [], attrs, parentNode: null, clientHeight: 0, clientWidth: 0, moves: [], width: 300, height: 150,
      get firstChild() { return el.children[0] ?? null; },
      get nextSibling() { const all = el.parentNode?.children ?? []; return all[all.indexOf(el) + 1] ?? null; },
      insertBefore(c, next) { c.remove(); const k = next ? el.children.indexOf(next) : -1; el.children.splice(k < 0 ? el.children.length : k, 0, c); c.parentNode = el; return c; },
      appendChild: (c) => el.insertBefore(c, null),
      remove() { if (el.parentNode) el.parentNode.children.splice(el.parentNode.children.indexOf(el), 1); el.parentNode = null; },
      setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; },
      getBoundingClientRect: () => ({ left: parseFloat(el.style.left) || 0, top: parseFloat(el.style.top) || 0, width: parseFloat(el.style.width) || w, height: parseFloat(el.style.height) || h }),
      setPointerCapture: none, releasePointerCapture: none,
    });
    if (tag === "canvas") { const c = ctx(); c.canvas = el; el.getContext = () => c; }
    if (browser) el.animate = (steps, how) => { const move = { frames: steps, ...how, cancelled: false, cancel() { move.cancelled = true; } }; el.moves.push(move); moves.push(move); return move; };
    made.push(el);
    return el;
  }
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const doc = hears({ createElement: element, visibilityState: "visible", get hidden() { return doc.visibilityState === "hidden"; } }), win = hears({ innerWidth: w, innerHeight: h, devicePixelRatio: 2 });
  set("window", win); set("document", doc); set("matchMedia", () => ({ matches: calm })); set("getComputedStyle", (el) => el.style); set("performance", { now: () => now });
  set("requestAnimationFrame", (fn) => { if (frames) asked.push([++ids, fn]); return ids; }); set("cancelAnimationFrame", (id) => { asked = asked.filter((q) => q[0] !== id); });
  set("setTimeout", (fn, ms = 0) => { const t = { fn, at: now + ms }; timers.push(t); return t; }); set("clearTimeout", (t) => { timers = timers.filter((q) => q !== t); });
  const body = element("body"), later = was.setTimeout.value;
  const stage = {
    window: win, document: doc, body, element, made,
    get now() { return now; },
    /** Frames and timers still waited for. */
    get waiting() { return asked.length + timers.length; },
    /** `n` frames of `ms` each: first the timers that are due, then the frame. */
    turn(n = 1, ms = 16) {
      for (let i = 0; i < n; i++) {
        now += ms;
        const due = timers.filter((t) => t.at <= now), run = asked;
        timers = timers.filter((t) => t.at > now); due.forEach((t) => t.fn());
        asked = []; run.forEach(([, fn]) => fn(now));
      }
    },
    /** The same, letting what waits on a promise go on between two frames. */
    async play(n = 1, ms = 16) { for (let i = 0; i < n; i++) { stage.turn(1, ms); await new Promise((go) => later(go, 0)); } },
    /** Work that takes this long: the clock goes on, and nothing else. */
    busy(ms) { now += ms; },
    /** Everything as it was before. */
    close() { if (open !== stage) return; open = null; for (const k of KEYS) { if (was[k]) Object.defineProperty(globalThis, k, was[k]); else delete globalThis[k]; } },
  };
  return (open = stage);
}
