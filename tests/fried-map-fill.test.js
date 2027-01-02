// What a map's data leaves out, filled in: streets with verges and two halves, decks, driveways, walls with holes, outlines, what is solid,
// people who come out of sight, pieces made in slices. And that none of it touches what is real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShape, dice, kerb, nearestOn } from "../addons/fried-shape.js";
import { checkMap, createWorld } from "../addons/fried-world.js";
import { createZones } from "../addons/fried-zones.js";
import { createNet } from "../addons/fried-streets.js";
import { createBlocked } from "../addons/fried-blocked.js";
import { createModels } from "../addons/fried-world-mesh.js";
import { createAtlas, createMapView, SORT_NAMES } from "../addons/fried-atlas.js";
import { createGrid } from "../addons/fried-grid.js";
import { createEdit, fromText, toText } from "../addons/fried-world-edit.js";

const KINDS = { house: { w: 12, d: 9, h: 3.2, solid: true }, big: { w: 20, h: 9, solid: true }, wall: { w: 4, d: 0.3, h: 2, solid: true }, gate: { w: 3, d: 0.2, h: 1.8 }, lamp: { w: 0.3, h: 6, solid: "round" }, tree: { w: 4, h: 6, solid: "round" }, person: { w: 0.6, h: 1.7 }, sign: { w: 3, d: 0.2, h: 1, solid: true } };
const LINES = [
  { id: "main", name: "Main Road", kind: "street", wide: 8, verge: [4, 3], points: [[-200, 0], [-60, 4], [0, 10], [200, 0]] },
  { id: "side", name: "Side Street", kind: "street", wide: 6, verge: 3.5, points: [[0, 10], [10, 120], [0, 199]] },
  { id: "east", name: "Long Avenue", kind: "avenue", wide: 7, oneWay: true, verge: [0, 4], points: [[-200, -100], [200, -100]] },
  { id: "west", name: "Long Avenue", kind: "avenue", wide: 7, oneWay: true, verge: [0, 4], points: [[200, -88], [-200, -88]] },
  { id: "deck", name: "The motorway", kind: "motorway", wide: 12, level: 1, up: [5, 7, 5], points: [[120, -200], [124, 0], [120, 200]] },
];
const HOUSES = [[-150, 24, 0], [-120, 25, 8], [-85, 27, 90], [-40, -20, 5], [40, -18, 0], [60, 32, 0], [90, 28, 183], [34, 70, 95], [-22, 60, 88], [-100, -66, 0]].map(([x, y, turn], i) => ({ id: `h${i}`, kind: "house", x, y, turn, ...(i % 3 ? {} : { w: 15, d: 8, floors: 2 }) }));
const RULES = [
  { id: "drive", path: { kind: "drive", wide: 3, stuff: "tar", along: [-0.3, 0.3], gate: "gate" }, beside: { kind: "house", to: 40 } },
  { id: "wall", kind: "wall", every: 4, beside: { line: "street", of: "verge", from: 0.2, row: true } },
  { id: "lamps", kind: "lamp", every: 25, beside: { line: "avenue", from: 1, halves: 12 } },
  { id: "trees", kind: "tree", every: 14, size: [0.7, 1.2] },
];
const MAP = { fried: "map 1", form: "land", seed: 4, size: [-200, -200, 200, 200], kinds: KINDS, ground: { stuff: "grass" }, rules: RULES };
const height = (x, y) => 3 * Math.sin(x / 70) + 2 * Math.cos(y / 50);
const LOCKED = { heights: { ground: { at: height } }, streets: { covers: { box: [-200, -200, 200, 200] }, lines: LINES }, houses: { covers: { box: [-200, -80, 100, 100] }, props: HOUSES }, big: { props: [{ id: "mall", kind: "big", floors: 4, poly: [[140, 40], [190, 40], [190, 90], [165, 90], [165, 60], [140, 60]] }] } };
const world = (map = MAP, locked = LOCKED, more = {}) => createWorld(map, { locked, ...more });
const all = (w) => { const [a, b, c, d] = w.size; return w.between(a, c, { y0: b, y1: d, out: [] }); };
const box = (t) => createShape({ box: [t.x - t.w / 2, t.y - t.d / 2, t.x + t.w / 2, t.y + t.d / 2], turn: t.turn });

