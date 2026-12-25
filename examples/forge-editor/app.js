// The Forge editor: change a site without code. The site is plain data
// (fried-forge); the editor round it is a fried app drawn in the look of a
// fried game (characters, rules made of ═ and ─, [x] boxes), and the preview
// beside it is the real site, ordinary HTML and CSS. Phones get the preview
// on top and the settings under it; a computer gets them side by side.
//
// Save draft keeps your changes in this browser (store.js), pictures too. Publish shows what changed,
// asks once more, and hands the site's files to a commit function. Here that
// function only pretends (memoryCommit): nothing leaves the page. Pointed at
// a real repo (gitHubCommit, run on a small server that holds the token),
// the commit lands in Git and Netlify builds the site from it.
import { mount, state, action, ui, onRender } from "../../fried.js";
import { contrast, createForge, memoryCommit, safeColour, safeImage, slugify } from "../../addons/fried-forge.js";
import { openStore, localStore } from "./store.js";
import { createHistory } from "./history.js";
import { preparePicture } from "./picture.js";
import { SECTIONS, SNIPPETS, THEME, SITE_CSS, SAMPLE_PICTURES, demoSite, emptySite } from "./sections.js";

const forge = createForge({ sections: SECTIONS, snippets: SNIPPETS, themeSettings: THEME, css: SITE_CSS });

// ------------------------------------------------------------ storage

const KEY = { draft: "fried-forge:draft", live: "fried-forge:live", log: "fried-forge:commits", look: "fried-forge:look" };
let store = null;                                // opened by start()
const local = localStore();                      // only for the editor's look, which the first paint needs
// A site as it was stored, cleaned; null when there is none or it can't be read.
const readSite = (v) => { try { const s = v ? forge.loadSite(v) : null; return s?.pages.length ? s : null; } catch { return null; } };

const site = state(null);
const saved = state(null);                       // the site as it was last stored for sure
const live = state(null);                        // the site as this editor last published or opened it
let liveKept = true;                             // the browser stored `live` too
const commits = state([]);
const publishing = state(false);
const pageId = state("");
const view = state({ kind: "page" });            // page | section | block | add | site | pages
const modal = state(null);                       // { kind: "publish" | "published" | "confirm" | "clash", ... }
const note = state("");
const look = state(local?.getItem(KEY.look)?.includes("paper") ? "paper" : "ink");
const previewOpen = state(true);
const previewMode = state("draft");              // draft | live
const device = state("fit");                     // fit | 390 | 360 | 280
const history = createHistory();
const reorder = state(false);                    // the section list shows move buttons
const slugTyped = state(null);                   // what is typed as an address when it can't be one
let renaming = null;                             // { page, from, gave, follows }: the page, the site before an address was typed, and what came of it

const page = () => site.value.pages.find((p) => p.id === pageId.value) ?? site.value.pages[0];
// Equal data, quickly: edits share what they don't touch, so most of it is the same object.
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}
// Remembers the last answer: the editor asks at every render.
const lately = (fn) => { let a, b, out; return (x, y) => { if (x !== a || y !== b || out === undefined) { a = x; b = y; out = fn(x, y); } return out; }; };
const sameSite = lately(same);
const isLive = lately((l, s) => !!l && !forge.diffSites(l, s).changed);
const dirty = () => !sameSite(saved.value, site.value);
const typeName = (type) => forge.sectionType(type).name;
const LONG = 12000;                              // for news that must not be missed
const say = (text, ms = 4000) => { note.value = text; clearTimeout(say.t); say.t = setTimeout(() => { note.value = ""; }, ms); };

// Every edit goes through here: it keeps an Undo step (`typing` names the
// field while someone types in it, and a run of typing is one step) and
// shows forge's own message when an edit is refused.
function edit(typing, fn) {
  try {
    const next = fn(site.value);
    if (next === site.value) return true;       // the very same: nothing changed, nothing to undo
    history.record(site.value, typing);
    site.value = next;
    return true;
  } catch (e) { say(String(e.message).replace(/^fried-forge: /, "")); return false; }
}
const editPage = (typing, fn) => edit(typing, (s) => forge.putPage(s, fn(page())));
// A section may be on another page by the time a picture has been read.
const editSection = (typing, sid, fn) => {
  const p = site.value.pages.find((x) => x.sections.some((sec) => sec.id === sid));
  if (!p) { say("That section isn't there any more."); return false; }
  return edit(typing, (s) => forge.putPage(s, fn(p)));
};

// -------------------------------------------------------------- actions

