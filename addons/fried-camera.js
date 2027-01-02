// fried-camera.js -- optional addon: a camera that glides, for a game in 3D or on a flat map.
//
// Somebody holds the camera for you: you say what should be in the picture,
// and they walk there, without a jolt, and stand still when they're told. This
// is where the eye is and how it moves. Fingers, mouse and keys are the other
// half, fried-camera-hands.js.
//
//   import { createGameCamera } from "./fried-camera.js";
//   const cam = createGameCamera({ near: 6, far: 400, away: 80, tilt: 50 });
//   cam.size(width, height);                          // the picture's box, in CSS pixels
//   cam.go({ x: 10, z: -40 }, { away: 20 });          // glide there
//   cam.follow(ship, { away: 15 });                   // and stay with what moves
//   cam.frame([ship, other], { pad: 20 });            // all of them in the picture
//   cam.room({ bottom: 180 });                        // a panel covers that much: the middle moves up
//   cam.shake(0.6, { x, z });                         // a blast, weaker from further off
//   cam.back();                                       // to where it was before
//   // each picture:
//   if (cam.step(seconds)) renderer.render(grid, { camera: cam.camera, meshes });
//
// What it stands on: a spot it looks at (`x`, `y`, `z`), how far it is from it
// (`away`), which way round it stands (`yaw`, degrees, 0 in front, as
// orbitCamera has it) and how high over it (`tilt`: 90 straight down, 20 low
// over the ground). Zooming changes `away`, by shares of it, so a zoom feels
// the same close up as far out.
//
// Every move is worked out from the time that has passed and not added up
// picture by picture: it is the same at 20 pictures a second as at 144. And
// whatever is asked for while it moves is taken up at the speed it has.
//
// It costs nothing while it rests: step() then answers false before it has
// worked anything out, and a game need not draw either. `camera` is the same
// object in every picture, and no step makes anything new.
//
// A flat map: `flat: "up"` (y grows up the screen, as on fried-atlas) or
// "down" (as on a sheet of characters). Its places are { x, y }, `near` and
// `far` say how many CSS pixels go into 1 of the map, and the rest is the same.
//
// Plain data, no page: runs in Node.

const RAD = Math.PI / 180;
// What moves, each a number in a row of them: the spot looked at (its height over the ground), the log of how far off it is, the two
// angles and the opening angle, how far the middle is moved aside for a panel, and the place on the screen that is held on to.
const X = 0, Y = 1, Z = 2, A = 3, W = 4, T = 5, F = 6, SX = 7, SY = 8, PX = 9, PY = 10, ALL = 11;
// How long each way of moving takes to come within a third of where it goes, in seconds.
const HAND = 0.035, WHEEL = 0.09, HOME = 0.13, ROOM = 0.14, KEYS = 0.11;
const STOP = 20;                                        // what runs on comes to a stop as if it were always this much slower (CSS pixels a second), and doesn't creep
const SOFT = 0.2;                                       // how far past its ends a zoom can be pulled: about a fifth
const FLAT = 1000;                                      // (flat: an eye so far up that a pixel is 1 / unit)
const RHO = 1;                                          // how readily a long way is flown higher up
const SLACK = 0.12;                                     // how much further a zoom has to go for the detail to change back
const BEATS = 12;                                       // steps a second at 8-bit
const SHAKEN = 0.035;                                   // how much of the picture's height the hardest blow throws it

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Past an end it goes on ever more slowly, and never further than `m`. And back: which pull shows as v.
const soften = (v, lo, hi, m) => (v > hi ? hi + m * (1 - Math.exp((hi - v) / m)) : v < lo ? lo - m * (1 - Math.exp((v - lo) / m)) : v);
const unsoften = (v, lo, hi, m) => (v > hi ? hi - m * Math.log(Math.max(1e-3, 1 - (v - hi) / m)) : v < lo ? lo + m * Math.log(Math.max(1e-3, 1 - (lo - v) / m)) : v);
// Starts soon and lands slowly, with no jolt at either end.
const easeAt = (t) => { const u = 1 - (1 - t) * Math.sqrt(1 - t); return u * u * u * (u * (6 * u - 15) + 10); };
// What is left of the speed it had at the start: 1 of it at first, nothing at the end.
const carry = (t) => t * (1 - t) * (1 - t) * (1 - t) * (1 + 3 * t);
const num = (v, name) => { if (!Number.isFinite(v)) throw new TypeError(`fried-camera: ${name} is a number, and got ${JSON.stringify(v)}`); return v; };

/**
 * near, far: how close and how far it goes (flat: CSS pixels to 1 of the map, near being the more). tilt: 90 is straight down. low, high: how far it can be
 * tilted. lean: how many degrees lower it stands at its nearest than at its farthest, so that close up is seen from the side. within: the land it stays over,
 * [x0, z0, x1, z1] (flat: [x0, y0, x1, y1], as atlas.box), or (wide) => that, for how much of the world the picture is wide. inside: 1 keeps the edge of that out of the picture, 0 lets the middle go up to it.
 * ground: how high the land is, a number or (x, z) => number, and clear: how far above it the eye stays. pick: what lies under a place on the
 * screen, (px, py) => how far off it is (fried-mesh's `depth`) or { x, y, z } or null, so that a zoom goes to a mast and not to the water behind it.
 * hand, fling: seconds: how closely it follows a finger (0: exactly), and how long it runs on when let go (0: not at all). calm: for who asks for less motion:
 * nothing runs on or shakes, and `go` is there at once. smooth: a fried-smooth setting: at 8-bit the picture moves twelve times a second. null: with every one.
 * @param {any} [options]
 */
