// What the review of 25 Dec 2026 found in the Node side: the server add-ons,
// the tester's own servers, the patcher, the Shopify tools (0.30.0). Each of
// these failed before its fix.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createAppServer, createSseHandler } from "../addons/server/fried-serve.js";
import { createScore } from "../addons/server/fried-score.js";
import { resetTime, sanitizeOutput, spawnLineProcess } from "../addons/server/fried-proc.js";
import { createMcpStdioServer } from "../addons/server/fried-tools.js";
import { fileFor, saveAudit } from "../tooling/dev-server.mjs";
import { addChild, addTemplateChild, removeChild, removeStatement, renameSymbol, setProp, setTemplateProp, validate } from "../tooling/patcher.js";
import { setAttr } from "../addons/shopify/shopify-patcher.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fried-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Bytes as given, answered whole: for what fetch would tidy up first.
const raw = (port, ...parts) => new Promise((resolve, reject) => {
  const s = net.connect(port, "127.0.0.1"); let out = "";
  s.on("data", (d) => { out += d; }); s.on("close", () => resolve(out)); s.on("error", reject);
  (async () => { for (const p of parts) { s.write(p); await wait(15); } })();
});

test("fried-serve: a body cut in the middle of a character, a picture, data that can't be JSON, closing with a stream open", async (t) => {
  const dir = tmp(t), png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]);
  fs.writeFileSync(path.join(dir, "a.png"), png);
  let got = null, left = 0;
  const events = [{ seq: 1, a: 1 }, { seq: 2, a: 2 }];
  const app = createAppServer({ port: 0, staticFiles: { "/a.png": { file: path.join(dir, "a.png"), type: "image/png" } }, routes: {
    "POST /say": async ({ body }) => { got = await body(); return { ok: true }; },
    "/loop": () => { const o = {}; o.o = o; return o; },
    "POST /stream": async (ctx) => { await ctx.body(); createSseHandler({ since: (n) => events.filter((e) => e.seq > n), subscribe: () => () => { left++; } })(ctx); },
  } });
  const { port, url } = await app.listen();
  const text = Buffer.from(JSON.stringify({ t: "é😀" })), cut = text.indexOf(0xf0) + 2;
  await raw(port, Buffer.concat([Buffer.from(`POST /say HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\nContent-Length: ${text.length}\r\n\r\n`), text.subarray(0, cut)]), text.subarray(cut));
  assert.equal(got.t, "é😀");
  assert.deepEqual(Buffer.from(await (await fetch(url + "/a.png")).arrayBuffer()), png);
  assert.equal((await fetch(url + "/loop")).status, 400);
  const stream = await fetch(url + "/stream?since=0", { method: "POST", body: "{}", headers: { "last-event-id": "1" } });
  const first = new TextDecoder().decode((await stream.body.getReader().read()).value);
  assert.equal(first, 'id: 2\ndata: {"seq":2,"a":2}\n\n', "from where the browser had got to, each with its number");
  await Promise.race([app.close(), wait(2000).then(() => { throw new Error("close() never ended"); })]);
  await wait(20);
  assert.equal(left, 1, "and the stream let go of its subscription");
});

test("fried-score: saved while events keep coming, numbers never given twice, a cut line costs only itself", async (t) => {
  const dir = tmp(t), log = path.join(dir, "events.jsonl"), file = path.join(dir, "score.json");
  const a = createScore({ dir, debounceMs: 30 });
  for (let i = 0; i < 12; i++) { a.emit("x", "e" + i); await wait(10); }
  assert.ok(fs.existsSync(file), "saved before the events stopped");
  a.flush();
  // The process dies after three more events, the last cut short, before the state is saved.
  for (const seq of [13, 14]) fs.appendFileSync(log, JSON.stringify({ seq, type: "x" }) + "\n");
  fs.appendFileSync(log, '{"seq":15,"ty');
  const b = createScore({ dir });
  assert.equal(b.emit("x", "after").seq, 15);
  b.flush();
  assert.equal(createScore({ dir }).since(14)[0].text, "after");
  // A save that fails is tried again, and doesn't end the process.
  const said = [], was = console.error;
  console.error = (m) => said.push(m);
  try {
    const d = createScore({ dir: tmp(t), debounceMs: 5, scoreFile: "no/such/s.json" });
    d.emit("x", "y"); await wait(40);
  } finally { console.error = was; }
  assert.match(said.join(), /was not saved, trying again/);
  a.taskLog("../../x", "line");
  assert.deepEqual(fs.readdirSync(path.join(dir, "logs")), [".._.._x.log"]);
});

