// fried-brain: a work log across projects that an AI session can read back
// in a few thousand characters instead of re-reading a codebase.
//
// Projects, and entries of five kinds: a session (one piece of work done, the
// work log), a handoff (where a project stands, for whoever picks it up
// next), a task (open, doing, done or dropped), a decision (why something is
// the way it is, a gotcha) and a note. Reads are synchronous and come from
// memory (fried-db collections, so a fried UI re-renders on every change);
// every write is also passed to `onWrite` listeners as the whole new record,
// which is all an append-only log needs (`brainLine`, `readBrainLog`).
//
// No Node or browser imports beyond fried-db: in a browser the collections
// persist to IndexedDB after `init()`; in Node they stay in memory and a
// listener appends each record to a JSONL file (examples/brain/store.mjs).
import { createDatabase } from "./fried-db.js";

export const BRAIN_TYPES = ["session", "handoff", "task", "decision", "note"];
const TASK_STATUSES = ["open", "doing", "done", "dropped"];
const PREFIX = { session: "s", handoff: "h", task: "t", decision: "d", note: "n" };
const EDITABLE = ["title", "body", "tags", "status", "project"];
const STOP = new Set(["a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "is", "it", "of", "on", "or", "the", "to", "was", "with"]);

/** An entry id: the type's letter, the time in base 36 and four random characters. */
export function brainId(type, now = Date.now()) {
  const p = PREFIX[type];
  if (!p) throw new TypeError(`fried-brain: unknown type "${type}" (one of ${BRAIN_TYPES.join(", ")})`);
  return `${p}-${now.toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, "0")}`;
}

/** About how many tokens a text costs a model: a quarter of its characters, rounded up. */
export const estimateTokens = (text) => Math.ceil(String(text || "").length / 4);

/** One record as one line of an append-only log (no newline at the end). */
export const brainLine = (record) => JSON.stringify(record);

/**
 * Read an append-only log back: the last line for each id wins, a line
 * `{ id, removed: true }` takes the record away, and a line that is not JSON
 * (a write cut short) is counted in `bad`, kept as it stands in `badLines`,
 * and skipped.
 * @param {string} text
 * @returns {{ projects: any[], entries: any[], bad: number, badLines: string[], lines: number }}
 */
export function readBrainLog(text) {
  const projects = new Map(), entries = new Map();
  const badLines = [];
  let lines = 0;
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    lines++;
    let r;
    try { r = JSON.parse(line); } catch { badLines.push(line); continue; }
    if (!r || typeof r !== "object" || typeof r.id !== "string") { badLines.push(line); continue; }
    const into = r.kind === "project" ? projects : entries;
    if (r.removed) { into.delete(r.id); continue; }
    if (r.kind !== "project" && !BRAIN_TYPES.includes(r.type)) { badLines.push(line); continue; }
    into.set(r.id, r);
  }
  return { projects: [...projects.values()], entries: [...entries.values()], bad: badLines.length, badLines, lines };
}

/**
 * What is wrong with a record that came from elsewhere, in a few words, or
 * "" when nothing is. `merge` refuses the whole lot when one record has
 * something wrong with it.
 */
export function brainProblem(record) {
  const r = record;
  if (!r || typeof r !== "object" || Array.isArray(r)) return "not a record";
  if (typeof r.id !== "string" || !r.id.trim()) return "no id";
  if (r.kind === "project") return "";
  if (!BRAIN_TYPES.includes(r.type)) return `unknown type "${r.type}"`;
  if (typeof r.title !== "string" || !r.title.trim()) return "no title";
  if (typeof r.project !== "string" || !slugify(r.project)) return "no project";
  return "";
}

const SLUG_MAX = 48;
// Letters that carry an accent, without it (é is e), whichever way the accent
// was typed; the marks other scripts write with (Hindi's vowels) stay.
const unaccent = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
const plain = (text) => unaccent(String(text || "").toLowerCase());
// Six characters that differ for two texts (FNV-1a, base 36).
function shortHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(6, "0").slice(-6);
}

/**
 * A project's slug: its letters and digits, lower case and without accents,
 * joined by single hyphens. One longer than 48 characters is cut and ends in
 * a short hash of all of it, so two long folder names stay two slugs.
 */
