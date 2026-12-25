// What a second look found in the Node side (0.33.0), by building small servers from the docs alone and by breaking
// them on purpose. Each of these failed before its fix.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createAppServer, createSseHandler } from "../addons/server/fried-serve.js";
import { createScore, id } from "../addons/server/fried-score.js";
import { lineReader, resetTime, spawnLineProcess } from "../addons/server/fried-proc.js";
import { createMcpStdioServer, createToolHttpHandlers, createToolRegistry, obj, str } from "../addons/server/fried-tools.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fried-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(5)) if (fn()) return true; return false; };
// What was said on the console while fn ran.
async function heard(fn) {
  const out = [], was = { warn: console.warn, error: console.error };
  console.warn = console.error = (...a) => out.push(a.map(String).join(" "));
  try { await fn(); } finally { Object.assign(console, was); }
  return out.join("\n");
}
async function serve(t, options) {
  const app = createAppServer({ port: 0, ...options });
  t.after(() => app.close());
  const { url, port } = await app.listen();
  const get = async (p, init) => { const r = await fetch(url + p, init); return { status: r.status, type: r.headers.get("content-type"), text: await r.text() }; };
  return { app, url, port, get };
}
const asks = (port, host) => new Promise((resolve, reject) => http.get({ host: "127.0.0.1", port, path: "/x", headers: { host } }, (r) => { r.resume(); resolve(r.statusCode); }).on("error", reject));

test("fried-serve: a token that every object has a value for is nobody", async (t) => {
  const USERS = { good: { role: "a" } };
  const { get } = await serve(t, { auth: (token) => USERS[token], routes: { "/api/x": () => 1 } });
  for (const [token, want] of [["constructor", 401], ["__proto__", 401], ["toString", 401], ["good", 200]]) assert.equal((await get("/api/x?token=" + token)).status, want, token);
  assert.equal((await get("/api/x", { headers: { authorization: "bearer good" } })).status, 200);
});

test("fried-serve: it answers at the address it was told to listen on, and says why it refuses another", async (t) => {
  const at = await serve(t, { host: "127.0.0.2", routes: { "/x": () => 1 } });
  assert.equal((await at.get("/x")).status, 200);
  const all = await serve(t, { host: "0.0.0.0", port: "0", allowedHosts: ["my-pc.local"], routes: { "/x": () => 1 } });
  assert.equal(all.url, `http://127.0.0.1:${all.port}`, "an address a browser can open");
  assert.equal((await all.get("/x")).status, 200);
  assert.equal(await asks(all.port, `My-PC.local:${all.port}`), 200, "a name without its port, however it is written");
  let code = 0;
  const said = await heard(async () => { code = await asks(all.port, "evil.example:80"); await asks(all.port, "evil.example:80"); });
  assert.equal(code, 403);
  assert.equal(said.match(/evil\.example:80/g).length, 1);
  assert.match(said, /allowedHosts/);
  for (const bad of ["127.0.0.1:1@evil.example", "localhost.evil.example", "127.0.0.1.evil.example:80", "[::1]:80"]) assert.equal((await heard(async () => { code = await asks(all.port, bad); }), code), 403, bad);
});

