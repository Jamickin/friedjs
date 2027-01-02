import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createGrid, TRANSPARENT } from "../addons/fried-grid.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { arrowFor, createAtlas, createMapView, mapSource, SORTS, SORT_NAMES } from "../addons/fried-atlas.js";
import { blocks, edgeSign, mapSign, MAP_LOOKS, plain, radar, relief, roadSign, roundStep, streets } from "../addons/fried-atlas-looks.js";
import { drawTilted } from "../addons/fried-atlas-tilt.js";
import { createMinimap } from "../addons/fried-minimap.js";
import { createApp, WAYS } from "../examples/atlas/app.js";
import { COST, createWays, TOWN, WORDS } from "../examples/atlas/town.js";

const freeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
const MAP = freeze({
  fried: "map 1", size: [0, 0, 200, 120], ground: { stuff: "grass", grid: [0, 0, 3, 2, 100], h: [0, 10, 20, 0, 30, 60] }, kinds: { house: { w: 12, d: 8 }, tree: { w: 4 } },
  areas: [{ id: "lake", stuff: "water", name: "Lake", at: [40, 80], r: 25 }, { id: "wood", stuff: "forest", poly: [[120, 70], [190, 70], [180, 110], [130, 112]] }, { id: "yard", stuff: "square", box: [80, 20, 100, 40], turn: 30 }],
  lines: [{ id: "a", kind: "street", name: "Church Street", wide: 6, points: [[0, 50], [110, 50], [200, 30]] }, { id: "b", kind: "path", wide: 1, points: [[110, 50], [115, 118]] }, { id: "m", kind: "highway", wide: 14, points: [[0, 10], [200, 12]] }],
  props: [{ id: "h1", kind: "house", x: 60, y: 62 }, { id: "h2", kind: "house", x: 150, y: 60, turn: 4 }, { id: "t", kind: "tree", x: 20, y: 30 }], locked: { real: { lines: [{ id: "r", kind: "river", wide: 5, points: [[160, 0], [165, 120]] }] } },
});
// A look that only says what lies where, to be read back.
const bare = (more = {}) => ({ ground: 0, ink: 0xffffff, cell(c) { c.ch = 48 + c.sort; c.fg = c.way + 1; }, ...more });
const sorts = (g) => Array.from(g.ch, (c) => c - 48), sortAt = (g, [x, y]) => SORT_NAMES[g.ch[Math.floor(y) * g.cols + Math.floor(x)] - 48];
const same = (a, b, say) => { assert.deepEqual(a.ch, b.ch, say); assert.deepEqual(a.fg, b.fg, say); assert.deepEqual(a.bg, b.bg, say); };

test("fried-atlas: what lies where comes out where it lies, and the map stays as it is", () => {
  const atlas = createAtlas(MAP, { look: bare() }), g = createGrid(100, 30), v = createMapView({ box: atlas.box, cols: 100, rows: 30 }); assert.equal(v.unit, 2); assert.ok(atlas.draw(g, v));
  for (const [x, y, sort] of [[40, 80, "water"], [150, 90, "trees"], [90, 30, "floor"], [30, 50, "road"], [30, 10, "main"], [60, 62, "building"], [150, 60, "building"], [20, 30, "trees"], [162, 60, "water"], [5, 110, "grass"], [113, 90, "path"]]) assert.equal(sortAt(g, v.to(x, y)), sort, `${x}, ${y}`);
  const far = createMapView({ box: null, cols: 20, rows: 10, unit: 1, x: -40, y: 50 }); const s = createGrid(20, 10); atlas.draw(s, far); assert.ok(sorts(s).every((k) => k === SORTS.void), "past the map there is nothing");
});

