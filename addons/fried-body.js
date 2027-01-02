// fried-body.js -- optional addon: things with weight.
//
// Mass, bounce, grip, air, spin, squash. A body falls, lands, bounces by what
// it lands on, slides or rolls, sticks, is hit by a bat; or, seen from above,
// lies on the ground, is pushed along its nose and held by its tyres. Each of
// those is one plain number that can be changed at any time, so an upgrade is
// `body.bounce += 0.05`. Rules only: no picture, no clock, no Math.random.
//
//   import { createBodies } from "./fried-body.js";
//   const bodies = createBodies({ ground: { surface: (x) => (x < 200 ? tarmac : mud) } });
//   const ball = bodies.add({ y: 2, mass: 4, bounce: 0.6, soft: 1 });
//   bodies.hit(ball, { mass: 2 }, { speed: 38, dirX: 1, dirY: 0.7 });
//   // in every step (fried-loop's `update`, with `step: bodies.stepTime`):
//   bodies.step(); if (ball.landed > 4) thud(ball.landed);
//   // in every picture:
//   bodies.at(ball, alpha, seen); draw(seen.x, seen.y, seen.wide, seen.tall);
//
// Metres, seconds, kilograms, newtons, radians. y runs up, angles and spin
// anticlockwise. The step is always the same, and the rules use only plus,
// minus, times, divide and the square root: the same start and the same calls
// give the same path at any frame rate and on any machine.
//
// What keeps it from blowing up when an upgrade goes too far: the way through
// the air is the exact curve and not a straight piece, the moment it touches
// the ground is looked for within the step, air only ever takes speed away or
// turns it, and after each step nothing may have more energy than before.
// Nothing is left behind to be cleared away. Runs in Node.
//
// What flies by how it lies, a disc or a wing, has a function for `lift` and `drag`
// (`wing` makes them, `FLYERS` has two ready), a `tail` that turns it and a `whirl`
// that holds it. The same limits hold for whatever such a function says.
// `createBodies({ rest: 0.5 })` lets what has lain still for half a second sleep:
// it costs next to nothing until something happens to it.
//
// Draw a body from its foot, `seen.y - radius` up, and not round its middle: it
// is flattest a few pictures after it touched, when it is on its way up again.
// `bodies.foot(ball, alpha)` keeps that foot on the ground until then.

/** Every property of a body: [what it normally is, the least, the most]. Beyond those it counts as the nearest. */
export const BODY = {
  mass: [1, 0.001, 1e6], radius: [0.5, 0.001, 1e4], rim: [0.4, 0.05, Infinity],
  bounce: [0.5, 0, 1], grip: [0.6, 0, 100], roll: [0.02, 0, 100], stick: [0, 0, 1000],
  drag: [0.47, 0, 1000], lift: [0, -1000, 1000], curl: [0, -1000, 1000], float: [0, 0, 1000], pull: [1, -1000, 1000],
  soft: [0, 0, 1], wobble: [3, 0.05, 60], settle: [0.25, 0, 10],
  forceX: [0, -1e9, 1e9], forceY: [0, -1e9, 1e9], twist: [0, -1e9, 1e9], push: [0, -1e9, 1e9], brake: [0, 0, 1e9], side: [1, 0, 100],
  tail: [0, -1000, 1000], trim: [0, -1.5, 1.5], whirl: [0, -1e5, 1e5], fades: [8, 0.01, Infinity], sides: [0, 0, 12], lies: [0, -1000, 1000],
};
/**
 * What a thing can be hit with, in real weights and speeds. Copy one and change it: `{ ...HITTERS.bat, mass: 1.4 }`.
 * With a `length` it is swung: `hit(b, HITTERS.bat, { dirX: 1, dirY: 0.7 })`. The others are bodies: `add({ ...HITTERS.car, x: -8 })`, and `meet` at every step.
 */
export const HITTERS = Object.freeze({
  bat: Object.freeze({ mass: 1, length: 0.85, sweet: 0.6, bounce: 1, grip: 1, speed: 33 }),
  hammer: Object.freeze({ mass: 5, length: 0.9, sweet: 0.85, bounce: 0.8, grip: 0.8, speed: 16 }),
  boot: Object.freeze({ mass: 3.5, radius: 0.12, rim: Infinity, bounce: 0, grip: 0.7, pull: 0, drag: 0, forceX: 1200, vx: 20 }),            // a leg is behind it: it goes on pushing until the game takes it away
  cannonball: Object.freeze({ mass: 5.4, radius: 0.057, bounce: 0.3, grip: 0.3, roll: 0.05, vx: 300 }),
  car: Object.freeze({ mass: 1200, radius: 0.7, rim: Infinity, bounce: 0.2, grip: 0.015, roll: 0, drag: 0.5, vx: 14 }),                       // (it rolls: hardly any grip along the road)
});
const B = BODY, SURFACE = [1, 0, 1000], TACK = [0, 0, 1000], WATER = [1000, 0, 1e5], SPEED = [0, -1e5, 1e5], AIR = [0, 0, 1e5], GRAVITY = [0, -1e5, 1e5], ANY = [0, -1e12, 1e12], MASS = [Infinity, 0.001, Infinity];
const FASTEST = 1e5;       // m/s, and as much spin: nothing goes faster
const PIECES = 32;         // the way of one step is looked at in so many places at most, a radius apart

/** The number, within its limits; what isn't one is the normal one. */
const read = (v, of) => (typeof v !== "number" || v !== v ? of[0] : v < of[1] ? of[1] : v > of[2] ? of[2] : v);
/** `v` with `by` taken off, never past 0. What only ever slows, a brake, a tyre sideways, mud, goes through this. */
export const slowed = (v, by) => (Math.abs(v) <= by ? 0 : v - Math.sign(v) * by);

// Sine and cosine out of plus and times: Math.sin isn't the same to the last digit in every browser.
const WAY = { sin: 0.5, cos: 0.5 };
function turnTo(a) {
  const q = Math.round(a / 1.5707963267948966), x = a - q * 1.5707963267948966 - q * 6.123233995736766e-17, z = x * x;
  const s = x * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800 + z * (1 / 6227020800 - z / 1307674368000)))))));
  const c = 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600 + z * (-1 / 87178291200 + z / 20922789888000)))))));
  const k = ((q % 4) + 4) % 4; WAY.sin = k === 0 ? s : k === 1 ? c : k === 2 ? -s : -c; WAY.cos = k === 0 ? c : k === 1 ? -s : k === 2 ? -c : s;
}

/** The angle of (x, y), a way of length 1: a guess, and what it is off by. (Math.atan2 isn't the same everywhere either) */
function angleOf(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y), big = ax > ay ? ax : ay; if (!(big > 0)) return 0;
  const t = (ax > ay ? ay : ax) / big; let a = t * (0.7853981633974483 + 0.273 * (1 - t));
  if (ay > ax) a = 1.5707963267948966 - a; if (x < 0) a = 3.141592653589793 - a; if (y < 0) a = -a;
  turnTo(a); const d = y * WAY.cos - x * WAY.sin; return a + d + (d * d * d) / 6;
}

const WING = { most: [1.1, 0, 1000], stall: [0.3, 0.05, 1], bulge: [0, -0.5, 0.5], drag: [0.04, 0, 1000], cost: [0.06, 0, 1000], broad: [1.1, 0, 1000] }, QUARTER = 1.5707963267948966;
/**
 * Lift and drag that go by how it lies to the air, for `add`: `const ears = { most: 1.2 }; bodies.add({ ...wing(ears), tail: 0.5, trim: 0.1 })`.
 * Your object is asked every time, so an upgrade is `ears.most += 0.1`. most: the lift at the best angle; stall: that angle, past it the air lets go;
 * bulge: lift that it has lying flat, as an angle; drag: what it costs edge on; cost: what lift costs, times lift squared; broad: what it costs across the air.
 */
export function wing(shape = /** @type {any} */ ({})) {
  const of = (k) => read(shape[k], WING[k]), flat = (t) => (t > QUARTER ? t - 2 * QUARTER : t < -QUARTER ? t + 2 * QUARTER : t), bent = (t) => (Math.abs(t) > QUARTER ? -1 : 1) * of("bulge");        // (backwards it flies as well as forwards, with the same side up)
  const lift = (tilt) => {
    const t = flat(tilt), e = (t + bent(tilt)) / of("stall"), a = Math.abs(e), past = a < 1.5 ? (a - 1) * 2 : 1, edge = (QUARTER - Math.abs(t)) / 0.4;
    return of("most") * (e < 0 === Math.abs(tilt) > QUARTER ? 1 : -1) * (a <= 1 ? (a * (3 - a * a)) / 2 : 1 - 0.45 * past * past * (3 - 2 * past)) * (edge < 1 ? edge : 1);
  };
  return {
    lift,
    drag: (tilt) => { const c = lift(tilt), past = Math.abs((flat(tilt) + bent(tilt)) / of("stall")) - 1; return of("drag") + of("cost") * c * c + of("broad") * (past > 0 ? (past < 1 ? past : 1) : 0); },
  };
}
/** Things that fly, in real weights and sizes, for `add`: `bodies.add({ ...FLYERS.disc, y: 1.2, vx: 14 })`. A `disc` with no `whirl` tumbles; a `glider` finds its own way. For a shape of your own: `wing`. */
export const FLYERS = Object.freeze({
  disc: Object.freeze({ mass: 0.175, radius: 0.137, rim: 0.27, bounce: 0.3, grip: 0.4, roll: 0.05, ...wing(Object.freeze({ most: 0.85, stall: 0.7, bulge: 0.09, drag: 0.08, cost: 0.7, broad: 1.1 })), tail: -0.26, trim: 0.15, whirl: 50, fades: 12 }),
  glider: Object.freeze({ mass: 0.05, radius: 0.126, rim: 0.5, bounce: 0.2, grip: 0.4, roll: 0.05, ...wing(Object.freeze({ most: 1.1, stall: 0.3, bulge: 0, drag: 0.04, cost: 0.06, broad: 1.1 })), tail: 0.5, trim: 0.13 }),
});

