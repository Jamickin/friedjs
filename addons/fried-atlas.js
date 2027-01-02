// fried-atlas.js -- optional addon: any map, drawn in characters, in as many ways as there are looks.
//
// The map is the land and this is a painter who stands before it: it reads the
// map and never changes it, and five of them can paint the same land at once.
// What a street or a lake turns into is a LOOK (fried-atlas-looks.js has six,
// and a game can bring its own); where one stands and how close is a VIEW.
// A corner minimap is fried-minimap.js, a map tilted on a table
// fried-atlas-tilt.js. Each is a file of its own: a game takes what it needs.
//
//   import { createAtlas, createMapView } from "./fried-atlas.js";
//   import { plain } from "./fried-atlas-looks.js";
//   const atlas = createAtlas(map, { look: plain() });
//   const view = createMapView({ box: atlas.box, cols: grid.cols, rows: grid.rows });
//   atlas.draw(grid, view, { marks: [{ x: 40, y: 12, ch: "@", fg: 0xffffff }] });
//   view.pan(3, 0);  view.zoom(2);                     // then draw again
//
// The ground is painted in tiles of 32 by 16 characters, each once, and kept:
// a map that is panned costs the tiles that came in, one that stands still a
// copy. Imports nothing, runs in Node.
//
// x runs east and y north, in any unit; a turn is in degrees, 0 looks along x
// and it goes round to the left, as in fried's maps. A map whose `form` is
// "side" is seen from the side: x across and `up` upwards.

const TW = 32, TH = 16, RAD = Math.PI / 180;
const num = (v) => typeof v === "number" && Number.isFinite(v), list = (v) => (Array.isArray(v) ? v : []), nums = (l, n) => Array.isArray(l) && l.length >= n && l.every(num);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const said = new Set(), warnOnce = (text) => { if (!said.has(text)) { said.add(text); console.warn("fried-atlas: " + text); } };

// -- what things are ---------------------------------------------------------------
/**
 * What a look knows: every kind of ground, line and thing is one of these, by its number. What comes later is drawn over
 * what comes before. `as` says which of them a name of the game's is: `{ "jacaranda-row": "trees" }`.
 */
export const SORTS = { void: 0, sky: 1, land: 2, grass: 3, sand: 4, field: 5, rock: 6, trees: 7, water: 8, floor: 9, path: 10, rail: 11, road: 12, main: 13, wall: 14, building: 15, thing: 16 };
export const SORT_NAMES = Object.keys(SORTS);
// Names that maps use already.
const KNOWN = {
  land: "ground earth dirt soil mud clay stuff", grass: "green park meadow lawn pitch golf garden", sand: "beach desert dune", field: "farm crop crops plough", rock: "stone cliff mountain scree",
  trees: "tree forest wood woods bush bushes", water: "river lake sea stream pond canal dam ocean", floor: "room plaza square paving pavement deck", path: "footpath track trail steps", rail: "railway train tram",
  road: "street tar asphalt lane drive driveway residential zebra service link secondary tertiary", main: "highway motorway primary avenue boulevard", wall: "fence hedge gate barrier", building: "house roof hut church shop block mill tower school station",
};
const TABLE = new Map(SORT_NAMES.map((n) => [n, SORTS[n]])); for (const [sort, names] of Object.entries(KNOWN)) for (const n of names.split(" ")) TABLE.set(n, SORTS[sort]);

// -- reading a map -----------------------------------------------------------------
/**
 * What the painter asks of a map, made from any of three: fried's map data (plain JSON: `size`, `ground`, `areas`, `lines`,
 * `props`, `locked`), a world made of it (an object with `map`, `between` and `height`), or a game's own, the same parts with `stuff(x, y)` and
 * `height(x, y)` as functions where it likes. Rules, hills and endless ground need the world: data alone has only what is written in it.
 * @param {any} map
 * @param {{ as?: Record<string, string | null>, kinds?: Record<string, any> }} [options]
 */
