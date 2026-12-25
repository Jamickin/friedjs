# Starters: three whole programs to copy

Each one runs as written: `tests/docs-truth.test.js` takes the code out of
this file and runs it. Copy the nearest, then change it. The reference for
every function is `docs/framework-api.md`.

The paths assume `fried.js` and the `addons/` folder sit beside `index.html`
("Setup" in `CLAUDE.md` says how to get them there). Serve the folder over
HTTP; a page opened from disk can't import modules.

1. [An app that keeps its data](#1-an-app-that-keeps-its-data): a list with
   filters, a page per item, an edit form. fried-db, fried-router.
2. [A game drawn in characters](#2-a-game-drawn-in-characters): title,
   touch controls, light and shadow, fire, a pause menu.
3. [A local server with tools](#3-a-local-server-with-tools): one set of
   tools over HTTP and MCP, a token, a page that updates live.

The `index.html` for the first two (the third has its own):

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My app</title>
<style>html, body, #app { margin: 0; height: 100%; } body { font: 16px system-ui, sans-serif; }</style>
<div id="app"></div>
<script type="module" src="./app.js"></script>
</html>
```

## 1. An app that keeps its data

```js
// starter: list/app.js
import { mount, state, action, ui, css } from "./fried.js";
import { createDatabase } from "./addons/fried-db.js";
import { navigate, router } from "./addons/fried-router.js";

// What must survive a reload goes in a collection; what's only on screen is a state.
const problem = state("");
const db = createDatabase("shopping", ["items"], { onError: () => { problem.value = "Not saved: this browser refused it."; } });
const items = db.collections.items;
const ready = state(false);
const draft = state("");
const filter = state("all");
const edit = state(null); // the item being edited: a copy, so Cancel is easy

const FILTERS = { all: () => true, open: (it) => !it.done, done: (it) => it.done };

const s = css({
  page: "max-width: 480px; margin: 0 auto; padding: 12px;",
  bar: "display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0;",
  row: "display: flex; gap: 8px; align-items: center; border-bottom: 1px solid #ddd;",
  name: "flex: 1; min-width: 0; overflow-wrap: anywhere;",
  btn: "min-height: 44px; min-width: 44px; padding: 0 12px; font-size: 16px;",
  "btn[aria-pressed=true]": "background: #222; color: #fff;",
  field: "display: block; flex: 1; width: 100%; min-width: 0; min-height: 44px; box-sizing: border-box; font-size: 16px;",
  tick: "width: 24px; height: 44px;",
});

const addItem = action("addItem", (e) => {
  e.preventDefault();
  if (!draft.value.trim()) return;
  items.insert({ name: draft.value.trim(), qty: 1, done: false });
  draft.value = "";
});
const setDone = action("setDone", (id, done) => items.update(id, { done }));
const saveEdit = action("saveEdit", (e) => {
  e.preventDefault();
  const { id, name, qty } = edit.value;
  items.update(id, { name: name.trim() || "Something", qty: Number(qty) || 1 });
  leaveEdit();
});
const removeItem = action("removeItem", (id) => { items.remove(id); leaveEdit(); });
const leaveEdit = action("leaveEdit", () => { edit.value = null; navigate("/"); });

function renderFilter(name) {
  return ui("button", { key: "filter-" + name, type: "button", class: s.btn, "aria-pressed": String(filter.value === name),
    onclick: () => { filter.value = name; } }, [name]);
}

function renderItem(it) {
  return ui("li", { key: "item-" + it.id, class: s.row }, [
    ui("input", { key: "tick", type: "checkbox", class: s.tick, "aria-label": "Got " + it.name, checked: it.done,
      onchange: (e) => setDone(it.id, e.target.checked) }),
    ui("span", { key: "itemName", class: s.name }, [it.name, it.qty > 1 && " x" + it.qty]),
    ui("button", { key: "open", type: "button", class: s.btn, onclick: () => { edit.value = { ...it }; navigate("/item/" + it.id); } }, ["Edit"]),
  ]);
}

function ListPage() {
  const shown = items.value.filter(FILTERS[filter.value]);
  return ui("main", { key: "listPage", class: s.page }, [
    ui("h1", { key: "title" }, ["Shopping"]),
    problem.value && ui("p", { key: "problem", role: "alert" }, [problem.value]),
    ui("form", { key: "addForm", class: s.row, onsubmit: addItem }, [
      ui("input", { key: "newName", class: s.field, "aria-label": "New item", placeholder: "Milk", value: draft.value,
        oninput: (e) => { draft.value = e.target.value; } }),
      ui("button", { key: "add", class: s.btn, disabled: !draft.value.trim() }, ["Add"]),
    ]),
    ui("div", { key: "filters", class: s.bar }, Object.keys(FILTERS).map(renderFilter)),
    shown.length === 0 && ui("p", { key: "empty" }, ["Nothing here."]),
    ui("ul", { key: "items", style: "list-style: none; padding: 0;" }, shown.map(renderItem)),
  ]);
}

function EditPage({ params }) {
  const saved = items.value.find((it) => it.id === params.id);
  if (!saved) return ui("p", { key: "gone", class: s.page }, ["That item is gone. ", ui("a", { href: "#/" }, ["Back"])]);
  // (Opened from its address, after a reload: nothing is being edited yet.)
  const it = edit.value && edit.value.id === saved.id ? edit.value : saved;
  const set = (prop) => (e) => { edit.value = { ...it, [prop]: e.target.value }; };
  return ui("form", { key: "editPage", class: s.page, onsubmit: (e) => { edit.value = it; saveEdit(e); } }, [
    ui("label", { key: "nameLabel" }, ["Name", ui("input", { key: "editName", class: s.field, value: it.name, oninput: set("name") })]),
    ui("label", { key: "qtyLabel" }, ["How many", ui("input", { key: "editQty", type: "number", min: 1, class: s.field, value: it.qty, oninput: set("qty") })]),
    ui("div", { key: "editBar", class: s.bar }, [
      ui("button", { key: "save", class: s.btn }, ["Save"]),
      ui("button", { key: "cancel", type: "button", class: s.btn, onclick: leaveEdit }, ["Cancel"]),
      ui("button", { key: "remove", type: "button", class: s.btn, onclick: () => removeItem(it.id) }, ["Remove"]),
    ]),
  ]);
}

const routes = { "/": ListPage, "/item/:id": EditPage, "*": ListPage };
mount(() => (ready.value ? router(routes) : ui("p", { class: s.page }, ["Loading"])), document.getElementById("app"));
db.init().catch(() => { problem.value = "Nothing can be saved in this browser."; }).then(() => { ready.value = true; });
```

## 2. A game drawn in characters

Walk with the arrows (on screen or keyboard) and pick up the embers by the
light of your torch. What to keep when you change it:

- The canvas is an ordinary `ui("canvas")`; everything after that is plain
  functions and plain variables, no `state` or `action`.
- Measure the canvas's **parent**, never the window: a canvas is 300 px wide
  until it is sized, and on a 280 px phone that widens `innerWidth` too.
- Every frame says what is on screen again. A button is drawn and answers
  "was I tapped?" in the same call.
- `gui.nearest` before `gui.tap`: a finger is bigger than a row.
- Things move in whole cells and change a few times a second, never smoothly.

```js
// starter: game/app.js
import { mount, ui } from "./fried.js";
import { createGrid, createGridRenderer } from "./addons/fried-grid.js";
import { createLoop } from "./addons/fried-loop.js";
import { createPointer } from "./addons/fried-pointer.js";
import { createLighting } from "./addons/fried-light.js";
import { createLook, RAMPS, toneOf } from "./addons/fried-look.js";
import { createFire } from "./addons/fried-fire.js";
import { createGridUi } from "./addons/fried-grid-ui.js";

const look = createLook(); // Scratchboard
const gui = createGridUi(look.ui);
const FLAMES = [0x601808, 0xc04010, 0xffa030, 0xfff0a0]; // deep to bright

let canvas, renderer, grid, light, fire, cols = 0, rows = 0;
let screen = "title", walls, embers, player;
let finger = { x: -1, y: -1, down: false };

function newGame() {
  walls = new Uint8Array(cols * rows);
  embers = [];
  player = { x: 2, y: 3, step: 0 };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const edge = x === 0 || y <= 1 || x === cols - 1 || y >= rows - 9;
    walls[y * cols + x] = edge || (x % 6 === 5 && y % 4 !== 0) ? 1 : 0;
  }
  while (embers.length < 5) {
    const x = Math.floor(Math.random() * cols), y = Math.floor(Math.random() * rows);
    if (!walls[y * cols + x] && !(x === player.x && y === player.y)) embers.push({ x, y });
  }
}

function walk(dx, dy) {
  const x = player.x + dx, y = player.y + dy;
  if (screen !== "play" || walls[y * cols + x]) return;
  player = { x, y, step: player.step + 1 };
  embers = embers.filter((e) => e.x !== x || e.y !== y);
  if (embers.length === 0) screen = "won";
}

function drawTitle() {
  grid.clear(" ", 0, look.ground);
  fire.draw(grid, { colors: FLAMES });
  gui.text(Math.floor(cols / 2) - 4, 3, "E M B E R", look.ui.accent);
  if (gui.button("play", Math.floor(cols / 2) - 4, rows - 5, "[ Play ]")) { newGame(); screen = "play"; }
}

function drawRoom() {
  light.clearHeights();
  for (let i = 0; i < walls.length; i++) light.height[i] = walls[i] ? 2 : 0; // walls throw shadows
  light.normals();
  light.ambient(0.04, 0.04, 0.07);
  const flicker = [1, 0.9, 1.1, 0.95][Math.floor(loop.time * 8) % 4]; // in steps, not smooth
  light.point({ x: player.x + 0.5, y: player.y + 0.5, h: 3, radius: 9, color: [1, 0.7, 0.35], power: 1.6 * flicker });
  light.finish();
  for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
    const grain = ((x * 13 + y * 7) % 10) / 10 - 0.5;
    const cell = walls[i] ? look.bare(RAMPS.wall, 0xb0a090, toneOf(light.lum[i]), grain) : look.bare(RAMPS.floor, 0x705840, toneOf(light.lum[i]) * 0.6, grain);
    grid.set(x, y, cell.ch, cell.fg, look.ground);
  }
  for (const e of embers) if (light.lum[e.y * cols + e.x] > 0.1) grid.set(e.x, e.y, Math.floor(loop.time * 4) % 2 ? "*" : "+", 0xffa030);
  grid.set(player.x, player.y, "@", 0xffffff);

  gui.fill(0, 0, cols, 1);
  gui.text(1, 0, "embers left " + embers.length);
  if (gui.button("pause", cols - 8, 0, " Pause ")) screen = "pause";
  gui.fill(0, rows - 8, cols, 8);
  arrow("up", 0, -7, "^", 0, -1); arrow("left", -7, -5, "<", -1, 0); arrow("right", 7, -5, ">", 1, 0); arrow("down", 0, -3, "v", 0, 1);
}

// An arrow is 5 cells wide and 3 rows tall, big enough for a thumb.
function arrow(id, right, up, glyph, dx, dy) {
  const x = Math.floor(cols / 2) - 2 + right, y = rows + up;
  if (gui.region(id, x, y - 1, 5, 3).clicked) walk(dx, dy);
  gui.text(x + 2, y, glyph, look.ui.accent);
}

function drawMenu(x, y, w, h) {
  gui.box(x, y, w, h, { title: screen === "won" ? "All found" : "Paused" });
  if (screen === "pause" && gui.button("resume", x + 2, y + 2, "Back to the room")) screen = "play";
  if (gui.button("quit", x + 2, y + 5, "Title")) screen = "title";
}

const loop = createLoop({
  update() { if (screen === "title") fire.update(loop.time); },
  render() {
    gui.begin(grid, finger);
    if (screen === "title") drawTitle();
    else {
      const menu = screen !== "play", w = 22, h = 8, x = Math.floor((cols - w) / 2), y = Math.floor((rows - h) / 2);
      if (menu) gui.modal("menu", x, y, w, h); // only what is inside it feels a tap
      drawRoom();
      if (menu) drawMenu(x, y, w, h);
    }
    gui.end();
    renderer.draw(grid);
  },
});

const pointer = createPointer({
  toLocal: (x, y) => renderer.cellAt(x, y),
  onDown(p) { finger = { x: p.x, y: p.y, down: true }; },
  onMove(p) { finger = { ...finger, x: p.x, y: p.y }; },
  onUp(p, press) { finger = press.pointerType === "touch" ? { x: -1, y: -1, down: false } : { ...finger, down: false }; },
  onTap(p) { const at = gui.nearest(p.x, p.y); gui.tap(at.x, at.y); },
});

function fit() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement;
  cols = Math.max(24, Math.floor(w / 9)); rows = Math.max(24, Math.floor(h / 18)); // 9 x 18 px cells: readable on a phone
  grid = createGrid(cols, rows);
  light = createLighting(cols, rows);
  fire = createFire(cols, rows, { sources: [{ x: Math.floor(cols / 2) - 6, y: rows - 9, width: 12 }], height: 12, rate: 10 });
  renderer.resize(cols, rows, w, h, devicePixelRatio);
  if (screen !== "title") screen = "title"; // (the room was made for the old size)
}

