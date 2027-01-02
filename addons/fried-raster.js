// fried-raster.js -- optional addon: shapes drawn in character cells.
//
// Hand-drawn ASCII figures are a fixed number of cells big. The moment a
// grid's resolution can change (finer cells for the same picture), a figure
// has to be described as a shape and turned into characters at whatever
// size it comes out: an outline made of the glyph that leans the way the
// edge runs, and an inside you fill however you like. That is this file.
//
// Everything is in cell coordinates (floats; a cell covers [x, x+1) by
// [y, y+1) and is sampled at its centre). `aspect` is cell height / width
// (about 2 for a terminal font) and is only used to decide which way an edge
// leans on screen.
//
// Nothing here knows about a grid: each function calls `put(x, y, ...)` for
// every cell it touches, and you write whatever channels you keep (glyph,
// colour, height, material). Plain data, runs in Node.

export const EDGE = { h: "-", v: "|", up: "/", down: "\\" };
// For closed, rounded outlines: the top and bottom run along the cell, the
// sides curl, and small shapes get soft corners.
export const ROUND = { top: "-", bottom: "-", left: "(", right: ")", tl: ".", tr: ".", bl: "`", br: "'", up: "/", down: "\\" };

// The glyph for an edge running (dx, dy) cells.
export function edgeGlyph(dx, dy, aspect = 2, glyphs = EDGE) {
  const sx = dx, sy = dy * aspect, a = Math.abs(Math.atan2(sy, sx)) * 180 / Math.PI;
  if (a < 22.5 || a > 157.5) return glyphs.h;
  if (a > 67.5 && a < 112.5) return glyphs.v;
  return sx * sy > 0 ? glyphs.down : glyphs.up;
}

// A line from (x0, y0) to (x1, y1): put(x, y, glyph, t) for each cell on it,
// t running 0..1 along the line. opts.glyph forces one glyph.
export function strokeLine(put, x0, y0, x1, y1, opts = {}) {
  const aspect = opts.aspect || 2, dx = x1 - x0, dy = y1 - y0;
  if (!Number.isFinite(x0 + y0 + dx + dy)) return;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
  const g = opts.glyph || edgeGlyph(dx, dy, aspect, opts.glyphs || EDGE);
  let lx = NaN, ly = NaN;
  for (let k = 0; k <= n; k++) {
    const x = Math.floor(x0 + dx * k / n), y = Math.floor(y0 + dy * k / n);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    put(x, y, g, k / n);
  }
}

// A run of lines through points; closed joins the last to the first.
export function strokePath(put, pts, opts = {}, closed = false) {
  const n = pts.length;
  for (let i = 0; i + 1 < n; i++) strokeLine(put, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], opts);
  if (closed && n > 2) strokeLine(put, pts[n - 1][0], pts[n - 1][1], pts[0][0], pts[0][1], opts);
}

// What an outline remembers while it is worked out: the cells it is on, each once, and of each row the flat ones in
// order and the outermost on either side. Lent out and given back, since an outline is drawn many times a picture and a
// list, a map and an object for every cell of it is 30 KB to clear away. (One that is asked for inside another's put has its own.)
const spare = [];
function createRim() {
  let size = 0, call = 0, keys = null, calls = null, n = 0;       // (a table of cells, twice as large as what can be in it; `calls`: whose entry it is)
  let xs, glyphs = [], angles, next, rows = 0, rowY, rowOf, rowCall, first, last, lo, hi, top = 0;
  const rim = {
    // `most` cells at most, on rows y0 to y1.
    begin(most, y0, y1) {
      const high = y1 - y0 + 1;
      if (size < most * 2) { size = 64; while (size < most * 2) size *= 2; keys = new Float64Array(size); calls = new Uint32Array(size); xs = new Float64Array(size); angles = new Float64Array(size); next = new Int32Array(size); }
      if (!rowY || rowY.length < high) { rowY = new Int32Array(high + 16); rowOf = new Int32Array(high + 16); rowCall = new Uint32Array(high + 16); first = new Int32Array(high + 16); last = new Int32Array(high + 16); lo = new Int32Array(high + 16); hi = new Int32Array(high + 16); }
      call++; n = rows = 0; top = y0;
    },
    /** Where cell (x, y) is in the table: below 0 when it is not in it yet, and then `~` that is its place. */
    find(x, y) {
      const key = (y + 32768) * 65536 + x + 32768;
      let k = (Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b)) >>> 7 & size - 1;
      while (calls[k] === call) { if (keys[k] === key) return k; k = k + 1 & size - 1; }
      keys[k] = key;
      return ~k;
    },
    take(k) { calls[~k] = call; },
    // flat: it is drawn as it is. Otherwise only the outermost of its row on its side is.
    add(x, y, glyph, angle, flat, left) {
      const q = y - top;
      if (rowCall[q] !== call) { rowCall[q] = call; rowOf[q] = rows; rowY[rows] = y; first[rows] = last[rows] = lo[rows] = hi[rows] = -1; rows++; }
      const at = rowOf[q], i = n++;
      xs[i] = x; glyphs[i] = glyph; angles[i] = angle; next[i] = -1;
      if (flat) { if (first[at] < 0) first[at] = i; else next[last[at]] = i; last[at] = i; }
      else if (left) { if (lo[at] < 0 || x < xs[lo[at]]) lo[at] = i; } else if (hi[at] < 0 || x > xs[hi[at]]) hi[at] = i;
    },
    // (put gets the angle only where the shape has one.)
    draw(put, round) {
      const one = round ? (i, y) => put(xs[i], y, glyphs[i], angles[i]) : (i, y) => put(xs[i], y, glyphs[i]);
      for (let at = 0; at < rows; at++) {
        const y = rowY[at];
        for (let i = first[at]; i >= 0; i = next[i]) one(i, y);
        if (lo[at] >= 0) one(lo[at], y);
        if (hi[at] >= 0) one(hi[at], y);
      }
      if (size <= 16384) spare.push(rim);                // (one for a shape as large as a map isn't kept)
    },
  };
  return rim;
}

