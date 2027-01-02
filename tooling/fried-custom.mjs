// fried-custom.mjs -- changed copies of fried's files, kept in an app beside the
// main ones. fried itself never changes for it: the app has the main copy, as
// fried-sync wrote it, and a file of its own in custom/ that began as that copy.
// fried.custom.json in the app's folder says what each one is a copy of, which
// version it began from, and why it was changed. What was changed is worked
// out from that version, so the list can't be wrong about it.
//
//   node tooling/fried-custom.mjs make ../game vendor/addons/fried-body.js bouncy-fall "Heaps come apart faster."
//   node tooling/fried-custom.mjs why ../game bouncy-fall "A broom to hit with."
//   node tooling/fried-custom.mjs list ../game
//   node tooling/fried-custom.mjs update ../game          after a sync brought a newer fried
//   node tooling/fried-custom.mjs settings ../game '{"front":"fried.fall", ...}'      what somebody set on an engine's front
//
// An update joins the main file's changes to the app's own, line by line. Where
// both changed the same lines the copy stays as it was, on its old version, and
// the two are laid side by side in a file to choose from.
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCommand } from './fried-sync.mjs';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BOOK = 'fried.custom.json', FOLDER = 'custom', NAME = /^[a-z][a-z0-9-]*$/;
const MARK = /^(<{7}|\|{7}|={7}|>{7})( |$)/m;
// (Line endings are git's business: on Windows the same file has others.)
const lf = text => text.replaceAll('\r\n', '\n');
const hash = text => createHash('sha256').update(text).digest('hex');
// Whether the text is the file that a lock's hash is of. (A FriedJS cloned on Windows may have been hashed with Windows line ends.)
const isIt = (text, digest) => digest === hash(text) || digest === hash(text.replaceAll('\n', '\r\n'));
const slashed = p => p.split(path.sep).join('/');
const git = (args, cwd) => new Promise(resolve => execFile('git', args, { cwd, maxBuffer: 1 << 28 }, (e, out) => resolve({ code: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out })));
const textAt = async file => { try { return lf(await fs.readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// The same text as a file of `to` that stands for one of `from`: what it imports is still the main copies.
function moved(text, from, to) {
  const turn = (_, before, spec, after) => {
    const rel = slashed(path.posix.relative(to, path.posix.join(from, spec)));
    return before + (rel.startsWith('.') ? rel : `./${rel}`) + after;
  };
  return text.replace(/^(\s*(?:import|export)\b[^"';]*["'])(\.{1,2}\/[^"']+)(["'])/gm, turn).replace(/(\bimport\(["'])(\.{1,2}\/[^"']+)(["']\))/g, turn);
}

/** What an app is made of here: its lock (what the last sync wrote) and its list of changed copies. */
async function open(appDir) {
  const app = path.resolve(appDir);
  const read = async name => { const text = await textAt(path.join(app, name)); if (text === null) return null; try { return JSON.parse(text); } catch (e) { throw new Error(`invalid ${name}: ${e.message}`); } };
  const lock = await read('fried.lock.json');
  if (!lock?.files) throw new Error(`no fried.lock.json in ${app}: run tooling/fried-sync.mjs on it first`);
  return { app, lock, spec: await read('fried.json'), book: (await read(BOOK)) ?? {} };
}
const save = (at, book) => fs.writeFile(path.join(at.app, BOOK), JSON.stringify(book, null, 2) + '\n');
const entry = (at, name) => { const c = Object.hasOwn(at.book, name) ? at.book[name] : null; if (!c) throw new Error(`no changed copy called "${name}" in ${BOOK}`); return c; };

/** The main file as it was in the version a copy began from, out of FriedJS's own history. */
async function wasText(root, c) {
  const { code, out } = await git(['show', `${c.commit}:${c.of}`], root), text = lf(out ?? '');
  if (code !== 0 || !c.commit) throw new Error(`${c.of} of ${c.version} (commit ${c.commit}) isn't in this copy of FriedJS. If it was cloned with --depth, run: git -C "${root}" fetch --unshallow`);
  if (!isIt(text, c.main)) throw new Error(`${c.of} at commit ${c.commit} isn't the file this copy began from`);
  return text;
}

/** In how many places two texts differ, and by how many lines. */
async function differ(a, b) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fried-custom-'));
  try {
    await fs.writeFile(path.join(dir, 'a'), a); await fs.writeFile(path.join(dir, 'b'), b);
    const { out } = await git(['-c', 'core.autocrlf=false', 'diff', '--no-index', '--no-color', '--no-ext-diff', '-U0', 'a', 'b'], dir);
    const lines = out.split('\n').slice(4);
    return { places: lines.filter(l => l.startsWith('@@')).length, added: lines.filter(l => l.startsWith('+')).length, gone: lines.filter(l => l.startsWith('-')).length };
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

/** `mine` and `now`, which both began as `was`, joined. `clashes`: in how many places both changed the same lines. */
async function join(mine, was, now, from, to) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fried-custom-'));
  try {
    for (const [name, text] of Object.entries({ mine, was, now })) await fs.writeFile(path.join(dir, name), text);
    const { code, out } = await git(['merge-file', '-p', '--diff3', '-L', 'yours', '-L', `fried ${from}`, '-L', `fried ${to}`, 'mine', 'was', 'now'], dir);
    if (code < 0 || code > 127) throw new Error('git merge-file failed');
    return { text: out, clashes: code };
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

/** Which of fried's files the copy at `file` is, by what the last sync wrote. */
function partAt(lock, file) {
  const parts = file.split('/');
  for (let i = 0; i < parts.length; i++) {
    const end = parts.slice(i).join('/'), found = Object.keys(lock.files).filter(rel => rel === end || (i === parts.length - 1 && path.posix.basename(rel) === end));
    if (found.length === 1) return found[0];
    if (found.length > 1) throw new Error(`${file} could be ${found.join(' or ')}`);
  }
  throw new Error(`${file} isn't a file that fried-sync copied here`);
}

/**
 * Makes custom/<name>.js from the app's copy of one of fried's files, and writes it down.
 * With `cover` it holds nothing but `export * from` the main copy: what the app then writes into it stands in place of the main one's.
 */
export async function make(appDir, file, name, { cover = false, why = '', now = new Date() } = {}) {
  const at = await open(appDir);
  if (!NAME.test(name ?? '')) throw new Error(`"${name}" won't do as a name: small letters, digits and dashes, a letter first`);
  const target = `${FOLDER}/${name}.js`, main = slashed(path.relative(at.app, path.resolve(at.app, file)));
  if (main.startsWith('../') || path.isAbsolute(main)) throw new Error(`${file} isn't in ${at.app}`);
  if (Object.hasOwn(at.book, name) || await textAt(path.join(at.app, target)) !== null) throw new Error(`there is a "${name}" already`);
  const text = await textAt(path.join(at.app, main));
  if (text === null) throw new Error(`there is no ${main}`);
  const of = partAt(at.lock, main), from = path.posix.dirname(main), to = FOLDER;
  const changed = !isIt(text, at.lock.files[of]);
  if (changed && cover) throw new Error(`${main} was changed here. Put it back with fried-sync --overwrite first, or leave out --cover to keep the change in the copy`);
  const own = cover ? `// ${name}: ${of} with something of its own. What isn't written here is the main one's.\nexport * from "${slashed(path.posix.relative(to, main))}";\n` : moved(text, from, to);
  await fs.mkdir(path.join(at.app, FOLDER), { recursive: true });
  await fs.writeFile(path.join(at.app, target), own);
  at.book[name] = { of, kind: cover ? 'cover' : 'copy', file: target, beside: main, version: at.lock.version, commit: at.lock.commit ?? null, main: at.lock.files[of], changes: [] };
  if (why) at.book[name].changes.push({ on: now.toISOString().slice(0, 10), why });
  await save(at, at.book);
  return { name, file: target, main, changed };
}

/** The front of an engine (fried.fall.front.js for "fried.fall"), as FriedJS has it. */
async function frontOf(root, text) {
  let id; try { id = (typeof text === 'string' ? JSON.parse(text) : text).front; } catch { throw new Error('that isn\'t a saved version: it\'s the line a front\'s "copy" gives, and begins with {"front"'); }
  if (!/^fried\.[a-z]+$/.test(id ?? '')) throw new Error(`there is no front called ${JSON.stringify(id)}`);
  const file = path.join(root, 'addons', `${id}.front.js`);
  if (await textAt(file) === null) throw new Error(`${id} has no front yet: there is no addons/${id}.front.js`);
  const def = Object.values(await import(pathToFileURL(file).href)).find(o => o && o.of === id && typeof o.file === 'function');
  if (!def) throw new Error(`addons/${id}.front.js says nothing of what a game gets`);
  const { createFront, readFront, fileName } = await import(pathToFileURL(path.join(root, 'addons', 'fried-front.js')).href);
  return { def, fileName, version: readFront(def, text), says: set => createFront(def).says(set) };
}
/** Where the last sync put one of fried's files in an app, or null. */
async function placeIn(at, rel) {
  const spec = at.spec ?? {}, targets = [...(spec.files || !spec.targets ? [spec] : []), ...(spec.targets ?? [])];
  for (const t of targets) { const p = path.posix.join(t.dest ?? '.', t.flat ? path.posix.basename(rel) : rel); if (Object.hasOwn(at.lock.files, rel) && await textAt(path.join(at.app, p)) !== null) return p; }
  return null;
}

/**
 * Makes custom/<name>.js of what was set on an engine's front: `text` is the line its "copy" gives. The file hands on all of the engine and
 * begins as set there. Done again under the same name, it takes the place of the one before, unless that was changed by hand.
 */
export async function settings(appDir, text, { name = '', why = '', friedRoot = defaultRoot, now = new Date() } = {}) {
  const at = await open(appDir), front = await frontOf(friedRoot, text), { set } = front.version, title = name || front.version.name, word = front.fileName(title);
  if (!word) throw new Error('this version has no name: give one after the line');
  const of = `addons/${front.def.of}.js`, main = await placeIn(at, of), file = `${FOLDER}/${word}.js`, was = Object.hasOwn(at.book, word) ? at.book[word] : null, there = await textAt(path.join(at.app, file));
  if (!main) throw new Error(`this app has no ${of}. Put it among the files in its fried.json, with "needs": true, and run fried-sync`);
  if (was ? was.kind !== 'settings' || was.of !== of : there !== null) throw new Error(`there is a "${word}" already, which isn't one of ${front.def.of}'s versions`);
  if (was && there !== null && hash(there) !== was.made) throw new Error(`${file} was changed by hand, and that would be lost. Give this version another name`);
  const day = now.toISOString().slice(0, 10), made = front.def.file({ name: title, set, main: slashed(path.posix.relative(FOLDER, main)).replace(/^(?!\.)/, './'), on: day, fried: at.lock.version });
  await fs.mkdir(path.join(at.app, FOLDER), { recursive: true }); await fs.writeFile(path.join(at.app, file), made);
  const says = front.says(set) || 'nothing changed';
  at.book[word] = { of, kind: 'settings', file, beside: main, version: at.lock.version, commit: at.lock.commit ?? null, main: at.lock.files[of], made: hash(made), title, set, changes: [...(was?.changes ?? []), { on: day, why: `${why ? `${why} ` : ''}Set on the front: ${says}.` }] };
  await save(at, at.book);
  return { name: word, file, main, says, again: !!was };
}

/** Writes down why a copy was changed. */
export async function why(appDir, name, line, { now = new Date() } = {}) {
  const at = await open(appDir), c = entry(at, name);
  if (!String(line ?? '').trim()) throw new Error('say why in a few words');
  c.changes.push({ on: now.toISOString().slice(0, 10), why: String(line).trim() });
  await save(at, at.book);
  return c;
}

/** Every changed copy: what it is of, how much was changed, why, and whether the app's fried has gone on without it. */
export async function list(appDir, { friedRoot = defaultRoot } = {}) {
  const at = await open(appDir), out = [];
  for (const [name, c] of Object.entries(at.book)) {
    const row = { name, of: c.of, kind: c.kind, file: c.file, version: c.version, changes: c.changes, behind: at.lock.files[c.of] !== c.main ? at.lock.version : null, clash: !!c.clash, missing: false, differ: null, problem: null };
    const mine = await textAt(path.join(at.app, c.file));
    if (mine === null) row.missing = true;
    else if (c.kind === 'copy') {
      try { row.differ = await differ(moved(await wasText(friedRoot, c), path.posix.dirname(c.beside), path.posix.dirname(c.file)), mine); } catch (e) { row.problem = e.message; }
    }
    out.push(row);
  }
  return out;
}

/**
 * Brings changed copies to the fried the app has now. `state` of each: "same" (nothing to do), "joined", "clash" (both changed the
 * same lines: the copy stays as it was, and custom/<name>.js.clash holds both), "failed" (the app's test fails with it: put back).
 * A .clash in which the choice was made, no marks left, is taken at the next update.
 */
export async function update(appDir, only = null, { friedRoot = defaultRoot, runTest = runCommand, noTest = false } = {}) {
  const at = await open(appDir), out = [];
  if (only) entry(at, only);
  for (const [name, c] of Object.entries(at.book)) {
    if (only && name !== only) continue;
    const digest = at.lock.files[c.of], file = path.join(at.app, c.file), side = `${file}.clash`, from = c.version;
    const say = (state, more) => out.push({ name, state, from, to: at.lock.version, file: c.file, ...more });
    try {
      if (!digest) throw new Error(`${c.of} is no longer among the files that fried-sync copies here`);
      const mine = await textAt(file);
      if (mine === null) throw new Error(`there is no ${c.file}`);
      if (digest === c.main) {
        // The same file in a newer fried: only the version is another one.
        if (c.version !== at.lock.version || c.commit !== at.lock.commit) { c.version = at.lock.version; c.commit = at.lock.commit ?? null; await save(at, at.book); }
        say('same'); continue;
      }
      let text = mine;
      if (c.kind === 'copy') {
        const now = await textAt(path.join(at.app, c.beside));
        if (now === null) throw new Error(`there is no ${c.beside}`);
        if (!isIt(now, digest)) throw new Error(`${c.beside} was changed here: it should be fried's own (fried-sync --overwrite puts it back)`);
        const half = c.clash ? await textAt(side) : null;
        if (half !== null && c.clash.main === digest && !MARK.test(half)) {
          if (hash(mine) !== c.clash.mine) throw new Error(`${c.file} was changed after ${c.file}.clash was begun, and taking that would lose it. Put the change in there too, or delete it to start over`);
          text = half;
        } else if (half !== null && hash(half) !== c.clash.text) {
          throw new Error(c.clash.main === digest ? `${c.file}.clash still has marks in it: choose at each, take the marks out, and update again` : `fried has gone on since ${c.file}.clash was begun. Delete that file to start over`);
        } else {
          const here = path.posix.dirname(c.file), old = path.posix.dirname(c.beside);
          const joined = await join(mine, moved(await wasText(friedRoot, c), old, here), moved(now, old, here), c.version, at.lock.version);
          if (joined.clashes) {
            await fs.writeFile(side, joined.text);
            c.clash = { version: at.lock.version, main: digest, text: hash(joined.text), mine: hash(mine) };
            await save(at, at.book); say('clash', { clashes: joined.clashes, side: `${c.file}.clash` }); continue;
          }
          text = joined.text;
        }
      }
      await fs.writeFile(file, text);
      if (!noTest && at.spec?.test) {
        const result = await runTest(at.spec.test, at.app);
        if (result.code !== 0) { await fs.writeFile(file, mine); say('failed', { code: result.code }); continue; }
      }
      c.version = at.lock.version; c.commit = at.lock.commit ?? null; c.main = digest;
      if (c.clash) { delete c.clash; await fs.rm(side, { force: true }); }
      await save(at, at.book); say('joined');
    } catch (e) { say('stopped', { problem: e.message }); }
  }
  return out;
}

const USAGE = `Usage: node tooling/fried-custom.mjs <what> <app> ...
  make <app> <the app's copy of a file> <name> ["why"] [--cover]
               begins custom/<name>.js from it; --cover: only "export * from", for putting one thing in place of the main one's
  why <app> <name> "why"     writes down a change
  list <app>                 every changed copy, what was changed and why
  settings <app> <the line an engine's front copies, or a file that holds it> [name] ["why"]
               makes custom/<name>.js of it: import that in place of the engine, and it begins as set
  update <app> [name] [--no-test]
               after a sync: joins fried's own changes to them, and runs the app's test`;

async function main() {
  const args = process.argv.slice(2), flags = args.filter(a => a.startsWith('--')), [what, app, ...rest] = args.filter(a => !a.startsWith('--'));
  const allowed = { make: ['--cover'], why: [], list: [], settings: [], update: ['--no-test'] }, count = { make: [2, 3], why: [2, 2], list: [0, 0], settings: [1, 3], update: [0, 1] };
  if (!Object.hasOwn(allowed, what ?? '') || !app || flags.some(f => !allowed[what].includes(f)) || rest.length < count[what][0] || rest.length > count[what][1]) { console.error(USAGE); process.exitCode = 2; return; }
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (what === 'make') {
    // (A path as the shell completes it, from here, or one from the app's folder.)
    const here = path.resolve(rest[0]), file = await textAt(here) !== null ? here : rest[0];
    const made = await make(app, file, rest[1], { cover: flags.includes('--cover'), why: rest[2] });
    console.log(`made ${made.file}: import it in place of ${made.main} where you want it`);
    if (made.changed) console.log(`${made.main} had been changed here, and those changes are in the copy now. Once nothing needs them there, fried-sync --overwrite puts fried's own back.`);
  } else if (what === 'why') { await why(app, rest[0], rest[1]); console.log('written down'); }
  else if (what === 'settings') {
    const text = rest[0].trim().startsWith('{') ? rest[0] : await textAt(path.resolve(rest[0])); if (text === null) throw new Error(`there is no ${rest[0]}`);
    const made = await settings(app, text, { name: rest[1], why: rest[2] });
    console.log(`${made.again ? 'renewed' : 'made'} ${made.file}: ${made.says}. Import it in place of ${made.main} where you want it`);
  } else if (what === 'list') {
    const rows = await list(app);
    if (!rows.length) console.log('no changed copies');
    for (const r of rows) {
      const size = r.missing ? `${r.file} is missing` : r.problem ? r.problem : r.kind === 'cover' ? 'a cover' : r.kind === 'settings' ? 'set on its front' : r.differ.places ? `changed in ${plural(r.differ.places, 'place')}, +${r.differ.added} -${r.differ.gone} lines` : 'not changed yet';
      console.log(`${r.name}: ${r.of} ${r.version}, ${size}${r.behind ? `. The app has fried ${r.behind}: ${r.clash ? `choose in ${r.file}.clash, then update` : 'update joins them'}` : ''}`);
      for (const c of r.changes) console.log(`  ${c.on}  ${c.why}`);
      if (!r.changes.length && !r.missing) console.log('  nobody has written down why');
    }
  } else {
    const rows = await update(app, rest[0] ?? null, { noTest: flags.includes('--no-test') });
    if (!rows.length) console.log('no changed copies');
    for (const r of rows) {
      console.log(`${r.name}: ${{ same: `nothing to do, fried ${r.to} has the same file`, joined: `now on fried ${r.to}, with your changes`, failed: `stays on ${r.from}: the app's test fails with the two joined (exit code ${r.code})`,
        clash: `stays on ${r.from}, as it was. Both changed the same lines in ${plural(r.clashes, 'place')}: choose in ${r.side}, take the marks out, and update again`, stopped: `stays on ${r.from}: ${r.problem}` }[r.state]}`);
      if (['failed', 'clash', 'stopped'].includes(r.state)) process.exitCode = 1;
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main().catch(e => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
