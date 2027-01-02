// fried-atlas-tilt.js -- optional addon: the map on a table, seen from the side of it, with its hills standing up.
//
// The same map, view and look as fried-atlas draws flat; this lays that
// picture over the heights of the land and tips it back. There is no
// vanishing point: a street is as wide at the back as at the front.
//
//   import { drawTilted } from "./fried-atlas-tilt.js";
//   const table = drawTilted(grid, atlas, view, { tilt: 45, lift: 2, marks });
//   table.at(cx, cy);                                     // which spot of the map was tapped
//
// A picture is worked out anew each time, unlike a flat one: draw it when the
// view changes. Runs in Node.
import { mixColor, scaleColor } from "./fried-grid.js";
import { drawTerrain, drape, terrainView } from "./fried-terrain.js";
import { arrowFor } from "./fried-atlas.js";

const sheets = new WeakMap(), frame = { i: 0, j: 0, unit: 1, rx: 1, ry: 0, fx: 0, fy: 1 };
// The land's heights, read once into a sheet of them: asked for three times in every half row of a picture, they have to be quick.
function heightsOf(source, most) {
  let s = sheets.get(source); if (s && s.stamp === source.stamp) return s.ground; const [x0, y0, x1, y1] = source.box, w = Math.max(1e-6, x1 - x0), h = Math.max(1e-6, y1 - y0), cell = Math.max(Math.sqrt(w * h / most), Math.max(w, h) / 4096), nx = Math.ceil(w / cell) + 2, ny = Math.ceil(h / cell) + 2, H = new Float32Array(nx * ny);
  let low = Infinity, high = -Infinity; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = source.height ? source.height(Math.min(x1, x0 + i * cell), Math.min(y1, y0 + j * cell)) : 0; H[j * nx + i] = v; if (v < low) low = v; if (v > high) high = v; }
  const ground = { x: x0, y: y0, w, h, cell, nx, ny, height: H, known: H, low, high, at(x, y, out = { h: 0, known: 0 }) { const u = (x - x0) / cell, v = (y - y0) / cell; out.h = 0; out.known = 0; if (!(x >= x0 && y >= y0 && x <= x1 && y <= y1)) return out; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * nx + i; out.h = (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + nx] * (1 - a) + H[o + nx + 1] * a) * b; out.known = 1; return out; } };
  sheets.set(source, { stamp: source.stamp, ground }); return ground;
}

/**
 * atlas, view: as for atlas.draw. tilt: 90 is straight down, 30 low over the land. lift: how many times taller than they are
 * heights are drawn. light: how strongly slopes are lit, 0 to 1. edge: how far down the cut side of the land goes, in
 * its heights (0: none). marks, trails, names, places, time: as for atlas.draw; what stands behind a hill is drawn dim.
 * @param {any} grid
 * @param {any} atlas
 * @param {any} view
 * @param {{ x?: number, y?: number, tilt?: number, lift?: number, light?: number, edge?: number, marks?: any[] | null, trails?: any[] | null, names?: boolean, places?: any[] | null, time?: number, most?: number }} [options]
 */
