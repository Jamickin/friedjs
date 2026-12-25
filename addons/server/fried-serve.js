import { createServer, ServerResponse } from 'node:http';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

// What the person running the server should know, said once each (and not without end: a stranger picks some of the words).
const said = new Set();
const warn = (text) => { if (said.size < 100 && !said.has(text)) { said.add(text); console.warn('fried-serve: ' + text); } };

const json = (res, code, data, type = 'application/json', headers = {}) => {
  // (Made before the head is sent: data that can't be JSON is then an error to answer, not a broken connection.)
  const body = type === 'application/json' ? JSON.stringify(data) : data;
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...headers });
  res.end(body);
};

export async function readJsonBody(req, maxBytes = 6_000_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error(`body too large: more than ${maxBytes} bytes (createAppServer's maxBodyBytes sets the limit)`), { code: 'ETOOBIG' });
    chunks.push(Buffer.from(chunk));
  }
  // (All of it at once: a character split between two chunks, an accent or an emoji, would come out as three �.)
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { throw new SyntaxError('the body is not JSON: ' + e.message); }
}

// (Its name only: behind a proxy the page is https and this server isn't.)
const hostOf = (origin) => { try { return new URL(origin).host; } catch { return ''; } };
const LOOPBACK = ['127.0.0.1', 'localhost'];

