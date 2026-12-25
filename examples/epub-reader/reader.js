// fried reader: an EPUB reader drawn entirely in characters, phone first.
//
// A bookshelf to pick a book from, a paged reading view, and the people,
// places and things in the book lit up in colour: tap one for its note.
// One note serves every place the same thing is named, and a note only
// shows what is known by the page you are on. Names with no note yet (ones
// the book keeps using) are lit too, more quietly: that is where an AI would
// write the next note. Highlights can be turned off ("names" at the top).
//
// Built on FriedJS: fried.js mounts the canvas and the file picker;
// fried-grid draws the characters; fried-grid-ui the buttons, boxes and
// modals; fried-pointer the taps and swipes; fried-look the look (Colour on
// paper) and the little pictures; fried-db keeps your place and your books;
// fried-epub reads the books; fried-lexicon finds and wraps the names.

import { mount, ui } from "../../fried.js";
import { createGrid, createGridRenderer, scaleColor, mixColor } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createLook, RAMPS, pixelsToCells, paletteRows } from "../../addons/fried-look.js";
import { createDatabase } from "../../addons/fried-db.js";
import { readEpub, firstStoryChapter } from "../../addons/fried-epub.js";
import { createLexicon, scanMentions, findCandidates, wrapMarked, comparePos } from "../../addons/fried-lexicon.js";
import { SAMPLE_BOOKS } from "./samples.js";

const look = createLook("colour");
const gui = createGridUi(look.ui);
const T = gui.theme;
const KIND = { person: 0xc0392b, place: 0x2e8b57, thing: 0x2f6fd0, unknown: 0x8a6fb8 };
const KIND_WORD = { person: "person", place: "place", thing: "thing", unknown: "not written yet" };
const inkOf = (c, t = 0.42) => look.drawn(c, t);
const WOOD = 0x8b5a2b, GOLD = 0xc9a227, ADD_COLOURS = [0xc08a2e, 0x7a4fa0, 0x2e8c8c, 0x9c4a6e, 0x5a6e2e];

// ---- where things are kept (IndexedDB through fried-db; memory only if the browser refuses) ----
// A write the browser refused (its storage is full, most often): say so, once, instead of losing a book quietly.
let warned = false;
const onError = (err) => {
  if (warned) return;
  warned = true;
  const full = err && err.name === "QuotaExceededError";
  app.modal = { kind: "message", text: (full ? "This browser's storage is full" : "This browser would not save that") + ", so what you just added or changed may be gone the next time you open the reader." };
  draw();
};
const db = createDatabase("fried-reader", ["books", "places", "settings"], { onError });
const { books: myBooks, places, settings } = db.collections;
// AI-written notes, one record per book and name: { id: "book|entry", kind, notes: [{ at, text, source }], checkedAt }.
// (A database of its own: fried-db opens a database once, so a collection added to one already made would not be there.)
const notesDb = createDatabase("fried-reader-notes", ["notes"], { onError });
const aiNotes = notesDb.collections.notes;
const setting = (id, fallback) => { const s = settings.value.find((x) => x.id === id); return s ? s.value : fallback; };
const saveSetting = (id, value) => settings.put({ id, value });

// What was kept is back (or can't be: no IndexedDB here, and then the shelf works and nothing is kept).
const ready = Promise.allSettled([db.init(), notesDb.init()]);

// ---- the app's own state (plain data; every change ends in draw()) ----
const app = {
  view: "shelf",            // "shelf" | "read"
  selected: null,           // a book's id on the shelf
  open: null,               // the book being read: { desc, book, lex, seen, layouts, chapter, page, at,
                            //   writing (entry id -> true while its note is being written, or an error message) }
  modal: null,              // { kind: "entry", id } | { kind: "contents" } | { kind: "about" } | { kind: "message", text }
  loading: null,            // words shown while a book opens
  names: true,              // highlights on
  hinted: false,            // "tap a coloured name" has been shown and used
  ai: false,                // the server can write notes (Claude Haiku 5.5): see server.mjs
};
const shelf = () => [
  ...SAMPLE_BOOKS.map((b) => ({ ...b, sample: true, title: b.title || b.spine, author: b.author || "" })),
  ...myBooks.value.map((b, i) => ({ ...b, sample: false, colour: b.colour || ADD_COLOURS[i % ADD_COLOURS.length], height: b.height || 10 })),
];
// Titles of the sample books, read from them once opened (so the shelf can say them before).
const SAMPLE_TITLES = { alice: ["Alice’s Adventures in Wonderland", "Lewis Carroll"], oz: ["The Wonderful Wizard of Oz", "L. Frank Baum"], treasure: ["Treasure Island", "Robert Louis Stevenson"] };
for (const b of SAMPLE_BOOKS) [b.title, b.author] = SAMPLE_TITLES[b.id] || [b.spine, ""];

// ---- the grid, its renderer and the pointer ----
let grid = createGrid(40, 30), renderer = null, canvasEl = null, fileEl = null, cols = 40, rows = 30;
let ptr = { x: -1, y: -1, down: false };
let pageMarks = [];         // the marks drawn on the page: [{ x, y, len, id }], for a near-miss tap
let queued = false, tapped = false;    // tapped: a tap waits to be handled, and the frame after it shows what it did
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame(); }); } };

function fit() {
  if (!renderer || !canvasEl) return;
  const at = app.open ? place() : null;                  // the line being read, before the pages are laid out again
  const W = window.innerWidth, H = window.innerHeight, dpr = window.devicePixelRatio || 1;
  // About 9 CSS pixels a column on a phone, 10 on a big screen; cells about 2.15 times as tall as wide.
  const target = W < 520 ? 9 : 10;
  cols = Math.max(30, Math.floor(W / target));
  const cw = W / cols, ch = cw * 2.15;
  rows = Math.max(12, Math.floor(H / ch));               // (a phone on its side has about 14)
  grid = createGrid(cols, rows);
  renderer.resize(cols, rows, cols * cw, rows * ch, dpr);
  if (at) { app.open.layouts = new Map(); goToPlace(at); }
  frame();
}

