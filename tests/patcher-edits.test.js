// Ordinary edits made with patcher ops alone, the way an AI session makes
// them: the smallest change, comments and layout kept, the right target, and
// a message that says what to do when there is none. Each failed, guessed or
// went astray before 0.33.0 unless it says otherwise.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as P from "../tooling/patcher.js";
import { buildFriedMap, formatFriedMap } from "../tooling/fried-map.mjs";

const read = (file) => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
/** What an edit took out of a file and put in, line by line. */
function changed(before, after) {
  const a = before.split("\n"), b = after.split("\n");
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return { out: a.slice(i, a.length - j), into: b.slice(i, b.length - j) };
}
/** Runs `fn` and returns [its value, what it warned]. */
function warned(fn) {
  const said = [], was = console.warn;
  console.warn = (m) => said.push(m);
  try { return [fn(), said.join("\n")]; } finally { console.warn = was; }
}
const quiet = (fn) => { const [v, said] = warned(fn); assert.equal(said, ""); return v; };
const ok = (out, want) => { assert.equal(out, want); assert.equal(P.validate(out).ok, true); };

const LIST = `ui("div", { key: "bar" }, [
  // the way back
  btn("undo", "Undo", undo), // also Ctrl+Z
  ui("p", { key: "hint" }, ["Hi"]),
  busy ? ui("p", { key: "wait" }, ["Wait"]) : null,
  footer()
]);`;

test("patcher: a new last item goes after the last one's comment, not between them", () => {
  ok(P.addChild('ui("i", { key: "r" }, [\n  a, // first\n  b // second\n]);', "r", "c"), 'ui("i", { key: "r" }, [\n  a, // first\n  b, // second\n  c\n]);');
  ok(P.setCssRule('const s = css({\n  a: "x", // one\n});', "s", "b", "y"), 'const s = css({\n  a: "x", // one\n  b: "y",\n});');
  ok(P.addStatementAfter("const a = 1;   // why\nconst b = 2;\n", "a", "const c = 3;"), "const a = 1;   // why\n\nconst c = 3;\nconst b = 2;\n");
});

test("patcher: taking the last item out leaves the bracket where it stood and no comma behind", () => {
  ok(P.removeChild('  ui("i", { key: "r" }, [\n    a,\n    "b",\n  ]);', "r", "b"), '  ui("i", { key: "r" }, [\n    a,\n  ]);');
  ok(P.removeChild('ui("i", { key: "r" }, [a, "b"]);', "r", "b"), 'ui("i", { key: "r" }, [a]);');
  ok(P.removeChild('ui("i", { key: "r" }, [\n  "a",\n]);', "r", "a"), 'ui("i", { key: "r" }, []);');
  ok(P.removeCssRule('const s = css({\n  a: "x", // one\n  // two\n  b: "y",\n});', "s", "b"), 'const s = css({\n  a: "x", // one\n});');
});

test("patcher: a child behind a condition, a helper call or a plain call is found by its key, its text or its source", () => {
  ok(P.removeChild(LIST, "bar", "wait"), LIST.replace(/  busy.*\n/, ""));
  ok(P.removeChild(LIST, "bar", "footer()"), LIST.replace(",\n  footer()", ""));
  ok(P.removeChild(LIST, "bar", "undo"), LIST.replace(/  \/\/ the way.*\n.*\n/, ""));
  ok(P.removeChild('ui("i", { key: "r" }, [a ? ui("b", { key: "x" }) : ui("b", { key: "y" })]);', "r", "x"), 'ui("i", { key: "r" }, [a ? null : ui("b", { key: "y" })]);');
  ok(P.replaceChild(LIST, "bar", "wait", (old) => `ui("div", { key: "wrap" }, [${old}])`), LIST.replace('ui("p", { key: "wait" }, ["Wait"])', 'ui("div", { key: "wrap" }, [ui("p", { key: "wait" }, ["Wait"])])'));
  ok(P.setChildText('ui("b", { key: "s" }, [busy ? \'Saving\' : \'Save\']);', "s", "Save", "Keep"), 'ui("b", { key: "s" }, [busy ? \'Saving\' : \'Keep\']);');
  ok(P.addChild('ui("i", { key: "r" }, [a, b].filter(Boolean));', "r", "c"), 'ui("i", { key: "r" }, [a, b, c].filter(Boolean));');
});

