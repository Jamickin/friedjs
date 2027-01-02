// fried-panel: one panel for testing any game. Here it is used as a hand would, on a page that isn't there (tests/helpers/mini-dom.js).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installMiniDom, findAll } from "./helpers/mini-dom.js";
import { createLoop } from "../addons/fried-loop.js";
import { createBacking } from "../addons/fried-backing.js";
import { createMouse } from "../addons/fried-probe.js";
import { createPointer } from "../addons/fried-pointer.js";
import { createPanel, createWait } from "../addons/fried-panel.js";
import { createApp } from "../examples/panel/app.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const none = () => {}, ctx = new Proxy({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) }, { get: (o, k) => o[k] ?? none, set: () => true });

// A page and a game on it, with a clock turned by hand. (The small DOM adds listeners and never takes them away: counted here.)
function lab(options = {}, { w = 390, h = 844 } = {}) {
  const doc = installMiniDom(), ears = new Map(), proto = Object.getPrototypeOf(Object.getPrototypeOf(doc.body)), hear = (el, type, fn) => { const k = ears.get(el) || ears.set(el, []).get(el); k.push([type, fn]); }, deaf = (el, type, fn) => { const k = ears.get(el) || [], i = k.findIndex((q) => q[0] === type && q[1] === fn); if (i >= 0) k.splice(i, 1); };
  proto.addEventListener = function (type, fn) { hear(this, type, fn); }; proto.removeEventListener = function (type, fn) { deaf(this, type, fn); };
  doc.addEventListener = (type, fn) => hear(doc, type, fn); doc.removeEventListener = (type, fn) => deaf(doc, type, fn); doc.hidden = false;
  globalThis.window = { addEventListener: (type, fn) => hear("window", type, fn), removeEventListener: (type, fn) => deaf("window", type, fn) };
  const canvases = [], canvas = () => { const c = doc.createElement("canvas"); c.width = c.height = 0; c.getContext = (kind) => (kind === "webgl2" ? null : ctx); c.ownerDocument = doc; c.setPointerCapture = c.releasePointerCapture = none; c.getBoundingClientRect = () => ({ left: 0, top: 0, width: parseFloat(c.style.width) || 1, height: parseFloat(c.style.height) || 1 }); canvases.push(c); return c; };
  proto.after = function (n) { this.parentNode.insertBefore(n, this.nextSibling); };
  const real = doc.createElement; doc.createElement = (tag) => { const e = real(tag); e.getBoundingClientRect = e.getBoundingClientRect || (() => ({ left: 0, top: 0, width: 1, height: 1 })); return e; };
  let ms = 1000, frames = new Map(), id = 0; const raf = (fn) => { frames.set(++id, fn); return id; }, caf = (k) => { frames.delete(k); }, now = () => ms;
  const log = [], g = { world: { v: 1, seed: 7, at: 0 }, stored: null, holding: false, shadows: true, zoom: 1, wind: 3 };
  const loop = createLoop({ raf, caf, now, doc: null, update() { g.world.at++; ms += 0.5; if (!g.holding && g.world.at % 10 === 0) g.stored = JSON.stringify(g.world); }, render() { ms += 2; } });
  const all = {
    name: "Lab", version: "2", loop, size: () => ({ w, h, dpr: 2 }), clock: now, raf, caf, makeCanvas: canvas, rendererOptions: { fonts: null, makeCanvas: canvas }, wait: null,
    save: { copy: () => g.world, load: (o) => { if (o.v !== 1) return false; g.world = o; log.push("load"); }, hold: (on) => { if (on) g.stored = JSON.stringify(g.world); g.holding = on; log.push("hold " + on); } },
    groups: { Village: [
      { number: "Number", min: 1, max: 99999, get: () => g.world.seed, set: (v) => { g.world.seed = v; } }, { button: "Start again", press: () => { g.world.at = 0; log.push("start"); } },
      { switch: "Shadows", get: () => g.shadows, set: (v) => { g.shadows = v; }, time: true, hold: false }, { choice: "Zoom", of: [[0, "far"], [1, "near"], [2, "close"]], get: () => g.zoom, set: (v) => { g.zoom = v; } },
      { slider: "Wind", min: 0, max: 10, step: 1, get: () => g.wind, set: (v) => { g.wind = v; }, say: (v) => v + " m/s" }, { figure: "Awake", get: () => 5 },
    ] },
    ...options,
  };
  const panel = createPanel(all), run = (n = 1) => { for (let i = 0; i < n; i++) { ms += 16; const f = [...frames.values()]; frames.clear(); for (const fn of f) fn(ms); } };
  const line = (y) => Array.from({ length: panel.grid.cols }, (_, x) => String.fromCodePoint(panel.grid.ch[y * panel.grid.cols + x] || 32)).join(""), text = () => Array.from({ length: panel.grid.rows }, (_, y) => line(y)).join("\n");
  const tap = (x, y) => { const c = panel.canvas, r = c.getBoundingClientRect(); createMouse(panel.pointer.props, { target: c, type: "touch" }).click([(x + 0.5) * r.width / panel.grid.cols, (y + 0.5) * r.height / panel.grid.rows]); run(); };
  const where = (words, from = 0) => { for (let y = from; y < panel.grid.rows; y++) { const x = line(y).indexOf(words); if (x >= 0) return [x, y]; } return null; };
  const press = (words) => { const at = where(words, 3) || where(words); assert.ok(at, `no "${words}" in\n${text()}`); tap(at[0] + (words.length >> 1), at[1]); };
  return { panel, g, log, loop, run, text, line, tap, where, press, doc, canvases, ears, frames, all, now, type: (keys) => { const f = doc.activeElement; for (const key of keys) if (key.length > 1) f.onkeydown({ key, preventDefault: none, stopPropagation: none }); else { f.value += key; f.oninput(); run(); } run(); }, dialogs: () => findAll(doc.body, (n) => n.tagName === "DIALOG"), heard: () => [...ears.values()].reduce((n, k) => n + k.length, 0) };
}

