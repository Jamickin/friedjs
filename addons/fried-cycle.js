// fried-cycle.js -- optional addon: colour cycling (palette cycling), the
// old pixel-art trick for water, fire and stars. The drawing stays still and
// the colours flow through it.
//
// You give a palette (a list of colours) and ranges of it that cycle. Each
// cell you mark takes one palette entry. Every step of a range, each entry
// in it takes the colour of the entry before it, the last wrapping round to
// the first, so a waterfall painted with entries rising down the fall runs
// down. Steps are whole: a range at 8 steps a second changes 8 times a
// second, all at once, and nothing is blended in between (unless you ask:
// `smooth`, fried-smooth's setting). That is the 8-bit feel, and it is cheap: fried-grid's renderer only redraws the cells whose
// colour (or glyph) actually changed.
//
// A palette entry can carry a glyph as well, so in a character grid the
// shapes cycle too (water's ~ to ≈ to -), not only the colours.
//
// A palette entry can also be null: see-through. A cell showing it is left
// as the grid has it, so whatever was painted under it shows. Rain is a
// range of see-through entries with one bright one, the bright one running
// down the column over the scene behind. (Repaint what lies under a
// see-through cell each frame, before apply, or the colour it last showed
// stays there.)
//
// And a whole picture can cycle, the way Mark Ferrari's scenes do:
// readIndexedPng reads a palette (indexed) PNG as its palette and the entry
// of each pixel; ditherToPalette turns any other picture into entries of a
// palette with ordered dithering (a fixed pattern of dots between two
// colours, so it stays still while the colours cycle); cyc.paint marks a
// cell for each pixel.
//
//   const cyc = createCycle(cols, rows, {
//     palette: [0x0b2a5a, 0x1f5fa8, 0x6fb6ff, 0xe8f6ff],
//     glyphs:  ["|", "¦", ":", "'"],               // optional, one per entry
//     ranges:  [{ from: 0, to: 3, rate: 10 }],     // steps a second
//   });
//   cyc.set(x, y, (y + x) % 4);                    // paint the scene once
//   // each frame, after painting the grid and before drawing it:
//   cyc.apply(grid, loop.time);
//
// Plain data, runs in Node. Colours are 0xRRGGBB integers.
import { mixColor } from "./fried-grid.js";

const code = (ch) => (ch === null || ch === undefined ? -1 : typeof ch === "string" ? ch.codePointAt(0) : ch);
const mod = (a, n) => ((a % n) + n) % n;

/**
 * A colour cycle over a cols x rows grid. `palette` is a list of colours (at
 * most 256; null for a see-through entry), `glyphs` an optional list of the same length (a glyph per entry,
 * or null where the cell keeps its own), `ranges` a list of
 * { from, to, rate, reverse? }: palette entries from..to (inclusive) cycle
 * `rate` steps a second, forward (each entry takes the colour of the one
 * before it) or with `reverse` the other way. Ranges may not overlap.
 * `smooth` is fried-smooth's setting: with it a cell's colour is on its way to
 * the next one between two steps. The steps come when they always came.
 */
