// Something goes off among crates, barrels and balls. The push is addons/fried-blast.js, the picture addons/fried-burst.js, the bang addons/fried-foley.js; see all three in docs/framework-api.md.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop, IMPACTS } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { BOOMS, createFoley, FOLEY } from "../../addons/fried-foley.js";
import { createFire } from "../../addons/fried-fire.js";
import { createBodies } from "../../addons/fried-body.js";
import { BLAST, createBlasts } from "../../addons/fried-blast.js";
import { createBursts } from "../../addons/fried-burst.js";
import { drawField, drawThing } from "./scene.js";

const look = createLook("scratch"), HEAD = 3, MOST = 40, FLAMES = [0x8a260c, 0xcc4a12, 0xf08020, 0xffc040];
/** What a tap puts there. A bomb goes off at once, a barrel when something reaches it. */
export const THINGS = [{ id: "bomb" }, { id: "barrel", of: { radius: 0.42, mass: 50, bounce: 0.2, roll: 0.1, sides: 4 } }, { id: "crate", of: { radius: 0.38, mass: 25, bounce: 0.15, roll: 0.2, sides: 4 } }, { id: "ball", of: { radius: 0.24, mass: 0.6, bounce: 0.7, roll: 0.05 } }];
/** Every slider: its name, from, to, where it starts, the size of a step, how it reads, and where there is little room. */
export const SLIDERS = [{ id: "power", from: 1, to: 10, at: 3, by: 0.5, say: (v) => (v === 1 ? "as in life" : `${v} x life`), short: (v) => `${v} x` }, { id: "front", from: 20, to: 340, at: 60, by: 20, say: (v) => (v === 340 ? "as in life" : `${v} m/s`), short: (v) => `${v} m/s` }];
/** Where it is heard from: so many metres further off than the picture, and how much of it is under water. */
export const EARS = [{ id: "near", far: 0, wet: 0, says: "Hear it from near by" }, { id: "far", far: 200, wet: 0, says: "Hear it from 200 m off, a moment later" }, { id: "under water", far: 0, wet: 1, says: "Hear it as under water" }];
const SOUNDS = {
  ...FOLEY, ...BOOMS,
  thud: { vol: 0.5, takes: 2, pitch: [0.94, 1.06], gap: 0.06, parts: [{ wave: "sine", freq: 130, to: 50, dur: 0.14 }, { wave: "noise", low: true, freq: 700, to: 160, dur: 0.07, vol: 0.5 }] },
};

