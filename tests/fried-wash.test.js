// The wave that washes a loading screen off the page: what it draws, when it says no, and that nothing of it is left.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createWash, createWave, WASH_LOOK } from "../addons/fried-wash.js";
import { createGrid, TRANSPARENT } from "../addons/fried-grid.js";
import { createSmooth } from "../addons/fried-smooth.js";
import { raise } from "../addons/fried-raise.js";
import { loadingStage } from "./helpers/loading-stage.js";

const sea = (g) => { let n = 0; for (const b of g.bg) if (b !== TRANSPARENT) n++; return n / g.n; };
function stage(t, options = {}, page = {}) {
  const s = loadingStage(page), under = s.body.appendChild(s.element()), cover = s.body.appendChild(s.element()), after = s.body.appendChild(s.element()), wash = createWash(options), state = { done: 0 };
  t.after(s.close); cover.style.zIndex = "7"; under.style.zIndex = "1";
  return { s, cover, after, wash, state, layer: () => s.body.children.find((c) => c.className === "wash"), go: () => wash.over(cover, () => { state.done++; cover.remove(); }), left: () => s.waiting + s.window.on.length + s.document.on.length };
}

test("fried-wash: a wave comes from the head of the screen, is all over it at no more than its length, and draws off after itself", () => {
  const wave = createWave(60, 62), g = createGrid(60, 62), much = [];
  for (let i = 0; i < wave.pictures; i++) much.push(sea(wave.step(i).draw(g, i)));
  assert.equal(wave.pictures, 13);
  assert.ok(much[0] > 0 && much[0] < 0.1, `${much}`); assert.ok(Math.max(...much) > 0.6); assert.ok(much.at(-1) < 0.15);
  const top = Math.max(...much), at = much.indexOf(top); for (let i = 1; i <= at; i++) assert.ok(much[i] > much[i - 1]); for (let i = at + 1; i < much.length; i++) assert.ok(much[i] < much[i - 1]);
  for (const c of g.ch) assert.ok(c >= 32 && c < 127, "ASCII only");
});

test("fried-wash: as a curtain it covers all of the grid for a moment, from wherever it comes", () => {
  for (const from of [{ x: 15, y: 0 }, { x: 0, y: 30 }, { x: 40, y: 70 }, { x: 12, y: 20 }]) {
    const wave = createWave(61, 45, { from, pictures: 16, arrives: 0.5, leaves: 0.5 }), g = createGrid(61, 45), much = [];
    for (let i = 0; i < 16; i++) much.push(sea(wave.step(i).draw(g, i)));
    assert.ok(much[7] > 0.999, `${JSON.stringify(from)} ${much}`); assert.ok(much[15] < 0.2);
  }
});

test("fried-wash: the same wave every time, and its own colours", () => {
  const draw = (o) => { const w = createWave(40, 30, o), g = createGrid(40, 30); for (let i = 0; i < 5; i++) w.step(i).draw(g, i); return g; };
  const a = draw(), b = draw(); assert.deepEqual(a.ch, b.ch); assert.deepEqual(a.fg, b.fg);
  const ink = [0x2a1c02, 0x5c3f06, 0xa5740c, 0xe6ae22, 0xffdb6a, 0xfffbdc], gold = draw({ ink, paper: 0x0a0702 });
  assert.ok(gold.fg.includes(ink[4]) && gold.bg.includes(0x0a0702)); assert.ok(!gold.fg.includes(WASH_LOOK.ink[4])); assert.ok(a.fg.includes(WASH_LOOK.ink[4]));
  assert.throws(() => createWave(40, 30, { sea: [1, 2] }), /fried-wash: sea is a list of colours/); assert.throws(() => createWash({ ink: 0xff }), /fried-wash: ink is a list/); assert.throws(() => createWash({ ms: 0 }), /fried-wash: ms is how long/);
});

test("fried-wash: washes the cover off, over it and no higher, and nothing of it is left", (t) => {
  const p = stage(t); assert.equal(p.go(), true); assert.equal(p.wash.running, true);
  const layer = p.layer(), all = p.s.body.children; assert.equal(all.indexOf(layer), all.indexOf(p.cover) + 1, "right after the cover"); assert.equal(layer.style.zIndex, "7");
  assert.equal(p.cover.style.pointerEvents, "none"); assert.equal(layer.style.pointerEvents, "none");
  p.s.turn(4); const d = Number(/a([\d.]+) /.exec(p.cover.style.clipPath)[1]); assert.ok(d >= 0); p.s.turn(4); assert.ok(Number(/a([\d.]+) /.exec(p.cover.style.clipPath)[1]) > d, "the cover goes as the water reaches it");
  p.s.turn(8); assert.equal(p.cover.style.visibility, "hidden", "under the sea all over"); assert.equal(p.state.done, 0);
  p.s.turn(14); assert.equal(p.state.done, 1); assert.equal(p.wash.running, false); assert.equal(p.layer(), undefined); assert.equal(p.cover.parentNode, null);
  assert.equal(p.left(), 0, "no frame, no timer, no listener"); for (const el of p.s.made) if (el.tagName === "canvas") assert.equal(el.width * el.height, 0, "no canvas that holds anything");
  assert.equal(p.wash.last.pictures, 13); assert.equal(p.wash.last.of, 13); assert.ok(Math.abs(p.wash.last.ms - 416) <= 16);
});

