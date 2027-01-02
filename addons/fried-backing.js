// fried-backing.js -- optional addon: one switch for whether a game's
// characters stand on colours of their own.
//
// Some pictures made of characters look better coloured in: behind each
// character lies some of the thing's own colour. Others look better as
// characters alone, on one flat ground. This is the setting for it, the same
// one in every game, changed while the game runs.
//
//   import { createBacking } from "./fried-backing.js";
//   const backing = createBacking({ own: true, flat: 0x0b0908 });   // own: this game's art has colours behind it already
//   // each picture, between the scene and the words:
//   paintScene(grid);
//   backing.apply(grid);
//   paintWords(grid);
//   renderer.draw(grid);
//   // and in the settings:
//   backing.on = ui.toggle("backing", 2, 6, "Background colours", backing.on);
//
// `own` says how the game's art is made, and is also how it starts. In that
// look nothing is touched: the picture is what it was, to the last cell. In
// the other one `apply` works it out from the finished picture:
//
//   on, from characters alone   cells that lie among others with ink get some
//       of that ink's colour behind them, and the bare ones between them too.
//       A star, a spark or a thin line by itself stays on the flat ground.
//   off, from colours           every ground goes. A cell that was only
//       ground gets a character as dense as the ground stood out, and one
//       from .-|()' where a shape ends, so that a head or a wall that was
//       nothing but colour is still there. Ink that needed its ground to be
//       seen changes places with it.
//
// Where a renderer knows more than the picture shows (the surface and the
// light on it), it lays the colour itself: give fried-mesh, fried-march and
// pixelsToCells the same object, as `backing`.
//
// Plain arithmetic on a fried-grid: runs in Node.
import { mixColor, scaleColor, litColor, luma, TRANSPARENT } from "./fried-grid.js";

