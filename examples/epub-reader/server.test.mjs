// The reader's server, against a stand-in for the Anthropic API (no real
// calls, no key): `npm test` in examples/epub-reader, after `npm install`.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createReaderServer, readAsk, MODEL } from "./server.mjs";

// A stand-in API: answers /v1/messages with whatever `reply` says, and keeps what it was sent.
function fakeApi(reply) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    seen.push({ path: req.url, body, key: req.headers["x-api-key"] });
    const r = reply(body);
    res.writeHead(r.status || 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(r.body));
  });
  return { server, seen };
}
const message = (text, stop_reason = "end_turn") => ({
  id: "msg_test", type: "message", role: "assistant", model: MODEL, stop_reason, stop_sequence: null,
  content: [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text }],
  usage: { input_tokens: 812, output_tokens: 64 },
});
const listen = (server) => new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
const ask = {
  book: { title: "Alice’s Adventures in Wonderland", author: "Lewis Carroll" },
  name: "Pigeon", aliases: [], known: [], upTo: [9, 40],
  excerpts: [{ where: "V: Advice from a Caterpillar", text: "“Serpent!” screamed the Pigeon." }, { where: "V: Advice from a Caterpillar", text: "“A likely story indeed!” said the Pigeon." }],
};

async function setup(reply, opts = {}) {
  const api = fakeApi(reply);
  const apiPort = await listen(api.server);
  const client = opts.noClient ? null : new Anthropic({ apiKey: "test-key", baseURL: `http://127.0.0.1:${apiPort}`, maxRetries: 0 });
  const app = createReaderServer({ client, notesPerDay: opts.notesPerDay ?? 300, cachePath: opts.cachePath ?? null });
  const port = await listen(app);
  const base = `http://127.0.0.1:${port}`;
  const post = (body) => fetch(base + "/api/note", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { api, base, post, close: () => { app.close(); api.server.close(); } };
}

test("server: writes a note with Haiku 5.5 from the sentences read so far, and keeps it", async () => {
  const s = await setup(() => ({ body: message(JSON.stringify({ kind: "person", note: "A Pigeon who takes Alice for a serpent." })) }));
  try {
    const st = await (await fetch(s.base + "/api/status")).json();
    assert.deepEqual(st, { ai: true, model: "claude-haiku-5-5", left: 300 });
    const r = await s.post(ask);
    assert.equal(r.status, 200);
    const out = await r.json();
    assert.equal(out.note, "A Pigeon who takes Alice for a serpent.");
    assert.equal(out.kind, "person");
    assert.deepEqual(out.usage, { input: 812, output: 64 });
    const sent = s.api.seen[0];
    assert.equal(sent.path, "/v1/messages");
    assert.equal(sent.body.model, "claude-haiku-5-5");
    assert.equal(sent.body.output_config.effort, "low");
    assert.equal(sent.body.output_config.format.type, "json_schema");
    assert.match(sent.body.messages[0].content, /Name tapped: Pigeon/);
    assert.match(sent.body.messages[0].content, /\[V: Advice from a Caterpillar\]\n“Serpent!” screamed the Pigeon\./);
    assert.match(sent.body.system, /Never add anything from later in the book/);
    const again = await (await s.post(ask)).json();
    assert.equal(again.cached, true, "the same ask is answered from the cache");
    assert.equal(s.api.seen.length, 1, "and costs nothing more");
  } finally { s.close(); }
});

test("server: no key, a refusal, the daily cap, a refused key, and bad asks", async () => {
  const none = await setup(() => ({ body: message("{}") }), { noClient: true });
  try {
    assert.deepEqual(await (await fetch(none.base + "/api/status")).json(), { ai: false, model: null, left: 0 });
    const r = await none.post(ask);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).error, "no-key");
  } finally { none.close(); }

  const refuse = await setup(() => ({ body: message("", "refusal") }), { notesPerDay: 1 });
  try {
    const r = await refuse.post(ask);
    assert.equal(r.status, 422);
    assert.equal((await r.json()).error, "declined");
    const capped = await refuse.post({ ...ask, name: "Caterpillar" });
    assert.equal(capped.status, 429);
    assert.equal((await capped.json()).error, "daily-cap");
    assert.equal(refuse.api.seen.length, 1, "nothing is sent past the cap");
  } finally { refuse.close(); }

  const badKey = await setup(() => ({ status: 401, body: { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } } }));
  try {
    const r = await badKey.post(ask);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).error, "key-refused");
    assert.equal((await badKey.post({ name: "X", excerpts: [] })).status, 400);
    assert.equal((await badKey.post({ excerpts: ask.excerpts })).status, 400);
    assert.equal((await fetch(badKey.base + "/api/note")).status, 405);
  } finally { badKey.close(); }
});

