// fried-materials.js -- optional addon: what things are made of, in real numbers.
//
// One table for every game: how heavy oak is, what it costs to tear, how much a
// plank of it carries, how it grips and bounces. Whoever builds something out of
// oak asks here, so no two games and no two modules disagree about it. Plain
// numbers in metres, kilograms, seconds and joules, the same for a game from the
// side, from above and in 3D. Nothing here draws, moves or keeps time. Runs in Node.
//
//   import { createMaterials } from "./fried-materials.js";
//   const stuff = createMaterials();
//   solids.add({ w: 2, h: 0.2, ...stuff.part("oak") });              // fried-solid, fried-break, fried-float
//   solids.add({ ...stuff.ball("cast iron", 0.056), vx: 300 });
//   bodies.add({ y: 4, ...stuff.body("rubber", 0.1) });              // fried-body
//   createFloat({ thick: stuff.get("sea water").density });
//   stuff.lies("oak", "sea water");                                  // 0.69 of it is under water; over 1 it sinks
//   stuff.carries("oak", { long: 3, wide: 0.3, thick: 0.05 });       // kg in its middle before it snaps
//
// A game's own materials, or its own idea of one of these, go in at the start and
// stay that game's:
//
//   createMaterials({ driftwood: { like: "pine", density: 430 }, oak: { tough: 4000 } });
//
// Where each number comes from, and how far real ones lie apart, is in
// fried-materials-facts.js. A game that only plays needn't load that.

/**
 * density  kg/m³
 * soaked   kg/m³ once it can hold no more water: the woods only
 * strong   Pa: how hard it can be bent (woods) or pulled (the rest) before it gives
 * tough    J/m²: what it costs to tear a square metre open; fried-break's `tough`
 * stops    J/m³: the work a round shot spends on each cubic metre of hole. Only where something is known of it
 * grip     what two of them rub with; of two different ones it is the root of both multiplied, as fried-solid has it
 * bounce   0..1: how much of its speed a ball of it keeps when it drops a metre onto something hard
 */
const wood = (o) => Object.freeze({ kind: "wood", ...o }), metal = (o) => Object.freeze({ kind: "metal", ...o }), stone = (o) => Object.freeze({ kind: "stone", ...o }), soft = (o) => Object.freeze({ kind: "soft", ...o }), liquid = (density) => Object.freeze({ kind: "liquid", density });
// (Marked pure, so that a bundler leaves the table out of a game that takes something else from fried.fall.)
export const MATERIALS = /* @__PURE__ */ (() => Object.freeze({
  balsa: wood({ density: 160, soaked: 1060, strong: 21.6e6, tough: 2200, stops: 11e6, grip: 0.5, bounce: 0.6 }),
  cork: wood({ density: 180, strong: 1.5e6, tough: 180, grip: 0.6, bounce: 0.6 }),
  pine: wood({ density: 510, soaked: 1140, strong: 80e6, tough: 7100, stops: 36e6, grip: 0.5, bounce: 0.6 }),
  cedar: wood({ density: 530, soaked: 1150, strong: 61e6, tough: 7400, stops: 37e6, grip: 0.5, bounce: 0.6 }),
  oak: wood({ density: 710, soaked: 1200, strong: 105e6, tough: 9900, stops: 50e6, grip: 0.5, bounce: 0.6 }),
  "live oak": wood({ density: 990, soaked: 1280, strong: 127e6, tough: 13800, stops: 70e6, grip: 0.5, bounce: 0.6 }),
  "lignum vitae": wood({ density: 1250, soaked: 1370, strong: 160e6, tough: 17000, stops: 88e6, grip: 0.3, bounce: 0.6 }),

  "cast iron": metal({ density: 7200, strong: 300e6, tough: 2600, stops: 2e9, grip: 0.3, bounce: 0.5 }),
  "wrought iron": metal({ density: 7750, strong: 350e6, tough: 100000, stops: 2e9, grip: 0.4, bounce: 0.6 }),
  steel: metal({ density: 7850, strong: 450e6, tough: 100000, stops: 2.6e9, grip: 0.42, bounce: 0.6 }),
  bronze: metal({ density: 8700, strong: 320e6, tough: 28000, stops: 1.8e9, grip: 0.2, bounce: 0.47 }),
  lead: metal({ density: 11340, strong: 16e6, tough: 7100, stops: 90e6, grip: 0.6, bounce: 0.15 }),
  silver: metal({ density: 10490, strong: 300e6, tough: 35000, grip: 0.4, bounce: 0.4 }),
  gold: metal({ density: 19300, strong: 130e6, tough: 35000, grip: 0.4, bounce: 0.3 }),

  granite: stone({ density: 2700, strong: 15e6, tough: 100, grip: 0.5, bounce: 0.5 }),
  limestone: stone({ density: 2600, strong: 5e6, tough: 40, stops: 6e8, grip: 0.5, bounce: 0.4 }),
  brick: stone({ density: 1800, strong: 9e6, tough: 100, grip: 0.65, bounce: 0.3 }),
  glass: stone({ density: 2500, strong: 33e6, tough: 10, grip: 0.4, bounce: 0.66 }),
  ice: stone({ density: 917, strong: 2e6, tough: 2, grip: 0.01, bounce: 0.5 }),

  rubber: soft({ density: 925, strong: 27e6, tough: 20000, grip: 1.1, bounce: 0.83 }),
  canvas: soft({ density: 900, strong: 50e6, tough: 10000, stops: 2e6, grip: 0.5, bounce: 0 }),

  "fresh water": liquid(1000), "sea water": liquid(1025), "olive oil": liquid(911), honey: liquid(1420), mercury: liquid(13546), air: liquid(1.204),
}))();