// Undo and Redo put a whole site back. A view that points at something no
// longer there falls back to the page.
function settle() {
  if (!site.value.pages.some((p) => p.id === pageId.value)) pageId.value = site.value.pages[0].id;
  const v = view.value, secs = page().sections;
  if (v.sid && !secs.some((x) => x.id === v.sid && (!v.bid || x.blocks.some((b) => b.id === v.bid)))) view.value = { kind: "page" };
}
function step(back) {
  const s = back ? history.undo(site.value) : history.redo(site.value);
  if (!s) return;
  document.activeElement?.blur?.(); // a field being typed in keeps its text; let it show the old one
  site.value = s;
  settle();
  say(back ? "Undone." : "Redone.");
}
const undo = action("undo", () => step(true));
const redo = action("redo", () => step(false));
// The draft as the browser holds it now, from whichever tab; null when there is none.
async function storedDraft() {
  const d = await store.get(KEY.draft);
  return readSite(d === "live" ? await store.get(KEY.live) : d);
}
// Another tab's draft, when it saved one since this tab last read or wrote it.
async function otherDraft() {
  const there = await storedDraft();
  return there && !same(there, saved.value) && !same(there, site.value) ? there : null;
}
const saveDraft = action("saveDraft", async (anyway) => {
  const s = site.value, other = anyway === true ? null : await otherDraft();
  if (other) { note.value = ""; modal.value = { kind: "clash", other }; return; }
  const ok = await store.set(KEY.draft, s);
  if (ok) saved.value = s;
  if (ok) say("Draft saved in this browser. The live site hasn't changed.");
  else say(store.kind === "none" ? "NOT saved: this browser doesn't let the page keep anything. Your changes are lost when you close it." : "NOT saved: there is no room left in this browser. Photos take the most: remove one and save again. Until then your changes are lost when you close this page.", LONG);
});
const openOther = action("openOther", () => {
  const { other } = modal.value;
  modal.value = null;
  edit(null, () => other);
  saved.value = other;
  settle();
  say("This is the other tab's draft. Undo brings yours back.", LONG);
});
const go = action("go", (v) => { view.value = v; if (v.sid) scrollPreviewTo(v.bid ?? v.sid); toEditorTop(); });
// After the panel changes, show its top: on a phone the page may be scrolled far down the last one.
function toEditorTop() {
  setTimeout(() => {
    const ed = document.querySelector(".editor"), top = document.querySelector(".top");
    if (!ed) return;
    if (window.matchMedia?.("(min-width: 860px), (min-width: 600px) and (max-height: 500px)")?.matches) { ed.scrollTop = 0; return; }
    const y = ed.getBoundingClientRect().top + scrollY - (top ? top.getBoundingClientRect().height : 0);
    if (scrollY > y) scrollTo(0, Math.max(0, y));
  }, 0);
}
const pickPage = action("pickPage", (id) => { pageId.value = id; view.value = { kind: "page" }; });
const toggleReorder = action("toggleReorder", () => { reorder.value = !reorder.value; });
const toggleLook = action("toggleLook", () => { look.value = look.value === "ink" ? "paper" : "ink"; try { local?.setItem(KEY.look, look.value); } catch { /* it is only a look */ } });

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
  editPage(null, (pg) => forge.addSection(pg, type, at));
  const sid = page().sections[at]?.id;
  view.value = sid ? { kind: "section", sid } : { kind: "page" };
  if (sid) scrollPreviewTo(sid);
  toEditorTop();
});
const setSetting = action("setSetting", (sid, id, value, typing) => editSection(typing ? `s:${sid}:${id}` : null, sid, (pg) => forge.setSetting(pg, sid, id, value)));
const setBlockSetting = action("setBlockSetting", (sid, bid, id, value, typing) => editSection(typing ? `b:${bid}:${id}` : null, sid, (pg) => forge.setBlockSetting(pg, sid, bid, id, value)));
const toggleHidden = action("toggleHidden", (sid) => editSection(null, sid, (pg) => forge.setHidden(pg, sid, !pg.sections.find((x) => x.id === sid).hidden)));
const moveSection = action("moveSection", (sid, by) => { editSection(null, sid, (pg) => forge.moveSection(pg, sid, by)); scrollPreviewTo(sid); });
// A copy opens at once: it looks the same as the first one, so staying there would show nothing.
const copySection = action("copySection", (sid) => {
  if (!editSection(null, sid, (pg) => forge.duplicateSection(pg, sid))) return;
  const list = page().sections, copy = list[list.findIndex((x) => x.id === sid) + 1];
  go({ kind: "section", sid: copy.id });
  say(`Copied. This is the copy, below the first ${typeName(copy.type)}.`);
});
const copyBlock = action("copyBlock", (sid, bid) => {
  if (!editSection(null, sid, (pg) => forge.duplicateBlock(pg, sid, bid))) return;
  const list = page().sections.find((x) => x.id === sid).blocks;
  go({ kind: "block", sid, bid: list[list.findIndex((b) => b.id === bid) + 1].id });
  say("Copied. This is the copy.");
});
const addBlock = action("addBlock", (sid, kind) => {
  editSection(null, sid, (pg) => forge.addBlock(pg, sid, kind));
  const s = page().sections.find((x) => x.id === sid);
  const b = s.blocks[s.blocks.length - 1];
  if (b) go({ kind: "block", sid, bid: b.id });
});
const moveBlock = action("moveBlock", (sid, bid, by) => editSection(null, sid, (pg) => forge.moveBlock(pg, sid, bid, by)));
const setTheme = action("setTheme", (id, value, typing) => edit(typing ? `t:${id}` : null, (s) => forge.setTheme(s, id, value)));
const setSite = action("setSite", (key, value, typing) => edit(typing ? `site:${key}` : null, (s) => forge.setSiteInfo(s, { [key]: value })));
const setDescription = action("setDescription", (description, typing) => editPage(typing ? `p:${pageId.value}:about` : null, (pg) => forge.setPageInfo(pg, { description })));
// Changing an address changes the links to it. Each letter starts again from
// the site as it was before the first one: on its way to /faq-more/ an
// address is /faq/ for a moment, and that page's own links must not come along.
function readdress(s, slug, title, follows) {
  if (renaming?.gave !== s || renaming.page !== page().id) renaming = { page: page().id, from: s, follows };
  const moved = forge.setPageAddress(renaming.from, page().id, slug);
  const p = moved.pages.find((o) => o.id === page().id);
  const next = forge.putPage(moved, forge.setPageInfo(p, { title: title ?? page().title }));
  return renaming.gave = same(next, s) ? s : next;
}
// A page that isn't live yet has an address made from its title, until it is given one of its own.
const setTitle = action("setTitle", (title, typing) => edit(typing ? `p:${pageId.value}:title` : null, (s) => {
  const p = page(), going = renaming?.gave === s && renaming.page === p.id;
  const follows = p.slug && !live.value?.pages.some((o) => o.id === p.id) && (going ? renaming.follows : p.slug === slugify(p.title));
  if (!follows) return forge.putPage(s, forge.setPageInfo(p, { title }));
  const slug = slugify(title);
  let n = 1, want = slug;
  while (want && s.pages.some((o) => o.id !== p.id && o.slug === want)) want = `${slug}-${++n}`;
  return readdress(s, want, title, true);
}));
// An address that comes out empty isn't taken (the page keeps the one it has); say so while it is typed.
const setSlug = action("setSlug", (slug, typing) => {
  slugTyped.value = slugify(slug) ? null : { text: slug };
  return edit(typing ? `p:${pageId.value}:slug` : null, (s) => readdress(s, slug, undefined, false));
});
const addPage = action("addPage", () => {
  const taken = new Set(site.value.pages.map((p) => p.slug));
  let n = 1, slug = "new-page";
  while (taken.has(slug)) slug = `new-page-${++n}`;
  // The header and footer (and an announcement) the home page has, with a text between them.
  const home = site.value.pages.find((p) => p.slug === "") ?? page();
  const shared = home.sections.filter((x) => !x.hidden && forge.sectionType(x.type).shared).map((x) => x.type);
  const p = forge.newPage({ title: n > 1 ? `New page ${n}` : "New page", slug, sections: [...shared.filter((t) => t !== "footer"), "text", ...shared.filter((t) => t === "footer")] });
  edit(null, (s) => forge.putPage(s, p));
  pageId.value = p.id;
  go({ kind: "pages" });
  // Past the list of pages, to the title it needs first.
  setTimeout(() => document.querySelector(".this-page")?.scrollIntoView?.({ block: "end" }), 0);
});
// The header whose menu every page shows, when this page isn't in it and there is room.
function menuWithout(p) {
  const h = site.value.pages.flatMap((x) => x.sections).find((x) => x.type === "header");
  const max = h && forge.sectionType("header").blocks.max;
  return h && h.blocks.length < max && !h.blocks.some((b) => b.settings.url.replace(/^\/+|\/+$/g, "") === p.slug) ? h : null;
}
const addToMenu = action("addToMenu", () => {
  const p = page(), h = menuWithout(p);
  if (h && editSection(null, h.id, (pg) => forge.addBlock(pg, h.id, "link", undefined, { label: p.title, url: `/${p.slug}/` }))) say(`"${p.title}" is in the menu now, on every page.`);
});

