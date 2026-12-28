// A farmyard, flat like a picture book: every thing in it is laid down as colour first, with a character on top. So its own look
// is the one with colours behind the characters, and the other is worked out by fried-backing. Plain data in, characters out.
import { createLook, pixelsToCells, RAMPS } from "../../addons/fried-look.js";
import { mixColor, scaleColor, quantize, TRANSPARENT } from "../../addons/fried-grid.js";
import { fillEllipse, fillPoly, fillCapsule } from "../../addons/fried-raster.js";

const LINE = 0x1a1410, look = createLook("colour");
const hash = (x, y = 0, k = 0) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974711)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** A pen on little pixels, 2 x 4 to a character. Units are characters across; two of them are one character down, so a unit is square. */
function pen(w, h) {
  const width = w * 2, height = Math.ceil(h / 2) * 4, pixels = new Int32Array(width * height).fill(-1);
  let ink = 0; const put = (x, y) => { if (x >= 0 && y >= 0 && x < width && y < height) pixels[y * width + x] = ink; };
  const p = {
    width, height, pixels,
    oval(x, y, rx, ry, c, rim = 0.5) { if (rim) { ink = LINE; fillEllipse(put, x * 2, y * 2, (rx + rim) * 2, (ry + rim) * 2); } ink = c; fillEllipse(put, x * 2, y * 2, rx * 2, ry * 2); return p; },
    poly(pts, c, rim = 0.5) { const q = pts.map(([x, y]) => [x * 2, y * 2]); if (rim) { ink = LINE; q.forEach((a, k) => { const b = q[(k + 1) % q.length]; fillCapsule(put, a[0], a[1], b[0], b[1], rim * 2, 1); }); } ink = c; fillPoly(put, q); return p; },
    box(x, y, w, h, c, rim = 0.5) { return p.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, rim); },
    limb(x0, y0, x1, y1, t, c, rim = 0.5) { if (rim) { ink = LINE; fillCapsule(put, x0 * 2, y0 * 2, x1 * 2, y1 * 2, t + rim * 2, 1); } ink = c; fillCapsule(put, x0 * 2, y0 * 2, x1 * 2, y1 * 2, t, 1); return p; },
  };
  return p;
}
/** The drawing as characters: a flat wash of the thing's own colour, and a character in a darker one, black where a line runs. */
function print(p, foot, ramp = "plain") {
  const c = pixelsToCells(p, { look, fine: true, shade: false, ramp: RAMPS[ramp] }), bg = new Uint32Array(c.cols * c.rows);
  for (let y = 0, i = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++, i++) {
    let r = 0, g = 0, b = 0, n = 0, line = 0;
    for (let k = 0; k < 8; k++) { const v = p.pixels[(y * 4 + (k >> 1)) * p.width + x * 2 + (k & 1)]; if (v === LINE) line++; else if (v >= 0) { r += v >> 16 & 255; g += v >> 8 & 255; b += v & 255; n++; } }
    const own = n ? (r / n << 16) | (g / n << 8) | b / n : LINE;
    bg[i] = n + line >= 5 && n >= 2 ? quantize(own, 6) : line >= 7 ? LINE : TRANSPARENT; c.fg[i] = line ? LINE : quantize(scaleColor(own, 0.66), 6);
    // (A plain stretch of colour stays bare: that is what a picture book is like.)
    if (n === 8 && hash(x, y, 5) < 0.55) c.ch[i] = 32;
  }
  return { ...c, bg, ox: Math.round(foot[0]), oy: Math.round(foot[1] / 2) };
}
function stamp(g, c, x, y) {
  for (let r = 0; r < c.rows; r++) for (let k = 0; k < c.cols; k++) {
    const i = r * c.cols + k, u = x - c.ox + k, v = y - c.oy + r;
    if (c.filled[i]) g.set(u, v, c.ch[i] || 32, c.fg[i], c.bg[i] === TRANSPARENT ? undefined : c.bg[i]);
  }
}

