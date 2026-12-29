// One slider for everything that moves: a fire, water, a colour cycle and a turning model, from 8-bit to smooth.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { createLook } from "../../addons/fried-look.js";
import { createScene, GROUND } from "./scene.js";

const look = createLook("scratch"), STOPS = [["8-bit", 0], ["half", 0.5], ["smooth", 1]];
const STEP = 1 / 60;
const FOOT = 9, RAIL = 4;                                    // rows for the slider and its words, under the pictures
const says = (v) => (v === 0 ? "8-bit: every step held, as an old game does." : v < 0.4 ? "A little in between." : v < 0.6 ? "Half: 30 pictures a second at most, a good stop for a phone." : v < 1 ? "Nearly every picture the screen can show." : "Smooth: every picture the screen can show.");

/** The page on two canvases: `view` for the four pictures in small characters, `words` for the slider. */
export function createApp({ view, words, size, value = 0, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now() }) {
  const smooth = createSmooth({ value }), gui = createGridUi(look.ui);
  const renderer = createGridRenderer({ canvas: view, pixels: true, ...rendererOptions }), writer = createGridRenderer({ canvas: words, pixels: true, ...rendererOptions });
  let grid = null, text = null, scene = [], at = [], fresh = true, asleep = still, held = null;
  const spent = { ms: 0, pictures: 0, since: 0, says: "" };

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const big = Math.max(1, Math.round((w < 700 ? 8 : 9) * dpr)) / dpr, small = Math.max(1, Math.round((w < 700 ? 5 : 7) * dpr)) / dpr;
    const tc = Math.floor(w / big + 1e-6), high = Math.max(80, h - FOOT * big * 2), cols = Math.floor(w / small + 1e-6), rows = Math.floor(high / (small * 2) + 1e-6);
    if (!grid || grid.cols !== cols || grid.rows !== rows) {
      const pc = Math.floor((cols - 1) / 2), pr = Math.floor((rows - 3) / 2);
      grid = createGrid(cols, rows); grid.clear(32, 0, GROUND);
      scene = createScene(pc, pr, smooth);
      at = scene.map((_, k) => ({ x: k % 2 ? cols - pc : 0, y: 1 + Math.floor(k / 2) * (pr + 1) }));
    }
    if (!text || text.cols !== tc) text = createGrid(tc, FOOT);
    renderer.resize(cols, rows, cols * small, rows * small * 2, dpr);
    writer.resize(tc, FOOT, tc * big, FOOT * big * 2, dpr);
    for (const [c, wide, top] of [[view, cols * small, 0], [words, tc * big, h - FOOT * big * 2]]) { c.style.left = Math.round(((w - wide) / 2) * dpr) / dpr + "px"; c.style.top = Math.round(top * dpr) / dpr + "px"; }
    fresh = true;
  }

  const panelAt = (p) => { const k = scene.findIndex((s, q) => p.x >= at[q].x && p.x < at[q].x + s.grid.cols && p.y >= at[q].y && p.y < at[q].y + s.grid.rows); return k < 0 ? null : { k, x: p.x - at[k].x, y: p.y - at[k].y }; };
  const pond = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { asleep = false; const q = panelAt(p); held = q && scene[q.k].stir ? { ...q, t: now } : null; if (held) scene[held.k].stir(held.x, held.y, held.x, held.y, 0.1, now); },
    onMove(p) {
      if (!held) return;
      const x = p.x - at[held.k].x, y = p.y - at[held.k].y;
      if (Math.floor(x) === Math.floor(held.x) && Math.floor(y) === Math.floor(held.y)) return;
      scene[held.k].stir(held.x, held.y, x, y, Math.max(0.03, now - held.t), now);
      held = { ...held, x, y, t: now };
    },
    onUp() { held = null; },
  });

  // The slider's row is thinner than a finger: the rows beside it count as it.
  const thumb = (p) => ({ x: Math.floor(p.x), y: Math.abs(Math.floor(p.y) - RAIL) < 2 ? RAIL : Math.floor(p.y) });
  const hand = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => writer.cellAt(x, y),
    onTap(p) { const q = thumb(p), at = gui.nearest(q.x, q.y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); },
  });

  // The slider and what it comes to.
  function write() {
    const { cols } = text, t = gui.theme, wide = Math.min(cols - 2, 60), x = Math.floor((cols - wide) / 2);
    text.clear(32, 0, GROUND);
    gui.begin(text, hand.inside || hand.presses.size ? { ...thumb(hand.at), down: hand.presses.size > 0 } : { x: -1, y: -1, down: false });
    // Three stops to tap, each over its place on the slider.
    STOPS.forEach(([name, v], k) => {
      const w = name.length + 4, sx = k === 0 ? x : k === 1 ? x + Math.floor((wide - w) / 2) : x + wide - w, on = smooth.value === v, spot = gui.region(name, sx, 0, w, 3, { label: name + (on ? ", chosen" : "") }), ink = on ? t.accent : spot.hot ? t.ink : t.dim, edge = "+" + (on ? "=" : "-").repeat(w - 2) + "+";
      gui.text(sx, 0, edge, ink); gui.text(sx, 1, "| " + name + " |", ink); gui.text(sx, 2, edge, ink);
      if (spot.clicked) { smooth.value = v; asleep = false; }
    });
    const v = gui.slider("8-bit to smooth", x, RAIL, wide, smooth.value, { fg: t.ink });
    // (It stops at the ends and the half by itself.)
    if (v !== smooth.value) { smooth.value = STOPS.map((s) => s[1]).find((s) => Math.abs(s - v) < 0.035) ?? Math.round(v * 100) / 100; asleep = false; }
    wrapText(asleep ? "Your device asks for less motion, so nothing moves. Touch a picture to start." : says(smooth.value), wide).slice(0, 2).forEach((line, k) => gui.text(x, 6 + k, line, t.ink));
    gui.text(x, 8, asleep ? "" : spent.says, t.dim);
    gui.end();
    writer.draw(text);
  }

  let now = 0;
  const loop = createLoop({
    // (The rules' own steps are inside the tools: here the loop only tells the time, to the picture.)
    step: STEP, maxSteps: 6, ...loopOptions,
    update() {},
    render(alpha) {
      if (!grid) return;
      const began = clock();
      if (!asleep) now = loop.time + alpha * STEP;
      let moved = false;
      scene.forEach((s, k) => {
        if (!s.update(now) && !fresh) return;
        moved = true;
        s.draw(s.grid, now);
        const g = s.grid, o = at[k];
        for (let y = 0; y < g.rows; y++) { const from = y * g.cols, to = (y + o.y) * grid.cols + o.x; grid.ch.set(g.ch.subarray(from, from + g.cols), to); grid.fg.set(g.fg.subarray(from, from + g.cols), to); grid.bg.set(g.bg.subarray(from, from + g.cols), to); }
      });
      if (moved || fresh) { fresh = false; renderer.draw(grid); spent.pictures++; }
      spent.ms += clock() - began;
      if (now - spent.since >= 1) { spent.says = `${Math.round(spent.pictures / (now - spent.since))} pictures a second, ${(spent.ms / (now - spent.since) / 10).toFixed(0)}% busy`; spent.ms = spent.pictures = 0; spent.since = now; }
      write();
    },
  });
  fit();
  const detach = words.ownerDocument ? gui.attach(words, () => {}) : () => {};
  return { fit, loop, smooth, gui, renderer, writer, pond, hand, detach, get grid() { return grid; }, get text() { return text; }, get scene() { return scene; }, get places() { return at; } };
}

if (typeof document !== "undefined" && document.getElementById("view")) {
  const view = /** @type {HTMLCanvasElement} */ (document.getElementById("view")), words = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = view.parentElement;
  const app = createApp({ view, words, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.pond.props)) view.addEventListener(name.slice(2), fn);
  for (const [name, fn] of Object.entries(app.hand.props)) words.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