// Removing asks first, in the editor's own box.
const ask = action("ask", (text, yes, label) => { note.value = ""; modal.value = { kind: "confirm", text, yes, label }; });
const closeModal = action("closeModal", () => {
  if (modal.value?.kind === "publish" && publishing.value) say("Still publishing: closing the box doesn't stop it. The result shows here.", 60000);
  modal.value = null;
});
const removeSection = (sid) => ask(`Remove the ${typeName(page().sections.find((s) => s.id === sid).type)} section from "${page().title}"? Undo brings it back.`, () => { editSection(null, sid, (pg) => forge.removeSection(pg, sid)); view.value = { kind: "page" }; }, "Remove section");
const removeBlock = (sid, bid) => ask("Remove this block? Undo brings it back.", () => { editSection(null, sid, (pg) => forge.removeBlock(pg, sid, bid)); view.value = { kind: "section", sid }; }, "Remove block");
const removePage = () => {
  const p = page();
  if (p.slug === "") return say("The home page can't be removed.");
  ask(`Remove the page "${p.title}" (/${p.slug}/)? Undo brings it back.`, () => { edit(null, (s) => forge.removePage(s, p.id)); pageId.value = site.value.pages[0].id; view.value = { kind: "pages" }; }, "Remove page");
};
const startWith = (fresh, what, then) => ask(`Put your draft aside and start with ${what}? The published version stays as it is, and Undo brings the draft back.`, () => {
  edit(null, () => fresh(forge)); pageId.value = site.value.pages[0].id; go({ kind: then });
}, "Start over");

// A site as a file: to keep, or to open on another phone or computer.
const keepCopy = action("keepCopy", async () => {
  const name = `${slugify(site.value.name) || "site"}.forge.json`, text = JSON.stringify(site.value), host = /** @type {any} */ (globalThis).claude;
  // (A hosted preview's frame refuses downloads, but may save a file itself.)
  if (host?.use) {
    try { await (await host.use("downloads")).save({ filename: name, data: text }); say(`Saved ${name}. Open it from this page on any phone or computer.`, LONG); }
    catch { say("Nothing was saved: the page this editor is shown in doesn't allow it, or you said no."); }
    return;
  }
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  say(apart ? "If nothing was saved, the page this editor is shown in doesn't allow it: open the editor in a tab of its own." : `Your browser is saving ${a.download}. Open it from this page on any phone or computer.`, LONG);
});
async function openCopy(input) {
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  try {
    const data = JSON.parse(await f.text()), opened = forge.loadSite(data);
    if (!opened.pages.length) throw new Error("no pages");
    const count = (s) => s.pages.reduce((n, p) => n + (p?.sections?.length ?? 0), 0), lost = count(data) - count(opened);
    ask(`Open "${opened.name}" from ${f.name} (${opened.pages.length} page${opened.pages.length > 1 ? "s" : ""})? It takes the place of your draft; Undo brings the draft back.${lost ? ` ${lost} section${lost > 1 ? "s are" : " is"} of a kind this editor doesn't have and will be missing.` : ""}`, () => {
      edit(null, () => opened); pageId.value = opened.pages[0].id; go({ kind: "page" });
    }, "Open it");
  } catch { say(`${f.name} isn't a site saved from this editor.`, LONG); }
}
const confirmYes = action("confirmYes", () => { const m = modal.value; modal.value = null; m?.yes?.(); });

// Publishing: a confirm box that shows what changes, then the commit. The
// repo here is a pretend one: it holds what this browser last published,
// from whichever tab, so a tab that is behind is refused as it would be by a
// real one. (With a real one, keep the `base` that publish returns and pass
// it to the next publish.)
async function commit(change) {
  const there = liveKept ? readSite(await store.get(KEY.live)) : live.value;
  const r = await memoryCommit({ files: there ? forge.exportSite(there).files : {} })(change);
  commits.value = [{ id: r.id, message: r.message, at: r.at, files: r.files.length, deleted: r.deleted.length }, ...commits.value].slice(0, 20);
  await store.set(KEY.log, commits.value);
  return r;
}
const openPublish = action("openPublish", () => {
  if (publishing.value) return say("Still publishing. The result shows here.", 60000);
  const diff = forge.diffSites(live.value, site.value);
  let files, problems;
  try { ({ files, problems } = forge.exportSite(site.value)); } catch (e) { return say(`This can't be published yet: ${String(e.message).replace(/^fried-forge: /, "")}`, LONG); }
  note.value = ""; // or it would cover the buttons
  modal.value = { kind: "publish", diff, problems, message: forge.describeChanges(diff), files: Object.keys(files).sort() };
});
const setMessage = action("setMessage", (v) => { modal.value = { ...modal.value, message: v }; });
const doPublish = action("doPublish", async () => {
  const m = modal.value;
  if (m?.kind !== "publish" || publishing.value) return;
  // The site as it is now. What is changed while this goes through isn't published, so it isn't called live or saved.
  const s = site.value, savedBefore = saved.value;
  publishing.value = true;
  let r = null, refused = "", kept = true;
  try {
    r = await forge.publish(s, live.value, { commit, message: m.message });
    if (!r.ok) refused = r.reason === "stale" ? r.message : r.reason === "unchanged" ? "Nothing changed, so nothing was published." : "The site has problems to fix first.";
  } catch (e) { refused = `Publishing went wrong (${String(e.message).replace(/^fried-forge: /, "")}). Look at the live site before you try again.`; }
  if (r?.ok) {
    live.value = s;
    liveKept = kept = await store.set(KEY.live, s);
    // The draft is now the same as the live version, so a word is enough. A draft saved in the meantime, here or in another tab, is newer: leave it.
    if (saved.value === savedBefore && !(await otherDraft())) {
      if (await store.set(KEY.draft, kept ? "live" : s)) saved.value = s; else kept = false;
    }
  }
  publishing.value = false;
  // The box may have been closed while this went on: then the news comes as a note.
  const open = modal.value?.kind === "publish";
  const lost = " This browser has no room to keep a copy, though: the editor forgets it when the page closes.";
  if (r?.ok && open) modal.value = { kind: "published", result: r, lost: kept ? "" : lost };
  else if (r?.ok) say(`Published (pretend): ${r.message.replace(/^Publish: /, "")}.${kept ? "" : lost}`, LONG);
  else if (open) modal.value = { ...modal.value, refused, stale: r?.reason === "stale" };
  else say(`Not published. ${refused}`, LONG);
});
// After "stale": what someone else published becomes the draft, with this
// editor's own hidden sections put back (they are never in what is published).
const openLive = action("openLive", async () => {
  const there = readSite(await store.get(KEY.live));
  if (!there) return say("The live version couldn't be opened.", LONG);
  const { site: s, missing } = forge.openPublished(forge.exportSite(there).files["forge/site.json"], site.value, there);
  edit(null, () => s);
  live.value = there;
  modal.value = null;
  settle();
  say(`This is the live version now. Undo brings your own draft back.${missing ? ` ${missing} hidden section${missing > 1 ? "s are" : " is"} only in the browser that hid ${missing > 1 ? "them" : "it"}.` : ""}`, LONG);
});
const render = action("render", () => {});

