// One map drawn in many ways, to play with: fried-atlas with its six looks, fried-minimap in the corner, fried-atlas-tilt.
// Somebody walks about the town. Tap the map and they go there; pull it, pinch it, and change how it is drawn.
import { createAtlas, createMapView, mapSource, SORTS, SORT_NAMES } from "../../addons/fried-atlas.js";
import { MAP_LOOKS, streets } from "../../addons/fried-atlas-looks.js";
import { drawTilted } from "../../addons/fried-atlas-tilt.js";
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createMinimap } from "../../addons/fried-minimap.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { COST, createWays, TOWN, WORDS } from "./town.js";

const look = createLook("scratch"), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The ways to draw it, as the page offers them. */
export const WAYS = [["streets", "Town plan", () => MAP_LOOKS.streets()], ["night", "Plan, night", () => streets({ night: true })], ["ink", "Old map", () => MAP_LOOKS.ink()], ["relief", "Heights", () => MAP_LOOKS.relief()], ["plain", "fried's own", () => MAP_LOOKS.plain()], ["radar", "Radar", () => MAP_LOOKS.radar()], ["blocks", "Blocks", () => MAP_LOOKS.blocks()]].map(([id, name, make]) => ({ id, name, look: make() }));
const ROUND = [[166, 330], [222, 296], [392, 250], [300, 200], [158, 210], [92, 320], [118, 560], [212, 400], [322, 540]];

