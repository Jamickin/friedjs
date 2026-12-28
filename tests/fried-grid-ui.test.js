import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, createGridRenderer, TRANSPARENT } from "../addons/fried-grid.js";
import { BOX_PLAIN, createGridUi, wrapText } from "../addons/fried-grid-ui.js";

const row = (g, y, x0 = 0, x1 = g.cols) => String.fromCodePoint(...g.ch.slice(y * g.cols + x0, y * g.cols + x1));

test("fried-grid-ui: wrapText breaks on words, keeps newlines, splits a word too long to fit", () => {
  assert.deepEqual(wrapText("a ring of chalk on the wood", 10), ["a ring of", "chalk on", "the wood"]);
  assert.deepEqual(wrapText("one\ntwo", 10), ["one", "two"]);
  assert.deepEqual(wrapText("abcdefghij", 4), ["abcd", "efgh", "ij"]);
  assert.deepEqual(wrapText("", 4), [""]);
});

test("fried-grid-ui: a box draws its border and title; a button reports a click once", () => {
  const g = createGrid(30, 8).clear(" ", 0, 0), ui = createGridUi();
  const frame = (ptr) => { ui.begin(g, ptr); ui.box(1, 1, 20, 5, { title: "Menu" }); const c = ui.button("ok", 3, 3, "Back to the desk"); ui.end(); return c; };
  assert.equal(frame({ x: 0, y: 0, down: false }), false);
  assert.equal(row(g, 1, 1, 21), "┌─ Menu ───────────┐");
  assert.equal(row(g, 3, 3, 19), "Back to the desk");
  assert.equal(ui.over(5, 3), true, "the box is part of the UI");
  assert.equal(ui.over(25, 7), false);
  ui.tap(5, 3);
  assert.equal(frame({ x: 5, y: 3, down: false }), true);
  assert.equal(frame({ x: 5, y: 3, down: false }), false, "the tap is used up");
  assert.equal(ui.hot, "ok");
  assert.equal(g.fg[3 * 30 + 3], ui.theme.accent, "hovered: drawn in the accent");
});

test("fried-grid-ui: a menu row tells which side of its value was clicked", () => {
  const g = createGrid(40, 3).clear(), ui = createGridUi();
  const frame = (x) => { ui.begin(g, { x, y: 1, down: false }); const r = ui.row("look", 0, 1, 40, "Look", "‹ Woodcut ›"); ui.end(); return r; };
  frame(5);
  assert.ok(row(g, 1).includes("Look") && row(g, 1).includes("‹ Woodcut ›"));
  ui.tap(5, 1); assert.equal(frame(5), 1, "anywhere on the row: forward");
  ui.tap(29, 1); assert.equal(frame(29), -1, "on the left arrow: back");
  ui.tap(38, 1); assert.equal(frame(38), 1);
});

test("fried-grid-ui: a slider follows a click and the wheel", () => {
  const g = createGrid(30, 2).clear(), ui = createGridUi();
  let v = 0.5;
  const frame = (ptr) => { ui.begin(g, ptr); v = ui.slider("vol", 2, 0, 22, v); ui.end(); };
  frame({ x: 0, y: 1, down: false });
  assert.equal(row(g, 0, 2, 24), "[==========----------]");
  ui.tap(22, 0); frame({ x: 22, y: 0, down: false });
  assert.ok(v > 0.95, String(v));
  ui.wheel(10, 0, 100); frame({ x: 10, y: 0, down: false });
  assert.ok(Math.abs(v - 0.95) < 1e-9);
});

test("fried-grid-ui: a scroll window keeps its place, follows the wheel, and can stick to the end", () => {
  const g = createGrid(20, 6).clear(), ui = createGridUi();
  const frame = (total, opts) => { ui.begin(g, { x: 3, y: 2, down: false }); const o = ui.scroll("log", 0, 0, 20, 4, total, opts); ui.end(); return o; };
  assert.equal(frame(10, { end: true, stick: true }), 6, "starts at the end");
  assert.equal(frame(12, { end: true, stick: true }), 8, "new lines arrive: it stays at the end");
  ui.wheel(3, 2, -100); assert.equal(frame(12, { end: true, stick: true }), 6, "wheel up");
  assert.equal(frame(14, { end: true, stick: true }), 6, "scrolled up: it does not jump when more arrives");
  assert.equal(frame(3), 0, "everything fits: no offset");
});

