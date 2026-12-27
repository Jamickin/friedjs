// A street rushing past, to see what fried-shutter does to it: a short smear, none or a long one, from 5 to 220 km/h.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createShutter } from "../../addons/fried-shutter.js";
import { createScene, look } from "./scene.js";

export const SPEEDS = [5, 30, 60, 100, 140, 180, 220];      // km/h
/** How long the shutter is open, in seconds. */
export const SHUTTERS = [{ name: "short", says: "short blur", open: 0.03 }, { name: "off", says: "no blur", open: 0 }, { name: "long", says: "long blur", open: 0.06 }];
const clamp = (v) => Math.max(0, Math.min(1, v));
/** What a shutter does at `v` metres a second: open longer the faster it goes, and less of the way ahead stays clear. Lengths in metres. */
export function atSpeed(v, open) {
  const fast = clamp((v - 18) / 40);
  return { open: open * clamp((v - 7) / 14) * (1 + 1.5 * fast), clear: 5.2 - 3.2 * fast, full: 17 - 8 * fast, middle: 0.55 * fast * fast };
}
const HEAD = 2;

/** The page on four canvases, the street, its smear, the car that stays sharp and the words over all of it: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, smear, car, over, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {} }) {
  const street = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), own = createGridRenderer({ canvas: car, pixels: true, alpha: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), scene = createScene();
  const shutter = createShutter({ canvas: smear, from: canvas, ground: look.ground });
  let grid = null, top = null, hud = null, foot = 7, speed = 4, open = 0, asleep = still, dirty = true, cw = 5, cell = 2;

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
    const down = HEAD * uw * 2, high = (rows - HEAD - foot) * uw * 2; cw = Math.max(2, Math.round(Math.max(5, Math.sqrt((w * high) / 2 / 9000)) * dpr)) / dpr;
    const c = Math.ceil(w / cw) + 2, r = Math.max(6, Math.ceil(high / (cw * 2))) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) { grid = createGrid(c, r); top = createGrid(c, r); }
    for (const el of [street, own]) el.resize(c, r, c * cw, r * cw * 2, dpr);
    cell = street.cell ? street.cell.h / street.cell.w : 2;
    // (A character more all round, out of sight: fried-mesh rules a line where the picture ends.)
    for (const el of [canvas, smear, car]) { put(el, (w - c * cw) / 2, down - cw * 2); el.style.clipPath = `inset(${cw * 2}px 0 ${Math.max(0, (r - 1) * cw * 2 - high)}px)`; }
    dirty = true;
  }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => words.cellAt(x, y),
    onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); asleep = false; dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme;
    hud.clear(" ", 0, TRANSPARENT);
    hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    gui.text(1, 0, asleep ? "Tap a button to drive." : `${SPEEDS[speed]} km/h`, theme.ink);
    gui.text(1, 1, SHUTTERS[open].says, SHUTTERS[open].open ? theme.accent : theme.dim);
    const buttons = [
      ...SHUTTERS.map((s, k) => ({ id: s.name, name: s.name, lit: k === open, label: s.says, go: () => { open = k; } })),
      { id: "slower", name: "slower", off: speed === 0, label: "Slower", go: () => { speed--; } },
      { id: "faster", name: "faster", off: speed === SPEEDS.length - 1, label: "Faster", go: () => { speed++; } },
    ];
    const across = foot === 3 ? 5 : 3, wide = Math.min(16, Math.floor((cols - 1) / across)), left = Math.floor((cols - wide * across + 1) / 2);
    let pressed = false;
    buttons.forEach((b, k) => {
      const x = left + (k % across) * wide, y = rows - foot + Math.floor(k / across) * 3, w = wide - 1;
      const spot = gui.region(b.id, x, y, w, 3, { label: b.label }), ink = b.off ? theme.faint : b.lit ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink);
      gui.text(x + Math.floor((w - b.name.length) / 2), y + 1, b.name, ink);
      if (spot.clicked && !b.off) { b.go(); asleep = false; pressed = true; }
    });
    gui.end();
    scene.speed = SPEEDS[speed] / 3.6;
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 30, maxSteps: 4, ...loopOptions,
    update(dt) { if (!asleep) scene.drive(dt); },
    render() {
      if (!grid || !(dirty || (loop.stats.steps && !asleep))) return;
      dirty = false;
      if (widgets()) widgets();                         // (a button that was pressed shows at once)
      scene.draw(grid, top, { aspect: cell });
      street.draw(grid); own.draw(top); words.draw(hud);
      // How far the street runs meanwhile, and how wide a metre lies across that way, in CSS pixels.
      const px = ([x, y]) => [x * cw, y * cw * cell], [bx, by] = px(scene.back), [ax, ay] = px(scene.aside), s = atSpeed(asleep ? 0 : scene.speed, SHUTTERS[open].open), run = scene.speed * s.open, metre = Math.abs(ax * by - ay * bx) / Math.hypot(bx, by);
      shutter.set({ clear: metre * s.clear, full: metre * s.full, middle: s.middle });
      shutter.draw({ dx: bx * run, dy: by * run, at: px(scene.at) });
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, scene, shutter, detach, get grid() { return grid; }, get hud() { return hud; }, get speed() { return SPEEDS[speed]; }, get open() { return SHUTTERS[open].open; } };
}

if (typeof document !== "undefined" && document.getElementById("street")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("street")), smear = /** @type {HTMLCanvasElement} */ (document.getElementById("smear")), car = /** @type {HTMLCanvasElement} */ (document.getElementById("car")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({
    canvas, smear, car, over,
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }),
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
