// The built tester, dist/, as it would be served for real: npm run serve:prod.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { HOST, MIME_TYPES, fileFor, telemetry } from "./tooling/dev-server.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PROD_PORT || 8080);
const DIST_DIR = path.join(ROOT, "dist");

const server = http.createServer((req, res) => {
  if (telemetry(req, res, path.join(ROOT, "audit-logs"))) return;
  const file = fileFor(DIST_DIR, req.url);
  const refuse = (code, text) => { res.writeHead(code, { "Content-Type": "text/plain" }); res.end(text); };
  if (!file) return refuse(404, "404 Not Found");
  fs.readFile(file, (err, content) => {
    if (err) return refuse(err.code === "ENOENT" || err.code === "EISDIR" ? 404 : 500, err.code === "ENOENT" || err.code === "EISDIR" ? "404 Not Found" : "500 Internal Error");
    // (no-cache: asked for again each time. The names in dist/ carry no hash,
    // so a browser told to keep them would go on running the last build.)
    const headers = { "Content-Type": MIME_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache", Vary: "Accept-Encoding" };
    if (!/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) { res.writeHead(200, headers); return res.end(content); }
    zlib.gzip(content, (gzipErr, gzipped) => {
      if (gzipErr) { res.writeHead(200, headers); return res.end(content); }
      res.writeHead(200, { ...headers, "Content-Encoding": "gzip" });
      res.end(gzipped);
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n🚀 PRODUCTION PREVIEW SERVER: http://localhost:${/** @type {any} */ (server.address()).port}/\n   Serving optimized, gzipped dist/ assets.\n`);
});
