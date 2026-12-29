// Tests for the daylight of addons/fried-light.js: a sun for a whole map, the dark where things meet the ground, and paint().
import test from "node:test";
import assert from "node:assert/strict";
import { createLighting, dayAt } from "../addons/fried-light.js";
import { createGrid, SMALL, TRANSPARENT, luma, countDirty } from "../addons/fried-grid.js";
import { createBacking } from "../addons/fried-backing.js";
import { paintVillage, paintPerson, lightWindows, onTheWay, PEOPLE, LAMPS, WIDE, TALL } from "../examples/depth/village.js";

const COLS = 60, ROWS = 30, at = (L, x, y) => L.day.g[y * L.cols + x], open = (L) => at(L, 2, 27);
const box = (L, x0, y0, x1, y1, h) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L.height[y * L.cols + x] = h; return L; };
const WEST = { sky: [0.5, 0.5, 0.5], sun: [0.5, 0.5, 0.5], from: [-1, 0], high: 1 };
const painted = (c = 0x808080) => { const g = createGrid(COLS, ROWS); g.clear("x", 0xc0c0c0, c); return g; };

test("fried-light day: open level ground gets sky and sun, and at noon keeps its colours to the last bit", () => {
  const L = createLighting(COLS, ROWS), g = painted(0x5c8a3c), was = createGrid(COLS, ROWS).copyFrom(g);
  assert.equal(L.paint(g, { hour: 12.5 }), g);
  assert.equal(countDirty(g, was), 0);
  L.paint(g, { hour: 22 }); assert.ok(luma(g.bg[500]) < luma(was.bg[500]) * 0.6, "a night is dark");
});

test("fried-light day: a shadow lies away from the sun, as long as the thing is high over how high the sun is", () => {
  const long = (high) => { const L = box(createLighting(COLS, ROWS), 28, 14, 31, 16, 3); L.daylight({ ...WEST, high, contact: 0 }); let n = 0; for (let x = 32; x < COLS; x++) if (at(L, x, 15) < open(L) * 0.8) n++; assert.ok(at(L, 20, 15) > open(L) * 0.99, "none toward the sun"); assert.equal(at(L, 36, 4), open(L), "none beside it"); return n; };
  // (Columns are half as wide as a row is high: 3 rows of shadow are 6 of them.)
  assert.ok(Math.abs(long(1) - 6) <= 1, `${long(1)}`); assert.ok(Math.abs(long(0.5) - 11) <= 2, `${long(0.5)}`); assert.ok(long(0.2) < 14 * 2, "never longer than `longest`");
});

test("fried-light day: a post one cell wide throws a whole shadow, with no lit holes in it, wherever the sun is", () => {
  for (let k = 0; k < 24; k++) {
    const turn = k / 24 * Math.PI * 2, from = [Math.cos(turn), Math.sin(turn)], L = box(createLighting(COLS, ROWS), 30, 15, 30, 15, 4);
    L.daylight({ ...WEST, from, high: 0.6, contact: 0 });
    for (let d = 1.5; d < 4.5; d += 0.5) { const x = Math.floor(30.5 - from[0] * d * 2), y = Math.floor(15.5 - from[1] * d); let least = 1; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) least = Math.min(least, at(L, x + i, y + j)); assert.ok(least < 0.85, `sun ${k}, ${d} rows out: ${least}`); }
  }
});

test("fried-light day: a roof has a lit side and a dark one, a dome too, and the ground at a wall's foot stays level", () => {
  const L = createLighting(COLS, ROWS); for (let y = 10; y < 16; y++) for (let x = 20; x < 36; x++) L.height[y * COLS + x] = 4.5 - Math.abs(x - 27.5) * 0.25;
  L.daylight({ ...WEST, high: 1, contact: 0 });
  assert.ok(at(L, 23, 12) > open(L) * 1.08, "toward the sun"); assert.ok(at(L, 32, 12) < open(L) * 0.95, "away from it");
  assert.equal(at(L, 18, 12), open(L), "the ground in front of the sunny wall is neither lighter nor darker");
});

