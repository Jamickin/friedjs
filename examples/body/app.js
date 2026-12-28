// One thing to hit, five things to hit it with, over seven kinds of ground: a slider for each part of what they are made of. See addons/fried-body.js.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createBodies, HITTERS } from "../../addons/fried-body.js";
import { drawBall, drawBoot, drawCar, drawDust, drawLand, drawSwung } from "./scene.js";
import { height, place, surface, zoneAt } from "./land.js";

const look = createLook("scratch"), HEAD = 3, SMALL_ONES = 35, ORANGE = 0xf0843c, IRON = 0x3a3f46, OTHERS = [0x4fb286, 0xe2c044, 0x5aa9d6, 0xd9645a], WINDUP = 0.14, BACK = 2.4;
const one = (v) => v.toFixed(1), share = (v) => Math.round(v * 100) + "%", short = (v) => (v < 9.95 ? one(v) : String(Math.round(v))), kilos = (v) => (v < 999.5 ? short(v) + " kg" : one(v / 1000) + " t");
/** What it can be hit with: fried-body's own, by the names on the buttons. */
export const PICKS = [{ id: "bat", of: HITTERS.bat }, { id: "hammer", of: HITTERS.hammer }, { id: "boot", of: HITTERS.boot }, { id: "cannon", of: HITTERS.cannonball }, { id: "car", of: HITTERS.car }];
/** Every slider: its name, from, to, where it starts, how it reads; `times`: it goes up by times and not by plus. The first two are the hitter's and go by its name. */
export const SLIDERS = [
  { id: "heft", from: 0.2, to: 5000, at: 1, times: true, say: kilos }, { id: "fast", from: 2, to: 500, at: 33, times: true, say: (v) => short(v) + " m/s" },
  { id: "weight", from: 0.5, to: 2000, at: 4, times: true, say: kilos }, { id: "size", from: 0.2, to: 1.5, at: 0.5, say: (v) => one(v * 2) + " m" },
  { id: "bounce", from: 0, to: 1, at: 0.6, say: share }, { id: "squish", from: 0, to: 1, at: 0.7, say: share },
  { id: "grip", from: 0, to: 1.5, at: 0.5, say: share }, { id: "stick", from: 0, to: 8, at: 0, say: one },
  { id: "lift", from: 0, to: 2, at: 0, say: one }, { id: "spin", from: -1, to: 1, at: 0.2, say: (v) => (Math.abs(v) < 0.05 ? "none" : (v < 0 ? "-" : "") + share(Math.abs(v))) },
];
const tOf = (s, v) => (s.times ? Math.log(v / s.from) / Math.log(s.to / s.from) : (v - s.from) / (s.to - s.from)), vOf = (s, t) => (t <= 0 ? s.from : t >= 1 ? s.to : s.times ? s.from * (s.to / s.from) ** t : s.from + (s.to - s.from) * t);
const NARROW = [0, 2, 1, 3, 4, 5, 6, 7, 8, 9];          // two next to each other: the hitter's on the left, the thing's on the right
const SOUNDS = {
  thud: { vol: 1, takes: 2, pitch: [0.94, 1.06], gap: 0.05, parts: [{ wave: "sine", freq: 120, to: 48, dur: 0.22 }, { wave: "noise", low: true, freq: 700, to: 160, dur: 0.1, vol: 0.5 }] },
  crack: { vol: 0.7, takes: 2, pitch: [0.94, 1.06], parts: [{ wave: "noise", freq: 1900, dur: 0.035 }, { wave: "triangle", freq: 330, to: 170, dur: 0.07, vol: 0.8 }] },
};

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), sound = createSound({ sounds: SOUNDS, volume: 0.7, ...soundOptions }), bodies = createBodies({ ground: { height, surface }, place }), set = Object.fromEntries(SLIDERS.map((s) => [s.id, s.at]));
  let grid = null, hud = null, foot = 15, across = 2, shown = [], part = 0, inLine = false, turns = false, aspect = 2, zoom = 1, wide = 6.5, best = 0, dirty = true, said = 0;
  const eye = { x: 0, y: 0, u: 0.2 }, seen = { x: 0, y: 0 }, /** @type {any[]} */ spots = [], dust = Array.from({ length: 70 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, left: 0, color: 0 })), cost = { ms: 0, sum: 0, steps: 0 };
  /** @type {any[]} */ let mine = [], crowd = [];
  let nextDust = 0, pick = PICKS[0], /** @type {any} */ hitter = null, hold = 0, shake = 0, shakes = 0, after = "";

  // What the sliders say, for a piece with so much of it. This is all an upgrade is. (A heavy one sways slower.)
  function make(b, much, color) {
    b.mass = set.weight * much; b.radius = set.size * Math.sqrt(much); b.bounce = set.bounce; b.grip = set.grip; b.stick = set.stick; b.drag = 0.25;
    b.soft = set.squish > 0 ? 1 : 0; b.wobble = (1.6 + 9 * (1 - set.squish) ** 2) * Math.min(1.5, (4 / b.mass) ** 0.12); b.lift = set.lift; b.curl = 0.3;
    let s = spots.find((o) => o.b === b); if (!s) spots.push((s = { b, much, color })); s.much = much;
  }
  const remake = () => { for (const s of spots) make(s.b, s.much, s.color); };
  function start() { for (const b of bodies.list.slice()) bodies.remove(b); spots.length = 0; crowd = []; hitter = null; hold = shake = 0; after = ""; const b = bodies.add({ x: 4, y: set.size }); mine = [b]; make(b, 1, ORANGE); zoom = 1; eye.x = -2; eye.y = -3; dirty = true; }
  function choose(p) { if (hitter?.b) bodies.remove(hitter.b); hitter = null; pick = p; set.heft = p.of.mass; set.fast = p.of.speed ?? p.of.vx; after = ""; dirty = true; }

  // ---- the blow
  /** A bat or a hammer is swung, `hit`; the others are bodies that `meet` it. How big each is goes with its weight. */
  function hit() {
    if (hitter && !(hitter.done > 0.4)) return;
    if (hitter?.b) bodies.remove(hitter.b);
    const b = mine[0], k = Math.cbrt(set.heft / pick.of.mass); dirty = true;
    hitter = { id: pick.id, k, time: 0, done: 0, touched: false, was: set.fast };
    if (pick.of.length) { Object.assign(hitter, { long: pick.of.length * k, sweet: pick.of.sweet * k, turned: -BACK, rate: BACK / WINDUP }); aim(b); return; }
    const r = Math.min(3, pick.of.radius * k), car = pick.id === "car", run = car ? Math.min(12, Math.max(4, set.fast * 0.4)) : pick.id === "boot" ? 1.2 : 7, x = b.x - b.radius - r - run;
    hitter.b = bodies.add({ ...pick.of, mass: set.heft, radius: r, x, y: car ? height(x) + r : lowAt(b, r), vx: set.fast, ...(pick.of.forceX && { forceX: 0 }) });
    if (pick.id === "cannon") { puff(x, hitter.b.y, 12, 0xe8e4da, 5); sound.play("thud", { pitch: 1.3, volume: 0.6 }); }
  }
  const lowAt = (b, r) => Math.max(height(b.x) + r, b.y - 0.5 * (b.radius + r));       // (a little under its middle, so that it goes up)
  function aim(b) {
    const up = b.y - b.radius > height(b.x) + 0.3 ? 0.9 : 0.75, tilt = set.spin * 0.7, fx = 1 - tilt * 0.3, fy = up + tilt, l = Math.hypot(1, up), f = Math.hypot(fx, fy);
    Object.assign(hitter, { dx: 1 / l, dy: up / l, fx: fx / f, fy: fy / f });
  }
  function strike() {
    const b = mine[0], h = hitter, out = {}; aim(b); h.touched = true;
    const gained = bodies.hit(b, { ...pick.of, mass: set.heft, length: h.long, sweet: h.sweet }, { speed: set.fast, dirX: h.dx, dirY: h.dy, faceX: h.fx, faceY: h.fy }, out);
    if (!gained) { after = `${h.id} missed: it was slower`; return; }
    bodies.dent(b, -out.hard * (b.mass / (b.mass + set.heft)), h.fx, h.fy);             // (something light doesn't squash something heavy as a wall would)
    h.rate *= Math.max(-1, Math.min(1, out.speed / set.fast)); blow(b, out.kick, b.x - h.fx * b.radius, b.y - h.fy * b.radius); tell(out.speed, b);
  }
  const tell = (v, b) => { after = `after: ${hitter.id} ${v < -0.05 ? "back " : ""}${short(Math.abs(v))}, it ${short(Math.hypot(b.vx, b.vy))} m/s`; dirty = true; };
  /** What a blow looks and sounds like goes by its kick (N·s): the picture stands still for a moment, the screen jumps by a character. The sums know nothing of it. */
  function blow(b, kick, x, y) {
    const much = Math.log10(1 + kick); hold = Math.min(0.13, 0.03 * much); jolt(kick > 900 ? 2 : kick > 90 ? 1 : 0); puff(x, y, Math.round(4 + 5 * much), 0xffffff, 2 + much * 1.5);
    sound.play("crack", { volume: Math.min(1, 0.3 + much * 0.2), pitch: Math.max(0.4, 1.5 - much * 0.3) }); sound.play("thud", { volume: Math.min(1, much * 0.3), pitch: deep(b.mass) });
  }
  const deep = (kg) => Math.max(0.4, Math.min(2, (12 / kg) ** 0.25)), jolt = (n) => { if (n > shakes || shake <= 0) { shakes = n; shake = n ? 0.08 + 0.05 * n : 0; } };
  /** After every step: the hitter goes on, and whoever met whom. */
  function carry(dt) {
    const h = hitter, b = mine[0]; bodies.meetAll(met); if (!h) return;
    h.time += dt; if (h.touched) h.done += dt;
    if (!h.b) {
      h.turned += h.rate * dt; if (!h.touched) { if (h.turned >= 0) { h.turned = 0; strike(); } } else { h.rate -= h.rate * 5 * dt; if (h.done > 0.6) hitter = null; }
      return;
    }
    if (h.id !== "car" && !h.touched) { h.b.y = lowAt(b, h.b.radius); h.b.vy = 0; if (h.b.vx < b.vx + 0.5 || h.time > 1.5) { after = `${h.id} too slow to catch it`; bodies.remove(h.b); hitter = null; dirty = true; return; } }
    if (h.id === "boot" && h.touched) {                                                    // the leg goes on pushing for as long as it reaches, and is drawn back
      h.b.vy = 0; h.b.y = h.y; if (h.b.x < h.x + 0.5 && h.b.vx > 0.3 && h.done < 0.4) { h.b.forceX = pick.of.forceX ?? 0; if (Math.abs(h.b.x + h.b.radius + b.radius - b.x) < b.radius * 0.6) tell(h.b.vx, b); } else { h.back = { x: h.b.x, y: h.b.y, r: h.b.radius, left: 0.25 }; bodies.remove(h.b); h.b = null; h.long = 0; h.rate = 0; h.turned = 0; }
    }
    if (h.b && h.id === "car" && h.done > 0.5) h.b.grip = 0.45;                               // somebody has seen it, and brakes
    if (h.b && h.time > 6 && Math.abs(h.b.x - b.x) > 40) { bodies.remove(h.b); hitter = null; }
  }
  function met(p, q, at) {
    const h = hitter, own = h?.b === p ? q : h?.b === q ? p : null;
    if (own && mine.includes(own) && !h.touched) { h.touched = true; h.x = h.b.x; h.y = h.b.y; blow(own, at.kick, at.x, at.y); tell(h.b.vx, own); }
    else if (at.hard > 2) sound.play("thud", { volume: Math.min(0.5, at.kick * 0.01), pitch: deep(Math.min(p.mass, q.mass)) });
  }

  function splitUp() {
    if (mine.length >= 4) { while (mine.length > 1) { const b = mine.pop(); bodies.join(mine[0], b); drop(b); } make(mine[0], 1, ORANGE); }
    else for (const b of mine.slice()) { const s = spots.find((o) => o.b === b), c = bodies.split(b, { apart: 5, dirX: 0.6, dirY: 1 }); mine.push(c); make(b, s.much / 2, s.color); make(c, s.much / 2, ORANGE); }
    dirty = true;
  }
  const drop = (b) => { const i = spots.findIndex((o) => o.b === b); if (i >= 0) spots.splice(i, 1); };
  function many() {
    if (crowd.length) { for (const b of crowd) { bodies.remove(b); drop(b); } crowd = []; }
    else for (let i = 0; i < SMALL_ONES; i++) { const b = bodies.add({ x: mine[0].x - 4 + ((i * 7) % 17) * 0.5, y: Math.max(height(mine[0].x), 0) + 4 + i * 0.4, vx: ((i * 5) % 7) - 3 }); crowd.push(b); make(b, 0.2 + ((i * 3) % 5) * 0.05, OTHERS[i % 4]); }
    Object.assign(cost, { ms: 0, sum: 0, steps: 0 }); after = ""; dirty = true;
  }
  function puff(x, y, n, color, fast) { for (let i = 0; i < n; i++) { const p = dust[nextDust++ % dust.length], a = (i / n) * 3.1 + 0.05; p.x = x; p.y = y; p.vx = Math.cos(a) * fast; p.vy = Math.sin(a) * fast * 0.8; p.left = 0.5; p.color = color; } }

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    // Ten sliders: in one row, two or three on a big screen, five on a tall phone. On a short one two rows stay and the third shows the rest by turns.
    across = cols >= 176 ? 10 : cols >= 85 ? 5 : cols >= 66 ? 4 : 2; inLine = cols >= 85; turns = across === 2 && rows < 48; if (!turns) part = 0; arrange();
    foot = 3 * Math.ceil((turns ? 6 : SLIDERS.length) / across) + (inLine ? 3 : 6); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    // The picture: finer, about nine thousand characters on a phone and more on a big screen.
    const down = HEAD * uw * 2, high = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * high) / 2 / (w > 800 ? 22000 : 9000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(high / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    picture.resize(c, r, c * cw, r * cw * 2, dpr); aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; put(canvas, (w - c * cw) / 2, down); wide = Math.max(6.5, Math.min(16, w / 80)); dirty = true;
  }
  const arrange = () => { const all = across === 2 ? NARROW : SLIDERS.map((s, i) => i); shown = (turns ? [...all.slice(0, 4), 4 + part * 2, 5 + part * 2] : all).map((i) => SLIDERS[i]); };

  // ---- the sliders: three rows each, and a finger takes hold of one anywhere on it
  const MORE = 7, left = () => Math.floor((hud.cols - Math.min(hud.cols, 176)) / 2);
  const boxOf = (k) => { const last = turns && k >= 4, w = Math.floor((Math.min(hud.cols, 176) - (last ? MORE : 0)) / across); return { x: left() + (k % across) * w, y: hud.rows - foot + 3 + 3 * Math.floor(k / across) - (inLine ? 3 : 0), w: w - 1 }; };
  function sliderAt(x, y) { for (let k = 0; k < shown.length; k++) { const b = boxOf(k); if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + 3) return k; } return -1; }
  function slide(k, x) { const b = boxOf(k), s = shown[k]; set[s.id] = vOf(s, (x - b.x - 1.5) / (b.w - 4)); remake(); dirty = true; }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), dragPx: (button, press) => (press.data >= 0 ? 1 : 12),
    onDown(p, press) { press.data = sliderAt(p.x, p.y); if (press.data >= 0) slide(press.data, p.x); },
    onDrag(p, press) { if (press.data >= 0) slide(press.data, p.x); },
    onTap(p, press) { if (press.data >= 0) return; const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return hit(); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, b = mine[0]; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink), n = bodies.list.length;
    gui.text(1, 0, zoneAt(b.x).name, theme.accent); right(0, `${Math.max(0, b.x - 4).toFixed(0)} m, best ${best.toFixed(0)}`, theme.ink);
    gui.text(1, 1, `${one(Math.hypot(b.vx, b.vy))} m/s, ${one(Math.max(0, b.y - b.radius - height(b.x)))} m up`, theme.ink);
    const loud = sound.on ? "sound on" : "sound off", quiet = gui.region("sound", cols - 11, 0, 11, HEAD, { label: loud }); right(1, loud, quiet.hot ? theme.ink : theme.dim); if (quiet.clicked) { sound.set({ on: !sound.on }); pressed = true; }
    if (after && !crowd.length) gui.text(1, 2, after, theme.accent); else gui.text(1, 2, `${n} ${n === 1 ? "body" : "bodies"}: ${cost.ms ? cost.ms.toFixed(4) : "..."} ms a step`, theme.dim);
    shown.forEach((s, k) => {
      const at = boxOf(k), v = tOf(s, set[s.id]), text = s.say(set[s.id]), name = s.id === "heft" || s.id === "fast" ? pick.id : s.id, w = at.w - 2, on = Math.round(v * (w - 1)), own = k < 4 && name === pick.id;
      gui.text(at.x + 1, at.y, name, own ? theme.accent : theme.dim); gui.text(at.x + at.w - 1 - text.length, at.y, text, theme.ink);
      const field = gui.region(s.id, at.x + 1, at.y + 1, w, 1, { label: `${name}, ${text}`, role: "slider", now: Math.round(v * 100), most: 100, taps: false });
      for (let i = 0; i < w; i++) hud.set(at.x + 1 + i, at.y + 1, i === on ? "█" : i < on ? "=" : "-", i === on ? theme.accent : i < on ? theme.ink : theme.dim, look.ground);
      if (field.wheel || field.turns) { set[s.id] = vOf(s, Math.max(0, Math.min(1, v - Math.sign(field.wheel) * 0.05))); remake(); pressed = true; }
    });
    const button = (id, name, label, x, y, w, lit, go) => {
      w--; const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, lit ? theme.accent : theme.ink);
      if (at.clicked) { go(); pressed = true; }
    };
    if (turns) { const at = boxOf(5), names = ["bounce", "grip", "lift"]; button("more", "more", `More sliders: ${names[(part + 1) % 3]} and what goes with it`, cols - MORE, at.y, MORE, false, () => { part = (part + 1) % 3; arrange(); }); }
    // What to hit it with: words with a line under the one that is taken, as a phone has no room for five boxes.
    const all = Math.min(cols - 1, inLine ? 130 : 100), x0 = Math.floor((cols - all) / 2), y = rows - 3, each = inLine ? 9 : Math.floor(Math.min(cols, 66) / 5), px = inLine ? x0 : Math.floor((cols - each * 5) / 2), py = inLine ? y : rows - foot;
    PICKS.forEach((p, i) => {
      const x = px + i * each, at = gui.region("pick-" + p.id, x, py, each, 3, { label: `Hit it with a ${p.id === "cannon" ? "cannonball" : p.id}`, on: p === pick }), mid = x + Math.floor((each - p.id.length) / 2);
      gui.text(mid, py + 1, p.id, p === pick ? theme.accent : at.hot ? theme.ink : theme.dim); if (p === pick) gui.text(mid, py + 2, "=".repeat(p.id.length), theme.accent); if (at.clicked) { choose(p); pressed = true; }
    });
    const bx = inLine ? x0 + each * 5 + 1 : x0, small = 8, big = all - (bx - x0) - 3 * small;
    button("hit", "HIT IT", `Hit it with the ${pick.id}`, bx, y, big, true, hit);
    button("part", mine.length >= 4 ? "join" : "split", mine.length >= 4 ? "Join the pieces" : "Split it in two", bx + big, y, small, false, splitUp);
    button("many", crowd.length ? "-35" : "+35", crowd.length ? "Take the others away" : "Drop 35 more", bx + big + small, y, small, false, many);
    button("start", "start", "Back to the start", bx + big + 2 * small, y, small, false, start);
    gui.end(); return pressed;
  }

  function watch(alpha) {
    const b = mine[0]; bodies.at(b, alpha, seen); const rows = grid.rows, cols = grid.cols, up = seen.y - height(seen.x), high = (zoomTo) => rows * ((wide * zoomTo) / cols) * aspect;
    // Farther away in whole steps, so that it and the ground are both in the picture.
    while (zoom < 8 && up > high(zoom) * 0.72) zoom *= 2; while (zoom > 1 && up < high(zoom / 2) * 0.45) zoom /= 2;
    eye.u = (wide * zoom) / cols; const tall = high(zoom), under = tall * 0.24;
    // (whole characters: the picture jumps by one, and nothing in it shivers; a heavy blow makes it jump on purpose)
    const wantX = seen.x - wide * zoom * 0.4, wantY = Math.max(height(seen.x) * 0.5 - under, seen.y - tall * 0.8), v = eye.u * aspect, jump = shake > 0 ? (Math.floor(shake * 30) % 2 ? shakes : -shakes) : 0;
    eye.x = Math.round(wantX / eye.u) * eye.u; eye.y = (Math.round(wantY / v) + jump) * v;
  }
  function draw(alpha) {
    watch(alpha); drawLand(grid, eye, bodies.time, aspect); const at = { x: 0, y: 0 }, h = hitter;
    if (h?.b && h.id === "car") { bodies.at(h.b, alpha, at); drawCar(grid, eye, aspect, at.x + h.b.radius, height(at.x), h.k, h.done > 0.5); }
    for (let i = spots.length - 1; i >= 0; i--) { const s = spots[i]; bodies.at(s.b, alpha, at); drawBall(grid, eye, aspect, at, s.b.radius, s.color, mine.includes(s.b), Math.log10(Math.max(1, s.b.mass)) / 3); }
    if (h?.b && h.id === "cannon") { bodies.at(h.b, alpha, at); drawBall(grid, eye, aspect, at, h.b.radius, IRON, false, 1); }
    if (h?.b && h.id === "boot") { bodies.at(h.b, alpha, at); drawBoot(grid, eye, aspect, at.x + h.b.radius, at.y, h.k); }
    if (h?.back?.left > 0) drawBoot(grid, eye, aspect, h.back.x + h.back.r - (0.25 - h.back.left) * 4, h.back.y, h.k);
    // (a bat is held so that its best spot meets the thing where it is struck)
    if (h && !h.b && h.long) { const b = mine[0], from = Math.atan2(-h.dx, h.dy), x = h.touched ? h.hx : seen.x - h.fx * b.radius - h.dy * h.sweet, y = h.touched ? h.hy : seen.y - h.fy * b.radius + h.dx * h.sweet; h.hx = x; h.hy = y; drawSwung(grid, eye, aspect, x, y, from + h.turned, h.long, h.id); }
    drawDust(grid, eye, aspect, dust); picture.draw(grid);
  }

  function update(dt) {
    if (shake > 0) shake -= dt;
    if (hold > 0) { hold -= dt; return; }                                    // (the sums wait with it: nothing in them changes)
    const from = clock(); bodies.step(); carry(dt); cost.sum += clock() - from; if (++cost.steps >= 240) { cost.ms = cost.sum / cost.steps; cost.sum = cost.steps = 0; }
    if (hitter?.back) { hitter.back.left -= dt; if (hitter.back.left <= 0) hitter = null; }
    for (const b of mine) {
      if (b.landed > 2.5 && b.y - b.radius - height(b.x) < 0.2) {            // a landing: dust, sound and jolt by its weight as much as by its speed
        const hard = b.landed * Math.sqrt(b.mass), joules = b.mass * b.landed * b.landed / 2; puff(b.x, height(b.x) + 0.1, Math.min(24, Math.round(3 + hard * 0.35)), zoneAt(b.x).ink[0], Math.min(6, 1 + hard * 0.08));
        jolt(joules > 12000 ? 2 : joules > 1200 ? 1 : 0); sound.play("thud", { volume: Math.min(1, hard * 0.02), pitch: deep(b.mass) });
      }
      if (b.x - 4 > best) best = b.x - 4;
    }
    for (const p of dust) if (p.left > 0) { p.left -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  }
  const loop = createLoop({
    step: bodies.stepTime, maxSteps: 10, update, ...loopOptions,
    render(alpha) { if (!grid) return; const t = clock(); if (dirty || t - said > 200) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); } draw(alpha); },
  });
  start(); fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, sound, set, hit, start, choose, detach, get mine() { return mine; }, get hitter() { return hitter; }, get after() { return after; }, get shown() { return shown; }, get turns() { return turns; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; }, get zoom() { return zoom; }, get best() { return best; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; if (e.key === " " && !e.repeat && e.target === document.body) { e.preventDefault(); app.hit(); } });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready();
  app.loop.start();
}
