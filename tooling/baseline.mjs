#!/usr/bin/env node
// Re-records evolution/baseline.md's numbers on this machine: runs
// `node stress.js` and `node benchmark.js` several times each (4 by
// default), with the Node that runs this script, and prints the medians as
// the two tables baseline.md holds, ready to paste. It writes nothing.
//
//   npm run baseline            # 4 runs each
//   npm run baseline -- --runs 6
//
// Run it when the machine or the Node version changes (baseline.md says
// so), with nothing else busy, and paste its output over the tables. Like
// the gates themselves it drops FRIED_FRICTION_LOG, so it logs nothing.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import os from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** One run of a gate script; its stdout. */
function run(script) {
  const env = { ...process.env };
  delete env.FRIED_FRICTION_LOG;
  const r = spawnSync(process.execPath, [join(ROOT, script)], { cwd: ROOT, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${script} exited with ${r.status}:\n${(r.stderr || r.stdout || "").slice(-2000)}`);
  return r.stdout;
}

/** The numbers baseline.md tracks, read out of one stress.js run. */
export function parseStress(out) {
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  const t = /create 10,000 from scratch: ([\d.]+)ms; append 1,000 onto 10,000: ([\d.]+)ms/.exec(out);
  if (!m || !t) throw new Error("stress.js output not recognised (its summary or section 10 line changed)");
  return { passed: +m[1], failed: +m[2], create: +t[1], append: +t[2] };
}

/** The numbers baseline.md tracks, read out of one benchmark.js run. */
export function parseBench(out) {
  const card = (n) => { const r = new RegExp(`${n} compound cards[^:]*: ([\\d.]+) ms`).exec(out); return r ? +r[1] : NaN; };
  const churn = /100,000 state updates \+ action dispatches: ([\d.]+) ms/.exec(out);
  const patch = /600 AST patch cycles[^:]*: ([\d.]+) ms/.exec(out);
  const len = /Patched source length: ([\d,]+)/.exec(out);
  const valid = /Final AST Syntax Validity: [^A-Z]*([A-Z]+)/.exec(out);
  const heap = /Heap Used:\s+([\d.]+) MB/.exec(out), total = /Heap Total:\s+([\d.]+) MB/.exec(out), rss = /RSS:\s+([\d.]+) MB/.exec(out);
  const r = { c1k: card("1,000"), c5k: card("5,000"), c20k: card("20,000"), c50k: card("50,000"), churn: churn ? +churn[1] : NaN, patch: patch ? +patch[1] : NaN, length: len ? len[1] : "?", valid: valid ? valid[1] : "?", heap: heap ? +heap[1] : NaN, total: total ? +total[1] : NaN, rss: rss ? +rss[1] : NaN };
  for (const k of ["c1k", "c5k", "c20k", "c50k", "churn", "patch"]) if (!Number.isFinite(r[k])) throw new Error(`benchmark.js output not recognised (${k})`);
  return r;
}

/** The middle value; the lower middle for an even count, as baseline.md's first tables did. */
export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

/** The two tables, from the runs. */
export function tables(stress, bench, { node = process.version, when = new Date().toISOString().slice(0, 10) } = {}) {
  const f = (v) => (Math.round(v * 100) / 100).toString();
  const runs = (list, k) => list.map((r) => f(r[k])).join(", ");
  const passed = Math.min(...stress.map((s) => s.passed)), failed = Math.max(...stress.map((s) => s.failed));
  const cm = median(stress.map((s) => s.create)), am = median(stress.map((s) => s.append));
  const ratios = stress.map((s) => s.append / s.create * 100);
  const row = (label, k) => `| ${label} | ${f(median(bench.map((b) => b[k])))} | ${runs(bench, k)} |`;
  return [
    `Recorded on ${when}, Node ${node}, ${os.platform()} ${os.arch()} (${os.cpus()[0]?.model?.trim() || "unknown CPU"}). Each script was run ${stress.length} times; the table shows the median of those runs.`,
    "",
    "## `node stress.js`",
    "",
    "| Measure | Baseline |",
    "| --- | --- |",
    `| Assertions | ${passed} passed, ${failed} failed |`,
    `| Create 10,000 keyed rows from scratch (median of 7) | ${f(cm)} ms (runs: ${runs(stress, "create")}) |`,
    `| Append 1,000 onto 10,000 (median of 7) | ${f(am)} ms (runs: ${runs(stress, "append")}) |`,
    `| Append as % of create | ${Math.round(Math.min(...ratios))}-${Math.round(Math.max(...ratios))}% |`,
    "",
    "## `node benchmark.js`",
    "",
    "| Measure | Baseline (ms) | Runs |",
    "| --- | --- | --- |",
    row("1,000 compound cards (4,000 elements)", "c1k"),
    row("5,000 compound cards (20,000 elements)", "c5k"),
    row("20,000 compound cards (80,000 elements)", "c20k"),
    row("50,000 compound cards (200,000 elements)", "c50k"),
    row("100,000 state updates + action dispatches", "churn"),
    row("600 patcher AST cycles (parse + walk + rewrite)", "patch"),
    `| Patched source length | ${bench[0].length} chars | constant |`,
    `| Final AST validity | ${bench[0].valid} | constant |`,
    "",
    `Memory (one run, informational only, not gated): heap used ${f(bench[0].heap)} MB, heap total ${f(bench[0].total)} MB, RSS ${f(bench[0].rss)} MB.`,
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const i = process.argv.indexOf("--runs");
  const n = i > 0 ? Math.max(1, parseInt(process.argv[i + 1], 10) || 4) : 4;
  const stress = [], bench = [];
  for (let k = 0; k < n; k++) {
    process.stderr.write(`run ${k + 1} of ${n}: stress.js, benchmark.js\n`);
    stress.push(parseStress(run("stress.js")));
    bench.push(parseBench(run("benchmark.js")));
  }
  console.log(tables(stress, bench));
}
