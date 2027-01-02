/* ----- blasts: a push that falls off with distance, and chains of them ------
 *
 * Something goes off among the bodies of `fried-body` and throws them about.
 *
 *   const bodies = createBodies(), blasts = createBlasts(bodies);
 *   blasts.set({ x: 20, y: 0, power: 600, reach: 12 });
 *   bodies.step(); bodies.meetAll(); blasts.step();
 *
 * Rules only: no picture (`fried-burst` has one), no sound, no clock and no
 * `Math.random`. What a blast reaches gets a kick by how big it is, so what is
 * big and light flies far and what is small and heavy stays. The front takes
 * its time, so what is near goes first, and it throws nothing faster than it
 * goes itself.
 *
 * What is armed goes off by itself once a blast reaches it: a row of barrels.
 * Each goes off once, so a chain always ends. What breaks is the game's to
 * say, in `onReach`: the pieces it makes are bodies like any other, and get
 * the kick by their own size.
 *
 * A world of things with corners does too (`fried-solid`): where it says with
 * `facing` how much of a thing is turned to a point, a thing is pushed part by
 * part, so a bomb under the bow of a ship lifts her bow.
 *
 * Numbers as in `fried-body`: metres, seconds, kilograms. `power` is the kick
 * at 1 m in N·s for each square metre that is turned to it. 600 is about a
 * kilogram of TNT on the ground.
 * -------------------------------------------------------------------------- */

/** What a blast is where nothing else is said. power: N·s for a square metre at 1 m; reach: m; speed: m/s of its front; up: how much the ground turns it upwards; twirl: how much of it spins what it hits; near: nearer than this counts as this. */
export const BLAST = Object.freeze({ power: 600, reach: 12, speed: 340, up: 0.3, twirl: 0.5, near: 0.5, wait: 0 });
const MOST = { power: 1e9, reach: 1e6, speed: 1e9, up: 100, twirl: 10, near: 1e6, wait: 1e6 }, LEAST = { speed: 0.1, near: 1e-3, reach: 1e-3 };
const SPOT = ["x", "y", "data"], ROUNDS = 8;

const num = (v, of, least, most) => (typeof v !== "number" || v !== v ? of : v < least ? least : v > most ? most : v);
function check(where, o, more) { for (const k in o) if (!(k in BLAST) && !more.includes(k)) throw new TypeError(`${where}: a blast has no ${k}; it has ${[...more, ...Object.keys(BLAST)].join(", ")}`); }

/**
 * Blasts among `bodies`, a world of `createBodies`, or of things with corners, which has `facing`, `back` and `spot` besides.
 * shields(x0, y0, x1, y1, body): 0 to 1, how much of it gets past what stands between;
 * onReach(hit): told of each body as the front gets to it, before it is pushed: false, and it isn't pushed;
 * onBlast(blast): told as one goes off. lull: seconds in which `felt` tells only of harder ones. Anything of BLAST in here is the normal one for all of them.
 * @param {any} bodies @param {any} [options]
 */
