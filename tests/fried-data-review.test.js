// What the review of 25 Dec 2026 found in the data, book, 3D and fire
// add-ons (0.30.0). Each of these failed before its fix; the database ones
// were seen first in a real browser's IndexedDB.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { createDatabase } from "../addons/fried-db.js";
import { createVirtualList } from "../addons/fried-virtual.js";
import { readEpub, decodeEntities, joinPath, xhtmlBlocks } from "../addons/fried-epub.js";
import { createMarcher, createCamera, ellipsoid, plane } from "../addons/fried-march.js";
import { createMesh, readStl, writeStl } from "../addons/fried-mesh.js";
import { createReel } from "../addons/fried-reel.js";
import { createTapeWriter } from "../addons/fried-tape.js";
import { createFire } from "../addons/fried-fire.js";
import { createGrid } from "../addons/fried-grid.js";

// -- fried-db, on an IndexedDB that has versions, sorted keys, transactions
// that can be made to fail, and connections that close --
function fakeIndexedDB() {
  const dbs = new Map(), later = (fn) => setTimeout(fn, 1);
  const fake = {
    dbs, failWrites: null, failReads: false, open: null, connections: [],
  };
  fake.open = (name, version) => {
    const req = {};
    later(() => {
      let db = dbs.get(name);
      const from = db ? db.version : 0, to = version || from || 1;
      if (!db) { db = { version: 0, stores: new Map() }; dbs.set(name, db); }
      const conn = {
        closed: false, get version() { return db.version; },
        close() { conn.closed = true; },
        objectStoreNames: { contains: (s) => db.stores.has(s) },
        createObjectStore: (s) => db.stores.set(s, new Map()),
        transaction(s, mode) {
          if (conn.closed) { const e = new Error("closing"); e.name = "InvalidStateError"; throw e; }
          if (!db.stores.has(s)) { const e = new Error("no store " + s); e.name = "NotFoundError"; throw e; }
          const st = db.stores.get(s), tx = {}, ops = [];
          if (mode === "readwrite") later(() => { if (fake.failWrites) { tx.error = new Error(fake.failWrites); tx.onabort && tx.onabort(); } else for (const op of ops) op(); });
          tx.objectStore = () => ({
            put: (item) => ops.push(() => st.set(item.id, structuredClone(item))), delete: (id) => ops.push(() => st.delete(id)), clear: () => ops.push(() => st.clear()),
            getAll() { const r = {}; later(() => { if (fake.failReads) { tx.error = new Error("read failed"); tx.onabort && tx.onabort(); return; } r.result = [...st.keys()].sort().map((k) => structuredClone(st.get(k))); r.onsuccess(); }); return r; },
          });
          return tx;
        },
      };
      fake.connections.push(conn);
      req.result = conn;
      if (to > from) { for (const c of fake.connections) if (c !== conn && !c.closed && c.onversionchange) c.onversionchange(); db.version = to; req.onupgradeneeded({ target: req }); }
      req.onsuccess();
    });
    return req;
  };
  return fake;
}
const settle = () => new Promise((r) => setTimeout(r, 20));
async function withDb(run) {
  const before = globalThis.indexedDB, fake = globalThis.indexedDB = fakeIndexedDB();
  try { await run(fake); } finally { globalThis.indexedDB = before; }
}
const opened = async (name, cols, opts) => { const d = createDatabase(name, cols, opts); await d.init(); return d.collections; };

test("fried-db: a list comes back in the order it was made", () => withDb(async () => {
  const a = await opened("todo", ["items"]);
  for (let i = 0; i < 40; i++) a.items.insert({ i });
  await settle();
  const b = await opened("todo", ["items"]);
  assert.deepEqual(b.items.value.map((x) => x.i), Array.from({ length: 40 }, (_, i) => i));
}));

test("fried-db: what is written before init() has finished is kept, over what was saved", () => withDb(async () => {
  const a = await opened("place", ["n"]);
  a.n.put({ id: "p", v: "old" }); a.n.put({ id: "gone", v: 1 });
  await settle();
  const d = createDatabase("place", ["n"]);
  const ready = d.init();
  d.collections.n.put({ id: "p", v: "new" }); d.collections.n.insert({ id: "q", v: 2 }); d.collections.n.remove("gone");
  await ready; await settle();
  assert.deepEqual(d.collections.n.value.map((x) => x.id + x.v), ["pnew", "q2"]);
  assert.deepEqual((await opened("place", ["n"])).n.value.map((x) => x.id + x.v), ["pnew", "q2"]);
  // Cleared before it was read: nothing of the old comes back.
  const e = createDatabase("place", ["n"]), r = e.init();
  e.collections.n.clear(); e.collections.n.insert({ id: "z", v: 3 });
  await r; await settle();
  assert.deepEqual((await opened("place", ["n"])).n.value.map((x) => x.id), ["z"]);
}));

