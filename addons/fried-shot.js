// fried-shot.js -- optional addon: round shot in flight, and what it does to what fried-hulls holds.
//
// A ball is slowed by the air, drops, skips off the water when it comes in flat
// and goes through what it can: it digs a hole as long as what stands in its way
// is thick, and pays for that with its speed. Rules only, no picture, no
// Math.random. A game without guns doesn't load it.
//
//   import { createShots, SHOT } from "./fried-shot.js";
//   const shots = createShots(hulls), from = [-90, 3, 0];
//   shots.fire({ at: from, v: shots.aim(from, [ship.x, 0.5, ship.z], { ...SHOT[24], speed: 450 }), ...SHOT[24] });
//   shots.step(); hulls.step();                   // in every step; what they hit is in hulls.events
//
// Metres, seconds, kilograms, y up. Real: how wide and heavy the balls are, how
// hard the air holds them back, how deep they go into oak (fried-materials'
// `stops`). Left out: that they spin, and that iron shatters.

/** How fast the eye sees shot fly, by how fast it does: `shots.pace` takes one of these, or any number above 0 up to 1. A true ball is over a hundred metres in a quarter of a second, and nobody sees it go. At a tenth it goes the very same way through the very same planks, and takes ten times as long. */
export const PACE = Object.freeze({ real: 1, arcade: 0.1 });
const LB = 0.45359237, INCH = 0.0254;
/** Round shot by its weight in pounds: kg, and metres from its middle to its side. (Widths as Borgard gives them for British guns of the early 1700s.) */
export const SHOT = Object.freeze(Object.fromEntries([[4, 3.05], [6, 3.49], [9, 4], [12, 4.4], [18, 5.04], [24, 5.55]].map(([n, wide]) => [n, Object.freeze({ mass: n * LB, radius: (wide * INCH) / 2 })])));
/** in, out: how large the hole is where it goes in (oak springs back behind it) and where it comes out, by its own size; spar: how much of a spar's width one takes; cloth: m² that a sail tears. All tuned. stopped: m/s, slower than this it stays where it is; water: how fast water stops it, by its speed a second. */
export const BALL = Object.freeze({ in: 0.5, out: 1, spar: 1.6, cloth: 420, stopped: 15, water: 9.77, skips: 2, flat: 0.12, air: 1.204, sound: 343, lasts: 12 });
// How hard air holds a ball back, by its speed over that of sound: a fifth when slow, near one when it is faster (the shape measured by Miller and Bailey, 1979, read by hand).
const AT = [0, 0.5, 0.7, 0.8, 0.9, 1, 1.2, 1.5, 2], IS = [0.2, 0.25, 0.35, 0.5, 0.65, 0.8, 0.92, 1, 0.98];
/** That number for a speed in m/s. */
export function ballDrag(speed) { const m = speed / BALL.sound; for (let i = 1; i < AT.length; i++) if (m < AT[i]) return IS[i - 1] + ((IS[i] - IS[i - 1]) * (m - AT[i - 1])) / (AT[i] - AT[i - 1]); return IS[IS.length - 1]; }

/**
 * Balls among the bodies of fried-hulls.
 * @param {any} hulls  what createHulls() gives
 * @param {{ most?: number, gravity?: number, pace?: number }} [options]  most: balls in the air at once (200): the oldest goes first. pace: 1 as life is, PACE.arcade for the eye
 */
