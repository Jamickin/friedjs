// The words over a game: fried-board (the clear canvas), fried-pops (words that jump and trail), fried-comic (what physics does, as its sound) and fried-rings.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createBoard, createPins, createSigns, dotOf, spell, STAGES, TIMES_SIGN, wideOf } from "../addons/fried-board.js";
import { createPops, createTrails, POP_WAYS } from "../addons/fried-pops.js";
import { COMIC, COMIC_KINDS, COMIC_RULES, createComic } from "../addons/fried-comic.js";
import { createRings, RINGS } from "../addons/fried-rings.js";
import { createCamera } from "../addons/fried-march.js";
import { createMeshRenderer } from "../addons/fried-mesh.js";
import { createGrid } from "../addons/fried-grid.js";
import { createSmooth } from "../addons/fried-smooth.js";
import { box, createSolids } from "../addons/fried-solid.js";
import { createBreaks } from "../addons/fried-break.js";
import { createFloat } from "../addons/fried-float.js";
import { createElements } from "../addons/fried-elements.js";
import { createBodies } from "../addons/fried-body.js";
import { createBlasts } from "../addons/fried-blast.js";
import { createHulls } from "../addons/fried-hulls.js";
import { createShots, PACE, SHOT } from "../addons/fried-shot.js";
import { readShip } from "../addons/fried-shipyard.js";
import { createMaterials, MATERIALS } from "../addons/fried-materials.js";