mount(() => ui("canvas", { key: "view", "aria-label": "Ember, a game", style: "display: block; touch-action: none;",
  ref: (el) => { canvas = el; }, ...pointer.props }), document.getElementById("app"));
document.body.style.background = look.css()["--look-ground"]; // (whole pixels per cell can leave a sliver at the edge)
renderer = createGridRenderer({ canvas });
fit();
addEventListener("resize", fit);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && screen === "play") screen = "pause";
  const to = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (to) walk(to[0], to[1]);
});
loop.start();
```

## 3. A local server with tools

Run `node server.mjs` and open the address it prints. A tool is written
once; the page calls it over HTTP and an AI session calls it over MCP.

```js
// starter: server/server.mjs
import { fileURLToPath } from "node:url";
import { createScore, id, token } from "./addons/server/fried-score.js";
import { createAppServer, createSseHandler } from "./addons/server/fried-serve.js";
import { createToolRegistry, createToolHttpHandlers, obj, str } from "./addons/server/fried-tools.js";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const score = createScore({ dir: here("data"), initialState: () => ({ jobs: [] }) });
const TOKEN = process.env.JOBS_TOKEN || (score.state.token ??= token()); // the same one after a restart
score.save();

const registry = createToolRegistry("jobs", {
  add_job: {
    description: "Add a job to the list",
    input: obj({ title: str("What to do") }, ["title"]),
    run({ title }, caller) {
      // The schema tells the caller what to send; it isn't checked here, so check it.
      if (typeof title !== "string" || !title.trim()) throw new Error("title is empty: say what to do");
      const job = { id: id("job"), title: title.trim(), by: caller.role, done: false };
      score.state.jobs.push(job);
      score.save();
      score.emit("job", "added " + job.title);
      return job;
    },
  },
  finish_job: {
    description: "Mark a job done",
    input: obj({ id: str("The job's id") }, ["id"]),
    run(args) {
      const job = score.state.jobs.find((j) => j.id === args.id);
      if (!job) throw new Error("no job with the id " + args.id);
      job.done = true;
      score.save();
      score.emit("job", "finished " + job.title);
      return job;
    },
  },
});
const { handleList, handleCall } = createToolHttpHandlers(registry);

