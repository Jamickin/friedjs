// The brain's page: projects along the top, then four tabs. Briefing is what
// a session reads before it starts (fried-brain's context, cut to a size you
// pick); Log is every entry, newest first; Find searches; Add writes one.
// Phone first: one column, everything wraps, nothing wider than the screen.
//
// No DOM here, only fried's virtual nodes, so tests can build the page in
// Node. app.js mounts it and passes `env` (copy, download, readFile, mode).
import { state, action, ui } from "../../fried.js";
import { BRAIN_TYPES, readBrainLog } from "../../addons/fried-brain.js";

const LABEL = { session: "work", handoff: "handoff", task: "task", decision: "decision", note: "note" };
const PLURAL = { session: "Work", handoff: "Handoffs", task: "Tasks", decision: "Decisions", note: "Notes" };
const BUDGETS = [2000, 6000, 12000];
const TABS = [["brief", "Briefing"], ["log", "Log"], ["find", "Find"], ["add", "Add"]];

const date = (iso) => {
  const d = new Date(iso);
  return isNaN(+d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const n = (x) => x.toLocaleString("en-GB");

/**
 * @param {ReturnType<typeof import("../../addons/fried-brain.js").createBrain>} brain
 * @param {{ mode?: string, copy?: (t: string) => Promise<any> | any, download?: (name: string, t: string) => void, readFile?: (f: any) => Promise<string> }} [env]
 */
export function createBrainApp(brain, env = {}) {
  const s = {
    tab: state("brief"), project: state(""), type: state(""), activeOnly: state(false),
    query: state(""), open: state(""), confirm: state(""), budget: state(6000),
    shown: state(40), notice: state(""),
    form: state({ type: "session", project: "", title: "", body: "", tags: "" }), formError: state(""),
  };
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
    setStatus: action("brainSetStatus", (id, status) => { brain.update(id, { status }); say(status === "done" ? "Marked done" : "Opened again"); }),
    askDelete: action("brainAskDelete", (id) => { s.confirm.value = id; }),
    cancelDelete: action("brainCancelDelete", () => { s.confirm.value = ""; }),
    reallyDelete: action("brainDelete", (id) => { brain.remove(id); s.confirm.value = ""; s.open.value = ""; say("Deleted"); }),
    setField: action("brainSetField", (k, v) => { s.form.value = { ...s.form.value, [k]: v }; s.formError.value = ""; }),
    save: action("brainSave", () => {
      const f = s.form.value;
      const project = f.project.trim() || s.project.value;
      if (!project) { s.formError.value = "Pick or type a project."; return null; }
      if (!f.title.trim()) { s.formError.value = "Give it a title."; return null; }
      let e;
      try { e = brain.add({ type: f.type, project, title: f.title, body: f.body, tags: f.tags }); }
      catch (err) { s.formError.value = String(err.message || err).replace(/^fried-brain: /, ""); return null; }
      s.form.value = { type: f.type, project: "", title: "", body: "", tags: "" };
      s.project.value = e.project; s.type.value = ""; s.activeOnly.value = false;
      s.tab.value = "log"; s.open.value = e.id;
      say("Saved");
      return e;
    }),
    copyBrief: async (text) => {
      try { await env.copy?.(text); say("Copied"); } catch { say("Couldn't copy here"); }
    },
    exportLog: () => { try { env.download?.("brain.jsonl", brain.toJSONL()); say("Exported"); } catch { say("This page can't download; use Copy log"); } },
    copyLog: async () => {
      try { await env.copy?.(brain.toJSONL()); say("Log copied"); } catch { say("Couldn't copy here"); }
    },
    importLog: async (file) => {
      if (!file || !env.readFile) return;
      try {
        const got = readBrainLog(await env.readFile(file));
        const taken = brain.merge(got);
        say(`Took ${taken} record${taken === 1 ? "" : "s"}${got.bad ? `, skipped ${got.bad} bad line${got.bad === 1 ? "" : "s"}` : ""}`);
      } catch { say("That file isn't a brain log"); }
    },
  };

  // ----- pieces

  const chip = (label, on, onclick, key, extra = "") => ui("button", { key, class: "chip" + (on ? " on" : "") + extra, "aria-pressed": on ? "true" : "false", onclick }, [label]);

  function projectBar() {
    const ps = brain.projects();
    return ui("nav", { key: "projects", class: "projects", "aria-label": "Projects" }, [
      chip("All", !s.project.value, () => a.setProject(""), "p-all"),
      ...ps.map((p) => chip(p.open ? `${p.name} · ${p.open} open` : p.name, s.project.value === p.id, () => a.setProject(p.id), "p-" + p.id)),
    ]);
  }

  function tabs() {
    return ui("nav", { key: "tabs", class: "tabs", role: "tablist" }, TABS.map(([id, label]) =>
      ui("button", { key: "tab-" + id, role: "tab", class: "tab" + (s.tab.value === id ? " on" : ""), "aria-selected": s.tab.value === id ? "true" : "false", onclick: () => a.setTab(id) }, [label])));
  }

  function briefTab() {
    const all = !s.project.value;
    const out = all ? brain.overview({ days: 365, maxChars: s.budget.value }) : brain.context(s.project.value, { maxChars: s.budget.value });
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
        !s.project.value ? ui("span", { key: "pj", class: "dim" }, [brain.findProject(e.project)?.name || e.project]) : null,
      ]),
      ui("span", { key: "title", class: "title" + (e.status === "done" || e.status === "dropped" ? " struck" : "") }, [e.title]),
      snippet && !open ? ui("span", { key: "snip", class: "snip" }, [snippet]) : null,
    ]);
    if (!open) return ui("li", { key: "e-" + e.id, class: "entry" }, [head]);
    const full = brain.get(e.id) || e;
    const asking = s.confirm.value === e.id;
    return ui("li", { key: "e-" + e.id, class: "entry open" }, [
      head,
      ui("div", { key: "body", class: "entry-body" }, [
        full.body ? ui("pre", { key: "text", class: "text" }, [full.body]) : ui("p", { key: "nobody", class: "dim small" }, ["No more to it than the title."]),
        full.tags?.length ? ui("p", { key: "tags", class: "tags" }, full.tags.map((t) => ui("span", { key: "t-" + t, class: "tag" }, ["#" + t]))) : null,
        ui("p", { key: "id", class: "dim small id" }, ["id ", ui("code", { key: "code" }, [full.id])]),
        ui("div", { key: "acts", class: "row wrap" }, asking ? [
          ui("span", { key: "sure", class: "warn" }, ["Delete this entry?"]),
          ui("button", { key: "yes", class: "btn danger", onclick: () => a.reallyDelete(full.id) }, ["Yes, delete"]),
          ui("button", { key: "no", class: "btn", onclick: () => a.cancelDelete() }, ["Keep it"]),
        ] : [
          full.type === "task" && full.status !== "done" ? ui("button", { key: "done", class: "btn", onclick: () => a.setStatus(full.id, "done") }, ["Mark done"]) : null,
          full.type === "task" && full.status === "done" ? ui("button", { key: "reopen", class: "btn", onclick: () => a.setStatus(full.id, "open") }, ["Open again"]) : null,
          ui("button", { key: "del", class: "btn quiet", onclick: () => a.askDelete(full.id) }, ["Delete"]),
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
          results[0].partial ? ui("p", { key: "partial", class: "warn small" }, ["Nothing has every word; these have most of them."]) : null,
          ui("ul", { key: "found", class: "entries" }, results.map((r) => entryRow(brain.get(r.id) || r, r.snippet))),
        ])
        : ui("p", { key: "nothing", class: "dim empty" }, ["Nothing found."]),
    ]);
  }

  function addTab() {
    const f = s.form.value;
    const projectValue = f.project || (s.project.value ? brain.findProject(s.project.value)?.name || s.project.value : "");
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
      ui("button", { key: "save", class: "btn primary", onclick: () => a.save() }, ["Save " + LABEL[f.type]]),
    ]);
  }

  function dataBar() {
    return ui("footer", { key: "data", class: "data" }, [
      ui("p", { key: "where", class: "dim small" }, [env.mode || "Kept in memory only."]),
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
        ui("span", { key: "count", class: "dim small" }, [`${n(total)} entries · ${n(projects)} project${projects === 1 ? "" : "s"}`]),
      ]),
      projectBar(),
      tabs(),
      ui("main", { key: "main" }, [body]),
      dataBar(),
      s.notice.value ? ui("div", { key: "notice", class: "notice", role: "status" }, [s.notice.value]) : null,
    ]);
  }

  return { view, actions: a, state: s };
}
