// Draws the three lanes: jars of a liquid, trestles, and things of each material in characters with their colour behind them.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** What each looks like: its colour, its characters, and how much lighter or darker than it those are. */
export const LOOKS = {
  balsa: [0xe3cd9f, "-.-~", 0.78], cork: [0xbd8a58, "o.:o", 0.68], pine: [0xd6a560, "-=-~", 0.74], cedar: [0xb0603f, "-~-=", 0.7], oak: [0xa8743f, "=-=~", 0.68], "live oak": [0x7d5a38, "=~==", 0.62], "lignum vitae": [0x4e5332, "=-==", 1.7],
  "cast iron": [0x33383d, "#%##", 1.5], "wrought iron": [0x484c50, "=#=-", 1.4], steel: [0x8fa0ad, "=-=-", 1.25], bronze: [0xa97a35, "%+%*", 1.35], lead: [0x50535f, "::.:", 0.7], silver: [0xc3cbd0, "+:*+", 0.72], gold: [0xe8b93a, "$*$+", 0.66],
  granite: [0x9a8f8c, ":%.'", 0.6], limestone: [0xcfc4a4, ".:. ", 0.76], brick: [0xa84e36, "_|__", 0.66], glass: [0x9fd0cb, "/ / ", 1.25], ice: [0xc4e2ef, "' /.", 1.1], rubber: [0x26272b, "ooOo", 2.1], canvas: [0xe4d9bd, "xXxX", 0.84],
};
/** The liquids: on top, in the middle, deep down; and how much of what lies in them still shows. */
export const POOLS = {
  "sea water": [0x3f95a6, 0x246b82, 0x15445c, 0.5], "fresh water": [0x7cc4d6, 0x4393b4, 0x28688c, 0.6], "olive oil": [0xd0bf4a, 0xa49430, 0x6f6420, 0.55], honey: [0xe5a02f, 0xb8701a, 0x7a440f, 0.4], mercury: [0xe2e8ec, 0xa4afb8, 0x6c7883, 0.12],
};
const WALL = [0x7d8d88, 0x778782, 0x707f7b, 0x697773], FLOOR = [0x6d5136, 0x553e29], POST = [0x7a5a38, code("|!"), 0.7], IRON = [0x7c3f2b, code("@#"), 0.6];

/** `eye`: { x, y } the metres at the lower left corner, `u` metres a character is wide, `v` tall. */
export function drawRoom(grid, eye) {
  const { cols, rows, ch, fg, bg } = grid, { u, v } = eye;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v, x = eye.x + (c + 0.5) * u;
    if (y < 0) { const k = y > -v ? 0 : 1; bg[i] = FLOOR[k]; fg[i] = scaleColor(FLOOR[k], 0.7); ch[i] = Math.floor(x / 0.8) !== Math.floor((x - u) / 0.8) ? 124 : 32; continue; }
    const row = Math.floor(y / 0.42), col = Math.floor((x + (row & 1) * 0.55) / 1.1), edge = Math.floor(y / 0.42) !== Math.floor((y - v) / 0.42); bg[i] = scaleColor(WALL[Math.min(3, Math.floor(y / 1.6))], 0.96 + 0.1 * hash(col, row)); fg[i] = scaleColor(bg[i], 0.82); ch[i] = edge ? 95 : 32;
  }
}
/** A jar that stands on the floor: from `x0` to `x1`, filled up to `level`, its rim at `rim`. */
export function drawJar(grid, eye, x0, x1, level, rim, pool, time) {
  const { cols, rows, ch, fg, bg } = grid, { u, v } = eye, [top, mid, deep] = POOLS[pool], a = Math.round((x0 - eye.x) / u), b = Math.round((x1 - eye.x) / u) - 1;
  for (let r = 0; r < rows; r++) {
    const y = eye.y + (rows - r - 0.5) * v; if (y < 0 || y > rim) continue;
    for (let c = Math.max(0, a); c <= Math.min(cols - 1, b); c++) {
      const i = r * cols + c; if (c === a || c === b) { ch[i] = 124; fg[i] = 0xdcefee; bg[i] = mixColor(bg[i], 0xbfdcdc, 0.35); continue; } if (y > level) { bg[i] = mixColor(bg[i], 0xbfdcdc, 0.08); continue; }
      const d = level - y, part = d / level; bg[i] = d < v ? top : part < 0.5 ? mixColor(top, mid, Math.min(1, Math.floor(part * 8) / 4 + 0.25)) : mixColor(mid, deep, Math.floor((part - 0.5) * 8) / 4); ch[i] = d < v ? 126 : hash(c + Math.floor(time * 2), r) < 0.03 ? 45 : 32; fg[i] = mixColor(bg[i], 0xffffff, d < v ? 0.6 : 0.2);
    }
  }
}

