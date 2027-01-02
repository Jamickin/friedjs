// docs-truth: the docs an AI session follows must not say things that aren't
// so. Checks, for each doc below:
//   1. every repo-looking path in `backticks` exists (a bare file name must
//      exist somewhere in the repo; a path with a slash must exist exactly);
//   2. every `npm run <script>` / `npm <script>` names a real package.json
//      script;
//   3. framework-api.md has a section and a line in its contents for every
//      module in addons/ and addons/server/, and none for one that isn't there;
//   4. every export of every module is named in that module's own section,
//      and every name a section's bullets or import lines give is exported;
//   5. every name in CLAUDE.md's lists is exported by the module it's from;
//   6. the code runs: CLAUDE.md's first app, the examples in
//      framework-api.md and README.md, and the three programs in starters.md.
// Failure messages name the doc, the line and the offending text. When a
// doc is wrong, fix the doc, not this test.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "acorn";
import { installMiniDom, installMiniWindow, findAll, settle } from "./helpers/mini-dom.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = ["CLAUDE.md", "README.md", "docs/framework-api.md", "docs/known-limitations.md", "docs/starters.md"];

// Deliberate non-repo paths. Every entry says why it is allowed.
const IGNORED_PATHS = new Map([
  ["path/to/app.js", "placeholder for the reader's own app file"],
  ["/path/to/mcp.mjs", "a file of the reader's own, in starters.md"],
  ["fried.json", "in the folder of an app that copies fried, not here"],
  ["fried.lock.json", "written into the folder of an app that copies fried"],
  ["fried.custom.json", "written into the folder of an app that has changed copies of fried's files"],
  ["benchmark/results/results.md", "historical: the pre-merge token-efficiency benchmark, not in this repo (known-limitations.md says so)"],
  ["verify.mjs", "historical: a pre-merge stress script, not in this repo (known-limitations.md says so)"],
  ["tests/browser-verify.mjs", "historical: a pre-merge Playwright check, not in this repo (known-limitations.md says so)"],
  ["tests/patcher.test.js", "historical: a pre-merge test file, not in this repo (known-limitations.md says so)"],
]);

// npm commands that are npm built-ins, not package.json scripts.
const NPM_BUILTINS = new Set(["install", "i", "ci", "init", "ls", "link", "publish", "run"]);

// Bullets in framework-api.md that document a method of a returned object,
// not a module export.
const METHOD_BULLETS = new Set(["collections", "attach", "slice"]);

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const lineOf = (text, offset) => text.slice(0, offset).split("\n").length;
const where = (doc, text, offset) => {
  const n = lineOf(text, offset);
  return `${doc}:${n}: ${text.split("\n")[n - 1].trim()}`;
};

// Blank out fenced code blocks (keeping newlines, so line numbers hold):
// they hold example code, not claims about the repo layout.
function proseOnly(text) {
  return text.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\n]/g, " "));
}

function exportsOf(rel) {
  const ast = parse(read(rel), { ecmaVersion: "latest", sourceType: "module" });
  const names = new Set();
  for (const node of ast.body) {
    if (node.type === "ExportNamedDeclaration") {
      if (node.declaration?.id) names.add(node.declaration.id.name);
      for (const d of node.declaration?.declarations ?? []) names.add(d.id.name);
      for (const s of node.specifiers) names.add(s.exported.name);
    } else if (node.type === "ExportDefaultDeclaration") {
      names.add("default");
    } else if (node.type === "ExportAllDeclaration" && !node.exported) {
      // (A door, such as fried.band.js: what its parts export.)
      for (const n of exportsOf(path.posix.join(path.posix.dirname(rel), node.source.value))) if (n !== "default") names.add(n);
    }
  }
  return names;
}

// Every file in the repo by base name (for bare names like `fried-db.js`).
function repoFiles() {
  const byBase = new Map();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if ([".git", "node_modules", "dist"].includes(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else byBase.set(e.name, [...(byBase.get(e.name) ?? []), full]);
    }
  };
  walk(ROOT);
  return byBase;
}

const PATH_TOKEN = /^\.{0,2}\/?[\w.-]+(\/[\w.-]+)*(\.(js|mjs|cjs|md|json|sh|html|css)|\/)$/;