test("fried-proc: waits read right, long lines read at once", () => {
  const now = Date.UTC(2026, 0, 1), after = (s) => Math.round((resetTime(s, now).getTime() - now - 30e3) / 1000);
  assert.equal(after("Please try again in 632ms"), 1);
  assert.equal(after("try again in 6.2s"), 6);
  assert.equal(after("retry after 1.5h"), 5400);
  assert.equal(after("resets in 2 days"), 172800);
  assert.equal(after("try again in 3h 20m"), 12000);
  assert.equal(sanitizeOutput("a\n10%\r50%\r\nb"), "a\n50%\nb");
  assert.equal(sanitizeOutput("10%\r50%\r"), "50%");
  const t0 = performance.now();
  sanitizeOutput("x".repeat(400_000));
  assert.ok(performance.now() - t0 < 1000);
});

test("fried-proc: a run always ends once, whatever the adapter, the arguments or what it left running", async () => {
  const run = (opts) => new Promise((resolve) => spawnLineProcess({ command: process.execPath, onClose: resolve, ...opts }));
  const thrower = () => { throw new Error("shape changed"); };
  const bad = await run({ args: ["-e", 'console.log("{}")'], adapter: { parser: () => ({ feed: thrower, flush: thrower, final: thrower }), limitHit: thrower } });
  assert.equal(bad.code, 0);
  const long = await run({ args: ["-e", "0", "x".repeat(4_000_000)] });
  assert.match(long.startError, /E2BIG|ENAMETOOLONG/);
  const t0 = Date.now();
  const left = await run({ args: ["-e", 'require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 6000)"], { stdio: ["ignore", "inherit", "ignore"], detached: true }).unref(); console.log("done")'] });
  assert.equal(left.code, 0);
  assert.ok(Date.now() - t0 < 5000, "not when the thing it left behind ends");
});

test("fried-tools: an answer that takes too long isn't a server that is down", async () => {
  const out = [];
  const mcp = createMcpStdioServer({ url: "http://x", stdin: null, stdout: /** @type {any} */ ({ write: (s) => out.push(JSON.parse(s)) }), fetchImpl: async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "UND_ERR_HEADERS_TIMEOUT" } }); } });
  await mcp.handleMessage({ id: 1, method: "tools/call", params: { name: "x" } });
  assert.match(out[0].result.content[0].text, /still running/);
});

test("the tester's servers: nothing above the folder or hidden, this computer only, an audit saved", async (t) => {
  assert.equal(fileFor("/a/b", "/../../etc/passwd"), null);
  assert.equal(fileFor("/a/b", "/%2e%2e/x"), null);
  assert.equal(fileFor("/a/b", "/.env"), null);
  assert.equal(fileFor("/a/b", "/.git/config"), null);
  assert.equal(fileFor("/a/b", "/%zz"), null);
  assert.equal(fileFor("/a/b", "/x%20y.js?v=1"), path.join("/a/b", "x y.js"));
  assert.equal(fileFor("/a/b", "/"), path.join("/a/b", "index.html"));
  for (const [file, env] of [["server.js", "PORT"], ["server-prod.js", "PROD_PORT"]]) {
    const child = spawn(process.execPath, [path.join(ROOT, file)], { env: { ...process.env, [env]: "0", HOST: "" }, stdio: ["ignore", "pipe", "inherit"] });
    t.after(() => child.kill());
    const port = Number(/localhost:(\d+)/.exec(await new Promise((r) => { let s = ""; child.stdout.on("data", (d) => { s += d; if (/localhost:\d+/.test(s)) r(s); }); }))[1]);
    assert.match(await raw(port, "GET /../../../../../../etc/hostname HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"), /^HTTP\/1.1 404/, file);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200, file);
    const post = (headers, body) => fetch(`http://127.0.0.1:${port}/api/telemetry`, { method: "POST", headers, body });
    assert.equal((await post({ origin: "http://elsewhere.example" }, "{}")).status, 403);
    assert.equal((await post({}, "not json")).status, 400);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200, "still there");
  }
  const dir = tmp(t);
  assert.equal(saveAudit(dir, { label: "a|b", domMetrics: { currentFps: 60 }, profiling: { memory: { usedJsHeapMb: 12 }, renderLatencyMs: { p50: 1.5 } } }), "audit-logs/latest.json");
  assert.match(fs.readFileSync(path.join(dir, "README.md"), "utf8"), /\| a b \| 60 \| 12 \| 1.5 \|/);
});

