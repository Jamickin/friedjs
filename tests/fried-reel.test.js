import test from "node:test";
import assert from "node:assert/strict";
import { createReel } from "../addons/fried-reel.js";

const SHOTS = [{ id: "a", dur: 2, cues: [[0, "start"], [0.5, "mid-a"]] }, { id: "b", dur: 1 }, { id: "c", dur: 3, cues: [[0.25, "c1"], [1, "end-c"]] }];

test("fried-reel: where it is at any time: which shot, how far through, how many seconds in", () => {
  const r = createReel(SHOTS);
  assert.equal(r.length, 6);
  assert.deepEqual(r.at(0), { index: 0, shot: SHOTS[0], u: 0, local: 0, start: 0 });
  assert.equal(r.at(1).u, 0.5);
  assert.equal(r.at(2).index, 1, "a shot starts where the last one ends");
  assert.equal(r.at(2.5).u, 0.5);
  const c = r.at(4.5);
  assert.equal(c.index, 2); assert.equal(c.local, 1.5); assert.equal(c.start, 3); assert.equal(c.u, 0.5);
  assert.equal(r.at(99).index, 2); assert.equal(r.at(99).u, 1, "past the end: the end of the last shot");
  assert.equal(r.at(-1).index, 0, "before the start: the start");
  assert.equal(r.playing, false); assert.equal(r.time, -1);
});

test("fried-reel: each cue fires once, in order, however big the steps; it ends after its tail, once", () => {
  const heard = [], ends = [];
  const r = createReel(SHOTS, { onCue: (name, shot, i) => heard.push(name + "@" + shot.id + i), tail: 0.5 });
  r.play(() => ends.push("done"));
  assert.equal(r.playing, true); assert.equal(r.time, 0);
  r.step(0); assert.deepEqual(heard, ["start@a0"], "a cue at the very start fires on the first step");
  r.step(0.99); assert.deepEqual(heard, ["start@a0"]);
  r.step(0.02); assert.deepEqual(heard, ["start@a0", "mid-a@a0"]);
  r.step(10); assert.deepEqual(heard, ["start@a0", "mid-a@a0", "c1@c2", "end-c@c2"], "a long step fires everything it passes, in order");
  assert.deepEqual(ends, ["done"]); assert.equal(r.playing, false);
  r.step(1); assert.deepEqual(ends, ["done"], "ended once");
  // Played again, it starts afresh; the tail holds the last frame.
  r.play(() => ends.push("again")); r.step(6.2); assert.equal(r.playing, true, "within its tail"); r.step(0.4); assert.equal(r.playing, false);
  assert.equal(heard.filter((h) => h.startsWith("start")).length, 2, "its cues fire again on a new play");
});

test("fried-reel: skipped, it ends at once and its onDone runs once; skipping a stopped reel does nothing", () => {
  let n = 0;
  const r = createReel(SHOTS);
  r.skip(); assert.equal(n, 0);
  r.play(() => n++); r.step(1); r.skip(); r.skip();
  assert.equal(n, 1); assert.equal(r.playing, false);
  r.play(); r.step(10); assert.equal(r.playing, false, "no onDone: it simply ends");
});

test("fried-reel: a shot with no length is refused (it made a reel that never ended)", () => {
  assert.throws(() => createReel([{ id: "a", dur: 1 }, { id: "b" }]), /shot 1 needs dur/);
});

test("fried-reel: cues fire in the order they come, however they are listed; a bad one is said, not swallowed", () => {
  const got = [], real = console.warn, said = []; console.warn = (m) => said.push(m);
  try {
    const r = createReel([{ dur: 1, cues: [[0.9, "late"], [0.1, "early"], "bell"] }], { onCue: (n) => got.push(n) });
    r.play(); r.step(2);
  } finally { console.warn = real; }
  assert.deepEqual(got, ["early", "late"]);
  assert.equal(said.length, 1); assert.match(said[0], /bell/);
});

test("fried-reel: a clock that goes back or is not a number stands still, and it still ends once", () => {
  let done = 0;
  const r = createReel([{ dur: 1 }]);
  r.play(() => done++); r.step(-1); r.step(NaN);
  assert.equal(r.playing, true); assert.equal(r.time, 0);
  r.step(1); assert.equal(done, 1);
});

test("fried-reel: with no shots it says so quietly and ends at once", () => {
  let done = 0; const r = createReel([]);
  assert.equal(r.at().shot, null); r.play(() => done++); r.step(0); assert.equal(done, 1);
});
