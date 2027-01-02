// What fried-solid, fried-float, fried-break and fried-current cost: node tests/helpers/hull-cost.mjs
import { box, createSolids } from "../../addons/fried-solid.js";
import { createFloat } from "../../addons/fried-float.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createCurrent } from "../../addons/fried-current.js";
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], time = (n, f) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(i); t.push(performance.now() - a); } return mid(t).toFixed(4); };
for (const n of [40, 12, 50, 200]) {                         // (the first one only warms up)
  const r = dice(7), wide = Math.sqrt(n), heap = (rest) => { const w = createSolids({ ground: { height: () => 0 }, rest }); for (let i = 0; i < n; i++) w.add({ x: (r() - 0.5) * wide * 1.2, y: 1 + (i * 2.1) / wide, w: 0.4 + r() * 0.8, h: 0.3 + r() * 0.5, angle: r() * 6 }); for (let i = 0; i < 900; i++) w.step(); return w; };
  const lively = heap(0), asleep = heap(0.5), sea = createFloat({ level: (x) => Math.sin(x) * 0.2 }), w = createSolids(); for (let i = 0; i < n; i++) w.add({ x: i * 0.8, y: 0.5 + (i % 3), w: 0.5 + r(), h: 0.2 + r() * 0.3, density: 300 + 500 * r() }); const both = () => { sea.push(w.list, w.stepTime); w.step(); }; for (let i = 0; i < 600; i++) both();
  const line = `${n} things, ms a step of 1/60 s: in a heap ${time(500, () => lively.step())}, the same asleep ${time(500, () => asleep.step())}, afloat ${time(500, both)} (the water alone ${time(500, () => { sea.push(w.list, w.stepTime); })})`; if (n !== 40) console.log(line);
}
for (const n of [12, 48, 200]) { const W = createSolids({ gravity: 0 }), cols = Math.ceil(Math.sqrt(n * 2)), made = []; for (let k = 0; k < 40; k++) made.push(W.add({ x: k * 90, shapes: Array.from({ length: n }, (_, i) => ({ points: box(0.5, 0.25, (i % cols) * 0.5, Math.floor(i / cols) * 0.25), tough: 120 })) })); const breaks = createBreaks(W); console.log(`${n} parts: the seams once ${time(40, (i) => breaks.frame(made[i]))} ms, a blow that breaks it ${time(40, (i) => breaks.hit(made[i], { energy: 90 }))}`); }
const c = createCurrent({ parts: [{ kind: "stream", wide: 5 }, { kind: "swirl" }, { kind: "tide" }] }), out = {}; console.log(`a current of three pieces, 1000 times asked: ${time(300, () => { for (let i = 0; i < 1000; i++) c.at(i * 0.01, 1, out); })} ms`);
