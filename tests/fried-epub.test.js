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
