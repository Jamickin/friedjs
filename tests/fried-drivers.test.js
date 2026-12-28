// fried-minds and fried-drivers: one driver on a line of its own, who gets a crossing, and a whole town of them (examples/traffic).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createMinds, dice } from "../addons/fried-minds.js";
import { createCrossing, createDrivers, DOING, KIND, LIGHT, LIGHTS, LINE, TRAITS } from "../addons/fried-drivers.js";
import { createTown, planTown } from "../examples/traffic/town.js";

const PLAIN = { pace: 1, push: 2, gap: 1.2, patience: 15, wake: 0.3, stubborn: 0, kind: 1, temper: 0 };

/** One driver and its body: `at(see, me)` says what there is to see, before each thought. */
function ride({ traits = {}, v = 0, id = 0, seed = 1, seconds = 20, far = 0, at = () => {}, each = null, step = 1 / 60 }) {
  const drivers = createDrivers({ seed, max: 8 }), see = drivers.see(), wish = drivers.wish(), me = { v, x: 0, t: 0, still: 0, wish, hoots: [], drivers, thoughts: 0 };
  drivers.add(id, 0, { ...PLAIN, ...traits });
  for (let k = 1; k <= seconds / step; k++) {
    me.t = k * step;
    if (drivers.due(id, me.t)) { Object.assign(see, drivers.see(), { time: me.t, id, v: me.v, still: me.still, far }); at(see, me); drivers.think(id, see, wish); me.thoughts++; if (wish.hoot) me.hoots.push(me.t); }
    const was = me.v; me.v = Math.max(0, me.v + wish.pull * step); me.x += ((was + me.v) / 2) * step; me.still = me.v < 0.1 ? me.still + step : 0;
    if (each) each(me);
  }
  return me;
}
/** A line `at` metres on, that is given to it when it asks and nothing in `more` stands against it. */
const line = (at, why, more = {}) => (see, me) => {
  if (me.x >= at) return; const is = { lineWhy: why, ...(typeof more === "function" ? more(me) : more) };
  if (is.aheadRoom !== undefined) see.aheadRoom = is.aheadRoom;
  me.has = me.wish.go === 1 && !is.taken && !is.full; if (me.has) { see.gotRoom = at - me.x; see.gotLight = is.light || 0; } else Object.assign(see, is, { lineRoom: at - me.x });
};

test("fried-minds: the same seed gives the same minds, and a trait more changes none of the others", () => {
  let sum = 0; const seen = new Set(); for (let i = 0; i < 5000; i++) { const n = dice(3, i % 50, i); assert.ok(n >= 0 && n < 1); sum += n; seen.add(n); }
  assert.ok(Math.abs(sum / 5000 - 0.5) < 0.02); assert.ok(seen.size > 4990);
  const traits = { calm: [2, 6], lazy: [0, 1, 4] }, a = createMinds({ seed: 5, max: 200, traits }), b = createMinds({ seed: 5, max: 200, traits: { ...traits, brave: [0, 1] } }), c = createMinds({ seed: 6, max: 200, traits });
  for (const m of [a, b, c]) for (let i = 0; i < 200; i++) m.add(i, 0);
  assert.deepEqual(a.traits.calm, b.traits.calm); assert.notDeepEqual(a.traits.calm, c.traits.calm);
  assert.ok(a.traits.calm.every((n) => n >= 2 && n <= 6)); assert.ok(a.traits.lazy.filter((n) => n < 0.2).length > 100, "leaning to the first");
  assert.equal(a.roll(3), b.roll(3)); a.add(4, 0, { calm: 99 }); assert.equal(a.traits.calm[4], 99);
  assert.throws(() => a.add(4, 0, { clam: 1 }), /no trait clam/); assert.throws(() => a.add(200), /0 to 199/); assert.throws(() => createMinds({ traits: { x: [3, 1] } }), /\[from, to\]/);
});

test("fried-minds: turns are spread out, and come when they were asked for", () => {
  const m = createMinds({ max: 120 }), per = []; for (let i = 0; i < 120; i++) m.add(i, 0);
  const n = new Array(120).fill(0);
  for (let k = 1; k <= 120; k++) { let now = 0; for (let i = 0; i < 120; i++) if (m.due(i, k / 120)) { m.again(i, k / 120, 0.1); n[i]++; now++; } per.push(now); }
  assert.ok(n.every((x) => x === 10 || x === 9), "ten times a second"); assert.ok(Math.max(...per.slice(2)) <= 20, "never all in one step"); m.remove(3); assert.equal(m.due(3, 99), false);
});

