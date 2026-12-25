// Starts the brain page. Served by examples/brain/server.mjs (with its
// ?token=) it reads and writes the brain file on that computer, the one
// sessions read through the tools; opened anywhere else it keeps its own
// brain in this browser (IndexedDB), starting from a small sample.
import { mount, state, action } from "../../fried.js";
import { createBrain } from "../../addons/fried-brain.js";
import { createDatabase } from "../../addons/fried-db.js";
import { createBrainApp, createDoor } from "./view.js";
import { openRemoteBrain } from "./remote.js";
import { sampleBrain } from "./samples.js";

const token = new URLSearchParams(location.search).get("token"); // null: this page isn't the server's
const mode = state("");
const setMode = action("brainSetMode", (text) => { mode.value = text; });
const away = state(false);
const setAway = action("brainSetAway", (now) => { away.value = now; });
let trouble = (text) => { console.error(text); };

async function fromServer() {
  const here = () => "Saved to the brain file on the computer that serves this page. Sessions read the same file."
    + (remote?.bad ? ` ${remote.bad} line${remote.bad === 1 ? "" : "s"} in that file could not be read, so what ${remote.bad === 1 ? "it" : "they"} held isn't shown; nothing was taken out of the file.` : "");
  /** @type {any} */
  let remote = null;
  remote = await openRemoteBrain({
    key: token,
    onStatus: setAway,
  });
  await remote.pull();
  setMode(here());
  // What this page writes goes to the file; what sessions write comes back every 15 s.
  setInterval(remote.pull, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) remote.pull(); });
  return remote;
}

async function inBrowser() {
  // (onError: a write the browser refused, its storage full.)
  const db = /** @type {any} */ (createDatabase)("fried-brain-example", ["projects", "entries"], {
    onError: () => trouble("This browser couldn't save that. Copy the log to keep it before you close the page."),
  });
  const brain = createBrain({ db });
  const kept = "Kept in this browser. Export or copy the log to move it.";
  // The sample is for a brain that never had anything in it: one whose entries
  // were all deleted still has its projects, and stays as it is.
  const begin = action("brainBegin", () => { if (!brain.entries.length && !brain.projectList.length) brain.merge(sampleBrain()); });
  const opened = brain.init().then(() => { begin(); return kept; }, () => { begin(); return "Kept in memory only: this page can't save here. Export or copy the log to keep it."; });
  setMode("Opening what this browser has kept…");
  opened.then(setMode);
  await Promise.race([opened, new Promise((go) => setTimeout(go, 2000))]);
  return { brain, store: undefined };
}

// The browser's clipboard is there only on https or on this computer, and may
// say no; a page opened from a phone over the home network copies the old way.
async function copy(text) {
  try { return await navigator.clipboard.writeText(text); } catch {}
  const box = document.createElement("textarea");
  box.value = text; box.readOnly = true;
  box.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
  document.body.append(box);
  box.select(); box.setSelectionRange(0, text.length);
  const done = document.execCommand("copy");
  box.remove();
  if (!done) throw new Error("no copy here");
}

// A page that is reloaded for a new version (a hosted preview) puts back
// the tab, project, search and unsent form it had, where the host offers it.
const hot = /** @type {any} */ (globalThis).claude?.hot;
const place = () => document.getElementById("app");

async function start(kept = {}) {
  let started;
  if (token !== null) {
    const door = (why) => mount(createDoor({ why, onKey: (key) => { location.search = "?token=" + encodeURIComponent(key); }, onRetry: () => start(kept) }).view, place());
    if (!token) return door("key");
    try { started = await fromServer(); } catch (e) { return door(e.kind === "key" ? "wrong" : "away"); }
  } else started = await inBrowser();
  const app = createBrainApp(started.brain, {
    mode: () => mode.value,
    away: () => away.value,
    store: started.store,
    copy,
    download: async (name, text) => {
      // (A hosted preview's frame refuses downloads, but may save a file itself.)
      const host = /** @type {any} */ (globalThis).claude;
      if (host?.use) return (await host.use("downloads")).save({ filename: name, data: text });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" }));
      a.download = name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    readFile: (file) => file.text(),
  });
  trouble = app.actions.setProblem;
  const s = app.state;
  if (kept.tab) s.tab.value = kept.tab;
  if (kept.project && started.brain.findProject(kept.project)) s.project.value = kept.project;
  if (typeof kept.query === "string") s.query.value = kept.query;
  if (kept.form && typeof kept.form === "object") s.form.value = { ...s.form.value, ...kept.form };
  hot?.snapshot?.(() => ({ tab: s.tab.value, project: s.project.value, query: s.query.value, form: s.form.value }));
  mount(app.view, place());
}

if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
