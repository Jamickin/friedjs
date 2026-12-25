// ui()'s tag lowering (evolution/EVOLUTION.md entry 50) and the baseline
// tool's readers (tooling/baseline.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { ui } from "../fried.js";
import { parseStress, parseBench, median, tables } from "../tooling/baseline.mjs";

test("ui: a tag comes back lower case, exactly as toLowerCase gives it", () => {
  for (const t of ["li", "div", "svg", "foreignObject", "DIV", "Button", "my-widget", "MY-Widget", "h1", "x\u00C9y"]) {
    assert.equal(ui(t).tag, t.toLowerCase(), t);
  }
  const tag = "span";
  assert.equal(ui(tag).tag, tag);
});

const STRESS = `
  ℹ median over 7 trials -- create 10,000 from scratch: 3.10ms; append 1,000 onto 10,000: 2.40ms (77% of create cost)
STRESS RESULTS: 43 passed, 0 failed
`;
const BENCH = `
  • 1,000 compound cards (4,000 DOM elements): 3.54 ms (1,131,502 elements/sec)
  • 5,000 compound cards (20,000 DOM elements): 17.83 ms (1,121,846 elements/sec)
  • 20,000 compound cards (80,000 DOM elements): 31.06 ms (2,575,906 elements/sec)
  • 50,000 compound cards (200,000 DOM elements): 103.37 ms (1,934,718 elements/sec)
  • 100,000 state updates + action dispatches: 9.86 ms (10,144,135 ops/sec)
  • 600 AST patch cycles (Parse + Walk + Rewrite): 294.27 ms (0.49 ms/op, 2,039 ops/sec)
  • Patched source length: 8,933 characters
  • Final AST Syntax Validity: ✅ VALID
  • Heap Used:  84.29 MB
  • Heap Total: 118.85 MB
  • RSS:        183.13 MB
`;

test("baseline: reads stress.js and benchmark.js output", () => {
  assert.deepEqual(parseStress(STRESS), { passed: 43, failed: 0, create: 3.1, append: 2.4 });
  const b = parseBench(BENCH);
  assert.equal(b.c1k, 3.54); assert.equal(b.c50k, 103.37); assert.equal(b.churn, 9.86); assert.equal(b.patch, 294.27);
  assert.equal(b.length, "8,933"); assert.equal(b.valid, "VALID"); assert.equal(b.rss, 183.13);
  assert.throws(() => parseStress("nothing here"), /not recognised/);
  assert.throws(() => parseBench("nothing here"), /not recognised/);
});

test("baseline: medians and the tables baseline.md holds", () => {
  assert.equal(median([4, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2);
  const s = parseStress(STRESS), b = parseBench(BENCH);
  const md = tables([s, { ...s, append: 2.0 }], [b, b], { node: "v0.0.0", when: "2026-12-23" });
  assert.match(md, /Recorded on 2026-12-23, Node v0\.0\.0/);
  assert.match(md, /\| Assertions \| 43 passed, 0 failed \|/);
  assert.match(md, /\| Append 1,000 onto 10,000 \(median of 7\) \| 2 ms \(runs: 2\.4, 2\) \|/);
  assert.match(md, /\| 600 patcher AST cycles \(parse \+ walk \+ rewrite\) \| 294\.27 \| 294\.27, 294\.27 \|/);
});
