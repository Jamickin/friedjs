// Draws it: a field seen from the side, who throws, the ways of the last throws as dots, and what is in the air, larger than it is so that it can be seen how it lies.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0x2f5f9e, 0x3f78b4, 0x5a93c6, 0x7bb0d6, 0x86b8d6, 0x93c1da], TOPS = code("\"';,"), DEEP = code(".:, "), GRASS = [0x3f6a2a, 0x36521f, 0x5a4326, 0x4a3720], INK = [0x9fd35a, 0x7fb84a, 0x5f9038];
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `eye`: { x, y: metres at the left and at the bottom edge, u: metres a character is wide }; `aspect`: how much taller than wide one is; `mark`: a post every so many metres. */
export function drawField(grid, eye, aspect, mark) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect, tall = rows * v + eye.y;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v, col = Math.floor(eye.x / u + c + 0.5);
    if (y > 0) {
      const band = Math.max(0, Math.min(5, 5 - Math.floor((y / tall) * 6))), cloud = r > 1 && hash((c + r * 3) >> 4, r >> 1) > 0.93 && hash(c >> 1, r) > 0.3;
      bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.35) : SKY[band]; ch[i] = cloud && hash(c, r) > 0.6 ? 126 : 32; fg[i] = 0xffffff; continue;
    }
    const down = Math.floor(-y / v), layer = Math.min(3, down >> 1), n = hash(col, down); ch[i] = down === 0 ? TOPS[Math.floor(n * 4)] : DEEP[Math.floor(n * 4)]; fg[i] = INK[Math.min(2, layer)]; bg[i] = GRASS[layer]; if (down) fg[i] = mixColor(fg[i], bg[i], 0.5);
  }
  for (let m = Math.ceil(eye.x / mark) * mark; ; m += mark) { const c = Math.floor((m - eye.x) / u), r = Math.floor(rows + eye.y / v); if (c >= cols) break; if (c >= 0 && r < rows) { ch[r * cols + c] = 124; fg[r * cols + c] = 0xffffff; } }
}
const cell = (grid, eye, aspect, x, y) => { const c = Math.floor((x - eye.x) / eye.u), r = Math.floor(grid.rows - (y - eye.y) / (eye.u * aspect)); return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows ? r * grid.cols + c : -1; };
/** The way of a throw: a dot in every character it went through. `strong`: the newest. */
export function drawWay(grid, eye, aspect, way, color, strong) {
  for (let k = 0; k + 1 < way.length; k += 2) { const i = cell(grid, eye, aspect, way[k], way[k + 1]); if (i >= 0) { grid.ch[i] = strong ? 111 : 46; grid.fg[i] = strong ? mixColor(color, 0xffffff, 0.35) : scaleColor(color, 0.75); grid.bg[i] = mixColor(grid.bg[i], color, strong ? 0.5 : 0.22); } }
}
/** A post where it came down. */
export function drawFlag(grid, eye, aspect, x, color, tall) {
  const at = cell(grid, eye, aspect, x, 0.01), g = Math.floor(grid.rows + eye.y / (eye.u * aspect)) - 1; if (at < 0) return;
  for (let r = g; r > g - tall; r--) if (r >= 0) { const i = r * grid.cols + (at % grid.cols); grid.ch[i] = 32; grid.bg[i] = scaleColor(color, 0.7); }
}

