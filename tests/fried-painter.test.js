import test from "node:test";
import assert from "node:assert/strict";
import { createLook } from "../addons/fried-look.js";
import { createMesh } from "../addons/fried-mesh.js";
import { createPainter } from "../addons/fried-painter.js";

const none = () => {}, ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray((c ?? a) * (d ?? b) * 4) }) : k === "measureText" ? () => ({ width: 1 }) : none), set: (t, k, v) => ((t[k] = v), true) });
const sheet = () => { const c = ctx(); return { width: 0, height: 0, style: {}, getContext: () => c, addEventListener: none, removeEventListener: none }; };
const scene = { camera: { pos: [0, 2, 6], look: [0, 0, 0], fov: 40 }, meshes: [{ mesh: createMesh([-1, -1, 0, 1, -1, 0, 0, 1, 0]), color: 0x80a0c0 }] }, look = createLook("scratch");

// A machine that takes so long for a picture: on the page, and until the next one can come.
function machine({ processor, card, refuse = 0, missing = false, broken = false }, more = {}) {
  let ms = 1000, drawn = [], refused = 0, made = 0, sizes = 0, gone = false; const at = { processor, card }, found = [];
  const makeCard = () => { made++; if (missing) return null; return { resize: () => { sizes++; }, destroy: () => { gone = true; }, trouble: null, render() { if (broken) throw Object.assign(new Error("no such step"), { say: "The graphics card refused to draw." }); if (refused++ < refuse) return false; ms += at.card[0]; drawn.push("card"); return true; } }; };
  const canvas = sheet(), cardCanvas = sheet(), p = createPainter({ canvas, cardCanvas, makeCanvas: sheet, fonts: null, clock: () => ms, makeCard, found: (w) => found.push(w), ...more });
  const step = (n = 1) => { let by = ""; for (let i = 0; i < n; i++) { const t = ms; by = p.render(scene, { look, then: () => { ms += at.processor[0]; drawn.push("processor"); } }); ms = Math.max(ms, t + at[by][1]); } return by; };
  p.resize(40, 20, 400, 400, 1);
  return { p, step, at, found, drawn, canvas, cardCanvas, rest: (t) => { ms += t; }, get made() { return made; }, get sizes() { return sizes; }, get gone() { return gone; } };
}

test("fried-painter: a quick picture stays on the processor, and the card is never made", () => {
  const m = machine({ processor: [4, 17], card: [1, 17] }); m.step(400);
  assert.equal(m.p.now, "processor"); assert.equal(m.made, 0); assert.equal(m.p.settled, false); assert.equal(m.canvas.style.visibility, "visible"); assert.equal(m.cardCanvas.style.visibility, "hidden");
  // It gets fuller: now the card is tried, and kept.
  m.at.processor = [24, 34]; m.step(80); assert.equal(m.p.now, "card"); assert.equal(m.made, 1); assert.deepEqual(m.found, ["card"]); assert.equal(m.canvas.style.visibility, "hidden"); assert.equal(m.cardCanvas.style.visibility, "visible");
});

test("fried-painter: whoever brings the pictures sooner goes on", () => {
  const phone = machine({ processor: [80, 100], card: [3, 35] }); phone.step(60); assert.equal(phone.p.now, "card"); assert.ok(phone.p.settled); assert.deepEqual(phone.p.known, { processor: { apart: 100, took: 80 }, card: { apart: 35, took: 3 } });
  const slow = machine({ processor: [9, 17], card: [1, 50] }); slow.step(60); assert.equal(slow.p.now, "processor"); assert.deepEqual(slow.found, ["processor"]); const n = slow.drawn.length; slow.step(200); assert.ok(!slow.drawn.slice(n).includes("card"), "and it is left at that");
  const even = machine({ processor: [12, 17], card: [1, 17] }); even.step(90); assert.equal(even.p.now, "card", "both keep up: the one that leaves the page its time");
  const close = machine({ processor: [20, 34], card: [22, 31] }); close.step(90); assert.equal(close.p.now, "processor", "a little sooner isn't worth it where it costs the page more");
});

test("fried-painter: another number of characters is weighed anew, a little more or less isn't", () => {
  const m = machine({ processor: [20, 34], card: [1, 17] }); m.step(60); assert.equal(m.p.now, "card"); m.p.resize(44, 20, 400, 400, 1); m.step(60); assert.equal(m.found.length, 1);
  m.at.card = [1, 60]; m.p.resize(80, 40, 400, 400, 1); assert.equal(m.p.settled, false); m.step(90); assert.equal(m.p.now, "processor"); assert.deepEqual(m.found, ["card", "processor"]); assert.ok(m.sizes >= 3);
});

test("fried-painter: a game can say which, and a saved answer is kept without trying", () => {
  const own = machine({ processor: [80, 100], card: [1, 17] }, { way: "processor" }); own.step(100); assert.equal(own.p.now, "processor"); assert.equal(own.made, 0); assert.ok(own.p.settled);
  own.p.way = "card"; own.step(); assert.equal(own.p.now, "card"); own.p.way = "auto"; assert.equal(own.p.settled, false); own.step(90); assert.equal(own.p.now, "card"); assert.equal(own.found.length, 1);
  const again = machine({ processor: [80, 100], card: [1, 17] }, { start: "card" }); assert.equal(again.step(), "card"); again.step(50); assert.deepEqual(again.found, []); assert.ok(!again.drawn.includes("processor"));
  assert.throws(() => { own.p.way = "gpu"; }, /no way "gpu"/); assert.throws(() => machine({}, { way: "fast" }), /"auto", "card", "processor"/);
});

