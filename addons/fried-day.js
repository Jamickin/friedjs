// fried-day.js -- optional addon: the hour of a day as one number from 0 to 24, with its words, its colour, and a control for it.
//
//   import { clockOf, dayControl, partOfDay } from "./fried-day.js";
//   partOfDay(18.75);  // "dusk"
//   clockOf(18.75);    // "18:45"
//   createPanel({ hour: { get: () => hour, set: (h) => { hour = h; } } });          // fried-panel makes the control itself
//   const slider = dayControl({ get, set });                                        // the same control as plain data, for a menu of your own
//
// And a game whose day jumps, as on an old machine, or glides, by the same setting as all else that moves (fried-smooth's, or { value }):
//
//   const day = createDay({ hour: 17, smooth });
//   day.hour = 6;                                   // what is chosen: saved, on the slider
//   if (day.update(dt)) light(day.seen);            // what is drawn: there at once at 0 (8-bit), on its way there above
//
// It is the number that fried-light's `hour` and `dayAt(hour)` take. What an hour does to a picture is the game's; nothing here draws.

/** Where a slider has a word to press: [hour, word]. */
export const DAY = Object.freeze([[6, "dawn"], [12, "noon"], [18.75, "dusk"], [22, "night"]].map((s) => Object.freeze(s)));

const NEAR = 2;
/** @type {[number, string][]} */
const PARTS = [[5, "night"], [7.5, "dawn"], [11.5, "morning"], [13.5, "noon"], [17.5, "afternoon"], [20, "dusk"], [24, "night"]];
// [hour, colour]: what the sky is like at a glance, bright enough to be seen on a dark ground.
/** @type {[number, number][]} */
const SKY = [[0, 0x3a4680], [4.5, 0x3a4680], [6, 0xd87860], [8, 0xe8b878], [12, 0x8cc8e8], [16, 0xa8c4c8], [17.75, 0xf0a850], [18.75, 0xd86048], [20.25, 0x584a88], [22, 0x3a4680], [24, 0x3a4680]];

/** Any number as an hour of the day: 25 is 1, -1 is 23. What isn't a number is noon. */
export const hourOf = (h) => (Number.isFinite(h) ? ((h % 24) + 24) % 24 : 12);
/** "18:45". */
export function clockOf(h) { const m = Math.round(hourOf(h) * 60) % 1440, two = (n) => String(n).padStart(2, "0"); return `${two(Math.floor(m / 60))}:${two(m % 60)}`; }
/** night, dawn, morning, noon, afternoon or dusk. */
export function partOfDay(h) { const at = hourOf(h); return PARTS.find((p) => at < p[0])[1]; }
/** The colour of that hour, 0xRRGGBB, for a slider or a small picture of the day. */
export function dayColor(h) {
  const at = hourOf(h); let k = 1; while (SKY[k][0] < at) k++;
  const [h0, a] = SKY[k - 1], [h1, b] = SKY[k], t = (at - h0) / (h1 - h0), mix = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s;
  return mix(16) | mix(8) | mix(0);
}
/**
 * The slider: midnight to midnight in quarters of an hour, the day's colours along it, a button at each of the stops. `look` says that
 * one wants to see the scene while it is moved. What is given wins: other `stops`, a coarser `step`, `about`.
 * @param {any} own
 */
export const dayControl = (own) => ({ slider: "Time of day", min: 0, max: 24, step: 0.25, stops: DAY, tint: dayColor, look: true, say: (h) => `${clockOf(h)}, ${partOfDay(h)}`, ...own });
/**
 * The hour that is chosen, and the hour to draw. With `smooth` at 0, or none, they are the same. Above it the one drawn follows the
 * other, the short way round the clock, in as many pictures a second as the setting asks for: every one of them is a new light to work
 * out, so `update` says when there is one. Less motion on the device: there at once.
 * @param {{ hour?: number, smooth?: { value: number, pictures?: number } | null, time?: number, reducedMotion?: boolean | (() => boolean) | null }} [options]
 */
export function createDay({ hour = 12, smooth = null, time = 0.4, reducedMotion = null } = {}) {
  let to = 0, seen = 0, due = 0, fresh = true;
  const calm = () => (reducedMotion === null ? typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches : typeof reducedMotion === "function" ? reducedMotion() : reducedMotion);
  const day = {
    /** What is chosen, 0 to 24. */
    get hour() { return to; },
    set hour(h) { to = h === 24 ? 24 : hourOf(h); },
    /** What to draw, 0 to 24. */
    get seen() { return seen; },
    /** `dt` seconds of the player's time went by. Returns whether `seen` is another hour than at the last call. */
    update(dt) {
      const first = fresh; fresh = false; if (seen === to) { due = 0; return first; }
      const v = smooth ? smooth.value : 0; if (!(v > 0) || !(time > 0) || calm()) { seen = to; due = 0; return true; }
      const p = smooth.pictures ?? (v < 1 ? 15 / (1 - v) : Infinity); due += Math.max(0, dt); if (!(due > 0) || due * p < 1 - 1e-6) return first;
      // A long way at an even pace, NEAR hours in a third of `time`, and the last NEAR of it slower and slower. Worked out for the time that
      // went by, so it is the same way in the same time whatever the pictures.
      const way = ((to - seen + 36) % 24) - 12, far = Math.abs(way), third = time / 3, even = Math.max(0, ((far - NEAR) * third) / NEAR);
      const left = due < even ? far - (due / third) * NEAR : Math.min(far, NEAR) * Math.exp((even - due) / third); due = 0;
      seen = left < 0.02 ? to : hourOf(to - Math.sign(way) * left); return true;
    },
    /** Drawn as chosen, at once: a game that was loaded, a new place. */
    settle() { seen = to; due = 0; fresh = true; },
  };
  day.hour = hour; day.settle(); return day;
}
