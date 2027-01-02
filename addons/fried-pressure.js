/* ----- pressure: what the air does when something goes off ------------------
 *
 * The air jumps, falls below what is normal and comes back. `fried-blast` has
 * the jump: a push. This is the rest of it: what was thrown away is pulled
 * back, and the game can ask what the air does anywhere, for its picture, its
 * sound, its smoke and its windows.
 *
 *   const blasts = createBlasts(bodies), air = createPressure(bodies, blasts, { slow: 0.6 });
 *   blasts.set({ x: 20, y: 0, speed: air.speed });
 *   bodies.step(); bodies.meetAll(); blasts.step(); air.step();
 *
 * `slow` is one setting from life (0) to slow and heavy (1): the wave goes by
 * at 340 m/s or at 20, and everything in it takes as much longer. In life it
 * is over in a fiftieth of a second, which nobody sees.
 *
 * Rules only: no picture (`bursts.drawAir` of `fried-burst` has one), no sound,
 * no clock, no `Math.random`. It reads what the blasts are and changes nothing
 * in them: without it they are as they were, to the last bit.
 *
 * Numbers as in `fried-blast`: metres, seconds, N·s for a square metre. What
 * the air does is told in kPa, above and below what is normal (about 101).
 * -------------------------------------------------------------------------- */

/** As in life, and as slow and heavy as it goes. speed: m/s of the front; pull: how strong the pull is, 1 as in life; long: how long it lasts, over what the speed of the front makes of it. */
export const PRESSURE = Object.freeze({ life: Object.freeze({ speed: 340, pull: 1, long: 1 }), slow: Object.freeze({ speed: 20, pull: 4, long: 1.5 }) });
const SOUND = 340, KILO = 600;               // m/s of sound; and the `power` of a kilogram, by which all lengths and times are measured
const PUSH = 0.004, PULL = 0.014;            // seconds that the air is above normal, and then below it, for a kilogram in life
const LOWEST = -100, LEAST = 2e-3;           // kPa: there is no less than no air; and m/s in a step, less than which moves nothing
const DRIVES = 1000 / (1.2 * SOUND);         // m/s that the air goes for each kPa

const num = (v, of, least, most) => (typeof v !== "number" || v !== v ? of : v < least ? least : v > most ? most : v);
// How much of the pull is through at `u`, 0 to 1 of its time: it comes on fast, is hardest after a third, and lets go slowly (the cubic that fits measured ones best).
const through = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (6 - 8 * u + 3 * u * u));

/**
 * The air round the blasts of `createBlasts(bodies)`.
 * slow: 0 as in life, to 1; speed, pull, long: any of them by itself, whatever `slow` says (see PRESSURE); back: seconds until the ears are clear again;
 * shields: as the one of createBlasts, 0 to 1; max: how many waves at once, the oldest goes first.
 * @param {any} bodies @param {any} blasts @param {any} [options]
 */
