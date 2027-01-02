// fried-hulls, fried-shipyard, fried-shot, fried-hulls-mesh: a hull of parts floats as deep as she weighs, gets up again, floods, breaks and sinks, and no step costs more than it should.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHulls, FEELS, HULLS, matter, rehearse } from "../addons/fried-hulls.js";
import { bothSides, checkShip, readShip, shapeOf, YARD } from "../addons/fried-shipyard.js";
import { ballDrag, createShots, PACE, SHOT } from "../addons/fried-shot.js";
import { createHullMesh, createShotMesh } from "../addons/fried-hulls-mesh.js";
import { blown, createSea } from "../addons/fried-sea.js";
import { createMaterials, MATERIALS } from "../addons/fried-materials.js";
import { ketch, raft, wharf } from "../examples/hulls/ships.js";

const near = (a, b, by, why = "") => assert.ok(Math.abs(a - b) <= by, `${why} ${a}, not ${b} (by ${by})`), list = ketch(), plan = readShip(list), calm = () => createSea({ water: MATERIALS["sea water"] }), loose = (o) => createHulls({ ground: 0, ...o });
function afloat(waves = {}, o = {}, where = {}) { const sea = createSea({ water: MATERIALS["sea water"], ...waves }), hulls = createHulls({ sea, ground: -40, ...o }), ship = hulls.launch(plan, { x: 0, z: 0, ...where }), run = (s, each = null) => { for (let i = 0; i < Math.round(s * 60); i++) { sea.step(1 / 60); hulls.step(); if (each) each(i); } }; return { sea, hulls, ship, run }; }
const lean = (h, b) => (Math.acos(Math.max(-1, Math.min(1, h.rot[b * 9 + 4]))) * 180) / Math.PI, low = (w) => w.hulls.spot(w.ship, 8, 0, 0).y;

test("a list becomes a ship: what she weighs, holds and carries is worked out from her parts", () => {
  let kg = 0; for (const p of plan.parts) kg += p.mass; near(plan.mass, kg, 1e-6); assert.equal(plan.parts.length, bothSides(list.parts).length); assert.ok(plan.parts.length > 130 && plan.mass > 30e3 && plan.mass < 50e3); assert.ok(!plan.sinks && plan.floats > 0.8 && plan.floats < 2.4, `${plan.floats}`);
  assert.ok(plan.hollow * 1025 > 1.5 * plan.mass, "her hollow carries more than she weighs"); assert.ok(plan.bonds.every((k) => k.strong > 0 && k.a < k.b)); assert.deepEqual(checkShip(list), []); for (const it of [raft(), wharf()]) assert.deepEqual(checkShip(it), []);
  // A plank more in the list, and she is heavier and lies deeper: nothing else has to be said.
  const more = readShip({ ...list, parts: [...list.parts, { name: "iron", role: "load", stuff: "cast iron", block: [8, 1.2, 0], size: [1, 0.6, 1], mass: 9000 }] }); near(more.mass, plan.mass + 9000, 1e-6); assert.ok(more.floats > plan.floats + 0.1);
});

test("mirror writes a part on both sides, and a box is the box it says", () => {
  const [a, b] = bothSides([{ name: "Starboard rail", group: "port side", mirror: true, stuff: "oak", beam: [[0, 1, 2], [3, 1, 2]], wide: 0.1, high: 0.2 }]); assert.equal(b.name, "Port rail"); assert.equal(b.group, "starboard side"); assert.deepEqual(b.beam, [[0, 1, -2], [3, 1, -2]]); assert.ok(!("mirror" in a)); const two = bothSides([{ name: "gun", mirror: true, stuff: "oak", block: [1, 1, 1], size: [1, 1, 1] }]); assert.deepEqual(two.map((p) => p.name), ["gun (starboard)", "gun (port)"]);
  const s = shapeOf({ stuff: "oak", panel: [[0, 0, 1], [4, 0, 1], [4, 1, 1], [0, 1, 1]], thick: 0.2 }, () => [2, 0.5, 0]); near(s.at[2], 0.9, 1e-9, "its wood lies inside"); near(s.half[0], 2, 1e-9); near(s.half[1], 0.5, 1e-9); near(s.half[2], 0.1, 1e-9); const t = shapeOf({ stuff: "oak", beam: [[0, 0, 0], [0, 5, 0]], wide: 0.4, high: 0.4, tip: 0.2 }); near(t.half[0], 2.5, 1e-9); near(t.axes[1], 1, 1e-9, "a mast goes up");
});

