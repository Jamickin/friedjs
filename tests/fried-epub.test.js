import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { unzip, readEpub, xhtmlBlocks, decodeEntities, joinPath, firstStoryChapter } from "../addons/fried-epub.js";

// A zip made here, so the tests need no book on disk: `files` is [[name, text, stored?]].
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let offset = 0;
  const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  for (const [name, text, stored] of files) {
    const raw = enc.encode(text), data = stored ? raw : new Uint8Array(deflateRawSync(raw)), nm = enc.encode(name), method = stored ? 0 : 8;
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0)]);
    parts.push(local, nm, data);
    dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nm);
    offset += local.length + nm.length + data.length;
  }
  const dirLen = dir.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(dirLen), ...u32(offset), ...u16(0)]);
  const all = [...parts, ...dir, end], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

const CONTAINER = `<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const page = (body) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>x</title><style>p{color:red}</style></head>${body}</html>`;

function epub3() {
  const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>A Small Book</dc:title><dc:creator>A. Writer</dc:creator><dc:language>en</dc:language></metadata>
  <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="t" href="text/title.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="text/one.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/two.xhtml" media-type="application/xhtml+xml"/><item id="pic" href="images/a.png" media-type="image/png"/></manifest>
  <spine><itemref idref="t"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>`;
  const nav = page(`<body><nav epub:type="toc"><ol><li><a href="text/one.xhtml">Chapter <span>One</span>: The Start</a></li><li><a href="text/two.xhtml#top">Chapter Two</a></li></ol></nav></body>`);
  const title = page(`<body epub:type="frontmatter"><section epub:type="titlepage"><h1>A Small Book</h1><p>By A. Writer.</p></section></body>`);
  const one = page(`<body epub:type="bodymatter"><section epub:type="chapter"><h2>One</h2><p>Mary&#8217;s cat sat on the <i>mat</i>&nbsp;&amp; slept.</p><p>“Yes,” said Tom.</p><script>alert(1)</script><p>Roses are red,<br/>violets are blue.</p><img src="../images/a.png" alt="A cat."/></section></body>`);
  const two = page(`<body epub:type="bodymatter"><section epub:type="chapter"><hgroup><h2>Chapter Two</h2><p>The End</p></hgroup><p>It was&#x2060;—over.</p></section></body>`);
  return makeZip([["mimetype", "application/epub+zip", true], ["META-INF/container.xml", CONTAINER], ["OEBPS/content.opf", opf], ["OEBPS/nav.xhtml", nav], ["OEBPS/text/title.xhtml", title], ["OEBPS/text/one.xhtml", one], ["OEBPS/text/two.xhtml", two, true]]);
}

test("fried-epub: unzip reads stored and deflated entries, and says what is missing", async () => {
  const z = unzip(makeZip([["a.txt", "stored text", true], ["dir/b.txt", "deflated text ".repeat(20)]]));
  assert.deepEqual(z.names, ["a.txt", "dir/b.txt"]);
  assert.equal(await z.text("a.txt"), "stored text");
  assert.equal(await z.text("dir/b.txt"), "deflated text ".repeat(20));
  assert.equal(z.has("nope"), false);
  await assert.rejects(z.text("nope"), /no "nope"/);
  assert.throws(() => unzip(new Uint8Array(100)), /not a zip/);
});

test("fried-epub: an EPUB 3 to its title, author and chapters of plain paragraphs", async () => {
  const book = await readEpub(epub3().buffer);
  assert.equal(book.title, "A Small Book");
  assert.equal(book.author, "A. Writer");
  assert.equal(book.language, "en");
  assert.deepEqual(book.chapters.map((c) => c.title), ["A Small Book", "Chapter One: The Start", "Chapter Two"], "titles from the nav, else the first heading");
  const one = book.chapters[1];
  assert.equal(one.kind, "chapter");
  assert.deepEqual(one.paragraphs, ["Mary’s cat sat on the mat & slept.", "“Yes,” said Tom.", "Roses are red,\nviolets are blue.", "[picture: A cat.]"], "entities decoded, no script, a <br> kept as a line, a picture by its alt");
  assert.deepEqual(book.chapters[2].paragraphs, ["It was—over."], "the hgroup is the heading; a word joiner is dropped");
  assert.equal(book.chapters[0].kind, "titlepage");
  assert.equal(firstStoryChapter(book), 1);
});