test("fried-panel: shut it is nothing, and shut again it leaves nothing", () => {
  const p = lab(); assert.equal(p.panel.shown, "no"); assert.equal(p.canvases.length, 0); assert.equal(p.doc.body.childNodes.length, 0); assert.equal(p.heard(), 0); assert.equal(p.frames.size, 0);
  const stop = p.panel.listen(), waiting = p.heard(); assert.ok(waiting > 0 && waiting < 7); assert.equal(p.doc.body.childNodes.length, 0);
  p.panel.open(); assert.equal(p.panel.shown, "open"); assert.equal(p.dialogs().length, 1); assert.equal(p.frames.size, 1); p.run(70);
  p.panel.close(); assert.equal(p.panel.shown, "no"); assert.equal(p.dialogs().length, 0); assert.equal(p.doc.body.childNodes.length, 0); assert.equal(p.frames.size, 0);
  assert.equal((p.ears.get("window") || []).length, waiting); assert.equal((p.ears.get(p.doc) || []).length, 0); assert.equal(p.panel.grid, null);
  p.panel.open(); assert.match(p.text(), /pause/); p.panel.remove(); stop(); assert.equal((p.ears.get("window") || []).length, 0);
});

test("fried-panel: a key opens it, and so do three fingers held still, not two and not three that move", async () => {
  const p = lab(); p.panel.listen(); const fire = (type, e) => { for (const [t, fn] of [...p.ears.get("window")]) if (t === type) fn({ target: { tagName: "BODY" }, ...e }); }, rest = (n) => new Promise((ok) => setTimeout(ok, n));
  fire("keydown", { key: "`" }); assert.equal(p.panel.shown, "open"); fire("keydown", { key: "`", target: { tagName: "TEXTAREA" } }); assert.equal(p.panel.shown, "open"); fire("keydown", { key: "`" }); assert.equal(p.panel.shown, "no");
  const down = (n) => { for (let i = 0; i < n; i++) fire("pointerdown", { pointerType: "touch", pointerId: i, isPrimary: i === 0, clientX: i * 60, clientY: 100 }); }, up = (n) => { for (let i = 0; i < n; i++) fire("pointerup", { pointerType: "touch", pointerId: i }); };
  down(2); await rest(560); assert.equal(p.panel.shown, "no"); up(2);
  down(3); fire("pointermove", { pointerType: "touch", pointerId: 1, clientX: 100, clientY: 160 }); await rest(560); assert.equal(p.panel.shown, "no"); up(3);
  down(3); await rest(560); assert.equal(p.panel.shown, "open"); p.panel.remove();
});

for (const [w, h] of [[280, 653], [360, 740], [390, 844], [1280, 800]]) test(`fried-panel at ${w} x ${h}: every word whole, everything big enough to tap, nothing wider than the screen`, () => {
  const p = lab({ backing: createBacking(), fine: { min: 0, max: 100, step: 5, get: () => 50, set: none }, last: { copy: () => ({ a: 1 }), play: none } }, { w, h }); p.panel.open(); p.run(2);
  const c = p.panel.canvas, g = p.panel.grid; assert.ok(parseFloat(c.style.width) <= w); assert.ok(parseFloat(c.style.height) <= (w < 640 ? h * 0.62 : h)); assert.ok(3 * parseFloat(c.style.height) / g.rows >= 40);
  const seen = new Set(); for (let at = 0; at < 90; at += 8) { p.panel.gui.scrollTo("list", at); p.panel.draw(); for (let y = 3; y < g.rows; y++) seen.add(p.line(y)); } const all = [...seen].join("\n");
  for (const t of ["pause", "step", "slow", "x1", "x4", "Background colours", "Finer characters", "what it costs", "how smoothly", "same again", "copy", "paste", "Village", "Number", "Start again", "Shadows", "far", "near", "close", "Wind", "3 m/s", "Awake", "Figures"]) assert.ok(all.includes(t), `${t} in\n${all}`);
  p.panel.fold(); assert.equal(p.panel.grid.rows, 3); p.panel.close();
});

test("fried-panel: every kind of control does its work, and what the game throws is said", () => {
  const p = lab({ groups: { A: [{ switch: "Shadows", get: () => p.g.shadows, set: (v) => { p.g.shadows = v; } }, { choice: "Zoom", of: [[0, "far"], [1, "near"]], get: () => p.g.zoom, set: (v) => { p.g.zoom = v; } }, { button: "Break it", press() { throw new Error("no such pawn"); } }] } }); p.panel.open();
  p.tap(p.panel.grid.cols - 6, p.where("Shadows")[1]); assert.equal(p.g.shadows, false); p.press("far"); assert.equal(p.g.zoom, 0); p.press("Break it"); assert.match(p.panel.says, /stopped at that: no such pawn/); p.run(3); assert.equal(p.panel.shown, "open");
  assert.throws(() => p.panel.add("B", [{ swich: "Typo", get: none, set: none }]), /starts with its kind/); assert.throws(() => p.panel.add("B", [{ switch: "Half", get: none }]), /"Half" lacks set/);
  const away = p.panel.add("Later", [{ figure: "Kept", get: () => 311 }]); p.run(); assert.ok(p.where("Later")); away(); p.run(); assert.equal(p.where("Later"), null); p.panel.close();
});

