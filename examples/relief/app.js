// One robin twice, seen from the side: as it was painted, and with fried-relief's light on it. One sun for both, to be moved by hand.
import { createGrid, createGridRenderer, TRANSPARENT, litColor } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createRelief } from "../../addons/fried-relief.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook } from "../../addons/fried-look.js";
import { paintRobin, paintMeadow, paintLegs, lay } from "./scene.js";

const HEAD = 2, MOST = 1.5, TURNS = 16, look = createLook();
const clockOf = (h) => { const m = Math.floor(h * 60 + 1e-6) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const isDay = (h) => h > 5.4 && h < 19.6, middle = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), backing = createBacking({ own: true, flat: look.ground, least: 58 }), set = { hour: 9, strength: 1, steps: 3, tumbles: !still, fire: false };
  let grid = null, hud = null, foot = 9, r = 0, ground = 0, spots = [0, 0], orb = null, turns = [], turn = 0, time = 0, seen = 0, dirty = true, bars = [], held = null, cost = [];

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(18, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 100 ? 3 : 12; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = Math.max(60, (rows - HEAD - foot) * uw * 2), cw = Math.max(1, Math.round(Math.max(3, Math.min(9, w / 84, tall / 60)) * dpr)) / dpr, c = Math.ceil(w / cw), l = Math.ceil(tall / (cw * 2));
    picture.resize(c, l, c * cw, l * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, l * cw * 2 - tall)}px)`;
    if (!grid || grid.cols !== c || grid.rows !== l) grid = createGrid(c, l);
    const shown = Math.floor(tall / (cw * 2)); ground = shown - Math.max(3, Math.round(shown * 0.14)); r = Math.max(5, Math.min(c * 0.17, shown * 0.37)); spots = [Math.round(c * 0.26), Math.round(c * 0.74)];
    // The robin in each of its turns, flat and round: worked out once. (A little sheet for each, as big as it is.)
    const bw = Math.ceil(r * 3) + 3 | 1, bh = Math.ceil(r * 1.5) + 3 | 1;
    turns = Array.from({ length: TURNS }, (_, k) => { const g = paintRobin(createGrid(bw, bh), r, -k / TURNS * Math.PI * 2); return { flat: createRelief(g), round: createRelief(g) }; });
    dirty = true; cost = [];
  }
  // Where the sun or the moon stands: over the middle of the picture, in the way its light comes from.
  function orbAt(dir) { const { cols } = grid; return { x: cols / 2 - dir[0] / Math.hypot(dir[0], dir[1]) * cols * 0.42, y: ground * 0.8 + dir[1] / Math.hypot(dir[0], dir[1]) * ground * 0.72 }; }
  // The hour at which the sun stands nearest to where the finger is.
  function hourAt(x) { let best = set.hour, d = Infinity; for (let h = 5.5; h <= 19.5; h += 0.05) { const e = Math.abs(orbAt(sceneLight(h, { front: true }).sun.dir).x - x); if (e < d) { d = e; best = h; } } return Math.round(best * 20) / 20; }

  const across = (p) => (p.x + 0.5) / hud.cols * grid.cols, inSky = (p) => p.y >= HEAD && p.y < hud.rows - foot;
  const slide = (p) => { if (!held) return; if (held === "sky") set.hour = hourAt(across(p)); else held.set(Math.max(0, Math.min(1, (p.x - held.x - 1) / Math.max(1, held.w - 3)))); dirty = true; };
  const ptr = createPointer({
    ...pointerOptions, dragPx: 2, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { held = inSky(p) ? "sky" : bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; slide(p); },
    onMove: slide, onUp() { held = null; dirty = true; },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (inSky(p) || bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, t = gui.theme;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const say = (x, y, s, c) => gui.text(Math.max(0, Math.round(x - s.length / 2)), y, s, c);
    say(cols * 0.26, 0, "FLAT", t.dim); say(cols * 0.74, 0, "ROUND", t.accent); say(cols / 2, 1, cols > 60 ? "Drag the sun. The same picture twice." : "Drag the sun.", t.dim);
    if (cost.length > 5) { const s = `${middle(cost).toFixed(2)} ms`; gui.text(cols - s.length - 1, 1, s, t.dim); }
    let pressed = false;
    const wide = foot === 3, y = rows - foot, w = wide ? 13 : Math.floor((cols - 1) / 2);
    const button = (id, k, name, label, lit, go) => { const x = (wide ? 1 + k * w : Math.floor((cols - w * 2 + 1) / 2) + (k & 1) * w); if (gui.button(id, x, y + (wide ? 0 : (k >> 1) * 3), name, { w: w - 1, h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); cost = []; pressed = true; } };
    button("steps", 0, set.steps ? "STEPS" : "SMOOTH", "Light in steps, or smooth", set.steps > 0, () => { set.steps = set.steps ? 0 : 3; });
    button("tumble", 1, set.tumbles ? "TUMBLING" : "STANDING", "The robin tumbles, or stands", set.tumbles, () => { set.tumbles = !set.tumbles; if (!set.tumbles) turn = 0; });
    button("fire", 2, set.fire ? "FIRE ON" : "FIRE OFF", "A fire on the ground, on or off", set.fire, () => { set.fire = !set.fire; });
    button("colour", 3, backing.on ? "COLOURS" : "INK ONLY", "Background colours, on or off", backing.on, () => { backing.on = !backing.on; });
    bars = [];
    const bar = (id, x, by, bw, name, saying, value, change) => {
      bars.push({ id, x, y: by, w: bw, set: change }); gui.region(id, x, by, bw, 3, { label: name, role: "slider", now: Math.round(value * 100), most: 100 });
      const inner = bw - 2, k = Math.round(value * (inner - 1)); gui.text(x, by, name, t.dim); gui.text(x + bw - saying.length, by, saying, t.ink);
      hud.put(x, by + 1, "[" + "=".repeat(k) + "O" + "-".repeat(inner - 1 - k) + "]", held && held.id === id ? t.accent : t.ink);
    };
    const free = cols - w * 4 - 4, half = Math.floor(free / 2);
    bar("hour", wide ? w * 4 + 2 : 1, wide ? y : y + 6, wide ? half - 2 : cols - 2, "Hour", clockOf(set.hour), set.hour / 24, (v) => { set.hour = Math.min(23.99, Math.round(v * 24 * 6) / 6); });
    bar("strength", wide ? w * 4 + 2 + half : 1, wide ? y : y + 9, wide ? half - 1 : cols - 2, "Roundness", set.strength.toFixed(2), set.strength / MOST, (v) => { set.strength = Math.round(v * MOST * 20) / 20; });
    gui.end(); return pressed;
  }

  function draw() {
    const light = sceneLight(set.hour, { front: true }), { sun, ambient } = light, facing = Math.max(0, -sun.dir[2]) * sun.power, level = ambient.map((v, k) => v + sun.col[k] * facing), fireAt = { x: Math.round(grid.cols / 2), y: ground - 1 };
    paintMeadow(grid, ground, { sky: isDay(set.hour) ? level.map((v) => Math.min(1.1, v * v * 1.05)) : level.map((v) => v * 0.5), level, bare: !backing.on });
    orb = orbAt(sun.dir); orb.x = Math.round(orb.x); orb.y = Math.round(orb.y); const day = isDay(set.hour), size = Math.max(3, Math.round(r * 0.3)) + 0.3;
    for (let y = Math.floor(orb.y - size); y <= orb.y + size; y++) for (let x = Math.floor(orb.x - size); x <= orb.x + size; x++) if (x >= 0 && y >= 0 && x < grid.cols && y < ground && (x - orb.x) ** 2 + ((y - orb.y) * 2) ** 2 < size * size) grid.set(x, y, " ", 0, day ? 0xfff0b0 : 0xd8dce0);
    const lamps = set.fire ? [{ x: 0, y: 0, h: 3, radius: r * 2.6, color: 0xff9040, power: [1.1, 1.25, 1, 1.2][Math.floor(time * 6) & 3] }] : null, now = turns[turn], g = now.round, base = Math.round(ground - r / 2 - (set.tumbles ? r * 0.22 : 2.5)), from = clock();
    [now.flat, now.round].forEach((q, k) => {
      const x = spots[k] - (g.cols >> 1), y = base - (g.rows >> 1); if (!set.tumbles) paintLegs(grid, spots[k], base + Math.floor(r / 2) - 1, ground, level);
      lay(grid, k ? q.light({ ...light, steps: set.steps, strength: set.strength, lamps: lamps && [{ ...lamps[0], x: fireAt.x - x, y: fireAt.y - y }] }) : q.light({ ...light, strength: 0, steps: 0, wrap: 0 }), q.own, x, y);
    });
    cost.push(clock() - from); if (cost.length > 60) cost.shift();
    if (set.fire) for (let y = -3; y <= 1; y++) for (let x = -3; x <= 3; x++) { const heat = 1 - Math.abs(x) / (3.6 + y * 0.6) - (y < -1 ? ((Math.floor(time * 6) + x) & 1) * 0.4 : 0) + (y + 3) * 0.05; if (y === 1) grid.set(fireAt.x + x, fireAt.y + y, "=", 0x3a2414, 0x6a4424); else if (heat > 0.25) grid.set(fireAt.x + x, fireAt.y + y, heat > 0.7 ? "^" : "'", 0xfff0b0, heat > 0.7 ? 0xffc040 : 0xf07020); }
    backing.apply(grid);
    picture.draw(grid);
  }

  const loop = createLoop({
    step: 1 / 12, maxSteps: 1, ...loopOptions,
    render() {
      if (!grid) return;
      const ticked = loop.time !== seen; seen = loop.time;
      if (ticked && !still) { time += 1 / 12; const t = Math.floor(time * 6); if (set.tumbles && t !== draw.at) { draw.at = t; turn = (turn + 1) % TURNS; dirty = true; } else if (set.fire) dirty = true; }
      if (!dirty) return;
      dirty = false; if (widgets()) widgets(); words.draw(hud); draw();
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, backing, detach, get shown() { return grid; }, get hud() { return hud; }, get foot() { return foot; }, get bars() { return bars; }, get orb() { return orb; }, get turn() { return turn; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
