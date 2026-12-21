// The test DOM that ships with fried (tests/helpers/mini-dom.js): css()
// writes into it, and installMiniWindow gives fried-router an address with
// history. Apps on fried (Pivot) test their screens with it.
import test from "node:test";
import assert from "node:assert/strict";
import { installMiniDom, installMiniWindow, findAll, settle } from "./helpers/mini-dom.js";

const document = installMiniDom();
const window = installMiniWindow("https://example.test/f/");
const { css, createRoot, ui, state } = await import("../fried.js");
const { routeByPath, navigate, currentRoute } = await import("../addons/fried-router.js");

test("mini-dom: css() rules land in a sheet", () => {
  const s = css({ box: "color:red", "box:hover": "color:blue" });
  const sheet = document.head.childNodes.find((n) => n.sheet).sheet;
  assert.ok(sheet.cssRules.some((r) => r.startsWith(`.${s.box}{color:red`)));
  assert.ok(sheet.cssRules.some((r) => r.startsWith(`.${s.box}:hover{`)));
});

test("mini-dom: the router moves through a real-looking history", async () => {
  routeByPath({ base: "/f" });
  navigate("/day/2026-12-20");
  assert.equal(window.location.pathname, "/f/day/2026-12-20");
  window.history.back();
  assert.equal(currentRoute.value, "/");
});

test("mini-dom: findAll walks a drawn tree", async () => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const items = state(["a", "b"]);
  createRoot(() => ui("ul", {}, items.value.map((t) => ui("li", { key: t }, [t]))), el);
  items.value = ["a", "b", "c"];
  await settle();
  assert.deepEqual(findAll(el, (n) => n.tagName === "LI").map((n) => n.textContent), ["a", "b", "c"]);
});

test("mini-dom: focus moves with focus and blur events, as in a browser", () => {
  const a = document.createElement("input"), b = document.createElement("input");
  const seen = [];
  a.addEventListener("focus", () => seen.push("a focus"));
  a.addEventListener("blur", () => seen.push("a blur"));
  b.addEventListener("focus", () => seen.push("b focus"));
  a.focus();
  a.focus();
  b.focus();
  b.blur();
  assert.deepEqual(seen, ["a focus", "a blur", "b focus"]);
  assert.equal(document.activeElement, null);
});

test("mini-dom: a focused element taken out of the page loses focus without a blur", () => {
  const box = document.createElement("div");
  const field = document.createElement("input");
  box.appendChild(field);
  document.body.appendChild(box);
  let blurs = 0;
  field.addEventListener("blur", () => blurs++);
  field.focus();
  box.remove();
  assert.equal(document.activeElement, null);
  assert.equal(blurs, 0);
});
