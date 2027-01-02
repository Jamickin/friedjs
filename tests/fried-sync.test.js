import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sync } from '../tooling/fried-sync.mjs';

async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'fried-sync-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'fried'); const consumer = path.join(base, 'consumer');
  await mkdir(path.join(root, 'addons'), { recursive: true }); await mkdir(consumer);
  await writeFile(path.join(root, 'package.json'), JSON.stringify({ version: '1.2.3' }));
  await writeFile(path.join(root, 'fried.js'), 'export const v = 1;');
  await writeFile(path.join(root, 'addons', 'fried-db.js'), 'export const db = true;');
  await writeFile(path.join(consumer, 'fried.json'), JSON.stringify({ dest: 'ui', files: ['fried.js', 'addons/fried-db.js'], test: 'npm test' }));
  const logs = [];
  const deps = { friedRoot: root, now: () => '2026-01-02T03:04:05.000Z', runTest: async () => ({ code: 0 }) };
  return { root, consumer, deps, logs, call: (opts = {}, moreDeps = {}) => sync(consumer, { log: x => logs.push(x), ...opts }, { ...deps, ...moreDeps }) };
}

test('fresh sync copies nested files and records hashes', async t => {
  const f = await fixture(t); const result = await f.call();
  assert.equal(result.code, 0);
  assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'export const v = 1;');
  const lock = JSON.parse(await readFile(path.join(f.consumer, 'fried.lock.json'), 'utf8'));
  assert.equal(lock.version, '1.2.3'); assert.equal(lock.files['fried.js'].length, 64);
});

test('second sync reports already in sync and still tests', async t => {
  const f = await fixture(t); await f.call(); let ran = 0;
  const result = await f.call({}, { runTest: async () => { ran++; return { code: 0 }; } });
  assert.equal(result.alreadyInSync, true); assert.equal(ran, 1); assert.ok(f.logs.includes('already in sync'));
});

test('changed source updates destination and lock', async t => {
  const f = await fixture(t); await f.call(); await writeFile(path.join(f.root, 'fried.js'), 'export const v = 2;');
  await f.call(); assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'export const v = 2;');
});

test('failing test rolls back destination and lock byte-for-byte', async t => {
  const f = await fixture(t); await f.call();
  const before = await readFile(path.join(f.consumer, 'ui', 'fried.js')); const lockBefore = await readFile(path.join(f.consumer, 'fried.lock.json'));
  await writeFile(path.join(f.root, 'fried.js'), 'new');
  const result = await f.call({}, { runTest: async () => ({ code: 7 }) });
  assert.equal(result.rolledBack, true); assert.deepEqual(await readFile(path.join(f.consumer, 'ui', 'fried.js')), before);
  assert.deepEqual(await readFile(path.join(f.consumer, 'fried.lock.json')), lockBefore);
});

test('a copy that dies half way restores every file and the lock', async t => {
  const f = await fixture(t); await f.call();
  const ui = p => path.join(f.consumer, 'ui', p);
  const before = [await readFile(ui('fried.js')), await readFile(ui('addons/fried-db.js')), await readFile(path.join(f.consumer, 'fried.lock.json'))];
  await writeFile(path.join(f.root, 'fried.js'), 'new one'); await writeFile(path.join(f.root, 'addons', 'fried-db.js'), 'new two');
  let writes = 0;
  const flaky = (target, bytes) => { if (++writes === 2) throw new Error('disk full'); return writeFile(target, bytes); };
  const result = await f.call({}, { writeFile: flaky });
  assert.equal(result.code, 1); assert.match(result.error, /nothing changed.*disk full/);
  assert.deepEqual([await readFile(ui('fried.js')), await readFile(ui('addons/fried-db.js')), await readFile(path.join(f.consumer, 'fried.lock.json'))], before);
});

test('a failed first-ever copy leaves no files and no lock behind', async t => {
  const f = await fixture(t); let writes = 0;
  const result = await f.call({}, { writeFile: (target, bytes) => { if (++writes === 2) throw new Error('disk full'); return writeFile(target, bytes); } });
  assert.equal(result.code, 1);
  await assert.rejects(readFile(path.join(f.consumer, 'ui', 'fried.js'))); await assert.rejects(readFile(path.join(f.consumer, 'fried.lock.json')));
});

