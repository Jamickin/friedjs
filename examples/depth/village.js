// A few houses by a brook, seen from above and painted flat: every cell gets its character, its ink, the colour behind it,
// and how high what is in it stands, in rows. No light anywhere in here: fried-light's paint() does that from the heights.
import { mixColor } from "../../addons/fried-grid.js";
import { fillEllipse } from "../../addons/fried-raster.js";

const hash = (x, y = 0, k = 0) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974711)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const soft = (x, y, s, k) => { const u = x / s, v = (y * 2) / s, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (t) => t * t * (3 - 2 * t); return (hash(i, j, k) * (1 - q(f)) + hash(i + 1, j, k) * q(f)) * (1 - q(g)) + (hash(i, j + 1, k) * (1 - q(f)) + hash(i + 1, j + 1, k) * q(f)) * q(g); };
const pick = (row, t) => row[Math.min(row.length - 1, Math.floor(t * row.length))];

/** The part of the world everything stands in, in characters. Grass and trees go on round it. */
export const WIDE = 68, TALL = 58;
const GRASS = [" ", " ", " ", ".", ",", "'", " ", "\"", "v"], DUST = [" ", " ", ".", " ", ":", " ", ","], LEAF = ["%", "&", "8", "o", "&", "@"], NEEDLE = ["^", "A", "^", "/", "\\"], STRAW = ["/", "/", ":", "%"], STRAWR = ["\\", "\\", ":", "%"], TILE = ["u", "_", "u", "-"], BLOCK = ["o", "0", "O", " ", "o"];
const C = { grass: 0x58883c, grass2: 0x76983e, path: 0xb89a68, water: 0x4488b8, bank: 0xa08a58, leaf: 0x3e8440, leaf2: 0x68a044, needle: 0x2c7058, trunk: 0x7a5232, wall: 0xd0ac7c, stone: 0xa09c94, straw: 0xd0a850, tile: 0xb45c44, slate: 0x6c7c94, wood: 0x8a5c38 };

// The way through the village, as points its people walk along.
const WAY = [[33, 60], [33, 47], [30, 40], [31, 33], [36, 27], [35, 20], [31, 14], [31, -4]], BRANCH = [[31, 34], [20, 32], [13, 30]], TO = [[35, 24], [44, 22], [50, 21]];
const nearest = (pts, x, y) => { let best = 99; for (let k = 1; k < pts.length; k++) { const [ax, ay] = pts[k - 1], dx = (pts[k][0] - ax) / 2, dy = pts[k][1] - ay, px = (x - ax) / 2, py = y - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(px - dx * t, py - dy * t)); } return best; };
const brook = (y) => 64 + 3 * Math.sin(y / 9 + 1) + 1.5 * Math.sin(y / 3.7);

// [x, y of the foot, half width, needles, a number of its own]
const TREES = [[7, 9, 4.6, 0, 0.2], [15, 7, 4, 1, 0.5], [22, 10, 4.4, 0, 0.8], [47, 8, 4.8, 0, 0.4], [41, 11, 3.6, 1, 0.1], [4, 21, 3.6, 1, 0.7], [7, 48, 4.6, 0, 0.6], [15, 52, 4, 1, 0.3], [22, 48, 3.8, 0, 0.9], [44, 50, 4.8, 0, 0.3], [56, 53, 3.8, 1, 0.8], [41, 57, 3.6, 0, 0.5], [46, 32, 3.4, 0, 0.7]];
const far = (x, y, put) => { for (let j = Math.floor(y[0] / 6); j <= Math.ceil(y[1] / 6) + 1; j++) for (let i = Math.floor(x[0] / 11) - 1; i <= Math.ceil(x[1] / 11) + 1; i++) { const u = Math.round((i + hash(i, j, 41) * 0.8) * 11), v = Math.round((j + hash(i, j, 42) * 0.8) * 6); if ((u > -6 && u < WIDE + 5 && v > -1 && v < TALL + 5) || Math.abs(u - brook(v)) < 9 || nearest(WAY, u, v) < 4 || hash(i, j, 43) > 0.7) continue; put([u, v, 3.4 + hash(i, j, 44) * 1.5, hash(i, j, 45) < 0.4 ? 1 : 0, hash(i, j, 46)]); } };

