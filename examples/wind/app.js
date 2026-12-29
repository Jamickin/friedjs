// The wind past something fast, to listen to: `soundWind` of fried-sound beside a wind that is noise with its pitch turned up.
// Everything on the screen is one fried-grid. Drag the speed, or hit the thing and hear a whole flight.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound, soundWind, WIND } from "../../addons/fried-sound.js";

export const look = createLook("scratch");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Sounds that go on and are only turned up and down in pitch: what a wind is easily made of, and why it whines. */
export const LOOPS = { oldWind: { vol: 0.5, loop: true, parts: [{ wave: "noise", freq: 900, dur: 3 }] } };
/** The winds there are: `make(sound)` answers `{ update(speed 0..1, dt, tone), stop() }`. */
export const WINDS = [
  { id: "new", says: "fried's wind: faster is louder and fuller, and hardly higher", make(sound) { const w = soundWind(sound); return { update: (speed, dt, tone) => w.set({ tone }).update({ speed }, dt), stop: () => w.stop() }; } },
  // (Turned down to be as loud as the new one at full speed, by measurement.)
  { id: "old", says: "the wind as it was: one narrow noise, and its pitch goes up threefold", make(sound) { const v = sound.voice("oldWind"); return { update: (speed) => v.set({ volume: 0.46 * speed, pitch: 0.7 + 1.5 * speed }), stop: () => v.stop() }; } },
];

/** A flight, 0..1 of the fastest, `t` seconds after the blow; null once it lies still. `at`: how high it is, 0..1. */
export function flight(t) {
  const legs = [[3.4, 1, 1], [1.7, 0.55, 0.3], [0.9, 0.3, 0.09]];
  for (const [long, fast, high] of legs) {
    if (t < long) { const k = (2 * t) / long - 1; return { speed: fast * Math.sqrt(0.3 + 0.7 * k * k) * (1 - 0.12 * (t / long)), at: high * (1 - k * k) }; }
    t -= long;
  }
  return null;
}