test("fill: the map has no faults, and a fill changes nothing that is real", () => {
  const full = world(), bare = world({ ...MAP, rules: [] }); assert.deepEqual(full.problems, []); let paths = 0;
  for (let x = -198; x < 200; x += 3.7) for (let y = -198; y < 200; y += 4.1) {
    assert.equal(full.height(x, y), bare.height(x, y)); assert.equal(full.height(x, y), height(x, y)); const a = full.road(x, y, 40), p = a && [a.line.id, a.d, a.along, a.past], b = bare.road(x, y, 40); assert.deepEqual(p, b && [b.line.id, b.d, b.along, b.past]);
    if (full.on(x, y).path) { paths++; assert.equal(bare.stuff(x, y), "grass"); assert.equal(full.stuff(x, y), "tar"); } else assert.equal(full.stuff(x, y), bare.stuff(x, y));
  }
  assert.ok(paths > 20); const real = (w) => all(w).filter((t) => t.by === "real").map((t) => JSON.stringify(t)); assert.deepEqual(real(full), real(bare)); assert.equal(real(full).length, 11); assert.deepEqual(full.lines().filter((l) => l.by === "real").map((l) => l.id), LINES.map((l) => l.id));
});

test("fill: a driveway runs from each house to its street, and the wall leaves a hole for it", () => {
  const w = world(), drives = w.lines().filter((l) => l.path), things = all(w), walls = things.filter((t) => t.kind === "wall"), gates = things.filter((t) => t.kind === "gate"); assert.ok(drives.length >= 8, `${drives.length}`); assert.equal(gates.length, drives.length); assert.ok(walls.length > 100, `${walls.length}`);
  for (const d of drives) {
    const house = w.thing(d.of), [a, b] = d.points, s = box(house); assert.ok(s.out(...a) < 1e-6 && s.deep(...a) < 1e-6, `${d.id} begins at its house`); const q = nearestOn(w.line(d.to), ...b); assert.ok(Math.abs(q.d - w.line(d.to).wide / 2) < 1e-6, `${d.id} ends at the kerb`);
    for (const t of walls) { const e = box(t); for (let k = 0; k <= 30; k++) assert.ok(!e.has(a[0] + (b[0] - a[0]) * k / 30, a[1] + (b[1] - a[1]) * k / 30), `${t.id} stands in ${d.id}`); }
    for (const t of things) if (t.by === "rule" && t.kind === "tree") assert.ok(nearestOn(d, t.x, t.y).d > d.wide / 2, `${t.id} grows on ${d.id}`);
  }
  // Without the driveways there are walls where they were.
  assert.ok(all(world({ ...MAP, rules: RULES.slice(1) })).filter((t) => t.kind === "wall").length > walls.length + 7);
  // The walls stand where the verge ends, on each side its own, and never on a street.
  for (const t of walls) { const q = w.road(t.x, t.y, 30, "street"); assert.ok(q.past > 0.05, `${t.id}: ${q.past}`); assert.ok(Math.abs(nearestOn(w.line(t.id.split(":")[1]), t.x, t.y).d - (t.id.split(":")[1] === "main" ? 4 + (t.id.endsWith("l") ? 4 : 3) : 3 + 3.5) - 0.2) < 0.7); }
  // One taken away stays away, and the wall closes.
  const gone = world({ ...MAP, without: [drives[0].id] }); assert.equal(gone.lines().filter((l) => l.path).length, drives.length - 1); assert.equal(gone.line(drives[0].id), null);
});

test("fill: no lamp between the two halves of a street, and none twice in a bend", () => {
  const w = world(), lamps = all(w).filter((t) => t.kind === "lamp"); assert.ok(lamps.length > 15); for (const t of lamps) assert.ok(t.y > -88 || t.y < -100, `${t.id} at ${t.y}`);
  const both = world({ ...MAP, rules: [{ id: "lamps", kind: "lamp", every: 25, beside: { line: "avenue", from: 1 } }] }); assert.ok(all(both).some((t) => t.kind === "lamp" && t.y < -88 && t.y > -100), "without `halves` they stand there");
  const ids = all(w).map((t) => t.id); assert.equal(new Set(ids).size, ids.length);
});

test("fill: pieces made in slices are the same pieces, in whatever slices", () => {
  const w = world({ ...MAP, endless: { on: true, roads: { kind: "street", wide: 6, every: 90, wander: 15, odds: 0.8, carry: true } } }), plain = (p) => JSON.stringify([p.key, p.props, p.parts.map((q) => [q.line.id, q.s]), p.zones, p.grown]);
  for (const step of [0.01, 0.4, 3]) {
    let clock = 0; const v = world(w.map), walk = v.walker({ reach: 160, now: () => (clock += step) }), got = new Map(); let most = 0, calls = 0;
    for (let k = 0; k < 4000; k++) { const a = clock, { came, left } = walk.move(-100 + Math.min(k, 200), 20, 1); most = Math.max(most, clock - a); calls++; for (const p of came) got.set(p.key, p); if (!left && k > 200) break; }
    assert.ok(got.size > 20 && calls < 4000); assert.ok(most <= 1 + step * 3, `${most}`); for (const p of got.values()) assert.equal(plain(p), plain(w.at(p.i, p.j)));
  }
  // Without a time it makes all that is wanted at once, as it did.
  assert.equal(world(w.map).walker({ reach: 160 }).move(0, 0).left, 0);
});