test("fried-db: a write that doesn't reach the disk is said, and the next one still tries", () => withDb(async (idb) => {
  const said = [];
  const a = await opened("full", ["n"], { onError: (err, col) => said.push([err.message, col]) });
  idb.failWrites = "QuotaExceededError";
  a.n.insert({ id: "big" }); await settle();
  assert.deepEqual(said, [["QuotaExceededError", "n"]]);
  assert.equal(a.n.value.length, 1, "still in memory");
  idb.failWrites = null;
  a.n.insert({ id: "small" }); await settle();
  assert.deepEqual([...idb.dbs.get("full").stores.get("n").keys()], ["small"]);
}));

test("fried-db: a connection the browser closed is opened again", () => withDb(async (idb) => {
  const a = await opened("drop", ["n"]);
  idb.connections[0].close();                                     // (without a word)
  a.n.put({ id: "1" }); await settle();
  idb.connections[1].close(); idb.connections[1].onclose();       // (saying so)
  a.n.put({ id: "2" }); await settle();
  assert.deepEqual([...idb.dbs.get("drop").stores.get("n").keys()], ["1", "2"]);
}));

test("fried-db: a collection added in a later version of the app, with an old tab still open", () => withDb(async () => {
  const old = await opened("app", ["notes"]);
  old.notes.put({ id: "1" }); await settle();
  const now = await opened("app", ["notes", "tags"]);
  assert.equal(now.notes.value.length, 1);
  now.tags.put({ id: "t" }); old.notes.put({ id: "2" }); await settle();
  const again = await opened("app", ["notes", "tags"]);
  assert.deepEqual([again.notes.value.length, again.tags.value.length], [2, 1]);
}));

test("fried-db: a read that fails is a rejected init(), not one that never ends", () => withDb(async (idb) => {
  idb.failReads = true;
  await assert.rejects(createDatabase("bad", ["n"]).init(), /read failed/);
}));

test("fried-db: ids: 0 is one, an insert under one that is there replaces it, an update may change it", () => withDb(async () => {
  const a = await opened("ids", ["n"]);
  assert.equal(a.n.insert({ id: 0, v: 1 }).id, 0);
  a.n.insert({ id: "a", v: 1 }); a.n.insert({ id: "a", v: 2 });
  a.n.bulkInsert([{ id: "a", v: 3 }, { id: "b", v: 1 }]);
  assert.deepEqual(a.n.value.map((x) => x.id + ":" + x.v), ["0:1", "a:3", "b:1"]);
  a.n.update("b", { id: "c" }); await settle();
  assert.deepEqual((await opened("ids", ["n"])).n.value.map((x) => String(x.id)), ["0", "a", "c"]);
}));

// -- fried-virtual --
test("fried-virtual: a list that shrinks, comes back or changes height always shows rows", () => {
  const raf = globalThis.requestAnimationFrame, RO = globalThis.ResizeObserver;
  let resized = null;
  globalThis.requestAnimationFrame = (fn) => (fn(0), 0);
  globalThis.ResizeObserver = /** @type {any} */ (class { constructor(fn) { resized = fn; } observe() {} disconnect() { resized = null; } });
  try {
    const items = Array.from({ length: 5000 }, (_, i) => i);
    const box = (scrollTop, clientHeight) => ({ scrollTop, clientHeight, on: null, addEventListener(_, fn) { this.on = fn; }, removeEventListener() { this.on = null; } });
    const list = createVirtualList({ itemHeight: 20 });
    const a = box(0, 400);
    list.attach(a);
    a.scrollTop = 60000; a.on();
    assert.equal(list.slice(items).start, 2994);
    const few = list.slice(items.slice(0, 30));
    assert.ok(few.rows.length >= 20 && few.end === 30 && few.bottom === 0, "filtered down to 30 while far down: its last rows");
    a.clientHeight = 1400; resized();
    assert.ok(list.slice(items).rows.length >= 70, "taller: more rows");
    list.attach(null); list.attach(box(0, 400));
    assert.equal(list.slice(items).start, 0, "a new element starts at its own top");
    const hidden = createVirtualList({ itemHeight: 20 });
    globalThis.innerHeight = 800;
    hidden.attach(box(0, 0));
    assert.ok(hidden.slice(items).rows.length < 100, "attached while hidden: a screenful, not all 5,000");
  } finally { globalThis.requestAnimationFrame = raf; globalThis.ResizeObserver = RO; delete globalThis.innerHeight; }
});

