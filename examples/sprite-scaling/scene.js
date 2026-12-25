// The pond: a scene given in units of its own (base cells, each twice as
// tall as it is wide), drawn into whatever grid the view gives, and the
// loose things over it (fireflies, a frog, a dragonfly, a lantern) as
// sprites in the same units. Plain data and functions, no DOM.

/** The scene's size in units: the pond and its banks. Beyond it, grass. */
export const SCENE_W = 48;
export const SCENE_H = 40;

// The pond, an ellipse (in units; a unit is twice as tall as wide, so
// ry is about half of rx for a round-looking pond).
const POND = { x: 24, y: 21, rx: 17, ry: 10 };
// Lily pads on it, and the one with a flower.
export const PADS = [
  { x: 15, y: 18, r: 2.4 }, { x: 22, y: 24, r: 2.0 }, { x: 30, y: 17, r: 2.6 }, { x: 34, y: 25, r: 1.8 }, { x: 19, y: 27, r: 1.6 },
];
const FLOWER = 2;
// The jetty, from the right bank into the water, and its end post.
const JETTY = { x0: 35.5, x1: 44, y0: 19.6, y1: 21.4 };
export const POST = { x: 36, y: 19 };
// Reeds on the left bank: [x, top, bottom].
const REEDS = [[6, 14, 20], [7, 12, 21], [8.5, 15, 22], [5, 17, 24], [9.5, 19, 25], [7.5, 23, 28], [10.5, 25, 29], [6.5, 26, 31]];
// Stones round the near bank.
const STONES = [[12, 31.5, 1.6], [17, 33, 1.2], [27, 33.6, 2], [33, 32, 1.4], [40, 29, 1.7]];

// A stable -0.5..0.5 for a place, so the grass does not shimmer as the view moves.
function grain(x, y) {
  let h = (Math.floor(x * 4) * 374761393 + Math.floor(y * 4) * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
}

const GRASS = [" ", " ", " ", ".", ",", "'", "\""];
const C = { grass: 0x5f8a3a, water: 0x3a6a96, ripple: 0x5a8ab4, rim: 0x7a6a50, pad: 0x3f7f34, flower: 0xd2607a, wood: 0x8a5a30, reed: 0x6f7a32, stone: 0x857c70 };

/**
 * Draws the scene into `grid` through `view` (a fried-grid spriteView):
 * every cell asks what lies at its middle, so a closer view is a finer
 * drawing, never a blown-up one. `look` is a fried-look look.
 */
export function drawScene(grid, view, look) {
  const paper = look.ground;
  const ink = (c, t = 0.6) => look.drawn(c, t);
  const col = { grass: ink(C.grass, 0.7), water: ink(C.water, 0.55), ripple: ink(C.ripple, 0.75), rim: ink(C.rim, 0.5), pad: ink(C.pad, 0.6), flower: ink(C.flower, 0.8), wood: ink(C.wood, 0.5), post: ink(C.wood, 0.3), reed: ink(C.reed, 0.55), stone: ink(C.stone, 0.55) };
  // Half a cell, in units: how near a line has to pass to be drawn in this cell.
  const hx = 0.5 / view.kx, hy = 0.5 / view.ky;
  for (let cy = 0; cy < grid.rows; cy++) {
    for (let cx = 0; cx < grid.cols; cx++) {
      const b = view.back(cx + 0.5, cy + 0.5), x = b.x + 0.5, y = b.y + 0.5;
      grid.set(cx, cy, ...cellAt(x, y, hx, hy, col), paper);
    }
  }
}

// What one cell shows, as [glyph, colour].
function cellAt(x, y, hx, hy, col) {
  // The jetty and its post stand over everything.
  if (x >= POST.x - 0.5 - hx && x <= POST.x + 0.5 + hx && y >= POST.y - 0.2 && y <= JETTY.y1 + 0.6) return ["#", col.post];
  if (x >= JETTY.x0 && x <= JETTY.x1 && y >= JETTY.y0 && y <= JETTY.y1) return [Math.abs(y - JETTY.y0) < hy * 1.5 || Math.abs(y - JETTY.y1) < hy * 1.5 ? "=" : (Math.floor(x * 1.5) % 2 ? "|" : "-"), col.wood];
  for (const [rx, top, bottom] of REEDS) {
    if (Math.abs(x - rx) <= Math.max(hx, 0.12) && y >= top && y <= bottom) return [y - top < hy * 2 ? "^" : "|", col.reed];
  }
  for (const [sx, sy, r] of STONES) {
    const d = Math.hypot((x - sx) / r, (y - sy) * 2 / r);
    if (d <= 1) return [d > 1 - Math.max(hx, hy) / r * 2 ? "o" : "O", col.stone];
  }
  const dx = (x - POND.x) / POND.rx, dy = (y - POND.y) / POND.ry, d = Math.hypot(dx, dy);
  if (d <= 1) {
    for (let i = 0; i < PADS.length; i++) {
      const p = PADS[i], e = Math.hypot((x - p.x) / p.r, (y - p.y) * 2 / p.r);
      if (e <= 1) {
        if (i === FLOWER && e < 0.35) return ["*", col.flower];
        // A notch cut out of each pad, as lily pads have.
        if (x > p.x && Math.abs(y - p.y) < hy * 1.2 + 0.1) return [" ", col.water];
        return [e > 0.75 ? "o" : "=", col.pad];
      }
    }
    // The rim, a band one cell wide wherever the cells are.
    const band = Math.max(hx / POND.rx, hy / POND.ry) * 1.25;
    if (d > 1 - band) return [Math.abs(dy) > Math.abs(dx) * 1.6 ? "~" : (dx < 0 ? "(" : ")"), col.rim];
    const w = Math.sin(x * 0.9 + Math.sin(y * 1.7) * 1.3) + Math.sin(y * 2.4 - x * 0.3);
    return w > 1.1 ? ["~", col.ripple] : w > 0.3 ? ["-", col.water] : [" ", col.water];
  }
  const g = grain(x, y);
  const k = Math.max(0, Math.min(GRASS.length - 1, Math.round((0.5 + g) * (GRASS.length - 1) + (d < 1.15 ? 1.5 : 0) - 0.4)));
  return [GRASS[k], col.grass];
}

// -- what moves ----------------------------------------------------------------------------------------------

/** Fireflies: a home each, a slow figure round it, and a time they were last scared. */
export function makeFireflies() {
  const out = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39996, r = 0.55 + (i % 4) * 0.13;
    out.push({ hx: POND.x + Math.cos(a) * POND.rx * r, hy: POND.y + Math.sin(a) * POND.ry * r - 3, ph: i * 1.7, sp: 0.35 + (i % 3) * 0.12, scared: -99, dx: 0, dy: 0 });
  }
  return out;
}

