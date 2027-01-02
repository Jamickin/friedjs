// fried-smooth.js -- optional addon: one setting for how smoothly a game moves,
// from the steps of an 8-bit machine to every picture the screen can show.
//
// fried's fire, water and colours move in steps, on purpose: that is how they
// start. This is the setting for a game that wants more, or that lets its
// player choose. An app makes one and gives it to its tools:
//
//   import { createSmooth } from "./fried-smooth.js";
//   const smooth = createSmooth({ value: 0.5 });            // 0 is 8-bit, 1 is smooth
//   const world = createElements(cols, rows, { smooth });
//   const water = createCycle(cols, rows, { palette, ranges, smooth });
//   // each frame:
//   world.update(time); if (world.moved) drawTheWorld();
//   water.apply(grid, time);
//   // and in the settings:
//   smooth.value = ui.slider("smooth", 2, 6, 20, smooth.value);   // 0 to 1
//
// The rules never hear of it. A fire takes the same steps at the same moments,
// spreads as far and burns as long at 0, at a half and at 1. Only the drawing
// changes: between one step and the next it shows pictures of the way there.
// So a game plays the same for everyone, whatever each has chosen.
//
// What `value` says is how many pictures a second there are at most: 20 at a
// quarter, 30 at a half, 60 at three quarters, at 1 one for every frame of the
// screen. Each is drawn, so each costs: a half is a good stop for a phone.
// What steps faster than that by itself keeps its own steps.
//
// It decides how a thing moves, never whether. A page that stands still for
// somebody whose device asks for less motion gives its tools no new time, and
// then every picture is the same at any value.
//
// Plain data: runs in Node.
import { mixColor } from "./fried-grid.js";

const SLOWEST = 15;                                // pictures a second, just above 0

/**
 * The setting. `value` may be read and changed at any time; the tools that were given it hear of it at their next picture.
 * @param {{ value?: number }} [options]
 */
export function createSmooth({ value = 0 } = {}) {
  let v = 0;
  const smooth = {
    /** 0 (8-bit) to 1 (every frame). */
    get value() { return v; },
    set value(n) {
      if (typeof n !== "number" || Number.isNaN(n)) throw new TypeError(`fried-smooth: value is a number from 0 (8-bit) to 1 (smooth), and got ${JSON.stringify(n)}`);
      v = n < 0 ? 0 : n > 1 ? 1 : n;
    },
    /** How many pictures a second it asks for: 0 at 8-bit (each tool's own steps), Infinity at 1. */
    get pictures() { return v > 0 ? SLOWEST / (1 - v) : 0; },
    /**
     * How many steps a thing has taken by `time` seconds at `rate` a second: whole ones at 8-bit, and with part of the next
     * one when it is smoother. For a thing of your own that moves in steps: `x = smooth.steps(time, 8) * 2`.
     */
    steps(time, rate) {
      const p = smooth.pictures;
      if (!(p > rate)) return Math.floor(time * rate + 1e-9);
      return (p < Infinity ? Math.floor(time * p + 1e-6) / p : time) * rate;
    },
    /** A step of your own (an angle, a distance) as big as it should be now: whole at 8-bit, half at a half, none at 1. */
    step(size) { return size * (1 - v); },
    /**
     * For what remembers its last two steps and draws between them: how far from the one before (0) to the last (1) the
     * picture at `time` is, when the last step was at `last` and they come `rate` a second. 1 at 8-bit: the last one.
     */
    part(time, last, rate) {
      const p = smooth.pictures;
      if (!(p > rate)) return 1;
      const u = ((p < Infinity ? Math.floor(time * p + 1e-6) / p : time) - last) * rate;
      return u > 0 ? (u < 1 ? u : 1) : 0;
    },
    /**
     * Which picture is due at `time`, for a thing that takes `rate` steps a second: another number is another picture.
     * null when its own steps come as often as that: then each of them is one, and there are none between.
     */
    frame(time, rate = 0) { const p = smooth.pictures; return p > rate ? (p < Infinity ? Math.floor(time * p + 1e-6) : time) : null; },
    /**
     * A colour of a ramp at `u` (0..1): at 8-bit one of its colours, a band each; smoother, between two of them. In a few
     * parts and no more, because a renderer keeps each colour it has drawn a character in.
     */
    color(ramp, u) {
      const n = ramp.length, w = u * n;
      if (!(v > 0)) return ramp[w > 0 ? Math.min(n - 1, Math.floor(w)) : 0];
      const x = w - 0.5, i = x > 0 ? Math.floor(x) : 0;
      if (i >= n - 1) return ramp[n - 1];
      const parts = 1 + Math.ceil(v * 3), k = x > 0 ? Math.round((x - i) * parts) : 0;
      return k === 0 ? ramp[i] : k === parts ? ramp[i + 1] : mixColor(ramp[i], ramp[i + 1], k / parts);
    },
  };
  smooth.value = value;
  return smooth;
}