test("fried-atlas: a street is in one piece at any size and turn, however thin", () => {
  for (const unit of [0.7, 1, 2.2, 5, 11]) for (const turn of [0, 22.5, 45, 137, 270]) for (const look of [bare(), bare({ thin: true }), bare({ sub: [2, 4] })]) {
    const atlas = createAtlas({ size: [0, 0, 200, 120], lines: [{ id: "a", kind: "street", wide: 3, points: [[10, 20], [90, 50], [95, 110], [190, 60]] }] }, { look }), cols = Math.ceil(240 / unit) + 6, rows = Math.ceil(120 / unit) + 6, g = createGrid(cols, rows); atlas.draw(g, createMapView({ cols, rows, unit, turn, x: 100, y: 60 }));
    const on = new Set(); g.ch.forEach((c, i) => { if (c - 48 === SORTS.road) on.add(i); }); assert.ok(on.size > 3); const go = [on.values().next().value]; on.delete(go[0]);
    while (go.length) { const o = go.pop(), x = o % cols; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < cols && on.delete(o + b * cols + a)) go.push(o + b * cols + a); } assert.equal(on.size, 0, `unit ${unit}, turn ${turn}: loose pieces`);
  }
  // Nearly level or nearly upright: it joins at its corners too, so that it can be drawn in lines that meet.
  for (const points of [[[2, 20], [98, 38]], [[40, 2], [55, 58]], [[98, 20], [2, 38]]]) {
    const a = createAtlas({ size: [0, 0, 100, 60], lines: [{ kind: "street", wide: 1, points }] }, { look: plain() }), g = createGrid(100, 30), v = createMapView({ box: a.box, cols: 100, rows: 30, unit: 1 }); a.draw(g, v); const text = gridText(g); assert.match(text, /[┐└┌┘]/); assert.ok(!/[╱╲]/.test(text), text);
    const joins = { "─": "lr", "│": "ud", "┐": "ld", "└": "ur", "┌": "rd", "┘": "lu" }, rows = text.split("\n").map((r) => [...r]); let open = 0; rows.forEach((r, y) => r.forEach((ch, x) => { for (const [d, dx, dy, back] of [["l", -1, 0, "r"], ["r", 1, 0, "l"], ["u", 0, -1, "d"], ["d", 0, 1, "u"]]) if (joins[ch]?.includes(d) && !joins[rows[y + dy]?.[x + dx]]?.includes(back)) open++; })); assert.ok(open <= 2, "only its two ends are open: " + open + "\n" + text);
  }
});

test("fried-atlas: a map that was pulled about is the same as one drawn there at once, and costs what came in", () => {
  for (const make of Object.values(MAP_LOOKS)) for (const turn of [0, 30]) {
    const old = createAtlas(MAP, { look: make() }), v = createMapView({ cols: 50, rows: 20, unit: 1, x: 90, y: 60, turn }), a = createGrid(50, 20), b = createGrid(50, 20); old.draw(a, v);
    for (const [dx, dy] of [[3, 0], [-20, 4], [0, -9], [41, 13]]) { v.pan(dx, dy); old.draw(a, v); createAtlas(MAP, { look: make() }).draw(b, v); same(a, b, `${make.name} ${turn} ${dx} ${dy}`); }
    old.draw(a, v); assert.equal(old.last.made, 0, "standing still it paints nothing"); v.pan(1, 0); old.draw(a, v); assert.ok(old.last.made <= 3);
  }
});

test("fried-atlas: a few tiles at a time for a slow phone, the middle first, and the same picture in the end", () => {
  const a = createAtlas(MAP, { look: streets(), most: 2 }), v = createMapView({ cols: 100, rows: 48, unit: 1, x: 100, y: 60 }), g = createGrid(100, 48), all = createGrid(100, 48); assert.equal(a.draw(g, v), false); assert.equal(a.last.made, 2); const left = a.last.left; assert.ok(left > 4); assert.notEqual(g.bg[24 * 100 + 50], a.look.ground + 1);
  let n = 1; while (!a.draw(g, v)) assert.ok(n++ < 40); createAtlas(MAP, { look: streets() }).draw(all, v); same(g, all); const few = createAtlas(MAP, { look: streets(), keep: 3 }); few.draw(g, v); same(g, all, "with hardly any kept too");
});