const at = { x: 0, y: 0, angle: 0 };
function over(grid, eye, b, s, grow, paint) {
  const { cols, rows } = grid, { u, v } = eye, cos = Math.cos(at.angle), sin = Math.sin(at.angle), p = s.points; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const see = (lx, ly, r) => { const rx = lx - b.cx, ry = ly - b.cy, x = at.x + rx * cos - ry * sin, y = at.y + rx * sin + ry * cos; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  if (!p) see(s.x || 0, s.y || 0, s.radius + grow); else for (let k = 0; k < p.length; k += 2) see(p[k], p[k + 1], grow);
  const c0 = Math.max(0, Math.floor((x0 - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x1 - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (y1 - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 - eye.y) / v));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const x = eye.x + (c + 0.5) * u, y = eye.y + (rows - r - 0.5) * v, rx = x - at.x, ry = y - at.y, lx = b.cx + rx * cos + ry * sin, ly = b.cy - rx * sin + ry * cos; let inside = true;
    if (!p) inside = (lx - (s.x || 0)) ** 2 + (ly - (s.y || 0)) ** 2 <= (s.radius + grow) ** 2;
    else for (let k = 0, n = p.length; k < n; k += 2) { const ex = p[(k + 2) % n] - p[k], ey = p[(k + 3) % n] - p[k + 1]; if ((lx - p[k]) * ey - (ly - p[k + 1]) * ex > grow * Math.sqrt(ex * ex + ey * ey)) { inside = false; break; } }
    if (inside) paint(r * cols + c, x, y, lx, ly);
  }
}
/** One thing, `seen` from `solids.at`; `pool` and `level` where it lies in a jar. */
export function drawThing(grid, eye, b, seen, pool, level) {
  const { ch, fg, bg } = grid, { u, v } = eye, kind = b.data && b.data.kind; at.x = seen.x; at.y = seen.y; at.angle = seen.angle;
  for (const s of b.shapes) {
    const look = kind === "ball" || kind === "weight" ? IRON : kind === "post" ? POST : LOOKS[s.stuff] || IRON, color = look[0], marks = typeof look[1] === "string" ? code(look[1]) : look[1], ink = scaleColor(color, look[2]);
    // (what is thinner than a character would be lost between two of them)
    over(grid, eye, b, s, Math.max(0, Math.min(u, v) * 0.25), (i, x, y, lx, ly) => {
      const a = Math.floor(lx / u + 1000), q = Math.floor(ly / v + 1000), worn = s.worn > 0 && hash(a, q) < 0.25; bg[i] = scaleColor(color, 0.92 + 0.16 * hash(a, q)); fg[i] = worn ? 0x120d09 : ink; ch[i] = worn ? 47 : marks[(a + q * 3) % marks.length];
      if (pool && y < level) { const P = POOLS[pool], sea = (level - y) / level < 0.5 ? P[1] : P[2]; bg[i] = mixColor(sea, bg[i], P[3]); fg[i] = mixColor(sea, fg[i], P[3]); }
    });
  }
}
/** A plank on two trestles that bends under its load by `sag` metres, and the weight on it, `size` metres big. */
export function drawBent(grid, eye, x, y, long, thick, sag, stuff, size) {
  const { cols, rows, ch, fg, bg } = grid, { u, v } = eye, look = LOOKS[stuff], marks = code(look[1]), ink = scaleColor(look[0], look[2]), down = (d) => sag * (1 - Math.min(1, (d / (long / 2)) ** 2));
  for (let c = Math.max(0, Math.floor((x - long / 2 - eye.x) / u)); c < Math.min(cols, Math.ceil((x + long / 2 - eye.x) / u)); c++) {
    const d = eye.x + (c + 0.5) * u - x; if (Math.abs(d) > long / 2) continue; const top = y + thick - down(d), r0 = Math.max(0, Math.round(rows - (top - eye.y) / v)), n = Math.max(1, Math.round(thick / v));
    for (let r = r0; r < Math.min(rows, r0 + n); r++) { const i = r * cols + c; bg[i] = scaleColor(look[0], 0.92 + 0.16 * hash(c, r)); fg[i] = ink; ch[i] = marks[(c + r * 3) % marks.length]; }
    if (Math.abs(d) <= size / 2) { const base = y + thick - down(0), b0 = Math.round(rows - (base - eye.y) / v), tall = Math.max(1, Math.round(size / v)); for (let r = Math.max(0, b0 - tall); r < b0; r++) { const i = r * cols + c; bg[i] = scaleColor(IRON[0], 0.92 + 0.16 * hash(c, r)); fg[i] = scaleColor(IRON[0], IRON[2]); ch[i] = IRON[1][(c + r) % 2]; } }
  }
}
