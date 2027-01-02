// fried-light.js -- optional addon: lighting for a character grid.
//
// fried-grid's createLight adds up soft blobs of light. That is enough for a
// glow; it is not a lighting system: nothing casts a shadow, nothing has a
// lit side and a dark side. This addon is the system. You give it, per cell,
// how HIGH the thing in that cell stands off the ground, and a list of
// lights with a height of their own. It works out:
//
//   - a normal for every cell from the slope of the heights (so a stone is
//     brighter on the side toward the candle);
//   - how much each light reaches each cell: falling off with distance, and
//     with how squarely it strikes the surface there;
//   - shadows: it sweeps outward from each light along a ray to every cell
//     on the edge of the light's reach, keeping the horizon (the steepest
//     thing met so far); a cell that lies below that horizon is in shadow.
//     Every cell on a ray is visited, so a thing one cell wide throws a whole
//     shadow. A tall thing near a low light throws a long one; raise the
//     light and it shortens. Hands and sleeves throw shadows too.
//   - spill: whatever shines by itself (a flame, a live rune) lights the
//     cells round it.
//
// For a map seen from above there is a sun, too: paint() takes a picture that
// was painted flat and an hour of the day, and lights it from the same
// heights: a lit side and a dark side, shadows that lengthen toward dusk, a
// little darkness where a wall or a tree meets the ground, lamps by night.
//
// Two ways to use the lamps by themselves. Frame by frame: normals(), ambient(), point() for each
// light, finish(). Or KEPT: relight({ ambient, fields, lights }) remembers
// each light's share and, called again, works out only what a changed height
// or a changed light can have altered (a hand moving across a desk re-sweeps
// the wedge of rays that pass through where the hand was and is, not the
// room). restore() then puts the kept light in r, g, b for this frame's
// quick lights to go on top.
//
// Units: positions are in cells; heights and light heights are in ROWS (the
// height of one cell), so a height of 2 is as tall as two rows are deep.
// `aspect` is cell height / cell width. Plain data, runs in Node.

// A mistake in what is given leaves one light or one field out (a NaN added up
// would put the whole picture out), and is said once, not sixty times a second.
const said = new Set();
function warn(kind, what) { if (said.has(kind)) return; said.add(kind); console.warn("fried-light: " + what); }

const WHITE = [1, 1, 1];
// A light's colour: [r, g, b] with 1 for full, or 0xRRGGBB as colours are everywhere else in fried.
function tint(c) {
  if (c === undefined || c === null) return WHITE;
  if (typeof c === "number") return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  if (c.length >= 3 && Number.isFinite(c[0] + c[1] + c[2])) return c;
  warn("color", `a light's color is [r, g, b] (1 is full) or 0xRRGGBB, not ${JSON.stringify(c)}: taken as white`);
  return WHITE;
}
function placed(x, y, h, power) {
  if (Number.isFinite(x + y + h + power)) return true;
  warn("place", `a light needs numbers for x, y (cells), h (rows) and power; got x ${x}, y ${y}, h ${h}, power ${power}: that light is left out`);
  return false;
}

// Daylight: how much a side turned to the sun gains, how dark a closed-in corner is, the most steps toward the sun.
const SIDE = 0.55, CLOSED = 0.3, MOST = 96;
// The hours of a day: [hour, sky, sun, how high the sun is (rows up for a row along)]. Open ground gets sky + sun. (Between sun and
// moon there is neither: the shadows of one are gone before those of the other come from elsewhere.)
/** @type {[number, number[], number[], number][]} */
const HOURS = [
  [0, [0.27, 0.32, 0.47], [0.08, 0.10, 0.14], 0.9], [4.4, [0.27, 0.32, 0.47], [0.08, 0.10, 0.14], 0.9],
  [5.4, [0.46, 0.48, 0.61], [0, 0, 0], 0.4], [6, [0.44, 0.44, 0.54], [0.26, 0.17, 0.10], 0.34], [7.5, [0.50, 0.51, 0.58], [0.47, 0.38, 0.25], 0.5], [10, [0.50, 0.53, 0.60], [0.50, 0.46, 0.37], 0.8],
  [12.5, [0.50, 0.53, 0.60], [0.50, 0.47, 0.40], 1], [15.5, [0.50, 0.52, 0.59], [0.50, 0.45, 0.35], 0.76], [17.5, [0.47, 0.47, 0.56], [0.47, 0.33, 0.18], 0.42],
  [18.8, [0.38, 0.38, 0.52], [0.29, 0.16, 0.10], 0.32], [19.6, [0.44, 0.43, 0.61], [0, 0, 0], 0.4], [21, [0.27, 0.32, 0.47], [0.08, 0.10, 0.14], 0.9], [24, [0.27, 0.32, 0.47], [0.08, 0.10, 0.14], 0.9],
];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The light of an hour (0 to 24, any part of one): { sky, sun, from, high }, for daylight() and paint(). */
export function dayAt(hour) {
  hour = ((Number.isFinite(hour) ? hour : 12) % 24 + 24) % 24;
  let k = 1; while (HOURS[k][0] < hour) k++;
  const a = HOURS[k - 1], b = HOURS[k], t = (hour - a[0]) / (b[0] - a[0]);
  // The sun goes from the left over the top to the right, and never below: lit from under, a hill reads as a hole. The moon stands at the upper left.
  const turn = hour < 5.4 || hour > 19.6 ? 0.72 : Math.PI * (0.06 + 0.88 * Math.max(0, Math.min(1, (hour - 5.4) / 13.8)) ** 1.25);
  return { sky: mix3(a[1], b[1], t), sun: mix3(a[2], b[2], t), from: [-Math.cos(turn), -0.35 - 0.65 * Math.sin(turn)], high: a[3] + (b[3] - a[3]) * t };
}
const NOON = dayAt(12.5);
/**
 * The same light for a scene of models (fried-mesh): `{ camera, meshes, lights, ...sceneLight(hour) }`. The picture's right is the scene's x and
 * its bottom is z, as a map laid flat; turn: the sun's way turned by so many degrees, for a scene that is looked at from another side. day: an hour, 0 to 24, or a light of your own ({ sky, sun, from, high }; what it leaves out is noon's).
 * front: for a scene seen from the side (fried-relief, or a camera that looks along the ground): the sun as far to the left or right and as high, but on our side.
 * glow: how much of a low sun's light comes round to the far side too, 0 (none of it) to 1 (half of it), as on a beach at six. The lit side stays as it is, and at noon and by night nothing changes.
 * @param {number | { sky?: any, sun?: any, from?: ArrayLike<number>, high?: number }} [day]
 * @param {{ turn?: number, front?: boolean, glow?: number }} [options]
 */
export function sceneLight(day = 12.5, { turn = 0, front = false, glow = 0 } = {}) {
  const { sky, sun, from, high } = typeof day === "number" ? dayAt(day) : { ...NOON, ...day }, a = turn * Math.PI / 180, x = from[1] * Math.sin(a) - from[0] * Math.cos(a), far = -from[0] * Math.sin(a) - from[1] * Math.cos(a), z = front ? -Math.abs(far) : far, y = -high * Math.hypot(x, z), l = Math.hypot(x, y, z) || 1;
  // (Open ground at noon gets sky + sun, as it does on a map: the sun stands halfway up there, so it is as much stronger.)
  const ambient = typeof sky === "number" ? [16, 8, 0].map((k) => (sky >> k & 255) / 255) : [...sky]; let power = Math.SQRT2;
  if (glow > 0) { const low = Math.max(0, Math.min(1, (0.9 - high) / 0.45)), part = Math.min(1, glow) * 0.5 * low, c = tint(sun); for (let k = 0; k < 3; k++) ambient[k] += c[k] * power * part; power *= 1 - part; }
  return { sun: { dir: [x / l, y / l, z / l], col: sun, power }, ambient };
}
// (fried-grid's SMALL, by its number: this file needs no other.)
const SMALL = 0x10fffd;
// A colour in a light, and as much of it lost in the haze as `far` says.
function tone(c, r, g, b, far, hr, hg, hb) {
  let x = (c >> 16 & 255) * r, y = (c >> 8 & 255) * g, z = (c & 255) * b;
  if (far) { x += (hr - x) * far; y += (hg - y) * far; z += (hb - z) * far; }
  return (x > 255 ? 255 : x) << 16 | (y > 255 ? 255 : y) << 8 | (z > 255 ? 255 : z);
}

/**
 * `smooth`: fried-smooth's setting, for paint(): the smoother, the finer the steps its light comes in, and a mover's shadow goes with
 * them between two cells. Left out, or at 8-bit: steps of 1/32, and whole cells.
 * @param {number} cols
 * @param {number} rows
 * @param {{ aspect?: number, smooth?: { value: number } | null }} [options]
 */
