// The ornate look on and off, on everything of fried's that has it: the settings screen (fried-front), the tester's panel
// (fried-panel), and two buttons of fried-grid-ui on their own, which is how a game's own buttons take it.
import { createBacking } from "../../addons/fried-backing.js";
import { createFront, createFrontScreen } from "../../addons/fried-front.js";
import { FALL_FRONT } from "../../addons/fried.fall.front.js";
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createPanel } from "../../addons/fried-panel.js";
import { createPlates, PLATE_LOOK } from "../../addons/fried-plates.js";
import { createPointer } from "../../addons/fried-pointer.js";

const BAR = 60;

/** A game's own buttons: a row of them over two canvases, `under` for the metal. `buttons()`: [{ id, label, on, press }]. */
export function createButtons({ canvas, under, size, buttons, ornate = true, rendererOptions = {}, makeCanvas }) {
  const letters = createGridRenderer({ canvas, pixels: true, alpha: true, ...rendererOptions }), theme = { ink: PLATE_LOOK.ink, dim: PLATE_LOOK.dim, accent: PLATE_LOOK.accent, ground: TRANSPARENT, select: 0x3a1c0c }, gui = createGridUi({ theme });
  const plates = createPlates({ canvas: under, rendererOptions, ...(makeCanvas ? { makeCanvas } : {}) }); let grid = createGrid(1, 1);
  function draw() {
    const { w, h, dpr } = size(), wide = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.floor(w / wide), rows = Math.floor(h / wide / 2);
    if (grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
    letters.resize(cols, rows, cols * wide, rows * wide * 2, dpr); plates.resize(cols, rows, wide, dpr);
    grid.clear(" ", theme.ink, TRANSPARENT); gui.skin = ornate ? plates : null; plates.begin(); gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const list = buttons(), each = Math.floor(cols / list.length); let pressed = null;
    list.forEach((b, i) => { if (gui.button(b.id, i * each, 0, b.label, { w: i < list.length - 1 ? each : cols - i * each, h: rows, box: true, on: b.on })) pressed = b; });
    gui.end(); plates.end(); letters.draw(grid);
    if (pressed) { pressed.press(); draw(); }
  }
  const ptr = createPointer({ toLocal: (x, y) => letters.cellAt(x, y), onTap(p) { const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); draw(); }, onMove(p, e) { if (e?.pointerType === "mouse") draw(); }, onLeave: () => draw() });
  return { draw, gui, ptr, get ornate() { return ornate; }, set ornate(on) { ornate = on; draw(); } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const at = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), words = at("words"), stage = words.parentElement, dpr = () => window.devicePixelRatio || 1;
  const box = () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: dpr() }); let ornate = true, smooth = { value: 0 }, hour = 14;
  const screen = createFrontScreen({ front: createFront(FALL_FRONT), ornate, picture: at("picture"), metal: at("metal"), words, size: box, copy: (text) => navigator.clipboard.writeText(text) });
  for (const [name, fn] of Object.entries(screen.ptr.props)) words.addEventListener(name.slice(2), fn);
  // (The panel leaves the two buttons above it free.)
  const panel = createPanel({ name: "fall", loop: screen.loop, plates: createPlates, ornate, size: () => { const b = box(); return { x: 0, y: BAR, w: b.w, h: b.h, W: b.w, H: b.h + BAR, dpr: b.dpr }; }, backing: createBacking(), smooth, hour: { get: () => hour, set: (v) => { hour = v; } } });
  const bar = createButtons({ canvas: at("over"), under: at("under"), ornate, size: () => ({ w: stage.clientWidth, h: BAR, dpr: dpr() }), buttons: () => [
    { id: "look", label: ornate ? "ornate: on" : "ornate: off", on: ornate, press: () => { ornate = !ornate; screen.ornate = ornate; panel.ornate = ornate; bar.ornate = ornate; } },
    { id: "panel", label: panel.shown === "no" ? "tester's panel" : "settings", on: panel.shown !== "no", press: () => { if (panel.shown === "no") panel.open(); else panel.close(); } },
  ] });
  for (const [name, fn] of Object.entries(bar.ptr.props)) at("over").addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (panel.shown === "no") { screen.gui.key(e); screen.redraw(); } }); new ResizeObserver(() => { screen.fit(); bar.draw(); }).observe(stage);
  // (The panel has a × of its own.)
  let was = panel.shown; setInterval(() => { if (panel.shown !== was) { was = panel.shown; bar.draw(); } }, 250);
  document.fonts?.ready.then(() => bar.draw()); screen.sound.attach(window); screen.sound.ready(); screen.loop.start(); bar.draw(); /** @type {any} */ (window).look = { screen, panel, bar };
}