export function slugify(text) {
  const parts = unaccent(String(text || "").normalize("NFKC").toLowerCase()).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) || [];
  const whole = parts.join("-"), chars = [...whole];
  if (chars.length <= SLUG_MAX) return whole;
  return chars.slice(0, SLUG_MAX - 7).join("").replace(/-+$/, "") + "-" + shortHash(whole);
}

// The slugs made before 0.29: a to z and digits only, cut at 48 with nothing
// to tell two apart. Projects saved then keep the ids they have.
const oldSlugWhole = (text) => String(text || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// A folder (C:\Users\me\barter, /home/me/barter, Documents/GitHub/barter)
// rather than a name that happens to have a slash in it (AC/DC).
const isFolder = (text) => /^([a-z]:[\\/]|[\\/~])/i.test(text) || (text.match(/[\\/]/g) || []).length > 1;
const lastFolder = (text) => { const parts = text.split(/[\\/]+/).filter((p) => p && p !== "~"); return parts[parts.length - 1] || text; };
/** What to call a project on a page: its name, or the last folder of a name that is a whole path. */
export function projectTitle(project) {
  const name = String(project?.name || project?.id || "");
  return isFolder(name) ? lastFolder(name) : name;
}

const list = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : String(v).split(","))
  .map((s) => String(s).trim()).filter(Boolean);
const tagList = (v) => [...new Set(list(v).map((t) => t.toLowerCase().normalize("NFC")))];
const day = (iso) => String(iso || "").slice(0, 10);
// The first n characters, without half an emoji at the end.
const first = (s, n) => s.slice(0, Math.max(0, n)).replace(/[\ud800-\udbff]$/, "");
const oneLine = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? first(t, n - 1).trimEnd() + "…" : t; };
// When a record came into this brain: a merged one's own times are from elsewhere.
const cameIn = (r) => r.taken || r.updated || r.ts || "";
const time = (iso) => { const t = Date.parse(iso); return Number.isNaN(t) ? 0 : t; };
const size = (n, usual, least) => { const v = Math.floor(Number(n ?? usual)); return Math.max(least, Number.isFinite(v) ? v : usual); };
const byNewest = (a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : a.id < b.id ? 1 : -1);

// Words of a text, lower case and without accents; letters, digits and marks
// of any script.
// A joined word ("fried-db", "0.26.0") counts whole and as each of its parts.
const words = (text) => {
  const out = [];
  for (const w of plain(text).match(/[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}_.-]*[\p{L}\p{N}\p{M}])?/gu) || []) {
    out.push(w);
    if (/[_.-]/.test(w)) for (const part of w.split(/[_.-]+/)) if (part) out.push(part);
  }
  return out;
};
// A rough stem, so "handoffs" finds "handoff" and "decided" finds "decide".
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);

/**
 * Split a query into terms: quoted phrases stay whole, and short common
 * words are dropped unless they are all there is.
 */
function terms(query) {
  const out = [];
  const rest = String(query || "").replace(/"([^"]+)"/g, (_, p) => { const t = plain(p).trim(); if (t) out.push({ phrase: t }); return " "; });
  const ws = words(rest);
  const kept = ws.filter((w) => !STOP.has(w));
  for (const w of (kept.length ? kept : ws)) out.push({ word: stem(w) });
  return out;
}

// How many times a term occurs in a text: a phrase as a substring, a word as
// the start of a word (stemmed both ways).
function hits(term, text, ws) {
  if (term.phrase) {
    let n = 0, i = 0;
    const low = plain(text);
    while ((i = low.indexOf(term.phrase, i)) !== -1) { n++; i += term.phrase.length; }
    return n;
  }
  let n = 0;
  for (const w of ws) if (w.startsWith(term.word) || stem(w) === term.word) n++;
  return n;
}

