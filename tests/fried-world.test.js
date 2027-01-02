import { test } from "node:test";
import assert from "node:assert/strict";
import { code, cos, createShape, dice, roll, shapeFault, sin } from "../addons/fried-shape.js";
import { checkMap, createWorld, way } from "../addons/fried-world.js";
import { createZones } from "../addons/fried-zones.js";
import { createMesh } from "../addons/fried-mesh.js";
import { block, cone, createModels, roof } from "../addons/fried-world-mesh.js";
import { createAtlas, createMapView, SORT_NAMES } from "../addons/fried-atlas.js";
import { createMinimap } from "../addons/fried-minimap.js";
import { createGrid } from "../addons/fried-grid.js";
import { applyDiff, createEdit, diffMaps, emptyStretches, fromText, joinFaults, toText } from "../addons/fried-world-edit.js";

const KINDS = { tree: { w: 4, h: 6 }, bush: { w: 2, h: 1 }, house: { w: 12, d: 8, h: 5 }, lamp: { w: 0.4, h: 5 }, gate: { w: 3, d: 0.3, h: 2 }, eagle: { w: 3, h: 1 } };
const LAND = { fried: "map 1", form: "land", seed: 7, size: [-200, -200, 200, 200], kinds: KINDS, ground: { stuff: "grass", hills: [[6, 120]] }, lines: [{ id: "main", kind: "street", wide: 8, points: [[-200, 0], [0, 10], [200, 0]] }], props: [{ id: "h1", kind: "house", x: 40, y: 40, turn: 30 }], rules: [{ id: "trees", kind: [["tree", 3], ["bush", 1]], every: 12, on: ["grass"] }] };
const SIDE = { fried: "map 1", form: "side", seed: 7, size: [0, 1000], kinds: KINDS, ground: { points: [[0, 0], [100, 0], [200, 12], [300, 12], [400, 3], [1000, 0]] }, props: [{ id: "church", kind: "house", x: 250, keep: 30 }], rules: [{ id: "trees", kind: "tree", every: 20 }] };
const all = (w) => { const [x0, y0, x1, y1] = w.size; return w.between(x0, x1, { y0, y1, out: [] }); };
const put = (l) => l.map((t) => `${t.id} ${t.kind} ${t.x} ${t.y} ${t.turn}`).sort();

test("shape: sine and dice are their own, and the same everywhere", () => {
  for (let d = -400; d < 400; d += 7.3) { assert.ok(Math.abs(sin(d) - Math.sin(d * Math.PI / 180)) < 1e-8); assert.ok(Math.abs(cos(d) - Math.cos(d * Math.PI / 180)) < 1e-8); }
  assert.equal(roll(7, 1, 2), roll(7, 1, 2)); assert.notEqual(roll(7, 1, 2), roll(7, 2, 1)); assert.notEqual(code("ab", "c"), code("a", "bc"));
  let sum = 0; const next = dice(3); for (let i = 0; i < 4000; i++) sum += next(); assert.ok(Math.abs(sum / 4000 - 0.5) < 0.02);
  for (let a = 0; a < 360; a += 5) { const d = Math.abs(way(cos(a), sin(a)) - a); assert.ok(Math.min(d, 360 - d) < 0.11, `way ${a}`); }
});
test("shape: round, box, drawn, along a line, a stretch and a band of heights", () => {
  const line = () => ({ points: [[0, 0], [100, 0], [100, 50]], wide: 10 });
  const s = (d, form) => createShape(d, { form, line });
  assert.equal(s({ at: [10, 0], r: 5 }).has(14, 0), true); assert.equal(s({ at: [10, 0], r: 5 }).out(18, 0), 3); assert.equal(s({ at: [10, 0], r: 5 }).deep(12, 0), 3);
  const ball = s({ at: [10, 0, 50], r: 5 }, "side"); assert.equal(ball.has(10, 999, 52), true); assert.equal(ball.has(10, 0, 0), false);
  const box = s({ box: [0, 0, 10, 4], turn: 90 }); assert.equal(box.has(5, 6), true); assert.equal(box.has(9, 2), false);
  assert.equal(s({ poly: [[0, 0], [10, 0], [0, 10]] }).has(2, 2), true); assert.equal(s({ poly: [[0, 0], [10, 0], [0, 10]] }).has(8, 8), false);
  assert.equal(s({ poly: [[0, 0], [10, 0], [0, 10]] }, "side").has(2, 77, 2), true, "from the side a drawn shape is x and up");
  const along = s({ along: "l", from: 90, to: 120 }); assert.equal(along.has(50, 0), false); assert.equal(along.has(100, 15), true); assert.equal(along.has(100, 40), false);
  assert.equal(s({ x: [3, 8] }).has(5, 1e6), true); assert.equal(s({ x: [3, 8], up: [10, 20] }).has(5, 0, 5), false); assert.equal(s({}).has(1, 2, 3), true);
  for (const d of [{ at: [10, 5], r: 5 }, { box: [0, 0, 10, 4], turn: 30 }, { poly: [[0, 0], [10, 0], [0, 10]] }, { along: "l", from: 90, to: 120 }, { at: [0, 0, 9], r: 3 }]) { const q = s(d), next = dice(5); for (let i = 0; i < 50; i++) { const p = q.spot(next); assert.ok(q.has(...p, 1e-6), JSON.stringify([d, p])); } }
  assert.match(shapeFault({ at: [1, 2] }), /r has to be/); assert.match(shapeFault({ box: [1, 2] }), /box/); assert.equal(shapeFault({ box: [1, 2] }, true), "");
});