const app = createAppServer({
  port: Number(process.env.PORT ?? 7777),
  // Whoever this returns is `who` in a route and `caller` in a tool. It needs a `role`.
  auth: (given) => (given === TOKEN ? { role: "owner" } : null),
  // Every path under /api/ asks for the token unless its route says auth: false.
  routes: {
    "GET /api/health": { auth: false, handler: () => ({ ok: true }) },
    "GET /api/state": () => ({ jobs: score.state.jobs }),
    "GET /api/events": createSseHandler(score),
    "GET /api/tools": handleList,
    "POST /api/call": handleCall,
  },
  // Name each file served, so data/ and this file never are.
  staticFiles: {
    "/": { file: here("index.html"), type: "text/html; charset=utf-8" },
    "/page.js": { file: here("page.js"), type: "text/javascript" },
    "/fried.js": { file: here("fried.js"), type: "text/javascript" },
  },
});
const { url } = await app.listen();
console.log(url + "/#" + TOKEN); // (after the #, so it is never sent in a request for the page)
```

```html
<!-- starter: server/index.html -->
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Jobs</title>
<body style="font: 16px system-ui, sans-serif; margin: 12px">
<div id="app"></div>
<script type="module" src="/page.js"></script>
</html>
```

```js
// starter: server/page.js
import { mount, state, action, ui } from "./fried.js";

