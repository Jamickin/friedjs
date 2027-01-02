// fried-engine.js -- optional addon: what an engine sounds like, worked out from its numbers.
//
// No recordings. An engine is a list of numbers (how many cylinders, how big, in which order they
// fire, how long its pipes are, how worn it is), and its sound follows from what happens inside:
//
//   1. One cylinder is followed through its two turns: squeezed, burnt, let go. That says how hard
//      the gas rushes out when the exhaust valve opens, how the air is drawn in, and how suddenly
//      the pressure rises.
//   2. All cylinders do so in turn, each a little different, and the gas goes down the pipes: part of
//      every push runs back from each place where a pipe grows wider or ends, and those echoes are
//      the note of the exhaust. A silencer is only a wide piece of pipe, with wool in it or without.
//   3. The breath of the air intake, the block that rings, the ticking valves and the fan come on top.
//
// The answer is a set of short loops, at a dozen speeds, on and off the petrol, for one lasting
// voice of `fried-sound`, which goes over from one to the next as the revs move:
//
//   const engine = createEngine(ENGINES.minibus);          // or your own numbers
//   const heard = soundEngine(sound, engine);              // sound: a createSound() of fried-sound
//   // every frame: a few milliseconds of work until it's ready, then the voice follows the engine
//   heard.update({ revs: 2400, load: 0.8, burning: true });
//
// The model of the car stays with the game: this only listens to it. How the numbers were found,
// and how to make an engine of your own: docs/engine-sounds.md. Nothing here touches the page.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Numbers 0..1 that are the same each time for the same seed. */
function dice(seed) {
  let s = (Math.imul(seed | 0, 1597334677) ^ 0x5bd1e995) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- the engines

/**
 * What every engine starts from: leave a number out and it is this one. Millimetres for what is
 * wide, metres for what is long, revs a minute.
 */
export const ENGINE = Object.freeze({
  // the cylinders
  cylinders: 4,
  order: null,               // which fires after which: [1, 3, 4, 2]; null counts up
  gaps: null,                // degrees of the crank from each firing to the next; null is evenly spread
  bore: 86, stroke: 86,      // how wide a cylinder is, how far its piston goes
  squeeze: 10,               // how much smaller it gets: the compression ratio
  valves: 4,                 // for each cylinder
  opens: 50, shuts: 50,      // degrees the exhaust valve opens before the bottom, the intake shuts after it
  fuel: "petrol",            // or "diesel"
  boost: 0,                  // bar a turbo adds at full load
  // how it runs
  idle: 800, limit: 6000,    // where it rests, and where it's stopped from going faster
  cut: 1500,                 // off the petrol above these revs nothing is burnt; Infinity for one that never cuts
  // the way out: one pipe from each cylinder, then pieces one after another. A silencer is a wide piece; wool: 0..1
  runners: [0.35], runner: 38,
  banks: null,               // which cylinders share an exhaust: [[1, 3], [2, 4]]; null is all in one
  second: 0.4,               // with two banks: how loud the far pipe is beside the near one. 1 evens out a V8's burble
  exhaust: [{ long: 1.6, wide: 50 }, { long: 0.5, wide: 160, wool: 0.4 }, { long: 0.6, wide: 45 }],
  // the way in, from the valves outward; the throttle sits after the second piece
  intake: [{ long: 0.32, wide: 42 }, { long: 0.35, wide: 110 }, { long: 0.45, wide: 65 }, { long: 0.25, wide: 200, wool: 0.5 }, { long: 0.35, wide: 60 }],
  turbo: null,               // { high: Hz of its whistle flat out, loud: 0..1, spool: seconds to get there }
  // wear and what hangs on it
  wear: 0.2,                 // 0..1: cylinders that differ, a leaking pipe, loose valves
  pops: 0,                   // 0..1: petrol that burns in the pipe off the petrol, as part of the loops, so it comes again with them
  crackle: 0,                // 0..1: how much petrol gets past it unburnt once the foot is off: a carburettor and an open exhaust 0.7, an engine that cuts its petrol 0. What becomes of it: `afterfire`
  afterfire: null,           // when that petrol burns in the pipe: any of AFTERFIRE's numbers; null is as they are
  lively: 0,                 // 0..1: how much each bang differs from the last, in strength, moment and sharpness; above 0 its loops are shuffled, too
  weight: 0,                 // 0..1: more of each bang and less of the hiss between them, and an intake that growls low
  air: 0,                    // 0..1: what stands round it: the ground, the car's underside, a wall further off
  fan: { blades: 7, ratio: 1.1, loud: 0.2 },
  whine: [],                 // gears, chains, belts: [{ order: teeth that pass in a turn, loud: 0..1 }]
  teeth: 120,                // on the wheel the starter turns
  // how its revs rise and fall by themselves: see `createRevs`
  inertia: null,             // kg m²: how heavy the crank, the flywheel and the clutch are to turn; null goes by the size of the engine
  hang: null,                // what keeps the revs up for a moment once the foot is off: { much: 0..1, hold: seconds, close: seconds }; null for none
  // where the ear is: how much of each it hears
  exhaustLoud: 1, intakeLoud: 0.5, blockLoud: 0.4,
  // with the foot off, how loud it is beside pulling at the same revs: where it rests, and at the limit. 1 is as loud; null leaves it as worked out
  body: null,                // what it sits in, for `body: 1`: see BODY
  rollLoud: null,            // [0.75, 1]: closer the faster it turns, so a change down at high revs is heard
});

/**
 * What an engine sits in, and is heard through when you say so: a van's cabin, a cab, a helmet. Leave a number out and it is this one.
 * The cabin's air booms where a wave fits between its ends: once, twice, three times lengthwise and once across.
 */
export const BODY = Object.freeze({
  long: 2.4, wide: 1.4,      // metres inside, from end to end and side to side; 0 for one with no air of its own to boom
  boom: 6,                   // dB louder where the lowest of them lies, the others a little less
  muffle: 12, from: 500,     // dB its floor and panels take off the top, and round which pitch (Hz)
  rattle: 0,                 // 0..1: loose panels, where the bangs come as often as the cabin booms
  rings: [],                 // more of the same by hand: [{ hz, loud: dB, q }]
  // where you sit in it: the pipe ends somewhere behind, the engine lies close by. With these as they are, both are as loud as outside
  exhaust: 1,                // how loud the exhaust still is, beside outside
  behind: 0,                 // metres it comes from further off than the engine: so much later it's heard
  engine: 1,                 // how loud the engine itself is: 2 with it under your seat
});

/** What `hang` starts from: the plate in the intake lets go slowly, as a clean exhaust asks for. */
export const HANG = Object.freeze({
  much: 0.85,                // how much of what it takes to keep these revs it still gets: 1 holds them, above 1 lets them creep up
  hold: 0.25,                // seconds it stays so
  close: 0.6,                // seconds it then takes to let go
});

/** Whether what is heard inside differs from outside in more than a few filters: then there are loops for inside, too. */
const seated = (/** @type {any} */ b) => !!b && (b.exhaust !== 1 || b.behind > 0 || b.engine !== 1);

/**
 * Petrol that burns in the exhaust. It takes three things at once: petrol that got past the cylinders, a pipe that is hot enough to light it, and
 * enough of it in one place. So nothing pops while it pulls, at rest, with a cold pipe, or where the petrol is cut.
 */
export const AFTERFIRE = Object.freeze({
  lights: 350, sure: 550,    // °C: from here on the pipe can light it, and here it does
  cool: 120, hot: 600,       // °C the pipe comes to at an easy pace, and flat out at the limit
  warms: 1.6, cools: 14,     // seconds it takes to get most of the way. Steel takes ten times as long to warm; a game has less time
  wet: 0.6, dries: 0.7,      // seconds the walls of the intake take to get wet with petrol under a heavy foot, and to give it up once the foot is off
});

/** Engines to start from. Spread one and change what differs: `{ ...ENGINES.minibus, limit: 5700 }`. */
export const ENGINES = Object.freeze({
  // A 2.7 litre petrol four with some years on it, in a van: 111 kW at 4,800, 241 Nm at 3,800.
  minibus: Object.freeze({
    cylinders: 4, order: [1, 3, 4, 2], bore: 95, stroke: 95, squeeze: 9.6, valves: 4, idle: 750, limit: 5500, cut: 1500,
    runners: [0.34, 0.47, 0.42, 0.3], runner: 40,
    exhaust: [{ long: 0.9, wide: 50 }, { long: 0.15, wide: 110, wool: 0.3 }, { long: 1.1, wide: 50 }, { long: 0.55, wide: 170, wool: 0.35 }, { long: 1.3, wide: 48 }],
    wear: 0.45, fan: { blades: 7, ratio: 1.15, loud: 0.25 }, whine: [{ order: 18, loud: 0.05 }], rollLoud: [0.75, 1],
    inertia: 0.3, hang: Object.freeze({ much: 0.85, hold: 0.2, close: 0.5 }),
    body: { long: 4.6, wide: 1.7, boom: 6, muffle: 12, from: 500, rattle: 0.35 },           // in with the people, under the front seats
  }),
  // A 1.4 litre petrol four in a small car: light inside, so its revs come and go quickly.
  hatch: Object.freeze({
    cylinders: 4, order: [1, 3, 4, 2], bore: 73.4, stroke: 82.6, squeeze: 10.5, valves: 4, idle: 780, limit: 6300, cut: 1600,
    runners: [0.36, 0.42, 0.4, 0.33], runner: 32, exhaust: [{ long: 1.3, wide: 42 }, { long: 0.35, wide: 120, wool: 0.4 }, { long: 1.2, wide: 40 }, { long: 0.45, wide: 160, wool: 0.5 }, { long: 0.35, wide: 40 }],
    intake: [{ long: 0.34, wide: 36 }, { long: 0.25, wide: 90 }, { long: 0.35, wide: 55 }, { long: 0.22, wide: 180, wool: 0.5 }, { long: 0.3, wide: 50 }],
    wear: 0.2, fan: null, whine: [{ order: 21, loud: 0.03 }], rollLoud: [0.75, 1], inertia: 0.1,
    body: { long: 2.1, wide: 1.35, boom: 5, muffle: 12, from: 500, rattle: 0.15 },
  }),
  // A 3.0 litre turbo diesel four: it knocks, and the turbine swallows the exhaust.
  pickup: Object.freeze({
    cylinders: 4, order: [1, 3, 4, 2], bore: 96, stroke: 103, squeeze: 17.9, valves: 4, fuel: "diesel", boost: 1.1, idle: 750, limit: 4400, cut: 1300,
    runners: [0.2, 0.16, 0.16, 0.2], runner: 38, exhaust: [{ long: 1.4, wide: 60 }, { long: 0.25, wide: 130, wool: 0.4 }, { long: 1.2, wide: 60 }, { long: 0.5, wide: 180, wool: 0.4 }, { long: 0.8, wide: 60 }],
    turbo: { high: 9000, loud: 0.06, spool: 0.7 }, wear: 0.35, fan: { blades: 8, ratio: 1.2, loud: 0.3 }, whine: [{ order: 24, loud: 0.05 }],
    exhaustLoud: 0.8, intakeLoud: 0.35, blockLoud: 1, inertia: 0.42,
    body: { long: 1.9, wide: 1.5, boom: 5, muffle: 16, from: 400, rattle: 0.15 },           // a small cab, the engine beyond a wall
  }),
  // A 5.7 litre V8 whose crank is a cross: each side fires unevenly, and has a pipe of its own.
  muscle: Object.freeze({
    cylinders: 8, order: [1, 8, 4, 3, 6, 5, 7, 2], bore: 102, stroke: 88, squeeze: 9.5, valves: 2, opens: 62, shuts: 62, idle: 650, limit: 5600, cut: Infinity,
    banks: [[1, 3, 5, 7], [2, 4, 6, 8]], runners: [0.5, 0.42, 0.34, 0.26], runner: 41,
    exhaust: [{ long: 1.5, wide: 60 }, { long: 0.45, wide: 160, wool: 0.25 }, { long: 1.2, wide: 57 }],
    wear: 0.3, pops: 0.25, fan: { blades: 6, ratio: 1.1, loud: 0.12 }, intakeLoud: 1.2, blockLoud: 0.6, inertia: 0.45,
    body: { long: 2.4, wide: 1.4, boom: 6, muffle: 12, from: 500, rattle: 0.1 },
  }),
  // A single of 400 cc: one bang every two turns, a short pipe, and it turns fast.
  thumper: Object.freeze({
    cylinders: 1, bore: 90, stroke: 63, squeeze: 11, valves: 4, idle: 1500, limit: 9500, cut: Infinity,
    runners: [0.5], runner: 40, exhaust: [{ long: 0.5, wide: 42 }, { long: 0.42, wide: 110, wool: 0.25 }, { long: 0.08, wide: 34 }],
    intake: [{ long: 0.12, wide: 40 }, { long: 0.05, wide: 44 }, { long: 0.06, wide: 44 }, { long: 0.2, wide: 180, wool: 0.4 }, { long: 0.12, wide: 45 }],
    wear: 0.2, pops: 0.2, fan: null, whine: [{ order: 21, loud: 0.04 }], teeth: 90, exhaustLoud: 0.12, intakeLoud: 1.5, blockLoud: 0.8, inertia: 0.02,
    body: { long: 0, wide: 0, muffle: 14, from: 1500, rings: [{ hz: 250, loud: 4, q: 1 }] },           // the rider's helmet
  }),
});

/**
 * The same ones, closer to real ones: `{ ...ENGINES.muscle, ...LIVELIER.muscle }`. Every bang differs from the last, the loops don't come round again
 * in the same order, the pops come one by one and with a body to them, and there is weight behind the bangs. Beside the first ones until they're liked better.
 */
export const LIVELIER = Object.freeze({
  minibus: Object.freeze({ lively: 0.8, weight: 1, air: 0.3, rollLoud: [0.6, 1], body: { long: 4.6, wide: 1.7, boom: 6, muffle: 9, from: 700, rattle: 0.35, exhaust: 0.5, behind: 3.5, engine: 1.8 } }),
  hatch: Object.freeze({ lively: 0.7, weight: 0.9, air: 0.3, rollLoud: [0.6, 1], body: { ...ENGINES.hatch.body, muffle: 9, from: 700, exhaust: 0.6, behind: 3, engine: 1.3 } }),
  pickup: Object.freeze({ lively: 0.7, weight: 0.6, air: 0.3, rollLoud: [0.7, 1], body: { ...ENGINES.pickup.body, exhaust: 0.5, behind: 3.5, engine: 1 } }),
  muscle: Object.freeze({ lively: 1, weight: 1, air: 0.4, pops: 0, crackle: 0.7, rollLoud: [0.6, 0.95], body: { ...ENGINES.muscle.body, muffle: 9, from: 700, exhaust: 0.7, behind: 2.5, engine: 1.3 } }),
  thumper: Object.freeze({ lively: 0.7, weight: 0.5, air: 0.3, pops: 0, crackle: 1, rollLoud: [0.6, 0.95] }),
});

const number = (what, v, least, most = Infinity) => { if (!(typeof v === "number" && v >= least && v <= most)) throw new Error(`fried-engine: ${what} is a number from ${least}${most < Infinity ? ` to ${most}` : " up"} (got ${v})`); return v; };

/** An engine's numbers, made whole and looked over: what `createEngine` works with. */
function whole(numbers) {
  const e = { ...ENGINE, ...numbers }, n = e.cylinders;
  for (const k of Object.keys(numbers)) if (!Object.hasOwn(ENGINE, k)) throw new Error(`fried-engine: there is no number called ${k}: ${Object.keys(ENGINE).join(", ")}`);
  if (!(Number.isInteger(n) && n >= 1 && n <= 16)) throw new Error(`fried-engine: cylinders is a whole number from 1 to 16 (got ${n})`);
  e.order = e.order ?? Array.from({ length: n }, (_, i) => i + 1);
  if (e.order.length !== n || new Set(e.order).size !== n || e.order.some((c) => !(Number.isInteger(c) && c >= 1 && c <= n))) throw new Error(`fried-engine: order names each cylinder from 1 to ${n} once (got ${e.order})`);
  e.gaps = e.gaps ?? e.order.map(() => 720 / n);
  if (e.gaps.length !== n || Math.abs(e.gaps.reduce((a, b) => a + b, 0) - 720) > 0.01) throw new Error(`fried-engine: gaps are ${n} numbers of degrees that make 720 together (got ${e.gaps})`);
  e.banks = e.banks ?? [e.order.slice().sort((a, b) => a - b)];
  if (e.banks.flat().length !== n || new Set(e.banks.flat()).size !== n) throw new Error("fried-engine: banks hold each cylinder once");
  if (e.fuel !== "petrol" && e.fuel !== "diesel") throw new Error(`fried-engine: fuel is petrol or diesel (got ${e.fuel})`);
  for (const [k, lo, hi] of /** @type {[string, number, number][]} */ ([["bore", 20, 400], ["stroke", 20, 500], ["squeeze", 5, 25], ["valves", 2, 5], ["opens", 10, 100], ["shuts", 10, 100], ["boost", 0, 4], ["idle", 100, 5000], ["limit", 500, 22000], ["cut", 0, Infinity], ["runner", 10, 200], ["wear", 0, 1], ["pops", 0, 1], ["crackle", 0, 1], ["lively", 0, 1], ["weight", 0, 1], ["air", 0, 1], ["teeth", 20, 400], ["exhaustLoud", 0, 10], ["intakeLoud", 0, 10], ["blockLoud", 0, 10], ["second", 0, 1]])) number(k, e[k], lo, hi);
  if (e.limit <= e.idle * 1.2) throw new Error("fried-engine: limit lies well above idle");
  for (const what of ["exhaust", "intake"]) {
    if (!Array.isArray(e[what]) || !e[what].length) throw new Error(`fried-engine: ${what} is a list of pieces of pipe, at least one`);
    for (const p of e[what]) { number(`the long of a piece of ${what}`, p.long, 0.02, 10); number(`the wide of a piece of ${what}`, p.wide, 5, 1000); }
  }
  if (e.rollLoud !== null) { if (!Array.isArray(e.rollLoud) || e.rollLoud.length !== 2) throw new Error("fried-engine: rollLoud is two numbers, where it rests and at the limit, or null"); for (const v of e.rollLoud) number("rollLoud", v, 0, 2); }
  if (e.afterfire) { const a = e.afterfire = { ...AFTERFIRE, ...e.afterfire }; for (const k of Object.keys(a)) { if (!Object.hasOwn(AFTERFIRE, k)) throw new Error(`fried-engine: afterfire has no number called ${k}: ${Object.keys(AFTERFIRE).join(", ")}`); number(`the ${k} of afterfire`, a[k], k === "cool" ? -50 : 0.01, 3000); } if (a.sure <= a.lights) throw new Error("fried-engine: afterfire is sure above where it lights"); }
  if (e.body) {
    const b = e.body = { ...BODY, ...e.body };
    for (const k of Object.keys(b)) if (!Object.hasOwn(BODY, k)) throw new Error(`fried-engine: a body has no number called ${k}: ${Object.keys(BODY).join(", ")}`);
    for (const [k, lo, hi] of /** @type {[string, number, number][]} */ ([["long", 0, 30], ["wide", 0, 10], ["boom", 0, 24], ["muffle", 0, 40], ["from", 50, 10000], ["rattle", 0, 1], ["exhaust", 0, 4], ["behind", 0, 30], ["engine", 0, 4]])) number(`the ${k} of a body`, b[k], lo, hi);
    for (const r of b.rings) { number("the hz of a ring", r.hz, 20, 10000); number("the loud of a ring", r.loud, -40, 24); }
  }
  for (const r of e.runners) number("a runner", r, 0.02, 3);
  if (e.inertia !== null) number("inertia", e.inertia, 0.001, 100);
  if (e.hang) { e.hang = { ...HANG, ...e.hang }; number("the much of hang", e.hang.much, 0, 1.2); number("the hold of hang", e.hang.hold, 0, 10); number("the close of hang", e.hang.close, 0, 10); }
  return e;
}

// ---- 1. inside one cylinder

const STEPS = 1440;                       // half a degree of the crank each
const GAS = 287, HEAT = 1.33, AIR = 1.013e5;

/**
 * One cylinder through two turns of the crank, at a steady speed: 0 is where it fires. The gas in it
 * is squeezed, burnt and let go, and what passes its valves goes by the pressure on either side.
 * `load` 0..1. Without `burns` it only turns. Gives, for each half degree, the gas going `out` and the
 * air going `into` it (as speeds of the gas in its runner, beside the speed of sound), how suddenly
 * the pressure rises (`hit`, from bar a millisecond, evened out as a thick wall does), and `hot` (the gas in the pipe, kelvin) and `torque` (Nm, one cylinder, before friction).
 */
function cylinder(e, revs, load, burns) {
  const area = Math.PI / 4 * (e.bore / 1000) ** 2, r = e.stroke / 2000, rod = 3.3 * r, swept = area * 2 * r, least = swept / (e.squeeze - 1);
  const step = 720 / STEPS, dt = step / (6 * revs), diesel = e.fuel === "diesel", two = e.valves < 4;
  const wayOut = (two ? 0.38 : 0.31) * e.bore / 1000, wayIn = (two ? 0.45 : 0.37) * e.bore / 1000, pair = two ? 1 : 2;
  // what stands before the intake: a petrol engine is throttled, a diesel never is
  const speed = clamp(revs / e.limit, 0, 1), wide = diesel ? 1 : (burns ? 0.38 : 0.3) + 0.6 * load ** 0.8 + (revs < e.idle ? 0.3 * (1 - revs / e.idle) : 0);
  const before = AIR * (Math.min(0.99 - 0.06 * speed * speed, wide) + e.boost * load * clamp((revs - e.idle) / (0.35 * (e.limit - e.idle)), 0, 1)), behind = AIR * (1.01 + 0.18 * load * speed + e.boost * load * 0.7);
  const outAt = 180 - e.opens, outLong = e.opens + 180 + 16, inAt = 348, inLong = 192 + e.shuts;
  const lift = (at, from, long, wideV) => { let x = at - from; x -= Math.floor(x / 720) * 720; if (x >= long) return 0; const l = 0.27 * wideV * Math.sin(Math.PI * x / long) ** 1.05; return pair * Math.min(Math.PI * wideV * l, 0.7 * Math.PI / 4 * wideV * wideV) * 0.68; };
  // how fast gas goes through a hole from high to low (it can't go faster than sound there)
  const through = (hole, high, low, t) => { const q = Math.max(low / high, 0.54), v = (2 * HEAT / (HEAT - 1)) * (q ** (2 / HEAT) - q ** ((HEAT + 1) / HEAT)); return hole * high * Math.sqrt(Math.max(0, v) / (GAS * t)); };
  const size = (deg) => { const a = deg * Math.PI / 180; return least + area * (r + rod - r * Math.cos(a) - Math.sqrt(rod * rod - (r * Math.sin(a)) ** 2)); };
  const cv = GAS / (HEAT - 1), cp = cv + GAS, piston = 4 * r * revs / 60;
  const out = new Float32Array(STEPS), into = new Float32Array(STEPS), hit = new Float32Array(STEPS);
  // the fire: when it starts, how long it takes. A diesel's first part goes off all at once: that is the knock
  const start = diesel ? -4 : -12 * load - 14 * speed, long = diesel ? 45 + 30 * load : 48 + 52 * (1 - load), flash = diesel ? 0.12 + 0.4 * (1 - load) : 0;
  const burnt = (d) => { const x = (d - start) / long, a = x <= 0 ? 0 : 1 - Math.exp(-5 * Math.min(1, x) ** 3); if (!flash) return a; const y = (d - start) / 7; return flash * (y <= 0 ? 0 : 1 - Math.exp(-5 * Math.min(1, y) ** 2.4)) + (1 - flash) * (x <= 0 ? 0 : 1 - Math.exp(-5 * Math.min(1, x) ** 1.9)); };
  const pipe = Math.PI / 4 * (e.runner / 1000) ** 2, mouth = Math.PI / 4 * (e.intake[0].wide / 1000) ** 2;
  let p = before, t = 330, m = p * size(-360) / (GAS * t), fire = 0, work = 0, hotSum = 0, massSum = 0, was = p;
  for (let turn = 0; turn < 3; turn++) {
    work = hotSum = massSum = 0;
    for (let i = 0; i < STEPS; i++) {
      // it starts as the intake closes, so each turn knows how much it has to burn
      const deg = -360 + ((i * step + 180 + e.shuts) % 720), d = deg >= 360 ? deg - 720 : deg, v0 = size(d), v1 = size(d + step), at = ((Math.round(d / step) % STEPS) + STEPS) % STEPS;
      if (i === 0) {
        const fresh = clamp(m - AIR * least / (GAS * 900), 0, 1);
        fire = burns ? fresh * (diesel ? 2.95e6 * 0.7 * (0.13 + 0.87 * load) / (1 + 0.35) : 2.99e6 * 0.92) : 0;
      }
      let heat = fire ? fire * (burnt(d + step) - burnt(d)) : 0;
      // the walls take their part
      heat -= 3.26 * (e.bore / 1000) ** -0.2 * (p / 1000) ** 0.8 * t ** -0.55 * (2.28 * piston + (fire && d > -20 && d < 130 ? 4 : 0) + 0.5) ** 0.8 * (2 * area + 4 * v0 / (e.bore / 1000)) * (t - 440) * dt;
      let energy = m * cv * t + heat - p * (v1 - v0);
      let gone = 0, come = 0;
      const a = lift(d, outAt, outLong, wayOut), b = lift(d, inAt, inLong, wayIn), even = (q) => Math.abs(p - q) * v1 / (HEAT * GAS * t);
      if (a > 0) { gone = p > behind ? Math.min(through(a, p, behind, t) * dt, even(behind)) : -Math.min(0.6 * through(a, behind, p, 700) * dt, even(behind)); energy -= gone * cp * (gone > 0 ? t : 700); m -= gone; }
      if (b > 0) { come = before > p ? Math.min(through(b, before, p, 320) * dt, even(before)) : -Math.min(through(b, p, before, t) * dt, even(before)); energy += come * cp * (come > 0 ? 320 : t); m += come; }
      m = Math.max(m, 1e-7); t = clamp(energy / (m * cv), 180, 3500); was = p; p = m * GAS * t / v1;
      work += (was + p) / 2 * (v1 - v0);
      if (gone > 0) { hotSum += gone * t; massSum += gone; }
      if (turn === 2) {
        out[at] = gone / dt * GAS * (gone > 0 ? t : 700) / AIR / pipe / 560; into[at] = come / dt * GAS * 320 / AIR / mouth / 345;
        const h = (p - was) / 1e5 / (dt * 1000); hit[at] = Math.sign(h) * Math.abs(h) ** 0.6;
      }
    }
  }
  return { out, into, hit, hot: massSum ? hotSum / massSum : 500, torque: work / (4 * Math.PI) };
}

/** What an engine gives at these revs and load, as its cylinders say, less what it loses inside: to hold beside the maker's figures. `{ torque (Nm), power (kW), hot (kelvin, in the exhaust) }`. */
export function enginePull(numbers, revs, load = 1) {
  const e = whole(numbers), c = cylinder(e, number("revs", revs, 50), number("load", load, 0, 1), true), litres = Math.PI / 4 * e.bore * e.bore * e.stroke * e.cylinders / 1e6, piston = 2 * e.stroke / 1000 * revs / 60;
  const lost = (0.55 + 0.05 * piston + 0.0025 * piston * piston + (e.fuel === "diesel" ? 0.5 : 0)) * 1e5 * litres / 1000 / (4 * Math.PI), torque = c.torque * e.cylinders - lost;
  return { torque, power: torque * revs * TAU / 60000, hot: c.hot };
}

// ---- 2. the pipes, and what is heard

const RATE = 22050, BLOCK = 512;
const soft = (hz) => 1 - Math.exp(-TAU * Math.min(hz, RATE * 0.45) / RATE);
const speedOf = (kelvin) => 20.05 * Math.sqrt(kelvin);       // of sound, in metres a second

// These go over a block of samples at a time, in place, and remember where they were.
/** Takes the top off. */
const low = (hz) => { const k = soft(hz); let y = 0; return (/** @type {Float32Array} */ a) => { for (let i = 0; i < a.length; i++) a[i] = y += (a[i] - y) * k; return a; }; };
/** Something that rings at one pitch when it's struck: a panel, the wall of a block. Adds what it rings to `into`. */
const ring = (hz, q, much) => {
  const w = TAU * Math.min(hz, RATE * 0.45) / RATE, s = Math.sin(w) / (2 * q), n = 1 + s, b1 = -2 * Math.cos(w) / n, b2 = (1 - s) / n, g = s / n;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (/** @type {Float32Array} */ a, /** @type {Float32Array} */ into) => { for (let i = 0; i < a.length; i++) { const x = a[i], y = g * (x - x2) - b1 * y1 - b2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; into[i] += y * much; } };
};

/**
 * A line of pipes: what the cylinders push in at one end, and what the open end lets out. Where a
 * pipe grows wider or narrower, part of the sound turns back. `ends`: how long the pipe from each
 * cylinder is, all `endWide`; `pieces` follow; `speeds`: of sound, in the ends and then in each piece.
 * `gate`: how much gets past the end of piece `gateAt` (a throttle). `push`: the louder it is the
 * sooner it arrives, as gas under pressure does, which makes a soft push a sharp one. `rub`: how much is
 * lost along the way, more where the gas rushes.
 */
function pipework(ends, endWide, pieces, speeds, { push = 0, back = 0.8, gate = 1, gateAt = -1, leak = 0, rub = 1.75 }) {
  const Y = ends.length, L = pieces.length, count = 2 * (Y + L), thin = endWide * endWide;
  // Every stretch of pipe is there twice, once each way: 0..Y from the cylinders, then the pieces, then both back.
  const late = new Float64Array(count), base = new Int32Array(count), mask = new Int32Array(count), k = new Float64Array(count), y = new Float64Array(count), keep = new Float64Array(count);
  let room = 0;
  for (let q = 0; q < count; q++) {
    const j = q % (Y + L), p = j < Y ? { long: ends[j], wide: endWide } : pieces[j - Y], wool = p.wool ?? 0, n = Math.max(1.01, p.long / speeds[j < Y ? 0 : j - Y + 1] * RATE);
    const size = 2 ** Math.ceil(Math.log2(n * 1.25 + 4));
    late[q] = n; base[q] = room; mask[q] = size - 1; room += size;
    k[q] = soft(wool ? 6500 * (1 - wool) ** 1.5 + 500 : 9000 / (0.4 + p.long)); keep[q] = j < Y ? 0.95 : Math.exp(-rub * p.long / Math.min(p.wide, 100)) * (1 - 0.45 * wool);
  }
  const B = new Float32Array(room), now = new Float64Array(count), wide = Float64Array.from(pieces, (p) => p.wide * p.wide);
  const mouth = soft(speeds[L] / (pieces[L - 1].wide / 1000) / 5), turns = 0.97 - 0.022 * rub, there = Y + L, all = wide[0] + Y * thin;
  let w = 0, round = 0, last = 0;
  /** Each end's push (a list of samples for each) goes in, and what's heard at the open end is added to `out`. */
  return (/** @type {Float32Array[]} */ pushes, /** @type {Float32Array} */ out) => {
    const size = out.length;
    for (let i = 0; i < size; i++, w++) {
      for (let q = 0; q < count; q++) {
        const o = base[q], m = mask[q];
        let n = late[q], a = n | 0, f = n - a, v = B[o + ((w - a) & m)] * (1 - f) + B[o + ((w - a - 1) & m)] * f;
        if (push && q >= Y && q < there) { let s = push * v; s = s > 0.2 ? 0.2 : s < -0.2 ? -0.2 : s; n *= 1 - s; a = n | 0; f = n - a; v = B[o + ((w - a) & m)] * (1 - f) + B[o + ((w - a - 1) & m)] * f; }
        now[q] = (y[q] += (v - y[q]) * k[q]) * keep[q];
      }
      // where the pipes of the cylinders meet
      let sum = now[there + Y] * wide[0];
      for (let j = 0; j < Y; j++) sum += now[j] * thin;
      const here = 2 * sum / all;
      for (let j = 0; j < Y; j++) { B[base[there + j] + (w & mask[there + j])] = here - now[j]; B[base[j] + (w & mask[j])] = pushes[j][i] + now[there + j] * back; }
      B[base[Y] + (w & mask[Y])] = here - now[there + Y];
      // from piece to piece
      for (let j = 0; j < L - 1; j++) {
        const r = (wide[j] - wide[j + 1]) / (wide[j] + wide[j + 1]), g = j === gateAt ? gate : 1, go = now[Y + j], come = now[there + Y + j + 1];
        B[base[there + Y + j] + (w & mask[there + Y + j])] = r * go * g + (1 - g) * go + (1 - r) * come * g;
        B[base[Y + j + 1] + (w & mask[Y + j + 1])] = (1 + r) * go * g - r * come;
      }
      // at the open end most of it turns round, upside down; what is heard is how fast the rest changes
      const e = now[there - 1]; round += (e - round) * mouth;
      B[base[count - 1] + (w & mask[count - 1])] = -turns * round;
      const flow = e + turns * round;
      out[i] += (flow - last) * 30 + now[Y] * leak; last = flow;
    }
  };
}

/**
 * The edge of each bang, so that it is still a bang on a small loudspeaker: that plays nothing under some 400 Hz, and an ear makes up the low
 * note from what stands above it. A loop, once round to fill the filters. Its loudness goes to 1 by `g`.
 */
function grit(a, g, much) {
  const size = a.length, out = new Float32Array(size), k = 1 - Math.exp(-TAU * 420 / RATE), top = 1 - Math.exp(-TAU * 1500 / RATE); let p = 0, q = 0, y = 0;
  for (let i = -Math.min(size, 3000); i < size; i++) { const v = a[(i + size) % size] * g, x = Math.tanh(1.6 * (v + 0.35 * Math.abs(v))); p += (x - p) * k; const z = x - p; q += (z - q) * k; y += (z - q - y) * top; if (i >= 0) out[i] = v + much * y; }
  a.set(out);
}
/** A push let go slowly: the same gas, spread over some 20 degrees. */
function blunt(a) { const out = new Float32Array(STEPS), w = 40; let sum = 0; for (let i = -w; i < w; i++) sum += a[(i + STEPS) % STEPS]; for (let i = 0; i < STEPS; i++) { out[i] = sum / (2 * w); sum += a[(i + w) % STEPS] - a[(i - w + STEPS) % STEPS]; } return out; }

/**
 * What stands round it, laid over a loop that runs on into itself: the ground at once, the underside of the car, then what comes
 * back from everywhere, duller each time, gone in a tenth of a second. `once`: over a sound that only comes once.
 */
function around(a, much, once = false) {
  const size = a.length, out = new Float32Array(size), first = [[29, 0.5], [67, -0.22], [113, 0.2], [191, 0.16], [307, -0.13], [461, 0.1]], ways = [251, 389, 547, 709], keep = ways.map((w) => 10 ** (-w / RATE / 0.075)), B = ways.map((w) => new Float32Array(w)), y = [0, 0, 0, 0];
  let l = 0;
  for (let i = once ? 0 : -Math.min(size, 4400); i < size; i++) {
    const at = (i + size) % size; let v = a[at], near = 0;
    for (const [d, g] of first) near += once && i < d ? 0 : a[(at - d + size) % size] * g;
    l += (v + near - l) * 0.45;
    const s = B.map((b, k) => { const x = b[((i % ways[k]) + ways[k]) % ways[k]]; return (y[k] += (x - y[k]) * 0.5) * keep[k]; }), half = (s[0] + s[1] + s[2] + s[3]) / 2;
    for (let k = 0; k < 4; k++) B[k][((i % ways[k]) + ways[k]) % ways[k]] = l * 0.5 + s[k] - half;
    if (i >= 0) out[at] = v + much * (near + 0.6 * (s[0] - s[1] + s[2] - s[3]));
  }
  return out;
}

/** How far the turning of the crank runs ahead of and behind itself between two firings: a slow engine slows as it squeezes. */
const swing = (e, revs) => Math.min(0.3, (0.22 * e.idle / revs) ** 2 * 8 / e.cylinders ** 0.7);

/**
 * One loop, as work in small pieces: a whole number of rounds (two turns of the crank) at these revs.
 * `load` 0 is off the petrol, 1 flat out. `burns` false: it only turns.
 */
function* loopWork(e, revs, load, burns, seed) {
  const n = e.cylinders, round = RATE * 120 / revs, rounds = Math.max(6, Math.round(1.1 * RATE / round)), size = Math.round(round * rounds), rnd = dice(seed);
  const speed = clamp(revs / e.limit, 0, 1), sick = burns ? clamp((e.idle * 0.95 - revs) / (e.idle * 0.6), 0, 1) : 0, diesel = e.fuel === "diesel";
  const dead = cylinder(e, revs, load, false);
  yield;
  const live = burns ? cylinder(e, revs, load, true) : dead;
  yield;
  // Each cylinder is worn its own way, and no two bangs of it are alike: the slower and the lighter, the less.
  const own = Array.from({ length: n }, () => 1 + (rnd() - 0.5) * (0.1 + 0.7 * e.wear) * (1 - 0.4 * load)), skew = Array.from({ length: n }, () => (rnd() - 0.5) * (0.004 + 0.016 * e.wear));
  const uneven = (diesel ? 0.03 : 0.05 + 0.13 * (1 - load) * (1 - speed)) * (0.6 + e.wear) + sick * 0.35, miss = sick * 0.22 + (load < 0.2 && burns ? e.wear * 0.02 : 0);
  const starts = [], force = new Float32Array(rounds * n), late = new Float32Array(rounds * n), pop = new Float32Array(rounds * n);
  for (let c = 0, at = 0; c < n; c++) { starts[e.order[c] - 1] = at / 720; at += e.gaps[c]; }
  for (let k = 0; k < force.length; k++) {
    force[k] = burns ? (rnd() < miss ? 0 : own[k % n] * (1 + (rnd() + rnd() - 1) * 2 * uneven)) : 0; late[k] = skew[k % n] + (rnd() - 0.5) * (0.002 + sick * 0.02);
    pop[k] = e.pops && load < 0.5 && (burns || revs >= e.cut) && revs > e.idle * 1.5 && rnd() < e.pops * 0.16 * Math.sin(Math.PI * Math.min(1, revs / e.limit * 1.15)) ? 0.12 + 0.35 * rnd() : 0;
  }
  const noise = new Float32Array(size); for (let i = 0; i < size; i++) noise[i] = rnd() * 2 - 1;
  // Livelier: no fire goes like the one before. Some burn slow and let go softly, some early and sharp, and the gas swirls each time in its own way.
  const odd = e.lively, heavy = e.weight, spread = odd * (diesel ? 0.12 : 0.3 - 0.17 * load - 0.08 * speed), soft = new Float32Array(rounds * n), swirl = new Float32Array(rounds * n).fill(1), dull = odd ? blunt(live.out) : live.out;
  if (odd) for (let k = 0; k < force.length; k++) {
    const g = rnd() + rnd() + rnd() - 1.5;
    if (force[k]) force[k] = Math.max(0.05, force[k] * (1 + 2 * spread * g)); late[k] += odd * 0.006 * (rnd() + rnd() - 1) * (1 - 0.4 * load); soft[k] = odd * rnd() * (1 - 0.3 * load); swirl[k] = 1 + odd * 2.5 * rnd() ** 2;
  }
  // How hot, and so how fast sound is: at the valve, and cooler with every metre; a trickle at idle cools more
  const hot = burns ? live.hot : 420, stream = clamp((0.25 + 0.75 * load) * (0.35 + 0.65 * speed) * 1.4, 0, 1), fast = [speedOf(hot * (0.72 + 0.23 * stream))];
  let far = 0, way = Math.max(...e.runners.slice(0, n)) / fast[0];
  for (const p of e.exhaust) { const v = speedOf(330 + (hot * 0.95 - 330) * Math.exp(-(far + p.long / 2) * (0.42 - 0.27 * stream))); fast.push(v); far += p.long; way += p.long / v; }
  const ways = e.banks.map((bank, b) => ({ bank: bank.map((c) => c - 1), side: b ? e.second : 1, run: pipework(bank.map((c, j) => e.runners[(e.banks.length > 1 ? j : c - 1) % e.runners.length]), e.runner, e.exhaust.map((p) => (b ? { ...p, long: p.long * 1.12 } : p)), fast, { push: 0.35, back: 0.75 - 0.1 * stream, leak: 0.01 + 0.03 * e.wear, rub: 5 + 2 * stream }) }));
  // (All cylinders draw through pipes alike, so one as wide as all of them does for them.)
  const gate = diesel ? 0.9 : Math.min(1, 0.04 + 0.96 * load), draw = pipework([0.06], e.intake[0].wide * Math.sqrt(n), e.intake.map((p, k) => (k ? p : { ...p, wide: p.wide * Math.sqrt(n) })), Array(e.intake.length + 1).fill(345), { back: 0.75, gate, gateAt: Math.min(1, e.intake.length - 2) });
  // How long the bang takes to the open end: the loop begins that much later, so loops of all speeds keep step
  const shift = Math.round(way * RATE) % size, small = (0.6 / (Math.PI / 4 * e.bore * e.bore * e.stroke / 1e6)) ** (1 / 3);
  const turbine = e.turbo ? [low(1100), low(1100)] : [], box = low(3000 - 2650 * heavy), hood = heavy ? low(500 / heavy) : null, growl = 0.22 * (1 + 2.2 * heavy), deep = heavy ? e.banks.map(() => low((520 + 350 * speed + 500 * load) / heavy)) : [], dim = low(4200), breezeLow = low(1600), gusts = low(700), rush = low(900), fanTop = low(900), fanLow = low(220);
  const walls = [ring(820 * small, 4, 0.02), ring(1450 * small, 5, 0.02), ring(2250 * small, 5, 0.012), ring(3300 * small, 4, 0.006), ring(180, 1, 0.003)], tapped = (0.003 + 0.007 * speed) * (0.35 + 1.3 * e.wear), ticks = [ring(2600, 3, tapped), ring(4100, 4, tapped)];
  const whole = (order) => Math.max(1, Math.round(order * 2 * rounds)) / rounds, blades = e.fan ? whole(e.fan.blades * e.fan.ratio) : 0, blow = e.fan ? e.fan.loud * 0.16 * speed ** 1.6 : 0, teeth = e.whine.map((w) => [whole(w.order), w.loud * 0.05 * (0.4 + 0.6 * load) * speed ** 0.5]);
  const bend = swing(e, revs) * (sick ? 1.3 : 1) / (TAU * n), shuts = [(180 + 16 + 180) / 720, (540 + e.shuts) / 720 % 1], short = 0.02 * (0.3 + speed), rough = (0.04 + 0.08 * e.wear + 0.12 * load) * (1 - 0.75 * heavy), gas = 0.015 + 0.12 * speed ** 2, stir = 0.04 * gate;
  const out = new Float32Array(size), sits = seated(e.body), bangs = heavy || sits ? new Float32Array(size) : null, lead = Math.min(size * 3, 6656), zero = () => new Float32Array(BLOCK), pushes = Array.from({ length: n }, zero);
  // (Its own last part first, to fill the pipes, so the end runs on into the beginning without a seam.)
  for (let j = -lead; j < size; j += BLOCK) {
    const turn = new Float64Array(BLOCK), grain = zero(), rushes = zero(), hits = zero(), suck = zero(), taps = zero(), block = zero(), sound = zero();
    for (let i = 0; i < BLOCK; i++) { const at = (j + i + shift + size * 4) % size, even = at / size * rounds; rushes[i] = grain[i] = noise[at]; turn[i] = even - bend * Math.sin(TAU * n * even); }
    rush(rushes);
    for (let c = 0; c < n; c++) {
      const push = pushes[c], from = rounds + 1 - starts[c], mine = own[c];
      for (let i = 0; i < BLOCK; i++) {
        const u = turn[i] + from, k = ((u | 0) % rounds) * n + c;
        let p = u + late[k]; p -= p | 0;
        const x = p * STEPS, a = x | 0, f = x - a, z = a + 1 === STEPS ? 0 : a + 1, g = force[k], b = 1 - g, hiss = grain[i];
        push[i] = ((dead.out[a] * b + live.out[a] * g) * (1 - f) + (dead.out[z] * b + live.out[z] * g) * f) * (1 + rushes[i] * rough * swirl[k]);
        if (soft[k]) push[i] += (dull[a] - live.out[a]) * g * soft[k];
        if (pop[k] && p > 0.3 && p < 0.33) push[i] += pop[k] * (1 + hiss) * Math.sin((p - 0.3) / 0.03 * Math.PI);
        suck[i] += live.into[a] * (1 - f) + live.into[z] * f;
        hits[i] += (dead.hit[a] * b + live.hit[a] * g) * (1 - f) + (dead.hit[z] * b + live.hit[z] * g) * f;
        const s = p - shuts[0], t = p - shuts[1]; if ((s >= 0 && s < short) || (t >= 0 && t < short)) taps[i] += hiss * mine;
      }
    }
    const breeze = breezeLow(Float32Array.from(grain));
    for (const w of ways) {
      const much = zero(), one = zero();
      for (const c of w.bank) { const q = pushes[c]; for (let i = 0; i < BLOCK; i++) much[i] += Math.abs(q[i]); }
      w.run(w.bank.map((c) => pushes[c]), one);
      for (const f of turbine) f(one);
      if (heavy) deep[ways.indexOf(w)](one);
      // the gas rushes past the end of the pipe, in gusts
      if (w === ways[0]) gusts(much);
      for (let i = 0; i < BLOCK; i++) sound[i] += (one[i] + breeze[i] * much[i] * gas) * w.side;
    }
    const drawn = zero();
    for (let i = 0; i < BLOCK; i++) suck[i] *= 1 + breeze[i] * 0.35;
    draw([suck], drawn);
    for (let i = 0; i < BLOCK; i++) drawn[i] = drawn[i] * growl + breeze[i] * Math.abs(suck[i]) * stir;
    box(drawn); hood?.(drawn);
    for (const r of walls) r(hits, block);
    for (const r of ticks) r(taps, block);
    if (blow) { const a = fanTop(Float32Array.from(grain)), b = fanLow(Float32Array.from(grain)); for (let i = 0; i < BLOCK; i++) { const s = Math.sin(TAU * ((j + i + shift + size * 4) % size) / size * rounds * blades); block[i] += blow * ((a[i] - b[i]) * 3 * (1 + 0.5 * s) + 0.12 * s); } }
    for (const [order, loud] of teeth) for (let i = 0; i < BLOCK; i++) block[i] += loud * Math.sin(TAU * order * ((j + i + shift + size * 4) % size) / size * rounds);
    if (bangs) { for (let i = Math.max(0, -j); i < BLOCK && j + i < size; i++) bangs[j + i] = sound[i] * e.exhaustLoud; sound.fill(0); }
    for (let i = 0; i < BLOCK; i++) sound[i] = sound[i] * e.exhaustLoud + drawn[i] * e.intakeLoud + block[i] * e.blockLoud;
    dim(sound);
    for (let i = Math.max(0, -j); i < BLOCK && j + i < size; i++) out[j + i] = sound[i];
    yield;
  }
  // The peak of a bang stands out over what rings after it, as loud gas steepens on its way
  if (heavy) { let p = 0, q = 0; for (const v of bangs) p += v * v; const k = Math.sqrt(p / size) || 1; for (let i = 0; i < size; i++) { const v = bangs[i] / k; bangs[i] = v * Math.abs(v) ** (0.35 * heavy); q += bangs[i] ** 2; } const g = k / (Math.sqrt(q / size) || 1); grit(bangs, g / k, 2.6 * heavy * (1 - 0.55 * speed)); for (let i = 0; i < size; i++) bangs[i] *= k; }
  // For whoever sits in it: the engine from close by, the exhaust from behind, later and less of it
  let inner = null;
  if (sits) { const { exhaust, behind, engine } = e.body, late = Math.round(behind / 343 * RATE) % size; inner = new Float32Array(size); for (let i = 0; i < size; i++) inner[i] = out[i] * engine + bangs[(i - late + size) % size] * exhaust; }
  if (bangs) for (let i = 0; i < size; i++) out[i] += bangs[i];
  const done = finish(e.air ? around(out, e.air) : out, revs, rounds);
  return inner ? { ...done, inner: finish(inner, revs, rounds) } : done;
}

/**
 * One bang of petrol that burns in the pipe, by itself. It goes off in a few thousandths of a second, somewhere in the hot part, and the push steepens
 * on its way out: that is the crack. The rest of the pipes answer it, and the gas it drives out hisses after it. `much` 0..1: how much burns. A little is a snap,
 * a lot is a boom with a crack on top. As work in small pieces.
 */
function* popWork(e, seed, much) {
  const rnd = dice(seed), size = Math.round(RATE * 0.42), out = new Float32Array(size), fast = [speedOf(760), ...e.exhaust.map((_, k) => speedOf(k ? 520 : 680))];
  const run = pipework([0.12, 0.3], e.runner, e.exhaust.map((p) => ({ ...p, wool: (p.wool ?? 0) * 0.5 })), fast, { push: 0.6, back: 0.55, leak: 0.03, rub: 4 }), long = RATE * (0.0007 + 0.0016 * much + 0.0006 * rnd()), again = Math.round(RATE * (0.004 + 0.012 * rnd()));
  const top = low(5200 - 2200 * much), under = ring(95 + 50 * rnd(), 1.4, 1), chest = ring(420 + 260 * rnd(), 1.1, 1), snap = ring(1000 + 700 * rnd(), 0.7, 1.6), jet = low(1500 + 1500 * rnd()), jetLow = low(350), nothing = new Float32Array(BLOCK);
  const bang = (/** @type {number} */ x, /** @type {number} */ l) => (x < 0 || x > 8 * l ? 0 : x < 2 ? x / 2 : 1.35 * Math.exp(-(x - 2) / l) - 0.35 * Math.exp(-(x - 2) / (3 * l)));
  for (let j = 0; j < size; j += BLOCK) {
    const push = new Float32Array(BLOCK), one = new Float32Array(BLOCK), thump = new Float32Array(BLOCK), hiss = new Float32Array(BLOCK);
    for (let i = 0; i < BLOCK; i++) { const t = j + i; push[i] = bang(t, long) + 0.4 * much * bang(t - again, long * 1.4); hiss[i] = rnd() * 2 - 1; }
    run([push, nothing], one); top(one); under(push, thump); for (let i = 0; i < BLOCK; i++) thump[i] *= 0.2 + 0.8 * much; chest(push, thump); snap(push, thump);
    const wash = jet(hiss), deep = jetLow(Float32Array.from(wash));
    for (let i = 0; i < BLOCK && j + i < size; i++) { const t = (j + i) / RATE; out[j + i] = one[i] + 2.4 * thump[i] + 0.5 * (wash[i] - deep[i]) * Math.min(1, t / 0.002) * Math.exp(-t / (0.008 + 0.022 * much)); }
    yield;
  }
  const wide = e.air ? around(out, e.air, true) : out;
  let sum = 0, mean = 0; for (const v of wide) mean += v / size;
  for (let i = 0; i < size; i++) wide[i] = (wide[i] - mean) * Math.min(1, i / 8) * Math.min(1, (size - i) / (0.25 * size));
  for (let i = 0; i < 1100; i++) sum += wide[i] ** 2;
  const g = 0.34 / (Math.sqrt(sum / 1100) || 1);
  for (let i = 0; i < size; i++) { const v = wide[i] * g, a = Math.abs(v); wide[i] = a < 0.7 ? v : Math.sign(v) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); }
  return { samples: wide, rate: RATE, freq: 0, loud: 0, power: 0, turn: new Float32Array(128), revs: 0 };
}