const PUSH = 0.4;          // two that lie in each other are taken so much of the way out of each other in a step: all at once a heap would tremble
const HOLDS = 8;           // how firmly a whirl keeps a disc from tipping: with 50 radians a second a thrown one tips by a hand's breadth on its way
const FREE = 0, GROUND = 1, STUCK = 2;       // what it touches: nothing, the ground, a wall or a thing it sticks to
/** @returns {any} */
const blank = () => ({
  x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0,
  mass: 1, radius: 0.5, rim: 0.4, bounce: 0.5, grip: 0.6, roll: 0.02, stick: 0, drag: 0.47, lift: 0, curl: 0, float: 0, pull: 1,
  soft: 0, wobble: 3, settle: 0.25, forceX: 0, forceY: 0, twist: 0, push: 0, brake: 0, side: 1, wheels: false, held: false, tail: 0, trim: 0, whirl: 0, fades: 8, sides: 0, lies: 0, data: null, asleep: false,
  wasX: 0, wasY: 0, wasAngle: 0, on: false, landed: 0, slip: 0, surface: null, wide: 1, tall: 1, slant: 0, flattest: 0,
  endX: 0, endY: 0, endAngle: 0, wasWide: 1, wasSlant: 0, owed: 0, touch: FREE, wallX: 0, wallY: 1, flat: 0, flatV: 0, skew: 0, skewV: 0, struck: 0, struckX: 1, struckY: 0, stay: 0, wasStay: 0, waits: 0, base: 0, face: 0, wet: 0, quiet: 0, stillX: 0, stillY: 0, stillAngle: 0, lain: -9, met: -9,
});
/** @type {any} */ const KNOWN = blank(), PLAIN = Object.freeze({});
const SPOT = ["x", "y", "vx", "vy", "angle", "spin"];

