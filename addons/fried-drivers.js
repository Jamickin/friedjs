// fried-drivers.js -- optional addon: drivers who decide for themselves.
//
// The game knows the lanes, the lights, who is where, and moves the cars.
// Ten times a second it tells a driver what there is to see, in numbers, and
// the driver says what it wants: pull away, brake, cross, change lane, hoot.
// Each has traits and a mood of its own, looks up late from its phone at a
// green light, gets fed up behind a car that won't move, lets somebody in.
//
//   import { createDrivers, createCrossing } from "./fried-drivers.js";
//   const drivers = createDrivers({ seed: 7, max: 300 }), see = drivers.see(), wish = drivers.wish();
//   drivers.add(id, time);
//   // in every step of the rules, from the lowest id up:
//   if (drivers.due(id, time)) { fill(see, id); drivers.think(id, see, wish); keep(id, wish); }
//
// What makes it safe is not that they are careful. One keeps so far back that
// it can stop whatever the one ahead does, and a crossing is given to one at
// a time (`createCrossing`). Moods and hoots only change the rest: how soon,
// how close, how patient. So the worst of them annoys and doesn't crash.
//
// Metres, seconds. No clock, no Math.random, and in what decides only plus,
// minus, times, divide and the square root: the same start gives the same
// traffic on any machine. Nothing is left behind to be cleared away.

import { createMinds } from "./fried-minds.js";

/** Why a line has to be minded (`lineWhy`), what a robot shows (`light`), what is ahead (`aheadKind`), indicators (`lights`). */
export const LINE = { free: 0, robot: 1, stop: 2, yield: 3 }, LIGHT = { green: 0, amber: 1, red: 2, off: 3 }, KIND = { car: 0, player: 1, rival: 2, thing: 3 }, LIGHTS = { none: 0, hazards: 2, flash: 3 };
/** What `wish.doing` means. */
export const DOING = ["driving", "following", "stopping for the line", "waiting for the light", "giving way", "waiting: the way out is full", "crossing", "changing lane", "standing", "shaken by a knock", "letting somebody in", "not looking"];
const [DRIVE, FOLLOW, STOPPING, LIGHT_WAIT, GIVE, FULL, CROSS, CHANGE, STAND, SHAKEN, KINDLY, DREAM] = DOING.map((_, i) => i);
/** Traits: [from, to], and a third number leans it to `from`. */
export const TRAITS = { pace: [0.85, 1.15], push: [1.4, 2.6], gap: [0.9, 1.8], patience: [6, 30], wake: [0.3, 8, 6], stubborn: [0, 1, 3], kind: [0, 1], temper: [0, 1, 3] };

const HARD = 9;            // m/s²: the hardest anything on the road can brake
const SOFT = 1.9;          // how hard one brakes for a line it has seen coming
const STAND_OFF = 1.9;     // metres between bumpers in a queue
const REACH = 40;          // how far a hoot counts

const beside = () => ({ is: 0, good: 0, aheadRoom: Infinity, aheadV: 0, backRoom: Infinity, backV: 0 });