test('--force keeps failed update and exits nonzero', async t => {
  const f = await fixture(t); await writeFile(path.join(f.root, 'fried.js'), 'new');
  const result = await f.call({ force: true }, { runTest: async () => ({ code: 5 }) });
  assert.equal(result.code, 5); assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'new');
});

test('--dry-run writes nothing', async t => {
  const f = await fixture(t); const result = await f.call({ dryRun: true });
  assert.equal(result.dryRun, true); await assert.rejects(readFile(path.join(f.consumer, 'fried.lock.json')));
  await assert.rejects(readFile(path.join(f.consumer, 'ui', 'fried.js')));
});

test('path escapes and missing source are refused', async t => {
  const f = await fixture(t); await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ dest: 'ui', files: ['../package.json'] }));
  assert.equal((await f.call()).code, 1);
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ dest: 'ui', files: ['absent.js'] }));
  assert.equal((await f.call()).code, 1);
});

test('consumer without fried.json gets a clear error', async t => {
  const f = await fixture(t); await rm(path.join(f.consumer, 'fried.json'));
  const result = await f.call(); assert.match(result.error, /missing.*fried\.json/);
});

test('dest with nested directories is created', async t => {
  const f = await fixture(t); await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ dest: 'vendor/deep', files: ['fried.js'] }));
  await f.call(); assert.equal(await readFile(path.join(f.consumer, 'vendor', 'deep', 'fried.js'), 'utf8'), 'export const v = 1;');
});

async function withServerAddons(f, spec) {
  await mkdir(path.join(f.root, 'addons', 'server'), { recursive: true });
  await writeFile(path.join(f.root, 'addons', 'server', 'fried-score.js'), 'export const score = 1;');
  await writeFile(path.join(f.root, 'addons', 'server', 'fried-proc.js'), 'export const proc = 1;');
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify(spec));
}
const serverTarget = { dest: 'composer/vendor', flat: true, files: ['addons/server/fried-score.js', 'addons/server/fried-proc.js'] };

test('targets: a flat target drops source folders, next to the top-level dest', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { dest: 'ui', files: ['fried.js'], targets: [serverTarget], test: 'npm test' });
  const result = await f.call(); assert.equal(result.code, 0);
  assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'export const v = 1;');
  assert.equal(await readFile(path.join(f.consumer, 'composer', 'vendor', 'fried-score.js'), 'utf8'), 'export const score = 1;');
  assert.equal(await readFile(path.join(f.consumer, 'composer', 'vendor', 'fried-proc.js'), 'utf8'), 'export const proc = 1;');
  await assert.rejects(readFile(path.join(f.consumer, 'composer', 'vendor', 'addons', 'server', 'fried-score.js')));
  const lock = JSON.parse(await readFile(path.join(f.consumer, 'fried.lock.json'), 'utf8'));
  assert.deepEqual(Object.keys(lock.files), ['fried.js', 'addons/server/fried-score.js', 'addons/server/fried-proc.js']);
  assert.equal((await f.call()).alreadyInSync, true);
});

test('targets: without flat the source path is kept; targets alone need no top-level files', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { targets: [{ dest: 'lib', files: ['addons/server/fried-score.js'] }] });
  assert.equal((await f.call()).code, 0);
  assert.equal(await readFile(path.join(f.consumer, 'lib', 'addons', 'server', 'fried-score.js'), 'utf8'), 'export const score = 1;');
});

test('targets: one source may go to two targets, and a missing copy there breaks "in sync"', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { dest: 'ui', files: ['fried.js'], targets: [{ dest: 'other', flat: true, files: ['fried.js'] }] });
  assert.equal((await f.call()).code, 0);
  await rm(path.join(f.consumer, 'other', 'fried.js'));
  const again = await f.call(); assert.equal(again.code, 0); assert.notEqual(again.alreadyInSync, true);
  assert.equal(await readFile(path.join(f.consumer, 'other', 'fried.js'), 'utf8'), 'export const v = 1;');
});

