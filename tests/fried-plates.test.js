// fried-plates: worked metal under the words of a UI, and who wears it (fried-grid-ui, fried-panel, fried-front).
import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, mixColor, TRANSPARENT } from "../addons/fried-grid.js";
import { createGridUi, fitText } from "../addons/fried-grid-ui.js";
import { createPlates, PLATE_LOOK } from "../addons/fried-plates.js";
import { createPanel } from "../addons/fried-panel.js";
import { createFront, createFrontScreen, FRONT_LOOK } from "../addons/fried-front.js";
import { FALL_FRONT } from "../addons/fried.fall.front.js";
import { createMouse } from "../addons/fried-probe.js";
import { installMiniDom } from "./helpers/mini-dom.js";

const none = () => {};
/** A canvas that only notes what is drawn on it. */
function canvas(w = 0, h = 0) {
  const calls = [], ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, a, b) => ({ data: new Uint8ClampedArray(a * b * 4).fill(255) }), measureText: () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) }, { get: (o, k) => o[k] ?? (typeof k === "string" ? (...a) => { calls.push([k, ...a]); } : none), set: () => true });
  return { width: w, height: h, style: {}, calls, getContext: (k) => (k === "2d" ? ctx : null), addEventListener: none, removeEventListener: none, setPointerCapture: none, releasePointerCapture: none, getBoundingClientRect() { return { left: parseFloat(this.style.left) || 0, top: parseFloat(this.style.top) || 0, width: parseFloat(this.style.width) || 1, height: parseFloat(this.style.height) || 1 }; } };
}
const plates = (o = {}) => { const c = canvas(), made = []; const p = createPlates({ canvas: c, makeCanvas: () => { const q = canvas(); made.push(q); return q; }, rendererOptions: { fonts: null }, ...o }); return { c, p, made, drawn: () => c.calls.filter((k) => k[0] === "drawImage").length, forget: () => { c.calls.length = 0; } }; };
const light = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f((c >> 16) & 255) + 0.7152 * f((c >> 8) & 255) + 0.0722 * f(c & 255); }, contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("fried-plates: nothing is drawn again while nothing changed, and every button of a page is the same two or three pictures", () => {
  const { p, c, drawn, forget } = plates(), page = (chosen, hot = -1) => { p.begin(); for (let i = 0; i < 30; i++) p.plate("slim", (i % 3) * 12, Math.floor(i / 3) * 3, 7 + (i % 5), 3, i === chosen ? "on" : i === hot ? "hot" : ""); p.slider(0, 32, 30, 0.4); return p.end(); };
  p.resize(40, 34, 8, 3); assert.equal(c.width, 960); assert.equal(c.height, 34 * 48); assert.equal(c.style.width, "320px");
  assert.equal(page(3), true); assert.ok(drawn() >= 60); const kept = p.kept; assert.ok(kept <= 5, String(kept)); forget();
  assert.equal(page(3), false); assert.equal(c.calls.length, 0);
  assert.equal(page(4), true); assert.equal(p.kept, kept, "another one chosen: nothing new to carve"); page(4, 7); assert.equal(p.kept, kept + 1);
  p.resize(40, 34, 8, 2); page(3); assert.equal(c.width, 640); p.destroy();
});

test("fried-plates: two buttons side by side never touch, and nothing is drawn past a plate's box", () => {
  for (const ratio of [1, 1.5, 2, 2.625, 3]) { const { p, c } = plates(), px = Math.round(8 * ratio); p.resize(40, 10, px / ratio, ratio); p.begin(); p.plate("slim", 0, 0, 5, 3); p.plate("slim", 5, 0, 5, 3); p.plate("slim", 0, 3, 5, 3); p.end();
    const boxes = c.calls.filter((k) => k[0] === "drawImage").map((k) => k.slice(-4)), from = (x, y) => boxes.filter((b) => b[0] >= x * px && b[0] < (x + 5) * px && b[1] >= y * px * 2 && b[1] < (y + 3) * px * 2), ends = (list) => [Math.min(...list.map((b) => b[0])), Math.max(...list.map((b) => b[0] + b[2])), Math.min(...list.map((b) => b[1])), Math.max(...list.map((b) => b[1] + b[3]))];
    const a = ends(from(0, 0)), b = ends(from(5, 0)), d = ends(from(0, 3)); assert.ok(b[0] - a[1] >= 2, `${ratio}: ${a} ${b}`); assert.ok(d[2] - a[3] >= 2, `${ratio}: ${a} ${d}`); assert.ok(a[0] >= 0 && b[1] <= 10 * px); }
});

