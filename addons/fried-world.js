// fried-world.js -- optional addon: a map, written down as plain data, and the world that is made of it.
//
// A map says what the ground is, what somebody placed by hand, what real map
// data gave, and by which rules the rest is filled in. This turns it into a
// world one can ask: how high is it here, what stands between there and
// there, which street is near. It draws nothing and has no clock. The same
// map works from the side, from above and in 3D: x runs along, y away from
// you, `up` is the height above the ground.
//
//   import { createWorld } from "./fried-world.js";
//   const world = createWorld(map, { kinds: { tree: { paint } } });      // your own looks, by name
//   world.height(x, y);  world.between(x0, x1);  world.road(x, y);
//   const walk = world.walker({ reach: 300 });
//   const { came, went } = walk.move(x, y);                              // the pieces round the player, as they come and go
//
// Who wins: real data, then what was placed by hand, then the rules in their
// order. What a rule puts down depends on the seed, the rule's name and the
// spot alone, never on what was made before: the same map is the same world
// from whichever side one comes, on any machine, and a piece can be thrown
// away and made again. Moving one thing by hand changes only what is close.
//
// Endless ground is a setting of the map's (`endless`), off at the start.
// The format, part by part: docs/framework-api.md. Runs in Node.

import { code, cos, createShape, kerb, roll, shapeFault, sin, vergeOf, wayOf } from "./fried-shape.js";

/** Which way (x, y) points, in degrees, 0 along x and round to the left. */
export const way = wayOf;

export const FORMAT = "map 1";
const num = (v) => typeof v === "number" && v === v && v !== Infinity && v !== -Infinity, list = (v) => (Array.isArray(v) ? v : []), nums = (l, n) => Array.isArray(l) && l.length >= n && l.every(num);
const long = (x, y) => Math.sqrt(x * x + y * y), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const own = (o, k) => (o && typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined), real = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const MOST = 4096;         // spots a rule may try in one piece: more is a slip of the pen, and would hang the page

/* ---- what is wrong with a map, in plain sentences ---- */
const PARTS = ["fried", "name", "unit", "form", "seed", "size", "view", "high", "piece", "kinds", "ground", "areas", "lines", "layers", "props", "zones", "rules", "without", "locked", "endless", "joins", "data"];
const SPOTS = ["any", "middle", "player", "ahead", "kerb"];
// What a rule, a zone and the ground can have: any other word in one is a slip of the pen, and nothing would read it.
const SHAPE = ["at", "r", "box", "turn", "poly", "along", "from", "to", "wide", "x", "y", "up"], WORDS = {
  rule: ["id", "kind", "every", "in", "not", "on", "odds", "keep", "apart", "beside", "path", "y", "up", "turn", "size", "zone", "stray", "layer", "data"],
  zone: [...SHAPE, "id", "holds", "when", "odds", "count", "most", "total", "every", "rest", "edge", "leave", "needs", "spot", "wake", "unseen", "props", "data"],
  ground: ["stuff", "base", "hills", "waves", "points", "grid", "h", "times", "steps", "mounds", "at", "surface", "data"],
  beside: ["line", "kind", "from", "to", "side", "of", "halves", "row"], path: ["kind", "wide", "stuff", "line", "along", "gate"],
};
/* ---- things and lines that say where they are in another way ---- */
// A circle one drives round is a line like any other, closed and one way: { circle: { at, r, way: "left" | "right" } }.
const pointsOf = (l) => {
  const c = l?.circle; if (!real(c) || !nums(c.at, 2) || !(c.r > 0)) return l?.points;
  const n = 32, k = c.way === "right" ? -360 / n : 360 / n; return Array.from({ length: n + 1 }, (_, i) => [c.at[0] + cos((i % n) * k) * c.r, c.at[1] + sin((i % n) * k) * c.r]);
};
const isPoly = (p) => Array.isArray(p?.poly) && p.poly.length > 2 && p.poly.every((q) => nums(q, 2));
const polyBox = (P) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of P) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
/** Where somebody put a thing: by x and y, along a line (`along`, `s`, `side`, `off`), or where its outline lies. null: nowhere. */
function placeOf(p, line) {
  if (!real(p)) return null; if (num(p.x)) return { x: p.x, y: num(p.y) ? p.y : 0 };
  if (typeof p.along === "string") { const l = line(p.along), q = l && kerb(l, num(p.s) ? p.s : 0, { side: p.side ?? (num(p.off) ? "left" : "middle"), off: num(p.off) ? p.off : 0 }); return q ? { x: q.x, y: q.y, turn: q.turn } : null; }
  if (isPoly(p)) { const b = polyBox(p.poly); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; } return null;
}
/** How big one is, [w, d, h, size]: what it says itself, else its kind. */
const sizeOf = (p, k, side) => {
  const s = num(p.size) && p.size > 0 ? p.size : 1, b = isPoly(p) && !side ? polyBox(p.poly) : null, or = (v, d) => (v > 0 ? v : d) * s;
  return [b ? (b[2] - b[0]) * s : or(p.w, k.w), b ? (b[3] - b[1]) * s : or(p.d, k.d), or(p.h ?? (p.floors > 0 ? p.floors * (k.floor > 0 ? k.floor : 3) : 0), k.h), s];
};
/**
 * What somebody who wrote this map by hand would want to know: a list of sentences, empty if all is well.
 * kinds: the game's own, so that a name only it knows isn't called a mistake.
 * @returns {string[]}
 */
