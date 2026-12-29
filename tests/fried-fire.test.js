import test from "node:test";
import assert from "node:assert/strict";
import { createFire, createFlame, createSparks, createUpright, floatingSources, FIRE_GLYPHS, FIRE_GLYPHS_THIN, PARTICLE_KINDS, seeded, stepAngle, upFrom, uprightAngle } from "../addons/fried-fire.js";
import { createGrid } from "../addons/fried-grid.js";

const COLORS = [0x401008, 0x902010, 0xe05010, 0xffa020, 0xfff0a0];
const text = (g) => {
  const lines = [];
  for (let y = 0; y < g.rows; y++) lines.push(String.fromCodePoint(...g.ch.subarray(y * g.cols, (y + 1) * g.cols)));
  return lines.join("\n");
};
const draw = (fire, opts = {}) => {
  const g = createGrid(fire.cols, fire.rows);
  g.clear();
  fire.draw(g, { colors: COLORS, ...opts });
  return g;
};
const camp = (opts = {}) => createFire(60, 24, { sources: [{ x: 20, y: 21, width: 20 }], height: 14, ...opts });

test("fried-fire: a fire burns up from its fuel, hottest low and in the middle, nothing below the fuel", () => {
  const fire = camp();
  const top = fire.top(20, 39);
  assert.ok(top >= 0 && top < 21, "the flames stand above the fuel row");
  assert.ok(21 - top >= 6, `a height-14 fire reaches at least 6 rows (reached ${21 - top})`);
  for (let x = 0; x < 60; x++) for (const y of [22, 23]) assert.equal(fire.heat(x, y), 0, "nothing burns under the fuel");
  // Averaged over time, heat falls off with height and toward the sides.
  const sum = (x0, x1, y) => { let s = 0; for (let i = 0; i < 60; i++) { fire.tick(); for (let x = x0; x <= x1; x++) s += fire.heat(x, y); } return s; };
  assert.ok(sum(26, 33, 18) > sum(26, 33, 12), "hotter low than high");
  assert.ok(sum(26, 33, 16) > sum(5, 12, 16), "hotter in the middle than off to the side");
});

test("fried-fire: taller with more height, and a bigger fire has more cells alight", () => {
  const low = camp({ height: 6, seed: 4 }), high = camp({ height: 18, seed: 4 });
  let a = 0, b = 0;
  for (let i = 0; i < 40; i++) { low.tick(); high.tick(); a += 21 - low.top(20, 39); b += 21 - high.top(20, 39); }
  assert.ok(b > a * 1.4, `height 18 burns well above height 6 (${b / 40} rows against ${a / 40})`);
  const wide = createFire(60, 24, { sources: [{ x: 5, y: 21, width: 50 }], height: 14 });
  assert.ok(draw(wide).ch.filter((c) => c !== 32).length > draw(camp()).ch.filter((c) => c !== 32).length);
});

test("fried-fire: it moves: each step changes the picture, but only where the fire is", () => {
  const fire = camp();
  const g1 = draw(fire);
  fire.tick();
  const g2 = draw(fire);
  let changed = 0, outside = 0;
  for (let i = 0; i < g1.ch.length; i++) {
    if (g1.ch[i] !== g2.ch[i] || g1.fg[i] !== g2.fg[i]) { changed++; if (i % 60 < 4 || i % 60 > 55) outside++; }
  }
  assert.ok(changed > 20, `a step moves many cells (${changed})`);
  assert.equal(outside, 0, "the far sides never light");
  // Two steps on, the flames' outline is not what it was: tongues rise, part and join.
  const tops = () => Array.from({ length: 20 }, (_, i) => { for (let y = 0; y < 24; y++) if (fire.heat(20 + i, y) >= 0.15) return y; return -1; }).join();
  const before = tops();
  fire.tick(2);
  assert.notEqual(tops(), before);
});