test("fried-light day: where a wall meets the ground it is darker, less above it than below, and not further off", () => {
  const L = box(createLighting(COLS, ROWS), 20, 12, 40, 14, 2); L.daylight({ ...WEST, sun: [0, 0, 0], sky: [1, 1, 1] });
  assert.ok(at(L, 30, 15) < 0.85); assert.ok(at(L, 30, 11) > at(L, 30, 15) && at(L, 30, 11) < 1); assert.equal(at(L, 30, 18), 1); assert.equal(at(L, 30, 13), 1, "nor on top of it");
  L.daylight({ ...WEST, sun: [0, 0, 0], sky: [1, 1, 1], contact: 0 }); assert.equal(at(L, 30, 15), 1);
});

test("fried-light day: strength 0 is one light all over, and more of it is deeper", () => {
  const deep = (strength) => { const L = box(createLighting(COLS, ROWS), 20, 12, 40, 14, 2); L.daylight({ ...WEST, strength }); return Math.min(...L.day.g); };
  assert.equal(deep(0), 1); assert.ok(deep(0.5) < 1 && deep(1) < deep(0.5) && deep(1.5) < deep(1)); assert.ok(deep(3) >= 0);
  const L = box(createLighting(COLS, ROWS), 20, 12, 40, 14, 2); L.daylight({ ...WEST, strength: 0 }); assert.ok(L.day.g.every((v) => v === 1));
});

test("fried-light day: kept or worked out from nothing, it is the same light, whoever walks where and whatever the sun does", () => {
  const cols = 90, rows = 60, L = createLighting(cols, rows), g = createGrid(cols, rows), base = createLighting(cols, rows), parts = ["height", "foot", "deep", "upright"]; paintVillage(g, base, { x: -6, y: 0 }); paintVillage(g, L, { x: -6, y: 0 });
  let part = 0;
  for (let k = 0; k < 40; k++) {
    const movers = k % 3 ? [{ x: 50 + k, foot: 30, wide: 3, tall: 2 }] : null; for (const a of parts) L[a].set(base[a]); PEOPLE.forEach((p) => paintPerson(g, L, onTheWay(p.from + k * p.pace), p.coat, k & 1, { x: -6, y: 0 }));
    if (k === 20) box(L, 40, 40, 44, 42, 9);                               // something new, taller than all else
    if (k === 25) L.height[1000] = -3;
    const o = { ...dayAt(k < 30 ? 16.5 : 16 + k * 0.05), strength: k === 12 ? 0.7 : 1, movers }, done = L.daylight(o);
    if (!done.whole && done.changed && done.cells < g.n) { part++; assert.ok(done.cells < g.n * 0.6, `${done.cells} cells`); }
    const fresh = createLighting(cols, rows); fresh.stands(0, 0, 0); for (const a of parts) fresh[a].set(L[a]); fresh.daylight(o);
    for (const c of ["r", "g", "b"]) assert.deepEqual(L.day[c], fresh.day[c], `step ${k}`);
  }
  assert.ok(part > 20); L.daylight(dayAt(17.95)); assert.deepEqual({ ...L.daylight(dayAt(17.95)) }, { changed: false, whole: false, cells: 0 });
});

test("fried-light day: a sun that goes slowly changes a cell once, not to and fro", () => {
  const L = createLighting(WIDE, TALL), base = createGrid(WIDE, TALL), out = createGrid(WIDE, TALL); paintVillage(base, L);
  const was = new Int16Array(base.n), turns = new Uint8Array(base.n), last = new Int8Array(base.n);
  for (let k = 0; k <= 120; k++) { L.paint(base, { hour: 14 + k * 0.01, to: out }); for (let i = 0; i < base.n; i++) { const v = out.bg[i] >> 8 & 255, d = Math.sign(v - was[i]); if (k && d) { if (last[i] && d !== last[i]) turns[i]++; last[i] = d; } was[i] = v; } }
  // (A shadow may come over a cell and leave it again: that is two turns at most.)
  assert.ok(turns.filter((t) => t > 2).length < base.n * 0.005, `${turns.filter((t) => t > 2).length} of ${base.n} cells flicker`);
});

