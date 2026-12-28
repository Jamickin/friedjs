// One switch, two pictures: a farmyard painted in colour, whose colours can be taken away, and a road drawn in characters alone,
// which gets some. See addons/fried-backing.js.
import { createGrid, createGridRenderer, mixColor, SMALL, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook } from "../../addons/fried-look.js";
import { createScene, look } from "../far-road/scene.js";
import { headingAt } from "../far-road/road.js";
import { createYard } from "./yard.js";

const HEAD = 3, HORIZON = 0xb87860, TOP = 0x2c2850, BLACK = look.ground, PAPER = createLook("colour").ground, STAR = [..."..'*"].map((c) => c.codePointAt(0));
const middle = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0), hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {}, sceneOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  // The setting of each: the yard's art has its colours, the road's hasn't. Without them a day stands on paper, a dusk on black.
  const settings = { yard: createBacking({ own: true, flat: PAPER }), road: createBacking({ own: false, flat: BLACK }) };
  const gui = createGridUi(look.ui), yard = createYard(), road = createScene({ ...sceneOptions, backing: settings.road });
  let which = "yard", grid = null, hud = null, foot = 6, asleep = still, dirty = true, aspect = 2, left = 1, time = 0, drawn = "", skip = 0, said = 0;
  const costs = { yard: { true: [], false: [] }, road: { true: [], false: [] } };
  road.speed = 14;

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(14, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 72 ? 3 : 6; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    // The picture: about nine thousand characters, and one more all round, out of sight (fried-mesh rules a line where a picture ends).
    const down = HEAD * uw * 2, high = (rows - HEAD - foot) * uw * 2, cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * high) / 2 / 9000)) * dpr)) / dpr, c = Math.ceil(w / cw) + 2, r = Math.max(6, Math.ceil(high / (cw * 2))) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; road.fine.fit(cw * dpr);
    put(canvas, (w - c * cw) / 2, down - cw * 2); canvas.style.clipPath = `inset(${cw * 2}px 0 ${Math.max(0, (r - 1) * cw * 2 - high)}px)`;
    fresh();
  }
  function fresh() { dirty = true; drawn = ""; skip = 4; }

  const backing = () => settings[which];
  function turn() { backing().on = !backing().on; asleep = still && asleep; fresh(); }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => words.cellAt(x, y),
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return turn(); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, b = backing(), mine = b.on === b.own, cost = costs[which];
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    gui.text(1, 0, which === "yard" ? "A farmyard, painted in colour" : "A road, drawn in characters", theme.ink);
    gui.text(1, 1, mine ? "This is how it was made." : b.on ? "fried laid the colours in." : "fried took the colours out.", mine ? theme.dim : theme.accent);
    const told = [true, false].map((on) => `${on ? "on" : "off"} ${cost[on].length < 5 ? "..." : middle(cost[on]).toFixed(1)}`);
    gui.text(1, 2, `ms a picture: ${told.join(", ")}`, theme.dim);
    let pressed = false;
    const button = (id, name, label, x, y, w, lit, go) => {
      const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot || id === "colours" ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, ink);
      if (at.clicked) { go(); pressed = true; }
    };
    const wide = foot === 3, y = rows - foot, all = Math.min(cols - 1, 100), x0 = Math.floor((cols - all) / 2), big = wide ? all - 42 : all, small = Math.floor((wide ? 42 : all + 1) / 3), at = (k) => (wide ? x0 + big + 1 : x0) + k * small, low = wide ? y : y + 3;
    button("colours", `BACKGROUND COLOURS: ${b.on ? "ON" : "OFF"}`, "Background colours, on or off", x0, y, big, b.on, turn);
    button("yard", "yard", "The farmyard", at(0), low, small - 1, which === "yard", () => { which = "yard"; fresh(); });
    button("road", "road", "The road", at(1), low, small - 1, which === "road", () => { which = "road"; fresh(); });
    // (Without its colours the yard can stand on black or on paper.)
    if (which === "yard" && !b.on) button("flat", b.flat === BLACK ? "on black" : "on paper", "What the characters stand on", at(2), low, small - 1, false, () => { b.set({ flat: b.flat === BLACK ? PAPER : BLACK }); fresh(); });
    gui.end(); return pressed;
  }

  // The road's sky: a dusk in bands where there are colours, stars either way.
  function sky() {
    const { depth } = road.mesh, { cols, rows } = grid, on = settings.road.on, low = Math.floor(rows * 0.26), shift = Math.round(headingAt(road.s) * cols * 0.9);
    for (let y = 0; y < rows; y++) for (let x = 0, i = y * cols; x < cols; x++, i++) {
      if (depth[i] !== Infinity || grid.ch[i] === SMALL) continue;
      const band = Math.min(1, Math.floor(y / low * 6) / 6), h = hash(x + shift, y);
      if (on) grid.bg[i] = mixColor(TOP, HORIZON, band);
      if (h < 0.02 * (1 - band)) { grid.ch[i] = STAR[Math.floor(h * 200) % 4]; grid.fg[i] = 0xf0e8d0; }
    }
  }
  function draw() {
    const b = backing();
    // (Characters by themselves need more ink: bold, where a colour behind them would have carried the thing.)
    picture.setFont(picture.font, which === "yard" && !b.on ? 700 : 400);
    if (which === "yard") { yard.draw(grid, Math.floor(time * 8)); b.apply(grid, { as: "scene", keep: yard.keep }); picture.draw(grid); return; }
    road.sky = b.on ? HORIZON : BLACK; road.draw(grid, { aspect }); sky(); b.apply(grid); picture.draw(grid, { small: road.fine });
  }

  const loop = createLoop({
    step: 1 / 10, maxSteps: 1, ...loopOptions,
    render(alpha, dt) {
      if (!grid || !(dirty || !asleep)) return;
      if (left) { left = road.far.ready(6); if (!left) skip = 4; }
      if (!asleep) { time += Math.min(dt, 0.1); if (which === "road") road.drive(Math.min(dt, 0.1)); }
      const t = clock();
      if (dirty || t - said > 500) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); }
      const key = which === "yard" ? `${Math.floor(time * 8)}` : "";
      if (key && key === drawn) return;
      drawn = key;
      const from = clock(), on = backing().on; draw(); const a = costs[which][on];
      if (skip > 0) skip--; else { a.push(clock() - from); if (a.length > 120) a.shift(); }
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, settings, detach, get which() { return which; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
