// fried-current.js -- optional addon: water (or air) that goes somewhere.
//
// A field of flow made of a few plain pieces: a stream that runs one way, a
// swirl that goes round and draws in, a tide that turns. They add up, as they
// do in life. Ask it how the water goes at any point; hand that to what floats;
// draw it. Rules only, no picture, no Math.random. Runs in Node.
//
//   import { createCurrent } from "./fried-current.js";
//   const current = createCurrent({ parts: [
//     { kind: "stream", x: 0, y: -1, flowX: 1.2, wide: 3 },
//     { kind: "swirl", x: 30, y: -4, speed: 3, radius: 2, pull: 0.5 },
//     { kind: "tide", flowX: 0.8, period: 60, high: 0.5 } ] });
//   current.step(dt); current.at(x, y, out);         // out.x, out.y in m/s
//   const sea = createFloat({ flow: current.at, level: (x) => current.high });
//
// Seen from the side or from above, it is the same field: (x, y) is where the
// game says it is. A swirl from above is a whirlpool; from the side it is water
// that turns over.

export const KINDS = Object.freeze(["stream", "swirl", "tide"]);
const WAY = { sin: 0.5, cos: 0.5 };
function turnTo(a) {
  const q = Math.round(a / 1.5707963267948966), x = a - q * 1.5707963267948966, z = x * x, k = ((q % 4) + 4) % 4;
  const s = x * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 - z / 39916800))))), c = 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z / 479001600)))));
  WAY.sin = k === 0 ? s : k === 1 ? c : k === 2 ? -s : -c; WAY.cos = k === 0 ? c : k === 1 ? -s : k === 2 ? -c : s;
}
/** Every piece has these; what isn't named is as here. Any of them can be changed at any time. */
const NORMAL = { stream: { x: 0, y: 0, flowX: 1, flowY: 0, wide: Infinity }, swirl: { x: 0, y: 0, speed: 2, radius: 2, pull: 0, reach: 12 }, tide: { flowX: 1, flowY: 0, period: 60, high: 0, from: 0 } };

/** @param {{ parts?: any[], bed?: any, top?: number }} [options] */
export function createCurrent({ parts = [], bed = null, top = 0 } = {}) {
  let time = 0; const /** @type {any[]} */ list = [];
  const num = (v) => (v === v && v < 1e6 && v > -1e6 ? v : 0);
  const current = {
    /** The pieces: plain objects, to read and to change. */
    parts: list,
    /** `bed`: how high the bottom is, a number or a function of x, and `top` the surface: the water goes slower the nearer the bottom it is. From the side only; null for none. */
    bed, top,
    /** How strong all of it is: 1 as it is, 0 still, -1 the other way round. */
    strength: 1,
    /** How much higher than the middle the tides stand now, in metres. */
    high: 0,
    get time() { return time; }, set time(t) { time = num(t); tides(); },
    add(o) {
      const normal = NORMAL[o && o.kind]; if (!normal) throw new TypeError(`add: kind is ${JSON.stringify(o && o.kind)}; it is one of ${KINDS.join(", ")}`);
      for (const k of Object.keys(o)) if (k !== "kind" && k !== "data") { if (!(k in normal)) throw new TypeError(`add: a ${o.kind} has no ${k}; it has ${Object.keys(normal).join(", ")}`); if (typeof o[k] !== "number" || o[k] !== o[k]) throw new TypeError(`add: ${k} is ${JSON.stringify(o[k])}; it is a number`); }
      const p = { ...normal, ...o }; if (p.kind === "tide") Object.defineProperty(p, "now", { value: 0, writable: true }); list.push(p); tides(); return p;
    },
    remove(p) { const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); tides(); return i >= 0; },
    step(dt) { time = num(time + dt) || time; tides(); return current; },

    /** How the water goes at (x, y), m/s, into `out`. Needs no `current.` before it, so it can be handed on as it is. */
    at(x, y, out = /** @type {any} */ ({})) {
      let u = 0, v = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.kind === "tide") { u += p.flowX * p.now; v += p.flowY * p.now; continue; }
        const dx = x - p.x, dy = y - p.y;
        if (p.kind === "stream") {
          // Fastest in the middle and nothing at its banks, as in a river.
          let k = 1; if (p.wide < Infinity) { const s2 = p.flowX * p.flowX + p.flowY * p.flowY, off = s2 > 0 ? dx * p.flowY - dy * p.flowX : 0, q = s2 > 0 ? (4 * off * off) / (s2 * p.wide * p.wide) : 1; k = q < 1 ? 1 - q : 0; }
          u += p.flowX * k; v += p.flowY * k; continue;
        }
        // Inside `radius` it turns like a wheel, outside slower and slower; `speed` is how fast it goes just there, at its fastest. Beyond `reach` there is nothing of it.
        const r2 = dx * dx + dy * dy, R = p.radius > 0.001 ? p.radius : 0.001, far = p.reach > 0 ? p.reach * p.reach : 0; if (!(r2 < far)) continue;
        const fade = 1 - r2 / far, k = (2 * R * fade) / (R * R + r2), s = p.speed * k, q = p.pull * k; u -= dy * s + dx * q; v += dx * s - dy * q;
      }
      let k = current.strength; const b = current.bed;
      if (b !== null && b !== undefined) { const low = typeof b === "function" ? b(x) : b, deep = current.top - low, up = (y - low) / deep; if (!(deep > 0) || up <= 0) k = 0; else if (up < 1) k *= Math.sqrt(Math.sqrt(Math.sqrt(up))); }
      out.x = num(u * k); out.y = num(v * k); return out;
    },

    /** Moves points along with the water, `[{ x, y }]`: bits of foam, leaves, whatever shows how it goes. */
    drift(points, dt) { for (let i = 0; i < points.length; i++) { const p = points[i]; current.at(p.x, p.y, flow); const mx = p.x + (flow.x * dt) / 2, my = p.y + (flow.y * dt) / 2; current.at(mx, my, flow); p.x += flow.x * dt; p.y += flow.y * dt; } return points; },
  };
  const flow = { x: 0, y: 0 };
  // It runs fastest at half tide and stands still when it is highest and lowest, just before it turns.
  function tides() { let high = 0; for (let i = 0; i < list.length; i++) { const p = list[i]; if (p.kind !== "tide") continue; turnTo(p.period > 0 ? (6.283185307179586 * (time + p.from)) / p.period : 0); p.now = WAY.cos; high += p.high * WAY.sin; } current.high = high; }
  for (const p of parts) current.add(p);
  return current;
}

const ARROWS = ["→", "↗", "↑", "↖", "←", "↙", "↓", "↘"];
/** The arrow for a flow, for a chart or a map: y runs up. Slower than `least`: a dot. */
export function arrow(x, y, least = 0.05) {
  if (!(x * x + y * y > least * least)) return "·"; const a = Math.abs(x), b = Math.abs(y), k = 0.41421356237309503;       // (tan 22.5°)
  if (b < a * k) return ARROWS[x > 0 ? 0 : 4]; if (a < b * k) return ARROWS[y > 0 ? 2 : 6]; return ARROWS[x > 0 ? (y > 0 ? 1 : 7) : y > 0 ? 3 : 5];
}
