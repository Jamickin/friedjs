// What a second look at the character-grid add-ons found (26 Dec 2026). Each
// of these failed, or could not be done, before its fix.
import test from "node:test";
import assert from "node:assert/strict";
import { installMiniDom } from "./helpers/mini-dom.js";
import { createGrid, createGridRenderer, cellsOf } from "../addons/fried-grid.js";
import { createGridUi, wrapText } from "../addons/fried-grid-ui.js";
import { createPointer } from "../addons/fried-pointer.js";
import { createLoop } from "../addons/fried-loop.js";
import { createLook, RAMPS } from "../addons/fried-look.js";
import { createMouse, findText, gridText, watchErrors } from "../addons/fried-probe.js";

// A canvas that writes down what is done to it.
function fakeCanvas(name, log, events = {}) {
  const ctx = new Proxy({ font: "10px x" }, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === "measureText") return (s) => ({ width: s === "火" ? 40 : 10 });
      return (...a) => { log.push({ on: name, call: k, a, font: t.font }); };
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { name, width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener: (k, fn) => { events[k] = fn; }, removeEventListener: (k) => { delete events[k]; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 80 }) };
}
function made(opts = {}) {
  const log = [], events = {}, fonts = { addEventListener(k, fn) { this[k] = fn; }, removeEventListener(k) { delete this[k]; } };
  const r = createGridRenderer({ canvas: fakeCanvas("screen", log, events), makeCanvas: () => fakeCanvas("made", log), fonts, ...opts });
  return { r, log, events, fonts, on: (name, call) => log.filter((e) => e.on === name && e.call === call) };
}

test("fried-grid: an accent typed apart from its letter shares its cell; what has no width takes none", () => {
  assert.deepEqual(cellsOf("e\u0301a\u200bb\u00ad❤\ufe0f"), ["é", "a", "b", "❤"]);
  const g = createGrid(12, 1);
  g.put(0, 0, "cafe\u0301 x", 1);
  assert.equal(gridText(g), "café x");
  assert.deepEqual(findText(g, "e\u0301 x"), { x: 3, y: 0 });
  assert.equal(wrapText("cafe\u0301 cre\u0300me", 5).length, 2, "five cells hold crème, however it is typed");
  const ui = createGridUi(), text = "cafe\u0301 Moria";
  ui.begin(g, { x: -1, y: -1 });
  ui.marks("m", 0, 0, text, [{ x: 6, len: 5 }]);          // (counted in characters, the accent among them)
  ui.end();
  assert.equal(gridText(g), "café Moria");
  assert.equal(g.fg[5], ui.theme.accent);
  assert.equal(g.fg[3], ui.theme.ink);
});

test("fried-grid: a glyph wider than its cell is drawn smaller, to fit it", () => {
  const { r, on } = made(), g = createGrid(10, 2);
  r.resize(10, 2, 200, 80, 1);
  g.put(0, 0, "A火", 0xffffff);
  r.draw(g);
  const px = on("made", "fillText").map((e) => [e.a[0], parseInt(e.font.split(" ")[1])]);
  assert.equal(px[0][0], "A");
  assert.ok(px[1][1] < px[0][1] * 0.6, "the wide one is about half the size: " + JSON.stringify(px));
});

test("fried-grid: a frame paints paper a run at a time, and fills the atlas before it draws from it", () => {
  const { r, log, on } = made(), g = createGrid(10, 2).clear(" ", 0, 0x101010);
  r.resize(10, 2, 200, 80, 1);
  g.put(0, 0, "abcdef", 0xffffff); g.put(0, 1, "ghijkl", 0xffffff);
  r.draw(g);
  assert.equal(on("screen", "fillRect").length, 2, "one call a row, not one a cell");
  const first = log.findIndex((e) => e.on === "screen" && e.call === "drawImage"), last = log.findLastIndex((e) => e.on === "made" && e.call === "fillText");
  assert.ok(last < first, "every new glyph is drawn before any is copied");
  assert.equal(on("screen", "drawImage").length, 12);
});

test("fried-grid: a border's lines reach the edges of their cells", () => {
  const { r, on } = made(), g = createGrid(10, 2);
  r.resize(10, 2, 200, 80, 1);                       // cells of 20 by 40
  g.put(0, 0, "│─▂", 0xffffff);
  r.draw(g);
  assert.equal(on("made", "fillText").length, 0, "drawn as shapes, whatever the font has");
  const lines = on("made", "fillRect").map((e) => e.a), upright = lines.filter((a) => a[0] < 20);
  assert.deepEqual([Math.min(...upright.map((a) => a[1])), upright.reduce((n, a) => n + a[3], 0)], [0, 40], "top to bottom, with no gap");
  assert.ok(lines.some((a) => a[0] === 20 && a[2] === 20), "the level line runs the whole width");
  assert.ok(lines.some((a) => a[0] === 40 && a[1] === 30 && a[3] === 10), "a quarter block stands on the cell's floor");
});