/** The starter: a small quick motor whose cog drags the big wheel round, slower as a cylinder is squeezed. */
function* starterWork(e, revs, seed) {
  const round = RATE * 120 / revs, rounds = 3, size = Math.round(round * rounds), rnd = dice(seed), total = e.teeth * 2 * rounds, grit = Array.from({ length: total }, () => 0.8 + rnd() * 0.4);
  const strike = ring(1250, 3, 0.5), clash = ring(2700, 4, 0.3), dull = low(3400), out = new Float32Array(size), m = e.cylinders, bend = swing(e, revs) / (TAU * m);
  for (let j = -4096; j < size; j += BLOCK) {
    const cog = new Float32Array(BLOCK), rasp = new Float32Array(BLOCK), sound = new Float32Array(BLOCK), bite = new Float32Array(BLOCK);
    for (let i = 0; i < BLOCK; i++) {
      const even = ((j + i + size) % size) / size * rounds, t = even - bend * Math.sin(TAU * m * even), tooth = (t * e.teeth * 2 + total) % total, k = tooth | 0, p = tooth - k, c = (p < 0.5 ? 1 - 4 * p : -3 + 4 * p) * grit[k];
      bite[i] = 1 - 0.35 * Math.cos(TAU * m * t); sound[i] = c * 0.55 + (2 * ((tooth * 1.5) % 1) - 1) * 0.2; cog[i] = c + (rnd() - 0.5) * 0.4; rasp[i] = c * (0.5 + rnd());
    }
    strike(cog, sound); clash(rasp, sound); dull(sound);
    for (let i = Math.max(0, -j); i < BLOCK && j + i < size; i++) out[j + i] = sound[i] * bite[i];
    yield;
  }
  return finish(out, revs, rounds);
}

