// fried reader's small server: it serves the reader, and writes the notes
// for names that have none, with Claude Haiku 5.5, when a key is set.
//
//   cd examples/epub-reader
//   npm install
//   cp .env.example .env          # then put your key in .env
//   npm start                     # http://localhost:8080
//
// The key is read from the environment (ANTHROPIC_API_KEY), by the
// Anthropic SDK itself: it never reaches the page, and nothing here writes
// it anywhere. With no key the reader still works, with its sample notes.
//
// Settings, all from the environment:
//   ANTHROPIC_API_KEY  the key; leave it out for no AI notes
//   PORT               8080
//   HOST               127.0.0.1 (this computer only; 0.0.0.0 to reach it
//                      from your phone on the same Wi-Fi)
//   NOTES_PER_DAY      300: the most notes written in a day, a cap on spend
//                      (0 for none; the count is kept over a restart)
//
// A note is written from the sentences the reader has already read that
// name the thing, so it cannot give away what comes later. The page asks
// again only when the reader is further on and there is more to say; every
// note is kept, here (.notes-cache.json) and in the browser, and reused
// wherever the same thing is named.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-haiku-5-5";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");                  // the friedjs repo: the reader imports ../../fried.js
const START = "/examples/epub-reader/";

// What the page may send, at most.
const LIMIT = { body: 64 * 1024, name: 80, aliases: 8, known: 6, knownLen: 600, excerpts: 60, excerptLen: 500, total: 24000 };

const SYSTEM = `You write short notes for an e-reader. A reader is partway through a book and has tapped a name: a person, a place or a thing. You are given the sentences from the book that name it, up to where the reader has got to.

Write what those sentences show about it, the way someone who has read only that far would know it:
- Use only the sentences given. Never add anything from later in the book, even if you know the book: the reader has not got there, and a note must never spoil what is to come.
- Two or three plain sentences, under 60 words. No headings, no quotes from the text, no "in this book".
- If earlier notes are given, write only what the newer sentences add, in one or two sentences. If they add nothing, return an empty note.
- If the sentences say too little to tell what it is, say plainly what little they show.

Say whether it is a person (or a creature that speaks or acts like one), a place, or a thing.`;

const NOTE_SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["person", "place", "thing"] },
    note: { type: "string" },
  },
  required: ["kind", "note"],
  additionalProperties: false,
};

const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Check and trim what the page sent. Returns { ok, error } or { ok, ask }. */
export function readAsk(body) {
  if (!body || typeof body !== "object") return { ok: false, error: "not JSON" };
  const name = str(body.name, LIMIT.name);
  if (!name) return { ok: false, error: "no name" };
  const book = { title: str(body.book && body.book.title, 200), author: str(body.book && body.book.author, 120) };
  const aliases = (Array.isArray(body.aliases) ? body.aliases : []).map((a) => str(a, LIMIT.name)).filter(Boolean).slice(0, LIMIT.aliases);
  const known = (Array.isArray(body.known) ? body.known : []).map((k) => str(k, LIMIT.knownLen)).filter(Boolean).slice(0, LIMIT.known);
  let total = 0;
  const excerpts = [];
  for (const e of Array.isArray(body.excerpts) ? body.excerpts.slice(-LIMIT.excerpts) : []) {
    const text = str(e && e.text, LIMIT.excerptLen), where = str(e && e.where, 120);
    if (!text) continue;
    if (total + text.length > LIMIT.total) break;
    total += text.length;
    excerpts.push({ text, where });
  }
  if (!excerpts.length) return { ok: false, error: "no sentences to write from" };
  const upTo = Array.isArray(body.upTo) ? body.upTo.slice(0, 2).map((n) => Math.max(0, n | 0)) : [0, 0];
  return { ok: true, ask: { book, name, aliases, known, excerpts, upTo } };
}

function prompt(ask) {
  const lines = [];
  lines.push(`Book: ${ask.book.title || "(untitled)"}${ask.book.author ? ` by ${ask.book.author}` : ""}`);
  lines.push(`Name tapped: ${ask.name}${ask.aliases.length ? ` (also called: ${ask.aliases.join(", ")})` : ""}`);
  if (ask.known.length) { lines.push("", "Earlier notes:"); for (const k of ask.known) lines.push(`- ${k}`); }
  lines.push("", "The sentences that name it, in the order they come in the book, up to where the reader is:");
  let where = "";
  for (const e of ask.excerpts) {
    if (e.where && e.where !== where) { lines.push(`[${e.where}]`); where = e.where; }
    lines.push(e.text);
  }
  return lines.join("\n");
}

/**
 * The server, for `npm start` and for tests. `client` is an Anthropic client
 * (or null for none: no AI notes). Returns a node:http server.
 */
