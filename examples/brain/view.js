// The brain's page: projects along the top, then four tabs. Briefing is what
// a session reads before it starts (fried-brain's context, cut to a size you
// pick); Log is every entry, newest first; Find searches; Add writes one.
// Phone first: one column, everything wraps, nothing wider than the screen.
//
// No DOM here, only fried's virtual nodes, so tests can build the page in
// Node. app.js mounts it and passes `env` (copy, download, readFile, mode,
// `away`: the server doesn't answer just now, and `store`: where writes go
// when that is not the brain itself).
import { state, action, ui } from "../../fried.js";
import { BRAIN_TYPES, readBrainLog, projectTitle } from "../../addons/fried-brain.js";

const LABEL = { session: "work", handoff: "handoff", task: "task", decision: "decision", note: "note" };
const PLURAL = { session: "Work", handoff: "Handoffs", task: "Tasks", decision: "Decisions", note: "Notes" };
const BUDGETS = [2000, 6000, 12000];
const TABS = [["brief", "Briefing"], ["log", "Log"], ["find", "Find"], ["add", "Add"]];

const date = (iso) => {
  const d = new Date(iso);
  return isNaN(+d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const n = (x) => x.toLocaleString("en-GB");
const said = (err) => String(err?.message || err).replace(/^fried-brain: /, "");
const NOTHING = { type: "session", project: /** @type {string | null} */ (null), title: "", body: "", tags: "" };

/**
 * What stands in front of a brain that can't be opened: the box for the
 * server's key, or a button to try again when the server doesn't answer.
 * @param {{ why: "key" | "wrong" | "away", onKey?: (key: string) => void, onRetry?: () => void }} o
 */
export function createDoor({ why, onKey, onRetry }) {
  const typed = state(""), error = state("");
  const setTyped = action("brainTypeKey", (v) => { typed.value = v; error.value = ""; });
  const open = action("brainOpenDoor", () => {
    // The key, or the whole address it came in.
    const text = typed.value.trim(), inAddress = /[?&]token=([^&#\s]*)/.exec(text);
    let key = text;
    if (inAddress) { try { key = decodeURIComponent(inAddress[1]); } catch { key = inAddress[1]; } }
    if (!key) { error.value = "Paste the key first."; return; }
    onKey?.(key);
  });
  const view = () => ui("div", { key: "app", class: "app" }, [
    ui("header", { key: "bar", class: "bar" }, [ui("h1", { key: "name" }, ["▚ brain"])]),
    ui("main", { key: "door", class: "pane door" }, why === "away" ? [
      ui("p", { key: "what", class: "warn", role: "alert" }, ["The brain's server didn't answer."]),
      ui("p", { key: "how", class: "hint" }, ["Check that it is running, and that this phone or computer is on the same network. Nothing is lost: the brain is in its file."]),
      ui("button", { key: "retry", class: "btn primary", onclick: () => onRetry?.() }, ["Try again"]),
    ] : [
      ui("p", { key: "what", class: why === "wrong" ? "warn" : "", role: why === "wrong" ? "alert" : null }, [why === "wrong" ? "That key isn't the right one for this brain." : "This brain needs its key."]),
      ui("p", { key: "how", class: "hint" }, ["The server prints it when it starts, at the end of the address to open. It is also in the file brain.token, beside the brain."]),
      ui("label", { key: "keyField", class: "field" }, [
        ui("span", { key: "l", class: "dim" }, ["Key, or the whole address"]),
        ui("input", { key: "keyInput", type: "text", value: typed.value, autocomplete: "off", autocapitalize: "none", spellcheck: "false", oninput: (ev) => setTyped(ev.target.value), onkeydown: (ev) => { if (ev.key === "Enter") open(); } }, []),
      ]),
      error.value ? ui("p", { key: "err", class: "warn", role: "alert" }, [error.value]) : null,
      ui("button", { key: "openDoor", class: "btn primary", onclick: () => open() }, ["Open the brain"]),
    ]),
  ]);
  return { view, state: { typed, error } };
}

/**
 * @param {ReturnType<typeof import("../../addons/fried-brain.js").createBrain>} brain
 * @param {{ mode?: string | (() => string), away?: () => boolean, store?: { add: (f: any) => any, update: (e: any, set: any) => any, remove: (e: any) => any, importLog: (got: any) => any }, copy?: (t: string) => Promise<any> | any, download?: (name: string, t: string) => void, readFile?: (f: any) => Promise<string> }} [env]
 */
export function createBrainApp(brain, env = {}) {
  const s = {
    tab: state("brief"), project: state(""), type: state(""), activeOnly: state(false),
    query: state(""), open: state(""), confirm: state(""), budget: state(6000),
    shown: state(40), notice: state(""),
    form: state({ ...NOTHING }), formError: state(""), busy: state(""), problem: state(""),
  };
  const store = env.store || {
    add: (f) => brain.add(f), update: (e, set) => brain.update(e.id, set), remove: (e) => brain.remove(e.id), importLog: (got) => brain.merge(got),
  };
  // Runs a write and then says how it went, whether the answer is there at
  // once (this browser's own brain) or comes later (the server's). One at a
  // time, so a second tap can't send it twice.
  function send(what, write, done, failed) {
    if (s.busy.value) return null;
    s.problem.value = "";
    let out;
    try { out = write(); } catch (err) { failed(err); return null; }
    if (typeof out?.then !== "function") return done(out);
    s.busy.value = what;
    return out.then(action("brainWritten", (r) => { s.busy.value = ""; return done(r); }), action("brainNotWritten", (err) => { s.busy.value = ""; failed(err); return null; }));
  }
  const problem = (lead) => (err) => { s.notice.value = ""; s.problem.value = lead + said(err); };
  let noticeTimer = null;
  const say = (text) => {
    s.notice.value = text;
    clearTimeout(noticeTimer);
    if (text) noticeTimer = setTimeout(() => { s.notice.value = ""; }, 2500);
  };

  const a = {
    setTab: action("brainSetTab", (tab) => { s.tab.value = tab; s.confirm.value = ""; s.formError.value = ""; }),
    setProject: action("brainSetProject", (id) => { s.project.value = id; s.open.value = ""; s.shown.value = 40; s.confirm.value = ""; }),
    setType: action("brainSetType", (t) => { s.type.value = t; s.shown.value = 40; if (t !== "task") s.activeOnly.value = false; }),
    toggleActive: action("brainToggleActive", () => { s.activeOnly.value = !s.activeOnly.value; }),
    setQuery: action("brainSetQuery", (q) => { s.query.value = q; s.open.value = ""; }),
    toggleOpen: action("brainToggleOpen", (id) => { s.open.value = s.open.value === id ? "" : id; s.confirm.value = ""; }),
    setBudget: action("brainSetBudget", (b) => { s.budget.value = b; }),
    more: action("brainShowMore", () => { s.shown.value += 40; }),
    setProblem: action("brainSetProblem", (text) => { s.problem.value = text; }),
    setStatus: action("brainSetStatus", (e, status) => send(e.id, () => store.update(e, { status }), () => say(status === "done" ? "Marked done" : "Opened again"), problem("Not changed. "))),
    askDelete: action("brainAskDelete", (id) => { s.confirm.value = id; }),
    cancelDelete: action("brainCancelDelete", () => { s.confirm.value = ""; }),
    reallyDelete: action("brainDelete", (e) => send(e.id, () => store.remove(e), () => { s.confirm.value = ""; s.open.value = ""; say("Deleted"); }, (err) => { s.confirm.value = ""; problem("Not deleted. ")(err); })),
    setField: action("brainSetField", (k, v) => { s.form.value = { ...s.form.value, [k]: v }; s.formError.value = ""; }),
    save: action("brainSave", () => {
      const f = s.form.value;
      // (null: the box was left as it was, with the project picked above.)
      const project = f.project === null ? s.project.value : f.project.trim();
      if (!project) { s.formError.value = "Pick or type a project."; return null; }
      if (!f.title.trim()) { s.formError.value = "Give it a title."; return null; }
      s.formError.value = "";
      return send("save", () => store.add({ type: f.type, project, title: f.title, body: f.body, tags: f.tags }), (e) => {
        // (What was typed while it was on its way stays.)
        if (s.form.value === f) s.form.value = { ...NOTHING, type: f.type };
        if (s.tab.value === "add") {
          s.project.value = e.project; s.type.value = ""; s.activeOnly.value = false;
          s.tab.value = "log"; s.open.value = e.id;
        }
        say("Saved");
        return e;
      }, (err) => { s.formError.value = "Not saved. " + said(err) + " What you typed is still here."; });
    }),
    copyBrief: async (text) => {
      try { await env.copy?.(text); say("Copied"); } catch { say("Couldn't copy here"); }
    },
    exportLog: async () => { try { await env.download?.("brain.jsonl", brain.toJSONL()); say("Exported"); } catch { say("Nothing was saved here; use Copy log"); } },
    copyLog: async () => {
      try { await env.copy?.(brain.toJSONL()); say("Log copied"); } catch { say("Couldn't copy here"); }
    },
    importLog: async (file) => {
      if (!file || !env.readFile) return;
      let got;
      try { got = readBrainLog(await env.readFile(file)); } catch (err) { problem("That file couldn't be read. ")(err); return; }
      if (!got.projects.length && !got.entries.length) { s.problem.value = "That file isn't a brain log: there is no record in it."; return; }
      await send("import", () => store.importLog(got),
        (taken) => say(`Took ${taken} record${taken === 1 ? "" : "s"}${got.bad ? `, skipped ${got.bad} bad line${got.bad === 1 ? "" : "s"}` : ""}`),
        problem("Not imported. "));
    },
  };

  // ----- pieces

  const titleOf = (id) => projectTitle(brain.findProject(id) || { name: id });
  const chip = (label, on, onclick, key, extra = "") => ui("button", { key, class: "chip" + (on ? " on" : "") + extra, "aria-pressed": on ? "true" : "false", onclick }, [label]);

  function projectBar() {
    const ps = brain.projects();
    return ui("nav", { key: "projects", class: "projects", "aria-label": "Projects" }, [
      chip("All", !s.project.value, () => a.setProject(""), "p-all"),
      ...ps.map((p) => chip(p.open ? `${projectTitle(p)} · ${p.open} open` : projectTitle(p), s.project.value === p.id, () => a.setProject(p.id), "p-" + p.id)),
    ]);
  }

  function tabs() {
    return ui("nav", { key: "tabs", class: "tabs", role: "tablist" }, TABS.map(([id, label]) =>
      ui("button", { key: "tab-" + id, role: "tab", class: "tab" + (s.tab.value === id ? " on" : ""), "aria-selected": s.tab.value === id ? "true" : "false", onclick: () => a.setTab(id) }, [label])));
  }

  function briefTab() {
    if (!brain.entries.length && !brain.projectList.length) return ui("section", { key: "brief", class: "pane" }, [
      ui("p", { key: "newBrain", class: "hint" }, ["Nothing in this brain yet. Write the first entry, bring one in with Import log below, or let a session start it: it writes here through the brain's tools (examples/brain/README.md says how to connect them)."]),
      ui("button", { key: "firstEntry", class: "btn primary", onclick: () => a.setTab("add") }, ["Add the first entry"]),
    ]);
    const all = !s.project.value;
    const out = all ? brain.overview({ days: 365, maxChars: s.budget.value, tools: true }) : brain.context(s.project.value, { maxChars: s.budget.value, tools: true });
    const pct = Math.min(100, Math.round((out.chars / s.budget.value) * 100));
    return ui("section", { key: "brief", class: "pane" }, [
      ui("p", { key: "briefWhat", class: "hint" }, [all
        ? "What's happening across projects. Pick one above for the briefing a session reads before it starts."
        : "What a session reads before it starts on this project: the latest handoff, open tasks, decisions and work since."]),
      ui("div", { key: "budget", class: "row wrap" }, [
        ui("span", { key: "budgetLabel", class: "dim" }, ["Size"]),
        ...BUDGETS.map((b) => chip(n(b), s.budget.value === b, () => a.setBudget(b), "b-" + b)),
      ]),
      ui("div", { key: "meter", class: "meter", "aria-hidden": "true" }, [ui("div", { key: "meterFill", class: "fill", style: `width:${pct}%` }, [])]),
      ui("p", { key: "meterText", class: "dim small" }, [`${n(out.chars)} of ${n(s.budget.value)} characters, about ${n(out.tokens)} tokens${out.truncated ? ". Some left out; it says where." : ""}`]),
      ui("pre", { key: "briefText", class: "brief" }, [out.text]),
      ui("button", { key: "copyBrief", class: "btn", onclick: () => a.copyBrief(out.text) }, ["Copy briefing"]),
    ]);
  }

  function entryRow(e, snippet) {
    const open = s.open.value === e.id;
    const status = e.status ? ui("span", { key: "st", class: "status " + e.status }, [e.status]) : null;
    const head = ui("button", { key: "head", class: "entry-head", "aria-expanded": open ? "true" : "false", onclick: () => a.toggleOpen(e.id) }, [
      ui("span", { key: "meta", class: "meta" }, [
        ui("span", { key: "ty", class: "type " + e.type }, ["[" + LABEL[e.type] + "]"]),
        status,
        ui("span", { key: "dt", class: "dim" }, [date(e.ts)]),
        !s.project.value ? ui("span", { key: "pj", class: "dim" }, [titleOf(e.project)]) : null,
      ]),
      ui("span", { key: "title", class: "title" + (e.status === "done" || e.status === "dropped" ? " struck" : "") }, [e.title]),
      snippet && !open ? ui("span", { key: "snip", class: "snip" }, [snippet]) : null,
    ]);
    if (!open) return ui("li", { key: "e-" + e.id, class: "entry" }, [head]);
    const full = brain.get(e.id) || e;
    const asking = s.confirm.value === e.id, busy = !!s.busy.value;
    return ui("li", { key: "e-" + e.id, class: "entry open" }, [
      head,
      ui("div", { key: "body", class: "entry-body" }, [
        full.body ? ui("pre", { key: "text", class: "text" }, [full.body]) : ui("p", { key: "nobody", class: "dim small" }, ["No more to it than the title."]),
        full.tags?.length ? ui("p", { key: "tags", class: "tags" }, full.tags.map((t) => ui("span", { key: "t-" + t, class: "tag" }, ["#" + t]))) : null,
        ui("p", { key: "id", class: "dim small id" }, ["id ", ui("code", { key: "code" }, [full.id])]),
        ui("div", { key: "acts", class: "row wrap" }, asking ? [
          ui("span", { key: "sure", class: "warn" }, ["Delete this entry?"]),
          ui("button", { key: "yes", class: "btn danger", disabled: busy, onclick: () => a.reallyDelete(full) }, [busy ? "Deleting…" : "Yes, delete"]),
          ui("button", { key: "no", class: "btn", disabled: busy, onclick: () => a.cancelDelete() }, ["Keep it"]),
        ] : [
          full.type === "task" && full.status !== "done" ? ui("button", { key: "done", class: "btn", disabled: busy, onclick: () => a.setStatus(full, "done") }, ["Mark done"]) : null,
          full.type === "task" && full.status === "done" ? ui("button", { key: "reopen", class: "btn", disabled: busy, onclick: () => a.setStatus(full, "open") }, ["Open again"]) : null,
          ui("button", { key: "del", class: "btn quiet", disabled: busy, onclick: () => a.askDelete(full.id) }, ["Delete"]),
        ]),
      ]),
    ]);
  }

  function logTab() {
    const filter = { project: s.project.value || undefined, type: s.type.value || undefined, status: s.activeOnly.value ? "active" : undefined };
    const rows = brain.list({ ...filter, limit: s.shown.value + 1 });
    const more = rows.length > s.shown.value;
    return ui("section", { key: "log", class: "pane" }, [
      ui("div", { key: "types", class: "row wrap" }, [
        chip("All", !s.type.value, () => a.setType(""), "ty-all"),
        ...BRAIN_TYPES.map((t) => chip(PLURAL[t], s.type.value === t, () => a.setType(t), "ty-" + t)),
        s.type.value === "task" ? chip("Open only", s.activeOnly.value, () => a.toggleActive(), "ty-active", " toggle") : null,
      ]),
      rows.length
        ? ui("ul", { key: "entries", class: "entries" }, rows.slice(0, s.shown.value).map((e) => entryRow(e)))
        : ui("p", { key: "none", class: "dim empty" }, ["Nothing here yet."]),
      more ? ui("button", { key: "more", class: "btn", onclick: () => a.more() }, ["Show more"]) : null,
    ]);
  }

  function findTab() {
    const q = s.query.value;
    const results = q.trim() ? brain.search(q, { project: s.project.value || undefined, limit: 30 }) : [];
    return ui("section", { key: "find", class: "pane" }, [
      ui("label", { key: "qLabel", class: "field" }, [
        ui("span", { key: "ql", class: "dim" }, [s.project.value ? "Search this project" : "Search every project"]),
        ui("input", { key: "q", type: "search", value: q, placeholder: 'words, or "a phrase"', autocomplete: "off", oninput: (ev) => a.setQuery(ev.target.value) }, []),
      ]),
      !q.trim() ? ui("p", { key: "qHint", class: "dim small" }, ["Titles count most, then tags, then the text. Every word must be there."])
        : results.length ? ui("div", { key: "res", class: "results" }, [
          results[0].partial ? ui("p", { key: "partial", class: "warn small" }, ["Nothing has every word; these come closest."]) : null,
          ui("ul", { key: "found", class: "entries" }, results.map((r) => entryRow(brain.get(r.id) || r, r.snippet))),
        ])
        : ui("p", { key: "nothing", class: "dim empty" }, ["Nothing found."]),
    ]);
  }

  function addTab() {
    const f = s.form.value;
    const projectValue = f.project ?? (s.project.value ? titleOf(s.project.value) : "");
    const saving = s.busy.value === "save";
    return ui("section", { key: "add", class: "pane" }, [
      ui("div", { key: "addTypes", class: "row wrap", role: "radiogroup", "aria-label": "Kind" }, BRAIN_TYPES.map((t) =>
        ui("button", { key: "at-" + t, role: "radio", class: "chip" + (f.type === t ? " on" : ""), "aria-checked": f.type === t ? "true" : "false", onclick: () => a.setField("type", t) }, [LABEL[t]]))),
      ui("label", { key: "fProject", class: "field" }, [
        ui("span", { key: "l", class: "dim" }, ["Project"]),
        ui("input", { key: "i", list: "brain-projects", value: projectValue, placeholder: "a project, new or old", oninput: (ev) => a.setField("project", ev.target.value) }, []),
        ui("datalist", { key: "dl", id: "brain-projects" }, brain.projects().map((p) => ui("option", { key: "o-" + p.id, value: p.name }, []))),
      ]),
      ui("label", { key: "fTitle", class: "field" }, [
        ui("span", { key: "l", class: "dim" }, ["Title"]),
        ui("input", { key: "i", value: f.title, placeholder: "one line", oninput: (ev) => a.setField("title", ev.target.value) }, []),
      ]),
      ui("label", { key: "fBody", class: "field" }, [
        ui("span", { key: "l", class: "dim" }, ["Text"]),
        ui("textarea", { key: "i", rows: "6", value: f.body, placeholder: "what, why, what's next", oninput: (ev) => a.setField("body", ev.target.value) }, []),
      ]),
      ui("label", { key: "fTags", class: "field" }, [
        ui("span", { key: "l", class: "dim" }, ["Tags"]),
        ui("input", { key: "i", value: f.tags, placeholder: "comma, separated", oninput: (ev) => a.setField("tags", ev.target.value) }, []),
      ]),
      s.formError.value ? ui("p", { key: "err", class: "warn", role: "alert" }, [s.formError.value]) : null,
      ui("button", { key: "save", class: "btn primary", disabled: !!s.busy.value, onclick: () => a.save() }, [saving ? "Saving…" : "Save " + LABEL[f.type]]),
    ]);
  }

  function dataBar() {
    return ui("footer", { key: "data", class: "data" }, [
      ui("p", { key: "where", class: "dim small" }, [(typeof env.mode === "function" ? env.mode() : env.mode) || "Kept in memory only."]),
      ui("div", { key: "dataBtns", class: "row wrap" }, [
        env.download ? ui("button", { key: "export", class: "btn quiet", onclick: () => a.exportLog() }, ["Export log"]) : null,
        ui("button", { key: "copyLog", class: "btn quiet", onclick: () => a.copyLog() }, ["Copy log"]),
        ui("label", { key: "import", class: "btn quiet file" }, ["Import log", ui("input", { key: "file", type: "file", accept: ".jsonl,.json,.txt,application/json,text/plain", onchange: (ev) => { a.importLog(ev.target.files?.[0]); ev.target.value = ""; } }, [])]),
      ]),
    ]);
  }

  function view() {
    const total = brain.entries.length, projects = brain.projectList.length;
    const body = s.tab.value === "log" ? logTab() : s.tab.value === "find" ? findTab() : s.tab.value === "add" ? addTab() : briefTab();
    return ui("div", { key: "app", class: "app" }, [
      ui("header", { key: "bar", class: "bar" }, [
        ui("h1", { key: "name" }, ["▚ brain"]),
        ui("span", { key: "count", class: "dim small" }, [`${n(total)} entr${total === 1 ? "y" : "ies"} · ${n(projects)} project${projects === 1 ? "" : "s"}`]),
      ]),
      env.away?.() ? ui("p", { key: "away", class: "warn small", role: "status" }, ["No answer from the brain's server: this may be behind, and nothing can be saved until it is back."]) : null,
      projectBar(),
      tabs(),
      ui("main", { key: "main" }, [body]),
      dataBar(),
      s.problem.value ? ui("div", { key: "problem", class: "problem", role: "alert" }, [
        ui("p", { key: "problemText" }, [s.problem.value]),
        ui("button", { key: "problemOk", class: "btn", onclick: () => a.setProblem("") }, ["OK"]),
      ]) : s.notice.value ? ui("div", { key: "notice", class: "notice", role: "status" }, [s.notice.value]) : null,
    ]);
  }

  return { view, actions: a, state: s };
}