test("fried-panel: a slider goes by a finger sideways, and a finger up and down pulls the list", () => {
  const p = lab({ groups: { A: [{ slider: "Wind", min: 0, max: 10, step: 1, get: () => p.g.wind, set: (v) => { p.g.wind = v; } }] } }); p.panel.open(); const y = p.where("Wind")[1] + 2, r = p.panel.canvas.getBoundingClientRect(), g = p.panel.grid, at = (cx, cy) => [(cx + 0.5) * r.width / g.cols, (cy + 0.5) * r.height / g.rows], hand = () => createMouse(p.panel.pointer.props, { target: p.panel.canvas, type: "touch" });
  hand().drag([at(10, y), at(20, y), at(40, y)], 0, { between: () => p.run() }); p.run(); assert.ok(p.g.wind >= 8, String(p.g.wind)); const was = p.g.wind;
  hand().drag([at(10, y), at(10, y - 3), at(11, y - 6)], 0, { between: () => p.run() }); p.run(); assert.equal(p.g.wind, was); p.panel.close();
});

test("fried-panel: a number is typed, taken when the field is left, and kept between its ends", () => {
  const p = lab(); p.panel.open(); const field = () => { const [x, y] = p.where("Number"); return [x + 12, y + 2]; };
  p.tap(...field()); assert.ok(p.panel.gui.focus); p.type("4821"); assert.equal(p.g.world.seed, 7, "not while it is typed"); p.type(["Enter"]); p.run(); assert.equal(p.g.world.seed, 4821);
  p.tap(...field()); p.type("123456789"); p.type(["Enter"]); p.run(); assert.equal(p.g.world.seed, 99999); p.tap(...field()); p.type(["Enter"]); p.run(); assert.equal(p.g.world.seed, 99999, "nothing typed changes nothing"); p.panel.close();
});

test("fried-panel: what is changed from it is a try, and the player's own save is never written over", () => {
  const p = lab(); p.loop.start(); p.panel.open(); p.run(30); const kept = () => JSON.parse(p.g.stored);
  p.tap(p.panel.grid.cols - 6, p.where("Shadows")[1]); assert.equal(p.panel.tried, false, "hold: false"); const at = p.g.world.at;
  p.press("Start again"); assert.equal(p.panel.tried, true); assert.equal(kept().at, at, "stored as it was, just before"); p.run(200); assert.equal(kept().at, at, "a page closed now opens with the player's own"); assert.ok(p.where("a try, not saved") || /A try/.test(p.text()));
  p.g.zoom = 2; p.press("put back"); assert.equal(p.panel.tried, false); assert.equal(p.g.holding, false); assert.ok(p.g.world.at >= at && p.g.world.at < at + 5); assert.equal(p.g.zoom, 1, "settings too");
  p.press("Start again"); p.run(5); p.press("keep"); assert.equal(p.g.holding, false); p.run(30); assert.ok(kept().at < 60, "and now it is the player's own");
  assert.match(p.panel.says, /yours/);
});

test("fried-panel: while a try runs nothing shuts it but an answer, and folded its line says so", () => {
  const p = lab({}, { w: 280, h: 653 }), stop = p.panel.listen(), key = () => { for (const [t, fn] of [...p.ears.get("window")]) if (t === "keydown") fn({ key: "`", target: { tagName: "BODY" } }); }; p.loop.start(); p.panel.open(); p.run(20); const at = p.g.world.at, begin = () => { p.panel.gui.scrollTo("list", 0); p.panel.open(); p.press("Start again"); assert.equal(p.panel.tried, true); };
  begin(); assert.match(p.line(1), /^ *A try: yours is kept\./, "one line at 280"); p.panel.fold(); assert.match(p.text(), /a try runs, not saved/); p.run(500); assert.match(p.text(), /a try runs, not saved/);
  for (const shut of [() => p.press("×"), key, () => p.panel.toggle(), () => p.panel.close()]) { shut(); assert.equal(p.panel.shown, "line"); assert.match(p.text(), /Shut it and:/); assert.ok(p.where("put back") && p.where("keep")); assert.equal(p.where("×"), null); key(); p.panel.close(); assert.equal(p.panel.shown, "line", "asked again, it asks again"); p.press("▴"); assert.equal(p.panel.shown, "open"); assert.equal(p.panel.tried, true); assert.equal(p.g.holding, true); }
  p.panel.close(); p.press("put back"); assert.equal(p.panel.shown, "no"); assert.equal(p.panel.tried, false); assert.equal(p.g.holding, false); assert.ok(p.g.world.at >= at); assert.equal(p.dialogs().length, 0);
  begin(); p.run(3); p.panel.close(); p.press("keep"); assert.equal(p.panel.shown, "no"); assert.equal(p.g.holding, false); assert.ok(p.g.world.at < at, "the try is the player's own now"); assert.equal(p.panel.close(), true);
  begin(); p.panel.remove(); assert.equal(p.panel.shown, "no"); assert.equal(p.g.holding, false, "taken away altogether, the player's own is back"); stop();
  // A game that can't take its own back: it says so, and stays.
  const q = lab(); q.panel.open(); q.press("Start again"); q.all.save.load = () => false; q.panel.close(); q.press("put back"); assert.equal(q.panel.shown, "line"); assert.match(q.panel.says, /could not be put back/); assert.equal(q.panel.tried, true);
});

