/* ----- bursts: what an explosion looks like, in characters -----------------
 *
 * A ball of fire that swells and breaks up, sparks that fall, smoke that rises
 * and thins out, a glow on what is near and a burnt patch on the ground.
 *
 *   const bursts = createBursts();
 *   bursts.add({ x: 20, y: 0.4, size: 1.8 }, time);        // where something went off
 *   drawGround(grid); bursts.drawBurnt(grid, time, view);
 *   drawThings(grid); bursts.draw(grid, time, view);
 *
 * Picture only: for the push there is `fried-blast`, and either goes without
 * the other. What a burst looks like follows from its age alone, so nothing
 * has to be stepped, a pause holds it still, and the same seed gives the same.
 *
 * x and y are in the game's own units, y upwards, and `view` says what the
 * picture shows: `{ x, y }` its left and bottom edge, `unit` how wide a
 * character is, `aspect` how much taller than wide, `floor(x)` how high the
 * ground is, where there is one.
 *
 * It jumps from picture to picture, 12 a second, as 8-bit has it; `smooth`
 * goes from there (0) to as fine as the screen shows (1).
 *
 * With the air of `fried-pressure` beside it, `bursts.drawAir` bends the picture
 * as the wave goes by, and a mist hangs in the pull behind it. `breath` and
 * `slow` of a burst have its fire and smoke swell, be drawn in and rise again.
 *
 * Flashes: never more than two in a second, however many go off, and none
 * with `calm`, for who asks for less motion.
 * -------------------------------------------------------------------------- */
import { mixColor } from "./fried-grid.js";

/** From the coolest to the hottest. */
export const BURST_COLORS = Object.freeze([0x4a1408, 0x8a260c, 0xcc4a12, 0xf08020, 0xffc040, 0xfff0a8]);
/** Smoke, its shaded side and its light side. */
export const BURST_SMOKE = Object.freeze([0x2c2826, 0x7c746c]);
const GLYPHS = [".", ":", "*", "%", "#", "@"].map((c) => c.charCodeAt(0)), PUFFS = [".", ":", "o", "O"].map((c) => c.charCodeAt(0)), SPARKS = ["*", "+", "'", "."].map((c) => c.charCodeAt(0));
const WHITE = 0xfffbe8, BLACK = 0x120c08, GLOW = 0xff9a3c, MIST = 0xd8e2ea, FULL = { x: 0, y: 0, unit: 1, aspect: 2, floor: null };

const hash = (x, y, seed) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// (Where a cell is and how lumpy it is there go by way of one list: a number with a fraction that is handed to a function, or given back by one, is a new little thing to throw away, a hundred thousand of them a second.)
const AT = new Float64Array(3);
// Lumps, at AT[0], AT[1], into AT[2]: between the corners of a square it goes over softly.
function lumps(seed) {
  const x = AT[0], y = AT[1], a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const top = hash(a, b, seed) * (1 - u) + hash(a + 1, b, seed) * u, low = hash(a, b + 1, seed) * (1 - u) + hash(a + 1, b + 1, seed) * u; AT[2] = top * (1 - v) + low * v;
}
function rough(seed) { const x = AT[0], y = AT[1]; lumps(seed); const k = AT[2] * 0.65; AT[0] = x * 2.3 + 7; AT[1] = y * 2.3; lumps(seed + 1); AT[2] = k + AT[2] * 0.35; }
// A bump from `a` to `b`, 1 at its highest.
const bump = (t, a, b) => { const u = (t - a) / (b - a); return u > 0 && u < 1 ? 16 * u * u * (1 - u) * (1 - u) : 0; };
const num = (v, of, least, most) => (typeof v !== "number" || v !== v ? of : v < least ? least : v > most ? most : v);

/**
 * max: how many at once, the oldest goes first; burnt: how many patches stay on the ground; burns: seconds that the ground goes on burning (see `bed`);
 * smooth: 0, 12 pictures a second, to 1; calm: no flash; colors, smoke: as BURST_COLORS and BURST_SMOKE.
 */
