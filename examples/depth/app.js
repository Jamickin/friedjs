// One village, painted flat, and the depth fried-light gives it from nothing but how high things stand: a switch between the
// two, the hour of the day, and how strong it is. See paint() in addons/fried-light.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLighting } from "../../addons/fried-light.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook } from "../../addons/fried-look.js";
import { WIDE, TALL, LAMPS, PEOPLE, paintVillage, paintPerson, lightWindows, onTheWay } from "./village.js";

const HEAD = 2, MOST = 1.5, DAY = 90, look = createLook();                       // (a day goes by in a minute and a half)
const partOf = (h) => (h < 5 || h >= 20 ? "night" : h < 7 ? "first light" : h < 11 ? "morning" : h < 14 ? "midday" : h < 17 ? "afternoon" : "dusk");
const clockOf = (h) => { const m = Math.floor(h * 60 + 1e-6) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const middle = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), backing = createBacking({ own: true, flat: look.ground, least: 58 }), set = { depth: true, hour: 8.5, strength: 1, runs: !still };
  // The village painted once, flat; that with its people; and what is shown.
  let base = null, scene = null, shown = null, stood = null, deep = null, level = null, hud = null, foot = 9, at = { x: 0, y: 0 }, time = 0, dirty = true, lastWords = 0, bars = [], held = null, cost = [], seen = 0;

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(18, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 90 ? 3 : 9; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    // The village: characters as big as will let all of it show, and never under 4 CSS pixels wide.
    const down = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - foot) * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.min(w / (WIDE - 4), tall / 2 / (TALL - 6))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`;
    if (!base || base.cols !== c || base.rows !== r) {
      base = createGrid(c, r); scene = createGrid(c, r); shown = createGrid(c, r); deep = createLighting(c, r, { aspect: 2 }); level = createLighting(c, r, { aspect: 2 });
      at = { x: Math.floor((WIDE - c) / 2), y: Math.floor((TALL - r) / 2) }; paintVillage(base, deep, at);
      stood = [deep.height.slice(), deep.foot.slice(), deep.deep.slice(), deep.upright.slice()];
    }
    dirty = true; cost = [];
  }

  // A bar is three rows high, so a thumb finds it; a press that began on it goes on moving it wherever the finger strays.
  const slide = (p) => { if (!held) return; const t = Math.max(0, Math.min(1, (p.x - held.x - 1) / Math.max(1, held.w - 3))); held.set(t); dirty = true; };
  const ptr = createPointer({
    ...pointerOptions, dragPx: 2, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { held = bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; slide(p); },
    onMove: slide, onUp() { held = null; },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) { set.depth = !set.depth; dirty = true; cost = []; return; } if (bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, t = gui.theme;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    gui.text(1, 0, `${clockOf(set.hour)}, ${partOf(set.hour)}`, t.ink);
    if (cost.length > 5) { const s = `${middle(cost).toFixed(1)} ms`; gui.text(cols - s.length - 1, 0, s, t.dim); }
    gui.text(1, 1, set.depth ? "The same colours, lit." : "The same hour, flat.", set.depth ? t.accent : t.dim);
    let pressed = false;
    const wide = foot === 3, y = rows - foot, third = wide ? 13 : Math.floor((cols - 1) / 3);
    const button = (id, k, name, label, lit, go) => { const x = (wide ? 1 : Math.floor((cols - third * 3 + 1) / 2)) + k * third; if (gui.button(id, x, y, name, { w: third - 1, h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); cost = []; pressed = true; } };
    button("depth", 0, set.depth ? "DEPTH" : "FLAT", "Depth, on or off", set.depth, () => { set.depth = !set.depth; });
    button("colour", 1, backing.on ? "COLOURS" : "INK ONLY", "Background colours, on or off", backing.on, () => { backing.on = !backing.on; });
    button("clock", 2, set.runs ? "CLOCK" : "STILL", "The clock runs, or stands still", set.runs, () => { set.runs = !set.runs; });
    bars = [];
    const bar = (id, x, by, w, name, said, value, change) => {
      bars.push({ id, x, y: by, w, set: change }); gui.region(id, x, by, w, 3, { label: name, role: "slider", now: Math.round(value * 100), most: 100 });
      const inner = w - 2, k = Math.round(value * (inner - 1)); gui.text(x, by, name, t.dim); gui.text(x + w - said.length, by, said, t.ink);
      hud.put(x, by + 1, "[" + "=".repeat(k) + "O" + "-".repeat(inner - 1 - k) + "]", held && held.id === id ? t.accent : t.ink);
    };
    const free = cols - third * 3 - 4, half = Math.floor(free / 2);
    bar("hour", wide ? third * 3 + 2 : 1, wide ? y : y + 3, wide ? half - 2 : cols - 2, "Hour", clockOf(set.hour), set.hour / 24, (v) => { set.hour = Math.min(23.99, Math.round(v * 24 * 6) / 6); set.runs = false; });
    bar("strength", wide ? third * 3 + 2 + half : 1, wide ? y : y + 6, wide ? half - 1 : cols - 2, "Strength", set.strength.toFixed(2), set.strength / MOST, (v) => { set.strength = Math.round(v * MOST * 20) / 20; set.depth = set.strength > 0; });
    gui.end(); return pressed;
  }

  function draw() {
    const L = set.depth ? deep : level, night = set.hour < 5.4 || set.hour > 18.6;
    scene.copyFrom(base); // (Everything stands where it stood; the people have moved on.)
    [deep.height, deep.foot, deep.deep, deep.upright].forEach((a, k) => a.set(stood[k]));
    PEOPLE.map((p) => ({ ...p, d: p.from + time * p.pace })).map((p) => [onTheWay(p.d), p]).sort((a, b) => a[0].y - b[0].y).forEach(([spot, p]) => paintPerson(scene, deep, spot, p.coat, Math.floor(p.d * 2) & 1, at));
    L.paint(scene, { hour: set.hour, strength: set.depth ? set.strength : 0, lamps: LAMPS.map((l) => ({ ...l, x: l.x - at.x, y: l.y - at.y })), to: shown });
    if (night) lightWindows(shown, at);
    backing.apply(shown, { at });
    picture.draw(shown);
  }

  const loop = createLoop({
    step: 1 / 10, maxSteps: 1, ...loopOptions,
    render() {
      if (!base) return;
      const ticked = loop.time !== seen; seen = loop.time;
      if (ticked) { if (!still) time += 0.1; if (set.runs && !held) set.hour = (set.hour + 2.4 / DAY) % 24; }
      if (!dirty && !(ticked && (set.runs || !still))) return;
      const now = clock();
      if (dirty || now - lastWords > 250) { lastWords = now; dirty = false; if (widgets()) widgets(); words.draw(hud); }
      const from = clock(); draw(); cost.push(clock() - from); if (cost.length > 60) cost.shift();
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, backing, detach, get shown() { return shown; }, get hud() { return hud; }, get foot() { return foot; }, get bars() { return bars; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
