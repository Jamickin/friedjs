// One thing to hit, over seven kinds of ground, with a slider for each part of what it is made of. See addons/fried-body.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createBodies } from "../../addons/fried-body.js";
import { drawBall, drawBat, drawDust, drawLand } from "./scene.js";
import { height, place, surface, zoneAt } from "./land.js";

const look = createLook("scratch"), HEAD = 3, SMALL_ONES = 35, ORANGE = 0xf0843c, OTHERS = [0x4fb286, 0xe2c044, 0x5aa9d6, 0xd9645a], BAT = { mass: 14, length: 2.6, sweet: 2 }, SWING = 0.26;
const one = (v) => v.toFixed(1), share = (v) => Math.round(v * 100) + "%";
/** Every slider: its name, from, to, where it starts, how it reads. */
export const SLIDERS = [
  { id: "weight", from: 1, to: 60, at: 12, say: (v) => Math.round(v) + " kg" }, { id: "size", from: 0.4, to: 2, at: 1, say: (v) => one(v * 2) + " m" },
  { id: "bounce", from: 0, to: 1, at: 0.6, say: share }, { id: "grip", from: 0, to: 1.5, at: 0.5, say: share },
  { id: "stick", from: 0, to: 8, at: 0, say: (v) => one(v) + " m/s" }, { id: "squish", from: 0, to: 1, at: 0.7, say: share },
  { id: "lift", from: 0, to: 2, at: 0, say: (v) => one(v) }, { id: "backspin", from: -1, to: 1, at: 0.2, say: (v) => (Math.abs(v) < 0.05 ? "none" : v < 0 ? "top " + share(-v) : share(v)) },
];

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), bodies = createBodies({ ground: { height, surface }, place }), set = Object.fromEntries(SLIDERS.map((s) => [s.id, s.at]));
  let grid = null, hud = null, foot = 15, across = 2, aspect = 2, zoom = 1, wide = 16, best = 0, swing = -1, dirty = true, said = 0;
  const eye = { x: 0, y: 0, u: 0.2 }, seen = { x: 0, y: 0 }, /** @type {any[]} */ spots = [], dust = Array.from({ length: 40 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, left: 0, color: 0 })), cost = { ms: 0, sum: 0, steps: 0 };
  /** @type {any[]} */ let mine = [], crowd = [];
  let nextDust = 0;

  // What the sliders say, for a piece with so much of it. This is all an upgrade is.
  function make(b, part, color) {
    b.mass = set.weight * part; b.radius = set.size * Math.sqrt(part); b.bounce = set.bounce; b.grip = set.grip; b.stick = set.stick; b.drag = 0.25;
    b.soft = set.squish > 0 ? 1 : 0; b.wobble = 1.2 + 9 * (1 - set.squish) ** 2; b.lift = set.lift; b.curl = 0.8;
    let s = spots.find((o) => o.b === b); if (!s) spots.push((s = { b, part, color })); s.part = part;
  }
  const remake = () => { for (const s of spots) make(s.b, s.part, s.color); };
  function start() { for (const b of bodies.list.slice()) bodies.remove(b); spots.length = 0; crowd = []; const b = bodies.add({ x: 4, y: set.size }); mine = [b]; make(b, 1, ORANGE); swing = -1; zoom = 1; eye.x = -2; eye.y = -3; dirty = true; }
  function hit() { if (swing < 0) swing = 0; dirty = true; }
  function strike() {
    const b = mine[0], up = b.y - b.radius > height(b.x) + 0.3 ? 0.9 : 0.75, tilt = set.backspin * 0.7;
    bodies.hit(b, BAT, { speed: 30, at: BAT.sweet, dirX: 1, dirY: up, faceX: 1 - tilt * 0.3, faceY: up + tilt }); puff(b.x - b.radius, b.y, 8, 0xffffff, 4);
  }
  function part() {
    if (mine.length >= 4) { while (mine.length > 1) { const b = mine.pop(); bodies.join(mine[0], b); drop(b); } make(mine[0], 1, ORANGE); }
    else for (const b of mine.slice()) { const s = spots.find((o) => o.b === b), c = bodies.split(b, { apart: 5, dirX: 0.6, dirY: 1 }); mine.push(c); make(b, s.part / 2, s.color); make(c, s.part / 2, ORANGE); }
    dirty = true;
  }
  const drop = (b) => { const i = spots.findIndex((o) => o.b === b); if (i >= 0) spots.splice(i, 1); };
  function many() {
    if (crowd.length) { for (const b of crowd) { bodies.remove(b); drop(b); } crowd = []; }
    else for (let i = 0; i < SMALL_ONES; i++) { const b = bodies.add({ x: mine[0].x - 8 + (i * 7) % 17, y: Math.max(height(mine[0].x), 0) + 6 + i * 0.5, vx: ((i * 5) % 7) - 3 }); crowd.push(b); make(b, 0.12 + ((i * 3) % 5) * 0.03, OTHERS[i % 4]); }
    Object.assign(cost, { ms: 0, sum: 0, steps: 0 }); dirty = true;
  }
  function puff(x, y, n, color, fast) { for (let i = 0; i < n; i++) { const p = dust[nextDust++ % dust.length], a = (i / n) * 3.1 + 0.05; p.x = x; p.y = y; p.vx = Math.cos(a) * fast; p.vy = Math.sin(a) * fast * 0.8; p.left = 0.5; p.color = color; } }

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    across = cols >= 128 ? 8 : cols >= 66 ? 4 : 2; foot = 3 * (8 / across) + 3; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    // The picture: finer, about nine thousand characters on a phone and more on a big screen.
    const down = HEAD * uw * 2, high = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * high) / 2 / (w > 800 ? 22000 : 9000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(high / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; put(canvas, (w - c * cw) / 2, down); wide = Math.max(14, Math.min(38, w / 25)); dirty = true;
  }

  // ---- the sliders: three rows each, and a finger takes hold of one anywhere on it
  const boxOf = (k) => { const w = Math.floor(Math.min(hud.cols, 176) / across), x0 = Math.floor((hud.cols - w * across) / 2); return { x: x0 + (k % across) * w, y: hud.rows - foot + 3 * Math.floor(k / across), w: w - 1 }; };
  function sliderAt(x, y) { for (let k = 0; k < SLIDERS.length; k++) { const b = boxOf(k); if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + 3) return k; } return -1; }
  function slide(k, x) { const b = boxOf(k), s = SLIDERS[k], t = Math.max(0, Math.min(1, (x - b.x - 1.5) / (b.w - 4))); set[s.id] = s.from + (s.to - s.from) * t; remake(); dirty = true; }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), dragPx: (button, press) => (press.data >= 0 ? 1 : 12),
    onDown(p, press) { press.data = sliderAt(p.x, p.y); if (press.data >= 0) slide(press.data, p.x); },
    onDrag(p, press) { if (press.data >= 0) slide(press.data, p.x); },
    onTap(p, press) { if (press.data >= 0) return; const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return hit(); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, b = mine[0]; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink), n = bodies.list.length;
    gui.text(1, 0, zoneAt(b.x).name, theme.accent); right(0, `${Math.max(0, b.x - 4).toFixed(0)} m, best ${best.toFixed(0)}`, theme.ink);
    gui.text(1, 1, `${one(Math.sqrt(b.vx * b.vx + b.vy * b.vy))} m/s`, theme.ink); right(1, `${one(Math.max(0, b.y - b.radius - height(b.x)))} m up`, theme.ink);
    gui.text(1, 2, `${n} ${n === 1 ? "body" : "bodies"}: ${cost.ms ? cost.ms.toFixed(4) : "..."} ms a step`, theme.dim);
    SLIDERS.forEach((s, k) => {
      const at = boxOf(k), v = (set[s.id] - s.from) / (s.to - s.from), told = s.say(set[s.id]), w = at.w - 2, on = Math.round(v * (w - 1));
      gui.text(at.x + 1, at.y, s.id, theme.dim); gui.text(at.x + at.w - 1 - told.length, at.y, told, theme.ink);
      const field = gui.region(s.id, at.x + 1, at.y + 1, w, 1, { label: `${s.id}, ${told}`, role: "slider", now: Math.round(v * 100), most: 100, taps: false });
      for (let i = 0; i < w; i++) hud.set(at.x + 1 + i, at.y + 1, i === on ? "█" : i < on ? "=" : "-", i === on ? theme.accent : i < on ? theme.ink : theme.dim, look.ground);
      if (field.wheel || field.turns) { const t = Math.max(0, Math.min(1, v - Math.sign(field.wheel) * 0.05)); set[s.id] = s.from + (s.to - s.from) * t; remake(); pressed = true; }
    });
    const all = Math.min(cols - 1, 100), x0 = Math.floor((cols - all) / 2), y = rows - 3, small = 8, big = all - 3 * small;
    const button = (id, name, label, x, w, lit, go) => {
      w--; const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, lit ? theme.accent : theme.ink);
      if (at.clicked) { go(); pressed = true; }
    };
    button("hit", "HIT IT", "Hit it", x0, big, true, hit);
    button("part", mine.length >= 4 ? "join" : "split", mine.length >= 4 ? "Join the pieces" : "Split it in two", x0 + big, small, false, part);
    button("many", crowd.length ? "-35" : "+35", crowd.length ? "Take the others away" : "Drop 35 more", x0 + big + small, small, false, many);
    button("start", "start", "Back to the start", x0 + big + 2 * small, small, false, start);
    gui.end(); return pressed;
  }

  function watch(alpha) {
    const b = mine[0]; bodies.at(b, alpha, seen); const rows = grid.rows, cols = grid.cols, up = seen.y - height(seen.x), high = (zoomTo) => rows * ((wide * zoomTo) / cols) * aspect;
    // Farther away in whole steps, so that it and the ground are both in the picture.
    while (zoom < 4 && up > high(zoom) * 0.72) zoom *= 2; while (zoom > 1 && up < high(zoom / 2) * 0.45) zoom /= 2;
    eye.u = (wide * zoom) / cols; const tall = high(zoom), under = tall * 0.24;
    // (whole characters: the picture jumps by one, and nothing in it shivers)
    const wantX = seen.x - wide * zoom * 0.36, wantY = Math.max(height(seen.x) * 0.5 - under, seen.y - tall * 0.8), v = eye.u * aspect;
    eye.x = Math.round(wantX / eye.u) * eye.u; eye.y = Math.round(wantY / v) * v;
  }
  function draw(alpha) {
    watch(alpha); drawLand(grid, eye, bodies.time, aspect); const at = { x: 0, y: 0 };
    for (let i = spots.length - 1; i >= 0; i--) { const s = spots[i]; bodies.at(s.b, alpha, at); drawBall(grid, eye, aspect, at, s.b.radius, s.color, mine.includes(s.b)); }
    if (swing >= 0) { const b = mine[0], t = swing / SWING, long = 2.2 + b.radius; drawBat(grid, eye, aspect, seen.x - b.radius * 0.4 - 1.6, seen.y + 1.2, -2.7 + t * 3.2, long); }
    drawDust(grid, eye, aspect, dust); picture.draw(grid);
  }

  function update(dt) {
    if (swing >= 0) { const was = swing; swing += dt; if (was < SWING * 0.55 && swing >= SWING * 0.55) strike(); if (swing > SWING) swing = -1; }
    const from = clock(); bodies.step(); cost.sum += clock() - from; if (++cost.steps >= 240) { cost.ms = cost.sum / cost.steps; cost.sum = cost.steps = 0; }
    for (const b of mine) { if (b.landed > 3) puff(b.x, height(b.x) + 0.1, Math.min(12, Math.round(b.landed)), zoneAt(b.x).ink[0], Math.min(6, b.landed * 0.3)); if (b.x - 4 > best) best = b.x - 4; }
    for (const p of dust) if (p.left > 0) { p.left -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  }
  const loop = createLoop({
    step: bodies.stepTime, maxSteps: 10, update, ...loopOptions,
    render(alpha) { if (!grid) return; const t = clock(); if (dirty || t - said > 200) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); } draw(alpha); },
  });
  start(); fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, set, hit, start, detach, get mine() { return mine; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; }, get zoom() { return zoom; }, get best() { return best; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; if (e.key === " " && !e.repeat && e.target === document.body) { e.preventDefault(); app.hit(); } });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
