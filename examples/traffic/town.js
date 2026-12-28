// A small town for fried's drivers to drive in: lanes, crossings, robots, a circle, and the bodies of the cars. Rules only, no
// drawing. It is what a game brings along: it works out what each driver sees and does what the driver wants. They keep left.
import { createCrossing, createDrivers, KIND, LIGHT, LINE } from "../../addons/fried-drivers.js";
import { dice } from "../../addons/fried-minds.js";

const WIDE = 2.6;          // lanes whose middles come nearer than this to one another can't both be driven
const LANE = 3.5, SIGHT = 130, CHANGE = 24;     // m: a lane, how far one looks, how far a car gets at most while it changes lane
const GREEN = 15, AMBER = 3, ROUND = 40;        // s: as Areyeng's robots

// ---- the map: streets between crossings on a grid, cut at the stop lines, and one short lane for each way through a crossing
function curve(a, b) {                         // from the end of one lane to the start of another, both [x, y, dx, dy]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.abs(a[2] * b[2] + a[3] * b[3]) > 0.9 ? 0.33 : 0.4, p = [];
  const n = Math.max(2, Math.ceil(l / 1.2));
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; p.push([0, 1].map((q) => c0 * a[q] + c1 * (a[q] + a[q + 2] * l * k) + c2 * (b[q] - b[q + 2] * l * k) + c3 * b[q])); }
  return p;
}
const leftOf = ([dx, dy]) => [-dy, dx];

