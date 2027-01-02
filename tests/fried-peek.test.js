// fried-peek and fried-day: a menu that makes way for the scene, and the hour that it is chosen for.
import test from "node:test";
import assert from "node:assert/strict";
import { createPeek } from "../addons/fried-peek.js";
import { clockOf, createDay, DAY, dayColor, dayControl, hourOf, partOfDay } from "../addons/fried-day.js";
import { dayAt } from "../addons/fried-light.js";

const box = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }), offsetWidth: width, style: {} });
// A peek with a clock turned by hand: `run(ms)` goes on in frames of 10 ms.
function lab(el, options = {}) {
  let t = 1000, id = 0; const frames = new Map(), seen = [], peek = createPeek(el, { clock: () => t, raf: (fn) => { frames.set(++id, fn); return id; }, caf: (k) => frames.delete(k), reducedMotion: false, ...options, changed: (at) => { if (seen[seen.length - 1] !== at) seen.push(at); } });
  return { peek, seen, frames, run(ms) { for (const end = t + ms; t < end;) { t += 10; const f = [...frames.values()]; frames.clear(); for (const fn of f) fn(t); } } };
}

test("fried-peek: held, the menu goes in a few steps, all but what stays, and let go it comes back and leaves nothing", () => {
  const menu = box(10, 20, 300, 600), row = box(20, 120, 280, 60), p = lab(menu); menu.style.maskImage = "url(own.svg)";
  assert.equal(p.peek.on, false); assert.equal(p.frames.size, 0);
  p.peek.hold(row); assert.equal(p.peek.at, 0.25);                                              // at once, not a frame later
  p.run(300); assert.deepEqual(p.seen, [0.25, 0.5, 0.75, 1]); assert.match(menu.style.maskImage, /rgba\(0,0,0,0\)/); assert.equal(menu.style.maskImage, menu.style.webkitMaskImage);
  assert.equal(menu.style.maskPosition, "6px 96px,0 0"); assert.equal(menu.style.maskSize, "288px 68px,100% 100%");
  // The list moves under the finger: what stays goes with it.
  row.getBoundingClientRect = () => ({ left: 20, top: 80, width: 280, height: 60 }); p.run(20); assert.equal(menu.style.maskPosition, "6px 56px,0 0");
  p.run(900); p.peek.let(); p.run(300); assert.deepEqual(p.seen.slice(4), [0.75, 0.5, 0.25, 0]);
  assert.equal(menu.style.maskImage, "url(own.svg)"); assert.equal(menu.style.maskSize, ""); assert.equal(p.frames.size, 0); assert.equal(p.peek.on, false);
});

test("fried-peek: a mere touch, a tap or a key shows the scene for a moment", () => {
  const p = lab(null); p.peek.hold(); p.run(50); p.peek.let(); p.run(700); assert.equal(p.peek.at, 1); p.run(500); assert.equal(p.peek.at, 0); assert.equal(p.frames.size, 0);
  p.peek.glance(); p.run(800); assert.equal(p.peek.at, 1); p.peek.glance(); p.run(800); assert.equal(p.peek.at, 1); p.run(400); assert.equal(p.peek.at, 0);
});

