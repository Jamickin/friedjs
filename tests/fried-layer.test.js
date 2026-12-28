import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, createGridRenderer, SMALL, TRANSPARENT } from "../addons/fried-grid.js";
import { createLayer } from "../addons/fried-layer.js";

// A canvas in arithmetic: every pixel a word (alpha in the top byte), as much of one as fried-grid uses. A glyph's ink is
// a pattern of its own, over the whole cell, so that a cell one pixel off or one left from before is seen.
const word = (css) => (css[0] === "#" ? (0xff000000 | parseInt(css.slice(1), 16)) >>> 0 : 0xff000000);
function canvas() {
  let w = 0, h = 0, at = new Uint32Array(0);
  const wipe = () => { at = new Uint32Array(w * h); };
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) at[y * w + x] = v; };
  const ctx = {
    fillStyle: "#000000", globalCompositeOperation: "source-over", globalAlpha: 1,
    createImageData: (cw, ch) => ({ width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }),
    putImageData(img, x, y, dx = 0, dy = 0, dw = img.width, dh = img.height) { c.puts.push([dx, dy, dw, dh]); const v = new Uint32Array(img.data.buffer); for (let j = dy; j < dy + dh; j++) for (let i = dx; i < dx + dw; i++) put(i, j, v[j * img.width + i]); },
    getImageData(x, y, cw, ch) { const v = new Uint32Array(cw * ch); for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) v[j * cw + i] = at[(y + j) * w + x + i]; return { data: new Uint8ClampedArray(v.buffer) }; },
    clearRect(x, y, cw, ch) { for (let j = y; j < y + ch; j++) for (let i = x; i < x + cw; i++) put(i, j, 0); },
    fillRect(x, y, cw, ch) { const v = word(ctx.fillStyle); for (let j = y; j < y + ch; j++) for (let i = x; i < x + cw; i++) put(i, j, v); },
    fillText(s, x, y) { const n = s.codePointAt(0), v = word(ctx.fillStyle), x0 = Math.floor(x) - 1, y0 = Math.floor(y) - 2; for (let k = 0; k < 9; k++) if (n >> (k % 7) & 1) put(x0 + k % 3, y0 + Math.floor(k / 3), v); },
    drawImage(from, ...a) {
      if (from === c) c.copied++;
      const [sx, sy, sw, sh, dx, dy] = a.length === 8 ? a : [0, 0, from.width, from.height, a[0], a[1]], src = from.at.slice(), fw = from.width;
      if (ctx.globalCompositeOperation === "copy") wipe();
      for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { const v = src[(sy + j) * fw + sx + i]; if (v >>> 24) put(dx + i, dy + j, v); }
    },
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, measureText: () => ({ width: 1 }),
  };
  const c = { puts: [], copied: 0, style: {}, getContext: () => ctx, get at() { return at; }, get width() { return w; }, set width(v) { w = v; wipe(); }, get height() { return h; }, set height(v) { h = v; wipe(); } };
  return c;
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// A world of characters without end, as seen from (X, Y).
function paint(g, X, Y, tiny = null) {
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const h = hash(x + X, y + Y);
    g.set(x, y, tiny && h > 0.8 ? SMALL : h < 0.7 ? 33 + Math.floor(h * 120) : 32, [0x3c8c4c, 0xfff018, 0xc8301c][Math.floor(h * 97) % 3], h * 10 % 1 < 0.3 ? TRANSPARENT : 0x102030);
    if (tiny) for (let q = 0; q < 4; q++) tiny.set(x * 2 + (q & 1), y * 2 + (q >> 1), 97 + (Math.floor(h * 1000) + q) % 26, 0xffffff, h > 0.9 ? 0x000020 : 0x401000);
  }
}

test("fried-grid: a picture that moved by whole characters comes out as if drawn anew, and only what came in is drawn", () => {
  const cols = 17, rows = 9;
  for (const pixels of [true, false]) {
    const make = () => { const c = canvas(), r = createGridRenderer({ canvas: c, makeCanvas: canvas, pixels, alpha: true, fonts: null }); r.resize(cols, rows, cols * 6, rows * 12, 1); return { c, r }; };
    const slid = make(), whole = make(), g = createGrid(cols, rows), tiny = pixels ? createGrid(cols * 2, rows * 2) : null, small = tiny ? { small: { per: 2, grid: tiny, x: 0, y: 0 } } : {};
    let X = 0, Y = 0;
    const draw = (say) => { paint(g, X, Y, tiny); if (say) slid.r.scroll(...say); const n = slid.r.draw(g, small); whole.r.invalidate(); whole.r.draw(g, small); assert.deepEqual(slid.c.at, whole.c.at, `pixels: ${pixels}, at ${X}, ${Y}`); return n; };
    assert.equal(draw(), cols * rows);
    X++; assert.ok(draw([-1, 0]) <= rows, "one to the right: a column");
    Y--; assert.ok(draw([0, 1]) <= cols, "one up: a row");
    X -= 3; Y += 2; assert.ok(draw([3, -2]) <= 3 * rows + 2 * cols, "both, by more");
    X += 2; slid.r.scroll(-1, 0); assert.ok(draw([-1, 0]) <= 2 * rows, "said twice before a draw, it adds up");
    X += cols; draw([-cols, 0]);                        // all of it gone
    X++; assert.ok(draw() > rows, "not said: right all the same, only dearer");
    draw([2, 1]);                                      // said, and not so
    X++; slid.r.scroll(-1, 0); slid.r.invalidate({ atlas: true }); draw();
    slid.r.scroll(-1, 0); slid.r.resize(cols, rows, cols * 8, rows * 16, 1); whole.r.resize(cols, rows, cols * 8, rows * 16, 1); X++; assert.equal(draw(), cols * rows, "a new size: all of it");
    X++; assert.ok(draw([-1, 0]) <= rows);
  }
});

