// What a step of fried-body costs: `node --expose-gc --min-semi-space-size=64 --max-semi-space-size=64 tests/helpers/body-cost.mjs bodies [side|top|meet]` (meet: from above, and each with each)
// prints how long a step takes and how many bytes it throws away. They are thrown up again whenever they lie still, so that all of it is
// measured: flying, landing, rolling over hills. (Run by tests/fried-body.test.js.)
import { createBodies } from "../../addons/fried-body.js";

const count = +process.argv[2] || 1, view = process.argv[3] === "top" || process.argv[3] === "meet" ? "top" : "side", meet = process.argv[3] === "meet", tar = {}, mud = { bounce: 0.3, grip: 1.3, roll: 4, stick: 1 }, sky = {}, thin = { air: 0.2, gravity: 3 }, hill = [0.05, -0.02];
// (hills made of a list: what is measured is fried's part and not Math.sin)
const land = Float64Array.from({ length: 4096 }, (_, i) => Math.sin(i / 14) * 2 + Math.sin(i / 5) * 0.4), height = (x) => { const k = x * 2, i = Math.floor(k), f = k - i; return land[i & 4095] * (1 - f) + land[(i + 1) & 4095] * f; };
const bodies = createBodies({ view, ground: view === "top" ? { slope: () => hill, surface: (x) => ((x / 50) & 1 ? mud : tar) } : { height, surface: (x) => ((x / 50) & 1 ? mud : tar) }, place: (x, y) => (y > 30 ? thin : sky) });
for (let i = 0; i < count; i++) bodies.add({ x: i * 7, y: 6, vx: 10 + (i % 9), vy: 5, mass: 1 + (i % 5), soft: 1, curl: 0.3, lift: 0.1, wheels: view === "top" });
let n = 0; const run = (k) => { for (; k > 0; k--) { bodies.step(); if (meet) bodies.meetAll(); if (n++ % 240 === 0) for (const b of bodies.list) if (b.vx * b.vx + b.vy * b.vy < 1) { b.touch = 0; b.vx = 14; b.vy = 12; } } };
run(60000 / Math.min(count, 20));
const kept = []; for (let i = 0; i < 5; i++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; run(1200); kept.push((process.memoryUsage().heapUsed - before) / 1200); }
const times = []; for (let i = 0; i < 7; i++) { const t = performance.now(); run(2400); times.push((performance.now() - t) / 2400); }
console.log(JSON.stringify({ bodies: count, view, us: +(times.sort((a, b) => a - b)[3] * 1000).toFixed(2), bytes: Math.round(kept.sort((a, b) => a - b)[2]) }));
