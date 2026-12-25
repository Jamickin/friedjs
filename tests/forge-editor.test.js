// The Forge's editor (examples/forge-editor/): where it keeps drafts, Undo,
// getting a picture ready, and the app itself run on a stand-in screen
// (just enough of a page for fried to draw on: no layout, no styles).
import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../examples/forge-editor/store.js";
import { createHistory } from "../examples/forge-editor/history.js";
import { fitSize, preparePicture } from "../examples/forge-editor/picture.js";

// ------------------------------------------------------------- stand-ins

const later = (fn) => setTimeout(fn, 0);
/** IndexedDB with one store. `full` makes every write fail, as a full disk does. */
function fakeIdb() {
  const data = new Map();
  const idb = { data, full: false, open() {
    const req = { result: { objectStoreNames: { contains: () => true }, close() {}, transaction() {
      const tx = {};
      const run = (work) => { const r = {}; later(() => { if (work(r)) tx.oncomplete?.(); else { tx.error = new Error("QuotaExceededError"); tx.onabort?.(); } }); return r; };
      tx.objectStore = () => ({
        get: (k) => run((r) => { r.result = structuredClone(data.get(k)); return true; }),
        put: (v, k) => { const copy = structuredClone(v); return run(() => { if (idb.full) return false; data.set(k, copy); return true; }); },
      });
      return tx;
    } } };
    later(() => req.onsuccess?.());
    return req;
  } };
  return idb;
}
/** localStorage with room for `room` characters. */
function fakeLocal(room = 5_000_000) {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, removeItem: (k) => { m.delete(k); }, setItem(k, v) { if (String(v).length > room) throw new Error("QuotaExceededError"); m.set(k, String(v)); } };
}

// --------------------------------------------------------- store, history

test("forge editor: the store says a draft is saved only when it is", async () => {
  const idb = fakeIdb(), local = fakeLocal(1000);
  const store = await openStore({ idb, local });
  assert.equal(store.kind, "big");
  const big = { photo: "x".repeat(9_000_000) };
  assert.equal(await store.set("draft", big), true, "room for photos localStorage has no room for");
  assert.deepEqual(await store.get("draft"), big);
  idb.full = true;
  assert.equal(await store.set("draft", { photo: "y".repeat(2000) }), false, "neither has room: not saved, and it says so");
  assert.deepEqual(await store.get("draft"), big, "what was there is still there");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(await store.set("draft", { small: 1 }), true, "a small one fits in localStorage");
  assert.deepEqual(await store.get("draft"), { small: 1 }, "and is the newer of the two");
});

test("forge editor: with no IndexedDB the store falls back, and with neither it says none", async () => {
  const small = await openStore({ idb: null, local: fakeLocal(1000) });
  assert.equal(small.kind, "small");
  assert.equal(await small.set("draft", { a: 1 }), true);
  assert.deepEqual(await small.get("draft"), { a: 1 });
  assert.equal(await small.set("draft", { a: "x".repeat(2000) }), false);
  const none = await openStore({ idb: null, local: null });
  assert.deepEqual([none.kind, await none.set("draft", { a: 1 }), await none.get("draft")], ["none", false, null]);
  // One that never answers, and one that refuses.
  assert.equal((await openStore({ idb: { open: () => ({}) }, local: fakeLocal(), wait: 5 })).kind, "small");
  assert.equal((await openStore({ idb: { open() { throw new Error("SecurityError"); } }, local: fakeLocal() })).kind, "small");
  // A draft an earlier version left in localStorage is found, and moves over when saved again.
  const local = fakeLocal(); local.setItem("draft", JSON.stringify({ forge: 1 }));
  const store = await openStore({ idb: fakeIdb(), local });
  assert.deepEqual(await store.get("draft"), { forge: 1 });
  await store.set("draft", { forge: 1, b: 2 });
  assert.equal(local.getItem("draft"), null);
  assert.deepEqual(await store.get("draft"), { forge: 1, b: 2 });
});

