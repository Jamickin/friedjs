// fried-shipyard.js -- optional addon: a ship is a list of parts, and everything else about her is worked out from it.
//
// What she weighs, what holds to what and how strongly, the hollow that carries
// her, her rooms, where water could come in, how deep she lies: none of it is
// written down anywhere. Change a plank in the list and she changes. So a
// builder in a game edits the list and nothing else, and a part is the same
// thing to the eye, to the sea and to a ball. A raft, a wharf or a wall is a
// list as well: they have no hollow, that's all.
//
//   import { checkShip, readShip } from "./fried-shipyard.js";
//   const plan = readShip({ name: "skiff", parts: [
//     { name: "keel", role: "keel", stuff: "oak", beam: [[0, 0, 0], [4, 0, 0]], wide: 0.1, high: 0.15 },
//     { name: "side", role: "skin", stuff: "pine", mirror: true, panel: [[0, 0, 0], [4, 0, 0], [4, 0.8, 0.9], [0, 0.8, 0.9]], thick: 0.03 }, ... ] });
//   plan.mass; plan.floats;                               // kg, and how far up from y = 0 the water will stand on her
//   checkShip(list).forEach((fault) => tell(fault.says));  // "She is open to the sea at the bow, on the starboard side, 1.2 m up."
//   const ship = hulls.launch(plan, { x: 0, z: 0 });      // fried-hulls.js
//
// Her own frame: metres, x from stern to bow, y up, z to starboard.
//
// A list: { name, parts, hatches, ropes, long, sections, seep, format: 1 }. A part: { name, group, role, stuff } and its shape, one of
//   panel: [4 corners, on the outside, round about], thick, fill    a stretch of planking; fill: how much of that thickness is wood (1), frames having gaps between them
//   beam:  [from, to], wide, high, tip                              a keel, a mast; tip: how wide it is at the far end
//   block: [x, y, z], size: [along x, up, across]                   a gun, a cask; its middle
// role: "skin" keeps the sea out, "deck" closes her above, "wall" stands between two rooms, "keel" holds her together: these carry her.
//       Anything else ("rail", "mast", "sail", "load", "crew", ...) doesn't. Two of role "sail" or "crew" hold only to what isn't (sails to each other).
// stuff: a name in fried-materials. And where it matters:
//   mirror: true    the same again on the other side (z turned round; "port" and "starboard" change places in its name and its group)
//   mass, bulk      kg, and m³ of water it pushes away, where they aren't those of a box of its stuff
//   held            J that it takes to get it loose, when that is less than its seams would take
//   lean            it comes loose when she leans so far that her mast points less than this upwards (1 upright, 0 on her side)
//   drifts          it floats out of a flooded hold, by the hatch
//   light, thin     nothing bumps into it; shot flies by it
//   fixed           it stands on the ground and never moves: what hangs together with it doesn't either
//   color           for the eye, 0xRRGGBB
// hatches: [{ at: [x, y, z], area }], ways in that are always open. ropes: [{ from, to, strong, long }], see fried-hulls' `tie`.

import { MATERIALS } from "./fried-materials.js";
import { matter } from "./fried-hulls.js";