const TOKEN = location.hash.slice(1);
const jobs = state([]), problem = state(""), draft = state("");

async function api(path, body) {
  const res = await fetch(path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + TOKEN }, body: body && JSON.stringify(body) });
  const answer = await res.json();
  if (!res.ok) throw new Error(answer.error);
  return answer;
}
const load = () => api("/api/state").then((now) => { jobs.value = now.jobs; problem.value = ""; }, (e) => { problem.value = e.message; });
const call = (tool, args) => api("/api/call", { tool, args }).catch((e) => { problem.value = e.message; });

// EventSource can't send a header, so the token goes in the address. After a
// dropped connection it carries on from the last event by itself.
const events = new EventSource("/api/events?token=" + encodeURIComponent(TOKEN));
events.onmessage = load; // e.data is one event as JSON: { seq, at, type, text }

const addJob = action("addJob", (e) => { e.preventDefault(); call("add_job", { title: draft.value }); draft.value = ""; });

function renderJob(job) {
  return ui("li", { key: "job-" + job.id, style: "min-height: 44px; overflow-wrap: anywhere;" }, [
    job.title + " ",
    job.done ? "(done)" : ui("button", { key: "finish", style: "min-height: 44px;", onclick: () => call("finish_job", { id: job.id }) }, ["Finish"]),
  ]);
}

