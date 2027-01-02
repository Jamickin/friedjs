// fried-fluid: water stirred in Node, checked by what it does, not how it looks.
import test from "node:test";
import assert from "node:assert/strict";
import { createGrid } from "../addons/fried-grid.js";
import { BORDERS, FOLLOWS, INK_GLYPHS, createFluid } from "../addons/fried-fluid.js";

const RAMPS = [[0x101010, 0x202020, 0x303030], [0x001000, 0x002000, 0x003000], [0x000010, 0x000020, 0x000030]];
const run = (f, n, dt = 1 / 15) => { for (let i = 0; i < n; i++) f.step(dt); return f; };
const total = (f, k = -1) => { let s = 0; for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) s += f.ink(x, y, k); return s; };
/** Where the ink is, on average. */
const centre = (f) => {
  let s = 0, sx = 0, sy = 0;
  for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) { const a = f.ink(x, y); s += a; sx += a * x; sy += a * y; }
  return { x: sx / s, y: sy / s };
};
const finite = (f) => { for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) { const v = f.flow(x, y); if (!Number.isFinite(f.ink(x, y)) || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return false; } return true; };

test("still water stays still, and says so", () => {
  const f = createFluid(40, 30);
  assert.equal(f.calm, true);
  run(f, 10);
  assert.equal(f.top, 0);
  assert.equal(total(f), 0);
  assert.equal(f.ticks, 10);
});

test("a stir takes the ink along with it, and makes eddies turning opposite ways either side", () => {
  const f = createFluid(80, 40, { halfLife: Infinity });
  f.stir(20, 20, 36, 20, { dt: 0.2 });
  assert.equal(f.calm, false);
  const before = centre(f).x;
  run(f, 6);
  assert.ok(centre(f).x > before + 2, "the ink went the way it was pushed");
  // The water comes back round above and below the push.
  assert.ok(f.flow(36, 20).x > 1);
  assert.ok(f.flow(30, 8).x < 0 && f.flow(30, 32).x < 0);
});

test("moving water takes other water with it: a wave runs ahead, and what it passes goes the same way", () => {
  const f = createFluid(160, 60, { viscosity: 0 });
  f.stir(30, 30, 50, 30, { dt: 0.2, radius: 4 });
  // Far from the push nothing has happened yet...
  assert.equal(f.flow(110, 30).x, 0);
  let most = 0, high = 0, when = 0;
  for (let i = 0; i < 24; i++) {
    f.step(1 / 12);
    const v = f.flow(110, 30).x;
    if (v > most) { most = v; high = f.height(110, 30); when = (i + 1) / 12; }
  }
  // ...then the wave comes through: the water rises and moves the way of the push.
  assert.ok(most > 1.5, `${most}`);
  assert.ok(high > 0.02, `${high}`);
  // It ran at about the speed waves do (28 rows, or 56 characters, a second).
  assert.ok(when > 0.6 && when < 1.7, `${when}`);
  // Beside the push the water is dragged along too.
  const g = createFluid(80, 60);
  for (let i = 0; i < 6; i++) { g.stir(20, 30, 50, 30, { dt: 0.3, radius: 3 }); g.step(1 / 8); }
  assert.ok(g.flow(40, 25).x > 2 && g.flow(40, 35).x > 2);
});

test("waves bounce off walls, leave by open edges, and slower ones arrive later", () => {
  const after = (opts, seconds) => { const f = createFluid(80, 40, { viscosity: 0, waveLife: 60, stirLife: 60, ...opts }); f.splash(40, 20, { ink: -1, jets: 0 }); run(f, Math.round(seconds * 15)); let s = 0; for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x += 2) s += f.height(x, y) ** 2; return s; };
  assert.ok(after({ borders: "open" }, 4) < after({ borders: "walls" }, 4) * 0.2);
  const reaches = (waves) => { const f = createFluid(80, 40, { waves }); f.splash(40, 20, { ink: -1, jets: 0 }); for (let i = 1; i < 90; i++) { f.step(1 / 30); if (Math.abs(f.height(40, 4)) > 0.01) return i; } return 99; };
  assert.ok(reaches(12) > reaches(40) * 1.5);
});

test("half the ink is left after its half life, at any speed of step", () => {
  for (const dt of [1 / 10, 1 / 30]) {
    const f = createFluid(40, 40, { halfLife: 2 });
    f.stir(20, 20, 20, 20, { amount: 1, radius: 6 });
    const start = total(f);
    run(f, Math.round(2 / dt), dt);
    assert.ok(Math.abs(total(f) / start - 0.5) < 0.03, `${total(f) / start}`);
  }
  const keep = createFluid(40, 40, { halfLife: Infinity });
  keep.stir(20, 20, 20, 20, { radius: 6 });
  const start = total(keep);
  run(keep, 60);
  assert.ok(Math.abs(total(keep) / start - 1) < 0.01);
});

test("thick water stops sooner than thin", () => {
  const top = (viscosity) => { const f = createFluid(60, 40, { viscosity }); f.stir(15, 20, 45, 20, { dt: 0.1 }); return run(f, 15).top; };
  assert.ok(top(1) < top(0) * 0.5);
});

test("walls keep the ink in, open edges let it out, joined edges bring it round", () => {
  const push = (borders) => {
    const f = createFluid(60, 30, { borders, halfLife: Infinity, stirLife: 30 });
    for (let i = 0; i < 25; i++) { f.stir(46, 15, 58, 15, { dt: 0.1, ink: i < 6 ? 0 : -1 }); f.step(1 / 15); }
    return f;
  };
  const inWalls = push("walls"), open = push("open"), wrap = push("wrap");
  assert.ok(total(open) < total(inWalls) * 0.7, `${total(open)} against ${total(inWalls)}`);
  let far = 0;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 20; x++) far += wrap.ink(x, y) - 0;
  assert.ok(far > 5, "some came in on the other side");
  for (const f of [inWalls, open, wrap]) assert.ok(finite(f));
});