test("fried-fire: drawn in ASCII, sparse glyphs where thin and dense ones where hot, colours deep to bright", () => {
  const fire = camp();
  const g = draw(fire);
  const all = text(g);
  for (const c of g.ch) assert.ok(c < 128, "ASCII only");
  const dense = new Set(FIRE_GLYPHS[FIRE_GLYPHS.length - 1]), thin = new Set(FIRE_GLYPHS[0]);
  // The hottest cells (the fuel row's middle) draw dense; the coolest drawn cells thin.
  let hot = 0, cool = 0, hotDense = 0, coolThin = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 60; x++) {
    const h = fire.heat(x, y), ch = String.fromCodePoint(g.ch[y * 60 + x]);
    if (h > 0.95) { hot++; if (dense.has(ch)) hotDense++; }
    if (h >= 0.08 && h < 0.2) { cool++; if (thin.has(ch) || ch === "/" || ch === "\\") coolThin++; }
    if (h >= 0.08) assert.ok(COLORS.includes(g.fg[y * 60 + x]));
  }
  assert.ok(hot > 0 && hotDense / hot > 0.6, "the heart is dense");
  assert.ok(cool > 0 && coolThin / cool > 0.8, "the tips are thin");
  assert.ok(/[\/\\]/.test(all), "a tongue's steep side is drawn slanted");
  assert.ok(!/[\/\\]/.test(text(draw(fire, { edges: false }))), "edges: false draws none");
  assert.ok(g.fg.includes(COLORS[COLORS.length - 1]) && g.fg.includes(COLORS[0]), "both ends of the colours show");
});

test("fried-fire: layered, a dim fire behind and a hot heart in front, each drawn over the last", () => {
  const back = createFire(60, 24, { sources: [{ x: 16, y: 21, width: 28, power: 0.8 }], height: 18, seed: 2 });
  const heart = createFire(60, 24, { sources: [{ x: 26, y: 21, width: 8 }], height: 5, seed: 3 });
  const g = createGrid(60, 24);
  g.clear(" ", 7);
  const n1 = back.draw(g, { colors: [1, 2], glyphs: FIRE_GLYPHS_THIN, min: 0.1 });
  const n2 = heart.draw(g, { colors: [9], min: 0.4 });
  assert.ok(n1 > n2 && n2 > 0);
  assert.ok(g.fg.includes(9) && g.fg.includes(1), "both layers show");
  assert.equal(g.fg[0], 7, "a cell no fire reaches keeps what the grid had");
  for (let x = 0; x < 60; x++) if (heart.heat(x, 20) >= 0.4) assert.equal(g.fg[20 * 60 + x], 9, "the front layer wins where it burns");
});

test("fried-fire: the same seed, the same fire; update steps at the rate, and a long sleep wakes to a fire, not a fast-forward", () => {
  assert.equal(text(draw(camp({ seed: 11 }))), text(draw(camp({ seed: 11 }))));
  assert.notEqual(text(draw(camp({ seed: 11 }))), text(draw(camp({ seed: 12 }))));
  const fire = camp({ rate: 20 });
  const t0 = fire.ticks;
  assert.equal(fire.update(10), 0, "the first update only sets the clock");
  assert.equal(fire.update(10.04), 0);
  assert.equal(fire.update(10.05), 1);
  assert.equal(fire.update(10.25), 4);
  assert.equal(fire.update(500), 6, "at most 6 steps at once");
  assert.equal(fire.update(500.05), 1, "and the clock caught up");
  assert.equal(fire.ticks - t0, 12);
  assert.ok(createFire(10, 10, { warm: 0 }).ticks === 0 && camp().ticks === 48, "warm steps run at once");
});