// ---- books written from right to left ----
// The grid puts letters down from left to right, one to a cell, so a line of
// Hebrew or Arabic is turned round for it here (what is Latin or a number in
// it keeps its own direction), and an Arabic letter takes the shape it has
// beside its neighbours, which the browser can't see from inside one cell.
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, POINTS = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0610-\u061a\u064b-\u065f\u0670]/g;
const rightToLeft = (s) => { const m = /\p{L}/u.exec(s); return !!m && RTL.test(m[0]); };
const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "«": "»", "»": "«", "‹": "›", "›": "‹", "<": ">", ">": "<" };
const SHAPES = new Map();         // letter -> [alone, end, start, middle]
for (let cp = 0xfe80; cp <= 0xfef4; cp++) { const c = String.fromCodePoint(cp), l = c.normalize("NFKC"); if (!SHAPES.has(l)) SHAPES.set(l, []); SHAPES.get(l).push(c); }
function shaped(cs) {
  const joins = (c) => (SHAPES.get(c) || []).length === 4;     // (reaches out to the letter after it; those with two shapes only take the one before)
  return cs.map((c, i) => { const f = SHAPES.get(c); if (!f || f.length < 2) return c; const before = joins(cs[i - 1]), after = joins(c) && (SHAPES.get(cs[i + 1]) || []).length > 1; return f[(before ? 1 : 0) + (after ? 2 : 0)] || c; });
}
// The letters of `s` in the order they are drawn, and where each one went: { text, to: [new place of each] }.
function turned(s) {
  const cs = shaped([...s]), n = cs.length, order = [];
  for (let i = n - 1; i >= 0; i--) {
    if (/[\p{L}\p{N}]/u.test(cs[i]) && !RTL.test(cs[i])) {     // a run that reads left to right: from its first letter to its last
      let from = i;
      for (let j = i - 1; j >= 0 && !RTL.test(cs[j]); j--) if (/[\p{L}\p{N}]/u.test(cs[j])) from = j;
      for (let j = from; j <= i; j++) order.push(j);
      i = from;
    } else { cs[i] = MIRROR[cs[i]] || cs[i]; order.push(i); }
  }
  const to = [];
  order.forEach((from, x) => { to[from] = x; });
  return { text: order.map((i) => cs[i]).join(""), to };
}
const face = (s) => (rightToLeft(s) ? turned(s).text : s);
// A wrapped line of such a paragraph, against the right edge, its names with it.
function turnLine(l, W) {
  const cs = [...l.text], lead = cs.findIndex((c) => c !== " "), t = turned(cs.slice(Math.max(0, lead)).join("")), x0 = Math.max(0, W - Math.max(0, lead) - t.to.length);
  return { ...l, text: " ".repeat(x0) + t.text, marks: l.marks.map((m) => { const at = t.to.slice(m.x - lead, m.x - lead + m.len); return { ...m, x: x0 + Math.min(...at) }; }) };
}

// ---- opening a book ----
function chapterByLabel(book, label) {
  const re = new RegExp("^(Chapter\\s+)?" + label + "\\b");
  const i = book.chapters.findIndex((c) => re.test(c.title));
  return i < 0 ? 0 : i;
}
// (A note on what a paragraph says waits until the paragraph has been read to its end.)
const whenRead = (book, c, p) => [c, p, Math.max(0, ((book.chapters[c].paragraphs || [])[p] || "").length - 1)];
async function bytesOf(file) {
  let res;
  try { res = await fetch(file); } catch { throw new Error("it could not be fetched. Is there a connection?"); }
  if (!res.ok) throw new Error("it could not be fetched (" + res.status + ").");
  return res;
}
// "Marsh" is "Doctor Marsh" when that is the only longer name it is part of: one note serves both. ("Bennet", with a
// Jane and an Elizabeth about, stays a name of its own.)
function whole(c, found) {
  if (c.name.includes(" ")) return null;
  const longer = found.filter((o) => o.name.startsWith(c.name + " ") || o.name.endsWith(" " + c.name));
  return longer.length === 1 ? longer[0] : null;
}
// What isn't the story: no names are looked for there, nor counted.
const AFTERWORDS = /\b(backmatter|endnotes|footnotes|loi|index|bibliography|colophon|copyright-page|imprint)\b/;
const PUBLISHER = /\b(project gutenberg|standard ebooks|gutenberg)\b/i;
let justAdded = null;            // a book read to put it on the shelf, kept for when it is opened next: { id, book }
async function openBook(desc) {
  app.loading = "Opening " + desc.title + " …";
  app.modal = null;
  app.removing = null;
  draw();
  try {
    await ready;                             // (your place in it is read first, or it would open at the start and forget the place)
    // (A sample may come already read, as JSON: where .epub files cannot be served, preview.mjs writes them that way.)
    const book = justAdded && justAdded.id === desc.id ? justAdded.book
      : desc.bytes ? await readEpub(desc.bytes)
      : desc.file.endsWith(".json") ? await (await bytesOf(desc.file)).json()
      : await readEpub(await (await bytesOf(desc.file)).arrayBuffer());
    justAdded = null;
    if (!book.chapters.length) throw new Error("it has no words to read, only pictures.");
    for (const c of book.chapters) c.paragraphs = c.paragraphs.map((p) => (RTL.test(p) ? p.replace(POINTS, "") : p));
    const lex = createLexicon();
    for (const e of desc.entries || []) lex.add({ ...e, source: "sample", notes: [] });
    // Where a name is first met, and how often, count from where the story starts (not the introduction).
    const start = firstStoryChapter(book);
    const story = book.chapters.map((c, i) => (i < start || !c.linear || AFTERWORDS.test(c.kind) || PUBLISHER.test(c.title) ? { paragraphs: [] } : c));
    const first = scanMentions(lex, story);
    for (const e of desc.entries || []) {
      lex.get(e.id).notes = e.notes.map((n) => ({ text: n.text, at: n.at === "first" ? first.places(e.id)[0] || [0, 0] : whenRead(book, chapterByLabel(book, n.at[0]), n.at[1]) }));
    }
    // The names the book keeps using with no note: lit quietly, where an AI would write the next note.
    const found = findCandidates(story, { lexicon: lex, min: desc.sample ? 6 : 3, max: desc.sample ? 12 : 40 }).filter((c) => !PUBLISHER.test(c.name));
    for (const c of found) {
      if (whole(c, found)) continue;
      const aliases = found.filter((o) => whole(o, found) === c).map((o) => o.name);
      lex.add({ id: "new:" + c.name, name: c.name, aliases, kind: "unknown", source: "none", notes: [] });
    }
    const seen = scanMentions(lex, story);
    // Notes written by the AI before, for this book: back on their entries.
    for (const kept of aiNotes.value) {
      const r = { ...kept };
      if (!r.id.startsWith(desc.id + "|")) continue;
      const e = lex.get(r.id.slice(desc.id.length + 1));
      if (!e) continue;
      // (One written before 0.30 counts chapters by file: put right, or it would tell of what comes later.)
      if (!r.split) { const right = (at) => { if (!at) return at; const p = fromBefore(book, { chapter: at[0], para: at[1] }); return [p.chapter, p.para, ...at.slice(2)]; }; r.notes = r.notes.map((n) => ({ ...n, at: right(n.at) })); r.checkedAt = right(r.checkedAt); }
      e.notes = [...(e.notes || []).filter((n) => n.source !== "ai"), ...r.notes].sort((a, b) => comparePos(a.at || [0, 0], b.at || [0, 0]));
      if (e.kind === "unknown" && r.kind) e.kind = r.kind;
      e.checkedAt = r.checkedAt || null;
    }
    let left = places.value.find((p) => p.id === desc.id);
    if (left && left.of === undefined) left = { ...left, ...fromBefore(book, left) };
    const chapter = left ? Math.min(left.chapter, book.chapters.length - 1) : start;
    app.open = { desc, book, lex, seen, layouts: new Map(), chapter, page: 0, at: null, writing: new Map() };
    if (!desc.sample && (desc.title !== book.title || desc.author !== book.author)) myBooks.update(desc.id, { title: book.title, author: book.author });
    app.view = "read";
    app.loading = null;
    goToPlace({ chapter, para: left ? left.para : 0, part: (left && left.part) || 0 });
  } catch (err) {
    app.loading = null;
    app.modal = { kind: "message", text: "That book could not be opened: " + whyNot(err) };
  }
  draw();
}