export function checkMap(map, { kinds = {}, locked = {}, facts = null } = {}) {
  const out = [], say = (s) => { if (out.length < 200) out.push(s); };
  if (!real(map)) return ["A map has to be an object."];
  const side = map.form === "side", ids = new Map(), all = { ...(real(map.locked) ? map.locked : {}), ...locked }, known = (k) => own(map.kinds, k) !== undefined || own(kinds, k) !== undefined, where = new Set(), lines = new Set(), kindsOfLine = new Set();
  if (map.fried !== FORMAT) say(`fried has to be "${FORMAT}"${map.fried ? `, and it is ${JSON.stringify(map.fried)}` : ""}.`);
  for (const k of Object.keys(map)) if (!PARTS.includes(k)) say(`There is no part called ${k}. There are: ${PARTS.join(", ")}.`);
  if (map.form !== undefined && map.form !== "side" && map.form !== "land") say(`form has to be "side" or "land".`);
  if (map.size !== undefined && !nums(map.size, side ? 2 : 4)) say(`size has to be ${side ? "[x0, x1]" : "[x0, y0, x1, y1]"}.`);
  for (const k of ["areas", "lines", "layers", "props", "zones", "rules", "without"]) if (map[k] !== undefined && !Array.isArray(map[k])) say(`${k} has to be a list.`);
  const id = (what, q, i) => { const name = typeof q?.id === "string" && q.id ? q.id : null; if (!name) { if (what !== "area") say(`${what} number ${i + 1} has no id.`); return `${what} number ${i + 1}`; } if (ids.has(name)) say(`Two things are called ${name}: a ${ids.get(name)} and a ${what}.`); ids.set(name, what); return name; };
  const words = (n, q, what) => { for (const k of Object.keys(q)) if (!WORDS[what].includes(k)) say(`${n}: nothing reads ${k}. ${what === "ground" ? "It" : `A ${what}`} can have: ${WORDS[what].join(", ")}.`); };
  if (real(map.ground)) { words("ground", map.ground, "ground"); if (map.ground.at !== undefined) say("ground: at is a function, and a map is text. Hand it over beside the map: createWorld(map, { locked: { heights: { ground: { at } } } })."); }
  const size_ = nums(map.size, side ? 2 : 4) ? Math.max(Math.abs(map.size[side ? 1 : 2] - map.size[0]), side ? 0 : Math.abs(map.size[3] - map.size[1])) : 0;
  const every_ = new Set([...Object.values(all), map].flatMap((d) => list(d?.lines).map((l) => l?.id)));
  const layer = (src) => {
    list(src.lines).forEach((l, i) => { const n = id("line", l, i); const P = pointsOf(l); if (!real(l) || !Array.isArray(P) || P.length < 2 || !P.every((p) => nums(p, side ? 1 : 2))) say(l?.circle !== undefined ? `${n}: circle needs at, [x, y], and r, more than 0.` : `${n} needs two points or more, [x, y] each.`); else { if (l.verge !== undefined && !(l.verge >= 0) && !nums(l.verge, 2)) say(`${n}: verge has to be a number, or [left, right].`); if (l.up !== undefined && !num(l.up) && !(nums(l.up, 1) && l.up.length === P.length)) say(`${n}: up has to be a number, or one for each of its ${P.length} points.`); if (l.up !== undefined && !l.level) say(`${n} has an up and no level: say level: 1, so that it goes over the others and not across them.`); lines.add(l.id); kindsOfLine.add(l.kind); } });
    list(src.areas).forEach((a, i) => { const n = id("area", a, i); if (!real(a)) return say(`${n} isn't an area.`); where.add(a.id); const f = shapeFault(a, side); if (f) say(`${n}: ${f}.`); else if (a.along !== undefined && !lines.has(a.along)) say(`${n} goes along ${a.along}, and there is no such line.`); if (real(a) && a.deep > (size_ > 0 ? size_ : Infinity)) say(`${n} is ${a.deep} deep, deeper than the map is long: deep is how far down its water goes.`); });
    list(src.props).forEach((p, i) => { const n = id("thing", p, i); if (!real(p)) return; if (typeof p.kind !== "string") say(`${n} has no kind.`); else if (!known(p.kind)) say(`${n} is a ${p.kind}, and no kind has that name.`); if (p.poly !== undefined && !isPoly(p)) say(`${n}: poly has to be three points or more, [x, y] each.`); if (p.along !== undefined && !every_.has(p.along)) say(`${n} stands along ${p.along}, and there is no such line.`); const by = p.along !== undefined || isPoly(p); for (const k of ["x", "y", "up", "turn", "size", "w", "d", "h", "floors", "s", "off"]) if (p[k] !== undefined ? !num(p[k]) : !by && (k === "x" || (k === "y" && !side))) say(`${n}: ${k} has to be a number.`); if (p.up < 0) say(`${n} stands in the ground: its up is ${p.up}.`); });
  };
  for (const k of Object.keys(all)) if (real(all[k]?.covers)) where.add(k);
  for (const k of Object.keys(all)) { if (real(all[k])) layer(all[k]); else say(`locked ${k} isn't an object.`); }
  layer(map);
  const layers = new Set(list(map.layers).map((l, i) => { if (!real(l) || typeof l.id !== "string") say(`layer number ${i + 1} needs an id.`); else if (l.depth !== undefined && !(l.depth > 0)) say(`The layer ${l.id}: depth has to be more than 0.`); else if (l.size !== undefined && !nums(l.size, side ? 2 : 4)) say(`The layer ${l.id}: size has to be ${side ? "[x0, x1]" : "[x0, y0, x1, y1]"}, in its own lengths.`); return l?.id; }));
  if (map.view !== undefined && !(map.view > 0)) say("view has to be more than 0: how wide the screen is.");
  for (const p of list(map.props)) if (p?.layer !== undefined && !layers.has(p.layer)) say(`${p.id} is on the layer ${p.layer}, and there is no such layer.`);
  const held = (n, h, what) => { if (typeof h === "string") h = [[h, 1]]; if (!Array.isArray(h) || !h.length) return say(`${n}: ${what} has to be a name, or a list of [name, weight].`); for (const q of h) { const k = Array.isArray(q) ? q[0] : q; if (!known(k)) say(`${n}: no kind is called ${k}.`); if (Array.isArray(q) && !(q[1] >= 0)) say(`${n}: ${k} needs a weight.`); } };
  const zone = (z, n) => {
    words(n, z, "zone");
    const f = shapeFault(z, side); if (f) say(`${n}: ${f}.`); else if (z.along !== undefined && !lines.has(z.along)) say(`${n} goes along ${z.along}, and there is no such line.`);
    if (z.when !== undefined && z.when !== "start" && z.when !== "arrive") say(`${n}: when has to be "start" or "arrive".`);
    if (z.odds !== undefined && !(z.odds >= 0 && z.odds <= 1)) say(`${n}: odds go from 0 to 1.`);
    if (z.every !== undefined && !(z.every > 0)) say(`${n}: every has to be seconds, more than 0.`);
    if (z.holds !== undefined) held(n, z.holds, "holds");
    const s = z.spot; if (s !== undefined) {
      if (typeof s === "string" ? !SPOTS.includes(s) : !real(s) || (s.where !== undefined && !SPOTS.includes(s.where))) say(`${n}: spot has to be one of ${SPOTS.join(", ")}, or { at: [places] }.`);
      else if (real(s)) { for (const k of Object.keys(s)) if (!["where", "up", "at", "side", "off"].includes(k)) say(`${n}: nothing reads ${k} in spot. It can have: where, up, at, side, off.`); if (s.at !== undefined && !(Array.isArray(s.at) && s.at.length && s.at.every((p) => (side && num(p)) || nums(p, 2) || nums(p, 3)))) say(`${n}: at in spot has to be a list of places, ${side ? "an x each, or [x, 0, up]" : "[x, y] or [x, y, up] each"}.`); }
    }
    for (const k of ["wake", "unseen"]) if (z[k] !== undefined && !(z[k] > 0)) say(`${n}: ${k} has to be more than 0: how far off the player is.`);
    if (z.wake > 0 && z.unseen >= z.wake) say(`${n}: nothing would ever come, since it wakes at ${z.wake} and nothing may come nearer than ${z.unseen}.`);
    for (const p of list(z.props)) if (!known(p?.kind)) say(`${n}: no kind is called ${p?.kind}.`);
  };
  list(map.zones).forEach((z, i) => { const n = id("zone", z, i); if (real(z)) { where.add(z.id); zone(z, n); } });
  const box = boxOf(map, all), reach = map.size ? box : null;
  list(map.rules).forEach((r, i) => {
    const n = id("rule", r, i); if (!real(r)) return; words(n, r, "rule");
    if (r.zone) { if (real(r.zone)) zone({ at: [0, 0], r: 1, ...r.zone }, n); } else if (real(r.path)) { words(n, r.path, "path"); if (typeof r.path.kind !== "string" || !(r.path.wide > 0)) say(`${n}: path needs a kind and how wide it is.`); if (!r.beside?.kind) say(`${n}: a path goes from things of a kind to their street, so it needs beside: { kind }.`); else if (!known(r.beside.kind)) say(`${n}: no kind is called ${r.beside.kind}.`); if (r.path.gate !== undefined && !known(r.path.gate)) say(`${n}: no kind is called ${r.path.gate}.`); kindsOfLine.add(r.path.kind); } else if (r.kind === undefined) say(`${n} has no kind.`); else held(n, r.kind, "kind");
    if (real(r.beside)) { words(n, r.beside, "beside"); if (r.beside.of !== undefined && r.beside.of !== "kerb" && r.beside.of !== "verge") say(`${n}: of has to be "kerb" or "verge".`); }
    if (!r.beside?.kind && !(r.every > 0)) say(`${n}: every has to be more than 0.`);
    if (r.odds !== undefined && !(r.odds >= 0 && r.odds <= 1)) say(`${n}: odds go from 0 to 1.`);
    for (const k of ["in", "not"]) for (const q of r[k] === undefined ? [] : [].concat(r[k])) { if (typeof q === "string" ? !where.has(q) : !real(q) || shapeFault(q, side)) say(`${n}: ${k} has to be a shape, or the id of an area or a zone${typeof q === "string" ? `, and nothing is called ${q}` : ""}.`); }
    if (r.beside && !r.beside.line && !r.beside.kind) say(`${n}: beside needs a line or a kind.`);
    if (r.beside?.line && !kindsOfLine.has(r.beside.line) && map.endless?.roads?.kind !== r.beside.line) say(`${n} goes beside each ${r.beside.line}, and no line is of that kind.`);
    if (r.layer !== undefined && !layers.has(r.layer)) say(`${n} is on the layer ${r.layer}, and there is no such layer.`);
    if (r.layer !== undefined && r.zone) say(`${n} lays zones on the layer ${r.layer}, and zones are where the player goes: on no layer.`);
    if (r.layer !== undefined && r.on !== undefined) say(`${n} asks for ground to stand on, and a layer has none.`);
  });
  // Two things in one place, which nobody means. (Leaning on each other, or one on top of the other, is fine.)
  const big = (p) => { const q = { ...(own(kinds, p.kind) ?? {}), ...(own(map.kinds, p.kind) ?? {}) }, w = num(q.w) ? q.w : 1, b = sizeOf(p, { ...q, w, d: num(q.d) ? q.d : w, h: num(q.h) ? q.h : w }, side); return [b[0], side ? 1 : b[1], b[2]]; };
  const placed = Object.values(all).flatMap((d) => list(d?.props)).concat(list(map.props)).filter((p) => real(p) && num(p.x) && !p.poly).map((p) => ({ p, x: p.x, y: num(p.y) ? p.y : 0, up: num(p.up) ? p.up : 0, b: big(p) })).sort((a, b) => a.x - b.x), widest = placed.reduce((m, q) => Math.max(m, q.b[0], q.b[1]), 0);
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length && placed[j].x - placed[i].x < widest; j++) { const a = placed[i], b = placed[j]; if ((a.p.layer ?? null) === (b.p.layer ?? null) && b.x - a.x < (a.b[0] + b.b[0]) / 2 - Math.min(a.b[0], b.b[0]) / 2 && Math.abs(a.y - b.y) < (a.b[1] + b.b[1]) / 2 - Math.min(a.b[1], b.b[1]) / 2 && a.up < b.up + b.b[2] && b.up < a.up + a.b[2]) say(`${a.p.id} and ${b.p.id} stand in the same place.`); }
  if (map.high !== undefined && !(map.high > 0)) say("high has to be more than 0.");
  for (const z of list(map.zones)) if (real(z) && !shapeFault(z, side) && z.along === undefined) { const c = createShape(z, { form: map.form }), low = c.ball && z.at ? z.at[2] - z.r : z.up ? z.up[0] : -Infinity; if (reach && map.endless?.on !== true && (c.box[2] < box[0] || c.box[0] > box[2] || (!side && (c.box[3] < box[1] || c.box[1] > box[3])))) say(`Nobody can reach the zone ${z.id}: it lies outside the map.`); else if (num(map.high) && low > map.high) say(`Nobody can reach the zone ${z.id}: it lies higher than the map goes.`); }
  if (reach) for (const p of list(map.props)) if (real(p) && !p.layer && num(p.x) && (p.x < box[0] || p.x > box[2] || (!side && (p.y < box[1] || p.y > box[3])))) say(`${p.id} lies outside the map's size.`);
  // (Only where the map itself says how far a layer is seen.)
  if (reach && map.endless?.on !== true) for (const l of list(map.layers)) if (real(l) && (l.size || map.view > 0)) { const b = layerBox(l, box, map.view, side); for (const p of list(map.props)) if (real(p) && p.layer === l.id && num(p.x) && (p.x < b[0] || p.x > b[2])) say(`${p.id} is never seen: the layer ${l.id} shows ${Math.round(b[0])} to ${Math.round(b[2])}, in its own lengths.`); }
  return out;
}
/**
 * What of a layer can come into the picture, in its own lengths: [x0, y0, x1, y1]. A layer goes by at `depth` of the road's speed, so a map
 * of 520 to 1280 shows 130 to 320 of one at a quarter, and a screen's width more, on either side, as the picture may begin at the player or end there.
 */
function layerBox(l, box, view, side) {
  if (nums(l.size, side ? 2 : 4)) { const s = l.size; return side ? [Math.min(s[0], s[1]), 0, Math.max(s[0], s[1]), 0] : [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]; }
  const d = l.depth > 0 ? l.depth : 1; return [box[0] * d - view, side ? 0 : box[1] * d - view, box[2] * d + view, side ? 0 : box[3] * d + view];
}
const boxOf = (map, locked) => {
  const side = map.form === "side"; if (nums(map.size, side ? 2 : 4)) { const s = map.size; return side ? [Math.min(s[0], s[1]), 0, Math.max(s[0], s[1]), 0] : [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]; }
  const b = [Infinity, Infinity, -Infinity, -Infinity], take = (x, y) => { if (!num(x)) return; b[0] = Math.min(b[0], x); b[2] = Math.max(b[2], x); y = num(y) && !side ? y : 0; b[1] = Math.min(b[1], y); b[3] = Math.max(b[3], y); };
  for (const q of [map, ...Object.values(locked)]) { for (const p of list(q?.props)) if (real(p) && !p.layer) { take(p.x, p.y); if (isPoly(p) && !num(p.x)) for (const [x, y] of p.poly) take(x, y); } for (const l of list(q?.lines)) for (const p of list(pointsOf(l))) take(p[0], p[1]); for (const z of [...list(q?.zones), ...list(q?.areas)]) if (real(z) && !shapeFault(z, side) && z.along === undefined) { const c = createShape(z, { form: map.form }).box; if (c.every(num)) { take(c[0], c[1]); take(c[2], c[3]); } } }
  return b[0] <= b[2] ? b : [0, 0, 0, 0];
};

/* ---- ground ---- */
// Heights through points that lie along x: a curve that never goes over or under the points it runs between (Fritsch and Carlson's).
function lineGround(points) {
  const P = points.filter((p) => nums(p, 2)).sort((a, b) => a[0] - b[0]).filter((p, i, l) => !i || p[0] > l[i - 1][0]), n = P.length; if (!n) return () => 0; if (n === 1) return () => P[0][1];
  const X = Float64Array.from(P, (p) => p[0]), H = Float64Array.from(P, (p) => p[1]), M = new Float64Array(n), d = (i) => (H[i + 1] - H[i]) / (X[i + 1] - X[i]);
  for (let i = 1; i < n - 1; i++) { const a = d(i - 1), b = d(i); M[i] = a * b <= 0 ? 0 : 2 * a * b / (a + b); }
  let k = 0;                // (the next question is nearly always beside the last one)
  return (x) => {
    if (x <= X[0]) return H[0]; if (x >= X[n - 1]) return H[n - 1];
    while (x < X[k]) k--; while (x >= X[k + 1]) k++;
    const w = X[k + 1] - X[k], t = (x - X[k]) / w, q = t * t, c = q * t;
    return H[k] + (H[k + 1] - H[k]) * (3 * q - 2 * c) + w * (M[k] * (c - 2 * q + t) + M[k + 1] * (c - q));
  };
}
// Measured heights on a grid, rows from the south, smoothly read between (Catmull and Rom's), so that a slope never changes with a jerk. Past the edge: the edge's own.
function gridGround(g) {
  const [X0, Y0, NX, NY, ST] = g.grid, times = g.times ?? 1; let H = g.h;
  if (!(NX > 0 && NY > 0 && ST > 0) || !Array.isArray(H) || H.length < NX * NY) return null;
  let sum = 0; H = Float64Array.from(H, (v) => (g.steps ? (sum += v) : v) * times);
  const at = (i, j) => H[(j < 0 ? 0 : j >= NY ? NY - 1 : j) * NX + (i < 0 ? 0 : i >= NX ? NX - 1 : i)], cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const row = (i, j, a) => cr(at(i - 1, j), at(i, j), at(i + 1, j), at(i + 2, j), a);
  return { box: [X0, Y0, X0 + (NX - 1) * ST, Y0 + (NY - 1) * ST], step: ST, at(x, y) { const u = clamp((x - X0) / ST, 0, NX - 1), v = clamp((y - Y0) / ST, 0, NY - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return cr(row(i, j - 1, a), row(i, j, a), row(i, j + 1, a), row(i, j + 2, a), b); } };
}
// Hills that are never twice the same: a smooth field of numbers from the seed, 0 to 1.
const field = (seed, x, y) => { const i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j), p = roll(seed, i, j), q = roll(seed, i + 1, j), r = roll(seed, i, j + 1), s = roll(seed, i + 1, j + 1); return p + (q - p) * a + (r + (s - r) * a - p - (q - p) * a) * b; };
function createGround(g, { seed, side, height }) {
  const line = Array.isArray(g.points) ? lineGround(g.points) : null, grid = nums(g.grid, 5) ? gridGround(g) : null, base = num(g.base) ? g.base : 0;
  const hills = list(g.hills).filter((h) => nums(h, 2) && h[1] > 0), waves = list(g.waves).filter((h) => nums(h, 2) && h[1] > 0), ask = typeof g.at === "function" ? g.at : null, mounds = list(g.mounds).filter((m) => real(m) && nums(m.at, side ? 1 : 2) && m.r > 0 && num(m.high));
  return {
    grid,
    at(x, y) {
      let h = base; if (height) h += height(x, y); if (line) h += line(x); if (grid) h += grid.at(x, y); if (ask) h += ask(x, y);
      for (let i = 0; i < hills.length; i++) h += hills[i][0] * (side ? field(seed + i, x / hills[i][1], 0) : field(seed + i, x / hills[i][1], y / hills[i][1]));
      for (let i = 0; i < waves.length; i++) h += waves[i][0] * 0.5 * (1 - cos(x / waves[i][1] * 360));
      for (let i = 0; i < mounds.length; i++) { const m = mounds[i], dx = x - m.at[0], dy = side ? 0 : y - m.at[1], q = 1 - (dx * dx + dy * dy) / (m.r * m.r); if (q > 0) h += m.high * q * q; }
      return h;
    },
  };
}