test("fried-atlas: every look draws everything there is, with colours behind and without, and sets only real characters", () => {
  const all = { size: [0, 0, 170, 40], height: (x, y) => x + y * 2, stuff: (x) => SORT_NAMES[Math.min(16, Math.floor(x / 10))] };
  for (const [id, make] of Object.entries(MAP_LOOKS)) for (const on of [true, false]) {
    const look = make(), a = createAtlas(all, { look, backing: { on } }), v = createMapView({ box: a.box, cols: 170, rows: 20 }), g = createGrid(170, 20); assert.ok(a.draw(g, v), id); assert.equal(a.back, on); const papers = new Set(g.bg);
    if (on) assert.ok(papers.size > 2, `${id} has colours behind it`); else assert.deepEqual([...papers], [look.ground], `${id} on one flat ground`);
    for (let i = 0; i < g.n; i++) { assert.ok(g.ch[i] >= 32 && g.ch[i] < 0x2900 && Number.isInteger(g.ch[i])); assert.ok(g.fg[i] <= 0xffffff && g.bg[i] <= 0xffffff); } if (!on) for (const k of ["road", "main", "building", "water", "trees"]) { let n = 0; for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) if (g.ch[y * 170 + SORTS[k] * 10 + x] !== 32) n++; assert.ok(n > 10, `${id} without colours shows ${k}`); }
  }
  const a = createAtlas(all, { look: blocks() }); assert.ok(a.back); a.backing = false; assert.ok(!a.back); assert.throws(() => streets({ colors: { raod: 1 } }), /no sort "raod"/); assert.throws(() => blocks({ colors: { road: "#fff" } }), /a number, 0xRRGGBB/);
  const c = { sort: SORTS.road, roads: 15, way: 0, same: 15, x: 0, y: 0, grain: 0 }; assert.equal(roadSign(c), "┼"); assert.equal(roadSign({ ...c, roads: 10 }, true), "╔"); assert.equal(roadSign({ ...c, roads: 0, way: 2 }), "╱"); assert.equal(edgeSign({ same: 10 }), "┌"); assert.equal(edgeSign({ same: 15 }), ""); assert.equal(mapSign({ ...c, sort: SORTS.wall }), "#"); assert.deepEqual([12, 30, 70, 0.9].map((h) => roundStep(h)), [1, 2, 5, 0.1]); assert.equal(roundStep(0), 0);
});

test("fried-atlas: names stand where there is room, none over another, and keep their spot while the map is pulled", () => {
  const a = createAtlas(MAP, { look: plain() }), v = createMapView({ cols: 80, rows: 30, unit: 1, x: 60, y: 60 }), g = createGrid(80, 30); a.draw(g, v, { names: true }); const text = gridText(g); assert.ok(text.includes("Church Street") && text.includes("Lake"), text);
  const at = () => a.named(v).find((n) => n.name === "Church Street"), s = at().s; for (let i = 0; i < 12; i++) { v.pan(-1, 0); assert.deepEqual(at().s, s); } const places = [0, 1, 2, 3, 4].map((k) => ({ x: 80 + k, y: 60, name: "place " + k })); assert.equal(a.named(v, { own: false, places }).length, 1);
  const busy = a.named(v, { busy: [[0, 0, 80, 30]] }); assert.equal(busy.length, 0); v.zoomTo(9); assert.ok(!a.named(v).some((n) => n.name === "Church Street" && n.cells.length + 2 > 212 / v.unit), "a street shorter than its name has none");
});

test("fried-atlas: a view keeps its spot when it is zoomed, tells the same both ways, and doesn't leave the map", () => {
  for (const smooth of [0, 1]) for (const turn of [0, 40, 90, 215]) {
    const v = createMapView({ box: [0, 0, 1000, 800], cols: 60, rows: 30, unit: 3, turn, smooth, x: 500, y: 400 }); for (const [x, y] of [[510, 420], [470, 390]]) { const [cx, cy] = v.to(x, y), [ax, ay] = v.at(cx, cy); assert.ok(Math.hypot(ax - x, ay - y) < 1e-6); }
    const spot = v.at(14, 9); v.zoom(2, 14, 9); const now = v.at(14, 9); assert.ok(Math.hypot(now[0] - spot[0], now[1] - spot[1]) < v.unit * 3, `${smooth} ${turn}`); const was = v.at(30, 15); v.pan(5, 0); const p = v.to(...was); assert.ok(Math.abs(p[0] - 35) < 1.01 && Math.abs(p[1] - 15) < 1.01);
    assert.ok(smooth ? v.stretch >= 1 && v.stretch <= v.step + 1e-9 && v.slide[0] <= 0 && v.slide[0] > -1 : v.stretch === 1 && v.slide[0] === 0);
  }
  const v = createMapView({ box: [0, 0, 100, 400], cols: 50, rows: 25 }); assert.equal(v.unit, 8); v.pan(900, 900); assert.deepEqual([v.x, v.y], [50, 200], "wholly in view it stays in the middle"); v.zoom(16); v.look(-500, 9000); assert.ok(Math.abs(v.at(0, 0)[0]) < 1 && Math.abs(v.at(0, 0)[1] - 400) < 1.5); for (let i = 0; i < 40; i++) v.zoom(2); assert.ok(v.unit >= v.least && v.unit > 0); for (let i = 0; i < 40; i++) v.zoom(0.5); assert.equal(v.unit, 8); v.size(25, 50); assert.equal(v.unit, 4, "a phone that is turned");
  v.fit(); v.size(50, 25); assert.equal(v.unit, 8, "what was fitted stays so"); const free = createMapView({ cols: 10, rows: 10, unit: 7 }); assert.ok(free.unit > 5 && free.unit < 9); free.look(1e6, -1e6); assert.equal(free.x, 1e6); free.zoom(NaN).look(NaN, 2).zoomTo(0); assert.equal(free.x, 1e6);
  assert.throws(() => createMapView({ cols: 0, rows: 4 }), /how many characters/); assert.throws(() => createMapView({ cols: 4, rows: 4, step: 1 }), /more than 1/);
  assert.deepEqual([90, 0, 180, 270, 45].map((t) => arrowFor(t)).join(""), "↑→←↓↗"); assert.equal(arrowFor(0, 90), "↑", "on a map whose up is east");
});

