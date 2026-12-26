// fried-terrain.js -- optional addon: ground with height, drawn in characters.
//
// A map of ground whose height is known only in places (round the paths
// somebody walked, under the squares a game has uncovered), seen from
// straight above or tilted, and turned any way. What is known is drawn, as
// contour lines and shaded slopes; what isn't stays dark. Nothing is made up
// to fill the gap.
//
//   const ground = createGround({ x: 0, y: 0, w: 2000, h: 1500, cell: 12 });
//   ground.lay(path, { reach: 140, soft: 45 });    // [[x, y, height], ...]: what's known round a path
//   ground.settle();
//   const view = terrainView({ cols, rows, aspect: 2, x: 900, y: 700, unit: 14, turn: 0, tilt: 50, lift: 2, base: 1200 });
//   const land = drawTerrain(grid, ground, view, { ramp, every: 10 });
//   drape(land, view, path, (cx, cy, i) => grid.set(cx, cy, "#", 0xffcc66));
//
// x runs east and y north, in any unit (metres, say); a height is in the
// same unit. The picture is flat, with no vanishing point: a step is as long
// at the back as at the front, so distances can be read off it at any tilt.
// Plain data, runs in Node; a phone's screen of cells takes a few
// milliseconds, so draw it when the view changes, not sixty times a second.

const RAD = Math.PI / 180;

// -- the ground ----------------------------------------------------------------

// createGround({ x, y, w, h, cell, most? })   the south-west corner, how far
//   it runs and how fine it is. `most` (400,000) squares at most: a bigger
//   ground gets bigger squares.
// ground.lay(points, { reach, soft, weight? })   points [x, y, height] close
//   together (a third of `soft` apart, or nearer). Ground within `reach` of
//   one is known, less the further off; its height is the mean of the points
//   round it, those within about `soft` counting most. Call it once a path:
//   where two cross, they are averaged.
// ground.settle()          work the heights out, once all is laid
// ground.at(x, y, out)     fills out.h and out.known (0..1; 0: dark)
// ground.low, ground.high  over what is known
export function createGround({ x, y, w, h, cell, most = 400000 }) {
  if (!(w > 0 && h > 0 && cell > 0)) throw new RangeError(`createGround: w, h and cell must be more than 0, and are ${w}, ${h} and ${cell}.`);
  const size = Math.max(cell, Math.sqrt(w * h / most));
  const nx = Math.ceil(w / size) + 1, ny = Math.ceil(h / size) + 1, n = nx * ny;
  const sum = new Float32Array(n), weight = new Float32Array(n), known = new Float32Array(n), height = new Float32Array(n);
  const G = {
    x, y, w, h, cell: size, nx, ny, height, known, low: 0, high: 0,
    lay(points, { reach, soft = reach / 3, weight: heavy = 1 }) {
      const r = Math.ceil(reach / size), k = -1 / (2 * soft * soft);
      for (const p of points) {
        const px = (p[0] - x) / size, py = (p[1] - y) / size;
        if (!Number.isFinite(px + py + p[2])) continue;
        const cx = Math.round(px), cy = Math.round(py);
        for (let j = Math.max(0, cy - r); j <= Math.min(ny - 1, cy + r); j++) {
          for (let i = Math.max(0, cx - r); i <= Math.min(nx - 1, cx + r); i++) {
            const d2 = ((i - px) * (i - px) + (j - py) * (j - py)) * size * size;
            if (d2 >= reach * reach) continue;
            const o = j * nx + i, near = 1 - Math.sqrt(d2) / reach, g = Math.exp(d2 * k) * heavy + 1e-9;
            sum[o] += g * p[2]; weight[o] += g;
            if (near > known[o]) known[o] = near;
          }
        }
      }
      return G;
    },
    settle() {
      let low = Infinity, high = -Infinity;
      for (let o = 0; o < n; o++) {
        if (!(weight[o] > 0)) continue;
        const v = height[o] = sum[o] / weight[o];
        if (v < low) low = v; if (v > high) high = v;
      }
      G.low = low === Infinity ? 0 : low; G.high = high === -Infinity ? 0 : high;
      return G;
    },
    // Between squares, the mean of the four round it, each by how near it is;
    // one that isn't known has no say in the height.
    at(px, py, out = { h: 0, known: 0 }) {
      const fx = (px - x) / size, fy = (py - y) / size, i = Math.floor(fx), j = Math.floor(fy);
      out.h = 0; out.known = 0;
      if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return out;
      const u = fx - i, v = fy - j, o = j * nx + i;
      const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v;
      const ka = weight[o] > 0 ? a : 0, kb = weight[o + 1] > 0 ? b : 0, kc = weight[o + nx] > 0 ? c : 0, kd = weight[o + nx + 1] > 0 ? d : 0;
      const k = ka + kb + kc + kd;
      if (!(k > 0)) return out;
      out.h = (ka * height[o] + kb * height[o + 1] + kc * height[o + nx] + kd * height[o + nx + 1]) / k;
      out.known = a * known[o] + b * known[o + 1] + c * known[o + nx] + d * known[o + nx + 1];
      return out;
    },
  };
  return G;
}

