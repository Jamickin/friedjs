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
// tab upgrading): the next write opens it again. What the disk refused is
// kept in `refused`, so that saved() can try it once more.
//
// Each tab has a copy in memory, and a change writes the whole item. So that
// a tab with an old copy doesn't undo what another tab wrote, every tab says
// which ids it has written (BroadcastChannel), and the others read those
// again into `newer`: update() puts its change on top of that. What a tab
// shows doesn't change until it changes that item itself.
const openIdb = (dbName, stores, onError, idsIn) => {
  let db = null, opening = null, started = false, failed = null, channel = null;
  const perStore = (make) => new Map(stores.map((s) => [s, make()]));
  const loaded = new Set(), reading = new Set(), inFlight = new Set();
  const nothing = () => ({ cleared: null, items: new Map(), quiet: false });
  const waiting = perStore(nothing), refused = perStore(() => new Map()), newer = perStore(() => new Map());
  const flying = perStore(() => new Map()); // id -> what the newest write on its way holds

  const track = (promise) => { inFlight.add(promise); promise.finally(() => inFlight.delete(promise)); };

  const request = (version) => new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new Error("fried-db: there is no IndexedDB here (Node, or a browser that keeps it from this page); the collections work, in memory only");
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
        // only be made in an upgrade, so open again one version up. (Again,
        // when another tab did the same for collections of its own meanwhile.)
        while (stores.some(s => !d.objectStoreNames.contains(s))) {
          const next = d.version + 1;
          d.close();
          d = await request(next).catch((err) => { if (err?.name === "VersionError") return request(undefined); throw err; });
        }
        const drop = () => { if (db === d) db = null; };
        d.onclose = drop;
        d.onversionchange = () => { d.close(); drop(); };
        db = d; failed = null;
        listen();
      })().catch((err) => { failed = { err, told: false }; throw err; }).finally(() => { opening = null; });
    }
    return opening;
  }

  function listen() {
    if (channel || typeof BroadcastChannel === "undefined") return;
    try { channel = new BroadcastChannel("fried-db:" + dbName); } catch { return; }
    /** @type {any} */ (channel).unref?.(); // (Node: don't keep a test running for it)
    channel.onmessage = ({ data }) => {
      const { store, ids } = data || {};
      if (!db || !loaded.has(store) || !Array.isArray(ids)) return;
      const mine = idsIn(store), want = new Set(ids.filter((id) => mine.has(id)));
      if (!want.size) return;
      let tx;
      try { tx = db.transaction(store, "readonly"); } catch { return; }
      reading.add(want);
      tx.oncomplete = tx.onabort = () => reading.delete(want);
      const os = tx.objectStore(store);
      // (Written here since it was asked for: that is the newest.)
      for (const id of want) { const req = os.get(id); req.onsuccess = () => { if (req.result && want.has(id)) newer.get(store).set(id, req.result); }; }
    };
  }

  // An id is about to be written here: nothing older may come back over it.
  function written(store, id) {
    refused.get(store).delete(id);
    newer.get(store).delete(id);
    for (const want of reading) want.delete(id);
  }

  function flush(store) {
    const w = waiting.get(store);
    if (!w.cleared && w.items.size === 0) return;
    if (!loaded.has(store)) {
      // It never opened (init() was rejected): said once, not at every write.
      if (failed && !failed.told && !opening) { failed.told = true; onError(failed.err, store); }
      return;
    }
    if (!db) {
      if (started) track(open().then(() => loaded.forEach(flush), (err) => onError(err, store)));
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
    waiting.set(store, nothing());
    const all = new Map((w.cleared || []).map((id) => [id, GONE])), up = flying.get(store), no = refused.get(store);
    for (const [id, item] of w.items) all.set(id, item);
    for (const [id, item] of all) up.set(id, item);
    // Is this still the newest there is for that id?
    const last = (id, item) => up.get(id) === item && !waiting.get(store).items.has(id);
    const land = (item, id) => { if (up.get(id) === item) up.delete(id); };
    track(new Promise((done) => {
      tx.oncomplete = () => {
        all.forEach(land);
        const ids = [...w.items].filter(([, item]) => item !== GONE).map(([id]) => id);
        if (channel && ids.length) channel.postMessage({ store, ids });
        done(undefined);
      };
      tx.onabort = () => {
        for (const [id, item] of all) if (last(id, item)) no.set(id, item);
        all.forEach(land);
        const only = all.size === 1 ? [...w.items.values()][0] : undefined;
        if (!w.quiet) onError(tx.error || new Error("the write was given up"), store, only === GONE ? undefined : only);
        done(undefined);
      };
    }));
    const os = tx.objectStore(store);
    if (w.cleared) os.clear();
    for (const [id, item] of w.items) {
      try { if (item === GONE) os.delete(id); else os.put(item); }
      catch (err) {
        // One that can't be stored (it holds a function): the others still are.
        all.delete(id); land(item, id);
        no.set(id, item);
        if (!w.quiet) onError(err, store, item === GONE ? undefined : item);
      }
    }
  }

  return {
    open, flush,
    put(store, items) { const w = waiting.get(store); items.forEach(i => { written(store, i.id); w.items.set(i.id, i); }); flush(store); },
    remove(store, id) { written(store, id); waiting.get(store).items.set(id, GONE); flush(store); },
    clear(store, ids) { ids.forEach((id) => written(store, id)); refused.get(store).clear(); waiting.set(store, { cleared: ids, items: new Map(), quiet: false }); flush(store); },
    /** What another tab has written over this item since this one read it, if any. */
    newer: (store, id) => newer.get(store).get(id),
    /** True once every write made so far is on the disk; what was refused before is tried again. */
    async saved() {
      if (!db) { try { await open(); } catch { return false; } }
      for (const store of stores) {
        const no = refused.get(store), w = waiting.get(store);
        if (no.size) {
          w.quiet = !w.cleared && w.items.size === 0; // (it was said when it was refused)
          for (const [id, item] of no) if (!w.items.has(id)) w.items.set(id, item);
          no.clear();
        }
        flush(store);
      }
      // (Twice: a connection that had to be opened again starts the writes.)
      for (let i = 0; i < 2; i++) await Promise.all([...inFlight]);
      return stores.every((s) => refused.get(s).size === 0);
    },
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
 * `onError(error, collection, item)` hears of a write that did not reach the
 * disk (storage full, an item that can't be stored, and then that item): it is
 * still in memory, but it will not be there after a reload, so tell whoever is
 * using the app. Without it the error goes to the console. `saved()` waits for
 * the disk, and tries again what was refused.
 *
 * @param {string} name
 * @param {string[]} [collections]
 * @param {{ onError?: (error: any, collection: string | null, item?: any) => void }} [options]
 */
export function createDatabase(name, collections = [], { onError = undefined } = {}) {
  if (!Array.isArray(collections)) throw new TypeError(`fried-db: the collections are a list of names: createDatabase("${name}", ["${collections}"])`);
  const dbState = {};
  const idb = openIdb(name, collections,
    onError || ((err, col, item) => console.error(`fried-db: ${col ? `"${name}" ${col}` : `"${name}"`}${item ? ` (id ${JSON.stringify(item.id)})` : ""} was not saved:`, err)),
    (col) => new Set(dbState[col].value.map((i) => i.id)));
  let readyPromise = null;

  const init = async () => {
    if (!readyPromise) {
      const ready = readyPromise = idb.open().then(async () => {
        for (const col of collections) {
          dbState[col].value = await idb.read(col); // Populates state and triggers UI render automatically
          idb.flush(col);
        }
      });
      // Not opened this time (refused, or a moment's trouble): the next init()
      // tries again, and writes that were waiting are said not to be saved.
      ready.catch(() => { if (readyPromise === ready) readyPromise = null; collections.forEach((col) => idb.flush(col)); });
    }
    return readyPromise;
  };

  collections.forEach(col => {
    const s = state([]);
    // Saves items under their ids: one whose id is there already takes its
    // place (as it does on disk), the others go on the end.
    const save = (items) => {
      const left = new Map(), next = s.value.slice();
      let made = true; // (an id made just now is on no other item: nothing to look for)
      for (const i of items) { if (noId(i)) i.id = newId(); else made = false; left.set(i.id, i); }
      for (let at = made ? next.length : 0; at < next.length && left.size; at++) {
        const now = left.get(next[at].id);
        if (now !== undefined) { left.delete(now.id); next[at] = now; }
      }
      s.value = left.size ? next.concat([...left.values()]) : next;
      idb.put(col, items);
    };
    let warned = false;
    const warn = (text) => { if (!warned) { warned = true; console.warn(`fried-db: "${name}" ${col}: ${text}`); } };
    const one = (item, call) => { if (Array.isArray(item)) warn(`${call}() saves one item, and was given a list; bulkInsert(list) saves each of them`); return item; };
    // "5" from a page's address or a data- attribute isn't the id 5.
    const missed = (id, call) => {
      const like = s.value.find((i) => i.id !== id && String(i.id) === String(id));
      if (like) warn(`${call}(${JSON.stringify(id)}) found nothing: that id is a ${typeof id}, and the item's is the ${typeof like.id} ${JSON.stringify(like.id)}`);
    };

    dbState[col] = {
      get value() { return s.value; },
      set value(val) { s.value = val; }, // In memory only: what is assigned here isn't saved
      
      insert: action(`db.${col}.insert`, (item) => {
        save([one(item, "insert")]); // Async background flush
        return item;
      }),
      
      // Returns the changed item, or undefined when none has that id.
      update: action(`db.${col}.update`, (id, changes) => {
        const at = s.value.findIndex((item) => item.id === id);
        if (at < 0) return void missed(id, "update");
        const item = { ...(idb.newer(col, id) || s.value[at]), ...changes }, next = s.value.slice();
        next[at] = item;
        // (Given the id of another one, it takes that one's place, as on disk.)
        s.value = item.id === id ? next : next.filter((i) => i === item || i.id !== item.id);
        if (item.id !== id) idb.remove(col, id); // it goes by another id now
        idb.put(col, [item]);
        return item;
      }),
      
      // Save under the item's id: the one with that id is replaced (all of
      // it, not merged), or the item is added when none has it yet. A game's
      // one save slot, a setting kept by name: no "is it there yet?" branch.
      put: action(`db.${col}.put`, (item) => {
        save([one(item, "put")]);
        return item;
      }),

      remove: action(`db.${col}.remove`, (id) => {
        const next = s.value.filter(item => item.id !== id);
        if (next.length === s.value.length) missed(id, "remove");
        s.value = next;
        idb.remove(col, id);
      }),
      
      bulkInsert: action(`db.${col}.bulkInsert`, (items) => { save(items); }),

      clear: action(`db.${col}.clear`, () => {
        const ids = s.value.map((i) => i.id);
        s.value = [];
        idb.clear(col, ids);
      })
    };
  });

  return {
    init,
    /**
     * Has everything written so far reached the disk? Resolves true when it
     * has, false when something was refused or the database never opened. What
     * was refused before is tried again first, so this is also "Try again".
     * @returns {Promise<boolean>}
     */
    saved: async () => {
      if (!readyPromise) return false;
      try { await readyPromise; } catch { return false; }
      return idb.saved();
    },
    collections: dbState
  };
}