test("fried-light paint: ink and ground are lit together, so what reads in the sun reads in a shadow", () => {
  const L = box(createLighting(COLS, ROWS), 28, 12, 31, 16, 3), g = painted(0x6a8a50); L.paint(g, { day: { ...WEST } });
  const i = 14 * COLS + 34, o = 27 * COLS + 2; assert.ok(luma(g.bg[i]) < luma(g.bg[o]) * 0.75);
  const c = (k) => luma(g.fg[k]) / luma(g.bg[k]); assert.ok(Math.abs(c(i) - c(o)) < 0.05);
});

test("fried-light paint: what it leaves alone: SMALL, see-through ground, one flat ground, what is kept", () => {
  const L = createLighting(COLS, ROWS), g = painted(0x0b0908), keep = new Uint8Array(g.n); keep[7] = 1; g.ch[5] = SMALL; g.fg[5] = 0x123456; g.bg[6] = TRANSPARENT;
  L.paint(g, { hour: 23, flat: 0x0b0908, keep });
  assert.equal(g.fg[5], 0x123456); assert.equal(g.bg[6], TRANSPARENT); assert.equal(g.fg[7], 0xc0c0c0); assert.equal(g.bg[100], 0x0b0908); assert.ok(luma(g.fg[100]) < 0.5);
});

test("fried-light paint: `to` leaves the painting as it was, and a grid of another size is left alone and said", () => {
  const L = createLighting(COLS, ROWS), g = painted(), was = createGrid(COLS, ROWS).copyFrom(g), out = createGrid(COLS, ROWS);
  assert.equal(L.paint(g, { hour: 19, to: out }), out); assert.equal(countDirty(g, was), 0); assert.ok(countDirty(out, was) === g.n); assert.equal(out.ch[9], g.ch[9]);
  const said = [], warn = console.warn; console.warn = (t) => said.push(t); try { const other = createGrid(10, 10); L.paint(other, { hour: 1 }); assert.equal(other.bg[0], 0); } finally { console.warn = warn; }
  assert.match(said[0], /10 x 10 does not fit this 60 x 30/);
});

test("fried-light paint: lamps come up as the day goes down, and by day nothing is swept for them", () => {
  const lamps = [{ id: "a", x: 30, y: 15, h: 5, radius: 10, color: 0xffb060 }], lit = (hour, l) => { const L = createLighting(COLS, ROWS), g = painted(); L.paint(g, { hour, lamps: l }); return [luma(g.bg[15 * COLS + 30]), L]; };
  assert.ok(lit(22, lamps)[0] > lit(22, null)[0] * 1.8); const [noon, L] = lit(12, lamps); assert.equal(noon, lit(12, null)[0]); assert.equal(L.kept, undefined);
});

test("fried-light paint: haze takes the ground further off than what stands on it", () => {
  const L = box(createLighting(COLS, ROWS), 28, 12, 31, 16, 3), g = painted(0x204010); L.paint(g, { haze: 0.5, contact: 0, strength: 0 });
  assert.ok(luma(g.bg[27 * COLS + 2]) > luma(g.bg[14 * COLS + 29]) && luma(g.bg[14 * COLS + 29]) > luma(0x204010));
});

test("fried-light day: a bad height is level ground, and a map of nothing is no harm", () => {
  const L = createLighting(COLS, ROWS); L.height[700] = NaN; L.height[900] = Infinity; L.height[1000] = -Infinity; L.daylight(); L.daylight(); assert.ok(["r", "g", "b"].every((c) => L.day[c].every(Number.isFinite)));
  assert.equal(L.daylight().changed, false, "nor does it change for ever"); createLighting(0, 0).daylight(); createLighting(1, 1).daylight(dayAt(18));
});

