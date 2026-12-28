import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createShutter } from "../addons/fried-shutter.js";
import { createMouse, findText, gridText } from "../addons/fried-probe.js";
import { atSpeed, createApp, SHUTTERS, SPEEDS } from "../examples/shutter/app.js";

// A canvas in arithmetic: as much of one as fried-shutter uses, with its colours times alpha, 0 to 255, as a browser keeps them.
const rgba = (s) => { const v = s.match(/[\d.]+/g).map(Number), a = v[3] ?? 1; return [v[0] * a, v[1] * a, v[2] * a, 255 * a]; };
const MIX = {
  copy: (s) => s,
  "source-over": (s, d, i, sa) => s + d * (1 - sa / 255),
  lighter: (s, d) => Math.min(255, s + d),
  difference: (s, d, i, sa, da) => (i === 3 ? s + d - s * d / 255 : s + d - 2 * Math.min(s * da, d * sa) / 255),
  "destination-in": (s, d, i, sa) => d * sa / 255,
};
function fake(w = 300, h = 150, style = {}) {
  let W = w, H = h, data = new Float32Array(W * H * 4);
  const reset = () => { data = new Float32Array(W * H * 4); };
  const paint = (at, how, alpha) => {
    const mix = MIX[how], old = how === "copy" ? null : data, s = [0, 0, 0, 0], out = new Float32Array(W * H * 4); c.calls++;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = at(x + 0.5, y + 0.5) || [0, 0, 0, 0], o = (y * W + x) * 4, sa = p[3] * alpha, da = old ? old[o + 3] : 0;
      for (let i = 0; i < 4; i++) s[i] = p[i] * alpha;
      for (let i = 0; i < 4; i++) out[o + i] = Math.round(mix(s[i], old ? old[o + i] : 0, i, sa, da));
    }
    data = out;
  };
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: "source-over", fillStyle: "#000", imageSmoothingEnabled: true, imageSmoothingQuality: "low",
    drawImage(from, dx, dy, dw, dh, ...part) {
      if (part.length) {                                   // (a part of it, no bigger or smaller, to whole pixels: what lies between two of its own is mixed from both, inside that part)
        const [x0, y0, pw, ph] = part, [sx, sy] = [dx, dy]; assert.deepEqual([pw, ph], [dw, dh]); assert.ok([x0, y0, pw, ph].every(Number.isInteger) && pw > 0 && ph > 0);
        assert.ok(sx >= 0 && sy >= 0 && sx + dw <= from.width && sy + dh <= from.height, "nothing from beyond its edges");
        const src = from.data.slice(), wide = from.width, one = (x, y, i) => src[(Math.max(Math.floor(sy), Math.min(Math.ceil(sy + dh) - 1, y)) * wide + Math.max(Math.floor(sx), Math.min(Math.ceil(sx + dw) - 1, x))) * 4 + i];
        paint((x, y) => {
          if (x < x0 || y < y0 || x > x0 + pw || y > y0 + ph) return null;
          const u = x - x0 + sx - 0.5, v = y - y0 + sy - 0.5, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b;
          return [0, 1, 2, 3].map((i) => (one(a, b, i) * (1 - fx) + one(a + 1, b, i) * fx) * (1 - fy) + (one(a, b + 1, i) * (1 - fx) + one(a + 1, b + 1, i) * fx) * fy);
        }, ctx.globalCompositeOperation, ctx.globalAlpha); return;
      }
      assert.ok(from.width > 0 && from.height > 0, "a browser throws on an empty picture");
      const kx = from.width / dw, ky = from.height / dh, src = from.data, big = Math.max(1, Math.round(kx));
      const one = (x, y, i) => (x < 0 || y < 0 || x >= from.width || y >= from.height ? 0 : src[(y * from.width + x) * 4 + i]);
      paint((x, y) => {
        const p = [0, 0, 0, 0], u = (x - dx) * kx, v = (y - dy) * ky;
        if (big > 1) { for (let a = 0; a < big; a++) for (let b = 0; b < big; b++) for (let i = 0; i < 4; i++) p[i] += one(Math.floor(u - big / 2) + a, Math.floor(v - big / 2) + b, i) / big / big; return p; }
        const x0 = Math.floor(u - 0.5), y0 = Math.floor(v - 0.5), fx = u - 0.5 - x0, fy = v - 0.5 - y0;
        for (let i = 0; i < 4; i++) p[i] = (one(x0, y0, i) * (1 - fx) + one(x0 + 1, y0, i) * fx) * (1 - fy) + (one(x0, y0 + 1, i) * (1 - fx) + one(x0 + 1, y0 + 1, i) * fx) * fy;
        return p;
      }, ctx.globalCompositeOperation, ctx.globalAlpha);
    },
    fillRect() { const f = ctx.fillStyle, at = typeof f === "string" ? () => rgba(f) : f.at; paint(at, ctx.globalCompositeOperation, ctx.globalAlpha); },
    clearRect(x, y, w, h) { for (let b = Math.floor(y); b < y + h; b++) for (let a = Math.floor(x); a < x + w; a++) if (a >= 0 && b >= 0 && a < W && b < H) data.fill(0, (b * W + a) * 4, (b * W + a) * 4 + 4); },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [], dx = x1 - x0, dy = y1 - y0;
      return { addColorStop(p, s) { assert.ok(p >= 0 && p <= 1, `a browser throws on a stop at ${p}`); stops.push([p, rgba(s)]); }, at(x, y) { const t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), i = stops.findIndex((s) => s[0] >= t); if (i < 0) return stops.at(-1)[1]; if (!i) return stops[0][1]; const [a, p] = stops[i - 1], [b, q] = stops[i], k = (t - a) / (b - a || 1); return p.map((v, j) => v + (q[j] - v) * k); } };
    },
  };
  const c = {
    style, calls: 0, made: 0, get data() { return data; }, get width() { return W; }, set width(v) { W = v; reset(); }, get height() { return H; }, set height(v) { H = v; reset(); },
    getContext: () => ctx, ownerDocument: { createElement: () => { c.made++; return fake(); } },
    at: (x, y) => { const o = (y * W + x) * 4, a = data[o + 3] || 1; return [data[o] * 255 / a, data[o + 1] * 255 / a, data[o + 2] * 255 / a, data[o + 3]]; },
  };
  ctx.canvas = c;
  return c;
}
const DARK = 0x070605, LIGHT = 0xf4efe0;
const parts = (c) => [c >> 16, (c >> 8) & 255, c & 255];
// A picture of one colour, `size` CSS pixels each way on a screen of `dpr`, with a block of ink on it (in CSS pixels).
function picture({ size = 80, dpr = 1, ground = DARK, ink = null, block = [38, 38, 4, 4] } = {}) {
  const from = fake(size * dpr, size * dpr, { width: size + "px", height: size + "px" });
  for (let y = 0; y < from.height; y++) for (let x = 0; x < from.width; x++) {
    const [bx, by, bw, bh] = block.map((v) => v * dpr), on = ink !== null && x >= bx && y >= by && x < bx + bw && y < by + bh;
    from.data.set([...parts(on ? ink : ground), 255], (y * from.width + x) * 4);
  }
  return from;
}
const open = (from, settings) => { const canvas = fake(); return { canvas, shutter: createShutter({ canvas, from, ground: DARK, fine: 1, ...settings }) }; };

