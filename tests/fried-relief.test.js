import test from "node:test";
import assert from "node:assert/strict";
import { createRelief } from "../addons/fried-relief.js";
import { createLighting, dayAt, sceneLight } from "../addons/fried-light.js";
import { createGrid, SMALL, TRANSPARENT } from "../addons/fried-grid.js";
import { createMouse } from "../addons/fried-probe.js";
import { paintRobin } from "../examples/relief/scene.js";
import { createApp } from "../examples/relief/app.js";

const BODY = 0x80c0a0, INK = 0x204030, SUN = (x, y, z, power = 1) => ({ dir: [-x, -y, -z], col: [1, 1, 1], power });
/** A disc `r` columns from its middle to its side (rows are twice as high as columns are wide). */
function disc(r, { aspect = 2, cols = Math.ceil(r) * 2 + 5, rows = Math.ceil(r / aspect) * 2 + 5 } = {}) {
  const g = createGrid(cols, rows).clear(" ", 0, TRANSPARENT);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if ((x - (cols - 1) / 2) ** 2 + ((y - (rows - 1) / 2) * aspect) ** 2 < r * r) g.set(x, y, "o", INK, BODY);
  return g;
}
const red = (c) => c >> 16 & 255, count = (a) => a.reduce((n, v) => n + (v ? 1 : 0), 0);
/** Where the light side lies: from the middle of all of it to that of its bright half, in degrees, 90 is up. */
function side(R, lit) { let ax = 0, ay = 0, n = 0, m = 0, bx = 0, by = 0, sum = 0; for (let i = 0; i < R.n; i++) if (R.own[i]) { sum += red(lit.bg[i]); n++; } for (let i = 0; i < R.n; i++) if (R.own[i]) { const x = i % R.cols, y = -Math.floor(i / R.cols) * 2; ax += x; ay += y; if (red(lit.bg[i]) > sum / n) { bx += x; by += y; m++; } } return Math.atan2(by / m - ay / n, bx / m - ax / n) * 180 / Math.PI; }

test("fried-relief: a disc becomes a ball, at any size and with characters of any shape", () => {
  for (const [r, aspect] of [[7, 2], [11, 2], [20, 2], [36, 2], [14, 1], [18, 1.7]]) {
    const g = disc(r, { aspect }), R = createRelief(g, { aspect }); let off = 0, n = 0;
    for (let i = 0; i < R.n; i++) { if (!R.own[i]) continue; const x = i % g.cols - (g.cols - 1) / 2, y = -(Math.floor(i / g.cols) - (g.rows - 1) / 2) * aspect, z = Math.sqrt(Math.max(0.01, (r + 0.6) ** 2 - x * x - y * y)), k = R.normals; off += Math.acos(Math.min(1, (x * k[i * 3] + y * k[i * 3 + 1] + z * k[i * 3 + 2]) / Math.hypot(x, y, z) / Math.hypot(k[i * 3], k[i * 3 + 1], k[i * 3 + 2]))); n++; }
    assert.ok(off / n < 0.11, `r ${r}: ${(off / n * 57).toFixed(1)} degrees off`); const top = Math.max(...R.high); assert.ok(Math.abs(top * aspect / r - 1) < 0.11, `r ${r}: ${top * aspect} high`);
  }
});

test("fried-relief: at its outline it faces as the ball does, not as the cliff beside it", () => {
  const g = disc(11), R = createRelief(g), L = createLighting(g.cols, g.rows); L.height.set(R.high); L.normals(); let cliffs = 0, own = 0;
  for (let i = 0; i < R.n; i++) if (R.own[i]) { if (L.nz[i] < 0.3) cliffs++; if (R.normals[i * 3 + 2] < 0.3 * 127) own++; }
  assert.ok(cliffs > 10, `${cliffs} nearly on their side with fried-light's normals()`); assert.equal(own, 0);
  // Put into a sheet it brings its own: a lamp to the right lights the right.
  R.into(L.clearHeights(), 0, 0); L.ambient(0).point({ x: g.cols + 12, y: g.rows / 2, h: 6, radius: 40, shadows: false }); const y = g.rows >> 1, at = (x) => L.r[y * g.cols + x]; assert.ok(at(g.cols - 5) > at(5) * 1.3); assert.ok(Math.abs(Math.hypot(L.nx[y * g.cols + 6], L.ny[y * g.cols + 6], L.nz[y * g.cols + 6]) - 1) < 0.02);
  assert.doesNotThrow(() => R.into(L, -8, 5).point({ x: 1, y: 1 }));
});

