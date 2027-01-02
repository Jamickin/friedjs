// fried-grid.js -- optional addon: a character grid for real-time drawing.
//
// FriedJS's virtual DOM is the wrong tool for a full-screen grid of cells
// that all change sixty times a second (thousands of vnodes built and
// diffed per frame just to recolour text). This addon is the other half: a
// typed-array cell buffer you paint into however you like, a per-cell light
// field, a sub-cell dot layer (Braille), and a canvas renderer that redraws
// only the cells whose (glyph, ink, paper) changed since the last frame --
// a keyed diff, one key per cell.
//
// The grid lives inside an ordinary ui("canvas", { ref }) node: the VDOM
// owns the element, this owns its pixels. Everything except
// createGridRenderer is plain data and runs in Node.
//
// Colours are 0xRRGGBB integers throughout.

// -- colour ------------------------------------------------------------------

// A paper colour meaning "nothing here": a renderer made with { alpha: true }
// clears such a cell instead of filling it, so a grid can lie over another.
export const TRANSPARENT = 0x1000000;
/** The glyph of a cell in whose place small ones stand (see draw's `small`, and fried-fine). */
export const SMALL = 0x10fffd;
const NONE = 0xffffffff;                               // (no glyph: what a renderer remembers of a cell that has yet to be drawn)

export const rgb = (r, g, b) => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
export const hex = (s) => parseInt(s.charAt(0) === "#" ? s.slice(1) : s, 16) & 0xffffff;
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

// Multiply a colour by a light (three floats; 1 = unchanged, above 1 brightens).
export function litColor(c, lr, lg, lb) {
  return (clamp255(((c >> 16) & 255) * lr) << 16) | (clamp255(((c >> 8) & 255) * lg) << 8) | clamp255((c & 255) * lb);
}
export function addColor(a, b) {
  return (clamp255(((a >> 16) & 255) + ((b >> 16) & 255)) << 16) | (clamp255(((a >> 8) & 255) + ((b >> 8) & 255)) << 8) | clamp255((a & 255) + (b & 255));
}
export function scaleColor(c, k) { return litColor(c, k, k, k); }
export function mixColor(a, b, t) {
  const u = 1 - t;
  return (clamp255(((a >> 16) & 255) * u + ((b >> 16) & 255) * t) << 16) | (clamp255(((a >> 8) & 255) * u + ((b >> 8) & 255) * t) << 8) | clamp255((a & 255) * u + (b & 255) * t);
}
// Perceived brightness, 0..1.
export function luma(c) { return (((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114) / 255; }
// Drop the low bits of each channel (bits = how many to keep, 1..8). A light
// that flickers by less than one step then leaves a cell's key unchanged, so
// the renderer skips it.
export function quantize(c, bits) {
  if (bits >= 8) return c;
  const m = (0xff << (8 - bits)) & 0xff;
  return c & ((m << 16) | (m << 8) | m);
}
const cssCache = new Map();
export function cssColor(c) {
  let s = cssCache.get(c);
  if (!s) { if (cssCache.size > 8192) cssCache.clear(); s = "#" + (c & 0xffffff).toString(16).padStart(6, "0"); cssCache.set(c, s); }
  return s;
}
// Pick a glyph from a density ramp (" .:-=+*#%@") by t in 0..1.
export function ramp(chars, t) {
  const n = chars.length;
  return chars.charAt(t <= 0 ? 0 : t >= 1 ? n - 1 : (t * n) | 0);
}

// -- the cell buffer -----------------------------------------------------------

const code = (ch) => (typeof ch === "string" ? ch.codePointAt(0) : ch);

// What would otherwise fail without a word (a blank canvas, black text on
// black) is said on the console, once a page for each thing.
const said = new Set();
function warnOnce(id, text) { if (!said.has(id)) { said.add(id); console.warn("fried-grid: " + text); } }
const badColour = (c) => warnOnce("colour", `a colour here is a number, 0xRRGGBB, and got the text ${JSON.stringify(c)}, which is drawn as black. Write 0xffcc00, or hex("#ffcc00").`);

// Characters that take no room of their own: accents that stand on the letter
// before them, joiners, variation selectors (the U+FE0F after an emoji), soft
// hyphens.
const NO_WIDTH = /[\p{Mn}\p{Me}\u00ad\u200b-\u200f\u2060\ufe00-\ufe0f\ufeff]/u;
/**
 * A text as the grid lays it out: an array of single characters, one a cell.
 * An accent typed apart from its letter is joined to it ("e" + U+0301 is one
 * cell, "é"); what has no width gets no cell. `put` draws exactly these.
 */
export function cellsOf(text) {
  const out = [];
  for (const c of Array.isArray(text) ? text.join("") : String(text)) {
    if (c < "\u00ad" || !NO_WIDTH.test(c)) { out.push(c); continue; }
    if (!out.length) continue;
    const joined = (out[out.length - 1] + c).normalize("NFC");
    if (joined.length === 1) out[out.length - 1] = joined;
  }
  return out;
}

// Whether every character of a text is one cell, as it stands.
function plain(text) {
  if (typeof text !== "string") return false;
  for (let k = 0; k < text.length; k++) if (text.charCodeAt(k) >= 0xad) return false;
  return true;
}

export function createGrid(cols, rows) {
  const n = cols * rows;
  if (!(n >= 0 && Number.isInteger(cols) && Number.isInteger(rows))) {
    const text = `createGrid(${cols}, ${rows}): columns and rows are whole numbers of cells. Round them down: createGrid(Math.floor(width / cellWidth), Math.floor(height / cellHeight)).`;
    if (n < 0 || n === Infinity) throw new RangeError(text);
    warnOnce("size", text);
  }
  const g = {
    cols, rows, n,
    ch: new Uint32Array(n).fill(32),
    fg: new Uint32Array(n),
    bg: new Uint32Array(n),
    inside: (x, y) => x >= 0 && y >= 0 && x < cols && y < rows,
    index: (x, y) => y * cols + x,
    clear(ch = 32, fg = 0, bg = 0) {
      if (typeof fg === "string") badColour(fg); else if (typeof bg === "string") badColour(bg);
      g.ch.fill(code(ch)); g.fg.fill(fg); g.bg.fill(bg);
      return g;
    },
    // bg left undefined keeps the cell's paper.
    set(x, y, ch, fg, bg) {
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && y >= 0 && x < cols && y < rows)) return;
      if (typeof fg === "string") badColour(fg); else if (typeof bg === "string") badColour(bg);
      const i = y * cols + x;
      g.ch[i] = code(ch); g.fg[i] = fg;
      if (bg !== undefined) g.bg[i] = bg;
    },
    // A string along a row, a character a cell (see cellsOf); spaces in it are
    // skipped unless `solid`.
    put(x, y, text, fg, bg, solid = false) {
      let k = 0;
      // (Plain letters are a cell each as they are: no list of them has to be made.)
      if (g.set === g.direct && plain(text)) {
        const row = Math.floor(y);
        if (!(row >= 0 && row < rows)) return;
        if (typeof fg === "string") badColour(fg); else if (typeof bg === "string") badColour(bg);
        for (; k < text.length; k++) {
          const c = text.charCodeAt(k), at = Math.floor(x + k);
          if ((c === 32 && !solid) || !(at >= 0 && at < cols)) continue;
          const i = row * cols + at; g.ch[i] = c; g.fg[i] = fg; if (bg !== undefined) g.bg[i] = bg;
        }
        return;
      }
      for (const c of cellsOf(text)) { if (solid || c !== " ") g.set(x + k, y, c, fg, bg); k++; }
    },
    // A rectangle of one cell: clipped once, then filled a row at a time.
    fill(x, y, w, h, ch, fg, bg) {
      const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(cols, Math.floor(x) + Math.floor(w)), y0 = Math.max(0, Math.floor(y)), y1 = Math.min(rows, Math.floor(y) + Math.floor(h)), c = code(ch);
      if (!(x0 < x1 && y0 < y1)) return;
      if (typeof fg === "string") badColour(fg); else if (typeof bg === "string") badColour(bg);
      for (let yy = y0; yy < y1; yy++) {
        const a = yy * cols + x0, b = yy * cols + x1;
        g.ch.fill(c, a, b); g.fg.fill(fg, a, b);
        if (bg !== undefined) g.bg.fill(bg, a, b);
      }
    },
    copyFrom(o) { g.ch.set(o.ch); g.fg.set(o.fg); g.bg.set(o.bg); return g; },
  };
  // (A renderer that fills the whole grid writes into ch, fg and bg itself as long as `set` is this one: a grid whose `set` does more keeps being asked.)
  return Object.defineProperty(g, "direct", { value: g.set });
}