// ------------------------------------------------------------ preview

let frame = null, shape = "", shown = new Map(), picked = "";
let liveSeen = null, liveCount = 0;              // counts live versions, so a new one is noticed
// One function for good: a new one at each render would make fried call it
// again, and the whole preview would be written anew at every letter typed.
function frameRef(el) { frame = el; written = null; shape = ""; if (el) setTimeout(updatePreview, 0); }
// Some browsers swap an empty frame's document after it is first written to.
function frameLoaded() { if (!apart && frame?.contentDocument && frame.contentDocument !== written) { shape = ""; updatePreview(); } }
// The editor's marks in the preview: a dashed edge on hover, and on the
// section or block being edited a frame with its name on a tab, drawn over
// the section (an outline would sit under the section's own backgrounds).
const PREVIEW_HEAD = `<style>[data-forge-section]{cursor:pointer}
[data-forge-section]:hover{outline:1px dashed #e0a458;outline-offset:-1px}
.forge-picked{position:relative}
.forge-picked::after{content:"";position:absolute;inset:0;border:2px solid #e0a458;pointer-events:none;z-index:50}
.forge-picked::before{content:attr(data-forge-name);position:absolute;top:0;left:0;z-index:51;background:#e0a458;color:#0b0908;font:600 11px/1.6 ui-monospace,Consolas,monospace;padding:0 6px;pointer-events:none}
nav .forge-picked::before{top:auto;bottom:100%;white-space:nowrap}</style>`;

// What the editor does to the preview's page. It is run on the page itself,
// or, where the browser keeps the two apart, sent there as text: so it uses
// nothing from outside itself. `tell(sid, bid)` gets the section tapped.
function previewTools(doc, tell) {
  const find = (id) => doc.querySelector(`[data-forge-block="${id}"],[data-forge-section="${id}"]`);
  doc.addEventListener("click", (e) => {
    if (!e.target.closest) return;
    if (!e.target.closest("summary")) e.preventDefault();
    const b = e.target.closest("[data-forge-block]"), s = e.target.closest("[data-forge-section]");
    if (s) tell(s.getAttribute("data-forge-section"), b ? b.getAttribute("data-forge-block") : "");
  }, true);
  return {
    swap(sid, html) { const el = find(sid); if (el) el.outerHTML = html; },
    pick(id) { doc.querySelectorAll(".forge-picked").forEach((el) => el.classList.remove("forge-picked")); if (id) find(id)?.classList.add("forge-picked"); },
    show(id) { find(id)?.scrollIntoView?.({ block: "nearest", behavior: "auto" }); },
    scroll(y) { doc.defaultView.scrollTo(0, y); },
  };
}
function tapped(sid, bid) {
  if (previewMode.value !== "draft") return;
  view.value = bid ? { kind: "block", sid, bid } : { kind: "section", sid };
  render();
  toEditorTop();
}

let written = null, tools = null;                // the document the editor wrote, and its tools
// Inside a sandboxed frame (a page that shows this editor within itself) the
// browser won't let the editor touch the preview's document. Then the page
// goes in as text with the tools in it, and the two talk by message.
let apart = false;                               // the browser refused
let far = null;                                  // { n, ready, queue, y }
let pages = 0;
function farPage(out, y) {
  const me = far = { n: ++pages, ready: false, queue: y ? [["scroll", y]] : [], y };
  tools = Object.fromEntries(["swap", "pick", "show", "scroll"].map((k) => [k, (...a) => {
    if (me.ready) frame.contentWindow.postMessage({ forge: me.n, do: [k, ...a] }, "*"); else me.queue.push([k, ...a]);
  }]));
  frame.srcdoc = out.replace(/<\/body>\s*<\/html>\s*$/, () => `<script>(() => {
const up = (m) => parent.postMessage({ forge: ${me.n}, ...m }, "*");
const tools = (${previewTools})(document, (sid, bid) => up({ tap: [sid, bid] }));
addEventListener("message", (e) => { if (e.source === parent && e.data?.forge === ${me.n}) { const [k, ...a] = e.data.do; tools[k](...a); } });
addEventListener("scroll", () => up({ y: scrollY }), { passive: true });
up({ ready: true });
})()</script></body></html>`);
}
function onFarMessage(e) {
  if (!far || !frame || e.source !== frame.contentWindow || e.data?.forge !== far.n) return;
  if (e.data.ready) { far.ready = true; for (const [k, ...a] of far.queue.splice(0)) tools[k](...a); }
  if (typeof e.data.y === "number") far.y = e.data.y;
  if (e.data.tap) tapped(String(e.data.tap[0]), String(e.data.tap[1]));
}