test("world: the same map is the same world, from whichever side one comes", () => {
  const a = createWorld(LAND), b = createWorld(structuredClone(LAND)), seen = new Map();
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) seen.set(`${i}:${j}`, put(a.at(i, j).props));
  for (let i = 3; i >= -4; i--) for (let j = 3; j >= -4; j--) assert.deepEqual(put(b.at(i, j).props), seen.get(`${i}:${j}`));
  assert.ok(all(a).length > 200); assert.notDeepEqual(put(all(createWorld({ ...LAND, seed: 8 }))), put(all(a)));
});
test("world: what is filled in keeps clear of streets, of what was placed and of itself", () => {
  const w = createWorld({ ...LAND, rules: [{ id: "lamps", kind: "lamp", every: 30, beside: { line: "street", from: 1 } }, ...LAND.rules] }), l = all(w), made = l.filter((t) => t.from === "trees"), lamps = l.filter((t) => t.kind === "lamp");
  assert.ok(made.length > 150); assert.ok(lamps.length >= 24, String(lamps.length));
  for (const t of made) { const r = w.road(t.x, t.y, 50); if (r) assert.ok(r.d >= 4 + t.w / 2 - 1e-9); assert.ok(Math.hypot(t.x - 40, t.y - 40) > 4 + t.w / 2); for (const o of made) if (o !== t) assert.ok(Math.hypot(o.x - t.x, o.y - t.y) >= (o.w + t.w) / 2 - 1e-9); for (const o of lamps) assert.ok(Math.hypot(o.x - t.x, o.y - t.y) >= (o.w + t.w) / 2 - 1e-9); }
  for (const t of lamps) assert.ok(Math.abs(w.road(t.x, t.y, 9).d - 5) < 0.2);
});
test("world: one thing moved by hand changes only what is close by", () => {
  const a = createWorld(LAND), b = createWorld({ ...LAND, props: [{ ...LAND.props[0], x: 100, y: -90 }] }), A = all(a).filter((t) => t.by === "rule"), B = new Set(put(all(b).filter((t) => t.by === "rule")));
  for (const t of A) if (Math.min(Math.hypot(t.x - 40, t.y - 40), Math.hypot(t.x - 100, t.y + 90)) > 40) assert.ok(B.has(put([t])[0]), t.id);
  const more = createWorld({ ...LAND, rules: [...LAND.rules, { id: "extra", kind: "bush", every: 30 }] }); assert.deepEqual(put(all(more).filter((t) => t.from === "trees")), put(A), "a rule after it changes nothing");
});
test("world: real data wins over the hand, the hand over rules, and each thing says which it is", () => {
  const real = { covers: { box: [-50, -50, 50, 50] }, ground: { grid: [-50, -50, 3, 3, 50], h: [0, 5, 10, 0, 5, 10, 0, 5, 10] }, props: [{ id: "roof", kind: "house", x: -20, y: 20 }] }, map = { ...LAND, ground: { stuff: "grass", hills: [[30, 60]], mounds: [{ at: [0, 30], r: 20, high: 9 }] } };
  const w = createWorld(map, { locked: { city: real } }); assert.equal(w.thing("roof").by, "real"); assert.equal(w.thing("roof").from, "city"); assert.equal(w.thing("h1").by, "hand"); assert.equal(all(w).find((t) => t.from === "trees").by, "rule");
  assert.ok(Math.abs(w.height(0, 30) - 5) < 1e-9, "a hill by hand doesn't change measured ground"); assert.ok(Math.abs(w.height(25, -10) - 7.5) < 0.4);
  for (let x = -49; x < 120; x += 0.5) assert.ok(Math.abs(w.height(x + 0.5, 3) - w.height(x, 3)) < 1.2, `no step at ${x}`);
  const before = JSON.stringify(real); createEdit(map, { world: w }).place("tree", { x: 1, y: 1 }); assert.equal(JSON.stringify(real), before);
  w.lock("city", null); assert.equal(w.thing("roof"), null);
});
test("world: heights from the side never go over the points, `level` keeps ground flat, water has a floor", () => {
  const w = createWorld({ ...SIDE, areas: [{ id: "flat", x: [500, 560], level: 2, soft: 40 }, { id: "sea", stuff: "water", x: [700, 900], level: 0, deep: 34, shore: 60 }] });
  for (let x = 0; x < 100; x += 3) assert.equal(w.height(x), 0); for (let x = 200; x <= 300; x += 5) assert.equal(w.height(x), 12); for (let x = 100; x < 450; x++) assert.ok(w.height(x) > -1e-9 && w.height(x) < 12 + 1e-9);
  assert.equal(w.height(530), 2); assert.equal(w.stuff(800), "water"); assert.equal(w.height(800), 0, "things float on it"); assert.equal(w.floor(800), -34); assert.equal(w.floor(650), w.height(650)); assert.ok(w.floor(710) > -5);
  assert.equal(w.height(250.5), createWorld(SIDE).height(250.5)); const s = []; w.slope(150, 0, s); assert.ok(s[0] > 0.1 && s[1] === 0);
});
test("world: room round one thing, layers of their own, and things that go back or up", () => {
  const w = createWorld({ ...SIDE, layers: [{ id: "front", depth: 1.8 }], props: [...SIDE.props, { id: "pole", kind: "lamp", x: 250, layer: "front" }], rules: [...SIDE.rules, { id: "crumbs", kind: "bush", every: 15, up: [40, 90] }, { id: "near", kind: "bush", every: 50, layer: "front" }] });
  for (const t of w.between(0, 1000, { out: [] })) if (t.from === "trees") assert.ok(Math.abs(t.x - 250) >= 6 + 2 + 30 - 1e-9, "keep"); assert.ok(w.between(214, 286, { out: [] }).every((t) => t.from !== "trees"));
  const front = w.between(0, 1000, { layer: "front", out: [] }); assert.ok(front.length > 10 && front.every((t) => t.layer === "front")); assert.ok(w.between(0, 1000, { out: [] }).every((t) => t.layer === null)); assert.ok(w.between(0, 1000, { out: [] }).filter((t) => t.from === "crumbs").length > 40, "what hangs in the air is clear of what stands under it");
});
test("world: a gate for each house, on the side where the street is", () => {
  const w = createWorld({ ...LAND, rules: [{ id: "gates", kind: "gate", beside: { kind: "house", from: 2 } }] }), g = all(w).filter((t) => t.kind === "gate"); assert.equal(g.length, 1); assert.ok(w.road(g[0].x, g[0].y, 99).d < w.road(40, 40, 99).d);
});
test("world: endless ground is off, waits for what has to be true, and then goes on without a step", () => {
  const off = createWorld(LAND); assert.equal(off.at(9, 9).props.length, 0); assert.equal(off.inside(900, 0), false); assert.equal(off.walker({ reach: 100 }).move(900, 900).came.length, 0);
  const map = { ...LAND, endless: { on: true, needs: "streets", roads: { every: 100, wander: 20, wide: 8, odds: 0.7 } } }, w = createWorld(map), made = put(all(w)); assert.equal(w.growing, false); assert.equal(w.at(9, 9).props.length, 0);
  w.facts.add("streets"); assert.equal(w.growing, true); assert.ok(w.at(9, 9).props.length > 5); assert.ok(w.at(-40, 33).props.length > 5);
  const near = (l) => l.filter((t) => { const q = t.split(" "); return Math.abs(q[2]) < 180 && Math.abs(q[3]) < 180; }); assert.deepEqual(near(put(all(w))), near(made), "what was there stays");
  assert.ok(w.road(240, -5, 60), "a street goes on from the one that ended"); const on = w.line("main:on"); assert.ok(on); assert.ok(Math.hypot(on.points[0][0] - 200, on.points[0][1]) < 1e-9);
  const [a, b] = on.points; assert.ok((b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.98, "the way it was going"); assert.ok([1, 2, 3, 4].some(() => w.road(on.points.at(-1)[0], on.points.at(-1)[1], 1)));
  for (let x = 150; x < 600; x += 1) assert.ok(Math.abs(w.height(x + 1, 3) - w.height(x, 3)) < 0.5);
  w.lock("new", { covers: { box: [300, -200, 500, 200] }, lines: [{ id: "true-street", kind: "street", wide: 8, points: [[300, 50], [500, 50]] }] }); for (let x = 320; x < 480; x += 10) for (let y = -180; y < 180; y += 10) { const r = w.road(x, y, 0); if (r) assert.equal(r.line.id, "true-street"); }
});
test("world: a walker brings pieces, lets them go, a few at a time, and not to and fro", () => {
  const w = createWorld({ ...LAND, endless: { on: true } }), walk = w.walker({ reach: 150, most: 3 }); let n = walk.move(0, 0); assert.equal(n.came.length, 3); assert.ok(n.left > 0); while (n.left) n = walk.move(0, 0); const full = walk.pieces.size; assert.equal(walk.move(1, 1).came.length, 0);
  for (let i = 0; i < 40; i++) { const q = walk.move(i % 2 ? 9 : 0, 0); if (i > 20) assert.equal(q.came.length + q.went.length, 0); }
  let went = 0; for (let x = 0; x < 900; x += 20) went += walk.move(x, 0).went.length; assert.ok(went > 10); assert.ok(walk.pieces.size < full * 2);
  w.change({ ...w.map, seed: 9 }); const q = walk.move(900, 0); assert.ok(q.went.length > 0 && q.came.length === 3, "a changed map brings its pieces anew");
});
test("world: a kind nobody knows is a sentence and not an error, and a look can be swapped", () => {
  const w = createWorld({ ...LAND, props: [{ id: "x", kind: "spaceship", x: 0, y: 50 }] }); assert.match(w.problems.join(), /x is a spaceship/); assert.equal(w.kind("spaceship").missing, true);
  const was = put(all(w)); w.use("spaceship", { model: "mine", w: 1 }); assert.equal(w.kind("spaceship").model, "mine"); w.use("tree", { paint: 1, w: 99 }); assert.equal(w.kind("tree").w, 4, "the map's word on its size stays"); assert.deepEqual(put(all(w)), was);
});
test("world: what is wrong with a map is said in sentences, and never thrown", () => {
  const bad = { fried: "map 1", form: "land", size: [0, 0, 9, 9], trees: 1, kinds: KINDS, props: [{ id: "a", kind: "tree", x: 1, y: 1 }, { id: "a", kind: "tree", x: 99, y: 1 }, { id: "b", kind: "tree", x: 1.2, y: 1, up: -2 }, null, { id: "c", kind: "tree", x: "1", y: 2 }], zones: [{ id: "z", at: [1, 1] }, { id: "far", at: [500, 1], r: 2 }, { id: "o", along: "nowhere", odds: 3, holds: "dragon" }], rules: [{ id: "r", room: 3 }, { id: "s", kind: "tree", every: 1e-9, in: "wood" }, { id: "t", kind: "tree", every: 3, beside: { line: "canal" } }], lines: [{ id: "l", points: [[1, 1]] }] }, l = checkMap(bad).join("\n");
  for (const r of [/no part called trees/, /r: nothing reads room/, /Two things are called a/, /b stands in the ground/, /c: x has to be a number/, /z: r has to be more/, /reach the zone far/, /no such line/, /odds go from/, /no kind is called dragon/, /rule|r has no kind/, /nothing is called wood/, /no line is of that kind/, /l needs two points/, /stand in the same place/]) assert.match(l, r);
  const t = performance.now(); createWorld(bad).at(0, 0); assert.ok(performance.now() - t < 3000); assert.deepEqual(checkMap(null), ["A map has to be an object."]); assert.deepEqual(checkMap(LAND), []); assert.deepEqual(checkMap(SIDE), []);
  for (const junk of [{}, { props: 3, zones: {}, rules: [1, null], lines: [{}], ground: 5, endless: 1, kinds: 2, size: "a" }]) assert.doesNotThrow(() => { const w = createWorld(junk); w.at(0, 0); w.height(3, 3); checkMap(junk); });
  const proto = createWorld(JSON.parse('{"fried":"map 1","size":[0,0,9,9],"props":[{"id":"__proto__","kind":"constructor","x":1,"y":1}]}')); assert.equal(proto.at(0, 0).props[0].w, 1); assert.equal({}.kind, undefined);
});
test("world: asking how high it is makes a few plain numbers and never a list", () => {
  // (Node keeps a number that a function hands back in 12 bytes, and three or four are handed on here, as the engine pleases; a list on top of them would make it 90 and more. The best of twelve rounds: the first ones run before the code is made fast.)
  const w = createWorld(SIDE); let s = 0, each = Infinity; for (let k = 0; k < 12; k++) { const a = process.memoryUsage().heapUsed; for (let i = 0; i < 1e5; i++) s += w.height(i % 1000); const used = (process.memoryUsage().heapUsed - a) / 1e5; if (used >= 0) each = Math.min(each, used); } assert.ok(each < 72, `${each} bytes a question`); assert.ok(s > 0);
});

const walkThrough = (z, from, to, step = 5, dt = 0.05, up = 0) => { const out = []; for (let x = from; from < to ? x <= to : x >= to; x += from < to ? step : -step) for (const e of z.step(dt, { x, up })) out.push({ ...e, at: x }); return out; };
test("zones: in, come, out; a limit that frees, a rest, and an edge", () => {
  const z = createZones([{ id: "nest", at: [100], r: 20, holds: "eagle", most: 1, rest: 3, edge: 10 }], { form: "side" }); let l = walkThrough(z, 0, 200);
  assert.deepEqual(l.map((e) => `${e.type}${e.at}`), ["in80", "come80", "out135"]); const id = l[1].id; z.jump(0); assert.equal(walkThrough(z, 0, 200).filter((e) => e.type === "come").length, 0, "one at a time");
  assert.equal(z.done(id), true); assert.equal(z.done(id), false); z.jump(0); z.step(0.1, { x: 0 }); assert.equal(walkThrough(z, 60, 100).filter((e) => e.type === "come").length, 0, "it rests"); z.jump(0); z.step(1, { x: 0 }); z.step(5, { x: 0 }); assert.equal(walkThrough(z, 0, 200).filter((e) => e.type === "come").length, 1);
});
test("zones: from the start, every so often, total, props of their own, and going when they leave", () => {
  const z = createZones([{ id: "wires", x: [0, 50], when: "start", holds: "bush", count: [2, 4] }, { id: "taxis", x: [100, 200], holds: "house", every: 1, total: 3, leave: "go" }, { id: "washing", when: "start", props: [{ kind: "gate", x: 77, up: 3 }] }], { form: "side", seed: 3 }), l = walkThrough(z, 60, 300, 2);
  const first = l.filter((e) => e.at === 60); assert.ok(first.filter((e) => e.kind === "bush").length >= 2 && first.filter((e) => e.kind === "bush").every((e) => e.x >= 0 && e.x <= 50)); assert.ok(first.some((e) => e.kind === "gate" && e.x === 77 && e.up === 3));
  assert.equal(l.filter((e) => e.type === "come" && e.zone.id === "taxis").length, 3); assert.equal(l.filter((e) => e.type === "gone").length, 3);
});
test("zones: a throw belongs to the seed, the zone and the visit; the game may lean on the odds; a run begins anew", () => {
  const list = [{ id: "a", at: [100], r: 20, holds: [["eagle", 1], ["bush", 3]], odds: 0.5 }, { id: "b", at: [300], r: 20, holds: "tree", odds: 0.5 }], laps = (z, n = 12) => { const out = []; for (let k = 0; k < n; k++) { z.jump(0); out.push(...walkThrough(z, 0, 400).map((e) => `${k} ${e.type} ${e.zone.id} ${e.kind ?? ""} ${e.x ?? ""}`)); } return out; };
  const one = laps(createZones(list, { form: "side" })); assert.deepEqual(laps(createZones(list, { form: "side" })), one); const n = one.filter((s) => s.includes("come")).length; assert.ok(n > 4 && n < 20);
  assert.deepEqual(laps(createZones([{ id: "new", at: [50], r: 9, holds: "tree" }, ...list], { form: "side" })).filter((s) => !s.includes("new")), one, "one more zone changes no other");
  assert.equal(laps(createZones(list, { form: "side", odds: (z) => (z.id === "b" ? 1 : undefined) })).filter((s) => s.includes("come b")).length, 12);
  const z = createZones(list, { form: "side" }); z.run(1); const r1 = laps(z, 1); z.run(2); const r2 = laps(z, 6); z.run(1); assert.deepEqual(laps(z, 1), r1); assert.notDeepEqual(r2.slice(0, r1.length), r1.concat("x"));
});
test("zones: who goes through fast was in it, in the air too; a fact opens one; a saved game goes on", () => {
  const z = createZones([{ id: "thin", at: [500, 0, 90], r: 8, holds: "eagle", spot: "ahead" }, { id: "talk", x: [0, 50], needs: "phone" }], { form: "side" }); z.step(0.1, { x: 0, up: 90 }); let l = z.step(0.1, { x: 900, up: 90 }).map((e) => e.type); assert.deepEqual(l, ["in", "come", "out"]); z.step(0.1, { x: 0, up: 0 }); assert.deepEqual(z.step(0.1, { x: 900, up: 0 }).map((e) => e.type), [], "under it");
  const facts = new Set(), t = createZones([{ id: "talk", x: [0, 50], needs: "phone" }], { form: "side", facts }); assert.equal(t.step(0.1, { x: 10 }).length, 0); facts.add("phone"); assert.equal(t.step(0.1, { x: 10 })[0].type, "in"); facts.delete("phone"); assert.equal(t.step(0.1, { x: 10 })[0].type, "out");
  const again = createZones([{ id: "s", when: "start", holds: "bush" }], {}); assert.equal(again.step(0.1, { x: 0 }).length > 0, true); const saved = JSON.parse(JSON.stringify(again.save())), b = createZones([{ id: "s", when: "start", holds: "bush" }], {}); b.load(saved); assert.equal(b.step(0.1, { x: 0 }).filter((e) => e.type === "come").length, 0);
});
test("zones: of a world, with those that rules lay on endless ground", () => {
  const w = createWorld({ ...SIDE, zones: [{ id: "gate", x: [100, 120] }], rules: [{ id: "nests", every: 200, zone: { r: 30, holds: "eagle", up: [0, 200], most: 1 } }], endless: { on: true } }), z = createZones(w), l = walkThrough(z, 0, 5000, 4, 0.03, 10); assert.ok(l.filter((e) => e.type === "come").length > 12); assert.ok(l.some((e) => e.at > 4000)); assert.ok(l.some((e) => e.zone.id === "gate")); assert.ok(z.zones().length < 12);
  w.change({ ...w.map, zones: [{ id: "gate", x: [4900, 5100] }] }); assert.equal(z.step(0.1, { x: 5000 }).some((e) => e.type === "in" && e.zone.id === "gate"), true, "a zone that was moved is where it is now");
});

test("edit: place, move, take away, step back, and a drag is one step", () => {
  const w = createWorld(LAND), e = createEdit(LAND, { world: w }), id = e.place("tree", { x: 100, y: 100 }); assert.equal(id, "tree-1"); assert.equal(w.thing(id).x, 100); e.begin(); for (let i = 0; i < 9; i++) e.move(id, { x: 100 + i }); e.end(); assert.equal(w.thing(id).x, 108); e.undo(); assert.equal(w.thing(id).x, 100); e.redo(); assert.equal(w.thing(id).x, 108); e.take(id); assert.equal(w.thing(id), null); while (e.undo()); assert.equal(e.map, LAND); assert.equal(e.canUndo, false);
  const t = all(w).find((q) => q.from === "trees"), n = e.move(t, { x: t.x + 3 }); assert.equal(w.thing(n).by, "hand"); assert.equal(w.thing(n).kind, t.kind); assert.ok(!all(w).some((q) => q.id === t.id), "the old one is gone"); assert.deepEqual(Object.keys(e.map.props.at(-1)).sort(), ["id", "kind", "x", "y"]); const u = all(w).find((q) => q.from === "trees"); e.take(u); assert.ok(!all(w).some((q) => q.id === u.id));
  w.lock("city", { props: [{ id: "roof", kind: "house", x: -90, y: -90 }] }); assert.equal(e.move("roof", { x: 1 }), null); assert.equal(e.take(w.thing("roof")), false); assert.equal(e.place("house", { id: "roof", x: 1, y: 90 }), "house-1", "a name that real data has is taken");
  const z = e.zone({ at: [1, 1], r: 3 }); e.move(z, { r: 9, holds: "eagle" }); assert.equal(w.zones().at(-1).r, 9); e.move(z, { holds: undefined }); assert.ok(!("holds" in w.zones().at(-1)));
});
test("edit: as text and back, differences, joins and empty stretches", () => {
  assert.deepEqual(fromText(toText(LAND)).map, LAND); assert.equal(toText(fromText(toText(LAND)).map), toText(LAND)); assert.equal(toText(LAND).split("\n").filter((l) => l.includes('"h1"')).length, 1); assert.match(fromText("{\n\"a\": }").problems[0], /can't be read/); assert.equal(fromText("[]").map, null);
  const e = createEdit(LAND); e.place("tree", { x: 1, y: 90 }); e.move("h1", { x: 50 }); e.set({ seed: 9 }); const d = diffMaps(LAND, e.map); assert.deepEqual(d.map((c) => c.id ?? c.part).sort(), ["h1", "seed", "tree-1"]); assert.deepEqual(diffMaps(applyDiff(LAND, d), e.map), []); assert.deepEqual(diffMaps(applyDiff(e.map, diffMaps(e.map, LAND)), LAND), []);
  const a = createWorld(SIDE); assert.deepEqual(joinFaults(a, a), []); assert.match(joinFaults(a, createWorld({ ...SIDE, ground: { base: 9 } })).join(), /ends at 0 and goes on at 9/);
  assert.deepEqual(emptyStretches(a, 100), []); assert.match(emptyStretches(createWorld({ ...SIDE, rules: [] }), 300).join(), /nothing from 256 to 1000/);
});

test("mesh: a piece is a few meshes, things stand on the ground and face their way, streets have no gaps", () => {
  const w = createWorld({ ...LAND, kinds: { ...KINDS, arrow: { w: 2, d: 1, h: 1 } }, props: [{ id: "a", kind: "arrow", x: 10, y: 70, turn: 90 }] }), m = createModels(w, { stuff: { grass: { color: 1 }, street: { color: 2, dashes: { color: 3 } } } });
  const p = m.piece(w.at(0, 1)); assert.ok(p.meshes.length >= 2 && p.meshes.length < 12); for (const q of p.meshes) { assert.ok(q.mesh.positions.every(Number.isFinite)); }
  const nose = createMesh([1, 0, 0, 0, 0, 0.1, 0, 0, -0.1]); w.use("arrow", { model: nose }); const t = m.thing(w.thing("a"))[0].mesh.positions; assert.ok(Math.abs(t[0] - 10) < 1e-4 && Math.abs(t[2] + 71) < 1e-4, "turned to the left it looks along y, which is -z"); assert.ok(Math.abs(t[1] - w.height(10, 70)) < 1e-4);
  w.use("arrow", { model: block(40, 90, 10, 7), fit: true }); const f = m.thing(w.thing("a"))[0].mesh; assert.ok(Math.abs(f.min[1] - w.height(10, 70)) < 1e-4 && f.max[1] - f.min[1] <= 1.0001, "an STL of any size is made to fit");
  const road = m.piece(w.at(0, 0)).meshes.find((q) => q.color === 2).mesh; assert.ok(road.triangles > 20); for (let i = 0; i < road.triangles; i++) if (Math.abs(road.normals[i * 3 + 1]) > 0) assert.ok(road.normals[i * 3 + 1] > 0, "streets face up"); const g = m.piece(w.at(0, 1)).meshes.find((q) => q.color === 1).mesh; for (let i = 0; i < g.triangles; i++) assert.ok(g.normals[i * 3 + 1] > 0);
  const eye = [0, 60, 0], h = m.hit(eye, [0.3, -1, -0.4]); assert.ok(h && Math.abs(w.height(h.x, h.y) - (60 - Math.hypot(h.x, h.y) / 0.5)) < 0.01); assert.equal(m.hit(eye, [0, 1, 0]), null);
  for (const q of [block(1, 2), roof(3, 1, 2), roof(2, 1, 3, 0, 0.4), cone(1, 2), cone(1, 2, { top: 0.5 })]) { const c = [0, 1, 2].map((k) => (q.min[k] + q.max[k]) / 2); let out = 0; for (let i = 0; i < q.triangles; i++) { const o = i * 9, v = [0, 1, 2].map((k) => (q.positions[o + k] + q.positions[o + 3 + k] + q.positions[o + 6 + k]) / 3 - c[k]); if (v[0] * q.normals[i * 3] + v[1] * q.normals[i * 3 + 1] + v[2] * q.normals[i * 3 + 2] > -1e-6) out++; } assert.equal(out, q.triangles, "every face looks outwards"); }
});

test("world: its areas are all there for a painter, also those of real data, and the one that shows comes last", () => {
  const lake = { id: "lake", stuff: "water", box: [20, 0, 60, 40], deep: 2, name: "The dam" }, lawn = { id: "lawn", stuff: "grass", box: [0, 0, 40, 40] }, map = { fried: "map 1", size: [-64, -64, 64, 64], ground: { stuff: "sand" }, areas: [lawn, { id: "bad", stuff: "tar", r: -1, at: [0, 0] }], locked: { inside: { areas: [{ id: "yard", stuff: "tar", at: [-30, -30], r: 9 }] } } };
  const w = createWorld(map, { locked: { city: { areas: [lake] } } }), list = w.areas(); assert.deepEqual(list.map((a) => [a.id, a.by, a.from]), [["lawn", "hand", undefined], ["yard", "real", "inside"], ["lake", "real", "city"]]); assert.equal(list[2].name, "The dam"); assert.equal(list[2].deep, 2);
  for (let x = -60; x <= 60; x += 5) for (let y = -60; y <= 60; y += 5) { const top = list.filter((a) => w.shape(a).has(x, y)).at(-1); assert.equal(w.stuff(x, y), top ? top.stuff : "sand", `${x}, ${y}`); }
  list[2].stuff = "lava"; list.length = 0; assert.equal(w.stuff(50, 20), "water", "a painter may do with the list what it likes"); w.lock("city", null); assert.deepEqual(w.areas().map((a) => a.id), ["lawn", "yard"]); w.lock("city", { areas: [lake] }); assert.equal(w.areas().length, 3);
});

test("world: a layer is filled as far as it is seen, in its own lengths, and by nobody else's measure", () => {
  const map = { fried: "map 1", form: "side", seed: 7, size: [520, 1280], view: 200, kinds: { house: { w: 60, h: 54 } }, ground: { points: [[520, 0], [1280, 0]] }, layers: [{ id: "hills", depth: 0.25 }, { id: "front", depth: 1.8 }, { id: "moon", depth: 0.1, size: [0, 300] }], rules: ["hills", "front", "moon"].map((layer) => ({ id: layer, kind: "house", every: 90, stray: 0, layer })).concat({ id: "road", kind: "house", every: 90, stray: 0 }) };
  const w = createWorld(map), ends = (layer, v = w) => { const l = v.between(-3000, 9000, { layer, out: [] }); return [l[0].x, l.at(-1).x]; }, holds = ([a, b], lo, hi) => a >= lo && a < lo + 90 && b <= hi && b > hi - 90;
  assert.ok(holds(ends("hills"), 130 - 200, 320 + 200), `${ends("hills")}`); assert.ok(holds(ends("front"), 936 - 200, 2304 + 200), `${ends("front")}`); assert.ok(holds(ends("moon"), 0, 300)); assert.ok(holds(ends(null), 520, 1280)); assert.deepEqual(w.problems, []);
  // Wherever the picture stands, whether it begins at the player, has them in the middle or ends at them: no hole in any layer.
  for (const l of w.layers()) if (!l.size) for (let cam = 520; cam <= 1280; cam += 20) for (const left of [0, 100, 200]) { const from = cam * l.depth - left, seen = w.between(from, from + 200, { layer: l.id, out: [] }); assert.ok(seen.length >= 2, `${l.id} at ${cam}`); }
  // Without `view` there is room for a wide screen. Endless ground goes on for layers as well.
  const { view, ...bare } = map; void view; assert.ok(ends("hills", createWorld(bare))[1] > 320 + 400); const on = createWorld({ ...map, endless: { on: true } }); assert.ok(ends("front", on)[1] > 8800 && ends("hills", on)[0] < -2800);
});

test("world: the pieces of a layer come and go by the layer's own place, and the road's hold none of it", () => {
  const map = { fried: "map 1", form: "side", seed: 3, size: [0, 4000], view: 300, kinds: { house: { w: 30, h: 54 }, sign: { w: 4, h: 20 } }, layers: [{ id: "hills", depth: 0.25 }, { id: "front", depth: 2 }], props: [{ id: "tower", kind: "house", x: 900, layer: "hills" }, { id: "pole", kind: "sign", x: 7000, layer: "front" }], rules: [{ id: "h", kind: "house", every: 60, layer: "hills" }, { id: "gate", kind: "sign", beside: { kind: "house", from: 2 }, layer: "hills" }, { id: "yard", kind: "sign", every: 50, layer: "front", in: { x: [1000, 2000] } }] };
  const w = createWorld(map), road = w.walker({ reach: 300 }), hills = w.walker({ reach: 300, layer: "hills" }), front = w.walker({ reach: 300, layer: "front" }), ids = (k) => [...k.pieces.values()].flatMap((p) => p.props).map((t) => t.id); road.move(3600); hills.move(3600); front.move(3500);
  assert.deepEqual(ids(road), []); assert.ok(ids(hills).includes("tower")); assert.ok(ids(hills).includes("gate:tower"), "beside what stands on its own layer"); assert.ok(ids(front).includes("pole")); hills.move(400); assert.ok(!ids(hills).includes("tower"));
  const yard = w.between(0, 9000, { layer: "front", out: [] }).filter((t) => t.from === "yard"); assert.ok(yard.length > 10 && yard.every((t) => t.x >= 1000 && t.x <= 2000), "a shape on a layer is in its own lengths");
  const say = checkMap({ ...map, view: -1, props: [{ id: "lost", kind: "house", x: 3000, layer: "hills" }], layers: [{ id: "hills", depth: 0.25, size: [0, 1200] }, { id: "front", depth: 2, size: 4 }], rules: [{ id: "a", kind: "sign", every: 9, layer: "hills", on: "grass" }, { id: "b", zone: { r: 3 }, every: 9, layer: "hills" }] }).join("\n");
  for (const q of [/view has to be more than 0/, /lost is never seen: the layer hills shows 0 to 1200/, /front: size has to be/, /a asks for ground/, /b lays zones on the layer/]) assert.match(say, q);
});

test("zones: fifty of them cost a step little, and a new run or a saved one reaches each", () => {
  const list = Array.from({ length: 50 }, (_, i) => ({ id: "z" + i, at: [200 + i * 700, 0, 40], r: 90, holds: "eagle", total: 1 })), z = createZones(list, { seed: 4, form: "side" }), walk = () => { let n = 0; for (let x = 0; x < 35000; x += 40) n += z.step(0.1, { x, up: 30 }).filter((e) => e.type === "come").length; return n; };
  assert.equal(walk(), 50); z.jump(0); assert.equal(walk(), 0, "each once in a run"); z.run(); assert.equal(walk(), 50); const was = z.save(); z.run(); z.load(was); assert.equal(walk(), 0); z.drop("z7"); z.add({ id: "new", at: [5100, 0, 30], r: 50, holds: "crow" }); z.jump(0); assert.equal(walk(), 1);
});

// The first 800 m of Church Street, a map made by hand for Bat That Ori: its ground, its areas, some of its things and its zones, word for word but for the colours.
const CHURCH = {
  fried: "map 1", name: "Church Street", form: "side", seed: 1, unit: "a quarter of a metre", high: 4800, size: [0, 3200], endless: { on: false }, layers: [{ id: "row" }, { id: "loose", depth: 1 }], joins: { left: "kitchen", right: "market" },
  kinds: { trampoline: { w: 40, h: 14 }, gnome: { w: 12, h: 18 }, taxi: { w: 58, h: 28 }, perch: { w: 12, h: 8 }, cottage: { w: 70, h: 56 }, hall: { w: 110, h: 70 }, pot: { w: 12, h: 12 }, crumb: { w: 14, h: 14 }, dog: { w: 30, h: 20 }, eagle: { w: 44, h: 20 }, taxis: {}, wind: {} },
  ground: { points: [[0, 0], [330, 0], [430, 5], [560, 2], [700, 8], [800, 8], [800, 8], [1050, 8], [1100, 14], [1320, 14], [1360, 10], [1600, 10], [1600, 10], [1800, 6], [2200, 6], [2400, 12], [2400, 12], [2700, 34], [2800, 40], [2970, 40], [3200, 24]] },
  areas: [["stoep-lawn", "lawn", 60, 360], ["stoep-wet", "wet", 360, 430], ["stoep-lawn-2", "lawn", 430, 640], ["solly-paving", "paving", 890, 1270], ["church-paving", "paving", 2800, 2980]].map(([id, stuff, a, b]) => ({ id, stuff, box: [a, b], surface: { id: stuff } })),
  lines: [{ id: "stoep-wire", kind: "wire", points: [[540, 92], [780, 92]], sag: 9 }],
  props: [["stoep-trampoline", "trampoline", 214], ["stoep-gnome", "gnome", 292], ["solly-taxi", "taxi", 1172], ["rank-taxi", "taxi", 1696], ["rank-taxi-2", "taxi", 1768], ["rank-taxi-3", "taxi", 1840]].map(([id, kind, x]) => ({ id, kind, x })).concat({ id: "solly-perch", kind: "perch", x: 1240, on: "wire" }, { id: "stoep-cottage", kind: "cottage", x: 312, layer: "row" }, { id: "church-hall", kind: "hall", x: 3048, layer: "row" }, { id: "stoep-loose", kind: "pot", x: 262, many: 2, layer: "loose" }, { id: "stoep-crumb", kind: "crumb", x: 250, up: 70 }),
  zones: [
    { id: "stoep-raya", holds: "dog", when: "start", box: [0, 800], spot: { at: [330, 440, 690] } }, { id: "rank-leaving", box: [1660, 2220], holds: "taxis", odds: 0.75, total: 1, edge: 30 },
    { id: "church-tower", at: [2870, 0, 150], r: 120, holds: "eagle", odds: 0.38, total: 1, edge: 30 }, { id: "church-wind", at: [2906], r: 43, up: [0, 360], holds: "wind", when: "start", data: { wide: 86, up: 74 } },
  ],
};

test("world: a street made by hand for a real game: nothing wrong with it, and the ground is what it says", () => {
  const w = createWorld(CHURCH); assert.deepEqual(w.problems, []); assert.deepEqual(w.layers().map((l) => l.depth), [1, 1], "a layer that says nothing goes by as the road does"); assert.deepEqual(w.between(0, 3200, { layer: "row", out: [] }).map((t) => t.id), ["stoep-cottage", "church-hall"]);
  // Asked about one place after another, near and far, right at the ends too: always the last area that has it.
  const slow = (x) => CHURCH.areas.filter((a) => x >= a.box[0] && x <= a.box[1]).at(-1) ?? CHURCH.ground, ask = (x) => assert.equal(w.on(x), slow(x), `${x}`);
  for (let x = -20; x < 3220; x += 3.3) { ask(x); ask((x * 7919) % 3200); } for (const a of CHURCH.areas) for (const e of a.box) for (const d of [0, 1e-9, -1e-9, 1e-4, -1e-4]) ask(e + d);
  assert.equal(w.on(300).surface.id, "lawn"); w.lock("works", { areas: [{ id: "hole", stuff: "mud", box: [290, 310] }] }); assert.equal(w.stuff(300), "mud", "and what was remembered is forgotten when the map changes"); w.change({ ...CHURCH, areas: [] }); assert.equal(w.stuff(300), "mud", "(what is locked stays)"); assert.equal(w.stuff(100), "");
  assert.match(checkMap({ ...CHURCH, areas: [{ id: "lawn", box: [0, 9], deep: 5934908 }], layers: [{ depth: 1 }, { id: "row", depth: 0 }, { id: "loose" }] }).join("\n"), /lawn is 5934908 deep[^]*layer number 1 needs an id[^]*The layer row: depth has to be more than 0/);
});

test("zones: a spot that is one of a few places, and what comes may be no thing at all", () => {
  const w = createWorld(CHURCH), z = createZones(w), dogs = new Set(); let wind = 0;
  for (let run = 0; run < 40; run++) { z.run(run); for (const e of z.step(0, { x: 100 })) { if (e.kind === "dog") dogs.add(e.x); if (e.kind === "wind") { wind++; assert.equal(e.zone.data.up, 74); } } } assert.deepEqual([...dogs].sort((a, b) => a - b), [330, 440, 690]); assert.equal(wind, 40);
  const where = (spot, count, form = "side") => { const q = createZones([{ id: "a", when: "start", holds: "dog", count, spot, box: form === "land" ? [0, 0, 9, 9] : [0, 9] }], { seed: 3, form }); return q.step(0, { x: 0, y: 0 }).filter((e) => e.type === "come").map((e) => [e.x, e.y, e.up]); };
  assert.equal(new Set(where({ at: [1, 2, 3, 4] }, 4).map(String)).size, 4, "none twice while another is free"); assert.equal(where({ at: [1, 2] }, 5).length, 5); assert.deepEqual(where({ at: [[5, 0, 60]] }, 1), [[5, 0, 60]]); assert.deepEqual(where({ at: [[5, 7]], up: 20 }, 1, "land"), [[5, 7, 20]]);
  const say = (spot, form = "side") => checkMap({ fried: "map 1", form, size: form === "side" ? [0, 9] : [0, 0, 9, 9], zones: [{ id: "a", r: 2, at: [3, 3], spot }] }).join(); assert.equal(say({ at: [3] }), ""); assert.match(say({ at: 3 }), /list of places/); assert.match(say({ at: [3] }, "land"), /\[x, y\]/); assert.match(say("midle"), /spot has to be one of any, middle/); assert.match(say({ were: "any" }), /nothing reads were/);
});

// fried-atlas.test.js draws a stand-in of a world; this is the real one, so that neither file can change away from the other.
const BARE = { ground: 0, ink: 0xffffff, cell(c) { c.ch = 48 + c.sort; } }, AS = { as: { eagle: "thing", gate: "wall" } };
test("world: fried-atlas draws what the world says is there, rules, real data, endless ground and edits too", () => {
  const map = { ...LAND, areas: [{ id: "pond", stuff: "water", at: [-60, -60], r: 25 }], locked: { real: { areas: [{ id: "wood", stuff: "forest", box: [60, -90, 120, -40] }], props: [{ id: "r1", kind: "house", x: -90, y: 60 }] } }, endless: { on: true } };
  const w = createWorld(map), a = createAtlas(w, { look: BARE, ...AS }), g = createGrid(100, 40), sorts = { grass: "grass", water: "water", forest: "trees", street: "road" }; let seen = 0, off = 0; const met = new Set();
  for (const [x, y, turn] of [[0, 0, 0], [-60, -50, 30], [90, -60, 200], [-90, 50, 90], [300, 20, 0]]) {
    const v = createMapView({ cols: 100, rows: 40, unit: 0.5, turn, x, y }); a.draw(g, v);
    for (let i = 0; i < g.n; i += 3) {
      const [p, q] = v.at(i % 100 + 0.5, Math.floor(i / 100) + 0.5), stuff = w.stuff(p, q), near = w.between(p - 15, p + 15, { y0: q - 15, y1: q + 15 }).some((t) => Math.hypot(p - t.x, q - t.y) < Math.hypot(t.w, t.d) / 2 + 1.5); if (near) continue;
      seen++; met.add(stuff); if (SORT_NAMES[g.ch[i] - 48] !== sorts[stuff]) off++;
    }
  }
  // (At an edge the middle of a character and what fills most of it may differ.)
  assert.ok(seen > 2000 && off / seen < 0.01, `${off} of ${seen}`); for (const k of Object.keys(sorts)) assert.ok(met.has(k), k);
  const there = (x, y) => { const v = createMapView({ cols: 100, rows: 40, unit: 0.5, x, y }); a.draw(g, v); const [cx, cy] = v.to(x, y); return SORT_NAMES[g.ch[Math.floor(cy) * 100 + Math.floor(cx)] - 48]; };
  assert.equal(there(40, 40), "building"); assert.equal(there(-90, 60), "building", "real data's"); const tree = all(w).find((t) => t.by === "rule" && t.kind === "tree"); assert.equal(there(tree.x, tree.y), "trees", "what a rule put down");
  const far = w.between(260, 420, { y0: -60, y1: 60 }).find((t) => t.kind === "tree"); assert.ok(far); assert.equal(there(far.x, far.y), "trees", "past the map's end");
  const edit = createEdit(map, { world: w }); assert.notEqual(there(-20, 70), "building"); edit.place("house", { x: -20, y: 70 }); assert.equal(there(-20, 70), "building", "an edit shows at the next picture");
  const m = createMinimap(a, { cols: 21, rows: 11, unit: 1 }), s = createGrid(21, 11); m.at(40, 40); m.draw(s, 0, 0, { marks: [] }); assert.ok([...s.ch].some((c) => SORT_NAMES[c - 48] === "building"));
});

test("world: fried-atlas draws a map from the side as the world has it", () => {
  const w = createWorld({ ...SIDE, high: 60, ground: { stuff: "tar", ...SIDE.ground }, areas: [{ id: "pool", stuff: "water", box: [600, 660], deep: 8, level: 0 }] }), a = createAtlas(w, { look: BARE, ...AS }), g = createGrid(200, 40);
  const at = (x, up) => { const v = createMapView({ box: a.box, cols: 200, rows: 40, unit: 1, x, y: 20 }); a.draw(g, v); const [cx, cy] = v.to(x, up); return SORT_NAMES[g.ch[Math.floor(cy) * 200 + Math.floor(cx)] - 48]; };
  assert.equal(at(250, w.height(250) + 2), "building"); assert.equal(at(630, -3), "water"); assert.equal(at(630, 30), "sky"); assert.equal(at(330, w.height(330) + 30), "sky"); const t = all(w).find((q) => q.kind === "tree"); assert.equal(at(t.x, w.height(t.x) + 2), "trees");
});