test("patcher: a child goes in, or moves, beside another; its comments go with it", () => {
  assert.deepEqual(changed(LIST, P.addChild(LIST, "bar", "NEW", { before: "undo" })), { out: [], into: ["  NEW,"] });
  assert.deepEqual(changed(LIST, P.addChild(LIST, "bar", "NEW", { after: "undo" })), { out: [], into: ["  NEW,"] });
  ok(P.moveChild(LIST, "bar", "undo", { after: "footer()" }), `ui("div", { key: "bar" }, [
  ui("p", { key: "hint" }, ["Hi"]),
  busy ? ui("p", { key: "wait" }, ["Wait"]) : null,
  footer(),
  // the way back
  btn("undo", "Undo", undo) // also Ctrl+Z
]);`);
  ok(P.moveChild('ui("i", { key: "r" }, [a("x"), b("y"), c("z")]);', "r", "z", { before: "x" }), 'ui("i", { key: "r" }, [c("z"), a("x"), b("y")]);');
  assert.throws(() => P.moveChild(LIST, "bar", "undo"), /say where to, \{ before:/);
  assert.throws(() => P.addChild(LIST, "bar", "NEW", { befor: "undo" }), /say where with/);
});

test("patcher: random lists keep their order, their comments and their comma style", () => {
  let seed = 7;
  const pick = (a) => a[(seed = (seed * 1103515245 + 12345) % 2147483648) % 997 % a.length];
  for (let k = 0; k < 1500; k++) {
    const ids = ["a", "b", "c", "d"].slice(0, 2 + (k % 3)), last = ids.length - 1, trailing = pick([true, false]);
    const line = (id, i) => pick(["", `  // over ${id}\n`]) + "  " + pick([`ui("i", { key: "${id}" }, [])`, `(q ? ui("i", { key: "${id}" }) : null)`, `"${id}"`]) + (i < last || trailing ? "," : "") + pick(["", "", ` // by ${id}, (x)`]);
    const src = `ui("i", { key: "r" }, [\n${ids.map(line).join("\n")}\n]);`, t = pick(ids), u = pick(ids.filter((x) => x !== t)), where = pick(["before", "after"]);
    const op = pick(["add", "remove", "move"]);
    const out = op === "add" ? P.addChild(src, "r", '"new"', { [where]: t }) : op === "remove" ? P.removeChild(src, "r", t) : P.moveChild(src, "r", t, { [where]: u });
    const want = op === "add" ? [...ids] : ids.filter((x) => x !== t);
    if (op !== "remove") want.splice(want.indexOf(op === "add" ? t : u) + (where === "after" ? 1 : 0), 0, op === "add" ? "new" : t);
    const code = out.replace(/\/\/.*/g, ""), said = (s) => (s.match(/\/\/.*/g) ?? []).filter((c) => op !== "remove" || !new RegExp(`(over|by) ${t}\\b`).test(c)).sort().join();
    const at = `${op} ${t} ${where} ${u}\n${src}\n${out}`;
    assert.equal([...code.matchAll(/key: "(\w)" |"(new|\w)",?\s*$/gm)].map((m) => m[1] ?? m[2]).filter((x) => x !== "r").join(), want.join(), at);
    assert.equal(said(out), said(src), at);
    assert.equal(/,\s*\]\);$/.test(code), trailing, at);
    for (const id of ids) assert.ok(!out.includes(`// by ${id},`) || new RegExp(`"${id}".*// by ${id},`).test(out), at);
  }
});