test('targets: a failing test rolls back every target and the lock', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { dest: 'ui', files: ['fried.js'], targets: [serverTarget], test: 'npm test' });
  await f.call();
  const files = [path.join(f.consumer, 'ui', 'fried.js'), path.join(f.consumer, 'composer', 'vendor', 'fried-score.js'), path.join(f.consumer, 'fried.lock.json')];
  const before = await Promise.all(files.map(p => readFile(p)));
  await writeFile(path.join(f.root, 'fried.js'), 'new'); await writeFile(path.join(f.root, 'addons', 'server', 'fried-score.js'), 'new score');
  const result = await f.call({}, { runTest: async () => ({ code: 3 }) });
  assert.equal(result.rolledBack, true);
  assert.deepEqual(await Promise.all(files.map(p => readFile(p))), before);
});

test('targets: a copy that dies in the second target restores the first', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { dest: 'ui', files: ['fried.js'], targets: [serverTarget] });
  let writes = 0;
  const result = await f.call({}, { writeFile: (target, bytes) => { if (++writes === 3) throw new Error('disk full'); return writeFile(target, bytes); } });
  assert.equal(result.code, 1);
  await assert.rejects(readFile(path.join(f.consumer, 'ui', 'fried.js')));
  await assert.rejects(readFile(path.join(f.consumer, 'composer', 'vendor', 'fried-score.js')));
  await assert.rejects(readFile(path.join(f.consumer, 'fried.lock.json')));
});

test('targets: bad shapes, escapes and flat name clashes are refused', async t => {
  const f = await fixture(t);
  const refuse = async (spec, re) => { await withServerAddons(f, spec); const r = await f.call(); assert.equal(r.code, 1); assert.match(r.error, re); };
  await refuse({ dest: 'ui', files: ['fried.js'], targets: [] }, /targets must be a non-empty array/);
  await refuse({ targets: [{ dest: 'x', files: [] }] }, /targets\[0\]\.files must be a non-empty array/);
  await refuse({ targets: [{ dest: '../out', files: ['fried.js'] }] }, /escapes the consumer/);
  await refuse({ targets: [{ dest: 'x', flat: 'yes', files: ['fried.js'] }] }, /targets\[0\]\.flat must be true or false/);
  await mkdir(path.join(f.root, 'other'), { recursive: true }); await writeFile(path.join(f.root, 'other', 'fried.js'), 'x');
  await refuse({ targets: [{ dest: 'x', flat: true, files: ['fried.js', 'other/fried.js'] }] }, /other\/fried\.js and fried\.js would both be written to x\/fried\.js/);
  await refuse({}, /non-empty files array/);
});

test('targets: --dry-run names the target of a non-primary file and writes nothing', async t => {
  const f = await fixture(t);
  await withServerAddons(f, { dest: 'ui', files: ['fried.js'], targets: [serverTarget] });
  const result = await f.call({ dryRun: true }); assert.equal(result.dryRun, true);
  assert.ok(f.logs.some(l => l.startsWith('fried.js: missing -> ')));
  assert.ok(f.logs.some(l => l.startsWith('addons/server/fried-score.js (composer/vendor/fried-score.js): missing -> ')));
  await assert.rejects(readFile(path.join(f.consumer, 'composer', 'vendor', 'fried-score.js')));
});

// A FriedJS commit that changed only docs or tests leaves every synced file the same; the lock
// must still move to that commit (friction: ori-bot, op "fried-sync lock", 2026-12-13).
const OLD = 'a'.repeat(40); const NEW = 'b'.repeat(40);
const readLock = f => readFile(path.join(f.consumer, 'fried.lock.json'), 'utf8').then(JSON.parse);

