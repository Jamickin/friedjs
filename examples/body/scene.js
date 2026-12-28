// Draws it: sky, ground in the colours of its kind, and round things with a face, squashed as fried-body says. Characters with colour behind them.
import { mixColor, scaleColor } from "../../addons/fried-grid.js";
import { height, zoneAt } from "./land.js";

const code = (s) => [...s].map((c) => c.codePointAt(0)), SKY = [0x2f5f9e, 0x3f78b4, 0x5a93c6, 0x7bb0d6, 0xa2cbe2, 0xcfe2e4], NIGHT = 0x080a14, STARS = code("..'+*"), CLOUD = code("~-~"), DUST = code(".:*o");
const LIGHT = code("@#%*+=-"), INK = code(".:+*%"), FACE = 0x2a1208, WOOD = 0xc98d4e;
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
for (const z of new Set(Array.from({ length: 340 }, (_, i) => zoneAt(i)))) { z.tops = code(z.top); z.deeps = code(z.deep); }

/** `eye`: { x (metres at the left edge), y (metres at the bottom edge), u (metres a character is wide) }; `aspect`: how much taller than wide one is. */
export function drawLand(grid, eye, time, aspect) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect;
  for (let c = 0; c < cols; c++) {
    const x = eye.x + (c + 0.5) * u, z = zoneAt(x), h = height(x), night = z.id === "moon", col = Math.floor(x / u);
    for (let r = 0; r < rows; r++) {
      const i = r * cols + c, y = eye.y + (rows - r - 0.5) * v;
      if (y > h) {
        const up = Math.floor(y / v), band = Math.max(0, Math.min(5, 5 - Math.floor(y / 5)));
        if (night) { bg[i] = NIGHT; const s = hash(col, up); ch[i] = s < 0.02 ? STARS[Math.floor(s * 250)] : 32; fg[i] = 0xe8e4d0; continue; }
        // (clouds hang in the world and drift past at half its speed)
        const cx = Math.floor((x - eye.x * 0.5) / 1.2), cy = Math.floor(y / 1.1), cloud = y > 5 && hash(cx >> 2, cy >> 1) > 0.86 && hash(cx, cy) > 0.25;
        bg[i] = cloud ? mixColor(SKY[band], 0xffffff, 0.45) : SKY[band]; ch[i] = cloud && hash(col, up) > 0.6 ? CLOUD[col % 3 < 0 ? 0 : col % 3] : 32; fg[i] = 0xffffff; continue;
      }
      const deep = h - y, layer = Math.min(3, Math.floor(deep / 0.9)), roll = z.id === "belt" ? Math.floor((x - time * 6) / 0.35) : Math.floor(x / 0.18), n = hash(roll, Math.floor((deep / 0.36) + 40));
      if (deep < v) { ch[i] = z.tops[((roll % 4) + 4) % 4]; fg[i] = z.ink[0]; bg[i] = z.under[0]; continue; }
      bg[i] = z.under[layer]; fg[i] = z.ink[layer > 1 ? 2 : 1]; if (layer) fg[i] = mixColor(fg[i], bg[i], 0.45); ch[i] = z.deeps[Math.floor(n * 4)];
    }
  }
}