test("fried-fire: resize, set, clear and mistakes", () => {
  const fire = camp();
  fire.resize(30, 12).setSources([{ x: 5, y: 10, width: 20 }]).tick(30);
  assert.equal(fire.cols, 30);
  assert.ok(fire.top() >= 0 && fire.top() < 10);
  fire.set({ wind: 1, height: 3 });
  fire.clear();
  assert.equal(fire.top(), -1);
  assert.equal(fire.heat(-1, 0), 0);
  assert.throws(() => createFire(0, 10), /whole cols/);
  assert.throws(() => camp().setSources([{ x: 1, y: 1 }]), /source 0 needs/);
  assert.throws(() => camp().draw(createGrid(60, 24), {}), /colors/);
  assert.throws(() => camp().draw(createGrid(60, 24), { colors: [1], glyphs: [[]] }), /bands/);
});

test("fried-fire: sparks rise, slow, flutter, fade and are gone; never more than max", () => {
  const sparks = createSparks({ max: 50, seed: 1 });
  assert.equal(sparks.emit(80, { x: 10, y: 20, w: 4, colors: [0xffffff, 0xff8000, 0x400000] }), 50, "no more than max");
  sparks.update(0);
  const start = sparks.sprites();
  sparks.update(0.1).update(0.2).update(0.3);
  const later = sparks.sprites();
  assert.ok(later.length > 0);
  const meanY = (l) => l.reduce((s, p) => s + p.y, 0) / l.length;
  assert.ok(meanY(later) < meanY(start) - 1, "they rise (y goes up the screen, toward 0)");
  assert.ok(later.every((p) => p.alpha <= 1 && p.alpha >= 0));
  assert.ok(Math.max(...later.map((p) => p.alpha)) < 1, "they fade as they age");
  for (let t = 0.4; t < 3; t += 0.1) sparks.update(t);
  assert.equal(sparks.count, 0, "and are gone");
  // Glyph and colour by age: young first.
  const one = createSparks({ seed: 2 });
  one.emit(1, { x: 0, y: 5, life: 1, glyphs: ["*", "."], colors: [1, 2] });
  one.update(0);
  assert.deepEqual([one.sprites()[0].ch, one.sprites()[0].color], ["*", 1]);
  one.update(0.1).update(0.2).update(0.3).update(0.4).update(0.5).update(0.6);
  assert.deepEqual([one.sprites()[0].ch, one.sprites()[0].color], [".", 2]);
});

test("fried-fire: embers and smoke rise slower than sparks; particles draw into cells; mistakes named", () => {
  const rise = (kind) => {
    const p = createSparks({ seed: 3 });
    p.emit(30, { kind, x: 10, y: 30, colors: [5] });
    p.update(0);
    for (let t = 0.1; t <= 0.81; t += 0.1) p.update(t);
    const l = p.sprites();
    return 30 - l.reduce((s, q) => s + q.y, 0) / l.length;
  };
  assert.ok(rise("spark") > rise("ember") && rise("ember") > 0 && rise("smoke") > 0);
  assert.ok(PARTICLE_KINDS.smoke.add === false && PARTICLE_KINDS.spark.add === true);
  const p = createSparks();
  p.emit(5, { x: 3, y: 3, colors: [0xffffff], spread: 0, vy: 0, rise: 0, flutter: 0 });
  p.update(0);
  const g = createGrid(8, 8);
  assert.equal(p.draw(g), 5);
  assert.equal(String.fromCodePoint(g.ch[3 * 8 + 3]), "*");
  for (const s of p.sprites()) assert.ok(s.ch.codePointAt(0) < 128);
  assert.throws(() => p.emit(1, { kind: "rain", colors: [1] }), /no particle kind "rain"/);
  assert.throws(() => p.emit(1, {}), /colors/);
  const r = seeded(5);
  assert.equal(r(), seeded(5)());
});

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const deg = (r) => Math.round((r * 180) / Math.PI) + 0;

