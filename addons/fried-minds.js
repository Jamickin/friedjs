// fried-minds.js -- optional addon: what anything that decides for itself has in common.
//
// Traits rolled from a seed, chances that come out the same every time, and
// whose turn it is to think: those near often, those far off seldom, spread
// out so that no step has to do them all. Nothing about cars or people:
// `fried-drivers.js` is drivers, built on this.
//
//   import { createMinds } from "./fried-minds.js";
//   const minds = createMinds({ seed: 7, max: 100, traits: { patience: [6, 30], lazy: [0, 1, 3] } });
//   minds.add(id, time);                               // slot 0 to max - 1
//   if (minds.due(id, time)) {                         // in every step, from the lowest id up
//     if (minds.roll(id) < minds.traits.lazy[id]) ...  // a chance of its own
//     minds.again(id, time, 0.1);                      // think again in a tenth of a second
//   }
//
// No clock and no Math.random: the same seed and the same steps give the same
// minds. It keeps lists of numbers, one place for each slot, and leaves
// nothing behind to be cleared away. Runs in Node.

/** A number from 0 up to 1 for a seed, a slot and a count: the same three, the same number, on any machine. */
export function dice(seed, id, k = 0) {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(id | 0, 668265263) + Math.imul(k | 0, 1274126177) + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// A trait's own number, by its name: so one more trait in the list changes none of the others.
const nameOf = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; };

/** @param {{ seed?: number, max?: number, traits?: Record<string, number[]> }} [options] */
export function createMinds({ seed = 1, max = 256, traits = {} } = {}) {
  if (!(max > 0 && max === Math.floor(max))) throw new RangeError(`createMinds: max is ${max}; it is how many slots there are, a whole number`);
  const names = Object.keys(traits), on = new Uint8Array(max), next = new Float64Array(max), last = new Float64Array(max), count = new Int32Array(max);
  /** @type {Record<string, Float64Array>} */ const lists = {};
  for (const n of names) {
    const t = traits[n]; if (!Array.isArray(t) || !(t[0] <= t[1]) || (t[2] !== undefined && !(t[2] > 0))) throw new TypeError(`createMinds: the trait ${n} is ${JSON.stringify(t)}; it is written [from, to], or [from, to, lean] with more than 1 to have most of them near \`from\``);
    lists[n] = new Float64Array(max);
  }
  // u to the power `lean`, by whole steps: Math.pow isn't the same to the last digit in every browser.
  const lean = (u, n) => { let v = 1; for (; n >= 1; n--) v *= u; return n > 0 ? v * (1 - n + n * u) : v; };
  const slot = (id, who) => { if (!(id >= 0 && id < max && id === Math.floor(id))) throw new RangeError(`${who}: there is no slot ${id}; they go from 0 to ${max - 1} (\`max\`)`); };

  return {
    max, seed, on,
    /** One list for each trait, by slot. */
    traits: lists,
    /** A mind in slot `id`, there from `time` on; `own`: traits of its own, the rest rolled. The same slot and seed, the same mind. */
    add(id, time = 0, own = null) {
      slot(id, "add");
      if (own) for (const k of Object.keys(own)) if (!lists[k]) throw new TypeError(`add: there is no trait ${k}; there are ${names.join(", ")}`);
      for (const n of names) { const [from, to, by = 1] = traits[n], set = own && own[n]; lists[n][id] = set === undefined || set === null ? from + (to - from) * lean(dice(seed, id, nameOf(n)), by) : set; }
      // (the first turns lie spread over a tenth of a second, so that not all think in one step)
      on[id] = 1; count[id] = 0; last[id] = time; next[id] = time + ((id * 5) % 12) / 120;
      return id;
    },
    remove(id) { slot(id, "remove"); on[id] = 0; },
    /** Whether it is this one's turn. */
    due: (id, time) => on[id] === 1 && time >= next[id] - 1e-7,
    /** It has thought at `time`, and does so again in `seconds`. */
    again(id, time, seconds) { last[id] = time; next[id] = time + seconds; },
    /** How long ago it last thought. */
    since: (id, time) => time - last[id],
    /** The next chance of this mind, 0 up to 1. */
    roll: (id) => dice(seed, id, ++count[id]),
  };
}
