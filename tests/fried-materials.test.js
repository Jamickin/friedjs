// fried-materials: real numbers with a source or a warning each, a game's own beside them, and that they do in the other modules what they should.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createMaterials, MATERIALS } from "../addons/fried-materials.js";
import { FACTS, SOURCES } from "../addons/fried-materials-facts.js";
import { createSolids, SOLID } from "../addons/fried-solid.js";
import { createBreaks, TOUGH } from "../addons/fried-break.js";
import { createFloat, SEA } from "../addons/fried-float.js";
import { createBodies, HITTERS } from "../addons/fried-body.js";
import { createBlasts } from "../addons/fried-blast.js";

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || "value"}: ${a}, expected ${b} give or take ${by}`);

test("fried-materials: every number has a source or is marked as an estimate, and lies among the real ones", () => {
  assert.deepEqual(Object.keys(FACTS), Object.keys(MATERIALS)); const used = new Set();
  for (const [name, m] of Object.entries(MATERIALS)) {
    assert.deepEqual(Object.keys(FACTS[name]).sort(), Object.keys(m).filter((k) => k !== "kind").sort(), name);
    for (const [k, f] of Object.entries(FACTS[name])) {
      const at = `${name}, ${k}`; assert.ok(["measured", "worked out", "estimate"].includes(f.how), at); if (f.how === "estimate") assert.ok(f.note.length > 3, `${at}: says what it was guessed from`); else assert.ok(f.from.length, `${at}: has a source`);
      for (const id of f.from) { assert.ok(SOURCES[id], `${at}: ${id}`); used.add(id); } assert.equal(Number.isNaN(f.low), Number.isNaN(f.high), at); if (!Number.isNaN(f.low)) assert.ok(f.low <= m[k] && m[k] <= f.high, `${at}: ${m[k]} is not from ${f.low} to ${f.high}`);
    }
  }
  assert.deepEqual(Object.keys(SOURCES).filter((id) => !used.has(id)), []); for (const s of Object.values(SOURCES)) assert.match(s.url, /^https:\/\/\S+$/);
});

test("fried-materials: what fried's modules take for normal lies among these", () => {
  const { oak, pine, glass, granite, limestone, ice } = MATERIALS; assert.ok(SOLID.density > pine.density && SOLID.density < oak.density); assert.equal(SEA.thick, MATERIALS["fresh water"].density); assert.ok(TOUGH.wood > pine.tough && TOUGH.wood < oak.tough); assert.equal(TOUGH.glass, glass.tough);
  const within = (v, f) => assert.ok(v >= f.low && v <= f.high, `${v}`); within(TOUGH.stone, FACTS.granite.tough); within(TOUGH.stone, FACTS.limestone.tough); within(TOUGH.ice, FACTS.ice.tough); assert.ok(granite.tough > limestone.tough && limestone.tough > ice.tough);
  near(createMaterials().body("cast iron", HITTERS.cannonball.radius).mass, HITTERS.cannonball.mass, 0.2, "the cannonball of fried-body");
});

test("fried-materials: a game's own, its own idea of oak, and everybody else's left alone", () => {
  const a = createMaterials({ driftwood: { like: "pine", density: 430, color: 7 }, oak: { tough: 4000 }, slime: { kind: "goo", density: 1100 } }), b = createMaterials();
  assert.equal(a.get("driftwood").strong, MATERIALS.pine.strong); assert.equal(a.get("driftwood").color, 7); assert.ok(a.get("driftwood").soaked < MATERIALS.pine.soaked && a.get("driftwood").soaked > 1025); assert.equal(a.get("oak").tough, 4000); assert.equal(a.get("oak").density, 710); assert.equal(b.get("oak").tough, 9900); assert.ok(!b.has("driftwood"));
  assert.deepEqual(a.names("goo"), ["slime"]); assert.equal(a.names("wood").length, b.names("wood").length + 1); assert.deepEqual(a.part("slime"), { density: 1100, grip: 0.5, bounce: 0, tough: 0, stuff: "slime" }); assert.equal(a.part(MATERIALS.lead).density, 11340);
  const before = b.part("oak"); b.set("oak", { density: 800 }); assert.equal(before.density, 710); assert.equal(b.part("oak").density, 800); assert.throws(() => { MATERIALS.oak.density = 1; }, TypeError);
});

test("fried-materials: what is wrong is said in words", () => {
  const s = createMaterials(); assert.throws(() => s.get("oka"), /no "oka"; there are balsa, cork/); assert.throws(() => s.set("x", { strong: 5 }), /no density/); assert.throws(() => s.set("oak", { density: NaN }), /density is NaN/); assert.throws(() => s.set("oak", { bounce: 2 }), /0 to 1/); assert.throws(() => s.set("oak", { grip: -1 }), /from 0 up/); assert.throws(() => s.set("oak", 700), /like: "oak"/);
  assert.throws(() => createMaterials({ x: { like: "y" } }), /no "y"/); assert.throws(() => s.part("honey"), /it runs/); assert.throws(() => s.carries("oak", { long: 1 }), /long, wide, thick/);
});

test("fried-materials: the sums are the school book's", () => {
  const s = createMaterials(); near(s.lies("oak"), 710 / 1025, 1e-12); assert.ok(s.lies("oak", "sea water", 1) > 1, "soaked through it sinks"); near(s.density("oak", 0.5), 955, 1e-9); assert.equal(s.density("steel", 1), 7850); assert.ok(s.lies("cast iron", "mercury") < 1 && s.lies("gold", "mercury") > 1);
  for (const n of s.names("wood")) assert.ok(n === "cork" || s.lies(n, "sea water", 1) > 1, n);
  // 105 MPa in a beam of 0.3 by 0.05 m: M = s w t² / 6 = 13125 N·m = F L / 4.
  near(s.carries("oak", { long: 2, wide: 0.3, thick: 0.05 }), (4 * 13125) / 2 / 9.81 - 710 * 2 * 0.3 * 0.05 * 0.5, 1e-6); assert.equal(s.carries("limestone", { long: 40, wide: 0.3, thick: 0.05 }), 0, "it doesn't hold itself"); assert.equal(s.carries("rubber", { long: 1, wide: 1, thick: 1 }), 0);
  near(s.breaks("oak", { wide: 0.3, thick: 0.05 }), 148.5, 1e-9); near(s.pierced("oak", { mass: 8.165, radius: 0.064, speed: 350 }), 0.76, 0.03, "the 18-pounder at 400 yards"); assert.ok(Number.isNaN(s.pierced("gold", { mass: 1, radius: 0.1, speed: 9 })));
});

test("fried-materials: in fried-solid, fried-float and fried-break each does as it should", () => {
  const s = createMaterials(), lies = (name, pool, wet) => { const solids = createSolids({ ground: { height: () => -4 } }), sea = createFloat({ level: 0, thick: s.get(pool).density }), b = solids.add({ y: 0.3, w: 1.4, h: 0.6, ...s.part(name, { wet }) }); for (let i = 0; i < 60 * 40; i++) { sea.push(solids.list, 1 / 60); solids.step(); } return b; };
  for (const [name, pool] of [["oak", "sea water"], ["cork", "fresh water"], ["ice", "fresh water"], ["cast iron", "mercury"]]) near(lies(name, pool, 0).wet, s.lies(name, pool), 0.01, `${name} in ${pool}`); for (const [name, wet] of [["lignum vitae", 0], ["cast iron", 0], ["oak", 1]]) assert.ok(lies(name, "sea water", wet).y < -3, `${name} goes down`);
  // The same iron ball on a slab of each.
  const struck = (name, speed, more) => { const solids = createSolids({ gravity: 0 }), breaks = createBreaks(solids, { seed: 2 }), slab = solids.add({ w: 0.12, h: 1.6, ...s.part(name), deep: 0.5, held: true, ...more }); solids.meet = breaks.meet; let n = 1; const ball = solids.add({ x: -2, ...s.ball("cast iron", 0.12), vx: speed }); for (let i = 0; i < 90; i++) { solids.step(); breaks.step((p) => { n = p.length; }); } assert.equal(slab.shapes[0].stuff, name); assert.equal(ball.shapes[0].radius, 0.12, "the ball stays whole"); return n; };
  assert.equal(struck("oak", 3), 1); assert.ok(struck("oak", 12) > 1); assert.ok(struck("limestone", 3) > 1); assert.equal(struck("steel", 12), 1); assert.ok(struck("cast iron", 3) > 1, "cast iron snaps"); assert.equal(struck("wrought iron", 3), 1, "wrought iron doesn't"); assert.equal(struck("glass", 12, { tough: 0 }), 1);
});

test("fried-solid: a thing of one part as games had it, with no `stuff`, is as it was", () => {
  const b = createSolids().add({ w: 1, h: 1, density: 330, tough: 1500 }); assert.equal(b.shapes[0].tough, undefined); assert.equal(b.shapes[0].stuff, undefined);
});

test("fried-materials: in fried-body lead lands with a thump and rubber bounces", () => {
  const s = createMaterials(), high = (name) => { const bodies = createBodies(), b = bodies.add({ y: 2, ...s.body(name, 0.1) }); let up = 0, hit = false; for (let i = 0; i < 150; i++) { bodies.step(); if (b.y < 0.13) hit = true; if (hit) up = Math.max(up, b.y); } return up; }; assert.ok(high("rubber") > 1.1); assert.ok(high("lead") < 0.25); near(s.body("gold", 0.1).mass, 80.8, 0.1);
});

test("fried-materials: one blast throws cork far and lead hardly", () => {
  const s = createMaterials(), bodies = createBodies(), blasts = createBlasts(bodies), cork = bodies.add({ x: 2, y: 0.2, ...s.body("cork", 0.2) }), lead = bodies.add({ x: -2, y: 0.2, ...s.body("lead", 0.2) }); blasts.set({ x: 0, y: 0.2 }); let a = 0, b = 0; for (let i = 0; i < 30; i++) { bodies.step(); blasts.step(); a = Math.max(a, cork.vx); b = Math.max(b, -lead.vx); } assert.ok(b > 0 && a > 20 * b, `${a} and ${b} m/s`);
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("fried-materials: a consumer written in TypeScript compiles, and what is wrong in it is found", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", fileURLToPath(new URL("types/materials.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("fried-materials: a game that takes something else from fried.fall doesn't get the table with it", { skip: !existsSync(new URL("../node_modules/esbuild", import.meta.url)) && "esbuild not installed" }, async () => {
  const { build } = await import("esbuild"), made = async (word) => (await build({ stdin: { contents: `import { ${word} } from "./addons/fried.fall.js"; console.log(${word}());`, resolveDir: fileURLToPath(new URL("..", import.meta.url)) }, bundle: true, minify: true, format: "esm", write: false })).outputFiles[0].text;
  assert.ok(!(await made("createBodies")).includes("lignum vitae")); assert.ok((await made("createMaterials")).includes("lignum vitae"));
});
