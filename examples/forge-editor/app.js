// The Forge editor: change a site without code. The site is plain data
// (fried-forge); the editor round it is a fried app drawn in the look of a
// fried game (characters, rules made of ═ and ─, [x] boxes), and the preview
// beside it is the real site, ordinary HTML and CSS. Phones get the preview
// on top and the settings under it; a computer gets them side by side.
//
// Save draft keeps your changes in this browser. Publish shows what changed,
// asks once more, and hands the site's files to a commit function. Here that
// function only pretends (memoryCommit): nothing leaves the page. Pointed at
// a real repo (gitHubCommit, run on a small server that holds the token),
// the commit lands in Git and Netlify builds the site from it.
import { mount, state, action, ui, onRender } from "../../fried.js";
import { createForge, memoryCommit, safeImage } from "../../addons/fried-forge.js";
import { SECTIONS, SNIPPETS, THEME, SITE_CSS, SAMPLE_PICTURES, demoSite } from "./sections.js";

const forge = createForge({ sections: SECTIONS, snippets: SNIPPETS, themeSettings: THEME, css: SITE_CSS });

// ------------------------------------------------------------ storage

const KEY = { draft: "fried-forge:draft", live: "fried-forge:live", log: "fried-forge:commits", look: "fried-forge:look" };
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  drop(k) { try { localStorage.removeItem(k); } catch { /* no storage here */ } },
};
const loadOr = (k, make) => { const v = store.get(k); try { return v ? forge.loadSite(v) : make(); } catch { return make(); } };

const site = state(loadOr(KEY.draft, () => demoSite(forge)));
const savedJson = state(store.get(KEY.draft) ? JSON.stringify(site.value) : null);
const live = state(store.get(KEY.live) ? loadOr(KEY.live, () => null) : null);
const commits = state(store.get(KEY.log) ?? []);
const pageId = state(site.value.pages[0].id);
const view = state({ kind: "page" });            // page | section | block | add | theme | pages
const modal = state(null);                       // { kind: "publish" | "published" | "confirm", ... }
const note = state("");
const look = state(store.get(KEY.look) === "paper" ? "paper" : "ink");
const previewOpen = state(true);
const previewMode = state("draft");              // draft | live
const device = state("fit");                     // fit | 390 | 360 | 280
const history = [];                              // older sites, for Undo
const future = [];                               // sites undone, for Redo
const reorder = state(false);                    // the section list shows move buttons
let lastEdit = { key: "", at: 0 };

const page = () => site.value.pages.find((p) => p.id === pageId.value) ?? site.value.pages[0];
const dirty = () => JSON.stringify(site.value) !== savedJson.value;
const typeName = (type) => forge.sectionType(type).name;
const say = (text) => { note.value = text; clearTimeout(say.t); say.t = setTimeout(() => { note.value = ""; }, 4000); };

// Every edit goes through here: it keeps an Undo step (typing in one field
// counts as one step) and shows forge's own message when an edit is refused.
function edit(key, fn) {
  try {
    const next = fn(site.value);
    if (next === site.value) return;
    const now = Date.now();
    if (key !== lastEdit.key || now - lastEdit.at > 1200) { history.push(site.value); if (history.length > 60) history.shift(); }
    lastEdit = { key, at: now };
    future.length = 0;
    site.value = next;
  } catch (e) { say(String(e.message).replace(/^fried-forge: /, "")); }
}
const editPage = (key, fn) => edit(key, (s) => forge.putPage(s, fn(page())));

// -------------------------------------------------------------- actions

// Undo and Redo move whole sites between the two stacks. A view that
// points at something no longer there falls back to the page.
function settle() {
  lastEdit = { key: "", at: 0 };
  if (!site.value.pages.some((p) => p.id === pageId.value)) pageId.value = site.value.pages[0].id;
  const v = view.value, secs = page().sections;
  if (v.sid && !secs.some((x) => x.id === v.sid && (!v.bid || x.blocks.some((b) => b.id === v.bid)))) view.value = { kind: "page" };
}
const undo = action("undo", () => { if (history.length) { future.push(site.value); site.value = history.pop(); settle(); say("Undone."); } });
const redo = action("redo", () => { if (future.length) { history.push(site.value); site.value = future.pop(); settle(); say("Redone."); } });
const saveDraft = action("saveDraft", () => {
  const ok = store.set(KEY.draft, site.value);
  savedJson.value = JSON.stringify(site.value);
  say(ok ? "Draft saved in this browser. The live site hasn't changed." : "Draft kept for now, but this browser won't store it: it is lost when the page closes.");
});
const go = action("go", (v) => { view.value = v; if (v.sid) scrollPreviewTo(v.bid ?? v.sid); toEditorTop(); });
// After the panel changes, show its top: on a phone the page may be scrolled far down the last one.
function toEditorTop() {
  setTimeout(() => {
    const ed = document.querySelector(".editor"), top = document.querySelector(".top");
    if (!ed) return;
    if (window.matchMedia?.("(min-width: 860px)")?.matches) { ed.scrollTop = 0; return; }
    const y = ed.getBoundingClientRect().top + scrollY - (top ? top.getBoundingClientRect().height : 0);
    if (scrollY > y) scrollTo(0, Math.max(0, y));
  }, 0);
}
const pickPage = action("pickPage", (id) => { pageId.value = id; view.value = { kind: "page" }; });
const toggleReorder = action("toggleReorder", () => { reorder.value = !reorder.value; });
const toggleLook = action("toggleLook", () => { look.value = look.value === "ink" ? "paper" : "ink"; store.set(KEY.look, look.value); });

