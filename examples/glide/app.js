// Four things to throw over a field: a brick, a ball, a disc and a glider, with how fast, how steep, how it lies and how much it spins on sliders. See "What flies" in the docs of addons/fried-body.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createBodies, FLYERS } from "../../addons/fried-body.js";
import { drawClose, drawField, drawFlag, drawThing, drawThrower, drawWay } from "./scene.js";

const look = createLook("scratch"), HEAD = 3, HAND = 1.5, KEPT = 5, WIDE = 12, DEG = Math.PI / 180, TURN = Math.PI * 2;
const short = (v) => (Math.abs(v) < 9.95 ? v.toFixed(1) : String(Math.round(v))), degrees = (v) => Math.round(v) + " deg";
/** What there is to throw: what it is made of, the way it is normally thrown, and which way round it spins: a disc flat, out of the picture; the others in it. */
export const THINGS = [
  { id: "brick", color: 0xd0694c, of: { mass: 2.5, radius: 0.1, rim: 0.55, bounce: 0.1, grip: 0.8, roll: 1.5, drag: 1.1 }, set: { speed: 9, steep: 40, lies: 0, spin: 1 } },
  { id: "ball", color: 0xf2efe6, of: { mass: 0.43, radius: 0.11, rim: 0.67, bounce: 0.6, grip: 0.6, roll: 0.3, drag: 0.25, curl: 0.5 }, set: { speed: 20, steep: 35, lies: 0, spin: 4 } },
  { id: "disc", color: 0xf0843c, of: FLYERS.disc, flat: true, set: { speed: 20, steep: 8, lies: 3, spin: 8 } },
  { id: "glider", color: 0x4c5ad0, of: FLYERS.glider, set: { speed: 6, steep: 0, lies: 6, spin: 0 } },
];
/** Every slider: its name, from, to, the size of a step, how it reads. */
export const SLIDERS = [
  { id: "speed", from: 1, to: 40, by: 0.5, say: (v) => short(v) + " m/s" }, { id: "steep", from: -20, to: 80, by: 1, say: degrees },
  { id: "lies", from: -30, to: 60, by: 1, say: (v) => (v > 0 ? "+" : "") + degrees(v) }, { id: "spin", from: 0, to: 15, by: 0.5, say: (v) => (v ? short(v) + " a sec" : "none") },
];
const SOUNDS = { thud: { vol: 0.8, takes: 2, pitch: [0.94, 1.06], gap: 0.08, parts: [{ wave: "sine", freq: 120, to: 48, dur: 0.16 }, { wave: "noise", low: true, freq: 700, to: 160, dur: 0.08, vol: 0.5 }] } };

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), sound = createSound({ sounds: SOUNDS, volume: 0.7, ...soundOptions }), bodies = createBodies(), sets = Object.fromEntries(THINGS.map((t) => [t.id, { ...t.set }]));
  let grid = null, hud = null, foot = 12, across = 2, inLine = false, aspect = 2, zoom = 1, side = 0, thick = 4, letters = 8, edge = 0, from = 0, wide = WIDE, dirty = true, said = 0, pick = THINGS[2];
  const eye = { x: 0, y: 0, u: 0.2 }, close = { x: 0, y: 1, w: 0, h: 0 }, seen = { x: 0, y: 0, angle: 0 };
  /** @type {any[]} */ let throws = []; /** @type {any} */ let now = null;           // now: the one in the air, or the last one

  // ---- a throw
  /** All there is to it: a body with a speed, a way it lies and a spin. */
  function fling() {
    if (now?.b) bodies.remove(now.b); const s = sets[pick.id], way = s.steep * DEG;
    const b = bodies.add({ ...pick.of, x: 0, y: HAND, vx: s.speed * Math.cos(way), vy: s.speed * Math.sin(way), angle: way + s.lies * DEG, ...(pick.flat ? { whirl: s.spin * TURN } : { spin: s.spin * TURN }) });
    now = { b, thing: pick, way: [0, HAND], high: HAND, least: 0, time: 0, far: 0, down: false, turned: 0, steps: 0, glides: false, waits: 0, ever: false, holds: 0 };
    throws.push(now); if (throws.length > KEPT) throws.shift(); dirty = true;
  }
  function clear() { if (now?.b) bodies.remove(now.b); now = null; throws = []; zoom = 1; dirty = true; }
  function update(dt) {
    if (!now?.b) return; const n = now, b = n.b; bodies.step(); n.time += dt; n.turned += b.whirl * dt;
    if (!n.down) {
      // Does the air hold it? Over its whole weight for a moment it glides, and under 0.8 of it for a moment it doesn't any more.
      n.holds = bodies.carries(b); n.waits = n.glides ? (n.holds < 0.8 ? n.waits + dt : 0) : n.holds > 1 ? n.waits + dt : 0; if (n.waits > (n.glides ? 0.2 : 0.12)) { n.glides = !n.glides; n.waits = 0; } n.ever ||= n.glides;
      n.high = Math.max(n.high, b.y); n.least = Math.min(n.least, b.x); if (++n.steps % 3 === 0) n.way.push(b.x, b.y); if (b.landed) { n.down = true; n.far = b.x; n.way.push(b.x, b.y); dirty = true; }
    }
    if (b.landed > 1) sound.play("thud", { volume: Math.min(1, b.landed * Math.sqrt(b.mass) * 0.06), pitch: Math.max(0.6, Math.min(2, (0.6 / b.mass) ** 0.25)) });
    if (n.down && ((b.on && b.vx * b.vx + b.vy * b.vy < 0.01) || n.time > 40)) { n.rest = { x: b.x, y: b.y, angle: b.angle }; bodies.remove(b); n.b = null; }
  }

  // ---- how it is laid out
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    across = cols >= 85 ? 4 : 2; inLine = cols >= 85; foot = 3 * (4 / across) + (inLine ? 3 : 6); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, high = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * high) / 2 / (w > 800 ? 16000 : 8000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(high / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; put(canvas, (w - c * cw) / 2, down); wide = Math.max(WIDE, Math.min(26, w / 50));
    side = (w - c * cw) / 2; thick = cw; letters = uw; edge = (w - cols * uw) / 2; close.h = Math.max(9, Math.min(17, Math.floor(r * 0.34))); close.w = Math.min(c - 4, close.h * 3); close.x = Math.floor((c - close.w) / 2); dirty = true;
  }
  const boxOf = (k) => { const all = Math.min(hud.cols, 130), w = Math.floor(all / across); return { x: Math.floor((hud.cols - all) / 2) + (k % across) * w, y: hud.rows - foot + (inLine ? 0 : 3) + 3 * Math.floor(k / across), w: w - 1 }; };
  function sliderAt(x, y) { for (let k = 0; k < SLIDERS.length; k++) { const b = boxOf(k); if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + 3) return k; } return -1; }
  const tOf = (s, v) => (v - s.from) / (s.to - s.from), vOf = (s, t) => Math.round((s.from + (s.to - s.from) * Math.max(0, Math.min(1, t))) / s.by) * s.by;
  function slide(k, x) { const b = boxOf(k), s = SLIDERS[k]; sets[pick.id][s.id] = vOf(s, (x - b.x - 1.5) / (b.w - 4)); dirty = true; }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), dragPx: (button, press) => (press.data >= 0 ? 1 : 12),
    onDown(p, press) { press.data = sliderAt(p.x, p.y); if (press.data >= 0) slide(press.data, p.x); },
    onDrag(p, press) { if (press.data >= 0) slide(press.data, p.x); },
    onTap(p, press) { if (press.data >= 0) return; const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return fling(); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  /** What the third line says of the one in the air, or of the last one. */
  function verdict(n) {
    if (!n) return "tap the field to throw it"; if (!n.down) return `air holds ${n.holds < 0.005 ? "none" : Math.min(999, Math.round(n.holds * 100)) + "%"}${n.glides ? ": it glides" : ""}`;
    return `${n.ever ? "it glided" : "it only fell"}, ${short(n.high)} m high`;
  }
  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, set = sets[pick.id]; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink), n = now, best = Math.max(0, ...throws.filter((q) => q.thing === pick).map((q) => q.far));
    gui.text(1, 0, (n ? n.thing : pick).id.toUpperCase(), theme.accent); right(0, best ? `best ${pick.id} ${short(best)} m` : "", theme.ink);
    gui.text(1, 1, !n ? `${pick.of.mass * 1000} g` : n.down ? `${short(n.far)} m` : `${short(n.b.x)} m, ${short(Math.hypot(n.b.vx, n.b.vy))} m/s`, theme.ink);
    const loud = sound.on ? "sound on" : "sound off", quiet = gui.region("sound", cols - 11, 0, 11, HEAD, { label: loud }); right(1, loud, quiet.hot ? theme.ink : theme.dim); if (quiet.clicked) { sound.set({ on: !sound.on }); pressed = true; }
    gui.text(1, 2, verdict(n), theme.accent);
    signs();
    SLIDERS.forEach((s, k) => {
      const at = boxOf(k), v = tOf(s, set[s.id]), text = s.say(set[s.id]), w = at.w - 2, on = Math.round(v * (w - 1));
      gui.text(at.x + 1, at.y, s.id, theme.dim); gui.text(at.x + at.w - 1 - text.length, at.y, text, theme.ink);
      const field = gui.region(s.id, at.x + 1, at.y + 1, w, 1, { label: `${s.id}, ${text}`, role: "slider", now: Math.round(v * 100), most: 100, taps: false });
      for (let i = 0; i < w; i++) hud.set(at.x + 1 + i, at.y + 1, i === on ? "█" : i < on ? "=" : "-", i === on ? theme.accent : i < on ? theme.ink : theme.dim, look.ground);
      if (field.wheel || field.turns) { set[s.id] = vOf(s, v - Math.sign(field.wheel) * 0.05); pressed = true; }
    });
    const button = (id, name, label, x, y, w, lit, go) => {
      w--; const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, lit ? theme.accent : theme.ink); if (at.clicked) { go(); pressed = true; }
    };
    const all = Math.min(cols - 1, 130), x0 = Math.floor((cols - all) / 2), y = rows - 3, each = inLine ? 10 : Math.floor(Math.min(cols, 60) / 4), px = inLine ? x0 : Math.floor((cols - each * 4) / 2), py = inLine ? y : rows - foot;
    THINGS.forEach((p, i) => {
      const x = px + i * each, at = gui.region("pick-" + p.id, x, py, each, 3, { label: `Throw a ${p.id}`, on: p === pick }), mid = x + Math.floor((each - p.id.length) / 2);
      gui.text(mid, py + 1, p.id, p === pick ? theme.accent : at.hot ? theme.ink : theme.dim); if (p === pick) gui.text(mid, py + 2, "=".repeat(p.id.length), theme.accent); if (at.clicked) { pick = p; pressed = true; }
    });
    const bx = inLine ? x0 + each * 4 + 1 : x0, small = 9, big = all - (bx - x0) - small;
    button("throw", "THROW IT", `Throw the ${pick.id}`, bx, y, big, true, fling); button("clear", "clear", "Take the old throws away", bx + big, y, small, false, clear);
    gui.end(); return pressed;
  }

  // The numbers on the field are written with the larger characters: every so many metres, and where each came down.
  const mark = () => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((m) => (m / eye.u) * thick >= 60) ?? 2000;
  function signs() {
    const col = (x) => Math.floor((side + ((x - eye.x) / eye.u) * thick - edge) / letters), v = eye.u * aspect, ground = HEAD + Math.floor(((grid.rows + eye.y / v) * thick * aspect) / (letters * 2)), taken = new Set(), ink = gui.theme.ink;
    const put = (x, y, text, bg) => { const from = Math.max(0, Math.min(hud.cols - text.length, col(x) - (text.length >> 1))); for (let c = from - 1; c <= from + text.length; c++) if (taken.has(y * 1000 + c)) return; for (let c = from; c < from + text.length; c++) taken.add(y * 1000 + c); hud.put(from, y, text, ink, bg); };
    for (let m = Math.ceil(eye.x / mark()) * mark(); col(m) < hud.cols - 3; m += mark()) put(m, ground + 1, m ? String(m) : "0 m", TRANSPARENT);
    for (const n of [...throws].reverse()) if (n.down) put(n.far, ground - (n === now ? 3 : 2), short(n.far), look.ground);
  }

  // Everything thrown stays in the picture, also what looped and came down behind the hand: farther away in whole steps, by half as much again.
  function watch() {
    let x = 0, y = HAND + 1.5, least = 0; for (const n of throws) { const at = n.b ? n.b.x : n.rest ? n.rest.x : 0; x = Math.max(x, n.far, at); least = Math.min(least, n.least, at); y = Math.max(y, n.high); }
    const { cols, rows } = grid, fits = (z) => x - least < wide * z * 0.84 && y < (rows * 0.86 - close.h - 2) * ((wide * z) / cols) * aspect; const was = zoom; while (zoom < 200 && !fits(zoom)) zoom *= 1.5; while (zoom > 1 && fits(zoom / 1.5 / 1.05)) zoom = Math.max(1, zoom / 1.5); if (zoom !== was) dirty = true;
    eye.u = (wide * zoom) / cols; eye.x = -Math.round((Math.max(1.6, 8 * eye.u) - least) / eye.u) * eye.u; if (eye.x !== from) { from = eye.x; dirty = true; } eye.y = -Math.max(5, Math.round(rows * 0.14)) * eye.u * aspect;
  }
  // (how high its middle is when it lies on the ground, as it is drawn)
  const onIt = (id, a) => { const s = Math.abs(Math.sin(a)); return id === "ball" ? 0.85 : id === "brick" ? 0.5 * Math.sqrt(1 - s * s) + 0.95 * s : 0.2 + 0.8 * s; };
  function draw(alpha) {
    watch(); drawField(grid, eye, aspect, mark()); const s = sets[pick.id];
    for (const n of throws) if (n !== now) { drawWay(grid, eye, aspect, n.way, n.thing.color, false); if (n.down) drawFlag(grid, eye, aspect, n.far, n.thing.color, 2); }
    drawThrower(grid, eye, aspect, now?.b && now.time < 0.3 ? 0.2 : s.steep * DEG);
    const big = Math.max(eye.u * 6, 0.35);
    if (now) {
      drawWay(grid, eye, aspect, now.way, now.thing.color, true); if (now.down) drawFlag(grid, eye, aspect, now.far, now.thing.color, 4); const at = now.b ? bodies.at(now.b, alpha, seen) : now.rest;
      drawThing(grid, eye, aspect, now.thing.id, at.x, Math.max(at.y, big * onIt(now.thing.id, at.angle)), big, at.angle, now.turned);
    }
    // (from close by: the one in the air, or how the next one will leave the hand)
    const b = now?.b && !now.down ? now.b : null, way = b ? Math.atan2(b.vy, b.vx) : s.steep * DEG; drawClose(grid, aspect, close, b ? now.thing.id : pick.id, b ? seen.angle : way + s.lies * DEG, way, b ? Math.hypot(b.vx, b.vy) : 0, b ? now.time : 0, b ? now.turned : 0);
    picture.draw(grid);
  }
  const loop = createLoop({
    step: bodies.stepTime, maxSteps: 10, update, ...loopOptions,
    render(alpha) { if (!grid) return; const t = clock(); if (dirty || t - said > 200) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); } draw(alpha); },
  });
  fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, sound, sets, fling, clear, detach, get pick() { return pick; }, get now() { return now; }, get throws() { return throws; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; }, get zoom() { return zoom; },
    /** In which character of the picture the last one is. */
    where: () => { const b = now.b || now.rest; return { x: (b.x - eye.x) / eye.u, y: grid.rows - (b.y - eye.y) / (eye.u * aspect) }; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; if (e.key === " " && !e.repeat && e.target === document.body) { e.preventDefault(); app.fling(); } });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready();
  app.loop.start();
}
