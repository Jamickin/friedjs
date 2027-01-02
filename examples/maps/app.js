// A yard drawn in characters, and the pictures laid on it: each kind on its own switch, the sun on a slider, a lamp that walks round, and
// one's own pictures from the device. Drag the yard to walk round it. See addons/fried-maps.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { loadMaps } from "../../addons/fried-maps.js";
import { createYard, KINDS } from "./scene.js";

const HEAD = 2, SMOOTH = 33, WIDTHS = [12, 10, 9, 8, 7, 6, 5, 4, 3], NAMES = { color: "COLOUR", normal: "NORMAL", rough: "ROUGH", light: "LIGHT" };
const clockOf = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`, middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** `size()` says how big the page is (tests give their own); `choose()` opens the device's own picker for pictures. */
export function createApp({ canvas, over, size, choose = null, load = loadMaps, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const yard = createYard(), { set, look } = yard, gui = createGridUi(look.ui);
  let grid = null, hud = null, plan = null, width = 4, dirty = true, bars = [], held = null, from = null, cost = [], note = "", mine = null, showing = false;

  // Where the buttons and bars go: all in one row, or a row of switches, one of the rest, and the bars beside or under each other.
  function lay(cols) {
    const one = cols >= 150, two = !one && cols >= 76, at = one ? 69 : 1, w = one ? cols - at - 1 : cols - 2, n = one || two ? 3 : 1, each = Math.floor(w / n);
    return { foot: one ? 3 : two ? 9 : 15, rest: one ? { x: 36, y: 0 } : { x: 1, y: 3 }, bar: (k) => ({ x: at + (n === 3 ? k * each : 0), y: one ? 0 : two ? 6 : 6 + k * 3, w: n === 3 ? each - 1 : w }) };
  }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    plan = lay(cols); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - plan.foot) * uw * 2), cw = Math.max(1, Math.round(width * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`;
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

  /** Pictures of one's own: Files, as a picker or a drop gives them. */
  async function own(files) {
    note = "Reading them..."; dirty = true;
    try { const maps = await load(files, { size: 2 }), found = KINDS.filter((k) => maps[k]); mine = maps; yard.own(maps); for (const k of found) set[k] = true; note = `On the wall and the ball: ${found.map((k) => NAMES[k].toLowerCase()).join(", ")}`; } catch (e) { note = String(e.message).replace(/^loadMaps: /, ""); }
    cost = []; dirty = true;
  }

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot, any = KINDS.some((k) => set[k]); let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held && !from ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const on = KINDS.filter((k) => set[k]).length, said = on === 4 ? "All four maps" : on ? KINDS.filter((k) => set[k]).map((k) => NAMES[k].toLowerCase()).join(", ") : "No maps: shapes alone";
    gui.text(1, 0, said[0].toUpperCase() + said.slice(1), t.ink);
    if (cost.length > 2) { const s = `${middle(cost).toFixed(1)} ms`; gui.text(cols - s.length - 1, 0, s, t.dim); }
    const long = `${grid.n.toLocaleString("en-US")} characters. Drag to look round.`, line = note || (long.length > cols - 2 ? "Drag to look round." : long); gui.text(1, 1, line.length > cols - 2 ? line.slice(0, cols - 5) + "..." : line, note ? t.accent : t.dim);
    const button = (id, x, by, w, name, label, lit, go) => { if (gui.button(id, x, y + by, name, { w, h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); cost = []; pressed = true; } };
    let left = 1; KINDS.forEach((k) => { const w = NAMES[k].length + 2; button(k, left, 0, w, NAMES[k], `${NAMES[k].toLowerCase()} map, on or off`, set[k], () => { set[k] = !set[k]; }); left += w + (cols >= 36 ? 1 : 0); });
    const { x, y: ry } = plan.rest;
    button("all", x, ry, 10, any ? "NONE" : "ALL", any ? "All maps off" : "All maps on", false, () => { for (const k of KINDS) set[k] = !any; });
    button("lamp", x + 10, ry, 8, "LAMP", "A lamp that walks round, on or off", set.lamp, () => { set.lamp = !set.lamp; });
    button("own", x + 18, ry, 14, mine ? "BACK" : "YOUR OWN", mine ? "The yard's own pictures again" : "Choose pictures from this device", !!mine, () => { if (mine) { mine = null; note = ""; yard.own(null); } else if (choose) choose(); });
    bars = [];
    const bar = (id, k, name, value, now, change) => {
      const b = plan.bar(k); b.y += y; bars.push({ id, ...b, set: change }); gui.region(id, b.x, b.y, b.w, 3, { label: name, role: "slider", now: Math.round(now * 100), most: 100 });
      const inner = b.w - 2, at = Math.round(now * (inner - 1)); gui.text(b.x, b.y, name, t.dim); gui.text(b.x + b.w - value.length, b.y, value, t.ink);
      hud.put(b.x, b.y + 1, "[" + "=".repeat(at) + "O" + "-".repeat(inner - 1 - at) + "]", held && held.id === id ? t.accent : t.ink);
    };
    bar("hour", 0, "Sun", clockOf(set.hour), set.hour / 24, (v) => { set.hour = Math.min(23.75, Math.round(v * 96) / 4); });
    bar("width", 1, "Characters", `${width} x ${width * 2}`, WIDTHS.indexOf(width) / (WIDTHS.length - 1), (v) => { const w = WIDTHS[Math.round(v * (WIDTHS.length - 1))]; if (w !== width) { width = w; fit(); } });
    // (From five shades to 32, and past that as smooth as a character can show.)
    const n = set.steps || SMOOTH; bar("steps", 2, "Light", set.steps ? `${set.steps} shades` : "smooth", (n - 5) / (SMOOTH - 5), (v) => { const s = Math.round(5 + v * (SMOOTH - 5)); set.steps = s >= SMOOTH ? 0 : s; });
    gui.end(); return pressed;
  }

  let wrote = 0;
  const loop = createLoop({
    step: 1 / 20, maxSteps: 1, ...loopOptions,
    update(dt) { if (set.lamp) { set.time += dt; showing = false; } },
    render() {
      if (!grid || (!dirty && showing)) return;
      const now = clock(); if (dirty || now - wrote > 400) { wrote = now; if (widgets()) widgets(); words.draw(hud); }
      dirty = false; showing = true; const at = clock(); yard.draw(grid); cost.push(clock() - at); if (cost.length > 40) cost.shift(); picture.draw(grid);
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, yard, own, detach, get grid() { return grid; }, get hud() { return hud; }, get plan() { return plan; }, get bars() { return bars; }, get note() { return note; }, get width() { return width; }, set width(w) { width = w; fit(); } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), files = /** @type {HTMLInputElement} */ (document.getElementById("files")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), choose: () => files.click() });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  files.addEventListener("change", () => { if (files.files.length) app.own([...files.files]); files.value = ""; });
  // (Dropped anywhere on the page. They are read here and go nowhere.)
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) app.own([...e.dataTransfer.files]); });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
