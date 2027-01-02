// One world drawn three ways into the same kind of grid: from above, from the side, and in 3D.
import { mixColor, TRANSPARENT } from "../../addons/fried-grid.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { veil } from "../../addons/fried-far.js";
import { createModels } from "../../addons/fried-world-mesh.js";
import { code, roll } from "../../addons/fried-shape.js";
import { LOOKS, STUFF, shade } from "./start.js";

export const RISE = 0.13;
const PAPER = 0x0b0908, SKY = [0x6fa8cc, 0x86b6d2, 0x9cc4d8, 0xb2d0da, 0xc6dad8], MARK = 0xffd27a, turnOf = (t) => t * Math.PI / 180, numberOf = (id) => code(String(id)) >>> 8;

export function createViews(world, look, backing) {
  /* ---- from above ---- */
  const tiles = new Map(); let tileStamp = -1, mask = null, maskKey = "";
  // The ground of one piece at one size, painted once: two numbers a character, its colour and its glyph.
  function tile(i, j, u) {
    if (world.stamp !== tileStamp) { tiles.clear(); tileStamp = world.stamp; } const k = `${i}:${j}:${u}`; let t = tiles.get(k); if (t) return t; if (tiles.size > 120) tiles.clear();
    const S = world.piece, w = Math.round(S / u), h = Math.round(S / u / 2), bg = new Int32Array(w * h), ch = new Uint16Array(w * h), road = new Uint8Array(w * h), s = [0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = i * S + (x + 0.5) * u, Y = (j + 1) * S - (y + 0.5) * u * 2, n = y * w + x; if (!world.inside(X, Y)) { bg[n] = -1; continue; }
      const stuff = world.stuff(X, Y), q = STUFF[stuff] ?? STUFF.grass; world.slope(X, Y, s); const light = 1 + Math.max(-0.3, Math.min(0.3, (s[0] - s[1]) * 0.9)) + (world.height(X, Y) - 3.5) * 0.012, r = roll(7, Math.floor(X / u), Math.floor(Y / u));
      bg[n] = shade(q.color, Math.round(light * 16) / 16); road[n] = stuff === "street" ? 1 : 0; ch[n] = (stuff === "street" ? (r < 0.05 ? "." : " ") : stuff === "water" ? (r < 0.16 ? "~" : " ") : r < 0.05 ? "\"" : r < 0.13 ? "'" : r < 0.2 ? "," : " ").charCodeAt(0);
    }
    tiles.set(k, (t = { bg, ch, road, w, h })); return t;
  }
  function above(g, cam, scene) {
    const { u } = cam, { cols, rows } = g, S = world.piece, x0 = Math.round(cam.x / u - cols / 2), y0 = Math.round(cam.y / u / 2 + rows / 2), W = Math.round(S / u), H = W / 2, v = { kind: "above", u, x0, y0 };
    for (let cy = 0; cy < rows; cy++) { const gy = y0 - cy - 1, j = Math.floor(gy / H), ty = H - 1 - (gy - j * H); for (let cx = 0; cx < cols;) { const gx = x0 + cx, i = Math.floor(gx / W), t = tile(i, j, u), from = gx - i * W, n = Math.min(cols - cx, W - from); for (let k = 0; k < n; k++) { const q = ty * W + from + k, b = t.bg[q]; if (b < 0) g.set(cx + k, cy, ((gx + k) * 7 + gy * 13) % 29 === 0 ? "." : " ", 0x4a443a, PAPER); else if (!backing.on) g.set(cx + k, cy, t.road[q] ? 58 : t.ch[q], t.road[q] ? 0x5c5e66 : b, PAPER); else g.set(cx + k, cy, t.ch[q], mixColor(b, 0x14200c, 0.35), b); } cx += n; } }
    const at = (x, y) => [x / u - x0, y0 - y / u / 2], all = world.between((x0 - 20) * u, (x0 + cols + 20) * u, { y0: (y0 - rows) * 2 * u - 16, y1: y0 * 2 * u + 16, out: [] }); if (scene.ghost) all.push(scene.ghost); all.sort((a, b) => a.up + a.h - b.up - b.h);
    // Shadows first, all to one side, then the things, the low ones under the high.
    for (const t of all) footprint(g, t, at, u, Math.min(4, t.h * 0.3), (x, y, i) => { if (g.bg[i] !== PAPER) { g.bg[i] = mixColor(g.bg[i], 0x10180c, 0.34); } });
    for (const t of all) { if (t.id === scene.hide) continue; const q = LOOKS[t.kind] ?? null, n = numberOf(t.from === "ghost" ? t.was ?? t.id : t.id), lit = t === scene.ghost || t.id === scene.picked; footprint(g, t, at, u, 0, (x, y, i, a, b) => { let c = q ? q.top(a, b, n) : 0x8a8a84; if (c < 0) return; if (lit) c = mixColor(c, MARK, 0.45); g.ch[i] = t.kind === "tree" ? (roll(n, x - Math.round(at(t.x, 0)[0]), y - Math.round(at(0, t.y)[1])) < 0.3 ? 38 : 32) : 32; g.bg[i] = c; g.fg[i] = shade(c, 0.72); }); }
    zonesAbove(g, v, scene);
    for (const b of scene.birds) { const [x, y] = at(b.x, b.y); if (b.kind === "eagle") eagleAbove(g, x, y, b, u); else bird(g, Math.round(x), Math.round(y), b); }
    const [mx, my] = at(scene.me.x, scene.me.y), px = Math.round(mx - 0.5), py = Math.round(my - 0.5); for (const [dx, ch] of [[-1, "["], [0, "@"], [1, "]"]]) dot(g, px + dx, py, ch, 0xfff4dc, 0xd0482e);
    if (scene.goal) { const [x, y] = at(scene.goal.x, scene.goal.y); dot(g, Math.round(x - 0.5), Math.round(y - 0.5), "x", 0x1a1410, MARK); }
    if (scene.drawn) for (const p of scene.drawn) { const [x, y] = at(p[0], p[1]); dot(g, Math.floor(x), Math.floor(y), "*", 0x1a1410, MARK); }
    return { ...v, pick: (cx, cy) => ({ x: (x0 + cx) * u, y: (y0 - cy) * u * 2 }) };
  }
  // Each character of the grid that a thing covers, and where in the thing that is.
  function footprint(g, t, at, u, off, each) {
    const c = Math.cos(turnOf(t.turn)), s = Math.sin(turnOf(t.turn)), W = Math.max(t.w / 2, u * 0.5), D = Math.max(t.d / 2, u * 0.9), r = Math.hypot(W, D), [mx, my] = at(t.x + off, t.y - off), round = t.kind === "tree" || t.kind === "bush" || t.kind === "rock";
    for (let y = Math.max(0, Math.floor(my - r / u / 2)); y <= Math.min(g.rows - 1, my + r / u / 2); y++) for (let x = Math.max(0, Math.floor(mx - r / u)); x <= Math.min(g.cols - 1, mx + r / u); x++) { const dx = (x + 0.5 - mx) * u, dy = -(y + 0.5 - my) * u * 2, a = (dx * c + dy * s) / W, b = (dy * c - dx * s) / D; if (Math.abs(a) <= 1 && Math.abs(b) <= 1 && (!round || a * a + b * b <= 1)) each(x, y, y * g.cols + x, a, b); }
  }
  // Where zones lie: their edge as a line of dots, a little of its colour inside. Worked out again only when something moved.
  function zonesAbove(g, v, scene) {
    const zones = scene.zones, key = [v.x0, v.y0, v.u, g.cols, g.rows, world.stamp, scene.zone, zones.length].join(), n = g.cols * g.rows;
    if (key !== maskKey) {
      maskKey = key; mask = new Uint8Array(n);
      for (const z of zones) { const s = world.shape({ ...z, up: undefined }), b = s.box, X0 = Math.max(0, Math.floor(b[0] / v.u - v.x0) - 1), X1 = Math.min(g.cols - 1, Math.ceil(b[2] / v.u - v.x0) + 1), Y0 = Math.max(0, Math.floor(v.y0 - b[3] / v.u / 2) - 1), Y1 = Math.min(g.rows - 1, Math.ceil(v.y0 - b[1] / v.u / 2) + 1), has = (x, y) => s.has((v.x0 + x + 0.5) * v.u, (v.y0 - y - 0.5) * v.u * 2); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (has(x, y)) { const edge = !has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1), k = edge ? (z.id === scene.zone ? 4 : 2) : z.id === scene.zone ? 3 : 1; const i = y * g.cols + x; if (k > mask[i]) mask[i] = k; } }
    }
    for (let i = 0; i < n; i++) { const k = mask[i]; if (!k || (backing.on && g.bg[i] === PAPER)) continue; if (!backing.on) { if (k === 2 || k === 4) { g.ch[i] = k === 4 ? 43 : 183; g.fg[i] = k === 4 ? 0xfff4dc : MARK; g.bg[i] = PAPER; } continue; } if (k === 2 || k === 4) { g.ch[i] = k === 4 ? 43 : 183; g.fg[i] = k === 4 ? 0xfff4dc : MARK; g.bg[i] = mixColor(g.bg[i], k === 4 ? 0xd08a20 : 0x3a2a10, k === 4 ? 0.7 : 0.45); } else g.bg[i] = mixColor(g.bg[i], MARK, k === 3 ? 0.24 : 0.1); }
  }

  /* ---- from the side: what stands in rows one behind the other, the far ones paler ---- */
  const BANDS = [64, 50, 38, 28, 20, 13, 7, 3, 0];      // metres back; and each metre back stands a little higher in the picture, as on a stage
  const back = (y) => Math.max(0, y) * RISE;
  function aside(g, cam, scene) {
    const { u } = cam, { cols, rows } = g, x0 = Math.round(cam.x / u - cols / 2), base = Math.round(cam.up / u / 2 + rows * 0.8), y = scene.me.y, row = (h) => base - h / u / 2, sky = (r) => SKY[Math.min(SKY.length - 1, Math.floor(r / rows * SKY.length * 1.35))], off = (x) => !world.inside(x, y);
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) g.set(cx, cy, " ", 0, !backing.on ? PAPER : off((x0 + cx + 0.5) * u) ? 0x1a1a1c : sky(cy));
    const all = world.between((x0 - 20) * u, (x0 + cols + 20) * u, { y0: y - 4, y1: y + BANDS[0] + 8, out: [] }); if (scene.ghost) all.push(scene.ghost);
    for (let b = 0; b < BANDS.length; b++) {
      const yb = y + BANDS[b], next = b + 1 < BANDS.length ? y + BANDS[b + 1] : y - 4, far = BANDS[b] / BANDS[0] * 0.62, haze = (c) => (far ? mixColor(c, 0xb2d0da, far) : c), from = b ? yb : yb + 8;
      for (let cx = 0; cx < cols; cx++) { const X = (x0 + cx + 0.5) * u; if (!world.inside(X, yb)) continue; const q = STUFF[world.stuff(X, yb)] ?? STUFF.grass, top = Math.round(row(world.height(X, yb) + back(yb - y))), near = b === BANDS.length - 1, end = near ? rows : Math.min(rows, top + Math.ceil(26 / (b + 2)) + 12); for (let cy = Math.max(0, top); cy < end; cy++) { const deep = cy - top, c = haze(near && deep > 2 ? shade(0x8a6a44, 1 - Math.min(0.4, deep * 0.03)) : shade(q.color, deep ? 0.94 : 1.1)), r = roll(11, x0 + cx, cy - base); if (!backing.on) { g.set(cx, cy, deep === 0 ? (q === STUFF.street ? "=" : q === STUFF.water ? "~" : "\"") : near && r < 0.05 ? "." : " ", c, PAPER); continue; } g.set(cx, cy, near ? (deep === 0 && q === STUFF.grass ? (r < 0.3 ? "\"" : " ") : r < 0.04 ? "." : " ") : " ", shade(c, 0.7), c); } }
      for (const t of all.filter((t) => t.y <= from && (t.y > next || (b === BANDS.length - 1 && t.y > y - 4))).sort((p, q) => q.y - p.y)) if (t.id !== scene.hide) face(g, t, x0, u, row, haze, scene);
    }
    // Zones that reach this row: a band of dots from the ground up, as far as they go.
    for (const z of scene.zones) { const s = world.shape(z), b = s.box, lit = z.id === scene.zone; if (b[3] < y - 30 || b[1] > y + 30) continue; for (let cx = Math.max(0, Math.floor(b[0] / u - x0)); cx < Math.min(cols, b[2] / u - x0); cx++) { const X = (x0 + cx + 0.5) * u; if (!s.has(X, y, z.up ? z.up[0] : 0)) continue; const edge = !s.has(X - u, y, z.up ? z.up[0] : 0) || !s.has(X + u, y, z.up ? z.up[0] : 0), foot = Math.round(row(world.height(X, y))); for (let cy = Math.max(0, foot - 22); cy < Math.min(rows, foot + 1); cy++) { const i = cy * cols + cx; if (edge && (cy & 1)) { g.ch[i] = 124; g.fg[i] = lit ? 0xfff4dc : 0x7a4a08; } else if (cy === foot) g.bg[i] = mixColor(g.bg[i], MARK, lit ? 0.7 : 0.45); } } }
    for (const b of scene.birds) bird(g, Math.round(b.x / u - x0), Math.round(row(world.height(b.x, b.y) + b.up + back(b.y - y))), b);
    const mx = Math.round(scene.me.x / u - x0), my = Math.round(row(world.height(scene.me.x, scene.me.y))), step = scene.me.walks && (Math.floor(scene.time * 8) & 1); for (const [dx, dy, c, f, h] of [[-1, -3, " ", 0, 0xe8b890], [0, -3, scene.me.left ? " " : "'", 0x2a1a10, 0xe8b890], [-1, -2, " ", 0, 0xd0482e], [0, -2, " ", 0, 0xd0482e], [step ? -2 : -1, -1, " ", 0, 0x3c5a80], [step ? 1 : 0, -1, " ", 0, 0x3c5a80]]) dot(g, mx + dx, my + dy, c, f, h);
    if (scene.goal) dot(g, Math.round(scene.goal.x / u - x0), Math.round(row(world.height(scene.goal.x, y))), "x", 0x1a1410, MARK);
    if (scene.drawn) { const a = scene.drawn[0][0], c = scene.drawn.at(-1)[0]; for (let cx = Math.floor(Math.min(a, c) / u - x0); cx <= Math.max(a, c) / u - x0; cx++) dot(g, cx, Math.round(row(world.height((x0 + cx + 0.5) * u, y))), "*", 0x1a1410, MARK); }
    return { kind: "side", pick: (cx, cy) => { const x = (x0 + cx) * u; return { x, y, up: (base - cy) * u * 2 - world.height(x, y) }; } };
  }
  function face(g, t, x0, u, row, haze, scene) {
    const q = LOOKS[t.kind], a = Math.abs(Math.cos(turnOf(t.turn))), w = Math.max(t.kind === "tree" || t.kind === "bush" || t.kind === "rock" || t.kind === "church" ? t.w : t.w * a + t.d * Math.sqrt(1 - a * a), u), n = numberOf(t.was ?? t.id), foot = Math.round(row(world.height(t.x, t.y) + t.up + back(t.y - scene.me.y))), tall = Math.max(1, Math.round(t.h / u / 2)), lit = t === scene.ghost || t.id === scene.picked, l = Math.round((t.x - w / 2) / u - x0), c = Math.max(1, Math.round(w / u));
    for (let y = 0; y < tall; y++) for (let x = 0; x < c; x++) { const cx = l + x, cy = foot - 1 - y; if (cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows) continue; let col = q ? q.side(c > 1 ? (x + 0.5) / c * 2 - 1 : 0, (y + 0.5) / tall, n) : 0x8a8a84; if (col < 0) continue; if (lit) col = mixColor(col, MARK, 0.45); col = haze(col); g.set(cx, cy, t.kind === "tree" && y > tall * 0.28 && roll(n, x, y) < 0.22 ? "&" : " ", shade(col, 0.74), col); }
  }
  // An eagle from above, larger than life so that it can be found: wings across the way it flies, a pale head, its shadow beside it.
  function eagleAbove(g, mx, my, b, u) {
    const c = Math.cos(turnOf(b.turn)), s = Math.sin(turnOf(b.turn)), up = Math.floor(b.beat) & 1, span = up ? 5.4 : 4.2;
    for (const shadow of [true, false]) for (let y = -4; y <= 4; y++) for (let x = -7; x <= 7; x++) {
      const X = Math.round(mx) + x + (shadow ? 4 : 0), Y = Math.round(my) + y + (shadow ? 2 : 0), e = x + 0.5, f = -(y + 0.5) * 2, a = (e * c + f * s), w = Math.abs(f * c - e * s); if (X < 0 || Y < 0 || X >= g.cols || Y >= g.rows) continue; const i = Y * g.cols + X;
      const head = a > 1.6 && a < 3.6 && w < 1.1, body = a > -2.6 && a <= 1.6 && w < 1.1, tail = a <= -2.6 && a > -4.2 && w < 1.7, wing = w < span && a < 1.5 - w * 0.34 && a > -1.3 - w * 0.2; if (!(head || body || tail || wing)) continue;
      if (shadow) { if (g.bg[i] !== PAPER) g.bg[i] = mixColor(g.bg[i], 0x10180c, 0.4); continue; } const col = head ? 0xfaf6e8 : tail ? 0xe8dcc0 : body ? 0x5a3c24 : w > span - 1.4 ? 0x3a281a : 0x8a5c34; g.set(X, Y, " ", col, col);
    }
  }
  const BODY = [[-2, 0, " ", 0, 0x5a3c24], [-1, 0, " ", 0, 0x5a3c24], [0, 0, " ", 0, 0xfaf6e8], [1, 0, ">", 0x3a281a, 0xf0b62c]];
  function bird(g, x, y, b) { const up = Math.floor(b.beat) & 1, big = b.kind === "eagle", c = big ? 0x6e4a2c : 0x22242a; for (const [dx, dy, ch, f, h] of big ? (up ? [[-5, -2, " ", 0, 0x3a281a], [-4, -2, " ", 0, 0x8a5c34], [-3, -1, " ", 0, 0x8a5c34], [-2, -1, " ", 0, c], [3, -2, " ", 0, 0x8a5c34], [4, -2, " ", 0, 0x3a281a], [2, -1, " ", 0, 0x8a5c34], [1, -1, " ", 0, c], ...BODY] : [[-5, 1, " ", 0, 0x3a281a], [-4, 1, " ", 0, 0x8a5c34], [-3, 0, " ", 0, 0x8a5c34], [3, 1, " ", 0, 0x8a5c34], [4, 1, " ", 0, 0x3a281a], [2, 0, " ", 0, 0x8a5c34], ...BODY]) : [[0, 0, up ? "v" : "-", c], [1, 0, up ? " " : "-", c]]) { if (!big && dx === 1 && up) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.cols || Y >= g.rows) continue; const i = Y * g.cols + X; g.ch[i] = ch.charCodeAt(0); g.fg[i] = f; if (h !== undefined) g.bg[i] = h; } }
  const dot = (g, x, y, ch, fg, bg) => { if (x >= 0 && y >= 0 && x < g.cols && y < g.rows) g.set(x, y, ch, fg, bg); };

  /* ---- in 3D ---- */
  const renderer = createMeshRenderer(), models = createModels(world, { stuff: STUFF, step: 8, over: 0.14 }), walk = world.walker({ reach: 120, most: 3 }), shown = new Map(); let fences = [], fenceKey = "";
  function round(g, cam, scene) {
    const n = walk.move(scene.me.x, scene.me.y); for (const p of n.went) shown.delete(p.key); for (const p of n.came) shown.set(p.key, models.piece(p));
    const me = scene.me, h = world.height(me.x, me.y), a = turnOf(cam.turn), flat = Math.cos(cam.tilt) * cam.far, to = [me.x, h + 2.5, -me.y], pos = [me.x - Math.cos(a) * flat, 0, -(me.y - Math.sin(a) * flat)]; pos[1] = Math.max(h + 2.5 + Math.sin(cam.tilt) * cam.far, world.height(pos[0], -pos[2]) + 1.5);
    const camera = { pos, look: to, fov: g.cols > g.rows * 2.4 ? 46 : 58 }, size = { cols: g.cols, rows: g.rows, aspect: 2 }, eye = createCamera(camera, size), fx = eye.fw[0], fz = eye.fw[2], meshes = [];
    for (const p of shown.values()) { const mx = (p.x0 + p.x1) / 2 - pos[0], mz = -(p.y0 + p.y1) / 2 - pos[2]; if (mx * fx + mz * fz > -(p.x1 - p.x0) * 0.75) meshes.push(...p.meshes); }
    meshes.push(...models.thing({ id: "me", kind: "me", x: me.x, y: me.y, up: 0, turn: me.turn, size: 1 })); for (const b of scene.birds) meshes.push(...models.thing({ id: b.id, kind: b.kind, x: b.x, y: b.y, up: b.up, turn: b.turn, size: b.kind === "eagle" ? 1.5 : 1.2 }));
    if (scene.ghost) meshes.push(...models.thing(scene.ghost).map((m) => ({ ...m, color: mixColor(m.color, MARK, 0.5) }))); if (scene.goal) meshes.push({ ...models.thing({ id: "goal", kind: "goal", x: scene.goal.x, y: scene.goal.y, up: 0, turn: 0, size: 1 })[0], color: MARK, emit: { ch: "x" } });
    // Little posts round each zone.
    const key = world.stamp + "|" + scene.zone; if (key !== fenceKey) { fenceKey = key; fences = []; for (const z of scene.zones) for (const [x, y] of rim(z)) if (world.inside(x, y)) fences.push({ ...models.thing({ id: z.id, kind: "post", x, y, up: 0, turn: 0, size: z.id === scene.zone ? 1.5 : 1 })[0], color: z.id === scene.zone ? 0xfff4dc : MARK, emit: { ch: z.id === scene.zone ? "#" : "|" } }); } meshes.push(...fences);
    renderer.render(g, { camera, meshes, sun: { dir: [0.5, -0.8, -0.35], col: [1, 0.96, 0.88], power: 0.85 }, ambient: [0.34, 0.36, 0.4], outline: false }, { look, backing: backing.on ? { on: true, behind: (albedo, tone = 0.6) => shade(albedo, 0.5 + tone * 0.72) } : null, aspect: 2, ground: PAPER });
    const d = renderer.depth; for (let cy = 0; cy < g.rows; cy++) { const c = SKY[Math.min(SKY.length - 1, Math.floor(cy / g.rows * SKY.length * 1.6))]; for (let cx = 0; cx < g.cols; cx++) if (d[cy * g.cols + cx] === Infinity) g.set(cx, cy, " ", 0, backing.on ? c : PAPER); }
    veil(g, d, { from: 70, to: 125, color: backing.on ? SKY[3] : PAPER });
    return { kind: "3d", pick: (cx, cy) => { const q = models.hit(pos, eye.ray(cx, cy), 400); return q && world.inside(q.x, q.y) ? q : null; }, left: n.left };
  }
  /** Spots round the edge of a zone, some metres apart. */
  function rim(z) {
    const out = [], along = (P, close) => { for (let i = 0; i < P.length - (close ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } };
    if (z.at) { const n = Math.max(6, Math.round(z.r * 1.6)); for (let k = 0; k < n; k++) out.push([z.at[0] + Math.cos(k / n * Math.PI * 2) * z.r, z.at[1] + Math.sin(k / n * Math.PI * 2) * z.r]); } else if (z.poly) along(z.poly, true); else if (z.box) along([[z.box[0], z.box[1]], [z.box[2], z.box[1]], [z.box[2], z.box[3]], [z.box[0], z.box[3]]], true); return out;
  }
  return { above, side: aside, "3d": round, get waiting() { return walk.pieces.size !== shown.size; } };
}
export { TRANSPARENT };
