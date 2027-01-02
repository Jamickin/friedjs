// fried-atlas-looks.js -- optional addon: what a map is drawn in. Six looks for fried-atlas, and the parts to make a seventh.
//
//   import { plain, streets } from "./fried-atlas-looks.js";
//   const atlas = createAtlas(map, { look: plain() });
//   atlas.look = streets({ night: true });               // at any time: the next draw is in it
//
//   plain    the look fried games are drawn in, whichever of fried-look's four the game is in
//   streets  a town plan: flat colours, white streets, yellow main roads; by day or by night
//   ink      an old map on parchment: brown ink, little trees, hills drawn as hills, a shore of lines
//   relief   the land by its height: colours from low to high, a lit side, height lines
//   radar    one green gun and very fine dots (Braille): eight of them to a character, so small is enough
//   blocks   coloured squares, two to a character: the corner map of an old console
//
// A look is a plain object, and `cell(c)` all it must have: it gets one
// character of the map and fills in c.ch, c.fg and c.bg. All six work with
// colours behind the characters and with characters alone (`c.back`).
import { mixColor, scaleColor } from "./fried-grid.js";
import { createLook, RAMPS } from "./fried-look.js";
import { SORTS, SORT_NAMES } from "./fried-atlas.js";

const S = SORTS;
// ---- the signs: characters that say what something is without any colour
// By which of its neighbours are streets too: 1 left, 2 right, 4 up, 8 down.
const THIN = "·───│┘└┴│┐┌┬│┤├┼", WIDE = "·═══║╝╚╩║╗╔╦║╣╠╬", EDGES = "■■■■■┘└─■┐┌─■││ ";
const WAYS = "──╱││││╲─", KERBS = "·───│┘└─│┐┌─│││ ";
/** The character of a street no wider than one, that meets its neighbours: `─ │ ┐ ┼ ╱`, or `═ ║ ╗ ╬` for `wide`. */
export const roadSign = (c, wide = false) => (c.roads ? (wide ? WIDE : THIN)[c.roads] : c.way >= 0 ? (wide && (c.way === 0 || c.way === 4) ? (c.way ? "║" : "═") : WAYS[c.way]) : "·");
/** The outline of a house or a wall, one character thick; "" inside it. */
export const edgeSign = (c) => (c.same === 15 ? "" : EDGES[c.same]);
/** A character for anything on a map, "" for bare ground: trees, water, sand, streets, houses. */
export function mapSign(c) {
  const k = c.sort, g = c.grain;
  if (k >= S.path && k <= S.main) return k === S.rail ? (c.x + c.y) & 1 ? "╫" : "═" : c.way < 0 ? (k === S.path ? ":" : (c.x + c.y * 2) % 4 ? "" : "·") : k === S.path ? "·" : roadSign(c, k === S.main);
  if (k === S.wall) return "#";
  if (k === S.building) return edgeSign(c);
  if (k === S.thing) return "o";
  if (k === S.water) return (c.x + c.y * 3) % 7 < 2 ? "~" : "";
  if (k === S.trees) return (c.x + (c.y & 1)) % 2 ? "" : g < 0.6 ? "♣" : "♠";
  if (k === S.grass) return g < 0.08 ? "\"" : g < 0.16 ? "," : "";
  if (k === S.field) return c.y & 1 ? "" : "=";
  if (k === S.sand) return g < 0.2 ? "." : g < 0.26 ? ":" : "";
  if (k === S.rock) return g < 0.3 ? "^" : "";
  return "";
}
/** Your own colours over a look's: by the names of SORTS. */
const paint = (base, mine = {}) => { const out = new Array(SORT_NAMES.length).fill(0); for (const [n, c] of Object.entries({ ...base, ...mine })) { if (!(n in S)) throw new RangeError(`colors: there is no sort "${n}". There are: ${SORT_NAMES.join(", ")}.`); if (!Number.isInteger(c)) throw new TypeError(`colors: ${n} is a number, 0xRRGGBB, and got ${JSON.stringify(c)}.`); out[S[n]] = c; } return out; };

