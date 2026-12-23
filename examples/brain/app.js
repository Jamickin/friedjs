// Starts the brain page. Served by examples/brain/server.mjs (with its
// ?token=) it reads and writes the brain file on that computer, the one
// sessions read through the tools; opened anywhere else it keeps its own
// brain in this browser (IndexedDB), starting from a small sample.
import { mount, action } from "../../fried.js";
import { createBrain, readBrainLog } from "../../addons/fried-brain.js";
import { createBrainApp } from "./view.js";
import { sampleBrain } from "./samples.js";

const token = new URLSearchParams(location.search).get("token");
const auth = { authorization: "Bearer " + token, "content-type": "application/json" };

async function fromServer() {
  const res = await fetch("/api/log", { headers: auth });
  if (!res.ok) throw new Error("server said " + res.status);
  const brain = createBrain({ name: "fried-brain-remote" }); // never init(): the file is the copy that counts
  brain.load(readBrainLog(await res.text()));
  let applying = false, cursor = brain.changesSince().cursor;
  // What this page writes goes to the file; what sessions write comes back every 15 s.
  brain.onWrite(({ record }) => {
    if (applying) return;
    fetch("/api/record", { method: "POST", headers: auth, body: JSON.stringify({ record }) }).catch(() => {});
  });
  const pull = action("brainPullChanges", (changes) => { applying = true; try { brain.merge(changes); } finally { applying = false; } });
  setInterval(async () => {
    try {
      const r = await fetch("/api/changes?cursor=" + encodeURIComponent(cursor), { headers: auth });
      if (!r.ok) return;
      const changes = await r.json();
      if (changes.entries.length || changes.projects.length) pull(changes);
      cursor = changes.cursor || cursor;
    } catch {}
  }, 15000);
  return { brain, mode: "Saved to the brain file on this computer. Sessions read the same file." };
}

async function inBrowser() {
  const brain = createBrain({ name: "fried-brain-example" });
  let kept = true;
  try {
    await Promise.race([brain.init(), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 2000))]);
  } catch { kept = false; }
  if (!brain.entries.length) brain.merge(sampleBrain());
  return { brain, mode: kept ? "Kept in this browser. Export or copy the log to move it." : "Kept in memory only: this page can't save here. Export or copy the log to keep it." };
}

// A page that is reloaded for a new version (a hosted preview) puts back
// the tab, project, search and unsent form it had, where the host offers it.
const hot = /** @type {any} */ (globalThis).claude?.hot;

async function start(kept = {}) {
  let started = null;
  if (token) { try { started = await fromServer(); } catch {} }
  if (!started) started = await inBrowser();
  const app = createBrainApp(started.brain, {
    mode: started.mode,
    copy: (text) => navigator.clipboard.writeText(text),
    // A hosted preview's frame refuses downloads: there, Copy log alone.
    download: hot ? undefined : (name, text) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" }));
      a.download = name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    readFile: (file) => file.text(),
  });
  const s = app.state;
  if (kept.tab) s.tab.value = kept.tab;
  if (kept.project && started.brain.findProject(kept.project)) s.project.value = kept.project;
  if (typeof kept.query === "string") s.query.value = kept.query;
  if (kept.form && typeof kept.form === "object") s.form.value = { ...s.form.value, ...kept.form };
  hot?.snapshot?.(() => ({ tab: s.tab.value, project: s.project.value, query: s.query.value, form: s.form.value }));
  mount(app.view, document.getElementById("app"));
}

if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