// Where a new section goes: after the one it was asked from, else at the
// end of the page but above a footer.
function addPlace(p, after) {
  const i = after ? p.sections.findIndex((x) => x.id === after) : -1;
  if (i >= 0) return i + 1;
  const last = p.sections[p.sections.length - 1];
  return last && last.type === "footer" ? p.sections.length - 1 : p.sections.length;
}
const addSectionAt = action("addSection", (type, after) => {
  const p = page();
  const at = type === "footer" && !after ? p.sections.length : addPlace(p, after);
  editPage("add", (pg) => forge.addSection(pg, type, at));
  const sid = page().sections[at]?.id;
  view.value = sid ? { kind: "section", sid } : { kind: "page" };
  if (sid) scrollPreviewTo(sid);
  toEditorTop();
});
const setSetting = action("setSetting", (sid, id, value) => editPage(`s:${sid}:${id}`, (pg) => forge.setSetting(pg, sid, id, value)));
const setBlockSetting = action("setBlockSetting", (sid, bid, id, value) => editPage(`b:${bid}:${id}`, (pg) => forge.setBlockSetting(pg, sid, bid, id, value)));
const toggleHidden = action("toggleHidden", (sid) => { const s = page().sections.find((x) => x.id === sid); editPage("hide", (pg) => forge.setHidden(pg, sid, !s.hidden)); });
const moveSection = action("moveSection", (sid, by) => { editPage(`move:${sid}`, (pg) => forge.moveSection(pg, sid, by)); scrollPreviewTo(sid); });
const copySection = action("copySection", (sid) => editPage("copy", (pg) => forge.duplicateSection(pg, sid)));
const addBlock = action("addBlock", (sid, kind) => {
  editPage("addBlock", (pg) => forge.addBlock(pg, sid, kind));
  const s = page().sections.find((x) => x.id === sid);
  const b = s.blocks[s.blocks.length - 1];
  if (b) { view.value = { kind: "block", sid, bid: b.id }; scrollPreviewTo(b.id); }
});
const moveBlock = action("moveBlock", (sid, bid, by) => editPage("moveBlock", (pg) => forge.moveBlock(pg, sid, bid, by)));
const setTheme = action("setTheme", (id, value) => edit(`t:${id}`, (s) => forge.setTheme(s, id, value)));
const setSiteName = action("setSiteName", (name) => edit("name", (s) => ({ ...s, name: String(name).slice(0, 120) })));
const setPageInfo = action("setPageInfo", (info) => editPage(`p:${Object.keys(info)[0]}`, (pg) => forge.setPageInfo(pg, info)));
const addPage = action("addPage", () => {
  const taken = new Set(site.value.pages.map((p) => p.slug));
  let n = 1, slug = "new-page";
  while (taken.has(slug)) slug = `new-page-${++n}`;
  const p = forge.newPage({ title: n > 1 ? `New page ${n}` : "New page", slug, sections: ["header", "text", "footer"] });
  edit("addPage", (s) => forge.putPage(s, p));
  pageId.value = p.id;
  view.value = { kind: "pages" };
});

// Removing asks first, in the editor's own box.
const ask = action("ask", (text, yes, label) => { modal.value = { kind: "confirm", text, yes, label }; });
const closeModal = action("closeModal", () => { modal.value = null; });
const removeSection = (sid) => ask(`Remove the ${typeName(page().sections.find((s) => s.id === sid).type)} section from "${page().title}"? Undo brings it back.`, () => { editPage("remove", (pg) => forge.removeSection(pg, sid)); view.value = { kind: "page" }; }, "Remove section");
const removeBlock = (sid, bid) => ask("Remove this block? Undo brings it back.", () => { editPage("removeBlock", (pg) => forge.removeBlock(pg, sid, bid)); view.value = { kind: "section", sid }; }, "Remove block");
const removePage = () => {
  const p = page();
  if (p.slug === "") return say("The home page can't be removed.");
  ask(`Remove the page "${p.title}" (/${p.slug}/)? Undo brings it back.`, () => { edit("removePage", (s) => forge.removePage(s, p.id)); pageId.value = site.value.pages[0].id; view.value = { kind: "pages" }; }, "Remove page");
};
const startOver = () => ask("Throw away your draft and start again from the demo shop? The published version stays as it is.", () => {
  history.push(site.value);
  site.value = demoSite(forge); pageId.value = site.value.pages[0].id; view.value = { kind: "page" };
}, "Start over");
const confirmYes = action("confirmYes", () => { const m = modal.value; modal.value = null; m?.yes?.(); });

