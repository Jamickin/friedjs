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

test("css(): plain rules still dedupe by content", () => {
  const a = css({ one: "color:red", two: "color:red", three: "color:blue" });
  assert.equal(a.one, a.two);
  assert.notEqual(a.one, a.three);
  const b = css({ again: "color:red" });
  assert.equal(b.again, a.one);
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
  css({ bar: "display:flex", "bar@(min-width: 640px)": "display:none" });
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
