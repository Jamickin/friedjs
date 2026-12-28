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
import { mixColor, scaleColor, litColor, luma, TRANSPARENT, SMALL } from "./fried-grid.js";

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
// Where a cell looks to tell a wide stretch from a thing: [columns, rows] on.
const PROBES = [12, 0, -12, 0, 26, 0, -26, 0, 0, 6, 0, -6, 0, 13, 0, -13, 14, 7, -14, 7, 14, -7, -14, -7];
const [DOT, TICK, DASH, BAR, LEFT, RIGHT, BOTH] = [".", "'", "-", "|", "(", ")", "="].map(cp);
/** From nothing to dense: what a cell that was only ground turns into, by how far the ground stood out. */
export const FILL = [" ", ".", ":", "+", "=", "x", "o", "#"];
// Characters with little ink in them: as a shade on a ground they give way to one that stands for the ground.
const THIN = new Uint8Array(128); for (const c of ".,:;'`-~_\"^") THIN[cp(c)] = 1;
// The black of a line on paper.
const LINE = 0x1c1614;
const WAYS = ["thing", "area", "far"];

const KNOWN = ["own", "on", "flat", "strength", "ramp", "least"];
const said = new Set();
function warnOnce(text) { if (!said.has(text)) { said.add(text); console.warn("fried-backing: " + text); } }
function checked(o) {
  for (const k of Object.keys(o)) if (!KNOWN.includes(k)) warnOnce(`there is no setting "${k}". They are ${KNOWN.join(", ")}.`);
  if (o.flat !== undefined && !Number.isInteger(o.flat)) throw new TypeError(`createBacking({ flat }): a colour is a number, 0xRRGGBB, and got ${JSON.stringify(o.flat)}. In a look of fried's it is look.ground.`);
  return o;
}

/**
 * The setting. own: whether the game's art has colours behind its characters by itself, and so how it starts (on: another
 * start, a saved choice). flat: the one ground colour of the look without them: fried-look's look.ground. strength: how
 * much of a thing's colour lies behind it where fried works it out, 0 to 1. ramp: glyphs from nothing to dense. least: on a
 * dark ground, how bright (0 to 255) the ink is at least that stands for a colour; lower keeps a night a night.
 * @param {{ own?: boolean, on?: boolean, flat?: number, strength?: number, ramp?: readonly (string | number)[], least?: number }} [options]
 */