// -- where it's seen from --------------------------------------------------------

// terrainView({ cols, rows, aspect, x, y, unit, turn, tilt, lift, base })
//   x, y     the place in the middle of the picture, at the height `base`
//   unit     how much ground a column is wide
//   aspect   cell height / cell width (2 for most type)
//   turn     degrees: which way is up the picture, clockwise from north
//   tilt     90 looks straight down (a map), 30 is low over the ground
//   lift     how many times taller than they are heights are drawn
// -> project(x, y, h, out)   { cx, cy, far }: cells, and how far off (more is further)
//    ground(cx, cy)          { x, y } under a cell, taken to be at `base` high
//    snap()                  the same view moved less than a cell, so that views a whole number
//                            of cells apart draw the same characters (panning never shimmers)
export function terrainView({ cols, rows, aspect = 2, x, y, unit, turn = 0, tilt = 90, lift = 1, base = 0 }) {
  const t = turn * RAD, k = Math.min(90, Math.max(5, tilt)) * RAD;
  const rx = Math.cos(t), ry = -Math.sin(t), fx = Math.sin(t), fy = Math.cos(t), up = Math.sin(k), tall = Math.cos(k) * lift;
  const row = unit * aspect;
  const V = {
    cols, rows, aspect, x, y, unit, turn, tilt, lift, base, rx, ry, fx, fy, up, tall, row,
    project(px, py, h, out = { cx: 0, cy: 0, far: 0 }) {
      const dx = px - x, dy = py - y, away = dx * fx + dy * fy, z = h - base;
      out.cx = cols / 2 + (dx * rx + dy * ry) / unit;
      out.cy = rows / 2 - (away * up + z * tall) / row;
      out.far = away * Math.cos(k) - z * lift * up;
      return out;
    },
    ground(cx, cy) {
      const across = (cx - cols / 2) * unit, away = (rows / 2 - cy) * row / up;
      return { x: x + across * rx + away * fx, y: y + across * ry + away * fy };
    },
    snap() {
      const across = Math.round((x * rx + y * ry) / unit) * unit, away = Math.round((x * fx + y * fy) * up / row) * row / up;
      return terrainView({ cols, rows, aspect, x: across * rx + away * fx, y: across * ry + away * fy, unit, turn, tilt, lift, base });
    },
  };
  return V;
}

// -- the drawing -----------------------------------------------------------------

const LEAN = { h: "-", v: "|", up: "/", down: "\\" };
// A number that is the same for the same spot every time: where the dark begins, spot by spot.
const speck = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

