// A street corner in the rain, drawn in characters: a wet road, puddles, shop windows, cars and a basin of water show what is round them, at any
// hour. Drag it to look round, or let the camera walk. On a wide screen it can be drawn by the graphics card too, and both ways timed. See
// addons/fried-reflections.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createCardRenderer } from "../../addons/fried-card.js";
import { createWait } from "../graphics-card/wait.js";
import { CARD_SKY } from "../maps/scene.js";
import { createStreet, createYard } from "./scene.js";

const HEAD = 2, WIDTHS = [12, 10, 9, 8, 7, 6, 5, 4, 3];
const clockOf = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`, middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** `size()` says how big the page is (tests give their own). */
export function createApp({ canvas, cardCanvas = null, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, makeCard = createCardRenderer, makeCanvas = () => document.createElement("canvas"), clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  // (Two places, one set of switches: the second is made when it is first gone to.)
  const places = [createStreet()], { set, look } = places[0], gui = createGridUi(look.ui);
  let court = places[0], grid = null, hud = null, plan = null, width = 4, dirty = true, bars = [], held = null, from = null, cost = [], note = "", showing = false, card = null, onCard = false, job = null, wait = null;
  if (cardCanvas) { try { card = makeCard({ canvas: cardCanvas, sky: CARD_SKY, fill: 1.12, changed: () => { dirty = true; }, ...rendererOptions }); } catch { /* a browser without it draws today's way */ } cardCanvas.style.visibility = "hidden"; }

  // Where the buttons and bars go: all in one row, or the buttons in one and the bars beside each other in the next, or everything under each other.
  function lay(cols) {
    const one = cols >= 150, two = !one && cols >= 76, at = one ? (card ? 62 : 40) : 1, w = one ? cols - at - 1 : cols - 2, n = one || two ? 4 : 1, each = Math.floor(w / n);
    return { foot: one ? 3 : two ? 6 : 15, both: card && (one || two), bar: (k) => ({ x: at + (n === 4 ? k * each : 0), y: one ? 0 : two ? 3 : 3 + k * 3, w: n === 4 ? each - 1 : w }) };
  }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(24, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    plan = lay(cols); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - plan.foot) * uw * 2), cw = Math.max(1, Math.round(width * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`;
    if (card) { card.resize(c, r, c * cw, r * cw * 2, dpr); put(cardCanvas, (w - c * cw) / 2, down); cardCanvas.style.clipPath = canvas.style.clipPath; if (!plan.both) onCard = false; }
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    dirty = true; cost = [];
  }

  const slide = (p) => { if (held) { held.set(Math.max(0, Math.min(1, (p.x - held.x - 1) / Math.max(1, held.w - 3)))); dirty = true; } else if (from) { set.turn = Math.max(-0.75, Math.min(0.75, from.turn - (p.x - from.x) / hud.cols * 1.6)); dirty = true; } };
  const ptr = createPointer({
    ...pointerOptions, dragPx: 2, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { held = bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; from = !held && p.y >= HEAD && p.y < hud.rows - plan.foot ? { x: p.x, turn: set.turn } : null; slide(p); },
    onMove: slide, onUp() { held = from = null; },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (y < hud.rows - plan.foot || bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  // Either way, without reflections and with them: the middle one of many pictures, and none counts until it is really drawn.
  function* measure() {
    const were = set.reflections, back = onCard, found = [], { turn } = set; wait ||= createWait(makeCanvas);
    for (const way of [false, true]) for (const on of [false, true]) {
      onCard = way; set.reflections = on; const took = [];
      for (let k = 0; k < 28; k++) { set.turn = turn + (k - 14) * 0.004; const t = clock(); paint(); if (way) card.finish(); else wait(canvas); if (k > 3) took.push(clock() - t); if (k % 4 === 3) yield; if (way && card.lost) return; }
      found.push(middle(took).toFixed(1));
    }
    onCard = back; set.turn = turn; set.reflections = were;
    note = `${width}x${width * 2} without / with reflections: today ${found[0]} / ${found[1]} ms, card ${found[2]} / ${found[3]} ms`;
  }
  function paint() {
    if (onCard && !card.lost) { try { if (here().onCard(card, grid.cols, grid.rows)) return; } catch (e) { note = "The card can't draw this: " + String(e.message).slice(0, 80); } onCard = false; card = null; plan = lay(hud.cols); dirty = true; }
    here().draw(grid); picture.draw(grid);
  }

  const swap = () => { places[1] ||= createYard(); court = court === places[0] ? places[1] : places[0]; };
  // (The other place has switches of its own: they are set as these are.)
  const here = () => (court === places[0] ? court : (Object.assign(court.set, set), court));

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held && !from ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    gui.text(1, 0, !set.reflections ? "No reflections" : set.rain ? "Reflections, in the rain" : "Reflections, dry", t.ink);
    if (cost.length > 2) { const s = `${middle(cost).toFixed(1)} ms`; gui.text(cols - s.length - 1, 0, s, t.dim); }
    const long = `${grid.n.toLocaleString("en-US")} characters. Drag to look round.`, line = note || (long.length > cols - 2 ? "Drag to look round." : long); gui.text(1, 1, line.length > cols - 2 ? line.slice(0, cols - 5) + "..." : line, note ? t.accent : t.dim);
    const button = (id, x, by, w, name, label, lit, go) => { if (gui.button(id, x, y + by, name, { w, h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); cost = []; pressed = true; } };
    let left = 1; for (const [k, name, label] of [["reflections", "REFLECT", "Reflections, on or off"], ["lamp", "LAMPS", "The lamps, on or off"], ["shadows", "SHADE", "Shadows, on or off"], ["go", "GO", "Walk down the street, or stand still"], ["yard", "YARD", "The courtyard, or the street"]]) { button(k, left, 0, name.length + 2, name, label, k === "yard" ? court !== places[0] : set[k], () => { if (k === "yard") swap(); else set[k] = !set[k]; note = ""; }); left += name.length + 2 + (cols >= 40 ? 1 : 0); }
    if (plan.both) {
      button("card", 39, 0, 8, "CARD", "Drawn by the graphics card, or today's way", onCard, () => { onCard = !onCard; note = ""; });
      button("time", 47, 0, 13, "TIME BOTH", "Time both ways on this screen", !!job, () => { note = "Timing both ways..."; job = measure(); });
    }
    bars = [];
    const bar = (id, k, name, value, now, change) => {
      const b = plan.bar(k); b.y += y; bars.push({ id, ...b, set: change }); gui.region(id, b.x, b.y, b.w, 3, { label: name, role: "slider", now: Math.round(now * 100), most: 100 });
      const inner = b.w - 2, at = Math.round(now * (inner - 1)); gui.text(b.x, b.y, name, t.dim); gui.text(b.x + b.w - value.length, b.y, value, t.ink);
      hud.put(b.x, b.y + 1, "[" + "=".repeat(at) + "O" + "-".repeat(inner - 1 - at) + "]", held && held.id === id ? t.accent : t.ink);
    };
    bar("hour", 0, "Hour", clockOf(set.hour), set.hour / 24, (v) => { set.hour = Math.min(23.75, Math.round(v * 96) / 4); });
    bar("rain", 1, "Rain", set.rain ? `${Math.round(set.rain * 100)}%` : "none", set.rain, (v) => { set.rain = Math.round(v * 20) / 20; });
    bar("soft", 2, "Smooth", set.soft ? `${Math.round(set.soft * 100)}%` : "8-bit", set.soft, (v) => { set.soft = Math.round(v * 20) / 20; });
    bar("width", 3, "Characters", `${width} x ${width * 2}`, WIDTHS.indexOf(width) / (WIDTHS.length - 1), (v) => { const w = WIDTHS[Math.round(v * (WIDTHS.length - 1))]; if (w !== width) { width = w; fit(); } });
    gui.end(); return pressed;
  }

  let wrote = 0;
  const loop = createLoop({
    step: 1 / 20, maxSteps: 1, ...loopOptions,
    update(dt) { if (!job) { set.time += dt; showing = false; } },
    render() {
      if (!grid || (!dirty && showing)) return;
      const now = clock(); if (dirty || now - wrote > 400) { wrote = now; if (widgets()) widgets(); words.draw(hud); }
      dirty = false; showing = true; const at = clock(); if (job) { if (job.next().done) { job = null; cost = []; } dirty = true; return; }
      if (onCard) { paint(); cost.push(clock() - at); } else { here().draw(grid); cost.push(clock() - at); picture.draw(grid); } if (cost.length > 40) cost.shift();
      canvas.style.visibility = onCard ? "hidden" : "visible"; if (cardCanvas) cardCanvas.style.visibility = onCard ? "visible" : "hidden";
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, get court() { return court; }, detach, get grid() { return grid; }, get hud() { return hud; }, get plan() { return plan; }, get bars() { return bars; }, get note() { return note; }, get width() { return width; }, get card() { return card; }, get onCard() { return onCard; }, get timing() { return !!job; }, set width(w) { width = w; fit(); } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: /** @type {HTMLCanvasElement} */ (document.getElementById("card")), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
