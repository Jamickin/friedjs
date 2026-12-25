// fried-epub.js -- optional addon: an EPUB book read into plain paragraphs.
//
// An EPUB is a zip of XHTML pages with a list (the package's "spine") saying
// which order to read them in. A reader drawn in characters does not want
// the HTML: it wants the book's title and author and, for each section, a
// title and its paragraphs as plain text, to wrap at whatever width the
// grid has. That is all this gives:
//
//   const book = await readEpub(bytes);      // an ArrayBuffer or Uint8Array
//   book.title; book.author;
//   book.chapters[0].title;                  // "Chapter I: Down the Rabbit-Hole"
//   book.chapters[0].paragraphs;             // ["Alice was beginning to get ...", ...]
//   book.chapters[0].kind;                   // "bodymatter chapter" (from epub:type), or ""
//
// No dependencies: the zip is read here, deflate goes through the platform's
// DecompressionStream (every current browser, Node 18 and later), and the
// XHTML is read by a small tag reader, not a DOM, so it runs in Node too.
// It reads the words, not the look: no CSS, no pictures (a picture's alt
// text is kept as "[picture: ...]" when it has one), no tables laid out.
// It does not run anything in the book: scripts are dropped unread.

const td = new TextDecoder("utf-8");
// The most one file in a book may unpack to. (A novel's is well under 1 MB; a
// 300 KB zip made to do harm unpacks to 300 MB.)
const MOST = 64 * 1024 * 1024;

// A page's words by the encoding it says it is in: its byte order mark, or
// the encoding="..." of its first line; UTF-8 when it says nothing.
function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const said = /^[^<]*<\?xml[^>]*\bencoding\s*=\s*["']([\w.:-]+)["']/i.exec(String.fromCharCode(...bytes.subarray(0, 200)));
  if (said && !/^utf-?(8|16)/i.test(said[1])) { try { return new TextDecoder(said[1]).decode(bytes); } catch { /* one this platform doesn't know */ } }
  return td.decode(bytes);
}

// ---- the zip ----

function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") throw new Error("fried-epub: this platform has no DecompressionStream, so a compressed zip cannot be read");
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const parts = [], reader = stream.getReader();
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MOST) { reader.cancel().catch(() => {}); throw new Error("fried-epub: a file in the zip is too big to unpack"); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * Read a zip's table of contents. Returns { names, has(name), bytes(name),
 * text(name) }: `bytes` and `text` are promises, and unpack one entry only
 * when asked. Stored (0) and deflated (8) entries are read; anything else,
 * or an encrypted entry, throws when it is asked for.
 */
export function unzip(data) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  // The central directory's end record is in the last 64 KB + 22 bytes.
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { end = i; break; }
  }
  if (end < 0) throw new Error("fried-epub: not a zip (no end of central directory)");
  const count = u16(b, end + 10);
  let at = u32(b, end + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (u32(b, at) !== 0x02014b50) throw new Error("fried-epub: the zip's directory is damaged");
    const flags = u16(b, at + 8), method = u16(b, at + 10), size = u32(b, at + 20);
    const nameLen = u16(b, at + 28), extraLen = u16(b, at + 30), commentLen = u16(b, at + 32), local = u32(b, at + 42);
    const name = td.decode(b.subarray(at + 46, at + 46 + nameLen));
    entries.set(name, { flags, method, size, local });
    at += 46 + nameLen + extraLen + commentLen;
  }
  async function bytes(name) {
    const e = entries.get(name);
    if (!e) throw new Error(`fried-epub: no "${name}" in the zip`);
    if (e.flags & 1) throw new Error(`fried-epub: "${name}" is encrypted`);
    if (u32(b, e.local) !== 0x04034b50) throw new Error(`fried-epub: "${name}" is damaged`);
    const start = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
    const raw = b.subarray(start, start + e.size);
    if (e.method === 0) return raw;
    if (e.method === 8) return inflateRaw(raw);
    throw new Error(`fried-epub: "${name}" uses compression method ${e.method}, which is not read`);
  }
  return {
    names: [...entries.keys()],
    has: (name) => entries.has(name),
    bytes,
    text: async (name) => decodeText(await bytes(name)),
  };
}