test("fried-fire: up, from a phone's tilt: upright, on its side, upside down, and flat", () => {
  const upright = upFrom(90, 0);
  assert.ok(near(upright.x, 0) && near(upright.y, 1) && near(upright.z, 0));
  assert.equal(deg(uprightAngle(upright)), 0, "held upright, the fire burns to the screen's top");
  // Lying face up: up is out of the screen, so there's no up on it.
  assert.equal(uprightAngle(upFrom(0, 0)), null);
  assert.equal(uprightAngle(upFrom(5, 3)), null, "nearly flat counts as flat");
  // On its side, its right edge up: the fire turns a quarter, to the right.
  assert.equal(deg(uprightAngle({ x: 1, y: 0, z: 0 })), 90);
  assert.equal(deg(uprightAngle({ x: -1, y: 0, z: 0 })), -90);
  // Upside down: half a turn.
  assert.equal(Math.abs(deg(uprightAngle({ x: 0, y: -1, z: 0 }))), 180);
  // Tilted back but still upright enough: up stays the screen's top.
  assert.equal(deg(uprightAngle(upFrom(50, 0))), 0);
  // The screen turned with it (a landscape screen): the fire is upright on that screen.
  assert.equal(deg(uprightAngle({ x: 1, y: 0, z: 0 }, 90)), 0);
});

test("fried-fire: the angle moves in whole steps, and a shaky hand doesn't flick it", () => {
  const step = Math.PI / 12; // 15 degrees
  assert.equal(stepAngle(0.05, 0, step), 0, "a small wobble keeps it where it is");
  assert.equal(stepAngle((9 * Math.PI) / 180, 0, step), 0, "past half a step, but not past the hold, still holds");
  assert.equal(deg(stepAngle((40 * Math.PI) / 180, 0, step)), 45, "a real tilt lands on a whole step");
  // From -150 to 179 degrees is 31 degrees the short way, across the bottom: it lands on 180.
  assert.equal(Math.abs(deg(stepAngle((179 * Math.PI) / 180, (-150 * Math.PI) / 180, step))), 180, "never the long way round");
  assert.equal(stepAngle(Math.PI - 0.01, -Math.PI + 0.01, step), -Math.PI + 0.01, "a hair either side of upside down holds");
});

test("fried-fire: createUpright follows readings, smooths them, holds when flat, and starts at 0", () => {
  const target = { orientation: 0, addEventListener() {}, removeEventListener() {} };
  const up = createUpright({ target, smooth: 1 });
  assert.equal(up.angle(), 0, "no reading yet: upright on the screen");
  const seen = [];
  up.onChange((a) => seen.push(deg(a)));
  up.feed({ beta: 90, gamma: 0 });
  assert.equal(up.angle(), 0);
  // Rolled onto its side (beta 0, gamma -90 gives up along the device's +x).
  up.feed({ beta: 0, gamma: -90 });
  assert.equal(deg(up.angle()), 90);
  // Laid flat: it holds where it was.
  up.feed({ beta: 0, gamma: 0 });
  assert.equal(deg(up.angle()), 90);
  assert.deepEqual(seen, [90]);
  // A missing reading changes nothing; stop goes back to upright.
  up.feed({ beta: null, gamma: null });
  up.stop();
  assert.equal(up.angle(), 0);
  // Smoothing: one jolt moves only part of the way.
  const calm = createUpright({ target, smooth: 0.1 });
  calm.feed({ beta: 90, gamma: 0 });
  calm.feed({ beta: 0, gamma: -90 });
  assert.equal(deg(calm.angle()), 0, "one sideways reading barely moves a smoothed angle");
});