// How many cells differ between two grids of the same size (what a renderer
// would have to redraw).
export function countDirty(a, b) {
  let d = 0;
  for (let i = 0; i < a.n; i++) if (a.ch[i] !== b.ch[i] || a.fg[i] !== b.fg[i] || a.bg[i] !== b.bg[i]) d++;
  return d;
}

// -- light ------------------------------------------------------------------------
// One RGB float triple per cell. `aspect` is cell height / cell width (about
// 2 for a terminal font), so a "radius" in rows draws round on screen.

export function createLight(cols, rows, aspect = 2) {
  const n = cols * rows;
  const L = {
    cols, rows, n, aspect,
    r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n),
    clear(cr = 0, cg = cr, cb = cr) { L.r.fill(cr); L.g.fill(cg); L.b.fill(cb); return L; },
    add(x, y, cr, cg, cb) {
      x = Math.floor(x); y = Math.floor(y);        // (as the grid does: |= 0 put -0.5 in column 0)
      if (!(x >= 0 && y >= 0 && x < cols && y < rows)) return;
      const i = y * cols + x; L.r[i] += cr; L.g[i] += cg; L.b[i] += cb;
    },
    // A point light at (x, y) cells, reaching `radius` rows, falling off
    // smoothly to nothing at the edge. color is [r, g, b] floats.
    point(x, y, radius, color, power = 1) {
      if (!(radius > 0)) return L;
      const rx = radius * aspect, x0 = Math.max(0, Math.floor(x - rx)), x1 = Math.min(cols - 1, Math.ceil(x + rx));
      const y0 = Math.max(0, Math.floor(y - radius)), y1 = Math.min(rows - 1, Math.ceil(y + radius));
      const inv = 1 / (radius * radius), cr = color[0] * power, cg = color[1] * power, cb = color[2] * power;
      for (let yy = y0; yy <= y1; yy++) {
        const dy = yy + 0.5 - y;
        for (let xx = x0; xx <= x1; xx++) {
          const dx = (xx + 0.5 - x) / aspect, d2 = (dx * dx + dy * dy) * inv;
          if (d2 >= 1) continue;
          const f = (1 - d2) * (1 - d2), i = yy * cols + xx;
          L.r[i] += cr * f; L.g[i] += cg * f; L.b[i] += cb * f;
        }
      }
      return L;
    },
    // A convex four-cornered patch (a window's light on a table).
    quad(pts, color, power = 1) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const cr = color[0] * power, cg = color[1] * power, cb = color[2] * power;
      for (let yy = Math.max(0, Math.floor(y0)); yy <= Math.min(rows - 1, Math.ceil(y1)); yy++) {
        for (let xx = Math.max(0, Math.floor(x0)); xx <= Math.min(cols - 1, Math.ceil(x1)); xx++) {
          const px = xx + 0.5, py = yy + 0.5;
          let sign = 0, inside = true;
          for (let k = 0; k < pts.length; k++) {
            const a = pts[k], c = pts[(k + 1) % pts.length];
            const cross = (c[0] - a[0]) * (py - a[1]) - (c[1] - a[1]) * (px - a[0]);
            if (cross !== 0) { const s = cross > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) { inside = false; break; } }
          }
          if (inside) { const i = yy * cols + xx; L.r[i] += cr; L.g[i] += cg; L.b[i] += cb; }
        }
      }
      return L;
    },
    // Soften: a separable blur, wider across than down by the cell aspect.
    blur(passes = 1) {
      const tmp = L._tmp || (L._tmp = new Float32Array(n));
      for (let p = 0; p < passes; p++) {
        for (const ch of [L.r, L.g, L.b]) {
          for (let y = 0; y < rows; y++) {
            const o = y * cols;
            for (let x = 0; x < cols; x++) {
              const a = ch[o + (x > 1 ? x - 2 : 0)], b = ch[o + (x > 0 ? x - 1 : 0)], c = ch[o + x], d = ch[o + (x < cols - 1 ? x + 1 : x)], e = ch[o + (x < cols - 2 ? x + 2 : cols - 1)];
              tmp[o + x] = (a + 2 * b + 3 * c + 2 * d + e) / 9;
            }
          }
          for (let y = 0; y < rows; y++) {
            const up = (y > 0 ? y - 1 : 0) * cols, o = y * cols, dn = (y < rows - 1 ? y + 1 : y) * cols;
            for (let x = 0; x < cols; x++) ch[o + x] = (tmp[up + x] + 2 * tmp[o + x] + tmp[dn + x]) / 4;
          }
        }
      }
      return L;
    },
  };
  return L;
}

// Light a painted grid into `out`: ink and paper multiplied by the light of
// their cell, then quantized so small changes in light don't dirty the cell.
// `emissive` (optional Uint32Array of colours) is added to the ink after
// lighting: a flame is as bright in the dark as in the light.
export function shade(src, light, out, { bits = 6, emissive = null, paper = 1 } = {}) {
  const { r, g, b } = light;
  for (let i = 0; i < src.n; i++) {
    let fg = litColor(src.fg[i], r[i], g[i], b[i]);
    if (emissive && emissive[i]) fg = addColor(fg, emissive[i]);
    out.ch[i] = src.ch[i];
    out.fg[i] = quantize(fg, bits);
    out.bg[i] = src.bg[i] === TRANSPARENT ? TRANSPARENT : quantize(litColor(src.bg[i], r[i] * paper, g[i] * paper, b[i] * paper), bits);
  }
  return out;
}

// -- sub-cell dots (Braille) -----------------------------------------------------
// Each cell holds 2 x 4 dots, so a dot layer has twice the columns and four
// times the rows of the grid. Dots carry a weight (0..1): how hard the chalk
// was pressed, how worn it is. blit() turns them into Braille glyphs, one per
// cell, inked by the mean weight of the dots that are set. The layer keeps
// the bounds of what was set, so clearing and blitting a few marks on a big
// grid only costs those marks (if you write D.v yourself, call D.touch).

const BRAILLE_BIT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];

export function createDots(cols, rows) {
  const w = cols * 2, h = rows * 4;
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1;          // the bounds of what has been set since the last clear
  const D = {
    cols, rows, w, h,
    v: new Float32Array(w * h),
    clear() {
      for (let y = by0; y <= by1; y++) D.v.fill(0, y * w + bx0, y * w + bx1 + 1);
      bx0 = w; by0 = h; bx1 = -1; by1 = -1;
      return D;
    },
    // Say that dots in this box (dot coordinates, inclusive) were written by hand.
    touch(x0, y0, x1, y1) {
      bx0 = Math.max(0, Math.min(bx0, Math.floor(x0))); by0 = Math.max(0, Math.min(by0, Math.floor(y0)));
      bx1 = Math.min(w - 1, Math.max(bx1, Math.floor(x1))); by1 = Math.min(h - 1, Math.max(by1, Math.floor(y1)));
      return D;
    },
    set(x, y, weight = 1) {
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && y >= 0 && x < w && y < h)) return;
      const i = y * w + x;
      if (weight > D.v[i]) D.v[i] = weight;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    },
    get(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : D.v[y * w + x]; },
    // A line in dot coordinates (floats).
    line(x0, y0, x1, y1, weight = 1) {
      const dx = x1 - x0, dy = y1 - y0, steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5));
      for (let k = 0; k <= steps; k++) D.set(x0 + dx * k / steps, y0 + dy * k / steps, weight);
    },
    // Write the dots into a grid as Braille. colorOf(weight, cx, cy) gives the
    // ink for a cell; cells with no dots are left alone. Returns cells written.
    // `grid` is anything with set(x, y, glyph, color), or just that function.
    blit(grid, colorOf, threshold = 0.05) {
      let written = 0;
      const put = typeof grid === "function" ? grid : (x, y, g, c) => grid.set(x, y, g, c);
      for (let cy = by0 >> 2; cy <= by1 >> 2; cy++) {
        for (let cx = bx0 >> 1; cx <= bx1 >> 1; cx++) {
          let bits = 0, sum = 0, cnt = 0;
          for (let r = 0; r < 4; r++) {
            const o = (cy * 4 + r) * w + cx * 2;
            const a = D.v[o], b = D.v[o + 1];
            if (a > threshold) { bits |= BRAILLE_BIT[r][0]; sum += a; cnt++; }
            if (b > threshold) { bits |= BRAILLE_BIT[r][1]; sum += b; cnt++; }
          }
          if (bits) { put(cx, cy, 0x2800 + bits, colorOf(sum / cnt, cx, cy)); written++; }
        }
      }
      return written;
    },
  };
  return D;
}