// ---- a small tag reader (enough for XHTML, XML packages and nav files) ----

// HTML's named characters: Latin-1's 96 in order, then the ones books use.
const NAMED = new Map();
("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml")
  .split(" ").forEach((name, i) => NAMED.set(name, String.fromCharCode(160 + i)));
for (const [name, ch] of Object.entries({
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", AMP: "&", LT: "<", GT: ">", QUOT: '"', shy: "", zwj: "", zwnj: "", lrm: "", rlm: "",
  mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„", lsaquo: "‹", rsaquo: "›",
  ensp: " ", emsp: " ", thinsp: " ", bull: "•", dagger: "†", Dagger: "‡", permil: "‰", prime: "′", Prime: "″", trade: "™", euro: "€", fnof: "ƒ", circ: "ˆ", tilde: "˜",
  OElig: "Œ", oelig: "œ", Scaron: "Š", scaron: "š", Yuml: "Ÿ", larr: "←", uarr: "↑", rarr: "→", darr: "↓", harr: "↔", minus: "−", infin: "∞", ne: "≠", le: "≤", ge: "≥", asymp: "≈", radic: "√", sum: "∑",
  spades: "♠", clubs: "♣", hearts: "♥", diams: "♦", loz: "◊", star: "☆", check: "✓",
  Alpha: "Α", Beta: "Β", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", omicron: "ο", pi: "π", rho: "ρ", sigmaf: "ς", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", chi: "χ", psi: "ψ", omega: "ω",
})) NAMED.set(name, ch);

/** Decode character references: &amp; &#8217; &#x2019; and the common named ones. */
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (m, ref) => {
    if (ref[0] === "#") {
      const cp = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
    }
    return NAMED.get(ref) ?? m;
  });
}

function attrsOf(src) {
  const out = {};
  const re = /([^\s=/]+)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(src))) out[m[1]] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? "");
  return out;
}

// Every tag and run of text, in order: { tag, attrs, close, self } or { text }.
function* tokens(src) {
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>\[]*(?:\[[\s\S]{0,20000}?\]\s*)?>|<![^>]*>|<\?[\s\S]*?\?>|<(\/?)([a-zA-Z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*'){0,4000}?)(\/?)>|([^<]+)/gi;
  let m;
  while ((m = re.exec(src))) {
    if (m[6] !== undefined) yield { text: m[6] };
    else if (m[1] !== undefined) yield { text: m[1], raw: true };
    else if (m[3]) yield { tag: m[3].toLowerCase(), local: m[3].toLowerCase().replace(/^.*:/, ""), attrs: m[2] ? {} : attrsOf(m[4]), close: !!m[2], self: !!m[5] };
  }
}

const BLOCK = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "dt", "dd", "blockquote", "pre", "tr", "caption", "figcaption", "div", "section", "article", "header", "footer", "aside", "hgroup", "ol", "ul", "dl", "table", "td", "th", "body", "hr", "address", "nav", "main", "figure"]);
const SKIP = new Set(["head", "script", "style", "svg", "math", "template", "noscript"]);
const HEAD = /^h[1-6]$/;

// Whitespace in the source is one space; a <br> is kept as a line break.
// (Zero-width joiners and soft hyphens are dropped: in a grid each would take a cell.)
const BR = "\ue000";
const tidy = (s) => s.replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "").replace(/[\s\u00a0]+/g, " ").replace(/ ?\ue000 ?/g, "\n").trim();

/**
 * One XHTML page to plain blocks of text, in order: [{ text, heading, kind }].
 * `heading` is true for an h1-h6 (or its hgroup), `kind` the epub:type of
 * the section or body it is in ("chapter", "titlepage", ...). Line breaks
 * (<br>) stay as "\n" inside a block.
 */