test("docs-truth: every backticked repo path in the docs exists", () => {
  const byBase = repoFiles();
  const wrong = [];
  for (const doc of DOCS) {
    const text = read(doc);
    for (const m of proseOnly(text).matchAll(/`([^`]+)`/g)) {
      for (let token of m[1].split(/\s+/)) {
        if (!PATH_TOKEN.test(token) || token.includes("://")) continue;
        token = token.replace(/^\.\//, "");
        if (IGNORED_PATHS.has(token)) continue;
        const ok = token.includes("/")
          ? fs.existsSync(path.join(ROOT, token))
          : byBase.has(token);
        if (!ok) wrong.push(`${where(doc, text, m.index)}\n    -> \`${token}\` does not exist in the repo`);
      }
    }
  }
  assert.deepEqual(wrong, [], "dead paths in the docs:\n" + wrong.join("\n"));
});

test("docs-truth: every npm script the docs mention exists in package.json", () => {
  const scripts = JSON.parse(read("package.json")).scripts ?? {};
  const wrong = [];
  for (const doc of DOCS) {
    const text = read(doc);
    // Only commands written as code (fenced blocks or `inline`), so prose
    // like "npm script" isn't mistaken for one.
    const code = [...text.matchAll(/```[\s\S]*?```|`[^`]+`/g)].map((c) => [c.index, c.index + c[0].length]);
    for (const m of text.matchAll(/\bnpm\s+(?:run\s+)?([a-z][\w:-]*)/g)) {
      if (!code.some(([a, b]) => m.index >= a && m.index < b)) continue;
      const name = m[1];
      if (NPM_BUILTINS.has(name) || name in scripts) continue;
      wrong.push(`${where(doc, text, m.index)}\n    -> "${name}" is not a package.json script`);
    }
  }
  assert.deepEqual(wrong, [], "missing npm scripts:\n" + wrong.join("\n"));
});

// Every module the reference must cover, by file name.
const MODULES = new Map([["fried.js", "fried.js"], ["patcher.js", "tooling/patcher.js"]]);
for (const dir of ["addons", "addons/server"]) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) if (/^fried-[\w-]+\.js$/.test(f)) MODULES.set(f, `${dir}/${f}`);
}

// framework-api.md cut at its headings, each piece with the module it is about.
const FRIED_JS = /^(The core|Traps|More fried\.js exports|Scoped roots)/;
function apiSections() {
  const text = read("docs/framework-api.md");
  const heads = [...text.matchAll(/^## (.*)$/gm)];
  return { text, sections: heads.map((m, i) => {
    const h = m[1], file = h.match(/^(fried-[\w-]+\.js)\b/)?.[1];
    const module = file ? MODULES.get(file) ?? `addons/${file} (no such file)` : h.startsWith("Patch API") ? "tooling/patcher.js" : FRIED_JS.test(h) ? "fried.js" : null;
    return { module, head: h, start: m.index, body: text.slice(m.index, heads[i + 1]?.index ?? text.length) };
  }) };
}
const inBackticks = (name) => new RegExp("`(?:[^`\\n]*[^\\w$`])?" + name.replace(/\$/g, "\\$") + "(?![\\w$])");

test("docs-truth: every module has a section and a line in the contents, and only real ones do", () => {
  const { text, sections } = apiSections();
  const contents = sections.find((s) => s.head === "Contents")?.body ?? "";
  const listed = new Set([...contents.matchAll(/^\| `([\w-]+\.js)`/gm)].map((m) => m[1]));
  const wrong = [];
  for (const [file, rel] of MODULES) {
    if (!sections.some((s) => s.module === rel)) wrong.push(`${rel} has no section`);
    if (!listed.has(file)) wrong.push(`${rel} is not in the contents`);
  }
  for (const f of listed) if (!MODULES.has(f)) wrong.push(`the contents list ${f}, which doesn't exist`);
  for (const s of sections) if (s.module?.endsWith("(no such file)")) wrong.push(where("docs/framework-api.md", text, s.start) + "\n    -> no such module");
  assert.deepEqual(wrong, [], "docs/framework-api.md:\n" + wrong.join("\n"));
});

test("docs-truth: every export is named in its own module's section", () => {
  const { sections } = apiSections();
  const missing = [];
  for (const rel of MODULES.values()) {
    // The import line at the top of a section names an export without saying what it does.
    const body = sections.filter((s) => s.module === rel).map((s) => s.body.replace(/```[\s\S]*?```/g, "")).join("\n");
    for (const name of exportsOf(rel)) if (!inBackticks(name).test(body)) missing.push(`${rel} exports "${name}" but its section in docs/framework-api.md never says what it is`);
  }
  assert.deepEqual(missing, [], "undocumented exports:\n" + missing.join("\n"));
});

test("docs-truth: every name a section says its module has is a real export", () => {
  const { text, sections } = apiSections();
  const wrong = [];
  for (const s of sections) {
    if (!s.module || s.module.endsWith("(no such file)")) continue;
    const exported = exportsOf(s.module);
    // The names a bullet starts with: "- `rgb(r, g, b)`, `hex(s)` -> ...", up to the first other word.
    for (const m of s.body.matchAll(/^- ((?:`[^`]+`(?:, | \/ | and |,? *\n  (?=`))?)+)/gm)) {
      for (const n of m[1].matchAll(/`(?:await )?([A-Za-z_$][\w$]*)(?=[(`])/g)) {
        const name = n[1];
        if (METHOD_BULLETS.has(name) || exported.has(name)) continue;
        wrong.push(`${where("docs/framework-api.md", text, s.start + m.index)}\n    -> "${name}" is not exported by ${s.module}`);
      }
    }
  }
  assert.deepEqual(wrong, [], "documented but not exported:\n" + wrong.join("\n"));
});