test("fried-shutter: standing still, creeping, off or at amount 0 it draws nothing, makes nothing and is hidden", () => {
  const from = picture({ ink: 0xffffff }), { canvas, shutter } = open(from);
  assert.equal(canvas.style.visibility, "hidden"); assert.equal(canvas.style.pointerEvents, "none");
  assert.equal(shutter.draw(), false); assert.equal(shutter.draw({ dx: 0, dy: 1.4 }), false); assert.equal(shutter.draw({ dx: NaN, dy: 9 }), false);
  shutter.on = false; assert.equal(shutter.draw({ dx: 40 }), false);
  shutter.set({ on: true, amount: 0 }); assert.equal(shutter.draw({ dx: 40 }), false);
  assert.deepEqual([canvas.calls, canvas.made, canvas.width, from.calls, shutter.shown], [0, 0, 300, 0, false]);
  shutter.amount = 1; assert.equal(shutter.draw({ dx: 40 }), true); assert.equal(canvas.style.visibility, "visible"); assert.ok(shutter.shown && canvas.calls > 5);
  const calls = canvas.calls; assert.equal(shutter.draw({ dx: 0 }), false); assert.equal(canvas.style.visibility, "hidden"); assert.equal(canvas.calls, calls, "stopping costs nothing");
});

for (const [name, ground, ink] of [["dark", DARK, 0xc0a060], ["light", LIGHT, 0x203040]]) test(`fried-shutter: on a ${name} background the background stays as it is, and ink spreads along the way and nowhere else`, () => {
  const from = picture({ ground, ink }), was = from.data.slice(), { canvas, shutter } = open(from, { ground });
  const off = (x, y) => Math.max(...canvas.at(x, y).slice(0, 3).map((v, i) => Math.abs(v - parts(ground)[i])));
  for (const [dx, dy] of [[30, 0], [0, 30], [-30, 0]]) {
    shutter.draw({ dx, dy });
    const along = (k) => (dx ? off(40 + k, 40) : off(40, 40 + k));
    for (const k of [0, 5, -5, 10, -10]) assert.ok(along(k) > 20, `${dx},${dy}: ink at ${k}: ${along(k)}`);
    assert.ok(Math.abs(along(-8) - along(7)) <= 3, "as much ahead as behind");
    for (const k of [20, -20, 35]) assert.ok(along(k) <= 1, `none at ${k}`);
    assert.ok((dx ? off(40, 46) : off(46, 40)) <= 1, "none beside the way");
    for (const [x, y] of [[0, 0], [79, 0], [2, 78], [79, 79]]) { assert.ok(off(x, y) <= 1); assert.equal(canvas.at(x, y)[3], 255, "no gap at the edge"); }
  }
  const [r, g, b] = canvas.at(40, 40), p = parts(ground);
  assert.ok(name === "dark" ? r > p[0] && g > p[1] : r < p[0] && b < p[2], "ink stays on its own side of the background");
  assert.deepEqual(from.data, was, "the picture itself is never touched"); assert.equal(from.calls, 0);
});