test("patcher: what stands round the new item is left alone", () => {
  const ok = (out, want) => { assert.equal(out, want); assert.equal(validate(out).ok, true); };
  ok(addChild('ui("div", { key: "row" }, [\n  ui("b"), ui("i")\n]);', "row", "NEW"), 'ui("div", { key: "row" }, [\n  ui("b"), ui("i"),\n  NEW\n]);');
  ok(addChild('ui("div", { key: "row" }, [(a ? "y" : "n")]);', "row", "NEW"), 'ui("div", { key: "row" }, [(a ? "y" : "n"), NEW]);');
  ok(setProp('ui("ul", { key: "l", class: "a" /* red, blue */ }, []);', "l", "id", '"z"'), 'ui("ul", { key: "l", class: "a", id: "z" /* red, blue */ }, []);');
  ok(setProp('ui("button", { key: "s", onclick }, []);', "s", "onclick", "save"), 'ui("button", { key: "s", onclick: save }, []);');
  ok(setTemplateProp('function r(it) { return ui("li", { key: it.id, onclick }, []); }', "r", "onclick", "pick"), 'function r(it) { return ui("li", { key: it.id, onclick: pick }, []); }');
  ok(removeChild('ui("div", { key: "row" }, [ui("a", { key: "a" }), (b ? x : y)]);', "row", "a"), 'ui("div", { key: "row" }, [(b ? x : y)]);');
  ok(removeStatement("const a = 1;\n\n// why b is 2\nconst b = 2;\n", "a"), "// why b is 2\nconst b = 2;\n");
  assert.throws(() => removeStatement("const a = 1, b = 2;", "a"), /together with "b"/);
  ok(renameSymbol('import { go } from "./r.js";\ngo(1);', "go", "goTo"), 'import { go as goTo } from "./r.js";\ngoTo(1);');
  ok(renameSymbol("const total = 1;\nexport { total };", "total", "sum"), "const sum = 1;\nexport { sum as total };");
  ok(addChild('ui("div", { key: "row" }, "Save");', "row", "NEW"), 'ui("div", { key: "row" }, ["Save", NEW]);');
  ok(addTemplateChild('function r(it) { return ui("li", {}, ui("b")); }', "r", "NEW"), 'function r(it) { return ui("li", {}, [ui("b"), NEW]); }');
  ok(addChild('ui("div", { key: "row" }, rows);', "row", "NEW"), 'ui("div", { key: "row" }, [...(rows), NEW]);');
});

test("shopify-patcher: the attribute named, whole values, Liquid inside a tag", () => {
  assert.equal(setAttr('<div data-ai-key="k" data-id="5">x</div>', "k", "id", "main"), '<div data-ai-key="k" data-id="5" id="main">x</div>');
  assert.equal(setAttr('<b data-ai-key="k" data-price="9">x</b>', "k", "data-price", "$10 $&"), '<b data-ai-key="k" data-price="$10 $&">x</b>');
  assert.equal(setAttr('<div data-ai-key="k" {% if a > 1 %}hidden{% endif %}>x</div>', "k", "class", "big"), '<div data-ai-key="k" {% if a > 1 %}hidden{% endif %} class="big">x</div>');
  assert.equal(setAttr('<div data-ai-key="k" class="{% if x > 1 %}{{ "a" }}{% endif %}">x</div>', "k", "class", "big"), '<div data-ai-key="k" class="big">x</div>');
});