test("fried-grid: a move by part of a character is refused aloud, and the picture is right; a font that arrives between a move and its draw spoils nothing", (t) => {
  const said = t.mock.method(console, "warn", () => {}), hear = [], fonts = { addEventListener: (_, f) => hear.push(f), removeEventListener() {} };
  const c = canvas(), r = createGridRenderer({ canvas: c, makeCanvas: canvas, pixels: true, fonts }), g = createGrid(8, 5);
  r.resize(8, 5, 48, 60, 1); paint(g, 0, 0); r.draw(g);
  const before = c.at.slice();
  r.scroll(-1, 0); hear[0]();
  assert.deepEqual(c.at, before, "drawn afresh where it was: the move is not drawn yet");
  paint(g, 1, 0); assert.equal(r.draw(g), 40);
  r.scroll(0.5, 0);
  assert.equal(said.mock.callCount(), 1); assert.match(String(said.mock.calls[0].arguments[0]), /whole characters/);
  assert.equal(r.draw(g), 0, "as if it had not been said");
});

test("fried-grid: a move that was told never puts more on the canvas than one that wasn't, bare sheet or full, and draws no more", () => {
  const cols = 60, rows = 20;
  for (const pixels of [true, false]) for (const ink of [0, 0.02, 0.1, 0.5, 1]) for (const [dx, dy] of [[1, 0], [0, 1], [-2, 1], [0, 0]]) {
    const make = () => { const c = canvas(), r = createGridRenderer({ canvas: c, makeCanvas: canvas, pixels, fonts: null }); r.resize(cols, rows, cols * 6, rows * 12, 1); return { c, r, drawn: 0 }; }, told = make(), not = make(), g = createGrid(cols, rows);
    const area = (c) => c.puts.reduce((n, [, , w, h]) => n + w * h, 0);
    for (let k = 0; k <= 6; k++) {
      g.clear(32, 0xffffff, 0x102030); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const h = hash(x + k * dx, y + k * dy); if (h < ink) g.set(x, y, 33 + Math.floor(h / ink * 80), 0xfff018, 0x102030); }
      if (k) told.r.scroll(dx ? -dx : dy ? 0 : 1, -dy);        // (the last of the four: told of a move, and nothing moved)
      const a = told.r.draw(g), b = not.r.draw(g); if (k) { told.drawn += a; not.drawn += b; }
      assert.deepEqual(told.c.at, not.c.at);
      if (k === 3) { told.r.draw(g); not.r.draw(g); }          // (and one with nothing new in between)
    }
    const what = `pixels: ${pixels}, ${ink * 100}% ink, by ${dx}, ${dy}`;
    assert.ok(area(told.c) <= area(not.c), `${what}: ${area(told.c)} pixels put, ${area(not.c)} untold`); assert.ok(told.drawn <= not.drawn, what);
    if (ink < 0.05) assert.equal(told.c.copied, 0, what + ": a nearly bare canvas isn't copied whole");
    if (ink >= 0.5 && (dx || dy)) assert.ok(told.drawn * 4 < not.drawn, `${what}: ${told.drawn} drawn, ${not.drawn} untold`);
  }
});

test("fried-grid: a sheet that is all others each time, and one half of which stands still, come out right when a move is told", () => {
  const cols = 40, rows = 24, make = () => { const c = canvas(), r = createGridRenderer({ canvas: c, makeCanvas: canvas, pixels: true, fonts: null }); r.resize(cols, rows, cols * 6, rows * 12, 1); return { c, r }; }, told = make(), not = make(), g = createGrid(cols, rows);
  for (const [dx, dy] of [[1, 0], [-1, 2], [3, -1]]) for (let k = 0; k < 12; k++) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const still = k >= 6 && (y < 5 || x > 30), h = still ? hash(x, y) : k < 6 ? hash(x + k * 911, y) : hash(x + k * dx, y + k * dy); g.set(x, y, 33 + Math.floor(h * 80), 0xfff018, h < 0.2 ? 0x401000 : 0x102030); }
    told.r.scroll(-dx, -dy); told.r.draw(g); not.r.draw(g); assert.deepEqual(told.c.at, not.c.at, `${dx}, ${dy}, ${k}`);
  }
});