test("fried-light dayAt: any hour, no jumps, and the sun is always above the picture's middle", () => {
  let last = dayAt(0);
  for (let h = 0; h <= 48; h += 0.05) { const d = dayAt(h); assert.ok(d.from[1] < 0 && d.high > 0.25); for (const k of [0, 1, 2]) assert.ok(Math.abs(d.sky[k] + d.sun[k] - last.sky[k] - last.sun[k]) < 0.03, `at ${h}`); const turned = Math.hypot(d.from[0] - last.from[0], d.from[1] - last.from[1]); if (turned > 0.1) assert.ok(Math.max(...d.sun, ...last.sun) < 0.03, `the light turns at ${h} while it still throws a shadow`); last = d; }
  assert.deepEqual(dayAt(-2), dayAt(22)); assert.deepEqual(dayAt(NaN), dayAt(12)); assert.ok(dayAt(18).high < dayAt(12).high / 2, "low at dusk");
});

test("fried-light paint: nobody who doesn't ask for it pays for it or sees it", () => {
  const L = createLighting(COLS, ROWS); box(L, 28, 12, 31, 16, 3); L.relight({ ambient: 0.2, lights: [{ x: 10, y: 10 }] }); assert.equal(L.day, null); assert.equal(L._day, undefined);
});

test("fried-light paint: before fried-backing, the depth is there in characters alone too", () => {
  const L = createLighting(WIDE, TALL), g = createGrid(WIDE, TALL); paintVillage(g, L); L.paint(g, { hour: 17 }); createBacking({ own: true, on: false, flat: 0x0b0908 }).apply(g);
  const lit = [], dark = []; for (let i = 0; i < g.n; i++) { assert.equal(g.bg[i], 0x0b0908); if (L.height[i] === 0 && g.ch[i] !== 32) (L.day.g[i] < 0.62 ? dark : L.day.g[i] > 0.78 ? lit : []).push(luma(g.fg[i])); }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length; assert.ok(dark.length > 60 && mean(dark) < mean(lit) * 0.85);
});

test("fried-light stands: what is drawn from the front throws its shadow from where it stands", () => {
  // A tree six rows high up the screen, its foot on row 20, the sun low in the west.
  const tree = (feet) => { const L = createLighting(COLS, ROWS); for (let y = 12; y <= 20; y++) for (let x = 20; x <= 24; x++) { L.height[y * COLS + x] = 4; if (feet) L.stands(y * COLS + x, 20 - y, 2); } L.daylight({ ...WEST, high: 0.6, contact: 0 }); return L; };
  const dark = (L, y) => { let k = 0; for (let x = 25; x < COLS; x++) if (at(L, x, y) < open(L) * 0.7) k++; return k; }, feet = tree(true), without = tree(false);
  assert.ok(dark(feet, 20) > 5 && dark(feet, 14) === 0, `${dark(feet, 20)}, ${dark(feet, 14)}`); assert.ok(dark(without, 14) > 5, "heights alone: all the way up, as if it lay on the grass");
  assert.ok(at(feet, 22, 13) > open(feet) * 0.9, "and it doesn't stand in its own shadow");
});

test("fried-light stands: a wall that faces you is a little darker than a roof, and in no eaves' shadow by day all black", () => {
  const L = createLighting(COLS, ROWS); for (let y = 10; y <= 17; y++) for (let x = 20; x <= 40; x++) { L.height[y * COLS + x] = y < 15 ? 4 : 1.8; L.stands(y * COLS + x, 17 - y, 4, y < 15 ? 0 : 1); }
  L.daylight(dayAt(12.5)); assert.ok(at(L, 30, 16) < at(L, 30, 12) * 0.95 && at(L, 30, 16) > 0.55, `${at(L, 30, 16)}`); assert.ok(at(L, 30, 18) < 0.75, "its shadow lies before it");
  L.clearHeights().daylight(dayAt(12.5)); assert.ok(L.day.g.every((v) => v === open(L)), "and all of it can be taken away again");
});

