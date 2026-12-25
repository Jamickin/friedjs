// fried-score: server-side state for a single Node process.
//
// One JSON file of state (score.json, written atomically through a .tmp
// rename, debounced) plus an append-only event log (events.jsonl), an
// in-memory ring buffer of recent events, subscribers, and per-item text
// logs (logs/<id>.log). Only the owning process writes these files, so
// there are no locks. Node built-ins only, no dependencies.
//
// Extracted from Orchestra's composer/store.mjs, behaviour unchanged:
//   createScore(stateDir) === createStore(stateDir).
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

const defaultState = () => ({ agents: {}, plans: {}, tasks: {}, asks: {}, notes: [], orders: [], seq: 0 });

// The last `count` lines of a file, read from its end: a log is kept for good, and one of 500 MB can't be read whole.
function lastLines(file, count) {
  const fd = openSync(file, "r");
  try {
    let at = fstatSync(fd).size, breaks = 0;
    const parts = [];
    while (at > 0 && breaks <= count) {
      const part = Buffer.alloc(Math.min(at, 1 << 20));
      at -= part.length;
      readSync(fd, part, 0, part.length, at);
      for (let i = part.indexOf(10); i >= 0; i = part.indexOf(10, i + 1)) breaks++;
      parts.unshift(part);
    }
    const text = Buffer.concat(parts).toString("utf8"), ends = text.endsWith("\n");
    return { ends: ends || !text, lines: text ? (ends ? text.slice(0, -1) : text).split("\n").slice(-count) : [] };
  } finally { closeSync(fd); }
}

// options: a state directory string, or
// { dir, scoreFile, eventsFile, logsDir, ringSize, debounceMs, skipLogTypes, initialState }.
export function createScore(options) {
  const opts = typeof options === "string" ? { dir: options } : { ...options };
  if (!opts.dir) throw new Error("createScore: a state directory is required");
  const dir = opts.dir;
  const ringSize = opts.ringSize ?? 3000;
  const debounceMs = opts.debounceMs ?? 150;
  const skipLogTypes = opts.skipLogTypes ?? ["log"];
  const initialState = opts.initialState ?? defaultState;
  const logsDir = join(dir, opts.logsDir ?? "logs");

  mkdirSync(logsDir, { recursive: true });
  const scoreFile = join(dir, opts.scoreFile ?? "score.json");
  const eventsFile = join(dir, opts.eventsFile ?? "events.jsonl");

  let state;
  if (existsSync(scoreFile)) {
    try {
      state = JSON.parse(readFileSync(scoreFile, "utf8"));
      if (!state || typeof state !== "object") throw new Error("it holds no object");
    } catch (e) {
      throw new Error(`createScore: ${scoreFile} can't be read (${e.message}). Nothing was changed. Mend it, or move it away to start with an empty state (the events in ${eventsFile} are kept)${existsSync(scoreFile + ".tmp") ? `; ${scoreFile}.tmp may hold a newer copy` : ""}.`);
    }
  } else state = initialState();
  state.seq ??= 0;

  // Reload the newest events; a truncated tail line never crashes startup.
  const ring = [];
  if (existsSync(eventsFile)) {
    const { lines, ends } = lastLines(eventsFile, ringSize);
    for (const l of lines) {
      try { ring.push(JSON.parse(l)); } catch {}
    }
    // Finish a line cut short by a crash, or the next event joins onto it and both are lost.
    if (!ends) appendFileSync(eventsFile, "\n");
  }
  // Events are written at once and the state a moment later, so after a crash
  // the log can be ahead: never give a number out twice.
  for (const e of ring) if (e.seq > (state.seq ?? 0)) state.seq = e.seq;

  const listeners = new Set();
  let timer = null;

  // Two processes on one folder give the same numbers out twice, and each save undoes the other's. Seen by the file
  // having changed since this one last wrote or read it.
  const stamp = () => { try { const f = statSync(scoreFile); return `${f.ino} ${f.mtimeMs} ${f.size}`; } catch { return ""; } };
  let seen = stamp(), told = false;

  // At most debounceMs after the first change, however many follow (waiting
  // for a pause meant a busy agent's state was never saved). A save that
  // fails (the file held open by something else) is said and tried again.
  function save() {
    timer ??= setTimeout(() => {
      timer = null;
      try { flush(); } catch (e) {
        console.error(`fried-score: ${scoreFile} was not saved, trying again: ${e.message}`);
        timer ??= setTimeout(() => { timer = null; save(); }, 1000);
        timer.unref?.();
      }
    }, debounceMs);
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!told && stamp() !== seen) {
      told = true;
      console.error(`fried-score: ${scoreFile} was changed by something else since this process last wrote it, and is now written over. One process may use a state folder: is another copy running?`);
    }
    const tmp = scoreFile + ".tmp";
    writeFileSync(tmp, JSON.stringify(state, null, 2));
    renameSync(tmp, scoreFile);
    seen = stamp();
  }

  // skipLogTypes (default 'log') stay in the ring and reach subscribers,
  // but are not written to events.jsonl.
  function emit(type, text, extra = {}) {
    let ev = { seq: state.seq + 1, at: new Date().toISOString(), type, text, ...extra };
    // (First: an event that can't be JSON would otherwise stay in the ring and break every stream opened after it.)
    let line;
    try { line = JSON.stringify(ev); } catch (e) {
      if (!skipLogTypes.includes(type)) throw e;
      console.error(`fried-score: a "${type}" event is kept without its extra data, which can't be JSON:`, e.message);
      ev = { seq: ev.seq, at: ev.at, type, text: String(text) };
    }
    state.seq++;
    ring.push(ev);
    if (ring.length > ringSize) ring.shift();
    if (!skipLogTypes.includes(type)) appendFileSync(eventsFile, line + "\n");
    save();
    // (It has happened and is written down: one listener's slip is not the emitter's, nor the other listeners'.)
    for (const fn of listeners) try { fn(ev); } catch (e) { console.error("fried-score: a subscriber failed:", e); }
    return ev;
  }

  // (A task's name is one file's name, never a path to another folder.)
  const logName = (taskId) => join(logsDir, String(taskId).replace(/[\\/]/g, "_") + ".log");

  function taskLog(taskId, line) {
    appendFileSync(logName(taskId), line + "\n");
  }

  function readTaskLog(taskId, tail = 200) {
    const f = logName(taskId);
    if (!existsSync(f)) return "";
    const { lines, ends } = lastLines(f, tail);
    return (ends && lines.length ? [...lines, ""].slice(-tail) : lines).join("\n");
  }

  return {
    get state() { return state; },
    set state(next) { state = next; state.seq ??= 0; }, // (or the new object would never be saved)
    save,
    flush,
    emit,
    taskLog,
    readTaskLog,
    since: (seq) => ring.filter((e) => e.seq > seq),
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  };
}

// "plan" -> "plan-<base36 time><4 hex>". Never the same one twice from one process: a list imported in one go asks
// for hundreds in a millisecond, and 4 hex digits alone would repeat.
let idTime = 0;
const idsNow = new Set();
export function id(prefix) {
  const now = Date.now();
  if (now !== idTime) { idTime = now; idsNow.clear(); }
  let end;
  do end = randomBytes(2).toString("hex"); while (idsNow.has(end));
  idsNow.add(end);
  return prefix + "-" + now.toString(36) + end;
}

// A hex token, 48 chars by default.
export function token(bytes = 24) {
  return randomBytes(bytes).toString("hex");
}