test("fried-serve: a folder served at \"/\" leaves the routes alone; \"/ui\" is \"/ui/\"; index.html; an ending not in types is said", async (t) => {
  const dir = tmp(t);
  for (const [f, text] of [["index.html", "home"], ["a.js", "1"], ["notes.json", "{}"]]) fs.writeFileSync(path.join(dir, f), text);
  fs.mkdirSync(path.join(dir, "sub")); fs.writeFileSync(path.join(dir, "sub", "index.html"), "sub");
  const { get, port } = await serve(t, { staticDirs: [{ prefix: "/", dir }], staticFiles: { "/own.js": { file: path.join(dir, "a.js") }, "/gone.js": { file: path.join(dir, "gone.js") } }, auth: () => null,
    routes: { "GET /api/open": { auth: false, handler: () => "route" }, "/api/shut": () => "secret" } });
  assert.equal((await get("/api/open")).text, '"route"');
  assert.equal((await get("/api/shut")).status, 401);
  assert.deepEqual([(await get("/")).text, (await get("/sub/")).text], ["home", "sub"]);
  assert.match((await get("/a.js")).type, /^text\/javascript/);
  const own = await get("/own.js");
  assert.match(own.type, /^text\/javascript/); assert.equal(own.text, "1", "the file, not a list of its bytes");
  assert.equal((await get("/own.js", { method: "HEAD" })).status, 200);
  const said = await heard(async () => { assert.equal((await get("/notes.json")).status, 404); assert.equal((await get("/gone.js")).status, 404); });
  assert.match(said, /\/notes\.json was refused: its ending "\.json" is not in the types/);
  assert.match(said, /\/gone\.js is in staticFiles, but its file can't be read/);
  const ui = await serve(t, { staticDirs: [{ prefix: "/ui", dir, types: { ".js": "text/javascript" } }, { prefix: "/no/", dir: dir + "-none" }] });
  assert.equal((await ui.get("/ui/a.js")).text, "1");
  assert.match(await heard(() => ui.get("/no/a.js")), /there is no such folder/);
  const out = await new Promise((r) => { const s = net.connect(ui.port, "127.0.0.1", () => s.write(`GET /ui//etc/hostname HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`)); let all = ""; s.on("data", (d) => { all += d; }).on("close", () => r(all)); });
  assert.match(out, /^HTTP\/1\.1 404/);
});

test("fried-serve: what a handler's author should hear", async (t) => {
  const { get, url } = await serve(t, { routes: { "/api/x": () => 1, "/slip": () => { const o = {}; return o.a.b; }, "/late": ({ res }) => { res.writeHead(200); res.write("a"); throw new Error("too late"); },
    "POST /open": () => 1, "POST /twice": async ({ body }) => [await body(), await body()] } });
  assert.match(await heard(async () => assert.equal((await get("/api/x")).status, 401)), /was given no auth\(token\)/);
  assert.match(await heard(() => get("/slip")), /GET \/slip failed: TypeError/);
  assert.match(await heard(() => get("/late").catch(() => {})), /GET \/late failed: Error: too late/);
  assert.match(await heard(() => get("/open", { method: "POST", headers: { origin: "https://elsewhere.example" } })), /POST \/open was sent by a page of another site/);
  assert.equal(await heard(() => get("/open", { method: "POST", headers: { origin: url } })), "");
  assert.equal((await get("/twice", { method: "POST", body: '{"a":1}' })).text, '[{"a":1},{"a":1}]', "the same body, not an empty one");
  assert.match((await get("/twice", { method: "POST", body: "{a:1}" })).text, /the body is not JSON/);
  const a = createAppServer({ port: 0 }), { port } = await a.listen();
  await assert.rejects(createAppServer({ port }).listen(), (e) => e.code === "EADDRINUSE" && /pass another port/.test(e.message));
  await a.close();
});

test("fried-serve: a body too large ends its connection, so the next request doesn't go into it", async (t) => {
  const { get, url } = await serve(t, { maxBodyBytes: 1000, routes: { "POST /p": async ({ body }) => (await body()).s.length } });
  const r = await fetch(url + "/p", { method: "POST", body: JSON.stringify({ s: "x".repeat(5_000_000) }) });
  assert.equal(r.status, 400); assert.equal(r.headers.get("connection"), "close"); await r.text();
  assert.equal((await get("/p", { method: "POST", body: '{"s":"abc"}' })).text, "3");
  assert.equal((await get("/p", { method: "POST", body: JSON.stringify({ s: "€".repeat(400) }) })).status, 400, "counted in bytes");
});

test("fried-serve: a stream opens at once, and lets go of a page that left early or stopped reading", async (t) => {
  const subs = new Set();
  const handler = createSseHandler({ subscribe: (fn) => (subs.add(fn), () => subs.delete(fn)), pingMs: 40 });
  let slow = 0;
  const { url, port } = await serve(t, { auth: async () => { await wait(slow); return { role: "a" }; }, routes: { "/api/e": handler, "/api/long": createSseHandler({ subscribe: () => () => {}, pingMs: 60_000 }) } });
  const c = new AbortController();
  const opened = await Promise.race([fetch(url + "/api/long", { signal: c.signal }).then((r) => r.status), wait(2000).then(() => "nothing until the first ping")]);
  assert.equal(opened, 200);
  c.abort();
  const open = () => { const s = net.connect(port, "127.0.0.1"); s.on("error", () => {}); s.write(`GET /api/e HTTP/1.1\r\nHost: localhost:${port}\r\n\r\n`); return s; };
  slow = 80;
  const early = open(); await wait(30); early.destroy(); await wait(150);
  assert.equal(subs.size, 0, "gone before auth() had answered");
  slow = 0;
  const asleep = open(); asleep.pause();
  assert.ok(await until(() => subs.size === 1));
  for (let i = 0; i < 30; i++) for (const fn of subs) fn({ seq: i, text: "x".repeat(1_000_000) });
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  await wait(200);
  assert.equal(subs.size, 1, "not at once: it may only be slow");
  t.mock.timers.tick(31_000);
  for (let i = 0; i < 100 && subs.size; i++) await wait(10);
  assert.equal(subs.size, 0, "let go of");
  asleep.destroy();
});

test("fried-score: a state file that can't be read, one with no number, a new state object, a second process", async (t) => {
  const dir = tmp(t), file = path.join(dir, "score.json");
  fs.writeFileSync(file, "");
  assert.throws(() => createScore(dir), (e) => e.message.includes(file) && /move it away/.test(e.message));
  fs.writeFileSync(file, "{}");
  const a = createScore({ dir, debounceMs: 1 });
  assert.equal(a.emit("x", "y").seq, 1);
  a.state = { fresh: true };
  a.flush();
  assert.equal(createScore(dir).state.fresh, true);
  assert.equal(await heard(() => { a.flush(); a.flush(); }), "");
  createScore(dir).flush();
  const said = await heard(() => { a.flush(); a.flush(); });
  assert.equal(said.match(/is another copy running\?/g).length, 1);
});

test("fried-score: an event that isn't JSON is refused whole, and a subscriber's slip is its own", async (t) => {
  const s = createScore(tmp(t)), loop = {}, got = [];
  loop.loop = loop;
  assert.throws(() => s.emit("x", "y", loop));
  assert.deepEqual(s.since(0), [], "not kept, or every stream opened later would break on it");
  s.subscribe(() => { throw new Error("slip"); });
  s.subscribe((e) => got.push(e.seq));
  assert.match(await heard(() => assert.equal(s.emit("x", "y").seq, 1)), /a subscriber failed: Error: slip/);
  assert.deepEqual(got, [1]);
  s.flush();
});

test("fried-score: only the end of a long log is read, and ids don't repeat", (t) => {
  const dir = tmp(t), log = path.join(dir, "events.jsonl");
  createScore(dir);
  const line = (seq) => JSON.stringify({ seq, text: "é".repeat(300) }) + "\n";
  fs.writeFileSync(log, Array.from({ length: 10_000 }, (_, i) => line(i + 1)).join(""));
  const read = [], was = Buffer.alloc;
  Buffer.alloc = /** @type {any} */ ((n) => { read.push(n); return was(n); });
  let s;
  try { s = createScore({ dir, ringSize: 2500 }); } finally { Buffer.alloc = was; }
  assert.ok(read.reduce((a, b) => a + b, 0) < fs.statSync(log).size / 2);
  assert.deepEqual([s.since(0).length, s.since(0)[0].seq, s.state.seq], [2500, 7501, 10_000]);
  for (const [text, tail, want] of [["", 5, ""], ["a\nb\nc\n", 2, "c\n"], ["a\nb\nc", 2, "b\nc"], ["a\n", 9, "a\n"]]) {
    fs.writeFileSync(path.join(dir, "logs", "t.log"), text);
    assert.equal(s.readTaskLog("t", tail), want);
  }
  assert.equal(new Set(Array.from({ length: 20_000 }, () => id("t"))).size, 20_000);
});

test("fried-proc: last words, long lines, a child that won't end, and why one didn't start", async () => {
  const run = (o) => new Promise((resolve) => { const lines = []; const p = spawnLineProcess({ command: process.execPath, onRawLine: (l) => lines.push(l), onClose: (r) => resolve({ ...r, lines }), ...o }); o.started?.(p); });
  const left = await run({ args: ["-e", 'require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 4000)"], { stdio: ["ignore", "inherit", "ignore"], detached: true }).unref(); process.stdout.write("no newline")'] });
  assert.deepEqual(left.lines, ["no newline"]);
  assert.match((await run({ args: ["-e", "0"], cwd: "/no/such/folder" })).startError, /no folder \/no\/such\/folder/);
  assert.match((await run({ command: "node", args: ["-e", "0"], env: { A: "1" } })).startError, /env given has no PATH/);
  const said = await heard(() => run({ args: ["-e", "console.log(1); console.log(2)"], onRawLine: () => { throw new Error("typo"); } }));
  assert.equal(said.match(/a callback failed/g).length, 1);
  const s = new PassThrough(), got = [];
  lineReader(s, (l) => got.push(l.length));
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) s.write("x".repeat(65536));
  s.end("\r\nlast\r");
  assert.ok(await until(() => got.length === 2, 30_000));
  assert.deepEqual(got, [1000 * 65536, 4]);
  assert.ok(performance.now() - t0 < 6000, "65 MB in one line (about 0.2 s; it was over 15)");
});