test("fried-atlas: what is fitted, and the furthest zoom, leave no edge out", () => {
  const sees = (v, b) => [[0, 1], [2, 1], [0, 3], [2, 3]].every(([i, j]) => { const [cx, cy] = v.to(b[i], b[j]); return cx > -1e-4 && cy > -1e-4 && cx < v.cols + 1e-4 && cy < v.rows + 1e-4; });
  // As the village found it: 16 of its 720 were cut off, and the furthest was never reached.
  const v = createMapView({ box: [0, 0, 720, 720], cols: 56, rows: 22 }); assert.ok(sees(v, v.box)); assert.equal(v.unit, v.most); v.zoom(4); assert.ok(v.unit < v.most); const units = new Set(); for (let i = 0; i < 9; i++) { v.zoom(1 / Math.SQRT2); units.add(v.unit); } assert.equal(v.unit, v.most); assert.ok(sees(v, v.box));
  const steps = [...units].sort((a, b) => a - b); for (let i = 1; i < steps.length; i++) assert.ok(steps[i] / steps[i - 1] > 1.15, "no press of a button that hardly does a thing: " + steps);
  // Maps that don't begin at 0, odd numbers of rows, any turn; and a part of a map.
  for (const box of [[0, 0, 720, 720], [-360, -360, 360, 360], [13, -77, 400, 31], [-5, 2, 95, 900]]) for (const [cols, rows] of [[56, 22], [57, 23], [20, 61], [111, 30]]) for (const turn of [0, 90, 37, 200]) {
    const v = createMapView({ box, cols, rows, turn }), said = `${box}, ${cols} x ${rows}, ${turn}`; assert.ok(sees(v, box), said); assert.ok(v.unit < Math.max(box[2] - box[0], box[3] - box[1]) * 3 / Math.min(cols, rows * 2), "and no further off than it has to be: " + said);
    const w = (box[2] - box[0]) / 5, h = (box[3] - box[1]) / 5, part = [box[0] + w, box[1] + h * 3.3, box[0] + w * 2, box[1] + h * 4.3]; v.fit(part); assert.ok(sees(v, part), "a part, " + said); v.fit(); assert.ok(sees(v, box));
  }
  const m = createMinimap(MAP, { look: plain(), cols: 21, rows: 11, unit: 3 }); for (let i = 0; i < 12; i++) m.zoom(0.5); assert.equal(m.unit, m.view.most); for (let i = 0; i < 24; i++) m.zoom(2); assert.ok(m.unit >= m.view.least && m.unit < m.view.least * 1.5);
});