/** canvases: { map, mini, ui }, one over the other, and `land`, what the map's lies in. size(): how big the page is. Tests give their own. */
export function createApp({ canvases, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {} }) {
  const source = mapSource(TOWN, { as: WORDS }), atlas = createAtlas(source, { look: WAYS[0].look }), paint = { map: createGridRenderer({ canvas: canvases.map, pixels: true, ...rendererOptions }), mini: createGridRenderer({ canvas: canvases.mini, pixels: true, alpha: true, ...rendererOptions }), ui: createGridRenderer({ canvas: canvases.ui, pixels: true, alpha: true, ...rendererOptions }) };
  const set = { way: 0, mini: 5, tilt: false, follow: false, names: true, colours: true, ahead: false, round: true, smooth: false }, gui = createGridUi(look.ui);
  const me = { x: 166, y: 348, turn: 90 }, sheep = { x: 420, y: 330, turn: 0 };
  let grid = null, small = null, words = null, view = null, mini = null, table = null, dirty = true, open = false, trail = [], leg = 0, next = 0, told = false, cw = 1, ch = 1, w = 0, h = 0, ratio = 1, bar = 7, held = null, high = 0;

  // ---- who walks
  const flat = createAtlas(source, { look: { ground: 0, ink: 0, cell(c) { c.ch = 32 + c.sort; } } }), probe = createGrid(1, 1), near = createMapView({ cols: 1, rows: 1, unit: 4, least: 4, most: 4 });
  const sortAt = (x, y) => { near.look(x, y); flat.draw(probe, near); return SORT_NAMES[probe.ch[0] - 32]; }, way = createWays((x, y) => COST[sortAt(x, y)] ?? 3);
  function go(x, y) { trail = way(me.x, me.y, x, y); leg = 1; dirty = true; return trail.length > 1; }
  function walk(dt, time) {
    let left = 26 * dt; while (left > 0 && leg < trail.length) { const [x, y] = trail[leg], dx = x - me.x, dy = y - me.y, d = Math.hypot(dx, dy); if (d > 0.01) me.turn = Math.atan2(dy, dx) * 180 / Math.PI; if (d <= left) { me.x = x; me.y = y; left -= d; leg++; } else { me.x += dx / d * left; me.y += dy / d * left; left = 0; } }
    if (leg >= trail.length) { next ||= time + 2; if (time > next) { next = 0; const k = (Math.floor(time) * 7) % ROUND.length; go(...ROUND[k]); } } else next = 0;
    sheep.x = 420 + Math.cos(time / 5) * 26; sheep.y = 328 + Math.sin(time / 5) * 14;
  }

  // ---- how big everything is
  function fit() {
    ({ w, h, dpr: ratio } = size()); if (!(w > 0 && h > 0)) return;
    const s = w < 700 ? 5 : 6; cw = Math.max(1, Math.round(s * ratio)) / ratio; ch = cw * 2;
    const uw = Math.max(1, Math.round(8 * ratio)) / ratio, cols = Math.floor(w / uw + 1e-6), rows = Math.floor(h / (uw * 2) + 1e-6);
    words = createGrid(cols, rows); paint.ui.resize(cols, rows, cols * uw, rows * uw * 2, ratio); place(canvases.ui, (w - cols * uw) / 2, h - rows * uw * 2); bar = rows < 30 ? 4 : 7; high = h - bar * uw * 2; if (canvases.land) canvases.land.style.height = high + "px"; lay();
  }
  function place(canvas, x, y) { canvas.style.left = Math.round(x * ratio) / ratio + "px"; canvas.style.top = Math.round(y * ratio) / ratio + "px"; }
  function lay() {
    if (!(w > 0)) return; const more = set.smooth && !set.tilt ? 1 : 0, cols = Math.ceil(w / cw) + more, rows = Math.ceil(high / ch) + more;
    if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows); paint.map.resize(cols, rows, cols * cw, rows * ch, ratio);
    if (!view) view = createMapView({ box: atlas.box, cols, rows, least: 0.8, smooth: 0 }); view.smooth = more; view.size(cols, rows); view.zoom(1); if (!fit.done) { fit.done = true; view.zoomTo(w < 700 ? 3 : 2); view.look(190, 330); }
    const u = Math.max(1, Math.round((w < 340 ? 3.5 : 4) * ratio)) / ratio, mc = w < 340 ? 31 : 33, mr = 17; small = createGrid(mc, mr); paint.mini.resize(mc, mr, mc * u, mr * u * 2, ratio); place(canvases.mini, w - mc * u - 6, 6);
    mini = createMinimap(source, { look: WAYS[set.mini].look, cols: mc, rows: mr, unit: mini?.unit ?? 4, round: set.round, up: set.ahead ? "ahead" : "north", outside: TRANSPARENT, backing: back(WAYS[set.mini].look) }); dirty = true;
  }
  /** Background colours as the switch has them: on is each look as it is meant. */
  function back(l) { return set.colours ? (l.back || undefined) : false; }

  // ---- fingers
  const mapAt = (p) => [(p.px - parseFloat(canvases.map.style.left || "0")) / cw, p.py / ch];
  const onUi = (p) => gui.over(Math.floor(p.x), Math.floor(p.y)) || p.py >= high || open;
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => { const q = paint.ui.cellAt(x, y), b = canvases.ui.getBoundingClientRect?.() ?? { left: 0, top: 0 }, left = parseFloat(canvases.ui.style.left || "0"), top = parseFloat(canvases.ui.style.top || "0"); return { x: q.x, y: q.y, px: x - b.left + left, py: y - b.top + top }; },
    onDown(p) { held = onUi(p) ? null : { x: p.px, y: p.py }; },
    onDrag(p) { if (!held) return; const dx = (p.px - held.x) / cw, dy = (p.py - held.y) / ch / (set.tilt ? 0.77 : 1); if (view.smooth || Math.abs(dx) >= 1 || Math.abs(dy) >= 1) { const a = view.smooth ? dx : Math.trunc(dx), b = view.smooth ? dy : Math.trunc(dy); view.pan(a, b); held.x += a * cw; held.y += b * ch * (set.tilt ? 0.77 : 1); set.follow = false; dirty = true; } },
    onUp() { held = null; },
    onTap(p) { told = true; dirty = true; if (onUi(p)) { const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); return; } const b = canvases.mini.style, mx = (p.px - parseFloat(b.left)) / (paint.mini.cell.w), my = (p.py - parseFloat(b.top)) / (paint.mini.cell.h), s = mini.hit(mx, my); if (s) return void go(...s); const [cx, cy] = mapAt(p), q = set.tilt ? table?.at(cx, cy) : view.at(cx / 1, cy); if (q && inside(q)) go(...q); },
    onPinch(p, by) { const [cx, cy] = mapAt(p); view.zoom(by, cx, cy); held = null; dirty = true; },
    onWheel(p, dy) { if (onUi(p)) return; const [cx, cy] = mapAt(p); view.zoom(dy < 0 ? Math.SQRT2 : Math.SQRT1_2, cx, cy); dirty = true; },
  });
  const inside = ([x, y]) => x >= 0 && y >= 0 && x <= TOWN.size[2] && y <= TOWN.size[3];

  // ---- the buttons, and the sheet with the switches
  const SWITCHES = [["tilt", "Lay it on a table"], ["follow", "Follow the walker"], ["names", "Names"], ["colours", "Background colours"], ["round", "Round minimap"], ["ahead", "Minimap turns with them"], ["smooth", "Smooth, not 8-bit"]];
  function button(id, x, y, wide, label, on = false) { const r = gui.region(id, x, y, wide, 3, { label }), t = gui.theme, fg = on ? t.accent : r.hot ? t.ink : t.dim; gui.box(x, y, wide, 3, { fg, bg: t.ground }); const s = label.slice(0, wide - 2); gui.text(x + Math.floor((wide - s.length) / 2), y + 1, s, on ? t.accent : t.ink); return r.clicked; }
  function sheet(cols, rows) {
    const two = cols >= 60, wide = Math.min(cols, two ? 76 : 44), lines = Math.ceil((SWITCHES.length + 1) / (two ? 2 : 1)), tall = lines * 3 + 3, x = Math.floor((cols - wide) / 2), y = Math.max(0, rows - tall), m = gui.modal("sheet", x, y, wide, tall), t = gui.theme;
    gui.box(x, y, wide, tall, { fg: t.dim, bg: t.ground, title: "How it is drawn" }); let hit = false;
    SWITCHES.forEach(([id, name], k) => { const each = two ? Math.floor((wide - 2) / 2) : wide - 2, a = x + 1 + (two ? k % 2 : 0) * each, b = y + 1 + (two ? k >> 1 : k) * 3, r = gui.region("set-" + id, a, b, each, 3, { label: name + (set[id] ? ", on" : ", off") }); gui.text(a + 1, b + 1, name, r.hot ? t.accent : t.ink); gui.text(a + each - 5, b + 1, set[id] ? " on" : "off", set[id] ? t.accent : t.dim); if (r.clicked) { set[id] = !set[id]; if (id !== "names" && id !== "follow") lay(); if (id === "follow" && set.follow) view.look(me.x, me.y); hit = true; } });
    const k = SWITCHES.length, each = two ? Math.floor((wide - 2) / 2) : wide - 2, a = x + 1 + (two ? k % 2 : 0) * each, b = y + 1 + (two ? k >> 1 : k) * 3, r = gui.region("set-mini", a, b, each, 3, { label: "Minimap drawn as " + WAYS[set.mini].name }), name = WAYS[set.mini].name; gui.text(a + 1, b + 1, "Minimap in", r.hot ? t.accent : t.ink); gui.text(a + each - 2 - name.length, b + 1, name, t.accent); if (r.clicked) { set.mini = (set.mini + 1) % WAYS.length; lay(); hit = true; }
    const c = gui.region("close", x + wide - 5, y, 5, 2, { label: "Close" }); gui.text(x + wide - 4, y, "[×]", c.hot ? t.accent : t.ink); if (c.clicked || m.tap) { open = false; hit = true; } return hit;
  }
  function pick(d) { set.way = (set.way + d + WAYS.length) % WAYS.length; lay(); }
  function widgets() {
    const { cols, rows } = words, t = gui.theme; words.clear(" ", 0, TRANSPARENT); let hit = false;
    gui.begin(words, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    if (open) { hit = sheet(cols, rows); gui.end(); return hit; }
    if (!told) wrapText("Tap the map to walk there. Pull it, pinch it.", Math.max(12, cols - 22)).forEach((l, k, all) => gui.text(0, 1 + k, ` ${l} `.padEnd(Math.max(...all.map((q) => q.length)) + 2), t.ink, t.ground));
    words.fill(0, rows - bar, cols, bar, " ", 0, t.ground);
    const wide = Math.min(cols, 60), x = Math.floor((cols - wide) / 2), one = bar < 6;
    const y = rows - bar + 0, w1 = one ? Math.floor(wide * 0.52) : wide, name = WAYS[set.way].name;
    if (button("back", x, y, 5, "‹")) { pick(-1); hit = true; } gui.text(x + 5 + Math.floor((w1 - 10 - name.length) / 2), y + 1, name, t.accent); if (button("on", x + w1 - 5, y, 5, "›")) { pick(1); hit = true; }
    const x2 = one ? x + w1 + 1 : x, y2 = one ? y : y + 3, w2 = one ? wide - w1 - 1 : wide, each = Math.floor((w2 - 11) / (one ? 1 : 2));
    if (button("out", x2, y2, 5, "-")) { view.zoom(Math.SQRT1_2); hit = true; } if (button("in", x2 + 5, y2, 5, "+")) { view.zoom(Math.SQRT2); hit = true; }
    if (!one && button("find", x2 + 11, y2, each, "Find them", set.follow)) { set.follow = !set.follow; if (set.follow) view.look(me.x, me.y); hit = true; }
    if (button("sheet", x2 + 11 + (one ? 0 : each), y2, each, "More")) { open = true; hit = true; }
    gui.end(); return hit;
  }

  // ---- a picture
  function picture(time) {
    const l = WAYS[set.way].look, paper = l.id !== "radar", over = canvases.mini.style, mx = parseFloat(over.left) / cw, busy = [[mx - 1, 0, grid.cols, (parseFloat(over.top) + small.rows * paint.mini.cell.h) / ch + 1]]; if (!told) busy.push([0, 0, grid.cols, 72 / ch]); atlas.look = l; atlas.backing = back(l); if (set.follow) view.look(me.x, me.y);
    const marks = [{ x: 420, y: 330, ...sheep, turn: undefined, ch: "s", fg: l.ink }, { x: me.x, y: me.y, turn: me.turn }], trails = leg < trail.length ? [{ points: [[me.x, me.y], ...trail.slice(leg)], light: l.ink }] : null;
    if (set.tilt) { table = drawTilted(grid, atlas, view, { tilt: 50, lift: 2.2, marks, trails, time, names: set.names && paper }); paint.map.draw(grid); canvases.map.style.transform = ""; }
    else { table = null; atlas.draw(grid, view, { marks, trails, time, names: set.names && paper, busy }); paint.map.draw(grid); canvases.map.style.transformOrigin = "0 0"; const s = view.stretch; canvases.map.style.transform = view.smooth ? `scale(${s}) translate(${(view.slide[0] * cw).toFixed(2)}px, ${(view.slide[1] * ch).toFixed(2)}px)` : ""; }
    mini.at(me.x, me.y, me.turn); small.clear(" ", 0, TRANSPARENT); mini.draw(small, 0, 0, { trails, time, marks: [{ x: sheep.x, y: sheep.y, ch: "s", fg: mini.atlas.look.ink, rim: true, far: "s" }] }); paint.mini.draw(small);
    paint.ui.draw(words);
  }
  const loop = createLoop({
    step: 1 / 20, maxSteps: 4, ...loopOptions,
    update(dt, time) { if (ptr.presses.size < 2) walk(dt, time); },
    render() { const tick = Math.floor(loop.time * (set.smooth ? 20 : 8)); if (!grid || (!dirty && tick === picture.tick)) return; picture.tick = tick; dirty = false; if (widgets()) widgets(); picture(loop.time); },
  });
  fit(); widgets();
  const detach = canvases.ui.ownerDocument ? gui.attach(canvases.ui, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, atlas, me, go, pick, lay, detach, sortAt, show(v) { open = v; dirty = true; }, redraw() { dirty = true; }, get view() { return view; }, get mini() { return mini; }, get grid() { return grid; }, get words() { return words; }, get small() { return small; }, get trail() { return trail; } };
}

/** Puts the page on its canvases in a browser. */
export function open() {
  const get = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), canvases = { map: get("map"), mini: get("mini"), ui: get("ui"), land: get("land") }, stage = document.getElementById("stage");
  const app = createApp({ canvases, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvases.ui.addEventListener(name.slice(2), /** @type {any} */ (fn), { passive: false });
  new ResizeObserver(() => app.fit()).observe(stage); app.loop.start(); return app;
}
if (typeof document !== "undefined" && document.getElementById("map")) open();