// Publishing: a confirm box that shows what changes, then the commit.
const commit = (() => {
  const c = memoryCommit();
  return async (args) => {
    const r = await c(args);
    commits.value = [{ id: r.id, message: r.message, at: r.at, files: r.files.length, deleted: r.deleted.length }, ...commits.value].slice(0, 20);
    store.set(KEY.log, commits.value);
    return r;
  };
})();
const openPublish = action("openPublish", () => {
  const diff = forge.diffSites(live.value, site.value);
  modal.value = { kind: "publish", diff, problems: forge.check(site.value), message: forge.describeChanges(diff), files: Object.keys(forge.exportSite(site.value).files).sort(), busy: false };
});
const setMessage = action("setMessage", (v) => { modal.value = { ...modal.value, message: v }; });
const doPublish = action("doPublish", async () => {
  const m = modal.value;
  if (!m || m.busy) return;
  modal.value = { ...m, busy: true };
  try {
    const r = await forge.publish(site.value, live.value, { commit, message: m.message });
    if (!r.ok) { modal.value = { ...m, busy: false, refused: r.reason }; return; }
    live.value = site.value;
    store.set(KEY.live, site.value);
    store.set(KEY.draft, site.value);
    savedJson.value = JSON.stringify(site.value);
    modal.value = { kind: "published", result: r };
  } catch (e) { modal.value = { ...m, busy: false, refused: String(e.message) }; }
  render();
});
const render = action("render", () => {});

// ------------------------------------------------------------ preview

let frame = null, shape = "", shown = new Map(), picked = "", pickedDoc = null;
// The editor's marks in the preview: a dashed edge on hover, and on the
// section or block being edited a frame with its name on a tab, drawn over
// the section (an outline would sit under the section's own backgrounds).
const PREVIEW_HEAD = `<style>[data-forge-section]{cursor:pointer}
[data-forge-section]:hover{outline:1px dashed #e0a458;outline-offset:-1px}
.forge-picked{position:relative}
.forge-picked::after{content:"";position:absolute;inset:0;border:2px solid #e0a458;pointer-events:none;z-index:50}
.forge-picked::before{content:attr(data-forge-name);position:absolute;top:0;left:0;z-index:51;background:#e0a458;color:#0b0908;font:600 11px/1.6 ui-monospace,Consolas,monospace;padding:0 6px;pointer-events:none}</style>`;

function onPreviewClick(e) {
  const t = e.target;
  if (!(t instanceof t.ownerDocument.defaultView.Element)) return;
  if (!t.closest("summary")) e.preventDefault();
  if (previewMode.value !== "draft") return;
  const b = t.closest("[data-forge-block]"), s = t.closest("[data-forge-section]");
  if (!s) return;
  const sid = s.getAttribute("data-forge-section");
  view.value = b ? { kind: "block", sid, bid: b.getAttribute("data-forge-block") } : { kind: "section", sid };
  render();
}

function updatePreview() {
  if (!frame) return;
  const doc = frame.contentDocument;
  const s = site.value, p = page();
  const showLive = previewMode.value === "live";
  const src = showLive ? live.value : s;
  if (!doc) return;
  const lp = src && (src.pages.find((x) => x.id === p.id) ?? src.pages.find((x) => x.slug === p.slug));
  const now = showLive
    ? `live|${lp?.id}|${JSON.stringify(src ?? null).length}|${commits.value[0]?.id}`
    : JSON.stringify([p.id, p.sections.map((x) => [x.id, x.hidden]), s.theme, s.name, p.title]);
  if (now !== shape || !doc.body || doc.body.childElementCount === 0 && p.sections.length) {
    const samePage = shape.includes(p.id) && shape.startsWith(showLive ? "live" : "[");
    const y = samePage ? doc.defaultView?.scrollY ?? 0 : 0;
    const out = showLive
      ? (lp ? forge.renderPage(src, lp.id) : `<!doctype html><body style="font:16px system-ui;padding:24px;color:#555"><p>${src ? "This page isn't live yet. Publish to put it on the site." : "Nothing is published yet."}</p></body>`)
      : forge.renderPage(s, p.id, { preview: true, extraHead: PREVIEW_HEAD });
    doc.open(); doc.write(out); doc.close();
    doc.addEventListener("click", onPreviewClick, true);
    if (y) doc.defaultView.scrollTo(0, y);
    shape = now;
    shown = new Map(p.sections.map((x) => [x.id, x]));
    picked = ""; pickedDoc = null;
  } else if (!showLive) {
    for (const sec of p.sections) {
      if (shown.get(sec.id) === sec) continue;
      const el = doc.querySelector(`[data-forge-section="${sec.id}"]`);
      if (el) el.outerHTML = forge.renderSection(s, p, sec, { preview: true });
      shown.set(sec.id, sec);
      picked = "";
    }
  }
  // Mark what is being edited.
  const want = showLive ? "" : (view.value.bid ?? view.value.sid ?? "");
  if (want !== picked || pickedDoc !== doc) {
    doc.querySelectorAll(".forge-picked").forEach((el) => el.classList.remove("forge-picked"));
    if (want) doc.querySelector(`[data-forge-block="${want}"],[data-forge-section="${want}"]`)?.classList.add("forge-picked");
    picked = want; pickedDoc = doc;
  }
}

