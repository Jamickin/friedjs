// fried-elements.js -- optional addon: light, fire and water that act on each other.
//
// fried-light, fried-fire and fried-fluid each draw one thing well and know
// nothing of the others. This is the table they stand on: a ground, seen from
// above, that remembers for every character how wet it is, how much there is
// to burn, how hard it burns and how high a wall stands there. Each step it
// asks the three engines what they are doing and tells each what the others
// did:
//
//   - fire throws light: what burns becomes lamps for fried-light, however much of it burns;
//   - water puts it out: where fried-fluid's water lies, the ground is wet,
//     and wet ground goes out and won't catch;
//   - walls block both: the same wall stops the flames from spreading, turns
//     the water aside, and throws a shadow (a `firebreak` or a `dam` stops only the one, and
//     lies flat);
//   - wet things don't burn until they are dry again, and a fire beside them
//     dries them sooner.
//
//   const world = createElements(cols, rows);
//   world.paint("fuel", 4, 20, 40, 20, { radius: 1 });     // a trail of straw
//   world.paint("wall", 30, 10, 30, 26);                   // a wall across it
//   world.addWick({ x: 36, y: 12, tall: 2 });              // a candle
//   world.ignite(5, 20);
//   // a finger went from (x0, y0) to (x1, y1) over dt seconds:
//   world.pour(x0, y0, x1, y1, { dt });
//   // each frame:
//   world.update(loop.time);
//   if (world.moved) {
//     const L = world.relight({ ambient: 0.05 });          // a fried-light lighting: r, g, b, lum
//     drawTheGround(grid, world, L);                       // yours
//     world.draw(grid, { water: BLUES, fire: { colors: REDS } });
//     renderer.draw(grid);
//   }
//
// The fields (`wet`, `fuel`, `burn`, `ash`, `wall`, `hot`, `firebreak`, `dam`) are plain arrays,
// one number a character: read them to draw the ground, write into them to change it. Nothing in
// here is a rule you can't set (`ELEMENT_RULES`). Plain data, runs in Node; the same
// seed and the same acts give the same fire. Made for one size: after a resize make another.
import { litColor } from "./fried-grid.js";
import { createFire } from "./fried-fire.js";
import { createFluid } from "./fried-fluid.js";
import { createLighting, shareLight } from "./fried-light.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** What a wall, water and fire do to each other, and how fast: the defaults of `set`. */
export const ELEMENT_RULES = Object.freeze({
  burn: 8,             // seconds a full load of fuel burns
  spread: 0.7,         // seconds a flame needs to light what is dry one row away (half that, one column away)
  ragged: 0.6,         // 0..1, how unevenly it spreads: 0 is a straight front
  soak: 0.3,           // how thick water has to lie to wet the ground right through
  damp: 0.25,          // 0..1, how wet a thing has to be not to burn
  dry: 40,             // seconds wet ground takes to dry by itself
  boil: 20,            // seconds a flame beside it takes to dry it: longer than `burn`, or fire creeps through what is wet
  flame: 3,            // rows a flame off one character reaches; off a wide fire they go twice as high
  reach: 14,           // rows a big fire's light reaches
  lift: 3,             // rows above the ground a fire's light stands: lower, longer shadows
  bright: 1.6,         // the most light that many flames together throw on one place: past it, each gives its share
  lamps: 96,           // the most squares the ground is cut into: whatever burns in one is one lamp
  shadows: 96,         // how many of those lamps throw shadows
  glow: 0.35,          // how much each burning character lights those beside it
  flicker: 0.25,       // 0..1, how much the light of a flame jumps, in steps
  hold: 3,             // steps it stays as bright before it jumps again, each flame in its own time
  color: 0xff9a48,     // the light of a fire
});
/** The fields of the ground, by name: what `paint` takes. */
export const ELEMENT_FIELDS = Object.freeze(["wet", "fuel", "burn", "ash", "wall", "hot", "firebreak", "dam"]);

const LEAST = { burn: 0.1, spread: 0.02, soak: 0.02, damp: 0.01, dry: 0.1, boil: 0.1, flame: 1, reach: 1, lift: 0.1, bright: 0.1, hold: 1 };
const MOST = { ragged: 1, damp: 1, lamps: 1024, shadows: 1024, flicker: 1 };
const BESIDE = [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [-3, 0], [3, 0]];   // what a wick can light, and be lit by: about a row and a half each way
const BLOCK = 6;                      // rows a square of the ground is high, twice as many columns wide: one lamp each