const ABOVE = new Set(["density", "soaked", "strong", "tough", "stops"]), FROM = new Set(["grip", "bounce"]), GRAVITY = 9.81, PI = 3.141592653589793;
const quoted = (v) => (typeof v === "string" ? JSON.stringify(v) : String(v));
function checked(name, o) {
  for (const k of Object.keys(o)) if (o[k] !== undefined && (ABOVE.has(k) || FROM.has(k)) && !(typeof o[k] === "number" && o[k] < Infinity && (o[k] > 0 || (o[k] === 0 && FROM.has(k))) && (k !== "bounce" || o[k] <= 1))) throw new TypeError(`fried-materials: ${name}: ${k} is ${quoted(o[k])}; it is a number ${k === "bounce" ? "from 0 to 1" : FROM.has(k) ? "from 0 up" : "above 0"}`);
  if (!(o.density > 0)) throw new TypeError(`fried-materials: ${name} has no density. Give it one in kg/m³, or say what it is \`like\``);
  return Object.freeze(o);
}

/**
 * A library: fried's table, and on top of it whatever is this game's own.
 * @param {Record<string, any>} [own] name -> what it is: everything, or only what is different from what it is `like` (or from fried's material of that name)
 */
export function createMaterials(own = {}) {
  const /** @type {Map<string, any>} */ all = new Map(Object.entries(MATERIALS));
  const lib = {
    /** What is known of it, a frozen object. `name` can be such an object itself. */
    get(name) {
      if (name && typeof name === "object") return name; const m = all.get(name); if (m) return m;
      throw new TypeError(`fried-materials: there is no ${quoted(name)}; there are ${[...all.keys()].join(", ")}`);
    },
    has: (name) => all.has(name),
    /** Their names: all of them, or one kind ("wood", "metal", "stone", "soft", "liquid", or a game's own). */
    names: (kind) => [...all.keys()].filter((n) => kind === undefined || all.get(n).kind === kind),
    /** Adds one, or changes one, in this library only. What was made of it before stays as it was. */
    set(name, rules) {
      if (!rules || typeof rules !== "object") throw new TypeError(`fried-materials: ${name} is ${quoted(rules)}; it is an object such as { like: "oak", density: 800 }`);
      const { like, ...rest } = rules, from = like !== undefined ? lib.get(like) : all.get(name), made = { ...from, ...rest };
      // (heavier or lighter wood by itself takes up as much water as before: what is soaked moves with it)
      if (from && from.soaked && rest.density > 0 && rest.soaked === undefined) made.soaked = Math.max(rest.density, from.soaked + (rest.density - from.density) * 0.275);
      all.set(name, checked(name, made)); return all.get(name);
    },

    /** kg/m³, with `wet` of the water it can take up in it, 0 to 1. */
    density(name, wet = 0) { const m = lib.get(name); return m.soaked && wet > 0 ? m.density + (m.soaked - m.density) * Math.min(1, wet) : m.density; },
    /** What a part of a thing made of it takes: for `solids.add({ w, h, ...part })` or for one of its `shapes`. */
    part(name, { wet = 0 } = {}) {
      const m = lib.get(name); if (m.kind === "liquid") throw new TypeError(`fried-materials: nothing can be made of ${quoted(name)}, it runs`);
      // A thing with corners comes down on one after the other and loses its bounce at each: about four times, and not once as a ball.
      return { density: lib.density(m, wet), grip: m.grip ?? 0.5, bounce: (m.bounce ?? 0) ** 4, tough: m.tough ?? 0, stuff: typeof name === "string" ? name : m.name ?? "" };
    },
    /** A solid ball of it for fried-solid: `solids.add({ x, y, ...ball })`. It stays whole whatever it hits; give it `tough` too for one that bursts. */
    ball(name, radius, more) { return { ...lib.part(name, more), tough: 0, bounce: lib.get(name).bounce ?? 0, radius }; },
    /** A solid ball of it for fried-body: `bodies.add({ x, y, ...body })`. */
    body(name, radius, { wet = 0 } = {}) { const m = lib.get(name); return { radius, mass: (lib.density(m, wet) * 4 * PI * radius * radius * radius) / 3, bounce: m.bounce ?? 0, grip: m.grip ?? 0.5 }; },

    /** How much of it lies under the liquid, 0 to 1. Over 1 it goes down. */
    lies(name, on = "sea water", wet = 0) { return lib.density(name, wet) / lib.density(on); },
    /** What a beam or plank of it, held at both ends, carries in its middle before it snaps, in kg. `long` between the ends, `thick` from top to bottom, all in m. Its own weight is taken off. */
    carries(name, { long, wide, thick, wet = 0 }) {
      const m = lib.get(name); if (!(long > 0 && wide > 0 && thick > 0)) throw new TypeError("fried-materials: carries takes { long, wide, thick } in metres"); if (!m.strong || m.kind === "soft") return 0;        // (what is soft bends double first)
      return Math.max(0, (2 * m.strong * wide * thick * thick) / (3 * long * GRAVITY) - (lib.density(m, wet) * long * wide * thick) / 2);
    },
    /** J to break a beam, plank or rod of it across, `wide` by `thick` m. */
    breaks(name, { wide, thick }) { return (lib.get(name).tough ?? 0) * wide * thick; },
    /** How deep a round shot goes into it, in m: `mass` kg, `radius` m, `speed` m/s. NaN where nothing is known of it. */
    pierced(name, { mass, radius, speed }) { const s = lib.get(name).stops; return s ? (mass * speed * speed) / 2 / (s * PI * radius * radius) : NaN; },
  };
  for (const name of Object.keys(own)) lib.set(name, own[name]);
  return lib;
}
