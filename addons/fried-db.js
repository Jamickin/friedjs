import { state, action } from "../fried.js";

// Ids made here sort in the order they were made, because IndexedDB gives a
// collection back sorted by id: with plain random ids a list came back
// shuffled after every reload. ("z" puts them after the random ids that
// versions before 0.30.0 made.)
let lastMs = 0, seq = 0;
function newId() {
  const now = Date.now();
  if (now > lastMs) { lastMs = now; seq = 0; } else seq++;
  return "z" + lastMs.toString(36).padStart(9, "0") + seq.toString(36).padStart(4, "0") + Math.random().toString(36).slice(2, 6);
}
const noId = (item) => item.id == null || item.id === "";

const GONE = Symbol("removed");

// Tiny, zero-dependency IndexedDB wrapper for background persistence: one
// per database, so two databases in one page each keep their own connection
// (one shared wrapper sent every write to whichever was opened last).
//
// What is still to be written waits in `waiting`, by collection and id, and
// goes to disk as soon as there is a connection and the collection has been
// read. So a write made before init() has finished isn't lost, nor is one
// made after the browser closed the connection (site data cleared, another
// tab upgrading): the next write opens it again.
const openIdb = (dbName, stores, onError) => {
  let db = null, opening = null, started = false;
  const loaded = new Set();
  const waiting = new Map(stores.map((s) => [s, { cleared: false, items: new Map() }]));

  const request = (version) => new Promise((resolve, reject) => {
    const req = version === undefined ? indexedDB.open(dbName) : indexedDB.open(dbName, version);
    req.onupgradeneeded = (e) => {
      const d = /** @type {any} */(e.target).result;
      stores.forEach(s => {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: "id" });
      });
    };
    req.onblocked = () => onError(new Error(`fried-db: "${dbName}" is waiting for another tab that has it open`), null);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  function open() {
    started = true;
    if (!opening) {
      opening = (async () => {
        let d = await request(undefined);
        // A collection this app didn't have on an earlier visit: a store can
        // only be made in an upgrade, so open again one version up.
        if (stores.some(s => !d.objectStoreNames.contains(s))) {
          const next = d.version + 1;
          d.close();
          d = await request(next);
        }
        const drop = () => { if (db === d) db = null; };
        d.onclose = drop;
        d.onversionchange = () => { d.close(); drop(); };
        db = d;
      })().finally(() => { opening = null; });
    }
    return opening;
  }

  function flush(store) {
    const w = waiting.get(store);
    if (!loaded.has(store) || (!w.cleared && w.items.size === 0)) return;
    if (!db) {
      if (started) open().then(() => loaded.forEach(flush), (err) => onError(err, store));
      return;
    }
    let tx;
    try { tx = db.transaction(store, "readwrite"); }
    catch (err) {
      // The connection has gone without a word: try once more on a new one.
      if (err && err.name === "InvalidStateError") { db = null; flush(store); } else onError(err, store);
      return;
    }
    // (Taken off the list whatever comes of it: a picture too big for the
    // disk must not keep every later write from being saved with it.)
    waiting.set(store, { cleared: false, items: new Map() });
    tx.onabort = () => onError(tx.error || new Error("the write was given up"), store);
    try {
      const os = tx.objectStore(store);
      if (w.cleared) os.clear();
      for (const [id, item] of w.items) { if (item === GONE) os.delete(id); else os.put(item); }
    } catch (err) {
      tx.onabort = null;
      try { tx.abort(); } catch (_) {}
      onError(err, store);
    }
  }

  return {
    open, flush,
    put(store, items) { const w = waiting.get(store); items.forEach(i => w.items.set(i.id, i)); flush(store); },
    remove(store, id) { waiting.get(store).items.set(id, GONE); flush(store); },
    clear(store) { waiting.set(store, { cleared: true, items: new Map() }); flush(store); },
    // What the disk holds, with what is still waiting laid over it.
    async read(store) {
      const saved = await new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.onabort = () => reject(tx.error || new Error("the read was given up"));
      });
      const w = waiting.get(store), left = new Map(w.items), out = [];
      if (!w.cleared) for (const item of saved) {
        const now = left.get(item.id);
        left.delete(item.id);
        if (now !== GONE) out.push(now === undefined ? item : now);
      }
      for (const item of left.values()) if (item !== GONE) out.push(item);
      loaded.add(store);
      return out;
    },
  };
};

/**
 * Creates a POES fast, memory-first reactive database.
 * Reads are synchronous O(1). Writes update memory instantly, trigger UI render, 
 * and flush to native IndexedDB asynchronously in the background.
 *
 * `onError(error, collection)` hears of a write that did not reach the disk
 * (storage full, an item that can't be stored): the item is still in memory,
 * but it will not be there after a reload, so tell whoever is using the app.
 * Without it the error goes to the console.
 *
 * @param {string} name
 * @param {string[]} [collections]
 * @param {{ onError?: (error: any, collection: string | null) => void }} [options]
 */
export function createDatabase(name, collections = [], { onError = undefined } = {}) {
  const dbState = {};
  const idb = openIdb(name, collections, onError || ((err, col) => console.error(`fried-db: ${col ? `"${name}" ${col}` : `"${name}"`} was not saved:`, err)));
  let readyPromise = null;

  const init = async () => {
    if (!readyPromise) {
      readyPromise = idb.open().then(async () => {
        for (const col of collections) {
          dbState[col].value = await idb.read(col); // Populates state and triggers UI render automatically
          idb.flush(col);
        }
      });
    }
    return readyPromise;
  };

  collections.forEach(col => {
    const s = state([]);
    // Saves items under their ids: one whose id is there already takes its
    // place (as it does on disk), the others go on the end.
    const save = (items) => {
      items.forEach(i => { if (noId(i)) i.id = newId(); });
      const left = new Map(items.map(i => [i.id, i]));
      const next = s.value.map(old => {
        const now = left.get(old.id);
        if (now === undefined) return old;
        left.delete(old.id);
        return now;
      });
      s.value = left.size ? [...next, ...left.values()] : next;
      idb.put(col, items);
    };

    dbState[col] = {
      get value() { return s.value; },
      set value(val) { s.value = val; }, // For manual overwrites if needed
      
      insert: action(`db.${col}.insert`, (item) => {
        save([item]); // Async background flush
        return item;
      }),
      
      update: action(`db.${col}.update`, (id, changes) => {
        let updatedItem = /** @type {any} */ (null);
        s.value = s.value.map(item => {
          if (item.id === id) {
            updatedItem = { ...item, ...changes };
            return updatedItem;
          }
          return item;
        });
        if (!updatedItem) return;
        if (updatedItem.id !== id) idb.remove(col, id); // it goes by another id now
        idb.put(col, [updatedItem]);
      }),
      
      // Save under the item's id: the one with that id is replaced (all of
      // it, not merged), or the item is added when none has it yet. A game's
      // one save slot, a setting kept by name: no "is it there yet?" branch.
      put: action(`db.${col}.put`, (item) => {
        save([item]);
        return item;
      }),

      remove: action(`db.${col}.remove`, (id) => {
        s.value = s.value.filter(item => item.id !== id);
        idb.remove(col, id);
      }),
      
      bulkInsert: action(`db.${col}.bulkInsert`, (items) => { save(items); }),

      clear: action(`db.${col}.clear`, () => {
        s.value = [];
        idb.clear(col);
      })
    };
  });

  return {
    init,
    collections: dbState
  };
}