test("fried-grid-ui: a text field takes keys only while it has the focus", () => {
  const g = createGrid(30, 4).clear(), ui = createGridUi();
  let v = "";
  const frame = () => { ui.begin(g, { x: 0, y: 0, down: false }); v = ui.input("note", 2, 1, 20, v, { placeholder: "my own notes" }); ui.end(); };
  frame();
  assert.ok(row(g, 1).includes("my own notes"));
  assert.equal(ui.key({ key: "a" }), false, "not focused: the key is the game's");
  ui.tap(4, 1); frame();
  assert.equal(ui.focus, "note");
  for (const k of ["h", "i", "!", "Backspace"]) assert.equal(ui.key({ key: k }), true);
  ui.key({ key: "c", ctrlKey: true });
  frame();
  assert.equal(v, "hi");
  ui.key({ key: "Enter" }); frame();
  assert.equal(ui.focus, null);
  ui.tap(4, 1); frame(); ui.tap(25, 3); frame();
  assert.equal(ui.focus, null, "a click elsewhere leaves the field");
});

test("fried-grid: a renderer made with alpha clears TRANSPARENT cells instead of filling them", () => {
  const calls = { fillRect: 0, clearRect: 0, drawImage: 0 };
  const ctx = new Proxy({}, { get: (t, k) => (k in calls ? () => { calls[k]++; } : () => {}), set: () => true });
  const quiet = new Proxy({}, { get: () => () => {}, set: () => true });
  const fake = (c) => () => ({ width: 0, height: 0, style: {}, getContext: () => c, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 40 }) });
  const r = createGridRenderer({ canvas: fake(ctx)(), makeCanvas: fake(quiet), alpha: true });
  r.resize(10, 2, 100, 40, 1);
  const g = createGrid(10, 2).clear(" ", 0xffffff, TRANSPARENT);
  g.set(0, 0, "a", 0xffffff, 0x000000);
  assert.equal(r.draw(g), 20);
  assert.equal(calls.clearRect, 2, "the see-through cells, a run a row");
  assert.equal(calls.fillRect, 1);
});

test("fried-grid-ui: muted widgets are drawn but feel nothing, so a modal drawn after them gets the click", () => {
  const g = createGrid(30, 8).clear(" ", 0, 0), ui = createGridUi();
  const frame = () => {
    ui.begin(g, { x: 3, y: 1, down: false });
    ui.mute(true);
    const under = ui.button("under", 2, 1, "underneath");
    ui.mute(false);
    const top = ui.button("top", 2, 1, "on top    ");
    ui.end();
    return { under, top, hot: ui.hot };
  };
  frame();
  ui.tap(3, 1);
  const r = frame();
  assert.equal(r.under, false);
  assert.equal(r.top, true);
  assert.equal(r.hot, "top");
  assert.equal(ui.over(3, 1), true);
  // begin() un-mutes: a forgotten mute(false) does not deaden the next frame
  ui.begin(g, { x: 3, y: 1, down: false }); ui.mute(true); ui.end();
  ui.tap(3, 1);
  ui.begin(g, { x: 3, y: 1, down: false });
  assert.equal(ui.button("again", 2, 1, "again"), true);
  ui.end();
});

test("fried-grid-ui: a text field with no value, a slider too narrow to draw, a field that goes away", () => {
  const g = createGrid(30, 6).clear(" ", 0, 0), ui = createGridUi();
  ui.begin(g, { x: 3, y: 1, down: false }); ui.tap(3, 1);
  assert.equal(ui.input("note", 1, 1, 12, undefined), "", "undefined is an empty field, not a crash");
  ui.end();
  assert.equal(ui.focus, "note");
  ui.begin(g, { x: 0, y: 0, down: false });
  assert.equal(ui.slider("s", 1, 3, 1, 0.5), 0.5);                            // one cell wide: nothing to drag, nothing thrown
  ui.end();                                                                   // "note" was not drawn this frame
  assert.equal(ui.focus, null, "a field no longer drawn lets go of the keyboard");
  assert.equal(ui.key({ key: "j" }), false);
});