// -- plain ---------------------------------------------------------------------------
const THINGS = {
  void: 0x000000, sky: 0x31404a, land: 0x8a7a5c, grass: 0x5f8a45, sand: 0xc9ab6a, field: 0xa59a48, rock: 0x8f8f92, trees: 0x3f8a4c, water: 0x3f83c4, floor: 0xa89878, path: 0xb58a58, rail: 0x9a9aa8, road: 0xd9ceb4, main: 0xf0c060, wall: 0xb0a088, building: 0xd08a5a, thing: 0xe0d0a0,
};
const TONE = { void: 0, sky: 0, land: 0.08, grass: 0.2, sand: 0.28, field: 0.3, rock: 0.4, trees: 0.6, water: 0.5, floor: 0.4, path: 0.6, rail: 0.7, road: 0.8, main: 1, wall: 0.9, building: 0.8, thing: 0.9 };
/**
 * The look fried games are drawn in: characters, each in its thing's colour, on one flat ground.
 * look: one of createLook's, or its id, so that the map goes with the game round it.
 * @param {{ look?: any, colors?: Record<string, number> }} [options]
 */
export function plain({ look = "scratch", colors } = {}) {
  const L = typeof look === "string" ? createLook(look) : look, P = paint(THINGS, colors), T = SORT_NAMES.map((n) => TONE[n]), dust = [" ", ".", ","], wash = [" ", ".", "~", "≈"];
  const ramps = { [S.land]: dust, [S.grass]: [" ", ".", ",", "\""], [S.sand]: [" ", ".", ":"], [S.water]: wash, [S.rock]: RAMPS.stone, [S.floor]: RAMPS.floor, [S.field]: [" ", "-", "="], [S.building]: RAMPS.wall, [S.road]: [" ", ".", ":"], [S.main]: [" ", ":", "="], [S.path]: [" ", ".", ":"] };
  return {
    id: "plain", name: L.name, thin: true, ground: L.ground, ink: L.ui.ink, mark: L.ui.accent, back: false, label: L.ground, word: (k) => (k === S.water ? L.drawn(0x6fb0f0, 1) : L.ui.ink),
    cell(c) {
      const k = c.sort; if (k <= S.sky) return; const albedo = c.color >= 0 ? c.color : P[k], t = T[k], ramp = ramps[k], own = k === S.trees || (k >= S.path && c.way >= 0) || k >= S.wall ? mapSign(c) : "";
      if (own) { c.ch = own; c.fg = L.drawn(albedo, t); } else if (ramp) { const q = L.bare(ramp, albedo, k === S.building ? 0.34 : L.paper ? 1 - t * 0.5 : t, (c.grain - 0.5) * 0.9); c.ch = q.ch; c.fg = q.fg; }
      if (c.back) c.bg = mixColor(L.ground, albedo, L.paper ? 0.45 : 0.12 + 0.3 * t);
    },
  };
}

// -- streets ---------------------------------------------------------------------------
const DAY = { void: 0xd5dbe0, sky: 0xe4eef6, land: 0xece8dc, grass: 0xcbe3ae, sand: 0xf4e7ba, field: 0xe7e3ae, rock: 0xd6d1c7, trees: 0xaed594, water: 0x98c8ec, floor: 0xf6f2e8, path: 0xc9a877, rail: 0x8d8f9a, road: 0xffffff, main: 0xffd66b, wall: 0xa79b88, building: 0xd3c6b6, thing: 0xc98f6a };
const NIGHT = { void: 0x10141c, sky: 0x141b28, land: 0x1d2430, grass: 0x1f3430, sand: 0x3a3830, field: 0x2c3528, rock: 0x2b303a, trees: 0x1c3d33, water: 0x123a5c, floor: 0x2a3140, path: 0x6d5f4a, rail: 0x5a6070, road: 0x59667c, main: 0xc89a3c, wall: 0x6a7080, building: 0x343d4f, thing: 0xb08060 };
/**
 * A town plan in flat colours.
 * @param {{ night?: boolean, colors?: Record<string, number> }} [options]
 */
