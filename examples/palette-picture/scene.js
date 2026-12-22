// A harbour at dusk in the rain, made as a palette picture: one colour
// palette, a picture whose every pixel is an entry of it, and ranges of the
// palette that cycle. Nothing is redrawn as a moving thing; the colours move.
//
// - The sky is a smooth gradient turned into six colours with ordered
//   dithering (ditherToPalette), so it stays still while the rest moves.
// - The sea, the lighthouse lamp and its beam cycle. The beam is a range of
//   see-through entries with one lit one: as it steps, the lit ray sweeps
//   across the sky and the sky shows through the rest.
// - The rain is a second cycle laid over the first, all see-through but a
//   drop and its tail, so the sea and the beam show between the drops.
//
// buildScene(mode) gives { still, scene, rain }: a grid painted once with
// the parts that never change, and the two cycles. Each frame the page
// copies `still` into its grid, applies `scene` then `rain`, and draws.
// mode is "blocks" (every pixel a solid cell) or "chars" (every pixel a
// character, the brighter the denser). Plain data, runs in Node too.
import { createCycle, ditherToPalette } from "../../addons/fried-cycle.js";
import { createGrid, luma, ramp } from "../../addons/fried-grid.js";

export const W = 48;
export const H = 60;
export const GROUND = 0x070605;          // behind the characters, in "chars"
const DENSE = " .:-=+*#%@";
const HORIZON = 38;

// A stable 0..1 for a pixel, so the picture is the same every time.
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// The palette, in groups. Still groups never cycle; the rest each make one range.
const GROUPS = [
  { name: "sky", colours: [0x0b1026, 0x1a2350, 0x3a3570, 0x7a4a7a, 0xc0606a, 0xf09a5a] },
  { name: "rock", colours: [0x101018, 0x1e1e2a, 0x34344a] },
  { name: "tower", colours: [0xd8d0c0, 0xa03028, 0x4a1a16] },
  { name: "sea", rate: 6, colours: [0x0c1a3a, 0x15305a, 0x24487a, 0x3a6a9a, 0x8a90b0, 0x3a6a9a, 0x24487a, 0x15305a], glyphs: ["-", "~", "~", "≈", "≈", "~", "-", "."] },
  { name: "lamp", rate: 4, colours: [0xfff4b0, 0xffc040, 0x8a5418, 0xffc040] },
  // The beam: one lit ray, one fading after it, the rest see-through.
  { name: "beam", rate: 10, colours: [0xfff0c0, 0xb89a70, null, null, null, null, null, null, null, null, null, null], glyphs: ["=", "-", null, null, null, null, null, null, null, null, null, null] },
];
export const PALETTE = [];
const START = {}, LEN = {}, GLYPH = [];
for (const g of GROUPS) {
  START[g.name] = PALETTE.length; LEN[g.name] = g.colours.length;
  g.colours.forEach((c, k) => { PALETTE.push(c); GLYPH.push(g.glyphs ? g.glyphs[k] : null); });
}
/** The sea's range, for a picture stippled into this palette. */
export const SEA = { from: START.sea, to: START.sea + LEN.sea - 1, rate: 6 };
const RANGES = GROUPS.filter((g) => g.rate).map((g) => ({ from: START[g.name], to: START[g.name] + g.colours.length - 1, rate: g.rate }));
const entry = (name, k) => START[name] + (((k % LEN[name]) + LEN[name]) % LEN[name]);
const ids = (name) => Array.from({ length: LEN[name] }, (_, k) => START[name] + k);

// The rain's own palette: a drop, its tail above it, and gaps.
const RAIN = [0x9fb2d8, null, null, null, null, null, null, null, null, null, null, 0x4a5878];
const RAIN_GLYPH = ["|", null, null, null, null, null, null, null, null, null, null, "'"];

/** The glyph a colour takes in "chars": brighter, denser. */
export const glyphOf = (c) => ramp(DENSE, Math.min(1, luma(c) * 1.25 + 0.08));
/** The glyph each palette entry carries in `mode` (null: the cell's own). */
export function glyphsFor(palette, mode, own = null) {
  if (mode === "blocks") return null;
  return palette.map((c, i) => (c === null ? null : (own && own[i]) || glyphOf(c)));
}