export function createReaderServer({ client = null, notesPerDay = 300, cachePath = null, log = () => {} } = {}) {
  const cache = new Map(), writing = new Map();             // notes kept, and notes being written now
  let day = "", written = 0;
  if (cachePath) {
    try {
      const { _day, ...notes } = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      for (const [k, v] of Object.entries(notes)) cache.set(k, v);
      if (_day) { day = String(_day.day); written = Number(_day.written) || 0; }
    } catch { /* no cache yet */ }
  }
  // (Written beside it and renamed: a stop halfway leaves the old file whole.)
  const saveCache = () => {
    if (!cachePath) return;
    try {
      fs.writeFileSync(cachePath + ".tmp", JSON.stringify({ _day: { day, written }, ...Object.fromEntries(cache) }));
      fs.renameSync(cachePath + ".tmp", cachePath);
    } catch (err) { log("could not save the note cache: " + err.message); }
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const left = () => { if (day !== today()) { day = today(); written = 0; } return Math.max(0, notesPerDay - written); };

  function writeNote(ask) {
    const key = crypto.createHash("sha256").update(JSON.stringify([MODEL, ask.book, ask.name, ask.known, ask.excerpts])).digest("hex");
    if (cache.has(key)) return { status: 200, body: { ...cache.get(key), cached: true } };
    // The same note asked for twice at once (two taps, two tabs) is written, and paid for, once.
    if (!writing.has(key)) writing.set(key, writeNew(ask, key).finally(() => writing.delete(key)));
    return writing.get(key);
  }
  async function writeNew(ask, key) {
    if (!client) return { status: 503, body: { error: "no-key" } };
    if (left() <= 0) return { status: 429, body: { error: "daily-cap", message: `The ${notesPerDay} notes for today are written. More tomorrow.` } };
    written++;
    saveCache();
    let res;
    try {
      res = await client.messages.create({
        model: MODEL,
        max_tokens: 2048,                                   // room for its thinking and the note
        output_config: { effort: "low", format: { type: "json_schema", schema: NOTE_SCHEMA } },
        system: SYSTEM,
        messages: [{ role: "user", content: prompt(ask) }],
      });
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return { status: 503, body: { error: "key-refused", message: "The API key was not accepted." } };
      if (err instanceof Anthropic.RateLimitError) return { status: 429, body: { error: "busy", message: "Too many notes at once. Try again in a minute." } };
      if (err instanceof Anthropic.APIConnectionError) return { status: 502, body: { error: "unreachable", message: "Could not reach the AI just now." } };
      if (err instanceof Anthropic.APIError) return { status: 502, body: { error: "api", message: `The AI answered with an error (${err.status}).` } };
      throw err;
    }
    if (res.stop_reason === "refusal") return { status: 422, body: { error: "declined", message: "The AI declined to write this note." } };
    // (The answer is the text block, after any thinking blocks; structured output makes it JSON of NOTE_SCHEMA.)
    let out = null;
    try { out = JSON.parse((res.content.find((b) => b.type === "text") || {}).text || ""); } catch { out = null; }
    if (res.stop_reason === "max_tokens" || !out || typeof out.note !== "string") return { status: 502, body: { error: "unreadable", message: "The AI's answer could not be read." } };
    const note = { kind: out.kind, note: out.note.trim(), model: MODEL, usage: { input: res.usage?.input_tokens || 0, output: res.usage?.output_tokens || 0 } };
    cache.set(key, note);
    saveCache();
    log(`note for "${ask.name}" (${note.usage.input} in, ${note.usage.output} out)`);
    return { status: 200, body: note };
  }

  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".epub": "application/epub+zip", ".css": "text/css", ".md": "text/plain; charset=utf-8" };
  // Only the reader and the FriedJS files it imports are served: named one by one, so a file nobody
  // thought of (an editor's copy of .env, say) is not.
  const servable = (rel) => rel === "fried.js" || /^addons\/[\w-]+\.js$/.test(rel) || /^examples\/epub-reader\/(index\.html|reader\.js|samples\.js|books\/\w[\w.-]*\.epub)$/.test(rel);
  // A note costs money, so only the reader's own page may ask for one: a page on another site can post
  // here, but not as JSON without asking first, and it says where it comes from.
  const fromHere = (req) => {
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return false;
    const origin = req.headers.origin;
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  };

  function send(res, status, body, type = "application/json") {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(type === "application/json" ? JSON.stringify(body) : body);
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://reader.local");
      if (url.pathname === "/api/status" && req.method === "GET") return send(res, 200, { ai: !!client, model: client ? MODEL : null, left: client ? left() : 0 });
      if (url.pathname === "/api/note") {
        if (req.method !== "POST") return send(res, 405, { error: "POST only" });
        if (!fromHere(req)) return send(res, 403, { error: "only the reader's own page can ask" });
        let size = 0;
        const chunks = [];
        for await (const c of req) { size += c.length; if (size > LIMIT.body) return send(res, 413, { error: "too big" }); chunks.push(c); }
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(res, 400, { error: "not JSON" }); }
        const r = readAsk(body);
        if (!r.ok) return send(res, 400, { error: r.error });
        const out = await writeNote(r.ask);
        return send(res, out.status, out.body);
      }
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "GET only" });
      if (url.pathname === "/" || url.pathname === START.slice(0, -1)) { res.writeHead(302, { Location: START }); return res.end(); }
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      if (rel.endsWith("/") || rel === "") rel += "index.html";
      const file = path.resolve(ROOT, rel);
      if (!file.startsWith(ROOT + path.sep) || !servable(path.relative(ROOT, file).split(path.sep).join("/"))) return send(res, 404, "not found", "text/plain");
      fs.readFile(file, (err, data) => {
        if (err) return send(res, 404, "not found", "text/plain");
        send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream");
      });
    } catch (err) {
      log("error: " + (err && err.message));
      if (!res.headersSent) send(res, 500, { error: "server" });
    }
  });
}

// `npm start`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  const port = Number(process.env.PORT) || 8080, host = process.env.HOST || "127.0.0.1";
  const cap = Number(process.env.NOTES_PER_DAY || 300), notesPerDay = Number.isFinite(cap) && cap >= 0 ? cap : 300;
  const server = createReaderServer({
    client: hasKey ? new Anthropic() : null,
    notesPerDay,
    cachePath: path.join(HERE, ".notes-cache.json"),
    log: (m) => console.log(new Date().toISOString().slice(11, 19), m),
  });
  server.listen(port, host, () => {
    console.log(`fried reader: http://${host === "0.0.0.0" ? "localhost" : host}:${port}${START}`);
    console.log(hasKey ? `AI notes on (${MODEL}), at most ${notesPerDay} a day.` : "No ANTHROPIC_API_KEY set: the reader works with its sample notes only.");
  });
}
