// The page examples/loading: each way to open plays to its end, fits every size, and the game has the taps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/loading/app.js";
import { createMouse } from "../addons/fried-probe.js";
import { loadingStage } from "./helpers/loading-stage.js";

function page(t, w, h, calm = false) {
  const s = loadingStage({ w, h, calm }), view = s.body.appendChild(s.element("canvas")), words = s.body.appendChild(s.element("canvas")); t.after(s.close);
  const app = createApp({ stage: s.body, view, words, calm, size: () => ({ w, h, dpr: 2 }), loopOptions: { raf: () => 0, caf() {} }, pointerOptions: { now: () => s.now }, rendererOptions: { fonts: null } });
  const line = (y) => String.fromCodePoint(...Array.from(app.text.ch.subarray(y * app.text.cols, (y + 1) * app.text.cols), (k) => k || 32)), all = () => Array.from({ length: app.text.rows }, (_, y) => line(y)).join("\n");
  const hand = createMouse(app.hand.props, { target: words, type: "touch" }), sea = createMouse(app.ptr.props, { target: view, type: "touch" });
  const press = (name) => { for (let y = 0; y < app.text.rows; y++) { const x = line(y).search(name); if (x >= 0) { const r = words.getBoundingClientRect(); hand.click([r.left + ((x + 1.5) * r.width) / app.text.cols, r.top + ((y + 0.5) * r.height) / app.text.rows]); return; } } assert.fail(`no ${name}`); };
  const through = async (most = 600) => { let n = 0; while (app.cover && n++ < most) await s.play(); return n * 16; };
  app.write(); return { s, app, view, words, line, all, press, sea, through };
}

for (const [w, h] of [[280, 560], [360, 740], [390, 844], [740, 360], [1440, 900]]) test(`the loading page at ${w} x ${h}: all of it fits, and the three ways to open play to their end`, async (t) => {
  const p = page(t, w, h), r = p.words.getBoundingClientRect(); assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h + 0.01); assert.ok((3 * r.height) / p.app.text.rows >= 40, "big enough for a finger");
  for (const name of [/first/, /kept/, /no wave/, /smooth/, /gold/]) assert.match(p.all(), name); const box = p.view.getBoundingClientRect(); assert.ok(box.left <= 0 && box.left + box.width >= w && box.top <= 0);
  p.press(/first/); assert.ok(p.app.cover); assert.equal(p.app.playing, false); const slow = await p.through(); assert.ok(slow > 3500, `${slow}`); assert.match(p.app.says, /13 of 13/); assert.ok(p.app.playing);
  assert.ok(p.app.says.length <= 3 * (p.app.text.cols - 2), "all of it can be read");
  p.press(/kept/); const kept = await p.through(); assert.ok(kept < 1500 && kept < slow / 2); assert.match(p.app.says, /The wave/);
  p.press(/no wave/); await p.through(); assert.match(p.app.says, /top down/); assert.equal(p.s.waiting + p.s.window.on.length, 0);
});

test("the loading page: a tap on the sea ends the wave, and the sea has felt it", async (t) => {
  const p = page(t, 360, 740); p.press(/gold/); p.press(/kept/); for (let i = 0; i < 200 && !p.s.body.children.some((c) => c.className === "wash"); i++) await p.s.play(); await p.s.play(4); assert.ok(p.app.cover);
  p.s.window.fire("pointerdown"); assert.equal(p.app.cover, null); p.sea.down(0, [180, 520]); p.sea.up(); const was = p.app.grid.ch.slice(); for (let i = 1; i < 12; i++) p.app.loop.tick(p.s.now + i * 33); assert.notDeepEqual(p.app.grid.ch, was);
});

test("the loading page for who wants less motion: no wave, and it says so", async (t) => { const p = page(t, 360, 740, true); p.press(/kept/); await p.through(); assert.match(p.app.says, /less motion/); assert.equal(p.app.playing, false); });
