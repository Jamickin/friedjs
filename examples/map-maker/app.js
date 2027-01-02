// A map to make with a finger: put things down, draw a zone, walk through it, and see the same world from above, from the side and in 3D.
import { createGrid, createGridRenderer, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook } from "../../addons/fried-look.js";
import { createWorld } from "../../addons/fried-world.js";
import { createZones } from "../../addons/fried-zones.js";
import { createEdit, fromText, toText } from "../../addons/fried-world-edit.js";
import { block } from "../../addons/fried-world-mesh.js";
import { createViews, RISE } from "./views.js";
import { MODELS, NAMES, START, STREETS } from "./start.js";

const look = createLook(), SPEED = 13, ZOOM = { above: [0.5, 0.8, 1, 1.6, 2], side: [0.25, 0.4, 0.5, 0.8] }, ROUND = 14, KEY = "fried-map-maker";
const a = (w) => (/^[aeiou]/.test(w) ? "an " : "a ") + w, cap = (s) => s[0].toUpperCase() + s.slice(1);

/** `size()` says how big the page is (tests give their own). sheet(text): shows the map as text. store: where the map is kept between visits. */
export function createApp({ canvas, over, size, still = false, sheet = () => {}, store = null, loopOptions = {}, pointerOptions = {}, rendererOptions = {} }) {
  const picture = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), backing = createBacking({ own: true, flat: look.ground, least: 58 }), set = { view: "above", tool: "walk", kind: 0, smooth: false };
  let first = START; try { const kept = store && store.get(); if (kept) { const q = fromText(kept, { kinds: MODELS, locked: { city: STREETS } }); if (q.map && q.map.fried === START.fried && q.map.form === "land") first = q.map; } } catch { /* a page that may keep nothing starts afresh */ }
  const world = createWorld(first, { kinds: { ...MODELS, goal: { w: 1, d: 1, h: 1, model: block(1.4, 0.5) }, post: { w: 1, d: 1, h: 1, model: block(0.35, 1.3) } }, locked: { city: STREETS } });
  let zones = createZones(world); const edit = createEdit(first, { world, changed: (m) => { try { store?.set(toText(m)); } catch { /* as above */ } } }), views = createViews(world, look, backing);
  const me = { x: -2, y: 1, turn: 0, left: false, walks: false }, scene = { me, birds: [], zones: [], zone: null, goal: null, ghost: null, picked: null, hide: null, drawn: null, time: 0 }, cam = { x: -2, y: 1, up: 0, turn: 35, tilt: 0.34, far: 24, above: 2, side: 1 };
  let grid = null, hud = null, box = null, at = null, cw = 4, dirty = true, seen = 0, told = "Tap the ground to walk there.", press = null, pan = null;
  const say = (s) => { told = s; dirty = true; };

  /* ---- how the page is laid out: below on a phone, beside it when the phone lies on its side, in one band on a desk ---- */
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(14, Math.floor(h / (uw * 2) + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); const left = (w - cols * uw) / 2; put(over, left, 0);
    const mode = cols >= 112 && rows >= 24 ? "desk" : rows < 28 && cols > 62 ? "beside" : "below", side = Math.min(36, Math.max(34, cols - 46));
    box = mode === "desk" ? { mode, x: 0, y: 3, w: cols, h: rows - 6 } : mode === "beside" ? { mode, x: 0, y: 0, w: cols - side, h: rows, side } : { mode, x: 0, y: 5, w: cols, h: rows - 14 };
    const px = mode === "beside" ? box.w * uw + left : w, tall = mode === "beside" ? h : box.h * uw * 2; cw = Math.max(1, Math.round(Math.max(3.6, Math.min(6, Math.sqrt(px * tall / 2 / 7000))) * dpr)) / dpr;
    const c = Math.max(8, Math.ceil(px / cw)), r = Math.max(6, Math.ceil(tall / (cw * 2))); picture.resize(c, r, c * cw, r * cw * 2, dpr); put(canvas, 0, mode === "beside" ? 0 : box.y * uw * 2); canvas.style.clipPath = `inset(0 ${Math.max(0, c * cw - px)}px ${Math.max(0, r * cw * 2 - tall)}px 0)`;
    box.uw = uw; box.left = left; if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); dirty = true;
  }
  const inScene = (p) => p.x >= box.x && p.x < box.x + box.w && p.y >= box.y && p.y < box.y + box.h;
  const toCell = (p) => [(p.x * box.uw + box.left) / cw, (p.y - box.y) * box.uw * 2 / (cw * 2)], spot = (p) => at && at.pick(...toCell(p));

  /* ---- what a finger does ---- */
  const near = (q, more) => { let best = null, d = Infinity; const flat = set.view === "side"; for (const t of world.between(q.x - 12, q.x + 12, { y0: q.y - (flat ? 4 : 12), y1: q.y + (flat ? 60 : 12), out: [] })) { const r = Math.max(t.w, t.d) / 2 + more, foot = Math.max(0, t.y - q.y) * RISE + t.ground - world.height(q.x, q.y), e = flat ? (q.up > foot + t.h + 1 || q.up < foot - 1.5 ? Infinity : Math.abs(t.x - q.x) + (t.y - q.y) * 0.02) : Math.hypot(t.x - q.x, t.y - q.y); if (e < r && e < d) { d = e; best = t; } } return best; };
  const zoneAt = (q) => [...(world.map.zones ?? [])].reverse().find((z) => world.shape({ ...z, up: undefined }).has(q.x, q.y)) ?? null;
  function begin(p) {
    press = null; pan = null; if (!inScene(p)) return; const q = spot(p); press = { q, p, moved: false, thing: null };
    if (set.tool === "place" && q) { const t = near(q, 1.2); if (t) { press.thing = t; scene.picked = t.id; dirty = true; } }
    if (set.tool === "zone" && q && set.view !== "3d") scene.drawn = [[q.x, q.y]];
  }
  function drag(p) {
    if (!press) return; const q = spot(p); press.moved = true; dirty = true;
    if (press.thing && q) { if (press.thing.by === "real") return; const t = press.thing, side = set.view === "side"; scene.hide = t.id; scene.ghost = { ...t, id: "ghost", was: t.was ?? t.id, x: q.x, y: side ? t.y : q.y }; return; }
    if (scene.drawn && q) { const l = scene.drawn.at(-1); if (Math.hypot(q.x - l[0], q.y - l[1]) > 1.2) scene.drawn.push([q.x, q.y]); return; }
    // Nothing held: the picture is pushed along, or turned in 3D.
    const [x, y] = toCell(p), l = pan ?? toCell(press.p); pan = [x, y]; if (set.view === "3d") { cam.turn = (cam.turn - (x - l[0]) * 1.4 + 360) % 360; cam.tilt = Math.max(0.12, Math.min(1.35, cam.tilt + (y - l[1]) * 0.03)); } else { const u = ZOOM[set.view][cam[set.view]]; cam.x -= (x - l[0]) * u; if (set.view === "above") cam.y += (y - l[1]) * u * 2; cam.free = true; }
  }
  function end(p, tap) {
    const was = press; press = null; pan = null; const q = was && (spot(p) ?? was.q), drawn = scene.drawn, ghost = scene.ghost; scene.drawn = null; scene.ghost = null; scene.hide = null; scene.picked = null; dirty = true; if (!was) return;
    if (ghost) { const x = Math.round(ghost.x * 10) / 10, y = Math.round(ghost.y * 10) / 10; if (!world.inside(x, y)) return say("That is off the map."); edit.move(was.thing, { x, y }); return say(`${cap(was.thing.kind)} moved.`); }
    if (was.thing && was.moved && was.thing.by === "real") return say("That is real map data. It stays.");
    if (set.tool === "zone" && drawn && !tap && drawn.length > 2) return lay(drawn);
    if (!tap || !q) return; if (!world.inside(q.x, q.y)) return say("That is off the map. Endless makes more.");
    const x = Math.round(q.x * 10) / 10, y = Math.round(q.y * 10) / 10;
    if (set.tool === "walk") { scene.goal = { x, y: set.view === "side" ? me.y : y }; cam.free = false; }
    else if (set.tool === "place") { if (was.thing) return say(`${cap(a(was.thing.kind))}. Drag it to move it.`); const kind = NAMES[set.kind]; if (world.road(x, y, 0) && kind !== "taxi") return say("Streets stay clear. Try beside it."); edit.place(kind, { x, y, ...(kind === "tree" || kind === "rock" ? { turn: Math.round(x * 37 + y * 11) % 360 } : kind === "taxi" ? { turn: way(x, y) } : {}) }); say(`${cap(a(kind))}. Drag it to move it.`); }
    else if (set.tool === "zone") { const z = zoneAt(q); if (z) { scene.zone = z.id; say(`Zone ${z.id}. Change it below.`); } else made({ at: [x, y], r: ROUND }); }
    else if (set.tool === "take") { const t = near(q, 1.5), z = t ? null : zoneAt(q); if (t && !edit.take(t)) return say("That is real map data. It stays."); if (z) { edit.take(z.id); scene.zone = null; } say(t ? `${cap(t.kind)} gone.` : z ? "Zone gone." : "Nothing there."); if (t || z) renew(); }
  }
  const way = (x, y) => { const r = world.road(x, y, 6); return r ? Math.round(Math.atan2(r.uy, r.ux) * 180 / Math.PI) : 0; };
  /** What a finger drew becomes a zone: its outline with fewer points, or from the side a stretch. */
  function lay(P) {
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), r = (v) => Math.round(v * 10) / 10;
    if (set.view === "side") return x1 - x0 < 3 ? say("Draw it a little longer.") : made({ box: [r(x0), r(me.y - 12), r(x1), r(me.y + 12)] });
    if (x1 - x0 < 4 || y1 - y0 < 4) return say("Draw right round it, like a loop."); const poly = []; for (const p of P) { const l = poly.at(-1); if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > Math.max(2, (x1 - x0 + y1 - y0) / 40)) poly.push([r(p[0]), r(p[1])]); } if (poly.length < 3) return say("Draw right round it, like a loop."); made({ poly });
  }
  function made(shape) { scene.zone = edit.zone({ ...shape, holds: "eagle", when: "arrive", odds: 1, most: 1, rest: 3, edge: 2, spot: { where: "ahead", up: [14, 20] } }); renew(); say("An eagle's zone. Walk into it."); }
  // (A changed map: what came from a zone that is gone goes too.)
  function renew() { const known = new Set((world.map.zones ?? []).map((z) => z.id)); scene.birds = scene.birds.filter((b) => known.has(b.zone)); if (!known.has(scene.zone)) scene.zone = null; zones.step(0, me); news(); dirty = true; }
  const ptr = createPointer({
    ...pointerOptions, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { begin(p); }, onDrag(p) { drag(p); }, onDragEnd(p) { end(p, false); },
    onTap(p) { if (inScene(p)) return end(p, true); press = null; const n = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(n.x, n.y); dirty = true; },
    onPinch(p, by) { press = null; scene.drawn = null; scene.ghost = null; scene.hide = null; zoom(by); }, onWheel(p, d) { if (inScene(p)) zoom(d > 0 ? 0.84 : 1.19); },
  });
  let wide = 1; function zoom(by) { dirty = true; if (set.view === "3d") { cam.far = Math.max(9, Math.min(90, cam.far / by)); return; } wide *= by; const k = wide > 1.18 ? -1 : wide < 0.85 ? 1 : 0; if (k) { wide = 1; cam[set.view] = Math.max(0, Math.min(ZOOM[set.view].length - 1, cam[set.view] + k)); } }

  /* ---- the buttons ---- */
  function widgets() {
    const { cols, rows } = hud, t = gui.theme, { mode } = box; let pressed = false; hud.clear(" ", 0, TRANSPARENT);
    const X = mode === "beside" ? box.w : 0, W = mode === "beside" ? box.side : cols; if (mode === "beside") hud.fill(X, 0, W, rows, " ", 0, look.ground); else { hud.fill(0, 0, cols, box.y, " ", 0, look.ground); hud.fill(0, box.y + box.h, cols, rows - box.y - box.h, " ", 0, look.ground); }
    gui.begin(hud, ptr.inside && !press ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const line = (x, y, w, list) => { const each = Math.floor(w / list.length), from = x + Math.floor((w - each * list.length) / 2); list.forEach(([id, name, label, lit, go], k) => { if (gui.button(id, from + k * each, y, name.length > each - 3 ? name.slice(0, each - 3) : name, { w: each - (each > 7 ? 1 : 0), h: 3, box: true, label, edge: lit ? t.accent : t.dim, fg: lit ? t.accent : t.ink })) { go(); pressed = true; dirty = true; } }); };
    const tabs = [["above", "ABOVE", "See it from above"], ["side", "SIDE", "See it from the side"], ["3d", "3D", "See it in 3D"]].map(([id, n, l]) => [id, n, l, set.view === id, () => { set.view = id; cam.free = false; }]);
    const tools = [["walk", "WALK", "Walk about", "Tap the ground to walk there."], ["place", "PLACE", "Put things down and move them", "Tap to place. Drag a thing to move it."], ["zone", "ZONE", "Draw a zone", set.view === "3d" ? "Tap for a round zone." : set.view === "side" ? "Drag along the ground for a zone." : "Draw a loop with your finger."], ["take", "TAKE", "Take things away", "Tap a thing to take it away."]].map(([id, n, l, s]) => [id, n, l, set.tool === id, () => { set.tool = id; if (id !== "zone") scene.zone = null; say(s); }]);
    const endless = !!world.map.endless?.on, more = [["undo", "UNDO", "One step back", false, () => { say(edit.undo() ? "One step back." : "Nothing to undo."); renew(); }], ["endless", "ENDLESS", endless ? "Endless ground is on" : "Endless ground is off", endless, () => { edit.set({ endless: { ...(world.map.endless ?? START.endless), on: !endless } }); if (endless && !world.inside(me.x, me.y)) { me.x = -2; me.y = 1; scene.goal = null; zones.jump(me.x, me.y); cam.free = false; } say(endless ? "The map ends at its edge again." : "Walk over the edge. It goes on."); }], ["text", "TEXT", "The map as text", false, () => sheet(toText(world.map))]];
    const z = scene.zone && (world.map.zones ?? []).find((q) => q.id === scene.zone), kind = NAMES[set.kind]; let own;
    if (set.tool === "place") own = [["less", "<", "The kind before", false, () => { set.kind = (set.kind + NAMES.length - 1) % NAMES.length; }], ["kind", kind.toUpperCase(), `What you put down: ${a(kind)}`, true, () => { set.kind = (set.kind + 1) % NAMES.length; }], ["more", ">", "The next kind", false, () => { set.kind = (set.kind + 1) % NAMES.length; }]];
    else if (set.tool === "zone" && z) own = [["holds", String(z.holds ?? "nothing").toUpperCase(), "What lives in it", true, () => { const crow = z.holds === "eagle"; edit.move(z.id, { holds: crow ? "crow" : "eagle", count: crow ? [3, 5] : undefined, most: crow ? 6 : 1, spot: crow ? { up: [4, 9] } : { where: "ahead", up: [14, 20] } }); renew(); say(crow ? "Crows live here now." : "An eagle lives here now."); }], ["odds", (z.odds ?? 1) >= 1 ? "ALWAYS" : `ODDS ${Math.round(z.odds * 100)}%`, "How likely it is", false, () => { const o = z.odds ?? 1, next = o > 0.9 ? 0.6 : o > 0.5 ? 0.3 : 1; edit.move(z.id, { odds: next }); renew(); say(next === 1 ? "It comes every time." : `It comes ${next * 10} times in 10.`); }], ["when", z.when === "start" ? "AT START" : "ARRIVING", "When it comes", false, () => { const now = z.when === "start"; edit.move(z.id, { when: now ? "arrive" : "start" }); scene.birds = scene.birds.filter((b) => b.zone !== z.id); const s = zones.save(); delete s.zones[z.id]; zones.load(s); renew(); say(now ? "It comes when you walk in." : "It is there from the start."); }]];
    else own = [["seed", `SEED ${world.map.seed ?? 1}`, "Other dice for what fills in", false, () => { edit.set({ seed: (world.map.seed ?? 1) % 99 + 1 }); say("Other trees. What you placed stays."); }], ["smooth", set.smooth ? "SMOOTH" : "8-BIT", "Movement in steps or smooth", set.smooth, () => { set.smooth = !set.smooth; }], ["colour", backing.on ? "COLOURS" : "INK ONLY", "Background colours, on or off", backing.on, () => { backing.on = !backing.on; }]];
    const tell = (x, y, w, n) => wrapText(told, w).slice(0, n).forEach((s, k) => gui.text(x, y + k, s, t.ink));
    if (mode === "desk") { const w = Math.min(39, Math.floor(cols / 4)); line(0, 0, w, tabs); tell(w + 2, 1, cols - w - 4, 1); const y = rows - 3, n = Math.floor((cols - 4) / 3); line(0, y, n, tools); line(n + 2, y, n, own); line(n * 2 + 4, y, n, more); }
    else if (mode === "beside") { const gap = rows >= 21 ? 1 : 0; line(X + 1, 0, W - 1, tabs); tell(X + 2, 3 + gap, W - 3, 2); line(X + 1, 5 + gap * 2, W - 1, tools); line(X + 1, 8 + gap * 2, W - 1, own); line(X + 1, 11 + gap * 2, W - 1, more); }
    else { line(0, 0, cols, tabs); tell(1, 3, cols - 2, 2); const y = box.y + box.h; line(0, y, cols, tools); line(0, y + 3, cols, own); line(0, y + 6, cols, more); }
    gui.end(); return pressed;
  }

  /* ---- what goes on ---- */
  function news() { for (const e of zones.step(0, me)) heard(e); }
  function heard(e) {
    if (e.type === "come") scene.birds.push({ id: e.id, zone: e.zone.id, kind: e.kind, x: e.x, y: e.y, up: e.up, from: [e.x, e.y, e.up], start: e.zone.when === "start", beat: 0, turn: 0, age: 0, n: scene.birds.length });
    if (e.type === "come" && e.kind === "eagle") say("An eagle! It saw you come in."); else if (e.type === "come" && e.zone.when !== "start") say("Crows fly up."); else if (e.type === "in" && e.zone.when !== "start") say(`You are in the zone ${e.zone.id}.`); else if (e.type === "out" && e.zone.when !== "start") say(`You left the zone ${e.zone.id}.`);
  }
  function step(dt) {
    scene.time += dt; const g = scene.goal; me.walks = false;
    if (g) { const dx = g.x - me.x, dy = g.y - me.y, d = Math.hypot(dx, dy), s = SPEED * dt; if (d <= s) { me.x = g.x; me.y = g.y; scene.goal = null; } else { me.x += dx / d * s; me.y += dy / d * s; me.turn = Math.atan2(dy, dx) * 180 / Math.PI; me.left = dx < 0; me.walks = true; } dirty = true; }
    for (const e of zones.step(dt, me)) heard(e);
    // (What a bird does is the page's: the zone only said that one came. An eagle comes down on you, goes round twice and is off; then there is room for the next.)
    for (const b of scene.birds) { b.age += dt; b.beat += dt * (b.kind === "eagle" ? 3.5 : 7); const big = b.kind === "eagle", x = b.x, y = b.y; if (big && !b.start && b.age > 9) { b.up += dt * 11; b.x += dt * 18; b.y += dt * 9; } else { const t = big && !b.start ? Math.min(1, b.age / 1.6) : 0, r = big ? 7 : 2.5 + (b.n % 3), q = b.age * (big ? 1.5 : 1.1) + b.n * 2.1, cx = b.from[0] + (me.x - b.from[0]) * t, cy = b.from[1] + (me.y - b.from[1]) * t; b.x = cx + Math.cos(q) * r; b.y = cy + Math.sin(q) * r; b.up = b.from[2] + (7 - b.from[2]) * t + Math.sin(b.age * 1.3) * 0.7; } if (Math.hypot(b.x - x, b.y - y) > 1e-6) b.turn = Math.atan2(b.y - y, b.x - x) * 180 / Math.PI; }
    const gone = scene.birds.filter((b) => b.kind === "eagle" && !b.start && b.age > 13); if (gone.length) { for (const b of gone) zones.done(b.id); scene.birds = scene.birds.filter((b) => !gone.includes(b)); } if (scene.birds.length) dirty = true;
  }
  function draw() {
    const u = ZOOM[set.view]?.[cam[set.view]] ?? 1, aboveWide = grid.cols * u * 0.18, tallWide = grid.rows * u * 2 * 0.18;
    if (!cam.free) { if (Math.abs(me.x - cam.x) > aboveWide * 3 || Math.abs(me.y - cam.y) > tallWide * 3) { cam.x = me.x; cam.y = me.y; } cam.x = Math.max(me.x - aboveWide, Math.min(me.x + aboveWide, cam.x)); cam.y = Math.max(me.y - tallWide, Math.min(me.y + tallWide, cam.y)); } cam.up = world.height(cam.free ? cam.x : me.x, me.y);
    scene.zones = zones.zones(); at = views[set.view](grid, { ...cam, u }, scene); if (at.left) dirty = true; if (set.view !== "3d") backing.apply(grid); picture.draw(grid);
  }
  /** Keys, for a desk: the arrows walk, Z goes back. True if the key was one of these. */
  function key(k) {
    const way_ = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]; if (k === "z" || k === "Z") { say(edit.undo() ? "One step back." : "Nothing to undo."); renew(); return true; } if (!way_) return false;
    let [x, y] = way_; if (set.view === "3d") { const c = Math.cos(cam.turn * Math.PI / 180), s = Math.sin(cam.turn * Math.PI / 180), a = x, b = y; x = b * c + a * s; y = b * s - a * c; } const to = { x: me.x + x * 4, y: me.y + y * 4 }; if (world.inside(to.x, to.y)) { scene.goal = to; cam.free = false; dirty = true; } return true;
  }
  const loop = createLoop({
    step: 1 / 30, maxSteps: 3, ...loopOptions,
    update(dt) { if (!still || scene.goal) step(dt); },
    render() { if (!grid) return; const k = set.smooth ? loop.time : Math.floor(loop.time * 12); if (!dirty || (k === seen && !press)) return; seen = k; dirty = false; if (widgets()) widgets(); words.draw(hud); draw(); },
  });
  fit(); zones.step(0, me).forEach(heard); told = "Tap the ground to walk there.";
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return {
    fit, loop, ptr, gui, set, backing, detach, world, edit, me, scene, cam, get zones() { return zones; }, get shown() { return grid; }, get hud() { return hud; }, get box() { return box; }, get told() { return told; },
    /** Puts a map from text in place of this one: what is wrong with it, in sentences; only what can't be read at all is refused. */
    use(text) { const { map, problems } = fromText(text, { kinds: MODELS, locked: { city: STREETS } }); if (!map) return problems; if (map.form === "side") return ["This page needs a map with form \"land\"."]; edit.open(map); scene.birds = []; zones = createZones(world); me.x = -2; me.y = 1; scene.goal = null; cam.free = false; renew(); say("That is your map now."); return problems; },
    key,
    fresh() { edit.open(START); scene.birds = []; zones = createZones(world); me.x = -2; me.y = 1; scene.goal = null; cam.free = false; renew(); say("The first map again. Undo brings yours back."); },
  };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const el = (id) => /** @type {any} */ (document.getElementById(id)), canvas = el("picture"), over = el("words"), stage = canvas.parentElement, page = el("sheet"), text = el("text"), note = el("note");
  const store = { get: () => localStorage.getItem(KEY), set: (s) => localStorage.setItem(KEY, s) };
  const app = createApp({ canvas, over, store, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches, sheet(s) { text.value = s; note.textContent = "This is the whole map. Copy it, or change it here."; page.hidden = false; text.focus({ preventScroll: true }); text.setSelectionRange(0, 0); text.scrollTop = 0; } });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn, name === "onwheel" ? { passive: false } : undefined);
  addEventListener("keydown", (e) => { if (page.hidden && !e.altKey && (!(e.ctrlKey || e.metaKey) || e.key === "z") && !(e.target instanceof HTMLButtonElement) && app.key(e.key)) e.preventDefault(); });
  const shut = () => { page.hidden = true; }; el("close").onclick = shut; page.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  el("copy").onclick = async () => { try { await navigator.clipboard.writeText(text.value); note.textContent = "Copied."; } catch { text.focus(); text.select(); note.textContent = "Press Copy in your phone's menu: it is all selected."; } };
  el("use").onclick = () => { const l = app.use(text.value); if (l.length) note.textContent = l.slice(0, 3).join(" ") + (l.length > 3 ? ` And ${l.length - 3} more.` : ""); else shut(); };
  el("again").onclick = () => { app.fresh(); shut(); };
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