// drawTerrain(grid, ground, view, look) -> land
//   Draws the known ground into the grid; cells with none keep what they had.
//   look.ramp    colours, low ground to high, 0xRRGGBB
//   look.every   the height between two contour lines (0: none)
//   look.slopes  glyphs for bare ground, faint to dense, by how much light falls on it (" .,:;")
//   look.dark    the colour the edge of what's known fades to (0)
//   look.floor   a height below the ground: tilted, the front edge of what's known then has a side,
//                going down towards it and fading as it does, so the ground stands up solid
//                out of the dark. Its edge is clean, where without a floor it breaks up in spots
//   look.edge    how well known (0..1) ground must be to be drawn (0)
//   look.low, look.high   the heights the ramp runs over (the ground's own)
//   look.cell    (cell) => void, to change a cell before it is written: { x, y, h, known,
//                light, line, side, ch, fg }
//   Light falls from the top left of the picture, however it's turned.
// land  { h, known, far, side }, a number a cell: the height drawn there, how well it's known
//   (0: nothing drawn), how far off it is, for `drape` and for finding what's under a finger,
//   and how far down a side it is (0: on top, 1: at the floor)
export function drawTerrain(grid, ground, view, look = {}) {
  const { cols, rows } = view, n = cols * rows;
  const land = { cols, rows, h: new Float32Array(n), known: new Float32Array(n), far: new Float32Array(n).fill(Infinity), light: new Float32Array(n), side: new Float32Array(n) };
  const { ramp = [0x5a6a5a, 0xb0c0a0], every = 0, slopes = " .,:;", dark = 0, low = ground.low, high = ground.high, cell = null, floor = null, edge = 0 } = look;
  const lines = { ...LEAN, ...look.lines };
  const s = { h: 0, known: 0 }, side = { h: 0, known: 0 };

  // One column at a time, from the front to the back: a slope that stands
  // higher in the picture than all before it shows, the rest is behind.
  const half = rows / 2 * view.row, reach = Math.max(Math.abs(ground.high - view.base), Math.abs(ground.low - view.base)) * view.tall;
  const front = -(half + reach) / view.up, back = (half + reach) / view.up, step = view.row / view.up / 2;
  const nudge = Math.max(ground.cell, view.unit);
  // Nothing past the ground's own edges is looked at.
  const mx = ground.x + ground.w / 2, my = ground.y + ground.h / 2, wide = Math.hypot(ground.w, ground.h) / 2 + ground.cell;
  const mid = (mx - view.x) * view.fx + (my - view.y) * view.fy, across0 = (mx - view.x) * view.rx + (my - view.y) * view.ry;
  const from = Math.max(front, Math.floor((mid - wide - front) / step) * step + front), to = Math.min(back, mid + wide);
  const solid = floor !== null && view.tall > 1e-6;
  for (let cx = 0; cx < cols; cx++) {
    const across = (cx + 0.5 - cols / 2) * view.unit;
    if (Math.abs(across - across0) > wide) continue;
    const ox = view.x + across * view.rx, oy = view.y + across * view.ry;
    let top = rows, had = false, ph = 0, pk = 0, pv = 0, pcy = 0;
    for (let v = from; v <= to; v += step) {
      ground.at(ox + v * view.fx, oy + v * view.fy, s);
      if (!(s.known > edge)) { had = false; continue; }
      const cy = rows / 2 - (v * view.up + (s.h - view.base) * view.tall) / view.row;
      if (solid && !had) {
        // The side of it, from the floor (or from what stands in front) up to the ground's edge.
        const foot = rows / 2 - (v * view.up + (floor - view.base) * view.tall) / view.row, brow = Math.floor(cy);
        for (let y = Math.min(top - 1, Math.floor(foot)); y > brow && y >= 0; y--) {
          const o = y * cols + cx;
          land.h[o] = s.h; land.known[o] = 1; land.side[o] = Math.min(1, Math.max(0.01, (y - cy) / (foot - cy)));
          land.far[o] = v * Math.cos(view.tilt * RAD) - (s.h - view.base) * view.lift * view.up;
        }
      }
      // Rows from the last one filled up to this one; after a gap, only this one.
      const first = had ? Math.min(top - 1, Math.floor(pcy)) : Math.min(top - 1, Math.floor(cy));
      for (let y = first; y >= Math.floor(cy) && y >= 0; y--) {
        if (y >= rows) continue;
        const t = had && pcy > cy ? Math.min(1, Math.max(0, (pcy - y - 0.5) / (pcy - cy))) : 1, o = y * cols + cx;
        const h = had ? ph + (s.h - ph) * t : s.h, at = had ? pv + (v - pv) * t : v;
        land.h[o] = h; land.known[o] = had ? pk + (s.known - pk) * t : s.known;
        land.far[o] = at * Math.cos(view.tilt * RAD) - (h - view.base) * view.lift * view.up;
        // The slope, as the picture lies: rising to the right, rising to the back.
        const gx = ox + at * view.fx, gy = oy + at * view.fy;
        ground.at(gx + view.rx * nudge, gy + view.ry * nudge, side); const right = side.known > 0 ? (side.h - h) / nudge : 0;
        ground.at(gx + view.fx * nudge, gy + view.fy * nudge, side); const behind = side.known > 0 ? (side.h - h) / nudge : 0;
        const a = right * view.lift * 2, b = behind * view.lift * 2;
        land.light[o] = Math.max(0, (0.72 + a * 0.5 - b * 0.5) / Math.sqrt(1 + a * a + b * b));
      }
      if (Math.floor(cy) < top) top = Math.max(0, Math.floor(cy));
      had = true; ph = s.h; pk = s.known; pv = v; pcy = cy;
    }
  }

  const span = Math.max(1e-6, high - low), band = every > 0 ? (h) => Math.floor(h / every) : () => 0;
  const c = { x: 0, y: 0, h: 0, known: 0, light: 0, side: 0, line: false, ch: 32, fg: 0 };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const o = y * cols + x, k = land.known[o];
    if (!(k > 0)) continue;
    if (land.side[o] > 0) {
      const down = land.side[o], g = speck(x, y);
      if (g < down * 0.9) continue;
      c.x = x; c.y = y; c.h = land.h[o]; c.known = 1 - down; c.light = 0; c.line = false; c.side = down;
      c.ch = (down < 0.3 ? lines.v : down < 0.65 ? ":" : ".").codePointAt(0);
      c.fg = fade(ramp[Math.min(0.9999, Math.max(0, (c.h - low) / span)) * ramp.length | 0], dark, 0.45 * (1 - down));
      if (cell) cell(c);
      if (c.ch !== 32) grid.set(x, y, c.ch, c.fg);
      continue;
    }
    const h = land.h[o], r = x + 1 < cols && land.known[o + 1] > 0 && !land.side[o + 1] ? o + 1 : -1, d = y + 1 < rows && land.known[o + cols] > 0 && !land.side[o + cols] ? o + cols : -1;
    // A line where the height passes a whole step between this cell and the next. (Not over the
    // brow of a hill, where the next cell is far behind.)
    const near = view.row * 6 * Math.max(1, view.lift);
    const isLine = every > 0 && ((r >= 0 && band(h) !== band(land.h[r]) && Math.abs(land.far[r] - land.far[o]) < near) || (d >= 0 && band(h) !== band(land.h[d]) && Math.abs(land.far[d] - land.far[o]) < near));
    // The dark eats in spot by spot, always the same spots of ground.
    const g = view.ground(x + 0.5, y + 0.5), grain = speck(Math.round(g.x / view.unit), Math.round(g.y / view.unit));
    const seen = Math.min(1, k * 1.6);
    if (!solid && seen < 0.95 && grain > seen * 1.15) continue;
    const light = land.light[o], tone = Math.min(1, light * (0.35 + 0.65 * seen));
    c.x = x; c.y = y; c.h = h; c.known = k; c.light = light; c.line = isLine; c.side = 0;
    if (isLine) {
      // It runs across the way the height changes.
      const right = r >= 0 ? land.h[r] - h : 0, down = d >= 0 ? land.h[d] - h : 0, a = Math.abs(Math.atan2(-right * view.aspect, down)) / RAD;
      const lean = Math.abs(right) < 1e-9 && Math.abs(down) < 1e-9 ? "h" : a < 22.5 || a > 157.5 ? "h" : a > 67.5 && a < 112.5 ? "v" : right * down > 0 ? "up" : "down";
      c.ch = lines[lean].codePointAt(0);
    } else c.ch = slopes.codePointAt(Math.min(slopes.length - 1, Math.floor(tone * slopes.length)));
    const at = Math.min(0.9999, Math.max(0, (h - low) / span)) * ramp.length;
    c.fg = fade(ramp[at | 0], dark, isLine ? 0.35 + 0.65 * seen : (0.35 + 0.55 * tone) * (0.4 + 0.6 * seen));
    if (cell) cell(c);
    if (c.ch !== 32) grid.set(x, y, c.ch, c.fg);
  }
  return land;
}