test("fried-grid-ui: the caret follows a typed space; a region hands back its tap", () => {
  const g = createGrid(30, 4).clear(" ", 0, 0), ui = createGridUi();
  ui.begin(g, { x: 3, y: 1, down: false }); ui.tap(3, 1, 2);
  const r = ui.region("probe", 0, 0, 30, 4);
  assert.deepEqual([r.clicked, r.tap.x, r.tap.y, r.tap.button], [true, 3, 1, 2]);
  ui.end();
  ui.begin(g); ui.tap(3, 1); ui.input("f", 1, 1, 12, "hi"); ui.end();
  ui.key({ key: " " });
  ui.begin(g); const v = ui.input("f", 1, 1, 12, "hi"); ui.end();
  assert.equal(v, "hi ");
  ui.begin(g); ui.input("f", 1, 1, 12, v); ui.end();
  assert.equal(row(g, 1, 1, 5), "hi ▏", "the caret is after the space");
});

test("fried-grid-ui: a menu row's left half of its value is exactly where the value is drawn", () => {
  const g = createGrid(30, 3).clear(" ", 0, 0), ui = createGridUi();
  const click = (x) => { ui.begin(g, { x: 0, y: 0, down: false }); ui.tap(x, 1); const d = ui.row("look", 0, 1, 30, "Look", "‹ abcd ›"); ui.end(); return d; };
  click(0);
  assert.equal(row(g, 1, 21, 29), "‹ abcd ›");                                // the value is 8 cells, in columns 21..28
  assert.deepEqual([click(20), click(21), click(24), click(25), click(28)], [1, -1, -1, 1, 1]);
});

test("fried-grid-ui: buttons, rows and fields answer to the left button; a region still says which button it was", () => {
  const g = createGrid(30, 6).clear(" ", 0, 0), ui = createGridUi();
  const frame = (button) => { ui.begin(g, { x: 0, y: 0, down: false }); if (button !== undefined) ui.tap(3, 1, button); const out = { b: ui.button("b", 1, 1, "Start again"), r: ui.region("r", 0, 0, 30, 6) }; ui.end(); return out; };
  assert.equal(frame(2).b, false, "a right click does not press a button");
  assert.equal(frame(0).b, true);
  ui.begin(g); ui.tap(3, 3, 2); const reg = ui.region("pack", 0, 3, 30, 1); ui.end();
  assert.equal(reg.clicked, true); assert.equal(reg.tap.button, 2, "but a region of your own hears it, and which button");
  ui.begin(g); ui.tap(3, 2, 2); assert.equal(ui.row("row", 0, 2, 30, "Look", "‹ a ›"), 0); ui.input("f", 0, 4, 10, ""); ui.end();
  ui.begin(g); ui.tap(3, 4, 2); ui.input("f", 0, 4, 10, ""); ui.end();
  assert.equal(ui.focus, null, "nor does it put the caret in a field");
});

