// The sea, its cloth, fluids with walls and flames, made quicker: what they give is what fried 0.105.0 gave, little is thrown away, and a number that isn't one no longer empties the water (evolution/EVOLUTION.md, entry 175).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sums } from "./helpers/same-water.mjs";
import { createCurrent } from "../addons/fried-current.js";
import { createFluid } from "../addons/fried-fluid.js";
import { blown, createGusts, createSea } from "../addons/fried-sea.js";

for (const [name, was] of Object.entries({ open: "cc2ff408", coast: "b0547a92", cloth: "ee93c3d", shore: "fff4ba43", gusts: "cb9bc28c", fluid: "8429fbfe", elements: "a6260550", flame: "bfaf82fd" })) test(`${name}: forty steps to the last bit as they were in 0.105.0`, () => assert.equal(sums(name), was));

test("a picture of the sea and a step of water with walls throw little away", () => {
  const r = spawnSync(process.execPath, ["--expose-gc", "--min-semi-space-size=128", "--max-semi-space-size=128", fileURLToPath(new URL("helpers/same-water.mjs", import.meta.url)), "--waste"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const kb = JSON.parse(r.stdout); // (0.105.0: 344, 1,757, 993 and 760)
  assert.ok(kb.cloth < 100, `cloth: ${kb.cloth} KB`); assert.ok(kb.shore < 900, `shore: ${kb.shore} KB`); assert.ok(kb.gusts < 450, `gusts: ${kb.gusts} KB`); assert.ok(kb.fluid < 200, `fluid: ${kb.fluid} KB`);
});

test("fried-fluid: a number that isn't one is left out and said once, and the water stays", () => {
  const told = [], warn = console.warn; console.warn = (t) => told.push(t);
  try {
    for (const spoil of [(w) => w.splash(NaN, 5), (w) => w.splash(9, 9, { power: NaN }), (w) => w.splash(9, 9, { over: NaN }), (w) => w.stir(5, 5, 9, 9, { dt: NaN }), (w) => w.stir(5, 5, 9, 9, { radius: NaN }), (w) => w.moveRock(0, NaN, 9)]) {
      const w = createFluid(40, 20, { halfLife: 1e9 }); w.setRocks([{ x: 9, y: 9, r: 2 }]); w.splash(20, 10); w.step(0.1); told.length = 0; spoil(w); spoil(w); for (let i = 0; i < 5; i++) w.step(0.1);
      assert.ok(w.ink(20, 10) > 0.05); assert.ok(Number.isFinite(w.height(20, 10))); assert.equal(w.rocks[0].x, 9); assert.equal(told.length, 1); assert.match(told[0], /fried-fluid: \w+ was given \w+ NaN/);
    }
    const w = createFluid(40, 20); told.length = 0; w.stir(5, 5, 9, 9, { dt: Infinity }); w.splash(9, 9, { over: Infinity }); assert.equal(told.length, 0, "for ever is a length of time");
  } finally { console.warn = warn; }
});

test("fried-current and fried-sea: a step of no length that can be told leaves the time as it was", () => {
  const c = createCurrent({ parts: [{ kind: "stream", flowX: 1 }, { kind: "tide", flowX: 1, high: 1 }] }); c.step(1); c.step(NaN); c.step(1); assert.equal(c.time, 2); assert.ok(Number.isFinite(c.at(0, 0).x) && Number.isFinite(c.high));
  const s = createSea(blown(5)); assert.throws(() => s.step(Infinity), /takes seconds/); assert.ok(Number.isFinite(s.level(0, 0)));
});

test("fried-sea: a tide on the open sea has nothing to work out again, and rows say what spots say", () => {
  const s = createSea(blown(9)), foam = new Float64Array(200), y = new Float64Array(200); s.step(3); s.line(0, 0, 3, 1, 200, y, 0, foam); const was = [...foam]; s.set({ tide: 0.5 }); s.line(0, 0, 3, 1, 200, y, 0, foam); assert.deepEqual([...foam], was);
  const t = performance.now(); for (let i = 0; i < 200; i++) s.set({ tide: i / 200 }); assert.ok((performance.now() - t) / 200 < 0.2, "ms each");
  const g = createGusts(), out = new Float64Array(50); g.line(3, 4, 5, -2, 50, out, 7); for (let i = 0; i < 50; i++) assert.equal(out[i], g.at(3 + 5 * i, 4 - 2 * i, 7));
  const bay = createSea({ ...blown(6), coast: { bed: (x) => x / 10 - 5, from: [-50, -50], to: [80, 50], cells: 20 } }), deep = new Float64Array(30); bay.line(-40, 0, 4, 0, 30, y, 0, null, deep); for (let i = 0; i < 30; i++) assert.equal(deep[i], bay.deep(-40 + 4 * i, 0));
});
