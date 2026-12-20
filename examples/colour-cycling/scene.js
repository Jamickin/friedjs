// A small night scene drawn in characters, everything that moves in it
// moving by colour cycling alone: a waterfall, the foam where it lands, the
// pool's ripples running out from it, a camp fire, and the stars. Nothing is
// redrawn but the cells whose colour or glyph changed in a step.
//
// paintScene(grid, look) paints the still parts and returns the cycle that
// moves the rest; the page calls cycle.apply(grid, time) every frame.
// Plain data, runs in Node too.
import { createCycle, cycleRamp } from "../../addons/fried-cycle.js";
import { RAMPS } from "../../addons/fried-look.js";

export const COLS = 40, ROWS = 34;

// A stable 0..1 for a cell, so the scene is the same every time.
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// The palette, in ranges. Each range is { colours, glyphs?, rate, reverse?, kind }:
// kind says how a look inks it ("water" is drawn, "glow" shines by itself).
const RANGES = [
  { name: "fall", kind: "water", rate: 12,
    colours: [0x0e2d5c, 0x1a4f8f, 0x2f78c4, 0x5aa6e8, 0x9fd4ff, 0xe6f6ff, 0x9fd4ff, 0x3d8ad0],
    glyphs: ["|", "|", "¦", "|", ":", "'", "¦", "!"] },
  { name: "foam", kind: "water", rate: 9,
    colours: [0xe6f6ff, 0x9fd4ff, 0xffffff, 0x5aa6e8, 0xcfeaff, 0x2f78c4],
    glyphs: ["*", "o", "°", ".", "'", ","] },
  { name: "pool", kind: "water", rate: 5,
    colours: [0x0b2246, 0x143a6e, 0x1f5a9c, 0x3d8ad0, 0x7cc0f4, 0x3d8ad0, 0x1f5a9c, 0x143a6e],
    glyphs: ["-", "~", "~", "≈", "≈", "~", "-", "."] },
  { name: "fire", kind: "glow", rate: 14,
    colours: [0x3a0a02, 0x8a1a04, 0xd2380a, 0xff6a10, 0xffa830, 0xffe070, 0xffa830, 0xd2380a] },
  { name: "stars", kind: "glow", rate: 3,
    colours: cycleRamp([0x1c1c30, 0x6a6a90, 0xffffff], 4, { back: true }) },
  { name: "embers", kind: "glow", rate: 6,
    colours: [0x5a1404, 0xb02a06, 0xff5a10, 0xb02a06, 0x5a1404, 0x2a0a02] },
];

// Where each range starts in the palette.
const START = {};
const PALETTE = [], GLYPHS = [], KIND = [];
for (const r of RANGES) {
  START[r.name] = PALETTE.length;
  r.colours.forEach((c, k) => { PALETTE.push(c); GLYPHS.push(r.glyphs ? r.glyphs[k] : null); KIND.push(r.kind); });
}
const RANGE_LIST = RANGES.map((r) => ({ from: START[r.name], to: START[r.name] + r.colours.length - 1, rate: r.rate, reverse: !!r.reverse }));
const LEN = Object.fromEntries(RANGES.map((r) => [r.name, r.colours.length]));
// Entry k of a range (any whole k, wrapped round).
const entry = (name, k) => START[name] + (((k % LEN[name]) + LEN[name]) % LEN[name]);

/** The palette inked for a look: water drawn in it, glows shining. On a dark ground the colours are their own. */
export function paletteFor(look) {
  if (!look.paper) return PALETTE.slice();
  return PALETTE.map((c, i) => (KIND[i] === "glow" ? look.shine(c) : look.drawn(c, 0.55)));
}

// The shape of the land: the top row of rock in each column (left cliff, the
// lip the water falls over, right cliff), and the right-hand ledge.
const FALL_X0 = 16, FALL_X1 = 23, LIP = 7, POOL_TOP = 26, POOL_BOTTOM = 31;
function rockTop(x) {
  if (x < FALL_X0) return 6 + Math.round(2.2 * Math.sin(x * 0.55) + (x < 4 ? 3 - x * 0.6 : 0));
  if (x <= FALL_X1) return LIP + 1;
  return 10 + Math.round(1.6 * Math.sin(x * 0.7 + 1));
}

/**
 * Paint the scene for `look` into `grid` (COLS x ROWS) and return the colour
 * cycle that moves it.
 */