// Fingers on a page with a game that listens: an event goes through the panel's ears first, and to the game if they let it.
function fingers(p, props) {
  const heard = [], target = { tagName: "CANVAS", closest: () => null, dispatchEvent: (e) => send(e.type, { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, isPrimary: e.isPrimary }) };
  const send = (type, o) => { let on = true; const e = { type, target, currentTarget: target, pointerType: "touch", button: type === "pointermove" ? -1 : 0, stopImmediatePropagation() { on = false; }, preventDefault: none, ...o }; for (const [t, fn] of [...p.ears.get("window")]) if (t === type && on) fn(e); if (on) { heard.push(`${type.slice(7)} ${o.pointerId}`); if (props) props["on" + type](e); } };
  const spot = new Map(), f = (type, id, x, y) => { spot.set(id, [x, y]); send("pointer" + type, { pointerId: id, clientX: x, clientY: y, isPrimary: id === 1 }); };
  return { heard, down: (id, x, y) => f("down", id, x, y), to: (id, x, y) => f("move", id, x, y), by: (id, dx, dy = 0) => { const [x, y] = spot.get(id); f("move", id, x + dx, y + dy); }, up: (id) => f("up", id, ...spot.get(id)), take: () => heard.splice(0) };
}
test("fried-panel: three trembling fingers open it and move nothing in the game; two that pinch still pinch", async () => {
  const rest = (n) => new Promise((ok) => setTimeout(ok, n)); let zoom = 1, went = 0; const taps = [], ptr = createPointer({ onPinch: (at, by) => { zoom *= by; }, onDrag: () => { went++; }, onTap: () => taps.push(1) }), p = lab(), h = fingers(p, ptr.props); let stop = p.panel.listen();
  for (const wobble of [0, 1, 3, 5]) {
    h.down(1, 80, 300); h.by(1, wobble); h.down(2, 140, 280); h.by(1, -wobble); h.by(2, wobble, wobble); h.down(3, 200, 306); assert.deepEqual(h.take().filter((t) => !/^move 1/.test(t)), ["down 1", "down 2", "cancel 1", "cancel 2"]);
    for (let i = 0; i < 12; i++) { for (const id of [1, 2, 3]) h.by(id, (i % 2 ? -1 : 1) * wobble, wobble / 2 * (i % 2 ? 1 : -1)); await rest(45); }
    assert.equal(p.panel.shown, "open", `wobble ${wobble}`); for (const id of [3, 1, 2]) h.up(id); assert.deepEqual(h.take(), [], "they are the panel's until all are up"); p.panel.close(); assert.equal(zoom, 1); assert.equal(went, 0); assert.equal(ptr.presses.size, 0);
  }
  h.down(1, 80, 300); h.up(1); assert.equal(taps.length, 1, "the next finger is the game's again");
  // Two fingers alone: what they do before they have gone anywhere is no pinch; then all of it is.
  h.down(1, 100, 300); h.down(2, 200, 300); h.by(2, 4); h.by(2, -6); assert.equal(zoom, 1); h.to(2, 300, 300); assert.ok(Math.abs(zoom - 2) < 1e-9, String(zoom)); h.by(2, -1); assert.ok(zoom < 2, "and every move after"); h.up(1); h.up(2);
  // What the game was kept from hearing it hears then, in its order: whatever two fingers do, it ends where it would without the panel.
  for (const far of [3, 12, 60]) {
    const go = (listening) => { const got = [], end = listening ? p.panel.listen() : none, q = createPointer({ onPinch: (at, by, e, turn) => got.push([at.x, at.y, by, turn]), onTap: () => got.push("tap"), onUp: () => got.push("up") }), k = fingers(p, q.props); let n = 7; const dice = () => (n = (n * 16807) % 2147483647) / 2147483647 - 0.5;
      k.down(1, 100, 300); k.by(1, 2, 1); k.down(2, 200, 280); for (let i = 1; i <= 40; i++) { k.to(1, 100 - far * i / 40 + dice() * 3, 300 + dice() * 3); k.to(2, 200 + far * i / 40 + dice() * 3, 280 + dice() * 3); } k.up(2); k.up(1); end(); return got; };
    stop(); const without = go(false); assert.ok(without.length > 60); assert.deepEqual(go(true), without, `two fingers that go ${far} px`); stop = p.panel.listen();
  }
  // One finger is never kept waiting, and three in the middle of a game (one of them steering) are no sign.
  h.take(); h.down(1, 100, 300); h.by(1, 1); h.by(1, 60); h.down(2, 300, 300); h.down(3, 340, 300); assert.deepEqual(h.take(), ["down 1", "move 1", "move 1", "down 2", "down 3"]); await rest(520); assert.equal(p.panel.shown, "no"); for (const id of [1, 2, 3]) h.up(id);
  // Three that let go too soon open nothing, and the game isn't left with half a press.
  h.down(1, 80, 300); h.down(2, 140, 280); h.down(3, 200, 306); h.up(2); await rest(520); assert.equal(p.panel.shown, "no"); assert.equal(ptr.presses.size, 0); h.up(1); h.up(3); h.take(); h.down(1, 80, 300); assert.deepEqual(h.take(), ["down 1"]); h.up(1); stop();
});

test("fried-panel: on a wide screen it stands on the side the game says", () => {
  const place = (o, w = 1280) => { const p = lab(o, { w, h: 800 }); p.panel.open(); const { left, right } = p.dialogs()[0].style; p.panel.remove(); return [left, right]; }; assert.deepEqual(place({}), ["auto", "0px"]); assert.deepEqual(place({ side: "left" }), ["0px", "auto"]); assert.deepEqual(place({ side: "left" }, 390), ["0px", "auto"]);
  let side = "left"; const p = lab({ side: () => side }, { w: 1280, h: 800 }); p.panel.open(); assert.equal(p.dialogs()[0].style.left, "0px"); side = "right"; p.panel.draw(); assert.equal(p.dialogs()[0].style.right, "0px"); assert.equal(p.dialogs()[0].style.left, "auto"); p.panel.remove();
});