test("fried-grid: a box's round corners begin just where the lines beside them end", () => {
  for (const [w, h] of [[15, 32], [8, 16], [9, 18], [22, 46], [5, 10]]) {
    const { r, on } = made(), g = createGrid(2, 2);
    r.resize(2, 2, w * 2, h * 2, 1);
    g.put(0, 0, "─│", 0xffffff); r.draw(g);
    const [level, upright] = on("made", "fillRect").map((e) => e.a), middle = [upright[0] + upright[2] / 2 - w, level[1] + level[3] / 2];
    for (const [c, side, end] of [["╭", w, h], ["╮", 0, h], ["╰", w, 0], ["╯", 0, 0]]) {
      const { r, on } = made(), g = createGrid(2, 2);
      r.resize(2, 2, w * 2, h * 2, 1);
      g.put(0, 0, c, 0xffffff); r.draw(g);
      assert.equal(on("made", "fillText").length, 0, "not the font's own");
      assert.deepEqual(on("made", "moveTo")[0].a, [side, middle[1]], `${c} at ${w} x ${h}: on the level line`);
      assert.deepEqual(on("made", "lineTo").at(-1).a, [middle[0], end], `${c} at ${w} x ${h}: on the upright one`);
    }
  }
});

test("fried-grid: an app that draws once gets its picture back when a font arrives or the browser wiped the canvas", () => {
  const { r, on, events, fonts, log } = made(), g = createGrid(10, 2).clear("a", 0xffffff, 0);
  r.resize(10, 2, 200, 80, 1);
  fonts.loadingdone();
  assert.equal(on("screen", "drawImage").length, 0, "nothing was drawn yet: nothing to draw again");
  r.draw(g);
  g.clear("b", 0xffffff, 0);                       // (painted since, but not drawn: not shown either)
  for (const again of [() => fonts.loadingdone(), () => events.contextrestored()]) {
    log.length = 0;
    again();
    assert.equal(on("screen", "drawImage").length, 20);
    assert.deepEqual(on("made", "fillText").map((e) => e.a[0]), ["a"]);
  }
  assert.equal(r.draw(g), 20, "and the next draw draws everything, as it always did");
  r.destroy();
  assert.equal(events.contextrestored, undefined);
});

test("fried-grid: a new size keeps the picture until the next draw", () => {
  const { r, on } = made();
  r.resize(10, 2, 200, 80, 1);
  assert.equal(on("screen", "drawImage").length, 0);
  r.draw(createGrid(10, 2).clear(" ", 0, 0));
  r.resize(12, 4, 120, 80, 1);                       // (cells of 10 by 20 now, half the size)
  r.resize(14, 4, 140, 80, 1);                       // and again before anything was drawn
  const kept = on("screen", "drawImage").map((e) => e.a.slice(1));
  assert.deepEqual(kept, [[0, 0, 100, 40], [0, 0, 120, 80]]);
});

test("fried-grid: what would leave a blank screen says why, once", () => {
  const seen = watchErrors({ target: null, quiet: true });
  let lines;
  try {
    const { r } = made(), g = createGrid(10, 2);
    r.draw(g);
    r.resize(12, 2, 200, 80, 1);
    r.draw(g); r.draw(g);
    r.sprites([{ x: 0, y: 0, ch: "*", color: 1 }]);
    g.put(0, 0, "hi", "#ffcc00"); g.set(1, 1, "x", "#ffcc00");
    r.resize(400, 3000, 400 * 8, 3000 * 16, 2);
  } finally { lines = seen.stop(); }
  assert.equal(lines.length, 5, lines.join("\n"));
  for (const [i, re] of [/resize/, /10 x 2 cells.*12 x 2/, /overlay/, /0xffcc00/, /iPhone/].entries()) assert.match(lines[i], re);
  assert.throws(() => createGridRenderer({ canvas: null }), /canvas must be the <canvas> element/);
  assert.throws(() => createGrid(-1, 3), /Math\.floor/);
});

test("fried-grid-ui: a button in a box that has an id is pressed", () => {
  const g = createGrid(30, 8), ui = createGridUi();
  let hits = 0;
  const frame = () => { ui.begin(g, { x: 3, y: 2, down: false }); ui.box(1, 1, 20, 6, { id: "panel" }); assert.equal(ui.hot, "panel"); if (ui.button("ok", 3, 3, "OK")) hits++; ui.end(); };
  frame(); ui.tap(3, 3); frame();
  assert.equal(hits, 1);
  assert.equal(ui.over(10, 5), true);
});