const SKIN = 0xe0a878, art = {
  house() { const p = pen(46, 46); p.box(5, 18, 34, 26, 0xf0dcb0).box(31, 4, 4, 10, 0xa85040).poly([[2, 19], [10, 5], [34, 5], [42, 19]], 0xc8503c); for (const y of [9, 13]) p.limb(8, y, 36, y, 0.5, 0xa03c2c, 0); p.box(18, 28, 8, 16, 0x3c7890).oval(24, 36, 0.8, 0.8, 0xf0d060, 0.3); for (const x of [8, 30]) p.box(x, 26, 7, 8, 0xa8dcf0).limb(x + 3.5, 26, x + 3.5, 34, 0.5, LINE, 0).limb(x, 30, x + 7, 30, 0.5, LINE, 0); return print(p, [22, 44], "wall"); },
  tree(wind) { const p = pen(36, 52), s = wind ? 1 : 0; p.poly([[15, 50], [16, 30], [20, 30], [21, 50]], 0x8a5a34).limb(18, 34, 10 + s, 26, 2, 0x8a5a34); for (const [x, y, r, c] of [[10, 22, 8, 0x3c8c3c], [26, 23, 8, 0x3c8c3c], [18, 12, 10, 0x5aa848], [18, 22, 9, 0x4c9c42]]) p.oval(x + s, y, r, r * 0.9, c, 0.5); for (const [x, y] of [[9, 20], [16, 9], [24, 17], [28, 25], [17, 24]]) p.oval(x + s, y, 1.4, 1.4, 0xe04030, 0.4); return print(p, [18, 50], "fur"); },
  hen(peck) { const p = pen(16, 14); p.oval(7, 7, 5, 3.6, 0xf8f0e0); if (peck) p.oval(13, 9.5, 2, 1.8, 0xf8f0e0).oval(13, 7.4, 1, 0.8, 0xe03028, 0.3).limb(14, 11, 14.5, 12, 0.7, 0xf0a020, 0); else p.oval(12, 3.6, 2, 2, 0xf8f0e0).oval(12, 1.4, 1, 0.8, 0xe03028, 0.3).limb(14, 4, 15.2, 4.4, 0.7, 0xf0a020, 0); p.oval(12.6, peck ? 9.2 : 3.4, 0.4, 0.4, LINE, 0).limb(6, 10, 6, 13, 0.6, 0xf0a020, 0).limb(9, 10, 9, 13, 0.6, 0xf0a020, 0); return print(p, [8, 13]); },
  pot() { const p = pen(14, 12); p.poly([[2, 3], [12, 3], [10, 11], [4, 11]], 0xd06838); for (const [x, c] of [[3, 0xf0d040], [7, 0xf08098], [11, 0xf0d040]]) p.oval(x, 2, 1.6, 1.5, c, 0.4); return print(p, [7, 11]); },
};

