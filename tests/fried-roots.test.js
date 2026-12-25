// 0.27.0: scoped roots (createRoot, island, effect) redraw only on the
// states they read; mount() still redraws on everything; fields keep the
// cursor while you type and still take the app's own changes.
import test from "node:test";
import assert from "node:assert/strict";
import { installMiniDom, settle } from "./helpers/mini-dom.js";

const document = installMiniDom();
const { state, action, ui, createRoot, island, effect, mount } = await import("../fried.js");

const host = () => { const el = document.createElement("div"); document.body.appendChild(el); return el; };

test("createRoot: redraws only when a state it read changes", async () => {
  const a = state(1), b = state(10);
  let runsA = 0, runsB = 0;
  const rootA = createRoot(() => { runsA++; return ui("p", { key: "a" }, [String(a.value)]); }, host());
  const rootB = createRoot(() => { runsB++; return ui("p", { key: "b" }, [String(b.value)]); }, host());
  assert.equal(runsA, 1); assert.equal(runsB, 1);
  a.value = 2;
  await settle();
  assert.equal(runsA, 2, "A read a");
  assert.equal(runsB, 1, "B never read a");
  assert.equal(rootA.element.textContent, "2");
  b.value = 11;
  await settle();
  assert.equal(runsA, 2); assert.equal(runsB, 2);
  assert.equal(rootB.element.textContent, "11");
  rootA.destroy(); rootB.destroy();
});

test("createRoot: follows what it reads now, not what it read once", async () => {
  const which = state("x"), x = state(0), y = state(0);
  let runs = 0;
  const r = createRoot(() => { runs++; return ui("p", {}, [String(which.value === "x" ? x.value : y.value)]); }, host());
  which.value = "y";
  await settle();
  assert.equal(runs, 2);
  x.value = 5; // no longer read
  await settle();
  assert.equal(runs, 2, "a state it stopped reading doesn't redraw it");
  y.value = 7;
  await settle();
  assert.equal(runs, 3);
  assert.equal(r.element.textContent, "7");
  r.destroy();
});

test("createRoot: several changes in one tick draw once; destroy stops it and empties it", async () => {
  const n = state(0);
  let runs = 0;
  const r = createRoot(() => { runs++; return ui("p", {}, [String(n.value)]); }, host());
  n.value = 1; n.value = 2; n.value = 3;
  await settle();
  assert.equal(runs, 2);
  const el = r.element;
  r.destroy();
  assert.equal(el.textContent, "");
  n.value = 4;
  await settle();
  assert.equal(runs, 2);
});

test("mount: still redraws on every state change and every action", async () => {
  const unrelated = state(0);
  let runs = 0;
  mount(() => { runs++; return ui("div", { key: "m" }, ["app"]); }, host());
  assert.equal(runs, 1);
  unrelated.value = 1;
  await settle();
  assert.equal(runs, 2);
  action("noop", () => {})();
  await settle();
  assert.equal(runs, 3);
  mount(() => null, host());
});

test("island: its own root inside a parent's tree; the parent never touches its children", async () => {
  const count = state(0), title = state("Day");
  let islandRuns = 0, parentRuns = 0;
  const parent = createRoot(() => {
    parentRuns++;
    return ui("main", { key: "page" }, [
      ui("h1", { key: "t" }, [title.value]),
      island("counter", () => { islandRuns++; return ui("span", { key: "n" }, [String(count.value)]); }, { class: "box" }),
    ]);
  }, host());
  const main = parent.element.firstElementChild;
  const box = main.childNodes[1];
  assert.equal(box.textContent, "0");
  assert.equal(box.className, "box");
  count.value = 1;
  await settle();
  assert.equal(islandRuns, 2); assert.equal(parentRuns, 1, "the page didn't redraw for the counter");
  assert.equal(box.textContent, "1");
  title.value = "Night";
  await settle();
  assert.equal(parentRuns, 2); assert.equal(islandRuns, 2, "the counter didn't redraw for the title");
  assert.equal(main.childNodes[1], box, "the island's element survived the parent's redraw");
  assert.equal(box.textContent, "1", "and so did what the island drew in it");
  parent.destroy();
});

test("island: stops once its element has left the page", async () => {
  const show = state(true), count = state(0);
  let islandRuns = 0;
  const parent = createRoot(() => ui("div", {}, [show.value ? island("gone-soon", () => { islandRuns++; return ui("b", {}, [String(count.value)]); }) : ui("i", {}, ["none"])]), host());
  count.value = 1;
  await settle();
  assert.equal(islandRuns, 2);
  show.value = false;
  await settle();
  count.value = 2;
  await settle();
  count.value = 3;
  await settle();
  assert.equal(islandRuns, 2, "after its element was replaced it never ran again");
  parent.destroy();
});

test("effect: runs on change, after cleanup; stop ends it", async () => {
  const n = state(1);
  const seen = [];
  const stop = effect(() => { seen.push("run " + n.value); return () => seen.push("clean " + n.value); });
  n.value = 2;
  await settle();
  assert.deepEqual(seen, ["run 1", "clean 2", "run 2"]);
  stop();
  assert.deepEqual(seen.at(-1), "clean 2");
  n.value = 3;
  await settle();
  assert.equal(seen.length, 4);
});

// -- Fields ------------------------------------------------------------------

function field(text) {
  const draft = state(text);
  const r = createRoot(() => ui("input", { key: "f", value: draft.value, oninput: (e) => { draft.value = e.target.value; } }), host());
  return { draft, r, el: r.element.firstElementChild };
}