test("fried-relief: the light side is where the sun is, all the way round, also from below", () => {
  const R = createRelief(disc(14)); for (let a = 0; a < 360; a += 15) { const t = a * Math.PI / 180, s = side(R, R.light({ sun: SUN(Math.cos(t), Math.sin(t), 0.4), ambient: 0x404040, steps: 0 })); assert.ok(Math.abs(((s - a + 540) % 360) - 180) < 7, `sun at ${a}, light side at ${s.toFixed(0)}`); }
});

test("fried-relief: a bird that tumbles is lit from the same side in each of its turns", () => {
  for (let k = 0; k < 16; k++) { const g = createGrid(45, 23); for (let y = 0; y < 23; y++) paintRobin(g, 14, k / 16 * Math.PI * 2); for (let i = 0; i < g.n; i++) if (g.bg[i] <= 0xffffff) g.bg[i] = BODY; const R = createRelief(g), s = side(R, R.light({ sun: SUN(0.6, 0.6, 0.5), steps: 0 })); assert.ok(Math.abs(s - 45) < 30, `turn ${k}: ${s.toFixed(0)}`); }
});

test("fried-relief: steps give so many tones, each a good patch; 0 is smooth", () => {
  const R = createRelief(disc(16)), tones = (o) => { const n = new Map(); const lit = R.light({ sun: SUN(0.6, 0.6, 0.5), ambient: 0x606060, ...o }); for (let i = 0; i < R.n; i++) if (R.own[i]) n.set(lit.bg[i], (n.get(lit.bg[i]) || 0) + 1); return [...n.values()]; };
  for (const steps of [1, 2, 3, 5]) assert.equal(tones({ steps }).length, steps + 1); assert.ok(Math.min(...tones({ steps: 3 })) > count([...R.own]) * 0.04); assert.ok(tones({ steps: 0 }).length > 15);
});

test("fried-relief: the far side gets the ambient light and no more, and wrap says how far round a light reaches", () => {
  const R = createRelief(disc(16)), sun = SUN(1, 0, 0), dark = (wrap) => { const lit = R.light({ sun, ambient: 0, steps: 0, wrap }); let n = 0; for (let i = 0; i < R.n; i++) if (R.own[i] && lit.bg[i] === 0) n++; return n / count([...R.own]); };
  assert.ok(Math.abs(dark(0) - 0.5) < 0.06, `${dark(0)}`); assert.ok(dark(0.35) < dark(0) - 0.1); assert.equal(dark(1), 0);
});

test("fried-relief: strength 0 is one tone all over, and more is deeper", () => {
  const R = createRelief(disc(12)), span = (strength) => { const l = R.light({ strength, steps: 0 }), a = [...l.bg].filter((_, i) => R.own[i]).map(red); return Math.max(...a) - Math.min(...a); };
  assert.equal(span(0), 0); assert.ok(span(0.5) > 10 && span(1) > span(0.5));
});