test("what is wrong with a list is said in plain words", () => {
  const says = (parts, o = {}) => checkShip({ ...list, parts, ...o }).map((f) => f.says).join("\n"), without = (name) => list.parts.filter((p) => p.name !== name);
  assert.match(says([...list.parts, { name: "gull", stuff: "feathers", block: [1, 9, 1], size: [1, 1, 1] }]), /Gull is made of "feathers", which isn't in the table/); assert.match(says([{ stuff: "oak" }]), /Part 1 has no shape/); assert.match(says([{ stuff: "oak", block: [0, 0, 0], size: [1, 1, 1], whide: 2 }]), /"whide", which no part has/); assert.match(says([{ stuff: "oak", panel: [[0, 0, 0], [1, 0, 0]], thick: 1 }]), /four corners/);
  assert.match(says([...list.parts, { name: "barrel", stuff: "oak", block: [3, 30, 0], size: [1, 1, 1] }]), /Barrel touches nothing/);
  const open = checkShip({ ...list, parts: without("starboard side 4") }); assert.ok(open.length && open.every((f) => f.at)); assert.match(open[0].says, /open to the sea .*(starboard|port) side/); assert.match(says([...list.parts, { name: "lead", role: "load", stuff: "lead", block: [8, 1, 0], size: [3, 1, 2], mass: 9e5 }]), /more than she can carry/); assert.match(says([...list.parts, { name: "cannon", role: "load", stuff: "cast iron", block: [9.6, 12, 0], size: [1, 1, 1], mass: 9000 }]), /too heavy above/);
  assert.match(says(list.parts, { hatches: [{ at: [8, 0.9, 0], area: 1 }] }), /hatch at 8\.0 m from the stern lies under water/); assert.match(says(list.parts, { format: 2 }), /format 2/); assert.deepEqual(checkShip({ parts: [] }).map((f) => f.says), ["There are no parts."]);
  for (const bad of [null, {}, { parts: [] }, { parts: [{ stuff: "oak" }] }, { parts: list.parts, format: 9 }]) assert.throws(() => readShip(/** @type {any} */ (bad)), /readShip/);
});

test("she floats as deep as she weighs, and stays there", () => {
  const w = afloat(); w.run(20); near(-low(w), plan.floats, 0.08, "how deep"); assert.ok(lean(w.hulls, w.ship.hull) < 1.5); const b = w.ship.hull * 3; assert.ok(Math.hypot(w.hulls.vel[b], w.hulls.vel[b + 1], w.hulls.vel[b + 2]) < 0.02); assert.equal(w.ship.inside, 0); assert.ok(w.ship.strain < 0.5, `${w.ship.strain}`); assert.equal(w.hulls.parts[w.ship.hull].length, plan.parts.length);
});

test("pushed over she gets up again, and in a storm she stays whole and dry", () => {
  const w = afloat(); w.run(2); const b = w.ship.hull, i = b * 3; let most = 0; w.run(1.5, () => { const top = w.hulls.spot(w.ship, 9.6, 9, 0); w.hulls.kick(b, 0, 0, 2500, top.x, top.y, top.z); most = Math.max(most, lean(w.hulls, b)); }); assert.ok(most > 8, `${most}`); w.run(40); assert.ok(lean(w.hulls, b) < 3, `${lean(w.hulls, b)}`); assert.ok(Number.isFinite(w.hulls.pos[i]));
  for (const wind of [12, 24]) { const s = afloat(blown(wind, { toward: 20 }), {}, { toward: 100 }); let worst = 0; s.run(60, () => { worst = Math.max(worst, s.ship.strain); }); assert.ok(s.ship.hull >= 0 && s.hulls.parts[s.ship.hull].length > plan.parts.length - 16, `${wind}: ${s.hulls.parts[s.ship.hull].length}`); assert.ok(worst < 1, `${wind}: ${worst}`); assert.ok(low(s) > -5); }
});

test("water comes in by a hole as in the school book, finds its level, can be pumped, and enough of it sinks her", () => {
  const w = afloat(); w.run(3); const q = w.hulls.spot(w.ship, 9, 0.9, 2); let skin = -1, far = 99; for (const s of plan.skin) { const p = w.hulls.partOf(w.ship, s.part); w.hulls.spread(w.ship.hull); const d = Math.hypot(w.hulls.at[p * 3] - q.x, w.hulls.at[p * 3 + 1] - q.y, w.hulls.at[p * 3 + 2] - q.z); if (d < far) { far = d; skin = p; } }
  w.hulls.hole(skin, q.x, q.y, q.z, 0.02); const depth = -q.y; w.run(5); const due = HULLS.leak * 0.02 * Math.sqrt(2 * 9.81 * depth) * 5 * 1025; near(w.ship.inside, due, due * 0.15, "kg after five seconds"); const had = w.ship.inside; near(w.hulls.pump(w.ship, 100), 100, 1e-6); w.hulls.step(); assert.ok(w.ship.inside < had); w.hulls.mend(w.ship); w.run(2); assert.equal(w.ship.inside, 0);
  // (Twenty times as fast, as in a film: the same way down.)
  w.hulls.set({ haste: 20 }); w.hulls.hole(skin, q.x, q.y, q.z, 0.3); let was = 0, down = false; w.run(150, () => { assert.ok(w.ship.inside >= was - 400 || down, "it only gets more"); was = w.ship.inside; down ||= w.ship.hull < 0 || low(w) < -6; }); assert.ok(down, `${low(w)}`);
});

test("a dry hold is known to be dry, for who draws the sea", () => {
  const w = afloat(); w.run(2); const in_ = w.hulls.spot(w.ship, 8, 0, 0); assert.ok(w.hulls.dry(in_.x, in_.z)); assert.ok(!w.hulls.dry(in_.x, in_.z + 12)); assert.ok(!w.hulls.dry(in_.x + 30, in_.z)); const o = w.hulls.back(w.ship, in_.x, in_.y, in_.z); near(o.x, 8, 1e-9); near(o.y, 0, 1e-9);
});

test("a ball goes in on one side and out on the other, once each", () => {
  const w = afloat({}, {}, {}), shots = createShots(w.hulls), at = [8, 3, 90]; w.run(1); shots.fire({ at, v: shots.aim(at, [8, 0.7, 0], { ...SHOT[24], speed: 430 }), ...SHOT[24], who: 7 }); const hit = new Map(), all = []; for (let i = 0; i < 800; i++) { shots.step(); w.hulls.step(); for (const e of w.hulls.events) { all.push(e.what); if (e.what === "hit") { assert.equal(e.who, 7); hit.set(e.part, (hit.get(e.part) || 0) + 1); } } w.hulls.events.length = 0; }
  assert.ok(hit.size >= 2, `${[...hit]}`); assert.ok([...hit.values()].every((n) => n === 1), `no plank is hit twice: ${[...hit]}`); assert.ok(w.ship.holes.length >= 1 && w.ship.holes.length <= 6, `${w.ship.holes.length}`); assert.equal(shots.list.length, 0); assert.ok(all.includes("hit"));
});

test("aim comes down where it is told, a flat ball skips, and wrong shot is refused", () => {
  const sea = calm(), hulls = createHulls({ sea, ground: -40 }), shots = createShots(hulls); for (const far of [60, 200, 420]) { const at = [0, 4, 0], to = [far * 0.8, 1, far * 0.6], s = shots.fire({ at, v: shots.aim(at, to, SHOT[12]), ...SHOT[12] }); let best = Infinity; for (let i = 0; i < 400 && shots.list.length; i++) { const x = s.x, y = s.y, z = s.z; shots.step(); for (let k = 0; k <= 20; k++) best = Math.min(best, Math.hypot(x + ((s.x - x) * k) / 20 - to[0], y + ((s.y - y) * k) / 20 - to[1], z + ((s.z - z) * k) / 20 - to[2])); } assert.ok(best < 0.5, `${far} m: ${best}`); }
  hulls.events.length = 0; const s = shots.fire({ at: [0, 1, 0], v: [300, -4, 0], ...SHOT[6] }); for (let i = 0; i < 300 && shots.list.length; i++) shots.step(); assert.ok(s.skips > 0 && hulls.events.some((e) => e.what === "splash")); assert.ok(ballDrag(100) < 0.3 && ballDrag(400) > 0.85); near(SHOT[24].mass, 10.886, 0.01); assert.throws(() => shots.fire(/** @type {any} */ ({ at: [0, 0, 0] })), /fire:/); assert.throws(() => createShots(/** @type {any} */ ({})), /createShots/);
});

test("at an arcade pace a ball takes ten times as long, goes the same way and does the same damage", () => {
  const fly = (pace) => { const hulls = createHulls({ ground: 0, step: 1 / 60 }), shots = createShots(hulls, { pace }), wall = readShip({ parts: [0, 1, 2].map((k) => ({ name: `plank ${k}`, stuff: "oak", role: "skin", fixed: true, panel: [[40 + k, 0, -3], [40 + k, 0, 3], [40 + k, 5, 3], [40 + k, 5, -3]], thick: 0.1 })) }); hulls.launch(wall, { x: 20, z: 0 }); shots.fire({ at: [0, 2, 0], v: [300, 2, 1], ...SHOT[24], who: 3 }); const hits = []; let n = 0, s = shots.list[0]; for (; n < 4000 && shots.list.length && s.x < 60; n++) { shots.step(); hulls.step(); for (const e of hulls.events) if (e.what === "hit") hits.push(e); hulls.events.length = 0; } return { n, s, hits }; }, real = fly(PACE.real), slow = fly(PACE.arcade);
  assert.equal(real.hits.length, 3); assert.equal(slow.hits.length, 3); slow.hits.forEach((e, i) => { near(e.y, real.hits[i].y, 0.02); near(e.energy, real.hits[i].energy, real.hits[i].energy * 0.02); }); assert.ok(slow.n > 7 * real.n, `${slow.n} steps, not ${real.n}`); near(slow.s.y, real.s.y, 0.15); assert.throws(() => createShots(loose(), { pace: 0 }), /pace/); const shots = createShots(loose()); assert.throws(() => { shots.pace = 2; }, /pace/); shots.pace = 0.5; assert.equal(shots.pace, 0.5);
});

test("a ball is drawn large enough to be seen however far off, in front of its trail, and says where it was fired", () => {
  const h = loose(), shots = createShots(h, { pace: 0.1 }), balls = createShotMesh(shots, { least: 2, long: 6 }); shots.fire({ at: [0, 5, 0], v: [300, 0, 0], ...SHOT[6], who: 2 }); const e = h.events.find((q) => q.what === "fire"); assert.ok(e && e.who === 2 && e.dx === 1 && e.y === 5); for (let i = 0; i < 30; i++) shots.step();
  for (const far of [10, 60, 200]) { balls.draw({ pos: [shots.list[0].x, 5, far], look: [0, 5, 0], fov: 50 }, { rows: 40 }); const [ball, hot, smoke] = balls.meshes.map((q) => q.mesh); assert.equal(ball.triangles, 6); assert.equal(hot.triangles + smoke.triangles, 4); let hi = -99, lo = 99; for (let k = 1; k < 54; k += 3) { hi = Math.max(hi, ball.positions[k]); lo = Math.min(lo, ball.positions[k]); } const row = (2 * far * Math.tan((25 * Math.PI) / 180)) / 40; assert.ok(hi - lo > 1.6 * row, `${far} m: ${hi - lo} high, a row is ${row}`); let back = 99; for (let k = 0; k < 18; k += 3) back = Math.min(back, smoke.positions[k]); near(shots.list[0].x - back, 6, 0.1); }
  assert.equal(createShotMesh(shots, { trail: null }).meshes.length, 1); shots.list.length = 0; balls.draw({ pos: [0, 5, 9] }, { rows: 40 }); assert.ok(balls.meshes.every((q) => q.mesh.triangles === 0)); assert.throws(() => createShotMesh(/** @type {any} */ ({})), /createShotMesh/);
});

test("a blast goes outwards over the steps, never more of it in one than `batch`, and throws less than a storm of numbers", () => {
  for (const batch of [12, 48]) { const w = afloat({}, { batch }); w.run(1); const q = w.hulls.spot(w.ship, 8, 1, 0), n = w.hulls.blast(q.x, q.y, q.z, { powder: 200 }); assert.ok(n > 60); let due = w.hulls.due; assert.equal(due, n); let steps = 0; while (w.hulls.due && steps++ < 60) { w.sea.step(1 / 60); w.hulls.step(); assert.ok(due - w.hulls.due <= batch); due = w.hulls.due; } assert.ok(steps >= n / batch && steps < 30, `${steps}`); w.run(3); assert.ok(w.hulls.count > 4); assert.equal(w.hulls.clipped, 0); }
  const small = afloat(); small.run(1); const p = small.hulls.spot(small.ship, 8, 1, 0); small.hulls.blast(p.x, p.y, p.z, { powder: 1 }); small.run(2); assert.ok(small.hulls.parts[small.ship.hull].length > plan.parts.length * 0.85, "a pound or two of powder doesn't take her apart");
});

test("blown open she sinks, and what floats is left on the water", () => {
  const w = afloat({}, { feel: FEELS.arcade }); w.run(1); const q = w.hulls.spot(w.ship, 8, 1, 0); w.hulls.blast(q.x, q.y, q.z, { powder: 45 }); w.run(60); assert.ok(w.ship.hull < 0 || low(w) < -6); let up = 0; for (let b = 0; b < w.hulls.on.length; b++) if (w.hulls.on[b] && w.hulls.pos[b * 3 + 1] > -1) up++; assert.ok(up >= 2, `${up} afloat`); assert.ok(w.hulls.count <= 91);
});

test("her back breaks when what carries her is taken away in the middle, and she folds before she parts", () => {
  const weak = { ...plan, bends: plan.bends * 0.05 }, sea = createSea({ waves: [{ long: 18, high: 1.1 }], water: MATERIALS["sea water"] }), hulls = createHulls({ sea, ground: -40 }), ship = hulls.launch(weak); let back = null, tied = 0; for (let i = 0; i < 1200 && !back; i++) { sea.step(1 / 60); hulls.step(); back = hulls.events.find((e) => e.what === "back") || null; hulls.events.length = 0; } assert.ok(back && back.ship === ship.id); tied = hulls.ties.filter((t) => t.hinge).length; assert.ok(tied > 0, "it holds like a hinge"); assert.ok(hulls.count >= 2);
  const sea2 = createSea({ waves: [{ long: 18, high: 1.1 }], water: MATERIALS["sea water"] }), snaps = createHulls({ sea: sea2, ground: -40, feel: { hinge: 0 } }); snaps.launch(weak); for (let i = 0; i < 1200 && snaps.count < 2; i++) { sea2.step(1 / 60); snaps.step(); } assert.ok(snaps.count >= 2 && !snaps.ties.some((t) => t.hinge), "without hinges it snaps");
});

test("a mast that is shot through goes over the side", () => {
  const w = afloat(); w.run(1); const k = plan.list.findIndex((p) => p.name === "mainmast 2"); for (let n = 0; n < 6; n++) { const p = w.hulls.partOf(w.ship, k); if (p < 0) break; w.hulls.spread(w.hulls.of[p]); w.hulls.hurt(p, w.hulls.at[p * 3], w.hulls.at[p * 3 + 1], w.hulls.at[p * 3 + 2], 0, 0, 1, 2e5); w.hulls.step(); } assert.ok(w.hulls.events.some((e) => e.what === "snap" || e.what === "smash")); w.run(12); let top = -99; for (let i = 0; i < plan.list.length; i++) if (plan.list[i].name === "mainmast 5") { const p = w.hulls.partOf(w.ship, i); if (p >= 0) { w.hulls.spread(w.hulls.of[p]); top = w.hulls.at[p * 3 + 1]; } } assert.ok(top < 8, `her topmast is at ${top} m`); assert.ok(w.ship.hull >= 0 && low(w) > -3, "and she floats on");
});

test("ropes hold her to the wharf until they part, and a wharf stands", () => {
  const sea = createSea({ waves: [{ long: 20, high: 0.3 }], water: MATERIALS["sea water"] }), hulls = createHulls({ sea, ground: -9 }), ship = hulls.launch(plan), quay = hulls.launch(readShip(wharf({ deep: 9 })), { z: -6.1 }), side = hulls.partOf(ship, plan.list.findIndex((p) => p.name === "port wale 4")), stands = hulls.pos[quay.hull * 3 + 1]; assert.ok(hulls.held[quay.hull]);
  const at = (p) => [0, 1, 2].map((k) => hulls.rest[p * 3 + k]), rope = hulls.tie(side, at(side), -1, [-2, 2, -5], { strong: 8e4 }); const far = () => { const e = hulls.placeOf(hulls.of[rope.a], ...at(side), { x: 0, y: 0, z: 0 }); return Math.hypot(e.x + 2, e.y - 2, e.z + 5); }; for (let i = 0; i < 600; i++) { sea.step(1 / 60); hulls.step(); hulls.kick(ship.hull, 300, 0, 300, hulls.pos[ship.hull * 3], 0, hulls.pos[ship.hull * 3 + 2]); } assert.ok(hulls.ties.includes(rope) && far() < rope.long + 0.6, `${far()} of ${rope.long}`); assert.equal(hulls.pos[quay.hull * 3 + 1], stands);
  for (let i = 0; i < 600 && hulls.ties.includes(rope); i++) { sea.step(1 / 60); hulls.step(); hulls.kick(ship.hull, 9000, 0, 9000, hulls.pos[ship.hull * 3], 0, hulls.pos[ship.hull * 3 + 2]); } assert.ok(!hulls.ties.includes(rope) && hulls.events.some((e) => e.what === "rope")); assert.throws(() => hulls.tie(-1, [0, 0, 0], -1, [1, 1, 1]), /tie:/);
});

test("on dry land: a stack stands and falls asleep, a slope is slid down, nothing falls through, and what is light lands too", () => {
  const h = loose(); const ids = [0, 1, 2, 3].map((k) => h.add({ stuff: "oak", at: [0, 0.45 + k * 0.85, 0], half: [0.4, 0.4, 0.4] })); for (let i = 0; i < 480; i++) h.step(); ids.forEach((b, k) => { near(h.pos[b * 3 + 1], 0.4 + k * 0.8, 0.08, `crate ${k}`); assert.ok(h.asleep[b]); }); h.kick(ids[3], 400, 0, 0, 0, 3, 0); h.step(); assert.ok(!h.asleep[ids[3]]); for (let i = 0; i < 300; i++) h.step(); h.drop(ids[0]); for (let i = 0; i < 300; i++) h.step(); assert.ok(h.pos[ids[1] * 3 + 1] < 0.5, "what it stood on is gone, and it comes down");
  const hill = loose({ ground: (x) => x * 0.9 }), b = hill.add({ stuff: "ice", at: [0, 1, 0], half: [0.4, 0.2, 0.4] }), sail = hill.add({ stuff: "canvas", at: [0, 6, 4], half: [2, 2, 0.02], light: true }); for (let i = 0; i < 300; i++) hill.step(); assert.ok(hill.pos[b * 3] < -3, `${hill.pos[b * 3]}`); for (const q of [b, sail]) assert.ok(hill.pos[q * 3 + 1] > hill.pos[q * 3] * 0.9 - 0.6, "above the ground");
});

test("what is in the water lies as deep as its stuff says, and iron is gone", () => {
  const sea = calm(), h = createHulls({ sea, ground: -12 }), crate = h.add({ stuff: "pine", at: [0, 1, 0], half: [0.5, 0.5, 0.5] }), gun = h.add({ stuff: "cast iron", at: [6, 1, 0], half: [0.9, 0.2, 0.2] }); for (let i = 0; i < 1200; i++) { sea.step(1 / 60); h.step(); } near(h.wet[crate], matter("pine").heavy / 1025, 0.05); near(h.pos[gun * 3 + 1], -11.8, 0.1);
});

test("a joint to the world swings as a pendulum and holds its end, and a light spar with many parts doesn't leap off the water", () => {
  const h = createHulls({ ground: -50 }), b = h.add({ stuff: "oak", at: [3, 0, 0], half: [3, 0.1, 0.1] }); h.tie(h.parts[b][0], [-3, 0, 0], -1, [0, 0, 0], { hinge: true, strong: 1e6 }); let off = 0, fast = 0; for (let i = 0; i < 600; i++) { h.step(); const e = h.placeOf(b, -3, 0, 0, { x: 0, y: 0, z: 0 }); off = Math.max(off, Math.hypot(e.x, e.y, e.z)); fast = Math.max(fast, Math.hypot(h.vel[0], h.vel[1])); } assert.ok(off < 0.05, `${off}`); assert.ok(fast > 4 && fast < 6.7, `${fast} m/s, and no more than falling gives`);
  const sea = createSea({ waves: [{ long: 9, high: 0.6 }] }), w = createHulls({ sea, ground: -40 }), parts = [{ name: "spar", stuff: "pine", beam: [[0, 0, 0], [12, 0, 0]], wide: 0.16, high: 0.16 }]; for (let i = 0; i < 9; i++) parts.push({ name: `rag ${i}`, stuff: "canvas", panel: [[i * 1.3, 0.1, 0], [i * 1.3 + 1.2, 0.1, 0], [i * 1.3 + 1.2, 2, 0], [i * 1.3, 2, 0]], thick: 0.04 }); const rig = w.launch(readShip({ parts }), { y: 9 }); w.vel[1] = -14; let most = 0; for (let i = 0; i < 600; i++) { sea.step(1 / 60); w.step(); if (i > 60) most = Math.max(most, Math.hypot(w.vel[0], w.vel[1], w.vel[2])); } assert.ok(rig && most < 8, `${most} m/s`); near(w.pos[1], 0, 1.2, "it lies on the water");
});

test("the same calls give the same battle, to the last digit, and another seed another", () => {
  const battle = (seed) => { const w = afloat(blown(9), { seed }), shots = createShots(w.hulls); w.run(6, (i) => { if (i % 40 === 0) { const at = [0, 3, 80]; shots.fire({ at, v: shots.aim(at, [(i / 40) * 2 - 6, 0.5, 0], SHOT[24]), ...SHOT[24] }); } if (i === 200) { const q = w.hulls.spot(w.ship, 8, 1, 0); if (q) w.hulls.blast(q.x, q.y, q.z, { powder: 90 }); } shots.step(); }); return [w.hulls.count, w.ship.inside, ...w.hulls.pos, ...w.hulls.quat].join(); }; assert.equal(battle(3), battle(3)); assert.notEqual(battle(3), battle(4));
  for (const f of ["fried-hulls", "fried-shipyard", "fried-shot"]) { const code = readFileSync(new URL(`../addons/${f}.js`, import.meta.url), "utf8").replace(/\/\/.*$/gm, ""); assert.ok(!/Math\.(random|sin|cos|tan|atan2|exp|pow|hypot)\b|Date\b|performance/.test(code), `${f}: nothing that two browsers work out differently`); }
});

test("the corners it draws are the corners it was given, where the body is, and every side faces outwards", () => {
  const w = afloat(blown(8), {}, { toward: 35 }); w.run(2); const wood = createHullMesh(w.hulls, { colors: { oak: 0x8a5a32 }, ropes: null }).draw(1), n = plan.parts.length + 0; assert.equal(wood.triangles, n * 12); const seen = new Set(wood.meshes.map((e) => e.color)); assert.ok(seen.size > 6);
  const want = w.hulls.placeOf(w.ship.hull, ...Array.from(w.hulls.corners.subarray(0, 3)), { x: 0, y: 0, z: 0 }); let best = 9; for (const { mesh: m } of wood.meshes) { assert.ok(m.positions.length >= m.triangles * 9); for (let t = 0; t < m.triangles * 9; t += 3) best = Math.min(best, Math.hypot(m.positions[t] - want.x, m.positions[t + 1] - want.y, m.positions[t + 2] - want.z)); for (let t = 0; t < m.triangles; t++) { const N = m.normals, P = m.positions, o = t * 9; near(Math.hypot(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]), 1, 1e-4); const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2], d = (ay * bz - az * by) * N[t * 3] + (az * bx - ax * bz) * N[t * 3 + 1] + (ax * by - ay * bx) * N[t * 3 + 2]; assert.ok(d > -1e-3, "wound the way it faces"); } } assert.ok(best < 1e-3, `${best}`);
  const red = createHullMesh(w.hulls, { paint: () => 0xff0000, ropes: null }); red.draw(0.5, () => false); assert.equal(red.triangles, 0); red.draw(); assert.deepEqual([...new Set(red.meshes.filter((e) => e.mesh.triangles).map((e) => e.color))].sort((a, b) => a - b), [0xff0000]); assert.throws(() => createHullMesh(/** @type {any} */ ({})), /createHullMesh/);
  const side = w.hulls.partOf(w.ship, 3); w.hulls.tie(side, [6, 2, 2], -1, [6, 5, 20]); const roped = createHullMesh(w.hulls, {}).draw(); assert.equal(roped.triangles, n * 12 + 5 * 20, "a rope is five stretches, two strips each: four stays and this one");
});