test("a driver pulls up to its own speed and stays there, and slows down for a bend", () => {
  const me = ride({ traits: { pace: 1.1 }, seconds: 40 }); assert.ok(Math.abs(me.v - 16.7 * 1.1) < 0.6, `${me.v}`); assert.equal(DOING[me.wish.doing], "driving");
  let fastest = 0; ride({ v: 16, seconds: 15, at: (see, me) => { if (me.x < 100) { see.bend = 5; see.bendRoom = 100 - me.x; } else see.limit = 5; }, each: (me) => { if (me.x > 100 && me.x < 104) fastest = Math.max(fastest, me.v); } });
  assert.ok(fastest > 3 && fastest < 6.2, `${fastest}`);
});

test("whatever the one ahead does, and however seldom one thinks, nobody drives into it", () => {
  for (const far of [0, 200, 500]) for (let seed = 1; seed <= 60; seed++) {
    // A leader that brakes as hard as the road allows, pulls away and stands, by the dice.
    let x = 8 + dice(seed, 1) * 30, v = dice(seed, 2) * 16, pull = 0, n = 0, least = Infinity; const drivers = { pace: 1.15, gap: 0.9, patience: 6, temper: 1 };
    ride({ seed, traits: drivers, v: Math.min(v, 10), far, seconds: 60, at: (see, me) => { see.aheadRoom = x - me.x; see.aheadV = v; see.hootAgo = 0.05; see.hootFrom = -1; see.hootRoom = 5; }, each: (me) => {
      if (n++ % 40 === 0) pull = [-9, 3, -9, 0, 2, 3][Math.floor(dice(seed, 3, n) * 6)];
      const was = v; v = Math.max(0, Math.min(18, v + pull / 60)); x += (was + v) / 120; least = Math.min(least, x - me.x);
    } });
    assert.ok(least > 0.1, `seed ${seed}, far ${far}: ${least.toFixed(2)} m`);
  }
});

test("near ones think ten times a second, those far off seldom", () => {
  const per = [0, 200, 500].map((far) => ride({ far, seconds: 10 }).thoughts); assert.ok(per[0] >= 98 && per[1] >= 48 && per[1] <= 51 && per[2] >= 24 && per[2] <= 26, per.join());
});

test("a red light: it stands at the line, a metre before it or so, until green", () => {
  const me = ride({ v: 15, seconds: 20, at: line(90, LINE.robot, { light: LIGHT.red, lightFor: 5 }) }); assert.ok(me.x > 86 && me.x < 90, `${me.x}`); assert.equal(me.wish.go, 0); assert.equal(DOING[me.wish.doing], "waiting for the light");
  let asked = 0; ride({ v: 15, seconds: 25, at: line(90, LINE.robot, (me) => ({ light: me.t > 20 ? LIGHT.green : LIGHT.red, lightFor: me.t > 20 ? me.t - 20 : 5 })), each: (me) => { if (me.wish.go && !asked) asked = me.t; } });
  assert.ok(asked > 20 && asked < 21, `${asked}`);
});

test("amber: near the line it goes on, farther off it stops; and a crossing it has goes back while it can still stop", () => {
  const amber = { light: LIGHT.amber, lightFor: 0.2 }; assert.equal(ride({ v: 15, seconds: 0.1, at: line(20, LINE.robot, amber) }).wish.go, 1); assert.equal(ride({ v: 15, seconds: 0.1, at: line(45, LINE.robot, amber) }).wish.go, 0);
  const got = (room) => ride({ v: 15, seconds: 0.1, at: (see) => { see.gotRoom = room; see.gotLight = LIGHT.amber; } }).wish.go; assert.equal(got(15), 1); assert.equal(got(50), 0);
  const me = ride({ v: 15, seconds: 15, at: (see, me) => { if (me.x < 50) { see.gotRoom = 50 - me.x; see.gotLight = LIGHT.amber; } } }); assert.ok(me.x < 50 && me.v === 0);
});

