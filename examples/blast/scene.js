// Draws the field and what stands on it: crates, barrels and balls, seen from the side.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0x2f5f9e, 0x3f78b4, 0x5a93c6, 0x7bb0d6, 0x93c1da], TOP = code("\"';,"), DEEP = code(".:, "), UNDER = [0x3f6a2a, 0x5a4326, 0x4a3720];
const wind = { x: 0, y: 0 };
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `view`: { x, y: metres at the left and bottom edge, unit: metres a character is wide, aspect, floor(x) }. With `air`, of fried-pressure, the grass lies down as it blows. */
export function drawField(grid, view, air = null) {
  const { cols, rows, ch, fg, bg } = grid, u = view.unit, v = u * view.aspect;
  for (let c = 0; c < cols; c++) { const h = view.floor(view.x + (c + 0.5) * u), blows = air ? air.wind(view.x + (c + 0.5) * u, 0.1, wind).x : 0;
    for (let r = 0; r < rows; r++) {
      const i = r * cols + c, y = view.y + (rows - r - 0.5) * v, down = Math.floor((h - y) / v);
      if (down < 0) { const band = Math.min(4, Math.floor((r / rows) * 6)), cloud = r > 1 && r < rows * 0.5 && hash((c + r * 3) >> 4, r >> 1) > 0.93 && hash(c >> 1, r) > 0.3; bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.35) : SKY[band]; ch[i] = cloud && hash(c, r) > 0.6 ? 126 : 32; fg[i] = 0xffffff; continue; }
      const n = Math.floor(hash(c, down) * 4); ch[i] = down ? DEEP[n] : blows > 0.8 ? 47 : blows < -0.8 ? 92 : TOP[n]; bg[i] = UNDER[Math.min(2, down >> 1)]; fg[i] = down ? mixColor(0x7fb84a, bg[i], 0.5) : 0x9fd35a;
    } }
}

const LOOK = { crate: 0xc98d4e, barrel: 0xb8402c, ball: 0xf0e6d0 };
/** One of them, `r` metres from its middle to its side. A barrel whose fuse burns (`lit`) blinks at its top. */
export function drawThing(grid, view, id, x0, y0, r, angle, lit) {
  const { cols, rows, ch, fg, bg } = grid, u = view.unit, v = u * view.aspect, cos = Math.cos(angle), sin = Math.sin(angle), far = r * (id === "ball" ? 1.05 : 1.45), c0 = Math.max(0, Math.floor((x0 - far - view.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x0 + far - view.x) / u)), r0 = Math.max(0, Math.floor(rows - (y0 + far - view.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 - far - view.y) / v)), base = LOOK[id];
  for (let row = r0; row <= r1; row++) for (let c = c0; c <= c1; c++) {
    const x = (view.x + (c + 0.5) * u - x0) / r, y = (view.y + (rows - row - 0.5) * v - y0) / r, a = x * cos + y * sin, o = y * cos - x * sin, i = row * cols + c;
    if (id === "crate") { if (Math.abs(a) > 1 || Math.abs(o) > 1) continue; const rim = Math.max(Math.abs(a), Math.abs(o)) > 0.72, cross = Math.abs(a - o) < 0.22; bg[i] = rim ? scaleColor(base, 0.75) : cross ? scaleColor(base, 0.86) : base; ch[i] = rim ? 35 : cross ? 47 : 61; fg[i] = scaleColor(base, 0.55); continue; }
    if (id === "barrel") { const bulge = 0.78 + 0.16 * (1 - o * o); if (Math.abs(o) > 1 || Math.abs(a) > bulge) continue; const hoop = Math.abs(Math.abs(o) - 0.55) < 0.14, side = a / bulge, sign = Math.abs(a) < 0.3 && Math.abs(o) < 0.3; bg[i] = lit && o > 0.6 ? 0xffe080 : sign ? 0xffc040 : hoop ? 0x4a4440 : scaleColor(base, side < -0.5 ? 1.15 : side > 0.5 ? 0.7 : 0.95); ch[i] = hoop ? 61 : sign ? 33 : 124; fg[i] = sign ? 0x2a1208 : scaleColor(bg[i], 0.7); continue; }
    const d = x * x + y * y; if (d > 1) continue; bg[i] = scaleColor(Math.abs(a) < 0.24 || Math.abs(o) < 0.2 ? 0xd04838 : base, y < -0.4 ? 0.75 : 1); ch[i] = 32;
  }
}

const LEAF = [0xe0b050, 0xc87838, 0xa8c048, 0xe8d8a0], LEAVES = code("~',*");
/** Dry leaves on the grass, with next to no weight: they go where the air goes, and sink. */
export function createLeaves(n = 70) {
  const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n), wind = { x: 0, y: 0 };
  return {
    x, y,
    clear(wide) { for (let i = 0; i < n; i++) { x[i] = hash(i, 11) * wide; y[i] = 0.04; vx[i] = vy[i] = 0; } },
    step(dt, wide, air) {
      for (let i = 0; i < n; i++) {
        if (!air && y[i] <= 0.04) { vx[i] = vy[i] = 0; continue; } if (air) air.wind(x[i], y[i], wind); else wind.x = wind.y = 0;
        // (what blows along the ground takes them up with it, one more than another)
        const light = 0.6 + 0.8 * hash(i, 3), up = Math.abs(wind.x) * 0.35 * light, k = Math.min(1, 5 * light * dt); vx[i] += (wind.x - vx[i]) * k; vy[i] += (wind.y + up - 0.9 - vy[i]) * k; x[i] += vx[i] * dt; y[i] += vy[i] * dt;
        if (y[i] < 0.04) { y[i] = 0.04; vy[i] = 0; } if (x[i] < 0) { x[i] = 0; vx[i] = 0; } else if (x[i] > wide) { x[i] = wide; vx[i] = 0; }
      }
    },
    draw(grid, view) { for (let i = 0; i < n; i++) { const c = Math.floor((x[i] - view.x) / view.unit), r = Math.floor(grid.rows - (y[i] - view.y) / (view.unit * view.aspect)); if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue; const k = r * grid.cols + c; grid.ch[k] = LEAVES[(i + (y[i] > 0.05 ? Math.floor(x[i] * 4) : 0)) & 3]; grid.fg[k] = LEAF[i & 3]; } },
  };
}

/** What the air did, from left to right: above the line more than normal, below it less. `top`: the row it begins in. */
export function drawGauge(grid, list, top, ground) {
  const { cols, rows, ch, fg, bg } = grid, n = list.length, up = rows < 30 ? 3 : 5, tall = up * 2 + 1; if (cols < n + 2 || rows < top + tall) return;
  for (let c = 0; c < n + 2; c++) { const p = c && c <= n ? list[c - 1] : 0, high = Math.round(up * (p / (Math.abs(p) + (p > 0 ? 60 : 15)))); for (let r = 0; r < tall; r++) { const i = (top + r) * cols + c, at = up - r, on = at > 0 ? at <= high : at < 0 && at >= high; ch[i] = 32; fg[i] = 0; bg[i] = on ? (at > 0 ? 0xf0a040 : 0x58b0e0) : at === 0 ? 0x6a6258 : ground; } }
}