export function createCycle(cols, rows, { palette = [], glyphs = null, ranges = [], smooth = null } = {}) {
  if (smooth && typeof smooth.steps !== "function") throw new TypeError(`fried-cycle: smooth is createSmooth({ value: 0.5 }), from fried-smooth.js, and got ${JSON.stringify(smooth)}`);
  const n = cols * rows;
  const at = new Int16Array(n).fill(-1);   // the palette entry each cell takes, -1 for none
  const own = new Int32Array(n).fill(-1);  // the glyph a cell keeps when its entry has none (-1: the grid's)
  const listed = new Uint8Array(n);        // whether a cell is in the list (an unset one stays in it until it is tidied)
  let list = [], stale = 0;                // the cells that are set (and how many in it were unset since)
  let pal = Uint32Array.from([]), see = new Uint8Array(0), gly = Int32Array.from([]), rs = [], map = new Int16Array(0), then = new Int16Array(0), on = new Float32Array(0);

  function check(p, g, r) {
    if (p.length > 256) throw new Error(`fried-cycle: a palette has at most 256 colours (got ${p.length})`);
    p.forEach((c, i) => { if (c !== null && !(Number.isInteger(c) && c >= 0)) throw new Error(`fried-cycle: palette entry ${i} is ${c}; give a 0xRRGGBB colour, or null for see-through`); });
    if (g && g.length !== p.length) throw new Error(`fried-cycle: glyphs has ${g.length} entries, the palette ${p.length}; give one per colour (null to keep the cell's own)`);
    const owner = new Int16Array(p.length).fill(-1);
    r.forEach((q, k) => {
      if (!(Number.isInteger(q.from) && Number.isInteger(q.to) && q.from >= 0 && q.to >= q.from && q.to < p.length)) throw new Error(`fried-cycle: range ${k} (${q.from}..${q.to}) must lie within the palette, 0..${p.length - 1}, from <= to`);
      if (!(q.rate >= 0)) throw new Error(`fried-cycle: range ${k} needs a rate of 0 or more steps a second (got ${q.rate})`);
      for (let i = q.from; i <= q.to; i++) {
        if (owner[i] >= 0) throw new Error(`fried-cycle: ranges ${owner[i]} and ${k} both hold palette entry ${i}; ranges may not overlap`);
        owner[i] = k;
      }
    });
  }

  function setPalette(p, g = gly.length === p.length && gly.some((c) => c >= 0) ? Array.from(gly, (c) => (c < 0 ? null : c)) : null) {
    check(p, g, rs);
    if (p.length < pal.length) for (const i of list) if (at[i] >= p.length) throw new Error(`fried-cycle: cell ${i % cols}, ${Math.floor(i / cols)} takes entry ${at[i]}, which a palette of ${p.length} has not got; clear() or unset it first`);
    pal = Uint32Array.from(p, (c) => (c === null ? 0 : c & 0xffffff));
    see = Uint8Array.from(p, (c) => (c === null ? 1 : 0));
    gly = g ? Int32Array.from(g, code) : new Int32Array(p.length).fill(-1);
    map = new Int16Array(p.length); then = new Int16Array(p.length); on = new Float32Array(p.length);
    return cyc;
  }
  function setRanges(r) {
    check(pal, null, r);
    rs = r.map((q) => ({ from: q.from, to: q.to, rate: q.rate, reverse: !!q.reverse }));
    return cyc;
  }

  // How far range k has stepped at `time` seconds: whole steps only.
  // (No time, or a NaN, is the first step: it used to turn every cell the palette's first colour.)
  const stepOf = (k, time) => { const s = Math.floor(time * rs[k].rate + 1e-9); return Number.isFinite(s) ? s : 0; };

  /** The palette entry that entry `index` shows at `time` seconds. */
  function shown(index, time) {
    for (let k = 0; k < rs.length; k++) {
      const q = rs[k];
      if (index < q.from || index > q.to) continue;
      const len = q.to - q.from + 1, s = stepOf(k, time);
      return q.from + mod(index - q.from + (q.reverse ? s : -s), len);
    }
    return index;
  }

  // The same between two steps: each entry some way (in eighths) from the colour it shows to its next one. A see-through one
  // is on its way from, or to, the colour the grid has there; a glyph changes half way.
  function ease(grid, time) {
    on.fill(0);
    for (let k = 0; k < rs.length; k++) {
      const q = rs[k], len = q.to - q.from + 1, x = smooth.steps(time, q.rate), whole = Math.floor(x + 1e-9), part = Math.round((x - whole) * 8) / 8, way = q.reverse ? 1 : -1;
      if (len < 2) continue;
      for (let j = q.from; j <= q.to; j++) { map[j] = q.from + mod(j - q.from + whole * way, len); then[j] = q.from + mod(j - q.from + (whole + 1) * way, len); on[j] = part > 0 ? part : 0; }
    }
    const { ch, fg } = grid;
    let changed = 0;
    for (let k = 0; k < list.length; k++) {
      const i = list[k], e = at[i];
      if (e < 0) continue;
      const m = map[e], t = on[e], w = t > 0 ? then[e] : m;
      if (see[m] && see[w]) continue;
      const a = see[m] ? fg[i] : pal[m], b = see[w] ? fg[i] : pal[w], c = t > 0 && a !== b ? mixColor(a, b, t) : a, late = t >= 0.5 ? w : m;
      const gc = see[late] ? -1 : gly[late] >= 0 ? gly[late] : own[i];
      if (see[m] && t === 0) continue;
      if (fg[i] !== c || (gc >= 0 && ch[i] !== gc)) { fg[i] = c; if (gc >= 0) ch[i] = gc; changed++; }
    }
    return changed;
  }

  const cyc = {
    cols, rows,
    get palette() { return Array.from(pal, (c, i) => (see[i] ? null : c)); },
    get ranges() { return rs.map((q) => ({ ...q })); },
    /** How many cells are set. */
    get size() { return list.length - stale; },
    setPalette,
    setRanges,
    shown,
    /** How many whole steps range `k` has taken at `time` seconds. */
    step(k, time) { return stepOf(k, time); },
    /**
     * Cell (x, y) takes palette entry `index` from now on. `ch` (optional) is
     * the glyph it keeps where its entry carries none; left out, the cell
     * keeps whatever glyph the grid has. Off the grid: ignored.
     */
    set(x, y, index, ch) {
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && y >= 0 && x < cols && y < rows)) return cyc;
      if (!(Number.isInteger(index) && index >= 0 && index < pal.length)) throw new Error(`fried-cycle: palette entry ${index} is not in the palette (0..${pal.length - 1})`);
      const i = y * cols + x;
      if (!listed[i]) { listed[i] = 1; list.push(i); } else if (at[i] < 0) stale--;
      at[i] = index; own[i] = code(ch);
      return cyc;
    },
    /** The palette entry cell (x, y) takes, or -1. */
    get(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows ? at[y * cols + x] : -1; },
    /** Cell (x, y) no longer cycles (the grid keeps what was last written into it). */
    unset(x, y) {
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && y >= 0 && x < cols && y < rows)) return cyc;
      const i = y * cols + x;
      if (at[i] >= 0) { at[i] = -1; own[i] = -1; stale++; }
      return cyc;
    },
    clear() { for (const i of list) { listed[i] = 0; at[i] = -1; own[i] = -1; } list = []; stale = 0; return cyc; },
    /**
     * Mark a cell for every pixel of `picture` ({ width, height, indices },
     * as readIndexedPng and ditherToPalette give it; an index of -1 is
     * nothing), its top left corner at cell (x, y). `ch` is the glyph each
     * cell keeps where its entry carries none (left out: the grid's own;
     * "█" for solid pixels). Pixels off the grid are left out.
     */
    paint(picture, { x = 0, y = 0, ch = undefined } = {}) {
      const { width, height, indices } = picture;
      if (!(indices && indices.length >= width * height)) throw new Error("fried-cycle: paint takes { width, height, indices }, as readIndexedPng or ditherToPalette give it");
      for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
        const e = indices[py * width + px];
        if (e >= 0) cyc.set(x + px, y + py, e, ch);
      }
      return cyc;
    },
    /**
     * Write every set cell's colour at `time` seconds into `grid`'s ink (and
     * its glyph, where the entry carries one or the cell was given one).
     * `grid` is a fried-grid grid (anything with `ch`, `fg` and `cols` x
     * `rows` cells). Returns how many cells changed. Call it after painting
     * the grid and before shading or drawing it. A cell whose entry is
     * see-through at `time` is left as it is.
     */
    apply(grid, time) {
      if (grid.cols !== cols || grid.rows !== rows) throw new Error(`fried-cycle: made for ${cols} x ${rows}, given a ${grid.cols} x ${grid.rows} grid`);
      if (stale > 64 && stale * 2 > list.length) { list = list.filter((i) => at[i] >= 0 || (listed[i] = 0) > 0); stale = 0; }
      for (let j = 0; j < map.length; j++) map[j] = j;
      for (let k = 0; k < rs.length; k++) {
        const q = rs[k], len = q.to - q.from + 1, s = stepOf(k, time) * (q.reverse ? 1 : -1);
        for (let j = q.from; j <= q.to; j++) map[j] = q.from + mod(j - q.from + s, len);
      }
      if (smooth && smooth.value > 0 && Number.isFinite(time)) return ease(grid, time);
      const { ch, fg } = grid;
      let changed = 0;
      for (let k = 0; k < list.length; k++) {
        const i = list[k], e = at[i];
        if (e < 0) continue;
        const m = map[e];
        if (see[m]) continue;                 // see-through: the grid's own cell shows
        const c = pal[m], gc = gly[m] >= 0 ? gly[m] : own[i];
        if (fg[i] !== c || (gc >= 0 && ch[i] !== gc)) {
          fg[i] = c;
          if (gc >= 0) ch[i] = gc;
          changed++;
        }
      }
      return changed;
    },
  };
  setPalette(palette, glyphs);
  setRanges(ranges);
  return cyc;
}