/* ---- lines, found by where they lie ---- */
function createLines(size) {
  const bins = new Map(), all = new Map(), key = (i, j) => i + ":" + j;
  return {
    all,
    add(l) {
      const parts = []; let s = 0;
      for (let i = 1; i < l.points.length; i++) { const [ax, ay = 0] = l.points[i - 1], [bx, by = 0] = l.points[i], n = long(bx - ax, by - ay); if (!(n > 1e-9)) continue; const p = { line: l, ax, ay, bx, by, l: n, s, ux: (bx - ax) / n, uy: (by - ay) / n }; if (l.up !== undefined) { p.u0 = num(l.up) ? l.up : l.up[i - 1] || 0; p.u1 = num(l.up) ? l.up : l.up[i] || 0; } s += n; parts.push(p); const r = l.half + reachOf(l); for (let u = Math.floor((Math.min(ax, bx) - r) / size); u <= Math.floor((Math.max(ax, bx) + r) / size); u++) for (let v = Math.floor((Math.min(ay, by) - r) / size); v <= Math.floor((Math.max(ay, by) + r) / size); v++) { const k = key(u, v); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); } }
      l.parts = parts; l.long = s; all.set(l.id, l);
    },
    /** Every part of a line that comes into a box: each(part). Parts can come more than once. */
    touch(x0, y0, x1, y1, each) { for (let u = Math.floor(x0 / size); u <= Math.floor(x1 / size); u++) for (let v = Math.floor(y0 / size); v <= Math.floor(y1 / size); v++) { const b = bins.get(key(u, v)); if (b) for (const p of b) each(p); } },
  };
}
// What is kept free beside a line: its `keep`, and its verge, which may be another on either side.
const reachOf = (l) => (l.verge === undefined ? l.keep : Math.max(l.keep, vergeOf(l, true), vergeOf(l, false)));
const isLeft = (p, x, y) => p.ux * (y - p.ay) - p.uy * (x - p.ax) >= 0;
const freeBy = (p, x, y) => (p.line.verge === undefined ? p.line.keep : Math.max(p.line.keep, vergeOf(p.line, isLeft(p, x, y))));
const toPart = (p, x, y) => { const t = clamp((x - p.ax) * p.ux + (y - p.ay) * p.uy, 0, p.l), dx = x - p.ax - p.ux * t, dy = y - p.ay - p.uy * t; return dx * dx + dy * dy; };

/**
 * @param {any} map
 * @param {{ kinds?: Record<string, any>, locked?: Record<string, any>, facts?: Iterable<string>, height?: ((x: number, y: number) => number) | null, piece?: number }} [options]
 *   kinds: how each kind looks, and how big it is where the map doesn't say. locked: real data that isn't in the map itself.
 *   facts: what is true already. height: a ground of the game's own, under the map's. piece: how wide a piece is.
 */
