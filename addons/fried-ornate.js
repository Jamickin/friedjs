// fried-ornate.js -- optional addon: worked metal, drawn in characters.
//
// The frame of an old game's screen is not a line: it is a rope of gold, a
// scroll, a row of studs, lit from one side. This file keeps a sheet of
// height, one number for each pixel. You lay shapes on it (a rounded bar along
// any path, a ring, a stud, a bevelled plate, a scroll), cut others into it,
// and `shade` reads the light off the slopes and gives every character cell a
// glyph and one of a few inks, dark to bright. The same drawing comes out at
// any width, so a frame is worked out for the box it is in, not stretched.
//
//   const r = createRelief(360, 24);               // CSS pixels
//   r.stroke([[0, 4], [360, 4]], { r: 3 });        // a bar
//   r.stroke(scroll(40, 14, 9, 1, 1.5), { r: 2, to: 1 });
//   r.dome(180, 12, 6);
//   const cells = r.shade({ cell: [2.5, 5] });     // { cols, rows, glyphs, inks }
//
// Everything is in pixels from the top left. Plain data, runs in Node; draw
// the cells with fried-grid (`paintRelief` fills a grid from them). It is made
// to be worked out once for each size, not on every frame.

// A scroll: points curling in from radius r0 to r1 round (cx, cy), `turns`
// times round from `from` (0 is to the right, a quarter turn is down).
// `turns` below 0 curls the other way.
export function scroll(cx, cy, r0, r1, turns, from = 0) {
  const n = Math.max(6, Math.ceil(Math.abs(turns) * 26)), out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (from + turns * t) * Math.PI * 2, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

// A curve through a start, one or two handles and an end (a Bezier), as points.
export function curve(...p) {
  const out = [], n = 18;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let q = p;
    while (q.length > 1) q = q.slice(1).map((b, k) => [q[k][0] + (b[0] - q[k][0]) * t, q[k][1] + (b[1] - q[k][1]) * t]);
    out.push(q[0]);
  }
  return out;
}

// Glyphs from the least ink in a cell to the most.
export const RELIEF_GLYPHS = " .:-=+*%#@";

// Lower than this is a hollow's floor.
const FLOOR = 0.02;