test("fried-light stands: a fire lights the wall before it and its side of a roof taller than it is, and not the front of a hut it is behind", () => {
  const hut = (feet, lamp) => { const L = createLighting(COLS, ROWS); for (let y = 8; y <= 15; y++) for (let x = 20; x <= 36; x++) { L.height[y * COLS + x] = y < 13 ? 5 - Math.abs(x - 28) * 0.3 : 1.8; if (feet) L.stands(y * COLS + x, 15 - y, 4, y < 13 ? 0 : 1); } L.relight({ lights: [{ radius: 14, h: 2, ...lamp }] }); L.normals().ambient(0).point({ radius: 14, h: 2, ...lamp }); L.r.forEach((v, i) => assert.ok(Math.abs(v - L.kept.r[i]) < 1e-5, "point and relight agree")); return (x, y) => L.kept.r[y * COLS + x]; };
  const before = hut(true, { x: 28, y: 18 }), behind = hut(true, { x: 28, y: 9 }), right = hut(true, { x: 42, y: 14 });
  assert.ok(before(28, 14) > 0.5 && before(28, 11) > 0.2, `${before(28, 14)} ${before(28, 11)}`); assert.ok(behind(28, 14) < before(28, 14) * 0.2); assert.ok(right(34, 11) > right(22, 11) * 2.5, `${right(34, 11)} ${right(22, 11)}`);
  assert.equal(hut(false, { x: 28, y: 18 })(28, 11), 0, "heights alone answer as they always did");
});

test("fried-light relight: kept, with feet and with somebody walking by, it is the light worked out from nothing", () => {
  const cols = 68, rows = 60, at0 = { x: -2, y: -1 }, L = createLighting(cols, rows), g = createGrid(cols, rows), lights = LAMPS.map((l) => ({ ...l, x: l.x + 2, y: l.y + 1 })); paintVillage(g, L, at0);
  for (let k = 0; k < 14; k++) { const spot = onTheWay(24 + k), movers = k % 5 ? [{ x: spot.x + 1, foot: spot.y + 1, wide: 3 }] : null; if (k === 9) for (let i = 1000; i < 1010; i++) { L.height[i] = 3; L.stands(i, 2, 1); }
    const done = L.relight({ lights, movers }), F = createLighting(cols, rows); F.height.set(L.height); F.stands(0, 0, 0); F.foot.set(L.foot); F.deep.set(L.deep); F.upright.set(L.upright); F.relight({ lights, movers }); assert.deepEqual(L.kept.r, F.kept.r, `step ${k}`); if (k && k !== 9) assert.ok(done.full < 4, "a lamp far from them is left alone"); }
});

test("fried-light movers: somebody who walks throws a shadow the heights never heard of, and leaves none behind", () => {
  const L = createLighting(COLS, ROWS), day = { ...WEST, contact: 0 }; L.daylight(day); const bare = L.day.g.slice();
  const done = L.daylight({ ...day, movers: [{ x: 20, foot: 15, wide: 2, tall: 2 }] }); assert.ok(at(L, 23, 15) < 0.7); assert.equal(at(L, 23, 13), 1);
  L.daylight({ ...day, movers: [{ x: 30, foot: 15, wide: 2, tall: 2 }] }); assert.equal(at(L, 23, 15), 1); assert.ok(at(L, 33, 15) < 0.7); assert.equal(L.height[15 * COLS + 30], 0);
  L.daylight(day); assert.deepEqual(L.day.g, bare); assert.ok(done.changed);
  assert.doesNotThrow(() => L.daylight({ ...day, movers: [{ x: -5, foot: 3 }, { x: 58, foot: 99 }, { x: NaN, foot: NaN }] }));
});