export function mapSource(map, { as = {}, kinds = {} } = {}) {
  if (!map || typeof map !== "object") throw new TypeError("createAtlas(map): a map is an object (fried's map data, a world, or your own parts), and got " + (map === null ? "null" : typeof map) + ".");
  if (map.isMapSource) return map;
  const world = typeof map.between === "function" && map.map ? map : null, data = () => (world ? world.map : map), side = data().form === "side";
  const own = new Map();
  for (const [name, sort] of Object.entries(as)) { if (sort !== null && !(sort in SORTS)) throw new RangeError(`createAtlas({ as: { ${name}: ${JSON.stringify(sort)} } }): there is no such sort. There are: ${SORT_NAMES.join(", ")}.`); own.set(name, sort === null ? -1 : SORTS[sort]); }
  const sortOf = (name, other) => own.get(name) ?? TABLE.get(name) ?? (name === undefined ? other : (warnOnce(`nothing says what "${name}" is, so it is drawn as ${SORT_NAMES[other]}. Say it: createAtlas(map, { as: { "${name}": "${SORT_NAMES[other]}" } }).`), other));
  const sizeOf = (k) => { const q = world ? world.kind(k) : { ...kinds[k], ...data().kinds?.[k] }, w = num(q.w) ? q.w : 1; return { w, d: num(q.d) ? q.d : w, h: num(q.h) ? q.h : w }; };
  let stamp = NaN, range = null, areas = [], lines = [], things = [], box = [0, 0, 0, 0], base = {}, height = null, ruled = 0;
  // A game's own functions are only asked about spots on the map, never its very last edge: they may well look in a list by it.
  const within = (v, k) => { const lo = box[k], hi = box[k + 2]; return !(hi > lo) || (v >= lo && v < hi) ? v : v < lo ? lo : hi - (hi - lo) * 1e-9; };

  function read() {
    const m = data(), parts = [...Object.values(m.locked ?? {}).filter((d) => d && typeof d === "object"), m], all = (k) => parts.flatMap((d) => list(d[k]));
    base = m.ground ?? {}; range = null;
    areas = (world && typeof world.areas === "function" ? world.areas() : [...list(m.areas), ...parts.slice(0, -1).flatMap((d) => list(d.areas))]).filter((a) => a && typeof a === "object").map((a) => ({ what: a, sort: sortOf(a.stuff ?? a.kind, SORTS.land), name: a.name, color: a.color, shape: a }));
    lines = (world ? world.lines() : all("lines")).map(lineOf).filter(Boolean).sort((a, b) => a.sort - b.sort);
    // (A world's own list of things has those its rules put down; it is asked tile by tile.)
    things = world ? [] : all("props").filter((p) => p && (num(p.x) || (drawn(p) && !side)) && !p.layer).map(thingOf).filter(Boolean);
    ruled = 0; if (world) for (const r of list(m.rules)) for (const k of [].concat(r?.kind ?? [])) { const q = sizeOf(Array.isArray(k) ? k[0] : k); ruled = Math.max(ruled, (q.w > q.d ? q.w : q.d) * (Math.max(...[].concat(r.size ?? 1)))); }
    height = world ? (side ? (x) => world.height(x) : (x, y) => world.height(x, y)) : typeof map.height === "function" ? (side ? (x) => map.height(within(x, 0), 0) : (x, y) => map.height(within(x, 0), within(y, 1))) : plainHeight([...parts].reverse().map((d) => d.ground));
    const size = world ? world.size : m.size;
    if (nums(size, side ? 2 : 4)) box = side ? [Math.min(size[0], world ? size[2] : size[1]), 0, Math.max(size[0], world ? size[2] : size[1]), 0] : [Math.min(size[0], size[2]), Math.min(size[1], size[3]), Math.max(size[0], size[2]), Math.max(size[1], size[3])];
    else { box = [Infinity, Infinity, -Infinity, -Infinity]; const take = (x, y = 0) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }; for (const l of lines) for (const p of l.points) take(p[0], p[1]); for (const t of things) take(t.x, t.y); for (const a of areas) { const b = shapeBox(a.shape, side, lineAt); if (b && b.every(num)) { take(b[0], b[1]); take(b[2], b[3]); } } if (!(box[0] <= box[2])) box = [0, 0, 0, 0]; }
    if (side) { let lo = Infinity, hi = -Infinity; const n = 64; for (let i = 0; i <= n; i++) { const x = box[0] + (box[2] - box[0]) * i / n, h = height ? height(x, 0) : 0, f = world ? world.floor(x) : h; lo = Math.min(lo, h, f); hi = Math.max(hi, h); } for (const t of things) hi = Math.max(hi, (height ? height(t.x, 0) : 0) + t.up + t.h); const high = num(m.high) ? m.high : Math.max(hi - lo, (box[2] - box[0]) / 8) * 1.25; box = [box[0], lo - Math.max(1e-6, high * 0.12), box[2], lo + high]; }
  }
  const lineOf = (l) => { const points = list(l?.points).filter((p) => nums(p, side ? 1 : 2)).map((p) => [p[0], p[1] ?? 0]), sort = sortOf(l?.stuff ?? l?.kind, SORTS.road); return points.length < 2 || sort < 0 ? null : { what: l, id: l.id, sort, name: l.name, color: l.color, points, half: l.wide > 0 ? l.wide / 2 : 0, box: [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))] }; };
  const thingOf = (p) => {
    const sort = sortOf(p.kind, SORTS.thing); if (sort < 0) return null; const q = world ? p : sizeOf(p.kind), s = world ? 1 : num(p.size) ? p.size : 1, t = { what: p, sort, name: p.name, color: p.color, x: p.x, y: p.y ?? 0, up: p.up ?? 0, turn: p.turn ?? 0, w: q.w * s, d: q.d * s, h: q.h * s, poly: null }; if (!drawn(p) || side) return t;
    // (A building with an outline of its own: a world has put it where it stands, plain data is put there here.)
    if (world) t.poly = p.poly; else { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of p.poly) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; if (!num(p.x)) { t.x = cx; t.y = cy; } t.w = (b[2] - b[0]) * s; t.d = (b[3] - b[1]) * s; t.turn = 0; t.poly = p.poly.map(([x, y]) => [t.x + (x - cx) * s, t.y + (y - cy) * s]); } return t;
  };
  const drawn = (p) => list(p?.poly).length > 2 && p.poly.every((q) => nums(q, 2));
  const lineAt = (id) => lines.find((l) => l.id === id) ?? null;
  const grown = new Map();
  const fresh = () => { const s = world ? world.stamp : num(map.stamp) ? map.stamp : 0; if (s !== stamp) { stamp = s; grown.clear(); read(); } return stamp; };
  const S = {
    isMapSource: true, side, map, line: lineAt,
    /** Goes up when the map has changed: what was painted from it is then painted again. */
    get stamp() { return fresh(); },
    get box() { fresh(); return box; }, get height() { fresh(); return height; }, get areas() { fresh(); return areas; }, get lines() { fresh(); return lines; },
    /** The lowest and the highest ground there is, near enough for a row of colours. */
    get range() { fresh(); if (!range) { let lo = Infinity, hi = -Infinity; if (height) for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) { const h = height(box[0] + (box[2] - box[0]) * i / 40, box[1] + (box[3] - box[1]) * j / 40); if (h < lo) lo = h; if (h > hi) hi = h; } range = lo <= hi ? [lo, hi] : [0, 0]; } return range; },
    get endless() { return !!world && world.growing; },
    base: () => sortOf(base.stuff, SORTS.land), stuff: !world && typeof map.stuff === "function" ? (x, y) => sortOf(map.stuff(within(x, 0), within(y, 1)), SORTS.land) : null,
    floor: world && side ? (x) => world.floor(x) : null,
    /** Each line that may come into a box. */
    linesIn(x0, y0, x1, y1, each) {
      for (const l of lines) if (l.box[2] + l.half >= x0 && l.box[0] - l.half <= x1 && l.box[3] + l.half >= y0 && l.box[1] - l.half <= y1) each(l);
      const p = world ? world.piece : 1; if (side || !S.endless || tooFar(x0, y0, x1, y1)) return; const seen = new Set();
      for (let i = Math.floor(x0 / p); i <= Math.floor(x1 / p); i++) for (let j = Math.floor(y0 / p); j <= Math.floor(y1 / p); j++) for (const q of world.at(i, j).parts) if (q.line.by === "rule" && !seen.has(q.line)) { seen.add(q.line); let l = grown.get(q.line); if (!l) grown.set(q.line, (l = lineOf(q.line))); if (l) each(l); }
    },
    /** Each thing at least `least` big whose middle lies in a box. */
    thingsIn(x0, y0, x1, y1, least, each) {
      if (!world) { for (const t of things) if (t.x >= x0 && t.x <= x1 && (side || (t.y >= y0 && t.y <= y1)) && (t.w >= least || t.d >= least)) each(t); return; }
      const take = (p) => { const t = thingOf(p); if (t && (t.w >= least || t.d >= least)) each(t); };
      // (Seen from so far off that nothing a rule put down would show, a whole town need not be filled in for it.)
      if (ruled < least || (S.endless && tooFar(x0, y0, x1, y1))) { for (const p of fixed()) if (p.x >= x0 && p.x <= x1 && (side || (p.y >= y0 && p.y <= y1))) take(p); return; }
      for (const p of side ? world.between(x0, x1, { out: [] }) : world.between(x0, x1, { y0, y1, out: [] })) take(p);
    },
    /** What was placed and is so large that it reaches into a box from more than `more` outside it: a stadium, seen from close by. */
    largeIn(x0, y0, x1, y1, more, each) {
      if (large === null || largeAt !== stamp) { largeAt = stamp; large = (world ? fixed().map(thingOf).filter(Boolean) : things).map((t) => [t, Math.sqrt(t.w * t.w + t.d * t.d) / 2]).sort((a, b) => b[1] - a[1]); }
      for (const [t, r] of large) { if (r <= more) return; if (t.x < x0 - r || t.x > x1 + r || (!side && (t.y < y0 - r || t.y > y1 + r))) continue; if (t.x < x0 - more || t.x > x1 + more || (!side && (t.y < y0 - more || t.y > y1 + more))) each(t); }
    },
  };
  // (Endless ground is made when it is asked for: seen from high up that is all of it, and the page would stand still.)
  const tooFar = (x0, y0, x1, y1) => { const p = world.piece, n = ((x1 - x0) / p + 1) * (side ? 1 : (y1 - y0) / p + 1); if (n > 600) warnOnce("endless ground is seen from so far off that what grows there is left out. Give the view a `most`, or the world larger pieces."); return n > 600; };
  let kept = null, keptAt = NaN, large = null, largeAt = NaN;
  const fixed = () => { if (keptAt !== stamp) { const m = data(); keptAt = stamp; if (typeof world.placed === "function") return (kept = world.placed().filter((p) => !p.layer)); kept = [...Object.values(m.locked ?? {}), m].flatMap((d) => list(d?.props)).map((p) => world.thing(p?.id)).filter((p) => p && !p.layer); } return kept; };
  read(); stamp = world ? world.stamp : num(map.stamp) ? map.stamp : 0;
  return S;
}
// Heights that are written in the map itself: points along x, or a grid of measured ones. Hand before real, as the last of them covers less.
function plainHeight(grounds) {
  for (const g of grounds) {
    if (!g) continue;
    if (nums(g.grid, 5) && Array.isArray(g.h)) {
      const [x0, y0, nx, ny, step] = g.grid, times = g.times ?? 1; let sum = 0; const H = Float64Array.from(g.h, (v) => (g.steps ? (sum += v) : v) * times), more = g.base ?? 0; if (H.length < nx * ny) continue;
      return (x, y) => { const u = clamp((x - x0) / step, 0, nx - 1), v = clamp((y - y0) / step, 0, ny - 1), i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(v)), a = u - i, b = v - j, o = j * nx + i; return more + (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + nx] * (1 - a) + H[o + nx + 1] * a) * b; };
    }
    if (Array.isArray(g.points) && g.points.length) {
      const P = g.points.filter((p) => nums(p, 2)).sort((a, b) => a[0] - b[0]), more = g.base ?? 0;
      return (x) => { let k = 0; while (k < P.length && P[k][0] <= x) k++; if (!k) return more + P[0][1]; if (k === P.length) return more + P[k - 1][1]; const [ax, ah] = P[k - 1], [bx, bh] = P[k]; return more + ah + (bh - ah) * (x - ax) / (bx - ax); };
    }
  }
  return null;
}
// A shape as corners, a round, or a stretch of a line: what fried's maps write on an area.
const corners = (s) => { const [a, b, c, d] = s.box, x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d), P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; if (!s.turn) return P; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, k = Math.cos(s.turn * RAD), q = Math.sin(s.turn * RAD); return P.map(([x, y]) => [mx + (x - mx) * k - (y - my) * q, my + (x - mx) * q + (y - my) * k]); };
function shapeBox(s, side, lineAt) {
  if (nums(s.at, 1)) { const [x, y = 0] = s.at; return side ? [x - s.r, 0, x + s.r, 0] : [x - s.r, y - s.r, x + s.r, y + s.r]; }
  if (side) return nums(s.box, 2) ? [Math.min(s.box[0], s.box[1]), 0, Math.max(s.box[0], s.box[1]), 0] : nums(s.x, 2) ? [s.x[0], 0, s.x[1], 0] : [-Infinity, 0, Infinity, 0];
  const P = nums(s.box, 4) ? corners(s) : Array.isArray(s.poly) ? s.poly : null;
  if (P) return [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))];
  if (typeof s.along === "string") { const l = lineAt(s.along), h = l ? (s.wide ?? l.half * 2) / 2 : 0; return l ? [l.box[0] - h, l.box[1] - h, l.box[2] + h, l.box[3] + h] : null; }
  return [nums(s.x, 2) ? s.x[0] : -Infinity, nums(s.y, 2) ? s.y[0] : -Infinity, nums(s.x, 2) ? s.x[1] : Infinity, nums(s.y, 2) ? s.y[1] : Infinity];
}
const stretch = (points, from = 0, to = Infinity) => { const out = []; let s = 0; for (let i = 1; i < points.length; i++) { const [ax, ay] = points[i - 1], [bx, by] = points[i], l = Math.hypot(bx - ax, by - ay), a = Math.max(0, from - s), b = Math.min(l, to - s); s += l; if (!(l > 0) || b <= a) continue; if (!out.length) out.push([ax + (bx - ax) * a / l, ay + (by - ay) * a / l]); out.push([ax + (bx - ax) * b / l, ay + (by - ay) * b / l]); } return out; };

