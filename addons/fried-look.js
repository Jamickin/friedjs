// fried-look.js -- optional addon: the look of a fried game drawn in
// characters. FriedJS's own style, taken from the first game built on it.
//
// Characters only. The ground behind them is ONE flat colour per look (no
// cell backgrounds), and everything the eye reads -- how bright, what
// colour, where the shadow falls -- is carried by which glyph a cell gets
// and what colour that glyph is. A bare surface has no characters of its
// own: it takes the glyph for how much light falls on it, from its
// material's ramp (nothing to dense). A drawn line keeps its glyph and takes
// the light as colour. What shines by itself is drawn as bright as it is.
//
//   scratch   Scratchboard: black ground; light scratched out of it, each
//             thing in its own colour. The default.
//   phosphor  the same, through one amber gun
//   woodcut   paper ground; the DARK is inked in, the lit places left bare,
//             the ink tinted with each thing's colour, only fire in red
//   colour    Colour on paper: paper ground; each thing in its own colour,
//             darkened just enough to read on the paper, the darker the
//             denser its glyph; pixel art in it is lit from the top left
//             by itself (pixelsToCells), so the shadow side is darker and
//             denser too
//
// One of your own, begun from one of them: createLook({ from: "colour", ground: 0xfbe6b8, ink: 0x302010 }).
//
//   const look = createLook("scratch");
//   const { ch, fg } = look.bare(RAMPS.wood, woodColour, toneOf(light), grain);
//   grid.set(x, y, ch, fg, look.ground);
//   const ui = createGridUi(look.ui);              // the words in the same look
//
// And pixel art in the same look: pixelsToCells turns a picture made of
// coloured pixels (a sprite) into glyph cells, two pixels to a cell down;
// paintCells draws them on a canvas, on a cut-out of the look's ground.
// Plain data, runs in Node (paintCells takes any 2D context).
import { mixColor, scaleColor, litColor, luma, quantize, hex, TRANSPARENT } from "./fried-grid.js";

// The type a fried game is set in. The first is the default (fried-grid's
// renderer uses it when no font is given); the rest are choices to offer.
export const FONTS = [
  { id: "plain", name: "plain", css: "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace" },
  { id: "typewriter", name: "typewriter", css: "'Courier Prime', 'Courier New', monospace" },
  { id: "ribbon", name: "old ribbon", css: "'Cutive Mono', 'Courier New', monospace" },
  { id: "printer", name: "printer's", css: "'Space Mono', monospace" },
  { id: "terminal", name: "terminal", css: "'VT323', monospace" },
  { id: "blocks", name: "blocks", css: "'Press Start 2P', monospace" },
];

// A ramp runs from nothing to dense: the glyph a bare surface of that
// material takes for how much light falls on it.
export const RAMPS = {
  plain: [" ", ".", ":", "-", "=", "+", "*", "#"],
  wood: [" ", "·", "-", "~", "=", "≈", "≡", "≋"],
  wall: [" ", ".", ":", ";", "!", "|", "‖"],
  floor: [" ", ".", ",", "-", "=", "≡"],
  cloth: [" ", "·", ":", "+", "#"],
  stone: [" ", ".", ":", "∘", "o", "0"],
  skin: [" ", ".", ":", "+", "*", "#"],
  fur: [" ", ".", ":", "~", "≈", "§"],
  wax: [" ", ".", ":", "o", "O", "@"],
  page: [" ", ".", "-", "=", "≡"],
  leather: [" ", ".", ":", "%", "&"],
  metal: [" ", ".", "+", "*", "#"],
  dense: [" ", ".", ":", "-", "=", "+", "*", "#", "%", "@"],
};

const AMBER_LO = 0x3a1c02, AMBER = 0xffb000, AMBER_HI = 0xfff3d0, INK0 = 0x241810, PAPER = 0xf4f0e6, BLUE_INK = 0x243450, VERMILION = 0xc8401c;
/** Phosphor's one gun, 0..1: dim brown to amber to near white. */
export const amber = (t) => (t < 0.5 ? mixColor(AMBER_LO, AMBER, Math.max(0, t) * 2) : mixColor(AMBER, AMBER_HI, Math.min(1, (t - 0.5) * 2)));