// The outline of an ellipse: put(x, y, glyph, angle). Each cell on the edge
// gets one glyph, chosen by where that cell sits round the ellipse, so the
// outline is the same on both sides and does not depend on drawing order.
export function strokeEllipse(put, cx, cy, rx, ry, opts = {}) {
  if (!(rx > 0 && ry > 0) || !Number.isFinite(cx + cy + rx + ry)) return;
  const aspect = opts.aspect || 2, g = opts.glyphs || ROUND, small = ry < (opts.smallBelow === undefined ? 2.6 : opts.smallBelow);
  const n = Math.max(16, Math.ceil((rx + ry) * 8)), rim = spare.pop() || createRim();
  rim.begin(n, Math.floor(cy - ry) - 1, Math.floor(cy + ry) + 1);
  // One glyph a side on every row but the flat top and bottom, so a slanted
  // edge is one character thick.
  for (let k = 0; k < n; k++) {
    const around = k / n * Math.PI * 2;
    // Just under half a cell inside the true edge: the outermost cells a fill covers.
    const x = Math.floor(cx + Math.cos(around) * Math.max(0, rx - 0.49)), y = Math.floor(cy + Math.sin(around) * Math.max(0, ry - 0.49)), place = rim.find(x, y);
    if (place >= 0) continue;
    rim.take(place);
    const a = Math.atan2((y + 0.5 - cy) / ry, (x + 0.5 - cx) / rx), c = Math.cos(a), s = Math.sin(a);
    // Which way the edge runs here, on screen.
    const tx = -rx * s, ty = ry * c * aspect, t = Math.abs(Math.atan2(ty, tx)) * 180 / Math.PI;
    let ch, flat = false;
    if (t < 24 || t > 156) { ch = s < 0 ? g.top : g.bottom; flat = true; }
    else if (t > 66 && t < 114) ch = c < 0 ? g.left : g.right;
    else if (small) ch = s < 0 ? (c < 0 ? g.tl : g.tr) : (c < 0 ? g.bl : g.br);
    else ch = tx * ty > 0 ? g.down : g.up;
    rim.add(x, y, ch, a, flat, c < 0);
  }
  rim.draw(put, true);
}

// Every cell whose centre lies inside the ellipse: put(x, y, u, v) with
// (u, v) the point in the ellipse's own -1..1 coordinates (for domes, sheen).
export function fillEllipse(put, cx, cy, rx, ry) {
  if (!(rx > 0 && ry > 0) || !Number.isFinite(cx + cy + rx + ry)) return;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    const v = (y + 0.5 - cy) / ry;
    if (v < -1 || v > 1) continue;
    const half = rx * Math.sqrt(1 - v * v);
    for (let x = Math.ceil(cx - half - 0.5); x + 0.5 <= cx + half; x++) put(x, y, (x + 0.5 - cx) / rx, v);
  }
}

// The convex hull of a set of points, as a closed outline in order (fillPoly
// and strokePoly take it). The solid swept between two outlines is the hull
// of both: a thing standing on a table seen from an eye that looks down at
// it is the hull of its foot and its lifted top (the strip the top does not
// cover is its front). Points that are not finite are left out; fewer than
// three distinct points give what there is.
export function hull(pts) {
  const ps = pts.filter((p) => Number.isFinite(p[0] + p[1])).map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (ps.length < 3) return ps;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of ps) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