test("fill: streets know where they meet: at ends, on corners, across, and not under a deck", () => {
  const w = world(), net = createNet(w, { within: 1 }); const at = (a, b) => net.joins.filter((j) => j.arms.some((q) => q.line.id === a) && j.arms.some((q) => q.line.id === b));
  const [j] = at("main", "side"); assert.ok(j && Math.hypot(j.x, j.y - 10) < 1e-6); assert.equal(j.ways, 3); assert.equal(j.arms.find((a) => a.line.id === "side").end, "first"); assert.equal(net.of("deck").length, 0); assert.equal(at("main", "deck").length, 0);
  assert.equal(net.cross("main", 100).name, "Side Street"); assert.ok(Math.abs(net.cross("main", 100).far - (w.line("main").parts[2].s - 100)) < 1e-6); assert.equal(net.cross("east", 10), null); assert.equal(net.next("main", 100).join, j); assert.equal(net.next("main", 300), null); assert.equal(net.next("main", 300, -1).join, j);
  assert.deepEqual(net.ends().filter((e) => e.line.id === "side").map((e) => e.end), ["last"]); const e = net.ends().find((q) => q.line.id === "main" && q.end === "first"); assert.ok(e.ux < -0.9);
  // Plain lines: crossing with no shared point, one stopping short, a circle, one street in two lines.
  const few = createNet([{ id: "a", points: [[0, 0], [100, 0]] }, { id: "b", points: [[50, -40], [50, 40]] }, { id: "c", points: [[20, 30], [20, 1.8]] }, { id: "a2", name: "a", points: [[100, 0], [160, 5]] }], { within: 2.2 });
  assert.deepEqual(few.joins.map((q) => [Math.round(q.x), q.ways]), [[20, 3], [50, 4], [100, 2]]); assert.equal(createNet([{ id: "a", points: [[0, 0], [100, 0]] }, { id: "c", points: [[20, 30], [20, 1.8]] }]).joins.length, 0);
  const round = world({ ...MAP, rules: [], lines: [{ id: "ring", kind: "street", wide: 6, circle: { at: [-60, 150], r: 12, way: "right" } }, { id: "in", kind: "street", wide: 6, points: [[-100, 150], [-72, 150]] }] }), ring = round.line("ring"); assert.ok(ring.oneWay && ring.closed); assert.ok(Math.abs(ring.long - 75.4) < 0.3); const q = round.road(-60, 163, 5); assert.equal(q.line.id, "ring"); assert.ok(q.ux > 0.9, "clockwise goes east at its north end"); assert.equal(createNet(round, { within: 0.5 }).of("ring").length, 1); assert.ok(!createNet(round).ends().some((x) => x.line.id === "ring"));
});

test("fill: a deck has its own height, over the street and under nobody's feet", () => {
  const w = world(), h = w.height(124, 0); assert.ok(Math.abs(w.stand(124, 0) - h - 7) < 0.05); assert.equal(w.stand(124, 0, h + 1), h, "somebody below stays below"); assert.ok(w.stand(124, 0, h + 7.2) > h + 6.9); assert.equal(w.stand(60, 0), w.height(60, 0));
  assert.equal(w.road(124, 4, 1).line.id, "main", "the street is the ground"); assert.equal(w.road(124, 4, 1, null, 1).line.id, "deck"); assert.equal(w.stuff(124, -50), "grass"); const under = all(w).filter((t) => nearestOn(w.line("deck"), t.x, t.y).d < 5); for (const t of under) assert.ok(t.up + t.h <= 7, `${t.id} stands through the deck`);
});