export const LOOKS = [
  { id: "scratch", name: "Scratchboard", note: "black ground; light scratched out of it, in colour", ground: 0x070605, paper: false, mono: false,
    ui: { ink: 0xcdbfa0, dim: 0x8a8069, faint: 0x4a4335, accent: 0xe0a458, ground: 0x0b0908, select: 0x1e1811 } },
  { id: "phosphor", name: "Phosphor", note: "one amber gun", ground: 0x070300, paper: false, mono: true,
    ui: { ink: 0xffb000, dim: 0xa86a00, faint: 0x4a2604, accent: 0xfff3d0, ground: 0x070300, select: 0x221000 } },
  { id: "woodcut", name: "Woodcut", note: "ink on paper; the dark is inked in, tinted", ground: 0xe6dcc4, paper: true, mono: false,
    ui: { ink: 0x241810, dim: 0x6e5a3c, faint: 0xb8a888, accent: 0xc8401c, ground: 0xe6dcc4, select: 0xd4c6a4 } },
  { id: "colour", name: "Colour on paper", note: "paper ground; each thing in its own colour, lit from the top left", ground: 0xf4f0e6, paper: true, mono: false, lit: true,
    ui: { ink: 0x241810, dim: 0x6a563a, faint: 0xbcae92, accent: 0xc8401c, ground: 0xf4f0e6, select: 0xe4dac4 } },
];
export const DEFAULT_LOOK = "scratch";

// Brightness (0 and up, 1 a well-lit surface) to a 0..1 tone: quick to rise
// out of the dark, slow to burn out.
export const toneOf = (light) => (light > 0 ? 1 - Math.exp(-light * 1.85) : 0);

const cp = (c) => (typeof c === "number" ? c : c.codePointAt(0));
const colourOf = (c) => (typeof c === "number" ? c & 0xffffff : hex(c));
const top3 = (l) => (l ? Math.max(l[0], l[1], l[2], 1e-3) : 1);

// Colour on paper: a colour a little stronger than it is, then darkened (never lightened) until its brightness is at
// most what tone t allows, so a bright thing (a yellow sponge) still reads on the paper and the shadow side is darker.
function inkOnPaper(c, t, paper = 1) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = (r + g + b) / 3;
  const s = (v) => Math.max(0, Math.min(255, Math.round(m + (v - m) * 1.3)));
  const strong = (s(r) << 16) | (s(g) << 8) | s(b);
  const l = luma(strong), want = (0.2 + 0.36 * Math.max(0, Math.min(1, t))) * paper;
  return quantize(l > want ? scaleColor(strong, want / l) : strong, 6);
}
const tinted = (albedo, light) => (light ? litColor(albedo, light[0] / top3(light), light[1] / top3(light), light[2] / top3(light)) : albedo);

// What would otherwise only look wrong is said on the console, once a page for each thing.
const said = new Set();
function warnOnce(text) { if (!said.has(text)) { said.add(text); console.warn("fried-look: " + text); } }
const NAMES = LOOKS.map((l) => l.id).join(", ");
const named = (id) => LOOKS.find((l) => l.id === id) || (warnOnce(`there is no look ${JSON.stringify(id)}, so this is "${DEFAULT_LOOK}". The looks are ${NAMES}; for one of your own, createLook({ from: "colour", ground: 0xfbe6b8 }).`), LOOKS[0]);
// A look of your own: another ground or ink under one of the four, and the words' colours that go with them.
function madeFrom({ from = DEFAULT_LOOK, ui = {}, ...own }) {
  const base = named(from), { id = base.id, name = base.name, note = base.note, ground = base.ground, ink = base.ui.ink, ...rest } = own;
  if (Object.keys(rest).length) warnOnce(`createLook({ ... }) takes from, ground, ink, ui, id, name and note, and knows no ${Object.keys(rest).join(", ")}.`);
  for (const [k, c] of Object.entries({ ground, ink, ...ui })) if (!Number.isInteger(c)) throw new TypeError(`createLook({ ${k} }): a colour is a number, 0xRRGGBB, and got ${JSON.stringify(c)}.`);
  // (The quieter inks lie as far between ground and ink as the four looks' own do.)
  const theirs = own.ground === undefined && own.ink === undefined ? base.ui : { ...base.ui, ink, ground, dim: mixColor(ground, ink, 0.67), faint: mixColor(ground, ink, 0.31), select: mixColor(ground, ink, 0.09) };
  return { ...base, id, name, note, ground, ui: { ...theirs, ...ui }, ink: own.ink };
}