test("fried-proc: a child that ignores being asked is made to end", { skip: process.platform === "win32" && "SIGTERM is POSIX" }, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const outcome = await new Promise((resolve) => {
    const p = spawnLineProcess({ command: process.execPath, args: ["-e", 'process.on("SIGTERM", () => console.log("no")); setInterval(() => {}, 1000); console.log("up")'], onClose: () => resolve(p.child.signalCode),
      onRawLine: (l) => { if (l === "up") p.kill(); else t.mock.timers.tick(10_000); } });
  });
  assert.equal(outcome, "SIGKILL");
});

test("fried-proc: when a limit resets, given as a header, a number or a full date", () => {
  const now = Date.UTC(2026, 11, 25, 10), after = (s) => Math.round((resetTime(s, now).getTime() - now) / 1000) - 30;
  assert.equal(after('{"retry-after":"120"}'), 120);
  assert.equal(after(`Claude AI usage limit reached|${now / 1000 + 7200}`), 7200);
  assert.equal(after("limit resets at 2026-12-26T03:00:00Z"), 17 * 3600);
  assert.equal(after("2026-12-25T10:00:00Z rate limit, try again in 5m"), 300);
  assert.equal(after("resets at 2020-01-01T00:00:00Z"), 1770, "past: the usual half hour");
});