/** To one loudness, as an ear hears it: what is under 80 Hz counts for less. Keeps how loud it was, and one round of it as it is on the whole. */
function finish(out, revs, rounds) {
  const size = out.length, k = 1 - Math.exp(-TAU * 42 / RATE), h = 1 - Math.exp(-TAU * 90 / RATE);
  let slow = 0, slower = 0, bass = 0, sum = 0, mean = 0;
  for (let i = 0; i < size; i++) mean += out[i] / size;
  // (twice round: the first time only fills the filters)
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < size; i++) {
    const raw = out[i] - mean;
    slow += (raw - slow) * k; const v = raw - slow; slower += (v - slower) * k; const w = v - slower; bass += (w - bass) * h; if (lap) { sum += (w - bass * 0.7) ** 2; out[i] = w; }
  }
  const loud = Math.sqrt(sum / size), g = loud > 0 ? 0.17 / loud : 0, turn = new Float32Array(128);
  let power = 0;
  for (let i = 0; i < size; i++) { const v = out[i] * g, a = Math.abs(v); out[i] = a < 0.5 ? v : Math.sign(v) * (0.5 + 0.45 * Math.tanh((a - 0.5) / 0.45)); power += out[i] ** 2; }
  for (let q = 0; q < 128; q++) { let s = 0, c = 0; for (let r = 0; r < rounds; r++) for (let i = Math.floor((r + q / 128) / rounds * size), z = Math.floor((r + (q + 1) / 128) / rounds * size); i < z; i++) { s += out[i]; c++; } turn[q] = s / Math.max(1, c); }
  return { samples: out, rate: RATE, rounds, freq: rounds * RATE / size, loud, power: power / size, turn, revs };
}

