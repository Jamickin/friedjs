// fried-board.js -- optional addon: a clear canvas over a game, for what has to be read at a glance: words, bars, arrows, scores.
//
// A game's picture is made of characters a few pixels high, and a word in those
// can't be read across a battle. This lays a second canvas over it, and writes
// in letters of its own: five dots wide and seven high, as on an arcade machine,
// each dot a real character on its own background. It doesn't matter who draws
// the game underneath, the processor (fried-grid) or the graphics card (fried-card).
//
//   import { createBoard } from "./fried-board.js";
//   import { createPops } from "./fried-pops.js";
//   const board = createBoard({ canvas });                      // a canvas of its own, over the game's
//   const pops = createPops(board, { words: { BOOM: { size: 3, color: 0xffb020 } } });
//   board.resize(width, height, devicePixelRatio);              // the box of the game's picture, in CSS pixels
//   pops.add("BOOM", ship.x, 4, ship.z);                        // when it happens
//   board.look(scene.camera); board.draw(time);                 // each picture, after the game's own (or board.flat(x, y, unit) in 2D)
//
// The pieces (fried-pops, fried-comic) each go by themselves, and each has `on`.
// A place is x, y, z in the game's world. With a z of null it is CSS pixels on the board.
//
// What it costs follows what is shown. A letter is made once and copied from
// then on, only the boxes that were written in are wiped, and with nothing to
// show the canvas is hidden and a picture costs next to nothing.
//
// Three settings for a player, for all pieces at once:
//   board.smooth   a fried-smooth setting, or null: 12 steps a second, in whole dots, as 8-bit has it
//   board.calm     nothing jumps, grows, shakes or climbs: what there is stands still and fades
//   board.loud     0 to 1: how much is said. Lower: fewer words, and more of them gathered into one
import { cssColor, mixColor } from "./fried-grid.js";

// Five by seven, a row after another; the widths differ. A letter is made a dot bolder when it is drawn.
const FONT = {
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.", C: ".###.|#...#|#....|#....|#....|#...#|.###.", D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
  E: "#####|#....|#....|####.|#....|#....|#####", F: "#####|#....|#....|####.|#....|#....|#....", G: ".####|#....|#....|#..##|#...#|#...#|.###.", H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
  I: "##|##|##|##|##|##|##", J: "...#|...#|...#|...#|...#|#..#|.##.", K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", L: "#...|#...|#...|#...|#...|#...|####",
  M: "#.....#|##...##|#.#.#.#|#..#..#|#.....#|#.....#|#.....#", N: "#....#|##...#|#.#..#|#..#.#|#...##|#....#|#....#", O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.", P: "####.|#...#|#...#|####.|#....|#....|#....",
  Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#", S: ".####|#....|#....|.###.|....#|....#|####.", T: "######|..#...|..#...|..#...|..#...|..#...|..#...",
  U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.", V: "#...#|#...#|#...#|#...#|.#.#.|.#.#.|..#..", W: "#.....#|#.....#|#.....#|#..#..#|#.#.#.#|##...##|#.....#", X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#", Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", Z: "#####|....#|...#.|..#..|.#...|#....|#####",
  0: ".###.|#...#|#...#|#...#|#...#|#...#|.###.", 1: ".#.|##.|.#.|.#.|.#.|.#.|###", 2: ".###.|#...#|....#|...#.|..#..|.#...|#####", 3: "####.|....#|....#|.###.|....#|....#|####.", 4: "#..#.|#..#.|#..#.|#####|...#.|...#.|...#.",
  5: "#####|#....|####.|....#|....#|#...#|.###.", 6: ".###.|#....|#....|####.|#...#|#...#|.###.", 7: "#####|....#|...#.|...#.|..#..|..#..|..#..", 8: ".###.|#...#|#...#|.###.|#...#|#...#|.###.", 9: ".###.|#...#|#...#|.####|....#|....#|.###.",
  "!": "##|##|##|##|##|..|##", "?": ".###.|#...#|....#|..##.|..#..|.....|..#..", ".": ".|.|.|.|.|.|#", ",": "..|..|..|..|..|.#|#.", ":": ".|.|#|.|.|#|.", "'": "#|#|.|.|.|.|.", "-": "...|...|...|###|...|...|...", "+": ".....|.....|..#..|.###.|..#..|.....|.....", "/": "....#|....#|...#.|..#..|.#...|#....|#....", "%": "#...#|#..#.|...#.|..#..|.#...|.#..#|#...#", "(": ".#|#.|#.|#.|#.|#.|.#", ")": "#.|.#|.#|.#|.#|.#|#.", "&": ".##..|#..#.|#..#.|.##..|#.#.#|#..#.|.##.#",
  "£": "..##.|.#..#|.#...|###..|.#...|.#...|#####", "$": "..#..|.####|#....|.###.|....#|####.|..#..", "€": "..###|.#...|####.|.#...|####.|.#...|..###", "×": "....|....|#..#|.##.|.##.|#..#|....",
  "▲": "...#...|...#...|..###..|..###..|.#####.|.#####.|#######", "▼": "#######|.#####.|.#####.|..###..|..###..|...#...|...#...", "◀": "....#|..###|#####|#####|#####|..###|....#", "▶": "#....|###..|#####|#####|#####|###..|#....", "★": "...#...|..###..|#######|.#####.|.#####.|##...##|#.....#",
};
const BOLD = /[A-Z0-9?&%$£€/]/, SIGNS = Object.keys(FONT), INDEX = new Map(SIGNS.map((c, i) => [c, i]));
// Each sign as the numbers of its dots, a row after another; `wide` in dots.
const SHAPES = SIGNS.map((c) => { const rows = FONT[c].split("|"), bold = BOLD.test(c) && c !== "I" ? 1 : 0, wide = rows[0].length + bold, on = new Uint8Array(wide * 7); rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === "#") { on[y * wide + x] = 1; if (bold) on[y * wide + x + 1] = 1; } }); return { wide, on }; });
const SPACE = 255, NOT = INDEX.get("?"), TIMES = INDEX.get("×"), HIGH = 7, MARGIN = 1, SIDE = 1024, SHEETS = 3, ALIVE = ["#", "*", ":", "."];
const LOOK_FONT = "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";
const hash = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** How many stages a letter falls apart in: 0 is whole, and then it is out of whole dots, out of stars, colons and points. */
export const STAGES = 4;
/** How many steps a second what moves on a board takes, at 8-bit. */
export const BEATS = 12;