test("fill: what is in the way, how deep, and which way is out", () => {
  const w = world(), b = createBlocked(w), next = dice(9); let inside = 0;
  const solids = all(w).filter((t) => w.kind(t.kind).solid), shapes = new Map(solids.map((t) => [t, t.poly ? createShape({ poly: t.poly }) : w.kind(t.kind).solid === "round" ? createShape({ at: [t.x, t.y], r: t.w / 2 }) : box(t)]));
  for (let n = 0; n < 6000; n++) {
    const near = solids[Math.floor(next() * solids.length)], x = near.x + (next() - 0.5) * (near.w + 2), y = near.y + (next() - 0.5) * (near.w + 2); let deep = 0; for (const t of solids) if (Math.abs(t.x - x) < 40 && Math.abs(t.y - y) < 40) deep = Math.max(deep, shapes.get(t).deep(x, y));
    const hit = b.at(x, y); if (deep > 1e-9) { inside++; assert.ok(hit && Math.abs(hit.deep - deep) < 1e-6, `${x} ${y}: ${hit?.deep} and ${deep}`); const out = shapes.get(hit.thing).deep(x + hit.ux * (hit.deep + 1e-6), y + hit.uy * (hit.deep + 1e-6)); assert.ok(out <= 1e-5, `${hit.thing.id}: still ${out} in`); } else assert.ok(!hit || hit.deep < 1e-6);
  }
  assert.ok(inside > 500); assert.equal(b.at(-100, 2.3), null);
  // A wall that is a line, with a hole where an area is open and where a driveway goes; a sign overhead; a change of the map.
  const c = world({ ...MAP, lines: [{ id: "fence", kind: "fence", wide: 0.4, solid: true, points: [[-190, 150], [-100, 150]] }], areas: [{ id: "parking", stuff: "tar", box: [-150, 140, -140, 160], open: true }], props: [{ id: "over", kind: "sign", x: -100, y: 2.3, up: 5 }], rules: [{ id: "trees", kind: "tree", every: 8 }] }), d = createBlocked(c);
  const hit = d.at(-170, 150.1); assert.equal(hit.line.id, "fence"); assert.ok(Math.abs(hit.deep - 0.1) < 1e-9 && hit.uy === 1); assert.equal(d.at(-145, 150), null); assert.equal(d.at(-170, 151), null); assert.equal(d.at(-100, 2.3), null); assert.equal(d.at(-100, 2.3, 5.5).thing.id, "over");
  for (const t of all(c)) if (t.by === "rule") assert.ok(!(t.x > -152 && t.x < -138 && t.y > 138 && t.y < 162), `${t.id} stands in the parking`);
  c.change({ ...c.map, lines: [], areas: [] }); assert.equal(d.at(-170, 150.1)?.line ?? null, null);
  // From the side.
  const s = createBlocked(createWorld({ fried: "map 1", form: "side", size: [0, 100], kinds: { bin: { w: 4, h: 3, solid: true } }, props: [{ id: "b", kind: "bin", x: 20 }] })); assert.ok(s.at(18.5, 0, 1).ux < -0.999); assert.ok(Math.abs(s.at(18.5, 0, 1).deep - 0.5) < 1e-9); assert.equal(s.at(18.5, 0, 3.5), null); assert.equal(s.at(30), null);
});

test("fill: a thing says how big it is, has an outline, or stands so far along a street", () => {
  const w = world({ ...MAP, rules: [{ id: "trees", kind: "tree", every: 9 }], props: [{ id: "robot", kind: "lamp", along: "main", s: 150, side: "left", off: 1.7 }, { id: "stop", kind: "lamp", along: "side", s: 20, side: "right" }] }); assert.deepEqual(w.problems, []);
  const mall = w.thing("mall"); assert.deepEqual([mall.x, mall.y, mall.w, mall.d, mall.h, mall.turn], [165, 65, 50, 50, 12, 0]); assert.equal(w.thing("h0").w, 15); assert.equal(w.thing("h0").h, 6); assert.equal(w.thing("h1").w, 12); assert.equal(w.thing("h1").h, 3.2);
  const inner = all(w).filter((t) => t.by === "rule" && t.x > 140 && t.x < 163 && t.y > 62 && t.y < 90); assert.ok(inner.length > 0, "trees grow in the corner that the outline leaves"); for (const t of all(w)) if (t.by === "rule") assert.ok(createShape({ poly: mall.poly }).out(t.x, t.y) >= t.w / 2 - 1e-6, t.id);
  const r = w.thing("robot"), q = w.road(r.x, r.y, 5); assert.ok(Math.abs(q.along - 150) < 1e-6 && q.left && Math.abs(q.d - 5.7) < 1e-6); assert.ok(!w.road(w.thing("stop").x, w.thing("stop").y, 1, "street").left); const k = kerb(w.line("main"), 150, { off: 1.7 }); assert.deepEqual([k.x, k.y, k.turn], [r.x, r.y, r.turn]);
  // Moved by hand, an outline goes along whole; a map with all this in it is still text.
  const own = { ...MAP, rules: [], lines: LINES, props: LOCKED.big.props }, e = createEdit(own); e.move("mall", { x: 0, y: -50 }); const t = createWorld(e.map).thing("mall"); assert.deepEqual(t.poly[0], [-25, -75]); assert.deepEqual(fromText(toText(e.map)).map, e.map); assert.deepEqual(fromText(toText(e.map)).problems, []);
  // One that a rule put beside a street becomes one placed by hand, and the map stays text.
  const wall = all(world()).find((q) => q.kind === "wall"), f = createEdit(MAP, { world: world() }); f.move(wall, { x: wall.x + 50 }); assert.deepEqual(fromText(toText(f.map)).map, f.map); assert.deepEqual(Object.keys(f.map.props[0]).sort(), ["id", "kind", "turn", "x", "y"]);
});