test("fried-atlas: a game's own map, by functions, by its own names, changed while it runs", () => {
  const rows = ["######", "#..~~#", "#..~~#", "######"], map = { size: [0, 0, 6, 4], stuff: (x, y) => ({ "#": "bricks", ".": "floor", "~": "goo" })[rows[3 - Math.floor(y)][Math.floor(x)]], stamp: 0 }; const a = createAtlas(map, { look: bare(), as: { bricks: "wall", goo: "water" }, aspect: 1 }), v = createMapView({ box: a.box, cols: 6, rows: 4, aspect: 1 }), g = createGrid(6, 4); a.draw(g, v);
  assert.equal(gridText(g).replace(/./g, (c) => ({ wall: "#", floor: ".", water: "~" })[SORT_NAMES[c.codePointAt(0) - 48]]), rows.join("\n")); rows[1] = "#....#"; a.draw(g, v); assert.equal(sortAt(g, [3, 1]), "water", "it can't know by itself"); map.stamp++; a.draw(g, v); assert.equal(sortAt(g, [3, 1]), "floor"); rows[1] = "#~~~~#"; a.fresh().draw(g, v); assert.equal(sortAt(g, [1, 1]), "water");
  const asked = (x, y) => { assert.ok(x >= 0 && x < 6 && y >= 0 && y < 4, `asked about ${x}, ${y}`); return x; }, strict = { size: [0, 0, 6, 4], stuff: (x, y) => (asked(x, y), "floor"), height: asked };
  for (const look of [plain(), relief(), radar()]) { const s = createGrid(40, 20); for (const turn of [0, 30, 90]) createAtlas(strict, { look }).draw(s, createMapView({ cols: 40, rows: 20, unit: 0.5, x: 3, y: 2, turn })); const m = createMinimap(strict, { look, cols: 21, rows: 11, unit: 1, up: "ahead" }); m.at(5.9, 3.9, 30); m.draw(s); drawTilted(s, createAtlas(strict, { look }), createMapView({ box: [0, 0, 6, 4], cols: 40, rows: 20 })); }
  const quiet = console.warn, heard = []; console.warn = (t) => heard.push(t); try { const s = mapSource({ size: [0, 0, 9, 9], areas: [{ stuff: "wibble", at: [4, 4], r: 2 }] }); assert.equal(s.areas[0].sort, SORTS.land); mapSource({ size: [0, 0, 9, 9], areas: [{ stuff: "wibble", at: [4, 4], r: 2 }] }); } finally { console.warn = quiet; } assert.equal(heard.length, 1); assert.match(heard[0], /nothing says what "wibble" is/);
  const none = createAtlas(MAP, { look: bare(), as: { house: null, street: null } }), w = createGrid(100, 30), u = createMapView({ box: none.box, cols: 100, rows: 30 }); none.draw(w, u); assert.ok(!sorts(w).includes(SORTS.road) && !sorts(w).includes(SORTS.building));
  assert.throws(() => createAtlas(null, { look: bare() }), /a map is an object/); assert.throws(() => createAtlas(MAP), /a look says/); assert.throws(() => createAtlas(MAP, { look: bare(), as: { tar: "raod" } }), /no such sort/); const empty = createAtlas({}, { look: bare() }); empty.draw(g, createMapView({ cols: 6, rows: 4 }));
  const own = createAtlas({ size: [0, 0, 20, 20], areas: [{ stuff: "park", color: 0x123456, x: [0, 20] }] }, { look: blocks() }), o = createGrid(20, 10); own.draw(o, createMapView({ box: own.box, cols: 20, rows: 10 })); assert.ok(o.bg.every((c) => c === 0x123456), "a colour that stands in the map itself");
});

test("fried-atlas: a map from the side: sky, ground by its height, water, and things that stand", () => {
  const map = freeze({ form: "side", size: [0, 200], high: 60, ground: { stuff: "tar", points: [[0, 0], [100, 20], [200, 0]] }, kinds: { church: { w: 20, h: 30 }, bird: { w: 6, h: 4 } }, areas: [{ id: "pool", stuff: "water", box: [140, 170], deep: 10 }], props: [{ id: "c", kind: "church", x: 50 }, { id: "b", kind: "bird", x: 100, up: 30 }] });
  const a = createAtlas(map, { look: bare(), as: { bird: "thing" } }), v = createMapView({ box: a.box, cols: 200, rows: 34, unit: 1 }), g = createGrid(200, 34); a.draw(g, v, { marks: [{ x: 20, up: 40, ch: "@" }] });
  for (const [x, up, sort] of [[50, 25, "building"], [100, 52, "thing"], [100, 40, "sky"], [10, 1, "road"], [100, 5, "land"], [155, 5, "water"]]) assert.equal(sortAt(g, v.to(x, up)), sort, `${x}, ${up}`); const [cx, cy] = v.to(20, 40); assert.equal(g.ch[Math.floor(cy) * 200 + Math.floor(cx)], 64);
  const m = createMinimap(map, { look: plain(), as: { bird: "thing" }, cols: 30, rows: 11, unit: 2 }), s = createGrid(30, 11); m.at(50, 20); m.draw(s); assert.ok(!gridText(s).includes("N"), "there is no north from the side"); assert.throws(() => drawTilted(g, a, v), /from the side already/);
});