function scrollPreviewTo(id) {
  queueMicrotask(() => setTimeout(() => {
    const el = frame?.contentDocument?.querySelector(`[data-forge-block="${id}"],[data-forge-section="${id}"]`);
    el?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  }, 0));
}

onRender(() => updatePreview());

// ---------------------------------------------------------------- bits

const btn = (key, label, onclick, cls = "", extra = {}) => ui("button", { key, type: "button", class: `b ${cls}`, onclick, ...extra }, [label]);
const rule = (label, key) => ui("div", { class: "rule", key }, [ui("span", {}, [label])]);
const bar = (value, min, max, width = 12) => {
  const n = Math.round(((value - min) / Math.max(1, max - min)) * width);
  return "■".repeat(n) + "□".repeat(width - n);
};
const pad2 = (n) => String(n).padStart(2, "0");

// One setting as a field. `set(value)` stores it.
function field(def, value, set, key) {
  if (def.type === "header") return ui("div", { class: "sub", key }, [def.label]);
  const f = control(def, value, set, key);
  if (!f || !def.info) return f;
  return ui("div", { class: "fwrap", key: key + "-w" }, [f, ui("p", { class: "info", key: key + "-i" }, [def.info])]);
}

function control(def, value, set, key) {
  const label = ui("label", { class: "fl", for: key }, [def.label]);
  switch (def.type) {
    case "text": case "url": case "number":
      return ui("div", { class: "f", key }, [label, ui("input", {
        id: key, class: "in", type: def.type === "number" ? "number" : "text", value, inputmode: def.type === "url" ? "url" : undefined,
        placeholder: def.type === "url" ? "/page/ or https://…" : "", autocomplete: "off", spellcheck: def.type === "text" ? "true" : "false",
        oninput: (e) => set(e.target.value),
      })]);
    case "textarea":
      return ui("div", { class: "f", key }, [label, ui("textarea", { id: key, class: "in", rows: 4, value, oninput: (e) => set(e.target.value) })]);
    case "checkbox":
      return ui("div", { class: "f", key }, [ui("button", { type: "button", class: "b check", role: "switch", "aria-checked": value ? "true" : "false", onclick: () => set(!value) }, [`[${value ? "x" : " "}] ${def.label}`])]);
    case "select":
      return def.options.length <= 4
        ? ui("div", { class: "f", key }, [ui("div", { class: "fl" }, [def.label]), ui("div", { class: "seg", role: "radiogroup", "aria-label": def.label },
            def.options.map((o) => ui("button", { key: o.value, type: "button", class: `b ${o.value === value ? "on" : ""}`, role: "radio", "aria-checked": o.value === value ? "true" : "false", onclick: () => set(o.value) }, [`(${o.value === value ? "•" : " "}) ${o.label}`])))])
        : ui("div", { class: "f", key }, [label, ui("select", { id: key, class: "in", value, onchange: (e) => set(e.target.value) }, def.options.map((o) => ui("option", { key: o.value, value: o.value, selected: o.value === value }, [o.label])))]);
    case "range":
      return ui("div", { class: "f", key }, [label, ui("div", { class: "range" }, [
        btn(key + "-", "[-]", () => set(value - (def.step ?? 1)), "sm", { "aria-label": `Less ${def.label}` }),
        ui("span", { class: "meter", "aria-hidden": "true" }, [bar(value, def.min, def.max, 10)]),
        btn(key + "+", "[+]", () => set(value + (def.step ?? 1)), "sm", { "aria-label": `More ${def.label}` }),
        ui("span", { class: "num" }, [`${value}${def.unit ?? ""}`]),
      ]), ui("input", { id: key, class: "slider", type: "range", min: def.min, max: def.max, step: def.step ?? 1, value, oninput: (e) => set(Number(e.target.value)) })]);
    case "colour":
      return ui("div", { class: "f", key }, [label, ui("div", { class: "colour" }, [
        ui("label", { class: "swatch", style: `color:${value}`, title: "Pick a colour" }, ["███", ui("input", { type: "color", value, "aria-label": `${def.label} colour`, oninput: (e) => set(e.target.value) })]),
        ui("input", { id: key, class: "in hex", type: "text", value, maxlength: 7, autocomplete: "off", spellcheck: "false", oninput: (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) set(e.target.value); } }),
      ])]);
    case "image":
      return ui("div", { class: "f", key }, [label, ui("div", { class: "img" }, [
        safeImage(value) ? ui("img", { class: "thumb", src: value, alt: "" }) : ui("div", { class: "thumb empty" }, ["no picture"]),
        ui("div", { class: "pics" }, [
          ...SAMPLE_PICTURES.map((p) => btn(`${key}-${p.id}`, p.name, () => set(p.src), `sm ${p.src === value ? "on" : ""}`)),
          ui("label", { class: "b sm file" }, ["Your own…", ui("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", onchange: (e) => readPicture(e.target, set) })]),
          value ? btn(`${key}-x`, "Remove", () => set(""), "sm") : null,
        ].filter(Boolean)),
      ]), ui("input", { class: "in", type: "text", value: value.startsWith("data:") ? "" : value, placeholder: "or a picture's address (https://…)", inputmode: "url", autocomplete: "off", "aria-label": `${def.label} address`, oninput: (e) => set(e.target.value) })]);
    default:
      return null;
  }
}