test("fill: a rule goes by where real data reaches, each kind of data by its own", () => {
  const w = world({ ...MAP, rules: [{ id: "more", kind: "house", every: 30, not: "houses" }, { id: "within", kind: "person", every: 20, in: "houses" }] }); assert.deepEqual(w.problems, []); let out = 0, inn = 0; for (const t of all(w)) if (t.by === "rule") { const has = t.x > -200 && t.x < 100 && t.y > -80 && t.y < 100; if (t.kind === "house") { out++; assert.ok(!has, t.id); } else { inn++; assert.ok(has, t.id); } } assert.ok(out > 5 && inn > 5);
});

test("fill: a street that grows on keeps its name, its width and its way", () => {
  const map = { ...MAP, rules: [], endless: { on: true, roads: { kind: "avenue", wide: 5, every: 90, wander: 10, odds: 1, carry: true } } }, w = world(map); w.at(-4, -2); w.at(3, -2);
  const on = ["east:on", "west:on", "east:on:back", "west:on:back"].map((id) => w.line(id)); for (const l of on) { assert.ok(l, "all four ends go on"); assert.equal(l.name, "Long Avenue"); assert.equal(l.wide, 7); assert.equal(l.oneWay, true); }
  const last = (l) => l.points[l.points.length - 1]; assert.deepEqual(on[0].points[0], [200, -100]); assert.ok(on[0].parts[0].ux > 0.95, "and in the same direction"); assert.deepEqual(last(on[2]), [-200, -100], "what comes in, comes in"); assert.deepEqual(last(on[3]), [200, -88]); const old = world({ ...map, endless: { on: true, roads: { ...map.endless.roads, carry: undefined } } }); old.at(3, -2); assert.equal(old.line("east:on").wide, 5);
});

test("zones: people come while nobody looks, wait at the kerb, and never in front of one's eyes", () => {
  const map = { ...MAP, rules: [], zones: [{ id: "stop", along: "main", from: 250, to: 262, holds: "person", when: "arrive", count: 3, most: 3, every: 4, wake: 200, unseen: 60, rest: 1, leave: "go", spot: { where: "kerb", side: "left", off: 1.7 } }] }, w = world(map), z = createZones(w), shape = w.shape(map.zones[0]); assert.deepEqual(w.problems, []); const came = [], seen = []; let x = -199;
  for (let k = 0; k < 2560; k++) { x += 0.1; for (const e of z.step(0.05, { x, y: 8 })) { seen.push(e.type); if (e.type === "come") { came.push(e); const far = shape.out(x, 8); assert.ok(far >= 60 && far <= 200, `came at ${far}`); const q = w.road(e.x, e.y, 5); assert.ok(q.left && Math.abs(q.past - (1.7 - 4)) < 1e-6); assert.equal(e.line, "main"); assert.ok(e.s >= 249 && e.s <= 263); } } if (k === 700) { z.done(came[0].id); } }
  assert.ok(came.length >= 4, `${came.length}: one came back after one was served`); assert.ok(seen.includes("in") && !seen.includes("gone"), "being there is still told");
  // While the player stands right there nothing comes; once they are far enough off, it does.
  for (const e of came) z.done(e.id); let late = 0; for (let k = 0; k < 400; k++) late += z.step(0.05, { x: 52, y: 8 }).filter((e) => e.type === "come").length; assert.equal(late, 0); const saved = JSON.parse(JSON.stringify(z.save())); assert.equal(saved.zones.stop.due, true); for (let k = 0; k < 10; k++) late += z.step(0.05, { x: 130, y: 8 }).filter((e) => e.type === "come").length; assert.equal(late, 3);
  const again = createZones(w); again.load(saved); again.step(0.05, { x: 52, y: 8 }); // gone when they have left for good
  const gone = z.step(0.05, { x: 900, y: 8 }); assert.equal(gone.filter((e) => e.type === "gone").length, 3);
});