test("wrong things are refused in words, and room that runs out is said", () => {
  for (const o of [{ sea: {} }, { step: 0 }, { ground: "low" }, { most: 0 }, { bodies: 1 }]) assert.throws(() => createHulls(/** @type {any} */ (o)), /createHulls/); const h = loose({ parts: 100 }); assert.equal(h.launch(plan), null, "no room for her"); assert.throws(() => h.launch(/** @type {any} */ (list)), /readShip/); assert.throws(() => h.add({ stuff: "cheese", at: [0, 0, 0], half: [1, 1, 1] }), /no stuff called "cheese"/); assert.throws(() => h.set(/** @type {any} */ ({ speed: 2 })), /no speed/); assert.throws(() => h.set({ hinge: 1 }), /hinge/); h.set(FEELS.arcade); assert.equal(h.feel.haste, 20); assert.ok(Object.isFrozen(YARD) && Object.isFrozen(HULLS));
  const few = loose({ bodies: 8, most: 3 }); let last = 0; for (let i = 0; i < 20; i++) last = few.add({ stuff: "oak", at: [i * 3, 1, 0], half: [0.3, 0.3, 0.3] }); assert.equal(last, -1); for (let i = 0; i < 60; i++) few.step(); assert.ok(few.count <= 3, `${few.count}`);
  const own = createMaterials({ teak: { like: "oak", density: 660 } }), t = readShip({ parts: [{ stuff: "teak", block: [0, 0, 0], size: [1, 1, 1] }] }, { stuff: own }); assert.ok(t.mass > 600 && t.mass < 800); createHulls({ stuff: own, ground: 0 }).launch(t);
});