test("water goes round a rock, never through it, and a rock that moves shoves it", () => {
  const f = createFluid(80, 40, { halfLife: Infinity, rocks: [{ x: 40, y: 20, r: 6 }] });
  assert.equal(f.rockAt(40, 20), 0);
  assert.equal(f.rockAt(60, 20), -1);
  assert.equal(f.rockAt(53, 20), -1);
  assert.equal(f.rockAt(53, 20, 2), 0);
  for (let i = 0; i < 60; i++) { f.stir(12, 20, 26, 20, { dt: 0.15 }); f.step(1 / 15); }
  assert.equal(f.ink(40, 20), 0);
  assert.ok(Math.abs(f.flow(40, 20).x) < 1e-6);
  let round = 0;
  for (let y = 0; y < 40; y++) if (Math.abs(y - 20) > 6) for (let x = 28; x < 80; x++) round += f.ink(x, y);
  assert.ok(round > 5, `it went round: ${round}`);

  const g = createFluid(80, 40, { rocks: [{ x: 30, y: 20, r: 5 }] });
  g.moveRock(0, 38, 20, 1 / 15);
  g.step(1 / 15);
  assert.ok(g.flow(52, 20).x > 1, "pushed ahead of it");
  assert.equal(g.rocks[0].x, 38);
  run(g, 60);
  assert.ok(Math.abs(g.flow(38, 20).x) < 1e-6, "and it stands still again");
});

test("it never blows up, however hard it is pushed or late the step", () => {
  for (const borders of BORDERS) {
    const f = createFluid(50, 40, { borders, viscosity: borders === "open" ? 1 : 0, swirl: 1, speed: 8, rocks: [{ x: 25, y: 20, r: 5 }] });
    for (let i = 0; i < 80; i++) {
      f.stir((i * 37) % 50, (i * 23) % 40, (i * 53) % 50, (i * 41) % 40, { dt: 0.001, ink: i % 3 });
      f.step(i % 7 ? 1 / 15 : 2);
    }
    assert.ok(finite(f));
    assert.ok(f.top <= f.settings.maxSpeed * 3);
  }
});

test("a splash spreads its ink out from where it fell", () => {
  const f = createFluid(80, 40, { halfLife: Infinity });
  f.splash(40, 20, { ink: 2, power: 60 });
  const wide = () => { let n = 0; for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x++) if (f.ink(x, y, 2) > 0.05) n++; return n; };
  const before = wide();
  run(f, 10);
  assert.ok(wide() > before * 1.3);
  assert.equal(total(f, 0), 0);
});

test("the same pushes give the same water", () => {
  const go = () => { const f = createFluid(40, 30); f.stir(5, 5, 30, 20, { dt: 0.1 }); run(f, 20); const g = createGrid(40, 30); f.draw(g, { inks: RAMPS, glow: 0.5 }); return [...g.ch, ...g.fg].join(); };
  assert.equal(go(), go());
});

test("draw: plain ASCII, colours only from the ramps, denser glyphs where the ink is thicker, the paper left alone", () => {
  const f = createFluid(60, 30);
  f.stir(30, 15, 30, 15, { radius: 8 });
  f.step(1 / 60);
  const g = createGrid(60, 30);
  g.clear(".", 0x123456, 0x010203);
  const n = f.draw(g, { inks: RAMPS });
  assert.ok(n > 50);
  const known = new Set([...RAMPS.flat(), 0x123456]);
  for (let i = 0; i < g.n; i++) {
    assert.ok(g.ch[i] >= 32 && g.ch[i] < 127);
    assert.ok(known.has(g.fg[i]), g.fg[i].toString(16));
    assert.equal(g.bg[i], 0x010203);
  }
  const mid = String.fromCharCode(g.ch[g.index(30, 15)]);
  assert.ok(INK_GLYPHS[INK_GLYPHS.length - 1].includes(mid) || INK_GLYPHS[INK_GLYPHS.length - 2].includes(mid), mid);
  assert.equal(g.fg[g.index(30, 15)], RAMPS[0][2]);
  assert.equal(String.fromCharCode(g.ch[g.index(2, 2)]), ".");
});

test("draw: colour can follow speed or spin, one ramp for each way round", () => {
  const f = createFluid(80, 40);
  f.stir(20, 20, 50, 20, { dt: 0.1, radius: 5 });
  run(f, 3);
  const g = createGrid(80, 40), used = (follow) => { g.clear(); f.draw(g, { inks: RAMPS, follow }); return new Set(g.fg.filter((c) => c)); };
  const spin = used("spin");
  assert.ok(RAMPS[0].some((c) => spin.has(c)) && RAMPS[1].some((c) => spin.has(c)), "both ways");
  const speed = used("speed");
  assert.ok(!RAMPS[1].some((c) => speed.has(c)), "only the ink that was poured");
  assert.deepEqual([...FOLLOWS], ["ink", "speed", "spin"]);
});

test("draw: pixel shares a shade across a square of characters, that stay their own", () => {
  const f = createFluid(64, 32);
  f.stir(8, 8, 50, 24, { dt: 0.1, radius: 3 });
  run(f, 6);
  const g = createGrid(64, 32), drawn = f.draw(g, { inks: RAMPS, pixel: 2, glint: true });
  assert.ok(drawn > 50);
  let mixed = 0;
  for (let y = 0; y < 32; y += 2) for (let x = 0; x < 64; x += 4) {
    const cells = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) cells.push((y + j) * 64 + x + i);
    assert.equal(new Set(cells.map((c) => g.fg[c])).size, 1);
    if (g.fg[cells[0]] && new Set(cells.map((c) => g.ch[c])).size > 1) mixed++;
  }
  assert.ok(mixed > 3);
  assert.throws(() => f.draw(g, { inks: RAMPS, pixel: 1.5 }), /pixel/);
  // Sizes that don't divide the grid still cover it.
  assert.doesNotThrow(() => f.draw(createGrid(64, 32), { inks: RAMPS, pixel: 5 }));
});

