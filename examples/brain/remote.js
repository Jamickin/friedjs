// The page's side of the brain's server: what the page shows is a copy of
// the file, and nothing changes in the copy until the server says it is in
// the file. Every write is a promise that fails, with words to show, when it
// isn't. No DOM here, so tests run it in Node against the real server.
import { createBrain, readBrainLog, brainProblem } from "../../addons/fried-brain.js";

/** An error with words for the page; `kind` is "key" (wrong or missing key), "away" (no answer), "stale" (changed elsewhere) or "refused". */
const problem = (kind, message) => Object.assign(new Error(message), { kind });
const MAX = 40_000_000; // characters a post may have: a little under what the server reads

/**
 * Reads the brain from its server.
 * @param {{ key: string, base?: string, fetch?: typeof fetch, waitMs?: number, onStatus?: (away: boolean) => void }} o
 */
export async function openRemoteBrain({ key, base = "", fetch: go = (...a) => fetch(...a), waitMs = 15_000, onStatus = () => {} }) {
  const headers = { authorization: "Bearer " + key, "content-type": "application/json" };

  async function ask(path, body) {
    const text = body === undefined ? undefined : JSON.stringify(body);
    if (text && text.length > MAX) throw problem("refused", "That is too long to save in one go.");
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), waitMs);
    let res, answer;
    try {
      res = await go(base + path, { method: text === undefined ? "GET" : "POST", headers, body: text, signal: stop.signal });
      answer = await res.text();
    } catch { throw problem("away", "The brain's server didn't answer."); }
    finally { clearTimeout(timer); }
    if (res.status === 401) throw problem("key", "The brain's server doesn't take this page's key. Open the address it prints when it starts.");
    let data = null;
    try { data = path === "/api/log" ? answer : JSON.parse(answer); } catch {}
    if (!res.ok || data === null) throw Object.assign(problem(res.status === 409 ? "stale" : "refused", "The brain's server said: " + String(data?.error || res.status).replace(/^fried-brain: /, "") + "."), { data });
    return data;
  }

  const brain = createBrain({ name: "fried-brain-remote" }); // never init(): the file is the copy that counts
  brain.load(readBrainLog(await ask("/api/log")));
  let cursor = brain.changesSince().cursor;
  const take = ({ projects = [], entries = [] }) => brain.merge({
    projects: projects.filter((p) => !brainProblem({ ...p, kind: "project" })),
    entries: entries.filter((e) => !brainProblem(e)),
  });

  // A new entry is made in a brain of its own, posted, and shown once it is in
  // the file. Pressed again after no answer it goes with the same id: if the
  // first one did arrive, there is still only one.
  const draft = createBrain({ name: "fried-brain-draft", source: "page" });
  let made = { of: "", records: /** @type {any[]} */ ([]) };
  draft.onWrite(({ record }) => made.records.push(record));

  const store = {
    async add(fields) {
      const of = JSON.stringify(fields);
      if (made.of !== of) {
        made = { of: "", records: [] };
        draft.load({ projects: brain.projectList, entries: [] });
        draft.add(fields); // (throws when something is missing)
        made.of = of;
      }
      const { records } = made, id = records[records.length - 1].id;
      take(await ask("/api/record", { records }));
      made = { of: "", records: [] };
      return brain.get(id);
    },
    async update(entry, set) {
      const was = Object.fromEntries(Object.keys(set).map((k) => [k, entry[k] ?? null]));
      try { take({ entries: [(await ask("/api/change", { id: entry.id, set, was })).entry] }); }
      catch (e) {
        if (e.kind !== "stale") throw e;
        if (e.data?.gone) { brain.remove(entry.id); throw problem("stale", "This entry was deleted elsewhere, so there is nothing left to change."); }
        take({ entries: [e.data.entry] });
        const now = (e.data.differs || []).map((k) => `${k} is now "${e.data.entry[k] ?? ""}"`).join(", ");
        throw problem("stale", `Someone changed this meanwhile: ${now}. Yours was not saved; what they wrote is shown.`);
      }
      return brain.get(entry.id);
    },
    async remove(entry) {
      try { await ask("/api/change", { id: entry.id, remove: true, updated: entry.updated }); }
      catch (e) {
        if (e.kind !== "stale") throw e;
        take({ entries: [e.data.entry] });
        throw problem("stale", "Someone changed this meanwhile, so it was not deleted. The newest is shown; delete it again if you still want to.");
      }
      brain.remove(entry.id);
    },
    async importLog({ projects, entries }) {
      const answer = await ask("/api/record", { records: [...projects.map((p) => ({ ...p, kind: "project" })), ...entries] });
      take(answer);
      return answer.taken;
    },
  };

  let away = false, bad = 0;
  /** Bring in what sessions wrote since the last time. */
  async function pull() {
    try {
      const changes = await ask("/api/changes?cursor=" + encodeURIComponent(cursor));
      if (changes.entries.length || changes.projects.length) take(changes);
      cursor = changes.cursor || cursor;
      // A change that is no record: something was deleted, by another page.
      if (changes.count !== undefined && changes.count !== brain.entries.length) brain.load(readBrainLog(await ask("/api/log")));
      bad = changes.bad || 0;
      if (away) onStatus(away = false);
    } catch { if (!away) onStatus(away = true); }
  }
  return { brain, store, pull, /** Lines of the file that could not be read, as of the last pull. */ get bad() { return bad; } };
}