test("fried-grid-ui: a drag inside a modal leaves the list under it alone; a slider keeps a finger that strays off its row", () => {
  const g = createGrid(40, 20), ui = createGridUi();
  let off = 0, v = 0;
  const list = (p) => { ui.begin(g, p); ui.modal("m", 5, 5, 20, 6); off = ui.scroll("list", 0, 0, 40, 20, 100, { drag: true }); ui.end(); };
  list({ x: 10, y: 9, down: false }); list({ x: 10, y: 9, down: true }); list({ x: 10, y: 6, down: true });
  assert.equal(off, 0);
  const slide = (p) => { ui.begin(g, p); v = ui.slider("s", 2, 5, 22, v); ui.end(); };
  slide({ x: 3, y: 5, down: false }); slide({ x: 3, y: 5, down: true }); slide({ x: 22, y: 7, down: true });
  assert.equal(v, 1);
});

test("fried-grid-ui: a very long word is cut in one pass", () => {
  const t = performance.now(), lines = wrapText("x".repeat(200000) + " end", 40);
  assert.equal(lines.length, 5001);
  assert.equal(lines.at(-1), "end");
  assert.ok(performance.now() - t < 1500, "it took ten seconds");
});

test("fried-grid-ui: attached to a page, a text field gets a real one to type in, and widgets can be tabbed to", () => {
  const document = installMiniDom(), make = document.createElement;
  document.createElement = (tag) => Object.assign(make(tag), { style: {} });
  const proto = Object.getPrototypeOf(document.createElement("p")), plain = proto.dispatch;
  proto.append = function (...n) { for (const c of n) this.insertBefore(c, null); };
  proto.after = function (n) { this.parentNode.insertBefore(n, this.nextSibling); };
  proto.dispatch = function (type, extra) { const e = { type, target: this, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...extra }; if (this["on" + type]) this["on" + type](e); return e; };
  try {
    const canvas = document.createElement("canvas");
    canvas.ownerDocument = document; canvas.removeEventListener = () => {}; canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 200 });
    document.body.append(canvas);
    const g = createGrid(30, 10), ui = createGridUi();
    let name = "Ori", vol = 0.5, saved = 0, asked = 0;
    const frame = () => { ui.begin(g, { x: -1, y: -1, down: false }); name = ui.input("name", 1, 1, 20, name, { label: "Name", max: 6, inputMode: "text" }); if (ui.button("save", 1, 3, "[ Save ]")) saved++; vol = ui.slider("vol", 1, 5, 20, vol, { label: "Volume" }); ui.end(); };
    const off = ui.attach(canvas, () => { asked++; });
    frame();
    const host = document.body.childNodes[1], labels = () => host.childNodes.filter((e) => e.tagName === "BUTTON").map((e) => e.getAttribute("aria-label"));
    assert.deepEqual(labels(), ["Name: Ori", "[ Save ]", "Volume"]);
    // A tap opens the field at once, inside the tap's own handler: a phone opens its keyboard only then.
    ui.tap(3, 1);
    const field = document.activeElement;
    assert.equal(field.tagName, "TEXTAREA");
    assert.equal(field.value, "Ori");
    frame();
    assert.equal(ui.focus, "name");
    field.value = "Orion the pet"; field.dispatch("input"); frame();
    assert.equal(name, "Orion ", "held to max");
    assert.equal(field.value, "Orion ");
    const w = field.dispatch("keydown", { key: "w" });
    assert.ok(w.stopped && !w.prevented, "a letter is typed, and the game behind does not hear it");
    assert.equal(ui.key({ key: "w", target: field }), true, "and if the app hands it over all the same, it is not typed twice");
    frame();
    assert.equal(name, "Orion ");
    name = "app"; frame();
    assert.equal(field.value, "app", "a text the app changed is the one in the field");
    assert.ok(field.dispatch("keydown", { key: "Enter" }).prevented);
    frame();
    assert.equal(ui.focus, null);
    assert.equal(host.childNodes.includes(field), false);
    // Tab, Enter and the arrows.
    const [, save, slider] = host.childNodes;
    save.focus(); frame();
    assert.equal(ui.hot, "save");
    save.dispatch("click", { detail: 0 }); frame();
    assert.equal(saved, 1);
    slider.focus(); slider.dispatch("keydown", { key: "ArrowUp" }); frame();
    assert.ok(Math.abs(vol - 0.55) < 1e-9);
    assert.equal(slider.getAttribute("aria-valuenow"), "55");
    assert.ok(asked >= 5);
    off();
    assert.equal(document.body.childNodes.length, 1);
    frame();
  } finally { proto.dispatch = plain; delete proto.append; delete proto.after; delete globalThis.document; }
});

const pointer = (opts = {}) => {
  const said = [], say = (n) => (p, a) => said.push(typeof a === "number" ? `${n} ${p.x},${p.y} ${a.toFixed(2)}` : n);
  const ptr = createPointer({ setTimer: () => 0, clearTimer() {}, onDown: say("down"), onUp: say("up"), onTap: say("tap"), onDragStart: say("start"), onDragEnd: say("end"), ...opts });
  return { said, ptr, say };
};