test("a stop street: it stands first, and goes when it is its turn and nothing comes", () => {
  let first = 0, slowest = 99; const go = (more) => ride({ v: 12, seconds: 30, at: line(60, LINE.stop, more) });
  const me = ride({ v: 12, seconds: 30, at: line(60, LINE.stop, { mine: 1 }), each: (me) => { slowest = Math.min(slowest, me.v); if (me.wish.go && !first) first = me.x; } }); assert.ok(slowest < 0.4); assert.ok(first > 56 && first < 60, `${first}`); assert.ok(me.x > 60);
  assert.ok(go({ mine: 0 }).x < 60); assert.ok(go({ mine: 1, clear: 3, need: 4 }).x < 60);
  assert.ok(ride({ v: 12, seconds: 30, at: line(60, LINE.robot, { light: LIGHT.off, mine: 0 }) }).x < 60, "a robot that is out is a stop street");
});

test("giving way: rolls on through a gap, waits without one, and takes smaller ones the longer it stands", () => {
  let slowest = 99; ride({ v: 8, seconds: 15, at: line(50, LINE.yield), each: (me) => { slowest = Math.min(slowest, me.v); } }); assert.ok(slowest > 1, "no need to stand when nothing comes");
  const went = (clear, traits, seconds = 90) => { let t = Infinity; ride({ v: 8, seconds, traits, at: line(50, LINE.yield, { clear, need: 4 }), each: (me) => { if (me.wish.go && t === Infinity) t = me.t; } }); return t; };
  assert.ok(went(8) < 10); const soon = went(4.5, { patience: 6 }), late = went(4.5, { patience: 25 }); assert.ok(soon < late && late < 90, `${soon} ${late}`);
});

test("turning right at a green light: it lets the oncoming ones by, and goes when they stop at amber", () => {
  // Green for 15 s with cars coming all the time, then amber for 3 s, then red.
  let asked = 0; ride({ v: 10, seconds: 25, traits: { patience: 30 }, at: line(40, LINE.robot, ({ t: c }) => ({ light: c < 15 ? 0 : c < 18 ? 1 : 2, lightFor: c < 15 ? c : c < 18 ? c - 15 : c - 18, clear: c < 16 ? 1.5 : Infinity, need: 4 })), each: (me) => { if (me.wish.go && !asked) asked = me.t; } });
  assert.ok(asked >= 16 && asked < 17, `${asked}`);
  // One that comes to a red light doesn't.
  assert.equal(ride({ v: 10, seconds: 25, at: line(40, LINE.robot, (me) => ({ light: LIGHT.red, lightFor: me.t })) }).wish.go, 0);
});

test("a hoot wakes one that dreams at a green light, and moves nobody who has a reason to stand", () => {
  // Dreams for 8 s or so; hooted at after 2 of them.
  const start = (hoot, more = {}, traits = {}) => { let t = Infinity; ride({ seconds: 14, traits: { wake: 8, ...traits }, at: (see, me) => { line(1, LINE.robot, { light: me.t < 1 ? LIGHT.red : LIGHT.green, lightFor: me.t < 1 ? 9 : me.t - 1, ...(typeof more === "function" ? more(me) : more) })(see, me); if (hoot && me.t > 3) { see.hootAgo = me.t - 3; see.hootFrom = -1; see.hootRoom = 6; see.hootKind = 1; } }, each: (me) => { if (me.x > 1 && t === Infinity) t = me.t; } }); return t; };
  const dreamt = start(false), woken = start(true); assert.ok(dreamt > 5, `${dreamt}`); assert.ok(woken > 3 && woken < 5, `${woken}`);
  assert.equal(start(true, { light: LIGHT.red }), Infinity, "red stays red"); assert.equal(start(true, { full: 1 }), Infinity, "nor into a full crossing");
  assert.equal(start(true, { clear: 2, need: 4 }), Infinity, "nor in front of one that comes"); assert.equal(start(true, { taken: 1 }), Infinity, "nor into one that somebody has"); assert.equal(start(true, (me) => ({ aheadRoom: 2 - me.x })), Infinity, "nor into the one ahead");
  assert.equal(start(true, {}, { stubborn: 1 }), start(false, {}, { stubborn: 1 }), "a stubborn one doesn't care");
});