export function createLighting(cols, rows, { aspect = 2, smooth = null } = {}) {
  if (smooth && typeof smooth.value !== "number") throw new TypeError(`fried-light: smooth is createSmooth({ value: 0.5 }), from fried-smooth.js, and got ${JSON.stringify(smooth)}`);
  if (!(cols >= 0 && rows >= 0 && aspect > 0)) warn("size", `createLighting(cols, rows, { aspect }) needs numbers, aspect above 0; got ${cols}, ${rows}, ${aspect}`);
  cols = Math.max(0, Math.floor(cols) || 0); rows = Math.max(0, Math.floor(rows) || 0);      // (part of a column would shear every row after the first)
  const n = cols * rows;

  // A field of light laid over this one has to be the same size: one kept from before a resize is not.
  function fits(field) {
    if (field && field.r && field.r.length >= n && (field.cols === undefined || field.cols === cols)) return true;
    warn("field", field && field.r ? `a light field of ${field.cols === undefined ? field.r.length + " cells" : field.cols + " x " + field.rows} does not fit this ${cols} x ${rows} lighting (make it again after a resize): left out` : "a light field is { r, g, b } (as createLight or createLighting makes): left out");
    return false;
  }

  // Boxes of cells, [x0, y0, x1, y1]. What two have in common (null: nothing); and what is left of one without the other.
  const ALL = [0, 0, cols - 1, rows - 1];
  function common(a, b) { if (!a || !b) return null; const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]); return x0 > x1 || y0 > y1 ? null : [x0, y0, x1, y1]; }
  function without(a, b) {
    const c = common(a, b), out = []; if (!a) return out; if (!c) return [a];
    if (c[1] > a[1]) out.push([a[0], a[1], a[2], c[1] - 1]); if (c[3] < a[3]) out.push([a[0], c[3] + 1, a[2], a[3]]);
    if (c[0] > a[0]) out.push([a[0], c[1], c[0] - 1, c[3]]); if (c[2] < a[2]) out.push([c[2] + 1, c[1], a[2], c[3]]);
    return out;
  }
  const moved = (b, dx, dy) => b && common([b[0] - dx, b[1] - dy, b[2] - dx, b[3] - dy], ALL);
  // A sheet of numbers after the view went `dx` columns and `dy` rows on: what is new to it is 0.
  function shift(a, dx, dy) {
    const by = dy * cols + dx; if (by > 0) a.copyWithin(0, by); else if (by < 0) a.copyWithin(-by, 0);
    if (dy > 0) a.fill(0, (rows - dy) * cols); else if (dy < 0) a.fill(0, 0, -dy * cols);
    if (dx) for (let y = 0; y < rows; y++) { const o = y * cols; if (dx > 0) a.fill(0, o + cols - dx, o + cols); else a.fill(0, o, o - dx); }
  }
  // The edges of a sheet that slid, as boxes: what came in, and the last cells on the side something went out of. `kept` is what was there before.
  function edgesOf(kept, slidX, slidY) {
    const out = [];
    if (slidX) out.push([0, 0, kept[0], rows - 1], [kept[2], 0, cols - 1, rows - 1]);
    if (slidY) out.push([0, 0, cols - 1, kept[1]], [0, kept[3], cols - 1, rows - 1]);
    return out;
  }

  // Normals from the height field, for the cells of a box.
  function normalsIn(x0, y0, x1, y1) {
    const h = L.height, { nx, ny, nz } = L;
    for (let y = y0; y <= y1; y++) {
      const o = y * cols, up = (y > 0 ? y - 1 : y) * cols, dn = (y < rows - 1 ? y + 1 : y) * cols;
      for (let x = x0; x <= x1; x++) {
        const i = o + x;
        // Slope per row of distance (a column is 1 / aspect of a row wide).
        const sx = (h[o + (x < cols - 1 ? x + 1 : x)] - h[o + (x > 0 ? x - 1 : x)]) * aspect * 0.5;
        const sy = (h[dn + x] - h[up + x]) * 0.5;
        const inv = 1 / Math.sqrt(sx * sx + sy * sy + 1);
        if (inv > 0) { nx[i] = -sx * inv; ny[i] = -sy * inv; nz[i] = inv; }
        else { nx[i] = 0; ny[i] = 0; nz[i] = 1; }       // beside something endlessly tall, or a NaN: flat, not a hole in the light
      }
    }
  }

  // One ray of the horizon sweep: from the light at (x, y), `h` rows up, to
  // the middle of cell (tx, ty). Along it, the smallest slope (from the light
  // down to a cell's top) met so far is the horizon; a cell whose own slope
  // is steeper lies below it, and `vis` there is lowered (never raised).
  // A step that goes across a corner passes through one of the two cells
  // beside it: that cell is part of the horizon too, or the light would shine
  // through a wall one cell thick that runs diagonally.
  function ray(vis, x, y, h, tx, ty, xa, xb, ya, yb, upto = 1) {
    const H = L._ground || L.height, ddx = tx + 0.5 - x, ddy = ty + 0.5 - y, steps = Math.ceil(Math.max(Math.abs(ddx), Math.abs(ddy)));
    if (steps < 1) return;
    const sx = ddx / steps, sy = ddy / steps, dStep = Math.sqrt((sx / aspect) * (sx / aspect) + sy * sy);
    const ix = 1 / sx, iy = 1 / sy;
    let sMin = Infinity, rMin = 0, qx = Math.floor(x), qy = Math.floor(y);
    for (let s = 1, z = upto < 1 ? Math.min(steps, Math.ceil(upto * steps) + 1) : steps; s <= z; s++) {
      const px = Math.floor(x + sx * s), py = Math.floor(y + sy * s);
      if (px !== qx && py !== qy) {
        // When the ray crosses from column to column, and from row to row, in steps.
        const tc = ((sx > 0 ? px : qx) - x) * ix, tr = ((sy > 0 ? py : qy) - y) * iy;
        const kx = tc < tr ? px : qx, ky = tc < tr ? qy : py, d = (tc + tr) * 0.5 * dStep;
        if (d >= 0.55 && kx >= xa && kx <= xb && ky >= ya && ky <= yb) {
          const m = (h - H[ky * cols + kx]) / d;
          if (m <= sMin) { sMin = m; rMin = d; }
        }
      }
      qx = px; qy = py;
      if (px < xa || px > xb || py < ya || py > yb) continue;
      const d = s * dStep;
      if (d < 0.55) continue;                     // the light's own cell is not in its way
      const i = py * cols + px, m = (h - H[i]) / d;
      if (m > sMin) {
        const over = rMin * (m - sMin);           // how far the horizon's thing stands above the ray to here
        if (over > 0.08) { const v = over > 0.45 ? 0 : 1 - over / 0.45; if (v < vis[i]) vis[i] = v; }
      } else if (m <= sMin) { sMin = m; rMin = d; }
    }
  }
  // The whole sweep: a ray to every cell on the rim of the light's box.
  function sweep(vis, x, y, h, xa, xb, ya, yb) {
    for (let cy = ya; cy <= yb; cy++) vis.fill(1, cy * cols + xa, cy * cols + xb + 1);
    for (let tx = xa; tx <= xb; tx++) { ray(vis, x, y, h, tx, ya, xa, xb, ya, yb); if (yb !== ya) ray(vis, x, y, h, tx, yb, xa, xb, ya, yb); }
    for (let ty = ya + 1; ty < yb; ty++) { ray(vis, x, y, h, xa, ty, xa, xb, ya, yb); if (xb !== xa) ray(vis, x, y, h, xb, ty, xa, xb, ya, yb); }
  }
  // The same, but only the rays that come through the box E (what is seen of it), and only as far as there: the same answer in E.
  // They go to the rim of the light's own box (R) also where the sheet cuts it off, or a view that slides would send others each time.
  function sweepTo(vis, x, y, h, xa, xb, ya, yb, E, R) {
    const x0 = E[0], y0 = E[1], x1 = E[2] + 1, y1 = E[3] + 1; let count = 0;
    for (let cy = Math.max(ya, E[1]); cy <= yb && cy <= E[3]; cy++) vis.fill(1, cy * cols + Math.max(xa, E[0]), cy * cols + Math.min(xb, E[2]) + 1);
    const go = (tx, ty) => {
      if (enters(x, y, tx + 0.5, ty + 0.5, x0, y0, x1, y1) < 0) return;
      const back = enters(tx + 0.5, ty + 0.5, x, y, x0, y0, x1, y1);
      ray(vis, x, y, h, tx, ty, xa, xb, ya, yb, back < 0 ? 1 : 1 - back); count++;
    };
    for (let tx = R[0]; tx <= R[2]; tx++) { go(tx, R[1]); if (R[3] !== R[1]) go(tx, R[3]); }
    for (let ty = R[1] + 1; ty < R[3]; ty++) { go(R[0], ty); if (R[2] !== R[0]) go(R[2], ty); }
    return count;
  }
  // Nothing stands in the box, so nothing throws a shadow in it (a lamp over open road).
  function bare(xa, xb, ya, yb) {
    const H = L._ground || L.height;
    for (let cy = ya; cy <= yb; cy++) for (let i = cy * cols + xa, z = cy * cols + xb; i <= z; i++) if (H[i] !== 0) return false;
    return true;
  }
  // Which way each ray of a kept light's rim points, in the order they are
  // swept: worked out when a part of them is wanted, once for each place it
  // stands (a light that moves at every step never needs it).
  function rimOf(s) {
    if (!s.turned) return s.rimA;
    s.turned = false;
    const { x, y, xa, xb, ya, yb } = s, count = (xb - xa + 1) * (yb !== ya ? 2 : 1) + Math.max(0, yb - ya - 1) * (xb !== xa ? 2 : 1);
    if (!s.rimA || s.rimA.length < count) s.rimA = new Float32Array(count);
    let k = 0;
    for (let tx = xa; tx <= xb; tx++) { s.rimA[k++] = Math.atan2(ya + 0.5 - y, tx + 0.5 - x); if (yb !== ya) s.rimA[k++] = Math.atan2(yb + 0.5 - y, tx + 0.5 - x); }
    for (let ty = ya + 1; ty < yb; ty++) { s.rimA[k++] = Math.atan2(ty + 0.5 - y, xa + 0.5 - x); if (xb !== xa) s.rimA[k++] = Math.atan2(ty + 0.5 - y, xb + 0.5 - x); }
    return s.rimA;
  }
  // Where the straight line from (ax, ay) to (bx, by) enters the box, as a
  // part of the way along it (0..1); -1 if it never does.
  function enters(ax, ay, bx, by, x0, y0, x1, y1) {
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    if (dx === 0) { if (ax < x0 || ax > x1) return -1; }
    else { let a = (x0 - ax) / dx, b = (x1 - ax) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return -1; }
    if (dy === 0) { if (ay < y0 || ay > y1) return -1; }
    else { let a = (y0 - ay) / dy, b = (y1 - ay) / dy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return -1; }
    return t0;
  }
  // Where things STAND, for a picture that said so (stands): each is put down on its row of ground, as many rows deep as it takes and
  // as tall as its tallest cell in that column (whoever walks about comes after: tread). What is not drawn up the screen is where it is.
  // Returns how many rows up the screen a cell is from its foot at most, and how deep a thing is at most.
  const laid = { reach: 0, thick: 0, top: 0 };
  function layGround(out) {
    const H = L.height, F = L.foot, D = L.deep;
    let reach = 0, thick = 0, top = 0;
    for (let i = 0; i < n; i++) { const v = H[i]; out[i] = F !== null && D[i] > 0 ? 0 : v >= -99 && v <= 99 ? v : v > 99 ? 99 : v < -99 ? -99 : 0; }
    if (F !== null) for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      if (!(D[i] > 0)) continue;
      const f = F[i], h = H[i] > 99 ? 99 : H[i] >= -99 ? H[i] : H[i] < -99 ? -99 : 0;
      if (f > reach) reach = f; if (D[i] > thick) thick = D[i];
      const foot = Math.round(y + f);
      for (let v = Math.max(0, foot - Math.max(1, Math.round(D[i])) + 1); v <= foot && v < rows; v++) if (h > out[v * cols + x]) out[v * cols + x] = h;
    }
    for (let i = 0; i < n; i++) if (out[i] > top) top = out[i];
    laid.reach = Math.ceil(reach); laid.thick = Math.ceil(thick); laid.top = top;
    return out;
  }
  // Puts whoever walks about on that ground. Returns the tallest of them; `runs` gets the cells they stand on, [row, from, to].
  function tread(out, movers, runs = null) {
    let top = 0;
    if (movers) for (const m of movers) {
      const { x, foot, wide = 1, tall = 1.6 } = m, v = Math.floor(foot), a = Math.max(0, Math.floor(x)), h = tall > 99 ? 99 : tall;
      if (smooth && smooth.value > 0) { top = Math.max(top, glide(out, x, foot, wide, h, runs)); continue; }
      if (!(v >= 0 && v < rows && tall > 0)) continue;
      let u = a;
      for (; u < x + wide && u < cols; u++) if (tall > out[v * cols + u]) { out[v * cols + u] = h; if (h > top) top = h; }
      if (runs && u > a) runs.push([v, a, u - 1]);
    }
    return top;
  }
  // The same for one who is between two cells: the taller in each the more of them is in it, so their shadow leaves one as it comes
  // into the next. (By the root: straight, it is a third thinner half way, and throbs.)
  function glide(out, x, foot, wide, tall, runs) {
    let top = 0;
    if (!(tall > 0)) return top;
    for (let v = Math.max(0, Math.floor(foot)), z = Math.floor(foot) + 1; v <= z && v < rows; v++) {
      const down = 1 - Math.abs(foot - v); let from = -1, to = -1;
      if (!(down > 0)) continue;
      for (let u = Math.max(0, Math.floor(x)); u < x + wide && u < cols; u++) {
        const h = tall * Math.sqrt(down * (Math.min(u + 1, x + wide) - Math.max(u, x)));
        if (h > 0) { if (from < 0) from = u; to = u; }
        if (h > out[v * cols + u]) { out[v * cols + u] = h; if (h > top) top = h; }
      }
      if (runs && from >= 0) runs.push([v, from, to]);
    }
    return top;
  }
  // What a lamp gives a cell that is drawn up the screen. It stands on another row than it is drawn on, and may well be higher than
  // the lamp: a fire on the ground lights the wall before it and the side of the roof that is turned to it. `q` is the falloff's
  // part of the way, `dx` across from the lamp in rows.
  function standing(i, cy, dx, y, h, q) {
    const up = Math.min(L.foot[i], L.height[i]), dy = cy + L.foot[i] + 0.5 - y, dz = h - up, wall = L.upright[i] > 0 ? L.upright[i] : 0;
    const ax = L.nx[i], ay = 0.75 + 0.25 * wall, az = L.nz[i] * (0.6 - 0.5 * wall), len = Math.sqrt((dx * dx + dy * dy + dz * dz) * (ax * ax + ay * ay + az * az));
    const facing = len > 0 ? ((-dx * ax - dy * ay + dz * az) / len + 0.2) / 1.2 : 1;
    return (1 - q) * (1 - q) * (0.12 + 0.88 * (facing > 0 ? facing : 0)) * 1.25;
  }
  // The row of ground where such a cell asks whether the lamp is in sight: just before its thing or just behind it, on the lamp's
  // side, or its own body would be in the way.
  function asks(i, cy, y, ya, yb) {
    const foot = Math.round(cy + L.foot[i]), back = foot - Math.max(1, Math.round(L.deep[i])), row = y >= foot + 1 ? foot + 1 : y <= back ? back : foot;
    return row < ya ? ya : row > yb ? yb : row;
  }
  // How much of a light gets to each cell of a box (its colour and power left
  // out): written to `out`, 0 where none does. `vis` is the sweep's answer,
  // or null for a light that casts no shadow. With `mark`, a cell whose share
  // came out different is marked, and its row's `lo` and `hi` widened to it.
  function factors(out, vis, x, y, h, radius, x0, x1, y0, y1, ya, yb, mark = null, lo = null, hi = null) {
    const H = L.height, { nx, ny, nz } = L, inv = 1 / (radius * radius), dark = L.shade, S = L.deep;
    for (let cy = y0; cy <= y1; cy++) {
      const dy = cy + 0.5 - y;
      let a = cols, z = -1;
      for (let cx = x0, i = cy * cols + x0; cx <= x1; cx++, i++) {
        const dx = (cx + 0.5 - x) / aspect, d2 = dx * dx + dy * dy, q = d2 * inv;
        let f = 0;
        if (q < 1 && S !== null && S[i] > 0) { f = standing(i, cy, dx, y, h, q); if (vis) f *= dark + (1 - dark) * vis[asks(i, cy, y, ya, yb) * cols + cx]; }
        else if (q < 1) {
          const dz = h - H[i];
          if (dz > 0.05) {                          // (else the light is below this cell's top)
            let facing = (-dx * nx[i] - dy * ny[i] + dz * nz[i]) / Math.sqrt(d2 + dz * dz);
            if (facing <= 0) facing = 0;
            f = (1 - q) * (1 - q) * (0.35 + 0.65 * facing) * 1.25;
            if (f <= 0.002) f = 0; else if (vis) f *= dark + (1 - dark) * vis[i];
          }
        }
        if (mark) { if (out[i] !== Math.fround(f)) { out[i] = f; mark[i] = 1; if (cx < a) a = cx; z = cx; } }
        else out[i] = f;
      }
      if (z >= 0) { if (a < lo[cy]) lo[cy] = a; if (z > hi[cy]) hi[cy] = z; }
    }
  }

  // The kept lamps' light on one cell that is not seen: a ray from each.
  function lampsAt(x, y) {
    const K = L._keep, i = y * cols + x; if (!K || common(K.seen, [x, y, x, y])) return;
    const one = K.one || (K.one = { f: new Float32Array(n), vis: new Float32Array(n) }); let r = 0, g = 0, b = 0;
    for (const s of K.order) {
      if (x < s.xa || x > s.xb || y < s.ya || y > s.yb) continue;
      const shaded = s.sh && K.swept, row = shaded && L.deep && L.deep[i] > 0 ? asks(i, y, s.y, s.ya, s.yb) : y;
      if (shaded) { one.vis[row * cols + x] = 1; ray(one.vis, s.x, s.y, s.h, x, row, s.xa, s.xb, s.ya, s.yb); }
      factors(one.f, shaded ? one.vis : null, s.x, s.y, s.h, s.radius, x, x, y, y, s.ya, s.yb);
      r += s.cr * one.f[i]; g += s.cg * one.f[i]; b += s.cb * one.f[i];
    }
    L.kept.r[i] = r; L.kept.g[i] = g; L.kept.b[i] = b;
  }

  // -- daylight ---------------------------------------------------------------------
  // What daylight() remembers, made when it is first asked for: a game with lamps only pays nothing for it.
  function createDay() {
    const H = new Float32Array(n), sunny = new Float32Array(n).fill(1), near = new Float32Array(n), leanX = new Float32Array(n), leanY = new Float32Array(n);
    const day = (L.day = { cols, rows, r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n) }), done = { changed: false, whole: false, cells: 0 };
    let first = true, was = "", mixed = "", steps = 0, top = 0, low = 0, south = false;
    // The box in which all of it is known (the part that is seen), and what has slid since the last time: the box of what stayed.
    let seen = null, kept = ALL, slidX = false, slidY = false;
    let sky = WHITE, sun = WHITE, sx = 0, sy = 0, strength = 1, contact = 1;
    // How high the GROUND is taken, spot by spot. Without feet that is the picture's own heights. With them, what is drawn up the
    // screen is put down where it stands: G is that map, T the same with whoever walks about on it (`runs`), T2 as T was the last
    // time. F, D and U are what stands() was last told.
    let T = H, T2 = null, G = null, F = null, D = null, U = null, reach = 0, thick = 0, floor = 0, tallest = 0, runs = [], whoWas = "";
    // The walk toward the sun, the same for every cell: at each step the cell it is in and the one beside it, how much of
    // each it goes through, how far it has risen, and how soft a shadow's edge is by then.
    const dx = new Int32Array(MOST), dy = new Int32Array(MOST), one = new Int32Array(MOST), two = new Int32Array(MOST), part = new Float32Array(MOST), rise = new Float32Array(MOST), edge = new Float32Array(MOST);
    function walk(from, high, longest) {
      const l = Math.hypot(from[0], from[1]) || 1, ux = from[0] / l * aspect, uy = from[1] / l, m = Math.max(Math.abs(ux), Math.abs(uy)), sx = ux / m, sy = uy / m, wide = Math.abs(ux) >= Math.abs(uy);
      steps = 0; south = uy > 0;
      for (let k = 1; k <= MOST && k / m <= longest; k++) {
        const x = sx * k, y = sy * k, across = wide ? y : x, a = Math.floor(across), d = k / m;
        dx[steps] = wide ? Math.round(x) : a; dy[steps] = wide ? a : Math.round(y);
        one[steps] = dy[steps] * cols + dx[steps]; two[steps] = wide ? cols : 1; part[steps] = across - a;
        // (Toward its longest a shadow gives out, or it would end in a line.)
        rise[steps] = high * d + 0.12 + Math.max(0, d / longest - 0.6) * 2.5 * Math.max(1, high * longest * 0.3); edge[steps] = 1 / (0.45 + d * 0.06);
        steps++;
      }
    }
    // How much of the sun gets to the cells of a box. (With `ga` and `gb`, only to those that ask from these rows of ground.)
    function shine(x0, y0, x1, y1, ga = -1, gb = rows) {
      for (let y = y0; y <= y1; y++) for (let x = x0, i = y * cols + x0; x <= x1; x++, i++) {
        // (What is drawn up the screen asks from the ground behind what it is part of, as high up as it is drawn: its own body is
        // no shadow on it.)
        const up = F !== null && D[i] > 0, h = up ? Math.min(F[i], H[i]) : H[i], g = up ? cut(Math.round(south ? y + F[i] + 1 : y + F[i] - D[i]), rows) : y, room = top - h, from = g * cols + x;
        if (g < ga || g > gb) continue;
        let dark = 0;
        for (let k = 0; k < steps; k++) {
          const risen = rise[k];
          if (risen >= room) break;                      // (nothing in the scene is taller than the way to the sun by now)
          const u = x + dx[k], v = g + dy[k];
          if (u < 0 || v < 0 || u >= cols || v >= rows) break;
          const j = from + one[k], q = part[k];
          let t = T[j];
          if (q > 0 && (two[k] === 1 ? u + 1 < cols : v + 1 < rows)) t += (T[j + two[k]] - t) * q;
          const over = (t - h - risen) * edge[k];
          if (over > dark) { dark = over; if (dark >= 1) { dark = 1; break; } }
        }
        sunny[i] = 1 - dark;
      }
    }
    // Which way each cell leans, and how closed in it is. A cell leans toward what is LOWER beside it: the ground at the foot of
    // a wall is level, whatever stands next to it, and the top of the wall falls away on both its sides.
    function stand(x0, y0, x1, y1) {
      for (let y = y0; y <= y1; y++) for (let x = x0, i = y * cols + x0; x <= x1; x++, i++) {
        const h = H[i], l = x > 0 ? h - H[i - 1] : 0, r = x < cols - 1 ? h - H[i + 1] : 0, u = y > 0 ? h - H[i - cols] : 0, d = y < rows - 1 ? h - H[i + cols] : 0;
        const ax = ((r > 0 ? r : 0) - (l > 0 ? l : 0)) * aspect, ay = (d > 0 ? d : 0) - (u > 0 ? u : 0), inv = 1 / Math.sqrt(ax * ax + ay * ay + 1);
        leanX[i] = ax * inv; leanY[i] = ay * inv;
        const up = F !== null && D[i] > 0;
        let c = 0, e = 0;
        for (let k = 0; k < ROUND.length; k += 3) {
          const p = x + ROUND[k], q = y + ROUND[k + 1];
          if (p < 0 || q < 0 || p >= cols || q >= rows) continue;
          const j = q * cols + p, o = H[j] - h;
          if (o > 0.15) c += (o > 1.5 ? 1.5 : o) * ROUND[k + 2];
          if (T2 !== null && !up) { const o = T[j] - h; if (o > 0.15) e += (o > 1.5 ? 1.5 : o) * ROUND[k + 2]; }
        }
        // (With feet the dark lies where a thing stands; behind what is drawn up the screen only a little of it, to set it off.)
        if (up) c = c * 0.6 + (U[i] > 0 ? 0.5 * Math.exp(-F[i] * 1.2) : 0);
        else if (T2 !== null) { e = (e + (T[i] - h > 0.15 ? 0.3 : 0)) * (F === null ? 1 : 0.75); c = Math.max(F === null ? c : c * 0.45, e); }
        near[i] = c;
      }
    }
    let ROUND = new Float32Array(0);
    { const taps = [], far = 1.9, wide = Math.ceil(far * aspect); let sum = 0; for (let y = -1; y <= 1; y++) for (let x = -wide; x <= wide; x++) { const d = Math.hypot(x / aspect, y); if (d > 0 && d < far) { const w = (1 - d / far) ** 1.5 * (y > 0 ? 0.35 : y < 0 ? 1 : 0.8); taps.push(x, y, w); sum += w; } } for (let k = 2; k < taps.length; k += 3) taps[k] /= sum * 0.5; ROUND = Float32Array.from(taps); }
    const boxes = [], ground = [];
    // The ground as it is now, and the boxes in which it is another than before. (`all`: the heights have changed, or it slid.)
    function lay(movers, all) {
      ground.length = 0;
      let who = ""; if (movers) for (const m of movers) who += `${m.x} ${m.foot} ${m.wide} ${m.tall},`;
      if (!all && who === whoWas) return;
      whoWas = who;
      if (all) {
        layGround(G); reach = laid.reach; thick = laid.thick; floor = laid.top;
        T.set(G); runs.length = 0; tallest = tread(T, movers, runs);
        // (What slid in is no change to find: edgesOf has it.)
        if (kept !== ALL) for (const b of without(ALL, kept)) for (let y = b[1]; y <= b[3]; y++) for (let i = y * cols + b[0], z = y * cols + b[2]; i <= z; i++) T2[i] = T[i];
        for (let y = 0; y < rows; y++) differ(y, 0, cols - 1, join);
        T2.set(T);
        return;
      }
      const old = runs; runs = [];
      for (const [y, a, z] of old) for (let i = y * cols + a, e = y * cols + z; i <= e; i++) T[i] = G[i];
      tallest = tread(T, movers, runs);
      for (const list of [old, runs]) for (const [y, a, z] of list) { differ(y, a, z, meet); for (let i = y * cols + a, e = y * cols + z; i <= e; i++) T2[i] = T[i]; }
    }
    function differ(y, from, to, add) {
      let a = -1, z = -1, t = 0;
      for (let x = from, i = y * cols + from; x <= to; x++, i++) { const v = T[i], h = T2[i]; if (v !== h) { if (a >= 0 && x - z > 6) { add(ground, a, y, z, t); a = -1; t = 0; } if (a < 0) a = x; z = x; if (v > t) t = v; if (h > t) t = h; } }
      if (a >= 0) add(ground, a, y, z, t);
    }
    // Everything goes with the view.
    function slide (dx, dy) {
      if (first) return;
      kept = moved(kept, dx, dy); seen = moved(seen, dx, dy);
      if (!kept) { first = true; kept = ALL; slidX = slidY = false; return; }
      for (const a of [H, sunny, near, leanX, leanY, day.r, day.g, day.b]) shift(a, dx, dy);
      if (F) for (const a of [F, D, U]) shift(a, dx, dy);
      if (T2) { shift(T2, dx, dy); }
      if (dx) slidX = true; if (dy) slidY = true;
    }
    // The light of one cell, also outside what is seen.
    function at(x, y) { if (!first && !common(seen, [x, y, x, y])) { stand(x, y, x, y); shine(x, y, x, y); light(x, y, x, y); } return y * cols + x; }
    return { work, slide, at, ground: () => T2 && T };

    function work(of, view, movers) {
      const given = L.height, foot = L.foot, deep = L.deep, upright = L.upright, { from, high, longest } = of, W = view ? common(view, ALL) || [0, 0, -1, -1] : ALL;
      ({ sky, sun, strength, contact } = of);
      done.changed = done.whole = false; done.cells = 0;
      if (foot && !F) { F = new Float32Array(n); D = new Float32Array(n); U = new Float32Array(n); first = true; }
      if (!T2 && (F || movers)) { T = new Float32Array(n); T2 = new Float32Array(n); G = new Float32Array(n); first = true; }
      if (first) { kept = ALL; slidX = slidY = false; seen = null; }
      const key = `${from[0]} ${from[1]} ${high} ${longest}`, mix = `${sky} ${sun} ${from} ${strength} ${contact}`, sunMoved = key !== was, l = Math.hypot(from[0], from[1]) || 1, slid = slidX || slidY, before = top;
      sx = from[0] / l; sy = from[1] / l;
      if (slid) for (const b of without(ALL, kept)) for (let y = b[1]; y <= b[3]; y++) for (let i = y * cols + b[0], z = y * cols + b[2]; i <= z; i++) { H[i] = level(given[i]); if (F !== null) { F[i] = foot[i]; D[i] = deep[i]; U[i] = upright[i]; } }
      // What changed, as a few boxes: a run of changed cells joins the box it lies by.
      let peak = 0, pit = 0; boxes.length = 0;
      for (let y = 0, i = 0; y < rows; y++) {
        let a = -1, z = -1, t = 0;
        for (let x = 0; x < cols; x++, i++) {
          let v = given[i];
          if (!(v >= -99 && v <= 99)) v = level(v);
          if (v > peak) peak = v; else if (v < pit) pit = v;
          const h = H[i];
          let other = v !== h;
          if (F !== null && (F[i] !== foot[i] || D[i] !== deep[i] || U[i] !== upright[i])) { other = true; F[i] = foot[i]; D[i] = deep[i]; U[i] = upright[i]; }
          if (other) { if (a >= 0 && x - z > 6) { join(boxes, a, y, z, t); a = -1; t = 0; } if (a < 0) a = x; z = x; if (v > t) t = v; if (h > t) t = h; H[i] = v; }
        }
        if (a >= 0) join(boxes, a, y, z, t);
      }
      low = pit;
      if (T2) lay(movers, first || slid || boxes.length > 0);
      top = L.top = T2 ? Math.max(peak, floor, tallest) : peak;
      if (sunMoved) { was = key; walk(from, high, longest); }
      // What was seen and still is: only what a change can have altered. (Under another sun every shadow is another.)
      const still = first ? null : common(seen, W), again = !first && (mix !== mixed || sunMoved);
      if (still) {
        const edges = slid ? edgesOf(kept, slidX, slidY) : [], t = Math.max(before, top);
        if (sunMoved) { for (const b of [...boxes, ...ground, ...edges]) beside(b, still); shine(...still); }
        else {
          if (T2) { for (const b of boxes) redo(b, -1, 0, 0, still, again); for (const b of ground) redo(b, b[4], reach, thick, still, again); }
          else for (const b of boxes) redo(b, b[4], 0, 0, still, again);
          for (const b of edges) redo(b, t, reach, thick, still, again);
        }
      }
      for (const b of without(W, still)) { if (b[2] < b[0]) break; stand(...b); shine(...b); if (!again) light(...b); done.changed = true; done.cells += (b[2] - b[0] + 1) * (b[3] - b[1] + 1); }
      if (again && W[2] >= W[0]) { light(...W); done.changed = true; done.cells = (W[2] - W[0] + 1) * (W[3] - W[1] + 1); }
      done.whole = first || sunMoved;
      first = false; mixed = mix; seen = W; kept = ALL; slidX = slidY = false;
      return done;
    }

    // Which way the cells round a box of changes lean, where they are seen.
    function beside(b, still) { const c = common(still, [b[0] - 4, b[1] - 1, b[2] + 4, b[3] + 1]); if (c) stand(...c); }
    // Works out again what a box of changes can have altered: itself, the cells round it, and its shadow, which lies the other
    // way from the sun, as far as a thing `t` high can throw one (-1: it throws none). (up, down: how far from its ground a cell may be drawn.)
    function redo(b, t, up, down, still, later) {
      beside(b, still);
      // (A way to the sun passes between two cells and takes in some of each, so what stands beside a change counts too.)
      if (t >= 0) for (let y = cut(b[1] - 1, rows), z = cut(b[3] + 1, rows); y <= z; y++) for (let x = cut(b[0] - 1, cols), w = cut(b[2] + 1, cols); x <= w; x++) if (T[y * cols + x] > t) t = T[y * cols + x];
      if (t >= 0) for (const o of T2 ? ground : boxes) if (o[4] > t && o[0] <= b[2] + 1 && o[2] >= b[0] - 1 && o[1] <= b[3] + 1 && o[3] >= b[1] - 1) t = o[4];
      let k = 0; if (t >= 0) while (k < steps && rise[k] < t - low) k++;
      const u = k ? dx[k - 1] : 0, v = k ? dy[k - 1] : 0;
      const ga = b[1] - Math.max(0, v) - 2, gb = b[3] - Math.min(0, v) + 2, c = common(still, [b[0] - Math.max(0, u) - 4, ga - up, b[2] - Math.min(0, u) + 4, gb + down]);
      if (!c) return;
      if (t < 0) shine(...c); else shine(c[0], c[1], c[2], c[3], ga, gb);
      done.changed = true;
      if (!later) { light(...c); done.cells += (c[2] - c[0] + 1) * (c[3] - c[1] + 1); }
    }
    function light(x0, y0, x1, y1) {
      const { r, g, b } = day, s = strength;
      for (let y = y0; y <= y1; y++) for (let i = y * cols + x0, z = y * cols + x1; i <= z; i++) {
        const lean = leanX[i] * sx + leanY[i] * sy, lit = sunny[i], front = U !== null ? 1 - 0.4 * s * U[i] : 1;
        // (Less so in a shadow, or a wood is full of black holes.)
        const k = 1 - Math.min(0.75, near[i] * CLOSED * contact * s * (0.4 + 0.6 * lit));
        const w = (1 - s * (1 - lit)) * (1 + s * SIDE * lean) * front, a = (w > 0 ? w : 0) * k, e = (1 + s * 0.18 * lean) * k;
        r[i] = sky[0] * e + sun[0] * a; g[i] = sky[1] * e + sun[1] * a; b[i] = sky[2] * e + sun[2] * a;
      }
    }
    function level(v) { return v >= -99 && v <= 99 ? v : v > 99 ? 99 : v < -99 ? -99 : 0; }       // (a NaN is level ground)
    function cut(v, size) { return v < 0 ? 0 : v >= size ? size - 1 : v; }
    // A run of cells joins the box it lies by, or is one. (join: rows come from the top down; meet: in any order.)
    function join(list, x0, y, x1, t) {
      for (const b of list) if (y - b[3] <= 2 && x0 <= b[2] + 6 && x1 >= b[0] - 6) { b[0] = Math.min(b[0], x0); b[2] = Math.max(b[2], x1); b[3] = y; b[4] = Math.max(b[4], t); return; }
      list.push([x0, y, x1, y, t]);
    }
    function meet(list, x0, y, x1, t) {
      for (const b of list) if (y - b[3] <= 2 && b[1] - y <= 2 && x0 <= b[2] + 6 && x1 >= b[0] - 6) { b[0] = Math.min(b[0], x0); b[2] = Math.max(b[2], x1); b[1] = Math.min(b[1], y); b[3] = Math.max(b[3], y); b[4] = Math.max(b[4], t); return; }
      list.push([x0, y, x1, y, t]);
    }
  }

  const L = {
    cols, rows, n, aspect,
    height: new Float32Array(n),                       // how tall each cell's thing stands (rows)
    nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n),
    r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n),
    lum: new Float32Array(n),
    shade: 0.22,                                         // how much light still reaches a shadowed cell
    maxHeight: 0, top: 0,
    day: null, foot: null, deep: null, upright: null,
    clearHeights() { L.height.fill(0); if (L.foot) { L.foot.fill(0); L.deep.fill(0); L.upright.fill(0); } return L; },

    // For a picture seen from above whose things are drawn from the front: a wall goes up the screen, and all of it stands on one
    // row of ground. Said once, for the cells that are drawn so: `foot`, how many rows below this cell its thing stands; `deep`,
    // how many rows of ground the thing takes; `upright`, 1 for a wall that faces you, 0 for a roof or a treetop. Then its shadow
    // starts where it stands. A cell nobody says it of, or with `deep` 0, is where it is drawn. (daylight() and paint() read this.)
    stands(i, foot, deep = 2, upright = 0) {
      if (!L.foot) { L.foot = new Float32Array(n); L.deep = new Float32Array(n); L.upright = new Float32Array(n); }
      if (i >= 0 && i < n) { L.foot[i] = foot > 0 ? foot : 0; L.deep[i] = deep > 0 ? deep : 0; L.upright[i] = upright; }
      return L;
    },

    // Normals from the height field. Call after the heights are painted.
    // (relight() does this itself, and only where the heights changed.)
    normals() {
      const h = L.height;
      let top = 0;
      for (let i = 0; i < n; i++) if (h[i] > top) top = h[i];
      normalsIn(0, 0, cols - 1, rows - 1);
      if (L.foot) L._ground = layGround(L._own || (L._own = new Float32Array(n)));
      L.maxHeight = top;
      return L;
    },

    // Start a frame's light: the same dim light everywhere.
    ambient(ar, ag = ar, ab = ar) { L.r.fill(ar); L.g.fill(ag); L.b.fill(ab); return L; },

    // Add a light worked out some other way (moonlight through a window).
    addField(field, k = 1) {
      if (!fits(field)) return L;
      for (let i = 0; i < n; i++) { L.r[i] += field.r[i] * k; L.g[i] += field.g[i] * k; L.b[i] += field.b[i] * k; }
      return L;
    },

    // A point light at (x, y) cells, `h` rows above the ground, reaching
    // `radius` rows. color is [r, g, b] or 0xRRGGBB. shadows: false casts none; "walk" is
    // the older way (from each cell a walk toward the light: dearer, and it
    // can step over a thing narrower than its stride).
    // (y0 to y1: only these rows.)
    point({ x, y, h = 6, radius = 20, color = WHITE, power = 1, shadows = true, y0 = 0, y1 = rows }) {
      if (!(radius > 0) || !placed(x, y, h, power)) return L;
      if (L.nz[0] === 0) warn("normals", "point() before normals(): without them the light is flat and dim and casts no shadow. Each frame: write height, then normals(), ambient(), point(), finish()");
      color = tint(color);
      const H = L.height, { nx, ny, nz } = L, top = L.maxHeight;
      const rx = radius * aspect, xa = Math.max(0, Math.floor(x - rx)), xb = Math.min(cols - 1, Math.ceil(x + rx));
      const ya = Math.max(Math.floor(y0), 0, Math.floor(y - radius)), yb = Math.min(Math.ceil(y1) - 1, rows - 1, Math.ceil(y + radius));
      if (xa > xb || ya > yb) return L;
      const inv = 1 / (radius * radius), cr = color[0] * power, cg = color[1] * power, cb = color[2] * power, dark = L.shade, S = L.deep;
      const walk = String(shadows) === "walk", swept = !!shadows && !walk && top > 0.05;
      let vis = null;
      if (swept) { vis = L._vis || (L._vis = new Float32Array(n)); sweep(vis, x, y, h, xa, xb, ya, yb); }
      for (let cy = ya; cy <= yb; cy++) {
        const dy = cy + 0.5 - y;
        for (let cx = xa; cx <= xb; cx++) {
          const dx = (cx + 0.5 - x) / aspect, d2 = dx * dx + dy * dy, q = d2 * inv;
          if (q >= 1) continue;
          const i = cy * cols + cx, h0 = H[i], dz = h - h0;
          if (S !== null && S[i] > 0) { let f = standing(i, cy, dx, y, h, q); if (swept) f *= dark + (1 - dark) * vis[asks(i, cy, y, ya, yb) * cols + cx]; L.r[i] += cr * f; L.g[i] += cg * f; L.b[i] += cb * f; continue; }
          if (!(dz > 0.05)) continue;                     // the light is below this cell's top
          const dist = Math.sqrt(d2 + dz * dz);
          // How squarely the light strikes the surface here.
          let facing = (-dx * nx[i] - dy * ny[i] + dz * nz[i]) / dist;
          if (facing <= 0) facing = 0;
          let f = (1 - q) * (1 - q) * (0.35 + 0.65 * facing) * 1.25;
          if (f <= 0.002) continue;
          if (swept) f *= dark + (1 - dark) * vis[i];
          else if (walk && top > h0 + 0.05 && d2 > 0.3) {
            // Walk toward the light as far as anything could still be in the way:
            // the tallest thing in the scene can only block the first part.
            const reach = Math.min(1, (top - h0) / dz), d = Math.sqrt(d2);
            const span = d * reach, steps = Math.min(24, Math.ceil(span)), stride = span / steps;
            const ux = -(cx + 0.5 - x) / d, uy = -dy / d;        // one row of distance toward the light, in cells
            let lit = 1;
            for (let s = 1; s <= steps; s++) {
              const k = s * stride, px = (cx + 0.5 + ux * k) | 0, py = (cy + 0.5 + uy * k) | 0;
              if (px < 0 || py < 0 || px >= cols || py >= rows) break;
              const at = h0 + dz * (k / d);
              const over = H[py * cols + px] - at;
              if (over > 0.08) { lit = over > 0.45 ? 0 : Math.min(lit, 1 - over / 0.45); if (lit <= 0) break; }
            }
            f *= dark + (1 - dark) * lit;
          }
          L.r[i] += cr * f; L.g[i] += cg * f; L.b[i] += cb * f;
        }
      }
      return L;
    },

    // The KEPT light: the same answer as normals(), ambient(), addField() for
    // each of `fields` ([field, k] pairs) and point() for each of `lights`,
    // but remembered. Called again, it looks at what is different:
    //
    //   - the heights: in each row, the span of cells whose height changed.
    //     Normals are worked out again round them. A shadow at a cell depends
    //     only on the heights between the light and that cell, so for each
    //     light only the rays that point at what changed are swept again (the
    //     wedge of directions those spans lie in, as the light sees them),
    //     and only from where each first meets a changed cell;
    //   - a light that moved, or changed height, reach or `shadows`: that
    //     light alone is worked out again;
    //   - a light whose colour or power changed: nothing is worked out, its
    //     share is only added up again;
    //   - a light that is gone: its share is taken out.
    //
    // A light is known from call to call by its `id` (or, with none, by its
    // place in the list). `fields` are taken to be steady: they are read
    // again when the list changes (other objects, other k) or with
    // `refresh: true`, which works everything out afresh. `shadows: "walk"`
    // is swept here like `true`.
    //
    // The kept light is in L.kept ({ r, g, b }); restore() copies it to r, g,
    // b. Returns what was done: { changed, x0, y0, x1, y1 (the box of cells
    // whose light changed, when changed), full, partial (lights worked out
    // whole, in part), rays (rays swept) }. The same object every call.
    relight({ ambient = 0, fields = [], lights = [], refresh = false, movers = null, view = null, ground = null } = {}) {
      let K = L._keep;
      const first = !K;
      if (!K) {
        K = L._keep = {
          H: new Float32Array(n), slots: new Map(), order: [], pool: [], amb: [NaN, NaN, NaN], fields: [], used: [], swept: false, shade: NaN,
          lo: new Int32Array(rows), hi: new Int32Array(rows), rim: new Int32Array((cols + rows) * 4 + 8),
          mark: new Uint8Array(n), mlo: new Int32Array(rows).fill(cols), mhi: new Int32Array(rows).fill(-1),
          dlo: new Int32Array(rows), dhi: new Int32Array(rows),
          done: { changed: false, x0: 0, y0: 0, x1: -1, y1: -1, full: 0, partial: 0, rays: 0 },
          seen: null, stayed: ALL, slidX: false, slidY: false, one: null, told: null,
        };
        L.kept = { r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n) };
      }
      const H = L.height, P = K.H, done = K.done, kept = L.kept;
      done.full = 0; done.partial = 0; done.rays = 0; done.changed = false; done.x0 = 0; done.y0 = 0; done.x1 = -1; done.y1 = -1;

      // The part that is wanted; and what came in at the edges, if the view slid (slide): that is no change to look for.
      const W = common(view, ALL) || ALL, slid = K.slidX || K.slidY, stayed = K.stayed;
      if (slid) for (const b of without(ALL, stayed)) for (let y = b[1]; y <= b[3]; y++) for (let i = y * cols + b[0], z = y * cols + b[2]; i <= z; i++) P[i] = H[i];

      // What changed in the heights: for each row, from its first cell that
      // differs to its last (dlo, dhi), and one box round them all.
      let dx0 = cols, dy0 = rows, dx1 = -1, dy1 = -1, top = 0;
      const dlo = K.dlo, dhi = K.dhi;
      for (let y = 0, i = 0; y < rows; y++) {
        let a = cols, z = -1;
        for (let x = 0; x < cols; x++, i++) {
          const v = H[i];
          if (v > top) top = v;
          if (v !== P[i] && (v === v || P[i] === P[i])) {        // (a NaN that was a NaN has not changed)
             P[i] = v; if (x < a) a = x; z = x; }
        }
        dlo[y] = a; dhi[y] = z;
        if (z >= 0) { if (a < dx0) dx0 = a; if (z > dx1) dx1 = z; if (y < dy0) dy0 = y; dy1 = y; }
      }
      // Where things say where they stand, or somebody walks about, shadows start from the ground (layGround), and a lamp whose
      // reach that has changed in is worked out whole.
      let newly = false;
      if (K.told || L.foot || movers) {
        if (!K.told) { newly = true; K.told = { ground: new Float32Array(n), own: null, foot: new Float32Array(n), deep: new Float32Array(n), upright: new Float32Array(n) }; }
        const { ground: was, foot, deep, upright } = K.told, F = L.foot, D = L.deep, U = L.upright;
        // (paint() has it worked out already.)
        let high = L.top;
        if (!ground) { ground = layGround(K.told.own || (K.told.own = new Float32Array(n))); high = Math.max(laid.top, tread(ground, movers)); }
        L._ground = ground; if (high > top) top = high;
        if (slid) for (const b of without(ALL, stayed)) for (let y = b[1]; y <= b[3]; y++) for (let i = y * cols + b[0], z = y * cols + b[2]; i <= z; i++) { was[i] = ground[i]; if (F !== null) { foot[i] = F[i]; deep[i] = D[i]; upright[i] = U[i]; } }
        for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
          let other = false;
          if (ground[i] !== was[i]) { other = true; was[i] = ground[i]; }
          if (F !== null && (F[i] !== foot[i] || D[i] !== deep[i] || U[i] !== upright[i])) { other = true; foot[i] = F[i]; deep[i] = D[i]; upright[i] = U[i]; }
          if (other) { if (x < dx0) dx0 = x; if (x > dx1) dx1 = x; if (y < dy0) dy0 = y; if (y > dy1) dy1 = y; }
        }
      }
      L.maxHeight = top;
      const swept = top > 0.05, dirty = dx1 >= 0;
      const all = newly || first || refresh || swept !== K.swept || L.shade !== K.shade;
      K.swept = swept; K.shade = L.shade;
      if (all) normalsIn(0, 0, cols - 1, rows - 1);
      else if (dirty) normalsIn(Math.max(0, dx0 - 1), Math.max(0, dy0 - 1), Math.min(cols - 1, dx1 + 1), Math.min(rows - 1, dy1 + 1));

      if (slid && !all) for (const b of edgesOf(stayed, K.slidX, K.slidY)) normalsIn(b[0], b[1], b[2], b[3]);
      K.stayed = ALL; K.slidX = K.slidY = false;

      // The box of cells whose light has to be added up again.
      let cx0 = cols, cy0 = rows, cx1 = -1, cy1 = -1;
      const grow = (xa, ya, xb, yb) => { if (xa < cx0) cx0 = xa; if (ya < cy0) cy0 = ya; if (xb > cx1) cx1 = xb; if (yb > cy1) cy1 = yb; };

      // The light that is everywhere: ambient, and the steady fields.
      const amb = Array.isArray(ambient) ? [ambient[0], ambient[1] ?? ambient[0], ambient[2] ?? ambient[0]] : [ambient, ambient, ambient];
      let baseSame = !all && amb[0] === K.amb[0] && amb[1] === K.amb[1] && amb[2] === K.amb[2] && fields.length === K.fields.length;
      for (let k = 0; baseSame && k < fields.length; k++) if ((fields[k][0] || fields[k]) !== K.fields[k][0] || (fields[k][1] === undefined ? 1 : fields[k][1]) !== K.fields[k][1]) baseSame = false;
      if (!baseSame) {
        K.amb = [amb[0], amb[1], amb[2]];
        K.fields = fields.map((f) => [f[0] || f, f[1] === undefined ? 1 : f[1]]);       // ([field, k], or a field by itself)
        K.used = K.fields.filter((f) => fits(f[0]));
        grow(0, 0, cols - 1, rows - 1);
      }

      for (const b of without(W, K.seen)) grow(b[0], b[1], b[2], b[3]);
      K.seen = W;
      // (What a lamp's cell may ask, seen or not: the row its thing stands on, asks().)
      const wide = W === ALL ? null : K.told ? [W[0], W[1] - laid.thick - 1, W[2], W[3] + laid.reach + 1] : W;

      // Each light.
      const order = K.order, slots = K.slots;
      order.length = 0;
      for (let li = 0; li < lights.length; li++) {
        const q = lights[li], x = q.x, y = q.y, h = q.h === undefined ? 6 : q.h, radius = q.radius === undefined ? 20 : q.radius;
        const color = tint(q.color), power = q.power === undefined ? 1 : q.power;
        if (!(radius > 0) || !placed(x, y, h, power)) continue;
        const sh = q.shadows !== false, y0 = q.y0 === undefined ? 0 : Math.floor(q.y0), y1 = q.y1 === undefined ? rows : Math.ceil(q.y1);
        const rx = radius * aspect, xa = Math.max(0, Math.floor(x - rx)), xb = Math.min(cols - 1, Math.ceil(x + rx));
        const ya = Math.max(y0, 0, Math.floor(y - radius)), yb = Math.min(y1 - 1, rows - 1, Math.ceil(y + radius));
        if (xa > xb || ya > yb) continue;
        const cr = color[0] * power, cg = color[1] * power, cb = color[2] * power;
        const id = q.id === undefined ? -1 - li : q.id;      // (so a light with no id is never taken for the one whose id is 2)
        let s = slots.get(id), whole = all, told = false;
        if (s && s.seen) { warn("id", `relight: two lights have the id ${JSON.stringify(id)}; the second is left out`); continue; }
        if (!s) {
          const spare = K.pool.pop();
          s = { x, y, h, radius, sh, xa, xb, ya, yb, cr, cg, cb, f: spare ? spare.f : new Float32Array(n), vis: spare ? spare.vis : new Float32Array(n), seen: false, known: null, part: false, free: false, again: false };
          slots.set(id, s); whole = true;
        } else if (whole || s.x !== x || s.y !== y || s.h !== h || s.radius !== radius || s.sh !== sh || s.xa !== xa || s.xb !== xb || s.ya !== ya || s.yb !== yb) {
          // It is somewhere else now: its old share comes out first.
          for (let cy = s.ya; cy <= s.yb; cy++) s.f.fill(0, cy * cols + s.xa, cy * cols + s.xb + 1);
          grow(s.xa, s.ya, s.xb, s.yb);
          s.x = x; s.y = y; s.h = h; s.radius = radius; s.sh = sh; s.xa = xa; s.xb = xb; s.ya = ya; s.yb = yb;
          whole = true;
        }
        // (What of it is wanted; and whether the edge of the sheet cuts it off: then another place of the edge is another light.)
        const want = common([xa, ya, xb, yb], W), cut = x - rx < 1 || y - radius < 1 || x + rx > cols - 2 || y + radius > rows - 2;
        const free = cut && wide !== null;                  // (its rays go past the edge: sweepTo)
        if (s.again || s.free !== free || (s.part && without(want, s.known).length)) whole = true;
        s.seen = true; s.again = false; s.free = free; order.push(s);
        if (s.cr !== cr || s.cg !== cg || s.cb !== cb) { s.cr = cr; s.cg = cg; s.cb = cb; grow(xa, ya, xb, yb); }
        const shadowed = sh && swept;

        if (!whole && dirty) {
          // The heights changed and this light did not: how much of it can that have altered?
          const ex0 = Math.max(xa, dx0 - 1), ex1 = Math.min(xb, dx1 + 1), ey0 = Math.max(ya, dy0 - 1), ey1 = Math.min(yb, dy1 + 1);
          if (ex0 > ex1 || ey0 > ey1) continue;               // out of its reach: nothing
          if (K.told || free) whole = told = true;
        }
        if (!whole && dirty) {
          const ex0 = Math.max(xa, dx0 - 1), ex1 = Math.min(xb, dx1 + 1), ey0 = Math.max(ya, dy0 - 1), ey1 = Math.min(yb, dy1 + 1);
          // (A slope at a cell is made of its four neighbours: where the share
          // may be different is each changed row's span and a cell more, and
          // the same span in the row above and the row below.)
          let nearA = 0, nearZ = -1;
          const near = (cy) => {
            let a = cols, z = -1;
            for (let yy = cy - 1; yy <= cy + 1; yy++) if (yy >= 0 && yy < rows && dhi[yy] >= 0) { if (dlo[yy] < a) a = dlo[yy]; if (dhi[yy] > z) z = dhi[yy]; }
            nearA = Math.max(xa, a - 1); nearZ = z < 0 ? -1 : Math.min(xb, z + 1);
          };
          if (!shadowed) {
            for (let cy = ey0; cy <= ey1; cy++) { near(cy); if (nearZ >= nearA) factors(s.f, null, x, y, h, radius, nearA, nearZ, cy, cy, ya, yb, K.mark, K.mlo, K.mhi); }
            done.partial++; continue;
          }
          // The directions what changed lies in, as this lamp sees it: for
          // each changed row the box round its changed cells, two cells
          // wider all round (rays a cell to either side share cells with the
          // rays through it, further out). A long thing seen end on is a
          // narrow wedge, however wide the one box round all of it would be.
          const ref = Math.atan2((dy0 + dy1 + 1) / 2 - y, (dx0 + dx1 + 1) / 2 - x);
          let amin = Infinity, amax = -Infinity;
          for (let cy = Math.max(dy0, ya - 2); cy <= Math.min(dy1, yb + 2); cy++) {
            if (dhi[cy] < 0) continue;
            const rx0 = dlo[cy] - 2, rx1 = dhi[cy] + 3, ry0 = cy - 2, ry1 = cy + 3;
            if (x >= rx0 - 1 && x <= rx1 + 1 && y >= ry0 - 1 && y <= ry1 + 1) { whole = true; break; }      // the lamp stands in what changed: every ray passes through it
            for (let c = 0; c < 4; c++) {
              let a = Math.atan2((c & 2 ? ry1 : ry0) - y, (c & 1 ? rx1 : rx0) - x) - ref;
              if (a > Math.PI) a -= Math.PI * 2; else if (a <= -Math.PI) a += Math.PI * 2;
              if (a < amin) amin = a;
              if (a > amax) amax = a;
            }
          }
          if (!whole && amax - amin > Math.PI * 0.9) whole = true;      // it lies half round the lamp (or across the line where angles wrap): sweep it all
          if (!whole) {
            if (amax < amin) continue;                         // (no changed row in its reach)
            // The rays in those directions. (Where each ray of the rim points is kept with the lamp.)
            const rim = K.rim, rimA = rimOf(s), a0 = amin - 1e-4, a1 = amax + 1e-4;
            let m = 0, total = 0;
            const take = (tx, ty) => {
              let a = rimA[total++] - ref;
              if (a > Math.PI) a -= Math.PI * 2; else if (a <= -Math.PI) a += Math.PI * 2;
              if (a >= a0 && a <= a1) { rim[m++] = tx; rim[m++] = ty; }
            };
            for (let tx = xa; tx <= xb; tx++) { take(tx, ya); if (yb !== ya) take(tx, yb); }
            for (let ty = ya + 1; ty < yb; ty++) { take(xa, ty); if (xb !== xa) take(xb, ty); }
            if (m > total * 1.2) whole = true;                 // most of them (m counts two numbers a ray): the whole sweep is cheaper than two passes
            else {
              const lo = K.lo, hi = K.hi, vis = s.vis;
              for (let cy = ya; cy <= yb; cy++) { lo[cy] = cols; hi[cy] = -1; }
              // First pass: every cell a ray reaches from the changed box
              // onward is no longer known to be lit or dark.
              for (let k = 0; k < m; k += 2) {
                const ddx = rim[k] + 0.5 - x, ddy = rim[k + 1] + 0.5 - y, steps = Math.ceil(Math.max(Math.abs(ddx), Math.abs(ddy)));
                if (steps < 1) continue;
                const sx = ddx / steps, sy = ddy / steps;
                // (It cannot be in the box before the line itself is: start there, a step early.)
                const t0 = enters(x, y, rim[k] + 0.5, rim[k + 1] + 0.5, dx0, dy0, dx1 + 1, dy1 + 1);
                if (t0 < 0) continue;
                let inside = false, st = Math.max(1, Math.floor(t0 * steps) - 1);
                let qx = Math.floor(x + sx * (st - 1)), qy = Math.floor(y + sy * (st - 1));
                for (; st <= steps; st++) {
                  const px = Math.floor(x + sx * st), py = Math.floor(y + sy * st);
                  // (Either cell beside a corner may be the one the ray goes through.)
                  if (!inside && px !== qx && py !== qy) inside = (py >= 0 && py < rows && qx >= dlo[py] && qx <= dhi[py]) || (qy >= 0 && qy < rows && px >= dlo[qy] && px <= dhi[qy]);
                  qx = px; qy = py;
                  if (px < xa || px > xb || py < ya || py > yb) continue;
                  if (!inside) { if (px >= dlo[py] && px <= dhi[py]) inside = true; else continue; }
                  vis[py * cols + px] = 1;
                  if (px < lo[py]) lo[py] = px;
                  if (px > hi[py]) hi[py] = px;
                }
              }
              // Second pass: sweep those rays again. Where nothing changed
              // before a cell, a ray finds what it found last time.
              for (let k = 0; k < m; k += 2) ray(vis, x, y, h, rim[k], rim[k + 1], xa, xb, ya, yb);
              done.rays += m >> 1;
              // And the light itself, where a shadow or a slope may be different.
              for (let cy = ey0; cy <= ey1; cy++) { near(cy); if (nearZ >= nearA) { if (nearA < lo[cy]) lo[cy] = nearA; if (nearZ > hi[cy]) hi[cy] = nearZ; } }
              for (let cy = ya; cy <= yb; cy++) if (hi[cy] >= lo[cy]) factors(s.f, vis, x, y, h, radius, lo[cy], hi[cy], cy, cy, ya, yb, K.mark, K.mlo, K.mhi);
              done.partial++;
              continue;
            }
          }
        }
        if (whole) {
          if (shadowed) {
            // (One that will be worked out again at the next step anyway is worked out only where it is wanted.)
            s.part = wide !== null && (cut || told);
            if (bare(xa, xb, ya, yb)) for (let cy = ya; cy <= yb; cy++) s.vis.fill(1, cy * cols + xa, cy * cols + xb + 1);
            else if (s.part) done.rays += !want ? 0 : sweepTo(s.vis, x, y, h, xa, xb, ya, yb, wide, [Math.floor(x - rx), q.y0 === undefined ? Math.floor(y - radius) : ya, Math.ceil(x + rx), q.y1 === undefined ? Math.ceil(y + radius) : yb]);
            else { sweep(s.vis, x, y, h, xa, xb, ya, yb); done.rays += (xb - xa + yb - ya) * 2; }
            s.turned = true;
          }
          if (!shadowed) s.part = false;
          s.known = null;
          done.full++;
        }
      }
      // Where a light is wanted and not known yet: all of one that was worked out whole, and what the view came to.
      for (const s of order) {
        const want = common([s.xa, s.ya, s.xb, s.yb], W);
        for (const b of without(want, s.known)) { factors(s.f, s.sh && swept ? s.vis : null, s.x, s.y, s.h, s.radius, b[0], b[2], b[1], b[3], s.ya, s.yb); grow(b[0], b[1], b[2], b[3]); }
        s.known = want;
      }
      // A light that was not in the list this time is gone.
      for (const [id, s] of slots) {
        if (s.seen) { s.seen = false; continue; }
        for (let cy = s.ya; cy <= s.yb; cy++) s.f.fill(0, cy * cols + s.xa, cy * cols + s.xb + 1);
        grow(s.xa, s.ya, s.xb, s.yb);
        slots.delete(id); K.pool.push(s);
      }

      // Add it up again, where anything changed. A light worked out in part
      // marked the cells whose share really changed (a few hundred, for a
      // hand): those are added up one by one. Anything bigger (a light that
      // moved, another ambient) is a box, added up row by row.
      cx0 = Math.max(cx0, W[0]); cy0 = Math.max(cy0, W[1]); cx1 = Math.min(cx1, W[2]); cy1 = Math.min(cy1, W[3]);
      const { mark, mlo, mhi } = K, { r, g, b } = kept, [ar, ag, ab] = K.amb, box = cx1 >= cx0 && cy1 >= cy0;
      let bx0 = cols, by0 = rows, bx1 = -1, by1 = -1;
      for (let cy = 0; cy < rows; cy++) {
        const a = mlo[cy], z = mhi[cy];
        if (z < 0) continue;
        mlo[cy] = cols; mhi[cy] = -1;
        if (box) { mark.fill(0, cy * cols + a, cy * cols + z + 1); grow(a, cy, z, cy); continue; }
        if (a < bx0) bx0 = a;
        if (z > bx1) bx1 = z;
        if (cy < by0) by0 = cy;
        by1 = cy;
        for (let i = cy * cols + a, e = cy * cols + z; i <= e; i++) {
          if (!mark[i]) continue;
          mark[i] = 0;
          let sr = Math.fround(ar), sg = Math.fround(ag), sb = Math.fround(ab);        // (rounded at every step, as the rows below are: the same light to the last bit)
          for (let k = 0; k < K.used.length; k++) { const fk = K.used[k], field = fk[0], w = fk[1]; sr = Math.fround(sr + field.r[i] * w); sg = Math.fround(sg + field.g[i] * w); sb = Math.fround(sb + field.b[i] * w); }
          for (let k = 0; k < order.length; k++) { const s = order[k], v = s.f[i]; if (v !== 0) { sr = Math.fround(sr + s.cr * v); sg = Math.fround(sg + s.cg * v); sb = Math.fround(sb + s.cb * v); } }
          r[i] = sr; g[i] = sg; b[i] = sb;
        }
      }
      if (!box) {
        done.changed = by1 >= 0;
        if (done.changed) { done.x0 = bx0; done.y0 = by0; done.x1 = bx1; done.y1 = by1; }
        return done;
      }
      done.changed = true;
      done.x0 = cx0; done.y0 = cy0; done.x1 = cx1; done.y1 = cy1;
      {
        for (let cy = cy0; cy <= cy1; cy++) { const a = cy * cols + cx0, z = cy * cols + cx1 + 1; r.fill(ar, a, z); g.fill(ag, a, z); b.fill(ab, a, z); }
        for (const [field, k] of K.used) {
          for (let cy = cy0; cy <= cy1; cy++) for (let i = cy * cols + cx0, z = cy * cols + cx1; i <= z; i++) { r[i] += field.r[i] * k; g[i] += field.g[i] * k; b[i] += field.b[i] * k; }
        }
        for (const s of order) {
          const xa = Math.max(cx0, s.xa), xb = Math.min(cx1, s.xb), ya = Math.max(cy0, s.ya), yb = Math.min(cy1, s.yb), f = s.f, { cr, cg, cb } = s;
          for (let cy = ya; cy <= yb; cy++) for (let i = cy * cols + xa, z = cy * cols + xb; i <= z; i++) { const v = f[i]; if (v !== 0) { r[i] += cr * v; g[i] += cg * v; b[i] += cb * v; } }
        }
      }
      return done;
    },

    // The view went `dx` columns to the right and `dy` rows down, over a map larger than the lighting: everything that was worked
    // out goes with it, and so do `height` and what stands() was told. What came in at the edges is level ground until you write it.
    // Write all the heights again or only those edges, as you like; then paint() works out the rest of the edges, and the picture is
    // the one it would have made from nothing. Lamps and movers count in the lighting's cells: they went the other way.
    slide(dx, dy) {
      dx = Math.round(dx); dy = Math.round(dy);
      if (!Number.isFinite(dx + dy)) { warn("slide", `slide(dx, dy) takes columns and rows; got ${dx}, ${dy}: nothing slides`); return L; }
      if (!dx && !dy) return L;
      const far = Math.abs(dx) >= cols || Math.abs(dy) >= rows, K = L._keep, go = (a) => { if (far) a.fill(0); else shift(a, dx, dy); };
      go(L.height); if (L.foot) { go(L.foot); go(L.deep); go(L.upright); }
      if (L._day) L._day.slide(dx, dy);
      if (!K) return L;
      K.stayed = far ? null : moved(K.stayed, dx, dy);
      if (!K.stayed) { L._keep = L._ground = null; return L; }                // (nothing is left of it)
      K.seen = moved(K.seen, dx, dy); if (dx) K.slidX = true; if (dy) K.slidY = true;
      for (const a of [K.H, L.nx, L.ny, L.nz, L.kept.r, L.kept.g, L.kept.b]) shift(a, dx, dy);
      if (K.told) for (const a of [K.told.ground, K.told.foot, K.told.deep, K.told.upright]) shift(a, dx, dy);
      for (const s of K.slots.values()) {
        shift(s.f, dx, dy); shift(s.vis, dx, dy);
        const rx = s.radius * aspect, cut = () => s.x - rx < 1 || s.y - s.radius < 1 || s.x + rx > cols - 2 || s.y + s.radius > rows - 2;
        s.again = s.again || cut(); s.x -= dx; s.y -= dy; s.again = s.again || cut();
        const b = moved([s.xa, s.ya, s.xb, s.yb], dx, dy);
        if (b) [s.xa, s.ya, s.xb, s.yb] = b; else { s.xa = s.ya = 0; s.xb = s.yb = -1; }
        s.known = moved(s.known, dx, dy);
      }
      return L;
    },

    // Put the kept light (relight) in r, g, b: the start of a frame whose
    // quick lights (point with shadows: false, spill) go on top of it.
    restore() {
      if (L.kept) { L.r.set(L.kept.r); L.g.set(L.kept.g); L.b.set(L.kept.b); }
      return L;
    },

    // ---- daylight: one light for a whole map ----
    //
    // A lamp has a place; the sun has a direction, and is everywhere. daylight()
    // works out, for each cell and from `height` alone, how much of the sun gets
    // there (one walk toward it, shadows and all), which way what stands there
    // leans, and how closed in it is by what stands round it, and makes the light
    // of it all: L.day, a field { r, g, b }. Open level ground gets sky + sun, and
    // everything else is said against that, so a picture's colours stay the ones it
    // was painted in. strength: 0 is the same light everywhere, 1 is the look it was
    // made for.
    //
    // KEPT, like relight: called again it works out only what a changed height can
    // have altered (somebody walking: the cells round them and their shadow), and
    // all of it when the sun itself has moved.
    daylight({ sky = NOON.sky, sun = NOON.sun, from = NOON.from, high = NOON.high, strength = 1, contact = 1, longest = 14, movers = null, view = null } = {}) {
      return (L._day || (L._day = createDay())).work({ sky: tint(sky), sun: tint(sun), from, high, strength, contact, longest }, view, movers);
    },

    // One step that lights a picture. `grid` was painted flat, each thing in its own colours; `height` says how high each cell
    // stands; the ink and the colour behind it are lit together, so a character reads in a shadow as it did in the light.
    //   hour      0 to 24: the light of that hour (dayAt). Or `day`, an object like the one dayAt gives.
    //   lamps     lights as relight takes them. They come up as the day goes down, and cost nothing at noon.
    //   strength  how deep it looks: 0 is flat (the hour's light all over), 1 the usual, 1.5 a lot.
    //   flat      the one ground colour of a picture of characters alone: it is left as it is, and only ink is lit.
    //   keep      cells to leave alone, one number each (not 0): what shines by itself, words.
    //   haze      0 to 1: how far off the ground lies, for a picture seen from high up. What stands high stays clearer.
    //   movers    who walks about: [{ x, foot, wide = 1, tall = 1.6 }], the left cell and the row they stand on. Each throws a shadow
    //             from there, and the picture's heights need not hear of them. Paint them afterwards, in L.lightAt()'s light.
    //   inset     [left, top]: `grid` shows only a part of what is lit, from this cell on. Make the lighting larger than the
    //             picture (28 columns and 14 rows a side will do), and shadows come in from outside instead of popping up at
    //             the edge. Only what is seen is worked out. When the view goes over the map: slide().
    //   to        another grid of the same size to write into, for a picture that isn't painted afresh each time.
    paint(grid, { hour = 12.5, day = null, lamps = null, strength = 1, contact = 1, longest = 14, flat = -1, keep = null, haze = 0, hazeColor = 0xa8bcc8, inset = null, movers = null, to = null } = {}) {
      const of = day ? { ...NOON, ...day } : dayAt(hour), sky = tint(of.sky), sun = tint(of.sun), out = to || grid, H = L.height;
      const left = inset ? Math.floor(inset[0]) : 0, over = inset ? Math.floor(inset[1]) : 0, gc = grid.cols, gr = grid.rows;
      if ((!inset && (gc !== cols || gr !== rows)) || left < 0 || over < 0 || left + gc > cols || over + gr > rows || out.n !== grid.n) { warn("paint", `paint(grid): a grid of ${grid.cols} x ${grid.rows} does not fit this ${cols} x ${rows} lighting (make it again after a resize): left as it was`); return out; }
      const view = inset ? [left, over, left + gc - 1, over + gr - 1] : null;
      L.daylight({ sky, sun, from: of.from, high: of.high, strength, contact, longest, movers, view });
      const level = [sky[0] + sun[0], sky[1] + sun[1], sky[2] + sun[2]], dark = Math.max(0, Math.min(1, (0.85 - (level[0] * 0.3 + level[1] * 0.59 + level[2] * 0.11)) * 2.4)), D = L.day;
      let K = null;
      if (lamps && lamps.length && dark > 0) { L.relight({ lights: lamps, movers, view, ground: L._day.ground() }); K = L.kept; }
      const hz = Math.max(0, Math.min(1, haze)), hr = (hazeColor >> 16 & 255) * level[0], hg = (hazeColor >> 8 & 255) * level[1], hb = (hazeColor & 255) * level[2], clear = 1 / Math.max(1, L.top), fine = smooth && smooth.value > 0 ? 32 * (1 + Math.round(smooth.value * 3)) : 32;
      L._lamp = K ? dark : 0;
      for (let y = 0, i = 0; y < gr; y++) for (let x = 0, j = (y + over) * cols + left; x < gc; x++, i++, j++) {
        const c = grid.ch[i], f = grid.fg[i], p = grid.bg[i];
        if (out !== grid) out.ch[i] = c;
        if ((keep && keep[i]) || c === SMALL) { out.fg[i] = f; out.bg[i] = p; continue; }
        let r = D.r[j], g = D.g[j], b = D.b[j];
        if (K) { r += K.r[j] * dark; g += K.g[j] * dark; b += K.b[j] * dark; }
        // (In steps, or a slow sun would change every cell at every picture, and a renderer draws what changed.)
        r = Math.round(r * fine) / fine; g = Math.round(g * fine) / fine; b = Math.round(b * fine) / fine;
        const far = hz && hz * (1 - 0.7 * Math.max(0, Math.min(1, H[j] * clear)));
        out.fg[i] = tone(f, r, g, b, far, hr, hg, hb);
        out.bg[i] = p === flat || p > 0xffffff ? p : tone(p, r, g, b, far, hr, hg, hb);
      }
      return out;
    },

    // The light on a cell after paint(), [r, g, b], 1 for open ground at noon: for somebody painted afterwards (litColor). Ask it
    // a row above their feet, out of their own shadow.
    lightAt(x, y) {
      x = Math.max(0, Math.min(cols - 1, Math.floor(x))); y = Math.max(0, Math.min(rows - 1, Math.floor(y)));
      // (Outside what is seen nothing is worked out until somebody asks.)
      if (L._day) { L._day.at(x, y); if (L._lamp) lampsAt(x, y); }
      const i = y * cols + x, D = L.day, K = L.kept, k = L._lamp || 0;
      return D ? [D.r[i] + (k ? K.r[i] * k : 0), D.g[i] + (k ? K.g[i] * k : 0), D.b[i] + (k ? K.b[i] * k : 0)] : [1, 1, 1];
    },

    // What shines by itself spills into the cells round it. `em` is a colour
    // per cell (0xRRGGBB, 0 for nothing); each shining cell gives `k` of its
    // colour away over the cells within `radius` rows, most to the nearest.
    // Only the cells that shine cost anything.
    spill(em, k = 1, radius = 2) {
      if (!(radius > 0)) return L;
      if (em.length !== n) warn("spill", `spill's colours are one per cell: ${n} for ${cols} x ${rows}, not ${em.length}`);
      let K = L._kernel;
      if (!K || K.radius !== radius) {
        const ry = Math.ceil(radius), rxc = Math.ceil(radius * aspect), w = [];
        let sum = 0;
        for (let dy = -ry; dy <= ry; dy++) for (let dx = -rxc; dx <= rxc; dx++) {
          const q = ((dx / aspect) * (dx / aspect) + dy * dy) / ((radius + 0.5) * (radius + 0.5));
          const f = q >= 1 ? 0 : (1 - q) * (1 - q);
          w.push(f); sum += f;
        }
        K = L._kernel = { radius, ry, rxc, w: Float32Array.from(w, (f) => f / sum) };
      }
      const { ry, rxc, w } = K, { r, g, b } = L, span = rxc * 2 + 1;
      for (let i = 0; i < n; i++) {
        const e = em[i];
        if (!e) continue;
        const er = ((e >> 16) & 255) / 255 * k, eg = ((e >> 8) & 255) / 255 * k, eb = (e & 255) / 255 * k;
        const cx = i % cols, cy = (i / cols) | 0;
        for (let dy = -ry; dy <= ry; dy++) {
          const yy = cy + dy;
          if (yy < 0 || yy >= rows) continue;
          const x0 = Math.max(0, cx - rxc), x1 = Math.min(cols - 1, cx + rxc), ko = (dy + ry) * span + rxc - cx, o = yy * cols;
          for (let xx = x0; xx <= x1; xx++) { const f = w[ko + xx]; r[o + xx] += er * f; g[o + xx] += eg * f; b[o + xx] += eb * f; }
        }
      }
      return L;
    },

    // Finish: brightness per cell (0..1 and beyond), for choosing a glyph.
    finish() {
      const { r, g, b, lum } = L;
      for (let i = 0; i < n; i++) lum[i] = r[i] * 0.3 + g[i] * 0.59 + b[i] * 0.11;
      return L;
    },
  };
  return L;
}