test("fried-panel: a slider may be left alone, and says so in words", () => {
  for (const w of [280, 1280]) { let hour = null; const got = [], p = lab({ groups: { Light: [{ slider: "Hour", min: 0, max: 24, step: 1, unset: "its own", get: () => hour, set: (v) => { got.push(v); hour = v; }, say: (v) => v + " h", real: () => 9 }] } }, { w, h: 700 }); p.panel.open(); const y = p.where("Hour")[1], x = p.line(y + 2).indexOf("its own"); assert.ok(x > 10); assert.match(p.line(y), /Hour +its own/); assert.ok(!p.line(y + 2).includes("█")); assert.match(p.text(), /Really 9 h/);
    assert.match(p.panel.report(), /Hour: its own/); const alone = p.panel.report(); p.tap(10, y + 2); assert.ok(hour > 0 && hour < 24, String(hour)); assert.match(p.line(y), new RegExp(`Hour +${hour} h`)); assert.ok(p.line(y + 2).includes("█")); assert.ok(p.line(y + 2).includes("its own"), "the way back stays"); const set = p.panel.report(), was = hour;
    p.tap(x + 2, y + 2); assert.equal(hour, null); assert.match(p.line(y), /its own/); assert.deepEqual(p.panel.load(set).not, []); assert.equal(hour, was); assert.deepEqual(p.panel.load(alone).not, []); assert.equal(hour, null); p.panel.load(set); p.panel.giveBack(); assert.equal(hour, null, "put back is left alone too"); assert.ok(got.every((v) => v === null || Number.isFinite(v)));
    p.panel.remove(); }
  const plain = lab(); const text = plain.panel.report().replace(/fried-panel 1[^]*/, ""); assert.match(text, /Wind: 3 m\/s/);
});