test("fried-grid-ui: steps rise to the setting, take a click on a step, the arrows and the wheel; drawn only, they feel nothing", () => {
  const g = createGrid(30, 4).clear(" ", 0, 0), ui = createGridUi();
  const ink = (i, on) => (on ? 0x100000 + i : 0x200000 + i);
  let v = 2;
  const frame = (ptr, opts = {}) => { ui.begin(g, ptr); v = ui.steps("lvl", 2, 1, 7, v, { ink, ...opts }); ui.end(); };
  frame({ x: -1, y: -1, down: false });
  assert.equal(row(g, 1, 2, 13), "◂ ▁▂▃▅▆▇█ ▸", "one bar a step, each taller, arrows either side");
  for (let i = 0; i < 7; i++) assert.equal(g.fg[1 * 30 + 4 + i], i <= 2 ? 0x100000 + i : 0x200000 + i, "on up to the setting, off above it: step " + i);
  ui.tap(4 + 5, 1); frame({ x: 9, y: 1, down: false });
  assert.equal(v, 5, "a click on a step chooses it");
  ui.tap(12, 1); frame({ x: 12, y: 1, down: false }); assert.equal(v, 6, "▸ goes up one");
  ui.tap(12, 1); frame({ x: 12, y: 1, down: false }); assert.equal(v, 6, "and no further than the last");
  ui.tap(2, 1); frame({ x: 2, y: 1, down: false }); assert.equal(v, 5, "◂ goes down one");
  ui.wheel(6, 1, -1); frame({ x: 6, y: 1, down: false }); assert.equal(v, 6, "wheel up: higher");
  ui.wheel(6, 1, 1); ui.wheel(6, 1, 1); frame({ x: 6, y: 1, down: false }); assert.equal(v, 4, "wheel down: lower (each turn one step)");
  ui.tap(4, 1, 2); frame({ x: 4, y: 1, down: false }); assert.equal(v, 4, "a right click does nothing");
  ui.tap(5, 1); frame({ x: 5, y: 1, down: false }, { live: false });
  assert.equal(v, 4, "drawn only: a click does nothing");
  assert.equal(row(g, 1, 2, 13), "▕ ▁▂▃▅▆▇█ ▏");
  assert.equal(ui.over(5, 1), false, "and it is not part of the UI under the pointer");
  frame({ x: -1, y: -1, down: false }, { glyphs: "abcdefg", arrows: false });
  assert.equal(row(g, 1, 2, 9), "abcdefg", "its own glyphs; no arrows");
});

test("fried-grid-ui: a tip stands over its point, inside its bounds, with a pointer at the point", () => {
  const g = createGrid(40, 10).clear(" ", 0, 0), ui = createGridUi();
  ui.begin(g, { x: -1, y: -1, down: false });
  let at = ui.tip(20, 6, 10);
  assert.deepEqual(at, { x: 15, y: 3 }, "centred over the point, three rows up");
  assert.equal(String.fromCodePoint(g.ch[4 * 40 + 20]), "▾");
  assert.equal(g.bg[3 * 40 + 15], ui.theme.ground, "its bar is filled");
  at = ui.tip(2, 1, 10, { bounds: { x: 1, y: 1, w: 30, h: 8 } });
  assert.deepEqual(at, { x: 1, y: 1 }, "kept inside the bounds at their corner");
  at = ui.tip(39, 8, 12, { rise: 2 });
  assert.deepEqual(at, { x: 28, y: 6 }, "kept inside the grid on the right");
  ui.end();
});

test("fried-grid-ui: a modal takes the clicks outside it and reports them; widgets inside it work", () => {
  const g = createGrid(40, 12).clear(), ui = createGridUi();
  let under = 0, inside = 0, away = 0;
  const frame = (open, ptr = { x: -1, y: -1, down: false }) => {
    ui.begin(g, ptr);
    if (open && ui.modal("menu", 10, 3, 20, 6).outside) away++;
    ui.scroll("list", 0, 0, 40, 12, 40);                  // a scroll region under everything, declared first
    if (ui.button("under", 1, 1, "under")) under++;
    if (open) { ui.box(10, 3, 20, 6, { title: "Menu" }); if (ui.button("in", 12, 5, "inside")) inside++; }
    ui.end();
  };
  frame(true);
  ui.tap(13, 5); frame(true, { x: 13, y: 5, down: false });
  assert.equal(inside, 1, "the button inside the modal gets its click although the region under it was declared first");
  ui.tap(2, 1); frame(true, { x: 2, y: 1, down: false });
  assert.equal(under, 0, "the button under the modal feels nothing");
  assert.equal(away, 1, "and the modal reports a click outside it");
  assert.notEqual(ui.hot, "under");
  assert.equal(ui.over(39, 11), true, "the whole grid is UI while it is up");
  frame(false, { x: 2, y: 1, down: false });
  assert.equal(ui.hot, "under", "closed: what was under it feels the pointer again");
  assert.equal(ui.over(39, 11), true, "(the scroll region under everything)");
  frame(true, { x: 2, y: 1, down: false });
  assert.equal(away, 1, "no tap, no click outside");
});

