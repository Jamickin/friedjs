// The reader itself (examples/epub-reader/reader.js), run whole in Node: a
// small DOM, a canvas that draws nothing, and an IndexedDB as slow as a
// phone's. What is on its screen is read back from its character grid.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { installMiniDom, findAll } from "./helpers/mini-dom.js";
import { SAMPLE_BOOKS } from "../examples/epub-reader/samples.js";
import { readEpub } from "../addons/fried-epub.js";

const dir = new URL("../examples/epub-reader/", import.meta.url);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(ok, what) { for (let i = 0; i < 400; i++) { if (ok()) return; await wait(5); } assert.fail("still waiting for " + what); }
// What was done is on the screen: no picture asked for is still to come. (A tap takes two, the second asked for by the
// first, and on a busy machine they don't come within any number of milliseconds one could name.)
async function drawn() { do await wait(5); while (coming > 0); }

// -- the browser, as much of it as the reader uses --
const document = installMiniDom(), listeners = {}, fontListeners = {};
const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => ((t[k] = v), true) });
Object.getPrototypeOf(document.body).getContext = () => ctx;
Object.getPrototypeOf(document.body).getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 740 });
document.fonts = { addEventListener: (type, fn) => (fontListeners[type] ??= []).push(fn), removeEventListener() {} };
const make = document.createElement;
document.createElement = (tag) => { const el = make(tag); if (tag === "canvas") { el.width = el.height = 0; el.ownerDocument = document; el.closest = () => null; } el.style ??= {}; return el; };
const root = document.createElement("div");
document.body.appendChild(root);
document.getElementById = () => root;
let coarse = true, frames = 0, coming = 0;
Object.assign(globalThis, {
  window: { innerWidth: 360, innerHeight: 740, devicePixelRatio: 1, addEventListener: (type, fn) => (listeners[type] ??= []).push(fn) },
  matchMedia: () => ({ matches: coarse }),
  requestAnimationFrame: (fn) => { coming++; return setTimeout(() => { frames++; coming--; fn(); }, 0); },
  fetch: async (file) => (String(file).startsWith("books/") ? new Response(fs.readFileSync(new URL(file, dir))) : new Response("", { status: 404 })),
});
// The place left last week, and a store that takes a while to say so.
const kept = { places: [{ id: "treasure", chapter: 7, para: 9, part: 0, of: 48, at: 5 }, { id: "alice", chapter: 9, para: 40, part: 0, of: 20, at: 9 }], books: [], settings: [{ id: "hinted", value: true }], notes: [] };
globalThis.indexedDB = {
  open() {
    const req = {}, done = (r, result) => setTimeout(() => { r.result = result; r.onsuccess && r.onsuccess(); }, 60);
    const store = (s) => ({ put: (x) => { kept[s] = [...kept[s].filter((y) => y.id !== x.id), structuredClone(x)]; }, delete: (id) => { kept[s] = kept[s].filter((y) => y.id !== id); }, getAll() { const r = {}; done(r, structuredClone(kept[s])); return r; } });
    done(req, { version: 1, close() {}, objectStoreNames: { contains: () => true }, transaction: (s) => { const tx = { objectStore: () => store(s) }; setTimeout(() => tx.oncomplete && tx.oncomplete(), 0); return tx; } });
    return req;
  },
};
await import("../examples/epub-reader/reader.js");
const reader = globalThis.window.friedReader, canvas = findAll(root, (n) => n.tagName === "CANVAS")[0];
const screen = () => { const g = reader.grid, out = []; for (let y = 0; y < g.rows; y++) out.push(Array.from(g.ch.slice(y * g.cols, (y + 1) * g.cols), (c) => String.fromCodePoint(c || 32)).join("")); return out; };
async function touch(x, y, x2 = x, y2 = y) {       // (in cells)
  const g = reader.grid, at = (cx, cy) => ({ clientX: (cx + 0.5) * 360 / g.cols, clientY: (cy + 0.5) * 740 / g.rows, button: 0, buttons: 1, pointerId: 1, isPrimary: true, pointerType: "touch", currentTarget: canvas });
  canvas.dispatch("pointerdown", at(x, y));
  if (x2 !== x || y2 !== y) canvas.dispatch("pointermove", { ...at(x2, y2), button: -1 });
  canvas.dispatch("pointerup", { ...at(x2, y2), buttons: 0 });
  await drawn();
}
async function press(words) { const s = screen(), y = s.findIndex((l) => l.includes(words)); assert.ok(y >= 0, `"${words}" is on the screen:\n${s.join("\n")}`); await touch(s[y].indexOf(words) + 1, y); }

