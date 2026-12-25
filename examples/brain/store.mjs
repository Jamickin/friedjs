// The brain kept in one append-only file (JSONL): every write is one more
// line, the last line for an id wins, and `compact()` rewrites the file with
// one line a record. More than one process may use the same file (the
// page's server and a session's MCP server). Reading needs nothing: each
// calls `refresh()` first, which reads what another process has added since
// (only that: a long log isn't read from the start for one new line). Writing takes turns: every write holds a lock file
// (brain.jsonl.lock), reads what others wrote before it, and only then adds
// its lines. Node only.
//
//   import { openBrainFile } from "./store.mjs";
//   const { brain } = openBrainFile("data/brain.jsonl");
//   brain.handoff("friedjs", "Where it stands", "...");
import { appendFileSync, closeSync, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { hostname } from "node:os";
import { randomBytes } from "node:crypto";
import { createBrain, readBrainLog, brainLine } from "../../addons/fried-brain.js";

const STALE_MS = 30_000; // a turn takes milliseconds; a lock this old was left behind
const WAIT_MS = 10_000;
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const drop = (path) => { try { unlinkSync(path); } catch {} };
// What Windows says for a moment while another process has the file open.
const heldOnWindows = (e) => process.platform === "win32" && ["EPERM", "EACCES", "EBUSY"].includes(e?.code);

/**
 * One process at a time: `lock.hold(fn)` runs fn while the lock file is ours.
 * A lock whose process has gone (a crash), or that is older than half a
 * minute, was left behind and is taken over.
 * @param {string} path
 * @param {{ waitMs?: number, staleMs?: number }} [options]
 */
export function fileLock(path, { waitMs = WAIT_MS, staleMs = STALE_MS } = {}) {
  const mine = randomBytes(8).toString("hex");
  const text = () => { try { return readFileSync(path, "utf8"); } catch { return null; } };
  const isMine = () => (text() || "").includes(mine);
  function leftBehind() {
    let age;
    try { age = Math.abs(Date.now() - statSync(path).mtimeMs); } catch { return false; }
    if (age > staleMs) return true;
    let by = null;
    try { by = JSON.parse(text() || ""); } catch {}
    if (!by || by.host !== hostname() || !(by.pid > 0)) return false;
    try { process.kill(by.pid, 0); return false; } catch (e) { return e.code === "ESRCH"; }
  }
  // Two that wait must not both clear it away: the second would take the
  // first one's new lock. So clearing has a lock of its own.
  function clearAway() {
    const turn = path + ".clearing";
    try { closeSync(openSync(turn, "wx")); } catch {
      try { if (Math.abs(Date.now() - statSync(turn).mtimeMs) > staleMs) drop(turn); } catch {}
      return;
    }
    try { if (leftBehind()) drop(path); } finally { drop(turn); }
  }
  function take() {
    const until = Date.now() + waitMs;
    for (;;) {
      try {
        writeFileSync(path, JSON.stringify({ pid: process.pid, host: hostname(), at: new Date().toISOString(), key: mine }), { flag: "wx" });
        return;
      } catch (e) { if (e.code !== "EEXIST" && !heldOnWindows(e)) throw e; }
      if (leftBehind()) clearAway();
      if (Date.now() > until) throw new Error(`the brain file is busy: another process has held ${path} for ${Math.round(waitMs / 1000)} seconds. Nothing was written; try again.`);
      pause(2 + Math.random() * 8);
    }
  }
  return {
    isMine,
    hold(fn) {
      take();
      try { return fn(); } finally { if (isMine()) drop(path); }
    },
  };
}

/**
 * @param {string} file the log's path; made, with its folder, on the first write
 * @param {{ now?: () => number, source?: string, waitMs?: number, staleMs?: number }} [options]
 *   `waitMs`: how long a write waits for its turn before it gives up (10 seconds)
 */
export function openBrainFile(file, options = {}) {
  let lines = 0, seen = "", depth = 0;
  // How far the file has been read: its size, the last bytes before that (to
  // tell a file that has grown from one that was written anew), bad lines.
  let had = { ino: 0, size: 0, end: Buffer.alloc(0) };
  /** @type {string[]} */
  let badLines = [];
  /** @type {string[]} */
  let fresh = [];
  const lock = fileLock(file + ".lock", options);
  const brain = createBrain({ now: options.now, source: options.source, name: "fried-brain-file", around: write });

  const mark = () => { try { const st = statSync(file); return [st.ino, st.size, st.mtimeMs].join(":"); } catch { return ""; } };
  const read = () => {
    // The mark first: what is written while the file is being read shows up
    // as a change next time, instead of being missed.
    const now = mark();
    if (!now) return;
    const bytes = readFileSync(file);
    take(readBrainLog(bytes.toString("utf8")), bytes, 0, now);
    seen = now;
  };
  const END = 256;
  function take(back, bytes, from, now) {
    lines = back.lines; badLines = back.badLines;
    brain.load(back);
    // (`bytes` starts at `from`, which is where the last read ended, less those last bytes.)
    had = { ino: Number(now.split(":")[0]), size: from + bytes.length, end: Buffer.from(bytes.subarray(-END)) };
  }
  // Only what was added at the end, when that is all that happened: the same
  // file, longer, with what was read before still in front of it.
  function readOn() {
    const now = mark(), [ino, size] = now.split(":").map(Number);
    if (!now || ino !== had.ino || size <= had.size || !had.end.length || had.end[had.end.length - 1] !== 10) return false;
    const from = had.size - had.end.length, bytes = Buffer.alloc(size - from), fd = openSync(file, "r");
    try { if (readSync(fd, bytes, 0, bytes.length, from) !== bytes.length) return false; } finally { closeSync(fd); }
    if (!bytes.subarray(0, had.end.length).equals(had.end)) return false;
    const text = bytes.subarray(had.end.length).toString("utf8");
    take(readBrainLog(text, { projects: brain.projectList, entries: brain.entries, badLines, lines }), bytes, from, now);
    seen = now;
    return true;
  }
  const refresh = () => { if (mark() === seen) return false; if (!readOn()) read(); return true; };

  // Adds lines at the end, on a line of their own even when the last write
  // was cut short (a crash, the power) and left half a line there.
  function append(added) {
    let before = 0, whole = true;
    if (existsSync(file)) {
      const fd = openSync(file, "r");
      try {
        before = fstatSync(fd).size;
        const end = Buffer.alloc(1);
        if (before > 0) { readSync(fd, end, 0, 1, before - 1); whole = end[0] === 10; }
      } finally { closeSync(fd); }
    }
    const text = Buffer.from((whole ? "" : "\n") + added.join("\n") + "\n");
    appendFileSync(file, text);
    lines += added.length;
    // Only skip the next read when nothing else was written in between.
    const now = mark(), [ino, size] = now.split(":").map(Number);
    if (size === before + text.length) { seen = now; had = { ino, size, end: Buffer.from(Buffer.concat([ino === had.ino && had.size === before ? had.end : Buffer.alloc(0), text]).subarray(-END)) }; }
  }

  // One turn at the file: lock, read what others wrote, run the write, add
  // its lines in one go. When anything fails nothing is added, and the brain
  // in memory goes back to what it was.
  function write(fn) {
    if (depth) return fn();
    mkdirSync(dirname(file), { recursive: true });
    return lock.hold(() => {
      refresh();
      const was = { projects: brain.projectList, entries: brain.entries };
      depth++; fresh = [];
      try {
        const out = fn();
        if (fresh.length) {
          if (!lock.isMine()) throw new Error("this write took too long and another process took its turn; nothing was written, try again");
          // (The file has gone since it was read: what it held is all here, and goes back with this.)
          append(!existsSync(file) && was.entries.length + was.projects.length ? brain.toJSONL().trimEnd().split("\n") : fresh);
        }
        return out;
      } catch (e) {
        brain.load(was);
        if (fresh.length) seen = "?"; // some of it may have reached the file: read it again
        throw e;
      } finally { depth--; fresh = []; }
    });
  }
  brain.onWrite(({ record }) => { fresh.push(brainLine(record)); });
  read();

  return {
    brain,
    file,
    /** Lines in the file that could not be read (a write cut short), and were skipped. */
    get bad() { return badLines.length; },
    /** How many lines the file has now. */
    get lines() { return lines; },
    /** Read the file again if another process has changed it since. Returns true when it did. */
    refresh,
    /** Run several reads and writes as one turn: no other process writes in between, and they reach the file together or not at all. */
    write: /** @type {<T>(fn: () => T) => T} */ (write),
    /**
     * Rewrite the file as one line a record. Lines that can't be read are
     * moved to a file beside it (.unreadable), not thrown away. The new file
     * is written whole under another name first, so a crash never leaves half.
     */
    compact() {
      return write(() => {
        read(); // all of it, under the lock: whatever anyone wrote is in it
        const before = lines, text = brain.toJSONL();
        if (badLines.length) appendFileSync(file + ".unreadable", badLines.join("\n") + "\n");
        const at = existsSync(file) ? realpathSync(file) : file;
        const fd = openSync(at + ".tmp", "w", existsSync(at) ? statSync(at).mode : 0o666);
        try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
        if (!lock.isMine()) { drop(at + ".tmp"); throw new Error("another process took its turn at the brain file; it was left as it was, try again"); }
        for (let tries = 0; ; tries++) {
          try { renameSync(at + ".tmp", at); break; } catch (e) { if (!heldOnWindows(e) || tries > 50) { drop(at + ".tmp"); throw e; } pause(20); }
        }
        lines = text.split("\n").filter(Boolean).length; badLines = [];
        seen = mark();
        had = { ino: Number(seen.split(":")[0]), size: Buffer.byteLength(text), end: Buffer.from(text).subarray(-END) };
        return { before, after: lines };
      });
    },
  };
}