/**
 * What a board writes: the numbers of its signs. Small letters become big ones, and what it has no sign for a question mark.
 * @param {string} text
 * @returns {{ signs: Uint8Array, n: number, wide: number, text: string }} `wide` in dots, without the edge
 */
export function spell(text) {
  const all = [...String(text).toUpperCase()], signs = Uint8Array.from(all, (c) => (c === " " ? SPACE : c === "’" ? INDEX.get("'") : c === "–" ? INDEX.get("-") : INDEX.get(c) ?? NOT)); let wide = 0;
  for (const s of signs) wide += wideOf(s) + 1; return { signs, n: signs.length, wide: Math.max(0, wide - 1), text: String(text) };
}
/** How many dots wide a sign is, by its number. */
export const wideOf = (s) => (s === SPACE ? 3 : SHAPES[s].wide);

/**
 * canvas: one of its own, over the game's and as big. edge: the colour of the line round every letter and bar. font: what the characters inside the dots are in.
 * @param {{ canvas: any, smooth?: any, calm?: boolean, loud?: number, edge?: number, font?: string, makeCanvas?: () => any }} options
 */
export function createBoard({ canvas, smooth = null, calm = false, loud = 1, edge = 0x120c08, font = LOOK_FONT, makeCanvas = () => document.createElement("canvas") }) {
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("fried-board: this canvas gives no 2D picture. It needs one of its own, not the one that a graphics card draws on");
  let W = 0, H = 0, ratio = 1, cam = false, px = 0, py = 0, pz = 0, r0 = 0, r1 = 0, r2 = 0, u0 = 0, u1 = 0, u2 = 0, f0 = 0, f1 = 0, f2 = 0, across = 0, down = 0, flat = false;
  const pieces = [], words = new Map(), colors = new Map(), tints = [], sheets = []; let slots = new Map(), at = new Int16Array(6 * 256), used = 0, sheet = 0, sx = 0, sy = 0, row = 0, full = false, shown = true;
  // What was written in the last picture, box by box: the next one wipes those and nothing else.
  const ROOM = 96, boxes = new Int32Array(ROOM * 4); let marked = 0, whole = true;
  const spot = { x: 0, y: 0, z: 0, unit: 0 };

  const wipeSheets = () => { slots.clear(); used = sheet = sx = sy = row = 0; full = false; for (const s of sheets) { s.pen.globalCompositeOperation = "source-over"; s.pen.clearRect(0, 0, SIDE, SIDE); } };
  // One letter, in one colour, `k` pixels a dot and in one stage of falling apart, drawn once: -> its number.
  function cut(sign, color, k, stage) {
    const { wide, on } = SHAPES[sign], w = (wide + 2 * MARGIN) * k, h = (HIGH + 2 * MARGIN + 1) * k;
    if (w > SIDE || h > SIDE) return -1; if (sx + w > SIDE) { sx = 0; sy += row; row = 0; } if (sy + h > SIDE) { sheet++; sx = sy = row = 0; } if (sheet >= SHEETS) { full = true; sheet = SHEETS - 1; sx = SIDE; sy = SIDE; return -1; }
    let S = sheets[sheet]; if (!S) { const c = makeCanvas(); c.width = c.height = SIDE; S = sheets[sheet] = { canvas: c, pen: c.getContext("2d") }; }
    const p = S.pen, base = tints[color], X = sx + MARGIN * k, Y = sy + MARGIN * k, near = (x, y) => x >= 0 && x < wide && y >= 0 && y < HIGH && on[y * wide + x];
    // (dots that lie beside each other are one box: a letter took some 100 calls of the canvas, and takes 21)
    if (stage === 0) { p.fillStyle = cssColor(board.edge); for (let y = -1; y <= HIGH + 1; y++) for (let x = -1, from = -2; x <= wide + 1; x++) { let any = false; for (let b = -2; b <= 1 && !any; b++) for (let a = -1; a <= 1 && !any; a++) any = !!near(x + a, y + b); if (any && from < -1) from = x; else if (!any && from >= -1) { p.fillRect(X + from * k, Y + y * k, (x - from) * k, k); from = -2; } } }
    // (each dot: a background, lighter at the top and darker at the foot, and a character on it, where there is room to see one)
    const type = k >= 7; if (type) { p.font = `700 ${Math.round(k * 1.25)}px ${font}`; p.textAlign = "center"; p.textBaseline = "middle"; }
    for (let y = 0; y < HIGH; y++) { const back = y < 2 ? mixColor(base, 0xffffff, 0.4) : y < 5 ? base : mixColor(base, 0x000000, 0.28);
      const there = (x) => x < wide && on[y * wide + x] && !(stage > 0 && hash(x, y, sign) < stage * 0.16);
      if (stage < 2) { p.fillStyle = cssColor(stage ? mixColor(back, board.edge, 0.45) : back); for (let x = 0, from = -1; x <= wide; x++) if (there(x)) { if (from < 0) from = x; } else if (from >= 0) { p.fillRect(X + from * k, Y + y * k, (x - from) * k, k); from = -1; } }
      for (let x = 0; x < wide; x++) { if (!there(x)) continue;
        if (stage >= 2 && !type) { const s = Math.max(1, Math.round(k * (stage === 2 ? 0.55 : 0.35))), o = (k - s) >> 1; p.fillStyle = cssColor(back); p.fillRect(X + x * k + o, Y + y * k + o, s, s); }
        if (type) { p.fillStyle = cssColor(stage ? mixColor(base, 0xffffff, 0.3) : mixColor(back, y < 5 ? 0xffffff : 0x000000, 0.34)); p.fillText(ALIVE[stage], X + (x + 0.5) * k, Y + (y + 0.55) * k); }
      } }
    if ((used + 1) * 5 > at.length) { const b = new Int16Array(at.length * 2); b.set(at); at = b; } const o = used * 5; at[o] = sheet; at[o + 1] = sx; at[o + 2] = sy; at[o + 3] = w; at[o + 4] = h; sx += w; if (h > row) row = h; return used++;
  }

  const board = {
    smooth, calm, edge,
    /** How much is said, 0 to 1. */
    loud,
    on: true,
    /** CSS pixels. */
    get width() { return W / ratio; }, get height() { return H / ratio; }, get ratio() { return ratio; },
    /** The box of the game's picture, in CSS pixels (cols x rows characters of it, and not the page around them). -> false if it has that size */
    resize(width, height, dpr = 1) {
      const r = dpr > 0 ? dpr : 1, w = Math.max(0, Math.round(width * r)), h = Math.max(0, Math.round(height * r)); if (w === W && h === H && r === ratio) return false; if (r !== ratio) wipeSheets();
      W = w; H = h; ratio = r; canvas.width = w; canvas.height = h; if (canvas.style) { canvas.style.width = `${w / r}px`; canvas.style.height = `${h / r}px`; } whole = false; marked = 0; return true;
    },
    /**
     * Where the game's picture is seen from: fried-mesh's and fried-card's `camera`. Once a picture, before `draw`. `cols`, `rows` and `aspect` only where the game's characters
     * aren't as high beside their width as it tells its renderer (`aspect`, 2.1 if it says nothing).
     */
    look({ pos, look, fov = 40 }, size = null) {
      const a = look[0] - pos[0], b = look[1] - pos[1], c = look[2] - pos[2], n = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); px = pos[0]; py = pos[1]; pz = pos[2]; f0 = a * n; f1 = b * n; f2 = c * n;
      // (right: the way it looks, crossed with up; straight down has none of that, and there the top of the picture is -z: as createCamera of fried-march has it)
      if (Math.abs(f1) > 0.99999) { r0 = -f1; r1 = f0; r2 = 0; } else { r0 = -f2; r1 = 0; r2 = f0; } const m = 1 / (Math.sqrt(r0 * r0 + r1 * r1 + r2 * r2) || 1); r0 *= m; r1 *= m; r2 *= m; u0 = r1 * f2 - r2 * f1; u1 = r2 * f0 - r0 * f2; u2 = r0 * f1 - r1 * f0;
      const t = Math.tan(((fov || 40) * Math.PI) / 360); if (size) { const { cols, rows, aspect = 2.1 } = size, focal = (rows * aspect) / 2 / t; across = (focal * W) / cols; down = ((focal / aspect) * H) / rows; } else across = down = H / 2 / t; cam = true; flat = false;
    },
    /** The same for a game without depth: what of its world is at the left edge and at the foot of the picture, and how many CSS pixels go into 1 of it. Its places have a z of 0. */
    flat(x, y, unit) { px = x; py = y; across = unit * ratio; cam = flat = true; },
    /**
     * Where a place is on the board: -> { x, y, z, unit } in the canvas's own pixels, `z` how far off it is and `unit` how many of them go into 1 of the world there. The same object
     * each time. null: behind the eye, or nobody has said `look` yet. With a z of null, x and y are CSS pixels on the board.
     */
    project(x, y, z) { if (z === null) { spot.x = x * ratio; spot.y = y * ratio; spot.z = spot.unit = 0; return spot; } if (!cam) return null; if (flat) { spot.x = (x - px) * across; spot.y = H - (y - py) * across; spot.z = 1; spot.unit = across; return spot; } const a = x - px, b = y - py, c = z - pz, d = a * f0 + b * f1 + c * f2; if (!(d > 1e-6)) return null; spot.x = W / 2 + ((a * r0 + b * r1 + c * r2) * across) / d; spot.y = H / 2 - ((a * u0 + b * u1 + c * u2) * down) / d; spot.z = d; spot.unit = across / d; return spot; },
    /** The moment that `time` belongs to, in steps of a twelfth of a second at 8-bit. */
    beat(time) { const s = board.smooth; return s ? s.steps(time, BEATS) / BEATS : Math.floor(time * BEATS + 1e-6) / BEATS; },
    /** A word, spelled once and kept. */
    word(text) { let w = words.get(text); if (!w) { if (words.size > 400) words.clear(); words.set(text, w = spell(text)); } return w; },
    /** The number of a colour, for `letter`. */
    color(c) { let i = colors.get(c); if (i === undefined) { if (tints.length >= 1024) { wipeSheets(); colors.clear(); tints.length = 0; } i = tints.push(c) - 1; colors.set(c, i); } return i; },
    /** How many pixels a dot is, for so many CSS pixels: whole ones. */
    dot(css) { return Math.max(1, Math.round(css * ratio)); },
    /** One letter, its corner (without its edge) at (x, y). color: its colour, 0xRRGGBB. -> how far it is to the next one, in pixels */
    letter(sign, x, y, k, color, stage = 0) {
      if (sign === SPACE) return 4 * k; const c = board.color(color), key = (((c << 7) | sign) * 256 + k) * STAGES + stage; let n = slots.get(key); if (n === undefined) { if (full) wipeSheets(); n = cut(sign, c, k, stage); if (n < 0 && full) { wipeSheets(); n = cut(sign, c, k, stage); } slots.set(key, n); }          // (the sheets are full: what was put on the board already stays there, so they can begin anew at once)
      if (n < 0) return (SHAPES[sign].wide + 1) * k;
      const o = n * 5; ctx.drawImage(sheets[at[o]].canvas, at[o + 1], at[o + 2], at[o + 3], at[o + 4], x - MARGIN * k, y - MARGIN * k, at[o + 3], at[o + 4]); return (SHAPES[sign].wide + 1) * k;
    },
    /** All of a word of `board.word`, its corner at (x, y). -> how wide it is */
    write(word, x, y, k, color, stage = 0) { const from = x; for (let i = 0; i < word.n; i++) x += board.letter(word.signs[i], x, y, k, color, stage); board.touch(from - k, y - k, x + k, y + (HIGH + 2) * k); return x - from - k; },
    /** A whole number of 0 or more, with a comma for the thousands. */
    number(n, x, y, k, color, stage = 0) { const from = x; n = Math.max(0, Math.min(999999999999, Math.floor(n) || 0)); let p = 1, d = 1; while (n >= p * 10) { p *= 10; d++; } for (; d > 0; d--, p /= 10) { x += board.letter(ZERO_TO[Math.floor(n / p) % 10], x, y, k, color, stage); if (d > 1 && d % 3 === 1) x += board.letter(COMMA, x, y, k, color, stage); } board.touch(from - k, y - k, x + k, y + (HIGH + 2) * k); return x - from - k; },
    /** How many dots wide a number is, as `number` writes it. */
    digits(n) { n = Math.max(0, Math.min(999999999999, Math.floor(n) || 0)); let p = 1, d = 1, w = -1; while (n >= p * 10) { p *= 10; d++; } for (; d > 0; d--, p /= 10) { w += wideOf(ZERO_TO[Math.floor(n / p) % 10]) + 1; if (d > 1 && d % 3 === 1) w += wideOf(COMMA) + 1; } return w; },
    /** A plain box. */
    box(x, y, w, h, color) { ctx.fillStyle = cssColor(color); ctx.fillRect(x, y, w, h); },
    /** How much of what follows is seen, 0 to 1. Put it back to 1. */
    fade(a) { ctx.globalAlpha = a; },
    /** This box was written in: the next picture wipes it. */
    touch(x0, y0, x1, y1) { if (marked >= ROOM) { whole = true; return; } const o = marked++ * 4; boxes[o] = Math.floor(x0) - 1; boxes[o + 1] = Math.floor(y0) - 1; boxes[o + 2] = Math.ceil(x1) + 1; boxes[o + 3] = Math.ceil(y1) + 1; },
    /** A piece of the board: `draw(time)` is called each picture, in the order they came. `createPops` and the others do this themselves. */
    add(piece) { pieces.push(piece); return piece; },
    /** All pieces, over the game's picture. time: seconds, of the game's own clock, so that a pause holds all of it. */
    draw(time) {
      if (!(W > 0 && H > 0)) return; if (full) wipeSheets();
      if (whole) ctx.clearRect(0, 0, W, H); else for (let i = 0; i < marked; i++) { const o = i * 4; ctx.clearRect(boxes[o], boxes[o + 1], boxes[o + 2] - boxes[o], boxes[o + 3] - boxes[o + 1]); } whole = false; marked = 0;
      if (board.on) for (const p of pieces) if (p.on !== false) p.draw(time); else if (p.skip) p.skip(); ctx.globalAlpha = 1;
      const any = whole || marked > 0; if (any !== shown) { shown = any; if (canvas.style) canvas.style.visibility = any ? "visible" : "hidden"; }
    },
    /** Makes the letters of these words now, and not in the middle of a battle: [["BOOM", size, colour], ...], `size` as in the pieces. */
    ready(list) { for (const [text, size = 1, color = 0xffffff] of list) { const w = board.word(text); for (const s of w.signs) if (s !== SPACE) for (let stage = 0; stage < STAGES; stage++) { const c = board.color(color), k = dotOf(board, size), key = (((c << 7) | s) * 256 + k) * STAGES + stage; if (!slots.has(key) && !full) slots.set(key, cut(s, c, k, stage)); } } },
    /** How many letters it has made, and on how many sheets of a thousand pixels by a thousand. */
    get made() { return { letters: used, sheets: sheets.length }; },
    /** Takes its hands off the page. */
    destroy() { if (listens) canvas.removeEventListener("contextrestored", again); pieces.length = 0; wipeSheets(); sheets.length = 0; },
  };
  // (a browser short of memory may take the letters away)
  const again = () => { wipeSheets(); whole = true; }, listens = typeof canvas.addEventListener === "function"; if (listens) canvas.addEventListener("contextrestored", again);
  return board;
}
const COMMA = INDEX.get(","), ZERO_TO = Array.from({ length: 10 }, (_, i) => INDEX.get(String(i)));
/** The sign between a word and how many of it there were. */
export const TIMES_SIGN = TIMES;
/** How many pixels a dot of a letter of this size is: 2 CSS pixels at size 1, so that a letter is 14 high, and 1 more for each size. */
export const dotOf = (board, size) => board.dot(1 + Math.max(1, Math.min(7, size)));

