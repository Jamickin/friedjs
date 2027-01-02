// A bay to look round in, for the camera of fried: pinch right up to the cat's whiskers and out again, pull, twist, tilt with two fingers, and press the
// buttons for what a game asks of it: stay with a ship, show them all, go and come back, shake. scene.js is the bay, and builds as much of it as the zoom can show.
import { createGrid, createGridRenderer, mixColor, quantize, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createPainter } from "../../addons/fried-painter.js";
import { blown, createSea } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createCameraHands, createGameCamera } from "../../addons/fried.camera.js";
import { CARD_SKY } from "../maps/scene.js";
import { CAT, createScene, ground, HOMES } from "./scene.js";

const HEAD = 2, CARD = 5, WIDTHS = [4, 3, 5], SKY = [0x4f93c8, 0xb8d4e0], HINTS = ["Pinch, pull, twist. Get close!", "Two fingers up or down: tilt.", "Two quick taps: closer.", "Tap a ship to go with her."], FIRST = HINTS[0];
const three = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). calm: for who asks for less motion. */
export function createApp({ canvas, cardCanvas = null, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, painterOptions = {}, clock = () => performance.now(), calm = false }) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), gui = createGridUi({ ...look.ui, select: look.ground });
  const painter = createPainter({ canvas, cardCanvas, sky: CARD_SKY, fill: 1.12, clock, changed: () => { stale = true; }, ...rendererOptions, ...painterOptions });
  const words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const sea = createSea({ ...blown(5) }), cloth = createSeaMesh(sea, { colors: [0x0f4a66, 0x135c78, 0x186f89, 0x1f829a, 0x2b97ab, 0x45adb8], foam: 0xe9fbff }), world = createScene({ level: (x, z) => sea.level(x, z) });
  const steps = createSmooth({ value: 0 }), set = { width: 0, smooth: true, beside: false };
  let hud = null, plan = null, box = { left: 0, top: 0, w: 1, h: 1, hidden: 0 }, view = { cols: 1, rows: 1 }, chosen = /** @type {any} */ (null), says = FIRST, dirty = true, stale = true, drawn = -1e9, wrote = -1e9, took = 0;

  const cam = createGameCamera({ x: -6, z: -14, away: 125, tilt: 52, yaw: -14, fov: 46, near: 1.8, far: 360, lean: 22, low: 4, within: [-110, -140, 120, 80], ground, clear: 0.5, pick, calm });
  // What is under a finger: what the picture itself says, or the ship that is there. So a pinch goes to the mast, and not to the water behind it.
  function pick(x, y) {
    const depth = painter.now === "processor" && painter.mesh.depth, i = depth ? Math.floor((y / box.h) * view.rows) * view.cols + Math.floor((x / box.w) * view.cols) : -1;
    if (depth && depth.length === view.cols * view.rows && depth[i] > 0) return depth[i] < 1e6 ? depth[i] : null;
    const s = world.nearest(cam, x, y); return s ? { x: s.x, y: s.y + 3, z: s.z } : null;
  }

  // ---- where everything lies: the picture between the two lines on top and the buttons
  function lay(cols) { const across = cols >= 76 ? 9 : 3, rows = Math.ceil(9 / across); return { across, rows, foot: rows * 3, each: Math.floor((Math.min(cols, 130) - 1) / across) }; }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const snap = (v) => Math.round(v * dpr) / dpr;
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows); plan = lay(cols);
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); over.style.left = `${snap((w - cols * uw) / 2)}px`; over.style.top = "0px";
    const top = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - plan.foot) * uw * 2), cw = Math.max(1, Math.round((WIDTHS[set.width] + (w > 700 ? 1 : 0)) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    box = { left: snap((w - c * cw) / 2), top, w: c * cw, h: r * cw * 2, hidden: r * cw * 2 - tall }; view = { cols: c, rows: r, aspect: 2 }; painter.resize(c, r, box.w, box.h, dpr);
    for (const el of [canvas, cardCanvas]) if (el) { el.style.left = `${box.left}px`; el.style.top = `${top}px`; el.style.clipPath = `inset(0 0 ${Math.max(0, box.hidden)}px)`; }
    cam.size(box.w, box.h, view); covers(); dirty = stale = true;
  }
  // What the ship's card hides, so that she stands in the middle of the rest.
  function covers() { const row = (words.cell && words.cell.h) || 16; cam.room({ bottom: box.hidden + (chosen ? CARD * row : 0) }); }

  // ---- what a game asks of it
  const choose = (s) => { chosen = s; covers(); dirty = true; };
  function ride(s, more = {}) { choose(s); cam.follow(s, { away: 30, up: 4, tilt: 30, ahead: 0.6, yaw: set.beside ? behind(s) : undefined, keep: set.beside, ...more }); says = "With her. Pull to let go."; }
  const behind = (s) => () => -s.yaw * 180 / Math.PI - 90 + 24;
  const DO = {
    ship: () => { const k = chosen ? (chosen.i + 1) % world.ships.length : 2; ride(world.ships[k]); },
    cat: () => { choose(null); const at = { x: 0, y: 0, z: 0 }, s = world.ships[0]; cam.follow(() => world.aboard(s, CAT.x, CAT.y + 0.22, CAT.z, at), { away: 2.4, tilt: 16, yaw: -s.yaw * 180 / Math.PI + 62, keep: true }); says = "She has seen you. Pull to turn."; },
    all: () => { choose(null); cam.frame(world.ships, { pad: 10, tilt: 48 }); says = "All seven, as large as they go."; },
    island: () => { choose(null); cam.go(HOMES.island, { away: 80, tilt: 34, yaw: 10 }); says = "The island."; },
    map: () => { choose(null); cam.go({ x: 6, z: -35 }, { away: 260, tilt: 89, yaw: 0 }); says = "Straight down, like a map."; },
    blast: () => { const off = cam.zoom > 0.6 ? 14 : 24, turn = (cam.yaw * Math.PI) / 180; let x = cam.x - Math.sin(turn - 0.5) * off, z = cam.z - Math.cos(turn - 0.5) * off; if (ground(x, z) > 0) { x = -8; z = -12; } world.blast(x, z); cam.shake(1, { x, y: 1, z, reach: 90 }); says = cam.calm ? "No shaking: you asked for calm." : "Close by, it throws you about."; },
    back: () => { choose(null); says = cam.back() ? "Back to where you were." : "That's as far back as it goes."; const s = cam.following; if (s && world.ships.includes(s)) choose(s); },
    smooth: () => { set.smooth = !set.smooth; cam.smooth = set.smooth ? null : steps; says = set.smooth ? "With every picture." : "Twelve steps a second, 8-bit."; },
    finer: () => { set.width = (set.width + 1) % WIDTHS.length; fit(); says = `${view.cols} characters across.`; },
    beside: () => { set.beside = !set.beside; const s = chosen; cam.follow(s, { away: set.beside ? 17 : 30, up: 4, tilt: set.beside ? 20 : 30, yaw: set.beside ? behind(s) : undefined, keep: set.beside, note: false }); says = set.beside ? "Turns as she turns." : "Keeps its own way."; },
    close: () => { choose(null); cam.letGo(); says = FIRST; },
  };

  const inside = (p) => p.cy >= HEAD && p.cy < hud.rows - plan.foot - (chosen ? CARD : 0);
  const hands = createCameraHands(cam, {
    ...pointerOptions,
    toLocal: (x, y) => { const q = words.cellAt(x, y), b = canvas.getBoundingClientRect(); return { x: x - b.left, y: y - b.top, cx: q.x, cy: q.y }; },
    takes: inside,
    onDown(p) { dirty = true; if (inside(p)) says = HINTS[(HINTS.indexOf(says) + 1) % HINTS.length]; },
    onTap(p) {
      dirty = true; if (inside(p)) { const s = world.nearest(cam, p.x, p.y); if (s) ride(s); return; }
      const near = gui.nearest(Math.floor(p.cx), Math.floor(p.cy), { rows: 1, cols: 1 }); gui.tap(near.x, near.y);
    },
  });

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot; let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    const at = hands.ptr.inside && hands.ptr.at && !hands.busy ? { x: Math.floor(hands.ptr.at.cx), y: Math.floor(hands.ptr.at.cy), down: false } : { x: -1, y: -1, down: false }; gui.begin(hud, at);
    const far = cam.away, said = `${far < 10 ? far.toFixed(1) : Math.round(far)} m`; gui.text(1, 0, "A smooth camera", t.accent); gui.text(cols - said.length - 1, 0, said, t.ink); gui.text(1, 1, says.slice(0, cols - 2), t.ink);
    const press = (id) => { DO[id](); pressed = true; };
    if (chosen) {
      const top = y - CARD, wide = Math.min(cols, 60), x = Math.floor((cols - wide) / 2); hud.fill(x, top, wide, CARD, " ", 0, look.ground); gui.text(x + 1, top, chosen.name, t.accent); gui.text(x + 1, top + 1, chosen.round ? "a ketch, under sail" : "a ketch, at anchor", t.dim);
      const w = Math.floor((wide - 3) / 2); if (gui.button("beside", x + 1, top + 2, w > 15 ? "sail with her" : "with her", { w, h: 3, box: true, on: set.beside, edge: set.beside ? t.accent : t.dim, label: "Turn as she turns" })) press("beside"); if (gui.button("close", x + 2 + w, top + 2, "let go", { w, h: 3, box: true, edge: t.dim, label: "Stop following her" })) press("close");
    }
    const name = (long, short) => (plan.each - 3 >= long.length + 2 ? long : short);
    const LIST = [["ship", "a ship", false, "Go to the next ship and stay with her"], ["cat", "the cat", false, "Go right up to the cat on the first ship"], ["all", name("all ships", "all"), false, "All the ships in the picture"], ["island", "island", false, "Go to the island"], ["map", name("from above", "map"), false, "Straight down, like a map"], ["blast", "blast", false, "Something blows up, and the picture shakes"], ["back", "back", false, "Back to where you were before"], ["smooth", set.smooth ? "smooth" : "8-bit", set.smooth, "With every picture, or twelve steps a second"], ["finer", "finer", set.width > 0, "More or fewer characters"]];
    LIST.forEach(([id, text, on, label], k) => { if (gui.button(/** @type {string} */ (id), 1 + (k % plan.across) * plan.each, y + Math.floor(k / plan.across) * 3, text, { w: plan.each - 1, h: 3, box: true, on, edge: on ? t.accent : t.dim, label })) press(id); });
    gui.end(); return pressed;
  }

  function paint() {
    const camera = cam.camera; cloth.draw(camera, view); for (const e of cloth.meshes) e.reflect = undefined;
    const scene = { camera, meshes: [...cloth.meshes, ...world.draw(cam)], ...sceneLight(10, { turn: 40, glow: 0.5 }), creases: 60 };
    painter.render(scene, {
      look, backing, card: { rules: { own: { skyTop: three(SKY[0]), skyLow: three(SKY[1]), skyRows: view.rows } } },
      then(grid, mesh) { for (let y = 0, i = 0; y < grid.rows; y++) { const sky = quantize(mixColor(SKY[0], SKY[1], Math.min(1, Math.floor((y / grid.rows) * 14) / 8)), 5); for (let x = 0; x < grid.cols; x++, i++) if (mesh.depth[i] === Infinity) grid.bg[i] = sky; } },
    });
  }
  const loop = createLoop({
    step: 1 / 60, maxSteps: 4, ...loopOptions,
    // (The ships sail on with every picture and not sixty times a second: whoever goes along with one sees the whole bay move in those steps.)
    render(_, dt) {
      if (!hud) return; sea.step(dt); world.step(dt); const now = clock(), moved = cam.tick(now); took += (clock() - now - took) * 0.05;
      if (chosen && !cam.following) { choose(null); says = FIRST; }
      // (The sea goes on by itself, thirty times a second; the camera with every picture of the screen.)
      if (moved || stale || now - drawn > 31) { stale = false; drawn = now; paint(); }
      if (dirty || now - wrote > 200) { dirty = false; wrote = now; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, cam, hands, gui, set, world, painter, DO, detach, inside, get hud() { return hud; }, get plan() { return plan; }, get view() { return view; }, get box() { return box; }, get chosen() { return chosen; }, get says() { return says; }, get took() { return took; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const el = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), canvas = el("picture"), over = el("words"), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: el("card"), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), calm: matchMedia("(prefers-reduced-motion: reduce)").matches });
  app.hands.attach(over); addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage); app.loop.start(); /** @type {any} */ (window).app = app;
}
