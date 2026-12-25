// What server.js (the tester, unbundled) and server-prod.js (its dist/ build)
// share: which file a request may have, and saving a performance audit.
//
// Both listen on this computer only. To open the tester on a phone, start it
// with HOST=0.0.0.0 and use this computer's address on your network; anyone
// on that network can then read this folder, so stop it when you're done.
import fs from "node:fs";
import path from "node:path";

export const HOST = process.env.HOST || "127.0.0.1";

export const MIME_TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".epub": "application/epub+zip", ".stl": "model/stl",
};

/** Listens, and says in a line what to do when it can't. `name` is the environment variable that sets the port. */
export function listen(server, name, usual, ready) {
  const port = Number(process.env[name] || usual);
  const stop = (text) => { console.error(text); process.exit(1); };
  if (!Number.isInteger(port) || port < 0 || port > 65535) return stop(`${name}=${process.env[name]} is not a port: use a number from 0 to 65535.`);
  server.on("error", (err) => stop(err.code === "EADDRINUSE"
    ? `Port ${port} is taken, perhaps by another copy of this server. Stop that one, or use another port: ${name}=${port + 1}`
    : `The server can't start: ${err.message}`));
  server.listen(port, HOST, () => ready(server.address().port));
}

// The file under `root` a request's address names, or null: nothing above
// the folder ("/../../secret"), and nothing hidden (.git, .env).
export function fileFor(root, url) {
  let rel;
  try { rel = decodeURIComponent(url.split("?")[0]); } catch { return null; }
  if (rel.includes("\0") || rel.includes("\\")) return null;
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.join(root, rel), from = path.relative(root, file);
  if (!from || path.isAbsolute(from) || from.split(path.sep).some((part) => part.startsWith("."))) return null;
  return file;
}

const cell = (v) => (v == null || v === "" ? "-" : String(v).replace(/[|\r\n]/g, " "));

/** One audit as app.js sends it: added to history.jsonl, latest.json and a table of the last twenty. */
export function saveAudit(dir, data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("an audit is an object");
  data.timestamp = new Date().toISOString();
  fs.mkdirSync(dir, { recursive: true });
  const history = path.join(dir, "history.jsonl");
  fs.appendFileSync(history, JSON.stringify(data) + "\n");
  fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify(data, null, 2));
  let table = "| Time | Label | FPS | JS Heap (MB) | Render, median (ms) |\n|---|---|---|---|---|\n";
  for (const line of fs.readFileSync(history, "utf8").trim().split("\n").slice(-20).reverse()) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    table += `| ${cell(new Date(e.timestamp).toLocaleTimeString())} | ${cell(e.label || "auto")} | ${cell(e.domMetrics?.currentFps)} | ${cell(e.profiling?.memory?.usedJsHeapMb)} | ${cell(e.profiling?.renderLatencyMs?.p50)} |\n`;
  }
  fs.writeFileSync(path.join(dir, "README.md"), "# Performance Audit History\n\n" + table);
  return "audit-logs/latest.json";
}

/** Answers POST /api/telemetry; false when the request is something else. */
export function telemetry(req, res, dir) {
  if (req.method !== "POST" || req.url.split("?")[0] !== "/api/telemetry") return false;
  const answer = (code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  // Another site open in the same browser may not write here.
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) { answer(403, { ok: false, error: "wrong origin" }); return true; }
  const parts = [];
  let size = 0;
  req.on("data", (chunk) => { size += chunk.length; if (size > 1_000_000) { answer(413, { ok: false, error: "too large" }); req.destroy(); } else parts.push(chunk); });
  req.on("end", () => {
    let filename;
    try { filename = saveAudit(dir, JSON.parse(Buffer.concat(parts).toString("utf8"))); }
    catch (err) { return answer(400, { ok: false, error: err.message }); }
    answer(200, { ok: true, filename });
  });
  req.on("error", () => {});
  return true;
}