/** `size()` says how big the page is (tests give their own). */
export function createApp({ canvas, over, size, calm = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ sounds: SOUNDS, volume: 0.7, ...soundOptions }), foley = createFoley(sound, { blast: BLAST.power * 10, near: 60 });
  const set = Object.fromEntries(SLIDERS.map((s) => [s.id, s.at])), view = { x: 0, y: -1.6, unit: 0.1, aspect: 2, floor: () => 0 }, seen = { x: 0, y: 0, angle: 0 }, told = { off: 0, hard: 0, what: "" };
  let grid = null, hud = null, foot = 12, inLine = false, wide = 10, dirty = true, said = 0, pick = THINGS[0], ear = EARS[0], side = 0, thick = 4, shake = 0, fire = null, fuel = null, burning = false;

  // ---- the world: what flies, what goes off, what it looks like
  const bodies = createBodies({ rest: 0.5 }), kinds = new Map(), bursts = createBursts({ calm });
  const blasts = createBlasts(bodies, {
    onReach(hit) { if (hit.hard > told.hard) { told.hard = hit.hard; told.what = kinds.get(hit.body)?.id ?? ""; } },
    onBlast(blast) { told.off++; kinds.delete(blast.body); bursts.add({ x: blast.x, y: blast.y, size: 0.16 * Math.cbrt(blast.power) }, loop.now); bangs(blast); dirty = true; },
  });
  // From near by its sound goes as fast as the front that one sees, from far off as fast as in life.
  function bangs(b) { const x = b.x - wide / 2; foley.set({ travels: ear.far ? 340 : b.speed }).boom({ size: b.power, far: ear.far + Math.hypot(x, b.y - 1.5), wet: ear.wet, pan: ear.far ? 0 : Math.max(-0.8, Math.min(0.8, (1.6 * x) / wide)) }); }
  const rules = () => ({ power: set.power * BLAST.power, speed: set.front, reach: 14 });
  function put(thing, x, y) {
    if (bodies.list.length >= MOST) remove(bodies.list[0]); const r = thing.of.radius, b = bodies.add({ ...thing.of, x: Math.max(r, Math.min(wide - r, x)), y: Math.max(r, y) }); kinds.set(b, thing); if (thing.id === "barrel") blasts.arm(b, rules()); dirty = true; return b;
  }
  function remove(b) { bodies.remove(b); kinds.delete(b); blasts.arm(b, null); }
  function bang(x, y) { blasts.set({ x, y: Math.max(0.1, y), ...rules() }); dirty = true; }
  /** The barrel furthest to the left goes off, and what it reaches after it; with none left, one in the middle. */
  function setOff() { let first = null; for (const b of bodies.list) if (blasts.isArmed(b) && (!first || b.x < first.x)) first = b; if (!first || !blasts.light(first)) bang(wide / 2, 0.3); told.hard = 0; dirty = true; }
  function start() {
    for (const b of bodies.list.slice()) remove(b); blasts.clear(); bursts.clear(); told.off = told.hard = 0; const [, barrel, crate, ball] = THINGS, w = wide / 10, c = crate.of.radius;
    for (const x of [1.1, 4.1, 7.3]) put(barrel, x * w, 0); for (const x of [2.6, 5.9]) { for (let k = 0; k < 3; k++) put(crate, x * w + (k === 2 ? c : k * 2 * c) - c, k === 2 ? 3 * c : c); put(ball, x * w, 5 * c + 0.1); } put(crate, 8.7 * w, 0); put(ball, 9.5 * w, 0); dirty = true;
  }
  const wall = { x: 0, y: 0, nx: 1, ny: 0 };

  function update() {
    bodies.step(); bodies.meetAll(); blasts.step();
    // The hit stop and the shake go by what comes by in the middle of the picture, once for a whole chain.
    const felt = blasts.felt(wide / 2, 1); if (felt > 60 && loop.impact(felt > 400 ? IMPACTS.heavy : IMPACTS.light)) shake = felt > 400 ? 8 : 4;
    for (const b of bodies.list) {
      const r = b.radius; if ((b.x < r && b.vx < 0) || (b.x > wide - r && b.vx > 0)) { wall.nx = b.x < r ? 1 : -1; wall.x = b.x < r ? r : wide - r; wall.y = b.y; bodies.strike(b, wall); }
      if (b.landed > 2 && !ear.far) sound.play("thud", { volume: Math.min(0.6, b.landed * 0.05), dull: 0.7 * ear.wet, pitch: Math.max(0.6, Math.min(2, (40 / b.mass) ** 0.2)) });
    }
  }

  // ---- how it is laid out
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const was = wide;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    inLine = cols >= 85; foot = inLine ? 6 : 12; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = h - down - foot * uw * 2 - (h - rows * uw * 2), cw = Math.max(2, Math.round(Math.max(4, Math.sqrt((w * tall) / 2 / (w > 800 ? 20000 : 9000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(tall / (cw * 2))); if (!grid || grid.cols !== c || grid.rows !== r) { grid = createGrid(c, r); fuel = new Float32Array(c * r); fire = null; }
    picture.resize(c, r, c * cw, r * cw * 2, dpr); view.aspect = picture.cell ? picture.cell.h / picture.cell.w : 2; side = (w - c * cw) / 2; thick = cw; put(canvas, side, down);
    wide = Math.max(10, Math.min(26, (w / tall) * 8.5)); view.unit = wide / c; if (wide !== was) { for (const b of bodies.list) bodies.place(b, (b.x * wide) / was, b.y); } dirty = true;
  }
  const boxOf = (k) => { if (inLine) { const all = Math.min(hud.cols, 130), x0 = Math.floor((hud.cols - all) / 2) + 42, w = Math.floor((all - 42) / 2); return { x: x0 + k * w, y: hud.rows - foot, w: w - 1 }; } const w = Math.floor(hud.cols / 2); return { x: k * w, y: hud.rows - foot + 3, w: w - 1 }; };
  function sliderAt(x, y) { for (let k = 0; k < SLIDERS.length; k++) { const b = boxOf(k); if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + 3) return k; } return -1; }
  const tOf = (s, v) => (v - s.from) / (s.to - s.from), vOf = (s, t) => s.from + Math.round(((s.to - s.from) * Math.max(0, Math.min(1, t))) / s.by) * s.by;
  function change(s, v) { if (v === set[s.id]) return; set[s.id] = v; for (const b of bodies.list) if (kinds.get(b)?.id === "barrel" && blasts.isArmed(b)) blasts.arm(b, rules()); dirty = true; }
  function slide(k, x) { const b = boxOf(k), s = SLIDERS[k]; change(s, vOf(s, (x - b.x - 1.5) / (b.w - 4))); }
  /** Where in the world a tap on the words' grid is. */
  function spot(x, y) { const uw = parseFloat(over.style.width) / hud.cols, px = (parseFloat(over.style.left) || 0) + x * uw, py = (y - HEAD) * uw * 2; return { x: ((px - side) / thick) * view.unit, y: view.y + (grid.rows - py / (thick * view.aspect)) * view.unit * view.aspect }; }
  function touch(x, y) { const p = spot(x, y); if (pick.id === "bomb") { told.hard = 0; bang(p.x, p.y); } else put(pick, p.x, p.y); }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), dragPx: (button, press) => (press.data >= 0 ? 1 : 12),
    onDown(p, press) { press.data = sliderAt(p.x, p.y); if (press.data >= 0) slide(press.data, p.x); },
    onDrag(p, press) { if (press.data >= 0) slide(press.data, p.x); },
    onTap(p, press) { if (press.data >= 0) return; const x = Math.floor(p.x), y = Math.floor(p.y); if (y >= HEAD && y < hud.rows - foot) return touch(p.x, p.y); const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true; },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme; let pressed = false;
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground); gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const right = (y, s, ink) => gui.text(cols - 1 - s.length, y, s, ink); gui.text(1, 0, told.off ? `${told.off} went off` : "nothing went off yet", theme.accent); gui.text(1, 1, told.hard ? `${told.what} at ${told.hard < 10 ? told.hard.toFixed(1) : Math.round(told.hard)} m/s` : `${bodies.list.length} things`, theme.ink); gui.text(1, 2, pick.id === "bomb" ? "tap to set one off there" : `tap to put a ${pick.id} there`, theme.dim);
    const loud = sound.on ? "sound on" : "sound off", quiet = gui.region("sound", cols - 11, 0, 11, HEAD, { label: loud }); right(1, loud, quiet.hot ? theme.ink : theme.dim); if (quiet.clicked) { sound.set({ on: !sound.on }); pressed = true; }
    SLIDERS.forEach((s, k) => {
      const at = boxOf(k), v = tOf(s, set[s.id]), full = s.say(set[s.id]), w = at.w - 2, text = s.id.length + 1 + full.length > w ? s.short(set[s.id]) : full, on = Math.round(v * (w - 1)); gui.text(at.x + 1, at.y, s.id, theme.dim); gui.text(at.x + at.w - 1 - text.length, at.y, text, theme.ink);
      const field = gui.region(s.id, at.x + 1, at.y + 1, w, 1, { label: `${s.id}, ${text}`, role: "slider", now: Math.round(v * 100), most: 100, taps: false }); for (let i = 0; i < w; i++) hud.set(at.x + 1 + i, at.y + 1, i === on ? "█" : i < on ? "=" : "-", i === on ? theme.accent : i < on ? theme.ink : theme.dim, look.ground);
      if (field.wheel || field.turns) { change(s, vOf(s, v - Math.sign(field.wheel) * 0.06)); pressed = true; }
    });
    const button = (id, name, label, x, y, w, lit, go) => { w--; const at = gui.region(id, x, y, w, 3, { label }), ink = lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (lit ? "=" : "-").repeat(w - 2) + "+"; hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, lit ? theme.accent : theme.ink); if (at.clicked) { go(); pressed = true; } };
    const all = Math.min(cols - 1, 130), x0 = Math.floor((cols - all) / 2), each = inLine ? 10 : Math.floor(Math.min(cols, 60) / 4), px = inLine ? x0 : Math.floor((cols - each * 4) / 2), py = rows - foot;
    THINGS.forEach((p, i) => { const x = px + i * each, at = gui.region("pick-" + p.id, x, py, each, 3, { label: p.id === "bomb" ? "A tap sets one off" : `A tap puts a ${p.id} there`, on: p === pick }), mid = x + Math.floor((each - p.id.length) / 2); gui.text(mid, py + 1, p.id, p === pick ? theme.accent : at.hot ? theme.ink : theme.dim); if (p === pick) gui.text(mid, py + 2, "=".repeat(p.id.length), theme.accent); if (at.clicked) { pick = p; pressed = true; } });
    // Where it is heard from, in a row of its own, or beside the buttons where there is room.
    let hx = inLine ? x0 + 1 : Math.max(0, Math.ceil((cols - 34) / 2)); const hy = rows - (inLine ? 3 : 6), left = inLine ? 37 : 0; gui.text(hx, hy + 1, "hear it", theme.dim); hx += 8;
    for (const e of EARS) { const w = e.id.length + (e.id.length > 9 ? 2 : 3), at = gui.region("ear-" + e.id, hx, hy, w, 3, { label: e.says, on: e === ear }); gui.text(hx + 1, hy + 1, e.id, e === ear ? theme.accent : at.hot ? theme.ink : theme.dim); if (e === ear) gui.text(hx + 1, hy + 2, "=".repeat(e.id.length), theme.accent); if (at.clicked) { ear = e; pressed = true; } hx += w; }
    const small = 9; button("off", "SET IT OFF", "Set off the first barrel", x0 + left, rows - 3, all - small - left, true, setOff); button("again", "again", "Put everything back", x0 + all - small, rows - 3, small, false, start);
    gui.end(); return pressed;
  }
  function draw(alpha) {
    const t = loop.now, x = view.x, y = view.y; if (shake > 0) { view.x += (shake & 1 ? 1 : -1) * view.unit * 2; view.y += (shake & 2 ? 1 : -1) * view.unit * view.aspect; }
    drawField(grid, view); bursts.drawBurnt(grid, t, view);
    for (const b of bodies.list) { bodies.at(b, alpha, seen); drawThing(grid, view, kinds.get(b).id, seen.x, seen.y, b.radius, seen.angle, blasts.isLit(b)); }
    // (the grass goes on burning where something went off: fried-fire, with what bursts says still burns as its fuel)
    const any = bursts.bed(fuel, grid.cols, grid.rows, t, view); if (any && !fire) { fire = createFire(grid.cols, grid.rows, { sources: [], height: 10, warm: 0 }); fire.setBed(fuel); } if (fire && (any || burning)) { burning = fire.update(t) > 0 ? any || fire.top() >= 0 : burning; fire.draw(grid, { colors: FLAMES, min: 0.12 }); }
    bursts.draw(grid, t, view); for (const b of blasts.list) if (b.gone) { const near = blasts.level(b, b.front) / b.power; if (near > 0.02) bursts.drawFront(grid, b.x, b.y, b.front, view, Math.min(0.5, 0.15 + near)); }
    view.x = x; view.y = y; picture.draw(grid);
  }
  let beaten = 0;
  const loop = createLoop({ step: bodies.stepTime, maxSteps: 10, update, ...loopOptions, render(alpha) { if (!grid) return; const t = clock(); if (shake > 0 && t - beaten > 40) { beaten = t; shake--; } if (dirty || t - said > 200) { said = t; dirty = false; if (widgets()) widgets(); words.draw(hud); } draw(alpha); } });
  fit(); start(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, bodies, blasts, bursts, sound, set, told, put, bang, setOff, start, change, detach, kinds, view, get wide() { return wide; }, get pick() { return pick; }, get ear() { return ear; }, get grid() { return grid; }, get hud() { return hud; }, get foot() { return foot; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement, less = matchMedia("(prefers-reduced-motion: reduce)");
  const app = createApp({ canvas, over, calm: less.matches, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  less.addEventListener?.("change", () => { app.bursts.calm = less.matches; });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { if (app.gui.key(e)) return; if (e.key === " " && !e.repeat && e.target === document.body) { e.preventDefault(); app.setOff(); } });
  new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready();
  app.loop.start();
}