test("fill: a building from its outline, a model made to a house's own size, a deck, and plain ground for afar", () => {
  const w = world(), m = createModels(w, { stuff: { grass: { color: 1 }, tar: { color: 2 }, street: { color: 3, edge: { color: 4 } }, motorway: { color: 5, under: 6, thick: 1 } } }), size = (meshes) => meshes.reduce((b, q) => q.mesh.min.map((v, k) => [Math.min(b[k][0], v), Math.max(b[k][1], q.mesh.max[k])]), [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]]);
  const [mesh] = m.thing(w.thing("mall")), [x, y, z] = size([mesh]), ground = w.height(165, 65); assert.deepEqual([x, z], [[140, 190], [-90, -40]]); assert.ok(Math.abs(y[1] - ground - 12) < 1e-4); let roof = 0, all_ = 0; const P = mesh.mesh.positions;
  for (let i = 0; i < P.length; i += 9) { const e = [0, 1, 2].map((k) => P[i + 3 + k] - P[i + k]), f = [0, 1, 2].map((k) => P[i + 6 + k] - P[i + k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (n[1] > 1e-6) roof += n[1] / 2; all_++; } assert.ok(Math.abs(roof - (50 * 50 - 25 * 30)) < 0.01, `its roof covers the outline: ${roof}`); assert.equal(all_, 12 + 4);
  const [hx, hy] = size(m.thing({ ...w.thing("h0"), turn: 0 })); assert.ok(Math.abs(hx[1] - hx[0] - 15) < 1e-4 && Math.abs(hy[1] - hy[0] - 6) < 1e-4);
  const piece = m.piece(w.at(1, -1)), deck = piece.meshes.find((q) => q.color === 5), below = piece.meshes.find((q) => q.color === 6); assert.ok(deck && below); assert.ok(deck.mesh.min[1] > w.height(120, -30) + 3);
  const far = m.plain([-200, -200, 200, 200], { step: 50 }); assert.ok(far.meshes.reduce((n, q) => n + q.mesh.triangles, 0) < 800); assert.ok(!far.meshes.some((q) => q.color === 4)); assert.ok(far.meshes.some((q) => q.color === 3) && far.meshes.some((q) => q.color === 1));
});

test("fill: fried-atlas draws an outline as it is, and the driveways", () => {
  for (const source of [world(), { size: MAP.size, kinds: KINDS, lines: LINES.slice(0, 4), props: [...HOUSES, ...LOCKED.big.props] }]) {
    const a = createAtlas(source, { look: { ground: 0, ink: 0xffffff, cell(c) { c.ch = 48 + c.sort; } }, as: { big: "building", gate: null, lamp: null, person: null, motorway: null } }), g = createGrid(60, 30), at = (x, y) => { const v = createMapView({ cols: 60, rows: 30, unit: 0.5, x, y }); a.draw(g, v); const [u, w] = v.to(x, y); return SORT_NAMES[g.ch[Math.floor(w) * 60 + Math.floor(u)] - 48]; };
    assert.equal(at(152, 50), "building"); assert.equal(at(178, 80), "building"); assert.notEqual(at(146, 84), "building", "the corner that the outline leaves");
    if (source.lines instanceof Function) { const d = source.line("drive:h0"), [p, q] = d.points; assert.equal(at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), "road"); }
  }
});

