# fried.js: how to build with it

fried is a small JavaScript UI framework: plain ES modules, run by the
browser as they are, with no build step and no special syntax. This is a
whole app:

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>To do</title>
<div id="app"></div>
<script type="module" src="./app.js"></script>
</html>
```

```js
// app.js
import { mount, state, action, ui, css } from "./fried.js";

const tasks = state([{ id: 1, text: "Try fried", done: false }]);
const draft = state("");

const s = css({
  page: "max-width: 480px; margin: 0 auto; padding: 12px; font: 16px system-ui;",
  field: "font-size: 16px; min-height: 44px; min-width: 0;",
  btn: "min-height: 44px; min-width: 44px; max-width: 100%; overflow-wrap: anywhere;",
  "btn:disabled": "opacity: .4;",
});

const addTask = action("addTask", (e) => {
  e.preventDefault();
  tasks.value = [...tasks.value, { id: Date.now(), text: draft.value, done: false }];
  draft.value = "";
});
const toggleTask = action("toggleTask", (id) => {
  tasks.value = tasks.value.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
});

function renderTask(t) {
  return ui("li", { key: "task-" + t.id }, [
    ui("button", { key: "tick", class: s.btn, onclick: () => toggleTask(t.id) }, [t.done ? "[x] " : "[ ] ", t.text]),
  ]);
}