test("fried-tools: slips in a declaration, and an argument left out", async () => {
  assert.throws(() => createToolRegistry(/** @type {any} */ ({ agent: {} }), undefined), /the name comes first/);
  let reg;
  const run = ({ title }) => title.trim();
  const said = await heard(() => { reg = createToolRegistry("notes", { bare: { description: "d", input: { title: str("t") }, run }, good: { description: "d", input: obj({ title: str("t") }, ["title"]), run } }); });
  assert.match(said, /tool "bare" input should be .*obj\(\{ title: \.\.\. \}\)/);
  assert.deepEqual(reg.listForRole("x").map((t) => t.inputSchema.type), ["object", "object"], "or an AI refuses the whole list");
  await assert.rejects(reg.call("x", "good", {}), /^TypeError: good needs title \(Cannot read/);
  const h = createToolHttpHandlers(reg), send = (code, data) => ({ code, ...data });
  assert.match(await heard(async () => assert.equal((await h.handleCall({ who: { role: "x" }, body: { tool: "good", args: { title: 5 } }, send })).code, 400)), /a tool failed: TypeError/);
});

function mcp(options) {
  const stdin = new PassThrough(), out = [];
  const server = createMcpStdioServer({ url: "http://127.0.0.1:1", stdin, stdout: /** @type {any} */ ({ write: (s) => out.push(JSON.parse(s)) }), ...options });
  const ask = async (method, params, id = 1) => { await server.handleMessage({ jsonrpc: "2.0", id, method, params }); return out.pop(); };
  return { server, stdin, out, ask };
}

test("MCP: versions, requests that make no sense, a last message with no newline, one very long line", async () => {
  const { ask, stdin, out, server } = mcp({});
  for (const [asked, given] of [["2025-11-25", "2025-11-25"], ["2099-01-01", "2025-06-18"], [undefined, "2025-06-18"], [7, "2025-06-18"]]) assert.equal((await ask("initialize", { protocolVersion: asked })).result.protocolVersion, given);
  for (const params of [undefined, {}, { name: 5 }, { name: "x", arguments: "a=1" }, { name: "x", arguments: [1] }]) assert.equal((await ask("tools/call", params)).error.code, -32602);
  assert.equal((await ask(undefined)).error.code, -32600);
  await server.handleMessage({ jsonrpc: "2.0", id: 9, result: {} });
  assert.deepEqual(out, [], "an answer is not answered");
  const long = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { x: "é".repeat(32_000_000) } }) + "\n", bytes = Buffer.from(long), t0 = performance.now();
  for (let i = 0; i < bytes.length; i += 65535) stdin.write(bytes.subarray(i, i + 65535));
  assert.ok(await until(() => out.length === 1, 30_000));
  assert.ok(performance.now() - t0 < 6000, "64 MB (about 0.3 s; it was over 10)");
  stdin.end('{"jsonrpc":"2.0","id":2,"method":"ping"}');
  assert.ok(await until(() => out.length === 2));
});