// ---- what it sits in

/** Where the air in a body booms, in Hz, the lowest first. */
const booms = (b) => [...(b.long > 0 ? [1, 2, 3].map((k) => (k * 343) / (2 * b.long)) : []), ...(b.wide > 0 ? [343 / (2 * b.wide)] : [])].sort((x, y) => x - y);
/** A body as filters for the shell of a voice, four at most and its rings. (Under 45 Hz a loop has nothing left. Q 4: a bare shell rings for longer, seats and people take that out.) */
const shellOf = (b) => [...booms(b).filter((hz) => hz > 45).slice(0, 3).map((cut, k) => ({ filter: "peak", cut, q: 4, gain: b.boom * (1 - 0.15 * k) })), ...b.rings.map((r) => ({ filter: "peak", cut: r.hz, q: r.q ?? 2, gain: r.loud })), ...(b.muffle > 0 ? [{ filter: "shelf", cut: b.from, gain: -b.muffle }] : [])].filter((f) => f.gain);
/** The same worked out, as a browser does it, to know how loud a loop comes through. */
function through(filters, a) {
  const out = Float32Array.from(a);
  for (const f of filters) {
    const w = TAU * f.cut / RATE, A = 10 ** (f.gain / 40), c = Math.cos(w), s = Math.sin(w), shelf = f.filter === "shelf", al = shelf ? s / 2 * Math.SQRT2 : s / (2 * (f.q ?? 1)), r = 2 * Math.sqrt(A) * al;
    const [b0, b1, b2, a0, a1, a2] = shelf ? [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r] : [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i++) { const x = out[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
  }
  return out;
}
/** How loud to an ear: the lows count for less. */
function heardOf(a, hz) { const h = 1 - Math.exp(-TAU * hz / RATE); let bass = 0, sum = 0; for (let i = 0; i < a.length; i++) { bass += (a[i] - bass) * h; if (i > 2000) sum += (a[i] - bass * 0.7) ** 2; } return Math.sqrt(sum / a.length); }
/** Panels that buzz: each bang throws them against what they hang on, and no two times alike. */
function* rattleWork(e, revs, seed) {
  const round = RATE * 120 / revs, rounds = Math.max(6, Math.round(1.1 * RATE / round)), size = Math.round(round * rounds), rnd = dice(seed), n = e.cylinders, out = new Float32Array(size);
  const knocks = Array.from({ length: rounds * n }, (_, k) => [(k + 0.5 * rnd()) / n, rnd() ** 2]), panels = [ring(310, 7, 0.4), ring(690, 9, 0.35), ring(1240, 8, 0.3), ring(2100, 6, 0.15)], top = low(4500);
  for (let j = -4096; j < size; j += BLOCK) {
    const hit = new Float32Array(BLOCK), sound = new Float32Array(BLOCK);
    for (let i = 0; i < BLOCK; i++) { const u = ((j + i + size) % size) / size * rounds; for (let k = Math.max(0, Math.floor(u * n) - 1); k <= u * n && k < knocks.length; k++) { const d = (u - knocks[k][0]) * round; if (d >= 0 && d < 90) hit[i] += knocks[k][1] * (rnd() * 2 - 1) * (1 - d / 90); } }
    for (const p of panels) p(hit, sound);
    top(sound);
    for (let i = Math.max(0, -j); i < BLOCK && j + i < size; i++) out[j + i] = sound[i];
    yield;
  }
  return finish(out, revs, rounds);
}

const all = (work) => { let s = work.next(); while (!s.done) s = work.next(); return s.value; };

/** One loop of an engine, all at once: `{ samples, rate, freq, loud }`. `load` 0..1; `burning` false: it only turns. For a test, a drawing or a worker of your own. */
export function renderEngine(numbers, { revs, load = 1, burning = true, seed = 7 }) {
  const e = whole(numbers); number("revs", revs, 50, 30000); number("load", load, 0, 1);
  const { turn: _, revs: __, rounds: ___, inner: ____, ...loop } = all(loopWork(e, revs, load, burning && !(load === 0 && revs >= e.cut), seed));
  return loop;
}

// ---- 3. all speeds, and going from one to the next

const between = (list, revs) => {                           // the two loops these revs lie between, and how far along
  let i = 0;
  while (i < list.length - 2 && revs > list[i + 1].revs) i++;
  const a = list[i], b = list[Math.min(i + 1, list.length - 1)];
  return { a, b, k: a === b ? 0 : clamp(Math.log(Math.max(revs, 1) / a.revs) / Math.log(b.revs / a.revs), 0, 1) };
};

/**
 * An engine that can be heard at any speed. Making it costs nothing yet: call `work()` every frame
 * until it answers 1 (some two dozen loops of a second each), or let `soundEngine` do so.
 * - `numbers`: what differs from `ENGINE`; or one of `ENGINES`, or a spread of it.
 * - `seed`: another one, another specimen of the same engine.
 * - `steps`: how far apart its loops are (1.36: each is a third faster than the last). Closer costs more, and bends less.
 */
export function createEngine(numbers = {}, { seed = 7, steps = 1.36 } = {}) {
  const e = whole(numbers), { idle, limit, cut } = e;
  number("steps", steps, 1.05, 3);
  // Two below where it rests (it dies there), then evenly up to a little over the limit.
  const top = limit * 1.02, many = Math.max(2, Math.round(Math.log(top / idle) / Math.log(steps))), speeds = [0.42 * idle, 0.7 * idle];
  for (let i = 0; i <= many; i++) speeds.push(idle * (top / idle) ** (i / many));
  /** @type {any[]} */ const plan = [];
  const add = (kind, revs, work) => { const l = { name: kind + Math.round(revs), revs, work, done: null, beside: null, twin: null, at: plan.length }; plan.push(l); return l; };
  let count = seed;
  const loop = (kind, revs, load, burns) => add(kind, revs, loopWork(e, revs, load, burns, ++count * 31));
  const pull = speeds.slice(1).map((r) => loop("pull", r, 1, true)), roll = speeds.map((r) => loop("roll", r, 0, r < cut));
  roll.forEach((l, i) => { l.beside = pull[Math.max(0, i - 1)]; });      // (what pulls at the same revs)
  // What only turns: at the speed of the starter, where it rests, and above that what rolls with nothing burnt anyway.
  const spare = roll.filter((l) => l.revs >= cut), dead = [0.3 * idle, idle].concat(spare.length ? [] : [2.7 * idle, top]).filter((r) => !spare.length || r < spare[0].revs).map((r) => loop("dead", r, 0, false)).concat(spare);
  const starter = add("starter", 0.3 * idle, starterWork(e, 0.3 * idle, seed));
  const body = e.body, spots = body ? booms(body).map((hz) => hz * 120 / e.cylinders).filter((r) => r > idle && r < top) : [];      // (the revs at which its bangs meet a boom)
  // Inside, each of them has another, made in the same go
  const inner = seated(body) ? [...new Set([...pull, ...roll, ...dead])].map((l) => { const t = add("in" + l.name.replace(/\d+$/, ""), l.revs, null); l.twin = t; t.beside = l.beside; return t; }) : [];
  if (inner.length) for (const t of inner) t.beside = t.beside?.twin ?? null;
  const rattle = body && body.rattle > 0 && spots.length ? add("rattle", spots[spots.length >> 1], rattleWork(e, spots[spots.length >> 1], seed)) : null;
  const bangs = Array.from({ length: e.crackle && e.fuel === "petrol" ? 5 : 0 }, (_, k) => add("pop", k + 1, popWork(e, seed * 7 + k, [0, 0.15, 0.3, 0.75, 1][k]))), n = plan.length;
  /** @type {any} */ let shell = null;
  let next = 0, most = 0, wet = 0, there = 0, off = 9, last = 9;
  const after = { ...AFTERFIRE, ...e.afterfire }, pipe = { heat: after.cool, fuel: 0, why: /** @type {string} */ ("rest") };
  const luck = dice(seed + 5), few = /** @type {{ name: string, vol: number, pitch: number, wait: number }[]} */ ([]);
  const alike = new Float32Array(n * n), w = new Float32Array(n);

  // How much two loops go along with each other: what's alike adds up, what isn't only by power.
  function compare() {
    for (const l of plan) if (l !== starter && l !== rattle && !bangs.includes(l) && !inner.includes(l)) most = Math.max(most, l.done.loud);
    if (body) {
      // (As loud through it as without, all in all: on a small loudspeaker, that has no lows, and on a big one.)
      const filters = shellOf(body), some = [pull[1], pull[pull.length >> 1], pull[pull.length - 2], roll[roll.length >> 1]].map((l) => (l.twin ?? l).done.samples.subarray(0, 14000));
      let sum = 0;
      for (const a of some) { const b = through(filters, a); for (const hz of [90, 300]) sum += Math.log(heardOf(a, hz) / heardOf(b, hz)); }
      shell = { vol: Math.exp(sum / (2 * some.length)), filters };
    }
    for (const a of plan) for (const b of plan) { let s = 0; for (let q = 0; q < 128; q++) s += a.done.turn[q] * b.done.turn[q]; alike[a.at * n + b.at] = a === b ? a.done.power : s / 128; }
  }
  /** How loud a loop is to be heard, as a logarithm: a real one's loudness brought nearer together, and off the petrol what `rollLoud` says. */
  function heardAt(l, even) {
    const own = (/** @type {any} */ q) => even * Math.log(Math.max(1e-6, q.done.loud / most));
    if (!e.rollLoud || !l.beside) return own(l);
    const [slow, quick] = e.rollLoud, k = clamp((l.revs - idle) / (limit - idle), 0, 1);
    return own(l.beside) + Math.log(Math.max(1e-3, slow + (quick - slow) * k));
  }
  function weigh({ revs, load = 0, burning = true, starter: turning = false, body: inside = 0 }) {
    if (next < n) throw new Error("fried-engine: it isn't ready yet: call work() until it answers 1");
    w.fill(0);
    const on = burning ? clamp(load, 0, 1) : 0, in1 = inner.length ? Math.sqrt(clamp(inside, 0, 1)) : 0, out1 = inner.length ? Math.sqrt(1 - clamp(inside, 0, 1)) : 1;
    const lay = (l, v) => { if (out1) w[l.at] += v * out1; if (in1) w[l.twin.at] += v * in1; }, put = (list, much) => { if (much <= 0) return; const { a, b, k } = between(list, revs); lay(a, Math.cos(k * Math.PI / 2) * much); if (a !== b) lay(b, Math.sin(k * Math.PI / 2) * much); };
    if (burning) { put(pull, Math.sqrt(on)); put(roll, Math.sqrt(1 - on)); } else put(dead, 1);
    if (turning) w[starter.at] = 0.9;
    // Always equally loud, however much they are alike
    let sum = 0, one = 0;
    for (let i = 0; i < n; i++) if (w[i]) { for (let j = 0; j < n; j++) if (w[j]) sum += w[i] * w[j] * alike[i * n + j]; one += w[i] * w[i] * alike[i * n + i]; }
    const g = Math.min(1.6, Math.sqrt(one / Math.max(1e-9, sum)));
    for (let i = 0; i < n; i++) w[i] *= g;
    // Its panels buzz where the bangs come as often as the cabin booms, and a little to either side
    if (rattle && inside > 0) { let near = 0; for (const r of spots) near = Math.max(near, 1 / (1 + ((revs / r - 1) / 0.03) ** 2)); if (near > 0.1) w[rattle.at] = body.rattle * Math.min(1, inside) * near * (0.5 + 0.5 * on); }
    return w;
  }

  const engine = {
    /** All its numbers, the ones you left out too. */
    get numbers() { return { ...e }; },
    get ready() { return next >= n; },
    /** How far it is made, 0..1. */
    get progress() { return next / n; },
    /** The speeds its loops are made at. */
    get speeds() { return speeds.slice(); },
    /** Works on its loops for about `ms` milliseconds; Infinity makes all of it at once. Answers how far it is, 0..1. */
    work(ms = 4) {
      const from = performance.now();
      while (next < n) {
        const l = plan[next]; if (l.done) { if (++next === n) compare(); continue; }
        const s = l.work.next();
        if (s.done) { l.done = s.value; l.work = null; if (l.twin) l.twin.done = s.value.inner; if (++next === n) compare(); }
        if (performance.now() - from >= ms) break;
      }
      return next / n;
    },
    /** Its loops as the parts of a voice of `fried-sound`: `sound.voice(engine.voice())`. The voice's `freq` is revs / 120. */
    voice() {
      if (next < n) throw new Error("fried-engine: it isn't ready yet: call work() until it answers 1");
      /** @type {Record<string, any>} */ const parts = {};
      for (const l of plan) parts[l.name] = { wave: { samples: l.done.samples, rate: l.done.rate, freq: l.done.freq }, vol: 0 };
      for (const l of bangs) parts[l.name] = { wave: { samples: l.done.samples, rate: RATE }, once: true };
      if (e.lively) for (const l of plan) if (l !== starter && !bangs.includes(l)) parts[l.name].wave.turns = l.done.rounds;
      if (e.turbo) parts.whistle = { wave: "sine", freq: 1000, vol: 0 };
      return { freq: idle / 120, parts, ...(shell ? { shell } : {}) };
    },
    /** How loud each loop is at this moment, by name: `{ pull1000: 0.7, ... }`, for `voice.set({ parts })` as `vol`. Give the same `into` each time and nothing is made anew. */
    mix(state, into = /** @type {Record<string, number>} */ ({})) { const v = weigh(state); for (const l of plan) if (l.revs > 0 && !bangs.includes(l)) into[l.name] = v[l.at]; return into; },
    /**
     * Petrol that burns in the pipe, each bang by itself: call it every frame with the same as `mix`. Answers a list, most often empty, of `{ name, vol, pitch, wait }` for the voice's
     * `hit`. Nothing is laid over the sound by the clock: with the foot off a shut plate leaves the cylinders too little air among too much old gas, and the petrol that clung to the
     * intake's walls comes off at once. Some of them don't light. What they push out unburnt gathers in the pipe, and is blown out of it again, unless the pipe is hot enough to light it first.
     */
    pops(state, dt = 1 / 60) {
      few.length = 0;
      const { revs, load = 0, burning = true, body: inside = 0 } = state, seat = body ? clamp(inside, 0, 1) : 0, speed = clamp(revs / limit, 0, 1.1), high = clamp((revs - 1.4 * idle) / (0.6 * limit - 1.4 * idle), 0, 1);
      // The pipe: how hot by what goes through it, and slower to cool than to warm
      const goal = burning && revs > 0.5 * idle ? after.cool + (after.hot - after.cool) * Math.min(1, speed ** 0.7 * (0.12 + 0.88 * load)) : 20;
      pipe.heat += (goal - pipe.heat) * (1 - Math.exp(-dt / (goal > pipe.heat ? after.warms : after.cools)));
      off = load > 0.12 ? 0 : off + dt; last += dt;
      if (load > 0.12) wet += (load - wet) * (1 - Math.exp(-dt * Math.max(0.1, speed) / after.wet)); else wet *= Math.exp(-dt / after.dries);
      // How many of its firings don't light, and what they leave in the pipe. The gas that comes after sweeps it out: the faster it turns, the sooner
      const cuts = revs > cut && off > 0.25, misses = bangs.length && burning && off > 0 && !cuts ? e.crackle * (0.01 + 0.32 * wet) * high : 0;
      there += revs / 120 * e.cylinders * dt * misses; there *= Math.exp(-dt * revs / 330);
      pipe.fuel = 1 - Math.exp(-there / 3);
      const lit = clamp((pipe.heat - after.lights) / (after.sure - after.lights), 0, 1);
      if (there > 0 && luck() < 1 - Math.exp(-dt * 5 * lit * there)) {
        const big = Math.min(1, pipe.fuel * (0.35 + 0.9 * luck())), k = big > 0.55 ? 3 + Math.floor(luck() * 2) : Math.floor(luck() * 3);
        there = 0; last = 0;
        few.push({ name: bangs[k].name, vol: (0.5 + 0.85 * big) * (1 - seat * (1 - (body?.exhaust ?? 1))), pitch: (1.15 - 0.25 * big) * (0.9 + 0.2 * luck()), wait: dt * luck() + seat * (body?.behind ?? 0) / 343 });
      }
      pipe.why = last < 0.5 ? "pop" : e.fuel === "diesel" ? "diesel" : !burning || revs < 0.5 * idle ? "off" : off <= 0 ? "pulls" : revs > cut ? "cut" : high <= 0.05 ? "rest" : !bangs.length ? "clean" : wet < 0.08 ? "dry" : lit <= 0 ? "cold" : "soon";
      return few;
    },
    /**
     * Its exhaust at this moment, as `pops` last left it: `heat` of the pipe (°C), `fuel` in it unburnt (0..1), and `why` it pops or doesn't: "pop" (it just did), "soon" (all is there for it),
     * "pulls" (all of it burns where it should), "cold" (nothing hot enough to light it), "dry" (what clung to the intake is gone), "cut" (no petrol comes in with the foot off), "clean" (it lets none past unburnt), "rest", "off", "diesel".
     */
    get pipe() { return /** @type {any} */ (pipe); },
    /** How loud it is as a whole, 0..1, its loudest being 1. A real one is a hundred times as loud flat out as at rest; `even` 0.3 brings that nearer together, 1 leaves it. Off the petrol it goes by the engine's `rollLoud`. */
    loudness(state, even = 0.3) {
      const v = weigh({ ...state, starter: false, body: 0 }); let s = 0, sum = 0;
      for (const l of plan) if (v[l.at]) { const p = v[l.at] ** 2; s += heardAt(l, even) * p; sum += p; }
      return Math.min(1, Math.exp(s / (sum || 1)));
    },
  };
  return engine;
}

// ---- the revs, when nothing but the engine decides them

/**
 * How the revs rise and fall: in neutral, with the clutch in, while it's started and when it stalls. Worked
 * out from the engine's own numbers: what its fire gives, what its own rubbing takes (more the faster it
 * turns, so it falls quickly from high up and slower lower down), the air that is still in the intake when
 * the foot has gone, and how heavy its flywheel is.
 *
 *   const turning = createRevs(ENGINES.minibus);
 *   heard.update(turning.update({ foot }, dt), dt);                    // the car stands in neutral
 *   heard.update(turning.update({ foot, revs: car.revs }, dt), dt);    // the wheels decide the revs
 */
export function createRevs(numbers = {}) {
  const e = whole(numbers), { idle, limit, cut } = e, litres = Math.PI / 4 * e.bore ** 2 * e.stroke * e.cylinders / 1e6, diesel = e.fuel === "diesel";
  const inertia = e.inertia ?? (diesel ? 0.12 : 0.08) * litres + 0.03, spots = [0.15, 0.3, 0.55, 0.8, 1.05].map((k) => k * limit);
  // What the fire gives with the plate wide open, and what turning it without costs, Nm
  const curve = (/** @type {boolean} */ fire) => spots.map((r) => cylinder(e, r, fire ? 1 : 0, fire).torque * e.cylinders), full = curve(true), empty = curve(false);
  const at = (/** @type {number[]} */ list, /** @type {number} */ r) => { let i = 0; while (i < 3 && r > spots[i + 1]) i++; return list[i] + (list[i + 1] - list[i]) * clamp((r - spots[i]) / (spots[i + 1] - spots[i]), 0, 1); };
  // Rubbing: a mean pressure in bar that grows with how fast the pistons go
  const rub = (/** @type {number} */ r) => { const n = r / 1000 * e.stroke / 86; return (0.97 + (diesel ? 0.3 : 0) + 0.15 * n + 0.05 * n * n) * 100 * litres / (4 * Math.PI); };
  const costs = (/** @type {number} */ r) => rub(r) - at(empty, r), balance = (/** @type {number} */ r) => costs(r) / (at(full, r) - at(empty, r));
  // Air passes the plate at so much a second, so a fast engine gets less of it at each stroke
  const rest = balance(idle) * idle, open = 2.2 * limit, dies = 0.35 * idle;
  let hang = e.hang, revs = 0, air = 0, burns = false, off = 9, armed = false, over = false;
  const now = { revs: 0, load: 0, burning: false, starter: false, torque: 0, hanging: 0 };
  const it = {
    /** kg m² */
    get inertia() { return inertia; },
    get revs() { return revs; },
    set revs(v) { revs = number("revs", v, 0); },
    /** What keeps the revs up once the foot is off: `{ much, hold, close }`, or null for none. A piece of it changes that piece. */
    get hang() { return hang && { ...hang }; },
    set hang(v) { hang = v && whole({ ...numbers, hang: { ...(hang ?? {}), ...v } }).hang; },
    /** Nm the engine has left over at these revs with the foot so far down, once it runs evenly. */
    pull(/** @type {number} */ r, foot = 1) { const x = (rest + open * clamp(foot, 0, 1) ** 1.6) / Math.max(r, 1), a = x / (1 + x ** 4) ** 0.25; return at(empty, r) + (at(full, r) - at(empty, r)) * (foot > 0.02 || r < cut ? a : 0) - rub(r); },
    /**
     * `foot` 0..1. `revs`: what the wheels make of it while the clutch is out; leave it out and the engine is by itself.
     * `burning`: false switches it off. `starter`: turns it. `drag`: Nm a slipping clutch asks of it. Answers what `soundEngine` listens to,
     * and `torque`: Nm it gives at this moment. The same object each time.
     */
    update({ foot = 0, revs: held = undefined, burning = true, starter = false, drag = 0 }, dt = 1 / 60) {
      foot = clamp(foot, 0, 1);
      const steps = Math.max(1, Math.ceil(Math.min(dt, 0.5) * 240)), h = Math.min(dt, 0.5) / steps;
      let torque = 0, hanging = 0;
      if (held !== undefined) revs = Math.max(0, held);
      for (let i = 0; i < steps; i++) {
        if (!burning || (revs < dies && !starter && held === undefined)) burns = false;
        else if (!burns && (revs > 0.2 * idle && starter || revs > 0.8 * idle)) burns = true;
        // The foot comes off: from here on it counts
        if (foot > 0.05) { off = 0; armed ||= revs > 1.4 * idle; } else off += h;
        // The plate lets through what the foot asks, and at rest what keeps it turning
        const slow = Math.max(revs, 0.3 * idle), q = rest * clamp(1 + 3 * (idle - revs) / idle, 0.7, 3) + open * foot ** 1.6, x = q / slow;
        let want = x / (1 + x ** 4) ** 0.25;
        hanging = 0;
        if (hang && armed && foot <= 0.05) {
          const t = off - hang.hold, k = t <= 0 ? 1 : t < hang.close ? 0.5 + 0.5 * Math.cos(Math.PI * t / hang.close) : 0;
          if (k <= 0 || revs < 1.2 * idle) armed = false; else { hanging = k; want = Math.max(want, hang.much * k * balance(slow)); }
        }
        // It takes the engine a stroke or two to use up what the intake still holds
        air += (want - air) * (1 - Math.exp(-h * slow / 160));
        over = burns && revs > (over ? limit * 0.985 : limit);
        const lit = burns && !over && !(foot <= 0.05 && !hanging && revs > cut && off > 0.25);
        torque = (lit ? at(empty, revs) + (at(full, revs) - at(empty, revs)) * air : at(empty, revs)) - rub(revs);
        if (starter && !burns) torque += Math.max(0, (0.32 * idle - revs) / (0.32 * idle)) * 4 * costs(idle);
        if (held === undefined) revs = Math.max(0, revs + (torque - drag) / inertia * h * 60 / TAU);
        now.load = lit ? clamp((air - rest / slow) / (1 - Math.min(0.9, rest / slow)), 0, 1) : 0;
      }
      now.revs = revs; now.burning = burns; now.starter = starter; now.torque = torque; now.hanging = hanging;
      return now;
    },
  };
  return it;
}

/** Sounds that are heard once, for `createSound({ sounds: { ...ENGINE_SOUNDS } })`: `soundEngine` plays them where they belong. */
export const ENGINE_SOUNDS = Object.freeze({
  engineClick: { vol: 0.5, parts: [{ wave: "noise", freq: 2400, dur: 0.03 }, { wave: "triangle", freq: 210, to: 120, dur: 0.05, vol: 0.8 }] },
  engineCatch: { vol: 0.6, takes: 2, parts: [{ wave: "noise", low: true, freq: 620, to: 260, dur: 0.16 }, { wave: "triangle", freq: 95, to: 60, dur: 0.14 }] },
  engineCough: { vol: 0.7, takes: 3, pitch: [0.85, 1.15], parts: [{ wave: "noise", low: true, freq: 900, to: 240, dur: 0.12 }, { wave: "triangle", freq: 110, to: 48, dur: 0.12, vol: 0.9 }] },
  engineShudder: { vol: 0.7, parts: [{ wave: "triangle", freq: 62, to: 38, dur: 0.12 }, { wave: "triangle", freq: 52, to: 34, dur: 0.1, at: 0.13, vol: 0.6 }, { wave: "noise", freq: 700, dur: 0.05, at: 0.02, vol: 0.4 }, { wave: "noise", freq: 600, dur: 0.04, at: 0.15, vol: 0.25 }] },
});

/** How `soundEngine` plays: its defaults. */
export const ENGINE_RULES = Object.freeze({
  volume: 1,
  even: 0.3,           // how near together quiet and loud are: see `loudness`
  work: 4,             // milliseconds a frame for making the loops, until they're ready
  foot: 0.04,          // seconds until the sound follows the foot
  body: 0,             // 0..1: heard through its body (1) or not, unless `update` says
  hunt: 1,             // how much it wanders at rest
  kick: null,          // dB louder for a moment as the foot goes down; null is 3 for an engine with all its `weight`, and none for one without
  pops: 1,             // how loud petrol is that burns in the pipe, 0 for never: see `crackle`
  stutter: 13,         // times a second the limiter cuts the petrol; 0 if the game's own limiter does
});

/**
 * Lets an engine be heard. Call `update()` every frame with what the game knows:
 * - `revs`, and `load` 0..1: how hard it pulls, not how fast it goes. Rolling with the foot off is 0.
 * - `burning`: false once it has stalled or is switched off: then it only turns, and dies away with the revs.
 * - `starter`: true while the starter turns it.
 * - `body`: 1 to hear it through what it sits in, 0 without, or between; `ENGINE_RULES.body` if you leave it out.
 * - `volume`, `pitch`, `pan`, `dull`, `x`, `y`: as for any voice.
 * Until the loops are ready it makes them, a little each frame, and is silent.
 * `opts`: any of `ENGINE_RULES`.
 */
export function soundEngine(sound, engine, opts = {}) {
  const rules = { ...ENGINE_RULES, ...opts }, { idle, limit, turbo } = engine.numbers, vols = {}, parts = {};
  /** @type {any} */ let voice = null;
  let load = 0, time = 0, spin = 0, phase = 0, lean = 0, was = { burning: false, starter: false, revs: 0 }, stopped = false;
  const once = (name, volume) => { if (sound.names?.includes(name)) sound.play(name, { volume: Math.min(1, volume * rules.volume) }); };
  const it = {
    get ready() { return engine.ready; },
    get progress() { return engine.progress; },
    get rules() { return { ...rules }; },
    set(next = {}) { for (const k of Object.keys(ENGINE_RULES)) if (next[k] !== undefined) rules[k] = next[k] === null && ENGINE_RULES[k] === null ? null : number(k, next[k], 0); return it; },
    /** `dt`: the seconds since the last one. */
    update({ revs, load: foot = 0, burning = true, starter = false, volume = 1, pitch = 1, body = rules.body, ...place }, dt = 1 / 60) {
      if (stopped) return it;
      if (!engine.ready && engine.work(rules.work) < 1) return it;
      if (!voice) { const v = engine.voice(); for (const k in v.parts) if (!v.parts[k].once) parts[k] = { vol: 0 }; voice = sound.voice(v); }
      time += dt;
      load += (clamp(foot, 0, 1) - load) * (1 - Math.exp(-dt / Math.max(rules.foot, 1e-3)));
      if (starter && !was.starter) once("engineClick", 0.6);
      if (burning && !was.burning && revs > 0 && revs < idle * 0.9) once("engineCatch", 0.8);
      if (!burning && was.burning && revs < idle * 0.95) once("engineCough", 0.8);
      if (!burning && !starter && revs < 90 && was.revs >= 90) once("engineShudder", 0.8);
      was = { burning, starter, revs };
      // At the limit the petrol is cut and let in again, over and over
      const over = burning && rules.stutter > 0 && load > 0.15 && revs >= limit;
      phase = over ? (phase + dt * rules.stutter) % 1 : 0;
      const state = { revs, load: over && phase >= 0.5 ? 0 : load, burning, starter, body: +body }, loose = burning ? rules.hunt * clamp((idle * 1.7 - revs) / idle, 0, 1) : 0;
      const turn = Math.max(0, revs) * (1 + loose * (0.012 * Math.sin(time * 5.1) + 0.008 * Math.sin(time * 13.7))), alive = clamp((revs - 25) / (0.25 * idle), 0, 1);
      // The foot goes down: the first gulp of air is the loudest
      lean = Math.max(lean * Math.exp(-dt / 0.35), clamp((foot - load) * 2, 0, 1)); const push = 1 + (10 ** ((rules.kick ?? 3 * engine.numbers.weight) / 20) - 1) * lean * (burning ? 1 : 0);
      engine.mix(state, vols);
      for (const k in vols) parts[k].vol = vols[k];
      if (turbo) { const want = burning ? clamp((revs - idle) / (0.5 * (limit - idle)), 0, 1) * (0.25 + 0.75 * load) : 0; spin += (want - spin) * (1 - Math.exp(-dt / (turbo.spool ?? 0.7))); parts.whistle.vol = turbo.loud * spin * spin; parts.whistle.freq = turbo.high * (0.3 + 0.7 * spin); }
      voice.set({ ...place, shell: +body, freq: turn / 120, pitch, volume: clamp(alive * volume * rules.volume * Math.max(starter ? 0.35 : 0, engine.loudness(state, rules.even) * push), 0, 1), parts });
      for (const p of engine.pops(state, dt)) if (rules.pops) voice.hit(p.name, { ...p, vol: p.vol * rules.pops });
      return it;
    },
    stop() { stopped = true; voice?.stop(); },
  };
  return it.set(opts);
}