test("fried-layer: slides by the screen's own pixels, and asks for a new sheet once a whole character has gone by", () => {
  const moves = [], sizes = [], a = { style: {} }, b = { style: {} };
  const layer = createLayer({ renderer: { resize: (...o) => sizes.push(o), scroll: (...o) => moves.push(o) }, canvas: [a, b] });
  layer.fit(360, 800, 4, 8, 3);
  assert.deepEqual([layer.cols, layer.rows], [91, 101], "the view and one more"); assert.deepEqual(sizes, [[91, 101, 364, 808, 3]]);
  assert.equal(layer.at(10, 20), true, "the first one is always due"); assert.deepEqual([layer.x, layer.y, layer.left, layer.top], [10, 20, 0, 0]);
  assert.equal(a.style.transform, "translate3d(0px, 0px, 0)"); assert.equal(b.style.transform, a.style.transform, "its overlay goes along");
  assert.equal(layer.at(10.5, 20.25), false); assert.deepEqual([layer.x, layer.left, layer.top], [10, -2, -2]);
  assert.equal(layer.at(10.3, 20), false); assert.equal(Math.round(layer.left * 3 * 1e6) / 1e6, -4, "3.6 of the screen's pixels are 4");
  assert.equal(layer.at(10.99, 20), true, "less than a pixel short of the next character is the next character");
  assert.deepEqual([layer.x, layer.left], [11, 0]); assert.deepEqual(moves, [[-1, 0]]);
  assert.equal(layer.at(9, 22), true); assert.deepEqual(moves[1], [2, -2]);
  assert.equal(layer.at(-0.5, -0.5), true); assert.deepEqual([layer.x, layer.y, layer.left, layer.top], [-1, -1, -2, -4], "left of the world's beginning too");
  assert.equal(layer.at(NaN, 0), false); assert.equal(layer.x, -1);
  layer.fit(360, 800, 4, 8, 3); assert.equal(layer.at(-0.5, -0.5), true, "a new size asks for a new sheet"); assert.equal(moves.length, 3, "and moves nothing");
});

test("fried-layer: never a gap at an edge, never a jump back, at any speed, on any screen", () => {
  for (const [w, h, cw, screen, sharp] of [[360, 640, 4, 3, 3], [280, 653, 3.4, 2.625, 2.625], [390, 844, 5, 3, 1.5], [1280, 720, 10, 1.25, 1.25]]) for (const speed of [1, 0.25, [1.5, 0]]) {
    const c = { style: {} }, layer = createLayer({ renderer: { resize() {} }, canvas: c, speed }).fit(w, h, cw, cw * 2, screen, sharp), cell = Math.floor(cw * sharp + 1e-6) / sharp, tall = Math.floor(cw * 2 * sharp + 1e-6) / sharp;
    let last = -Infinity;
    for (let x = -30; x < 30; x += 0.037) {
      layer.at(x, x);
      const from = layer.x * cell - layer.left, want = x * (Array.isArray(speed) ? speed[0] : speed) * cell;
      assert.ok(layer.left <= 0 && layer.left + layer.cols * cell >= w - 1e-6, "covers the view across"); assert.ok(layer.top <= 0 && layer.top + layer.rows * tall >= h - 1e-6, "and down");
      assert.ok(Math.abs(from - want) <= 1.01 / screen, `within a pixel of where it belongs: ${from} for ${want}`); assert.ok(from >= last - 1e-6, "and on, never back"); last = from;
      const p = layer.left * screen; assert.ok(Math.abs(p - Math.round(p)) < 1e-6, "on a whole pixel of the screen");
    }
    if (Array.isArray(speed)) assert.equal(layer.y, 0, "a speed of 0 stands still");
  }
});

test("fried-layer: over fried-grid, a camera that runs costs the column that came in", () => {
  const c = canvas(), renderer = createGridRenderer({ canvas: c, makeCanvas: canvas, pixels: true, alpha: true, fonts: null }), layer = createLayer({ renderer, canvas: c }).fit(96, 96, 6, 12), g = createGrid(layer.cols, layer.rows);
  let sheets = 0, drawn = 0;
  for (let x = 0; x <= 12; x += 0.125) if (layer.at(x, 0)) { paint(g, layer.x, layer.y); const n = renderer.draw(g); if (sheets++) drawn += n; }
  assert.equal(sheets, 13); assert.ok(drawn <= 12 * layer.rows, `${drawn} characters in 12 sheets`);
  assert.throws(() => createLayer({ renderer: null, canvas: c }), /createGridRenderer/); assert.throws(() => createLayer({ renderer, canvas: null }), /canvas/); assert.throws(() => createLayer({ renderer, canvas: c }).at(1), /fit/);
});