/** How she is put together. seam: J to tear a metre of it open in oak; bends: how much of the wood's own strength a built hull has; seep: m³ a second that comes through a wall, for a metre of water against it. All three tuned, against real ships' ends. */
export const YARD = Object.freeze({ seam: 90e3, bends: 0.015, seep: 0.8, gap: 0.06, layers: 3, pace: 2 });
const CARRIES = new Set(["skin", "deck", "keel"]), SHAPES = ["panel", "beam", "block"], KNOWN = new Set(["name", "group", "role", "stuff", "panel", "beam", "block", "thick", "fill", "wide", "high", "tip", "size", "mirror", "mass", "bulk", "held", "lean", "drifts", "light", "thin", "fixed", "color", "mark"]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = (a) => Math.sqrt(dot(a, a)), unit = (a) => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (...p) => [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length), clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// A box and its eight corners: 0 to 3 round one face, 4 to 7 round the one behind it.
function boxed(at, half, axes, tip = 1) {
  const q = []; for (const e of [1, -1]) for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const k = s > 0 ? tip : 1; q.push([0, 1, 2].map((c) => at[c] + axes[c] * half[0] * s + axes[3 + c] * half[1] * t * k + axes[6 + c] * half[2] * e * k)); }
  return { at, half, axes, corners: q, area: 4 * half[0] * half[1] };
}
/** One part of a list as a box for the sums (`at`, `half`, `axes`: its three ways, one after the other) and eight `corners` for the eye. `inside(m)`: a place on the inner side of it, for a panel. */
export function shapeOf(p, inside = (m, _out) => [m[0], m[1] - 1, m[2]]) {
  if (p.panel) {
    const [a, b, c, d] = p.panel, m = mid(a, b, c, d), u = unit(sub(mid(b, c), mid(a, d))); let n = unit(cross(u, sub(mid(c, d), mid(a, b)))); if (dot(n, sub(m, inside(m, n))) < 0) n = n.map((v) => -v);
    const w = unit(cross(n, u)), t = p.thick, back = (q, k) => [q[0] - n[0] * k, q[1] - n[1] * k, q[2] - n[2] * k], hu = (size(sub(b, a)) + size(sub(c, d))) / 4, hw = (Math.abs(dot(sub(d, a), w)) + Math.abs(dot(sub(c, b), w))) / 4;
    // (`inner`: where the hollow begins. The gaps between her frames belong to it, as they are inside her planking.)
    return { at: back(m, t / 2), half: [hu, Math.max(0.01, hw), t / 2], axes: [...u, ...w, ...n], corners: [a, b, c, d, back(a, t), back(b, t), back(c, t), back(d, t)], area: 4 * hu * hw, inner: [a, b, c, d].map((q) => back(q, t * (p.fill || 1))) };
  }
  if (p.beam) {
    const [a, b] = p.beam, d = sub(b, a), u = unit(d), side = unit(Math.abs(u[1]) > 0.9 ? cross([1, 0, 0], u) : cross(u, [0, 1, 0])), up = unit(cross(side, u)), k = p.tip ? p.tip / p.wide : 1, s = (1 + k) / 2, axes = [...u, ...up, ...side], B = boxed(mid(a, b), [size(d) / 2, (p.high / 2) * s, (p.wide / 2) * s], axes);
    if (k !== 1) B.corners = boxed(mid(a, b), [size(d) / 2, p.high / 2, p.wide / 2], axes, k).corners; return B;
  }
  return boxed([...p.block], p.size.map((v) => v / 2), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
}
// Do two boxes come within `gap` of each other? Then how long a seam they share, and where its middle is.
function meet(a, b, gap) {
  for (let k = 0; k < 3; k++) if (a.lo[k] - gap > b.hi[k] + gap || b.lo[k] - gap > a.hi[k] + gap) return null;
  const T = sub(b.at, a.at), A = a.ways, B = b.ways, apart = (w) => { let r = gap; for (let k = 0; k < 3; k++) r += Math.abs(dot(A[k], w)) * a.half[k] + Math.abs(dot(B[k], w)) * b.half[k]; return Math.abs(dot(T, w)) > r; };
  for (let k = 0; k < 3; k++) if (apart(A[k]) || apart(B[k])) return null; for (const u of A) for (const v of B) { const c = cross(u, v), l = size(c); if (l > 0.1 && apart([c[0] / l, c[1] / l, c[2] / l])) return null; }
  let l = 0; const at = [0, 0, 0]; for (let k = 0; k < 3; k++) { const lo = Math.max(a.lo[k], b.lo[k]) - gap, hi = Math.min(a.hi[k], b.hi[k]) + gap; l += Math.max(0, hi - lo) ** 2; at[k] = (lo + hi) / 2; } return { long: Math.sqrt(l), at };
}

const turned = (s) => (typeof s === "string" ? s.replace(/port|starboard/gi, (w) => { const o = /^p/i.test(w) ? "starboard" : "port"; return w[0] === w[0].toUpperCase() ? o[0].toUpperCase() + o.slice(1) : o; }) : s), flip = (p) => [p[0], p[1], -p[2]];
/** The list with every `mirror`ed part written out on both sides. */
export function bothSides(parts) {
  return parts.flatMap((p) => { if (!p.mirror) return [p]; const { mirror, ...one } = p, two = { ...one, name: turned(one.name), group: turned(one.group) }; if (two.name === one.name && one.name) { one.name += " (starboard)"; two.name += " (port)"; } if (one.panel) two.panel = one.panel.map(flip); if (one.beam) two.beam = one.beam.map(flip); if (one.block) two.block = flip(one.block); return [one, two]; });
}
// What is wrong with one part, in words.
function wrong(p, stuff) {
  const bad = []; if (!p || typeof p !== "object") return ["isn't a part: { name, role, stuff, panel | beam | block }"]; const number = (v) => typeof v === "number" && Number.isFinite(v), spot = (q) => Array.isArray(q) && q.length === 3 && q.every(number), is = SHAPES.filter((s) => p[s] !== undefined);
  for (const k of Object.keys(p)) if (!KNOWN.has(k)) bad.push(`has a "${k}", which no part has`);
  if (!p.stuff) bad.push("has no stuff: what is it made of?"); else if (!(p.stuff in stuff)) bad.push(`is made of "${p.stuff}", which isn't in the table of materials`);
  if (is.length !== 1) bad.push(is.length ? `has ${is.length} shapes (${is.join(" and ")}); a part is one of them` : "has no shape: a panel, a beam or a block");
  else if (p.panel) { if (!Array.isArray(p.panel) || p.panel.length !== 4 || !p.panel.every(spot)) bad.push("needs four corners, [x, y, z] each"); else if (!(size(cross(sub(p.panel[2], p.panel[0]), sub(p.panel[3], p.panel[1]))) > 1e-4)) bad.push("has no area between its corners"); if (!(p.thick > 0)) bad.push("has no thickness"); }
  else if (p.beam) { if (!Array.isArray(p.beam) || p.beam.length !== 2 || !p.beam.every(spot)) bad.push("needs two ends, [x, y, z] each"); else if (!(size(sub(p.beam[1], p.beam[0])) > 1e-3)) bad.push("has no length"); if (!(p.wide > 0 && p.high > 0)) bad.push("needs to be so many metres wide and high"); }
  else { if (!spot(p.block)) bad.push("needs a middle, [x, y, z]"); if (!spot(p.size) || !p.size.every((v) => v > 0)) bad.push("needs a size, [along, up, across]"); }
  for (const k of ["mass", "bulk", "held", "fill", "tip"]) if (p[k] !== undefined && !(p[k] > 0)) bad.push(`has a ${k} that is no number above 0`); if (p.fill > 1) bad.push("is filled with more than there is room for (fill is 1 at most)"); return bad;
}

// Her hollow, measured: a plumb line every hand's breadth from the deck down to the skin. How high the lowest skin (or the highest deck) stands at (x, z); NaN where there is none.
function plumb(quads, x, z, top) {
  let best = NaN; for (const q of quads) { if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue; for (const t of q.tris) { const u = t[0] * x + t[1] * z + t[2], v = t[3] * x + t[4] * z + t[5]; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const y = u * t[6] + v * t[7] + (1 - u - v) * t[8]; if (best !== best || (top ? y > best : y < best)) best = y; } } return best;
}
function quad(p) {
  const tris = []; for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) { const a = p[i], b = p[j], c = p[k], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue; const e = (b[2] - c[2]) / d, f = (c[0] - b[0]) / d, g = (c[2] - a[2]) / d, h = (a[0] - c[0]) / d; tris.push([e, f, -e * c[0] - f * c[2], g, h, -g * c[0] - h * c[2], a[1], b[1], c[1]]); }
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[2]); return { tris, x0: Math.min(...xs) - 1e-6, x1: Math.max(...xs) + 1e-6, z0: Math.min(...zs) - 1e-6, z1: Math.max(...zs) + 1e-6 };
}

