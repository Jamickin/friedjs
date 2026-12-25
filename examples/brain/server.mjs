// The brain's small server: it serves the page, and the brain's tools over
// HTTP, all from one file on this computer (BRAIN_FILE).
//
//   node examples/brain/server.mjs
//   -> open the address it prints (it carries the token) on this computer
//
// Settings, all from the environment:
//   BRAIN_FILE   ~/.fried-brain/brain.jsonl
//   PORT         4848
//   HOST         127.0.0.1 (this computer only); 0.0.0.0 lets a phone on the
//                same network open it, at the addresses it then prints
//   BRAIN_TOKEN  the key the page and tools send; made once and kept in
//                brain.token beside BRAIN_FILE when left out
//
// Routes (all but the page need the token):
//   GET  /api/log              the whole brain, one JSON record a line
//   POST /api/record           { record } or { records }: new records, all taken or none
//   POST /api/change           { id, set, was }: the fields that changed, and what they
//                              were on the page; or { id, remove: true, updated }.
//                              409 when someone changed the same thing meanwhile
//   GET  /api/changes?cursor=  what changed after the cursor, how many entries there
//                              are now and how many lines could not be read
//   POST /api/compact          rewrite the file, one line a record
//   GET  /api/tools, POST /api/call   the brain tools (fried-tools)
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, networkInterfaces } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createAppServer } from "../../addons/server/fried-serve.js";
import { createToolRegistry, createToolHttpHandlers } from "../../addons/server/fried-tools.js";
import { brainTools } from "../../addons/fried-brain.js";
import { openBrainFile } from "./store.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, "../..");
export const defaultBrainFile = () => process.env.BRAIN_FILE || join(homedir(), ".fried-brain", "brain.jsonl");

/** Was this file started by itself (node server.mjs), through a link or a drive letter in either case too? */
export function isMain(url) {
  if (!process.argv[1]) return false;
  let at = resolve(process.argv[1]);
  try { at = realpathSync(at); } catch {}
  const file = fileURLToPath(url);
  return process.platform === "win32" ? at.toLowerCase() === file.toLowerCase() : at === file;
}

/** The token for a brain file: BRAIN_TOKEN, or the one kept beside the file (made the first time). */
export function brainToken(file, env = process.env) {
  if (env.BRAIN_TOKEN) return env.BRAIN_TOKEN;
  const at = join(dirname(file), "brain.token");
  const kept = existsSync(at) ? readFileSync(at, "utf8").trim() : "";
  if (kept) return kept;
  mkdirSync(dirname(file), { recursive: true });
  const t = randomBytes(24).toString("hex");
  writeFileSync(at, t + "\n", { mode: 0o600 });
  return t;
}

const LOOPBACK = /^(localhost|127(\.\d+){3})$/;
/** This computer's own addresses on its networks (IPv4), as they are now. */
export const lanAddresses = () => Object.values(networkInterfaces()).flatMap((list) => list || [])
  .filter((a) => a.family === "IPv4" && !a.internal).map((a) => a.address);

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * A change made on a page that may be behind: only the fields in `set`, and
 * only where the entry still has what the page showed (`was`). Otherwise
 * nothing is changed, and the answer says which fields someone else changed.
 */
export function changeEntry(brain, { id, set, was = {}, remove, updated } = /** @type {any} */ ({})) {
  if (typeof id !== "string" || (!remove && (!set || typeof set !== "object"))) throw new Error("send { id, set, was } or { id, remove: true, updated }");
  const entry = brain.entries.find((e) => e.id === id);
  if (!entry) return remove ? { ok: true } : { error: "it was deleted elsewhere", gone: true };
  if (remove) {
    if (updated && !same(entry.updated || entry.ts, updated)) return { error: "it was changed elsewhere", differs: ["updated"], entry };
    brain.remove(id);
    return { ok: true };
  }
  const differs = Object.keys(set).filter((k) => k in was && !same(entry[k], was[k]) && !same(entry[k], set[k]));
  if (differs.length) return { error: `its ${differs.join(" and ")} changed elsewhere`, differs, entry };
  return { ok: true, entry: brain.update(id, set) };
}

