// fried palette picture: a whole picture that moves by colour cycling, the way
// old 256-colour pixel art did. Shows the harbour from scene.js, or a picture
// you open: a palette PNG keeps its own palette (and its see-through
// entries) and can cycle its last colours; any other picture is stippled
// into the harbour's palette, so its blues ripple like the sea.
// Plain DOM round a fried-grid canvas; the grid is redrawn only where a
// colour changed.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createCycle, readIndexedPng, ditherToPalette } from "../../addons/fried-cycle.js";
import { buildScene, glyphsFor, fit, PALETTE, SEA, GROUND, W, H } from "./scene.js";

const MAX = 96;                         // the widest or tallest picture drawn, in pixels (cells)
const CYCLES = [8, 16, 4, 0];           // how many of an opened palette's last colours cycle

const $ = (id) => document.getElementById(id);
const canvas = $("pic"), note = $("note"), modeBtn = $("mode"), cycleBtn = $("cycle"), openBtn = $("open"), file = $("file"), backBtn = $("back");
const r = createGridRenderer({ canvas, pixels: true });

let mode = "blocks", own = null, cycleAt = 0;
let cols = W, rows = H, grid = createGrid(W, H), still = null, layers = [];

function useHarbour() {
  const s = buildScene(mode);
  cols = W; rows = H; grid = createGrid(W, H); still = s.still; layers = [s.scene, s.rain];
  note.textContent = "A harbour at dusk in the rain. Only colours move: the sea, the lamp, its beam and the rain.";
  cycleBtn.hidden = true; backBtn.hidden = true;
  size();
}

// An opened picture: { width, height, palette, indices, indexed }.
function useOwn() {
  const { width, height, palette, indices, indexed } = own, n = palette.length;
  cols = width; rows = height; grid = createGrid(cols, rows);
  still = createGrid(cols, rows).clear(32, 0, GROUND);
  const choices = [...new Set(CYCLES.map((c) => (c > n ? n : c)))];
  const k = indexed ? choices[cycleAt % choices.length] : 0;
  const ranges = indexed ? (k > 1 ? [{ from: n - k, to: n - 1, rate: 8 }] : []) : [SEA];
  const cyc = createCycle(cols, rows, { palette, glyphs: glyphsFor(palette, mode), ranges });
  cyc.paint({ width, height, indices }, { ch: mode === "blocks" ? "█" : null });
  layers = [cyc];
  cycleBtn.hidden = !indexed; backBtn.hidden = false;
  cycleBtn.textContent = k > 1 ? `Cycling its last ${k} colours` : "Not cycling";
  note.textContent = indexed
    ? `${width} × ${height}, its own ${n} colours${palette.includes(null) ? ", some see-through" : ""}.`
    : `${width} × ${height}, stippled into the harbour's colours; its blues ripple.`;
  size();
}

function show() { if (own) useOwn(); else useHarbour(); }

// Nearest-neighbour down to MAX a side, keeping each pixel's entry.
function shrink(pic) {
  const s = Math.max(pic.width, pic.height) / MAX;
  if (s <= 1) return pic;
  const w = Math.max(1, Math.round(pic.width / s)), h = Math.max(1, Math.round(pic.height / s)), out = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = pic.indices[Math.min(pic.height - 1, Math.floor(y * s)) * pic.width + Math.min(pic.width - 1, Math.floor(x * s))];
  return { ...pic, width: w, height: h, indices: out };
}

async function openFile(f) {
  const bytes = new Uint8Array(await f.arrayBuffer());
  try {
    const pic = await readIndexedPng(bytes);
    own = { ...shrink(pic), indexed: true };
  } catch {
    // Not a palette PNG: draw it small into a canvas and stipple it.
    try {
      const bmp = await createImageBitmap(new Blob([bytes]));
      const s = Math.max(1, bmp.width / MAX, bmp.height / MAX), w = Math.max(1, Math.round(bmp.width / s)), h = Math.max(1, Math.round(bmp.height / s));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const cx = c.getContext("2d", { willReadFrequently: true });
      cx.drawImage(bmp, 0, 0, w, h);
      const d = ditherToPalette(cx.getImageData(0, 0, w, h), PALETTE, { spread: 40 });
      own = { ...d, palette: PALETTE, indexed: false };
    } catch {
      note.textContent = "fried couldn't read that file as a picture.";
      return;
    }
  }
  cycleAt = 0;
  show();
}

function size() {
  const box = fit(cols, rows, window.innerWidth, window.innerHeight, $("bar").offsetHeight + note.offsetHeight + 24);
  r.resize(cols, rows, box.width, box.height, window.devicePixelRatio || 1);
  r.invalidate();
}

const still0 = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let playing = !still0;
const loop = createLoop({
  render() {
    grid.copyFrom(still);
    const t = playing ? loop.time : 0;
    for (const c of layers) c.apply(grid, t);
    r.draw(grid);
  },
});

modeBtn.addEventListener("click", () => {
  mode = mode === "blocks" ? "chars" : "blocks";
  modeBtn.textContent = mode === "blocks" ? "Show as characters" : "Show as blocks";
  show();
});
cycleBtn.addEventListener("click", () => { cycleAt = (cycleAt + 1) % CYCLES.length; show(); });
openBtn.addEventListener("click", () => file.click());
file.addEventListener("change", () => { if (file.files[0]) openFile(file.files[0]); file.value = ""; });
backBtn.addEventListener("click", () => { own = null; show(); });
canvas.addEventListener("click", () => { if (!playing) { playing = true; show(); } });
window.addEventListener("resize", size);

useHarbour();
if (!playing) note.textContent = "Your device asks for less motion, so the picture is still. Tap it to play.";
loop.start();