// Every cell whose centre lies inside the polygon (even-odd): put(x, y).
export function fillPoly(put, pts) {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { if (!Number.isFinite(p[0] + p[1])) return; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const xs = [];
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
    const py = y + 0.5;
    xs.length = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if ((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) xs.push(a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    for (let k = 1; k < xs.length; k++) { const v = xs[k]; let j = k - 1; while (j >= 0 && xs[j] > v) { xs[j + 1] = xs[j]; j--; } xs[j + 1] = v; }      // (two to four of them: sooner put in order by hand)
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x + 0.5 < xs[k + 1]; x++) put(x, y);
  }
}

// Every cell whose centre lies in the box, its left and top edge included and
// its right and bottom not, so a shape one cell wide stays one cell wide
// wherever it stands (on an exact half it was two, and pulsed as it moved).
export function fillRect(put, x0, y0, x1, y1) {
  if (!Number.isFinite(x0 + y0 + x1 + y1)) return;
  for (let y = Math.ceil(y0 - 0.5); y + 0.5 < y1; y++) for (let x = Math.ceil(x0 - 0.5); x + 0.5 < x1; x++) put(x, y);
}

// A fat line (a capsule): every cell within `half` rows of the segment.
// put(x, y, t, d): t is 0..1 along it, d is 0 on the centre line and 1 at the
// edge. For sleeves, fingers, a stick of chalk.
export function fillCapsule(put, x0, y0, x1, y1, half, aspect = 2) {
  if (!(half > 0) || !Number.isFinite(x0 + y0 + x1 + y1 + half)) return;
  const hx = half * aspect, h2 = half * half;
  const ax = x0 / aspect, bx = x1 / aspect, dx = bx - ax, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-9;
  for (let y = Math.floor(Math.min(y0, y1) - half); y <= Math.ceil(Math.max(y0, y1) + half); y++) {
    for (let x = Math.floor(Math.min(x0, x1) - hx); x <= Math.ceil(Math.max(x0, x1) + hx); x++) {
      const px = (x + 0.5) / aspect - ax, py = y + 0.5 - y0;
      let t = (px * dx + py * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qy = py - dy * t, q = qx * qx + qy * qy;
      if (q <= h2) put(x, y, t, Math.sqrt(q) / half);
    }
  }
}

// The outline of any closed shape given as points (a lumpy stone, a crumpled
// rag): put(x, y, glyph). Like strokeEllipse it picks each cell's glyph from
// which way the edge runs there and which side of the shape the cell is on,
// keeps one glyph a side per row so a slanted edge is one character thick,
// and gives a small shape soft corners. The cells it writes are the
// outermost cells fillPoly covers, so a fill and its outline line up.
export function strokePoly(put, pts, opts = {}) {
  const n = pts.length;
  if (n < 3) return;
  const aspect = opts.aspect || 2, g = opts.glyphs || ROUND;
  let cx = 0, cy = 0, y0 = Infinity, y1 = -Infinity;
  let long = 0;                                       // (how many steps its edges take together)
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    cx += p[0]; cy += p[1]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
    long += Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) * 3));
  }
  if (!Number.isFinite(long)) return;
  cx /= n; cy /= n;
  const small = (y1 - y0) / 2 < (opts.smallBelow === undefined ? 2.6 : opts.smallBelow);
  const rim = spare.pop() || createRim();
  rim.begin(long, Math.floor(y0) - 1, Math.floor(y1) + 1);
  // Is this cell one the fill covers (its centre inside the shape)?
  const covered = (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    let odd = false;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) && px < a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) odd = !odd; }
    return odd;
  };
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3));
    const t = Math.abs(Math.atan2(dy * aspect, dx)) * 180 / Math.PI;      // which way this edge runs, on screen
    for (let k = 0; k < steps; k++) {
      const px = a[0] + dx * k / steps, py = a[1] + dy * k / steps;
      // Just under half a cell inside the true edge; at a sharp tip, where
      // that cell's centre is still outside, a little further in.
      const ox = px - cx, oy = py - cy, len = Math.sqrt(ox * ox + oy * oy) || 1;
      let x = 0, y = 0, place = 0;
      for (let go = 0; go < 3; go++) {
        const k = Math.min(go === 0 ? 0.49 : go === 1 ? 1 : 1.6, len) / len;
        x = Math.floor(px - ox * k); y = Math.floor(py - oy * k); place = rim.find(x, y);
        // (One that is known was covered: most steps end here, as three of them go to a cell.)
        if (place >= 0) break;
        if (covered(x, y)) { rim.take(place); break; }
        place = 0;
      }
      if (place >= 0) continue;
      const left = x + 0.5 < cx, upper = y + 0.5 < cy;
      let ch, flat = false;
      if (t < 24 || t > 156) { ch = upper ? g.top : g.bottom; flat = true; }
      else if (t > 66 && t < 114) ch = left ? g.left : g.right;
      else if (small) ch = upper ? (left ? g.tl : g.tr) : (left ? g.bl : g.br);
      else ch = dx * dy > 0 ? g.down : g.up;
      rim.add(x, y, ch, 0, flat, left);
    }
  }
  rim.draw(put, false);
}

