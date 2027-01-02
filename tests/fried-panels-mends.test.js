// What a second tab, a game's own words, many colours and a sea did to a front and to the words over a game: each of these went wrong, or cost far more, in 0.111.0.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createBoard } from "../addons/fried-board.js";
import { createComic } from "../addons/fried-comic.js";
import { browserShelf, createFront } from "../addons/fried-front.js";
import { createPops } from "../addons/fried-pops.js";
import { createRings } from "../addons/fried-rings.js";
import { FALL_FRONT } from "../addons/fried.fall.front.js";

const none = () => {};
// (A canvas that counts the boxes it is asked for.)
const sheet = (log) => { const c = { fillStyle: "", font: "", globalAlpha: 1, drawImage() { log.puts++; }, clearRect: none, fillRect() { log.boxes++; }, fillText: none }; return () => ({ width: 0, height: 0, style: {}, getContext: () => c }); };

test("a front: two tabs on one browser keep each other's versions, and what one removes stays removed", () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } }, tab = () => createFront(FALL_FRONT, { shelf: browserShelf("fall", storage) }), a = tab(), b = tab(), kept = () => browserShelf("fall", storage).all().map((v) => v.name).sort();
  a.save("x"); b.save("y"); assert.deepEqual(kept(), ["x", "y"]); a.remove("fall-y"); assert.deepEqual(kept(), ["x"]); b.save("z"); assert.deepEqual(kept(), ["x", "z"]);
});

test("words: a plain list is a game's own words, and one added at no time at all doesn't stay for ever", () => {
  const log = { puts: 0, boxes: 0 }, board = createBoard({ canvas: sheet(log)(), makeCanvas: sheet(log) }); board.resize(360, 400, 1); board.flat(0, 0, 10); const said = [], pops = { add: (text) => { said.push(text); return true; }, clear() {}, count: 0 }, comic = createComic(board, { pops, words: { blast: ["krakoom"], splash: "blub" } });
  comic.happens("blast", 0, 0, 0, 1e5); comic.happens("splash", 0, 0, 0, 1e3); assert.deepEqual(said, ["krakoom", "blub"]);
  const real = createPops(board); real.add("BOOM", 5, 5, 0); real.draw(NaN); real.add("BANG", 5, 5, 0); for (let t = 0; t < 9; t += 0.1) real.draw(t); assert.equal(real.count, 0);
});

test("a board: a hundred colours are made once, and dots beside each other are one box", () => {
  const log = { puts: 0, boxes: 0 }, board = createBoard({ canvas: sheet(log)(), makeCanvas: sheet(log) }); board.resize(400, 400, 1); const round = () => { const was = log.boxes; for (let c = 0; c < 100; c++) board.write(board.word("A"), 10, 10, 2, 0x010203 * (c + 1), 0); return log.boxes - was; };
  const first = round(); assert.ok(first <= 100 * 30, `${first} boxes for 100 letters`); assert.equal(round(), 0);
});

test("a ring on a sea: the same corners as in 0.111.0, for less than half the questions (1,600)", () => {
  let asked = 0; const rings = createRings({ height: (x, z) => { asked++; return Math.sin(x * 0.1) + Math.cos(z * 0.2); } }), all = createHash("sha256"); let most = 0;
  for (let i = 0; i < 60; i++) { const t = i / 20; rings.put("a", 3, 1, -5, 14); rings.put("b", 30, 0, 9, 8, "target"); rings.put("c", -20, 0, 9, 90, "reach"); asked = 0; for (const e of rings.draw({ pos: [Math.sin(t) * 50, 30, 60], look: [0, 0, 0], fov: 46 }, { cols: 160, rows: 80, aspect: 2 }, t)) { const n = e.mesh.triangles; all.update(`${e.color} ${n} `); all.update(new Uint8Array(new Float32Array(e.mesh.positions.subarray(0, n * 9)).buffer)); } most = Math.max(most, asked); }
  assert.equal(all.digest("hex").slice(0, 16), "f2c3c2462a8aaade"); assert.ok(most <= 744, `${most} questions`);
});
