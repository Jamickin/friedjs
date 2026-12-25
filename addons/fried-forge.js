// fried-forge.js -- optional addon: the Forge, a site builder. A site is
// plain data: pages, each a list of sections, each section a type with
// settings (text, pictures, colours, show or hide) and, where its type
// allows, blocks (the cards of a grid, the links of a menu). The Forge turns
// that data into an ordinary website: HTML and CSS, nothing of fried in it.
// An editor (examples/forge-editor/) changes the data and shows the site as
// it changes; publishing turns the site into files and hands them to a
// commit function, so a Git host and a builder such as Netlify take it live.
//
//   const forge = createForge({ sections, snippets, themeSettings, css });
//   let site = forge.newSite({ name: "Lantern Oak", pages: [{ title: "Home", slug: "", sections: ["hero", "products"] }] });
//   let page = site.pages[0];
//   page = forge.setSetting(page, page.sections[0].id, "heading", "Painted by hand");
//   site = forge.putPage(site, page);
//   forge.renderPage(site, page.id);            // a whole HTML document
//   forge.exportSite(site).files;               // { "index.html": ..., "forge/site.json": ... }
//   await forge.publish(site, lastPublished, { commit: memoryCommit() });
//
// Every edit returns a new object and leaves the old one as it was, so a
// fried `state` holding the site re-renders on reassignment and an undo is
// just the old value. Settings are cleaned whenever they are read: a colour
// that isn't #rrggbb, a link to `javascript:`, a number out of range all
// fall back to the setting's default, so a section's render function never
// sees them. Render functions build HTML with `html`, which escapes every
// value put into it. Plain data: runs in Node and the browser.

// ---------------------------------------------------------------- HTML

const SAFE = Symbol("fried-forge.html");

/** HTML that is already safe: `html` and `raw` make it, `html` lets it through unescaped. */
function safe(text) { return { [SAFE]: true, text: String(text), toString() { return this.text; } }; }
const isSafe = (v) => v != null && typeof v === "object" && v[SAFE] === true;

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
/** Escapes text for HTML, inside an element or inside a quoted attribute. */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"'`]/g, (c) => ESC[c]);
}

/** Marks text as HTML to put in unescaped. Only for HTML you wrote, never for a setting's value. */
export function raw(text) { return safe(text ?? ""); }

function part(v) {
  if (v == null || v === false || v === true) return "";
  if (isSafe(v)) return v.text;
  if (Array.isArray(v)) return v.map(part).join("");
  return esc(v);
}

/**
 * A tagged template that escapes every value put into it. Arrays are joined,
 * `null`, `undefined`, `true` and `false` put in nothing, and another `html`
 * (or `raw`) goes in as it is:
 *   html`<h2 class="${cls}">${s.heading}</h2>${items.map((i) => html`<li>${i}</li>`)}`
 */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return safe(out);
}

// ------------------------------------------------------------- values

const EMAIL = /^[^\s@/?#:\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
/**
 * A link that is safe to put in `href`: http(s), mailto, tel, a path on the
 * site (`/about`, `about/`, `#top`, `?q=1`). What people type without the
 * front part gets it: `www.example.com` becomes `https://www.example.com`,
 * `me@example.com` becomes `mailto:me@example.com`. Anything else
 * (`javascript:`, `data:`, `//host` ...) gives `fallback`.
 */
export function safeUrl(value, fallback = "") {
  const v = String(value ?? "").trim();
  if (!v) return fallback;
  // Browsers drop tabs and newlines in an address and read \ as /, so check it that way.
  const flat = v.replace(/[\u0000-\u0020]/g, "").replace(/\\/g, "/").toLowerCase();
  const scheme = flat.match(/^([a-z][a-z0-9+.-]*):/);
  if (flat.startsWith("//")) return fallback;
  if (/^www\.[a-z0-9-]+\./.test(flat)) return "https://" + v;
  if (EMAIL.test(v)) return "mailto:" + v;
  if (!scheme) return v;
  return ["http", "https", "mailto", "tel"].includes(scheme[1]) ? v : fallback;
}

const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)(;[a-z0-9=._-]+)*(;base64)?,/i;
/** A picture's address that is safe in `<img src>`: what `safeUrl` allows, minus mailto and tel, plus `data:image/...`. */
export function safeImage(value, fallback = "") {
  const v = String(value ?? "").trim();
  if (!v) return fallback;
  if (DATA_IMAGE.test(v)) return v;
  if (EMAIL.test(v)) return v; // a file such as mini@2x.png, not an e-mail address
  const u = safeUrl(v, "");
  return u && !/^(mailto|tel):/i.test(u) ? u : fallback;
}

