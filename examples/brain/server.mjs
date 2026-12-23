// The brain's small server: it serves the page, and the brain's tools over
// HTTP, all from one file on this computer (BRAIN_FILE).
//
//   node examples/brain/server.mjs
//   -> open the address it prints (it carries the token) on this computer
//
// Settings, all from the environment:
//   BRAIN_FILE   ~/.fried-brain/brain.jsonl
//   PORT         4848
//   HOST         127.0.0.1 (this computer only)
//   BRAIN_TOKEN  the key the page and tools send; made once and kept in
//                brain.token beside BRAIN_FILE when left out
//
// Routes (all but the page need the token):
//   GET  /api/log              the whole brain, one JSON record a line
//   POST /api/record           { record }: one record the page wrote
//   GET  /api/changes?cursor=  what changed after the cursor
//   POST /api/compact          rewrite the file, one line a record
//   GET  /api/tools, POST /api/call   the brain tools (fried-tools)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createAppServer } from "../../addons/server/fried-serve.js";
import { createToolRegistry, createToolHttpHandlers } from "../../addons/server/fried-tools.js";
import { brainTools, readBrainLog } from "../../addons/fried-brain.js";
import { openBrainFile } from "./store.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, "../..");
export const defaultBrainFile = () => process.env.BRAIN_FILE || join(homedir(), ".fried-brain", "brain.jsonl");

/** The token for a brain file: BRAIN_TOKEN, or the one kept beside the file (made the first time). */
export function brainToken(file, env = process.env) {
  if (env.BRAIN_TOKEN) return env.BRAIN_TOKEN;
  const at = join(dirname(file), "brain.token");
  if (existsSync(at)) return readFileSync(at, "utf8").trim();
  mkdirSync(dirname(file), { recursive: true });
  const t = randomBytes(24).toString("hex");
  writeFileSync(at, t + "\n", { mode: 0o600 });
  return t;
}

/** @param {{ file?: string, port?: number, host?: string, token?: string }} [o] */
export function createBrainServer(o = {}) {
  const file = o.file || defaultBrainFile();
  const token = o.token || brainToken(file);
  const store = openBrainFile(file, { source: "brain-server" });
  const { brain } = store;
  const tools = createToolRegistry("brain", { agent: brainTools(brain) });
  const http = createToolHttpHandlers(tools);
  const fresh = (fn) => (ctx) => { store.refresh(); return fn(ctx); };
  const js = { ".js": "text/javascript; charset=utf-8", ".html": "text/html; charset=utf-8" };
  const app = createAppServer({
    host: o.host || "127.0.0.1",
    port: o.port ?? 4848,
    auth: (t) => (t && t === token ? { role: "agent", id: "page" } : null),
    staticDirs: {
      page: { prefix: "/examples/brain/", dir: HERE, types: js },
      addons: { prefix: "/addons/", dir: join(ROOT, "addons"), types: { ".js": js[".js"] } },
    },
    staticFiles: { "/fried.js": { file: join(ROOT, "fried.js"), type: js[".js"] } },
    routes: {
      "GET /": { auth: false, handler: ({ res, query }) => { res.writeHead(302, { location: "/examples/brain/index.html" + (query.get("token") ? "?token=" + encodeURIComponent(query.get("token")) : "") }); res.end(); } },
      "GET /api/log": fresh(({ send }) => send(200, brain.toJSONL(), "application/x-ndjson; charset=utf-8")),
      "POST /api/record": fresh(async ({ body }) => {
        const { record } = await body();
        if (!record || typeof record.id !== "string") throw new Error("send { record }");
        if (record.removed) return { ok: true, removed: brain.remove(record.id) };
        const got = readBrainLog(JSON.stringify(record));
        if (!got.projects.length && !got.entries.length) throw new Error("that is not a brain record");
        return { ok: true, taken: brain.merge(got) };
      }),
      "GET /api/changes": fresh(({ query }) => brain.changesSince(query.get("cursor") || "")),
      "POST /api/compact": fresh(() => store.compact()),
      "GET /api/tools": fresh(http.handleList),
      "POST /api/call": fresh(http.handleCall),
    },
  });
  return { ...app, brain, store, token, file };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = createBrainServer({ port: Number(process.env.PORT || 4848), host: process.env.HOST });
  const { url } = await s.listen();
  console.log(`brain: ${s.file} (${s.brain.entries.length} entries${s.store.bad ? `, ${s.store.bad} unreadable lines skipped` : ""})`);
  console.log(`open ${url}/?token=${s.token}`);
}
