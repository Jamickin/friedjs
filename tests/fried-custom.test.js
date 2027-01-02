// fried-custom: an app's changed copies of fried's files, their list, and what an update does to them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sync } from '../tooling/fried-sync.mjs';
import { list, make, settings, update, why } from '../tooling/fried-custom.mjs';

const BODY = (push, extra = '') => `import { g } from "./fried-grid.js";
import * as core from "../fried.js";
const PUSH = ${push};

// somewhere in the middle
export const push = () => PUSH * g * core.v;

export const HITTERS = {
  bat: 1,
  hammer: 2,
};
${extra}`;

/** A small fried with a history of its own, and an app that has its first version. */
async function fixture(t, { dest = 'vendor', flat = false } = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'fried-custom-test-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'fried'), app = path.join(base, 'game'), logs = [];
  await mkdir(path.join(root, 'addons'), { recursive: true }); await mkdir(app);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  git('init', '-q');
  await writeFile(path.join(root, 'fried.js'), 'export const v = 1;\n'); await writeFile(path.join(root, 'addons', 'fried-grid.js'), 'export const g = 1;\n');
  const files = flat ? { targets: [{ dest, flat: true, files: ['addons/fried-body.js', 'addons/fried-grid.js'] }, { dest: '.', files: ['fried.js'] }] } : { dest, files: ['fried.js', 'addons/fried-body.js', 'addons/fried-grid.js'] };
  await writeFile(path.join(app, 'fried.json'), JSON.stringify({ ...files, test: 'the game' })); await writeFile(path.join(app, 'package.json'), '{"type":"module"}');
  const release = async (version, body) => {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ version })); await writeFile(path.join(root, 'addons', 'fried-body.js'), body);
    git('add', '-A'); git('commit', '-qm', version);
    return sync(app, { noTest: true, log: l => logs.push(l) }, { friedRoot: root });
  };
  const at = p => path.join(app, p), read = p => readFile(at(p), 'utf8');
  const edit = async (p, a, b) => { const s = await read(p); assert.equal(s.split(a).length, 2, a); await writeFile(at(p), s.replace(a, b)); };
  const bring = (o = {}) => update(app, null, { friedRoot: root, runTest: async () => ({ code: 0 }), ...o });
  let n = 0; const load = p => import(`${pathToFileURL(at(p)).href}?${n++}`);
  assert.equal((await release('1.0.0', BODY(4))).code, 0);
  return { root, app, logs, release, at, read, edit, bring, load, book: async () => JSON.parse(await read('fried.custom.json')) };
}
const MAIN = 'vendor/addons/fried-body.js', MINE = 'custom/bouncy.js';

test('a changed copy works beside the main one, which stays as it is', async t => {
  const f = await fixture(t), before = await f.read(MAIN);
  await make(f.app, MAIN, 'bouncy', { why: 'Heaps come apart faster.', now: new Date('2027-01-02T08:00:00Z') });
  assert.match(await f.read(MINE), /from "\.\.\/vendor\/addons\/fried-grid\.js"/); assert.match(await f.read(MINE), /from "\.\.\/vendor\/fried\.js"/);
  await f.edit(MINE, 'PUSH = 4', 'PUSH = 6');
  assert.equal((await f.load(MINE)).push(), 6); assert.equal((await f.load(MAIN)).push(), 4); assert.equal(await f.read(MAIN), before);
  await why(f.app, 'bouncy', 'A second reason.', { now: new Date('2027-01-03T08:00:00Z') });
  const [row] = await list(f.app, { friedRoot: f.root });
  assert.deepEqual(row.differ, { places: 1, added: 1, gone: 1 }); assert.equal(row.version, '1.0.0'); assert.equal(row.behind, null);
  assert.deepEqual(row.changes, [{ on: '2027-01-02', why: 'Heaps come apart faster.' }, { on: '2027-01-03', why: 'A second reason.' }]);
});

test('an update of fried is joined to the changes; the sync says that it waits', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6');
  await f.release('1.1.0', BODY(4, 'export const fresh = true;\n'));
  assert.ok(f.logs.some(l => l.startsWith('bouncy, your changed copy of addons/fried-body.js, is still on 1.0.0')));
  assert.equal((await list(f.app, { friedRoot: f.root }))[0].behind, '1.1.0');
  let ran = null; const rows = await f.bring({ runTest: async (cmd, cwd) => { ran = [cmd, cwd]; return { code: 0 }; } });
  assert.deepEqual(rows.map(r => [r.state, r.from, r.to]), [['joined', '1.0.0', '1.1.0']]); assert.deepEqual(ran, ['the game', f.app]);
  const m = await f.load(MINE); assert.equal(m.push(), 6); assert.equal(m.fresh, true);
  assert.equal((await f.book()).bouncy.version, '1.1.0'); assert.deepEqual((await list(f.app, { friedRoot: f.root }))[0].differ, { places: 1, added: 1, gone: 1 });
  assert.equal((await f.bring())[0].state, 'same');
});