// A canvas that writes down what is put on it. What a letter is can be told from where it is cut out of the sheet: `read` gives the letters of the last picture, from left to right.
function canvas() {
  const log = { puts: [], wipes: [], fills: 0, alpha: [] }, ctx = { globalAlpha: 1, drawImage(...a) { log.puts.push(a.slice(5)); log.alpha.push(ctx.globalAlpha); }, clearRect(...a) { log.wipes.push(a); }, fillRect() { log.fills++; }, fillText() {} };
  return { width: 0, height: 0, style: {}, getContext: () => ctx, log };
}
function make(options = {}, w = 360, h = 400, dpr = 2) { const c = canvas(), board = createBoard({ canvas: c, makeCanvas: canvas, ...options }); board.resize(w, h, dpr); const draw = (t) => { c.log.puts.length = c.log.wipes.length = c.log.alpha.length = 0; board.draw(t); return c.log.puts.length; }; draw(0); return { c, board, draw, log: c.log }; }
const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} is not ${b}`);

test("the board sees the world as the renderers do", () => {
  const { board } = make({}, 720, 800, 2);
  for (const camera of [{ pos: [3, 9, 14], look: [0, 1, 0], fov: 46 }, { pos: [0, 80, 0], look: [0, 0, 0] }, { pos: [-40, 2, -8], look: [9, 30, 4], fov: 70 }, { pos: [0, 5, 0], look: [0, 90, 0], fov: 50 }]) for (const aspect of [2, 2.1]) {
    const cols = 90, rows = 50, cam = createCamera(camera, { cols, rows, aspect }); board.look(camera, { cols, rows, aspect });
    for (const p of [[0, 0, 0], [5, -3, 2], [-9, 12, 30], [1, 100, 1]]) { const a = cam.project(p), b = board.project(...p); if (!a || a[2] < 1e-5) { assert.equal(b, null); continue; } close(b.x, (a[0] / cols) * 1440, 1e-5); close(b.y, (a[1] / rows) * 1600, 1e-5); close(b.z, a[2]); close(b.unit, (cam.scaleAt(p) * 1440) / cols, 1e-5); }
  }
  // Without the numbers of its characters: as if they were as high beside their width as they are.
  const camera = { pos: [3, 9, 14], look: [0, 1, 0], fov: 46 }; board.look(camera); const a = { ...board.project(4, 1, 2) }; board.look(camera, { cols: 72, rows: 40, aspect: 2 }); const b = board.project(4, 1, 2); close(a.x, b.x); close(a.y, b.y); close(a.unit, b.unit);
  // In 2D, and on the board itself.
  board.flat(-10, -2, 20); assert.deepEqual([board.project(0, 0, 0).x, board.project(0, 0, 0).y, board.project(0, 0, 0).unit], [400, 1520, 40]); assert.deepEqual([board.project(7, 9, null).x, board.project(7, 9, null).y], [14, 18]);
});

test("a board with nothing to show does nothing and is hidden, and what was written is wiped, to the last pixel and no further", () => {
  const { c, board, draw, log } = make(), pops = createPops(board), trails = createTrails(board), pins = createPins(board), signs = createSigns(board); assert.equal(c.style.visibility, "hidden"); assert.equal(draw(0.1) + log.wipes.length, 0);
  board.flat(0, 0, 20); let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647; const ids = [];
  for (const [smooth, calm] of [[null, false], [createSmooth({ value: 1 }), false], [null, true]]) { board.smooth = smooth; board.calm = calm; let last = []; for (let i = 0; i < 400; i++) {
    const t = 1 + i / 30; if (r() < 0.2) pops.add(["BOOM", "HIT", "SPLASH"][i % 3], r() * 18, r() * 20, 0, { way: POP_WAYS[i % POP_WAYS.length], size: 1 + r() * 4, color: i % 2 ? 0xffcc00 : 0x66ccff }, t); if (r() < 0.1) ids.push([trails.start("BOOM", r() * 18, r() * 20, 0, { size: 1 + r() * 2 }, t), r() * 18, r() * 20, r() - 0.5, r() - 0.5]); for (const d of ids) trails.to(d[0], (d[1] += d[3]), (d[2] += d[4]), 0); if (ids.length > 4) trails.end(ids.shift()[0], t); if (i % 9 < 5) pins.put(r() * 18, r() * 20, 0); if (i % 50 < 20) signs.put("SCORE", 300, 4, 1, 0xffffff, "right", i * 999);
    draw(t); for (const [x, y, w, h] of last) assert.ok(log.wipes.some(([a, b, c_, d]) => a <= x && b <= y && a + c_ >= x + w && b + d >= y + h), `picture ${i}: a letter at ${x}, ${y} (${w} x ${h}) is left behind by ${JSON.stringify(log.wipes)}`); last = log.puts.map((p) => [...p]);
  } pops.clear(); trails.clear(); ids.length = 0; draw(20); draw(20.1); assert.equal(c.style.visibility, "hidden"); assert.equal(draw(20.2) + log.wipes.length, 0); }
  // Another size: a new canvas, and letters for it. The same one: nothing.
  assert.equal(board.resize(360, 400, 2), false); assert.equal(board.resize(280, 300, 3), true); assert.deepEqual([c.width, c.height, board.made.letters], [840, 900, 0]); assert.throws(() => createBoard({ canvas: { getContext: () => null } }), /no 2D picture/);
});

test("letters: small ones are big ones, what there is no sign for is a question mark, and a number has its commas", () => {
  assert.deepEqual([...spell("Boom!").signs], [...spell("BOOM!").signs]); assert.deepEqual([...spell("日").signs], [...spell("?").signs]); assert.equal(spell("").wide, 0); const { board, draw } = make(), signs = createSigns(board); for (const [n, letters] of [[0, 1], [999, 3], [1000, 5], [1234567, 9], [-4, 1], [NaN, 1]]) { signs.put("", 4, 4, 1, 0xffffff, "left", n); assert.equal(draw(1), letters, String(n)); } assert.equal(board.digits(1000), [..."1,000"].reduce((w, c) => w + wideOf(spell(c).signs[0]) + 1, -1));
  assert.equal(dotOf(board, 1), 4, "two CSS pixels a dot is the smallest"); assert.ok(STAGES > 1 && TIMES_SIGN >= 0); const before = board.made.letters; board.ready([["BOOM", 2, 0xff0000]]); assert.equal(board.made.letters - before, STAGES * 3);
});

test("a word comes, is counted up, and goes; what doesn't fit makes way for what is bigger", () => {
  const { board, draw } = make(), pops = createPops(board, { most: 4, words: { HIT: { size: 1 }, BOOM: { size: 4 } } }); board.flat(0, 0, 20);
  assert.ok(pops.add("HIT", 9, 10, 0)); assert.equal(draw(0.3), 3); for (let i = 0; i < 11; i++) assert.ok(pops.add("HIT", 9 + (i % 3) * 0.3, 10, 0, null, 0.3)); assert.equal(pops.count, 1); assert.equal(draw(0.3), 6, "HIT ×12"); draw(1.35); assert.equal(pops.count, 0);
  for (let i = 0; i < 4; i++) assert.ok(pops.add("HIT", 3, 2 + i * 5, 0, null, 2)); assert.equal(pops.count, 4); assert.equal(pops.add("HIT", 15, 3, 0, { size: 0.5 }, 2), true, "a later one of the same size takes the oldest's place"); assert.ok(pops.add("BOOM", 12, 12, 0, null, 2)); assert.equal(pops.count, 4); for (let i = 0; i < 3; i++) pops.add("BOOM", 5, 3 + 6 * i, 0, null, 2); assert.equal(pops.add("HIT", 15, 18, 0, null, 2), false, "no room for a small one among big ones");
  // One over another: it moves aside, and a third on the same spot takes the place of the first. None lies over another.
  pops.clear(); for (const w of ["BOOM", "CRACK", "SPLASH"]) assert.ok(pops.add(w, 9, 10, 0, { size: 2 }, 3)); assert.equal(pops.count, 3); assert.equal(pops.add("HIT", 9, 10, 0, null, 3.1), false); assert.ok(pops.add("HIT", 9, 10, 0, null, 3.6)); assert.equal(pops.count, 3);
  // How much is said.
  pops.clear(); board.loud = 0; assert.equal(pops.add("HIT", 9, 10, 0), false); board.loud = 0.25; pops.add("HIT", 3, 3, 0, null, 4); pops.add("BOOM", 9, 10, 0, null, 4); assert.equal(pops.count, 1); board.loud = 1; board.on = false; assert.equal(pops.add("HIT", 3, 3, 0), false); board.on = true; pops.on = false; assert.equal(pops.add("HIT", 3, 3, 0), false);
});

test("in metres, a word is as big as it is near: gone from far off, and never over the whole screen", () => {
  const { board, draw, log } = make(), pops = createPops(board), high = (far) => { board.look({ pos: [0, 0, far], look: [0, 0, 0], fov: 50 }); pops.clear(); if (!pops.add("BOOM", 0, 0, 0, { tall: 3, way: "still" }, 1)) return 0; draw(1.5); return log.puts[0][3] / 2; };
  const sizes = [5, 20, 60, 90, 120, 200, 900].map(high); for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] <= sizes[i - 1], sizes.join()); assert.ok(sizes[0] <= 52 && sizes[0] > 40, sizes.join()); assert.equal(sizes[6], 0); assert.ok(sizes.filter(Boolean).every((s) => s >= 18));
  // On its way out of reach it gets fainter first. And one that the eye leaves behind goes.
  board.look({ pos: [0, 0, 130], look: [0, 0, 0], fov: 50 }); pops.clear(); assert.ok(pops.add("BOOM", 0, 0, 0, { tall: 3 }, 2)); draw(2.2); assert.ok(log.alpha[0] < 0.95 && log.alpha[0] >= 0.4); board.look({ pos: [0, 0, 900], look: [0, 0, 0] }); draw(2.3); assert.equal(pops.count, 0);
});

test("with less motion a word stands still and fades, and at 8-bit it only moves twelve times a second", () => {
  const { board, draw, log } = make({ calm: true }), pops = createPops(board); board.flat(0, 0, 20); for (const way of POP_WAYS) { pops.clear(); pops.add("SPLASH", 9, 10, 0, { way, size: 2 }, 1); const at = new Set(), seen = []; for (let t = 1; t < 1.98; t += 0.02) { draw(t); at.add(JSON.stringify(log.puts)); seen.push(log.alpha[0]); } assert.equal(at.size, 1, way); assert.ok(seen[0] === 1 && seen.at(-1) <= 0.5 && seen.every((a, i) => !i || a <= seen[i - 1]), way); }
  board.calm = false; pops.clear(); pops.add("SPLASH", 9, 10, 0, { way: "splash", size: 2 }, 1); const count = () => { const at = new Set(); for (let t = 1; t < 1.9; t += 1 / 120) { draw(t); at.add(JSON.stringify(log.puts)); } return at.size; }; const steps = count(); assert.ok(steps <= 12 && steps > 4, `${steps}`); board.smooth = createSmooth({ value: 1 }); pops.clear(); pops.add("SPLASH", 9, 10, 0, { way: "splash", size: 2 }, 1); assert.ok(count() > 40);
});

test("a word that trails: from where it set off to close behind the ball, longer as that gets further, and read from the left or from the top", () => {
  const { board, draw, log } = make({}, 360, 400, 1), trails = createTrails(board, { most: 2, letters: 9 }); board.flat(0, 0, 10);
  const fly = (x0, y0, x1, y1) => { trails.clear(); const id = trails.start("BOOM", x0, y0, 0, { stretch: "O" }, 1); assert.ok(id); const counts = []; for (let i = 1; i <= 20; i++) { trails.to(id, x0 + ((x1 - x0) * i) / 20, y0 + ((y1 - y0) * i) / 20, 0); draw(1 + i / 20); counts.push(log.puts.length); } return { id, counts, puts: log.puts.map((p) => [...p]) }; }, wide = (c) => wideOf(spell(c).signs[0]) + 2;
  const right = fly(3, 20, 33, 22); assert.ok(right.counts.every((n, i) => !i || n >= right.counts[i - 1] - 1) && right.counts.at(-1) === 9, right.counts.join()); const k = right.puts[0][3] / 10; assert.equal(k, 2); assert.equal(right.puts[0][2] / k, wide("B")); assert.equal(right.puts.at(-1)[2] / k, wide("M")); assert.ok(right.puts.slice(1, -1).every((p) => p[2] / k === wide("O"))); assert.ok(right.puts[0][0] < 40 && right.puts.at(-1)[0] + right.puts.at(-1)[2] < 330, "the ball is seen in front of it");
  const left = fly(33, 20, 3, 22); assert.equal(left.puts.reduce((a, b) => (a[0] < b[0] ? a : b))[2] / k, wide("B"), "the B is on the left"); const up = fly(18, 4, 19, 36); assert.equal(up.puts.reduce((a, b) => (a[1] < b[1] ? a : b))[2] / k, wide("B"), "and on top");
  // It hangs there for a moment, falls apart from its beginning, and is gone. Two at once, and a third only if it is bigger.
  trails.end(up.id, 2); assert.equal(draw(2.02), 9); draw(2.3); assert.ok(log.puts.length < 9 && log.puts.length > 0); draw(2.6); assert.equal(trails.count, 0); trails.to(up.id, 0, 0, 0); assert.ok(trails.start("BOOM", 3, 3, 0) && trails.start("BOOM", 9, 9, 0)); assert.equal(trails.start("BOOM", 4, 4, 0), 0); assert.ok(trails.start("BOOM", 4, 4, 0, { size: 3 })); assert.equal(trails.count, 2); board.loud = 0; assert.equal(trails.start("BOOM", 4, 4, 0, { size: 5 }), 0);
  // At a real ball's speed it is over in three pictures: the whole word is there after it.
  board.loud = 1; trails.clear(); const id = trails.start("BOOM", 3, 20, 0, { stretch: "O" }, 5); draw(5); for (let i = 1; i <= 3; i++) { trails.to(id, 3 + i * 10, 20, 0); draw(5 + i / 60); } trails.end(id, 5.05); assert.equal(draw(5.2), 9);
});

// What is said, in place of the board's words.
function heard(options) { const m = make(); m.board.flat(-20, -5, 18); const said = [], pops = { add: (text, x, y, z, how) => { said.push({ text, x, y, tall: how.tall, color: how.color, way: how.way }); return true; }, clear() {}, count: 0 }, comic = createComic(m.board, { pops, ...options }); return { ...m, comic, said, last: () => said.at(-1)?.text }; }

test("what is said follows from what happened, how hard, and to what", () => {
  const { comic, said, last } = heard(); for (const [what, stuff, energies, words] of [["hit", "oak", [0.2, 40, 2000, 1e6], ["tok", "knock", "thunk", "crack"]], ["hit", "steel", [0.3, 10, 9e4], ["tink", "clink", "klaaang"]], ["hit", "glass", [0.2], ["tink"]], ["hit", "metal", [0.2], ["tink"]], ["hit", "nobody knows", [1e6], ["wham"]], ["splash", null, [0.06 * 2, 3e5], ["plip", "kersplash"]], ["splash", "honey", [1e5], ["glop"]], ["break", "glass", [1, 1e5], ["tinkle", "smash"]], ["blast", null, [60, 1e8], ["pop", "kaboom"]]]) energies.forEach((e, i) => { assert.ok(comic.happens(what, 0, 0, 0, e, stuff)); assert.equal(last(), words[i], `${what} ${stuff} ${e}`); });
  comic.happens("hit", 0, 0, 0, 16, "oak"); close(said.at(-1).tall, COMIC_RULES.tall * 2); comic.rules.big = 3; comic.happens("hit", 0, 0, 0, 16, "oak"); close(said.at(-1).tall, COMIC_RULES.tall * 6); const n = said.length; for (const e of [0.01, 0, NaN, -4]) assert.equal(comic.happens("hit", 0, 0, 0, e, "oak"), false); comic.on = false; assert.equal(comic.happens("hit", 0, 0, 0, 99, "oak"), false); assert.equal(said.length, n); comic.on = true; assert.throws(() => comic.happens("yawn", 0, 0, 0, 9), /nothing happens that is called "yawn"/);
  for (const what of COMIC_KINDS) { const row = COMIC[what]; assert.ok(row.any && row.from < row.to, what); for (const [stuff, w] of Object.entries(row)) if (w.words) { assert.ok(w.words.every((t) => /^[a-z]+$/.test(t) && t.length <= 9) && POP_WAYS.includes(w.way), `${what} ${stuff}`); assert.ok(stuff === "any" || MATERIALS[stuff] || Object.values(MATERIALS).some((m) => m.kind === stuff), `${what}: fried-materials has no ${stuff}`); } }
});

test("a game's own words: for a stuff, for a kind, silence, and something only that game has", () => {
  const stuff = createMaterials({ driftwood: { like: "pine" }, jelly: { kind: "jelly", density: 1000 } }), { comic, last, said } = heard({ materials: stuff, words: { hit: { oak: ["thock"], wood: { color: 0x123456 }, jelly: "boing", stone: false }, splash: false, magic: { any: { words: ["zap", "zzzap"], color: 7, way: "ring", long: 1 } } } });
  comic.happens("hit", 0, 0, 0, 5, "oak"); assert.equal(last(), "thock"); comic.happens("hit", 0, 0, 0, 1e6, "driftwood"); assert.equal(last(), "crack"); assert.equal(said.at(-1).color, 0x123456); comic.happens("hit", 0, 0, 0, 5, "jelly"); assert.equal(last(), "boing"); comic.happens("magic", 0, 0, 0, 1e5); assert.equal(last(), "zzzap"); const n = said.length; comic.happens("hit", 0, 0, 0, 5, "granite"); comic.happens("splash", 0, 0, 0, 500); assert.equal(said.length, n); comic.say(null); comic.happens("hit", 0, 0, 0, 0.2, "oak"); assert.equal(last(), "tok");
});

test("fried's own physics says it all by itself: a can rings, a plank cracks, glass goes, what falls in splashes, and what lies there is quiet", () => {
  const { comic, said, draw } = heard(), stuff = createMaterials(), solids = createSolids({ ground: { height: (x) => (x < 10 ? 0 : -9) } }), breaks = createBreaks(solids, { seed: 7 }), sea = createFloat({ level: -2 }); solids.meet = breaks.meet; let t = 0;
  const run = (s) => { const from = said.length; for (let i = 0; i < s * 60; i++) { solids.step(comic.touch); breaks.step(comic.broke); sea.push(solids.list, 1 / 60); comic.water(solids.list); comic.moves(solids.list); draw((t += 1 / 60)); } return said.slice(from).map((s_) => s_.text); };
  solids.add({ x: 0, y: 0.5, w: 1, h: 1, ...stuff.part("granite"), tough: 0 }); assert.deepEqual(run(1), [], "a block that is put down");
  solids.add({ x: -5, y: 3, spin: 4, shapes: [{ points: box(0.4, 0.5), ...stuff.part("steel"), deep: 0.4, density: 60, tough: 0, bounce: 0.4, rings: true }] }); const can = run(3); assert.ok(can.length >= 2 && can.every((w) => ["tink", "clink", "clang"].includes(w)), can.join()); assert.deepEqual(run(2), [], "and then it lies there");
  const ball = solids.add({ x: -9, y: 0.25, vx: 3, ...stuff.ball("cast iron", 0.2) }); assert.ok(run(1).includes("rattle") || said.some((s) => /rattle|clatter/.test(s.text)), "it rolls"); solids.remove(ball);
  solids.add({ x: 5, y: 1, w: 0.1, h: 2, ...stuff.part("glass") }); run(0.1); solids.add({ x: 3, y: 1, vx: 12, ...stuff.ball("cast iron", 0.1) }); assert.ok(run(0.5).some((w) => COMIC.break.glass.words.includes(w)));
  solids.add({ x: 14, y: 1, w: 1, h: 1, ...stuff.part("pine") }); const wet = run(1.2); assert.ok(wet.some((w) => COMIC.splash.any.words.includes(w)), wet.join());
  // fried-body's, and a blast.
  const bodies = createBodies({ ground: false }), blasts = createBlasts(bodies, { onBlast: comic.blast }); blasts.set({ x: 0, y: 2, power: 600 }); blasts.step(1 / 60); assert.match(said.at(-1).text, /boom/);
});

test("a fire says so when it catches, crackles on, and hisses when it is put out", () => {
  const { comic, said, draw } = heard(), fire = createElements(12, 8, { water: false, lighting: false, seed: 3 }); fire.paint("fuel", 0, 0, 11, 7, { radius: 20, to: 1 }); fire.ignite(6, 6, 1); const run = (from, to) => { for (let t = from; t < to; t += 1 / 60) { fire.update(t); comic.fire(fire, (x, y) => ({ x: x * 0.2, y: 2 - y * 0.2 })); draw(t); } }; run(1, 5);
  const words = new Set(said.map((s) => s.text)); assert.ok(COMIC.burn.any.words.some((w) => words.has(w)) && words.has("crackle"), [...words].join()); assert.ok(said.length < 9, `${said.length} in four seconds`); const n = said.length; fire.paint("wet", 0, 0, 11, 7, { radius: 20, to: 1 }); run(5, 5.5); assert.equal(said.slice(n).filter((s) => COMIC.douse.any.words.includes(s.text)).length, 1, said.slice(n).map((s) => s.text).join()); run(5.5, 9); assert.ok(said.length <= n + 2);
});

test("what flies drags its word along, a number of them at once, and lets go of it when it has arrived", () => {
  const { board, draw, log } = make(), comic = createComic(board, { trail: 3 }); board.flat(0, 0, 18); draw(1); const balls = Array.from({ length: 200 }, (_, i) => ({ x: 1, y: 2 + (i % 20), vx: 12 + (i % 5) })); let started = 0; for (const b of balls) if (comic.shot(b, b.x, b.y, 0, 2e5)) started++; assert.equal(started, 3); let t = 1, most = 0;
  for (let i = 0; i < 60; i++) { t += 1 / 60; for (const b of balls) { b.x += b.vx / 60; comic.fly(b, b.x, b.y, 0); } most = Math.max(most, draw(t)); } assert.ok(most > 12, "BOOOOOM"); assert.equal(comic.trails.count, 3); comic.landed(balls[0]); for (let i = 0; i < 60; i++) draw((t += 1 / 60)); assert.equal(comic.trails.count, 0); assert.equal(log.puts.length, 0); assert.doesNotThrow(() => comic.fly({}, 0, 0, 0));
});

test("word and sound are one event: what foley is told, once for many at a time", () => {
  const calls = [], foley = { rules: { fast: 20, near: 20 } }; for (const k of ["thud", "ring", "splash", "boom"]) foley[k] = (o) => { calls.push([k, o]); assert.ok(Object.values(o).every((v) => Number.isFinite(v) && v >= (v === o.pan ? -1 : 0)), JSON.stringify(o)); return true; }; const { comic, draw } = heard({ foley }); draw(1);
  comic.happens("hit", 0, 0, 0, 90, "steel", 6, 5); comic.happens("hit", 0, 0, 0, 90, "steel", 6, 5); assert.deepEqual(calls.map((c) => c[0]), ["thud", "ring"]); assert.equal(calls[0][1].weight, 5); draw(1.2); comic.happens("hit", 0, 0, 0, 90, "oak"); comic.happens("splash", 1, 0, 0, 90); comic.happens("blast", 1, 0, 0, 1e6); assert.deepEqual(calls.slice(2).map((c) => c[0]), ["thud", "splash", "boom"]); comic.sound = false; draw(1.5); comic.happens("blast", 1, 0, 0, 1e6); assert.equal(calls.length, 5);
});

test("a ring lies round its place for the processor's renderer, no thinner than a character from anywhere, and closes once", () => {
  const rings = createRings(), mesh = createMeshRenderer(), view = { cols: 90, rows: 50, aspect: 2 }; let t = 1;
  for (const [far, fov] of [[30, 50], [200, 40], [3000, 40]]) { const camera = { pos: [0, far * 0.7, far * 0.7], look: [0, 0, 0], fov }, grid = createGrid(90, 50); t += 9; for (let i = 0; i < 9; i++) { rings.put("a", 0, 0, 0, 6); rings.draw(camera, view, t + i / 12); } rings.put("a", 0, 0, 0, 6); const meshes = rings.draw(camera, view, t + 1); assert.ok(meshes.length === 2 && meshes.every((m) => m.mesh.positions.subarray(0, m.mesh.triangles * 9).every(Number.isFinite))); mesh.render(grid, { camera, meshes, ambient: [1, 1, 1] }, { aspect: 2 });
    let left = 0, right = 0, low = 0, high = 0; for (let x = 0; x < 90; x++) if (mesh.ids[25 * 90 + x]) x < 45 ? left++ : right++; for (let y = 0; y < 50; y++) if (mesh.ids[y * 90 + 45]) y < 25 ? high++ : low++; assert.ok(left && right && low && high, `from ${far}: ${left} ${right} ${high} ${low}`); assert.equal(mesh.ids[25 * 90 + 45], 0, "and nothing in the middle"); }
  // Put again each picture or gone; the same list and the same models each time; as far as it reaches is never more than that.
  const camera = { pos: [0, 90, 90], look: [0, 0, 0] }; rings.put("b", 0, 0, 0, 40, "reach"); const one = rings.draw(camera, view, 50), model = one[0], reach = Math.max(...Array.from({ length: model.mesh.triangles * 3 }, (_, i) => Math.hypot(model.mesh.positions[i * 3], model.mesh.positions[i * 3 + 2]))); assert.ok(reach >= 40 && reach < 45, `${reach}`); rings.put("b", 0, 0, 0, 40, "reach"); assert.equal(rings.draw(camera, view, 51)[0], model); assert.equal(rings.draw(camera, view, 52).length, 0); assert.equal(rings.count, 0);
  const wide = (r, time) => { r.put("c", 0, 0, 0, 10); return r.draw({ pos: [0, 60, 40], look: [0, 0, 0] }, view, time).reduce((m, e) => Math.max(m, ...e.mesh.positions.subarray(0, 3)), 0); }, r = createRings(), widths = [0, 1, 2, 3, 6].map((i) => wide(r, 1 + i / 12)); assert.ok(widths[0] > widths[1] && widths[1] > widths[2] && widths[2] > widths[3] * 0.9, widths.join()); const still = createRings({ calm: true }), a = wide(still, 1); assert.equal(wide(still, 2.3), a);
  assert.throws(() => { rings.put("d", 0, 0, 0, 3, "halo"); rings.draw(camera, view, 60); }, /no "halo"/); assert.ok(Object.values(RINGS).every((k) => k.dashes > 0)); rings.on = false; assert.equal(rings.draw(camera, view, 61).length, 0);
});

test("a ball of fried-shot drags its word along at any pace, and what it goes through of fried-hulls says it once", () => {
  const wall = readShip({ name: "wall", parts: [0, 1, 2].flatMap((z) => [0, 1, 2].map((y) => ({ name: `plank ${z} ${y}`, stuff: "oak", fixed: true, beam: [[-2, 0.5 + y, z * 0.6], [2, 0.5 + y, z * 0.6]], wide: 0.15, high: 1 }))) });
  for (const pace of [PACE.real, PACE.arcade]) { const { board, draw } = make(), comic = createComic(board), hulls = createHulls({ ground: 0 }), shots = createShots(hulls, { pace }), at = [0, 1.5, -9], known = new Set(), spoke = new Set(), said = []; board.flat(-10, -4, 18); hulls.launch(wall, { x: 0, y: 0, z: 0 }); hulls.step(); hulls.events.length = 0; shots.fire({ at, v: shots.aim(at, [0, 1.5, 3], { ...SHOT[24], speed: 400 }), ...SHOT[24], who: 7 }); let t = 1, trails = 0, planks = 0; draw(t);
    for (let i = 0; i < 90; i++) { shots.step(); hulls.step(); for (const b of shots.list) if (known.has(b)) comic.fly(b, b.x, b.y, b.z); else { known.add(b); assert.ok(comic.shot(b, b.x, b.y, b.z, 0.5 * b.mass * (b.vx ** 2 + b.vy ** 2 + b.vz ** 2))); } for (const e of hulls.events) if (e.what === "hit") { planks++; assert.equal(e.kind, "oak"); if (!spoke.has(e.who)) { spoke.add(e.who); said.push(comic.happens("hit", e.x, e.y, e.z, e.energy, e.kind)); } } hulls.events.length = 0; draw((t += 1 / 60)); trails = Math.max(trails, comic.trails.count); } assert.ok(planks >= 2, `${planks} planks`); assert.deepEqual(said, [true]); assert.equal(trails, 1); }
});

test("two hundred ships firing cost a board next to nothing in memory and no more than its most words", () => {
  const { board, draw } = make(), comic = createComic(board); board.look({ pos: [0, 90, 120], look: [0, 0, 0], fov: 50 }); let t = 1, n = 5; const r = () => (n = (n * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 600; i++) { for (let k = 0; k < 20; k++) comic.happens(k % 3 ? "splash" : "hit", (r() - 0.5) * 120, 1, (r() - 0.5) * 120, 1e5 * r(), k % 3 ? null : "oak"); const puts = draw((t += 1 / 60)); assert.ok(comic.pops.count <= 24 && puts <= 24 * 12); } assert.ok(board.made.sheets <= 3);
});

const tsc = fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url));
test("a game in TypeScript gets their types", { skip: !existsSync(tsc) && "tsc not installed" }, () => { const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", fileURLToPath(new URL("types/comic.ts", import.meta.url))], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr); });