/** One of them, from its foot: `seen` is what `bodies.at` filled in, `r` its radius, `heavy` 0 to 1: a light one is pale and full of dots, a heavy one dark and full of ink. */
export function drawBall(grid, eye, aspect, seen, r, color, face, heavy = 0) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect, w = Math.max(r * seen.wide, u * 1.1), h = Math.max(r * seen.tall, v * 0.75), foot = seen.y - r, mid = foot + h, sin = Math.sin(seen.angle), cos = Math.cos(seen.angle), dark = 1.08 - 0.42 * Math.min(1, heavy), full = Math.round(Math.min(1, heavy) * 4), lean = seen.slant * 0.7 * w;
  const c0 = Math.max(0, Math.floor((seen.x - w - Math.abs(lean) - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((seen.x + w + Math.abs(lean) - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (foot + 2 * h - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (foot - eye.y) / v));
  for (let row = r0; row <= r1; row++) for (let c = c0; c <= c1; c++) {
    const y = (eye.y + (rows - row - 0.5) * v - mid) / h, x = (eye.x + (c + 0.5) * u - seen.x - lean * y) / w, d = x * x + y * y; if (d > 1) continue;
    const i = row * cols + c, t = Math.max(0, Math.min(1, 0.62 - x * 0.3 + y * 0.42 - d * 0.16)), body = t > 0.85 ? mixColor(color, 0xffffff, 0.3 * (1 - heavy * 0.6)) : scaleColor(color, (0.66 + 0.44 * Math.floor(t * 5) / 5) * dark);
    bg[i] = body; fg[i] = t > 0.6 ? mixColor(body, 0xffffff, 0.45) : scaleColor(body, 0.5); ch[i] = t > 0.6 ? INK[full] : LIGHT[Math.max(0, (t > 0.4 ? 5 : t > 0.25 ? 4 : 3) - full)];
    if (!face) continue;
    // Its face turns with it, so its spin can be seen.
    const fx = x * cos + y * sin, fy = y * cos - x * sin, eyeAt = (ex) => (fx - ex) ** 2 + (fy - 0.22) ** 2;
    if (Math.min(eyeAt(-0.34), eyeAt(0.34)) < 0.05) { bg[i] = 0xfff8ea; ch[i] = 32; if (Math.min((fx + 0.29) ** 2, (fx - 0.39) ** 2) + (fy - 0.2) ** 2 < 0.018) bg[i] = FACE; }
    else if (fy < -0.18 && fy > -0.62 && fx * fx + (fy + 0.12) ** 2 < 0.2) { bg[i] = FACE; ch[i] = 32; }
  }
}

// Every character within a box of the world, in metres from (x0, y0): `paint(x, y)` says what is there as [character, ink, ground], or nothing.
function stamp(grid, eye, aspect, x0, y0, box, paint) {
  const { cols, rows, ch, fg, bg } = grid, u = eye.u, v = u * aspect, c0 = Math.max(0, Math.floor((x0 + box[0] - eye.x) / u)), c1 = Math.min(cols - 1, Math.ceil((x0 + box[2] - eye.x) / u)), r0 = Math.max(0, Math.floor(rows - (y0 + box[3] - eye.y) / v) - 1), r1 = Math.min(rows - 1, Math.ceil(rows - (y0 + box[1] - eye.y) / v));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const what = paint(eye.x + (c + 0.5) * u - x0, eye.y + (rows - r - 0.5) * v - y0); if (what) { const i = r * cols + c; ch[i] = what[0]; fg[i] = what[1]; bg[i] = what[2]; } }
}
const GRIP = [58, 0x8a5a2c, 0x5a3416], BAT = [45, 0x8a5a2c, WOOD], STEEL = [35, 0x9aa4ae, 0x59626b];
/** A bat or a hammer, from the hands at (x0, y0) along an angle, as long as it is. */
export function drawSwung(grid, eye, aspect, x0, y0, angle, long, kind) {
  const cos = Math.cos(angle), sin = Math.sin(angle), thin = eye.u * 0.8, far = long + 0.3;
  stamp(grid, eye, aspect, x0, y0, [-far, -far, far, far], (x, y) => {
    const along = x * cos + y * sin, off = Math.abs(y * cos - x * sin); if (along < -0.02) return null;
    if (kind === "hammer") return along > long - Math.max(0.09, thin) && along < long + Math.max(0.06, thin) && off < Math.max(0.14 * long, eye.u * 1.4) ? STEEL : along < long && off < Math.max(0.03, thin) ? GRIP : null;
    return along < long && off < Math.max(0.02 + (0.05 * along) / long, thin) ? (along < long * 0.35 ? GRIP : BAT) : null;
  });
}
const LEATHER = [43, 0xa86a3c, 0x6b3d1e], SOLE = [61, 0x3a3a3a, 0x1c1c1c], TROUSER = [47, 0x6f86b0, 0x3c5078];
/** A boot with its toe at (x0, y0), and the leg that is behind it. */
export function drawBoot(grid, eye, aspect, x0, y0, k) {
  const v = eye.u * aspect, tall = Math.max(0.2 * k, v * 0.7), long = Math.max(0.34 * k, eye.u * 3), leg = Math.max(0.09 * k, eye.u * 0.9);
  stamp(grid, eye, aspect, x0, y0, [-1.6 * k - long, -tall, 0, 1.3 * k], (x, y) => {
    if (x > -long && x <= 0 && y < tall * 0.5 && y > -tall * 0.6) return y < -tall * 0.3 ? SOLE : LEATHER;
    const up = y - tall * 0.4; if (up < -v || up > 1.2 * k) return null; return Math.abs(x + long * 0.75 + up * 0.8) < leg * 1.2 ? (up < 0.18 * k ? LEATHER : TROUSER) : null;
  });
}
const PAINT = [32, 0, 0xc4392d], SHADE = [45, 0x7c1f18, 0x9c2a20], GLASS = [47, 0xe4f4fa, 0x9cc4d4], TYRE = [111, 0x8a8f94, 0x1a1c1f], LAMP = [42, 0xfff6c8, 0xf4dc80], RED = [42, 0xffb0a0, 0xe83a28];
/** A car with its nose at x0 on the ground at y0: 4 m long, 1.4 high, or `k` times that. */
export function drawCar(grid, eye, aspect, x0, y0, k, brakes) {
  const long = 4 * k, wheel = 0.33 * k;
  stamp(grid, eye, aspect, x0, y0, [-long, 0, 0, 1.45 * k], (x, y) => {
    const back = x + long, near = (w) => (x - w) ** 2 + (y - wheel) ** 2; if (Math.min(near(-0.75 * k), near(-3.2 * k)) < wheel * wheel) return TYRE;
    if (y > 0.22 * k && y < 0.85 * k) return x > -0.14 * k && y > 0.5 * k ? LAMP : back < 0.14 * k && y > 0.5 * k ? (brakes ? RED : SHADE) : y < 0.42 * k ? SHADE : PAINT;
    if (y >= 0.85 * k && y < 1.42 * k) { const lean = (y - 0.85 * k) * 0.7, a = -3.4 * k + lean, b = -1.1 * k - lean; if (x > a && x < b) return y > 1.28 * k || Math.abs(x + 2.2 * k) < 0.08 * k ? PAINT : GLASS; }
    return null;
  });
}
export function drawDust(grid, eye, aspect, list) {
  for (const p of list) if (p.left > 0) { const c = Math.floor((p.x - eye.x) / eye.u), r = Math.floor(grid.rows - (p.y - eye.y) / (eye.u * aspect)); if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows) { const i = r * grid.cols + c; grid.ch[i] = DUST[Math.min(3, Math.floor(p.left * 6))]; grid.fg[i] = p.color; } }
}