test("draw: a sea fills the grid, lies still when nothing moves, and is dragged along by what does", () => {
  const f = createFluid(80, 40, { viscosity: 0 });
  const colors = [1, 2, 3, 4, 5, 6, 7], picture = (rolled = 0) => { const g = createGrid(80, 40); g.clear("X", 0xff0000, 0x000002); f.draw(g, { inks: RAMPS, sea: { colors, rolled } }); return g; };
  const still = picture();
  for (let i = 0; i < still.n; i++) { assert.ok(still.ch[i] >= 32 && still.ch[i] < 127 && still.ch[i] !== 88); assert.ok(still.fg[i] >= 1 && still.fg[i] <= 4); }
  assert.deepEqual([...picture().ch], [...still.ch]);
  assert.notDeepEqual([...picture(1).ch], [...still.ch]);
  assert.deepEqual([...picture(16).ch], [...still.ch]);
  f.stir(20, 20, 50, 20, { dt: 0.2, ink: -1 });
  run(f, 5);
  const moved = picture(), changed = (y0, y1) => { let n = 0; for (let i = y0 * 80; i < y1 * 80; i++) if (moved.ch[i] !== still.ch[i]) n++; return n; };
  assert.ok(changed(14, 26) > 200, `${changed(14, 26)}`);
  assert.ok([...moved.fg].some((c) => c > 4), "its waves are lighter than the swell");
  // Left alone, the sea closes over again.
  run(f, 15 * 60);
  assert.equal(f.calm, true);
  assert.deepEqual([...picture().ch], [...still.ch]);
  assert.throws(() => f.draw(createGrid(80, 40), { inks: RAMPS, sea: { colors: [1] } }), /4 or more/);
});

test("draw: glow lights characters near bright ink, in steps, and never fills a cell in", () => {
  const f = createFluid(60, 30);
  f.stir(30, 15, 30, 15, { radius: 4 });
  f.step(1 / 60);
  const lit = (glow) => { const g = createGrid(60, 30); g.clear(".", 0x000000, 0x020202); f.draw(g, { inks: RAMPS, glow }); let n = 0; for (let i = 0; i < g.n; i++) { if (g.fg[i]) n++; assert.equal(g.bg[i], 0x020202); } return n; };
  assert.ok(lit(1) > lit(0.4) && lit(0.4) > lit(0));
});

test("draw: plain moving water shows only when it is given a colour", () => {
  const f = createFluid(60, 30);
  f.stir(10, 15, 50, 15, { dt: 0.1, ink: -1 });
  f.step(1 / 60);
  const g = createGrid(60, 30);
  assert.equal(f.draw(g, { inks: RAMPS }), 0);
  assert.ok(f.draw(g, { inks: RAMPS, stream: 0x334455 }) > 10);
});

test("resize and clear start the water again; the rocks keep their place", () => {
  const f = createFluid(40, 20, { rocks: [{ x: 20, y: 10, r: 3 }] });
  f.stir(5, 5, 12, 5);
  f.clear();
  assert.equal(f.calm, true);
  f.stir(5, 5, 12, 5);
  f.resize(80, 30);
  assert.deepEqual([f.cols, f.rows, total(f)], [80, 30, 0]);
  assert.deepEqual(f.rocks.map(({ x, y, r }) => ({ x, y, r })), [{ x: 40, y: 15, r: 3 }]);
  assert.equal(f.rockAt(40, 15), 0);
  run(f.stir(5, 5, 60, 25), 5);
  assert.ok(finite(f));
  const odd = createFluid(41, 21);
  odd.stir(1, 1, 40, 20);
  assert.ok(finite(run(odd, 5)));
});

test("an ink that has faded away costs nothing, and the water can rest", () => {
  const f = createFluid(40, 30, { halfLife: 0.3, stirLife: 0.3 });
  f.stir(10, 10, 30, 20, { dt: 0.2 });
  run(f, 90);
  assert.equal(total(f), 0);
  run(f, 15 * 20);
  assert.equal(f.calm, true);
  // However lively its eddies, it settles once nothing pushes it.
  const lively = createFluid(60, 40, { halfLife: 1, stirLife: 3, swirl: 1, viscosity: 0 });
  lively.stir(10, 10, 50, 30, { dt: 0.1 }).splash(20, 30);
  run(lively, 15 * 50);
  assert.equal(lively.calm, true, `still ${lively.top}`);
});

test("mistakes say what is wrong", () => {
  assert.throws(() => createFluid(2, 40), /above 3/);
  assert.throws(() => createFluid(40, 40, { inks: 0 }), /1 to 8/);
  assert.throws(() => createFluid(40, 40, { borders: "round" }), /walls, open, wrap/);
  const f = createFluid(40, 40);
  assert.throws(() => f.set({ viscosity: "thick" }), /viscosity is a number/);
  assert.throws(() => f.stir(0, 0, 1, 1, { ink: 3 }), /0 to 2/);
  assert.throws(() => f.stir(0, 0, NaN, 1), /needs numbers/);
  assert.throws(() => f.setRocks([{ x: 1, y: 1 }]), /rock 0/);
  assert.throws(() => f.moveRock(0, 1, 1), /no rock 0/);
  assert.throws(() => f.draw(createGrid(40, 40), { inks: [[1]] }), /each of its 3 inks/);
  assert.throws(() => f.draw(createGrid(39, 40), { inks: RAMPS }), /39 x 40/);
  assert.throws(() => f.draw(createGrid(40, 40), { inks: RAMPS, follow: "mood" }), /ink, speed, spin/);
});