test("the reader: opened before what it kept has been read, a book still opens where it was left", async () => {
  reader.app.selected = "alice";
  for (const fn of listeners.keydown) fn({ key: "Enter", preventDefault() {} });
  assert.ok(reader.app.loading, "it waits, and says so");
  await until(() => reader.app.view === "read", "the book");
  assert.equal(reader.app.open.chapter, 9);
  assert.ok(reader.app.open.page > 0);
  assert.equal(kept.places.find((p) => p.id === "alice").para, 40);
});

test("the reader: turned by the edge, by a swipe (also one begun on a name), and back to the same line on its side", async () => {
  await drawn();
  const o = reader.app.open, page = o.page, first = screen()[4];
  assert.match(first, /\w/);
  const blank = screen().findIndex((l, y) => y > 5 && !/Alice|Caterpillar|Pigeon|Serpent/.test(screen().slice(y - 2, y + 3).join("")));
  await touch(reader.grid.cols - 2, blank); assert.equal(o.page, page + 1);
  await touch(1, 20, 25, 20); assert.equal(o.page, page);
  const y = screen().findIndex((l, k) => k > 3 && /Alice|Caterpillar/.test(l)), x = screen()[y].search(/Alice|Caterpillar/);
  const back = x < 18;                              // (towards the side with room for it)
  await touch(x + 1, y, back ? x + 16 : x - 14, y);
  assert.equal(reader.app.modal, null, "no note opened");
  assert.equal(o.page, back ? page - 1 : page + 1);
  await touch(20, 20, back ? 5 : 35, 20);
  assert.equal(o.page, page);
  Object.assign(globalThis.window, { innerWidth: 740, innerHeight: 360 });
  listeners.resize[0]();
  Object.assign(globalThis.window, { innerWidth: 360, innerHeight: 740 });
  listeners.resize[0]();
  assert.equal(screen()[4], first);
});

test("the reader: contents rows are two high for a finger, and a name tapped before the story begins gives nothing away", async () => {
  await press("▾");
  const rows = screen().filter((l) => /│/.test(l)).join("\n");
  assert.match(rows, /V: Advice from a\s/);
  await press("close");
  while (reader.app.open.chapter > 3) { reader.app.open.chapter--; reader.app.open.page = 0; reader.app.open.at = null; }
  listeners.resize[0]();
  await drawn();
  await press("Knave");
  const note = screen().join(" ");
  assert.match(note, /hasn't come to this one/);
  assert.doesNotMatch(note, /First met|procession|named|chapter VIII/);
  await press("close");
});

test("the reader: draws again when its font arrives", async () => {
  await drawn();
  const before = frames;
  for (const fn of fontListeners.loadingdone) fn();
  await drawn();
  assert.ok(frames > before);
});

test("the sample notes: each waits for a paragraph that is there, a first one for a name that is, and they grow in order", async () => {
  const { createLexicon, scanMentions } = await import("../addons/fried-lexicon.js");
  const { firstStoryChapter } = await import("../addons/fried-epub.js");
  for (const b of SAMPLE_BOOKS) {
    const book = await readEpub(fs.readFileSync(new URL(b.file, dir))), start = firstStoryChapter(book);
    const lex = createLexicon(b.entries.map((e) => ({ ...e, notes: [] })));
    const seen = scanMentions(lex, book.chapters.map((c, i) => (i < start ? { paragraphs: [] } : c)));
    for (const e of b.entries) {
      let last = [-1, 0];
      assert.equal(e.notes[0].at, "first", e.name + " says something as soon as it is met");
      for (const n of e.notes) {
        const at = n.at === "first" ? seen.first(e.id) : [book.chapters.findIndex((c) => c.title.startsWith(n.at[0] + ":")), n.at[1]];
        assert.ok(at && at[0] >= start && book.chapters[at[0]].paragraphs[at[1]], `${b.id}: ${e.name} at ${n.at}`);
        assert.ok(at[0] > last[0] || (at[0] === last[0] && at[1] >= last[1]), `${b.id}: ${e.name}'s notes come in the order of the book`);
        last = at;
      }
    }
  }
});

test("epub reader: the page is there for a screen reader, and its buttons for the Tab key", async () => {
  const label = () => canvas.getAttribute("aria-label"), names = () => findAll(document.body, (n) => n.tagName === "BUTTON").map((b) => b.getAttribute("aria-label"));
  assert.ok(label().length > 200 && !/[│━▸]/.test(label()), "the words of the page: " + label().slice(0, 80));
  assert.ok(names().includes("next ▸") && names().includes("‹ shelf"), names().join(" / "));
});
