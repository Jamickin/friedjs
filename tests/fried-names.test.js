// The names (fried.band.js and the others): doors that hand on what their parts export. A door holds nothing of
// its own, no word of two parts gets lost behind one, no part needs a door, and the docs say what is behind which.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), ADDONS = path.join(ROOT, "addons");
const read = (f) => readFileSync(path.join(ADDONS, f), "utf8"), files = readdirSync(ADDONS);
const doors = files.filter((f) => /^fried\.[a-z]+\.js$/.test(f)), 
  // (A type that two parts call the same is named apart in the door: a typedef in the .js, an export type line in the .d.ts.)
  code = (src) => src.split("\n").filter((l) => l.trim() && !l.startsWith("//") && !/^\/\*\* @typedef \{import\("\.\/fried-[\w-]+\.js"\)\.\w+\} \w+.*\*\/$/.test(l) && !/^export type \{ \w+( as \w+)? \} from "\.\/fried-[\w-]+\.js";$/.test(l));
const partsOf = (f) => code(read(f)).map((l) => l.match(/^export \* from "\.\/(fried-[\w-]+\.js)";$/)?.[1] ?? assert.fail(`${f}: a door holds only export * lines, not: ${l}`));

test("names: every name gives the very same things as its parts, and loses none", async () => {
  assert.deepEqual(doors.map((f) => f.split(".")[1]), ["band", "burn", "camera", "clay", "drive", "fall", "flow", "glow", "land"]);
  for (const f of doors) {
    const door = await import(`../addons/${f}`), from = new Map();
    for (const p of partsOf(f)) for (const [word, thing] of Object.entries(await import(`../addons/${p}`))) {
      // (Two parts with the same word, and export * drops it without a sound.)
      assert.ok(!from.has(word), `${f}: both ${from.get(word)} and ${p} export ${word}, so the door has neither. Call one something else, or leave a part beside the door`);
      from.set(word, p); assert.equal(door[word], thing, `${f}: ${word}`);
    }
    assert.equal(Object.keys(door).length, from.size, f);
  }
});

test("names: a part stands behind one door at most, and nothing in fried goes through a door", () => {
  const at = new Map();
  for (const f of doors) for (const p of partsOf(f)) { assert.ok(!at.has(p), `${p} is behind ${at.get(p)} and ${f}`); at.set(p, f); }
  for (const f of files.filter((n) => /^fried-.*\.js$/.test(n))) assert.ok(!/from\s*["']\.\/fried\.[a-z]/.test(read(f)), `${f} imports a door: it would bring parts that nobody asked for`);
});

test("names: a door has types where all its parts have them", () => {
  for (const f of doors) {
    const parts = partsOf(f), types = f.replace(/\.js$/, ".d.ts");
    if (parts.every((p) => files.includes(p.replace(/\.js$/, ".d.ts")))) { assert.ok(files.includes(types), `addons/${types} is missing: the same export * lines as ${f}`); assert.deepEqual(partsOf(types), parts, types); }
    else assert.ok(!files.includes(types), `${types}: a part of it has no types yet`);
  }
});

test("names: a game in TypeScript gets the parts' types through them", { skip: !existsSync(path.join(ROOT, "node_modules/.bin/tsc")) && "tsc not installed" }, () => {
  const r = spawnSync(path.join(ROOT, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", "--allowJs", "false", "--skipLibCheck", "false", "tests/types/names.ts"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("names: the docs' table says what is behind each door and what stands beside it", () => {
  const docs = readFileSync(path.join(ROOT, "docs/framework-api.md"), "utf8"), section = docs.match(/^## The names[\s\S]*?(?=^## )/m)?.[0] ?? assert.fail("no section \"The names\"");
  const named = (cell) => [...cell.matchAll(/`(fried-[\w-]+)`/g)].map((m) => `${m[1]}.js`), rows = [...section.matchAll(/^\| `fried\.([a-z]+)` \|([^|]*)\|([^|]*)\|([^|]*)\|$/gm)];
  assert.deepEqual(rows.map((r) => `fried.${r[1]}.js`).sort(), doors);
  const beside = new Set(), behind = new Set(doors.flatMap(partsOf));
  for (const [, name, , inside, next] of rows) {
    assert.deepEqual(named(inside), partsOf(`fried.${name}.js`), `fried.${name}`);
    for (const p of named(next)) { assert.ok(files.includes(p), `${p} isn't there`); assert.ok(!behind.has(p) && !beside.has(p), `${p} is named twice`); beside.add(p); assert.ok(read(`fried.${name}.js`).includes(p), `fried.${name}.js doesn't say that ${p} belongs to it`); }
  }
});
