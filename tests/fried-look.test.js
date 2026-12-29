import test from "node:test";
import assert from "node:assert/strict";
import { createLook, LOOKS, DEFAULT_LOOK, RAMPS, FONTS, toneOf, amber, pixelsToCells, shadePixels, fineGlyph, paletteRows, paintCells } from "../addons/fried-look.js";
import { luma } from "../addons/fried-grid.js";
import { createGridRenderer } from "../addons/fried-grid.js";
import { createGridUi } from "../addons/fried-grid-ui.js";

const pic = (c) => { let out = []; for (let y = 0; y < c.rows; y++) { let s = ""; for (let x = 0; x < c.cols; x++) { const i = y * c.cols + x; s += c.filled[i] ? String.fromCodePoint(c.ch[i]) : " "; } out.push(s); } return out; };

test("fried-look: four looks, Scratchboard the default, the words' colours the grid UI's own", () => {
  assert.deepEqual(LOOKS.map((l) => l.id), ["scratch", "phosphor", "woodcut", "colour"]);
  assert.equal(DEFAULT_LOOK, "scratch");
  assert.equal(createLook().id, "scratch");
  assert.equal(createLook("nope").id, "scratch", "an unknown look is the default");
  assert.deepEqual(createLook().ui, createGridUi().theme, "createGridUi's default theme is the default look's");
  assert.equal(createLook("woodcut").paper, true);
  assert.equal(createLook("woodcut").css()["--look-ground"], "#e6dcc4");
});

test("fried-look: a bare surface takes its glyph from the light; on paper the dark is inked in", () => {
  const s = createLook("scratch"), w = createLook("woodcut"), p = createLook("phosphor"), wood = 0x9a6c3c;
  const ramp = RAMPS.wood, cpOf = (c) => c.codePointAt(0);
  assert.equal(s.bare(ramp, wood, 0).ch, cpOf(" "), "unlit: nothing scratched out");
  assert.equal(s.bare(ramp, wood, 1).ch, cpOf("≋"), "full light: the densest glyph");
  assert.equal(w.bare(ramp, wood, 1).ch, cpOf(" "), "woodcut, full light: left bare");
  assert.equal(w.bare(ramp, wood, 0).ch, cpOf("≋"), "woodcut, dark: inked in");
  assert.ok(s.bare(ramp, wood, 0.9).fg > s.bare(ramp, wood, 0.2).fg || ((s.bare(ramp, wood, 0.9).fg >> 16) > (s.bare(ramp, wood, 0.2).fg >> 16)), "brighter ink in more light");
  const a = p.bare(ramp, 0x00ff00, 0.8).fg;
  assert.ok(((a >> 16) & 255) > (a & 255), "phosphor: amber whatever the surface's colour");
  assert.ok(toneOf(0) === 0 && toneOf(1) > 0.8 && toneOf(4) < 1);
  assert.equal(amber(0.5), 0xffb000);
  assert.equal(w.shine(0xff9a3a) !== w.shine(0x6ab0ff), true, "on paper fire is red and the cold is blue-black");
});

test("fried-look: pixel art turns into glyph cells, two pixels to a cell down, with soft edges", () => {
  const rows = ["..aaaa..", ".aaaaaa.", "aabaabaa", "aabaabaa", "aaaaaaaa", "aaaaaaaa", ".aaaaaa.", "..a..a.."];
  const cells = pixelsToCells(paletteRows(rows, { a: "#8fe0c3", b: "#1a1020" }));
  assert.equal(cells.cols, 8); assert.equal(cells.rows, 4);
  const p = pic(cells);
  assert.equal(p[0][0], " ", "nothing there: not in the cut-out");
  assert.equal(p[0][1], ".", "only the bottom pixel: the top edge, softened");
  assert.equal(p[1][0], "(", "the left edge"); assert.equal(p[1][7], ")", "the right edge");
  assert.equal(p[3][1], "`", "only the top pixel, on the left edge: soft");
  const eye = cells.ch[1 * 8 + 2], body = cells.ch[2 * 8 + 3];
  assert.notEqual(eye, body, "a dark eye is a sparser glyph than the bright body round it");
  assert.notEqual(eye, 32, "but still drawn: no holes in the cut-out");
  assert.equal(cells.filled.reduce((a, b) => a + b, 0), 8 * 4 - 4, "the cut-out follows the picture");
  const wc = pixelsToCells(paletteRows(rows, { a: "#8fe0c3", b: "#1a1020" }), { look: "woodcut" });
  assert.notEqual(wc.ch[1 * 8 + 2], wc.ch[2 * 8 + 3], "woodcut too");
});