test("fried-fire: createUpright listens to every orientation event, falls back to motion, and says what it read", () => {
  const types = [];
  const target = { orientation: 0, addEventListener(t) { types.push(t); }, removeEventListener() {} };
  globalThis.DeviceOrientationEvent ??= class {};
  globalThis.DeviceMotionEvent ??= class {};
  const up = createUpright({ target, smooth: 1 });
  let woke = 0;
  up.watch(() => woke++);
  assert.deepEqual(up.status(), { listening: false, readings: 0, source: null, last: null, angle: 0 });
  assert.equal(up.start(), true);
  assert.deepEqual(types.sort(), ["devicemotion", "deviceorientation", "deviceorientationabsolute"]);
  // Gravity alone: the phone on its left side, up along its +x, as the accelerometer reads it.
  up.feedMotion({ accelerationIncludingGravity: { x: 9.8, y: 0, z: 0 } });
  assert.equal(deg(up.angle()), 90);
  assert.equal(up.status().source, "motion");
  assert.equal(up.status().readings, 1);
  // Nothing in it: nothing read.
  up.feedMotion({ accelerationIncludingGravity: { x: null, y: null, z: null } });
  assert.equal(up.status().readings, 1);
  // Once orientation readings come, motion is left alone.
  up.feed({ beta: 90, gamma: 0 });
  assert.equal(up.angle(), 0);
  assert.equal(up.status().source, "orientation");
  up.feedMotion({ accelerationIncludingGravity: { x: 9.8, y: 0, z: 0 } });
  assert.equal(up.angle(), 0, "motion ignored once orientation works");
  assert.ok(woke >= 3, "watchers hear each reading");
  up.stop();
  assert.equal(up.status().listening, false);
});

test("fried-fire: createUpright listens at once even where the browser asks first, and asks from a tap until a reading comes", async () => {
  const types = [];
  const target = { orientation: 0, addEventListener(t) { types.push(t); }, removeEventListener() {} };
  const saved = globalThis.DeviceOrientationEvent;
  let asked = 0;
  globalThis.DeviceOrientationEvent = class { static requestPermission() { asked++; return Promise.resolve("granted"); } };
  try {
    const up = createUpright({ target, smooth: 1 });
    assert.equal(up.needsPermission, true);
    assert.equal(up.start(), true, "listens without asking: allowed before, readings just come");
    assert.ok(types.includes("deviceorientation"));
    assert.ok(!types.includes("devicemotion"), "no motion fallback where the browser asks first");
    assert.equal(up.waiting(), true);
    assert.equal(await up.ask(), true);
    assert.equal(await up.ask(), true);
    assert.equal(asked, 2, "asks on each tap until a reading comes");
    up.feed({ beta: 90, gamma: 0 });
    assert.equal(up.waiting(), false);
    await up.ask();
    assert.equal(asked, 2, "no more asking once readings come");
    up.stop();
  } finally {
    globalThis.DeviceOrientationEvent = saved;
  }
});

test("fried-fire: a floating fire's fuel is a lens, widest on top, with no flat bottom row", () => {
  const src = floatingSources({ x: 20, y: 14, width: 20, depth: 3 });
  assert.equal(src.length, 4);
  assert.equal(src[0].y, 14);
  for (let i = 1; i < src.length; i++) {
    assert.equal(src[i].y, 14 + i);
    assert.ok(src[i].width < src[i - 1].width, "each row under it is narrower");
    assert.ok(src[i].power < src[i - 1].power, "and weaker");
    // Centred under the widest row.
    assert.ok(Math.abs(src[i].x + src[i].width / 2 - 30) <= 1);
  }
  const fire = createFire(60, 24, { sources: src, height: 10 });
  for (let i = 0; i < 20; i++) fire.tick();
  const top = fire.top(20, 39);
  assert.ok(top < 14, "it still burns up from its fuel");
  // Nothing under the lens: the rows below the last fuel row are cold.
  for (let x = 0; x < 60; x++) for (const y of [18, 19, 20]) assert.equal(fire.heat(x, y), 0);
});

test("fried-fire: the same seed is the same fire as it has always been, to the last cell", () => {
  const f = createFire(60, 30, { sources: [{ x: 20, y: 27, width: 20 }, { x: 5, y: 20, width: 6, power: 0.7 }], wind: 0.3, seed: 5 });
  f.tick(100);
  let sum = 0;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 60; x++) sum = (Math.imul(sum, 31) + Math.round(f.heat(x, y) * 1e5)) | 0;
  assert.equal(sum, 436096507, "(taken from 0.32.0, before the step was made faster)");
});

