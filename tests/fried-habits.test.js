// What an app gets wrong by habit (React's, Svelte's, Vue's) is said, once,
// with what to write instead; and what an error or an island leaves behind.
import test from "node:test";
import assert from "node:assert/strict";
import { installMiniDom, settle } from "./helpers/mini-dom.js";

const document = installMiniDom();
const { state, store, derived, action, ui, css, cssVar, createRoot, island, effect, mount, onRender } = await import("../fried.js");

const host = () => { const el = document.createElement("div"); document.body.appendChild(el); return el; };
// Runs fn and gives back everything said to the console meanwhile.
async function heard(fn) {
  const said = [], was = { warn: console.warn, error: console.error };
  console.warn = (...a) => said.push(a.join(" ")); console.error = (...a) => said.push(a.join(" "));
  try { await fn(); await settle(); } finally { Object.assign(console, was); }
  return said;
}
// ... and every error that reached the window.
async function thrown(fn) {
  const caught = [], others = process.listeners("uncaughtException");
  process.removeAllListeners("uncaughtException");
  const on = (err) => caught.push(err.message);
  process.on("uncaughtException", on);
  let said;
  try { said = await heard(fn); await settle(); } finally { process.removeListener("uncaughtException", on); for (const o of others) process.on("uncaughtException", o); }
  return { caught, said };
}
const drawn = (v) => createRoot(() => v, host()).element.firstChild;

test("props written by habit: each said once, with the prop to write", async () => {
  const cases = [
    [{ className: "x" }, /"className" on <p key="k"> does nothing: write class\./], [{ htmlFor: "x" }, /write for\./],
    [{ "on:click": () => {} }, /write onclick/], [{ "@tap": () => {} }, /write ontap/], [{ "bind:value": "x" }, /no directives/],
    [{ onclick: "go()" }, /onclick .* not a function/], [{ innerHTML: "<b>" }, /own: true/], [{ children: ["x"] }, /third argument/],
    [{ style: { color: "red" } }, /style .* CSS text/], [{ class: ["a", "b"] }, /class .* one string/], [{ title: state(1) }, /a state: write \.value/],
    [{ ondoubleclick: () => {} }, /ondblclick/],
  ];
  for (const [props, words] of cases) {
    const first = await heard(() => drawn(ui("p", { key: "k", ...props })));
    assert.equal(first.length, 1, Object.keys(props) + ": " + first.join(" | "));
    assert.match(first[0], words);
    assert.deepEqual(await heard(() => drawn(ui("p", { key: "k", ...props }))), [], Object.keys(props) + " is said once");
  }
  assert.match((await heard(() => drawn(ui("svg", {}, [ui("path", { strokeWidth: 2, viewBox: "0 0 1 1" })]))))[0], /stroke-width/);
  assert.match((await heard(() => { drawn(ui("select", { onChange() {} })); drawn(ui("input", { onChange() {} })); })).join(), /^fried: onChange on <input> .* oninput/);
  assert.deepEqual(await heard(() => drawn(ui("a", { href: new URL("https://example.test/"), onClick() {}, onclick: null, tabIndex: 1, "data-x": 1, "xlink:href": "#a" }))), []);
});