// In quarter steps, so that a fade has a few colours and not hundreds.
function fade(colour, dark, t) {
  const k = Math.round(Math.min(1, Math.max(0, t)) * 8) / 8, m = (s) => Math.round(((dark >> s) & 255) * (1 - k) + ((colour >> s) & 255) * k) << s;
  return m(16) | m(8) | m(0);
}

// lattice(land, view, height, every, put)
//   Spots `every` apart on flat ground at `height`, where nothing is drawn: put(cx, cy, i, j),
//   i and j counting them east and north. A few faint dots of it say how the dark lies, and
//   how big things are.
export function lattice(land, view, height, every, put) {
  const p = { cx: 0, cy: 0, far: 0 }, { cols, rows } = land;
  const mid = view.ground(cols / 2, rows / 2 + (height - view.base) * view.tall / view.row);
  const reach = Math.hypot(cols * view.unit, rows * view.row / view.up) / 2 + every;
  for (let j = Math.floor((mid.y - reach) / every); j * every <= mid.y + reach; j++) for (let i = Math.floor((mid.x - reach) / every); i * every <= mid.x + reach; i++) {
    view.project(i * every, j * every, height, p);
    const x = Math.floor(p.cx), y = Math.floor(p.cy);
    if (x >= 0 && y >= 0 && x < cols && y < rows && !(land.known[y * cols + x] > 0)) put(x, y, i, j);
  }
}

