import { state, action, nextTick } from "../fried.js";

/**
 * A lightweight router for Fried.js.
 *
 * Two modes:
 *   - Hash routes (the default): #/about. Works on any static file server
 *     with no setup, as before 0.27.0.
 *   - Real addresses: call routeByPath({ base }) once, before the first
 *     render, and the route is the page's own path (/about, /day/2026-12-20).
 *     The server has to answer every path with the app's page (a "200.html"
 *     or "/* /index.html 200" rewrite). Links inside the app are taken over,
 *     so a click on <a href="/about"> changes the route without a reload.
 */

// "hash" or "path"
let mode = "hash";
let base = "";

const fromHash = () => window.location.hash.slice(1) || "/";
const fromPath = () => {
  const loc = window.location;
  let p = loc.pathname || "/";
  if (base && (p === base || p.startsWith(base + "/"))) p = p.slice(base.length) || "/";
  return p + (loc.search || "");
};

// A route as the address bar will give it back: "/café" is "/caf%C3%A9" there.
// navigate() stores that form at once, so currentRoute doesn't change a
// second time when the browser reports it. (So compare with href's or a
// matched route's params, which are decoded, not with a name typed by hand.)
function asAddress(path) {
  let p = path == null || path === "" ? "/" : String(path);
  try {
    if (mode === "hash") return new URL("#" + (p.startsWith("#") ? p.slice(1) || "/" : p), "http://x").hash.slice(1);
    // ("?tab=2" and "#team" are of the page you are on.)
    const here = currentRoute.value;
    if (p[0] === "#") p = here + p; else if (p[0] === "?") p = here.split("?")[0] + p; else if (p[0] !== "/") p = "/" + p;
    const url = new URL("http://x" + base + p);
    return url.pathname.slice(base.length) + url.search + url.hash;
  } catch (_) { return p; }
}

// The reactive state driving the router
export const currentRoute = state(fromHash());

// Listen for browser Back/Forward buttons
window.addEventListener("hashchange", () => {
  if (mode !== "hash") return;
  const newRoute = fromHash();
  if (currentRoute.value !== newRoute) {
    currentRoute.value = newRoute;
  }
});

window.addEventListener("popstate", () => {
  if (mode !== "path") return;
  const newRoute = fromPath();
  if (currentRoute.value !== newRoute) currentRoute.value = newRoute;
});

// The address to put in an <a href> for a route, in either mode:
// href("/about") is "#/about" for hash routes and "/app/about" with base "/app".
export function href(path) {
  const p = path == null || path === "" ? "/" : String(path);
  return mode === "hash" ? "#" + p : base + p;
}

// Programmatic navigation (call this from button clicks).
// navigate(path, { replace: true }) swaps the current history entry instead
// of adding one: for a redirect, so that Back doesn't land on it again.
export const navigate = action("navigate", (path, opts) => {
  const full = asAddress(path);
  const replace = opts && opts.replace;
  if (mode === "hash") {
    if (currentRoute.value === full) return;
    if (replace && window.history && window.history.replaceState) window.history.replaceState(null, "", "#" + full);
    else window.location.hash = full;
    currentRoute.value = full;
    return;
  }
  // "/about#team" is the route "/about", scrolled to the element "team".
  const cut = full.indexOf("#"), route = cut < 0 ? full : full.slice(0, cut), part = cut < 0 ? "" : full.slice(cut + 1);
  if (currentRoute.value === route && !part) return;
  if (replace) window.history.replaceState(null, "", base + full);
  else window.history.pushState(null, "", base + full);
  if (typeof window.scrollTo === "function" && !(opts && opts.keepScroll)) window.scrollTo(0, 0);
  currentRoute.value = route;
  if (part) nextTick(() => { const el = document.getElementById(decode(part)); if (el) el.scrollIntoView(); });
});

// Which clicks on a link the router takes over: a plain left click, no
// modifier keys, not already handled, no target or download, and an
// address on this site under `base`. Returns the route, or null. (A link to
// a part of the page it is on, "#team", is the browser's.)
export function linkRoute(event, anchor, origin) {
  if (!anchor || event.defaultPrevented) return null;
  if (event.button !== undefined && event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const target = anchor.getAttribute("target");
  if (target && target !== "_self") return null;
  if (anchor.hasAttribute("download") || /(^|\s)external(\s|$)/.test(anchor.getAttribute("rel") || "")) return null;
  const raw = anchor.getAttribute("href");
  if (raw == null || raw === "" || raw.startsWith("#")) return null;
  // "?tab=2" and "team" are relative to the page, as the browser reads them.
  let url;
  try { url = new URL(raw, anchor.baseURI || origin + "/"); } catch (_) { return null; }
  if (url.origin !== origin) return null;
  let p = url.pathname;
  if (base) {
    if (p !== base && !p.startsWith(base + "/")) return null;
    p = p.slice(base.length) || "/";
  }
  return p + url.search;
}

// Switches to real addresses. Call once, before the first render.
// `base` is the folder the app is served from ("" for the site's root,
// "/f" for chadz.co.za/f/...), with no trailing slash.
export function routeByPath(opts) {
  mode = "path";
  base = (opts && opts.base ? String(opts.base) : "").replace(/\/+$/, "");
  if (base && !base.startsWith("/")) base = "/" + base;
  const now = fromPath();
  if (currentRoute.value !== now) currentRoute.value = now;
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (event) => {
      const t = /** @type {any} */ (event.target);
      const anchor = t && t.closest ? t.closest("a[href]") : null;
      const route = linkRoute(event, anchor, window.location.origin);
      if (route == null) return;
      const part = anchor.hash || "";
      if (part && currentRoute.value === route) return; // a part of this page: the browser scrolls to it
      event.preventDefault();
      navigate(route + part);
    });
  }
}