test("a current runs by itself, keeps to the walls, wanders, and parts round a rock", () => {
  for (const borders of BORDERS) {
    const f = createFluid(98, 88, { current: 5, foam: 0.6, borders, rocks: [{ x: 48, y: 40, r: 6 }] });
    run(f, 160, 1 / 8);
    assert.equal(f.calm, false);
    assert.equal(f.idle, true);
    assert.ok(finite(f));
    assert.ok(f.top > 3 && f.top < 20, `${borders} ${f.top}`);
    assert.equal(Math.hypot(f.flow(48, 40).x, f.flow(48, 40).y) < 1e-6, true, "none through the rock");
    const before = f.flow(20, 60);
    run(f, 240, 1 / 8);
    const after = f.flow(20, 60);
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y) > 0.1, `${borders}: never quite the same`);
  }
  // Down the middle between walls: faster past the rock's sides than in its lee, and turned outwards ahead of it.
  const f = run(createFluid(98, 88, { current: 5, rocks: [{ x: 49, y: 44, r: 6 }] }), 24, 1 / 8);
  const beside = (f.flow(33, 44).y + f.flow(65, 44).y) / 2, lee = f.flow(49, 52).y;
  assert.ok(beside > lee + 1, `${beside} ${lee}`);
  assert.ok(f.flow(43, 36).x < 0 && f.flow(55, 36).x > 0, "it parts");
  f.set({ current: 0 });
  run(f, 15 * 60);
  assert.equal(f.calm, true, "switched off, it comes to rest");
});

test("a tap's ring is a wave: it bounces off a rock, bends round it, and shoves a float", () => {
  const ring = (rocks) => { const f = createFluid(120, 60, { viscosity: 0, rocks }); f.splash(30, 30, { ink: -1, jets: 0, wide: 6, deep: 1.3 }); return f; };
  const clear = ring([]), met = ring([{ x: 70, y: 30, r: 7 }]);
  let back = 0, behind = 0;
  for (let i = 0; i < 20; i++) { clear.step(1 / 12); met.step(1 / 12); back = Math.max(back, Math.abs(met.height(48, 30) - clear.height(48, 30))); behind = Math.max(behind, Math.abs(met.height(90, 30))); }
  assert.ok(back > 0.03, `it comes back: ${back}`);
  assert.ok(behind > 0.02, `and goes round: ${behind}`);
  const f = ring([{ x: 60, y: 30, r: 3, float: true }, { x: 60, y: 10, r: 3 }]);
  run(f, 24, 1 / 12);
  assert.ok(f.rocks[0].x > 62, `${f.rocks[0].x}`);
  assert.equal(f.rocks[1].x, 60);
});

test("rocks in the hand push others, stop at walls, slide on when let go, and never overlap", () => {
  const f = createFluid(100, 60, { rocks: [{ x: 20, y: 30, r: 5 }, { x: 60, y: 30, r: 5 }, { x: 45, y: 34, r: 3, float: true }] });
  f.holdRock(0);
  for (let i = 1; i <= 14; i++) { f.moveRock(0, 20 + i * 6, 30, 1 / 8); f.step(1 / 8); }
  const gap = () => { let least = 99; const r = f.rocks; for (let a = 0; a < r.length; a++) for (let b = a + 1; b < r.length; b++) least = Math.min(least, Math.hypot((r[a].x - r[b].x) / 2, r[a].y - r[b].y) - r[a].r - r[b].r); return least; };
  assert.ok(gap() > -0.6, `${gap()}`);
  assert.ok(f.rocks[1].x !== 60);
  for (const r of f.rocks) assert.ok(r.x >= r.r * 2 - 0.01 && r.x <= 100 - r.r * 2 + 0.01);
  f.letGo(0);
  const g = createFluid(100, 60, { rocks: [{ x: 20, y: 30, r: 5 }] });
  g.holdRock(0); g.moveRock(0, 26, 30, 1 / 8); g.step(1 / 8); g.moveRock(0, 32, 30, 1 / 8); g.step(1 / 8); g.letGo(0);
  run(g, 5, 1 / 8);
  const slid = g.rocks[0].x;
  assert.ok(slid > 34, `${slid}`);
  run(g, 40, 1 / 8);
  const rest = g.rocks[0].x;
  run(g, 10, 1 / 8);
  assert.equal(g.rocks[0].x, rest, "and stops");
  // Held still a while, it doesn't fly off when it's let go.
  g.holdRock(0); g.moveRock(0, 60, 30, 1 / 8); run(g, 3, 1 / 8); g.letGo(0); run(g, 3, 1 / 8);
  assert.equal(g.rocks[0].x, 60);
});

test("a rock dropped in or sunk sends out a ring", () => {
  const f = createFluid(80, 40);
  assert.equal(f.addRock({ x: 40, y: 20, r: 4 }), 0);
  assert.equal(f.rocks[0].float, false);
  run(f, 4, 1 / 12);
  assert.ok(f.height(40, 8) > 0.01 || f.height(20, 20) > 0.01);
  run(f, 600);
  f.removeRock(0);
  assert.equal(f.rocks.length, 0);
  run(f, 3, 1 / 12);
  assert.ok(f.top > 1);
  assert.equal(f.addRock({ x: 1, y: 1, r: 4 }, { splash: false }), 0);
  assert.ok(f.rocks[0].x >= 8, "whole inside the walls");
  for (const bad of [() => f.removeRock(4), () => f.holdRock(4), () => f.letGo(-1)]) assert.throws(bad, /no rock/);
  assert.throws(() => f.addRock({ x: 1 }), /radius/);
});

