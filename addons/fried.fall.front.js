// fried.fall.front.js -- optional addon: the front of fried.fall, physics. The settings a
// person turns, a meadow with a pool to try them in, and the file a game gets of them.
//
//   import { createFront, createFrontScreen, browserShelf } from "./fried-front.js";
//   import { FALL_FRONT } from "./fried.fall.front.js";
//   const front = createFront(FALL_FRONT, { shelf: browserShelf("fall") });
//
// Only a front's page and tooling/fried-custom.mjs load this; a game never does.
// Every id below is a property of fried-body's, by its own name, in its own
// units, and begins where fried-body begins. What things are made of comes from
// fried-materials: there is no number of a material in this file.
import { mixColor, scaleColor } from "./fried-grid.js";
import { BODY, createBodies, HITTERS } from "./fried-body.js";
import { createFoley, FOLEY } from "./fried-foley.js";
import { createMaterials } from "./fried-materials.js";
import { defineFront } from "./fried-front.js";

const stuff = createMaterials(), PI = Math.PI, one = (v) => v.toFixed(1), share = (v) => `${Math.round(v * 100)}%`, near = (v) => (v < 9.95 ? one(v) : String(Math.round(v)));
const kilos = (v) => (v < 0.095 ? `${Math.round(v * 1000)} g` : v < 999.5 ? `${v < 0.95 ? v.toFixed(2) : near(v)} kg` : `${near(v / 1000)} t`);
const range = (id, label, min, max, say, info, more) => ({ id, type: "range", label, min, max, default: BODY[id][0], say, info, ...more });
/** Gravity (m/s²) and the weight of the air (kg/m³) where a game can be. */
const PLACES = { Earth: { gravity: 9.81, air: 1.2 }, Moon: { gravity: 1.62, air: 0 }, Mars: { gravity: 3.72, air: 0.02 }, Jupiter: { gravity: 24.8, air: 0.16 }, "in space": { gravity: 0, air: 0 } };
const PLAIN = "", solid = ["wood", "metal", "stone", "soft"].flatMap((kind) => stuff.names(kind)), ball = (name, radius) => (name === PLAIN ? { mass: (BODY.mass[0] * radius ** 3) / BODY.radius[0] ** 3, bounce: BODY.bounce[0], grip: BODY.grip[0] } : stuff.body(name, radius));
const within = (id, v) => Math.min(LIMITS[id][1], Math.max(LIMITS[id][0], v)), LIMITS = { mass: [0.01, 1e5], radius: [0.1, 1], grip: [0, 1.5], bounce: [0, 1] }, tidy = (v) => Number(v.toPrecision(3));
/** Why a slider does nothing just now: it has nothing to work on. */
const stiff = (v) => (v.soft < 0.005 ? "nothing sways without squish" : ""), empty = (v) => (v.air < 0.001 ? "there's no air here" : "");
/** What it is made of, as far as its numbers still are that material's. */
function madeOf(v) { const m = ball(v.stuff, v.radius), name = v.stuff || "plain"; return Math.abs(Math.log(v.mass / within("mass", m.mass))) < 0.02 && Math.abs(v.bounce - m.bounce) < 0.006 && Math.abs(v.grip - within("grip", m.grip)) < 0.006 ? name : `${name}, changed`; }