// (fried-grid's SMALL, by its number: an app's own fried-grid may be older than 0.48.0, where it came.)
const SMALL = 0x10fffd;
const NONE = 0xffffffff, SLOTS = 4096, BLANK = 32, NO_DOTS = 0x2800;
/** A character with nothing in it (Braille without a dot). A cell of it stays bare when its ground goes: a dark doorway, the white of an eye. */
export const BARE = "\u2800";
const cp = (c) => (typeof c === "number" ? c : c.codePointAt(0));
const hue = (c) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
const most = (c) => Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255);
// How far apart two colours are, 0 to 255: the channel that differs most.
const apart = (a, b) => Math.max(Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)), Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)), Math.abs((a & 255) - (b & 255)));
// To the nearest sixth bit of each channel. (Cut off instead, a dark grey comes out green or violet.)
const even = (c) => (Math.min(252, ((c >> 16) & 255) + 2 & 252) << 16) | (Math.min(252, ((c >> 8) & 255) + 2 & 252) << 8) | Math.min(252, (c & 255) + 2 & 252);
// A stable -0.25..0.25 for a cell of the world, from a table of 64 x 64.
const SPECKS = Float32Array.from({ length: 4096 }, (_, i) => { let h = (Math.imul(i & 63, 374761393) + Math.imul(i >> 6, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 8589934592 - 0.25; });

// Blocks are paint, not characters. By code from U+2580: how much of the cell each fills, and the character of about its shape.
const BLOCKS = new Map([["▀", 4, "'"], ["▁", 1, "_"], ["▂", 2, "."], ["▃", 3, "-"], ["▄", 4, "."], ["▅", 5, "="], ["▆", 6, "#"], ["▇", 7, "#"], ["█", 8, "#"], ["▉", 7, "#"], ["▊", 6, "#"], ["▋", 5, ")"], ["▌", 4, ")"], ["▍", 3, "|"], ["▎", 2, "|"], ["▏", 1, "|"], ["▐", 4, "("], ["▔", 1, "-"], ["▕", 1, "|"], ["▖", 2, "."], ["▗", 2, "."], ["▘", 2, "'"], ["▝", 2, "'"], ["▙", 6, "#"], ["▛", 6, "#"], ["▜", 6, "#"], ["▟", 6, "#"], ["▚", 4, "\\"], ["▞", 4, "/"]].map(([c, n, as]) => [cp(c), { full: Number(n) / 8, as: cp(as) }]));
const blockOf = (c) => (c >= 0x2580 && c <= 0x259f ? BLOCKS.get(c) : undefined);
// Fewer cells together than this get no colour: loose specks round a thin line say nothing.
const PATCH = 12;
// When a colour is a wide stretch, a sky or a field: it reaches over most of the picture's width and fills some of it. [to become one, to stay one]
const REACH = [24, 17], SHARE = [0.05, 0.03], SOME = 400, TOUCH = [0.15, 0.08], ROUND = [0.6, 0.45];
const bits = (v) => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const [DOT, TICK, DASH, BAR, LEFT, RIGHT, BOTH] = [".", "'", "-", "|", "(", ")", "="].map(cp);
/** From nothing to dense: what a cell that was only ground turns into, by how far the ground stood out. */
export const FILL = [" ", ".", ":", "+", "=", "x", "o", "#"];
/** The same for a thing on a sheet of its own (`as: "thing"`): denser, by how much ink each lays down when it is bold. */
export const DENSE = [" ", ".", ":", "+", "x", "o", "%", "0", "&", "8"];
// With `full`, by what is read, on paper and on a dark ground. Ground is woven, so a very pale one on paper (a wall) is none; far things at night go up in small steps, or a house front looks torn.
const ROWS = { area: ["    :+xoooo", "   ::++xxoo"], thing: [null, " :xo%00&88"], far: [" .:++xxoo%%", " :+xxoo%%0"] };
// Characters with little ink in them: as a shade on a ground they give way to one that stands for the ground.
const THIN = new Uint8Array(128); for (const c of ".,:;'`-~_\"^") THIN[cp(c)] = 1;
const THING = 0x2000000, ALONE = 0x4000000;
// The black of a line on paper.
const LINE = 0x1c1614;
const WAYS = ["plain", "scene", "thing", "area", "far"];

const KNOWN = ["own", "on", "flat", "strength", "ramp", "least", "away", "stars", "bright", "vivid", "pen", "whole", "full"];
const said = new Set();
function warnOnce(text) { if (!said.has(text)) { said.add(text); console.warn("fried-backing: " + text); } }
function checked(o) {
  for (const k of Object.keys(o)) if (!KNOWN.includes(k)) warnOnce(`there is no setting "${k}". They are ${KNOWN.join(", ")}.`);
  if (o.flat !== undefined && !Number.isInteger(o.flat)) throw new TypeError(`createBacking({ flat }): a colour is a number, 0xRRGGBB, and got ${JSON.stringify(o.flat)}. In a look of fried's it is look.ground.`);
  for (const k of ["away", "bright", "pen"]) if (o[k] !== undefined && !(k === "away" && o[k] === null) && !(typeof o[k] === "number" && o[k] >= 0 && o[k] <= 1)) throw new TypeError(`createBacking({ ${k} }): a number from 0 to 1, and got ${JSON.stringify(o[k])}`);
  return o;
}

/**
 * The setting. own: whether the game's art has colours behind its characters by itself, and so how it starts (on: another
 * start, a saved choice). flat: the one ground colour of the look without them: fried-look's look.ground. strength: how
 * much of a thing's colour lies behind it where fried works it out, 0 to 1. ramp: glyphs from nothing to dense. least: on a
 * dark ground, how bright (0 to 255) the ink is at least that stands for a colour; lower keeps a night a night.
 *
 * Five more for the look without colours; left out, it is what it was before there were any. away: how far a "far" sheet is
 * mixed into the flat ground, 0 to 1 (by itself 0.32 on paper and 0.5 on a dark ground). stars: true, and a character that
 * stands by itself on the flat ground of a "far" sheet isn't mixed at all. bright: on a dark ground, how bright a "thing"
 * looks at least, 0 to 1, by its luma: a red of 213 looks as dark as a dim grey, though its strongest channel passes `least`
 * (0.35 is good). vivid: true, and an "area" keeps as much more of its hue on a dark ground as a "thing" does, and has
 * `bright` too. pen: on paper, how far a dark line drawn on a pale thing is mixed into the black of a pen, 0 to 1 (0.6 is good).
 *
 * And two for large things in many shades. whole: true, and a "far" or an "area" sheet has no rim where two of its own
 * colours meet, as a "thing" has none, and a character that is only a shade of its ground gives way: lines and capitals stay.
 * full: true, and rows of denser characters stand in for `ramp` where it isn't yours: for an "area", a "far" sheet, and a
 * "thing" on a dark ground. By day set both, and at night for a "far" sheet; for ground at night look first, as `whole`
 * takes the tufts off dark grass.
 * @param {{ own?: boolean, on?: boolean, flat?: number, strength?: number, ramp?: readonly (string | number)[], least?: number, away?: number | null, stars?: boolean, bright?: number, vivid?: boolean, pen?: number, whole?: boolean, full?: boolean }} [options]
 */
export function createBacking(options = {}) {
  checked(options);
  const set = { own: false, flat: 0x070605, strength: 0.6, ramp: FILL, least: 80, away: null, stars: false, bright: 0, vivid: false, pen: 0, whole: false, full: false, ...options };
  let on = options.on === undefined ? !!set.own : !!options.on;
  // (Kept from one picture to the next: what is made anew sixty times a second has to be cleared away again.)
  let eff = new Uint32Array(0), kept = new Uint8Array(0), reds = new Int32Array(0), rest = new Int32Array(0), a3 = reds, b3 = rest, sizes = rest;
  // What a colour turns into is worked out once and remembered, in a table that never grows: of a colour (and the ground it stood on, or none), its ink and how dense it is.
  const keyInk = new Uint32Array(SLOTS).fill(NONE), keyOn = new Uint32Array(SLOTS), inkOf = new Uint32Array(SLOTS), rise = new Float32Array(SLOTS);
  const thick = Uint32Array.from(DENSE, cp), fuller = {}; for (const k in ROWS) fuller[k] = ROWS[k].map((r) => r && Uint32Array.from([...r], cp));
  let known = -1, floor = -1, from = null, codes = null;
  const fresh = (flat) => { if (known !== flat || floor !== set.least) { known = flat; floor = set.least; keyInk.fill(NONE); } };
  // (`on` with THING added, or ALONE for no ground: read as a thing by itself, and more of its hue kept. Colours that change with every picture are never found here, so what isn't asked isn't worked out.)
  function recall(c, on, flat, light) {
    const h = Math.imul(c ^ Math.imul(on, 0x9e3779b1), 0x85ebca6b), k = (h ^ (h >>> 15)) >>> 20;
    if (keyInk[k] !== c || keyOn[k] !== on) {
      keyInk[k] = c; keyOn[k] = on;
      if (on >= ALONE) { inkOf[k] = seen(c, flat, light, set.least, on === ALONE); rise[k] = standsOut(c, flat, light); } else inkOf[k] = turned(c, on & 0xffffff, flat, light, on >= THING);
    }
    return k;
  }
  const ramp = () => { if (from !== set.ramp) { from = set.ramp; codes = Uint32Array.from(from, cp); } return codes; };

  /** What lies behind a cell of a surface: `albedo` its colour, `tone` (0..1) and `light` ([r, g, b]) what falls on it. */
  const behind = (albedo, tone = 0.5, light = null) => { one.albedo = albedo; one.tone = tone; one.light = light; return under(one); };
  const one = { albedo: 0, tone: 0.5, light: null };
  // The same for a cell as `pick` is handed it. (fried-mesh asks this way, for thousands of characters a picture: a tone handed over as a number by itself is something to clear away each time.)
  function under(c) {
    const { albedo, light } = c, tone = c.tone;
    // (The light goes up in steps, so that a small change in it leaves the cell as it is drawn.)
    const { flat, strength } = set, t = tone < 0 ? 0 : tone > 1 ? 1 : Math.round(tone * 20) / 20;
    if (luma(flat) > 0.5) return even(mixColor(flat, light ? hued(albedo, light, 0.5 + 0.5 * t) : scaleColor(albedo, 0.5 + 0.5 * t), strength));
    // (It stops getting brighter before its characters do, or white ones on a white wall couldn't be read.)
    return even(mixColor(flat, light ? hued(albedo, light, 1) : albedo, Math.min(1, strength * Math.min(1.05, 0.16 + 1.3 * t))));
  }
  Object.defineProperty(behind, "cell", { value: under });
  function hued(c, l, v) { const top = Math.max(l[0], l[1], l[2], 1e-3); return litColor(c, l[0] / top * v, l[1] / top * v, l[2] / top * v); }

  function room(g, keep) {
    if (eff.length < g.n) { eff = new Uint32Array(g.n); kept = new Uint8Array(g.n); reds = new Int32Array(g.n); rest = new Int32Array(g.n); a3 = new Int32Array(g.n); b3 = new Int32Array(g.n); sizes = new Int32Array(g.n); }
    kept.fill(0, 0, g.n);
    if (keep) for (const it of keep) {
      if (typeof it === "number") { for (let i = 0; i < g.n; i++) if (g.bg[i] === it) kept[i] = 1; continue; }
      const [x, y, w, h] = it;
      const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(g.cols, Math.ceil(x + w)), y0 = Math.max(0, Math.floor(y)), y1 = Math.min(g.rows, Math.ceil(y + h));
      if (x0 < x1) for (let r = y0; r < y1; r++) kept.fill(1, r * g.cols + x0, r * g.cols + x1);
    }
  }

  // Colours behind characters that have none.
  function lay(g, flat) {
    const { ch, fg, bg, cols, rows, n } = g, light = luma(flat) > 0.5, strength = set.strength * (light ? 0.8 : 1);
    // Of each cell: the colour of its ink, whether it has any, and whether it takes part (one with a ground of its own doesn't).
    for (let i = 0; i < n; i++) {
      const c = ch[i], p = bg[i], part = !kept[i] && c !== SMALL && (p === flat || p === TRANSPARENT), f = fg[i];
      const ink = part && c !== BLANK && c !== NO_DOTS && f !== p;
      reds[i] = ink ? (f >> 16 & 255) << 16 | f >> 8 & 255 : 0;
      rest[i] = part ? (ink ? (f & 255) << 8 | 17 : 1) : 0;
    }
    // Summed over each cell and the eight round it: along the rows, then down.
    for (let y = 0; y < rows; y++) for (let x = 0, i = y * cols; x < cols; x++, i++) {
      a3[i] = reds[i] + (x > 0 ? reds[i - 1] : 0) + (x < cols - 1 ? reds[i + 1] : 0);
      b3[i] = rest[i] + (x > 0 ? rest[i - 1] : 0) + (x < cols - 1 ? rest[i + 1] : 0);
    }
    for (let y = 0; y < rows; y++) for (let x = 0, i = y * cols; x < cols; x++, i++) {
      const own = rest[i];
      eff[i] = NONE;
      if (!own) continue;
      const s = b3[i] + (y > 0 ? b3[i - cols] : 0) + (y < rows - 1 ? b3[i + cols] : 0), inked = own > 1 ? 1 : 0, many = s >> 4 & 15, near = (s & 15) - 1;
      if (near < 2 || many === inked) continue;
      const share = (many - inked) / near;               // (of the cells round it, how many have ink)
      // (A bare cell counts as a hole in a thing when it has ink on all four sides; between the two legs of an H it doesn't.)
      if (inked ? share <= 0.3 : share < 0.5 || !hole(i, x, y, cols, rows)) continue;
      const a = a3[i] + (y > 0 ? a3[i - cols] : 0) + (y < rows - 1 ? a3[i + cols] : 0);
      const round = ((a >> 16) / many | 0) << 16 | ((a & 0xffff) / many | 0) << 8 | (s >> 8) / many | 0;
      let part = 0;                                      // (of its own ink in the colour: a speck unlike all round it, a stone in a field, takes theirs)
      if (inked) { part = 0.6; if (apart(fg[i], round) > 40) { let like = 0; for (let v = Math.max(0, y - 1); v <= y + 1 && v < rows; v++) for (let u = Math.max(0, x - 1), j = v * cols + u; u <= x + 1 && u < cols; u++, j++) if (j !== i && rest[j] > 1 && apart(fg[j], fg[i]) < 32) like++; if (like < 2) part = 0.1; } }
      eff[i] = even(mixColor(flat, part ? mixColor(round, fg[i], part) : round, strength * (inked ? 1 : 0.8)));
    }
    // Which of them lie together: row by row in runs, each joined to those it touches in the row above (a3 where it starts, b3 where
    // it ends, reds the first run of its patch, sizes how many cells that has). A small patch goes.
    let runs = 0, above = 0;
    const first = (k) => { while (reds[k] !== k) k = reds[k] = reds[reds[k]]; return k; };
    for (let y = 0, i = 0; y < rows; y++) {
      const from = runs; let k = above;
      for (let x = 0; x < cols;) {
        if (eff[i] === NONE) { x++; i++; continue; }
        const a = i;
        do { x++; i++; } while (x < cols && eff[i] !== NONE);
        a3[runs] = a; b3[runs] = i; reds[runs] = runs; sizes[runs] = i - a;
        while (k < from && b3[k] + cols < a) k++;
        for (let m = k; m < from && a3[m] + cols <= i; m++) { const p = first(m), q = first(runs); if (p !== q) { reds[q] = p; sizes[p] += sizes[q]; } }
        runs++;
      }
      above = from;
    }
    for (let k = 0; k < runs; k++) if (sizes[first(k)] < PATCH) for (let i = a3[k]; i < b3[k]; i++) eff[i] = NONE;
    for (let i = 0; i < n; i++) { const c = eff[i]; if (c === NONE) continue; bg[i] = c; if (rest[i] === 1) { ch[i] = BLANK; fg[i] = c; } }
  }
  const hole = (i, x, y, cols, rows) => (x === 0 || rest[i - 1] > 1) && (x === cols - 1 || rest[i + 1] > 1) && (y === 0 || rest[i - cols] > 1) && (y === rows - 1 || rest[i + cols] > 1);

  // Which colours are wide stretches: what stands before one is nearly always smaller, and has to be seen first, so the stretch
  // gets fewer characters, and fainter ones. Asked of the whole picture, one answer for a colour wherever it is: asked cell by
  // cell the answer changed with the place on the screen, and a camera that slid made the characters flicker. What comes into
  // the picture from its side doesn't reach across it, and a colour near the limit keeps the answer it had. (Colours in steps
  // of 8, each taken with those next to it, so the shades of one field are one. The width is counted in 32 parts.)
  const counts = new Uint32Array(32768), parts = new Int32Array(32768), rims = new Uint32Array(32768), along = new Uint32Array(32768), used = [], touch = new Map(), states = new Map();
  const stepOf = (c) => (c >> 9 & 0x7c00) | (c >> 6 & 0x3e0) | (c >> 3 & 31);
  let wides = null;
  function measure(g) {
    const { cols, rows, n } = g, key = cols * 65536 + rows;
    wides = states.get(key);
    if (!wides) { if (states.size > 7) states.clear(); states.set(key, wides = new Uint8Array(32768)); }
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols;) {
      // (Neighbours mostly share a colour, so whole runs are counted.)
      const c = eff[i], from = x;
      do { x++; i++; } while (x < cols && eff[i] === c);
      if (c === NONE) continue;
      const k = stepOf(c), a = from * 32 / cols | 0, b = (x - 1) * 32 / cols | 0;
      if (counts[k] === 0) { used.push(k); parts[k] = 0; rims[k] = 0; }
      counts[k] += x - from; parts[k] |= (b - a === 31 ? -1 : (1 << b - a + 1) - 1) << a;
    }
    for (const k of used) {
      const r = k >> 10, v = k >> 5 & 31, b = k & 31, was = wides[k];
      let all = 0, over = 0;
      for (let x = r > 0 ? r - 1 : 0; x <= r + 1 && x < 32; x++) for (let y = v > 0 ? v - 1 : 0; y <= v + 1 && y < 32; y++) for (let z = b > 0 ? b - 1 : 0; z <= b + 1 && z < 32; z++) { const j = x << 10 | y << 5 | z; if (counts[j] > 0) { all += counts[j]; over |= parts[j]; } }
      wides[k] = bits(over) >= REACH[was] && all >= Math.max(SOME, n * SHARE[was]) ? 1 : was ? 2 : 0;
    }
    // A colour that lies along a wide one, with no rim between them, goes on with it: the bands of a sky, down to the last bit
    // over the hills, and a shade of a field that has mostly that field above and below.
    for (let y = 1; y < rows; y++) for (let x = 0, i = y * cols; x < cols; x += 4, i += 4) {
      const a = eff[i], b = eff[i - cols];
      if (a === b) continue;
      const j = a === NONE ? -1 : stepOf(a), k = b === NONE ? -1 : stepOf(b);
      if (j === k) continue;
      if (j >= 0) rims[j] += 4; if (k >= 0) rims[k] += 4;
      if (j >= 0 && k >= 0 && (wides[j] !== 1 || wides[k] !== 1) && apart(a, b) < 48) { const pair = j < k ? j * 32768 + k : k * 32768 + j; touch.set(pair, (touch.get(pair) || 0) + 4); }
    }
    for (let more = touch.size > 0, turns = 0; more && turns < 16; turns++) {
      more = false;
      for (const k of used) along[k] = 0;
      for (const [pair, long] of touch) { const j = pair >> 15, k = pair & 32767; if (wides[j] === 1) along[k] += long; if (wides[k] === 1) along[j] += long; }
      for (const k of used) if (wides[k] !== 1 && along[k] > 0 && (along[k] >= cols * TOUCH[wides[k] ? 1 : 0] || along[k] >= rims[k] * ROUND[wides[k] ? 1 : 0])) { wides[k] = 1; more = true; }
    }
    for (const k of used) { counts[k] = 0; if (wides[k] === 2) wides[k] = 0; }
    used.length = 0; touch.clear();
  }

  // Characters alone, from a picture with colours behind it.
  function bare(g, flat, x0, y0, as, over) {
    const { ch, fg, bg, cols, rows, n } = g, light = luma(flat) > 0.5, thing = as === "thing", far = as === "far", area = as === "area", usual = set.ramp === FILL, full = set.full && usual && fuller[as] ? fuller[as][light ? 0 : 1] : null, glyphs = full || (thing && usual ? thick : ramp()), last = glyphs.length - 1, whole = set.whole && (far || area), thin = full && area ? 1 : 0.45, loose = full && area ? 0 : 0.4, strong = thing || (as === "area" && set.vivid), bareOn = strong ? ALONE : NONE, away = set.away ?? (light ? 0.32 : 0.5), stars = set.stars;
    fresh(flat);
    // What each cell's ground amounts to: a block that fills half of it or more is ground too.
    for (let i = 0; i < n; i++) {
      const c = ch[i], p = bg[i];
      if (kept[i] || c === SMALL) { eff[i] = NONE; continue; }
      const block = blockOf(c), clear = p === flat || p === TRANSPARENT;
      eff[i] = block && block.full >= (clear ? 1 : 0.5) ? fg[i] : clear ? NONE : p;
    }
    // Whether the shape of cell i ends towards j: another colour begins there, and this one stands out more.
    const ends = (i, j) => {
      const a = eff[i], none = eff[j] === NONE, b = none ? flat : eff[j];
      if (none && ch[j] !== BLANK) return false;             // (a character drawn there by itself is the rim already)
      if ((thing || whole) && !none) return false;           // (and none between two colours of one thing: bands of light on a dress)
      if (a === b || kept[j] || apart(a, b) < 48) return false;
      const u = apart(a, flat), v = apart(b, flat);
      return u > v || (u === v && i < j);
    };
    // The character for a ground that stands out by k. (With `full` a faint one is bare on paper; on a dark ground it gets the thinnest there is, or a field at night would be gone.)
    const lowest = full && area ? (light ? 0 : 3) : 1;
    const stands = (k, g0) => glyphs[k >= lowest ? (k > last ? last : k) : apart(g0, flat) > 24 ? lowest : 0];
    const scene = as === "scene", texture = scene || far;
    if (scene) measure(g);
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    let lastTint = NONE, lastInk = 0, lastRise = 0, wide = false, faded = 0;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      const c = ch[i];
      if (kept[i] || c === SMALL) continue;
      const g0 = eff[i], block = blockOf(c), f = fg[i];
      let ink;
      if (g0 === NONE) {
        if (c === BLANK || c === NO_DOTS) continue;
        ink = f; if (block) { ch[i] = block.as; ink = inkOf[recall(f, bareOn, flat, light)]; }
      } else if (c === NO_DOTS) { ch[i] = BLANK; ink = flat; }
      else {
        if (g0 !== lastTint) {
          const own = recall(g0, bareOn, flat, light); lastTint = g0; lastInk = inkOf[own]; lastRise = rise[own] * last * (far && !full ? 0.7 : 1);
          wide = scene ? wides[stepOf(g0)] === 1 : area; faded = mixColor(lastInk, flat, 1 - (wide ? 0.62 : 1) * (far ? 1 - away : 1));
        }
        // What is read: the character, or the ground under it. Plainly read, every character the art drew stays. In a scene and far off a
        // thin one that is only a shade of its ground is a texture on it, and gives way. In a thing by itself every shade does, and a dot
        // or a dash on a strong colour too; a line stays, and a capital.
        let ground = c === BLANK || f === bg[i] || !!(block && block.full >= 0.5);
        // (A whole sheet is read as a thing is; but where so faint a colour gets no character the art's own stays.)
        if (!ground && whole && !(c > 64 && c < 91) && stands(Math.round(lastRise * (wide ? thin : 1)), g0) !== BLANK) { const a = luma(f); ground = !(a < 0.13 || Math.abs(a - luma(g0)) > 0.34); }
        else if (!ground && !wide && (thing || (texture && c < 128 && THIN[c] === 1)) && !(c > 64 && c < 91)) {
          const a = luma(f), b = luma(g0);
          ground = thing ? !(a < 0.13 || Math.abs(a - b) > 0.34) || (c < 128 && THIN[c] === 1 && Math.abs(luma(flat) - b) * 1.35 + hue(g0) * 0.6 > 0.3) : apart(f, g0) < 90 || !(a < 0.13 || Math.abs(a - b) > 0.34);
        }
        if (!ground) { if (block) ch[i] = block.as; ink = inkOf[recall(f, strong ? g0 + THING : g0, flat, light)]; if (wide && !far) ink = mixColor(ink, flat, 0.25); }
        else {
          const l = x > 0 && eff[i - 1] !== g0 && ends(i, i - 1), r = x < cols - 1 && eff[i + 1] !== g0 && ends(i, i + 1), u = y > 0 && eff[i - cols] !== g0 && ends(i, i - cols), d = y < rows - 1 && eff[i + cols] !== g0 && ends(i, i + cols);
          ink = lastInk;
          if (l || r || u || d) {
            ch[i] = l || r ? (l && r ? BAR : u ? DOT : d ? TICK : l ? LEFT : RIGHT) : u && d ? BOTH : DASH;
            if (light) ink = mixColor(ink, LINE, 0.5);       // (on paper a rim is drawn, as with a pen)
          } else {
            const p = x + x0, q = y + y0;
            if (wide && (p + q) & 1) { ch[i] = BLANK; fg[i] = bg[i] = flat; continue; }     // (a wide stretch is woven: every other one, tied to the world)
            const k = Math.round(lastRise * (wide ? thin : 1) + SPECKS[(q & 63) << 6 | p & 63] * (wide ? loose : 1));
            ch[i] = stands(k, g0);
            fg[i] = faded; bg[i] = flat; continue;
          }
        }
      }
      fg[i] = far && ink !== flat && !(stars && g0 === NONE) ? mixColor(ink, flat, away) : ink;
      bg[i] = flat;
    }
    // A sheet over another one: the cells round what stands on it are closed too, or the characters below run into its own.
    if (over) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      if (bg[i] !== flat || ch[i] === BLANK) continue;
      const from = x > 0 ? -1 : 0, to = x < cols - 1 ? 1 : 0;
      for (let v = y > 0 ? -cols : 0; v <= (y < rows - 1 ? cols : 0); v += cols) for (let u = from; u <= to; u++) { const j = i + v + u; if (bg[j] === TRANSPARENT && !kept[j]) kept[j] = 2; }
    }
    if (over) for (let i = 0; i < n; i++) if (kept[i] === 2) { ch[i] = BLANK; fg[i] = bg[i] = flat; }
  }
  // How far a colour stands out from the flat one, 0 to 1, and so how dense a character stands for it.
  function standsOut(c, flat, light) {
    if (!light) return Math.max(0, (most(c) - most(flat)) / (255 - most(flat)));
    const l = luma(flat), t = Math.abs(l - luma(c)) / l * 1.35 + hue(c) * 0.6;
    return Math.min(1, t > 0.12 ? t + 0.12 : t);
  }
  // Ink that was there for its ground (a dark line on a face, white words on red) is read as the other way round.
  function turned(f, g0, flat, light, thing) {
    if (light) return luma(flat) - luma(f) > 0.3 ? (luma(g0) - luma(f) > 0.25 ? (set.pen > 0 ? mixColor(f, LINE, set.pen) : f) : seen(f, flat, light)) : luma(flat) - luma(g0) > 0.2 ? seen(g0, flat, light) : mixColor(seen(f, flat, light), LINE, 0.4);
    return most(f) < most(g0) * 0.6 ? mixColor(seen(g0, flat, light, set.least, thing), 0xffffff, thing ? 0.1 : 0.45) : seen(f, flat, light, set.least, thing);
  }
  // A colour as ink that has to be seen by itself on the flat ground, its hue kept: on a dark one a fourth brighter, since a
  // character fills a small part of its cell, and never too close to the ground. On paper darker, and its hue half as strong again; on a dark ground too with `more`, for a thing by itself.
  function seen(c, flat, light, least = set.least, more = false) {
    if (light) {
      const l = luma(c), want = Math.min(luma(flat) * 0.56, Math.max(hue(c) > 0.35 ? 0.3 : 0.1, l * 0.8)), k = l > 0.004 ? want / l : 0, part = (v) => Math.max(0, Math.min(255, (l * 255 + (v - l * 255) * 1.5) * k)) | 0;
      return part(c >> 16 & 255) << 16 | part(c >> 8 & 255) << 8 | part(c & 255);
    }
    const m = most(c);
    if (m < 1) return c;
    const bright = Math.min(255, Math.max(least, m * 1.25));
    if (!more) return scaleColor(c, bright / m);
    const l = luma(c) * 255, part = (v) => Math.max(0, Math.min(255, l + (v - l) * 1.5)) | 0, d = part(c >> 16 & 255) << 16 | part(c >> 8 & 255) << 8 | part(c & 255);
    if (!(set.bright > 0)) return scaleColor(d, bright / most(d));
    const up = Math.max(bright / most(d), (255 * set.bright) / Math.max(1, luma(d) * 255)), lit = (v) => Math.min(255, v * up) | 0;
    return lit(d >> 16 & 255) << 16 | lit(d >> 8 & 255) << 8 | lit(d & 255);
  }

  const backing = {
    get on() { return on; }, set on(v) { on = !!v; },
    get own() { return set.own; }, get flat() { return set.flat; }, get strength() { return set.strength; }, get least() { return set.least; },
    get away() { return set.away; }, get stars() { return set.stars; }, get bright() { return set.bright; }, get vivid() { return set.vivid; }, get pen() { return set.pen; },
    get whole() { return set.whole; }, get full() { return set.full; },
    /** Settings changed, at once: flat when the scene goes to another ground, strength, ramp, least, own, on, and the seven for the look without colours. */
    set(o) { const { on: now, ...others } = checked(o); if (now !== undefined) on = !!now; Object.assign(set, others); known = -1; return backing; },
    behind,
    /** A colour as ink that can be seen by itself on the flat ground: for an outline or a far figure the game draws with nothing behind it. least: as the setting, for this one. */
    seen: (color, least = set.least) => seen(color, set.flat, luma(set.flat) > 0.5, least),
    /**
     * One cell without its ground, for a game that draws part of its look without colours itself: { ch, fg } for a
     * character `ch` in `fg` that stood on `bg` (left out: on none). It knows no neighbours, so it finds no edges.
     */
    cell(ch, fg, bg = set.flat, out = { ch: 0, fg: 0 }) {
      const { flat } = set, light = luma(flat) > 0.5, c = cp(ch), block = blockOf(c), clear = bg === flat || bg === TRANSPARENT;
      fresh(flat);
      if (c === NO_DOTS || (c === BLANK && clear)) { out.ch = BLANK; out.fg = flat; }
      // (A block is drawn by hand: one shape, one character.)
      else if (block) { out.ch = block.as; out.fg = inkOf[recall(fg, clear || block.full >= 0.5 ? NONE : bg, flat, light)]; }
      else if (c === BLANK || fg === bg) { const own = recall(bg, NONE, flat, light), glyphs = ramp(); out.ch = glyphs[Math.round(rise[own] * (glyphs.length - 1)) || (apart(bg, flat) > 24 ? 1 : 0)]; out.fg = inkOf[own]; }
      else { out.ch = c; out.fg = clear ? fg : turned(fg, bg, flat, light, false); }
      return out;
    },
    /**
     * Turns a finished picture into the look that is on. Paint what is to be read (words, buttons, speech) after it, or name
     * where it stands in keep: a list of [x, y, wide, high], which stay as they are; a colour in the list, 0xRRGGBB, keeps
     * every cell on that ground (the white of all speech, a sign's own yellow). as: how it is read without its colours.
     *   "plain"  (or left out) every character the art drew keeps its place, and only bare ground turns into characters. Each cell is
     *            read by itself and its four neighbours, so nothing else in the picture, and no camera, changes it.
     *   "scene"  a whole picture in flat colours: wide stretches (a sky, a field) are found, and woven thinner, so that what stands
     *            before them is seen first; a dot that was only a shade of its ground gives way to it.
     *   "thing"  one thing on a sheet of its own: full, in denser characters; of what was drawn on a colour only lines and capitals stay.
     *   "area"   ground and walls on a sheet of their own: woven.
     *   "far"    hills and clouds on a sheet of their own: thinner, and mixed into the flat ground.
     * over: true for a sheet that lies over another: a cell all round what stands on it is closed, so that what is below stops
     * short of it. to: another grid of the same size to write into, for a picture that isn't painted afresh each time. at: { x, y }, the world's character in the grid's top
     * left corner, for a camera that moves (a fried-layer is one). own, flat: other than the setting's, for this picture.
     * Returns the grid that holds the result.
     */
    apply(grid, { to = null, keep = null, at = null, as = "plain", over = false, own = set.own, flat = set.flat } = {}) {
      if (as && !WAYS.includes(as)) throw new TypeError(`backing.apply(grid, { as }): one of ${WAYS.join(", ")}, or left out, and got ${JSON.stringify(as)}`);
      const out = to || grid;
      if (to) { if (to.n !== grid.n || to.cols !== grid.cols) throw new Error(`backing.apply(grid, { to }): both grids need the same size, and are ${grid.cols} x ${grid.rows} and ${to.cols} x ${to.rows}`); if (to !== grid) to.copyFrom(grid); }
      if (on === !!own) return out;
      room(out, keep);
      if (on) lay(out, flat); else bare(out, flat, at ? at.x : 0, at ? at.y : 0, as || "plain", over);
      return out;
    },
  };
  return backing;
}