test("fried-light paint: a view that slides over a larger lighting shows the same light on the same ground, and works nothing out", () => {
  const L = createLighting(120, 90), all = createGrid(120, 90); paintVillage(all, L, { x: -26, y: -16 }); const whole = createGrid(120, 90); L.paint(all, { hour: 8, to: whole });
  for (const [x0, y0] of [[28, 14], [29, 14], [40, 20], [0, 0], [60, 60]]) {
    const view = createGrid(60, 30); for (let y = 0; y < 30; y++) for (let x = 0; x < 60; x++) { const i = y * 60 + x, j = (y + y0) * 120 + x + x0; view.ch[i] = all.ch[j]; view.fg[i] = all.fg[j]; view.bg[i] = all.bg[j]; }
    L.paint(view, { hour: 8, inset: [x0, y0] }); for (let y = 0; y < 30; y++) for (let x = 0; x < 60; x++) assert.equal(view.bg[y * 60 + x], whole.bg[(y + y0) * 120 + x + x0]);
  }
  assert.equal(L.daylight({ ...dayAt(8), view: [60, 60, 119, 89] }).changed, false); assert.equal(L.daylight({ ...dayAt(8), view: [59, 60, 118, 89] }).cells, 30);
  // (What is not seen is worked out when somebody asks.)
  const F = createLighting(120, 90); F.height.set(L.height); F.stands(0, 0, 0); F.foot.set(L.foot); F.deep.set(L.deep); F.upright.set(L.upright); F.daylight(dayAt(8)); for (const [x, y] of [[3, 3], [58, 40], [119, 0], [70, 70]]) assert.equal(L.lightAt(x + 0.5, y + 0.2)[1], F.day.g[y * 120 + x]);
});

test("fried-light inset: a game that paints only what is in view, and a rim round it, sees no light jump as the view slides", () => {
  const cols = 60, rows = 40, rim = [28, 14], W = cols + 56, H = rows + 28, L = createLighting(W, H), big = createGrid(W, H), view = createGrid(cols, rows); let last = null;
  for (let k = 0; k < 8; k++) {
    const at0 = { x: -30 + k, y: -20 + (k >> 1) }; L.clearHeights(); paintVillage(big, L, at0); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x, j = (y + 14) * W + x + 28; view.ch[i] = big.ch[j]; view.fg[i] = big.fg[j]; view.bg[i] = big.bg[j]; }
    L.paint(view, { hour: 17.8, inset: rim }); const now = view.bg.slice(); let jumps = 0;
    if (last) { const dy = (k >> 1) - ((k - 1) >> 1); for (let y = 0; y < rows - dy; y++) for (let x = 0; x < cols - 1; x++) if (now[y * cols + x] !== last[(y + dy) * cols + x + 1]) jumps++; assert.ok(jumps < cols * rows * 0.001, `${jumps} jumps`); }
    last = now;
  }
});

// A country larger than any sheet: what of it lies under one whose corner is at (ox, oy).
const land = (() => { const W = 260, H = 200, L = createLighting(W, H), g = createGrid(W, H); paintVillage(g, L, { x: -80, y: -70 }); return { W, H, L, g }; })();
const SHEETS = ["height", "foot", "deep", "upright"];
function write(L, ox, oy, box = [0, 0, L.cols - 1, L.rows - 1]) { if (!L.foot) L.stands(0, 0, 0); for (const k of SHEETS) for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) L[k][y * L.cols + x] = land.L[k][(oy + y) * land.W + ox + x]; }
function shown(cols, rows, x0, y0) { const g = createGrid(cols, rows); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x, j = (y0 + y) * land.W + x0 + x; g.ch[i] = land.g.ch[j]; g.fg[i] = land.g.fg[j]; g.bg[i] = land.g.bg[j]; } return g; }

test("fried-light movers: a lamp sees them too, and paint's own ground for them is the one relight lays", () => {
  const go = (movers, how) => { const L = createLighting(40, 20), g = createGrid(40, 20); g.bg.fill(0x808080); const lights = [{ id: 1, x: 10.5, y: 10.5, h: 2, radius: 14 }]; if (how) L.paint(g, { hour: 23, lamps: lights, movers }); else L.relight({ lights, movers }); return [...L.kept.r]; }, who = [{ x: 16, foot: 10, wide: 2, tall: 1.8 }];
  const none = go(null, true), some = go(who, true); assert.ok(some[10 * 40 + 19] < none[10 * 40 + 19] * 0.5, "a shadow behind them"); assert.equal(some[10 * 40 + 3], none[10 * 40 + 3]); assert.deepEqual(go(who, false), some);
});