mount(() => ui("main", { key: "page" }, [
  ui("h1", { key: "title" }, ["Jobs"]),
  problem.value && ui("p", { key: "problem", role: "alert" }, [problem.value]),
  ui("form", { key: "addForm", onsubmit: addJob, style: "display: flex; gap: 8px;" }, [
    ui("input", { key: "newJob", "aria-label": "New job", value: draft.value, style: "flex: 1; min-width: 0; min-height: 44px; font-size: 16px;",
      oninput: (e) => { draft.value = e.target.value; } }),
    ui("button", { key: "add", style: "min-height: 44px;" }, ["Add"]),
  ]),
  ui("ul", { key: "jobs", style: "padding-left: 20px;" }, jobs.value.map(renderJob)),
]), document.getElementById("app"));
load();
```

The MCP server is a second, small process that asks the first one; the AI
tool starts it (`claude mcp add jobs -e JOBS_TOKEN=... -- node /path/to/mcp.mjs`).
Nothing but the protocol may be printed on its stdout: log with
`console.error`.

```js
// starter: server/mcp.mjs
import { createMcpStdioServer } from "./addons/server/fried-tools.js";

createMcpStdioServer({
  url: process.env.JOBS_URL || "http://127.0.0.1:7777",
  token: process.env.JOBS_TOKEN || "",
  serverInfo: { name: "jobs", version: "1.0.0" },
  instructions: "A shared list of jobs.",
});
```
