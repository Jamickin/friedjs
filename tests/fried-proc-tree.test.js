import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { killTree } from '../addons/server/fried-proc.js';

// FriedJS killTree must end what a child started, on POSIX too (signal the process group).
// Came from Orchestra's copy (its docs/friedjs-upstream/0001), where it was made first.
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('killTree ends a grandchild as well as the child', { skip: process.platform === 'win32' && 'POSIX process groups only' }, async () => {
  const script = "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});console.log(c.pid);setInterval(()=>{},1000)";
  const child = spawn(process.execPath, ['-e', script], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const grandchild = await new Promise((resolve) => child.stdout.once('data', (d) => resolve(Number(String(d).trim()))));
  assert.ok(alive(grandchild), 'grandchild started');
  killTree(child);
  for (let i = 0; i < 50 && alive(grandchild); i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(alive(grandchild), false, 'grandchild outlived killTree');
});
