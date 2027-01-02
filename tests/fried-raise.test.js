// A loading screen laid from the top down: never ahead of what has come, at a steady pace, and handed over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { raise } from "../addons/fried-raise.js";
import { loadingStage } from "./helpers/loading-stage.js";

function stage(t, options, page = {}) {
  const s = loadingStage(page);
  t.after(s.close);
  const h = page.h ?? 800, cover = s.body.appendChild(s.element()), drawing = cover.appendChild(s.element());
  drawing.clientHeight = h; drawing.clientWidth = 360;
  const r = raise(drawing, options), sheet = cover.children[0], px = (el) => Number(/translateY\((-?[\d.]+)px\)/.exec(el.style.transform)[1]);
  return { s, r, cover, drawing, sheet, px, turn: s.turn, shown: () => h + px(sheet), front: () => sheet.children.find((c) => c.className === "raise-edge"), resize(to) { drawing.clientHeight = to; s.window.fire("resize"); } };
}

test("fried-raise: shows down to as far as the page has got, the drawing itself never moving", (t) => {
  const s = stage(t, { parts: { code: 900, notes: 100 } });
  s.r.got("code", 450);
  for (let i = 0; i < 60; i++) { s.turn(); assert.equal(s.px(s.sheet) + s.px(s.drawing), 0); }
  assert.equal(s.shown(), 360);
  assert.equal(s.r.at().part, "code");
  s.r.full("code"); s.r.full("notes"); s.turn(60);
  assert.equal(s.shown(), 800);
  assert.equal(s.front().style.display, "none");
  assert.equal(s.r.at().fraction, 1);
});

test("fried-raise: goes in small even steps when a lot comes at once", (t) => {
  const s = stage(t, { parts: { code: 1000 } });
  s.r.got("code", 800);
  const places = [s.shown()];
  while (places.length < 40) { s.turn(); places.push(s.shown()); }
  const going = places.slice(1).map((y, i) => y - places[i]).filter((m) => m > 0), even = going.slice(0, -1);
  assert.ok(Math.max(...going) <= 36);
  assert.ok(Math.max(...even) - Math.min(...even) < 9);
  for (const y of places) assert.equal(y % 4, 0);
});

test("fried-raise: is never ahead of what has come, and stands still when nothing does", (t) => {
  const s = stage(t, { parts: { code: 1000 } });
  for (let i = 0; i < 20; i++) { s.r.got("code", 20); s.turn(3); assert.ok(s.r.at().laid <= 800 * s.r.at().fraction); }
  s.turn(80);
  assert.equal(s.r.at().laid, 320);
  s.turn(200);
  assert.equal(s.r.at().laid, 320);
});

test("fried-raise: has the browser move it, both halves from the same place in the same steps", (t) => {
  const s = stage(t, { parts: { code: 1000 } }, { browser: true });
  s.r.got("code", 500); s.turn();
  const down = s.sheet.moves.at(-1), up = s.drawing.moves.at(-1);
  assert.deepEqual(down.frames.map((f) => f.transform), ["translateY(-776px)", "translateY(-400px)"]);
  assert.deepEqual(up.frames.map((f) => f.transform), ["translateY(776px)", "translateY(400px)"]);
  assert.equal(down.easing, "steps(94,end)");
  assert.deepEqual([up.easing, up.duration], [down.easing, down.duration]);
  assert.equal(s.shown(), 400, "where it's going is where it stays");
  s.turn(10); s.r.got("code", 100); s.turn();
  assert.ok(down.cancelled && up.cancelled);
  const from = Number(/-?\d+/.exec(s.sheet.moves.at(-1).frames[0].transform)[0]) + 800;
  assert.ok(from > 120 && from < 400, "it goes on from where it is");
});

test("fried-raise: says it's held up when nothing comes, and stops saying so when something does", (t) => {
  const said = [], s = stage(t, { parts: { code: 1000 }, stall: 2000, say: (at) => { said.push(at); return `${at.percent}%`; } });
  s.r.got("code", 100); s.turn(200);
  assert.equal(s.r.at().stalled, true);
  assert.ok("data-stalled" in s.front().attrs);
  assert.deepEqual(said.at(-1), { part: "code", percent: 10, stalled: true });
  s.r.got("code", 100); s.turn(3);
  assert.equal(s.r.at().stalled, false);
  assert.ok(!("data-stalled" in s.front().attrs));
});

