// fried-forge: sections with settings, pages as lists of sections, the
// rendered site, and publishing through a commit function.
import test from "node:test";
import assert from "node:assert/strict";
import {
  html, raw, esc, safeUrl, safeImage, safeColour, slugify, cleanSetting, cleanSettings,
  defineSection, createForge, memoryCommit, gitHubCommit, SETTING_TYPES, THEME_SETTINGS,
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
  assert.deepEqual(problems, []);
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
      : path === "/git/trees" ? { sha: "t1" }
      : path === "/git/commits" ? { sha: "c1", html_url: "https://github.com/me/site/commit/c1" }
      : { ok: true };
    return { ok: true, status: 200, json: async () => json };
  };
  const commit = gitHubCommit({ owner: "me", repo: "site", branch: "main", token: "tok", fetch: fake });
  const r = await commit({ files: { "index.html": "<p>hi</p>" }, message: "Publish", deleted: ["old/index.html"] });
  assert.deepEqual(r, { id: "c1", url: "https://github.com/me/site/commit/c1", message: "Publish" });
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ["GET /git/ref/heads/main", "GET /git/commits/p1", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/main"]);
  assert.equal(calls[0].auth, "Bearer tok");
  assert.deepEqual(calls[2].body, { base_tree: "t0", tree: [{ path: "index.html", mode: "100644", type: "blob", content: "<p>hi</p>" }, { path: "old/index.html", mode: "100644", type: "blob", sha: null }] });
  assert.deepEqual(calls[3].body, { message: "Publish", tree: "t1", parents: ["p1"] });
  assert.deepEqual(calls[4].body, { sha: "c1" });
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