/**
 * Reads a list of parts into a plan that fried-hulls can launch, as often as you like. Throws, in words, at the first part that can't be one; `checkShip` tells the rest.
 * @param {any} ship
 * @param {{ stuff?: any }} [options]  stuff: a game's own table, what createMaterials() of fried-materials gives
 */
export function readShip(ship, { stuff = null } = {}) {
  if (!ship || !Array.isArray(ship.parts) || !ship.parts.length) throw new TypeError("readShip: a ship is { name, parts: [{ name, role, stuff, panel | beam | block }, ...] }"); if ((ship.format || 1) !== 1) throw new RangeError(`readShip: this list is of format ${ship.format}, and this fried knows format 1`);
  const table = stuff && stuff.get ? new Proxy({}, { has: (_, k) => stuff.has(k), get: (_, k) => stuff.get(k) }) : stuff || MATERIALS, list = bothSides(ship.parts);
  list.forEach((p, i) => { const bad = wrong(p, table); if (bad.length) throw new TypeError(`readShip: part ${i}${p && p.name ? ` ("${p.name}")` : ""} ${bad[0]}`); });
  // How long she is, and how high her middle: seen from there a panel's other side is the outside.
  const ends = (p) => p.panel || p.beam || [[p.block[0] - p.size[0] / 2, p.block[1] - p.size[1] / 2, 0], [p.block[0] + p.size[0] / 2, p.block[1] + p.size[1] / 2, 0]], frame = list.filter((p) => CARRIES.has(p.role)), all = (frame.length ? frame : list).flatMap(ends), skins = list.filter((p) => p.role === "skin").flatMap(ends), x0 = ship.long ? 0 : Math.min(...all.map((q) => q[0])), long = ship.long || Math.max(0.1, Math.max(...all.map((q) => q[0])) - x0), n = ship.sections || clamp(Math.round(long / YARD.pace), 1, 24), L = long / n;
  const low = Math.min(...(skins.length ? skins : all).map((q) => q[1])), top = Math.max(...(skins.length ? skins : all).map((q) => q[1])), high = ship.middle || (low + top) / 2, sectionOf = (x) => clamp(Math.floor((x - x0) / L), 0, n - 1);
  const inside = { deck: (m) => [m[0], m[1] - 1, m[2]], wall: (m) => [m[0] - 1, m[1], m[2]], other: (m, w) => (Math.abs(w[0]) > 0.8 ? [x0 + long / 2, m[1], m[2]] : [m[0], clamp(high, low, top), 0]) };
  const shapes = list.map((p) => { const s = shapeOf(p, inside[p.role] || inside.other), xs = [0, 1, 2].map((k) => Math.abs(s.axes[k]) * s.half[0] + Math.abs(s.axes[3 + k]) * s.half[1] + Math.abs(s.axes[6 + k]) * s.half[2]); s.lo = s.at.map((v, k) => v - xs[k]); s.hi = s.at.map((v, k) => v + xs[k]); s.ways = [0, 3, 6].map((k) => s.axes.slice(k, k + 3)); return s; });
  const skin = [], walls = [], parts = list.map((p, i) => {
    const s = shapes[i], m = matter(p.stuff, stuff), box = s.half[0] * s.half[1] * s.half[2] * 8 * (p.fill || 1), mass = p.mass || box * m.heavy, out = { mark: i, stuff: p.stuff, matter: m, at: s.at, half: s.half, axes: s.axes, corners: Float64Array.from(s.corners.flat()), fill: p.fill || 1, mass, bulk: p.bulk || (p.mass ? p.mass / m.heavy : box), light: !!p.light, thin: !!p.thin, lean: p.lean, drifts: !!p.drifts, fixed: !!p.fixed, sheet: p.role === "skin" || p.role === "deck", color: p.color, slot: -1, wall: -1 };
    if (out.sheet) { out.slot = skin.length; skin.push({ section: sectionOf(s.at[0]), at: s.at, area: s.area, part: i }); } if (p.role === "wall") { out.wall = clamp(Math.round((s.at[0] - x0) / L), 1, n - 1); walls.push({ ring: out.wall, part: i }); } return out;
  });
  // What holds to what: whatever touches. A seam is as strong as it is long.
  const bonds = [], rings = Array.from({ length: n + 1 }, (_, k) => ({ x: x0 + k * L, y: high, area: 0, bonds: [] })), wood = (i) => 4 * shapes[i].half[1] * shapes[i].half[2] * parts[i].fill, apart = (a, b) => (a === "sail" || a === "crew") && (b === "sail" || b === "crew") && !(a === "sail" && b === "sail");
  const order = shapes.map((_, i) => i).sort((a, b) => shapes[a].lo[0] - shapes[b].lo[0]);
  for (let u = 0; u < order.length; u++) for (let v = u + 1; v < order.length && shapes[order[v]].lo[0] <= shapes[order[u]].hi[0] + 2 * YARD.gap; v++) {
    const i = Math.min(order[u], order[v]), j = Math.max(order[u], order[v]), a = list[i], b = list[j]; if (apart(a.role, b.role)) continue; const m = meet(shapes[i], shapes[j], YARD.gap); if (!m) continue;
    const J = Math.min(a.held || Infinity, b.held || Infinity, YARD.seam * m.long * (Math.max(parts[i].matter.tough, parts[j].matter.tough) / MATERIALS.oak.tough)), k = bonds.length; bonds.push({ a: i, b: j, strong: J, at: m.at });
    if (CARRIES.has(a.role) && CARRIES.has(b.role)) { const xa = shapes[i].at[0], xb = shapes[j].at[0], r = Math.round(((xa + xb) / 2 - x0) / L); if (Math.abs(xa - xb) > L * 0.6 && r > 0 && r < n) { const w = Math.min(shapes[i].half[1], shapes[j].half[1]) * 2; rings[r].bonds.push({ bond: k, a: i, b: j, area: Math.min(wood(i), wood(j)) * Math.min(1, m.long / Math.max(0.2, w)) * (m.long > w * 0.6 ? 1 : 0.2), y: (shapes[i].at[1] + shapes[j].at[1]) / 2 }); } }
  }
  // (Each timber carries on into one other at a ring, the one it meets longest: no wood is counted twice.)
  for (const r of rings) { const left = new Set(), right = new Set(); r.bonds = r.bonds.sort((p, q) => q.area - p.area || p.bond - q.bond).filter((q) => { const [i, j] = shapes[q.a].at[0] < shapes[q.b].at[0] ? [q.a, q.b] : [q.b, q.a]; if (left.has(i) || right.has(j)) return false; left.add(i); right.add(j); return true; }); }
  // Her hollow in cells: three layers on either side of each stretch of her.
  const quads = (role) => list.flatMap((p, i) => (p.role === role && p.panel ? [quad(shapes[i].inner)] : [])), floor = quads("skin"), lid = quads("deck"), wide = floor.length ? Math.max(...floor.map((q) => Math.max(-q.z0, q.z1))) : 0, DX = L / 8, DZ = Math.max(0.02, wide / 32), cells = [], bottomAt = (x, z) => plumb(floor, x, z, false), lidAt = (x, z) => plumb(lid, x, z, true);
  if (floor.length && lid.length) for (let s = 0; s < n; s++) {
    const col = []; for (let q = 0; q < 8; q++) { const x = x0 + s * L + (q + 0.5) * DX; for (let z = -wide + DZ / 2; z < wide; z += DZ) { const a = bottomAt(x, z), b = lidAt(x, z); if (b > a + 0.03) col.push([x, z, a, b]); } } if (!col.length) continue;
    let lo = Infinity, hi = -Infinity, area = 0; for (const c of col) { lo = Math.min(lo, c[2]); hi = Math.max(hi, c[3]); area += ((c[3] - c[2]) * DZ) / 8; } for (const k of [s, s + 1]) if (area > rings[k].area) { rings[k].area = area; rings[k].y = (lo + hi) / 2; }
    for (const side of [-1, 1]) for (let l = 0; l < YARD.layers; l++) {
      const b0 = lo + ((hi - lo) * l) / YARD.layers, b1 = lo + ((hi - lo) * (l + 1)) / YARD.layers, M = [0, 0, 0], Q = [0, 0, 0]; let V = 0; for (const [x, z, y0, y1] of col) { if (z * side <= 0) continue; const a = Math.max(y0, b0), b = Math.min(y1, b1); if (b <= a) continue; const v = (b - a) * DX * DZ, P = [x, (a + b) / 2, z], own = [DX, b - a, DZ]; V += v; for (let k = 0; k < 3; k++) { M[k] += v * P[k]; Q[k] += v * (P[k] * P[k] + (own[k] * own[k]) / 12); } } if (V < 0.002) continue;
      const at = M.map((m) => m / V); cells.push({ at, half: Q.map((q, k) => Math.max(0.02, Math.sqrt(3 * Math.max(0, q / V - at[k] * at[k])))), size: V, section: s, side });
    }
  }
  // What lies in the hold takes up room there, and no sea gets at it as long as she is whole: [part, cell, m³], in a few pieces each.
  const holds = []; if (cells.length) list.forEach((p, i) => {
    if (parts[i].sheet) return; const s = shapes[i], each = Math.min(parts[i].bulk, s.half[0] * s.half[1] * s.half[2] * 8) / 27, into = new Map(); let in_ = 0;
    for (const a of [-2 / 3, 0, 2 / 3]) for (const b of [-2 / 3, 0, 2 / 3]) for (const c of [-2 / 3, 0, 2 / 3]) { const q = [0, 1, 2].map((k) => s.at[k] + s.axes[k] * s.half[0] * a + s.axes[3 + k] * s.half[1] * b + s.axes[6 + k] * s.half[2] * c); if (!(q[1] > bottomAt(q[0], q[2]) && q[1] < lidAt(q[0], q[2]))) continue; in_++; const sec = sectionOf(q[0]); let best = -1, far = Infinity; cells.forEach((e, k) => { if (e.section !== sec) return; const d = size(sub(e.at, q)); if (d < far) { far = d; best = k; } }); if (best >= 0) into.set(best, (into.get(best) || 0) + each); }
    if (in_ >= 14) for (const [cell, v] of into) holds.push([i, cell, v]);
  });
  const dry = new Set(holds.map((h) => h[0])), hatches = (ship.hatches || []).map((h) => ({ at: [...h.at], area: h.area, section: sectionOf(h.at[0]) })), mass = parts.reduce((m, p) => m + p.mass, 0), liquid = (stuff && stuff.get ? stuff.get("sea water") : MATERIALS["sea water"]).density;
  // The line she floats at: what she pushes aside up to there weighs as much as she does.
  const lies = (y) => { let v = 0; for (const c of cells) v += c.size * clamp((y - c.at[1] + c.half[1]) / (2 * c.half[1]), 0, 1); for (let i = 0; i < parts.length; i++) if (!dry.has(i)) { const s = shapes[i], r = Math.max(0.02, (s.hi[1] - s.lo[1]) / 2); v += parts[i].bulk * clamp((y - s.at[1] + r) / (2 * r), 0, 1); } return v * liquid; };
  let a = Math.min(...shapes.map((s) => s.lo[1])), b = Math.max(...shapes.map((s) => s.hi[1])); const sinks = lies(b) < mass; for (let k = 0; k < 40; k++) { const y = (a + b) / 2; if (lies(y) < mass) a = y; else b = y; }
  const groups = new Map(); list.forEach((p, i) => { const g = p.group || "parts"; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
  // How slim she is says how easily she goes ahead: a tenth of what it takes sideways for a sloop, a thirtieth for a galley.
  const sleek = cells.length ? clamp((0.7 * wide) / long, 0.03, 1) : 1;
  return { name: ship.name || "", ship, list, parts, shapes, bonds, rings, skin, walls, cells, holds, hatches, groups, ropes: ship.ropes || [], sections: n, long, from: x0, mass, floats: a, sinks, hollow: cells.reduce((m, c) => m + c.size, 0), bends: YARD.bends * matter("oak", stuff).bends, seep: ship.seep ?? YARD.seep, sleek, bottomAt, lidAt };
}

const at3 = (q) => `${q.toFixed(1)} m`;
/**
 * What is wrong with a list, in plain words, worst first: `[{ says, part, at }]`, empty for a sound ship. `part` is its place in `bothSides(ship.parts)`, -1 where it is about all of her.
 * It looks for parts that can't be parts, parts that hold to nothing, holes in her side and deck, what weighs more than she carries, and a top so heavy that she won't stand up.
 */
export function checkShip(ship, { stuff = null } = {}) {
  const faults = [], say = (says, part = -1, at = null) => { faults.push({ says, part, at }); }; if (!ship || !Array.isArray(ship.parts) || !ship.parts.length) { say("There are no parts."); return faults; } if ((ship.format || 1) !== 1) { say(`The list is of format ${ship.format}, and this fried knows format 1.`); return faults; }
  const table = stuff && stuff.get ? new Proxy({}, { has: (_, k) => stuff.has(k), get: (_, k) => stuff.get(k) }) : stuff || MATERIALS, list = ship.parts, called = (p, i) => (p && p.name ? p.name[0].toUpperCase() + p.name.slice(1) : `Part ${i + 1}`);
  list.forEach((p, i) => { for (const w of wrong(p, table)) say(`${called(p, i)} ${w}.`, i); }); if (faults.length) return faults;
  const plan = readShip(ship, { stuff }), { parts, shapes } = plan;
  // Who holds to whom: everything that isn't of one piece with most of her.
  const next = parts.map(() => []); for (const k of plan.bonds) { next[k.a].push(k.b); next[k.b].push(k.a); } const seen = new Int32Array(parts.length).fill(-1), sizes = []; for (let i = 0; i < parts.length; i++) { if (seen[i] >= 0) continue; const g = sizes.length, q = [i]; seen[i] = g; let m = 0; while (q.length) { const a = q.pop(); m += parts[a].mass; for (const b of next[a]) if (seen[b] < 0) { seen[b] = g; q.push(b); } } sizes.push(m); }
  const main = sizes.indexOf(Math.max(...sizes)), loose = plan.list.flatMap((p, i) => (seen[i] !== main ? [i] : [])); loose.slice(0, 6).forEach((i) => say(`${called(plan.list[i], i)} touches nothing, so it won't come along.`, i, shapes[i].at)); if (loose.length > 6) say(`And ${loose.length - 6} more parts touch nothing.`);
  const skin = plan.list.some((p) => p.role === "skin"), deck = plan.list.some((p) => p.role === "deck"); if (parts.some((p) => p.fixed)) return faults;
  if (skin && !deck) say("She has sides and no deck, so nothing says how high her hollow goes, and she carries no more than her wood does."); else if (skin && !plan.cells.length) say("There is no hollow between her skin and her deck.");
  if (plan.cells.length) for (const o of openings(plan)) say(o.says, -1, o.at);
  if (plan.sinks) say(`She weighs ${(plan.mass / 1000).toFixed(1)} t, which is more than she can carry, and sinks.`);
  else if (plan.cells.length) {
    const edge = Math.min(...plan.skin.filter((q) => plan.list[q.part].role === "deck").map((q) => shapes[q.part].lo[1])); if (plan.floats > edge - 0.05) say("Her deck lies under water.");
    for (const h of plan.hatches) if (h.at[1] < plan.floats + 0.05) say(`The hatch at ${at3(h.at[0] - plan.from)} from the stern lies under water.`, -1, h.at);
    // Does she stand up by herself? The middle of her weight against the point she swings about (metacentre).
    let V = 0, by = 0, I = 0, gy = 0; for (const p of parts) gy += p.mass * p.at[1]; gy /= plan.mass; for (const c of plan.cells) { const f = clamp((plan.floats - c.at[1] + c.half[1]) / (2 * c.half[1]), 0, 1); V += c.size * f; by += c.size * f * (c.at[1] - c.half[1] * (1 - f)); if (f > 0 && f < 1) { const A = c.size / (2 * c.half[1]); I += A * (c.at[2] * c.at[2] + (c.half[2] * c.half[2]) / 3); } } const lift = by / V + I / V - gy; if (lift < 0.05) say(`She is too heavy above, or too light below, and falls over (by ${Math.abs(lift).toFixed(2)} m).`);
  }
  return faults;
}
// The sea let in from all round, a hand's breadth at a time: where does it get into her hold?
function openings(plan) {
  const { shapes, list, cells } = plan, sheets = list.flatMap((p, i) => (p.role === "skin" || p.role === "deck" || p.role === "keel" ? [shapes[i]] : [])), lo = [0, 1, 2].map((k) => Math.min(...sheets.map((s) => s.lo[k])) - 0.5), hi = [0, 1, 2].map((k) => Math.max(...sheets.map((s) => s.hi[k])) + 0.5), step = clamp(Math.cbrt(((hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2])) / 120000), 0.04, 0.5), N = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / step)), at = (i, j, k) => (i * N[1] + j) * N[2] + k, full = new Uint8Array(N[0] * N[1] * N[2]), place = (i, k) => lo[k] + (i + 0.5) * step;
  const front = [0, 0, 0], behind = [0, 0, 0], onFace = (c, o, k, u, nu, v, nv) => { const a = c[o][k] + ((c[o + 1][k] - c[o][k]) * u) / nu, b = c[o + 3][k] + ((c[o + 2][k] - c[o + 3][k]) * u) / nu; return a + ((b - a) * v) / nv; }, cellOf = (k, t, nt) => clamp(Math.floor((front[k] + ((behind[k] - front[k]) * t) / nt - lo[k]) / step), 0, N[k] - 1);
  for (const s of sheets) {
    // (A panel of four corners may be twisted: followed along its own face, and a little wider than it is, so that two that meet leave no crack.)
    const c = s.corners, steps = (a, b) => Math.max(1, Math.ceil(size(sub(c[a], c[b])) / (step * 0.45))), nu = Math.max(steps(0, 1), steps(3, 2)), nv = Math.max(steps(0, 3), steps(1, 2)), nt = Math.max(1, Math.ceil(size(sub(c[0], c[4])) / (step * 0.45)));
    for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) for (let k = 0; k < 3; k++) { front[k] = onFace(c, 0, k, u, nu, v, nv); behind[k] = onFace(c, 4, k, u, nu, v, nv); if (k < 2) continue; for (let t = 0; t <= nt; t++) full[at(cellOf(0, t, nt), cellOf(1, t, nt), cellOf(2, t, nt))] = 1; }
  }
  const from = new Int32Array(full.length).fill(-2), q = new Int32Array(full.length), row = N[2], slab = N[1] * N[2]; from[0] = -1; let many = 1; const wet = (p, o) => { if (full[p] || from[p] !== -2) return; from[p] = o; q[many++] = p; };
  for (let h = 0; h < many; h++) { const o = q[h], k = o % row, j = ((o / row) | 0) % N[1], i = (o / slab) | 0; if (i + 1 < N[0]) wet(o + slab, o); if (i > 0) wet(o - slab, o); if (j + 1 < N[1]) wet(o + row, o); if (j > 0) wet(o - row, o); if (k + 1 < row) wet(o + 1, o); if (k > 0) wet(o - 1, o); }
  const out = [], told = new Set(), held = (x, y, z) => { const a = plan.bottomAt(x, z), b = plan.lidAt(x, z); return y > a && y < b; };
  for (const c of [...cells].sort((a, b) => a.at[1] - b.at[1])) {
    let o = at(...c.at.map((v, k) => clamp(Math.floor((v - lo[k]) / step), 0, N[k] - 1))); if (from[o] === -2) continue;
    // Back along the way the water came: the first spot that isn't between skin and deck any more is the hole.
    let x = 0, y = 0, z = 0; while (o >= 0) { z = place(o % N[2], 2); y = place(((o / N[2]) | 0) % N[1], 1); x = place((o / (N[1] * N[2])) | 0, 0); if (!held(x, y, z)) break; o = from[o]; }
    const far = (x - plan.from) / plan.long, where = far < 0.12 ? "at the stern" : far > 0.88 ? "at the bow" : `${at3(x - plan.from)} from the stern`, above = plan.lidAt(x, z), side = y > above ? "in the deck" : Math.abs(z) < step * 1.5 ? "along the keel" : z > 0 ? "on the starboard side" : "on the port side", key = where + side; if (told.has(key) || told.size > 5) continue; told.add(key);
    out.push({ says: `She is open to the sea ${where}, ${side}, ${at3(y - Math.min(...plan.skin.map((s) => shapes[s.part].lo[1])))} up.`, at: [x, y, z] });
  }
  return out;
}