/** The yard: `draw(grid, tick)`, a tick being an eighth of a second. `keep` then names what is there to be read. */
export function createYard() {
  const kept = new Map(), one = (key, make) => { let c = kept.get(key); if (!c) kept.set(key, c = make()); return c; };
  const yard = { keep: [], tick: -1, draw };
  return yard;

  function draw(g, tick) {
    const { cols, rows } = g, low = Math.floor(rows * 0.66), mid = cols >> 1, k = tick >> 2;
    yard.keep.length = 0;
    // The sky in bands, hills, the yard, and the earth under it.
    for (let y = 0; y < low; y++) { const t = Math.floor(y / low * 5) / 5, c = mixColor(0x78b8e8, 0xf4e4c0, t); g.fill(0, y, cols, 1, 32, 0, c); for (let x = 0; x < cols; x++) if (hash(x, y) < 0.012) g.set(x, y, "-", mixColor(c, 0xffffff, 0.6)); }
    disc(g, mid + Math.floor(cols * 0.24), Math.floor(low * 0.2), 7, 0xf8d850);
    for (const [n, y, w] of [[0, 0.12, 13], [1, 0.3, 10], [2, 0.2, 8]]) { const wide = cols + 40, x = (Math.floor(hash(n, 3) * wide) + (tick >> 3)) % wide - 20, v = Math.floor(low * y); for (const [dx, dy, r] of [[0, 0, w * 0.6], [-w * 0.6, 1, w * 0.4], [w * 0.6, 1, w * 0.45]]) disc(g, Math.round(x + dx), v + dy, r, 0xffffff); }
    for (let x = 0; x < cols; x++) for (const [c, h, s, o] of [[0x88b4a0, 13, 21, 0], [0x68a068, 7, 13, 2]]) { const top = low - Math.round(h + Math.sin((x - mid) / s + o) * h * 0.45); for (let y = Math.max(0, top); y < low; y++) g.set(x, y, hash(x, y, c) < 0.1 ? "^" : " ", scaleColor(c, 0.8), c); }
    for (let y = low; y < rows; y++) for (let x = 0; x < cols; x++) {
      const d = y - low, h = hash(x, d, 1), c = d < 7 ? 0x70b850 : d < 9 ? 0x9a6a3c : 0x7c5230;
      g.set(x, y, d === 0 ? "vwyV"[Math.floor(h * 4)] : h < 0.1 ? (d < 7 ? "\"'v,"[Math.floor(h * 40)] : "o.:,"[Math.floor(h * 40)]) : " ", scaleColor(c, h < 0.05 ? 1.3 : 0.7), c);
    }
    for (let x = 0; x < cols; x++) { const at = x - mid + 400; if (at % 9 < 2) for (let y = 0; y < 6; y++) g.set(x, low - 5 + y, y ? " " : "_", 0x8a7a60, 0xe8dcc8); else for (const y of [1, 3]) g.set(x, low - 5 + y, "=", 0xa89878, 0xe8dcc8); }
    stamp(g, one("house", art.house), mid - 17, low + 2); stamp(g, one("tree" + (k >> 1 & 1), () => art.tree(k >> 1 & 1)), mid + 21, low + 3);
    stamp(g, one("pot", art.pot), mid + 3, low + 4);
    const smoke = [".", "o", "O", "@", "o"]; for (let n = 0; n < 5; n++) { const up = (n * 2 + (tick >> 1)) % 10; g.set(mid - 6 + (up >> 1) + (up & 1), low - 21 - up, smoke[up >> 1], 0xffffff); }
    [[-34, 0], [9, 3], [30, 1]].forEach(([x, o], n) => { const p = (tick + o * 5 + n * 3) % 14 < 5 ? 1 : 0; stamp(g, one("hen" + p, () => art.hen(p)), mid + x, low + 5 + n % 2); });
    farmer(g, tick, mid - 2, low + 6);
    if (Math.floor(tick / 40) % 2 === 0) says(g, mid - 8, low - 13, tick % 160 < 80 ? "Lovely day." : "Seven eggs!");
  }
  function disc(g, cx, cy, r, c) { fillEllipse((x, y) => g.set(x, y, hash(x - cx + 99, y - cy + 99, 4) < 0.12 ? "." : " ", scaleColor(c, 0.85), c), cx, cy, r, r / 2); }
  // One whose head is nothing but colour: blank characters on skin.
  function farmer(g, tick, x, y) {
    const step = tick >> 2 & 1, blink = tick % 26 === 0, set = (i, j, ch, fg, bg) => g.set(x + i, y + j, ch, fg, bg), row = (i, j, w, c) => { for (let n = 0; n < w; n++) set(i + n, j, " ", c, c); };
    row(-4, -14, 9, 0xd8b050); row(-6, -13, 13, 0xe8c468);
    for (let j = 0; j < 4; j++) row(-4, -12 + j, 9, SKIN);
    for (const e of [-2, 2]) set(e, -11, blink ? "-" : "0", LINE, 0xfff8f0);
    set(0, -10, "L", 0xa87048, SKIN); [..."\\__/"].forEach((c, i) => set(i - 1, -9, c, 0x7a3020, SKIN));
    for (let j = 0; j < 5; j++) for (let i = -5; i <= 5; i++) { const edge = Math.abs(i) > 3, c = edge ? 0xd84838 : 0x3858a8; set(i, -8 + j, edge ? (j & 1 ? "=" : " ") : j === 0 ? "|" : " ", scaleColor(c, 0.6), c); }
    for (const s of [-1, 1]) { const up = s > 0 && step; for (let j = 0; j < 3; j++) set(s * 6, -7 + (up ? -j : j), " ", 0, 0xd84838); set(s * 6, up ? -10 : -4, " ", 0, SKIN); for (let j = 0; j < 3; j++) row(s > 0 ? 1 : -3, -3 + j, 3, 0x3858a8); row(s > 0 ? 1 : -4, 0, 4, 0x4a3020); }
  }
  function says(g, x, y, text) {
    const w = text.length + 4; x = Math.max(1, Math.min(g.cols - w - 1, x));
    g.fill(x, y, w, 3, " ", LINE, 0xffffff); g.put(x, y - 1, "." + "-".repeat(w - 2) + ".", LINE, 0xffffff); g.put(x, y + 3, "'" + "-".repeat(w - 2) + "'", LINE, 0xffffff);
    for (let r = 0; r < 3; r++) { g.set(x, y + r, "|", LINE); g.set(x + w - 1, y + r, "|", LINE); }
    g.put(x + 2, y + 1, text, LINE); yard.keep.push([x, y - 1, w, 5]);
  }
}
