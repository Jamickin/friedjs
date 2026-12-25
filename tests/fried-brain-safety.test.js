// examples/brain keeps what is written: a crash in the middle of a line, two
// processes on one file, a page that is behind or has no server, a phone on
// the same network. Each test is a way the brain once lost or hid something.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, existsSync, rmSync, symlinkSync, utimesSync, readdirSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { request } from "node:http";
import { hostname, tmpdir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { openBrainFile } from "../examples/brain/store.mjs";
import { createBrainServer } from "../examples/brain/server.mjs";
import * as page from "../examples/brain/view.js";
import { createBrain, readBrainLog } from "../addons/fried-brain.js";

const STORE = new URL("../examples/brain/store.mjs", import.meta.url).href;
const withDir = async (fn) => { const d = mkdtempSync(join(tmpdir(), "fried-brain-")); try { return await fn(join(d, "brain.jsonl"), d); } finally { rmSync(d, { recursive: true, force: true }); } };

// ----- the file

test("brain file: an entry written after half a line is on a line of its own", () => withDir((file) => {
  openBrainFile(file).brain.note("p", "one");
  appendFileSync(file, '{"id":"n-cut","type":"no'); // the power went
  const b = openBrainFile(file);
  assert.equal(b.bad, 1);
  b.brain.note("p", "after the crash");
  const c = openBrainFile(file);
  assert.deepEqual(c.brain.entries.map((e) => e.title), ["one", "after the crash"]);
  assert.equal(c.bad, 1, "the half line is counted, not hidden");
  // A whole record that only lacked its line end is kept.
  writeFileSync(file, readFileSync(file, "utf8").trimEnd());
  openBrainFile(file).brain.note("p", "three");
  assert.equal(openBrainFile(file).brain.entries.length, 3);
}));

test("brain file: compacting moves lines it can't read beside the file, and leaves nothing else behind", () => withDir((file, d) => {
  const a = openBrainFile(file);
  a.brain.note("p", "one");
  appendFileSync(file, '{"id":"i-1","type":"idea","title":"from a later version"}\n');
  a.compact();
  assert.equal(openBrainFile(file).bad, 0);
  assert.match(readFileSync(file + ".unreadable", "utf8"), /from a later version/);
  assert.deepEqual(readdirSync(d).sort(), ["brain.jsonl", "brain.jsonl.unreadable"]);
}));

test("brain file: what another process adds is read on from where the last read ended; a file written anew is read whole", () => withDir((file) => {
  const a = openBrainFile(file), b = openBrainFile(file);
  const same = (what) => { b.refresh(); assert.deepEqual(b.brain.toJSONL(), openBrainFile(file).brain.toJSONL(), what); assert.equal(b.lines, readFileSync(file, "utf8").split("\n").filter(Boolean).length, what); };
  const kept = a.brain.note("p", "first"); same("made");
  for (let i = 0; i < 30; i++) {
    if (i % 3 === 0) a.brain.update(kept.id, { body: "é".repeat(i) }); else if (i % 7 === 0) a.brain.remove(a.brain.note("q", "gone").id); else a.brain.note("p", "n" + i);
    if (i % 4 === 0) b.brain.note("p", "from b " + i);
    same("step " + i);
  }
  appendFileSync(file, '{"id":"n-cut","ty\n'); same("a bad line"); assert.equal(b.bad, 1);
  appendFileSync(file, '{"id":"n-half"'); same("half a line"); a.brain.note("p", "after it"); same("and one after it"); assert.equal(b.bad, 2);
  // Edited by hand in place: longer, but not only at its end.
  writeFileSync(file, readFileSync(file, "utf8").replaceAll('"title":"first"', '"title":"first, by hand"')); same("edited");
  assert.equal(b.brain.get(kept.id).title, "first, by hand");
  a.compact(); same("compacted"); a.brain.note("p", "last"); same("and written to again");
}));

test("brain file: opening and reading never write; a file taken away while it is open comes back whole with the next write", () => withDir((file, d) => {
  openBrainFile(file); assert.deepEqual(readdirSync(d), []);
  const s = openBrainFile(file);
  for (let i = 0; i < 5; i++) s.brain.note("p", "n" + i);
  const before = readFileSync(file, "utf8");
  const r = openBrainFile(file); r.brain.search("n1"); r.brain.context("p"); r.refresh();
  assert.equal(readFileSync(file, "utf8"), before);
  rmSync(file);
  s.brain.note("p", "after"); // wrote this one alone, and the rest went with the process
  assert.equal(openBrainFile(file).brain.entries.length, 6);
}));

test("brain tools start through a link to the folder", { skip: process.platform === "win32" && "links need rights there" }, () => withDir((file, d) => {
  symlinkSync(new URL("..", import.meta.url).pathname, join(d, "fried"));
  const r = spawnSync(process.execPath, [join(d, "fried", "examples/brain/mcp.mjs")], { input: '{"jsonrpc":"2.0","id":1,"method":"ping"}\n', env: { ...process.env, BRAIN_FILE: file }, timeout: 20_000 });
  assert.match(String(r.stdout), /"id":1,"result"/); // ended at once, without a word
}));

const WORKER = `
  const { openBrainFile } = await import(process.argv[1]);
  const [, , file, who] = process.argv;
  const s = openBrainFile(file);
  for (let i = 0; i < 60; i++) { if (who === "compact") s.compact(); else s.brain.note("p", who + i); }
`;
const worker = (file, who) => new Promise((go) => spawn(process.execPath, ["--input-type=module", "-e", WORKER, STORE, file, who], { stdio: "inherit" }).on("exit", go));

test("brain file: two processes writing while a third compacts lose nothing, and every write is new to a cursor taken before it", () => withDir(async (file) => {
  const watch = openBrainFile(file), seen = new Set();
  let cursor = "";
  const look = () => { watch.refresh(); const c = watch.brain.changesSince(cursor); cursor = c.cursor; for (const e of c.entries) seen.add(e.id); };
  const timer = setInterval(look, 1);
  assert.deepEqual(await Promise.all([worker(file, "a"), worker(file, "b"), worker(file, "compact")]), [0, 0, 0]);
  clearInterval(timer); look();
  const back = readBrainLog(readFileSync(file, "utf8"));
  assert.equal(back.entries.length, 120);
  assert.equal(back.bad, 0);
  assert.equal(seen.size, 120, "nothing went by the one who only asked what changed");
}));

test("brain file: a write waits for its turn, takes over a lock left behind, and writes nothing when it gives up", () => withDir((file) => {
  const lock = file + ".lock";
  const held = (pid, host = hostname()) => writeFileSync(lock, JSON.stringify({ pid, host }));
  const s = openBrainFile(file, /** @type {any} */ ({ waitMs: 60 }));
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  held(gone);
  s.brain.note("p", "its process is gone");
  assert.equal(existsSync(lock), false);
  held(process.pid);
  assert.throws(() => s.brain.note("p", "someone is at it"), /busy/);
  assert.deepEqual(s.brain.entries.map((e) => e.title), ["its process is gone"], "not shown as if it was written");
  held(1, "another-computer");
  assert.throws(() => s.brain.note("p", "can't tell from here"), /busy/);
  const longAgo = Date.now() / 1000 - 120;
  utimesSync(lock, longAgo, longAgo);
  s.brain.note("p", "too old to be anyone's");
  assert.equal(openBrainFile(file).brain.entries.length, 2);
}));

test("brain file: a change is made to what the file holds now, and an import is written whole or not at all", () => withDir((file) => {
  const a = openBrainFile(file), b = openBrainFile(file);
  const t = a.brain.task("p", "Fix login", "short");
  b.refresh();
  a.brain.update(t.id, { body: "Long findings" });
  b.brain.done(t.id); // b hasn't looked again
  const now = openBrainFile(file).brain.get(t.id);
  assert.equal(now.body, "Long findings");
  assert.equal(now.status, "done");
  const before = readFileSync(file, "utf8");
  assert.throws(() => a.write(() => { a.brain.note("p", "half of it"); throw new Error("stopped"); }), /stopped/);
  assert.equal(readFileSync(file, "utf8"), before);
  assert.equal(a.brain.entries.length, 1);
}));

test("brain file: what is written while the file is being read is not missed", () => withDir((file) => {
  const s = openBrainFile(file);
  s.brain.note("p", "one");
  // Another process writes right after this one has read the text and before it is done with it.
  const line = JSON.stringify({ id: "n-between", type: "note", project: "p", title: "between", ts: "2026-12-01T00:00:00.000Z", updated: "2026-12-01T00:00:00.000Z" }) + "\n";
  appendFileSync(file, line.replace("n-between", "n-other"));
  const parse = JSON.parse;
  let done = false;
  JSON.parse = (...a) => { if (!done) { done = true; appendFileSync(file, line); } return parse(...a); };
  try { s.refresh(); } finally { JSON.parse = parse; }
  s.refresh();
  assert.ok(s.brain.get("n-between"));
}));

// ----- the server

const H = { authorization: "Bearer tok", "content-type": "application/json" };
const served = (fn, o = {}) => withDir(async (file) => {
  const s = createBrainServer({ file, port: 0, token: "tok", ...o });
  const at = await s.listen();
  try { return await fn(s, at.url, at); } finally { s.server.closeAllConnections(); await s.close(); }
});
const post = async (url, path, data) => { const r = await fetch(url + path, { method: "POST", headers: H, body: JSON.stringify(data) }); return { status: r.status, ...(await r.json()) }; };

test("brain server: a change posts only its fields; the same field changed meanwhile is refused and shown", () => served(async (s, url) => {
  const t = s.brain.task("p", "Fix login", "short");
  s.brain.update(t.id, { body: "Long findings", tags: ["auth"] });
  const ok = await post(url, "/api/change", { id: t.id, set: { status: "done" }, was: { status: "open" } });
  assert.equal(ok.status, 200);
  assert.equal(ok.entry.body, "Long findings");
  assert.equal(s.brain.get(t.id).status, "done");
  const no = await post(url, "/api/change", { id: t.id, set: { status: "dropped" }, was: { status: "open" } });
  assert.equal(no.status, 409);
  assert.deepEqual(no.differs, ["status"]);
  assert.equal(no.entry.status, "done");
  assert.equal(s.brain.get(t.id).status, "done");
  assert.equal((await post(url, "/api/change", { id: t.id, remove: true, updated: t.updated })).status, 409, "deleting what someone changed since");
  assert.ok(s.brain.get(t.id));
  assert.equal((await post(url, "/api/change", { id: t.id, remove: true, updated: s.brain.get(t.id).updated })).status, 200);
  assert.equal((await post(url, "/api/change", { id: t.id, set: { status: "open" }, was: { status: "done" } })).gone, true, "not brought back to life");
  assert.equal(s.brain.entries.length, 0);
}));

test("brain server: a record it refuses is not in the file, one or many", () => served(async (s, url) => {
  assert.equal((await post(url, "/api/record", { record: { id: "n-x", type: "note", title: "no project" } })).status, 400);
  const good = { id: "n-1", type: "note", project: "p", title: "good", ts: "2026-12-01T00:00:00.000Z" };
  assert.equal((await post(url, "/api/record", { records: [good, { id: "n-2", type: "memo" }] })).status, 400);
  assert.equal(s.brain.entries.length, 0);
  assert.equal(existsSync(s.file), false);
  assert.equal((await post(url, "/api/record", { records: [good] })).taken, 1);
}));

const askAs = (host, port, name, headers = {}) => new Promise((go, no) => { request({ host, port, path: "/api/log", headers: { host: name, ...headers } }, (r) => { r.resume(); r.on("end", () => go(r.statusCode)); }).on("error", no).end(); });
const lan = Object.values(networkInterfaces()).flatMap((l) => l || []).find((a) => a.family === "IPv4" && !a.internal)?.address;

test("brain server: opened to the network it answers at its own addresses only, and still wants the key", { skip: !lan && "this machine has no network address" }, () => served(async (s, url, { port, urls }) => {
  assert.equal(await askAs(lan, port, `${lan}:${port}`, H), 200);
  assert.equal(await askAs(lan, port, `${lan}:${port}`), 401);
  assert.equal(await askAs("127.0.0.1", port, `localhost:${port}`, H), 200);
  assert.equal(await askAs(lan, port, `evil.example:${port}`, H), 403, "a name someone points here");
  assert.equal(await askAs(lan, port, `${lan}:${port + 1}`, H), 403);
  assert.equal(await askAs(lan, port, `0.0.0.0:${port}`, H), 403);
  assert.ok(urls.includes(`http://${lan}:${port}`), "it says where a phone can open it");
}, { host: "0.0.0.0" }));

test("brain server: on this computer only, a network address is refused", { skip: !lan && "this machine has no network address" }, () => served(async (s, url) => {
  assert.equal(await askAs("127.0.0.1", new URL(url).port, `${lan}:${new URL(url).port}`, H), 403);
}));

test("brain server: opened with no key it asks for one", () => served(async (s, url) => {
  const r = await fetch(url + "/", { redirect: "manual" });
  assert.equal(r.headers.get("location"), "/examples/brain/index.html?token=");
}));

// ----- the page

const textOf = (v) => (v == null || v === false ? "" : typeof v !== "object" ? String(v) : (v.children || []).map(textOf).join(" "));
function byKey(v, key) {
  if (!v || typeof v !== "object") return undefined;
  if (v.props?.key === key) return v;
  for (const c of v.children || []) { const f = byKey(c, key); if (f) return f; }
}
const type = (app, field, value) => byKey(byKey(app.view(), field), "i").props.oninput({ target: { value } });
const remote = async (url, o = {}) => (await import("../examples/brain/remote.js")).openRemoteBrain({ key: "tok", base: url, ...o });

test("brain page: it says Saved only when the server says so, and keeps what was typed when it doesn't", () => served(async (s, url) => {
  let down = false;
  const far = await remote(url, { fetch: (...a) => (down ? Promise.reject(new TypeError("offline")) : fetch(...a)) });
  const app = page.createBrainApp(far.brain, { store: far.store });
  app.actions.setTab("add");
  type(app, "fProject", "Oak & Iron"); type(app, "fTitle", "Written while the server is off");
  down = true;
  const going = byKey(app.view(), "save").props.onclick();
  assert.equal(app.state.notice.value, "", "nothing said before the answer");
  assert.match(textOf(byKey(app.view(), "save")), /Saving/);
  assert.equal(byKey(app.view(), "save").props.disabled, true);
  await going;
  assert.equal(app.state.notice.value, "");
  assert.match(textOf(byKey(app.view(), "err")), /Not saved.*didn't answer.*still here/);
  assert.equal(byKey(byKey(app.view(), "fTitle"), "i").props.value, "Written while the server is off");
  assert.equal(far.brain.entries.length, 0, "not shown in the log as if it was there");
  down = false;
  await byKey(app.view(), "save").props.onclick();
  assert.equal(app.state.notice.value, "Saved");
  assert.equal(app.state.tab.value, "log");
  assert.equal(byKey(byKey((app.actions.setTab("add"), app.view()), "fTitle"), "i").props.value, "");
  assert.deepEqual(s.brain.entries.map((e) => e.title), ["Written while the server is off"]);
  assert.equal(s.brain.findProject("oak-iron").name, "Oak & Iron", "the project's name came with it");
}));

test("brain page: an answer that got lost doesn't make two entries", () => served(async (s, url) => {
  let lose = true;
  const far = await remote(url, { fetch: async (...a) => { const r = await fetch(...a); if (lose && String(a[0]).endsWith("/api/record")) { lose = false; throw new TypeError("gone"); } return r; } });
  const fields = { type: "note", project: "p", title: "once", body: "", tags: "" };
  await assert.rejects(far.store.add(fields), /didn't answer/);
  assert.equal((await far.store.add(fields)).title, "once");
  assert.equal(s.brain.entries.length, 1);
  await far.store.add(fields);
  assert.equal(s.brain.entries.length, 2, "written again on purpose it is another entry");
}));

test("brain page: behind a session's edit it changes its own field, and says so when the same one changed", () => served(async (s, url) => {
  const t = s.brain.task("p", "Fix login", "short"), u = s.brain.task("p", "Other");
  const far = await remote(url), app = page.createBrainApp(far.brain, { store: far.store });
  s.brain.update(t.id, { body: "Long findings a session wrote" });
  await app.actions.setStatus(far.brain.get(t.id), "done");
  assert.equal(s.brain.get(t.id).body, "Long findings a session wrote");
  assert.equal(s.brain.get(t.id).status, "done");
  assert.equal(far.brain.get(t.id).body, "Long findings a session wrote", "and the page has caught up");
  s.brain.update(u.id, { status: "dropped" });
  await app.actions.setStatus(far.brain.get(u.id), "done");
  assert.equal(s.brain.get(u.id).status, "dropped");
  assert.match(textOf(byKey(app.view(), "problem")), /Not changed.*status is now "dropped"/);
  assert.equal(far.brain.get(u.id).status, "dropped");
  s.brain.update(u.id, { body: "why it was dropped" });
  await app.actions.reallyDelete(far.brain.get(u.id));
  assert.ok(s.brain.get(u.id));
  assert.match(app.state.problem.value, /Not deleted/);
  await app.actions.reallyDelete(far.brain.get(u.id));
  assert.equal(s.brain.get(u.id), null, "asked again with the newest in view");
  assert.equal(app.state.problem.value, "");
}));

test("brain page: what a session or an import adds comes with the next look", () => served(async (s, url) => {
  const far = await remote(url), away = [];
  s.brain.merge({ entries: [{ id: "n-old", type: "note", project: "p", title: "imported", ts: "2026-01-01T00:00:00.000Z", updated: "2026-01-01T00:00:00.000Z" }] });
  await far.pull();
  assert.equal(far.brain.get("n-old").title, "imported");
  let down = true;
  const other = await remote(url, { fetch: (...a) => (down && String(a[0]).includes("changes") ? Promise.reject(new Error()) : fetch(...a)), onStatus: (x) => away.push(x) });
  await other.pull(); await other.pull(); down = false; await other.pull();
  assert.deepEqual(away, [true, false], "said once when the server is away, once when it is back");
  const got = readBrainLog(JSON.stringify({ id: "n-imp", type: "note", project: "p", title: "from a file", ts: "2026-02-01" }));
  assert.equal(await far.store.importLog(got), 1);
  assert.equal(s.brain.get("n-imp").title, "from a file");
}));

test("brain page: an entry deleted elsewhere goes, a line that can't be read is told of, and an empty brain says how to start", () => served(async (s, url) => {
  const far = await remote(url);
  const app = page.createBrainApp(far.brain, { store: far.store, away: () => away });
  let away = false;
  assert.match(textOf(byKey(app.view(), "newBrain")), /Nothing in this brain yet/);
  byKey(app.view(), "firstEntry").props.onclick();
  assert.equal(app.state.tab.value, "add");
  assert.equal(byKey(app.view(), "away"), undefined);
  away = true;
  assert.match(textOf(byKey(app.view(), "away")), /nothing can be saved until it is back/);
  const gone = s.brain.note("p", "to go"); s.brain.note("p", "to stay");
  await far.pull();
  assert.equal(far.brain.entries.length, 2);
  s.brain.remove(gone.id); // (stayed on the page until it was reloaded)
  appendFileSync(s.file, '{"id":"n-cut","ty\n');
  await far.pull();
  assert.deepEqual(far.brain.entries.map((e) => e.title), ["to stay"]);
  assert.equal(far.bad, 1);
}));

test("brain page: a wrong key asks for the right one", () => served(async (s, url) => {
  await assert.rejects(remote(url, { key: "wrong" }), (e) => e.kind === "key");
  await assert.rejects(remote("http://127.0.0.1:1"), (e) => e.kind === "away");
  const keys = [];
  const door = page.createDoor({ why: "wrong", onKey: (k) => keys.push(k) });
  assert.match(textOf(door.view()), /isn't the right one/);
  byKey(door.view(), "openDoor").props.onclick();
  assert.match(textOf(door.view()), /Paste the key first/);
  for (const value of ["abc123 ", "http://127.0.0.1:4848/?token=abc123"]) {
    byKey(door.view(), "keyInput").props.oninput({ target: { value } });
    byKey(door.view(), "openDoor").props.onclick();
  }
  assert.deepEqual(keys, ["abc123", "abc123"]);
  let again = 0;
  byKey(page.createDoor({ why: "away", onRetry: () => again++ }).view(), "retry").props.onclick();
  assert.equal(again, 1);
}));

test("brain page: the project box can be emptied when a project is picked, and a bad import says what is wrong", async () => {
  const brain = createBrain({ name: "page-box" });
  brain.project("friedjs");
  const app = page.createBrainApp(brain, { readFile: async (f) => f });
  app.actions.setProject("friedjs"); app.actions.setTab("add");
  const box = () => byKey(byKey(app.view(), "fProject"), "i").props.value;
  assert.equal(box(), "friedjs");
  type(app, "fProject", "");
  assert.equal(box(), "");
  type(app, "fTitle", "x");
  byKey(app.view(), "save").props.onclick();
  assert.match(textOf(byKey(app.view(), "err")), /project/);
  await app.actions.importLog('{"id":"n-1","type":"note","project":"p","title":"a"}\n{"id":"n-2","type":"note","title":"b"}');
  assert.match(app.state.problem.value, /Not imported.*n-2.*no project/);
  assert.equal(brain.entries.length, 0);
  await app.actions.importLog("hello");
  assert.match(app.state.problem.value, /isn't a brain log/);
});