function readPicture(input, set) {
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  if (f.size > 1_500_000) return say("That picture is over 1.5 MB. Pick a smaller one: drafts are kept in this browser, which has little room.");
  const r = new FileReader();
  r.onload = () => { set(String(r.result)); render(); };
  r.readAsDataURL(f);
}

// --------------------------------------------------------------- panels

function sectionRow(s, i, all) {
  const name = typeName(s.type);
  return ui("div", { key: s.id, class: `row ${s.hidden ? "off" : ""} ${view.value.sid === s.id ? "on" : ""}` }, [
    ui("button", { type: "button", class: "b grow", onclick: () => go({ kind: "section", sid: s.id }) }, [`${pad2(i + 1)} ${name}`, s.hidden ? ui("span", { class: "dim" }, [" (hidden)"]) : null]),
    ...(reorder.value
      ? [btn(`${s.id}-up`, "[^]", () => moveSection(s.id, -1), "sm", { "aria-label": `Move ${name} up`, disabled: i === 0 }),
         btn(`${s.id}-dn`, "[v]", () => moveSection(s.id, 1), "sm", { "aria-label": `Move ${name} down`, disabled: i === all.length - 1 })]
      : [ui("button", { type: "button", class: "b sm", "aria-label": `${s.hidden ? "Show" : "Hide"} ${name}`, title: s.hidden ? "Show" : "Hide", onclick: () => toggleHidden(s.id) }, [s.hidden ? "( )" : "(o)"])]),
  ]);
}

function pagePanel() {
  const p = page();
  return [
    rule(`PAGE · ${p.title.toUpperCase()}`, "r-page"),
    ui("p", { class: "hint", key: "h-page" }, [reorder.value ? "Move sections with [^] and [v]. Done puts the show and hide buttons back." : "Tap a section to change it, here or in the preview. (o) shows it, ( ) hides it."]),
    ui("div", { class: "list", key: "secs" }, p.sections.map(sectionRow)),
    p.sections.length ? null : ui("p", { class: "hint", key: "h-empty" }, ["This page has no sections yet."]),
    ui("div", { class: "acts two", key: "pacts" }, [
      btn("add", "[+] Add section", () => go({ kind: "add" }), "center"),
      p.sections.length > 1 ? btn("reorder", reorder.value ? "Done moving" : "[^v] Move", toggleReorder, `center ${reorder.value ? "on" : ""}`) : null,
    ]),
  ];
}

function addPanel(after) {
  const p = page(), i = after ? p.sections.findIndex((x) => x.id === after) : -1;
  const where = i >= 0 ? `It goes below ${typeName(p.sections[i].type)}.` : "It goes at the end of the page, above the footer.";
  return [
    btn("back", i >= 0 ? `< ${typeName(p.sections[i].type)}` : "< Sections", () => go(i >= 0 ? { kind: "section", sid: after } : { kind: "page" }), "back"),
    rule("ADD A SECTION", "r-add"),
    ui("p", { class: "hint", key: "h-where" }, [where]),
    ui("div", { class: "list", key: "types" }, forge.sectionTypes().map((t) => ui("button", { key: t.type, type: "button", class: "b row-b", onclick: () => addSectionAt(t.type, after) }, [
      ui("span", { class: "tname" }, [`+ ${t.name}`]),
      t.description ? ui("span", { class: "tdesc" }, [t.description]) : null,
    ]))),
  ];
}