/** Lamps by night, in the world's characters: the post by the well, and what falls out of the windows, on the ground before each. */
export const LAMPS = [{ id: "post", x: 27.5, y: 26.5, h: 4.4, radius: 15, color: 0xffbc78, power: 1.05 }, ...[[17.5, 30.6], [53.5, 21.6], [53.5, 44.6]].map(([x, y], k) => ({ id: "window" + k, x, y, h: 2, radius: 7, color: 0xffb060, power: 0.7 }))];

/** Paints the part of the world whose top left corner is `at` into `grid`, and how high it all stands, and where, into `light` (a fried-light
 *  lighting, or anything with a `height`: heights alone will do). */
export function paintVillage(grid, light, at = { x: 0, y: 0 }) {
  const { cols, rows } = grid, { height } = light, X = at.x, Y = at.y;
  // (What is being drawn stands on this row, takes so much ground, and is a wall or not.)
  let foot = null, deep = 0, upright = 0; const on = (row, d, u = 0) => { foot = row; deep = d; upright = u; };
  function put(x, y, ch, fg, bg, h = null) { x = Math.round(x) - X; y = Math.round(y) - Y; if (x < 0 || y < 0 || x >= cols || y >= rows) return; const i = y * cols + x; grid.ch[i] = ch.codePointAt(0); grid.fg[i] = fg; if (bg !== null) grid.bg[i] = bg; if (h !== null) { height[i] = h; if (light.stands) light.stands(i, foot === null ? 0 : Math.max(0, foot - y - Y), deep, upright); } }
  // A cell of a material: its colour behind, and a character in a shade of it.
  const mat = (x, y, row, c, h, k = 0) => { const t = hash(x, y, 7 + k); put(x, y, pick(row, t), mixColor(c, t < 0.5 ? 0xfff0c0 : 0x201810, 0.28), c, h); };
  const text = (x, y, s, fg, h = null) => { [...s].forEach((ch, k) => { if (ch !== " ") put(x + k, y, ch, fg, null, h); }); };

  for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) {
    const x = u + X, y = v + Y, m = soft(x + 90, y + 90, 15, 1), wet = Math.abs(x - brook(y)) + hash(x, y, 9) * 0.8;
    if (wet < 4.4) { const w = hash(x, y >> 1, 3); put(x, y, w > 0.8 ? "~" : w > 0.7 ? "-" : " ", 0xa8d4e8, mixColor(C.water, 0x2c6494, soft(x, y, 7, 2)), -0.4); continue; }
    if (wet < 5.6) { mat(x, y, DUST, C.bank, 0); continue; }
    const way = Math.min(nearest(WAY, x, y), nearest(BRANCH, x, y), nearest(TO, x, y)) + hash(x, y, 4) * 0.5;
    if (way < 1.7) { mat(x, y, DUST, mixColor(C.path, 0x9a7c50, m), 0); continue; }
    if (hash(x, y, 5) > 0.992) { put(x, y, "*", pick([0xf8f0c0, 0xf0a0a8, 0xffffff], hash(x, y, 6)), mixColor(C.grass, C.grass2, m), 0); continue; }
    mat(x, y, GRASS, mixColor(C.grass, C.grass2, Math.round((m + hash(x, y, 8) * 0.15) * 8) / 8), 0);
  }

  function tree([x, y, r, needle, k]) {
    on(y, 2);
    for (const j of [0, 1]) for (const i of [0, 1]) put(x + i, y - j, "|", 0x4a3020, C.trunk, 0.8);
    if (needle) { for (let j = 0; j < 7; j++) { const half = Math.round(0.4 + j * r * 0.2); for (let i = -half; i <= half + 1; i++) mat(x + i, y - 8 + j, NEEDLE, mixColor(C.needle, 0x3c8458, k * 0.5 + (j % 2) * 0.35), 5 - Math.abs(i - 0.5) * 0.75 - j * 0.1, 1); } on(null, 0); return; }
    fillEllipse((u, v, a, b) => mat(u, v, LEAF, mixColor(mixColor(C.leaf, C.leaf2, k), C.leaf2, Math.round(soft(u, v, 4, 11) * 3) / 4), 1.4 + 2.8 * Math.sqrt(Math.max(0, 1 - a * a - b * b)), 1), x + 0.5, y - 3.4, r, 2.9); on(null, 0);
  }
  // A house from its top left corner: `up` rows of roof, two or three of wall below it. ridge: "across", or "down" with a side to the left and one to the right.
  function house(x, y, wide, up, color, ridge) {
    on(y + up + 2, 4, 1);
    for (let j = up; j < up + 3; j++) for (let i = 1; i < wide - 1; i++) { const post = i === 1 || i === wide - 2; if (post) put(x + i, y + j, "|", 0x4a3020, C.wood, 1.8); else mat(x + i, y + j, [" ", " ", ".", " ", ":"], C.wall, 1.8); }
    on(y + up + 2, 4);
    for (let j = 0; j <= up; j++) { const pull = ridge === "across" ? Math.max(0, Math.floor((up - j) * 0.5) - 1) : Math.max(0, Math.round((up - 1 - j) * 1.2)); for (let i = pull; i < wide - pull; i++) { const side = Math.abs((i + 0.5) / wide - 0.5) * 2, h = ridge === "across" ? 4.6 - Math.abs(j - 1) * 0.55 : 4.8 - side * 2.4, row = color === C.straw ? (ridge === "down" && i > wide / 2 ? STRAWR : STRAW) : TILE; mat(x + i, y + j, row, mixColor(color, 0x40281c, (j % 2) * 0.1 + hash(x + i, y + j, 12) * 0.16), h); } }
    on(y + up + 2, 4, 1);
    const d = x + Math.round(wide * 0.28); for (let j = up + 1; j < up + 3; j++) { put(d, y + j, "[", 0xc08848, 0x5a3820, 1.8); put(d + 1, y + j, " ", 0, 0x3c2414, 1.8); put(d + 2, y + j, " ", 0, 0x3c2414, 1.8); put(d + 3, y + j, "]", 0xc08848, 0x5a3820, 1.8); }
    const w = x + Math.round(wide * 0.66); for (let i = 0; i < 3; i++) put(w + i, y + up + 1, "[+]"[i], 0xf0d8a0, 0x506878, 1.8);
    on(null, 0);
  }
  const wall = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; mat(Math.round(x), Math.round(y), BLOCK, mixColor(C.stone, 0x787068, hash(k, y0, 13) * 0.5), 1.3); if (x0 === x1) mat(Math.round(x) + 1, Math.round(y), BLOCK, mixColor(C.stone, 0x787068, hash(k, x0, 14) * 0.5), 1.3); } };

  far([X, X + cols], [Y, Y + rows], (t) => { if (t[1] <= TALL) tree(t); });
  for (const t of TREES) if (t[1] < 14) tree(t);
  house(41, 13, 16, 5, C.tile, "across"); tree(TREES[5]); house(5, 21, 17, 6, C.straw, "down");
  // A garden behind a low wall, with cabbages.
  wall(3, 36, 21, 36); wall(3, 36, 3, 43); wall(21, 36, 24, 43); wall(3, 43, 14, 43); wall(19, 43, 24, 43);
  for (let j = 38; j < 42; j++) for (let i = 6; i < 20; i++) if (j % 2 === 0) mat(i, j, i % 3 === 0 ? ["@", "0"] : [" ", "."], i % 3 === 0 ? 0x88b858 : 0x7a5838, i % 3 === 0 ? 0.6 : 0.1); else mat(i, j, DUST, 0x7a5838, 0);
  // The well, and a lamp on its post.
  fillEllipse((u, v, a, b) => { if (a * a + b * b > 0.4) mat(u, v, BLOCK, C.stone, 1.2); else put(u, v, "~", 0x78b0d0, 0x24506c, -0.5); }, 24.5, 28.5, 3.6, 1.7);
  on(28, 1); text(27, 28, "|", 0xd0a060, 0.6); text(27, 27, "|", 0xd0a060, 0.6); text(27, 26, "|", 0xd0a060, 0.6); put(27, 25, "o", 0xffe0a0, 0x6a4a20, null); put(26, 25, "(", 0xd0a060, null); put(28, 25, ")", 0xd0a060, null); on(null, 0);
  for (const t of TREES) if (t[1] >= 14 && t[1] < 40 && t !== TREES[5]) tree(t);
  house(41, 36, 16, 5, C.slate, "across");
  for (const t of TREES) if (t[1] >= 40) tree(t);
  far([X, X + cols], [Y, Y + rows], (t) => { if (t[1] > TALL) tree(t); });
}