// A place kept before chapters that share a file were told apart (0.30): the
// chapter was the file, and the paragraph was counted from the file's start.
function fromBefore(book, left) {
  let file = -1, c = 0, para = left.para || 0;
  const fileOf = (i) => book.chapters[i] && book.chapters[i].href.split("#")[0];
  for (; c < book.chapters.length; c++) { if (c === 0 || fileOf(c) !== fileOf(c - 1)) file++; if (file === left.chapter) break; }
  while (c + 1 < book.chapters.length && fileOf(c + 1) === fileOf(c) && para >= book.chapters[c].paragraphs.length) { para -= book.chapters[c].paragraphs.length; c++; }
  return { chapter: c, para };
}

// What went wrong, in words for a reader and not for a programmer.
const whyNot = (err) => {
  const m = String((err && err.message) || err).replace(/^fried-epub: /, "");
  return /not a zip|central directory|container/i.test(m) ? "it isn't an EPUB, or the file is damaged." : m;
};
async function addBookFromFile(file) {
  if (!file) return;
  app.loading = "Reading " + file.name + " …";
  draw();
  try {
    await ready;
    const bytes = await file.arrayBuffer();
    const book = await readEpub(bytes);
    if (!book.chapters.length) throw new Error("it has no words to read, only pictures.");
    const same = myBooks.value.find((b) => b.title === book.title && b.author === book.author && b.bytes.byteLength === bytes.byteLength);
    if (same) { app.selected = same.id; app.loading = null; draw(); return; }      // it is on the shelf already
    const id = "mine-" + Date.now().toString(36);
    const spine = (book.title || file.name).replace(/^(the|a|an)\s+/i, "").split(/[\s:,]+/)[0].toUpperCase().slice(0, 9);
    myBooks.insert({ id, title: book.title, author: book.author, spine, bytes, height: 8 + (spine.length % 4), colour: ADD_COLOURS[myBooks.value.length % ADD_COLOURS.length] });
    app.selected = id;
    justAdded = { id, book };
    gui.scrollTo("shelf-scroll", 1e6);           // (a full shelf scrolls to show it: new books go at the end)
  } catch (err) {
    app.modal = { kind: "message", text: "That file could not be read as an EPUB: " + whyNot(err) };
  }
  app.loading = null;
  draw();
}

// ---- the reading view's pages ----
function textWidth() { return Math.min(cols - (cols < 48 ? 2 : 4), 64); }
// (A row of air under the top buttons where there is room, so a finger can tell them from the chapter's name.)
const airRow = () => (rows >= 24 ? 1 : 0);
function textRows() { return Math.max(6, rows - 6 - airRow()); }
function layout(chIndex) {
  const o = app.open, W = textWidth(), P = textRows(), key = chIndex + ":" + W + ":" + P + ":" + app.names;
  let L = o.layouts.get(key);
  if (L) return L;
  const ch = o.book.chapters[chIndex];
  const lines = [];
  // The chapter's opening: its number on a line of its own ("~ I ~"), then its name.
  const centre = (t) => " ".repeat(Math.max(0, Math.floor((W - [...t].length) / 2))) + t;
  const m = /^([IVXLC]+|\d+|Chapter [^:]+|Part [^:]+):\s*(.+)$/.exec(ch.title);
  if (m) lines.push({ text: centre("~ " + m[1] + " ~"), para: -1, heading: true, faint: true, marks: [] });
  for (const t of wrapText(m ? m[2] : ch.title, W - 4)) lines.push({ text: centre(face(t)), para: -1, heading: true, marks: [] });
  lines.push({ text: "", para: -1, heading: true, marks: [] });
  if (!ch.paragraphs.length) {                          // a part's title page: the title in the middle
    const pad = Math.max(0, Math.floor((P - lines.length) / 2) - 1);
    for (let i = 0; i < pad; i++) lines.unshift({ text: "", para: -1, heading: true, marks: [] });
  }
  const find = app.names ? (t) => o.lex.find(t) : () => [];
  ch.paragraphs.forEach((para, i) => {
    const push = (l) => lines.push({ ...(RTL.test(para) && rightToLeft(para) ? turnLine(l, W) : l), para: i });
    if (/^[*\s]+$/.test(para)) push({ text: centre(para.trim()), end: para.length, marks: [] });       // a scene break
    // Verse stands in from the edge, every line of it, and the rest of a line too long for the page further in; a row of air between stanzas.
    else if (para.includes("\n")) {
      if (i > 0 && ch.paragraphs[i - 1].includes("\n")) push({ text: "", end: 0, marks: [] });
      let at = 2;
      for (const l of wrapMarked([para], W - 4, find, { indent: 0 })) {
        push({ ...l, text: " ".repeat(at) + l.text, marks: l.marks.map((m) => ({ ...m, x: m.x + at })) });
        at = para[l.end - 1] === "\n" ? 2 : 4;
      }
    }
    else for (const l of wrapMarked([para], W, find, { indent: 2 })) push(l);
  });
  const pages = [];
  for (let i = 0; i < lines.length; i += P) pages.push(lines.slice(i, i + P));
  if (!pages.length) pages.push([]);
  L = { lines, pages, W, P };
  o.layouts.set(key, L);
  return L;
}
// Where you are, said so that it holds when the screen turns and every line
// breaks somewhere else: the chapter, the paragraph, and how far into it
// (0..1) the top line of the page is.
function place() {
  const o = app.open;
  if (o.at) return o.at;
  const L = layout(o.chapter), top = o.page * L.P, i = L.lines.findIndex((l, k) => k >= top && l.para >= 0);
  if (i < 0 || o.page === 0) return { chapter: o.chapter, para: 0, part: 0 };
  const para = L.lines[i].para, mine = L.lines.filter((l) => l.para === para).length;
  return { chapter: o.chapter, para, part: (i - L.lines.findIndex((l) => l.para === para)) / mine };
}
function goToPlace(at) {
  const o = app.open, L = layout(at.chapter);
  o.chapter = at.chapter;
  o.page = 0;
  if (at.para > 0 || at.part > 0) {
    const from = L.lines.findIndex((l) => l.para === at.para), mine = L.lines.filter((l) => l.para === at.para).length;
    if (from >= 0) o.page = Math.min(L.pages.length - 1, Math.floor((from + Math.round(at.part * mine)) / L.P));
  }
  o.at = at;                                    // (kept until a page is turned, so turning the phone back comes back)
  remember();
}
function remember() {
  const o = app.open;
  if (!o) return;
  const at = place();
  places.put({ id: o.desc.id, chapter: at.chapter, para: at.para, part: at.part, of: o.book.chapters.length, at: Date.now() });
}
function turn(dir) {
  const o = app.open;
  if (!o) return;
  const L = layout(o.chapter);
  o.at = null;
  if (dir > 0) {
    if (o.page < L.pages.length - 1) o.page++;
    else if (o.chapter < o.book.chapters.length - 1) { o.chapter++; o.page = 0; }
  } else if (o.page > 0) o.page--;
  else if (o.chapter > 0) { o.chapter--; o.page = layout(o.chapter).pages.length - 1; }
  remember();
  draw();
}
// How far into the book (0..1), by paragraphs.
function progress(o) {
  let total = 0, before = 0;
  o.book.chapters.forEach((c, i) => { const n = Math.max(1, c.paragraphs.length); total += n; if (i < o.chapter) before += n; });
  const L = layout(o.chapter), n = Math.max(1, o.book.chapters[o.chapter].paragraphs.length);
  return Math.min(1, (before + n * (o.page + 1) / L.pages.length) / total);
}
// What has been read: up to the last letter of this page (the rest of a long paragraph is on the next).
function readTo() {
  const o = app.open, page = layout(o.chapter).pages[o.page] || [];
  for (let i = page.length - 1; i >= 0; i--) if (page[i].para >= 0) return [o.chapter, page[i].para, page[i].end];
  return [o.chapter, -1];
}