function updatePreview() {
  if (!frame) return;
  let doc = apart ? null : frame.contentDocument;
  const s = site.value, p = page();
  const showLive = previewMode.value === "live";
  const src = showLive ? live.value : s;
  if (live.value !== liveSeen) { liveSeen = live.value; liveCount++; }
  const lp = src && (src.pages.find((x) => x.id === p.id) ?? src.pages.find((x) => x.slug === p.slug));
  const now = showLive
    ? `live|${lp?.id}|${liveCount}`
    : JSON.stringify([p.id, p.sections.map((x) => [x.id, x.hidden]), s.theme, s.name, p.title]);
  if (now !== shape || (doc && (!doc.body || doc.body.childElementCount === 0 && p.sections.length))) {
    const samePage = shape.includes(p.id) && shape.startsWith(showLive ? "live" : "[");
    const y = !samePage ? 0 : doc ? doc.defaultView?.scrollY ?? 0 : far?.y ?? 0;
    const words = (t) => `<!doctype html><html lang="en"><body style="font:16px system-ui;padding:24px;color:#555"><p>${t}</p></body></html>`;
    const out = showLive
      ? (lp ? forge.renderPage(src, lp.id) : words(src ? "This page isn't live yet. Publish to put it on the site." : "Nothing is published yet."))
      : p.sections.length ? forge.renderPage(s, p.id, { preview: true, extraHead: PREVIEW_HEAD }) : words("This page is empty. Add a section to it.");
    if (doc) try { doc.open(); } catch { doc = null; }
    if (doc) {
      doc.write(out); doc.close();
      written = doc;
      tools = previewTools(doc, tapped);
      tools.scroll(y);
    } else { apart = true; farPage(out, y); }
    shape = now;
    shown = new Map(p.sections.map((x) => [x.id, x]));
    picked = "";
  } else if (!showLive) {
    for (const sec of p.sections) {
      if (shown.get(sec.id) === sec) continue;
      tools.swap(sec.id, forge.renderSection(s, p, sec, { preview: true }));
      shown.set(sec.id, sec);
      picked = "";
    }
  }
  // Mark what is being edited.
  const want = showLive ? "" : (view.value.bid ?? view.value.sid ?? "");
  if (want !== picked) { tools.pick(want); picked = want; }
}

function scrollPreviewTo(id) { queueMicrotask(() => setTimeout(() => tools?.show(id), 0)); }

onRender(() => updatePreview());

// ---------------------------------------------------------------- bits

const btn = (key, label, onclick, cls = "", extra = {}) => ui("button", { key, type: "button", class: `b ${cls}`, onclick, ...extra }, [label]);
const rule = (label, key) => ui("div", { class: "rule", key }, [ui("span", {}, [label])]);
const bar = (value, min, max, width = 12) => {
  const n = Math.round(((value - min) / Math.max(1, max - min)) * width);
  return "■".repeat(n) + "□".repeat(width - n);
};
const pad2 = (n) => String(n).padStart(2, "0");

// One setting as a field. `set(value, typing)` stores it: `typing` is true
// for each letter or slider move, so that Undo takes them together.
// `values` holds the settings beside it, for a colour that is read on another one.
function field(def, value, set, key, values, defs) {
  if (def.type === "header") return ui("div", { class: "sub", key }, [def.label]);
  const f = control(def, value, set, key);
  const wrong = def.type === "url" ? forge.checkLink(site.value, page(), value) : def.on ? hardToRead(def, value, values, defs) : def.wrong;
  // A field that may get a warning is always wrapped: wrapping it only then would replace the box being typed in.
  if (!f || !(def.info || def.type === "url" || def.on || "wrong" in def)) return f;
  return ui("div", { class: "fwrap", key: key + "-w" }, [
    f,
    wrong ? ui("p", { class: "info wrong", key: key + "-e" }, ["! " + wrong]) : null,
    def.info ? ui("p", { class: "info", key: key + "-i" }, [def.info]) : null,
  ]);
}
const hardToRead = (def, value, values, defs) => [def.on].flat().filter((on) => contrast(value, values[on]) < 4.5)
  .map((on) => `Hard to read on ${defs.find((d) => d.id === on).label} (${values[on]}). Make one of them darker or lighter.`).join(" ");
// Leaving a text field shows what was stored: www.example.com as https://www.example.com.
const showStored = (value) => (e) => { if (e.target.value !== String(value)) e.target.value = value; slugTyped.value = null; };

function control(def, value, set, key) {
  const label = ui("label", { class: "fl", for: key }, [def.label]);
  switch (def.type) {
    case "text": case "url": case "number":
      return ui("div", { class: "f", key }, [label, def.type === "url" ? pagePicker(def, value, set, key) : null, ui("input", {
        id: key, class: "in", type: def.type === "number" ? "number" : "text", value, inputmode: def.type === "url" ? "url" : undefined,
        placeholder: def.type === "url" ? "/page/, https://… or an e-mail address" : "", autocomplete: "off", autocapitalize: def.type === "text" && !("wrong" in def) ? "sentences" : "off", spellcheck: def.type === "text" ? "true" : "false",
        oninput: (e) => set(e.target.value, true), onblur: showStored(value),
      })]);
    case "textarea":
      return ui("div", { class: "f", key }, [label, ui("textarea", { id: key, class: "in", rows: 4, value, oninput: (e) => set(e.target.value, true) })]);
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
      ]), ui("input", { id: key, class: "slider", type: "range", min: def.min, max: def.max, step: def.step ?? 1, value, oninput: (e) => set(Number(e.target.value), true) })]);
    case "colour":
      return ui("div", { class: "f", key }, [label, ui("div", { class: "colour" }, [
        ui("label", { class: "swatch", style: `color:${value}`, title: "Pick a colour" }, ["███", ui("input", { type: "color", value, "aria-label": `${def.label} colour`, oninput: (e) => set(e.target.value, true) })]),
        ui("input", { id: key, class: "in hex", type: "text", value, maxlength: 7, autocomplete: "off", spellcheck: "false", oninput: (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) set(e.target.value, true); }, onblur: (e) => { const v = safeColour(e.target.value, value); if (v !== value) set(v); e.target.value = v; } }),
      ])]);
    case "image":
      return ui("div", { class: "f", key }, [label, ui("div", { class: "img" }, [
        safeImage(value) ? ui("img", { class: "thumb", src: value, alt: "" }) : ui("div", { class: "thumb empty" }, ["no picture"]),
        ui("div", { class: "pics" }, [
          ...SAMPLE_PICTURES.map((p) => btn(`${key}-${p.id}`, p.name, () => set(p.src), `sm ${p.src === value ? "on" : ""}`)),
          ui("label", { class: "b sm file" }, ["Your own…", ui("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", onchange: (e) => pickPicture(e.target, set) })]),
          value ? btn(`${key}-x`, "Remove", () => set(""), "sm") : null,
        ].filter(Boolean)),
      ]), ui("input", { class: "in", type: "text", value: value.startsWith("data:") ? "" : value, placeholder: "or a picture's address (https://…)", inputmode: "url", autocomplete: "off", autocapitalize: "off", "aria-label": `${def.label} address`, oninput: (e) => set(e.target.value, true), onblur: showStored(value.startsWith("data:") ? "" : value) })]);
    default:
      return null;
  }
}