// As much of fried-world's createWorld as the painter asks for (the true one is drawn in fried-world.test.js): what its rules put down comes tile by tile, and streets that grow.
test("fried-atlas: a world is asked tile by tile, and not for what would not be seen", () => {
  let asked = 0, grew = 0; const map = { size: [0, 0, 640, 640], ground: { stuff: "grass" }, areas: [], rules: [{ kind: [["tree", 1]], size: [1, 2] }], kinds: {}, props: [{ id: "h", kind: "house", x: 100, y: 100 }] }, line = { id: "g", kind: "street", by: "rule", wide: 6, points: [[700, 0], [700, 640]] }, h = { id: "h", kind: "house", x: 100, y: 100, turn: 0, w: 40, d: 30, h: 5 };
  const world = { map, stamp: 1, size: [0, 0, 640, 640], piece: 64, growing: true, between(x0, x1, { y0, y1 }) { asked++; const out = [h]; for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) for (let y = Math.ceil(y0 / 50) * 50; y <= y1; y += 50) out.push({ kind: "tree", x: x + 25, y: y + 25, w: 4, d: 4, h: 5 }); return out.filter((t) => t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1); }, lines: () => [], kind: (k) => (k === "tree" ? { w: 4, d: 4 } : { w: 40, d: 30 }), thing: (id) => (id === "h" ? h : null), height: () => 3, at() { grew++; return { parts: [{ line }] }; } };
  const a = createAtlas(world, { look: bare() }), g = createGrid(60, 30), v = createMapView({ cols: 60, rows: 30, unit: 1, x: 100, y: 100 }); a.draw(g, v); assert.ok(asked > 0); assert.equal(sortAt(g, v.to(100, 100)), "building"); v.look(700, 300); a.draw(g, v); assert.equal(sortAt(g, v.to(700, 300)), "road", "a street that grew"); assert.equal(sortAt(g, v.to(725, 325)), "trees");
  const before = asked; v.zoomTo(30); v.look(100, 100); const quiet = console.warn; console.warn = () => {}; try { a.draw(g, v); } finally { console.warn = quiet; } assert.equal(asked, before, "a town seen from high up isn't filled in"); assert.equal(sortAt(g, v.to(100, 100)), "building", "what stands on the map itself is still there"); world.stamp = 2; a.draw(g, v); assert.ok(a.last.made > 0, "a world that changed"); assert.throws(() => drawTilted(g, a, v), /no end to read heights/);
});

