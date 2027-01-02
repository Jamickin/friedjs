// A game's loading screen: laid from the top down by what has arrived (fried-raise), and washed off by a wave (fried-wash).
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { raise } from "../../addons/fried-raise.js";
import { createWash } from "../../addons/fried-wash.js";
import { createScene, NIGHT } from "./scene.js";

const look = createLook("scratch"), FOOT = 10, STEP = 1 / 30;
const GOLD = { paper: 0x0a0702, sea: [0x1c1206, 0x241808, 0x30200a, 0x41300f, 0x7a5a1c, 0xb0862c, 0xe8c26e], ink: [0x2a1c02, 0x5c3f06, 0xa5740c, 0xe6ae22, 0xffdb6a, 0xfffbdc] };
/** What the made-up slow line brings, when (ms after what came before) and how much of it. Once, nothing comes for a while. */
const SLOW = [[150, "page", 1], [250, "code", 0.2], [180, "code", 0.25], [400, "code", 0.25], [250, "code", 0.3], [300, "map", 0.3], [1900, "map", 0.3], [220, "map", 0.4], [200, "sound", 0.5], [260, "sound", 0.5]];

/** `size()` says how big the page is; `wait` is a pause (tests give their own). */
export function createApp({ stage, view, words, size, calm = false, wait = (ms) => new Promise((go) => setTimeout(go, ms)), loopOptions = {}, pointerOptions = {}, rendererOptions = {} }) {
  const gui = createGridUi(look.ui), picture = createGridRenderer({ canvas: view, pixels: true, ...rendererOptions }), writer = createGridRenderer({ canvas: words, pixels: true, ...rendererOptions });
  const smooth = createSmooth({ value: 0 });
  /** @type {any} */ let grid = null;
  /** @type {any} */ let text = null;
  /** @type {any} */ let scene = null;
  /** @type {any} */ let cover = null;
  let gold = false, fresh = true, playing = !calm, said = "";

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const big = Math.max(1, Math.round(8 * dpr)) / dpr, small = Math.max(1, Math.round((w < 700 ? 6 : 8) * dpr)) / dpr, high = Math.max(64, h - FOOT * big * 2);
    const tc = Math.floor(w / big + 1e-6), cols = Math.ceil(w / small - 1e-6), rows = Math.ceil(high / (small * 2) - 1e-6);
    if (!grid || grid.cols !== cols || grid.rows !== rows) { grid = createGrid(cols, rows); scene = createScene(cols, rows); }
    if (!text || text.cols !== tc) text = createGrid(tc, FOOT);
    picture.resize(cols, rows, cols * small, rows * small * 2, dpr);
    writer.resize(tc, FOOT, tc * big, FOOT * big * 2, dpr);
    for (const [c, left, top] of [[view, 0, high - rows * small * 2], [words, (w - tc * big) / 2, h - FOOT * big * 2]]) { c.style.left = Math.round(left * dpr) / dpr + "px"; c.style.top = Math.round(top * dpr) / dpr + "px"; }
    fresh = true;
  }

  // ---- the loading screen
  const linesOf = (g) => Array.from({ length: g.rows }, (_, y) => String.fromCharCode(...g.ch.subarray(y * g.cols, (y + 1) * g.cols)).replace(/\0/g, " ")).join("\n");
  /** The screen to come, as text: a few KB. A game keeps it from the last time it was played, or has it written out in its page. */
  function sketch() {
    const drawing = document.createElement("div");
    drawing.className = "drawing"; drawing.style.cssText = "position:absolute;inset:0";
    for (const [g, canvas] of [[scene.draw(grid), view], [text, words]]) {
      const pre = document.createElement("pre"), cell = parseFloat(canvas.style.width) / g.cols;
      pre.textContent = linesOf(g);
      // (0.6 of its size is how wide a letter of such a font is.)
      pre.style.cssText = `left:${canvas.style.left};top:${canvas.style.top};font-size:${cell / 0.6}px;line-height:${cell * 2}px`;
      drawing.appendChild(pre);
    }
    return drawing;
  }

  /** Opens the game again: "first" over a slow line, "kept" with its files here already, "plain" like that and without the wave. */
  async function open(how) {
    if (cover) return;
    playing = false; said = ""; write();
    const screen = cover = document.createElement("div"), wash = createWash({ ...(gold ? GOLD : {}), smooth }), kept = how !== "first";
    screen.className = "cover"; screen.setAttribute("role", "status"); screen.setAttribute("aria-label", "Loading");
    screen.appendChild(sketch());
    stage.appendChild(screen);
    const r = raise(screen.firstChild, {
      parts: { page: 30000, code: 400000, map: 250000, sound: 120000 },
      kept, shares: { code: 30, world: 50, wave: 20 },
      edge: "characters", stall: 1000,
      say: ({ part, percent, stalled }) => (stalled ? "nothing is coming in, still trying" : `${percent}% ${part ?? ""}`),
    });
    if (kept) {
      // All the files at once; then what is work, a part at a time, and the edge shows how far it is.
      r.full("code");
      await r.work("world", async () => { scene = createScene(grid.cols, grid.rows); for (let k = 0; k < 60; k++) scene.step(STEP); await wait(260); });
    } else {
      const come = {};
      for (const [ms, part, share] of SLOW) {
        await wait(ms);
        r.reach(part, (come[part] = (come[part] || 0) + share));
        r.got(part, 1, Uint8Array.from({ length: 96 }, (_, i) => (i * 37 + ms) & 255));      // (its characters are the bytes that came: made up here)
      }
      for (const part in come) r.full(part);
    }
    await r.work("wave", () => { if (how !== "plain") wash.ready(screen); });
    await wait(200);                                                   // (the last of the edge, on its way down)
    fresh = true; draw();                                              // the game's first picture is under it; the rest waits for the wave
    r.over(() => {
      screen.remove(); cover = null; playing = !calm;
      const l = wash.last;
      said = calm ? "Your device asks for less motion: the game is there at once, with no wave." : l ? `The wave: ${l.pictures} of ${l.of} pictures in ${l.ms} ms, the slowest took ${l.slowest < 9.95 ? l.slowest.toFixed(1) : Math.round(l.slowest)} ms.` : "No wave: it went from the top down.";
      write();
    }, how === "plain" ? { cover: screen, ms: 320 } : { by: wash.over, ms: 320 });
  }

  // ---- the game's own screen
  const ptr = createPointer({ ...pointerOptions, toLocal: (x, y) => picture.cellAt(x, y), onDown(p) { if (calm) return; playing = true; scene.touch(p.x, p.y); } });
  const hand = createPointer({ ...pointerOptions, toLocal: (x, y) => writer.cellAt(x, y), onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); write(); } });
  function button(id, x, y, w, label, on, press) {
    const t = gui.theme, spot = gui.region(id, x, y, w, 3, { label }), ink = on ? t.accent : spot.hot ? t.ink : t.dim, edge = "+" + (on ? "=" : "-").repeat(w - 2) + "+", left = Math.floor((w - label.length) / 2);
    gui.text(x, y, edge, ink); gui.text(x, y + 1, "|", ink); gui.text(x + left, y + 1, label, on ? t.accent : t.ink); gui.text(x + w - 1, y + 1, "|", ink); gui.text(x, y + 2, edge, ink);
    if (spot.clicked) press();
  }
  function write() {
    if (!text) return;
    const { cols } = text, t = gui.theme, wide = Math.min(cols - 2, 72), x = Math.floor((cols - wide) / 2);
    /** @type {null | (() => void)} */ let then = null;
    const row = (y, list) => { const each = Math.floor((wide - list.length + 1) / list.length); list.forEach(([id, short, long, on, press], k) => button(id, x + k * (each + 1), y, each, long.length + 3 <= each ? long : short, on, () => { then = press; })); };
    text.clear(32, 0, NIGHT);
    gui.begin(text, hand.inside ? { x: Math.floor(hand.at.x), y: Math.floor(hand.at.y), down: hand.presses.size > 0 } : { x: -1, y: -1, down: false });
    row(0, [["first", "first", "first open", false, () => open("first")], ["kept", "kept", "kept open", false, () => open("kept")], ["plain", "no wave", "no wave", false, () => open("plain")]]);
    row(3, [["smooth", "smooth", "smooth, not 8-bit", smooth.value > 0, () => { smooth.value = smooth.value ? 0 : 1; }], ["gold", "gold", "a wave of gold", gold, () => { gold = !gold; }]]);
    wrapText(said || "Play the loading screen. Tap the sea while the wave runs: the game has your taps.", wide).slice(0, 3).forEach((line, k) => gui.text(x, 7 + k, line, t.ink));
    gui.end();
    writer.draw(text);
    if (then) { const go = then; then = null; go(); write(); }
  }
  function draw() { if (fresh) { fresh = false; picture.draw(scene.draw(grid)); } }
  const loop = createLoop({
    step: STEP, maxSteps: 4, ...loopOptions,
    update(dt) { if (playing && scene) { scene.step(dt); if (++ticks % 3 === 0) fresh = true; } },
    render() { if (grid && !cover) { draw(); write(); } },
  });
  let ticks = 0;
  fit();
  const detach = words.ownerDocument ? gui.attach(words, () => {}) : () => {};
  return { fit, loop, ptr, hand, gui, open, write, detach, smooth, get grid() { return grid; }, get text() { return text; }, get scene() { return scene; }, get cover() { return cover; }, get says() { return said; }, get playing() { return playing; } };
}

if (typeof document !== "undefined" && document.getElementById("view")) {
  const view = /** @type {HTMLCanvasElement} */ (document.getElementById("view")), words = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = /** @type {HTMLElement} */ (view.parentElement);
  const app = createApp({ stage, view, words, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), calm: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) view.addEventListener(name.slice(2), fn);
  for (const [name, fn] of Object.entries(app.hand.props)) words.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  app.open("first");
}