test("fried-light slide: a view that moved gives the picture worked out from nothing, by day and night, with people and lamps", () => {
  const W = 100, H = 60, view = [44, 30], inset = [28, 14], L = createLighting(W, H); let ox = 60, oy = 50;
  const steps = [[0, 0], [1, 0], [2, 0], [0, 1], [-1, -1], [3, 2], [0, 0], [7, -4], [-6, 0], [120, 0], [-119, 3], [1, 1]];
  for (const hour of [9, 17.6, 22]) for (const [k, [dx, dy]] of steps.entries()) {
    L.slide(dx, dy); ox += dx; oy += dy; if (k === 6) land.L.height[(oy + 25) * land.W + ox + 50] += 2;
    write(L, ox, oy);
    const o = { hour, inset, movers: [{ x: 130 + k - ox, foot: 80 - oy, wide: 3 }, { x: 118 - ox, foot: 76 - oy }], lamps: [{ id: 1, x: 120.5 - ox, y: 85.5 - oy, h: 3, radius: 14, color: 0xffb060 }, { id: 2, x: 70 - ox, y: 60 - oy, h: 4, radius: 30 }] };
    const a = L.paint(shown(...view, ox + 28, oy + 14), o), F = createLighting(W, H); write(F, ox, oy); const b = F.paint(shown(...view, ox + 28, oy + 14), o);
    assert.deepEqual(a.bg, b.bg, `${hour}, step ${k}`); assert.deepEqual(a.fg, b.fg);
    for (let i = 14; i < 44; i++) assert.deepEqual(L.day.r.subarray(i * W + 28, i * W + 72), F.day.r.subarray(i * W + 28, i * W + 72));
  }
});

test("fried-light slide: only the new edge is worked out, and only it need be written", () => {
  const W = 100, H = 60, view = [28, 14, 71, 43], L = createLighting(W, H), of = dayAt(10); write(L, 60, 50); assert.equal(L.daylight({ ...of, view }).cells, 44 * 30, "what is not seen is not worked out");
  L.slide(2, 0); write(L, 62, 50, [W - 2, 0, W - 1, H - 1]); const done = L.daylight({ ...of, view }); assert.ok(done.changed && !done.whole && done.cells < 44 * 30 / 3, `${done.cells} cells`);
  const F = createLighting(W, H); write(F, 62, 50); for (const k of SHEETS) assert.deepEqual(L[k], F[k]);
  F.daylight({ ...of, view }); for (let y = 14; y < 44; y++) assert.deepEqual(L.day.g.subarray(y * W + 28, y * W + 72), F.day.g.subarray(y * W + 28, y * W + 72));
  assert.equal(L.slide(NaN, 1).daylight({ ...of, view }).changed, false, "a slide to nowhere is none");
});

test("fried-light slide: a fire that the edge of what is lit cuts off sends the same light, however the view lies", () => {
  const W = 100, H = 60, L = createLighting(W, H); let last = null, jumps = 0, all = 0;
  for (let k = 0; k < 12; k++) {
    const ox = 60 + k; if (k) L.slide(1, 0); write(L, ox, 50); const now = L.paint(shown(44, 30, ox + 28, 64), { hour: 23, inset: [28, 14], lamps: [{ id: 1, x: 112.5 - ox, y: 27.5, h: 3.2, radius: 27, color: 0xffa050, power: 1.6 }] }).bg.slice();
    if (last) for (let y = 0; y < 30; y++) for (let x = 0; x < 43; x++) { all++; if (now[y * 44 + x] !== last[y * 44 + x + 1]) jumps++; } last = now;
  }
  assert.ok(jumps < all * 0.0005, `${jumps} of ${all}`);
});