function sectionPanel(sid) {
  const p = page(), i = p.sections.findIndex((x) => x.id === sid), s = p.sections[i];
  if (!s) return pagePanel();
  const t = forge.sectionType(s.type);
  const kinds = Object.entries(t.blocks?.types ?? {});
  return [
    btn("back", "< Sections", () => go({ kind: "page" }), "back"),
    rule(t.name.toUpperCase(), "r-sec"),
    ...t.settings.map((d) => field(d, s.settings[d.id], (v) => setSetting(sid, d.id, v), `f-${sid}-${d.id}`)),
    kinds.length ? rule(`BLOCKS · ${s.blocks.length}${t.blocks.max !== Infinity && t.blocks.max ? "/" + t.blocks.max : ""}`, "r-blocks") : null,
    kinds.length ? ui("div", { class: "list", key: "blocks" }, s.blocks.map((b, j) => {
      const bd = t.blocks.types[b.type];
      const first = bd.settings.find((d) => d.type === "text");
      return ui("div", { key: b.id, class: "row" }, [
        ui("button", { type: "button", class: "b grow", onclick: () => go({ kind: "block", sid, bid: b.id }) }, [`${pad2(j + 1)} ${first ? b.settings[first.id] || bd.name : bd.name}`]),
        btn(`${b.id}-up`, "[^]", () => moveBlock(sid, b.id, -1), "sm", { "aria-label": "Move up", disabled: j === 0 }),
        btn(`${b.id}-dn`, "[v]", () => moveBlock(sid, b.id, 1), "sm", { "aria-label": "Move down", disabled: j === s.blocks.length - 1 }),
      ]);
    })) : null,
    ...kinds.map(([k, bd]) => btn(`addb-${k}`, `[ + Add ${bd.name.toLowerCase()} ]`, () => addBlock(sid, k), "wide", { disabled: s.blocks.length >= (t.blocks.max ?? Infinity) })),
    rule("SECTION", "r-act"),
    ui("div", { class: "acts", key: "acts" }, [
      btn("up", "[^] Up", () => moveSection(sid, -1), "", { disabled: i === 0 }),
      btn("dn", "[v] Down", () => moveSection(sid, 1), "", { disabled: i === p.sections.length - 1 }),
      btn("hide", s.hidden ? "( ) Show" : "(o) Hide", () => toggleHidden(sid)),
      btn("copy", "[=] Copy", () => copySection(sid)),
      btn("below", "[+] Add below", () => go({ kind: "add", after: sid })),
      btn("rm", "[x] Remove", () => removeSection(sid), "danger"),
    ]),
  ];
}

function blockPanel(sid, bid) {
  const s = page().sections.find((x) => x.id === sid);
  const j = s ? s.blocks.findIndex((b) => b.id === bid) : -1;
  if (j < 0) return sectionPanel(sid);
  const b = s.blocks[j], bd = forge.sectionType(s.type).blocks.types[b.type];
  return [
    btn("back", `< ${typeName(s.type)}`, () => go({ kind: "section", sid }), "back"),
    rule(`${bd.name.toUpperCase()} ${j + 1} OF ${s.blocks.length}`, "r-block"),
    ...bd.settings.map((d) => field(d, b.settings[d.id], (v) => setBlockSetting(sid, bid, d.id, v), `f-${bid}-${d.id}`)),
    ui("div", { class: "acts", key: "bacts" }, [
      btn("bup", "[^] Up", () => moveBlock(sid, bid, -1), "", { disabled: j === 0 }),
      btn("bdn", "[v] Down", () => moveBlock(sid, bid, 1), "", { disabled: j === s.blocks.length - 1 }),
      btn("brm", "[x] Remove", () => removeBlock(sid, bid), "danger"),
    ]),
  ];
}

function themePanel() {
  return [
    rule("SITE", "r-site"),
    field({ id: "name", type: "text", label: "Site name" }, site.value.name, setSiteName, "f-site-name"),
    rule("THEME · EVERY PAGE", "r-theme"),
    ...THEME.map((d) => field(d, site.value.theme[d.id], (v) => setTheme(d.id, v), `f-theme-${d.id}`)),
    rule("EDITOR", "r-editor"),
    ui("div", { class: "acts", key: "eacts" }, [
      btn("look", look.value === "ink" ? "Editor on paper" : "Editor on ink", toggleLook),
      btn("over", "Start over", startOver, "danger"),
    ]),
  ];
}

function pagesPanel() {
  const p = page();
  return [
    rule("PAGES", "r-pages"),
    ui("div", { class: "list", key: "pages" }, site.value.pages.map((x) => ui("div", { key: x.id, class: `row ${x.id === p.id ? "on" : ""}` }, [
      ui("button", { type: "button", class: "b grow", onclick: () => { pageId.value = x.id; view.value = { kind: "pages" }; render(); } }, [`${x.id === p.id ? "▸" : " "} ${x.title}`, ui("span", { class: "dim" }, [`  /${x.slug}${x.slug ? "/" : ""}`])]),
    ]))),
    btn("addp", "[ + Add page ]", addPage, "wide"),
    rule(`THIS PAGE · ${p.title.toUpperCase()}`, "r-this"),
    field({ id: "title", type: "text", label: "Title" }, p.title, (v) => setPageInfo({ title: v }), `f-${p.id}-title`),
    p.slug === ""
      ? ui("p", { class: "hint", key: "h-home" }, ["This is the home page: its address is the site's own (/)."])
      : field({ id: "slug", type: "text", label: "Address (after the /)" }, p.slug, (v) => setPageInfo({ slug: v }), `f-${p.id}-slug`),
    p.slug === "" ? null : btn("rmp", "[x] Remove this page", removePage, "danger wide"),
  ];
}

function panel() {
  const v = view.value;
  if (v.kind === "section") return sectionPanel(v.sid);
  if (v.kind === "block") return blockPanel(v.sid, v.bid);
  if (v.kind === "add") return addPanel(v.after);
  if (v.kind === "theme") return themePanel();
  if (v.kind === "pages") return pagesPanel();
  return pagePanel();
}