test("fried-fire: a size or a setting that is not a number does not put it out", () => {
  const f = camp(), hot = () => { f.tick(30); return f.top() >= 0 && f.heat(30, 21) > 0; };
  f.resize(0, 0); assert.deepEqual([f.cols, f.rows], [60, 24], "a page not laid out yet");
  f.resize(50.7, 24.9); assert.deepEqual([f.cols, f.rows], [50, 24]); assert.ok(hot());
  const before = f.heat(30, 21); f.resize(50, 24); assert.equal(f.heat(30, 21), before, "the same size again: it goes on burning");
  f.set({ rate: NaN, height: NaN, wind: NaN }); f.update(0); assert.ok(f.update(1) > 0); assert.ok(hot());
});

test("fried-fire: sparks drawn into cells fade into the ground they are given", () => {
  const s = createSparks(), g = createGrid(20, 20);
  s.emit(1, { x: 10, y: 10, colors: [0x802000], life: 1, vy: 0, spread: 0, rise: 0, flutter: 0 });
  s.update(0); for (let k = 1; k <= 9; k++) s.update(k / 10);
  s.draw(g, 0xf4efe0);
  const ink = g.fg[10 * 20 + 10];
  assert.ok((ink >> 16) > 0xb0 && (ink & 255) > 0x80, "nearly the paper: " + ink.toString(16));
});

test("fried-fire: wind leans the flames up to two columns a row, and a change climbs the flame", () => {
  const middle = (f, y0, y1) => {
    let sum = 0, w = 0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < f.cols; x++) { const h = f.heat(x, y); sum += x * h; w += h; }
    return w ? sum / w : NaN;
  };
  const make = (wind) => createFire(120, 30, { sources: [{ x: 50, y: 28, width: 20 }], height: 22, wind, seed: 4 }).tick(60);
  const straight = make(0), one = make(1), two = make(2), more = make(5);
  const top = (f) => middle(f, 8, 18);
  assert.ok(top(one) > top(straight) + 3, "wind 1 leans it");
  assert.ok(top(two) > top(one) + 3, "wind 2 leans it further");
  assert.ok(Math.abs(top(more) - top(two)) < 1e-9, "no further than 2");
  assert.ok(top(make(-2)) < top(straight) - 6, "and the other way");
  // Turned from straight to a lean, the base gets there first and the tips after.
  const f = make(0);
  f.set({ wind: 2 }).tick(3);
  const share = (y0, y1) => (middle(f, y0, y1) - middle(straight, y0, y1)) / (middle(two, y0, y1) - middle(straight, y0, y1));
  assert.ok(share(22, 28) > share(8, 14) + 0.2, "the base leans before the tips");
});

// ---- createFlame: any way up
const rows = (f, up, min = 0.15) => {
  // How far it's hot along up and against it, in rows from its core, and its heat's middle.
  let far = 0, under = 0, w = 0, mx = 0, my = 0;
  for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) {
    const h = f.heat(x, y), dx = (x + 0.5 - f.cols / 2) / 2, dy = y + 0.5 - f.rows / 2;
    w += h; mx += h * dx; my += h * dy;
    if (h < min) continue;
    const along = dx * Math.sin(up) - dy * Math.cos(up);
    far = Math.max(far, along); under = Math.max(under, -along);
  }
  return { far, under, x: mx / w, y: my / w };
};
const flame = (opts = {}) => createFlame(80, 40, { radius: 4, height: 15, ...opts });

test("fried-fire: a flame burns along up at any angle, and hardly under its core", () => {
  for (let deg = -170; deg <= 180; deg += 10) {
    const up = (deg * Math.PI) / 180, f = flame({ up });
    f.tick(40);
    const { far, under } = rows(f, up);
    assert.ok(far > under * 1.5, `${deg}: ${far} along, ${under} under`);
    assert.ok(far < 19, `${deg}: reaches ${far}`);
  }
});