export function createShots(hulls, { most = 200, gravity = 9.81, pace = 1 } = {}) {
  if (!hulls || typeof hulls.meet !== "function" || typeof hulls.hurt !== "function") throw new TypeError("createShots: it takes the hulls, what createHulls() of fried-hulls.js gives");
  const paced = (v) => { if (!(v > 0 && v <= 1)) throw new RangeError(`fried-shot: pace is ${v}; it is a number above 0 and up to 1: PACE.real, PACE.arcade`); return v; }; pace = paced(pace);
  const dt = hulls.stepTime, /** @type {any[]} */ list = [], sea = hulls.sea, holds = (s, v) => (0.5 * BALL.air * ballDrag(v) * 3.141592653589793 * s.radius * s.radius * v) / s.mass;
  function fire({ at, v, mass, radius, who = 0 }) {
    if (!Array.isArray(at) || !Array.isArray(v) || ![...at, ...v].every(Number.isFinite) || !(mass > 0) || !(radius > 0)) throw new TypeError("fire: { at: [x, y, z], v: [x, y, z] in m/s, mass: kg, radius: m, who }; ...SHOT[24] has the last two");
    if (list.length >= most) list.shift(); const s = { x: at[0], y: at[1], z: at[2], vx: v[0], vy: v[1], vz: v[2], mass, radius, who, age: 0, hits: 0, skips: 0, wet: false, last: -1, holed: false, straight: 0 }; list.push(s); const l = 1 / (Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1); hulls.tell({ what: "fire", x: s.x, y: s.y, z: s.z, dx: s.vx * l, dy: s.vy * l, dz: s.vz * l, much: mass, who }); return s;
  }
  /** How to fire so that a ball from `a` comes down on `b`: its speed along x, y and z. It is worked out by flying it. */
  function aim(a, b, { speed = 450, mass = SHOT[24].mass, radius = SHOT[24].radius } = {}) {
    const dx = b[0] - a[0], dz = b[2] - a[2], far = Math.sqrt(dx * dx + dz * dz) || 1e-6, s = { mass, radius }; let up = b[1] - a[1], c = 1, e = 0;
    for (let n = 0; n < 6; n++) { const l = Math.sqrt(far * far + up * up); c = far / l; e = up / l; let x = 0, y = a[1], vx = speed * c, vy = speed * e; for (let i = 0; i < 1500 && x < far; i++) { const v = Math.sqrt(vx * vx + vy * vy), h = Math.min(dt, (far - x) / vx + 1e-9), k = holds(s, v); vx -= k * vx * h; vy -= (k * vy + gravity) * h; x += vx * h; y += vy * h; } if (x < far * 0.999) break; up += b[1] - y; if (up > 2 * far) up = 2 * far; }
    const l = Math.sqrt(far * far + up * up); c = far / l; e = up / l; return [(c * speed * dx) / far, e * speed, (c * speed * dz) / far];
  }
  function step() {
    const h = dt * pace, wet = 1 / (1 + BALL.water * h); for (let n = list.length - 1; n >= 0; n--) {
      const s = list[n], k = holds(s, Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz)); s.vx -= k * s.vx * h; s.vy -= (k * s.vy + gravity) * h; s.vz -= k * s.vz * h; s.age += h; let left = h, gone = false; if (s.wet) { s.vx *= wet; s.vy *= wet; s.vz *= wet; } s.straight += Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz) * h;
      for (let turns = 0; turns < 12 && left > 1e-5 * pace; turns++) {
        const dx = s.vx * left, dy = s.vy * left, dz = s.vz * left, met = hulls.meet(s.x, s.y, s.z, dx, dy, dz, s.last), best = met ? met.share : 1;
        if (sea && !s.wet) { const y = sea.level(s.x + dx, s.z + dz), end = s.y + dy; if (end < y && (!sea.deep || sea.deep(s.x + dx, s.z + dz) > 0)) { const t = s.y <= y ? 0 : (s.y - y) / (s.y - end); if (t < best) { const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz); hulls.tell({ what: "splash", x: s.x + dx * t, y, z: s.z + dz * t, much: 1, who: s.who }); if (-s.vy < BALL.flat * v && s.skips < BALL.skips) { s.skips++; s.x += dx * t; s.y = y + 0.05; s.z += dz * t; s.vy = Math.abs(s.vy) * 0.5; s.vx *= 0.75; s.vz *= 0.75; left *= 1 - t; s.straight = 0; continue; } s.wet = true; } } }
        if (!met) { s.x += dx; s.y += dy; s.z += dz; break; }
        const p = met.part, b = met.body, m = hulls.made[p], thick = met.thick; s.x += dx * best; s.y += dy * best; s.z += dz * best; left *= 1 - best; const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz), E = 0.5 * s.mass * v * v, ux = s.vx / v, uy = s.vy / v, uz = s.vz / v, area = 3.141592653589793 * s.radius * s.radius, spent = Math.min(E, m.stops * area * thick * Math.sqrt(dx * dx + dy * dy + dz * dz)), keep = Math.sqrt(1 - spent / E), J = s.mass * v * (1 - keep), through = keep > 0.05;
        hulls.tell({ what: "hit", x: s.x, y: s.y, z: s.z, dx: ux, dy: uy, dz: uz, kind: m.name, part: p, energy: spent, who: s.who }); hulls.kick(b, ux * J, uy * J, uz * J, s.x, s.y, s.z); s.last = p; s.hits++;
        if (through) { const S = hulls.ship[b]; if (S >= 0) { hulls.hole(p, s.x, s.y, s.z, area * (s.holed ? BALL.out : BALL.in)); s.holed = true; } }
        // (A spar holds until so much of its width is gone; a stretched sail rips from the hole.)
        const h = [hulls.half[p * 3], hulls.half[p * 3 + 1], hulls.half[p * 3 + 2]].sort((x, y) => y - x), tough = hulls.feel.tough; if (m.cloth) hulls.hp[p] -= (s.radius * s.radius * BALL.cloth) / (h[0] * h[1]) / tough; else if (through && h[0] > 4 * h[1] && h[1] < 0.35) hulls.hp[p] -= (BALL.spar * s.radius) / h[1] / tough;
        hulls.hurt(p, s.x, s.y, s.z, ux, uy, uz, Math.max(1, spent)); if (!through || v * keep < BALL.stopped) { gone = true; break; } s.vx *= keep; s.vy *= keep; s.vz *= keep;
        // (On it goes from where it comes out, or it would meet the next plank before this one is behind it, and then this one again.)
        const on = Math.max(0, met.past - best) + 1e-6; s.x += dx * on; s.y += dy * on; s.z += dz * on; left -= on * (left / Math.max(1e-9, 1 - best));
      }
      const g = hulls.ground, y = typeof g === "function" ? g(s.x, s.z) : g === null ? -1e9 : g; if (gone || s.y < y || s.age > BALL.lasts || !(s.y === s.y)) { if (!gone && s.y < y && !s.wet) hulls.tell({ what: "dust", x: s.x, y, z: s.z, who: s.who }); list.splice(n, 1); }
    }
  }
  return {
    /** The balls in the air: { x, y, z, vx, vy, vz, mass, radius, who, age, straight }. Times `pace`, vx, vy and vz are how fast the eye sees it go; `straight`: so many metres of its way lie straight behind it. */
    list, fire, aim, step, stepTime: dt,
    /** How fast they are seen to fly: 1 as life is. What they hit, and how hard, is the same. It can be set while they fly. */
    get pace() { return pace; }, set pace(v) { pace = paced(v); },
  };
}