// ---- small pictures for the note cards, drawn as glyphs in the look ----
const ICON_ROWS = {
  person: [
    "......aaaa......",
    ".....aaaaaa.....",
    "....aaaaaaaa....",
    "....aaaaaaaa....",
    "....aaaaaaaa....",
    ".....aaaaaa.....",
    "......aaaa......",
    ".......aa.......",
    "....bbbbbbbb....",
    "..bbbbbbbbbbbb..",
    ".bbbbbbbbbbbbbb.",
    ".bbbbbbbbbbbbbb.",
    ".bbbbbbbbbbbbbb.",
    ".bbbbbbbbbbbbbb.",
    "................",
    "................"],
  place: [
    ".......aa.......",
    "......aaaa......",
    ".....aaaaaa.....",
    "....aaaaaaaa....",
    "...aaaaaaaaaa...",
    "..aaaaaaaaaaaa..",
    ".aaaaaaaaaaaaaa.",
    "...bbbbbbbbbb...",
    "...bbbbbbbbbb...",
    "...bbccbbbddb...",
    "...bbccbbbddb...",
    "...bbccbbbbbb...",
    "...bbccbbbbbb...",
    "...bbccbbbbbb...",
    "gggggggggggggggg",
    "................"],
  thing: [
    "................",
    "....aaaaaaaa....",
    "...abbbbbbbba...",
    "..abbbbbbbbbba..",
    ".aaaaaaaaaaaaaa.",
    "..abbbbbbbbbba..",
    "...abbbbbbbba...",
    "....abbbbbba....",
    ".....abbbba.....",
    "......abba......",
    ".......aa.......",
    "................",
    "................",
    "................",
    "................",
    "................"],
  unknown: [
    ".....aaaaaa.....",
    "....aa....aa....",
    "...aa......aa...",
    "...........aa...",
    "..........aa....",
    ".........aa.....",
    "........aa......",
    ".......aa.......",
    ".......aa.......",
    "................",
    ".......aa.......",
    ".......aa.......",
    "................",
    "................",
    "................",
    "................"],
};
const ICON_INK = { person: { a: 0xc08a5a, b: 0xc0392b }, place: { a: 0xb84a2e, b: 0xd2b27a, c: 0x5a3a20, d: 0x7fb3d5, g: 0x3c9a52 }, thing: { a: 0x2a5aa8, b: 0x8fc3ff }, unknown: { a: 0x8a6fb8 } };
// (fine: each cell reads 2 x 4 pixels and takes the glyph its shape makes, so a 16 x 16 picture is 8 x 4 cells)
const ICON_CELLS = Object.fromEntries(Object.entries(ICON_ROWS).map(([k, r]) => [k, pixelsToCells(paletteRows(r, ICON_INK[k]), { look, fine: true })]));
function drawIcon(kind, x, y) {
  const c = ICON_CELLS[kind] || ICON_CELLS.thing;
  for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) { const k = j * c.cols + i; if (c.filled[k]) grid.set(x + i, y + j, c.ch[k], c.fg[k]); }
  return c;
}