// -- where one stands ----------------------------------------------------------------
/**
 * What of the map is seen, and how close. box: how far it can be moved (atlas.box; null: no end). unit: how much of the map
 * one character is wide; without it the whole box is in view. least, most: the closest and the furthest it goes. step: how
 * much further one zoom step is. aspect: how many times taller than wide a character is. turn: which way is up, degrees
 * clockwise from north. smooth: 0 moves by whole characters and zooms in steps, as 8-bit games do; above 0 `slide` and
 * `stretch` say what to do with the canvas for what lies between.
 * @param {{ box?: readonly number[] | null, cols: number, rows: number, x?: number, y?: number, unit?: number, least?: number, most?: number, step?: number, aspect?: number, turn?: number, smooth?: number | boolean }} options
 */
export function createMapView({ box = null, cols, rows, x, y, unit, least, most, step = Math.SQRT2, aspect = 2, turn = 0, smooth = 0 }) {
  if (!(cols > 0 && rows > 0)) throw new RangeError(`createMapView({ cols, rows }): how many characters the map is drawn in, and got ${cols} and ${rows}.`);
  if (!(step > 1)) throw new RangeError(`createMapView({ step }): more than 1, and got ${step}.`);
  let facing = 0, real = 1, rx = 1, ry = 0, fx = 0, fy = 1, sizedFor = "", fitted = false;
  const ground = box && box[2] > box[0] && box[3] > box[1] ? box : null, log = Math.log(step);
  const up = (u) => Math.exp(Math.ceil(Math.log(u) / log - 1e-9) * log), near = (u) => Math.exp(Math.round(Math.log(u) / log) * log);
  const V = {
    box: ground, cols, rows, aspect, step, smooth: +smooth || 0, x: x ?? (ground ? (ground[0] + ground[2]) / 2 : 0), y: y ?? (ground ? (ground[1] + ground[3]) / 2 : 0),
    least: 0, most: Infinity,
    /** How much of the map a character is wide now: one of the steps. */
    unit: 1,
    /** For a canvas when `smooth` is on: how much larger to show the picture, and by how many characters to move it. */
    stretch: 1, slide: [0, 0],
    get turn() { return facing; }, set turn(t) { face(t); },
    size, fit, pan, zoom, zoomTo, look, to, at, frame,
  };
  face(turn); size(cols, rows); if (unit > 0) zoomTo(unit); else fit();
  if (x !== undefined || y !== undefined) look(x ?? V.x, y ?? V.y);
  return V;

  function face(t) { facing = ((t % 360) + 360) % 360; const a = facing * RAD; rx = Math.cos(a); ry = -Math.sin(a); fx = Math.sin(a); fy = Math.cos(a); for (const q of [rx, ry, fx, fy]) if (!Number.isFinite(q)) throw new RangeError("view.turn is a number of degrees"); if (!(facing % 90)) { rx = Math.round(rx); ry = Math.round(ry) || 0; fx = Math.round(fx) || 0; fy = Math.round(fy); } }
  /** The unit at which a box is wholly in view. By whole characters a picture begins up to half a one beside its middle: where that would cut an edge off, one character is kept free for it. */
  function whole(b) {
    const w = b[2] - b[0], h = b[3] - b[1], mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, W = Math.abs(w * rx) + Math.abs(h * ry), H = (Math.abs(w * fx) + Math.abs(h * fy)) / V.aspect, u = Math.max(W / V.cols, H / V.rows, 1e-9);
    const cut = (mid, long, n) => { const p = mid / u - n / 2; return Math.abs(p - Math.round(p)) > (n - long / u) / 2 + 1e-6; };
    return V.smooth > 0 || !(cut(mx * rx + my * ry, W, V.cols) || cut(-(mx * fx + my * fy) / V.aspect, H, V.rows)) ? u : Math.max(W / Math.max(1, V.cols - 1), H / Math.max(1, V.rows - 1));
  }
  /** So many characters there are to draw in now (a phone was turned). Keeps the middle, and a map that was fitted stays so. */
  function size(c, r) {
    if (!(c > 0 && r > 0)) return V; V.cols = c; V.rows = r; const said = c + ":" + r; if (said === sizedFor) return V; sizedFor = said;
    const far = ground ? whole(ground) : Infinity; V.most = most ?? far; V.least = Math.min(least ?? (ground ? far / 64 : 1e-6), V.most); if (fitted) fit(); else zoomTo(real); return V;
  }
  /** All of a box in view: the map's own, or another (a street, where two people are). */
  function fit(b = ground) {
    if (!b) return V; const middle = () => { V.x = (b[0] + b[2]) / 2; V.y = (b[1] + b[3]) / 2; }, u = whole(b); middle(); zoomTo(V.smooth > 0 || u >= V.most ? u : up(u));
    for (let n = 0; n < 60 && !(V.smooth > 0) && V.unit < V.most && !seen(b); n++) { middle(); zoomTo(up(V.unit * (1 + 1e-6))); }
    fitted = b === ground; return V;
  }
  function seen(b) { for (let k = 0; k < 4; k++) { const [cx, cy] = to(b[k & 1 ? 2 : 0], b[k & 2 ? 3 : 1]); if (cx < -1e-6 || cy < -1e-6 || cx > V.cols + 1e-6 || cy > V.rows + 1e-6) return false; } return true; }
  function zoomTo(u) {
    if (!(u > 0)) return V; real = clamp(u, V.least, V.most); fitted = false;
    // Smooth, the picture is the next coarser step shown larger, so that it always fills its place; else the nearest step. `most` is the last of them, in place of one that lies close to it.
    const step_ = near(real); V.unit = V.smooth > 0 ? up(real) : step_ * Math.sqrt(step) > V.most ? V.most : Math.max(step_, V.least); V.stretch = V.smooth > 0 ? V.unit / real : 1; keep(); return V;
  }
  /** `by` times closer (2: twice as large; below 1 further off), with one spot of the picture staying where it is: two fingers, a wheel, a button. */
  function zoom(by, cx = V.cols / 2, cy = V.rows / 2) { if (!(by > 0)) return V; const [wx, wy] = at(cx, cy), was = V.unit, old = V.stretch; zoomTo(real / by); if (was === V.unit && old === V.stretch) return V; const [nx, ny] = at(cx, cy); V.x += wx - nx; V.y += wy - ny; keep(); return V; }
  /** The picture is pulled by so many characters, right and down being more: what a finger does. */
  function pan(dx, dy) { const p = -dx * V.unit, q = dy * V.unit * V.aspect; V.x += p * rx + q * fx; V.y += p * ry + q * fy; keep(); return V; }
  function look(nx, ny) { if (num(nx) && num(ny)) { V.x = nx; V.y = ny; keep(); } return V; }
  // The map fills the picture as long as it is larger than it; a smaller one stands in the middle.
  function keep() {
    if (!ground) return; const u = V.unit / V.stretch, a = V.cols / 2 * u, b = V.rows / 2 * u * V.aspect, w = Math.abs(a * rx) + Math.abs(b * fx), h = Math.abs(a * ry) + Math.abs(b * fy);
    V.x = w * 2 >= ground[2] - ground[0] ? (ground[0] + ground[2]) / 2 : clamp(V.x, ground[0] + w, ground[2] - w); V.y = h * 2 >= ground[3] - ground[1] ? (ground[1] + ground[3]) / 2 : clamp(V.y, ground[1] + h, ground[3] - h);
  }
  /** The first character of the picture, counted over the whole map: what the tiles are found by. */
  function frame(out = { i: 0, j: 0, unit: 1, rx: 1, ry: 0, fx: 0, fy: 1 }) {
    const p = (V.x * rx + V.y * ry) / V.unit - V.cols / 2, q = -(V.x * fx + V.y * fy) / (V.unit * V.aspect) - V.rows / 2; out.i = V.smooth > 0 ? Math.floor(p) : Math.round(p); out.j = V.smooth > 0 ? Math.floor(q) : Math.round(q);
    V.slide[0] = V.smooth > 0 ? out.i - p : 0; V.slide[1] = V.smooth > 0 ? out.j - q : 0; out.unit = V.unit; out.rx = rx; out.ry = ry; out.fx = fx; out.fy = fy; return out;
  }
  /** Where a spot of the map is in the picture, in characters. */
  function to(wx, wy, out = [0, 0]) { const f = frame(F); out[0] = (wx * rx + wy * ry) / V.unit - f.i; out[1] = -(wx * fx + wy * fy) / (V.unit * V.aspect) - f.j; return out; }
  /** Which spot of the map lies under a place in the picture: what was tapped. */
  function at(cx, cy, out = [0, 0]) { const f = frame(F), p = (cx + f.i) * V.unit, q = -(cy + f.j) * V.unit * V.aspect; out[0] = p * rx + q * fx; out[1] = p * ry + q * fy; return out; }
}
const F = { i: 0, j: 0, unit: 1, rx: 1, ry: 0, fx: 0, fy: 1 };