/**
 * A look by id: its ground, the colours for its words (`ui`, a createGridUi
 * theme) and what a cell turns into in it. An unknown id gives the default,
 * and says so on the console. Or one of your own: { from: the id it begins
 * as, ground, ink, ui: any of its words' colours, id, name, note }.
 * @param {string | { from?: string, ground?: number, ink?: number, ui?: object, id?: string, name?: string, note?: string }} [id]
 */
export function createLook(id = DEFAULT_LOOK) {
  /** @type {any} */ const L = id !== null && typeof id === "object" ? madeFrom(id) : named(id);
  const paper = L.paper, mono = L.mono, lit = !!L.lit;
  const INK = L.ink ?? INK0, sheet = lit ? Math.min(1, luma(L.ground) / luma(PAPER)) : 1;       // (on a darker paper things are inked darker, to be read as well)
  // (One thing handed on, not five numbers: a number with a fraction is put in a box of its own on the way.)
  const loose = { ramp: null, albedo: 0, tone: 0.5, grain: 0.5, light: null };
  // What holds for a whole face, whichever of its characters is asked for: the ink, and how the grain chooses among the ramp's glyphs.
  function face(c, out) {
    const ramp = c.ramp, albedo = c.albedo, t = c.tone, light = c.light;
    if (!ramp || !ramp.length) throw new TypeError("look.bare(ramp, colour, tone): ramp is " + (ramp ? "empty" : ramp) + ". Pass a list of glyphs from nothing to dense, or one of RAMPS: " + Object.keys(RAMPS).join(", ") + ".");
    const last = ramp.length - 1;
    out.by = 0.95;
    if (lit) {
      // Colour on paper: never left bare (the colour is what shows), denser the darker it is.
      out.at = (0.1 + (1 - t) * 1.45) * last; out.round = true; out.low = 1; out.fg = inkOnPaper(tinted(albedo, light), t, sheet);
      return out;
    }
    out.at = (paper ? 1 - t : t) * last + 0.5; out.round = false; out.low = 0;
    let fg;
    if (paper) fg = mixColor(INK, scaleColor(albedo, 0.5), 0.55);
    else if (mono) fg = amber(Math.min(1, 0.12 + t * 0.8));
    else { const v = (0.2 + 1.55 * t) / top3(light); fg = light ? litColor(albedo, light[0] * v, light[1] * v, light[2] * v) : scaleColor(albedo, v); }
    out.fg = quantize(fg, 5);
    return out;
  }
  const whole = { low: 0, round: false, at: 0.5, by: 0.5, fg: 0 };
  function surface(c, middle, out) {
    face(c, whole);
    const v = whole.at + (c.grain - middle) * whole.by, last = c.ramp.length - 1, k = whole.round ? Math.round(v) : Math.floor(v);
    out.ch = cp(c.ramp[k > last ? last : k < whole.low ? whole.low : k]); out.fg = whole.fg;
    return out;
  }
  const look = {
    id: L.id, name: L.name, note: L.note, ground: L.ground, ink: INK, paper, mono, lit, ui: { ...L.ui },
    /**
     * A bare surface: the glyph is the light. `ramp` is a ramp (strings or
     * code points), `albedo` the surface's colour, `t` its tone 0..1, `grain`
     * a stable -0.5..0.5 per cell that roughens where one glyph gives way to
     * the next, `light` the light's colour ([r, g, b]; white if left out).
     * Returns { ch (a code point), fg }.
     */
    bare(ramp, albedo, t, grain = 0, light = null) {
      loose.ramp = ramp; loose.albedo = albedo; loose.tone = t; loose.grain = grain; loose.light = light;
      return surface(loose, 0, { ch: 0, fg: 0 });
    },
    /**
     * The same for a cell as fried-mesh and fried-march hand it to `pick` ({ ramp, albedo, tone, light, and grain from 0 to 1 }). `out`,
     * when given, is filled in and returned: a picture that asks thousands of times then makes nothing that has to be cleared away.
     */
    cell(c, out = { ch: 0, fg: 0 }) { return surface(c, 0.5, out); },
    /** A drawn line keeps its glyph and takes the light as colour: its ink at tone t. */
    drawn(albedo, t, light = null) {
      if (lit) return inkOnPaper(tinted(albedo, light), Math.min(t, 0.6), sheet);
      let fg;
      if (paper) fg = mixColor(INK, scaleColor(albedo, 0.55), 0.6);
      else if (mono) fg = amber(Math.min(1, 0.1 + t * luma(albedo) * 1.5));
      else { const v = (0.42 + 1.4 * t) / top3(light); fg = light ? litColor(albedo, light[0] * v, light[1] * v, light[2] * v) : scaleColor(albedo, v); }
      return quantize(fg, 5);
    },
    /** What shines by itself, in its own colour (on paper: red if it burns, blue-black if it is cold). */
    shine(emit) {
      if (lit) return inkOnPaper(emit, 0.9, sheet);
      const warm = ((emit >> 16) & 255) > (emit & 255) * 1.25;
      return quantize(paper ? (warm ? VERMILION : BLUE_INK) : mono ? amber(Math.min(1, 0.55 + luma(emit) * 0.6)) : mixColor(emit, 0xffffff, 0.15), 5);
    },
    /** The look as CSS custom properties, for whatever around the grid is drawn by the page itself. */
    css() {
      const h = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
      return { "--look-ground": h(L.ground), "--look-ink": h(L.ui.ink), "--look-dim": h(L.ui.dim), "--look-faint": h(L.ui.faint), "--look-accent": h(L.ui.accent), "--look-panel": h(L.ui.ground), "--look-select": h(L.ui.select), "--look-font": FONTS[0].css };
    },
  };
  // (For fried-mesh, which asks once for a face and not once for each of its characters. It goes with `cell`: a look given a `cell` of its own has none.)
  Object.defineProperty(look.cell, "face", { value: face });
  return look;
}

