// A road that is being tested: the game fills the screen, and fried-panel lies over it when it is asked for. A small game, so that
// there is something of its own to hand over: tap the road and the car brakes. See addons/fried-panel.js.
import { createGrid, createGridRenderer, mixColor, SMALL } from "../../addons/fried-grid.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createBacking } from "../../addons/fried-backing.js";
import { dayAt } from "../../addons/fried-light.js";
import { createDay } from "../../addons/fried-day.js";
import { createPanel } from "../../addons/fried-panel.js";
import { createScene, look } from "../far-road/scene.js";
import { headingAt, LONG, spot } from "../far-road/road.js";
import { createMenu } from "./menu.js";
import { createSmooth } from "../../addons/fried-smooth.js";

const KEEP = "fried-panel-road", BLACK = look.ground, MOST = 220, ONCE = 5;
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// The sky of an hour: [hour, at the horizon, above, how many of its stars are out].
const SKIES = [[0, 0x26305a, 0x090b1c, 1], [4.6, 0x26305a, 0x090b1c, 1], [6, 0xc87c64, 0x38365e, 0.3], [8, 0xdcc49c, 0x5a86ac, 0], [12, 0xa4c8dc, 0x3f7cb4, 0], [16, 0xc4ccc4, 0x4c80ac, 0], [17.75, 0xe0a060, 0x46507e, 0], [18.75, 0xb87860, 0x2c2850, 0.5], [20.25, 0x4a3c60, 0x141430, 1], [22, 0x26305a, 0x090b1c, 1], [24, 0x26305a, 0x090b1c, 1]];
function skyAt(hour) { let k = 1; while (SKIES[k][0] < hour) k++; const a = SKIES[k - 1], b = SKIES[k], t = (hour - a[0]) / (b[0] - a[0]); return { horizon: mixColor(a[1], b[1], t), top: mixColor(a[2], b[2], t), stars: a[3] + (b[3] - a[3]) * t }; }
// fried-light's hour, for a road of triangles: its sky is the light from everywhere, its sun stands as high and goes over from side to side.
function lightAt(hour) { const day = dayAt(hour); return { ambient: day.sky.map((v) => v * 0.42), sun: { dir: [-day.from[0] * 0.8, -0.3 - day.high * 0.6, 0.42], col: day.sun.map((v) => v * 2), power: 1.15 } }; }
const slope = (s) => (spot(s + 2)[1] - spot(s - 2)[1]) / 4;