/** `#rgb` or `#rrggbb` (any case) as lower-case `#rrggbb`; anything else gives `fallback`. */
export function safeColour(value, fallback = "#000000") {
  const v = String(value ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("");
  return fallback;
}

// Text as a CSS string, and an address as a CSS url(). Every character that
// could end the string, the rule or the <style> element is written as an
// escape, so the value arrives whole (a data: picture needs its `;`).
const cssString = (text) => `"${String(text).replace(/[\u0000-\u001f"\\<>{};]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;
const cssUrl = (url) => `url("${String(url).replace(/[\u0000-\u001f"\\<>{}]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"))}")`;

/** A page's address part: lower case, letters, digits and dashes, `/` between parts. "" is the home page. */
export function slugify(text) {
  return String(text ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .split("/").map((p) => p.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")).filter(Boolean).join("/");
}

// ----------------------------------------------------------- settings

/**
 * The kinds of setting a section, block or theme can have. A `header` holds
 * no value: it is a heading an editor shows between groups of settings
 * (`{ type: "header", label }`, no id needed). Any setting may carry `info`,
 * a line of help an editor shows under it.
 */
export const SETTING_TYPES = ["text", "textarea", "url", "image", "colour", "checkbox", "select", "range", "number", "header"];

const TEXT_MAX = { text: 300, textarea: 5000, url: 2000, image: 3_000_000 };

function defaultOf(def) {
  if (def.default !== undefined) return cleanValue(def, def.default, true);
  switch (def.type) {
    case "checkbox": return false;
    case "colour": return "#000000";
    case "select": return def.options?.[0]?.value ?? "";
    case "range": case "number": return def.min ?? 0;
    default: return "";
  }
}

function cleanValue(def, value, isDefault = false) {
  const fall = () => (isDefault ? fallbackOf(def) : defaultOf(def));
  switch (def.type) {
    case "text": case "textarea": {
      if (value == null) return fall();
      let s = String(value).slice(0, def.max ?? TEXT_MAX[def.type]);
      if (def.type === "text") s = s.replace(/[\r\n]+/g, " ");
      return s;
    }
    case "url": { const v = safeUrl(value, null); return v == null ? (value == null || value === "" ? "" : fall()) : v.slice(0, TEXT_MAX.url); }
    case "image": { const v = safeImage(value, null); return v == null ? (value == null || value === "" ? "" : fall()) : (v.length > TEXT_MAX.image ? fall() : v); }
    case "colour": { const v = safeColour(value, null); return v ?? fall(); }
    case "checkbox": return value === true || value === "true" || value === 1 || value === "on";
    // A form hands back text, so "2" picks the option whose value is 2.
    case "select": { const o = (def.options ?? []).find((x) => x.value === value) ?? (def.options ?? []).find((x) => String(x.value) === String(value)); return o ? o.value : fall(); }
    case "range": case "number": {
      const n = typeof value === "number" ? value : Number(value);
      if (value === "" || value == null || !Number.isFinite(n)) return fall();
      let v = Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, n));
      if (def.step) {
        // The nearest step, but never the one past `max` (0 to 10 in fours stops at 8).
        const from = def.min ?? 0, last = def.max == null ? Infinity : Math.floor((def.max - from) / def.step + 1e-9);
        v = Math.min(last, Math.round((v - from) / def.step)) * def.step + from;
      }
      return Math.round(v * 1e6) / 1e6;
    }
    default: return value;
  }
}

// A default that fails its own rules: the type's own blank.
function fallbackOf(def) {
  switch (def.type) {
    case "checkbox": return false;
    case "colour": return "#000000";
    case "select": return def.options?.[0]?.value ?? "";
    case "range": case "number": return def.min ?? 0;
    default: return "";
  }
}

/**
 * Cleans one value for a setting `def` ({ id, type, label, default, ... }):
 * what the editor stores and what a render function gets.
 */
export function cleanSetting(def, value) {
  return value === undefined ? defaultOf(def) : cleanValue(def, value);
}

/** Every setting in `defs`, cleaned, from `values` (missing ones take their default). Keys not in `defs` are dropped. */
export function cleanSettings(defs, values = {}) {
  const out = {};
  for (const d of defs ?? []) if (d.type !== "header") out[d.id] = cleanSetting(d, values?.[d.id]);
  return out;
}

function checkDefs(defs, where) {
  const ids = new Set();
  for (const d of defs ?? []) {
    if (d && d.type === "header") {
      if (typeof d.label !== "string" || !d.label) throw new Error(`fried-forge: ${where}: a header needs a label`);
      continue;
    }
    if (!d || typeof d.id !== "string" || !/^[a-z][\w-]*$/i.test(d.id)) throw new Error(`fried-forge: ${where}: a setting needs an id of letters, digits, _ or - (got ${JSON.stringify(d?.id)})`);
    if (ids.has(d.id)) throw new Error(`fried-forge: ${where}: two settings are called "${d.id}"`);
    ids.add(d.id);
    if (!SETTING_TYPES.includes(d.type)) throw new Error(`fried-forge: ${where}: setting "${d.id}" has type ${JSON.stringify(d.type)}; use one of ${SETTING_TYPES.join(", ")}`);
    if (d.type === "select" && !(d.options?.length)) throw new Error(`fried-forge: ${where}: select "${d.id}" needs options [{ value, label }]`);
  }
}

// ------------------------------------------------------------ sections

/**
 * Checks and returns a section type:
 *   { type, name, settings: [...], blocks?: { types: { kind: { name, settings } }, max }, preset?: { settings, blocks: [{ type, settings }] },
 *     css?: "...", render(settings, ctx) }
 * `render` returns `html` (or a string, which is escaped): settings come
 * cleaned; `ctx` is { blocks, snippet(name, props), site, page, section, theme, html, esc, raw }.
 * Each block in `ctx.blocks` is { id, type, settings } with its settings cleaned.
 */
export function defineSection(def) {
  if (!def || typeof def.type !== "string" || !/^[a-z][\w-]*$/.test(def.type)) throw new Error(`fried-forge: a section needs a type of lower-case letters, digits, _ or - (got ${JSON.stringify(def?.type)})`);
  if (typeof def.render !== "function") throw new Error(`fried-forge: section "${def.type}" needs render(settings, ctx)`);
  checkDefs(def.settings, `section "${def.type}"`);
  for (const [k, b] of Object.entries(def.blocks?.types ?? {})) checkDefs(b.settings, `section "${def.type}" block "${k}"`);
  return { name: def.type, settings: [], ...def };
}

// ------------------------------------------------------------- ids

let idCount = 0;
function newId(prefix) {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${(++idCount).toString(36)}${r}`;
}

// ---------------------------------------------------------------- forge

