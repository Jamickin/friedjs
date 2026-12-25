import { createDatabase } from "../../addons/fried-db.js";

// A stand-in IndexedDB for fried-db's tests: it has versions, sorted keys,
// transactions that can be made to fail, and connections that close.
export function fakeIndexedDB() {
  const dbs = new Map(), later = (fn) => setTimeout(fn, 1);
  const fake = {
    dbs, refuse: false, failWrites: null, failReads: false, open: null, connections: [],
  };
  fake.open = (name, version) => {
    const req = {};
    if (fake.refuse) { const e = new Error("denied"); e.name = "SecurityError"; throw e; }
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
          if (mode === "readwrite") later(() => { if (fake.failWrites) { tx.error = new Error(fake.failWrites); tx.onabort && tx.onabort(); } else { for (const op of ops) op(); tx.oncomplete && tx.oncomplete(); } });
          else later(() => later(() => tx.oncomplete && tx.oncomplete()));
          tx.objectStore = () => ({
            put: (item) => { const copy = structuredClone(item); ops.push(() => st.set(copy.id, copy)); },
            get(id) { const r = {}; later(() => { r.result = structuredClone(st.get(id)); r.onsuccess && r.onsuccess(); }); return r; }, delete: (id) => ops.push(() => st.delete(id)), clear: () => ops.push(() => st.clear()),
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
export const settle = () => new Promise((r) => setTimeout(r, 20));
export async function withDb(run) {
  const before = globalThis.indexedDB, fake = globalThis.indexedDB = fakeIndexedDB();
  try { await run(fake); } finally { globalThis.indexedDB = before; }
}
export const opened = async (name, cols, opts) => { const d = createDatabase(name, cols, opts); await d.init(); return d.collections; };
