// The same streets twice: only what map data has, and filled in. Driven round by a taxi, or as a map.
import { createGrid, createGridRenderer, mixColor, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { veil } from "../../addons/fried-far.js";
import { createAtlas, createMapView } from "../../addons/fried-atlas.js";
import { streets } from "../../addons/fried-atlas-looks.js";
import { kerb } from "../../addons/fried-shape.js";
import { createWorld, way } from "../../addons/fried-world.js";
import { createModels } from "../../addons/fried-world-mesh.js";
import { createZones } from "../../addons/fried-zones.js";
import { createNet } from "../../addons/fried-streets.js";
import { DATA, mapOf, MODELS, ROUTE, shade, STUFF } from "./scene.js";

const look = createLook(), SKY = [0x6fa8cc, 0x86b6d2, 0x9cc4d8, 0xb2d0da, 0xc6dad8], SPEED = 9, FAR = 190, PARTS = [["drives", "DRIVES", "Driveways and gates"], ["walls", "WALLS", "Garden walls"], ["trees", "TREES", "Trees and bushes"], ["lamps", "LAMPS", "Street lamps"], ["people", "PEOPLE", "People at the stops"]], RAD = Math.PI / 180;

/** `size()` says how big the page is (tests give their own). still: nothing moves by itself. */
export function createApp({ canvas, over, size, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {} }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi(look.ui);
  const on = { drives: true, walls: true, trees: true, lamps: true, people: true }, set = { view: "drive", filled: true, going: !still }, world = createWorld(mapOf(on), { kinds: MODELS, locked: DATA }), models = createModels(world, { stuff: STUFF, step: 8, over: 0.14 });
  const walk = world.walker({ reach: FAR, keep: FAR + 40 }), shown = new Map(), zones = createZones(world), net = createNet(world), atlas = createAtlas(world, { look: streets(), as: { big: "building", gate: null, pillar: null, avenue: "main", motorway: "main", lamp: "thing" } }), renderer = createMeshRenderer(), view = createMapView({ box: atlas.box, cols: 60, rows: 40 });
  const car = { s: 30, x: 0, y: 0, turn: 0 }, cam = { turn: 0, tilt: 0.34, far: 17 }, people = []; let grid = null, hud = null, box = null, cw = 4, dirty = true, seen = -1, told = "", aboard = 0, waiting = true, route = 0, duck = 0, moved = false; for (let i = 1; i < ROUTE.points.length; i++) route += Math.hypot(ROUTE.points[i][0] - ROUTE.points[i - 1][0], ROUTE.points[i][1] - ROUTE.points[i - 1][1]);

  /* ---- what is filled in ---- */
  function fill() {
    const now = Object.fromEntries(Object.entries(on).map(([k, v]) => [k, v && set.filled])); world.change(mapOf(now)); shown.clear(); people.length = 0; zones.run(0); aboard = 0; waiting = true; dirty = true;
    const n = {}; for (const t of world.between(-200, 200, { y0: -200, y1: 200, out: [] })) if (t.by === "rule") n[t.kind] = (n[t.kind] ?? 0) + 1; const some = (k, w) => (n[k] ? `${n[k]} ${w}` : ""), drives = world.lines().filter((l) => l.path).length, list = [drives ? `${drives} driveways` : "", some("wall", "bits of wall"), n.tree ? `${n.tree + (n.bush ?? 0)} trees and bushes` : "", some("lamp", "lamps")].filter(Boolean);
    told = !set.filled ? "Only what the map data has: streets, houses, heights." : list.length ? `Filled in: ${list.join(", ")}. Nothing real has moved.` : "Nothing is switched on below.";
  }

  /* ---- how the page is laid out: below on a phone, beside it when the phone lies on its side, in one band on a desk ---- */
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(14, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); const left = (w - cols * uw) / 2; put(over, left, 0);
    const mode = cols >= 112 && rows >= 24 ? "desk" : rows < 28 && cols > 62 ? "beside" : "below", side = Math.min(34, Math.max(32, cols - 46)); box = mode === "desk" ? { mode, x: 0, y: 3, w: cols, h: rows - 6 } : mode === "beside" ? { mode, x: 0, y: 0, w: cols - side, h: rows, side } : { mode, x: 0, y: 7, w: cols, h: rows - 13 };
    const px = mode === "beside" ? box.w * uw + left : w, tall = mode === "beside" ? h : box.h * uw * 2; cw = Math.max(1, Math.round((set.view === "map" ? 7 : Math.max(3.6, Math.min(6, Math.sqrt(px * tall / 2 / 7000)))) * dpr)) / dpr; const c = Math.max(8, Math.ceil(px / cw)), r = Math.max(6, Math.ceil(tall / (cw * 2)));
    picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, 0, box.y * uw * 2); canvas.style.clipPath = `inset(0 ${Math.max(0, c * cw - px)}px ${Math.max(0, r * cw * 2 - tall)}px 0)`; box.uw = uw; if (!grid || grid.cols !== c || grid.rows !== r) { grid = createGrid(c, r); view.size(c, r); if (!moved) view.zoomTo(Math.min(Math.max(400 / c, 400 / (r * 2)) * 0.72, 4)); } dirty = true;
  }
  const inside = (p) => p.x >= box.x && p.x < box.x + box.w && p.y >= box.y && p.y < box.y + box.h; let last = null;
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), onDown(p) { last = inside(p) ? [p.x, p.y] : null; }, onDragEnd() { last = null; },
    onDrag(p) { if (!last) return; const dx = (p.x - last[0]) * box.uw / cw, dy = (p.y - last[1]) * box.uw / cw; last = [p.x, p.y]; dirty = true; if (set.view === "drive") { cam.turn = (cam.turn - dx * 1.4 + 540) % 360 - 180; cam.tilt = Math.max(0.1, Math.min(1.35, cam.tilt + dy * 0.03)); } else { moved = true; view.pan(dx, dy); } },
    onTap(p) { last = null; if (inside(p)) { set.going = !set.going; dirty = true; return; } const n = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(n.x, n.y); dirty = true; },
    onPinch(p, by) { last = null; zoom(by); }, onWheel(p, d) { if (inside(p)) zoom(d > 0 ? 0.84 : 1.19); },
  });
  function zoom(by) { dirty = true; if (set.view === "drive") cam.far = Math.max(9, Math.min(90, cam.far / by)); else { moved = true; view.zoom(by); } }

  // (Names want larger characters than a street does.)
  function see(what) { if (set.view !== what) { set.view = what; fit(); } }
  function widgets() {
    const { cols, rows } = hud, t = gui.theme, { mode } = box; let pressed = false; hud.clear(" ", 0, TRANSPARENT); const X = mode === "beside" ? box.w : 0, W = mode === "beside" ? box.side : cols; if (mode === "beside") hud.fill(X, 0, W, rows, " ", 0, look.ground); else { hud.fill(0, 0, cols, box.y, " ", 0, look.ground); hud.fill(0, box.y + box.h, cols, rows - box.y - box.h, " ", 0, look.ground); }
    gui.begin(hud, ptr.inside && !last ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const line = (x, y, w, list) => { const each = Math.floor(w / list.length), from = x + Math.floor((w - each * list.length) / 2); list.forEach(([id, name, label, lit, go], k) => { if (gui.button(id, from + k * each, y, name, { w: each - (each > name.length + 3 ? 1 : 0), h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); dirty = pressed = true; } }); };
    const which = [["data", "DATA ONLY", "Only what the map data has", !set.filled, () => { set.filled = false; fill(); }], ["filled", "FILLED IN", "With the rest filled in", set.filled, () => { set.filled = true; fill(); }]];
    const views = [["drive", "DRIVE", "Behind the taxi", set.view === "drive", () => { see("drive"); }], ["map", "MAP", "From above", set.view === "map", () => { see("map"); }]], part = ([id, name, label]) => [id, name, label + (on[id] ? " are on" : " are off"), on[id] && set.filled, () => { on[id] = set.filled ? !on[id] : true; set.filled = true; fill(); }];
    const tell = (x, y, w, n) => wrapText(told, w).slice(0, n).forEach((s, k) => gui.text(x, y + k, s, t.ink));
    if (mode === "desk") { line(0, 0, 32, which); tell(35, told.length > cols - 70 ? 0 : 1, cols - 70, 3); line(cols - 32, 0, 32, views); line(Math.floor((cols - 75) / 2), rows - 3, 75, PARTS.map(part)); }
    else if (mode === "beside") { line(X + 1, 0, W - 1, which); line(X + 1, 3, W - 1, views); tell(X + 2, 6, W - 3, 4); line(X + 1, 10, W - 1, PARTS.slice(0, 3).map(part)); line(X + 1, 13, W - 1, PARTS.slice(3).map(part)); }
    else { line(0, 0, cols, which); tell(1, 3, cols - 2, 4); line(0, rows - 6, cols, PARTS.slice(0, 3).map(part)); line(0, rows - 3, cols, [...PARTS.slice(3).map(part), ["view", set.view === "drive" ? "MAP" : "DRIVE", set.view === "drive" ? "See it from above" : "Sit behind the taxi", false, () => { see(set.view === "drive" ? "map" : "drive"); }]]); }
    gui.end(); return pressed;
  }

  /* ---- what goes on ---- */
  function place() { const a = kerb(ROUTE, car.s, { side: "left", off: 1.8 }), b = kerb(ROUTE, (car.s + 7) % route, { side: "left", off: 1.8 }); car.x = a.x; car.y = a.y; car.turn = way(b.x - a.x, b.y - a.y); }
  function step(dt) {
    if (set.going) { car.s = (car.s + SPEED * dt) % route; place(); dirty = true; }
    for (const e of zones.step(dt, car)) { if (e.type === "come") people.push(e.id, { ...e }); dirty = true; }
    // (Whoever it reaches gets in; the stop fills up again once it is out of sight.)
    for (let i = 0; i < people.length; i += 2) { const p = people[i + 1]; if (Math.hypot(p.x - car.x, p.y - car.y) < 6) { zones.done(people[i]); people.splice(i, 2); i -= 2; aboard++; const q = world.road(car.x, car.y, 8), c = q && net.cross(q.line.id, q.along); told = `${aboard} ${aboard === 1 ? "person has" : "people have"} got in. ${c ? `Next cross street: ${c.name}.` : ""}`; } }
  }
  function drive(g) {
    const n = walk.move(car.x, car.y, waiting ? 0 : 1.5); waiting = false; for (const p of n.went) shown.delete(p.key); for (const p of n.came) shown.set(p.key, models.piece(p)); if (n.left) dirty = true;
    const h = world.height(car.x, car.y), a = (car.turn + cam.turn) * RAD, flat = Math.cos(cam.tilt) * cam.far, look_ = [car.x + Math.cos(car.turn * RAD) * 3, h + 2.2, -(car.y + Math.sin(car.turn * RAD) * 3)], pos = [car.x - Math.cos(a) * flat, 0, -(car.y - Math.sin(a) * flat)]; pos[1] = Math.max(h + 2.2 + Math.sin(cam.tilt) * cam.far, world.height(pos[0], -pos[2]) + 1.5);
    // Under the motorway the eye comes down, or the deck would hide the taxi.
    let low = false; for (let k = -cam.far - 4; k <= 10; k += 3) { const x = car.x + Math.cos(a) * k, y = car.y + Math.sin(a) * k; if (world.stand(x, y) > world.height(x, y) + 3) low = true; } duck += ((low ? 1 : 0) - duck) * 0.2; if (Math.abs(duck - (low ? 1 : 0)) > 0.02) dirty = true; pos[1] += (Math.min(pos[1], h + 3.6) - pos[1]) * duck;
    const camera = { pos, look: look_, fov: g.cols > g.rows * 2.4 ? 46 : 60 }, eye = createCamera(camera, { cols: g.cols, rows: g.rows, aspect: 2 }), meshes = []; for (const p of shown.values()) if (((p.x0 + p.x1) / 2 - pos[0]) * eye.fw[0] + (-(p.y0 + p.y1) / 2 - pos[2]) * eye.fw[2] > -(p.x1 - p.x0) * 0.75) meshes.push(...p.meshes);
    meshes.push(...models.thing({ id: "taxi", kind: "taxi", x: car.x, y: car.y, up: 0.1, turn: car.turn, size: 1, ...world.kind("taxi") })); for (let i = 1; i < people.length; i += 2) { const k = world.kind("person"); meshes.push(...models.thing({ ...people[i], size: 1, w: k.w, d: k.d, h: k.h })); }
    renderer.render(g, { camera, meshes, sun: { dir: [0.5, -0.8, -0.35], col: [1, 0.96, 0.88], power: 0.85 }, ambient: [0.34, 0.36, 0.4], outline: false }, { look, backing: { on: true, behind: (albedo, tone = 0.6) => shade(albedo, 0.5 + tone * 0.72) }, aspect: 2, ground: look.ground });
    const d = renderer.depth; for (let cy = 0; cy < g.rows; cy++) { const c = SKY[Math.min(SKY.length - 1, Math.floor(cy / g.rows * SKY.length * 1.6))]; for (let cx = 0; cx < g.cols; cx++) if (d[cy * g.cols + cx] === Infinity) g.set(cx, cy, " ", 0, c); } veil(g, d, { from: FAR * 0.6, to: FAR, color: SKY[3] });
  }
  function map(g) { if (!moved) view.look(car.x, car.y); atlas.draw(g, view, { names: true, marks: [{ x: car.x, y: car.y, turn: car.turn, fg: 0x1a1410, bg: 0xffd27a }, ...people.filter((_, i) => i & 1).map((p) => ({ x: p.x, y: p.y, ch: "i", clear: false, fg: 0x1a1410, bg: mixColor(0xffd27a, 0xd0482e, 0.6) }))] }); }
  const loop = createLoop({
    step: 1 / 30, maxSteps: 3, ...loopOptions, update(dt) { step(dt); },
    render() { if (!grid) return; const k = Math.floor(loop.time * 20); if (!dirty || (k === seen && !last)) return; seen = k; dirty = false; if (widgets()) widgets(); words.draw(hud); (set.view === "drive" ? drive : map)(grid); picture.draw(grid); },
  });
  place(); fill(); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, on, car, cam, world, zones, people, detach, view, get shown() { return grid; }, get hud() { return hud; }, get box() { return box; }, get told() { return told; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const el = (id) => /** @type {any} */ (document.getElementById(id)), canvas = el("picture"), over = el("words"), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn, name === "onwheel" ? { passive: false } : undefined);
  new ResizeObserver(() => app.fit()).observe(stage); app.loop.start();
}