const tab = (kind, label) => {
  const on = kind === "page" ? ["page", "section", "block", "add"].includes(view.value.kind) : view.value.kind === kind;
  return ui("button", { key: `t-${kind}`, type: "button", class: `b tab ${on ? "on" : ""}`, "aria-pressed": on ? "true" : "false", onclick: () => go({ kind }) }, [on ? `[${label}]` : ` ${label} `]);
};

// --------------------------------------------------------------- modals

function modalBox() {
  const m = modal.value;
  if (!m) return null;
  let body;
  if (m.kind === "confirm") {
    body = [ui("h2", {}, ["Are you sure?"]), ui("p", {}, [m.text]), ui("div", { class: "acts end" }, [btn("no", "Cancel", closeModal), btn("yes", m.label ?? "Yes", confirmYes, "danger")])];
  } else if (m.kind === "publish") {
    const errors = m.problems.filter((p) => p.level === "error"), warns = m.problems.filter((p) => p.level === "warn");
    const d = m.diff;
    const lines = [
      ...(d.name ? ["~ site name"] : []),
      ...(d.theme.length ? [`~ theme: ${d.theme.join(", ")}`] : []),
      ...d.pages.flatMap((p) => {
        const where = p.slug ? `/${p.slug}/` : "home";
        if (p.change !== "changed") return [`${p.change === "added" ? "+" : "-"} ${p.title} (${where}) ${p.change === "added" ? "new page" : "removed"}`];
        return [`~ ${p.title} (${where})${p.moved ? ", sections moved" : ""}${p.renamed ? ", renamed" : ""}`, ...p.sections.map((s) => `    ${s.change === "added" ? "+" : s.change === "removed" ? "-" : "~"} ${s.name} ${s.change}`)];
      }),
    ];
    body = [
      ui("h2", {}, [live.value ? "Publish these changes?" : "Publish the site for the first time?"]),
      errors.length ? ui("div", { class: "warn" }, [ui("strong", {}, ["Fix these first:"]), ...errors.map((e) => ui("div", {}, ["! " + e.message]))]) : null,
      !errors.length && !d.changed ? ui("p", {}, ["Nothing to publish: the live site already matches your draft."]) : null,
      d.changed ? ui("pre", { class: "diff" }, [lines.join("\n")]) : null,
      warns.length ? ui("div", { class: "dim" }, warns.map((w) => ui("div", {}, ["· " + w.message]))) : null,
      d.changed && !errors.length ? ui("label", { class: "fl", for: "msg" }, ["Note for the change history"]) : null,
      d.changed && !errors.length ? ui("input", { id: "msg", class: "in", type: "text", value: m.message, oninput: (e) => setMessage(e.target.value) }) : null,
      d.changed && !errors.length ? ui("p", { class: "dim small" }, [`${m.files.length} files go into one commit: ${m.files.join(", ")}. ${dirty() ? "Publishing saves your draft too." : ""}`]) : null,
      ui("p", { class: "proto small" }, ["Prototype: this only pretends. Nothing leaves this page. The real Forge commits these files to the site's Git repo and Netlify builds the site from it."]),
      m.refused ? ui("div", { class: "warn" }, [m.refused === "unchanged" ? "Nothing changed, so nothing was published." : m.refused === "problems" ? "The site has problems to fix first." : m.refused]) : null,
      ui("div", { class: "acts end" }, [
        btn("cancel", "Cancel", closeModal),
        d.changed && !errors.length ? btn("go", m.busy ? "Publishing…" : "Publish now", doPublish, "primary", { disabled: m.busy }) : null,
      ].filter(Boolean)),
    ];
  } else if (m.kind === "published") {
    const r = m.result;
    body = [
      ui("h2", {}, ["Published (pretend)"]),
      ui("pre", { class: "diff" }, [`commit ${r.commit.id}\n${r.message}\n\n${r.commit.files.map((f) => "  " + f).join("\n")}${r.deleted.length ? "\n" + r.deleted.map((f) => "- " + f).join("\n") : ""}`]),
      ui("p", {}, ["The real Forge would now have this commit in the site's repo, and Netlify would build it. Switch the preview to Live to see the published page, plain HTML with nothing of the editor in it."]),
      ui("details", { class: "src" }, [ui("summary", {}, ["Show index.html"]), ui("pre", { class: "code" }, [r.files["index.html"].slice(0, 6000) + (r.files["index.html"].length > 6000 ? "\n…" : "")])]),
      ui("div", { class: "acts end" }, [btn("seeLive", "See it live", () => { modal.value = null; previewMode.value = "live"; previewOpen.value = true; }), btn("done", "Done", closeModal, "primary")]),
    ];
  }
  return ui("div", { key: "modal", class: "veil", role: "presentation", tabIndex: -1, onclick: (e) => { if (e.target === e.currentTarget && !m.busy) closeModal(); } }, [
    ui("div", { class: "box", role: "dialog", "aria-modal": "true", "aria-label": m.kind === "publish" ? "Publish" : m.kind === "published" ? "Published" : "Confirm" }, body),
  ]);
}

