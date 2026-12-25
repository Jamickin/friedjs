// The fried.js tester, served from this folder: npm start. (HOST=0.0.0.0 to
// open it on a phone: see tooling/dev-server.mjs.)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MIME_TYPES, fileFor, listen, telemetry } from "./tooling/dev-server.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const server = http.createServer((req, res) => {
  if (telemetry(req, res, path.join(ROOT, "audit-logs"))) return;
  const file = fileFor(ROOT, req.url);
  const refuse = (code, text) => { res.writeHead(code, { "Content-Type": "text/plain" }); res.end(text); };
  if (!file) return refuse(404, "404 Not Found");
  fs.readFile(file, (err, content) => {
    if (err) return refuse(err.code === "ENOENT" || err.code === "EISDIR" ? 404 : 500, err.code === "ENOENT" || err.code === "EISDIR" ? "404 Not Found" : `Server Error: ${err.code}`);
    res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(content);
  });
});

listen(server, "PORT", 3000, (port) => console.log(`\n🚀 Fried.js tester server running at http://localhost:${port}/\n`));