/**
 * Words and numbers that stand still on the board: a score, a name, what wave it is. What isn't put again for the next picture is gone.
 *   signs.put("SCORE", 8, 8, 1, 0xffffff, "left", score);      // in CSS pixels; the last one: a number after the word
 */
export function createSigns(board) {
  const list = []; let n = 0;
  return board.add({
    on: true,
    put(text, x, y, size = 1, color = 0xfff4d0, align = "left", number = null) { let s = list[n]; if (!s) list.push(s = { word: null, x: 0, y: 0, size: 1, color: 0, align: "", number: null }); n++; s.word = board.word(text); s.x = x; s.y = y; s.size = size; s.color = color; s.align = align; s.number = number; },
    skip() { n = 0; },
    draw() {
      for (let i = 0; i < n; i++) { const s = list[i]; let k = dotOf(board, s.size); const gap = s.word.n && s.number !== null ? 4 : 0, wide = s.word.wide + gap + (s.number === null ? 0 : board.digits(s.number)); while (k > 1 && (wide + 2) * k > board.width * board.ratio) k--;
        let x = Math.round(s.x * board.ratio) - (s.align === "right" ? wide * k : s.align === "middle" ? Math.round((wide * k) / 2) : 0); const y = Math.round(s.y * board.ratio); if (s.word.n) x += board.write(s.word, x, y, k, s.color) + gap * k; if (s.number !== null) board.number(s.number, x, y, k, s.color); } n = 0;
    },
  });
}