test('the newer fried needs a file more: with "needs" it is there for the copy too', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6');
  await writeFile(f.at('fried.json'), JSON.stringify({ dest: 'vendor', needs: true, files: ['addons/fried-body.js'] })); await writeFile(path.join(f.root, 'addons', 'fried-new.js'), 'export const more = 5;\n');
  await f.release('1.1.0', BODY(4, 'export * from "./fried-new.js";\n')); assert.equal((await f.bring())[0].state, 'joined');
  const m = await f.load(MINE); assert.equal(m.push(), 6); assert.equal(m.more, 5);
});

test('a fried with the same file only moves the version on', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6'); const mine = await f.read(MINE);
  await writeFile(path.join(f.root, 'fried.js'), 'export const v = 1; // other\n'); await f.release('1.0.1', BODY(4));
  assert.ok(!f.logs.some(l => l.includes('is still on')));
  assert.equal((await f.bring({ runTest: () => assert.fail('nothing to try') }))[0].state, 'same');
  assert.equal((await f.book()).bouncy.version, '1.0.1'); assert.equal(await f.read(MINE), mine);
});

test('both changed the same line: the copy stays as it was, and is taken once the choice is made', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6'); const mine = await f.read(MINE);
  await f.release('2.0.0', BODY(5, 'export const fresh = true;\n'));
  let [row] = await f.bring(); assert.equal(row.state, 'clash'); assert.equal(row.clashes, 1);
  assert.equal(await f.read(MINE), mine); assert.equal((await f.book()).bouncy.version, '1.0.0');
  const both = await f.read(`${MINE}.clash`); assert.match(both, /<{7} yours\nconst PUSH = 6;\n\|{7} fried 1\.0\.0\nconst PUSH = 4;\n={7}\nconst PUSH = 5;\n>{7} fried 2\.0\.0/);
  assert.equal((await f.bring())[0].state, 'clash', 'asked again with nothing chosen');
  await f.edit(`${MINE}.clash`, 'const PUSH = 6;', 'const PUSH = 7;'); [row] = await f.bring();
  assert.equal(row.state, 'stopped'); assert.match(row.problem, /still has marks/); assert.match(await f.read(`${MINE}.clash`), /PUSH = 7/, 'a choice half made is not lost');
  await writeFile(f.at(`${MINE}.clash`), both.replace(/<{7} yours\n(.*\n)\|{7}[\s\S]*?>{7}.*\n/, '$1'));
  const failed = await f.bring({ runTest: async () => ({ code: 3 }) }); assert.equal(failed[0].state, 'failed'); assert.equal(await f.read(MINE), mine);
  assert.equal((await f.bring())[0].state, 'joined');
  const m = await f.load(MINE); assert.equal(m.push(), 6); assert.equal(m.fresh, true);
  await assert.rejects(f.read(`${MINE}.clash`)); assert.equal((await f.book()).bouncy.clash, undefined);
});

test('a choice is not taken over a copy that was changed since, nor for another fried', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6');
  await f.release('2.0.0', BODY(5)); await f.bring(); const both = await f.read(`${MINE}.clash`), chosen = both.replace(/<{7} yours\n(.*\n)\|{7}[\s\S]*?>{7}.*\n/, '$1');
  await writeFile(f.at(`${MINE}.clash`), chosen); await f.edit(MINE, 'hammer: 2', 'hammer: 3');
  let [row] = await f.bring(); assert.equal(row.state, 'stopped'); assert.match(row.problem, /changed after/); assert.match(await f.read(MINE), /hammer: 3/);
  await f.release('3.0.0', BODY(8)); [row] = await f.bring(); assert.equal(row.state, 'stopped'); assert.match(row.problem, /gone on/); assert.equal(await f.read(`${MINE}.clash`), chosen);
  await rm(f.at(`${MINE}.clash`)); assert.equal((await f.bring())[0].state, 'clash'); assert.match(await f.read(`${MINE}.clash`), /hammer: 3/);
});

test("the app's own test fails with the two joined: the copy is put back", async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'bouncy'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6'); const mine = await f.read(MINE), book = await f.book();
  await f.release('1.1.0', BODY(4, 'export const fresh = true;\n'));
  const [row] = await f.bring({ runTest: async () => ({ code: 9 }) });
  assert.equal(row.state, 'failed'); assert.equal(row.code, 9); assert.equal(await f.read(MINE), mine); assert.deepEqual(await f.book(), book);
});