test("fill: what is wrong is said in sentences", () => {
  const has = (map, re) => assert.ok(checkMap({ ...MAP, rules: [], ...map }).some((s) => re.test(s)), `${re}: ${checkMap({ ...MAP, rules: [], ...map }).join(" | ")}`);
  has({ ground: { at: () => 0 } }, /a map is text/); has({ lines: [{ id: "r", circle: { at: [0, 0] } }] }, /circle needs at/); has({ lines: [{ id: "r", points: [[0, 0], [9, 0]], up: [1, 2, 3], level: 1 }] }, /one for each of its 2 points/); has({ lines: [{ id: "r", points: [[0, 0], [9, 0]], up: 4 }] }, /say level: 1/);
  has({ props: [{ id: "a", kind: "lamp", along: "nowhere", s: 3 }] }, /no such line/); has({ props: [{ id: "a", kind: "lamp", poly: [[0, 0]] }] }, /three points/); has({ rules: [{ id: "d", path: { wide: 3 }, beside: { kind: "house" } }] }, /path needs a kind/); has({ rules: [{ id: "d", path: { kind: "drive", wide: 3 } }] }, /needs beside/); has({ rules: [{ id: "d", path: { kind: "drive", wide: 3, width: 2 }, beside: { kind: "house" } }] }, /nothing reads width/);
  has({ rules: [{ id: "w", kind: "wall", every: 4, beside: { line: "street", of: "pavement" } }] }, /"kerb" or "verge"/); has({ zones: [{ id: "z", at: [0, 0], r: 5, wake: 40, unseen: 50 }] }, /nothing would ever come/); has({ zones: [{ id: "z", at: [0, 0], r: 5, unseen: -1 }] }, /more than 0/);
  for (const junk of [null, 3, [], { lines: [null, { circle: 3 }], props: [null, { poly: 3 }, { along: 4 }], rules: [null, { path: 3 }, { path: {}, beside: {} }], areas: [{ open: 1 }] }]) checkMap(junk); createWorld({ lines: [null, { id: "q", circle: 3 }], props: [null, { poly: 3, kind: "x" }, { along: 4 }], rules: [null, { path: 3 }, { path: {}, beside: {} }] }).at(0, 0);
});

/* ---- a wall is one length: what the taxi's own map showed ---- */
const WALLED = (every = 5, more = {}) => ({ id: "walls", kind: "wall", every, beside: { line: "street", of: "verge", from: 0.2, row: true }, ...more });
const walled = (lines, more = {}) => createWorld({ fried: "map 1", size: [-100, -100, 100, 100], kinds: { wall: { w: 5, d: 0.4, h: 2, solid: true }, gate: { w: 3, d: 0.2, h: 1.5 }, house: { w: 10, d: 8, h: 3 } }, rules: [WALLED()], lines, ...more });
const way7 = (id, points, more = {}) => ({ id, kind: "street", wide: 7, verge: 3.5, points, ...more }), wallsOf = (w) => all(w).filter((t) => t.kind === "wall");
/** From where to where along x the walls stand that lie level at a height y. */
const along = (w, y) => { const out = []; for (const [a, b] of wallsOf(w).filter((t) => Math.abs(t.y - y) < 0.01).map((t) => [t.x - t.w / 2, t.x + t.w / 2]).sort((p, q) => p[0] - q[0])) { const l = out.at(-1); if (l && Math.abs(l[1] - a) < 0.01) l[1] = b; else out.push([a, b]); } return out.map((q) => q.map((v) => Math.round(v * 100) / 100)); };
/** How far the nearest wall is from a spot. */
const nearWall = (w, x, y) => Math.min(...wallsOf(w).map((t) => box(t).out(x, y)));