function snippetOf(entry, ts) {
  const text = String(entry.body || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const low = plain(text);
  let at = -1;
  for (const t of ts) {
    const i = low.indexOf(t.phrase || t.word);
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at === -1) return oneLine(text, 160);
  const from = Math.max(0, at - 60);
  const cut = text.slice(from, from + 160);
  return (from > 0 ? "…" : "") + cut.trim() + (from + 160 < text.length ? "…" : "");
}

/**
 * Creates a brain.
 * @param {{ db?: any, name?: string, now?: () => number, source?: string, around?: <T>(write: () => T) => T }} [options]
 *   `db`: a fried-db database with `projects` and `entries` collections (one
 *   is made, named `name`, when left out); `now`: the clock, for tests;
 *   `source`: written on entries that don't say where they came from;
 *   `around`: every write runs inside it, so a store that shares its file
 *   can take a lock and read what others wrote first (examples/brain/store.mjs).
 */
export function createBrain(options = {}) {
  const db = options.db || createDatabase(options.name || "fried-brain", ["projects", "entries"]);
  const P = db.collections.projects, E = db.collections.entries;
  if (!P || !E) throw new TypeError("fried-brain: the database needs `projects` and `entries` collections");
  const clock = options.now || (() => Date.now());
  const defaultSource = options.source || "fried-brain";
  const around = options.around || ((write) => write());
  const listeners = new Set();
  let last = 0;

  // Times only move forward within one brain, so `changesSince` never misses
  // two writes in the same millisecond.
  const stamp = () => { let t = clock(); if (t <= last) t = last + 1; last = t; return new Date(t).toISOString(); };
  // The times of a change: later than what it changes, even when that came from a clock ahead of this one.
  const changedNow = (old) => {
    const now = stamp(), after = time(old?.updated) + 1;
    return after > Date.parse(now) ? { updated: new Date(after).toISOString(), taken: now } : { updated: now };
  };
  const tell = (kind, record) => { for (const fn of listeners) fn({ kind, record }); };
  const save = (col, kind, record) => { col.put(record); tell(kind, kind === "project" ? { kind: "project", ...record } : record); return record; };

  function findNow(ref) {
    if (ref == null || ref === "") return null;
    const raw = String(ref).trim(), slug = slugify(raw), low = raw.toLowerCase();
    const all = P.value;
    const exact = all.find((p) => p.id === raw);
    if (exact || !slug) return exact || null;
    return all.find((p) => p.id === slug)
      || all.find((p) => slugify(p.name) === slug)
      || all.find((p) => (p.aliases || []).some((a) => a.toLowerCase() === low || slugify(a) === slug))
      || all.find((p) => slugify(projectTitle(p)) === slug)
      || null;
  }

  // A project saved under an old slug and given another name since: what it was
  // first called still finds it. A slug that was cut stands for any folder that
  // starts the same way, so there the folder and the project must share a word.
  function findOld(ref) {
    const raw = String(ref ?? "").trim(), whole = oldSlugWhole(raw), old = whole.slice(0, SLUG_MAX);
    if (!old || old === slugify(raw)) return null;
    const p = P.value.find((x) => x.id === old);
    if (!p || oldSlugWhole(p.name).slice(0, SLUG_MAX) === p.id) return null;
    if (whole.length <= SLUG_MAX) return p;
    const known = new Set([p.name, ...(p.aliases || [])].flatMap(words));
    return words(isFolder(raw) ? lastFolder(raw) : raw).some((w) => known.has(w)) ? p : null;
  }

  const findProject = (ref) => findNow(ref) || findOld(ref);

  /** The project a working folder belongs to: the one with the longest registered path the folder ends in or sits under. */
  function projectFor(cwd) {
    const tidy = (path) => "/" + String(path || "").normalize("NFC").toLowerCase().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    const dir = tidy(cwd) + "/";
    let best = null, len = 0;
    for (const p of P.value) for (const raw of p.paths || []) {
      const path = tidy(raw);
      // (Whole folder names, wherever they stand: friedjs/examples/friedjs-demo is under friedjs.)
      if (path.length > 1 && path.length > len && dir.includes(path + "/")) { best = p; len = path.length; }
    }
    return best;
  }

  const lookUp = (ref) => findNow(ref) || projectFor(ref) || findOld(ref);

  /** Register a project, or change one: `name`, plus `aliases` and `paths` added to those it has. */
  function project(ref, fields = {}) {
    const found = findProject(ref);
    const slug = found ? found.id : slugify(ref), raw = String(ref).trim();
    if (!slug) throw new TypeError("fried-brain: a project needs a name with a letter or digit in it");
    const now = changedNow(found);
    const p = {
      id: slug,
      name: fields.name ? String(fields.name).trim() : found ? found.name : projectTitle({ name: raw }),
      aliases: [...new Set([...(found?.aliases || []), ...list(fields.aliases)])],
      paths: [...new Set([...(found?.paths || []), ...list(fields.paths)])],
      ts: found ? found.ts : now.updated,
      ...now,
    };
    return save(P, "project", p);
  }

  const projectOf = (ref) => {
    const p = lookUp(ref);
    return p ? p.id : project(ref).id;
  };

  /**
   * Add an entry: `{ type, project, title, body?, tags?, status?, source?, ts? }`.
   * An unknown project is registered on the way. A task starts open.
   */
  function add(fields) {
    const f = fields || {};
    if (!BRAIN_TYPES.includes(f.type)) throw new TypeError(`fried-brain: unknown type "${f.type}" (one of ${BRAIN_TYPES.join(", ")})`);
    const title = String(f.title || "").trim();
    if (!title) throw new TypeError("fried-brain: an entry needs a title");
    if (f.project == null || f.project === "") throw new TypeError("fried-brain: an entry needs a project");
    if (f.status != null && !TASK_STATUSES.includes(f.status)) throw new TypeError(`fried-brain: unknown status "${f.status}" (one of ${TASK_STATUSES.join(", ")})`);
    const now = stamp();
    const ts = f.ts ? new Date(f.ts).toISOString() : now;
    const e = {
      id: f.id || brainId(f.type, Date.parse(ts)),
      type: f.type,
      project: projectOf(f.project),
      title,
      body: String(f.body || "").trim(),
      tags: tagList(f.tags),
      source: f.source || defaultSource,
      ts,
      updated: now,
    };
    if (f.type === "task" || f.status) e.status = f.status || "open";
    return save(E, "entry", e);
  }

  /** One entry by id, or by the start of an id when only one entry's id starts that way. */
  function get(ref) {
    const id = String(ref || "").trim();
    if (!id) return null;
    const all = E.value;
    const exact = all.find((e) => e.id === id);
    if (exact) return exact;
    const starts = all.filter((e) => e.id.startsWith(id));
    if (starts.length > 1) throw new Error(`fried-brain: "${id}" starts ${starts.length} ids (${starts.slice(0, 4).map((e) => e.id).join(", ")}…); give more of it`);
    return starts[0] || null;
  }

  /** Change an entry's title, body, tags, status or project. Returns the new entry, or null when there is none with that id. */
  function update(ref, changes = {}) {
    const old = get(ref);
    if (!old) return null;
    const bad = Object.keys(changes).filter((k) => !EDITABLE.includes(k));
    if (bad.length) throw new TypeError(`fried-brain: can't change ${bad.join(", ")} (only ${EDITABLE.join(", ")})`);
    if (changes.status != null && !TASK_STATUSES.includes(changes.status)) throw new TypeError(`fried-brain: unknown status "${changes.status}" (one of ${TASK_STATUSES.join(", ")})`);
    if ("title" in changes && !String(changes.title || "").trim()) throw new TypeError("fried-brain: an entry needs a title");
    const e = { ...old };
    if ("title" in changes) e.title = String(changes.title).trim();
    if ("body" in changes) e.body = String(changes.body || "").trim();
    if ("tags" in changes) e.tags = tagList(changes.tags);
    if ("status" in changes) e.status = changes.status;
    if ("project" in changes) e.project = projectOf(changes.project);
    delete e.taken;
    return save(E, "entry", { ...e, ...changedNow(old) });
  }

  /** Take an entry away. Returns true when there was one. */
  function remove(ref) {
    const e = get(ref);
    if (!e) return false;
    E.remove(e.id);
    last = Math.max(last, clock());
    tell("entry", { id: e.id, removed: true });
    return true;
  }

  /** @param {any} e @param {{ project?: string, type?: string, status?: string, tag?: string, since?: string }} [filter] */
  function matches(e, { project: proj, type, status, tag, since } = {}) {
    if (proj) { const p = lookUp(proj); if (!p || e.project !== p.id) return false; }
    if (type && e.type !== type) return false;
    if (status === "active") { if (e.status !== "open" && e.status !== "doing") return false; }
    else if (status && e.status !== status) return false;
    if (tag && !(e.tags || []).includes(tagList([tag])[0])) return false;
    if (since && e.ts < new Date(since).toISOString()) return false;
    return true;
  }

  /** Entries, newest first, filtered by project, type, status (`active` = open or doing), tag or `since`. */
  function listEntries(filter = {}) {
    const limit = filter.limit ?? 50;
    return E.value.filter((e) => matches(e, filter)).sort(byNewest).slice(0, limit);
  }

  /**
   * Keywords across titles, tags and bodies. Every term must be found (a
   * phrase in "quotes" as written); when nothing has them all, entries with
   * at least half are given, marked `partial`. Title hits count most, then
   * tags, then the body; newer entries edge ahead of older ones.
   */
  function search(query, filter = {}) {
    const ts = terms(query);
    if (!ts.length) return [];
    const limit = filter.limit ?? 10;
    const nowMs = clock();
    const scored = [];
    for (const e of E.value) {
      if (!matches(e, filter)) continue;
      const tw = words(e.title), gw = (e.tags || []).flatMap(words), bw = words(e.body), pw = words(e.project);
      const tagText = (e.tags || []).join(" ");
      let score = 0, found = 0;
      for (const t of ts) {
        const s = 3 * hits(t, e.title, tw) + 2.5 * hits(t, tagText, gw) + Math.min(5, hits(t, e.body || "", bw)) + hits(t, e.project, pw);
        if (s > 0) { found++; score += s; }
      }
      if (!found) continue;
      const age = Math.max(0, (nowMs - Date.parse(e.ts)) / 86_400_000);
      score *= 1 + 0.25 * Math.exp(-age / 30);
      scored.push({ e, score, found });
    }
    let hitsAll = scored.filter((s) => s.found === ts.length);
    let partial = false;
    if (!hitsAll.length) { hitsAll = scored.filter((s) => s.found * 2 >= ts.length); partial = true; }
    return hitsAll.sort((a, b) => b.score - a.score || byNewest(a.e, b.e)).slice(0, limit).map(({ e, score }) => ({
      id: e.id, type: e.type, project: e.project, title: e.title, ...(e.status && { status: e.status }),
      ts: e.ts, score: Math.round(score * 100) / 100, snippet: snippetOf(e, ts), ...(partial && { partial: true }),
    }));
  }

  /**
   * The briefing an AI session reads before it starts on a project: the
   * latest handoff, open tasks, decisions and recent work, cut to fit
   * `maxChars` (6000 by default, about 1,500 tokens). Sections come in that
   * order and each gives way to the ones before it; whatever is left out is
   * counted, with the call that reads it.
   */
  function context(ref, opts = {}) {
    const p = lookUp(ref);
    if (!p) throw new Error(`fried-brain: no project "${ref}" (brain.projects() lists them)`);
    const maxChars = size(opts.maxChars, 6000, 400);
    const mine = E.value.filter((e) => e.project === p.id).sort(byNewest);
    const handoff = mine.find((e) => e.type === "handoff");
    const sections = [
      {
        title: "Open tasks", what: "open tasks", call: 'type: "task", status: "active"', most: Infinity,
        items: mine.filter((e) => e.type === "task" && (e.status === "open" || e.status === "doing"))
          .sort((a, b) => (a.status === b.status ? byNewest(a, b) : a.status === "doing" ? -1 : 1)),
        line: (e) => `- [${e.status === "doing" ? "~" : " "}] ${oneLine(e.title, 200)} [${e.id}]\n`,
      }, {
        title: "Decisions and gotchas", what: "decisions", call: 'type: "decision"', most: Infinity,
        items: mine.filter((e) => e.type === "decision"),
        line: (e) => `- **${oneLine(e.title, 160)}**${e.body ? ": " + oneLine(e.body, 220) : ""} [${e.id}]\n`,
      }, {
        title: handoff ? "Work since the handoff" : "Recent work", what: "pieces of work", call: 'type: "session"', most: size(opts.sessions, 8, 0),
        items: mine.filter((e) => e.type === "session" && (!handoff || e.ts >= handoff.ts)),
        line: (e) => `- ${day(e.ts)} ${oneLine(e.title, 160)}${e.body ? ": " + oneLine(e.body, 140) : ""} [${e.id}]\n`,
      }, {
        title: "Notes", what: "notes", call: 'type: "note"', most: size(opts.notes, 5, 0),
        items: mine.filter((e) => e.type === "note"),
        line: (e) => `- ${oneLine(e.title, 160)} [${e.id}]\n`,
      },
    ].filter((x) => x.items.length);
    const footer = `\nMore: brain.search("<words>", { project: "${p.id}" }) · brain.get("<id>")\n`;
    const missing = (left) => (left.length ? `\nNo room for: ${left.join(", ")}.\n` : "");
    const theHandoff = handoff ? `the latest handoff (brain.get("${handoff.id}"))` : "";

    // Written once as if everything fits; when a whole section doesn't, again
    // with room kept for the line that says so.
    const write = (kept) => {
      const budget = maxChars - footer.length - kept;
      const ids = [], left = [];
      let text = `# Brain: ${oneLine(projectTitle(p), 80)} (${p.id})\n`, cut = false;
      const room = () => budget - text.length;
      if (handoff) {
        const head = `\n## Latest handoff, ${day(handoff.ts)}: ${oneLine(handoff.title, Math.min(160, Math.floor(budget / 4)))} [${handoff.id}]\n\n`;
        const rest = `\n… (cut; brain.get("${handoff.id}") has it all)`;
        // The handoff may take up to 60% of the briefing, so the lists still fit.
        const cap = Math.min(Math.floor(budget * 0.6) - head.length, room() - head.length - 1);
        let body = handoff.body || "(no body)";
        const long = body.length > cap;
        if (long) body = first(body, cap - rest.length).trimEnd() + rest;
        if (head.length + body.length + 1 <= room()) { text += head + body + "\n"; ids.push(handoff.id); if (long) cut = true; }
        else left.push(theHandoff);
      } else text += "\n(No handoff yet.)\n";
      for (const { title, what, call, most, items, line } of sections) {
        const more = (count) => `- …${count} more: brain.list({ project: "${p.id}", ${call} })\n`;
        const head = `\n## ${title} (${items.length})\n\n`;
        const lines = [];
        let used = head.length, shown = 0;
        while (shown < Math.min(items.length, most)) {
          const l = line(items[shown]), after = items.length - shown - 1;
          if (used + l.length + (after ? more(after).length : 0) > room()) break;
          lines.push(l); used += l.length; shown++;
        }
        const over = items.length - shown;
        if (used + (over ? more(over).length : 0) > room()) { left.push(`${items.length} ${what}`); continue; }
        text += head + lines.join("") + (over ? more(over) : "");
        for (const e of items.slice(0, shown)) ids.push(e.id);
        if (over) cut = true;
      }
      return { text, ids, left, cut };
    };
    let out = write(0);
    if (out.left.length) out = write(missing([...(handoff ? [theHandoff] : []), ...sections.map((x) => `${x.items.length} ${x.what}`)]).length);
    const text = first(out.text + missing(out.left) + footer, maxChars);
    return { project: p.id, text, ids: out.ids, chars: text.length, tokens: estimateTokens(text), truncated: out.cut || out.left.length > 0 };
  }

  /** Every project with its entry count, open tasks, latest handoff and last activity, the most recently active first. */
  function projects() {
    const rows = P.value.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases || [], paths: p.paths || [], total: 0, open: 0, handoff: null, last: "" }));
    const at = new Map(rows.map((r) => [r.id, r]));
    for (const e of E.value) {
      const r = at.get(e.project);
      if (!r) continue;
      r.total++;
      if (e.type === "task" && (e.status === "open" || e.status === "doing")) r.open++;
      if (e.type === "handoff" && (!r.handoff || e.ts > r.handoff.ts)) r.handoff = { id: e.id, title: e.title, ts: e.ts };
      if (e.ts > r.last) r.last = e.ts;
    }
    return rows.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.id < b.id ? -1 : 1));
  }

  /** One line per project active in the last `days` (30): what's happening across everything, cut to `maxChars` (3000). */
  function overview(opts = {}) {
    const days = size(opts.days, 30, 1), maxChars = size(opts.maxChars, 3000, 200);
    const cutoff = new Date(clock() - days * 86_400_000).toISOString();
    const rows = projects().filter((r) => r.last && r.last >= cutoff);
    let text = `# Across projects, the last ${days} days (${rows.length})\n\n`;
    let shown = 0;
    for (const r of rows) {
      const l = `- ${oneLine(projectTitle(r), 80)} (${r.id}): ${r.open} open, last ${day(r.last)}${r.handoff ? `; handoff ${day(r.handoff.ts)} "${oneLine(r.handoff.title, 80)}"` : ""}\n`;
      if (text.length + l.length > maxChars - 60) break;
      text += l; shown++;
    }
    if (shown < rows.length) text += `- …${rows.length - shown} more: brain.projects()\n`;
    return { text, chars: text.length, tokens: estimateTokens(text), projects: rows.slice(0, shown).map((r) => r.id) };
  }

  /**
   * What came into this brain after a cursor, for a session that wants only
   * what's new since it last looked: writes made here, and records merged from
   * elsewhere, however old their own times are. Pass the returned `cursor`
   * back next time.
   */
  function changesSince(cursor = "") {
    const c = cursor ? String(cursor) : "";
    const entries = E.value.filter((e) => cameIn(e) > c).sort((a, b) => (cameIn(a) < cameIn(b) ? -1 : 1));
    const projs = P.value.filter((p) => cameIn(p) > c);
    const latest = [...entries, ...projs].reduce((m, r) => (cameIn(r) > m ? cameIn(r) : m), c);
    return { entries, projects: projs, cursor: latest };
  }

  /** Replace everything with these records (no listeners told): what a log or a file read back holds. */
  function load({ projects: ps = [], entries: es = [] } = {}) {
    P.value = ps.map(({ kind, ...p }) => p);
    E.value = es.slice();
    for (const r of [...ps, ...es]) last = Math.max(last, time(cameIn(r)));
  }

  /**
   * Merge records from elsewhere (another copy's log): each one is kept when
   * it is new here or its `updated` is later than ours, and passed to the
   * listeners. All of them are checked first: when one has something wrong
   * with it this throws, and nothing is taken. Returns how many were taken.
   */
  function merge({ projects: ps = [], entries: es = [] } = {}) {
    for (const r of [...ps.map((p) => ({ ...p, kind: "project" })), ...es]) {
      const wrong = brainProblem(r);
      if (wrong) throw new TypeError(`fried-brain: nothing was taken, because of the record "${oneLine(r?.id || r?.title || "?", 40)}": ${wrong}`);
    }
    let taken = 0;
    const mineP = new Map(P.value.map((x) => [x.id, x])), mineE = new Map(E.value.map((x) => [x.id, x]));
    for (const { kind, ...p } of ps) {
      const mine = mineP.get(p.id);
      if (mine && (p.updated || "") <= (mine.updated || "")) continue;
      const now = stamp();
      const got = { ...p, name: String(p.name || p.id), aliases: list(p.aliases), paths: list(p.paths), ts: p.ts || now, updated: p.updated || now, taken: now };
      mineP.set(p.id, save(P, "project", got)); taken++;
    }
    for (const e of es) {
      const mine = mineE.get(e.id);
      if (mine && (e.updated || e.ts || "") <= (mine.updated || mine.ts || "")) continue;
      const now = stamp();
      let into = mineP.get(e.project) || lookUp(e.project);
      if (!into) {
        // Its own record may still come: this one, with the earliest time there is, gives way to it.
        into = save(P, "project", { id: slugify(e.project), name: projectTitle({ name: e.project }), aliases: [], paths: [], ts: now, updated: new Date(0).toISOString(), taken: now });
        mineP.set(into.id, into);
      }
      const ts = Number.isNaN(Date.parse(e.ts)) ? now : e.ts;
      const got = { ...e, project: into.id, body: String(e.body ?? ""), tags: tagList(e.tags), ts, updated: e.updated || ts, taken: now };
      mineE.set(e.id, save(E, "entry", got)); taken++;
    }
    return taken;
  }

  /** Every project and entry, one line each: a compacted log. */
  const toJSONL = () => [...P.value.map((p) => brainLine({ kind: "project", ...p })), ...E.value.slice().sort((a, b) => (a.ts < b.ts ? -1 : 1)).map(brainLine)].join("\n") + "\n";

  /** Be told of every write: `fn({ kind: "project" | "entry", record })`. Returns a function that stops it. */
  const onWrite = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  // Every way to write goes through `around`, the whole of it: what is looked
  // up, changed and stamped is what the file holds at that moment.
  const guard = (fn) => (...args) => around(() => fn(...args));
  const addOne = guard(add), updateOne = guard(update);
  const quick = (type) => (proj, title, body, extra = {}) => addOne({ ...extra, type, project: proj, title, body });

  return {
    db,
    init: () => db.init(),
    get entries() { return E.value; },
    get projectList() { return P.value; },
    project: guard(project), findProject, projectFor, projects, overview,
    add: addOne, log: quick("session"), handoff: quick("handoff"), task: quick("task"), decide: quick("decision"), note: quick("note"),
    get, update: updateOne, done: (ref) => updateOne(ref, { status: "done" }), remove: guard(remove),
    list: listEntries, search, context, changesSince,
    load, merge: guard(merge), toJSONL, onWrite,
  };
}