test("fried-relief: one sun for a map and a scene from the side: as far to the left and as high, and on our side", () => {
  for (const day of [6.2, 9, 12.5, 16, 19, 23, { ...dayAt(8), high: 0.3 }]) { const map = sceneLight(day), side = sceneLight(day, { front: true }); assert.deepEqual([side.sun.dir[0], side.sun.dir[1], side.sun.col, side.ambient], [map.sun.dir[0], map.sun.dir[1], map.sun.col, map.ambient]); assert.ok(side.sun.dir[2] < 0); assert.ok(Math.abs(side.sun.dir[2] + Math.abs(map.sun.dir[2])) < 1e-12); }
  const R = createRelief(disc(14)), at = (h) => side(R, R.light({ ...sceneLight(h, { front: true }), steps: 0 })); assert.ok(at(8) > 100 && at(8) < 180, `${at(8)}`); assert.ok(at(17) > 0 && at(17) < 80, `${at(17)}`);
  // What looks at us at noon keeps the colours it was painted in, near enough.
  const lit = R.light({ ...sceneLight(12.5, { front: true }), steps: 0, wrap: 0 }), i = (R.rows >> 1) * R.cols + (R.cols >> 1); assert.ok(Math.abs(red(lit.bg[i]) / red(BODY) - 1) < 0.06, `${red(lit.bg[i])}`);
});

test("fried-relief: lamps have a place or a direction, fall off, and light their own side", () => {
  const R = createRelief(disc(14)), dim = { sun: null, ambient: 0x202020, steps: 0 }, lum = (l) => [...l.bg].reduce((n, c, i) => n + (R.own[i] ? red(c) : 0), 0);
  assert.ok(Math.abs(side(R, R.light({ ...dim, lamps: [{ x: R.cols + 6, y: R.rows / 2, h: 3, radius: 20 }] }))) < 12); assert.ok(Math.abs(side(R, R.light({ ...dim, lamps: [{ dir: [0, 1, 0], color: 0xff7020 }] })) + 90) < 8, "from below");
  const near = lum(R.light({ ...dim, lamps: [{ x: R.cols + 4, y: 9, h: 3, radius: 30 }] })), off = lum(R.light({ ...dim, lamps: [{ x: R.cols + 30, y: 9, h: 3, radius: 30 }] })), none = lum(R.light(dim)); assert.ok(near > off && off > none); assert.equal(lum(R.light({ ...dim, lamps: [{ x: 500, y: 9 }] })), none);
});

test("fried-relief: what it leaves alone: air, see-through ground, kept characters, and the picture itself", () => {
  const g = disc(9), R0 = createRelief(g), was = [g.ch.slice(), g.fg.slice(), g.bg.slice()]; g.set(9, 6, "x", INK, TRANSPARENT); g.set(10, 6, String.fromCodePoint(SMALL), INK, 0x2000000); was[0] = g.ch.slice(); was[1] = g.fg.slice(); was[2] = g.bg.slice();
  const keep = new Uint8Array(g.n), i = 5 * g.cols + 8; keep[i] = 1; const R = createRelief(g), lit = R.light({ sun: SUN(1, 0.2, 0), ambient: 0x202020, keep }); void R0;
  assert.equal(lit.bg[i], BODY); assert.equal(lit.fg[i], INK); assert.equal(lit.bg[6 * g.cols + 9], TRANSPARENT); assert.notEqual(lit.fg[6 * g.cols + 9], INK); assert.equal(lit.bg[6 * g.cols + 10], 0x2000000); assert.equal(lit.bg[0], TRANSPARENT);
  assert.deepEqual([g.ch, g.fg, g.bg], was); assert.equal(lit.set, undefined, "no function that would write into the painting"); assert.equal(lit.cols, g.cols);
});

test("fried-relief: where the thing is: `filled`, or a grid's one flat ground", () => {
  const g = createGrid(9, 5).clear(" ", 0, 0x101010); g.set(4, 2, "o", INK, BODY); assert.equal(count([...createRelief(g).own]), 45); assert.equal(count([...createRelief(g, { flat: 0x101010 }).own]), 1);
  const filled = new Uint8Array(45); filled[3] = filled[4] = 1; assert.equal(count([...createRelief(g, { filled }).own]), 2); assert.equal(count([...createRelief({ cols: 9, rows: 5, ch: g.ch, fg: g.fg, bg: g.bg, filled }).own]), 2);
  const none = createRelief(createGrid(4, 3).clear(" ", 0, TRANSPARENT)); assert.equal(count([...none.own]), 0); assert.doesNotThrow(() => none.light()); assert.doesNotThrow(() => createRelief(createGrid(1, 1).clear("o", 1, 2)).light());
});

