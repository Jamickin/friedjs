// fried-tape.js -- optional addon: grid frames recorded once, played back for
// the cost of drawing them.
//
// Some pictures cost more to work out than a frame allows: a 3D scene ray-
// marched per character (fried-march), at a fineness no machine draws thirty
// times a second. If the picture is the same every time (a cut scene, a title
// sequence), it need not be worked out every time: record it once, offline, at
// whatever fineness and frame rate you like, and play the recording. Playing
// a frame is writing the cells that changed into a fried-grid buffer; the
// renderer then draws only those.
//
//   // offline (Node): record
//   const w = createTapeWriter({ cols: 240, rows: 50, fps: 30 });
//   for (let i = 0; i < n; i++) { drawFrame(grid, i / 30); w.add(grid); }
//   writeFileSync("film.tape.gz", await gzip(w.finish()));
//
//   // in the app: play
//   const tape = readTape(await gunzip(new Uint8Array(await (await fetch("film.tape.gz")).arrayBuffer())));
//   tape.draw(tape.frameAt(seconds), grid, 0, top, ground);
//
// What is kept is each cell's glyph and ink, not its paper (one paper for the
// whole tape is given when drawing). Inks are kept to `bits` bits a channel
// (5 by default, as fried-grid's renderer keys them), so a tape is not the
// picture to the last bit unless `bits` is 8. Frames are stored as the cells
// that changed since the one before, runs of the same cell as one, and a whole
// frame every `keyEvery` frames (or whenever that is smaller), so going back
// is quick. Numbers are variable-length. gzip it for the wire (`gzip` and
// `gunzip` here use the CompressionStream every browser and Node 18+ has).
//
// Plain data: runs in Node.

const MAGIC = [0x46, 0x54, 0x41, 0x50], VERSION = 1;          // "FTAP"

// -- bytes ---------------------------------------------------------------------------------------------
function createBytes() {
  let buf = new Uint8Array(1 << 16), n = 0;
  const room = (k) => { if (n + k <= buf.length) return; let m = buf.length * 2; while (m < n + k) m *= 2; const b = new Uint8Array(m); b.set(buf.subarray(0, n)); buf = b; };
  return {
    byte(v) { room(1); buf[n++] = v & 255; },
    uint(v) { room(5); while (v >= 128) { buf[n++] = (v & 127) | 128; v = Math.floor(v / 128); } buf[n++] = v; },     // (LEB128)
    bytes(b) { room(b.length); buf.set(b, n); n += b.length; },
    get length() { return n; },
    take() { return buf.slice(0, n); },
  };
}
function createReader(bytes) {
  let at = 0;
  return {
    byte() { if (at >= bytes.length) throw new Error("fried-tape: the tape ends early"); return bytes[at++]; },
    uint() { let v = 0, mul = 1, b; do { if (at >= bytes.length) throw new Error("fried-tape: the tape ends early"); b = bytes[at++]; v += (b & 127) * mul; mul *= 128; } while (b & 128); return v; },
    get at() { return at; }, set at(v) { at = v; },
  };
}

const quantizer = (bits) => { const m = (0xff << (8 - bits)) & 0xff, mask = (m << 16) | (m << 8) | m; return (c) => c & mask; };

/**
 * Records frames of `cols` x `rows` cells. `add(grid, x, y)` takes the next frame from that region of a
 * fried-grid buffer (its top left at x, y); `finish()` returns the tape as bytes.
 * @param {{ cols: number, rows: number, fps?: number, bits?: number, keyEvery?: number }} options
 */
export function createTapeWriter({ cols, rows, fps = 30, bits = 5, keyEvery = 30 }) {
  // (The tape holds it as a whole number: 12.5 played back as 12, and 0.5 as a tape that never ends.)
  if (!(Number.isInteger(fps) && fps > 0)) throw new Error(`fried-tape: fps must be a whole number above 0 (got ${fps})`);
  if (!(Number.isInteger(cols) && cols > 0 && Number.isInteger(rows) && rows > 0)) throw new Error(`fried-tape: a tape needs cols and rows, whole numbers of cells above 0 (got ${cols} x ${rows})`);
  const n = cols * rows, q = quantizer(Math.max(1, Math.min(8, bits)));
  const glyphs = [], glyphAt = new Map(), inks = [], inkAt = new Map();
  const idx = (map, list, v) => { let i = map.get(v); if (i === undefined) { i = list.length; list.push(v); map.set(v, i); } return i; };
  let prevG = null, prevI = null, frames = 0;
  const out = createBytes();
  const curG = new Uint32Array(n), curI = new Uint32Array(n);
  function key() {
    const b = createBytes();
    b.byte(1);
    for (let i = 0; i < n;) { let j = i + 1; while (j < n && curG[j] === curG[i] && curI[j] === curI[i]) j++; b.uint(j - i); b.uint(curG[i]); b.uint(curI[i]); i = j; }
    return b.take();
  }
  function delta() {
    const b = createBytes();
    b.byte(0);
    for (let i = 0; i < n;) {
      let j = i; while (j < n && curG[j] === prevG[j] && curI[j] === prevI[j]) j++;
      if (j >= n) break;
      let k = j; while (k < n && !(curG[k] === prevG[k] && curI[k] === prevI[k])) k++;
      b.uint(j - i); b.uint(k - j);                                     // unchanged, then changed
      for (let c = j; c < k;) { let e = c + 1; while (e < k && curG[e] === curG[c] && curI[e] === curI[c]) e++; b.uint(e - c); b.uint(curG[c]); b.uint(curI[c]); c = e; }
      i = k;
    }
    return b.take();
  }
  return {
    add(grid, x = 0, y = 0) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const gx = x + c, gy = y + r, i = r * cols + c, inside = gx >= 0 && gy >= 0 && gx < grid.cols && gy < grid.rows, gi = gy * grid.cols + gx;
        curG[i] = idx(glyphAt, glyphs, inside ? grid.ch[gi] : 32);
        curI[i] = idx(inkAt, inks, inside ? q(grid.fg[gi]) : 0);
      }
      // A whole frame first and every keyEvery frames; between, the changes, or the whole frame when that is smaller (a cut).
      let rec;
      if (!prevG || frames % keyEvery === 0) rec = key();
      else { const d = delta(), k = key(); rec = k.length < d.length ? k : d; }
      out.uint(rec.length); out.bytes(rec);
      prevG = Uint32Array.from(curG); prevI = Uint32Array.from(curI);
      frames++;
    },
    get frames() { return frames; },
    /** The tape: a header (size, rate, the glyphs and inks met), then the frames. */
    finish() {
      const h = createBytes();
      MAGIC.forEach((b) => h.byte(b)); h.byte(VERSION);
      h.uint(cols); h.uint(rows); h.uint(fps); h.uint(frames);
      h.uint(glyphs.length); for (const g of glyphs) h.uint(g);
      h.uint(inks.length); for (const c of inks) h.uint(c);
      h.bytes(out.take());
      return h.take();
    },
  };
}