/** The page on a canvas: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, size, winds = WINDS, loops = LOOPS, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ ...soundOptions, sounds: { ...loops } });
  const values = { speed: 0, tone: 0.4 + Math.log2(WIND.tone) / 2.5 }, toneOf = (v) => 2 ** ((v - 0.4) * 2.5);             // (0.5 to 2.8 times as high, 1 at two fifths)
  let grid = null, pick = 0, wind = winds[0].make(sound), began = null, height = 0, gone = 0, held = null, drawn = -1, dirty = true;

  function choose(k) { if (k === pick) return; wind.stop(); pick = k; wind = winds[k].make(sound); dirty = true; }
  function hit() { began = began === null ? loop.time : null; if (began === null) { values.speed = 0; height = 0; } dirty = true; }
  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const cw = Math.max(1, Math.round((w < 700 ? 8 : 9) * dpr)) / dpr, cols = Math.max(30, Math.floor(w / cw + 1e-6)), rows = Math.max(16, Math.floor(h / (cw * 2) + 1e-6));
    if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
    renderer.resize(cols, rows, cols * cw, rows * cw * 2, dpr);
    canvas.style.left = Math.round(((w - cols * cw) / 2) * dpr) / dpr + "px";
    canvas.style.top = Math.max(0, Math.round((h - rows * cw * 2) * dpr) / dpr) + "px";
    dirty = true;
  }

  const foot = () => (grid.cols >= 60 ? 6 : 9);
  const sliders = () => { const y = grid.rows - foot(), wide = grid.cols >= 60, half = grid.cols >> 1; return [{ id: "speed", x: 1, y, w: wide ? half - 2 : grid.cols - 2 }, { id: "tone", x: wide ? half + 1 : 1, y: wide ? y : y + 3, w: wide ? half - 2 : grid.cols - 2 }]; };
  const under = (p) => sliders().find((s) => p.y >= s.y && p.y < s.y + 3 && p.x >= s.x - 1 && p.x <= s.x + s.w) ?? null;
  function slide(s, p) { values[s.id] = clamp((p.x - s.x - 1) / Math.max(1, s.w - 3), 0, 1); if (s.id === "speed") { began = null; height = 0; } dirty = true; }
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = under(p); if (held) slide(held, p); },
    onMove(p) { if (held) slide(held, p); },
    onUp() { held = null; },
    onTap(p) { if (under(p)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme, top = 5, floor = rows - foot() - 2;
    grid.fill(0, 0, cols, rows, " ", 0, look.ground);
    // Lines of air that go by, and what flies through them
    for (let y = top; y < floor; y++) {
      const own = (Math.sin(y * 127.1) * 43758.5) % 1 * 0.5 + 0.5, long = 1 + Math.round(values.speed * (4 + 9 * own)), at = cols - 1 - Math.floor((gone * (0.6 + 0.8 * own) + own * 311) % (cols + 14));
      if (values.speed > 0.03) for (let k = 0; k < long; k++) if (at + k >= 0 && at + k < cols) grid.put(at + k, y, values.speed > 0.5 ? "=" : "-", y % 3 ? theme.faint : theme.dim);
    }
    for (let x = 0; x < cols; x++) grid.put(x, floor, (x + Math.floor(gone)) % 9 ? "-" : "+", theme.faint);
    const y = Math.round(floor - 1 - height * (floor - top - 1)), x = Math.floor(cols * 0.4);
    grid.put(x - 1, y, "(", theme.accent); grid.put(x, y, values.speed > 0.6 ? "O" : "o", theme.accent); grid.put(x + 1, y, ")", theme.accent);

    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const noise = gui.region("sound", cols - 7, 0, 7, 3, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 6, 0, "sound", noise.hot ? theme.accent : theme.ink); gui.text(cols - 6, 1, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (noise.clicked) { sound.set({ on: !sound.on }); dirty = true; }
    wrapText(winds[pick].says, cols - 9).slice(0, 4).forEach((l, k) => gui.text(1, k, l, theme.ink));

    const says = { speed: `speed ${Math.round(values.speed * 100)}%`, tone: pick ? "deeper or lighter: new only" : "deeper or lighter" };
    for (const s of sliders()) { gui.text(s.x, s.y, says[s.id].slice(0, s.w), theme.ink); gui.slider(s.id, s.x, s.y + 1, s.w, values[s.id], { label: s.id, fg: s.id === "tone" && pick ? theme.faint : theme.accent }); }
    const line = [{ id: "hit", says: began === null ? "hit it" : "stop", on: began !== null, go: hit }, ...winds.map((w, k) => ({ id: w.id, says: w.id, on: k === pick, go: () => choose(k) }))];
    const each = Math.min(14, Math.floor((cols - 1) / line.length)); let left = Math.floor((cols - each * line.length + 1) / 2), pressed = false;
    for (const b of line) {
      const spot = gui.region(b.id, left, rows - 3, each - 1, 3, { label: b.says + (b.on ? ", chosen" : "") }), ink = b.on ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.on ? "=" : "-").repeat(each - 3) + "+";
      grid.put(left, rows - 3, edge, ink); grid.put(left, rows - 1, edge, ink); grid.put(left, rows - 2, "|", ink); grid.put(left + each - 2, rows - 2, "|", ink);
      gui.text(left + Math.floor((each - 1 - b.says.length) / 2), rows - 2, b.says, ink);
      if (spot.clicked) { b.go(); pressed = true; }
      left += each;
    }
    gui.end();
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 3, ...loopOptions,
    update(dt, time) {
      if (held && !ptr.presses.size) held = null;            // (a finger the browser took away)
      if (began !== null) { const f = flight(time - began); values.speed = f?.speed ?? 0; height = f?.at ?? 0; if (!f) { began = null; dirty = true; } }
      gone += values.speed * 90 * dt;
      wind.update(values.speed, dt, toneOf(values.tone));
    },
    render() {
      const tick = Math.floor(loop.time * 20);
      if (!grid || (!dirty && (tick === drawn || !values.speed))) return;
      drawn = tick; dirty = false;
      if (widgets()) widgets();
      renderer.draw(grid);
    },
  });
  fit();
  widgets();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, sound, detach, hit, choose, values, toneOf, get wind() { return winds[pick].id; }, get flying() { return began !== null; }, get grid() { return grid; } };
}

/** Puts the page on its canvas in a browser. */
export function open(options = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("wind")), stage = canvas.parentElement;
  const app = createApp({ canvas, ...options, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  return app;
}

// (A page with winds of its own says `data-own` on the canvas, and calls `open` itself.)
if (typeof document !== "undefined" && document.getElementById("wind") && document.getElementById("wind").dataset.own === undefined) open();