test("fried-panel: a text goes out and comes in, the state first, and a game that says no gets nothing set", () => {
  const p = lab(); p.g.world = { v: 1, seed: 31, at: 900, say: "Tamsin won\u2019t \ud83d\ude42" }; p.g.zoom = 2; const text = p.panel.report(); for (const t of [/^Lab 2\n/, /Zoom: close/, /Wind: 3 m\/s/, /Awake: 5/, /screen 390 x 844 at 2/]) assert.match(text, t); assert.ok(/^[\x20-\x7e\n]*$/.test(text));
  const q = lab(); q.g.wind = 9; const done = q.panel.load(text.replace(/(.{200})/g, "$1\n")); assert.deepEqual(done, { set: 5, not: [], save: true }); assert.deepEqual(q.g.world, p.g.world); assert.equal(q.g.zoom, 2); assert.equal(q.g.wind, 3); assert.equal(q.panel.tried, true);
  q.g.world.at = 0; assert.equal(p.g.world.at, 900, "a copy, not the game's own object"); q.panel.giveBack(); assert.equal(q.g.world.seed, 7); assert.equal(q.g.wind, 9);
  const r = lab(); r.g.wind = 9; p.g.world.v = 2; assert.throws(() => r.panel.load(p.panel.report()), /says no to it\. Nothing was set/); assert.equal(r.g.wind, 9); assert.equal(r.g.zoom, 1); assert.equal(r.panel.tried, false); assert.equal(r.g.holding, false);
  assert.throws(() => r.panel.load(text.slice(0, -40)), /cut off: \d+ of \d+ characters/); assert.throws(() => r.panel.load(text.replace('"seed":31', '"seed":32')), /changed on its way/); assert.throws(() => r.panel.load("hello"), /isn't a text that the panel copied/); assert.throws(() => lab({ name: "Taxi" }).panel.load(text), /from Lab, and this is Taxi/);
  const other = lab({ groups: { Village: [{ choice: "Zoom", of: [0, 1], get: () => 0, set: none }] } }).panel.load(text); assert.deepEqual(other.not, ["Village/Number", "Village/Shadows", "Village/Zoom", "Village/Wind"]);
});

test("fried-panel: a world of 60,000 characters goes out and in whole", () => {
  const p = lab(); p.g.world.pawns = Array.from({ length: 1200 }, (_, k) => ({ id: k, x: k / 3, say: "not beside him" })); assert.ok(JSON.stringify(p.g.world).length > 55000); const q = lab(); q.panel.load(p.panel.report()); assert.deepEqual(q.g.world, p.g.world);
});

test("fried-panel: the last try again, also one that came with a text", () => {
  const played = [], last = { at: { power: 3 } }, o = { last: { copy: () => last.at, play: (t) => { played.push(t.power); last.at = t; }, say: (t) => `power ${t.power}` } }, p = lab(o); assert.match(p.panel.report(), /The last try: power 3/);
  p.panel.again(); assert.deepEqual(played, [3]); const text = p.panel.report().replace("x", "x"); last.at = { power: 8 }; p.panel.load(text); p.panel.again(); assert.deepEqual(played, [3, 3]); p.panel.again(); assert.deepEqual(played, [3, 3, 3]); last.at = { power: 5 }; p.panel.again(); assert.deepEqual(played, [3, 3, 3, 5], "a newer one goes first");
});

test("fried-panel: what a picture costs: until it is drawn, from one moment, and all put back", async () => {
  let p, waited = 0; const moments = [], canvas = { width: 100, height: 50 };
  p = lab({ backing: createBacking({ on: true }), wait: () => { waited++; p.cost(4); }, timing: { canvases: () => canvas, start: (m) => p.log.push("begin " + m), end: () => p.log.push("end"), again: () => moments.push(p.g.world.at), tries: [{ name: "nearer", set: { Zoom: 2 }, go: () => p.log.push("go") }] } });
  let extra = 0; p.cost = (n) => { extra += n; }; const now = p.all.clock; p.panel.remove(); const panel = createPanel({ ...p.all, clock: () => now() + extra }); p.loop.start(); p.run(20); panel.open(); p.g.shadows = false; const at = p.g.world.at, zoom = p.g.zoom; p.loop.speed = 0;
  const rows = panel.measure(); p.run(8); const got = await rows; assert.deepEqual(got.map((r) => r.name), ["as it is now", "nearer", "without Background colours", "with Shadows", "as it is now, again"]);
  // (2 ms to draw, half a one for the rules, and 4 at the end of forty.)
  for (const r of got) { assert.equal(r.n, 40); assert.ok(Math.abs(r.own - 2.5) < 0.1, String(r.own)); assert.ok(Math.abs(r.ms - 2.6) < 0.1, String(r.ms)); }
  assert.ok(new Set(moments).size === 1, "every try from the same moment"); assert.equal(waited, 24);
  assert.equal(p.g.zoom, zoom); assert.equal(p.all.backing.on, true); assert.equal(p.g.shadows, false); assert.equal(p.loop.speed, 0); assert.ok(p.loop.running); assert.ok(p.g.world.at <= at + 1); assert.equal(p.g.holding, false); assert.equal(panel.tried, false); assert.ok(p.log.indexOf("begin cost") < p.log.indexOf("go") && p.log.includes("end")); assert.match(panel.report(), /What a picture costs[^]*nearer: 2\.6/); panel.remove();
});

test("fried-panel: what a picture costs doesn't count the ones that stand still after a blow", async () => {
  const p = lab(); p.g.world.at = 0; const drawn = [], loop = createLoop({ raf: p.all.raf, caf: p.all.caf, now: p.now, doc: null, reducedMotion: false, update() { p.g.world.at++; loop.impact({ still: 5 }); }, render() { drawn.push(p.g.world.at); } }).start(); p.panel.remove();
  const panel = createPanel({ ...p.all, loop, save: null, timing: {} }); panel.open(); p.run(3); const at = p.g.world.at; p.run(5); assert.equal(p.g.world.at, at, "it stands"); const rows = panel.measure(); p.run(8); await rows; assert.ok(p.g.world.at > at + 60, "every one of them had its update"); assert.equal(loop.reducedMotion, false); panel.remove(); loop.stop();
});

test("fried-panel: how smoothly it runs: the gaps in real time, and it stops when the page is hidden", async () => {
  const hands = []; const p = lab({ timing: { warm: 0.2, take: 1, during: (t) => hands.push(t), tries: [{ name: "far", set: { Zoom: 0 } }], parts: () => ({ "worked out": p.g.zoom ? 3 : 1 }) } }); p.loop.start(); p.panel.open(); const rows = p.panel.measure({ smooth: true }); p.run(3); assert.equal(p.panel.shown, "line"); assert.match(p.panel.says, /Timing 1 of 2/); p.run(200);
  const [a, b] = await rows; assert.equal(a.name, "as it is now"); assert.ok(a.gap > 15 && a.gap < 21, String(a.gap)); assert.equal(a.late, 0); assert.ok(a.n > 40); assert.equal(a.parts["worked out"], 3); assert.equal(b.parts["worked out"], 1); assert.equal(p.g.zoom, 1); assert.ok(hands.length > 100 && hands[0] < 0.1); assert.equal(p.panel.shown, "open"); assert.match(p.text(), /usual\s+1 in 20\s+longest\s+late/);
  const again = p.panel.measure({ smooth: true }); again.catch(none); p.run(10); p.doc.hidden = true; for (const [t, fn] of [...p.ears.get(p.doc)]) if (t === "visibilitychange") fn(); await assert.rejects(again, /the page was hidden/); assert.equal(p.g.holding, false); p.panel.remove();
});

test("fried-panel: a game that breaks while it is timed gets everything back", async () => {
  const p = lab({ timing: { picture() { if (p.g.zoom === 2) throw new Error("no such height"); p.loop.tick(p.now() + 16); }, tries: [{ name: "close", set: { Zoom: 2 } }] } }); p.loop.start(); p.panel.open(); const rows = p.panel.measure(); rows.catch(none); p.run(6); await assert.rejects(rows, /no such height/); assert.equal(p.g.zoom, 1); assert.equal(p.g.holding, false); assert.ok(p.loop.running); assert.match(p.panel.says, /Timing stopped: no such height/); p.panel.remove();
});

test("fried-panel: time stands still, goes a step, and goes on when the panel is shut; a game's own clock goes first", () => {
  const p = lab(); p.loop.start(); p.panel.open(); p.press("pause"); const at = p.g.world.at; p.run(10); assert.equal(p.g.world.at, at); p.press("step"); assert.equal(p.g.world.at, at + 1); assert.match(p.text(), /paused/); assert.equal(p.panel.tried, false); p.press("×"); p.run(5); assert.ok(p.g.world.at > at + 1);
  let pace = 1; const steps = []; const q = lab({ speed: { list: [[0, "pause"], [1, "x1"], [3, "x3"]], get: () => pace, set: (v) => { pace = v; }, step: () => steps.push(1) } }); q.panel.open(); assert.equal(q.where("slow"), null); q.press("x3"); assert.equal(pace, 3); q.press("step"); assert.equal(pace, 0); assert.equal(steps.length, 1); assert.equal(q.loop.speed, 1); q.panel.close(); assert.equal(pace, 1);
});

test("fried-panel: thirty controls are found by their headings", () => {
  const groups = {}; for (const n of ["Start", "Parts", "Try-outs", "Hands", "Engine", "Watch"]) groups[n] = Array.from({ length: 5 }, (_, k) => ({ switch: `${n} ${k}`, get: () => true, set: none })); const p = lab({ groups }, { w: 280, h: 653 }); p.panel.open(); assert.equal(p.where("Start 0"), null); p.panel.gui.scrollTo("list", 99); p.run(); p.panel.draw(); for (const n of Object.keys(groups)) assert.ok(p.where(n), n);
  p.press("Try-outs"); assert.ok(p.where("Try-outs 0")); assert.ok(p.where("Try-outs")[1] < 7, "the heading that was opened stands at the top"); assert.equal(p.where("Parts 0"), null); p.panel.close();
});

test("fried-panel: a slider to look at the scene with fades all of the panel but itself, and the time of day is one", () => {
  const g = { hour: 9, wide: 1 }, p = lab({ hour: { get: () => g.hour, set: (h) => { g.hour = h; } }, groups: { Look: [{ slider: "Width", min: 0, max: 10, step: 1, get: () => g.wide, set: (v) => { g.wide = v; } }] }, peek: { reducedMotion: false } }), pn = p.panel; pn.open(); p.run(2);
  assert.match(p.text(), /Time of day +09:00, morning/); const dialog = p.dialogs()[0], mask = () => dialog.style.maskImage || "", [, y] = p.where("Time of day"), c = pn.canvas, r = c.getBoundingClientRect(), cw = r.width / pn.grid.cols, ch = r.height / pn.grid.rows;
  const hand = createMouse(pn.pointer.props, { target: c, type: "touch" }), row = (y + 2.5) * ch; assert.equal(mask(), "");
  hand.move([12 * cw, row]); hand.down(); p.run(2); assert.equal(mask(), ""); hand.move([20 * cw, row]); p.run(); hand.move([25 * cw, row]); p.run(20);
  assert.ok(g.hour > 9); assert.match(mask(), /rgba\(0,0,0,0\)/); assert.match(dialog.style.maskPosition, new RegExp(`^0px ${y * 16}px`)); assert.equal(pn.tried, true);
  // Held still it stays away; let go it is back. (More than a moment has gone.)
  p.run(120); assert.match(mask(), /rgba/); hand.up(); p.run(20); assert.equal(mask(), "");
  // A word under it: the hour, and a glance at it.
  p.press("dusk"); assert.equal(g.hour, 18.75); p.run(15); assert.match(mask(), /rgba/); p.run(60); assert.equal(mask(), "");
  // One that isn't marked leaves the panel where it is, and folding it ends a glance.
  const w = p.where("Width"); p.tap(30, w[1] + 2); assert.ok(g.wide > 1); p.run(10); assert.equal(mask(), "");
  p.press("night"); p.run(5); assert.match(mask(), /rgba/); pn.fold(); assert.equal(mask(), ""); pn.fold(false); pn.giveBack(); assert.equal(g.hour, 9); assert.equal(g.wide, 1); pn.close();
  const none = lab(); none.panel.open(); assert.equal(none.where("Time of day"), null); assert.equal(none.where("Movement"), null); none.panel.close();
});

test("fried-panel: how things move is one more slider, for anything with a value", () => {
  const smooth = { value: 0 }, p = lab({ smooth }); p.panel.open(); p.run(2); assert.match(p.text(), /Movement +8-bit/);
  const at = p.where("smooth", p.where("Movement")[1] + 1); p.tap(at[0] + 2, at[1]); assert.equal(smooth.value, 1); assert.match(p.panel.report(), /Movement: smooth/); smooth.value = 0.5; assert.match(p.panel.report(), /Movement: 50% smooth/); smooth.pictures = 30; assert.match(p.panel.report(), /Movement: 30 a second/); p.panel.giveBack(); assert.equal(smooth.value, 0); p.panel.close();
});

test("fried-panel: createWait says so where a browser can't tell", () => { assert.equal(createWait(() => ({ getContext: () => null })), null); assert.equal(createWait(() => { throw new Error("none"); }), null); });

test("fried-loop: its time stands still, goes slowly, fast, and a step at a time, and the updates are the same", () => {
  const seen = [], dts = []; let ms = 0; const loop = createLoop({ step: 0.01, raf: () => 0, caf: none, now: () => ms, doc: null, update: (dt) => seen.push(dt), render: (a, dt) => dts.push(dt) }), go = (n, by = 10) => { const was = seen.length; for (let i = 0; i < n; i++) loop.tick(ms += by); return seen.length - was; };
  assert.equal(go(100), 100); loop.speed = 0; assert.equal(go(100), 0); assert.equal(dts.at(-1), 0); loop.once(); assert.equal(go(1), 1); assert.equal(go(5), 0); loop.once(3); assert.equal(go(1), 3); loop.speed = 0.25; assert.equal(go(100), 25); loop.speed = 4; assert.equal(go(100), 400); assert.equal(go(1, 1000), 20, "a stall is cut short as ever"); loop.speed = 1; assert.equal(go(1, 1000), 5); assert.ok(seen.every((v) => v === 0.01)); assert.ok(loop.stats.fps > 50, "the figures go by real time"); loop.speed = NaN; assert.equal(go(10), 0);
});

const tool = (name) => path.join(ROOT, "node_modules/.bin", name);
test("fried-panel: a build that says it isn't for testing has none of it in it", { skip: !existsSync(tool("esbuild")) && "esbuild not installed" }, async () => {
  const { build } = await import("esbuild"), dir = mkdtempSync(path.join(os.tmpdir(), "panel-")), file = path.join(dir, "game.js"); writeFileSync(file, `import { createPanel } from ${JSON.stringify(path.join(ROOT, "addons/fried-panel.js"))};\nexport const panel = TESTING ? createPanel({ name: "game" }) : null; console.log("game");`);
  try { const made = async (testing) => (await build({ entryPoints: [file], bundle: true, minify: true, format: "esm", write: false, define: { TESTING: String(testing) } })).outputFiles[0].text, without = await made(false);
    // (fried-grid, which any game made of characters has already, keeps a table or two of its own.)
    assert.ok(without.length < 1200, String(without.length)); assert.ok(!/Speed of time|what it costs|fried-panel/.test(without)); const w = await made(true); assert.ok(/what it costs/.test(w) && w.length > 40000); } finally { rmSync(dir, { recursive: true }); }
});
test("fried-panel: a TypeScript consumer compiles against its types", { skip: !existsSync(tool("tsc")) && "tsc not installed" }, () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "panel-")), file = path.join(dir, "game.ts"); writeFileSync(file, `import { createPanel, createWait, type Control } from ${JSON.stringify(path.join(ROOT, "addons/fried-panel.js"))};
let on = true, zoom = 1, hour: number | null = null; const list: Control[] = [{ switch: "Shadows", get: () => on, set: (v) => { on = v; }, time: true }, { choice: "Zoom", of: [[0, "far"], [1, "near"]], get: () => zoom, set: (v: number) => { zoom = v; } }, { button: "Go", press() {} }, { slider: "Wind", min: 0, max: 9, get: () => zoom, set: (v) => { zoom = v; } }, { slider: "Hour", min: 0, max: 9, unset: "its own", get: () => hour, set: (v) => { hour = v === null ? null : v + 1; } }];
const p = createPanel({ name: "g", groups: { A: list }, save: { copy: () => ({ a: 1 }), load: (o) => o.a === 1 } }); p.listen({ tab: true }); if (p.close()) createPanel({ side: "left", hour: { get: () => zoom, set: (h) => { zoom = h; }, stops: [[6, "dawn"]] }, smooth: { value: 0 }, peek: { least: 0.1 } }); list.push({ slider: "Fog", min: 0, max: 1, look: true, tint: (v) => v * 255, get: () => zoom, set: (v) => { zoom = v; } });
p.measure({ smooth: true }).then((r) => r[0].longest + 1); p.measure().then((r) => r[0].own + 1); const w = createWait(); if (w) w.destroy(); p.load(p.report()).not.join();`);
  const r = spawnSync(tool("tsc"), ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", file], { cwd: ROOT, encoding: "utf8" }); rmSync(dir, { recursive: true }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("fried-panel: the example's picture is the same without a panel, with one that was never opened, and after one was shut", () => {
  const p = lab(), make = (testing) => { const canvas = p.all.makeCanvas, app = createApp({ canvas: canvas(), over: canvas(), testing, size: () => ({ w: 280, h: 400, dpr: 1 }), sceneOptions: { length: 500 }, loopOptions: { raf: () => 0, caf: none, now: () => 0, doc: null }, rendererOptions: { fonts: null, makeCanvas: canvas }, panelOptions: { size: () => ({ w: 280, h: 400, dpr: 1 }), raf: () => 0, caf: none, makeCanvas: canvas, wait: null, rendererOptions: { fonts: null, makeCanvas: canvas } } }); app.scene.far.ready(1e9); return app; };
  const apps = [make(false), make(true), make(true)]; assert.equal(apps[0].panel, null); apps[2].panel.open(); let ms = 0; const go = () => { ms += 50; for (const a of apps) a.loop.tick(ms); }; for (let i = 0; i < 5; i++) go(); apps[2].panel.close(); for (let i = 0; i < 5; i++) go();
  for (const a of apps.slice(1)) for (const k of ["ch", "fg", "bg"]) assert.deepEqual(a.grid[k], apps[0].grid[k]);
  const before = apps[1].state(); apps[1].panel.load(apps[1].panel.report()); assert.deepEqual(apps[1].state(), before); apps[1].press(); for (let i = 0; i < 80; i++) { ms += 50; apps[1].loop.tick(ms); } assert.ok(apps[1].stoppedIn > 5 && apps[1].stoppedIn < 40, String(apps[1].stoppedIn));
});

