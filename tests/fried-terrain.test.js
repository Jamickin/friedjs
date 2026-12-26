import test from "node:test";
import assert from "node:assert/strict";
import { createGround, terrainView, drawTerrain, lattice, drape } from "../addons/fried-terrain.js";
import { createGrid } from "../addons/fried-grid.js";

// A path from west to east over a hill 60 high, on ground 1000 by 600.
const hill = (x) => 100 + 60 * Math.exp(-((x - 500) ** 2) / (2 * 120 * 120));
const path = Array.from({ length: 81 }, (_, i) => [100 + i * 10, 300, hill(100 + i * 10)]);
const ground = () => createGround({ x: 0, y: 0, w: 1000, h: 600, cell: 10 }).lay(path, { reach: 120, soft: 30 }).settle();
const view = (more = {}) => terrainView({ cols: 80, rows: 40, x: 500, y: 300, unit: 12.5, base: 130, ...more });
const look = { ramp: [1, 2, 3, 4], every: 10, dark: 0 };
const rowsOf = (g) => Array.from({ length: g.rows }, (_, y) => String.fromCodePoint(...g.ch.subarray(y * g.cols, (y + 1) * g.cols)));

test("fried-terrain: only the ground round a path is known, and it takes the path's height", () => {
  const g = ground();
  assert.ok(Math.abs(g.at(300, 300).h - hill(300)) < 3);
  assert.ok(g.at(500, 300).h > 145 && g.at(500, 300).h <= 160);
  assert.equal(g.at(500, 500).known, 0, "further off than its reach: dark");
  assert.ok(g.at(500, 360).known > 0 && g.at(500, 360).known < g.at(500, 305).known);
  assert.equal(g.at(-50, 300).known, 0); assert.equal(g.at(5000, 300).known, 0);
  assert.ok(g.low >= 100 && g.high <= 160.001);
});

test("fried-terrain: laid in two halves, the ground comes out the same", () => {
  const a = ground(), b = createGround({ x: 0, y: 0, w: 1000, h: 600, cell: 10 });
  b.lay(path.slice(0, 40), { reach: 120, soft: 30 }).settle(); b.lay(path.slice(40), { reach: 120, soft: 30 }).settle();
  for (const x of [150, 400, 495, 505, 800]) assert.ok(Math.abs(a.at(x, 320).h - b.at(x, 320).h) < 0.01);
});

test("fried-terrain: a big ground gets bigger squares, not more of them than `most`", () => {
  const g = createGround({ x: 0, y: 0, w: 50000, h: 50000, cell: 10, most: 10000 });
  assert.ok(g.nx * g.ny < 10500);
  assert.throws(() => createGround({ x: 0, y: 0, w: 0, h: 5, cell: 1 }), RangeError);
});

test("fried-terrain: a cell and the ground under it lead to each other, turned and tilted", () => {
  for (const turn of [0, 45, 90, 200]) for (const tilt of [90, 60, 30]) {
    const v = view({ turn, tilt, lift: 3 }), p = v.ground(21, 9), q = v.project(p.x, p.y, 130);
    assert.ok(Math.abs(q.cx - 21) < 1e-6 && Math.abs(q.cy - 9) < 1e-6, `turn ${turn}, tilt ${tilt}`);
  }
  const north = view().project(500, 400, 130), east = view({ turn: 90 }).project(600, 300, 130);
  assert.ok(north.cy < 20 && Math.abs(north.cx - 40) < 1e-6, "north is up");
  assert.ok(east.cy < 20 && Math.abs(east.cx - 40) < 1e-6, "turned a quarter, east is up");
  assert.ok(view({ tilt: 45 }).project(500, 300, 160).cy < 20, "tilted, higher ground is higher in the picture");
  assert.ok(Math.abs(view().project(500, 300, 160).cy - 20) < 1e-6, "from above it isn't");
});

test("fried-terrain: what isn't known is left as it was", () => {
  const g = createGrid(80, 40).clear("?", 9);
  const land = drawTerrain(g, ground(), view(), look);
  assert.equal(g.ch[0], "?".codePointAt(0)); assert.equal(land.known[0], 0);
  assert.ok(land.known[20 * 80 + 40] > 0.8);
  assert.ok(rowsOf(g).join("").match(/[-|/\\]/), "it has height lines");
  const bare = createGrid(80, 40);
  drawTerrain(bare, ground(), view(), { ...look, every: 0 });
  assert.ok(!rowsOf(bare).join("").match(/[-|/\\]/), "and none when they're off");
});

test("fried-terrain: panned by whole cells, the same characters move over", () => {
  const g = ground(), a = createGrid(80, 40), b = createGrid(80, 40), v = view().snap();
  drawTerrain(a, g, v, look);
  drawTerrain(b, g, terrainView({ ...view(), x: v.x + 5 * 12.5, y: v.y }).snap(), look);
  const [ra, rb] = [rowsOf(a), rowsOf(b)];
  for (let y = 0; y < 40; y++) assert.equal(ra[y].slice(6, 78), rb[y].slice(1, 73), "row " + y);
});

test("fried-terrain: tilted, the ground stands up on a side, and a hill hides what is behind it", () => {
  // Looking along the path from its west end, the hill between.
  const v = view({ turn: 90, tilt: 25, lift: 4 }), g = createGrid(80, 40);
  const land = drawTerrain(g, ground(), v, { ...look, floor: 60, edge: 0.2 });
  assert.ok(land.side.some((s) => s > 0), "it has a side");
  let seen = 0, hidden = 0, last = false;
  drape(land, v, path, (x, y, i, t, away) => { if (away) hidden++; else seen++; if (i > 45 && i < 60) last ||= away; });
  assert.ok(seen > 5 && hidden > 0 && last, `seen ${seen}, hidden ${hidden}`);
  // From above nothing hides anything.
  const flat = drawTerrain(createGrid(80, 40), ground(), view(), look);
  drape(flat, view(), path, (x, y, i, t, away) => assert.equal(away, false));
});

test("fried-terrain: a path with the pen lifted has a gap, and dots lie only in the dark", () => {
  const v = view(), land = drawTerrain(createGrid(80, 40), ground(), v, look), cols = new Set();
  drape(land, v, [path[0], path[10], null, path[50], path[60]], (x) => cols.add(x));
  assert.ok(cols.size > 10 && ![...cols].some((x) => x > 20 && x < 46));
  let dots = 0;
  lattice(land, v, 100, 100, (x, y) => { dots++; assert.equal(land.known[y * 80 + x], 0); });
  assert.ok(dots > 20);
});