test('lock: same files at a newer commit records the commit and writes no file', async t => {
  const f = await fixture(t); await f.call({}, { commit: OLD });
  const lib = path.join(f.consumer, 'ui', 'fried.js'); const before = await readFile(lib);
  let ran = 0;
  const result = await f.call({}, { commit: NEW, now: () => '2026-02-03T00:00:00.000Z', runTest: async () => { ran++; return { code: 0 }; } });
  assert.deepEqual(result, { code: 0, alreadyInSync: true, lockUpdated: true }); assert.equal(ran, 1);
  const lock = await readLock(f);
  assert.equal(lock.commit, NEW); assert.equal(lock.syncedAt, '2026-02-03T00:00:00.000Z'); assert.equal(lock.version, '1.2.3');
  assert.deepEqual(Object.keys(lock.files), ['fried.js', 'addons/fried-db.js']);
  assert.deepEqual(await readFile(lib), before);
  assert.ok(f.logs.includes('already in sync; fried.lock.json now records commit bbbbbbb (was aaaaaaa)'));
  assert.deepEqual(await f.call({}, { commit: NEW }), { code: 0, alreadyInSync: true });
});

test('lock: the same commit, or no git checkout, leaves the lock byte for byte', async t => {
  const f = await fixture(t); await f.call({}, { commit: OLD });
  const lockPath = path.join(f.consumer, 'fried.lock.json'); const before = await readFile(lockPath);
  const later = { now: () => '2030-01-01T00:00:00.000Z' };
  assert.deepEqual(await f.call({}, { ...later, commit: OLD }), { code: 0, alreadyInSync: true });
  assert.deepEqual(await f.call({}, { ...later, commit: null }), { code: 0, alreadyInSync: true });
  assert.deepEqual(await readFile(lockPath), before); assert.equal(f.logs.filter(l => l === 'already in sync').length, 2);
});

test('lock: --dry-run names the commit move and writes nothing', async t => {
  const f = await fixture(t); await f.call({}, { commit: OLD });
  const lockPath = path.join(f.consumer, 'fried.lock.json'); const before = await readFile(lockPath);
  const result = await f.call({ dryRun: true }, { commit: NEW });
  assert.equal(result.dryRun, true); assert.ok(f.logs.includes('already in sync; fried.lock.json commit: aaaaaaa -> bbbbbbb'));
  assert.deepEqual(await readFile(lockPath), before);
});

test('lock: a failing test puts the old lock back, unless --force', async t => {
  const f = await fixture(t); await f.call({}, { commit: OLD });
  const lockPath = path.join(f.consumer, 'fried.lock.json'); const before = await readFile(lockPath);
  const failing = { commit: NEW, runTest: async () => ({ code: 4 }) };
  const result = await f.call({}, failing);
  assert.equal(result.code, 4); assert.equal(result.rolledBack, true); assert.deepEqual(await readFile(lockPath), before);
  const forced = await f.call({ force: true }, failing);
  assert.equal(forced.code, 4); assert.equal((await readLock(f)).commit, NEW);
});

test('a copy that was changed in the consumer is not written over, unless --overwrite', async t => {
  const f = await fixture(t); await f.call();
  const db = path.join(f.consumer, 'ui', 'addons', 'fried-db.js');
  await writeFile(db, 'export const db = "mine";');
  await writeFile(path.join(f.root, 'fried.js'), 'export const v = 2;');
  const r = await f.call();
  assert.equal(r.code, 1); assert.deepEqual(r.edited, ['ui/addons/fried-db.js']);
  assert.match(f.logs.join('\n'), /changed here since the last sync, and syncing would lose that\. Nothing was written\.[\s\S]*--overwrite/);
  assert.equal(await readFile(db, 'utf8'), 'export const db = "mine";');
  assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'export const v = 1;');
  await f.call({ dryRun: true }); assert.match(f.logs.at(-1), /needs --overwrite/);
  // The same change made in FriedJS: nothing to lose any more.
  await writeFile(path.join(f.root, 'addons', 'fried-db.js'), 'export const db = "mine";');
  assert.equal((await f.call()).code, 0);
  await writeFile(db, 'other');
  assert.equal((await f.call({ overwrite: true })).code, 0);
  assert.equal(await readFile(db, 'utf8'), 'export const db = "mine";');
});