test('a cover: one thing of its own, the rest always from the main one', async t => {
  const f = await fixture(t); await make(f.app, MAIN, 'moon', { cover: true });
  await writeFile(f.at('custom/moon.js'), (await f.read('custom/moon.js')) + 'export const push = () => 1;\n');
  let m = await f.load('custom/moon.js'); assert.equal(m.push(), 1); assert.equal(m.HITTERS.bat, 1);
  assert.equal((await list(f.app, { friedRoot: f.root }))[0].kind, 'cover');
  await f.release('1.1.0', BODY(5, 'export const fresh = true;\n')); assert.equal((await f.bring())[0].state, 'joined'); assert.equal((await f.book()).moon.version, '1.1.0');
});

test('a copy that was changed where it lay gives its changes to the new one', async t => {
  const f = await fixture(t); await f.edit(MAIN, 'PUSH = 4', 'PUSH = 9');
  await assert.rejects(make(f.app, MAIN, 'moon', { cover: true }), /was changed here/);
  const made = await make(f.app, MAIN, 'bouncy'); assert.equal(made.changed, true);
  assert.deepEqual((await list(f.app, { friedRoot: f.root }))[0].differ, { places: 1, added: 1, gone: 1 });
  assert.equal((await f.release('1.1.0', BODY(4, 'export const fresh = true;\n'))).code, 1); assert.ok(f.logs.some(l => l.includes('fried-custom.mjs make')), 'the sync says how to keep it');
  await sync(f.app, { noTest: true, overwrite: true, log() {} }, { friedRoot: f.root }); await f.edit(MAIN, 'PUSH = 4', 'PUSH = 8');
  const [row] = await f.bring(); assert.equal(row.state, 'stopped'); assert.match(row.problem, /fried's own/);
  await f.edit(MAIN, 'PUSH = 8', 'PUSH = 4'); assert.equal((await f.bring())[0].state, 'joined');
  const m = await f.load(MINE); assert.equal(m.push(), 9); assert.equal(m.fresh, true);
});

test('a flat folder, and Windows line ends', async t => {
  const f = await fixture(t, { dest: 'lib', flat: true }); await make(f.app, 'lib/fried-body.js', 'bouncy');
  assert.match(await f.read(MINE), /from "\.\.\/lib\/fried-grid\.js"/); assert.equal((await f.book()).bouncy.of, 'addons/fried-body.js');
  const w = s => s.replaceAll('\n', '\r\n'); await f.edit(MINE, 'PUSH = 4', 'PUSH = 6'); await writeFile(f.at(MINE), w(await f.read(MINE)));
  await f.release('1.1.0', BODY(4, 'export const fresh = true;\n')); await writeFile(f.at('lib/fried-body.js'), w(await f.read('lib/fried-body.js')));
  assert.equal((await f.bring())[0].state, 'joined'); assert.match(await f.read(MINE), /PUSH = 6;\n[\s\S]*fresh/);
});

test('what it refuses, in words', async t => {
  const f = await fixture(t);
  await assert.rejects(make(f.app, MAIN, 'Bad Name'), /won't do as a name/); await assert.rejects(make(f.app, MAIN, '__proto__'), /won't do as a name/);
  await assert.rejects(make(f.app, '../fried/addons/fried-body.js', 'x'), /isn't in/); await assert.rejects(make(f.app, 'fried.json', 'x'), /isn't a file that fried-sync copied/); await assert.rejects(make(f.app, 'vendor/addons/gone.js', 'x'), /there is no/);
  await make(f.app, MAIN, 'bouncy'); await assert.rejects(make(f.app, MAIN, 'bouncy'), /already/); await assert.rejects(why(f.app, 'other', 'x'), /no changed copy/); await assert.rejects(why(f.app, 'bouncy', ' '), /say why/); await assert.rejects(f.bring().then(() => update(f.app, 'other')), /no changed copy/);
  await rm(f.at(MINE)); assert.equal((await list(f.app, { friedRoot: f.root }))[0].missing, true);
  await assert.rejects(list(f.root), /run tooling\/fried-sync\.mjs/);
});

test('from the command line, and a history that was cut short says so', async t => {
  const f = await fixture(t), tool = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../tooling/fried-custom.mjs');
  const run = (...a) => { try { return { code: 0, out: execFileSync(process.execPath, [tool, ...a], { encoding: 'utf8', stdio: 'pipe' }) }; } catch (e) { return { code: e.status, out: e.stdout + e.stderr }; } };
  assert.match(run('make', f.app, MAIN, 'bouncy', 'Because.').out, /made custom\/bouncy\.js/); assert.equal(run('why', f.app, 'bouncy', 'And so.').code, 0);
  // (This fried isn't the one the app was synced from, so its history has no such commit.)
  const shown = run('list', f.app); assert.equal(shown.code, 0); assert.match(shown.out, /isn't in this copy of FriedJS[\s\S]*Because\.[\s\S]*And so\./);
  assert.equal(run('update', f.app).code, 0); for (const bad of [[], ['make', f.app], ['list'], ['update', f.app, '--force'], ['toString', f.app]]) assert.equal(run(...bad).code, 2, bad.join(' '));
  assert.equal(run('why', f.app, 'nobody', 'x').code, 1);
});

test('settings: what was set on a front is a file that a game imports in place of the engine, and fried stays as it is', async t => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'fried-front-test-')), app = path.join(base, 'game'), at = p => path.join(app, p); t.after(() => rm(base, { recursive: true, force: true }));
  await mkdir(app); await writeFile(at('package.json'), '{"type":"module"}'); await writeFile(at('fried.json'), JSON.stringify({ dest: 'vendor', files: ['addons/fried-grid.js'], needs: true }));
  const line = JSON.stringify({ front: 'fried.fall', name: 'Moon ball', set: { stuff: 'oak', mass: 46.5, radius: 0.25, bounce: 0.9, grip: 0.5, gravity: 1.62, air: 0 } }), on = { now: new Date('2027-01-02T08:00:00Z') };
  await sync(app, { noTest: true, log() {} }); await assert.rejects(settings(app, line, on), /has no addons\/fried\.fall\.js.*fried\.json/);
  await writeFile(at('fried.json'), JSON.stringify({ dest: 'vendor', files: ['addons/fried.fall.js'], needs: true })); await sync(app, { noTest: true, log() {} });
  const main = 'vendor/addons/fried.fall.js', before = await readFile(at(main), 'utf8'), made = await settings(app, line, { ...on, why: 'The drums in level 2.' });
  assert.deepEqual([made.name, made.file, made.main, made.again], ['moon-ball', 'custom/moon-ball.js', main, false]); assert.equal(await readFile(at(main), 'utf8'), before);
  let n = 0; const load = p => import(`${pathToFileURL(at(p)).href}?f${n++}`), mine = await load(made.file), fried = await load(main);
  for (const k of Object.keys(fried)) assert.ok(k in mine, `${k} is handed on`);
  const world = mine.createBodies(), ball = world.add({ x: 3 }); assert.equal(world.gravity, 1.62); assert.equal(world.air, 0); assert.deepEqual([ball.x, ball.mass, ball.radius, ball.bounce, ball.soft], [3, 46.5, 0.25, 0.9, 0]);
  assert.equal(world.add({ bounce: 0 }).bounce, 0, 'what the game says goes first'); assert.equal(mine.createBodies({ gravity: 3 }).gravity, 3);
  const plain = fried.createBodies(); assert.equal(plain.gravity, 9.81); assert.equal(plain.add().bounce, 0.5); assert.equal(fried.createMaterials(mine.STUFF).part('Moon ball').density, mine.STUFF['Moon ball'].density);
  const crate = mine.createSolids(), still = fried.createSolids(), a = crate.add({ y: 50, w: 1, h: 1 }), b = still.add({ y: 50, w: 1, h: 1 }); for (let i = 0; i < 60; i++) { crate.step(); still.step(); } assert.ok(Math.abs((50 - a.y) / (50 - b.y) - 1.62 / 9.81) < 0.02);
  // The same name again takes its place; one that somebody worked on by hand isn't written over.
  const again = await settings(app, line.replace('1.62', '3'), on); assert.equal(again.again, true); assert.equal((await load(made.file)).WORLD.gravity, 3);
  const [row] = await list(app); assert.deepEqual([row.kind, row.of, row.changes.length, row.behind], ['settings', 'addons/fried.fall.js', 2, null]); assert.match(row.changes[0].why, /^The drums in level 2\. Set on the front: made of oak.*gravity 1\.6, air none\.$/);
  await writeFile(at(made.file), `${await readFile(at(made.file), 'utf8')}export const mine = 1;\n`); await assert.rejects(settings(app, line, on), /changed by hand/); assert.equal((await load(made.file)).mine, 1);
  assert.equal((await settings(app, line, { ...on, name: 'Moon ball 2' })).file, 'custom/moon-ball-2.js'); assert.deepEqual((await update(app, null, { noTest: true })).map(r => r.state), ['same', 'same']);
  await assert.rejects(settings(app, '{"front":"fried.burn","set":{}}', on), /no front yet/); await assert.rejects(settings(app, '{"front":"../x"}', on), /no front called/); await assert.rejects(settings(app, 'hello', on), /saved version/); await assert.rejects(settings(app, '{"front":"fried.fall","name":"x","set":{"gravity":"1"}}', on), /gravity can't be/);
  const nasty = await settings(app, JSON.stringify({ front: 'fried.fall', name: 'a */ b\n`${1}`', set: { bounce: 1 } }), on); assert.equal((await load(nasty.file)).THING.bounce, 1);
});
