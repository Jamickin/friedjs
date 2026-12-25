// fried-forge: sections with settings, pages as lists of sections, the
// rendered site, and publishing through a commit function.
import test from "node:test";
import assert from "node:assert/strict";
import {
  html, raw, esc, safeUrl, safeImage, safeColour, slugify, cleanSetting, cleanSettings,
  defineSection, createForge, memoryCommit, gitHubCommit, publishedMark, SETTING_TYPES, THEME_SETTINGS,
} from "../addons/fried-forge.js";

const hero = defineSection({
  type: "hero", name: "Hero",
  settings: [
    { id: "heading", type: "text", label: "Heading", default: "Hello" },
    { id: "body", type: "textarea", label: "Text", default: "" },
    { id: "image", type: "image", label: "Picture" },
    { id: "link", type: "url", label: "Button link", default: "/shop" },
    { id: "bg", type: "colour", label: "Background", default: "#112233" },
    { id: "big", type: "checkbox", label: "Big", default: true },
    { id: "align", type: "select", label: "Align", default: "left", options: [{ value: "left", label: "Left" }, { value: "centre", label: "Centre" }] },
    { id: "pad", type: "range", label: "Padding", min: 0, max: 80, step: 8, default: 24 },
  ],
  css: ".forge-hero h1{font-size:2rem}",
  render: (s, ctx) => html`<div style="background:${s.bg}" class="${s.align}">${s.image ? html`<img src="${s.image}" alt="">` : ""}<h1>${s.heading}</h1><p>${s.body}</p>${ctx.snippet("button", { label: "Shop", href: s.link })}</div>`,
});
const cards = defineSection({
  type: "cards", name: "Cards",
  settings: [{ id: "title", type: "text", label: "Title", default: "Our range" }],
  blocks: { max: 3, types: { card: { name: "Card", settings: [{ id: "name", type: "text", label: "Name", default: "A thing" }, { id: "price", type: "number", label: "Price", min: 0, default: 10 }] } } },
  preset: { blocks: [{ type: "card", settings: { name: "Rook" } }, { type: "card", settings: { name: "Knight", price: 35 } }] },
  render: (s, ctx) => html`<h2>${s.title}</h2><ul>${ctx.blocks.map((b) => html`<li${b.attrs}>${b.settings.name} R${b.settings.price}</li>`)}</ul>`,
});
const snippets = { button: ({ label, href }) => html`<a class="btn" href="${href}">${label}</a>` };
const make = () => createForge({ sections: [hero, cards], snippets });

test("forge: html escapes every value, lets html and raw through, joins arrays", () => {
  const evil = `<script>alert("x")</script>`;
  const out = html`<p title="${`a" onmouseover="x`}">${evil}${["<b>", html`<i>ok</i>`]}${null}${false}${raw("<hr>")}</p>`.text;
  assert.equal(out, `<p title="a&quot; onmouseover=&quot;x">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;<i>ok</i><hr></p>`);
  assert.equal(esc("'`&"), "&#39;&#96;&amp;");
});