/**
 * Marks over things: a sign that hops above what is chosen, or above what can be made better. Seen through whatever stands before it. What isn't put again for the next picture is gone.
 *   pins.put(ship.x, 12, ship.z);      pins.put(tower.x, 9, tower.z, "▲", 0x7ee06a);
 */
export function createPins(board) {
  const list = []; let n = 0;
  return board.add({
    on: true,
    put(x, y, z, sign = "▼", color = 0xffe14a, size = 2) { let s = list[n]; if (!s) list.push(s = { word: null, x: 0, y: 0, z: 0, color: 0, size: 1 }); n++; s.word = board.word(sign); s.x = x; s.y = y; s.z = z; s.color = color; s.size = size; },
    skip() { n = 0; },
    draw(time) {
      const hop = board.calm ? 0 : Math.abs(((board.beat(time) * 2.5) % 2) - 1) * 3;
      for (let i = 0; i < n; i++) { const s = list[i], p = board.project(s.x, s.y, s.z); if (!p || p.x < 0 || p.y < 0 || p.x > board.width * board.ratio || p.y > board.height * board.ratio) continue; const k = dotOf(board, s.size); board.write(s.word, Math.round(p.x - (s.word.wide * k) / 2), Math.round(p.y - (HIGH + 1 + (board.smooth ? hop : Math.round(hop))) * k), k, s.color); } n = 0;
    },
  });
}
