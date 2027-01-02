// Draws the sea from the side, the ship sawn open, and everything that came off her, in characters with their colour behind them.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0xcfe2e4, 0xb4d4e4, 0x92bfdb, 0x6fa6cd, 0x5089b8, 0x3b6c9c], SEA = [0x2f7f92, 0x246b82, 0x1b566f, 0x15445c, 0x10354a, 0x0c283a], SAND = [0xb79a66, 0x947a4e, 0x6e5a3a];
const INSIDE = 0x2b1b10, INSIDE_INK = 0x49301c, WATER_IN = 0x2f8aa0, FOAM = 0xe8f6f4;
const KINDS = {
  plank: { color: 0xa8743f, marks: code("=-=~=-"), ink: 0.72 }, iron: { color: 0x59636c, marks: code("#%##"), ink: 1.35 }, mast: { color: 0xc08a4c, marks: code("|!|:"), ink: 0.7 }, sail: { color: 0xe6dcc0, marks: code(" . ' "), ink: 0.82 },
  crate: { color: 0xc99654, marks: code("xX=x"), ink: 0.62 }, barrel: { color: 0x8f5428, marks: code("o=O="), ink: 1.5 }, gold: { color: 0xe8b93a, marks: code("$*$%"), ink: 0.55 }, gun: { color: 0x3c444b, marks: code("==#="), ink: 1.7 }, ball: { color: 0x15181b, marks: code("@"), ink: 3 },
};
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `eye`: { x, y } the metres at the lower left corner, `u` metres a character is wide, `v` tall. */
export function drawSea(grid, eye, level, bed, time) {
  const { cols, rows, ch, fg, bg } = grid, { u, v } = eye;
  for (let c = 0; c < cols; c++) {
    const x = eye.x + (c + 0.5) * u, top = level(x), low = bed(x), col = Math.floor(x / u);
    for (let r = 0; r < rows; r++) {
      const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v;
      if (y <= low) { const d = low - y; bg[i] = SAND[d < v ? 0 : d < 1.2 ? 1 : 2]; fg[i] = scaleColor(bg[i], 0.75); ch[i] = hash(col, Math.floor(y / v)) < 0.3 ? 46 : hash(col, Math.floor(y / v)) < 0.36 ? 111 : 32; continue; }
      if (y > top) {
        const band = Math.max(0, Math.min(5, Math.floor((y - 0.5) / 1.9))), cx = Math.floor((x - time * 0.15) / 1.4), cy = Math.floor(y / 1), cloud = y > 4 && hash(cx >> 2, cy >> 1) > 0.84 && hash(cx, cy) > 0.25;
        bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.5) : SKY[band]; fg[i] = 0xffffff; ch[i] = 32; continue;
      }
      const d = top - y; bg[i] = SEA[Math.max(0, Math.min(5, Math.floor(d / 1.7)))]; if (d < v) { ch[i] = 126; fg[i] = FOAM; bg[i] = 0x3f95a6; } else { ch[i] = hash(Math.floor(x / u + d * 2), Math.floor(y / v)) < 0.05 ? 45 : 32; fg[i] = mixColor(bg[i], 0xffffff, 0.16); }
    }
  }
}

const at = { x: 0, y: 0, angle: 0 };
// Every character whose middle lies in a shape of the thing: `paint(i, x, y, lx, ly)`, with the place in the world and in the thing.
function over(grid, eye, b, points, radius, grow, paint) {
  const { cols, rows } = grid, { u, v } = eye, cos = Math.cos(at.angle), sin = Math.sin(at.angle); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const see = (lx, ly, r) => { const rx = lx - b.cx, ry = ly - b.cy, x = at.x + rx * cos - ry * sin, y = at.y + rx * sin + ry * cos; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  if (radius) see(points.x || 0, points.y || 0, radius + grow); else for (let k = 0; k < points.length; k += 2) see(points[k], points[k + 1], grow);
  const c0 = Math.max(0, Math.floor((x0 - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x1 - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (y1 - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 - eye.y) / v)), n = radius ? 0 : points.length;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const x = eye.x + (c + 0.5) * u, y = eye.y + (rows - r - 0.5) * v, rx = x - at.x, ry = y - at.y, lx = b.cx + rx * cos + ry * sin, ly = b.cy - rx * sin + ry * cos; let inside = true;
    if (radius) inside = (lx - (points.x || 0)) ** 2 + (ly - (points.y || 0)) ** 2 <= (radius + grow) ** 2;
    else for (let k = 0; k < n; k += 2) { const ex = points[(k + 2) % n] - points[k], ey = points[(k + 3) % n] - points[k + 1]; if ((lx - points[k]) * ey - (ly - points[k + 1]) * ex > grow * Math.sqrt(ex * ex + ey * ey)) { inside = false; break; } }
    if (inside) paint(r * cols + c, x, y, lx, ly);
  }
}

/** One of them, `seen` from `solids.at`; what lies under water is dimmed by it. */
export function drawBody(grid, eye, b, seen, level) {
  const { ch, fg, bg } = grid, { u, v } = eye; at.x = seen.x; at.y = seen.y; at.angle = seen.angle;
  const wet = (i, x, y) => { const d = level(x) - y; if (d > 0) { const k = Math.min(0.7, 0.28 + d * 0.05), sea = SEA[Math.min(5, Math.floor(d / 1.7))]; bg[i] = mixColor(bg[i], sea, k); fg[i] = mixColor(fg[i], sea, k); } };
  for (const r of b.rooms || []) {
    // (a room that has lost a whole side is no room to look at any more)
    let open = 0; for (const g of r.gaps) if (g.deep >= r.deep) open += Math.abs(g.x1 - g.x0) + Math.abs(g.y1 - g.y0); if (open > 1.5) continue;
    over(grid, eye, b, r.points, 0, 0.1, (i, x, y, lx, ly) => { if (r.water > 0.02 && y <= r.level) { const top = r.level - y < v; bg[i] = top ? 0x58aebd : WATER_IN; ch[i] = top ? 126 : 32; fg[i] = FOAM; } else { bg[i] = INSIDE; fg[i] = INSIDE_INK; ch[i] = Math.floor(lx / 0.45) % 2 === 0 && Math.floor(lx / u) % 3 === 0 ? 124 : 32; } });
  }
  const thin = Math.min(u, v) * 0.35;
  for (let k = 0; k < b.shapes.length; k++) {
    const s = b.shapes[k], look = KINDS[s.kind || b.data?.kind] || KINDS.plank, tone = 0.9 + 0.2 * hash(Math.round(s.density) + k * 7, 3), worn = s.worn ? 0.85 : 1, color = scaleColor(look.color, tone * worn), small = s.radius && s.radius < u;
    over(grid, eye, b, s.radius ? s : s.points, s.radius, small ? u * 0.62 : thin, (i, x, y, lx, ly) => {
      const gx = Math.floor(lx / u + 1000), gy = Math.floor(ly / v + 1000); bg[i] = color; fg[i] = scaleColor(color, look.ink); ch[i] = look.marks[(gx + gy * 2) % look.marks.length]; wet(i, x, y);
    });
  }
}
/** Bits of foam that go where the water goes, drops in the air, and what flies off a blow. */
export function drawBits(grid, eye, list) {
  const { cols, rows, ch, fg } = grid; for (const p of list) { if (p.left <= 0) continue; const c = Math.floor((p.x - eye.x) / eye.u), r = Math.floor(rows - (p.y - eye.y) / eye.v); if (c >= 0 && r >= 0 && c < cols && r < rows) { const i = r * cols + c; ch[i] = p.ch; fg[i] = p.color; } }
}
export { KINDS };