// Every character round (x0, y0), turned by an angle: `paint(along, off)` says what is there as [character, ink, ground], in parts of `size`, or nothing.
function stamp(grid, eye, aspect, x0, y0, size, angle, paint) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect, cos = Math.cos(angle), sin = Math.sin(angle), c0 = Math.max(0, Math.floor((x0 - 1.3 * size - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x0 + 1.3 * size - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (y0 + 1.3 * size - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 - 1.3 * size - eye.y) / v));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const x = (eye.x + (c + 0.5) * u - x0) / size, y = (eye.y + (rows - r - 0.5) * v - y0) / size, what = paint(x * cos + y * sin, y * cos - x * sin, u / size, v / size); if (what) { const i = r * cols + c; ch[i] = what[0]; fg[i] = what[1]; bg[i] = what[2]; } }
}
const SKIN = [32, 0, 0xc98a5e], SHIRT = [58, 0x9a4a3a, 0xc4603f], LEGS = [47, 0x2a3040, 0x3c4660], HAIR = [32, 0, 0x2a1a10];
/** Who throws: 1.8 m tall, or as small as can still be seen. `arm`: where the hand points, an angle. */
export function drawThrower(grid, eye, aspect, arm) {
  const tall = Math.max(1.8, eye.u * 7), k = tall / 1.8, ax = Math.cos(arm), ay = Math.sin(arm);
  stamp(grid, eye, aspect, -0.55 * k, 0.9 * k, 1.1 * k, 0, (x, y, u) => {
    const hx = x, hy = y + 0; const head = Math.hypot(hx, hy - 0.68); if (head < 0.13 + u * 0.3) return hy > 0.75 || hx < -0.08 ? HAIR : SKIN;
    const along = x * ax + (y - 0.4) * ay, off = Math.abs((y - 0.4) * ax - x * ay); if (along > 0.05 && along < 0.55 && off < Math.max(0.05, u * 0.6)) return SKIN;
    if (Math.abs(x) < 0.14 + u * 0.2 && y > -0.05 && y < 0.55) return SHIRT; if (y <= -0.05 && y > -0.82 && Math.abs(Math.abs(x) - 0.08 - (-0.05 - y) * 0.12) < Math.max(0.07, u * 0.55)) return LEGS; return null;
  });
}
const BRICK = [35, 0x7a2f20, 0xb5533a], EDGE = [61, 0xd98a6c, 0x8e3b28], LEATHER = [32, 0, 0xf2efe6], PATCH = [32, 0, 0x2a2a30], PAPER = [45, 0xb9c4cf, 0xf6f8fa], FOLD = [47, 0x8fa0b0, 0xcfd8e0], NOSE = [62, 0xffffff, 0xd8483a];
/** One of the four, `size` metres from its middle to its rim as it is drawn. `turned`: how far its whirl has brought it, so that the spin of a disc can be seen from its edge. */
export function drawThing(grid, eye, aspect, id, x, y, size, angle, turned) {
  if (id === "brick") return stamp(grid, eye, aspect, x, y, size, angle, (a, o) => (Math.abs(a) < 0.95 && Math.abs(o) < 0.5 ? (Math.abs(a) > 0.7 ? EDGE : BRICK) : null));
  if (id === "ball") return stamp(grid, eye, aspect, x, y, size, angle, (a, o) => { const d = a * a + o * o; if (d > 0.8) return null; return (a - 0.35) ** 2 + o * o < 0.09 || (a + 0.45) ** 2 + (o - 0.4) ** 2 < 0.07 || (a + 0.3) ** 2 + (o + 0.5) ** 2 < 0.07 ? PATCH : LEATHER; });
  if (id === "disc") return stamp(grid, eye, aspect, x, y, size, angle, (a, o, u, v) => { const thin = Math.max(0.17, 0.5 * Math.min(1, u + v * 0.5)); if (Math.abs(a) > 1.1 || Math.abs(o) > thin * (1.15 - Math.abs(a) * 0.4)) return null; const lit = (Math.floor((a + 4) * 2 - turned) & 1) === 0; return Math.abs(a) > 0.92 ? [32, 0, 0xfff2d8] : [lit ? 61 : 45, 0xfff2d8, lit ? 0xf0843c : 0xd0602a]; });
  return stamp(grid, eye, aspect, x, y, size, angle, (a, o, u, v) => {
    const thin = Math.max(0.09, v * 0.5); if (a > 0.86 && a < 1.2 && Math.abs(o) < thin) return NOSE; if (a > -1 && a <= 0.86 && Math.abs(o) < thin) return PAPER;
    return a > -1.05 && a < -0.55 && o > 0 && o < (-0.45 - a) * 1.2 ? FOLD : null;
  });
}

/** The same one from close by, in a window of its own: how it lies, and the air that comes at it. `way`: which way it flies; `fast`: m/s; `time` in seconds: the streaks go in steps. */
export function drawClose(grid, aspect, box, id, angle, way, fast, time, turned) {
  const { cols, ch, fg, bg } = grid, { x, y, w, h } = box, cos = Math.cos(way), sin = Math.sin(way), run = Math.floor(time * 15) * Math.min(3, fast * 0.12);
  for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) {
    const i = r * cols + c, a = c - x - w / 2, o = -(r - y - h / 2) * aspect, edge = r === y || r === y + h - 1 || c === x || c === x + w - 1, along = a * cos + o * sin, off = Math.floor((o * cos - a * sin) / (aspect * 1.6)), n = Math.floor((along + run + off * 7) / 3);
    bg[i] = edge ? 0x0e1c30 : 0x1b3a5e; ch[i] = !edge && fast > 0.5 && ((off * 5 + n) % 7 + 7) % 7 === 0 ? (Math.abs(sin) < 0.38 ? 45 : Math.abs(cos) < 0.38 ? 124 : sin * cos > 0 ? 47 : 92) : 32; fg[i] = 0x7fb2dc;
  }
  drawThing(grid, { x: 0, y: 0, u: 1 }, aspect, id, x + w / 2, (grid.rows - y - h / 2) * aspect, h * aspect * 0.36, angle, turned);
}