test("floats keep going for minutes: round joined edges, out of an open one and back in", () => {
  for (const borders of BORDERS) {
    const f = createFluid(80, 60, { borders, current: 9, foam: 1, rocks: [{ x: 40, y: 30, r: 3, float: true }, { x: 20, y: 20, r: 4, float: true }, { x: 60, y: 40, r: 5 }] });
    let far = 0;
    for (let i = 0; i < 1200; i++) { const was = f.rocks[0]; f.step(1 / 8); far += Math.min(10, Math.hypot(f.rocks[0].x - was.x, f.rocks[0].y - was.y)); }
    assert.ok(finite(f));
    assert.ok(far > 40, `${borders} ${far}`);
    assert.deepEqual([f.rocks[2].x, f.rocks[2].y], [60, 40], "a rock stays put");
    for (const r of f.rocks) assert.ok(r.x > -10 && r.x < 90 && r.y > -6 && r.y < 66, `${borders} ${r.x} ${r.y}`);
  }
});

test("draw: foam, flecks, rocks and floats are plain ASCII in the colours given", () => {
  const colors = [1, 2, 3, 4, 5, 6, 7], rock = [11, 12, 13], float = [21, 22, 23];
  const f = createFluid(98, 60, { current: 6, foam: 1, rocks: [{ x: 40, y: 30, r: 6 }, { x: 70, y: 30, r: 4, float: true }] });
  run(f, 60, 1 / 8);
  f.splash(20, 20, { ink: -1 });
  run(f, 2, 1 / 8);
  const g = createGrid(98, 60);
  g.clear(" ", 0, 0);
  f.draw(g, { inks: RAMPS, sea: { colors }, rock, float });
  const seen = new Set(g.fg), known = new Set([...colors, ...rock, ...float]);
  for (const c of seen) assert.ok(known.has(c), `${c}`);
  for (const c of [...rock, ...float, 7]) assert.ok(seen.has(c), `${c} shows`);
  for (const c of g.ch) assert.ok(c >= 32 && c < 127);
  assert.ok([...g.ch].some((c) => String.fromCharCode(c) === "%" || String.fromCharCode(c) === "o"));
});

const HILL = { gravityY: 4.2, bed: 0.02, stirLife: 4 };
const ROCKS = [{ x: 50, y: 26, r: 6 }, { x: 24, y: 55, r: 4.5 }, { x: 72, y: 64, r: 5 }];
/** Every square's velocity along (x, y), on average. */
const drift = (f, x = 0, y = 1) => { let sum = 0, n = 0; for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c += 2) { const v = f.flow(c, r); sum += v.x * x + v.y * y; n++; } return sum / n; };

test("gravity with open edges is a river: downhill whichever way that is, faster when steeper, and no faster for ever", () => {
  for (const borders of ["open", "wrap"]) for (const [x, y] of [[0, 1], [1, 0], [-0.6, 0.8], [0, -1]]) {
    const f = createFluid(98, 88, { borders, ...HILL, gravityX: 4.2 * x, gravityY: 4.2 * y, rocks: ROCKS });
    run(f, 160, 1 / 8);
    const soon = drift(f, x, y), across = drift(f, -y, x);
    assert.ok(soon > 5 && soon < 12, `${borders} ${x},${y}: ${soon}`);
    assert.ok(Math.abs(across) < soon * 0.3, `${borders} ${across} across`);
    run(f, 300, 1 / 8);
    assert.ok(Math.abs(drift(f, x, y) - soon) < soon * 0.25, "it stays that fast");
    assert.ok(finite(f));
    let mean = 0;
    for (let r = 0; r < 88; r++) for (let c = 0; c < 98; c += 2) mean += f.height(c, r) / (49 * 88);
    assert.ok(Math.abs(mean) < 0.05, `none runs dry or over: ${mean}`);
    assert.equal(f.calm, false);
  }
  const at = (g) => drift(run(createFluid(98, 88, { borders: "open", ...HILL, gravityY: g }), 200, 1 / 8));
  assert.ok(at(1) < at(2.5) && at(2.5) < at(5));
});

test("eddies turn behind a rock in a river by themselves, first one way and then the other", () => {
  const f = run(createFluid(98, 100, { borders: "open", ...HILL, swirl: 0.4, rocks: ROCKS }), 240, 1 / 8);
  let left = 0, right = 0, back = 0;
  for (let i = 0; i < 320; i++) {
    f.step(1 / 8);
    const v = f.flow(50, 42);
    left = Math.min(left, v.x); right = Math.max(right, v.x); back = Math.min(back, f.flow(50, 35).y);
  }
  assert.ok(left < -1 && right > 1, `it sways: ${left} ${right}`);
  assert.ok(back < 0, `and runs back uphill in the lee: ${back}`);
});

test("gravity between walls is a tank: it runs to the low side, sloshes back, and settles with none lost", () => {
  const f = createFluid(98, 88, { ...HILL, rocks: ROCKS });
  let fell = 0, rose = 0;
  for (let i = 0; i < 100; i++) { f.step(1 / 8); const v = drift(f); fell = Math.max(fell, v); rose = Math.min(rose, v); }
  assert.ok(fell > 1 && rose < -0.3, `${fell} ${rose}`);
  for (let i = 0; i < 2400 && !f.calm; i++) f.step(1 / 8);
  assert.equal(f.calm, true, `still ${f.top}`);
  assert.ok(f.height(49, 85) > 0.15 && f.height(49, 2) < -0.15);
  assert.ok(Math.abs(f.height(49, 85) + f.height(49, 2)) < 0.03);
  // However steep, none of it is lost; level again, it lies level.
  f.set({ gravityX: 60, gravityY: -30 });
  assert.equal(f.calm, false, "it feels a change before it has moved");
  run(f, 400, 1 / 8);
  assert.ok(finite(f));
  f.set({ gravityX: 0, gravityY: 0 });
  run(f, 900, 1 / 8);
  assert.equal(f.calm, true);
  for (const [x, y] of [[4, 4], [94, 4], [4, 84], [94, 84]]) assert.ok(Math.abs(f.height(x, y)) < 0.02, `${f.height(x, y)}`);
});

