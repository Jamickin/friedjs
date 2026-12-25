import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "../addons/fried-db.js";
import { withDb, opened, settle } from "./helpers/fake-idb.js";

// No IndexedDB in Node: without init() the collections work in memory only.
// The tests that need a disk use a stand-in (each was seen in Chromium first).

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

test("fried-db: two databases in one page each write to their own", () => withDb(async (idb) => {
  const a = await opened("app", ["books", "settings"]), b = await opened("app-notes", ["notes"]);
  a.books.put({ id: "alice", title: "Alice" });       // threw "no store books in app-notes" when they shared one connection
  b.notes.put({ id: "alice|rabbit", text: "Late." });
  await settle();
  assert.deepEqual([...idb.dbs.get("app").stores.get("books").keys()], ["alice"]);
  assert.deepEqual([...idb.dbs.get("app-notes").stores.get("notes").keys()], ["alice|rabbit"]);
  assert.deepEqual((await opened("app", ["books", "settings"])).books.value.map((x) => x.id), ["alice"], "read back on the next visit");
}));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Until the other tabs have heard of a write (and read it again).
const heard = async (name, write) => {
  const ear = new BroadcastChannel("fried-db:" + name), got = new Promise((r) => { ear.onmessage = r; });
  write(); await got; await wait(60); ear.close();
};
const disk = async (name, col) => (await opened(name, [col]))[col].value;

test("fried-db: two tabs changing different fields of one item keep both, and neither tab's screen changes by itself", () => withDb(async () => {
  const one = await opened("tabs", ["n"]);
  one.n.insert({ id: "a", x: 1, y: 1 }); await settle();
  const two = await opened("tabs", ["n"]);
  await heard("tabs", () => one.n.update("a", { x: 2 }));
  assert.deepEqual(two.n.value, [{ id: "a", x: 1, y: 1 }], "nothing moves in a tab nobody touched");
  two.n.update("a", { y: 2 }); await wait(40);
  assert.deepEqual(await disk("tabs", "n"), [{ id: "a", x: 2, y: 2 }]);
  assert.deepEqual(two.n.value, [{ id: "a", x: 2, y: 2 }], "what it shows is what it saved");
  // Its own later write is the newest, whatever it heard before; put replaces the whole item, as ever.
  await heard("tabs", () => one.n.update("a", { x: 3 }));
  two.n.put({ id: "a", only: 1 }); two.n.update("a", { z: 1 }); await wait(40);
  assert.deepEqual(await disk("tabs", "n"), [{ id: "a", only: 1, z: 1 }]);
}));

test("fried-db: saved() says whether everything is on the disk, and tries again what was refused", () => withDb(async (idb) => {
  const said = [], db = createDatabase("say", ["n"], { onError: (e, col, item) => said.push([e.message, col, item?.id]) }), n = db.collections.n;
  n.insert({ id: "early" });
  assert.equal(await db.saved(), false, "init() was never called");
  const ready = db.init();
  assert.equal(await db.saved(), true, "waits for init");
  await ready;
  idb.failWrites = "QuotaExceededError";
  n.insert({ id: "big", v: 1 });
  assert.equal(await db.saved(), false);
  assert.deepEqual(said, [["QuotaExceededError", "n", "big"]], "said once, not again for the second try");
  idb.failWrites = null;
  n.remove("early");
  assert.equal(await db.saved(), true, "room again: the one refused is saved too");
  assert.deepEqual((await disk("say", "n")).map((x) => x.id), ["big"]);
  // An older try must not come back over what was written since.
  idb.failWrites = "QuotaExceededError";
  n.put({ id: "big", v: 2 }); await settle();
  idb.failWrites = null;
  n.put({ id: "big", v: 3 });
  assert.equal(await db.saved(), true);
  assert.deepEqual(await disk("say", "n"), [{ id: "big", v: 3 }]);
}));

test("fried-db: one item that can't be stored doesn't take the others written with it", () => withDb(async () => {
  const said = [], a = await opened("mix", ["n"], { onError: (e, col, item) => said.push([e.name, item?.id]) });
  a.n.bulkInsert([{ id: "ok1" }, { id: "bad", f() {} }, { id: "ok2" }]); await settle();
  assert.deepEqual(said, [["DataCloneError", "bad"]]);
  assert.deepEqual((await disk("mix", "n")).map((x) => x.id), ["ok1", "ok2"]);
}));

test("fried-db: where storage is refused, writes are said not to be saved, once, and init() can be tried again", () => withDb(async (idb) => {
  const said = [], db = createDatabase("no", ["n"], { onError: (e, col) => said.push([e.name, col]) });
  idb.refuse = true;
  db.collections.n.insert({ id: 1 });
  await assert.rejects(db.init(), /denied/);
  db.collections.n.insert({ id: 2 }); db.collections.n.insert({ id: 3 });
  assert.deepEqual(said, [["SecurityError", "n"]]);
  assert.equal(await db.saved(), false);
  idb.refuse = false;
  await db.init();
  assert.equal(await db.saved(), true);
  assert.equal((await disk("no", "n")).length, 3);
}));

test("fried-db: two tabs that each add a collection of their own both open", () => withDb(async () => {
  await opened("grow", ["a"]);
  const [b, c] = await Promise.all([opened("grow", ["a", "b"]), opened("grow", ["a", "c"])]);
  b.b.insert({ id: 1 }); c.c.insert({ id: 1 }); await wait(40);
  assert.deepEqual([(await disk("grow", "b")).length, (await disk("grow", "c")).length], [1, 1]);
}));

test("fried-db: update gives back the changed item; an id of the wrong kind, a list for insert and a name for a list are said", () => {
  const n = createDatabase("ids", ["n"]).collections.n, said = [], warn = console.warn;
  console.warn = (t) => said.push(t);
  try {
    n.insert({ id: 5, v: 1 });
    assert.deepEqual(n.update(5, { v: 2 }), { id: 5, v: 2 });
    assert.equal(n.update("5", { v: 3 }), undefined);
    n.remove("5");
    assert.equal(n.value.length, 1);
    assert.equal(said.length, 1, "once");
    assert.match(said[0], /update\("5"\) found nothing: that id is a string, and the item's is the number 5/);
    n.insert({ id: "b" }); n.update("b", { id: 5 });
    assert.deepEqual(n.value, [{ id: 5 }], "given another one's id, it takes its place, as on disk");
    createDatabase("list", ["n"]).collections.n.insert([{ a: 1 }]);
    assert.match(said[1], /bulkInsert/);
  } finally { console.warn = warn; }
  assert.throws(() => createDatabase("x", /** @type {any} */ ("notes")), /createDatabase\("x", \["notes"\]\)/);
});