test("patcher: a key on several elements: the one that has the child, or the last with a warning, or the one within says", () => {
  const view = read("examples/brain/view.js");
  assert.deepEqual(changed(view, quiet(() => P.setChildText(view, "l", "Title", "Headline"))).into, ['        ui("span", { key: "l", class: "dim" }, ["Headline"]),']);
  const [out, said] = warned(() => P.setPropValue(view, "i", "rows", "8"));
  assert.match(changed(view, out).into[0], /value: f\.tags/);
  assert.match(said, /key "i" is on 4 elements \(lines .*pass within: "fProject" or "fTitle" or "fBody" or "fTags"/);
  assert.match(changed(view, quiet(() => P.setPropValue(view, "i", "rows", "8", "fBody"))).into[0], /textarea.*rows: "8"/);
  assert.throws(() => P.setPropValue(view, "bar", "class", "x", "view"), /"view" names 2 functions here \(line \d+ in "createDoor", line \d+ in "createBrainApp"\)/);
  assert.match(warned(() => P.setPropValue(view, "app", "id", "x"))[1], /pass within: "createDoor" or "createBrainApp"/);
  assert.throws(() => P.removeChild(view, "app", "count", "createBrainApp"), /it is a child of "bar"/);
});

test("replaceFunction: arrows, actions, properties, functions inside functions, tools and routes", () => {
  const src = `const say = (t) => { note.value = t; };
export const save = action("save", () => {});
export function draw() { return 1; }
function app() {
  const a = { more: action("showMore", () => { n.value += 40; }), wipe() {} };
  function row(it) {
    return ui("li", { key: it.id }, []);
  }
}
const tools = { ping: { description: "p", input: {}, run: () => 1 } };
const routes = { "GET /api/log": fresh(({ send }) => send(1)), "GET /": { auth: false, handler: () => 2 } };`;
  const swap = (name, fn, from, to) => ok(quiet(() => P.replaceFunction(src, name, fn)), src.replace(from, to));
  swap("say", "(t) => 0", "(t) => { note.value = t; }", "(t) => 0");
  swap("say", "const say = (t) => 0;", "(t) => { note.value = t; }", "(t) => 0");
  swap("save", "() => say(1)", '"save", () => {}', '"save", () => say(1)');
  swap("draw", "export function draw() { return 2; }", "return 1", "return 2");
  swap("showMore", "() => { n.value++; }", "n.value += 40", "n.value++");
  swap("wipe", "() => 0", "wipe() {}", "wipe: () => 0");
  swap("row", "function row(it) {\n  return null;\n}", 'return ui("li", { key: it.id }, [])', "return null");
  swap("ping", "() => 2", "run: () => 1", "run: () => 2");
  swap("GET /api/log", "({ send }) => send(2)", "send(1)", "send(2)");
  swap("GET /", "() => 3", "() => 2", "() => 3");
  ok(P.setTemplatePropValue(src, "row", "class", "x"), src.replace("key: it.id }", 'key: it.id, class: "x" }'));
  assert.throws(() => P.replaceFunction(src, "draw", "() => 1"), /starts with "function draw\("/);
  assert.throws(() => P.replaceFunction(src, "tools", "() => 1"), /isn't a function -- use setConst/);
});

test("patcher: raw source that was meant as text is refused, or warned about when it happens to parse", () => {
  const src = 'const a = ui("p", { key: "p", class: "x" }, []);';
  assert.throws(() => P.setProp(src, "p", "class", "big red"), /isn't JavaScript on its own .*use setPropValue/);
  assert.throws(() => P.addChild(src, "p", 'ui("b", {'), /addChild: the new child isn't JavaScript/);
  assert.match(warned(() => P.setProp(src, "p", "class", "app-card"))[1], /put in "app", "card", which this file neither imports nor declares.*use setPropValue/);
  assert.match(warned(() => P.addChild(src, "p", "badge(1)"))[1], /"badge".*addImport/);
  quiet(() => P.setProp(src, "p", "onclick", "(e) => { a.x = e.target; location.reload(); requestAnimationFrame(() => 0); }"));
});

test("validate and patch: names nothing declares", () => {
  const src = 'import { ui } from "./fried.js";\nconst a = ui("p", { key: "p" }, []);\n';
  assert.deepEqual(P.validate(src), { ok: true });
  assert.deepEqual(P.validate(src + "go(b, typeof c, window);"), { ok: true, undeclared: ["go", "b"] });
  const use = { op: "addChild", args: ["p", "LABEL"] };
  quiet(() => P.patch(src, [use, { op: "addStatementAfter", args: ["ui", 'const LABEL = "x";'] }]));
  assert.match(warned(() => P.patch(src, [use]))[1], /after these steps the file uses "LABEL"/);
  assert.throws(() => P.patch(src, [{ op: "setProp", key: "p" }]), /a step is \{ op: "setProp", args: \[key, prop, value\] \}/);
  assert.throws(() => P.patch(src, use), /ops is an array/);
  assert.throws(() => P.setCssRule(src, "s", "b"), /setCssRule\(source, varName, rule, decl\) is missing decl/);
  assert.throws(() => P.setProp("examples/a/app.js", "p", "id", "1"), /not its path/);
  assert.throws(() => P.setProp("const a = ;", "p", "id", "1"), /doesn't parse as it is, before any patch/);
  // Everything in this repo names only what it has.
  for (const file of ["app.js", "examples/brain/view.js", "examples/forge-editor/app.js", "examples/epub-reader/reader.js", "addons/fried-fire.js", "tooling/patcher.js"]) assert.deepEqual(P.validate(read(file)), { ok: true }, file);
});

test("renameSymbol: the file's own name, not another of the same name in a function; no two become one", () => {
  ok(P.renameSymbol("const n = 1;\nconst f = (n) => n + 1;\nuse(n, { n });", "n", "count"), "const count = 1;\nconst f = (n) => n + 1;\nuse(count, { n: count });");
  ok(P.renameSymbol("function f({ size = 1 }) { return size; }", "size", "wide"), "function f({ size: wide = 1 }) { return wide; }");
  ok(P.renameSymbol("const a = 1;\nfunction f(x) { return x; }\nfunction g(x) { return x; }", "x", "y", "g"), "const a = 1;\nfunction f(x) { return x; }\nfunction g(y) { return y; }");
  assert.throws(() => P.renameSymbol("const a = 1, b = 2;", "a", "b"), /"b" already means something else/);
  assert.throws(() => P.renameSymbol("const a = 1;\nfunction f(b) { return a + b; }", "a", "b"), /already means something else there \(line 2\)/);
  assert.throws(() => P.renameSymbol("const go = 1;\nfetch(go);", "go", "fetch"), /already means something else/);
  ok(P.renameSymbol("const a = 1;\nfunction f(b) { return b; }", "a", "b"), "const b = 1;\nfunction f(b) { return b; }");
  assert.throws(() => P.renameSymbol("const a = 1;", "a", "a-b"), /no name a variable can have/);
  // There and back again, over a real file.
  const src = read("examples/epub-reader/reader.js");
  for (const name of ["app", "draw", "T", "place", "turn"]) assert.equal(P.renameSymbol(P.renameSymbol(src, name, "zz"), "zz", name), src, name);
});

test("statements: after a function, an import or an export; a new value in place; what is still used", () => {
  ok(P.addStatementAfter('import { a } from "./a.js";\nimport b from "./b.js";\n\nf(a, b);\n', "a", "const c = 1;"), 'import { a } from "./a.js";\nimport b from "./b.js";\n\nconst c = 1;\n\nf(a, b);\n');
  ok(P.addStatementAfter("export function f() {}\n", "f", "const c = 1;"), "export function f() {}\n\nconst c = 1;\n");
  ok(P.setConst("export const LIMIT = 5; // rows\n", "LIMIT", "20"), "export const LIMIT = 20; // rows\n");
  assert.throws(() => P.setConst("function f() {}", "f", "1"), /use replaceFunction/);
  ok(P.removeStatement("const a = 1;\n\n// why b\nexport const b = 2; // two\n\n// why c\nconst c = 3;\n", "b"), "const a = 1;\n\n// why c\nconst c = 3;\n");
  ok(P.removeStatement("f();\n\n// sizes\nconst a = 1;\nconst b = 2;\n", "a"), "f();\n\n// sizes\nconst b = 2;\n");
  assert.match(warned(() => P.removeStatement("const a = 1;\nf(a);\n", "a"))[1], /removed "a", which is still used on line 2/);
});

test("addImport: into the import that is there, or a new one after the last", () => {
  const src = 'import { ui } from "./fried.js";\nimport x from "./x.js";\n\nx(ui);\n';
  ok(P.addImport(src, ["css", "uid as id"], "./fried.js"), src.replace("{ ui }", "{ ui, css, uid as id }"));
  assert.equal(P.addImport(src, "ui", "./fried.js"), src);
  ok(P.addImport(src, "toast", "./toast.js"), src.replace('"./x.js";', '"./x.js";\nimport { toast } from "./toast.js";'));
  ok(P.addImport("// app\nf();\n", "a", "./a.js"), '// app\nimport { a } from "./a.js";\n\nf();\n');
  assert.throws(() => P.addImport(src, "x", "./other.js"), /"x" is already imported from "\.\/x\.js" on line 2/);
});

test("routes and tools: added, removed, and pointed to by name", () => {
  const src = 'const app = serve({ routes: {\n  "GET /a": a, // first\n  "GET /b": b,\n} });';
  ok(P.addRoute(src, "POST /c", "() => 1"), src.replace("b,\n", 'b,\n  "POST /c": () => 1,\n'));
  ok(P.removeRoute(src, "GET /a"), src.replace(/  "GET \/a".*\n/, ""));
  assert.throws(() => P.addRoute(src, "GET /a", "() => 1"), /already there -- replaceFunction/);
  assert.throws(() => P.addRoute(src, "/c now", "() => 1"), /a method in capitals and a path/);
  assert.throws(() => P.removeRoute(src, "GET /bb"), /nearest: "GET \/b"/);
  assert.throws(() => P.addRoute("f();", "GET /a", "() => 1"), /no routes object found/);
  const tools = 'const t = { a: { description: "A", run: go }, b: { description: "B", run: go } };';
  ok(P.removeTool(tools, "a"), 'const t = { b: { description: "B", run: go } };');
});

test("patcher: a piece of several lines lines up with where it goes; Windows line endings stay", () => {
  const src = 'function v() {\n  return ui("i", { key: "r" }, [\n    a,\n  ]);\n}';
  ok(P.addChild(src, "r", 'ui("b", {}, [\n  `x\n  y`,\n])'), src.replace("a,", 'a,\n    ui("b", {}, [\n      `x\n  y`,\n    ]),'));
  const out = P.addChild(src.replaceAll("\n", "\r\n"), "r", "b");
  assert.equal(out, src.replace("a,", "a,\n    b,").replaceAll("\n", "\r\n"));
});

test("props: a missing or handed-over props argument, and a spread that would win", () => {
  ok(P.setTemplateProp('function r(p) { return ui("li", p, []); }', "r", "id", "1"), 'function r(p) { return ui("li", { ...p, id: 1 }, []); }');
  ok(P.setTemplateProp('function r() { return ui("hr"); }', "r", "id", "1"), 'function r() { return ui("hr", { id: 1 }); }');
  ok(P.addTemplateChild('function r() { return ui("ul"); }', "r", "x"), 'function r() { return ui("ul", {}, [x]); }');
  assert.match(warned(() => P.setPropValue('const a = 1; ui("b", { key: "b", class: "x", ...a });', "b", "class", "y"))[1], /\.\.\.a comes after it and wins/);
  const two = 'function r(o) { if (o) return ui("li", { class: "a" }); return ui("li", { class: "b" }); }';
  assert.match(warned(() => P.setTemplatePropValue(two, "r", "id", "x"))[1], /also returns another element, on line 1/);
});

test("fried-map: what is inside an app built by one function, what it imports, where a key repeats", () => {
  const text = formatFriedMap(buildFriedMap(read("examples/brain/view.js")));
  assert.match(text, /^I: \.\.\/\.\.\/fried\.js\(state action ui\)/m);
  assert.match(text, /^in createBrainApp: S: s\.tab .*\| A: brainSetTab .*\| F: send .*entryRow .*dataBar view$/m);
  assert.match(text, /err\(2x, lines \d+ \d+\)/);
  assert.ok(text.length < 2000, "short enough to be read instead of the file");
});

test("moveChild: a comment beside a child on its line goes with it", () => {
  const src = 'const v = () => ui("div", { key: "bar" }, [ui("a", { key: "x" }), /* the way out */ ui("a", { key: "y" }), ui("a", { key: "z" })]);\n';
  const out = P.moveChild(src, "bar", "y", { before: "x" });
  assert.match(out, /\/\* the way out \*\/ ui\("a", \{ key: "y" \}\), ui\("a", \{ key: "x" \}\), ui\("a", \{ key: "z" \}\)\]/);
  const k = (n) => `ui("i", { key: "${n}" })`;
  for (const list of [`[/* A */ ${k("a")}, /* B */ ${k("b")}, /* C */ ${k("c")}]`, `[${k("a")} /* A */, ${k("b")} /* B */, ${k("c")} /* C */]`, `[\n  ${k("a")}, // A\n  ${k("b")}, /* B */\n  /* C */ ${k("c")},\n]`])
    for (const m of "abc") for (const to of "abc") for (const where of ["before", "after"]) if (m !== to) {
      const got = P.moveChild(`const v = () => ui("div", { key: "p" }, ${list});\n`, "p", m, { [where]: to });
      for (const c of "ABC") assert.match(got, new RegExp(`(/\\*|//) ${c}`), `${m} ${where} ${to}: ${got}`);
      assert.deepEqual(P.validate(got), { ok: true });
    }
});