// -- fried-epub --
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let offset = 0;
  const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  for (const [name, text] of files) {
    const raw = typeof text === "string" ? enc.encode(text) : text, data = new Uint8Array(deflateRawSync(raw)), nm = enc.encode(name);
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(8), ...u32(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0)]);
    parts.push(local, nm, data);
    dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(8), ...u32(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nm);
    offset += local.length + nm.length + data.length;
  }
  const size = dir.reduce((n, p) => n + p.length, 0);
  return new Uint8Array(Buffer.concat([...parts, ...dir, new Uint8Array([...u32(0x06054b50), ...u32(0), ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(offset), ...u16(0)])]));
}
const book = (pages, extra = [], items = "") => makeZip([
  ["META-INF/container.xml", `<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>`],
  ["o.opf", `<package><metadata><dc:title>T</dc:title></metadata><manifest>${items}${pages.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine>${pages.map((_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`],
  ...pages.map((p, i) => [`c${i}.xhtml`, p]), ...extra,
]);

test("fried-epub: pages in the encoding they say; names never encoded; every heading kept", async () => {
  const latin = Uint8Array.from(`<?xml version="1.0" encoding="ISO-8859-1"?><html><body><p>caf\u00e9</p></body></html>`, (c) => c.charCodeAt(0));
  const wide = new Uint8Array([0xff, 0xfe, ...[...`<html><body><p>na\u00efve</p></body></html>`].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
  const two = `<html><body><h1>Chapter 1</h1><h2>The Boy Who Lived</h2><p>Mr</p></body></html>`;
  const { chapters } = await readEpub(book([latin, wide, two], [], `<item id="x" href="100%.jpg" media-type="image/jpeg"/>`));
  assert.deepEqual(chapters[0].paragraphs, ["café"]);
  assert.deepEqual(chapters[1].paragraphs, ["naïve"]);
  assert.equal(chapters[2].title, "Chapter 1");
  assert.deepEqual(chapters[2].paragraphs, ["The Boy Who Lived", "Mr"]);
  assert.equal(joinPath("a/b.opf", "100%.jpg"), "a/100%.jpg");
});

test("fried-epub: a locked book and one made to fill the memory are refused; a scrambled font isn't a lock", async () => {
  const lock = (uri) => [["META-INF/encryption.xml", `<encryption><enc:EncryptedData><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>`]];
  const page = `<html><body><p>Hi</p></body></html>`;
  await assert.rejects(readEpub(book([page], lock("c0.xhtml"))), /locked \(DRM\)/);
  assert.equal((await readEpub(book([page], lock("fonts/a.otf")))).chapters.length, 1);
  await assert.rejects(readEpub(book([new Uint8Array(70 * 1024 * 1024).fill(32)])), /too big/);
});

test("fried-epub: named characters, capitals and all; a doctype with a list in it", () => {
  assert.equal(decodeEntities("na&iuml;ve f&ecirc;te ma&ntilde;ana &Eacute;tienne &trade; &euro;5 &constructor;"), "naïve fête mañana Étienne ™ €5 &constructor;");
  assert.deepEqual(xhtmlBlocks(`<!DOCTYPE html [ <!ENTITY pub "x"> ]><html><body><p>By me</p></body></html>`).map((b) => b.text), ["By me"]);
});

// -- 3D --
const scene = (more) => ({ camera: { pos: [0, 0, 3], look: [0, 0, 0], fov: 40 }, shapes: [ellipsoid([0, 0, 0], [0.5, 0.5, 0.5])], surface: () => ({ color: 0xffffff }), ...more });

test("fried-march: a scene with nothing behind it, a black surface, and a light that keeps its own shadow", () => {
  const g = createGrid(40, 16);
  const m = createMarcher();
  const { hits, cells } = m.render(g, scene({}));
  assert.ok(hits > 0 && hits < cells);
  assert.equal(m.depth[0], Infinity);
  let seen = null;
  m.render(g, scene({ surface: () => ({ color: 0 }), sun: { dir: [0, 0, -1], col: [1, 1, 1] } }), { pick: (c) => { seen = c.albedo; return { ch: 35, fg: c.albedo }; } });
  assert.equal(seen, 0, "black is a colour");
  const red = { p: [2, 2, 2], col: [1, 0, 0], power: 3, r: 5, shadows: true }, green = { p: [-2, 1.5, 1], col: [0, 1, 0], power: 3, r: 5, shadows: true };
  const reds = (lights) => { const out = []; createMarcher().render(g, scene({ lights, planes: [plane([0, 1, 0], -0.5)], camera: { pos: [0, 1.5, 3], look: [0, -0.3, 0], fov: 50 } }), { pick: (c) => { out.push(c.light[0]); return { ch: 35, fg: 0 }; } }); return out; };
  assert.deepEqual(reds([red, green]), reds([red]), "another light changes no red");
});

test("fried-march: a camera looking straight down sees", () => {
  const cam = createCamera({ pos: [0, 3, 0], look: [0, 0, 0], fov: 40 }, { cols: 40, rows: 20 });
  const right = cam.project([0.5, 0, 0]), up = cam.project([0, 0, -0.5]);
  assert.ok(right[0] > 20 && Math.abs(right[1] - 10) < 1e-9, "+x is right");
  assert.ok(up[1] < 10 && Math.abs(up[0] - 20) < 1e-9, "-z is up, as on a map");
});

test("fried-mesh: STL files as programs really write them, and damaged ones named", () => {
  const good = writeStl(createMesh(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), { name: "solid thing" });
  const longer = new Uint8Array(good.length + 2); longer.set(good);
  assert.equal(readStl(longer).triangles, 2, "two bytes more");
  assert.throws(() => readStl(good.subarray(0, good.length - 40)), /cut short/);
  assert.equal(readStl(new TextEncoder().encode("SOLID A\nFACET NORMAL 0 0 1\nOUTER LOOP\nVERTEX 0 0 0\nVERTEX 1 0 0\nVERTEX 0 1 0\nENDLOOP\nENDFACET\nENDSOLID A")).triangles, 1);
  assert.equal(readStl(new TextEncoder().encode("solid empty\nendsolid empty")).triangles, 0);
  const wild = good.slice(); new DataView(wild.buffer).setFloat32(96, Infinity, true);
  assert.throws(() => readStl(wild), /nowhere sensible/);
  assert.throws(() => readStl(new TextEncoder().encode("solid a\nfacet\nvertex 0 0 0\nvertex 1e39 0 0\nvertex 0 1 0\nendsolid")), /nowhere sensible/);
});

test("fried-reel, fried-tape: two cues at one moment both fire; a tape's rate is a whole number", () => {
  const said = [], reel = createReel([{ dur: 1, cues: [[0.5, { say: 1 }], [0.5, { say: 2 }]] }], { onCue: (c) => said.push(c.say) });
  reel.play(); reel.step(0.6); reel.step(0.1);
  assert.deepEqual(said, [1, 2]);
  for (const fps of [12.5, 0.5, 0, NaN]) assert.throws(() => createTapeWriter({ cols: 2, rows: 2, fps }), /whole number/);
});

test("fried-fire: a fire made shorter keeps burning, and one bad number doesn't put it out", () => {
  const fire = createFire(40, 60, { sources: [{ x: 10, y: 57, width: 20 }] });
  fire.resize(40, 30).setSources([{ x: 10, y: 27, width: 20 }]);
  let t = 0, out = 0;
  for (let i = 0; i < 600; i++) { fire.update(t += 1 / 24); if (i > 100 && fire.top(10, 29) >= 27) out++; }
  assert.equal(out, 0, "out for " + out + " of 500 steps");
  const before = fire.ticks;
  fire.update(undefined); fire.update(NaN);
  fire.update(t += 1);
  assert.ok(fire.ticks > before, "still burning");
  fire.setSources([{ x: 10, y: 27, width: 20, power: NaN }]);
  fire.update(t += 1);
  assert.ok(Number.isFinite(fire.heat(20, 26)));
});