// A stable -0.5..0.5 for a cell (grain).
const grainAt = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };

/**
 * Pixel art lit from the top left, as Colour on paper draws it: each pixel brightened towards the top left of `box`
 * (default: the box round every filled pixel) and darkened towards the bottom right and round the rim, from 0.6 to
 * 1.22 times its colour. `box` is { x, y, w, h } in pixels: pass the thing's own box (a body, not the apple beside it)
 * so the light stays put while props come and go. Returns a new { width, height, pixels }.
 */
export function shadePixels({ width, height, pixels }, { box = null } = {}) {
  let b = box;
  if (!b) {
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pixels[y * width + x] >= 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    b = x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  const cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.57, rx = Math.max(1, b.w * 0.42), ry = Math.max(1, b.h * 0.37);
  const out = new Int32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, c = pixels[i];
    if (c < 0) { out[i] = -1; continue; }
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    const f = Math.max(0.6, Math.min(1.22, 1.16 - 0.46 * (0.55 * nx + 0.85 * ny) - 0.14 * (nx * nx + ny * ny)));
    out[i] = scaleColor(c, f) & 0xffffff;
  }
  return { width, height, pixels: out };
}

/**
 * Pixel art in the look. `pixels` holds a colour (0xRRGGBB) per pixel, row
 * by row, -1 where there is nothing; `width` x `height` pixels. One cell is
 * one pixel across and `down` pixels down (2: a character cell is about
 * twice as tall as it is wide, so the picture keeps its shape). Each cell:
 *   - all its pixels filled: an inside cell, a glyph from `ramp` for how
 *     bright its colour is (`light` brightens or dims the whole picture), or
 *     with `outline`, at the picture's left or right edge, `(` or `)`;
 *   - only the top filled: `'` (or `` ` `` on the left edge); only the
 *     bottom: `.` -- the picture's top and bottom edges, softened;
 *   - nothing: empty (it stays out of the cut-out).
 * `ramp` defaults to RAMPS.plain, or RAMPS.dense in a lit look. In a lit
 * look (Colour on paper) the picture is first lit from the top left
 * (shadePixels, with `box` if given); `shade` true or false says so in any
 * look.
 * Returns { cols, rows, ch, fg, filled } (Uint32Array code points, colours,
 * and 1 for each cell in the cut-out). `backing`: the game's fried-backing
 * setting; with it on there is a `bg` too, some of the picture's own colour
 * behind each character, TRANSPARENT where only a part of the cell is filled.
 */