const groups = [
  { id: "thing", label: "thing", settings: [
    { id: "stuff", type: "select", label: "made of", title: "what is it made of?", default: PLAIN, options: [{ value: PLAIN, label: "plain" }, ...solid.map((n) => ({ value: n, label: n }))], get: (v) => v.stuff, kept: true, say: (v, of) => madeOf(of), info: "Its weight, bounce and grip, from the materials library",
      set: (v, name) => { const m = ball(name, v.radius); return { stuff: name, mass: tidy(within("mass", m.mass)), bounce: m.bounce, grip: within("grip", m.grip) }; } },
    range("mass", "weight", ...LIMITS.mass, kilos, "How hard it is to get going and to stop, and whether it floats", { times: true }),
    // (Bigger of the same stuff is heavier.)
    { ...range("radius", "size", ...LIMITS.radius, (v) => `${(v * 2).toFixed(1)} m`, "How wide it is. Its weight goes with it"), get: (v) => v.radius, kept: true, set: (v, r) => ({ radius: r, mass: tidy(within("mass", (v.mass * r ** 3) / v.radius ** 3)) }) },
    range("bounce", "bounce", ...LIMITS.bounce, share, "How much of its speed comes back from the ground"),
    range("grip", "grip", ...LIMITS.grip, share, "How it holds on to the ground: none and it slides, much and it rolls"),
  ] },
  { id: "feel", label: "feel", settings: [
    range("soft", "squish", 0, 1, share, "How flat it goes when it lands"),
    range("wobble", "wobble", 0.5, 12, (v) => `${one(v)}/s`, "How often it sways in a second after a blow", { times: true, idle: stiff }),
    range("settle", "sways for", 0.05, 2, (v) => `${v.toFixed(2)} s`, "How long until it has swayed out", { times: true, idle: stiff }),
    range("stick", "sticky", 0, 12, (v) => (v < 0.05 ? "no" : `${one(v)} m/s`), "It stays where it lands unless it's pulled off faster than this"),
    range("roll", "rolls out", 0, 0.5, (v) => (v < 0.0005 ? "never" : `${(v * 100).toFixed(1)}%`), "How soon the ground stops it when it rolls", { bend: 2 }),
    range("drag", "air drag", 0, 4, (v) => v.toFixed(2), "How much the air holds it: a stone little, a sheet of paper a lot", { bend: 2, idle: empty }),
  ] },
  { id: "world", label: "world", settings: [
    { id: "where", type: "select", label: "where", title: "where is it?", options: Object.keys(PLACES).map((n) => ({ value: n, label: n })).concat({ value: "", label: "your own" }), get: (v) => Object.keys(PLACES).find((n) => PLACES[n].gravity === v.gravity && PLACES[n].air === v.air) ?? "", set: (v, n) => PLACES[n] ?? {}, info: "Sets gravity and air" },
    { id: "gravity", type: "range", label: "gravity", min: 0, max: 30, default: 9.81, say: (v) => one(v), info: "How hard everything is pulled down, in metres a second, each second" },
    { id: "air", type: "range", label: "air", min: 0, max: 20, default: 1.2, bend: 3, say: (v) => (v === 0 ? "none" : `${v.toFixed(2)} kg`), info: "How thick the air is: kilograms in a cubic metre" },
    { id: "windX", type: "range", label: "wind", min: -30, max: 30, default: 0, idle: empty, say: (v) => (Math.abs(v) < 0.5 ? "none" : `${v < 0 ? "<" : ""}${Math.abs(Math.round(v))} m/s${v > 0 ? ">" : ""}`), info: "From the left above nothing, from the right below it" },
  ] },
];
const WORLD = new Set(["gravity", "air", "windX"]), THING = (v) => { const { stuff: _, ...own } = Object.fromEntries(Object.entries(v).filter(([k]) => !WORLD.has(k))); return own; };

/**
 * The file a game imports in place of fried.fall.js, as text. `main`: that file, as seen from where this one will lie.
 * It hands on all of fried's own, and its createBodies and createSolids begin as set here; what the game says itself goes before it.
 */
