// A ship to sink. She is a list of parts (ships.js) that fried-shipyard reads and fried-hulls floats on the sea of fried-sea; the balls are fried-shot's, and
// fried-hulls-mesh draws every plank and every ball. A raft with a gun lies beside her: press shoot and watch the ball go, or tap where it is to go. Blow her up, moor her, drag to look round.
// Every button says what pressing it does, and the line on top what came of it.
import { createGrid, createGridRenderer, mixColor, quantize, TRANSPARENT } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { createCardRenderer } from "../../addons/fried-card.js";
import { MATERIALS } from "../../addons/fried-materials.js";
import { blown, createSea } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
import { createHulls, FEELS, rehearse } from "../../addons/fried-hulls.js";
import { createHullMesh, createShotMesh } from "../../addons/fried-hulls-mesh.js";
import { readShip } from "../../addons/fried-shipyard.js";
import { createShots, PACE, SHOT } from "../../addons/fried-shot.js";
import { createWait } from "../graphics-card/wait.js";
import { CARD_SKY } from "../maps/scene.js";
import { createFlakes } from "./flakes.js";
import { gunRaft, ketch, MUZZLE, wharf } from "./ships.js";

const HEAD = 2, WIDTHS = [12, 10, 9, 8, 7, 6, 5, 4, 3], STRONGEST = 24, MOST_POWDER = 200, VIEWS = ["beside", "above", "on deck"], DEEP = 9, ROUNDS = 3, GUN = { ...SHOT[24], speed: 430 }, SLOW = 0.025, OFF = [9, 19], FIRST = "Press shoot and watch the ball.";
// Where the gun is pointed, one after the other, in her own frame: along her, up, and how far out to the side the gun is on. At her side, under the water, at her mainmast.
const AIMS = [[7.6, 1.95, 2], [9.2, 1.2, 1.8], [9.6, 5.6, 0], [5.4, 1.2, 1.8], [11.2, 2, 1.9], [10.6, 1.25, 1.7], [9.6, 5.9, 0], [7, 1.2, 1.8]];
const COLORS = [0x0f4a66, 0x135c78, 0x186f89, 0x1f829a, 0x2b97ab, 0x45adb8, 0x6fc6c6], FOAM = 0xe9fbff, TOP = 0x4f93c8, LOW = 0xb8d4e0, GREY = { limestone: 0x8c8a84, oak: 0x8a5a32, pine: 0xc69a5c, canvas: 0xf0e6cc, "cast iron": 0x40464e };
const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ms = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(0)), clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** `size()` says how big the page is, `clock` counts milliseconds (tests give their own). `still`: nothing moves until it is touched, and nothing flashes, for who asks for less motion. */
export function createApp({ canvas, cardCanvas = null, over, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, makeCard = createCardRenderer, makeCanvas = () => document.createElement("canvas"), clock = () => performance.now(), still = false }) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), mesh = createMeshRenderer(), picture = createGridRenderer({ canvas, pixels: true, fill: 1.12, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions }), gui = createGridUi({ ...look.ui, select: look.ground });
  const set = { wind: 6, powder: 40, width: 5, view: "beside", arcade: true, moored: false, stepped: true, yaw: 0.75, pitch: 0.4, far: 1 }, plans = { ketch: readShip(ketch()), raft: readShip(gunRaft()), wharf: readShip(wharf({ deep: DEEP })) }, sea = createSea({ water: MATERIALS["sea water"] }), flakes = createFlakes({ calm: still });
  const eye = { at: [0, 1, 0], pos: [0, 6, 20], look: [0, 1, 0], fov: 46 }; let home = [0, 0], hulls = null, shots = null, ship = null, raft = null, lines = [], balls = null, watch = null, wood = null, cloth = null, began = 0, gone = 0, shot = 0, boom = 0, ashore = 0.75;
  let grid = null, hud = null, plan = null, dirty = true, bars = [], held = null, from = null, says = still ? "Held still. Touch it to go." : FIRST, told = /** @type {string[] | null} */ (null), card = null, onCard = false, job = null, wait = null, drawn = -1e9, wrote = -1e9, shown = false, last = null;
  if (cardCanvas) { try { card = makeCard({ canvas: cardCanvas, sky: CARD_SKY, fill: 1.12, changed: () => { dirty = true; }, ...rendererOptions }); } catch { /* a browser without it draws the other way */ } cardCanvas.style.visibility = "hidden"; }

  // ---- what there is
  const winds = (w) => blown(w, { toward: 55, ...(set.moored ? { depth: DEEP } : null) });
  function begin() {
    sea.set({ depth: set.moored ? DEEP : Infinity, ...winds(set.wind) }); hulls = createHulls({ sea, ground: set.moored ? -DEEP : -40, feel: set.arcade ? FEELS.arcade : FEELS.real, seed: 1 + shot }); shots = createShots(hulls, { pace: set.arcade ? SLOW : PACE.real }); balls = createShotMesh(shots, { least: 2.4 }); watch = null; wood = createHullMesh(hulls, { colors: GREY }); cloth = createSeaMesh(sea, { colors: COLORS, foam: FOAM, skip: hulls.dry }); flakes.clear();
    ship = hulls.launch(plans.ketch, { x: 0, z: 0 }); raft = hulls.launch(plans.raft, { x: OFF[0], z: OFF[1], toward: 180 + (Math.atan2(OFF[1], OFF[0]) * 180) / Math.PI }); lines = [[0.4, -2], [0.4, 2], [6, -2], [6, 2]].map(([x, z]) => { const p = raft.part.reduce((a, q) => (Math.hypot(hulls.rest[q * 3] - 3.2, hulls.rest[q * 3 + 2] - z) < Math.hypot(hulls.rest[a * 3] - 3.2, hulls.rest[a * 3 + 2] - z) ? q : a)), at = hulls.spot(raft, x, 0.3, z), t = hulls.tie(p, [x, 0.3, z], -1, [at.x, 0.3, at.z], { long: 0.9, strong: 1e6 }); t.hidden = true; return [t, at.x, at.z]; }); if (set.moored) { const w = hulls.launch(plans.wharf, { x: 0, y: 0, z: -6.1 }), post = (x) => w.part.reduce((best, p) => (hulls.rest[p * 3 + 1] > 0 && hulls.rest[p * 3 + 2] > 3 && Math.abs(hulls.rest[p * 3] - x) < Math.abs(hulls.rest[best * 3] - x) ? p : best), w.part[w.part.length - 1]); for (const [x, px] of [[1.2, 1], [14.6, 23]]) { const p = post(px), b = nearest(x); hulls.tie(b, [hulls.rest[b * 3], hulls.rest[b * 3 + 1], hulls.rest[b * 3 + 2]], p, [hulls.rest[p * 3], 2.2, hulls.rest[p * 3 + 2]], { strong: 9e4 }); } }
    home = [hulls.pos[ship.hull * 3], hulls.pos[ship.hull * 3 + 2]]; eye.at = [0, 1, 0]; began = hulls.time; gone = 0; shown = false; dirty = true;
  }
  const nearest = (x) => { let best = ship.part[0], far = Infinity; for (const p of ship.part) { const d = Math.abs(hulls.rest[p * 3] - x) + Math.abs(hulls.rest[p * 3 + 1] - 2.4) + Math.abs(hulls.rest[p * 3 + 2] + 1.6); if (d < far) { far = d; best = p; } } return best; };
  const where = () => { let b = ship.hull >= 0 && !gone ? ship.hull : hulls.heaviest(); if (gone) { let least = Infinity; for (let i = 0; i < hulls.on.length; i++) if (hulls.on[i] && !hulls.held[i] && hulls.pos[i * 3 + 1] > -2 && hulls.im[i] < least) { least = hulls.im[i]; b = i; } } return b < 0 ? null : [hulls.pos[b * 3], hulls.pos[b * 3 + 1], hulls.pos[b * 3 + 2]]; };

  // ---- what is done with her
  /** A 24-pound ball from the gun on the raft to a place in the world. */
  function fireAt(x, y, z) {
    if (gone) { says = "She's gone. Press new ship."; return; }
    const m = raft.hull >= 0 ? hulls.spot(raft, ...MUZZLE) : null; if (!m) { says = "The gun raft is broken. New ship?"; return; } const at = [m.x, m.y, m.z], v = shots.aim(at, [x, y, z], GUN); shots.fire({ at, v, mass: GUN.mass, radius: GUN.radius, who: ++shot }); hulls.kick(raft.hull, -v[0] * GUN.mass, 0, -v[2] * GUN.mass, m.x, hulls.pos[raft.hull * 3 + 1], m.z);
    watch = { who: shot, name: "", role: "", snapped: false, holes: ship.holes.length, wet: false, over: 0 }; says = set.arcade ? "Fired! Follow the ball." : "Fired! Too fast to see.";
  }
  function fire() { const stands = ship.hull >= 0 && plans.ketch.list.every((p, i) => p.name !== "mainmast 3" || hulls.of[hulls.partOf(ship, i)] === ship.hull), all = stands ? AIMS : AIMS.filter((q) => q[2]), a = all[shot % all.length], b = raft.hull * 3, side = ship.hull >= 0 && b >= 0 && hulls.back(ship, hulls.pos[b], hulls.pos[b + 1], hulls.pos[b + 2]).z < 0 ? -1 : 1, p = ship.hull >= 0 && !gone ? hulls.spot(ship, a[0], a[1], a[2] * side) : null, q = p || (() => { const w = where(); return { x: w[0], y: w[1], z: w[2] }; })(); fireAt(q.x, q.y, q.z); }
  // What a shot did, in words for somebody who never saw a ship: what was hit, and whether water comes in.
  function follow(e) {
    if (!watch || e.who !== watch.who) { if (watch && e.what === "snap" && watch.name) watch.snapped = true; return; }
    if (e.what === "splash") watch.wet = true; if (e.what !== "hit" || hulls.ship[hulls.of[e.part]] !== ship.id) return; const it = plans.ketch.list[hulls.mark[e.part]]; if (!it || watch.name) return;
    watch.role = it.role; watch.name = plain(it); if (!gone) says = `Hit! Right in her ${watch.name}.`; dirty = true;
  }
  const plain = (it) => (it.role === "skin" ? "side" : it.role === "rail" ? "rail" : it.role === "sail" ? (/jib/.test(it.name) ? "red sail" : "white sail") : it.role === "wall" ? "inner wall" : it.name.replace(/starboard |port | \(.*\)|,.*| ?\d+$/g, ""));
  const near = (s) => { const p = where(); return !!p && (s.x - p[0]) * s.vx + (s.z - p[2]) * s.vz < 6 * Math.hypot(s.vx, s.vz); };   // it may still hit her
  function tellShot() {
    if (gone) { watch = null; return; }
    const made = ship.holes.slice(watch.holes), low = made.some((h) => { const q = hulls.spot(ship, h.x, h.y, h.z); return q && q.y < sea.level(q.x, q.z) + 0.25; }); dirty = true;
    says = watch.snapped && watch.role === "mast" ? `Her ${watch.name} breaks!` : low ? "Holed at the water: she leaks!" : made.length ? "Holed, but above the water." : watch.name ? `Hit her ${watch.name}. No new leak.` : watch.wet ? "Splash! That one missed her." : "That one missed her."; watch = null;
  }
  function powder() { const p = where(); if (!p) return; const q = ship.hull >= 0 ? hulls.spot(ship, 8, 1, 0) : { x: p[0], y: p[1], z: p[2] }, n = hulls.blast(q.x, q.y, q.z, { powder: set.powder }); void n; says = `Boom! ${set.powder} kg under her deck.`; watch = null; boom = hulls.time + 1.5; dirty = true; }
  const whole = () => (ship.hull < 0 ? 0 : hulls.parts[ship.hull].length / plans.ketch.parts.length);
  /** A ball where the picture shows (x, y), 0 to 1 across and down. */
  function tap(x, y) { const cam = createCamera(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }), a = cam.unproject(x * grid.cols, y * grid.rows, { n: cam.fw, offset: cam.fw[0] * (eye.pos[0] + cam.fw[0] * 10) + cam.fw[1] * (eye.pos[1] + cam.fw[1] * 10) + cam.fw[2] * (eye.pos[2] + cam.fw[2] * 10) }); if (!a) return; const d = [0, 1, 2].map((k) => (a[k] - eye.pos[k]) * 12), met = hulls.meet(eye.pos[0], eye.pos[1], eye.pos[2], d[0], d[1], d[2]); let t = met ? met.share : 1; if (d[1] < 0) t = Math.min(t, (sea.tide - eye.pos[1]) / d[1]); fireAt(eye.pos[0] + d[0] * t, eye.pos[1] + d[1] * t, eye.pos[2] + d[2] * t); }
  function setWind(v) { const w = Math.round(v); if (w === set.wind) return; set.wind = w; sea.set(winds(w), 3); says = w < 2 ? "Hardly any wind." : w < 9 ? "A breeze, and small waves." : w < 16 ? "A strong wind. The waves grow." : "A storm!"; }
  const slide = (p) => { if (held) { held.set(clamp((p.x - held.x - 1) / Math.max(1, held.w - 3), 0, 1)); dirty = true; } else if (from) { set.yaw = from.yaw - ((p.x - from.x) / hud.cols) * 3; set.pitch = clamp(from.pitch + ((p.y - from.y) / hud.rows) * 2, 0.04, 1.35); shown = false; } };
  const inside = (p) => p.y >= HEAD && p.y < hud.rows - plan.foot, ptr = createPointer({
    ...pointerOptions, dragPx: 6, toLocal: (x, y) => words.cellAt(x, y),
    onDown(p) { if (still) { still = false; says = FIRST; dirty = true; } held = bars.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + 3) || null; from = !held && inside(p) ? { x: p.x, y: p.y, yaw: set.yaw, pitch: set.pitch } : null; if (held) slide(p); },
    onMove: slide, onUp() { held = from = null; }, onPinch(_, by) { set.far = clamp(set.far / by, 0.45, 3); held = from = null; shown = false; }, onWheel(_, dy) { set.far = clamp(set.far * (dy > 0 ? 1.1 : 0.9), 0.45, 3); shown = false; },
    onTap(p) { const x = Math.floor(p.x), y = Math.floor(p.y); if (told) { told = null; dirty = true; return; } if (inside(p)) { if (!job) tap((p.x + 0.5) / hud.cols, (p.y - HEAD + 0.5) / (hud.rows - HEAD - plan.foot)); dirty = true; return; } if (bars.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 3)) return; const near = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(near.x, near.y); dirty = true; },
  });

  // ---- where everything goes
  function lay(cols) { const many = card ? 9 : 8, across = cols >= 76 ? many : 3, rows = Math.ceil(many / across), beside = cols >= 76; return { across, many, rows, beside, foot: rows * 3 + (beside ? 3 : 9), each: Math.floor((Math.min(cols, 150) - 1) / across) }; }
  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return; const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, uh = Math.max(1, Math.round((h < 700 ? 14 : 16) * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(20, Math.floor(h / uh + 1e-6)); if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    plan = lay(cols); words.resize(cols, rows, cols * uw, rows * uh, dpr); put(over, (w - cols * uw) / 2, 0); const down = HEAD * uh, tall = Math.max(40, (rows - HEAD - plan.foot) * uh), cw = Math.max(1, Math.round(set.width * dpr)) / dpr, c = Math.ceil(w / cw), r = Math.ceil(tall / (cw * 2));
    for (const [it, el] of [[picture, canvas], [card, cardCanvas]]) if (it) { it.resize(c, r, c * cw, r * cw * 2, dpr); put(el, (w - c * cw) / 2, down); el.style.clipPath = `inset(0 0 ${Math.max(0, r * cw * 2 - tall)}px)`; } if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r); dirty = true; shown = false;
  }

  // ---- the picture
  function aim() {
    const p = where() || eye.at, gun = gone || set.view === "on deck" ? -1 : raft.hull, tall = grid.rows * 2 > grid.cols * 1.05, s = Math.sin(set.yaw), c = Math.cos(set.yaw); for (let k = 0; k < 3; k++) { const to = k === 1 ? Math.max(1.5, p[1] + 2.5) : p[k] + (gun >= 0 ? (hulls.pos[gun * 3 + k] - p[k]) * 0.3 : 0); eye.at[k] += (to - eye.at[k]) * 0.12; } const [x, y, z] = eye.at; eye.fov = tall ? 58 : 44;
    // (Her eye stands across the deck from where it looks, so that there is always some of her before it.)
    if (set.view === "on deck" && ship.hull >= 0) { const e = set.yaw - 0.75, co = Math.cos(e), si = Math.sin(e), a = hulls.spot(ship, 8 - 6.1 * co, 4.3, 1.5 * co - 1.7 * si), b = hulls.spot(ship, 8 + 5 * co, 3.3, 1.5 * co - 1.7 * si + 11.1 * si - 0.5 * co); eye.pos = [a.x, Math.max(a.y, sea.level(a.x, a.z) + 0.6), a.z]; eye.look = [b.x, b.y - (set.pitch - 0.4) * 9, b.z]; eye.fov = tall ? 74 : 60; return; }
    const pitch = set.view === "above" ? Math.max(set.pitch, 1.1) : set.pitch, far = (tall ? 31 : 34) * set.far * (set.view === "above" ? 1.15 : 1), q = Math.cos(pitch) * far; eye.look = [x, y + (set.view === "above" ? -2 : 1.2), z]; eye.pos = [x + s * q, eye.look[1] + Math.sin(pitch) * far, z + c * q]; eye.pos[1] = Math.max(eye.pos[1], sea.level(eye.pos[0], eye.pos[2]) + 0.9);
  }
  const three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
  function scene(part) { const light = sceneLight(10, { turn: 150, glow: 0.5 }), view = { cols: grid.cols, rows: grid.rows, aspect: 2 }, holes = []; if (ship.hull >= 0) for (const h of ship.holes) if (hulls.partOf(ship, plans.ketch.skin[h.slot].part) >= 0) { const q = hulls.spot(ship, h.x, h.y, h.z); holes.push([q.x, q.y, q.z]); } cloth.draw(eye, view); wood.thick = clamp((Math.hypot(eye.pos[0] - eye.at[0], eye.pos[1] - eye.at[1], eye.pos[2] - eye.at[2]) * Math.tan((eye.fov * Math.PI) / 240)) / grid.rows, 0.08, 0.6); wood.draw(part); balls.draw(eye, view, part); flakes.draw(createCamera(eye, view), holes, (2 * Math.tan((eye.fov * Math.PI) / 360)) / grid.rows); return last = { scene: { camera: eye, meshes: [...cloth.meshes, ...wood.meshes, ...balls.meshes, ...flakes.meshes], ...light, creases: 70 } }; }
  const split = { shapes: [], letters: [], wait: [] };
  function paint({ scene: it }) {
    if (onCard && !card.lost) { try { if (card.render(it, { look, backing, rules: { own: { skyTop: three(TOP), skyLow: three(LOW), skyRows: grid.rows } } })) return true; } catch (e) { says = "The card can't draw this: " + String(e.message).slice(0, 60); onCard = false; dirty = true; } }
    const t = job ? clock() : 0; mesh.render(grid.clear(" ", 0, look.ground), it, { look, aspect: 2, backing }); for (let y = 0, i = 0; y < grid.rows; y++) { const sky = quantize(mixColor(TOP, LOW, Math.min(1, Math.floor((y / grid.rows) * 14) / 8)), 5); for (let x = 0; x < grid.cols; x++, i++) if (mesh.depth[i] === Infinity) grid.bg[i] = sky; } const u = job ? clock() : 0; picture.draw(grid); if (job) { split.shapes.push(u - t); split.letters.push(clock() - u); } return false;
  }

  // ---- how long it takes on this screen. Each is asked for in several rounds, as a phone isn't as fast at one moment as at the next: the middle one, and the lowest and the highest.
  function* measure() {
    wait ||= createWait(makeCanvas); const back = onCard, t0 = sea.time, found = {}, note = (k, v) => { (found[k] ||= []).push(v); }, other = { ground: -40 }, timed = (n, go) => { const t = clock(); for (let i = 0; i < n; i++) go(); return (clock() - t) / n; };
    rehearse(plans.ketch, { sea, times: 2 }); yield; const one = createHulls({ sea, ...other }); one.launch(plans.ketch); const six = createHulls({ sea, ...other }); for (let i = 0; i < 6; i++) six.launch(plans.ketch, { x: (i % 3) * 30, z: (i / 3 | 0) * 30 }); const loose = createHulls({ sea, ...other }); for (let i = 0; i < 70; i++) loose.add({ stuff: "oak", at: [(i % 6) * 1.3, 1 + Math.floor(i / 36) * 1.2, (Math.floor(i / 6) % 6) * 1.1], half: i % 3 ? [0.8, 0.12, 0.3] : [0.5, 0.4, 0.4] }); for (let k = 0; k < 4; k++) { for (let i = 0; i < 30; i++) loose.step(); yield; }
    for (let r = 0; r < ROUNDS; r++) {
      sea.step(0.4); note("sea", timed(20, () => { sea.time += 1 / 60; cloth.draw(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }); })); note("one", timed(60, one.step)); yield; note("six", timed(40, six.step)); yield; note("loose", timed(30, loose.step)); yield;
      const big = createHulls({ sea, ...other, seed: r + 2 }), S = big.launch(plans.ketch); for (let i = 0; i < 20; i++) big.step(); const q = big.spot(S, 8, 1, 0); big.blast(q.x, q.y, q.z, { powder: 200 }); let worst = 0; for (let i = 0; i < 40; i++) worst = Math.max(worst, timed(1, big.step)); note("blast", worst); yield; note("wood", timed(20, () => wood.draw(1))); yield;
      for (const way of card ? [false, true] : [false]) { onCard = way; const took = []; split.shapes.length = split.letters.length = split.wait.length = 0; for (let k = 0; k < 10; k++) { sea.step(1 / 30); aim(); const it = scene(1), t = clock(), by = paint(it); if (way !== by) { took.length = 0; break; } if (by) card.finish(); else wait(canvas); if (k > 1) took.push(clock() - t); if (k % 4 === 3) yield; } if (took.length) note(way ? "card" : "picture", middle(took)); }
    }
    const line = (name, k) => { const a = found[k]; return a ? `${name}: ${ms(middle(a))} (${ms(Math.min(...a))} to ${ms(Math.max(...a))})` : `${name}: no`; }, sum = ["sea", "one", "wood", "picture"].reduce((s, k) => s + middle(found[k]), 0); sea.time = t0; onCard = back;
    told = ["Milliseconds on this screen", `middle of ${ROUNDS} (lowest to highest)`, line("one ship", "one"), line("6 ships", "six"), line("70 pieces", "loose"), line("a big blast", "blast"), line("drawing her", "wood"), line("sea", "sea"), line(`${grid.cols}x${grid.rows}`, "picture"), ...(card ? [line("by the card", "card")] : []), `this page: ${ms(sum)} of 16.7`]; says = "Under 16.7 is smooth. Tap: back.";
  }

  function widgets() {
    const { cols, rows } = hud, t = gui.theme, y = rows - plan.foot; let pressed = false; hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, y, cols, plan.foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside && !held && !from ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: false } : { x: -1, y: -1, down: false });
    const b = ship.hull, lean = b >= 0 ? Math.round(Math.acos(clamp(hulls.rot[b * 9 + 4], -1, 1)) * 57.3) : 0, tons = ship.inside / 1000, full = Math.min(100, Math.round((tons / (plans.ketch.hollow * 1.025)) * 100)), state = gone ? `Lost in ${Math.floor(gone / 60)}:${String(Math.floor(gone % 60)).padStart(2, "0")}` : tons > 0.05 ? `${Math.max(1, full)}% full of water` : "She is dry inside", right = gone ? `${hulls.count} pieces` : `leans ${lean}°`; gui.text(1, 0, state, gone || tons > 20 ? t.accent : t.ink); gui.text(cols - right.length - 1, 0, right, t.ink); gui.text(1, 1, says.slice(0, cols - 2), t.dim);
    const button = (id, k, text, on, go, label) => { if (gui.button(id, 1 + (k % plan.across) * plan.each, y + Math.floor(k / plan.across) * 3, text, { w: plan.each - 1, h: 3, box: true, on, edge: on ? t.accent : t.dim, label })) { go(); shown = false; pressed = true; } };
    button("fire", 0, "shoot", !shot && !gone, fire, "Shoot a cannonball at her"); button("powder", 1, "blow up", false, powder, `Set off ${set.powder} kg of powder under her deck`); button("new", 2, "new ship", !!gone, () => { begin(); says = "A new ship, good as new."; }, "Start again with a whole ship");
    button("view", 3, { beside: "from top", above: "on deck", "on deck": "outside" }[set.view], false, () => { const was = set.view; set.view = VIEWS[(VIEWS.indexOf(was) + 1) % 3]; if (set.view === "on deck") { ashore = set.yaw; set.yaw = 0.75; } else if (was === "on deck") set.yaw = ashore; says = { beside: "From outside. Drag to look round.", above: "From the top. Drag to look round.", "on deck": "On her deck. Drag to look round." }[set.view]; }, "Where the eye is: beside her, above her or on her deck"); button("moor", 4, set.moored ? "to sea" : "harbour", false, () => { set.moored = !set.moored; begin(); says = set.moored ? "Tied to a wharf with two ropes." : "Out on the open sea."; }, set.moored ? "Out on the open sea" : "Moor her to a wharf"); button("feel", 5, set.arcade ? "real" : "arcade", false, () => { set.arcade = !set.arcade; hulls.set(set.arcade ? FEELS.arcade : FEELS.real); shots.pace = set.arcade ? SLOW : PACE.real; says = set.arcade ? "Slow balls, and she sinks fast." : "Real: fast balls, slow sinking."; }, set.arcade ? "As in real life: balls too fast to see, and she takes minutes to sink" : "As in an arcade: balls you can follow, and she sinks fast");
    button("steps", 6, set.stepped ? "smooth" : "8-bit", false, () => { set.stepped = !set.stepped; says = set.stepped ? "Moves in steps, like 8-bit games." : "Moves as smoothly as it can."; }, set.stepped ? "Fifteen pictures a second" : "As many pictures as the screen can"); button("time", 7, "time it", !!job, () => { says = "Timing your screen. Hold on..."; told = null; job = measure(); }, "Measure this screen"); if (card) button("card", 8, onCard ? "no card" : "card", onCard, () => { onCard = !onCard; says = onCard ? "The graphics card draws it now." : "The processor draws it now."; }, "Drawn by the graphics card");
    bars = []; const wide = Math.min(cols, 150) - 1, bar = (id, k, label, value, now, change) => {
      const w = plan.beside ? Math.floor(wide / 3) : cols - 2, b = { x: 1 + (plan.beside ? k * w : 0), y: y + plan.rows * 3 + (plan.beside ? 0 : k * 3), w: plan.beside ? w - 1 : w }; bars.push({ id, ...b, set: change }); gui.region(id, b.x, b.y, b.w, 3, { label, role: "slider", now: Math.round(now * 100), most: 100 });
      const inner = b.w - 2, at = Math.round(now * (inner - 1)); gui.text(b.x, b.y, label, t.dim); gui.text(b.x + b.w - value.length, b.y, value, t.ink); hud.put(b.x, b.y + 1, "[" + "=".repeat(at) + "O" + "-".repeat(inner - 1 - at) + "]", held && held.id === id ? t.accent : t.ink);
    };
    bar("wind", 0, "Wind", `${set.wind} m/s`, set.wind / STRONGEST, (v) => setWind(v * STRONGEST)); bar("powder", 1, "Blow up with", `${set.powder} kg`, (set.powder - 5) / (MOST_POWDER - 5), (v) => { set.powder = Math.round((5 + v * (MOST_POWDER - 5)) / 5) * 5; });
    bar("width", 2, "Letter size", `${set.width} x ${set.width * 2}`, WIDTHS.indexOf(set.width) / (WIDTHS.length - 1), (v) => { const w = WIDTHS[Math.round(v * (WIDTHS.length - 1))]; if (w !== set.width) { set.width = w; fit(); } });
    if (told) { const w = Math.min(cols, Math.max(...told.map((s) => s.length)) + 2), x = Math.max(0, Math.floor((cols - w) / 2)); hud.fill(x, HEAD, w, told.length + 1, " ", 0, look.ground); told.forEach((s, i) => gui.text(x + 1, HEAD + i, s.slice(0, cols - 1), i ? t.ink : t.accent)); }
    gui.end(); return pressed;
  }

  function step(dt) {
    sea.step(dt); shots.step(); hulls.step(); for (let i = shots.list.length - 1; i >= 0; i--) { const s = shots.list[i], p = where(); if (p && !near(s) && Math.hypot(s.x - p[0], s.z - p[2]) > 16) shots.list.splice(i, 1); } for (const e of hulls.events) { flakes.see(e); follow(e); if (e.what === "back" && !gone) { says = "She breaks her back!"; dirty = true; } else if (e.what === "rope" && !watch && !gone) { says = "A rope snaps."; dirty = true; } } hulls.events.length = 0;
    if (watch && (watch.name || !shots.list.some((s) => s.who === watch.who && near(s))) && (watch.over += dt) > (watch.name ? 0.9 : 0.4)) tellShot(); if (boom && hulls.time > boom && !gone) { boom = 0; const lost = Math.round((1 - whole()) * 100); says = lost > 3 ? `${lost}% of her is blown away.` : "She holds! Try a bigger blast."; dirty = true; }
    // (The gun raft keeps beside her: its four lines are hauled along as she drifts.)
    if (!gone && ship.hull >= 0) { const b = ship.hull * 3; for (const [t, x, z] of lines) { t.bx = x + hulls.pos[b] - home[0]; t.bz = z + hulls.pos[b + 2] - home[1]; } } flakes.step(dt, sea.level);
    if (!gone) { const p = ship.hull >= 0 ? hulls.spot(ship, 8, 2.8, 0) : null; const bits = p && hulls.parts[ship.hull].length < 0.35 * plans.ketch.parts.length; if (!p || bits || p.y < sea.level(p.x, p.z) - 1.2) { gone = Math.max(1, hulls.time - began); says = bits ? "Blown to pieces." : "She's gone. What floats, floats."; dirty = true; } } shown = false;
  }
  const loop = createLoop({
    step: 1 / 60, maxSteps: 4, ...loopOptions, update(dt) { if (!job && !still) step(dt); },
    render(alpha) {
      if (!grid) return; const now = clock(); if (job) { if (job.next().done) { job = null; dirty = true; } shown = false; } else if (!shown && (!set.stepped || now - drawn >= 1000 / 15 - 2 || from)) { aim(); paint(scene(set.stepped ? 1 : alpha)); drawn = now; shown = true; }
      canvas.style.visibility = onCard ? "hidden" : "visible"; if (cardCanvas) cardCanvas.style.visibility = onCard ? "visible" : "hidden"; if (dirty || now - wrote > 400) { dirty = false; wrote = now; if (widgets()) widgets(); words.draw(hud); }
    },
  });
  begin(); fit(); const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, set, sea, eye, plans, flakes, begin, fire, fireAt, powder, tap, step, detach, get hulls() { return hulls; }, get ship() { return ship; }, get shots() { return shots; }, get wood() { return wood; }, get cloth() { return cloth; }, get gone() { return gone; }, get grid() { return grid; }, get hud() { return hud; }, get plan() { return plan; }, get bars() { return bars; }, get says() { return says; }, get told() { return told; }, get card() { return card; }, get onCard() { return onCard; }, get busy() { return !!job; }, get last() { return last; } };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("picture")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, cardCanvas: /** @type {HTMLCanvasElement} */ (document.getElementById("card")), over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn); addEventListener("keydown", (e) => app.gui.key(e)); new ResizeObserver(() => app.fit()).observe(stage); app.loop.start(); setTimeout(() => rehearse(app.plans.ketch, { sea: app.sea, times: 2 }), 300); /** @type {any} */ (window).app = app;
}