test("fried-grid-ui: marks draws a line with tappable names and reports the one tapped", () => {
  const g = createGrid(30, 3).clear(" ", 0, 0), ui = createGridUi();
  const marks = [{ x: 4, len: 5, id: "alice" }, { x: 14, len: 6, id: "rabbit" }];
  const frame = (ptr) => { ui.begin(g, ptr); const hit = ui.marks("page", 1, 1, "and Alice saw a Rabbit", marks, { markFg: (m) => (m.id === "alice" ? 0x112233 : 0x445566) }); ui.end(); return hit; };
  assert.equal(frame({ x: 0, y: 0 }), null);
  assert.equal(row(g, 1, 1, 23), "and Alice saw a Rabbit");
  assert.equal(g.fg[1 * 30 + 5], 0x112233, "a mark in its own ink");
  assert.equal(g.fg[1 * 30 + 15], 0x445566);
  assert.equal(g.fg[1 * 30 + 1], ui.theme.ink, "the rest in the text's");
  ui.tap(17, 1);
  assert.equal(frame({ x: 17, y: 1 }), marks[1], "the tapped mark, as passed");
  assert.equal(g.bg[1 * 30 + 16], ui.theme.select, "under the pointer: on the select colour");
  ui.tap(10, 1);
  assert.equal(frame({ x: 10, y: 1 }), null, "between names: nothing");
  ui.tap(6, 1);
  ui.begin(g, { x: 6, y: 1 }); ui.modal("m", 20, 0, 10, 3); const hit = ui.marks("page", 1, 1, "and Alice saw a Rabbit", marks); ui.end();
  assert.equal(hit, null, "under a modal the names feel nothing");
});

test("fried-grid-ui: a scroll window leaves taps to the rows drawn in it, and still takes the wheel", () => {
  const g = createGrid(30, 10).clear(" ", 0, 0), ui = createGridUi();
  const items = Array.from({ length: 20 }, (_, i) => "item " + i);
  const frame = () => {
    ui.begin(g, { x: -1, y: -1 });
    const top = ui.scroll("list", 1, 1, 20, 5, items.length);
    let picked = null;
    for (let i = 0; i < 5; i++) if (ui.row("it:" + (top + i), 1, 1 + i, 19, items[top + i])) picked = top + i;
    ui.end();
    return { top, picked };
  };
  frame();
  ui.tap(4, 3);
  assert.equal(frame().picked, 2, "the row under the tap gets it, not the window round it");
  ui.wheel(4, 3, 1);
  assert.equal(frame().top, 2, "the wheel still scrolls");
  ui.tap(4, 3);
  ui.begin(g, { x: -1, y: -1 }); const r = ui.region("own", 0, 0, 30, 10, { taps: false }); ui.end();
  assert.equal(r.clicked, false, "a region of your own can leave taps alone too");
});

