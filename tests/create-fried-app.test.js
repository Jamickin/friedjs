// create-fried-app.sh, run with a stand-in for curl that copies this
// checkout's files instead of downloading them: every choice gives an app
// that parses, names only what it has, and draws.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validate } from "../tooling/patcher.js";
import { installMiniDom, installMiniWindow, findAll, settle } from "./helpers/mini-dom.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skip = process.platform === "win32" ? "needs bash" : false;

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fried-create-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "bin"));
  fs.writeFileSync(path.join(dir, "bin", "curl"), `#!/bin/bash
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift;; http*) url="$1";; esac; shift; done
[ -f "$FRIED_FROM/\${url#*/friedjs/main/}" ] || exit 22
cp "$FRIED_FROM/\${url#*/friedjs/main/}" "$out"
`, { mode: 0o755 });
  const run = (args, { input = "", from = ROOT } = {}) => spawnSync("bash", [path.join(ROOT, "create-fried-app.sh"), ...args], { cwd: dir, input, encoding: "utf8", env: { ...process.env, FRIED_FROM: from, PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}` } });
  return { dir, run, read: (f) => fs.readFileSync(path.join(dir, f), "utf8") };
}

test("create-fried-app: every choice makes an app that names only what it has, with its files beside it", { skip }, (t) => {
  const { dir, run, read } = setup(t);
  const parts = ["--db", "--virtual", "--router"];
  for (let bits = 0; bits < 8; bits++) {
    const name = "app" + bits, flags = parts.filter((_, i) => bits & (1 << i));
    const r = run([name, ...(flags.length ? flags : ["--bare"])]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const src = read(name + "/app.js");
    assert.deepEqual(validate(src), { ok: true }, name);
    for (const [, from] of src.matchAll(/from "(\.[^"]+)"/g)) assert.ok(fs.existsSync(path.join(dir, name, from)), `${name}: ${from}`);
    assert.ok(!fs.existsSync(path.join(dir, name, "package.json")), "nothing to install");
  }
  assert.equal(run(["ai", "--ai", "--shopify"]).status, 0);
  const pkg = JSON.parse(read("ai/package.json"));
  assert.deepEqual(Object.keys(pkg.dependencies), ["acorn", "acorn-walk", "magic-string"]);
  for (const script of Object.values(pkg.scripts)) assert.ok(fs.existsSync(path.join(dir, "ai", script.split(" ")[1])));
  assert.equal(spawnSync(process.execPath, [path.join(dir, "ai/addons/shopify/shopify-map.js"), dir]).status, 0, "nothing to install for the Shopify tools");
  assert.ok(fs.existsSync(path.join(dir, "ai/docs/framework-api.md")), "what CLAUDE.md says to read first");
});

test("create-fried-app: asks when told nothing, and never writes over an app", { skip }, (t) => {
  const { run, read, dir } = setup(t);
  assert.equal(run(["asked"], { input: "y\nn\ny\nn\nn\n" }).status, 0);
  assert.match(read("asked/app.js"), /createDatabase[\s\S]*router\(routes\)/);
  fs.writeFileSync(path.join(dir, "asked/app.js"), "mine");
  const again = run(["asked", "--bare"]);
  assert.equal(again.status, 1); assert.match(again.stdout, /already has app\.js/); assert.equal(read("asked/app.js"), "mine");
  assert.match(run(["x", "--dbb"]).stdout, /--dbb isn't an option/);
  const offline = run(["off", "--bare"], { from: "/nowhere" });
  assert.equal(offline.status, 1); assert.match(offline.stdout, /Could not download fried\.js/);
  assert.ok(!fs.existsSync(path.join(dir, "off/app.js")), "no app.js that only looks finished");
});

test("create-fried-app: the app works: add, tick, remove, another page", { skip }, async (t) => {
  const { dir, run } = setup(t);
  run(["it", "--router"]);
  const document = installMiniDom();
  installMiniWindow("http://localhost/");
  const root = document.createElement("div");
  document.getElementById = () => root;
  await import(pathToFileURL(path.join(dir, "it/app.js")).href);
  const all = (tag) => findAll(root, (n) => n.tagName?.toLowerCase() === tag);
  const add = async (text) => {
    const [box] = all("input"); box.value = text; box.dispatch("input"); await settle();
    all("form")[0].dispatch("submit"); await settle();
  };
  await add("bread"); await add("milk");
  assert.equal(all("input")[0].value, "", "the box is empty again");
  await add("  ");
  assert.equal(all("li").length, 2, "and nothing is added for spaces");
  all("li")[0].childNodes[0].dispatch("click"); await settle();
  assert.match(all("li")[0].textContent, /\[x\] bread/);
  assert.match(root.textContent, /1 of 2 left/);
  all("li")[0].childNodes[1].dispatch("click"); await settle();
  assert.equal(all("li").length, 1);
});

test("create-fried-app: a .gitignore that is there keeps its lines", { skip }, (t) => {
  const { dir, run, read } = setup(t);
  fs.mkdirSync(path.join(dir, "app"));
  fs.writeFileSync(path.join(dir, "app", ".gitignore"), "secret.env");
  const r = run(["app", "--ai"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(read("app/.gitignore").trim().split("\n"), ["secret.env", "node_modules/"]);
});
