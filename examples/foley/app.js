// Blows by plain numbers, to listen to: a light, a heavy and a perfect hit with all their layers, and each layer alone.
// And what comes after a hit: a splash, a roll over ground after ground, a combo that climbs, and all of it under water. And what blows up, near and far.
// Everything on the screen is one fried-grid. The sliders say what the bat (or whatever splashes and rolls) weighs and how fast it comes.
import { BOOMS, createFoley, FOLEY, GROUNDS } from "../../addons/fried-foley.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound, soundWind } from "../../addons/fried-sound.js";

export const look = createLook("scratch");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** `felt`: how a loop that knows `impact` holds still for it. */
export const HITS = {
  light: { weight: 0.1, speed: 0.55, felt: { still: 0.05 }, says: "light: a snap and a small slap, hardly any hush" },
  heavy: { weight: 1, speed: 0.85, felt: { still: 0.1, slow: 0.35, back: 0.2, steps: 3 }, says: "heavy: quiet first, then deep and long" },
  perfect: { weight: 0.75, speed: 1, perfect: true, felt: { still: 0.15, slow: 0.2, hold: 0.25, back: 0.45, steps: 4 }, says: "perfect: more quiet, more depth, and the bat rings" },
};
const LAYERS = {
  swing: "the swing alone: loudest as it passes",
  hush: "the hush alone: the wind holds its breath",
  thud: "the thud alone: deeper and longer by weight",
  slap: "the wet slap alone",
  ring: "the ring of a perfect hit alone",
};
/** What comes after the hit. */
const MORE = ["splash", "roll", "combo", "lost"];
/** How far off it blows up, in metres, one press after another. */
export const FARS = [0, 40, 150, 500];
const RANKS = 6, MARKS = { grass: "\"", sand: ".", snow: ":", earth: "-", wood: "=", tiles: "#", stone: "o", gravel: "%", metal: "=", ice: "_" };
/** How slow the slow motion is. */
const SLOW = 0.3;