export function createBlasts(bodies, { shields = null, onReach = null, onBlast = null, lull = 1, seed = 1, ...rules } = {}) {
  if (!bodies || typeof bodies.shove !== "function") throw new TypeError("createBlasts: it takes the bodies that createBodies made, or things with corners");
  check("createBlasts", rules, []);
  const top = bodies.view === "top", of = (o, k) => num(o[k], num(rules[k], k === "up" && top ? 0 : BLAST[k], LEAST[k] ?? 0, MOST[k]), LEAST[k] ?? 0, MOST[k]);
  /** @type {any[]} */ const live = [], armed = new Map(), /** @type {any[]} */ lit = [], known = new Set();
  let time = 0, dice = (seed >>> 0) || 1, heard = 0, heardAt = -Infinity;
  const rand = () => (dice = (Math.imul(dice, 48271) >>> 0) % 2147483647 || 1) / 2147483647;
  const corners = typeof bodies.facing === "function" && typeof bodies.back === "function" && typeof bodies.spot === "function", from = { x: 0, y: 0 }, zero = { x: 0, y: 0 }, to = { x: 0, y: 0 };
  // What one body gets, before the shields: how far off it is, where it is caught, N·s in all, the work that does (J), and what is left of it as a push and as a turn.
  const got = { far: 0, x: 0, y: 0, kick: 0, work: 0, jx: 0, jy: 0, turn: 0 };
  const hit = { body: null, blast: null, kick: 0, energy: 0, hard: 0, x: 0, y: 0, nx: 0, ny: 1, far: 0 };

  // What comes by at `far` metres: one over the distance, and down to nothing over the last half of its reach.
  const level = (b, far) => { const d = far > b.near ? far : b.near, left = 2 * (1 - far / b.reach); return left <= 0 ? 0 : (b.power / d) * (left < 1 ? left : 1); };
  const past = (b, x, y, body) => (shields ? num(shields(b.x, b.y, x, y, body), 1, 0, 1) : 1);

  function starts(b) { b.age = 0; b.front = 0; b.was = -1; b.gone = true; b.reached = new Set(); live.push(b); if (onBlast) onBlast(b); }
  // The body's own numbers, as fried-body reads them: no less than it lets them be.
  const sizeOf = (body) => num(body.radius, 0.5, 1e-3, 1e4), massOf = (body) => num(body.mass, 1, 1e-3, 1e12);

  // What a kick does to so many kilograms that are free to go: no faster than the front.
  const work = (kick, m, b) => { const v = Math.min(kick / m, b.speed); return (m * v * v) / 2; };
  // Round: all of it at its side, and through its middle.
  function round(b, body, r, m) {
    const dx = body.x - b.x, dy = body.y - b.y, d = Math.sqrt(dx * dx + dy * dy), nx = d > 0 ? dx / d : 0, ny = d > 0 ? dy / d : 1;
    got.far = d > r ? d - r : 0; got.x = body.x - nx * (d < r ? d : r); got.y = body.y - ny * (d < r ? d : r); got.kick = level(b, got.far) * Math.PI * r * r; got.work = work(got.kick, m, b); got.jx = got.kick * nx; got.jy = got.kick * ny; got.turn = 0;
  }
  // With corners: each part by how broad and how near it is, and together no more than the whole turns to it, as the parts hide each other. Reckoned in the thing's own drawing.
  function angular(b, body) {
    const S = body.shapes, { x, y } = bodies.back(body, b.x, b.y, from); let far = Infinity, px = x, py = y, W = 0, K = 0, E = 0, jx = 0, jy = 0, turn = 0;
    for (const s of S) {
      const p = s.points; let mx = s.x, my = s.y, d2 = Infinity, qx = x, qy = y, broad = 2 * s.radius, area = Math.PI * s.radius * s.radius;
      if (p) {
        const n = p.length; mx = my = area = 0; for (let i = 0; i < n; i += 2) { mx += p[i]; my += p[i + 1]; area += (p[i] * p[(i + 3) % n] - p[i + 1] * p[(i + 2) % n]) / 2; } mx /= n / 2; my /= n / 2; const dx = mx - x, dy = my - y, L = Math.sqrt(dx * dx + dy * dy) || 1; let inside = true, lo = Infinity, hi = -Infinity;
        for (let i = 0; i < n; i += 2) {
          const ax = p[i], ay = p[i + 1], ex = p[(i + 2) % n] - ax, ey = p[(i + 3) % n] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), cx = ax + ex * t, cy = ay + ey * t, e2 = (x - cx) * (x - cx) + (y - cy) * (y - cy), side = (ay * dx - ax * dy) / L;
          if (e2 < d2) { d2 = e2; qx = cx; qy = cy; } if (ex * (y - ay) - ey * (x - ax) < 0) inside = false; if (side < lo) lo = side; if (side > hi) hi = side;
        }
        if (inside) { d2 = 0; qx = x; qy = y; } broad = hi - lo;
      } else { const L = Math.hypot(mx - x, my - y), k = L > s.radius ? 1 - s.radius / L : 0; qx = x + (mx - x) * k; qy = y + (my - y) * k; d2 = (L * k) * (L * k); }
      const d = Math.sqrt(d2), deep = s.deep || 1, w = broad * deep, j = level(b, d) * w, dx = mx - x, dy = my - y, L = Math.sqrt(dx * dx + dy * dy); if (d < far) { far = d; px = qx; py = qy; }
      W += w; K += j; E += work(j, Math.max(1e-9, Math.abs(area) * deep * (s.density || 1)), b); if (L > 0) { const fx = (j * dx) / L, fy = (j * dy) / L; jx += fx; jy += fy; turn += (mx - body.cx) * fy - (my - body.cy) * fx; } else if (S.length === 1) jy += j;
    }
    const k = W > 0 ? Math.min(1, num(bodies.facing(body, b.x, b.y), W, 0, 1e12) / W) : 0; bodies.spot(body, px, py, to); got.far = far; got.x = to.x; got.y = to.y; got.kick = K * k; got.work = E * k * k; got.turn = turn * k;
    bodies.spot(body, 0, 0, zero); bodies.spot(body, jx * k, jy * k, to); got.jx = to.x - zero.x; got.jy = to.y - zero.y;
  }

  function reaches(b, body, late) {
    let r = sizeOf(body), m = massOf(body); const dx = body.x - b.x, dy = body.y - b.y; if (Math.sqrt(dx * dx + dy * dy) - r > b.front) return false;
    const many = corners && !!body.shapes, look = () => (many ? angular(b, body) : round(b, body, r, m)); look();
    if (got.far > b.front) return false; b.reached.add(body); if (body === b.body || (late && got.far <= b.was)) return false;
    const by = level(b, got.far); if (!(by > 0)) return false; const k = past(b, body.x, body.y, body); if (!(k > 0)) return false;
    let J = Math.sqrt(got.jx * got.jx + got.jy * got.jy), nx = J > 0 ? got.jx / J : 0, ny = J > 0 ? got.jy / J : 1;
    hit.body = body; hit.blast = b; hit.kick = k * got.kick; hit.energy = k * k * got.work; hit.hard = Math.min((k * J) / m, b.speed); hit.far = got.far; hit.nx = nx; hit.ny = ny; hit.x = got.x; hit.y = got.y;
    const a = armed.get(body); if (a && k * by >= a.from) { armed.delete(body); lit.push({ body, o: a.o, at: time + (a.wait === undefined ? 0.05 + 0.1 * rand() : a.wait) }); }
    const goes = onReach ? onReach(hit) : true; if (goes === false || body.held || !bodies.list.includes(body)) return true;
    // (it broke, and what is left of it is smaller: that gets what is its own, and not what the whole would have got)
    if (massOf(body) !== m || sizeOf(body) !== r) { m = massOf(body); r = sizeOf(body); look(); J = Math.sqrt(got.jx * got.jx + got.jy * got.jy); nx = J > 0 ? got.jx / J : 0; ny = J > 0 ? got.jy / J : 1; }
    const all = k * J; J = Math.min(all / m, b.speed) * m; if (b.up) { ny += b.up; const L = Math.sqrt(nx * nx + ny * ny); if (L > 0) { nx /= L; ny /= L; } else { nx = 0; ny = 1; } }
    bodies.shove(body, J * nx, J * ny);
    // (it never catches a thing quite in the middle: off it by up to half its radius, one way or the other, and less where many parts make up for each other)
    if (many) { const most = b.speed / r, arm = b.twirl ? ((rand() - 0.5) * b.twirl * r) / Math.sqrt(body.shapes.length) : 0, spin = (k * got.turn + J * arm) / num(body.turns, m * r * r, 1e-9, 1e18); body.spin += spin > most ? most : spin < -most ? -most : spin; return true; }
    const rim = body.rim === Infinity ? 0 : num(body.rim, 0.4, 0.01, 1e6); if (b.twirl && rim) body.spin += ((rand() - 0.5) * b.twirl * J) / (rim * m * r);
    if (body.soft) bodies.dent(body, J / m, nx, ny);
    return true;
  }

  function make(o, body) {
    const b = { x: num(o.x, 0, -1e12, 1e12), y: num(o.y, 0, -1e12, 1e12), data: o.data ?? null, body, age: 0, front: 0, was: -1, gone: false, over: false, reached: null };
    for (const k of Object.keys(BLAST)) b[k] = of(o, k); if (b.wait > 0) { b.at = time + b.wait; live.push(b); } else starts(b); return b;
  }

  const blasts = {
    /** Those that are on their way, and those that wait to go off. */
    list: live,
    /** One more. What isn't named is as in BLAST; `data` is the game's own. With `wait` it goes off that many seconds from now. -> the blast */
    set(o = /** @type {any} */ ({})) {
      check("set", o, SPOT); return make(o, null);
    },
    /** This body goes off once a blast reaches it, after `wait` seconds (0.05 to 0.15 if left out), and is gone. from: how much has to come by, in the measure of power. Armed twice, the last one counts; null disarms it. */
    arm(body, o = /** @type {any} */ ({})) {
      if (o === null) { armed.delete(body); return body; } check("arm", o, ["from", "data"]); const { from, wait, ...rest } = o;
      armed.set(body, { o: rest, from: num(from, 0, 0, 1e12), wait: wait === undefined ? undefined : num(wait, 0, 0, MOST.wait) }); return body;
    },
    /** Whether it is still to go off. */
    isArmed: (body) => armed.has(body) || lit.some((l) => l.body === body),
    /** Whether its fuse burns: it goes off in a moment. */
    isLit: (body) => lit.some((l) => l.body === body),
    /** Sets off an armed one by hand, in `wait` seconds. -> whether it was armed */
    light(body, wait = 0) { const a = armed.get(body); if (!a) return false; armed.delete(body); lit.push({ body, o: a.o, at: time + num(wait, 0, 0, MOST.wait) }); return true; },
    /** Once after every `bodies.step()`. -> how many bodies were reached */
    step(dt = bodies.stepTime) {
      if (!live.length && !lit.length) { time += dt; return 0; }
      time += dt; let n = 0;
      for (let i = 0; i < lit.length; i++) { const l = lit[i]; if (l.at > time + 1e-9) continue; lit.splice(i--, 1); if (!bodies.list.includes(l.body)) continue;          // (the game took it away meanwhile)
        bodies.remove(l.body); make({ ...l.o, x: l.body.x, y: l.body.y, wait: 0 }, l.body); }
      for (let i = 0; i < live.length; i++) {
        const b = live[i]; if (!b.gone) { if (b.at > time + 1e-9) continue; live.splice(i--, 1); starts(b); continue; }
        if (b.over) { live.splice(i--, 1); b.reached = null; continue; }          // (one step later, so that `felt` still hears of it)
        b.age += dt; b.was = b.age > dt ? b.front : -1; b.front += b.speed * dt;
        // (pieces that `onReach` makes lie behind the front too: they are looked at in the same step. What came apart since the last one, as in a crash, got its push as a whole)
        for (let round = 0, more = true; more && round < ROUNDS; round++) { more = false; for (const body of bodies.list.slice()) if (!b.reached.has(body) && bodies.list.includes(body)) { if (reaches(b, body, round === 0 && b.was >= 0 && !known.has(body))) n++; if (b.reached.has(body)) more = true; } if (!onReach) break; }
        if (b.front > b.reach) b.over = true;
      }
      known.clear(); if (live.length) for (const body of bodies.list) known.add(body);
      return n;
    },
    /** What came by at a place in the last step, in the measure of `power`, 0 if nothing did. For the hit stop and the shake, where the player or the camera is: in a chain, only what is harder than what was felt in the last `lull` seconds. */
    felt(x, y) {
      let most = 0; for (const b of live) if (b.gone) { const far = Math.hypot(x - b.x, y - b.y); if (far <= b.front && far > b.was) most = Math.max(most, level(b, far) * past(b, x, y, null)); }
      if (!(most > 0) || (time - heardAt < lull && most <= heard)) return 0; heard = most; heardAt = time; return most;
    },
    /** What one of them would be at so many metres, for a picture of it. */
    level,
    /** All of them, and what is armed or lit, forgotten. */
    clear() { for (const b of live) { b.reached = null; b.over = true; } live.length = lit.length = 0; armed.clear(); heardAt = -Infinity; },
  };
  return blasts;
}