// -- sprites in a space of their own ----------------------------------------------
// spriteView({ x, y, w, h, grow?, min?, max?, snap? }, cols, rows)
//   Sprites given in units of their own (a game's base cells, metres,
//   sprite pixels) and a window on them, x, y, w, h in those units, that the
//   whole grid shows. When the grid gets finer or the window narrower (a
//   phone that sees the desk close up) the sprites land where the cells
//   under them now are, and grow with it:
//   grow     how a glyph's size follows the zoom: its scale times
//            (cols / w) ** grow. 0 keeps every glyph one cell big; 1 (the
//            default) grows it as much as the view; between, part of the way
//   min, max the zoom's share of the size held between these (0 and no
//            limit by default), so a far finer grid does not make a glyph
//            enormous
//   snap     0 (the default) places a sprite anywhere; n puts it on a step
//            of 1/n of a cell and its size on a quarter step, for motion
//            that jumps the way 8-bit games move, nothing smooth
// -> { kx, ky, size, place(sprite, out?), back(cellX, cellY) }
//   kx, ky   cells per unit across and down; size the zoom's share of a glyph
//   place    { x, y, scale } in cells, as sprites() takes them without a
//            view (x, y the cell whose middle the glyph's middle is on)
//   back     the other way: a point in cells (renderer.cellAt) to { x, y }
//            in the view's units, for a tap on a sprite
export function spriteView({ x = 0, y = 0, w, h, grow = 1, min = 0, max = Infinity, snap = 0 }, cols, rows) {
  if (!(w > 0) || !(h > 0)) throw new Error("spriteView: w and h must be more than 0");
  const kx = cols / w, ky = rows / h;
  let size = Math.min(max, Math.max(min, Math.pow(kx, grow)));
  // (Snapped to a quarter, but still never past max nor short of min.)
  if (snap > 0) size = Math.max(0.25, Math.min(Math.floor(max * 4) / 4, Math.max(Math.ceil(min * 4) / 4, Math.round(size * 4) / 4)));
  const step = snap > 0 ? (n) => Math.round(n * snap) / snap : (n) => n;
  return {
    kx, ky, size,
    place(s, out = { x: 0, y: 0, scale: 1 }) {
      // (Snapped after the half cell comes off: a step is a cell's middle, not
      // the corner where four cells meet.)
      out.x = step((s.x + 0.5 - x) * kx - 0.5);
      out.y = step((s.y + 0.5 - y) * ky - 0.5);
      out.scale = (s.scale ?? 1) * size;
      return out;
    },
    back(cx, cy) { return { x: x + cx / kx - 0.5, y: y + cy / ky - 0.5 }; },
  };
}

// -- the canvas renderer ------------------------------------------------------------
// createGridRenderer({ canvas, overlay?, font? })
//   canvas   the <canvas> the cells are drawn on
//   overlay  an optional second <canvas> stacked on top, cleared every frame,
//            for sprites: glyphs at fractional cell positions (smooth motion
//            that never dirties the cell layer underneath)
//
//   alpha    true lets cells whose paper is TRANSPARENT show what is behind
//            the canvas (a UI grid over a scene grid)
//   pixels   true draws by writing pixels, not by canvas calls: each glyph
//            is kept once as a mask (which pixels of a cell get ink, and how
//            much), a changed cell is written straight into one ImageData,
//            and each band of changed rows goes to the canvas in one
//            putImageData. What a frame costs is then the pixels that
//            changed. Without it every changed cell is a fillRect and a
//            drawImage, and every (glyph, colour) pair a slot in an atlas:
//            fine for a few hundred cells a frame, slow for thousands (a
//            light that moves over a fine grid). The picture is the same to
//            within a few levels: a browser draws dark text thinner than
//            light text, so a glyph has eight masks, one for each band of
//            ink brightness, each drawn by the browser in a grey that bright.
//
//   fill     how large a glyph is in its cell, 1 by default. A picture made of
//            very small cells reads as solid at about 1.3, where the usual
//            margin round each glyph would leave it dim.
//
// r.resize(cols, rows, cssWidth, cssHeight, dpr)   fit the grid to a box (the
//                    old picture stays, scaled, until the next draw)
// r.draw(grid)       redraw the cells whose key changed; returns how many
// r.scroll(dx, dy)   the whole picture has moved by that many characters (whole
//                    ones; right and down are more): the next draw takes the
//                    characters that only moved from where they were, and draws
//                    the others. A camera that goes right by one says
//                    scroll(-1, 0). Said wrongly it costs time and never a wrong
//                    picture: every character is still compared.
// r.sprites(list, view?)  [{ x, y, ch, color, alpha?, scale?, add?, glow?, edge?, thick? }], x/y in
//                    cells; or, with a view, in the view's own units (see
//                    spriteView below), placed and sized for the grid as it
//                    is now. Returns how many were drawn. `edge` is the colour
//                    of a line round the glyph, for big words over a busy
//                    picture, `thick` how thick it is beside a character's
//                    width (0.15 of the glyph's own). Sprites that follow
//                    one another with the same edge are one word: no letter's
//                    edge lies over the letter before it.
// r.cellAt(clientX, clientY) -> { x, y } in (fractional) cells
// r.invalidate()     force a full redraw next frame; invalidate({ atlas: true })
//                    also draws every glyph afresh. (The renderer does that
//                    itself, and redraws what is on the canvas, whenever a
//                    font finishes loading or the browser wiped the canvas.)
// r.setFont(font, weight?)  draw in another font from now on: every glyph is
//                    drawn afresh in it and the whole grid redrawn (a settings
//                    menu offering fonts). The cell size stays what resize gave.
// r.font             the font it draws in now
// r.destroy()        let go of everything, when its canvas leaves the page
// r.stats            { drawn, cells, atlas }

const BRAILLE_DOT = [[0x01, 0, 0], [0x02, 0, 1], [0x04, 0, 2], [0x40, 0, 3], [0x08, 1, 0], [0x10, 1, 1], [0x20, 1, 2], [0x80, 1, 3]];
// The light border lines and which way their arms run: 1 left, 2 right, 4 up, 8 down, and 16 for a round corner.
const LINE_ARMS = new Map([..."─│┌┐└┘├┤┬┴┼╭╮╰╯"].map((c, i) => [c.codePointAt(0), [3, 12, 10, 9, 6, 5, 14, 13, 11, 7, 15, 26, 25, 22, 21][i]]));
// An ImageData's bytes run R, G, B, A. Read as 32-bit words that is A B G R on
// nearly every machine (the low byte first), and R G B A on the few that put
// the high byte first.
const BYTES_RGBA = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 1;
// Which of eight bands of brightness an ink is in: its luminance worked out
// in linear light and brought back, the way text rasterisers judge it. (BANDS:
// the light each band begins at, so that no cell needs a power worked out.)
const LINEAR = Float32Array.from({ length: 256 }, (_, v) => Math.pow(v / 255, 2.2)), BANDS = Array.from({ length: 8 }, (_, b) => Math.pow(Math.max(0, b * 32 - 0.5) / 255, 2.2));
export function inkBand(c) {
  const y = LINEAR[(c >> 16) & 255] * 0.2126 + LINEAR[(c >> 8) & 255] * 0.7152 + LINEAR[c & 255] * 0.0722;
  let b = y >= BANDS[4] ? 4 : 0;
  if (y >= BANDS[b + 2]) b += 2;
  return y >= BANDS[b + 1] ? b + 1 : b;
}