export function createAppServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = typeof options.port === 'string' && /^\d+$/.test(options.port) ? Number(options.port) : options.port ?? 7777; // (an environment variable is text)
  const inUrl = (name) => name.includes(':') ? `[${name}]` : name;
  const base = `http://${inUrl(host)}:${port}`;
  // Who a request may say it is for. A web page can point its own name at this computer (DNS rebinding), but its
  // requests then carry that name. The address the server was told to listen on is always one of its own.
  const everywhere = ['0.0.0.0', '::'].includes(host);
  const allowed = new Set((typeof options.allowedHosts === 'string' ? [options.allowedHosts] : [...options.allowedHosts || []]).map((h) => String(h).toLowerCase()));
  const own = new Set([...LOOPBACK, ...(everywhere ? [] : [inUrl(host).toLowerCase()])]);
  const hostOk = (header) => {
    const [, name, at] = /^(\[[^\]]*\]|[^:]*)(?::(\d+))?$/.exec(header) || [];
    if (allowed.has(header) || allowed.has(name)) return true;
    return own.has(name) && (port === 0 || (!options.allowedHosts && Number(at || 80) === port));
  };
  const routes = options.routes || {};
  const staticFiles = options.staticFiles || {};
  const parseBody = (req) => readJsonBody(req, options.maxBodyBytes ?? 6_000_000);
  const send = (res, code, data, type, headers) => json(res, code, data, type, headers);
  const server = createServer(async (req, res) => {
    const asked = (req.headers.host || '').toLowerCase();
    if (!hostOk(asked)) {
      warn(`refused a request for ${JSON.stringify(asked.slice(0, 80))}. If that is how you open this server (from a phone, say), add it to createAppServer's allowedHosts.`);
      return send(res, 403, { error: 'bad host' });
    }
    let url;
    try { url = new URL(req.url, base); } catch { return send(res, 400, { error: 'Invalid URL' }); }
    const path = url.pathname;
    try {
      const tokenHeader = req.headers.authorization || '';
      const token = /^Bearer /i.test(tokenHeader) ? tokenHeader.slice(7).trim() : url.searchParams.get('token');
      let who = options.auth ? await options.auth(token, req, url) : null;
      // `USERS[token]` with the token "constructor" or "__proto__" finds what every object has: that is nobody.
      if (typeof who === 'function' || who === Object.prototype) who = null;
      const file = ['GET', 'HEAD'].includes(req.method) ? staticFiles[path] : undefined;
      const declared = routes[`${req.method} ${path}`] ?? routes[path];
      const rawPath = (req.url || '').split('?')[0];
      for (const item of Object.values(options.staticDirs || {})) {
        // An address of its own wins over a folder it stands in, so a folder may be served at "/" beside the routes.
        if ((file || declared) && path.startsWith(item.prefix)) continue;
        if (rawPath.startsWith(item.prefix) || path.startsWith(item.prefix)) {
          if (serveStaticDir(item)(req, res, path)) return;
        }
      }
      if (file) {
        let bytes;
        try { bytes = readFileSync(file.file); } catch (e) {
          warn(`${path} is in staticFiles, but its file can't be read: ${e.message}`);
          return send(res, 404, { error: 'not found' });
        }
        // As text only to be changed: a picture or a font read as utf8 is ruined.
        const content = file.transform ? file.transform(bytes.toString('utf8')) : bytes;
        const ext = extname(file.file).toLowerCase();
        return send(res, 200, content, file.type || TYPES[ext] || (ext === '.json' ? 'application/json; charset=utf-8' : 'application/octet-stream'));
      }
      // options.notFound is a route spec used when nothing matched, e.g. { auth: true, handler } to 401 unknown paths.
      const route = declared ?? options.notFound;
      if (!route) return send(res, 404, { error: 'not found' });
      const spec = typeof route === 'function' ? { handler: route } : route;
      const requiresAuth = spec.auth ?? path.startsWith('/api/');
      if (requiresAuth && !who) {
        if (!options.auth) warn(`${path} needs a caller (every address under /api/ does), but createAppServer was given no auth(token) to say who that is. Give it one, or mark the route { auth: false, handler }.`);
        return send(res, 401, { error: spec.unauthError || options.unauthError || 'unauthorized' });
      }
      if (!who && req.headers.origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && hostOf(req.headers.origin) !== req.headers.host)
        warn(`${req.method} ${path} was sent by a page of another site (${req.headers.origin.slice(0, 80)}), and the route asks for no token. If it changes anything, any site open in this browser can do it: let the route need a caller, or check req.headers.origin.`);
      if (spec.role && !(Array.isArray(spec.role) ? spec.role : [spec.role]).includes(who?.role)) return send(res, 403, { error: 'master only' });
      // ctx.send is bound to this response: send(code, data, type?, headers?); the older send(res, code, data, ...) still works.
      const boundSend = (first, ...rest) => first instanceof ServerResponse ? send(first, ...rest) : send(res, first, ...rest);
      let read; // (the body can be read once: asked for again, it is the same one, not an empty one)
      const result = await spec.handler({ req, res, url, path, query: url.searchParams, who, body: () => read ??= parseBody(req), send: boundSend });
      if (result !== undefined && !res.writableEnded) send(res, 200, result);
      else if (!res.headersSent) {
        const quiet = setTimeout(() => warn(`${req.method} ${path} has not answered after 10 seconds: its handler ended without a value, and nothing was sent. Return something, or call send(code, data).`), 10_000).unref();
        res.on('close', () => clearTimeout(quiet));
      }
    } catch (error) {
      // A slip in the handler's own code: its author needs the place, the caller only that it failed.
      if (error instanceof TypeError || error instanceof ReferenceError || res.headersSent) console.error(`fried-serve: ${req.method} ${path} failed:`, error);
      // (The rest of a body too large is not waited for, so the connection can't be used again.)
      if (!res.headersSent) send(res, 400, { error: error?.message ?? String(error) }, undefined, error?.code === 'ETOOBIG' ? { connection: 'close' } : {});
      else res.destroy();
    }
  });
  return {
    server,
    listen: () => new Promise((resolveListen, reject) => {
      const onError = (e) => {
        server.off('listening', onListen);
        if (e.code === 'EADDRINUSE') e.message += `. Another program, or another copy of this one, has port ${port}: stop it, or pass another port (0 picks a free one).`;
        if (e.code === 'EADDRNOTAVAIL') e.message += `. "${host}" is not an address of this computer.`;
        reject(e);
      };
      const onListen = () => { server.off('error', onError); const actual = server.address().port; resolveListen({ port: actual, url: `http://${everywhere ? '127.0.0.1' : inUrl(host)}:${actual}` }); };
      server.once('error', onError); server.once('listening', onListen); server.listen(port, host);
    }),
    // (An open page keeps its event stream open for good, and close() waits for every connection.)
    close: () => new Promise((resolveClose, reject) => { server.close((e) => e ? reject(e) : resolveClose()); server.closeAllConnections(); }),
    send,
    readJsonBody,
  };
}

