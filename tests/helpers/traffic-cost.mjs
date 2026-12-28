// What a step of traffic costs: `node --expose-gc --min-semi-space-size=64 --max-semi-space-size=64 tests/helpers/traffic-cost.mjs cars [steps a second] [eye]`
// prints how long a step takes and how many bytes it throws away, for examples/traffic, and how much of it is the drivers' thinking. `thought`: bytes a thought. (Run by tests/fried-drivers.test.js.)
import { createTown, planTown } from "../../examples/traffic/town.js";

const [cars, rate = 60, eye = 0] = process.argv.slice(2).map(Number), plan = planTown(cars > 150 ? { cols: 6, rows: 5 } : {}), town = createTown({ seed: 7, max: cars, step: 1 / rate, plan });
town.fill(cars); if (eye) town.eye = 0;
const run = (n) => { for (let i = 0; i < n; i++) town.step(); };
run(rate * 240);                                         // (the engine has settled by then, and the traffic too)
const kept = [];
for (let round = 0; round < 5; round++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; run(rate * 2); kept.push((process.memoryUsage().heapUsed - before) / (rate * 2)); }
const times = [], from = town.thoughts; for (let i = 0; i < rate * 60; i++) { const t = performance.now(); town.step(); times.push(performance.now() - t); }
const thoughts = (town.thoughts - from) / (rate * 60); times.sort((a, b) => a - b);
// The thinking alone: the same driver's sight, handed to a set of drivers of its own, over and over.
const { createDrivers } = await import("../../addons/fried-drivers.js"), drivers = createDrivers({ max: cars }), wish = drivers.wish(), sights = []; for (let id = 0; id < cars; id++) { drivers.add(id); sights.push(town.peek(id)); }
let time = 0; const think = () => { time += 0.1; for (let id = 0; id < cars; id++) { sights[id].time = time; drivers.think(id, sights[id], wish); } }; for (let i = 0; i < 2000; i++) think();
globalThis.gc(); const before = process.memoryUsage().heapUsed; for (let i = 0; i < 200; i++) think(); const thought = (process.memoryUsage().heapUsed - before) / 200 / cars;
const t0 = performance.now(); for (let i = 0; i < 1000; i++) think(); const each = (performance.now() - t0) / 1000 / cars;
console.log(JSON.stringify({ cars: town.count, ms: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(4), slowest: +times[Math.floor(times.length * 0.99)].toFixed(4), thinking: +(each * thoughts).toFixed(4), thoughts: +thoughts.toFixed(1), bytes: Math.round(kept.sort((a, b) => a - b)[2]), thought: Math.round(thought) }));