test("fried-painter: a way that is plainly slower is left after a few pictures", () => {
  const m = machine({ processor: [20, 34], card: [1, 200] }); m.step(120); assert.equal(m.p.now, "processor"); assert.equal(m.drawn.filter((w) => w === "card").length, 11);
});

test("fried-painter: a machine that runs at another pace later is asked again, and the answer may turn round", () => {
  // (Measured on one phone in the same battle at 120 x 110 characters, twenty-five minutes apart: 43 ms apart by the processor and 34 by the card, then 18 and 30.)
  const m = machine({ processor: [25, 43], card: [3, 34] }); m.step(120); assert.equal(m.p.now, "card");
  m.at.processor = [15, 18]; m.at.card = [3, 30]; m.step(Math.ceil(20000 / 30) + 120); assert.equal(m.p.now, "processor"); assert.deepEqual(m.found, ["card", "processor"]);
  // Smooth now: nothing is tried, however long it goes on.
  const n = m.drawn.length; m.step(10000); assert.ok(!m.drawn.slice(n).includes("card"));
  // And hot again, which is seen in its own pictures, without waiting.
  m.at.processor = [25, 43]; m.at.card = [3, 34]; m.step(140); assert.equal(m.p.now, "card"); assert.equal(m.found.length, 3);
});

test("fried-painter: one that slows down in the middle of a trial slows both, and the better one is still found", () => {
  for (let at = 20; at < 80; at += 3) for (const [pace, processor, card, best] of [[2, 30, 22, "card"], [2, 24, 31, "processor"], [0.5, 60, 44, "card"], [0.5, 48, 62, "processor"]]) {
    const m = machine({ processor: [processor - 5, processor], card: [3, card] }); m.step(at); m.at.processor = [processor * pace - 5, processor * pace]; m.at.card = [3, card * pace]; m.step(110); assert.equal(m.p.now, best, `${processor} against ${card}, times ${pace} after ${at}`);
  }
});

test("fried-painter: where neither is smooth and the answer stays the same, it is looked at less and less often", () => {
  const m = machine({ processor: [40, 50], card: [3, 32] }); m.step(120); assert.equal(m.p.now, "card"); const n = m.drawn.length; m.step(Math.ceil(600000 / 32)); const by = m.drawn.slice(n), tried = by.filter((w) => w === "processor").length;
  assert.equal(m.p.now, "card"); assert.ok(tried > 20 && tried < 200, `${tried} of ${by.length}`); assert.deepEqual(m.found, ["card"]);
});

test("fried-painter: no card, a card that breaks and a card that misses a picture", () => {
  const missing = machine({ processor: [80, 100], card: [1, 17], missing: true }); missing.step(200); assert.equal(missing.p.now, "processor"); assert.equal(missing.made, 1, "asked once"); assert.match(missing.p.trouble.say, /no graphics card/); assert.ok(missing.p.settled);
  const broken = machine({ processor: [80, 100], card: [1, 17], broken: true }); broken.step(200); assert.equal(broken.p.now, "processor"); assert.match(broken.p.trouble.say, /refused to draw/); assert.ok(broken.gone); assert.equal(broken.drawn.length, 200, "every picture was drawn");
  const misses = machine({ processor: [80, 100], card: [1, 17], refuse: 3 }); misses.step(33); assert.equal(misses.drawn.length, 33); misses.step(60); assert.equal(misses.p.now, "card");
  const alone = machine({ processor: [80, 100], card: [1, 17] }, { cardCanvas: null }); alone.step(60); assert.equal(alone.p.now, "processor"); assert.ok(alone.p.settled); alone.p.way = "card"; alone.step(); assert.equal(alone.p.now, "processor");
});

test("fried-painter: a rest between two pictures is no slow picture, and nothing is drawn before it has a size", () => {
  const m = machine({ processor: [9, 17], card: [1, 17] }); for (let i = 0; i < 100; i++) { m.step(); m.rest(2000); } assert.equal(m.made, 0, "a game that draws now and then is never timed");
  const p = createPainter({ canvas: sheet(), makeCanvas: sheet, fonts: null }); assert.equal(p.render(scene, { look }), ""); p.resize(10, 5, 100, 100, 1); assert.equal(p.render(scene, { look }), "processor"); assert.ok([...p.grid.ch].some((c) => c !== 32)); assert.ok(p.mesh.depth.some((d) => d < 10)); p.destroy();
});

test("fried-painter: a phone whose pace goes up and down all the time isn't asked at every dip", () => {
  // (What Floats, on one phone, 28 to 60 ms a picture: 16 to 29 changes in 9,000 pictures up to 0.105.0, and the same answer each time.)
  for (const [processor, card, best] of [[46, 32, "card"], [40, 38, "card"], [32, 46, "processor"]]) for (let seed = 1; seed < 5; seed++) {
    let s = seed * 7919, pace = 1, aim = 1, turns = 0, was = "processor"; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, m = machine({ processor: [20, processor], card: [3, card] });
    for (let i = 0; i < 9000; i++) { if (i % 250 === 0) aim = 0.85 + r() * 0.75; pace += (aim - pace) * 0.02; const k = pace * (r() < 0.06 ? 1.8 : 0.85 + r() * 0.3); m.at.processor = [20, processor * k]; m.at.card = [3, card * k]; const by = m.step(); if (by !== was) { turns++; was = by; } }
    assert.equal(m.p.now, best, `${processor} against ${card}`); assert.ok(turns <= 18, `${turns} changes, ${processor} against ${card}`);
  }
});