test("fried-shutter: thin strokes keep their strength, more or less of it, and without a background they go dim", () => {
  const from = picture({ ink: 0x808080 }), seen = (settings) => { const { canvas, shutter } = open(from, settings); shutter.draw({ dx: 40 }); return canvas.at(40, 40)[0]; };
  const kept = seen({}), dim = seen({ bright: 0 }), plain = seen({ ground: null });
  assert.ok(kept > dim * 1.8, `${kept}, ${dim}`); assert.ok(Math.abs(dim - plain) <= 3, `${dim}, ${plain}`); assert.ok(kept <= 0x80 + 2, "and never brighter than they are");
});

test("fried-shutter: a see-through picture is spread out too: as much ink as there was, in its own colour, and as strong at the edges", () => {
  const from = picture({ ink: 0xffc040 }), size = 80;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const o = (y * size + x) * 4; if (y >= 60) from.data.set([0x20, 0x80, 0x30, 255], o); else if (x < 38 || x >= 42 || y < 38 || y >= 42) from.data.fill(0, o, o + 4); }
  const row = (settings, y = 40) => { const { canvas, shutter } = open(from, { ground: null, ...settings }); shutter.draw({ dx: 60 }); return Array.from({ length: size }, (_, x) => canvas.at(x, y)); };
  const a = row({ alpha: true }).map((p) => p[3] / 255), most = Math.max(...a), sum = a.reduce((p, q) => p + q);
  assert.ok(most < 0.12, `4 pixels over 60 are 7 in 100 of them each: ${most}`); assert.ok(Math.abs(sum - 4) < 0.8, `${sum} pixels of ink, there were 4`);
  assert.ok(a.filter((v) => v > 0.03).length > 50); assert.equal(a[2], 0);
  const [r, g, b] = row({ alpha: true })[40]; assert.ok(r > 230 && Math.abs(g - 0xc0) < 40 && b < 110, `${r}, ${g}, ${b}`);
  assert.deepEqual(row({ alpha: true }, 70).map((p) => p[3]).filter((v) => v < 250), [], "the ground runs to both edges, and so does its smear");
  const bar = Math.max(...row({}).map((p) => p[3])); assert.equal(bar, 255, "not asked for: as it was, a solid bar");
});