/**
 * The brain as tools an AI calls (for fried-tools' `createToolRegistry`, or
 * any registry that takes `{ description, input, run }`): read tools first,
 * then the ones that write. Pass `{ write: false }` for read-only tools.
 */
export function brainTools(brain, { write = true } = {}) {
  const s = (description) => ({ type: "string", description });
  const n = (description) => ({ type: "number", description });
  const o = (properties, required = []) => ({ type: "object", properties, required });
  const types = { type: "string", enum: BRAIN_TYPES, description: "session (work done), handoff, task, decision or note" };
  const statuses = { type: "string", enum: [...TASK_STATUSES, "active"], description: "a task's status; active = open or doing" };
  const read = {
    brain_projects: { description: "Every project in the brain with its entry count, open tasks, latest handoff and last activity.", input: o({}), run: () => brain.projects() },
    brain_overview: { description: "One line per project active lately: what's happening across everything, in a few hundred tokens.", input: o({ days: n("how far back, default 30"), max_chars: n("cap on the text, default 3000") }), run: (a) => brain.overview({ days: a.days, maxChars: a.max_chars }) },
    brain_context: { description: "The briefing to read before starting on a project: latest handoff, open tasks, decisions and gotchas, work since the handoff, cut to max_chars. Name the project or pass cwd.", input: o({ project: s("slug, name or alias"), cwd: s("or the working folder"), max_chars: n("cap on the text, default 6000") }), run: (a) => brain.context(a.project || a.cwd, { maxChars: a.max_chars }) },
    brain_search: { description: "Search titles, tags and bodies by keywords (\"quotes\" for a phrase). Cheaper than re-reading a codebase to rediscover a decision.", input: o({ query: s("keywords"), project: s("only this project"), type: types, status: statuses, limit: n("default 10") }, ["query"]), run: (a) => brain.search(a.query, a) },
    brain_list: { description: "Entries newest first, filtered by project, type, status, tag or since.", input: o({ project: s("slug, name or alias"), type: types, status: statuses, tag: s("one tag"), since: s("ISO date or time"), limit: n("default 50") }), run: (a) => brain.list(a) },
    brain_show: { description: "One entry in full, by id (the start of an id is enough when only one matches).", input: o({ id: s("entry id") }, ["id"]), run: (a) => brain.get(a.id) || { error: `no entry "${a.id}"` } },
    brain_changes: { description: "What changed after a cursor; pass back the cursor it returns to see only what's new next time.", input: o({ cursor: s("the last cursor, or nothing for everything") }), run: (a) => brain.changesSince(a.cursor) },
  };
  if (!write) return read;
  return {
    ...read,
    brain_add: { description: "Add an entry: a session (what was done), a handoff (where the project stands, for the next session), a task, a decision (why, or a gotcha) or a note.", input: o({ type: types, project: s("slug, name or alias; a new one is registered"), title: s("one line"), body: s("markdown, optional"), tags: { type: "array", items: { type: "string" }, description: "optional" }, status: statuses }, ["type", "project", "title"]), run: (a) => brain.add(a) },
    brain_update: { description: "Change an entry's title, body, tags, status or project.", input: o({ id: s("entry id"), title: s(""), body: s(""), tags: { type: "array", items: { type: "string" }, description: "" }, status: statuses, project: s("") }, ["id"]), run: ({ id, ...changes }) => brain.update(id, Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined))) || { error: `no entry "${id}"` } },
    brain_project: { description: "Register or change a project: display name, aliases, and folder path suffixes (like Documents/GitHub/friedjs) so a session in that folder finds it.", input: o({ project: s("slug or name"), name: s(""), aliases: { type: "array", items: { type: "string" }, description: "" }, paths: { type: "array", items: { type: "string" }, description: "" } }, ["project"]), run: (a) => brain.project(a.project, a) },
  };
}
