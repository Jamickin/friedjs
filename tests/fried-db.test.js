import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "../addons/fried-db.js";

// No IndexedDB in Node: init() is never called, so the collections work in
// memory only (the background flush does nothing until a database is open).

test("fried-db: put adds an item the first time and replaces it after, under the same id", () => {
  const { collections } = createDatabase("put-test", ["saves"]);
  const saves = collections.saves;
  saves.put({ id: "desk", data: { stones: 1 } });
  assert.deepEqual(saves.value, [{ id: "desk", data: { stones: 1 } }]);
  saves.insert({ id: "other", data: 0 });
  saves.put({ id: "desk", data: { stones: 2 } });
  assert.deepEqual(saves.value.map((s) => s.id), ["desk", "other"], "replaced where it was, nothing added");
  assert.deepEqual(saves.value[0], { id: "desk", data: { stones: 2 } }, "replaced whole, not merged");
  const made = saves.put({ data: 3 });
  assert.equal(typeof made.id, "string");
  assert.equal(saves.value.length, 3, "no id: one is made and the item added");
});

test("fried-db: update still does nothing for an id that is not there", () => {
  const { collections } = createDatabase("update-test", ["notes"]);
  collections.notes.update("missing", { text: "x" });
  assert.deepEqual(collections.notes.value, []);
});

// A stand-in IndexedDB, enough for fried-db: each database has its own stores,
// and a transaction on a store it does not have throws, as a browser's does.
function fakeIndexedDB() {
  const dbs = new Map();
  return {
    dbs,
    open(name) {
      const req = {};
      setTimeout(() => {
        let db = dbs.get(name), fresh = false;
        if (!db) {
          fresh = true;
          const stores = new Map();
          db = {
            stores,
            objectStoreNames: { contains: (s) => stores.has(s) },
            createObjectStore: (s) => stores.set(s, new Map()),
            transaction(s) {
              if (!stores.has(s)) throw new Error(`no store "${s}" in "${name}"`);
              const st = stores.get(s);
              return { objectStore: () => ({
                put: (item) => st.set(item.id, item), delete: (id) => st.delete(id), clear: () => st.clear(),
                getAll() { const r = {}; setTimeout(() => { r.result = [...st.values()]; r.onsuccess && r.onsuccess(); }); return r; },
              }) };
            },
          };
          dbs.set(name, db);
        }
        req.result = db;
        if (fresh && req.onupgradeneeded) req.onupgradeneeded({ target: req });
        req.onsuccess && req.onsuccess();
      });
      return req;
    },
  };
}

test("fried-db: two databases in one page each write to their own", async () => {
  const before = globalThis.indexedDB;
  globalThis.indexedDB = fakeIndexedDB();
  try {
    const a = createDatabase("app", ["books", "settings"]), b = createDatabase("app-notes", ["notes"]);
    await a.init();
    await b.init();
    a.collections.books.put({ id: "alice", title: "Alice" });       // threw "no store books in app-notes" when they shared one connection
    b.collections.notes.put({ id: "alice|rabbit", text: "Late." });
    assert.deepEqual([...globalThis.indexedDB.dbs.get("app").stores.get("books").keys()], ["alice"]);
    assert.deepEqual([...globalThis.indexedDB.dbs.get("app-notes").stores.get("notes").keys()], ["alice|rabbit"]);
    const again = createDatabase("app", ["books", "settings"]);
    await again.init();
    assert.deepEqual(again.collections.books.value.map((x) => x.id), ["alice"], "read back on the next visit");
  } finally { globalThis.indexedDB = before; }
});
