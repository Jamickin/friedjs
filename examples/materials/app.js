// Three materials side by side, each put to the same test: dropped in a jar, hit by a falling iron ball, or loaded until it snaps.
// Everything that differs between them comes out of fried-materials; the tests are fried-solid, fried-float and fried-break as any game has them.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop, IMPACTS } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createSound } from "../../addons/fried-sound.js";
import { createFoley, FOLEY } from "../../addons/fried-foley.js";
import { createSolids } from "../../addons/fried-solid.js";
import { createFloat } from "../../addons/fried-float.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createMaterials } from "../../addons/fried-materials.js";
import { FACTS, SOURCES } from "../../addons/fried-materials-facts.js";
import { drawBent, drawJar, drawRoom, drawThing, POOLS } from "./scene.js";

const look = createLook("scratch"), stuff = createMaterials(), SOLIDS = stuff.names().filter((n) => stuff.get(n).kind !== "liquid"), LIQUIDS = Object.keys(POOLS), DROPS = [0.5, 2, 8];
const LANE = 2.4, WIDE = 7.5, HEAD = 3, GRAVITY = 9.81, BEAM = { long: 1.6, wide: 0.3, thick: 0.05 }, SLAB = { long: 1.9, deep: 0.5, thick: 0.12 }, SHOT = 0.12;
const TESTS = { float: "a cubic metre of each, dropped in", hit: "an iron ball of 52 kg falls", load: "more and more iron on a plank" };
const two = (n) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return String(Math.round(n / p) * p).replace(/\B(?=(\d{3})+$)/g, " "); };
const whole = (n) => String(Math.round(n / (n < 1000 ? 1 : 10)) * (n < 1000 ? 1 : 10)).replace(/\B(?=(\d{3})+$)/g, n < 1000 ? "" : " ");
/** The numbers as the sheet shows them: what each is called, its unit, and what it is divided by for that. */
const SHEET = [
  ["density", "weight", "kg/m³", 1, "a cubic metre of it"], ["soaked", "soaked", "kg/m³", 1, "full of water. Over 1025 it sinks in the sea"], ["strong", "strength", "MPa", 1e6, "how hard it can be bent or pulled"], ["tough", "toughness", "J/m²", 1, "what a crack costs: this is what breaks or holds"],
  ["stops", "stops shot", "MJ/m³", 1e6, "work for each cubic metre of hole"], ["grip", "grip", "", 1, "1 is rubber, 0 is nothing"], ["bounce", "bounce", "", 1, "what a ball keeps of its speed"],
];
const SPAN = Object.fromEntries(SHEET.map(([k]) => { const all = SOLIDS.flatMap((n) => { const f = FACTS[n][k], v = stuff.get(n)[k]; return v > 0 ? [v, f.low, f.high].filter((q) => q > 0) : []; }); return [k, [Math.min(...all), Math.max(...all)]]; }));

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). */
export function createApp({ canvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {}, clock = () => performance.now() }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi({ ...look.ui, select: look.ground }), sound = createSound({ sounds: { ...FOLEY }, volume: 0.7, ...soundOptions }), foley = createFoley(sound, { heavy: 1500, fast: 15, big: 2 }), seen = { x: 0, y: 0, angle: 0 }, eye = { x: -4, y: -0.5, u: 0.1, v: 0.2 };
  let grid = null, hud = null, foot = 9, across = 3, stepped = true, dirty = true, drawn = -1e9, time = 0, test = "float", pool = "sea water", wet = false, drop = 1, sheet = "", picked = 0, level = 2, rim = 2.5, stand = 1.3, high = 5, solids, sea, breaks;
  const names = ["oak", "lignum vitae", "cast iron"], /** @type {any[]} */ lanes = [];
  const middle = (i) => (i - 1) * LANE, soak = () => ({ wet: wet ? 1 : 0 });

  /** The test from the beginning, with what is picked now. */
  function again() {
    time = 0; lanes.length = 0; solids = createSolids({ ground: { height: () => 0 } }); sea = createFloat({ level: () => level, thick: stuff.get(pool).density }); breaks = createBreaks(solids, { seed: 5, crumb: 0.001 });
    // What the ball brings all goes into the slab, which lies on two trestles and can't get out of its way.
    solids.meet = (a, b, at) => { const ball = [a, b].find((o) => o && o.data.kind === "ball"), slab = [a, b].find((o) => o && o.data.kind === "thing"); if (!ball || !slab) return undefined; if (lanes[slab.data.lane].tried) return undefined; lanes[slab.data.lane].tried = true; const o = breaks.meet(a, b, { ...at, energy: ball.mass * GRAVITY * DROPS[drop] }); return o; };
    const held = (x, y, w, h) => solids.add({ x, y, w, h, held: true, grip: 0.9, bounce: 0, data: { kind: "post" } });
    names.forEach((name, i) => {
      const x = middle(i), lane = { name, x, thing: null, kg: 0, most: 0, state: "", tried: false, sag: 0 }; lanes.push(lane);
      if (test === "float") {
        for (const s of [-1, 1]) held(x + s * 1.13, rim / 2, 0.06, rim).data.kind = "glass"; lane.thing = solids.add({ x, y: Math.min(high - 0.5, rim + 0.6), w: 1.25, h: 0.8, deep: 1, angle: 0.1, ...stuff.part(name, soak()), data: { kind: "thing", lane: i } }); lane.kg = lane.thing.mass;
      } else {
        for (const s of [-1, 1]) held(x + s * 0.78, stand / 2, 0.12, stand);
        if (test === "hit") {
          lane.thing = solids.add({ x, y: stand + SLAB.thick / 2, w: SLAB.long, h: SLAB.thick, deep: SLAB.deep, ...stuff.part(name, soak()), data: { kind: "thing", lane: i } }); lane.kg = lane.thing.mass;
          const room = high - stand - SLAB.thick - SHOT * 2, from = Math.min(DROPS[drop], room); solids.add({ x: x + 0.04, y: stand + SLAB.thick + SHOT + from, vy: -Math.sqrt(2 * GRAVITY * (DROPS[drop] - from)), ...stuff.ball("cast iron", SHOT), data: { kind: "ball" } });
        } else lane.most = stuff.carries(name, { ...BEAM, wet: wet ? 1 : 0 });
      }
    });
    dirty = true;
  }

  function update(dt) {
    time += dt; if (test === "float") sea.push(solids.list, dt);
    solids.step((a, b, at) => { if (at.hard > 0.8 && at.kick > 5) foley.thud({ weight: Math.min(1500, at.kick * 2), speed: Math.min(15, at.hard * 2), volume: 0.5 }); });
    breaks.step((pieces, at) => { foley.hit({ weight: 900, speed: Math.min(15, 4 + at.hard) }); loop.impact(IMPACTS.light); const d = pieces[0].data; if (d && d.lane >= 0) lanes[d.lane].state = `${pieces.length} pieces`; dirty = true; });
    for (const b of solids.list) if (b.wet > 0 && !(b.wasWet > 0) && b.vy < -1.5) foley.splash({ size: 1, speed: Math.min(15, -b.vy * 2) });
    if (test === "load") lanes.forEach((q, i) => {
      if (q.thing || q.state === "bends") return; const now = 5 * Math.exp(Math.max(0, time - 0.4)); if (!(q.most > 0)) { q.sag += (0.5 - q.sag) * Math.min(1, dt * 3); q.kg = 0; if (time > 1.5) { q.state = "bends"; dirty = true; } return; }
      q.kg = Math.min(now, q.most); q.sag = stuff.get(q.name).tough > 2000 && q.name !== "cast iron" ? 0.16 * (q.kg / q.most) ** 1.5 : 0.01; if (now < q.most) return;
      // It snaps: from here on it is two halves and a block of iron that fall.
      q.thing = solids.add({ x: q.x, y: stand + BEAM.thick / 2, w: 1.72, h: BEAM.thick, deep: BEAM.wide, ...stuff.part(q.name, soak()), data: { kind: "thing", lane: i } }); breaks.hit(q.thing, { x: q.x, y: q.thing.y, energy: 1.5 * stuff.breaks(q.name, { wide: BEAM.wide, thick: BEAM.thick }) });
      const s = block(q.kg); solids.add({ x: q.x, y: stand + BEAM.thick + s / 2 + 0.01, w: s, h: s, deep: s, density: 7200, bounce: 0, data: { kind: "weight" } }); q.state = `${two(q.most)} kg`; foley.hit({ weight: 900, speed: 10 }); loop.impact(IMPACTS.light); dirty = true;
    });
    if (test === "hit") for (const q of lanes) if (q.tried && !q.state) { q.state = breaks.worn(q.thing) > 0 ? "cracked" : "holds"; dirty = true; }
  }
  const block = (kg) => Math.max(0.1, Math.min(1, Math.cbrt(kg / 7200)));

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    across = cols >= 90 ? 9 : cols >= 56 ? 5 : 3; foot = 4 + Math.ceil(9 / across) * 3; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = (rows - foot) * uw * 2 - down, cw = Math.max(2, Math.round(Math.max(3.4, Math.sqrt((w * tall) / 2 / (w > 800 ? 16000 : 8000))) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.max(6, Math.ceil(tall / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, (w - c * cw) / 2, down); canvas.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px 0)`;        // (nothing of it beside the buttons)
    const ratio = picture.cell ? picture.cell.h / picture.cell.w : 2, u = Math.max(WIDE / c, 3.7 / (r * ratio)); eye.u = u; eye.v = u * ratio; eye.x = -(u * c) / 2; eye.y = -2 * eye.v; high = Math.min(9, r * eye.v + eye.y); drawn = -1e9;
    // (as much jar and trestle as the picture has room for, the same on every screen that is tall enough)
    const was = level; level = Math.max(1.5, Math.min(4.6, high * 0.5)); rim = level + 0.5; stand = Math.max(0.9, Math.min(3, high * 0.33)); if (was !== level || !solids) again(); dirty = true;
  }

  const ptr = createPointer({ ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y), onDown: () => { if (sheet) dirty = true; }, onMove: () => { if (sheet) dirty = true; }, onUp: () => { if (sheet) dirty = true; }, onWheel(p, dy) { gui.wheel(Math.floor(p.x), Math.floor(p.y), dy); dirty = true; }, onTap(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y); if (!sheet && y >= HEAD && y < hud.rows - foot) { again(); return; } const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y); dirty = true;
  } });

  /** What is going on in a lane, in a few words, and whether that is worth a brighter ink. */
  function news(q) {
    if (test === "float") { const b = q.thing; if (!(b.wet > 0)) return ["", false]; if (stuff.lies(q.name, pool, wet ? 1 : 0) > 1) return [b.y < 0.5 || b.asleep ? "sinks" : "goes down", false]; return Math.abs(b.vy) < 0.3 && b.wet < 0.999 ? [`${Math.round(b.wet * 100)}% under`, true] : ["comes up", false]; }
    if (test === "load") return [q.state || `${two(q.kg)} kg`, !!q.state]; return [q.state, q.state === "holds"];
  }
  const says = () => (test === "float" ? `a cubic metre in ${pool}` : test === "hit" ? `52 kg of iron from ${DROPS[drop]} m` : "iron on a plank 5 cm thick");

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme; let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false }); gui.mute(!!sheet);
    gui.text(1, 0, says(), theme.accent); const wide = cols / 3, where = (i) => { const a = Math.round((((middle(i) - LANE / 2 - eye.x) / eye.u) * cols) / grid.cols), b = Math.round((((middle(i) + LANE / 2 - eye.x) / eye.u) * cols) / grid.cols); return cols < 90 ? [Math.round(i * wide), Math.round((i + 1) * wide)] : [a, b]; };
    lanes.forEach((q, i) => {
      const [a, b] = where(i), mid = (s, y, ink) => gui.text(Math.max(a, Math.floor((a + b - s.length) / 2)), y, s, ink), [text, bright] = news(q); mid(test === "load" ? (q.state ? "held" : "carries") : `${whole(q.kg)} kg`, 1, theme.dim); mid(text, 2, bright ? theme.accent : theme.ink);
      // The name, on two lines where it has two words, is the button that changes it.
      const y = rows - foot, parts = q.name.includes(" ") && b - a < q.name.length + 6 ? q.name.split(" ") : [q.name]; if (gui.button(`lane${i}`, a + 1, y, "", { w: b - a - 1, h: 4, box: true, edge: theme.dim, label: `Lane ${i + 1}: ${q.name}. Change it` })) { picked = i; sheet = "pick"; pressed = true; }
      parts.forEach((s, k) => gui.text(Math.floor((a + b + 1 - s.length) / 2), y + 1 + k, s, theme.ink));
    });
    const all = Math.min(cols - 2, 128), w = Math.floor((all + 1) / across), x0 = Math.floor((cols - across * w + 1) / 2), y0 = rows - foot + 4, button = (id, text, k, on, go, label) => { if (gui.button(id, x0 + (k % across) * w, y0 + Math.floor(k / across) * 3, text, { w: w - 1, h: 3, box: true, on, edge: theme.dim, label })) { go(); pressed = true; } };
    Object.keys(TESTS).forEach((t, i) => button(t, t, i, test === t, () => { test = t; again(); }, TESTS[t]));
    button("pool", pool.replace(" water", "").replace("olive ", ""), 3, false, () => { pool = LIQUIDS[(LIQUIDS.indexOf(pool) + 1) % LIQUIDS.length]; test = "float"; again(); }, `In the jars: ${pool}. Change it`);
    button("wet", wet ? "soaked" : "dry", 4, wet, () => { wet = !wet; again(); }, wet ? "The wood is soaked" : "The wood is dry");
    button("drop", `${DROPS[drop]} m`, 5, false, () => { drop = (drop + 1) % DROPS.length; test = "hit"; again(); }, `The ball falls ${DROPS[drop]} metres`);
    button("numbers", "numbers", 6, false, () => { sheet = "numbers"; gui.scrollTo("facts", 0); }, `The numbers of ${names[picked]}`);
    button("steps", stepped ? "8-bit" : "smooth", 7, stepped, () => { stepped = !stepped; }, stepped ? "Fifteen pictures a second" : "As many pictures as the screen can");
    button("sound", sound.on ? "sound" : "no sound", 8, sound.on, () => { sound.set({ on: !sound.on }); }, sound.on ? "Sound on" : "Sound off");
    if (sheet) { gui.mute(false); gui.modal("sheet", 0, 0, cols, rows); hud.fill(0, 0, cols, rows, " ", 0, look.ground); if (sheet === "pick" ? pick() : facts()) pressed = true; }
    gui.end(); return pressed;
  }
  // All there are, to pick one from.
  function pick() {
    const { cols, rows } = hud, theme = gui.theme, n = Math.max(3, Math.min(7, Math.floor((cols - 1) / 14))), w = Math.floor((cols - 1) / n), x0 = Math.floor((cols - n * w + 1) / 2), lines = Math.ceil(SOLIDS.length / n), tall = Math.min(4, Math.max(3, Math.floor((rows - 4) / lines))); let done = false;
    gui.text(1, 0, `lane ${picked + 1} is made of`, theme.accent);
    SOLIDS.forEach((name, k) => { const x = x0 + (k % n) * w, y = 1 + Math.floor(k / n) * tall, parts = name.split(" ").length > 1 && w < 16 && tall > 3 ? name.split(" ") : [w < 15 ? name.replace("lignum vitae", "lignum") : name]; if (gui.button(`pick${k}`, x, y, "", { w: w < 12 ? w : w - 1, h: tall, box: true, on: names[picked] === name, edge: theme.dim, label: name })) { names[picked] = name; sheet = ""; again(); done = true; } parts.forEach((s, j) => gui.text(x + Math.max(1, Math.floor(((w < 12 ? w : w - 1) - s.length) / 2)), y + 1 + j, s, names[picked] === name ? theme.accent : theme.ink)); });
    if (gui.button("close", 1, rows - 3, "back", { w: cols - 2, h: 3, box: true, edge: theme.dim })) { sheet = ""; done = true; } return done;
  }
  // Each number of the one that is picked: where it lies among all of them, how far real ones lie apart, and who says so.
  function facts() {
    const { cols, rows } = hud, theme = gui.theme, all = Math.min(cols - 3, 84), name = names[picked], m = stuff.get(name), lines = []; let done = false;
    for (const [k, title, unit, by, what] of SHEET) {
      if (m[k] === undefined) continue; const f = FACTS[name][k], show = (v) => String(+(v / by).toPrecision(v / by >= 1000 ? 4 : 3)).replace(/\B(?=(\d{3})+$)/g, v / by >= 1000 ? " " : ""), [least, most] = SPAN[k], place = (v) => Math.round((Math.log(Math.max(v, least) / least) / Math.log(most / least)) * (all - 1));
      const full = k === "density" ? String(m[k]).replace(/\B(?=(\d{3})+$)/g, " ") : show(m[k]); lines.push([title, theme.accent, `${full} ${unit}`.trim()]); const bar = Array(all).fill("·"); if (f.high > f.low) for (let i = place(f.low); i <= place(f.high); i++) bar[i] = "═"; if (m[k] > 0) bar[place(m[k])] = "█"; lines.push([bar.join(""), theme.ink]);
      for (const s of wrapText(what, all)) lines.push([s, theme.ink]); const range = f.high > f.low ? `, real ones ${show(f.low)} to ${show(f.high)}` : "";
      for (const s of wrapText(`${f.how}${range}${f.note ? `. ${f.note[0].toUpperCase()}${f.note.slice(1)}` : ""}`, all)) lines.push([s, f.how === "estimate" ? theme.accent : theme.dim]); for (const id of f.from) for (const s of wrapText(`from ${SOURCES[id].title}`, all)) lines.push([s, theme.dim]); lines.push(["", theme.dim]);
    }
    const w = Math.floor((cols - 1) / 3); names.forEach((s, i) => { if (gui.button(`tab${i}`, 1 + i * w, 0, s.length < w - 2 ? s : s.split(" ")[0], { w: w - 1, h: 3, box: true, on: picked === i, edge: theme.dim, label: `The numbers of ${s}` })) { picked = i; gui.scrollTo("facts", 0); done = true; } });
    const h = rows - 7, off = gui.scroll("facts", 1, 4, cols - 2, h, lines.length, { flick: true, label: `The numbers of ${name}` }); for (let i = 0; i < h && lines[i + off]; i++) { const [s, ink, right] = lines[i + off]; gui.text(1, 4 + i, s, ink); if (right) gui.text(1 + all - right.length, 4 + i, right, theme.accent); }
    if (gui.button("close", 1, rows - 3, "back", { w: cols - 2, h: 3, box: true, edge: theme.dim })) { sheet = ""; done = true; } return done;
  }

  function draw(alpha) {
    drawRoom(grid, eye); if (test === "float") for (const q of lanes) drawJar(grid, eye, q.x - 1.16, q.x + 1.16, level, rim, pool, time);
    for (const b of solids.list) if (b.data.kind !== "glass") drawThing(grid, eye, b, solids.at(b, alpha, seen), test === "float" ? pool : "", level);
    if (test === "load") for (const q of lanes) if (!q.thing) drawBent(grid, eye, q.x, stand, 1.72, Math.max(BEAM.thick, eye.v), q.sag, q.name, q.most > 0 ? block(q.kg) : 0.1);
    picture.draw(grid);
  }
  let told = "";
  const loop = createLoop({
    step: 1 / 60, maxSteps: 5, update, ...loopOptions,
    render(alpha) {
      if (!grid) return; const t = clock(); foley.time = loop.pace; if (!sheet && (!stepped || t - drawn >= 1000 / 15 - 1)) { draw(stepped ? 1 : alpha); drawn = t; const now = lanes.map((q) => news(q).join()).join("|"); if (now !== told) { told = now; dirty = true; } }
      if (dirty || gui.moving) { dirty = false; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, again, detach, eye, sound, names, lanes, news, says, get solids() { return solids; }, get grid() { return grid; }, get hud() { return hud; }, get test() { return test; }, get pool() { return pool; }, get sheet() { return sheet; }, set(i, name) { names[i] = name; again(); } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage);
  app.sound.attach(window); app.sound.ready(); app.loop.start(); /** @type {any} */ (window).app = app;
}