/**
 * Many lights in one place, kept from adding up to plain white: each is given back with
 * its power turned down by as much as the light where it stands (its own and its
 * neighbours') is over `most`. Lights that stand apart keep the power they had, shadows and
 * the dark between stay as dark beside the light as they were, and one that comes or goes turns the
 * others down or up only by its own part. Takes the lights `relight` takes; the list and the lights in it are
 * left as they were.
 */
export function shareLight(lights, { most = 1.6, aspect = 2 } = {}) {
  if (!(most > 0)) return lights.slice();
  const own = lights.map((q) => { const c = tint(q.color), p = (q.power === undefined ? 1 : q.power) * Math.max(c[0], c[1], c[2]); return p > 0 ? p : 0; });
  return lights.map((q) => {
    let all = 0;
    for (let j = 0; j < lights.length; j++) {
      const o = lights[j], r = o.radius === undefined ? 20 : o.radius, dx = (o.x - q.x) / aspect, dy = o.y - q.y, k = 1 - (dx * dx + dy * dy) / (r * r);
      if (k > 0) all += own[j] * k * k;
    }
    return all > most ? { ...q, power: (q.power === undefined ? 1 : q.power) * (most / all) } : q;
  });
}

// A glyph for a brightness: chars is a ramp from nothing to dense, t is 0..1,
// jitter (-0.5..0.5, a stable hash of the cell) roughens the bands so they
// do not look like contour lines; bands > 0 snaps t to that many hard steps
// first (a woodcut's flat tones).
export function toneGlyph(chars, t, jitter = 0, bands = 0) {
  const m = chars.length;
  if (bands > 0) t = Math.round(t * bands) / bands;
  let k = Math.floor(t * (m - 1) + 0.5 + jitter * 0.9);
  if (!(k >= 0)) k = 0; else if (k >= m) k = m - 1;       // (a tone that is not a number is the dark, not undefined)
  return chars[k];
}