/** @param {{ file?: string, port?: number, host?: string, token?: string }} [o] */
export function createBrainServer(o = {}) {
  const host = o.host === "::" || o.host === "*" ? "0.0.0.0" : o.host || "127.0.0.1";
  const file = o.file || defaultBrainFile();
  const token = o.token || brainToken(file);
  const store = openBrainFile(file, { source: "brain-server" });
  const { brain } = store;
  const tools = createToolRegistry("brain", { agent: brainTools(brain) });
  const http = createToolHttpHandlers(tools);
  const fresh = (fn) => (ctx) => { store.refresh(); return fn(ctx); };
  const js = { ".js": "text/javascript; charset=utf-8", ".html": "text/html; charset=utf-8" };
  const app = createAppServer({
    host,
    maxBodyBytes: 50_000_000, // a whole log, imported from the page
    port: o.port ?? 4848,
    auth: (t) => (t && t === token ? { role: "agent", id: "page" } : null),
    staticDirs: {
      page: { prefix: "/examples/brain/", dir: HERE, types: js },
      addons: { prefix: "/addons/", dir: join(ROOT, "addons"), types: { ".js": js[".js"] } },
    },
    staticFiles: { "/fried.js": { file: join(ROOT, "fried.js"), type: js[".js"] } },
    routes: {
      "GET /": { auth: false, handler: ({ res, query }) => { res.writeHead(302, { location: "/examples/brain/index.html?token=" + encodeURIComponent(query.get("token") || "") }); res.end(); } },
      "GET /api/log": fresh(({ send }) => send(200, brain.toJSONL(), "application/x-ndjson; charset=utf-8")),
      "POST /api/record": async ({ body }) => {
        const { record, records = [record] } = await body();
        if (!Array.isArray(records) || !records.length) throw new Error("send { record } or { records }");
        if (record?.removed && typeof record.id === "string") return { ok: true, removed: brain.remove(record.id) };
        const projects = records.filter((r) => r?.kind === "project"), entries = records.filter((r) => r?.kind !== "project");
        const taken = brain.merge({ projects, entries }); // (throws, and so answers 400, when one is no record)
        // As they stand here now, so the page shows what was kept.
        const ids = new Set(records.map((r) => r.id)), held = brain.entries.filter((e) => ids.has(e.id));
        const into = new Set([...ids, ...held.map((e) => e.project)]);
        return { ok: true, taken, entries: held, projects: brain.projectList.filter((p) => into.has(p.id)) };
      },
      "POST /api/change": async ({ body, send }) => {
        const change = await body();
        const done = store.write(() => changeEntry(brain, change));
        return done.error ? send(409, done) : done;
      },
      "GET /api/changes": fresh(({ query }) => ({ ...brain.changesSince(query.get("cursor") || ""), count: brain.entries.length, bad: store.bad })),
      "POST /api/compact": fresh(() => store.compact()),
      "GET /api/tools": fresh(http.handleList),
      "POST /api/call": fresh(http.handleCall),
    },
  });
  // Opened to the network, it answers to this computer's own addresses (looked
  // up each time: they change with the Wi-Fi). Any other name stays refused by
  // fried-serve, so a web page can't point its own name at this computer
  // (DNS rebinding); the token is needed all the same.
  if (!LOOPBACK.test(host)) {
    app.server.prependListener("request", (req) => {
      const [, name, port] = /^([^:]+):(\d+)$/.exec(req.headers.host || "") || [];
      const own = /** @type {any} */ (app.server.address())?.port;
      if (Number(port) === own && (name === host || lanAddresses().includes(name)) && name !== "0.0.0.0") req.headers.host = `127.0.0.1:${own}`;
    });
  }
  return {
    ...app, brain, store, token, file,
    /** Where to open the page: this computer, then the addresses a phone can use. */
    async listen() {
      const { port } = await app.listen();
      const names = LOOPBACK.test(host) ? [host] : host === "0.0.0.0" ? ["127.0.0.1", ...lanAddresses()] : [host];
      const urls = names.map((name) => `http://${name}:${port}`);
      return { port, url: urls[0], urls };
    },
  };
}

if (isMain(import.meta.url)) {
  const s = createBrainServer({ port: Number(process.env.PORT || 4848), host: process.env.HOST });
  const { urls } = await s.listen();
  console.log(`brain: ${s.file} (${s.brain.entries.length} entries${s.store.bad ? `, ${s.store.bad} unreadable lines skipped` : ""})`);
  console.log(`open ${urls[0]}/?token=${s.token}`);
  if (urls.length > 1) console.log("on a phone on the same network, open one of\n" + urls.slice(1).map((u) => `  ${u}/?token=${s.token}`).join("\n"));
}