export function serveStaticDir(options) {
  const { prefix, dir, types = TYPES, cacheControl = 'no-cache' } = options;
  return (req, res, pathname) => {
    const notFound = () => { json(res, 404, { error: 'not found' }); return true; };
    const raw = (req.url || '').split('?')[0];
    // A raw URL under the prefix whose dot segments normalise out of it (/ui/../x) is an escape, not a route.
    if (!pathname.startsWith(prefix)) return raw.startsWith(prefix) ? notFound() : false;
    if (!['GET', 'HEAD'].includes(req.method)) return notFound();
    if (/%2e|%2f|%5c/i.test(raw.slice(prefix.length))) return notFound();
    let rel;
    try { rel = decodeURIComponent(pathname.slice(prefix.length)); } catch { return notFound(); }
    if (!prefix.endsWith('/')) rel = rel.replace(/^\//, ''); // ("/ui" as well as "/ui/")
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    if (rel.includes('..') || rel.includes('\\') || rel.includes('\0') || isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return notFound();
    if (!existsSync(dir)) warn(`${prefix} is served from ${resolve(dir)}, and there is no such folder.`);
    try {
      const root = realpathSync(dir);
      const target = resolve(root, rel);
      const fromRoot = relative(root, target);
      if (!fromRoot || fromRoot === '..' || fromRoot.startsWith('..' + sep) || isAbsolute(fromRoot)) return notFound();
      const real = realpathSync(target);
      const actual = relative(root, real);
      if (!actual || actual === '..' || actual.startsWith('..' + sep) || isAbsolute(actual) || !statSync(real).isFile()) return notFound();
      const type = types[extname(real).toLowerCase()];
      if (!type) {
        warn(`${pathname} was refused: its ending "${extname(real)}" is not in the types given for ${prefix}. Add it there to serve such files.`);
        return notFound();
      }
      res.writeHead(200, { 'content-type': type, 'cache-control': cacheControl });
      res.end(req.method === 'HEAD' ? undefined : readFileSync(real));
    } catch { return notFound(); }
    return true;
  };
}

const STALLED_MS = 30_000;

export function createSseHandler({ since = () => [], subscribe, pingMs = 20_000 }) {
  return ({ req, res, query }) => {
    // (They left while auth() was still at work: 'close' has been, and nothing would ever unsubscribe.)
    if (res.destroyed) return;
    // A browser that lost the stream asks again at the same address, and says where it had got to in this header.
    const from = Number(req.headers['last-event-id'] || query.get('since') || 0) || 0;
    const missed = since(from);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.flushHeaders(); // or the page counts as not connected until the first event, or the first ping
    // A reader that has stopped reading (a phone asleep, a page frozen) leaves everything sent since in this
    // process's memory. When nothing at all has got through for a while it is let go; it asks again when it wakes.
    let waiting = 0, movedAt = 0;
    const put = (text) => { if (!waiting++) movedAt = Date.now(); res.write(text, () => { waiting--; movedAt = Date.now(); }); };
    const write = (event) => put(`${Number.isFinite(event?.seq) ? `id: ${event.seq}\n` : ''}data: ${JSON.stringify(event)}\n\n`);
    for (const event of missed) write(event);
    const off = subscribe(write);
    if (typeof off !== 'function') warn("createSseHandler's subscribe(fn) must return a function that unsubscribes fn, or every page that leaves is still written to.");
    const ping = setInterval(() => {
      if (waiting && Date.now() - movedAt > STALLED_MS) return res.destroy();
      put(': ping\n\n');
    }, pingMs);
    // (res, not req: a request whose body was read has closed already.)
    res.on('close', () => { if (typeof off === 'function') off(); clearInterval(ping); });
  };
}