test("forge editor: Undo takes one action at a time, only typing goes together, and an edit ends Redo", () => {
  let now = 0;
  const h = createHistory({ limit: 3, gap: 1000, now: () => now });
  h.record("a"); h.record("b");                       // two taps at the same moment
  assert.equal(h.undo("c"), "b");
  assert.equal(h.undo("b"), "a");
  assert.equal(h.undo("a"), undefined);
  assert.equal(h.redo("a"), "b");
  assert.equal(h.canRedo, true);
  h.record("b");                                      // an edit (or Start over) after Undo
  assert.equal(h.canRedo, false);
  assert.equal(h.redo("x"), undefined);
  const t = createHistory({ gap: 1000, now: () => now });
  t.record("", "title"); t.record("H", "title"); now += 900; t.record("Hi", "title");
  assert.equal(t.undo("Hi!"), "", "typing in one field is one step");
  t.record("", "title"); now += 1500; t.record("H", "title"); t.record("Ho", "price"); t.record("Ho", null); t.record("Ho2", "price");
  assert.deepEqual([t.undo("z"), t.undo("z"), t.undo("z"), t.undo("z"), t.undo("z")], ["Ho2", "Ho", "Ho", "H", ""], "a pause, another field and a tap each end a run");
  for (const x of [1, 2, 3, 4, 5]) h.record(x);
  assert.deepEqual([h.undo(6), h.undo(5), h.undo(4), h.undo(3)], [5, 4, 3, undefined], "no more than the limit is kept");
});

// --------------------------------------------------------------- pictures

