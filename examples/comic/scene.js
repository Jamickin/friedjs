// The world of the page examples/comic, without a page: a stone pier where things fall, break and burn (fried's own physics, in the plane z = 0), and behind it
// a sea with two fleets that shoot at each other (the page's own few sums, as a game has them). Nobody writes a word in here but the game's own two, SUNK and READY:
// what is heard, `comic` makes of what happens.
import { box, createSolids } from "../../addons/fried-solid.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createFloat } from "../../addons/fried-float.js";
import { createElements } from "../../addons/fried-elements.js";
import { createMaterials } from "../../addons/fried-materials.js";

export const PIER = { x0: -9, x1: 3, top: 2, deep: 3.2 }, SHIPS = 200, CRATE = { x: -7, y: 2, cols: 10, rows: 8, cell: 0.16 };
const LONG = 26, G = 9.81, FAST = 60;
const slab = (x, y, z, w, h, d) => { const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2, q = (...p) => [...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]]; return [...q([a, c, g], [b, c, g], [b, e, g], [a, e, g]), ...q([b, c, f], [a, c, f], [a, e, f], [b, e, f]), ...q([b, c, g], [b, c, f], [b, e, f], [b, e, g]), ...q([a, c, f], [a, c, g], [a, e, g], [a, e, f]), ...q([a, e, g], [b, e, g], [b, e, f], [a, e, f]), ...q([a, c, f], [b, c, f], [b, c, g], [a, c, g])]; };
const COLOR = { steel: 0xd8433a, glass: 0x9fe4f0, oak: 0xb98546, "cast iron": 0x484e56, granite: 0x8d8f8a, pine: 0xd2a25c };
// A heap of triangles in one colour, written anew each picture.
function heap(color, more = {}, room = 256) {
  let P = new Float32Array(room * 9), N = new Float32Array(room * 3); const h = { n: 0, entry: { mesh: { name: "heap", triangles: 0, positions: P, normals: N, stamp: 0 }, color, ...more },
    tri(ax, ay, az, bx, by, bz, cx, cy, cz) { if ((h.n + 1) * 9 > P.length) { const p = new Float32Array(P.length * 2), n = new Float32Array(N.length * 2); p.set(P); n.set(N); P = h.entry.mesh.positions = p; N = h.entry.mesh.normals = n; } const o = h.n * 9, u = bx - ax, v = by - ay, w = bz - az, q = cx - ax, r = cy - ay, s = cz - az; let nx = v * s - w * r, ny = w * q - u * s, nz = u * r - v * q; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz; N[h.n * 3] = nx / l; N[h.n * 3 + 1] = ny / l; N[h.n * 3 + 2] = nz / l; h.n++; },
    /** Triangles of `T`, turned by `a` about y, `k` times as big, at (x, y, z). */
    put(T, x, y, z, c, s, k = 1, sink = 0) { for (let i = 0; i < T.length; i += 9) h.tri(x + (T[i] * c - T[i + 2] * s) * k, y + T[i + 1] * k - sink, z + (T[i] * s + T[i + 2] * c) * k, x + (T[i + 3] * c - T[i + 5] * s) * k, y + T[i + 4] * k - sink, z + (T[i + 3] * s + T[i + 5] * c) * k, x + (T[i + 6] * c - T[i + 8] * s) * k, y + T[i + 7] * k - sink, z + (T[i + 6] * s + T[i + 8] * c) * k); },
    close() { h.entry.mesh.triangles = h.n; h.entry.mesh.stamp++; return h.entry; } }; return h;
}
// A ship, 26 m, her bow to +x: hull, deck, and two sails.
const HULL = (() => { const S = [[-13, 4.6, 2.6], [-6, 3.8, 3.4], [6, 3.8, 3.1], [13, 5, 0.3]], T = [], q = (a, b, c, d) => T.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 3; i++) { const [x, h, w] = S[i], [X, H, W] = S[i + 1]; for (const s of [-1, 1]) q([x, h, s * w], [x, -1, s * w * 0.6], [X, -1, s * W * 0.6], [X, H, s * W]); } q([-13, 4.6, -2.6], [-13, 4.6, 2.6], [-13, -1, 1.6], [-13, -1, -1.6]); return T; })();
const DECK = [-12, 3.2, -2.4, -12, 3.2, 2.4, 11, 3.4, 1, -12, 3.2, -2.4, 11, 3.4, 1, 11, 3.4, -1], sail = (x, w, h) => [x, 6, -w, x, 6, w, x + 1.4, 6 + h, w * 0.7, x, 6, -w, x + 1.4, 6 + h, w * 0.7, x + 1.4, 6 + h, -w * 0.7], SAILS = [...sail(-4.5, 5.6, 14), ...sail(4.5, 5, 12)];