/** `cols` x `rows` crossings, `block` metres apart. Every second street has two lanes each way; crossings take turns at being robots, four-way stops and side streets that give way; one is a circle. */
export function planTown({ cols = 4, rows = 3, block = 110, circle = true } = {}) {
  const lanes = [], lines = [], nodes = [], at = (i, j) => nodes[j * cols + i];
  const lane = (o) => { let long = 0; const cum = [0]; for (let i = 1; i < o.path.length; i++) cum.push(long += Math.hypot(o.path[i][0] - o.path[i - 1][0], o.path[i][1] - o.path[i - 1][1])); lanes.push({ id: lanes.length, next: [], from: [], left: -1, right: -1, line: -1, turn: 0, limit: 16.7, bend: 99, ...o, cum, long }); return lanes.length - 1; };
  const wideOf = (i, j, di) => (di ? (j === 1 ? 2 : 1) : (i === 1 ? 2 : 1));              // lanes each way of the street that leaves there
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const arms = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([a, b]) => i + a >= 0 && i + a < cols && j + b >= 0 && j + b < rows).map((d) => ({ d, n: wideOf(i, j, d[0]), in: [], out: [] }));
    const ring = circle && i === cols - 2 && j === rows - 1;
    const big = i === 1 || j === 1, kind = ring ? "circle" : arms.length < 3 ? "bend" : i === 1 || (j === 1 && i % 2) ? "robot" : big ? "yield" : "stop";
    nodes.push({ i, j, x: i * block, y: j * block, arms, kind, edge: ring ? 21 : 7.5 + 3.5 * Math.max(...arms.map((a) => a.n)), group: nodes.length });
  }
  // The streets.
  for (const n of nodes) for (const a of n.arms) {
    const m = at(n.i + a.d[0], n.j + a.d[1]), back = m.arms.find((b) => b.d[0] === -a.d[0] && b.d[1] === -a.d[1]), l = leftOf(a.d), ids = [];
    for (let k = 0; k < a.n; k++) { const off = (a.n - k - 0.5) * LANE, p = (o, e) => [o.x + e * a.d[0] + l[0] * off, o.y + e * a.d[1] + l[1] * off]; ids.push(lane({ path: [p(n, n.edge), p(m, -m.edge)] })); }
    if (ids.length > 1) { lanes[ids[0]].right = ids[1]; lanes[ids[1]].left = ids[0]; }
    a.out = ids; back.in = ids;
  }
  // The crossings.
  const end = (id) => { const p = lanes[id].path, a = p[p.length - 2], b = p[p.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [b[0], b[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const begin = (id) => { const [a, b] = lanes[id].path, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const link = (a, b) => { lanes[a].next.push(b); lanes[b].from.push(a); };
  const line = (id, o) => { lanes[id].line = lines.length; lines.push({ lane: id, why: LINE.free, group: -1, phase: 0, rank: 9, crosses: [], pairs: [], node: 0, ...o }); };
  for (const n of nodes) {
    if (n.kind === "circle") {
      const R = 12, spot = (a, d) => { const w = Math.atan2(a.d[1], a.d[0]) + d; return [n.x + Math.cos(w) * R, n.y + Math.sin(w) * R, Math.sin(w), -Math.cos(w)]; };
      const arc = (p, q) => { const a = Math.atan2(p[1] - n.y, p[0] - n.x); let b = Math.atan2(q[1] - n.y, q[0] - n.x); while (b >= a) b -= Math.PI * 2; const m = Math.ceil((a - b) * R / 1.2), out = []; for (let i = 0; i <= m; i++) { const w = a + ((b - a) * i) / m; out.push([n.x + Math.cos(w) * R, n.y + Math.sin(w) * R]); } return out; };
      const D = 0.42, round = [...n.arms].sort((a, b) => Math.atan2(b.d[1], b.d[0]) - Math.atan2(a.d[1], a.d[0]));
      const past = round.map((a) => lane({ path: arc(spot(a, D), spot(a, -D)), limit: 6.5, turn: 0 }));
      round.forEach((a, k) => {
        const nx = round[(k + 1) % round.length], on = lane({ path: arc(spot(a, -D), spot(nx, D)), limit: 6.5 });
        line(past[k], { node: n.group, rank: 9 }); link(past[k], on); link(on, past[(k + 1) % round.length]);
        for (const i of a.in) { const e = lane({ path: curve(end(i), spot(a, -D)), limit: 6, turn: -1 }); link(i, e); link(e, on); line(e, { why: LINE.yield, rank: 1, node: n.group }); }
        for (const o of nx.out) { const e = lane({ path: curve(spot(nx, D), begin(o)), limit: 6, turn: -1 }); link(on, e); link(e, o); }
      });
      continue;
    }
    for (const a of n.arms) for (const b of n.arms) {
      if (a === b) continue; const din = [-a.d[0], -a.d[1]], c = din[0] * b.d[1] - din[1] * b.d[0], turn = c > 0.5 ? -1 : c < -0.5 ? 1 : 0;
      a.in.forEach((i, k) => {
        const last = a.in.length - 1; if ((turn < 0 && k > 0) || (turn > 0 && k < last)) return;
        const o = b.out[turn < 0 ? 0 : turn > 0 ? b.out.length - 1 : Math.min(k, b.out.length - 1)], p = curve(end(i), begin(o)), id = lane({ path: p, limit: turn ? (turn < 0 ? 5 : 6.5) : 14, turn });
        link(i, id); link(id, o);
        if (n.kind === "bend") return;
        const main = n.kind !== "yield" || (n.i === 1 ? a.d[1] !== 0 : a.d[0] !== 0), way = turn === 0 ? 2 : turn < 0 ? 1 : 0;
        line(id, { node: n.group, why: n.kind === "robot" ? LINE.robot : n.kind === "stop" ? LINE.stop : main ? LINE.free : LINE.yield, group: n.kind === "robot" ? n.group : -1, phase: a.d[0] ? 0 : 1, rank: n.kind === "stop" ? 0 : (main ? 6 : 0) + way });
      });
    }
  }
  // Which ways through a crossing get into one another's way, and from where to where along each.
  for (const L of lines) for (const M of lines) {
    if (L === M || L.node !== M.node || lanes[L.lane].from[0] === lanes[M.lane].from[0]) continue;
    const P = lanes[L.lane], Q = lanes[M.lane]; let to = -1, first = Infinity;
    P.path.forEach((p, i) => Q.path.forEach((q, k) => { if (Math.hypot(p[0] - q[0], p[1] - q[1]) < WIDE) { to = Math.max(to, P.cum[i]); first = Math.min(first, Q.cum[k]); } }));
    if (to >= 0) { L.crosses.push(lines.indexOf(M)); L.pairs.push({ line: lines.indexOf(M), to, first }); }
  }
  for (const L of lines) for (const o of L.crosses) if (!lines[o].crosses.includes(lines.indexOf(L))) { const M = lines[o], b = L.pairs.find((p) => p.line === o); M.crosses.push(lines.indexOf(L)); M.pairs.push({ line: lines.indexOf(L), to: b.first + 2, first: Math.max(0, b.to - 2) }); }
  // For each line: the lanes it can be reached from within sight, for who comes there.
  for (const L of lines) { const up = []; (function back(id, d) { for (const f of lanes[id].from) if (!up.includes(f)) { up.push(f); if (d + lanes[f].long < SIGHT) back(f, d + lanes[f].long); } })(L.lane, 0); L.up = up; }
  return { lanes, lines, nodes, cols, rows, block, spots: lanes.map((l) => l.id).filter((id) => lanes[id].line < 0 && lanes[id].long > 30) };
}

// ---- the cars
/** `robots`: "on" or "out". `max`: how many cars at most. */
export function createTown({ seed = 7, max = 300, step = 1 / 60, plan = planTown(), traits = {} } = {}) {
  const { lanes, lines } = plan, drivers = createDrivers({ seed, max, traits }), see = drivers.see(), wish = drivers.wish(), crossing = createCrossing(lines.map((l) => l.crosses));
  const F = () => new Float64Array(max), I = () => new Int32Array(max), on = new Uint8Array(max), lane = I(), was = I(), shift = I(), s = F(), v = F(), long = F(), pull = F(), side = F(), gone = F(), done = F(), over = F(), still = F(), haz = new Uint8Array(max), lights = new Int8Array(max), kind = new Uint8Array(max), doing = new Uint8Array(max), full = new Uint8Array(max), go = new Uint8Array(max);
  const x = F(), y = F(), dx = F(), dy = F(), plansAt = I(), way = new Int32Array(max * 4), held = new Int32Array(max * 3).fill(-1), heldTo = new Float64Array(max * 3), odo = F(), hootAt = F().fill(-1e9), hootOff = F(), hootWay = new Int8Array(max), hootBy = new Uint8Array(max), hootN = I(), hitAt = F().fill(-1e9), hitBy = new Uint8Array(max), hitHard = F();
  // Who is on a lane, in order: a car has one place there and, while it changes lane, a second one (id + max) on the lane it leaves.
  const ahead = new Int32Array(max * 2).fill(-1), behind = new Int32Array(max * 2).fill(-1), front = new Int32Array(lanes.length).fill(-1), back = new Int32Array(lanes.length).fill(-1), lit = new Int32Array(plan.nodes.length * 2), litFor = new Float64Array(plan.nodes.length * 2);
  const hooted = I(), town = { plan, drivers, crossing, on, lane, s, v, long, x, y, dx, dy, pull, lights, kind, doing, still, haz, hooted, hoots: 0, robots: "on", time: 0, steps: 0, count: 0, thoughts: 0, driven: 0, eye: -1, step: tick, add, fill, remove, hoot, stand, knock, peek, light, holds: (id) => !none(id), next: (id) => way[id * 4], full: (id) => full[id], shifting: shift, side };
  const S = (n) => (n >= max ? s[n - max] : s[n]);                         // both lanes run side by side, as long as each other
  const LEN = lanes.map((l) => l.long), LINE_OF = lanes.map((l) => l.line);

  function put(n, id) { let a = -1, b = front[id]; const at = S(n); while (b >= 0 && S(b) > at) { a = b; b = behind[b]; } ahead[n] = a; behind[n] = b; if (a >= 0) behind[a] = n; else front[id] = n; if (b >= 0) ahead[b] = n; else back[id] = n; }
  function take(n, id) { const a = ahead[n], b = behind[n]; if (a >= 0) behind[a] = b; else front[id] = b; if (b >= 0) ahead[b] = a; else back[id] = a; ahead[n] = behind[n] = -1; }
  // The lanes it will take: up to four ahead, by the dice.
  function plot(id, from = 0) { let l = from ? way[id * 4 + from - 1] : lane[id]; for (let k = from; k < 4; k++) { const n = lanes[l].next; way[id * 4 + k] = l = n[Math.floor(dice(seed + 77, id, ++plansAt[id]) * n.length)]; } }

  function add({ at = -1, s: where = 0, speed = 0, long: size = 4.2, driver = true, kind: k = KIND.car, traits: own = null } = {}) {
    let id = 0; while (id < max && on[id]) id++; if (id === max) return -1;
    for (let n = front[at]; n >= 0; n = behind[n]) if (Math.abs(S(n) - where) < (long[n % max] + size) / 2 + 3 + Math.max(speed, v[n % max])) return -1;
    if (where < size || where > LEN[at] - size) return -1;
    on[id] = 1; lane[id] = at; was[id] = -1; shift[id] = 0; s[id] = where; v[id] = speed; long[id] = size; kind[id] = driver ? k : KIND.thing; pull[id] = side[id] = done[id] = still[id] = haz[id] = lights[id] = doing[id] = full[id] = go[id] = odo[id] = 0; hootAt[id] = hitAt[id] = -1e9; hootN[id] = 0;
    for (let q = 0; q < 3; q++) held[id * 3 + q] = -1;
    put(id, at); plot(id); if (driver) drivers.add(id, town.time, own); else drivers.remove(id);
    dx[id] = 0; dy[id] = 0; gone[id] = 0; place(id); town.count++; return id;
  }
  function remove(id) { if (!on[id]) return; take(id, lane[id]); if (was[id] >= 0) take(id + max, was[id]); for (let q = 0; q < 3; q++) if (held[id * 3 + q] >= 0) crossing.leave(held[id * 3 + q], id); for (let l = 0; l < lines.length; l++) if (lanes[lane[id]].next.includes(lines[l].lane)) crossing.leave(l, id); on[id] = 0; drivers.remove(id); town.count--; }
  /** So many cars, spread over the streets by the seed; it stops where there is no more room. */
  function fill(n) { for (let k = 0, miss = 0; town.count < Math.min(n, max) && miss < 400; k++) { const at = plan.spots[Math.floor(dice(seed, k, 1) * plan.spots.length)]; if (add({ at, s: 6 + dice(seed, k, 2) * (LEN[at] - 12), speed: 0, long: 3.7 + dice(seed, k, 3) * 1 }) < 0) miss++; } return town.count; }

  function light(l) { const L = lines[l]; return L.group < 0 ? LIGHT.green : town.robots === "out" ? LIGHT.off : lit[L.group * 2 + L.phase]; }
  function robots() {
    for (const n of plan.nodes) if (n.kind === "robot") for (let p = 0; p < 2; p++) { const t = (town.time + n.group * 11 + p * 20) % ROUND, is = t < GREEN ? LIGHT.green : t < GREEN + AMBER ? LIGHT.amber : LIGHT.red; lit[n.group * 2 + p] = is; litFor[n.group * 2 + p] = is === LIGHT.green ? t : is === LIGHT.amber ? t - GREEN : t - GREEN - AMBER; }
  }

  // ---- what a driver sees
  const none = (id) => held[id * 3] < 0 && held[id * 3 + 1] < 0 && held[id * 3 + 2] < 0;
  const has = (id, l) => held[id * 3] === l || held[id * 3 + 1] === l || held[id * 3 + 2] === l;
  // Whether the next crossing on its path is its own already.
  function goes(id) { for (let k = 0; k < 4; k++) { const m = LINE_OF[way[id * 4 + k]]; if (m >= 0) return has(id, m); } return true; }
  let near = -1, only = false; const room = new Float64Array(1);                                // the one ahead, and how far (in a list: a number of its own would leave a copy behind at every change)
  // The nearest one ahead on its path: on its lane (and the one it leaves), then lane after lane; and who has just turned off, while its tail is in the way.
  function lookAhead(id) {
    near = -1; room[0] = Infinity; const half = long[id] / 2; let l = lane[id], d = -s[id];
    if (ahead[id] >= 0) { const o = ahead[id] % max; { const r = s[o] - s[id] - half - long[o] / 2; if (r < room[0]) { room[0] = r; near = o; } } }
    if (was[id] >= 0 && done[id] < over[id] * 0.6 && ahead[id + max] >= 0) {               // (past that its side is clear of the one it passes)
      const o = ahead[id + max] % max; { const r = s[o] - s[id] - half - long[o] / 2; if (r < room[0]) { room[0] = r; near = o; } } }
    fork(id, l, d, half);
    for (let k = 0; k < 4 && near < 0; k++) { d += LEN[l]; if (d > SIGHT) break; l = way[id * 4 + k]; if (back[l] >= 0) { const o = back[l] % max; { const r = d + s[o] - half - long[o] / 2; if (r < room[0]) { room[0] = r; near = o; } } } fork(id, l, d, half); }
  }
  function fork(id, l, d, half) {
    const f = lanes[l].from; if (!f.length) return; const sib = lanes[f[0]].next; if (sib.length < 2) return;
    for (let i = 0; i < sib.length; i++) if (sib[i] !== l) for (let n = back[sib[i]]; n >= 0; n = ahead[n]) { const o = n % max; if (o === id || d + s[o] <= 0) continue; if (s[o] - long[o] / 2 < 7) { const r = d + s[o] - half - long[o] / 2; if (r < room[0]) { room[0] = r; near = o; } } break; }
  }
  // Metres a car could still stand on past line `l`, less what those who have it already will take.
  function spare(id, l) {
    const L = lines[l].lane; let k = 0; while (k < 4 && way[id * 4 + k] !== L) k++; if (k > 2) return Infinity;
    const out = way[id * 4 + k + 1], n = back[out], b = n % max; let free = LEN[out] + (LEN[out] > 25 ? 99 : 0);
    // (one that rolls on is gone by the time this one gets there; one that slows down or stands isn't)
    if (n >= 0) { free = s[b] - long[b] / 2 + (v[b] * v[b]) / 6; if (v[b] > 1.5 && pull[b] > -0.5 && (LINE_OF[way[b * 4]] < 0 || has(b, LINE_OF[way[b * 4]]))) free += 8; }
    const f = lanes[out].from; for (let i = 0; i < f.length; i++) { const m = LINE_OF[f[i]]; if (m < 0) continue; const l2 = crossing.inside(m); for (let q = 0; q < l2.length; q++) { const o = l2[q]; if (o !== id && lane[o] !== out) free -= long[o] + 2.5; } }
    return free;
  }
  const canGo = (l, id) => !full[id] && kind[id] !== KIND.thing;
  // Seconds until the first one with more right than line `l` could be where the ways cross, less what this car needs to be past it.
  function others(id, l, d) {
    const L = lines[l], a = Math.min(2.5, see.pull); let least = Infinity; see.clear = Infinity; see.need = 0; see.waiting = 0;
    for (let i = 0; i < L.pairs.length; i++) {
      const p = L.pairs[i], M = lines[p.line]; const why = light(p.line);
      if (M.rank > L.rank && why !== LIGHT.red && (why !== LIGHT.off)) {
        const way1 = d + p.to + long[id] + 1, need = (Math.sqrt(v[id] * v[id] + 2 * a * way1) - v[id]) / a; let soon = Infinity;
        for (let u = 0; u < M.up.length; u++) for (let n = front[M.up[u]]; n >= 0; n = behind[n]) {
          const o = n % max; if (n >= max || o === id || has(o, p.line) || kind[o] === KIND.thing || (full[o] && v[o] < 0.5)) continue;
          let e = LEN[lane[o]] - s[o] - long[o] / 2 + p.first, k = 0; while (k < 3 && way[o * 4 + k] !== M.lane) { e += LEN[way[o * 4 + k]]; k++; } if (way[o * 4 + k] !== M.lane || e > SIGHT) continue;
          const top = 17, up2 = Math.sqrt(v[o] * v[o] + 5 * Math.max(0, e)), w = up2 < top ? (up2 - v[o]) / 2.5 : (top - v[o]) / 2.5 + (e - (top * top - v[o] * v[o]) / 5) / top; if (w < soon) soon = w;
        }
        if (soon - need < least) { least = soon - need; see.clear = soon; see.need = need; }
      } else if (M.rank < L.rank && why !== LIGHT.red) {
        const n = front[lanes[M.lane].from[0]]; if (n >= 0 && n < max && way[n * 4] === M.lane && still[n] > see.waiting && !full[n] && LEN[lane[n]] - s[n] - long[n] / 2 < 4) see.waiting = still[n];
      }
    }
  }
  function fillSee(id) {
    const l = lane[id], half = long[id] / 2, L = lanes[l], left = LEN[l] - s[id] - half; lookAhead(id);
    see.time = town.time; see.id = id; see.far = town.eye < 0 ? 0 : Math.sqrt((x[id] - x[town.eye]) ** 2 + (y[id] - y[town.eye]) ** 2);
    see.v = v[id]; see.long = long[id]; see.pull = 3.2; see.brake = 8; see.still = still[id]; see.limit = L.limit; see.laneLeft = left; see.next = lanes[way[id * 4]].turn || (L.line >= 0 ? L.turn : 0); see.side = side[id]; see.changing = shift[id];
    see.bendRoom = Infinity; for (let k = 0, d = left; k < 3 && d < 80; k++) { const w = lanes[way[id * 4 + k]]; if (w.limit < L.limit) { see.bend = w.limit; see.bendRoom = Math.max(0, d); break; } d += w.long; }
    see.aheadRoom = room[0]; if (near >= 0) { see.aheadV = v[near]; see.aheadPull = pull[near]; see.aheadKind = kind[near]; see.aheadStill = still[near]; see.aheadHazards = haz[near]; } else { see.aheadV = see.aheadPull = see.aheadKind = see.aheadStill = see.aheadHazards = 0; }
    // The next line that isn't its own yet, and one that is and lies ahead still.
    see.lineRoom = see.gotRoom = Infinity; see.lineWhy = see.light = see.lightFor = see.full = see.taken = see.gotLight = 0; see.mine = 1; see.clear = Infinity; see.waiting = 0; full[id] = 0;
    for (let k = 0, d = left; k < 4 && d < SIGHT; k++) {
      const w = way[id * 4 + k], m = LINE_OF[w];
      if (m >= 0) {
        if (has(id, m)) { if (see.gotRoom === Infinity) { see.gotRoom = d; see.gotLight = light(m); } }
        else {
          const g = lines[m]; see.lineRoom = d; see.lineWhy = g.why; see.light = light(m); see.lightFor = g.group < 0 ? 0 : litFor[g.group * 2 + g.phase];
          const out = g.why === LINE.robot && see.light === LIGHT.off;
          // One behind another that hasn't got the crossing can't have it either: it sees a line it may not cross, whatever else.
          see.full = full[id] = spare(id, m) < long[id] + 2.2 ? 1 : 0; see.taken = crossing.taken(m) ? 1 : 0;
          if (d < 60) others(id, m, d); if (g.why === LINE.stop || out) see.mine = crossing.first(m, id, canGo) ? 1 : 0;
          if (d < 4 && !only) crossing.came(m, id, town.time);
          break;
        }
      }
      d += LEN[w];
    }
    for (let k = 0; k < 2; k++) {
      const b = k ? see.right : see.left, q = k ? L.right : L.left; b.is = b.good = 0; b.aheadRoom = b.backRoom = Infinity; b.aheadV = b.backV = 0; if (q < 0) continue;
      b.is = b.good = 1; let a = -1, n = front[q]; while (n >= 0 && S(n) > s[id]) { a = n; n = behind[n]; }
      if (a >= 0) { const o = a % max; b.aheadRoom = s[o] - s[id] - half - long[o] / 2; b.aheadV = v[o]; } if (n >= 0) { const o = n % max; b.backRoom = s[id] - s[o] - half - long[o] / 2; b.backV = v[o]; }
    }
    see.hootAgo = town.time - hootAt[id]; see.hootRoom = hootOff[id]; see.hootFrom = hootWay[id]; see.hootKind = hootBy[id]; see.hootCount = hootN[id]; see.hitAgo = town.time - hitAt[id]; see.hitBy = hitBy[id]; see.hitHard = hitHard[id];
  }

  // ---- what it wants, done
  function obey(id) {
    pull[id] = wish.pull; lights[id] = wish.lights; haz[id] = wish.lights === 2 ? 1 : 0; doing[id] = wish.doing; go[id] = wish.go; side[id] += (wish.side - side[id]) * 0.1;
    if (wish.hoot) { hooted[town.hoots++] = id; hoot(id); }
    if (wish.turn && lanes[lane[id]].next.length > 1 && none(id)) { const m = LINE_OF[way[id * 4]]; if (m >= 0) crossing.leave(m, id); plot(id); }
    if (wish.lane && !shift[id] && none(id)) { const q = wish.lane < 0 ? lanes[lane[id]].left : lanes[lane[id]].right; if (q >= 0 && LEN[lane[id]] - s[id] - long[id] / 2 > CHANGE + 4 && s[id] > 12) { const l = lane[id], m = LINE_OF[way[id * 4]]; if (m >= 0) crossing.leave(m, id); take(id, l); was[id] = l; put(id + max, l); lane[id] = q; put(id, q); shift[id] = wish.lane; done[id] = 0; over[id] = Math.max(9, Math.min(CHANGE, v[id] * 2.2)); plot(id); } }
    // It gives the crossing back when it says so, and when the one ahead of it has none (any more).
    const f = ahead[id]; if (see.gotRoom < Infinity && (!wish.go || (f >= 0 && (f >= max || !goes(f))))) { for (let k = 0; k < 3; k++) { const m = held[id * 3 + k]; if (m >= 0 && lane[id] !== lines[m].lane && lanes[lane[id]].next.includes(lines[m].lane) && LEN[lane[id]] - s[id] - long[id] / 2 > 0) { crossing.leave(m, id); held[id * 3 + k] = -1; } } }
    else if (see.lineRoom < Infinity && wish.go && !see.full) {
      // Only the first at its line, or one behind a car that has a way through; and never while it is between two lanes.
      let k = 0, l = lane[id], d = LEN[l] - s[id]; while (LINE_OF[way[id * 4 + k]] < 0 || has(id, LINE_OF[way[id * 4 + k]])) { l = way[id * 4 + k]; d += LEN[l]; k++; }
      const m = LINE_OF[way[id * 4 + k]], n = k ? back[l] : ahead[id]; if (shift[id] || (n >= 0 && (n >= max || !goes(n)))) return;
      let q = 0; while (q < 3 && held[id * 3 + q] >= 0) q++; if (q < 3 && crossing.ask(m, id)) { held[id * 3 + q] = m; heldTo[id * 3 + q] = odo[id] + d + LEN[lines[m].lane] + long[id] / 2 + 0.3; }
    }
  }
  function place(id) {
    const d = gone[id];
    const l = lanes[lane[id]], c = l.cum, at = s[id]; let i = 1; while (i < c.length - 1 && c[i] < at) i++;
    const a = l.path[i - 1], b = l.path[i], h = c[i] - c[i - 1], k = (at - c[i - 1]) / h; let ux = (b[0] - a[0]) / h, uy = (b[1] - a[1]) / h;
    let off = side[id] * 0.6; if (shift[id]) { const e = 1 - done[id] / over[id], t = e * e * (3 - 2 * e); off += shift[id] * -t * LANE; }     // (still that far from its new lane's middle)
    x[id] = a[0] + (b[0] - a[0]) * k + uy * off; y[id] = a[1] + (b[1] - a[1]) * k - ux * off;
    if (dx[id] || dy[id]) { const f = Math.min(1, d / 2.2); ux = dx[id] + (ux - dx[id]) * f; uy = dy[id] + (uy - dy[id]) * f; const w = Math.sqrt(ux * ux + uy * uy) || 1; ux /= w; uy /= w; }
    dx[id] = ux; dy[id] = uy;
  }
  function roll(id) {
    if (kind[id] === KIND.thing) return;
    const v0 = v[id]; v[id] = Math.max(0, v0 + pull[id] * step); const d = ((v0 + v[id]) / 2) * step; still[id] = v[id] < 0.1 ? still[id] + step : 0; if (!d) return;
    s[id] += d; odo[id] += d; town.driven += d;
    if (shift[id]) { done[id] += d; if (done[id] >= over[id]) { take(id + max, was[id]); was[id] = -1; shift[id] = 0; } }
    if (s[id] >= LEN[lane[id]]) { take(id, lane[id]); s[id] -= LEN[lane[id]]; lane[id] = way[id * 4]; for (let k = 0; k < 3; k++) way[id * 4 + k] = way[id * 4 + k + 1]; put(id, lane[id]); plot(id, 3); }
    for (let k = 0; k < 3; k++) if (held[id * 3 + k] >= 0 && odo[id] >= heldTo[id * 3 + k]) { crossing.leave(held[id * 3 + k], id); held[id * 3 + k] = -1; }
    gone[id] = d; place(id);
  }
  function tick() {
    town.hoots = 0; town.time = ++town.steps * step; robots();
    for (let id = 0; id < max; id++) if (drivers.due(id, town.time)) { fillSee(id); drivers.think(id, see, wish); obey(id); town.thoughts++; }
    for (let id = 0; id < max; id++) if (on[id]) roll(id);
  }

  /** One car hoots: heard by those in front of it. Answers how many. */
  function hoot(id, reach = 30) { let n = 0; for (let o = 0; o < max; o++) if (on[o] && o !== id) { const ox = x[o] - x[id], oy = y[o] - y[id], d = Math.sqrt(ox * ox + oy * oy), f = ox * dx[id] + oy * dy[id]; if (d < reach && f > d * 0.86 && dx[o] * dx[id] + dy[o] * dy[id] > 0.3) { hootN[o] = town.time - hootAt[o] < 10 ? hootN[o] + 1 : 1; hootAt[o] = town.time; hootOff[o] = d; hootWay[o] = -1; hootBy[o] = kind[id] === KIND.player ? 1 : 2; n++; } } return n; }
  /** What one sees now, for a page or a test: looking changes nothing. */
  function peek(id) { const was = full[id]; only = true; fillSee(id); only = false; full[id] = was; return { ...see, room: room[0], near, way: [...way.slice(id * 4, id * 4 + 4)] }; }
  function stand(id, seconds) { drivers.stand(id, town.time, seconds); }
  function knock(id, hard, by = KIND.car) { hitAt[id] = town.time; hitBy[id] = by; hitHard[id] = hard; }
  return town;
}