test("server: serves the reader and the FriedJS files it imports, and nothing else", async () => {
  const s = await setup(() => ({ body: message("{}") }), { noClient: true });
  try {
    const home = await fetch(s.base + "/", { redirect: "manual" });
    assert.equal(home.status, 302);
    assert.equal(home.headers.get("location"), "/examples/epub-reader/");
    const page = await fetch(s.base + "/examples/epub-reader/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /fried reader/);
    assert.equal((await fetch(s.base + "/fried.js")).status, 200);
    assert.equal((await fetch(s.base + "/addons/fried-epub.js")).status, 200);
    assert.equal((await fetch(s.base + "/examples/epub-reader/books/alice.epub")).status, 200);
    for (const p of ["/package.json", "/examples/epub-reader/server.mjs", "/examples/epub-reader/.env", "/examples/epub-reader/node_modules/@anthropic-ai/sdk/package.json", "/examples/epub-reader/../../package.json", "/tooling/patcher.js", "/%2e%2e/etc/passwd", "/examples/epub-reader/.ENV", "/examples/epub-reader/%23.env%23", "/examples/epub-reader/.env.swp", "/examples/epub-reader/package.json", "/examples/epub-reader/README.md"]) {
      assert.equal((await fetch(s.base + p)).status, 404, p);
    }
  } finally { s.close(); }
});

test("server: another site can't have notes written, and the same note asked for twice at once is paid for once", async () => {
  const s = await setup(() => ({ body: message(JSON.stringify({ kind: "person", note: "A Pigeon." })) }));
  try {
    const plain = await fetch(s.base + "/api/note", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(ask) });
    assert.equal(plain.status, 403);
    const other = await fetch(s.base + "/api/note", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.com" }, body: JSON.stringify(ask) });
    assert.equal(other.status, 403);
    assert.equal(s.api.seen.length, 0);
    const both = await Promise.all([s.post(ask), s.post(ask)]);
    assert.deepEqual(both.map((r) => r.status), [200, 200]);
    assert.equal(s.api.seen.length, 1);
  } finally { s.close(); }
});

test("server: the day's count and the notes are kept over a restart, and a cap of 0 writes none", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reader-")), cachePath = path.join(dir, "notes.json");
  const reply = () => ({ body: message(JSON.stringify({ kind: "person", note: "A Pigeon." })) });
  const a = await setup(reply, { notesPerDay: 1, cachePath });
  try { assert.equal((await a.post(ask)).status, 200); } finally { a.close(); }
  const b = await setup(reply, { notesPerDay: 1, cachePath });
  try {
    assert.equal((await (await b.post(ask)).json()).cached, true);
    assert.equal((await b.post({ ...ask, name: "Caterpillar" })).status, 429);
    assert.equal(b.api.seen.length, 0);
  } finally { b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  const none = await setup(reply, { notesPerDay: 0 });
  try { assert.equal((await none.post(ask)).status, 429); } finally { none.close(); }
});

test("server: readAsk trims what the page sends to its limits", () => {
  const r = readAsk({ ...ask, name: "x".repeat(500), aliases: Array(20).fill("a"), excerpts: Array(100).fill({ text: "y".repeat(2000), where: "I" }) });
  assert.equal(r.ok, true);
  assert.equal(r.ask.name.length, 80);
  assert.equal(r.ask.aliases.length, 8);
  assert.ok(r.ask.excerpts.length <= 60 && r.ask.excerpts.every((e) => e.text.length <= 500));
  assert.ok(r.ask.excerpts.reduce((n, e) => n + e.text.length, 0) <= 24000);
});
