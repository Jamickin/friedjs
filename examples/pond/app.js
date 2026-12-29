// Things to drop on mud, into a pond and on grass, and to knock awake again once they have fallen asleep. See "What lies still" and "Water and mud" in the docs of addons/fried-body.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createBodies } from "../../addons/fried-body.js";
import { drawDrops, drawLand, drawThing, drawWater } from "./scene.js";

const look = createLook("scratch"), HEAD = 3, MOST = 40, LEVEL = -0.3, DEEP = 2.6;
/** What there is to drop. `part`: how heavy it is beside as much water. */
export const THINGS = [
  { id: "ball", part: 0.12, of: { radius: 0.42, bounce: 0.6, roll: 0.15 } }, { id: "crate", part: 0.5, of: { radius: 0.4, bounce: 0.15, sides: 4 } },
  { id: "cork", part: 0.25, of: { radius: 0.24, bounce: 0.4, roll: 0.3 } }, { id: "stone", part: 2.4, of: { radius: 0.34, bounce: 0.1, roll: 0.3 } },
];
/** Every slider: its name, from, to, where it starts, the size of a step, how it reads. */
export const SLIDERS = [{ id: "mud", from: 0, to: 12, at: 6, by: 0.5, say: (v) => (v ? `holds ${v} m/s` : "holds none") }, { id: "water", from: 0.2, to: 3, at: 1, by: 0.1, say: (v) => `${v.toFixed(1)} x thick` }];
const SOUNDS = {
  thud: { vol: 0.7, takes: 2, pitch: [0.94, 1.06], gap: 0.06, parts: [{ wave: "sine", freq: 120, to: 48, dur: 0.16 }, { wave: "noise", low: true, freq: 700, to: 160, dur: 0.08, vol: 0.5 }] },
  splash: { vol: 0.5, takes: 2, pitch: [0.9, 1.1], gap: 0.08, parts: [{ wave: "noise", low: true, freq: 1600, to: 400, dur: 0.3 }] },
};

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ sounds: SOUNDS, volume: 0.7, ...soundOptions });
  const set = Object.fromEntries(SLIDERS.map((s) => [s.id, s.at])), eye = { x: 0, y: 0, u: 0.2 }, seen = { x: 0, y: 0, angle: 0 }, drops = Array.from({ length: 60 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, left: 0, color: 0 }));
  let grid = null, hud = null, foot = 9, inLine = false, aspect = 2, wide = 14, from = 4, to = 9.5, dirty = true, said = 0, pick = THINGS[1], nextDrop = 0, side = 0, thick = 4, count = 0;

  // ---- the world: all that fried-body has to be told of mud and water
  const mud = { glue: set.mud, bounce: 0.6, grip: 1.4 }, grass = {}, bed = { bounce: 0.5 }, pond = { water: LEVEL, thick: 1000 };
  const kind = (x) => (x < from ? "mud" : x < to ? "bed" : "grass"), land = { kind, height: (x) => { if (x <= from || x >= to) return 0; const t = (x - from) / (to - from); return -DEEP * Math.min(1, 4 * t * (1 - t) * 1.4); } };
  const bodies = createBodies({ rest: 0.5, ground: { height: land.height, surface: (x) => (x < from ? mud : x < to ? bed : grass) }, place: (x) => (x > from && x < to ? pond : null) });
  /** One of what is picked, at (x, y). Its own mark says what it is. */
  function drop(x, y, thing = pick) {
    if (bodies.list.length >= MOST) bodies.remove(bodies.list[0]); const r = thing.of.radius; dirty = true; count++;
    return bodies.add({ ...thing.of, x: Math.max(r, Math.min(wide - r, x)), y: Math.max(y, land.height(x) + r), angle: (count * 2.4) % 3, mass: thing.part * 1000 * (4 / 3) * Math.PI * r ** 3, float: 1, drag: 0.6, data: { id: thing.id, wet: 0 } });
  }
  const high = () => eye.y + grid.rows * eye.u * aspect;
  function dozen() { for (let i = 0; i < 12; i++) drop(wide * (0.06 + 0.88 * (((i * 5) % 12) + 0.2 + ((count * 7) % 10) * 0.06) / 12), Math.min(high() - 0.6, 4) + (i % 4) * 1.1, THINGS[i % 4]); }
  /** Away from where it was touched, and up. A sleeping one wakes by it: `shove` sees to that. */
  function knock(b, x) { const way = Math.max(-1, Math.min(1, (b.x - x) / b.radius)); bodies.shove(b, b.mass * way * 3.5, b.mass * 8); b.spin -= way * 4; puff(b.x, b.y - b.radius, 5, 0xffffff, 2); sound.play("thud", { volume: 0.5, pitch: 1.4 }); dirty = true; }
  function shake() { bodies.list.forEach((b, i) => bodies.shove(b, b.mass * (((i * 7) % 5) - 2) * 1.2, b.mass * (7 + (i % 3)))); dirty = true; }
  function clear() { for (const b of bodies.list.slice()) bodies.remove(b); dirty = true; }
  function puff(x, y, n, color, fast) { for (let i = 0; i < n; i++) { const p = drops[nextDrop++ % drops.length], a = 0.4 + (i / Math.max(1, n - 1)) * 2.3; Object.assign(p, { x, y, vx: Math.cos(a) * fast * 0.7, vy: Math.sin(a) * fast, left: 0.6, color }); } }
  const wall = { x: 0, y: 0, nx: 1, ny: 0 };

  function update(dt) {
    bodies.step(); bodies.meetAll();
    for (const b of bodies.list) {
      if (b.asleep) continue; const r = b.radius; if ((b.x < r && b.vx < 0) || (b.x > wide - r && b.vx > 0)) { wall.nx = b.x < r ? 1 : -1; wall.x = b.x < r ? r : wide - r; wall.y = b.y; bodies.strike(b, wall); }
      if (b.wet > 0 && !b.data.wet && b.vy < -1.5) { puff(b.x, LEVEL + 0.1, Math.min(14, Math.round(3 + b.radius * 20)), 0xd8f0fa, Math.min(5, 1.5 - b.vy * 0.4)); sound.play("splash", { volume: Math.min(1, b.radius * -b.vy * 0.3), pitch: Math.max(0.6, 0.45 / b.radius) }); }
      b.data.wet = b.wet; if (b.landed > 1.5) sound.play("thud", { volume: Math.min(0.8, b.landed * 0.08), pitch: Math.max(0.5, Math.min(2, (60 / b.mass) ** 0.2)) });
    }
    for (const p of drops) if (p.left > 0) { p.left -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  }

  // ---- how it is laid out
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const was = wide;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    inLine = cols >= 85; foot = inLine ? 6 : 9; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * tall) / 2 / (w > 800 ? 20000 : 9000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(tall / (cw * 2))); if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; side = (w - c * cw) / 2; thick = cw; put(canvas, side, down);
    // The strip is as wide as the page: 10 m on a phone, more on a big screen, and mud, pond and grass get their share of it. It wakes everybody, as the ground has moved.
    wide = Math.max(10, Math.min(26, (w / tall) * 8.5)); from = wide * 0.3; to = wide * 0.7; eye.u = wide / c; eye.x = 0; eye.y = -DEEP - Math.max(3 * eye.u * aspect, 0.5); if (wide !== was) { for (const b of bodies.list) bodies.place(b, (b.x * wide) / was, Math.max(b.y, land.height((b.x * wide) / was) + b.radius)); bodies.wake(); } dirty = true;
  }
  const boxOf = (k) => { if (inLine) { const all = Math.min(hud.cols, 130), x0 = Math.floor((hud.cols - all) / 2) + 42, w = Math.floor((all - 42) / 2); return { x: x0 + k * w, y: hud.rows - foot, w: w - 1 }; } const w = Math.floor(hud.cols / 2); return { x: k * w, y: hud.rows - foot + 3, w: w - 1 }; };
  function sliderAt(x, y) { for (let k = 0; k < SLIDERS.length; k++) { const b = boxOf(k); if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + 3) return k; } return -1; }
  const tOf = (s, v) => (v - s.from) / (s.to - s.from), vOf = (s, t) => Math.round((s.from + (s.to - s.from) * Math.max(0, Math.min(1, t))) / s.by) * s.by;
  /** The mud and the water are other ones now, so who sleeps on them has to look again: `wake()`. */
  function change(s, v) { v = Math.round(v * 1000) / 1000; if (v === set[s.id]) return; set[s.id] = v; mud.glue = set.mud; pond.thick = set.water * 1000; bodies.wake(); dirty = true; }
  function slide(k, x) { const b = boxOf(k), s = SLIDERS[k]; change(s, vOf(s, (x - b.x - 1.5) / (b.w - 4))); }
  /** Which character of the words is over a place in the world, and the other way round for a tap. */
  function cell(x, y) { const uw = parseFloat(over.style.width) / hud.cols, px = (x / eye.u) * thick + side - (parseFloat(over.style.left) || 0), py = (grid.rows - (y - eye.y) / (eye.u * aspect)) * thick * aspect; return { x: Math.floor(px / uw), y: HEAD + Math.floor(py / (uw * 2)) }; }
  function spot(x, y) { const uw = parseFloat(over.style.width) / hud.cols, px = (parseFloat(over.style.left) || 0) + x * uw, py = (y - HEAD) * uw * 2; return { x: ((px - side) / thick) * eye.u, y: eye.y + (grid.rows - py / (thick * aspect)) * eye.u * aspect }; }
  function touch(x, y) {
    const p = spot(x, y); let best = null, least = Infinity; for (const b of bodies.list) { const d = Math.hypot(b.x - p.x, b.y - p.y) - b.radius; if (d < least) { least = d; best = b; } }
    if (best && least < 0.25) knock(best, p.x); else if (p.y > land.height(p.x)) drop(p.x, p.y);
  }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), dragPx: (button, press) => (press.data >= 0 ? 1 : 12),
    onDown(p, press) { press.data = sliderAt(p.x, p.y); if (press.data >= 0) slide(press.data, p.x); },
    onDrag(p, press) { if (press.data >= 0) slide(press.data, p.x); },
    onTap(p, press) { if (press.data >= 0) return; const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return touch(p.x, p.y); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, n = bodies.list.length, z = bodies.list.filter((b) => b.asleep).length; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); for (const b of bodies.list) if (b.asleep) { const at = cell(b.x, b.y + b.radius); hud.set(at.x, at.y - 1, "z", 0xffffff, TRANSPARENT); }
    hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground); gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink); gui.text(1, 0, `${n} ${n === 1 ? "thing" : "things"}, ${z} asleep`, theme.accent); gui.text(1, 1, n ? `${n - z} being worked out` : "nothing to work out", theme.ink); gui.text(1, 2, n ? "tap one to knock it awake" : "tap the sky to drop one", theme.dim);
    const loud = sound.on ? "sound on" : "sound off", quiet = gui.region("sound", cols - 11, 0, 11, HEAD, { label: loud }); right(1, loud, quiet.hot ? theme.ink : theme.dim); if (quiet.clicked) { sound.set({ on: !sound.on }); pressed = true; }
    SLIDERS.forEach((s, k) => {
      const at = boxOf(k), v = tOf(s, set[s.id]), text = s.say(set[s.id]), w = at.w - 2, on = Math.round(v * (w - 1)), short = at.w - 3 < s.id.length + text.length; gui.text(at.x + 1, at.y, s.id, theme.dim); gui.text(at.x + at.w - 1 - (short ? text.split(" ").slice(0, 2).join(" ") : text).length, at.y, short ? text.split(" ").slice(0, 2).join(" ") : text, theme.ink);
      const field = gui.region(s.id, at.x + 1, at.y + 1, w, 1, { label: `${s.id}, ${text}`, role: "slider", now: Math.round(v * 100), most: 100, taps: false }); for (let i = 0; i < w; i++) hud.set(at.x + 1 + i, at.y + 1, i === on ? "█" : i < on ? "=" : "-", i === on ? theme.accent : i < on ? theme.ink : theme.dim, look.ground);
      if (field.wheel || field.turns) { change(s, vOf(s, v - Math.sign(field.wheel) * 0.05)); pressed = true; }
    });
    const button = (id, name, label, x, y, w, lit, go) => { w--; const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+"; hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, lit ? theme.accent : theme.ink); if (at.clicked) { go(); pressed = true; } };
    const all = Math.min(cols - 1, 130), x0 = Math.floor((cols - all) / 2), each = inLine ? 10 : Math.floor(Math.min(cols, 60) / 4), px = inLine ? x0 : Math.floor((cols - each * 4) / 2), py = rows - foot;
    THINGS.forEach((p, i) => { const x = px + i * each, at = gui.region("pick-" + p.id, x, py, each, 3, { label: `Drop a ${p.id}`, on: p === pick }), mid = x + Math.floor((each - p.id.length) / 2); gui.text(mid, py + 1, p.id, p === pick ? theme.accent : at.hot ? theme.ink : theme.dim); if (p === pick) gui.text(mid, py + 2, "=".repeat(p.id.length), theme.accent); if (at.clicked) { pick = p; pressed = true; } });
    const small = 9, big = all - 2 * small; button("dozen", "DROP 12", "Drop a dozen, some of each", x0, rows - 3, big, true, dozen); button("shake", "shake", "Shake them all awake", x0 + big, rows - 3, small, false, shake); button("clear", "clear", "Take them all away", x0 + big + small, rows - 3, small, false, clear);
    gui.end(); return pressed;
  }
  function draw(alpha) {
    drawLand(grid, eye, aspect, land); for (const b of bodies.list) { bodies.at(b, alpha, seen); drawThing(grid, eye, aspect, b.data.id, seen.x, seen.y, b.radius, seen.angle, b.asleep); }
    drawWater(grid, eye, aspect, land, LEVEL, bodies.time, set.water); drawDrops(grid, eye, aspect, drops); picture.draw(grid);
  }
  const loop = createLoop({ step: bodies.stepTime, maxSteps: 10, update, ...loopOptions, render(alpha) { if (!grid) return; const t = clock(); if (dirty || t - said > 200) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); } draw(alpha); } });
  fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, sound, set, drop, dozen, change, knock, shake, clear, detach, land, get wide() { return wide; }, get pick() { return pick; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; }, eye };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; if (e.key === " " && !e.repeat && e.target === document.body) { e.preventDefault(); app.dozen(); } });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready();
  app.loop.start();
}