export function streets({ night = false, colors } = {}) {
  const P = paint(night ? NIGHT : DAY, colors), ground = P[S.land], ink = night ? 0xe4e9f2 : 0x3a3f4a, rim = (c) => (night ? mixColor(c, 0xffffff, 0.22) : scaleColor(c, 0.78));
  return {
    id: night ? "streets-night" : "streets", name: night ? "Town plan, night" : "Town plan", ground, ink, mark: night ? 0xffffff : 0xd0342c, back: true, label: null, word: (k) => (k === S.water ? (night ? 0x8cc4f0 : 0x2a6ea8) : ink),
    cell(c) {
      const k = c.sort, color = c.color >= 0 ? c.color : P[k];
      if (!c.back) { c.ch = mapSign(c) || (k > S.land && k !== S.road && k < S.path && c.grain < 0.5 ? "·" : " "); c.fg = k === S.road && !night ? 0x8a8578 : rim(rim(color)); return; }
      c.bg = color; c.fg = rim(color); c.ch = " ";
      if (k === S.trees || k === S.field) { if (c.grain < 0.35) c.ch = mapSign(c) || " "; }
      else if (k === S.path) { c.bg = P[c.under]; c.fg = color; c.ch = c.way < 0 ? ":" : "•"; }
      else if (k === S.rail) { c.bg = P[c.under]; c.fg = color; c.ch = mapSign(c); }
      else if (k === S.road || k === S.main) { if (c.way < 0) c.ch = !(c.roads & 4) ? "▔" : !(c.roads & 8) ? "▁" : !(c.roads & 1) ? "▏" : !(c.roads & 2) ? "▕" : " "; }
      else if (k >= S.wall) c.ch = k === S.thing ? "o" : edgeSign(c) || " ";
    },
  };
}

// -- ink ---------------------------------------------------------------------------------
/**
 * An old map: brown ink on parchment.
 * @param {{ paper?: number, ink?: number, colors?: Record<string, number> }} [options]
 */
export function ink({ paper = 0xe6d5ac, ink: pen = 0x4a3018, colors } = {}) {
  const faint = mixColor(paper, pen, 0.45), P = paint({ water: mixColor(paper, 0x3f6f86, 0.28), trees: mixColor(paper, 0x5f7a3a, 0.16), void: mixColor(paper, pen, 0.16), ...colors }), red = 0x9c2c1c;
  return {
    id: "ink", name: "Old map", thin: true, ground: paper, ink: pen, mark: red, back: true, high: true, label: null, word: (k) => (k === S.main ? red : pen), lift: 5,
    cell(c) {
      const k = c.sort, odd = (c.x + (c.y & 1) * 3) % 6 === 0, steep = Math.abs(c.light - 0.72);
      c.fg = pen; c.bg = c.back ? mixColor(P[k] || paper, pen, c.grain * 0.05) : paper;
      if (k === S.void || k === S.sky) c.ch = " ";
      else if (k === S.water) { c.ch = c.same !== 15 ? "~" : (c.x + c.y * 5) % 11 < 3 ? "~" : " "; c.fg = c.same !== 15 ? mixColor(pen, 0x2f5f78, 0.5) : mixColor(paper, 0x2f5f78, 0.6); }
      else if (k >= S.path && k <= S.main) {
        if (k === S.rail) { c.ch = mapSign(c); return; }
        if (c.way >= 0) { c.ch = k === S.path ? ((c.x + c.y) & 1 ? "·" : " ") : roadSign(c, k === S.main); c.fg = k === S.path ? faint : k === S.main ? red : pen; }
        else { c.ch = KERBS[c.roads]; c.fg = faint; if (k === S.path) c.ch = c.grain < 0.4 ? "·" : " "; }
      }
      else if (k >= S.wall) { c.ch = k === S.thing ? "x" : k === S.wall ? "#" : edgeSign(c) || "/"; if (c.same === 15) c.fg = faint; }
      else if (k === S.trees) { c.ch = (c.x + (c.y & 1)) % 2 ? " " : c.grain < 0.7 ? "♣" : "♠"; c.fg = mixColor(pen, 0x3f5a24, 0.55); }
      // Hills are drawn as hills: where the ground is steep, the steeper the closer.
      else if (odd && steep > 0.2 + c.grain * 0.24) { c.ch = "^"; c.fg = steep > 0.36 ? pen : faint; }
      else if (k === S.field) { c.ch = c.y & 1 ? " " : "-"; c.fg = faint; }
      else { c.ch = c.grain < 0.02 ? "," : k === S.sand && c.grain < 0.3 ? "." : " "; c.fg = faint; }
    },
  };
}