test('a copy that only got Windows line endings from git was not changed', async t => {
  const f = await fixture(t); await writeFile(path.join(f.root, 'fried.js'), 'a;\nb;\n'); await f.call();
  await writeFile(path.join(f.consumer, 'ui', 'fried.js'), 'a;\r\nb;\r\n');
  await writeFile(path.join(f.root, 'fried.js'), 'a;\nc;\n');
  assert.equal((await f.call()).code, 0);
  assert.equal(await readFile(path.join(f.consumer, 'ui', 'fried.js'), 'utf8'), 'a;\nc;\n');
});

test('a copied file that imports one that is not copied is named', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.root, 'addons', 'fried-db.js'), 'import { state } from "../fried.js";\nimport { x } from "./fried-x.js";\n');
  await f.call();
  assert.deepEqual(f.logs.filter(l => l.startsWith('Warning')), ['Warning: addons/fried-db.js imports ./fried-x.js, which isn\'t at ui/addons/fried-x.js: add "addons/fried-x.js" to fried.json']);
});

// needs: true. fried-far imports fried-mesh, which imports fried-grid and, one folder up, fried.js.
async function withNeeds(f, spec) {
  const put = (name, text) => writeFile(path.join(f.root, 'addons', name), text);
  await put('fried-far.js', 'import {\n  createMesh,\n} from "./fried-mesh.js";\nexport const far = createMesh;\n');
  await put('fried-mesh.js', 'import { g } from "./fried-grid.js";\nexport * from "../fried.js";\nexport const createMesh = g;\n');
  await put('fried-grid.js', 'export const g = 1;\n');
  await put('fried-far.d.ts', 'import type { Mesh } from "./fried-mesh.js";\nimport type { G } from "./fried-grid.js";\nexport const far: Mesh;\n');
  await put('fried-mesh.d.ts', 'export interface Mesh {}\n');
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify(spec));
}
const there = (f, p) => readFile(path.join(f.consumer, p), 'utf8').then(() => true, () => false);

test('needs: what a listed file imports comes along, and what that imports', async t => {
  const f = await fixture(t); await withNeeds(f, { dest: 'ui', needs: true, files: ['addons/fried-far.js'] });
  assert.equal((await f.call()).code, 0);
  for (const p of ['ui/addons/fried-far.js', 'ui/addons/fried-mesh.js', 'ui/addons/fried-grid.js', 'ui/fried.js']) assert.ok(await there(f, p), p);
  assert.ok(!await there(f, 'ui/addons/fried-mesh.d.ts'), 'types come only to an app that has types');
  assert.ok(f.logs.includes('addons/fried-far.js needs addons/fried-mesh.js: copied too'));
  assert.ok(!f.logs.some(l => l.startsWith('Warning')));
  const lock = JSON.parse(await readFile(path.join(f.consumer, 'fried.lock.json'), 'utf8'));
  assert.deepEqual(Object.keys(lock.files).sort(), ['addons/fried-far.js', 'addons/fried-grid.js', 'addons/fried-mesh.js', 'fried.js']);
  f.logs.length = 0; assert.equal((await f.call()).alreadyInSync, true); assert.ok(!f.logs.some(l => l.includes('copied too')));
});

test('needs: a file that starts to import another one brings it with the next sync', async t => {
  const f = await fixture(t); await withNeeds(f, { dest: 'ui', needs: true, files: ['addons/fried-grid.js'] });
  await f.call(); assert.ok(!await there(f, 'ui/addons/fried-db.js'));
  await writeFile(path.join(f.root, 'addons', 'fried-grid.js'), 'export * from "./fried-db.js";\n');
  await f.call(); assert.ok(await there(f, 'ui/addons/fried-db.js'));
});

test('needs: types bring types, and one that has none is left out', async t => {
  const f = await fixture(t); await withNeeds(f, { dest: 'ui', needs: true, files: ['addons/fried-far.js', 'addons/fried-far.d.ts'] });
  assert.equal((await f.call()).code, 0);
  assert.ok(await there(f, 'ui/addons/fried-mesh.d.ts')); assert.ok(!await there(f, 'ui/addons/fried-grid.d.ts'));
});