// drape(land, view, points, put)
//   Lays a line [[x, y, height], ...] over the ground: put(cx, cy, i, t, hidden) for each
//   cell it passes, t of the way from point i to the next. `hidden`: a hill stands in front.
//   A null among the points lifts the pen.
export function drape(land, view, points, put) {
  const a = { cx: 0, cy: 0, far: 0 }, b = { cx: 0, cy: 0, far: 0 }, { cols, rows } = land;
  const slack = view.row * 1.5 * Math.max(1, view.lift);
  let lx = NaN, ly = NaN;
  for (let i = 0; i + 1 < points.length; i++) {
    if (!points[i] || !points[i + 1]) { lx = NaN; continue; }
    view.project(points[i][0], points[i][1], points[i][2], a);
    view.project(points[i + 1][0], points[i + 1][1], points[i + 1][2], b);
    if (Math.max(a.cx, b.cx) < 0 || Math.max(a.cy, b.cy) < 0 || Math.min(a.cx, b.cx) >= cols || Math.min(a.cy, b.cy) >= rows) { lx = NaN; continue; }
    const steps = Math.min(4 * (cols + rows), Math.max(1, Math.ceil(Math.max(Math.abs(b.cx - a.cx), Math.abs(b.cy - a.cy)) * 2)));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, x = Math.floor(a.cx + (b.cx - a.cx) * t), y = Math.floor(a.cy + (b.cy - a.cy) * t);
      if ((x === lx && y === ly) || x < 0 || y < 0 || x >= cols || y >= rows) continue;
      lx = x; ly = y;
      const o = y * cols + x;
      put(x, y, i, t, land.known[o] > 0 && a.far + (b.far - a.far) * t > land.far[o] + slack);
    }
  }
}