test("fried-peek: with reduced motion it is one step, smooth it is many, and `least` leaves some of the menu", () => {
  const calm = lab(null, { reducedMotion: true }); calm.peek.hold(); calm.run(1000); calm.peek.let(); calm.run(100); assert.deepEqual(calm.seen, [1, 0]);
  const smooth = lab(null, { steps: () => Infinity }); smooth.peek.hold(); smooth.run(300); assert.ok(smooth.seen.length > 12, String(smooth.seen.length));
  const menu = box(0, 0, 100, 100), some = lab(menu, { least: 0.2 }); some.peek.hold(null); some.run(300); assert.match(menu.style.maskImage, /^linear-gradient\(rgba\(0,0,0,0\.2\)/); some.peek.end(); assert.equal(menu.style.maskImage, ""); assert.equal(some.frames.size, 0);
});

test("fried-peek: it does all of it for a slider of the page's own, and stops when asked", () => {
  const ears = new Map(), who = (o = {}) => { ears.set(o, new Map()); return Object.assign(o, { addEventListener: (k, fn) => ears.get(o).set(k, fn), removeEventListener: (k) => ears.get(o).delete(k) }); };
  const win = who(), input = who({ ...box(0, 0, 100, 40), ownerDocument: { defaultView: win } }), menu = box(0, 0, 100, 400), p = lab(menu), stop = p.peek.watch(input), fire = (o, k) => ears.get(o).get(k)();
  fire(input, "pointerdown"); p.run(100); assert.equal(p.peek.at, 0);                             // not before it is moved: the finger may be pulling the page
  fire(input, "input"); p.run(1500); assert.equal(p.peek.at, 1); fire(win, "pointerup"); p.run(200); assert.equal(p.peek.at, 0);
  fire(input, "input"); p.run(200); assert.equal(p.peek.at, 1); p.run(1000); assert.equal(p.peek.at, 0);            // a key
  stop(); assert.equal(ears.get(win).size + ears.get(input).size, 0); p.peek.watch(input); p.peek.destroy(); assert.equal(ears.get(win).size + ears.get(input).size, 0);
});

test("fried-day: an hour has a clock, a word and a colour, whatever number it is", () => {
  assert.deepEqual([18.75, 24, -1, 0.5, 11.999].map(clockOf), ["18:45", "00:00", "23:00", "00:30", "12:00"]); assert.equal(hourOf(25), 1); assert.equal(hourOf(NaN), 12);
  assert.deepEqual([0, 6, 9, 12, 15, 18.75, 22, 24, 30].map(partOfDay), ["night", "dawn", "morning", "noon", "afternoon", "dusk", "night", "night", "dawn"]);
  for (const [h, word] of DAY) assert.equal(partOfDay(h), word);
  for (let h = 0; h <= 24; h += 0.1) { const c = dayColor(h); assert.ok(Number.isInteger(c) && c > 0 && c <= 0xffffff); } assert.equal(dayColor(0), dayColor(24));
  const c = dayControl({ get: () => 6, set() {}, step: 1 }); assert.equal(c.step, 1); assert.equal(c.say(c.get()), "06:00, dawn"); assert.equal(c.look, true); for (const [h] of c.stops) { assert.ok(h >= c.min && h <= c.max); assert.ok(dayAt(h).sky.every(Number.isFinite)); }
});

test("fried-day: the hour that is drawn is there at once at 8-bit, and glides above it, in as many pictures as are asked for", () => {
  const go = (smooth, from, to, dt = 1 / 60, more = {}) => { const day = createDay({ hour: from, smooth, reducedMotion: false, ...more }), seen = []; assert.equal(day.update(0), true); assert.equal(day.update(1), false); day.hour = to; assert.equal(day.hour, to); for (let t = 0; t < 2; t += dt) if (day.update(dt)) seen.push(day.seen); return seen; };
  for (const smooth of [null, { value: 0 }]) assert.deepEqual(go(smooth, 6, 18.75), [18.75]);
  const all = go({ value: 1 }, 6, 12); assert.ok(all.length > 30, String(all.length)); assert.equal(all.at(-1), 12); for (let i = 1; i < all.length; i++) assert.ok(all[i] > all[i - 1] && all[i] - all[i - 1] < 0.26, String(all[i] - all[i - 1]));
  // Fewer pictures, the same way in the same time: a half is 30 a second, whatever the screen.
  const half = go({ value: 0.5 }, 6, 12), fast = go({ value: 0.5 }, 6, 12, 1 / 240); assert.ok(half.length < all.length * 0.6); assert.ok(Math.abs(fast.length - half.length) <= 1); assert.ok(Math.abs(half[5] - all[11]) < 1e-9, `${half[5]} ${all[11]}`); assert.equal(go({ value: 0.75, pictures: 10 }, 6, 12).at(-1), 12);
  // Over midnight, not through the whole day; and not at all where the device asks for less motion.
  assert.ok(go({ value: 1 }, 22, 6).every((h) => h > 22 || h <= 6)); assert.ok(go({ value: 1 }, 0.5, 24).every((h) => h < 0.5 || h === 24)); assert.deepEqual(go({ value: 1 }, 6, 12, 1 / 60, { reducedMotion: () => true }), [12]);
  const day = createDay({ hour: 9, smooth: { value: 1 }, reducedMotion: false }); day.hour = 20; day.settle(); assert.equal(day.seen, 20); assert.equal(day.update(0), true);
});