test("forge editor: a phone photo is made smaller, a small PNG stays as it is", async () => {
  assert.deepEqual(fitSize(4032, 3024), { width: 1600, height: 1200 });
  assert.deepEqual(fitSize(1000, 4000), { width: 400, height: 1600 });
  assert.deepEqual(fitSize(300, 200), { width: 300, height: 200 });
  const drawn = [];
  const env = (width, height, { clear = false, perPixel = 0.2 } = {}) => ({
    read: async (f) => `data:${f.type};base64,ASIS`,
    open: async () => ({ image: {}, width, height }),
    draw: (_, w, h) => { drawn.push(`${w}x${h}`); return { seeThrough: () => clear, save: (type) => `data:${type};base64,` + "A".repeat(w * h * (type === "image/png" ? 2 : perPixel)) }; },
  });
  const photo = await preparePicture({ type: "image/jpeg", size: 4_000_000 }, env(4032, 3024));
  assert.match(photo.src, /^data:image\/jpeg;/);
  assert.deepEqual([photo.width, photo.height, photo.shrunk], [1600, 1200, true]);
  const logo = await preparePicture({ type: "image/png", size: 40_000 }, env(400, 200, { clear: true }));
  assert.deepEqual([logo.src, logo.shrunk], ["data:image/png;base64,ASIS", false]);
  drawn.length = 0;
  const cutOut = await preparePicture({ type: "image/png", size: 6_000_000 }, env(3000, 3000, { clear: true }));
  assert.match(cutOut.src, /^data:image\/png;/, "see-through parts are kept");
  assert.deepEqual(drawn, ["1600x1600", "1200x1200", "800x800"], "smaller until it fits");
  assert.match((await preparePicture({ type: "image/png", size: 6_000_000 }, env(3000, 3000))).src, /^data:image\/jpeg;/, "a PNG photo with nothing see-through becomes a JPEG");
  await assert.rejects(() => preparePicture({ type: "text/plain", size: 1 }, env(1, 1)), /isn't a picture/);
  await assert.rejects(() => preparePicture({ type: "image/heic", size: 1 }, { open: async () => { throw new Error("This browser can't open that picture."); } }), /can't open that picture/);
});

// ---------------------------------------------------- the app, on a stand-in screen

class El {
  constructor(tag, text) { this.tagName = tag?.toUpperCase(); this.nodeType = tag ? 1 : 3; this.nodeValue = text; this.kids = []; this.attrs = {}; this.on = {}; this.style = {}; this.dataset = {}; this.className = ""; this.parentNode = null; }
  get childNodes() { return this.kids; }
  get firstChild() { return this.kids[0] ?? null; }
  get lastChild() { return this.kids[this.kids.length - 1] ?? null; }
  get firstElementChild() { return this.kids.find((k) => k.nodeType === 1) ?? null; }
  get nextSibling() { const k = this.parentNode?.kids; return k?.[k.indexOf(this) + 1] ?? null; }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.kids.map((k) => k.textContent).join(""); }
  set textContent(t) { this.kids = t ? [new El(null, t)] : []; }
  remove() { const k = this.parentNode?.kids; if (k) k.splice(k.indexOf(this), 1); this.parentNode = null; }
  appendChild(n) { return this.insertBefore(n, null); }
  removeChild(n) { n.remove(); }
  insertBefore(n, ref) { n.remove(); this.kids.splice(ref ? this.kids.indexOf(ref) : this.kids.length, 0, n); n.parentNode = this; return n; }
  replaceWith(n) { this.parentNode.insertBefore(n, this); this.remove(); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, f) { (this.on[k] ??= []).push(f); }
  fire(k, more = {}) { for (const f of this.on[k] ?? []) f({ target: this, currentTarget: this, preventDefault() {}, ...more }); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { top: 0, height: 0 }; }
  blur() {}
  *all() { yield this; for (const k of this.kids) if (k.nodeType === 1) yield* k.all(); }
}
// The preview's frame: counts whole pages written, and sections drawn again on their own.
function frameDoc() {
  const doc = { writes: 0, patches: 0, page: "", body: null, defaultView: { scrollY: 0, scrollTo() {} }, open() {}, close() {}, addEventListener() {}, querySelectorAll: () => [],
    write(t) { doc.writes++; doc.page = t; doc.body = { childElementCount: 1 }; },
    querySelector: (q) => ({ classList: { add() {}, remove() {} }, scrollIntoView() {}, set outerHTML(v) { doc.patches++; doc.last = v; } }) };
  return doc;
}
const settle = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

let opened = 0;
/** Opens the editor afresh, as a page load does, on the storage given. */
async function openEditor(idb) {
  const root = new El("div"), doc = frameDoc(), keep = {};
  const put = (k, v) => { keep[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
  put("document", { createElement: (t) => { const e = new El(t); if (t === "iframe") e.contentDocument = doc; return e; }, createTextNode: (t) => new El(null, t), documentElement: new El("html"), getElementById: () => root, querySelector: () => null, activeElement: null });
  put("window", {}); put("indexedDB", idb); put("localStorage", fakeLocal());
  // A note goes away after some seconds; the test is over long before that.
  const real = globalThis.setTimeout, notes = []; put("setTimeout", (f, ms, ...r) => { const id = real(f, ms, ...r); if (ms > 1000) notes.push(id); return id; });
  const heard = {}; put("addEventListener", (k, f) => { heard[k] = f; });
  await import(`../examples/forge-editor/app.js?open=${++opened}`);
  await settle();
  const find = (fn) => [...root.all()].filter(fn);
  const app = {
    root, doc, heard,
    text: () => root.textContent,
    button: (label) => find((e) => e.tagName === "BUTTON" && e.textContent.includes(label))[0],
    async press(label) { const b = app.button(label); assert.ok(b, `a button "${label}"`); assert.ok(b.attrs.disabled === undefined, `"${label}" can be pressed`); b.fire("click"); await settle(); },
    field: (id) => find((e) => e.attrs.id?.endsWith(id))[0],
    async type(id, text) { const f = app.field(id); assert.ok(f, `a field ${id}`); f.value = text; f.fire("input"); await settle(2); },
    status: () => find((e) => e.className.startsWith("status"))[0].attrs.title,
    hidden: () => find((e) => e.className.startsWith("row off")).length,
    close() { notes.forEach(clearTimeout); for (const [k, d] of Object.entries(keep)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; },
  };
  return app;
}

test("forge editor: a draft that doesn't fit is not called saved, and a published site is what opens next time", async (t) => {
  const idb = fakeIdb();
  let app = await openEditor(idb);
  t.after(() => app.close());
  await app.press("Hero banner");
  await app.type("-heading", "Mine");
  assert.equal(app.status(), "Changes not saved");
  idb.full = true; globalThis.localStorage.setItem = () => { throw new Error("QuotaExceededError"); };
  await app.press("Save draft");
  assert.match(app.text(), /NOT saved: there is no room left/);
  assert.equal(app.status(), "Changes not saved");
  let asked = 0;
  app.heard.beforeunload({ preventDefault() { asked++; } });
  assert.equal(asked, 1, "closing the page asks first");
  idb.full = false;
  await app.press("Publish…");
  await app.press("Publish now");
  assert.match(app.text(), /Published \(pretend\)/);
  await app.press("Done");
  assert.equal(app.status(), "Published");
  app.close();
  idb.data.delete("fried-forge:draft");
  app = await openEditor(idb);
  await app.press("Hero banner");
  assert.equal(app.field("-heading").value, "Mine", "the published version, not the demo shop");
  assert.equal(app.status(), "Published");
});

test("forge editor: typing draws one section again, not the whole preview", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  await app.press("Call to action");
  const { writes, patches } = app.doc;
  for (const s of ["a", "ab", "abc"]) await app.type("-heading", s);
  assert.equal(app.doc.writes, writes, "the page isn't written again");
  assert.equal(app.doc.patches, patches + 3);
  assert.match(app.doc.last, /<h2 class="lo-title">abc<\/h2>/);
});

test("forge editor: two quick taps are two Undo steps, and Start over leaves nothing to Redo", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  const eyes = [...app.root.all()].filter((e) => e.attrs["aria-label"]?.match(/^Hide (?!the)/));
  eyes[0].fire("click"); eyes[1].fire("click");
  await settle(2);
  assert.equal(app.hidden(), 2);
  await app.press("Undo");
  assert.equal(app.hidden(), 1);
  assert.equal(app.button("Redo").attrs.disabled, undefined);
  await app.press("Site");
  await app.press("Demo shop");
  [...app.root.all()].filter((e) => e.textContent === "Start over" && e.tagName === "BUTTON").pop().fire("click");
  await settle();
  assert.notEqual(app.button("Redo").attrs.disabled, undefined, "Redo is off");
  await app.press("Sections");
  assert.equal(app.hidden(), 0);
  await app.press("Undo");
  assert.equal(app.hidden(), 1, "Undo brings the draft back");
});

test("forge editor: what is changed while publishing isn't published, and closing the box doesn't claim it stopped", async (t) => {
  const idb = fakeIdb();
  const app = await openEditor(idb);
  t.after(() => app.close());
  await app.press("Hero banner");
  await app.type("-heading", "First");
  await app.press("Publish…");
  app.button("Publish now").fire("click");
  await settle(1);
  assert.match(app.text(), /can't be called back/);
  assert.equal(app.button("Cancel"), undefined);
  app.button("Close").fire("click");
  await Promise.resolve();
  assert.match(app.text(), /Still publishing/);
  const f = app.field("-heading"); f.value = "Second"; f.fire("input");
  await settle(30);
  assert.match(app.text(), /Published \(pretend\)/);
  assert.equal(app.status(), "Changes not saved");
  const hero = idb.data.get("fried-forge:live").value.pages[0].sections.find((s) => s.type === "hero");
  assert.equal(hero.settings.heading, "First");
  assert.equal(app.field("-heading").value, "Second");
});

test("forge editor: a tab that is behind is refused, and can open the live version", async (t) => {
  const idb = fakeIdb();
  const a = await openEditor(idb);
  await a.press("Publish…"); await a.press("Publish now"); await a.press("Done");
  a.close();
  const b = await openEditor(idb);
  t.after(() => b.close());
  // Another tab publishes a new heading.
  const rec = structuredClone(idb.data.get("fried-forge:live"));
  rec.value.pages[0].sections.find((s) => s.type === "hero").settings.heading = "From the other tab";
  idb.data.set("fried-forge:live", rec);
  await b.press("Hero banner");
  await b.type("-heading", "From this tab");
  await b.press("Publish…"); await b.press("Publish now");
  assert.match(b.text(), /has published since this editor last saw the live site\. Nothing was published now/);
  assert.equal(idb.data.get("fried-forge:live").value.pages[0].sections.find((s) => s.type === "hero").settings.heading, "From the other tab");
  await b.press("Open the live version");
  assert.equal(b.field("-heading").value, "From the other tab");
  await b.press("Undo");
  assert.equal(b.field("-heading").value, "From this tab");
});

test("forge editor: an emptied address keeps the old one and says so; a link to no page is marked", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  await app.press("Pages");
  await app.press("Our story");
  await app.type("-slug", "");
  assert.ok(app.field("-slug"), "the field is still there");
  assert.match(app.text(), /This page stays at \/our-story\/ until you type another/);
  await app.type("-slug", "О нас");
  assert.match(app.text(), /needs letters a-z or digits/);
  app.field("-slug").fire("blur"); await settle(2);
  assert.equal(app.field("-slug").value, "our-story");
  // On its way to /faqs/ the address is /faq/ for a letter: that page's own links must not come along.
  for (const t of ["f", "faq", "faqs"]) await app.type("-slug", t);
  await app.press("Sections");
  await app.press("Header");
  await app.press("03 FAQ");
  assert.equal(app.field("-url").value, "/faq/");
  await app.press("< Header");
  await app.press("02 Our story");
  assert.equal(app.field("-url").value, "/faqs/", "the menu follows a page's new address");
  await app.type("-url", "/our-story/");
  await app.press("Publish…");
  assert.match(app.text(), /No page has the address \/our-story\/ \(linked from Header on "Home"/);
  await app.press("Cancel");
  assert.match(app.text(), /! No page has the address \/our-story\//);
  await app.type("-url", "www.example.com");
  app.field("-url").fire("blur");
  assert.equal(app.field("-url").value, "https://www.example.com");
  assert.doesNotMatch(app.text(), /! No page/);
});

test("forge editor: a new page takes the site's header, its address follows its title, and it goes in the menu", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  await app.press("Header");
  await app.type("-shop", "Two Dice");
  await app.press("Pages");
  await app.press("Add page");
  assert.match(app.doc.page, /Two Dice/);
  await app.type("-title", "FAQ");
  assert.equal(app.field("-slug").value, "faq-2", "not the address another page has");
  await app.type("-title", "Contact us");
  assert.equal(app.field("-slug").value, "contact-us");
  await app.press("Put it in the menu");
  assert.equal(app.button("Put it in the menu"), undefined);
  await app.press("Home");
  assert.match(app.doc.page, /href="\.\/contact-us\/">Contact us</);
  await app.press("Contact us");
  await app.type("-slug", "write");
  await app.type("-title", "Write to us");
  assert.equal(app.field("-slug").value, "write", "an address of its own stays");
});

test("forge editor: another tab's saved draft isn't written over without a word", async (t) => {
  const idb = fakeIdb();
  const app = await openEditor(idb);
  t.after(() => app.close());
  await app.press("Hero banner");
  await app.type("-heading", "Mine");
  await app.press("Save draft");
  const theirs = structuredClone(idb.data.get("fried-forge:draft"));
  theirs.value.pages[0].sections.find((s) => s.type === "hero").settings.heading = "Theirs";
  idb.data.set("fried-forge:draft", theirs);
  await app.type("-heading", "Mine again");
  await app.press("Save draft");
  const stored = () => idb.data.get("fried-forge:draft").value.pages[0].sections.find((s) => s.type === "hero").settings.heading;
  assert.match(app.text(), /Another tab or window/);
  assert.equal(stored(), "Theirs");
  await app.press("Open the other one");
  assert.equal(app.field("-heading").value, "Theirs");
  assert.equal(app.status(), "Saved, not published");
  await app.press("Undo");
  assert.equal(app.field("-heading").value, "Mine again");
  await app.press("Save draft");
  assert.equal(stored(), "Mine again", "after that choice this tab's draft is the newer one");
});

test("forge editor: picking what is already picked is no Undo step, and a copy opens", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  await app.press("Hero banner");
  await app.press("(•) Left");
  assert.notEqual(app.button("Undo").attrs.disabled, undefined, "nothing to undo");
  await app.press("Sections");
  await app.press("Product grid");
  await app.press("01 Oathsworn knight");
  await app.press("Copy");
  assert.match(app.text(), /PRODUCT 2 OF 4/);
});

test("forge editor: where the browser keeps the preview apart, it is sent as text and spoken to by message", async (t) => {
  const app = await openEditor(fakeIdb());
  t.after(() => app.close());
  const frame = [...app.root.all()].find((e) => e.tagName === "IFRAME"), sent = [];
  frame.contentWindow = { postMessage: (m) => sent.push(m) };
  app.doc.open = () => { throw new Error("SecurityError"); };
  await app.press("(o)");
  assert.match(frame.srcdoc, /data-forge-section=/);
  const n = Number(frame.srcdoc.match(/forge: (\d+),/)[1]);
  const up = (m, from = frame.contentWindow) => app.heard.message({ source: from, data: { forge: n, ...m } });
  up({ ready: true });
  const hero = frame.srcdoc.match(/data-forge-section="([^"]+)" data-forge-name="Hero banner"/)[1];
  up({ tap: [hero, ""] }, {});
  await settle();
  assert.equal(app.field("-heading"), undefined, "a message from anywhere else is not listened to");
  up({ tap: [hero, ""] });
  await settle();
  await app.type("-heading", "Far away");
  assert.ok(sent.some((m) => m.forge === n && m.do[0] === "swap" && m.do[1] === hero && /Far away/.test(m.do[2])));
});
