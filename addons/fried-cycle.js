// fried-cycle.js -- optional addon: colour cycling (palette cycling), the
// old pixel-art trick for water, fire and stars. The drawing stays still and
// the colours flow through it.
//
// You give a palette (a list of colours) and ranges of it that cycle. Each
// cell you mark takes one palette entry. Every step of a range, each entry
// in it takes the colour of the entry before it, the last wrapping round to
// the first, so a waterfall painted with entries rising down the fall runs
// down. Steps are whole: a range at 8 steps a second changes 8 times a
// second, all at once, and nothing is blended in between. That is the 8-bit
// feel, and it is cheap: fried-grid's renderer only redraws the cells whose
// colour (or glyph) actually changed.
//
// A palette entry can carry a glyph as well, so in a character grid the
// shapes cycle too (water's ~ to ≈ to -), not only the colours.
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
 * most 256), `glyphs` an optional list of the same length (a glyph per entry,
 * or null where the cell keeps its own), `ranges` a list of
 * { from, to, rate, reverse? }: palette entries from..to (inclusive) cycle
 * `rate` steps a second, forward (each entry takes the colour of the one
 * before it) or with `reverse` the other way. Ranges may not overlap.
 */
export function createCycle(cols, rows, { palette = [], glyphs = null, ranges = [] } = {}) {
  const n = cols * rows;
  const at = new Int16Array(n).fill(-1);   // the palette entry each cell takes, -1 for none
  const own = new Int32Array(n).fill(-1);  // the glyph a cell keeps when its entry has none (-1: the grid's)
  let list = [], stale = 0;                // the cells that are set (and how many in it were unset since)
  let pal = Uint32Array.from([]), gly = Int32Array.from([]), rs = [], map = new Int16Array(0);

  function check(p, g, r) {
    if (p.length > 256) throw new Error(`fried-cycle: a palette has at most 256 colours (got ${p.length})`);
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
    pal = Uint32Array.from(p, (c) => c & 0xffffff);
    gly = g ? Int32Array.from(g, code) : new Int32Array(p.length).fill(-1);
    map = new Int16Array(p.length);
    return cyc;
  }
  function setRanges(r) {
    check(pal, null, r);
    rs = r.map((q) => ({ from: q.from, to: q.to, rate: q.rate, reverse: !!q.reverse }));
    return cyc;
  }

  // How far range k has stepped at `time` seconds: whole steps only.
  const stepOf = (k, time) => Math.floor(time * rs[k].rate + 1e-9);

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

  const cyc = {
    cols, rows,
    get palette() { return Array.from(pal); },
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
      if (at[i] < 0) list.push(i);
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
    clear() { for (const i of list) { at[i] = -1; own[i] = -1; } list = []; stale = 0; return cyc; },
    /**
     * Write every set cell's colour at `time` seconds into `grid`'s ink (and
     * its glyph, where the entry carries one or the cell was given one).
     * `grid` is a fried-grid grid (anything with `ch`, `fg` and `cols` x
     * `rows` cells). Returns how many cells changed. Call it after painting
     * the grid and before shading or drawing it.
     */
    apply(grid, time) {
      if (grid.cols !== cols || grid.rows !== rows) throw new Error(`fried-cycle: made for ${cols} x ${rows}, given a ${grid.cols} x ${grid.rows} grid`);
      if (stale > 64 && stale * 2 > list.length) { list = list.filter((i) => at[i] >= 0); stale = 0; }
      for (let j = 0; j < map.length; j++) map[j] = j;
      for (let k = 0; k < rs.length; k++) {
        const q = rs[k], len = q.to - q.from + 1, s = stepOf(k, time) * (q.reverse ? 1 : -1);
        for (let j = q.from; j <= q.to; j++) map[j] = q.from + mod(j - q.from + s, len);
      }
      const { ch, fg } = grid;
      let changed = 0;
      for (let k = 0; k < list.length; k++) {
        const i = list[k], e = at[i];
        if (e < 0) continue;
        const m = map[e], c = pal[m], gc = gly[m] >= 0 ? gly[m] : own[i];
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
