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
