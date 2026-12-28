// fried-fine.js -- optional addon: smaller characters where a picture shows what is far off.
//
// In a picture of characters all of one size, the road a kilometre away is a
// character or none: nothing that is drawn there can be read, however far one
// may see. On a phone's screen a character is a dozen pixels wide, and four
// make one that still is one. So a character that shows something far off is
// split: 3 x 3 small ones stand in its place, and show nine times as much of
// it. What is near stays as it is. The sizes change where the distance does,
// along the edge of a house or across the ground, a whole character at a time.
//
//   import { createFine } from "./fried-fine.js";
//   const fine = createFine({ per: 3, from: 100 }), far2 = createMeshRenderer();
//   fine.fit(renderer.cell.w * devicePixelRatio);                  // after resize: on a screen with too few pixels it stays off
//   // each picture, when the big characters are in the grid, and before anything is written over them:
//   fine.draw(grid, mesh.depth, ({ grid: small, part, only, from }) => {
//     const eye = createCamera(camera, { cols: part.cols, rows: part.rows, aspect });
//     far2.render(small, { camera, meshes: far.view(eye, { part, from }) }, { look, aspect, part, only });
//   });
//   renderer.draw(grid, { small: fine });                           // fried-grid, with pixels: true
//
// The picture is drawn a second time, three times as wide and high, but only
// the rows that hold something far off, only what lies that far, and only the
// characters that were split. What is written over the grid afterwards (words,
// smoke) covers small characters as it does big ones.
//
// Plain data and arithmetic: runs in Node.

import { createGrid, SMALL } from "./fried-grid.js";

/**
 * per: how many small characters stand side by side in the place of one. from: how far off a thing has to be, in the
 * scene's units. least: the fewest screen pixels a small character may be wide (`fit`); where they'd have fewer, there
 * are fewer of them, or none.
 */
export function createFine({ per = 3, from = 100, least = 4, on = true } = {}) {
  const set = { per, from, least, on }, part = { x: 0, y: 0, wide: 0, high: 0, cols: 0, rows: 0 };
  let room = Infinity, grid = null, only = null, split = null, seen = null, tall = 0, spare = 0;
  const stats = { split: 0, rows: 0 };
  // Whether something that lies at least `z` off, within this box (in small characters of the whole picture), can show: whether
  // a character there, or right beside it, was split and shows nothing nearer. A far row of houses is mostly behind a near one.
  part.shows = (x0, y0, x1, y1, z) => {
    const n = fine.per, cols = part.cols / n, a = Math.max(0, Math.floor(x0 / n) - 1), b = Math.max(0, Math.floor(y0 / n) - 1), c = Math.min(cols - 1, Math.floor(x1 / n) + 1), d = Math.min(part.rows / n - 1, Math.floor(y1 / n) + 1);
    for (let y = b; y <= d; y++) for (let x = a, i = y * cols + a; x <= c; x++, i++) if (split[i] && seen[i] >= z) return true;
    return false;
  };
  const now = () => (set.on ? Math.max(1, Math.min(set.per, Math.floor(room / set.least + 1e-6))) : 1);

  /**
   * Splits the characters of `big` that show something at least `from` away, by `depth` (fried-mesh's, of the picture just
   * drawn in it from row `top` on), and has `paint({ grid, part, only, from })` draw them small. Returns how many it split.
   */
  function draw(big, depth, paint, { top = 0, columns = null } = {}) {
    const n = now(), cols = big.cols, rows = depth.length / cols, left = columns ? Math.max(0, Math.floor(columns[0])) : 0, right = columns ? Math.min(cols, Math.ceil(columns[1])) : cols, span = right - left;
    fine.per = n; stats.split = stats.rows = 0;
    if (n < 2 || !(span > 0)) return 0;
    if (!split || split.length !== depth.length) split = new Uint8Array(depth.length);
    split.fill(0); seen = depth;
    // What is far off, and the character of sky right over it: a roof or a treetop that begins a little higher shows there.
    let first = rows, last = -1;
    for (let y = 0; y < rows; y++) for (let x = left, i = y * cols + left; x < right; x++, i++) {
      const z = depth[i];
      if (z < set.from || z === Infinity) continue;
      split[i] = 1;
      if (y < first) first = y;
      last = y;
      if (y > 0 && depth[i - cols] === Infinity) { split[i - cols] = 2; if (y - 1 < first) first = y - 1; }
    }
    if (last < 0) return 0;
    // (The small grid keeps its size from picture to picture, a few rows to spare, and shrinks only after a second of needing far less.)
    const need = last - first + 1;
    spare = need <= tall - 8 ? spare + 1 : 0;
    if (need > tall || spare > 60) { tall = Math.min(rows, need + 3); spare = 0; }
    tall = Math.min(tall, rows);
    const wide = span * n, high = tall * n, y0 = Math.min(first, rows - tall);
    if (!grid || grid.cols !== wide || grid.rows !== high) { grid = createGrid(wide, high); only = new Uint8Array(grid.n); }
    for (let y = 0, o = 0; y < tall; y++) {
      const row = o;
      for (let x = left, i = (y0 + y) * cols + left; x < right; x++, i++) { const v = split[i]; for (let k = 0; k < n; k++) only[o++] = v; }
      for (let k = 1; k < n; k++) { only.copyWithin(o, row, row + wide); o += wide; }
    }
    part.x = left * n; part.y = y0 * n; part.wide = wide; part.high = high; part.cols = cols * n; part.rows = rows * n;
    fine.grid = grid; fine.only = only; fine.x = left; fine.y = top + y0;
    grid.clear(" ", 0, big.bg[(top + first) * cols]);
    paint({ grid, part, only, from: set.from });
    for (let y = first; y <= last; y++) for (let x = left, i = y * cols + left; x < right; x++, i++) {
      if (!split[i]) continue;
      // (Nothing reached up into this bit of sky: it stays the one character it was.)
      if (split[i] === 2) { let any = false; for (let k = 0, o = (y - y0) * n * wide + (x - left) * n; k < n && !any; k++, o += wide) for (let j = 0; j < n; j++) if (grid.ch[o + j] !== 32) { any = true; break; } if (!any) continue; }
      big.ch[top * cols + i] = SMALL; stats.split++;
    }
    stats.rows = need;
    return stats.split;
  }

  const fine = {
    per: 1, grid: null, only: null, x: 0, y: 0, stats, settings: set, draw,
    /** Settings changed, at once. */
    set(o) { Object.assign(set, o); return fine; },
    /** How wide a character is, in the screen's own pixels: after every resize. Returns how many small ones will stand side by side in it (1: none). */
    fit(pixels) { room = pixels; return now(); },
  };
  return fine;
}
