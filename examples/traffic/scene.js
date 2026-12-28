// The town from above, in characters: the ground once, as a map of what lies where, and the cars over it. Draws only; town.js has the rules.
import { TRANSPARENT } from "../../addons/fried-grid.js";
import { createLook } from "../../addons/fried-look.js";
import { LIGHT, LIGHTS, LINE } from "../../addons/fried-drivers.js";
import { dice } from "../../addons/fried-minds.js";

export const look = createLook("scratch");
const PER = 2, EDGE = 60;                                 // squares of the map to a metre; metres of town round the outermost streets
const [TAR, MARK, STOP, KERB, ROOF, WALL, TREE, MARKED] = [1, 2, 3, 4, 5, 6, 7, 8];         // 0: grass; MARK lies along the picture's rows, MARKED across them
const COLORS = [0xf0eadc, 0x4f8fd0, 0xd0574a, 0x8f98a0, 0x5fae7c, 0xb8bec4, 0x9a6fc0, 0xdadfe4], TAXI = 0xf6c02c;
const LAMP = { [LIGHT.green]: 0x3cff7a, [LIGHT.amber]: 0xffb020, [LIGHT.red]: 0xff4030, [LIGHT.off]: 0x5a5a5a };
const ROOFS = [0x7a4a3a, 0x6a5546, 0x54606a, 0x75624a, 0x5d4a55];

/** What lies on each half metre of the town. */
export function layGround(plan) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const n of plan.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
  x0 -= EDGE; y0 -= EDGE; x1 += EDGE; y1 += EDGE; const w = Math.ceil((x1 - x0) * PER), h = Math.ceil((y1 - y0) * PER), is = new Uint8Array(w * h);
  const stamp = (x, y, r, what, over = 255) => { const cx = (x - x0) * PER, cy = (y - y0) * PER, q = r * PER; for (let j = Math.max(0, Math.floor(cy - q)); j <= Math.min(h - 1, cy + q); j++) for (let i = Math.max(0, Math.floor(cx - q)); i <= Math.min(w - 1, cx + q); i++) if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= q * q && (over === 255 || is[j * w + i] === over)) is[j * w + i] = what; };
  const dot = (x, y, what) => { const i = Math.floor((x - x0) * PER), j = Math.floor((y - y0) * PER); if (i >= 0 && j >= 0 && i < w && j < h) is[j * w + i] = what; };
  const along = (l, by, fn) => { for (let i = 1; i < l.path.length; i++) { const [ax, ay] = l.path[i - 1], [bx, by2] = l.path[i], d = Math.hypot(bx - ax, by2 - ay); for (let s = 0; s < d; s += by) fn(ax + ((bx - ax) * s) / d, ay + ((by2 - ay) * s) / d, (bx - ax) / d, (by2 - ay) / d, l.cum[i - 1] + s); } };
  // Houses and trees first, streets over them.
  for (let i = 0, y = y0 + 6; y < y1; y += 15) for (let x = x0 + 6; x < x1; x += 17, i++) {
    const a = dice(5, i, 1), b = dice(5, i, 2), wide = 4 + a * 3, deep = 3.5 + b * 2.5;
    if (a < 0.24) { for (let k = 0; k < 3; k++) stamp(x + dice(5, i, 4 + k) * 9 - 4, y + dice(5, i, 8 + k) * 9 - 4, 1.6, TREE); continue; }
    for (let v = -deep; v <= deep; v += 0.5) for (let u = -wide; u <= wide; u += 0.5) { const p = Math.floor((x + u - x0) * PER), q = Math.floor((y + v - y0) * PER); if (p >= 0 && q >= 0 && p < w && q < h) is[q * w + p] = Math.abs(u) > wide - 0.6 || Math.abs(v) > deep - 0.6 ? WALL : ROOF + (Math.floor(a * 97) % 5) * 16; }
  }
  for (const l of plan.lanes) along(l, 1, (x, y) => stamp(x, y, 4.2, KERB));
  for (const l of plan.lanes) along(l, 0.5, (x, y) => stamp(x, y, 2.1, TAR));
  for (const l of plan.lanes) if (l.line < 0 && l.long > 30) along(l, 0.5, (x, y, dx, dy, s) => { if (l.right < 0 || s % 8 < 3) dot(x + dy * 1.75, y - dx * 1.75, Math.abs(dx) > Math.abs(dy) ? MARK : MARKED); });
  for (const L of plan.lines) if (L.why !== LINE.free) { const l = plan.lanes[L.lane], [a, b] = l.path, d = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / d, dy = (b[1] - a[1]) / d; for (let k = -1.6; k <= 1.6; k += 0.25) if (L.why !== LINE.yield || Math.floor((k + 9) / 0.8) % 2) dot(a[0] - dy * k - dx * 0.2, a[1] + dx * k - dy * 0.2, STOP); }
  return { is, w, h, x0, y0, at(x, y) { const i = Math.floor((x - x0) * PER), j = Math.floor((y - y0) * PER); return i < 0 || j < 0 || i >= w || j >= h ? 0 : is[j * w + i]; } };
}