test("fried-relief: a rim leaves the middle of a wide thing flat", () => {
  const g = createGrid(60, 24).clear("#", INK, BODY), wall = createRelief(g, { rim: 3 }), ball = createRelief(g), z = (R, x) => R.normals[(12 * 60 + x) * 3 + 2]; assert.ok(z(wall, 15) > 125 && z(ball, 15) < 120 && z(wall, 5) > 125 && z(ball, 5) < 100); assert.ok(z(wall, 0) < 100);
});

test("fried-relief: the same light again is the same object and no work; another light, stamp or outline is not", () => {
  const g = disc(12), R = createRelief(g), o = { ...sceneLight(9, { front: true }), lamps: [{ x: 1, y: 2 }] }, lit = R.light(o); let asked = 0; const pick = (c, l, t, w) => { asked++; return w; };
  R.light({ ...o, pick }); const n = asked; assert.equal(n, count([...R.own]) * 2, "asked for the ink and the ground of each character"); R.light({ ...o, pick }); assert.equal(asked, n, "kept");
  const before = R.light(o).bg.slice(); g.bg.fill(0x4040c0); assert.deepEqual(R.light(o).bg, before); assert.notDeepEqual(R.light({ ...o, stamp: 1 }).bg, before);
  g.clear(" ", 0, TRANSPARENT); g.set(3, 3, "o", INK, BODY); R.update(); assert.equal(count([...R.own]), 1); assert.equal(R.light(o), lit); R.update(disc(12)); assert.deepEqual([...R.normals], [...createRelief(disc(12)).normals], "read again or made anew, it is the same");
});

test("fried-relief: a game's own tones, the dark side first, and its own last word on a colour", () => {
  const R = createRelief(disc(14)), lit = R.light({ sun: SUN(0.6, 0.6, 0.5), tones: [[0.5, 0.6, 0.6], 0.8, 1, 1.2], hue: 0 }), seen = new Set([...lit.bg].filter((_, i) => R.own[i])); assert.equal(seen.size, 4); assert.ok(seen.has(BODY)); assert.ok(seen.has((0x80 * 0.5 | 0) << 16 | (0xc0 * 0.59375 | 0) << 8 | (0xa0 * 0.59375 | 0)));
  assert.ok(new Set(R.light({ sun: SUN(0.6, 0.6, 0.5), tones: [0.4, 1.2], steps: 0 }).bg).size > 12, "steps 0 goes smoothly from one to the next");
  const warm = R.light({ pick: (c, light, tone) => (tone < 0.5 ? 0x112233 : c) }); assert.deepEqual(new Set([...warm.bg].filter((_, i) => R.own[i])), new Set([0x112233, BODY]));
});

test("fried-relief: into another grid, and a mistake is said and not thrown", () => {
  const g = disc(8), R = createRelief(g), to = createGrid(g.cols, g.rows); assert.equal(R.light({ to }), to); assert.deepEqual(to.ch, g.ch); assert.deepEqual(to.bg, R.light().bg);
  const warned = [], was = console.warn; console.warn = (m) => warned.push(m);
  try { assert.equal(R.light({ to: createGrid(3, 3) }).cols, 3); R.light({ sun: { dir: [0, 0, 0] } }); R.light({ lamps: [{ x: NaN, y: 1 }, { x: 1, y: 1, color: "red" }] }); R.update(createGrid(2, 2)); } finally { console.warn = was; }
  assert.equal(warned.length, 5); assert.ok([...R.light({ sun: { dir: [NaN, 0, 1] } }).bg].every((c) => c >= 0));
});

// What one colour becomes in the shade and in the sun of an hour: [dark side, .. , lit side].
const CREAM = 0xf4ecd8, MINT = 0x8fe0c3, rgb = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
function shades(color, o) { const g = disc(14); for (let i = 0; i < g.n; i++) if (g.bg[i] <= 0xffffff) g.bg[i] = color; const R = createRelief(g), lit = R.light(o), sum = (c) => rgb(c).reduce((a, b) => a + b); return [...new Set([...lit.bg].filter((_, i) => R.own[i]))].sort((a, b) => sum(a) - sum(b)); }