// ------------------------------------------------------------------ app

function App() {
  const isDirty = dirty();
  const differs = !live.value || forge.diffSites(live.value, site.value).changed;
  const w = device.value === "fit" ? "100%" : `${device.value}px`;
  const draft = previewMode.value === "draft";
  document.documentElement.dataset.look = look.value;
  return ui("div", { class: `app ${previewOpen.value ? "" : "closed"}`, key: "app" }, [
    // On a phone the bar and the preview stay at the top while the settings scroll under them.
    ui("div", { class: "top", key: "top" }, [
      ui("header", { class: "bar", key: "bar" }, [
        ui("div", { class: "brand", key: "brand" }, [ui("span", { class: "wide-only" }, ["╔ "]), "FORGE", ui("span", { class: "wide-only" }, [" ╗"])]),
        ui("div", { class: `status ${isDirty ? "unsaved" : ""}`, key: "status", "aria-live": "polite", title: isDirty ? "Changes not saved" : differs ? "Saved, not published" : "Published" }, [isDirty ? "●" : differs ? "○" : "✓", ui("span", { class: "wide-only" }, [isDirty ? " unsaved" : differs ? " not live" : " live"])]),
        ui("div", { class: "barbtns", key: "barbtns" }, [
          btn("undo", "Undo", undo, "sm", { disabled: !history.length, title: "Undo (Ctrl+Z)" }),
          btn("redo", "Redo", redo, "sm wide-only", { disabled: !future.length, title: "Redo (Ctrl+Shift+Z)" }),
          btn("save", ui("span", {}, ["Save", ui("span", { class: "wide-only" }, [" draft"])]), saveDraft, "", { disabled: !isDirty, title: "Save draft (Ctrl+S)" }),
          btn("publish", "Publish…", openPublish, "primary"),
        ]),
      ]),
      ui("section", { class: "preview", key: "preview", "aria-label": "Preview" }, [
        ui("div", { class: "ptools", key: "ptools" }, [
          ui("select", { key: "pagesel", class: "in pagesel", "aria-label": "Page to edit", value: page().id, onchange: (e) => pickPage(e.target.value) },
            site.value.pages.map((p) => ui("option", { key: p.id, value: p.id, selected: p.id === page().id }, [p.title]))),
          ui("div", { class: "seg", key: "mode", role: "group", "aria-label": "Show" }, [
            btn("m-draft", draft ? "[Draft]" : "Draft", () => { previewMode.value = "draft"; }, `sm ${draft ? "on" : ""}`, { "aria-pressed": draft ? "true" : "false" }),
            btn("m-live", draft ? "Live" : "[Live]", () => { previewMode.value = "live"; }, `sm ${draft ? "" : "on"}`, { "aria-pressed": draft ? "false" : "true" }),
          ]),
          ui("div", { class: "seg devices", key: "dev", role: "group", "aria-label": "Preview width" }, ["fit", "390", "360", "280"].map((d) => btn(`d-${d}`, device.value === d ? `[${d}]` : d, () => { device.value = d; }, device.value === d ? "on sm" : "sm"))),
          btn("ptoggle", ui("span", {}, [previewOpen.value ? "▴" : "▾", ui("span", { class: "wide-only" }, [previewOpen.value ? " Hide" : " Show"])]), () => { previewOpen.value = !previewOpen.value; }, "sm ptoggle", { "aria-expanded": previewOpen.value ? "true" : "false", "aria-label": previewOpen.value ? "Hide the preview" : "Show the preview" }),
        ]),
        ui("div", { class: "pframe", key: "pframe" }, [
          ui("iframe", { key: "frame", title: "Preview of the site", class: "frame", style: `width:${w}`, ref: (el) => { frame = el; shape = ""; if (el) setTimeout(updatePreview, 0); } }),
        ]),
      ]),
    ]),
    ui("main", { class: "editor", key: "editor" }, [
      ui("nav", { class: "tabs", key: "tabs", "aria-label": "Editor" }, [tab("page", "Sections"), tab("pages", "Pages"), tab("theme", "Theme")]),
      note.value ? ui("div", { class: "note", key: "note", role: "status" }, [note.value]) : null,
      ui("div", { class: "panel", key: `panel-${view.value.kind}` }, panel()),
      ui("p", { class: "foot", key: "foot" }, ["fried-forge · drafts stay in this browser · publishing is pretend here"]),
    ]),
    modalBox(),
  ]);
}

mount(App, document.getElementById("root"));

addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal.value && !modal.value.busy) { modal.value = null; render(); }
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "s") { e.preventDefault(); if (dirty()) saveDraft(); }
  // Undo and Redo, but not while typing: there the field's own undo works.
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
  if (mod && k === "z" && !typing && !modal.value) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  if (mod && k === "y" && !typing && !modal.value) { e.preventDefault(); redo(); }
});
addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