test("fried-minimap: goes along, turns with who looks, and points from its rim at what lies outside", () => {
  for (const round of [false, true]) {
    const m = createMinimap(MAP, { look: plain(), cols: 21, rows: 11, unit: 1, round }), g = createGrid(40, 20); g.clear("z", 1, 2); assert.equal(m.at(100, 60, 90), true); assert.equal(m.at(100, 60, 90), false, "nothing new, nothing to draw"); assert.equal(m.at(100.2, 60, 92), false); assert.equal(m.at(102, 60, 90), true); assert.equal(m.at(102, 60, 0), true, "they look another way");
    const far = { x: 190, y: 60, ch: "*", fg: 0xff0000, rim: true }, close = { x: 97, y: 60, ch: "h", fg: 0x00ff00 }; m.at(100, 60, 90); assert.ok(m.draw(g, 5, 4, { marks: [far, close, { x: NaN, y: 1, rim: true }] })); const text = gridText(g).split("\n"); assert.equal(text[4 + 5][5 + 10], "↑", "the one it goes with is in the middle"); assert.ok(text[9].includes("h")); assert.equal(text[9][5 + 20], "→", text.join("\n")); assert.equal(text[4][5 + 10], "N"); assert.equal(text[0], "z".repeat(40)); assert.equal(text[9].slice(0, 5) + text[9].slice(26), "z".repeat(19), "it stays in its place"); assert.equal(text[4][5] === "z", round, "the corners of a round one are left alone");
    assert.deepEqual(m.hit(0, 0), null); const [x, y] = m.hit(10.5, 5.5); assert.ok(Math.hypot(x - 100, y - 60) < 2); assert.equal(m.zoom(2).at(100, 60, 90), true); assert.ok(m.unit < 1);
  }
  const m = createMinimap(MAP, { look: bare(), cols: 23, rows: 13, unit: 1, up: "ahead", round: true, outside: TRANSPARENT }), g = createGrid(23, 13); m.at(100, 50, 0); m.draw(g); assert.equal(g.ch[6 * 23 + 11], "↑".codePointAt(0), "who looks east is looking up"); assert.equal(g.bg[0], TRANSPARENT); assert.equal(g.ch[6 * 23], "N".codePointAt(0), "and north is on the left");
  assert.equal(SORT_NAMES[g.ch[2 * 23 + 11] - 48], "road", "the street they are in runs up the picture"); m.up = "north"; m.at(100, 50, 0); m.draw(g); assert.equal(g.ch[6 * 23 + 11], "→".codePointAt(0)); assert.equal(SORT_NAMES[g.ch[6 * 23 + 4] - 48], "road");
  const held = createMinimap(MAP, { look: bare(), cols: 21, rows: 11, unit: 1, inside: true, rim: false }), s = createGrid(21, 11); held.at(0, 0); held.draw(s, 0, 0); assert.ok(!sorts(s).includes(SORTS.void), "stopped at the map's edge"); const two = createMinimap(held.atlas, { cols: 9, rows: 7 }); assert.equal(two.atlas, held.atlas); two.at(10, 10); two.draw(s);
  assert.throws(() => createMinimap(MAP, { look: bare(), cols: 3 }), /5 or more/); assert.throws(() => createMinimap(MAP, { look: bare(), up: "south" }), /"north" or "ahead"/); assert.equal(two.at(NaN, 2), false);
});

test("fried-atlas-tilt: hills stand up, and a tap finds the spot that shows there", () => {
  const map = { size: [0, 0, 200, 200], height: (x, y) => Math.max(0, 40 - Math.hypot(x - 100, y - 100)), areas: [{ stuff: "water", at: [40, 40], r: 20 }] }, a = createAtlas(map, { look: streets() }), g = createGrid(100, 60), v = createMapView({ box: a.box, cols: 100, rows: 60 }); let hill = 1e9;
  for (const turn of [0, 45, 180]) for (const tilt of [90, 50, 30]) { v.turn = turn; v.fit(); const t = drawTilted(g, a, v, { tilt, lift: 1.5, marks: [{ x: 40, y: 40, ch: "@" }], trails: [{ points: [[20, 20], [180, 180]] }], names: true }); let n = 0; for (const [x, y] of [[60, 50], [100, 100], [140, 70], [100, 60]]) { const [cx, cy] = t.to(x, y), s = t.at(cx, cy); if (s && Math.hypot(s[0] - x, s[1] - y) < v.unit * 7) n++; } assert.ok(n >= 3, `${turn} ${tilt}: ${n}`); assert.ok(gridText(g).includes("@")); assert.equal(t.at(-1, 3), null); if (!turn) { const up = t.to(100, 100)[1]; assert.ok(up <= hill + 1e-9); hill = tilt === 90 ? up : up; } }
  const b = createGrid(100, 60), w = createMapView({ box: a.box, cols: 100, rows: 60, unit: 1, x: 100, y: 100 }); drawTilted(b, a, w, {}); const c = createGrid(100, 60); drawTilted(c, a, w, {}); same(b, c); const flat = createAtlas({ size: [0, 0, 50, 50] }, { look: plain() }); drawTilted(g, flat, createMapView({ box: flat.box, cols: 100, rows: 60 }), { edge: 0 });
  const hid = drawTilted(g, a, createMapView({ box: a.box, cols: 100, rows: 60 }), { tilt: 20, lift: 4, marks: [{ x: 100, y: 130, ch: "&", fg: 0xffffff, bg: 0 }] }), [hx, hy] = hid.to(100, 130); assert.notEqual(g.fg[Math.floor(hy) * 100 + Math.floor(hx)], 0xffffff, "what stands behind the hill is dim");
});