/** A cell's own number, 0..1, always the same. */
function hash(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * A ground of cols x rows characters where fire, water and light meet. Options:
 * any of `ELEMENT_RULES`, and
 * - `rate`: steps a second (default 10: each picture held, as an old game does).
 * - `seed`: the same seed, the same fire.
 * - `water`: settings for its `createFluid`, or false for a ground with none.
 * - `fire`: settings for its `createFire`.
 * - `lighting`: false for no light (and none of its cost).
 * - `smooth`: fried-smooth's setting: flames, water, light and ground drawn between the steps, which
 *   stay the same: what burns, how fast and how far, is no different. Left out: 8-bit.
 */
export function createElements(cols, rows, opts = {}) {
  if (!(Number.isInteger(cols) && cols > 3 && Number.isInteger(rows) && rows > 3)) throw new Error(`fried-elements: a ground needs whole cols and rows above 3 (got ${cols} x ${rows})`);
  const n = cols * rows, seed = opts.seed ?? 1, rate = opts.rate > 0 ? opts.rate : 10;
  const rules = { ...ELEMENT_RULES };
  const soft = opts.smooth ?? null;
  if (soft && (typeof soft.part !== "function" || typeof soft.frame !== "function")) throw new TypeError(`fried-elements: smooth is createSmooth({ value: 0.5 }), from fried-smooth.js, and got ${JSON.stringify(soft)}`);
  const easy = () => soft !== null && soft.value > 0;
  // What the last step began with, to draw between it and what it came to: kept only for `smooth`.
  /** @type {{ wet: Float32Array, burn: Float32Array, ash: Float32Array, lamps: any[], fired: boolean, flowed: boolean, calm: boolean } | null} */ let past = null;
  /** @type {{ wet: Float32Array, burn: Float32Array, ash: Float32Array } | null} */ let mid = null;
  let part = 1, shown = null, moved = false;
  const wet = new Float32Array(n), fuel = new Float32Array(n), burn = new Float32Array(n), ash = new Float32Array(n), wall = new Float32Array(n);
  const hot = new Float32Array(n);                       // how near to catching what isn't burning yet is
  const firebreak = new Float32Array(n), dam = new Float32Array(n);   // what stops the flames alone, and the water alone
  const fields = { wet, fuel, burn, ash, wall, hot, firebreak, dam };
  const bed = new Float32Array(n), shine = new Uint32Array(n), stood = new Float32Array(n), held = new Uint8Array(n);
  const water = opts.water === false ? null : createFluid(cols, rows, { inks: 1, viscosity: 0.35, halfLife: 14, stirLife: 1.2, swirl: 0.15, smooth: soft, ...opts.water });
  const fire = createFire(cols, rows, { flicker: 0.2, turbulence: 0.5, warm: 0, seed, smooth: soft, ...opts.fire });
  fire.setBed(bed);
  const L = opts.lighting === false ? null : createLighting(cols, rows, { aspect: 2, smooth: soft });
  /** @type {{ id: number, x: number, y: number, tall: number, power: number, reach: number, color: number, lit: boolean, hot: number }[]} */
  const wicks = [];
  let named = 0, ticks = 0, last = null, burning = 0, damp = 0, flames = 0;
  const catching = [], lamps = new Map();
  const happened = { caught: [], doused: [], burnt: [], lit: [], out: [] };
  const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
  const place = (name, ...at) => { if (!at.every(Number.isFinite)) throw new Error(`fried-elements: ${name} needs numbers for where (got ${at.join(", ")})`); };

  // A wall or a dam painted (or taken away) since the last time: the water and the light hear of it.
  function sayWalls() {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const h = wall[i], stops = h > 0 || dam[i] > 0 ? 1 : 0;
      if (stops !== held[i]) { held[i] = stops; changed = true; }
      if (h === stood[i]) continue;
      if (h > 0 !== stood[i] > 0) cut = 0;
      stood[i] = h;
      if (L) L.height[i] = h > 0 ? h : 0;
    }
    if (changed && water) water.setWalls(held);
  }

  // Fire at (x, y), `far` rows away (0 is right there), warms one character for `dt` seconds.
  function warm(x, y, far, dt, even = false) {
    if (!inside(x, y)) return;
    const i = y * cols + x;
    if (wall[i] > 0 || burn[i] > 0 || firebreak[i] > 0) return;
    if (wet[i] > 0) { wet[i] = Math.max(0, wet[i] - dt / rules.boil); if (wet[i] >= rules.damp) return; }
    if (!(fuel[i] > 0)) return;
    // (Dry straw in one place, damp in another: each cell takes its own time.)
    const own = even ? 1 : 1 + (hash(x, y, seed) * 2 - 1) * rules.ragged * 0.9;
    hot[i] += dt / (rules.spread * Math.max(0.25, far) * own);
    if (hot[i] >= 1) catching.push(i);
  }
  function around(x, y, dt) { warm(x - 1, y, 0.5, dt); warm(x + 1, y, 0.5, dt); warm(x, y - 1, 1, dt); warm(x, y + 1, 1, dt); }

  // Whether there is a way straight from one character to another: none on it that `stops`, nor two corner to corner.
  const noFire = (i) => wall[i] > 0 || firebreak[i] > 0, noWater = (i) => wall[i] > 0 || dam[i] > 0;
  function openTo(x0, y0, x1, y1, bars) {
    const stops = (x, y) => bars(y * cols + x), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let q = 1, px = x0, py = y0; q <= n; q++) {
      const x = Math.round(x0 + ((x1 - x0) * q) / n), y = Math.round(y0 + ((y1 - y0) * q) / n);
      if (inside(x, y) && (stops(x, y) || (x !== px && y !== py && inside(px, py) && stops(x, py) && stops(px, y)))) return false;
      px = x; py = y;
    }
    return true;
  }

  // A firebreak between a wick and what is `a` columns beside it.
  function broken(x, y, a) {
    for (let q = Math.sign(a); q !== a; q += Math.sign(a)) if (inside(x + q, y) && firebreak[y * cols + x + q] > 0) return true;
    return false;
  }

  function keep() {
    const calm = resting();
    if (!past) past = { wet: new Float32Array(n), burn: new Float32Array(n), ash: new Float32Array(n), lamps: [], fired: false, flowed: false, calm };
    past.wet.set(wet); past.burn.set(burn); past.ash.set(ash);
    past.lamps = L ? lampsNow(true) : [];
    past.fired = past.flowed = false; past.calm = calm;
  }
  // The picture is `p` of the way from there to here; what took no step has nothing to show between.
  function between(p) {
    part = past && p >= 0 && p < 1 ? p : 1;
    fire.between(past && past.fired ? part : 1);
    if (water) water.between(past && past.flowed ? part : 1);
  }
  // Nothing burns, runs, dries or cools.
  function resting() {
    if (burning || flames || damp || catching.length || (water && !water.calm) || fire.top(0, cols - 1, 0.01) >= 0) return false;
    // (What is still cooling, and what the page has written into the fields since the last step.)
    for (let i = 0; i < n; i++) if (burn[i] > 0 || wet[i] > 0 || hot[i] > 0) return false;
    return true;
  }

  function step(dt) {
    if (easy()) keep(); else past = null;
    between(1);
    ticks++;
    sayWalls();
    // (Written hot enough by the page: it catches, like what a flame has warmed.)
    for (let i = 0; i < n; i++) if (hot[i] >= 1 && fuel[i] > 0 && !(burn[i] > 0) && !(wall[i] > 0) && !(firebreak[i] > 0) && wet[i] < rules.damp) catching.push(i);
    // Where the water is now, the ground is wet.
    if (water) {
      if (!water.calm) { water.step(dt); if (past) past.flowed = true; }
      if (!water.calm) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
        const w = water.ink(x, y, 0) / rules.soak;
        if (w > wet[i] && w > 0.1) wet[i] = w > 1 ? 1 : w;
      }
    }
    // What burns: put out, or a little less of it left, and what is beside it warmer.
    burning = damp = 0;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      if (wall[i] > 0) { burn[i] = wet[i] = hot[i] = 0; continue; }
      if (firebreak[i] > 0) burn[i] = hot[i] = 0;
      if (burn[i] > 0) {
        if (wet[i] >= rules.damp) { burn[i] = hot[i] = 0; happened.doused.push(i); }
        else {
          fuel[i] -= dt / rules.burn;
          if (fuel[i] > 0) { burn[i] = Math.min(1, burn[i] + dt * 2.5); burning++; around(x, y, dt * burn[i]); }
          else { fuel[i] = burn[i] = hot[i] = 0; ash[i] = 1; happened.burnt.push(i); }
        }
      } else if (hot[i] > 0) hot[i] = Math.max(0, hot[i] - dt * 0.25);
      if (wet[i] > 0) { wet[i] = Math.max(0, wet[i] - dt / rules.dry); damp++; }
    }
    // A wick is a flame that never runs out of fuel; everything else about it is the same.
    flames = 0;
    for (const w of wicks) {
      const x = Math.floor(w.x), y = Math.floor(w.y), i = y * cols + x;
      if (!inside(x, y) || wall[i] > 0) { if (w.lit) flames++; continue; }      // (off the ground, or up on a wall: out of reach)
      if (w.lit && wet[i] >= rules.damp) { w.lit = false; w.hot = 0; happened.out.push(w.id); }
      if (w.lit) { flames++; warm(x, y, 0.25, dt); for (const [a, b] of BESIDE) if (!broken(x, y, a)) warm(x + a, y + b, Math.abs(a) / 2 + Math.abs(b), dt); }
      else if (wet[i] < rules.damp) {
        let near = burn[i];
        for (const [a, b] of BESIDE) if (inside(x + a, y + b) && !broken(x, y, a)) near = Math.max(near, burn[(y + b) * cols + x + a]);
        w.hot = near > 0 ? w.hot + (dt * near) / rules.spread : 0;
        if (w.hot >= 1) { w.lit = true; w.hot = 0; flames++; happened.lit.push(w.id); }
      }
    }
    for (const i of catching) if (!(burn[i] > 0)) { burn[i] = 0.4; hot[i] = 0; burning++; happened.caught.push(i); }
    catching.length = 0;
    // The flames themselves: what burns is their fuel, and a wick's stands at its tip.
    if (burning || flames || fire.top(0, cols - 1, 0.01) >= 0) {
      for (let i = 0; i < n; i++) bed[i] = burn[i] > 0 ? burn[i] * (0.5 + 0.5 * Math.min(1, fuel[i] * 2.5)) : 0;
      for (const w of wicks) {
        const x = Math.floor(w.x), y = Math.floor(w.y - w.tall);
        if (w.lit && inside(x, y)) bed[y * cols + x] = Math.max(bed[y * cols + x], w.power);
      }
      fire.set({ height: rules.flame });
      fire.tick(Math.max(1, Math.round(dt * 20)));
      if (past) past.fired = true;
    }
  }

  // The light a flame gives this step: it jumps in steps, never glides, and holds each a while. (Were
  // they all to jump at every step, many flames would have the whole ground drawn again each time.)
  const jump = (k, much) => Math.round((1 - rules.flicker * much * hash(k, Math.floor(ticks / rules.hold + hash(k, 7, seed)), seed + 5)) * 10) / 10;

  // The ground in squares, a lamp for each that burns, so that no fire is left without one and none
  // takes another's: on a big ground the squares are bigger, not fewer of them lit. A wall through a
  // square makes two of it: a fire on one side has nothing to do with the light on the other.
  // `square` has, for each character, its square's name: the first character in it.
  const square = new Int32Array(n), walk = [];
  let cut = 0;
  function cutUp() {
    cut = rules.lamps;
    const most = Math.max(1, Math.floor(cut));
    let high = BLOCK;
    while (Math.ceil(cols / (high * 2)) * Math.ceil(rows / high) > most) high++;
    const wide = high * 2, across = Math.ceil(cols / wide);
    square.fill(-1);
    let names = 0;
    for (let i = 0; i < n; i++) {
      if (square[i] >= 0 || wall[i] > 0) continue;
      names++;
      const bx = Math.floor((i % cols) / wide), by = Math.floor(i / cols / high);
      square[i] = i; walk.push(i);
      while (walk.length) {
        const j = walk.pop(), x = j % cols, y = (j - x) / cols;
        const to = (a, b) => { const q = b * cols + a; if (inside(a, b) && square[q] < 0 && !(wall[q] > 0) && Math.floor(a / wide) === bx && Math.floor(b / high) === by) { square[q] = i; walk.push(q); } };
        to(x - 1, y); to(x + 1, y); to(x, y - 1); to(x, y + 1);
      }
    }
    // (All nooks and corners: the squares alone, or there would be a lamp for each.)
    if (names > most * 2) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) square[i] = -2 - (Math.floor(y / high) * across + Math.floor(x / wide));
  }

  // (Each by where it stands, for `smooth`: one that moves on goes out here and comes up there.)
  function lampsNow(placed = false) {
    const list = lightsNow();
    if (placed) for (const q of list) q.id += ` ${q.x},${q.y}`;
    return list;
  }
  function lights() {
    const now = lampsNow(easy());
    if (!(part < 1)) return shareLight(now, { most: rules.bright });
    const was = new Map(past.lamps.map((q) => [q.id, q])), out = [];
    for (const q of now) { const a = was.get(q.id); was.delete(q.id); out.push({ ...q, power: (a ? a.power : 0) * (1 - part) + q.power * part }); }
    for (const q of was.values()) out.push({ ...q, power: q.power * (1 - part) });
    return shareLight(out, { most: rules.bright });
  }
  function lightsNow() {
    const out = [], found = new Map();
    sayWalls();
    if (burning && rules.lamps > 0) {
      if (cut !== rules.lamps) cutUp();
      for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
        if (!(burn[i] > 0)) continue;
        const k = square[i];
        let s = found.get(k);
        if (!s) found.set(k, (s = { k, sum: 0, x: 0, y: 0, near: 0, i: 0, far: Infinity }));
        s.sum += burn[i]; s.x += burn[i] * (x + 0.5); s.y += burn[i] * (y + 0.5);
      }
      for (const s of found.values()) {
        s.x /= s.sum; s.y /= s.sum;
        // (A lamp that moves is worked out afresh, so it stays where it is until its fire has moved on.)
        const at = lamps.get(s.k);
        s.at = at && Math.abs(at.x - s.x) <= 3 && Math.abs(at.y - s.y) <= 1.5 ? at : null;
      }
      // It stands on what burns nearest the middle of it: the middle itself may be a wall, or bare.
      for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
        if (!(burn[i] > 0)) continue;
        const s = found.get(square[i]);
        if (s.at) continue;
        const far = ((x + 0.5 - s.x) / 2) ** 2 + (y + 0.5 - s.y) ** 2;
        if (far < s.far) { s.far = far; s.i = i; }
      }
      for (const s of found.values()) if (!s.at) lamps.set(s.k, (s.at = { x: (s.i % cols) + 0.5, y: Math.floor(s.i / cols) + 0.5, shadows: lamps.get(s.k)?.shadows ?? false }));
    }
    let casting = 0;
    for (const [k, at] of lamps) if (!found.has(k)) lamps.delete(k); else if (at.shadows) casting++;
    // How bright: by all that burns round about, each square giving its part of it, so that a fire
    // that crosses from one square into the next neither flares nor dips.
    const list = [...found.values()], reach = rules.reach;
    for (const s of list) for (const o of list) {
      const q = 1 - (((o.at.x - s.at.x) / 2) ** 2 + (o.at.y - s.at.y) ** 2) / (reach * reach);
      if (q > 0) s.near += o.sum * q * q;
    }
    for (const s of list) {
      // (One that throws shadows goes on throwing them, or they would come and go.)
      if (s.at.shadows ? casting > rules.shadows : casting < rules.shadows) { casting += s.at.shadows ? -1 : 1; s.at.shadows = !s.at.shadows; }
      const big = Math.sqrt(s.near / 6);
      out.push({ id: "fire " + s.k, x: s.at.x, y: s.at.y, h: rules.lift, radius: reach, color: rules.color, power: ((rules.bright * big) / (1 + big)) * (s.sum / s.near) * jump(s.k, 1), shadows: s.at.shadows });
    }
    for (const w of wicks) {
      if (!w.lit) continue;
      const x = Math.floor(w.x), y = Math.floor(w.y), under = inside(x, y) ? wall[y * cols + x] : 0;
      out.push({ id: "wick " + w.id, x: x + 0.5, y: y + 0.5, h: under + w.tall + 1.5, radius: w.reach, color: w.color, power: 0.9 * jump(w.id + 1000, 0.6), shadows: true });
    }
    return out;
  }
  const wickOf = (id) => {
    const w = wicks.find((q) => q.id === id);
    if (!w) throw new Error(`fried-elements: there is no wick ${id}`);
    return w;
  };

  const world = {
    cols, rows, n,
    /**
     * The ground, one number a character (0..1; `wall` is rows high). Read them, or write into them.
     * `hot` is how near a thing is to catching: it cools a quarter a second by itself, and lights at
     * 1. A `firebreak` (bare earth, a line of chalk) stops flames and lets water by, a `dam` stops
     * water and lets flames by; both lie flat and throw no shadow.
     */
    wet, fuel, burn, ash, wall, hot, firebreak, dam,
    /** The engines themselves, for whatever isn't here (`water` and `lighting` are null when left out). */
    water, fire, lighting: L,
    get rules() { return { ...rules }; },
    /** Steps taken. */
    get ticks() { return ticks; },
    /** How many characters burn now, lit wicks not counted. */
    get burning() { return burning; },
    /** Nothing burns, runs, dries or cools: a step would change nothing, so a page can rest. */
    // (With `smooth` a step later, when the picture has caught up.)
    get calm() { return resting() && (!(part < 1) || past.calm); },
    /** Whether the last `update` made another picture: draw when it did. At 8-bit that is every step; with `smooth`, as many as it asks for. */
    get moved() { return moved; },
    /** For a clock of your own (`step`), and a `smooth` that isn't at 8-bit: draws everything `part` (0..1) of the way from before the last step to now, until the next one. */
    between(part) { between(part); return world; },
    /**
     * What to draw the ground by: { wet, burn, ash } as they are in this picture, between two steps with `smooth`. At 8-bit
     * they are the fields themselves. To read, not to write into; ask for it once a picture.
     */
    get seen() {
      if (!(part < 1)) return { wet, burn, ash };
      if (!mid) mid = { wet: new Float32Array(n), burn: new Float32Array(n), ash: new Float32Array(n) };
      for (const [a, b, to] of [[past.wet, wet, mid.wet], [past.burn, burn, mid.burn], [past.ash, ash, mid.ash]]) for (let i = 0; i < n; i++) to[i] = a[i] + (b[i] - a[i]) * part;
      return mid;
    },
    /**
     * What the last steps did, news only when `update` says it took any (until the next step it stays as it is): characters that `caught` fire, were
     * `doused` or `burnt` out (their places in the fields), and wicks `lit` or put `out` (their ids).
     */
    happened,
    /** Changes any of `ELEMENT_RULES` from the next step on. */
    set(next = {}) {
      for (const k of Object.keys(ELEMENT_RULES)) {
        if (next[k] === undefined) continue;
        if (typeof next[k] !== "number" || Number.isNaN(next[k])) throw new Error(`fried-elements: ${k} is a number (got ${next[k]})`);
        rules[k] = clamp(next[k], LEAST[k] ?? 0, MOST[k] ?? Infinity);
      }
      return world;
    },
    /** One step of `dt` seconds. */
    step(dt = 1 / rate) {
      for (const list of Object.values(happened)) list.length = 0;
      if (dt > 0) step(Math.min(dt, 0.5));
      return world;
    },
    /** Steps on to `time` seconds (a loop's clock), `rate` times a second, at most 4 at once. Returns how many it took. */
    update(time) {
      moved = false;
      if (!Number.isFinite(time)) return 0;
      if (last === null || time < last) { last = time; moved = true; return 0; }
      const due = Math.max(0, Math.floor((time - last) * rate + 1e-6)), k = Math.min(4, due);
      if (k) {
        for (const list of Object.values(happened)) list.length = 0;
        for (let q = 0; q < k; q++) step(1 / rate);
        last = due > 4 ? time : last + due / rate;
      }
      const f = easy() ? soft.frame(time, rate) : null, before = part;
      between(f === null ? 1 : soft.part(time, last, rate));
      moved = f === null ? k > 0 || part !== before : f !== shown;
      shown = f;
      return k;
    },
    /**
     * Lays a field along a line from one character to another: "fuel", "wall", "wet", "ash",
     * "burn", "hot", "firebreak" or "dam". `radius` is in rows (0, the default: a line one character thick), `to` what it is
     * set to (default 1; for a wall 2, its height in rows). `to: 0` takes it away. Nothing is
     * laid under a wall but another wall.
     */
    paint(name, x0, y0, x1 = x0, y1 = y0, { radius = 0, to = name === "wall" ? 2 : 1 } = {}) {
      const f = fields[name];
      if (!f) throw new Error(`fried-elements: paint takes one of ${ELEMENT_FIELDS.join(", ")} (got ${name})`);
      place("paint", x0, y0, x1, y1, radius, to);
      const long = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))), ry = Math.max(0, radius), rx = ry * 2;
      for (let q = 0; q <= long; q++) {
        const cx = Math.floor(long ? x0 + ((x1 - x0) * q) / long : x0), cy = Math.floor(long ? y0 + ((y1 - y0) * q) / long : y0);
        for (let y = Math.max(0, Math.ceil(cy - ry)); y <= Math.min(rows - 1, cy + ry); y++) for (let x = Math.max(0, Math.ceil(cx - rx)); x <= Math.min(cols - 1, cx + rx); x++) {
          if (ry > 0 && ((x - cx) / (rx + 0.5)) ** 2 + ((y - cy) / (ry + 0.25)) ** 2 > 1) continue;
          const i = y * cols + x;
          if (name !== "wall" && wall[i] > 0) continue;
          f[i] = to;
          if (name === "fuel" && to > 0) ash[i] = 0;
        }
      }
      return world;
    },
    /**
     * Water poured along a stroke, in characters, over `dt` seconds: `radius` rows wide (1.5),
     * `amount` thick (1). Held in one place it splashes out from there.
     */
    pour(x0, y0, x1 = x0, y1 = y0, { dt = 1 / 15, radius = 1.5, amount = 1 } = {}) {
      place("pour", x0, y0, x1, y1);
      if (!water) return world;
      sayWalls();
      if (x0 === x1 && y0 === y1) water.splash(x0, y0, { ink: 0, amount, radius, power: 14, jets: 5, turn: hash(ticks, 3, seed) });
      else water.stir(x0, y0, x1, y1, { dt, ink: 0, amount, radius, force: 0.5 });
      return world;
    },
    /** A rag along a stroke: takes the share `amount` (1: all) of the water there and of the wet it left, `radius` rows wide (1.5). */
    wipe(x0, y0, x1 = x0, y1 = y0, { radius = 1.5, amount = 1 } = {}) {
      place("wipe", x0, y0, x1, y1, radius, amount);
      sayWalls();
      if (water) water.wipe(x0, y0, x1, y1, { radius, amount });
      const dx = (x1 - x0) / 2, dy = y1 - y0, long = dx * dx + dy * dy, r = Math.max(0.75, radius), left = 1 - clamp(amount, 0, 1);
      for (let b = Math.max(0, Math.floor(Math.min(y0, y1) - r)); b <= Math.min(rows - 1, Math.ceil(Math.max(y0, y1) + r)); b++) for (let a = Math.max(0, Math.floor(Math.min(x0, x1) - r * 2)); a <= Math.min(cols - 1, Math.ceil(Math.max(x0, x1) + r * 2)); a++) {
        const px = (a + 0.5 - x0) / 2, py = b + 0.5 - y0, t = long > 0 ? clamp((px * dx + py * dy) / long, 0, 1) : 0;
        if ((px - dx * t) ** 2 + (py - dy * t) ** 2 < r * r && openTo(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + dy * t), a, b, noWater)) wet[b * cols + a] *= left;
      }
      return world;
    },
    /**
     * Something hot stands at (x, y) for `dt` seconds (default: one step): a stone, a lightning
     * bolt, the sun through a glass. What burns within `radius` rows of it (default 2) warms, the
     * nearest most, and catches when it is hot enough; what is wet dries first. At `power` 1
     * (the default) the nearest takes as long as beside a flame. `size` is how far the hot thing
     * itself reaches, in rows (0): the warmth is counted from its rim. Call it at every step while
     * it stands there. What it warms slower than it cools never catches, and nothing is warmed
     * from the other side of a wall or a firebreak. `stop` is a field of your own, one number a
     * character, that stops this warmth as well where it is over 0 (null: none), and no flame:
     * chalk that a fire runs across and a stone's heat doesn't. `even: true` leaves `ragged` out:
     * by distance alone, so how strong it is says how soon it lights, and no dry straw is first.
     */
    warm(x, y, { radius = 2, power = 1, size = 0, dt = 1 / rate, stop = null, even = false } = {}) {
      place("warm", x, y, radius, power, size, dt);
      if (stop && stop.length !== n) throw new Error(`fried-elements: warm's stop is one number for each character, ${n} of them for ${cols} x ${rows} (got ${stop.length})`);
      const bars = stop ? (i) => noFire(i) || stop[i] > 0 : noFire;
      if (!(dt > 0 && power > 0)) return world;
      const cx = Math.floor(x), cy = Math.floor(y), reach = Math.max(0, size) + Math.max(0, radius) + 0.5;
      for (let b = Math.max(0, Math.ceil(cy - reach)); b <= Math.min(rows - 1, cy + reach); b++) for (let a = Math.max(0, Math.ceil(cx - reach * 2)); a <= Math.min(cols - 1, cx + reach * 2); a++) {
        const far = Math.max(0, Math.sqrt(((a - cx) / 2) ** 2 + (b - cy) ** 2) - Math.max(0, size)), k = 1 - far / (Math.max(0, radius) + 0.5);
        if (k > 0 && openTo(cx, cy, a, b, bars)) warm(a, b, 0.5, dt * power * k, even);
      }
      return world;
    },
    /** Sets light to what can burn within `radius` rows of (x, y), wicks too. Returns how many caught: 0 where all is bare, wet or wall. */
    ignite(x, y, radius = 1) {
      place("ignite", x, y, radius);
      let lit = 0;
      const near = (a, b) => ((a - Math.floor(x)) / 2) ** 2 + (b - Math.floor(y)) ** 2 <= radius * radius + 0.3;
      for (let b = Math.max(0, Math.floor(y - radius)); b <= Math.min(rows - 1, Math.ceil(y + radius)); b++) for (let a = Math.max(0, Math.floor(x - radius * 2)); a <= Math.min(cols - 1, Math.ceil(x + radius * 2)); a++) {
        const i = b * cols + a;
        if (near(a, b) && fuel[i] > 0 && !(burn[i] > 0) && !(wall[i] > 0) && !(firebreak[i] > 0) && wet[i] < rules.damp) { burn[i] = 0.6; burning++; lit++; }
      }
      for (const w of wicks) if (!w.lit && near(Math.floor(w.x), Math.floor(w.y)) && !(wet[Math.floor(w.y) * cols + Math.floor(w.x)] >= rules.damp)) { w.lit = true; flames++; lit++; }
      return lit;
    },
    /**
     * A flame with a wick: a candle, a torch, a pilot light. It burns on until water reaches its
     * foot, lights what is beside it, and is lit again by fire beside it once dry. `tall` is
     * how many rows its flame stands above (x, y), `power` how strong that is (0..1), `reach`
     * how many rows its light goes. Returns its id.
     */
    addWick({ x, y, tall = 2, power = 1, reach = 14, color = 0xffc070, lit = true }) {
      place("a wick", x, y, tall, power, reach);
      wicks.push({ id: ++named, x, y, tall, power, reach, color, lit, hot: 0 });
      if (lit) flames++;
      return named;
    },
    /** Moves a wick, or changes any other of its settings (`lit: false` snuffs it). */
    setWick(id, next = {}) {
      const w = wickOf(id);
      for (const k of ["x", "y", "tall", "power", "reach", "color"]) if (Number.isFinite(next[k])) w[k] = next[k];
      if (next.lit !== undefined) { w.lit = !!next.lit; flames = wicks.filter((q) => q.lit).length; }
      return world;
    },
    removeWick(id) { wicks.splice(wicks.indexOf(wickOf(id)), 1); flames = wicks.filter((q) => q.lit).length; return world; },
    get wicks() { return wicks.map(({ hot: _, ...w }) => w); },
    /** The lamps the fires and wicks are now, as fried-light takes them, sharing `bright` among them: for a lighting of your own. */
    lights,
    /**
     * Lights the ground: walls throw shadows, fires and wicks shine. `ambient` is the light
     * everywhere, `lights` lamps of your own, `fields` as in fried-light's `relight`. Heights
     * of your own go straight into `lighting.height`. Returns the lighting, finished.
     */
    relight({ ambient = 0.04, lights: own = [], fields: steady = [] } = {}) {
      if (!L) throw new Error("fried-elements: this ground was made with lighting: false; use lights() with a lighting of your own");
      L.relight({ ambient, fields: steady, lights: own.concat(lights()) });
      L.restore();
      if (part < 1 && rules.glow > 0) {
        let any = false;
        for (let i = 0; i < n; i++) { const k = (past.burn[i] > 0 ? 1 - part : 0) + (burn[i] > 0 ? part : 0); shine[i] = k > 0 ? litColor(rules.color, k, k, k) : 0; if (k > 0) any = true; }
        if (any) L.spill(shine, rules.glow, 2);
      } else if (burning && rules.glow > 0) {
        for (let i = 0; i < n; i++) shine[i] = burn[i] > 0 ? rules.color : 0;
        L.spill(shine, rules.glow, 2);
      }
      return L.finish();
    },
    /**
     * Draws the water, lit by whatever light there is, and then the flames, over what the grid
     * holds. `water` is a ramp of colours, thin to thick, or fried-fluid's draw options; `fire`
     * a ramp, deep to bright, or fried-fire's. `least` is the light water is drawn in where there is none (0.3).
     */
    draw(grid, { water: wash, fire: glare, least = 0.3 }) {
      if (grid.cols !== cols || grid.rows !== rows) throw new Error(`fried-elements: the grid is ${grid.cols} x ${grid.rows} and the ground ${cols} x ${rows}`);
      if (!glare || !wash) throw new Error("fried-elements: draw needs water and fire, a ramp of colours for each");
      if (water && (!water.calm || (part < 1 && past.flowed))) {
        /** @type {any} */
        const o = Array.isArray(wash) ? { inks: [wash] } : wash, min = o.min ?? 0.05;
        water.draw(grid, { ...o, min });
        if (L && L.kept) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
          if (wall[i] > 0 || water.seen(x, y) < min) continue;
          // (Water throws light back in its own colour: it takes on a little of the lamp's, or it would go green by a fire.)
          const k = L.lum[i] * 0.8 + least;
          grid.fg[i] = litColor(grid.fg[i], Math.min(1.3, k + L.r[i] * 0.2), Math.min(1.3, k + L.g[i] * 0.2), Math.min(1.3, k + L.b[i] * 0.2));
        }
      }
      fire.draw(grid, Array.isArray(glare) ? { colors: glare } : glare);
      return world;
    },
    /** A bare, dry, dark ground again: no fuel, no walls, no water, no wicks. */
    clear() {
      for (const f of [wet, fuel, burn, ash, wall, hot, firebreak, dam, bed]) f.fill(0);
      past = null; between(1);
      wicks.length = catching.length = 0; lamps.clear(); burning = flames = damp = 0;
      sayWalls();
      if (water) water.clear();
      fire.clear();
      return world;
    },
  };
  world.set(opts);
  return world;
}
