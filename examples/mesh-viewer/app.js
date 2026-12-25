// fried mesh viewer: an STL model drawn in characters, turned a step at a time.
// The page around the model (header, buttons) is fried's VDOM; the model is a
// fried-grid on a canvas, drawn only when something it shows has changed.
import { mount, state, action, ui, css } from "../../fried.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createLook, LOOKS } from "../../addons/fried-look.js";
import { readStl, meshInfo, orbitCamera, stepAngle, createMeshRenderer } from "../../addons/fried-mesh.js";
import { SAMPLES } from "./samples.js";

const STEP = 15;                // degrees a step, turning or dragging
const COLOURS = { d20: 0xd0a040, rook: 0xb8a890, ring: 0x6aa0c8, file: 0xc89060 };

const modelName = state(SAMPLES[0].name);
const lookId = state("colour");
const turning = state(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);      // (still, until asked, where less motion is wanted)
const facts = state("");
const problem = state("");

// (Plain variables for the drawing side: read every frame, never re-render the page.)
let mesh = null, info = null, colour = COLOURS.d20, look = createLook(lookId.value);
let yaw = 30, pitch = 20, turnFrom = 0, grid = null, renderer = null, meshR = createMeshRenderer(), lastKey = "", canvasEl = null, stageEl = null;

function setModel(bytes, name, key) {
  let read;
  try {
    read = readStl(bytes);
  } catch (e) {
    problem.value = /cut short/.test(e.message) ? "That STL is cut short: only part of the file is there." : "fried couldn't read that file as an STL.";
    return;
  }
  if (!read.triangles) { problem.value = "That STL has no triangles in it."; return; }      // (and the model shown stays)
  mesh = read;
  info = meshInfo(mesh);
  colour = COLOURS[key] || COLOURS.file;
  modelName.value = name;
  problem.value = "";
  const [w, h, d] = info.size.map((v) => v.toFixed(1));
  facts.value = `${info.triangles.toLocaleString()} triangles · ${w} × ${d} × ${h} mm` + (info.closed ? ` · ${(info.volume / 1000).toFixed(1)} cm³` : " · not closed");
  lastKey = "";
}

const pickSample = action("pickSample", (s) => setModel(s.make(), s.name, s.id));
const pickLook = action("pickLook", () => {
  const i = LOOKS.findIndex((l) => l.id === lookId.value);
  lookId.value = LOOKS[(i + 1) % LOOKS.length].id;
  look = createLook(lookId.value);
  paintPage(); lastKey = "";
});
const toggleTurn = action("toggleTurn", () => {
  if (turning.value) yaw = currentYaw(); else turnFrom = performance.now();
  turning.value = !turning.value;
});
const stepBy = action("stepBy", (k) => { yaw = (currentYaw() + k * STEP + 360) % 360; turnFrom = performance.now(); turning.value = false; });
const tiltBy = action("tiltBy", (k) => { pitch = Math.max(-60, Math.min(75, pitch + k * STEP)); });
const openFile = action("openFile", async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";                               // (at once, so the same file can be picked again after a problem)
  if (!f) return;
  if (!/\.stl$/i.test(f.name)) { problem.value = "STL files only for now (3MF comes next)."; return; }
  setModel(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.stl$/i, ""), "file");
});

const currentYaw = () => (turning.value ? (yaw + stepAngle((performance.now() - turnFrom) / 1000, { step: STEP, fps: 4 })) % 360 : yaw);

function paintPage() {
  const v = look.css();
  for (const k in v) document.documentElement.style.setProperty(k, v[k]);
}

// -- the model, drawn each frame only when its key changed ---------------------------------------------------
function fit() {
  const r = stageEl.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!(r.width > 0 && r.height > 0)) return;      // (not laid out yet: the observer calls again once it is)
  const cols = Math.max(40, Math.min(160, Math.floor(r.width / 6)));
  const cw = r.width / cols, rows = Math.max(16, Math.floor(r.height / (cw * 2.1)));
  if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
  renderer.resize(cols, rows, r.width, r.height, dpr);
  lastKey = "";
}
function frame() {
  requestAnimationFrame(frame);
  if (!mesh || !grid) return;
  const y = currentYaw(), key = [modelName.value, look.id, y, pitch, grid.cols, grid.rows].join("|");
  if (key === lastKey) return;
  lastKey = key;
  const cell = renderer.cell, aspect = cell.w ? cell.h / cell.w : 2.1;
  const camera = orbitCamera(info, { yaw: y, pitch, cols: grid.cols, rows: grid.rows, aspect });
  meshR.render(grid, { camera, meshes: [{ mesh, color: colour }] }, { look, aspect });
  renderer.draw(grid);
}