test("gravity that swings about for minutes, and hard, never blows up; floats go with it", () => {
  for (const borders of BORDERS) for (const waves of [16, 36]) {
    const f = createFluid(70, 100, { borders, waves, bed: 0.02, foam: 1, rocks: [...ROCKS.map((r) => ({ ...r, x: r.x * 0.7 })), { x: 10, y: 10, r: 3, float: true }] });
    const g = createGrid(70, 100);
    let gone = 0;
    for (let i = 0; i < 900; i++) {
      const hard = i % 200 < 12 ? 60 : 12, was = f.rocks[3];
      f.set({ gravityX: Math.sin(i / 23) * hard, gravityY: Math.cos(i / 31) * hard });
      f.step(i % 7 ? 1 / 8 : 0.3);
      gone += Math.min(8, Math.hypot(f.rocks[3].x - was.x, f.rocks[3].y - was.y));
      if (i % 50 === 0) { f.draw(g, { inks: RAMPS, sea: { colors: [1, 2, 3, 4, 5, 6, 7], rolled: i } }); for (const c of g.ch) assert.ok(c >= 32 && c < 127); }
    }
    assert.ok(finite(f), borders);
    assert.ok(gone > 100, `${borders} ${gone}`);
    f.set({ gravityX: 0, gravityY: 0 });
    for (let i = 0; i < 2400 && !f.calm; i++) f.step(1 / 8);
    assert.equal(f.calm, true, `${borders} settles: ${f.top}`);
  }
});

test("tipped water always comes to rest, with rocks and a wedged float in it, however long its steps", () => {
  for (const borders of BORDERS) for (const dt of [0.125, 0.15, 0.25, 0.3]) for (const viscosity of [0, 0.1]) {
    const f = createFluid(70, 87, { borders, viscosity, bed: 0.02, foam: 0.6, swirl: 0.4, waves: 28, rocks: [{ x: 50, y: 56, r: 3.4 }, { x: 14, y: 27, r: 4 }, { x: 60, y: 70, r: 5, float: true }] });
    run(f.set({ gravityX: 2, gravityY: 3 }), 50, 1 / 8);
    // A tank may be held at a slant; the others have to lie flat.
    f.set(borders === "walls" ? { gravityX: 2, gravityY: 3.2 } : { gravityX: 0, gravityY: 0 });
    let t = 0;
    while (t < 120 && !f.calm) { f.step(dt); t += dt; }
    assert.equal(f.calm, true, `${borders} ${dt} ${viscosity}: ${f.top}`);
  }
});

test("walls: water, waves and ink stop at them, thin, slanted or with a gap; with none, nothing changes", () => {
  const W = 60, H = 30, line = (x0, x1) => { const c = new Uint8Array(W * H); for (let y = 0; y < H; y++) c[y * W + Math.round(x0 + ((x1 - x0) * y) / (H - 1))] = 1; return c; };
  for (const [x0, x1] of [[30, 30], [31, 31], [18, 47], [48, 19], [24, 38]]) {
    const f = createFluid(W, H, { inks: 1, halfLife: Infinity }), cells = line(x0, x1);
    f.setWalls(cells);
    let beyond = 0, quick = 0;
    for (let i = 0; i < 120; i++) {
      if (i < 40) { f.stir(3, 15, 16, 14, { dt: 0.1 }); if (i % 10 === 0) f.splash(10, 8, { power: 60 }); }
      f.step(1 / 8);
      for (let y = 0; y < H; y++) for (let x = Math.round(x0 + ((x1 - x0) * y) / (H - 1)) + 1; x < W; x++) { beyond = Math.max(beyond, f.ink(x, y)); const v = f.flow(x, y); quick = Math.max(quick, Math.abs(v.x), Math.abs(v.y)); }
    }
    assert.equal(beyond, 0, `no ink past ${x0}-${x1}`);
    assert.ok(quick < 3, `hardly a stir past ${x0}-${x1} (${quick})`);
    assert.ok(finite(f));
  }
  // Through a gap it comes, and only there.
  const gap = line(30, 30), f = createFluid(W, H, { inks: 1, halfLife: Infinity });
  for (let y = 13; y < 18; y++) gap[y * W + 30] = 0;
  f.setWalls(gap);
  for (let i = 0; i < 60; i++) { if (i < 20) f.stir(14, 15, 27, 15, { dt: 0.1 }); f.step(1 / 8); }
  assert.ok(f.ink(36, 15) > 0.1);
  // Drawn by the page, not here.
  const grid = createGrid(W, H); grid.clear("w", 5);
  f.draw(grid, { inks: [[1, 2, 3]], sea: { colors: [1, 2, 3, 4, 6] } });
  assert.equal(String.fromCodePoint(grid.ch[5 * W + 30]) + grid.fg[5 * W + 30], "w5");
  // Taken away, the water is as it would have been without.
  const a = createFluid(W, H), b = createFluid(W, H);
  b.setWalls(gap).setWalls(null); a.setWalls(new Uint8Array(W * H));
  for (const q of [a, b]) { q.splash(20, 15); run(q, 20); }
  assert.equal(total(a), total(b));
  assert.throws(() => a.setWalls([1, 2]), /one number for each character/);
  a.setWalls(gap).resize(40, 20);
  a.splash(20, 10); run(a, 20);
  assert.ok(finite(a));
});

