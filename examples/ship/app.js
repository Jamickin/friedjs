// A ship to shoot holes in, load, blow up and watch go down; and what is lighter than water comes up again and goes with the current.
// Four modules, each of which would do without the others: fried-solid (corners), fried-float (the water), fried-break (cracks), fried-current (where it goes).
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop, IMPACTS } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createFoley, FOLEY } from "../../addons/fried-foley.js";
import { createSolids } from "../../addons/fried-solid.js";
import { createFloat } from "../../addons/fried-float.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createCurrent } from "../../addons/fried-current.js";
import { BALL, CARGO, shipParts, shipRooms } from "./ship.js";
import { drawBits, drawBody, drawSea } from "./scene.js";

const look = createLook("scratch"), HEAD = 3, BED = -9, MOST = 70, FOAM = 0xcfeaea;
/** What a tap in the picture does. */
export const TOOLS = { cannon: "tap her: the ball goes there", powder: "tap: a keg goes off there", load: "tap over her: it goes on board" };
export const FLOWS = ["still", "right", "left", "whirl"], WAVES = ["calm", "swell", "storm"];
const HEIGHT = { calm: 0.04, swell: 0.3, storm: 0.85 };

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi({ ...look.ui, select: look.ground }), sound = createSound({ sounds: { ...FOLEY }, volume: 0.7, ...soundOptions }), foley = createFoley(sound, { heavy: 3000, fast: 50, big: 3 });
  const bed = (x) => BED + 0.5 * Math.sin(x * 0.35) + 0.2 * Math.sin(x * 1.1), current = createCurrent({ bed, top: 0 }), seen = { x: 0, y: 0, angle: 0 }, way = { x: 0, y: 0 }, eye = { x: -8, y: -11, u: 0.16, v: 0.32 };
  let grid = null, hud = null, foot = 9, across = 3, tool = "cannon", flowing = "still", waving = "swell", pumping = false, whole = 1, holes = 0, high = HEIGHT.swell, cargo = 0, stepped = true, dirty = true, drawn = -1e9, time = 0, says = "", ship = null, seed = 1, told = "", shots = 0;
  const /** @type {any[]} */ foam = [], /** @type {any[]} */ bits = [];

  // ---- the sea: two waves on each other, and under them the water goes round in circles, as it does
  const WAVE = [{ k: 0.62, w: 2.47, a: 0.75 }, { k: 1.15, w: 3.36, a: 0.25 }];                // (w² = 9.81 k: long ones are faster)
  const level = (x) => { let y = 0; for (const q of WAVE) y += high * q.a * Math.sin(q.k * x - q.w * time); return y; };
  const flow = (x, y, out) => { current.at(x, y, out); for (const q of WAVE) { const s = high * q.a * q.w * Math.exp(q.k * Math.min(0, y)); out.x += s * Math.sin(q.k * x - q.w * time); out.y -= s * Math.cos(q.k * x - q.w * time); } return out; };
  let solids, sea, breaks;

  function newShip() {
    solids = createSolids({ ground: { height: bed } }); sea = createFloat({ level, flow }); breaks = createBreaks(solids, { seed: seed++, hole: 0.8 }); solids.meet = (a, b, at) => { const light = (o, s) => s && s.kind === "sail" && o && o.data.kind !== "ball"; return light(b, at.partA) || light(a, at.partB) ? false : breaks.meet(a, b, at); };        // (a sail gives way to a crate)
    ship = solids.add({ y: 0.45, shapes: shipParts(), rooms: shipRooms(), data: { kind: "ship" } }); breaks.frame(ship); whole = ship.mass; holes = 0; pumping = false; bits.length = 0; told = ""; shots = 0; says = TOOLS[tool]; eye.x = -eye.u * (grid ? grid.cols : 90) * 0.5; dirty = true;
  }
  function setFlow(name) {
    flowing = name; for (const p of [...current.parts]) current.remove(p);
    if (name === "right" || name === "left") current.add({ kind: "stream", flowX: name === "right" ? 1.3 : -1.3 });
    if (name === "whirl") current.add({ kind: "swirl", x: ship.x + 2, y: -4, speed: 3.2, radius: 1.8, pull: 0.6, reach: 9 });
    says = { still: "no current", right: "current: 1.3 metres a second", left: "current: 1.3 metres a second", whirl: "a whirl under her, 3 m/s" }[name]; dirty = true;
  }

  function splinters(x, y, n, speed) { for (let i = 0; i < n; i++) { const a = (i * 2.399963) % 6.283185, s = speed * (0.4 + ((i * 37) % 100) / 100); bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 2, left: 0.5 + ((i * 53) % 90) / 100, ch: [39, 44, 45, 92][i % 4], color: [0xd9a566, 0xf2d6a2, 0x8a5a2c][i % 3] }); } }
  function spray(x, n, speed) { for (let i = 0; i < n; i++) bits.push({ x: x + ((i * 29) % 10) / 12 - 0.4, y: level(x) + 0.1, vx: (((i * 41) % 20) / 10 - 1) * speed * 0.4, vy: speed * (0.4 + ((i * 17) % 10) / 14), left: 1, ch: [39, 46, 176][i % 3], color: 0xf2ffff, drop: true }); }

  const gaps = () => (ship.rooms || []).reduce((n, q) => n + q.gaps.length, 0);
  /** A tap in the picture, at a place in the world. */
  function use(x, y) {
    if (tool === "cannon") {
      // From the side she is not on, a little above the sea, in a straight line for where it was tapped.
      const x0 = eye.x - 1, from = Math.max(level(x0) + 1.2, y + 0.4), dx = x - x0, dy = y - from, L = Math.hypot(dx, dy) || 1; if (dx < 2) { says = "further to the right, please"; dirty = true; return; }
      solids.add({ ...BALL, x: x0, y: from, vx: (dx / L) * BALL.speed, vy: (dy / L) * BALL.speed + (9.81 * L) / (2 * BALL.speed), data: { kind: "ball" }, shapes: undefined }); shots++; foley.thud({ weight: 2000, speed: 40 });
    } else if (tool === "powder") {
      const hit = solids.list.filter((b) => b.data?.kind !== "ball" && Math.hypot(b.x - x, b.y - y) < b.radius + 1.2), before = solids.list.length; splinters(x, y, 40, 9); if (level(x) > y - 1) spray(x, 24, 9); foley.hit({ weight: 3000, speed: 50 }); loop.impact(IMPACTS.heavy);
      for (const b of hit) for (const p of breaks.hit(b, { x, y, energy: 260000, reach: 1.3 }) || [b]) {
        // Everything near gets its push, the nearer the harder.
        const dx = p.x - x, dy = p.y - y, d = Math.max(0.5, Math.hypot(dx, dy)); if (d > 5) continue; const j = Math.min(1500 / d, p.mass * 6); solids.shove(p, (dx / d) * j, (dy / d) * j + j * 0.3, p.x + dy * 0.05, p.y - dx * 0.05);
      }
      says = solids.list.length > before ? `${solids.list.length - before} new pieces` : hit.length ? "she held" : "nothing was near"; dirty = true;
    } else {
      // Let down and not thrown in: from just over whatever lies there. (From high up a chest of gold goes through her deck.)
      const c = CARGO[cargo], under = {}; let on = 9; while (solids.ray(x, on, x, level(x), under) && under.part.kind === "sail") on = under.y - 0.01; on = under.part ? under.y : level(x);
      solids.add({ ...c, x, y: on + 0.55, data: { kind: c.kind }, kind: undefined }); says = c.says; cargo = (cargo + 1) % CARGO.length; dirty = true;
    }
    tidy();
  }
  // No more than a phone can carry: the oldest on the bottom goes first, and what drifted far away.
  function tidy() { for (const b of [...solids.list]) if (b !== ship && Math.abs(b.x - ship.x) > 60) solids.remove(b); while (solids.list.length > MOST) { const b = solids.list.find((o) => o !== ship && (o.asleep || o.data?.kind === "ball")) || solids.list.find((o) => o !== ship); solids.remove(b); } }

  function update(dt) {
    time += dt; high += (HEIGHT[waving] - high) * Math.min(1, dt * 0.8); current.step(dt); sea.push(solids.list, dt);
    solids.step((a, b, at) => { if (at.hard > 1.5 && at.kick > 30) { foley.thud({ weight: Math.min(3000, at.kick * 2), speed: Math.min(50, at.hard * 5), volume: 0.5 }); } });
    breaks.step((pieces, at) => { splinters(at.x, at.y, 12, 6); foley.hit({ weight: 1600, speed: Math.min(50, 14 + at.hard) }); if (at.hard > 25) loop.impact(IMPACTS.light); const now = gaps(); if (now > holes) says = "a hole: the sea comes in"; holes = now; dirty = true; });
    if (solids.list.length > MOST) tidy();        // (a storm breaks things too)
    for (const b of solids.list) { if (b.wet > 0 && !(b.wasWet > 0) && b.vy < -2) { spray(b.x, Math.min(20, 4 + b.radius * 8), Math.min(7, -b.vy * 0.8)); foley.splash({ size: Math.min(3, b.radius * 2), speed: Math.min(50, -b.vy * 5) }); } }
    for (let i = bits.length - 1; i >= 0; i--) { const p = bits[i]; p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.left -= dt; if (p.left <= 0 || (p.drop && p.vy < 0 && p.y < level(p.x))) { bits[i] = bits[bits.length - 1]; bits.pop(); } }
    if (pumping) for (const q of ship.rooms || []) q.water = Math.max(0, q.water - 0.35 * dt);
    // Foam, to see the water go: each bit lives for a while and comes up somewhere else.
    if (grid) { while (foam.length < 70) foam.push({ x: 0, y: 0, left: 0, n: foam.length }); for (const p of foam) { p.left -= dt; if (p.left <= 0) { p.n = (p.n * 7 + 13) % 997; p.x = eye.x + ((p.n * 0.618034) % 1) * grid.cols * eye.u; p.y = -0.4 + ((p.n * 0.414214) % 1) * (BED + 1); p.left = 1.5 + (p.n % 5) * 0.5; p.color = FOAM; } const w = current.at(p.x, p.y, way), a = Math.abs(w.x), b = Math.abs(w.y); p.ch = a + b < 0.25 ? 183 : a > 2.2 * b ? 45 : b > 2.2 * a ? 124 : w.x * w.y > 0 ? 47 : 92; p.color = a + b < 0.25 ? 0x6fb0bd : FOAM; } if (flowing !== "still") current.drift(foam, dt); }
    const down = ship.mass < whole * 0.55 ? "she's in pieces" : ship.y1 < level(ship.x) - 0.2 ? "she's gone down" : ship.inside > 14000 ? "she's going down" : ship.inside > 6000 ? "one room full: she still swims" : ""; if (down && down !== told) { says = told = down; dirty = true; }
  }

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    across = cols >= 110 ? 9 : cols >= 56 ? 5 : 3; foot = Math.ceil(9 / across) * 3; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(3.6, Math.sqrt((w * tall) / 2 / (w > 800 ? 17000 : 8000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(tall / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, down + r * cw * 2 - (rows - foot) * uw * 2)}px 0)`;        // (nothing of it beside the buttons)
    // Wide enough for the ship, and tall enough for her mast and the bottom of the sea.
    const ratio = picture.cell ? picture.cell.h / picture.cell.w : 2, u = Math.max(12.5 / c, (w > h ? 13 : 17.4) / (r * ratio)), mid = eye.x + eye.u * (c / 2); eye.u = u; eye.v = u * ratio; eye.x = (ship ? mid : 0) - (u * c) / 2; eye.y = depth(0); if (ship) eye.x = ship.x - (u * c) / 2; dirty = true; drawn = -1e9;
  }

  // How deep the eye goes: the whole sea where there is room for it, and after her where there isn't.
  const depth = (slack) => { const tall = grid.rows * eye.v, top = Math.max(-10.4, 7.6 - tall), to = Math.max(-10.4, Math.min(top, (ship ? ship.y : 0) - tall * 0.3)); return Math.abs(to - eye.y) > slack * tall ? to : eye.y; };

  const ptr = createPointer({ ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), onTap(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y); if (y < HEAD || y >= hud.rows - foot) { const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; return; }
    use(eye.x + (p.x / hud.cols) * grid.cols * eye.u, eye.y + (1 - (p.y - HEAD) / (hud.rows - foot - HEAD)) * grid.rows * eye.v);
  } });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, all = Math.min(cols - 2, 128); let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink), { up, of } = count();
    gui.text(1, 0, `afloat ${up} of ${of}`, theme.accent); right(0, `in her ${((ship.inside || 0) / 1000).toFixed(1)} t`, ship.inside > 100 ? theme.accent : theme.dim); gui.text(1, 1, says, theme.ink);
    const w = Math.floor((all + 1) / across), x0 = Math.floor((cols - across * w + 1) / 2), y0 = rows - foot, button = (id, text, k, on, go, label) => { if (gui.button(id, x0 + (k % across) * w, y0 + Math.floor(k / across) * 3, text, { w: w - 1, h: 3, box: true, on, edge: theme.dim, label })) { go(); pressed = true; } };
    Object.keys(TOOLS).forEach((t, i) => button(t, t, i, tool === t, () => { tool = t; says = t === "load" ? `next: ${CARGO[cargo].kind}` : TOOLS[t]; }, TOOLS[t]));
    button("flow", flowing === "still" ? "current" : flowing, 3, flowing !== "still", () => setFlow(FLOWS[(FLOWS.indexOf(flowing) + 1) % FLOWS.length]), `Current: ${flowing}`);
    button("waves", waving, 4, waving !== "calm", () => { waving = WAVES[(WAVES.indexOf(waving) + 1) % WAVES.length]; says = { calm: "the sea lies down", swell: "a swell", storm: "a storm comes up" }[waving]; }, `Waves: ${waving}`);
    button("pump", "pump", 5, pumping, () => { pumping = !pumping; says = pumping ? "a third of a ton a second a room" : "the pump stands still"; }, `The pump is ${pumping ? "on" : "off"}`);
    button("new", "new ship", 6, false, newShip, "A new ship");
    button("steps", stepped ? "8-bit" : "smooth", 7, stepped, () => { stepped = !stepped; }, stepped ? "Fifteen pictures a second" : "As many pictures as the screen can");
    button("sound", sound.on ? "sound" : "no sound", 8, sound.on, () => { sound.set({ on: !sound.on }); }, sound.on ? "Sound on" : "Sound off");
    gui.end(); return pressed;
  }
  function count() { let up = 0, of = 0; for (const b of solids.list) { if (b.data?.kind === "ball") continue; of++; if (b.y1 > level(b.x) - 0.15) up++; } return { up, of }; }

  function draw(alpha) {
    // The eye goes along with her, by whole characters.
    const mid = ship.x - eye.x - (grid.cols * eye.u) / 2, slack = grid.cols * eye.u * 0.12; if (Math.abs(mid) > slack) eye.x += Math.trunc((mid - Math.sign(mid) * slack) / eye.u) * eye.u;
    const to = depth(0.12); if (to !== eye.y) eye.y += Math.sign(to - eye.y) * eye.v;
    drawSea(grid, eye, level, bed, time); drawBits(grid, eye, foam);
    for (const b of solids.list) if (b !== ship) drawBody(grid, eye, b, solids.at(b, alpha, seen), level); drawBody(grid, eye, ship, solids.at(ship, alpha, seen), level);
    drawBits(grid, eye, bits); picture.draw(grid);
  }
  let counted = "";
  const loop = createLoop({
    step: 1 / 60, maxSteps: 5, update, ...loopOptions,
    render(alpha) {
      if (!grid) return; const t = clock(); foley.time = loop.pace; if (!stepped || t - drawn >= 1000 / 15 - 1) { draw(stepped ? 1 : alpha); drawn = t; const { up, of } = count(), now = `${up} ${of} ${((ship.inside || 0) / 100).toFixed(0)}`; if (now !== counted) { counted = now; dirty = true; } }
      if (dirty) { dirty = false; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  newShip(); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, use, newShip, setFlow, detach, current, level, eye, sound, setTool: (t) => { tool = t; dirty = true; }, setWaves: (w) => { waving = w; }, get solids() { return solids; }, get breaks() { return breaks; }, get sea() { return sea; }, get ship() { return ship; }, get grid() { return grid; }, get hud() { return hud; }, get says() { return says; }, count };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready(); app.loop.start(); /** @type {any} */ (window).app = app;
}
