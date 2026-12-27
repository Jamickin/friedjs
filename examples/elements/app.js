// One candle, one spill, one flame: a small floor to try fried-elements on, and to hear with fried-sound.
// Everything on the screen is one fried-grid, the words and buttons too.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createHearing, createSound, soundElements } from "../../addons/fried-sound.js";
import { createScene, look } from "./scene.js";

export const TOOLS = [
  { id: "water", name: "water", says: "Drag to pour water." },
  { id: "flame", name: "flame", says: "Touch straw or the candle to light it." },
  { id: "straw", name: "straw", says: "Drag to lay straw. It burns." },
  { id: "wall", name: "wall", says: "Drag to build a wall. Start on one to take it down." },
];
const HEAD = 3, FOOT = 4;                      // rows for the words above and the buttons below
const START = "Drag the candle, or pick a tool and draw on the floor.";

/** The page on a canvas: `size()` says how big it may be, `schedule` how frames come (tests give their own). */
export function createApp({ canvas, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound(soundOptions);
  let grid = null, scene = null, heard = null, tool = "water", words = still ? "Your device wants less motion. Touch the floor to start." : START, said = 0;
  let asleep = still, dirty = true, held = null, from = null;

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    // Cells of whole screen pixels: about 8 CSS pixels wide on a phone, a little more on a big screen.
    const cw = Math.max(1, Math.round((w < 700 ? 8 : 9) * dpr)) / dpr, cols = Math.max(30, Math.floor(w / cw + 1e-6)), rows = Math.max(14, Math.floor(h / (cw * 2) + 1e-6));
    if (!grid || grid.cols !== cols || grid.rows !== rows) {
      // (A phone's address bar comes and goes: what was built stays, in a floor a few rows shorter.)
      const old = scene && grid.cols === cols && Math.abs(grid.rows - rows) < 9 ? scene : null;
      grid = createGrid(cols, rows);
      scene = createScene(cols, rows, { y0: HEAD, y1: rows - FOOT }, old);
      // (It is heard from where the candle stands, and the candle itself burns in silence.)
      heard?.stop();
      sound.hearing = createHearing(cols, rows, { far: 56 });
      heard = soundElements(sound, scene.world, { wick: 0 });
      held = null;
    }
    renderer.resize(cols, rows, cols * cw, rows * cw * 2, dpr);
    canvas.style.left = Math.round(((w - cols * cw) / 2) * dpr) / dpr + "px";
    canvas.style.top = Math.max(0, Math.round((h - rows * cw * 2) * dpr) / dpr) + "px";
    dirty = true;
  }

  const say = (text) => { words = text; said = loop ? loop.time : 0; dirty = true; };

  // What the finger does at (x, y), having come from (a, b).
  function use(a, b, x, y, dt) {
    const { world, floor } = scene, on = y >= floor.y0 && y < floor.y1;
    if (!on) return;
    if (tool === "water") { world.pour(a, b, x, y, { dt, radius: 1.6 }); sound.play("drip", { x, y }); }
    else if (tool === "straw") world.paint("fuel", a, b, x, y, { radius: 1 });
    else if (tool === "wall") world.paint("wall", a, b, x, y, held && held.away ? { radius: 1, to: 0 } : { radius: 0.5 });
    else {
      const lit = world.ignite(x, y, 1.2), i = Math.floor(y) * world.cols + Math.floor(x);
      if (lit) return;
      scene.steam.emit(2, { x, y, kind: "spark", colors: [0xfff0b0, 0xffa030, 0x802010] });
      if (!world.burn[i]) say(world.fuel[i] > 0 && world.wet[i] >= world.rules.damp ? "Too wet to burn. It has to dry first." : world.fuel[i] > 0 ? words : "Nothing to burn here. Lay some straw.");
    }
    dirty = true;
  }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p, press) {
      if (asleep) { asleep = false; say(START); }
      if (p.y < HEAD || p.y >= grid.rows - FOOT) return;
      const c = scene.candle, wall = scene.world.wall[Math.floor(p.y) * grid.cols + Math.floor(p.x)] > 0;
      held = { candle: Math.abs(p.x - c.x - 0.5) < 3 && p.y > c.y - 3 && p.y < c.y + 2, away: tool === "wall" && wall, t: loop.time };
      from = { x: p.x, y: p.y };
      if (!held.candle) use(p.x, p.y, p.x, p.y, 0.1);
      press.data = held;
    },
    onMove(p) {
      if (!held || !from) return;
      const x = Math.max(0, Math.min(grid.cols - 1, p.x)), y = Math.max(HEAD, Math.min(grid.rows - FOOT - 1, p.y));
      if (held.candle) { scene.moveCandle(Math.max(1, Math.min(grid.cols - 2, Math.floor(x))), Math.max(HEAD + 2, Math.floor(y))); dirty = true; return; }
      if (Math.floor(x) === Math.floor(from.x) && Math.floor(y) === Math.floor(from.y)) return;
      use(from.x, from.y, x, y, Math.max(0.03, loop.time - held.t));
      from = { x, y }; held.t = loop.time;
    },
    onUp() { held = from = null; },
    onTap(p) { if (p.y >= HEAD && p.y < grid.rows - FOOT) return; const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  // What just happened, in words: the same few things, each when it happens.
  function tell() {
    const { doused, out, lit, caught } = scene.world.happened;
    if (out.length) say("The water put the candle out.");
    else if (lit.length) say("The fire lit the candle again.");
    else if (loop.time - said < 2) return;
    else if (doused.length) say("Water puts the fire out, and wet straw won't burn.");
    else if (caught.length && scene.world.burning === caught.length) say("The straw has caught.");
    else if (!scene.world.burning && scene.world.happened.burnt.length) say("Burnt out. Lay more straw, or light what is left.");
  }

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme;
    // The floor's edges are plain ground: flames and steam don't write over the words.
    grid.fill(0, 0, cols, HEAD, " ", 0, look.ground); grid.fill(0, rows - FOOT, cols, FOOT, " ", 0, look.ground);
    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const noise = gui.region("sound", cols - 15, 0, 7, HEAD, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 14, 1, "sound", noise.hot ? theme.accent : theme.ink);
    gui.text(cols - 14, 2, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (noise.clicked) { sound.set({ on: !sound.on }); sound.play("tap"); say(sound.on ? "Sound on. You hear from the candle." : "Sound off."); }
    const again = gui.region("again", cols - 8, 0, 8, HEAD, { label: "Start again" });
    gui.text(cols - 7, 1, "again", again.hot ? theme.accent : theme.ink);
    grid.put(cols - 7, 2, "=====", theme.faint);
    if (again.clicked) { scene.begin(); say(START); }
    wrapText(words, cols - 16).slice(0, HEAD).forEach((line, k) => gui.text(1, k, line, theme.ink));
    const wide = Math.min(18, Math.floor((cols - 1) / TOOLS.length)), left = Math.floor((cols - wide * TOOLS.length + 1) / 2);
    TOOLS.forEach((t, k) => {
      const x = left + k * wide, y = rows - FOOT, w = wide - 1, on = tool === t.id;
      const spot = gui.region("tool " + t.id, x, y, w, 3, { label: t.name + (on ? ", chosen" : "") }), ink = on ? theme.accent : spot.hot ? theme.ink : theme.dim;
      const edge = "+" + (on ? "=" : "-").repeat(w - 2) + "+";
      grid.put(x, y, edge, ink); grid.put(x, y + 2, edge, ink); grid.put(x, y + 1, "|", ink); grid.put(x + w - 1, y + 1, "|", ink);
      gui.text(x + Math.floor((w - t.name.length) / 2), y + 1, t.name, ink);
      if (spot.clicked) { tool = t.id; say(t.says); }
    });
    gui.end();
  }

  let rested = false;
  const loop = createLoop({
    step: 1 / 10, maxSteps: 3, ...loopOptions,
    update(dt, time) {
      if (asleep || !scene) return;
      // Held in one place, water goes on pouring.
      if (held && !held.candle && tool === "water" && from && time - held.t > 0.25) { use(from.x, from.y, from.x, from.y, 0.1); held.t = time; }
      sound.hearing.moveTo(scene.candle.x, scene.candle.y);
      const steps = scene.world.update(time);
      if (steps) heard.update(steps / 10);
      scene.rise(time);
      tell();
    },
    render() {
      if (!grid || !(dirty || (loop.stats.steps && !asleep))) return;
      // (Nothing burns, runs or dries: the last picture stands, and the page rests.)
      const quiet = scene.world.calm && !scene.steam.count;
      if (!dirty && quiet && rested) return;
      rested = quiet; dirty = false;
      scene.draw(grid);
      widgets();
      if (dirty) { dirty = false; scene.draw(grid); widgets(); }     // (a button that was pressed shows at once)
      renderer.draw(grid);
    },
  });
  fit();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, renderer, sound, detach, get grid() { return grid; }, get scene() { return scene; }, get tool() { return tool; }, get words() { return words; } };
}

if (typeof document !== "undefined" && document.getElementById("view")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("view")), stage = canvas.parentElement;
  const app = createApp({
    canvas,
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }),
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