// -- the painter ------------------------------------------------------------------------
/** Arrows by which way they point, from up round to the right: what a mark with a `turn` is drawn as. */
export const ARROWS = "↑↗→↘↓↙←↖";
/** The arrow for somebody who looks `turn` degrees (0 along x, round to the left) on a map whose up is `up` degrees clockwise from north. */
export const arrowFor = (turn, up = 0) => ARROWS[(((Math.round((90 - turn - up) / 45) % 8) + 8) % 8)];

/**
 * look: how it is drawn (fried-atlas-looks.js). as: what the game's own names are, `{ tar: "road", crumb: null }`; null leaves it
 * out. kinds: how big each kind of thing is, where the map doesn't say. colors: a colour of their own for some names. backing:
 * the setting of fried-backing, or true or false: colours behind the characters or not (left out: as the look is meant).
 * most: how many tiles one draw may paint, for a slow phone: the rest come with the next ones. keep: how many are kept.
 * @param {any} map
 * @param {{ look: any, as?: Record<string, string | null>, kinds?: Record<string, any>, colors?: Record<string, number>, backing?: any, most?: number, keep?: number, aspect?: number }} options
 */
export function createAtlas(map, { look, as, kinds, colors = {}, backing, most = Infinity, keep = 500, aspect = 2 } = /** @type {any} */ ({})) {
  if (!look || typeof look.cell !== "function") throw new TypeError("createAtlas(map, { look }): a look says what a map is drawn in. fried-atlas-looks.js has some: createAtlas(map, { look: plain() }).");
  const source = mapSource(map, { as, kinds });
  let tiles = new Map(), seen = NaN, was = null, ids = new Map(), names = null, namesAt = NaN;
  const last = { made: 0, left: 0 }, frame = { i: 0, j: 0, unit: 1, rx: 1, ry: 0, fx: 0, fy: 1 }, where = new Map();
  const spotted = /** @type {any} */ ({ subs: null }), near = { t: null, i: 0, j: 0, unit: 0, rx: 0, ry: 0, aspect: 0, at: null };
  const A = {
    source, look, backing, most, keep, aspect,
    get box() { return source.box; },
    /** Whether it is drawn with colours behind its characters just now. */
    get back() { return check(); },
    /** What the last draw cost: tiles painted, and how many are still to come. */
    last,
    /** Everything is painted anew at the next draw: for a game whose own `stuff` or `height` has changed. */
    fresh() { tiles.clear(); ids.clear(); near.t = null; names = null; return A; },
    draw, cell, named,
  };
  const AT = [0, 0], NONE = [0, 0];
  return A;

  // ---- one tile: first what lies where, then what that looks like
  function check() {
    const on = A.backing === undefined || A.backing === null ? !!A.look.back : typeof A.backing === "object" ? !!A.backing.on : !!A.backing, s = source.stamp;
    if (s !== seen || was?.look !== A.look || was.on !== on) { tiles.clear(); ids.clear(); near.t = null; seen = s; was = { look: A.look, on }; }
    return on;
  }
  function tile(f, I, J, room) {
    // (A number for each unit and turn, so that a tile is found by three whole numbers.)
    const sheet = f.unit + ":" + f.rx + ":" + f.ry + ":" + (f.aspect ?? A.aspect); let id = ids.get(sheet); if (id === undefined) ids.set(sheet, (id = ids.size));
    const key = id + ":" + I + ":" + J; let t = tiles.get(key);
    if (t) { tiles.delete(key); tiles.set(key, t); return t; }
    if (!room) return null;
    t = paint(f, I, J, was.on); tiles.set(key, t); last.made++;
    if (tiles.size > A.keep) for (const k of tiles.keys()) { tiles.delete(k); if (tiles.size <= A.keep) break; }
    return t;
  }
  function paint(f, I, J, on) {
    const L = A.look, [sx, sy] = L.sub ?? [1, 1], u = f.unit, a = f.aspect ?? A.aspect, side = source.side, W = (TW + 2) * sx, H = (TH + 2) * sy, n = W * H, ux = u / sx, uy = u * a / sy;
    const P0 = (I * TW - 1) * u, Q0 = -(J * TH - 1) * u * a, B = buffers(n), { sort, who, dir } = B, all = [null];
    sort.fill(SORTS.void, 0, n); who.fill(0, 0, n); dir.fill(0, 0, n);
    const { rx, ry, fx, fy } = f, pen = { W, H, sort, who, dir, sx, sy, thin: !!L.thin };
    const px = (x, y) => (x * rx + y * ry - P0) / ux, py = (x, y) => (Q0 - x * fx - y * fy) / uy, flat = (P) => P.map(([x, y]) => [px(x, y), py(x, y)]);
    const cs = [[P0, Q0], [P0 + W * ux, Q0], [P0, Q0 - H * uy], [P0 + W * ux, Q0 - H * uy]].map(([p, q]) => [p * rx + q * fx, p * ry + q * fy]), x0 = Math.min(...cs.map((c) => c[0])), x1 = Math.max(...cs.map((c) => c[0])), y0 = Math.min(...cs.map((c) => c[1])), y1 = Math.max(...cs.map((c) => c[1]));
    const box = source.box, base = source.base(), one = (q) => all.push(q) - 1, least = ux * 0.5, on_ = [];
    if (side) {
      const inside = (s, x) => { const b = shapeBox(s, true); return b && x >= b[0] && x <= b[2]; };
      for (let i = 0; i < W; i++) {
        const x = P0 + (i + 0.5) * ux; if (x < box[0] || x > box[2]) { if (!source.endless) continue; }
        const h = source.height ? source.height(x, 0) : 0, deep = source.floor ? source.floor(x) : h; let k = base, w = 0, below = deep;
        for (let q = source.areas.length - 1; q >= 0; q--) if (inside(source.areas[q].shape, x)) { const A_ = source.areas[q]; if (A_.sort >= 0) { k = A_.sort; w = all.indexOf(A_); if (w < 0) w = one(A_); } if (!source.floor && A_.what.deep > 0) below = h - A_.what.deep; break; }
        for (let j = 0; j < H; j++) { const up = Q0 - (j + 0.5) * uy, o = j * W + i; if (up < box[1] && !source.endless) continue; if (up >= h) sort[o] = SORTS.sky; else if (up >= below && k === SORTS.water) { sort[o] = k; who[o] = w; } else { sort[o] = k === SORTS.water ? SORTS.land : h - up < Math.max(uy * 1.01, u * a) ? k : SORTS.land; who[o] = k === SORTS.water ? 0 : w; } }
      }
    } else {
      if (source.endless) sort.fill(base, 0, n); else fillPoly(pen, flat([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]), base, 0);
      if (source.stuff) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i; if (!sort[o]) continue; const p = P0 + (i + 0.5) * ux, q = Q0 - (j + 0.5) * uy, k = source.stuff(p * rx + q * fx, p * ry + q * fy); if (k >= 0) sort[o] = k; }
      for (const q of source.areas) {
        if (q.sort < 0) continue; const s = q.shape, b = shapeBox(s, false, source.line); if (!b || b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue; const w = one(q);
        if (s.at) fillRound(pen, px(s.at[0], s.at[1]), py(s.at[0], s.at[1]), s.r / ux, s.r / uy, q.sort, w);
        else if (typeof s.along === "string") fatLine(pen, flat(stretch(source.line(s.along).points, s.from, s.to)), (s.wide ?? source.line(s.along).half * 2) / 2, ux, uy, q.sort, w, 0);
        else fillPoly(pen, flat(s.box ? corners(s) : s.poly ?? [[clamp(b[0], x0, x1), clamp(b[1], y0, y1)], [clamp(b[2], x0, x1), clamp(b[1], y0, y1)], [clamp(b[2], x0, x1), clamp(b[3], y0, y1)], [clamp(b[0], x0, x1), clamp(b[3], y0, y1)]]), q.sort, w);
      }
      B.under.set(sort.subarray(0, n));
      source.linesIn(x0, y0, x1, y1, (l) => on_.push(l)); on_.sort((a, b) => a.sort - b.sort);
      for (const l of on_) if (!(l.what.level > 0)) fatLine(pen, flat(l.points), l.half, ux, uy, l.sort, one(l), 1);
    }
    const more = Math.max(W * ux, H * uy) * 0.5; // (A thing whose middle lies outside may reach in.)
    const thing = (t) => {
      const w = one(t);
      if (side) { const h = (source.height ? source.height(t.x, 0) : 0) + t.up, b = [px(t.x - t.w / 2, h), py(0, h + t.h), px(t.x + t.w / 2, h), py(0, h)]; if (!fillPoly(pen, [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], t.sort, w)) spot(pen, px(t.x, h), py(0, h + t.h / 2), t.sort, w); return; }
      if (t.poly) { if (!fillPoly(pen, flat(t.poly), t.sort, w)) spot(pen, px(t.x, t.y), py(t.x, t.y), t.sort, w); return; }
      if (t.sort === SORTS.trees) { fillRound(pen, px(t.x, t.y), py(t.x, t.y), t.w / 2 / ux, t.w / 2 / uy, t.sort, w) || spot(pen, px(t.x, t.y), py(t.x, t.y), t.sort, w); return; }
      // (One that stands nearly straight, or is only a few characters wide, is set on whole ones: two houses of a size are then drawn the same.)
      const off = (((t.turn - 90 + Math.atan2(fy, fx) / RAD) % 90) + 135) % 90 - 45; if (Math.abs(off) < 15 || (sx * sy === 1 && t.w < ux * 9 && t.d < ux * 9)) {
        const across = Math.abs(Math.cos(t.turn * RAD) * rx + Math.sin(t.turn * RAD) * ry) > 0.7, a = Math.max(1, Math.round((across ? t.w : t.d) / ux)), b = Math.max(1, Math.round((across ? t.d : t.w) / uy)), i = Math.round(px(t.x, t.y) - a / 2 + 1e-6), j = Math.round(py(t.x, t.y) - b / 2 + 1e-6); fillPoly(pen, [[i, j], [i + a, j], [i + a, j + b], [i, j + b]], t.sort, w); return;
      }
      if (!fillPoly(pen, flat(corners({ box: [t.x - t.w / 2, t.y - t.d / 2, t.x + t.w / 2, t.y + t.d / 2], turn: t.turn })), t.sort, w)) spot(pen, px(t.x, t.y), py(t.x, t.y), t.sort, w);
    };
    source.thingsIn(x0 - more, y0 - more, x1 + more, y1 + more, least, thing); source.largeIn(x0, y0, x1, y1, more, thing);
    for (const l of on_) if (l.what.level > 0) fatLine(pen, flat(l.points), l.half, ux, uy, l.sort, one(l), 1); // (A street on a deck lies over what stands under it.)

    // ---- what lies where, a character at a time
    const C = TW + 2, R = TH + 2, main = B.main, own = B.own, way = B.way;
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { let best = 0, at = 0; for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const o = (y * sy + j) * W + x * sx + i; if (sort[o] > best || (i === 0 && j === 0)) { best = sort[o]; at = o; } } const o = y * C + x; main[o] = best; own[o] = who[at]; way[o] = dir[at]; }
    const high = L.high && !side && source.height ? B.high : null, every = high && L.every ? (typeof L.every === "function" ? L.every(u, ...source.range) : L.every) : 0;
    if (high) for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const p = P0 + (x + 0.5) * u, q = Q0 - (y + 0.5) * u * a; high[y * C + x] = source.height(p * rx + q * fx, p * ry + q * fy); }
    const t = { ch: new Uint32Array(TW * TH), fg: new Uint32Array(TW * TH), bg: new Uint32Array(TW * TH) }, c = spotted; if (c.subs?.length !== sx * sy) c.subs = new Uint8Array(sx * sy);
    c.unit = u; c.back = on; c.side = side; [c.low, c.high] = high ? source.range : NONE;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const o = (y + 1) * C + x + 1, k = main[o], w = own[o], alike = (q) => main[q] === k && (k < SORTS.wall || own[q] === w) ? 1 : 0;
      c.sort = k; c.under = side ? k : B.under[((y + 1) * sy + (sy >> 1)) * W + (x + 1) * sx + (sx >> 1)]; c.x = I * TW + x; c.y = J * TH + y; c.grain = hash(c.x, c.y); c.way = way[o] - 1; c.what = all[w]?.what ?? null; const name = c.what && (c.what.stuff ?? c.what.kind);
      c.color = all[w]?.color ?? (name === undefined ? -1 : colors[name] ?? -1);
      c.same = alike(o - 1) | alike(o + 1) << 1 | alike(o - C) << 2 | alike(o + C) << 3;
      // (Roads of every size belong together: where they meet is a crossing and not an edge.)
      const road = (q) => (main[q] >= SORTS.path && main[q] <= SORTS.main && main[q] !== SORTS.rail ? 1 : 0); c.roads = k >= SORTS.path && k <= SORTS.main ? road(o - 1) | road(o + 1) << 1 | road(o - C) << 2 | road(o + C) << 3 : 0;
      if (sx * sy > 1) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) c.subs[j * sx + i] = sort[((y + 1) * sy + j) * W + (x + 1) * sx + i]; else c.subs[0] = k;
      c.h = high ? high[o] : 0; c.line = 0; c.light = 0.72; 
      if (high) {
        // Light falls from the top left of the picture, however it is turned.
        const e = (high[o + 1] - high[o - 1]) / (2 * u) * (L.lift ?? 4), s = (high[o - C] - high[o + C]) / (2 * u * a) * (L.lift ?? 4); c.light = Math.max(0, (0.72 + e * 0.5 - s * 0.5) / Math.sqrt(1 + e * e + s * s));
        if (every > 0) { const b = Math.floor(high[o] / every), r = Math.floor(high[o + 1] / every) - b, d = Math.floor(high[o + C] / every) - b; c.line = r && d ? (r > 0 === d > 0 ? 3 : 4) : r ? 1 : d ? 2 : 0; }
      }
      c.ch = 32; c.fg = c.bg = L.ground; L.cell(c); const q = y * TW + x; t.ch[q] = typeof c.ch === "string" ? c.ch.codePointAt(0) : c.ch; t.fg[q] = c.fg; t.bg[q] = on ? c.bg : L.ground;
    }
    return t;
  }

  // ---- a picture of it
  /**
   * Draws what the view shows into a grid, `view.cols` by `view.rows` characters from (x, y) on. mask: a number for each of them,
   * 0 is left as it was (a round minimap). marks: who and what stands on the map. trails: ways over it. names: true writes
   * the map's own, and places, { x, y, name }, are a game's; busy: [[x, y, wide, high]], where none goes, as something lies over the map there. time: seconds, for what blinks and runs.
   * @returns {boolean} false while there are tiles to come (see `most`): draw again.
   */
  function draw(grid, view, { x = 0, y = 0, mask = null, marks = null, trails = null, names: write = false, places = null, busy = null, time = 0 } = {}) {
    check(); const f = view.frame(frame), W = view.cols, H = view.rows, L = A.look; if (view.aspect !== A.aspect) { A.aspect = view.aspect; }
    last.made = last.left = 0; const I0 = Math.floor(f.i / TW), I1 = Math.floor((f.i + W - 1) / TW), J0 = Math.floor(f.j / TH), J1 = Math.floor((f.j + H - 1) / TH), todo = [];
    for (let J = J0; J <= J1; J++) for (let I = I0; I <= I1; I++) todo.push([I, J, Math.abs((I + 0.5) * TW - f.i - W / 2) + Math.abs((J + 0.5) * TH - f.j - H / 2) * 2]);
    if (A.most < Infinity) todo.sort((a, b) => a[2] - b[2]);
    for (const [I, J] of todo) {
      const t = tile(f, I, J, last.made < A.most); if (!t) last.left++;
      const cx0 = Math.max(0, I * TW - f.i), cx1 = Math.min(W, (I + 1) * TW - f.i), cy0 = Math.max(0, J * TH - f.j), cy1 = Math.min(H, (J + 1) * TH - f.j);
      for (let cy = cy0; cy < cy1; cy++) {
        const gy = cy + y; if (gy < 0 || gy >= grid.rows) continue; const from = (cy + f.j - J * TH) * TW + f.i - I * TW;
        const a = Math.max(cx0, -x), b = Math.min(cx1, grid.cols - x); if (b <= a) continue; const o = gy * grid.cols + x;
        if (t && !mask) { grid.ch.set(t.ch.subarray(from + a, from + b), o + a); grid.fg.set(t.fg.subarray(from + a, from + b), o + a); grid.bg.set(t.bg.subarray(from + a, from + b), o + a); continue; }
        for (let cx = a; cx < b; cx++) { if (mask && !mask[cy * W + cx]) continue; const q = o + cx, s = from + cx; grid.ch[q] = t ? t.ch[s] : 32; grid.fg[q] = t ? t.fg[s] : L.ground; grid.bg[q] = t ? t.bg[s] : L.ground; }
      }
    }
    const put = (cx, cy, ch, fg, bg) => { cx = Math.floor(cx); cy = Math.floor(cy); if (cx < 0 || cy < 0 || cx >= W || cy >= H || (mask && !mask[cy * W + cx])) return false; grid.set(cx + x, cy + y, ch, fg, bg); return true; };
    if (trails) for (const t of trails) trail(t, view, put, time);
    if (write || places) for (const n of named(view, { own: write, places, marks, mask, busy })) { const fg = L.word ? L.word(n.sort, was.on) : L.ink; for (let i = 0; i < n.cells.length; i++) put(n.cx + i, n.cy, n.cells[i], fg, L.label ?? undefined); }
    if (marks) for (const m of marks) {
      if (!m || m.hidden || (m.blink && Math.floor(time * m.blink * 2) & 1)) continue; const [cx, cy] = view.to(m.x, source.side ? m.up ?? 0 : m.y ?? 0, AT), full = m.fg === undefined && m.bg === undefined && was.on, bg = full ? L.mark ?? L.ink : m.bg ?? L.ground; if (!Number.isFinite(cx + cy)) continue;
      // (A clear character on each side, so that it stands off a busy map.)
      if (m.clear !== false && !m.scale) for (const d of [-1, 1]) put(cx + d, cy, " ", 0, bg); put(cx, cy, m.ch ?? (num(m.turn) ? arrowFor(m.turn, view.turn) : "@"), full ? L.ground : m.fg ?? L.mark ?? L.ink, bg);
    }
    return last.left === 0;
  }
  // A way over the map, every other character of it, with a light that runs along in steps.
  function trail({ points, fg = A.look.mark ?? A.look.ink, light = fg, ch = "•", run = 12, hop = 8 }, view, put, time) {
    const beat = Math.floor(time * hop); let k = 0, lx = NaN, ly = NaN, p = null;
    for (const q of list(points)) {
      const at = view.to(q[0], q[1], [0, 0]);
      if (p) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(at[0] - p[0]), Math.abs(at[1] - p[1]) * 2))); if (n < 20000) for (let i = 0; i <= n; i++) { const cx = Math.floor(p[0] + (at[0] - p[0]) * i / n), cy = Math.floor(p[1] + (at[1] - p[1]) * i / n); if (cx === lx && cy === ly) continue; lx = cx; ly = cy; if (k++ % 2 === 0) put(cx, cy, ch, (((k >> 1) - beat) % run + run) % run < 2 ? light : fg); } }
      p = at;
    }
  }
  /** The names there is room for, none over another, each at a spot of the map that it keeps while that is in view: [{ name, sort, cx, cy, cells }]. */
  function named(view, { own = true, places = null, marks = null, mask = null, busy = null } = {}) {
    if (namesAt !== source.stamp || !names) { names = collect(); namesAt = source.stamp; where.clear(); }
    const W = view.cols, H = view.rows, u = view.unit, out = [], rooms = [], taken = (a, b, y) => list(busy).some((q) => a < q[0] + q[2] && b > q[0] && y >= q[1] && y < q[1] + q[3]) || rooms.some((r) => a < r[1] + 2 && b > r[0] - 2 && Math.abs(y - r[2]) < 2);
    for (const m of list(marks)) { const [cx, cy] = view.to(m.x, source.side ? m.up ?? 0 : m.y ?? 0, AT); rooms.push([Math.floor(cx), Math.floor(cx) + 1, Math.floor(cy)]); }
    const lay = (n, sticky) => {
      const len = n.cells.length; if (n.from && u > n.from) return; if (n.long && n.long / u < len + 2) return; if (n.wide && n.wide / u < len * 0.7) return;
      let best = null, cost = Infinity; const kept = sticky ? where.get(n) : undefined;
      // So many spots along a line, always the same ones at a unit.
      const many = n.points ? clamp(Math.ceil(n.long / u / (len + 24)), 1, 64) : 1;
      for (let k = 0; k < many; k++) {
        const s = n.points ? along(n.points, n.long * (k + 0.5) / many) : n.at, [cx, cy] = view.to(s[0], s[1], AT), a = Math.round(cx - len / 2), y = Math.floor(cy) + (n.drop ?? 0);
        if (!(a >= 0 && a + len <= W && y >= 0 && y < H) || taken(a, a + len, y) || (mask && !(mask[y * W + a] && mask[y * W + a + len - 1]))) continue;
        const q = Math.abs(cx - W / 2) + Math.abs(cy - H / 2) * 2 - (kept && kept[0] === s[0] && kept[1] === s[1] ? 1e6 : 0); if (q < cost) { cost = q; best = { name: n.name, sort: n.sort, cx: a, cy: y, cells: n.cells, s }; }
      }
      if (sticky) { if (best) where.set(n, best.s); else where.delete(n); } if (best) { rooms.push([best.cx, best.cx + len, best.cy]); out.push(best); }
    };
    for (const p of list(places)) if (p?.name) lay({ name: p.name, cells: [...String(p.name)], sort: p.sort ? SORTS[p.sort] : SORTS.thing, at: [p.x, source.side ? p.up ?? 0 : p.y ?? 0], from: p.from, drop: p.drop }, false);
    if (own) for (const n of names) lay(n, true);
    return out;
  }
  function collect() {
    const out = [], had = new Map(), add = (q, more) => { if (q.name) out.push({ name: q.name, cells: [...String(q.name)], sort: q.sort, ...more }); };
    for (const q of source.areas) { const b = q.name && shapeBox(q.shape, source.side, source.line); if (b && b.every(num)) add(q, { at: [(b[0] + b[2]) / 2, source.side && source.height ? source.height((b[0] + b[2]) / 2, 0) : (b[1] + b[3]) / 2], wide: b[2] - b[0] }); }
    // (Real streets come in several pieces of one name: the longest speaks for them.)
    for (const l of source.lines) if (l.name) { let long = 0; for (let i = 1; i < l.points.length; i++) long += Math.hypot(l.points[i][0] - l.points[i - 1][0], l.points[i][1] - l.points[i - 1][1]); if (!(had.get(l.name)?.long >= long)) had.set(l.name, { q: l, long }); }
    for (const { q, long } of had.values()) add(q, { points: q.points, long });
    const b = source.box; if (!source.endless) source.thingsIn(b[0], b[1], b[2], b[3], 0, (t) => { if (t.name) add(t, { at: [t.x, source.side ? (source.height ? source.height(t.x, 0) : 0) + t.up + t.h : t.y], from: Math.max(t.w, t.d) * 1.5, drop: source.side ? 0 : -1 }); });
    const first = (n) => (n.sort === SORTS.main ? 0 : n.sort === SORTS.water ? 1 : n.sort < SORTS.path ? 2 : n.sort < SORTS.wall ? 3 : 4); return out.sort((a, b) => first(a) - first(b) || (b.long ?? b.wide ?? 0) - (a.long ?? a.wide ?? 0));
  }
  /** One character of the map as it is painted, by its place over the whole map: for a picture of another kind made from it. null: not painted yet. */
  function cell(f, i, j, out = { ch: 32, fg: 0, bg: 0 }) {
    check(); const I = Math.floor(i / TW), J = Math.floor(j / TH); let t = near.t; if (!(t && near.i === I && near.j === J && near.unit === f.unit && near.aspect === f.aspect && near.rx === f.rx && near.ry === f.ry && near.at === was)) { t = tile(f, I, J, last.made < A.most); if (!t) { last.left++; return null; } near.t = t; near.i = I; near.j = J; near.unit = f.unit; near.aspect = f.aspect; near.rx = f.rx; near.ry = f.ry; near.at = was; }
    const o = (j - J * TH) * TW + i - I * TW; out.ch = t.ch[o]; out.fg = t.fg[o]; out.bg = t.bg[o]; return out;
  }
}
const along = (P, s) => { for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= l) return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * s / l, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * s / l]; s -= l; } return P[P.length - 1]; };