export function createBursts({ max = 32, burnt = 24, burns = 3, smooth = 0, calm = false, seed = 1, colors = BURST_COLORS, smoke = BURST_SMOKE } = {}) {
  if (!Array.isArray(colors) || colors.length < 2) throw new TypeError("createBursts: colors is a list of two or more, 0xRRGGBB, from the coolest to the hottest");
  if (!Array.isArray(smoke) || smoke.length !== 2) throw new TypeError("createBursts: smoke is two colours, its shaded side and its light side");
  /** @type {any[]} */ const live = [], /** @type {any[]} */ patches = [], /** @type {number[]} */ flashes = [], /** @type {number[]} */ mists = [], misty = new WeakMap(); let /** @type {any} */ was = null, count = 0;
  const beat = (t) => { const s = num(bursts.smooth, 0, 0, 1), rate = 12 + 48 * s; return s >= 1 ? t : Math.floor(t * rate + 1e-6) / rate; };
  const ramp = (h) => { const s = num(bursts.smooth, 0, 0, 1), n = colors.length - 1, at = Math.max(0, Math.min(1, h)) * n, i = Math.min(n - 1, Math.floor(at)); return s > 0 ? mixColor(colors[i], colors[i + 1], (at - i) * s) : colors[Math.round(at)]; };
  const see = (v) => { const o = { ...FULL, ...v }; if (!(o.unit > 0)) o.unit = 1; if (!(o.aspect > 0)) o.aspect = 2; return o; };

  // The cells of the picture that lie in a box round (x, y), into B: its first and last column, its first and last row. Who draws goes through them himself: a function for each cell would cost more than the drawing.
  const B = new Int32Array(4);
  function box(grid, v, x, y, wide, tall) {
    const w = v.unit, h = v.unit * v.aspect;
    B[0] = Math.max(0, Math.min(grid.cols, Math.floor((x - wide - v.x) / w))); B[1] = Math.max(-1, Math.min(grid.cols - 1, Math.ceil((x + wide - v.x) / w))); B[2] = Math.max(0, Math.min(grid.rows, Math.floor(grid.rows - (y + tall - v.y) / h))); B[3] = Math.max(-1, Math.min(grid.rows - 1, Math.ceil(grid.rows - (y - tall - v.y) / h)));
  }
  // How far a burst is, from its age: the ball's radius and heat, the smoke's radius, height and how much is left of it.
  function stage(b, time, out) {
    const t = Math.max(0, beat(time - b.time)) / b.long, grow = Math.min(1, t / 0.2); out.t = t;
    out.ball = b.size * (0.45 + 0.55 * (1 - (1 - grow) * (1 - grow))); out.hot = t < 0.15 ? 1.25 : 1.25 - ((t - 0.15) / 0.5) * 1.6; out.rise = b.size * 1.1 * Math.max(0, t - 0.1);
    out.puff = b.size * (0.85 + 0.4 * Math.min(2.6, t)); out.thick = t < 0.1 ? -1 : t < 0.7 ? 0.8 : 0.8 - ((t - 0.7) / 1.9) * 1.25; out.blown = 1;
    // (the air goes out with it, draws it in again and lets go: first the fire, and the smoke after it)
    if (b.breath > 0) { const k = b.breath, goes = bump(t, 0.02, 0.45), comes = bump(t, 0.2, 0.95), after = bump(t, 0.3, 1.3); out.ball *= 1 + k * (0.3 * goes - 0.55 * comes); out.puff *= 1 + k * (0.25 * goes - 0.45 * after); out.rise *= 1 - 0.6 * k * after; out.blown = 1 - 0.5 * k * comes; }
    return out;
  }
  const at = {}; let off = new Float64Array(64), thin = new Float64Array(64);   // (how far the air bends the picture and how misty it is, for each half of a character from a wave's middle)

  const bursts = {
    smooth, calm,
    /** Those that can still be seen. */
    list: live,
    /** One more, from `time` on. size: how far its ball of fire goes from its middle; breath: 0 to 1, how much the air draws it in again after it swelled; slow: how many times as long all of it takes. -> the burst */
    add({ x = 0, y = 0, size = 1, breath = 0, slow = 1 } = {}, time = 0) {
      const s = num(size, 1, 1e-3, 1e6), b = { x: num(x, 0, -1e12, 1e12), y: num(y, 0, -1e12, 1e12), size: s, time: num(time, 0, -1e12, 1e12), long: 0.9 * num(slow, 1, 0.1, 100), breath: num(breath, 0, 0, 1), seed: (seed * 7919 + count++ * 104729) | 0, flash: false };
      while (flashes.length && !(flashes[0] > b.time - 1 && flashes[0] <= b.time)) flashes.shift();
      if (!bursts.calm && flashes.length < 2) { b.flash = true; flashes.push(b.time); }
      live.push(b); if (live.length > max) live.shift(); patches.push(b); if (patches.length > burnt) patches.shift(); return b;
    },
    /** The burnt ground. After the ground and before what stands on it. With a `floor`, only where a burst was near it. */
    drawBurnt(grid, time, view) {
      const v = see(view);
      for (const b of patches) {
        const grow = Math.min(1, Math.max(0, beat(time - b.time)) / (0.3 * b.long)), wide = b.size * 1.15 * grow; if (!(wide > 0)) continue; const floor = v.floor ? v.floor(b.x) : b.y; if (!(b.y - floor < b.size)) continue;
        const { cols, rows, fg, bg } = grid, w = v.unit, h = v.unit * v.aspect; box(grid, v, b.x, floor, wide, v.floor ? Math.max(b.size * 0.4, h) + b.size : wide);
        for (let c = B[0], c1 = B[1], r0 = B[2], r1 = B[3]; c <= c1; c++) { const px = v.x + (c + 0.5) * w, dx = px - b.x, low = v.floor ? v.floor(px) : 0; for (let r = r0; r <= r1; r++) {
          const py = v.y + (rows - r - 0.5) * h, dy = py - floor, above = py - low; if (v.floor && !(above < 0)) continue;
          const q = (dx * dx + (v.floor ? 0 : dy * dy)) / (wide * wide), edge = 1 - q + (hash(Math.round(dx / w), Math.round(dy / w), b.seed) - 0.5) * 0.5; if (!(edge > 0)) continue;
          if (v.floor && !(-above < Math.max(b.size * 0.3 * edge, h))) continue; const i = r * cols + c, k = edge > 0.45 ? 0.75 : 0.45; bg[i] = mixColor(bg[i], BLACK, k); fg[i] = mixColor(fg[i], BLACK, k * 0.8);
        } }
      }
    },
    /** Fire, sparks, smoke and glow, over all that is drawn. -> how many can be seen */
    draw(grid, time, view) {
      const v = see(view), lift = v.floor ? 0 : 1, { cols, rows, ch, fg, bg } = grid, w = v.unit, h = v.unit * v.aspect; for (let k = 0; k < live.length; k++) { const b = live[k]; if (beat(time - b.time) / b.long > 2.6) live.splice(k--, 1); }
      // (all of the smoke first, so that no smoke lies over a younger one's fire)
      for (const b of live) { stage(b, time, at); if (time < b.time || !(at.thick > -0.65)) continue; const R = at.puff, f = 2.4 / b.size;
        const y = b.y + at.rise, much = at.thick, t = at.t; box(grid, v, b.x, y, R, R);
        for (let c = B[0], c1 = B[1], r0 = B[2], r1 = B[3]; c <= c1; c++) { const px = v.x + (c + 0.5) * w, dx = px - b.x, low = v.floor ? v.floor(px) : 0; for (let r = r0; r <= r1; r++) {
          const py = v.y + (rows - r - 0.5) * h, dy = py - y; if (!lift && py - low < 0) continue; const q = (dx * dx + dy * dy) / (R * R); if (q > 1) continue; AT[0] = dx * f; AT[1] = dy * f - t * 1.2; rough(b.seed); const thick = much + (AT[2] - 0.5) * 1.3 - q * 0.8; if (!(thick > 0)) continue;
          AT[0] = dx * f * 1.7; AT[1] = dy * f * 1.7; lumps(b.seed + 5); const i = r * cols + c, light = 0.5 + dy / R / 2 + (AT[2] - 0.5) * 0.7, tone = mixColor(smoke[0], smoke[1], light < 0.35 ? 0 : light < 0.7 ? 0.5 : 1), k = Math.min(0.92, 0.45 + thick); bg[i] = mixColor(bg[i], tone, k); fg[i] = mixColor(tone, smoke[light < 0.5 ? 1 : 0], 0.45); ch[i] = PUFFS[Math.min(3, Math.floor(thick * 5))];
        } }
      }
      // (the glow on what is near: strong for a moment if there is a flash, and weak while it burns. The four youngest: twenty of them would only be dearer)
      for (let k = live.length - 1, glows = 0; k >= 0 && glows < 4; k--) { const b = live[k]; if (time < b.time) continue; stage(b, time, at); if (!(at.hot > 0.05)) continue; glows++;
        const flash = b.flash && beat(time - b.time) < 1 / 12 - 1e-6, far = b.size * (flash ? 5 : 3), much = flash ? 0.5 : 0.25 * Math.min(1, at.hot), tint = flash ? WHITE : GLOW;
        const even = bursts.smooth > 0; box(grid, v, b.x, b.y, far, far);
        for (let c = B[0], c1 = B[1], r0 = B[2], r1 = B[3]; c <= c1; c++) { const dx = v.x + (c + 0.5) * w - b.x; for (let r = r0; r <= r1; r++) { const dy = v.y + (rows - r - 0.5) * h - b.y, q = 1 - Math.sqrt(dx * dx + dy * dy) / far; if (!(q > 0)) continue; const i = r * cols + c, k = (even ? q : Math.ceil(q * 4) / 4) * much; bg[i] = mixColor(bg[i], tint, k); fg[i] = mixColor(fg[i], tint, k); } }
      }
      for (const b of live) { if (time < b.time) continue; stage(b, time, at); const R = at.ball * 1.15, f = 2.2 / b.size, first = b.flash && at.t < 1 / 12 / b.long;
        if (at.hot > -0.6) { const y = b.y + at.rise * 0.6, hot = at.hot, ball = at.ball, t = at.t; box(grid, v, b.x, y, R, R); for (let c = B[0], c1 = B[1], r0 = B[2], r1 = B[3]; c <= c1; c++) { const px = v.x + (c + 0.5) * w, dx = px - b.x, low = v.floor ? v.floor(px) : 0; for (let r = r0; r <= r1; r++) {
          const py = v.y + (rows - r - 0.5) * h, dy = py - y; if (!lift && py - low < 0) continue; AT[0] = dx * f; AT[1] = dy * f - t * 3; rough(b.seed + 2); const q = (dx * dx + dy * dy) / (ball * ball), heat = hot - q * 1.05 + (AT[2] - 0.5) * (0.7 + t * 1.4); if (!(heat > 0.06)) continue;
          const i = r * cols + c; bg[i] = mixColor(first ? WHITE : ramp(heat), BLACK, 0.22); fg[i] = first ? WHITE : ramp(heat + 0.25); ch[i] = GLYPHS[Math.min(5, Math.floor(heat * 6))];
        } } }
        // (sparks: thrown at once, slowed by the air, and they fall)
        const n = Math.min(40, 12 + Math.round(Math.sqrt(b.size) * 6)), s = beat(time - b.time); for (let j = 0; j < n; j++) {
          const life = (0.5 + hash(j, 1, b.seed)) * b.long; if (s > life || s <= 0) continue; const turn = lift ? hash(j, 2, b.seed) * 6.2832 : 0.25 + hash(j, 2, b.seed) * 2.64, speed = b.size * (4 + 7 * hash(j, 3, b.seed)), way = ((1 - Math.exp(-2.2 * s)) / 2.2) * at.blown;
          const x = b.x + Math.cos(turn) * speed * way, y = b.y + Math.sin(turn) * speed * way - (lift ? 0 : 4 * b.size * s * s), c = Math.floor((x - v.x) / v.unit), r = Math.floor(grid.rows - (y - v.y) / (v.unit * v.aspect)); if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows || (v.floor && y < v.floor(x))) continue;
          const old = s / life, i = r * grid.cols + c; grid.ch[i] = SPARKS[Math.min(3, Math.floor(old * 4))]; grid.fg[i] = ramp(1 - old * 0.75);
        }
      }
      return live.length;
    },
    /** The front of a blast as it goes by: a bright ring `r` from its middle. much: 0 to 1. */
    drawFront(grid, x, y, r, view, much = 0.4) {
      const v = see(view), thick = v.unit * v.aspect * 0.75; if (!(r > 0 && much > 0)) return;
      const { cols, rows, fg, bg } = grid, w = v.unit, h = v.unit * v.aspect; box(grid, v, x, y, r + thick, r + thick);
      for (let c = B[0], c1 = B[1], r0 = B[2], r1 = B[3]; c <= c1; c++) { const px = v.x + (c + 0.5) * w, dx = px - x, low = v.floor ? v.floor(px) : 0; for (let q = r0; q <= r1; q++) { const py = v.y + (rows - q - 0.5) * h, dy = py - y; if (v.floor && py - low < 0) continue; const d = Math.abs(Math.sqrt(dx * dx + dy * dy) - r); if (d < thick) { const i = q * cols + c; bg[i] = mixColor(bg[i], WHITE, much); fg[i] = mixColor(fg[i], WHITE, much); } } }
    },
    /**
     * The waves of `createPressure`, over all that is drawn: the picture is bent outwards where the air is pressed together and inwards where it is drawn back, and
     * a mist hangs in the pull, as it does in damp air. bend: how many characters at most; mist: 0 to 1. The four youngest. With `calm` nothing of it. -> how many were drawn
     */
    drawAir(grid, air, time, view, { bend = 3, mist = 0.5 } = {}) {
      if (bursts.calm || !air.list.length) return 0; const v = see(view), { cols, rows, ch, fg, bg } = grid, n = cols * rows, tall = v.unit * v.aspect, most = num(bend, 3, 0, 20), fog = num(mist, 0.5, 0, 1); let drawn = 0;
      for (let k = air.list.length - 1; k >= 0 && drawn < 4; k--) {
        const w = air.list[k], R = w.front, r0 = Math.max(0, w.age * w.speed - w.behind); if (!(R > r0)) continue;
        // (a mist is a pale cloud that comes and goes: no more than two of them in a second either)
        let pale = misty.get(w); if (pale === undefined) { while (mists.length && !(mists[0] > time - 1 && mists[0] <= time)) mists.shift(); misty.set(w, pale = mists.length < 2); if (pale) mists.push(time); }
        // How far it is bent and how misty it is, for each half of a character from the middle.
        const step = v.unit / 2, m = Math.min(4096, Math.ceil(R / step) + 2); let any = false; if (off.length < m) { off = new Float64Array(m * 2); thin = new Float64Array(m * 2); }
        for (let i = 0; i < m; i++) { const p = i * step <= R ? air.press(w, i * step) : 0, o = most * (p > 0 ? p / (p + 25) : p / (8 - p)), f = p < 0 && pale ? fog * Math.min(0.6, -p / 30) : 0; off[i] = o; thin[i] = f; if (Math.abs(o) >= 0.5 || f > 0.02) any = true; } if (!any) continue; drawn++;
        if (!was || was.n !== n) was = { n, ch: new Uint32Array(n), fg: new Uint32Array(n), bg: new Uint32Array(n) }; was.ch.set(ch); was.fg.set(fg); was.bg.set(bg);
        const seen = was, even = bursts.smooth > 0, unit = v.unit; box(grid, v, w.x, w.y, R, R);
        for (let c = B[0], c9 = B[1], r5 = B[2], r9 = B[3]; c <= c9; c++) { const px = v.x + (c + 0.5) * unit, dx = px - w.x, low = v.floor ? v.floor(px) : 0; for (let r = r5; r <= r9; r++) {
          const py = v.y + (rows - r - 0.5) * tall, dy = py - w.y, d = Math.sqrt(dx * dx + dy * dy), q = Math.floor(d / step); if (q >= m || d < r0) continue; const o = off[q], f = thin[q], i = r * cols + c;
          if (Math.abs(o) >= 0.5 && d > 0) { const c1 = c - Math.round((o * dx) / d), r1 = r + Math.round((o * dy) / d / v.aspect); if (c1 >= 0 && c1 < cols && r1 >= 0 && r1 < rows) { const j = r1 * cols + c1; ch[i] = seen.ch[j]; fg[i] = seen.fg[j]; bg[i] = seen.bg[j]; } }
          if (f > 0.02 && !(v.floor && py - low < 0)) { AT[0] = dx / tall / 2; AT[1] = dy / tall / 2; lumps(3); const l = (even ? f : Math.ceil(f * 10) / 10) * (0.6 + 0.8 * AT[2]); bg[i] = mixColor(bg[i], MIST, l); fg[i] = mixColor(fg[i], MIST, l); }
        } }
      }
      return drawn;
    },
    /** What still burns on the ground, as fuel for `fire.setBed`: 0 to 1 for each of cols x rows cells, which it writes over. -> whether any does */
    bed(cells, cols, rows, time, view) {
      const v = see(view), h = v.unit * v.aspect; let any = false; cells.fill(0);
      for (const b of patches) { const age = (time - b.time) / burns; if (!(age >= 0 && age < 1)) continue; if (v.floor && !(b.y - v.floor(b.x) < b.size)) continue;
        for (let c = Math.max(0, Math.floor((b.x - b.size - v.x) / v.unit)); c < cols && v.x + c * v.unit < b.x + b.size; c++) { const px = v.x + (c + 0.5) * v.unit, q = 1 - ((px - b.x) / b.size) ** 2, r = Math.floor(rows - ((v.floor ? v.floor(px) : b.y) - v.y) / h) - 1; if (!(q > 0) || r < 0 || r >= rows || hash(c, 7, b.seed) < 0.35 + age * 0.5) continue; const i = r * cols + c; cells[i] = Math.max(cells[i], (1 - age) * (0.4 + 0.6 * q)); any = true; } }
      return any;
    },
    /** All of them gone, and the patches with them. */
    clear() { live.length = patches.length = flashes.length = mists.length = 0; },
  };
  return bursts;
}