// ---- the shelf ----
function spine(b, x, yBottom, w, lifted, hot) {
  const h = b.height, y0 = yBottom - h + 1 - (lifted ? 1 : 0), edge = inkOf(scaleColor(b.colour, 0.7), 0.3);
  const label = [...(b.spine || "?")].slice(0, Math.max(1, h - 5));
  const mid = Math.floor(w / 2);
  for (let j = 0; j < h; j++) {
    const y = y0 + j;
    for (let i = 0; i < w; i++) {
      const xx = x + i, left = i === 0, right = i === w - 1;
      if (j === 0) { grid.set(xx, y, left ? "." : right ? "." : "-", edge); continue; }
      if (j === h - 1) { grid.set(xx, y, left ? "'" : right ? "'" : "-", edge); continue; }
      if (left || right) { grid.set(xx, y, "|", edge); continue; }
      if (j === 1 || j === h - 2) { grid.set(xx, y, "=", inkOf(GOLD, 0.6)); continue; }
      const li = j - 2;
      if (li < label.length && i === mid) { grid.set(xx, y, label[li], inkOf(scaleColor(b.colour, 0.45), 0.15)); continue; }
      if (li < label.length && Math.abs(i - mid) === 1) continue;   // a clear gutter either side of each letter
      if (j === h - 4 && i === mid) { grid.set(xx, y, "✦", inkOf(GOLD, 0.6)); continue; }
      // the cloth below the title, lit from the left
      const t = 0.85 - 0.5 * (i / (w - 1)) - (hot ? 0 : 0.05), grain = (((xx * 73856093) ^ (y * 19349663)) & 255) / 255 - 0.5;
      const c = look.bare(RAMPS.cloth, b.colour, t, grain * 0.6);
      grid.set(xx, y, c.ch, c.fg);
    }
  }
  return { x, y: y0, w, h: h + (lifted ? 1 : 0) };
}
function addSlot(x, yBottom, w, h, hot) {
  const y0 = yBottom - h + 1, c = inkOf(hot ? T.accent : 0x9a8a6a, 0.5);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const edge = i === 0 || i === w - 1, cap = j === 0 || j === h - 1;
    if (cap) grid.set(x + i, y0 + j, i === 0 || i === w - 1 ? "+" : "-", c);
    else if (edge) grid.set(x + i, y0 + j, "┆", c);
  }
  const m = Math.floor(w / 2);
  grid.set(x + m, y0 + 2, "+", inkOf(T.accent, 0.5));
  [..."ADD"].forEach((ch, k) => grid.set(x + m, y0 + 4 + k, ch, c));
}
function plant(x, yBottom) {
  const leaf = inkOf(0x3c9a52, 0.5), pot = inkOf(0xb5653a, 0.5);
  grid.put(x, yBottom - 3, "\\ | /", leaf); grid.put(x, yBottom - 2, " \\|/ ", leaf);
  grid.put(x, yBottom - 1, " [_] ", pot); grid.put(x, yBottom, " '-' ", pot);
}
const CARD_H = 8;           // the most rows the chosen book's card takes
function drawShelf() {
  const m = cols < 48 ? 1 : 3;
  // On a screen too short for the case with the card under it (a phone on its side), the card goes beside the case.
  const side = rows < 22 && cols >= 56, cardW = side ? Math.min(34, Math.floor(cols * 0.42)) : Math.min(cols - 2 * m, 56);
  const caseW = side ? cols - 2 * m - cardW - 2 : Math.min(cols - 2 * m, 72), cx = side ? m : Math.floor((cols - caseW) / 2), inner = caseW - 2;
  const list = shelf(), slots = [...list, { add: true }];
  const spineW = (b) => (b.add ? 5 : cols < 48 ? 6 : 7);
  // books per shelf: as many as fit
  const shelves = [];
  let cur = [], used = 0;
  for (const b of slots) { const w = spineW(b) + 1; if (used + w > inner - 2 && cur.length) { shelves.push(cur); cur = []; used = 0; } cur.push(b); used += w; }
  if (cur.length) shelves.push(cur);
  // Books grow to fill the room there is: the case and the card below it take the screen.
  const room = rows - 3 - (side ? 2 : 10), rowsOfShelves = Math.max(1, shelves.length);
  const k = Math.max(0.7, Math.min(1.7, (room / rowsOfShelves - 3) / 13));
  const hOf = (b) => (b.add ? Math.max(8, Math.min(9, Math.round(9 * k))) : Math.max([...(b.spine || "")].length + 6, Math.round(b.height * k)));
  const inView = (id, x, y, w, h, label) => {                   // (what is scrolled out of sight feels no taps)
    const y0 = Math.max(y, viewTop), y1 = Math.min(y + h, viewTop + viewH);
    return y1 > y0 ? gui.region(id, x, y0, w, y1 - y0, { label }) : { hot: false, clicked: false };
  };
  // More shelves than fit: they scroll, between the title and the chosen book's card.
  const chosen = list.find((x) => x.id === app.selected), viewTop = 2, viewH = rows - viewTop - (side ? 0 : chosen ? CARD_H : 4);
  const need = shelves.reduce((n, row) => n + Math.max(...row.map(hOf)) + 2, 0) + 3;
  const off = gui.scroll("shelf-scroll", 0, viewTop, cols, viewH, need, { drag: true, label: "Scroll the shelves" });
  const top = 3 - off, wood = inkOf(WOOD, 0.45), woodDark = inkOf(WOOD, 0.25);
  const heightOf = (row) => Math.max(...row.map(hOf)) + 2;   // the tallest, lifted, and a row of air
  let acc = top;
  const bases = shelves.map((row) => { acc += heightOf(row); return acc; });  // the row each shelf's books stand on
  const caseBottom = bases[bases.length - 1] + 1;
  // the case
  for (let yy = top; yy <= caseBottom; yy++) { grid.set(cx, yy, "║", wood); grid.set(cx + caseW - 1, yy, "║", wood); }
  for (let i = 0; i < caseW; i++) grid.set(cx + i, top, i === 0 ? "╔" : i === caseW - 1 ? "╗" : "═", wood);
  shelves.forEach((row, s) => {
    const base = bases[s], last = s === shelves.length - 1;
    for (let i = 0; i < caseW; i++) grid.set(cx + i, base + 1, i === 0 ? (last ? "╚" : "╠") : i === caseW - 1 ? (last ? "╝" : "╣") : "═", wood);
    if (!last) for (let i = 1; i < caseW - 1; i++) grid.set(cx + i, base + 2, "▔", woodDark);   // the shelf's shadow on the wall below
    let x = cx + 2;
    for (const b of row) {
      const w = spineW(b);
      if (b.add) {
        const h = hOf(b), r = inView("add", x, base - h + 1, w, h, "Add a book, an EPUB file");
        addSlot(x, base, w, h, r.hot);
        if (r.clicked) fileEl && fileEl.click();
      } else {
        const sel = app.selected === b.id, bh = hOf(b), r = inView("book:" + b.id, x, base - bh, w, bh + 1, (sel ? "Read " : "Choose ") + b.title);
        spine({ ...b, height: bh }, x, base, w, sel, r.hot || sel);
        if (r.clicked) { app.removing = null; if (sel) openBook(b); else app.selected = b.id; }
      }
      x += w + 1;
    }
    if (last && cx + caseW - 1 - x >= 6) plant(cx + caseW - 7, base);
  });

  // the title, over whatever has scrolled under it
  gui.fill(0, 0, cols, 2, look.ground);
  gui.text(m, 0, "fried reader", T.accent);
  if (gui.button("about", cols - m - 7, 0, "? about", { fg: T.dim })) app.modal = { kind: "about" };
  gui.text(m, 1, cols < 48 ? "Tap a book to choose it." : "Tap a book to choose it, and again (or Read) to open it.", T.dim);

  // the chosen book, below the case (or beside it), always in view
  const by = side ? 3 : Math.min(caseBottom + 2, viewTop + viewH), b = chosen;
  const w = cardW, x = side ? cols - m - w : Math.floor((cols - w) / 2);
  if (!side && need > viewH) gui.fill(0, by, cols, rows - by, look.ground);
  if (!b) { gui.wrap(side ? x : m + 1, by, side ? w : cols - 2 * m - 2, "Three public-domain books to try, and ADD for an EPUB of your own (it stays in this browser).", { fg: T.dim }); return; }
  const title = wrapText(b.title || b.spine, w - 4).slice(0, 2);
  const place = places.value.find((p) => p.id === b.id);
  const lines = [...title.map((t) => ({ t: face(t), fg: inkOf(b.colour, 0.35) })), { t: face(b.author || ""), fg: T.dim }, { t: place ? "You left off here before." : "Not started.", fg: T.dim }];
  const y = by, h = Math.min(rows - y, lines.length + 3);
  if (h < 4) return;
  gui.box(x, y, w, h, { title: b.sample ? "sample" : "yours" });
  lines.slice(0, h - 3).forEach((l, k) => gui.text(x + 2, y + 1 + k, l.t, l.fg));
  if (gui.button("read", x + 2, y + h - 2, "[ Read ▸ ]", { fg: T.accent })) openBook(b);
  if (!b.sample) {
    const sure = app.removing === b.id;
    if (gui.button("remove", x + w - 12, y + h - 2, sure ? "[ sure?  ]" : "[ remove ]", { fg: sure ? T.accent : T.dim })) {
      if (sure) { forget(b.id); app.selected = null; app.removing = null; } else app.removing = b.id;
    }
  }
}

// A book taken off the shelf takes its place and the notes written for it along.
function forget(id) {
  myBooks.remove(id);
  places.remove(id);
  for (const r of [...aiNotes.value]) if (r.id.startsWith(id + "|")) aiNotes.remove(r.id);
  if (app.open && app.open.desc.id === id) app.open = null;
}

