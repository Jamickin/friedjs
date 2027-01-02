// Pictures by the thousand from the parts that draw, each boiled down to one number: what a change for speed must leave as it was. `node tests/helpers/same-picture.mjs` prints them.
import { createGrid, createGridRenderer, SMALL, TRANSPARENT } from "../../addons/fried-grid.js";
import { strokeEllipse, strokePoly, fillPoly } from "../../addons/fried-raster.js";
import { createBursts } from "../../addons/fried-burst.js";
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createLook, LOOKS } from "../../addons/fried-look.js";
import { box } from "../../examples/far-road/road.js";

const none = () => {}, dice = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const sum = () => { let h = 2166136261; return { add: (v) => { h = Math.imul(h ^ (v | 0), 16777619); }, all: (list) => { for (let k = 0; k < list.length; k++) h = Math.imul(h ^ list[k], 16777619); }, get: () => (h >>> 0).toString(16) }; };

/** A canvas whose letters are made up, a third of each in full ink or half, and always the same; what is sent to it lies in `shown`. */
export function pretendCanvas() {
  let text = "", style = "#000000", rects = 0; const c = { width: 0, height: 0, style: {}, shown: null, sent: 0 };
  const ctx = new Proxy({
    clearRect: () => { text = ""; rects = 0; }, fillText: (s) => { text += s; }, fillRect: (a, b, w, h) => { rects = Math.round(rects * 31 + a * 7 + b * 5 + w * 3 + h + 1) | 0; }, measureText: () => ({ width: 8 }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    getImageData: (x, y, w, h) => { const data = new Uint8ClampedArray(w * h * 4); let s = (text.codePointAt(0) || 0) * 7919 + rects + parseInt(style.slice(1, 3), 16) | 0; if (text || rects) for (let i = 0; i < w * h; i++) { s = Math.imul(s ^ (s >>> 13), 1274126177) + 12345 | 0; const v = (s >>> 8) & 1023; data[i * 4 + 3] = v < 700 ? 0 : v > 900 ? 255 : (v - 700) * 1.27; } return { data }; },
    putImageData: (im, x, y, a, b, w, h) => { const all = new Uint32Array(im.data.buffer), W = im.width; if (!c.shown || c.shown.length !== all.length) c.shown = new Uint32Array(all.length); for (let v = b; v < b + h; v++) c.shown.set(all.subarray(v * W + a, v * W + a + w), v * W + a); c.sent += w * h; },
  }, { get: (t, k) => (k === "fillStyle" ? style : k in t ? t[k] : none), set: (t, k, v) => { if (k === "fillStyle") style = v; return true; } });
  c.getContext = () => ctx; return c;
}

const CHARS = [..." .:-=+*#%@abcXYZ()/\\|─│╭╯█▀▄▒é漢⠀⣿"].map((c) => c.codePointAt(0));
// The pixels of fried-grid: every kind of colour, all of the picture or a few cells of it, see-through, with small characters in it.
export function pixels() {
  const r = dice(7), int = (n) => (r() * n) | 0, h = sum(), colour = (k) => (k === 0 ? int(0x1000000) : k === 1 ? 0xf0e8d0 + int(8) : k === 2 ? 0x050403 * int(4) : int(8) * 0x202020);
  for (let round = 0; round < 40; round++) {
    const canvas = pretendCanvas(), draws = createGridRenderer({ canvas, pixels: true, alpha: round % 3 === 0, makeCanvas: pretendCanvas, fonts: null });
    const cols = 4 + int(40), rows = 3 + int(24), cw = 2 + int(50), ch = 2 + int(30), per = 1 + int(4), g = createGrid(cols, rows), small = createGrid(3 * per, 2 * per), fine = round % 2 && cw >= per && ch >= per, kind = round % 4; draws.resize(cols, rows, cols * cw, rows * ch, 1);
    for (let t = 0; t < 8; t++) {
      const many = t === 0 || r() < 0.3 ? 1 : r() * 0.2; for (let i = 0; i < g.n; i++) if (r() < many) { g.ch[i] = r() < 0.1 && fine ? SMALL : r() < 0.3 ? 32 : CHARS[int(CHARS.length)]; g.fg[i] = colour(kind); g.bg[i] = r() < 0.15 ? TRANSPARENT : r() < 0.5 ? 0x0b0908 : colour(int(4)); }
      for (let i = 0; i < small.n; i++) if (r() < 0.3) { small.ch[i] = CHARS[int(20)]; small.fg[i] = int(0x1000000); small.bg[i] = int(3) * 0x223344; }
      h.add(draws.draw(g, fine ? { small: { per, x: 1, y: 1, grid: small } } : undefined)); h.all(canvas.shown);
    }
  }
  return h.get();
}
// Outlines and fills: round ones, ones with corners, turned over, half outside, of every size.
export function outlines() {
  const r = dice(11), h = sum(), put = (x, y, glyph, angle) => { h.add(x); h.add(y); h.add(glyph === undefined ? 1 : typeof glyph === "string" ? glyph.codePointAt(0) : glyph); h.add(Math.round((angle || 0) * 1e6)); };
  for (let k = 0; k < 3000; k++) {
    const x = r() * 90 - 5, y = r() * 50 - 5, s = k % 50 === 0 ? 300 : 0.2 + r() * 20; strokeEllipse(put, x, y, s, s * (0.1 + r()), k % 7 ? {} : { aspect: 1 });
    const n = 2 + ((r() * 7) | 0), pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832 + r(); return [x + Math.cos(a) * s * (0.4 + r()), y + Math.sin(a) * s * r()]; }); strokePoly(put, k % 2 ? pts : pts.reverse(), k % 5 ? {} : { smallBelow: 0 }); fillPoly(put, pts);
  }
  return h.get();
}
// Blasts: fire, smoke, glow, burnt ground and the air that goes over them, from the side and from above, in steps and smooth.
export function bursts() {
  const h = sum();
  for (const smooth of [0, 1]) for (const floor of [null, (x) => Math.sin(x / 3) * 0.4]) {
    const g = createGrid(70, 44), b = createBursts({ smooth }), waves = [], air = { list: waves, press: (w, far) => 30 * Math.sin((w.front - far) * 1.3) * Math.exp(-Math.abs(w.front - far)) }, view = { x: -9, y: -3, unit: 0.25, aspect: 2, floor };
    for (let t = 0; t < 40; t++) {
      const time = t / 15; if (t % 9 === 0) { b.add({ x: (t % 4) * 3 - 4, y: 0.5, size: 1 + (t % 3), time, seed: t, flash: true, breath: t % 2 }); waves.push({ x: (t % 4) * 3 - 4, y: 0.5, age: 0, speed: 9, front: 0.1, behind: 0 }); if (waves.length > 2) waves.shift(); }
      for (const w of waves) { w.age += 1 / 15; w.front += 9 / 15; w.behind = Math.max(0, w.front - 5); }
      for (let i = 0; i < g.n; i++) { g.ch[i] = 46 + (i % 3); g.fg[i] = 0x446644 + (i % 7) * 0x010203; g.bg[i] = 0x101418; }
      b.drawBurnt(g, time, view); b.draw(g, time, view); b.drawFront(g, 1, 1, t * 0.3, view, 0.4); h.add(b.drawAir(g, air, time, view)); h.all(g.ch); h.all(g.fg); h.all(g.bg);
    }
  }
  return h.get();
}
// Models with a mirror under them and colours behind them, in every look, plain and with rain; a picture of fewer characters in between.
export function models() {
  const h = sum(), floor = createMesh(box(40, 0.2, 40)), thing = createMesh(box(2, 3, 2)), renderer = createMeshRenderer(), reflections = createReflections({ rain: 0.5 }), big = createGrid(60, 34), little = createGrid(30, 30);
  for (const { id } of LOOKS) for (const on of [false, true]) for (const mirrors of [null, reflections]) for (let t = 0; t < 4; t++) {
    const scene = { camera: { pos: [6 + t, 2 + t, 9], look: [0, 1, 0], fov: 50 }, meshes: [{ mesh: floor, color: 0x667788, reflect: 0.7, ripple: t === 3 ? 0.5 : 0 }, { mesh: thing, color: 0xcc7733, pos: [0, 1.6, 0] }], lights: [{ p: [3, 3, 3], power: 2, r: 9, color: 0xffcc88 }], sun: { dir: [-0.4, -0.8, -0.3], power: 0.8 }, ambient: [0.2, 0.2, 0.25] };
    const look = createLook(id), backing = createBacking({ on }); for (const g of [big, little]) { g.clear?.(); renderer.render(g, scene, { look, backing, reflections: mirrors, time: t / 3 }); h.all(g.ch); h.all(g.fg); h.all(g.bg); }
  }
  return h.get();
}
if (process.argv[1]?.endsWith("same-picture.mjs")) for (const f of [pixels, outlines, bursts, models]) { const t = performance.now(); console.log(f.name, f(), Math.round(performance.now() - t) + " ms"); }