test("fill: round a corner the wall meets itself, inside and outside, and never stands on its own street", () => {
  for (const turn of [[0, 60], [0, -60], [-50, 30], [40, 45], [60, 1]]) {
    const w = walled([way7("a", [[-60, 0], [0, 0], turn])]); assert.ok(wallsOf(w).length > 18);
    for (const t of wallsOf(w)) for (const k of [-0.5, 0, 0.5]) { const q = w.road(t.x + Math.cos(t.turn * Math.PI / 180) * t.w * k, t.y + Math.sin(t.turn * Math.PI / 180) * t.w * k, 20); assert.ok(q.past > 0.05, `${t.id} at ${turn}: ${q.past}`); }
    // All the way along, either side: beside the street is a wall, unless that spot lies in the street itself.
    for (let s = 1; s < w.line("a").long - 1; s += 0.5) for (const side of ["left", "right"]) { const q = kerb(w.line("a"), s, { side, of: "verge", off: 0.2 }); if (w.road(q.x, q.y, 20).past > 0.1) assert.ok(nearWall(w, q.x, q.y) < 0.1, `${side} at ${s}, ${turn}`); }
  }
  const w = walled([way7("a", [[-60, 0], [0, 0], [0, 60]])]); assert.ok(nearWall(w, 7.2, -7.2) < 0.01, "the outer corner is closed"); assert.ok(nearWall(w, -7.2, 7.2) < 0.15, "and the inner one");
});
test("fill: the hole for a driveway is as wide as its gate, and a house or an open yard cuts a wall where it stands", () => {
  const drive = { id: "drives", path: { kind: "drive", wide: 3, gate: "gate" }, beside: { kind: "house", to: 30 } }, w = walled([way7("a", [[-60, 0], [60, 0]])], { rules: [drive, WALLED()], props: [{ id: "h", kind: "house", x: 1, y: 20 }] });
  assert.deepEqual(along(w, 7.2), [[-60, -0.5], [2.5, 60]]); assert.deepEqual(along(w, -7.2), [[-60, 60]]); const d = w.lines().find((l) => l.path); assert.deepEqual([d.to, d.side, Math.round(d.s * 10) / 10], ["a", "left", 61]);
  const v = walled([way7("a", [[-60, 0], [60, 0]])], { props: [{ id: "shop", kind: "house", x: 20, y: 9 }], areas: [{ id: "yard", box: [-30, 5, -20, 30], open: true }] }), got = along(v, 7.2); assert.equal(got.length, 3); [-60, -30.2, -19.8, 15, 25, 60].forEach((x, i) => assert.ok(Math.abs(got.flat()[i] - x) < 0.05, `${got}`));
});
test("fill: where a street goes on as another line, or as a wider one, the wall goes on too", () => {
  assert.deepEqual(along(walled([way7("a", [[-60, 0], [-1, 0]]), way7("b", [[-1, 0], [60, 0]])]), 7.2), [[-60, 60]]); assert.deepEqual(along(walled([way7("a", [[-60, 0], [-1, 0]]), way7("b", [[60, 0], [-1, 0]])]), 7.2), [[-60, 60]], "drawn towards each other");
  const t = walled([way7("a", [[-60, 0], [0, 0]]), way7("b", [[0, 0], [60, 0]]), way7("c", [[0, 0], [0, 60]])]); assert.deepEqual(along(t, -7.2), [[-60, 60]], "across from a side street it is whole"); const top = along(t, 7.2); assert.equal(top.length, 2); assert.ok(Math.abs(top[0][1] + 7.2) < 0.15 && Math.abs(top[1][0] - 7.2) < 0.15);
  const bend = walled([way7("a", [[-60, 0], [0, 0]]), way7("b", [[0, 0], [50, 30]])]), wide = walled([way7("a", [[-60, 0], [0, 0]]), way7("b", [[0, 0], [60, 0]], { wide: 9 })]); for (const [w, x, y] of [[bend, 1, -7.05], [wide, 0, 7.7], [wide, 0, -7.7]]) assert.ok(nearWall(w, x, y) < 0.15, `${x}, ${y}`);
});
test("fill: pieces fill a wall's length, whatever `every` is, and a rule that can't be kept to says so", () => {
  const w = walled([way7("a", [[-60, 0], [60, 0]])], { piece: 100, rules: [WALLED(1.25)], kinds: { wall: { w: 1.25, d: 0.4, h: 2 } } }); assert.deepEqual(w.problems, []); assert.deepEqual(along(w, 7.2), [[-60, 60]]); assert.equal(wallsOf(w).length, 192);
  const fine = walled([way7("a", [[-60, 0], [60, 0]])], { piece: 100, rules: [WALLED(0.05)] }); assert.match(fine.problems.join(" "), /rule walls: every is 0\.05, and here it can't be less than 0\.098/); const trees = walled([], { rules: [{ id: "grass", kind: "gate", every: 0.5 }] }); assert.match(trees.problems.join(" "), /rule grass: every is 0\.5, and here it can't be less than 1/);
  const posts = walled([way7("a", [[-60, 0], [60, 0]])], { rules: [WALLED(2)], kinds: { wall: { w: 0.2, d: 0.2, h: 1 } } }); assert.ok(wallsOf(posts).every((t) => Math.abs(t.w - 0.2) < 1e-9), "a post stays a post"); assert.equal(wallsOf(posts).length, 120);
});
test("fill: a wall is the same from whichever side one comes, and one piece of it can be taken away or moved", () => {
  const lines = [way7("a", [[-95, -40], [-20, -10], [10, 30], [95, 45]]), way7("b", [[10, 30], [0, 95]]), way7("r", undefined, { circle: { at: [50, -50], r: 18, way: "right" } })], say = (w) => wallsOf(w).map((t) => `${t.id} ${t.x} ${t.y} ${t.w}`).sort().join("\n"), a = walled(lines), b = walled(lines);
  for (const [x, y] of [[1, 1], [0, 0], [-1, -2], [1, -2], [-2, 1]]) b.at(x, y); assert.equal(say(a), say(b)); const gone = wallsOf(a)[20].id, c = walled(lines, { without: [gone] }); assert.deepEqual(wallsOf(a).map((t) => t.id).filter((id) => id !== gone).sort(), wallsOf(c).map((t) => t.id).sort()); assert.equal(new Set(wallsOf(a).map((t) => t.id)).size, wallsOf(a).length);
});
