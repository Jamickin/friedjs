// A meadow seen from the side, and a robin as round as they come, painted flat: every character its ink and the colour behind it, no light anywhere
// in here. fried-relief makes the robin round from its outline and lights it.
import { mixColor, litColor, TRANSPARENT } from "../../addons/fried-grid.js";

const hash = (x, y = 0, k = 0) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974711)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const C = { back: 0x9a8468, wing: 0x7c6650, breast: 0xe87838, belly: 0xf0e8d4, beak: 0xe0a840, eye: 0x181410, shine: 0xffffff, leg: 0xc07848 };
const within = (x, y, cx, cy, rx, ry, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), u = ((x - cx) * c + (y - cy) * s) / rx, v = ((y - cy) * c - (x - cx) * s) / ry; return u * u + v * v < 1; };

// What of the robin is at (x, y), its body one wide, y up, looking to the right. null: nothing.
function robin(x, y) {
  if (within(x, y, 0.56, 0.36, 0.13, 0.16)) return within(x, y, 0.61, 0.43, 0.055, 0.07) ? "shine" : "eye";
  if (x > 0.9 && x < 1.32 && Math.abs(y - 0.2) < (1.32 - x) * 0.42) return "beak";
  const body = x * x + y * y < 1;
  if (body && within(x, y, -0.3, -0.06, 0.52, 0.34, -0.35)) return "wing";
  if (body) return within(x, y, 0.62, 0, 0.62, 0.72, 0.2) ? "breast" : within(x, y, 0.2, -0.9, 0.95, 0.62) ? "belly" : "back";
  if (x < -0.7 && x > -1.5 && Math.abs(y - 0.12 - (x + 0.8) * -0.35) < 0.17) return "wing";                              // its tail
  return null;
}
const FEATHER = { back: [" ", "`", ",", " ", "'", " "], wing: ["-", "=", "-", "_", "-"], breast: [" ", "v", " ", "'", " ", "v"], belly: [" ", " ", ".", " ", "'"], beak: [" "], eye: [" "], shine: [" "] };

/** Paints the robin into `grid`, which is cleared, its middle in the grid's middle, `r` characters from there to its side, turned by `turn` (radians). */
export function paintRobin(grid, r, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), mx = (grid.cols - 1) / 2, my = (grid.rows - 1) / 2; grid.clear(" ", 0, TRANSPARENT);
  for (let v = 0, i = 0; v < grid.rows; v++) for (let u = 0; u < grid.cols; u++, i++) {
    const x = (u - mx) / r, y = (my - v) * 2 / r, X = x * c + y * s, Y = y * c - x * s, part = robin(X, Y); if (!part) continue;
    // (The feathers go with it when it turns.)
    const k = hash(Math.round(X * r), Math.round(Y * r / 2), 3), row = FEATHER[part], own = mixColor(C[part], 0x201408, part === "wing" ? (Math.round(Y * r / 2) & 1) * 0.1 : 0);
    grid.ch[i] = row[Math.floor(k * row.length)].charCodeAt(0); grid.fg[i] = mixColor(own, k < 0.5 ? 0x281808 : 0xfff4dc, 0.34); grid.bg[i] = own;
  }
  return grid;
}

// A red sun in a blue sky, and no purple: what red and blue both have over green is taken from both.
const calm = (c) => { const r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255, p = Math.min(r - g, b - g); return p > 0 ? r - p << 16 | g << 8 | b - p : c; };
/** The meadow in an hour's light: sky, hills, grass; and the legs of whoever stands. `ground`: the row the grass begins on. level: the light on what looks at us. bare: characters alone, so the air stays empty. */
export function paintMeadow(grid, ground, { sky, level, bare = false }) {
  const { cols, rows } = grid, top = calm(litColor(0x5c9cd8, ...sky)), low = calm(litColor(0xc4dce8, ...sky)), far = (x, a, b, k) => Math.round(ground - a - Math.sin(x / b + k) * a * 0.55 - Math.sin(x / b * 2.3 + k * 2) * a * 0.2);
  for (let x = 0; x < cols; x++) {
    const h1 = far(x, ground * 0.2, 19, 1), h2 = far(x, ground * 0.09, 13, 4);
    for (let y = 0; y < rows; y++) {
      if (bare && y < ground) { grid.set(x, y, y === h2 || y === h1 ? "-" : " ", litColor(y === h2 ? 0x7ca468 : 0x94b4a0, ...level), TRANSPARENT); continue; }
      const i = y * cols + x, t = hash(x, y, 1); let c, ch = " ";
      if (y >= ground) { c = mixColor(0x6a9a44, 0x486c30, Math.min(1, (y - ground) / 7)); ch = t < 0.3 ? "," : t < 0.42 ? "'" : t < 0.5 ? "\"" : " "; if (t > 0.985) { grid.set(x, y, "*", litColor(0xf8f0c8, ...level), litColor(c, ...level)); continue; } }
      else if (y >= h2) { c = 0x7ca468; ch = t < 0.12 ? "^" : " "; } else if (y >= h1) { c = 0x94b4a0; ch = t < 0.06 ? "^" : " "; }
      else { grid.set(x, y, " ", 0, mixColor(top, low, Math.round(Math.min(1, y / (ground * 0.85)) * 6) / 6)); continue; }
      c = litColor(c, ...level); grid.ch[i] = ch.charCodeAt(0); grid.fg[i] = mixColor(c, 0x182010, 0.3); grid.bg[i] = c;
    }
  }
  return grid;
}
export function paintLegs(grid, x, from, ground, level) { for (const d of [-2, 2]) { for (let y = from; y <= ground; y++) grid.set(x + d, y, "|", litColor(0x4a2410, ...level), litColor(C.leg, ...level)); grid.set(x + d + 1, ground, "_", litColor(0x4a2410, ...level), litColor(C.leg, ...level)); } }
/** Lays a picture on the grid, its left top corner at (x, y): only what is the thing's own. */
export function lay(grid, picture, own, x, y) {
  for (let v = 0, i = 0; v < picture.rows; v++) for (let u = 0; u < picture.cols; u++, i++) { const p = x + u, q = y + v; if (!own[i] || p < 0 || q < 0 || p >= grid.cols || q >= grid.rows) continue; const j = q * grid.cols + p; grid.ch[j] = picture.ch[i]; grid.fg[j] = picture.fg[i]; grid.bg[j] = picture.bg[i]; }
}