test("fried-grid-ui: a flicked list runs on, slower and slower, and a finger stops it without pressing what is under it", () => {
  const g = createGrid(40, 40), ui = createGridUi(); let t = 5, first = 0, pressed = 0, opts = { flick: true }, total = 400;
  const frame = (p, dt = 1 / 60) => { t += dt; ui.begin(g, p, t); first = ui.scroll("l", 0, 0, 40, 40, total, opts); if (ui.button("row", 2, 9, "a row", { w: 30 })) pressed++; ui.end(); return first; };
  const away = { x: -1, y: -1, down: false }, flick = (by = 3) => { frame({ x: 5, y: 35, down: false }); for (let y = 35; y >= 8; y -= by) frame({ x: 5, y, down: true }); };
  flick(); const at = first; frame(away); assert.ok(ui.moving);
  const steps = []; for (let i = 0; i < 200 && ui.moving; i++) { const was = first; frame(away); steps.push(first - was); }
  assert.ok(first > at + 20, `from ${at} on to ${first}`); assert.ok(!ui.moving && steps.length < 190, "and it comes to rest"); assert.ok(steps.every((s) => s >= 0) && steps[0] > steps.at(-2), "slower and slower: " + steps);
  // As far in half as many pictures.
  const slow = first; ui.scrollTo("l", 0); flick(); frame(away); for (let i = 0; i < 200 && ui.moving; i++) frame(away, 1 / 30); assert.ok(Math.abs(first - slow) <= slow * 0.12, `${first}, ${slow} at 60 a second`);
  // Stopped by a finger: at once, and the tap is not a tap on the row. The next one is.
  ui.scrollTo("l", 0); flick(); frame(away); frame(away); const here = frame({ x: 5, y: 9, down: true }); assert.ok(!ui.moving); frame({ x: 5, y: 9, down: true }); ui.tap(5, 9); assert.equal(frame(away), here); assert.equal(pressed, 0);
  frame({ x: 5, y: 9, down: true }); ui.tap(5, 9); frame(away); assert.equal(pressed, 1);
  // Down and up again between two pictures stops it too.
  flick(); frame(away); ui.tap(5, 9); assert.ok(!ui.moving); frame(away); assert.equal(pressed, 1);
  // The wheel and scrollTo take over; the end ends it; a finger that stood still first throws nothing; a list that is gone takes its swing along.
  flick(); frame(away); ui.wheel(5, 20, -1); frame(away); assert.ok(!ui.moving); flick(); frame(away); ui.scrollTo("l", 7); assert.equal(frame(away), 7);
  ui.scrollTo("l", 340); flick(); for (let i = 0; i < 60; i++) frame(away); assert.equal(first, 360); assert.ok(!ui.moving);
  ui.scrollTo("l", 0); flick(); for (let i = 0; i < 15; i++) frame({ x: 5, y: 8, down: true }); frame(away); assert.ok(!ui.moving, "it stood still first");
  flick(); frame(away); for (let i = 0; i < 2; i++) { ui.begin(g, away, t += 0.02); ui.end(); } assert.ok(!ui.moving);
  // Only where it's asked for.
  opts = { drag: true }; ui.scrollTo("l", 0); flick(); const dead = first; for (let i = 0; i < 30; i++) frame(away); assert.equal(first, dead);
});

test("fried-grid-ui: a button as high as it's told, and one in a box, are pressed on every row of them", () => {
  const g = createGrid(30, 12), ui = createGridUi({ ground: 0 }), row = (y) => Array.from({ length: 30 }, (_, x) => String.fromCodePoint(g.ch[y * 30 + x])).join("").trimEnd();
  const frame = () => { g.clear(); ui.begin(g, { x: -1, y: -1, down: false }); const r = [ui.button("a", 1, 0, "BUY", { h: 3, w: 12 }), ui.button("b", 1, 4, "GO", { box: true }), ui.button("c", 10, 4, "THE MOON", { box: BOX_PLAIN, w: 14, h: 5 }), ui.button("d", 1, 10, "plain")]; ui.end(); return r; };
  frame(); assert.deepEqual([0, 1, 2, 3].map((y) => ui.over(2, y)), [true, true, true, false]);
  assert.deepEqual([0, 1, 2].map(row), ["", " BUY", ""], "in the middle row"); assert.equal(row(4), " ┌────┐   +------------+"); assert.equal(row(5), " │ GO │   |            |"); assert.equal(row(6), " └────┘   |  THE MOON  |"); assert.equal(row(8), "          +------------+");
  for (const [x, y, k] of [[1, 0, 0], [12, 2, 0], [1, 4, 1], [6, 6, 1], [10, 8, 2], [23, 4, 2], [1, 10, 3]]) { ui.tap(x, y); assert.deepEqual(frame(), [0, 1, 2, 3].map((q) => q === k), `${x}, ${y}`); }
  ui.tap(1, 11); assert.deepEqual(frame(), [false, false, false, false], "one row, as ever, when nothing is said");
});