/**
 * A tape to play: { cols, rows, fps, frames, seconds, frameAt(seconds), draw(frame, grid, x, y, paper) }.
 * `draw` writes that frame into the grid at (x, y), from the frame drawn last or the nearest whole frame before it.
 * @param {any} bytes a Uint8Array or an ArrayBuffer
 */
export function readTape(bytes) {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) throw new Error("fried-tape: these bytes are still gzipped: readTape(await gunzip(bytes))");
  const r = createReader(bytes);
  for (const b of MAGIC) if (r.byte() !== b) throw new Error("fried-tape: not a tape");
  const version = r.byte();
  if (version !== VERSION) throw new Error("fried-tape: a tape of version " + version + ", this reads " + VERSION);
  const cols = r.uint(), rows = r.uint(), fps = r.uint(), frames = r.uint(), n = cols * rows;
  const glyphs = new Uint32Array(r.uint()); for (let i = 0; i < glyphs.length; i++) glyphs[i] = r.uint();
  const inks = new Uint32Array(r.uint()); for (let i = 0; i < inks.length; i++) inks[i] = r.uint();
  // Where each frame starts and ends, and which are whole.
  const starts = new Uint32Array(frames), ends = new Uint32Array(frames), whole = new Uint8Array(frames);
  for (let f = 0; f < frames; f++) { const len = r.uint(); starts[f] = r.at; ends[f] = r.at + len; whole[f] = bytes[r.at]; r.at += len; }
  if (r.at > bytes.length) throw new Error("fried-tape: the tape ends early");
  const G = new Uint32Array(n), I = new Uint32Array(n);
  let pos = -1;
  function apply(f) {
    r.at = starts[f];
    const kind = r.byte();
    if (kind === 1) { for (let i = 0; i < n;) { const run = r.uint(), g = r.uint(), c = r.uint(); G.fill(g, i, i + run); I.fill(c, i, i + run); i += run; } }
    else {
      let i = 0;
      while (r.at < ends[f]) { i += r.uint(); const count = r.uint(), stop = i + count; while (i < stop) { const run = r.uint(), g = r.uint(), c = r.uint(); G.fill(g, i, i + run); I.fill(c, i, i + run); i += run; } }
    }
    pos = f;
  }
  // To frame f: on from the frame drawn last, or from the last whole frame at or before f when that is nearer
  // (or when going back). Frame 0 is always whole.
  function seek(f) {
    f = Math.max(0, Math.min(frames - 1, f | 0));
    if (f === pos) return;
    let k = f; while (k > 0 && !whole[k]) k--;
    const from = pos >= 0 && f > pos && k <= pos ? pos + 1 : k;
    for (let i = from; i <= f; i++) apply(i);
  }
  return {
    cols, rows, fps, frames, seconds: frames / fps,
    /** The frame shown at `seconds` into the tape. */
    frameAt(seconds) { return Math.max(0, Math.min(frames - 1, Math.floor(seconds * fps + 1e-6))); },
    /** Writes frame `f` into `grid` with its top left at (x, y); paper (bg) as given, or left as it is. */
    draw(f, grid, x = 0, y = 0, paper) {
      if (!frames) return f;
      seek(f);
      for (let rr = 0; rr < rows; rr++) {
        const gy = y + rr;
        if (gy < 0 || gy >= grid.rows) continue;
        for (let c = 0; c < cols; c++) { const gx = x + c; if (gx >= 0 && gx < grid.cols) grid.set(gx, gy, glyphs[G[rr * cols + c]], inks[I[rr * cols + c]], paper); }
      }
      return f;
    },
  };
}

async function through(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
/** gzips bytes (for a tape on the wire). */
export const gzip = (bytes) => through(bytes, new CompressionStream("gzip"));
/** Undoes gzip. Bytes that are not gzipped come back as they are: many servers send a .gz file with the browser told to unpack it on the way. */
export const gunzip = async (bytes) => {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return b[0] === 0x1f && b[1] === 0x8b ? through(b, new DecompressionStream("gzip")) : b;
};