/** @param {{ seed?: number, max?: number, traits?: Record<string, number[]> }} [options] */
export function createDrivers({ seed = 1, max = 256, traits = {} } = {}) {
  for (const k of Object.keys(traits)) if (!TRAITS[k]) throw new TypeError(`createDrivers: there is no trait ${k}; there are ${Object.keys(TRAITS).join(", ")}`);
  const minds = createMinds({ seed, max, traits: { ...TRAITS, ...traits } }), { pace, push, gap, patience, wake, stubborn, kind, temper } = minds.traits;
  const list = () => new Float64Array(max);
  const mood = list();             // 0 calm to 1 fed up
  const hurry = list();            // in a hurry until then: somebody hooted at it
  const until = list();            // stands until then
  const shaken = list();           // because of a knock, until then
  const may = list();              // since when it could go and hasn't: -1, it can't
  const slow = list();             // how long it takes to notice, this time
  const heard = list(), hit = list(), sounded = list(), turned = list(), lent = list();   // when last: a hoot heard, a knock, its own hoot, another way asked for, somebody let in
  const looked = list();           // when it last thought about the lane beside
  const line = list();             // how far off the line was last time: farther now, it's another one
  const said = new Int8Array(max), came = new Uint8Array(max), owes = new Uint8Array(max), move = new Int8Array(max);   // which lane it asked for; whether it has stopped at this line, or stood there in green; a hoot it owes; which way to get out of the way

  // The most it may pull for the next `T` seconds and still stop behind something `room` off that does `va`: whatever happens,
  // the way it goes until it looks again and the way it needs to brake after that fit in.
  function most(v, room, va, brake, T) {
    const D = room - 0.4 + (va * va) / (2 * HARD) - (v * T) / 2, B = brake * 0.92;
    const to = D > 0 ? B * (Math.sqrt((T * T) / 4 + (2 * D) / B) - T / 2) : 0;
    return (to - v) / T;
  }
  // Coming to a stand `room` ahead, softly, or down to `to` there.
  function down(v, room, to) {
    const r = room - 0.5; if (r <= 0) return (to - v) / 0.3;
    const need = (v * v - to * to) / (2 * r); return need > SOFT * 0.95 ? -need : (Math.sqrt(to * to + 2 * SOFT * r) - v) / 0.45;
  }

  /**
   * Reads `see`, fills in `wish`. Leaves nothing behind.
   * @param {number} id @param {See} see @param {Wish} wish
   */
  function think(id, see, wish) {
    const t = see.time, dt = minds.since(id, t), T = see.far > 400 ? 0.4 : see.far > 150 ? 0.2 : 0.1, v = see.v;
    wish.hoot = 0; wish.turn = 0; wish.lane = 0; wish.side = 0; wish.lights = 0; wish.go = 0;
    let doing = DRIVE;

    // ---- what it hears and feels
    const hootAt = t - see.hootAgo, hitAt = t - see.hitAgo;
    if (see.hitAgo < 5 && hitAt > hit[id] + 0.05) { hit[id] = hitAt; shaken[id] = t + Math.min(12, 2 + see.hitHard); mood[id] = Math.min(1, mood[id] + 0.5); if (see.hitBy !== KIND.thing) owes[id] = 1; }
    if (see.hootAgo < 5 && hootAt > heard[id] + 0.05) {
      heard[id] = hootAt;
      if (see.hootFrom < 0 && see.hootRoom < REACH) {
        if (minds.roll(id) < stubborn[id]) { mood[id] = Math.min(1, mood[id] + 0.15); if (minds.roll(id) < temper[id]) owes[id] = 1; }
        else { hurry[id] = t + 5; slow[id] = Math.min(slow[id], 0.25); until[id] = Math.min(until[id], t + 0.6); if (v > 1) move[id] = see.left.is && see.left.good >= 0 ? -1 : see.right.is && see.right.good >= 0 ? 1 : 0; }
      }
    }
    const pressed = t < hurry[id]; if (!pressed) move[id] = 0;

    // ---- how fast it would like to go
    const a = push[id], like = Math.max(1, see.limit * pace[id] * (pressed ? 1.1 : 1)), q = v / like, free = q > 1 ? Math.max(-2, (like - v) / 1.5) : a * (1 - q * q * q * q);
    let pull = free;
    if (see.bendRoom < Infinity) pull = Math.min(pull, down(v, see.bendRoom + 0.5, Math.max(1, see.bend * (0.9 + 0.1 * pace[id]))));

    // ---- behind the one ahead
    const room = see.aheadRoom, va = see.aheadV, stuck = see.aheadHazards && va < 0.5 && room < 60;             // that one isn't in a queue
    if (room < Infinity) {
      // (behind one that won't move it keeps far enough back to steer out, where there is a lane to steer into)
      const s = (stuck && !see.changing && (see.left.is || see.right.is) ? 8 : STAND_OFF) + Math.max(0, v * gap[id] * (pressed ? 0.8 : 1) + (v * (v - va)) / (2 * Math.sqrt(a * 2.2))), k = s / Math.max(0.1, room), f = a * (1 - q * q * q * q - k * k);
      if (f < pull) { pull = f; if (f < free * 0.5) doing = FOLLOW; }
    }

    // ---- the line
    const L = see.lineRoom, why = see.light === LIGHT.off && see.lineWhy === LINE.robot ? LINE.stop : see.lineWhy;
    let ready = true;                                                   // nothing holds it here but itself
    if (see.gotRoom < Infinity) line[id] = -1; else { if (L > line[id] + 2) came[id] = 0; line[id] = L; }
    if (see.gotRoom < Infinity) {
      // The crossing is its own and it isn't in it yet: it keeps it, unless the light has changed and it can stop as well.
      const late = see.gotLight === LIGHT.amber || see.gotLight === LIGHT.red, stops = v * v <= 2 * (3.4 - 1.4 * temper[id]) * Math.max(0, see.gotRoom - 0.4);
      wish.go = late && stops && !came[id] ? 0 : 1; if (see.gotRoom < 12) doing = CROSS;
      if (!wish.go) { pull = Math.min(pull, down(v, see.gotRoom, 0)); doing = STOPPING; }
    } else if (L < (v * v) / (2 * SOFT) + v + 6) {
      const at = L < 4 && v < 0.4, m = mood[id];
      if (at && (why === LINE.stop || (why === LINE.robot && see.light === LIGHT.green))) came[id] = 1;
      // The gap it takes: more than it needs, less and less so the more it is fed up; in the end the others have to brake for it (and can: the crossing isn't theirs yet).
      const spare = (1.3 - 1.9 * m) * (pressed ? 0.4 : 1), gapped = see.clear > see.need + spare || see.still > 2.5 * patience[id];
      let ok;
      if (see.full) { ok = false; doing = FULL; }
      else if (why === LINE.robot) {
        const stops = v * v <= 2 * (3.4 - 1.4 * temper[id]) * Math.max(0, L - 0.4);
        ok = see.light === LIGHT.green ? gapped : see.light === LIGHT.amber ? !stops || (came[id] === 1 && gapped) : see.light === LIGHT.red && came[id] === 1 && see.lightFor < 2 && gapped;
        doing = see.light === LIGHT.green ? GIVE : LIGHT_WAIT;
        if (see.light === LIGHT.red && see.lightFor >= 2) came[id] = 0;
      } else if (why === LINE.stop) { ok = came[id] === 1 && see.mine === 1 && gapped; doing = GIVE; }
      else if (why === LINE.yield) { ok = L < (v * v) / 4 + 0.5 * v + 3 && gapped; doing = GIVE; }
      else {
        ok = true; if (see.taken) doing = GIVE;
        // Right of way, but somebody has stood there for ages: some let them in, and all of them do in the end.
        if (see.waiting > 6 + 34 * (1 - kind[id]) && v * v < 2 * 2.2 * Math.max(0, L - 1) && t - lent[id] > 20) lent[id] = t;
        if (t - lent[id] < 5 && see.waiting > 0 && lent[id] > 0) { ok = false; doing = KINDLY; wish.lights = LIGHTS.flash; }
      }
      wish.go = ok ? 1 : 0; ready = ok && !see.taken;
      if (see.full && see.still > patience[id] && t - turned[id] > 8) { wish.turn = 1; turned[id] = t; }
      // (asked for from farther off than it has to brake for: so it needn't lift its foot when it is given)
      if (!ready || L < (v * v) / (2 * SOFT) + v * 0.4 + 2) { const d = down(v, L, 0); if (d < pull) { pull = d; if (doing === DRIVE || doing === FOLLOW) doing = GIVE; if (v > 1 && doing !== FULL && doing !== KINDLY) doing = STOPPING; } }
    }

    // ---- standing, on its own account
    // (the crossing it has goes back only if it can still stop before it; past that point it goes through and stands beyond)
    if (t < shaken[id] || t < until[id]) {
      const knocked = t < shaken[id], by = knocked ? 4 : 2.2; wish.lights = LIGHTS.hazards; doing = knocked ? SHAKEN : STAND; ready = false;
      if (see.gotRoom === Infinity) { wish.go = 0; pull = Math.min(pull, -by); } else if (v * v < 2 * by * (see.gotRoom - 0.5)) { wish.go = 0; pull = Math.min(pull, -by); }
    }

    // ---- the lane beside
    let way = 0;
    if (see.changing) { said[id] = 0; doing = CHANGE; wish.lights = see.changing; move[id] = 0; }
    else if (t >= shaken[id] && t >= until[id] && (see.left.is || see.right.is)) {
      const dull = room < v * gap[id] * 2 + 15 && va < like * 0.8;
      if (said[id] || stuck || move[id] || t - looked[id] > 0.9) {
        looked[id] = t;
        for (let k = 0; k < 2; k++) {
          const d = k ? 1 : -1, b = k ? see.right : see.left; if (!b.is) continue;
          const must = b.good < 0, wants = must || (b.good > 0 && see.laneLeft > 30 + 2 * v && (stuck || move[id] === d || (dull && (b.aheadRoom > room + 20 || (b.aheadV > va + 1.5 && b.aheadRoom > room * 0.7)))));
          if (!wants || most(v, b.aheadRoom, b.aheadV, see.brake, T) < -1 || b.aheadRoom < 2.5) continue;
          // The one behind there mustn't have to brake hard for it.
          const slower = b.backV - v; if (b.backRoom < 2 + b.backV * 0.6 + (slower > 0 ? (slower * slower) / 4 : 0)) continue;
          if (!way || must) way = d;
        }
      }
      said[id] = way; if (way) { wish.lane = way; wish.lights = way; }
    }
    if (pressed && !way && move[id] === 0 && see.hootKind === KIND.player && v > 1) wish.side = -0.7;            // no lane to go to: it makes itself thin

    // ---- noticing that it can go
    if (v < 0.15 && room < STAND_OFF + 0.7 && va < 0.3 && pull > 0) { pull = 0; doing = FOLLOW; }          // (in a queue nobody creeps up by a hand's breadth)
    if (v < 0.15) {
      if (pull > 0.15 && t >= shaken[id] && t >= until[id]) {
        if (may[id] < 0) { may[id] = t; slow[id] = wake[id] * (0.5 + minds.roll(id)); if (!(why === LINE.robot && L < 60)) slow[id] = Math.min(slow[id], 0.3);      // (one looks at one's phone at a robot, not in a crossing)
          if (pressed) slow[id] = 0.25; }
        if (t - may[id] < slow[id]) { pull = -1; if (see.gotRoom === Infinity) wish.go = 0; if (slow[id] > 1) doing = DREAM; }
      } else { may[id] = -1; pull = Math.min(pull, -1); }
    } else may[id] = -1;

    if (doing !== FULL && v < 1 && room < 4) doing = doing === STAND || doing === SHAKEN || doing === CHANGE ? doing : FOLLOW;

    // ---- how it feels about it
    const red = why === LINE.robot && see.light === LIGHT.red && L < 60, held = v < like * 0.35 && doing !== STAND && doing !== SHAKEN && doing !== DREAM;
    mood[id] = held ? Math.min(1, mood[id] + (dt / patience[id]) * (red ? 0.12 : stuck ? 1.4 : 0.7)) : Math.max(0, mood[id] - dt / (doing === DREAM || doing === STAND ? 60 : 9));
    const green = why === LINE.robot && see.light === LIGHT.green && L < 60 && see.lightFor > 1.5, asleep = room < 7 && see.aheadStill > 2 + 3 * kind[id] && v < 0.5;
    if (owes[id] ? t - hit[id] > 0.8 : !red && t >= shaken[id] && t >= until[id] && asleep && (mood[id] >= 1 || (green && see.aheadStill < 30))) {
      if (t - sounded[id] > 5 + 10 * kind[id]) { wish.hoot = 1; sounded[id] = t; mood[id] = Math.max(0, mood[id] - 0.35); }
      owes[id] = 0;
    }

    // ---- whatever it feels: never so that it couldn't stop
    if (room < Infinity) pull = Math.min(pull, most(v, room, va, see.brake, T));
    if (L < Infinity) pull = Math.min(pull, most(v, L, 0, see.brake, T)); else if (!wish.go && see.gotRoom < Infinity) pull = Math.min(pull, most(v, see.gotRoom, 0, see.brake, T));
    wish.pull = pull > see.pull ? see.pull : pull < -see.brake ? -see.brake : pull;
    if (!wish.lights && see.next && (see.laneLeft < 45 || see.gotRoom < Infinity)) wish.lights = see.next;
    wish.mood = mood[id]; wish.doing = doing;
    minds.again(id, t, T);
  }

  return {
    max, seed, traits: minds.traits, mood,
    /** A driver in slot `id`, from `time` on, with traits of its own if you like: { pace: 1.3 }. */
    add(id, time = 0, own = null) {
      minds.add(id, time, own);
      for (const l of [mood, hurry, until, shaken, slow, line]) l[id] = 0; for (const l of [heard, hit, sounded, turned, lent, looked]) l[id] = -1e9; may[id] = -1;
      for (const l of [said, came, owes, move]) l[id] = 0;
      return id;
    },
    remove: minds.remove,
    /** Whether it is this one's turn to think. Ask in every step, from the lowest id up. */
    due: minds.due,
    think,
    /** Has it stand still for `seconds` from `time` on, hazards on; a hoot from behind cuts it short, and 0 ends it. */
    stand(id, time, seconds) { until[id] = time + seconds; },
    /** What a driver is told: made once, filled in anew for each. */
    see: () => ({
      time: 0, id: 0, far: 0, v: 0, long: 4.2, pull: 3, brake: 8, still: 0, limit: 16.7, bend: 16.7, bendRoom: Infinity, laneLeft: Infinity, next: 0, side: 0, changing: 0,
      aheadRoom: Infinity, aheadV: 0, aheadPull: 0, aheadKind: 0, aheadStill: 0, aheadHazards: 0,
      lineRoom: Infinity, lineWhy: 0, light: 0, lightFor: 0, clear: Infinity, need: 0, mine: 1, full: 0, taken: 0, waiting: 0, gotRoom: Infinity, gotLight: 0,
      left: beside(), right: beside(), hootAgo: Infinity, hootRoom: Infinity, hootFrom: 0, hootKind: 0, hootCount: 0, hitAgo: Infinity, hitBy: 0, hitHard: 0,
    }),
    /** What it wants. */
    wish: () => ({ pull: 0, go: 0, lane: 0, side: 0, hoot: 0, lights: 0, mood: 0, turn: 0, doing: 0 }),
  };
}