/**
 * `n` colours in even steps through `stops` (two or more colours), the first
 * stop first and the last last: the colours of one cycling range. With
 * `back`, the steps then come back down again (without repeating either
 * end), so a range made of it glows and fades instead of jumping from its
 * last colour to its first.
 */
export function cycleRamp(stops, n, { back = false } = {}) {
  if (!(stops.length >= 1) || !(n >= 1)) return [];
  const out = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : (k / (n - 1)) * (stops.length - 1), a = Math.min(stops.length - 1, Math.floor(t)), b = Math.min(stops.length - 1, a + 1);
    out.push(mixColor(stops[a], stops[b], t - a) & 0xffffff);
  }
  if (back) for (let k = n - 2; k >= 1; k--) out.push(out[k]);
  return out;
}

// -- pictures --------------------------------------------------------------------

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

async function inflate(bytes) {
  if (typeof DecompressionStream !== "function") throw new Error("fried-cycle: readIndexedPng needs DecompressionStream (any current browser, Node 18 or later)");
  const out = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/**
 * Read a palette (indexed) PNG: { width, height, palette, indices }.
 * `palette` is its colours as 0xRRGGBB, with null for an entry the file
 * marks as mostly see-through (alpha below 128), so it can go straight to
 * createCycle; `indices` is the palette entry of each pixel, a row at a
 * time. Takes the file's bytes (a Uint8Array or an ArrayBuffer). Bit depths
 * 1, 2, 4 and 8; interlaced files and truecolour ones are refused with what
 * to do instead. Runs in the browser and in Node.
 */
export async function readIndexedPng(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 8 || PNG_SIGNATURE.some((v, i) => b[i] !== v)) throw new Error("fried-cycle: this is not a PNG file");
  const u32 = (o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  let width = 0, height = 0, depth = 0, type = -1, interlace = 0, rgb = null, alpha = null;
  const data = [];
  for (let o = 8; o + 8 <= b.length;) {
    const len = u32(o), kind = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]), at = o + 8;
    if (at + len > b.length) throw new Error(`fried-cycle: the PNG's ${kind} chunk runs past the end of the file`);
    const chunk = b.subarray(at, at + len);
    if (kind === "IHDR") { width = u32(at); height = u32(at + 4); depth = chunk[8]; type = chunk[9]; interlace = chunk[12]; }
    else if (kind === "PLTE") rgb = chunk;
    else if (kind === "tRNS") alpha = chunk;
    else if (kind === "IDAT") data.push(chunk);
    else if (kind === "IEND") break;
    o = at + len + 4;
  }
  if (type !== 3) throw new Error(`fried-cycle: readIndexedPng reads palette (indexed) PNGs; this one is ${type === 2 || type === 6 ? "truecolour" : "greyscale"}. Draw it into a canvas and use ditherToPalette instead`);
  if (![1, 2, 4, 8].includes(depth)) throw new Error(`fried-cycle: a palette PNG of ${depth} bits a pixel is not one this reads (1, 2, 4 or 8)`);
  if (interlace) throw new Error("fried-cycle: this PNG is interlaced; save it again without interlacing");
  if (!rgb || rgb.length % 3) throw new Error("fried-cycle: this PNG has no palette (PLTE) chunk");
  const n = rgb.length / 3;
  const palette = Array.from({ length: n }, (_, i) => (alpha && i < alpha.length && alpha[i] < 128 ? null : (rgb[i * 3] << 16) | (rgb[i * 3 + 1] << 8) | rgb[i * 3 + 2]));
  let joined = new Uint8Array(data.reduce((s, c) => s + c.length, 0));
  data.reduce((o, c) => (joined.set(c, o), o + c.length), 0);
  const raw = await inflate(joined);
  joined = null;
  const stride = Math.ceil((width * depth) / 8);
  if (raw.length < (stride + 1) * height) throw new Error("fried-cycle: this PNG's picture data is shorter than its size says");
  // Undo each row's filter (one byte a pixel step for palette PNGs).
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride, up = dst - stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src + x], a = x > 0 ? rows[dst + x - 1] : 0, c = y > 0 && x > 0 ? rows[up + x - 1] : 0, u = y > 0 ? rows[up + x] : 0;
      let p;
      if (f === 0) p = v;
      else if (f === 1) p = v + a;
      else if (f === 2) p = v + u;
      else if (f === 3) p = v + ((a + u) >> 1);
      else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = v + (pa <= pb && pa <= pc ? a : pb <= pc ? u : c); }
      else throw new Error(`fried-cycle: row ${y} of this PNG has an unknown filter (${f})`);
      rows[dst + x] = p & 255;
    }
  }
  const indices = new Uint8Array(width * height), per = 8 / depth, mask = (1 << depth) - 1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const byte = rows[y * stride + Math.floor(x / per)], e = (byte >> ((per - 1 - (x % per)) * depth)) & mask;
    if (e >= n) throw new Error(`fried-cycle: pixel (${x}, ${y}) uses palette entry ${e}, past the palette's ${n}`);
    indices[y * width + x] = e;
  }
  return { width, height, palette, indices };
}