export function createRelief(width, height) {
  const w = Math.max(1, Math.ceil(width)), h = Math.max(1, Math.ceil(height));
  const z = new Float32Array(w * h);

  // Calls `each(index, x, y)` for the pixels of a box, clipped to the sheet.
  function over(x0, y0, x1, y1, each) {
    const xa = Math.max(0, Math.floor(x0)), xb = Math.min(w - 1, Math.ceil(x1));
    const ya = Math.max(0, Math.floor(y0)), yb = Math.min(h - 1, Math.ceil(y1));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) each(y * w + x, x + 0.5, y + 0.5);
  }
  // Lays a height on the sheet: the higher of the two stands. `cut` digs instead.
  const lay = (i, v, cut) => { if (cut) z[i] = Math.max(0, z[i] - v); else if (v > z[i]) z[i] = v; };

  const self = {
    width: w, height: h, z,
    // A rounded bar along points. r: half its width, `to`: half its width at the
    // end; `high`: how far it stands up (its own r unless said).
    stroke(points, { r = 2, to = r, high = 1, cut = false } = {}) {
      let long = 0;
      const at = [0];
      for (let i = 1; i < points.length; i++) at.push(long += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        const ra = r + (to - r) * (at[i - 1] / (long || 1)), rb = r + (to - r) * (at[i] / (long || 1)), m = Math.max(ra, rb);
        over(Math.min(ax, bx) - m, Math.min(ay, by) - m, Math.max(ax, bx) + m, Math.max(ay, by) + m, (k, x, y) => {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), q = ra + (rb - ra) * t;
          const d = Math.hypot(x - ax - dx * t, y - ay - dy * t) / q;
          if (d < 1) lay(k, Math.sqrt(1 - d * d) * q * high, cut);
        });
      }
      return self;
    },
    // A stud, or a hollow with `cut`.
    dome(cx, cy, r, { high = 1, cut = false } = {}) {
      over(cx - r, cy - r, cx + r, cy + r, (k, x, y) => {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) lay(k, Math.sqrt(1 - d * d) * r * high, cut);
      });
      return self;
    },
    // A ring: `r` to the middle of its bar, `thick` half the bar's width.
    ring(cx, cy, r, thick, { high = 1, cut = false } = {}) {
      const near = Math.max(0, r - thick) ** 2, far = (r + thick) ** 2;
      over(cx - r - thick, cy - r - thick, cx + r + thick, cy + r + thick, (k, x, y) => {
        // (Most of a large ring's box is its empty middle: squares say so without a root.)
        const q = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (q < near || q > far) return;
        const d = Math.abs(Math.sqrt(q) - r) / thick;
        if (d < 1) lay(k, Math.sqrt(1 - d * d) * thick * high, cut);
      });
      return self;
    },
    // A cut stone: four flat faces up to a point, `rx` by `ry`.
    gem(cx, cy, rx, ry, { high = 1 } = {}) {
      over(cx - rx, cy - ry, cx + rx, cy + ry, (k, x, y) => {
        const d = Math.abs(x - cx) / rx + Math.abs(y - cy) / ry;
        if (d < 1) lay(k, (1 - d) * Math.min(rx, ry) * high);
      });
      return self;
    },
    // A plate with a sloping edge `bevel` wide; `point`: how far its two ends come to a point.
    plate(x0, y0, pw, ph, { bevel = 3, point = 0, high = 1 } = {}) {
      const my = y0 + ph / 2;
      over(x0, y0, x0 + pw, y0 + ph, (k, x, y) => {
        const lean = point ? point * Math.abs(y - my) / (ph / 2) : 0;
        const d = Math.min(x - x0 - lean, x0 + pw - lean - x, y - y0, y0 + ph - y);
        if (d > 0) lay(k, Math.min(1, d / bevel) * bevel * high);
      });
      return self;
    },
    // Sinks a plate's middle flat, down to `depth` (a hair above nothing: it still covers
    // what is behind it), leaving its edge standing.
    hollow(x0, y0, pw, ph, { point = 0, depth = 0.01 } = {}) {
      const my = y0 + ph / 2;
      over(x0, y0, x0 + pw, y0 + ph, (k, x, y) => {
        const lean = point ? point * Math.abs(y - my) / (ph / 2) : 0;
        if (x > x0 + lean && x < x0 + pw - lean && y > y0 && y < y0 + ph && z[k] > depth) z[k] = depth;
      });
      return self;
    },
    // Takes everything out of a circle or a box, back to nothing.
    clearCircle(cx, cy, r) {
      over(cx - r, cy - r, cx + r, cy + r, (k, x, y) => { if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r) z[k] = 0; });
      return self;
    },
    clearBox(x0, y0, bw, bh) {
      over(x0, y0, x0 + bw - 1, y0 + bh - 1, (k) => { z[k] = 0; });
      return self;
    },
    // Copies the left half over the right: a frame is drawn once, for half the work.
    mirror(down = false) {
      if (down) {
        for (let y = 0; y < h >> 1; y++) z.copyWithin((h - 1 - y) * w, y * w, (y + 1) * w);
        return self;
      }
      for (let y = 0; y < h; y++) for (let x = 0, o = y * w, e = o + w - 1; x < w >> 1; x++) z[e - x] = z[o + x];
      return self;
    },
    // The sheet as characters. cell: a cell's size in pixels; light: where it comes
    // from (x, y, and how high it stands); inks: how many, dark to bright; soft: how
    // gently the slopes take the light. `inks[i]` is -1 where there is nothing. The cells are
    // fitted to the sheet; given `cols` and `rows` they are exactly `cell`, and may end past it.
    // open: the metal goes on past the sheet's sides (a piece of something longer), not down to nothing.
    /** @param {import("./fried-ornate.js").ShadeOptions} [opts] */
    shade({ cell = [2.5, 5], cols: across, rows: down, light = [-0.55, -0.7, 0.6], inks = 4, soft = 1.3, contrast = 1.25, glyphs = RELIEF_GLYPHS, open = false } = {}) {
      const cols = across ?? Math.max(1, Math.round(w / cell[0])), rows = down ?? Math.max(1, Math.round(h / cell[1]));
      const cw = across ? cell[0] : w / cols, ch = down ? cell[1] : h / rows, half = 0.5 / soft, ll = Math.hypot(...light) || 1, [lx, ly, lz] = light.map((v) => v / ll);
      const outGlyphs = new Array(cols * rows).fill(" "), outInks = new Int8Array(cols * rows).fill(-1);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = Math.floor(c * cw), x1 = Math.max(x0 + 1, Math.floor((c + 1) * cw)), y0 = Math.floor(r * ch), y1 = Math.max(y0 + 1, Math.floor((r + 1) * ch));
        let n = 0, on = 0, sum = 0, most = 0;
        for (let y = y0; y < y1 && y < h; y++) for (let x = x0; x < x1 && x < w; x++) {
          n++;
          const v = z[y * w + x];
          if (v <= 0) continue;
          on++;
          if (v > most) most = v;
          const k = y * w + x;
          const past = open ? v : 0, gx = ((x + 1 < w ? z[k + 1] : past) - (x > 0 ? z[k - 1] : past)) * half, gy = ((y + 1 < h ? z[k + w] : past) - (y > 0 ? z[k - w] : past)) * half;
          const lit = (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1);
          sum += Math.max(0, lit);
        }
        if (!n || on / n < 0.38) continue;
        const i = r * cols + c, full = on / n;
        // The floor of a hollow is paper with nothing on it.
        if (most <= FLOOR) { outInks[i] = 0; continue; }
        const v = Math.min(0.999, Math.pow(sum / on, contrast));
        outInks[i] = Math.min(inks - 1, Math.floor(v * inks));
        // More light, more ink in the cell; at an edge, less of it.
        outGlyphs[i] = glyphs[Math.max(1, Math.min(glyphs.length - 1, Math.round((0.35 + 0.65 * v) * full * (glyphs.length - 1))))];
      }
      return { cols, rows, glyphs: outGlyphs, inks: outInks };
    },
  };
  return self;
}

// Puts shaded cells on a fried-grid grid: `inks` are the colours, dark to bright,
// `paper` what is behind them (none unless said). Cells with nothing are left alone.
export function paintRelief(grid, cells, inks, paper) {
  for (let y = 0; y < cells.rows && y < grid.rows; y++) for (let x = 0; x < cells.cols && x < grid.cols; x++) {
    const i = y * cells.cols + x, k = cells.inks[i];
    if (k >= 0) paper === undefined ? grid.set(x, y, cells.glyphs[i], inks[k]) : grid.set(x, y, cells.glyphs[i], inks[k], Array.isArray(paper) ? paper[k] : paper);
  }
  return grid;
}