// Drag across the model to turn it, a step for every 24 pixels; up and down tips it.
let drag = null;
function onDown(e) { yaw = currentYaw(); drag = { x: e.clientX, y: e.clientY, yaw, pitch }; turning.value = false; stageEl.setPointerCapture(e.pointerId); }
function onMove(e) {
  if (!drag) return;
  yaw = (((drag.yaw + Math.round((e.clientX - drag.x) / 24) * STEP) % 360) + 360) % 360;
  pitch = Math.max(-60, Math.min(75, drag.pitch + Math.round((e.clientY - drag.y) / 24) * STEP));
}
const endDrag = action("endDrag", () => { drag = null; });     // (an action, so the page shows Turn again)
function onUp() { if (drag) endDrag(); }

// -- the page --------------------------------------------------------------------------------------------------
const C = css({
  page: "display:flex;flex-direction:column;height:100dvh;margin:0;background:var(--look-ground);color:var(--look-ink);font:14px/1.35 var(--look-font);",
  head: "padding:calc(10px + env(safe-area-inset-top)) 14px 4px;",
  title: "font-size:15px;letter-spacing:0.04em;",
  facts: "color:var(--look-dim);font-size:12px;min-height:16px;",
  problem: "color:var(--look-accent);font-size:12px;",
  stage: "flex:1;min-height:0;position:relative;touch-action:none;cursor:grab;",
  canvas: "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);image-rendering:pixelated;",
  bar: "display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--look-faint);",
  btn: "flex:1 1 auto;min-width:44px;min-height:44px;padding:0 10px;border:1px solid var(--look-faint);border-radius:4px;background:var(--look-panel);color:var(--look-ink);font:inherit;",
  on: "border-color:var(--look-accent);color:var(--look-accent);",
  file: "position:absolute;width:1px;height:1px;opacity:0;",
});

const btn = (key, label, onclick, on = false, extra = {}) => ui("button", { key, class: C.btn + (on ? " " + C.on : ""), onclick, ...extra }, [label]);

function App() {
  return ui("div", { key: "page", class: C.page }, [
    ui("div", { key: "head", class: C.head }, [
      ui("div", { key: "title", class: C.title }, ["fried mesh · " + modelName.value]),
      ui("div", { key: "facts", class: C.facts }, [facts.value]),
      problem.value ? ui("div", { key: "problem", class: C.problem }, [problem.value]) : null,
    ].filter(Boolean)),
    // (The canvas is fried's own node, so a re-render keeps it; the grid renderer owns its pixels.)
    ui("div", { key: "stage", class: C.stage, ref: (el) => { if (el) stageEl = el; }, onpointerdown: onDown, onpointermove: onMove, onpointerup: onUp, onpointercancel: onUp }, [
      ui("canvas", { key: "view", class: C.canvas, ref: (el) => { if (el && el !== canvasEl) attachCanvas(el); } }, []),
    ]),
    ui("div", { key: "models", class: C.bar }, [
      ...SAMPLES.map((s) => btn("model-" + s.id, s.name, () => pickSample(s), modelName.value === s.name)),
      ui("label", { key: "openLabel", class: C.btn, style: "display:flex;align-items:center;justify-content:center;position:relative;" }, [
        "Open STL",
        ui("input", { key: "openInput", type: "file", accept: ".stl,model/stl", class: C.file, onchange: openFile }, []),
      ]),
    ]),
    ui("div", { key: "controls", class: C.bar }, [
      btn("left", "◂", () => stepBy(-1), false, { "aria-label": "Turn left a step" }),
      btn("turn", turning.value ? "Stop" : "Turn", toggleTurn, turning.value),
      btn("right", "▸", () => stepBy(1), false, { "aria-label": "Turn right a step" }),
      btn("up", "▴", () => tiltBy(1), false, { "aria-label": "Look from higher" }),
      btn("down", "▾", () => tiltBy(-1), false, { "aria-label": "Look from lower" }),
      btn("look", LOOKS.find((l) => l.id === lookId.value).name, pickLook),
    ]),
  ]);
}

function attachCanvas(el) {
  canvasEl = el;
  renderer = createGridRenderer({ canvas: el, pixels: true });
  // (The stage was made before its child, so it is there to measure.)
  new ResizeObserver(fit).observe(stageEl);
  fit();
}

// (Where the page runs as a Claude artifact, a new version keeps the model, look and angle it was showing.)
const hot = /** @type {any} */ (globalThis).claude?.hot;
hot?.snapshot?.(() => ({ sample: SAMPLES.find((s) => s.name === modelName.value)?.id, look: lookId.value, yaw: currentYaw(), pitch, turning: turning.value }));
const kept = hot?.data || {};
if (kept.look && LOOKS.some((l) => l.id === kept.look)) { lookId.value = kept.look; look = createLook(kept.look); }
if (typeof kept.yaw === "number") yaw = kept.yaw;
if (typeof kept.pitch === "number") pitch = kept.pitch;
if (kept.turning === false) turning.value = false;
paintPage();
const first = SAMPLES.find((s) => s.id === kept.sample) || SAMPLES[0];
setModel(first.make(), first.name, first.id);
mount(App, document.getElementById("app"));
turnFrom = performance.now();
requestAnimationFrame(frame);
