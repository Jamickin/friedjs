import test from "node:test";
import assert from "node:assert/strict";
import { preload, preloadFraction } from "../addons/fried-preload.js";

const later = (v, ms = 1) => new Promise((r) => setTimeout(() => r(v), ms));

test("fried-preload: loads every part and counts them", async () => {
  const seen = [];
  const load = preload([() => later("a"), () => later("b", 5), () => later("c")], {
    onProgress: (p) => seen.push(p.loaded),
  });
  assert.deepEqual(load.progress.value, { loaded: 0, failed: 0, total: 3 });
  const out = await load.done;
  assert.deepEqual(out, ["a", "b", "c"]);
  assert.deepEqual(load.progress.value, { loaded: 3, failed: 0, total: 3 });
  assert.deepEqual(seen, [1, 2, 3]);
});

test("fried-preload: never runs more than `concurrency` at once", async () => {
  let running = 0;
  let most = 0;
  const part = () => async () => {
    running++;
    most = Math.max(most, running);
    await later(null, 3);
    running--;
  };
  await preload(Array.from({ length: 9 }, part), { concurrency: 2 }).done;
  assert.equal(most, 2);
});

test("fried-preload: retries a failed part, then counts it and goes on", async () => {
  let calls = 0;
  const flaky = async () => {
    calls++;
    if (calls < 2) throw new Error("network");
    return "ok";
  };
  const broken = async () => {
    throw new Error("gone");
  };
  const load = preload([flaky, broken, () => later("fine")]);
  const out = await load.done;
  assert.deepEqual(out, ["ok", undefined, "fine"]);
  assert.equal(calls, 2);
  assert.deepEqual(load.progress.value, { loaded: 2, failed: 1, total: 3 });
});

test("fried-preload: an empty list is already done", async () => {
  const load = preload([]);
  assert.deepEqual(await load.done, []);
  assert.equal(preloadFraction(load.progress.value), 1);
});

test("fried-preload: preloadFraction counts failed parts as finished", () => {
  assert.equal(preloadFraction({ loaded: 1, failed: 1, total: 4 }), 0.5);
  assert.equal(preloadFraction({ loaded: 4, failed: 0, total: 4 }), 1);
  assert.equal(preloadFraction(null), 1);
});

test("fried-preload: an error in onProgress is not a part that failed", async () => {
  let runs = 0;
  const was = console.error, said = [];
  console.error = (e) => said.push(e.message);
  try {
    const load = preload([async () => { runs++; return "a"; }, async () => "b"], { onProgress: () => { throw new Error("mine"); } });
    assert.deepEqual(await load.done, ["a", "b"]);
    assert.deepEqual(load.progress.value, { loaded: 2, failed: 0, total: 2 });
  } finally { console.error = was; }
  assert.equal(runs, 1, "the loader ran once");
  assert.deepEqual(said, ["mine", "mine"]);
});

test("fried-preload: an odd concurrency still loads everything", async () => {
  for (const concurrency of [0, NaN, 0.5, -3]) assert.deepEqual(await preload([async () => 1, async () => 2], { concurrency }).done, [1, 2]);
});