export function createBacking(options = {}) {
  checked(options);
  const set = { own: false, flat: 0x070605, strength: 0.6, ramp: FILL, least: 80, ...options };
  let on = options.on === undefined ? !!set.own : !!options.on;
  // (Kept from one picture to the next: what is made anew sixty times a second has to be cleared away again.)
  let eff = new Uint32Array(0), kept = new Uint8Array(0), reds = new Int32Array(0), rest = new Int32Array(0), a3 = reds, b3 = rest, tint = eff, vast = kept;
  // What a colour turns into is worked out once and remembered, in a table that never grows: of a colour (and the ground it stood on, or none), its ink and how dense it is.
  const keyInk = new Uint32Array(SLOTS).fill(NONE), keyOn = new Uint32Array(SLOTS), inkOf = new Uint32Array(SLOTS), rise = new Float32Array(SLOTS);
  let known = -1, floor = -1, from = null, codes = null;
  const fresh = (flat) => { if (known !== flat || floor !== set.least) { known = flat; floor = set.least; keyInk.fill(NONE); } };
  function recall(c, on, flat, light) {
    const h = Math.imul(c ^ Math.imul(on, 0x9e3779b1), 0x85ebca6b), k = (h ^ (h >>> 15)) >>> 20;
    if (keyInk[k] !== c || keyOn[k] !== on) { keyInk[k] = c; keyOn[k] = on; inkOf[k] = on === NONE ? seen(c, flat, light) : turned(c, on, flat, light); rise[k] = standsOut(c, flat, light); }
    return k;
  }
  const ramp = () => { if (from !== set.ramp) { from = set.ramp; codes = Uint32Array.from(from, cp); } return codes; };

  /** What lies behind a cell of a surface: `albedo` its colour, `tone` (0..1) and `light` ([r, g, b]) what falls on it. */
  function behind(albedo, tone = 0.5, light = null) {
    // (The light goes up in steps, so that a small change in it leaves the cell as it is drawn.)
    const { flat, strength } = set, t = tone < 0 ? 0 : tone > 1 ? 1 : Math.round(tone * 20) / 20;
    if (luma(flat) > 0.5) return even(mixColor(flat, light ? hued(albedo, light, 0.5 + 0.5 * t) : scaleColor(albedo, 0.5 + 0.5 * t), strength));
    // (It stops getting brighter before its characters do, or white ones on a white wall couldn't be read.)
    return even(mixColor(flat, light ? hued(albedo, light, 1) : albedo, Math.min(1, strength * Math.min(1.05, 0.16 + 1.3 * t))));
  }
  function hued(c, l, v) { const top = Math.max(l[0], l[1], l[2], 1e-3); return litColor(c, l[0] / top * v, l[1] / top * v, l[2] / top * v); }

  function room(g, keep) {
    if (eff.length < g.n) { eff = new Uint32Array(g.n); kept = new Uint8Array(g.n); reds = new Int32Array(g.n); rest = new Int32Array(g.n); a3 = new Int32Array(g.n); b3 = new Int32Array(g.n); }
    if (tint.length < g.cols / 4 + 2) { tint = new Uint32Array(Math.ceil(g.cols / 4) + 2); vast = new Uint8Array(tint.length); }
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
      if (!own) continue;
      const s = b3[i] + (y > 0 ? b3[i - cols] : 0) + (y < rows - 1 ? b3[i + cols] : 0), inked = own > 1 ? 1 : 0, many = s >> 4 & 15, near = (s & 15) - 1;
      if (near < 2 || many === inked) continue;
      const share = (many - inked) / near;               // (of the cells round it, how many have ink)
      if (inked ? share <= 0.3 : share < 0.6) continue;
      const a = a3[i] + (y > 0 ? a3[i - cols] : 0) + (y < rows - 1 ? a3[i + cols] : 0);
      const round = ((a >> 16) / many | 0) << 16 | ((a & 0xffff) / many | 0) << 8 | (s >> 8) / many | 0;
      const k = strength * (inked ? Math.min(1, (share - 0.3) / 0.3) : 0.8);
      let part = 0;                                      // (of its own ink in the colour: a speck unlike all round it, a stone in a field, takes theirs)
      if (inked) { part = 0.6; if (apart(fg[i], round) > 40) { let like = 0; for (let v = Math.max(0, y - 1); v <= y + 1 && v < rows; v++) for (let u = Math.max(0, x - 1), j = v * cols + u; u <= x + 1 && u < cols; u++, j++) if (j !== i && rest[j] > 1 && apart(fg[j], fg[i]) < 32) like++; if (like < 2) part = 0.1; } }
      bg[i] = even(mixColor(flat, part ? mixColor(round, fg[i], part) : round, k));
      if (!inked) { ch[i] = BLANK; fg[i] = bg[i]; }
    }
  }

  // Characters alone, from a picture with colours behind it.
  function bare(g, flat, x0, y0, as) {
    const { ch, fg, bg, cols, rows, n } = g, light = luma(flat) > 0.5, glyphs = ramp(), last = glyphs.length - 1, far = as === "far", away = light ? 0.32 : 0.5;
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
      if (a === b || kept[j] || apart(a, b) < 48) return false;
      const u = apart(a, flat), v = apart(b, flat);
      return u > v || (u === v && i < j);
    };
    // How much of a wide stretch of one colour cell i lies in, 0 to 4: a sky, a field. What stands before it is
    // nearly always smaller, and has to be seen first, so the stretch gets fewer characters, and fainter ones.
    const wideness = (x, y, a) => {
      let same = 0, asked = 0;
      for (let k = 0; k < PROBES.length; k += 2) {
        const u = x + PROBES[k], v = y + PROBES[k + 1];
        if (u < 0 || v < 0 || u >= cols || v >= rows) continue;
        const b = eff[v * cols + u];
        asked++;
        if (b !== NONE && (a === b || apart(a, b) < 40)) same++;
      }
      return asked ? Math.min(4, Math.floor(same / asked * 6)) : 0;
    };
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    let lastTint = NONE, lastInk = 0, lastRise = 0, fadeOf = -1, faded = 0;
    // (Asked once for four cells across and two down, and again only where the colour is another.)
    const wides = Math.ceil(cols / 4) + 1, sx = ((x0 % 4) + 4) % 4, sy = ((y0 % 2) + 2) % 2, always = as === "area" ? 4 : as === "thing" ? 0 : -1;
    for (let k = 0; k < wides; k++) tint[k] = NONE;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      if (x === 0 && (y + sy) % 2 === 0) for (let k = 0; k < wides; k++) tint[k] = NONE;
      const c = ch[i];
      if (kept[i] || c === SMALL) continue;
      const g0 = eff[i], block = blockOf(c), f = fg[i];
      let ink;
      if (g0 === NONE) { if (c === BLANK || c === NO_DOTS) continue; ink = f; if (block) { ch[i] = block.as; ink = inkOf[recall(f, NONE, flat, light)]; } }
      else if (c === NO_DOTS) { ch[i] = BLANK; ink = flat; }
      else if (c !== BLANK && f !== bg[i] && !(block && block.full >= 0.5) && !(c < 128 && THIN[c] && apart(f, g0) < 90)) { if (block) ch[i] = block.as; ink = inkOf[recall(f, g0, flat, light)]; }
      else {
        if (g0 !== lastTint) { const own = recall(g0, NONE, flat, light); lastTint = g0; lastInk = inkOf[own]; lastRise = rise[own] * last * (far ? 0.7 : 1); fadeOf = -1; }
        const l = x > 0 && eff[i - 1] !== g0 && ends(i, i - 1), r = x < cols - 1 && eff[i + 1] !== g0 && ends(i, i + 1), u = y > 0 && eff[i - cols] !== g0 && ends(i, i - cols), d = y < rows - 1 && eff[i + cols] !== g0 && ends(i, i + cols);
        ink = lastInk;
        if (l || r || u || d) {
          ch[i] = l || r ? (l && r ? BAR : u ? DOT : d ? TICK : l ? LEFT : RIGHT) : u && d ? BOTH : DASH;
          if (light) ink = mixColor(ink, LINE, 0.5);         // (on paper a rim is drawn, as with a pen)
        } else {
          const at = (x + sx) >> 2;
          if (tint[at] !== g0) { tint[at] = g0; vast[at] = always < 0 ? wideness(x, y, g0) : always; }
          const wide = vast[at] / 4, u = x + x0, v = y + y0;
          if (wide > 0.6 && c !== BLANK && !block && f !== bg[i]) { fg[i] = mixColor(inkOf[recall(f, g0, flat, light)], flat, far ? away : 0.25); bg[i] = flat; continue; }     // (a tuft of the art's own)
          if (wide > 0.6 && (u + v) & 1) { ch[i] = BLANK; fg[i] = bg[i] = flat; continue; }     // (a wide stretch is woven: every other one, tied to the world)
          const k = Math.round(lastRise * (1 - 0.6 * wide) + SPECKS[(v & 63) << 6 | u & 63] * (wide > 0.6 ? 0.4 : 1));
          ch[i] = glyphs[k < 1 ? (apart(g0, flat) > 24 ? 1 : 0) : k > last ? last : k];
          if (fadeOf !== wide) { fadeOf = wide; faded = mixColor(ink, flat, 1 - (1 - 0.38 * wide) * (far ? 1 - away : 1)); }
          fg[i] = faded; bg[i] = flat; continue;
        }
      }
      fg[i] = far && ink !== flat ? mixColor(ink, flat, away) : ink;
      bg[i] = flat;
    }
  }
  // How far a colour stands out from the flat one, 0 to 1, and so how dense a character stands for it.
  function standsOut(c, flat, light) {
    if (!light) return Math.max(0, (most(c) - most(flat)) / (255 - most(flat)));
    const l = luma(flat), t = Math.abs(l - luma(c)) / l * 1.35 + hue(c) * 0.6;
    return Math.min(1, t > 0.12 ? t + 0.12 : t);
  }
  // Ink that was there for its ground (a dark line on a face, white words on red) is read as the other way round.
  function turned(f, g0, flat, light) {
    if (light) return luma(flat) - luma(f) > 0.3 ? (luma(g0) - luma(f) > 0.25 ? f : seen(f, flat, light)) : luma(flat) - luma(g0) > 0.2 ? seen(g0, flat, light) : mixColor(seen(f, flat, light), LINE, 0.4);
    return most(f) < most(g0) * 0.6 ? mixColor(seen(g0, flat, light), 0xffffff, 0.45) : seen(f, flat, light);
  }
  // A colour as ink that has to be seen by itself on the flat ground, its hue kept: on a dark one a fourth brighter, since a
  // character fills a small part of its cell, and never too close to the ground. On paper darker, and its hue half as strong again.
  function seen(c, flat, light, least = set.least) {
    if (light) {
      const l = luma(c), want = Math.min(luma(flat) * 0.56, Math.max(hue(c) > 0.35 ? 0.3 : 0.1, l * 0.8)), k = l > 0.004 ? want / l : 0, part = (v) => Math.max(0, Math.min(255, (l * 255 + (v - l * 255) * 1.5) * k)) | 0;
      return part(c >> 16 & 255) << 16 | part(c >> 8 & 255) << 8 | part(c & 255);
    }
    const m = most(c);
    return m < 1 ? c : scaleColor(c, Math.min(255, Math.max(least, m * 1.25)) / m);
  }

  const backing = {
    get on() { return on; }, set on(v) { on = !!v; },
    get own() { return set.own; }, get flat() { return set.flat; }, get strength() { return set.strength; }, get least() { return set.least; },
    /** Settings changed, at once: flat when the scene goes to another ground, strength, ramp, own, on. */
    set(o) { const { on: now, ...others } = checked(o); if (now !== undefined) on = !!now; Object.assign(set, others); return backing; },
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
      else { out.ch = c; out.fg = clear ? fg : inkOf[recall(fg, bg, flat, light)]; }
      return out;
    },
    /**
     * Turns a finished picture into the look that is on. Paint what is to be read (words, buttons, speech) after it, or name
     * where it stands in keep: a list of [x, y, wide, high], which stay as they are; a colour in the list, 0xRRGGBB, keeps
     * every cell on that ground (the white of all speech, a sign's own yellow). as: for a sheet drawn by itself, how it is
     * read without its colours: "thing" (full), "area" (ground, walls: woven, so that what stands before it is seen first) or
     * "far" (hills, clouds: thinner, and mixed into the flat ground). Left out, wide stretches are found and woven. to: another grid of the same size to
     * write into, for a picture that isn't painted afresh each time. at: { x, y }, the world's character in the grid's top
     * left corner, for a camera that moves (a fried-layer is one). own, flat: other than the setting's, for this picture.
     * Returns the grid that holds the result.
     */
    apply(grid, { to = null, keep = null, at = null, as = null, own = set.own, flat = set.flat } = {}) {
      if (as && !WAYS.includes(as)) throw new TypeError(`backing.apply(grid, { as }): one of ${WAYS.join(", ")}, or left out, and got ${JSON.stringify(as)}`);
      const out = to || grid;
      if (to) { if (to.n !== grid.n || to.cols !== grid.cols) throw new Error(`backing.apply(grid, { to }): both grids need the same size, and are ${grid.cols} x ${grid.rows} and ${to.cols} x ${to.rows}`); if (to !== grid) to.copyFrom(grid); }
      if (on === !!own) return out;
      room(out, keep);
      if (on) lay(out, flat); else bare(out, flat, at ? at.x : 0, at ? at.y : 0, as);
      return out;
    },
  };
  return backing;
}