test("fried-light day: a bad height that becomes level ground is no change, whatever stands behind it", () => {
  const L = createLighting(30, 8), F = createLighting(30, 8), set = (T, h) => { T.height[0] = h; T.stands(0, 5, 1); T.height[5 * 30] = -0.5; T.daylight(dayAt(10)); };
  set(L, NaN); set(L, 0); set(F, 0); assert.deepEqual(L.day.r, F.day.r);
});

// ---- the page
const { createApp } = await import("../examples/depth/app.js");
const { createMouse } = await import("../addons/fried-probe.js");
function page(w, h, options = {}) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = createApp({ canvas: canvas(), over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick(ms += 50); }, line = (y) => String.fromCodePoint(...Array.from({ length: app.hud.cols }, (_, x) => app.hud.ch[y * app.hud.cols + x] || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" }), spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + (x + 0.5) * r.width / app.hud.cols, r.top + (y + 0.5) * r.height / app.hud.rows]; };
  const press = (name) => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) { mouse.click(spot(x + 1, y)); run(0.1); return; } } assert.fail(`no ${name} in\n${all()}`); };
  return { app, run, line, all, press, mouse, spot, over };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-light's depth page at ${w} x ${h}: every word whole, buttons and bars for a finger, nothing wider than the screen`, () => {
  const p = page(w, h), { app } = p; p.run(0.5);
  const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w); assert.ok(3 * r.height / app.hud.rows >= 40);
  for (const word of ["DEPTH", "COLOURS", "CLOCK", "Hour", "Strength"]) assert.ok(p.all().includes(word), word); assert.match(p.line(0), /08:\d\d, morning/);
  const hour = app.set.hour; p.run(1); assert.ok(app.set.hour > hour, "the clock runs"); p.press("CLOCK"); const stood = app.set.hour; p.run(1); assert.equal(app.set.hour, stood);
  const shades = () => new Set(app.shown.bg).size, deep = shades(); p.press("DEPTH"); p.run(0.2); assert.ok(shades() < deep * 0.7, `${shades()} of ${deep}`); assert.match(p.line(1), /flat/); p.mouse.click(p.spot(app.hud.cols >> 1, 8)); p.run(0.2); assert.ok(app.set.depth, "a tap on the picture turns it too");
  p.press("COLOURS"); p.run(0.2); assert.equal(shades(), 1); p.press("INK ONLY"); p.run(0.2);
  // Dragged with a finger, and straying off the bar, to its end and back.
  for (const id of ["hour", "strength"]) { const b = app.bars.find((q) => q.id === id), read = () => app.set[id], y = b.y + 2; p.mouse.down(0, p.spot(b.x + 2, y)); p.run(0.1); const low = read(); p.mouse.move(p.spot(b.x + b.w - 2, Math.max(0, y - 6))); p.run(0.1); assert.ok(read() > low + 1, `${id} ${low} ${read()}`); p.mouse.move(p.spot(b.x + (b.w >> 1), y)); p.run(0.1); p.mouse.up(); p.run(0.1); const mid = read(); p.mouse.move(p.spot(b.x + 2, y)); p.run(0.1); assert.equal(read(), mid, "let go is let go"); assert.ok(p.all().split("\n").every((l) => l.length === app.hud.cols)); }
});

test("fried-light's depth page: asked to hold still, it moves only when touched", () => {
  const p = page(390, 844, { still: true }); p.run(1); const hour = p.app.set.hour, was = createGrid(p.app.shown.cols, p.app.shown.rows).copyFrom(p.app.shown); p.run(2); assert.equal(p.app.set.hour, hour); assert.equal(countDirty(was, p.app.shown), 0);
});

test("fried-light's depth page: the windows shine by night", () => { const g = createGrid(WIDE, TALL); paintVillage(g, { height: new Float32Array(g.n) }); lightWindows(g); assert.equal(g.bg.filter((c) => c === 0xf0b048).length, 9); assert.equal(LAMPS.length, 4); });