test("fried-fire: a flame turned while it burns bends round a little each step, and settles", () => {
  const f = flame();
  f.tick(20);
  let last = rows(f, 0);
  for (let up = 0.1; up < 1.5; up += 0.1) {
    f.set({ up });
    f.tick(1);
    const at = rows(f, up);
    assert.ok(Math.hypot(at.x - last.x, at.y - last.y) < 2.5, `jumped at ${up}`);
    last = at;
  }
  f.tick(60);
  const still = flame({ up: f.up });
  still.tick(80);
  const a = rows(f, f.up), b = rows(still, f.up);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 2);
});

test("fried-fire: a flame is ASCII, keeps inside a shape it is given, and is the same for the same seed", () => {
  const g = createGrid(80, 40), h = createGrid(80, 40);
  g.clear(); h.clear();
  const inside = (x, y) => Math.hypot((x - 40) / 2, y - 20) < 10;
  const a = flame({ up: 0.7, seed: 4 }), b = flame({ up: 0.7, seed: 4 });
  a.tick(30); b.tick(30);
  a.draw(g, { colors: COLORS, inside }); b.draw(h, { colors: COLORS, inside });
  assert.equal(text(g), text(h));
  assert.match(text(g), /^[\x20-\x7e\n]*$/);
  assert.match(text(g), /[^\s]/);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x++) if (!inside(x, y)) assert.equal(g.ch[y * 80 + x], 32);
});

test("fried-fire: a flame's setting that is not a number does not put it out, and a bad size says so", () => {
  const f = flame();
  f.set({ up: NaN, height: undefined, x: "left" });
  f.tick(30);
  assert.ok(f.heat(40, 20) > 0.5);
  assert.throws(() => createFlame(0, 10), /createFlame|flame/);
});

test("fried-fire: sparks rise the way up they are given", () => {
  for (const [up, right] of [[0, 0], [Math.PI / 2, 1], [-Math.PI / 2, -1]]) {
    const s = createSparks({ seed: 3 });
    s.set({ up });
    s.update(0);
    s.emit(30, { kind: "spark", x: 40, y: 20, colors: COLORS });
    s.update(0.1); s.update(0.2); s.update(0.3);
    const p = s.sprites();
    const x = p.reduce((n, q) => n + q.x, 0) / p.length - 40, y = p.reduce((n, q) => n + q.y, 0) / p.length - 20;
    if (right) assert.ok(x * right > Math.abs(y), `${up}: ${x}, ${y}`);
    else assert.ok(y < 0 && Math.abs(x) < 3, `${x}, ${y}`);
  }
});

test("a bed: any cell can burn, what burns below shows through it, and it is read at every step", () => {
  const cols = 40, rows = 20, bed = new Float32Array(cols * rows), fire = createFire(cols, rows, { height: 4, warm: 0 });
  assert.throws(() => fire.setBed([1]), /one number for each cell/);
  fire.setBed(bed);
  fire.tick(20);
  assert.equal(fire.top(0, cols - 1, 0.01), -1, "nothing to burn");
  for (let x = 8; x < 20; x++) for (let y = 12; y < 17; y++) bed[y * cols + x] = 1;
  fire.tick(30);
  assert.ok(fire.heat(14, 16) > 0.4 && fire.heat(14, 13) > 0.4, "all of it burns, not its lowest row alone");
  const top = fire.top(8, 19);
  assert.ok(top < 12 && top > 0, `and rises off it (${top})`);
  assert.equal(fire.heat(35, 14), 0);
  bed.fill(0);
  fire.tick(60);
  assert.equal(fire.top(0, cols - 1, 0.01), -1, "taken away, it goes out");
  fire.setBed(null); fire.setSources([{ x: 10, y: 18, width: 8 }]);
  fire.tick(20);
  assert.ok(fire.heat(14, 18) > 0.3, "rows of fuel still work");
});

