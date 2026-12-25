// The two whole pages in docs/framework-api.md (a lit height field under
// fried-light, a 3D scene under fried-march), run as they are written there,
// on a page made of nothing: they have to go on working.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const docs = readFileSync(new URL("../docs/framework-api.md", import.meta.url), "utf8");
const under = (heading, lang) => { const at = docs.indexOf("## " + heading); assert.ok(at > 0, heading); const from = docs.indexOf("```" + lang + "\n", at) + lang.length + 4; return docs.slice(from, docs.indexOf("```", from)); };
const page = under("fried-light.js", "html").match(/<script type="module">\n([\s\S]*?)<\/script>/)[1];
const body3d = docs.slice(docs.indexOf("## fried-march.js")).match(/```js\n(let grid;[\s\S]*?)```/)[1];

// Runs the page's script for two seconds and gives the draws: how many frames asked the canvas for anything.
let run = 0;
async function play(source, reduced = false) {
  let writes = 0, frames = [], listeners = {};
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { writes++; }), set: (t, k, v) => { t[k] = v; return true; } });
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }), addEventListener() {} });
  const page = {
    document: { getElementById: canvas, createElement: canvas, addEventListener() {}, removeEventListener() {}, hidden: false },
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 3, matchMedia: () => ({ matches: reduced }),
    addEventListener: (k, f) => { listeners[k] = f; }, requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {},
  };
  const before = {};
  for (const k in page) { before[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: page[k], configurable: true, writable: true }); }
  try {
    const root = new URL("../addons/", import.meta.url).href;
    await import("data:text/javascript," + encodeURIComponent(source.replaceAll('"./addons/', '"' + root) + `\n// ${++run}`));
    const first = writes, drew = [];
    let ms = performance.now();
    for (let k = 0; k < 120 && frames.length; k++) { const now = frames; frames = []; writes = 0; ms += 1000 / 60; for (const f of now) f(ms); drew.push(writes > 0); }
    page.innerWidth = globalThis.innerWidth = 280; writes = 0; listeners.resize();
    return { first, drew, resized: writes };
  } finally { for (const k in page) { if (before[k]) Object.defineProperty(globalThis, k, before[k]); else delete globalThis[k]; } }
}

const cut = page.indexOf("const STONES"), rest = page.indexOf("// Twelve pictures");
const page3d = (page.slice(0, cut) + body3d + "\n" + page.slice(rest)).replace('import { createLighting } from "./addons/fried-light.js";', 'import { createMarcher, box, cylinder, ellipsoid } from "./addons/fried-march.js";');

for (const [name, source] of [["lit height field", page], ["3D scene", page3d]]) {
  test(`docs: the ${name} page draws at once, then twelve pictures a second, held between`, async () => {
    const r = await play(source), drawn = r.drew.filter(Boolean).length;
    assert.ok(r.first > 100, "a picture before the first frame");
    assert.equal(r.drew.length, 120);
    assert.ok(drawn >= 20 && drawn <= 25, `${drawn} pictures in two seconds`);
    assert.ok(r.resized > 100, "and again at once when the window changes");
    const still = await play(source, true);
    assert.ok(still.first > 100); assert.equal(still.drew.length, 0, "with less motion asked for: one still picture");
  });
}