test("fried-epub: an EPUB 2 takes its titles from toc.ncx", async () => {
  const opf = `<package version="2.0"><metadata><dc:title>Old</dc:title></metadata><manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="a" href="a.html" media-type="application/xhtml+xml"/></manifest><spine toc="ncx"><itemref idref="a"/></spine></package>`;
  const ncx = `<ncx><navMap><navPoint id="n1"><navLabel><text>The First Part</text></navLabel><content src="a.html"/></navPoint></navMap></ncx>`;
  const book = await readEpub(makeZip([["META-INF/container.xml", CONTAINER], ["OEBPS/content.opf", opf], ["OEBPS/toc.ncx", ncx], ["OEBPS/a.html", page(`<body><div><p>Words.</p></div></body>`)]]));
  assert.equal(book.title, "Old");
  assert.equal(book.author, "");
  assert.deepEqual(book.chapters.map((c) => [c.title, c.paragraphs]), [["The First Part", ["Words."]]]);
});

test("fried-epub: the small pieces: entities, paths, blocks", async () => {
  assert.equal(decodeEntities("&lt;&#65;&#x42;&mdash;&unknown;"), "<AB—&unknown;");
  assert.equal(joinPath("OEBPS/text/one.xhtml", "../images/a%20b.png#x"), "OEBPS/images/a b.png");
  assert.deepEqual(xhtmlBlocks("<body><h1>Hi</h1><p>a\n  b</p><div>c<p>d</p></div></body>").map((b) => [b.text, b.heading]), [["Hi", true], ["a b", false], ["c", false], ["d", false]]);
  await assert.rejects(readEpub(makeZip([["x.txt", "x"]])), /not an EPUB/);
});