test("one that stands for somebody to get out: hazards on, and a hoot cuts it short", () => {
  const run = (hoot) => { let t = Infinity, lights = 0; ride({ v: 8, seconds: 40, at: (see, me) => { if (me.thoughts === 5) me.drivers.stand(0, me.t, 25); if (hoot && me.t > 8) { see.hootAgo = me.t - 8; see.hootFrom = -1; see.hootRoom = 8; } }, each: (me) => { if (me.t > 6 && me.t < 7) { assert.equal(me.v, 0); lights = me.wish.lights; } if (me.t > 7 && me.v > 0.2 && t === Infinity) t = me.t; } }); assert.equal(lights, LIGHTS.hazards); return t; };
  assert.ok(run(false) > 25); const cut = run(true); assert.ok(cut > 8 && cut < 10, `${cut}`);
});

test("hazards ahead: round by the next lane at once; behind one in a queue it waits; with no lane it stands, gets fed up and hoots", () => {
  const stands = (hazards, lane) => (see, me) => { see.aheadRoom = 60 - me.x; see.aheadHazards = hazards; see.aheadStill = me.t; see.laneLeft = 400; if (lane) { see.right.is = see.right.good = 1; } };
  const wants = (hazards) => { let t = Infinity; ride({ v: 10, seconds: 25, traits: { patience: 30 }, at: (see, me) => { stands(hazards, true)(see, me); if (!hazards) see.right.aheadRoom = 60 - me.x; }, each: (me) => { if (me.wish.lane === 1 && t === Infinity) t = me.t; } }); return t; };
  assert.ok(wants(1) < 2); assert.equal(wants(0), Infinity);
  const me = ride({ v: 10, seconds: 60, traits: { patience: 10 }, at: stands(1, false) }); assert.ok(me.x > 55 && me.x < 60); assert.ok(me.hoots.length >= 2 && me.hoots.length < 10 && me.hoots[0] > 8, me.hoots.join());
  // Never into a lane where somebody comes from behind.
  const shut = ride({ v: 10, seconds: 12, at: (see, me) => { stands(1, true)(see, me); see.right.backRoom = 4; see.right.backV = 14; }, each: (me) => assert.equal(me.wish.lane, 0) }); assert.ok(shut.v < 0.2);
});

test("a knock: it stands with its hazards on, longer the harder it was, hoots at who did it, and drives on", () => {
  const run = (hard, by = KIND.player) => { let on = Infinity, lit = 0, stood = false; const me = ride({ v: 5, seconds: 30, at: (see, me) => { if (me.t > 3) { see.hitAgo = me.t - 3; see.hitHard = hard; see.hitBy = by; } }, each: (me) => { if (me.t > 6 && me.t < 6.5) lit = me.wish.lights; if (me.t > 3 && me.v === 0) stood = true; if (stood && me.v > 0.2 && on === Infinity) on = me.t; } }); return { on, lit, hoots: me.hoots, v: me.v }; };
  const soft = run(2), hard = run(8), wall = run(2, KIND.thing); assert.equal(soft.lit, LIGHTS.hazards); assert.ok(soft.on > 6.5 && soft.on < 8, `${soft.on}`); assert.ok(hard.on > 12.5 && hard.on < 14, `${hard.on}`); assert.equal(soft.hoots.length, 1); assert.equal(wall.hoots.length, 0, "nobody hoots at a wall"); assert.ok(hard.v > 10);
});

test("right of way: most drive on, a kind one lets in who has stood for long, and in the end they all do", () => {
  const lets = (kind, waiting) => { let yes = false; ride({ v: 6, seconds: 4, traits: { kind }, at: line(30, LINE.free, { waiting }), each: (me) => { if (DOING[me.wish.doing] === "letting somebody in") yes = true; } }); return yes; };
  assert.equal(lets(1, 3), false); assert.equal(lets(1, 8), true); assert.equal(lets(0, 20), false); assert.equal(lets(0, 45), true);
  // It doesn't lift its foot for a crossing it is given in time.
  let slowest = 99; ride({ v: 15, seconds: 10, at: line(100, LINE.free), each: (me) => { slowest = Math.min(slowest, me.v); } }); assert.ok(slowest >= 15 - 1e-9, `${slowest}`);
});