// decodeURIComponent that keeps the raw text on a bad escape ("%E0%A4%A").
function decode(text) {
  try { return decodeURIComponent(text); } catch (_) { return text; }
}

// "/done?agent=codex&day=today" -> { path: "/done", query: { agent: "codex", day: "today" } }.
// Query keys and values are URL-decoded ("+" is a space); the first value of a repeated key wins.
export function parseRoute(path) {
  const full = path == null || path === "" ? "/" : String(path);
  const q = full.indexOf("?");
  const query = {};
  if (q >= 0) {
    for (const part of full.slice(q + 1).split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const key = decode((eq < 0 ? part : part.slice(0, eq)).replace(/\+/g, " "));
      if (Object.prototype.hasOwnProperty.call(query, key)) continue;
      const value = eq < 0 ? "" : decode(part.slice(eq + 1).replace(/\+/g, " "));
      Object.defineProperty(query, key, { value, enumerable: true, writable: true, configurable: true });
    }
  }
  return { path: (q < 0 ? full : full.slice(0, q)) || "/", query };
}

// "/a/b/" and "/a/b" are the same route; "/" stays "/".
function segmentsOf(path) {
  const trimmed = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return trimmed.split("/");
}

// Patterns other routers have and this one doesn't: said once.
const looked = new Set();
function lookAtPattern(pattern) {
  looked.add(pattern);
  if (/:[^/]*[?*+(]|\*./.test(pattern) || /[^/]\/\*$|^\/\*$/.test(pattern)) console.warn(`fried-router: "${pattern}" matches only itself: a route is made of plain segments and ":name", and "*" alone is the page for everything else. Write each length as a route of its own.`);
}

const own = (routes, key) =>
  Object.prototype.hasOwnProperty.call(routes, key) && typeof routes[key] === "function";

// Finds the view for `path` in a route table. Order: the exact key (the
// whole path, query included, as before 0.3.0), the exact key without the
// query, then ":param" patterns compared segment by segment (no regex, so
// pattern text is never interpreted): the pattern with the most literal
// segments wins, ties go to the one declared first. "*" is the last resort.
// Returns { view, params, query, path, pattern } or null.
export function matchRoute(routes, path) {
  if (!routes) return null;
  const full = path == null || path === "" ? "/" : String(path);
  const parsed = parseRoute(full);
  const hit = (pattern, params) => ({ view: routes[pattern], params, query: parsed.query, path: parsed.path, pattern });

  if (own(routes, full)) return hit(full, {});
  if (own(routes, parsed.path)) return hit(parsed.path, {});

  const segs = segmentsOf(parsed.path), plain = segs.map(decode);
  let best = null, bestLiterals = -1;
  for (const pattern of Object.keys(routes)) {
    if (pattern === "*" || typeof routes[pattern] !== "function") continue;
    if (!looked.has(pattern)) lookAtPattern(pattern);
    const pats = segmentsOf(pattern);
    if (pats.length !== segs.length) continue;
    let literals = 0, params = {}, ok = true;
    for (let i = 0; i < pats.length && ok; i++) {
      const p = pats[i];
      if (p.length > 1 && p[0] === ":") {
        if (segs[i] === "") ok = false;
        else Object.defineProperty(params, p.slice(1), { value: plain[i], enumerable: true, writable: true, configurable: true });
      } else if (p === segs[i] || p === plain[i]) literals++; // "/café" is "/caf%C3%A9" in the address bar
      else ok = false;
    }
    if (ok && literals > bestLiterals) { best = hit(pattern, params); bestLiterals = literals; }
  }
  if (best) return best;

  if (own(routes, "*")) return hit("*", {});
  return null;
}

// A helper to easily render the matching route. The view gets one
// argument, { params, query, path }; views that take none still work.
export function router(routes) {
  const m = matchRoute(routes, currentRoute.value);
  return m ? m.view({ params: m.params, query: m.query, path: m.path }) : null;
}