test("forge: links, pictures and colours that aren't safe fall back", () => {
  assert.equal(safeUrl("javascript:alert(1)", "#"), "#");
  assert.equal(safeUrl(" JaVa\tScRiPt:alert(1)", "#"), "#");
  assert.equal(safeUrl("data:text/html,x", "#"), "#");
  assert.equal(safeUrl("//evil.example", "#"), "#");
  for (const ok of ["https://x.example/a?b=1", "/about", "about/", "#top", "mailto:a@b.c", "tel:+27123"]) assert.equal(safeUrl(ok), ok);
  assert.equal(safeImage("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(safeImage("data:image/svg+xml;utf8,<svg/>"), "data:image/svg+xml;utf8,<svg/>");
  assert.equal(safeImage("data:text/html;base64,AAAA", ""), "");
  assert.equal(safeImage("mailto:a@b.c", ""), "");
  assert.equal(safeColour("#ABC"), "#aabbcc");
  assert.equal(safeColour("red", "#010203"), "#010203");
  assert.equal(safeColour("#12345g", "#010203"), "#010203");
  assert.equal(slugify("  Our Story / Ünïque Ones! "), "our-story/unique-ones");
});

test("forge: settings are cleaned to their type, bad values take the default", () => {
  const [heading, , image, link, bg, big, align, pad] = hero.settings;
  assert.equal(cleanSetting(heading, "two\nlines"), "two lines");
  assert.equal(cleanSetting(heading, undefined), "Hello");
  assert.equal(cleanSetting(link, "javascript:x"), "/shop");
  assert.equal(cleanSetting(link, ""), "");
  assert.equal(cleanSetting(image, "data:text/html,x"), "");
  assert.equal(cleanSetting(bg, "not a colour"), "#112233");
  assert.equal(cleanSetting(big, "on"), true);
  assert.equal(cleanSetting(big, 0), false);
  assert.equal(cleanSetting(align, "sideways"), "left");
  assert.equal(cleanSetting(pad, 500), 80);
  assert.equal(cleanSetting(pad, 21), 24);
  assert.equal(cleanSetting(pad, "abc"), 24);
  assert.deepEqual(Object.keys(cleanSettings(hero.settings, { heading: "x", stray: 1 })), hero.settings.map((d) => d.id));
  assert.ok(SETTING_TYPES.includes("colour") && THEME_SETTINGS.length > 0);
});

test("forge: a section type is checked when it is defined", () => {
  assert.throws(() => defineSection({ type: "Bad Type", render() {} }), /type of lower-case/);
  assert.throws(() => defineSection({ type: "x", settings: [] }), /needs render/);
  assert.throws(() => defineSection({ type: "x", render() {}, settings: [{ id: "a", type: "text" }, { id: "a", type: "text" }] }), /two settings are called "a"/);
  assert.throws(() => defineSection({ type: "x", render() {}, settings: [{ id: "a", type: "wysiwyg" }] }), /use one of/);
  assert.throws(() => defineSection({ type: "x", render() {}, settings: [{ id: "a", type: "select" }] }), /needs options/);
  assert.throws(() => createForge({ sections: [hero, hero] }), /two sections are called "hero"/);
});

test("forge: new sections take defaults and their preset blocks", () => {
  const forge = make();
  const s = forge.newSection("cards");
  assert.equal(s.hidden, false);
  assert.deepEqual(s.settings, { title: "Our range" });
  assert.deepEqual(s.blocks.map((b) => b.settings), [{ name: "Rook", price: 10 }, { name: "Knight", price: 35 }]);
  assert.throws(() => forge.newSection("gallery"), /no section called "gallery"; the forge has hero, cards/);
});

test("forge: edits return new pages and leave the old ones as they were", () => {
  const forge = make();
  const p0 = forge.newPage({ title: "Home", slug: "", sections: ["hero", "cards"] });
  const [h, c] = p0.sections;
  const p1 = forge.setSetting(p0, h.id, "heading", "<b>Painted</b>");
  assert.equal(p0.sections[0].settings.heading, "Hello");
  assert.equal(p1.sections[0].settings.heading, "<b>Painted</b>");
  assert.equal(p1.sections[1], p0.sections[1], "untouched sections are shared, not copied");
  const p2 = forge.moveSection(p1, c.id, -1);
  assert.deepEqual(p2.sections.map((s) => s.type), ["cards", "hero"]);
  assert.equal(forge.moveSection(p2, c.id, -5), p2);
  const p3 = forge.setHidden(p2, h.id, true);
  assert.equal(p3.sections[1].hidden, true);
  const p4 = forge.duplicateSection(p3, c.id);
  assert.equal(p4.sections.length, 3);
  assert.notEqual(p4.sections[1].id, c.id);
  assert.notEqual(p4.sections[1].blocks[0].id, c.blocks[0].id);
  const p5 = forge.removeSection(p4, c.id);
  assert.deepEqual(p5.sections.map((s) => s.type), ["cards", "hero"]);
  const p6 = forge.addSection(p5, "hero", 0, { heading: "Top" });
  assert.equal(p6.sections[0].settings.heading, "Top");
  assert.throws(() => forge.setSetting(p6, p6.sections[0].id, "colour", "#fff"), /no setting "colour"/);
  assert.throws(() => forge.removeSection(p6, "s-nope"), /no section s-nope/);
});

test("forge: blocks are added, moved, edited and kept within the section's limit", () => {
  const forge = make();
  let p = forge.newPage({ title: "Home", slug: "", sections: ["cards"] });
  const sid = p.sections[0].id;
  p = forge.addBlock(p, sid, "card", undefined, { name: "Bishop", price: -4 });
  assert.deepEqual(p.sections[0].blocks.map((b) => b.settings.name), ["Rook", "Knight", "Bishop"]);
  assert.equal(p.sections[0].blocks[2].settings.price, 0, "a price below its minimum is raised to it");
  assert.throws(() => forge.addBlock(p, sid, "card"), /at most 3 blocks/);
  const [rook, , bishop] = p.sections[0].blocks;
  p = forge.moveBlock(p, sid, bishop.id, -2);
  assert.equal(p.sections[0].blocks[0].settings.name, "Bishop");
  p = forge.setBlockSetting(p, sid, rook.id, "price", "25");
  assert.equal(p.sections[0].blocks.find((b) => b.id === rook.id).settings.price, 25);
  p = forge.removeBlock(p, sid, rook.id);
  assert.equal(p.sections[0].blocks.length, 2);
  assert.throws(() => forge.addBlock(p, sid, "banner"), /no block called "banner"/);
});

test("forge: a page renders as a normal HTML page with the theme as CSS variables", () => {
  const forge = make();
  let site = forge.newSite({ name: "Lantern Oak", pages: [{ title: "Home", slug: "", sections: ["hero", "cards"] }] });
  let page = site.pages[0];
  page = forge.setSetting(page, page.sections[0].id, "heading", `<img src=x onerror="alert(1)">`);
  page = forge.setHidden(page, page.sections[1].id, true);
  site = forge.setTheme(forge.putPage(site, page), "colour_accent", "#00aa00");
  const out = forge.renderPage(site, page.id);
  assert.match(out, /^<!doctype html>/);
  assert.match(out, /<title>Lantern Oak<\/title>/);
  assert.match(out, /--colour-accent:#00aa00/);
  assert.match(out, /--page-width:1120px/);
  assert.match(out, /\.forge-hero h1\{font-size:2rem\}/);
  assert.match(out, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(out, /<img src=x/);
  assert.match(out, /<a class="btn" href="\/shop">Shop<\/a>/);
  assert.doesNotMatch(out, /Rook/, "a hidden section is left out of the output");
  assert.doesNotMatch(out, /data-forge|fried\.js|<script/, "nothing of the editor or of fried in the output");
  const pre = forge.renderPage(site, page.id, { preview: true });
  assert.match(pre, new RegExp(`data-forge-section="${page.sections[1].id}"`));
  assert.match(pre, /forge-hidden/);
  assert.match(pre, /data-forge-block="b-/);
  assert.throws(() => forge.renderPage(site, "nowhere"), /no page nowhere/);
});

test("forge: a missing snippet says which ones there are", () => {
  const forge = createForge({ sections: [hero], snippets: {} });
  const site = forge.newSite({ pages: [{ title: "Home", slug: "", sections: ["hero"] }] });
  assert.throws(() => forge.renderPage(site, site.pages[0].id), /no snippet called "button"; the forge has none/);
});

test("forge: check finds what stops a site being published", () => {
  const forge = make();
  const site = forge.newSite({ pages: [{ title: "About", sections: ["hero"] }, { title: "About us", slug: "about", sections: [] }, { title: "Data", slug: "forge/x", sections: ["hero"] }] });
  const msgs = forge.check(site).map((p) => `${p.level}: ${p.message}`);
  assert.ok(msgs.some((m) => /error: No page is the home page/.test(m)));
  assert.ok(msgs.some((m) => /error: "About us" and "About" have the same address \/about/.test(m)));
  assert.ok(msgs.some((m) => /error: "Data" can't use the address/.test(m)));
  assert.ok(msgs.some((m) => /warn: "About us" has no sections/.test(m)));
});

test("forge: a site exports as files, one folder a page, with its data beside them", () => {
  const forge = make();
  const site = forge.newSite({ name: "Shop", pages: [{ title: "Home", slug: "", sections: ["hero"] }, { title: "Our story", sections: ["cards"] }] });
  const { files, problems } = forge.exportSite(site);
  assert.deepEqual(Object.keys(files).sort(), ["forge/site.json", "index.html", "our-story/index.html"]);
  assert.deepEqual(problems.map((p) => p.level), ["warn"], "only a warning: the hero's button links to /shop, which isn't a page here");
  assert.match(files["our-story/index.html"], /<title>Our story \| Shop<\/title>/);
  assert.equal(forge.pageHref(site.pages[1], ""), "../");
  assert.equal(forge.pageHref(site.pages[0], "our-story"), "./our-story/");
  const back = forge.loadSite(files["forge/site.json"]);
  assert.deepEqual(back, site, "the saved data loads back as it was");
});

test("forge: loadSite cleans what it reads and drops what it doesn't know", () => {
  const forge = make();
  const site = forge.loadSite({ name: "X", theme: { colour_text: "javascript:1" }, pages: [{ id: "home", title: "Home", slug: "", sections: [
    { id: "a", type: "hero", settings: { link: "javascript:alert(1)", bg: "url(x)" } },
    { id: "b", type: "unknown" },
    { id: "c", type: "cards", blocks: [{ type: "card" }, { type: "card" }, { type: "card" }, { type: "card" }, { type: "nope" }] },
  ] }] });
  const [h, c] = site.pages[0].sections;
  assert.equal(h.settings.link, "/shop");
  assert.equal(h.settings.bg, "#112233");
  assert.equal(site.theme.colour_text, "#1d1a16");
  assert.equal(site.pages[0].sections.length, 2);
  assert.equal(c.blocks.length, 3);
});

test("forge: diffSites says what changed, page by page and section by section", () => {
  const forge = make();
  const a = forge.newSite({ pages: [{ title: "Home", slug: "", sections: ["hero", "cards"] }, { title: "Old", sections: ["hero"] }] });
  assert.equal(forge.diffSites(a, a).changed, false);
  let home = a.pages[0];
  home = forge.setSetting(home, home.sections[0].id, "heading", "New");
  home = forge.setHidden(home, home.sections[1].id, true);
  home = forge.addSection(home, "hero");
  let b = forge.removePage(forge.putPage(a, home), a.pages[1].id);
  b = forge.putPage(b, forge.newPage({ title: "Contact", sections: ["hero"] }));
  b = forge.setTheme(b, "colour_text", "#000000");
  const d = forge.diffSites(a, b);
  assert.equal(d.changed, true);
  assert.deepEqual(d.theme, ["Text"]);
  assert.deepEqual(d.pages.map((p) => `${p.title}:${p.change}`), ["Home:changed", "Contact:added", "Old:removed"]);
  assert.deepEqual(d.pages[0].sections.map((s) => `${s.name}:${s.change}`), ["Hero:edited", "Cards:hidden", "Hero:added"]);
  assert.equal(forge.describeChanges(d), "Publish: edit home, add /contact, remove /old, theme");
  const moved = forge.diffSites(a, forge.putPage(a, forge.moveSection(a.pages[0], a.pages[0].sections[1].id, -1)));
  assert.equal(moved.pages[0].moved, true);
  assert.equal(forge.diffSites(null, a).pages.length, 2);
});

test("forge: publish checks, refuses no change, commits the files and removes gone pages", async () => {
  const forge = make();
  const commit = memoryCommit({ now: () => "2026-12-22T12:00:00Z" });
  let site = forge.newSite({ name: "Shop", pages: [{ title: "Home", slug: "", sections: ["hero"] }, { title: "Sale", sections: ["cards"] }] });
  const first = await forge.publish(site, null, { commit });
  assert.equal(first.ok, true);
  assert.equal(first.message, "Publish: add home, add /sale");
  assert.deepEqual(commit.log[0].files, ["forge/site.json", "index.html", "sale/index.html"]);
  assert.match(first.commit.id, /^[0-9a-f]{8}$/);
  assert.equal(commit.log[0].at, "2026-12-22T12:00:00Z");
  const same = await forge.publish(site, site, { commit });
  assert.deepEqual([same.ok, same.reason], [false, "unchanged"]);
  const published = site;
  site = forge.removePage(site, site.pages[1].id);
  const second = await forge.publish(site, published, { commit, message: "  Sale is over  " });
  assert.equal(second.ok, true);
  assert.equal(second.message, "Sale is over");
  assert.deepEqual(second.deleted, ["sale/index.html"]);
  assert.deepEqual(Object.keys(commit.files).sort(), ["forge/site.json", "index.html"]);
  assert.notEqual(commit.log[1].id, commit.log[0].id);
  const broken = forge.putPage(site, forge.newPage({ title: "Home again", slug: "", sections: ["hero"] }));
  const bad = await forge.publish(broken, site, { commit });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "problems");
  assert.equal(commit.log.length, 2, "nothing committed when the check finds an error");
  await assert.rejects(() => forge.publish(site, null, {}), /needs a commit/);
});

test("forge: gitHubCommit makes one commit on the branch through the REST API", async () => {
  const calls = [];
  const fake = async (url, init) => {
    calls.push({ method: init.method, path: url.replace("https://api.github.com/repos/me/site", ""), body: init.body ? JSON.parse(init.body) : null, auth: init.headers.Authorization });
    const path = calls[calls.length - 1].path;
    const json = path.startsWith("/git/ref/") ? { object: { sha: "p1" } }
      : path.startsWith("/git/commits/p1") ? { tree: { sha: "t0" } }
      : path === "/git/trees/t0" ? { tree: [{ path: "index.html", type: "blob", sha: "b0" }, { path: "old", type: "tree", sha: "t9" }] }
      : path === "/git/trees/t9" ? { tree: [{ path: "index.html", type: "blob", sha: "b9" }] }
      : path === "/git/trees" ? { sha: "t1" }
      : path === "/git/commits" ? { sha: "c1", html_url: "https://github.com/me/site/commit/c1" }
      : { ok: true };
    return { ok: true, status: 200, json: async () => json };
  };
  const commit = gitHubCommit({ owner: "me", repo: "site", branch: "main", token: "tok", fetch: fake });
  const r = await commit({ files: { "index.html": "<p>hi</p>" }, message: "Publish", deleted: ["old/index.html", "never/index.html"] });
  assert.deepEqual(r, { id: "c1", url: "https://github.com/me/site/commit/c1", message: "Publish" });
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ["GET /git/ref/heads/main", "GET /git/commits/p1", "GET /git/trees/t0", "GET /git/trees/t9", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/main"]);
  assert.equal(calls[0].auth, "Bearer tok");
  assert.deepEqual(calls[4].body, { base_tree: "t0", tree: [{ path: "index.html", mode: "100644", type: "blob", content: "<p>hi</p>" }, { path: "old/index.html", mode: "100644", type: "blob", sha: null }] }, "a file the repo doesn't have isn't deleted: GitHub answers 422 to that");
  assert.deepEqual(calls[5].body, { message: "Publish", tree: "t1", parents: ["p1"] });
  assert.deepEqual(calls[6].body, { sha: "c1" });
  const failing = gitHubCommit({ owner: "me", repo: "site", token: "tok", fetch: async () => ({ ok: false, status: 409, json: async () => ({}) }) });
  await assert.rejects(() => failing({ files: {}, message: "x" }), /GitHub GET \/git\/ref\/heads\/main answered 409/);
  assert.throws(() => gitHubCommit({ owner: "me" }), /needs owner, repo and token/);
});

test("forge: the editor's demo shop renders every page, and every section type takes its preset", async () => {
  const { SECTIONS, SNIPPETS, THEME, SITE_CSS, demoSite } = await import("../examples/forge-editor/sections.js");
  const forge = createForge({ sections: SECTIONS, snippets: SNIPPETS, themeSettings: THEME, css: SITE_CSS });
  let site = demoSite(forge);
  assert.deepEqual(forge.check(site), []);
  // Every type on one page, then each rendered with every setting at its default and its preset blocks.
  site = forge.putPage(site, forge.newPage({ title: "All", sections: SECTIONS.map((s) => s.type) }));
  const { files } = forge.exportSite(site);
  assert.deepEqual(Object.keys(files).sort(), ["all/index.html", "faq/index.html", "forge/site.json", "index.html", "our-story/index.html"]);
  for (const [path, text] of Object.entries(files)) {
    if (!path.endsWith(".html")) continue;
    assert.doesNotMatch(text, /<script|data-forge|undefined|\[object Object\]/, path);
  }
  for (const s of SECTIONS) assert.match(files["all/index.html"], new RegExp(`class="forge-section forge-${s.type}"`));
  assert.match(files["index.html"], /--radius:8px/);
});

test("forge: a header setting is a heading with no value, and info and descriptions pass through", () => {
  const s = defineSection({
    type: "note", name: "Note", description: "A short note.",
    settings: [{ type: "header", label: "Words" }, { id: "text", type: "text", label: "Text", default: "Hi", info: "Keep it short." }],
    render: (v, ctx) => html`<p${ctx.blocks.length ? "" : ""}>${v.text}</p>`,
  });
  assert.deepEqual(cleanSettings(s.settings, { text: "Yo" }), { text: "Yo" });
  assert.throws(() => defineSection({ type: "x", render() {}, settings: [{ type: "header" }] }), /a header needs a label/);
  const forge = createForge({ sections: [s], themeSettings: [{ type: "header", label: "Colours" }, { id: "colour_text", type: "colour", label: "Text", default: "#111111" }] });
  assert.equal(forge.sectionTypes()[0].description, "A short note.");
  let site = forge.newSite({ pages: [{ title: "Home", slug: "", sections: ["note"] }] });
  assert.deepEqual(site.theme, { colour_text: "#111111" });
  const page = site.pages[0];
  assert.throws(() => forge.setSetting(page, page.sections[0].id, undefined, "x"), /no setting/);
  const out = forge.renderPage(site, page.id);
  assert.match(out, /:root\{--colour-text:#111111\}/);
  assert.match(forge.renderPage(site, page.id, { preview: true }), /data-forge-name="Note"/);
});

// A stand-in for GitHub's git-data API: one branch, whose commits point at
// flat trees of { path: text }, handed out a folder at a time as GitHub does.
function fakeGitHub(files = {}) {
  let n = 0, head = "c0", onPatch = null;
  const trees = { t0: files }, commits = { c0: { tree: "t0", parents: [] } }, blobs = {};
  const f = async (url, init) => {
    const path = url.split("/repos/a/b")[1], body = init.body ? JSON.parse(init.body) : null;
    const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => j });
    const no = (status) => ({ ok: false, status, json: async () => ({}) });
    if (path.startsWith("/git/ref/")) return ok({ object: { sha: head } });
    if (path.startsWith("/git/commits/")) return ok({ tree: { sha: commits[path.split("/").pop()].tree } });
    if (path.startsWith("/git/blobs/")) return ok(blobs[path.split("/").pop()]);
    if (init.method === "GET" && path.startsWith("/git/trees/")) {
      const [sha, ...dir] = decodeURIComponent(path.split("/").pop()).split("!"), pre = dir.map((d) => d + "/").join("");
      const out = new Map();
      for (const [p, t] of Object.entries(trees[sha])) {
        if (!p.startsWith(pre)) continue;
        const [first, ...rest] = p.slice(pre.length).split("/");
        if (rest.length) out.set(first, { path: first, type: "tree", sha: [sha, ...dir, first].join("!") });
        else { const b = "b" + ++n; blobs[b] = t; out.set(first, { path: first, type: "blob", sha: b }); }
      }
      return ok({ tree: [...out.values()] });
    }
    if (path === "/git/trees") {
      const t = { ...trees[body.base_tree] };
      for (const e of body.tree) { if (e.sha === null) { if (!(e.path in t)) return no(422); delete t[e.path]; } else t[e.path] = e.content; }
      const id = "t" + ++n; trees[id] = t; return ok({ sha: id });
    }
    if (path === "/git/commits") { const id = "c" + ++n; commits[id] = body; return ok({ sha: id }); }
    if (init.method === "PATCH") {
      const before = onPatch; onPatch = null; before?.();
      if (commits[body.sha].parents[0] !== head) return no(422);
      head = body.sha; return ok({});
    }
  };
  f.files = () => trees[commits[head].tree];
  f.push = (more) => { const t = "t" + ++n, c = "c" + ++n; trees[t] = { ...f.files(), ...more }; commits[c] = { tree: t, parents: [head] }; head = c; };
  f.beforePatch = (fn) => { onPatch = fn; };
  return f;
}
const startSite = (forge) => forge.newSite({ name: "Shop", pages: [{ title: "Home", slug: "", sections: [{ type: "hero", settings: { link: "/" } }, "cards"] }, { title: "Sale", sections: ["cards"] }] });

test("forge: a second publisher is refused as stale instead of undoing the first", async () => {
  const forge = make(), hub = fakeGitHub(), commit = gitHubCommit({ owner: "a", repo: "b", token: "x", fetch: hub });
  const site = startSite(forge), [h, c] = site.pages[0].sections;
  const first = await forge.publish(site, null, { commit });
  assert.equal(first.base, publishedMark(hub.files()["forge/site.json"]));
  const james = forge.putPage(site, forge.setSetting(site.pages[0], h.id, "heading", "FROM JAMES"));
  const stefan = forge.putPage(site, forge.setSetting(site.pages[0], c.id, "title", "FROM STEFAN"));
  const second = await forge.publish(james, site, { commit, base: first.base });
  assert.equal(second.ok, true);
  const third = await forge.publish(stefan, site, { commit, base: first.base });
  assert.deepEqual([third.ok, third.reason], [false, "stale"]);
  assert.match(third.message, /^Someone else.*has published since.*Nothing was published/);
  assert.match(hub.files()["index.html"], /FROM JAMES/);
  assert.doesNotMatch(hub.files()["index.html"], /FROM STEFAN/);
  // An editor that knows of no published version doesn't overwrite one either.
  assert.equal((await forge.publish(stefan, null, { commit })).reason, "stale");
  // Without `base` it is worked out from the published site given.
  assert.equal((await forge.publish(stefan, james, { commit })).ok, true);
  // memoryCommit keeps the same rule.
  const pretend = memoryCommit({ files: { "forge/site.json": hub.files()["forge/site.json"] } });
  assert.equal((await forge.publish(james, site, { commit: pretend })).reason, "stale");
  assert.equal((await forge.publish(james, stefan, { commit: pretend })).ok, true);
});

test("forge: gitHubCommit looks again when the branch moves under it, and skips files that are already gone", async () => {
  const forge = make(), hub = fakeGitHub(), commit = gitHubCommit({ owner: "a", repo: "b", token: "x", fetch: hub });
  const site = startSite(forge);
  await forge.publish(site, null, { commit });
  const less = forge.removePage(site, site.pages[1].id);
  hub.beforePatch(() => hub.push({ "README.md": "hello" }));
  const r = await forge.publish(less, site, { commit });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(hub.files()).sort(), ["README.md", "forge/site.json", "index.html"]);
  // The other one's publish lands between the look and the commit: still refused.
  const mine = forge.setTheme(less, "colour_text", "#000000"), theirs = forge.setTheme(less, "colour_text", "#ffffff");
  hub.beforePatch(() => hub.push(forge.exportSite(theirs).files));
  assert.equal((await forge.publish(mine, less, { commit })).reason, "stale");
  // A page's file removed by hand in the repo.
  const hub2 = fakeGitHub(), commit2 = gitHubCommit({ owner: "a", repo: "b", token: "x", fetch: hub2 });
  await forge.publish(site, null, { commit: commit2 });
  delete hub2.files()["sale/index.html"];
  assert.equal((await forge.publish(less, site, { commit: commit2 })).ok, true);
});

test("forge: emptying an address, or one with no usable letters, never makes a second home page", () => {
  const forge = make();
  const p = forge.newPage({ title: "Our story" });
  assert.equal(forge.setPageInfo(p, { slug: "" }).slug, "our-story");
  assert.equal(forge.setPageInfo(p, { slug: "О нас" }).slug, "our-story");
  assert.equal(forge.setPageInfo(p, { slug: "About us" }).slug, "about-us");
  const a = forge.newPage({ title: "О нас" }), b = forge.newPage({ title: "会社" });
  assert.match(a.slug, /^page-[a-z0-9]+$/);
  assert.match(b.slug, /^page-[a-z0-9]+$/);
  assert.notEqual(a.slug, b.slug);
  assert.equal(forge.newPage({ title: "О нас", slug: "" }).slug, "", "an address left empty on purpose is still the home page");
  // A draft saved with two home pages (an older editor could) gets the second one an address.
  const back = forge.loadSite({ pages: [{ id: "a", title: "Home", slug: "", sections: [] }, { id: "b", title: "Story", slug: "", sections: [] }, null, { title: "Odd", sections: {} }] });
  assert.deepEqual(back.pages.map((x) => x.slug === ""), [true, false, false]);
  assert.equal(new Set(back.pages.map((x) => x.slug)).size, 3);
});

test("forge: what is in a hidden section is not published, and comes back for the one who hid it", () => {
  const forge = make();
  let site = startSite(forge);
  const home = site.pages[0], [h, c] = home.sections;
  site = forge.putPage(site, forge.setHidden(forge.setSetting(home, h.id, "heading", "SECRET SALE"), h.id, true));
  const { files } = forge.exportSite(site);
  for (const [path, text] of Object.entries(files)) assert.doesNotMatch(text, /SECRET SALE/, path);
  const text = files["forge/site.json"];
  assert.deepEqual(JSON.parse(text).pages[0].hidden, [h.id]);
  assert.deepEqual(forge.openPublished(text, site), { site, missing: 0 }, "opened by the one who hid it: all there, in its place");
  const other = forge.openPublished(text);
  assert.equal(other.missing, 1, "someone else is told there is one they don't have");
  assert.deepEqual(other.site.pages[0].sections.map((s) => s.id), [c.id]);
  // A copy that still shows it gets it back hidden, below the section it was below.
  const later = forge.putPage(site, forge.setHidden(forge.addSection(site.pages[0], "cards"), c.id, true));
  const data = forge.exportSite(forge.putPage(later, forge.setHidden(later.pages[0], h.id, false))).files["forge/site.json"];
  const shown = forge.putPage(later, forge.setHidden(later.pages[0], c.id, false));
  const again = forge.openPublished(data, null, shown).site.pages[0].sections;
  assert.deepEqual(again.map((s) => [s.id, s.hidden]), [[h.id, false], [c.id, true], [later.pages[0].sections[2].id, false]]);
});

test("forge: a change nobody can see (inside a section that stays hidden) is nothing to publish", async () => {
  const forge = make();
  let site = startSite(forge);
  const [h] = site.pages[0].sections;
  site = forge.putPage(site, forge.setHidden(site.pages[0], h.id, true));
  const edited = forge.putPage(site, forge.setSetting(site.pages[0], h.id, "heading", "Later"));
  assert.equal(forge.diffSites(site, edited).changed, false);
  assert.equal(forge.diffSites(site, forge.putPage(site, forge.removeSection(site.pages[0], h.id))).changed, false);
  assert.equal((await forge.publish(edited, site, { commit: memoryCommit() })).reason, "unchanged");
  assert.equal(forge.diffSites(site, forge.putPage(edited, forge.setHidden(edited.pages[0], h.id, false))).pages[0].sections[0].change, "shown");
});

test("forge: a theme picture and text reach the CSS whole, and can't break out of it", () => {
  const forge = createForge({ sections: [], themeSettings: [{ id: "paper", type: "image", label: "Paper" }, { id: "quote", type: "text", label: "Quote" }] });
  const css = (paper, quote = "") => forge.renderPage(forge.newSite({ pages: [{ title: "H", slug: "" }], theme: { paper, quote } }), "").match(/:root\{(.*)\}\n/)[1];
  assert.match(css("data:image/png;base64,iVBORw0="), /--paper:url\("data:image\/png;base64,iVBORw0="\)/);
  assert.match(css(`data:image/svg+xml;utf8,<svg fill="red"/>`), /url\("data:image\/svg\+xml;utf8,%3Csvg fill=%22red%22\/%3E"\)/);
  const evil = css(`https://x.example/a.png"); } body{display:none} </style><script>`, `"; } body{display:none} </style>\\`);
  assert.doesNotMatch(evil, /[<>{}]/);
  assert.equal(evil.match(/"/g).length, 4, "two strings, each opened and closed once");
  assert.match(css("", "Fish; chips"), /--quote:"Fish\\3b  chips"/);
  assert.equal(css("data:text/html;base64,AAAA"), css(""), "only pictures get through");
});

test("forge: www and e-mail addresses get their front part, and look-alikes of // are refused", () => {
  assert.equal(safeUrl("www.example.com/a?b=1"), "https://www.example.com/a?b=1");
  assert.equal(safeUrl(" WWW.example.com "), "https://WWW.example.com");
  assert.equal(safeUrl("me@example.com"), "mailto:me@example.com");
  assert.equal(safeUrl("mailto:me@example.com"), "mailto:me@example.com");
  for (const bad of ["/\\evil.example", "\\\\evil.example", "/\t/evil.example"]) assert.equal(safeUrl(bad, "#"), "#");
  assert.equal(safeImage("www.example.com/a.png"), "https://www.example.com/a.png");
  assert.equal(safeImage("mini@2x.png"), "mini@2x.png");
});

test("forge: links to pages that don't exist are warned about, once each", () => {
  const forge = make();
  let site = startSite(forge);
  const [home, sale] = site.pages;
  for (const ok of ["", "/", "/sale/", "/sale", "sale/#top", "/sale/index.html", "#top", "?q=1", "https://x.example/", "mailto:a@b.co", "/prices.pdf"]) assert.equal(forge.checkLink(site, home, ok), "", ok);
  assert.equal(forge.checkLink(site, sale, "../"), "");
  assert.match(forge.checkLink(site, sale, "sale/"), /No page has the address \/sale\/sale\//);
  assert.match(forge.checkLink(site, home, "example.com/shop"), /write https:\/\/example\.com\/shop/);
  assert.deepEqual(forge.check(site), []);
  site = forge.putPage(site, forge.setSetting(home, home.sections[0].id, "link", "/shp/"));
  site = forge.putPage(site, forge.addSection(sale, "hero", 0, { link: "/shp/" }));
  const found = forge.check(site);
  assert.deepEqual(found.map((p) => [p.level, p.message]), [["warn", `No page has the address /shp/ (linked from Hero on "Home", Hero on "Sale").`]]);
  site = forge.putPage(site, forge.setHidden(site.pages[1], site.pages[1].sections[0].id, true));
  assert.match(forge.check(site)[0].message, /\(linked from Hero on "Home"\)/, "a hidden section's links aren't on the site");
});

test("forge: a range never steps past its maximum, and a select takes its option's own value from text", () => {
  const range = (def, v) => cleanSetting({ id: "a", type: "range", label: "A", ...def }, v);
  assert.equal(range({ min: 0, max: 10, step: 4 }, 10), 8);
  assert.equal(range({ min: 0, max: 10, step: 4 }, 99), 8);
  assert.equal(range({ min: 1, max: 6, step: 2 }, 6), 5);
  assert.equal(range({ min: 0, max: 0.3, step: 0.1 }, 0.3), 0.3);
  assert.equal(range({ min: 0, max: 80, step: 8 }, 80), 80);
  assert.equal(range({ min: 0, step: 5 }, 13), 15);
  assert.equal(cleanSetting({ id: "a", type: "select", options: [{ value: 1 }, { value: 2 }] }, "2"), 2);
});
