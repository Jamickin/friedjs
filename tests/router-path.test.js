// addons/fried-router.js, 0.27.0: real addresses (routeByPath), href(),
// navigate with replace, back and forward, and which link clicks it takes.
import test from "node:test";
import assert from "node:assert/strict";

const listeners = {};
const history = [];
globalThis.window = {
  location: { hash: "", pathname: "/f/day/2026-12-20", search: "?highlight=e1", origin: "https://chadz.co.za" },
  addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
  history: {
    pushState: (_s, _t, url) => { history.push(["push", url]); setPath(url); },
    replaceState: (_s, _t, url) => { history.push(["replace", url]); setPath(url); },
  },
  scrollTo: () => {},
};
function setPath(url) {
  const u = new URL(url, "https://chadz.co.za");
  window.location.pathname = u.pathname;
  window.location.search = u.search;
}
const docListeners = {};
globalThis.document = { addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); } };

const { currentRoute, navigate, routeByPath, href, linkRoute, router } = await import("../addons/fried-router.js");

test("routeByPath: the route is the path under base, query kept", () => {
  routeByPath({ base: "/f/" });
  assert.equal(currentRoute.value, "/day/2026-12-20?highlight=e1");
  assert.equal(href("/money"), "/f/money");
  const routes = { "/day/:date": ({ params, query }) => params.date + " " + query.highlight };
  assert.equal(router(routes), "2026-12-20 e1");
});

test("navigate: pushes a real address, or replaces it", () => {
  navigate("/money");
  assert.deepEqual(history.at(-1), ["push", "/f/money"]);
  assert.equal(currentRoute.value, "/money");
  navigate("/money?book=bsforge", { replace: true });
  assert.deepEqual(history.at(-1), ["replace", "/f/money?book=bsforge"]);
  assert.equal(currentRoute.value, "/money?book=bsforge");
});

test("back and forward follow the address", () => {
  setPath("/f/board");
  for (const fn of listeners.popstate) fn({});
  assert.equal(currentRoute.value, "/board");
});

const anchor = (attrs) => ({ getAttribute: (k) => (k in attrs ? attrs[k] : null), hasAttribute: (k) => k in attrs });
const click = (extra = {}) => ({ button: 0, defaultPrevented: false, ...extra });
const O = "https://chadz.co.za";

test("linkRoute: takes plain clicks on the site's own links under base", () => {
  assert.equal(linkRoute(click(), anchor({ href: "/f/recipes" }), O), "/recipes");
  assert.equal(linkRoute(click(), anchor({ href: "/f/page/HoP?tab=calls" }), O), "/page/HoP?tab=calls");
  assert.equal(linkRoute(click(), anchor({ href: "https://chadz.co.za/f/board" }), O), "/board");
  assert.equal(linkRoute(click(), anchor({ href: "/f" }), O), "/");
});

test("linkRoute: leaves everything else to the browser", () => {
  assert.equal(linkRoute(click(), anchor({ href: "/connect/authorize" }), O), null, "outside base: classic Pivot");
  assert.equal(linkRoute(click(), anchor({ href: "https://example.com/f/x" }), O), null, "another site");
  assert.equal(linkRoute(click(), anchor({ href: "mailto:a@b.c" }), O), null);
  assert.equal(linkRoute(click(), anchor({ href: "#top" }), O), null);
  assert.equal(linkRoute(click({ ctrlKey: true }), anchor({ href: "/f/x" }), O), null, "opens a new tab");
  assert.equal(linkRoute(click({ button: 1 }), anchor({ href: "/f/x" }), O), null, "middle click");
  assert.equal(linkRoute(click(), anchor({ href: "/f/x", target: "_blank" }), O), null);
  assert.equal(linkRoute(click(), anchor({ href: "/f/x", download: "" }), O), null);
  assert.equal(linkRoute(click({ defaultPrevented: true }), anchor({ href: "/f/x" }), O), null);
});

test("routeByPath: a click on an in-app link changes the route with no reload", () => {
  const a = anchor({ href: "/f/calendar" });
  a.closest = () => a;
  const event = { button: 0, defaultPrevented: false, target: a, preventDefault() { this.defaultPrevented = true; } };
  for (const fn of docListeners.click) fn(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(currentRoute.value, "/calendar");
  assert.deepEqual(history.at(-1), ["push", "/f/calendar"]);
});

test("navigate: \"?tab=2\" and \"#part\" are of the page you are on", () => {
  navigate("/calendar");
  navigate("?tab=2");
  assert.equal(currentRoute.value, "/calendar?tab=2");
  assert.deepEqual(history.at(-1), ["push", "/f/calendar?tab=2"]);
  navigate("?tab=3");
  assert.equal(currentRoute.value, "/calendar?tab=3");
});