test("fields: typing keeps the cursor; a focused field takes the app's own change", async () => {
  const { draft, r, el } = field("");
  el.focus();
  el.value = "hello"; el.setSelectionRange(2, 2); // cursor after "he"
  el.dispatch("input");
  await settle();
  assert.equal(el.value, "hello");
  assert.equal(el.selectionStart, 2, "the redraw left the cursor alone");
  draft.value = ""; // sent: the app clears the composer, which still has focus
  await settle();
  assert.equal(el.value, "", "a focused field still clears when the app clears it");
  r.destroy(); el.blur();
});

test("fields: a suggestion put in before the cursor keeps the text after it in place", async () => {
  const { draft, r, el } = field("see [[ro tomorrow");
  el.focus();
  el.setSelectionRange(8, 8); // after "[[ro"
  draft.value = "see [[Rosa]] tomorrow";
  await settle();
  assert.equal(el.value, "see [[Rosa]] tomorrow");
  assert.equal(el.selectionStart, "see [[Rosa]]".length, "cursor lands after what was put in");
  r.destroy(); el.blur();
});

test("fields: an app that is behind the typing doesn't overwrite it", async () => {
  const lag = state("a");
  const r = createRoot(() => ui("textarea", { value: lag.value }), host());
  const el = r.element.firstElementChild;
  el.focus();
  el.value = "abcd"; // typed ahead; the app only knows "ab" so far
  lag.value = "ab";
  await settle();
  assert.equal(el.value, "abcd");
  lag.value = "abcd";
  await settle();
  assert.equal(el.value, "abcd");
  r.destroy(); el.blur();
});

test("fields: nothing is written while a phone keyboard is mid-word, and it lands after", async () => {
  const { draft, r, el } = field("hi");
  el.focus();
  el.dispatch("compositionstart");
  draft.value = "reset";
  await settle();
  assert.equal(el.value, "hi", "held back while composing");
  el.dispatch("compositionend");
  draft.value = "reset!"; // the next change goes through
  await settle();
  assert.equal(el.value, "reset!");
  r.destroy(); el.blur();
});

test("fields: a field without focus always takes the value", async () => {
  const { draft, r, el } = field("one");
  draft.value = "two";
  await settle();
  assert.equal(el.value, "two");
  r.destroy();
});

test("children: an unkeyed node arriving in front of a keyed one doesn't take its place", async () => {
  const show = state(false);
  const el = document.createElement("div");
  document.body.appendChild(el);
  createRoot(() => ui("div", {}, [
    show.value ? ui("p", {}, ["Note deleted.", ui("button", {}, ["Undo"])]) : null,
    ui("p", {}, [ui("span", {}, ["Around now:"]), ui("button", { key: "check-in" }, ["Check-in"])])
  ]), el);
  await settle();
  show.value = true;
  await settle();
  const buttons = [];
  const walk = (n) => { if (n.tagName === "BUTTON") buttons.push(n.textContent); for (const c of n.childNodes ?? []) walk(c); };
  walk(el);
  assert.deepEqual(buttons, ["Undo", "Check-in"]);
  assert.equal(el.textContent, "Note deleted.UndoAround now:Check-in");
  show.value = false;
  await settle();
  assert.equal(el.textContent, "Around now:Check-in");
});

test("a cycle stops after 100 passes instead of freezing the page", async () => {
  const n = state(0);
  let runs = 0;
  const said = [];
  const was = console.error;
  console.error = (m) => said.push(String(m));
  try {
    const stop = effect(() => { runs++; if (runs < 5000) n.value = n.value + 1; });
    await settle();
    stop();
  } finally { console.error = was; }
  assert.ok(runs <= 101, `ran ${runs} times`);
  assert.equal(said.length, 1);
  assert.match(said[0], /100 redraws/);
  // and drawing still works afterwards
  const m = state(1);
  const r = createRoot(() => ui("p", {}, [String(m.value)]), host());
  m.value = 2;
  await settle();
  assert.equal(r.element.textContent, "2");
  r.destroy();
});

test("one root that throws doesn't stop the others, and its error still surfaces", async () => {
  const n = state(0);
  const bad = createRoot(() => { if (n.value === 1) throw new Error("boom"); return ui("p", {}, ["a" + n.value]); }, host());
  const good = createRoot(() => ui("p", {}, ["b" + n.value]), host());
  const caught = [];
  const onError = (err) => caught.push(err.message);
  const others = process.listeners("uncaughtException");
  process.removeAllListeners("uncaughtException");
  process.on("uncaughtException", onError);
  try { n.value = 1; await settle(); await settle(); }
  finally { process.removeListener("uncaughtException", onError); for (const fn of others) process.on("uncaughtException", fn); }
  assert.deepEqual(caught, ["boom"]);
  assert.equal(good.element.textContent, "b1");
  n.value = 2;
  await settle();
  assert.equal(bad.element.textContent, "a2", "the broken root draws again once it can");
  bad.destroy(); good.destroy();
});

test("a focused menu or slider takes the app's value even when it starts the shown one", async () => {
  const v = state("apple-pie"), size = state("10"), text = state("hello");
  const r = createRoot(() => ui("div", {}, [
    ui("select", { key: "s", value: v.value }), ui("input", { key: "r", type: "range", value: size.value }), ui("input", { key: "t", value: text.value }),
  ]), host());
  const [menu, slider, field] = r.element.firstChild.childNodes;
  menu.focus(); v.value = "apple"; await settle();
  assert.equal(menu.value, "apple");
  slider.focus(); size.value = "1"; await settle();
  assert.equal(slider.value, "1");
  field.focus(); text.value = "hel"; await settle();
  assert.equal(field.value, "hello", "a typed field still waits for the app to catch up");
  r.destroy();
});
