// The two gates never write friction lines, even inside a task that sets
// FRIED_FRICTION_LOG for every command (friction: friedjs, op "benchmark
// gate", 2026-10-21; evolution/EVOLUTION.md entry 42). Before the fix,
// one run of benchmark.js wrote 601 lines and its patcher timing read slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

for (const script of ['benchmark.js', 'stress.js']) {
  test(`${script} drops FRIED_FRICTION_LOG and writes no friction line`, async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fried-gate-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const log = path.join(dir, 'friction.jsonl');
    const run = spawnSync(process.execPath, [script], {
      cwd: root, encoding: 'utf8', timeout: 120_000,
      env: { ...process.env, FRIED_FRICTION_LOG: log, FRIED_CONSUMER: 'gate-test', FRIED_AGENT: 'gate-test' },
    });
    assert.equal(run.status, 0, run.stderr || run.stdout.slice(-2000));
    assert.match(run.stdout, /FRIED_FRICTION_LOG ignored for this run/);
    assert.equal(existsSync(log), false);
  });
}
