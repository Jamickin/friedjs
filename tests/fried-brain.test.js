import test from "node:test";
import assert from "node:assert/strict";
import { createBrain, brainId, brainLine, readBrainLog, brainTools, estimateTokens, slugify, BRAIN_TYPES } from "../addons/fried-brain.js";
import { createToolRegistry } from "../addons/server/fried-tools.js";

// No IndexedDB in Node, so the brain's collections stay in memory (as in
// fried-db.test.js). A clock that moves a minute a call keeps times apart.
const DAY = 86_400_000;
function clockFrom(iso, step = 60_000) { let t = Date.parse(iso); return { now: () => (t += step), set: (s) => { t = Date.parse(s); } }; }
let n = 0;
const brainAt = (iso = "2026-12-01T09:00:00Z") => { const c = clockFrom(iso); return { brain: createBrain({ name: "t" + n++, now: c.now }), clock: c }; };

test("fried-brain: projects by slug, name, alias and working folder", () => {
  const { brain } = brainAt();
  const p = brain.project("Fried JS", { aliases: ["fried", "fried.js"], paths: ["Documents/GitHub/friedjs", "Desktop\\friedjs"] });
  assert.equal(p.id, "fried-js");
  assert.equal(brain.findProject("fried-js").name, "Fried JS");
  assert.equal(brain.findProject("FRIED.JS").id, "fried-js", "an alias, any case");
  assert.equal(brain.findProject("nothing"), null);
  assert.equal(brain.projectFor("C:\\Users\\james\\Documents\\GitHub\\friedjs\\addons").id, "fried-js", "a folder under a registered path");
  assert.equal(brain.projectFor("/home/me/Desktop/friedjs").id, "fried-js");
  assert.equal(brain.projectFor("/home/me/Desktop/friedjs-old"), null, "a longer folder name is another folder");
  brain.project("pivot", { paths: ["Documents/GitHub"] });
  assert.equal(brain.projectFor("/x/Documents/GitHub/friedjs").id, "fried-js", "the longest matching path wins");
  brain.project("fried", { aliases: "engine" });
  assert.deepEqual(brain.findProject("fried-js").aliases, ["fried", "fried.js", "engine"], "aliases added, not replaced");
  assert.throws(() => brain.project("!!!"), /letter or digit/);
  assert.equal(slugify("Ünïcode  Prøject!"), "unicode-pr-ject");
});

test("fried-brain: entries of each type, ids by type, tasks start open, unknown projects registered", () => {
  const { brain } = brainAt();
  const s = brain.log("garden shed", "Cut the roof boards", "Six boards, 1.2 m each.", { tags: ["Wood", "wood", "roof"] });
  assert.match(s.id, /^s-[0-9a-z]+$/);
  assert.equal(s.type, "session");
  assert.equal(s.project, "garden-shed");
  assert.deepEqual(s.tags, ["wood", "roof"], "tags lower case, once each");
  assert.equal(brain.findProject("garden shed").name, "garden shed", "registered on the way");
  const t = brain.task("garden-shed", "Buy screws");
  assert.equal(t.status, "open");
  assert.match(t.id, /^t-/);
  assert.match(brain.handoff("garden-shed", "Roof half done").id, /^h-/);
  assert.match(brain.decide("garden-shed", "Use galvanised screws", "Plain ones rusted in a year.").id, /^d-/);
  assert.match(brain.note("garden-shed", "Neighbour lends a saw").id, /^n-/);
  assert.equal(s.status, undefined, "only tasks carry a status");
  assert.throws(() => brain.add({ type: "memo", project: "x", title: "y" }), /unknown type "memo"/);
  assert.throws(() => brain.add({ type: "note", project: "x", title: "  " }), /needs a title/);
  assert.throws(() => brain.add({ type: "note", title: "y" }), /needs a project/);
  assert.throws(() => brain.add({ type: "task", project: "x", title: "y", status: "later" }), /unknown status "later"/);
  assert.deepEqual(BRAIN_TYPES, ["session", "handoff", "task", "decision", "note"]);
  assert.throws(() => brainId("memo"), /unknown type/);
  assert.match(brainId("note", 0), /^n-0[0-9a-z]{4}$/);
});

