// The TypeScript types ship in types/ (types/fried.d.ts and
// types/fried-router.d.ts), not beside the JavaScript, so fried's own
// JavaScript check (jsconfig.json) keeps reading the code itself. These checks keep them honest: every name a module
// exports is declared, nothing is declared that it doesn't export, and a
// small consumer written in TypeScript compiles against them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(path.join(root, f), "utf8");

const exported = (src) => new Set([...src.matchAll(/^export\s+(?:const|function|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]));
const declared = (src) => new Set([...src.matchAll(/^export\s+(?:const|function|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]));

for (const [js, dts] of [["fried.js", "types/fried.d.ts"], ["addons/fried-router.js", "types/fried-router.d.ts"], ["tests/helpers/mini-dom.js", "types/mini-dom.d.ts"]]) {
  test(`types: ${dts} declares exactly what ${js} exports`, () => {
    const have = exported(read(js));
    const typed = declared(read(dts));
    assert.deepEqual([...have].filter((n) => !typed.has(n)), [], `exported by ${js} but not typed`);
    assert.deepEqual([...typed].filter((n) => !have.has(n)), [], `typed in ${dts} but not exported`);
  });
}

test("types: a TypeScript consumer compiles against them", { skip: !existsSync(path.join(root, "node_modules/.bin/tsc")) && "tsc not installed" }, () => {
  const r = spawnSync(path.join(root, "node_modules/.bin/tsc"), [
    "--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler",
    "--lib", "es2022,dom", "--allowJs", "false", "--skipLibCheck", "false", "tests/types/probe.ts",
  ], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