test("fried-panel: one control that is broken doesn't stop the others of a game that saves", () => {
  const p = lab({ groups: { Village: [{ switch: "Broken", get() { throw new Error("no such ship"); }, set: none }, { button: "Wake up", press: () => p.log.push("woke") }, { switch: "Shadows", get: () => p.g.shadows, set: (v) => { p.g.shadows = v; } }] } }); p.panel.open(); p.run(2);
  const at = p.where("Shadows"); p.tap(p.panel.grid.cols - 6, at[1]); assert.equal(p.g.shadows, false); assert.ok(p.log.includes("hold true")); p.panel.remove();
});

test("fried-panel: at 280 wide a long value stands whole under its name, and a slider's is cut with a sign", () => {
  const p = lab({ groups: { Village: [{ figure: "Where it is", get: () => "in the yard behind the smithy, beside the well, at 1204, 88" }, { figure: "Awake", get: () => 5 }, { slider: "Wind", min: 0, max: 10, get: () => 3, set: none, say: () => "a stiff breeze from the north east and some" }] } }, { w: 280, h: 900 }); p.panel.open(); p.run(2);
  let all = ""; for (let k = 0; k < 60; k += 10) { p.panel.gui.scrollTo("list", k); p.panel.draw(); all += p.text() + "\n"; }
  assert.match(all, /Where it is *\n *in the yard/); assert.match(all.replace(/\s+/g, " "), /beside the well, at 1204, 88/); assert.match(all, /Awake +5/); assert.match(all, /Wind +a stiff.*…/); p.panel.remove();
});