// Code in the docs, with its line, so a failure says where it is.
function fences(doc, lang) {
  const text = read(doc);
  return [...text.matchAll(new RegExp("```" + lang + "\\n([\\s\\S]*?)```", "g"))].map((m) => ({ code: m[1], at: `${doc}:${lineOf(text, m.index)}` }));
}

test("docs-truth: every import line in the docs is one an app beside fried.js can write", () => {
  const wrong = [];
  for (const doc of ["CLAUDE.md", "README.md", "docs/framework-api.md", "docs/starters.md"]) for (const { code, at } of fences(doc, "js")) {
    for (const m of code.matchAll(/^import \{([^}]*)\} from "(\.[^"]*)"/gm)) {
      const rel = m[2].slice(2);
      if (!fs.existsSync(path.join(ROOT, rel))) { wrong.push(`${at}: ${m[2]} doesn't exist (paths are from the app's own folder, "./addons/...")`); continue; }
      const has = exportsOf(rel);
      for (const n of m[1].split(",").map((x) => x.trim().split(" as ")[0]).filter(Boolean)) if (!has.has(n)) wrong.push(`${at}: "${n}" is not exported by ${rel}`);
    }
  }
  assert.deepEqual(wrong, [], "imports that would fail:\n" + wrong.join("\n"));
});

test("docs-truth: every name in CLAUDE.md's lists is real", () => {
  const text = read("CLAUDE.md");
  const wrong = [];
  const part = (label, from, to) => {
    const a = text.indexOf(from), b = text.indexOf(to, a);
    if (a < 0 || b < 0) { wrong.push(`could not find the ${label} (did its wording change? update this test)`); return ""; }
    return text.slice(a, b);
  };
  const check = (label, body, has) => { for (const n of body.matchAll(/`([a-zA-Z_$][\w$]*)`/g)) if (!has.has(n[1])) wrong.push(`"${n[1]}" in the ${label} is not exported`); };
  check("fried.js list", part("fried.js list", "`fried.js` is all an app needs", "**Don't invent"), exportsOf("fried.js"));
  check("patcher list", part("patcher list", "- by `key`:", "**`setProp` and").replace(/- by `key`|`within`/g, ""), exportsOf("tooling/patcher.js"));
  for (const name of exportsOf("tooling/patcher.js")) if (name !== "PatchError" && !text.includes("`" + name + "`")) wrong.push(`the patcher's ${name} is not in CLAUDE.md`);
  for (const file of MODULES.keys()) if (!text.includes(file)) wrong.push(`${file} is not in CLAUDE.md`);
  assert.deepEqual(wrong, [], "CLAUDE.md:\n" + wrong.join("\n"));
});