// ---- the reading view ----
function drawRead() {
  const o = app.open, W = textWidth(), x0 = Math.floor((cols - W) / 2), P = textRows();
  const L = layout(o.chapter), page = L.pages[o.page] || [];
  if (gui.button("back", x0, 0, "‹ shelf", { fg: T.dim })) { app.view = "shelf"; app.selected = o.desc.id; return; }
  const nm = app.names ? "✦ names" : "· names";
  if (gui.button("names", x0 + W - nm.length, 0, nm, { fg: app.names ? T.accent : T.dim })) { app.names = !app.names; const at = place(); saveSetting("names", app.names); goToPlace(at); return; }
  const title = o.book.chapters[o.chapter].title;
  const tt = [...title].length > W - 4 ? [...title].slice(0, W - 5).join("") + "…" : title;
  if (gui.button("contents", x0 + Math.floor((W - [...tt].length - 2) / 2), 1 + airRow(), face(tt) + " ▾", { fg: T.dim })) app.modal = { kind: "contents" };
  for (let i = 0; i < W; i++) grid.set(x0 + i, 2 + airRow(), "─", T.faint);

  pageMarks = [];
  page.forEach((line, k) => {
    const y = 3 + airRow() + k;
    if (line.heading) { gui.text(x0, y, line.text, line.faint ? T.dim : T.accent); return; }
    const pic = o.book.chapters[o.chapter].paragraphs[line.para]?.startsWith("[picture");
    if (!line.marks.length) { grid.put(x0, y, line.text, pic ? T.dim : T.ink); return; }
    if (!app.modal) for (const mk of line.marks) pageMarks.push({ x: x0 + mk.x, y, len: mk.len, id: mk.id });
    const kindOf = (mk) => (o.lex.get(mk.id) || {}).kind;
    const hit = gui.marks("line:" + k, x0, y, line.text, line.marks, { fg: pic ? T.dim : T.ink, markFg: (mk) => inkOf(KIND[kindOf(mk)] || KIND.thing, kindOf(mk) === "unknown" ? 0.55 : 0.42) });
    if (hit) { app.modal = { kind: "entry", id: hit.id }; if (!app.hinted) { app.hinted = true; saveSetting("hinted", true); } }
  });

  // the foot: a hint the first time, how far in, and the page turns
  if (!app.hinted && app.names && pageMarks.length) gui.text(x0, rows - 3, W < 33 ? "Tap a coloured name." : "Tap a coloured name for its note.", T.dim);
  const p = progress(o), filled = Math.round(p * W);
  for (let i = 0; i < W; i++) grid.set(x0 + i, rows - 2, i < filled ? "━" : "─", i < filled ? T.accent : T.faint);
  if (gui.button("prev", x0, rows - 1, "◂ back", { fg: T.accent })) turn(-1);
  if (gui.button("next", x0 + W - 6, rows - 1, "next ▸", { fg: T.accent })) turn(1);
  const label = W < 44 ? `${o.page + 1}/${L.pages.length} · ${Math.round(p * 100)}%` : `page ${o.page + 1} of ${L.pages.length} · ${Math.round(p * 100)}%`;
  gui.text(x0 + Math.floor((W - label.length) / 2), rows - 1, label, T.dim);
}