/** comic: fried-comic's. pops: its words, for the game's own. */
export function createScene(comic, pops, { seed = 5 } = {}) {
  let dice = seed; const roll = () => { dice = (dice * 16807) % 2147483647; return dice / 2147483647; }, stuff = createMaterials();
  const W = { time: 0, battle: false, ships: /** @type {any[]} */ ([]), balls: /** @type {any[]} */ ([]), puffs: /** @type {any[]} */ ([]), chosen: /** @type {any} */ (null), fired: 0, landed: 0, fires: false };

  // ---- the pier: everything here is fried's, and tells `comic` by itself
  const solids = createSolids({ ground: { height: () => -7 } }), breaks = createBreaks(solids, { seed: 7 }), sea = createFloat({ level: 0, thick: stuff.get("sea water").density }); solids.meet = breaks.meet;
  const { x0, x1, top } = PIER; solids.add({ x: (x0 + x1) / 2, y: top - 4, w: x1 - x0, h: 8, held: true, ...stuff.part("granite"), tough: 0, data: "pier" });
  const fire = createElements(CRATE.cols, CRATE.rows, { water: false, lighting: false, seed: 3, spread: 0.5 }), spot = (x, y) => ({ x: CRATE.x + (x + 0.5) * CRATE.cell, y: CRATE.y + (CRATE.rows - y - 0.5) * CRATE.cell, z: 0.9 });
  const crate = () => { fire.clear(); fire.paint("fuel", 0, 0, CRATE.cols - 1, CRATE.rows - 1, { radius: 20, to: 1 }); W.fires = false; W.charred = 0; };
  const gone = (b) => { const i = solids.list.indexOf(b); if (i >= 0) solids.remove(b); };
  // No more than so many loose things: the oldest go.
  const room = (n) => { const loose = solids.list.filter((b) => b.data !== "pier"); while (loose.length > n) gone(loose.shift()); };
  W.can = () => { room(26); return solids.add({ x: -7.6, y: 5, vx: 2.6 + roll(), vy: 2.5, spin: -5 - roll() * 3, shapes: [{ points: box(0.5, 0.62), ...stuff.part("steel"), deep: 0.5, density: 60, bounce: 0.42, tough: 0, rings: true }], data: "can" }); };
  function trestle() { room(18); const p = stuff.part("granite"); for (const x of [-3.6, -1.4]) solids.add({ x, y: top + 0.35, w: 0.3, h: 0.7, ...p, tough: 0, deep: 1, data: "block" }); solids.add({ x: -2.5, y: top + 0.79, w: 2.9, h: 0.16, deep: 0.5, ...stuff.part("oak"), data: "plank" }); solids.add({ x: 0.7, y: top + 0.75, w: 0.14, h: 1.5, deep: 1, ...stuff.part("glass"), data: "pane" }); }
  W.smash = () => { for (const b of [...solids.list]) if (b.data === "plank" || b.data === "pane" || b.data === "block" || b.data === "ball" || b.data === "bit") gone(b); trestle(); const iron = stuff.ball("cast iron", 0.24); solids.add({ x: -2.5, y: 8.5, vy: -9, ...iron, data: "ball" }); W.later = { t: W.time + 0.9, go: () => solids.add({ x: -2.9, y: 3.5, vx: 15, vy: 0.5, ...stuff.ball("cast iron", 0.16), data: "ball" }) }; };
  W.light = () => { if (!W.fires) { crate(); fire.ignite(CRATE.cols >> 1, CRATE.rows - 2, 1.5); W.fires = true; W.lit = W.time; comic.happens("burn", CRATE.x + 1, CRATE.y + 1.2, 0.9, 600); return true; } fire.paint("wet", 0, 0, CRATE.cols - 1, CRATE.rows - 1, { radius: 20, to: 1 }); W.fires = false; return false; };

  // ---- the fleets, and what flies between them
  for (let i = 0; i < SHIPS; i++) { const col = i % 20, row = (i / 20) | 0, side = (col + (row >> 1)) % 2; W.ships.push({ i, side, x: (col - 9.5) * 38 + (row % 2) * 19 + (roll() - 0.5) * 12, z: -52 - row * 46 - (roll() - 0.5) * 18, yaw: (side ? Math.PI / 2 : -Math.PI / 2) + (roll() - 0.5) * 0.7, wait: roll() * 6, hp: 8, sink: 0, bob: roll() * 6 }); }
  const aimed = (from, to, fast) => { const dx = to[0] - from[0], dz = to[2] - from[2], t = Math.sqrt(dx * dx + dz * dz) / fast; return [dx / t, (to[1] - from[1]) / t + 0.5 * G * t, dz / t]; };
  // The ball's real energy, of 4.1 kg at 300 m/s: here it flies slower, so that it can be seen.
  const JOULES = 0.5 * 4.1 * 300 * 300;
  function shoot(x, y, z, to, k = 1, fast = FAST, wild = 22) { if (W.balls.length > 320) return; const v = aimed([x, y, z], [to.x + (roll() - 0.5) * wild, 2 + roll() * 2, to.z + (roll() - 0.5) * wild * 0.4], fast), b = { x, y, z, vx: v[0], vy: v[1], vz: v[2], to, k }; W.balls.push(b); W.fired++; if (W.puffs.length < 240) W.puffs.push({ x, y, z, t: W.time }); comic.shot(b, x, y, z, JOULES * k * k); }
  W.target = () => (W.chosen && W.chosen.sink === 0 ? W.chosen : W.ships[11].sink === 0 ? W.ships[11] : W.ships[12]);
  W.gun = () => { const to = W.target(); shoot(2.2, 3.6, -1, to, 4, 42, 12); return to; };
  function hits(b) { const s = b.to; if (s.sink > 0) return false; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = b.x - s.x, dz = b.z - s.z, a = dx * c + dz * n, e = -dx * n + dz * c; return Math.abs(a) < LONG / 2 && Math.abs(e) < 3.6 && b.y < 5.5 && b.y > -0.5; }
  W.step = (dt) => {
    W.time += dt; if (W.later && W.time > W.later.t) { const go = W.later.go; W.later = null; go(); }
    solids.step(comic.touch); breaks.step((pieces, at) => { for (const p of pieces) p.data = "bit"; comic.broke(pieces, at); }); sea.push(solids.list, dt); comic.water(solids.list); comic.moves(solids.list); for (const b of [...solids.list]) if (b.y < -5) gone(b);
    fire.update(W.time); comic.fire(fire, spot); if (W.fires && !fire.burning && W.time - W.lit > 1) W.fires = false;
    for (const s of W.ships) { if (s.sink > 0) { s.sink += dt * 1.6; if (s.sink > 26) { s.sink = 0; s.hp = 8; } continue; } s.bob += dt; if (!W.battle) continue; s.wait -= dt; if (s.wait <= 0) { s.wait = 2.5 + roll() * 3; let to = null; for (let k = 0; k < 6 && !to; k++) { const q = W.ships[s.i + [1, -1, 3, -3, 20, -20, 40, -40][Math.floor(roll() * 8)]]; if (q && q.side !== s.side && q.sink === 0) to = q; } if (to) { const d = Math.sqrt((to.x - s.x) ** 2 + (to.z - s.z) ** 2); shoot(s.x + ((to.x - s.x) / d) * 5, 3.6, s.z + ((to.z - s.z) / d) * 5, to); } } }
    for (let i = W.balls.length - 1; i >= 0; i--) { const b = W.balls[i]; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; comic.fly(b, b.x, b.y, b.z); let over = false;
      if (hits(b)) { over = true; W.landed++; const s = b.to; comic.landed(b); comic.happens(roll() < 0.35 ? "break" : "hit", b.x, 4, b.z, JOULES * b.k * b.k * 0.5, "oak", 60, 4.1); s.hp -= b.k; if (s.hp <= 0) { s.sink = 0.01; pops.add("SUNK", s.x, 14, s.z, { size: 2, color: 0xffffff, long: 1.6 }); comic.happens("blast", s.x, 6, s.z, 3e7); } } else if (b.y < 0) { over = true; comic.landed(b); comic.happens("splash", b.x, 0.5, b.z, JOULES * b.k * b.k * 0.3, null, 60, 4.1); }
      if (over) { W.balls[i] = W.balls[W.balls.length - 1]; W.balls.pop(); } }
    while (W.puffs.length && W.time - W.puffs[0].t > 1.1) W.puffs.shift();
  };
  /** The ship nearest to a spot of the picture, by project(x, y, z) -> { x, y } or null; no further off than `near`. */
  W.nearest = (x, y, near, project) => { let best = null, least = near * near; for (const s of W.ships) { if (s.sink > 0) continue; const p = project(s.x, 6, s.z); if (!p) continue; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < least) { least = d; best = s; } } return best; };

  // ---- what of it is drawn
  const H = { hull: heap(0x7a4d28, {}, 4096), deck: heap(0xd8b070, {}, 1024), white: heap(0xfaf3df, {}, 1024), red: heap(0xe2705a, {}, 1024), ball: heap(0xff6a1e, { emit: { ch: "@" }, shadow: false }, 1024), smoke: heap(0xe8e4da, {}, 1024), flame: heap(0xffb040, { emit: { ch: "*" }, shadow: false }), ember: heap(0xff6a24, { emit: { ch: "%" }, shadow: false }), char: heap(0x2c2420), wood: heap(0xc08c4a) }, ofStuff = {}, out = [];
  const pier = heap(0x9a9c96), gun = heap(0x30363c); pier.put(slab((x0 + x1) / 2, (top - 6) / 2, 0, x1 - x0, top + 6, PIER.deep * 2), 0, 0, 0, 1, 0); gun.put(slab(1.9, top + 0.9, -0.9, 0.55, 0.55, 2.6), 0, 0, 0, 1, 0); gun.put(slab(1.9, top + 0.3, -0.6, 0.9, 0.6, 1.6), 0, 0, 0, 1, 0);
  const star = (h, x, y, z, r) => { h.tri(x - r, y - r * 0.5, z, x + r, y - r * 0.5, z, x, y + r, z); h.tri(x - r, y + r * 0.4, z, x, y - r, z, x + r, y + r * 0.4, z); h.tri(x, y - r * 0.5, z - r, x, y - r * 0.5, z + r, x, y + r, z); h.tri(x - r, y, z - r, x + r, y, z + r, x + r, y, z - r); h.tri(x - r, y, z - r, x - r, y, z + r, x + r, y, z + r); };
  /** project: as above, with z, how far off; cell: how big a character is at one metre's distance, so that nothing vanishes between two. */
  W.draw = (project, cell, seaLevel) => {
    out.length = 0; for (const k in H) H[k].n = 0; for (const k in ofStuff) ofStuff[k].n = 0;
    for (const s of W.ships) { if (s.sink > 24) continue; const p = project(s.x, 5, s.z); if (!p || p.out) continue; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), y = seaLevel(s.x, s.z) * 0.6 - s.sink * 0.9; H.hull.put(HULL, s.x, y, s.z, c, n); H.deck.put(DECK, s.x, y, s.z, c, n); (s.side ? H.red : H.white).put(SAILS, s.x, y, s.z, c, n); }
    for (const b of W.balls) { const p = project(b.x, b.y, b.z); if (!p || p.out) continue; const r = Math.max(0.25 * b.k, p.z * cell * (b.k > 1 ? 1.9 : 0.9)), v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz); star(H.ball, b.x, b.y, b.z, r); for (let j = 1; j < 4; j++) star(H.smoke, b.x - (b.vx / v) * r * 1.7 * j, b.y - (b.vy / v) * r * 1.7 * j, b.z - (b.vz / v) * r * 1.7 * j, r * (1 - j * 0.2)); } for (const q of W.puffs) { const p = project(q.x, q.y, q.z); if (p && !p.out) star(H.smoke, q.x, q.y + (W.time - q.t) * 2, q.z, 1 + (W.time - q.t) * 2.4); }
    for (const b of solids.list) { if (b.data === "pier") continue; const c = Math.cos(b.angle), n = Math.sin(b.angle); for (const q of b.shapes) { const name = q.stuff || "pine", h = ofStuff[name] ||= heap(COLOR[name] ?? 0xb0a890), d = Math.max(0.12, Math.min(1, q.deep)) / 2, P = q.points || ROUND.map((v) => v * q.radius), at = (i, z) => { const x = (q.points ? 0 : q.x || 0) + P[i], y = (q.points ? 0 : q.y || 0) + P[i + 1]; return [b.x + x * c - y * n, b.y + x * n + y * c, z]; }, m = P.length / 2, f = at(0, d), g = at(0, -d); for (let i = 1; i + 1 < m; i++) { const u = at(i * 2, d), v = at(i * 2 + 2, d), r = at(i * 2, -d), s = at(i * 2 + 2, -d); h.tri(...f, ...u, ...v); h.tri(...g, ...s, ...r); } for (let i = 0; i < m; i++) { const j = (i + 1) % m, u = at(i * 2, d), v = at(j * 2, d), r = at(i * 2, -d), s = at(j * 2, -d); h.tri(...u, ...r, ...s); h.tri(...u, ...s, ...v); } } }
    const { cols, rows, cell: side } = CRATE, lick = Math.floor(W.time * 10); for (let i = 0; i < cols * rows; i++) { const x = i % cols, y = (i / cols) | 0, p = spot(x, y), burns = fire.burn[i] > 0, ash = fire.ash[i] > 0.5, h = side / 2, hi = burns ? H.ember : ash ? H.char : H.wood; if (ash && !burns && (x * 7 + y * 5) % 3 === 0) continue; hi.tri(p.x - h, p.y - h, p.z, p.x + h, p.y - h, p.z, p.x + h, p.y + h, p.z); hi.tri(p.x - h, p.y - h, p.z, p.x + h, p.y + h, p.z, p.x - h, p.y + h, p.z); if (burns && (i * 13 + lick * 7) % 5 < 2) { const u = p.y + 0.25 + ((i * 5 + lick * 3) % 7) * 0.13; H.flame.tri(p.x - 0.14, u, p.z + 0.1, p.x + 0.14, u, p.z + 0.1, p.x, u + 0.5, p.z + 0.1); } }
    for (const k in H) if (H[k].n) out.push(H[k].close()); for (const k in ofStuff) if (ofStuff[k].n) out.push(ofStuff[k].close()); out.push(pier.close(), gun.close()); return out;
  };
  Object.assign(W, { solids, fire, breaks, sea }); crate(); trestle(); W.can(); return W;
}
const ROUND = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2), Math.sin((i / 10) * Math.PI * 2)]).flat();