// -- the code in the docs, run ----------------------------------------------

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fried-docs-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
// Writes code as a file of its own, its imports pointed at this repo.
let nth = 0;
function asFile(code, name = `${nth++}.mjs`) {
  const file = path.join(tmp, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, code.replace(/(from "|import\(")\.\/((?:addons\/|fried\.js)[^"]*")/g, (_, a, b) => a + pathToFileURL(ROOT).href + "/" + b));
  return file;
}
const run = (code) => import(pathToFileURL(asFile(code)).href);

const document = installMiniDom();
globalThis.window = Object.assign(installMiniWindow("http://app.test/"), { addEventListener() {} });
// A canvas whose 2D context takes everything.
const plain = document.createElement.bind(document);
function pretendCanvas() {
  const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } });
  return Object.assign(plain("canvas"), { getContext: () => ctx, ownerDocument: document, parentElement: document.body, getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 648 }) });
}
function freshPage() {
  const app = document.createElement("div");
  document.body.appendChild(app);
  document.getElementById = () => app;
  document.createElement = (tag) => (tag === "canvas" ? pretendCanvas() : plain(tag));
  document.querySelector = (what) => (/^(canvas|#game|#smear)$/.test(what) ? pretendCanvas() : null);
  return app;
}
// An IndexedDB with nothing in it that takes everything.
function emptyDisk() {
  const later = (o, result) => { o.result = result; queueMicrotask(() => o.onsuccess?.({ target: o })); return o; };
  const store = { getAll: () => later({}, []), get: () => later({}, undefined), put: () => later({}, undefined), delete: () => later({}, undefined), clear: () => later({}, undefined) };
  const transaction = () => { const tx = { objectStore: () => store, abort() {}, commit() {} }; setTimeout(() => tx.oncomplete?.({ target: tx }), 0); return tx; };
  return /** @type {any} */ ({ open: () => later({}, { objectStoreNames: { contains: () => true }, transaction, close() {} }) });
}
const byKey = (el, key) => findAll(el, (n) => n._friedKey === key)[0];
const starter = (name) => {
  const all = [...fences("docs/starters.md", "js"), ...fences("docs/starters.md", "html")];
  const found = all.find((f) => f.code.split("\n")[0].includes("starter: " + name));
  assert.ok(found, `docs/starters.md has no "starter: ${name}"`);
  return found.code;
};

test("docs-truth: CLAUDE.md's first app works", async () => {
  const app = freshPage();
  await run(fences("CLAUDE.md", "js")[0].code);
  const field = byKey(app, "newTask");
  field.focus(); field.value = "Buy milk"; field.dispatch("input");
  await settle();
  assert.equal(byKey(app, "newTask"), field, "typing keeps the field");
  assert.equal(document.activeElement, field);
  assert.equal(byKey(app, "add").getAttribute("disabled"), null);
  byKey(app, "addForm").dispatch("submit");
  await settle();
  assert.equal(field.value, "", "cleared once added");
  assert.match(app.textContent, /\[ \] Try fried\[ \] Buy milk/);
  byKey(app, "tick").dispatch("click");
  await settle();
  assert.match(app.textContent, /\[x\] Try fried/);
});

// What an example in the reference leaves out: the reader's own names. Add
// one here when a new example needs it.
const LEFT_OUT = `
const { ui, mount, state, createRoot, island } = await import("${pathToFileURL(ROOT).href}/fried.js");
const addon = (f) => import("${pathToFileURL(ROOT).href}/addons/" + f);
const { createGrid, createGridRenderer } = await addon("fried-grid.js"), { createGridUi } = await addon("fried-grid-ui.js"), { createPointer } = await addon("fried-pointer.js"), { createCycle } = await addon("fried-cycle.js"), { router, matchRoute, parseRoute } = await addon("fried-router.js");
const { createDatabase } = await addon("fried-db.js"), { createFire, createSparks, FIRE_GLYPHS_THIN } = await addon("fried-fire.js"), { createFluid } = await addon("fried-fluid.js");
const { createMarcher, box, cylinder, ellipsoid } = await addon("fried-march.js"), { RAMPS } = await addon("fried-look.js");
const canvas = document.querySelector("canvas"), redraw = () => {};
const renderNote = (n) => ui("li", { key: n }, [n]), problem = state(""), trouble = problem, item = { id: "1" }, loop = { time: 1 };
const cols = 80, rows = 30, grid = createGrid(cols, rows), still = createGrid(cols, rows), dim = [0x301008], bright = [0x802010, 0xffe0a0];
const renderer = { draw() {}, sprites() {} };
`;

test("docs-truth: every js example in framework-api.md and README.md runs", async () => {
  const wrong = [];
  Object.assign(globalThis, { indexedDB: emptyDisk(), devicePixelRatio: 2, innerWidth: 280, innerHeight: 653, addEventListener() {}, bigArray: Array.from({ length: 5000 }, (_, i) => ({ key: "k" + i, text: "row " + i })) });
  for (const { code, at } of [...fences("docs/framework-api.md", "js"), ...fences("README.md", "js")]) {
    freshPage();
    // (A server would stay up: starter 3 runs one. Here its code has only to be code.)
    if (code.includes("./addons/server/")) { try { parse(code, { ecmaVersion: "latest", sourceType: "module" }); } catch (e) { wrong.push(`${at}: ${e.message}`); } continue; }
    // (An example with imports of its own is whole; the others are given what they leave out.)
    let timer;
    try { await Promise.race([run(/^import/m.test(code) ? code : LEFT_OUT + "{\n" + code + "\n}"), new Promise((_, no) => { timer = setTimeout(() => no(new Error("still waiting after 5 seconds")), 5000); })]); }
    catch (e) { wrong.push(`${at}: ${e.message}`); }
    clearTimeout(timer);
  }
  delete globalThis.indexedDB; delete globalThis.bigArray;
  assert.deepEqual(wrong, [], "examples that don't run:\n" + wrong.join("\n"));
});

test("docs-truth: starter 1, an app that keeps its data, adds, filters, edits and removes", async () => {
  globalThis.indexedDB = emptyDisk();
  const app = freshPage();
  await run(starter("list/app.js"));
  for (let i = 0; i < 5; i++) await settle();
  const add = async (text) => { const f = byKey(app, "newName"); f.value = text; f.dispatch("input"); byKey(app, "addForm").dispatch("submit"); await settle(); };
  await add("Milk"); await add("Bread");
  assert.match(byKey(app, "items").textContent, /Milk.*Bread/);
  byKey(app, "tick").dispatch("change", { target: { checked: true } });
  byKey(app, "filter-open").dispatch("click");
  await settle();
  assert.doesNotMatch(byKey(app, "items").textContent, /Milk/);
  byKey(app, "open").dispatch("click");
  await settle();
  const field = byKey(app, "editName");
  assert.equal(field.value, "Bread");
  field.value = "Rolls"; field.dispatch("input", { target: field });
  await settle();
  byKey(app, "editPage").dispatch("submit");
  await settle();
  assert.match(byKey(app, "items").textContent, /Rolls/);
  byKey(app, "open").dispatch("click"); await settle();
  byKey(app, "remove").dispatch("click"); await settle();
  assert.match(app.textContent, /Nothing here/);
  delete globalThis.indexedDB;
});

test("docs-truth: starter 2, a character game, goes from its title to its pause menu", async () => {
  const app = Object.assign(freshPage(), { clientWidth: 280, clientHeight: 653 });
  // A 2D context that takes everything; the words are read off the grid the renderer is given.
  const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const make = document.createElement.bind(document);
  document.createElement = (tag) => { const el = make(tag); if (tag === "canvas") Object.assign(el, { getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 648 }), parentElement: app }); return el; };
  document.body.style = {};
  let frame = null;
  const keep = ["requestAnimationFrame", "cancelAnimationFrame", "devicePixelRatio", "addEventListener"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  Object.assign(globalThis, { requestAnimationFrame: (fn) => { frame = fn; return 1; }, cancelAnimationFrame() {}, devicePixelRatio: 2, addEventListener() {} });
  try {
    const { gridText, findText } = await import("../addons/fried-probe.js");
    const mod = await run(starter("game/app.js") + "\nexport const look_ = () => ({ grid, screen, cols, rows });");
    let ms = performance.now();
    const step = () => { ms += 50; const f = frame; frame = null; f(ms); };
    const canvas = findAll(app, (n) => n.tagName === "CANVAS")[0];
    const tap = (x, y) => {
      const { cols, rows } = mod.look_(), at = { clientX: (x + 0.5) * 280 / cols, clientY: (y + 0.5) * 648 / rows, button: 0, pointerId: 1, pointerType: "touch", isPrimary: true, currentTarget: canvas };
      canvas.dispatch("pointerdown", { ...at, buttons: 1 }); canvas.dispatch("pointerup", { ...at, buttons: 0 });
      step(); step();
    };
    const press = (words) => { const at = findText(mod.look_().grid, words); assert.ok(at, `"${words}" is on the screen:\n` + gridText(mod.look_().grid)); tap(at.x + 1, at.y); };
    step();
    press("Play");
    assert.ok(findText(mod.look_().grid, "embers left 5"));
    const before = findText(mod.look_().grid, "@");
    press(">");
    assert.equal(findText(mod.look_().grid, "@").x, before.x + 1, "the arrow walks one cell");
    press("Pause");
    assert.equal(mod.look_().screen, "pause");
    press(">"); // under the menu: it feels nothing
    press("Back to the room");
    assert.equal(mod.look_().screen, "play");
    assert.equal(findText(mod.look_().grid, "@").x, before.x + 1);
  } finally {
    document.createElement = make;
    for (const [k, d] of keep) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
});

test("docs-truth: starter 3, a local server, answers over HTTP, MCP and live events", async () => {
  const dir = path.join(tmp, "server");
  for (const f of ["server.mjs", "page.js", "index.html", "mcp.mjs"]) asFile(starter("server/" + f), "server/" + f);
  fs.copyFileSync(path.join(ROOT, "fried.js"), path.join(dir, "fried.js"));
  const env = { ...process.env, JOBS_TOKEN: "t0ken", PORT: "0" };
  const server = spawn(process.execPath, [path.join(dir, "server.mjs")], { env });
  try {
    const line = await new Promise((resolve, reject) => { let out = "", err = ""; server.stdout.on("data", (d) => { out += d; if (out.includes("\n")) resolve(out.trim()); }); server.stderr.on("data", (d) => { err += d; }); server.on("exit", () => reject(new Error(err))); });
    const [url, token] = line.split("/#");
    assert.equal(token, "t0ken");
    const bearer = { authorization: "Bearer " + token };
    for (const p of ["/", "/page.js", "/fried.js", "/api/health"]) assert.equal((await fetch(url + p)).status, 200, p);
    for (const p of ["/server.mjs", "/data/score.json"]) assert.equal((await fetch(url + p)).status, 404, p);
    assert.equal((await fetch(url + "/api/state")).status, 401);
    const stop = new AbortController();
    const live = fetch(url + "/api/events?token=" + token, { signal: stop.signal }); // (answers once there is an event)
    const mcp = spawn(process.execPath, [path.join(dir, "mcp.mjs")], { env: { ...env, JOBS_URL: url } });
    const answers = [];
    mcp.stdout.on("data", (d) => answers.push(...String(d).trim().split("\n").map((x) => JSON.parse(x))));
    const send = async (id, method, params) => { mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); for (let i = 0; i < 300; i++) { const a = answers.find((x) => x.id === id); if (a) return a.result; await new Promise((r) => setTimeout(r, 10)); } throw new Error("no answer to " + method); };
    assert.deepEqual((await send(1, "tools/list")).tools.map((t) => t.name), ["add_job", "finish_job"]);
    assert.match((await send(2, "tools/call", { name: "add_job", arguments: { title: "wash up" } })).content[0].text, /"title": "wash up"/);
    assert.equal((await send(3, "tools/call", { name: "add_job", arguments: {} })).isError, true);
    assert.match(new TextDecoder().decode((await (await live).body.getReader().read()).value), /added wash up/);
    stop.abort();
    mcp.kill();
    assert.equal((await (await fetch(url + "/api/state", { headers: bearer })).json()).jobs.length, 1);
  } finally { server.kill(); }
});
