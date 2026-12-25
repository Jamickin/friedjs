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
const STOP = new Set(("a an and are as at be by for from in is it of on or the to was with "
  + "about can could did do does had has have how i if its my our should that then there these they this those we were what when where which who why will would you your").split(" "));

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
 * and skipped. `before` is what this gave for the lines before these: the end
 * of a long log can be read without the rest.
 * @param {string} text
 * @param {{ projects: any[], entries: any[], badLines?: string[], lines?: number }} [before]
 * @returns {{ projects: any[], entries: any[], bad: number, badLines: string[], lines: number }}
 */
export function readBrainLog(text, before) {
  const byId = (records) => new Map((records || []).map((r) => [r.id, r]));
  const projects = byId(before?.projects), entries = byId(before?.entries);
  const badLines = [...(before?.badLines || [])];
  let lines = before?.lines || 0;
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
const unaccent = (text) => (/^[\0-\x7f]*$/.test(text) ? text : text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC"));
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
// A time as every record has it, or a word on how to write one.
const isoOf = (when) => {
  const t = new Date(when);
  if (Number.isNaN(+t)) throw new TypeError(`fried-brain: can't read the time "${when}"; write it like 2026-12-25 or 2026-12-25T18:30:00Z`);
  return t.toISOString();
};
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
// A rough stem, so "handoffs" finds "handoff", "decided" finds "decide",
// "queries" finds "query", "movies" finds "movie" and "running" finds "run".
const stem = (w) => (w.length <= 4 ? w : /(ies|ied|ie|[^aeiou]y)$/.test(w) ? w.replace(/(ies|ied|ie|y)$/, "i")
  : w.replace(/([bdgmnprt])\1(ing|ed)$/, "$1").replace(/(ing|ed|es|s)$/, "").replace(/([^aeiou])y$/, "$1i"));

/**
 * Split a query into terms: quoted phrases stay whole, and short common
 * words are dropped unless they are all there is.
 */
function terms(query) {
  const out = [];
  const rest = String(query || "").replace(/"([^"]+)"/g, (_, p) => { const t = plain(p).trim(); if (t) out.push({ phrase: t }); return " "; });
  const ws = [...new Set(words(rest))];
  const kept = ws.filter((w) => !STOP.has(w));
  for (const w of (kept.length || out.length ? kept : ws)) out.push({ word: stem(w), typed: w });
  return out;
}

// An entry's texts made ready to search, once: records are replaced, never
// changed, so the next search (the next letter typed) finds them ready.
const ready = new WeakMap();
function textsOf(e) {
  let t = ready.get(e);
  if (!t) ready.set(e, t = [[3, e.title], [2.5, (e.tags || []).join(" ")], [1, e.body], [1, e.project]].map(([weight, text]) => ({ weight, low: plain(text), words: /** @type {string[] | null} */ (null) })));
  return t;
}
// Every word a term matches has this in it, and looking for it is quick.
const rootOf = (term) => term.phrase || term.word.replace(/i$/, "");

// How well a term matches a text: a phrase each time it occurs, a word once
// for each word that is it (stemmed), half for one that only starts with it.
function hits(term, text) {
  const root = rootOf(term);
  if (!text.low.includes(root)) return 0;
  if (term.phrase) return text.low.split(term.phrase).length - 1;
  let n = 0;
  for (const w of (text.words ||= words(text.low))) {
    if (!w.startsWith(root)) continue;
    if (w === term.word || stem(w) === term.word) n++; else if (w.startsWith(term.word) || w.startsWith(term.typed)) n += 0.5;
  }
  return n;
}

// A line of the text round the first of these terms that is in it.
function snippetOf(entry, ts) {
  const text = String(entry.body || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const low = plain(text);
  const at = ts.map((t) => low.indexOf(rootOf(t))).find((i) => i !== -1);
  if (at === undefined) return oneLine(text, 160);
  const from = Math.max(0, at - 60);
  const cut = first(text.slice(from).replace(/^[\udc00-\udfff]/, ""), 160);
  return (from > 0 ? "…" : "") + cut.trim() + (from + 160 < text.length ? "…" : "");
}

// A record from a file may have been written by hand or by another program:
// tags as one text, a time as a number. What a page or a search would trip
// over is put right as it is read, in memory; the file is left as it is.
function tidy(e) {
  const good = typeof e.ts === "string" && /^\d{4}-\d\d-\d\d/.test(e.ts) && typeof e.title === "string" && Array.isArray(e.tags) && typeof e.project === "string";
  if (good) return e;
  const t = typeof e.ts === "string" || typeof e.ts === "number" ? new Date(e.ts) : new Date(NaN);
  const known = !Number.isNaN(+t);
  return {
    ...e, title: String(e.title ?? "") || "(no title)", tags: tagList(e.tags), project: String(e.project ?? ""),
    ts: known ? t.toISOString() : new Date(time(e.updated)).toISOString(), ...(!known && e.ts != null && { ts_was: e.ts }),
  };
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

  // A folder nobody has tied to a project, called what a project is called:
  // C:\work\barter is barter. Not when that project has folders of its own.
  function byFolderName(ref) {
    const raw = String(ref ?? "").trim(), slug = isFolder(raw) ? slugify(lastFolder(raw)) : "";
    if (!slug) return null;
    return P.value.find((p) => !p.paths?.length && [p.id, ...(p.aliases || []).map(slugify)].includes(slug)) || null;
  }

  const lookUp = (ref) => findNow(ref) || projectFor(ref) || byFolderName(ref) || findOld(ref);

  // The shortest thing to call a project by that finds it again.
  const callIt = (p) => { const short = slugify(projectTitle(p)); return short.length < p.id.length && findNow(short) === p ? short : p.id; };

  // What to say when there is no such project: those there are, and what to do.
  function noProject(ref, tools) {
    if (ref == null || String(ref).trim() === "") return new Error(`fried-brain: say which project: its name${tools ? " (project), or the working folder (cwd)" : " or its folder"}`);
    const names = projects().map((r) => callIt(P.value.find((p) => p.id === r.id)));
    const folders = isFolder(String(ref)) ? String(ref).split(/[\\/]+/).filter(slugify) : [];
    const near = names.find((n) => folders.some((f) => slugify(f) === n)), at = folders.findIndex((f) => slugify(f) === near);
    const tie = (n) => { const path = folders.slice(Math.max(0, at - 1), at + 1).join("/"); return tools ? `brain_project { project: "${n}", paths: ["${path}"] }` : `brain.project("${n}", { paths: ["${path}"] })`; };
    return new Error(`fried-brain: no project "${ref}". `
      + (near ? `There is one called ${near}: if that is it, use "${near}", or have the folder found from now on with ${tie(near)}.`
        : names.length ? `There ${names.length === 1 ? "is" : "are"}: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ` and ${names.length - 12} more` : ""}. A new one starts with its first entry.`
          : "There are none yet: the first entry starts one."));
  }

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
    const ts = f.ts ? isoOf(f.ts) : now;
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

  /**
   * Which entries a filter lets through. (The project is looked up once, not for every entry.)
   * @param {{ project?: string, type?: string, status?: string, tag?: string, since?: string }} [filter]
   * @returns {(e: any) => boolean}
   */
  function through({ project: proj, type, status, tag, since } = {}) {
    const p = proj ? lookUp(proj) : null, from = since ? isoOf(since) : "", t = tag ? tagList([tag])[0] : "";
    if (proj && !p) return () => false;
    return (e) => (!p || e.project === p.id) && (!type || e.type === type)
      && (!status || (status === "active" ? e.status === "open" || e.status === "doing" : e.status === status))
      && (!t || (e.tags || []).includes(t)) && (!from || e.ts >= from);
  }

  /** Entries, newest first, filtered by project, type, status (`active` = open or doing), tag or `since`. */
  function listEntries(filter = {}) {
    const limit = filter.limit ?? 50;
    return E.value.filter(through(filter)).sort(byNewest).slice(0, limit);
  }

  /**
   * Keywords across titles, tags and bodies. Every term must be found (a
   * phrase in "quotes" as written); when nothing has them all, the entries
   * with the most and the rarest of them are given, marked `partial`. Title
   * hits count most, then tags, then the body; a word few entries have counts
   * more than one that many have; newer entries edge ahead of older ones.
   */
  function search(query, filter = {}) {
    const ts = terms(query);
    if (!ts.length) return [];
    const limit = filter.limit ?? 10;
    const nowMs = clock();
    const pool = E.value.filter(through(filter)), have = ts.map(() => 0), found = [];
    for (const e of pool) {
      const texts = textsOf(e);
      const each = ts.map((t) => texts.reduce((sum, x) => sum + Math.min(x.weight === 1 ? 5 : 99, hits(t, x)) * x.weight, 0));
      if (!each.some(Boolean)) continue;
      each.forEach((n, i) => { if (n) have[i]++; });
      found.push({ e, each });
    }
    const rare = have.map((n) => (n ? Math.log(1 + pool.length / n) : 0));
    const scored = found.map(({ e, each }) => {
      const age = Math.max(0, (nowMs - Date.parse(e.ts)) / 86_400_000);
      return {
        e, all: each.every(Boolean), part: each.reduce((sum, n, i) => sum + (n ? rare[i] : 0), 0),
        score: each.reduce((sum, n, i) => sum + n * rare[i], 0) * (1 + 0.25 * Math.exp(-age / 30)),
      };
    });
    let best = scored.filter((s) => s.all);
    const partial = !best.length;
    if (partial) {
      const most = scored.reduce((m, s) => Math.max(m, s.part), 0);
      best = scored.filter((s) => s.part >= most * 0.6);
    }
    const order = ts.map((t, i) => ({ t, rare: rare[i] })).sort((a, b) => b.rare - a.rare).map((x) => x.t);
    return best.sort((a, b) => (partial ? b.score * b.part - a.score * a.part : b.score - a.score) || byNewest(a.e, b.e)).slice(0, limit).map(({ e, score }) => ({
      id: e.id, type: e.type, project: e.project, title: e.title, ...(e.status && { status: e.status }),
      ts: e.ts, score: Math.round(score * 100) / 100, snippet: snippetOf(e, order), ...(partial && { partial: true }),
    }));
  }

  /**
   * The briefing an AI session reads before it starts on a project: the
   * latest handoff, open tasks, decisions and recent work, cut to fit
   * `maxChars` (6000 by default, about 1,500 tokens). Each part has a share of
   * the room (the handoff half of it), and what one doesn't need goes to the
   * others in that order; when everything fits with room to spare, more of
   * each text is shown. Whatever is left out is counted, with the call that
   * reads it: the brain's functions, or its tools with `tools: true`.
   * @param {string} ref
   * @param {{ maxChars?: number, sessions?: number, notes?: number, tools?: boolean }} [opts]
   */
  function context(ref, opts = {}) {
    const p = lookUp(ref);
    if (!p) throw noProject(ref, opts.tools);
    const me = callIt(p);
    const show = (id) => (opts.tools ? `brain_show { id: "${id}" }` : `brain.get("${id}")`);
    const listing = (what) => (opts.tools ? `brain_list { project: "${me}", ${what} }` : `brain.list({ project: "${me}", ${what} })`);
    const maxChars = size(opts.maxChars, 6000, 400);
    const mine = E.value.filter((e) => e.project === p.id).sort(byNewest);
    const handoff = mine.find((e) => e.type === "handoff");
    // Sessions that worked side by side each leave one: the others of the last days are named.
    const others = mine.filter((e) => e.type === "handoff" && e !== handoff && time(handoff.ts) - time(e.ts) < 2 * 86_400_000);
    const more = (e, usual, roomy, long) => (e.body ? ": " + oneLine(e.body, roomy ? long : usual) : "");
    const lists = [
      {
        title: "Other handoffs just before it", what: "handoffs", call: 'type: "handoff"', share: 0.04, most: 3, items: others,
        line: (e) => `- ${day(e.ts)} ${oneLine(e.title, 160)} [${e.id}]\n`,
      }, {
        title: "Open tasks", what: "open tasks", call: 'type: "task", status: "active"', share: 0.16, most: Infinity,
        items: mine.filter((e) => e.type === "task" && (e.status === "open" || e.status === "doing"))
          .sort((a, b) => (a.status === b.status ? byNewest(a, b) : a.status === "doing" ? -1 : 1)),
        line: (e, roomy) => `- [${e.status === "doing" ? "~" : " "}] ${oneLine(e.title, 200)}${roomy || e.status === "doing" ? more(e, 200, roomy, 400) : ""} [${e.id}]\n`,
      }, {
        title: "Decisions and gotchas", what: "decisions", call: 'type: "decision"', share: 0.16, most: Infinity,
        items: mine.filter((e) => e.type === "decision"),
        // (The newest with their reasons, then titles: knowing that something was decided is worth more than a few more reasons.)
        line: (e, roomy, i) => `- **${oneLine(e.title, 160)}**${roomy || i < 6 ? more(e, 220, roomy, 600) : ""} [${e.id}]\n`,
      }, {
        title: handoff ? "Work since the handoff" : "Recent work", what: "pieces of work", call: 'type: "session"', share: 0.1, most: size(opts.sessions, 8, 0),
        items: mine.filter((e) => e.type === "session" && (!handoff || e.ts >= handoff.ts)),
        line: (e, roomy) => `- ${day(e.ts)} ${oneLine(e.title, 160)}${more(e, 140, roomy, 600)} [${e.id}]\n`,
      }, {
        title: "Notes", what: "notes", call: 'type: "note"', share: 0.04, most: size(opts.notes, 5, 0),
        items: mine.filter((e) => e.type === "note"),
        line: (e, roomy) => `- ${oneLine(e.title, 160)}${roomy ? more(e, 0, roomy, 300) : ""} [${e.id}]\n`,
      },
    ].filter((x) => x.items.length);
    const footer = `\nMore: ${opts.tools ? `brain_search { query: "<words>", project: "${me}" }` : `brain.search("<words>", { project: "${me}" })`} · ${show("<id>")}\n`;
    const missing = (left) => (left.length ? `\nNo room for: ${left.join(", ")}.\n` : "");

    // Each part draws itself into the room it is given: null when not even
    // its heading fits, `cut` when there was more to show.
    const parts = lists.map(({ title, what, call, share, most, items, line }) => ({
      share, name: `${items.length} ${what}`,
      draw(room, roomy) {
        const over = (count) => `- …${count} more: ${listing(call)}\n`;
        const head = `\n## ${title} (${items.length})\n\n`, want = Math.min(items.length, most);
        const lines = [];
        let used = head.length;
        while (lines.length < want) {
          const l = line(items[lines.length], roomy, lines.length), after = items.length - lines.length - 1;
          if (used + l.length + (after ? over(after).length : 0) > room) break;
          lines.push(l); used += l.length;
        }
        const rest = items.length - lines.length, text = head + lines.join("") + (rest ? over(rest) : "");
        return text.length > room ? null : { text, ids: items.slice(0, lines.length).map((e) => e.id), cut: lines.length < want, less: rest > 0 };
      },
    }));
    if (handoff) parts.unshift({
      share: 0.5, name: `the latest handoff (${show(handoff.id)})`,
      draw(room) {
        const head = `\n## Latest handoff, ${day(handoff.ts)}: ${oneLine(handoff.title, Math.min(160, Math.floor(maxChars / 4)))} [${handoff.id}]\n\n`;
        const body = handoff.body || "(no body)", cap = room - head.length - 1;
        if (body.length <= cap) return { text: head + body + "\n", ids: [handoff.id], cut: false, less: false };
        const note = `\n… (cut; ${show(handoff.id)} has it all)\n`, room2 = cap - note.length;
        if (room2 < 0) return null;
        // The end stays as well as the start: that is where "next" is written.
        const end = room2 > 300 ? body.slice(-Math.floor(room2 * 0.4)).replace(/^[\udc00-\udfff]/, "") : "";
        const line = end.indexOf("\n"), tail = line >= 0 && line < end.length / 2 ? end.slice(line + 1) : end.replace(/^\S*\s/, "");
        const text = (head + first(body, room2 - tail.length).trimEnd() + note + tail).trimEnd() + "\n";
        return { text, ids: [handoff.id], cut: true, less: true };
      },
    });

    const title = `# Brain: ${oneLine(projectTitle(p), 80)} (${p.id})\n${handoff ? "" : "\n(No handoff yet.)\n"}`;
    const write = (kept, roomy = false) => {
      const budget = maxChars - footer.length - title.length - kept;
      const got = parts.map((x) => x.draw(Math.floor(budget * x.share), roomy));
      let spare = budget - got.reduce((n, g) => n + (g ? g.text.length : 0), 0);
      parts.forEach((x, i) => {
        if (got[i] && !got[i].cut) return;
        const had = got[i]?.text.length || 0, now = x.draw(had + spare, roomy);
        if (now) { spare -= now.text.length - had; got[i] = now; }
      });
      return { got, left: parts.filter((_, i) => !got[i]).map((x) => x.name), cut: got.some((g) => !g || g.cut) };
    };
    // With more of each text if all of it fits; else as usual; and when a
    // whole part doesn't fit, with room kept for the line that says so.
    let out = write(0, true);
    if (out.cut) out = write(0);
    if (out.left.length) out = write(missing(parts.map((x) => x.name)).length);
    const text = first(title + out.got.map((g) => (g ? g.text : "")).join("") + missing(out.left) + footer, maxChars);
    return { project: p.id, text, ids: out.got.flatMap((g) => (g ? g.ids : [])), chars: text.length, tokens: estimateTokens(text), truncated: out.got.some((g) => !g || g.less) };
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
    if (!rows.length) text += "(Nothing in that time.)\n";
    if (shown < rows.length) text += `- …${rows.length - shown} more: ${opts.tools ? "brain_projects {}" : "brain.projects()"}\n`;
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
    P.value = ps.map(({ kind, ...p }) => (Array.isArray(p.aliases) && Array.isArray(p.paths) ? p : { ...p, aliases: list(p.aliases), paths: list(p.paths) }));
    E.value = es.map(tidy);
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
    const mineP = new Map(P.value.map((x) => [x.id, x])), mineE = new Map(E.value.map((x) => [x.id, x]));
    // (Saved together: one by one, each would go through the whole list.)
    const keep = (col, kind, all) => { if (all.length) col.bulkInsert(all); for (const x of all) tell(kind, kind === "project" ? { kind, ...x } : x); };
    const newP = [], newE = [];
    for (const { kind, ...p } of ps) {
      const mine = mineP.get(p.id);
      if (mine && (p.updated || "") <= (mine.updated || "")) continue;
      const now = stamp();
      const got = { ...p, name: String(p.name || p.id), aliases: list(p.aliases), paths: list(p.paths), ts: p.ts || now, updated: p.updated || now, taken: now };
      mineP.set(p.id, got); newP.push(got);
    }
    keep(P, "project", newP);
    for (const raw of es) {
      const e = tidy(raw), mine = mineE.get(e.id);
      if (mine && (e.updated || e.ts) <= (mine.updated || mine.ts || "")) continue;
      const now = stamp();
      let into = mineP.get(e.project) || lookUp(e.project);
      if (!into) {
        // Its own record may still come: this one, with the earliest time there is, gives way to it.
        into = save(P, "project", { id: slugify(e.project), name: projectTitle({ name: e.project }), aliases: [], paths: [], ts: now, updated: new Date(0).toISOString(), taken: now });
      }
      mineP.set(e.project, into);
      const ts = raw.ts == null || e.ts_was != null ? now : e.ts;
      const got = { ...e, project: into.id, body: String(e.body ?? ""), tags: tagList(e.tags), ts, updated: e.updated || ts, taken: now };
      mineE.set(e.id, got); newE.push(got);
    }
    keep(E, "entry", newE);
    return newP.length + newE.length;
  }

  /** Every project and entry, one line each: a compacted log. */
  const toJSONL = () => [...P.value.map((p) => brainLine({ kind: "project", ...p })), ...E.value.slice().sort((a, b) => (a.ts < b.ts ? -1 : 1)).map(brainLine)].join("\n") + "\n";

  /** Be told of every write: `fn({ kind: "project" | "entry", record })`. Returns a function that stops it. */
  const onWrite = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  // Every way to write goes through `around`, the whole of it: what is looked
  // up, changed and stamped is what the file holds at that moment.
  const guard = (fn) => (...args) => around(() => fn(...args));
  const addOne = guard(add), updateOne = guard(update);
  // (With no body, what else there is to say may stand in its place: { tags, body }.)
  const quick = (type) => (proj, title, body, extra = {}) => addOne(body && typeof body === "object" ? { ...body, type, project: proj, title } : { ...extra, type, project: proj, title, body });

  return {
    db,
    init: () => db.init(),
    get entries() { return E.value; },
    get projectList() { return P.value; },
    project: guard(project), findProject, projectFor, projects, overview,
    /** The project a name or folder stands for; throws, saying which there are, when there is none. */
    need: (ref) => { const p = lookUp(ref); if (!p) throw noProject(ref, true); return p; },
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
 * What they answer is kept short (a long text is cut, and says so), and what
 * they refuse says what to send instead: a session pays for every character.
 */
export function brainTools(brain, { write = true } = {}) {
  const s = (description) => ({ type: "string", description });
  const n = (description) => ({ type: "number", description });
  const o = (properties, required = []) => ({ type: "object", properties, required });
  const names = (description) => ({ type: "array", items: { type: "string" }, description });
  const types = { type: "string", enum: BRAIN_TYPES, description: "session (work done), handoff, task, decision or note" };
  const statuses = { type: "string", enum: [...TASK_STATUSES, "active"], description: "a task's status; active = open or doing" };
  const status = { type: "string", enum: TASK_STATUSES, description: "a task's status, open when left out" };
  const brief = (e, most = 300) => (String(e.body || "").length > most ? { ...e, body: oneLine(e.body, most) + ` (cut: brain_show { id: "${e.id}" })` } : e);
  // A name that is no project is a mistake to hear of, not an empty answer.
  const inOne = (a, run) => { if (a.project) brain.need(a.project); return run(); };
  const read = {
    brain_projects: { description: "Every project in the brain with its entry count, open tasks, latest handoff and last activity.", input: o({}), run: () => brain.projects() },
    brain_overview: { description: "One line per project active lately: what's happening across everything, in a few hundred tokens.", input: o({ days: n("how far back, default 30"), max_chars: n("cap on the text, default 3000") }), run: (a) => ({ text: brain.overview({ days: a.days, maxChars: a.max_chars, tools: true }).text }), asText: (r) => r.text },
    brain_context: { description: "The briefing to read before starting on a project: latest handoff, open tasks, decisions and gotchas, work since the handoff, cut to max_chars. Name the project or pass cwd.", input: o({ project: s("slug, name or alias"), cwd: s("or the working folder"), max_chars: n("cap on the text, default 6000") }), run: (a) => { const { project, text, truncated } = brain.context(a.project || a.cwd, { maxChars: a.max_chars, tools: true }); return { project, text, truncated }; }, asText: (r) => r.text },
    brain_search: { description: "Search titles, tags and bodies by keywords (\"quotes\" for a phrase). Cheaper than re-reading a codebase to rediscover a decision.", input: o({ query: s("keywords"), project: s("only this project"), type: types, status: statuses, limit: n("default 10") }, ["query"]), run: (a) => inOne(a, () => brain.search(a.query, a)) },
    brain_list: { description: "Entries newest first, filtered by project, type, status, tag or since. Long bodies are cut; brain_show has them whole.", input: o({ project: s("slug, name or alias"), type: types, status: statuses, tag: s("one tag"), since: s("ISO date or time"), limit: n("default 50") }), run: (a) => inOne(a, () => brain.list(a).map((e) => brief(e))) },
    brain_show: { description: "One entry in full, by id (the start of an id is enough when only one matches).", input: o({ id: s("entry id") }, ["id"]), run: (a) => brain.get(a.id) || { error: `no entry "${a.id}"` } },
    brain_changes: {
      description: "What changed after a cursor, oldest first; pass back the cursor it returns to see only what's new next time. Without a cursor: the latest changes.",
      input: o({ cursor: s("the last cursor"), limit: n("default 50") }),
      run: (a) => {
        const { entries, projects, cursor } = brain.changesSince(a.cursor), limit = size(a.limit, 50, 1), over = entries.length - limit;
        if (over <= 0) return { entries: entries.map((e) => brief(e)), projects, cursor };
        if (!a.cursor) return { entries: entries.slice(-limit).map((e) => brief(e)), earlier: over, projects: projects.slice(-limit), cursor };
        // The rest comes next time: the cursor stops at the last one given.
        // (All that came in at one moment go together: the cursor is that moment.)
        let end = limit;
        while (end < entries.length && cameIn(entries[end]) === cameIn(entries[limit - 1])) end++;
        if (end === entries.length) return { entries: entries.map((e) => brief(e)), projects, cursor };
        const given = entries.slice(0, end), at = cameIn(given[limit - 1]);
        return { entries: given.map((e) => brief(e)), projects: projects.filter((p) => cameIn(p) <= at), cursor: at, more: entries.length - end };
      },
    },
  };
  const change = {
    brain_add: {
      description: "Add an entry: a session (what was done), a handoff (where the project stands and what's next, for the next session), a task, a decision (why, or a gotcha) or a note.",
      input: o({ type: types, project: s("slug, name or alias; a new one is registered"), title: s("one line"), body: s("markdown, optional"), tags: names("optional"), status }, ["type", "project", "title"]),
      run: (a) => {
        const had = new Set(brain.projectList.map((p) => p.id)), e = brain.add(a);
        if (had.has(e.project) || !had.size) return brief(e);
        return { ...brief(e), new_project: `"${e.project}" is new. If this belongs to one there was (${brain.projects().filter((p) => p.id !== e.project).slice(0, 8).map((p) => p.id).join(", ")}), move it: brain_update { id: "${e.id}", project: "..." }` };
      },
    },
    brain_update: {
      description: "Change an entry's title, body, tags, status or project. What you leave out stays.",
      input: o({ id: s("entry id"), title: s("the new title"), body: s("the new body, all of it"), tags: names("the new tags, all of them"), status, project: s("move it to this project") }, ["id"]),
      run: ({ id, ...rest }) => {
        const changes = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
        if (!Object.keys(changes).length) return { error: `nothing to change: give one of ${EDITABLE.join(", ")}` };
        const e = brain.update(id, changes);
        return e ? brief(e) : { error: `no entry "${id}"` };
      },
    },
    brain_project: { description: "Register or change a project: display name, aliases, and folder path endings (like Documents/GitHub/friedjs) so a session in that folder finds it.", input: o({ project: s("slug or name"), name: s("what to call it"), aliases: names("other names it goes by"), paths: names("folder path endings") }, ["project"]), run: (a) => brain.project(a.project, a) },
  };
  const tools = write ? { ...read, ...change } : read;
  // An argument no tool has (text for body) would be dropped without a word, and what it said with it.
  return /** @type {any} */ (Object.fromEntries(Object.entries(tools).map(([name, t]) => [name, {
    ...t,
    run: (a = {}) => {
      const takes = Object.keys(t.input.properties), odd = Object.keys(a).filter((k) => !takes.includes(k) && a[k] !== undefined);
      if (odd.length) throw new TypeError(`fried-brain: ${name} has no "${odd.join('", "')}"; it takes ${takes.join(", ") || "nothing"}. Nothing was done.`);
      return /** @type {any} */ (t).run(a);
    },
  }])));
}
