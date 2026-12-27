// How much a picture throws away: `node --expose-gc --min-semi-space-size=128 --max-semi-space-size=128 tests/helpers/waste.mjs cols rows cell reach`
// prints KB a picture, the middle one of five rounds of four (few enough that nothing is cleared away meanwhile), for examples/far-road worked out and drawn. (Run by tests/fried-waste.test.js.)
import { createScene } from "../../examples/far-road/scene.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";

const [cols, rows, cell, reach] = process.argv.slice(2).map(Number), scene = createScene({ length: 1400 }), grid = createGrid(cols, rows);
const ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) }, { get: (o, k) => o[k] ?? nothing, set: () => true });
function nothing() {}
const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }), renderer = createGridRenderer({ canvas: canvas(), makeCanvas: canvas, pixels: true, fonts: null });
renderer.resize(cols, rows, cols * cell, rows * cell * 2, 1); scene.far.ready(); scene.fine.fit(cell); scene.speed = 28; scene.reach = reach;
const picture = () => { scene.drive(1 / 60); scene.draw(grid); renderer.draw(grid, { small: scene.fine }); };
for (let i = 0; i < 400; i++) picture();                    // (the engine has settled by then)
const rounds = [];
for (let round = 0; round < 5; round++) {
  globalThis.gc(); const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 4; i++) picture();
  rounds.push((process.memoryUsage().heapUsed - before) / 4096);
}
console.log(JSON.stringify({ kb: Math.round(rounds.sort((a, b) => a - b)[2]), split: scene.fine.stats.split }));
