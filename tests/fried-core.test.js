// The core renderer, on the mini DOM: what the review of 25 Dec 2026 found
// (0.30.0). Each of these failed before its fix, in a real browser too.
import test from "node:test";
import assert from "node:assert/strict";
import { installMiniDom, settle } from "./helpers/mini-dom.js";

const document = installMiniDom();
const { state, derived, ui, createRoot } = await import("../fried.js");

const host = () => { const el = document.createElement("div"); document.body.appendChild(el); return el; };
// Draws view() now and gives a way to draw it again and look.
function draw(view) {
  const n = state(0);
  const root = createRoot(() => { n.value; return view(); }, host());
  return { el: root.element, again: async () => { n.value++; await settle(); return root.element.firstChild; } };
}
const words = (el) => el.childNodes.map((c) => c.textContent).join(" ");

test("children come out in the order they are given, whatever moves past what", async () => {
  // A seeded shuffle of keyed elements, unkeyed elements and text.
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let now = [];
  const next = () => {
    const letters = [..."abcdefgh"].map((c) => [rand(), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]).slice(0, Math.floor(rand() * 9));
    return letters.map((c) => { const r = rand(); return r < 0.15 ? "t" + c : r < 0.3 ? ui("i", {}, ["u" + c]) : ui(r < 0.65 ? "p" : "b", { key: c }, [c]); });
  };
  const d = draw(() => ui("div", {}, now));
  for (let i = 0; i < 1500; i++) {
    const before = new Map(d.el.firstChild.childNodes.filter((c) => c._friedKey != null).map((c) => [c._friedKey + c.tagName, c]));
    now = next();
    const el = await d.again();
    assert.equal(words(el), now.map((c) => (typeof c === "string" ? c : c.children[0])).join(" "), "round " + i);
    for (const c of el.childNodes) if (c._friedKey != null && before.has(c._friedKey + c.tagName)) assert.equal(c, before.get(c._friedKey + c.tagName), "a keyed node keeps its element");
  }
});

test("a key of 0 is a key", async () => {
  let list = [0, 1, 2];
  const d = draw(() => ui("ul", {}, list.map((i) => ui("li", { key: i }, ["i" + i]))));
  const zero = d.el.firstChild.childNodes[0];
  list = [2, 1, 0];
  const ul = await d.again();
  assert.equal(words(ul), "i2 i1 i0");
  assert.equal(ul.childNodes[2], zero);
});

test("a message drawn in front of an unkeyed field leaves the field alone", async () => {
  let wrong = false;
  const d = draw(() => ui("form", {}, [wrong && ui("p", {}, ["Too short"]), ui("input", { type: "text" })]));
  const field = d.el.firstChild.childNodes[0];
  field.value = "half a word"; field.focus();
  wrong = true;
  const form = await d.again();
  assert.equal(form.childNodes[1], field, "the same element, so its text, focus and the phone's keyboard stay");
  assert.equal(document.activeElement, field);
  wrong = false;
  assert.equal((await d.again()).childNodes[0], field);
});

test("two siblings with one key: said once, and nothing left behind", async () => {
  let list = ["a", "a", "b"];
  const said = [], was = console.error;
  console.error = (m) => said.push(m);
  try {
    const d = draw(() => ui("ul", {}, list.map((k) => ui("li", { key: k }, [k]))));
    list = ["b", "a"];
    assert.equal(words(await d.again()), "b a");
    list = ["a", "b", "a"];
    assert.equal(words(await d.again()), "a b a");
    list = ["c", "a", "a"];
    assert.equal(words(await d.again()), "c a a");
  } finally { console.error = was; }
  assert.match(said.join(), /Duplicate key/);
});

test("a handler taken away and given back runs once a tap", async () => {
  let on = true, taps = 0;
  const d = draw(() => ui("button", on ? { onclick: () => { taps++; } } : {}, ["x"]));
  for (const v of [false, true, false, true]) { on = v; await d.again(); }
  d.el.firstChild.dispatch("click");
  assert.equal(taps, 1);
});

test("a select shows the option its value names, at first and when the options change", async () => {
  let value = "b", options = ["a", "b"];
  const d = draw(() => ui("select", { value }, options.map((o) => ui("option", { value: o }, [o]))));
  assert.equal(d.el.firstChild.value, "b");
  options = ["a", "b", "c"]; value = "c";
  assert.equal((await d.again()).value, "c", "an option that arrived in the same draw");
  options = ["x", "y", "c"];
  assert.equal((await d.again()).value, "c", "still c when the others change");
  value = "none";
  assert.equal((await d.again()).value, "c", "a value no option has changes nothing");
});

test("a range takes its value after its limits, whatever order the props are in", async () => {
  let props = { type: "range", value: 150, min: 0, max: 200 };
  const d = draw(() => ui("input", props));
  assert.equal(d.el.firstChild.value, "150");
  props = { type: "range", value: 900, min: 0, max: 1000 };
  assert.equal((await d.again()).value, "900");
});

test("everything inside an svg is svg, with SVG's own capitals", async () => {
  const svg = "http://www.w3.org/2000/svg";
  let more = false;
  const d = draw(() => ui("svg", {}, [
    ui("defs", {}, [ui("linearGradient", { id: "g" }, [ui("stop", {})])]), ui("title", {}, ["t"]),
    ui("foreignObject", {}, [ui("div", {}, ["html"])]), more && ui("ellipse", { key: "e" }),
  ]));
  const root = d.el.firstChild, [defs, title, foreign] = root.childNodes;
  for (const el of [root, defs, defs.childNodes[0], defs.childNodes[0].childNodes[0], title, foreign]) assert.equal(el.namespaceURI, svg, el.tagName);
  assert.notEqual(foreign.childNodes[0].namespaceURI, svg);
  more = true;
  assert.equal((await d.again()).childNodes[3].namespaceURI, svg, "one that arrives later too");
});

test("children: lists in lists, true, a bare string and none at all", () => {
  const text = (v) => createRoot(() => v, host()).element.textContent;
  assert.equal(text(ui("p", {}, ["a", [["b", ["c", null]], false], true, 0])), "abc0");
  assert.equal(text(ui("p", {}, "hello")), "hello");
  assert.equal(ui("p", {}, "hello").children.length, 1, "one piece of text, not one a letter");
  assert.equal(text(ui("p", {}, 7)), "7");
  assert.equal(text(ui("p", null)), "");
});

test("a view may be plain text, and takes the place of what was there", async () => {
  let view = "one";
  const d = draw(() => view);
  view = "two"; await d.again();
  assert.equal(d.el.textContent, "two");
  view = ui("p", {}, ["three"]); await d.again();
  assert.equal(d.el.textContent, "three");
});

test("ref is a function fried calls, never an attribute; fields are not called buttons", () => {
  let got = null;
  const el = createRoot(() => ui("div", { ref: (n) => { got = n; } }, [ui("input", { type: "checkbox", onclick() {} }), ui("div", { onclick() {} })]), host()).element.firstChild;
  assert.equal(got, el);
  assert.equal(el.hasAttribute("ref"), false);
  assert.equal(el.childNodes[0].hasAttribute("role"), false, "a checkbox stays a checkbox to a screen reader");
  assert.equal(el.childNodes[1].getAttribute("role"), "button");
});

test("derived with nothing to depend on works its value out once", () => {
  let runs = 0;
  const d = derived([], () => ++runs);
  d.value; d.value;
  assert.equal(runs, 1);
});