test("fried-shutter: a see-through picture smears to its edges as strong as in its middle, and a little more speed changes it a little", () => {
  const size = 80, smear = (from, dx, dy) => { const { canvas, shutter } = open(from, { ground: null, alpha: true }); shutter.draw({ dx, dy }); return canvas; };
  const flat = picture({ ink: 0xe5705a }); for (let i = 0; i < size * size; i++) flat.data.set([0xe5, 0x70, 0x5a, 255], i * 4);
  for (const [dx, dy] of [[30, 0], [23.7, 0], [-22, -34], [40.3, 21.9], [90, 12]]) {
    const c = smear(flat, dx, dy); let far = 0;
    for (let i = 0; i < size * size; i++) for (const [q, v] of [0xe5, 0x70, 0x5a, 255].entries()) far = Math.max(far, Math.abs(c.data[i * 4 + q] - v));
    assert.ok(far <= 12, `one colour all over, run by ${dx}, ${dy}, comes out as that colour: ${far} off`);
  }
  const posts = picture({ ink: 0xffffff }); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) posts.data.fill(x % 16 < 3 ? 255 : 0, (y * size + x) * 4, (y * size + x) * 4 + 4);
  for (const dx of [5, 12, 30]) { const a = smear(posts, dx, 0).data, b = smear(posts, dx * 1.02, 0).data, most = a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0); assert.ok(most <= 14, `run by ${dx} and by a fiftieth more: ${most} of 255 apart`); }
});

test("fried-shutter: a see-through picture that nobody said was one is told of, once; a full one never", (t) => {
  const said = t.mock.method(console, "warn", () => {});
  const go = ({ see, way, ...settings }) => { said.mock.resetCalls(); const from = picture(), canvas = fake(), pen = canvas.getContext(); from.getContext().getContextAttributes = () => way; if (see) from.data.fill(0, 0, 80 * 40 * 4);
    canvas.ownerDocument.createElement = () => { const c = fake(); c.getContext().getImageData = () => ({ data: c.data }); return c; }; void pen;
    const s = createShutter({ canvas, from, ...settings }); s.draw({ dx: 30 }); s.draw({ dx: 30 }); return said.mock.callCount(); };
  assert.equal(go({ see: true, way: { alpha: true } }), 1); assert.match(String(said.mock.calls[0].arguments[0]), /alpha: true/);
  assert.equal(go({ see: false, way: { alpha: true } }), 0); assert.equal(go({ see: true, way: { alpha: true }, alpha: true }), 0); assert.equal(go({ see: true, way: { alpha: true }, ground: DARK }), 0);
  assert.equal(go({ see: true, way: undefined }), 0, "a browser that can't say isn't asked again");
});