export function createWorld(map, { kinds = {}, locked = {}, facts = [], height = null, piece = 0 } = {}) {
  if (!real(map)) throw new TypeError("createWorld: a map has to be an object");
  const registry = Object.assign(Object.create(null), kinds), true_ = facts instanceof Set ? facts : new Set(facts), extra = { ...locked };
  let side, seed, S, box, ground, areas, lines, real_, fixed, bins, rules, zones, layers, endless, grow, without, kindOf, links, shapes, problems = [], small = [], stamp = 0, was = false;
  const pieces = new Map(), spots = new Map(), nodes = new Map(), grownAt = new Map(), books = new Map(); let written = 0;

  const met = (needs) => needs === undefined || needs === null || [].concat(needs).every((n) => true_.has(n));
  const growing = () => !!endless && met(endless.needs);
  const size = (k) => {
    let d = kindOf.get(k); if (d) return d;
    const a = own(map.kinds, k), b = registry[k], q = { ...(real(b) ? b : {}), ...(real(a) ? a : {}) }, w = num(q.w) ? q.w : 1;
    d = { ...q, id: k, w, d: num(q.d) ? q.d : side ? 1 : w, h: num(q.h) ? q.h : w, keep: num(q.keep) ? q.keep : 0, missing: !a && !b }; kindOf.set(k, d); return d;
  };
  const shape = (data) => createShape(data, { form: side ? "side" : "land", line: (id) => lines.all.get(id) });
  const thing = (p, by, from) => {
    const at = placeOf(p, (id) => lines.all.get(id)); if (!at) return null; const k = size(p.kind); const { x, y } = at, [w, d, h, s] = sizeOf(p, k, side), drawn = isPoly(p) && !side; let poly;
    // (An outline moves with its x and y, if it has them; it has no turn of its own.)
    if (drawn) { const b = polyBox(p.poly), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; poly = p.poly.map(([u, v]) => [x + (u - cx) * s, y + (v - cy) * s]); }
    return { ...p, ...(drawn ? { poly } : {}), x, y, up: num(p.up) ? p.up : 0, turn: drawn ? 0 : num(p.turn) ? p.turn : at.turn ?? 0, size: s, w, d, h, keep: num(p.keep) ? p.keep : k.keep, by, ...(from ? { from } : {}), layer: p.layer ?? null, ground: p.layer ? 0 : world.height(x, y) };
  };

  function build() {
    side = map.form === "side"; seed = num(map.seed) ? map.seed | 0 : 1; S = piece || (num(map.piece) && map.piece > 0 ? map.piece : 64); kindOf = new Map(); pieces.clear(); forget(); nodes.clear(); grownAt.clear(); stamp++;
    const data = { ...(real(map.locked) ? map.locked : {}), ...extra }; for (const k of Object.keys(data)) if (!real(data[k])) delete data[k];
    box = boxOf(map, data); without = new Set(list(map.without)); endless = real(map.endless) && map.endless.on === true ? map.endless : null; was = growing(); problems = null; layers = new Map(list(map.layers).filter(real).map((l) => [l.id, { ...l, depth: l.depth > 0 ? l.depth : 1, box: layerBox(l, box, map.view > 0 ? map.view : S * 8, side) }]));
    lines = createLines(Math.max(S, 1)); const line = (l, by, from) => { const P = pointsOf(l); if (!real(l) || !Array.isArray(P) || lines.all.has(l.id)) return; const points = P.filter((p) => nums(p, side ? 1 : 2)); if (points.length < 2) return; const wide = l.wide > 0 ? l.wide : 0; lines.add({ ...l, ...(P !== l.points ? { oneWay: true, closed: true } : {}), points, wide, half: wide / 2, keep: l.keep > 0 ? l.keep : 0, by, ...(from ? { from } : {}) }); };
    for (const k of Object.keys(data)) for (const l of list(data[k].lines)) line(l, "real", k); for (const l of list(map.lines)) line(l, "hand");
    const area = (a, by, from) => (real(a) && !shapeFault(a, side) ? [{ data: a, by, from, shape: shape(a), plain: side && a.along === undefined && !a.poly && !(a.at?.length > 2), soft: a.soft > 0 ? a.soft : 0, level: num(a.level) ? a.level : null }] : []);
    areas = [...list(map.areas).flatMap((a) => area(a, "hand")), ...Object.entries(data).flatMap(([id, d]) => list(d.areas).flatMap((a) => area(a, "real", id)))];
    cuts = null; lo = hi = NaN; ground = createGround(real(map.ground) ? map.ground : {}, { seed: code(seed, "ground"), side, height });
    // Real data: what it covers, and its own heights there.
    real_ = Object.entries(data).map(([id, d]) => { const g = real(d.ground) ? createGround(d.ground, { seed: code(seed, id), side, height: null }) : null, c = real(d.covers) && !shapeFault(d.covers, side) ? d.covers : typeof d.ground?.at === "function" ? {} : g?.grid ? { box: side ? [g.grid.box[0], g.grid.box[2]] : g.grid.box } : null; return { id, data: d, ground: g, covers: c ? shape(c) : null, soft: d.soft > 0 ? d.soft : g?.grid ? g.grid.step * 2 : S }; });
    verges = [...lines.all.values()].reduce((m, l) => Math.max(m, reachOf(l)), 0);
    levels = areas.filter((a) => a.level !== null && a.by === "hand"); realLevels = areas.filter((a) => a.level !== null && a.by === "real"); heights = real_.filter((r) => r.ground && r.covers);
    fixed = []; bins = new Map(); reaches = new Map(); outlines = new Map(); byId = new Map(); widest = 0;
    const put = (t) => { if (!t) return; fixed.push(t); const k = cell(t); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); widest = Math.max(widest, long(t.w, t.d) / 2 + t.keep); byId.set(t.id, t); if (t.poly && !side) outlines.set(t, createShape({ poly: t.poly })); reached(t); };
    raised = [...lines.all.values()].filter((l) => l.up !== undefined && l.level); opened = side ? [] : areas.filter((a) => a.data.open === true); paths = false;
    for (const r of real_) for (const p of list(r.data.props)) put(thing(p, "real", r.id));
    for (const p of list(map.props)) put(thing(p, "hand"));
    zones = list(map.zones).filter((z) => real(z) && !shapeFault(z, side)); shapes = new Map(); for (const z of [...list(map.areas), ...zones, ...Object.values(data).flatMap((d) => list(d.areas))]) if (z?.id && !shapeFault(z, side)) shapes.set(z.id, shape(z));
    for (const r of real_) if (r.covers && !shapes.has(r.id)) shapes.set(r.id, r.covers);
    const any = (v) => (v === undefined ? null : [].concat(v).map((q) => (typeof q === "string" ? shapes.get(q) : real(q) && !shapeFault(q, side) ? shape(q) : null) ?? createShape({ along: "?" })));
    small = []; rules = list(map.rules).filter((r) => real(r) && (r.kind !== undefined || real(r.zone) || real(r.path)) && (r.every > 0 || r.beside?.kind)).map((r, n) => {
      const kinds_ = r.zone || r.path ? [] : (typeof r.kind === "string" ? [[r.kind, 1]] : list(r.kind).map((q) => (Array.isArray(q) ? q : [q, 1]))).filter((q) => typeof q[0] === "string" && q[1] > 0), most = r.size === undefined ? 1 : Math.max(...[].concat(r.size)), line = !side && !!r.beside?.line, least = side ? S / MOST : line ? S * 4 / MOST : Math.sqrt(S * S / MOST);
      if (r.every > 0 && r.every < least && !r.path) small.push(`rule ${r.id ?? `number ${n + 1}`}: every is ${r.every}, and here it can't be less than ${+least.toFixed(3)}, since a piece of this world is ${S} wide. It is taken as that.`);
      const wide = Math.max(0, ...kinds_.map(([k]) => { const d = size(k); return Math.max(d.w, side ? 0 : d.d) / 2 * most + Math.max(d.keep, 0); })) + (r.keep > 0 ? r.keep : 0);
      return { ...r, n, code: code(seed, String(r.id ?? n)), choice: kinds_, sum: kinds_.reduce((a, q) => a + q[1], 0), every: Math.max(r.every || S, least), radius: line && r.beside.row === true ? Math.max(wide, Math.max(r.every || S, least) * 0.75 + wide / 2) : wide, in: any(r.in), not: any(r.not), odds: num(r.odds) ? r.odds : 1, keep: r.keep > 0 ? r.keep : 0, apart: r.apart > 0 ? r.apart : 0, stray: num(r.stray) ? clamp(r.stray, 0, 1) : r.beside ? 0 : 0.9, layer: r.zone ? null : r.layer ?? null, past: !!endless && (Array.isArray(endless.rules) ? endless.rules.includes(r.id) : r.in === undefined) };
    }).filter((r) => r.zone || r.path || r.choice.length).slice(0, 1024);
    if (!side) for (const R of rules) if (R.path?.wide > 0 && R.beside?.kind) lay(R, put);
    rules = rules.filter((r) => !r.path); rules.forEach((r, n) => { r.n = n; });
    grow = endless && real(endless.roads) && !side && endless.roads.every > 0 ? { kind: "street", wide: 7, wander: 0, odds: 1, keep: 0, ...endless.roads, code: code(seed, "roads") } : null;
    grownKept = new Map(); links = null;
  }
  // From the side what the ground is changes at a few places only: the ends of its areas, in order. Between two of them the answer is known.
  // (Right at an end, and in a shape that isn't a plain stretch, the shapes are asked themselves.)
  let cuts = null, known_ = [], at_ = 0, lo = NaN, hi = NaN, last_ = null;
  const nowhere = {}, lying = (x, y) => { for (let i = areas.length - 1; i >= 0; i--) { const a = areas[i], b = a.shape.box, e = 1e-6 * (1 + Math.abs(x)); if (x >= b[0] - e && x <= b[2] + e && a.shape.has(x, y)) return a.data; } return null; };
  function stretches() {
    const c = new Set(); for (const a of areas) for (const v of [a.shape.box[0], a.shape.box[2]]) if (num(v) && v > -Infinity && v < Infinity) c.add(v); cuts = Float64Array.from(c).sort(); known_ = new Array(cuts.length + 1).fill(undefined); at_ = 0; lo = hi = NaN;
  }
  function onSide(x, y) {
    if (x > lo && x < hi) return last_;
    if (!cuts) stretches(); const n = cuts.length; if (!(x === x)) return null;
    while (at_ < n && x >= cuts[at_]) at_++; while (at_ > 0 && x < cuts[at_ - 1]) at_--;
    const a = at_ ? cuts[at_ - 1] : -Infinity, b = at_ < n ? cuts[at_] : Infinity, ea = 1e-6 * (1 + Math.abs(a)), eb = 1e-6 * (1 + Math.abs(b)), from = at_ ? a + ea : a, to = at_ < n ? b - eb : b;
    if (!(x > from && x < to)) return lying(x, y);
    let v = known_[at_]; if (v === undefined) { v = areas.some((q) => !q.plain && !(q.shape.box[0] >= b) && !(q.shape.box[2] <= a)) ? nowhere : lying(x, y); known_[at_] = v; }
    if (v === nowhere) return lying(x, y); lo = from; hi = to; return (last_ = v);
  }
  let verges = 0, widest = 0, byId = new Map(), grownKept = new Map(), levels = [], realLevels = [], heights = [], raised = [], opened = [], paths = false, outlines = new Map(), reaches = new Map();
  const cell = (t) => (t.layer ? t.layer + "|" : "") + Math.floor(t.x / S) + ":" + (side ? 0 : Math.floor(t.y / S));

  /* ---- streets that grow: a crooked net of them past the map, and links to it from the streets that end ---- */
  // (Every second row goes right through; the rest are there by `odds`. What a street is depends on its own two ends alone.)
  const node = (i, j) => { const k = i + ":" + j; let n = nodes.get(k); if (!n) nodes.set(k, (n = { i, j, x: (i + (roll(grow.code, i, j, 1) - 0.5) * 2 * Math.min(0.4, grow.wander / grow.every)) * grow.every, y: (j + (roll(grow.code, i, j, 2) - 0.5) * 2 * Math.min(0.4, grow.wander / grow.every)) * grow.every })); return n; };
  // (Heights that are known everywhere, as a function, stop no street.)
  const made = (x, y, more = 0) => (x >= box[0] - more && x <= box[2] + more && (side || (y >= box[1] - more && y <= box[3] + more))) || real_.some((r) => r.covers && r.covers.kind !== "all" && r.covers.has(x, y, 0, more));
  const open = (a, b) => { const n = Math.max(2, Math.ceil(long(b.x - a.x, b.y - a.y) / (grow.every / 8))); for (let k = 0; k <= n; k++) if (made(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, grow.wide)) return false; return true; };
  const grownLine = (id, points, like = null) => { const c = createLines(Math.max(S, 1)), l = { id, kind: grow.kind, wide: grow.wide, half: grow.wide / 2, keep: grow.keep || 0, points, by: "rule", ...(grow.name ? { name: grow.name } : {}) }; if (like) { for (const k of ["name", "wide", "half", "verge", "oneWay", "stuff"]) if (like[k] !== undefined) l[k] = like[k]; most = Math.max(most, l.half + reachOf(l)); } c.add(l); return l; };
  const edge = (i, j, up) => { const id = `${grow.kind}:${i}:${j}:${up ? "n" : "e"}`; let l = grownKept.get(id); if (l !== undefined) return l; const a = node(i, j), b = up ? node(i, j + 1) : node(i + 1, j); l = !without.has(id) && ((!up && !(j & 1)) || roll(grow.code, i, j, up ? 4 : 3) < grow.odds) && open(a, b) ? grownLine(id, [[a.x, a.y], [b.x, b.y]]) : null; grownKept.set(id, l); return l; };
  function link() {
    links = []; most = grow.wide / 2 + (grow.keep || 0); const near = grow.every * 0.6;
    for (const l of [...lines.all.values()]) if (l.kind === grow.kind) for (const last of [false, true]) {
      const p = last ? l.points[l.points.length - 1] : l.points[0], q = last ? l.points[l.points.length - 2] : l.points[1], n = long(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / n, uy = (p[1] - q[1]) / n;
      // (It ends on purpose unless it points out of what is made, and no other street goes on from there.)
      let away = 0; while (away < near && made(p[0] + ux * away, p[1] + uy * away)) away += grow.every / 16; if (away >= near) continue;
      if ([...lines.all.values()].some((o) => o !== l && o.parts.some((s) => toPart(s, p[0], p[1]) < 1))) continue;
      const sx = p[0] + ux * (away + grow.wide * 2), sy = p[1] + uy * (away + grow.wide * 2), ci = Math.round((sx + ux * grow.every * 0.5) / grow.every), cj = Math.round((sy + uy * grow.every * 0.5) / grow.every); let best = null, least = Infinity;
      for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) { const o = node(i, j), dx = o.x - sx, dy = o.y - sy, d = long(dx, dy), ahead = (dx * ux + dy * uy) / (d || 1); if (ahead < 0.35 || !open({ x: sx, y: sy }, o) || !(edge(i, j, 0) || edge(i - 1, j, 0) || edge(i, j, 1) || edge(i, j - 1, 1))) continue; const cost = d * (2 - ahead); if (cost < least) { least = cost; best = o; } }
      if (best) { const c = bend([p[0], p[1]], [sx, sy], [best.x, best.y]), id = `${l.id}:on${last ? "" : ":back"}`; // (With `carry` it is the same street that goes on: its name, its width, and the way it goes if it goes one way.)
        if (!without.has(id)) links.push(grownLine(id, grow.carry === true && l.oneWay === true && !last ? c.reverse() : c, grow.carry === true ? l : null));
      }
    }
  }
  let most = 0;
  const bend = (a, b, c) => { const out = [a]; for (let k = 1; k < 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]); } out.push(c); return out; };
  /** Every part of a street that grew and comes into a piece's square, looked for once. */
  function grownIn(u, v) {
    const k = u * 4194304 + v; let found = grownAt.get(k); if (found) return found; found = [];
    gather(u * S, v * S, (u + 1) * S, (v + 1) * S, (p) => { if (!found.includes(p)) found.push(p); });
    if (grownAt.size > 20000) grownAt.clear(); grownAt.set(k, found); return found;
  }
  function gather(x0, y0, x1, y1, each) {
    if (!links) link(); const e = grow.every, r = most;
    for (const l of links) for (const p of l.parts) if (Math.max(p.ax, p.bx) + r >= x0 && Math.min(p.ax, p.bx) - r <= x1 && Math.max(p.ay, p.by) + r >= y0 && Math.min(p.ay, p.by) - r <= y1) each(p);
    for (let i = Math.floor((x0 - r) / e) - 1; i <= Math.ceil((x1 + r) / e); i++) for (let j = Math.floor((y0 - r) / e) - 1; j <= Math.ceil((y1 + r) / e); j++) for (const up of [false, true]) { const l = edge(i, j, up); if (l) { const p = l.parts[0]; if (p && Math.max(p.ax, p.bx) + r >= x0 && Math.min(p.ax, p.bx) - r <= x1 && Math.max(p.ay, p.by) + r >= y0 && Math.min(p.ay, p.by) - r <= y1) each(p); } }
  }
  const streets = (x0, y0, x1, y1, each) => {
    lines.touch(x0, y0, x1, y1, each); if (!grow || !was) return;
    for (let u = Math.floor(x0 / S); u <= Math.floor(x1 / S); u++) for (let v = Math.floor(y0 / S); v <= Math.floor(y1 / S); v++) for (const p of grownIn(u, v)) each(p);
  };

  /* ---- filling in ---- */
  const between = (v, r, other = 0) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * r : num(v) ? v : other);
  const allowed = (R, x, y, up) => {
    // (On a layer all lengths are its own: how much of it there is, and the shapes of `in` and `not`. It has no ground to ask for.)
    const B = R.layer ? layers.get(R.layer)?.box : box; if (!B) return false;
    if (x < B[0] || x > B[2] || (!side && (y < B[1] || y > B[3]))) { if (!R.past || !growing()) return false; }
    if (R.in && !R.in.some((s) => s.has(x, y, up))) return false; if (R.not && R.not.some((s) => s.has(x, y, up))) return false;
    return !R.on || !!R.layer || [].concat(R.on).includes(world.stuff(x, y));
  };
  const ends = (q, hit) => { const c = cos(q.turn) * q.w / 2, s = sin(q.turn) * q.w / 2; return hit(q.x, q.y) || hit(q.x - c, q.y - s) || hit(q.x + c, q.y + s); };
  // Every thing that was placed, in each small square that it or what it keeps free comes into.
  function reached(t) { const G = S / 4, R = side ? t.w / 2 + t.keep : long(t.w, t.d) / 2 + t.keep; for (let i = Math.floor((t.x - R) / G); i <= Math.floor((t.x + R) / G); i++) for (let j = side ? 0 : Math.floor((t.y - R) / G); j <= (side ? 0 : Math.floor((t.y + R) / G)); j++) { const k = (t.layer ? t.layer + "|" : "") + i + ":" + j, b = reaches.get(k); if (b) b.push(t); else reaches.set(k, [t]); } }
  const overUp = (a, b) => a.up < b.up + b.h && b.up < a.up + a.h;
  const boxed = (t, x, y) => { if (t.poly) { const o = outlines.get(t); if (o) return o.out(x, y); } const c = cos(t.turn), s = sin(t.turn), dx = x - t.x, dy = y - t.y, u = Math.max(0, Math.abs(dx * c + dy * s) - t.w / 2), v = Math.max(0, Math.abs(dy * c - dx * s) - t.d / 2); return long(u, v); };
  // Whether all of a thing keeps off what has to stay open: an area with `open`, a path to somebody's house. (Its whole length counts, a wall's most of all.)
  function keepsOpen(q) {
    if (!opened.length && !paths) return true; const c = cos(q.turn), s = sin(q.turn), along = q.w >= q.d, a = (along ? q.w : q.d) / 2, b = (along ? q.d : q.w) / 2, ux = along ? c : -s, uy = along ? s : c, l = Math.max(a - b, 0); let ok = true;
    for (const o of opened) { const n = Math.min(64, Math.ceil(2 * l / Math.max(o.shape.least / 3, 0.01))) || 1; for (let k = 0; k <= n && ok; k++) { const t = -l + 2 * l * k / n; if (o.shape.has(q.x + ux * t, q.y + uy * t, 0, b)) ok = false; } }
    if (paths && ok) lines.touch(q.x - a - b, q.y - a - b, q.x + a + b, q.y + a + b, (p) => { if (!ok || !p.line.path) return; const h = p.line.half, n = Math.min(64, Math.ceil(2 * l / Math.max(h / 2, 0.01))) || 1; for (let k = 0; k <= n && ok; k++) { const t = -l + 2 * l * k / n; if (toPart(p, q.x + ux * t, q.y + uy * t) < (h + b) * (h + b)) ok = false; } });
    return ok;
  }
  /**
   * A rule's paths: from each thing of a kind that somebody placed, or real data has, straight to the kerb of its street. All of
   * them are laid when the world is made, before anything is filled in, so that a wall knows where its hole is.
   */
  function lay(R, put) {
    const P = R.path, B = R.beside, far = B.to > 0 ? B.to : S / 2, half = P.wide / 2; paths = true;
    const foot = (p, x, y) => { const k = clamp((x - p.ax) * p.ux + (y - p.ay) * p.uy, 0, p.l); return [p.ax + p.ux * k, p.ay + p.uy * k]; };
    for (const t of fixed.slice()) {
      if (t.kind !== B.kind || t.layer) continue; const id = `${R.id ?? R.n}:${t.id}`, tc = code(String(t.id)); if (without.has(id) || !(roll(R.code, tc, 0, 1) < R.odds)) continue;
      const reach = far + long(t.w, t.d) / 2; let best = Infinity, part = null;
      lines.touch(t.x - reach, t.y - reach, t.x + reach, t.y + reach, (p) => { if (p.line.path || p.line.level || (P.line ? p.line.kind !== P.line : !p.line.half)) return; const d = Math.sqrt(toPart(p, t.x, t.y)) - p.line.half; if (d < best) { best = d; part = p; } }); if (!part) continue;
      // (It leaves from the side that looks at the street, somewhere along it if `along` says so.)
      const [fx, fy] = foot(part, t.x, t.y), c = cos(t.turn), s = sin(t.turn), slip = between(P.along, roll(R.code, tc, 0, 2)); let x, y;
      if (t.poly) { const o = outlines.get(t); let a = 0, b = 1; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (o.out(t.x + (fx - t.x) * m, t.y + (fy - t.y) * m) > 0) b = m; else a = m; } x = t.x + (fx - t.x) * b; y = t.y + (fy - t.y) * b; }
      else { const u = (fx - t.x) * c + (fy - t.y) * s, v = (fy - t.y) * c - (fx - t.x) * s, end = Math.abs(u) - t.w / 2 > Math.abs(v) - t.d / 2, U = end ? Math.sign(u) * t.w / 2 : slip * t.w, V = end ? slip * t.d : Math.sign(v) * t.d / 2; x = t.x + U * c - V * s; y = t.y + U * s + V * c; }
      const [gx, gy] = foot(part, x, y), d = long(gx - x, gy - y), l = d - part.line.half; if (!(l > 0.01) || l > far) continue; const ux = (gx - x) / d, uy = (gy - y) / d; let ok = true;
      // (Not through another house, and not over another street to this one.)
      for (let k = 0, n = Math.max(1, Math.ceil(l / half)); k <= n && ok; k++) {
        const px = x + ux * l * k / n, py = y + uy * l * k / n, r = half + widest;
        for (let i = Math.floor((px - r) / S); i <= Math.floor((px + r) / S) && ok; i++) for (let j = Math.floor((py - r) / S); j <= Math.floor((py + r) / S); j++) for (const o of bins.get(i + ":" + j) ?? []) if (o !== t && !(o.up > 2) && boxed(o, px, py) < half) ok = false;
        lines.touch(px, py, px, py, (p) => { if (p.line !== part.line && !p.line.path && !p.line.level && toPart(p, px, py) < p.line.half * p.line.half) ok = false; });
      }
      if (!ok) continue;
      lines.add({ id, kind: P.kind, ...(P.stuff ? { stuff: P.stuff } : {}), points: [[x, y], [x + ux * l, y + uy * l]], wide: P.wide, half, keep: 0, path: true, of: t.id, to: part.line.id, s: part.s + (gx - part.ax) * part.ux + (gy - part.ay) * part.uy, side: isLeft(part, x, y) ? "left" : "right", by: "rule", from: R.id });
      // (Its gate stands where the verge ends, across it.)
      if (typeof P.gate === "string") { const g = size(P.gate), o = Math.max(0, l - vergeOf(part.line, isLeft(part, x, y))), gx = x + ux * o, gy = y + uy * o; put({ id: `${id}:gate`, kind: P.gate, x: gx, y: gy, up: 0, turn: (way(ux, uy) + 270) % 360, size: 1, w: P.wide, d: g.d, h: g.h, keep: 0, by: "rule", from: R.id, layer: null, ground: world.height(gx, gy) }); }
    }
  }
  // Whether a round thing at a spot is clear of what was there before it: real data and the hand's, streets, and the rules that stand before its own.
  function clear(R, q, r, street) {
    const reach = r + R.keep, G = S / 4;
    for (let i = Math.floor((q.x - reach) / G); i <= Math.floor((q.x + reach) / G); i++) for (let j = side ? 0 : Math.floor((q.y - reach) / G); j <= (side ? 0 : Math.floor((q.y + reach) / G)); j++) {
      const b = reaches.get((R.layer ? R.layer + "|" : "") + i + ":" + j); if (b) for (const t of b) { if (!overUp(t, q) && !t.keep) continue; const free = Math.max(t.keep, R.keep); if (side ? Math.abs(t.x - q.x) < t.w / 2 + r + free && Math.abs(t.y - q.y) < (t.d + q.d) / 2 : boxed(t, q.x, q.y) < r + free) return false; }
    }
    if (!side && !R.layer && q.up <= 0) { let ok = true; streets(q.x - r, q.y - r, q.x + r, q.y + r, (p) => { if (!ok || p.line.path || (p.line.level && !(p.line.level > 0 && Math.min(p.u0 ?? 0, p.u1 ?? 0) < q.up + q.h))) return; const m = p.line.half + r + (street && p.line === street ? 0 : Math.max(freeBy(p, q.x, q.y), R.keep)) - (street && p.line === street ? 1e-6 : 0); if (toPart(p, q.x, q.y) < m * m) ok = false; }); if (!ok || !keepsOpen(q)) return false; }
    return first(R, q, r);
  }
  function first(R, q, r) {
    for (let n = 0; n < R.n; n++) { const Q = rules[n]; if (!Q || Q.zone || Q.layer !== R.layer) continue; let ok = true; near(Q, q.x - r - Q.radius - R.keep, q.y - r - Q.radius - R.keep, q.x + r + Q.radius + R.keep, q.y + r + Q.radius + R.keep, (t) => { if (!ok || !overUp(t, q)) return; if (t.row !== undefined || q.row !== undefined) { const free = Math.max(t.keep, R.keep); if (q.row === undefined ? boxed(t, q.x, q.y) < r + free : t.row === undefined ? boxed(q, t.x, t.y) < t.r + free : ends(q, (x, y) => boxed(t, x, y) < free)) ok = false; return; } const m = t.r + r + Math.max(t.keep, R.keep); if (side ? Math.abs(t.x - q.x) < m && Math.abs(t.y - q.y) < (t.d + q.d) / 2 : (t.x - q.x) * (t.x - q.x) + (t.y - q.y) * (t.y - q.y) < m * m) ok = false; }); if (!ok) return false; }
    return true;
  }
  /* ---- a wall: one length beside a street, cut where something comes in, and only then divided into pieces ---- */
  const wallAt = (R, l, left) => { const B = R.beside; return l.half + (B.of === "verge" ? vergeOf(l, left) : 0) + between(B.to === undefined ? B.from : [B.from ?? 0, B.to], B.to === undefined ? 0 : roll(R.code, code(l.id), left ? 1 : 2, 8)); };
  const goes = (R, left) => (R.beside.side === "left" ? left : R.beside.side === "right" ? !left : true), atEnd = (l, dx, dy) => long(dx, dy) < l.half * 0.02 + 1e-6;
  const alike = (a, b) => a.kind === b.kind && (a.level || 0) === (b.level || 0) && !b.path;
  // Each way a street of this kind leaves from a spot: also those that go on there as another line, as map data has it.
  function armsAt(l, x, y) { const out = []; streets(x, y, x, y, (p) => { if (!alike(l, p.line)) return; if (atEnd(l, p.ax - x, p.ay - y)) out.push({ line: p.line, ux: p.ux, uy: p.uy, l: p.l, on: true }); if (atEnd(l, p.bx - x, p.by - y)) out.push({ line: p.line, ux: -p.ux, uy: -p.uy, l: p.l, on: false }); }); return out; }
  /**
   * Where the wall on one side of a street meets the wall of the street that is next to it round a corner: how much of it falls
   * away there (below 0: how much is added), and, on a corner too sharp for that, where a piece across it goes.
   */
  function corner(R, l, a, x, y, left) {
    const ccw = a.on ? left : !left, g = ccw ? 1 : -1; let b = null, least = Infinity;
    for (const o of a.all) { const c = (a.ux * o.uy - a.uy * o.ux) * g, d = a.ux * o.ux + a.uy * o.uy, k = c >= 0 ? 1 - d : 3 + d; if (k > 1e-5 && k < least) { least = k; b = o; } }
    const side_ = b && (b.on ? !ccw : ccw); if (!b || !goes(R, side_)) return { t: 0, to: null };
    const o1 = wallAt(R, l, left), o2 = wallAt(R, b.line, side_), ex = (-a.uy * o1 - b.uy * o2) * g, ey = (a.ux * o1 + b.ux * o2) * g, X = a.ux * b.uy - a.uy * b.ux; // (ex, ey: from the other's end to this one's.)
    let t = 0, u = 0, met = false;
    if (Math.abs(X) > 1e-4 && !(Math.abs(X) < 0.2 && least > 1 && Math.abs(o1 - o2) > 0.01)) { t = (ey * b.ux - ex * b.uy) / X; u = (ey * a.ux - ex * a.uy) / X; met = true; if (least < 2) { if (t > a.l) t = 0; t = Math.max(t, -o1); return { t, to: null }; } if (t < -o1 || u < -o2 || t > a.l || u > b.l) { t = clamp(t, -o1, 0); u = clamp(u, -o2, 0); met = false; } }
    if (met || !ccw) return { t, to: null }; const tx = x + b.uy * o2 * g + b.ux * u, ty = y - b.ux * o2 * g + b.uy * u; return { t, to: [tx, ty] };
  }
  /** The line a wall follows on one side of a street, as straight stretches; each is cut and divided when somebody comes near it. */
  function wallOf(R, l, left) {
    const b = book(R, l), key = left ? "l" : "r"; if (b[key]) return b[key]; const k = R.choice[0] ? size(R.choice[0][0]) : { d: 0 }, o = wallAt(R, l, left), g = left ? 1 : -1, slack = Math.min(k.d / 4, o * 0.02), runs = []; let run = null;
    const to = (x, y, nx, ny) => { if (long(nx - x, ny - y) < 1e-3) return; const q = run?.[run.length - 1]; if (q && long(q[0] - x, q[1] - y) < 1e-3) run.push([nx, ny]); else runs.push((run = [[x, y], [nx, ny]])); };
    const joins = l.parts.map((p, i) => (i ? null : armsAt(l, p.ax, p.ay))); for (const p of l.parts) joins.push(armsAt(l, p.bx, p.by));
    l.parts.forEach((p, i) => {
      const A = corner(R, l, { on: true, ux: p.ux, uy: p.uy, l: p.l, all: i ? joins[l.parts.length + i - 1] : joins[0] }, p.ax, p.ay, left), Z = corner(R, l, { on: false, ux: -p.ux, uy: -p.uy, l: p.l, all: joins[l.parts.length + i] }, p.bx, p.by, left); if (A.t > p.l - Z.t) return;
      const nx = -p.uy * o * g, ny = p.ux * o * g, x = p.ax + nx + p.ux * A.t, y = p.ay + ny + p.uy * A.t, X = p.bx + nx - p.ux * Z.t, Y = p.by + ny - p.uy * Z.t;
      if (A.to) to(A.to[0], A.to[1], x, y); to(x, y, X, Y); if (Z.to) to(X, Y, Z.to[0], Z.to[1]);
    });
    // (A bend that is drawn in many short stretches is one length, as long as no corner of it lies farther off than a quarter of the wall is thick.)
    const out = []; let s = 0; for (const r of runs) for (let i = 0; i < r.length - 1;) {
      let j = i + 1; const line_ = (m) => { const dx = r[m][0] - r[i][0], dy = r[m][1] - r[i][1], n = long(dx, dy); if (!(n > 0)) return false; for (let q = i + 1; q < m; q++) { const a = ((r[q][0] - r[i][0]) * dx + (r[q][1] - r[i][1]) * dy) / n; if (a < 0 || a > n || Math.abs((r[q][0] - r[i][0]) * dy - (r[q][1] - r[i][1]) * dx) / n > slack) return false; } return true; };
      while (j + 1 < r.length && line_(j + 1)) j++; const n = long(r[j][0] - r[i][0], r[j][1] - r[i][1]); out.push({ x: r[i][0], y: r[i][1], ux: (r[j][0] - r[i][0]) / n, uy: (r[j][1] - r[i][1]) / n, l: n, s, all: null }); s += n; i = j;
    }
    return (b[key] = out);
  }
  /** The pieces of one straight stretch. */
  function divide(R, l, left, w) {
    const k0 = size(R.choice[0][0]), d2 = k0.d / 2, E = R.every, off = [], slack = Math.min(k0.d / 4, wallAt(R, l, left) * 0.02), cut = (a, b) => { if (b > 0 && a < w.l && b > a) off.push([a, b]); };
    // Where the line w.x + w.ux * t comes into a band: from `a` to `b` along another line, from `c` to `d` beside it.
    const band = (p, a, b, c, d) => { const dx = w.x - p.ax, dy = w.y - p.ay, k = dx * p.ux + dy * p.uy, h = dy * p.ux - dx * p.uy, ku = w.ux * p.ux + w.uy * p.uy, hu = w.uy * p.ux - w.ux * p.uy; let lo_ = 0, hi_ = w.l; for (const [v, u, m, n] of [[k, ku, a, b], [h, hu, c, d]]) { if (Math.abs(u) < 1e-9) { if (v <= m || v >= n) return; continue; } const t = (m - v) / u, e = (n - v) / u; lo_ = Math.max(lo_, Math.min(t, e)); hi_ = Math.min(hi_, Math.max(t, e)); } cut(lo_, hi_); };
    const disc = (x, y, r) => { const dx = x - w.x, dy = y - w.y, t = dx * w.ux + dy * w.uy, h = dy * w.ux - dx * w.uy, q = r * r - h * h; if (q > 0) { const e = Math.sqrt(q); cut(t - e, t + e); } };
    // Where something with an edge of its own is nearer than `free`: step by step, never farther than it is away.
    const march = (far, free, mid, r) => { let t = Math.max(0, mid - r), from = -1; const end = Math.min(w.l, mid + r), step = E / 40, at = (v) => far(w.x + w.ux * v, w.y + w.uy * v) - free, edge = (a, b) => { for (let n = 0; n < 12; n++) { const m = (a + b) / 2; if (at(m) < 0 === at(a) < 0) a = m; else b = m; } return (a + b) / 2; }; while (t <= end) { const g = at(t); if (g < 0) { if (from < 0) from = t > 0 && at(Math.max(0, t - step)) >= 0 ? edge(Math.max(0, t - step), t) : t; t += step; } else { if (from >= 0) { cut(from, edge(t - step, t)); from = -1; } t += Math.max(g, step); } } if (from >= 0) cut(from, end >= w.l ? w.l + 1 : end); };
    const seen = new Set();
    for (let a = 0; a < w.l; a += S / 2) { const b = Math.min(w.l, a + S / 2), x = w.x + w.ux * a, y = w.y + w.uy * a, X = w.x + w.ux * b, Y = w.y + w.uy * b; streets(Math.min(x, X), Math.min(y, Y), Math.max(x, X), Math.max(y, Y), (p) => {
      if (seen.has(p)) return; seen.add(p); const o = p.line; if (o.path) return band(p, 0, p.l, -o.half - d2 * Math.abs(w.ux * p.ux + w.uy * p.uy), o.half + d2 * Math.abs(w.ux * p.ux + w.uy * p.uy));
      if (o.level && !(o.level > 0 && Math.min(p.u0 ?? 0, p.u1 ?? 0) < k0.h)) return; const same = alike(l, o) && goes(R, true) && goes(R, false), free = (s) => (o === l ? wallAt(R, l, s) - slack : Math.max(o.half + Math.max(o.keep, vergeOf(o, s), R.keep), same ? wallAt(R, o, s) : 0) - (same ? slack : 0));
      band(p, 0, p.l, -free(false), free(true)); disc(p.ax, p.ay, o.half); disc(p.bx, p.by, o.half);
    }); }
    const cells = new Set(), G = S / 4; for (let a = 0; a <= w.l + G / 4; a += G / 4) { const t = Math.min(a, w.l), x = w.x + w.ux * t, y = w.y + w.uy * t; for (let i = Math.floor((x - R.keep) / G); i <= Math.floor((x + R.keep) / G); i++) for (let j = Math.floor((y - R.keep) / G); j <= Math.floor((y + R.keep) / G); j++) for (const q of reaches.get(i + ":" + j) ?? []) if (!cells.has(q)) { cells.add(q); if (q.by === "rule" || q.up >= k0.h || q.up + q.h <= 0) continue; const free = Math.max(q.keep, R.keep); march((x, y) => boxed(q, x, y), free + E / 1000, (q.x - w.x) * w.ux + (q.y - w.y) * w.uy, long(q.w, q.d) / 2 + free + E / 20); } }
    for (const o of opened) march((x, y) => o.shape.out(x, y, 0), d2, w.l / 2, w.l / 2);
    const out = [], lc = code(l.id), put = (a, b) => {
      const len = b - a; if (!(len > Math.max(E / 40, 1e-6))) return; const n = Math.max(1, Math.round(len / E));
      for (let i = 0; i < n; i++) {
        const t = a + len * (i + 0.5) / n, x = w.x + w.ux * t, y = w.y + w.uy * t, c = Math.round((w.s + t) * 100), m = left ? 100 : 200, id = `${R.id ?? R.n}:${l.id}:${c}${left ? "l" : "r"}`; if (!(roll(R.code, lc, c, m + 10) < R.odds) || without.has(id)) continue;
        const up = between(R.up, roll(R.code, lc, c, m + 50)), name = pick(R, roll(R.code, lc, c, m + 20)), k = size(name), s = between(R.size, roll(R.code, lc, c, m + 30), 1);
        if (!allowed(R, x, y, up)) continue; if (R.beside.halves > 0 && l.oneWay === true) { let best = Infinity, p = null; for (const q of l.parts) { const e = toPart(q, x, y); if (e < best) { best = e; p = q; } } if (p && otherHalf(p, clamp((x - p.ax) * p.ux + (y - p.ay) * p.uy, 0, p.l), left ? 1 : -1, R.beside.halves)) continue; }
        // (Its length is its share of the wall; a kind that is shorter than `every`, a post, keeps its gaps.)
        const q = { id, kind: name, x, y, up, turn: way(w.ux, w.uy) + (left ? 180 : 0) + between(R.turn, roll(R.code, lc, c, m + 40)), size: s, w: len / n * Math.min(1, k.w * s / E), d: k.d * s, h: k.h * s, keep: Math.max(k.keep, 0), by: "rule", from: R.id, layer: null, ground: 0, r: Math.max(len / n, k.d * s) / 2, luck: 1, keeps: true, row: 1, ...(R.data !== undefined ? { data: R.data } : {}) };
        if (first(R, q, q.w / 2)) out.push(q);
      }
    };
    off.sort((a, b) => a[0] - b[0]); let at = 0; for (const [a, b] of off) { if (a > at) put(at, a); if (b > at) at = b; } if (at < w.l) put(at, w.l);
    written += out.length; return out;
  }
  function walls(R, x0, y0, x1, y1, each) {
    const B = R.beside, r = 2 * (Math.max(Math.abs(B.from ?? 0), Math.abs(B.to ?? 0)) + verges) + R.every, lines_ = new Set(); streets(x0 - r, y0 - r, x1 + r, y1 + r, (p) => { if (p.line.kind === B.line && !p.line.path) lines_.add(p.line); });
    for (const l of lines_) for (const left of [true, false]) if (goes(R, left)) for (const w of wallOf(R, l, left)) {
      const X = w.x + w.ux * w.l, Y = w.y + w.uy * w.l; if (Math.max(w.x, X) < x0 || Math.min(w.x, X) >= x1 || Math.max(w.y, Y) < y0 || Math.min(w.y, Y) >= y1) continue;
      for (const q of (w.all ??= divide(R, l, left, w))) if (q.x >= x0 && q.x < x1 && q.y >= y0 && q.y < y1) each(q);
    }
    if (written > 200000) forget();
  }
  // What a rule would put at one of its spots, before its own kind has a say: kept, since its neighbours ask for it too.
  // (Beside a line they are kept by the line and how far along, in a book of the rule's own: no name has to be written to look one up.)
  const forget = () => { spots.clear(); books.clear(); written = 0; };
  function book(R, l) { let b = books.get(R.n); if (!b) books.set(R.n, (b = new Map())); let c = b.get(l.id); if (!c) b.set(l.id, (c = { code: code(l.id), at: new Map() })); return c; }
  function spot(R, key, a, b, c, place, keep_ = spots, as = null) {
    const name_ = () => `${R.id ?? R.n}:${key === null ? (side ? a : `${a}:${b}`) : typeof key === "string" ? key : key()}`, kept = as ?? (key === null ? ((a + 1048576) * 2097152 + b + 1048576) * 1024 + R.n : name_()); let q = keep_.get(kept); if (q !== undefined) return q; q = null;
    if (roll(R.code, a, b, c + 10) < R.odds && !(without.size && without.has(name_()))) {
      const at = place();
      if (at) {
        const up = between(R.up, roll(R.code, a, b, c + 50)), name = R.zone ? null : pick(R, roll(R.code, a, b, c + 20)), k = R.zone ? { w: 0, d: 0, h: 0, keep: 0 } : size(name), s = between(R.size, roll(R.code, a, b, c + 30), 1);
        const t = { id: name_(), kind: name, x: at.x, y: at.y, up, turn: R.turn === "any" ? Math.floor(roll(R.code, a, b, c + 40) * 360) : at.turn !== undefined ? at.turn + between(R.turn, roll(R.code, a, b, c + 40)) : between(R.turn, roll(R.code, a, b, c + 40)), size: s, w: k.w * s, d: k.d * s, h: k.h * s, keep: Math.max(k.keep, 0), by: "rule", from: R.id, layer: R.layer, ground: 0, r: Math.max(k.w, side ? 0 : k.d) * s / 2, luck: roll(R.code, a, b, c + 60), ...(at.base === undefined ? {} : { base: at.base }), ...(R.data !== undefined ? { data: R.data } : {}) };
        if (allowed(R, t.x, t.y, up) && (R.zone || clear(R, t, at.thin ?? t.r, at.street))) q = t;
      }
    }
    if (++written > 200000) forget();
    keep_.set(kept, q); return q;
  }
  const pick = (R, r) => { let k = r * R.sum; for (const [name, w] of R.choice) if ((k -= w) < 0) return name; return R.choice[R.choice.length - 1][0]; };
  // Whether the other half of a street that is two lines, one for each way, runs right beside this one on that side: between them is no place for a lamp.
  function otherHalf(w, t, s, far) {
    const l = w.line, x = w.ax + w.ux * t - w.uy * s * l.half, y = w.ay + w.uy * t + w.ux * s * l.half; let found = false;
    lines.touch(x - far, y - far, x + far, y + far, (p) => { const o = p.line; if (found || o === l || o.kind !== l.kind || o.oneWay !== true || (o.level || 0) !== (l.level || 0) || Math.abs(p.ux * w.ux + p.uy * w.uy) < 0.7) return; const k = clamp((x - p.ax) * p.ux + (y - p.ay) * p.uy, 0, p.l), dx = p.ax + p.ux * k - x, dy = p.ay + p.uy * k - y; if (long(dx, dy) - o.half < far && (dy * w.ux - dx * w.uy) * s > 0) found = true; });
    return found;
  }
  /** Every spot of a rule's that may lie in a box, before its own kind has a say. */
  function tried(R, x0, y0, x1, y1, each) {
    const e = R.every, B = R.beside;
    if (B?.line && !side) {
      const seen = new Set(), to = Math.max(Math.abs(B.from ?? 0), Math.abs(B.to ?? B.from ?? 0)) + 1 + (B.of === "verge" ? verges : 0);
      // (Only those whose place on the street lies near the box; and each belongs to the one stretch it lies on, or a bend would have it twice.)
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, sides = B.side === "left" ? [1] : B.side === "right" ? [-1] : [1, -1];
      const take = (p) => {
        const l = p.line; if (l.kind !== B.line || seen.has(p)) return; seen.add(p); const mid = p.s + (cx - p.ax) * p.ux + (cy - p.ay) * p.uy, ext = Math.abs(p.ux) * hx + Math.abs(p.uy) * hy + l.half + to, from = Math.max(p.s, mid - ext), till = Math.min(p.s + p.l, mid + ext); if (from > till) return;
        const b = book(R, l), lc = b.code;
        for (let k = Math.max(0, Math.floor(from / e - 0.5 - R.stray / 2)); (k + 0.5 - R.stray / 2) * e <= till && (k + 0.5) * e <= l.long + e; k++) for (const s of sides) {
          const q = spot(R, () => `${l.id}:${k}${s > 0 ? "l" : "r"}`, lc, k, s > 0 ? 100 : 200, () => {
            const at = (k + 0.5 + (roll(R.code, lc, k, s + 5) - 0.5) * R.stray) * e; if (at > l.long) return null; const w = l.parts.find((w) => at <= w.s + w.l) ?? l.parts[l.parts.length - 1], t = at - w.s; if (B.halves > 0 && l.oneWay === true && otherHalf(w, t, s, B.halves)) return null;
            const o = s * (l.half + (B.of === "verge" ? vergeOf(l, s > 0) : 0) + between(B.to === undefined ? B.from : [B.from ?? 0, B.to], roll(R.code, lc, k, s + 8))); return { x: w.ax + w.ux * t - w.uy * o, y: w.ay + w.uy * t + w.ux * o, turn: way(w.ux, w.uy) + (s > 0 ? 180 : 0), street: l, thin: 0, base: w.s };
          }, b.at, k * 2 + (s > 0 ? 1 : 0));
          if (q && q.base === p.s && q.x >= x0 && q.x < x1 && q.y >= y0 && q.y < y1) each(q);
        }
      };
      const r = to + e; streets(x0 - r, y0 - r, x1 + r, y1 + r, take); return;
    }
    if (B?.kind) {
      // One by each thing of a kind that somebody placed, or that real data has: a gate to its house, on the side where the street is.
      const r = widest + Math.max(B.from ?? 0, B.to ?? 0) + 1;
      for (let i = Math.floor((x0 - r) / S); i <= Math.floor((x1 + r) / S); i++) for (let j = side ? 0 : Math.floor((y0 - r) / S); j <= (side ? 0 : Math.floor((y1 + r) / S)); j++) for (const t of bins.get((R.layer ? R.layer + "|" : "") + i + ":" + j) ?? []) if (t.kind === B.kind) {
        const tc = code(String(t.id)), q = spot(R, String(t.id), tc, 0, 300, () => { const far = between(B.to === undefined ? B.from : [B.from ?? 0, B.to], roll(R.code, tc, 1)); if (side) return { x: t.x + (roll(R.code, tc, 2) < 0.5 ? -1 : 1) * (t.w / 2 + far), y: t.y }; const near_ = world.road(t.x, t.y, S * 2), c = cos(t.turn), s = sin(t.turn); let a = Math.floor(roll(R.code, tc, 2) * 4); if (near_) { const dx = near_.x - t.x, dy = near_.y - t.y, u = dx * c + dy * s, v = dy * c - dx * s; a = Math.abs(u) > Math.abs(v) ? (u > 0 ? 0 : 2) : v > 0 ? 1 : 3; } const o = (a & 1 ? t.d : t.w) / 2 + far, n = [[c, s], [-s, c], [-c, -s], [s, -c]][a]; return { x: t.x + n[0] * o, y: t.y + n[1] * o, turn: t.turn + a * 90, thin: 0 }; });
        if (q && q.x >= x0 && q.x < x1 && (side || (q.y >= y0 && q.y < y1))) each(q);
      }
      return;
    }
    for (let i = Math.floor(x0 / e); i <= Math.floor(x1 / e); i++) for (let j = side ? 0 : Math.floor(y0 / e); j <= (side ? 0 : Math.floor(y1 / e)); j++) {
      const q = spot(R, null, i, j, 0, () => ({ x: (i + 0.5 + (roll(R.code, i, j, 1) - 0.5) * R.stray) * e, y: side ? between(R.y, roll(R.code, i, j, 2)) : (j + 0.5 + (roll(R.code, i, j, 2) - 0.5) * R.stray) * e }));
      if (q && q.x >= x0 && q.x < x1 && (side || (q.y >= y0 && q.y < y1))) each(q);
    }
  }
  /** What a rule puts down in a box: of two of its own that are too close the luckier one stays, if it stands at all. */
  function near(R, x0, y0, x1, y1, each) {
    if (R.beside?.row === true && R.beside.line && !side) return walls(R, x0, y0, x1, y1, each);
    tried(R, x0, y0, x1, y1, (q) => {
      if (q.keeps === undefined) { q.keeps = true; const m = R.zone ? R.apart : Math.max(R.apart, R.radius * 2); if (m > 0) tried(R, q.x - m, q.y - m, q.x + m + 1e-9, q.y + m + 1e-9, (o) => { if (o === q || !q.keeps || (o.luck === q.luck ? o.id > q.id : o.luck < q.luck)) return; const dx = o.x - q.x, dy = side ? 0 : o.y - q.y, d = Math.max(R.apart, R.zone ? 0 : o.r + q.r + R.keep); if (dx * dx + dy * dy < d * d && (R.apart || overUp(o, q))) q.keeps = false; }); }
      if (q.keeps) each(q);
    });
  }

  // A piece of the road, or of one layer (in that layer's own lengths): what stands on the others isn't even worked out.
  // Made in one go, or in steps of a fraction of a millisecond: the same piece either way, since every spot is asked for by itself.
  function maker(i, j, layer, slices = false) {
    const x0 = i * S, y0 = side ? -Infinity : j * S, x1 = x0 + S, y1 = side ? Infinity : y0 + S, props = [], parts = [], more = [];
    const B = layer ? layers.get(layer)?.box ?? [0, 0, -1, -1] : box, inside = x1 > B[0] && x0 <= B[2] && (side || (y1 > B[1] && y0 <= B[3]));
    for (const t of bins.get((layer ? layer + "|" : "") + i + ":" + j) ?? []) props.push(t);
    const fill = (R, a0, b0, a1, b1) => near(R, a0, b0, a1, b1, (q) => { if (R.zone) { const z = R.zone, high = q.up > 0; more.push({ r: R.every / 4, ...z, id: q.id, at: high ? [q.x, q.y, q.up] : [q.x, q.y], from: R.id }); } else if (!byId.has(q.id)) { if (!q.layer) q.ground = world.height(q.x, q.y); props.push(q); } });
    const todo = []; if (inside || growing()) for (const R of rules) if (R.layer === layer) {
      const n = !slices || R.zone || R.beside?.kind ? 1 : R.beside?.line && !side ? 4 : Math.max(1, Math.min(16, Math.ceil(S / (R.every * (side ? 8 : 2))))), cut = (k, a) => (k === n ? a + S : a + S * k / n);
      for (let v = 0; v < (side ? 1 : n); v++) for (let u = 0; u < n; u++) todo.push(() => fill(R, cut(u, x0), side ? 0 : cut(v, y0), cut(u + 1, x0), side ? 1 : cut(v + 1, y0)));
    }
    if (!side && !layer) todo.push(() => { const seen = new Set(); streets(x0, y0, x1, y1, (p) => { if (!seen.has(p)) { seen.add(p); const r = p.line.half + reachOf(p.line); if (Math.max(p.ax, p.bx) + r >= x0 && Math.min(p.ax, p.bx) - r < x1 && Math.max(p.ay, p.by) + r >= y0 && Math.min(p.ay, p.by) - r < y1) parts.push(p); } }); });
    let at = 0; return {
      i, j, stamp,
      /** One step on: the piece once it is done, else null. */
      step() {
        if (at < todo.length) { todo[at++](); if (at < todo.length) return null; }
        props.sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : 1));
        return { key: side ? String(i) : `${i}:${j}`, i, j, x0, y0: side ? 0 : y0, x1, y1: side ? 0 : y1, props, parts, zones: more, grown: !inside, layer, stamp };
      },
    };
  }
  function make(i, j, layer) { const m = maker(i, j, layer); for (;;) { const p = m.step(); if (p) return p; } }
  const fresh = () => { if (endless && was !== growing()) { was = growing(); links = null; grownKept.clear(); grownAt.clear(); forget(); pieces.clear(); stamp++; } };

  const SPOT = { d: 0, x: 0, y: 0, along: 0, line: null, ux: 1, uy: 0, left: true, past: 0 }, out_ = [];
  const world = {
    get map() { return map; }, get form() { return side ? "side" : "land"; }, get seed() { return seed; }, get size() { return box; }, get high() { return num(map.high) ? map.high : Infinity; }, get piece() { return S; },
    /** How far the biggest thing reaches from its middle, with what it keeps free: how far beyond a box to look for what comes into it. */
    get widest() { return rules.reduce((m, R) => Math.max(m, R.radius * 1.5), widest); },
    get stamp() { fresh(); return stamp; }, facts: true_, met, shape,
    /** What is wrong with the map, in plain sentences. */
    get problems() { return (problems ??= [...checkMap(map, { kinds: registry, locked: extra }), ...small]); },
    get growing() { return growing(); },
    /** How high the ground is. One answer for the rules, the picture and the shadows. */
    height(x, y = 0) {
      let h = 0, away = Infinity;
      if (heights.length) { let sum = 0, all = 0; for (let i = 0; i < heights.length; i++) { const r = heights[i], d = r.covers.out(x, y); if (d <= 0) { h = r.ground.at(x, y); away = 0; all = 0; break; } const w = 1 / (d * d); sum += w * r.ground.at(x, y); all += w; away = Math.min(away, d / r.soft); } if (all) h = sum / all; }
      if (away > 0) { const t = ease(away); if (t > 0) h += t * ground.at(x, y); for (let i = 0; i < levels.length; i++) { const a = levels[i], w = t * edgeOf(a, x, y); if (w > 0) h += (a.level - h) * w; } }
      for (let i = 0; i < realLevels.length; i++) { const a = realLevels[i], w = edgeOf(a, x, y); if (w > 0) h += (a.level - h) * w; }
      return h;
    },
    /** What lies under the water: the ground, and in an area with `deep` that much lower, more so the farther from its shore (`shore`: over how much of the way). Things stand on `height`, so on the sea and not on its floor. */
    floor(x, y = 0) { let h = world.height(x, y); for (let i = areas.length - 1; i >= 0; i--) { const a = areas[i], n = a.data.deep > 0 ? a.shape.deep(x, y) : -1; if (n > 0) { h -= a.data.deep * ease(n / (a.data.shore > 0 ? a.data.shore : a.data.deep * 2)); break; } } return h; },
    /** How steep it is: [along x, along y], units up for each unit on. (`out`: a list to write into.) */
    slope(x, y = 0, out = [0, 0]) { const e = S / 64; out[0] = (world.height(x + e, y) - world.height(x - e, y)) / (2 * e); out[1] = side ? 0 : (world.height(x, y + e) - world.height(x, y - e)) / (2 * e); return out; },
    /** The area a spot lies in, as the map has it (with whatever else was written on it), the street, or the ground itself. */
    on(x, y = 0) { const q = side ? onSide(x, y) : lying(x, y); if (q) return q; if (!side) { const r = world.road(x, y, 0); if (r) return r.line; } return map.ground ?? {}; },
    /** What the ground is there: an area's `stuff`, a street's `stuff` or kind, or the ground's own. */
    stuff(x, y = 0) { const q = world.on(x, y); return q.stuff ?? (q.parts ? q.kind : map.ground?.stuff) ?? ""; },
    /**
     * The nearest street, river or fence whose edge is no farther than `reach`: { line, d: from its middle, x, y, along, ux, uy, left, past }, or null. The same object each time.
     * left: whether you are on its left as it goes. past: how far beyond its kerb and its verge, below 0 in between. kind: only that one; a path that a rule laid to
     * somebody's house is found only so, or when you stand on it. level: 0 on the ground, or a line's own, for a deck over another street.
     */
    road(x, y = 0, reach = S, kind = null, level = 0) {
      let best = Infinity, part = null, path = null;
      streets(x - reach, y - reach, x + reach, y + reach, (p) => { const l = p.line; if ((kind ? l.kind !== kind : l.path && reach > 0) || (l.level || 0) !== level) return; const d = Math.sqrt(toPart(p, x, y)) - l.half; if (d > reach) return; if (l.path && !kind) path = p; else if (d < best) { best = d; part = p; } });
      if (!part && path) { part = path; best = Math.sqrt(toPart(path, x, y)) - path.line.half; }
      if (!part) return null; const t = clamp((x - part.ax) * part.ux + (y - part.ay) * part.uy, 0, part.l); SPOT.line = part.line; SPOT.d = best + part.line.half; SPOT.x = part.ax + part.ux * t; SPOT.y = part.ay + part.uy * t; SPOT.along = part.s + t; SPOT.ux = part.ux; SPOT.uy = part.uy; SPOT.left = isLeft(part, x, y); SPOT.past = best - vergeOf(part.line, SPOT.left); return SPOT;
    },
    /**
     * How high one stands there, decks and bridges too: lines with a `level` and an `up`. from: how high they are now, as `height` counts. A deck above that is over
     * their head, so somebody under a bridge stays under it. Left out: the topmost.
     */
    stand(x, y = 0, from = Infinity) {
      const h = world.height(x, y); let top = h;
      for (const l of raised) for (const p of l.parts) { if (x < Math.min(p.ax, p.bx) - l.half || x > Math.max(p.ax, p.bx) + l.half || y < Math.min(p.ay, p.by) - l.half || y > Math.max(p.ay, p.by) + l.half || toPart(p, x, y) > l.half * l.half) continue; const t = clamp((x - p.ax) * p.ux + (y - p.ay) * p.uy, 0, p.l) / p.l, u = h + p.u0 + (p.u1 - p.u0) * t; if (u <= from && u > top) top = u; }
      return top;
    },
    /** A line by its id, those that grew too, once they have been seen. */
    line: (id) => lines.all.get(id) ?? grownKept.get(id) ?? links?.find((l) => l.id === id) ?? null,
    lines: () => [...lines.all.values()],
    /** Every area as it was written, and `by` and `from` with it: what was placed by hand first, real data after it. Where two lie over each other the later one shows, as in `on`. */
    areas: () => areas.map((a) => ({ ...a.data, by: a.by, ...(a.from ? { from: a.from } : {}) })),
    zones: () => zones,
    /** The layers, each as it was written, and `box`: what of it can be seen, in its own lengths. */
    layers: () => [...layers.values()],
    /** How a kind is: its size, and what the game gave it. `missing`: nobody knows it. */
    kind: (k) => size(k),
    /** Another look, or size, for a kind: a drawing, a model, an STL somebody brought. What the map says of its size stays. */
    use(k, def) { registry[k] = def; build(); return world; },
    /** Piece (i, j): { props, parts (of streets), zones (that rules laid), x0, y0, x1, y1 }. Always the same for the same map. layer: a piece of that one, in its own lengths. */
    at(i, j = 0, layer = null) { fresh(); const k = (layer ? layer + "|" : "") + i + ":" + j; let p = pieces.get(k); if (!p) { if (pieces.size > 2000) pieces.clear(); pieces.set(k, (p = make(i, j, layer))); } return p; },
    /** The parts of streets that come into piece (i, j), without making it: for the ground far off. */
    parts(i, j = 0) { fresh(); const p = pieces.get(i + ":" + j); if (p) return p.parts; const out = []; if (!side) streets(i * S, j * S, (i + 1) * S, (j + 1) * S, (q) => { if (!out.includes(q)) out.push(q); }); return out; },
    /** Which piece a spot lies in: [i, j]. */
    where: (x, y = 0) => [Math.floor(x / S), side ? 0 : Math.floor(y / S)],
    /** Everything whose middle lies between two places along x, in order (from the side), or in a box. Without `out` the same list each time. layer: what stands on that one, x0 and x1 in its own lengths (what the picture shows of it: the left edge's x times its depth, and a screen's width on). */
    between(x0, x1, { y0 = -Infinity, y1 = Infinity, layer = null, out = out_ } = {}) {
      out.length = 0; const B = layer ? layers.get(layer)?.box ?? box : box, a = Math.floor(x0 / S), b = Math.floor(x1 / S), c = side ? 0 : Math.floor(Math.max(y0, growing() ? y0 : B[1]) / S), d = side ? 0 : Math.floor(Math.min(y1, growing() ? y1 : B[3]) / S);
      if (!num(c) || !num(d)) throw new TypeError("between: endless ground needs y0 and y1 too");
      for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const t of world.at(i, j, layer).props) if (t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1) out.push(t);
      return out;
    },
    /** Everything that somebody placed or real data has, wherever it stands, as it stands in the world: real data first. */
    placed: () => fixed,
    /** A thing by its id: what was placed, or real. (What a rule put down is found in its piece.) */
    thing: (id) => byId.get(id) ?? null,
    /** Whether a spot is part of the world just now: in the map's size, or anywhere once endless ground grows. */
    inside: (x, y = 0) => growing() || (x >= box[0] && x <= box[2] && (side || (y >= box[1] && y <= box[3]))),
    /** Real data that turned up, or a newer version of it; null takes it away. It takes the place of what rules had put there. */
    lock(id, data) { if (data) extra[id] = data; else { delete extra[id]; } build(); return world; },
    /** The map, changed: everything is worked out anew when it is asked for. */
    change(next) { if (!real(next)) throw new TypeError("change: a map has to be an object"); map = next; build(); return world; },
    /**
     * Keeps the pieces round somebody: `move(x, y)` says which came and which went since the last time. reach: how far they
     * see. most: how many pieces it may make in one go, the nearest first, so that no picture waits for the ground.
     * layer: the pieces of that one instead. `move` is still told where somebody is on the road; the layer's own place follows from its depth.
     * ms in `move`: no longer than about that in one go. A piece that isn't done by then goes on at the next `move`, and comes when it is whole. now: the clock for it, in ms.
     */
    walker({ reach = S * 2, keep = reach + S / 2, most = Infinity, layer = null, now = () => performance.now() } = {}) {
      const here = new Map(), came = [], went = [], news = { came, went, left: 0 }, want = []; let seen = stamp, busy = null;
      return {
        pieces: here,
        move(x, y = 0, ms = 0) {
          const began = ms > 0 ? now() : 0;
          const L = layer ? layers.get(layer) : null, B = L ? L.box : box; if (L) { x *= L.depth; y *= L.depth; }
          fresh(); came.length = 0; went.length = 0; want.length = 0;
          const far = (p) => long(Math.max(0, p.x0 - x, x - p.x0 - S), side ? 0 : Math.max(0, p.y0 - y, y - p.y0 - S));
          for (const [k, p] of here) if (seen !== stamp || far(p) > keep) { went.push(p); here.delete(k); } seen = stamp;
          for (let i = Math.floor((x - reach) / S); i <= Math.floor((x + reach) / S); i++) for (let j = side ? 0 : Math.floor((y - reach) / S); j <= (side ? 0 : Math.floor((y + reach) / S)); j++) {
            const k = side ? String(i) : `${i}:${j}`; if (here.has(k)) continue; const p = { i, j, x0: i * S, y0: j * S, d: 0 }; p.d = far(p); if (p.d > reach) continue;
            if (growing() || (p.x0 + S > B[0] && p.x0 <= B[2] && (side || (p.y0 + S > B[1] && p.y0 <= B[3])))) want.push(p);
          }
          if (want.length > 1) want.sort((a, b) => a.d - b.d || a.i - b.i || a.j - b.j);
          for (let n = 0; n < want.length && n < most; n++) {
            const { i, j } = want[n], k = (layer ? layer + "|" : "") + i + ":" + j; let p = ms > 0 ? pieces.get(k) : world.at(i, j, layer);
            if (!p) { if (!busy || busy.i !== i || busy.j !== j || busy.stamp !== stamp) busy = maker(i, j, layer, true); do p = busy.step(); while (!p && now() - began < ms); if (!p) break; busy = null; if (pieces.size > 2000) pieces.clear(); pieces.set(k, p); }
            here.set(p.key, p); came.push(p); if (ms > 0 && now() - began >= ms) break;
          }
          news.left = Math.max(0, want.length - came.length); return news;
        },
      };
    },
  };
  const edgeOf = (a, x, y) => { const d = a.shape.out(x, y); return d <= 0 ? 1 : a.soft ? 1 - ease(d / a.soft) : 0; };
  build();
  return world;
}