// -- relief ---------------------------------------------------------------------------------
const LAND = [0x6f9a5c, 0x93ad68, 0xc0bd78, 0xcba566, 0xb07c4e, 0x94725c, 0xb8aca0, 0xf0ece6];
/** A round number about a twelfth of a height: 1, 2, 5, 10, 20, 50 and so on. */
export function roundStep(high, parts = 12) { const v = high / parts; if (!(v > 0)) return 0; const ten = 10 ** Math.floor(Math.log10(v)), q = v / ten; return ten * (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10); }
/**
 * The land by its height. every: how much higher one line is than the next (left out: about twelve lines from the lowest to the highest ground).
 * @param {{ every?: number, ramp?: readonly number[], colors?: Record<string, number> }} [options]
 */
export function relief({ every, ramp = LAND, colors } = {}) {
  const P = paint({ water: 0x3c78a8, void: 0x1a1e22, road: 0xf4ecd8, main: 0xffe08a, path: 0x6a4a30, rail: 0x303038, wall: 0x4a3a30, building: 0x5a3428, thing: 0x402820, ...colors }), ground = 0x1a1e22;
  return {
    id: "relief", name: "Heights", thin: true, ground, ink: 0xf6f1e4, mark: 0xffffff, back: true, high: true, lift: 5, label: null, word: (k, back) => (k === S.water ? 0xbfe0ff : back ? 0x1c1410 : 0xf6f1e4), every: (unit, low, high) => every ?? roundStep(high - low),
    cell(c) {
      const k = c.sort; if (k <= S.sky) return;
      const t = c.high > c.low ? (c.h - c.low) / (c.high - c.low) : 0.3, lit = Math.round(Math.max(0.74, 0.55 + c.light * 0.62) * 12) / 12, land = scaleColor(ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length)))], lit), color = c.color >= 0 ? c.color : P[k];
      if (k === S.water) { c.bg = color; c.ch = (c.x + c.y * 3) % 7 < 2 ? "~" : " "; c.fg = mixColor(color, 0xffffff, 0.3); if (!c.back) { c.bg = ground; c.ch = "~"; } return; }
      c.bg = land; c.fg = scaleColor(land, 0.72);
      if (k >= S.path && k <= S.main) { c.ch = c.way < 0 && k !== S.path ? " " : mapSign(c) || ":"; c.fg = color; if (c.way < 0 && k !== S.path) c.bg = mixColor(land, color, 0.7); }
      else if (k >= S.wall) { c.ch = k === S.thing ? "o" : edgeSign(c) || "▒"; c.fg = color; }
      else if (c.line) { c.ch = "|_/\\"[c.line - 1]; c.fg = scaleColor(land, 0.55); }
      else c.ch = k === S.trees ? mapSign(c) || " " : " ";
      if (!c.back) { c.fg = k >= S.path ? (k === S.path ? 0xc89a70 : mixColor(color, 0xffffff, 0.35)) : c.line ? mixColor(land, 0xffffff, 0.3) : land; if (c.ch === " ") c.ch = k >= S.path && k <= S.main ? (k === S.main ? "=" : ":") : lit < 0.9 ? "." : lit < 1.02 ? ":" : ";"; }
    },
  };
}