/** `size()` says how big the page is (tests give their own); `store` keeps the drive (localStorage); `testing: false` is the game as players get it. */
export function createApp({ canvas, over = null, size, store = null, testing = true, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, sceneOptions = {}, smooth = createSmooth(), panelOptions = {} }) {
  const backing = createBacking({ own: false, on: true, flat: BLACK }), renderer = createGridRenderer({ canvas, overlay: over, pixels: true, fill: 1.12, ...rendererOptions }), scene = createScene({ ...sceneOptions, backing }), everyone = scene.others;
  let grid = null, aspect = 2, cell = 4, left = 1, speed = 60, brakes = 8, cars = true, day = createDay({ hour: 17.75, smooth }), goes = false, passed = 0, heaven = skyAt(day.hour), holding = false, steps = 0, place = 0, saves = 0;
  // Braking: from where and how fast, and how far it took.
  let brake = null, stoppedIn = 0, waits = 0, last = null, hill = null;

  // The hour that is chosen, and the one that is drawn: the same at 8-bit, and gliding after it when things move smoothly. A day that goes
  // by is a quarter of an hour, four times a second.
  // (It glides by the player's time: also while the game's stands still.)
  const clock = loopOptions.now || (() => performance.now()); let was = clock();
  function sun(dt) {
    const now = clock(), real = Math.min(0.1, (now - was) / 1000); was = now;
    if (goes) { passed += dt * 4; while (passed >= 1) { passed--; day.hour = (day.hour + 0.25) % 24; } }
    if (day.update(real)) { heaven = skyAt(day.seen); scene.light = lightAt(day.seen); }
  }

  // -- the game's state, as one object: what is kept between visits, and what the panel copies
  const state = () => ({ s: scene.s, v: scene.speed, speed, brakes, hour: day.hour, others: everyone.map((o) => o.ahead) });
  function use(o) {
    if (!o || !Number.isFinite(o.s) || !Array.isArray(o.others) || o.others.length !== everyone.length) return false;
    scene.s = o.s; scene.speed = o.v; speed = o.speed; brakes = o.brakes; if (Number.isFinite(o.hour)) { day.hour = o.hour; day.settle(); } everyone.forEach((q, k) => { q.ahead = o.others[k]; }); brake = null; waits = 0; return true;
  }
  const keep = () => { if (holding || !store) return; try { store.setItem(KEEP, JSON.stringify(state())); saves++; } catch { /* not allowed here: it just isn't kept */ } };
  try { const kept = store && store.getItem(KEEP); if (kept) use(JSON.parse(kept)); } catch { /* nothing that can be read */ }
  if (!scene.speed) scene.speed = speed / 3.6;

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const cw = Math.max(2, Math.round(cell * dpr)) / dpr, c = Math.ceil(w / cw) + 2, r = Math.max(6, Math.ceil(h / (cw * 2))) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    renderer.resize(c, r, c * cw, r * cw * 2, dpr); aspect = renderer.cell ? renderer.cell.h / renderer.cell.w : 2; scene.fine.fit(cw * dpr);
    // (A character more all round, out of sight: fried-mesh rules a line where a picture ends.)
    for (const el of [canvas, over]) if (el) { el.style.left = Math.round((w - c * cw) / 2 * dpr) / dpr + "px"; el.style.top = -cw * 2 + "px"; }
  }

  // -- the rules: a sixtieth of a second at a time
  const really = () => Math.max(0.5, brakes + 9.8 * (hill === null ? slope(scene.s) : hill / 100));                       // uphill they hold better, downhill worse
  function press(at = null) { if (at) { scene.s = at.s; scene.speed = at.v; } last = { s: scene.s, v: scene.speed }; brake = { s: scene.s, went: 0 }; waits = 0; }
  function update(dt) {
    steps++; const want = speed / 3.6;
    if (brake) { scene.speed = Math.max(0, scene.speed - really() * dt); brake.went += scene.speed * dt; if (!scene.speed) { stoppedIn = brake.went; brake = null; waits = 1.5; } }
    else if (waits > 0) waits -= dt; else scene.speed += Math.max(-6 * dt, Math.min(4 * dt, want - scene.speed));
    scene.drive(dt); if (steps % (ONCE * 60) === 0) keep();
  }

  function sky() {
    const { depth } = scene.mesh, { cols, rows } = grid, low = Math.floor(rows * 0.26), shift = Math.round(headingAt(scene.s) * cols * 0.9);
    for (let y = 0; y < rows; y++) for (let x = 0, i = y * cols; x < cols; x++, i++) {
      if (depth[i] !== Infinity || grid.ch[i] === SMALL) continue; const band = Math.min(1, Math.floor(y / low * 6) / 6), h = hash(x + shift, y);
      if (backing.on) grid.bg[i] = mixColor(heaven.top, heaven.horizon, band); if (h < 0.02 * (1 - band) * heaven.stars) { grid.ch[i] = h < 0.01 ? 46 : 42; grid.fg[i] = 0xf0e8d0; }
    }
  }
  function draw() {
    if (!grid) return; scene.sky = backing.on ? heaven.horizon : BLACK; scene.others = cars ? everyone : []; scene.draw(grid, { aspect }); scene.others = everyone; sky();
    // What a player sees: how fast, and what the last braking came to.
    const words = brake ? "BRAKING" : waits > 0 ? `${stoppedIn.toFixed(1)} m` : `${Math.round(scene.speed * 3.6)} km/h`, k = cell < 4 ? 3 : 2;
    renderer.draw(grid, { small: scene.fine }); if (over) renderer.sprites([...words].map((ch, i) => ({ ch, x: grid.cols / 2 + (i - words.length / 2) * k * 2.1, y: 6 * k / 2 + 2, scale: k * 1.9, color: brake ? 0xff7050 : 0xfff0c0, edge: BLACK, thick: 1.2 })));
  }
  const loop = createLoop({ update, render: (alpha, dt) => { sun(dt || 0); if (left) left = scene.far.ready(6); draw(); }, ...loopOptions });
  const ptr = createPointer({ ...pointerOptions, onTap() { if (!brake && !waits) press(); } });

  // -- what it hands to the panel. A bundler leaves all of this out where `testing` is false for good.
  const panel = !testing ? null : createPanel({
    name: "The road", version: "1", theme: look.ui, loop, backing,
    hour: { get: () => day.hour, set: (h) => { day.hour = h; } }, smooth,
    fine: { look: true, min: 2, max: 8, step: 0.5, get: () => 10 - cell, set: (v) => { cell = 10 - v; fit(); }, say: (v) => `${10 - v} px wide`, time: [4, 7] },
    save: { copy: state, load: use, hold: (on) => { if (on) keep(); holding = on; } },
    last: { copy: () => last, play: press, say: (o) => `braked at ${Math.round(o.s)} m, from ${Math.round(o.v * 3.6)} km/h` },
    timing: { canvases: () => [canvas, over], tries: [{ name: "coarser", set: { "Finer characters": 4 } }, { name: "finer", set: { "Finer characters": 7 } }] },
    figures: () => ({ Characters: grid ? `${grid.cols} x ${grid.rows}` : "none", "Saved by itself": `${saves} times` }),
    groups: {
      Driving: [
        { slider: "Speed", min: 0, max: MOST, step: 10, get: () => speed, set: (v) => { speed = v; }, say: (v) => `${v} km/h` },
        { slider: "Brakes", min: 2, max: 12, step: 0.5, get: () => brakes, set: (v) => { brakes = v; }, real: () => +really().toFixed(1), say: (v) => `${v} m/s2`, about: "Uphill they hold better. Tap the road to brake." },
        { slider: "Hill", min: -15, max: 15, step: 1, unset: "the road's", get: () => hill, set: (v) => { hill = v; }, look: true, say: (v) => `${v}%`, real: () => Math.round((hill === null ? slope(scene.s) * 100 : hill) * 10) / 10 },
        { figure: "Stopped in", get: () => (stoppedIn ? stoppedIn.toFixed(1) + " m" : "not yet") },
      ],
      Place: [
        { number: "Metres along the road", min: 0, max: LONG - 1, step: 50, get: () => place, set: (v) => { place = v; }, hold: false },
        { button: "go there", press: () => { scene.s = place; } }, { button: "where am I", press: () => { place = Math.round(scene.s); }, hold: false },
      ],
      Picture: [
        { switch: "The day goes by", get: () => goes, set: (v) => { goes = v; passed = 0; }, hold: false },
        { switch: "Other cars", get: () => cars, set: (v) => { cars = v; }, time: true, hold: false },
        { choice: "How far one sees", of: [[300, "300 m"], [1000, "1 km"], [4000, "4 km"]], get: () => scene.reach, set: (v) => { scene.reach = v; }, time: true, hold: false },
        { choice: "Small characters far off", of: [[1, "off"], [2, "halves"], [3, "thirds"]], get: () => (scene.fine.settings.on ? scene.fine.settings.per : 1), set: (v) => { scene.fine.set({ on: v > 1, per: Math.max(2, v) }); }, time: true, hold: false },
      ],
    },
    ...panelOptions,
  });
  fit();
  return { fit, loop, ptr, panel, scene, backing, keep, state, press, smooth, day, get hour() { return day.hour; }, set hour(h) { day.hour = h; keep(); }, get grid() { return grid; }, get saves() { return saves; }, get stoppedIn() { return stoppedIn; }, get cell() { return cell; } };
}

if (typeof document !== "undefined" && document.getElementById("road")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("road")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement; let store = null; try { store = localStorage; } catch { /* a page that may keep nothing */ }
  const app = createApp({ canvas, over, store, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  // (While the player's menu is open the panel is shut and its # is away: it would lie over the words.)
  let stop = null; const listen = () => { if (app.panel) stop = app.panel.listen({ tab: true }); };
  createMenu(app, /** @type {HTMLElement} */ (document.getElementById("menu")), document.getElementById("open"), { opened: () => { if (!stop) return true; if (!app.panel.close()) return false; stop(); stop = null; return true; }, shut: listen });
  app.loop.start(); listen();
  /** @type {any} */ (window).road = app;
}