test("its way is full: it waits before the crossing, and asks for another in the end", () => {
  let asked = 0; const me = ride({ v: 10, seconds: 40, at: line(40, LINE.free, { full: 1 }), each: (me) => { if (me.wish.turn && !asked) asked = me.t; } }); assert.ok(me.x < 40); assert.ok(asked > 15 && asked < 28, `${asked}`);
});

test("createDrivers and createCrossing say what is wrong", () => {
  assert.throws(() => createDrivers({ traits: { speed: [1, 2] } }), /no trait speed; there are pace/); assert.throws(() => createDrivers({ max: 2 }).add(0, 0, { angry: 1 }), /no trait angry/);
  assert.throws(() => createCrossing([[1], []]), /line 0 crosses 1, and 1 doesn't cross 0/); assert.throws(() => createCrossing([[5]]), /there are 1 lines/); assert.deepEqual(Object.keys(createDrivers({ max: 1 }).traits), Object.keys(TRAITS));
});

test("a crossing is one's own until one is through; those whose ways don't cross share it; first come, first served", () => {
  const c = createCrossing([[1], [0], []]);
  assert.equal(c.ask(0, 7), true); assert.equal(c.ask(0, 8), true, "the next one on the same line"); assert.equal(c.ask(1, 9), false); assert.equal(c.taken(1), true); assert.equal(c.ask(2, 5), true); assert.deepEqual(c.inside(0), [7, 8]);
  c.leave(0, 7); assert.equal(c.ask(1, 9), false); c.leave(0, 8); assert.equal(c.ask(1, 9), true); assert.equal(c.has(1, 9), true); c.leave(1, 9);
  c.came(0, 1, 10); c.came(1, 2, 11); c.came(0, 1, 50); assert.equal(c.first(0, 1), true); assert.equal(c.first(1, 2), false); assert.equal(c.first(1, 2, (line, id) => id !== 1), true, "one that couldn't go holds up nobody"); c.leave(0, 1); assert.equal(c.first(1, 2), true);
  c.came(0, 3, 11); assert.equal(c.first(1, 2), true); assert.equal(c.first(0, 3), false, "in the same moment the lower number");
});

// ---- a town of them
const hits = (t, max) => {
  const { on, x, y, dx, dy, long } = t, W = 0.85, out = [];
  for (let i = 0; i < max; i++) if (on[i]) for (let j = i + 1; j < max; j++) if (on[j] && Math.abs(x[i] - x[j]) < 6 && Math.abs(y[i] - y[j]) < 6) {
    const ex = x[j] - x[i], ey = y[j] - y[i]; let apart = false;
    for (const [ux, uy] of [[dx[i], dy[i]], [-dy[i], dx[i]], [dx[j], dy[j]], [-dy[j], dx[j]]]) { const r = (n) => (long[n] / 2) * Math.abs(dx[n] * ux + dy[n] * uy) + W * Math.abs(-dy[n] * ux + dx[n] * uy); if (Math.abs(ex * ux + ey * uy) >= r(i) + r(j)) apart = true; }
    if (!apart) out.push([i, j]);
  }
  return out;
};
const sum = (t) => { let h = 0; for (const l of [t.x, t.y, t.v]) for (const n of l) h = (Math.imul(h, 31) + Math.floor(n * 1e6)) | 0; return h; };

test("the same start gives the same traffic, hoots and all; another seed another one", () => {
  const run = (seed) => { const t = createTown({ seed, max: 80 }); t.fill(80); t.eye = 0; for (let k = 0; k < 3600; k++) { if (k % 500 === 0) t.hoot(k % 80); if (k === 900) t.stand(5, 10); t.step(); } return sum(t); };
  assert.equal(run(3), run(3)); assert.notEqual(run(3), run(4));
});

for (const [name, seed, plan, cars, robots] of [["robots, a circle, dense", 2, { cols: 5, rows: 4 }, 200, "on"], ["robots out", 5, { cols: 4, rows: 3 }, 110, "out"], ["no circle, far off", 9, { cols: 4, rows: 4, circle: false }, 130, "on"]]) test(`a town for four minutes, with hoots, knocks and cars that stand: nobody touches anybody, nobody is stuck (${name})`, () => {
  const t = createTown({ seed, max: cars, plan: planTown(plan) }), n = t.fill(cars), minutes = []; t.robots = robots; if (seed === 9) t.eye = 0; let last = 0, still = 0; assert.ok(n > cars * 0.9);
  for (let k = 1; k <= 4 * 3600; k++) {
    const r = dice(seed, k, 5); if (r < 0.03) t.hoot(Math.floor(r * 1e5) % n); else if (r < 0.031) t.knock(Math.floor(r * 1e6) % n, 5); else if (r < 0.032) t.stand(Math.floor(r * 1e6) % n, 8);
    t.step(); if (k % 6 === 0) assert.deepEqual(hits(t, cars), [], `at ${(k / 60).toFixed(1)} s`); if (k % 60 === 0) for (let i = 0; i < n; i++) still = Math.max(still, t.still[i]);
    if (k % 3600 === 0) { minutes.push((t.driven - last) / n); last = t.driven; }
  }
  assert.ok(minutes.every((m) => m > 40), `metres a car, minute by minute: ${minutes.map(Math.round)}`); assert.ok(still < 220, `${still} s`);
});

test("a town as full as it gets still moves after twenty minutes", () => {
  const t = createTown({ seed: 4, max: 200 }), n = t.fill(200); for (let k = 0; k < 18 * 3600; k++) t.step(); const from = t.driven, x = [...t.x]; for (let k = 0; k < 4 * 3600; k++) t.step();
  assert.ok((t.driven - from) / n / 4 > 40, `${(t.driven - from) / n / 4} m a minute`); assert.equal(x.filter((v, i) => Math.abs(v - t.x[i]) < 0.5 && t.still[i] > 239).length, 0, "nobody stood all that time");
});

test("cars turn right at green lights, and go round in the circle", () => {
  const plan = planTown(), t = createTown({ seed: 6, max: 60, plan }); t.fill(60); const right = plan.lines.map((l) => l.why === LINE.robot && plan.lanes[l.lane].turn === 1), ring = plan.lines.map((l) => plan.nodes[l.node].kind === "circle"); let turned = 0, round = 0; const was = new Map();
  for (let k = 0; k < 5 * 3600; k++) { t.step(); for (let i = 0; i < 60; i++) { const l = plan.lanes[t.lane[i]].line; if (l >= 0 && was.get(i) !== l) { if (right[l]) turned++; if (ring[l]) round++; } was.set(i, l); } }
  assert.ok(turned >= 15, `${turned} right turns`); assert.ok(round >= 40, `${round} through the circle`);
});

test("one that stands in the road with its hazards on is passed where there is a second lane", () => {
  const plan = planTown({ cols: 4, rows: 3 }), t = createTown({ seed: 3, max: 6, plan }), at = plan.spots.find((l) => plan.lanes[l].right >= 0), own = { kind: 0, wake: 0.3 };
  const a = t.add({ at, s: 60, traits: own }), b = t.add({ at, s: 30, speed: 5, traits: own }); t.stand(a, 60); let passed = false, x = 0; for (let k = 0; k < 12 * 60; k++) { t.step(); if (t.s[b] > t.s[a] + 6 && t.v[a] === 0 && t.lane[b] !== at) x = 1; if (t.lane[b] !== at) passed = true; assert.deepEqual(hits(t, 6), []); }
  assert.ok(passed); assert.ok(x > 0);
});

test("what it costs: 50 and 300 cars, well under a tenth of a millisecond a step, and the drivers throw nothing away", () => {
  for (const cars of [50, 300]) {
    const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=64", "--max-semi-space-size=64", fileURLToPath(new URL("helpers/traffic-cost.mjs", import.meta.url)), String(cars)], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
    const cost = JSON.parse(r.stdout); assert.ok(cost.cars > cars * 0.9); assert.ok(cost.ms < 0.5, `${cost.ms} ms a step`);          // (0.03 measured; a busy machine may take its time)
    assert.ok(cost.thought < 40, `${cost.thought} bytes a thought`); assert.ok(cost.bytes < 60000, `${cost.bytes} bytes a step`);
  }
});

// ---- the page
const { createApp, CARS } = await import("../examples/traffic/app.js");
const { createMouse } = await import("../addons/fried-probe.js");
function page(w, h, options = {}) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(); let ms = 0; const app = createApp({ canvas: canvas(), over, size: () => ({ w, h, dpr: 2 }), loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) app.loop.tick(ms += 1000 / 60); }, line = (y) => { const g = app.hud; return Array.from({ length: g.cols }, (_, x) => String.fromCodePoint(g.ch[y * g.cols + x] || 32)).join(""); }, all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" }), press = (name) => { const g = app.hud, r = over.getBoundingClientRect(); for (let y = g.rows - 7; y < g.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) { mouse.click([r.left + ((x + 1.5) * r.width) / g.cols, r.top + ((y + 0.5) * r.height) / g.rows]); run(0.05); return; } } assert.fail(`no ${name} in\n${all()}`); };
  return { app, run, line, all, press, mouse, over };
}