/** Where a firefly is at time t (seconds), in units. */
export function fireflyAt(f, t) {
  let x = f.hx + Math.sin(t * f.sp + f.ph) * 3.2, y = f.hy + Math.sin(t * f.sp * 1.6 + f.ph * 0.7) * 1.6;
  const s = t - f.scared;
  if (s >= 0 && s < 4) {
    const k = s < 0.35 ? s / 0.35 : Math.max(0, 1 - (s - 0.35) / 3.65);
    x += f.dx * 7 * k; y += f.dy * 3.5 * k;
  }
  return { x, y };
}

/** The frog sits on one pad and hops to the next every few seconds. */
export function frogAt(t) {
  const STAY = 3.2, HOP = 0.6, n = PADS.length, k = Math.floor(t / (STAY + HOP)), into = t - k * (STAY + HOP);
  const a = PADS[k % n], b = PADS[(k + 1) % n];
  if (into < STAY) return { x: a.x - 0.6, y: a.y - 0.8, hopping: false };
  const u = (into - STAY) / HOP;
  return { x: a.x + (b.x - a.x) * u - 0.6, y: a.y + (b.y - a.y) * u - 0.8 - Math.sin(u * Math.PI) * 3, hopping: true };
}

/** A dragonfly crosses now and then, from well off one side to well off the other. */
export function dragonflyAt(t) {
  const LAP = 11, u = (t % LAP) / LAP;
  return { x: -6 + u * (SCENE_W + 12), y: 9 + Math.sin(u * 19) * 1.4 + u * 4 };
}

/** Every sprite at time t: { x, y, ch, color, alpha?, scale?, glow?, add? } in units, and the fireflies' own list. */
export function spritesAt(t, flies, look, blink) {
  const list = [];
  const amber = look.shine(0xffb030), fly = look.drawn(0x2a6a9a, 0.5), frog = look.drawn(0x3a8a2a, 0.45);
  for (const f of flies) {
    const p = fireflyAt(f, t);
    const on = blink ? Math.sin(t * 2.1 + f.ph * 3) > -0.35 : true;
    list.push({ x: p.x, y: p.y, ch: "*", color: amber, alpha: on ? 1 : 0.3, glow: on ? 6 : 0, scale: 1.4 });
  }
  const fr = frogAt(t);
  list.push({ x: fr.x, y: fr.y, ch: fr.hopping ? "%" : "@", color: frog, scale: 1.6 });
  const d = dragonflyAt(t);
  list.push({ x: d.x, y: d.y, ch: Math.floor(t * 6) % 2 ? "x" : "+", color: fly, scale: 1.4 });
  list.push({ x: POST.x, y: POST.y - 1.2, ch: "◆", color: amber, glow: 10, scale: 1.3, alpha: blink && Math.floor(t * 3) % 5 === 0 ? 0.7 : 1 });
  return list;
}