export function xhtmlBlocks(source) {
  const out = [];
  let buf = "", skip = 0, heading = 0, hgroup = 0;
  const kinds = [];
  const flush = () => {
    const t = tidy(buf);
    buf = "";
    if (t) out.push({ text: t, heading: heading > 0 || hgroup > 0, kind: kinds.length ? kinds[kinds.length - 1] : "" });
  };
  for (const tk of tokens(source)) {
    if (tk.text !== undefined) { if (!skip) buf += tk.raw ? tk.text : decodeEntities(tk.text); continue; }
    const t = tk.local;
    if (SKIP.has(t)) { if (!tk.self) skip += tk.close ? -1 : 1; if (skip < 0) skip = 0; continue; }
    if (skip) continue;
    if (t === "br") { buf += BR; continue; }
    if (t === "img" && !tk.close) { if (tk.attrs.alt) buf += ` [picture: ${tk.attrs.alt}] `; continue; }
    if (t === "hgroup") {
      if (tk.close) { flush(); hgroup--; } else { flush(); hgroup++; }
      continue;
    }
    if (BLOCK.has(t) || HEAD.test(t)) {
      // Inside an hgroup its parts are one heading: "Chapter I" + "Down the Rabbit-Hole".
      if (hgroup > 0) { if (!tk.close && buf.trim()) buf += ": "; continue; }
      flush();
      if (HEAD.test(t)) heading += tk.close ? -1 : tk.self ? 0 : 1;
      if (t === "section" || t === "article" || t === "body") {
        if (tk.close) kinds.pop();
        else if (!tk.self) kinds.push(tk.attrs["epub:type"] || (kinds.length ? kinds[kinds.length - 1] : ""));
      }
      continue;
    }
  }
  flush();
  // A heading made of "label" + "title" parts can come out as "Chapter I: Down ..."; keep it on one line.
  for (const b of out) if (b.heading) b.text = b.text.replace(/\n+/g, ": ");
  return out;
}

function firstTag(src, name) {
  for (const tk of tokens(src)) if (!tk.close && tk.local === name) return tk;
  return null;
}
function textOf(src, name) {
  const re = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, "i");
  const m = re.exec(src);
  return m ? tidy(decodeEntities(m[1].replace(/<[^>]+>/g, ""))) : "";
}

// Resolve `href` against the folder of `base` (both inside the zip).
export function joinPath(base, href) {
  const parts = base.split("/");
  parts.pop();
  let path = href.split("#")[0];
  try { path = decodeURIComponent(path); } catch { /* "100%.jpg": a name that was never encoded */ }
  for (const p of path.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
}

const tocText = (html) => tidy(decodeEntities(html.replace(/<br\s*\/?>/gi, BR).replace(/<[^>]+>/g, ""))).replace(/\s*\n\s*/g, ": ").replace(/\s+([:;,.])/g, "$1");

// Section titles from the table of contents: an EPUB 3 nav (xhtml) or an EPUB 2 toc.ncx.
function tocTitles(src, base, isNcx) {
  const titles = new Map();
  if (isNcx) {
    const re = /<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content[^>]*src="([^"]+)"/gi;
    let m;
    while ((m = re.exec(src))) { const p = joinPath(base, m[2]); if (!titles.has(p)) titles.set(p, tocText(m[1])); }
    return titles;
  }
  const nav = /<nav\b[^>]*epub:type="[^"]*\btoc\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/i.exec(src);
  const body = nav ? nav[1] : src;
  const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(body))) {
    const p = joinPath(base, m[1]);
    if (!titles.has(p)) titles.set(p, tocText(m[2]));
  }
  return titles;
}

/**
 * Read an EPUB (EPUB 2 or 3) from its bytes. Returns a promise of
 * { title, author, language, chapters: [{ id, href, title, kind, paragraphs }] }
 * with one chapter per spine item that has any words in it, in reading order.
 * A section's title comes from the table of contents, else its first heading,
 * else "Section n". The heading itself is not repeated in `paragraphs`.
 */