export function pixelsToCells(picture, { look = createLook(), ramp = null, light = 1, down = 2, outline = true, fine = false, shade = null, box = null, backing = null } = {}) {
  const lk = typeof look === "string" ? createLook(look) : look;
  // A lit look (Colour on paper) lights the picture itself and reads it with the denser ramp, unless told otherwise.
  if (ramp === null) ramp = lk.lit ? RAMPS.dense : RAMPS.plain;
  const { width, height, pixels } = (shade ?? !!lk.lit) ? shadePixels(picture, { box }) : picture;
  if (backing && backing.on) return backed(pixelsToCells({ width, height, pixels }, { look: lk, ramp, light, down, outline, fine, shade: false }), { width, height, pixels }, fine ? 2 : 1, fine ? 4 : down, lk, backing);
  if (fine) return fineCells({ width, height, pixels }, lk, ramp, light);
  const cols = width, rows = Math.ceil(height / down), n = cols * rows;
  const ch = new Uint32Array(n), fg = new Uint32Array(n), filled = new Uint8Array(n);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : pixels[y * width + x]);
  const half = down / 2, rp = ramp.map(cp), quiet = mixColor(lk.ui.dim, lk.ui.ink, 0.35);
  const full = (x, y) => { for (let k = 0; k < down; k++) if (at(x, y * down + k) < 0) return false; return true; };
  const any = (x, y) => { for (let k = 0; k < down; k++) if (at(x, y * down + k) >= 0) return true; return false; };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let r = 0, g = 0, b = 0, cnt = 0, upper = 0, lower = 0;
    for (let k = 0; k < down; k++) {
      const c = at(x, y * down + k);
      if (c < 0) continue;
      r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255; cnt++;
      if (k < half) upper++; else lower++;
    }
    if (!cnt) continue;
    const i = y * cols + x, colour = ((r / cnt) << 16) | ((g / cnt) << 8) | (b / cnt), t = Math.min(1, luma(colour) * light);
    filled[i] = 1;
    const edgeL = outline && !any(x - 1, y), edgeR = outline && !any(x + 1, y);
    if (!lower && down > 1) { ch[i] = cp(edgeL ? "`" : "'"); fg[i] = lk.drawn(colour, Math.max(t, 0.5)); continue; }
    if (!upper) { ch[i] = cp("."); fg[i] = lk.drawn(colour, Math.max(t, 0.5)); continue; }
    if ((edgeL || edgeR) && full(x, y)) {
      ch[i] = cp(edgeL && edgeR ? "|" : edgeL ? "(" : ")");
      fg[i] = lk.paper ? lk.drawn(colour, t) : quantize(mixColor(lk.drawn(colour, Math.max(t, 0.45)), quiet, 0.35), 5);
      continue;
    }
    const cell = lk.bare(rp, colour, t, grainAt(x, y) * 0.5);
    // Nothing in the cut-out is left blank in the scratched looks: the darkest
    // inside cell is still a speck (an eye, a mouth), not a hole.
    ch[i] = cell.ch === 32 && !lk.paper ? rp[1] : cell.ch;
    fg[i] = cell.fg;
  }
  return { cols, rows, ch, fg, filled };
}

// The cells with some of the picture's own colour behind them: the mean of the `wide` x `high` pixels each one shows.
function backed(cells, { width, height, pixels }, wide, high, lk, backing) {
  const { cols, rows, filled, fg } = cells, bg = new Uint32Array(cols * rows).fill(TRANSPARENT);
  for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
    if (!filled[i]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (let v = y * high; v < Math.min(height, (y + 1) * high); v++) for (let u = x * wide; u < Math.min(width, (x + 1) * wide); u++) { const c = pixels[v * width + u]; if (c >= 0) { r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255; n++; } }
    if (n * 8 >= wide * high * 5) bg[i] = backing.behind(lk.mono ? fg[i] : (r / n << 16) | (g / n << 8) | b / n, lk.paper ? 1 : 0.65);
  }
  return { ...cells, bg };
}