test("fried-atlas: types", { skip: !existsSync(new URL("../node_modules/.bin/tsc", import.meta.url)) && "tsc not installed" }, () => {
  const r = spawnSync(fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url)), ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/atlas.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`atlas page at ${w} x ${h}: every way to draw it, every switch, and they walk where the map is tapped`, () => {
  const ctx = new Proxy({ measureText: () => ({ width: 8 }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvases = { map: make(), mini: make(), ui: make(), land: { style: {} } }, app = createApp({ canvases, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make } }), mouse = createMouse(app.ptr.props, { target: canvases.ui, type: "touch" }), text = () => gridText(app.words);
  let ms = 0; const run = (s) => { for (let i = 0; i < s * 20; i++) app.loop.tick((ms += 50)); }, px = (x, y) => { const r = canvases.ui.getBoundingClientRect(); return [r.left + ((x + 0.5) * r.width) / app.words.cols, r.top + ((y + 0.5) * r.height) / app.words.rows]; };
  const press = (name) => { const p = findText(app.words, name); assert.ok(p, `"${name}" is on the screen:\n${text()}`); mouse.click(px(p.x, p.y)); run(0.1); }; run(0.2);
  assert.ok((3 * canvases.ui.getBoundingClientRect().height) / app.words.rows >= 40, "a finger finds the buttons"); const mini = canvases.mini.getBoundingClientRect(); assert.ok(mini.left >= 0 && mini.left + mini.width <= w && mini.width < w * 0.6);
  for (let k = 0; k < WAYS.length; k++) { assert.ok(text().includes(WAYS[k].name)); press("›"); } assert.ok(text().includes(WAYS[0].name), "round again");
  for (const name of ["Lay it on a table", "Names", "Background colours", "Round minimap", "Minimap turns with them", "Smooth, not 8-bit", "Minimap in", "Follow the walker"]) { press("More"); const p = findText(app.words, name); assert.ok(p && p.x + name.length <= app.words.cols, name); press(name); press("[×]"); run(0.2); }
  assert.ok(app.set.tilt && app.set.smooth && app.set.ahead && app.set.follow && !app.set.names && !app.set.colours && !app.set.round); Object.assign(app.set, { tilt: false, smooth: false, follow: false }); app.lay(); run(0.1);
  const u = app.view.unit; press("+"); assert.ok(app.view.unit < u); press("-"); const from = [app.me.x, app.me.y], b = canvases.map.getBoundingClientRect(); mouse.click([30, Math.round(parseFloat(canvases.land.style.height) * 0.6)]); run(0.1); assert.ok(app.trail.length > 1, "a way"); run(1.5); assert.ok(Math.hypot(app.me.x - from[0], app.me.y - from[1]) > 10); assert.ok(b.width >= w);
  const x = app.view.x; mouse.down(0, [w / 2, 120]); for (let i = 1; i <= 8; i++) mouse.move([w / 2 - i * 8, 120]); mouse.up(0); assert.ok(app.view.x > x, "pulled"); for (let i = 0; i < 60; i++) run(1); assert.ok(app.me.x >= 0 && app.me.x <= 480, "they go on by themselves");
});

test("atlas page: its town is a map without a fault, and who walks there keeps out of the water", () => {
  const ids = [...TOWN.props, ...TOWN.lines, ...TOWN.areas].map((q) => q.id); assert.equal(new Set(ids).size, ids.length); assert.ok(TOWN.props.length > 60 && TOWN.props.every((p) => p.x > 0 && p.x < 480 && p.y > 0 && p.y < 640 && TOWN.kinds[p.kind])); assert.deepEqual(JSON.parse(JSON.stringify(TOWN)), TOWN, "plain data");
  const a = createAtlas(TOWN, { as: WORDS, look: bare() }), g = createGrid(1, 1), v = createMapView({ cols: 1, rows: 1, unit: 4, least: 4, most: 4 }), at = (x, y) => { v.look(x, y); a.draw(g, v); return SORT_NAMES[g.ch[0] - 48]; }, way = createWays((x, y) => COST[at(x, y)] ?? 3), w = way(166, 348, 420, 500); assert.ok(w.length > 20); assert.ok(w.slice(1).every(([x, y]) => at(x, y) !== "water")); assert.ok(w.filter(([x, y]) => ["road", "main", "path"].includes(at(x, y))).length > w.length / 2, "mostly by the streets");
});