test("fried-raise: counts a part once, however much is said to have come, and what it was never told of not at all", (t) => {
  const s = stage(t, { parts: { code: 100, notes: 100 } });
  s.r.got("code", 5000); s.r.got("nothing of ours", 5000); s.r.full("nor this");
  assert.equal(s.r.at().fraction, 0.5);
  s.r.reach("notes", 0.5); s.r.reach("notes", 0.2);
  assert.equal(s.r.at().fraction, 0.75);
});

test("fried-raise: kept on the device, the shares count and not the bytes, which are still what the files are measured by", async (t) => {
  const parts = { page: 30, code: 900, tabs: 600 }, shares = { code: 30, start: 20, notes: 50 }, s = stage(t, { parts, shares, kept: true });
  s.r.got("code", 450);
  assert.ok(Math.abs(s.r.at().fraction - 0.15) < 1e-9, "half of the code is half of its share");
  s.r.full("tabs"); s.r.full("page");
  assert.ok(Math.abs(s.r.at().fraction - 0.15) < 1e-9, "a part with no share counts for nothing");
  s.r.full("code"); assert.equal(s.r.at().part, "start");
  s.r.reach("start", 0.5); assert.ok(Math.abs(s.r.at().fraction - 0.4) < 1e-9);
  s.r.full("start"); s.r.full("notes"); assert.equal(s.r.at().fraction, 1);
  const first = stage(t, { parts, shares }); first.r.full("code");
  assert.ok(Math.abs(first.r.at().fraction - 900 / 1530) < 1e-9, "a first open goes by the bytes");
  const bare = stage(t, { parts, kept: true }); bare.r.full("code");
  assert.ok(Math.abs(bare.r.at().fraction - 900 / 1530) < 1e-9, "with no shares, so does a kept one");
});

test("fried-raise: work lets the edge be seen, is done, and then counts; in a tab nobody sees it waits for no frame", async (t) => {
  const s = stage(t, { parts: { sea: 1, land: 1 } });
  let did = 0;
  const sea = s.r.work("sea", () => { did++; return "a sea"; });
  assert.equal(did, 0, "the browser shows its picture first");
  await s.s.play(3);
  assert.equal(await sea, "a sea"); assert.equal(did, 1); assert.equal(s.r.at().fraction, 0.5);
  s.s.document.visibilityState = "hidden";
  await s.r.work("land", async () => { did++; });
  assert.equal(did, 2); assert.equal(s.r.at().fraction, 1);
  const none = stage(t, { parts: { sea: 1 } }, { frames: false }), slow = none.r.work("sea", () => 7);
  await none.s.play(8);
  assert.equal(await slow, 7, "nor where frames never come");
  await assert.rejects(Promise.all([none.r.work("sea", () => { throw new Error("no sea"); }), none.s.play(8)]), /no sea/);
});

test("fried-raise: read counts bytes as they come, and a missing file is an error", async (t) => {
  const s = stage(t, { parts: { code: 6 }, edge: "characters" }), was = globalThis.fetch;
  t.after(() => { globalThis.fetch = was; });
  globalThis.fetch = async (url) => (url === "/gone" ? new Response("no", { status: 404 }) : new Response("abcdef"));
  await s.r.read("/a.js", "code");
  assert.equal(s.r.at().fraction, 1);
  await assert.rejects(s.r.read("/gone", "code"), (e) => e.status === 404);
});

test("fried-raise: the edge's characters change with what comes, not with time", (t) => {
  const s = stage(t, { parts: { code: 1000 }, edge: "characters" }), text = () => s.front().children.slice(0, 3).map((c) => c.textContent).join("|");
  s.r.got("code", 10, new Uint8Array([1, 2, 3, 200, 9])); s.turn(5);
  const first = text();
  s.turn(50); assert.equal(text(), first);
  s.r.got("code", 10, new Uint8Array([70, 12, 33, 4, 5, 6])); s.turn(5);
  assert.notEqual(text(), first);
});

