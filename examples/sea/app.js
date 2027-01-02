// The open sea, and things that ride it. One sea (fried-sea) is asked by all: by the cloth that is drawn (fried-sea-mesh), by what floats, and by the eye that
// keeps above it. Drag to look round, tap the water to drop something in, slide the wind up to a hurricane, and put a coast
// in it (land.js), which the waves feel.
import { createGrid, createGridRenderer, mixColor, quantize, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { sceneLight } from "../../addons/fried-light.js";
import { clockOf } from "../../addons/fried-day.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { createCardRenderer } from "../../addons/fried-card.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { MATERIALS } from "../../addons/fried-materials.js";
import { blown, createGusts, createSea } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createWait } from "../graphics-card/wait.js";
import { CARD_SKY } from "../maps/scene.js";
import { createFloats, KINDS, NAMES } from "./floats.js";
import { COAST, createLand } from "./land.js";

const HEAD = 2, WIDTHS = [12, 10, 9, 8, 7, 6, 5, 4, 3], STRONGEST = 32, VIEWS = ["beside", "ride", "above"];
const COLORS = [0x0f4a66, 0x135c78, 0x186f89, 0x1f829a, 0x2b97ab, 0x45adb8, 0x6fc6c6], FOAM = 0xe9fbff, SHALLOWS = [0xbfe0bd, 0x86cfb6, 0x52b5b0, 0x2f97a4];
/** What sailors call a wind: up to so many metres a second. (The Beaufort scale.) */
export const FORCES = [[0.5, "calm"], [1.5, "light air"], [3.3, "light breeze"], [5.5, "gentle breeze"], [7.9, "moderate breeze"], [10.7, "fresh breeze"], [13.8, "strong breeze"], [17.1, "near gale"], [20.7, "gale"], [24.4, "strong gale"], [28.4, "storm"], [32.6, "violent storm"], [999, "hurricane"]];
export const forceOf = (wind) => FORCES.find(([to]) => wind < to)[1];
// The sky by the hour: overhead, and at the horizon.
const SKIES = [[0, 0x0a0e22, 0x141c34], [4.8, 0x141c3c, 0x3a3a58], [6.2, 0x4a6a9a, 0xe0a078], [8, 0x4f93c8, 0xb8d4e0], [12.5, 0x4a98d6, 0xb4dcee], [16.5, 0x5090c4, 0xc4d6d8], [18.6, 0x4a5688, 0xe09060], [19.8, 0x20264c, 0x5a4866], [21.5, 0x0c1026, 0x161e38], [24, 0x0a0e22, 0x141c34]];
function skyAt(hour) { let k = 1; while (k < SKIES.length - 1 && SKIES[k][0] < hour) k++; const a = SKIES[k - 1], b = SKIES[k], t = Math.max(0, Math.min(1, (hour - a[0]) / (b[0] - a[0]))); return [mixColor(a[1], b[1], t), mixColor(a[2], b[2], t)]; }
const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ms = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(0));

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). */
export function createApp({ canvas, cardCanvas = null, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, makeCard = createCardRenderer, makeCanvas = () => document.createElement("canvas"), clock = () => performance.now(), still = false }) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), mesh = createMeshRenderer(), reflections = createReflections({ mirrors: [] });
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi({ ...look.ui, select: look.ground });
  const set = { wind: 8, hour: 10, width: 5, view: "beside", mirror: false, coast: false, stepped: true, yaw: 0.7, pitch: 0.3 }, sea = createSea({ ...blown(set.wind), water: MATERIALS["sea water"] }), floats = createFloats(sea);
  const eye = { at: [0, 0, 0], pos: [0, 4, 14], look: [0, 0, 0], fov: 50 };
  // (The open sea's cloth, and the coast's, which has more colours: that one and its land are made when they are first asked for.)
  const open = createSeaMesh(sea, { colors: COLORS, foam: FOAM }), gusts = createGusts({ size: 55, speed: 7 }); let cloth = open, off = /** @type {any} */ (null), land = /** @type {any[]} */ ([]);
  let grid = null, hud = null, plan = null, dirty = true, bars = [], held = null, from = null, next = 1, says = still ? "Held still. Touch it to go." : "Drag to look, tap the water.", told = /** @type {string[] | null} */ (null), card = null, onCard = false, job = null, wait = null, drawn = -1e9, wrote = -1e9, shown = false, last = null;
  if (cardCanvas) { try { card = makeCard({ canvas: cardCanvas, sky: CARD_SKY, fill: 1.12, changed: () => { dirty = true; }, ...rendererOptions }); } catch { /* a browser without it draws the other way */ } cardCanvas.style.visibility = "hidden"; }

  const raft = () => floats.list.find((b) => b.name === "raft");
  function start() { floats.list.length = 0; floats.add("raft", 0, 0); floats.add("cask", 5, 3); floats.add("crate", -4, 4); floats.add("buoy", 3, -7); eye.at = [0, 0, 0]; }

  // Where the buttons and bars go: side by side where there is room, and under each other where there isn't.
  function lay(cols) { const many = card ? 7 : 6, across = cols >= 76 ? many : 3, rows = Math.ceil(many / across), beside = cols >= 76; return { across, many, rows, beside, foot: rows * 3 + (beside ? 3 : 9), each: Math.floor((Math.min(cols, 120) - 1) / across) }; }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    plan = lay(cols); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - plan.foot) * uw * 2), cw = Math.max(1, Math.round(set.width * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`;
    if (card) { card.resize(c, r, c * cw, r * cw * 2, dpr); put(cardCanvas, (w - c * cw) / 2, down); cardCanvas.style.clipPath = canvas.style.clipPath; }
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); dirty = true; shown = false;
  }

  // ---- what is done with it
  function setWind(v) { const w = Math.round(v * 2) / 2; if (w === set.wind) return; set.wind = w; sea.set(blown(w), 3); gusts.share = Math.min(0.34, w * 0.045); says = w < 0.5 ? "The sea lies down." : `What ${w} m/s of wind makes.`; }
  /** Puts the coast there, or takes it away. The raft starts again in the channel. */
  function setCoast(on) { set.coast = on; if (on && !off) { off = createSeaMesh(sea, { colors: COLORS, foam: FOAM, shallows: SHALLOWS, clear: 11, gusts }); land = createLand(); } sea.set({ coast: on ? COAST : null }); cloth = on ? off : open; start(); dirty = true; says = on ? "An island, a beach and a bar." : "The open sea."; }
  /** Drops the next thing where the picture shows (x, y), 0 to 1 across and down. */
  function drop(x, y) {
    const cam = createCamera(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }), p = cam.unproject(x * grid.cols, y * grid.rows, { n: [0, 1, 0], offset: 0 }); let [a, b] = p ? [p[0], p[2]] : [eye.pos[0] + cam.fw[0] * 30, eye.pos[2] + cam.fw[2] * 30];
    const far = Math.hypot(a - eye.pos[0], b - eye.pos[2]), most = set.coast && set.view === "above" ? 200 : 45, k = far > most ? most / far : 1; a = eye.pos[0] + (a - eye.pos[0]) * k; b = eye.pos[2] + (b - eye.pos[2]) * k; const name = NAMES[next]; floats.add(name, a, b); says = KINDS[name].says[0].toUpperCase() + KINDS[name].says.slice(1); next = 1 + (next % (NAMES.length - 1)); dirty = true;
  }
  const slide = (p) => { if (held) { held.set(Math.max(0, Math.min(1, (p.x - held.x - 1) / Math.max(1, held.w - 3)))); dirty = true; } else if (from) { set.yaw = from.yaw - ((p.x - from.x) / hud.cols) * 2.4; set.pitch = Math.max(0.06, Math.min(1.3, from.pitch + ((p.y - from.y) / hud.rows) * 2)); shown = false; } };
  const inside = (p) => p.y >= HEAD && p.y < hud.rows - plan.foot, ptr = createPointer({
    ...pointerOptions, dragPx: 4, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { if (still) { still = false; says = "Drag to look, tap the water."; dirty = true; } held = bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; from = !held && inside(p) ? { x: p.x, y: p.y, yaw: set.yaw, pitch: set.pitch } : null; if (held) slide(p); },
    onMove: slide, onUp() { held = from = null; },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (told) { told = null; dirty = true; return; } if (inside(p)) { if (!job) drop(p.x / hud.cols, (p.y - HEAD) / (hud.rows - HEAD - plan.foot)); return; } if (bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  // ---- the picture
  const split = { shapes: /** @type {number[]} */ ([]), letters: /** @type {number[]} */ ([]), wait: /** @type {number[]} */ ([]) };
  function aim(part) {
    const r = raft(), tall = grid.rows * 2 > grid.cols * 1.05, b = r || { was: eye.at, at: eye.at }, x = b.was[0] + (b.at[0] - b.was[0]) * part, y = b.was[1] + (b.at[1] - b.was[1]) * part, z = b.was[2] + (b.at[2] - b.was[2]) * part; eye.at = [x, y, z]; eye.fov = tall ? 62 : 48;
    const c = Math.cos(set.yaw), s = Math.sin(set.yaw);
    if (set.view === "above") { const far = set.coast ? 250 : 85; eye.fov = tall ? 50 : 44; eye.look = [x, 0, z]; eye.pos = [x + s * 0.12 * far, far, z + c * 0.12 * far]; return; }
    if (set.view === "ride") { eye.pos = [x + s * 1.8 + c * 0.7, y + 1.9, z + c * 1.8 - s * 0.7]; const d = (set.pitch - 0.02) * 0.9; eye.look = [eye.pos[0] - s * 8, y + 1.9 - Math.tan(d) * 8, eye.pos[2] - c * 8]; return; }
    const far = tall ? 17 : 15, p = Math.cos(set.pitch), low = 0.3 * y; eye.look = [x, low + 0.6, z]; eye.pos = [x + s * p * far, low + 0.6 + Math.sin(set.pitch) * far, z + c * p * far]; eye.pos[1] = Math.max(eye.pos[1], Math.max(sea.level(eye.pos[0], eye.pos[2]), sea.tide - sea.deep(eye.pos[0], eye.pos[2])) + 1.1);
  }
  const three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
  function scene(part) {
    const light = sceneLight(set.hour, { turn: 150, glow: 0.5 }), [top, low] = skyAt(set.hour);
    cloth.draw(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }); for (const e of cloth.meshes) { e.reflect = set.mirror ? 0.75 : undefined; e.ripple = Math.min(1, 0.15 + set.wind / 30); } reflections.on = set.mirror; reflections.time = sea.time; reflections.soft = set.stepped ? 0 : 1; reflections.sky = { top, low };
    return last = { scene: { camera: eye, meshes: [...cloth.meshes, ...(set.coast ? land : []), ...floats.draw(part)], ...light, creases: 70 }, top, low };
  }
  function paint({ scene: it, top, low }) {
    if (onCard && !card.lost) { try { if (card.render(it, { look, backing, reflections: set.mirror ? reflections : null, rules: { own: { skyTop: three(top), skyLow: three(low), skyRows: grid.rows } } })) return true; } catch (e) { says = "The card can't draw this: " + String(e.message).slice(0, 60); onCard = false; dirty = true; } }
    const t0 = clock(); mesh.render(grid.clear(" ", 0, look.ground), it, { look, aspect: 2, backing, reflections: set.mirror ? reflections : null });
    for (let y = 0, i = 0; y < grid.rows; y++) { const sky = quantize(mixColor(top, low, Math.min(1, Math.floor((y / grid.rows) * 14) / 8)), 5); for (let x = 0; x < grid.cols; x++, i++) if (mesh.depth[i] === Infinity) grid.bg[i] = sky; }
    const t1 = clock(); picture.draw(grid); if (job) { split.shapes.push(t1 - t0); split.letters.push(clock() - t1); } return false;
  }

  // ---- how long it takes on this screen: the middle one of many, each part by itself
  function* measure() {
    const back = onCard, found = [], t0 = sea.time, parts = { sea: [], floats: [], fleet: [] }; let how = ""; wait ||= createWait(makeCanvas); let sum = 0;
    for (let k = 0; k < 60; k++) {
      sea.time = t0 + k / 60; let t = clock(); cloth.draw(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }); parts.sea.push(clock() - t);
      t = clock(); for (let i = 0; i < 200; i++) { const x = (i % 20) * 30, z = (i / 20 | 0) * 30; sum += sea.level(x, z, 4) + sea.level(x + 9, z, 4) + sea.level(x - 9, z, 4) + sea.level(x, z + 3, 4) + sea.level(x, z - 3, 4); } parts.fleet.push(clock() - t); if (k % 12 === 11) yield;
    }
    sea.time = t0; for (let k = 0; k < 60; k++) { const t = clock(); floats.step(1 / 60); parts.floats.push(clock() - t); sea.step(1 / 60); if (k % 20 === 19) yield; }
    for (const way of card ? [false, true] : [false]) { onCard = way; const took = []; split.shapes.length = split.letters.length = split.wait.length = 0; for (let k = 0; k < 26; k++) { sea.step(1 / 30); aim(1); const it = scene(1), t = clock(), by = paint(it); if (way !== by) { took.length = 0; break; } const u = clock(); if (by) card.finish(); else wait(canvas); split.wait.push(clock() - u); if (k > 5) took.push(clock() - t); if (k % 4 === 3) yield; } found.push(took.length ? ms(middle(took)) : "no"); if (!way) how = `shapes ${ms(middle(split.shapes))}, text ${ms(middle(split.letters))}, wait ${ms(middle(split.wait))}`; }
    // (Many browsers round their clocks to a tenth of a millisecond or worse: of so short a time the mean says more than the middle one.)
    const mean = (a) => { const b = [...a].sort((x, y) => x - y).slice(0, Math.ceil(a.length * 0.9)); return ms(b.reduce((x, y) => x + y, 0) / b.length); };
    onCard = back; told = ["Milliseconds on this screen", `sea, ${cloth.triangles} pieces: ${mean(parts.sea)}`, `200 ships asking 5 spots: ${mean(parts.fleet)}`, `${floats.list.length} things afloat: ${mean(parts.floats)}`, `picture ${grid.cols} x ${grid.rows}: ${found[0]}`, how, ...(card ? [`the same by the card: ${found[1]}`] : []), sum === sum ? "All of it has to fit in 16.7" : ""]; says = "Tap to go on.";
  }

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot; let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held && !from ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const name = forceOf(set.wind), high = `waves ${sea.high < 0.05 ? "0" : sea.high.toFixed(1)} m`; gui.text(1, 0, name[0].toUpperCase() + name.slice(1), t.accent); gui.text(cols - high.length - 1, 0, high, t.ink); gui.text(1, 1, says.slice(0, cols - 2), t.dim);
    const button = (id, k, text, on, go, label) => { if (gui.button(id, 1 + (k % plan.across) * plan.each, y + Math.floor(k / plan.across) * 3, text, { w: plan.each - 1, h: 3, box: true, on, edge: on ? t.accent : t.dim, label })) { go(); shown = false; pressed = true; } };
    button("drop", 0, `+ ${NAMES[next]}`, false, () => drop(0.5, 0.62), `Drop a ${NAMES[next]} in`); button("view", 1, set.view, set.view !== "beside", () => { set.view = VIEWS[(VIEWS.indexOf(set.view) + 1) % 3]; if (!raft()) floats.add("raft", eye.at[0], eye.at[2]); says = { beside: "Beside the raft.", ride: "On the raft.", above: "From above, as on a map." }[set.view]; }, "Where the eye is: beside the raft, on it, or above it");
    button("mirror", 2, "mirror", set.mirror, () => { set.mirror = !set.mirror; says = set.mirror ? "It mirrors the sky. Costs time." : "Without reflections."; }, "The sky in the water"); button("steps", 3, set.stepped ? "8-bit" : "smooth", set.stepped, () => { set.stepped = !set.stepped; says = set.stepped ? "15 pictures a second." : "As fast as the screen goes."; }, set.stepped ? "Fifteen pictures a second" : "As many pictures as the screen can");
    button("time", 4, "measure", !!job, () => { says = "Measuring..."; told = null; job = measure(); }, "Measure this screen"); button("coast", 5, set.coast ? "open sea" : "coast", set.coast, () => setCoast(!set.coast), set.coast ? "Take the land away" : "Put land in the sea"); if (card) button("card", 6, "card", onCard, () => { onCard = !onCard; says = onCard ? "Drawn by the graphics card." : "Drawn by the processor."; }, "Drawn by the graphics card");
    bars = []; const wide = Math.min(cols, 120) - 1, bar = (id, k, label, value, now, change) => {
      const w = plan.beside ? Math.floor(wide / 3) : cols - 2, b = { x: 1 + (plan.beside ? k * w : 0), y: y + plan.rows * 3 + (plan.beside ? 0 : k * 3), w: plan.beside ? w - 1 : w }; bars.push({ id, ...b, set: change }); gui.region(id, b.x, b.y, b.w, 3, { label, role: "slider", now: Math.round(now * 100), most: 100 });
      const inner = b.w - 2, at = Math.round(now * (inner - 1)); gui.text(b.x, b.y, label, t.dim); gui.text(b.x + b.w - value.length, b.y, value, t.ink); hud.put(b.x, b.y + 1, "[" + "=".repeat(at) + "O" + "-".repeat(inner - 1 - at) + "]", held && held.id === id ? t.accent : t.ink);
    };
    bar("wind", 0, "Wind", `${set.wind} m/s`, set.wind / STRONGEST, (v) => setWind(v * STRONGEST)); bar("hour", 1, "Hour", clockOf(set.hour), set.hour / 24, (v) => { set.hour = Math.min(23.75, Math.round(v * 96) / 4); shown = false; });
    bar("width", 2, "Characters", `${set.width} x ${set.width * 2}`, WIDTHS.indexOf(set.width) / (WIDTHS.length - 1), (v) => { const w = WIDTHS[Math.round(v * (WIDTHS.length - 1))]; if (w !== set.width) { set.width = w; fit(); } });
    if (told) { const w = Math.max(...told.map((s) => s.length)) + 4, x = Math.max(0, Math.floor((cols - w) / 2)); hud.fill(x, HEAD + 1, Math.min(w, cols), told.length + 2, " ", 0, look.ground); told.forEach((s, i) => gui.text(x + 2, HEAD + 2 + i, s.slice(0, cols - 2), i ? t.ink : t.accent)); }
    gui.end(); return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 4, ...loopOptions,
    update(dt) { if (job || still) return; sea.step(dt); floats.step(dt); shown = false; },
    render(alpha) {
      if (!grid) return; const now = clock();
      if (job) { if (job.next().done) { job = null; dirty = true; } shown = false; } else if (!shown && (!set.stepped || now - drawn >= 1000 / 15 - 2 || from)) { aim(set.stepped ? 1 : alpha); paint(scene(set.stepped ? 1 : alpha)); drawn = now; shown = true; }
      canvas.style.visibility = onCard ? "hidden" : "visible"; if (cardCanvas) cardCanvas.style.visibility = onCard ? "visible" : "hidden";
      if (dirty || now - wrote > 400) { dirty = false; wrote = now; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  start(); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, sea, floats, eye, setWind, setCoast, drop, detach, get cloth() { return cloth; }, get grid() { return grid; }, get hud() { return hud; }, get plan() { return plan; }, get bars() { return bars; }, get says() { return says; }, get told() { return told; }, get card() { return card; }, get onCard() { return onCard; }, get busy() { return !!job; }, get last() { return last; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: /** @type {HTMLCanvasElement} */ (document.getElementById("card")), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage); app.loop.start(); /** @type {any} */ (window).app = app;
}