test("fried-look: paintCells draws the cut-out in one colour and then the glyphs", () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === "fillRect" || k === "fillText" || k === "save" || k === "restore" ? (...a) => calls.push([k, ...a]) : undefined), set: (_, k, v) => { calls.push(["set", k, v]); return true; } });
  const cells = pixelsToCells(paletteRows(["aa", "aa"], { a: 0xffffff }));
  paintCells(ctx, cells, { cw: 10, chh: 20, ground: 0x070605 });
  const rects = calls.filter((c) => c[0] === "fillRect"), texts = calls.filter((c) => c[0] === "fillText");
  assert.deepEqual(rects, [["fillRect", 0, 0, 20, 20]], "one run for the row");
  assert.equal(texts.length, 2);
  assert.ok(calls.some((c) => c[0] === "set" && c[1] === "fillStyle" && c[2] === "#070605"));
});

test("fried-look: fried-grid's renderer is set in the look's type unless told otherwise", () => {
  const canvas = { getContext: () => ({}), style: {} };
  assert.equal(createGridRenderer({ canvas }).font, FONTS[0].css);
  assert.equal(createGridRenderer({ canvas, font: "monospace" }).font, "monospace");
});

test("fried-look: fine pixel art reads 2 x 4 pixels a cell and picks the glyph by shape, keeping an eye", () => {
  const rows = ["....aaaaaaaa....", "..aaaaaaaaaaaa..", ".aaaaaaaaaaaaaa.", "aaaaabbaaaabbaaa", "aaaaabbaaaabbaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", ".aaaaaaaaaaaaaa.", "..aaaaaaaaaaaa..", "...aa......aa...", "...aa......aa..."];
  const pal = { a: "#8fe0c3", b: "#1a1020" };
  const cells = pixelsToCells(paletteRows(rows, pal), { fine: true });
  assert.equal(cells.cols, 8); assert.equal(cells.rows, 3);
  const p = pic(cells);
  assert.equal(p[0][0], ".", "the very corner: only its bottom inked");
  assert.equal(p[0][1], "/", "the rounded top-left slants");
  assert.equal(p[0][7], ".", "and the other corner");
  assert.equal(p[0][2], "o", "a dark eye in a bright face is a ring, not averaged away");
  assert.equal(p[2][0], "'", "the bottom-left corner: only its top inked");
  assert.equal(p[2][1], "\\", "the bottom curving in");
  assert.equal(p[2][3], "\"", "between the legs: only the top half inked");
  assert.equal(fineGlyph(0b11111111 ^ 0b11111111), " ", "nothing inked: nothing");
  assert.equal(fineGlyph(0b11000000), "_", "the bottom row");
  assert.equal(fineGlyph(0b01010101), ")", "ink in the left column: the shape's right edge");
  assert.equal(fineGlyph(0b10101010), "(", "ink in the right column: its left edge");
  const plain = pixelsToCells(paletteRows(rows, pal));
  assert.equal(plain.cols, 16, "without fine, nothing changes");
  const wood = pixelsToCells(paletteRows(rows, pal), { fine: true, look: "woodcut" });
  assert.notEqual(wood.ch[2], cells.ch[2], "on paper the dark is the ink: the eye itself is drawn");
});

test("fried-look: fine edges follow the silhouette, so a dark outline and a light body make the same edge", () => {
  const rows = [".obbbbo.", ".obbbbo.", ".obbbbo.", ".obbbbo."];
  const pal = { o: "#2a2238", b: "#8fe0c3" };
  for (const look of ["scratch", "woodcut"]) {
    const p = pic(pixelsToCells(paletteRows(rows, pal), { fine: true, look }));
    assert.equal(p[0][0], "(", look + ": the left edge");
    assert.equal(p[0][3], ")", look + ": the right edge");
    const solid = pic(pixelsToCells(paletteRows(["obbbbo", "obbbbo", "obbbbo", "obbbbo"], pal), { fine: true, look }));
    assert.equal(solid[0][0] + solid[0][2], "()", look + ": a solid cell with nothing beside it is an edge too");
  }
});

test("fried-look: Colour on paper keeps each thing's colour, dark enough for the paper, denser the darker", () => {
  const c = createLook("colour"), cpOf = (ch) => ch.codePointAt(0);
  assert.equal(c.name, "Colour on paper");
  assert.equal(c.paper, true); assert.equal(c.lit, true); assert.equal(createLook("woodcut").lit, false);
  assert.equal(c.css()["--look-ground"], "#f4f0e6");
  const sponge = 0xf2d23c, lit = c.bare(RAMPS.dense, sponge, 1), dark = c.bare(RAMPS.dense, sponge, 0);
  assert.notEqual(lit.ch, cpOf(" "), "never left bare: the colour is what shows");
  assert.equal(dark.ch, cpOf("@"), "in the dark: the densest glyph");
  assert.ok(RAMPS.dense.indexOf(String.fromCodePoint(lit.ch)) < RAMPS.dense.indexOf("#"), "in the light: a sparse one");
  assert.ok(luma(lit.fg) <= 0.57 && luma(dark.fg) < luma(lit.fg), "a yellow sponge is darkened to read on paper, more in the shade");
  assert.ok(((lit.fg >> 16) & 255) > (lit.fg & 255) + 40, "and still yellow, not ink-brown");
  const mint = c.drawn(0x8fe0c3, 1);
  assert.ok(((mint >> 8) & 255) > ((mint >> 16) & 255), "a drawn line keeps its own hue");
  assert.notEqual(c.shine(0xff9a3a), c.shine(0x6ab0ff), "what shines keeps its colour too");
});