/** The page on a canvas: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ ...soundOptions, sounds: { ...FOLEY, ...BOOMS } });
  const foley = createFoley(sound), wind = soundWind(sound, { volume: 0.8, gusts: 0.1 }), values = { weight: 0.5, speed: 0.8 };
  let grid = null, held = null, dirty = true, says = "press a hit: all of it at once", windy = false, slow = false, last = "", perfect = false;
  const roller = foley.roll(), places = Object.keys(GROUNDS);
  let ground = -1, rank = -1, rolls = 0, fell = 9, under = false, blown = 9, off = -1;           // which ground it rolled on last, how high the combo is, seconds left to roll, seconds since it fell in, seconds since it blew up and how far off
  let t = 9, lands = 0, whole = false, felt = null;                        // seconds of the game's time since the swing began, when it hits, and whether it does
  sound.ready();

  function begin(name, hits) { last = name; whole = hits; felt = null; const o = { weight: values.weight, speed: values.speed }; lands = foley.lead(o) + 0.12; t = 0; dirty = true; return { ...o, wait: lands }; }
  function press(name) {
    const hit = HITS[name];
    if (hit) { rolls = 0; values.weight = hit.weight; values.speed = hit.speed; perfect = !!hit.perfect; says = hit.says; const o = begin(name, true), stops = !!(/** @type {any} */ (loop).impact); felt = hit.felt; foley.swing(o); foley.hit({ ...o, wet: 1, perfect, still: stops ? hit.felt.still : 0 }); return; }
    if (name === "wind") { windy = !windy; dirty = true; return; }
    if (name === "slow") { slow = !slow; loop.speed = slow ? SLOW : 1; dirty = true; return; }
    if (name === "under") { under = !under; sound.set({ dull: under ? 0.8 : 0 }); says = under ? "under water: the top is off all of it" : "above water again"; dirty = true; return; }
    if (name === "boom") {
      off = (off + 1) % FARS.length; last = name; whole = false; t = 9; rolls = 0; fell = 9; blown = 0; dirty = true; foley.boom({ size: values.weight, far: FARS[off], wet: under ? 1 : 0 });
      says = under ? `boom: under water, ${FARS[off]} m off. No crack, but its bubble falls shut` : off ? `boom: ${FARS[off]} m off, so later and duller. Press again for further` : "boom: right here. Press again for further off"; return;
    }
    const o2 = { size: values.weight, weight: values.weight, speed: values.speed };
    if (MORE.includes(name)) {
      last = name; dirty = true; whole = false; t = 9; blown = 9; if (name !== "roll") rolls = 0;
      if (name === "splash") { fell = 0; foley.splash(o2); says = "splash: as big as the weight says, and drops after it"; }
      if (name === "roll") { ground = (ground + 1) % places.length; rolls = 3; says = `roll: over ${places[ground]}. Press again for the next ground`; }
      if (name === "combo") { rank = Math.min(RANKS - 1, rank + 1); foley.combo({ step: rank }); says = `combo: x${2 ** rank}${rank === RANKS - 1 ? ", the top: an octave up" : ". Press again to climb"}`; }
      if (name === "lost") { foley.combo({ step: Math.max(0, rank), lost: true }); says = rank > 0 ? `lost: down from x${2 ** rank}` : "lost: climb with combo first, then it falls further"; rank = -1; }
      return;
    }
    says = LAYERS[name]; rolls = 0;
    if (name === "hush") { windy = true; last = name; foley.hush({ wait: 0.4, long: 0.25 }); dirty = true; return; }
    const o = begin(name, name !== "swing");
    if (name === "swing") foley.swing(o); else foley[name]({ ...o, wet: 1 });
  }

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

  // (On a wide screen the sliders stand side by side, and the buttons in two rows and not four.)
  const wide = () => grid.cols >= 70, foot = () => (wide() ? 9 : 18);
  const sliders = () => { const y = grid.rows - foot(), half = grid.cols >> 1; return [{ id: "weight", x: 1, y, w: wide() ? half - 2 : grid.cols - 2 }, { id: "speed", x: wide() ? half + 1 : 1, y: wide() ? y : y + 3, w: wide() ? half - 2 : grid.cols - 2 }]; };
  const slid = (p) => sliders().find((s) => p.y >= s.y && p.y < s.y + 3 && p.x >= s.x - 1 && p.x <= s.x + s.w) ?? null;
  const slide = (s, p) => { values[s.id] = clamp((p.x - s.x - 1) / Math.max(1, s.w - 3), 0, 1); perfect = false; dirty = true; };
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = slid(p); if (held) slide(held, p); },
    onMove(p) { if (held) slide(held, p); },
    onUp() { held = null; },
    onTap(p) { if (slid(p)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  /** The bat, what it hits, and what becomes of that. */
  function picture(top, floor) {
    const { cols } = grid, theme = gui.theme, mid = floor - Math.max(3, Math.round((floor - top) * 0.3)), x0 = Math.floor(cols * 0.38), reach = clamp(Math.floor((floor - top) * 0.75), 3, 9), fat = values.weight;
    const wet = last === "splash" && fell < 3, mark = rolls > 0 ? MARKS[places[ground]] : "";
    if (under) for (let y = top + 1; y < floor; y += 3) for (let x = (y * 5) % 11; x < cols; x += 11) grid.put(x, y, "~", theme.faint);
    for (let x = 0; x < cols; x++) grid.put(x, floor, wet ? "~" : mark || (x % 9 ? "-" : "+"), theme.faint);
    if (rolls > 0) { const at = Math.round(((3 - rolls) / 3) * (cols - 6)) + 2; for (const [k, c] of ["(o)", "(-)", "(|)", "(-)"][Math.floor((3 - rolls) * 12 * (0.2 + values.speed)) % 4].split("").entries()) grid.put(at + k, floor - 1, c, theme.ink); return; }
    if (wet) {
      const at = cols >> 1, far = 3 + Math.round(values.weight * 8), up = 2 + values.weight * 6;
      if (fell < 0.12) grid.put(at - 1, floor - 1, "(o)", theme.ink);
      for (let k = -far; k <= far; k += 2) { const s = fell / (0.7 + 0.4 * values.weight), h = Math.round(up * (1 - Math.abs(k) / (far + 2)) * 4 * s * (1 - s)); if (s < 1 && h > 0 && floor - h >= top) grid.put(at + Math.round(k * (0.5 + s)), floor - h, k % 4 ? "'" : "o", theme.accent); }
      return;
    }
    if (last === "boom" && blown < 3) {
      // (Seen at once, heard later; the further off the smaller. Its edge in few steps, and the middle goes out first.)
      const at = cols >> 1, wide = (3 + values.weight * 9) / (1 + FARS[Math.max(0, off)] / 120), r = wide * Math.min(1, 0.35 + blown * 3), age = blown / (0.6 + 0.5 * values.weight), y0 = under ? (top + floor) >> 1 : floor - 1;
      if (age < 1) for (let dy = -Math.ceil(r / 2); dy <= (under ? Math.ceil(r / 2) : 0); dy++) for (let dx = -Math.ceil(r); dx <= r; dx++) { const d = Math.hypot(dx, dy * 2) / r; if (d <= 1 && d >= age * 1.1 - 0.15 && y0 + dy >= top && y0 + dy < floor) grid.put(at + dx, y0 + dy, age < 0.12 ? "@" : d > 0.75 ? (dx + dy) % 2 ? "*" : "'" : age < 0.4 ? "%" : "+", age < 0.12 ? theme.ink : d > 0.6 || age > 0.5 ? theme.dim : theme.accent); }
      return;
    }
    const gone = whole && t < 5 ? t - lands : -1, far = Math.max(0, gone) * (20 + 60 * values.speed), x = Math.round(x0 + far), y = Math.round(mid - Math.max(0, gone) * 14 * values.speed);
    if (x < cols + 2 && y >= top) for (const [k, c] of [...(gone > 0 && gone < 0.12 ? ")|(" : "(o)")].entries()) grid.put(x - 1 + k, y, c, theme.ink);
    // (Behind its back, through the place where it hits at the moment it hits, and on.)
    const a = t > 5 ? -2.2 : clamp(-2.2 + 2.2 * (t / lands) ** 3, -2.2, 1.3), px = x0 - reach - 2, ink = perfect && whole && gone > 0 && gone < 0.3 ? theme.accent : theme.dim;
    for (let r = 1; r <= reach; r++) { const bx = Math.round(px + r * Math.cos(a)), by = Math.round(mid + r * 0.55 * Math.sin(a)); if (by < floor && by >= top) { grid.put(bx, by, r > reach * 0.45 ? (fat > 0.6 ? "@" : fat > 0.3 ? "O" : "o") : "=", ink); if (fat > 0.6 && r > reach * 0.45 && by + 1 < floor) grid.put(bx, by + 1, "@", ink); } }
    if (whole && gone > 0 && gone < 0.15) for (const [dx, dy, c] of [[-3, -2, "\\"], [0, -2, "|"], [3, -2, "/"], [-4, 0, "-"], [4, 0, "-"], [-3, 2, "/"], [3, 2, "\\"]]) if (mid + dy < floor && mid + dy >= top) grid.put(x0 + dx, mid + dy, c, theme.accent);
  }

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme;
    grid.fill(0, 0, cols, rows, " ", 0, look.ground);
    picture(4, rows - foot() - 2);
    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const noise = gui.region("sound", cols - 7, 0, 7, 3, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 6, 0, "sound", noise.hot ? theme.accent : theme.ink); gui.text(cols - 6, 1, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (noise.clicked) { sound.set({ on: !sound.on }); dirty = true; }
    wrapText(says, cols - 9).slice(0, 3).forEach((l, k) => gui.text(1, k, l, theme.ink));
    for (const s of sliders()) { gui.text(s.x, s.y, `${s.id} ${Math.round(values[s.id] * 100)}%`, theme.ink); gui.slider(s.id, s.x, s.y + 1, s.w, values[s.id], { label: s.id, fg: theme.accent }); }
    const hits = Object.keys(HITS).map((id) => ({ id, on: last === id, go: () => press(id) })), alone = Object.keys(LAYERS).map((id) => ({ id, on: last === id, go: () => press(id) }));
    const flips = [["boom", last === "boom"], ["wind", windy], ["slow", slow], ["under", under]].map(([id, on]) => ({ id, on, go: () => press(id) }));
    const more = MORE.map((id) => ({ id, on: last === id && id !== "lost", go: () => press(id) }));
    const lines = wide() ? [[...hits, ...flips], [...alone, ...more]] : [hits, alone, more, flips];
    let pressed = false;
    lines.forEach((line, r) => {
      const room = cols - 1, names = line.reduce((n, b) => n + b.id.length, 0), pad = clamp(Math.floor((room - names - line.length) / line.length), 2, 6);       // (a name, its frame, what is left over, and a gap)
      let x = Math.floor((cols - names - line.length * (pad + 1) + 1) / 2); const y = rows - 3 * (lines.length - r);
      for (const b of line) {
        const w = b.id.length + pad, spot = gui.region(b.id, x, y, w, 3, { label: b.id + (b.on ? ", chosen" : "") }), ink = b.on ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.on ? "=" : "-").repeat(w - 2) + "+";
        grid.put(x, y, edge, ink); grid.put(x, y + 2, edge, ink); grid.put(x, y + 1, "|", ink); grid.put(x + w - 1, y + 1, "|", ink);
        gui.text(x + (pad >> 1), y + 1, b.id, ink);
        if (spot.clicked) { b.go(); pressed = true; }
        x += w + 1;
      }
    });
    gui.end();
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 3, ...loopOptions,
    update(dt) {
      if (held && !ptr.presses.size) held = null;            // (a finger the browser took away)
      if (t < 3) {
        t += dt; dirty = true;
        if (felt && t >= lands) { /** @type {any} */ (loop).impact?.(felt); felt = null; }
        if (t >= 3) t = 9;
      }
      if (rolls > 0) { rolls = Math.max(0, rolls - dt); dirty = true; }
      if (fell < 3) { fell += dt; dirty = true; }
      if (blown < 3) { blown += dt; dirty = true; }
      roller.update({ speed: rolls > 0 ? values.speed : 0, weight: values.weight, ground: places[Math.max(0, ground)] }, dt);
      wind.update({ speed: windy ? 0.75 : 0 }, dt);
    },
    render() {
      foley.time = /** @type {any} */ (loop).pace ?? loop.speed;
      if (!grid || !dirty) return;
      dirty = false;
      if (widgets()) widgets();
      renderer.draw(grid);
    },
  });
  fit();
  widgets();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, sound, foley, detach, press, values, get windy() { return windy; }, get slow() { return slow; }, get under() { return under; }, get rank() { return rank; }, get ground() { return places[ground]; }, get far() { return FARS[off]; }, roller, get last() { return last; }, get grid() { return grid; } };
}

/** Puts the page on its canvas in a browser. */
export function open(options = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("foley")), stage = canvas.parentElement;
  const app = createApp({ canvas, ...options, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  return app;
}

if (typeof document !== "undefined" && document.getElementById("foley")) open();
