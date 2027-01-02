// One road, drawn two ways: as fried does today, and by the graphics card. A slider for how fine it is, and a button that times both
// on the screen the page is open on.
import { createCardRenderer } from "../../addons/fried-card.js";
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { CARD_SKY, createScene, look } from "./scene.js";

/** How wide a character is, in the screen's own pixels: from coarse to fine. */
export const SIZES = [24, 21, 18, 15, 12, 10, 9, 8, 7, 6, 5, 4, 3];
/** The sizes that are timed, and the one that is chosen. */
const TIMED = [6, 4, 3], FROM = [0, 100, 30], MANY = 40, LONG = 400;
const middle = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0), thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

// Waits until a 2D canvas has really been drawn: a browser may put that off, and a time taken before it is too good. The picture is
// handed to a card of its own, one point of which is asked back.
function createWait(makeCanvas) {
  let gl = null; try { const c = makeCanvas(); c.width = c.height = 1; gl = c.getContext("webgl2"); } catch { /* none: the time is the processor's alone */ }
  if (!gl) return () => {};
  const t = gl.createTexture(), f = gl.createFramebuffer(), dot = new Uint8Array(4);
  return (canvas) => {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
}
/** The card's name as a browser tells it, in a few words: "NVIDIA GeForce GTX 1660 Ti". */
export function nameOf(text) { const m = /ANGLE \([^,]*, (?:ANGLE Metal Renderer: )?([^,]+)/.exec(text || ""); return (m ? m[1] : text || "").replace(/( \(0x| Direct3D| OpenGL|\/PCIe|,? or similar).*$/i, "").trim(); }
const SOFT = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds; `makeCard` makes the card's renderer. */
export function createApp({ canvas, cardCanvas, over, size, still = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, sceneOptions = {}, makeCard = createCardRenderer, makeCanvas = () => document.createElement("canvas"), clock = () => performance.now() }) {
  const today = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), scene = createScene(sceneOptions);
  let trouble = "", card = null, name = "", way = "today", grid = null, hud = null, head = 3, foot = 12, fine = 0, far = 2, asleep = still, dirty = true, left = 1, said = 0, was = 0, apart = [], job = null, table = null, speed = true, aspect = 2, wait = null, high = 0, wide = 0, ratio = 1;
  try { card = makeCard({ canvas: cardCanvas, sky: CARD_SKY, fill: 1.12, changed: () => { dirty = true; }, ...rendererOptions }); if (!card) trouble = "This browser has no WebGL2, so the graphics card can't draw here. What you see is today's way."; } catch (e) { refuse(e); }
  if (card) { way = "card"; name = nameOf(card.name); }
  function refuse(e) { card = null; way = "today"; trouble = (e && e.say || "The graphics card can't draw this.") + " What you see is today's way. " + String(e && e.message || e).slice(0, 160); }

  const cell = () => SIZES[fine], splits = (w) => w >= 6;      // (a small character is 3 pixels wide at least)
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    if (!hud) { let best = 0; SIZES.forEach((v, k) => { if (Math.abs(v - 6 * dpr) < Math.abs(SIZES[best] - 6 * dpr)) best = k; }); fine = best; }
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(18, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 130 ? 3 : cols >= 64 ? 6 : 12; head = trouble && cols < 130 ? 2 + wrapText(trouble, cols - 2).length : trouble ? 3 : 2;
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0, dpr);
    wide = w; high = (rows - head - foot) * uw * 2; ratio = dpr; lay();
  }
  const put = (el, x, y, dpr) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
  // The picture at the size that is chosen, and a character more all round, out of sight: a line is ruled where a picture ends.
  function lay() {
    const cw = cell() / ratio, c = Math.ceil(wide / cw - 1e-6) + 2, r = Math.max(6, Math.ceil(high / (cw * 2) - 1e-6)) + 2;
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    for (const [renderer, el] of [[today, canvas], [card, cardCanvas]]) {
      if (!renderer) continue;
      renderer.resize(c, r, c * cw, r * cw * 2, ratio); put(el, (wide - c * cw) / 2, head * words.cell.h - cw * 2, ratio);
      el.style.clipPath = `inset(${cw * 2}px 0 ${Math.max(0, (r - 1) * cw * 2 - high)}px)`;
    }
    apart = []; dirty = true;
  }

  // One picture, one of three ways: "today", "mixed" (characters worked out as today, painted by the card) and "card".
  function draw(how, blur = 0) {
    scene.small = splits(cell()) ? FROM[far] : 0;
    if (how === "card") return scene.onCard(card, grid.cols, grid.rows, { aspect, blur, per: Math.min(3, Math.floor(cell() / 3)) });
    scene.present(grid, { aspect, cell: cell() });
    if (how === "mixed") card.draw(grid, { small: scene.fine }); else today.draw(grid, { small: scene.fine });
    return true;
  }

  // -- timing: each way over the same stretch of road, and no picture counts until it is really there.
  function* measure() {
    const chosen = fine, back = scene.mark(), list = [cell(), ...TIMED.filter((v) => v !== cell())], ways = card && !card.lost ? ["today", "mixed", "card"] : ["today"];
    wait = wait || createWait(makeCanvas); table = { rows: [], own: 0, done: false, size: "" };
    for (const v of list) {
      fine = SIZES.indexOf(v); lay(); const row = { v, n: (grid.cols - 2) * (grid.rows - 2), ms: {} }; table.rows.push(row);
      for (const how of ways) {
        yield;
        const end = () => { if (how === "today") wait(canvas); else card.finish(); };
        // (Once to get going, once that counts. The card is told of forty pictures, and then asked whether they are done.)
        for (const count of [false, true]) {
          back(); for (let k = 0; k < 4; k++) { scene.drive(1 / 60); draw(how); } end();
          if (how !== "today" && card.lost) { table = null; return finish(chosen, back); }
          const t = clock(); let n = 0; while (n < (count ? MANY : 12) && (how === "card" || clock() - t < (count ? LONG : 80))) { scene.drive(1 / 60); draw(how); n++; }
          const told = clock(); end(); if (count) { row.ms[how] = (clock() - t) / n; if (how === "card" && v === list[0]) table.own = (told - t) / n; }
        }
      }
    }
    table.done = true; finish(chosen, back);
  }
  function finish(chosen, back) { back(); fine = chosen; lay(); }

  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), onMove() { dirty = true; }, onDown() { dirty = true; },
    onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, busy = !!job, shown = card && card.lost ? "today" : way;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, head, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const n = (grid.cols - 2) * (grid.rows - 2), rate = apart.length > 20 ? `, ${Math.round(1000 / middle(apart))} a second` : "";
    gui.text(1, 0, card && card.lost ? "The card let go; today's way draws" : shown === "card" ? "Drawn by the graphics card" : "Drawn the way it is today", theme.ink);
    gui.text(1, 1, busy ? "Timing. This takes some seconds." : left ? `Getting the road ready: ${left}` : `${thousands(n)} characters${rate}`, theme.dim);
    if (trouble) wrapText(trouble, cols - 2).slice(0, head - 2).forEach((t, k) => gui.text(1, 2 + k, t, theme.accent));
    let pressed = false;
    const button = (id, text, label, x, y, w, { lit = false, off = false } = {}, go) => {
      const at = gui.region(id, x, y, w, 3, { label }), ink = off ? theme.faint : lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - text.length) / 2), y + 1, text, ink);
      if (at.clicked && !off && !busy) { go(); pressed = true; }
    };
    const track = (x, y, w) => {
      const label = `${cell()} x ${cell() * 2} px`, x0 = x + label.length + 3, long = w - label.length - 5, last = SIZES.length - 1, at = gui.region("fine", x, y, w, 3, { label: "How fine the characters are", role: "slider", now: fine, most: last }), ink = at.hot ? theme.ink : theme.dim;
      const press = [...ptr.presses.values()][0], held = press && press.start && press.start.x >= x && press.start.x < x + w && Math.floor(press.start.y) >= y && Math.floor(press.start.y) < y + 3, px = at.clicked && at.tap ? at.tap.x : held ? ptr.at.x : null;
      let to = px === null ? fine : Math.round((px - x0) / (long - 1) * last); if (at.wheel) to = fine - Math.sign(at.wheel); to = Math.max(0, Math.min(last, to));
      const spot = Math.round(to / last * (long - 1));
      hud.put(x, y, "+" + "-".repeat(w - 2) + "+", ink); hud.put(x, y + 2, "+" + "-".repeat(w - 2) + "+", ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink);
      gui.text(x + 1, y + 1, `${SIZES[to]} x ${SIZES[to] * 2} px`, theme.accent); for (let k = 0; k < long; k++) gui.text(x0 + k, y + 1, k === spot ? "O" : k < spot ? "=" : "-", k <= spot ? theme.accent : theme.faint);
      if (to !== fine && !busy) { fine = to; lay(); pressed = true; }
    };
    const all = Math.min(cols - 2, 170), x0 = Math.floor((cols - all) / 2), y0 = rows - foot, can = splits(cell()), farName = !can ? "finer from 6 up" : !FROM[far] ? "far the same" : `finer past ${FROM[far]} m`;
    const items = [
      ["card", (x, y, w) => button("card", "graphics card", "Drawn by the graphics card", x, y, w, { lit: way === "card", off: !card }, () => { way = "card"; apart = []; })],
      ["today", (x, y, w) => button("today", "today's way", "Drawn the way fried does it today", x, y, w, { lit: way === "today" }, () => { way = "today"; apart = []; })],
      ["track", track],
      ["far", (x, y, w) => button("far", farName, "How big the characters of far things are", x, y, w, { lit: can && FROM[far] > 0, off: !can }, () => { far = (far + 1) % FROM.length; apart = []; })],
      ["colours", (x, y, w) => button("colours", scene.backing.on ? "colours on" : "colours off", "Colours behind the characters, on or off", x, y, w, { lit: scene.backing.on }, () => { scene.backing.on = !scene.backing.on; apart = []; })],
      ["speed", (x, y, w) => button("speed", speed && shown === "card" ? "blur on" : "blur off", "Speed blur, drawn by the graphics card", x, y, w, { lit: speed && shown === "card", off: shown !== "card" }, () => { speed = !speed; apart = []; })],
      ["drive", (x, y, w) => button("drive", asleep ? "drive" : "stop", "Drive or stop", x, y, w, {}, () => { asleep = !asleep; apart = []; })],
      ["time", (x, y, w) => button("time", card ? "TIME BOTH" : "TIME IT", "Time both ways of drawing on this screen", x, y, w, { off: left > 0 }, () => { job = measure(); })],
    ];
    const plans = foot === 3 ? [[0.125, 0.115, 0.235, 0.155, 0.11, 0.1, 0.065, 0.095]] : foot === 6 ? [[0.27, 0.27, 0.46], [0.3, 0.22, 0.17, 0.13, 0.18]] : [[0.5, 0.5], [1], [0.6, 0.4], [0.34, 0.25, 0.41]];
    let k = 0; plans.forEach((plan, line) => { let x = x0; plan.forEach((part, q) => { const w = q === plan.length - 1 ? x0 + all - x : Math.round(part * all); items[k++][1](x, y0 + line * 3, w - (q === plan.length - 1 ? 0 : 1)); x += w; }); });
    if (table) panel(cols, theme);
    gui.end(); return pressed;
  }

  // What was timed, in words and numbers that fit in one screenshot.
  function panel(cols, theme) {
    const w = Math.min(cols - 2, 62), inner = w - 4, num = (v) => (v === undefined ? "..." : v < 9.95 ? v.toFixed(1) : String(Math.round(v))).padStart(card ? 6 : 8), first = table.rows[0], lines = [["Milliseconds a picture takes:", theme.ink]];
    lines.push([`${"size".padEnd(6)}${"count".padStart(5)}${card ? " today mixed  card" : "   today"}`, theme.dim]);
    for (const r of table.rows) lines.push([`${`${r.v}x${r.v * 2}`.padEnd(6)}${`${Math.round(r.n / 1000)}k`.padStart(5)}${num(r.ms.today)}${card ? num(r.ms.mixed) + num(r.ms.card) : ""}`, r === first ? theme.accent : theme.ink]);
    const add = (text, ink = theme.dim) => wrapText(text, inner).forEach((t) => lines.push([t, ink]));
    if (table.done) {
      add("Under 16.7 runs at 60 a second.", theme.ink);
      if (card) { add(`Of the card's time at ${first.v}x${first.v * 2}, ${table.own.toFixed(1)} ms is the processor's.`); add("Mixed: worked out as today, painted by the card."); }
      if (name) add(SOFT.test(card.name) ? `This browser draws without a graphics card (${name}), so these times say nothing about one.` : name, SOFT.test(card.name) ? theme.accent : theme.dim);
      add(`${Math.round(wide * ratio)} x ${Math.round(high * ratio)} pixels, colours ${scene.backing.on ? "on" : "off"}. Tap here to close.`);
    }
    const x = 1, y = head + 1, h = lines.length + 2, at = gui.region("close", x, y, w, h, { label: "The times. Press to close." });
    hud.fill(x, y, w, h, " ", 0, look.ground); hud.put(x, y, "+" + "-".repeat(w - 2) + "+", theme.dim); hud.put(x, y + h - 1, "+" + "-".repeat(w - 2) + "+", theme.dim);
    lines.forEach(([t, ink], k) => { hud.put(x, y + 1 + k, "|", theme.dim); hud.put(x + w - 1, y + 1 + k, "|", theme.dim); gui.text(x + 2, y + 1 + k, t, ink); });
    if (at.clicked && table.done) { table = null; dirty = true; }
  }

  const loop = createLoop({
    step: 1 / 10, maxSteps: 1, ...loopOptions,
    render(alpha, dt) {
      if (!grid) return;
      if (left) { left = scene.ready(8); if (!left) apart = []; dirty = true; }
      if (job && !left) { try { if (job.next().done) job = null; } catch (e) { job = null; table = null; refuse(e); fit(); } dirty = true; }
      const t = clock(), moving = !asleep && !job;
      if (moving) { scene.drive(Math.min(dt, 0.1)); if (t - was < 1000) { apart.push(t - was); if (apart.length > 120) apart.shift(); } }
      was = t;
      if (dirty || t - said > 500) { said = t; const paint = dirty; dirty = false; if (widgets()) widgets(); words.draw(hud); if (!paint && !moving) return; } else if (!moving) return;
      if (job) return;
      let how = card && card.lost ? "today" : way;
      if (how === "card") try { if (!draw("card", speed && moving ? 0.1 : 0)) how = "today"; } catch (e) { refuse(e); fit(); how = "today"; }
      if (how === "today") draw("today");
      canvas.style.visibility = how === "today" ? "visible" : "hidden"; cardCanvas.style.visibility = how === "card" ? "visible" : "hidden";
    },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, scene, detach, get card() { return card; }, get grid() { return grid; }, get hud() { return hud; }, get way() { return way; }, get cell() { return cell(); }, get table() { return table; }, get busy() { return !!job; }, get trouble() { return trouble; } };
}

if (typeof document !== "undefined" && document.getElementById("today")) {
  const at = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), canvas = at("today"), over = at("words"), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: at("card"), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [event, fn] of Object.entries(app.ptr.props)) over.addEventListener(event.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
