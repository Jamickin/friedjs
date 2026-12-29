// fried-day.js -- optional addon: the hour of a day as one number from 0 to 24, with its words, its colour, and a control for it.
//
//   import { clockOf, dayControl, partOfDay } from "./fried-day.js";
//   partOfDay(18.75);  // "dusk"
//   clockOf(18.75);    // "18:45"
//   createPanel({ hour: { get: () => hour, set: (h) => { hour = h; } } });          // fried-panel makes the control itself
//   const slider = dayControl({ get, set });                                        // the same control as plain data, for a menu of your own
//
// It is the number that fried-light's `hour` and `dayAt(hour)` take. What an hour does to a picture is the game's; nothing here draws.

/** Where a slider has a word to press: [hour, word]. */
export const DAY = Object.freeze([[6, "dawn"], [12, "noon"], [18.75, "dusk"], [22, "night"]].map((s) => Object.freeze(s)));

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