export function paintScene(grid, look) {
  const ground = look.ground;
  grid.clear(32, 0, ground);
  const cyc = createCycle(COLS, ROWS, { palette: paletteFor(look), glyphs: GLYPHS, ranges: RANGE_LIST });
  const rock = (x, y, t, albedo = 0x8a7a68) => {
    const g = hash(x, y) - 0.5, c = look.bare(RAMPS.stone, albedo, Math.max(0.12, Math.min(0.9, look.lit ? t + 0.35 : t + 0.12)), g);
    grid.set(x, y, c.ch, c.fg, ground);
  };

  // Sky: the moon, and stars that twinkle out of step.
  const moon = look.paper ? look.drawn(0xd8c890, 0.5) : 0xf2e6b8;
  grid.put(31, 2, "_", moon); grid.put(30, 3, "(", moon); grid.put(31, 3, "@", moon); grid.put(31, 4, "‾", moon);
  for (let y = 0; y < 10; y++) for (let x = 0; x < COLS; x++) {
    if (y >= rockTop(x) - 1 || (x >= 28 && x <= 33 && y <= 5)) continue;
    const h = hash(x * 7 + 3, y * 13 + 1);
    if (h < 0.09) cyc.set(x, y, entry("stars", Math.floor(h * 1000)), h < 0.02 ? "*" : h < 0.05 ? "+" : "·");
  }

  // Cliffs either side of the fall, lit from the moon at the top right.
  for (let x = 0; x < COLS; x++) {
    for (let y = rockTop(x); y < POOL_TOP; y++) {
      if (x >= FALL_X0 && x <= FALL_X1) continue;
      rock(x, y, 0.62 - (y - rockTop(x)) * 0.025 + (x > FALL_X1 ? 0.08 : -0.06));
    }
  }

  // The waterfall: over the lip as ripples, then straight down. Each column
  // starts its colours at its own place so the fall breaks up into streaks.
  for (let x = FALL_X0; x <= FALL_X1; x++) {
    const off = Math.floor(hash(x, 1) * 8);
    cyc.set(x, LIP, entry("pool", x + 2));
    for (let y = LIP + 1; y < POOL_TOP - 1; y++) cyc.set(x, y, entry("fall", y + off));
  }

  // Foam where it lands, a little wider than the fall.
  for (let y = POOL_TOP - 2; y <= POOL_TOP; y++) for (let x = FALL_X0 - (y - POOL_TOP + 3); x <= FALL_X1 + (y - POOL_TOP + 3); x++) {
    if (y === POOL_TOP - 2 && (x < FALL_X0 || x > FALL_X1)) continue;
    cyc.set(x, y, entry("foam", Math.floor(hash(x, y + 40) * 6)));
  }

  // The pool: ripples running out from under the fall, either way.
  const mid = (FALL_X0 + FALL_X1) / 2;
  for (let y = POOL_TOP; y <= POOL_BOTTOM; y++) {
    const edge = 3 + Math.abs(y - (POOL_TOP + 2)) * 2;
    for (let x = edge; x < COLS - edge + 1; x++) {
      if (cyc.get(x, y) >= 0) continue;
      const d = Math.floor(Math.abs(x + 0.5 - mid) / 2);
      cyc.set(x, y, entry("pool", d * -1 + y * 3 + (hash(x, y) < 0.15 ? 1 : 0)));
    }
    for (let x = 0; x < edge; x++) rock(x, y, 0.45 - x * 0.02);
    for (let x = COLS - edge + 1; x < COLS; x++) rock(x, y, 0.5);
  }
  for (let y = POOL_BOTTOM + 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) rock(x, y, 0.38 - (y - POOL_BOTTOM) * 0.06, 0x6e5e4e);

  // The ledge on the right with a camp fire on it.
  const LEDGE = 24, FX = 34;
  for (let x = 27; x < COLS; x++) rock(x, LEDGE + 1, 0.7, 0x9a8a72);
  for (let x = 26; x < COLS; x++) for (let y = 15; y <= LEDGE; y++) rock(x, y, 0.22 + (y - 15) * 0.01, 0x6a5a4a);
  const log = look.paper ? look.drawn(0x6a3a18, 0.4) : 0x8a5a2a;
  grid.put(FX - 3, LEDGE, "=#==#=", log, ground, true);
  const flame = [
    { y: LEDGE - 1, xs: [-2, -1, 0, 1, 2], ch: "W" },
    { y: LEDGE - 2, xs: [-2, -1, 0, 1, 2], ch: "^" },
    { y: LEDGE - 3, xs: [-1, 0, 1], ch: "^" },
    { y: LEDGE - 4, xs: [-1, 0, 1], ch: "'" },
    { y: LEDGE - 5, xs: [0], ch: "'" },
  ];
  for (const row of flame) for (const dx of row.xs) {
    // Entries rise up the flame (forward cycling then runs the colours up),
    // the middle hotter than the sides.
    cyc.set(FX + dx, row.y, entry("fire", (LEDGE - row.y) * 2 - Math.abs(dx) + Math.floor(hash(FX + dx, row.y) * 2)), row.ch);
  }
  // Embers drifting over it, and its glow on the water below.
  for (const [dx, dy] of [[-2, -7], [1, -8], [-1, -9], [2, -6], [0, -10]]) cyc.set(FX + dx, LEDGE + dy, entry("embers", dx * 2 + dy), "·");
  for (let x = FX - 4; x <= FX + 2; x++) if (cyc.get(x, POOL_TOP + 1) >= 0) cyc.set(x, POOL_TOP + 1, entry("embers", x), "~");

  return cyc;
}

/**
 * The size to draw the scene at in a `width` x `height` CSS-pixel window,
 * leaving `below` pixels for the line under it and a 12-pixel margin round
 * it all: as large as fits, cells twice as tall as wide.
 */
export function fit(width, height, below = 30, margin = 12) {
  const w = Math.max(0, width - margin * 2), h = Math.max(0, height - margin * 2 - below);
  const cell = Math.max(2, Math.min(w / COLS, h / (ROWS * 2)));
  return { width: cell * COLS, height: cell * 2 * ROWS, cell };
}