// Fine pixel art: each cell reads a block of 2 x 4 pixels and the glyph is
// chosen by the SHAPE its inked pixels make, not only by how bright they
// are, so with no ground behind the glyphs the outline still reads and a
// small feature (an eye) is not averaged away. Bits are row by row, left
// then right (bit r * 2 + c). Several shapes may share a glyph. A glyph is
// chosen for the edge its ink makes: ink on the right of a cell is a left
// edge, "(".
const FINE_SHAPES = [
  ["'", "11 00 00 00"], ["'", "10 00 00 00"], ["'", "01 00 00 00"],
  ['"', "11 11 00 00"], ["^", "01 11 00 00"], ["^", "10 11 00 00"],
  ["-", "00 11 00 00"], ["-", "00 11 11 00"], ["-", "00 00 11 00"],
  ["_", "00 00 00 11"], [".", "00 00 01 11"], [".", "00 00 10 11"], [".", "00 00 11 11"], [".", "00 00 10 00"], [".", "00 00 01 00"], [".", "00 00 00 10"], [".", "00 00 00 01"],
  ["/", "01 01 10 10"], ["/", "00 01 11 11"], ["/", "01 11 11 11"], ["/", "11 11 10 00"], ["/", "11 11 11 10"], ["/", "01 11 10 00"], ["/", "00 01 11 10"],
  ["\\", "10 10 01 01"], ["\\", "00 10 11 11"], ["\\", "10 11 11 11"], ["\\", "11 11 01 00"], ["\\", "11 11 11 01"], ["\\", "10 11 01 00"], ["\\", "00 10 11 01"],
  // Ink in the right column is the shape's LEFT edge, so it bulges that way: "(".
  ["(", "01 01 01 01"], ["(", "01 11 11 01"], ["(", "00 01 01 00"],
  [")", "10 10 10 10"], [")", "10 11 11 10"], [")", "00 10 10 00"],
  ["|", "11 11 11 11"],
  ["=", "11 00 11 00"], ["=", "00 11 00 11"], [":", "10 00 10 00"], [":", "01 00 01 00"],
  ["v", "11 11 01 00"],
].map(([g, m]) => { const bits = m.replace(/ /g, ""); let v = 0; for (let i = 0; i < 8; i++) if (bits[i] === "1") v |= 1 << i; return [cp(g), v]; });
const bitCount = (v) => { let n = 0; for (; v; v &= v - 1) n++; return n; };
const SHAPE_OF = new Uint32Array(256);
for (let m = 1; m < 256; m++) {
  let best = 0, bestD = 99;
  for (const [g, s] of FINE_SHAPES) { const d = bitCount(m ^ s); if (d < bestD) { bestD = d; best = g; } }
  SHAPE_OF[m] = best;
}
/** The glyph the fine mode gives an inked 2 x 4 mask (bit r * 2 + c), for a part-filled cell. */
export const fineGlyph = (mask) => String.fromCodePoint(SHAPE_OF[mask & 255] || 32);