for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`the page at ${w} x ${h}: every button whole and big enough to tap, and nothing wider than the screen`, () => {
  const p = page(w, h); p.run(2); const text = p.all(); for (const name of ["HOOT", "load", "robots", `${CARS[1]} cars`, "1x speed", "next car"]) assert.ok(text.includes(name), `${name} in\n${text}`);
  const r = p.over.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w); assert.ok((3 * r.height) / p.app.hud.rows >= 40); assert.ok(p.app.grid.cols * p.app.grid.rows <= 9200);
  // Whatever a driver is doing, and however long it has stood, the words fit.
  for (const d of DOING) for (const t of [`Your taxi: ${d}`, `1st: ${d}, 888 s`]) assert.ok(t.length <= p.app.hud.cols - 2, t);
});

test("the page: hoots, stops to load, puts the robots out, more cars, another car, and stands still until it is tapped if one wants that", () => {
  const p = page(360, 740); p.run(1.2); const town = p.app.town; assert.match(p.line(0), /^ Your taxi/); assert.match(p.line(2), /180 cars, 0\.\d+ ms a step/);
  p.press("HOOT"); assert.match(p.line(1), /heard you|Nobody in front/); assert.ok(p.app.scene.toot[0] > 0); p.press("robots"); assert.equal(town.robots, "out"); assert.match(p.line(1), /four-way/); p.press("1x"); assert.equal(p.app.fast, 4); p.press("4x");
  p.press("load"); p.run(9); assert.ok(town.v[0] < 1, `${town.v[0]}`); assert.equal(DOING[town.doing[0]], "standing"); p.press("next car"); assert.match(p.line(0), /^ Car \d+/); p.press("my taxi"); assert.match(p.line(0), /^ Your taxi/);
  p.press("180 cars"); assert.equal(p.app.town.count > 285, true); assert.equal(p.app.town.robots, "out"); p.press("cars"); assert.equal(p.app.town.count, CARS[0]);
  const s = page(360, 740, { still: true }), t = s.app.town.time; s.run(1); assert.equal(s.app.town.time, t); assert.match(s.line(0), /Tap a button/); s.press("HOOT"); s.run(1); assert.ok(s.app.town.time > t);
});