// The site's own pages to link to, so nobody has to type an address.
function pagePicker(def, value, set, key) {
  const at = site.value.pages.find((p) => `/${p.slug}` === (value.replace(/\/$/, "") || "/") && value);
  return ui("select", { key: `${key}-pages`, class: "in pick", "aria-label": `${def.label}: a page of this site`, value: at ? at.id : "", onchange: (e) => {
    const p = site.value.pages.find((x) => x.id === e.target.value);
    if (p) set(p.slug ? `/${p.slug}/` : "/");
  } }, [
    ui("option", { key: "none", value: "", selected: !at }, [value ? "Not a page of this site" : "Pick a page…"]),
    ...site.value.pages.map((p) => ui("option", { key: p.id, value: p.id, selected: p === at }, [p.title || `/${p.slug}/`])),
  ]);
}

async function pickPicture(input, set) {
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  say("Getting the picture ready…", 60000);
  try {
    const p = await preparePicture(f);
    if (set(p.src) === false) return;
    say(p.shrunk ? `Picture added, made smaller for the web: ${p.was.width}x${p.was.height} to ${p.width}x${p.height}.` : "Picture added.");
  } catch (e) { say(String(e.message), LONG); }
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
    p.sections.length ? null : ui("p", { class: "hint", key: "h-empty" }, ["This page has no sections yet. Add the first one."]),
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
  const kinds = Object.entries(t.blocks?.types ?? {}), also = forge.sharedWith(site.value, sid);
  return [
    btn("back", "< Sections", () => go({ kind: "page" }), "back"),
    rule(t.name.toUpperCase(), "r-sec"),
    also.length ? ui("p", { class: "hint", key: "h-shared" }, [`The same on ${also.length === site.value.pages.length - 1 ? "every page" : also.map((o) => o.title).join(", ")}: what you change here changes there too.`]) : null,
    ...t.settings.map((d) => field(d, s.settings[d.id], (v, typing) => setSetting(sid, d.id, v, typing), `f-${sid}-${d.id}`, s.settings, t.settings)),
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
      t.shared ? null : btn("copy", "[=] Copy", () => copySection(sid)),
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
    ...bd.settings.map((d) => field(d, b.settings[d.id], (v, typing) => setBlockSetting(sid, bid, d.id, v, typing), `f-${bid}-${d.id}`, b.settings, bd.settings)),
    ui("div", { class: "acts", key: "bacts" }, [
      btn("bup", "[^] Up", () => moveBlock(sid, bid, -1), "", { disabled: j === 0 }),
      btn("bdn", "[v] Down", () => moveBlock(sid, bid, 1), "", { disabled: j === s.blocks.length - 1 }),
      btn("bcopy", "[=] Copy", () => copyBlock(sid, bid), "", { disabled: s.blocks.length >= (forge.sectionType(s.type).blocks.max ?? Infinity) }),
      btn("brm", "[x] Remove", () => removeBlock(sid, bid), "danger"),
    ]),
  ];
}

function sitePanel() {
  const { name, url, icon, picture, theme } = site.value;
  const f = (id, type, label, value, info) => field({ id, type, label, info }, value, (v, typing) => setSite(id, v, typing), `f-site-${id}`);
  return [
    rule("NAME", "r-name"),
    f("name", "text", "Site name", name, "Shown in the header, the browser's tab, search results and shared links."),
    rule("COLOURS AND TYPE", "r-theme"),
    ...forge.themeSettings.map((d) => field(d, theme[d.id], (v, typing) => setTheme(d.id, v, typing), `f-theme-${d.id}`, theme, forge.themeSettings)),
    rule("IN SEARCH AND SHARED LINKS", "r-site"),
    siteAddress(url),
    f("icon", "image", "Icon in the browser's tab", icon, "A square picture. Without one it is the first letter of the site's name."),
    f("picture", "image", "Picture for shared links", picture, "What WhatsApp and Facebook show beside a link. Without one it is the first photo on the page."),
    rule("YOUR SITE AS A FILE", "r-file"),
    ui("p", { class: "hint", key: "h-file" }, ["Keep a copy, or open it on another phone or computer."]),
    ui("div", { class: "acts", key: "facts" }, [
      btn("keep", "Save a copy", keepCopy),
      ui("label", { key: "open", class: "b file" }, ["Open a copy…", ui("input", { type: "file", accept: ".json,application/json", "aria-label": "Open a copy", onchange: (e) => openCopy(e.target) })]),
    ]),
    rule("START OVER", "r-over"),
    ui("div", { class: "acts", key: "oacts" }, [
      btn("empty", "Empty site", () => startWith(emptySite, "an empty site", "site"), "danger"),
      btn("over", "Demo shop", () => startWith(demoSite, "the demo shop", "page"), "danger"),
    ]),
    rule("EDITOR", "r-editor"),
    ui("div", { class: "acts", key: "eacts" }, [btn("look", look.value === "ink" ? "Editor on paper" : "Editor on ink", toggleLook)]),
  ];
}
// Its value is kept only once it is a whole address, so it is stored on leaving the field, not at every letter.
function siteAddress(url) {
  const key = "f-site-url";
  return ui("div", { class: "fwrap", key: key + "-w" }, [
    ui("div", { class: "f", key }, [ui("label", { class: "fl", for: key }, ["Address of the site"]), ui("input", { id: key, class: "in", type: "text", value: url, inputmode: "url", placeholder: "https://…", autocomplete: "off", autocapitalize: "off", spellcheck: "false", onchange: (e) => {
      const typed = e.target.value.trim();
      setSite("url", typed);
      if (typed && !site.value.url) say(`"${typed}" isn't an address. It looks like https://example.com`, LONG);
      e.target.value = site.value.url;
    } })]),
    ui("p", { class: "info", key: key + "-i" }, ["Where it will be once it is live. Shared links need it to show a picture."]),
  ]);
}

function slugWrong(p) {
  const t = slugTyped.value;
  if (t) return `${t.text.trim() ? "An address needs letters a-z or digits" : "Only the home page has an empty address"}. This page stays at /${p.slug}/ until you type another.`;
  const other = site.value.pages.find((x) => x.id !== p.id && x.slug === p.slug);
  return other ? `"${other.title}" has this address too. Change one of them before you publish.` : "";
}