test("fried-look: shadePixels lights from the top left; a lit look does it in pixelsToCells by itself", () => {
  const rows = Array.from({ length: 16 }, () => "a".repeat(16));
  const pic = paletteRows(rows, { a: 0x808080 });
  const lit = shadePixels(pic);
  const at = (p, x, y) => p.pixels[y * 16 + x] & 255;
  assert.ok(at(lit, 2, 2) > 0x80, "the top left is brighter");
  assert.ok(at(lit, 13, 14) < 0x80, "the bottom right is darker");
  assert.ok(at(lit, 13, 14) >= Math.floor(0x80 * 0.6), "but never below 0.6 of its colour");
  const box = shadePixels(paletteRows(rows.map((r, y) => (y < 8 ? r : ".".repeat(16))), { a: 0x808080 }), { box: { x: 0, y: 0, w: 16, h: 16 } });
  assert.equal(at(box, 2, 2), at(lit, 2, 2), "with a box, the light is the box's, whatever else is there");
  assert.equal(shadePixels({ width: 1, height: 1, pixels: [-1] }).pixels[0], -1, "nothing stays nothing");
  const flat = pixelsToCells(pic, { look: "colour", fine: true, shade: false });
  const shaded = pixelsToCells(pic, { look: "colour", fine: true });
  const dense = (cells, i) => RAMPS.dense.indexOf(String.fromCodePoint(cells.ch[i]));
  const br = shaded.cols * (shaded.rows - 2) + shaded.cols - 2, tl = shaded.cols + 1;
  assert.ok(dense(shaded, br) > dense(shaded, tl), "the shadow side takes denser glyphs than the lit side");
  assert.equal(dense(flat, br), dense(flat, tl), "with shade: false, one flat tone");
  const scratch = pixelsToCells(pic, { look: "scratch", fine: true });
  assert.equal(scratch.ch[br], scratch.ch[tl], "the other looks are not lit unless asked");
});

test("fried-look: a look there isn't is said, once; one of your own begins as one of the four", (t) => {
  const said = t.mock.method(console, "warn", () => {});
  assert.equal(createLook("color").id, "scratch"); createLook("color"); assert.equal(said.mock.callCount(), 1); assert.match(String(said.mock.calls[0].arguments[0]), /"color".*scratch, phosphor, woodcut, colour/s);
  createLook(); createLook("colour"); assert.equal(said.mock.callCount(), 1, "a look there is, or none asked for, says nothing");
  const base = createLook("colour"), mine = createLook({ from: "colour", id: "comic", ground: 0xfbe6b8, ink: 0x302010, ui: { accent: 0x2060a0 } });
  assert.deepEqual([mine.ink, base.ink], [0x302010, 0x241810], "the ink that darkens things on paper");
  assert.deepEqual([mine.id, mine.ground, mine.lit, mine.paper], ["comic", 0xfbe6b8, true, true]); assert.deepEqual([mine.ui.ground, mine.ui.ink, mine.ui.accent], [0xfbe6b8, 0x302010, 0x2060a0]);
  const l = [mine.ui.ink, mine.ui.dim, mine.ui.faint, mine.ui.select, mine.ui.ground].map(luma); for (let i = 1; i < 5; i++) assert.ok(l[i] > l[i - 1], "ink, dim, faint, select and ground, each nearer the paper: " + l);
  assert.equal(mine.css()["--look-ground"], "#fbe6b8"); assert.deepEqual(createLook({ from: "colour" }).ui, base.ui);
  assert.ok(luma(createLook({ from: "colour", ground: 0x9a8a5c }).drawn(0xffe040, 1)) < luma(base.drawn(0xffe040, 1)) * 0.75, "on a darker paper a bright thing is inked darker");
  assert.equal(LOOKS.find((q) => q.id === "colour").ground, 0xf4f0e6, "the four stay as they are"); assert.equal(createLook("woodcut").bare(RAMPS.plain, 0x808080, 0.2).fg === createLook({ from: "woodcut", ink: 0x102060 }).bare(RAMPS.plain, 0x808080, 0.2).fg, false);
  assert.throws(() => createLook({ ground: "#fff" }), /a colour is a number/); createLook({ from: "colour", paper: 0xffffff }); assert.match(String(said.mock.calls.at(-1).arguments[0]), /knows no paper/);
});
