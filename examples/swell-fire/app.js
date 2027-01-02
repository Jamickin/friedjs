// The swell, the fires and what they carry, on light and on dark paper: createSwell, and a fire's `backs` and `lift`.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createScene, DARK } from "./scene.js";

const look = createLook("scratch"), FOOT = 6, STEP = 1 / 30;       // rows for the words and the button, under the picture

/** The page on two canvases: `view` for the picture in small characters, `words` for the rest. */
export function createApp({ view, words, size, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {} }) {
  const gui = createGridUi(look.ui), renderer = createGridRenderer({ canvas: view, pixels: true, ...rendererOptions }), writer = createGridRenderer({ canvas: words, pixels: true, ...rendererOptions });
  let grid = null, text = null, scene = null, asleep = still, fresh = true;

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const big = Math.max(1, Math.round((w < 700 ? 8 : 9) * dpr)) / dpr, small = Math.max(1, Math.round((w < 700 ? 5 : 7) * dpr)) / dpr;
    const tc = Math.floor(w / big + 1e-6), high = Math.max(80, h - FOOT * big * 2), cols = Math.floor(w / small + 1e-6), rows = Math.floor(high / (small * 2) + 1e-6);
    if (!grid || grid.cols !== cols || grid.rows !== rows) { const colours = !scene || scene.colours; grid = createGrid(cols, rows); scene = createScene(cols, rows); scene.colours = colours; for (let k = 0; k < 40; k++) scene.step(STEP); }
    if (!text || text.cols !== tc) text = createGrid(tc, FOOT);
    renderer.resize(cols, rows, cols * small, rows * small * 2, dpr);
    writer.resize(tc, FOOT, tc * big, FOOT * big * 2, dpr);
    for (const [c, wide, top] of [[view, cols * small, 0], [words, tc * big, h - FOOT * big * 2]]) { c.style.left = Math.round(((w - wide) / 2) * dpr) / dpr + "px"; c.style.top = Math.round(top * dpr) / dpr + "px"; }
    fresh = true;
  }

  const ptr = createPointer({ ...pointerOptions, toLocal: (x, y) => renderer.cellAt(x, y), onDown(p) { asleep = false; scene.touch(p.x, p.y); } });
  const hand = createPointer({ ...pointerOptions, toLocal: (x, y) => writer.cellAt(x, y), onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); } });

  function write() {
    const { cols } = text, t = gui.theme, wide = Math.min(cols - 2, 60), x = Math.floor((cols - wide) / 2), name = scene.colours ? "colour behind the fire: on" : "colour behind the fire: off", w = Math.min(wide, name.length + 4), bx = x + Math.floor((wide - w) / 2);
    text.clear(32, 0, DARK);
    gui.begin(text, hand.inside ? { x: Math.floor(hand.at.x), y: Math.floor(hand.at.y), down: hand.presses.size > 0 } : { x: -1, y: -1, down: false });
    const spot = gui.region("colours", bx, 0, w, 3, { label: name }), ink = scene.colours ? t.accent : spot.hot ? t.ink : t.dim, edge = "+" + (scene.colours ? "=" : "-").repeat(w - 2) + "+";
    gui.text(bx, 0, edge, ink); gui.text(bx, 1, "| " + name.slice(0, w - 4).padEnd(w - 4) + " |", ink); gui.text(bx, 2, edge, ink);
    if (spot.clicked) { scene.colours = !scene.colours; fresh = true; }
    wrapText(asleep ? "Your device asks for less motion. Touch the picture to start." : "Tap the sea to drop a stone, a fire to throw in a paper ball.", wide).slice(0, 3).forEach((line, k) => gui.text(x, 3 + k, line, t.ink));
    gui.end();
    writer.draw(text);
  }

  const loop = createLoop({
    step: STEP, maxSteps: 4, ...loopOptions,
    update(dt) { if (scene && !asleep) scene.step(dt); },
    render() {
      if (!grid) return;
      if (fresh || (loop.stats.steps && !asleep)) { fresh = false; renderer.draw(scene.draw(grid)); }
      write();
    },
  });
  fit();
  const detach = words.ownerDocument ? gui.attach(words, () => {}) : () => {};
  return { fit, loop, ptr, hand, gui, detach, get grid() { return grid; }, get text() { return text; }, get scene() { return scene; } };
}

if (typeof document !== "undefined" && document.getElementById("view")) {
  const view = /** @type {HTMLCanvasElement} */ (document.getElementById("view")), words = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = view.parentElement;
  const app = createApp({ view, words, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) view.addEventListener(name.slice(2), fn);
  for (const [name, fn] of Object.entries(app.hand.props)) words.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
