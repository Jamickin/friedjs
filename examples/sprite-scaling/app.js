// fried sprites: a pond at night drawn in characters, and the things that
// move over it (fireflies, a frog, a dragonfly, a lantern) as sprites given
// in the pond's own units. Zoom in, or make the cells finer, and the
// sprites stay where they belong and grow (or don't) as you choose: that is
// fried-grid's spriteView, which the renderer's sprites() takes.
// The page round the pond is fried's VDOM; the pond is a fried-grid on a
// canvas with the sprites on an overlay canvas above it.
import { mount, state, action, ui, css } from "../../fried.js";
import { createGrid, createGridRenderer, spriteView } from "../../addons/fried-grid.js";
import { createLook } from "../../addons/fried-look.js";
import { drawScene, makeFireflies, fireflyAt, spritesAt, SCENE_W, SCENE_H } from "./scene.js";

const ZOOMS = [1, 1.5, 2, 3, 4];
const FINENESS = [{ id: "coarse", name: "Coarse", k: 0.7 }, { id: "normal", name: "Normal", k: 1 }, { id: "fine", name: "Fine", k: 1.6 }];
// (Part way first: Spellcraft's own rule, so a far-out view never draws a firefly smaller than a cell.)
const GROWS = [
  { id: "part", name: "Grow part way", opts: { grow: 0.7, min: 1, max: 2.2 } },
  { id: "full", name: "Grow with zoom", opts: { grow: 1 } },
  { id: "none", name: "Stay one cell", opts: { grow: 0 } },
];

const zoomAt = state(0);
const fineAt = state(1);
const growAt = state(0);
const eightBit = state(true);
const facts = state("");
const asked = state(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);

// (Plain variables for the drawing side: read every frame, never re-render the page.)
const look = createLook("colour");
const flies = makeFireflies();
let grid = null, renderer = null, canvasEl = null, overlayEl = null, stageEl = null, lastKey = "", focus = { x: SCENE_W / 2, y: SCENE_H / 2 }, view = null, viewOpts = null, lastFacts = "";
const t0 = performance.now();
// A device that asks for less motion gets a still pond, until its first tap on it.
let still = asked.value;

// The window on the pond the grid shows: the whole pond at 1x, then narrower
// round the place last tapped, kept inside the pond.
function windowFor(cols, rows) {
  const aspect = rows / cols, z = ZOOMS[zoomAt.value];
  const w1 = Math.max(SCENE_W, SCENE_H / aspect), w = w1 / z, h = w * aspect;
  const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  const x = clamp(focus.x - w / 2, 0, SCENE_W - w), y = clamp(focus.y - h / 2, 0, SCENE_H - h);
  return { x, y, w, h };
}

function fit() {
  const r = stageEl.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!(r.width > 0 && r.height > 0)) return;      // (not laid out yet: the observer calls again once it is)
  const base = Math.max(32, Math.min(120, Math.round(r.width / 7.5)));
  // A cell is a whole number of the screen's own pixels wide, and then as many
  // of them as fit: asked for the other way round, a strip each side is lost.
  const cw = Math.max(1, Math.floor(r.width * dpr / Math.max(20, base * FINENESS[fineAt.value].k))) / dpr;
  const cols = Math.floor(r.width / cw + 1e-6), rows = Math.max(8, Math.floor(r.height / (cw * 2)));
  if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
  renderer.resize(cols, rows, cols * cw, rows * cw * 2, dpr);
  // (In the middle, by whole pixels of the screen: half a one blurs every glyph.)
  const left = Math.round((r.width - cols * cw) / 2 * dpr) / dpr + "px";
  canvasEl.style.left = overlayEl.style.left = left;
  lastKey = "";
}

function frame() {
  requestAnimationFrame(frame);
  if (!grid) return;
  const opts = { ...windowFor(grid.cols, grid.rows), ...GROWS[growAt.value].opts, snap: eightBit.value ? 1 : 0 };
  const key = [opts.x, opts.y, opts.w, grid.cols, grid.rows].join("|");
  if (key !== lastKey) {
    lastKey = key;
    view = spriteView(opts, grid.cols, grid.rows);
    drawScene(grid, view, look);
    renderer.draw(grid);
  }
  viewOpts = opts;
  // 8-bit: what moves moves eight times a second, a cell at a time.
  const secs = still ? 0 : (performance.now() - t0) / 1000, t = eightBit.value ? Math.floor(secs * 8) / 8 : secs;
  const drawn = renderer.sprites(spritesAt(t, flies, look, true), opts);
  const v = spriteView(opts, grid.cols, grid.rows);
  const text = `${ZOOMS[zoomAt.value]}× · ${grid.cols} × ${grid.rows} cells · glyphs ${v.size.toFixed(2)}× · ${drawn} of ${flies.length + 3} sprites drawn`;
  if (text !== lastFacts) { lastFacts = text; facts.value = text; }
}