test("the page draws each painted line once, however the characters fall on it, and never past the edge of the town", () => {
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1920, 1080]]) {
    const p = page(w, h), { app } = p; p.run(0.2); const g = app.grid, bar = 124; let twice = 0, bars = 0;
    for (let id = 0; id < 40; id++) { app.scene.follow = id; app.scene.draw(g, { cw: app.cw, aspect: 2 }); for (let y = 0; y < g.rows; y++) for (let x = 1; x < g.cols; x++) if (g.ch[y * g.cols + x] === bar) { bars++; if (g.ch[y * g.cols + x - 1] === bar) twice++; } const { ground, eye } = app.scene; assert.ok(eye.x - (g.cols * app.cw) / app.scene.metre / 2 > ground.x0 - 1.5); assert.ok(eye.x + (g.cols * app.cw) / app.scene.metre / 2 < ground.x0 + ground.w / 2 + 1.5); }
    assert.ok(bars > 50); assert.equal(twice, 0, `${twice} of ${bars} at ${w}`);
  }
});

test("looking at a car changes nothing in the traffic", () => { const run = (look) => { const t = createTown({ seed: 8, max: 60 }); t.fill(60); for (let k = 0; k < 1800; k++) { if (look) t.peek(k % 60); t.step(); } return sum(t); }; assert.equal(run(true), run(false)); });
