// A street rushing past, to see what fried-blur does to it: none, a soft one or strokes, more and less, faster and slower,
// from above and from behind the car.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createScene, look, VIEWS } from "./scene.js";

export const SPEEDS = [5, 30, 60, 90, 120], AMOUNTS = [0.5, 0.75, 1, 1.5, 2];     // km/h, and times the blur
// The looks the first button goes round: what the blur is set to, on the button and in the words at the top.
const LOOKS = [
  { name: "soft", says: "soft blur", set: { on: true, streaks: 0 } },
  { name: "strokes", says: "blur in strokes", set: { on: true, streaks: 5 } },
  { name: "no blur", says: "no blur", set: { on: false } },
];
const HEAD = 2;

/** The page on two canvases, the street and the words over it: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, over, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {} }) {
  const street = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), scene = createScene();
  let grid = null, hud = null, foot = 7, speed = 3, amount = 2, view = 0, kind = 0, asleep = still, dirty = true, cell = 2;

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(12, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 60 ? 3 : 6;
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr);
    put(over, (w - cols * uw) / 2, 0);
    // The street: finer, and never more than 9,000 characters.
    const top = HEAD * uw * 2, high = (rows - HEAD - foot) * uw * 2, cw = Math.max(2, Math.round(Math.max(5, Math.sqrt((w * high) / 2 / 9000)) * dpr)) / dpr, c = Math.ceil(w / cw) + 2, r = Math.max(6, Math.ceil(high / (cw * 2))) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    street.resize(c, r, c * cw, r * cw * 2, dpr);
    cell = street.cell ? street.cell.h / street.cell.w : 2;
    // (A character more all round, out of sight: fried-mesh rules a line where the picture ends.)
    put(canvas, (w - c * cw) / 2, top - cw * 2);
    canvas.style.clipPath = `inset(${cw * 2}px 0 ${Math.max(0, (r - 1) * cw * 2 - high)}px)`;
    dirty = true;
  }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => words.cellAt(x, y),
    onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); asleep = false; dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, blur = scene.blur;
    hud.clear(" ", 0, TRANSPARENT);
    hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    gui.text(1, 0, asleep ? "Tap a button to drive." : `${SPEEDS[speed]} km/h, seen from ${VIEWS[view]}`, theme.ink);
    gui.text(1, 1, LOOKS[kind].says + (blur.on ? `, ${Math.round(AMOUNTS[amount] * 100)}%` : ""), blur.on ? theme.accent : theme.dim);
    const buttons = [
      { id: "blur", name: LOOKS[kind].name, lit: blur.on, label: `${LOOKS[kind].says}. Change to ${LOOKS[(kind + 1) % LOOKS.length].says}`, go: () => { kind = (kind + 1) % LOOKS.length; blur.set(LOOKS[kind].set); } },
      { id: "less", name: "less", off: amount === 0 || !blur.on, label: "Less blur", go: () => { amount--; } },
      { id: "more", name: "more", off: amount === AMOUNTS.length - 1 || !blur.on, label: "More blur", go: () => { amount++; } },
      { id: "view", name: VIEWS[1 - view], label: `See it from ${VIEWS[1 - view]}`, go: () => { view = 1 - view; } },
      { id: "slower", name: "slower", off: speed === 0, label: "Slower", go: () => { speed--; } },
      { id: "faster", name: "faster", off: speed === SPEEDS.length - 1, label: "Faster", go: () => { speed++; } },
    ];
    const across = foot === 3 ? 6 : 3, wide = Math.min(16, Math.floor((cols - 1) / across)), left = Math.floor((cols - wide * across + 1) / 2);
    let pressed = false;
    buttons.forEach((b, k) => {
      const x = left + (k % across) * wide, y = rows - foot + Math.floor(k / across) * 3, w = wide - 1;
      const spot = gui.region(b.id, x, y, w, 3, { label: b.label }), ink = b.off ? theme.faint : b.lit ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink);
      gui.text(x + Math.floor((w - b.name.length) / 2), y + 1, b.name, ink);
      if (spot.clicked && !b.off) { b.go(); asleep = false; pressed = true; }
    });
    gui.end();
    blur.amount = AMOUNTS[amount]; scene.speed = SPEEDS[speed] / 3.6;
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 30, maxSteps: 4, ...loopOptions,
    update(dt) { if (!asleep) scene.drive(dt); },
    render() {
      if (!grid || !(dirty || (loop.stats.steps && !asleep))) return;
      dirty = false;
      if (widgets()) widgets();                         // (a button that was pressed shows at once)
      scene.draw(grid, { view: VIEWS[view], aspect: cell });
      street.draw(grid); words.draw(hud);
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, scene, detach, get grid() { return grid; }, get hud() { return hud; }, get speed() { return SPEEDS[speed]; }, get view() { return VIEWS[view]; } };
}

if (typeof document !== "undefined" && document.getElementById("street")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("street")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({
    canvas, over,
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }),
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