// Ordered-dither thresholds (Bayer): a fixed pattern, so a dithered picture
// is the same every frame and only the colours cycling through it move.
const BAYER = {
  bayer2: [0, 2, 3, 1],
  bayer4: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
};

/**
 * Turn a picture into entries of `palette`: { width, height, indices }, -1
 * where the picture has nothing. `picture` is { width, height, pixels }
 * (0xRRGGBB, -1 for nothing, as fried-look's paletteRows gives) or an
 * ImageData-like { width, height, data } (RGBA bytes; alpha below 128 is
 * nothing). Each pixel takes the nearest entry; with `dither` ("bayer4",
 * the default, "bayer2" or "none") a fixed pattern of dots is added first,
 * `spread` levels wide (0..255, default 32), so a smooth sky comes out as
 * bands of two colours stippled together, the old way. `use` limits the
 * entries it may pick (a list of indices); see-through entries are never
 * picked.
 */
export function ditherToPalette(picture, palette, { dither = "bayer4", spread = 32, use = null } = {}) {
  const { width, height } = picture;
  if (!picture.data && !picture.pixels) throw new Error("fried-cycle: ditherToPalette takes { width, height, pixels } or a canvas's ImageData. For an image or a canvas: draw it, then ctx.getImageData(0, 0, width, height)");
  const order = dither === "none" ? null : BAYER[dither];
  if (dither !== "none" && !order) throw new Error(`fried-cycle: dither is "bayer4", "bayer2" or "none" (got ${dither})`);
  const side = order ? Math.round(Math.sqrt(order.length)) : 1;
  const ids = (use ?? palette.map((_, i) => i)).filter((i) => palette[i] !== null && palette[i] !== undefined);
  if (!ids.length) throw new Error("fried-cycle: ditherToPalette needs at least one colour (not see-through) to pick from");
  const R = ids.map((i) => (palette[i] >> 16) & 255), G = ids.map((i) => (palette[i] >> 8) & 255), B = ids.map((i) => palette[i] & 255);
  const nearest = (r, g, bl) => {
    let best = 0, bd = Infinity;
    for (let k = 0; k < ids.length; k++) {
      const dr = r - R[k], dg = g - G[k], db = bl - B[k], d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < bd) { bd = d; best = k; }
    }
    return ids[best];
  };
  const indices = new Int16Array(width * height).fill(-1), rgba = picture.data;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    let r, g, bl;
    if (rgba) {
      if (rgba[i * 4 + 3] < 128) continue;
      r = rgba[i * 4]; g = rgba[i * 4 + 1]; bl = rgba[i * 4 + 2];
    } else {
      const c = picture.pixels[i];
      if (c < 0) continue;
      r = (c >> 16) & 255; g = (c >> 8) & 255; bl = c & 255;
    }
    if (order) {
      const t = ((order[(y % side) * side + (x % side)] + 0.5) / order.length - 0.5) * spread;
      r += t; g += t; bl += t;
    }
    indices[i] = nearest(r, g, bl);
  }
  return { width, height, indices };
}