// A space of your own units (metres, sprite pixels, whatever the scene is
// measured in), laid on the grid: where its origin lands (in cells), how
// many columns one unit is across, and how far it is turned. Every shape
// helper above, in those units: no conversion at every call, no hand-rolled
// sin and cos. y runs down, as rows do; `angle` is in radians, clockwise on
// screen. One unit across is `scale` columns and `scale / aspect` rows, so a
// circle stays round on screen. `moved` and `turned` give a space for a part
// (an arm, a tail) that moves with the one it hangs from.
export function createSpace({ x = 0, y = 0, scale = 1, angle = 0, aspect = 2 } = {}) {
  const cos = Math.cos(angle), sin = Math.sin(angle), sy = scale / aspect;
  // Turned on screen (where a column is 1 / aspect as tall as it is wide),
  // so the turn looks like a turn and not a shear.
  const toCell = (p) => [x + (p[0] * cos - p[1] * sin) * scale, y + (p[0] * sin + p[1] * cos) * sy];
  const toUnit = (cx, cy) => { const u = (cx - x) / scale, v = (cy - y) / sy; return [u * cos + v * sin, -u * sin + v * cos]; };
  const ellipse = (c, rx, ry, turn = 0, n = Math.max(16, Math.ceil((rx + ry) * scale * 2))) => {
    const out = [], tc = Math.cos(turn), ts = Math.sin(turn);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; out.push(toCell([c[0] + ex * tc - ey * ts, c[1] + ex * ts + ey * tc])); }
    return out;
  };
  const space = {
    x, y, scale, angle, aspect, toCell, toUnit,
    /** Columns across for a length in units. */
    cols: (len) => len * scale,
    /** Rows down for a length in units. */
    rows: (len) => len * sy,
    /** The points of an ellipse (centre c, radii rx and ry, itself turned by `turn`), in cells. */
    ellipse,
    /** Points given in units, in cells. */
    poly: (pts) => pts.map(toCell),
    fillPoly: (put, pts) => fillPoly(put, pts.map(toCell)),
    strokePoly: (put, pts, opts = {}) => strokePoly(put, pts.map(toCell), { aspect, ...opts }),
    // put(x, y, u, v): (u, v) the cell's place in the ellipse, -1..1, as fillEllipse gives.
    fillEllipse: (put, c, rx, ry, turn = 0) => {
      const tc = Math.cos(turn), ts = Math.sin(turn);
      fillPoly((cx, cy) => { const p = toUnit(cx + 0.5, cy + 0.5), dx = p[0] - c[0], dy = p[1] - c[1]; put(cx, cy, (dx * tc + dy * ts) / rx, (-dx * ts + dy * tc) / ry); }, ellipse(c, rx, ry, turn));
    },
    strokeEllipse: (put, c, rx, ry, turn = 0, opts = {}) => strokePoly(put, ellipse(c, rx, ry, turn), { aspect, ...opts }),
    strokeLine: (put, a, b, opts = {}) => { const p = toCell(a), q = toCell(b); strokeLine(put, p[0], p[1], q[0], q[1], { aspect, ...opts }); },
    // `half` in units: how far either side of the line the capsule reaches.
    fillCapsule: (put, a, b, half) => { const p = toCell(a), q = toCell(b); fillCapsule(put, p[0], p[1], q[0], q[1], half * sy, aspect); },
    moved: (dx, dy) => { const c = toCell([dx, dy]); return createSpace({ x: c[0], y: c[1], scale, angle, aspect }); },
    turned: (turn, about = [0, 0]) => { const c = toCell(about), s2 = createSpace({ x: c[0], y: c[1], scale, angle: angle + turn, aspect }), back = s2.toCell([-about[0], -about[1]]); return createSpace({ x: back[0], y: back[1], scale, angle: angle + turn, aspect }); },
  };
  return space;
}