// -- shapes into a tile ---------------------------------------------------------------------
// (fried-raster's shapes call back for every cell of theirs, wherever it lies; a tile is a small window on a large map, so these stop at its edges.)
let room = null;
const buffers = (n) => { if (!room || room.sort.length < n) room = { sort: new Uint8Array(n), under: new Uint8Array(n), who: new Uint16Array(n), dir: new Uint8Array(n), main: new Uint8Array((TW + 2) * (TH + 2)), own: new Uint16Array((TW + 2) * (TH + 2)), way: new Uint8Array((TW + 2) * (TH + 2)), high: new Float64Array((TW + 2) * (TH + 2)) }; return room; };
function spot(pen, x, y, sort, who) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= pen.W || y >= pen.H) return 0; const o = y * pen.W + x; pen.sort[o] = sort; pen.who[o] = who; pen.dir[o] = 0; return 1; }
function fillPoly({ W, H, sort, who, dir }, P, k, w) {
  let lo = Infinity, hi = -Infinity, n = 0; for (const p of P) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; } const X = [];
  for (let y = Math.max(0, Math.ceil(lo - 0.5)); y < Math.min(H, hi + 0.5); y++) {
    X.length = 0; const at = y + 0.5;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i]; if ((a[1] > at) !== (b[1] > at)) X.push(a[0] + (b[0] - a[0]) * (at - a[1]) / (b[1] - a[1])); }
    X.sort((a, b) => a - b);
    for (let i = 0; i + 1 < X.length; i += 2) { const a = Math.max(0, Math.ceil(X[i] - 0.5)), b = Math.min(W, Math.ceil(X[i + 1] - 0.5)); if (b > a) { const o = y * W; sort.fill(k, o + a, o + b); who.fill(w, o + a, o + b); dir.fill(0, o + a, o + b); n += b - a; } }
  }
  return n || (hi < 0 || lo > H ? 1 : 0);
}
function fillRound({ W, H, sort, who, dir }, cx, cy, rx, ry, k, w) {
  let n = cy + ry < 0 || cy - ry > H || cx + rx < 0 || cx - rx > W ? 1 : 0;
  for (let y = Math.max(0, Math.ceil(cy - ry - 0.5)); y < Math.min(H, cy + ry + 0.5); y++) { const d = (y + 0.5 - cy) / ry, half = 1 - d * d; if (half <= 0) continue; const e = rx * Math.sqrt(half), a = Math.max(0, Math.ceil(cx - e - 0.5)), b = Math.min(W, Math.ceil(cx + e - 0.5)); if (b > a) { const o = y * W; sort.fill(k, o + a, o + b); who.fill(w, o + a, o + b); dir.fill(0, o + a, o + b); n += b - a; } }
  return n;
}
// A line as wide as it is on the map, and never thinner than one cell, in one piece. half is in the map's unit; ux and uy, how much of it a cell is.
function fatLine({ W, H, sort, who, dir, sx, sy, thin: drawn }, P, half, ux, uy, k, w, says) {
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], ex = (bx - ax) * ux, ey = (by - ay) * uy, l = Math.hypot(ex, ey); if (!(l > 0)) continue;
    const dx = ex / l, dy = ey / l, least = Math.max(Math.abs(dy) * ux, Math.abs(dx) * uy) / 2, thin = half < least || (says && drawn && half * 2 < uy * 1.5), r = half;
    // Which way it runs, in eighths of a half turn, for the character of a thin one: only where it is no wider than a character.
    const way = says && (thin || half * 2 < Math.max(Math.abs(dy) * ux * sx, Math.abs(dx) * uy * sy) * 1.5) ? 1 + ((Math.round(Math.atan2(-dy, dx) / Math.PI * 8) % 8) + 8) % 8 : 0;
    if (thin) {
      // One character for each row (or column) it crosses, by its middle: so a thin street has no gap, however it lies. (The bit more: what falls between two characters goes the same way in the next tile.)
      // A street that runs nearly level or upright gets the corner too where it moves over by one, `─┐` and `└─`; a slanting one is drawn in slanting lines.
      const across = Math.abs(dx) / ux, down = Math.abs(dy) / uy, turns = sx * sy === 1 && (k === SORTS.road || k === SORTS.main) && Math.min(across, down) < Math.max(across, down) * 0.7, up = down >= across; let lx = NaN, ly = NaN;
      const set = (x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) { const o = y * W + x; sort[o] = k; who[o] = w; dir[o] = way; } };
      const put = (x, y) => { x = Math.floor(x + 1e-6); y = Math.floor(y + 1e-6); if (turns && Math.abs(x - lx) === 1 && Math.abs(y - ly) === 1) up ? set(x, ly) : set(lx, y); set(x, y); lx = x; ly = y; };
      const [px, py, qx, qy] = (up ? ay <= by : ax <= bx) ? [ax, ay, bx, by] : [bx, by, ax, ay]; put(px, py);
      if (up) for (let y = Math.max(-1, Math.ceil(py - 0.5)), end = Math.min(H, Math.floor(qy - 0.5)); y <= end; y++) put(px + (y + 0.5 - py) / (qy - py) * (qx - px), y);
      else for (let x = Math.max(-1, Math.ceil(px - 0.5)), end = Math.min(W, Math.floor(qx - 0.5)); x <= end; x++) put(x, py + (x + 0.5 - px) / (qx - px) * (qy - py));
      put(qx, qy); continue;
    }
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r / ux)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + r / ux)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - r / uy)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + r / uy));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5 - ax) * ux, py = (y + 0.5 - ay) * uy, t = px * dx + py * dy, d = py * dx - px * dy;
      if (t >= 0 && t <= l) { if (d < -r || d >= r) continue; }
      else { const qx = t < 0 ? px : px - ex, qy = t < 0 ? py : py - ey; if (qx * qx + qy * qy >= r * r) continue; }
      const o = y * W + x; sort[o] = k; who[o] = w; dir[o] = way;
    }
  }
}