mount(() => ui("main", { key: "page", class: s.page }, [
  ui("form", { key: "addForm", onsubmit: addTask }, [
    ui("input", { key: "newTask", class: s.field, "aria-label": "New task", value: draft.value, oninput: (e) => { draft.value = e.target.value; } }),
    ui("button", { key: "add", class: s.btn, disabled: !draft.value }, ["Add"]),
  ]),
  tasks.value.length === 0 && ui("p", { key: "empty" }, ["Nothing to do."]),
  ui("ul", { key: "tasks" }, tasks.value.map(renderTask)),
]), document.getElementById("app"));
```

A state's `.value` is read in the view and reassigned (never changed in
place) to redraw. `ui(tag, props, children)` describes an element; fried
changes only what differs, so a field keeps its focus and cursor.

**Before writing UI code**, read "The core" and "Traps" in
`docs/framework-api.md`, then the sections of the modules you use: its
contents list says when to reach for each. `docs/starters.md` has three
whole programs to copy: an app that saves its data, a character game, a
local server with tools for an AI.

## What there is

`fried.js` is all an app needs: `state`, `action`, `ui`, `uid`, `mount`,
`css`, `onCss`, `cssVar`, `onRender`, `nextTick`; for convenience `store`, `derived`,
`render`, `VERSION`; and for a page too big to redraw whole, `createRoot`,
`island`, `effect`. **Don't invent framework functions**: lists, conditions
and timers are plain JavaScript. Everything else is optional, in `addons/`:

- **Pages**: `fried-db.js` (saved data), `fried-router.js` (screens and
  addresses), `fried-virtual.js` (a list of a few hundred rows or more),
  `fried-preload.js`, `fried-raise.js` (a loading screen that is the page itself) and
  `fried-wash.js` (a wave that washes it off into the page or the game).
- **Engines by one name**, each a door to a few of the parts below: `fried.band.js`
  (sound), `fried.fall.js` (physics), `fried.flow.js` (water), `fried.burn.js` (fire),
  `fried.drive.js` (cars), `fried.land.js` (maps), `fried.glow.js` (light),
  `fried.clay.js` (3D models), `fried.camera.js` (where a game is seen from: use it, don't write another). "The names" in `docs/framework-api.md`.
- **Screens made of characters** (a game, a visualisation, anything that
  moves every frame): `fried-grid.js`, `fried-loop.js`, `fried-pointer.js`,
  `fried-grid-ui.js`, `fried-raster.js`, `fried-light.js`, `fried-relief.js`, `fried-look.js`, `fried-backing.js`, `fried-smooth.js` (from 8-bit to smooth),
  `fried-cycle.js`, `fried-fire.js`, `fried-burst.js`, `fried-fluid.js`, `fried-swell.js`, `fried-elements.js`, `fried-sound.js`, `fried-engine.js`, `fried-foley.js`, `fried-comic.js` (physics' sounds as words, BOOM and SPLASH), `fried-pops.js`, `fried-board.js`, `fried-rings.js` (round what is chosen), `fried-riff.js`, `fried-terrain.js`, `fried-atlas.js`, `fried-atlas-looks.js`, `fried-minimap.js`, `fried-atlas-tilt.js`, `fried-ornate.js`, `fried-gilt.js`, `fried-march.js`,
  `fried-mesh.js`, `fried-maps.js`, `fried-shadows.js`, `fried-reflections.js`, `fried-far.js`, `fried-fine.js`, `fried-card.js`, `fried-painter.js`, `fried-camera.js` and `fried-camera-hands.js` (an eye that glides, and the fingers, mouse and keys for it), `fried-layer.js`, `fried-shutter.js`, `fried-reel.js`, `fried-tape.js`, `fried-front.js` (settings for a person, and versions of their own; `fried.fall.front.js` is the one for physics), `fried-panel.js` (for testing any of these), `fried-peek.js`, `fried-day.js`. Use `fried-look.js` for any new one
  unless the owner asks for another style.
- **Rules of a game, no pictures**: `fried-body.js` (weight, bounce, grip, air),
  `fried-solid.js` (crates, planks, hulls with corners),
  `fried-blast.js` (what goes off),
  `fried-pressure.js` (the air after that, which pulls back),
  `fried-current.js` (streams, swirls, tides),
  `fried-sea.js` (a sea in 3D, open or off a coast; `fried-sea-mesh.js` draws it),
  `fried-hulls.js` (ships, rafts and wharves in 3D, made of parts, that float, flood and break), with
  `fried-shipyard.js` (one from a list), `fried-shot.js` (round shot) and `fried-hulls-mesh.js` (draws them),
  `fried-break.js` (what comes apart where it is hit),
  `fried-float.js` (what floats, fills and sinks),
  `fried-materials.js` (what oak, iron, glass and the like weigh, hold and cost to
  break: take numbers from it, don't make them up; `fried-materials-facts.js` has
  the sources),
  `fried-minds.js` and `fried-drivers.js` (those who decide for themselves),
  `fried-world.js`, `fried-zones.js`, `fried-world-edit.js`, `fried-world-mesh.js` and `fried-shape.js` (maps as plain data, and what happens in them).
- **Text, sites, records**: `fried-epub.js`, `fried-lexicon.js`,
  `fried-forge.js`, `fried-brain.js`.
- **A local server**, in `addons/server/`, Node only: `fried-score.js`,
  `fried-serve.js`, `fried-tools.js`, `fried-proc.js`.
- **Tests with no browser**: `fried-probe.js`, `tests/helpers/mini-dom.js`.

`examples/` has working pages for many of them.

## Conventions

- **Phones first.** Nothing wider than 280 px, things to tap at least 40 px
  tall. What moves moves in steps, 8-bit, never smoothly.
- **Give a static `key` to every `ui(...)` call you might edit later**
  (`"resetBtn"`): the patcher finds it by that. Only list items get a key
  built from data (`"item-" + it.id`), and they always need one.
- **Name every `action` for what it does**, once per file.
- **Write what a `.map()` draws as a named top-level function** and pass it
  by name: `items.value.map(renderItem)`. The patcher finds it by that name.
- **Give children as an array written in place**, one text child included:
  `["Save"]`, not `"Save"`. Edits to it stay small.
- **In a frame loop or a pointer callback use plain functions**, not
  `action()`, which asks for a redraw on every call.
- **Run the app before you say it works**: serve it, open it at 280 and 390
  px wide, use it, look for errors in the console.

## Small edits: patch, don't rewrite

`npm run map -- path/to/app.js` lists what a file holds (states, actions,
keys, templates, CSS rules, tools, routes) for far less than reading it, and
flags a key used twice: an op on one lands on the **last**. Then
use `tooling/patcher.js` ("Patch API" in `docs/framework-api.md`):

- by `key`: `setPropValue`, `setProp`, `setChildText`, `addChild`,
  `moveChild`, `removeChild`, `replaceChild`. The same key in two templates needs the
  template's name as the last argument, `within`.
- by the name of a `.map()` function, for every row at once:
  `addTemplateChild`, `setTemplatePropValue`, `setTemplateProp`.
- by the name of a declaration: `addImport`, `setConst`,
  `addStatementAfter`, `removeStatement`,
  `replaceFunction`, `renameSymbol`, `setCssRule`, `removeCssRule`.
- in a server file or a roster: `addTool`, `removeTool`,
  `setToolDescription`, `setToolInput`, `addRoute`, `removeRoute`,
  `addRosterAgent`.
- `patch` for several at once, `validate` before writing the result.

**`setProp` and `setTemplateProp` take source text, not a value**:
`"bold"` goes in as a variable called bold, `validate` passes it, and the
page breaks. Use `setPropValue` and `setTemplatePropValue` unless the value
has to be an expression. When no op fits, edit by hand and say so.

## In another app

The app keeps its own copies of the files it uses, listed in its
`fried.json`; `node tooling/fried-sync.mjs /path/to/the/app` copies them
("Copying fried into an app" in `docs/framework-api.md`); with `"needs": true`
in it, what those files import comes along. Never edit a copy:
the next sync writes over it. Fix it here, or, for what only that app wants,
make a changed copy ("Changed copies", same file).

## Changing fried itself

- `npm test`, `npm run stress` and `npm run build` must pass. After touching
  `fried.js` or `tooling/patcher.js`, run `npm run bench` and compare with
  `evolution/baseline.md` (within 25%).
- `tests/docs-truth.test.js` fails when a doc names something that doesn't
  exist, an export isn't documented, or an example doesn't run. Fix the doc,
  not the test.
- `VERSION` in `fried.js`, the version in `package.json` and the top of
  `CHANGELOG.md` are the same number.
- Other apps carry copies: don't rename or remove an export, change the order
  of arguments, or change a default they can see.
- `app.js`, `index.html`, `style.css`, `server.js`, `server-prod.js` and
  `tooling/dev-server.mjs` are fried's own dashboard, not a place to start
  an app.
- Limits found by testing are in `docs/known-limitations.md`; why things are
  as they are, in `evolution/EVOLUTION.md` and `docs/MERGE.md`.

## Friction

When fried gets in your way (an edit no op can express, an error that didn't
help, something you expected and had to work around), log one line before
moving on: fried changes on that evidence. One line an obstacle, not one a
retry, and never file contents, tokens or secrets.

```
npm run friction -- --want "<goal>" --tried "<what you ran>" --error "<exact error>" \
  --workaround "<what you did>" --file <path> --op <op>
```

In an Orchestra task use the `fried_friction` tool if you have it. With
`FRIED_FRICTION_LOG` set to a file (and `FRIED_CONSUMER`, `FRIED_AGENT` to say
who), lines go there and every patcher call logs its outcome too. `npm run digest -- --since 7d` ranks them
(`evolution/README.md`).

## Setup

```
npm install   # for tooling/patcher.js and the build; fried.js itself needs nothing
npm start     # serves this folder at http://localhost:3000 (PORT=..., and
              # HOST=0.0.0.0 to open it on a phone on the same Wi-Fi)
```

A page opened from disk (`file://`) can't import modules: serve it.
