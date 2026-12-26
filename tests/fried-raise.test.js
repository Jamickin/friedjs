import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { raise } from "../addons/fried-raise.js";

// A page with a drawing on it, whose frames and clock the test turns by hand.
const real = { performance: globalThis.performance, fetch: globalThis.fetch, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
afterEach(() => {
  for (const k of ["window", "document", "matchMedia", "requestAnimationFrame", "cancelAnimationFrame"]) delete globalThis[k];
  Object.defineProperty(globalThis, "performance", { value: real.performance, configurable: true, writable: true });
  Object.assign(globalThis, { fetch: real.fetch, setTimeout: real.setTimeout, clearTimeout: real.clearTimeout });
});

function element() {
  const attrs = {};
  const el = {
    style: {}, children: [], textContent: "", clientHeight: 0, clientWidth: 0,
    appendChild(c) { c.parentNode = el; el.children.push(c); return c; },
    setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, attrs,
  };
  return el;
}

function stage(options, height = 800) {
  let now = 0;
  let frames = [];
  let timers = [];
  let onresize = null;
  globalThis.window = {
    innerHeight: height, innerWidth: 360,
    addEventListener: (_t, fn) => { onresize = fn; }, removeEventListener: () => { onresize = null; },
  };
  globalThis.document = { createElement: element };
  Object.defineProperty(globalThis, "performance", { value: { now: () => now }, configurable: true, writable: true });
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = () => { frames = []; };
  globalThis.setTimeout = (fn, ms) => { const t = { fn, at: now + ms }; timers.push(t); return t; };
  globalThis.clearTimeout = (t) => { timers = timers.filter((x) => x !== t); };
  const cover = element();
  const drawing = cover.appendChild(element());
  drawing.clientHeight = height;
  drawing.clientWidth = 360;
  const r = raise(drawing, options);
  const turn = (n, ms = 33) => {
    for (let i = 0; i < n; i++) {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.fn());
      const run = frames;
      frames = [];
      run.forEach((fn) => fn(now));
    }
  };
  return { r, turn, cover, drawing, front: () => cover.children[1], resize: (h) => { drawing.clientHeight = h; onresize?.(); }, listening: () => !!onresize };
}
const hidden = (d) => Number(/inset\(0 0 (\d+)px/.exec(d.style.clipPath)?.[1] ?? 0);

test("fried-raise: shows the drawing down to as far as the page has got, in whole rows", () => {
  const s = stage({ parts: { code: 900, notes: 100 }, row: 8 });
  assert.equal(hidden(s.drawing), 800);
  s.r.got("code", 450);
  s.turn(40);
  assert.equal(800 - hidden(s.drawing), 360);
  assert.equal(s.r.at().part, "code");
  s.r.full("code");
  s.r.full("notes");
  s.turn(60);
  assert.equal(s.drawing.style.clipPath, "none");
});

test("fried-raise: is never ahead of what has come, and stands still when nothing does", () => {
  const s = stage({ parts: { code: 1000 }, row: 8 });
  for (let i = 0; i < 10; i++) {
    s.r.got("code", 40);
    s.turn(1);
    assert.ok(s.r.at().laid <= 800 * s.r.at().fraction);
  }
  s.turn(30);
  const stood = s.r.at().laid;
  s.turn(200);
  assert.equal(s.r.at().laid, stood);
});

test("fried-raise: says it's held up when nothing comes, and stops saying so when something does", () => {
  const said = [];
  const s = stage({ parts: { code: 1000 }, stall: 2000, say: (st) => { said.push(st); return `${st.percent}%`; } });
  s.r.got("code", 100);
  s.turn(100);
  assert.equal(s.r.at().stalled, true);
  assert.ok("data-stalled" in s.front().attrs);
  assert.deepEqual(said.at(-1), { part: "code", percent: 10, stalled: true });
  s.r.got("code", 100);
  s.turn(3);
  assert.equal(s.r.at().stalled, false);
  assert.ok(!("data-stalled" in s.front().attrs));
});

test("fried-raise: counts a part once, however much is said to have come", () => {
  const s = stage({ parts: { code: 100, notes: 100 } });
  s.r.got("code", 5000);
  s.r.got("nothing of ours", 5000);
  assert.equal(s.r.at().fraction, 0.5);
  s.r.reach("notes", 0.5);
  s.r.reach("notes", 0.2);
  assert.equal(s.r.at().fraction, 0.75);
});

test("fried-raise: read counts bytes as they come, and a missing file is an error", async () => {
  const s = stage({ parts: { code: 6 }, edge: "characters" });
  globalThis.fetch = async (url) => url === "/gone" ? new Response("no", { status: 404 }) : new Response("abcdef");
  await s.r.read("/a.js", "code");
  assert.equal(s.r.at().fraction, 1);
  await assert.rejects(s.r.read("/gone", "code"), (e) => e.status === 404);
});

test("fried-raise: the edge's characters change with what comes, not with time", () => {
  const s = stage({ parts: { code: 1000 }, edge: "characters" });
  const text = () => s.front().children.slice(0, 3).map((c) => c.textContent).join("|");
  s.r.got("code", 10, new Uint8Array([1, 2, 3, 200, 9]));
  s.turn(5);
  const first = text();
  s.turn(50);
  assert.equal(text(), first);
  s.r.got("code", 10, new Uint8Array([70, 12, 33, 4, 5, 6]));
  s.turn(5);
  assert.notEqual(text(), first);
});

test("fried-raise: hands over at once, or row by row from the top", () => {
  const quick = stage({ parts: { code: 1 } });
  let done = 0;
  quick.r.over(() => done++);
  assert.equal(done, 1);
  assert.equal(quick.listening(), false);
  const slow = stage({ parts: { code: 1 } });
  slow.r.over(() => done++, { cover: slow.cover, steps: 8 });
  assert.equal(done, 1);
  slow.turn(4);
  assert.match(slow.cover.style.clipPath, /^inset\(400px 0 0 0\)$/);
  slow.turn(8);
  assert.equal(done, 2);
});

test("fried-raise: keeps its share of the drawing when the window changes size", () => {
  const s = stage({ parts: { code: 100 } });
  s.r.got("code", 50);
  s.turn(40);
  s.resize(400);
  assert.equal(s.r.at().laid, 200);
});

test("fried-raise: works from its own source alone, as a page's inline script", () => {
  const s = stage({ parts: { code: 1 } });
  const again = new Function(`return ${raise.toString()}`)();
  assert.equal(typeof again(s.drawing, {}).over, "function");
});