test("wipe takes ink away along a stroke, by the share asked, one ink or all, and moves nothing", () => {
  const W = 60, H = 30, make = (o) => { const f = createFluid(W, H, { inks: 2, ...o }); for (const y of [6, 14, 22]) { f.stir(4, y, 56, y, { dt: 1e6, ink: 0 }); f.stir(4, y + 3, 56, y + 3, { dt: 1e6, ink: 1 }); } return f; };
  const f = make(), was = make(), flow = f.flow(30, 14);
  f.wipe(20, 14.5, 40, 14.5, { radius: 1 });
  assert.equal(f.ink(30, 14), 0);
  assert.equal(f.ink(30, 6), was.ink(30, 6)); assert.equal(f.ink(10, 14), was.ink(10, 14)); assert.ok(was.ink(30, 14) > 0.5);
  assert.deepEqual(f.flow(30, 14), flow);
  const one = make().wipe(20, 15.5, 40, 15.5, { radius: 1, amount: 0.25, ink: 1 });
  assert.equal(one.ink(30, 15, 0), was.ink(30, 15, 0)); assert.ok(Math.abs(one.ink(30, 15, 1) - was.ink(30, 15, 1) * 0.75) < 1e-6 && was.ink(30, 15, 1) > 0.1);
  // A slanted stroke that crosses a wall takes nothing from the far side of where it is.
  const cells = new Uint8Array(W * H).fill(1, 15 * W, 16 * W), w = make().setWalls(cells), behind = w.ink(30, 17);
  w.wipe(30, 13, 30, 13, { radius: 5 });
  assert.equal(w.ink(30, 17), behind); assert.ok(behind > 0 && w.ink(30, 13) === 0);
  // Round the joined edges, off the grid, and all of it: then the water rests.
  const r = make({ borders: "wrap" }).wipe(0, 14.5, 0, 14.5, { radius: 2 });
  assert.equal(r.ink(58, 14), 0);
  const clean = make().wipe(-50, 15, 200, 15, { radius: 60 });
  assert.equal(total(clean), 0); clean.step(0.1); assert.equal(clean.ink(30, 14), 0);
  assert.throws(() => f.wipe(1, NaN), /wipe needs numbers/); assert.throws(() => f.wipe(1, 1, 2, 2, { ink: 7 }), /which ink to take/);
});

/** Round and round `n` steps of 1/8 s, `turns` a second, R rows out, as a finger does it. */
const swirl = (f, x, y, R, n, turns = 1.3, each = () => {}) => {
  const at = (a) => [x + Math.cos(a) * R * 2, y + Math.sin(a) * R];
  for (let i = 0, a = 0; i < n; i++) {
    for (let q = 0; q < 8; q++) { const b = a + (turns * 2 * Math.PI) / 64; f.stir(...at(a), ...at(b), { dt: 1 / 64, radius: 3, force: 0.7 }); a = b; }
    f.step(1 / 8);
    each(i);
  }
  return f;
};
/** How fast the water goes round a place, `r` rows from it: above 0 clockwise. */
const round = (f, x, y, r) => { let s = 0; for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI, v = f.flow(x + Math.cos(a) * r * 2, y + Math.sin(a) * r); s += v.y * Math.cos(a) - v.x * Math.sin(a); } return s / 24; };

test("swirled water goes on turning as one whirl, the way it was swirled, and dies down by itself", () => {
  for (const turns of [1.3, -1.3]) {
    const f = swirl(createFluid(98, 60, { whirlLife: 3, foam: 0.6 }), 49, 30, 5, 16, turns), plain = swirl(createFluid(98, 60, { foam: 0.6 }), 49, 30, 5, 16, turns);
    run(f, 24, 1 / 8); run(plain, 24, 1 / 8);
    assert.equal(f.whirls.length, 1);
    assert.equal(plain.whirls.length, 0);
    const [w] = f.whirls, way = Math.sign(turns);
    assert.ok(Math.abs(w.x - 49) < 16 && Math.abs(w.y - 30) < 8, `it stays where it was made (${w.x}, ${w.y})`);
    assert.equal(Math.sign(w.spin), way);
    assert.ok(round(f, w.x, w.y, w.r) * way > 2 && round(f, w.x, w.y, w.r) * way > 2 * Math.abs(round(plain, 49, 30, 5)), "three seconds on it turns well, and far better than it did");
    assert.ok(f.height(w.x, w.y) < f.height(w.x + w.r * 5, w.y) - 0.01, "its middle lies lower");
    assert.equal(f.idle, false);
    const then = Math.abs(w.spin);
    run(f, 24, 1 / 8);
    assert.ok(Math.abs(f.whirls[0].spin) < then * 0.75 && Math.abs(f.whirls[0].spin) > then * 0.25, "about half is gone in whirlLife");
    let n = 0;
    while (!f.calm && n++ < 1600) f.step(1 / 8);
    assert.ok(f.calm && f.whirls.length === 0, "and then it lies still");
  }
});

test("a whirl goes with the current, and a stroke that doesn't go round leaves none, nor anything else", () => {
  const river = swirl(createFluid(98, 120, { whirlLife: 4, borders: "open", gravityY: 4, bed: 0.02 }), 49, 30, 5, 16), from = river.whirls[0].y;
  run(river, 24, 1 / 8);
  assert.ok(river.whirls[0].y > from + 6, "it drifts downstream");
  const pair = [0, 4].map((whirlLife) => createFluid(98, 60, { whirlLife, current: 4 }));
  for (const f of pair) {
    for (let i = 0; i < 8; i++) { f.stir(20 + i * 7, 20 + i, 27 + i * 7, 21 + i, { dt: 1 / 8 }); f.step(1 / 8); }
    for (let i = 0; i < 8; i++) { f.stir(i % 2 ? 60 : 20, 44, i % 2 ? 20 : 60, 44, { dt: 1 / 8 }); f.step(1 / 8); }
    run(f, 16, 1 / 8);
  }
  assert.equal(pair[1].whirls.length, 0);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 98; x += 2) assert.deepEqual(pair[0].flow(x, y), pair[1].flow(x, y));
});