test("fried-relief: cream stays cream in the shade at every hour, and is not as dark there as all the rest", () => {
  for (let h = 0; h < 24; h += 0.25) for (const steps of [3, 0]) for (const c of shades(CREAM, { ...sceneLight(h, { front: true }), steps })) { const [r, g, b] = rgb(c); assert.ok(r >= g - 1 && g >= b - 1, `${h}: ${rgb(c)}`); }
  const o = sceneLight(12.5, { front: true }), cream = rgb(shades(CREAM, o)[0]), mint = rgb(shades(MINT, o)[0]), plain = rgb(shades(CREAM, { ...o, hue: 0 })[0]); assert.ok(cream[0] / 0xf4 > 0.68, `${cream}`); assert.ok(mint[1] / 0xe0 < 0.65); assert.ok(plain[2] > plain[0], "hue 0 multiplies, and the sky is blue");
  // Mint stays as strong a colour in the shade as it was painted, and is green by night too, near enough.
  const strong = ([r, g, b]) => 1 - Math.min(r, g, b) / Math.max(r, g, b); assert.ok(strong(mint) > strong(rgb(MINT)) * 1.15); const [, g, b] = rgb(shades(MINT, sceneLight(23, { front: true }))[0]); assert.ok(b < g * 1.25, `${g} ${b}`);
});

test("fried-relief: the sun and the sky make no colour more purple than it was painted, and snow stays blue in the shade", () => {
  let seed = 5; const next = () => (seed = Math.imul(seed, 48271) >>> 0 & 0x7fffffff) % 256, over = ([r, g, b]) => Math.min(r, b) / Math.max(1, g);
  for (let n = 0; n < 300; n++) { const c = next() << 16 | next() << 8 | next(), h = n * 0.08; if (Math.min(...rgb(c)) < 24) continue; for (const w of shades(c, { ...sceneLight(h, { front: true }), lamps: n % 2 ? [{ dir: [0, 1, 0], color: 0xff7020 }] : null })) if (Math.max(...rgb(w)) > 40 && Math.max(...rgb(w)) < 255) assert.ok(over(rgb(w)) <= Math.max(1, over(rgb(c))) * 1.06, `${rgb(c)} at ${h.toFixed(1)}: ${rgb(w)}`); }
  const [r, , b] = rgb(shades(0xdcecff, sceneLight(12.5, { front: true }))[0]); assert.ok(b > r * 1.2); const rune = shades(CREAM, { ...sceneLight(23, { front: true }), lamps: [{ dir: [0, 1, 0], color: 0x4060ff, power: 2 }] }).at(-1); assert.ok(rgb(rune)[2] > rgb(rune)[0], "a lamp that is blue is blue");
});

test("fried-relief: pick knows which character it is, and whether it is its ink", () => {
  const g = disc(12), eye = 6 * g.cols + 10; g.bg[eye] = 0x181410; const R = createRelief(g), seen = new Set(), lit = R.light({ ...sceneLight(23, { front: true }), pick: (c, light, tone, was, i, ink) => { seen.add(i); return c === 0x181410 && !ink && R.normals[i * 3 + 2] > 84 ? 0xf8f0a0 : was; } });
  assert.equal(lit.bg[eye], 0xf8f0a0); assert.equal([...lit.bg].filter((c) => c === 0xf8f0a0).length, 1); assert.equal(seen.size, count([...R.own]));
});

test("fried-relief: the quick way and the long one say the same", () => {
  for (let k = 0; k < 60; k++) { const g = paintRobin(createGrid(45, 25), 14, k), R = createRelief(g), o = { ...sceneLight(k * 0.4, { front: true }), steps: 1 + k % 6, strength: (k % 5) * 0.4, wrap: (k % 4) * 0.2 }, a = R.light(o).bg.slice(); assert.deepEqual(R.light({ ...o, pick: (c, l, t, was) => was }).bg, a); }
});