test("rehearse touches nothing of the game's, and random battles keep their numbers", () => {
  const sea = createSea({ ...blown(7), water: MATERIALS["sea water"] }), t = sea.time; rehearse(plan, { sea, times: 2 }); assert.equal(sea.time, t); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 3; n++) { const w = afloat(blown(6 + n * 7), { seed: n + 1, ground: n ? -30 : -6, feel: FEELS.arcade }), shots = createShots(w.hulls); w.run(25, (i) => { shots.step(); if (r() < 0.04) { const b = w.hulls.heaviest(); if (b >= 0) { const to = [0, 1, 2].map((k) => w.hulls.pos[b * 3 + k] + (r() - 0.5) * 8), at = [to[0], 3, to[2] + 90]; shots.fire({ at, v: shots.aim(at, to, SHOT[24]), ...SHOT[24] }); } } if (i === 700) { const b = w.hulls.heaviest(); if (b >= 0) w.hulls.blast(w.hulls.pos[b * 3], w.hulls.pos[b * 3 + 1], w.hulls.pos[b * 3 + 2], { powder: 150 }); } if (i % 20 === 0) for (let b = 0; b < w.hulls.on.length; b++) if (w.hulls.on[b]) { assert.ok(Number.isFinite(w.hulls.pos[b * 3] + w.hulls.vel[b * 3 + 1] + w.hulls.quat[b * 4])); assert.ok(w.hulls.pos[b * 3 + 1] < 60 && w.hulls.pos[b * 3 + 1] > (n ? -34 : -9), `${w.hulls.pos[b * 3 + 1]}`); } }); assert.ok(w.hulls.count <= 92); assert.ok(w.hulls.events.length <= 400); }
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-hulls: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/hulls.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
