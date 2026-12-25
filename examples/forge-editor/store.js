// Where the editor keeps drafts and the published version: IndexedDB, which
// has room for photos, or, in a browser that has none (or won't open it), its
// small localStorage. `set` answers true only once the browser says the data
// is stored, so the editor never calls a draft saved that isn't. (fried-db
// isn't used here because its writes don't report a failure.)

const DB = "fried-forge", KV = "kv";

/** localStorage, or null where the browser refuses it. */
export function localStore() {
  try { const l = globalThis.localStorage; l.setItem("fried-forge:test", "1"); l.removeItem("fried-forge:test"); return l; } catch { return null; }
}

function openDb(idb, wait) {
  return new Promise((resolve) => {
    let over = false;
    const end = (db) => { if (over) { db?.close?.(); return; } over = true; clearTimeout(timer); resolve(db); };
    const timer = setTimeout(() => end(null), wait); // some browsers never answer in private windows
    try {
      const req = idb.open(DB, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(KV)) req.result.createObjectStore(KV); };
      req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); end(req.result); };
      req.onerror = () => end(null);
    } catch { end(null); }
  });
}

/**
 * Opens the store: { kind, get(key), set(key, value) }, both async. `kind` is
 * "big" (IndexedDB), "small" (localStorage, about 5 MB) or "none" (nothing is
 * kept when the page closes). `set` gives true or false; when IndexedDB is
 * full or broken it tries localStorage. `get` gives the newest value of the two.
 * opts: { idb?, local?, wait? } (the browser's own unless given).
 */
export async function openStore(opts = {}) {
  let idb = null;
  try { idb = opts.idb !== undefined ? opts.idb : globalThis.indexedDB; } catch { /* refused */ }
  const local = opts.local !== undefined ? opts.local : localStore();
  const wait = opts.wait ?? 3000;
  let db = idb ? await openDb(idb, wait) : null;

  const inDb = (mode, fn) => new Promise((resolve, reject) => {
    const tx = db.transaction(KV, mode), req = fn(tx.objectStore(KV));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("not stored"));
  });
  // Phones drop the connection of a page left in the background: open it again once.
  const tryDb = async (mode, fn) => {
    if (!idb || !db) return { ok: false };
    try { return { ok: true, value: await inDb(mode, fn) }; } catch { db = await openDb(idb, wait); }
    if (!db) return { ok: false };
    try { return { ok: true, value: await inDb(mode, fn) }; } catch { return { ok: false }; }
  };
  const small = (key) => {
    try {
      const v = JSON.parse(local.getItem(key));
      if (v == null) return null;
      return typeof v.at === "number" && "value" in v ? v : { at: 0, value: v }; // an earlier version kept the bare value
    } catch { return null; }
  };

  return {
    kind: db ? "big" : local ? "small" : "none",
    async get(key) {
      const a = (await tryDb("readonly", (s) => s.get(key))).value, b = small(key);
      return (a && b ? (b.at > a.at ? b : a) : a ?? b)?.value ?? null;
    },
    async set(key, value) {
      const entry = { at: Date.now(), value };
      if ((await tryDb("readwrite", (s) => s.put(entry, key))).ok) {
        try { local?.removeItem(key); } catch { /* it is older, so it doesn't matter */ }
        return true;
      }
      try { local.setItem(key, JSON.stringify(entry)); return true; } catch { return false; }
    },
  };
}