test("fried-brain: get by id or a unique start of one, update, done, remove", () => {
  const { brain } = brainAt();
  const a = brain.task("p", "First", "", { id: "t-abc1" });
  brain.task("p", "Second", "", { id: "t-abc2" });
  assert.equal(brain.get("t-abc1").title, "First");
  assert.throws(() => brain.get("t-abc"), /starts 2 ids/);
  assert.equal(brain.get("t-zzz"), null);
  const u = brain.update("t-abc1", { title: "First, renamed", tags: "a, b", status: "doing" });
  assert.equal(u.title, "First, renamed");
  assert.deepEqual(u.tags, ["a", "b"]);
  assert.equal(u.status, "doing");
  assert.ok(u.updated > a.updated, "updated moves on");
  assert.equal(u.ts, a.ts, "made at stays");
  assert.equal(brain.done("t-abc1").status, "done");
  assert.equal(brain.update("nope", { title: "x" }), null);
  assert.throws(() => brain.update("t-abc1", { ts: "2020-01-01" }), /can't change ts/);
  assert.throws(() => brain.update("t-abc1", { status: "soon" }), /unknown status/);
  assert.throws(() => brain.update("t-abc1", { title: "" }), /needs a title/);
  assert.equal(brain.remove("t-abc2"), true);
  assert.equal(brain.remove("t-abc2"), false);
  assert.equal(brain.entries.length, 1);
});

test("fried-brain: list newest first, by project, type, status, tag and since", () => {
  const { brain } = brainAt();
  brain.log("a", "old work", "", { ts: "2026-10-01T00:00:00Z" });
  brain.task("a", "open one", "", { tags: ["ui"] });
  const doing = brain.task("a", "doing one");
  brain.update(doing.id, { status: "doing" });
  const fin = brain.task("a", "finished");
  brain.done(fin.id);
  brain.note("b", "other project");
  assert.deepEqual(brain.list({ project: "a" }).map((e) => e.title), ["finished", "doing one", "open one", "old work"]);
  assert.deepEqual(brain.list({ project: "a", status: "active" }).map((e) => e.title), ["doing one", "open one"]);
  assert.deepEqual(brain.list({ type: "task", status: "done" }).map((e) => e.title), ["finished"]);
  assert.deepEqual(brain.list({ tag: "UI" }).map((e) => e.title), ["open one"]);
  assert.deepEqual(brain.list({ since: "2026-11-01" }).length, 4);
  assert.equal(brain.list({ limit: 2 }).length, 2);
  assert.deepEqual(brain.list({ project: "nowhere" }), []);
});

test("fried-brain: search weighs titles over tags over bodies, needs every term, stems, phrases, partial fallback", () => {
  const { brain } = brainAt("2026-12-20T00:00:00Z");
  brain.decide("fried", "fried-db update does nothing for a missing id", "Use put when the item may not be there yet.", { id: "d-1" });
  brain.log("fried", "Colour cycling", "Palette ranges step; the db is untouched.", { id: "s-1", tags: ["cycle"] });
  brain.note("fried", "Tags only", "", { id: "n-1", tags: ["database", "update"] });
  brain.handoff("pivot", "Pivot handoffs moved", "The db update path in Pivot.", { id: "h-1" });
  const r = brain.search("update db");
  assert.deepEqual(r.map((x) => x.id), ["d-1", "h-1"], "both terms needed; the title hit first");
  assert.equal(r[0].snippet.includes("put"), true);
  assert.equal(brain.search("handoff").map((x) => x.id)[0], "h-1", "handoffs finds handoff by its stem");
  assert.deepEqual(brain.search("databases").map((x) => x.id), ["n-1"], "a tag hit");
  assert.deepEqual(brain.search('"missing id"').map((x) => x.id), ["d-1"], "a phrase");
  assert.deepEqual(brain.search('"id missing"'), [], "a phrase is as written");
  assert.deepEqual(brain.search("update db", { project: "pivot" }).map((x) => x.id), ["h-1"]);
  assert.deepEqual(brain.search("colour", { type: "session" }).map((x) => x.id), ["s-1"]);
  const p = brain.search("palette zebra");
  assert.deepEqual(p.map((x) => x.id), ["s-1"]);
  assert.equal(p[0].partial, true, "no entry has both: half the terms, marked partial");
  assert.deepEqual(brain.search("zebra giraffe"), []);
  assert.deepEqual(brain.search("   "), []);
  assert.deepEqual(brain.search("the update").map((x) => x.id), brain.search("update").map((x) => x.id), "common words dropped beside others");
  assert.ok(brain.search("the").length >= 1, "a lone common word is still searched for");
});

test("fried-brain: newer entries edge ahead when the words weigh the same", () => {
  const { brain, clock } = brainAt("2026-12-20T00:00:00Z");
  brain.note("x", "lamp shadows", "", { id: "n-old", ts: "2026-06-01T00:00:00Z" });
  brain.note("x", "lamp shadows", "", { id: "n-new", ts: "2026-12-19T00:00:00Z" });
  clock.set("2026-12-20T00:00:00Z");
  assert.deepEqual(brain.search("lamp").map((x) => x.id), ["n-new", "n-old"]);
});

test("fried-brain: context is the latest handoff, open tasks, decisions and work since, inside max_chars", () => {
  const { brain } = brainAt("2026-12-01T09:00:00Z");
  brain.project("friedjs", { name: "friedjs" });
  brain.log("friedjs", "Before the handoff", "", { ts: "2026-11-01T00:00:00Z" });
  brain.handoff("friedjs", "Old handoff", "stale", { ts: "2026-11-02T00:00:00Z" });
  const h = brain.handoff("friedjs", "0.26.0 merged", "main is 0.26.0; drafts 7, 9 and 10 open.", { ts: "2026-12-22T10:00:00Z" });
  const t1 = brain.task("friedjs", "Re-record the speed baseline on Node 26");
  const t2 = brain.task("friedjs", "Sprite scaling in the renderer");
  brain.update(t2.id, { status: "doing" });
  const fin = brain.task("friedjs", "Already done"); brain.done(fin.id);
  brain.decide("friedjs", "Source of truth is files on disk", "IndexedDB can't be read by a session.");
  brain.log("friedjs", "Palette pictures", "readIndexedPng and ditherToPalette.", { ts: "2026-12-22T12:00:00Z" });
  const c = brain.context("friedjs");
  assert.match(c.text, /^# Brain: friedjs \(friedjs\)\n/);
  assert.match(c.text, /## Latest handoff, 2026-12-22: 0\.26\.0 merged \[h-/);
  assert.match(c.text, /main is 0\.26\.0/);
  assert.doesNotMatch(c.text, /Old handoff|stale|Before the handoff|Already done/, "only the latest handoff and what came after it; no finished tasks");
  assert.ok(c.text.indexOf(t2.title) < c.text.indexOf(t1.title), "a task being done comes before open ones");
  assert.match(c.text, /- \[~\] Sprite scaling/);
  assert.match(c.text, /\*\*Source of truth is files on disk\*\*: IndexedDB/);
  assert.match(c.text, /## Work since the handoff \(1\)\n\n- 2026-12-22 Palette pictures/);
  assert.ok(c.ids.includes(h.id) && c.ids.includes(t1.id));
  assert.equal(c.truncated, false);
  assert.equal(c.tokens, estimateTokens(c.text));
  assert.equal(c.chars, c.text.length);
  assert.throws(() => brain.context("nowhere"), /no project "nowhere"/);
});

test("fried-brain: context stays inside its budget however much there is, and says what it left out", () => {
  const { brain } = brainAt();
  brain.handoff("big", "Huge handoff", "word ".repeat(5000));
  for (let i = 0; i < 300; i++) brain.task("big", `Task number ${i} with a fairly long title to fill the page up`);
  for (let i = 0; i < 100; i++) brain.decide("big", `Decision ${i}`, "because ".repeat(40));
  for (const maxChars of [600, 2000, 6000, 12000]) {
    const c = brain.context("big", { maxChars });
    assert.ok(c.chars <= maxChars, `${c.chars} chars within ${maxChars}`);
    assert.equal(c.truncated, true);
    assert.match(c.text, /More: brain\.search/, "the footer always fits");
    if (maxChars >= 2000) {
      assert.match(c.text, /cut; brain\.get\("h-/, "the handoff says where the rest is");
      assert.match(c.text, /- …\d+ more: brain\.list\(\{ project: "big", type: "task", status: "active" \}\)/);
    }
  }
  const tiny = brain.context("big", { maxChars: 10 });
  assert.ok(tiny.chars <= 400, "never under 400, the floor");
  const empty = brainAt().brain;
  empty.project("bare");
  assert.match(empty.context("bare").text, /No handoff yet/);
});

test("fried-brain: projects and overview, most recently active first", () => {
  const { brain, clock } = brainAt("2026-12-20T00:00:00Z");
  brain.project("quiet");
  brain.note("old", "long ago", "", { ts: "2026-01-01T00:00:00Z" });
  brain.task("busy", "one", "", { ts: "2026-12-18T00:00:00Z" });
  brain.task("busy", "two", "", { ts: "2026-12-18T01:00:00Z" });
  brain.handoff("busy", "Where it stands", "", { ts: "2026-12-19T00:00:00Z" });
  const ps = brain.projects();
  assert.deepEqual(ps.map((p) => p.id), ["busy", "old", "quiet"]);
  assert.equal(ps[0].total, 3);
  assert.equal(ps[0].open, 2);
  assert.equal(ps[0].handoff.title, "Where it stands");
  assert.equal(ps[2].total, 0);
  clock.set("2026-12-20T00:00:00Z");
  const o = brain.overview();
  assert.deepEqual(o.projects, ["busy"], "only projects active in the last 30 days");
  assert.match(o.text, /- busy \(busy\): 2 open, last 2026-12-19; handoff 2026-12-19 "Where it stands"/);
  for (let i = 0; i < 200; i++) brain.note("p" + i, "x", "", { ts: "2026-12-10T00:00:00Z" });
  const capped = brain.overview({ maxChars: 1000 });
  assert.ok(capped.chars <= 1000);
  assert.match(capped.text, /…\d+ more: brain\.projects\(\)/);
});

test("fried-brain: changesSince gives only what changed after the cursor, even in one millisecond", () => {
  const brain = createBrain({ name: "same-ms", now: () => 1_000_000 }); // a clock that never moves
  const a = brain.note("p", "a");
  const { cursor } = brain.changesSince();
  const b = brain.note("p", "b");
  brain.update(a.id, { body: "changed" });
  const next = brain.changesSince(cursor);
  assert.deepEqual(next.entries.map((e) => e.title), ["b", "a"], "in the order they changed");
  assert.ok(next.cursor > cursor);
  assert.deepEqual(brain.changesSince(next.cursor).entries, []);
  assert.notEqual(a.updated, b.updated);
});

test("fried-brain: every write reaches onWrite, and the log reads back to the same brain", () => {
  const { brain } = brainAt();
  const lines = [];
  const stop = brain.onWrite((c) => lines.push(brainLine(c.record)));
  brain.project("shed", { name: "Garden shed", paths: ["Desktop/shed"] });
  const t = brain.task("shed", "Buy screws");
  brain.done(t.id);
  const gone = brain.note("shed", "to be removed");
  brain.remove(gone.id);
  brain.decide("shed", "Galvanised", "rust");
  const log = lines.join("\n") + "\n{\"cut sho"; // a write cut short at the end
  const back = readBrainLog(log);
  assert.equal(back.bad, 1);
  assert.equal(back.entries.length, 2, "the removed note is gone, the task is there once");
  assert.equal(back.entries.find((e) => e.id === t.id).status, "done", "the last line for an id wins");
  assert.equal(back.projects[0].name, "Garden shed");
  const copy = brainAt().brain;
  copy.load(back);
  assert.deepEqual(copy.context("shed").text, brain.context("shed").text);
  assert.equal(copy.projectFor("/u/Desktop/shed").id, "shed");
  stop();
  brain.note("shed", "after stop");
  assert.equal(lines.length, 6, "no line after the listener stopped");
  const compact = readBrainLog(brain.toJSONL());
  assert.equal(compact.lines, 1 + 3, "one line a record");
  assert.equal(readBrainLog('{"id":"x","type":"memo"}\n[1]\n').bad, 2, "an unknown type, a line that is no record");
});

test("fried-brain: merge keeps the later of two copies of an entry and tells the listeners", () => {
  const one = brainAt("2026-12-01T00:00:00Z").brain, two = brainAt("2026-12-05T00:00:00Z").brain;
  const t = one.task("p", "shared", "", { id: "t-shared" });
  two.load(readBrainLog(one.toJSONL()));
  two.update("t-shared", { status: "done" });
  two.note("q", "only in two");
  const told = [];
  one.onWrite((c) => told.push(c.record.id));
  const taken = one.merge(readBrainLog(two.toJSONL()));
  assert.equal(one.get("t-shared").status, "done");
  assert.ok(one.findProject("q"));
  assert.ok(taken >= 2);
  assert.ok(told.includes("t-shared"));
  const again = one.merge(readBrainLog(two.toJSONL()));
  assert.equal(again, 0, "nothing newer the second time");
  assert.equal(t.status, "open", "records are replaced, not changed in place");
});

test("fried-brain: brainTools run through a fried-tools registry, and read-only leaves out writes", async () => {
  const { brain } = brainAt();
  const reg = createToolRegistry("brain", { agent: brainTools(brain) });
  const names = reg.listForRole("agent").map((t) => t.name);
  assert.deepEqual(names, ["brain_projects", "brain_overview", "brain_context", "brain_search", "brain_list", "brain_show", "brain_changes", "brain_add", "brain_update", "brain_project"]);
  const made = await reg.call("agent", "brain_add", { type: "decision", project: "fried", title: "Keep it stepped", body: "never blended" }, {});
  assert.equal((await reg.call("agent", "brain_show", { id: made.id.slice(0, 8) }, {})).title, "Keep it stepped");
  assert.equal((await reg.call("agent", "brain_search", { query: "stepped" }, {}))[0].id, made.id);
  assert.match((await reg.call("agent", "brain_context", { project: "fried", max_chars: 1000 }, {})).text, /Keep it stepped/);
  await reg.call("agent", "brain_project", { project: "fried", paths: ["GitHub/friedjs"] }, {});
  assert.equal((await reg.call("agent", "brain_context", { cwd: "/x/GitHub/friedjs" }, {})).project, "fried");
  const changed = await reg.call("agent", "brain_update", { id: made.id, title: "Kept stepped", body: undefined }, {});
  assert.equal(changed.title, "Kept stepped");
  assert.equal(changed.body, "never blended", "an argument left undefined changes nothing");
  assert.deepEqual(await reg.call("agent", "brain_show", { id: "zzz" }, {}), { error: 'no entry "zzz"' });
  assert.equal((await reg.call("agent", "brain_list", { project: "fried" }, {})).length, 1);
  assert.equal((await reg.call("agent", "brain_projects", {}, {}))[0].id, "fried");
  assert.ok((await reg.call("agent", "brain_changes", {}, {})).cursor);
  assert.match((await reg.call("agent", "brain_overview", { days: 9999 }, {})).text, /fried/);
  const ro = Object.keys(brainTools(brain, { write: false }));
  assert.ok(!ro.includes("brain_add") && !ro.includes("brain_update") && ro.includes("brain_search"));
});

test("fried-brain: 5,000 entries search and brief quickly", () => {
  const { brain } = brainAt("2026-01-01T00:00:00Z", 1000);
  const topics = ["grid", "light", "mesh", "cycle", "db", "router", "pointer", "raster", "look", "tape"];
  for (let i = 0; i < 5000; i++) {
    const t = topics[i % 10];
    brain.add({ type: BRAIN_TYPES[i % 5], project: "p" + (i % 20), title: `${t} change ${i}`, body: `Work on ${t} and ${topics[(i * 7) % 10]}, entry ${i}.`, tags: [t] });
  }
  let t0 = performance.now();
  const r = brain.search("mesh light", { limit: 20 });
  const searchMs = performance.now() - t0;
  t0 = performance.now();
  const c = brain.context("p3");
  const contextMs = performance.now() - t0;
  assert.equal(r.length, 20);
  assert.ok(c.chars <= 6000);
  assert.ok(searchMs < 500, `search took ${searchMs.toFixed(1)} ms`);
  assert.ok(contextMs < 500, `context took ${contextMs.toFixed(1)} ms`);
});