// A tap: on a firefly, it darts off; anywhere else, that is where the zoom looks.
function onDown(e) {
  if (!renderer || !grid || !viewOpts) return;
  if (still) { still = false; asked.value = false; return; }
  const c = renderer.cellAt(e.clientX, e.clientY), v = spriteView(viewOpts, grid.cols, grid.rows), u = v.back(c.x, c.y);
  const secs = (performance.now() - t0) / 1000;
  let best = null, bestD = 1.6;
  for (const f of flies) {
    const p = fireflyAt(f, secs), d = Math.hypot(p.x - u.x, (p.y - u.y) * 2);
    if (d < bestD) { best = f; bestD = d; }
  }
  if (best) {
    const p = fireflyAt(best, secs), dx = p.x - u.x || 0.3, dy = p.y - u.y || 0.2, n = Math.hypot(dx, dy * 2) || 1;
    best.scared = secs; best.dx = dx / n; best.dy = dy * 2 / n;
    return;
  }
  focusOn(u.x + 0.5, u.y + 0.5);
}
const focusOn = action("focusOn", (x, y) => { focus = { x, y }; if (zoomAt.value === 0) zoomAt.value = 2; lastKey = ""; });

const zoomBy = action("zoomBy", (k) => { zoomAt.value = Math.max(0, Math.min(ZOOMS.length - 1, zoomAt.value + k)); });
const nextFine = action("nextFine", () => { fineAt.value = (fineAt.value + 1) % FINENESS.length; fit(); });
const nextGrow = action("nextGrow", () => { growAt.value = (growAt.value + 1) % GROWS.length; });
const toggleMotion = action("toggleMotion", () => { eightBit.value = !eightBit.value; });

// -- the page --------------------------------------------------------------------------------------------------
const C = css({
  page: "display:flex;flex-direction:column;height:100dvh;max-width:900px;margin:0 auto;background:var(--look-ground);color:var(--look-ink);font:14px/1.35 var(--look-font);",
  head: "padding:calc(10px + env(safe-area-inset-top)) 14px 4px;",
  title: "font-size:15px;letter-spacing:0.04em;",
  facts: "color:var(--look-dim);font-size:12px;min-height:16px;overflow-wrap:anywhere;",
  hint: "color:var(--look-dim);font-size:12px;",
  stage: "flex:1;min-height:0;position:relative;touch-action:none;cursor:pointer;overflow:hidden;",
  layer: "position:absolute;top:0;image-rendering:pixelated;",
  over: "position:absolute;top:0;pointer-events:none;",
  bar: "display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--look-faint);",
  row: "display:flex;gap:6px;flex:1 1 320px;",
  btn: "flex:1 1 0;min-width:44px;min-height:44px;padding:0 8px;border:1px solid var(--look-faint);border-radius:4px;background:var(--look-panel);color:var(--look-ink);font:inherit;font-size:13px;",
  small: "flex:0 0 52px;",
  label: "flex:1 1 0;display:flex;align-items:center;justify-content:center;min-height:44px;color:var(--look-dim);font-size:13px;",
  on: "border-color:var(--look-accent);color:var(--look-accent);",
});

const btn = (key, label, onclick, cls = "", extra = {}) => ui("button", { key, type: "button", class: C.btn + (cls ? " " + cls : ""), onclick, ...extra }, [label]);

function App() {
  return ui("div", { key: "page", class: C.page }, [
    ui("div", { key: "head", class: C.head }, [
      ui("div", { key: "title", class: C.title }, ["fried sprites · the pond at dusk"]),
      ui("div", { key: "facts", class: C.facts }, [facts.value]),
      ui("div", { key: "hint", class: C.hint }, [asked.value ? "Your device asks for less motion, so the pond is still. Tap it to play." : "Tap a firefly to scare it. Tap anywhere else to look there."]),
    ]),
    // (The canvases are fried's own nodes, so a re-render keeps them; the grid renderer owns their pixels.)
    ui("div", { key: "stage", class: C.stage, ref: (el) => { if (el) stageEl = el; }, onpointerdown: onDown }, [
      ui("canvas", { key: "pond", role: "img", "aria-label": "A pond at dusk drawn in characters, with fireflies, a frog, a dragonfly and a lantern moving over it", class: C.layer, ref: (el) => { if (el) canvasEl = el; } }, []),
      ui("canvas", { key: "sprites", class: C.over, ref: (el) => { if (el && el !== overlayEl) { overlayEl = el; attach(); } } }, []),
    ]),
    ui("div", { key: "controls", class: C.bar }, [
      ui("div", { key: "zoomRow", class: C.row }, [
        btn("zoomOut", "−", () => zoomBy(-1), C.small, { "aria-label": "Zoom out", disabled: zoomAt.value === 0 }),
        ui("div", { key: "zoomLabel", class: C.label }, ["zoom " + ZOOMS[zoomAt.value] + "×"]),
        btn("zoomIn", "+", () => zoomBy(1), C.small, { "aria-label": "Zoom in", disabled: zoomAt.value === ZOOMS.length - 1 }),
        btn("fine", FINENESS[fineAt.value].name + " cells", nextFine),
      ]),
      ui("div", { key: "modeRow", class: C.row }, [
        btn("grow", GROWS[growAt.value].name, nextGrow),
        btn("motion", eightBit.value ? "8-bit steps" : "Smooth", toggleMotion, eightBit.value ? C.on : ""),
      ]),
    ]),
  ]);
}

function attach() {
  if (!canvasEl || !overlayEl || renderer) return;
  renderer = createGridRenderer({ canvas: canvasEl, overlay: overlayEl });
  new ResizeObserver(fit).observe(stageEl);
  fit();
}

const v = look.css();
for (const k in v) document.documentElement.style.setProperty(k, v[k]);
mount(App, document.getElementById("app"));
requestAnimationFrame(frame);
