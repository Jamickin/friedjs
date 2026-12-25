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
  assert.equal(slugify("Ünïcode  Prøject!"), "unicode-prøject", "accents go, other letters stay");
});

test("fried-brain: slugs of any script, however an accent was typed", () => {
  assert.equal(slugify("Cafe\u0301"), slugify("Caf\u00e9"));
  assert.equal(slugify("Caf\u00e9"), "cafe");
  assert.equal(slugify("हिन्दी पाठ"), "हिन्दी-पाठ", "a vowel sign is part of its word");
  assert.equal(slugify("Shed ❤️ 2"), "shed-2");
  const { brain } = brainAt();
  assert.equal(brain.note("作業 記録", "x").project, "作業-記録");
  const again = slugify("a long name ".repeat(20));
  assert.equal(slugify(again), again, "a slug of a slug is itself");
});

const LONG = "C:\\Users\\James\\Documents\\GitHub\\client-projects\\";
test("fried-brain: two long folder names that start the same stay two projects, titled by their last folder", () => {
  const { brain } = brainAt();
  brain.handoff(LONG + "barter", "Barter: launch plan");
  brain.handoff(LONG + "bsforge", "BSForge: redesign");
  assert.equal(brain.projectList.length, 2);
  assert.deepEqual(brain.projectList.map((p) => p.name), ["barter", "bsforge"]);
  assert.ok(brain.projectList.every((p) => p.id.length <= 48 && /-[0-9a-z]{6}$/.test(p.id)));
  assert.match(brain.context(LONG + "barter").text, /^# Brain: barter \(.*\)\n\n## Latest handoff.*launch plan/);
  assert.match(brain.context(LONG + "bsforge").text, /redesign/);
  assert.match(brain.context("barter").text, /launch plan/, "by the folder's own name too");
});

test("fried-brain: a project saved under an old, cut slug keeps its id and is still found, but not by its neighbour", () => {
  const { brain } = brainAt();
  const id = "c-users-james-documents-github-client-projects-b"; // what 0.29's drafts made
  const at = "2026-12-23T10:00:00.000Z";
  brain.load({ projects: [{ id, name: LONG + "barter", aliases: [], paths: [], ts: at, updated: at }], entries: [{ id: "n-1", type: "note", project: id, title: "old", body: "", tags: [], ts: at, updated: at }] });
  assert.equal(brain.findProject(id).id, id);
  assert.equal(brain.findProject(LONG + "barter").id, id);
  assert.equal(brain.note(LONG + "barter", "new").project, id);
  assert.notEqual(brain.note(LONG + "bsforge", "other").project, id);
  brain.project(id, { name: "Barter app" });
  assert.equal(brain.findProject(LONG + "barter").id, id, "renamed since");
  assert.notEqual(brain.findProject(LONG + "bsforge").id, id);
  brain.load({ projects: [{ id: "pr-ject", name: "Renamed", aliases: [], paths: [], ts: at, updated: at }], entries: [] });
  assert.equal(brain.findProject("Prøject").id, "pr-ject", "a letter the old slugs dropped");
});

test("fried-brain: a folder is under a registered one wherever that name stands in its path", () => {
  const { brain } = brainAt();
  brain.project("friedjs", { paths: ["friedjs"] });
  assert.equal(brain.projectFor("/home/j/friedjs/examples/friedjs-demo")?.id, "friedjs");
  assert.equal(brain.projectFor("/home/j/friedjs-old/examples"), null);
  assert.equal(brain.projectFor("/home/j/old-friedjs"), null);
});

test("fried-brain: search finds a word however its accents were typed, and doesn't cut words at their marks", () => {
  const { brain } = brainAt();
  brain.note("p", "Cafe\u0301 menu", "", { id: "n-cafe" });
  brain.note("p", "Reën in die Kaap", "", { id: "n-rain" });
  brain.note("p", "हिन्दी पाठ", "", { id: "n-hindi" });
  assert.deepEqual(brain.search("caf\u00e9").map((r) => r.id), ["n-cafe"]);
  assert.deepEqual(brain.search("reen").map((r) => r.id), ["n-rain"]);
  assert.deepEqual(brain.search("हिन्दी").map((r) => r.id), ["n-hindi"]);
  assert.deepEqual(brain.search("पानी"), [], "another word that starts with the same letter");
});

test("fried-brain: a briefing never goes over its size, and every number in it is right", () => {
  const { brain } = brainAt();
  brain.project("x", { name: "N".repeat(3000) });
  brain.note("x", "a");
  assert.ok(brain.context("x", { maxChars: 1000 }).chars <= 1000, "a very long name");
  for (let i = 0; i < 30; i++) brain.log("p", "work " + i, "b");
  for (let i = 0; i < 9; i++) brain.note("p", "note " + i);
  const c = brain.context("p");
  assert.match(c.text, /## Recent work \(30\)/);
  assert.match(c.text, /…22 more: brain\.list\(\{ project: "p", type: "session" \}\)/);
  assert.match(c.text, /## Notes \(9\)[^#]*…4 more/);
  assert.equal(c.truncated, true);
  const f = brainAt().brain;
  f.handoff("friedjs", "T".repeat(300), "state 😀 ".repeat(200));
  for (let i = 0; i < 60; i++) f.task("friedjs", `Task number ${i} with words in it`);
  for (let i = 0; i < 12; i++) f.decide("friedjs", `Decision ${i}`, "because ".repeat(i));
  for (let maxChars = 400; maxChars < 9000; maxChars += 37) {
    const { text, chars, truncated } = f.context("friedjs", { maxChars });
    assert.ok(text.length <= maxChars && chars === text.length, `${text.length} in ${maxChars}`);
    assert.match(text, /More: brain\.search/);
    for (const [title, what, total] of /** @type {[string, string, number][]} */ ([["Open tasks", "open tasks", 60], ["Decisions and gotchas", "decisions", 12]])) {
      const part = text.split(`## ${title} (${total})`)[1]?.split("\n## ")[0];
      if (part === undefined) { assert.match(text, new RegExp(`No room for: .*${total} ${what}`), `${title} is missing at ${maxChars} and nothing says so`); assert.equal(truncated, true); continue; }
      const shown = part.match(/^- (\[|\*\*)/gm)?.length || 0, more = Number(/…(\d+) more/.exec(part)?.[1] || 0);
      assert.equal(shown + more, total, `${title} at ${maxChars}`);
    }
    assert.ok(/## Latest handoff/.test(text) || /No room for: the latest handoff \(brain\.get/.test(text));
    assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(text), "no half emoji");
  }
  const big = brainAt().brain;
  for (let i = 0; i < 200; i++) big.task("p", "t".repeat(150) + i);
  assert.ok(big.context("p", { maxChars: /** @type {any} */ ("6k") }).chars <= 6000, "a size that is no number is the usual one");
});

test("fried-brain: imported records come up in changesSince, however old they are, and on every later read", () => {
  const { brain } = brainAt("2026-12-20T00:00:00Z");
  brain.note("p", "here");
  const { cursor } = brain.changesSince();
  const old = brainAt("2026-11-01T00:00:00Z").brain;
  const o = old.note("p", "from elsewhere");
  brain.merge(readBrainLog(old.toJSONL()));
  assert.deepEqual(brain.changesSince(cursor).entries.map((e) => e.id), [o.id]);
  assert.equal(brain.get(o.id).updated, o.updated, "its own time stays");
  const copy = brainAt().brain;
  copy.load(readBrainLog(brain.toJSONL()));
  assert.deepEqual(copy.changesSince(cursor).entries.map((e) => e.id), [o.id], "after a restart too");
  const next = brain.changesSince(cursor).cursor;
  brain.update(o.id, { body: "changed here" });
  assert.deepEqual(brain.changesSince(next).entries.map((e) => e.id), [o.id]);
  // A record from a clock years ahead doesn't drag this brain's times along, and can still be changed here.
  brain.merge({ entries: [{ id: "n-future", type: "note", project: "p", title: "x", ts: "2031-01-01T00:00:00.000Z", updated: "2031-01-01T00:00:00.000Z" }] });
  assert.ok(brain.note("p", "after").updated < "2027");
  assert.ok(brain.update("n-future", { title: "y" }).updated > "2031-01-01T00:00:00.000Z", "later than what it changes");
  assert.ok(brain.changesSince().cursor < "2027");
});

test("fried-brain: an import with one bad record takes nothing and says which", () => {
  const { brain } = brainAt();
  const told = [];
  brain.onWrite((c) => told.push(c));
  const log = [{ id: "n-1", type: "note", project: "p", title: "a", ts: "2026-01-01" }, { id: "n-2", type: "note", title: "no project", ts: "2026-01-01" }].map(brainLine).join("\n");
  assert.throws(() => brain.merge(readBrainLog(log)), /nothing was taken.*n-2.*no project/);
  assert.equal(brain.entries.length, 0);
  assert.equal(brain.projectList.length, 0);
  assert.equal(told.length, 0);
  assert.equal(brain.merge({ entries: [{ id: "n-9", type: "note", project: "Fried JS", title: "x", ts: "2026-01-01" }] }), 1);
  assert.equal(brain.list({ project: "Fried JS" }).length, 1, "listed under the project it was put in");
});

test("fried-brain: a project's own record takes over from the one its first entry made", () => {
  const { brain } = brainAt("2026-12-20T00:00:00Z");
  const other = brainAt("2026-12-01T00:00:00Z").brain;
  other.project("Oak & Iron", { aliases: ["oi"] });
  other.note("Oak & Iron", "first");
  brain.merge({ entries: other.entries });
  brain.merge({ projects: other.projectList });
  assert.equal(brain.findProject("oak-iron").name, "Oak & Iron");
  assert.deepEqual(brain.findProject("oi")?.aliases, ["oi"]);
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

test("fried-brain: a briefing leaves no room unused, keeps a handoff's end, and lets nothing crowd the rest out", () => {
  const { brain } = brainAt();
  // Alone, a handoff was cut at 60% of an otherwise empty page, and its end (what's next) was what went.
  brain.handoff("solo", "Only a handoff", "word ".repeat(1150) + "\n## Next\nTHE NEXT STEP");
  assert.match(brain.context("solo").text, /THE NEXT STEP/);
  assert.equal(brain.context("solo").truncated, false);
  const cut = brain.context("solo", { maxChars: 2000 });
  assert.match(cut.text, /^word[^]*cut; brain\.get\("h-[^]*THE NEXT STEP/m, "its start and its end");
  assert.equal(cut.truncated, true);
  // Ninety open tasks left no room for the decisions at all.
  for (let i = 0; i < 9; i++) brain.decide("busy", "Decision " + i, "because of this");
  for (let i = 0; i < 90; i++) brain.task("busy", `Task ${i} with a normal sort of title in it`);
  brain.handoff("busy", "h", "short");
  const busy = brain.context("busy").text;
  assert.match(busy, /## Decisions and gotchas \(9\)\n\n- \*\*Decision 8/);
  assert.match(busy, /## Open tasks \(90\)\n\n- \[ \] Task 89/);
  assert.ok(busy.length > 5700, busy.length + " of 6000 used");
  // With room to spare, the texts are there; a task being done always has its own.
  brain.task("small", "Buy screws", "Galvanised, 40 mm.");
  assert.match(brain.context("small").text, /Buy screws: Galvanised, 40 mm\./);
});

test("fried-brain: a session that handed off beside another one isn't forgotten", () => {
  const { brain } = brainAt("2026-12-10T09:00:00Z");
  brain.handoff("p", "Long ago", "", { ts: "2026-11-01T00:00:00Z" });
  const a = brain.handoff("p", "Login fixed on Safari", "");
  brain.handoff("p", "Prices moved to cents", "");
  const { text } = brain.context("p");
  assert.match(text, /## Latest handoff, 2026-12-10: Prices moved to cents/);
  assert.match(text, new RegExp(`## Other handoffs just before it \\(1\\)\\n\\n- 2026-12-10 Login fixed on Safari \\[${a.id}\\]`));
});

test("fried-brain: a question in whole sentences finds the entry; a rare word counts more than a common one", () => {
  const { brain } = brainAt();
  const d = brain.decide("p", "Prices in whole cents", "Floats lost a cent in the basket total.");
  for (let i = 0; i < 20; i++) brain.log("p", `Work on the shop page ${i}`, "keep the page and the shop in step");
  const r = brain.search("why do we keep all our prices in cents");
  assert.equal(r[0].id, d.id);
  assert.equal(brain.search("shop cents")[0].id, d.id, "partial: the rarer word first");
  const q = brain.note("p", "Slow queries", "the reel was running and it stopped");
  for (const word of ["query", "run", "stop", "queries"]) assert.equal(brain.search(word)[0]?.id, q.id, word);
  brain.note("p", "dbase notes"); const db = brain.note("p", "the db");
  assert.equal(brain.search("db")[0].id, db.id, "the word itself before one that starts with it");
});

test("fried-brain: a folder called what a project is called is that project; one that is unknown says what to do", () => {
  const { brain } = brainAt();
  assert.throws(() => brain.context("x"), /There are none yet: the first entry starts one/);
  assert.throws(() => brain.context(/** @type {any} */ (undefined)), /say which project/);
  brain.note("barter", "one");
  assert.equal(brain.note("D:\\work\\barter", "two").project, "barter", "not split over two projects");
  assert.equal(brain.context("/home/j/barter").project, "barter");
  assert.throws(() => brain.context("C:\\GitHub\\barter\\src"), /There is one called barter: .*paths: \["GitHub\/barter"\]/);
  assert.throws(() => brain.context("brater"), /no project "brater"\. There is: barter\./);
  brain.project("barter", { paths: ["GitHub/barter"] });
  assert.equal(brain.projectFor("C:\\GitHub\\barter\\src").id, "barter");
  assert.notEqual(brain.note("/clients/x/barter", "another one").project, "barter", "it has folders of its own now");
  // A long id made from a path isn't what a session has to type.
  const p = brain.note("C:\\Users\\James\\Documents\\GitHub\\bsforge", "x").project;
  assert.match(brain.context(p, { tools: true }).text, /brain_search \{ query: "<words>", project: "bsforge" \}/);
});

test("fried-brain: a log written by hand or by another program is read, and its odd parts are put right in memory", () => {
  const { brain } = brainAt();
  brain.load(readBrainLog(['{"id":"n-1","type":"note","project":"p","title":"tags as text","tags":"a, b","ts":"2026-12-01T00:00:00.000Z"}',
    '{"id":"n-2","type":"note"}', '{"id":"t-3","type":"task","project":"p","title":7,"ts":1764547200000,"tags":null}',
    '{"id":"n-4","type":"note","project":"p","title":"when?","ts":"last week"}', '{"kind":"project","id":"p"}', '{"kind":"project","id":"q","aliases":"x, y"}'].join("\n")));
  assert.deepEqual(brain.search("text").map((r) => r.id), ["n-1"]); // threw: flatMap is not a function
  assert.deepEqual(brain.list({ tag: "a" }).map((e) => e.id), ["n-1"]);
  assert.equal(brain.findProject("x").id, "q");
  assert.deepEqual(brain.list().map((e) => e.id).slice(0, 2), ["n-1", "t-3"]);
  assert.match(brain.context("p").text, /tags as text/);
  assert.match(brain.toJSONL(), /last week/, "what it said is still there");
  assert.throws(() => brain.list({ since: "yesterday" }), /can't read the time "yesterday"; write it like 2026-12-25/);
});

test("fried-brain: the tools name the tools, keep answers short, and refuse what they would have dropped", async () => {
  const { brain } = brainAt();
  const reg = createToolRegistry("brain", { agent: brainTools(brain) });
  const call = (name, args) => reg.call("agent", name, args, {});
  for (let i = 0; i < 70; i++) brain.note("p", "note " + i, "long ".repeat(300));
  const c = await call("brain_context", { project: "p", max_chars: 800 });
  assert.match(c.text, /brain_list \{ project: "p", type: "note" \}/);
  assert.doesNotMatch(c.text, /brain\./);
  const l = await call("brain_list", { project: "p", limit: 50 });
  assert.ok(JSON.stringify(l).length < 30_000, "50 long entries: their starts");
  assert.match(l[0].body, /cut: brain_show \{ id: "n-/);
  const first = await call("brain_changes", {});
  assert.deepEqual([first.entries.length, first.earlier, first.entries.at(-1).title], [50, 20, "note 69"], "the latest, not everything");
  for (let i = 0; i < 70; i++) brain.note("p", "new " + i);
  const a = await call("brain_changes", { cursor: first.cursor }), b = await call("brain_changes", { cursor: a.cursor });
  assert.deepEqual([a.entries.length, a.more, b.entries.length, b.more], [50, 20, 20, undefined], "none missed");
  await assert.rejects(call("brain_add", { type: "note", project: "p", title: "t", content: "the point of it" }), /brain_add has no "content"; it takes type, project, title, body/);
  await assert.rejects(call("brain_search", { query: "x", project: "pp" }), /no project "pp"\. There is: p\./);
  assert.match((await call("brain_add", { type: "note", project: "typo", title: "t" })).new_project, /"typo" is new.*\(p\)/);
  assert.equal((await call("brain_add", { type: "note", project: "p", title: "t" })).new_project, undefined);
  assert.match((await call("brain_update", { id: l[0].id })).error, /nothing to change/);
  assert.ok(!reg.listForRole("agent").find((t) => t.name === "brain_add").inputSchema.properties.status.enum.includes("active"), "not a status a task can have");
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

test("a search finds movie by movies and query by querying, and changes at one moment come together", () => {
  const b = createBrain();
  b.add({ type: "note", project: "p", title: "The movie list" });
  b.add({ type: "note", project: "p", title: "A slow query" });
  for (const [q, n] of [["movies", 1], ["movie", 1], ["queries", 1], ["querying", 1], ["quer", 1]]) assert.equal(b.search(q).length, n, q);
  const c = createBrain(), at = "2026-01-01T00:00:00.000Z";
  c.merge({ projects: [], entries: Array.from({ length: 30 }, (_, i) => ({ id: "n-" + i, type: "note", project: "p", title: "t" + i, body: "", tags: [], ts: at, updated: at })) });
  const changes = brainTools(c).brain_changes;
  let cursor = "2025-01-01T00:00:00.000Z", seen = 0;
  for (let i = 0; i < 9; i++) { const r = changes.run({ cursor, limit: 7 }); seen += r.entries.length; cursor = r.cursor; if (!r.more) break; }
  assert.equal(seen, 30);
});

test("the short ways to add take a body, or an object with what else there is", () => {
  const b = createBrain();
  assert.deepEqual([b.handoff("p", "one", "words").body, b.handoff("p", "two", { body: "words", tags: ["x"] }).body, b.task("p", "three", undefined, { tags: ["y"] }).tags[0]], ["words", "words", "y"]);
});