export function drawTilted(grid, atlas, view, { x = 0, y = 0, tilt = 50, lift = 1, light = 1, edge = undefined, marks = null, trails = null, names = false, places = null, time = 0, most = 40000 } = {}) {
  const source = atlas.source, L = atlas.look; if (source.side) throw new TypeError("drawTilted: this map is seen from the side already. Draw it with atlas.draw.");
  if (source.endless) throw new TypeError("drawTilted: endless ground has no end to read heights up to. Draw it with atlas.draw, or give the map a size.");
  const W = view.cols, H = view.rows, ground = heightsOf(source, most), f = view.frame(frame), high = ground.high - ground.low, base = (ground.low + ground.high) / 2, down = edge ?? Math.max(high * 0.25, (ground.w + ground.h) * 0.012 / lift);
  // Tipped back, a row shows more of the land than a flat map's: the land is painted with rows that deep, so that none is left out. And
  // the middle of the picture lies on a whole character, so that pulling it never makes it shimmer.
  const up = Math.sin(Math.min(90, Math.max(5, tilt)) * Math.PI / 180), deep = view.aspect / up, was = -(f.j + H / 2) * view.aspect; f.aspect = deep;
  const P = (f.i + W / 2) * f.unit, Q = -(Math.round(-was / deep - H / 2) + H / 2) * f.unit * deep, mx = P * f.rx + Q * f.fx, my = P * f.ry + Q * f.fy;
  const tv = terrainView({ cols: W, rows: H, aspect: view.aspect, x: mx, y: my, unit: f.unit, turn: view.turn, tilt, lift, base });
  const inside = (cx, cy) => cx >= 0 && cy >= 0 && cx < W && cy < H && cx + x >= 0 && cy + y >= 0 && cx + x < grid.cols && cy + y < grid.rows;
  grid.fill(x, y, W, H, " ", L.ink, L.ground);
  let paper = L.ground; const got = { ch: 32, fg: 0, bg: 0 }, row = tv.row; atlas.last.made = atlas.last.left = 0;
  const away = (cy, h) => ((H / 2 - cy - 0.5) * row - (h - base) * tv.tall) / tv.up;
  const land = drawTerrain({ set: (cx, cy, ch, fg) => { if (inside(cx, cy)) grid.set(cx + x, cy + y, ch, fg, paper); } }, ground, tv, {
    ramp: [L.ink], every: 0, floor: down > 0 ? ground.low - down : null, cell(c) {
      if (c.side > 0) { paper = L.ground; c.fg = mixColor(L.ground, L.ink, 0.5 * (1 - c.side)); return; }
      const p = P + (c.x + 0.5 - W / 2) * f.unit, q = Q + away(c.y, c.h); if (!atlas.cell(f, Math.floor(p / f.unit), Math.floor(-q / (f.unit * deep)), got)) { c.ch = 32; return; }
      const k = light > 0 && high > 0 ? Math.round((1 + Math.min(0.12, Math.max(-0.4, (c.light / 0.72 - 1) * 0.55)) * light * (L.high ? 0.5 : 1)) * 20) / 20 : 1;
      c.ch = got.ch; c.fg = scaleColor(got.fg, k); paper = atlas.back ? scaleColor(got.bg, k) : got.bg; if (c.ch === 32 && inside(c.x, c.y)) grid.set(c.x + x, c.y + y, " ", c.fg, paper);
    },
  });
  const spot = (wx, wy, h = ground.at(wx, wy).h) => tv.project(wx, wy, h), behind = (cx, cy, far) => inside(cx, cy) && land.known[cy * W + cx] > 0 && land.far[cy * W + cx] < far - row * 3;
  const put = (cx, cy, ch, fg, bg) => { cx = Math.floor(cx); cy = Math.floor(cy); if (inside(cx, cy)) grid.set(cx + x, cy + y, ch, fg, bg); };
  if (trails) for (const t of trails) {
    const fg = t.fg ?? L.mark ?? L.ink, run = t.run ?? 12, beat = Math.floor(time * (t.hop ?? 8)); let n = 0; const points = [];
    for (let i = 0; i < (t.points?.length ?? 0); i++) { const [bx, by] = t.points[i], [ax, ay] = t.points[Math.max(0, i - 1)], k = Math.max(1, Math.min(400, Math.ceil(Math.hypot(bx - ax, by - ay) / (f.unit * 4)))); for (let q = i ? 1 : k; q <= k; q++) { const px = ax + (bx - ax) * q / k, py = ay + (by - ay) * q / k; points.push([px, py, ground.at(px, py).h]); } }
    drape(land, tv, points, (cx, cy, i, part, hidden) => { if (n++ % 2 === 0 && !hidden) put(cx, cy, t.ch ?? "•", (((n >> 1) - beat) % run + run) % run < 2 ? t.light ?? fg : fg); });
  }
  const rooms = [], words = [...(places ?? []), ...(names ? atlas.named(view, { marks }).map((n) => ({ x: n.s[0], y: n.s[1], name: n.name, drop: 0, fg: L.word?.(n.sort, atlas.back) })) : [])]; for (const n of words) { const s = spot(n.x, n.y), cells = [...String(n.name ?? "")], a = Math.round(s.cx - cells.length / 2), b = Math.floor(s.cy) + (n.drop ?? -1); if (!cells.length || (n.from && f.unit > n.from) || !inside(a, b) || !inside(a + cells.length - 1, b) || behind(Math.floor(s.cx), Math.floor(s.cy), s.far) || rooms.some((r) => a < r[1] + 2 && a + cells.length > r[0] - 2 && Math.abs(b - r[2]) < 2)) continue; rooms.push([a, a + cells.length, b]); cells.forEach((ch, i) => put(a + i, b, ch, n.fg ?? L.ink, L.label ?? undefined)); }
  for (const m of marks ?? []) {
    if (!m || m.hidden || (m.blink && Math.floor(time * m.blink * 2) & 1)) continue; const s = spot(m.x, m.y), cx = Math.floor(s.cx), cy = Math.floor(s.cy), full = m.fg === undefined && m.bg === undefined && atlas.back, fg = full ? L.ground : m.fg ?? L.mark ?? L.ink, bg = full ? L.mark ?? L.ink : m.bg ?? L.ground, dim = behind(cx, cy, s.far);
    if (m.clear !== false) for (const d of [-1, 1]) put(cx + d, cy, " ", 0, bg); put(cx, cy, m.ch ?? (Number.isFinite(m.turn) ? arrowFor(m.turn, view.turn) : "@"), dim ? mixColor(bg, fg, 0.45) : fg, bg);
  }
  return {
    land, left: atlas.last.left,
    /** Which spot of the map shows at a character, counted from the picture's corner: [x, y], or null off the land. */
    at(cx, cy) { const i = Math.floor(cx), j = Math.floor(cy); if (i < 0 || j < 0 || i >= W || j >= H || !(land.known[j * W + i] > 0)) return null; const p = P + (i + 0.5 - W / 2) * f.unit, q = Q + away(j, land.h[j * W + i]); return [p * f.rx + q * f.fx, p * f.ry + q * f.fy]; },
    /** Where a spot of the map is in the picture, in characters. */
    to(wx, wy) { const s = spot(wx, wy); return [s.cx, s.cy]; },
  };
}