const code = (c) => c.charCodeAt(0), GROUND = look.ground;
const [DOT, COMMA, HASH, STAR, DASH, EQ, COLON, BODY, LAMPS, BAR] = [".", ",", "#", "*", "-", "=", ":", "8", "o", "|"].map(code);

export function createScene(town) {
  const ground = layGround(town.plan), eye = { x: 0, y: 0 }, heard = new Float64Array(town.on.length).fill(-9);
  const scene = { ground, eye, heard, follow: 0, metre: 7.2, draw, spot, pick };
  let cols = 1, rows = 1, mx = 1, my = 1;                  // characters, and metres to one across and down
  /** Where a spot of the town is on the grid. */
  function spot(x, y) { return [(x - eye.x) / mx + cols / 2, (eye.y - y) / my + rows / 2]; }
  /** The car nearest to a character, within `reach` metres. */
  function pick(cx, cy, reach = 6) { const x = eye.x + (cx - cols / 2) * mx, y = eye.y - (cy - rows / 2) * my; let best = reach, id = -1; for (let i = 0; i < town.on.length; i++) if (town.on[i]) { const d = Math.hypot(town.x[i] - x, town.y[i] - y); if (d < best) { best = d; id = i; } } return id; }

  // What a character shows: the middle of it, or a line painted anywhere on it. Each half metre of the map belongs to one
  // character, so that a line is never drawn twice side by side, nor lost between two.
  function seen(x, y) {
    const w = ground.at(x, y), k = w & 15; if (k !== TAR && k !== MARK && k !== MARKED && k !== STOP) return w;
    const i0 = Math.ceil((x - mx / 2 - ground.x0) * PER - 0.5), i1 = Math.ceil((x + mx / 2 - ground.x0) * PER - 0.5), j0 = Math.ceil((y - my / 2 - ground.y0) * PER - 0.5), j1 = Math.ceil((y + my / 2 - ground.y0) * PER - 0.5); let found = TAR;
    for (let j = Math.max(0, j0); j < Math.min(ground.h, j1); j++) for (let i = Math.max(0, i0); i < Math.min(ground.w, i1); i++) { const o = ground.is[j * ground.w + i] & 15; if (o === STOP) return STOP; if (o === MARK || o === MARKED) found = o; }
    return found;
  }
  /** `cw`: how wide a character is in CSS pixels, `aspect`: times that it is high. */
  function draw(grid, { cw, aspect }) {
    ({ cols, rows } = grid); mx = cw / scene.metre; my = mx * aspect;
    // (the camera goes by whole characters, so that the ground doesn't shimmer)
    const f = scene.follow; // Near the edge of the town it stays inside it, where the picture is no larger than the town.
    const inside = (at, from, to, half) => (to - from < half * 2 ? (from + to) / 2 : Math.max(from + half, Math.min(to - half, at)));
    eye.x = Math.round(inside(town.x[f], ground.x0, ground.x0 + ground.w / PER, (cols * mx) / 2) / mx) * mx; eye.y = Math.round(inside(town.y[f], ground.y0, ground.y0 + ground.h / PER, (rows * my) / 2) / my) * my;
    const { ch, fg, bg } = grid;
    for (let r = 0, i = 0; r < rows; r++) {
      const y = eye.y - (r + 0.5 - rows / 2) * my, wy = Math.round(y / my);
      for (let c = 0; c < cols; c++, i++) {
        const x = eye.x + (c + 0.5 - cols / 2) * mx, wx = Math.round(x / mx), w = seen(x, y), what = w & 15, n = dice(3, wx, wy); let g = 32, k = 0;
        if (what === TAR) { if (n < 0.06) { g = DOT; k = 0x3a3833; } }
        else if (what === MARK || what === MARKED) { g = what === MARK ? DASH : BAR; k = 0x8a8468; }
        else if (what === STOP) { g = EQ; k = 0xc8c2b0; }
        else if (what === KERB) { g = n < 0.5 ? DOT : COLON; k = 0x5c564a; }
        else if (what === ROOF) { g = n < 0.7 ? EQ : DASH; k = ROOFS[w >> 4]; }
        else if (what === WALL) { g = HASH; k = 0x6f6252; }
        else if (what === TREE) { g = n < 0.6 ? STAR : HASH; k = n < 0.5 ? 0x4d7a3c : 0x3c6432; }
        else if (n < 0.22) { g = n < 0.1 ? COMMA : DOT; k = 0x39492c; }
        ch[i] = g; fg[i] = k; bg[i] = GROUND;
      }
    }
    // Robots: the light on the stop line of each lane.
    for (const L of town.plan.lines) if (L.group >= 0) { const [a] = town.plan.lanes[L.lane].path, [c, r] = spot(a[0], a[1]), x = Math.floor(c), y = Math.floor(r); if (x >= 0 && y >= 0 && x < cols && y < rows) grid.set(x, y, "@", LAMP[town.light(town.plan.lines.indexOf(L))]); }
    for (let id = 0; id < town.on.length; id++) if (town.on[id]) car(grid, id);
    for (let id = 0; id < town.on.length; id++) if (town.on[id]) say(grid, id);
  }

  function car(grid, id) {
    const X = town.x[id], Y = town.y[id], dx = town.dx[id], dy = town.dy[id], half = town.long[id] / 2, [c, r] = spot(X, Y), reach = half / mx + 2, down = half / my + 1;
    if (c < -reach || r < -down || c > cols + reach || r > rows + down) return;
    const paint = id === 0 ? TAXI : COLORS[Math.floor(dice(11, id) * COLORS.length)], lit = town.lights[id], on = town.time % 0.8 < 0.45, brakes = town.pull[id] < -0.4;
    for (let y = Math.max(0, Math.floor(r - down)); y <= Math.min(rows - 1, r + down); y++) for (let x = Math.max(0, Math.floor(c - reach)); x <= Math.min(cols - 1, c + reach); x++) {
      const wx = eye.x + (x + 0.5 - cols / 2) * mx - X, wy = eye.y - (y + 0.5 - rows / 2) * my - Y, u = wx * dx + wy * dy, v = wx * -dy + wy * dx;           // along the car, and to its left
      if (Math.abs(u) > half || Math.abs(v) > 1.05) continue;
      const blink = on && (lit === LIGHTS.hazards || (lit === -1 && v > 0) || (lit === 1 && v < 0)) && Math.abs(u) > half - 0.9;
      grid.set(x, y, u > half - 0.8 || u < -half + 0.7 ? LAMPS : BODY, blink ? 0xff9a20 : u > half - 0.8 ? 0xfff2b0 : u < -half + 0.7 ? (brakes ? 0xff3a2a : 0x8a2a22) : paint, GROUND);
    }
  }
  // Over a car: that it hoots, that it heard one, that it is fed up; and who is followed.
  function say(grid, id) {
    const [c, r] = spot(town.x[id], town.y[id]), up = Math.floor(r - (Math.abs(town.dy[id]) * town.long[id]) / 2 / my - 1.2), t = town.time; let words = "", ink = 0;
    if (t - scene.toot[id] < 0.7) { words = "TOOT"; ink = 0xffe06a; } else if (t - heard[id] < 0.8) { words = "?"; ink = 0xffffff; } else if (town.drivers.mood[id] > 0.85) { words = "!!"; ink = 0xff5a4a; }
    if (id === scene.follow) { const y = Math.floor(r), w = Math.ceil((Math.abs(town.dx[id]) * town.long[id]) / 2 / mx + 2); if (y >= 0 && y < rows) for (const [x, g] of [[Math.floor(c - w), "["], [Math.floor(c + w), "]"]]) if (x >= 0 && x < cols) grid.set(x, y, g, 0xffffff); }
    if (words && up >= 0 && r < rows && c >= 0 && c < cols) grid.put(Math.max(0, Math.min(cols - words.length, Math.round(c - words.length / 2))), up, words, ink, GROUND);
  }
  scene.toot = new Float64Array(town.on.length).fill(-9);
  return scene;
}
export { TRANSPARENT };