test("MCP: something else at the address, an answer cut off, a token not known, each said as what it is", async (t) => {
  let answer = (res) => { res.writeHead(200, { "content-type": "text/html" }); res.end("<h1>another app"); };
  const other = http.createServer((_req, res) => answer(res));
  await new Promise((r) => other.listen(0, "127.0.0.1", () => r()));
  t.after(() => { other.closeAllConnections(); other.close(); });
  const url = `http://127.0.0.1:${/** @type {any} */ (other.address()).port}`;
  const text = (r) => r.result.content[0].text, m = mcp({ url }), none = mcp({ url, token: "x" });
  assert.match((await m.ask("tools/list")).result.tools[0].description, /not the tool server/);
  answer = (res) => { res.writeHead(200, { "content-type": "application/json" }); res.write('{"result":"half'); setTimeout(() => res.destroy(), 10); };
  const cut = await m.ask("tools/call", { name: "x" });
  assert.equal(cut.result.isError, true); assert.match(text(cut), /cut off.*may have run/);
  answer = (res) => { res.writeHead(401); res.end('{"error":"unauthorized"}'); };
  assert.match(text(await m.ask("tools/call", { name: "x" })), /none was given/);
  assert.match(text(await none.ask("tools/call", { name: "x" })), /doesn't know this token/);
  for (const x of [m, none]) x.server.close();
});

test("MCP: a server that starts after its client is noticed", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let up = false;
  const fetchImpl = /** @type {any} */ (async (url) => {
    if (!up) throw new Error("refused");
    return url.endsWith("/tools") ? { ok: true, status: 200, json: async () => ({ tools: [{ name: "add" }] }) } : { ok: false, status: 404, json: async () => ({ error: 'no tool "composer_status" for role a' }) };
  });
  const { ask, out } = mcp({ fetchImpl });
  assert.equal((await ask("tools/list")).result.tools[0].name, "composer_status");
  t.mock.timers.tick(3000); await wait(5);
  assert.deepEqual(out, []);
  up = true;
  t.mock.timers.tick(3000); await wait(5);
  assert.deepEqual(out.splice(0), [{ jsonrpc: "2.0", method: "notifications/tools/list_changed" }]);
  t.mock.timers.tick(9000); await wait(5);
  assert.deepEqual(out, [], "said once");
  assert.match((await ask("tools/call", { name: "composer_status" })).result.content[0].text, /answers now/);
});