export function createGameCamera(options = {}) {
  const { flat = null, x = 0, y = undefined, z = 0, away, unit, yaw = 0, tilt = 50, fov = 40, width = 360, height = 640, ...rest } = options;
  const set = /** @type {any} */ ({ near: flat ? 40 : 2, far: flat ? 0.5 : 400, low: 8, high: 89, lean: 0, within: null, inside: 0, ground: 0, clear: 0, pick: null, hand: HAND, fling: 0.32, calm: false, smooth: null });
  for (const k of Object.keys(rest)) if (!(k in set)) throw new TypeError(`createGameCamera: there is no option "${k}". There are: ${["flat", "x", "y", "z", "away", "unit", "yaw", "tilt", "fov", "width", "height", ...Object.keys(set)].join(", ")}.`);
  Object.assign(set, rest);
  if (flat !== null && flat !== "up" && flat !== "down") throw new TypeError(`createGameCamera({ flat }): "up" or "down", which way y grows on the map, and got ${JSON.stringify(flat)}.`);
  const sign = flat === "up" ? -1 : 1;

  const now = new Float64Array(ALL), goal = new Float64Array(ALL), from = new Float64Array(ALL), was = new Float64Array(ALL), vel = new Float64Array(ALL), start = new Float64Array(ALL), vel0 = new Float64Array(ALL), tau = new Float64Array(ALL).fill(HAND), try_ = new Float64Array(ALL);
  // Where the eye is, worked out from those: the eye (0), ahead (3), right (6), up (9), pixels across and down for a slope of 1 (12, 13), how far off (14), the spot (15).
  const P = new Float64Array(18), Q = new Float64Array(18), G = new Float64Array(3), ray = new Float64Array(3), lim = new Float64Array(4), rates = new Float64Array(5);
  let wide = width, high = height, stretch = 1, drawn = NaN, touched = true, fresh = true, moving = false;
  let anchored = false, held = false, reach = 3, lift0 = 0, height0 = 0, off0 = 0, a0 = 0;                      // what is held on to
  let flying = false, rise = true, long = 1, /** @type {any} */ done = null;                      // on the way somewhere
  let /** @type {any} */ who = null, steering = false;                                                   // whom it goes along with
  const gone = /** @type {any[]} */ ([]), sides = { top: 0, right: 0, bottom: 0, left: 0 };
  let last = /** @type {number | null} */ (null);
  // (Numbers that change in every step stand in a row: as plain variables each would be made anew.) The clock, how hard it shakes, for how long, since when.
  const C = new Float64Array(6), CLOCK = 0, BLOW = 1, LASTS = 2, TREMOR = 3, WAY = 4, RUN = 5; C[LASTS] = 0.3;
  const camera = { pos: [0.5, 0.5, 0.5], look: [0.5, 0.5, 0.5], fov: 40.5 }, spot = { x: 0.5, y: 0.5, depth: 0.5, unit: 0.5 }, place = { x: 0.5, y: 0.5, z: 0.5 }, corner = { x: 0.5, y: 0.5, unit: 0.5 };

  const cam = {
    /** `{ pos, look, fov }`, as fried-mesh, fried-card, fried-march, fried-board and the rest take it. Always the same object. */
    camera,
    /** What goes on before each step: fried-camera-hands sets it. */
    before: /** @type {(() => void) | null} */ (null),
    step, tick, size, go, put, follow, letGo, frame, room, shake, back, view, zoomBy, zoomTo, turnBy, steer, hold, grab, pull, drop, project, under, sees, stage, edge, toMap,
    /** What it looks at just now. */
    get x() { return now[X]; }, get y() { return flat ? now[Z] * sign : groundAt(now[X], now[Z]) + now[Y]; }, get z() { return flat ? 0 : now[Z]; },
    /** How far off the eye is from that. */
    get away() { return Math.exp(now[A]); },
    /** How many CSS pixels go into 1 of the world there: what the detail of a thing should go by. */
    get unit() { return perUnit(now); },
    /** How much of the world the picture is wide there. */
    get wide() { return wide / (perUnit(now) * stretch); },
    /** 0 at its farthest, 1 at its nearest, in steps that feel alike. */
    get zoom() { return zoomOf(now[A]); },
    get yaw() { return wrap(now[W]); }, get tilt() { return tiltOf(now); }, get fov() { return now[F]; },
    get width() { return wide; }, get height() { return high; }, get flat() { return flat; },
    /** Whether it is on its way or was moved in the last step. */
    get moving() { return moving; },
    /** Whether it is on its way to where `go`, `frame` or `follow` sent it. */
    get going() { return flying; },
    /** Whom it goes along with, or null. */
    get following() { return who ? who.thing : null; },
    /** Whether it stays with them when it is pulled, and turns round them instead. */
    get keeps() { return !!who && who.keep; },
  };
  for (const k of Object.keys(set)) Object.defineProperty(cam, k, { enumerable: true, get: () => set[k], set: (v) => { check(k, v); set[k] = v; if (k !== "pick" && k !== "calm" && k !== "hand" && k !== "fling") { settleIn(); touched = true; } } });
  for (const k of Object.keys(set)) check(k, set[k]);
  if (flat ? !(set.near > set.far && set.far > 0) : !(set.far > set.near && set.near > 0)) throw new RangeError(`createGameCamera: ${flat ? "on a flat map near is more pixels than far" : "near is less than far"}, both more than 0, and got near ${set.near} and far ${set.far}.`);
  now[F] = flat ? 2 * Math.atan(0.5) / RAD : num(fov, "fov"); now[W] = num(yaw, "yaw"); now[A] = (lnNear() + lnFar()) / 2; now[T] = flat ? 90 : 0; goal.set(now);
  aim({ x, y, z }, { away, unit, tilt: flat ? undefined : tilt }); limit(goal, false); now.set(goal); was.set(goal); derive();
  return cam;

  function check(k, v) {
    if (k === "within") {
      if (v !== null && typeof v !== "function" && !(v && v.length === 4 && v[2] >= v[0] && v[3] >= v[1])) throw new TypeError(`fried-camera: within is [least x, least ${flat ? "y" : "z"}, most x, most ${flat ? "y" : "z"}], a function that gives that for how much of the world the picture is wide, or null, and got ${JSON.stringify(v)}`);
    } else if (k === "ground") {
      if (typeof v !== "function") num(v, k);
    } else if (k === "pick") { if (v !== null && typeof v !== "function") throw new TypeError("fried-camera: pick is a function (px, py) or null"); } else if (k !== "calm" && k !== "smooth") num(v, k);
  }

  // ---- small sums
  function lnNear() { return Math.log(flat ? FLAT / set.near : set.near); }
  function lnFar() { return Math.log(flat ? FLAT / set.far : set.far); }
  function wrap(a) { const d = ((a % 360) + 540) % 360 - 180; return d === -180 ? 180 : d; }
  function zoomOf(a) { const n = lnNear(), f = lnFar(); return f > n ? clamp01((f - a) / (f - n)) : 0; }
  function leanAt(a) { if (!set.lean) return 0; const s = zoomOf(a); return set.lean * s * s * (3 - 2 * s); }
  function tiltOf(c) { return flat ? 90 : clamp(c[T] - leanAt(c[A]), set.low, Math.min(89.7, set.high)); }
  function groundAt(gx, gz) { const g = set.ground; if (typeof g === "number") return g; const v = g(gx, gz); return Number.isFinite(v) ? v : 0; }
  // (Pixels to a slope of 1, down the picture. Flat: always as many, so that a phone that is turned keeps its zoom.)
  function slope(c) { return flat ? FLAT : high / 2 / Math.tan(c[F] * RAD / 2); }
  function perUnit(c) { return slope(c) * Math.exp(-c[A]); }

  // Where the eye is for a row of those numbers.
  function pose(c, out) {
    const a = Math.exp(c[A]), sy = Math.sin(c[W] * RAD), cy = Math.cos(c[W] * RAD), down = slope(c), across = down * stretch, kx = c[SX] / across, ky = c[SY] / down;
    const ax = c[X], az = c[Z], ay = flat ? 0 : groundAt(ax, az) + c[Y]; let low = tiltOf(c);
    for (let n = 0; n < 3; n++) {
      const st = flat ? 1 : Math.sin(low * RAD), ct = flat ? 0 : Math.cos(low * RAD), f0 = -sy * ct, f1 = -st, f2 = -cy * ct, u0 = -sy * st, u1 = ct, u2 = -cy * st;
      out[3] = f0; out[4] = f1; out[5] = f2; out[6] = cy; out[7] = 0; out[8] = -sy; out[9] = u0; out[10] = u1; out[11] = u2;
      out[0] = ax - a * (f0 + cy * kx - u0 * ky); out[1] = ay - a * (f1 - u1 * ky); out[2] = az - a * (f2 - sy * kx - u2 * ky);
      if (flat || !(set.clear > 0) || n === 2) break;
      // (Under the ground or in the waves: it stands higher, and looks down on the same spot.)
      const need = groundAt(out[0], out[2]) + set.clear, short = need - out[1]; if (!(short > 1e-9)) break;
      const s = (a * st + short) / a, most = Math.min(89.7, set.high); low = s < 1 ? Math.min(most, Math.asin(s) / RAD) : most;
    }
    out[12] = across; out[13] = down; out[14] = a; out[15] = ax; out[16] = ay; out[17] = az;
  }
  // The way from the eye through a place on the screen: 1 along ahead.
  function rayOf(E, px, py) {
    const u = (px - wide / 2) / E[12], v = (high / 2 - py) / E[13]; ray[0] = E[3] + E[6] * u + E[9] * v; ray[1] = E[4] + E[10] * v;
    ray[2] = E[5] + E[8] * u + E[11] * v;
  }
  // How far along it a level is, no more than `most`. (Towards the horizon it is ever further, and above it never.)
  function meets(E, level, most) { const d = (level - E[1]) / ray[1]; return d > 0 && d < most ? d : most; }

  // The land it may look at, for how close it is now.
  function bounds(c) {
    const b = typeof set.within === "function" ? set.within(wide / (perUnit(c) * stretch)) : set.within; if (!b) return false; let w = 0, h = 0;
    if (set.inside > 0) {
      const u = perUnit(c), a = wide / 2 / (u * stretch) * set.inside, d = high / 2 / u * set.inside, sy = Math.abs(Math.sin(c[W] * RAD)), cy = Math.abs(Math.cos(c[W] * RAD));
      w = a * cy + d * sy; h = a * sy + d * cy;
    }
    const z0 = sign < 0 ? -b[3] : b[1], z1 = sign < 0 ? -b[1] : b[3]; lim[0] = b[0] + w; lim[1] = b[2] - w; lim[2] = z0 + h; lim[3] = z1 - h;
    if (lim[0] > lim[1]) lim[0] = lim[1] = (b[0] + b[2]) / 2; if (lim[2] > lim[3]) lim[2] = lim[3] = (z0 + z1) / 2; return true;
  }
  // Back to where it may be: at once, or a little past it while it is pulled.
  function limit(c, soft) {
    const lo = lnNear(), hi = lnFar(); c[A] = soft ? soften(c[A], lo, hi, SOFT) : clamp(c[A], lo, hi);
    if (!who && bounds(c)) {
      const m = 0.1 * wide / perUnit(c); c[X] = soft ? soften(c[X], lim[0], lim[1], m) : clamp(c[X], lim[0], lim[1]);
      c[Z] = soft ? soften(c[Z], lim[2], lim[3], m) : clamp(c[Z], lim[2], lim[3]);
    }
    if (!flat) { const l = leanAt(c[A]); c[T] = clamp(c[T], set.low + l, Math.min(89.7, set.high) + l); }
  }
  function settleIn() { if (!held) { loosen(); limit(goal, false); } }
  // Nothing is held on to any more: it is where it is.
  function loosen() { if (anchored) { anchored = false; goal[X] = now[X]; goal[Z] = now[Z]; } }
  function freeze() { for (let i = 0; i < SX; i++) goal[i] = now[i]; }

  // Moves the spot so that what is held on to (G) lies under the place (px, py) on the screen.
  function solve(c, px, py) {
    for (let n = 0; n < (typeof set.ground === "number" ? 1 : 4); n++) {
      pose(c, Q); rayOf(Q, px, py); const d = meets(Q, G[1], reach * Q[14]), dx = G[0] - Q[0] - ray[0] * d, dz = G[2] - Q[2] - ray[2] * d; c[X] += dx;
      c[Z] += dz; if (dx * dx + dz * dz < 1e-16) break;
    }
  }
  // What is under a place on the screen now, to hold on to.
  function catchAt(px, py) {
    pose(now, P); rayOf(P, px, py);
    const a = P[14], got = set.pick && !flat ? set.pick(px, py) : null, level = flat ? 0 : groundAt(now[X], now[Z]);
    // (Of a thing it says only how far off it is: what is held on to is what lies right under the finger, or the picture would jump there.)
    let d = got && typeof got === "object" ? (got.x - P[0]) * P[3] + (got.y - P[1]) * P[4] + (got.z - P[2]) * P[5] : got;
    if (!(d > 0 && d < 1e9)) d = meets(P, level, 3 * a);
    reach = Math.max(3, d / a * 1.01); for (let i = 0; i < 3; i++) G[i] = P[i] + ray[i] * d;
    now[PX] = goal[PX] = px; now[PY] = goal[PY] = py; anchored = true; height0 = level;
  }
  // Nearer to something high up it rises to it, and further off it comes down to the ground again.
  function heightFor(k, first) { return flat ? 0 : k < 1 ? first + (G[1] - height0 - first) * (1 - k) : first / k; }

  // ---- each picture
  /**
   * `dt` seconds have gone by. True if the picture is another: then draw it. Give it the time on the wall (or `tick` the clock), and not a loop's that stands
   * still for a blow, unless the camera should stand still with it.
   */
  function step(dt) {
    if (!(dt > 0)) dt = 0;
    if (cam.before) cam.before();
    C[CLOCK] += dt;
    if (!(flying || held || steering || anchored || who || fresh || touched || moving || C[BLOW] > 0)) return false;
    was.set(goal); from.set(now);
    let other = touched || fresh; touched = false;
    if (who) along(dt);
    if (steering) drive(dt);
    const on = flying ? fly(dt) : ease(dt, other);
    for (let i = 0; i < ALL; i++) { if (now[i] !== from[i]) other = true; if (dt > 0) vel[i] = (now[i] - from[i]) / dt; }
    if (C[BLOW] > 0) { C[TREMOR] += dt; C[BLOW] *= Math.exp(-dt / C[LASTS]); if (C[BLOW] < 0.01) C[BLOW] = 0; other = true; }
    moving = on || steering || other; fresh = false;
    return other ? derive() : false;
  }
  /** The same by a clock: milliseconds, as requestAnimationFrame gives them. After a pause it goes on from where it was. */
  function tick(ms) { const dt = last === null ? 0 : (ms - last) / 1000; last = ms; return step(dt > 0.1 ? 0.1 : dt); }

  // Nearer by a share of what is left. What the goal itself has moved in this step (keys, a stick) is taken as moved evenly.
  function ease(dt, anew) {
    let on = false, left_ = 1; const fine = 0.15 / perUnit(now), run = tau[X] < 0;
    // Let go, it runs on: ever slower, and to a stop. (A `tau` below 0 says so, and whatever else is asked for writes another over it.) left_: the share that is still to go.
    if (run && dt > 0) { const was_ = C[RUN], q = C[RUN] = (1 + was_) * Math.exp(dt / tau[X]) - 1; left_ = q > 1e-3 ? (q - Math.log1p(q)) / (was_ - Math.log1p(was_)) : 0; }
    for (let i = 0; i < ALL; i++) {
      if (anchored && (i === X || i === Z)) continue;
      const g = goal[i], left = g - now[i], tau_ = tau[i]; if (left === 0) continue;
      if (run && (i === X || i === Z)) { now[i] = g - left * left_; on = true; continue; }
      const still = i <= Z ? fine : i === A ? 2e-4 : i <= F ? 0.01 : 0.15;
      if (!(tau_ > 0) || (g === was[i] && left < still && left > -still)) { now[i] = g; on = true; continue; }
      if (!(dt > 0)) { on = true; continue; }
      const v = (g - was[i]) / dt, e = Math.exp(-dt / tau_); now[i] = g - v * tau_ + (now[i] - was[i] + v * tau_) * e; on = true;
    }
    if (run && left_ === 0) tau[X] = tau[Z] = HOME;
    if (anchored && (on || anew || !held)) {
      // (What is held on to stays under its place, whatever else is on its way.)
      try_.set(now); solve(try_, now[PX], now[PY]); if (set.within) limit(try_, true);
      now[X] = try_[X]; now[Z] = try_[Z]; if (!on && !held) loosen();
    }
    return on;
  }

  // On the way from `start` to the goal: the way that looks shortest, which goes up for a long one and down again (after van Wijk and Nuij, 2003).
  function fly(dt) {
    const t = (C[WAY] = Math.min(1, C[WAY] + dt / long)), dx = goal[X] - start[X], dy = goal[Y] - start[Y], dz = goal[Z] - start[Z], far = Math.sqrt(dx * dx + dy * dy + dz * dz), s = easeAt(t), c = carry(t) * long;
    let part = s, a = start[A] + (goal[A] - start[A]) * s;
    if (rise) { const k = high / slope(goal); route(Math.exp(start[A]) * k, Math.exp(goal[A]) * k, far); part = way(s); a = Math.log(wideAt / k); }
    now[X] = start[X] + dx * part + vel0[X] * c; now[Y] = start[Y] + dy * part + vel0[Y] * c; now[Z] = start[Z] + dz * part + vel0[Z] * c;
    now[A] = Math.min(a + vel0[A] * c, Math.max(lnFar(), start[A], goal[A]) + 0.1);
    for (let i = W; i <= F; i++) now[i] = start[i] + (goal[i] - start[i]) * s + vel0[i] * c;
    for (let i = SX; i <= SY; i++) now[i] = goal[i] + (now[i] - goal[i]) * Math.exp(-dt / tau[i]);
    if (t >= 1) { for (let i = 0; i < SX; i++) now[i] = goal[i]; land(true); }
    return true;
  }
  function land(there) { flying = false; const fn = done; done = null; if (fn) fn(there); }

  // With what it goes along: as it goes, with no lag.
  function along(dt) {
    const p = typeof who.thing === "function" ? who.thing() : who.thing; if (!p || !Number.isFinite(p.x)) { letGo(); return; }
    let px = p.x, pz = zOf(p); if (!Number.isFinite(pz)) { letGo(); return; }
    if (who.ahead > 0) {
      if (who.seen && dt > 0) {
        // (Evened out twice: a game that moves sixty times a second on a screen of ninety pictures stands still in every third, and once isn't enough to hide that.)
        const e = Math.exp(-dt / 0.22), ux = (px - who.px) / dt, uz = (pz - who.pz) / dt; who.wx = ux + (who.wx - ux) * e; who.wz = uz + (who.wz - uz) * e;
        who.vx = who.wx + (who.vx - who.wx) * e; who.vz = who.wz + (who.vz - who.wz) * e;
      }
      who.px = px; who.pz = pz; who.seen = true; px += who.vx * who.ahead; pz += who.vz * who.ahead;
    }
    const py = flat ? 0 : (Number.isFinite(p.y) ? p.y - groundAt(px, pz) : 0) + who.up;
    lead(X, px); lead(Y, py); lead(Z, pz); if (who.yaw) { const v = who.yaw(); if (Number.isFinite(v)) lead(W, goal[W] + wrap(v + who.off - goal[W])); }
  }
  function lead(i, v) { const d = v - goal[i]; goal[i] = was[i] = v; if (!flying) now[i] += d; }

  // Keys and sticks: so much a second, for as long as they're held.
  function drive(dt) {
    const tall = 0.9 * high / perUnit(goal) * dt, sy = Math.sin(goal[W] * RAD), cy = Math.cos(goal[W] * RAD);
    if (!who) { goal[X] += (rates[0] * cy - rates[1] * sy) * tall; goal[Z] += (-rates[0] * sy - rates[1] * cy) * tall; }
    goal[A] -= rates[2] * 1.5 * dt; if (who && who.yaw) who.off += rates[3] * 90 * dt; else goal[W] += rates[3] * 90 * dt; if (!flat) goal[T] += rates[4] * 50 * dt; limit(goal, false);
  }

  // The camera as the renderers take it. At 8-bit only twelve times a second.
  function derive() {
    const smooth = set.smooth;
    if (smooth && !fresh) {
      const beat = smooth.frame(C[CLOCK], BEATS) ?? Math.floor(C[CLOCK] * BEATS + 1e-6);
      if (beat === drawn) { touched = true; return false; } drawn = beat;
    }
    pose(now, P); const a = P[14]; let qx = 0, qy = 0;
    if (C[BLOW] > 0) {
      const s = C[TREMOR], k = SHAKEN * high / P[13] * a * C[BLOW];
      qx = k * (0.6 * Math.sin(s * 41.3 + 1) + 0.4 * Math.sin(s * 67.7 + 2)); qy = k * (0.6 * Math.sin(s * 47.9) + 0.4 * Math.sin(s * 61.1 + 4));
      if (flat) for (let i = 0; i < 3; i++) P[i] += P[6 + i] * qx + P[9 + i] * qy;
    }
    for (let i = 0; i < 3; i++) { camera.pos[i] = P[i]; camera.look[i] = P[i] + P[3 + i] * a + P[6 + i] * qx + P[9 + i] * qy; }
    camera.fov = now[F]; return true;
  }

  /** The box of the picture in CSS pixels. grid: { cols, rows, aspect } where the characters aren't as high beside their width as the renderer is told. True if it changed. */
  function size(w, h, grid = null) {
    if (!(w > 0 && h > 0)) return false; const s = grid ? (grid.rows * (grid.aspect ?? 2.1) * w) / (grid.cols * h) : 1;
    if (w === wide && h === high && s === stretch) return false; wide = w; high = h; stretch = s; touched = true; if (!held) settleIn(); derive(); return true;
  }

  // ---- what a game asks for
  function zOf(p) { return flat ? p.y * sign : p.z; }
  // The goal for a place and a view of it. What isn't said stays.
  function aim(p, v) {
    if (p) {
      if (p.x !== undefined) goal[X] = num(p.x, "x"); const pz = zOf(p);
      if (pz !== undefined && !Number.isNaN(pz)) goal[Z] = num(pz, flat ? "y" : "z");
      if (!flat) goal[Y] = (p.y === undefined || p.y === null ? 0 : num(p.y, "y") - groundAt(goal[X], goal[Z]));
    }
    if (v.fov !== undefined && !flat) goal[F] = num(v.fov, "fov");
    if (v.away !== undefined) goal[A] = Math.log(num(v.away, "away"));
    else if (v.unit !== undefined) goal[A] = Math.log(slope(goal) / num(v.unit, "unit"));
    else if (v.wide !== undefined) goal[A] = Math.log(slope(goal) * stretch * num(v.wide, "wide") / wide);
    else if (v.zoom !== undefined) goal[A] = lnFar() + (lnNear() - lnFar()) * clamp01(num(v.zoom, "zoom"));
    if (typeof v.yaw === "number") goal[W] = now[W] + wrap(num(v.yaw, "yaw") - now[W]);
    if (v.tilt !== undefined && !flat) goal[T] = num(v.tilt, "tilt") + leanAt(clamp(goal[A], lnNear(), lnFar()));
  }
  // Off it goes, in so many seconds, or as long as such a way takes.
  function leave(v) {
    if (flying) land(false); limit(goal, false); held = anchored = false; touched = true;
    const dx = goal[X] - now[X], dy = goal[Y] - now[Y], dz = goal[Z] - now[Z], far = Math.sqrt(dx * dx + dy * dy + dz * dz), k = high / slope(goal);
    rise = v.rise !== false; route(Math.exp(now[A]) * k, Math.exp(goal[A]) * k, far);
    const turn = Math.max(Math.abs(goal[W] - now[W]) / 130, Math.abs(goal[T] - now[T]) / 90), secs = v.seconds ?? clamp(0.45 + Math.max(long_ * 0.3, turn), 0.5, 2.4);
    done = v.done ?? null; tau.fill(HOME, 0, SX);
    if (set.calm || !(secs > 0)) { for (let i = 0; i < SX; i++) now[i] = goal[i]; vel.fill(0); land(true); derive(); return; }
    start.set(now); vel0.set(vel); C[WAY] = 0; long = secs; flying = true;
  }
  /**
   * Glides to a place: { x, y, z } (y left out: the ground there), or null to stay over this one. view: away (or unit, or wide, or zoom 0 to 1), yaw, tilt, fov; what is left
   * out stays as it is. seconds: 0 is at once; left out, as long as such a way takes. rise: false doesn't go up for a long way. done(there) is called at the end,
   * with false if somebody took over on the way. note: false keeps it out of what `back` goes back to.
   */
  function go(to, view_ = {}) { if (view_.note !== false) note(); if (held) freeze(); else loosen(); held = false; who = null; aim(to, view_); leave(view_); return cam; }
  /** The same, at once and without a note: where a game begins. */
  function put(to, view_ = {}) { return go(to, { ...view_, seconds: 0, note: false }); }
  /**
   * Goes there and stays with it: a thing with x, y and z that it reads in every picture, or a function that gives them. yaw: a number, or a function for one that
   * turns with it. keep: true: pulled, it turns round it instead of letting go. ahead: looks so many seconds ahead of where it goes. up: so much above it.
   */
  function follow(thing, view_ = {}) {
    const p = typeof thing === "function" ? thing() : thing;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(zOf(p))) throw new TypeError(`fried-camera: follow wants a thing with x and ${flat ? "y" : "z"}, or a function that gives them`);
    if (view_.note !== false) note(); if (held) freeze(); else loosen(); held = false;
    who = { thing, keep: !!view_.keep, ahead: view_.ahead ?? 0, up: view_.up ?? 0, yaw: typeof view_.yaw === "function" ? view_.yaw : null, off: 0, px: 0, pz: 0, vx: 0, vz: 0, wx: 0, wz: 0, seen: false, view: view_ };
    aim(p, { ...view_, yaw: who.yaw ? who.yaw() : view_.yaw }); goal[Y] += flat ? 0 : who.up; leave(view_); return cam;
  }
  /** Stays where it is, and whom it followed goes on without it. */
  function letGo() { if (who) { who = null; if (flying) land(false); freeze(); settleIn(); touched = true; } return cam; }
  /**
   * All of them in the picture, as large as they go, in the part that `room` leaves free: one thing or a list of them, each with x, y, z and r, how big it is round
   * that. pad: CSS pixels to keep free round them. The rest as `go` has it.
   */
  function frame(things, view_ = {}) {
    const list = Array.isArray(things) ? things : [things]; if (!list.length) return cam; if (view_.note !== false) note(); if (held) freeze(); else loosen(); held = false; who = null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; const ys = list.map((p) => (flat ? 0 : Number.isFinite(p.y) ? p.y : groundAt(p.x, p.z)));
    list.forEach((p, i) => { const pz = zOf(p), r = p.r || 0; num(p.x, "x"); num(pz, flat ? "y" : "z"); x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r); y0 = Math.min(y0, ys[i] - r); y1 = Math.max(y1, ys[i] + r); z0 = Math.min(z0, pz - r); z1 = Math.max(z1, pz + r); });
    let cx = (x0 + x1) / 2, cy = flat ? 0 : (y0 + y1) / 2, cz = (z0 + z1) / 2; aim(null, view_); if (view_.away === undefined && view_.unit === undefined && view_.wide === undefined && view_.zoom === undefined) {
      const pad = view_.pad ?? 16, free = (a, b) => Math.max(8, a - b - 2 * pad) / 2, down = slope(goal), hw = free(wide, sides.left + sides.right) / (down * stretch), hh = free(high, sides.top + sides.bottom) / down, kx = goal[SX] / (down * stretch), ky = -goal[SY] / down, sy = Math.sin(goal[W] * RAD), cw = Math.cos(goal[W] * RAD), want = view_.tilt;
      for (let n = 0; n < 4; n++) {
        if (want !== undefined && !flat) goal[T] = want + leanAt(goal[A]);
        const tl = tiltOf(goal) * RAD, st = flat ? 1 : Math.sin(tl), ct = flat ? 0 : Math.cos(tl);
        let right = -Infinity, left = -Infinity, over = -Infinity, under_ = -Infinity;
        // (Each edge of the free part is a plane through the eye: how far back must it be for this one to lie within?)
        const tr = kx + hw, tl_ = hw - kx, to = ky + hh, tu = hh - ky, far = (s) => Math.sqrt(1 + s * s);
        list.forEach((p, i) => { const dx = p.x - cx, dy = ys[i] - cy, dz = zOf(p) - cz, r = p.r || 0, a = dx * cw - dz * sy, g = -dx * sy - dz * cw, b = g * st + dy * ct, d = g * ct - dy * st; right = Math.max(right, a - tr * d + r * far(tr)); left = Math.max(left, -a - tl_ * d + r * far(tl_)); over = Math.max(over, b - to * d + r * far(to)); under_ = Math.max(under_, -b - tu * d + r * far(tu)); });
        // (As much to spare on the one side as on the other: a step sideways, a step along the ground.)
        const s = (right - left) / 2; cx += s * cw; cz -= s * sy; const up = st - to * ct, dn = st + tu * ct; let along_ = 0;
        if (up > 0.05 && dn > 0.05) along_ = (over - under_) / (up + dn); cx -= along_ * sy; cz -= along_ * cw;
        goal[A] = clamp(Math.log(Math.max((right + left) / 2 / hw, (over - along_ * up) / hh, 1e-9)), lnNear(), lnFar());
      }
    }
    goal[X] = cx; goal[Z] = cz; goal[Y] = flat ? 0 : cy - groundAt(cx, cz); leave(view_); return cam;
  }
  /** How much of the picture panels cover at each side, in CSS pixels: what it looks at glides to the middle of the rest. {} when they are gone. */
  function room({ top = 0, right = 0, bottom = 0, left = 0 } = {}) {
    sides.top = top; sides.right = right; sides.bottom = bottom; sides.left = left; goal[SX] = (left - right) / 2; goal[SY] = (top - bottom) / 2;
    tau[SX] = tau[SY] = ROOM; if (fresh || set.calm) { now[SX] = goal[SX]; now[SY] = goal[SY]; } touched = moving = true; return cam;
  }
  /** Something goes off: 1 is a heavy blow. at: where, and it is weaker from further off (half as strong from `reach` away; left out, from twice as far as it looks). seconds: how long it takes to die down. */
  function shake(strong = 0.5, at = /** @type {any} */ (null), seconds = 0.9) {
    if (set.calm || !(strong > 0)) return cam; let s = strong;
    if (at) {
      pose(now, P);
      const pz = zOf(at), dx = at.x - P[0], dy = flat ? 0 : (at.y ?? groundAt(at.x, pz)) - P[1], dz = pz - P[2], r = at.reach ?? 2 * P[14];
      s /= 1 + (dx * dx + dy * dy + dz * dz) / (r * r);
    }
    if (s < 0.01) return cam; if (!(C[BLOW] > 0)) { C[TREMOR] = C[LASTS] = 0; } C[BLOW] = Math.min(1.5, Math.sqrt(C[BLOW] * C[BLOW] + s * s));
    C[LASTS] = Math.max(C[LASTS], seconds / 4); return cam;
  }

  /** How it looks now (or will, once it is there), as plain data: for `go(v, v)`, or for a save file. */
  function view() {
    const g = flying || (moving && !held && !anchored) ? goal : now, v = { x: g[X], y: flat ? g[Z] * sign : groundAt(g[X], g[Z]) + g[Y], z: flat ? 0 : g[Z], yaw: wrap(g[W]), tilt: tiltOf(g), fov: g[F] };
    return flat ? { ...v, unit: perUnit(g) } : { ...v, away: Math.exp(clamp(g[A], lnNear(), lnFar())) };
  }
  function note() { const v = /** @type {any} */ (view()); if (who) v.who = who; gone.push(v); if (gone.length > 12) gone.shift(); }
  /** Back to where it was before the last `go`, `frame` or `follow`, and with whom. Once more: to the one before that. False if there is none. */
  function back(view_ = {}) {
    const v = gone.pop(); if (!v) return false; const { who: w, ...is } = v, p = w && (typeof w.thing === "function" ? w.thing() : w.thing);
    if (p && Number.isFinite(p.x)) {
      follow(w.thing, { ...w.view, seconds: undefined, done: undefined, ...is, yaw: w.yaw || is.yaw, ...view_, note: false }); if (who) who.off = w.off;
    } else go(is, { ...is, ...view_, note: false });
    return true;
  }

  /** So many times closer (2: twice as large, below 1 further off), with what lies under (px, py) staying there. Without a place: round the middle. Several in a row add up. */
  function zoomBy(by, px = undefined, py = undefined, seconds = WHEEL) {
    if (!(by > 0)) return cam; if (flying) halt(); const old = goal[A];
    if (px !== undefined && !who) { if (!anchored || held || Math.abs(px - goal[PX]) + Math.abs(py - goal[PY]) > 3) { catchAt(px, py); lift0 = now[Y]; a0 = now[A]; } } else loosen();
    held = false; goal[A] = clamp(old - Math.log(by), lnNear(), lnFar()); if (anchored) { goal[Y] = heightFor(Math.exp(goal[A] - a0), lift0); }
    tau.fill(set.calm ? 0 : seconds, 0, SX); touched = moving = true; return cam;
  }
  /** To a zoom of 0 (farthest) to 1 (nearest), for a slider. */
  function zoomTo(z_, px = undefined, py = undefined) { return zoomBy(Math.exp(goal[A] - (lnFar() + (lnNear() - lnFar()) * clamp01(z_))), px, py); }
  /** Turned and tilted by so many degrees, for a button. */
  function turnBy(turn = 0, tilt_ = 0, seconds = HOME) {
    if (flying) halt(); loosen(); if (who && who.yaw) who.off += turn; goal[W] += turn; if (!flat) goal[T] += tilt_; limit(goal, false);
    tau.fill(set.calm ? 0 : seconds, 0, SX); touched = moving = true; return cam;
  }
  /** Goes on moving until it is told 0: a key that is held, a stick. Each from -1 to 1: right, ahead, closer, turned, tilted. */
  function steer(right = 0, ahead = 0, closer = 0, turn = 0, tilt_ = 0) {
    rates[0] = right; rates[1] = ahead; rates[2] = closer; rates[3] = turn; rates[4] = tilt_;
    const any = !!(right || ahead || closer || turn || tilt_); if (any && !steering) { if (flying) halt(); loosen(); }
    if (any && who && !who.keep && (right || ahead)) letGo();
    if (any || steering) tau.fill(KEYS, 0, SX); steering = any; if (any) touched = true; return cam;
  }

  // ---- for hands
  function halt() { if (flying) land(false); if (who) { if (who.yaw) who.off += now[W] - goal[W]; goal[A] = now[A]; goal[W] = now[W]; goal[T] = now[T]; } else freeze(); }
  /** Stands still at once, as a finger on it makes it: what ran on stops. It stays with whom it follows. */
  function hold() { if (!who || flying) halt(); anchored = false; for (let i = A; i < SX; i++) vel[i] = 0; vel[X] = vel[Z] = 0; touched = true; return cam; }
  /** Takes hold of what is under this place. Without one, or while it follows somebody, of nothing: it is then turned round what it looks at. Then `pull`, and `drop`. */
  function grab(px = undefined, py = undefined) {
    halt(); held = true; anchored = false; if (px !== undefined && !who) catchAt(px, py); start.set(now); a0 = now[A];
    start[A] = unsoften(a0, lnNear(), lnFar(), SOFT); lift0 = now[Y]; off0 = who ? who.off : 0; tau.fill(set.hand, 0, SX);
    if (who) tau.fill(HOME, 0, A);                        // (taken hold of on the way to them: it gets there gently)
    tau[PX] = tau[PY] = set.hand; touched = true; return cam;
  }
  /** What was taken hold of is at (px, py) now. by: how many times larger than then, turn: degrees clockwise, tilt: degrees up. All since `grab`, not since the last one. */
  function pull(px, py, by = 1, turn = 0, tilt_ = 0) {
    if (!held) return cam; goal[A] = soften(start[A] - Math.log(by > 0 ? by : 1), lnNear(), lnFar(), SOFT);
    // (Who turns with a ship goes on turning with her under the finger: what it has turned with her since `grab` is in the goal already, and stays in it.)
    if (who && who.yaw) { const off = off0 + turn; goal[W] += off - who.off; who.off = off; } else goal[W] = start[W] + turn;
    if (!flat) { const l = leanAt(goal[A]); goal[T] = clamp(start[T] + tilt_, set.low + l, Math.min(89.7, set.high) + l); }
    if (anchored) { goal[PX] = px; goal[PY] = py; goal[Y] = heightFor(Math.exp(goal[A] - a0), lift0); } return cam;
  }
  /** Lets go. The zoom stays where it was left; past an end it comes back to that. run: whether it runs on with the speed it had. */
  function drop(run = true) {
    if (!held) return cam; held = false; touched = moving = true;
    const u = perUnit(now), px = Math.sqrt(vel[X] * vel[X] + vel[Z] * vel[Z]) * u, most = 3 * Math.max(wide, high), past = goal[A] > lnFar() || goal[A] < lnNear();
    if (!anchored) { limit(goal, false); if (past) tau[A] = HOME; return cam; }
    if (run && !set.calm && set.fling > 0 && px > 60) {
      const q = (C[RUN] = Math.min(px, most) / STOP), k = (STOP * set.fling * (q - Math.log1p(q))) / px; anchored = false; goal[X] = now[X] + vel[X] * k;
      goal[Z] = now[Z] + vel[Z] * k; tau[X] = tau[Z] = -set.fling; limit(goal, false); if (past) tau[A] = HOME; return cam;
    }
    if (past) { goal[A] = clamp(goal[A], lnNear(), lnFar()); tau[A] = HOME; } try_.set(goal); try_[X] = now[X]; try_[Z] = now[Z];
    solve(try_, goal[PX], goal[PY]); const ox = try_[X], oz = try_[Z]; limit(try_, false); goal[X] = try_[X]; goal[Z] = try_[Z];
    if (ox !== try_[X] || oz !== try_[Z]) { anchored = false; tau[X] = tau[Z] = HOME; } return cam;
  }

  // ---- what is where
  /** Where a place is in the picture: { x, y } in CSS pixels, `depth` how far off, `unit` how many pixels go into 1 there. The same object each time; null behind the eye. Flat: (x, y). */
  function project(wx, wy = 0, wz = 0) {
    if (flat) { wz = wy * sign; wy = 0; } const a = wx - P[0], b = wy - P[1], c = wz - P[2], d = a * P[3] + b * P[4] + c * P[5]; if (!(d > 1e-9)) return null;
    spot.x = wide / 2 + (a * P[6] + c * P[8]) * P[12] / d; spot.y = high / 2 - (a * P[9] + b * P[10] + c * P[11]) * P[13] / d; spot.depth = d; spot.unit = P[13] / d; return spot;
  }
  /** Which spot of the ground (or of a level `at`) lies under a place on the screen: what was tapped. The same object each time; null for the sky. */
  function under(px, py, at = undefined) {
    rayOf(P, px, py); if (flat) { place.x = P[0] + ray[0] * P[14]; place.y = (P[2] + ray[2] * P[14]) * sign; place.z = 0; return place; }
    let level = at ?? groundAt(P[15], P[17]);
    for (let n = 0; n < (at !== undefined || typeof set.ground === "number" ? 1 : 6); n++) {
      const d = (level - P[1]) / ray[1]; if (!(d > 0) || d > 1e6) return null; place.x = P[0] + ray[0] * d; place.y = level;
      place.z = P[2] + ray[2] * d; if (at === undefined) level = groundAt(place.x, place.z);
    } return place;
  }
  /** Whether a ball of r round a place can be in the picture, so that the rest need not be drawn. Flat: (x, y, r). */
  function sees(wx, wy, wz = 0, r = 0) {
    if (flat) { r = wz; wz = wy * sign; wy = 0; } const a = wx - P[0], b = wy - P[1], c = wz - P[2], d = a * P[3] + b * P[4] + c * P[5];
    if (d < -r) return false; const w = wide / 2, h = high / 2, s = a * P[6] + c * P[8], u = a * P[9] + b * P[10] + c * P[11];
    return Math.abs(s) * P[12] - d * w <= r * Math.sqrt(P[12] * P[12] + w * w) && Math.abs(u) * P[13] - d * h <= r * Math.sqrt(P[13] * P[13] + h * h);
  }
  /** How much detail is due: how many of these `edges` (CSS pixels to 1 of the world, rising) the zoom is past. was: what it said last, and then it takes an eighth more to change, so that nothing flickers between two. At: pixels to 1 for a thing of its own (`project(...).unit`). */
  function stage(edges, was_ = -1, at = perUnit(now)) { let n = 0; while (n < edges.length && at >= edges[n] * (was_ < 0 ? 1 : n < was_ ? 1 - SLACK : 1 + SLACK)) n++; return n; }
  /** Flat: the left edge of the picture, and the edge where y is least, in the map's measure, and how many CSS pixels go into 1: `board.flat(e.x, e.y, e.unit)`. The same object each time. */
  function edge() { const u = P[13] / P[14]; corner.x = P[0] - wide / 2 / u; corner.y = flat === "up" ? -P[2] - high / 2 / u : P[2] - high / 2 / u; corner.unit = u; return corner; }
  /** Flat: sets a map view of fried-atlas (createMapView, `smooth` on) to what this one sees. */
  function toMap(v) { const u = P[13] / P[14]; v.turn = -now[W]; v.zoomTo(wide / v.cols / u); v.look(P[0], -P[2]); return v; }
}
// The way from one picture to another that looks shortest (van Wijk and Nuij): w0 and w1 how much of the world each shows, `far` how far apart they are.
let w0_ = 1, far_ = 0, r0_ = 0, long_ = 0, sign_ = 1, cosh0 = 1, wideAt = 1;
function route(w0, w1, far) {
  w0_ = w0; far_ = far; if (far < 1e-3 * w0) { far_ = 0; sign_ = w1 < w0 ? -1 : 1; long_ = Math.abs(Math.log(w1 / w0)) / RHO; return; }
  const q = RHO * RHO, d = q * q * far * far, b0 = (w1 * w1 - w0 * w0 + d) / (2 * w0 * q * far), b1 = (w1 * w1 - w0 * w0 - d) / (2 * w1 * q * far);
  r0_ = -Math.asinh(b0); long_ = (-Math.asinh(b1) - r0_) / RHO; cosh0 = Math.cosh(r0_);
}
// A share `s` of it: how much of the distance has been gone, and in wideAt how much is seen from there.
function way(s) {
  const at = s * long_; if (far_ === 0) { wideAt = w0_ * Math.exp(sign_ * RHO * at); return s; }
  wideAt = w0_ * cosh0 / Math.cosh(RHO * at + r0_); return clamp01(w0_ * (cosh0 * Math.tanh(RHO * at + r0_) - Math.sinh(r0_)) / (RHO * RHO * far_));
}
