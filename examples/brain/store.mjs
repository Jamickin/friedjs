// The brain kept in one append-only file (JSONL): every write is one more
// line, the last line for an id wins, and `compact()` rewrites the file with
// one line a record. More than one process may use the same file (the
// page's server and a session's MCP server): each calls `refresh()` before
// it reads or writes, which reads the file again when another process has
// added to it. Node only.
//
//   import { openBrainFile } from "./store.mjs";
//   const { brain } = openBrainFile("data/brain.jsonl");
//   brain.handoff("friedjs", "Where it stands", "...");
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createBrain, readBrainLog, brainLine } from "../../addons/fried-brain.js";

/**
 * @param {string} file the log's path; made, with its folder, on the first write
 * @param {{ now?: () => number, source?: string }} [options]
 */
export function openBrainFile(file, options = {}) {
  const brain = createBrain({ ...options, name: "fried-brain-file" });
  let bad = 0, lines = 0, seen = "";
  const mark = () => { try { const st = statSync(file); return st.size + ":" + st.mtimeMs; } catch { return ""; } };
  const read = () => {
    if (!existsSync(file)) return;
    const back = readBrainLog(readFileSync(file, "utf8"));
    bad = back.bad; lines = back.lines;
    brain.load(back);
    seen = mark();
  };
  read();
  brain.onWrite(({ record }) => {
    mkdirSync(dirname(file), { recursive: true });
    const before = mark();
    appendFileSync(file, brainLine(record) + "\n");
    lines++;
    // Only skip the next read when nobody else wrote in between.
    if (before === seen) seen = mark();
  });
  return {
    brain,
    file,
    /** Lines in the file that could not be read when it was opened (a write cut short). */
    bad,
    /** How many lines the file has now. */
    get lines() { return lines; },
    /** Read the file again if another process has changed it since. Returns true when it did. */
    refresh() {
      if (mark() === seen) return false;
      read();
      return true;
    },
    /** Rewrite the file as one line a record, through a .tmp file so a crash never leaves half of it. */
    compact() {
      if (mark() !== seen) read();
      const before = lines, text = brain.toJSONL();
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + ".tmp", text);
      renameSync(file + ".tmp", file);
      lines = text.split("\n").filter(Boolean).length;
      seen = mark();
      return { before, after: lines };
    },
  };
}