test("the tester's servers: a port that is taken, or isn't one, is said in a line", async (t) => {
  const busy = net.createServer().listen(0, "127.0.0.1");
  t.after(() => busy.close());
  await new Promise((r) => busy.once("listening", () => r()));
  const { port } = /** @type {any} */ (busy.address());
  for (const [file, name] of [["server.js", "PORT"], ["server-prod.js", "PROD_PORT"]]) {
    for (const [value, want] of [[String(port), `Port ${port} is taken`], ["abc", `${name}=abc is not a port`]]) {
      const child = spawn(process.execPath, [path.join(ROOT, file)], { env: { ...process.env, [name]: value, HOST: "" }, stdio: ["ignore", "ignore", "pipe"] });
      let err = ""; child.stderr.on("data", (d) => { err += d; });
      const code = await new Promise((r) => child.on("close", r));
      assert.equal(code, 1); assert.ok(err.startsWith(want), err); assert.equal(err.trim().split("\n").length, 1);
    }
  }
});

test("MCP: a tool with asText gives its words as they are, and any other gives JSON as before", async () => {
  const out = [], registry = createToolRegistry("words", { all: {
    letter: { description: "a letter", run: () => ({ text: "Dear all,\n\"hello\"", n: 1 }), asText: (r) => r.text },
    plain: { description: "a text", run: () => "two\nlines" },
  } });
  const http = createToolHttpHandlers(registry);
  const fetchImpl = async (_url, init) => {
    let answer;
    await http.handleCall({ who: { role: "all" }, body: JSON.parse(init.body), send: (code, data) => { answer = { code, data }; } });
    return new Response(JSON.stringify(answer.data), { status: answer.code });
  };
  const mcp = createMcpStdioServer({ url: "http://x.local", serverInfo: { name: "x", version: "1" }, stdin: null, stdout: { write: (s) => { out.push(JSON.parse(s)); return true; } }, fetchImpl: /** @type {any} */ (fetchImpl) });
  for (const name of ["letter", "plain"]) await mcp.handleMessage({ jsonrpc: "2.0", id: name, method: "tools/call", params: { name, arguments: {} } });
  assert.deepEqual(out.map((m) => m.result.content[0].text), ["Dear all,\n\"hello\"", JSON.stringify("two\nlines")]);
});

test("fried-proc and fried-score: a rest given in minutes, and an event that can't be JSON", () => {
  assert.equal(resetTime("retry-after: 5 minutes", 0).getTime(), 5 * 60e3 + 30e3);
  assert.equal(resetTime("retry-after: 120", 0).getTime(), 120e3 + 30e3);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "score-")), a = createScore({ dir, skipLogTypes: ["log"] }), loop = {}, error = console.error;
  loop.self = loop;
  console.error = () => {};
  try { assert.equal(a.emit("log", "said", { loop }).text, "said"); assert.throws(() => a.emit("other", "x", { loop })); } finally { console.error = error; }
  a.close?.();
  fs.rmSync(dir, { recursive: true, force: true });
});