export function createPressure(bodies, blasts, { slow = 0, speed, pull, long, back = 2.5, shields = null, max = 24, ...more } = {}) {
  if (!bodies || typeof bodies.shove !== "function") throw new TypeError("createPressure: first the bodies that createBodies made, or things with corners");
  if (!blasts || typeof blasts.level !== "function" || !Array.isArray(blasts.list)) throw new TypeError("createPressure: and then the blasts that createBlasts made");
  for (const k in more) throw new TypeError(`createPressure: it has no ${k}; it has slow, speed, pull, long, back, shields, max`);
  const own = { speed, pull, long }, corners = typeof bodies.facing === "function";
  /** @type {any[]} */ const live = []; const known = new WeakSet(); let time = 0, deaf = 0, deafAt = 0;
  const set = (k, least, most) => { const a = PRESSURE.life[k], b = PRESSURE.slow[k], s = num(air.slow, 0, 0, 1); return num(own[k], a * (b / a) ** s, least, most); };

  // The wave of one blast. Lengths and times go by the size of it, and by how much slower than sound its front goes.
  function wave(b) {
    const size = Math.sqrt(Math.max(1e-9, b.power) / KILO), slower = SOUND / b.speed, w = { blast: b, x: b.x, y: b.y, speed: b.speed, age: 0, was: 0, front: 0, size, slower, pull: set("pull", 0, 100), push: PUSH * size * slower, dip: PULL * size * slower * set("long", 0.01, 100), behind: 0, over: 0 };
    w.behind = (w.push + w.dip) * w.speed; w.over = b.reach / b.speed + w.push + w.dip; live.push(w); if (live.length > max) live.shift(); return w;
  }
  // How much of the push comes back as a pull at `far` metres: little close by, where the push is hardest, and nearly all of it further off.
  const returns = (w, far) => { const z = far / w.size; return (w.pull * z) / (z + 1.6); };
  // What the air does at `far` metres of it now, in kPa as in life: however slowly it goes by, it is as strong.
  function press(w, far) {
    const t = w.age - far / w.speed; if (!(t >= 0)) return 0; const all = blasts.level(w.blast, far); if (!(all > 0)) return 0;
    if (t < w.push) return ((2 * all) / (PUSH * w.size)) * (1 - t / w.push) / 1000;
    const u = (t - w.push) / w.dip; return u < 1 ? Math.max(LOWEST, ((-12 * all * returns(w, far)) / ((w.dip / w.slower) * 1000)) * u * (1 - u) * (1 - u)) : 0;
  }

  const air = {
    /** 0 as in life, to 1, slow and heavy. Can be set at any time: what goes off from then on goes by it. */
    slow,
    /** m/s, for `speed` of a blast. */
    get speed() { return set("speed", 0.1, 1e9); },
    /** The waves on their way, for a picture: `x`, `y`, `front` (m it has gone), `behind` (m from there back to where the air is normal again). */
    list: live,
    /** Once after every `blasts.step()`. -> how many things were pulled */
    step(dt = bodies.stepTime) {
      time += dt; for (const b of blasts.list) if (b.gone && b.age > 0 && b.power > 0 && !known.has(b)) { known.add(b); wave(b).age = Math.max(0, b.age - dt); }
      let n = 0; for (let i = 0; i < live.length; i++) {
        const w = live[i], b = w.blast; w.was = w.age; w.age += dt; w.front = Math.min(w.age * w.speed, b.reach); if (w.was > w.over) { live.splice(i--, 1); continue; } if (!(w.pull > 0)) continue;
        const all = bodies.list, wide = w.age * w.speed; for (let k = 0; k < all.length; k++) {
          const o = all[k], r = o.radius, dx = w.x - o.x, dy = w.y - o.y, d2 = dx * dx + dy * dy; if (d2 > (wide + r) * (wide + r) || o.held) continue;
          const d = Math.sqrt(d2), far = d > r ? d - r : 0, t = w.age - far / w.speed - w.push; if (!(t > 0 && d > 0) || t - dt >= w.dip) continue;
          const m = o.mass, angular = corners && !!o.shapes; let J = blasts.level(b, far) * returns(w, far) * (through(t / w.dip) - through((t - dt) / w.dip)); if (!(J > 0)) continue;
          J *= angular ? num(bodies.facing(o, w.x, w.y), 0, 0, 1e12) : Math.PI * r * r; if (!(J > LEAST * m)) continue; if (shields) J *= num(shields(w.x, w.y, o.x, o.y, o), 1, 0, 1);
          // (no faster inwards than brings it to the middle a while after the pull has let go, or what is light would shoot out at the other side)
          const most = (Math.min(w.speed, d / (2.5 * w.dip - t)) - (o.vx * dx + o.vy * dy) / d) * m; if (J > most) J = most; if (!(J > LEAST * m)) continue; bodies.shove(o, (J * dx) / d, (J * dy) / d); n++;
        }
      }
      return n;
    },
    /** What the air does at a place now: kPa over what is normal, or under it. As in life at any `slow`, so a pane that gives way at -3 does so at all of them. */
    at(x, y) { let p = 0; for (const w of live) p += press(w, Math.sqrt((x - w.x) * (x - w.x) + (y - w.y) * (y - w.y))); return p < LOWEST ? LOWEST : p; },
    /** And how it blows there, in m/s: outwards as the front goes by, and back in. For smoke, grass, flames and rain; what has weight is pulled by `step`. */
    wind(x, y, out = /** @type {any} */ ({})) {
      out.x = out.y = 0; for (const w of live) { const dx = x - w.x, dy = y - w.y, d = Math.sqrt(dx * dx + dy * dy); if (!(d > 0)) continue; const v = (press(w, d) * DRIVES) / w.slower / d; out.x += dx * v; out.y += dy * v; } return out;
    },
    /** For the camera at a place: -1 to 1 each way, thrown back by the push and drawn in by the pull. In place of a shake, and nothing for who asks for less motion. */
    sway(x, y, out = /** @type {any} */ ({})) {
      out.x = out.y = 0; for (const w of live) { const dx = x - w.x, dy = y - w.y, d = Math.sqrt(dx * dx + dy * dy), p = press(w, d), v = d > 0 && p ? p / (Math.abs(p) + (p > 0 ? 40 : 10)) / d : 0; out.x += dx * v; out.y += dy * v; } const L = Math.sqrt(out.x * out.x + out.y * out.y); if (L > 1) { out.x /= L; out.y /= L; } return out;
    },
    /** How dull the ears are at a place, 0 to 1, for `sound.set({ dull })`: at once as a hard front goes by, and clear again after `back` seconds. Once after every `step`, where the game listens. */
    ears(x, y) {
      const left = back > 0 ? deaf * Math.max(0, 1 - (time - deafAt) / back) : 0; let most = 0;
      for (const w of live) { const far = Math.sqrt((x - w.x) * (x - w.x) + (y - w.y) * (y - w.y)), t = far / w.speed; if (t <= w.age && (t > w.was || w.was === 0)) { const p = (2 * blasts.level(w.blast, far)) / (PUSH * w.size) / 1000; most = Math.max(most, Math.min(1, Math.max(0, p - 10) / 90)); } }
      if (most > left) { deaf = most; deafAt = time; return most; } return left;
    },
    /** What one wave does at so many metres from its middle, in kPa. */
    press,
    /** All of them forgotten, and the ears clear. */
    clear() { live.length = 0; deaf = 0; },
  };
  return air;
}