// The land and the lighthouse, as a function of the pixel: an entry or -1.
function solid(x, y) {
  const top = 31 + Math.round(1.5 * Math.sin(x * 0.6)) - (x > 40 ? 1 : 0);
  if (x >= 33 && y >= top) return entry("rock", y - top < 2 ? 2 : hash(x, y) < 0.3 ? 0 : 1);
  if (x >= 39 && x <= 42) {
    if (y >= 16 && y < top) return entry("tower", x === 42 ? 2 : Math.floor((y - 16) / 3) % 2);
    if (y === 15 || y === 13) return entry("tower", x === 42 ? 2 : 0);
    if (y === 14) return x === 40 || x === 41 ? entry("lamp", x) : entry("tower", 2);
  }
  if (y === 12 && x >= 39 && x <= 42) return entry("tower", 1);
  if (y === 11 && (x === 40 || x === 41)) return entry("tower", 1);
  return -1;
}

/** Build the scene for `mode` ("blocks" or "chars"). */
export function buildScene(mode = "blocks") {
  const ch = mode === "blocks" ? "█" : null;
  const glyphs = glyphsFor(PALETTE, mode, GLYPH);
  const still = createGrid(W, H).clear(32, 0, GROUND);
  const scene = createCycle(W, H, { palette: PALETTE, glyphs, ranges: RANGES });
  const rain = createCycle(W, H, { palette: RAIN, glyphs: mode === "blocks" ? null : RAIN_GLYPH, ranges: [{ from: 0, to: RAIN.length - 1, rate: 18 }] });

  // The sky: a smooth dusk, dark at the top and warm at the horizon, stippled into six colours.
  const sky = new Int32Array(W * HORIZON);
  for (let y = 0; y < HORIZON; y++) for (let x = 0; x < W; x++) {
    const t = Math.pow(y / (HORIZON - 1), 1.6) + (x / W) * 0.08;
    const c = [[0x0b, 0x10, 0x26], [0x3a, 0x35, 0x70], [0xc0, 0x60, 0x6a], [0xf8, 0xa8, 0x60]];
    const s = Math.min(2.999, t * 3), a = Math.floor(s), f = s - a;
    sky[y * W + x] = c[a].reduce((v, ch0, k) => (v << 8) | Math.round(ch0 + (c[a + 1][k] - ch0) * f), 0);
  }
  const dusk = ditherToPalette({ width: W, height: HORIZON, pixels: sky }, PALETTE, { use: ids("sky"), spread: 56 });
  for (let i = 0; i < dusk.indices.length; i++) {
    const c = PALETTE[dusk.indices[i]];
    still.set(i % W, Math.floor(i / W), ch ?? glyphOf(c), c, mode === "blocks" ? c : GROUND);
  }

  // The land and the lighthouse: still, but for the lamp.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = solid(x, y);
    if (e < 0) continue;
    if (e >= START.lamp && e < START.lamp + LEN.lamp) { scene.set(x, y, e, ch); continue; }
    const c = PALETTE[e];
    still.set(x, y, ch ?? glyphOf(c), c, mode === "blocks" ? c : GROUND);
  }

  // The sea: waves running sideways, a little uneven.
  for (let y = HORIZON; y < H; y++) for (let x = 0; x < W; x++) {
    if (solid(x, y) >= 0) continue;
    scene.set(x, y, entry("sea", Math.floor(x / 2) + y * 3 + (hash(x, y) < 0.2 ? 1 : 0)), ch);
  }

  // The beam: rays fanning out to the left from the lamp. Ray k takes beam
  // entry k, so stepping the range sweeps the lit ray across them.
  const LX = 40, LY = 14, RAYS = LEN.beam;
  for (let k = RAYS - 1; k >= 0; k--) {
    const a = Math.PI + (k / (RAYS - 1) - 0.62) * 0.7;
    for (let d = 2; d < 60; d += 0.5) {
      const x = Math.round(LX + Math.cos(a) * d), y = Math.round(LY - Math.sin(a) * d * 0.9);
      if (x < 0 || y < 0 || y >= HORIZON) break;
      if (solid(x, y) >= 0) continue;
      scene.set(x, y, entry("beam", k), ch);
    }
  }

  // The rain: most columns, each its drop at its own place, falling a cell a step.
  for (let x = 0; x < W; x++) {
    if (hash(x, 99) < 0.45) continue;
    const off = Math.floor(hash(x, 7) * RAIN.length);
    for (let y = 0; y < H; y++) rain.set(x, y, (y + off) % RAIN.length, ch);
  }

  return { still, scene, rain };
}

/**
 * The cell size to draw a `cols` x `rows` picture at in a `width` x `height`
 * CSS-pixel window, leaving `below` pixels for the controls and a 12-pixel
 * margin: square cells, as large as fit.
 */
export function fit(cols, rows, width, height, below = 60, margin = 12) {
  const w = Math.max(0, width - margin * 2), h = Math.max(0, height - margin * 2 - below);
  const cell = Math.max(1, Math.min(w / cols, h / rows));
  return { width: cell * cols, height: cell * rows, cell };
}