const BASE_CSS = `*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--font-body);color:var(--colour-text);background:var(--colour-background);line-height:1.55}
img{max-width:100%;height:auto;display:block}
a{color:var(--colour-accent)}
h1,h2,h3{font-family:var(--font-heading);line-height:1.15;margin:0 0 .5em}
p{margin:0 0 1em}
.forge-wrap{width:100%;max-width:var(--page-width);margin:0 auto;padding:0 clamp(14px,4vw,32px)}
.forge-hidden{display:none!important}`;

const DEFAULT_THEME = [
  { id: "colour_text", type: "colour", label: "Text", default: "#1d1a16" },
  { id: "colour_background", type: "colour", label: "Background", default: "#f6f2ea" },
  { id: "colour_accent", type: "colour", label: "Accent", default: "#b4441f" },
  { id: "font_body", type: "select", label: "Body font", default: "system", options: [
    { value: "system", label: "System sans", css: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
    { value: "serif", label: "Book serif", css: "Georgia,'Times New Roman',serif" },
    { value: "mono", label: "Mono", css: "ui-monospace,'Cascadia Mono',Consolas,monospace" },
  ] },
  { id: "font_heading", type: "select", label: "Heading font", default: "serif", options: [
    { value: "system", label: "System sans", css: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
    { value: "serif", label: "Book serif", css: "Georgia,'Times New Roman',serif" },
    { value: "mono", label: "Mono", css: "ui-monospace,'Cascadia Mono',Consolas,monospace" },
  ] },
  { id: "page_width", type: "range", label: "Page width (px)", min: 720, max: 1440, step: 20, default: 1120 },
];

/** The theme settings a forge has when it is given none: three colours, two fonts and a page width. */
export const THEME_SETTINGS = DEFAULT_THEME;

/**
 * Makes a forge from a library of section types.
 * opts: { sections: [defineSection(...)], snippets: { name: (props, ctx) => html }, themeSettings?: [...],
 *         css?: "site-wide CSS", lang?: "en" }
 */
export function createForge(opts = {}) {
  const types = new Map();
  for (const s of opts.sections ?? []) {
    const d = s && s.render && s.settings ? s : defineSection(s);
    if (types.has(d.type)) throw new Error(`fried-forge: two sections are called "${d.type}"`);
    types.set(d.type, d);
  }
  const snippets = { ...(opts.snippets ?? {}) };
  const themeDefs = opts.themeSettings ?? DEFAULT_THEME;
  checkDefs(themeDefs, "theme");
  const lang = opts.lang ?? "en";

  const typeOf = (type) => {
    const d = types.get(type);
    if (!d) throw new Error(`fried-forge: no section called "${type}"; the forge has ${[...types.keys()].join(", ") || "none"}`);
    return d;
  };
  const blockDef = (sec, kind) => {
    const b = typeOf(sec.type).blocks?.types?.[kind];
    if (!b) throw new Error(`fried-forge: section "${sec.type}" has no block called "${kind}"`);
    return b;
  };

  // -- making things
  function newBlock(sectionType, kind, settings) {
    const def = typeOf(sectionType).blocks?.types?.[kind];
    if (!def) throw new Error(`fried-forge: section "${sectionType}" has no block called "${kind}"`);
    return { id: newId("b"), type: kind, settings: cleanSettings(def.settings, settings) };
  }
  function newSection(type, settings) {
    const d = typeOf(type);
    const blocks = (d.preset?.blocks ?? []).map((b) => newBlock(type, b.type, b.settings));
    return { id: newId("s"), type, hidden: false, settings: cleanSettings(d.settings, { ...(d.preset?.settings ?? {}), ...(settings ?? {}) }), blocks };
  }
  // Only an address that is empty on purpose means the home page. A title or
  // address with no letters a-z or digits in it ("О нас", "会社") gets one
  // made from the page's id, so it can't become a second home page.
  const addressFor = (text, id) => (text === "" ? "" : slugify(text) || "page-" + id.replace(/^p-/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  /** @param {{ title?: string, slug?: string, sections?: any[] }} [o] */
  function newPage(o = {}) {
    const { title = "New page", slug, sections = [] } = o;
    const id = newId("p");
    return {
      id, title: String(title).slice(0, 120), slug: slug === undefined ? addressFor(String(title) || "page", id) : addressFor(String(slug ?? ""), id),
      sections: sections.map((s) => (typeof s === "string" ? newSection(s) : newSection(s.type, s.settings))),
    };
  }
  /** @param {{ name?: string, pages?: any[], theme?: object }} [o] */
  function newSite(o = {}) {
    const { name = "My site", pages = [], theme } = o;
    const ps = pages.map((p) => (p.id && Array.isArray(p.sections) && p.sections.every((s) => typeof s === "object" && s.id) ? p : newPage(p)));
    return { forge: 1, name: String(name).slice(0, 120), theme: cleanSettings(themeDefs, theme), pages: ps };
  }

  // -- reading a site (from JSON) back in, cleaned
  function loadSite(data) {
    const d = typeof data === "string" ? JSON.parse(data) : data;
    if (!d || !Array.isArray(d.pages)) throw new Error("fried-forge: loadSite needs { pages: [...] }");
    const seen = new Set();
    const id = (v, p) => { let x = typeof v === "string" && /^[\w-]{1,40}$/.test(v) && !seen.has(v) ? v : newId(p); seen.add(x); return x; };
    const list = (v) => (Array.isArray(v) ? v : []);
    let home = false;
    const address = (p, pid) => {
      const slug = addressFor(typeof p.slug === "string" ? p.slug : home ? "?" : "", pid);
      if (slug !== "") return slug;
      if (home) return addressFor("?", pid); // a second home page can't be published or reached
      home = true;
      return "";
    };
    return {
      forge: 1, name: String(d.name ?? "My site").slice(0, 120), theme: cleanSettings(themeDefs, d.theme),
      pages: d.pages.filter((p) => p && typeof p === "object").map((p) => ({ p, pid: id(p.id, "p") })).map(({ p, pid }) => ({
        id: pid, title: String(p.title ?? "Page").slice(0, 120), slug: address(p, pid),
        sections: list(p.sections).filter((s) => types.has(s?.type)).map((s) => {
          const td = types.get(s.type);
          return {
            id: id(s.id, "s"), type: s.type, hidden: !!s.hidden, settings: cleanSettings(td.settings, s.settings),
            blocks: list(s.blocks).filter((b) => td.blocks?.types?.[b?.type]).slice(0, td.blocks?.max ?? Infinity)
              .map((b) => ({ id: id(b.id, "b"), type: b.type, settings: cleanSettings(td.blocks.types[b.type].settings, b.settings) })),
          };
        }),
      })),
    };
  }

  // -- edits: each returns a new page (or site), the old left as it was
  const findSection = (page, sid) => {
    const i = page.sections.findIndex((s) => s.id === sid);
    if (i < 0) throw new Error(`fried-forge: page "${page.title}" has no section ${sid}`);
    return i;
  };
  const withSection = (page, sid, fn) => {
    const i = findSection(page, sid);
    const sections = page.sections.slice();
    sections[i] = fn(sections[i]);
    return { ...page, sections };
  };
  const clampAt = (at, len) => (at == null ? len : Math.max(0, Math.min(len, Math.trunc(at))));

  function addSection(page, type, at, settings) {
    const sections = page.sections.slice();
    sections.splice(clampAt(at, sections.length), 0, newSection(type, settings));
    return { ...page, sections };
  }
  function removeSection(page, sid) {
    const i = findSection(page, sid);
    return { ...page, sections: page.sections.filter((_, j) => j !== i) };
  }
  function moveSection(page, sid, by) {
    const i = findSection(page, sid), j = Math.max(0, Math.min(page.sections.length - 1, i + Math.trunc(by)));
    if (i === j) return page;
    const sections = page.sections.slice();
    const [s] = sections.splice(i, 1);
    sections.splice(j, 0, s);
    return { ...page, sections };
  }
  function duplicateSection(page, sid) {
    const i = findSection(page, sid), s = page.sections[i];
    const copy = { ...s, id: newId("s"), settings: { ...s.settings }, blocks: s.blocks.map((b) => ({ ...b, id: newId("b"), settings: { ...b.settings } })) };
    const sections = page.sections.slice();
    sections.splice(i + 1, 0, copy);
    return { ...page, sections };
  }
  function setHidden(page, sid, hidden) {
    return withSection(page, sid, (s) => ({ ...s, hidden: !!hidden }));
  }
  function setSetting(page, sid, key, value) {
    return withSection(page, sid, (s) => {
      const def = typeOf(s.type).settings.find((d) => d.id === key && d.type !== "header");
      if (!def) throw new Error(`fried-forge: section "${s.type}" has no setting "${key}"`);
      return { ...s, settings: { ...s.settings, [key]: cleanSetting(def, value) } };
    });
  }
  function addBlock(page, sid, kind, at, settings) {
    return withSection(page, sid, (s) => {
      const max = typeOf(s.type).blocks?.max ?? Infinity;
      if (s.blocks.length >= max) throw new Error(`fried-forge: section "${s.type}" takes at most ${max} blocks`);
      const blocks = s.blocks.slice();
      blocks.splice(clampAt(at, blocks.length), 0, newBlock(s.type, kind, settings));
      return { ...s, blocks };
    });
  }
  const findBlock = (s, bid) => {
    const i = s.blocks.findIndex((b) => b.id === bid);
    if (i < 0) throw new Error(`fried-forge: section "${s.type}" has no block ${bid}`);
    return i;
  };
  function removeBlock(page, sid, bid) {
    return withSection(page, sid, (s) => { const i = findBlock(s, bid); return { ...s, blocks: s.blocks.filter((_, j) => j !== i) }; });
  }
  function moveBlock(page, sid, bid, by) {
    return withSection(page, sid, (s) => {
      const i = findBlock(s, bid), j = Math.max(0, Math.min(s.blocks.length - 1, i + Math.trunc(by)));
      if (i === j) return s;
      const blocks = s.blocks.slice();
      const [b] = blocks.splice(i, 1);
      blocks.splice(j, 0, b);
      return { ...s, blocks };
    });
  }
  function setBlockSetting(page, sid, bid, key, value) {
    return withSection(page, sid, (s) => {
      const i = findBlock(s, bid), b = s.blocks[i], def = blockDef(s, b.type).settings.find((d) => d.id === key && d.type !== "header");
      if (!def) throw new Error(`fried-forge: block "${b.type}" has no setting "${key}"`);
      const blocks = s.blocks.slice();
      blocks[i] = { ...b, settings: { ...b.settings, [key]: cleanSetting(def, value) } };
      return { ...s, blocks };
    });
  }

  // -- pages within a site
  function putPage(site, page) {
    const i = site.pages.findIndex((p) => p.id === page.id);
    const pages = site.pages.slice();
    if (i < 0) pages.push(page); else pages[i] = page;
    return { ...site, pages };
  }
  function removePage(site, pid) { return { ...site, pages: site.pages.filter((p) => p.id !== pid) }; }
  /**
   * A page's title and address. An address that comes out empty (cleared, or
   * with no letters a-z or digits in it) is not taken: the page keeps the one
   * it has, since an empty address is the home page's and a site has one.
   */
  /** @param {any} page @param {{ title?: string, slug?: string }} [info] */
  function setPageInfo(page, info = {}) {
    const { title, slug } = info;
    return { ...page, ...(title !== undefined ? { title: String(title).slice(0, 120) } : {}), ...(slug !== undefined ? { slug: slugify(slug) || page.slug } : {}) };
  }
  function setTheme(site, key, value) {
    const def = themeDefs.find((d) => d.id === key && d.type !== "header");
    if (!def) throw new Error(`fried-forge: the theme has no setting "${key}"`);
    return { ...site, theme: { ...site.theme, [key]: cleanSetting(def, value) } };
  }

  /**
   * What is wrong with a link on `page`, or "" when nothing is: a path on the
   * site that no page has (`/shp/`), or a web address without its front part
   * (`example.com/shop`, which a browser takes for a page of this site). Links
   * to other sites, to a place on the page and to files (`/price-list.pdf`)
   * are not looked at.
   */
  function checkLink(site, page, url) {
    const v = String(url ?? "").trim();
    if (!v || /^([a-z][a-z0-9+.-]*:|[#?])/i.test(v)) return "";
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(v) && !/^[^/]+\.(html?|pdf|png|jpe?g|webp|gif|svg|txt|zip|stl)$/i.test(v)) return `"${v}" is taken for a page of this site. For another website write https://${v}`;
    let path;
    try { path = decodeURIComponent(new URL(v, `https://site.invalid/${page.slug ? page.slug + "/" : ""}`).pathname); } catch { return `"${v}" isn't an address.`; }
    path = path.replace(/(^|\/)index\.html$/, "$1").replace(/^\/+|\/+$/g, "");
    if (site.pages.some((p) => p.slug === path) || /\.[a-z0-9]{2,5}$/i.test(path)) return "";
    return `No page has the address /${path}/`;
  }

  /** Problems that stop a site being published, and warnings that don't: [{ level: "error" | "warn", page?, section?, message }]. */
  function check(site) {
    const out = [];
    const slugs = new Map();
    if (!site.pages.length) out.push({ level: "error", message: "The site has no pages." });
    if (site.pages.length && !site.pages.some((p) => p.slug === "")) out.push({ level: "error", message: "No page is the home page (a page with an empty address)." });
    for (const p of site.pages) {
      if (slugs.has(p.slug)) out.push({ level: "error", page: p.id, message: `"${p.title}" and "${slugs.get(p.slug)}" have the same address /${p.slug}.` });
      slugs.set(p.slug, p.title);
      if (p.slug.split("/").includes("forge")) out.push({ level: "error", page: p.id, message: `"${p.title}" can't use the address /${p.slug}: forge/ holds the site's own data.` });
      if (!p.sections.length) out.push({ level: "warn", page: p.id, message: `"${p.title}" has no sections.` });
      else if (p.sections.every((s) => s.hidden)) out.push({ level: "warn", page: p.id, message: `Every section on "${p.title}" is hidden.` });
      for (const s of p.sections) if (!types.has(s.type)) out.push({ level: "error", page: p.id, section: s.id, message: `"${p.title}" has a section of a type this forge doesn't know: ${s.type}.` });
    }
    // Links to nowhere: one line for each problem, naming where it is.
    const broken = new Map();
    for (const p of site.pages) for (const s of p.sections) {
      const td = types.get(s.type);
      if (!td || s.hidden) continue;
      const look = (defs, values) => {
        for (const d of defs) {
          const wrong = d.type === "url" ? checkLink(site, p, cleanSetting(d, values?.[d.id])) : "";
          if (!wrong) continue;
          const at = broken.get(wrong) ?? { page: p.id, section: s.id, where: new Set() };
          at.where.add(`${td.name} on "${p.title}"`);
          broken.set(wrong, at);
        }
      };
      look(td.settings, s.settings);
      for (const b of s.blocks ?? []) if (td.blocks?.types?.[b.type]) look(td.blocks.types[b.type].settings, b.settings);
    }
    for (const [wrong, { page, section, where }] of broken) {
      const at = [...where], more = at.length - 3;
      out.push({ level: "warn", page, section, message: `${wrong} (linked from ${at.slice(0, 3).join(", ")}${more > 0 ? ` and ${more} more` : ""}).` });
    }
    return out;
  }

  // -- rendering
  function themeCss(theme) {
    const t = cleanSettings(themeDefs, theme);
    const lines = themeDefs.filter((d) => d.type !== "header").map((d) => {
      const name = "--" + d.id.replace(/_/g, "-");
      let v = t[d.id];
      if (d.type === "image") return `${name}:${v ? cssUrl(v) : "none"}`;
      if (d.type === "text" || d.type === "textarea" || d.type === "url") return `${name}:${cssString(v)}`;
      if (d.type === "select") v = d.options.find((o) => o.value === v)?.css ?? v;
      else if (d.type === "range" || d.type === "number") v = d.id.includes("width") || d.unit === "px" ? `${v}px` : String(v);
      else v = String(v);
      return `${name}:${String(v).replace(/[<>{};]/g, "")}`;
    });
    return `:root{${lines.join(";")}}`;
  }

  function snippetFn(ctxBase) {
    return (name, props = {}) => {
      const fn = snippets[name];
      if (typeof fn !== "function") throw new Error(`fried-forge: no snippet called "${name}"; the forge has ${Object.keys(snippets).join(", ") || "none"}`);
      return toSafe(fn(props, ctxBase));
    };
  }
  const toSafe = (v) => (isSafe(v) ? v : Array.isArray(v) ? safe(v.map(part).join("")) : safe(esc(v ?? "")));

  /** One section's HTML (its wrapper included). `preview` marks it for an editor (`data-forge-section`) and keeps hidden ones, hidden. */
  function renderSection(site, page, section, { preview = false } = {}) {
    const d = types.get(section.type);
    if (!d) return preview ? `<!-- forge: unknown section ${esc(section.type)} -->` : "";
    if (section.hidden && !preview) return "";
    const theme = cleanSettings(themeDefs, site.theme);
    const base = { site, page, theme, html, esc, raw };
    const ctx = {
      ...base, section,
      blocks: (section.blocks ?? []).filter((b) => d.blocks?.types?.[b.type]).map((b) => ({ id: b.id, type: b.type, settings: cleanSettings(d.blocks.types[b.type].settings, b.settings), attrs: preview ? raw(` data-forge-block="${esc(b.id)}" data-forge-name="${esc(d.blocks.types[b.type].name ?? b.type)}"`) : raw("") })),
      snippet: null,
    };
    ctx.snippet = snippetFn(ctx);
    const inner = toSafe(d.render(cleanSettings(d.settings, section.settings), ctx)).text;
    const cls = `forge-section forge-${d.type}${section.hidden ? " forge-hidden" : ""}`;
    const mark = preview ? ` data-forge-section="${esc(section.id)}" data-forge-name="${esc(d.name)}"` : "";
    return `<section id="${esc(section.id)}" class="${cls}"${mark}>${inner}</section>`;
  }

  /** A whole HTML document for one page. `{ preview: true }` is for an editor; without it, the output a visitor gets. */
  function renderPage(site, pageId, { preview = false, extraHead = "" } = {}) {
    const page = site.pages.find((p) => p.id === pageId || p.slug === pageId);
    if (!page) throw new Error(`fried-forge: the site has no page ${pageId}`);
    const used = [...new Set(page.sections.filter((s) => preview || !s.hidden).map((s) => s.type))].filter((t) => types.has(t));
    const css = [BASE_CSS, themeCss(site.theme), opts.css ?? "", ...used.map((t) => types.get(t).css ?? "")].filter(Boolean).join("\n").replace(/<\/style/gi, "<\\/style");
    const body = page.sections.map((s) => renderSection(site, page, s, { preview })).join("\n");
    const title = page.slug === "" ? site.name : `${page.title} | ${site.name}`;
    return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="generator" content="fried-forge">
<style>
${css}
</style>${extraHead}
</head>
<body>
${body}
</body>
</html>
`;
  }

  /** The address of a page from another page, as a relative link (works from any folder the site is served under). */
  function pageHref(fromPage, toSlug) {
    const depth = fromPage && fromPage.slug ? fromPage.slug.split("/").length : 0;
    const up = depth ? "../".repeat(depth) : "./";
    return toSlug ? `${up}${toSlug}/` : up;
  }

  /**
   * The site as files: `index.html` for the home page, `<slug>/index.html`
   * for every other page, `forge/site.json` (the site's data, so an editor
   * can load what is live). Everything here is public, so what is in a hidden
   * section is not in it: site.json only has the ids of a page's hidden
   * sections, and `openPublished` puts them back from an editor's own copy.
   * Returns { files: { path: text }, problems }.
   */
  function exportSite(site) {
    const problems = check(site);
    const files = {};
    for (const p of site.pages) {
      const path = p.slug ? `${p.slug}/index.html` : "index.html";
      if (files[path]) continue;
      files[path] = renderPage(site, p.id);
    }
    files[DATA_FILE] = JSON.stringify({ ...site, pages: site.pages.map((p) => {
      const hidden = p.sections.filter((s) => s.hidden).map((s) => s.id);
      return hidden.length ? { ...p, sections: p.sections.filter((s) => !s.hidden), hidden } : p;
    }) }, null, 2) + "\n";
    return { files, problems };
  }

  /**
   * Opens a published site from its `forge/site.json` (text or data). Hidden
   * sections are never published, so they are put back from `copies`: sites
   * this editor has (its draft, the version it published), first one first.
   * One goes back below the section it was below. Returns { site, missing }:
   * `missing` counts hidden sections no copy has, because someone else hid
   * them in their own editor; tell the person rather than drop them silently.
   */
  function openPublished(data, ...copies) {
    const d = typeof data === "string" ? JSON.parse(data) : data;
    const site = loadSite(d);
    const mine = copies.filter(Boolean).flatMap((c) => c.pages);
    let missing = 0;
    const pages = site.pages.map((page) => {
      const listed = d.pages.find((p) => p?.id === page.id)?.hidden;
      const hidden = new Set(Array.isArray(listed) ? listed : []);
      const sections = page.sections.slice();
      const have = new Set(sections.map((s) => s.id));
      for (const copy of mine.filter((p) => p.id === page.id)) {
        copy.sections.forEach((s, i) => {
          if (have.has(s.id) || !(s.hidden || hidden.has(s.id))) return;
          let at = 0;
          for (let j = i - 1; j >= 0 && !at; j--) at = sections.findIndex((x) => x.id === copy.sections[j].id) + 1;
          sections.splice(at, 0, { ...s, hidden: true });
          have.add(s.id);
        });
      }
      for (const id of hidden) if (!have.has(id)) missing++;
      return { ...page, sections };
    });
    return { site: { ...site, pages }, missing };
  }

  /**
   * What changed between two versions of a site, for a confirm box:
   * { changed, theme, name, pages: [{ id, title, slug, change: "added" | "removed" | "changed", sections: [{ id, name, change }] }] }.
   * `before` may be null (nothing published yet). It lists what a visitor
   * could notice: a change inside a section that was hidden and stays hidden
   * is left out, since nothing of it is published.
   */
  function diffSites(before, after) {
    const out = { changed: false, name: false, theme: [], pages: [] };
    if (!before) {
      out.changed = true;
      out.pages = after.pages.map((p) => ({ id: p.id, title: p.title, slug: p.slug, change: "added", sections: [] }));
      return out;
    }
    if (before.name !== after.name) out.name = true;
    for (const d of themeDefs) if (JSON.stringify(before.theme?.[d.id]) !== JSON.stringify(after.theme?.[d.id])) out.theme.push(d.label ?? d.id);
    const old = new Map(before.pages.map((p) => [p.id, p]));
    for (const p of after.pages) {
      const o = old.get(p.id);
      if (!o) { out.pages.push({ id: p.id, title: p.title, slug: p.slug, change: "added", sections: [] }); continue; }
      old.delete(p.id);
      const secs = [];
      const os = new Map(o.sections.map((s) => [s.id, { s }]));
      const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
      p.sections.forEach((s) => {
        const name = types.get(s.type)?.name ?? s.type;
        const was = os.get(s.id);
        if (!was) return s.hidden ? undefined : secs.push({ id: s.id, name, change: "added" });
        os.delete(s.id);
        if (was.s.hidden && s.hidden) return;
        if (was.s.hidden !== s.hidden) secs.push({ id: s.id, name, change: s.hidden ? "hidden" : "shown" });
        else if (!same(was.s.settings, s.settings) || !same(was.s.blocks, s.blocks)) secs.push({ id: s.id, name, change: "edited" });
      });
      for (const { s } of os.values()) if (!s.hidden) secs.push({ id: s.id, name: types.get(s.type)?.name ?? s.type, change: "removed" });
      const seen = (list, s) => list.some((x) => x.id === s.id && !x.hidden);
      const order = (list) => list.filter((s) => seen(p.sections, s) && seen(o.sections, s)).map((s) => s.id).join();
      const moved = order(o.sections) !== order(p.sections);
      if (secs.length || moved || o.title !== p.title || o.slug !== p.slug) {
        out.pages.push({ id: p.id, title: p.title, slug: p.slug, change: "changed", moved, renamed: o.title !== p.title || o.slug !== p.slug, sections: secs });
      }
    }
    for (const o of old.values()) out.pages.push({ id: o.id, title: o.title, slug: o.slug, change: "removed", sections: [] });
    out.changed = out.name || out.theme.length > 0 || out.pages.length > 0;
    return out;
  }

  /** A short commit message from a diff. */
  function describeChanges(diff) {
    if (!diff.changed) return "No changes";
    const parts = diff.pages.map((p) => `${p.change === "changed" ? "edit" : p.change === "added" ? "add" : "remove"} ${p.slug ? "/" + p.slug : "home"}`);
    if (diff.theme.length) parts.push("theme");
    if (diff.name) parts.push("site name");
    return "Publish: " + parts.join(", ");
  }

  /**
   * Publishes `site`: checks it, works out what changed since `published`
   * (null for the first time), turns it into files and calls
   * `commit({ files, message, deleted, base })`, which puts them in a Git
   * repo (a builder such as Netlify then takes it live). `base` is the mark
   * (`publishedMark`) of the forge/site.json this editor started from, null
   * when it knows of none: a commit function refuses when another is there.
   * Each publish returns its `base`: keep it and pass it to the next one
   * (without it, it is worked out from `published`).
   * Refuses, with { ok: false, reason }, when the check finds an error
   * ("problems"), nothing changed ("unchanged", unless `force`), or someone
   * else published since ("stale", with a `message` to show). `deleted` lists
   * the page files of pages no longer in the site.
   * Returns { ok: true, commit, diff, files, message, deleted, base }.
   */
  /** @param {any} site @param {any} published @param {{ commit?: Function, message?: string, force?: boolean, base?: string | null }} [o] */
  async function publish(site, published, o = {}) {
    const { commit, message, force = false, base = published ? publishedMark(exportSite(published).files[DATA_FILE]) : null } = o;
    if (typeof commit !== "function") throw new Error("fried-forge: publish needs a commit({ files, message, deleted, base }) function");
    const problems = check(site).filter((p) => p.level === "error");
    if (problems.length) return { ok: false, reason: "problems", problems };
    const diff = diffSites(published, site);
    if (!diff.changed && !force) return { ok: false, reason: "unchanged", diff };
    const { files } = exportSite(site);
    const now = new Set(Object.keys(files));
    const deleted = published ? [...new Set(published.pages.map((p) => (p.slug ? `${p.slug}/index.html` : "index.html")))].filter((f) => !now.has(f)) : [];
    const msg = (message && String(message).trim()) || describeChanges(diff);
    let result;
    try { result = await commit({ files, message: msg, deleted, base }); } catch (e) {
      if (e?.code === "stale") return { ok: false, reason: "stale", message: String(e.message).replace(/^fried-forge: /, ""), diff };
      throw e;
    }
    return { ok: true, commit: result, diff, files, message: msg, deleted, base: publishedMark(files[DATA_FILE]) };
  }

  return {
    sectionTypes: () => [...types.values()].map((d) => ({ type: d.type, name: d.name, description: d.description ?? "", settings: d.settings, blocks: d.blocks ?? null })),
    sectionType: typeOf,
    themeSettings: themeDefs,
    newSection, newPage, newSite, newBlock, loadSite,
    addSection, removeSection, moveSection, duplicateSection, setHidden, setSetting,
    addBlock, removeBlock, moveBlock, setBlockSetting,
    putPage, removePage, setPageInfo, setTheme,
    check, checkLink, renderSection, renderPage, pageHref, exportSite, openPublished, diffSites, describeChanges, publish,
  };
}

// ---------------------------------------------------------------- commits

// A short, stable hash of text (FNV-1a, 32 bits, as 8 hex digits): a
// stand-in commit id for memoryCommit, not a Git object id.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// Where a published site keeps its data, for an editor to open it from.
const DATA_FILE = "forge/site.json";

/**
 * A short mark of a published `forge/site.json` (its text): two editors that
 * hold the same mark started from the same published version.
 */
export function publishedMark(text) { return `${text.length.toString(36)}-${hash(text)}`; }

// Refuses a commit made from an older version than the one that is there.
// `there` is the text of forge/site.json in the repo, null when it has none;
// `base` is left out by a caller that doesn't want the check.
function refuseStale(base, there) {
  if (base === undefined || base === (there == null ? null : publishedMark(there))) return;
  const why = there == null ? "The version this editor started from isn't in the site's repo any more."
    : base === null ? "This site has already been published from somewhere else."
      : "Someone else, or another tab of yours, has published since this editor last saw the live site.";
  const e = new Error(`fried-forge: ${why} Nothing was published now: the live site is as it was, and your changes are still in your draft.`);
  throw Object.assign(e, { code: "stale" });
}

/**
 * A commit function that keeps commits in memory, for tests and an editor
 * that only pretends to publish: `commit.log` holds { id, message, files,
 * deleted, at }, and `commit.files` the repo as it would stand (`files`
 * says what is in it to begin with). Refuses a stale `base`, as
 * `gitHubCommit` does. Nothing leaves the page.
 */
/** @param {{ now?: () => string, files?: Record<string, string> }} [o] */
export function memoryCommit({ now = () => new Date().toISOString(), files: start = {} } = {}) {
  const log = [];
  const files = { ...start };
  /** @param {{ files: Record<string, string>, message: string, deleted?: string[], base?: string | null }} change */
  const commit = async ({ files: changed, message, deleted = [], base }) => {
    refuseStale(base, files[DATA_FILE] ?? null);
    for (const [p, t] of Object.entries(changed)) files[p] = t;
    for (const p of deleted) delete files[p];
    const id = hash(message + "\n" + (log[log.length - 1]?.id ?? "") + "\n" + Object.keys(changed).sort().map((p) => p + "\n" + changed[p]).join("\n"));
    const entry = { id, message, files: Object.keys(changed).sort(), deleted: deleted.slice(), at: now() };
    log.push(entry);
    return entry;
  };
  commit.log = log;
  commit.files = files;
  return commit;
}

/**
 * A commit function for a GitHub repo, through its REST API: one commit on
 * `branch` with every file given (and `deleted` removed), on top of what is
 * there. Runs wherever `fetch` does, but the token must never be in a page
 * visitors or editors can read: use it on a small server (or a Netlify
 * function) that the editor calls. { owner, repo, branch, token, fetch?, api?, author? }.
 * Returns { id, url, message }.
 *
 * With a `base` (publish gives one) it first compares the branch's own
 * forge/site.json with the version the editor started from, and refuses with
 * an error whose `code` is "stale" when someone else published in between. A
 * server in the middle should pass that on, so the editor can say so. When
 * the branch moves while it works, it looks again (three times at most).
 */
/** @param {{ owner?: string, repo?: string, branch?: string, token?: string, fetch?: Function, api?: string, author?: object }} [o] */
export function gitHubCommit(o = {}) {
  const { owner, repo, branch = "main", token, fetch: f = globalThis.fetch, api = "https://api.github.com", author } = o;
  if (!owner || !repo || !token) throw new Error("fried-forge: gitHubCommit needs owner, repo and token");
  const base = `${api}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const call = async (method, path, body, text = false) => {
    const res = await f(base + path, {
      method, headers: { Authorization: `Bearer ${token}`, Accept: text ? "application/vnd.github.raw+json" : "application/vnd.github+json", "Content-Type": "application/json", "X-GitHub-Api-Version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw Object.assign(new Error(`fried-forge: GitHub ${method} ${path} answered ${res.status}`), { status: res.status });
    return text ? res.text() : res.json();
  };
  /** @param {{ files: Record<string, string>, message: string, deleted?: string[], base?: string | null }} change */
  const once = async ({ files, message, deleted = [], base: from }) => {
    const ref = await call("GET", `/git/ref/heads/${encodeURIComponent(branch)}`);
    const parent = ref.object.sha;
    const head = await call("GET", `/git/commits/${parent}`);
    // Looks a file up in the head's tree, a folder at a time.
    const folders = new Map();
    const folder = (sha) => { if (!folders.has(sha)) folders.set(sha, call("GET", `/git/trees/${sha}`).then((t) => t.tree ?? [])); return folders.get(sha); };
    const find = async (path) => {
      const parts = path.split("/");
      let sha = head.tree.sha;
      for (let i = 0; i < parts.length; i++) {
        const e = (await folder(sha)).find((x) => x.path === parts[i] && (x.type === "tree") === (i < parts.length - 1));
        if (!e) return null;
        sha = e.sha;
      }
      return sha;
    };
    if (from !== undefined) {
      const sha = await find(DATA_FILE);
      refuseStale(from, sha ? await call("GET", `/git/blobs/${sha}`, undefined, true) : null);
    }
    // GitHub refuses to delete a file that isn't there, so only ask for those that are.
    const gone = [];
    for (const path of deleted) if (await find(path)) gone.push(path);
    const tree = [
      ...Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })),
      ...gone.map((path) => ({ path, mode: "100644", type: "blob", sha: null })),
    ];
    const t = await call("POST", "/git/trees", { base_tree: head.tree.sha, tree });
    const c = await call("POST", "/git/commits", { message, tree: t.sha, parents: [parent], ...(author ? { author } : {}) });
    await call("PATCH", `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: c.sha });
    return { id: c.sha, url: c.html_url, message };
  };
  return async (change) => {
    for (let tries = 1; ; tries++) {
      try { return await once(change); } catch (e) {
        // 422 on the branch: a commit landed while this one was made. Look again, stale check and all.
        if (e.status !== 422 || !/PATCH/.test(e.message) || tries >= 3) throw e;
      }
    }
  };
}