test("fried-relief: after its few sweeps the skin lies near where it would come to rest, also of a thing with ears", () => {
  const cat = createGrid(60, 34).clear(" ", 0, TRANSPARENT); for (let y = 0; y < 34; y++) for (let x = 0; x < 60; x++) if ((x - 30) ** 2 + ((y - 20) * 2) ** 2 < 484 || (Math.min(Math.abs(x - 16), Math.abs(x - 44)) < (y - 2) * 0.6 && y < 14)) cat.set(x, y, " ", 0, BODY);
  for (const g of [cat, paintRobin(createGrid(69, 37), 22, 1)]) { const a = createRelief(g), b = createRelief(g, { sweeps: 2000 }); let off = 0, n = 0; for (let i = 0; i < a.n; i++) if (a.own[i]) { let d = 0; for (let k = 0; k < 3; k++) d += a.normals[i * 3 + k] * b.normals[i * 3 + k]; off += Math.acos(Math.min(1, d / 127 / 127)); n++; } assert.ok(off / n * 57.3 < 2.5, `${off / n * 57.3} degrees`); }
});

test("fried-relief: a tone may mix toward a colour, beside tones that only leave so much", () => {
  const g = disc(14), R = createRelief(g), sun = SUN(0.6, 0.6, 0.5), of = (o) => { const lit = R.light({ sun, hue: 0, ...o }); return new Set([...lit.bg].filter((_, i) => R.own[i])); }, to = (t, m) => (Math.floor(0x80 + (t[0] - 0x80) * m) << 16) | (Math.floor(0xc0 + (t[1] - 0xc0) * m) << 8) | Math.floor(0xa0 + (t[2] - 0xa0) * m);
  const plain = of({ tones: [0.5, 1, 1] }), lit = of({ tones: [0.5, 1, { to: 0xffffff, much: 0.35 }] }); assert.ok(lit.has(BODY)); assert.ok(lit.has(to([255, 255, 255], 0.35)), [...lit].map((c) => c.toString(16)).join()); assert.equal(lit.size, 3); assert.equal(plain.size, 2);
  assert.ok(of({ tones: [{ to: 0x102030, much: 1 }, 1] }).has(0x102030)); assert.ok(of({ tones: [0.5, { to: [1, 1, 1], much: 0.5, of: [0.5, 0.5, 0.5] }] }).has(0x9faFa7)); assert.ok(of({ tones: [0.5, 1, { to: 0xffffff, much: 0.6 }], steps: 0 }).size > 12, "smooth goes there by degrees");
  const was = R.light({ sun, tones: [1, { to: 0xff0000, much: 0.5 }] }).bg.slice(); assert.notDeepEqual(R.light({ sun, tones: [1, { to: 0x00ff00, much: 0.5 }] }).bg, was, "another colour is another light");
  let told = 0; R.light({ sun, hue: 0, tones: [1, { to: 0xffffff, much: 1 }], pick: (c, l, t, w) => { if (w === 0xffffff) told++; return w; } }); assert.ok(told > 20, "pick is told what came of it");
});

test("fried-light: glow brings a low sun's light round to the far side, and nobody gets it unasked", () => {
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11, all = (o) => o.ambient.map((v, k) => v + o.sun.col[k] * o.sun.power);
  for (let h = 0; h < 24; h += 0.1) { const a = sceneLight(h, { front: true }), b = sceneLight(h, { front: true, glow: 0 }), c = sceneLight(h, { front: true, glow: 1 }); assert.deepEqual(a, b); assert.deepEqual(c.sun.dir, a.sun.dir); all(c).forEach((v, k) => assert.ok(Math.abs(v - all(a)[k]) < 1e-9, "the lit side is as bright as it was")); assert.ok(lum(c.ambient) >= lum(a.ambient) - 1e-9); }
  const gain = (h, glow = 1) => lum(sceneLight(h, { front: true, glow }).ambient) / lum(sceneLight(h, { front: true }).ambient); assert.ok(gain(18) > 1.4, `${gain(18)}`); assert.ok(gain(18, 0.5) > 1.2 && gain(18, 0.5) < gain(18)); assert.equal(gain(12.5), 1); assert.equal(gain(23), 1); assert.ok(gain(19.6) < 1.01);
  const mint = (glow) => rgb(shades(MINT, sceneLight(18, { front: true, glow }))[0]); assert.ok(mint(1)[1] > mint(0)[1] * 1.3 && mint(1)[1] > mint(1)[2], `${mint(0)} ${mint(1)}`);
  assert.deepEqual(sceneLight({ sky: 0x808080, sun: 0xff8040, high: 0.3 }, { glow: 1 }).ambient.map((v) => v > 0.5), [true, true, true]);
});