test("fried-shutter: clear along the way ahead, all smear beside it, and words stay", () => {
  const { canvas, shutter } = open(picture(), { clear: 8, full: 30 }), alpha = (x, y) => canvas.at(x, y)[3];
  shutter.draw({ dy: 30, at: [30, 40], keep: [[60, 10, 12, 6]] });
  for (const y of [1, 40, 78]) { assert.equal(alpha(30, y), 0); assert.ok(alpha(23, y) < 12 && alpha(37, y) < 12); assert.equal(alpha(76, y), 255); assert.ok(alpha(45, y) > 40 && alpha(45, y) < alpha(52, y)); }
  assert.equal(alpha(64, 12), 0); assert.equal(alpha(64, 20), 255);
  shutter.middle = 0.2; shutter.draw({ dy: 30, at: [30, 40] }); assert.ok(Math.abs(alpha(30, 40) - 51) <= 2, "as much of it as asked for in the middle");
  shutter.set({ clear: 0, full: 0 }).draw({ dy: 30 }); assert.equal(alpha(30, 40), 255);
  shutter.set({ clear: 30, full: 10 }).draw({ dy: 30 }); assert.equal(alpha(40, 40), 51, "full nearer than clear does no harm");
});

test("fried-shutter: it comes in little by little, and a long smear takes hardly more work than a short one", () => {
  const { canvas, shutter } = open(picture()), alpha = [1.6, 2, 2.6, 3.2, 4, 30].map((dx) => { shutter.draw({ dx }); return canvas.at(40, 40)[3]; });
  for (let i = 1; i < 5; i++) assert.ok(alpha[i] > alpha[i - 1], alpha.join()); assert.ok(alpha[0] < 40); assert.deepEqual(alpha.slice(4), [255, 255]);
  const work = (dx, s = {}) => { const o = open(picture(), s); let half = null; o.canvas.ownerDocument.createElement = () => (half = fake()); o.shutter.draw({ dx }); return o.canvas.calls + half.calls; };
  assert.ok(work(20) <= 16 && work(240) <= 20 && work(5000) <= 20, `${work(20)}, ${work(240)}, ${work(5000)}`); assert.ok(work(240, { moments: 9 }) < work(240));
});

test("fried-shutter: the same on a sharp screen, and it follows a picture that changes size", () => {
  const at = [1, 2, 3].map((dpr) => { const { canvas, shutter } = open(picture({ dpr, ink: 0xc0a060 }), { fine: 0.5 }); shutter.draw({ dx: 30 }); assert.deepEqual([canvas.width, canvas.height], [40, 40]); return [canvas.at(20, 20)[0], canvas.at(25, 20)[0], canvas.at(20, 30)[0]]; });
  for (const a of at) a.forEach((v, i) => assert.ok(Math.abs(v - at[0][i]) <= 3, JSON.stringify(at)));
  const from = picture({ dpr: 2 }), { canvas, shutter } = open(from, { fine: 5 }); shutter.draw({ dx: 30 });
  assert.equal(canvas.width, 160, "never finer than the picture"); assert.equal(canvas.style.width, "80px");
  from.width = 90; from.height = 50; from.style.width = "45px"; from.style.height = "25px"; assert.equal(shutter.draw({ dx: 30 }), true);
  assert.deepEqual([canvas.width, canvas.height, canvas.style.width, canvas.style.height], [90, 50, "45px", "25px"]);
  from.width = 0; assert.equal(shutter.draw({ dx: 30 }), false, "an empty picture has no smear"); assert.equal(canvas.style.visibility, "hidden");
});