test("fried-fire: with gravity a spark falls; a setting there isn't is said, once", (t) => {
  const said = t.mock.method(console, "warn", () => {}), after = (o) => { const s = createSparks(); s.emit(1, { y: 10, vy: 0, spread: 0, flutter: 0, life: 9, colors: [1], ...o }); for (let k = 0; k <= 30; k++) s.update(k / 60); return s.sprites()[0].y - 10; };
  assert.ok(after({ gravity: 40 }) > 2, "down"); assert.ok(after({}) < -0.5, "up, as ever"); assert.equal(after({ gravity: 40 }), after({ rise: -40 })); assert.equal(after({ rise: 10, gravity: 10 }), 0); assert.equal(said.mock.callCount(), 0);
  after({ gravty: 40 }); after({ gravty: 40 }); assert.equal(said.mock.callCount(), 1); assert.match(String(said.mock.calls[0].arguments[0]), /"gravty".*gravity/s);
});

test("fried-fire: sparks of a world fill a list of the game's, less the camera's place, the same objects each time", () => {
  const make = () => { const s = createSparks(); s.emit(12, { x: 100, w: 40, y: 20, h: 6, life: 9, colors: [0xffffff, 0xff0000] }); return s.update(0).update(0.1); }, a = make(), plain = make().sprites(), out = [{ old: true }];
  assert.equal(a.sprites(out, { x: 95, y: 12 }), out); assert.deepEqual(out, plain.map((p) => ({ ...p, x: p.x - 95, y: p.y - 12 })));
  const [first] = out; out.push({ word: true }); a.update(0.2); a.sprites(out, { x: 96 }); assert.equal(out.length, 12, "what was pushed after them is gone"); assert.equal(out[0], first, "no new objects");
  const near = a.sprites([], { x: 100, y: 0, w: 10, h: 40 }).length; assert.ok(near > 0 && near < 12, `${near} of 12 near the picture`);
  assert.notEqual(a.sprites()[0], a.sprites()[0], "asked for without a list they are yours to keep");
});

test("fried-fire: setWind leans the flames of each place their own way; without one, and with none in it, it is the same fire", () => {
  const cols = 60, rows = 24, make = (wind = 0) => createFire(cols, rows, { sources: [{ x: 14, y: 22, width: 8 }, { x: 38, y: 22, width: 8 }], height: 16, wind });
  // How far the middle of the flames is from the fuel's, ten rows up, on the left and on the right.
  const lean = (f, x0, mid) => { let sum = 0, all = 0; for (let k = 0; k < 40; k++) { f.tick(); for (let x = x0; x < x0 + 30; x++) { const h = f.heat(x, 12); all += h; sum += h * x; } } return sum / all - mid; };
  const cells = Float32Array.from({ length: cols * rows }, (_, i) => (i % cols < 30 ? -0.6 : 0.6)), f = make().setWind(cells).tick(40);
  assert.ok(lean(f, 0, 17.5) < -3, "left"); assert.ok(lean(f, 30, 41.5) > 3, "right");
  cells.fill(0); f.tick(40);
  assert.ok(Math.abs(lean(f, 0, 17.5)) < 1.5, "the array is read again at every step");
  const all = (q) => Array.from({ length: cols * rows }, (_, i) => q.heat(i % cols, Math.floor(i / cols)));
  assert.deepEqual(all(make(0.7).setWind(new Float32Array(cols * rows)).tick(30)), all(make(0.7).tick(30)));
  assert.deepEqual(all(make().setWind(new Float32Array(cols * rows).fill(5)).tick(30)), all(make().set({ wind: 2 }).tick(30)), "no further than wind goes");
  assert.deepEqual(all(make().setWind(cells.fill(1)).setWind(null).tick(30)), all(make().tick(30)));
  assert.throws(() => f.setWind([1, 2]), /one number for each cell/);
  f.setWind(cells).resize(20, 12).tick(20);
  assert.ok(f.heat(16, 11) >= 0);
});