// The grid for a square (or round) picture `side` CSS pixels across: cells of whole
// screen pixels, exactly twice as tall as wide. Asked for a size that isn't a whole
// number of cells, `resize` rounds a cell's width and its height down each by
// itself, so a circle came out a little narrow or a little flat and short of its
// box. This gives a size that is: as near `side` as cells of about `cell` go.
//   const g = squareGrid(60, 2.4, devicePixelRatio);
//   renderer.resize(g.cols, g.rows, g.side, g.side, ratio);
export function squareGrid(side, cell, ratio = 1, { min = 2, max = Infinity } = {}) {
  const px = side * ratio, even = (n) => Math.max(2, 2 * Math.round(n / 2));
  let cw = Math.max(2, Math.round(cell * ratio));
  if (even(px / cw) > max) cw = Math.ceil(px / max);
  else if (even(px / cw) < min) cw = Math.max(2, Math.floor(px / min));
  const cols = Math.max(min, Math.min(max, even(px / cw)));
  return { cols, rows: cols / 2, side: cols * cw / ratio };
}

// (The default type is fried-look's first font, the look fried games are drawn in.)
const LOOK_FONT = "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";
/** One glyph, in one colour, in the cell whose corner is (x, y) of a 2D canvas context `c`: the cell is w x h pixels, its type px of them high. */
export function drawGlyph(c, ch, x, y, color, { w: cw, h: chh, px: fontPx, font = LOOK_FONT, weight = "400" }) {
  c.fillStyle = cssColor(color);
  if (ch >= 0x2800 && ch <= 0x28ff) {
    // Braille, drawn as real dots so it is crisp whatever the font has.
    const bits = ch - 0x2800, dw = Math.max(1, Math.round(cw * 0.3)), dh = Math.max(1, Math.round(chh * 0.15));
    for (const [bit, dx, dy] of BRAILLE_DOT) {
      if (bits & bit) c.fillRect(x + Math.round(cw * (0.25 + 0.5 * dx) - dw / 2), y + Math.round(chh * (0.125 + 0.25 * dy) - dh / 2), dw, dh);
    }
  } else if (ch === 0x2588) c.fillRect(x, y, cw, chh);
  else if (ch === 0x2580) c.fillRect(x, y, cw, Math.round(chh / 2));
  else if (ch > 0x2580 && ch < 0x2588) { const h = Math.round(chh * (ch - 0x2580) / 8) || 1; c.fillRect(x, y + chh - h, cw, h); }       // ▁▂▃▄▅▆▇
  else if (ch > 0x2588 && ch < 0x2590) c.fillRect(x, y, Math.round(cw * (0x2590 - ch) / 8) || 1, chh);                                   // ▉▊▋▌▍▎▏
  else if (ch === 0x2595) { const w = Math.round(cw / 8) || 1; c.fillRect(x + cw - w, y, w, chh); }
  else if (LINE_ARMS.has(ch)) {
    // A border's lines, drawn to the very edges of the cell: a font's own
    // stop short of them in most sizes, and the border had a gap each row.
    const arms = LINE_ARMS.get(ch), t = Math.max(1, Math.round(fontPx * 0.08)), mx = Math.round((cw - t) / 2), my = Math.round((chh - t) / 2);
    c.globalAlpha = Math.min(1, fontPx * 0.08);          // (thinner than a pixel: fainter, as a font does it)
    if (arms & 16) roundCorner(c, arms, x, y, cw, chh, mx + t / 2, my + t / 2, t, color);
    else if (arms & 3) c.fillRect(arms & 1 ? x : x + mx, y + my, arms & 1 ? (arms & 2 ? cw : mx + t) : cw - mx, t);
    if (arms < 16 && arms & 4) c.fillRect(x + mx, y, t, my);
    if (arms < 16 && arms & 8) c.fillRect(x + mx, y + my + t, t, chh - my - t);
    if ((arms & 3) === 0) c.fillRect(x + mx, y + my, t, t);
    c.globalAlpha = 1;
  } else if (ch === 0x2590) c.fillRect(x + Math.round(cw / 2), y, cw - Math.round(cw / 2), chh);
  else if (ch >= 0x2591 && ch <= 0x2593) { c.globalAlpha = (ch - 0x2590) * 0.25; c.fillRect(x, y, cw, chh); c.globalAlpha = 1; }
  else {
    c.save();
    c.beginPath(); c.rect(x, y, cw, chh); c.clip();
    c.font = `${weight} ${fontPx}px ${font}`;
    c.textAlign = "center"; c.textBaseline = "middle";
    const s = String.fromCodePoint(ch);
    // An emoji or a Chinese character is about two cells wide, and a cell
    // showed the middle of it: it is drawn smaller, to fit the one it has.
    const wide = ch >= 0x1100 ? c.measureText(s) : null;
    if (wide && wide.width > cw * 1.5) c.font = `${weight} ${Math.max(4, Math.floor(fontPx * cw * 1.05 / wide.width))}px ${font}`;
    c.fillText(s, x + cw / 2, y + chh / 2 + chh * 0.04);
    c.restore();
  }
}
// A round corner, whose ends lie just where the lines beside it begin: a font's own sat a pixel off them.
function roundCorner(c, arms, x, y, cw, chh, mx, my, t, color) {
  const side = arms & 1 ? 0 : cw, end = arms & 4 ? 0 : chh, r = Math.min(Math.abs(side - mx), Math.abs(end - my));
  c.save();
  c.beginPath(); c.rect(x, y, cw, chh); c.clip();
  c.strokeStyle = cssColor(color); c.lineWidth = t; c.lineCap = "butt";
  c.beginPath();
  c.moveTo(x + side, y + my);
  c.arcTo(x + mx, y + my, x + mx, y + end, r);
  c.lineTo(x + mx, y + end);
  c.stroke();
  c.restore();
}
export function createGridRenderer({ canvas, overlay = null, font: font0 = LOOK_FONT, weight: weight0 = "400", makeCanvas = null, alpha = false, pixels = false, fill = 1, fonts = undefined }) {
  if (!canvas || typeof canvas.getContext !== "function") throw new TypeError("createGridRenderer({ canvas }): canvas must be the <canvas> element itself, and got " + (canvas === null ? "null" : typeof canvas) + ". Make the renderer once the element is on the page: ui(\"canvas\", { ref: (el) => { if (el && !renderer) renderer = createGridRenderer({ canvas: el }); } }).");
  let font = font0, weight = weight0;
  const newCanvas = makeCanvas || (() => document.createElement("canvas"));
  const ctx = canvas.getContext("2d", { alpha });
  const octx = overlay ? overlay.getContext("2d") : null;
  let cols = 0, rows = 0, cw = 0, chh = 0, dpr = 1, fontPx = 0;
  let pCh = null, pFg = null, pBg = null, full = true, shown = false, painted = false;   // (shown: a grid was drawn at this size; painted: at any)
  let goX = 0, goY = 0;                              // (how far the picture has moved since it was drawn, in characters: see scroll)
  let turned = Infinity;                             // (pixels: how many cells the last draw that was told of a move found changed)
  let todo = null, slotAt = null;                    // the cells changed this frame, and each one's place in the atlas
  let atlas = null, actx = null, slots = new Map(), perRow = 0, atlasRows = 0, capacity = 0;
  const fresh = [];                                  // (the changed cells whose glyph is not in the atlas yet)
  // (pixels: the picture, its pixels as 32-bit words, each glyph's mask, the
  // small canvas a glyph is drawn on to get its mask, and the cells changed
  // in each row this frame.)
  let img = null, px = null, mctx = null, rowLo = null, rowHi = null, runs = null;
  // (A size glyphs are drawn in: a cell's, and its masks; and those of the small ones, see SMALL, with what each showed last.)
  const nearby = () => (pixels ? new Array(1024).fill(undefined) : []);
  let size = { w: 0, h: 0, px: 0, masks: new Map(), near: nearby() }, small = null;
  const stats = { drawn: 0, cells: 0, atlas: 0 };

  // A canvas done with gives its memory back now: left to the garbage collector
  // it may be held for a long while (a phone counts it against the page).
  function letGo(c) { if (c) c.width = c.height = 0; }

  function buildAtlas() {
    letGo(atlas); atlas = actx = null; atlasRows = 0; slots = new Map();
    if (mctx) letGo(mctx.canvas);
    size = { w: cw, h: chh, px: fontPx, masks: new Map(), near: nearby() }; if (small) small = { ...small, sizes: smallSizes(small.per) };
    if (!cw || !chh) return;
    if (pixels) {
      img = ctx.createImageData(cols * cw, rows * chh); px = new Uint32Array(img.data.buffer);
      const m = newCanvas(); m.width = cw; m.height = chh;
      mctx = m.getContext("2d", { willReadFrequently: true });
      rowLo = new Int32Array(rows); rowHi = new Int32Array(rows); runs = new Int32Array(2 * cols);
      return;
    }
    // The most the atlas may ever hold: four times what the grid shows, or four
    // megabytes of glyphs if that is more, and never past 2048 x 2048 pixels (64 glyphs, if they are huge). (A
    // scene that gives every cell a new colour each frame fills whatever it is
    // given, and four grids' worth serves it as well as all of it did.)
    const across = Math.floor(2048 / cw), down = Math.floor(2048 / chh);
    capacity = Math.max(1, Math.min(Math.max(8, across) * Math.max(8, down), Math.max(4 * cols * rows, Math.floor(1048576 / (cw * chh)))));
    perRow = Math.max(1, Math.min(across, Math.ceil(Math.sqrt(capacity * chh / cw))));
  }

  // Room in the atlas for `count` glyphs. It begins at about 256 x 256 pixels
  // and gets taller as glyphs come: most grids show a few dozen, and a sheet
  // of 2048 x 2048 for each was 16 MB a grid. A row holds the same number
  // whatever its height, so every glyph stays where it was.
  function atlasFor(count) {
    const need = Math.ceil(count / perRow);
    if (need <= atlasRows) return;
    atlasRows = Math.min(Math.ceil(capacity / perRow), Math.max(need, atlasRows * 2, Math.ceil(65536 / (perRow * cw * chh))));
    const taller = newCanvas(); taller.width = perRow * cw; taller.height = atlasRows * chh;
    actx = taller.getContext("2d");
    if (atlas) { actx.drawImage(atlas, 0, 0); letGo(atlas); }
    atlas = taller;
  }

  function resize(c, r, cssW, cssH, ratio = 1) {
    dpr = ratio;
    // (A hair is added before flooring: a size worked out as cells times
    // whole pixels must not come back one pixel short.)
    const ncw = Math.max(2, Math.floor(cssW * dpr / c + 1e-6)), nch = Math.max(2, Math.floor(cssH * dpr / r + 1e-6));
    // (The size on the page first: zooming the browser changes it and dpr by
    // the same factor, so the cells stay the same number of device pixels.)
    for (const cv of overlay ? [canvas, overlay] : [canvas]) if (cv.style) { cv.style.width = (c * ncw / dpr) + "px"; cv.style.height = (r * nch / dpr) + "px"; }
    if (c === cols && r === rows && ncw === cw && nch === chh) return false;
    if (c * ncw * r * nch > 16777216) warnOnce("huge", `a canvas of ${c * ncw} x ${r * nch} pixels (${c} x ${r} cells) is more than an iPhone will draw (16.7 million), and past 65,535 a side no browser does: it stays blank, with no error. Make the grid the size of the screen and draw the part of the picture that shows.`);
    // A canvas is wiped when its size changes. The picture is put back, its
    // cells at their new size, so that the page doesn't blink between this and
    // the next draw (a phone turned, an address bar sliding away).
    let keep = null;
    if (painted && canvas.width > 0 && canvas.height > 0) {
      keep = newCanvas(); keep.width = canvas.width; keep.height = canvas.height;
      keep.getContext("2d").drawImage(canvas, 0, 0);
    }
    const kw = cols * ncw, kh = rows * nch;
    cols = c; rows = r; cw = ncw; chh = nch;
    fontPx = Math.max(4, Math.floor(Math.min(chh * 0.86, cw * 1.72) * fill));
    for (const cv of overlay ? [canvas, overlay] : [canvas]) {
      cv.width = cols * cw; cv.height = rows * chh;
    }
    pCh = new Uint32Array(cols * rows); pFg = new Uint32Array(cols * rows); pBg = new Uint32Array(cols * rows);
    todo = new Int32Array(cols * rows); slotAt = new Int32Array(cols * rows);
    if (keep) { ctx.drawImage(keep, 0, 0, kw, kh); letGo(keep); }
    full = true; shown = false;
    buildAtlas();
    return true;
  }

  // A glyph in one colour, drawn once into its slot of the atlas and blitted from then on.
  function inkSlot(s, ch, color) {
    const x = (s % perRow) * cw, y = Math.floor(s / perRow) * chh;
    actx.clearRect(x, y, cw, chh);
    inkGlyph(actx, ch, x, y, color);
  }

  const inkGlyph = (c, ch, x, y, color, cw = size.w, chh = size.h, fontPx = size.px) => drawGlyph(c, ch, x, y, color, { w: cw, h: chh, px: fontPx, font, weight });

  // (pixels) A glyph's mask: the pixels of a cell that get ink (`at`, counted
  // from the cell's first pixel in the picture) and how much each gets (`much`,
  // 1..255), those that get all of it first (`solid` of them), drawn once and
  // read back. null for a glyph with no ink at all. A
  // browser gives dark text less ink than light text (at five pixels, white gets
  // twice what black does), so a glyph drawn as text has a mask for each of
  // eight bands of ink brightness, drawn in a grey of that brightness.
  function maskOf(ch, ink, of) {
    // (Nearly every character is one of ASCII's: those have a list of their own, which is quicker than the map.)
    if (ch < 128) { const m = of.near[ch << 3 | inkBand(ink)]; if (m !== undefined) return m; }
    const shape = (ch >= 0x2800 && ch <= 0x28ff) || (ch >= 0x2580 && ch <= 0x2593) || ch === 0x2595 || (ch >= 0x2500 && ch < 0x2580 && LINE_ARMS.has(ch)), band = shape ? 7 : inkBand(ink), key = ch * 8 + band;
    const m = of.masks.get(key);
    return m !== undefined ? m : makeMask(ch, band, key, of);
  }
  function makeMask(ch, band, key, { w: cw, h: chh, px: fontPx, masks, near }) {
    if (masks.size >= 16384) { masks.clear(); near.fill(undefined); }
    mctx.clearRect(0, 0, cw, chh);
    const v = band << 5 | band << 2 | band >> 1;
    inkGlyph(mctx, ch, 0, 0, v << 16 | v << 8 | v, cw, chh, fontPx);
    const d = mctx.getImageData(0, 0, cw, chh).data, n = cw * chh;
    let k = 0, solid = 0;
    for (let i = 0; i < n; i++) { const a = d[i * 4 + 3]; if (a) k++; if (a === 255) solid++; }
    const m = k ? { at: new Uint32Array(k), much: new Uint8Array(k), solid } : null;
    for (let i = 0, j = 0, z = solid; i < n && k; i++) { const a = d[i * 4 + 3]; if (a) { const q = a === 255 ? j++ : z++; m.at[q] = Math.floor(i / cw) * cols * size.w + i % cw; m.much[q] = a; } }
    masks.set(key, m);
    if (ch < 128) near[ch << 3 | band] = m;
    return m;
  }

  // (pixels) A paper colour as a word of the picture.
  const wordOf = (b) => (b === TRANSPARENT ? 0 : BYTES_RGBA ? ((b & 0xffffff) << 8 | 255) >>> 0 : (0xff000000 | (b & 255) << 16 | (b & 0xff00) | (b >> 16) & 255) >>> 0);
  // (pixels) One glyph's ink into the picture, over the paper that lies there already: only the pixels that get any,
  // which for most glyphs is a small part of the cell.
  function inkCell(out, o, c, f, b, of) {
    const mask = maskOf(c, f, of);
    if (mask === null) return;
    const at = mask.at, much = mask.much, solid = mask.solid, n = at.length, fr = (f >> 16) & 255, fgn = (f >> 8) & 255, fb = f & 255;
    const word = BYTES_RGBA ? (f << 8 | 255) : 0xff000000 | fb << 16 | fgn << 8 | fr;
    for (let k = 0; k < solid; k++) out[o + at[k]] = word;
    if (b === TRANSPARENT) {                                 // (ink over nothing: its own alpha)
      const bare = BYTES_RGBA ? f << 8 : fb << 16 | fgn << 8 | fr;
      for (let k = solid; k < n; k++) { const a = much[k]; out[o + at[k]] = bare | (BYTES_RGBA ? a : a << 24); }
      return;
    }
    const br = (b >> 16) & 255, bgn = (b >> 8) & 255, bb = b & 255, dr = fr - br, dg = fgn - bgn, db = fb - bb;
    // Each channel is paper + (ink - paper) * a / 255, rounded. Ink that is nowhere darker than its paper (most of any
    // picture on a dark ground) takes red and blue in one sum and green in another, sixteen bits apart, and is added on.
    if (dr >= 0 && dg >= 0 && db >= 0 && !BYTES_RGBA) {
      const under = wordOf(b) | 0, two = db << 16 | dr;
      for (let k = solid; k < n; k++) {
        const a = much[k], x = Math.imul(two, a) + 0x800080 | 0, y = dg * a + 128;
        out[o + at[k]] = under + ((x + (x >>> 8 & 0xff00ff)) >>> 8 & 0xff00ff) + (y + (y >> 8) & 0xff00);
      }
      return;
    }
    // Ink that is nowhere brighter than its paper (on a sheet of paper): the same way, taken off. (Cut off at the dot and
    // not rounded, as it always was: hence the one more in every sum, and given back where there was anything to take.)
    if (dr <= 0 && dg <= 0 && db <= 0 && !BYTES_RGBA) {
      const under = wordOf(b) | 0, two = -db << 16 | -dr;
      for (let k = solid; k < n; k++) {
        const a = much[k], x = Math.imul(two, a) + 0x810081 | 0, e = (x + (x >>> 8 & 0xff00ff)) >>> 8 & 0xff00ff, y = a * -dg + 129, g = y + (y >> 8) >> 8;
        out[o + at[k]] = under - e + (e + 0xff00ff >>> 8 & 0x10001) - (g > 0 ? g - 1 << 8 : 0);
      }
      return;
    }
    for (let k = solid; k < n; k++) {
      const a = much[k], r = br + ((dr * a + 127) / 255 | 0), g = bgn + ((dg * a + 127) / 255 | 0), bl = bb + ((db * a + 127) / 255 | 0);
      out[o + at[k]] = BYTES_RGBA ? r << 24 | g << 16 | bl << 8 | 255 : 0xff000000 | bl << 16 | g << 8 | r;
    }
  }
  // (pixels) A box of the picture in one colour. (Asking the browser to fill a few pixels costs more than writing them.)
  function lay(out, o, wide, high, W, word) {
    if (wide > 40) { for (let l = 0; l < high; l++, o += W) out.fill(word, o, o + wide); return; }
    for (let l = 0; l < high; l++, o += W) for (let k = o, end = o + wide; k < end; k++) out[k] = word;
  }

  // (pixels) per x per small characters in a cell: where each begins, and the sizes that come of it (a cell of 13 pixels is 4, 4 and 5).
  const edge = (k, per, of) => Math.round(k * of / per);
  function smallSizes(per) {
    const kinds = new Map();
    return Array.from({ length: per * per }, (_, k) => {
      const kx = k % per, ky = Math.floor(k / per), x = edge(kx, per, cw), y = edge(ky, per, chh), w = edge(kx + 1, per, cw) - x, h = edge(ky + 1, per, chh) - y, name = w + "x" + h;
      if (!kinds.has(name)) kinds.set(name, { w, h, px: Math.max(4, Math.floor(Math.min(h * 0.86, w * 1.72) * fill)), masks: new Map(), near: nearby() });
      return { x, y, of: kinds.get(name) };
    });
  }
  // Whether the small characters of cell (cx, cy) are others than were drawn there; they are taken over.
  function smallChanged(from, cx, cy) {
    const { per, ch, fg, bg } = small, g = from.grid, wide = cols * per, x = (cx - from.x) * per, y = (cy - from.y) * per;
    let other = false;
    for (let r = 0; r < per; r++) for (let k = 0, i = (cy * per + r) * wide + cx * per, j = (y + r) * g.cols + x; k < per; k++, i++, j++) if (ch[i] !== g.ch[j] || fg[i] !== g.fg[j] || bg[i] !== g.bg[j]) { ch[i] = g.ch[j]; fg[i] = g.fg[j]; bg[i] = g.bg[j]; other = true; }
    return other;
  }
  // The small characters of one cell, whose own paper (that of the first of them) lies there already.
  function inkSmall(o, cx, cy, W) {
    const { per, ch, fg, bg, sizes } = small, first = (cy * per * cols + cx) * per;
    for (let r = 0, k = 0; r < per; r++) for (let q = 0; q < per; q++, k++) {
      const i = first + r * cols * per + q, { x, y, of } = sizes[k], c = ch[i], f = fg[i], b = bg[i], at = o + y * W + x;
      if (b !== bg[first]) lay(px, at, of.w, of.h, W, wordOf(b));
      if (c !== 32 && c !== 0x2800 && f !== b) inkCell(px, at, c, f, b, of);
    }
  }

  // Whether the small characters due in cell (cx, cy) are those drawn last in cell (sx, sy).
  function smallFrom(from, cx, cy, sx, sy) {
    const { per, ch, fg, bg } = small, g = from.grid, wide = cols * per, x = (cx - from.x) * per, y = (cy - from.y) * per;
    for (let r = 0; r < per; r++) for (let k = 0, i = (sy * per + r) * wide + sx * per, j = (y + r) * g.cols + x; k < per; k++, i++, j++) if (ch[i] !== g.ch[j] || fg[i] !== g.fg[j] || bg[i] !== g.bg[j]) return false;
    return true;
  }

  /**
   * The picture has moved by whole characters (right and down are more; several calls before a draw add up). What only
   * moved is taken at the next draw from where it was drawn, where that is less work than drawing it.
   */
  function scroll(dx, dy = 0) {
    if (!Number.isInteger(dx) || !Number.isInteger(dy)) { warnOnce("scroll", `scroll(${dx}, ${dy}): a picture moves by whole characters. It is drawn as if this had not been said. Slide the canvas itself for less than one (fried-layer does).`); return; }
    goX += dx; goY += dy;
  }
  // The rows of a list that is `w` wide and `h` high, moved by (dx, dy). What came in gets `gone`.
  function move(a, w, h, dx, dy, gone) {
    const to = Math.max(0, dx), from = Math.max(0, -dx), n = w - Math.abs(dx);
    for (let k = 0; k < h; k++) {
      const y = dy > 0 ? h - 1 - k : k, o = y * w, was = (y - dy) * w;      // (from the end it moves to, so that no row is written over before it was read)
      if (y - dy < 0 || y - dy >= h) { a.fill(gone, o, o + w); continue; }
      a.copyWithin(o + to, was + from, was + from + n);
      if (dx) a.fill(gone, dx > 0 ? o : o + n, dx > 0 ? o + dx : o + w);
    }
  }
  // (pixels) Which cells of row `cy` show something else than they should: the first and the last of them in rowLo and
  // rowHi, and how many have ink to draw. (Small characters aren't looked at here: a cell of them counts as one.)
  function rowChanged({ ch, fg, bg }, cy) {
    let lo = cols, hi = -1, busy = 0;
    for (let cx = 0, i = cy * cols; cx < cols; cx++, i++) {
      const c = ch[i];
      if (c === pCh[i] && c !== SMALL && fg[i] === pFg[i] && bg[i] === pBg[i]) continue;
      if (hi < 0) lo = cx;
      hi = cx;
      if (c !== 32) busy++;
    }
    rowLo[cy] = lo; rowHi[cy] = hi;
    return busy;
  }

  // (pixels) What of row `cy`, from cell `a` to cell `b`, is in the picture already, (dx, dy) further back, is copied from
  // there, a run of cells at a time, and remembered as drawn; how many. A cell that shows what it should is left alone,
  // so what goes up to the canvas is what changed on it, as without scroll(). `inside`: whether small characters stand in
  // a cell. The rows are done from the end they move to: none is written over before it was read.
  function slideRow(grid, fine, inside, cy, a, b, dx, dy) {
    const { ch, fg, bg } = grid, W = cols * cw, sy = cy - dy, near = Math.ceil(160 / cw);   // (over so few cells one longer copy is less work than two)
    if (sy < 0 || sy >= rows) return 0;
    let n = 0, first = -1, last = -1, ink = false, found = 0;
    for (let cx = Math.max(a, dx), end = Math.min(b + 1, cols + dx); cx <= end; cx++) {
      let there = false, other = false, c = 0;
      if (cx < end) {
        const i = cy * cols + cx, j = sy * cols + cx - dx, f = fg[i], p = bg[i];
        c = ch[i];
        if (c === SMALL) { there = pCh[j] === c && inside(cx, cy) && inside(cx - dx, sy) && smallFrom(fine, cx, cy, cx - dx, sy); other = there && !(pCh[i] === c && smallFrom(fine, cx, cy, cx, cy)); }
        else { there = c === pCh[j] && f === pFg[j] && p === pBg[j]; other = there && (c !== pCh[i] || f !== pFg[i] || p !== pBg[i]); }
      }
      if (there && !other) continue;
      if (first >= 0 && (!there || cx - last > near)) { if (ink) { runs[n++] = first; runs[n++] = last; } first = -1; ink = false; }      // (bare paper is as soon filled as copied)
      if (other) { if (first < 0) first = cx; last = cx; ink ||= c !== 32 && c !== 0x2800; }
    }
    for (let k = 0; k < n; k += 2) {
      const at = dx > 0 ? n - 2 - k : k, from = runs[at], to = runs[at + 1], wide = (to - from + 1) * cw;
      for (let l = 0, o = cy * chh * W + from * cw, was = sy * chh * W + (from - dx) * cw; l < chh; l++, o += W, was += W) px.copyWithin(o, was, was + wide);
      for (let cx = from, i = cy * cols + from; cx <= to; cx++, i++) if ((pCh[i] = ch[i]) === SMALL) smallChanged(fine, cx, cy); else { pFg[i] = fg[i]; pBg[i] = bg[i]; }
      if (from < rowLo[cy]) rowLo[cy] = from;
      if (to > rowHi[cy]) rowHi[cy] = to;
      found += to - from + 1;
    }
    return found;
  }

  // (not pixels) Moves what is on the canvas, and what is remembered of it, by (dx, dy): only where that saves drawing a
  // fourth of the cells, since the whole canvas is copied for it.
  function slideCanvas({ ch, fg, bg }, dx, dy) {
    let less = 0;
    for (let cy = 0, i = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++, i++) {
      if (ch[i] !== pCh[i] || fg[i] !== pFg[i] || bg[i] !== pBg[i]) less++;
      const x = cx - dx, y = cy - dy, j = y * cols + x;
      if (x < 0 || x >= cols || y < 0 || y >= rows || ch[i] !== pCh[j] || fg[i] !== pFg[j] || bg[i] !== pBg[j]) less--;
    }
    if (less * 4 < cols * rows) return;
    move(pCh, cols, rows, dx, dy, NONE); move(pFg, cols, rows, dx, dy, 0); move(pBg, cols, rows, dx, dy, 0);
    // (Nothing of the old picture may show through where paper is see-through, so there it takes the canvas's place whole.)
    ctx.globalCompositeOperation = alpha ? "copy" : "source-over";
    ctx.drawImage(canvas, dx * cw, dy * chh);
    ctx.globalCompositeOperation = "source-over";
  }

  // (pixels) Changed cells are written into the picture, a row at a time: their
  // paper first, a run of cells of one colour at once, then the ink. Then each
  // band of rows that changed goes to the canvas at once.
  function drawPixels(grid, fine) {
    const { ch, fg, bg } = grid, w = cw, h = chh, W = cols * w, out = px, wasCh = pCh, wasFg = pFg, wasBg = pBg, wide = cols, all = full, list = todo, of = size;      // (by names of its own: what lies in the renderer is fetched anew for each cell)
    if (fine && !(fine.per > 1 && fine.grid && cw >= fine.per && chh >= fine.per)) fine = null;
    if (fine && (!small || small.per !== fine.per || small.ch.length !== cols * rows * fine.per ** 2)) { const n = cols * rows * fine.per ** 2; small = { per: fine.per, ch: new Uint32Array(n), fg: new Uint32Array(n), bg: new Uint32Array(n), sizes: smallSizes(fine.per) }; }
    const y2 = fine ? fine.y + fine.grid.rows / fine.per : 0, x2 = fine ? fine.x + fine.grid.cols / fine.per : 0;
    // (Worth it only where much changes: a sheet that is nearly bare is drawn sooner than looked through, and so is one
    // where next to nothing of the first eighth was found again, since it is lit anew each time or moved some other way.)
    const dx = goX, dy = goY;
    let slid = !full && (dx !== 0 || dy !== 0) && Math.abs(dx) < cols && Math.abs(dy) < rows && turned * 32 > cols * rows, sought = 0, found = 0;
    const inside = (cx, cy) => !!fine && cx >= fine.x && cy >= fine.y && cx < x2 && cy < y2;
    goX = goY = 0;
    let drawn = 0, y0 = rows, y1 = -1;
    for (let k = 0, up = slid && dy > 0; k < rows; k++) {
      const cy = up ? rows - 1 - k : k, top = cy * chh * W, was = drawn;
      let lo = cols, hi = -1, a = 0, end = cols;
      if (slid) {
        const busy = rowChanged(grid, cy);
        a = rowLo[cy]; end = rowHi[cy] + 1; rowLo[cy] = cols; rowHi[cy] = -1;
        if (!end) continue;
        if (busy * 48 >= cols) {                             // (a character or two are drawn sooner than looked for)
          sought += end - a; found += slideRow(grid, fine, inside, cy, a, end - 1, dx, dy);
          if (sought * 8 > cols * rows && found * 8 < sought) slid = false;
        }
        lo = rowLo[cy]; hi = rowHi[cy];
      }
      let from = -1, paper = 0;                              // (the run of changed cells in hand: where it began and its colour)
      for (let cx = a, i = cy * wide + a; cx < end; cx++, i++) {
        const c = ch[i], f = fg[i], p = bg[i];
        let b = p, same = c === wasCh[i] && f === wasFg[i] && p === wasBg[i] && !all;
        if (c === SMALL && fine && cx >= fine.x && cy >= fine.y && cx < x2 && cy < y2) {
          same = !(smallChanged(fine, cx, cy) || all || wasCh[i] !== SMALL);
          if (!same) { wasCh[i] = c; b = small.bg[(cy * fine.per * cols + cx) * fine.per]; }
        } else if (!same) { wasCh[i] = c; wasFg[i] = f; wasBg[i] = p; }
        if (same) { if (from >= 0) { lay(out, top + from * w, (cx - from) * w, h, W, wordOf(paper)); from = -1; } continue; }
        list[drawn++] = i; if (cx < lo) lo = cx; if (cx > hi) hi = cx;
        if (from < 0) { from = cx; paper = b; } else if (b !== paper) { lay(out, top + from * w, (cx - from) * w, h, W, wordOf(paper)); from = cx; paper = b; }
      }
      if (from >= 0) lay(out, top + from * w, (end - from) * w, h, W, wordOf(paper));
      for (let k = was, first = cy * wide; k < drawn; k++) { const j = list[k], c = ch[j], f = fg[j], b = bg[j], o = top + (j - first) * w; if (c === SMALL) { if (fine) inkSmall(o, j - first, cy, W); } else if (c !== 32 && c !== 0x2800 && f !== b) inkCell(out, o, c, f, b, of); }
      rowLo[cy] = lo; rowHi[cy] = hi;
      if (hi >= 0) { if (cy < y0) y0 = cy; if (cy > y1) y1 = cy; }
    }
    // Rows that changed and lie together go up together.
    for (let cy = y0; cy <= y1; cy++) {
      if (rowHi[cy] < 0) continue;
      let lo = rowLo[cy], hi = rowHi[cy], end = cy;
      while (end + 1 <= y1 && rowHi[end + 1] >= 0) { end++; if (rowLo[end] < lo) lo = rowLo[end]; if (rowHi[end] > hi) hi = rowHi[end]; }
      ctx.putImageData(img, 0, 0, lo * cw, cy * chh, (hi - lo + 1) * cw, (end - cy + 1) * chh);
      cy = end;
    }
    full = false;
    if (dx || dy) turned = drawn + found;
    stats.drawn = drawn; stats.cells = cols * rows; stats.atlas = size.masks.size;
    return drawn;
  }

  /** small: { per, grid, x, y }, what the cells that hold SMALL show: per x per characters each, from a grid whose corner is cell (x, y). */
  function draw(grid, { small: fine = null } = {}) {
    if (!pCh || grid.cols !== cols || grid.rows !== rows) {
      if (!pCh) warnOnce("resize", "draw() before resize(): nothing is drawn until the renderer knows its size. Call renderer.resize(grid.cols, grid.rows, cssWidth, cssHeight, devicePixelRatio) first, and again whenever the size changes.");
      else if (cols) warnOnce("match", `draw() was given a grid of ${grid.cols} x ${grid.rows} cells, and the renderer was last resized to ${cols} x ${rows}: nothing was drawn. Make both from the same columns and rows.`);
      return 0;
    }
    shown = painted = true;
    if (pixels) return drawPixels(grid, fine);
    if (fine && fine.per > 1) warnOnce("small", "draw(grid, { small }): only a renderer with `pixels: true` draws small characters. Their cells stay empty.");
    if (fresh.length) { fresh.length = 0; buildAtlas(); }      // (the last draw threw part way, a glyph that is no character: start afresh)
    const dx = goX, dy = goY;
    goX = goY = 0;
    if (!full && (dx || dy) && Math.abs(dx) < cols && Math.abs(dy) < rows) slideCanvas(grid, dx, dy);
    const { ch, fg, bg } = grid;
    let drawn = 0;
    // The paper first, a run of cells at a time (a whole changed row of one
    // colour is one call), and the changed cells noted.
    for (let cy = 0, i = 0; cy < rows; cy++) {
      let from = -1, paper = -1;                     // the run in hand: where it began, its colour
      for (let cx = 0; cx <= cols; cx++) {
        let b = -1;
        if (cx < cols) {
          const c = ch[i], f = fg[i], p = bg[i];
          if (full || c !== pCh[i] || f !== pFg[i] || p !== pBg[i]) { pCh[i] = c; pFg[i] = f; pBg[i] = p; todo[drawn++] = i; b = p; }
          i++;
        }
        if (b === paper) continue;
        if (paper === TRANSPARENT) ctx.clearRect(from * cw, cy * chh, (cx - from) * cw, chh);
        else if (paper >= 0) { ctx.fillStyle = cssColor(paper); ctx.fillRect(from * cw, cy * chh, (cx - from) * cw, chh); }
        from = cx; paper = b;
      }
    }
    // Then the glyphs. Every one of them is put in the atlas before any is
    // taken out of it: a browser copies a whole canvas that is written to
    // again after it was drawn from, so taking turns cost a copy a glyph.
    let done = 0;
    const blit = (upTo) => {
      if (fresh.length) {
        atlasFor(slots.size);
        for (const k of fresh) inkSlot(slotAt[k], ch[todo[k]], fg[todo[k]]);
        fresh.length = 0;
      }
      for (; done < upTo; done++) {
        const i = todo[done], s = slotAt[done];
        if (s >= 0) ctx.drawImage(atlas, (s % perRow) * cw, Math.floor(s / perRow) * chh, cw, chh, (i % cols) * cw, ((i / cols) | 0) * chh, cw, chh);
      }
    };
    for (let k = 0; k < drawn; k++) {
      const i = todo[k], c = ch[i], f = fg[i];
      if (c === 32 || c === 0x2800 || c === SMALL || f === bg[i]) { slotAt[k] = -1; continue; }
      const key = c * 16777216 + f;
      let s = slots.get(key);
      if (s === undefined) {
        if (slots.size >= capacity) { blit(k); slots = new Map(); actx.clearRect(0, 0, atlas.width, atlas.height); }
        slots.set(key, s = slots.size);
        fresh.push(k);
      }
      slotAt[k] = s;
    }
    blit(drawn);
    full = false;
    stats.drawn = drawn; stats.cells = cols * rows; stats.atlas = slots.size;
    return drawn;
  }

  // What is on the canvas now, drawn again: an app that draws only when
  // something changes would otherwise keep the old glyphs, or a blank canvas,
  // until it next did. (The next draw still redraws every cell.)
  function again() {
    full = true; goX = goY = 0;
    if (!cw) return;
    buildAtlas();
    if (shown) { draw({ cols, rows, ch: pCh, fg: pFg, bg: pBg }, small ? { small: { per: small.per, x: 0, y: 0, grid: { cols: cols * small.per, rows: rows * small.per, ch: small.ch, fg: small.fg, bg: small.bg } } } : {}); full = true; }
  }

  function sprites(list, view) {
    if (!octx) { if (list.length) warnOnce("overlay", "sprites() needs a second canvas over the first: createGridRenderer({ canvas, overlay }). Nothing was drawn."); return 0; }
    octx.clearRect(0, 0, overlay.width, overlay.height);
    octx.textAlign = "center"; octx.textBaseline = "middle";
    const v = view ? spriteView(view, cols, rows) : null, at = { x: 0, y: 0, scale: 1 };
    let lastFont = "", drawn = 0;
    // (`line`: its edge, and not itself.)
    const one = (s, line) => {
      if ((s.alpha !== undefined && s.alpha <= 0) || s.scale <= 0) return 0;
      const p = v ? v.place(s, at) : s, scale = p.scale ?? 1;
      // (One that lies wholly off the grid, as far as its glyph reaches, is not drawn.)
      const reach = scale * 0.5 + 1;
      if (v && (p.x + 0.5 < -reach || p.y + 0.5 < -reach || p.x + 0.5 > cols + reach || p.y + 0.5 > rows + reach)) return 0;
      const px = Math.max(1, Math.round(fontPx * scale)), f = `${weight} ${px}px ${font}`;
      if (f !== lastFont) { octx.font = f; lastFont = f; }
      octx.globalAlpha = s.alpha === undefined ? 1 : s.alpha;
      if (line) {
        octx.globalCompositeOperation = "source-over"; octx.shadowBlur = 0;
        octx.strokeStyle = cssColor(s.edge); octx.lineJoin = "round"; octx.lineWidth = Math.max(2, 2 * (s.thick === undefined ? 0.15 * scale : s.thick) * cw);
        octx.strokeText(s.ch, (p.x + 0.5) * cw, (p.y + 0.5) * chh + chh * 0.04);
        return 0;
      }
      octx.globalCompositeOperation = s.add ? "lighter" : "source-over";
      octx.fillStyle = cssColor(s.color);
      if (s.glow) { octx.shadowColor = cssColor(s.color); octx.shadowBlur = s.glow * dpr; } else if (octx.shadowBlur) octx.shadowBlur = 0;
      octx.fillText(s.ch, (p.x + 0.5) * cw, (p.y + 0.5) * chh + chh * 0.04);
      return 1;
    };
    for (let i = 0; i < list.length; i++) {
      const { edge } = list[i];
      if (edge === undefined || edge === null) { drawn += one(list[i], false); continue; }
      let end = i;
      while (end < list.length && list[end].edge === edge) one(list[end++], true);
      for (; i < end; i++) drawn += one(list[i], false);
      i--;
    }
    octx.globalAlpha = 1; octx.shadowBlur = 0; octx.globalCompositeOperation = "source-over";
    return drawn;
  }

  // A web font arrives when it is first asked for, which is after the first
  // glyphs were drawn in whatever stood in for it; and document.fonts.ready
  // resolved long before, when nothing was loading yet. A glyph is drawn
  // once and kept, so those would stay in the stand-in font for good, beside
  // later ones in the real font. Whenever a font finishes loading, every
  // glyph is drawn afresh. (`fonts`: the FontFaceSet to listen to; the
  // document's own by default, null for none.)
  const fontSet = fonts === undefined ? (typeof document !== "undefined" ? document.fonts : null) : fonts;
  if (fontSet && typeof fontSet.addEventListener === "function") fontSet.addEventListener("loadingdone", again);
  // A browser may take a canvas's memory away (a phone short of it, a tab left
  // in the background, a graphics driver that restarts) and give it back blank.
  const listens = typeof canvas.addEventListener === "function";
  if (listens) canvas.addEventListener("contextrestored", again);

  // Done with this renderer (its canvas is leaving the page). The document's
  // font set would otherwise hold it, its canvases and its atlas for good.
  function destroy() {
    if (fontSet && typeof fontSet.removeEventListener === "function") fontSet.removeEventListener("loadingdone", again);
    if (listens) canvas.removeEventListener("contextrestored", again);
    cols = rows = cw = chh = 0; shown = false;
    buildAtlas();                                    // (with no size: lets go of the last one)
    mctx = img = px = small = null;
  }

  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * cols, y: (clientY - r.top) / r.height * rows };
  }

  // Another font: every glyph drawn again in it, and the whole grid with them.
  function setFont(f, w = weight) {
    if (f === font && String(w) === String(weight)) return false;
    font = f; weight = w;
    full = true;
    if (cw) buildAtlas();
    return true;
  }

  return { resize, scroll, draw, sprites, cellAt, setFont, destroy, get font() { return font; }, invalidate(o) { full = true; if (o && o.atlas) buildAtlas(); }, stats, get cell() { return { w: cw / dpr, h: chh / dpr }; } };
}