export async function readEpub(data) {
  const zip = unzip(data);
  if (!zip.has("META-INF/container.xml")) throw new Error("fried-epub: not an EPUB (no META-INF/container.xml)");
  const container = await zip.text("META-INF/container.xml");
  const rootfile = firstTag(container, "rootfile");
  if (!rootfile || !rootfile.attrs["full-path"]) throw new Error("fried-epub: the container names no package");
  const opfPath = rootfile.attrs["full-path"];
  const opf = await zip.text(opfPath);

  const manifest = new Map();
  let navHref = null, ncxHref = null;
  for (const tk of tokens(opf)) {
    if (tk.close) continue;
    if (tk.local === "item" && tk.attrs.id && tk.attrs.href) {
      const path = joinPath(opfPath, tk.attrs.href);
      manifest.set(tk.attrs.id, { path, type: tk.attrs["media-type"] || "" });
      if (/\bnav\b/.test(tk.attrs.properties || "")) navHref = path;
      if (tk.attrs["media-type"] === "application/x-dtbncx+xml") ncxHref = path;
    }
  }
  const spine = [];
  for (const tk of tokens(opf)) if (!tk.close && tk.local === "itemref" && tk.attrs.idref) spine.push(tk.attrs);
  const spineTag = firstTag(opf, "spine");
  if (!ncxHref && spineTag && spineTag.attrs.toc && manifest.has(spineTag.attrs.toc)) ncxHref = manifest.get(spineTag.attrs.toc).path;

  // A shop's copy protection leaves the zip readable and the pages scrambled.
  // (Its list also names fonts, which many open books scramble: those don't matter.)
  if (zip.has("META-INF/encryption.xml")) {
    const pages = new Set(spine.map((r) => manifest.get(r.idref)?.path));
    for (const tk of tokens(await zip.text("META-INF/encryption.xml"))) {
      if (tk.local === "cipherreference" && !tk.close && pages.has(joinPath("", tk.attrs.URI || ""))) throw new Error("fried-epub: this book is locked (DRM), so its words can't be read");
    }
  }

  let titles = new Map();
  try {
    if (navHref && zip.has(navHref)) titles = tocTitles(await zip.text(navHref), navHref, false);
    else if (ncxHref && zip.has(ncxHref)) titles = tocTitles(await zip.text(ncxHref), ncxHref, true);
  } catch { titles = new Map(); }

  const chapters = [];
  for (const ref of spine) {
    const item = manifest.get(ref.idref);
    if (!item || !zip.has(item.path) || !/html|xml/.test(item.type || "html")) continue;
    if (item.path === navHref) continue;
    const blocks = xhtmlBlocks(await zip.text(item.path));
    if (!blocks.length) continue;
    let title = titles.get(item.path) || "";
    let i = 0;
    // The headings it opens with that the title already says are not said
    // again; any other ("The Boy Who Lived" under "Chapter One") is kept.
    const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const kept = [];
    for (; i < blocks.length && blocks[i].heading; i++) {
      const text = blocks[i].text;
      if (!title) title = text;
      else if (!` ${plain(title)} `.includes(` ${plain(text)} `) && !` ${plain(text)} `.includes(` ${plain(title)} `)) kept.push(text);
    }
    const paragraphs = [...kept, ...blocks.slice(i).map((b) => b.text)];
    if (!paragraphs.length && !title) continue;
    const kind = (blocks.find((b) => b.kind) || {}).kind || "";
    chapters.push({ id: ref.idref, href: item.path, title: title || `Section ${chapters.length + 1}`, kind, linear: ref.linear !== "no", paragraphs });
  }
  return {
    title: textOf(opf, "title") || "Untitled",
    author: textOf(opf, "creator"),
    language: textOf(opf, "language"),
    chapters,
  };
}

/** Index of the first chapter that is the story itself (epub:type "bodymatter" or "chapter"), else 0. */
export function firstStoryChapter(book) {
  const i = book.chapters.findIndex((c) => /\b(bodymatter|chapter)\b/.test(c.kind));
  return i < 0 ? 0 : i;
}