export function fallFile({ name, set, main, on = "", fried = "" }) {
  name = name.replace(/[^\p{L}\p{N} _'-]/gu, "");        // (it goes into comments)
  const json = (o) => JSON.stringify(o, null, 1).replace(/\n\s*/g, " "), v = { stuff: PLAIN, ...set }, world = Object.fromEntries(Object.entries(set).filter(([k]) => WORLD.has(k))), thing = { ...THING(set), float: 1 };
  const mass = set.mass ?? BODY.mass[0], radius = set.radius ?? BODY.radius[0], own = { ...(v.stuff ? { like: v.stuff } : { kind: "soft", strong: 1e6, tough: 1000 }), density: tidy(mass / ((4 / 3) * PI * radius ** 3)), bounce: set.bounce ?? BODY.bounce[0], grip: set.grip ?? BODY.grip[0] };
  return `// ${name}: fried.fall as it was set on its front${on ? `, ${on}` : ""}${fried ? `, fried ${fried}` : ""}. Made by tooling/fried-custom.mjs.
// Import it in place of fried.fall.js: everything of fried's is in it, and createBodies and createSolids begin
// as set here. What a game says itself goes before it: add({ bounce: 0 }) has no bounce.
import { createBodies as bodiesOf, createSolids as solidsOf } from ${JSON.stringify(main)};
export * from ${JSON.stringify(main)};

/** The world: gravity (m/s²), air (kg/m³), wind (m/s). What isn't here is fried's own. */
export const WORLD = ${json(world)};
/** Every thing that is added, unless the game says otherwise. (float: where the game has water, it floats by its weight, as in the front's pool.) */
export const THING = ${json(thing)};
/** What it is made of, for fried-materials: \`createMaterials(STUFF).part(${JSON.stringify(name)})\`. */
export const STUFF = ${json({ [name]: own })};

export function createBodies(options = {}) {
  const bodies = bodiesOf({ ...WORLD, ...options }), add = bodies.add;
  bodies.add = (from = {}) => add({ ...THING, ...from });
  return bodies;
}
export function createSolids(options = {}) { return solidsOf({ ${world.gravity === undefined ? "" : "gravity: WORLD.gravity, "}...options }); }
`;
}

// ---- the scene: a meadow, a pool, a bat; yours, and fried's own beside it
const LONG = 7.6, SHORE = 4, FAR = 7.4, WATER = -0.12, DEEP = -2.3, HIGH = 5, MINE = 2.75, OWN = 0.95, WINDUP = 0.16, SWING = 11, TRAIL = 46;
const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0x2c5a98, 0x3a73b0, 0x548fc4, 0x76add4, 0x9cc8e0, 0xc8dfe4], GRASS = code("\"';,"), EARTH = code(".:, "), WAVE = code("~-~="), CLOUD = code("~-~ ");
const PAINT = { "": 0xf0843c, balsa: 0xe8cf9a, cork: 0xc9935a, pine: 0xdcb070, cedar: 0xb9673f, oak: 0xa8743c, "live oak": 0x8a6238, "lignum vitae": 0x5c5230, "cast iron": 0x5a6068, "wrought iron": 0x6b727a, steel: 0x9fb0bf, bronze: 0xc08a3c, lead: 0x747b8c, silver: 0xd4dae2, gold: 0xf2c23c, granite: 0x9a8f8c, limestone: 0xd8ceb0, brick: 0xb4533a, glass: 0x9fd8d0, ice: 0xbfe6f4, rubber: 0x3c3a40, canvas: 0xe2d8bc };
const KIND = { wood: 0xa8743c, metal: 0x9fb0bf, stone: 0xa09a90, soft: 0xd0b090 }, FACE = 0x241006, hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Three heaps of cloud that go by with the wind, over and over. */
const HEAPS = [[1.3, 4.9, 1.1, 0.42], [2.1, 5.15, 0.8, 0.5], [6.4, 6.3, 1.2, 0.4], [5.6, 6.5, 0.8, 0.5], [9.3, 5.4, 1, 0.38], [3.4, 7.9, 1.2, 0.42], [4.2, 8.1, 0.8, 0.45]], ROUND = 11;
const clouded = (x, y) => { if (y < 4.3) return false; x = ((x % ROUND) + ROUND) % ROUND; for (const [cx, cy, w, h] of HEAPS) { const dx = (x - cx) / w, dy = (y - cy) / h; if (dx * dx + dy * dy < 1 && dy > -0.55) return true; } return false; };
const bank = (x) => { if (x <= SHORE || x >= FAR) return 0; const t = Math.min(1, Math.min(x - SHORE, FAR - x) / 0.9); return DEEP * t * t * (3 - 2 * t); };

/** What the front's page shows and does in its frame: see fried-front.js. Also runs with no page, for a test. */
export function createFallScene({ front, sound, view }) {
  const ground = { height: bank }, pool = (x) => (x > SHORE && x < FAR ? { water: WATER } : null), foley = createFoley(sound, { heavy: 12, fast: 24, big: 2 });
  const make = (own) => { const bodies = createBodies({ ground, place: pool }), b = bodies.add({ y: BODY.radius[0], float: 1 }); return { bodies, b, own, trail: new Float64Array(TRAIL * 2), at: 0, top: 0, fell: false, off: 0, wet: 0, seen: { x: 0, y: 0, angle: 0, wide: 1, tall: 1, slant: 0 } }; };
  const mine = make(false), frieds = make(true), pair = [mine, frieds], wall = { nx: 1, ny: 0, x: 0, y: 0 }, eye = { x: 0, y: 0, u: 0.1, v: 0.2 }, hand = { on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0 };
  let cols = 80, rows = 40, what = "drop", time = 0, since = 0, bat = /** @type {any} */ (null), from = /** @type {any} */ (null), dots = 0, said = "";

  /** The numbers of the front go into the ball and its world, whatever it's doing: this is all an upgrade in a game is. */
  function changed() {
    const v = front.values; for (const k of ["gravity", "air", "windX"]) mine.bodies[k] = v[k]; const low = mine.b.y - mine.b.radius;
    Object.assign(mine.b, THING(v)); mine.b.y = low + mine.b.radius; mine.bodies.wake(mine.b);
  }
  function put(s, x, y, vx = 0, vy = 0) { const b = s.b; b.held = false; b.vx = vx; b.vy = vy; b.spin = 0; s.bodies.place(b, x, y + b.radius, 0); s.top = 0; s.fell = false; s.off = 0; s.wet = 0; s.trail.fill(NaN); }
  function both(y, vx = 0, vy = 0, x = null) { hand.on = false; bat = null; since = 0; put(mine, x ?? MINE, y, vx, vy); put(frieds, x ?? OWN, y, vx, vy); }
  const DO = {
    drop() { what = "drop"; both(HIGH); },
    hit() { what = "hit"; both(0); bat = { t: 0, done: false }; foley.swing({ weight: 4, speed: 20, wait: WINDUP }); },
    float() { what = "float"; both(1.2, 0, 0, null); const r = Math.max(mine.b.radius, 0.2); mine.bodies.place(mine.b, 6.35 - r * 0.1, 1.2 + r, 0); frieds.bodies.place(frieds.b, 4.95, 1.7, 0); },
    throw() { what = "throw"; both(from.y, from.vx, from.vy, from.x); },
    fall() { what = "fall"; both(from.y, 0, 0, from.x); },
  };
  const weight = (b) => 12 * Math.max(0.05, Math.min(1, (Math.log10(b.mass) + 1.5) / 5)), loud = (s) => (s.own ? 0.3 : 1);

  function step(dt) {
    time += dt; since += dt;
    if (bat) { bat.t += dt; if (!bat.done && bat.t >= WINDUP) { bat.done = true; for (const s of pair) { if (s.own && !view.beside) continue; const gained = s.bodies.hit(s.b, HITTERS.bat, { speed: SWING, dirX: 0.8, dirY: 0.6 }); s.off = gained ? Math.hypot(s.b.vx, s.b.vy) : 0; } foley.hit({ weight: weight(mine.b), speed: 20 }); } if (bat.t > 0.6) bat = null; }
    if (hand.on) { const b = mine.b, x = Math.max(b.radius, Math.min(LONG - b.radius, hand.x)), y = Math.max(bank(x) + b.radius, hand.y); b.x = x; b.y = y; }
    for (const s of pair) {
      if (s.own && !view.beside) continue; const b = s.b, dry = b.wet; s.bodies.step();
      const r = b.radius; if (!b.held && ((b.x < r && b.vx < 0) || (b.x > LONG - r && b.vx > 0))) { wall.nx = b.x < r ? 1 : -1; wall.x = b.x < r ? r : LONG - r; wall.y = b.y; s.bodies.strike(b, wall); }
      if (b.landed > 0.8) { foley.thud({ weight: weight(b), speed: Math.min(24, b.landed * 2), volume: loud(s) }); }
      if (b.landed > 0.3) s.fell = true; if (s.fell && !b.held) s.top = Math.max(s.top, b.y - r - bank(b.x));
      if (dry <= 0 && b.wet > 0 && b.vy < -1.5) foley.splash({ size: Math.min(2, r * 2), speed: Math.min(24, -b.vy * 3), volume: loud(s) * 0.8 });
      s.wet += (b.wet - s.wet) * Math.min(1, dt * 1.5);
    }
    if ((dots += dt) > 0.07) { dots = 0; for (const s of pair) { s.trail[s.at * 2] = s.b.x; s.trail[s.at * 2 + 1] = s.b.y; s.at = (s.at + 1) % TRAIL; } }
  }

  /** The line under the picture: what came of it, yours and fried's. */
  function says() {
    const two = (a, b) => (view.beside ? `${a}, fried's ${b}` : a), lies = (s) => { const b = s.b; return b.y + b.radius < WATER - 0.25 && b.wet > 0.98 ? "sinks" : `${Math.round(s.wet * 100)}% under`; }, up = (s) => (s.b.y - s.b.radius > eye.y + rows * eye.v ? "^ " : "");
    if (hand.on) return "let go to throw it";
    if (what === "drop" || what === "fall") return mine.fell ? two(`back up ${one(mine.top)} m`, one(frieds.top)) : front.values.gravity === 0 ? "nothing pulls it down" : "drop: how high does it come back?";
    if (what === "hit") return mine.off ? `${up(mine)}${two(`off at ${one(mine.off)} m/s`, one(frieds.off))}` : "here comes the bat";
    if (what === "float") return since < 2.5 ? "into the pool" : two(lies(mine), lies(frieds));
    return two(`${up(mine)}${one(Math.hypot(mine.b.vx, mine.b.vy))} m/s`, one(Math.hypot(frieds.b.vx, frieds.b.vy)));
  }

  // ---- drawing
  function resize(c, r, aspect) { cols = c; rows = r; const u = Math.max(LONG / c, 7.4 / (r * aspect)); eye.u = u; eye.v = u * aspect; eye.x = (LONG - c * u) / 2; eye.y = Math.max(-2.9, Math.min(-1.9, 5.6 - r * eye.v)); }
  function land(g) {
    const { ch, fg, bg } = g, { u, v } = eye, wind = front.values.windX, drift = time * wind * 0.25, dark = front.values.air < 0.01;
    for (let c = 0; c < cols; c++) {
      const x = eye.x + (c + 0.5) * u, inside = x > 0 && x < LONG, h = bank(x), wet = x > SHORE && x < FAR, wave = WATER + 0.05 * Math.sin(x * 3 + time * 2.2), col = Math.floor(x / u);
      for (let r = 0; r < rows; r++) {
        const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v, up = Math.floor(y / v);
        if (!inside && y < 1.2) { const stone = ((up & 1) + (col >> 1)) & 1; bg[i] = stone ? 0x5b5148 : 0x6a5f54; fg[i] = 0x8b7d6e; ch[i] = stone ? 35 : 61; continue; }        // (the walls it bounces off)
        if (wet && y < wave && y > h) { const deep = Math.min(1, (wave - y) / 2.2); bg[i] = mixColor(0x3f9fc0, 0x123a64, deep); fg[i] = mixColor(bg[i], 0xe8ffff, y > wave - v ? 0.75 : 0.25); ch[i] = y > wave - v ? WAVE[(col + Math.floor(time * 3)) & 3] : hash(col + Math.floor(time * 2), up) > 0.93 ? 45 : 32; continue; }
        if (y > h) {
          if (dark) { const s = hash(col, up); bg[i] = 0x0a0c18; ch[i] = s < 0.02 ? 46 : s < 0.026 ? 42 : 32; fg[i] = 0xe8e4d0; continue; }
          const band = Math.max(0, Math.min(5, 5 - Math.floor((y / 7.5) * 5))), cloud = clouded(x - drift, y);
          bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.45) : SKY[band]; fg[i] = 0xffffff; ch[i] = cloud && hash(col, up) > 0.6 ? CLOUD[col & 3] : 32; continue;
        }
        const deep = h - y, n = hash(col, up + 400); if (deep < v && !wet) { const lean = wind > 6 ? 47 : wind < -6 ? 92 : GRASS[col & 3]; ch[i] = lean; fg[i] = dark ? 0xd0ccc0 : 0xa6d860; bg[i] = dark ? 0x6e6b63 : 0x44712c; continue; }
        bg[i] = dark ? (deep < 0.6 ? 0x6e6b63 : 0x57554e) : wet ? 0xb0935a : deep < 0.45 ? 0x3a5a22 : deep < 1.3 ? 0x5a4326 : 0x4a3720; fg[i] = mixColor(bg[i], 0xffffff, 0.22); ch[i] = EARTH[Math.floor(n * 4)];
      }
    }
  }
  function round(g, s, alpha) {
    const { ch, fg, bg } = g, { u, v } = eye, b = s.b, q = s.bodies.at(b, alpha, s.seen), r = b.radius, w = Math.max(r * q.wide, u * 1.3), h = Math.max(r * q.tall, v * 0.7), foot = b.held || b.on === false ? q.y - h : q.y - r, mid = b.on ? foot + h : q.y, sin = Math.sin(q.angle), cos = Math.cos(q.angle);
    const name = s.own ? "" : front.values.stuff, color = s.own ? 0xe8e2d4 : PAINT[name] ?? KIND[stuff.get(name).kind] ?? PAINT[""], heavy = Math.max(0, Math.min(1, Math.log10(b.mass) / 4)), c0 = Math.max(0, Math.floor((q.x - w - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((q.x + w - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (mid + h - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (mid - h - eye.y) / v));
    for (let y = r0; y <= r1; y++) for (let c = c0; c <= c1; c++) {
      const py = (eye.y + (rows - y - 0.5) * v - mid) / h, px = (eye.x + (c + 0.5) * u - q.x) / w, d = px * px + py * py; if (d > 1) continue; const i = y * cols + c, t = Math.max(0, Math.min(1, 0.62 - px * 0.3 + py * 0.42 - d * 0.16));
      // fried's own is a pale one that is seen through.
      if (s.own) { const rim = d > 0.72; fg[i] = rim ? 0xffffff : mixColor(bg[i], 0xffffff, 0.7); bg[i] = mixColor(bg[i], color, rim ? 0.5 : 0.28); ch[i] = rim ? 111 : (c + y) & 1 ? 46 : 32; if (rim) continue; }
      else { const body = t > 0.85 ? mixColor(color, 0xffffff, 0.35) : scaleColor(color, 0.58 + 0.5 * (Math.floor(t * 5) / 5)); bg[i] = body; fg[i] = t > 0.6 ? mixColor(body, 0xffffff, 0.4) : scaleColor(body, 0.55); ch[i] = code(".:+*#%")[Math.min(5, Math.floor(heavy * 4) + (t > 0.6 ? 0 : 1))]; }
      const fx = px * cos + py * sin, fy = py * cos - px * sin, eyes = Math.min((fx + 0.34) ** 2, (fx - 0.34) ** 2) + (fy - 0.2) ** 2, smile = fy < -0.2 && fy > -0.6 && fx * fx + (fy + 0.14) ** 2 < 0.19;
      if (s.own) continue;
      if (eyes < 0.055) { bg[i] = eyes < 0.016 ? FACE : 0xfff8ea; ch[i] = 32; } else if (smile) { bg[i] = FACE; ch[i] = 32; }
    }
  }
  function put1(g, x, y, c, ink, paper) { const cx = Math.floor((x - eye.x) / eye.u), cy = rows - 1 - Math.floor((y - eye.y) / eye.v); if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return; const i = cy * cols + cx; g.ch[i] = c; g.fg[i] = ink; if (paper !== undefined) g.bg[i] = paper; }
  function draw(g, alpha) {
    land(g); const shown = view.beside ? [frieds, mine] : [mine];
    for (const s of shown) for (let i = 0; i < TRAIL; i++) { const x = s.trail[i * 2]; if (x === x) put1(g, x, s.trail[i * 2 + 1], s.own ? 39 : 42, s.own ? 0xffffff : 0xffb060); }
    for (const s of shown) round(g, s, alpha);
    // Too high to be seen: an arrow says where it is, and how high.
    const top = eye.y + rows * eye.v; for (const s of shown) if (s.b.y - s.b.radius > top) { const t = `^ ${Math.round(s.b.y)} m`, x0 = Math.max(1, Math.min(cols - t.length - 1, Math.round((s.b.x - eye.x) / eye.u) - 1)); for (let i = 0; i < t.length; i++) g.set(x0 + i, s.own ? 3 : 2, t[i], s.own ? 0xffffff : 0xffe08a, 0x1a1008); }
    if (bat) for (const s of shown) { const turn = Math.min(1.35, bat.t / WINDUP), a = -2.5 + turn * 1.9 + (bat.done ? 0.25 : 0), L = HITTERS.bat.length * 1.5, x0 = s.b.radius && (s.own ? OWN : MINE) - s.b.radius * 0.8 - L * 0.72, y0 = Math.max(0.55, Math.min(1, s.own ? BODY.radius[0] : mine.b.radius) * 0.6 + 0.35); for (let k = 0; k <= 14; k++) { const d = (L * k) / 14; for (const off of k > 5 ? [-0.05, 0.05] : [0]) put1(g, x0 + Math.cos(a) * d - Math.sin(a) * off, y0 + Math.sin(a) * d + Math.cos(a) * off, k < 5 ? 58 : 61, 0x6a3f1a, k < 5 ? 0x8a5a2c : 0xd9a566); } }
    said = says();
  }

  const world = (x, y) => [eye.x + x * cols * eye.u, eye.y + (1 - y) * rows * eye.v];
  return {
    buttons: [{ id: "drop", label: "drop", name: "Drop it", press: () => DO.drop() }, { id: "hit", label: "hit", name: "Hit it with a bat", press: () => DO.hit() }, { id: "float", label: "float", name: "Drop it into the pool", press: () => DO.float() }],
    step, draw, resize, says, changed, mine, frieds, eye,
    /** The last thing once more, for after a setting was turned. */
    again: () => DO[what](),
    down(x, y) { const [wx, wy] = world(x, y), b = mine.b; if (Math.hypot(wx - b.x, wy - b.y) > b.radius + 0.45) return false; if (b.asleep) mine.bodies.wake(b); Object.assign(hand, { on: true, x: b.x, y: b.y, vx: 0, vy: 0, t: time }); b.held = true; b.vx = b.vy = 0; bat = null; return true; },
    drag(x, y) { const [wx, wy] = world(x, y), dt = Math.max(1 / 120, time - hand.t); hand.vx += ((wx - hand.x) / dt - hand.vx) * 0.5; hand.vy += ((wy - hand.y) / dt - hand.vy) * 0.5; hand.x = wx; hand.y = wy; hand.t = time; },
    up() { const still = time - hand.t > 0.12, most = (v) => Math.max(-22, Math.min(22, v)); from = { x: mine.b.x, y: mine.b.y - mine.b.radius, vx: still ? 0 : most(hand.vx), vy: still ? 0 : most(hand.vy) }; DO.throw(); },
    tap(x, y) { const [wx, wy] = world(x, y); from = { x: Math.max(0.6, Math.min(LONG - 0.6, wx)), y: Math.max(bank(wx) + 0.02, wy - mine.b.radius), vx: 0, vy: 0 }; DO.fall(); },
    get said() { return said; },
  };
}

/** What fried-front.js takes, and tooling/fried-custom.mjs. */
export const FALL_FRONT = defineFront({ id: "fall", of: "fried.fall", thing: "ball", groups, sounds: FOLEY, scene: createFallScene, file: fallFile });