test("fried-plates: the words on a button that isn't chosen are as easy to read as on fried's plain ones", () => {
  const { p } = plates(), plain = createGridUi().theme, L = PLATE_LOOK; assert.ok(contrast(p.ink(""), L.ground) >= contrast(plain.ink, plain.ground)); assert.ok(contrast(p.ink("on"), L.pressed) >= 7); assert.ok(contrast(p.ink("off"), L.ground) >= 3);
  assert.notEqual(p.ink("off"), p.ink("")); assert.notEqual(p.ink("hot"), p.ink("")); assert.equal(FRONT_LOOK, PLATE_LOOK); assert.equal(plates({ look: { ink: 0xffffff } }).p.ink("hot"), 0xffffff);
});

test("fried-grid-ui: a skin draws the boxes, and a button says what it is", () => {
  const g = createGrid(40, 12), ui = createGridUi(), seen = []; ui.skin = { plate: (...a) => seen.push(["plate", ...a]), slider: (...a) => seen.push(["slider", ...a]), ink: (s) => (s ? 0xffffff : 0x999999) };
  const draw = (pointer = { x: -1, y: -1, down: false }) => { seen.length = 0; g.clear(32, 0, TRANSPARENT); ui.begin(g, pointer); const out = [ui.button("a", 0, 0, "go", { w: 8, h: 3, box: true }), ui.button("b", 10, 0, "on", { w: 8, h: 3, box: true, on: true }), ui.button("c", 20, 0, "no", { w: 8, h: 3, box: true, off: true })]; ui.box(0, 4, 10, 4); ui.slider("s", 0, 9, 20, 0.5, { mark: 0.2 }); ui.end(); return out; };
  draw(); assert.deepEqual(seen.map((s) => [s[0], s[1], s[6]]), [["plate", "slim", ""], ["plate", "slim", "on"], ["plate", "slim", "off"], ["plate", "panel", undefined], ["slider", 0, undefined]]); assert.equal(seen[4][5].mark, 0.2);
  draw({ x: 2, y: 1, down: false }); assert.equal(seen[0][6], "hot"); ui.tap(2, 1); assert.deepEqual(draw(), [true, false, false]); ui.tap(22, 1); assert.deepEqual(draw(), [false, false, false], "one that is off can't be pressed");
  assert.ok(!String.fromCodePoint(...Array.from(g.ch, (k) => k || 32)).includes("┌")); ui.skin = null; draw(); assert.equal(seen.length, 0); assert.ok(String.fromCodePoint(...Array.from(g.ch, (k) => k || 32)).includes("┌"));
});

test("fried-grid-ui: words too long for their button are cut with a sign, and only then", () => {
  assert.equal(fitText("how smoothly", 12), "how smoothly"); assert.equal(fitText("how smoothly", 11), "how smooth…"); assert.equal(fitText("how smoothly", 5), "how…"); assert.equal(fitText("how", 1), "h"); assert.equal(fitText("how", 0), ""); assert.equal(fitText(42, 5), "42");
  const g = createGrid(20, 3), ui = createGridUi(); ui.begin(g); ui.button("a", 0, 0, "how smoothly", { w: 8, h: 3, box: true }); ui.end(); assert.ok(String.fromCodePoint(...Array.from(g.ch.subarray(20, 40), (k) => k || 32)).startsWith("│how sm…   "));
});

/** A panel on a page of its own. */
function tester(o = {}) {
  const doc = installMiniDom(), proto = Object.getPrototypeOf(Object.getPrototypeOf(doc.body)); proto.removeEventListener = none; proto.after = function (n) { this.parentNode.insertBefore(n, this.nextSibling); }; doc.removeEventListener = none; globalThis.window = { addEventListener: none, removeEventListener: none };
  const all = [], make = () => { const c = doc.createElement("canvas"), f = canvas(); Object.assign(c, { width: 0, height: 0, getContext: f.getContext, calls: f.calls, ownerDocument: doc, setPointerCapture: none, releasePointerCapture: none }); c.getBoundingClientRect = f.getBoundingClientRect; all.push(c); return c; };
  let ms = 0, wind = 3, made = 0; const panel = createPanel({ name: "Lab", plates: (q) => { made++; return createPlates(q); }, size: () => ({ w: 360, h: 657, dpr: 3 }), clock: () => ms, raf: () => 1, caf: none, wait: null, makeCanvas: make, rendererOptions: { fonts: null, makeCanvas: make }, groups: { A: [{ slider: "Wind", min: 0, max: 9, get: () => wind, set: (v) => { wind = v; } }] }, ...o });
  return { panel, all, doc, get made() { return made; }, get wind() { return wind; }, step: () => { ms += 16; }, text: () => String.fromCodePoint(...Array.from(panel.grid.ch, (k) => k || 32)), tap(words) { const t = this.text(), i = t.indexOf(words), c = panel.grid.cols; assert.ok(i >= 0, words); const r = panel.canvas.getBoundingClientRect(); createMouse(panel.pointer.props, { target: panel.canvas, type: "touch" }).click([(((i % c) + 0.5) * r.width) / c, ((Math.floor(i / c) + 0.5) * r.height) / panel.grid.rows]); } };
}