const WINDOWS = [[16, 28], [52, 19], [52, 42]];
/** Light behind the windows: painted after the light, since it shines by itself. */
export function lightWindows(grid, at = { x: 0, y: 0 }) { for (const [x, y] of WINDOWS) for (let i = 0; i < 3; i++) { const u = x + i - at.x, v = y - at.y; if (u >= 0 && v >= 0 && u < grid.cols && v < grid.rows) { grid.bg[v * grid.cols + u] = 0xf0b048; grid.fg[v * grid.cols + u] = 0x6a3c18; } } }

const long = WAY.slice(1).map(([x, y], k) => Math.hypot((x - WAY[k][0]) / 2, y - WAY[k][1])), all = long.reduce((a, b) => a + b, 0);
/** Where somebody is who has walked `d` rows along the way (it goes round and round), in whole characters. */
export function onTheWay(d) { d = ((d % (all * 2)) + all * 2) % (all * 2); if (d > all) d = all * 2 - d; for (let k = 0; k < long.length; k++) { if (d <= long[k]) { const t = d / long[k]; return { x: Math.round(WAY[k][0] + (WAY[k + 1][0] - WAY[k][0]) * t), y: Math.round(WAY[k][1] + (WAY[k + 1][1] - WAY[k][1]) * t) }; } d -= long[k]; } return { x: WAY[0][0], y: WAY[0][1] }; }
export const PEOPLE = [{ coat: 0xd84c3c, from: 38, pace: 1.1 }, { coat: 0x3c70c8, from: 70, pace: -0.8 }, { coat: 0xe8c040, from: 12, pace: 0.7 }];
/** Somebody three characters wide and three high, standing at x, y, and how high they stand. */
export function paintPerson(grid, light, { x, y }, coat, step, at = { x: 0, y: 0 }) {
  const set = (i, j, ch, fg, bg, h) => { const u = x + i - at.x, v = y + j - at.y; if (u < 0 || v < 0 || u >= grid.cols || v >= grid.rows) return; const k = v * grid.cols + u; grid.ch[k] = ch.codePointAt(0); grid.fg[k] = fg; if (bg !== null) grid.bg[k] = bg; light.height[k] = h; if (light.stands) light.stands(k, -j, 1); };
  set(-1, 0, step ? "/" : "|", 0x382418, null, 0.5); set(1, 0, step ? "\\" : "|", 0x382418, null, 0.5); set(0, 0, " ", 0, 0x503424, 0.7);
  for (const i of [-1, 0, 1]) set(i, -1, "/#\\"[i + 1], mixColor(coat, 0xffffff, 0.35), coat, 1.5); set(0, -2, "o", 0x604028, 0xe8b488, 1.8);
}