/**
 * Who has a crossing. `crosses[line]`: the lines whose ways it crosses or runs into. A line is one way through it, from its stop
 * line on; the numbers are the game's own. One that has it keeps it until its tail is out, and nobody whose way crosses gets it meanwhile.
 * @param {number[][]} crosses
 */
export function createCrossing(crosses) {
  const n = crosses.length, inside = crosses.map(() => []), queue = crosses.map(() => []), when = crosses.map(() => []);
  crosses.forEach((l, i) => { for (const j of l) if (!(j >= 0 && j < n) || j === i || !crosses[j].includes(i)) throw new Error(`createCrossing: line ${i} crosses ${j}, and ${j === i ? "that is itself" : j >= 0 && j < n ? `${j} doesn't cross ${i}` : `there are ${n} lines`}`); });
  const drop = (l, k) => { for (let i = k; i < l.length - 1; i++) l[i] = l[i + 1]; l.length--; };
  const unqueue = (line, id) => { const k = queue[line].indexOf(id); if (k >= 0) { drop(queue[line], k); drop(when[line], k); } };
  return {
    /** It stands at its line, or nearly: remembered from the first time on, for the order where all have to stop. */
    came(line, id, time) { if (!queue[line].includes(id)) { queue[line].push(id); when[line].push(time); } },
    /** Whether nobody came before it whose way crosses. `can(line, id)`: whether that one could go at all; those who couldn't are passed over. */
    first(line, id, can = null) {
      const mine = queue[line].indexOf(id), at = mine < 0 ? Infinity : when[line][mine], l = crosses[line];
      for (let i = 0; i < l.length; i++) { const o = queue[l[i]], w = when[l[i]]; for (let k = 0; k < o.length; k++) if ((w[k] < at || (w[k] === at && o[k] < id)) && (!can || can(l[i], o[k]))) return false; }
      return true;
    },
    /** Whether somebody whose way crosses has it. */
    taken(line) { const l = crosses[line]; for (let i = 0; i < l.length; i++) if (inside[l[i]].length) return true; return false; },
    /** Gives it to this one if it can be had, and says whether it has it now. */
    ask(line, id) { if (inside[line].includes(id)) return true; if (this.taken(line)) return false; unqueue(line, id); inside[line].push(id); return true; },
    has: (line, id) => inside[line].includes(id),
    /** Those who have it on this line, in the order they got it. The list itself: read it only. */
    inside: (line) => inside[line],
    /** Its tail is out, or it changed its mind before the line, or it is gone. */
    leave(line, id) { const k = inside[line].indexOf(id); if (k >= 0) drop(inside[line], k); unqueue(line, id); },
  };
}

/** @typedef {ReturnType<ReturnType<typeof createDrivers>["see"]>} See */
/** @typedef {ReturnType<ReturnType<typeof createDrivers>["wish"]>} Wish */