/** @param {{ view?: "side" | "top", step?: number, gravity?: number, air?: number, windX?: number, windY?: number, ground?: any, place?: any, rest?: number }} [options] */
export function createBodies({ view = "side", step: dt = 1 / 120, gravity = 9.81, air = 1.2, windX = 0, windY = 0, ground = undefined, place = null, rest = 0 } = {}) {
  if (view !== "side" && view !== "top") throw new TypeError(`createBodies: view is ${JSON.stringify(view)}; it is "side" (x right, y up, it falls) or "top" (seen from above)`);
  if (!(dt > 0 && dt <= 1)) throw new RangeError(`createBodies: step is ${dt}; it is how many seconds one step covers: 1 / 120`);
  const top = view === "top", heightOf = ground && ground.height, slopeOf = ground && ground.slope, surfaceOf = ground && ground.surface, none = ground === false;
  /** @type {any[]} */ const list = [], /** @type {any[]} */ row = [], told = {}; let edges = new Float64Array(64);        // row: the same ones from left to right
  let steps = 0, pulled = gravity, warned = false, unfit = false, naps = rest > 0;

  // ---- the ground
  // (not a number, or minus infinity: there is none here, a hole)
  const heightAt = (x) => { if (none) return -Infinity; if (!heightOf) return 0; const h = heightOf(x); return h !== h ? -Infinity : h > 1e15 ? 1e15 : h; };
  const slopeAt = (x, r) => {
    if (!heightOf) return 0;
    let s; if (slopeOf) s = slopeOf(x); else { const e = r * 0.01; s = (heightAt(x + e) - heightAt(x - e)) / (2 * e); }
    return s > 1e3 ? 1e3 : s < -1e3 ? -1e3 : s === s ? s : 0;
  };

  // ---- the body in hand, read once a step
  // (numbers in one object are written over in place; as variables of their own each would leave something behind)
  const me = { m: 1.5, r: 0.5, spins: 2.5, g: 0.5, rho: 0.5, wx: 0.5, wy: 0.5, bounce: 0.5, grip: 0.5, roll: 0.5, stick: 0.5, area: 0.5, away: 0.5, lift: 0.5, drag: 0.5, u: 0.5, sin: 0.5, cos: 0.5, face: 0.5, px: 0.5, py: 0.5, wet: 0.5, sinks: 0.5, sways: 0.5, calms: 0.5, flows: 0.5 }; let belted = false;   // spins: how readily it turns, 0 it never does; g: its pull down here; rho: the air here
  function take(b) {
    me.m = read(b.mass, B.mass); me.r = read(b.radius, B.radius); const k = read(b.rim, B.rim); me.spins = k < 1e8 ? 1 / k : 0;
    me.bounce = read(b.bounce, B.bounce); me.grip = read(b.grip, B.grip); me.roll = read(b.roll, B.roll); me.stick = read(b.stick, B.stick); me.area = 3.141592653589793 * me.r * me.r;
  }
  function where(b) {
    const p = (place && place(b.x, b.y, b)) || PLAIN, G = read(p.gravity ?? bodies.gravity, GRAVITY);
    me.rho = read(p.air ?? bodies.air, AIR); me.wx = read(p.windX ?? bodies.windX, SPEED); me.wy = read(p.windY ?? bodies.windY, SPEED);
    me.px = p.forceX === undefined ? 0 : read(p.forceX, B.forceX); me.py = p.forceY === undefined ? 0 : read(p.forceY, B.forceY);
    me.wet = 0; if (typeof p.water === "number" && !top) dip(b, p, G);
    me.g = G * read(b.pull, B.pull) - (read(b.float, B.float) * me.rho * me.area * me.r * 4 / 3 / me.m) * G;       // (what it pushes aside carries it)
    if (me.g > 1e6) me.g = 1e6; else if (me.g < -1e6) me.g = -1e6;
  }
  // Water up to a level: how much of it is under, and the thickness of what is round it by that share.
  // (sinks: how much more it is carried a metre deeper, calms: how fast the water it stirs brings it to rest)
  function dip(b, p, G) {
    const deep = (p.water - b.y + me.r) / (2 * me.r); if (!(deep > 0)) return; const s = deep < 1 ? deep * deep * (3 - 2 * deep) : 1, thick = read(p.thick, WATER), dry = me.rho * (1 - s), wet = thick * s, per = (me.area * me.r * 4) / 3 / me.m;
    if (!(dry + wet > 0)) return; me.wet = s; me.wx = (dry * me.wx + wet * read(p.flowX ?? 0, SPEED)) / (dry + wet); me.flows = read(p.flowY ?? 0, SPEED); me.wy = (dry * me.wy + wet * me.flows) / (dry + wet);
    me.sinks = deep < 1 ? Math.max(0, (read(b.float, B.float) * per * G * (thick - me.rho) * 3 * deep * (1 - deep)) / me.r) : 0; me.sways = Math.sqrt(Math.abs(G) / me.r); me.calms = 0.5 * wet * per * me.sways; me.rho = dry + wet;
  }
  // (as if it knew where it will be, so that a cork doesn't jump about on top: it comes to lie as deep as it is heavy)
  function swims(b) {
    const slows = 1 + me.calms * dt; b.vx = me.wx + (b.vx - me.wx) / slows; b.spin /= slows; if (b.touch !== FREE) return;
    const v = b.vy - me.flows; me.g = (v - (v - me.g * dt) / (slows + me.sinks * dt * dt)) / dt;
  }
  // Whatever the game wrote into it: a number again, and not beyond all bounds.
  function mend(b) {
    b.x = +b.x; b.y = +b.y; b.vx = +b.vx; b.vy = +b.vy; b.angle = +b.angle; b.spin = +b.spin;
    const s = b.vx * b.vx + b.vy * b.vy;
    if (!(s <= FASTEST * FASTEST && Math.abs(b.spin) <= FASTEST && Math.abs(b.x) < 1e12 && Math.abs(b.y) < 1e12 && Math.abs(b.angle) < 1e12)) {
      b.x = read(b.x, ANY); b.y = read(b.y, ANY); b.angle = read(b.angle, ANY); b.spin = read(b.spin, SPEED); b.vx = read(b.vx, ANY); b.vy = read(b.vy, ANY);
      const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (v > FASTEST) { b.vx *= FASTEST / v; b.vy *= FASTEST / v; }
    }
  }
  const energyOf = (b) => (b.vx * b.vx + b.vy * b.vy + (me.spins ? (b.spin * b.spin * me.r * me.r) / me.spins : 0)) / 2;

  // It is squashed flat against what looks (nx, ny) its way.
  // (struck: the hardest blow it hasn't yet given way to, and which way round that is. What lies on something is no blow)
  function squash(b, hard, nx, ny) {
    if (hard > 8 * Math.abs(me.g) * dt && hard > b.struck) { b.struck = hard; b.struckX = ny * ny - nx * nx; b.struckY = -2 * nx * ny; }
    b.flatV += ((2 * hard) / me.r) * (ny * ny - nx * nx); b.skewV -= ((2 * hard) / me.r) * 2 * nx * ny; }

  // ---- touching something
  // How well it sticks there, m/s: its own stickiness times the ground's, and the ground's own, `tack`.
  const sticks = (on) => me.stick * read(on.stick, SURFACE) + (on.tack === undefined ? 0 : read(on.tack, TACK));
  // It runs into something that looks (nx, ny) its way, moves (ax, ay) and weighs M. Turns its speed and spin round. -> how fast it hit, 0: it was leaving already.
  // (me.away: m/s that it leaves with; 0: it stays)
  function contact(b, nx, ny, ax, ay, M, on, held) {
    const tx = ny, ty = -nx, inX = b.vx - ax, inY = b.vy - ay, vn = inX * nx + inY * ny;
    me.away = vn; if (!(vn < 0)) return 0;
    const e = Math.min(1, me.bounce * read(on.bounce, SURFACE)), glue = held * sticks(on), left = e * vn * e * vn - glue * glue, share = M === Infinity ? 1 : M / (M + me.m);
    // A hop so low that it would be down again a few steps later is none: it lies.
    me.away = left > 0 ? Math.sqrt(left) : 0; if (M === Infinity && me.away < 2 * Math.max(0, me.g * (top ? 0 : ny)) * dt) me.away = 0;
    const jn = (me.away - vn) * share;
    // The scrape: what touches is brought to the speed of what it touches, as far as the grip goes; that turns it too.
    const ut = inX * tx + inY * ty + (me.spins ? b.spin * me.r : 0), most = me.grip * read(on.grip, SURFACE) * (jn + (me.away ? 0 : glue));
    let j = -ut / (1 + me.spins + (M === Infinity ? 0 : me.m / M)); j = j > most ? most : j < -most ? -most : j;
    b.vx += jn * nx + j * tx; b.vy += jn * ny + j * ty; b.spin += (j * me.spins) / me.r;
    squash(b, -vn, nx, ny);
    b.surface = on === PLAIN ? b.surface : on;
    return -vn;
  }
  const holdsBy = (on) => { const s = sticks(on); return (s * s) / (2 * me.r); };     // m/s² that its stickiness bears: enough to pull it one radius away
  // What it stuck to keeps some of the speed it gets away with, or all of it.
  function loosen(b, glue) {
    if (glue > 0) { const v2 = b.vx * b.vx + b.vy * b.vy; if (v2 <= glue * glue) { b.vx = 0; b.vy = 0; return; } const k = Math.sqrt(1 - (glue * glue) / v2); b.vx *= k; b.vy *= k; }
    b.touch = FREE; b.on = false;
  }
  function wall(b, way) {                       // a step up in the ground, too high to roll over
    const on = (surfaceOf && surfaceOf(b.x + way * me.r, b)) || PLAIN, hard = contact(b, -way, 0, 0, 0, Infinity, on, 1);
    if (hard > b.landed) b.landed = hard;
    if (!me.away && sticks(on) > 0 && hangs(b, -way, 0, on)) { b.touch = STUCK; b.wallX = -way; b.wallY = 0; b.vx = 0; b.vy = 0; b.spin = 0; return true; }
    return false;
  }
  // Does it stay where it stuck, or does its weight take it off again?
  function hangs(b, nx, ny, on) {
    const glue = holdsBy(on), weight = top ? 0 : me.g, off = -weight * ny, along = Math.abs(weight * nx);
    return off <= glue && along <= me.grip * read(on.grip, SURFACE) * (glue - off);
  }

  // How much of its spin takes hold of the air: m/s at the rim, but never more than it flies itself.
  const rim = (b, u) => { const w = me.r * b.spin; return w === 0 ? 0 : (w * u) / (u + Math.abs(w)); };

  // ---- how it lies to the air
  // (tilt: how far its nose, `angle`, is above the way it flies. What is up as it sets out is its top, whichever side its nose is on, and stays its top until it touches something: so it can loop. face: 1, -1 with its nose to the left)
  function leans(b, ux, uy, u) {
    turnTo(b.angle); const cos = WAY.cos, sin = WAY.sin; if (!b.face || top) b.face = cos < 0 && !top ? -1 : 1; me.face = b.face; me.u = u;
    me.sin = u > 0 ? (me.face * (sin * ux - cos * uy)) / u : 0; me.cos = u > 0 ? (cos * ux + sin * uy) / u : 1;
  }
  // `b.drag += 0.1` on what `wing` made is a string and `b.lift *= 0.5` is NaN: both count as the normal number, so it has to be said.
  const odd = (v) => v !== v || (typeof v !== "number" && typeof v !== "function");
  function tell(b) {
    if (unfit) return; unfit = true; const k = odd(b.lift) ? "lift" : "drag";
    console.warn(`fried-body: ${k} has become ${typeof b[k] === "number" ? "NaN" : "a " + typeof b[k]}, so it counts as ${BODY[k][0]}. To change what wing() made, change the shape you gave it, as in ears.${k === "lift" ? "most" : "drag"} *= 1.1; a function can't be added to.`);
  }
  const given = (b, f, of) => (typeof f === "function" ? read(f(angleOf(me.sin, me.cos), me.u, b), of) : read(f, of));
  // Its tail turns it round to where it lies at `trim`, or, below 0, across the air as a plate turns itself, and its whirl keeps it from turning. What the turning needs is taken out of its way: air gives nothing.
  function turns(b) {
    const was = b.spin, holds = Math.abs(read(b.whirl, B.whirl)) * HOLDS * dt, tail = b.touch === GROUND ? 0 : read(b.tail, B.tail); let w = was, slows = 1 + holds;
    if (tail && me.u > 0) {
      turnTo(read(b.trim, B.trim)); const per = (me.rho * me.area * me.spins * me.u) / (2 * me.m), K = (per * tail * me.u) / me.r;
      w -= me.face * K * (K > 0 ? me.sin * WAY.cos - me.cos * WAY.sin : me.cos * (me.sin * WAY.cos - Math.abs(me.cos) * WAY.sin)) * dt; const calms = 4 * per * Math.abs(tail); slows += (K > 0 ? Math.min(calms, 2 * Math.sqrt(K)) : calms) * dt + (K > 0 ? K * dt * dt : 0);        // (as if it knew where it will be: so it doesn't swing past however stiff it is. A stiff one is held back no more than that takes, or it would be as slow as a soft one)
    }
    w /= slows;
    // (a tail makes it turn no faster than a tenth of what it has in its way is enough for: a very stiff one would use up the lot)
    if (tail > 0 && w * w > was * was) { const ux = b.vx - me.wx, uy = b.vy - me.wy, most = Math.max(was * was, ((ux * ux + uy * uy) * me.spins) / (10 * me.r * me.r)); if (w * w > most) w = Math.sign(w) * Math.sqrt(most); }
    const took = ((w * w - was * was) * me.r * me.r) / (2 * me.spins);
    if (took > 0) { const ux = b.vx - me.wx, uy = b.vy - me.wy, E = (ux * ux + uy * uy) / 2, k = took < E ? Math.sqrt(1 - took / E) : 0; if (!k) w = Math.sign(w) * Math.sqrt(was * was + (2 * E * me.spins) / (me.r * me.r)); b.vx = me.wx + ux * k; b.vy = me.wy + uy * k; }
    b.spin = w;
  }

  // ---- through the air: `T` seconds of the exact curve, up to the ground. -> the seconds left when it lies on it
  const gapAt = (b, t) => b.y + (b.vy - (me.g * t) / 2) * t - me.r - heightAt(b.x + b.vx * t);
  function fly(b, T) {
    let h = heightAt(b.x), t = 0, hit = false, hi = T;
    if (!heightOf) {                                           // flat: worked out
      if (!none) { const y0 = b.y - me.r; if (y0 + (b.vy - (me.g * T) / 2) * T < 0) { const D = b.vy * b.vy + 2 * me.g * Math.max(0, y0), q = b.vy < 0 ? -b.vy + Math.sqrt(Math.max(0, D)) : 0; t = q > 0 ? (2 * Math.max(0, y0)) / q : me.g > 0 ? (b.vy + Math.sqrt(Math.max(0, D))) / me.g : T; if (!(t < T)) t = T; hit = true; } }
    } else {
      const far = Math.abs(b.vx) * T, n = Math.min(PIECES, Math.max(1, Math.ceil(far / me.r))); let lo = 0;
      for (let i = 1; i <= n; i++) { hi = (T * i) / n; if (gapAt(b, hi) < 0) { hit = true; break; } lo = hi; }
      if (hit) { for (let i = 0; i < 48 && hi - lo > 1e-15; i++) { const mid = (lo + hi) / 2; if (mid <= lo || mid >= hi) break; if (gapAt(b, mid) < 0) hi = mid; else lo = mid; } t = lo; }
    }
    if (!hit) t = T;
    // (a step or a cliff's face, or the ground itself: what is there a hair further on?)
    let steep = 0; if (hit && heightOf) { h = heightAt(b.x + b.vx * hi); steep = h + me.r - (b.y + (b.vy - (me.g * t) / 2) * t); }
    b.x += b.vx * t; b.y += (b.vy - (me.g * t) / 2) * t; b.vy -= me.g * t;
    if (!hit) return 0;
    if (steep > 0.25 * me.r && b.vx !== 0) { if (wall(b, b.vx > 0 ? 1 : -1)) return 0; return T - t; }
    const s = slopeAt(b.x, me.r), L = Math.sqrt(1 + s * s), on = (surfaceOf && surfaceOf(b.x, b)) || PLAIN, belt = read(on.vx ?? 0, SPEED); if (belt) belted = true;
    const hard = contact(b, -s / L, 1 / L, belt / L, (belt * s) / L, Infinity, on, 1);
    if (hard > b.landed) b.landed = hard; stays(b, hard, 0);
    if (!me.away || !hard) { b.touch = GROUND; const vt = (b.vx + b.vy * s) / L; b.vx = vt / L; b.vy = (vt * s) / L; }
    return T - t;
  }

  // ---- on the ground: `T` seconds of rolling or sliding along it. -> the seconds left when it comes off
  function slide(b, T) {
    let s = slopeAt(b.x, me.r), L = Math.sqrt(1 + s * s), tx = 1 / L, ty = s / L, h = b.y - me.r;
    const on = (surfaceOf && surfaceOf(b.x, b)) || PLAIN, belt = read(on.vx ?? 0, SPEED), glue = holdsBy(on); if (belt) belted = true; b.surface = on === PLAIN ? b.surface : on;
    const v0 = b.vx * tx + b.vy * ty, vn = b.vy * tx - b.vx * ty, speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    // Does anything lift it? A wing does while it still lies on the ground, and so does whoever set its speed.
    const wing = (me.rho * me.area * (me.lift * speed + (b.vx < 0 ? -1 : 1) * read(b.curl, B.curl) * rim(b, speed)) * speed) / (2 * me.m), off = vn / T - me.g * tx + wing;
    if (off > glue) { b.touch = FREE; return T; }
    const press = (off < 0 ? -off : 0) + (off < 0 ? glue : glue - off), hold = me.grip * read(on.grip, SURFACE) * press * T, cost = me.roll * read(on.roll, SURFACE) * press * T;
    let v = v0 - me.g * ty * T; const ut = v - belt + (me.spins ? b.spin * me.r : 0); let j = -ut / (1 + me.spins); j = j > hold ? hold : j < -hold ? -hold : j;
    v = slowed(v + j - belt, cost) + belt; if (me.spins) b.spin = slowed(b.spin * me.r + j * me.spins, cost) / me.r;
    b.slip = Math.abs(v - belt + (me.spins ? b.spin * me.r : 0));
    const go = ((v0 + v) / 2) * T, n = Math.min(PIECES, Math.max(1, Math.ceil(Math.abs(go) / me.r))), t = T / n;
    b.vx = v * tx; b.vy = v * ty;
    if (go === 0) return 0;
    if (!heightOf) { b.x += go; b.y = me.r; return 0; }
    for (let i = 1; i <= n; i++) {
      const x = b.x + (go / n) * tx, to = heightAt(x), up = to - h, fall = b.y + (go / n) * ty - (glue * t * t) / 2;
      if (up > 0.25 * me.r && up > 4 * Math.abs(x - b.x) && (up > me.r || v * v < 2 * me.g * up)) { if (!wall(b, go > 0 ? 1 : -1)) { const vt = b.vx * tx + b.vy * ty; b.vx = vt * tx; b.vy = vt * ty; } return 0; }
      // The ground goes down faster than it falls: it comes off, over the crest or the edge.
      if (to + me.r < fall - Math.max(0, me.g) * tx * tx * t * t * 0.5 - 1e-9 * me.r) { b.x = x; b.y += (go / n) * ty; b.touch = FREE; return T - t * i; }
      b.x = x; b.y = to + me.r; h = to; s = slopeAt(x, me.r); L = Math.sqrt(1 + s * s); tx = 1 / L; ty = s / L; b.vx = v * tx; b.vy = v * ty;
    }
    return 0;
  }

  // What pushes it from outside, and turns it.
  function forced(b) {
    b.vx += ((read(b.forceX, B.forceX) + me.px) / me.m) * dt; b.vy += ((read(b.forceY, B.forceY) + me.py) / me.m) * dt;
    if (me.spins) b.spin += ((read(b.twist, B.twist) * me.spins) / (me.m * me.r * me.r)) * dt;
    mend(b);
  }

  const aslant = (b, turn, tilt) => { const a = b.angle - tilt - read(b.lies, B.lies); return a - Math.round(a / turn) * turn; };        // how far it is from lying on its nearest side
  // On top of the water it comes round to its nearest side as well, slowly, once it hardly spins.
  function rights(b) { const n = Math.round(read(b.sides, B.sides)); if (n < 2 || Math.abs(b.spin) > me.sways) return; const off = aslant(b, 6.283185307179586 / n, 0); b.angle += off / (1 + 0.6 * me.sways * dt) - off; }
  // Something with sides rolls over its corners, which costs, and lies down on one of them once it can't get over the next.
  function lies(b) {
    const n = Math.round(read(b.sides, B.sides)); if (n < 2 || !me.spins) return; turnTo(3.141592653589793 / n);
    const up = me.r * (1 - WAY.cos), v = b.vx * b.vx + b.vy * b.vy, turn = 6.283185307179586 / n; if (v * (1 + 1 / me.spins) > 2 * Math.max(0, me.g) * up) { me.roll += up / (turn * me.r); return; }
    const s = b.touch === GROUND ? slopeAt(b.x, me.r) : 0, L = Math.sqrt(1 + s * s), off = aslant(b, turn, s ? angleOf(s / L, 1 / L) : 0); b.angle -= off; b.angle += slowed(off, 3 * Math.sqrt(Math.max(0, me.g) / me.r) * dt); b.spin = 0; me.spins = 0;
  }

  function side(b) {
    forced(b);
    if (b.touch === STUCK) {
      const on = b.surface || PLAIN; if (b.vx * b.vx + b.vy * b.vy === 0 && hangs(b, b.wallX, b.wallY, on)) { const h = heightAt(b.x); if (b.y - me.r < h) b.y = h + me.r; b.on = true; return; }
      b.touch = FREE;
    }
    if (odd(b.lift) || odd(b.drag)) tell(b);
    const shaped = typeof b.lift === "function" || typeof b.drag === "function" || b.tail !== 0; me.u = 0; if (!shaped) { me.lift = read(b.lift, B.lift); me.drag = read(b.drag, B.drag); } else me.lift = 0;
    // Air: slows it by exactly what it should in this time, and turns its way without making it faster.
    if (me.rho > 0) {
      let ux = b.vx - me.wx, uy = b.vy - me.wy; const u = Math.sqrt(ux * ux + uy * uy), q = (me.rho * me.area * dt) / (2 * me.m);
      if (u > 0) {
        if (shaped) { leans(b, ux, uy, u); const l = given(b, b.lift, B.lift); me.drag = given(b, b.drag, B.drag); me.lift = typeof b.lift === "function" ? l * me.face * (me.cos < 0 ? -1 : 1) * (ux < 0 ? -1 : 1) : l; }     // (towards its top, tail first as well)
        const keep = 1 / (1 + q * me.drag * u); let k = b.touch === GROUND ? 0 : (q * ((ux < 0 ? -1 : 1) * me.lift * u + read(b.curl, B.curl) * rim(b, u))) / 2;
        k = k > 0.4 ? 0.4 : k < -0.4 ? -0.4 : k; const c = ((1 - k * k) / (1 + k * k)) * keep, s = ((2 * k) / (1 + k * k)) * keep, nx = ux * c - uy * s; uy = ux * s + uy * c; ux = nx;
        b.vx = ux + me.wx; b.vy = uy + me.wy;
      }
    }
    if (me.spins && (b.tail !== 0 || b.whirl !== 0)) turns(b);
    const h = heightAt(b.x); if (b.y - me.r < h) b.y = h + me.r;           // (put into the ground, or the ground came up: on top of it)
    if (me.wet > 0) swims(b);
    if (b.sides !== 0 && (b.touch === GROUND || steps - b.lain < 2)) lies(b); else if (b.sides !== 0 && b.wet > 0 && b.wet < 1) rights(b);
    mend(b); belted = false;
    const before = energyOf(b) + me.g * b.y; let T = dt;
    for (let i = 0; i < 8 && T > 1e-12; i++) { if (b.touch === STUCK) break; T = b.touch === GROUND ? slide(b, T) : fly(b, T); }
    const low = heightAt(b.x); if (b.y - me.r < low) b.y = low + me.r;
    // Nothing on the way gave it any energy: what is there too much is a slip of the arithmetic, and comes off.
    if (!belted) { const now = energyOf(b), over = now + me.g * b.y - before + b.owed; b.owed = 0;
      if (over > 0) { const k = over >= now ? 0 : Math.sqrt(1 - over / now); if (!k) b.owed = over - now; b.vx *= k; b.vy *= k; if (me.spins) b.spin *= k; } }     // (it stands still and hasn't got it: it owes it)
    b.angle += b.spin * dt; b.on = b.touch !== FREE;
    if (b.face && (b.landed || b.touch !== FREE)) b.face = 0;
    // (the whirl of a disc fades, and scrapes off where it touches the ground)
    if (b.whirl !== 0) { const lies = b.landed + (b.touch === GROUND ? Math.max(0, me.g) * dt : 0), w = read(b.whirl, B.whirl) / (1 + dt / read(b.fades, B.fades)); b.whirl = slowed(w, lies ? (4 * me.grip * read((b.surface || PLAIN).grip, SURFACE) * lies) / (3 * me.r) : 0); }
  }

  // ---- seen from above: it lies on the ground, its weight presses, and the ground holds it
  function dragNow(b) { const ux = b.vx - me.wx, uy = b.vy - me.wy; leans(b, ux, uy, Math.sqrt(ux * ux + uy * uy)); return given(b, b.drag, B.drag); }
  function above(b) {
    const w = me.g > 0 ? me.g : 0, on = (surfaceOf && surfaceOf(b.x, b.y, b)) || PLAIN, hill = slopeOf ? slopeOf(b.x, b.y) : null, gx = hill ? read(hill[0], SPEED) : 0, gy = hill ? read(hill[1], SPEED) : 0;
    const mu = me.grip * read(on.grip, SURFACE), k = (me.rho * me.area * (typeof b.drag === "function" ? dragNow(b) : read(b.drag, B.drag))) / 2, push = read(b.push, B.push), stop = read(b.brake, B.brake), rolls = me.roll * read(on.roll, SURFACE);
    forced(b);
    turnTo(b.angle); const cos = WAY.cos, sin = WAY.sin; b.surface = on === PLAIN ? b.surface : on;
    if (b.wheels) {
      let along = b.vx * cos + b.vy * sin, across = b.vx * sin - b.vy * cos;                  // forward, and to its right
      along += (push / me.m - w * (gx * cos + gy * sin)) * dt;
      const blow = along - (me.wx * cos + me.wy * sin), against = blow * along > 0;                 // the wind can push from behind
      if (!against) along -= Math.sign(blow) * Math.min(Math.abs(blow), ((k * blow * blow) / me.m) * dt);
      along = slowed(along, ((rolls * me.m * w + (against ? k * blow * blow : 0) + Math.min(mu * me.m * w, stop)) / me.m) * dt);
      across = slowed(across - w * (gx * sin - gy * cos) * dt, mu * w * read(b.side, B.side) * dt);
      b.slip = Math.abs(across); b.vx = along * cos + across * sin; b.vy = along * sin - across * cos;
    } else {
      b.vx += ((push / me.m) * cos - w * gx) * dt; b.vy += ((push / me.m) * sin - w * gy) * dt;
      const ux = b.vx - me.wx, uy = b.vy - me.wy, u = Math.sqrt(ux * ux + uy * uy), f = 1 / (1 + (k / me.m) * u * dt); b.vx = me.wx + ux * f; b.vy = me.wy + uy * f;
      const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), to = slowed(v, ((mu + rolls) * w + Math.min(mu * w, stop / me.m)) * dt), q = v > 0 ? to / v : 0; b.vx *= q; b.vy *= q; b.slip = to;
      if (me.spins) b.spin = slowed(b.spin, ((mu * w * 2) / 3 / me.r) * me.spins * dt);
    }
    mend(b); b.angle += b.spin * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.on = true;
  }

  const moves = (b) => !(rest > 0) || b.quiet < rest / 2;
  // ---- asleep: what has lain still for `rest` seconds isn't worked out until something happens to it
  // (what lies on it or beside it wakes as well, but only half: unless that one gets moving it wakes nobody and is soon asleep again. So a knock doesn't wake a whole heap)
  function stir(b, x, y) {
    const r = read(b.radius, B.radius);
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.asleep) { const dx = o.x - x, dy = o.y - y, R = 1.05 * (r + read(o.radius, B.radius)); if (dx * dx + dy * dy <= R * R) { o.asleep = false; o.quiet = rest / 2; } } }
  }
  function wake(b) { b.quiet = 0; if (b.asleep) { b.asleep = false; stir(b, b.endX, b.endY); } }
  // Does it sleep through this step? Asked before anything moves, when everything that happened to it since the last step is known.
  function sleeps(b) {
    const pushed = b.forceX || b.forceY || b.twist || b.push;
    if (b.asleep) { if (!(pushed || b.held || b.vx || b.vy || b.spin || b.x !== b.endX || b.y !== b.endY || b.angle !== b.endAngle)) return true; wake(b); return false; }
    if (!(rest > 0)) return false;                                // (only what the game put to sleep does)
    // (still: it lies on something and hasn't got away from where it was by a fiftieth of its size, a little more in a heap, however it trembles. In a heap round things turn on the spot for ever, one against the other: slower than 2 radians a second that is still)
    const far = b.radius * (steps - b.met < 4 ? 0.03 : 0.02), dx = b.x - b.stillX, dy = b.y - b.stillY;
    if (pushed || !(b.on || top || b.held || steps - b.met < 4) || (b.wet > 0 && b.wet < 1) || !(dx * dx + dy * dy <= far * far && Math.abs(b.angle - b.stillAngle) <= (steps - b.met < 4 ? 2 * Math.min(rest, 0.5) : 0.02)) || (b.soft && Math.abs(b.flatV) + Math.abs(b.skewV) > 0.5)) { if (b.quiet >= rest / 2) stir(b, b.stillX, b.stillY); b.quiet = 0; b.stillX = b.x; b.stillY = b.y; b.stillAngle = b.angle; return false; }
    if ((b.quiet += dt) < rest || b.held) return false;           // (what the game holds never sleeps, but what lies on it does)
    return rests(b);
  }
  function rests(b) {
    b.asleep = true; b.vx = b.vy = b.spin = b.landed = b.slip = b.owed = b.flatV = b.skewV = b.flattest = b.struck = b.stay = b.wasStay = b.waits = 0;
    b.wasX = b.endX = b.x; b.wasY = b.endY = b.y; b.wasAngle = b.endAngle = b.angle; b.wasWide = b.wide; b.wasSlant = b.slant; return true;
  }

  // ---- two of them: what each is where they touch, and what it is after its share of the blow
  const both = () => ({ x: 0.5, y: 0.5, vx: 0.5, vy: 0.5, w: 0.5, m: 1.5, g: 0.5, spins: 2.5, rim: 0.5, bounce: 0.5, grip: 0.5, stick: 0.5, glue: 0.5, E0: 0.5, E1: 0.5 }), A = both(), Z = both();     // w: 1 / its weight, 0 for one that is carried
  // Pushed into the ground it lies on top of it; into a wall, a step too high to be on top of, it isn't pushed.
  function raised(p, x) {
    let h = heightAt(p.x); const up = h + me.r - p.y; if (!(up > 0)) return;
    if (up > 0.25 * me.r) { const was = heightAt(x); if (was < h) { p.x = x; h = was; } } if (p.y - me.r < h) p.y = h + me.r;
  }
  // (up and down, as from left to right they are near already)
  const near = (a, b) => { const R = read(a.radius, B.radius) + read(b.radius, B.radius); return Math.min(a.y, a.wasY) - Math.max(b.y, b.wasY) <= R && Math.min(b.y, b.wasY) - Math.max(a.y, a.wasY) <= R; };
  function stood(p, o, t, left) {
    mend(p); take(p); where(p); const h = p.held || p.asleep; if (top) me.g = 0;
    o.x = p.wasX + (p.x - p.wasX) * t; o.y = p.wasY + (p.y - p.wasY) * t; o.w = h ? 0 : 1 / me.m; o.m = me.m; o.g = h ? 0 : me.g; o.spins = h ? 0 : me.spins; o.rim = me.spins ? p.spin * me.r : 0;
    o.vx = h ? read((p.x - p.wasX) / dt, SPEED) : p.vx; o.vy = h ? read((p.y - p.wasY) / dt, SPEED) : p.touch === FREE && !p.landed ? p.vy + me.g * left : p.vy;
    o.bounce = me.bounce; o.grip = me.grip; o.stick = me.stick; o.glue = p.touch === FREE ? 0 : sticks(p.surface || PLAIN); o.E0 = me.m * (energyOf(p) + me.g * p.y);
  }
  // Two that lie in each other and don't go further in are put side by side.
  function aside(p, o, deep, nx, ny) {
    if (!o.w || p.touch === STUCK) return; const x = p.x, y = p.y; take(p); p.x += deep * o.w * nx; p.y += deep * o.w * ny; mend(p);
    if (!top) { raised(p, x); if (p.y > y) p.owed = Math.max(p.owed, Math.min(160 * o.g * o.g * dt * dt, p.owed + Math.max(0, o.g * (p.y - y) - (o.g * o.g * dt * dt) / 2))); }
    p.endX = p.x; p.endY = p.y;
  }
  // (jx, jy): the kick it gets, j: the scrape in it, deep: how far it is taken out of the other
  function parts(p, o, jx, jy, j, deep, nx, ny, blow, left) {
    if (p.asleep) return; take(p); squash(p, blow * o.w, nx, ny); if (blow * (A.w + Z.w) > p.landed) p.landed = blow * (A.w + Z.w); if (p.held) return;
    p.vx = o.vx + jx * o.w; p.vy = o.vy + jy * o.w; if (me.spins) p.spin += (j * o.w * me.spins) / me.r;
    if (p.touch === STUCK || (p.touch === GROUND && p.vy > 0)) loosen(p, o.glue);
    if (p.touch === STUCK) { o.E1 = me.m * (energyOf(p) + o.g * p.y); return; }          // (not enough to take it off: it stays where it is)
    const G = p.touch === FREE ? o.g : 0, x = p.x; p.x = o.x + deep * o.w * nx + p.vx * left; p.y = o.y + deep * o.w * ny + (p.vy - (G * left) / 2) * left; p.vy -= G * left;
    mend(p); if (!top) raised(p, x);
    p.endX = p.x; p.endY = p.y; o.E1 = me.m * (energyOf(p) + o.g * p.y);
  }

  // For drawing only: its foot stays where it touched until it is flattest, `LONGEST` at most, and lets go over `LETS_GO`.
  // (stay: how much of the way up is held back, 0 to 1; base: how high above the ground what it landed on is)
  const LONGEST = 0.15, LETS_GO = 0.1;
  function stays(b, hard, base) { if (hard > 8 * Math.abs(me.g) * dt) { b.stay = 1; b.waits = LONGEST; b.base = base; } }

  // ---- its shape: two springs, one for wide and flat and one for leaning, so that a squash can lie in any direction
  function shape(b) {
    const soft = read(b.soft, B.soft), f = 6.283185307179586 * read(b.wobble, B.wobble), z = Math.min(1, f * dt * read(b.settle, B.settle)), q = (f * f * dt * dt) / 4;
    let flat = 0, skew = 0;
    if (!top) {
      if (b.touch === GROUND) flat = Math.min(1, Math.max(0, me.g) / (f * f * me.r));                                  // it sags under its own weight
      else if (b.touch === FREE) { const v2 = b.vx * b.vx + b.vy * b.vy, v = Math.sqrt(v2); if (v > 0) { const s = (0.35 * v) / (v + 4 * f * me.r) / v2; flat = s * (b.vx * b.vx - b.vy * b.vy); skew = s * 2 * b.vx * b.vy; } }     // drawn out along its way
    }
    const swing = (at, v, to) => (v * (1 - z - q) + dt * f * f * (to - at)) / (1 + z + q);
    let v = swing(b.flat, b.flatV, flat); b.flat = read(b.flat + ((b.flatV + v) * dt) / 2, ANY); b.flatV = read(v, ANY);
    v = swing(b.skew, b.skewV, skew); b.skew = read(b.skew + ((b.skewV + v) * dt) / 2, ANY); b.skewV = read(v, ANY);
    const k = soft / (1 + Math.sqrt(b.flat * b.flat + b.skew * b.skew)), a = b.flat * k;
    b.wide = a >= 0 ? 1 + a : 1 / (1 - a); b.tall = 1 / b.wide; b.slant = b.skew * k;
    // It has given way to the blow as far as it does when it stops going that way.
    b.flattest = 0; if (b.struck > 0 && !(b.flatV * b.struckX + b.skewV * b.struckY > 0)) { const deep = (b.flat * b.struckX + b.skew * b.struckY) * k; b.struck = 0; if (deep > 0) b.flattest = 1 + deep; }
    b.wasStay = b.stay; if (b.stay > 0) { b.waits = b.flattest || b.held ? 0 : b.waits - dt; if (!(b.waits > 0)) { b.waits = 0; b.stay = Math.max(0, b.stay - dt / LETS_GO); } }
  }

  const wayOf = { x: 1, y: 0 };
  function way(x, y, dx, dy) { x = read(x, ANY); y = read(y, ANY); const l = Math.sqrt(x * x + y * y); wayOf.x = l > 1e-9 ? x / l : dx; wayOf.y = l > 1e-9 ? y / l : dy; }

  const bodies = {
    view, gravity, air, windX, windY,
    /** Seconds in one step, and how many have gone by since the start. */
    stepTime: dt, get time() { return steps * dt; },
    /** All of them. */
    list,

    /** A body, there from the next step on: what isn't named is the normal one. A whole body can be handed in as well, and goes on where it was. */
    add(o = /** @type {any} */ ({})) {
      const b = blank();
      for (const k of Object.keys(o)) {
        if (!(k in KNOWN)) throw new TypeError(`add: a body has no ${k}; it has ${[...SPOT, ...Object.keys(BODY), "wheels", "held"].join(", ")}`);
        const v = o[k]; if (v === undefined) continue;
        if (typeof v === "function" && (k === "lift" || k === "drag")) { b[k] = v; continue; }
        if (typeof KNOWN[k] === "number" && (typeof v !== "number" || v !== v)) throw new TypeError(`add: ${k} is ${JSON.stringify(v)}; it is a number${BODY[k] ? `, normally ${BODY[k][0]}` : ""}`);
        b[k] = v;
      }
      if (!warned && (top ? b.tail || b.whirl : b.wheels || b.push || b.brake || b.side !== 1)) { warned = true; console.warn(`fried-body: ${top ? "tail and whirl do nothing seen from above" : "wheels, push, brake and side do nothing from the side"}`); }
      if (o.wasX === undefined) { b.wasX = b.endX = b.x; b.wasY = b.endY = b.y; b.wasAngle = b.endAngle = b.angle; }
      list.push(b); row.push(b); return b;
    },
    remove(b) { if (b.asleep) wake(b); const i = list.indexOf(b); if (i >= 0) { list.splice(i, 1); row.splice(row.indexOf(b), 1); } return i >= 0; },

    /** It is at (x, y) now and came from nowhere: nothing on the way there is met, and nothing is hit by it. `angle` if it is said. Its speed stays. For what a game moves while no steps are made, or puts somewhere else. */
    place(b, x, y, angle = b.angle) {
      if (b.asleep) wake(b); mend(b); b.x = b.wasX = b.endX = read(x, [b.x, ANY[1], ANY[2]]); b.y = b.wasY = b.endY = read(y, [b.y, ANY[1], ANY[2]]); b.angle = b.wasAngle = b.endAngle = read(angle, [b.angle, ANY[1], ANY[2]]);
      b.touch = FREE; b.on = false; b.landed = 0; b.owed = 0; b.stay = b.wasStay = b.waits = 0; b.face = 0; return b;
    },

    /** Puts it to sleep now, wherever it is, in the air as well: it stops, and is left out of the steps until something happens to it. */
    sleep(b) { if (b.held || b.asleep) return b; naps = true; pulled = bodies.gravity; take(b); mend(b); b.flat = b.skew = b.slant = 0; b.wide = b.tall = 1; b.quiet = rest; b.stillX = b.x; b.stillY = b.y; b.stillAngle = b.angle; rests(b); return b; },
    /** Wakes it, and what sleeps against it; without a body all of them: for when the ground, the wind or what `place` says has changed under them. */
    wake(b = /** @type {any} */ (null)) { if (b) wake(b); else for (const o of list) { o.asleep = false; o.quiet = 0; } },

    /** One step for all of them. */
    step() {
      if (naps && pulled !== bodies.gravity) { pulled = bodies.gravity; bodies.wake(); }
      for (let i = 0; i < list.length; i++) {
        const b = list[i]; if (naps && sleeps(b)) continue; mend(b); take(b);
        // (one that is held may have been carried since: then it came from where it was after the last step)
        const h = b.held; b.wasX = h ? b.endX : b.x; b.wasY = h ? b.endY : b.y; b.wasAngle = h ? b.endAngle : b.angle; b.wasWide = b.wide; b.wasSlant = b.slant; b.landed = 0; b.slip = 0;
        where(b); if (me.wet !== b.wet) b.wet = me.wet; if (h) { b.touch = FREE; b.on = false; b.owed = 0; } else if (top) above(b); else side(b);
        b.endX = b.x; b.endY = b.y; b.endAngle = b.angle; shape(b);
      }
      steps++;
    },

    /** Where it is `alpha` (0 to 1) of the way from the step before to this one: into `out`, for drawing. */
    at(b, alpha = 1, out = /** @type {any} */ ({})) {
      const a = alpha > 0 ? (alpha < 1 ? alpha : 1) : 0;
      out.x = b.wasX + (b.x - b.wasX) * a; out.y = b.wasY + (b.y - b.wasY) * a; out.angle = b.wasAngle + (b.angle - b.wasAngle) * a;
      out.wide = b.wasWide + (b.wide - b.wasWide) * a; out.tall = 1 / out.wide; out.slant = b.wasSlant + (b.slant - b.wasSlant) * a; return out;
    },

    /**
     * For drawing only: how high its foot is `alpha` of the way, as `at` has it, but held on what it landed on until it is flattest, and let go over a tenth of a second.
     * A body is flattest when it is on its way up again, so a pancake drawn where it is hangs in the air. Nothing of the body changes. As much of it as the body is `soft`.
     */
    foot(b, alpha = 1) {
      const a = alpha > 0 ? (alpha < 1 ? alpha : 1) : 0, y = b.wasY + (b.y - b.wasY) * a - read(b.radius, B.radius), stay = (b.wasStay + (b.stay - b.wasStay) * a) * read(b.soft, B.soft);
      if (!(stay > 0) || top) return y; const low = heightAt(b.wasX + (b.x - b.wasX) * a) + b.base; return low > -1e12 && low < y ? y - (y - low) * stay : y;
    },

    /** A kick, in newton-seconds: 8 on 4 kg is 2 m/s. */
    shove(b, jx, jy) {
      if (b.asleep) wake(b); take(b); b.waits = 0; b.vx += read(jx, ANY) / me.m; b.vy += read(jy, ANY) / me.m; mend(b);
      if (b.touch !== FREE) { const glue = sticks(b.surface || PLAIN), up = b.touch === STUCK ? 1 : b.vy; if (up > 0) loosen(b, glue); }
      return b;
    },

    /**
     * Hit by something swung. bat: { mass, length, sweet, bounce, grip, speed }; swing: { speed, at, dirX, dirY, faceX, faceY }. -> m/s that it gained.
     * Away from the sweet spot the bat turns in the hands instead: less of its weight is behind it.
     * `out` says what became of the bat: `speed` along its swing, below 0 when it springs back, `vx`, `vy`; and `hard` (m/s they met at), `kick` (N·s).
     */
    hit(b, bat = /** @type {any} */ ({}), swing = /** @type {any} */ ({}), out = /** @type {any} */ (null)) {
      take(b); where(b); mend(b);
      const long = read(bat.length, [0.85, 0.01, 1e3]), sweet = read(bat.sweet, [long * 0.7, 0.001, 1e3]), at = read(swing.at, [sweet, 0, long]), d = (at - sweet) / long;
      const heavy = read(bat.mass, [1, 0.001, 1e6]), M = heavy / (1 + 12 * d * d), swung = read(swing.speed ?? bat.speed, SPEED), speed = (swung * at) / sweet;
      way(swing.dirX, swing.dirY, 1, 0); const dirX = wayOf.x, dirY = wayOf.y, ax = dirX * speed, ay = dirY * speed; way(swing.faceX, swing.faceY, dirX, dirY);
      if (out) { out.speed = swung; out.vx = dirX * swung; out.vy = dirY * swung; out.hard = out.kick = out.share = 0; }
      const vx = b.vx, vy = b.vy, was = b.touch === FREE ? 0 : sticks(b.surface || PLAIN), on = b.surface;
      const hard = contact(b, wayOf.x, wayOf.y, ax, ay, M, bat, 0); if (!hard) return 0; if (b.asleep) wake(b);
      if (out) { out.share = me.m / (M + me.m); const jx = (b.vx - vx) * me.m, jy = (b.vy - vy) * me.m; out.vx -= jx / heavy; out.vy -= jy / heavy; out.speed = out.vx * dirX + out.vy * dirY; out.hard = hard; out.kick = Math.sqrt(jx * jx + jy * jy); }
      b.surface = on; b.owed = 0; b.waits = 0; mend(b); loosen(b, was); return Math.sqrt((b.vx - vx) * (b.vx - vx) + (b.vy - vy) * (b.vy - vy));
    },

    /**
     * Do two of them meet on their way in the last step? Then each gets its share: speed, spin and squash of both change, and neither is left inside the other.
     * Called for a pair after every step, one goes on pushing the other, as a boot or a bumper does. -> how hard, m/s, 0: they don't.
     * One that is held is as heavy as can be and moves the way it is carried. `out`: where (`x`, `y`), which way is off `a` (`nx`, `ny`), `hard`, `kick` (N·s).
     */
    meet(a, b, out = /** @type {any} */ (null)) {
      if (a === b || (a.held && b.held) || (a.asleep && b.asleep)) return 0;
      const ra = read(a.radius, B.radius), rb = read(b.radius, B.radius), R = ra + rb, x0 = b.wasX - a.wasX, y0 = b.wasY - a.wasY, dx = b.x - a.x - x0, dy = b.y - a.y - y0, over = x0 * x0 + y0 * y0 - R * R;
      if (over <= 0 && over > -1e-3 * R * R && dx === 0 && dy === 0 && a.vx === b.vx && a.vy === b.vy) return 0;
      let t = 0; if (over > 0) { const q = -(x0 * dx + y0 * dy), D = q * q - (dx * dx + dy * dy) * over; if (!(q > 0 && D >= 0)) return 0; t = over / (q + Math.sqrt(D)); if (!(t <= 1)) return 0; } else if (over === over) t = 1; else return 0;         // (they touched already: what counts is how they stand now)
      // (one that moves wakes one that sleeps; one that lies still itself only lies on it)
      if (naps) { if (a.asleep) { if (moves(b)) { a.asleep = false; a.quiet = rest / 2; } } else if (b.asleep && moves(a)) { b.asleep = false; b.quiet = rest / 2; } }
      const left = (1 - t) * dt; stood(a, A, t, left); stood(b, Z, t, left);
      let nx = Z.x - A.x, ny = Z.y - A.y; const d = Math.sqrt(nx * nx + ny * ny); if (d > 1e-9 * R) { nx /= d; ny /= d; } else { way(A.vx - Z.vx, A.vy - Z.vy, 0, 1); nx = wayOf.x; ny = wayOf.y; }
      if (naps || a.sides || b.sides) { if (ny > 0.5) b.lain = steps; else if (ny < -0.5) a.lain = steps; if (ny > 0.05) b.met = steps; else if (ny < -0.05) a.met = steps; }        // (wedged between two it is held by both, however steep)
      const tx = ny, ty = -nx, inX = Z.vx - A.vx, inY = Z.vy - A.vy, vn = inX * nx + inY * ny, both = A.w + Z.w; if (!(vn < 0)) { const deep = ((R - d - 1e-3 * R) * PUSH) / both; if (deep > 0) { aside(a, A, -deep, nx, ny); aside(b, Z, deep, nx, ny); } return 0; }
      // As off the ground, with the bounce and the grip between the two of theirs, and with what weight both have.
      const e = Math.sqrt(A.bounce * Z.bounce), glue = Math.max(A.stick, Z.stick), gone = e * vn * e * vn - glue * glue, lies = 4 * Math.max(A.g, Z.g, 0) * dt; let away = gone > 0 ? Math.sqrt(gone) : 0; if (away < lies / 2) away = 0;
      const jn = (away - vn) / both, most = Math.sqrt(A.grip * Z.grip) * jn; let j = -(inX * tx + inY * ty + Z.rim + A.rim) / (A.w * (1 + A.spins) + Z.w * (1 + Z.spins)); j = j > most ? most : j < -most ? -most : j;
      const jx = jn * nx + j * tx, jy = jn * ny + j * ty, deep = (Math.max(0, R - d - 1e-3 * R) * PUSH) / both;
      parts(a, A, -jx, -jy, j, -deep, nx, ny, -vn / both, left); parts(b, Z, jx, jy, j, deep, nx, ny, -vn / both, left);
      if (!away) { if (ny > 0.5) b.on = true; else if (ny < -0.5) a.on = true; }
      // (put next to each other they may lie higher than they were: that isn't for nothing. What it fell in this step alone it may rise; a little more may be owed, and no more, or a thing out of a heap couldn't get going)
      if (A.w && Z.w) {
        const ux = b.vx - a.vx, uy = b.vy - a.vy, moving = (ux * ux + uy * uy) / (2 * both), extra = A.E1 + Z.E1 - A.E0 - Z.E0;
        if (extra > 0) { const k = extra < moving ? 1 - Math.sqrt(1 - extra / moving) : 1, kx = (ux * k) / both, ky = (uy * k) / both; a.vx += kx * A.w; a.vy += ky * A.w; b.vx -= kx * Z.w; b.vy -= ky * Z.w; if (extra > moving && !top) { const owed = Math.max(0, (extra - moving) / (A.m + Z.m) - (lies * lies) / 32), most = 10 * lies * lies; a.owed = Math.max(a.owed, Math.min(most, a.owed + owed)); b.owed = Math.max(b.owed, Math.min(most, b.owed + owed)); } }
      }
      if (out) { out.x = A.x + nx * ra; out.y = A.y + ny * ra; out.nx = nx; out.ny = ny; out.hard = -vn; out.kick = Math.sqrt(jx * jx + jy * jy); }
      return -vn;
    },

    /**
     * `meet` for all of them, each with each: once after a step. `each(a, b, out)` is called for every two that met. -> how many did.
     * `may(a, b)` is asked first about every two that are near each other: what it says no to pass through each other.
     */
    meetAll(each = /** @type {any} */ (null), may = /** @type {any} */ (null)) {
      const n = row.length; let met = 0; if (edges.length < n) edges = new Float64Array(n * 2);
      // (sorted by where each begins from the left, so that only neighbours are looked at; it was nearly sorted at the step before)
      for (let i = 0; i < n; i++) { const b = row[i], x = (b.wasX < b.x ? b.wasX : b.x) - read(b.radius, B.radius); let k = i; while (k > 0 && edges[k - 1] > x) { edges[k] = edges[k - 1]; row[k] = row[k - 1]; k--; } edges[k] = x; row[k] = b; }
      // (twice from the side, where they lie on each other)
      for (let pass = 0; pass < (top || (pass && !met) ? 1 : 2); pass++) for (let i = 0; i < n - 1; i++) {
        const a = row[i], end = (a.wasX > a.x ? a.wasX : a.x) + read(a.radius, B.radius);
        for (let k = i + 1; k < n && edges[k] <= end; k++) if ((!may || (near(a, row[k]) && may(a, row[k]))) && bodies.meet(a, row[k], told)) { met++; if (each) { each(a, row[k], told); if (row.length !== n) return met; } }
      }
      return met;
    },

    /** Squashes it, as a landing at `hard` m/s does on something that looks (nx, ny) its way: for what a game lets it hit by itself. Its speed stays. Its `foot` waits no longer, as after a `shove`. */
    dent(b, hard, nx = 0, ny = 1) { if (b.asleep) wake(b); take(b); b.waits = 0; way(nx, ny, 0, 1); squash(b, read(hard, SPEED), wayOf.x, wayOf.y); return b; },

    /**
     * Gives it another weight, and the size that goes with it, as `split` and `join` do: the radius goes with the square root. The place where it touches stays.
     * Its speed stays too, as if what came or went flew along with it. `moving`, { vx, vy }: what came on, or went off, had that speed; then momentum is kept: goo that lay still slows it, goo squirted out backwards drives it on.
     */
    weigh(b, mass, moving = /** @type {any} */ (null)) {
      if (b.asleep) wake(b);
      take(b); mend(b); const r = me.r, M = typeof mass === "number" && mass === mass ? read(mass, B.mass) : me.m; b.mass = M; b.radius = read(r * Math.sqrt(M / me.m), B.radius);
      if (moving) { const k = me.m / M; b.vx = b.vx * k + read(moving.vx ?? 0, SPEED) * (1 - k); b.vy = b.vy * k + read(moving.vy ?? 0, SPEED) * (1 - k); mend(b); }
      if (!top && b.touch !== FREE) { const stuck = b.touch === STUCK; b.x += stuck ? b.wallX * (b.radius - r) : 0; b.y += (stuck ? b.wallY : 1) * (b.radius - r); }
      return b;
    },

    /** Did it touch this box anywhere on its way in the last step? box: { x, y, w, h }, x and y its middle. Then `out` says where and which way is off it. */
    crosses(b, box, out = /** @type {any} */ ({})) {
      const R = read(b.radius, B.radius), hx = box.w / 2 + R, hy = box.h / 2 + R, x0 = b.wasX - box.x, y0 = b.wasY - box.y, dx = b.x - b.wasX, dy = b.y - b.wasY;
      let t = 0, nx = 0, ny = 0;
      if (Math.abs(x0) <= hx && Math.abs(y0) <= hy) {                     // it was there already: that counts while it goes further in
        const ox = hx - Math.abs(x0), oy = hy - Math.abs(y0); if (ox < oy) nx = x0 < 0 ? -1 : 1; else ny = y0 < 0 ? -1 : 1;
        if (!(dx * nx + dy * ny < 0)) return false;
        out.x = b.wasX + nx * ox; out.y = b.wasY + ny * oy;
      } else {
        const ax = dx ? ((dx > 0 ? -hx : hx) - x0) / dx : Math.abs(x0) <= hx ? -Infinity : Infinity, ay = dy ? ((dy > 0 ? -hy : hy) - y0) / dy : Math.abs(y0) <= hy ? -Infinity : Infinity;
        const zx = dx ? ((dx > 0 ? hx : -hx) - x0) / dx : Infinity, zy = dy ? ((dy > 0 ? hy : -hy) - y0) / dy : Infinity;
        t = Math.max(ax, ay); if (!(t >= 0 && t <= 1 && t <= Math.min(zx, zy))) return false;
        if (ax > ay) nx = dx > 0 ? -1 : 1; else ny = dy > 0 ? -1 : 1;
        out.x = b.wasX + dx * t; out.y = b.wasY + dy * t;
      }
      out.nx = nx; out.ny = ny; out.left = (1 - t) * dt;
      // (a box that moves says so itself, with `vx`, `vy` and `mass`; what the box before said is taken off again. What the game wrote into `out` stays)
      if (box.vx !== undefined || box.vy !== undefined || box.mass !== undefined) { out.vx = box.vx ?? 0; out.vy = box.vy ?? 0; out.mass = box.mass ?? Infinity; out.moves = true; } else if (out.moves) { out.vx = out.vy = 0; out.mass = Infinity; out.moves = false; }
      return true;
    },

    /** Bounces it off something there: `at` as `crosses` fills it, with `vx`, `vy` and `mass` of its own if it moves. -> how hard, m/s. */
    strike(b, at, surface = /** @type {any} */ (PLAIN)) {
      if (b.asleep) wake(b); take(b); where(b); mend(b); way(at.nx, at.ny, 0, 1); const nx = wayOf.x, ny = wayOf.y, on = surface || PLAIN;
      if (at.x !== undefined) { b.x = read(at.x, ANY); b.y = read(at.y, ANY); }
      const hard = contact(b, nx, ny, read(at.vx ?? 0, SPEED), read(at.vy ?? 0, SPEED), read(at.mass, MASS), on, 1), left = read(at.left, [0, 0, dt]);
      if (hard > b.landed) b.landed = hard; if (!top && ny > 0.5) stays(b, hard, b.y - me.r - heightAt(b.x));
      b.touch = FREE; b.on = !me.away && ny > 0.5;
      if (hard && !me.away && sticks(on) > 0 && hangs(b, nx, ny, on)) { b.touch = STUCK; b.wallX = nx; b.wallY = ny; b.vx = 0; b.vy = 0; b.spin = 0; b.on = true; return hard; }
      // What is left of the step it goes on with its new speed.
      const G = me.away && !top ? me.g : 0; b.x += b.vx * left; b.y += (b.vy - (G * left) / 2) * left; b.vy -= G * left;
      if (!top) { const h = heightAt(b.x); if (b.y - me.r < h) b.y = h + me.r; }
      mend(b); b.endX = b.x; b.endY = b.y; return hard;
    },

    /**
     * Two of it: `share` of its weight becomes the new one, and `apart` m/s lie between them along (dirX, dirY). -> the new one.
     * Their radius goes with the square root of the weight, so that they cover as much of the picture as before; `size: false` leaves it.
     */
    split(b, { share = 0.5, apart = 2, dirX = 0, dirY = 1, size = true } = {}) {
      const s = read(share, [0.5, 0.001, 0.999]), v = read(apart, SPEED); if (b.asleep) wake(b); take(b); way(dirX, dirY, 0, 1);
      const c = Object.assign(blank(), b); list.push(c); row.push(c);
      c.mass = me.m * s; b.mass = me.m * (1 - s); if (size) { c.radius = me.r * Math.sqrt(s); b.radius = me.r * Math.sqrt(1 - s); }
      for (const k of ["forceX", "forceY", "twist", "push", "brake"]) { c[k] = b[k] * s; b[k] *= 1 - s; }
      c.vx += wayOf.x * v * (1 - s); c.vy += wayOf.y * v * (1 - s); b.vx -= wayOf.x * v * s; b.vy -= wayOf.y * v * s;
      b.touch = c.touch = FREE; b.on = c.on = false; return c;
    },

    /** The other way: `b` goes into `a` and is gone; `a` keeps what it is made of. Weight, momentum and spin are both of theirs, and so is the place. */
    join(a, b, { size = true } = {}) {
      if (a === b || !list.includes(a) || !list.includes(b)) throw new Error("join: it takes two bodies that are both in the list");
      if (a.asleep) wake(a); if (b.asleep) wake(b); take(b); const m2 = me.m, r2 = me.r, L2 = me.spins ? (me.m * me.r * me.r * b.spin) / me.spins : 0; let E = me.m * energyOf(b);
      take(a); const m1 = me.m, M = m1 + m2, k = m2 / M, L1 = me.spins ? (me.m * me.r * me.r * a.spin) / me.spins : 0, R = size ? Math.sqrt(me.r * me.r + r2 * r2) : me.r; E += me.m * energyOf(a);
      const dx = b.x - a.x, dy = b.y - a.y, dvx = b.vx - a.vx, dvy = b.vy - a.vy;
      a.x += dx * k; a.y += dy * k; a.vx += dvx * k; a.vy += dvy * k; a.mass = M; a.radius = R;
      for (const n of ["forceX", "forceY", "twist", "push", "brake"]) a[n] = read(a[n], B[n]) + read(b[n], B[n]);
      if (me.spins) {
        // (all the turning there was, that of the one about the other included; but never more of it than there was energy for)
        const I = (M * R * R) / me.spins, spare = Math.max(0, E - (M * (a.vx * a.vx + a.vy * a.vy)) / 2), most = Math.sqrt((2 * spare) / I), w = (L1 + L2 + m1 * k * (dx * dvy - dy * dvx)) / I;
        a.spin = w > most ? most : w < -most ? -most : w;
      }
      if (!top) { const h = heightAt(a.x); if (a.y - R < h) a.y = h + R; }
      a.touch = FREE; a.on = a.on || b.on; a.owed = 0; mend(a); bodies.remove(b); return a;
    },

    /**
     * How much of its weight the air could hold right now, at the best angle its `lift` has: 1 is all of it, 0 a brick, Infinity where nothing pulls it down.
     * Whether a glide is one at all: over 1 for 0.12 s it is, under 0.8 for 0.2 s it is over. Asked every step it doesn't flicker then.
     */
    carries(b) {
      take(b); where(b); if (top || !(me.g > 0)) return Infinity;
      const ux = b.vx - me.wx, uy = b.vy - me.wy, u2 = ux * ux + uy * uy, u = Math.sqrt(u2), f = b.lift; let most = 0, best = 0; if (!(u > 0 && me.rho > 0)) return 0;
      if (typeof f !== "function") most = Math.max(0, read(f, B.lift));
      else for (let round = 0; round < 2; round++) { const from = round ? best - QUARTER / 24 : 0, by = round ? QUARTER / 192 : QUARTER / 24; for (let i = 0; i <= (round ? 16 : 24); i++) { const c = read(f(from + i * by, u, b), B.lift); if (c > most) { most = c; if (!round) best = i * by; } } }
      return (me.rho * me.area * most * u2) / (2 * me.m * me.g);
    },

    /** Joules: moving, spinning and being high up (from y = 0). */
    energy(b) { take(b); where(b); return me.m * (energyOf(b) + (top ? 0 : me.g * b.y)); },
  };
  return bodies;
}