test("fried-shutter: a slip in its two canvases is said at once, and no other module knows of it", () => {
  assert.throws(() => createShutter({ canvas: null, from: fake() }), /canvas must be a <canvas> element, and got null/); assert.throws(() => createShutter({ canvas: fake(), from: "#game" }), /from must be a <canvas>/);
  for (const f of ["../fried.js", ...readdirSync(new URL("../addons", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "fried-shutter.js").map((f) => "../addons/" + f)]) assert.ok(!/from "[^"]*fried-shutter/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  assert.ok(!/^import /m.test(readFileSync(new URL("../addons/fried-shutter.js", import.meta.url), "utf8")));
});

// The example's page, with canvases that take everything and draw nothing.
function page(w, h, options = {}) {
  const context = new Proxy({ measureText: () => ({ width: 8 }), createLinearGradient: () => ({ addColorStop() {} }), createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const make = () => { const style = {}; return { style, width: 0, height: 0, setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {}, getContext: () => context, getBoundingClientRect: () => ({ left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width: parseFloat(style.width), height: parseFloat(style.height) }) }; };
  const canvas = make(), car = make(), over = make(), smear = Object.assign(make(), { ownerDocument: { createElement: make } });
  let ms = 0;
  const app = createApp({ canvas, smear, car, over, size: () => ({ w, h, dpr: 1 }), loopOptions: { raf: () => 0, caf: () => {} }, rendererOptions: { fonts: null, makeCanvas: make }, ...options });
  const mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < s * 20; i++) app.loop.tick((ms += 50)); };
  const press = (name) => { const p = findText(app.hud, name); assert.ok(p, `"${name}" is on the screen:\n${gridText(app.hud)}`); const r = over.getBoundingClientRect(); mouse.click([r.left + ((p.x + 1.5) * r.width) / app.hud.cols, r.top + ((p.y + 0.5) * r.height) / app.hud.rows]); run(0.1); };
  return { app, canvas, smear, car, over, run, press };
}

for (const [w, h] of [[280, 600], [360, 740], [390, 844], [800, 360]]) test(`shutter page at ${w} x ${h}: every button works, and all of it fits`, () => {
  const { app, canvas, smear, car, over, run, press } = page(w, h), { scene, shutter } = app;
  run(1);
  assert.ok(parseFloat(over.style.width) <= w && parseFloat(over.style.height) <= h, "nothing wider or taller than the screen");
  assert.ok((3 * parseFloat(over.style.height)) / app.hud.rows >= 40, "a finger finds the buttons");
  for (const word of ["off", "short", "long", "slower", "faster", "140 km/h"]) assert.ok(gridText(app.hud).includes(word), word);
  assert.ok(shutter.shown, "it starts blurred"); for (const s of ["left", "top", "width", "height", "clipPath"]) for (const c of [smear, car]) assert.equal(c.style[s], canvas.style[s], `the smear and the car lie on the street: ${s}`);
  assert.equal(app.open, 0.03, "with the short one");
  press("off"); assert.equal(app.open, 0); assert.equal(shutter.shown, false); press("long"); assert.equal(app.open, 0.06); assert.ok(shutter.shown); press("short"); assert.equal(app.open, SHUTTERS[0].open);
  const before = scene.far; run(1); assert.ok(Math.abs(scene.far - before - 140 / 3.6) < 3, "39 metres a second");
  for (const _ of SPEEDS) press("faster"); assert.equal(app.speed, 220); run(0.2); assert.ok(shutter.shown);
  for (const _ of SPEEDS) press("slower"); assert.equal(app.speed, 5); assert.equal(shutter.shown, false, "sharp at walking pace");
  const [x, y] = scene.at; assert.ok(x > 0 && y > 0 && x < app.grid.cols && y < app.grid.rows, "the clear way goes through the picture"); assert.ok(scene.back[1] > 0, "the street comes down the screen");
});

test("shutter page: with motion turned down it waits for a tap, sharp", () => {
  const { app, run, press } = page(360, 740, { still: true });
  run(1); assert.equal(app.scene.far, 40); assert.equal(app.shutter.shown, false); assert.ok(gridText(app.hud).includes("Tap a button"));
  press("faster"); run(1); assert.ok(app.scene.far > 45); assert.ok(app.shutter.shown);
});

test("shutter page: longer the faster it goes, none at walking pace, and the clear part closes in", () => {
  const s = [5, 60, 100, 140, 220].map((kmh) => atSpeed(kmh / 3.6, 0.03)), run = s.map((a, i) => a.open * [5, 60, 100, 140, 220][i] / 3.6);
  assert.equal(run[0], 0); for (let i = 1; i < 5; i++) { assert.ok(run[i] > run[i - 1]); assert.ok(s[i].clear <= s[i - 1].clear && s[i].full <= s[i - 1].full && s[i].middle >= s[i - 1].middle && s[i].clear < s[i].full); }
  assert.ok(Math.abs(run[4] - 4.58) < 0.01, "4.6 metres at 220 km/h");
});
