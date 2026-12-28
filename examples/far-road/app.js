// A long road from low behind a car: how far one sees, with fried-far and without, and what it costs on this very screen.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createScene, look } from "./scene.js";

export const SPEEDS = [0, 30, 60, 100, 160, 220];          // km/h
export const REACH = [100, 300, 1000, 2000, 4000];          // metres
/** How fine the road is drawn: the least width of a character in CSS pixels, and the most characters. */
export const FINE = [{ name: "fine", cell: 5, most: 9000 }, { name: "finer", cell: 4, most: 18000 }, { name: "finest", cell: 3, most: 32000 }];
const PAST = [100, 300, 1000], at = (a, part) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * part))] : 0), middle = (a) => at(a, 0.5);
/** How many pictures the times are taken over: five seconds at sixty a second. */
const MANY = 300;

const COUNT = 7, across = (cols) => (cols >= 80 ? COUNT : cols >= 44 ? 4 : 3);

/** The page on two canvases, the road and the words over it: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, over, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {}, sceneOptions = {}, now = () => performance.now() }) {
  const road = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), scene = createScene(sceneOptions);
  let grid = null, hud = null, foot = 7, head = 4, speed = 3, reach = 2, fine = 0, tiny = 2, left = 1, asleep = still, dirty = true, cell = 2, said = 0, was = 0, skip = 0, figures = [], roads = [];
  // What pictures took, with small characters and without: how long each was worked on (made, drawn), and how far apart they came.
  const times = [0, 1].map(() => ({ apart: [], made: [], drawn: [] })), mode = () => (scene.fine.settings.on && tiny > 1 ? 1 : 0);

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(14, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    head = cols >= 60 ? 6 : 7; foot = 3 * Math.ceil(COUNT / across(cols));
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr);
    put(over, (w - cols * uw) / 2, 0);
    const down = head * uw * 2, high = (rows - head - foot) * uw * 2, F = FINE[fine], cw = Math.max(2, Math.round(Math.max(F.cell, Math.sqrt((w * high) / 2 / F.most)) * dpr)) / dpr;
    const c = Math.ceil(w / cw) + 2, r = Math.max(6, Math.ceil(high / (cw * 2))) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    road.resize(c, r, c * cw, r * cw * 2, dpr);
    cell = road.cell ? road.cell.h / road.cell.w : 2; tiny = scene.fine.fit(cw * dpr);
    // (A character more all round, out of sight: fried-mesh rules a line where the picture ends.)
    put(canvas, (w - c * cw) / 2, down - cw * 2); canvas.style.clipPath = `inset(${cw * 2}px 0 ${Math.max(0, (r - 1) * cw * 2 - high)}px)`;
    fresh();
  }
  // (The first few after a change are the change's own.)
  function fresh(all = true) { dirty = true; skip = 5; if (all) for (const t of times) t.apart = [], t.made = [], t.drawn = []; }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => words.cellAt(x, y),
    onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); asleep = false; dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, on = scene.far.settings.on, small = scene.fine.settings.on && tiny > 1;
    hud.clear(" ", 0, TRANSPARENT);
    hud.fill(0, 0, cols, head, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    gui.text(1, 0, asleep ? "Tap a button to drive." : `${SPEEDS[speed]} km/h, ${REACH[reach]} m in view`, theme.ink);
    figures.forEach((line, k) => gui.text(1, 1 + k, line, k === 2 - mode() ? theme.accent : theme.dim));
    roads.forEach((line, k) => gui.text(1, 5 + k, line, theme.ink));
    const buttons = [
      { id: "nearer", name: "nearer", off: reach === 0, label: "See less far", go: () => { reach--; } },
      { id: "farther", name: "farther", off: reach === REACH.length - 1, label: "See farther", go: () => { reach++; } },
      { id: "plain", name: on ? "LOD on" : "LOD off", lit: on, label: "Far things drawn plainer: on or off", go: () => { scene.far.set({ on: !on }); } },
      { id: "tiny", name: tiny < 2 ? "no tiny" : small ? "tiny on" : "tiny off", lit: small, off: tiny < 2, label: "Smaller characters for what is far off: on or off", go: () => { scene.fine.set({ on: !small }); } },
      { id: "slower", name: "slower", off: speed === 0, label: "Slower", go: () => { speed--; } },
      { id: "faster", name: "faster", off: speed === SPEEDS.length - 1, label: "Faster", go: () => { speed++; } },
      { id: "fine", name: FINE[fine].name, lit: fine > 0, label: "How fine the road is drawn", go: () => { fine = (fine + 1) % FINE.length; fit(); } },
    ];
    const side = across(cols), wide = Math.min(16, Math.floor((cols - 1) / side)), left = Math.floor((cols - wide * side + 1) / 2);
    let pressed = false;
    buttons.forEach((b, k) => {
      const x = left + (k % side) * wide, y = rows - foot + Math.floor(k / side) * 3, w = wide - 1;
      const at = gui.region(b.id, x, y, w, 3, { label: b.label }), ink = b.off ? theme.faint : b.lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (b.lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink);
      gui.text(x + Math.floor((w - b.name.length) / 2), y + 1, b.name, ink);
      if (at.clicked && !b.off) { b.go(); asleep = false; pressed = true; fresh(b.id !== "tiny"); }
    });
    gui.end();
    scene.speed = SPEEDS[speed] / 3.6; scene.reach = REACH[reach];
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 10, maxSteps: 1, ...loopOptions,
    // (Driven by the time that has really gone by, not in steps of a sixtieth: a screen that isn't at sixty would show some pictures twice.)
    render(alpha, dt) {
      if (!grid || !(dirty || !asleep)) return;
      if (!asleep) scene.drive(dt);
      const t = now(), T = times[mode()], keep = (a, v) => { a.push(v); if (a.length > MANY) a.shift(); };
      if (skip > 0) skip--; else if (!asleep && t - was < 1000) keep(T.apart, t - was);
      was = t;
      if (left) { left = scene.far.ready(8); if (!left) fresh(); }          // (all of the road got ready at once would hold the page up on a phone)
      if (dirty || t - said > 500) {
        said = t;
        // (Work: what a picture took to work out and draw. Apart: the time from one to the next, as the screen really got them.)
        const line = (name, cells) => name.padEnd(9) + cells.map((v) => v.padStart(7)).join(""), row = (name, { apart, made, drawn }, none = "not measured yet") => (apart.length < 30 ? name.padEnd(10) + none : line(name, [at(apart, 0.5), at(apart, 0.95), middle(made) + middle(drawn)].map((v) => v.toFixed(1))));
        figures = left ? [`getting ready: ${left}`] : [line("ms", ["apart", "slow5%", "work"]), row("tiny: on", times[1], tiny < 2 ? "too few pixels" : undefined), row("tiny: off", times[0]), `${grid.cols} x ${grid.rows}, ${Math.round(scene.far.stats.triangles / 1000)}k faces`];
        const seen = T.made.length < 5 || !scene.last ? null : PAST.map((m) => scene.road(m)), told = seen && [`road past ${PAST.join(", ")} m:`, `${seen.map((v) => v.now).join(", ")} characters${seen.some((v) => v.now !== v.big) ? `, was ${seen.map((v) => v.big).join(", ")}` : ""}`];
        roads = told ? (head === 6 ? [told.join(" ")] : told) : [];
        dirty = false;
        if (widgets()) widgets();                         // (a button that was pressed shows at once)
        words.draw(hud);
      }
      const a = now(); scene.draw(grid, { aspect: cell }); const b = now(); road.draw(grid, { small: scene.fine }); const c = now();
      if (!skip) { keep(T.made, b - a); keep(T.drawn, c - b); }
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, scene, detach, get grid() { return grid; }, get hud() { return hud; }, get speed() { return SPEEDS[speed]; }, get reach() { return REACH[reach]; }, get fine() { return FINE[fine].name; } };
}

if (typeof document !== "undefined" && document.getElementById("road")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("road")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({
    canvas, over,
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }),
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
