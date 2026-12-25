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
export function slugify(text, longest = 80) {
  return String(text ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .split("/").map((p) => p.replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, longest).replace(/-+$/, "")).filter(Boolean).slice(0, 8).join("/");
}

/**
 * How well one colour reads on another (`#rrggbb` both): 1 (not at all) to
 * 21 (black on white). Text needs 4.5.
 */
export function contrast(a, b) {
  const light = (c) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(safeColour(c).slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = light(a), y = light(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// ----------------------------------------------------------- settings

/**
 * The kinds of setting a section, block or theme can have. A `header` holds
 * no value: it is a heading an editor shows between groups of settings
 * (`{ type: "header", label }`, no id needed). Any setting may carry `info`,
 * a line of help an editor shows under it. A `colour` that is the text on
 * another one says so with `on` (that setting's id, or a list of them):
 * `check` then warns when it can't be read.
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
  for (const d of defs ?? []) if (d.type !== "header") out[d.id] = cleanSetting(d, values && Object.hasOwn(values, d.id) ? values[d.id] : undefined);
  return out;
}

const warned = new Set();
function warnOnce(text) { if (!warned.has(text)) { warned.add(text); console.warn(`fried-forge: ${text}`); } }

// Checks a list of settings and gives it back with every label filled in.
function checkDefs(defs, where) {
  if (defs == null) return [];
  if (!Array.isArray(defs)) throw new Error(`fried-forge: ${where}: settings is a list, [{ id, type, label, default }, ...]`);
  const ids = new Set();
  for (const d of defs) {
    if (d && d.type === "header") {
      if (typeof d.label !== "string" || !d.label) throw new Error(`fried-forge: ${where}: a header needs a label`);
      continue;
    }
    if (!d || typeof d.id !== "string" || !/^[a-z][\w-]*$/i.test(d.id)) throw new Error(`fried-forge: ${where}: a setting needs an id of letters, digits, _ or - (got ${JSON.stringify(d?.id)})`);
    if (ids.has(d.id)) throw new Error(`fried-forge: ${where}: two settings are called "${d.id}"`);
    ids.add(d.id);
    if (!SETTING_TYPES.includes(d.type)) throw new Error(`fried-forge: ${where}: setting "${d.id}" has type ${JSON.stringify(d.type)}; use one of ${SETTING_TYPES.join(", ")}`);
    if (d.type === "select") {
      if (!Array.isArray(d.options) || !d.options.length) throw new Error(`fried-forge: ${where}: select "${d.id}" needs options [{ value, label }]`);
      for (const o of d.options) if (o?.value === undefined) throw new Error(`fried-forge: ${where}: select "${d.id}" has the option ${JSON.stringify(o)}; write { value, label }`);
    }
    if (d.type === "range" && (d.min == null || d.max == null)) warnOnce(`${where}: range "${d.id}" needs min and max, or an editor can't draw its slider`);
    if (d.default !== undefined && d.default !== "" && defaultOf(d) !== d.default && String(defaultOf(d)) !== String(d.default)) warnOnce(`${where}: the default of "${d.id}", ${JSON.stringify(d.default)?.slice(0, 60)}, isn't a ${d.type} it can hold, so ${JSON.stringify(defaultOf(d)).slice(0, 60)} is used`);
  }
  for (const d of defs) for (const on of [d.on ?? []].flat()) {
    if (!defs.some((x) => x.id === on && x.type === "colour")) throw new Error(`fried-forge: ${where}: "${d.id}" is on "${on}", which isn't a colour setting here`);
  }
  return defs.map((d) => (d.label ? d : { ...d, label: d.id }));
}
// A name that no setting has: most likely misspelt, and it would vanish without a word.
function warnUnknown(defs, values, where) {
  const ids = (defs ?? []).filter((d) => d.type !== "header").map((d) => d.id);
  for (const k of Object.keys(values ?? {})) if (!ids.includes(k)) warnOnce(`${where} has no setting "${k}", so it is left out; it has ${ids.join(", ") || "none"}`);
}

// ------------------------------------------------------------ sections

/**
 * Checks and returns a section type:
 *   { type, name, description?, settings: [...], blocks?: { types: { kind: { name, settings } }, max }, preset?: { settings, blocks: [{ type, settings }] },
 *     shared?: true, css?: "...", render(settings, ctx) }
 * `render` returns `html` (or a string, which is escaped): settings come
 * cleaned; `ctx` is { blocks, snippet(name, props), href(link), site, page, section, theme, html, esc, raw }.
 * Each block in `ctx.blocks` is { id, type, settings, attrs } with its settings cleaned.
 * A link to a page of the site (`/about/`, from a `url` setting or through
 * `ctx.href`) comes out relative, so the site works in a folder too.
 * `shared` is for a header or footer: `putPage` keeps it the same on the pages where it is.
 */
export function defineSection(def) {
  if (!def || typeof def.type !== "string" || !/^[a-z][\w-]*$/.test(def.type)) throw new Error(`fried-forge: a section needs a type of lower-case letters, digits, _ or - (got ${JSON.stringify(def?.type)})`);
  const where = `section "${def.type}"`;
  if (typeof def.render !== "function") throw new Error(`fried-forge: ${where} needs render(settings, ctx)`);
  const settings = checkDefs(def.settings, where);
  let blocks = def.blocks;
  if (blocks) {
    if (!blocks.types || typeof blocks.types !== "object") throw new Error(`fried-forge: ${where}: blocks is { types: { kind: { name, settings } }, max }`);
    const kinds = Object.entries(blocks.types).map(([k, b]) => [k, { ...b, name: b?.name ?? k, settings: checkDefs(b?.settings, `${where} block "${k}"`) }]);
    blocks = { ...blocks, types: Object.fromEntries(kinds) };
  }
  warnUnknown(settings, def.preset?.settings, `${where}: preset`);
  for (const b of def.preset?.blocks ?? []) {
    const kind = kindOf({ blocks }, b?.type);
    if (!kind) throw new Error(`fried-forge: ${where}: its preset has a block of the kind ${JSON.stringify(b?.type)}; it has ${Object.keys(blocks?.types ?? {}).join(", ") || "none"}`);
    warnUnknown(kind.settings, b.settings, `${where}: preset block "${b.type}"`);
  }
  return { ...def, name: def.name ?? def.type, settings, blocks };
}
// A section type's block kind. Only its own: "constructor" is on every object.
const kindOf = (d, kind) => (d?.blocks?.types && Object.hasOwn(d.blocks.types, kind) ? d.blocks.types[kind] : undefined);

// ------------------------------------------------------------- ids

let idCount = 0;
function newId(prefix) {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${(++idCount).toString(36)}${r}`;
}

// ---------------------------------------------------------------- forge

const BASE_CSS = `*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--font-body);color:var(--colour-text);background:var(--colour-background);line-height:1.55;overflow-wrap:break-word}
img{max-width:100%;height:auto;display:block}
a{color:var(--colour-accent)}
h1,h2,h3{font-family:var(--font-heading);line-height:1.15;margin:0 0 .5em}
p{margin:0 0 1em}
.forge-wrap{width:100%;max-width:var(--page-width);margin:0 auto;padding:0 clamp(14px,4vw,32px)}
.forge-hidden{display:none!important}`;

const DEFAULT_THEME = [
  { id: "colour_text", type: "colour", label: "Text", default: "#1d1a16", on: "colour_background" },
  { id: "colour_background", type: "colour", label: "Background", default: "#f6f2ea" },
  { id: "colour_accent", type: "colour", label: "Accent", default: "#b4441f", on: "colour_background" },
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
    const d = defineSection(s);
    if (types.has(d.type)) throw new Error(`fried-forge: two sections are called "${d.type}"`);
    types.set(d.type, d);
  }
  const snippets = { ...(opts.snippets ?? {}) };
  const themeDefs = checkDefs(opts.themeSettings ?? DEFAULT_THEME, "theme");
  const lang = opts.lang ?? "en";

  const typeOf = (type) => {
    const d = types.get(type);
    if (!d) throw new Error(`fried-forge: no section called "${type}"; the forge has ${[...types.keys()].join(", ") || "none"}`);
    return d;
  };
  const blockDef = (type, kind) => {
    const d = typeOf(type), b = kindOf(d, kind);
    if (!b) throw new Error(`fried-forge: section "${type}" has no block called "${kind}"; it has ${Object.keys(d.blocks?.types ?? {}).join(", ") || "none"}`);
    return b;
  };
  const settingOf = (defs, key, where) => {
    const def = defs.find((d) => d.id === key && d.type !== "header");
    if (!def) throw new Error(`fried-forge: ${where} has no setting "${key}"; it has ${defs.filter((d) => d.type !== "header").map((d) => d.id).join(", ") || "none"}`);
    return def;
  };

  // -- making things
  function newBlock(sectionType, kind, settings) {
    const def = blockDef(sectionType, kind);
    warnUnknown(def.settings, settings, `block "${kind}" of section "${sectionType}"`);
    return { id: newId("b"), type: kind, settings: cleanSettings(def.settings, settings) };
  }
  function newSection(type, settings, list) {
    const d = typeOf(type);
    warnUnknown(d.settings, settings, `section "${type}"`);
    const blocks = (list ?? d.preset?.blocks ?? []).map((b) => newBlock(type, b.type, b.settings));
    return { id: newId("s"), type, hidden: false, settings: cleanSettings(d.settings, { ...(d.preset?.settings ?? {}), ...(settings ?? {}) }), blocks };
  }
  // Only an address that is empty on purpose means the home page. A title or
  // address with no letters a-z or digits in it ("О нас", "会社") gets one
  // made from the page's id, so it can't become a second home page.
  const addressFor = (text, id, longest) => (text === "" ? "" : slugify(text, longest) || "page-" + id.replace(/^p-/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  const cleanLine = (text, max) => String(text ?? "").replace(/\s+/g, " ").slice(0, max);
  /** @param {{ title?: string, slug?: string, description?: string, sections?: any[] }} [o] */
  function newPage(o = {}) {
    const { title = "New page", slug, description, sections = [] } = o;
    const id = newId("p");
    return {
      id, title: String(title).slice(0, 120), slug: slug === undefined ? addressFor(String(title) || "page", id) : addressFor(String(slug ?? ""), id),
      description: cleanLine(description, 300),
      sections: sections.map((s) => (typeof s === "string" ? newSection(s) : newSection(s.type, s.settings, s.blocks))),
    };
  }
  // The address the site will have, always ending in /; "" when it isn't one.
  function siteUrl(value) {
    let v = String(value ?? "").trim();
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:]|$)/i.test(v)) v = "https://" + v;
    try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname.replace(/\/*$/, "/") : ""; } catch { return ""; }
  }
  const siteInfo = (o) => ({ url: siteUrl(o.url), icon: cleanValue({ type: "image" }, o.icon), picture: cleanValue({ type: "image" }, o.picture) });
  /** @param {{ name?: string, url?: string, icon?: string, picture?: string, pages?: any[], theme?: object }} [o] */
  function newSite(o = {}) {
    const { name = "My site", pages = [], theme } = o;
    const ps = pages.map((p) => (p.id && Array.isArray(p.sections) && p.sections.every((s) => typeof s === "object" && s.id) ? p : newPage(p)));
    warnUnknown(themeDefs, theme, "the theme");
    return ps.reduce(putPage, { forge: 1, name: String(name).slice(0, 120), ...siteInfo(o), theme: cleanSettings(themeDefs, theme), pages: [] });
  }

  // -- reading a site (from JSON) back in, cleaned
  function readData(data) {
    let d = data;
    if (typeof data === "string") try { d = JSON.parse(data); } catch { throw new Error("fried-forge: this isn't a site: it isn't JSON"); }
    if (!d || !Array.isArray(d.pages)) throw new Error("fried-forge: this isn't a site: loadSite needs { pages: [...] }");
    return d;
  }
  function loadSite(data) {
    const d = readData(data);
    const seen = new Set();
    const id = (v, p) => { let x = typeof v === "string" && /^[\w-]{1,40}$/.test(v) && !seen.has(v) ? v : newId(p); seen.add(x); return x; };
    const list = (v) => (Array.isArray(v) ? v : []);
    const words = (v, or) => (typeof v === "string" || typeof v === "number" ? String(v) : or).slice(0, 120);
    let home = false;
    const address = (p, pid) => {
      const slug = addressFor(typeof p.slug === "string" ? p.slug : home ? "?" : "", pid, 1000);        // (as it was saved, however long: links lead to it)
      if (slug !== "") return slug;
      if (home) return addressFor("?", pid); // a second home page can't be published or reached
      home = true;
      return "";
    };
    return {
      forge: 1, name: words(d.name, "My site"), ...siteInfo(d), theme: cleanSettings(themeDefs, d.theme),
      pages: d.pages.filter((p) => p && typeof p === "object").map((p) => ({ p, pid: id(p.id, "p") })).map(({ p, pid }) => ({
        id: pid, title: words(p.title, "Page"), slug: address(p, pid), description: typeof p.description === "string" ? cleanLine(p.description, 300) : "",
        sections: list(p.sections).filter((s) => types.has(s?.type)).map((s) => {
          const td = types.get(s.type);
          return {
            id: id(s.id, "s"), type: s.type, hidden: !!s.hidden, settings: cleanSettings(td.settings, s.settings),
            blocks: list(s.blocks).filter((b) => kindOf(td, b?.type)).slice(0, td.blocks?.max ?? Infinity)
              .map((b) => ({ id: id(b.id, "b"), type: b.type, settings: cleanSettings(kindOf(td, b.type).settings, b.settings) })),
          };
        }),
      })),
    };
  }

  // -- edits: each returns a new page (or site), the old left as it was. One
  // that changes nothing returns the very same one, so an editor needn't
  // keep an Undo step for it.
  const findSection = (page, sid) => {
    const i = page.sections.findIndex((s) => s.id === sid);
    if (i < 0) throw new Error(`fried-forge: page "${page.title}" has no section ${sid}`);
    return i;
  };
  const withSection = (page, sid, fn) => {
    const i = findSection(page, sid), next = fn(page.sections[i]);
    if (next === page.sections[i]) return page;
    const sections = page.sections.slice();
    sections[i] = next;
    return { ...page, sections };
  };
  const clampAt = (at, len) => (at == null ? len : Math.max(0, Math.min(len, Math.trunc(at))));

  function addSection(page, type, at, settings, blocks) {
    const sections = page.sections.slice();
    sections.splice(clampAt(at, sections.length), 0, newSection(type, settings, blocks));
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
    return withSection(page, sid, (s) => (s.hidden === !!hidden ? s : { ...s, hidden: !!hidden }));
  }
  function setSetting(page, sid, key, value) {
    return withSection(page, sid, (s) => {
      const v = cleanSetting(settingOf(typeOf(s.type).settings, key, `section "${s.type}"`), value);
      return s.settings[key] === v ? s : { ...s, settings: { ...s.settings, [key]: v } };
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
  function duplicateBlock(page, sid, bid) {
    return withSection(page, sid, (s) => {
      const i = findBlock(s, bid), b = s.blocks[i], max = typeOf(s.type).blocks?.max ?? Infinity;
      if (s.blocks.length >= max) throw new Error(`fried-forge: section "${s.type}" takes at most ${max} blocks`);
      const blocks = s.blocks.slice();
      blocks.splice(i + 1, 0, { ...b, id: newId("b"), settings: { ...b.settings } });
      return { ...s, blocks };
    });
  }
  function setBlockSetting(page, sid, bid, key, value) {
    return withSection(page, sid, (s) => {
      const i = findBlock(s, bid), b = s.blocks[i], v = cleanSetting(settingOf(blockDef(s.type, b.type).settings, key, `block "${b.type}"`), value);
      if (b.settings[key] === v) return s;
      const blocks = s.blocks.slice();
      blocks[i] = { ...b, settings: { ...b.settings, [key]: v } };
      return { ...s, blocks };
    });
  }

  // -- pages within a site
  /**
   * Puts a page in a site: over the one with its id, or at the end. A
   * `shared` section (a header, a footer) that is the same on several pages
   * stays the same: a change to one goes to those (see sharedWith), and one
   * that is new on a page starts as the others are. One that was made
   * different keeps its own words, and so does a hidden one: what is typed in
   * it doesn't turn up on another page.
   */
  function putPage(site, page) {
    if (!page || !Array.isArray(page.sections)) throw new Error("fried-forge: putPage(site, page) needs a page, such as newPage() gives");
    const i = site.pages.findIndex((p) => p.id === page.id), old = site.pages[i];
    if (old === page) return site;
    const like = (s, from) => ({ ...s, settings: from.settings, blocks: from.blocks.map((b, j) => ({ ...b, id: s.blocks[j]?.id ?? newId("b") })) });
    const changed = [];
    const sections = page.sections.map((s) => {
      if (!types.get(s.type)?.shared) return s;
      const was = old?.sections.find((x) => x.id === s.id);
      if (was) { if (!s.hidden && (was.settings !== s.settings || was.blocks !== s.blocks)) changed.push({ was, now: s }); return s; }
      const others = site.pages.flatMap((p) => p.sections.filter((x) => x.type === s.type && x.id !== s.id));
      return others.length ? like(s, others.find((x) => !x.hidden) || others[0]) : s;
    });
    const pages = site.pages.slice(), mine = { ...page, sections };
    if (i < 0) pages.push(mine); else pages[i] = mine;
    if (!changed.length) return { ...site, pages };
    const lead = (s) => changed.find((c) => alike(c.was, s));
    return { ...site, pages: pages.map((p) => (p !== mine && p.sections.some(lead) ? { ...p, sections: p.sections.map((s) => { const c = lead(s); return c ? like(s, c.now) : s; }) } : p)) };
  }
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  // The same section on two pages: one type, the same settings and blocks.
  const alike = (a, b) => a.type === b.type && same(a.settings, b.settings) && same(a.blocks.map((x) => [x.type, x.settings]), b.blocks.map((x) => [x.type, x.settings]));
  /** The other pages a change to this `shared` section goes to as well. */
  function sharedWith(site, sid) {
    const own = site.pages.find((p) => p.sections.some((s) => s.id === sid)), s = own?.sections.find((x) => x.id === sid);
    return s && !s.hidden && types.get(s.type)?.shared ? site.pages.filter((p) => p !== own && p.sections.some((x) => alike(s, x))) : [];
  }
  function removePage(site, pid) { return { ...site, pages: site.pages.filter((p) => p.id !== pid) }; }
  /**
   * A page's title, address and description (the line under its name in
   * search results and shared links). An address that comes out empty (cleared, or
   * with no letters a-z or digits in it) is not taken: the page keeps the one
   * it has, since an empty address is the home page's and a site has one.
   */
  /** @param {any} page @param {{ title?: string, slug?: string, description?: string }} [info] */
  function setPageInfo(page, info = {}) {
    const { title, slug, description } = info;
    const next = { ...page, ...(title !== undefined ? { title: String(title).slice(0, 120) } : {}), ...(slug !== undefined ? { slug: slugify(slug) || page.slug } : {}), ...(description !== undefined ? { description: cleanLine(description, 300) } : {}) };
    return next.title === page.title && next.slug === page.slug && next.description === page.description ? page : next;
  }
  /** Gives a page another address, and changes every link to it on the site along. Returns the site. */
  function setPageAddress(site, pid, slug) {
    const page = site.pages.find((p) => p.id === pid);
    if (!page) throw new Error(`fried-forge: the site has no page ${pid}`);
    const moved = setPageInfo(page, { slug });
    if (moved === page) return site;
    const relink = (p, defs, values) => {
      let out = values;
      for (const d of defs) {
        const at = d.type === "url" ? sitePath(p, values[d.id]) : null;
        if (at && at.path === page.slug && !/^[#?]/.test(values[d.id])) out = { ...out, [d.id]: `/${moved.slug}${moved.slug ? "/" : ""}${at.rest}` };
      }
      return out;
    };
    return { ...site, pages: site.pages.map((p) => ({ ...(p === page ? moved : p), sections: p.sections.map((s) => {
      const td = types.get(s.type);
      if (!td) return s;
      const settings = relink(p, td.settings, s.settings);
      const blocks = s.blocks.map((b) => { const v = kindOf(td, b.type) ? relink(p, kindOf(td, b.type).settings, b.settings) : b.settings; return v === b.settings ? b : { ...b, settings: v }; });
      return settings === s.settings && blocks.every((b, i) => b === s.blocks[i]) ? s : { ...s, settings, blocks };
    }) })) };
  }
  /**
   * The site's name, its address once it is live (`url`: shared links need it
   * for their picture), its icon in a browser tab, and the picture a shared
   * link shows.
   */
  /** @param {any} site @param {{ name?: string, url?: string, icon?: string, picture?: string }} [info] */
  function setSiteInfo(site, info = {}) {
    const next = { ...site, ...siteInfo({ ...site, ...info }), ...(info.name !== undefined ? { name: String(info.name).slice(0, 120) } : {}) };
    return ["name", "url", "icon", "picture"].every((k) => next[k] === site[k]) ? site : next;
  }
  function setTheme(site, key, value) {
    const v = cleanSetting(settingOf(themeDefs, key, "the theme"), value);
    return site.theme[key] === v ? site : { ...site, theme: { ...site.theme, [key]: v } };
  }

  // Where a link on `page` leads within the site: { path: "our-story", rest: "#top" }, or null when it leaves the site.
  function sitePath(page, url) {
    const v = String(url ?? "").trim();
    if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return null;
    try {
      const u = new URL(v, `https://site.invalid/${page.slug ? page.slug + "/" : ""}`);
      return u.host === "site.invalid" ? { path: decodeURIComponent(u.pathname).replace(/(^|\/)index\.html$/, "$1").replace(/^\/+|\/+$/g, ""), rest: u.search + u.hash } : null;
    } catch { return null; }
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
    const at = sitePath(page, v);
    if (!at) return `"${v}" isn't an address.`;
    const { path } = at;
    if (site.pages.some((p) => p.slug === path) || /\.[a-z0-9]{2,5}$/i.test(path)) return "";
    return `No page has the address /${path}/`;
  }

  // Colours that are text on another one (`on`) and can't be read there.
  function unreadable(defs, values) {
    const v = cleanSettings(defs, values), out = [];
    for (const d of defs) for (const on of [d.on ?? []].flat()) {
      const c = contrast(v[d.id], v[on]);
      if (c < 4.5) out.push(`${d.label} (${v[d.id]}) is hard to read on ${defs.find((x) => x.id === on).label} (${v[on]})`);
    }
    return out;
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
      if (p.slug.split("/")[0] === "forge") out.push({ level: "error", page: p.id, message: `"${p.title}" can't use the address /${p.slug}: forge/ holds the site's own data.` });
      if (!p.title.trim()) out.push({ level: "warn", page: p.id, message: `The page at /${p.slug} has no title.` });
      if (!p.sections.length) out.push({ level: "warn", page: p.id, message: `"${p.title}" has no sections.` });
      else if (p.sections.every((s) => s.hidden)) out.push({ level: "warn", page: p.id, message: `Every section on "${p.title}" is hidden.` });
      for (const s of p.sections) if (!types.has(s.type)) out.push({ level: "error", page: p.id, section: s.id, message: `"${p.title}" has a section of a type this forge doesn't know: ${s.type}.` });
    }
    if (site.picture && !site.url && !/^https?:/i.test(site.picture)) out.push({ level: "warn", message: "Shared links show no picture until the site's address is filled in." });
    // Links to nowhere and colours that can't be read: one line for each problem, naming where it is.
    const broken = new Map();
    for (const wrong of unreadable(themeDefs, site.theme)) out.push({ level: "warn", message: `Theme: ${wrong}` });
    for (const p of site.pages) for (const s of p.sections) {
      const td = types.get(s.type);
      if (!td || s.hidden) continue;
      const add = (wrong, how) => {
        const at = broken.get(wrong) ?? { page: p.id, section: s.id, how, where: new Set() };
        at.where.add(`${td.name} on "${p.title}"`);
        broken.set(wrong, at);
      };
      const look = (defs, values) => {
        for (const d of defs) {
          const wrong = d.type === "url" ? checkLink(site, p, cleanSetting(d, values?.[d.id])) : "";
          if (wrong) add(wrong, "linked from ");
        }
        for (const wrong of unreadable(defs, values)) add(wrong, "");
      };
      look(td.settings, s.settings);
      for (const b of s.blocks ?? []) if (kindOf(td, b.type)) look(kindOf(td, b.type).settings, b.settings);
    }
    for (const [wrong, { page, section, how, where }] of broken) {
      const at = [...where], more = at.length - 3;
      out.push({ level: "warn", page, section, message: `${wrong} (${how}${at.slice(0, 3).join(", ")}${more > 0 ? ` and ${more} more` : ""}).` });
    }
    return out;
  }

  // -- rendering
  function themeCss(theme) {
    const t = theme;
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

  const toSafe = (v) => (isSafe(v) ? v : Array.isArray(v) ? safe(v.map(part).join("")) : safe(esc(v ?? "")));

  // How the pages' own links and pictures are written: `root` is set for the
  // one page that can be shown at any address (404.html), `picture` turns a
  // picture kept in the site's data into the address of its file.
  /** @param {any} site @param {any} page @param {any} o */
  function writer(site, page, o) {
    const { root = "", picture } = o;
    const to = (slug) => (root ? root + (slug ? slug + "/" : "") : pageHref(page, slug));
    const href = (link) => {
      const v = safeUrl(link);
      const at = v.startsWith("/") ? sitePath(page, v) : null;
      return at && (at.path === "" || site.pages.some((p) => p.slug === at.path)) ? to(at.path) + at.rest : v;
    };
    const image = (src) => { const file = src && picture ? picture(src) : ""; return file ? (root || "../".repeat(page.slug ? page.slug.split("/").length : 0)) + file : src; };
    const settings = (defs, values) => {
      const out = cleanSettings(defs, values);
      for (const d of defs) { if (d.type === "url") out[d.id] = href(out[d.id]); else if (d.type === "image") out[d.id] = image(out[d.id]); }
      return out;
    };
    return { href, image, settings };
  }

  /**
   * One section's HTML (its wrapper included). `preview` marks it for an
   * editor (`data-forge-section`), keeps hidden ones, hidden, and shows an
   * error in a section's render function in its place instead of throwing it.
   */
  /** @param {any} site @param {any} page @param {any} section @param {any} [o] */
  function renderSection(site, page, section, o = {}) {
    const { preview = false } = o;
    const d = types.get(section.type);
    if (!d) return preview ? `<!-- forge: unknown section ${esc(section.type)} -->` : "";
    if (section.hidden && !preview) return "";
    const w = writer(site, page, o);
    const ctx = {
      site, page, theme: w.settings(themeDefs, site.theme), html, esc, raw, section, href: w.href,
      blocks: (section.blocks ?? []).filter((b) => kindOf(d, b.type)).map((b) => ({ id: b.id, type: b.type, settings: w.settings(kindOf(d, b.type).settings, b.settings), attrs: preview ? raw(` data-forge-block="${esc(b.id)}" data-forge-name="${esc(kindOf(d, b.type).name)}"`) : raw("") })),
      snippet: (name, props = {}) => {
        if (!Object.hasOwn(snippets, name) || typeof snippets[name] !== "function") throw new Error(`no snippet called "${name}"; the forge has ${Object.keys(snippets).join(", ") || "none"}`);
        return toSafe(snippets[name](props, ctx));
      },
    };
    let inner;
    try {
      const out = d.render(w.settings(d.settings, section.settings), ctx);
      if (typeof out?.then === "function") throw new Error("render can't be async: it returns html`...` right away");
      if (typeof out === "string" && /<\w/.test(out)) warnOnce(`section "${d.type}": render returned plain text with tags in it, which is shown as text; return html\`...\``);
      inner = toSafe(out).text;
    } catch (e) {
      const why = `section "${d.type}" on page "${page.title}": ${String(e?.message ?? e).replace(/^fried-forge: /, "")}`;
      if (!preview) throw new Error(`fried-forge: ${why}`, { cause: e });
      inner = html`<p style="margin:0;padding:14px;background:#fff;color:#a01c1c;font:14px/1.5 monospace">This section can't be drawn. ${why}</p>`.text;
    }
    const cls = `forge-section forge-${d.type}${section.hidden ? " forge-hidden" : ""}`;
    const mark = preview ? ` data-forge-section="${esc(section.id)}" data-forge-name="${esc(d.name)}"` : "";
    return `<section id="${esc(section.id)}" class="${cls}"${mark}>${inner}</section>`;
  }

  // A site with no icon of its own gets its first letter on the accent colour.
  function letterIcon(site) {
    const t = cleanSettings(themeDefs, site.theme), back = safeColour(t.colour_accent, "#444444");
    const ink = contrast(back, "#ffffff") >= contrast(back, "#000000") ? "#ffffff" : "#000000";
    return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${back}"/><text x="16" y="23" font-size="20" font-family="Georgia,serif" text-anchor="middle" fill="${ink}">${esc([...site.name.trim()][0] ?? "·")}</text></svg>`);
  }

  // The picture a shared link shows has to be a file with a whole address:
  // the site's own, else the first one on the page that can be.
  function sharePicture(site, page, w) {
    const whole = (src) => { const v = w.image(src); return /^https?:/i.test(v) ? v : site.url && v && !/^data:/i.test(v) ? new URL(v, site.url + (page.slug ? page.slug + "/" : "")).href : ""; };
    const own = whole(site.picture);
    if (own) return own;
    for (const s of page.sections) {
      const d = types.get(s.type);
      if (!d || s.hidden || d.shared) continue;
      for (const [defs, values] of [[d.settings, s.settings], ...(s.blocks ?? []).map((b) => [kindOf(d, b.type)?.settings ?? [], b.settings])]) {
        for (const x of defs) { const v = x.type === "image" ? whole(cleanSetting(x, values?.[x.id])) : ""; if (v) return v; }
      }
    }
    return "";
  }

  function wholePage(site, page, body, o) {
    const { preview = false, extraHead = "", root } = o, w = writer(site, page, o);
    const used = [...new Set(page.sections.filter((s) => preview || !s.hidden).map((s) => s.type))].filter((t) => types.has(t));
    const css = [BASE_CSS, themeCss(w.settings(themeDefs, site.theme)), opts.css ?? "", ...used.map((t) => types.get(t).css ?? "")].filter(Boolean).join("\n").replace(/<\/style/gi, "<\\/style");
    const title = (page.slug === "" ? [site.name || page.title] : [page.title, site.name]).filter((x) => x?.trim()).join(" | ");
    const url = site.url && !root ? site.url + (page.slug ? page.slug + "/" : "") : "";
    const picture = root ? "" : sharePicture(site, page, w);
    const head = [
      page.description && html`<meta name="description" content="${page.description}">`,
      url && html`<link rel="canonical" href="${url}">`,
      html`<link rel="icon" href="${w.image(safeImage(site.icon)) || letterIcon(site)}">`,
      html`<meta property="og:title" content="${page.slug === "" ? site.name || page.title : page.title || site.name}">`,
      site.name && html`<meta property="og:site_name" content="${site.name}">`,
      html`<meta property="og:type" content="website">`,
      page.description && html`<meta property="og:description" content="${page.description}">`,
      url && html`<meta property="og:url" content="${url}">`,
      picture && html`<meta property="og:image" content="${picture}">`,
      picture && html`<meta name="twitter:card" content="summary_large_image">`,
      html`<meta name="generator" content="fried-forge">`,
    ].filter(Boolean).map((x) => x.text).join("\n");
    return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${head}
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

  /** A whole HTML document for one page. `{ preview: true }` is for an editor; without it, the output a visitor gets. */
  /** @param {any} site @param {string} pageId @param {any} [o] */
  function renderPage(site, pageId, o = {}) {
    const page = site.pages.find((p) => p.id === pageId || p.slug === pageId);
    if (!page) throw new Error(`fried-forge: the site has no page ${pageId}`);
    return wholePage(site, page, page.sections.map((s) => renderSection(site, page, s, o)).join("\n"), o);
  }

  // What a host shows for an address that doesn't exist: the site's page with
  // the address "404" when it has one, else a plain page between the shared
  // sections (header, footer) of the home page.
  function renderLost(site, o) {
    const lost = { ...o, root: site.url ? new URL(site.url).pathname : "/" };
    if (site.pages.some((p) => p.slug === "404")) return renderPage(site, "404", lost);
    const home = site.pages.find((p) => p.slug === "") ?? { sections: [] };
    const top = home.sections.findIndex((s) => !types.get(s.type)?.shared);
    const page = { id: "404", slug: "404", title: "Page not found", description: "", sections: home.sections.filter((s) => types.get(s.type)?.shared) };
    const draw = (list) => list.filter((s) => page.sections.includes(s)).map((s) => renderSection(site, page, s, lost)).join("\n");
    const words = html`<section class="forge-section forge-404"><div class="forge-wrap" style="padding-top:12vh;padding-bottom:12vh"><h1>Page not found</h1><p>Nothing lives at this address. It may have moved.</p><p><a style="display:inline-block;padding:9px 0" href="${lost.root}">Go to the home page</a></p></div></section>`.text;
    const at = top < 0 ? home.sections.length : top;
    return wholePage(site, page, [draw(home.sections.slice(0, at)), words, draw(home.sections.slice(at))].filter(Boolean).join("\n"), lost);
  }

  /** The address of a page from another page, as a relative link (works from any folder the site is served under). */
  function pageHref(fromPage, toSlug) {
    const depth = fromPage && fromPage.slug ? fromPage.slug.split("/").length : 0;
    const up = depth ? "../".repeat(depth) : "./";
    return toSlug ? `${up}${toSlug}/` : up;
  }

  /**
   * The site as files: `index.html` for the home page, `<slug>/index.html`
   * for every other page, `404.html`, `forge/pictures/` (photos, each its
   * own file, so a page loads fast and shares one between pages) and
   * `forge/site.json` (the site's data, so an editor can load what is live).
   * Everything here is public, so what is in a hidden section is not in it:
   * site.json only has the ids of a page's hidden sections, and
   * `openPublished` puts them back from an editor's own copy.
   * Returns { files, problems }: `files` is { path: text }, and for a photo
   * { path: { base64 } }.
   */
  function exportSite(site) {
    const problems = check(site);
    /** @type {Record<string, any>} */
    const files = {}, names = new Map();
    // An SVG stays in the page: as a file of its own it could run a script.
    const picture = (src) => {
      if (names.has(src)) return names.get(src);
      const m = /^data:image\/(png|jpe?g|gif|webp|avif)(?:;[^,;]*)*?;base64,/i.exec(src);
      const name = m ? `forge/pictures/${hash(src)}${src.length.toString(36)}.${m[1].toLowerCase().replace("jpeg", "jpg")}` : "";
      if (m) files[name] = { base64: src.slice(m[0].length).replace(/\s+/g, "") };
      names.set(src, name);
      return name;
    };
    for (const p of site.pages) {
      const path = p.slug ? `${p.slug}/index.html` : "index.html";
      if (files[path]) continue;
      files[path] = renderPage(site, p.id, { picture });
    }
    files["404.html"] = renderLost(site, { picture });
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
    const d = readData(data), site = loadSite(d);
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
   * { changed, theme, name, site, pages: [{ id, title, slug, change: "added" | "removed" | "changed", sections: [{ id, name, change }] }] }.
   * `theme` and `site` list what changed there by name ("Accent", "Icon").
   * `before` may be null (nothing published yet). It lists what a visitor
   * could notice: a change inside a section that was hidden and stays hidden
   * is left out, since nothing of it is published.
   */
  function diffSites(before, after) {
    const out = { changed: false, name: false, site: [], theme: [], pages: [] };
    if (!before) {
      out.changed = true;
      out.pages = after.pages.map((p) => ({ id: p.id, title: p.title, slug: p.slug, change: "added", sections: [] }));
      return out;
    }
    if (before.name !== after.name) out.name = true;
    for (const [k, label] of [["url", "address"], ["icon", "icon"], ["picture", "sharing picture"]]) if ((before[k] ?? "") !== (after[k] ?? "")) out.site.push(label);
    for (const d of themeDefs) if (JSON.stringify(before.theme?.[d.id]) !== JSON.stringify(after.theme?.[d.id])) out.theme.push(d.label ?? d.id);
    const old = new Map(before.pages.map((p) => [p.id, p]));
    for (const p of after.pages) {
      const o = old.get(p.id);
      if (!o) { out.pages.push({ id: p.id, title: p.title, slug: p.slug, change: "added", sections: [] }); continue; }
      old.delete(p.id);
      const secs = [];
      const os = new Map(o.sections.map((s) => [s.id, { s }]));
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
      const described = (o.description ?? "") !== (p.description ?? "");
      if (secs.length || moved || described || o.title !== p.title || o.slug !== p.slug) {
        out.pages.push({ id: p.id, title: p.title, slug: p.slug, change: "changed", moved, described, renamed: o.title !== p.title || o.slug !== p.slug, sections: secs });
      }
    }
    for (const o of old.values()) out.pages.push({ id: o.id, title: o.title, slug: o.slug, change: "removed", sections: [] });
    out.changed = out.name || out.site.length > 0 || out.theme.length > 0 || out.pages.length > 0;
    return out;
  }

  /** A short commit message from a diff. */
  function describeChanges(diff) {
    if (!diff.changed) return "No changes";
    const parts = diff.pages.map((p) => `${p.change === "changed" ? "edit" : p.change === "added" ? "add" : "remove"} ${p.slug ? "/" + p.slug : "home"}`);
    if (diff.theme.length) parts.push("theme");
    if (diff.name) parts.push("site name");
    if (diff.site?.length) parts.push("site " + diff.site.join(", "));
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
   * the files that were published and no longer are.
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
    const deleted = published ? Object.keys(exportSite(published).files).filter((f) => !now.has(f)) : [];
    const msg = (message && String(message).trim()) || describeChanges(diff);
    let result;
    try { result = await commit({ files, message: msg, deleted, base }); } catch (e) {
      if (e?.code === "stale") return { ok: false, reason: "stale", message: String(e.message).replace(/^fried-forge: /, ""), diff };
      throw e;
    }
    return { ok: true, commit: result, diff, files, message: msg, deleted, base: publishedMark(files[DATA_FILE]) };
  }

  return {
    sectionTypes: () => [...types.values()].map((d) => ({ type: d.type, name: d.name, description: d.description ?? "", settings: d.settings, blocks: d.blocks ?? null, shared: !!d.shared })),
    sectionType: typeOf,
    themeSettings: themeDefs,
    newSection, newPage, newSite, newBlock, loadSite,
    addSection, removeSection, moveSection, duplicateSection, setHidden, setSetting,
    addBlock, removeBlock, moveBlock, duplicateBlock, setBlockSetting,
    putPage, sharedWith, removePage, setPageInfo, setPageAddress, setSiteInfo, setTheme,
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
/** @param {{ now?: () => string, files?: Record<string, any> }} [o] */
export function memoryCommit({ now = () => new Date().toISOString(), files: start = {} } = {}) {
  const log = [];
  const files = { ...start };
  /** @param {{ files: Record<string, any>, message: string, deleted?: string[], base?: string | null }} change */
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
  /** @param {{ files: Record<string, any>, message: string, deleted?: string[], base?: string | null }} change */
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
    const put = [];
    for (const [path, content] of Object.entries(files)) {
      if (typeof content === "string") put.push({ path, mode: "100644", type: "blob", content });
      // A picture's name comes from what is in it: one that is there needn't be sent again.
      else if (!(await find(path))) put.push({ path, mode: "100644", type: "blob", sha: (await call("POST", "/git/blobs", { content: content.base64, encoding: "base64" })).sha });
    }
    const tree = [
      ...put,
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
