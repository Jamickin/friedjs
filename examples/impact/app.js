// Three blows and what time does after each: a tap stands still for a moment, a heavy one goes on slowly, a perfect one takes the breath away.
// A strip shows how fast the game's time goes; without the hit stop the same blows can be felt beside it. See addons/fried-loop.js, `impact`.
import { createGrid, createGridRenderer, scaleColor, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop, IMPACTS } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createSparks } from "../../addons/fried-fire.js";
import { createBodies, HITTERS } from "../../addons/fried-body.js";
import { drawBall, drawLand, drawSwung } from "../body/scene.js";
import { height, place, surface } from "../body/land.js";

const look = createLook("scratch"), HEAD = 4, STRIP = 5, FOOT = 6 + STRIP, WINDUP = 0.13, BACK = 2.3, HOME = 4, ORANGE = 0xf0843c, BAT = { ...HITTERS.bat, mass: 2.4, length: 1.35, sweet: 0.95 }, BARS = " ▁▂▃▄▅▆▇█";
/** Each blow: the bat's speed, what time does, by how many characters the picture jumps, how many sparks. */
export const BLOWS = {
  light: { speed: 13, time: IMPACTS.light, jolt: 0, sparks: 5, says: "stands still 0.05 s" },
  heavy: { speed: 27, time: IMPACTS.heavy, jolt: 1, sparks: 18, says: "still 0.1 s, then slow for 0.2" },
  perfect: { speed: 42, time: IMPACTS.perfect, jolt: 2, sparks: 46, says: "still 0.15 s, then slow for 0.7" },
};
const SOUNDS = {
  thud: { vol: 1, takes: 2, pitch: [0.96, 1.04], parts: [{ wave: "sine", freq: 130, to: 42, dur: 0.26 }, { wave: "noise", low: true, freq: 800, to: 150, dur: 0.12, vol: 0.5 }] },
  crack: { vol: 0.7, takes: 2, pitch: [0.95, 1.05], parts: [{ wave: "noise", freq: 1900, dur: 0.035 }, { wave: "triangle", freq: 330, to: 170, dur: 0.07, vol: 0.8 }] },
  ring: { vol: 0.5, parts: [{ wave: "triangle", freq: 1320, dur: 0.5 }, { wave: "sine", freq: 1980, dur: 0.7, vol: 0.5 }] },
};
const WIND = { vol: 0.35, ease: 0.05, parts: { air: { wave: "noise", filter: /** @type {"band"} */ ("band"), cut: 700, q: 1.5 } } };

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi({ ...look.ui, select: look.ground }), sound = createSound({ sounds: SOUNDS, volume: 0.7, ...soundOptions }), bodies = createBodies({ ground: { height, surface }, place }), sparks = createSparks({ max: 120 });
  const ball = bodies.add({ x: HOME, y: 0.5, mass: 4, radius: 0.5, bounce: 0.6, soft: 1, wobble: 3, drag: 0.25 }), eye = { x: 0, y: 0, u: 0.2 }, seen = { x: 0, y: 0 }, strip = /** @type {number[]} */ ([]), rays = { x: 0, y: 0, left: 0, kind: "light" };
  let grid = null, hud = null, aspect = 2, zoom = 1, wide = 6.5, stops = true, stepped = true, dirty = true, drawn = -1e9, fresh = false, counted = 0, wind = null, sparked = 0.2;
  /** @type {any} */ let bat = null, want = "", kind = "perfect", last = "", calm = false, jolt = 0, jolted = 0, far = 0, from = HOME, rest = 0;

  /** A blow is asked for: also while time stands still, and then it is swung at the next update. */
  function swing(what) { want = kind = what; dirty = true; }
  function home() { ball.x = HOME; ball.y = 0.5; ball.vx = ball.vy = ball.spin = ball.angle = 0; bat = null; zoom = 1; rest = 0; loop.impact(null); sparks.clear(); rays.left = 0; dirty = fresh = true; }
  function strike() {
    const blow = BLOWS[bat.kind], h = bat, out = {}; h.touched = true; last = h.kind; far = 0; from = ball.x; dirty = fresh = true;
    if (!bodies.hit(ball, BAT, { speed: blow.speed, dirX: h.dx, dirY: h.dy, faceX: h.fx, faceY: h.fy }, out)) return;
    bodies.dent(ball, -9, h.fx, h.fy);
    // All there is to it: one call where the bat meets the ball.
    const took = stops && loop.impact(blow.time); calm = stops && !took && loop.pace === 1;
    // What goes with it. The sparks go by `loop.now`, so they hang in the air as well.
    const x = ball.x - h.fx * 0.5, y = ball.y - h.fy * 0.5; sparked = eye.u; sparks.set({ aspect }).update(loop.now).emit(blow.sparks, { x: x / eye.u, y: -y / (eye.u * aspect), vx: 14, vy: -9, spread: blow.speed * 0.9, gravity: 26, life: [0.3, 0.9], colors: [0xffffff, 0xffe28a, 0xf0843c, 0x9a4a20] });
    Object.assign(rays, { x, y, left: 0.05, kind: h.kind }); if (!calm) { jolt = blow.jolt; jolted = clock(); }
    sound.play("crack", { volume: 0.4 + blow.speed / 70 }); sound.play("thud", { volume: blow.speed / 45, pitch: 1.5 - blow.speed / 60 }); if (h.kind === "perfect") sound.play("ring");
  }
  function update(dt) {
    if (want && !(bat && !bat.touched)) { if (Math.abs(ball.x - HOME) > 60) home(); bat = { kind: want, turned: -BACK, rate: BACK / WINDUP, touched: false, done: 0, dx: 0.8, dy: 0.6, fx: 0.7, fy: 0.72 }; want = ""; rest = 0; dirty = true; }
    bodies.step(); if (rays.left > 0) rays.left -= dt;
    if (bat) { bat.turned += bat.rate * dt; if (!bat.touched && bat.turned >= 0) { bat.turned = 0; strike(); } else if (bat.touched) { bat.done += dt; bat.rate -= bat.rate * 5 * dt; if (bat.done > 0.5) bat = null; } }
    if (ball.landed > 2.5) { sound.play("thud", { volume: Math.min(0.8, ball.landed * 0.05), pitch: 1.2 }); }
    far = Math.max(far, ball.x - from);
    // Lying still, or gone far enough: back to where it began.
    if (last && !bat && !want) { rest = Math.hypot(ball.vx, ball.vy) < 0.8 && ball.y < height(ball.x) + 0.6 ? rest + dt : 0; if (rest > 1 || ball.x > HOME + 110) home(); }
  }

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(24, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, high = h - down - FOOT * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * high) / 2 / (w > 800 ? 16000 : 7000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(high / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; put(canvas, (w - c * cw) / 2, down); wide = Math.max(6, Math.min(14, w / 85)); dirty = fresh = true;
  }

  // ---- the words
  const ptr = createPointer({ ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - FOOT) return swing(kind); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; } });
  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, all = Math.min(cols - 2, 96), x0 = Math.floor((cols - all) / 2); let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - FOOT, cols, FOOT, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink);
    gui.text(1, 0, last ? last.toUpperCase() : "HIT IT", theme.accent); right(0, `${far.toFixed(0)} m`, theme.ink);
    gui.text(1, 1, !stops ? "time runs on as ever" : calm ? "less motion is asked for:" : last ? BLOWS[last].says : "light, heavy or perfect", theme.ink); if (stops && calm) gui.text(1, 2, "nothing stands still", theme.ink);
    if (want) gui.text(1, 2, `pressed: ${want}`, theme.accent);
    // How fast the game's time went, a column for each thirtieth of a second of the wall clock.
    const top = rows - FOOT; gui.text(x0, top, "how fast the game's time goes", theme.dim);
    for (let c = 0; c < all; c++) { const v = strip[strip.length - all + c]; if (v === undefined) continue; for (let k = 0; k < 3; k++) hud.set(x0 + c, top + 3 - k, BARS[Math.max(0, Math.min(8, Math.round(v * 24) - k * 8))], v < 0.99 ? theme.accent : theme.faint ?? theme.dim, look.ground); if (v === 0) hud.set(x0 + c, top + 3, "_", theme.accent, look.ground); }
    const button = (id, text, k, y, on, go, label) => { const w = Math.floor((all + 1) / 3); if (gui.button(id, Math.floor((cols - 3 * w + 1) / 2) + k * w, y, text, { w: w - 1, h: 3, box: true, on, edge: theme.dim, label })) { go(); pressed = true; } };
    Object.keys(BLOWS).forEach((k, i) => button(k, k, i, rows - 6, k === kind, () => swing(k), `A ${k} blow`));
    button("stop", stops ? "stop on" : "no stop", 0, rows - 3, stops, () => { stops = !stops; calm = false; if (!stops) loop.impact(null); }, `Hit stop and slow motion ${stops ? "on" : "off"}`);
    button("steps", stepped ? "8-bit" : "smooth", 1, rows - 3, stepped, () => { stepped = !stepped; }, stepped ? "Fifteen pictures a second" : "As many pictures as the screen can");
    button("sound", sound.on ? "sound on" : "no sound", 2, rows - 3, sound.on, () => { sound.set({ on: !sound.on }); }, sound.on ? "Sound on" : "Sound off");
    gui.end(); return pressed;
  }

  // ---- the picture
  function draw(alpha) {
    bodies.at(ball, alpha, seen); const { rows, cols } = grid, tall = (z) => rows * ((wide * z) / cols) * aspect, up = seen.y - height(seen.x);
    while (zoom < 2 && up > tall(zoom) * 0.72) zoom *= 2; while (zoom > 1 && up < tall(zoom / 2) * 0.4) zoom /= 2;
    eye.u = (wide * zoom) / cols; const v = eye.u * aspect, t = clock() - jolted, jump = jolt && t < 60 + 60 * jolt ? (Math.floor(t / 40) % 2 ? jolt : -jolt) : 0;
    // (Whole characters: the picture jumps by one and nothing in it shivers.)
    eye.x = (Math.round((seen.x - wide * zoom * 0.42) / eye.u) + jump) * eye.u; eye.y = Math.round(Math.max(height(seen.x) * 0.5 - tall(zoom) * 0.24, seen.y - tall(zoom) * 0.8) / v) * v;
    drawLand(grid, eye, bodies.time, aspect);
    // While a perfect one holds its breath the world goes dark round it.
    const dim = last === "perfect" && loop.pace < 0.5 ? 0.42 : 1; if (dim < 1) for (let i = 0; i < grid.ch.length; i++) { grid.bg[i] = scaleColor(grid.bg[i], dim); grid.fg[i] = scaleColor(grid.fg[i], dim); }
    if (rays.left > 0) star(v);
    sparks.update(loop.now); for (const s of sparks.sprites()) { const x = Math.floor((s.x * sparked - eye.x) / eye.u), y = Math.floor((s.y * sparked * aspect + eye.y) / v + rows); if (x >= 0 && y >= 0 && x < cols && y < rows) { grid.ch[y * cols + x] = s.ch.codePointAt(0); grid.fg[y * cols + x] = s.color; } }
    drawBall(grid, eye, aspect, seen, ball.radius, ORANGE, true, 0.3);
    if (bat) { const h = bat, lean = Math.atan2(-h.dx, h.dy), sweet = BAT.sweet; if (!h.touched || h.x === undefined) { h.x = seen.x - h.fx * 0.5 - h.dy * sweet; h.y = seen.y - h.fy * 0.5 + h.dx * sweet; } drawSwung(grid, eye, aspect, h.x, h.y, lean + h.turned, BAT.length, "bat"); }
    picture.draw(grid);
  }
  // Lines out of the point where they met, as long as it was hard.
  function star(v) {
    const long = { light: 0.8, heavy: 1.5, perfect: 2.6 }[rays.kind], { cols, rows } = grid;
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + 0.2, l = long * (k % 2 ? 0.6 : 1); for (let d = 0.35; d < l; d += eye.u * 0.6) { const c = Math.floor((rays.x + Math.cos(a) * d - eye.x) / eye.u), r = Math.floor(rows - (rays.y + Math.sin(a) * d - eye.y) / v); if (c >= 0 && r >= 0 && c < cols && r < rows) { const i = r * cols + c; grid.ch[i] = d > l * 0.7 ? 43 : 42; grid.fg[i] = d > l * 0.6 ? 0xffc04a : 0xffffff; } } }
  }

  const loop = createLoop({
    step: bodies.stepTime, maxSteps: 10, update, ...loopOptions,
    render(alpha) {
      if (!grid) return; const t = clock(), slice = Math.floor(t / (1000 / 30));
      if (slice !== counted) { for (let k = Math.min(3, Math.max(1, slice - counted)); k > 0; k--) strip.push(loop.pace); counted = slice; if (strip.length > 400) strip.splice(0, 200); dirty = true; }
      // The wind bends down with time: a sound has a clock of its own, and `loop.pace` is what it goes by.
      const fast = Math.hypot(ball.vx, ball.vy); if (sound.awake) { if (!wind) wind = sound.voice(WIND, { volume: 0 }); wind.set({ volume: Math.min(1, fast / 30) * (0.25 + 0.75 * loop.pace), pitch: 0.35 + 0.65 * loop.pace }); }
      // 8-bit: fifteen pictures a second of the wall clock, slow motion or not, and the blow itself at once.
      if (fresh || !stepped || t - drawn >= 1000 / 15 - 1) { draw(alpha); drawn = t; fresh = false; }
      if (dirty) { dirty = false; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  home(); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, ball, sound, sparks, swing, home, detach, strip, get last() { return last; }, get bat() { return bat; }, get want() { return want; }, get grid() { return grid; }, get hud() { return hud; }, get stops() { return stops; }, get calm() { return calm; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; const k = { 1: "light", 2: "heavy", 3: "perfect" }[e.key]; if (k && !e.repeat) app.swing(k); });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready(); app.loop.start(); /** @type {any} */ (window).app = app;
}