test("fried-wash: a tap, a key or the wheel ends it at once, and so does a turned phone or a hidden tab; an address bar that slides away doesn't", (t) => {
  for (const kind of ["pointerdown", "keydown", "wheel", "resize", "visibilitychange"]) {
    const p = stage(t); p.go(); p.s.turn(3); if (kind === "resize") { p.s.window.innerHeight -= 60; p.s.window.fire("resize"); assert.equal(p.state.done, 0); p.s.window.innerWidth = 740; }
    if (kind === "visibilitychange") { p.s.document.visibilityState = "hidden"; p.s.document.fire(kind); } else p.s.window.fire(kind);
    assert.equal(p.state.done, 1, kind); assert.equal(p.left(), 0); p.s.turn(40); assert.equal(p.state.done, 1); p.s.close();
  }
});

test("fried-wash: no wave, and nothing done, for less motion, a hidden tab, a game that wants none, or one that is running", (t) => {
  const calm = stage(t, {}, { calm: true }); calm.wash.ready(); assert.equal(calm.go(), false); assert.equal(calm.s.body.children.length, 3); assert.equal(calm.cover.style.pointerEvents, ""); calm.s.close();
  const hid = stage(t); hid.s.document.visibilityState = "hidden"; assert.equal(hid.go(), false); hid.s.close();
  let still = true; const own = stage(t, { still: () => still }); assert.equal(own.go(), false); assert.equal(own.left(), 0); still = false; assert.equal(own.go(), true); assert.equal(own.go(), false, "one at a time"); assert.equal(own.wash.running, true); own.wash.end(); assert.equal(own.state.done, 1);
});

test("fried-wash: made ready beforehand it draws on the same canvas, and lets go of it where there is no wave after all", (t) => {
  const p = stage(t); p.wash.ready(p.cover); const canvas = p.s.made.filter((e) => e.tagName === "canvas" && e.width * e.height > 300 * 150); assert.equal(canvas.length, 1); assert.equal(p.s.body.children.length, 3, "nothing on the page"); assert.equal(p.left(), 0);
  p.go(); assert.equal(p.layer().children[0], canvas[0]); p.wash.end();
  p.wash.ready(); p.s.document.visibilityState = "hidden"; assert.equal(p.go(), false); for (const el of p.s.made) if (el.tagName === "canvas") assert.equal(el.width * el.height, 0);
});

test("fried-wash: on a slow device it skips at most two pictures at a time and keeps its pace; where no frame comes, it ends all the same", (t) => {
  const p = stage(t); p.go(); p.s.turn(1); p.s.turn(30, 90); assert.equal(p.state.done, 1); assert.ok(p.wash.last.pictures >= 5, `${p.wash.last.pictures}`); p.s.close();
  const none = stage(t, {}, { frames: false }); none.go(); none.s.turn(20, 100); assert.equal(none.state.done, 0); none.s.turn(5, 100); assert.equal(none.state.done, 1); assert.equal(none.left(), 0);
});

test("fried-wash: its length is a setting, and so is how smoothly it goes", (t) => {
  const long = stage(t, { ms: 800, hold: 50 }); long.go(); long.s.turn(49); assert.equal(long.state.done, 0); long.s.turn(4); assert.equal(long.state.done, 1); assert.equal(long.wash.last.of, 16); long.s.close();
  const easy = stage(t, { smooth: createSmooth({ value: 1 }) }); easy.go(); easy.s.turn(40); assert.equal(easy.state.done, 1); assert.ok(easy.wash.last.pictures > 20, "a picture for every frame"); assert.ok(easy.wash.last.ms < 440, "in the same time"); easy.s.close();
  const not = stage(t, { smooth: createSmooth() }); not.go(); not.s.turn(40); assert.equal(not.wash.last.pictures, 13);
});

test("fried-wash: between two steps its edges lie between theirs", () => {
  const w = createWave(60, 40, { smooth: createSmooth({ value: 1 }) }), { front: a } = { ...w.edges(2) }, { front: b } = { ...w.edges(2.5) }, { front: c } = { ...w.edges(3) }; assert.ok(a < b && b < c);
  const g = createGrid(60, 40); for (let i = 0; i < 4; i++) w.step(i); const one = sea(w.draw(g, 3)), two = sea(w.draw(g, 3.5)); assert.ok(two > one);
});

test("fried-wash: takes a loading screen off for fried-raise, and where it won't, that goes the plain way", (t) => {
  for (const calm of [false, true]) {
    const s = loadingStage({ calm, browser: true }), cover = s.body.appendChild(s.element()), r = raise(cover.appendChild(s.element()), { parts: { code: 1 } }), wash = createWash(); let done = 0;
    t.after(s.close); r.full("code"); r.over(() => { done++; cover.remove(); }, { by: wash.over, ms: 320 }); assert.equal(done, calm ? 1 : 0); s.turn(30); assert.equal(done, 1); assert.equal(s.waiting + s.window.on.length + s.document.on.length, 0); s.close();
  }
});

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), tsc = path.join(root, "node_modules/.bin/tsc");
test("fried-wash, fried-raise: a game in TypeScript compiles against them", { skip: !existsSync(tsc) && "tsc not installed" }, () => {
  const r = spawnSync(tsc, ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", "--allowJs", "false", "--skipLibCheck", "false", "tests/types/loading.ts"], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