// ---- the page
function page(w, h, options = {}) {
  const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const over = canvas(), under = canvas(); let ms = 0; const app = createApp({ canvas: under, over, size: () => ({ w, h, dpr: 1 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas }, ...options });
  const run = (s) => { for (let i = 0; i < Math.round(s * 20); i++) app.loop.tick(ms += 50); }, line = (y) => String.fromCodePoint(...Array.from({ length: app.hud.cols }, (_, x) => app.hud.ch[y * app.hud.cols + x] || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" }), spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + (x + 0.5) * r.width / app.hud.cols, r.top + (y + 0.5) * r.height / app.hud.rows]; };
  const press = (name) => { for (let y = app.hud.rows - app.foot; y < app.hud.rows; y++) { const x = line(y).indexOf(name); if (x >= 0) { mouse.click(spot(x + 1, y)); run(0.1); return; } } assert.fail(`no ${name} in\n${all()}`); };
  run(0.2); return { app, run, all, press, mouse, spot, over, under };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-relief's page at ${w} x ${h}: every word whole, everything for a finger, nothing wider than the screen`, () => {
  const { app, all, press, mouse, spot, run, over, under } = page(w, h); for (const word of ["FLAT", "ROUND", "STEPS", "TUMBLING", "FIRE OFF", "COLOURS", "Hour", "Roundness", "09:00"]) assert.ok(all().includes(word), word);
  assert.ok(parseFloat(over.style.width) <= w); assert.ok(parseFloat(under.style.left) <= 0 && parseFloat(under.style.left) + parseFloat(under.style.width) >= w - 1);
  run(2); assert.match(all(), /Drag the sun\.( The same picture twice\.)? +\d+\.\d\d ms/, "and the time beside it");
  press("STEPS"); assert.equal(app.set.steps, 0); assert.ok(all().includes("SMOOTH")); press("TUMBLING"); assert.equal(app.set.tumbles, false); press("FIRE OFF"); assert.equal(app.set.fire, true); press("COLOURS"); assert.equal(app.backing.on, false); assert.ok(all().includes("INK ONLY"));
  // The sun is dragged from one side to the other, and is where the finger is.
  const y = 8, to = (f) => spot(Math.round(app.hud.cols * f), y); mouse.down(0, to(0.2)); run(0.1); const early = app.set.hour; mouse.move(to(0.5)); mouse.move(to(0.8)); run(0.1); mouse.up(); assert.ok(early < 10 && app.set.hour > 15, `${early} to ${app.set.hour}`); assert.ok(Math.abs(app.orb.x / app.shown.cols - 0.8) < 0.05, `${app.orb.x / app.shown.cols}`);
  const bar = app.bars.find((b) => b.id === "strength"); mouse.down(0, spot(bar.x + bar.w - 2, bar.y + 1)); run(0.1); mouse.up(); assert.ok(app.set.strength > 1.4); for (const b of app.bars) assert.ok(b.x + b.w <= app.hud.cols && b.y + 2 <= app.hud.rows);
});
test("fried-relief's page: asked to hold still, nothing moves", () => { const { app, run } = page(390, 844, { still: true }); const was = app.shown.bg.slice(); run(3); assert.deepEqual(app.shown.bg, was); assert.equal(app.turn, 0); });
