// Draws it: mud, a pond and grass from the side, what lies in them, and the water over it.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0x2f5f9e, 0x3f78b4, 0x5a93c6, 0x7bb0d6, 0x93c1da], DUST = code(".:*o"), WATER = 0x1d5f8a, FOAM = 0xd8f0fa, WAVE = code("~-~_");
const GROUND = {
  mud: { top: code("~=~-"), deep: code("o. ~"), ink: [0xc08a52, 0xa06f3e], under: [0x6a4524, 0x5a3a1e, 0x4a2f18] },
  bed: { top: code(".:.,"), deep: code(". : "), ink: [0xd8c48c, 0xb09a68], under: [0x8a7448, 0x74603a, 0x5e4d2e] },
  grass: { top: code("\"';,"), deep: code(".:, "), ink: [0x9fd35a, 0x7fb84a], under: [0x3f6a2a, 0x5a4326, 0x4a3720] },
};
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `eye`: { x, y: metres at the left and bottom edge, u: metres a character is wide }; `aspect`: how much taller than wide one is; `land`: { height(x), kind(x) }. */
export function drawLand(grid, eye, aspect, land) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect;
  for (let c = 0; c < cols; c++) {
    const x = eye.x + (c + 0.5) * u, h = land.height(x), g = GROUND[land.kind(x)];
    for (let r = 0; r < rows; r++) {
      const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v, down = Math.floor((h - y) / v);
      if (down < 0) { const band = Math.min(4, Math.floor((r / rows) * 6)), cloud = r > 1 && r < rows * 0.5 && hash((c + r * 3) >> 4, r >> 1) > 0.93 && hash(c >> 1, r) > 0.3; bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.35) : SKY[band]; ch[i] = cloud && hash(c, r) > 0.6 ? 126 : 32; fg[i] = 0xffffff; continue; }
      const layer = Math.min(2, down >> 1), n = Math.floor(hash(c, down) * 4); ch[i] = down ? g.deep[n] : g.top[n]; bg[i] = g.under[layer]; fg[i] = down ? mixColor(g.ink[1], bg[i], 0.5) : g.ink[0];
    }
  }
}
/** Over everything that is under it. The line on top goes on by whole characters. `thick`: 1 is water, more is darker. */
export function drawWater(grid, eye, aspect, land, level, time, thick) {
  const { cols, rows, ch, fg, bg } = grid, v = eye.u * aspect, color = mixColor(WATER, 0x5a5f66, Math.max(0, Math.min(1, (thick - 1) / 2))), much = Math.max(0.3, Math.min(0.75, 0.35 + thick * 0.15)), top = Math.floor(rows - (level - eye.y) / v);
  for (let c = 0; c < cols; c++) {
    const x = eye.x + (c + 0.5) * eye.u; if (land.height(x) > level) continue;
    for (let r = Math.max(0, top); r < rows; r++) { const y = eye.y + (rows - r - 0.5) * v, i = r * cols + c; if (y < land.height(x)) break; bg[i] = mixColor(bg[i], color, much); fg[i] = mixColor(fg[i], color, much * 0.7); if (r === top) { ch[i] = WAVE[(c + Math.floor(time * 4)) & 3]; fg[i] = FOAM; } }
  }
}

const LOOK = { ball: 0xf0843c, crate: 0xc98d4e, cork: 0xe8d9a8, stone: 0x8a929c };
/** One of them, `r` metres from its middle to its side. One that sleeps is darker, and has its eyes shut. */
export function drawThing(grid, eye, aspect, id, x0, y0, r, angle, asleep) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect, cos = Math.cos(angle), sin = Math.sin(angle), far = r * (id === "crate" ? 1.45 : 1.05), c0 = Math.max(0, Math.floor((x0 - far - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x0 + far - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (y0 + far - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 - far - eye.y) / v)), base = asleep ? scaleColor(LOOK[id], 0.55) : LOOK[id];
  for (let row = r0; row <= r1; row++) for (let c = c0; c <= c1; c++) {
    const x = (eye.x + (c + 0.5) * u - x0) / r, y = (eye.y + (rows - row - 0.5) * v - y0) / r, a = x * cos + y * sin, o = y * cos - x * sin, i = row * cols + c;
    if (id === "crate") { if (Math.abs(a) > 1 || Math.abs(o) > 1) continue; const rim = Math.max(Math.abs(a), Math.abs(o)) > 0.72, cross = Math.abs(a - o) < 0.22; bg[i] = rim ? scaleColor(base, 0.75) : cross ? scaleColor(base, 0.86) : base; ch[i] = rim ? 35 : cross ? 47 : 61; fg[i] = scaleColor(base, 0.55); continue; }
    const d = x * x + y * y; if (d > 1) continue; const light = Math.max(0, Math.min(1, 0.6 - x * 0.3 + y * 0.4)); bg[i] = scaleColor(base, 0.7 + 0.4 * Math.floor(light * 4) / 4); ch[i] = id === "stone" ? (hash(Math.floor(a * 5), Math.floor(o * 5)) > 0.6 ? 58 : 32) : id === "cork" ? (hash(Math.floor(a * 4), Math.floor(o * 4)) > 0.5 ? 46 : 32) : 32; fg[i] = scaleColor(base, 0.5);
    if (id === "ball") { const e = Math.min((a - 0.34) ** 2, (a + 0.34) ** 2) + (o - 0.2) ** 2 * (asleep ? 9 : 1); if (e < 0.05) { bg[i] = asleep ? 0x3a1c0a : 0xfff8ea; ch[i] = 32; } else if (o < -0.25 && o > -0.6 && a * a < 0.12) { bg[i] = 0x3a1c0a; ch[i] = 32; } }
  }
}
export function drawDrops(grid, eye, aspect, list) {
  for (const p of list) if (p.left > 0) { const c = Math.floor((p.x - eye.x) / eye.u), r = Math.floor(grid.rows - (p.y - eye.y) / (eye.u * aspect)); if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows) { const i = r * grid.cols + c; grid.ch[i] = DUST[Math.min(3, Math.floor(p.left * 6))]; grid.fg[i] = p.color; } }
}