// ---- the modals ----
function modalBox(id, w, h, title) {
  w = Math.min(w, cols - 2); h = Math.min(h, rows - 2);
  const x = Math.floor((cols - w) / 2), y = Math.max(1, Math.floor((rows - h) / 2));
  if (gui.modal(id, x, y, w, h).outside) app.modal = null;
  gui.box(x, y, w, h, { title, bg: T.ground });
  if (app.modal) app.modal.at = { x, y, w, h };
  return { x, y, w, h };
}
// ---- notes written by the AI ----
// The sentences that name an entry, from where the story starts up to `upTo` (and after `after`, if given):
// what a note may be written from, so it cannot give away what comes later.
function excerptsFor(id, upTo, after = null) {
  const o = app.open, out = [], seen = new Set();
  const to = (p) => [p[0], p[1], p[2] === undefined ? Infinity : p[2]], lim = to(upTo), from = after ? to(after) : null;
  for (const [c, p, at] of o.seen.places(id)) {
    if (comparePos([c, p, at], lim) > 0) break;
    if (from && comparePos([c, p, at], from) <= 0) continue;
    const para = o.book.chapters[c].paragraphs[p], text = sentenceAt(c === lim[0] && p === lim[1] ? para.slice(0, lim[2]) : para, at);
    const key = c + ":" + p + ":" + text;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ where: o.book.chapters[c].title, text });
  }
  return out.length > 54 ? [...out.slice(0, 4), ...out.slice(-50)] : out;     // the first meetings and the latest
}
// The sentence `at` is in. It ends at . ! or ? (and a closing quote) before a capital or an opening quote: "“Serpent!” screamed the Pigeon." stays whole.
function sentenceAt(text, at) {
  const re = /(?<=[.!?][”’]?)\s+(?=[“‘"\p{Lu}])/gu;
  let start = 0, m;
  while ((m = re.exec(text))) { if (m.index >= at) return text.slice(start, m.index); start = m.index + m[0].length; }
  return text.slice(start);
}
const lastNoteAt = (e) => { let a = e.checkedAt || null; for (const n of e.notes || []) if (n.source === "ai" && n.at && (!a || comparePos(n.at, a) > 0)) a = n.at; return a; };
async function writeNote(e, more) {
  const o = app.open, upTo = readTo(), after = more ? lastNoteAt(e) : null;
  const known = more ? o.lex.notesUpTo(e.id, upTo).map((n) => n.text) : [];
  const excerpts = excerptsFor(e.id, upTo, after);
  if (!excerpts.length) return;
  o.writing.set(e.id, true);
  draw();
  try {
    const res = await fetch("/api/note", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book: { title: o.book.title, author: o.book.author }, name: e.name, aliases: e.aliases || [], known, excerpts, upTo }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.message || (out.error === "no-key" ? "No AI key is set on the server." : "The note could not be written (" + res.status + ")."));
    if (out.kind && e.kind === "unknown") e.kind = out.kind;
    if (out.note) e.notes = [...(e.notes || []), { at: upTo, text: out.note, source: "ai" }];
    e.checkedAt = upTo;
    aiNotes.put({ id: o.desc.id + "|" + e.id, kind: e.kind === "unknown" ? null : e.kind, notes: e.notes.filter((n) => n.source === "ai"), checkedAt: upTo, split: true });
    o.layouts = new Map();
    o.writing.delete(e.id);
  } catch (err) {
    o.writing.set(e.id, err && err.message ? err.message : "The note could not be written.");
  }
  draw();
}

function drawEntry() {
  const o = app.open, e = o.lex.get(app.modal.id);
  if (!e) { app.modal = null; return; }
  const at = readTo(), kind = e.kind in KIND ? e.kind : "thing";
  const notes = o.lex.notesUpTo(e.id, at), hidden = (e.notes || []).length - notes.length;
  // (Tapped on a page before the story begins: it has not been met, and what is known of it is not said.)
  const met = o.seen.places(e.id)[0], first = met && comparePos(met, at) <= 0 ? met : null, count = o.seen.count(e.id, at);
  const w = Math.min(cols - 2, 48), inner = w - 5;
  const body = [];
  const push = (text, fg = T.ink) => { for (const l of wrapText(text, inner)) body.push({ text: l, fg }); };
  const writing = o.writing.get(e.id), busy = writing === true, failed = typeof writing === "string" ? writing : null;
  // With the AI on: a name with nothing to show yet gets its note written now, once, from what has been read.
  if (app.ai && !notes.length && writing === undefined && !(e.checkedAt && comparePos(e.checkedAt, at) >= 0) && excerptsFor(e.id, at).length) writeNote(e, false);
  if (notes.length) for (const n of notes) { push(n.text); body.push({ text: "" }); }
  if (busy) { push("Writing a note from what you have read so far…", T.dim); body.push({ text: "" }); }
  if (failed) { push(failed, T.accent); body.push({ text: "" }); }
  if (!notes.length && !busy && !failed && !first) { push("The story hasn't come to this one yet. Its note will be here when it has."); body.push({ text: "" }); }
  else if (!notes.length && !busy && !failed) {
    push(app.ai ? "Nothing to say about this one yet: the pages so far tell too little." : "No note yet. This name keeps coming up in the book, so it is one an AI would write a note for, from what you have read so far.", T.ink);
    body.push({ text: "" });
  }
  if (!notes.length && first) { push("First met:", T.dim); const said = [...sentenceAt(o.book.chapters[first[0]].paragraphs[first[1]], first[2])]; push("“" + (said.length > 160 ? said.slice(0, 157).join("") + "…" : said.join("")) + "”", T.dim); body.push({ text: "" }); }
  if (hidden > 0 && first) { push("More is written as you read on.", T.dim); body.push({ text: "" }); }
  if ((e.aliases || []).length) push("Also called: " + e.aliases.join(", "), T.dim);
  if (notes.some((n) => n.source === "ai")) push("Written by Claude Haiku 5.5 from the pages you have read.", T.faint);
  if (e.source === "sample" && notes.some((n) => n.source !== "ai")) push("A sample note, written ahead of time.", T.faint);
  while (body.length && !body[body.length - 1].text) body.pop();
  // The book has said more about it since the last note: offer to add that (not for the sample notes, written ahead).
  const since = lastNoteAt(e), fresh = app.ai && e.source !== "sample" && notes.length && !busy && since ? o.seen.count(e.id, at) - o.seen.count(e.id, since) : 0;

  const head = 5, h = Math.min(rows - 2, head + body.length + 3);
  const b = modalBox("entry", w, h, e.name);
  drawIcon(kind, b.x + 2, b.y + 1);
  gui.text(b.x + 12, b.y + 1, KIND_WORD[e.kind] || e.kind, inkOf(KIND[kind], 0.4));
  // (Beside the picture there are 14 letters on the narrowest phone, so each line has a short way to say it.)
  const beside = b.w - 13, say = (y, long, short) => gui.text(b.x + 12, b.y + y, [...([...long].length <= beside ? long : short)].slice(0, beside).join(""), T.dim);
  if (first) { const t = o.book.chapters[first[0]].title.split(":")[0], ch = /^[IVXLC]+$/.test(t) ? "chapter " + t : t; say(2, "first met: " + ch, ch); }
  if (!first) say(2, "not met yet", "not met yet");
  else say(3, count === 1 ? "named once so far" : `named ${count} times so far`, count === 1 ? "named once" : `named ${count} times`);
  const viewH = h - head - 3, top = gui.scroll("entry-scroll", b.x + 2, b.y + head, w - 3, viewH, body.length, { drag: true, label: "Scroll the note" });
  for (let i = 0; i < viewH && top + i < body.length; i++) { const l = body[top + i]; if (l.text) gui.text(b.x + 2, b.y + head + i, l.text, l.fg); }
  if (fresh >= 4 && gui.button("more", b.x + 2, b.y + h - 2, "[ ✦ what's new ]", { fg: T.accent })) writeNote(e, true);
  if (failed && gui.button("retry", b.x + 2, b.y + h - 2, "[ try again ]", { fg: T.accent })) { o.writing.delete(e.id); writeNote(e, !!notes.length); }
  if (gui.button("close", b.x + w - 11, b.y + h - 2, "[ close ]", { fg: T.accent })) app.modal = null;
}
// (For a finger each chapter takes two rows, and a long title both of them.)
const finger = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
function drawContents() {
  const o = app.open, list = o.book.chapters, each = finger() ? 2 : 1, total = list.length * each;
  const w = Math.min(cols - 2, 52), h = Math.min(rows - 2, total + 4), b = modalBox("contents", w, h, "Contents"), viewH = h - 4, inner = w - 7;
  if (!app.modal.scrolled) { gui.scrollTo("contents-scroll", Math.max(0, o.chapter * each - Math.floor(viewH / 2))); app.modal.scrolled = true; }
  const top = gui.scroll("contents-scroll", b.x + 1, b.y + 1, w - 2, viewH, total, { drag: true, label: "Scroll the contents" });
  for (let i = Math.floor(top / each); i < list.length && i * each < top + viewH; i++) {
    const y0 = Math.max(0, i * each - top), y1 = Math.min(viewH, (i + 1) * each - top), here = i === o.chapter;
    const r = gui.region("ch:" + i, b.x + 1, b.y + 1 + y0, w - 3, y1 - y0, { label: list[i].title }), on = here || r.hot, bg = on ? T.select : T.ground;
    const words = wrapText(list[i].title, inner), lines = words.slice(0, each);
    if (words.length > each) { const l = [...lines[each - 1]]; lines[each - 1] = l.slice(0, inner - 1).join("") + "…"; }
    gui.fill(b.x + 1, b.y + 1 + y0, w - 3, y1 - y0, bg);
    for (let y = y0; y < y1; y++) {
      const k = y + top - i * each;
      if (k === 0 && on) gui.text(b.x + 2, b.y + 1 + y, "▸", T.accent, bg);
      if (lines[k]) gui.text(b.x + 4, b.y + 1 + y, face(lines[k]), on ? T.accent : T.ink, bg);
    }
    if (r.clicked) { app.modal = null; goToPlace({ chapter: i, para: 0, part: 0 }); return; }
  }
  if (gui.button("close", b.x + w - 11, b.y + h - 2, "[ close ]", { fg: T.accent })) app.modal = null;
}
const ABOUT = [
  "Names in colour are the people, places and things in the book. Tap one for its note.",
  "One note serves every place the same thing is named, under any of its names.",
  "A note shows only what is known by the page you are on, so nothing is spoiled. It grows as you read.",
  "Quieter, purple names have no note yet: the book keeps using them, so they are the ones an AI would write next.",
  "The notes in the three sample books are written ahead of time. Run the reader from its own server with an API key (see server.mjs) and Claude Haiku 5.5 writes notes for every other name, from the pages you have read, and adds to them as you read on.",
  "Turn the highlights off with “names” at the top of a page. Swipe, tap the left or right edge, or use ◂ ▸, to turn pages.",
];
function drawText(id, title, paras) {
  const w = Math.min(cols - 2, 52), inner = w - 5, lines = [];
  paras.forEach((p, i) => { if (i) lines.push(""); lines.push(...wrapText(p, inner)); });
  const h = Math.min(rows - 2, lines.length + 4), b = modalBox(id, w, h, title), viewH = h - 4;
  const top = gui.scroll(id + "-scroll", b.x + 2, b.y + 1, w - 3, viewH, lines.length, { drag: true, label: "Scroll" });
  for (let i = 0; i < viewH && top + i < lines.length; i++) gui.text(b.x + 2, b.y + 1 + i, lines[top + i], T.ink);
  if (gui.button("close", b.x + w - 11, b.y + h - 2, "[ close ]", { fg: T.accent })) app.modal = null;
}

// ---- one frame ----
// The words drawn in a box, without its lines and blocks.
function drawnIn({ x, y, w, h }) {
  let out = "";
  for (let r = y; r < y + h; r++) { for (let c = x; c < x + w; c++) out += String.fromCodePoint(grid.ch[r * cols + c] || 32); out += " "; }
  return out.replace(/[\u2500-\u259f\s]+/g, " ").trim();
}
function drawModal(modal) {
  if (modal.kind === "entry" && app.open && app.view === "read") drawEntry();
  else if (modal.kind === "contents" && app.open && app.view === "read") drawContents();
  else if (modal.kind === "about") drawText("about", "About", ABOUT);
  else if (modal.kind === "message") drawText("message", "Sorry", [modal.text]);
  else app.modal = null;
}
function frame() {
  if (!renderer) return;
  grid.clear(" ", T.ink, look.ground);
  gui.begin(grid, ptr);
  // A modal is drawn twice: first, so it takes the taps meant for it and
  // says where it is (what is under it then feels nothing), and again last,
  // so it is on top.
  let modal = app.modal;
  if (modal) drawModal(modal);
  modal = app.modal;
  gui.mute(!!modal);
  if (app.loading) gui.text(Math.max(0, Math.floor((cols - app.loading.length) / 2)), Math.floor(rows / 2), app.loading, T.dim);
  else if (app.view === "read" && app.open) drawRead();
  else drawShelf();
  gui.mute(false);
  if (modal && modal === app.modal) drawModal(modal);
  gui.end();
  renderer.draw(grid);
  // The page itself, for a screen reader: what is drawn on a canvas can't be read out.
  const o = app.view === "read" && !app.modal && app.open, words = o ? o.book.chapters[o.chapter].title + ". " + layout(o.chapter).pages[o.page].map((l) => l.text).join(" ") : app.modal && app.modal.at ? drawnIn(app.modal.at) : "Bookshelf and reader, drawn in characters";
  if (canvasEl && canvasEl.getAttribute("aria-label") !== words) canvasEl.setAttribute("aria-label", words);
  if (tapped) { tapped = false; draw(); }
}

// ---- input ----
function nearestMark(cx, cy) {
  let best = null, bd = 9;
  for (const m of pageMarks) {
    const dx = cx < m.x ? m.x - cx : cx >= m.x + m.len ? cx - (m.x + m.len - 1) : 0, dy = Math.abs(cy - m.y);
    if (dy > 1 || dx > 1) continue;
    const d = dx + dy * 1.5;
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
const wheel = { sum: 0, at: 0, quiet: 0, turned: false };
const pointer = createPointer({
  toLocal: (x, y) => (renderer ? renderer.cellAt(x, y) : { x: -1, y: -1 }),
  dragPx: 14,
  // (down: a finger that begins on a list pulls it: see gui.scroll.)
  onDown(p) { ptr = { x: Math.floor(p.x), y: Math.floor(p.y), down: true }; draw(); },
  onMove(p) { ptr = { x: Math.floor(p.x), y: Math.floor(p.y), down: ptr.down }; draw(); },
  onUp(p, press) { ptr = press && press.pointerType === "touch" ? { x: -1, y: -1, down: false } : { ...ptr, down: false }; draw(); },
  onLeave() { ptr = { x: -1, y: -1, down: false }; draw(); },
  onTap(p, press) {
    let x = Math.floor(p.x), y = Math.floor(p.y);
    const on = (q) => pageMarks.some((m) => m.y === q.y && q.x >= m.x && q.x < m.x + m.len);
    // a finger is wider than a letter: a tap just beside a name opens it
    if (app.view === "read" && !app.modal && !on({ x, y })) {
      const m = nearestMark(x, y);
      if (m) { x = m.x; y = m.y; }
    }
    const near = gui.nearest(x, y);      // and a tap just beside a button presses it
    // A finger at the left or right edge of the page turns it, unless it is on a name or a button (or as good as).
    if (app.view === "read" && !app.modal && !app.loading && press.pointerType === "touch" && (x < cols / 4 || x >= cols * 3 / 4) && !gui.over(x, y) && (on(near) || !gui.over(near.x, near.y))) {
      ptr = { x: -1, y: -1, down: false };
      return turn(x < cols / 4 ? -1 : 1);
    }
    ({ x, y } = near);
    ptr = { x, y, down: false };
    gui.tap(x, y);
    tapped = true;
    draw();
  },
  onHold(p) { const { x, y } = gui.nearest(Math.floor(p.x), Math.floor(p.y)); ptr = { x, y, down: false }; gui.tap(x, y); tapped = true; draw(); },
  onDragEnd(p, press) {
    if (app.view !== "read" || app.modal) return;
    const dx = p.x - press.start.x, dy = p.y - press.start.y;
    if (Math.abs(dx) > 3 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  },
  // A mouse wheel turns in clicks of 100 or so; a trackpad sends dozens of
  // small moves for one swipe, and goes on sending them after the fingers
  // lift. So the moves add up to a step, and after a page is turned the rest
  // of that swipe turns no more.
  onWheel(p, dy, e) {
    const now = performance.now(), px = dy * (e && e.deltaMode === 1 ? 33 : e && e.deltaMode === 2 ? 400 : 1);
    const page = app.view === "read" && !app.modal;
    const swiping = now - wheel.at < 120 && Math.abs(px) < 50;     // still the same swipe on a trackpad
    if (now - wheel.at > 200 || Math.sign(px) !== Math.sign(wheel.sum)) wheel.sum = 0;
    wheel.at = now;
    if (page && (now < wheel.quiet || (wheel.turned && swiping))) return;
    wheel.turned = false;
    wheel.sum += px;
    if (Math.abs(wheel.sum) < (page ? 80 : 30)) return;
    const dir = Math.sign(wheel.sum);
    wheel.sum = 0;
    if (page) { wheel.quiet = now + 250; wheel.turned = true; turn(dir); } else { gui.wheel(Math.floor(p.x), Math.floor(p.y), dir); draw(); }
  },
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if (app.modal) app.modal = null; else if (app.view === "read") { app.view = "shelf"; } draw(); return; }
  if (app.modal || app.loading || e.ctrlKey || e.metaKey || e.altKey) return;
  if (app.view !== "read") {                          // on the shelf: ← → choose a book, Enter opens it
    const list = shelf(), i = list.findIndex((b) => b.id === app.selected), to = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(list.length - 1, i + 1) }[e.key];
    if (to !== undefined) { app.selected = list[to].id; app.removing = null; draw(); } else if (e.key === "Enter" && i >= 0) openBook(list[i]);
    return;
  }
  if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); turn(1); }
  if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); turn(-1); }
});
window.addEventListener("resize", () => fit());
// The font comes after the first drawing: draw again in it (a moment later, when the renderer has heard of it too).
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", () => setTimeout(draw));

