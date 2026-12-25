// examples/roots: a phone-first notes page drawn as three scoped roots
// (fried 0.27.0). The clock ticks every second and the composer redraws on
// every keystroke, yet the list of notes only redraws when a note is added
// or removed. Each area shows how many times it has been drawn.
import { state, ui, css, createRoot, island, uid } from "../../fried.js";

const s = css({
  page: "display:flex;flex-direction:column;gap:12px;min-height:calc(100dvh - max(0.75rem, env(safe-area-inset-top)) - max(0.75rem, env(safe-area-inset-bottom)))",
  bar: "display:flex;justify-content:space-between;align-items:baseline;border:1px solid var(--dim);padding:8px 10px",
  title: "letter-spacing:0.08em;text-transform:uppercase",
  count: "color:var(--dim);font-size:12px",
  list: "list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;flex:1",
  note: "display:flex;gap:10px;align-items:flex-start;border:1px solid var(--dim);padding:8px 10px;animation:in 240ms steps(4) both",
  "@keyframes in": "from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}",
  time: "color:var(--accent);font-weight:700;flex:none",
  text: "flex:1;overflow-wrap:anywhere",
  drop: "background:none;border:1px solid var(--dim);color:var(--ink);font:inherit;min-width:44px;min-height:44px;cursor:pointer",
  form: "position:sticky;bottom:0;display:flex;gap:8px;background:var(--ground);padding-top:8px",
  box: "flex:1;min-width:0;font:inherit;font-size:16px;color:var(--ink);background:var(--ground);border:1px solid var(--accent);padding:10px;border-radius:0",
  send: "font:inherit;min-width:64px;min-height:44px;background:var(--accent);color:var(--ground);border:0;cursor:pointer",
  empty: "color:var(--dim);padding:8px 10px",
});

const notes = state([
  { id: uid(), at: "09:05", text: "Standup: [[Board]] cards moved to Done" },
  { id: uid(), at: "11:40", text: "Called the printer about the resin order" },
]);
const draft = state("");
const now = state(new Date());
setInterval(() => { now.value = new Date(); }, 1000);

let draws = { clock: 0, list: 0, composer: 0 };
const hhmm = (d) => d.toTimeString().slice(0, 5);

function renderNote(n) {
  return ui("li", { key: n.id, class: s.note }, [
    ui("span", { key: "at", class: s.time }, [n.at]),
    ui("span", { key: "words", class: s.text }, [n.text]),
    ui("button", { key: "drop", class: s.drop, "aria-label": "Remove note", onclick: () => { notes.value = notes.value.filter((x) => x.id !== n.id); } }, ["×"]),
  ]);
}

function send(e) {
  e.preventDefault();
  const text = draft.value.trim();
  if (!text) return;
  notes.value = [...notes.value, { id: uid(), at: hhmm(new Date()), text }];
  draft.value = "";
}

createRoot(() => {
  draws.list++;
  return ui("main", { key: "page", class: s.page }, [
    island("clock", () => {
      draws.clock++;
      return ui("header", { key: "bar", class: s.bar }, [
        ui("span", { key: "title", class: s.title }, ["Notes " + now.value.toTimeString().slice(0, 8)]),
        ui("span", { key: "count", class: s.count }, ["clock drawn " + draws.clock]),
      ]);
    }),
    ui("p", { key: "list-count", class: s.count }, ["list drawn " + draws.list]),
    notes.value.length
      ? ui("ul", { key: "list", class: s.list }, notes.value.map(renderNote))
      : ui("p", { key: "none", class: s.empty }, ["Nothing logged yet."]),
    island("composer", () => {
      draws.composer++;
      return ui("form", { key: "form", class: s.form, onsubmit: send }, [
        ui("input", { key: "box", class: s.box, value: draft.value, placeholder: "Log a note…", "aria-label": "Log a note", enterkeyhint: "send", oninput: (e) => { draft.value = e.target.value; } }),
        ui("button", { key: "send", class: s.send, type: "submit" }, ["Log"]),
        ui("span", { key: "count", class: s.count, "aria-hidden": "true" }, [String(draws.composer)]),
      ]);
    }),
  ]);
}, document.getElementById("app"));
