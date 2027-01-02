// Boom, splash, clang: what physics does, written out as its sound (fried-comic), from a can on a pier to two hundred ships. Zoom in and every clink can be read; zoom out
// and only the big ones are left. Tap a ship for a ring round it. scene.js is the world, and knows no words but its own.
import { createGrid, createGridRenderer, mixColor, quantize, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { createCardRenderer } from "../../addons/fried-card.js";
import { blown, createSea } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createBoard, createPins } from "../../addons/fried-board.js";
import { createComic } from "../../addons/fried-comic.js";
import { createRings } from "../../addons/fried-rings.js";
import { createWait } from "../graphics-card/wait.js";
import { CARD_SKY } from "../maps/scene.js";
import { createScene, SHIPS } from "./scene.js";

const HEAD = 2, NEAR = 12, FAR = 620, STYLES = ["8-bit", "smooth", "calm"], SKY = [0x4f93c8, 0xb8d4e0];
const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ms = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(0)), mix = (a, b, t) => a + (b - a) * t;

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). */
export function createApp({ canvas, cardCanvas = null, boardCanvas, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, makeCard = createCardRenderer, makeCanvas = () => document.createElement("canvas"), clock = () => performance.now(), calm = false }) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), mesh = createMeshRenderer(), smooth = createSmooth({ value: 1 });
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi({ ...look.ui, select: look.ground });
  const board = createBoard({ canvas: boardCanvas, makeCanvas }), comic = createComic(board), pins = createPins(board), rings = createRings({ height: (x, z) => sea.level(x, z, 3) }), sea = createSea({ ...blown(6) }), cloth = createSeaMesh(sea, { colors: [0x0f4a66, 0x135c78, 0x186f89, 0x1f829a, 0x2b97ab, 0x45adb8], foam: 0xe9fbff }), world = createScene(comic, comic.pops);
  const set = { zoom: 0, loud: 1, style: calm ? "calm" : "8-bit", width: 5 }, eye = { pos: [0, 4, 12], look: [0, 2, 0], fov: 46 }; let yaw = 0;
  let grid = null, hud = null, plan = null, dirty = true, bars = [], held = null, from = null, says = "A can falls. Now try a button.", told = /** @type {string[] | null} */ (null), card = null, onCard = false, job = null, wait = null, drawn = -1e9, wrote = -1e9, shown = false, goal = null, last = null, watch = /** @type {any} */ (null); let aims = Infinity; const at = { x: 0, z: -90 };
  if (cardCanvas) { try { card = makeCard({ canvas: cardCanvas, sky: CARD_SKY, fill: 1.12, changed: () => { dirty = true; }, ...rendererOptions }); } catch { /* a browser without it draws the other way */ } cardCanvas.style.visibility = "hidden"; }
  const style = (name) => { set.style = name; board.calm = rings.calm = name === "calm"; board.smooth = rings.smooth = name === "smooth" ? smooth : null; shown = false; dirty = true; };

  // Where the buttons and bars go: three side by side on a phone, all in a row on a wide screen.
  function lay(cols) { const many = card ? 9 : 8, across = cols >= 76 ? Math.min(many, Math.floor((cols - 1) / 10)) : 3, rows = Math.ceil(many / across), beside = cols >= 76; return { across, many, rows, beside, foot: rows * 3 + (beside ? 3 : 6), each: Math.floor((Math.min(cols, 130) - 1) / across) }; }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    plan = lay(cols); words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    const down = HEAD * uw * 2, tall = Math.max(40, (rows - HEAD - plan.foot) * uw * 2), cw = Math.max(1, Math.round((w > 700 ? set.width + 1 : set.width) * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2)), clip = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`;
    picture.resize(c, r, c * cw, r * cw * 2, dpr); board.resize(c * cw, r * cw * 2, dpr); if (card) card.resize(c, r, c * cw, r * cw * 2, dpr); for (const el of [canvas, boardCanvas, cardCanvas]) if (el) { put(el, (w - c * cw) / 2, down); el.style.clipPath = clip; }
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); dirty = true; shown = false;
  }

  // ---- the eye: from beside the can to high over both fleets, by one number
  // What it looks at, beyond the pier: the shot, or the ship that is chosen, or the middle of it all. It glides there.
  function turn(part) { const t = set.zoom, q = watch || world.chosen, x = q ? q.x : 0, z = q ? q.z : world.battle ? -200 - 60 * t : -90 - 160 * Math.max(0, t - 0.4); at.x += (x - at.x) * part; at.z += (z - at.z) * part; }
  function aim() {
    const t = set.zoom, far = NEAR * (FAR / NEAR) ** t, s = Math.min(1, Math.max(0, (t - 0.25) / 0.6)), k = s * s * (3 - 2 * s), m = Math.min(1, Math.max(0, (t - 0.12) / 0.3)), out = m * m * (3 - 2 * m), pitch = mix(0.13, 0.95, k), tall = grid.rows * 2 > grid.cols * 1.1, fx = mix(-3.2, at.x, out), fy = mix(3.4, 2, out), fz = mix(0, at.z, out), c = Math.cos(pitch), a = yaw * mix(0.25, 1, k), wide = tall ? 1.16 : 1;
    eye.fov = tall ? 52 : 40; eye.look[0] = fx; eye.look[1] = fy; eye.look[2] = fz; eye.pos[0] = fx + Math.sin(a) * c * far * wide; eye.pos[1] = Math.max(1.6, fy + Math.sin(pitch) * far * wide); eye.pos[2] = fz + Math.cos(a) * c * far * wide;
  }
  const seen = { x: 0, y: 0, z: 0, out: false }, project = (x, y, z) => { const p = board.project(x, y, z); if (!p) return null; const W = board.width * board.ratio, H = board.height * board.ratio, m = (30 * p.unit); seen.x = p.x; seen.y = p.y; seen.z = p.z; seen.out = p.x < -m || p.y < -m || p.x > W + m || p.y > H + m; return seen; };
  function scene() {
    aim(); board.look(eye); const view = { cols: grid.cols, rows: grid.rows, aspect: 2 }; cloth.draw(eye, view); for (const e of cloth.meshes) e.reflect = undefined;
    const cell = (2 * Math.tan((eye.fov * Math.PI) / 360)) / (grid.rows * 2), s = world.chosen; if (s && s.sink > 0) world.chosen = null; else if (s) { rings.put("ship", s.x, 0.2, s.z, 19); pins.put(s.x, 23, s.z); }
    return last = { camera: eye, meshes: [...cloth.meshes, ...world.draw(project, cell, (x, z) => sea.level(x, z, 2)), ...rings.draw(eye, view, world.time)], ...sceneLight(10, { turn: 40, glow: 0.5 }), creases: 60 };
  }
  const three = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  function paint(it) {
    if (onCard && !card.lost) { try { if (card.render(it, { look, backing, rules: { own: { skyTop: three(SKY[0]), skyLow: three(SKY[1]), skyRows: grid.rows } } })) return true; } catch (e) { says = "The card can't draw this: " + String(e.message).slice(0, 60); onCard = false; dirty = true; } }
    mesh.render(grid.clear(" ", 0, look.ground), it, { look, aspect: 2, backing }); for (let y = 0, i = 0; y < grid.rows; y++) { const sky = quantize(mixColor(SKY[0], SKY[1], Math.min(1, Math.floor((y / grid.rows) * 14) / 8)), 5); for (let x = 0; x < grid.cols; x++, i++) if (mesh.depth[i] === Infinity) grid.bg[i] = sky; } picture.draw(grid); return false;
  }

  // ---- what is done with it
  const go = (zoom) => { goal = zoom; };
  const DO = {
    shoot: () => { const q = world.target(); world.chosen = q; watch = { x: q.x * 0.47, z: q.z * 0.5 }; const near = grid.rows * 2 > grid.cols * 0.7 ? 0.56 : 0.61; go(near); aims = world.time + (Math.abs(set.zoom - near) > 0.1 && !board.calm ? 0.8 : 0.05); says = "Watch BOOM fly with the ball."; }, can: () => { world.can(); go(0); says = "A hollow steel can: it rings."; }, smash: () => { world.smash(); go(0); says = "Iron on oak, then on glass."; }, burn: () => { says = world.light() ? "The crate burns. Douse it?" : "Out."; go(0); },
    battle: () => { world.battle = !world.battle; watch = world.chosen = null; aims = Infinity; if (world.battle) { for (const s of world.ships) s.wait = Math.min(s.wait, 5); if (set.zoom < 0.45) go(0.54); says = `${SHIPS} ships fire. Zoom in on them.`; } else says = "They hold their fire."; }, style: () => { style(STYLES[(STYLES.indexOf(set.style) + 1) % 3]); says = { "8-bit": "In steps, a dozen a second.", smooth: "As fast as the screen goes.", calm: "Nothing jumps. Words just fade." }[set.style]; }, words: () => { board.on = !board.on; says = board.on ? "Words on." : "Words off: they cost nothing."; }, measure: () => { says = "Measuring..."; told = null; job = measure(); }, card: () => { onCard = !onCard; says = onCard ? "Drawn by the graphics card." : "Drawn by the processor."; },
  };
  const setZoom = (v) => { set.zoom = Math.max(0, Math.min(1, v)); shown = false; dirty = true; }, inside = (p) => p.y >= HEAD && p.y < hud.rows - plan.foot;
  function choose(p) { const r = over.getBoundingClientRect(), q = boardCanvas.getBoundingClientRect(), x = (r.left + (p.x * r.width) / hud.cols - q.left) * board.ratio, y = (r.top + (p.y * r.height) / hud.rows - q.top) * board.ratio, s = world.nearest(x, y, 46 * board.ratio, project); if (s && s === world.chosen) { DO.shoot(); return; } world.chosen = s; watch = null; says = s ? "Tap her again to shoot." : "Tap a ship to choose her."; }
  const slide = (p) => { if (held) { held.set(Math.max(0, Math.min(1, (p.x - held.x - 1) / Math.max(1, held.w - 3)))); dirty = true; } else if (from) { yaw = Math.max(-1.2, Math.min(1.2, from.yaw - ((p.x - from.x) / hud.cols) * 1.6)); goal = null; setZoom(from.zoom + ((p.y - from.y) / hud.rows) * -0.9); } }, ptr = createPointer({
    ...pointerOptions, dragPx: 5, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { held = bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; from = !held && inside(p) ? { x: p.x, y: p.y, yaw, zoom: set.zoom } : null; if (held) slide(p); },
    onMove: slide, onUp() { held = from = null; }, onPinch(p, by) { from = null; goal = null; setZoom(set.zoom - Math.log(by) / Math.log(FAR / NEAR)); }, onWheel(p, dy, e) { if (e && e.preventDefault) e.preventDefault(); goal = null; setZoom(set.zoom + dy * 0.0007); },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (told) { told = null; dirty = true; return; } if (inside(p)) { if (!job) choose(p); dirty = true; return; } if (bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  // ---- how long it takes on this screen, with all 200 firing: the words by themselves, and the whole picture with them and without
  function* measure() {
    const was = { zoom: set.zoom, battle: world.battle, on: onCard, words: board.on, loud: board.loud }; wait ||= createWait(makeCanvas); world.battle = true; for (const s of world.ships) s.wait = Math.min(s.wait, 5); board.on = true; goal = watch = world.chosen = null; const found = [];
    for (const [name, zoom] of [["near", 0.5], ["far", 0.75]]) { set.zoom = zoom; turn(1); for (let k = 0; k < 420; k++) { world.step(1 / 60); if (k % 30 === 29) { scene(); board.draw(world.time); } if (k % 60 === 59) yield; }
      const sums = [], written = [], all = [], none = []; let most = 0; for (let k = 0; k < 80; k++) { const quiet = k % 2 === 1; board.on = !quiet; world.step(1 / 60); const it = scene(), t = clock(); const by = paint(it), a = clock(); board.draw(world.time); const b = clock(); if (by) card.finish(); else wait(canvas); if (!quiet) { wait(boardCanvas); written.push(b - a); most = Math.max(most, comic.pops.count + comic.trails.count); } (quiet ? none : all).push(clock() - t); if (k % 4 === 3) yield; }
      board.on = true; for (let k = 0; k < 60; k++) { const t = clock(); for (let i = 0; i < 200; i++) comic.happens(i % 3 ? "splash" : "hit", world.ships[i].x, 1, world.ships[i].z, 2e4, i % 3 ? null : "oak"); sums.push(clock() - t); board.draw(world.time + k / 30); if (k % 20 === 19) yield; } comic.clear();
      const mean = (q) => { const b = [...q].sort((x, y) => x - y).slice(0, Math.ceil(q.length * 0.9)); return b.reduce((x, y) => x + y, 0) / b.length; }; found.push(`${name}: words ${ms(mean(written))}, up to ${most}`, ` picture ${ms(middle(all))}, without ${ms(middle(none))}`, ` 200 events ${ms(mean(sums))}`); }
    set.zoom = was.zoom; world.battle = was.battle; board.on = was.words; told = [`Milliseconds, ${SHIPS} ships firing`, `${grid.cols} x ${grid.rows}, by the ${onCard ? "card" : "processor"}`, ...found, "A picture has 16.7"]; says = "Tap to go on."; shown = false;
  }

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot; let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held && !from ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false }); const said = comic.pops.count + comic.trails.count, many = said === 1 ? "1 word" : `${said} words`; gui.text(1, 0, "Boom, splash, clang", t.accent); gui.text(cols - many.length - 1, 0, many, t.dim); gui.text(1, 1, says.slice(0, cols - 2), t.ink);
    const button = (k, id, text, on, label) => { if (gui.button(id, 1 + (k % plan.across) * plan.each, y + Math.floor(k / plan.across) * 3, text, { w: plan.each - 1, h: 3, box: true, on, edge: on ? t.accent : t.dim, label })) { DO[id](); shown = false; pressed = true; } };
    // (what it does, and the same in a word where there is no room)
    const name = (long, short) => (plan.each - 3 >= long.length + 2 ? long : short), LIST = [["shoot", name("shoot gun", "shoot"), false, "Shoot the pier's gun at a ship"], ["can", name("throw can", "can"), false, "Throw a steel can on the pier"], ["smash", name("smash oak", "smash"), false, "Drop an iron ball on an oak plank, and shoot one through glass"], ["burn", world.fires ? name("douse it", "douse") : name("burn box", "burn"), world.fires, world.fires ? "Pour water on the burning crate" : "Set the crate on fire"], ["battle", name("200 fire", "battle"), world.battle, "Two hundred ships fire at each other"], ["style", set.style, set.style !== "8-bit", "How it moves: in steps, smoothly, or hardly at all"], ["words", "words", board.on, "The words, on or off"], ["measure", "measure", !!job, "How long it takes on this screen"], ["card", "card", onCard, "Drawn by the graphics card"]];
    LIST.slice(0, plan.many).forEach(([id, text, on, label], k) => button(k, id, text, on, label));
    bars = []; const wide = Math.min(cols, 130) - 1, bar = (id, k, label, value, now, change) => {
      const w = plan.beside ? Math.floor(wide / 2) : cols - 2, b = { x: 1 + (plan.beside ? k * w : 0), y: y + plan.rows * 3 + (plan.beside ? 0 : k * 3), w: plan.beside ? w - 1 : w }; bars.push({ id, ...b, set: change }); gui.region(id, b.x, b.y, b.w, 3, { label, role: "slider", now: Math.round(now * 100), most: 100 }); const inner = b.w - 2, at = Math.round(now * (inner - 1)); gui.text(b.x, b.y, label, t.dim); gui.text(b.x + b.w - value.length, b.y, value, t.ink); hud.put(b.x, b.y + 1, "[" + "=".repeat(at) + "O" + "-".repeat(inner - 1 - at) + "]", held && held.id === id ? t.accent : t.ink);
    };
    const away = NEAR * (FAR / NEAR) ** set.zoom; bar("zoom", 0, "Near to far", `${away < 20 ? away.toFixed(0) : Math.round(away / 10) * 10} m`, set.zoom, (v) => { goal = null; setZoom(v); }); bar("loud", 1, "How much it says", set.loud === 0 ? "nothing" : `${Math.round(set.loud * 100)}%`, set.loud, (v) => { set.loud = Math.round(v * 20) / 20; board.loud = set.loud; });
    if (told) { const w = Math.min(cols, Math.max(...told.map((s) => s.length)) + 4), x = Math.max(0, Math.floor((cols - w) / 2)); hud.fill(x, HEAD + 1, w, told.length + 2, " ", 0, look.ground); told.forEach((s, i) => gui.text(x + 2, HEAD + 2 + i, s.slice(0, cols - 3), i ? t.ink : t.accent)); }
    gui.end(); return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 4, ...loopOptions,
    update(dt) { if (job) return; sea.step(dt); if (world.time >= aims) { aims = Infinity; world.gun(); } world.step(dt); turn(board.calm ? 1 : Math.min(1, dt * 3.5)); if (goal !== null) { const d = goal - set.zoom; if (Math.abs(d) < 0.004 || board.calm) { set.zoom = goal; goal = null; dirty = true; } else set.zoom += d * Math.min(1, dt * 4); } shown = false; },
    render() {
      if (!grid) return; const now = clock();
      if (job) { if (job.next().done) { job = null; dirty = true; } shown = false; } else if (!shown && (set.style === "smooth" || now - drawn >= 1000 / 15 - 2 || from)) { paint(scene()); board.draw(world.time); drawn = now; shown = true; }
      canvas.style.visibility = onCard ? "hidden" : "visible"; if (cardCanvas) cardCanvas.style.visibility = onCard ? "visible" : "hidden"; if (dirty || now - wrote > 400) { dirty = false; wrote = now; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  style(set.style); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, sea, world, eye, board, comic, rings, DO, setZoom, detach, get grid() { return grid; }, get hud() { return hud; }, get plan() { return plan; }, get bars() { return bars; }, get says() { return says; }, get told() { return told; }, get card() { return card; }, get onCard() { return onCard; }, get busy() { return !!job; }, get last() { return last; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const el = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), canvas = el("picture"), over = el("words"), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: el("card"), boardCanvas: el("board"), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), calm: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn, { passive: false });
  addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage); app.loop.start(); /** @type {any} */ (window).app = app;
}