function pagesPanel() {
  const p = page();
  return [
    rule("PAGES", "r-pages"),
    ui("div", { class: "list", key: "pages" }, site.value.pages.map((x) => ui("div", { key: x.id, class: `row ${x.id === p.id ? "on" : ""}` }, [
      ui("button", { type: "button", class: "b grow", onclick: () => { pageId.value = x.id; render(); } }, [`${x.id === p.id ? "▸" : " "} ${x.title}`, ui("span", { class: "dim" }, [`  /${x.slug}${x.slug ? "/" : ""}`])]),
    ]))),
    btn("addp", "[ + Add page ]", addPage, "wide"),
    rule(`THIS PAGE · ${p.title.toUpperCase()}`, "r-this"),
    ui("div", { class: "this-page", key: `tp-${p.id}` }, [field({ id: "title", type: "text", label: "Title" }, p.title, setTitle, `f-${p.id}-title`)]),
    p.slug === ""
      ? ui("p", { class: "hint", key: "h-home" }, ["This is the home page: its address is the site's own (/)."])
      : field({ id: "slug", type: "text", label: "Address (after the /)", wrong: slugWrong(p) }, p.slug, setSlug, `f-${p.id}-slug`),
    // Below the title: the menu shows the title it has now.
    menuWithout(p) ? btn("menu", "[+] Put it in the menu", addToMenu, "wide") : null,
    field({ id: "about", type: "textarea", label: "Description", info: "One or two sentences. Search engines and shared links show them under the title." }, p.description, setDescription, `f-${p.id}-about`),
    p.slug === "" ? null : btn("rmp", "[x] Remove this page", removePage, "danger wide"),
  ];
}

function panel() {
  const v = view.value;
  if (v.kind === "section") return sectionPanel(v.sid);
  if (v.kind === "block") return blockPanel(v.sid, v.bid);
  if (v.kind === "add") return addPanel(v.after);
  if (v.kind === "site") return sitePanel();
  if (v.kind === "pages") return pagesPanel();
  return pagePanel();
}

const tab = (kind, label) => {
  const on = kind === "page" ? ["page", "section", "block", "add"].includes(view.value.kind) : view.value.kind === kind;
  return ui("button", { key: `t-${kind}`, type: "button", class: `b tab ${on ? "on" : ""}`, "aria-pressed": on ? "true" : "false", onclick: () => go({ kind }) }, [on ? `[${label}]` : ` ${label} `]);
};

// --------------------------------------------------------------- modals

// The box takes the focus as it opens: the phone's keyboard goes away, and a keyboard's Tab starts in it.
const boxRef = (el) => el?.focus?.();
function modalBox() {
  const m = modal.value;
  if (!m) return null;
  let body;
  if (m.kind === "confirm") {
    body = [ui("h2", {}, ["Are you sure?"]), ui("p", {}, [m.text]), ui("div", { class: "acts end" }, [btn("no", "Cancel", closeModal), btn("yes", m.label ?? "Yes", confirmYes, "danger")])];
  } else if (m.kind === "clash") {
    body = [
      ui("h2", {}, ["Two drafts"]),
      ui("p", {}, ["Another tab or window of this browser has saved a different draft since this one was opened. Only one can be kept."]),
      ui("div", { class: "acts end" }, [btn("no", "Cancel", closeModal), btn("theirs", "Open the other one", openOther), btn("mine", "Keep this one", () => { modal.value = null; saveDraft(true); }, "primary")]),
    ];
  } else if (m.kind === "publish") {
    const errors = m.problems.filter((p) => p.level === "error"), warns = m.problems.filter((p) => p.level === "warn");
    const d = m.diff;
    const hiddenCount = site.value.pages.reduce((n, p) => n + p.sections.filter((s) => s.hidden).length, 0);
    const lines = [
      ...(d.name || d.site.length ? [`~ site: ${[...(d.name ? ["name"] : []), ...d.site].join(", ")}`] : []),
      ...(d.theme.length ? [`~ theme: ${d.theme.join(", ")}`] : []),
      ...d.pages.flatMap((p) => {
        const where = p.slug ? `/${p.slug}/` : "home";
        if (p.change !== "changed") return [`${p.change === "added" ? "+" : "-"} ${p.title} (${where}) ${p.change === "added" ? "new page" : "removed"}`];
        return [`~ ${p.title} (${where})${p.moved ? ", sections moved" : ""}${p.renamed ? ", title or address" : ""}${p.described ? ", description" : ""}`, ...p.sections.map((s) => `    ${s.change === "added" ? "+" : s.change === "removed" ? "-" : "~"} ${s.name} ${s.change}`)];
      }),
    ];
    body = [
      ui("h2", {}, [live.value ? "Publish these changes?" : "Publish the site for the first time?"]),
      errors.length ? ui("div", { class: "warn" }, [ui("strong", {}, ["Fix these first:"]), ...errors.map((e) => ui("div", {}, ["! " + e.message]))]) : null,
      !errors.length && !d.changed ? ui("p", {}, ["Nothing to publish: the live site already matches your draft."]) : null,
      d.changed ? ui("pre", { class: "diff" }, [lines.join("\n")]) : null,
      warns.length ? ui("div", { class: "dim warns" }, warns.map((w) => ui("div", {}, ["· " + w.message]))) : null,
      d.changed && !errors.length ? ui("label", { class: "fl", for: "msg" }, ["What changed, for your own records"]) : null,
      d.changed && !errors.length ? ui("input", { id: "msg", class: "in", type: "text", value: m.message, disabled: publishing.value, oninput: (e) => setMessage(e.target.value) }) : null,
      d.changed && !errors.length && dirty() ? ui("p", { class: "dim small" }, ["Publishing saves your draft too."]) : null,
      hiddenCount ? ui("p", { class: "dim small" }, [`${hiddenCount} hidden section${hiddenCount > 1 ? "s stay" : " stays"} in this browser and ${hiddenCount > 1 ? "aren't" : "isn't"} published: nobody can read ${hiddenCount > 1 ? "them" : "it"} on the site.`]) : null,
      ui("p", { class: "proto small" }, ["Prototype: this only pretends. Nothing leaves this page."]),
      d.changed && !errors.length ? ui("details", { class: "src" }, [ui("summary", {}, [`Show the ${m.files.length} files`]), ui("pre", { class: "code" }, [m.files.join("\n")]), ui("p", { class: "dim small" }, ["The real Forge commits them to the site's Git repo, and Netlify builds the site from it."])]) : null,
      m.refused ? ui("div", { class: "warn", role: "alert" }, [m.refused]) : null,
      publishing.value ? ui("p", { class: "small" }, ["Publishing. It can't be called back now: closing this box doesn't stop it."]) : null,
      ui("div", { class: "acts end" }, [
        btn("cancel", publishing.value || m.stale || !d.changed ? "Close" : "Cancel", closeModal),
        m.stale ? btn("theirs", "Open the live version", openLive, "primary")
          : d.changed && !errors.length ? btn("go", publishing.value ? "Publishing…" : "Publish now", doPublish, "primary", { disabled: publishing.value }) : null,
      ].filter(Boolean)),
    ];
  } else if (m.kind === "published") {
    const r = m.result;
    body = [
      ui("h2", {}, ["Published (pretend)"]),
      m.lost ? ui("div", { class: "warn" }, [m.lost.trim()]) : null,
      ui("p", {}, ["This is where your site would go live. Nothing has left this page. Tap See it live for the published page, as a visitor gets it."]),
      ui("details", { class: "src" }, [ui("summary", {}, ["Show the commit"]), ui("pre", { class: "code" }, [`commit ${r.commit.id}\n${r.message}\n\n${r.commit.files.map((f) => "  " + f).join("\n")}${r.deleted.length ? "\n" + r.deleted.map((f) => "- " + f).join("\n") : ""}`])]),
      ui("details", { class: "src" }, [ui("summary", {}, ["Show index.html"]), ui("pre", { class: "code" }, [r.files["index.html"].slice(0, 6000) + (r.files["index.html"].length > 6000 ? "\n…" : "")])]),
      ui("div", { class: "acts end" }, [btn("seeLive", "See it live", () => { modal.value = null; previewMode.value = "live"; previewOpen.value = true; }), btn("done", "Done", closeModal, "primary")]),
    ];
  }
  return ui("div", { key: "modal", class: "veil", role: "presentation", tabIndex: -1, onclick: (e) => { if (e.target === e.currentTarget) closeModal(); } }, [
    ui("div", { class: "box", role: "dialog", "aria-modal": "true", "aria-label": { publish: "Publish", published: "Published", clash: "Two drafts" }[m.kind] ?? "Confirm", tabIndex: -1, ref: boxRef }, body),
  ]);
}