test("fried-panel: the ornate look starts off, goes on and off while the panel is open, and is carved once", () => {
  const t = tester(), { panel } = t; panel.open(); panel.draw(); assert.equal(panel.ornate, false); assert.equal(t.made, 0); assert.ok(t.text().includes("┌")); const ground = panel.theme.ground, words = t.text().replace(/[^a-z]/gi, "");
  panel.ornate = true; assert.equal(panel.shown, "open"); assert.equal(t.made, 1); assert.ok(!t.text().includes("┌")); assert.equal(panel.theme.ground, TRANSPARENT); assert.equal(t.text().replace(/[^a-z]/gi, ""), words, "the same words in both");
  panel.close(); assert.equal(panel.shown, "no"); panel.open(); panel.draw(); assert.equal(t.made, 1, "opened again, nothing is carved again"); panel.ornate = true; assert.equal(t.made, 1);
  panel.ornate = false; panel.draw(); assert.equal(panel.theme.ground, ground); assert.ok(t.text().includes("┌")); panel.close(); panel.ornate = true; assert.equal(panel.shown, "no"); panel.open(); assert.ok(!t.text().includes("┌")); panel.remove(); assert.equal(panel.shown, "no"); assert.equal(panel.ornate, false);
});

test("fried-panel: the look needs the metal, and says so; its two top buttons stand apart", () => {
  assert.throws(() => tester({ plates: null, ornate: true }), /plates: createPlates, from fried-plates\.js/); const p = tester({ plates: null }).panel; p.open(); assert.throws(() => { p.ornate = true; }, /createPlates/); assert.equal(p.shown, "open"); p.remove();
  const seen = [], t = tester({ ornate: true, plates: (q) => { const real = createPlates(q); return { ...real, get look() { return real.look; }, plate: (...a) => { seen.push(a); real.plate(...a); } }; } }); t.panel.open(); t.panel.draw();
  const [l, r] = [...new Map(seen.filter((a) => a[2] === 0).map((a) => [a[1], a])).values()].sort((a, b) => a[1] - b[1]); assert.ok(r && r[1] - (l[1] + l[3]) >= 1, JSON.stringify([l, r])); t.tap("▾"); assert.equal(t.panel.shown, "line"); t.panel.remove();
});

test("fried-front: the ornate look on and off: the same words, the same places, and every slider where the finger is", () => {
  const sheets = { picture: canvas(), metal: canvas(), words: canvas() }, front = createFront(FALL_FRONT); let ms = 0; const s = createFrontScreen({ front, ...sheets, size: () => ({ w: 360, h: 640, dpr: 2 }), clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: () => canvas() } }), run = (n) => { for (let i = 0; i < n; i++) s.loop.tick((ms += 1000 / 60)); }, words = () => String.fromCodePoint(...Array.from(s.hud.ch, (k) => k || 32)); run(6);
  assert.equal(s.ornate, false); const before = words(), box = JSON.stringify(s.box), plain = s.plate; s.ornate = true; run(6); assert.equal(s.ornate, true); assert.equal(words(), before); assert.equal(JSON.stringify(s.box), box); assert.equal(s.plate, plain);
  const mouse = createMouse(s.ptr.props, { target: sheets.words, type: "touch" }), c = s.box.list.find((q) => q.s?.id === "bounce"), at = (x) => { const r = sheets.words.getBoundingClientRect(); return [r.left + (x * r.width) / s.hud.cols, r.top + ((c.y + 1.5) * r.height) / s.hud.rows]; };
  for (const v of [0.25, 0.5, 0.75]) { mouse.drag([at(c.x + 3), at(c.x + 2 + v * (c.w - 4))]); run(2); assert.ok(Math.abs(front.values.bounce - v) < 0.03, `${v}: ${front.values.bounce}`); }
  mouse.click(at(s.box.head.x + 3).map((q, i) => (i ? sheets.words.getBoundingClientRect().top + 1.5 * (sheets.words.getBoundingClientRect().height / s.hud.rows) : q))); run(3); assert.equal(s.over, "versions"); s.ornate = false; run(3); assert.equal(s.over, "versions"); s.remove();
});