test("a whirl draws in a float and takes it round, where without one it drifts off", () => {
  const [near, turned] = [0, 4].map((whirlLife) => {
    const f = swirl(createFluid(98, 88, { whirlLife }), 49, 44, 5, 16), w = f.whirls[0] ?? { x: 49, y: 44 };
    f.addRock({ x: w.x + 20, y: w.y, r: 2, float: true }, { splash: false });
    let turns = 0, was = 0;
    for (let i = 0; i < 40; i++) {
      f.step(1 / 8);
      const e = f.whirls[0] ?? w, [r] = f.rocks, a = Math.atan2(r.y - e.y, (r.x - e.x) / 2), d = a - was;
      turns += d - 2 * Math.PI * Math.round(d / 2 / Math.PI); was = a;
    }
    const e = f.whirls[0] ?? w, [r] = f.rocks;
    return [Math.hypot((r.x - e.x) / 2, r.y - e.y), turns / 2 / Math.PI];
  }).reduce((a, b) => [[a[0], b[0]], [a[1], b[1]]]);
  assert.ok(near[1] < 9 && near[0] > near[1] + 3, `how far off after 5 s: ${near}`);
  assert.ok(turned[1] > 1, `once round and more: ${turned}`);
});

test("draw: a whirl shows through the ink that was stirred into it, as arms with open water between", () => {
  const shown = (whirlLife) => {
    const f = swirl(createFluid(98, 60, { whirlLife }), 49, 30, 5, 16), g = createGrid(98, 60);
    run(f, 8, 1 / 8);
    const ink = total(f);
    f.draw(g, { inks: RAMPS });
    let n = 0, held = 0;
    for (let y = 0; y < 60; y++) for (let x = 0; x < 98; x++) { if (f.ink(x, y) >= 0.05) { held++; if (g.ch[y * 98 + x] !== 32) n++; } }
    assert.equal(total(f), ink, "drawing takes none of it");
    return n / held;
  };
  assert.equal(shown(0), 1);
  assert.ok(shown(4) > 0.25 && shown(4) < 0.85, `${shown(4)} of it shows`);
});

test("whirls: set to none they stop, clear and resize forget them, and below 0 is none", () => {
  const f = swirl(createFluid(98, 60, { whirlLife: 4 }), 49, 30, 5, 16);
  assert.equal(f.set({ whirlLife: 0 }).step(1 / 8).whirls.length, 0);
  f.set({ whirlLife: 4 }); swirl(f, 49, 30, 5, 16);
  assert.ok(f.whirls.length > 0);
  assert.equal(f.clear().whirls.length, 0);
  assert.equal(f.calm, true);
  swirl(f, 49, 30, 5, 16).resize(60, 40);
  assert.equal(f.whirls.length, 0);
  assert.ok(finite(run(f, 20)));
  assert.equal(f.set({ whirlLife: -1 }).settings.whirlLife, 0);
});

test("splash over a while: it starts at its mouth, runs out from there, and brings as much water as all at once", () => {
  const far = (f) => { let d = 0; for (let y = 0; y < 60; y++) for (let x = 0; x < 120; x += 2) if (Math.abs(f.height(x, y)) > 0.02) d = Math.max(d, Math.hypot((x + 1 - 60) / 2, y + 0.5 - 30)); return d; };
  const all = (f) => { let s = 0; for (let y = 0; y < 60; y++) for (let x = 0; x < 120; x += 2) s += f.height(x, y); return s; };
  const at = { ink: 1, radius: 3, wide: 6, deep: 1.2 }, once = createFluid(120, 60).splash(60, 30, at), slow = createFluid(120, 60, { waveLife: Infinity }).splash(60, 30, { ...at, over: 0.5 });
  assert.equal(total(slow), 0, "nothing is there before it runs");
  assert.equal(slow.calm, false);
  const heap = all(once);
  once.step(1 / 8); slow.step(1 / 8);
  assert.ok(far(slow) < 7 && far(slow) < far(once) - 1, `the first picture shows it small (${far(slow)}, all at once ${far(once)})`);
  const reach = [far(slow)];
  for (let i = 0; i < 4; i++) { slow.step(1 / 8); reach.push(far(slow)); }
  assert.ok(reach.every((d, i) => !i || d > reach[i - 1] + 1), `each picture further (${reach})`);
  assert.ok(Math.abs(all(slow) - heap) < heap * 0.25, `as much water (${all(slow)}, ${heap})`);
  assert.ok(slow.ink(60, 30, 1) > 0.5 && slow.ink(60, 30, 0) === 0);
});

test("swirls and slow splashes never blow up: any size, edges, rocks, gravity, long steps", () => {
  let s = 5;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const borders of BORDERS) for (const [c, r] of [[35, 40], [98, 60], [8, 8]]) {
    const f = createFluid(c, r, { whirlLife: 20, foam: 1, borders, rocks: [{ x: c * 0.7, y: r / 2, r: 3 }, { x: c * 0.3, y: r / 3, r: 2, float: true }] }), g = createGrid(c, r);
    if (r > 8) f.set({ gravityX: 3, gravityY: 2, bed: 0.02 });
    for (let k = 0; k < 6; k++) {
      swirl(f, rand() * c, rand() * r, 1 + rand() * r * 0.4, 12, rand() < 0.5 ? 2 : -0.8);
      f.splash(rand() * c, rand() * r, { radius: 1 + rand() * 5, over: rand(), mouth: rand() * 6, deep: 1.6, wide: 12 });
      f.step(0.4);
      f.draw(g, { inks: RAMPS, sea: { colors: [1, 2, 3, 4, 5, 6] }, pixel: 2 });
    }
    assert.ok(finite(f) && f.whirls.every((w) => Number.isFinite(w.x + w.y + w.r + w.spin)));
    assert.ok(f.top < 200, `${borders} ${c}x${r}: ${f.top}`);
    for (const code of g.ch) assert.ok(code >= 32 && code <= 126);
  }
});