test("fried-pointer: a palm that lands while a pen draws leaves its line alone", () => {
  const { said, ptr } = pointer(), pen = createMouse(ptr.props, { type: "pen", id: 1 });
  pen.down(0, [10, 10]).move([40, 10]);
  ptr.props.onpointerdown({ pointerId: 9, pointerType: "touch", isPrimary: true, button: 0, buttons: 1, clientX: 90, clientY: 90 });
  pen.move([60, 10]).up();
  assert.deepEqual(said, ["down", "start", "end", "up"]);
});

test("fried-pointer: a press whose release went elsewhere ends at the next move with no button down", () => {
  const { said, ptr } = pointer(), mouse = createMouse(ptr.props);
  mouse.down(0, [10, 10]).move([40, 10]);
  createMouse(ptr.props).move([50, 10]);                    // the same mouse, let go while a dialog was up
  assert.deepEqual(said, ["down", "start", "end", "up"]);
  assert.equal(ptr.presses.size, 0);
});

test("fried-pointer: two fingers pinch, for an app that asks; the one left over does nothing until it lifts", () => {
  const { said, ptr } = pointer({ onPinch: (p, by) => said.push(`pinch ${p.x},${p.y} ${by.toFixed(2)}`) });
  const a = createMouse(ptr.props, { type: "touch", id: 1 }), b = createMouse(ptr.props, { type: "touch", id: 2 });
  a.down(0, [100, 100]); b.down(0, [200, 100]);
  b.move([250, 100]); a.move([50, 100]);
  b.up(); a.move([10, 10]).up();
  a.click([5, 5]);
  assert.deepEqual(said, ["down", "up", "pinch 175,100 1.50", "pinch 150,100 1.33", "down", "tap", "up"]);
});

test("fried-pointer: the click after a finger's tap does not press what the tap opened", () => {
  const heard = new Map(), win = { addEventListener: (k, fn) => heard.set(k, fn), removeEventListener: (k) => heard.delete(k) };
  const inside = {}, el = { ownerDocument: { defaultView: win }, contains: (n) => n === inside };
  const { ptr } = pointer(), finger = createMouse(ptr.props, { type: "touch", target: el });
  const click = (target, detail = 1) => { const e = { type: "click", target, detail, dropped: false, preventDefault() {}, stopPropagation() { e.dropped = true; } }; if (heard.has("click")) heard.get("click")(e); return e.dropped; };
  finger.click([5, 5]);
  assert.equal(click({}), true);
  assert.equal(click({}), false, "only that one");
  finger.click([5, 5]);
  assert.equal(click(inside), false, "its own click is still its own");
  finger.click([5, 5]);
  assert.equal(click({}, 0), false, "a button pressed from the keyboard is no such click");
  createMouse(ptr.props, { target: el }).click([5, 5]);
  heard.get("pointerdown")?.({ type: "pointerdown" });
  assert.equal(click({}), false);
});

test("fried-loop: a step that would never end or never run is refused", () => {
  for (const step of [0, NaN, -1, null]) assert.throws(() => createLoop({ step }), /1 \/ 60/);
});

test("fried-probe: a finger is nowhere until it is down, and leaves when it lifts", () => {
  const finger = createMouse({}, { type: "touch" });
  finger.move([5, 5]).click([9, 9]);
  assert.deepEqual(finger.log, ["pointerdown:0/1", "pointerup:0/0", "pointerleave/0"]);
});

test("fried-look: a ramp that isn't there is named", () => {
  assert.throws(() => createLook().bare(RAMPS.wooden, 0xffffff, 0.5), /RAMPS: plain, wood/);
});

test("fried-grid-ui: a box with an id keeps the taps on it from what is under it, not from what is in it", () => {
  const g = createGrid(30, 8), ui = createGridUi();
  let map = 0, ok = 0;
  const frame = () => { ui.begin(g, { x: -1, y: -1 }); ui.box(1, 1, 20, 6, { id: "panel" }); if (ui.button("ok", 3, 3, "OK")) ok++; if (ui.region("map", 0, 0, 30, 8).clicked) map++; ui.end(); };
  frame(); ui.tap(10, 5); frame(); ui.tap(3, 3); frame(); ui.tap(25, 5); frame();
  assert.deepEqual([map, ok], [1, 1]);
});

test("fried-grid: what drew before still draws: rows that aren't whole, a list of characters, a colour as a number in text", () => {
  const g = createGrid(8, 24.53);
  g.put(0, 3, ["a", "b"], 1); g.put(0, 0, "a", /** @type {any} */ ("0xffcc00"));
  assert.deepEqual([g.ch[24], g.ch[25], g.fg[0]], [97, 98, 0xffcc00]);
});