test("arguments in the wrong place", async () => {
  assert.match((await heard(() => drawn(ui("p", [ui("b")]))))[0], /children where its props go/);
  assert.match((await heard(() => drawn(ui("p", {}, "a", "b"))))[0], /more than one child/);
  assert.throws(() => ui("p", "hello"), /ui\("p", \{\}, \["hello"\]\)/);
  assert.throws(() => ui(function Card() {}), /Call it: Card/);
  assert.throws(() => ui(undefined), /tag name, not undefined/);
  assert.throws(() => ui("", {}, ["a"]), /no fragments/);
  assert.throws(() => mount(ui("p"), host()), /mount\(\) takes the function/);
  assert.throws(() => mount(() => ui("p"), "#app"), /querySelector\("#app"\)/);
  assert.throws(() => island("a", ui("p")), /island\(\) takes the function/);
  assert.match((await heard(() => mount(() => ui("p"), null)))[0], /no element/);
  assert.match((await heard(() => { try { derived(() => 1).value; } catch { /* as before */ } }))[0], /states it reads first/);
  assert.match((await heard(() => action(() => 1)))[0], /action\("save"/);
});

test("a child that can't be drawn says what it is and where it stands", () => {
  const at = (c) => () => ui("ul", { key: "list" }, [["x", [c]]]);
  assert.throws(at(state(1)), /child of <ul key="list"> is a state: write \.value/);
  assert.throws(at(() => 1), /a function/);
  assert.throws(at({ id: 1, name: "a" }), /an object with id, name/);
  assert.throws(at(Promise.resolve()), /a Promise/);
  assert.throws(at(document.createElement("canvas")), /a real element/);
  assert.equal(drawn(ui("p", {}, [5n])).textContent, "5");
});

test("a view that gives a list, a Promise or nothing", async () => {
  assert.throws(() => createRoot(() => [ui("p")], host()), /a list: put it in one element/);
  assert.throws(() => createRoot(async () => ui("p"), host()), /a Promise/);
  assert.match((await heard(() => createRoot(function page() { ui("p"); }, host())))[0], /page .* returned nothing/);
  assert.deepEqual(await heard(() => createRoot(() => null, host())), []);
});

test("state(), effect() and createRoot() inside a view are said; a state made now and then isn't", async () => {
  const n = state(0);
  const often = async (fn, times = 7) => heard(async () => { const r = createRoot(() => { fn(n.value); return ui("p", {}, [n.value]); }, host()); for (let i = 0; i < times; i++) { n.value++; await settle(); } r.destroy(); });
  assert.deepEqual(await often((i) => { if (i % 3 === 0) state(0); }, 9), []);
  const said = await often(() => state(0));
  assert.equal(said.length, 1);
  assert.match(said[0], /state\(\) is called inside a view/);
  assert.deepEqual(await often(() => state(0), 3), [], "one kept for each of a few new rows");
  assert.match((await often(() => effect(() => {})))[0], /effect\(\) is called inside a view/);
});

test("a list pushed to and set again is said", async () => {
  const list = state([1]);
  createRoot(() => ui("p", {}, [list.value.length]), host());
  assert.match((await heard(() => { list.value.push(2); list.value = list.value; }))[0], /changed in place/);
  const same = state([1]);
  assert.deepEqual(await heard(() => { same.value = same.value; }), []);
});

test("css: a rule the browser refuses is left out, states never leak, mistakes are said", async () => {
  css({ a: "color:red" });
  const sheet = document.head.childNodes.find((n) => n.sheet).sheet, insert = sheet.insertRule;
  sheet.insertRule = function (text, i) { if (text.includes("-moz-")) throw new Error("no such thing"); return insert.call(this, text, i); };
  let s;
  assert.match((await heard(() => { s = css({ a: "color:red", "a::-moz-range-thumb": "color:blue", b: "x:y" }); }))[0], /doesn't take the rule/);
  assert.ok(s.a && s.b);
  const one = css({ btn: "color:red", "btn:hover": "color:blue" }), two = css({ btn: "color:red", "btn:hover": "color:green" });
  assert.notEqual(one.btn, two.btn, "two files' btn, alike until hovered");
  assert.equal(css({ btn: "color:red", "btn:hover": "color:blue" }).btn, one.btn, "the same rules, the same class");
  const c = css({ tab: "", "tab:hover, tab:focus": "color:red" });
  assert.equal(sheet.cssRules.at(-1), `.${c.tab}:hover, .${c.tab}:focus{color:red}`);
  assert.match((await heard(() => css({ "lone:hover": "color:red" })))[0], /needs a plain "lone"/);
  assert.match((await heard(() => css({ row: "", "row > li": "color:red" })))[0], /not a selector/);
  assert.match((await heard(() => css({ obj: { color: "red" } })))[0], /CSS text/);
  assert.match((await heard(() => cssVar("accent", "red")))[0], /two dashes/);
  assert.match((await heard(() => { for (let i = 0; i < 1000; i++) css({ bar: `width:${i}px` }); })).join(), /1,000 different blocks/);
});

test("a store's values are there for JSON and a spread; NaN is no change", async () => {
  const s = store({ a: 1, b: [2] });
  assert.equal(JSON.stringify(s), '{"a":1,"b":[2]}');
  assert.deepEqual({ ...s }, { a: 1, b: [2] });
  const n = state(NaN);
  let runs = 0;
  createRoot(() => { runs++; return ui("p", {}, [String(n.value)]); }, host());
  n.value = NaN; await settle();
  assert.equal(runs, 1);
});

test("text is compared as text", async () => {
  const s = state("");
  const el = createRoot(() => ui("p", {}, [s.value]), host()).element;
  for (const [v, text] of [[0, "0"], ["1.0", "1.0"], [1, "1"], ["", ""]]) { s.value = v; await settle(); assert.equal(el.textContent, text); }
});

test("class false or undefined is no class; muted is a property", () => {
  assert.equal(drawn(ui("p", { class: false })).className, "");
  assert.equal(drawn(ui("p", { class: undefined })).className, "");
  assert.equal(drawn(ui("video", { muted: true })).muted, true);
});

test("a ref runs once the drawing is in the page, with its attributes and children", async () => {
  let seen;
  const n = state(0), order = [];
  const r = createRoot(() => ui("div", { title: "t", ref: (el) => { if (el && !seen) seen = [el.isConnected, el.getAttribute("title"), el.childNodes.length]; if (el) order.push("outer"); } }, [ui("input", { ref: (el) => { if (el) { order.push("inner"); el.focus(); } } }), n.value]), host());
  assert.deepEqual(seen, [true, "t", 2]);
  assert.deepEqual(order, ["outer", "inner"]);
  assert.equal(document.activeElement, r.element.firstChild.firstChild);
  r.destroy();
  // A ref that forgets the null doesn't leave the page half drawn.
  const m = state(0);
  const h = host();
  createRoot(() => ui("p", {}, [ui("i", { ref: (el) => el.nodeType }), "m" + m.value]), h);
  const { caught } = await thrown(() => { m.value = 1; });
  assert.equal(h.textContent, "m1");
  assert.equal(caught.length, 1);
  assert.match((await heard(() => drawn(ui("p", { ref: { current: null } }))))[0], /ref takes a function/);
});

test("an island that is gone never runs again, and is let go of", async () => {
  const show = state(true), n = state(0);
  let runs = 0;
  createRoot(() => ui("div", {}, [show.value && ui("section", {}, [island("brief", () => { runs++; return ui("b", {}, [n.value]); })])]), host());
  assert.equal(runs, 1);
  show.value = false; await settle();
  n.value = 1; await settle();
  assert.equal(runs, 1, "removed before it ever redrew");
  show.value = true; await settle();
  n.value = 2; await settle();
  assert.equal(runs, 3, "and it can come back");
});

test("an island that throws leaves its own place empty, not the page; and comes back", async () => {
  const bad = state(true), h = host();
  const { caught, said } = await thrown(() => createRoot(() => ui("main", {}, [island("chart", () => { if (bad.value) throw new Error("no data"); return ui("b", {}, ["chart"]); }), ui("p", {}, ["rest"])]), h));
  assert.equal(h.textContent, "rest");
  assert.deepEqual(caught, ["no data"]);
  assert.match(said.join(), /island "chart" threw/);
  bad.value = false; await settle();
  assert.equal(h.textContent, "chartrest");
});

test("two islands with one key are said; one that takes a plain element's place starts clean", async () => {
  const said = await heard(() => createRoot(() => ui("div", {}, ["one", "two"].map((t) => ui("p", {}, [island("twin", () => ui("b", {}, [t]))]))), host()));
  assert.match(said.join(), /two islands on the page are named "twin"/);
  const on = state(false), h = host();
  createRoot(() => ui("div", {}, [on.value ? island("k", () => ui("b", {}, ["isle"])) : ui("div", { key: "k" }, [ui("p", {}, ["a"]), ui("p", {}, ["b"])])]), h);
  on.value = true; await settle();
  assert.equal(h.textContent, "isle");
});

test("every root that throws is heard, and named", async () => {
  const n = state(0);
  for (const name of ["A", "B"]) createRoot({ [name]() { if (n.value) throw new Error("from " + name); return ui("p"); } }[name], host());
  const { caught, said } = await thrown(() => { n.value = 1; });
  assert.deepEqual(caught.sort(), ["from A", "from B"]);
  assert.match(said.join(), /the view A drawn in <div> threw/);
});

test("the newest root on an element draws there, and the old one's destroy leaves it alone", async () => {
  const a = state(0), h = host();
  const old = createRoot(() => ui("p", {}, ["old" + a.value]), h);
  createRoot(() => ui("p", {}, ["new"]), h);
  a.value = 1; await settle();
  assert.equal(h.textContent, "new");
  old.destroy();
  assert.equal(h.textContent, "new");
});

test("a root or an effect that stops itself while it runs stays stopped", async () => {
  const n = state(0), h = host();
  let runs = 0, cleans = 0;
  const stop = effect(() => { runs++; if (n.value === 1) stop(); n.value; return () => cleans++; });
  const r = createRoot(() => { if (n.value === 1) r.destroy(); return ui("p", {}, ["x"]); }, h);
  n.value = 1; await settle();
  n.value = 2; await settle();
  assert.deepEqual([runs, cleans, h.textContent], [2, 2, ""]);
});

test("an effect runs after the screen is drawn, even one made before the view", async () => {
  const n = state(0), h = host(), seen = [];
  const stop = effect(() => { n.value; seen.push(h.textContent); });
  createRoot(() => ui("p", {}, ["v" + n.value]), h);
  n.value = 1; await settle();
  assert.deepEqual(seen, ["", "v1"]);
  stop();
});

test("what something else put into a drawn element is said when it goes, and stays with own", async () => {
  const n = state(0);
  const view = (own) => createRoot(() => ui("div", { key: "chart", "data-n": n.value, own, ref: (el) => { if (el && !el.firstChild) el.appendChild(document.createElement("canvas")); } }, []), host()).element.firstChild;
  const kept = view(true);
  assert.deepEqual(await heard(() => { n.value++; }), []);
  assert.equal(kept.childNodes.length, 1);
  view(undefined);
  assert.match((await heard(() => { n.value++; }))[0], /took out a <canvas> .*<div key="chart">.*own: true/);
});

test("an onRender hook that throws is said once", async () => {
  const off = onRender(() => { throw new Error("oops"); });
  const n = state(0);
  const said = await heard(async () => { mount(() => ui("p", {}, [n.value]), host()); n.value = 1; await settle(); });
  off(); mount(() => null, host());
  assert.equal(said.filter((s) => /onRender hook threw/.test(s)).length, 1);
});

test("a row that moves keeps the focus and the cursor of the field in it", async () => {
  const order = state(["a", "b", "c", "d"]);
  const ul = createRoot(() => ui("ul", {}, order.value.map((k) => ui("li", { key: k }, [ui("input", {})]))), host()).element.firstChild;
  const field = ul.childNodes[0].firstChild;
  field.value = "hello"; field.focus(); field.setSelectionRange(2, 2);
  order.value = ["d", "c", "b", "a"]; await settle();
  assert.equal(document.activeElement, field);
  assert.equal(field.selectionStart, 2);
  field.blur();
});

test("a field cleared while the keyboard is mid-word empties when the word is done", async () => {
  const draft = state("");
  const el = createRoot(() => ui("input", { value: draft.value, oninput: (e) => { draft.value = e.target.value; } }), host()).element.firstChild;
  const type = async (t) => { el.value = t; el.dispatch("input"); await settle(); };
  el.focus(); el.dispatch("compositionstart"); await type("hello");
  draft.value = ""; await settle();
  assert.equal(el.value, "hello", "held back");
  el.dispatch("compositionend");
  assert.equal(el.value, "");
  // The word went on after the clear: what was typed stays.
  el.dispatch("compositionstart"); await type("yes"); draft.value = ""; await settle(); await type("yes!"); el.dispatch("compositionend");
  assert.deepEqual([el.value, draft.value], ["yes!", "yes!"]);
  el.blur();
});

test("a field that writes in capitals keeps the cursor in the middle", async () => {
  const s = state("AB");
  const el = createRoot(() => ui("input", { value: s.value, oninput: (e) => { s.value = e.target.value.toUpperCase(); } }), host()).element.firstChild;
  el.focus(); el.value = "AxB"; el.setSelectionRange(2, 2); el.dispatch("input"); await settle();
  assert.deepEqual([el.value, el.selectionStart], ["AXB", 2]);
  el.blur();
});

test("a select that takes several shows them all", () => {
  const el = drawn(ui("select", { multiple: true, value: ["a", 3] }, ["a", "b", "3"].map((v) => ui("option", { value: v }, [v]))));
  assert.deepEqual(el.childNodes.map((o) => !!o.selected), [true, false, true]);
});

test("Enter and Space press a clickable div someone has tabbed to, and only then", () => {
  let taps = 0;
  const el = drawn(ui("div", { onclick: () => { taps++; } }, ["x"])), own = drawn(ui("div", { onclick: () => { taps++; }, onkeydown() {} }));
  const key = (target, key, extra) => { const e = { key, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra }; for (const fn of document._listeners.keydown) fn(e); return e; };
  key(el, " "); assert.equal(taps, 0, "a page that takes its own keys keeps them");
  key(el, "Tab");
  assert.equal(key(el, " ").defaultPrevented, true); key(el, "Enter"); assert.equal(taps, 2);
  key(own, "Enter"); key(el, "Enter", { repeat: true }); key(el, "a"); assert.equal(taps, 2);
  for (const fn of document._listeners.pointerdown) fn({});
  key(el, "Enter"); assert.equal(taps, 2);
});

test("what works isn't called a mistake: a file field's onChange, a lost capture; Enter isn't taken from a parent", async () => {
  assert.deepEqual(await heard(() => createRoot(() => ui("div", { onLostPointerCapture: () => {} }, [ui("input", { type: "file", onChange: () => {} })]), host()).destroy()), []);
  const el = host(), done = [];
  const r = createRoot(() => ui("div", { onkeydown: () => done.push("key") }, [ui("div", { onclick: () => done.push("click") }, ["row"])]), el);
  const row = el.childNodes[0].childNodes[0];
  const press = (key) => { for (const [node, own] of [[el.childNodes[0], true], [document, false]]) { const e = { key, target: row, preventDefault() {} }; if (own) node._friedHandlers.keydown(e); else if (document.dispatch) document.dispatch("keydown", e); } };
  press("Tab"); done.length = 0; press("Enter");
  assert.deepEqual(done, ["key"]);
  r.destroy();
});
