// examples/brain: the file store, its server, its MCP server and its page
// (built as fried virtual nodes, no screen needed).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, appendFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBrainFile } from "../examples/brain/store.mjs";
import { createBrainServer } from "../examples/brain/server.mjs";
import { startBrainMcp } from "../examples/brain/mcp.mjs";
import { createBrainApp } from "../examples/brain/view.js";
import { sampleBrain } from "../examples/brain/samples.js";
import { createBrain, readBrainLog } from "../addons/fried-brain.js";

const dir = () => mkdtempSync(join(tmpdir(), "fried-brain-"));

test("brain example: the file store appends a line a write, reads back, and compacts", () => {
  const d = dir(), file = join(d, "sub", "brain.jsonl");
  try {
    const a = openBrainFile(file);
    const t = a.brain.task("shed", "Buy felt");
    a.brain.done(t.id);
    a.brain.note("shed", "Saw borrowed");
    assert.equal(readFileSync(file, "utf8").trim().split("\n").length, 4, "project, task, task again, note");
    const b = openBrainFile(file);
    assert.equal(b.brain.get(t.id).status, "done");
    assert.equal(b.brain.entries.length, 2);
    appendFileSync(file, '{"id":"cut');
    const c = openBrainFile(file);
    assert.equal(c.bad, 1, "a line cut short is skipped and counted");
    const { before, after } = c.compact();
    assert.equal(before, 5);
    assert.equal(after, 3, "one project and two entries");
    assert.equal(openBrainFile(file).bad, 0);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("brain example: two processes on one file see each other's writes after refresh", () => {
  const d = dir(), file = join(d, "brain.jsonl");
  try {
    const page = openBrainFile(file), agent = openBrainFile(file);
    page.brain.handoff("fried", "Page wrote this");
    assert.equal(agent.refresh(), true);
    assert.equal(agent.brain.list({ project: "fried" })[0].title, "Page wrote this");
    agent.brain.decide("fried", "Agent wrote this");
    assert.equal(agent.refresh(), false, "its own write needs no re-read");
    page.refresh();
    assert.equal(page.brain.entries.length, 2);
    const gone = page.brain.list({ type: "decision" })[0].id;
    page.brain.remove(gone);
    agent.refresh();
    assert.equal(agent.brain.get(gone), null, "a removal reaches the other copy too");
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("brain example: the server serves the page and the brain, and needs the token for the brain", async () => {
  const d = dir();
  const s = createBrainServer({ file: join(d, "brain.jsonl"), port: 0, token: "tok" });
  const { url } = await s.listen();
  const H = { authorization: "Bearer tok", "content-type": "application/json" };
  try {
    s.brain.merge(sampleBrain());
    assert.equal((await fetch(url + "/api/log")).status, 401);
    assert.equal((await fetch(url + "/api/log", { headers: { authorization: "Bearer nope" } })).status, 401);
    const log = await (await fetch(url + "/api/log", { headers: H })).text();
    assert.equal(readBrainLog(log).entries.length, sampleBrain().entries.length);
    const page = await fetch(url + "/examples/brain/index.html");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<div id="app">/);
    assert.equal((await fetch(url + "/fried.js")).status, 200);
    assert.equal((await fetch(url + "/addons/fried-brain.js")).status, 200);
    assert.equal((await fetch(url + "/examples/brain/store.mjs")).status, 404, "server code is not served");
    assert.equal((await fetch(url + "/examples/brain/../../package.json")).status, 404);
    const redirect = await fetch(url + "/?token=tok", { redirect: "manual" });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get("location"), "/examples/brain/index.html?token=tok");

    const { cursor } = await (await fetch(url + "/api/changes", { headers: H })).json();
    const other = createBrain({ name: "page-copy" });
    const rec = other.note("garden shed", "Written on the page");
    const posted = await (await fetch(url + "/api/record", { method: "POST", headers: H, body: JSON.stringify({ record: rec }) })).json();
    assert.equal(posted.ok, true);
    assert.equal(s.brain.get(rec.id).title, "Written on the page");
    const changes = await (await fetch(url + "/api/changes?cursor=" + encodeURIComponent(cursor), { headers: H })).json();
    assert.ok(changes.entries.some((e) => e.id === rec.id));
    await fetch(url + "/api/record", { method: "POST", headers: H, body: JSON.stringify({ record: { id: rec.id, removed: true } }) });
    assert.equal(s.brain.get(rec.id), null);
    assert.equal((await fetch(url + "/api/record", { method: "POST", headers: H, body: JSON.stringify({ record: { id: "x", type: "memo" } }) })).status, 400);

    const tools = await (await fetch(url + "/api/tools", { headers: H })).json();
    assert.ok(tools.tools.some((t) => t.name === "brain_context"));
    const call = await (await fetch(url + "/api/call", { method: "POST", headers: H, body: JSON.stringify({ tool: "brain_context", args: { project: "friedjs", max_chars: 2000 } }) })).json();
    assert.match(call.result.text, /main is 0\.26\.0/);
    assert.ok(call.result.text.length <= 2000);
    const compacted = await (await fetch(url + "/api/compact", { method: "POST", headers: H })).json();
    assert.ok(compacted.after <= compacted.before);
  } finally { await s.close(); rmSync(d, { recursive: true, force: true }); }
});

test("brain example: the MCP server lists and calls the brain tools on the file", async () => {
  const d = dir(), file = join(d, "brain.jsonl");
  try {
    const out = [];
    const stdout = { write: (l) => out.push(JSON.parse(l)) };
    const mcp = startBrainMcp({ file, stdin: null, stdout });
    await mcp.handleMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    assert.equal(out[0].result.serverInfo.name, "fried-brain");
    assert.match(out[0].result.instructions, /brain_context/);
    await mcp.handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.ok(out[1].result.tools.some((t) => t.name === "brain_add"));
    await mcp.handleMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "brain_add", arguments: { type: "handoff", project: "friedjs", title: "From a session" } } });
    assert.equal(JSON.parse(out[2].result.content[0].text).title, "From a session");
    const page = openBrainFile(file);
    assert.equal(page.brain.list()[0].title, "From a session", "written to the file");
    page.brain.task("friedjs", "Added elsewhere");
    await mcp.handleMessage({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "brain_context", arguments: { project: "friedjs" } } });
    assert.match(out[3].result.content[0].text, /^# .*\n[^]*Added elsewhere/, "it reads the file again first, and the briefing comes as words, not as JSON");
    await mcp.handleMessage({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "brain_add", arguments: { type: "memo", project: "x", title: "y" } } });
    assert.equal(out[4].result.isError, true);
    const ro = startBrainMcp({ file, readOnly: true, stdin: null, stdout });
    await ro.handleMessage({ jsonrpc: "2.0", id: 6, method: "tools/list" });
    assert.ok(!out[5].result.tools.some((t) => t.name === "brain_add"));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// ----- the page, as virtual nodes

const textOf = (v) => (v == null || v === false ? "" : typeof v !== "object" ? String(v) : (v.children || []).map(textOf).join(" "));
function find(v, pred, out = []) {
  if (!v || typeof v !== "object") return out;
  if (pred(v)) out.push(v);
  for (const c of v.children || []) find(c, pred, out);
  return out;
}
const byKey = (v, key) => find(v, (n) => n.props?.key === key)[0];
const byText = (v, tag, text) => find(v, (n) => n.tag === tag && textOf(n).trim() === text)[0];
const click = (n) => n.props.onclick();

function samplePage(env = {}) {
  const brain = createBrain({ name: "page-test" });
  brain.merge(sampleBrain());
  return { brain, app: createBrainApp(brain, env) };
}

test("brain page: the briefing for all projects, for one, and at each size", async () => {
  const copied = [];
  const { app } = samplePage({ copy: (t) => copied.push(t), mode: "Kept in this browser." });
  let v = app.view();
  assert.equal(byKey(v, "export"), undefined, "no Export where the page can't download");
  assert.match(textOf(byKey(v, "briefText")), /Across projects/);
  assert.match(textOf(v), /14 entries · 2 projects/);
  assert.match(textOf(v), /Kept in this browser\./);
  click(byKey(v, "p-friedjs"));
  v = app.view();
  const brief = textOf(byKey(v, "briefText"));
  assert.match(brief, /# Brain: friedjs/);
  assert.match(brief, /main is 0\.26\.0/);
  assert.match(textOf(byKey(v, "meterText")), /of 6,000 characters, about \d+ tokens/);
  click(byKey(v, "b-2000"));
  v = app.view();
  assert.ok(textOf(byKey(v, "briefText")).length <= 2000);
  assert.match(textOf(byKey(v, "meterText")), /of 2,000 characters/);
  await click(byKey(v, "copyBrief"));
  assert.match(copied[0], /# Brain: friedjs/);
  assert.equal(app.state.notice.value, "Copied");
});

test("brain page: the log filters by kind, opens an entry, marks a task done and deletes after asking", () => {
  const { brain, app } = samplePage();
  click(byKey(app.view(), "tab-log"));
  let v = app.view();
  assert.equal(find(v, (n) => n.tag === "li").length, 14);
  click(byKey(v, "ty-task"));
  v = app.view();
  assert.equal(find(v, (n) => n.tag === "li").length, 4);
  click(byKey(v, "ty-active"));
  v = app.view();
  assert.equal(find(v, (n) => n.tag === "li").length, 3, "open only");
  const row = byKey(v, "e-t-sample04");
  click(byKey(row, "head"));
  v = app.view();
  assert.match(textOf(byKey(v, "e-t-sample04")), /id\s+t-sample04/);
  click(byText(byKey(v, "e-t-sample04"), "button", "Mark done"));
  assert.equal(brain.get("t-sample04").status, "done");
  click(byKey(app.view(), "ty-active"));
  v = app.view();
  click(byText(byKey(v, "e-t-sample04"), "button", "Delete"));
  v = app.view();
  assert.match(textOf(byKey(v, "e-t-sample04")), /Delete this entry\?/);
  click(byText(byKey(v, "e-t-sample04"), "button", "Keep it"));
  assert.ok(brain.get("t-sample04"), "kept");
  click(byText(byKey(app.view(), "e-t-sample04"), "button", "Delete"));
  click(byText(byKey(app.view(), "e-t-sample04"), "button", "Yes, delete"));
  assert.equal(brain.get("t-sample04"), null);
});

test("brain page: find searches the chosen project, and add saves and shows the entry", () => {
  const { brain, app } = samplePage();
  click(byKey(app.view(), "tab-find"));
  let v = app.view();
  assert.match(textOf(v), /Search every project/);
  byKey(v, "q").props.oninput({ target: { value: "screws" } });
  v = app.view();
  assert.deepEqual(find(v, (n) => n.tag === "li").map((n) => n.props.key), ["e-d-sample04", "e-h-sample02"], "the title hit first, then \"screwed\" in a body");
  byKey(v, "q").props.oninput({ target: { value: "zebra" } });
  assert.match(textOf(app.view()), /Nothing found/);
  click(byKey(app.view(), "p-friedjs"));
  byKey(app.view(), "q").props.oninput({ target: { value: "db" } });
  v = app.view();
  assert.match(textOf(v), /Search this project/);
  assert.ok(find(v, (n) => n.tag === "li").length >= 1);
  assert.ok(find(v, (n) => n.tag === "li").every((n) => brain.get(n.props.key.slice(2)).project === "friedjs"));

  click(byKey(app.view(), "tab-add"));
  v = app.view();
  assert.equal(byKey(byKey(v, "fProject"), "i").props.value, "friedjs", "the chosen project is filled in");
  click(byKey(v, "save"));
  assert.match(textOf(app.view()), /Give it a title/);
  click(byKey(app.view(), "at-decision"));
  byKey(byKey(app.view(), "fTitle"), "i").props.oninput({ target: { value: "Brain briefings stay under 6,000 characters" } });
  byKey(byKey(app.view(), "fTags"), "i").props.oninput({ target: { value: "brain, Context" } });
  click(byKey(app.view(), "save"));
  v = app.view();
  assert.equal(app.state.tab.value, "log");
  const made = brain.list({ type: "decision" })[0];
  assert.equal(made.title, "Brain briefings stay under 6,000 characters");
  assert.deepEqual(made.tags, ["brain", "context"]);
  assert.match(textOf(byKey(v, "e-" + made.id)), /#context/, "shown open");
  click(byKey(app.view(), "tab-add"));
  byKey(byKey(app.view(), "fProject"), "i").props.oninput({ target: { value: "A new one" } });
  byKey(byKey(app.view(), "fTitle"), "i").props.oninput({ target: { value: "first" } });
  click(byKey(app.view(), "save"));
  assert.ok(brain.findProject("a-new-one"), "a new project from the form");
});

test("brain page: export writes the log, import merges one and says what it took", async () => {
  const files = [];
  const other = createBrain({ name: "other" });
  other.note("elsewhere", "From another copy");
  const copied = [];
  const { brain, app } = samplePage({ download: (name, text) => files.push({ name, text }), copy: (t) => copied.push(t), readFile: async (f) => f.text });
  click(byKey(app.view(), "export"));
  assert.equal(files[0].name, "brain.jsonl");
  assert.equal(readBrainLog(files[0].text).entries.length, 14);
  await click(byKey(app.view(), "copyLog"));
  assert.equal(app.state.notice.value, "Log copied");
  assert.equal(copied[0], files[0].text, "Copy log, for a page that can't download");
  await app.actions.importLog({ text: other.toJSONL() + "not json\n" });
  assert.ok(brain.findProject("elsewhere"));
  assert.match(app.state.notice.value, /^Took 2 records, skipped 1 bad line$/);
  await app.actions.importLog({ text: other.toJSONL() });
  assert.match(app.state.notice.value, /^Took 0 records$/);
});
