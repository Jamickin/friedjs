// fried-wash.js -- optional addon: a wave that washes something off the page
// and leaves what lies under it.
//
// It is fried-fluid's own water, poured from the head of the screen: a ring of
// sea runs out over the cover, foam on its edge and ink turning in it, and its
// back edge draws off the same way with the page behind it. Made for the hand-over
// from a loading screen (fried-raise), and good for anything that lies over
// the page: a title, a menu, a curtain between two levels.
//
//   import { createWash } from "./fried-wash.js";
//   const wash = createWash({ ink: [0x3a1206, 0x7a2a0a, 0xc25a14, 0xf09a34, 0xffd27a, 0xfff6d8] });
//   await r.work("wave", () => wash.ready(cover));           // while it loads: the first picture is then as quick as the rest
//   r.over(() => { cover.remove(); play(); }, { by: wash.over });
//
// The page never waits for it. What is under the cover is there from the first
// moment and has every tap; a tap, a key or a turn of the wheel ends the wave at
// once. What can wait until it has gone belongs in `done`: work beside it makes
// it stumble. It answers false, having done nothing, where there should be no wave: for somebody
// whose device asks for less motion, in a tab nobody sees, where `still` says so.
//
// It moves in steps, each picture held until the next (13 of them, 32 ms each),
// in squares of characters; `smooth`, fried-smooth's setting, draws the way
// between. Once it has gone nothing of it is left: no canvas, no water, no
// listener, no frame. It can be used again, and makes them anew.
//
// `createWave` is the wave without a page: numbers and a grid, for a canvas of
// your own or for a test. ASCII only. Colours are 0xRRGGBB integers.
import { createGrid, createGridRenderer, TRANSPARENT } from "./fried-grid.js";
import { createFluid } from "./fried-fluid.js";

/** What it looks like unless told otherwise: a deep blue sea with cyan ink in it. */
export const WASH_LOOK = Object.freeze({
  paper: 0x03080d,
  sea: Object.freeze([0x07131c, 0x0a1a26, 0x0e2433, 0x143447, 0x1f5a70, 0x3a86a0, 0x7cc4d6]),
  ink: Object.freeze([0x06283a, 0x0a4a63, 0x0f7a96, 0x2bb3c9, 0x8be4ea, 0xe8fffb]),
  glow: 0.5,
  relief: 0.6,
});

const SQUARE = 2;                                  // rows (and twice as many columns) that change together
const WATER = 0.075;                               // seconds of water in a picture: more than it is held for, so that the water runs as the wave does
const TURN = 1.6;                                  // pictures between two changes of the foam: oftener, and it flickers
const SPOKES = 14;                                 // strokes that pour the ink, round the spring
const codes = (/** @type {string} */ s) => [...s].map((c) => c.charCodeAt(0));
const FOAM = codes("^~*~^o~="), SPRAY = codes(".',`");

/** A cell's own number, 0..1, always the same. */
function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The colours and strengths asked for, and what is wrong with them said in words. */
function lookOf(options) {
  const look = { ...WASH_LOOK };
  for (const k of Object.keys(look)) if (options[k] !== undefined) look[k] = options[k];
  if (!(Array.isArray(look.sea) && look.sea.length >= 5)) throw new TypeError("fried-wash: sea is a list of colours, four shades of swell and then its waves up to the foam, seven in all: [0x07131c, ...]");
  if (!(Array.isArray(look.ink) && look.ink.length >= 3)) throw new TypeError("fried-wash: ink is a list of at least three colours, from its deep edge to its bright heart: [0x06283a, ...]");
  return look;
}

/**
 * The wave by itself, over a grid of cols x rows characters. `from` is where it comes from, in rows
 * (a character is half as wide as it is tall). `pictures` is how many it takes; `arrives` and
 * `leaves` are the shares of them at which its front has reached the farthest corner and its back sets off.
 */