// -- radar ------------------------------------------------------------------------------------
const BIT = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];
/**
 * Fine dots in one colour: eight to a character, so that streets are still streets in a map of 20 by 10.
 * @param {{ color?: number, ground?: number }} [options]
 */
export function radar({ color = 0x4dff9a, ground = 0x03100a } = {}) {
  const inks = SORT_NAMES.map((n, k) => mixColor(ground, color, k >= S.wall ? 0.95 : k === S.main ? 1 : k >= S.path ? 0.75 : k === S.water ? 0.42 : 0.34));
  return {
    id: "radar", name: "Radar", ground, ink: color, mark: 0xffffff, back: false, sub: [2, 4], label: ground, word: () => mixColor(color, 0xffffff, 0.35),
    cell(c) {
      let bits = 0;
      for (let q = 0; q < 8; q++) {
        const k = c.subs[q], x = (c.x * 2 + (q & 1)) & 7, y = (c.y * 4 + (q >> 1)) & 7;
        // (Each kind of ground its own weave: water in rows, trees and rocks in a check, houses full.)
        if (k >= S.path ? k !== S.rail || (x + y) & 1 : k === S.water ? y % 4 === 0 && x % 2 === (y >> 2) % 2 : k === S.trees || k === S.rock ? (x + y) % 2 === 0 && y % 2 === 0 : k === S.field ? y % 4 === 1 && x % 4 === 0 : k === S.void ? (x + y) % 8 === 0 : false) bits |= BIT[q];
      }
      c.ch = bits ? 0x2800 + bits : 32; c.fg = inks[c.sort]; if (c.back) c.bg = mixColor(ground, color, c.sort >= S.path ? 0.12 : c.sort === S.water ? 0.07 : 0.03);
    },
  };
}

// -- blocks -------------------------------------------------------------------------------------
const CONSOLE = { void: 0x18181c, sky: 0x7cc8f8, land: 0xc8b078, grass: 0x6cb848, sand: 0xf0d890, field: 0xb8c050, rock: 0x909098, trees: 0x2e8838, water: 0x3878e0, floor: 0xd8d0c0, path: 0xd8a860, rail: 0x706878, road: 0xf0e8d8, main: 0xf8d050, wall: 0x6a5040, building: 0xc85838, thing: 0xf0f0f0 };
/**
 * Coloured squares, two to a character, as an old console's map.
 * @param {{ colors?: Record<string, number> }} [options]
 */
export function blocks({ colors } = {}) {
  const P = paint(CONSOLE, colors), ground = 0x18181c, shade = P.map((c) => scaleColor(c, 0.9));
  return {
    id: "blocks", name: "Blocks", ground, ink: 0xffffff, mark: 0xffffff, back: true, sub: [1, 2], label: ground, word: () => 0xffffff,
    cell(c) {
      // Ground is set in two shades by turns, so that one sees it go by.
      const at = (k, y) => (k === c.sort && c.color >= 0 ? c.color : k < S.path && k > S.sky && ((c.x >> 2) + (y >> 2)) & 1 ? shade[k] : P[k]), a = at(c.subs[0], c.y * 2), b = at(c.subs[1], c.y * 2 + 1);
      if (c.back) { c.bg = b; c.fg = a; c.ch = a === b ? " " : "▀"; return; }
      c.fg = at(c.sort, 0); c.ch = mapSign(c) || (c.sort > S.sky ? (c.sort === S.land ? "·" : c.sort < S.path ? ":" : "#") : " ");
    },
  };
}
/** All six by their ids, to choose from in a menu: `MAP_LOOKS.ink()`. */
export const MAP_LOOKS = { plain, streets, ink, relief, radar, blocks };