// ---- start ----
const root = document.getElementById("app");
mount(() => ui("main", { key: "reader", class: "reader" }, [
  ui("canvas", { key: "view", ref: (el) => { if (el && el !== canvasEl) { canvasEl = el; renderer = createGridRenderer({ canvas: el }); gui.attach(el, () => { tapped = true; draw(); }); fit(); } }, role: "img", ...pointer.props }, []),
  ui("input", { key: "file", type: "file", accept: ".epub,application/epub+zip", class: "file", ref: (el) => { fileEl = el; }, onchange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; addBookFromFile(f); } }, []),
]), root);

// Is there a server that can write notes? (Not on a page served on its own: then the sample notes only.)
(async () => {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000);
    const res = await fetch("/api/status", { signal: ctl.signal });
    clearTimeout(t);
    if (res.ok) app.ai = !!(await res.json()).ai;
  } catch { app.ai = false; }
  draw();
})();
ready.then(() => {
  app.names = setting("names", true);
  app.hinted = setting("hinted", false);
  const hot = window.claude?.hot;
  if (hot) hot.snapshot(() => ({ view: app.view, book: app.open ? app.open.desc.id : app.selected, selected: app.selected }));
  const was = hot?.data;
  if (was && was.selected) app.selected = was.selected;
  // The book you read last is the one chosen, ready to go on with.
  if (!app.selected) { const last = [...places.value].sort((a, b) => b.at - a.at).find((p) => shelf().some((b) => b.id === p.id)); app.selected = last ? last.id : SAMPLE_BOOKS[0].id; }
  if (was && was.view === "read" && was.book) { const b = shelf().find((x) => x.id === was.book); if (b) openBook(b); }
  draw();
});

// For tests and the browser's console: the grid as it is now (read only).
window.friedReader = { get grid() { return grid; }, get app() { return app; } };