export function createWave(cols, rows, { from = { x: cols / 4, y: 0 }, pictures = 13, arrives = 8 / 13, leaves = 3 / 13, smooth = null, ...rest } = {}) {
  const look = lookOf(rest), covered = Math.max(1, arrives * pictures), sets = Math.min(pictures - 1, leaves * pictures);
  const fluid = createFluid(cols, rows, { inks: 1, borders: "open", viscosity: 0.1, swirl: 0.45, halfLife: 1.2, waves: 28, smooth });
  const w = cols / 2, { x: sx, y: sy } = from;
  // How near and how far the water has to run to be all over the grid.
  const near = Math.hypot(Math.max(0, -sx, sx - w), Math.max(0, -sy, sy - rows)), far = Math.hypot(Math.max(sx, w - sx), Math.max(sy, rows - sy)), span = far - near + SQUARE;
  const across = Math.ceil(cols / (SQUARE * 2)), down = Math.ceil(rows / SQUARE);
  // How far out each square lies. The edge runs in tongues, as water up a beach: the same ones all the way.
  const out = new Float32Array(across * down);
  for (let j = 0, k = 0; j < down; j++) for (let i = 0; i < across; i++, k++) {
    const dx = (i + 0.5) * SQUARE - sx, dy = (j + 0.5) * SQUARE - sy, a = Math.atan2(dy, dx);
    out[k] = Math.hypot(dx, dy) + Math.sin(a * 9 + 1) * 1.6 + Math.sin(a * 23) * 0.9;
  }
  const reach = (k) => near + (far - near) * Math.max(0, Math.min(1.1, k / covered)), edge = { front: 0, back: 0 };

  const wave = {
    cols, rows, pictures,
    /** How far from the spring its two edges are in picture `i` (which may lie between two), in rows: `front` is Infinity once it covers all, `back` below 0 until it sets off. */
    edges(i) {
      const front = (i + 1) / covered, back = (i - sets) / (pictures - sets);
      edge.front = front >= 1 - 1e-9 ? Infinity : near + span * front;
      edge.back = back < 0 ? -1 : near + span * back;
      return edge;
    },
    /** The water of picture `i`: ink poured in along the running front, dragging the water with it. Once for each picture, in order. */
    step(i) {
      const r0 = reach(i - 0.64), r1 = reach(i + 1.28), wide = Math.max(2, rows * 0.05);
      for (let k = 0; k < SPOKES; k++) {
        // (Not quite evenly round, and the same every time.)
        const a = ((k + hash(k, 5, 0) * 0.7) / SPOKES) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a), x = (sx + cx * r1) * 2, y = sy + cy * r1;
        if (x < -8 || y < -4 || x > cols + 8 || y > rows + 4) continue;
        fluid.stir((sx + cx * r0) * 2, sy + cy * r0, x, y, { dt: WATER * 1.6 * TURN, ink: 0, amount: (0.75 + hash(k, 9, 0) * 0.5) / TURN, radius: wide * (0.7 + hash(k, 3, 0) * 0.8), force: 0.8 });
      }
      fluid.step(WATER);
      return wave;
    },
    /** Picture `i` into a grid: sea where the ring is, foam on its edges and a little spray past them, and see-through everywhere else. */
    draw(grid, i = 0) {
      const turn = Math.floor(i / TURN), easy = smooth !== null && smooth.value > 0, { front, back } = wave.edges(i), { ch, fg, bg } = grid, foam = SQUARE * 1.5;
      if (easy) fluid.between(i - Math.floor(i));
      fluid.draw(grid, { inks: [look.ink], sea: { colors: look.sea, rolled: turn }, relief: look.relief, glow: look.glow, pixel: SQUARE });
      bg.fill(look.paper);
      const bright = look.ink[look.ink.length - 2], mid = look.ink[look.ink.length - 3];
      for (let y0 = 0, k = 0; y0 < rows; y0 += SQUARE) for (let x0 = 0; x0 < cols; x0 += SQUARE * 2, k++) {
        // How far inside the water, from its nearer edge; below 0 is outside it.
        const deep = Math.min(out[k] - back, front - out[k]);
        if (deep > foam) continue;
        for (let y = y0, yEnd = Math.min(rows, y0 + SQUARE); y < yEnd; y++) for (let x = x0, xEnd = Math.min(cols, x0 + SQUARE * 2); x < xEnd; x++) {
          const at = y * cols + x;
          if (deep < -foam) { ch[at] = 32; fg[at] = mid; bg[at] = TRANSPARENT; continue; }
          const h = hash(x, y, turn);
          if (deep >= 0) {
            if (h < 0.7 || deep < SQUARE / 2) { ch[at] = FOAM[Math.floor(hash(x, y, turn + 31) * FOAM.length)]; fg[at] = h < 0.45 ? bright : mid; }
            continue;
          }
          ch[at] = h < 0.16 ? SPRAY[Math.floor(h * 25)] : 32; fg[at] = mid; bg[at] = TRANSPARENT;
        }
      }
      return grid;
    },
  };
  return wave;
}

const lessMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A wave for a page. Options, besides the colours of WASH_LOOK:
 * - `ms`: how long it takes (416), `hold`: how long each picture stands (32).
 * - `arrives`, `leaves`: the shares of that time at which it is all over the cover (0.62) and begins to draw off (0.23).
 *   Both at a half: all sea for a moment, as a curtain between two screens.
 * - `from`: where it comes from, as shares of the cover's width and height ({ x: 0.5, y: 0 }, the middle of its head).
 * - `cell`: how wide a character is, in px (6); `most`: characters at most, on a big screen they grow instead (12,000).
 * - `smooth`: fried-smooth's setting. Left out: 8-bit.
 * - `still`: true, or a function that says so: no wave now (a game's own setting for less motion).
 */
export function createWash(options = {}) {
  const { ms = 416, hold = 32, arrives = 8 / 13, leaves = 3 / 13, from = { x: 0.5, y: 0 }, cell = 6, most = 12000, smooth = null, still = false, font = undefined } = options;
  if (!(ms > 0 && hold > 0)) throw new TypeError(`fried-wash: ms is how long the wave takes and hold how long each picture stands, in milliseconds (got ${ms} and ${hold})`);
  const look = lookOf(options), pictures = Math.max(4, Math.round(ms / hold));
  /** @type {any} */ let kit = null;                // the canvas, its grid and the water: from `ready` or the start, until it has gone
  /** @type {any} */ let run = null;
  /** @type {{ pictures: number, of: number, ms: number, slowest: number } | null} */ let last = null;

  /** All it needs for a cover of this size, at rest. */
  function make(width, height) {
    const canvas = document.createElement("canvas");
    if (!canvas.getContext || !canvas.getContext("2d", { alpha: true })) return null;
    canvas.style.cssText = "position:absolute;left:0;top:0;display:block";
    const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.max(3, Math.ceil(Math.max(cell, Math.sqrt((width * height) / 2 / most)) * dpr));
    const cols = Math.max(8, Math.ceil((width * dpr) / px)), rows = Math.max(8, Math.ceil((height * dpr) / (px * 2)));
    const renderer = createGridRenderer({ canvas, font, weight: "700", pixels: true, alpha: true });
    renderer.resize(cols, rows, (cols * px) / dpr, (rows * px * 2) / dpr, dpr);
    return { width, height, canvas, renderer, grid: createGrid(cols, rows), row: (px * 2) / dpr };
  }
  const waveFor = (k) => createWave(k.grid.cols, k.grid.rows, { ...look, pictures, arrives, leaves, smooth, from: { x: (from.x * k.width) / k.row, y: (from.y * k.height) / k.row } });
  function letGo() {
    if (!kit) return;
    kit.renderer.destroy();
    kit.canvas.width = kit.canvas.height = 0;
    kit = null;
  }
  const calm = () => lessMotion() || (typeof still === "function" ? still() : still) === true;

  /**
   * Draws a wave where nobody sees it, so that the real one begins with its characters drawn and its code warm.
   * While the page is still loading: `await r.work("wave", () => wash.ready(cover))`. Without a cover, for one as big as the window.
   * @param {HTMLElement | null} [cover]
   */
  function ready(cover = null) {
    if (run || kit || calm()) return;
    const box = cover ? cover.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    kit = make(box.width, box.height);
    if (!kit) return;
    const wave = waveFor(kit);
    for (let i = 0; i < pictures; i++) {
      wave.step(i);
      // (Every other one holds as good as all there is to draw.)
      if (i % 2) kit.renderer.draw(wave.draw(kit.grid, i));
    }
    kit.renderer.draw(kit.grid.clear(" ", 0, TRANSPARENT));
  }

  /**
   * Washes `cover` off the page, then calls `done`, which takes it away for good. False: there is no wave to
   * have now, and nothing was done. `cover` lies over the page (position: fixed), and from now on lets every tap through.
   */
  function over(cover, done) {
    if (run || calm() || document.visibilityState === "hidden" || typeof requestAnimationFrame !== "function") { if (!run) letGo(); return false; }
    const box = cover.getBoundingClientRect();
    if (kit && (kit.width !== box.width || kit.height !== box.height)) letGo();
    if (box.width < 60 || box.height < 60) return false;
    kit = kit || make(box.width, box.height);
    if (!kit) return false;
    const layer = document.createElement("div"), z = typeof getComputedStyle === "function" ? getComputedStyle(cover).zIndex : "auto";
    layer.className = "wash";
    layer.setAttribute("aria-hidden", "true");
    // (Right after the cover and as high: over it, and over nothing more.)
    layer.style.cssText = `position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;overflow:hidden;pointer-events:none;contain:strict;z-index:${z}`;
    layer.appendChild(kit.canvas);
    cover.parentNode.insertBefore(layer, cover.nextSibling);
    cover.style.pointerEvents = "none";
    run = { cover, done, layer, wave: waveFor(kit), at: -1, shown: -1, start: 0, frame: 0, drawn: 0, slowest: 0, width: window.innerWidth };
    for (const [on, kind, fn] of LISTENS()) on.addEventListener(kind, fn, { capture: true, passive: true });
    // (Frames may never come: a frame of a page scrolled out of sight gets none. `done` comes all the same.)
    run.timer = setTimeout(end, ms * 3 + 1000);
    run.frame = requestAnimationFrame(tick);
    return true;
  }

  const LISTENS = () => /** @type {[any, string, () => void][]} */ ([[window, "pointerdown", end], [window, "keydown", end], [window, "wheel", end], [window, "resize", turned], [document, "visibilitychange", hid]]);
  // (Only a turn of the phone: its address bar sliding away is a resize too.)
  const turned = () => { if (run && window.innerWidth !== run.width) end(); };
  const hid = () => { if (document.visibilityState === "hidden") end(); };

  /** The cover is cut back to what the water hasn't reached. The cut itself lies under the sea. */
  function cut(r, i) {
    const { front, back } = r.wave.edges(i), { width: w, height: h, row } = kit, style = r.cover.style;
    if (front === Infinity) { style.visibility = "hidden"; return; }
    // (Four and a half rows in from the front: its tongues and squares never show it.)
    const d = Math.max(0, front - 4.5, back) * row, x = from.x * w, y = from.y * h;
    style.clipPath = `path(evenodd,"M0 0H${w}V${h}H0ZM${x - d} ${y}a${d} ${d} 0 1 0 ${2 * d} 0a${d} ${d} 0 1 0 ${-2 * d} 0Z")`;
  }

  function tick(t) {
    const r = run;
    if (!r) return;
    // (Counted from its first frame: what the page did before that takes none of it.)
    if (r.at < 0) r.start = t;
    const due = Math.floor((t - r.start) / hold + 1e-6), at = r.at < 0 ? 0 : Math.min(due, r.at + 3);
    // Late: it skips two pictures at most, and keeps its pace from there. A jump over more, and nobody would see a wave.
    if (at < due) r.start = t - at * hold;
    if (at >= pictures) return end();
    const was = performance.now(), easy = smooth !== null && smooth.value > 0, i = easy ? Math.max(at, Math.min(at + 0.999, smooth.steps((t - r.start) / 1000, 1000 / hold))) : at;
    if (i !== r.shown) {
      // (The water takes every step there is, and is the same however late it is.)
      while (r.at < at) r.wave.step(++r.at);
      r.shown = i;
      kit.renderer.draw(r.wave.draw(kit.grid, i));
      cut(r, i);
      r.drawn++;
      r.slowest = Math.max(r.slowest, performance.now() - was);
    }
    r.frame = requestAnimationFrame(tick);
  }

  /** It's over, wherever it had got to: the page is all there is. */
  function end() {
    const r = run;
    if (!r) return;
    run = null;
    cancelAnimationFrame(r.frame);
    clearTimeout(r.timer);
    for (const [on, kind, fn] of LISTENS()) on.removeEventListener(kind, fn, { capture: true });
    last = { pictures: r.drawn, of: pictures, ms: r.start ? Math.round(performance.now() - r.start) : 0, slowest: r.slowest };
    r.layer.remove();
    letGo();
    r.cover.style.visibility = "hidden";
    r.done();
  }

  return {
    ready, over, end,
    /** Whether a wave is on the screen. */
    get running() { return run !== null; },
    /** How the last one went: pictures drawn of how many, how long it took and its slowest picture (ms). null before the first. */
    get last() { return last; },
  };
}