// ---- books as they are really made (0.33) ----
const words = (who, n) => Array.from({ length: n }, (_, i) => `<p>${who} walked by the sea on day ${i + 1}, and saw nothing there but the sea.</p>`).join("");
const ncx = (points) => `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>${points}</navMap></ncx>`;
const point = (title, src, inside = "") => `<navPoint id="p"><navLabel><text>${title}</text></navLabel><content src="${src}"/>${inside}</navPoint>`;
function epub2(files, toc, guide = "") {
  const opf = `<package version="2.0"><metadata><dc:title>T</dc:title></metadata><manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>${files.map(([n], i) => `<item id="i${i}" href="${n}" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine toc="ncx">${files.map((_, i) => `<itemref idref="i${i}"/>`).join("")}</spine>${guide}</package>`;
  return readEpub(makeZip([["META-INF/container.xml", CONTAINER], ["OEBPS/content.opf", opf], ["OEBPS/toc.ncx", toc], ...files.map(([n, html]) => ["OEBPS/" + n, page(`<body>${html}</body>`)])]));
}

test("fried-epub: several chapters in one file (Project Gutenberg) are several chapters, each with its own words", async () => {
  const book = await epub2([
    ["h-0.htm", `<h1 id="t">THE SHORE</h1><p>by A. Writer</p>`],
    ["h-1.htm", `<h2 id="c1">CHAPTER I.<br/>The Boat</h2>${words("Ann", 3)}<hr class="chap"/><h2><a id="c2"></a>CHAPTER II.<br/>The Storm</h2>${words("Tom", 2)}<h3 id="s">Night</h3><p>Dark.</p>`],
  ], ncx(point("THE SHORE", "h-0.htm#t") + point("CHAPTER I. The Boat", "h-1.htm#c1") + point("CHAPTER II. The Storm", "h-1.htm#c2", point("Night", "h-1.htm#s"))));
  assert.deepEqual(book.chapters.map((c) => [c.title, c.paragraphs.length]), [["THE SHORE", 1], ["CHAPTER I. The Boat", 3], ["CHAPTER II. The Storm", 4]], "a section inside a chapter doesn't cut it; the rule between chapters is no scene break");
  assert.match(book.chapters[2].paragraphs[0], /^Tom /);
  assert.deepEqual(book.chapters.map((c) => c.href), ["OEBPS/h-0.htm", "OEBPS/h-1.htm", "OEBPS/h-1.htm#c2"]);
  assert.equal(firstStoryChapter(book), 1, "with no epub:type, the first chapter is known by its title");

  const parts = await epub2([["a.htm", `<h1 id="p1">Part One</h1><h2 id="a">Morning</h2>${words("Ann", 2)}<h2 id="b">Noon</h2><p>Hot.</p>`]],
    ncx(point("Part One", "a.htm#p1", point("Morning", "a.htm#a") + point("Noon", "a.htm#b"))));
  assert.deepEqual(parts.chapters.map((c) => [c.title, c.paragraphs.length]), [["Part One", 0], ["Morning", 2], ["Noon", 1]], "a part that is only a heading opens onto its chapters");
});

test("fried-epub: a chapter a converter cut in two goes on, and the guide says where the story starts (Calibre)", async () => {
  const book = await epub2([
    ["text/part0000_split_000.html", `<p>Copyright 2020</p>`],
    ["text/part0001_split_000.html", `<h1>1</h1>${words("Ann", 2)}`],
    ["text/part0001_split_001.html", words("Ann", 2)],
    ["text/part0002.html", `<h1>2</h1><p>End.</p>`],
  ], ncx(point("1", "text/part0001_split_000.html") + point("2", "text/part0002.html")), `<guide><reference type="cover" href="x.html"/><reference type="text" href="text/part0001_split_000.html"/></guide>`);
  assert.deepEqual(book.chapters.map((c) => c.title), ["Section 1", "1", "1 (continued)", "2"]);
  assert.equal(book.chapters[1].kind, "bodymatter");
  assert.equal(firstStoryChapter(book), 1);
});

test("fried-epub: a contents page in single quotes, beside other lists of links", async () => {
  const opf = `<package><metadata><dc:title>T</dc:title></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`;
  const nav = page(`<body><nav epub:type="landmarks"><ol><li><a href="a.xhtml" epub:type="bodymatter">Start of Content</a></li></ol></nav><nav epub:type='toc'><ol><li><a href='a.xhtml'>The <i>First</i> &amp; Last</a></li></ol></nav></body>`);
  const { chapters } = await readEpub(makeZip([["META-INF/container.xml", CONTAINER], ["OEBPS/content.opf", opf], ["OEBPS/nav.xhtml", nav], ["OEBPS/a.xhtml", page(`<body><p>Hi.</p></body>`)]]));
  assert.deepEqual([chapters[0].title, chapters[0].kind], ["The First & Last", "bodymatter"]);
});

test("fried-epub: what the look of a page said is said in characters: breaks, notes, lists, rows, verse, pictures", () => {
  const t = (html) => xhtmlBlocks(`<body>${html}</body>`).map((b) => b.text);
  assert.deepEqual(t(`<hr/><p>One.</p><hr/><p>Two.</p><hr/><h2>Next</h2><p>Three.</p><hr/>`), ["One.", "* * *", "Two.", "Next", "Three."], "a break stands only between two paragraphs");
  assert.deepEqual(t(`<p>The king<sup>12</sup> slept.<a epub:type="noteref" href="n#1">3</a> His 4<sup>th</sup> nap.<a class="fnanchor" href="#F1"><sup>[1]</sup></a></p>`), ["The king¹² slept.³ His 4th nap.¹"]);
  assert.deepEqual(t(`<ul><li>Rope</li><li><p>Oars</p><p>(two)</p></li></ul><ol start="4"><li>Row</li><li>Rest</li></ol><ol><li>I. The Boat</li></ol>`), ["• Rope", "• Oars", "(two)", "4. Row", "5. Rest", "I. The Boat"]);
  assert.deepEqual(t(`<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ann</td><td>12</td></tr><tr><td><p>One.</p><p>Two.</p></td></tr></table>`), ["Name · Age", "Ann · 12", "One.", "Two."]);
  assert.deepEqual(t(`<pre>The sea,\n  the sea.</pre>`), ["The sea,\nthe sea."]);
  assert.deepEqual(t(`<p><img alt="[Illustration]"/></p><p><img alt="[Illustration: A boat]"/></p><p><img alt=""/></p>`), ["[picture]", "[picture: A boat]"]);
  assert.deepEqual(t(`<p>Jose\u0301\u200f</p>`), ["José"], "an accent is part of its letter, a direction mark takes no cell");
  assert.deepEqual(xhtmlBlocks(`<body></h2><h1>A</h1><p>b</p></body>`).map((b) => b.heading), [true, false], "a stray end tag");
});