function fineCells({ width, height, pixels }, lk, ramp, light) {
  const cols = Math.ceil(width / 2), rows = Math.ceil(height / 4), n = cols * rows;
  const ch = new Uint32Array(n), fg = new Uint32Array(n), filled = new Uint8Array(n);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : pixels[y * width + x]);
  const rp = ramp.map(cp), hole = cp("o");
  const ls = new Float32Array(8), cs = new Int32Array(8);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let set = 0, lo = 2, hi = -1;
    for (let k = 0; k < 8; k++) {
      const c = at(x * 2 + (k & 1), y * 4 + (k >> 1));
      cs[k] = c;
      if (c < 0) continue;
      set |= 1 << k; ls[k] = luma(c); if (ls[k] < lo) lo = ls[k]; if (ls[k] > hi) hi = ls[k];
    }
    if (!set) continue;
    const i = y * cols + x;
    filled[i] = 1;
    // A cell that holds two clearly different tones (a dark eye in a bright
    // face): the ink is the light part in a scratched look, the dark part on
    // paper; the rest of the cell counts as not inked, for its shape.
    let ink = set;
    if (hi - lo > 0.22) {
      const mid = (hi + lo) / 2;
      ink = 0;
      for (let k = 0; k < 8; k++) if (set & (1 << k) && (lk.paper ? ls[k] <= mid : ls[k] >= mid)) ink |= 1 << k;
    }
    let r = 0, g = 0, b = 0, cnt = 0;
    for (let k = 0; k < 8; k++) if (ink & (1 << k)) { const c = cs[k]; r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255; cnt++; }
    const colour = ((r / cnt) << 16) | ((g / cnt) << 8) | (b / cnt), t = Math.min(1, luma(colour) * light);
    const side = (px) => { for (let k = 0; k < 4; k++) if (at(px, y * 4 + k) >= 0) return true; return false; };
    const edgeL = set === 255 && !side(x * 2 - 1), edgeR = set === 255 && !side(x * 2 + 2);
    if (edgeL || edgeR) {
      // A solid cell with nothing beside it: the picture's left or right edge, as in the plain mode.
      ch[i] = cp(edgeL && edgeR ? "|" : edgeL ? "(" : ")"); fg[i] = lk.drawn(colour, Math.max(t, 0.45));
    } else if (ink === 255) {
      // Solid: a bare surface, the glyph from the ramp for its light (never blank in the scratched looks).
      const cell = lk.bare(rp, colour, t, grainAt(x, y) * 0.5);
      ch[i] = cell.ch === 32 && !lk.paper ? rp[1] : cell.ch;
      fg[i] = cell.fg;
    } else if (set === 255 && ink !== set && bitCount(ink) >= 5) {
      // A solid cell, mostly ink round a small patch of the other tone: a ring, so the patch (an eye) still shows.
      // (Not on an edge: there the other tone is an outline, and the ink's own shape is the edge.)
      ch[i] = hole; fg[i] = lk.drawn(colour, Math.max(t, 0.5));
    } else {
      // On the picture's edge the glyph follows the silhouette (every filled pixel), whatever tone is the ink, so an
      // outline drawn dark and a body drawn light make the same edge; inside, the ink's own shape (a line, a brow).
      ch[i] = SHAPE_OF[set === 255 ? ink : set]; fg[i] = lk.drawn(colour, Math.max(t, 0.5));
    }
  }
  return { cols, rows, ch, fg, filled };
}

/** The pixels of rows of palette keys ('.' or a key not in the palette: nothing), for pixelsToCells. */
export function paletteRows(rows, palette) {
  const width = rows.reduce((m, r) => Math.max(m, [...r].length), 0), height = rows.length, pixels = new Int32Array(width * height).fill(-1);
  rows.forEach((row, y) => [...row].forEach((k, x) => { const c = palette[k]; if (k !== "." && c !== undefined && c !== null) pixels[y * width + x] = colourOf(c); }));
  return { width, height, pixels };
}

/**
 * Draw cells (from pixelsToCells) on a 2D canvas context: the cut-out in
 * `ground` first (one flat colour; leave it out for glyphs alone; a cell with
 * a `bg` of its own is laid in that), then each
 * glyph centred in its cell. `cw` x `chh` is a cell in canvas pixels, (x, y)
 * the top left corner.
 */
export function paintCells(ctx, cells, { x = 0, y = 0, cw, chh, font = FONTS[0].css, weight = "400", ground = null, groundAlpha = 1 }) {
  const { cols, rows, ch, fg, filled, bg } = cells, css = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
  const flat = ground === null || ground === undefined ? -1 : ground;
  if (flat >= 0 || bg) {
    ctx.save(); ctx.globalAlpha = groundAlpha;
    for (let r = 0; r < rows; r++) {
      let s = 0, was = -1;                             // (the run in hand: where it began, its colour)
      for (let c = 0; c <= cols; c++) {
        const i = r * cols + c, now = c < cols && filled[i] ? (bg && bg[i] !== TRANSPARENT ? bg[i] : flat) : -1;
        if (now === was) continue;
        if (was >= 0) { ctx.fillStyle = css(was); ctx.fillRect(x + Math.round(s * cw), y + Math.round(r * chh), Math.round(c * cw) - Math.round(s * cw), Math.round((r + 1) * chh) - Math.round(r * chh)); }
        s = c; was = now;
      }
    }
    ctx.restore();
  }
  const px = Math.max(4, Math.floor(Math.min(chh * 0.86, cw * 1.72)));
  ctx.font = `${weight} ${px}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    if (!filled[i] || ch[i] === 32) continue;
    ctx.fillStyle = css(fg[i]);
    ctx.fillText(String.fromCodePoint(ch[i]), x + (c + 0.5) * cw, y + (r + 0.5) * chh + chh * 0.04);
  }
}