// ------------------------------------------------------------------ app

function App() {
  const isDirty = dirty();
  const differs = !isLive(live.value, site.value);
  const w = device.value === "fit" ? "100%" : `${device.value}px`;
  const draft = previewMode.value === "draft";
  document.documentElement.dataset.look = look.value;
  return ui("div", { class: `app ${previewOpen.value ? "" : "closed"}`, key: "app" }, [
    // On a phone the bar and the preview stay at the top while the settings scroll under them.
    ui("div", { class: "top", key: "top" }, [
      ui("header", { class: "bar", key: "bar" }, [
        ui("div", { class: "brand", key: "brand" }, [ui("span", { class: "wide-only" }, ["╔ "]), "FORGE", ui("span", { class: "wide-only" }, [" ╗"])]),
        ui("div", { class: `status ${isDirty ? "unsaved" : ""}`, key: "status", "aria-live": "polite", title: isDirty ? "Changes not saved" : differs ? "Saved, not published" : "Published" }, [isDirty ? "●" : differs ? "○" : "✓", ui("span", { class: "word" }, [isDirty ? " unsaved" : differs ? " not live" : " live"])]),
        ui("div", { class: "barbtns", key: "barbtns" }, [
          btn("undo", "Undo", undo, "sm", { disabled: !history.canUndo, title: "Undo (Ctrl+Z)" }),
          btn("redo", "Redo", redo, "sm wide-only", { disabled: !history.canRedo, title: "Redo (Ctrl+Shift+Z)" }),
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
          ui("iframe", { key: "frame", title: "Preview of the site", class: "frame", style: `width:${w}`, ref: frameRef, onload: frameLoaded }),
        ]),
      ]),
    ]),
    ui("main", { class: "editor", key: "editor" }, [
      ui("nav", { class: "tabs", key: "tabs", "aria-label": "Editor" }, [tab("page", "Sections"), tab("pages", "Pages"), tab("site", "Site")]),
      ui("div", { class: "panel", key: `panel-${view.value.kind}` }, panel()),
      ui("p", { class: "foot", key: "foot" }, [`fried-forge · ${{ big: "drafts stay in this browser", small: "drafts stay in this browser, which has little room for photos", none: "this browser keeps no drafts" }[store.kind]} · publishing is pretend here`]),
    ]),
    note.value ? ui("div", { class: "note", key: "note", role: "status", tabIndex: -1, title: "Tap to close", onclick: () => { note.value = ""; } }, [note.value]) : null,
    modalBox(),
  ]);
}

function onKey(e) {
  if (e.key === "Escape" && modal.value) { closeModal(); render(); }
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "s") { e.preventDefault(); if (dirty()) saveDraft(); }
  // Undo and Redo, but not while typing: there the field's own undo works.
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
  if (mod && k === "z" && !typing && !modal.value) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  if (mod && k === "y" && !typing && !modal.value) { e.preventDefault(); redo(); }
}

// Opens the draft, else the version published from here, else the demo shop.
async function start() {
  store = await openStore();
  const [d, l, log] = [await store.get(KEY.draft), readSite(await store.get(KEY.live)), await store.get(KEY.log)];
  const draft = d === "live" ? l : readSite(d);   // "live": nothing was changed since it was published
  live.value = l;
  site.value = draft ?? l ?? demoSite(forge);
  saved.value = site.value;
  commits.value = Array.isArray(log) ? log : [];
  pageId.value = site.value.pages[0].id;
  if (d && !draft) say(`Your saved draft couldn't be read. This is ${l ? "the published version" : "the demo shop"}.`, LONG);
  else if (store.kind === "none") say("This browser doesn't let the page keep anything: your changes are lost when you close it.", LONG);
  else if (store.kind === "small") say("This browser gives the editor little room (about 5 MB): drafts with many photos may not fit.", LONG);
  const root = document.getElementById("root");
  root.textContent = "";
  mount(App, root);
  addEventListener("keydown", onKey);
  addEventListener("message", onFarMessage);
  addEventListener("beforeunload", (e) => { if (dirty() || publishing.value) { e.preventDefault(); e.returnValue = ""; } });
}
start();
