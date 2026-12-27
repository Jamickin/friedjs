import test from "node:test";
import assert from "node:assert/strict";

// css() needs a stylesheet; give it one that just records what is inserted.
const inserted = [];
globalThis.document = {
  createElement: () => ({ sheet: { cssRules: inserted, insertRule(text) { inserted.push(text); } } }),
  head: { appendChild() {} },
  documentElement: { style: { setProperty() {} } },
};
const { css, onCss } = await import("../fried.js");

// The rule that stands later in the sheet wins on an element with both classes.
const place = (cls) => inserted.findIndex((r) => r.startsWith(`.${cls}{`));

test("css(): the same block again gives the same classes and adds nothing", () => {
  const block = () => css({ one: "color:red", "one:hover": "color:pink", three: "color:blue" });
  const a = block(), n = inserted.length;
  for (let i = 0; i < 1000; i++) assert.deepEqual(block(), a);
  assert.equal(inserted.length, n);
  const mine = block();
  mine.one += " extra";
  assert.deepEqual(block(), a, "what a caller does to its map is its own");
});

test("css(): a class stands where its own block put it, not where another file first used the words", () => {
  // Another file, read first, happens to have both of these.
  const other = css({ badge: "top:44px", dot: "color:crimson" });
  const s = css({ root: "position:absolute;top:0", low: "top:44px", btn: "color:black", danger: "color:crimson" });
  assert.ok(place(s.low) > place(s.root), "`${s.root} ${s.low}` is 44px down");
  assert.ok(place(s.danger) > place(s.btn), "`${s.btn} ${s.danger}` is red");
  assert.notEqual(s.low, other.badge);
  assert.ok(place(other.badge) < place(s.root), "and the other file's stays where it was");
  // An app's class over a kit's, though a third file had the words before the kit.
  const app = css({ mine: "color:crimson" });
  assert.ok(place(app.mine) > place(s.btn));
});

test("css(): two names in one block with the same words are two classes, in order", () => {
  const s = css({ off: "opacity:.4", on: "opacity:1", busy: "opacity:.4" });
  assert.notEqual(s.off, s.busy);
  assert.ok(place(s.off) < place(s.on) && place(s.on) < place(s.busy), "`${s.on} ${s.busy}` is faint");
});

test("css(): blocks alike in text but not in names or order aren't mixed up", () => {
  const a = css({ x: "a:1", y: "b:2" }), b = css({ y: "b:2", x: "a:1" }), c = css({ x: "a:1y{b:2" });
  assert.equal(new Set([a.x, b.x, c.x]).size, 3);
  assert.ok(place(b.y) < place(b.x), "the order written is the order kept");
});

test("css(): a state or pseudo-element rule attaches to its class and adds no key", () => {
  const before = inserted.length;
  const s = css({ btn: "color:#aaa", "btn:hover": "color:#fff", "btn::after": "content:'>'", "btn:not(:last-child)": "margin-right:4px" });
  assert.deepEqual(Object.keys(s), ["btn"]);
  const mine = inserted.slice(before);
  assert.ok(mine.includes(`.${s.btn}{color:#aaa}`));
  assert.ok(mine.includes(`.${s.btn}:hover{color:#fff}`));
  assert.ok(mine.includes(`.${s.btn}::after{content:'>'}`));
  assert.ok(mine.includes(`.${s.btn}:not(:last-child){margin-right:4px}`));
});

test("css(): a class with states gets a name of its own, so the state can't leak", () => {
  const plain = css({ grey: "color:#aaa" });
  const withHover = css({ link: "color:#aaa", "link:hover": "color:#fff" });
  assert.notEqual(plain.grey, withHover.link, "same declarations, but one has a hover rule");
  const again = css({ link: "color:#aaa", "link:hover": "color:#fff" });
  assert.equal(again.link, withHover.link, "the same call twice still dedupes");
  const n = inserted.length;
  css({ link: "color:#aaa", "link:hover": "color:#fff" });
  assert.equal(inserted.length, n, "and inserts nothing new");
});

test("css(): at-rules are inserted once, verbatim, and add no key", () => {
  const n = inserted.length;
  const s = css({ "@keyframes blink": "50%{opacity:0}", caret: "animation:blink 1s infinite", "@media (max-width: 700px)": ".x{display:none}" });
  assert.deepEqual(Object.keys(s), ["caret"]);
  assert.ok(inserted.includes("@keyframes blink{50%{opacity:0}}"));
  assert.ok(inserted.includes("@media (max-width: 700px){.x{display:none}}"));
  css({ "@keyframes blink": "50%{opacity:0}" });
  assert.equal(inserted.filter((r) => r.startsWith("@keyframes blink")).length, 1);
  assert.equal(inserted.length, n + 3);
});

test("css(): a state whose class is not in the same call is ignored, not thrown", () => {
  const s = css({ "ghost:hover": "color:red" });
  assert.deepEqual(s, {});
});

test("css(): a class changed at a width gets its own name and a media rule after it", () => {
  const before = inserted.length;
  const s = css({ bar: "display:flex", "bar@(min-width: 640px)": "display:none", tabs: "display:none", "tabs@(min-width: 640px)": "display:flex" });
  assert.deepEqual(Object.keys(s), ["bar", "tabs"]);
  const mine = inserted.slice(before);
  assert.ok(mine.includes(`.${s.bar}{display:flex}`));
  assert.ok(mine.indexOf(`@media (min-width: 640px){.${s.bar}{display:none}}`) > mine.indexOf(`.${s.bar}{display:flex}`));
  assert.ok(mine.includes(`@media (min-width: 640px){.${s.tabs}{display:flex}}`));
  const plain = css({ flat: "display:flex" });
  assert.notEqual(plain.flat, s.bar, "the width rule can't leak onto a plain class with the same declarations");
  const n = inserted.length;
  assert.deepEqual(css({ bar: "display:flex", "bar@(min-width: 640px)": "display:none", tabs: "display:none", "tabs@(min-width: 640px)": "display:flex" }), s);
  assert.equal(inserted.length, n, "the same call twice inserts nothing new");
});

test("css(): an attribute selector is a state too, so the on look is drawn", () => {
  const before = inserted.length;
  const s = css({ tab: "color:#666", "tab[aria-current=page]": "color:#00f", "tab[aria-pressed=true]:hover": "color:#fff" });
  assert.deepEqual(Object.keys(s), ["tab"]);
  const mine = inserted.slice(before);
  assert.ok(mine.includes(`.${s.tab}{color:#666}`));
  assert.ok(mine.includes(`.${s.tab}[aria-current=page]{color:#00f}`));
  assert.ok(mine.includes(`.${s.tab}[aria-pressed=true]:hover{color:#fff}`));
});

test("onCss(): hears of the classes there are and the ones to come, states too, until it's stopped", () => {
  const old = css({ was: "outline:1px solid red", "was:hover": "outline:0" });
  const got = [];
  const stop = onCss((sel, decl) => got.push(`${sel}{${decl}}`));
  assert.ok(got.includes(`.${old.was}{outline:1px solid red}`));
  assert.ok(got.includes(`.${old.was}:hover{outline:0}`));
  const n = got.length;
  const s = css({ now: "outline:2px solid red", "now[open]": "outline:3px solid red", "now@(min-width: 9px)": "outline:0", "@keyframes outline": "to{outline:0}" });
  assert.deepEqual(got.slice(n), [`.${s.now}{outline:2px solid red}`, `.${s.now}[open]{outline:3px solid red}`]);
  stop();
  css({ later: "outline:4px solid red" });
  assert.equal(got.length, n + 2);
});