test('needs: in a flat target it goes where the import looks for it, and never outside the app', async t => {
  const f = await fixture(t); await withNeeds(f, { needs: true, targets: [{ dest: 'lib/fried', flat: true, files: ['addons/fried-far.js'] }] });
  assert.equal((await f.call()).code, 0);
  assert.ok(await there(f, 'lib/fried/fried-mesh.js')); assert.ok(await there(f, 'lib/fried.js'));
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ needs: true, targets: [{ dest: '.', flat: true, files: ['addons/fried-far.js'] }] }));
  const result = await f.call(); assert.equal(result.code, 1); assert.match(result.error, /outside the consumer/);
});

test('needs: a file of the app is not written over', async t => {
  const f = await fixture(t); await withNeeds(f, { needs: true, targets: [{ dest: 'lib', flat: true, files: ['addons/fried-far.js'] }] });
  await writeFile(path.join(f.consumer, 'fried.js'), 'mine');
  const result = await f.call(); assert.equal(result.code, 1); assert.deepEqual(result.foreign, ['fried.js']);
  assert.equal(await readFile(path.join(f.consumer, 'fried.js'), 'utf8'), 'mine'); assert.ok(!await there(f, 'lib/fried-far.js'));
  assert.ok(f.logs.some(l => l.includes('fried.js at fried.js')));
  assert.equal((await f.call({ dryRun: true })).code, 0); assert.ok(f.logs.some(l => l.includes("the app's own file is there")));
  assert.equal((await f.call({ overwrite: true })).code, 0); assert.equal(await readFile(path.join(f.consumer, 'fried.js'), 'utf8'), 'export const v = 1;');
});

test('needs: two files for one place, a missing one and a wrong value are refused', async t => {
  const f = await fixture(t); await withNeeds(f, { needs: 'yes', files: ['fried.js'] });
  assert.match((await f.call()).error, /needs must be true or false/);
  await mkdir(path.join(f.root, 'other')); await writeFile(path.join(f.root, 'other', 'fried-mesh.js'), 'x');
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ needs: true, targets: [{ dest: 'lib', flat: true, files: ['other/fried-mesh.js', 'addons/fried-far.js'] }] }));
  assert.match((await f.call()).error, /needs addons\/fried-mesh\.js at lib\/fried-mesh\.js, where other\/fried-mesh\.js goes/);
  await writeFile(path.join(f.root, 'addons', 'fried-grid.js'), 'import "./gone.js";');
  await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify({ needs: true, dest: 'ui', files: ['addons/fried-far.js'] }));
  assert.match((await f.call()).error, /addons\/fried-grid\.js imports \.\/gone\.js/); assert.ok(!await there(f, 'ui/addons/fried-far.js'));
});

test("needs: every one of fried's own files can be copied by its name alone, and opens", async t => {
  const f = await fixture(t), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  await writeFile(path.join(f.consumer, 'package.json'), '{"type":"module"}');
  const list = (await readdir(path.join(root, 'addons'))).filter(n => /^fried[-.].*\.(js|d\.ts)$/.test(n));
  for (const n of list) {
    const spec = { dest: n.replace(/\W/g, '_'), needs: true, files: [`addons/${n}`] };
    await writeFile(path.join(f.consumer, 'fried.json'), JSON.stringify(spec)); await rm(path.join(f.consumer, 'fried.lock.json'), { force: true });
    const result = await f.call({ noTest: true }, { friedRoot: root, commit: null });
    assert.equal(result.code, 0, `${n}: ${result.error}`);
    if (/\.js$/.test(n) && n !== 'fried-router.js') await import(pathToFileURL(path.join(f.consumer, spec.dest, 'addons', n)).href);      // (the router asks for a window as it is read)
  }
  assert.ok(!f.logs.some(l => l.startsWith('Warning')), f.logs.filter(l => l.startsWith('Warning')).join('\n'));
});