test("fried-raise: hands over at once, or from the top down", (t) => {
  let done = 0;
  const quick = stage(t, { parts: { code: 1 } });
  quick.r.over(() => done++);
  assert.equal(done, 1); assert.equal(quick.s.window.on.length, 0);
  const slow = stage(t, { parts: { code: 1 } });
  slow.r.over(() => done++, { cover: slow.cover, ms: 320 });
  assert.equal(done, 1); assert.equal(slow.cover.style.pointerEvents, "none", "the page has the taps from the first moment");
  slow.turn(11); assert.equal(slow.cover.style.clipPath, "inset(400px 0 0 0)");
  slow.turn(12); assert.equal(done, 2);
  slow.r.over(() => done++); assert.equal(done, 2, "once");
  const unseen = stage(t, { parts: { code: 1 } }); unseen.s.document.visibilityState = "hidden";
  unseen.r.over(() => done++, { cover: unseen.cover, ms: 320 }); assert.equal(done, 3, "a tab nobody sees gets no frames, and waits for none");
});

test("fried-raise: a takeover takes the cover off its own way; one that says no, or fails, leaves it to the plain way", (t) => {
  let done = 0; const given = [];
  const own = stage(t, { parts: { code: 1 } });
  own.r.over(() => done++, { by: (cover, gone) => { given.push(cover, gone); return true; }, ms: 320 });
  assert.equal(given[0], own.cover); own.turn(40); assert.equal(done, 0); assert.equal(own.cover.style.clipPath, "");
  given[1](); given[1](); assert.equal(done, 1, "once, however often it is called");
  const no = stage(t, { parts: { code: 1 } });
  no.r.over(() => done++, { by: () => false }); assert.equal(done, 2);
  const from = stage(t, { parts: { code: 1 } });
  from.r.over(() => done++, { by: () => false, ms: 320 }); assert.equal(done, 2); from.turn(11); assert.equal(from.cover.style.clipPath, "inset(400px 0 0 0)"); from.turn(12); assert.equal(done, 3);
  const said = [], was = console.error; console.error = (...a) => said.push(a.join(" "));
  try { const bad = stage(t, { parts: { code: 1 } }); bad.r.over(() => done++, { by: () => { throw new Error("no water"); } }); } finally { console.error = was; }
  assert.equal(done, 4); assert.match(said[0], /fried-raise: .*the plain way.*no water/);
});

test("fried-raise: what came last still shows when it's handed over in the same moment", (t) => {
  const s = stage(t, { parts: { code: 1 } }, { browser: true });
  s.turn(3); s.r.full("code"); s.r.over(() => {}, { by: () => true });
  assert.equal(s.shown(), 800);
});

test("fried-raise: keeps its share of the drawing when the window changes size", (t) => {
  const s = stage(t, { parts: { code: 100 } });
  s.r.got("code", 50); s.turn(60); s.resize(400);
  assert.equal(s.r.at().laid, 200);
});

test("fried-raise: goes straight to what has come where less motion is asked for, and is handed over at once", (t) => {
  const s = stage(t, { parts: { code: 100 } }, { browser: true, calm: true });
  s.r.got("code", 50); s.turn();
  assert.equal(s.shown(), 400); assert.equal(s.sheet.moves.length, 0);
  let done = 0; s.r.over(() => done++, { cover: s.cover, ms: 320 }); assert.equal(done, 1);
});

test("fried-raise: works from its own source alone, as a page's inline script", async (t) => {
  const s = stage(t, { parts: { code: 1 } }), again = new Function(`return ${raise.toString()}`)(), r = again(s.cover.appendChild(s.s.element()), { parts: { a: 1 }, shares: { b: 1 }, kept: true });
  const b = r.work("b", () => 3); await s.s.play(3); assert.equal(await b, 3);
  let done = 0; r.over(() => done++, { by: () => false }); assert.equal(done, 1);
});
