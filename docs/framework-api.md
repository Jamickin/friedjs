# fried.js — API reference

Plain JavaScript, no new syntax, no build step. Read "The core" below, then
only the sections of the modules you use: each has a `## <file name>`
heading, so `sed -n '/^## fried-db.js/,/^## /p' docs/framework-api.md`
prints one. Whole programs to copy are in `docs/starters.md`. Import paths
are written as from an app beside `fried.js` and the `addons/` folder.

## Contents

| Module | Reach for it when |
| --- | --- |
| **Pages** | |
| `fried.js` | always: `state`, `ui`, `mount`, `action`, `css` (The core; Traps; More fried.js exports) |
| `createRoot`, `island`, `effect` (Scoped roots) | the page is big enough that redrawing all of it on every keystroke is slow |
| `fried-db.js` | something must still be there after a reload |
| `fried-virtual.js` | one list has a few hundred rows or more |
| `fried-router.js` | the app has more than one screen, or Back should work |
| `fried-preload.js` | screens are loaded with `import()` and should all be in before the first tap |
| `fried-raise.js` | the wait before an app or a game is long enough to be seen: the screen to come is laid as it arrives |
| `fried-wash.js` | a loading screen, a title or a curtain should go off the page in a wave |
| **Engines by one name** | |
| `fried.band.js`, `fried.fall.js`, `fried.flow.js`, `fried.burn.js`, `fried.drive.js`, `fried.land.js`, `fried.glow.js`, `fried.clay.js`, `fried.camera.js` (The names) | a game wants sound, physics, water, fire, cars, maps, light, 3D models or a camera, and one import for each |
| **Screens made of characters** | |
| `fried-grid.js` | always, for these: the cells, and the canvas that shows them |
| `fried-loop.js` | something moves by itself |
| `fried-pointer.js` | taps, holds and drags on a canvas |
| `fried-camera.js` | a game is seen from somewhere, in 3D or on a flat map: zoom, follow, frame, shake, come back |
| `fried-camera-hands.js` | fingers, mouse and keys move that camera |
| `fried-look.js` | always, unless the owner asks for another style: which glyph and ink a thing gets |
| `fried-backing.js` | a switch for background colours: some of each thing's colour behind its characters, or none |
| `fried-grid-ui.js` | words, buttons, menus and fields in the grid |
| `fried-raster.js` | shapes: lines, ellipses, polygons, at any size |
| `fried-light.js` | lamps, lit sides and shadows; a sun over a whole map, so that a flat picture seen from above gets depth |
| `fried-relief.js` | a figure seen from the side: a flat sprite made round, with a sun and lamps on it |
| `fried-smooth.js` | one setting from 8-bit steps to smooth, for everything that moves; a game's settings can offer it |
| `fried-cycle.js` | water, rain, a glow: colours that flow through a still drawing |
| `fried-fire.js` | fire, sparks, embers, smoke |
| `fried-burst.js` | an explosion: a ball of fire, sparks, smoke, a burnt patch |
| `fried-fluid.js` | water you can stir: currents, waves, ink, a sea |
| `fried-swell.js` | the edge of a sea seen from the side, and what floats on it |
| `fried-elements.js` | fire, water and light that act on each other: a candle, a spill, a burning floor, walls |
| `fried-riff.js` | music as lines of text, on the beat: riffs, players that come and go, a tempo |
| `fried-comic.js` | a game with physics should show its sounds as a comic does: BOOOOM behind a cannonball, SPLASH, CRACK, CLANG, by what it is made of and how hard |
| `fried-pops.js` | any word that jumps out of the picture, or trails behind what flies: HIT, DAMAGED, LEVEL 2 |
| `fried-board.js` | big letters made of characters, over a game's picture, without drawing that picture again |
| `fried-rings.js` | a ring on the ground round what is chosen, a target, what can be upgraded, how far a gun reaches |
| `fried-foley.js` | the sounds of things that hit, by weight and speed: swing, hush, thud, slap, splash, roll, combo steps, and a blast |
| `fried-sound.js` | sounds: short ones, ones that last and bend, heard near or far and behind walls; no files |
| `fried-engine.js` | the sound of an engine from its numbers, and how its revs rise and fall: a minibus, a small car, a diesel, a V8, a single, or your own |
| `fried-world.js` | maps as plain data, from the side, from above and in 3D: placed by hand, filled in by rules, endless if you like |
| `fried-zones.js` | places where something can happen: an eagle when somebody comes near |
| `fried-world-edit.js` | changing a map: place, move, undo, as text, what differs |
| `fried-world-mesh.js` | a `fried-world` in 3D, with anybody's models in it |
| `fried-shape.js` | where something is, as plain data, and dice that always fall the same way |
| `fried-terrain.js` | ground with height, known only in places: a map to uncover, hills to tilt and turn |
| `fried-atlas.js` | any map drawn from above: pan, zoom, turn, names, marks, ways; the look is swapped |
| `fried-atlas-looks.js` | what a map is drawn in: characters, a town plan, ink, relief, radar, blocks |
| `fried-minimap.js` | the small map in the corner that goes along with somebody, square or round |
| `fried-atlas-tilt.js` | the same map on a table, tipped back, with its hills standing up |
| `fried-ornate.js` | worked metal: an old game's frame, scrolls, studs and rings, lit from one side |
| `fried-gilt.js` | fried's own look for a UI: frames, bars, marks, names and a wall of knotwork, in characters |
| `fried-march.js` | a 3D scene made of simple shapes, seen from any angle |
| `fried-mesh.js` | a 3D model from an STL file |
| `fried-maps.js` | bricks, boards, metal: pictures on a fried-mesh model, for its light as much as its colour |
| `fried-shadows.js` | models of a fried-mesh scene throw shadows on each other and on the ground, from its own sun and lamps |
| `fried-reflections.js` | wet roads, puddles, water, windows and polished things in a fried-mesh scene show what is round them; rain as one number |
| `fried-far.js` | a big scene for fried-mesh, seen a long way: far things drawn plainer |
| `fried-fine.js` | smaller characters where a picture shows what is far off |
| `fried-card.js` | a `fried-mesh` scene in many small characters, drawn by the graphics card, on a desktop or a phone |
| `fried-painter.js` | a `fried-mesh` scene drawn by the processor or the card, whichever turns out quicker where it is seen |
| `fried-layer.js` | a camera that runs over a world of characters: sheets that slide, near and far ones at speeds of their own |
| `fried-shutter.js` | speed: a picture that rushes past smears along the way it goes |
| `fried-reel.js` | a cut scene or title sequence: timed shots, skippable |
| `fried-tape.js` | a cut scene too dear to work out live: recorded, then played back |
| **Those who decide for themselves** | |
| `fried-minds.js` | anything with a mind: traits from a seed, whose turn it is to think |
| `fried-drivers.js` | cars in a game that follow, stop, give way, change lane, get fed up and hear a hoot |
| `fried-body.js` | things with weight: they fall, bounce, roll, slide, stick, squash, fly as a disc or a glider does, float, fall asleep, are hit and knock into each other |
| `fried-materials.js` | what things are made of: real weights, strengths and toughnesses for oak, iron, glass and 24 more |
| `fried-materials-facts.js` | where each of those numbers comes from |
| `fried-solid.js` | things with corners: crates, planks, walls and hulls that stack, slide, tip over and are hit |
| `fried-break.js` | things that come apart where they are hit, into pieces with their own weight |
| `fried-blast.js` | something goes off: a push that falls off with distance, and barrels that set each other off |
| `fried-pressure.js` | the air after a blast: it pulls back what was pushed, from real speed to slow and heavy; what it does anywhere, for smoke, windows, camera and ears |
| `fried-float.js` | what the water does to things: they float, tilt, drift, fill by a hole and sink |
| `fried-sea.js` | a sea in 3D, open or off a coast: one sum of waves that the picture, a hull and a splash all ask, from a wind or by hand |
| `fried-sea-mesh.js` | drawing it, from the deck or from above, as models for fried-mesh and fried-card |
| `fried-hulls.js` | ships, rafts, wharves and walls in 3D, made of parts: they float, heel, flood, break where they are hit, and sink |
| `fried-shipyard.js` | a ship as a list of planks: everything else about her is worked out, and what is wrong with her is said in words |
| `fried-shot.js` | round shot in flight, and what it does to her |
| `fried-hulls-mesh.js` | drawing all of that, as models for fried-mesh and fried-card |
| `fried-current.js` | water or air that goes somewhere: streams, swirls, tides |
| **Text, sites and records** | |
| `fried-epub.js` | reading an EPUB book as plain paragraphs |
| `fried-lexicon.js` | names in a text that can be tapped, a note for each |
| `fried-forge.js` | building an ordinary website from sections with settings |
| `fried-brain.js` | a work log that AI sessions write and read back |
| **A local server (Node only)** | |
| `fried-score.js` | state in one JSON file, and an event log |
| `fried-serve.js` | an HTTP server with a token, routes and live events |
| `fried-tools.js` | tools for a page and for an AI (MCP), written once |
| `fried-proc.js` | running an AI CLI or a check, line by line |
| **Working on an app** | |
| `patcher.js` (Patch API) | a small edit to a file you'd rather not rewrite |
| `fried-map.mjs` (fried.map) | what a file holds, without reading it all |
| `fried-sync.mjs` (Copying fried into an app) | an app in another folder needs fried, or a newer one |
| `fried-custom.mjs` (Changed copies) | one app wants a module to be different, and the others don't |
| `fried-front.js` | a person should turn an engine's settings on a screen and keep versions of their own |
| `fried.fall.front.js` | that screen for physics: weight, bounce, what it's made of, gravity |
| `fried-panel.js` | a game is being made and needs switches, sliders, slow motion, the time of day and timing that players never see |
| `fried-peek.js` | a menu stands before the very thing its slider changes, and should make way while it is moved |
| `fried-day.js` | the hour of a day in words, on a clock, as a colour, or as a slider |
| `fried-probe.js` | testing a grid app with no browser: a mouse, a clock, the screen as text |
| `tests/helpers/mini-dom.js` (Scoped roots) | testing a `ui(...)` page with no browser |

## The core

```js
import { mount, state, action, ui, uid, css, cssVar, onRender } from "./fried.js";
```

- `state(initial)` -> a reactive box. Read the current value with `.value`.
  Reassigning `.value` (not mutating it in place) triggers a re-render.
  Setting the same value is a no-op (no re-render).
- `action(name, fn)` -> wraps `fn` so the app re-renders after it runs.
  `name` is never used at runtime; it exists purely so a later patch can
  find this exact action by searching for `action("name", ...)`. Always
  name actions descriptively and uniquely within a file.
- `ui(tag, props, children)` -> builds a lightweight **virtual node**
  (a plain object), not a real DOM element -- the actual `document.
  createElement`/`createElementNS` call only happens later, and only for
  the parts of the tree that `mount()`'s diff decides are genuinely new,
  not for anything being reused from the previous render. `svg`, `path`,
  `circle`, `g`, `rect`, `line`, `polygon`, `polyline`, and `text` tags are
  created in the SVG namespace automatically -- an ordinary `ui("svg",
  ...)`/`ui("circle", ...)` tree just works. An `<img>` gets
  `loading: "lazy", decoding: "async"` merged in by default (override by
  passing your own). A non-`button`/`a` element with an `onclick` prop gets
  `role: "button", tabIndex: 0` merged in by default, so a clickable `div`
  is keyboard-reachable and announced correctly without having to remember
  to add those yourself -- pass your own `role`/`tabIndex` to override.
  `props` is a plain object: `onclick`/`onchange`/`oninput`/etc. (lowercase,
  matching the native DOM event name) take a function, `class` sets the
  class name, `checked` sets checked, `value` sets the input value,
  anything else becomes an HTML attribute. `props.key`, if given, is both
  how the reconciler tracks this element across re-renders in a list AND
  how a later patch addresses this exact call site -- give a **static**
  string key (not one built from per-item data) to anything you might want
  patched later; use a per-item value (an id, an index) only for actual
  list items, where patch-addressability isn't the point. The key is also
  mirrored onto the real element as a `data-fried-key` attribute once it's
  created, kept in sync across renders, handy for a test/devtools selector
  (`[data-fried-key="resetBtn"]`).
  `props.ref`, if given, is a function called with the real element once
  it's created; if a later render passes a different `ref` function, the
  old one is called with `null` and the new one with the element, and
  removing the prop calls the old one with `null`. (An arrow written in
  the view is a different function on every render, so it is called on
  every render.) Keep the element there, and measure it once the page has
  been drawn: after `mount()` returns, in `nextTick` or in an `onRender` hook.
  `children` is an array of strings, numbers and other `ui(...)` results;
  a list inside it is flattened, and `null`, `undefined`, `true` and
  `false` draw nothing, so `items.map(renderItem)` and `wrong && ui(...)`
  both go straight in.
  An attribute whose value is `false`, `null` or `undefined` is left off
  (`disabled: !ready`).
- `uid()` -> a random id string, handy for giving list items a stable key.
- `mount(rootFn, element)` -> calls `rootFn()` to build the (virtual) tree,
  materializes and appends it into `element` on the first call, and on
  every later re-render **diffs** the new virtual tree against the live
  DOM (via keyed reconciliation, with a fast path for a same-length
  identical-key sequence and a prefix/suffix trim before falling back to a
  full keyed-Map pass for a genuine reorder) instead of rebuilding from
  scratch -- only the parts that actually changed get a real DOM
  operation.
- `onRender(fn)` -> registers a hook called after every render of the
  `mount()` page (not of a scoped root) with timing
  info: `{ tTree, tHydrate, tTotal, timestamp }` (`tTree` = time to build
  the new element tree, `tHydrate` = time to diff it into the live DOM).
  Returns an unsubscribe function. Useful for perf instrumentation, not
  needed for a typical app.
- `nextTick(fn?)` -> runs `fn` (or resolves a promise, if no `fn`) after
  the current render batch flushes.
- `css(rules)` -> a tiny CSS-in-JS engine. `rules` is `{ name: "decl;" }`;
  returns `{ name: "generatedClassName" }`. Injects one `<style>` tag.
  On an element with two classes that set the same thing, **the one written
  later wins**: later in its block, or in a file read later (a file is read
  after the ones it imports, so an app's class goes over its kit's). The
  order in `class` doesn't matter. The same block again gives the same
  classes, so a component may call `css(...)` on every draw and the
  stylesheet doesn't grow; a block with anything changed in it is a new one,
  all its classes too, so give a value that keeps changing to `style` or
  `cssVar()`. (Until 0.41.0 a class was shared with whichever file had used
  the same words first, and lost to everything between.) Two more kinds of
  key (0.6.0), neither of which adds a name to the returned map:
  `"btn:hover"`, `"row::after"`, `"item:not(:last-child)"` (and, since
  0.27.0, `"tab[aria-current=page]"`) are a state or pseudo-element of the
  class named before the first colon or bracket (which must be
  a plain key of the same call); `"@keyframes blink"` or `"@media (...)"` is
  an at-rule, inserted once, verbatim, its value being the rule's body.
  Since 0.27.0, `"bar@(min-width: 640px)"` changes the class named before
  the `@` at that width (any media query in the brackets), the way a
  utility framework's `sm:` prefix does.
- `onCss(fn)` -> calls `fn(selector, declarations)` for every class `css()` has
  made and every one to come, states too (`.f3:hover`), and returns a stop
  (0.38.0). It's how a whole-app look dresses what already reads the same, from
  one place: hear every rule with an edge, and give those selectors a rule of
  your own. At-rules and width keys aren't told of.
- `cssVar(name, value?)` -> gets (no `value`) or sets a CSS custom property
  on `documentElement` directly. Setting one costs **zero re-renders** --
  it's a plain style write, not framework state.

That's the whole API you need to write an app. Everything else in an app --
arithmetic, `.filter()`, `.map()`, `.sort()`, ternaries, template literals --
is just JavaScript the model already knows fluently, not something this
framework has to define.

## Traps

Mistakes that draw something wrong rather than stop. Look in the console
too: some are said there.

- **Props always come second.** `ui("p", ["Hello"])` draws an empty
  paragraph; write `ui("p", {}, ["Hello"])`.
- **A view returns one node**, not an array. Wrap it in a `div`.
- **Attributes have their HTML names**: `class`, `for`, `aria-label`,
  `tabindex`, never `className` or `htmlFor`.
- **`style` is a string** (`"height: 40px"`). An object is written as
  `[object Object]`.
- **A clickable `div` is only nearly a button.** Tab reaches it and Enter
  and Space press it, but it can't be `disabled` or send a form. Use a real
  `button`.
- **`0 && ...` draws a 0.** Write `items.value.length > 0 && ui(...)`.
- **`state` sees reassignment only.** `list.value.push(x)` in an `action`
  does redraw a `mount()` page, but no scoped root and no `derived`; write
  `list.value = [...list.value, x]` and it always works.
- **Two `css` classes on one element: the later written wins**, whatever
  their order in `class`. Put `danger` below `btn` in the block.
- **`"name:hover"` in `css` needs `name`** as a key of the same call,
  or the rule is dropped.
- **Every submit button submits.** A button in a form that isn't the one that
  sends it needs `type: "button"`, and `onsubmit` needs
  `e.preventDefault()`, or the page reloads.
- **An iPhone zooms into a field whose text is under 16px.** Give inputs
  `font-size: 16px`.

## More fried.js exports -- conveniences, not required

`fried.js` also exports these. An app never needs them; they exist for
convenience and tooling.

- `store(initial)` -> an object with one reactive property per key of
  `initial` (`s.count` reads, `s.count = 2` writes and re-renders), built
  from one `state(...)` per key. Keys added later are not reactive.
- `derived(deps, fn)` -> a read-only `{ value }` that calls `fn()` lazily
  and caches the result until one of the `deps` (an array of `state`s)
  has a different `.value` than at the last read.
- `render()` -> runs one render of the mounted tree synchronously, right
  now, instead of waiting for the batched re-render that `state`/`action`
  schedule. Does nothing before `mount()`. Mostly for tests and
  benchmarks.
- `VERSION` -> the fried.js version string (e.g. `"0.2.0"`), kept equal to
  `package.json`'s `version` and the top `CHANGELOG.md` entry.

## Scoped roots -- createRoot, island, effect (0.27.0)

`mount()` keeps one root that redraws the whole tree on every state change
and every action (see `docs/known-limitations.md`'s whole-tree entry). A
large app (Pivot: a header, a composer, a day of notes, a sidebar) draws
each area as its own scoped root instead. While a scoped root runs, every
`state` it reads is recorded, and it runs again only when one of those is
set -- not on every action, and not when a sibling area changes.

```js
import { createRoot, island, effect } from "./fried.js";
```

- `createRoot(fn, el)` -> `{ render, destroy, element }`. Draws `fn()` into
  `el` now and again whenever a state it read is set (several changes in
  one tick draw once). It follows what it reads on each run, so a branch
  it stopped taking no longer redraws it. `render()` runs it now;
  `destroy()` stops it and empties `el`. An in-place mutation that never
  sets a `state` does not redraw a scoped root: reassign `.value` (as
  fried-db's collections do), or call `render()`.
- `island(key, fn, props?, tag?)` -> a node for a parent's tree. The parent
  draws the element (`tag`, default `"div"`, with `props`) and never touches
  its children; the island's own root draws `fn()` inside it, starting when
  the element is made and stopping once it has left the page. `key` names
  the island and must be unique on the page. The island redraws on the
  states it reads, not when its parent redraws, so read data from `state`s,
  not from variables the parent passes in.
- `effect(fn)` -> `stop`. Runs `fn` now and again whenever a state it read
  is set, after the screen has been drawn. If `fn` returns a function, that
  is called before the next run and when `stop()` is called. For side
  effects (saving, a document title, a timer), not for drawing.
- `own: true` on a `ui(...)` node (what `island` sets) tells the renderer
  the element's children belong to another root.

```js
const draft = state(""), notes = state([]);
createRoot(() => ui("main", { key: "page" }, [
  ui("ul", { key: "list" }, notes.value.map(renderNote)),
  island("composer", () => ui("input", { key: "box", value: draft.value,
    oninput: (e) => { draft.value = e.target.value; } })),
]), document.getElementById("app"));
// typing redraws only the composer; adding a note redraws only the page
```

**Fields** (0.27.0, every root, `mount()`'s too): a field's `value` is
written when the app changes it, and held back in two cases: while a phone
keyboard (or any IME) is mid-word, and while the field has focus and the
app's value is a non-empty start of what is typed (the app is behind the
typing). A focused field that the app clears, or into which it puts a
suggestion, takes the change; when the text after the cursor is unchanged
the cursor stays before it.

**TypeScript** (0.27.0): `types/fried.d.ts` and `types/fried-router.d.ts`
describe `fried.js` and the router for a consumer written in TypeScript.
They sit in `types/` rather than beside the code, so fried's own
JavaScript check keeps reading the code itself. A consumer gives its
bundler and its type checker the same name for each, for example in
Vite `resolve.alias` `{ fried: ".../fried.js" }` and in tsconfig `paths`
`{ "fried": [".../types/fried.d.ts"] }`. fried itself stays plain
JavaScript, and `tests/types.test.js` keeps the types in step with it.

**Testing screens without a browser** (0.27.0): `tests/helpers/mini-dom.js`
is a small DOM for Node: `installMiniDom()`, `installMiniWindow(url)` (an
address and history for fried-router), `findAll(node, test)` and
`settle()` (lets fried's batched redraws run). It is enough to draw a
screen, dispatch `input` and `submit` events and read what changed; types
are in `types/mini-dom.d.ts`.

## fried-db.js — optional persisted, reactive collections

```js
import { createDatabase } from "./addons/fried-db.js";
```

```js
const db = createDatabase("shopping", ["items"], {
  onError: () => { trouble.value = "Not saved: this phone's storage is full."; },
});
const items = db.collections.items;
await db.init();                                 // read what was saved
if (!items.value.length) items.insert({ name: "Milk", done: false });
// in a view: items.value.map(renderItem); in a handler:
items.update(item.id, { done: true });
```

- `createDatabase(name, collectionNames, { onError }?)` -> `{ init, saved,
  collections }`. `init()` opens IndexedDB (creating one object store per
  collection, keyed by `id`, on first use) and returns a promise that
  resolves once each collection's data has loaded into memory. Until then
  every collection reads as empty, so wait for it before you take "empty" to
  mean "a first visit". It rejects where the browser keeps storage from the
  page; the collections then work in memory only, and calling `init()`
  again tries again.
- `collections[name]` -> a reactive array-backed store: `.value` (current
  array, synchronous, no `await`), `.insert(item)`, `.update(id, changes)`,
  `.put(item)`, `.remove(id)`, `.bulkInsert(items)`, `.clear()`.
  `.update` changes the fields you give and returns the changed item, or
  does nothing and returns `undefined` when none has that id; `.put` saves
  under the item's id either way: it replaces the one with that id (whole,
  not merged) or adds the item when there is none, so a single saved
  document (a game's save, a setting kept by name) needs no "is it there
  yet?" check. `.insert` and `.put` return the item, with its id. Every
  mutator is an `action` under the hood (auto-generated name like
  `db.notes.insert`): it updates the in-memory `state` instantly
  (triggering a re-render) and flushes to IndexedDB in the background. A
  write made before `init()` is kept and sent once the database is open.
- **Only these calls save.** Changing an item in place
  (`items.value[0].done = true`, `item.tags.push("x")`) or assigning
  `items.value = [...]` changes what is in memory, redraws nothing or only
  that, and is gone after a reload. Write `items.update(id, { tags:
  [...item.tags, "x"] })`.
- **Saved or not.** `await db.saved()` is `true` once everything written so
  far is on the disk, and `false` when something was refused; it tries what
  was refused once more, so it is also what a "Try again" button calls.
  `onError(error, collectionName, item)` hears of each refusal as it
  happens: storage full (`error.name === "QuotaExceededError"`), an item
  holding something that can't be stored, such as a function
  (`"DataCloneError"`; the others written with it are saved), or storage
  that never opened (said once). `item` is there when it was about one item.
  Without `onError` it goes to the console.
- **What an item may hold:** anything a browser can clone: dates, `Map`s,
  `Blob`s and `undefined` come back as they were; functions and DOM
  elements are refused. An id is a string or a number, and `5` and `"5"`
  are two ids: one read from the page's address or a `data-` attribute is a
  string.
- IDs are generated client-side if not supplied on insert, in the order the
  items were added, so they come back in that order. Items with ids of your
  own come back sorted by id (numbers before strings), so sort by a field
  when order matters. A collection added to a database that already exists is
  made the next time it opens.
- **Two tabs.** Each keeps its own copy and shows only its own changes until
  it is reloaded. `.update` puts its fields on top of what the other tab
  saved, so two tabs changing different fields of an item keep both; for one
  field, and for `.put`, the last write wins. (Two writes to one item within
  a few milliseconds of each other can still overwrite; so can browsers
  without `BroadcastChannel`.)

Only reach for this when an app needs data to survive a page reload.
Transient UI state (a form's current input, a toggle) should stay a plain
`state()`, not a collection.

## fried-virtual.js — optional windowed rendering for large lists

```js
import { createVirtualList } from "./addons/fried-virtual.js";
```

fried.js has no component boundaries: any state change reruns the whole
`renderFn()` passed to `mount()`, rebuilding every `ui(...)` node in the
tree before diffing it. That's fine at ordinary UI sizes, but a list with
thousands of real rows makes *every* render -- including ones from
unrelated state elsewhere in the same tree -- pay that list's full
rebuild cost. `fried-virtual.js` fixes this the only way that actually
works: render fewer real DOM nodes. It's optional and not part of the
frozen core API, same precedent as `fried-db.js` -- reach for it once a
single list is large enough (a few hundred rows or more) that its rebuild
cost is the thing making the app feel slow.

- `createVirtualList(opts)` -> `{ attach, slice }`.
  `opts.itemHeight` (required) is the fixed px height of one row -- this
  is a fixed-row-height virtualizer, not a measuring one; that covers most
  list UIs and keeps this small. `opts.overscan` (default 6) is extra rows
  kept rendered above/below the viewport so fast scrolling doesn't flash
  empty space. `opts.viewportHeight` is the scroll container's px height,
  if known up front -- otherwise it's read from the container's own
  `clientHeight` the first time `attach()` sees it.
- `attach(scrollEl)` wires a scroll listener (throttled to one update per
  animation frame) onto the actual scrolling element -- the one you gave
  a fixed height and `overflow: auto` to in your own `ui(...)` markup.
  Call it every render (cheapest from an `onRender` hook, or right after
  building the scroll container's `ui(...)` node) -- it no-ops when
  passed the same element as last time. **Register this before calling
  `mount()`**, not after: `mount()` runs the first render synchronously,
  and a hook registered afterward misses that first render entirely,
  leaving the scroll listener never attached.
- `slice(items)` -> `{ start, end, top, bottom, rows }`, given the live
  array to window into (pass it fresh each render, this holds no copy).
  `rows` is the slice to actually build `ui(...)` nodes for. `top`/
  `bottom` are px heights for two spacer elements (or one wrapper's
  padding-top/padding-bottom) around `rows`, so the container still
  scrolls as if every item in `items` were really there.

```js
import { mount, state, ui, onRender } from "./fried.js";
import { createVirtualList } from "./addons/fried-virtual.js";

const items = state(bigArray); // thousands of rows, fine
const vlist = createVirtualList({ itemHeight: 24, viewportHeight: 400 });

onRender(() => vlist.attach(document.querySelector('[data-fried-key="list"]')));

function renderApp() {
  const { top, bottom, rows } = vlist.slice(items.value);
  return ui("div", { key: "list", style: "height:400px;overflow:auto" }, [
    ui("div", { key: "top", style: `height:${top}px` }, []),
    ...rows.map((it) => ui("div", { key: it.key }, it.text)),
    ui("div", { key: "bottom", style: `height:${bottom}px` }, []),
  ]);
}

mount(renderApp, document.getElementById("app"));
```

Measured (Playwright, real Chromium, 50,000-item list): an unrelated
state change elsewhere in the tree drops from ~580-800ms per render and
~1.5fps down to ~0.4ms per render and a steady 60fps, since the tree
being rebuilt each time stays viewport-sized regardless of the array's
real length.

## fried-router.js — optional router (hash routes, or real addresses)

```js
import { currentRoute, navigate, router, matchRoute, parseRoute, routeByPath, href, linkRoute } from "./addons/fried-router.js";
```

Real addresses (0.27.0): call `routeByPath({ base })` once, before the
first render, and the route is the page's own path under `base` (an empty
string for the site's root, "/f" for an app served from the f folder)
instead of the hash. The server has to answer every path under `base` with
the app's page (a rewrite of every path to the app's HTML file). Back and forward follow the
address, and a plain click on a link to a path under `base` changes the
route without a reload; a click with a modifier key, a middle click, a
`target`, `download`, `rel="external"`, another site or a path outside
`base` is left to the browser.

- `routeByPath({ base })` -> switches to real addresses.
- `href(path)` -> the address for an `<a href>`: `"#/about"` with hash
  routes, `base + "/about"` with real addresses.
- `navigate(path, { replace, keepScroll })` -> `replace: true` swaps the
  current history entry (real addresses only); a push scrolls to the top
  unless `keepScroll`.
- `linkRoute(event, anchor, origin)` -> the route a click on `anchor`
  would take, or `null` when the browser should have it. Pure; the click
  handler uses it, and tests can too.

Hash routes (the default, unchanged):

Browser only: it reads `window.location` and listens for `hashchange` and
`popstate` as soon as it's imported. Uses `#/path` hash routes, so it works on any
static file server. (In Node, e.g. a test, define a small
`globalThis.window = { location: { hash: "" }, addEventListener() {} }`
before importing it; `tests/router-params.test.js` does.)

- `currentRoute` -> a `state` holding the current path (the hash without
  `#`, `"/"` when empty), query string included. Updated on back/forward.
- `navigate(path)` -> an `action` that sets the hash and `currentRoute`.
  `path` may carry a query string: `navigate("/done?agent=codex")`.
- `router(routes)` -> finds the view for `currentRoute.value` with
  `matchRoute`, calls it with one argument `{ params, query, path }` and
  returns its result, or `null` when nothing matches and there is no
  `"*"`. Call it inside your render function. A view that takes no
  argument works the same as before 0.3.0.
- `matchRoute(routes, path)` -> `{ view, params, query, path, pattern }`
  or `null`. Pure: no DOM, no state; use it in tests, or to pick a title
  or a tab for the current route. Resolution order:
  1. a key equal to the whole `path` (query included), exactly as before 0.3.0;
  2. a key equal to the path without its query;
  3. keys with `:name` segments, compared segment by segment (the pattern
     text is never turned into a regex). A `:name` segment matches one
     non-empty segment, URL-decoded (`%2F` becomes `/`; a bad escape is
     kept as written). The pattern with the most literal segments wins;
     ties go to the route declared first. A trailing slash on the path or
     the key is ignored;
  4. `"*"`.
- `parseRoute(path)` -> `{ path, query }`. `query` is a plain object of
  the part after `?`: keys and values URL-decoded (`+` is a space), the
  first value of a repeated key wins, a bare `flag` is `""`.

```js
const routes = {
  "/": () => ui("h1", { key: "home" }, ["Home"]),
  "/plans/new": () => ui("h1", { key: "newPlan" }, ["New plan"]), // beats /plans/:id
  "/plans/:id": ({ params, query }) => ui("h1", { key: "plan" }, ["Plan " + params.id + " tab " + (query.tab || "log")]),
  "*": ({ path }) => ui("p", { key: "notFound" }, ["No page at " + path]),
};
mount(() => router(routes), document.getElementById("app"));

matchRoute(routes, "/plans/p%201?tab=diff");
// -> { view, params: { id: "p 1" }, query: { tab: "diff" }, path: "/plans/p%201", pattern: "/plans/:id" }
parseRoute("/done?agent=codex&day=today");
// -> { path: "/done", query: { agent: "codex", day: "today" } }
```

## fried-preload.js — optional: load every part of an app up front

```js
import { preload, preloadFraction } from "./addons/fried-preload.js";
```

For an app whose parts load on first use (`import()` per screen): load
them all now, so the first tap on each part doesn't wait (0.28.0).

- `preload(loaders, { concurrency = 4, retries = 1, onProgress })` runs the
  loaders a few at a time and returns `{ progress, done }`. `progress` is a
  state holding `{ loaded, failed, total }`, so a loading screen that reads
  it redraws as parts arrive; `done` resolves with each loader's result in
  order (undefined for one that failed) once every part has loaded or
  failed. A loader that throws is tried again `retries` times, then counted
  in `failed` and skipped: one missing part never stops the app opening.
- `preloadFraction(progress)` is how far it has got, 0 to 1, counting failed
  parts as finished so a bar always reaches the end; an empty list is 1.

## fried-raise.js — optional: a loading screen that is the page, laid as it comes

```js
import { raise } from "./addons/fried-raise.js";

// `cover` lies over the page (position: fixed; inset: 0) with a background of its own, and the drawing is its only child.
async function openApp(cover, readAccount) {
  const r = raise(cover.firstElementChild, {
    parts: { code: 900000, account: 50000 },
    edge: "characters",
    say: ({ part, percent, stalled }) => (stalled ? "waiting for signal" : percent + "% " + part),
  });
  await r.read("/app.js", "code");                       // fetches it, counting its bytes
  await r.work("account", readAccount);                  // no bytes to count: done, and then counted
  r.over(() => cover.remove(), { cover, ms: 320 });      // the real page is under it
}
```

A bar says how far a page has got; this shows it. Draw the screen to come, or a
likeness of it, in an element over the page, and `raise` lets it be seen from the top
down, as far as the page has really arrived, with an edge where it is being laid.

- `raise(drawing, { parts, kept, shares, row = 8, step = row / 2, follow = 360, edge = "line", say, quiet = 700, stall = 2500 })`.
  `parts` is what the page is made of, in the order it comes, each with a size; they
  are only compared with each other. The drawing must fill the cover. Classes to style:
  `raise-sheet` (the window over the drawing), `raise-edge`, `raise-words`.
- It is never ahead of what has come. What comes in lumps is laid at a steady pace, `step`
  px at a time and `follow` ms behind, and the browser itself moves it, so it goes on while the
  code that has just come keeps the page busy. Nothing for `stall` ms: `data-stalled` is on the edge and
  `say` hears `stalled: true`. Words wait for `quiet` ms, so a quick open says nothing.
- What it gives back: `.got(name, n, bytes?)` counts `n` more of a part (and the edge's characters
  become those bytes), `.reach(name, share)` says how much of it is here (0 to 1, never
  back), `.full(name)` that all of it is. `.read(url, name)` fetches a file and counts it as it
  streams; it rejects when the file doesn't come, and the error has a `status` when the server
  answered. `.at()` is where it stands.
- `.work(name, make)` is for a part that is work: it lets the browser show how far it
  has got, does the work, counts it and gives back what `make` gave. In a tab nobody sees it
  doesn't wait for a picture, so a game loads there too.
- **Files that are on the device already** (a service worker, a second visit) come all
  at once, and the wait is the code starting. Say `kept: true` and give `shares`, how much of the
  wait each part is: `{ code: 30, start: 5, account: 10, screen: 30, notes: 20 }`. Files
  are still counted by their bytes in `parts`, and one with no share counts for nothing. Fetch
  every file first and then import the code, and don't hold the page back for the effect.
- **A page that is one file** has everything by the time its script runs: there are no bytes to
  wait for, only work. Give `parts` as shares of the time each piece of work takes, and do
  each in a `work`. What takes longest is best cut in two or three.
- `.over(done, { by, cover, ms })` ends it. The page has every tap from that moment.
  Plain: at once, or with `cover` and `ms` from the top down, the drawing becoming the page
  in place. `by(cover, done)` is a takeover: it takes the cover off in its own way and then
  calls `done`. If it answers false, or fails, the plain way is taken. `fried-wash` has one.
- Less motion asked for: the edge goes straight to where it should be and the cover goes at once.
- To have it up before any file has come, write it into the page's own `<script>` when
  you build: `raise.toString()` is the whole of it, it imports nothing. Without a build, the
  drawing alone can stand in the HTML, as a `<pre>` say, until the script runs.

Types are in `addons/fried-raise.d.ts`. `examples/loading/` plays it on a made-up slow line.

## fried-wash.js — optional: a wave that washes something off the page

```js
import { createWash } from "./addons/fried-wash.js";

const wash = createWash({ ink: [0x3a1206, 0x7a2a0a, 0xc25a14, 0xf09a34, 0xffd27a, 0xfff6d8] });
async function begin(r, cover, game) {
  await r.work("wave", () => wash.ready(cover));         // draws one unseen: the real one is quick from its first picture
  game.draw();                                           // one picture, for the wave to uncover
  r.over(() => { cover.remove(); game.start(); }, { by: wash.over, ms: 320 });
}
```

`fried-fluid`'s own water, poured from the head of the screen: a ring of sea runs out over
the cover, foam on its edge, and its back draws off after it with the page behind. For
`raise`'s `by`, and by itself for anything that lies over the page.

- `createWash({ ms = 416, hold = 32, arrives, leaves, from, cell = 6, most = 12000, smooth, still, font, ...look })`.
  `ms` is how long it takes and `hold` how long each picture stands. `arrives` (0.62) and `leaves` (0.23) are the
  shares of its time at which it is all over the cover and begins to draw off; both at 0.5 is a curtain
  between two screens, all sea for a moment. `from` is where it comes from, as shares of the
  cover (`{ x: 0.5, y: 0 }`). `still`: true, or a function that says so, for a game's own setting
  for less motion.
- The look: `paper`, `sea` (four shades of swell, then its waves up to the foam), `ink` (a ramp, deep to
  bright; the foam takes its colours from it), `glow`, `relief`. `WASH_LOOK` is the blue one it has by itself.
- `.over(cover, done)` takes the cover off, calls `done` and answers true. `done` is what removes the cover
  for good. False, with nothing done: less motion is asked for, the tab is hidden, `still` says so, or one is running.
- The page is under it from the first moment and has every tap. A tap, a key or the wheel ends the wave at once,
  and so do a turned phone and a hidden tab. What can wait goes in `done`: work beside the wave makes it stumble, and that
  includes a game's own loop, so draw one picture and start the loop there.
- `.ready(cover)` draws it once where nobody sees it. Skip it and the first pictures are the slow ones.
- 8-bit by itself: 13 pictures. With `smooth`, `fried-smooth`'s setting, the way between is drawn too, in the same time.
- Late, it skips two pictures at most and keeps its pace. `.last` says how the last one went
  (`pictures` of `of`, `ms`, `slowest`), `.running` whether there is one, `.end()` ends it.
- `createWave(cols, rows, { from, pictures, arrives, leaves, smooth, ...look })` is the wave without a page:
  `.step(i)` once for each picture, `.draw(grid, i)`, `.edges(i)`. For a canvas of your own; runs in Node.

**What it costs** (Node 22, a cloud machine, a 360 x 740 screen): 2 ms a picture, 13 pictures, and nothing before or after:
once it has gone there is no canvas, no water, no listener and no frame. Types are in `addons/fried-wash.d.ts`.

## The names — one import for an engine

```js
import { createBodies } from "./addons/fried.fall.js";        // with the game
const band = await import("./addons/fried.band.js");          // when it's needed
const sound = band.createSound();
```

A name is a door to parts that belong together. What they export, it exports,
the very same things, and it adds nothing. Each part goes on working by its
own file, in the same game too, so nothing has to be changed for the names.

| Name | For | Behind the door | Beside it, by their own files |
| --- | --- | --- | --- |
| `fried.band` | sound | `fried-sound`, `fried-foley`, `fried-riff` | |
| `fried.fall` | physics | `fried-body`, `fried-solid`, `fried-float`, `fried-break`, `fried-blast`, `fried-materials` | `fried-materials-facts`, `fried-pressure`, `fried-hulls`, `fried-shipyard`, `fried-shot`, `fried-hulls-mesh` |
| `fried.flow` | water | `fried-fluid`, `fried-swell`, `fried-current`, `fried-sea` | `fried-sea-mesh` |
| `fried.burn` | fire, sparks, smoke | `fried-fire`, `fried-burst` | |
| `fried.drive` | cars | `fried-drivers`, `fried-minds`, `fried-engine` | |
| `fried.land` | maps and ground | `fried-atlas`, `fried-atlas-looks`, `fried-minimap`, `fried-world`, `fried-zones`, `fried-shape`, `fried-world-edit` | `fried-terrain`, `fried-atlas-tilt`, `fried-world-mesh` |
| `fried.glow` | light | `fried-light`, `fried-day`, `fried-shadows` | `fried-reflections`, `fried-relief` |
| `fried.clay` | 3D models | `fried-march`, `fried-mesh` | `fried-far`, `fried-card`, `fried-painter`, `fried-maps` |
| `fried.camera` | where a game is seen from | `fried-camera`, `fried-camera-hands` | |

- **A door fetches all that is behind it.** So only what nearly everybody
  who wants the name will use is behind it; what is big or for few stands beside it. A game
  that wants one part of a name and counts its kilobytes takes that part's own file.
- **Load a game's engines together, before play begins**, not one after
  another: `const [band, fall] = await Promise.all([import("./addons/fried.band.js"), import("./addons/fried.fall.js")])`,
  or `fried-preload.js` for a bar. Asked for again, nothing is fetched twice.
- **Write out the names a game uses.** A list of all of them stops a bundler
  at the first one that wasn't copied, and a path put together while running makes it pack every one.
- In `fried.json` set `"needs": true`: then `addons/fried.band.js` brings its parts, and any it gets later.
- `import "fried.band"` without the path to the file works nowhere.
- What draws characters (`fried-grid`, `fried-look` and so on) has no name: everything stands on it. Nor has
  `fried-elements`, which joins four of them.
- `fried-drivers` are the people at the wheel, `fried.drive` is all about cars. `fried-maps` puts pictures on models, `fried.land` is the maps.
- `fried.drive` has no car yet: that is the game's. `fried.clay` has no types, as `fried-march` has none.
- For whoever adds a part: two parts behind one door may not export the same
  word, or it is lost without a sound. `tests/fried-names.test.js` watches it, and that this table is right.
- In TypeScript, `Flow` from `fried.fall` is the one of `fried-body`; the water's, of `fried-float`, is `WaterFlow` there.

## fried-grid.js — optional character grid for real-time drawing

```js
import { createGrid, createLight, shade, createDots, createGridRenderer } from "./addons/fried-grid.js";
```

A whole page of it, sharp on any screen (the cell is worked out in the
screen's own pixels first, then as many as fit):

```js
const canvas = document.querySelector("canvas"), renderer = createGridRenderer({ canvas });
let grid;
function fit() {
  const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  const cw = Math.max(1, Math.floor(w * dpr / 40)) / dpr;            // about 40 cells across
  const cols = Math.floor(w / cw + 1e-6), rows = Math.floor(h / (cw * 2));
  grid = createGrid(cols, rows);
  renderer.resize(cols, rows, cols * cw, rows * cw * 2, dpr);
  paint();
}
function paint() {                                                   // call it whenever something changed
  grid.clear(" ", 0, 0x070605);
  grid.put(1, 1, "hello", 0xe0a458);
  renderer.draw(grid);
}
fit(); addEventListener("resize", fit);
```

A canvas is one picture to a screen reader: give it `role="img"` and an
`aria-label` that says what it shows. For buttons and fields drawn in it
see `ui.attach` in `fried-grid-ui.js`.

The virtual DOM is the wrong tool for a full-screen grid of cells that all
change sixty times a second: thousands of vnodes built and diffed per frame
just to recolour text. This addon is the other half. You paint glyphs and
colours into typed arrays, and a canvas renderer redraws only the cells
whose (glyph, ink, paper) changed since the last frame: a keyed diff with
one key per cell. The canvas itself is an ordinary `ui("canvas", { ref })`
node; the VDOM owns the element, this owns its pixels. Everything except
the renderer is plain data and runs in Node. Colours are `0xRRGGBB`
integers.

- `createGrid(cols, rows)` -> a cell buffer: typed arrays `ch` (code
  points), `fg`, `bg`, and the methods `set(x, y, ch, fg, bg?)` (leaving
  `bg` out keeps the cell's paper), `put(x, y, text, fg, bg?)` (a string
  along a row; its spaces are skipped), `fill(x, y, w, h, ch, fg, bg?)`,
  `clear(ch?, fg?, bg?)`, `copyFrom(grid)`, `inside(x, y)`, `index(x, y)`.
  A glyph is a string or a code point. Writes off the grid are ignored. A
  colour is a number:
  left out it is 0, black, and a text ("#ffcc00") is black too, with a
  warning on the console; `hex("#ffcc00")` makes it a number.
- `cellsOf(text)` -> the text as `put` lays it out, an array of one
  character a cell; its `length` is how wide the text is. An accent typed
  apart from its letter is joined to it, and what has no width (a joiner, a
  soft hyphen, the U+FE0F after an emoji) gets no cell. An emoji or a
  Chinese character has one cell like any other, and is drawn small enough
  to fit it.
- `countDirty(a, b)` -> how many cells differ between two grids.
- `createLight(cols, rows, aspect = 2)` -> one RGB float triple per cell
  (`r`, `g`, `b`), with `clear`, `add`, `point(x, y, radius, [r, g, b],
  power)` (a smooth falloff to nothing at `radius` rows, round on screen
  because `aspect` is cell height over width), `quad(points, color,
  power)` (a convex patch) and `blur(passes)`.
- `shade(src, light, out, { bits, emissive, paper })` -> lights a painted
  grid into `out`: ink and paper times the light of their cell, an
  optional per-cell `emissive` colour added to the ink, then quantized to
  `bits` per channel so a flicker smaller than one step leaves the cell's
  key unchanged.
- `createDots(cols, rows)` -> a sub-cell layer, 2 x 4 dots per cell, each
  dot a weight 0..1: `set`, `get`, `line`, `clear`, and `blit(grid,
  colorOf)`, which writes one Braille glyph per cell inked by the mean
  weight of its dots (`grid` is anything with `set(x, y, glyph, color)`,
  or that function itself). The layer remembers the bounds of what was
  set, so `clear` and `blit` cost only the marks, not the whole grid;
  after writing `v` directly, call `touch(x0, y0, x1, y1)`.
- `spriteView({ x, y, w, h, grow?, min?, max?, snap? }, cols, rows)` ->
  sprites in units of their own (a game's base cells, metres, sprite
  pixels): `x, y, w, h` is the window on them that the whole grid shows.
  `place(sprite, out?)` gives `{ x, y, scale }` in cells, the sprite's
  middle on the cell under it now; `back(cellX, cellY)` turns a point in
  cells (from `cellAt`) back into the view's units, for a tap. A glyph's
  size follows the zoom: its `scale` times `(cols / w) ** grow` (`grow` 1
  by default, as much as the view; 0 keeps a glyph one cell big), that
  factor held between `min` and `max` (0 and no limit). `snap: n` puts a
  sprite on a step of 1/n of a cell and its size on a quarter step, for
  motion that jumps as 8-bit games move. `kx`, `ky` (cells per unit) and
  `size` (the zoom's share) are on it too. `renderer.sprites(list, view)`
  takes the same object and does this itself; `glow` stays in CSS pixels.
- `squareGrid(side, cell, ratio, { min, max })` -> `{ cols, rows, side }` for a picture that has
  to be square or round: cells of whole screen pixels, twice as tall as wide. Give them to
  `resize(cols, rows, side, side, ratio)`; any other size may round a cell narrower than it's tall.
- `createGridRenderer({ canvas, overlay?, font?, weight?, alpha?, pixels?, fill? })` -> draws
  grids on a canvas. (Take the size from the canvas's parent
  (`clientWidth`), not from `innerWidth`: a canvas is 300 px wide until it
  is sized, and on a 280 px phone that makes the window say 300 too.)
  `resize(cols, rows, cssWidth, cssHeight, dpr)` fits
  whole device pixels per cell (leave `dpr` out and it is 1: blurred on a
  phone), keeping the old picture on the canvas until the next `draw`; an
  offset that puts the canvas on half a device pixel blurs every glyph, so
  centre it with a rounded `left`, not `translateX(-50%)`; `draw(grid)` redraws changed cells and
  returns how many; `sprites(list, view?)` draws loose glyphs at fractional cell
  positions on the `overlay` canvas (`{ x, y, ch, color, alpha?, scale?,
  add?, glow?, edge?, thick? }`; `edge` is the colour of a line round the glyph, for big words over a
  busy picture, `thick` how thick in characters' widths, 0.15 times `scale` unless you say; sprites that
  follow one another with the same edge are one word, whose edges all lie under its letters), so smooth motion never dirties the cell layer, and
  returns how many it drew; with a `view` (see `spriteView`) the sprites
  are given in the view's own units and placed, grown and, when wholly
  off the grid, skipped for the grid as it is now;
  `cellAt(clientX, clientY)`, `destroy()` (lets go of the font listener and
  the kept glyphs, for a canvas that leaves the page), `invalidate()` (pass `{ atlas: true }` to
  draw every glyph afresh too), `stats`. Whenever a font finishes loading
  (`document.fonts`, or the `fonts` you pass; `null` for none) it draws
  every glyph afresh by itself, and what is on the canvas with them (so does
  a canvas the browser wiped, `contextrestored`: an app that draws only when
  something changes need not listen for either): a web font arrives when it is first asked
  for, after the first glyphs were drawn in its stand-in, and a glyph is
  drawn once and kept. `setFont(font, weight?)` draws in another font from
  then on (every glyph afresh, the whole grid redrawn; the cell size stays as
  `resize` set it), for a settings menu that offers fonts; `font` is the one
  it draws in now (with no `font` given, `fried-look`'s plain type, which
  falls back to `monospace`). Each glyph in each
  colour is drawn once into an atlas and blitted from then on. (The atlas
  starts at about a quarter of a megabyte and grows with what is drawn, to
  four times the grid's own picture or 4 MB at most, whichever is more, and
  never past the 2048 x 2048 pixels it always was before 0.35.1; `destroy()` gives it back at once.) Braille,
  block characters (`█▀▄▌▐░▒▓`, `▁` to `▇`, `▏` to `▉`) and the light border
  lines (`─│┌┐└┘├┤┬┴┼╭╮╰╯`) are drawn as shapes, so they tile whatever the
  font. A grid that does not match the last `resize`, sprites with no
  `overlay` and a canvas too big for a phone to draw (16.7 million pixels)
  draw nothing, and each says so once on the console.
  `fill` is how large a glyph is in its cell (1; about 1.3 for a picture of
  very small cells, which the usual margin round each glyph would leave dim).
  `scroll(dx, dy)` says that the whole picture has moved by that many whole
  characters since the last draw (right and down are more; a camera that goes
  one to the right says `scroll(-1, 0)`). The next `draw` takes
  the characters that only moved from where they were and draws the others; the
  picture is the same to the last pixel as one drawn anew. Said wrongly it costs a
  few hundredths of the time and never a wrong picture. What it saves hangs on how
  full the sheet is: with `pixels: true`, a sheet of 92 x 52 characters on a phone's 3
  pixels to one, a character of travel takes 1.2 ms where it took 5.1 with ink in 60 of
  100 characters, 0.9 for 2.8 with 15, 0.4 for 0.6 with 3, and with 1 it is drawn as
  without `scroll` (a cloud machine; the canvas's own upload is in none of these, and
  is the same with `scroll` as without). Without `pixels` the canvas is copied onto
  itself, only where that saves drawing a fourth of the characters. `fried-layer` says it for you.
  `draw(grid, { small })` puts small characters in the cells whose glyph is
  `SMALL` (see `fried-fine`; only with `pixels: true`).
  `drawGlyph(ctx, code, x, y, colour, { w, h, px, font, weight })` draws one character on a 2D context as
  the renderer does (box, block and Braille shapes by itself), and `inkBand(colour)` says in
  which of eight brightnesses (0 to 7) its mask is kept, a browser drawing dark letters
  thinner than light ones: for another painter that has to look the same (`fried-card`).
  With `pixels: true` nothing is blitted: each glyph is kept as a mask (which
  pixels of a cell get ink, and how much), a changed cell is written straight
  into one `ImageData`, and each band of changed rows goes to the canvas in
  one `putImageData`. A frame then costs the pixels that changed, not two
  canvas calls a cell: measured on a 313 x 101 grid of 3 x 6 pixel cells,
  1,300 changed cells cost 5.5 ms without it and 0.5 ms with it, and a
  full repaint 149 ms and 5 ms. Use it for a fine grid, or one where a
  light moves, or where every character changes in every picture (a camera
  that drives). It keeps a second copy of the whole picture, so for a small
  grid that changes little the plain way takes less memory. The picture is the same to within a few levels: a browser
  gives dark text less ink than light text, so a glyph drawn as text has
  eight masks, one for each band of ink brightness (`stats.atlas` counts
  masks). It needs a real 2D canvas (`createImageData`, `getImageData`,
  `putImageData`).
- `rgb(r, g, b)`, `hex("#rrggbb")`, `cssColor(c)` -> colour conversion.
- `litColor(c, r, g, b)`, `scaleColor(c, k)`, `addColor(a, b)`,
  `mixColor(a, b, t)`, `luma(c)`, `quantize(c, bits)` -> colour arithmetic,
  clamped.
- `ramp(chars, t)` -> a glyph from a density ramp (`" .:-=+*#%@"`) by `t`
  in 0..1.

- `TRANSPARENT` -- a background value for a cell that should show what is
  under the canvas (create the renderer with `alpha: true`): one grid of
  words laid over another grid.

## fried-loop.js — optional frame loop with a fixed simulation step

```js
import { createLoop, IMPACTS } from "./addons/fried-loop.js";
```

- `createLoop({ update, render, step = 1/60, maxSteps = 5, reducedMotion })` -> `{ start,
  stop, tick, once, impact, speed, pace, time, now, frame, stats, running, reducedMotion }`. `update(dt, time)` is the
  simulation: it is always called with the same `dt`, zero or more times
  per animation frame, so it behaves the same at 30, 60 or 144 Hz.
  `render(alpha, frameDt)` runs once per animation frame. The loop pauses
  while the page is hidden and, after a stall, drops time rather than
  running more than `maxSteps` steps. `tick(ms)` runs one frame by hand
  (tests, stepping while paused). `stats` has smoothed `fps`, `frameMs`, `updateMs`,
  `renderMs`, and `dropped` (seconds left out after stalls). A frame that throws does not stop the loop: the next frame
  is asked for all the same.

For testing a game, `loop.speed` (1) is how fast its time goes: 0 stands still,
0.25 is slow, 4 is fast. `update` always gets the same `dt`; there are fewer or
more of them a second, so the rules do what they did, sooner or later.
`render`'s `frameDt` goes at that speed too, and `stats` by real time.
`loop.once(n = 1)` is that many updates at the next frame, also while it stands
still. What goes by another clock (a sound, `setTimeout`, `performance.now()`)
isn't slowed.

**Hit stop and slow motion**, for a blow that is felt:

```js
const { createLoop, IMPACTS } = await addon("fried-loop.js");
let hits = 0;
const loop = createLoop({ reducedMotion: false, update() { if (++hits === 1) loop.impact(IMPACTS.heavy); } });   // where the bat meets the ball
loop.tick(17);
loop.pace;                                  // 0: time stands still
loop.impact({ still: 0.12, slow: 0.25, hold: 0.2, back: 0.4, steps: 4 });
```

- `loop.impact({ still, slow, hold, back, steps })` -> whether it took hold. The game's time
  stands still for `still` seconds of the wall clock, goes on at the speed `slow` (0 to 1) for `hold`
  seconds and is back at full speed after `back` more, in `steps` jumps (8-bit) or, with 0, smoothly.
  `impact(null)` ends it. Call it for a blow, not for every touch: each one holds the game back.
- `IMPACTS`: `light` (0.05 s still), `heavy` and `perfect`, to use or to copy and change.
- The updates are the same ones, only later: a ball lands where it would have. When each comes is worked out from the
  clock, so it is the same at 30, 60 and 144 Hz. The picture that stands is the one of the blow (`alpha` is 1).
- While one runs, a new one takes over only if it holds back more than the running one still has to: a stronger
  one always does, a weaker one cuts nothing short.
- `loop.now`: the game's time in this picture, between two updates as well. Whatever is stepped to a time goes by it and
  stands still with the rest: `sparks.update(loop.now)`, `fire.update(loop.now)`, `cycle.apply(grid, loop.now)`.
- `loop.pace`: how fast time goes just now, `speed` and the blow together, for what has a clock of its own:
  `engine.set({ pitch: 0.4 + 0.6 * loop.pace })`, or a shutter's `amount`.
- `loop.speed` plays all of it: at 0.25 the blow is four times as long as well, and a pause in the middle of one keeps the rest of it. `once()` steps
  while it stands still.
- What is pressed meanwhile arrives as ever. A handler that sets something for `update` has it read at the next one, so keep
  the press itself (`want = "swing"`) and not only whether the key is down.
- Where the device asks for less motion nothing stands still and `impact` returns false: hang the shake and the flash on
  its answer. `reducedMotion: true` or `false`, or `loop.reducedMotion` later (a game's own setting), decides it instead.

`examples/impact/` has a light, a heavy and a perfect blow, and a switch to feel them without. Types are in
`addons/fried-loop.d.ts`.

Everything `update` and `render` do happens inside one animation-frame
callback, and FriedJS flushes its render in the microtask right after it,
so any number of `state()` writes in a frame make at most one virtual-DOM
render, before the browser paints. `step` is in seconds (`1 / 8` for motion
that goes in eight steps a second, 8-bit); 0 or less is refused. Drive the loop with plain functions,
not `action()` (an action schedules a render on every call), and set a
`state()` cell only when its value differs.

## fried-pointer.js — optional pointer and drag helpers

```js
import { createPointer } from "./addons/fried-pointer.js";
```

- `createPointer(options)` -> `{ props, at, inside, presses, cancel }`.
  Spread `props` onto the element: `ui("canvas", { key: "view", style:
  "touch-action: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none", ...ptr.props })`. Without `touch-action` a
  phone takes a finger's drag for scrolling and cancels the press (`pan-y`
  lets the page still scroll up and down); the others keep an iPhone's long
  press for you. One pointer at a time: a second finger is ignored while the
  first is down, and so is a palm beside a pen. With `onPinch(p, by, event,
  turn, fingers)` given, two fingers are a pinch: the first one's press ends with no tap, and
  each move calls it with `p` midway between them and `by`, how much further
  apart they are than at the last call (`zoom *= by`), and `turn`, how many
  degrees clockwise the line between them has turned since; a laptop's touchpad
  sends a pinch as a wheel whose `event.ctrlKey` is true. `fingers` has where the two are
  themselves (`fingers.x`, `fingers.y`, two client pixels each); `onPinchStart(fingers, event)` and
  `onPinchEnd(event)` come as the second finger lands and as the first lifts. With
  `pinchToDrag: true` the finger that stays down goes on as a press of its own (`press.after`),
  which can drag and is never a tap. For a camera, `fried-camera-hands.js` does all of this. With `many: true` every
  finger is a press of its own, all at once, each with its own taps, holds and
  drags: one thumb steers while the other taps a button. `press.id` tells them
  apart (it is the event's `pointerId`), `presses` holds one for each finger that
  is down, and two fingers are then never a pinch. Per mouse button, a press becomes a tap (`onTap`), a
  hold (`onHold`, after `holdMs`, 450 by default, without moving) or a
  drag (`onDragStart`, `onDrag`, `onDragEnd`, past `dragPx`: 4 pixels for a
  mouse and 12 for a finger unless you say, a number of
  pixels or a function of the button and the press (`dragPx(button,
  press)`, the press carrying the `data` your `onDown` set): return
  `Infinity` for a button that never drags, and no wobble of the mouse
  costs it its tap or hold; return more for a press meant to be held than
  for one meant to be dragged); `onDown`,
  `onMove(p)`, `onUp`, `onWheel(p, deltaY)` and `onLeave()` are also called. `toLocal(
  clientX, clientY, element)` converts positions once for every callback
  (to grid cells, say). The press callbacks get the position and the press
  (`{ id, button, pointerType, start, at, moved, held, dragging, after, data }`; `data`
  is yours).
  The pointer is captured for the length of a press. A press that starts
  on a `button`, `a`, `input`, `textarea`, `select` or `[data-pointer-free]`
  inside the element is left to that control. The callbacks are plain
  functions, so a pointermove never schedules a render. Two buttons at
  once are two presses: a mouse reports only its first button down and its
  last button up as down and up events (the ones between arrive as moves
  that name the button), and those are turned back into a down and an up
  here, so no press is left open. A press whose release went to a dialog it
  opened ends at the next move. When a finger's `onTap` puts something else
  over the element (a page, a menu), the click the browser sends after the
  tap does not press it. Losing the pointer capture ends every
  press, as `cancel()` does. A hold is for a page that asks for it, with `onHold`
  or a `holdMs` of its own: where neither is given, a press may last as long as
  it likes and is still a tap or a drag. A hold is final by default (moved afterwards,
  it is no drag); `dragAfterHold` (`true`, or a function of the press,
  which can read the `data` set in `onDown`) lets a held press become a drag
  as well once it moves past `dragPx`, with `press.held` still true: for a
  thing that answers being held and can then be carried off.

## fried-raster.js — optional shapes in character cells

```js
import { strokeLine, strokePath, strokeEllipse, strokePoly, fillEllipse, fillPoly, fillRect, fillCapsule, hull, edgeGlyph, createSpace } from "./addons/fried-raster.js";
```

A figure drawn as a fixed block of characters is a fixed number of cells
big, so the grid can never be made finer or coarser. These turn a SHAPE
(in fractional cells) into cells at whatever size it comes out. Each takes
a `put` callback, so they write into anything: a `fried-grid` buffer, a
height field, a mask. `aspect` is cell height / cell width (2 by default).

- `strokeLine(put, x0, y0, x1, y1, { aspect?, glyph?, glyphs? })` -- a
  line; `put(x, y, glyph)` gets the glyph for the line's direction
  (`-`, `|`, `/` or `\`), or `glyph` if you fix one.
- `strokePath(put, points, opts, closed?)` -- joined lines.
- `strokeEllipse(put, cx, cy, rx, ry, { aspect?, glyphs? })` -- an
  outline, one glyph per side per row: a 9 x 3 ellipse comes out as
  `.-----.` over `(       )` over a matching bottom row.
- `strokePoly(put, points, { aspect?, glyphs?, smallBelow? })` -- the same
  kind of outline for any closed shape (a lumpy stone, a crumpled rag,
  an ellipse you have turned): one glyph per side per row, soft corners
  when the shape is small, and every outline cell is a cell `fillPoly`
  covers, so a fill and its outline line up.
- `fillEllipse(put, cx, cy, rx, ry)` -- `put(x, y, u, v)`, with (u, v) the
  cell's place in the ellipse, -1..1 (for a height that rises to the middle).
- `fillPoly(put, points)` and `fillRect(put, x0, y0, x1, y1)` -- `put(x, y)`.
- `fillCapsule(put, x0, y0, x1, y1, half, aspect?)` -- a fat line with
  round ends; `put(x, y, t, d)`: t along it (0..1), d across it (0..1).
- `hull(points)` -> the convex hull, a closed outline in order, for
  `fillPoly` and `strokePoly`. The solid swept between two outlines is the
  hull of both: a thing standing on a table, seen by an eye looking down at
  it, is the hull of its foot and its lifted top. Points that are not
  finite are left out.
- `edgeGlyph(dx, dy, aspect?, glyphs?)` -- the glyph for a direction.
- `EDGE` and `ROUND` -- the default glyph sets, to copy and change.

A shape with a coordinate that is not finite, or with no size, draws
nothing.

- `createSpace({ x, y, scale, angle?, aspect? })` -> a space in your own
  units (metres, sprite pixels) laid on the grid: its origin lands at cell
  (x, y), one unit across is `scale` columns (and `scale / aspect` rows, so
  a circle stays round), turned `angle` radians clockwise on screen. It has
  `toCell(p)` and `toUnit(cx, cy)`, `cols(len)` and `rows(len)`,
  `ellipse(c, rx, ry, turn?)` and `poly(points)` (outlines in cells), the
  shapes in its units -- `fillPoly`, `strokePoly`, `fillEllipse(put, c, rx,
  ry, turn?)` (put gets (u, v) as `fillEllipse` does, whatever the turn),
  `strokeEllipse`, `strokeLine(put, a, b)`, `fillCapsule(put, a, b, half)`
  -- and `moved(dx, dy)` and `turned(turn, about?)`, a space for a part
  that hangs from this one (an arm turned at its shoulder).

## fried-light.js — optional lighting for a character grid

```js
import { createLighting, dayAt, sceneLight, shareLight, toneGlyph } from "./addons/fried-light.js";
```

`fried-grid`'s `createLight` is a flat field: it knows where light falls,
not what it falls on. This is a lighting system: every cell has a HEIGHT,
so surfaces have normals (a lit side and a dark side) and things throw
shadows; and brightness can be carried by which GLYPH a cell gets, with no
cell background colour at all.

From a scene to the screen, lit, twelve pictures a second: a whole page
(put it beside `addons/` and serve it), for any phone or window.

```html
<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>A lamp over some stones</title>
<style>html, body { margin: 0; height: 100%; background: #070605 } canvas { position: fixed; inset: 0; margin: auto }</style>
<canvas id="view" role="img" aria-label="A lamp swinging over three stones"></canvas>
<script type="module">
import { createGrid, createGridRenderer } from "./addons/fried-grid.js";
import { createLighting } from "./addons/fried-light.js";
import { createLook, RAMPS, toneOf } from "./addons/fried-look.js";
import { createLoop } from "./addons/fried-loop.js";

const look = createLook("scratch"), renderer = createGridRenderer({ canvas: document.getElementById("view") });
const STONES = [[0.3, 0.55, 5, 2.5], [0.52, 0.4, 3, 3.5], [0.72, 0.62, 6, 2]];     // x, y (parts of the screen), radius, height (rows)
let grid, L;

function size() {
  const w = innerWidth, h = innerHeight, cols = Math.max(20, Math.floor(w / 8)), rows = Math.max(12, Math.floor(h / 16));
  grid = createGrid(cols, rows);
  L = createLighting(cols, rows, { aspect: 2 });                                   // cells twice as tall as wide
  for (const [sx, sy, r, tall] of STONES) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const u = (x + 0.5 - sx * cols) / 2 / r, v = (y + 0.5 - sy * rows) / r, d = u * u + v * v;
    if (d < 1) L.height[y * cols + x] = tall * Math.sqrt(1 - d);                   // how high the thing in each cell stands
  }
  renderer.resize(cols, rows, w, h, devicePixelRatio);
}

function draw(time) {
  const { cols, rows } = grid, lamp = { x: cols * (0.5 + 0.35 * Math.sin(time)), y: rows * 0.25, h: 6, radius: rows, color: 0xffc880, power: 1.2 };
  L.relight({ ambient: 0.05, lights: [lamp] });                                     // works out only what moved
  L.restore().finish();
  for (let i = 0; i < grid.n; i++) {
    const stone = L.height[i] > 0, light = [L.r[i], L.g[i], L.b[i]];
    const { ch, fg } = look.bare(stone ? RAMPS.stone : RAMPS.floor, stone ? 0xc8c0b0 : 0x8a7050, toneOf(L.lum[i]), 0, light);
    grid.ch[i] = ch; grid.fg[i] = fg; grid.bg[i] = look.ground;
  }
  renderer.draw(grid);                                                             // only the cells that changed
}

// Twelve pictures a second, each held: the clock ticks in twelfths, and a frame with no tick draws nothing.
const loop = createLoop({ step: 1 / 12, render() { if (loop.stats.steps) draw(loop.time); } });
addEventListener("resize", () => { size(); draw(loop.time); });
size(); draw(0);
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) loop.start();
</script>
```

- `createLighting(cols, rows, { aspect? })` -> `{ height, nx, ny, nz, r, g,
  b, lum, shade, maxHeight, clearHeights, normals, ambient, addField, point,
  relight, restore, kept, spill, finish, paint, daylight, day, stands, foot, deep, upright, lightAt }`
  (the last eight are the daylight, below). Each frame: write `height` (in rows), call `normals()`, then
  `ambient(r, g, b)`, any `addField(lightField, k)` (a `createLight`
  field of the same size, worked out some other way: moonlight), one `point({ x, y, h,
  radius, color, power, shadows })` per lamp (x, y in cells; h, 6 by default, and radius, 20,
  in rows; `color` `[r, g, b]`, 1 for full, or `0xRRGGBB`; `y0`, `y1` keep
  it to those rows), with `h` above the top of whatever it is to light, `spill(emissive, k, radius)` for whatever shines by itself,
  and `finish()`, which fills `lum` (a brightness from 0 up: give it to
  `fried-look`'s `toneOf`). `shade` (0.22) is how much
  of a lamp still reaches a shadowed cell. Shadows are a sweep: outward
  from the lamp along a ray to every cell on the edge of its reach,
  keeping the horizon, so every cell on a ray is visited and a thing one
  cell wide, a slanting wall too, throws a whole shadow. `shadows: false` casts none;
  `shadows: "walk"` is the older way (from each cell a walk toward the
  lamp of at most 24 steps: about three times dearer, and it can step
  over a thing narrower than its stride). For `spill(emissive, k = 1,
  radius = 2)`, `emissive` is a colour per cell (0 for none); each
  shining cell gives `k` of its colour to the cells within `radius` rows,
  most to the nearest. It costs only the cells that shine (a blur of a
  whole field costs every cell, every pass).
  The KEPT light, for a scene where most things stand still:
  `relight({ ambient, fields, lights, refresh?, movers? })` gives the same light as
  `normals()`, `ambient()`, `addField()` for each `[field, k]` of `fields`
  and `point()` for each of `lights`, into `kept` (`{ r, g, b }`), and
  remembers each lamp's share. Called again, it finds in each row the span
  of cells whose height changed, works the normals out again round them,
  and for each lamp sweeps again only the rays that point at what changed
  (the wedge of directions those spans lie in, as the lamp sees them),
  each from where it first meets a changed cell (a shadow at a cell
  depends only on the heights between the lamp and the cell). A long thin
  thing seen end on is a narrow wedge, however wide the box round it. A lamp that moved, or changed `h`,
  `radius` or `shadows`, is worked out again by itself; one whose colour
  or power changed is only added up again; one no longer in the list is
  taken out. The result is the light the same room would get lit from
  nothing, to the last bit. A lamp is known from call to call by its `id`
  (or its place in the list). `fields` are taken to be steady (read again
  when the list changes, or with `refresh: true`). It returns `{ changed,
  x0, y0, x1, y1, full, partial, rays }`: whether anything changed and in
  which box of cells, how many lamps were worked out whole and in part,
  and how many rays were swept. `restore()` copies `kept` to `r`, `g`,
  `b`, so a frame's quick lights (`point` with `shadows: false`, `spill`)
  go on top and `finish()` ends it. Do not call `normals()` or `ambient()`
  as well: `relight` does both.
  It is made for one size: after a resize make another. A field of another
  size, or a light with a place or power that is not a number, is left out
  and said once in the console.
- `shareLight(lights, { most?, aspect? })` -- many lamps in one place add up to plain white,
  shadows and all. This gives the list back with each lamp's `power` turned down by as much as
  the light where it stands, its own and its neighbours', is over `most` (1.6). Lamps
  that stand apart keep all they had. Pass the result to `relight`: only a `power` differs, so
  nothing is swept again. `fried-elements` does this for its own flames.
- `toneGlyph(chars, t, jitter?, bands?)` -- the glyph for a brightness
  from a ramp of characters (nothing to dense); `jitter` (-0.5..0.5, a
  stable hash of the cell) roughens the band edges, `bands` snaps to hard
  steps first.

- `createLighting(cols, rows, { smooth })`, with a `fried-smooth` setting: `paint` lights in finer steps, and the shadows of `movers`
  glide from cell to cell. Without it, and at 0, as ever.

### Depth for a picture seen from above

```js
const { createGrid } = await addon("fried-grid.js"), { createLighting } = await addon("fried-light.js");
const COLS = 40, ROWS = 20, flat = createGrid(COLS, ROWS), shown = createGrid(COLS, ROWS), L = createLighting(COLS, ROWS);
flat.clear(".", 0x9ab86a, 0x5c8a3c);                              // a field, painted flat, no light worked in
const put = (x, y, ch, fg, bg, height, foot, deep, upright) => { const i = flat.index(x, y); flat.set(x, y, ch, fg, bg); L.height[i] = height; L.stands(i, foot - y, deep, upright); };
for (let x = 10; x < 24; x++) for (let y = 5; y < 13; y++) y < 10     // a hut that stands on row 12: its roof, and the wall that faces you
  ? put(x, y, "/", 0xf0d088, 0xd0a850, 4.6 - Math.abs(x - 16.5) * 0.3, 12, 4, 0)
  : put(x, y, " ", 0, 0xd0ac7c, 1.8, 12, 4, 1);
L.paint(flat, { hour: 17.5, to: shown });                         // low sun from the right: a long shadow to the left
L.paint(flat, { hour: 22, lamps: [{ id: "lamp", x: 27, y: 14, h: 4, radius: 12, color: 0xffbc78 }], to: shown });
```

- The one step, `paint(grid, { hour?, day?, lamps?, strength?, contact?, longest?, flat?, keep?, haze?, hazeColor?, movers?, inset?, to? })`
  lights a finished picture from `height`, and returns the grid that holds the result. Paint each thing in its own colours, with no
  light in them, and say how high it stands. Ink and the colour behind it are lit together, so what could be read in the sun can be
  read in a shadow. Open level ground at noon keeps exactly the colours it was painted in.
  `hour` is 0 to 24 (12.5), any part of one; or `day`, a light of your own like `dayAt` gives (what it leaves out is noon's).
  `strength` is how deep it looks: 0 flat, 1 the usual, 1.5 a lot. `contact` (1) is the darkness where things meet the ground.
  `lamps` are lights as `relight` takes them; they come up as the day goes down and cost nothing by day.
  `longest` (14) is the longest shadow in rows: seen three times as close, heights are three times as many rows, so give 42.
  `flat` is the one ground colour of art made of characters alone: it stays and only the ink is lit. `keep` has a number for each
  cell of the grid, and one that isn't 0 is left alone (a lit window, words). `haze` (0 to 1) makes a picture from high up paler and
  cooler (`hazeColor`), the ground more than what stands on it. `to` is another grid of the same size to write into, so that the
  painting stays flat and needn't be painted again; without it, paint afresh before each call. Then `fried-backing`'s `apply`, then
  words, flames and whatever shines by itself.
- Where a thing stands, `stands(i, foot, deep = 2, upright = 0)`, for things drawn from the front in a picture seen from above: a wall goes up the
  screen, and all of it stands on one row of ground. Say it beside `height` for each cell drawn so: how many rows below this one the
  thing stands, how many rows of ground it takes, and 1 for a wall that faces you. Then a tree's shadow starts at its trunk, and a
  front wall is a little darker than the roof but never black.
  Lamps know it too: a fire on the ground lights the wall behind it and the side of a roof that is turned to it, however much taller
  than the fire; put a lamp on the ground before a wall, not in it. With heights alone a thing lies where it is drawn, and its shadow
  runs all the way up beside it. `stands(i, 0, 0)` takes it back; `foot`, `deep` and `upright` are the arrays, `null` before the first.
- Shadows for who walks about, `movers`, `[{ x, foot, wide = 1, tall = 1.6 }]`: their left cell and the row they stand on. Each throws a shadow and
  `height` needn't hear of them. Paint them after, in `lightAt(x, y)`'s light (`[r, g, b]` for `litColor`), asked a row above their feet.
  Or paint them into the flat picture with a `height` of their own: only what they alter is worked out again.
- A view that slides, `inset`, `[left, top]`: the grid shows only a part of what is lit, from this cell on. Make the lighting 28 columns and 14 rows
  larger on each side (seen three times as close, three times that): shadows then come in from outside instead of popping up at the
  edge. Only what is seen is worked out. Lamps, movers and heights count in the lighting's cells. If the lighting is as large as
  the map, change `inset` as the view goes and that is all.
- Over a map without an edge, `slide(dx, dy)`: the view went `dx` columns to the right and `dy` rows down. Call it before you write the
  heights of the new place. Everything that was worked out goes with it, `height` and what `stands` was told too, so you may write all
  the heights again or only the new edges (level ground until you do). `paint` then works out only the edge that came into view, and
  the picture is the one it would have made from nothing. Paint only the new edge of your own flat picture too: painting all of it
  afresh costs more than the light does (a village of 98 x 46, close up: 11 to 13 ms a picture). Give the lamps `id`s, or they are
  taken for each other as they come and go. Without the call the picture is the same and takes three to four times as long. For
  another zoom, make another lighting.
- `dayAt(hour)` -> `{ sky, sun, from, high }`: the light of an hour. `from` points to the sun on the picture (up is negative; it is
  always in the upper half, since a hill lit from under reads as a hole), `high` is how many rows the way there climbs for a row
  along. By night it is the moon.
- `sceneLight(hour, { turn, front })` -> `{ sun, ambient }`: the same light for a scene of models, to spread into `fried-mesh`'s scene:
  `{ camera, meshes, ...sceneLight(9) }`. The map's right is the scene's x, its bottom z; `turn` turns the sun's way by so many degrees, `front: true` brings the sun to
  our side, as far to the left or right and as high, for a scene seen from the side (`fried-relief`). A light of your own
  like `dayAt` gives works in place of the hour.
- The daylight alone, `daylight({ sky, sun, from, high, strength, contact, longest, movers, view? })`, is worked out into `day`, a field `{ r, g,
  b }` with 1 for open ground at noon, for a game that chooses its characters by the light: `L.relight({ lights }); L.restore()
  .addField(L.day).finish()`. It is kept, as `relight` is, and returns `{ changed, whole, cells }`. `view`,
  `[x0, y0, x1, y1]`, is the part that is seen: only that is worked out, and only there is `day` right (`relight` takes it too).
- Heights should rise evenly: a step of a cell shows as an edge. A roof wants its slope, a treetop a dome.
- A view of 98 x 46 characters over a lighting three times as close (266 x 130) takes 1 ms a picture while it slides by day, 1.6 at night
  with a fire, 0.9 when the sun moves, 1.1 with six people walking (Node 22, Xeon).
- It costs, at 100 x 90 characters, 0.5 ms a picture with people walking, 1 at night with four lamps, 3 to 4 when the sun moves too
  (Node 22, Xeon; a phone takes longer). `examples/depth/` has a village with a switch between flat and deep, the hour and the
  strength on sliders (`node examples/depth/build.mjs` makes it one HTML file). Types are in `addons/fried-light.d.ts`.

## fried-relief.js — optional light for a figure seen from the side

`fried-light` looks down on a sheet of heights. A figure seen from the side has none, only an outline. `fried-relief` blows that up, as
soap does in a hoop: a circle becomes a ball, an ear a small one beside it. Then a sun falls on it, and lamps. It imports nothing.

```js
import { createRelief } from "./addons/fried-relief.js";
import { sceneLight } from "./addons/fried-light.js";
import { createGrid, TRANSPARENT } from "./addons/fried-grid.js";

const bird = createGrid(24, 12).clear(" ", 0, TRANSPARENT);          // painted flat, each thing in its own colours, air see-through
for (let y = 0; y < 12; y++) for (let x = 0; x < 24; x++) if ((x - 11.5) ** 2 + ((y - 5.5) * 2) ** 2 < 100) bird.set(x, y, "v", 0x5a2810, 0xe87838);
const round = createRelief(bird);                                    // once for each picture: of one that tumbles, for each turn
const lit = round.light({ ...sceneLight(9, { front: true }) });      // { cols, rows, ch, fg, bg }: draw where round.own[i] is 1
```

- Roundness, `createRelief(picture, { filled?, flat?, rim?, aspect?, sweeps? })`, from a grid or `{ cols, rows, ch, fg, bg }`. The thing is wherever there is ink
  or a colour behind it (all but blanks on `flat`, a grid's one ground colour), or where `filled` (given, or the picture's own) isn't 0. `rim` is how many
  columns in from its outline it bends: 0 all the way, a ball; 3 or 4 for a wall, a van, a hill, whose middle is flat. A thing that goes on past the picture's edge
  bends there too, so give the picture more room than is shown.
- Light on it, `light({ sun?, ambient?, lamps?, steps?, wrap?, strength?, hue?, tones?, keep?, pick?, stamp?, to? })`, gives the picture's colours lit, ink and ground together, and
  leaves the picture as it was. What it returns is written over by the next call. The same light again is the same object and no work.
  `sun` and `ambient` are `fried-mesh`'s: `{ dir, col, power }`, `dir` the way the light goes, `[x, y, z]`, y up and z towards us. `sceneLight(hour, { front: true })` gives both,
  the very sun a map has at that hour, brought to our side; `sun: null` is none.
  When the sun is low most of what one sees of a figure lies in the shade: `sceneLight(hour, { front: true, glow: 1 })` brings half of a low sun's light round to the
  far side (0, as it comes: none), the lit side stays as it is. At noon and by night it does nothing.
  `steps` (3) is how many steps a light takes from none to all, so 3 makes four flat tones; 0 is smooth. From one setting `v` between 8-bit (0) and smooth (1):
  `steps: v < 1 ? Math.round(3 / (1 - v)) : 0`.
  `wrap` (0.35) is how far round a light reaches; 0 is the hard edge of a place without air. The far side gets `ambient` and nothing else.
  `strength`: 0 flat (that hour's light all over), 1 the usual, 1.5 a lot.
  `hue` (1) is how far a thing keeps its own colour in the shade. The sky is blue, and half of a figure gets only the sky: multiplied by it cream goes slate, a
  yellow goes olive, and with a red sun both go lilac. With `hue` what is warm stays warm, what is pale stays paler, a green thing by night is dark and not blue, and
  no colour gets more purple than it was painted. Snow, painted bluish, stays bluish. A blue lamp is still blue. 0 multiplies and no more.
- Lamps are `relight`'s, `{ x, y, h, radius, color, power }`, in characters of this picture: take off where it stands. Or `{ dir, color, power }`, a light with no place:
  lava below is `{ dir: [0, 1, 0], color: 0xff7020 }`. They throw no shadows here.
- A game's own tones, `tones: [[0.5, 0.64, 0.65], [0.76, 0.87, 0.86], 1, 1.2]`, the dark side first, in place of sun and ambient: what each leaves of a colour. A tone can mix toward
  a colour too: `{ to: 0xffffff, much: 0.35 }`, over what `of` leaves of it (`of: 1.1`, all of it if left out); eyes that should stay black go in `keep`. And
  `pick(color, light, tone, lit, i, ink)` has the last word, asked for the ink and the ground of each character, `i` its place in the picture's arrays. Eyes that shine by
  night: `(c, light, tone, lit, i) => (night && c === EYE && round.normals[i * 3 + 2] > 84 ? 0xf8f0a0 : lit)`. A `pick` made once and kept costs least.
  `keep` leaves characters alone (eyes, a lit window). `stamp`: another number when colours, or `keep`, have changed in the arrays they are in.
- A figure that changes its outline: `update()`, or `update(next)` with another picture of its size. Nothing new is made.
- With other lamps of the scene, shadows aside: `into(L, x, y)` puts heights and normals into a sheet of `createLighting`; then `L.ambient().point(lamp)`, and not
  `L.normals()`, which takes the empty air beside an outline for a cliff.
- It costs (Node 22, a cloud machine) 0.04 ms for the outline of 206 characters, 0.01 for a sun on it, 0.03 with a fire; for 2,700 characters 0.7, 0.07 and 0.3. 16 bytes a
  character of the picture. `examples/relief/` has a robin twice, flat and round (`node examples/relief/build.mjs` makes it one HTML file).

## fried-camera.js — optional: a camera for a game, in 3D or on a flat map

Like somebody who holds the camera for you: say what should be in the picture, and they walk there without a jolt and stand still when told. It is for `fried-mesh`, `fried-card`, `fried-painter`, `fried-march`, `fried-board`, `fried-rings` and all else that takes `{ pos, look, fov }`, and for flat maps. Fingers, mouse and keys are `fried-camera-hands.js`; both come by one name, `fried.camera.js`.

```js
import { createGameCamera } from "./addons/fried-camera.js";

const cam = createGameCamera({ near: 6, far: 400, away: 80, tilt: 50, x: 0, z: 0 });
cam.size(360, 600);                                   // the picture's box in CSS pixels, and again when it changes
const ship = { x: 10, y: 2, z: -40, r: 9 };
cam.go(ship, { away: 20 });                           // glide there
cam.follow(ship, { away: 15 });                       // and stay with what moves
cam.frame([ship, { x: 0, z: 0, r: 5 }], { pad: 20 }); // all of them, as large as they go
cam.room({ bottom: 180 });                            // a panel covers that much: the middle moves up
cam.shake(0.6, { x: 5, z: -30 });                     // a blast, weaker from further off
cam.back();                                           // to where it was before the last of these
if (cam.step(1 / 60)) { /* the picture is another: renderer.render(grid, { camera: cam.camera, meshes }) */ }
```

It stands on a few numbers: the spot it looks at (`x`, `y`, `z`), how far off it is (`away`), which way round (`yaw`, degrees, 0 in front, as `orbitCamera` has it), how high over it (`tilt`: 90 straight down, 20 low over the ground) and `fov`. All can be read on it at any time; they are changed by asking for a move.

**Each picture**: `cam.step(seconds)`, or `cam.tick(ms)` with the clock `requestAnimationFrame` gives (after a pause it goes on from where it was). True: the picture is another. False: nothing has moved, and nothing was worked out. Give it time on the wall, not a loop's that stands still for a blow, unless the camera should stand still with it. Every move is the same at 20 pictures a second as at 144. What is asked for on the way is taken up at the speed it has.

**What a game asks for**, each `-> cam`:

- `cam.go(place, view)`: glides there. `place`: `{ x, y, z }`, `y` left out for the ground there; `null` stays over this one. `view`: `away` (or `unit`, CSS pixels to 1 of the world; or `wide`, how much of the world fits across; or `zoom`, 0 to 1), `yaw`, `tilt`, `fov`, and what is left out stays as it is. `seconds`: 0 is at once; left out, as long as such a way takes. A long way is flown higher up (`rise: false`: not). `done(there)` at the end, with `false` if somebody took over. `cam.put(place, view)`: at once, for where a game begins.
- `cam.follow(thing, view)`: goes there and stays with it, without lag. `thing`: anything with `x`, `y`, `z`, read anew in each picture, or a function that gives them (null once it is gone). `yaw` may be a function too, for a camera that turns with it. `ahead`: looks so many seconds ahead of where it goes. `up`: so much above it. `keep: true`: pulled, it turns round the thing; else a pull lets go. A pinch never does. Give it the place where the thing is drawn: a game that moves sixty times a second on a screen of ninety pictures draws it between two steps (`alpha` of fried-loop's `render`), or the whole world behind it goes in those steps. `cam.letGo()`, `cam.following`.
- `cam.frame(things, view)`: one or a list, each with a place and `r`, how big it is round that, in the part that `room` leaves free, with `pad` pixels to spare. As large as `near` lets it.
- `cam.room({ top, right, bottom, left })`: how much panels cover. What it looks at glides to the middle of the rest. `{}` when they are gone.
- `cam.shake(strong, at, seconds)`: 1 is a heavy blow. `at`: where; `at.reach`: from how far off it is half as strong.
- `cam.back()`: to where it was before the last `go`, `frame` or `follow`, and with whom; again, to the one before that. False if there is none. `note: false` in a `view` keeps a move out of it. `cam.view()`: how it looks, as plain data, for a save file: `cam.put(v, v)`.
- For buttons, sliders, keys and sticks: `cam.zoomBy(2)`, or `cam.zoomBy(2, px, py)` with what lies under that place staying there; `cam.zoomTo(0.5)`; `cam.turnBy(30, -10)`; `cam.steer(right, ahead, closer, turn, tilt)`, each -1 to 1, which goes on until it is told 0.

**What is where**: `cam.project(x, y, z)` -> `{ x, y, depth, unit }` in CSS pixels, null behind the eye. `cam.under(px, py)`: the spot of the ground that was tapped, null for the sky. `cam.sees(x, y, z, r)`: whether a ball can be in the picture, so that the rest need not be drawn. The first two answer with the same object each time.

**Detail by the zoom**: `s.stage = cam.stage([2.5, 9, 24], s.stage, cam.project(s.x, s.y, s.z)?.unit)`: how many of these sizes (CSS pixels to 1 of the world) a thing is past, so that it is a few triangles from far off, every plank near by, and has a cat on it nearer still. Handed what it said last, it takes an eighth more to change, and nothing flickers between two.

**Settings**, as options and at any time on the camera: `near`, `far` (a finger can pull a little past them, and it comes back). `low`, `high`: how far it can be tilted. `lean`: how many degrees lower it stands at its nearest than at its farthest, so that close up is seen from the side. `within: [x0, z0, x1, z1]`: the land it stays over (or a function that gives it, for how much of the world the picture is wide), and `inside: 1` keeps the edge of it out of the picture. `ground`: a number or `(x, z) => height`, and `clear`: how far above it the eye stays. `pick: (px, py) =>` how far off what is there is (`mesh.depth`, from the last picture), or `{ x, y, z }` of the thing there, or null: then a zoom goes to a mast, and not to the water behind it. `hand` 0.035: seconds, how closely it follows a finger. `fling` 0.32: how long it runs on when it is let go, 0 for not at all; it stands still within a second and a half, and doesn't creep to its end. `calm: true` for who asks for less motion: nothing runs on or shakes, and `go` is there at once. `smooth`: a `fried-smooth` setting: at 8-bit the picture moves twelve times a second; null, with every one.

**A flat map**: `createGameCamera({ flat: "up", x, y, unit: 4, near: 40, far: 1 })`. `"up"`: y grows up the screen, as on `fried-atlas`; `"down"`, as on a sheet of characters. Places are `{ x, y }`, `project(x, y)`, `sees(x, y, r)`; `near` and `far` are CSS pixels to 1 of the map. All of the above is the same, but for the tilt. `cam.toMap(view)` sets a `createMapView` (with `smooth` on) to what it sees; `cam.edge()` -> `{ x, y, unit }`, the left edge and the edge where y is least: `board.flat(e.x, e.y, e.unit)`, or a `fried-layer` in characters.

**For hands of your own**: `cam.grab(px, py)` takes hold of what lies there, `cam.pull(px, py, by, turn, tilt)` says where it is now and how much larger, turned (clockwise) and tilted since, `cam.drop()` lets go. `cam.hold()` stops what runs on. `cam.before`: a function called at the start of each step.

**What it costs** (Node 22, a cloud machine): 0.02 microseconds a picture at rest, 0.25 to 0.9 while it moves, nothing thrown away. 7.6 KB packed, 11.7 with the hands and `fried-pointer`. It imports nothing. Not checked: a real browser, a real phone, the graphics card. Types are in `addons/fried-camera.d.ts`. `examples/camera/` has it all to try.

- Not in it: walls between the eye and what it looks at, and rolling the picture.
- What `cam.camera` gives is the same object in every picture: copy it if you keep one.

## fried-camera-hands.js — optional: fingers, mouse and keys for that camera

```js
import { createGameCamera } from "./addons/fried-camera.js";
import { createCameraHands } from "./addons/fried-camera-hands.js";

const cam = createGameCamera({ near: 6, far: 400, away: 80 });
const hands = createCameraHands(cam, {
  takes: (p, press) => p.y > 40,                       // false: this press is the game's own
  onTap(p) { const spot = cam.under(p.x, p.y); },
});
// on a page: const off = hands.attach(canvas);  or ui("canvas", { key: "view", ...hands.props }) and hands.key(event)
```

| | |
| --- | --- |
| one finger | pulls the land along, and it runs on when let go |
| two fingers | zoom, turn and pull at once, round the spot between them |
| two that slide up or down together | tilt; if they then part, a zoom as well |
| two quick taps | closer, there; a second tap that stays down and slides zooms with one thumb |
| mouse | pull; the wheel zooms to where it points; the right button or Shift turns and tilts |
| keys | arrows, + and -; Shift with the arrows turns and tilts |

- `createCameraHands(cam, options)` -> `{ ptr, props, key, attach, release, set, busy }`. It sets `cam.before`, so nothing is to be called in each picture but the camera's own `step`.
- Options, and live in `hands.set`: `turn`, `tilt` (false: neither fingers nor the right button, Shift or the keys do; north stays up with `turn: false`, also round a thing that is followed with `keep`), `strength` 1 (how much zoom a pinch gives; 1.5 goes further with each), `twice` 2.2 (how much closer two quick taps go; 0: both are the game's), `wheel` 1, `keys`, `on`.
- Everything `createPointer` takes goes on to it, and its callbacks are the game's: `onTap`, `onHold`, `onDown`, `onDrag` for a press that `takes` left to it. `p` is in CSS pixels of the element, as the camera has them; a `toLocal` of your own may add to that.
- The first of two quick taps has been a tap already when the second comes. `onTwice(p, press)`: what two quick taps do in the game, in place of going closer (home again, say); give back false and the camera goes closer after all. The second tap with a thumb that slides still zooms. Where a game wants each quick tap for itself, `twice: 0`.
- What fingers mean is made out once a picture: a phone sends several events a picture, and those of two fingers come one after the other.
- The element needs `touch-action: none`; `attach` sets it. Types are in `addons/fried-camera-hands.d.ts`.

## fried-look.js — optional: the look fried games are drawn in

```js
import { createLook, LOOKS, DEFAULT_LOOK, RAMPS, FONTS, toneOf, amber, pixelsToCells, shadePixels, fineGlyph, paletteRows, paintCells } from "./addons/fried-look.js";
```

FriedJS's own style, taken from the first game built on it (Spellcraft's
"We Have Magic at Home"). Characters only: the ground behind them is one
flat colour per look, never a cell background (`fried-backing` is the switch for those who want one), and how bright a thing is,
its colour and its shadow are carried by which glyph a cell gets and what
colour that glyph is. A bare surface takes the glyph for how much light
falls on it from its material's ramp; a drawn line keeps its glyph and
takes the light as colour; what shines by itself is as bright as it is.
`fried-grid`'s renderer is set in `FONTS[0]` and `createGridUi`'s default
theme is the default look's, so a grid drawn with neither told otherwise
is already in this look.

- `LOOKS` -- `scratch` (Scratchboard: black ground, light scratched out of
  it in each thing's colour; the default), `phosphor` (the same through one
  amber gun), `woodcut` (paper ground, the dark inked in, tinted, only fire
  in red), `colour` (Colour on paper: an off-white paper ground, each thing
  in its own colour darkened just enough to read on it, never left bare, the
  darker the denser its glyph; `lit`, so pixel art in it is lit from the
  top left by `pixelsToCells`). Each has `id`, `name`, `note`, `ground`,
  `paper`, `mono`, `ui` (and `lit: true` for `colour`).
- `DEFAULT_LOOK` -- `"scratch"`.
- `createLook(id?)` -> `{ id, name, ground, paper, mono, lit, ui, bare, drawn,
  shine, css }` (an unknown id gives the default, and says so on the console). One of your
  own begins as one of the four: `createLook({ from: "colour", ground: 0xfbe6b8, ink:
  0x302010, ui: { accent: 0x2060a0 } })`, every part but `from` optional, and `id`, `name`,
  `note` too. The words' quieter colours are worked out between `ground` and `ink` unless `ui` has them,
  and on a paper darker than Colour on paper's things are inked darker, to be read as well. `ink` is also
  what Woodcut inks with. `bare(ramp, albedo, t,
  grain?, light?)` -> `{ ch, fg }`: a bare surface at tone `t` (0..1),
  `grain` a stable -0.5..0.5 per cell that roughens where one glyph gives
  way to the next, `light` the light's colour. `cell(c, out?)`: the same for a
  cell as `fried-mesh` hands it to `pick`, filled into `out` when given. `drawn(albedo, t, light?)`
  -> the ink of a drawn glyph. `shine(emit)` -> the ink of what shines.
  `ui` is a `createGridUi` theme; `css()` gives `--look-ground`,
  `--look-ink`, `--look-dim`, `--look-faint`, `--look-accent`,
  `--look-panel`, `--look-select` and `--look-font`, for whatever round the
  grid the page draws itself.
- `RAMPS` -- glyphs from nothing to dense for `plain`, `wood`, `wall`,
  `floor`, `cloth`, `stone`, `skin`, `fur`, `wax`, `page`, `leather`,
  `metal`, and `dense` (ten glyphs, nothing to `@`, Colour on paper's).
- `FONTS` -- the type: `plain` (the default) and five to offer as choices.
- `toneOf(light)` -- brightness to a 0..1 tone (1 - e^(-1.85 l)): quick to
  rise out of the dark, slow to burn out.
- `amber(t)` -- phosphor's one gun at 0..1.
- `pixelsToCells({ width, height, pixels }, { look?, ramp?, light?, down?,
  outline?, fine?, shade?, box?, backing? })` -> `{ cols, rows, ch, fg, filled }`: pixel art in the look
  (and `bg` with a `fried-backing` setting that is on).
  `pixels` holds a colour per pixel, -1 for nothing. A cell is one pixel
  across and `down` (2) pixels down, so the picture keeps its shape in
  cells twice as tall as wide. A cell whose pixels are all filled takes a
  glyph from `ramp` for how bright its colour is (never blank in the
  scratched looks: a dark eye is a speck, not a hole), or at the picture's
  left or right edge `(` or `)`; a cell with only its top filled is `'`
  (a backtick at the left edge), only its bottom `.`. `filled` marks the
  cut-out. With `fine: true` a cell reads 2 x 4 pixels instead and its
  glyph is chosen by the shape its inked pixels make (`/ \ ( ) . _ ' " -`
  and the rest, `fineGlyph(mask)`); only a solid cell takes the ramp. A
  cell holding two clearly different tones inks the light part (the dark
  on paper) and a mostly inked one round a small patch is `o`, so an eye
  survives. For pixel art drawn with no ground behind it, where the
  outline has to be carried by the glyphs alone. `ramp` defaults to
  `RAMPS.plain`, or `RAMPS.dense` in a lit look. In a lit look (`colour`)
  the picture is lit from the top left first (`shadePixels`, round `box`
  if given); `shade: true` or `false` says so in any look. Pass the
  thing's own `box` so the light stays put while props come and go.
- `shadePixels({ width, height, pixels }, { box? })` -> a new picture lit
  from the top left: each pixel 0.6 to 1.22 times its colour, brighter
  towards the top left of `box` (`{ x, y, w, h }`, default the box round
  every filled pixel), darker towards the bottom right and round the rim.
- `fineGlyph(mask)` -- the glyph fine mode gives a 2 x 4 mask (bit
  `row * 2 + column`).
- `paletteRows(rows, palette)` -> `{ width, height, pixels }` from rows of
  palette keys (`.` is nothing).
- `paintCells(ctx, cells, { x?, y?, cw, chh, font?, weight?, ground?,
  groundAlpha? })` -- draws cells on any 2D context: the cut-out in
  `ground` (one flat colour, in runs; left out, the glyphs alone), then
  each glyph centred in its `cw` x `chh` cell. For a small picture (a
  sprite, an icon) that does not need a whole `createGridRenderer`.

## fried-backing.js — optional switch for colours behind the characters

```js
const { createBacking } = await addon("fried-backing.js"), { createLook } = await addon("fried-look.js"), look = createLook();
const backing = createBacking({ own: true, flat: look.ground }), gui = createGridUi();

function picture() {
  grid.fill(20, 8, 12, 6, " ", 0, 0xc8503c);                 // the scene: here a wall that is nothing but colour
  backing.apply(grid);                                       // between the scene and the words
  gui.begin(grid, { x: -1, y: -1, down: false });
  if (gui.button("backing", 2, 2, backing.on ? "Background colours: on" : "Background colours: off")) backing.on = !backing.on;   // live
  gui.end();
  renderer.draw(grid);
}
picture();
```

Some pictures made of characters look better with some of each thing's own
colour behind its characters, others as characters alone on one flat ground.
This is one setting for it, the same in every game.

- `createBacking({ own, on, flat, strength, ramp, least, away, stars, bright, vivid, pen, whole, full })` -> `{ on, own, flat, strength, least, away, stars, bright, vivid, pen, whole, full, set, apply, cell, seen, behind }`.
  `own` (false): how the game's art is made: true if it has colours behind
  its characters by itself. It is also how the switch starts; `on` starts it
  otherwise (a saved choice). `flat`: the one ground colour of the look
  without them (Scratchboard's if left out). `strength` (0.6): how much of a
  thing's colour lies behind it where fried works it out. `ramp` (`FILL`):
  glyphs from nothing to dense. `least` (80): on a dark ground, how bright, of
  255, the ink is at least that stands for a colour; lower (58) keeps a night
  dark and lets one lit window shine, higher (130) keeps a black piano to be
  seen at night. A game with both keeps two settings: one for hills and ground
  at 80, one for its things at 130, and turns them together. Seven more make the look
  without colours stronger, for a game that finds it pale; leave them out and it is as it was:
  - `away` (0.32 on paper, 0.5 on a dark ground): how far a `"far"` sheet is mixed into the
    flat ground. Clouds and fences by day are nearly the paper's colour already: 0.2.
  - `stars` (false): a character that stands by itself on the flat ground of a `"far"` sheet
    isn't mixed away.
  - `bright` (0; 0.35 is good): on a dark ground, how bright a `"thing"` looks at least, 0 to 1,
    by its luma. `least` goes by the strongest channel, and a red of 213 looks as dark as a dim grey.
  - `vivid` (false): an `"area"` keeps half as much hue again on a dark ground, as a `"thing"`
    does, and has `bright` too: grass stays green at night.
  - `pen` (0; 0.6 is good): on paper, how far a dark line on a pale thing is mixed into the black of a
    pen, like the rims fried draws itself.
  - `whole` (false): a `"far"` or an `"area"` sheet is read as one thing: no rim where two of its own
    colours meet, so a hill in bands of light or a tiled roof has no stripes across it. Of what was drawn
    on a colour only lines (ink far from its ground in light) and capitals stay, as on a `"thing"`, so a
    pale line between two boards goes too: draw that dark, or read that sheet without it. It still ends in a rim where the sheet does.
  - `full` (false): large things get denser characters: an `"area"`, a `"far"` sheet, and a `"thing"` on a dark
    ground, each from a row of its own. Very pale ground on paper, a cream wall, stays bare. A `ramp` of your
    own goes before it.

  Which of the two, by what two games with them saw: by day both, for hills and for ground (`full` alone
  leaves broken dark stripes, worst on hills). At night both for a `"far"` sheet, so that a house front is one
  even wall with its windows lit; but for ground at night look at the pictures first: `whole` turns the tufts of
  dark grass into dashes. Keep one setting for each sheet and turn them together.

  `on` may be set at any time; `set({ ... })`
  changes any of them.
- `backing.apply(grid, { keep, at, as, over, to, own, flat })` turns a finished picture into the
  look that is on, and returns the grid that holds it. **In the look the art is
  made in it touches nothing.** In the other:
  - *Off*, from colours: every ground goes. A cell that was only ground gets a
    character as dense as the ground stood out, and `. - | ( ) '` where a
    shape ends, so a head or a wall that was nothing but colour is still there.
    Blocks (`█ ▀ ▄`) turn into
    characters of about their shape. A dark line on a light ground turns light
    (on paper, light words on red turn dark); coloured ink keeps its colour. On
    a dark ground ink gets a fourth brighter, its hue kept. On paper it gets
    darker and its hue half as strong again, and rims are drawn dark, so that a
    white cloud or a hen is still there by day.
  - *On*, from characters alone: cells that lie among others with ink get some
    of that ink's colour behind them, one even colour through a letter made of
    `#`, and so does a bare cell with ink on all four sides. A star, a spark or
    a thin line doesn't, nor does any patch of under 12 cells. A cell with a ground of its
    own keeps it. This is a guess from what shows: a surface drawn with few
    characters comes out in patches. `fried-mesh` and `fried-march` know the
    surface: give them the setting (below).
  - `keep`: `[[x, y, wide, high], ...]`, what stays as it is: a speech box
    painted among the scene. A colour in the list, `0xfff8e0`, keeps every cell
    on that ground: all speech, every sign. Words painted after `apply` need nothing.
  - `at`: `{ x, y }`, the world's character in the grid's top left corner: the
    characters then travel with a camera, and `renderer.scroll` keeps its
    worth. A `fried-layer` layer fits as it is.
  - `as`: how the picture is read without its colours.
    - `"plain"`, also when left out: every character the art drew keeps its
      place, and only bare ground and solid blocks turn into characters. A cell
      is read by itself and its four neighbours, so nothing far off and no
      camera changes it. For art that has its characters already, and any that
      mixes a shade for every cell.
    - `"scene"`: a whole picture in flat colours. A wide stretch (a sky, a
      field) is woven, every other cell, fewer and fainter, so that what stands
      before it is seen first; the art's own tufts in it stay. Elsewhere a dot
      or a dash that was only a shade of its ground gives way to it. A stretch
      is a colour that reaches over three quarters of the width and fills a
      twentieth of the picture, and what lies along it with no rim between. A
      colour has one answer for the whole picture and keeps it; a field that
      comes in from above or below turns when there is enough of it to be one.
      Not for a ground in many mixed shades: colours near the limit come and go.
    - `"thing"`: a hero, a sprite with a colour behind each character, on a
      sheet of its own: full, in the denser row `DENSE`, its hues half as strong
      again on a dark ground too, and no rim between two of its own colours. Of what was drawn on a
      colour only lines (ink far from its ground in light) and capitals stay.
    - `"area"`: ground and walls on a sheet of their own: woven.
    - `"far"`: hills and clouds on a sheet of their own: thinner, and mixed into
      the flat ground.
  - `over`: true for a sheet that lies over another: one cell all round what
    stands on it is closed as well, so that what is below stops short of it.
  - `to`: another grid of the same size to write into, for a picture that isn't
    painted afresh each time. `own`, `flat`: other than the setting's, for this
    picture.
- `backing.cell(ch, fg, bg?, out?)` -> `{ ch, fg }`: one cell without its ground, for a
  game that draws part of that look itself. A face five characters wide or
  less reads better so: `.---.` over `(: :)`. A block is one character here,
  however bright: an axe head is `##`.
- `backing.seen(color, least?)` -> that colour as ink that can be seen by itself on
  the flat ground, for an outline or a far figure with nothing behind it.
- `backing.behind(albedo, tone, light)` -> the colour behind a surface, by its own
  colour and what falls on it (`tone` 0..1, `light` `[r, g, b]`), in 21 steps of tone, darker
  than its ink on a dark ground and lighter on paper.
- `BARE`: a character with no ink. A cell of it stays empty when its ground
  goes: a dark doorway, the white of an eye.

**3D.** `createMeshRenderer().render(grid, scene, { look, backing })` and
fried-march's `render` lay each surface's colour behind its characters, blank
cells too, when the setting is on; otherwise the picture is the one without it.
The colour goes by the tone and light as your `pick` leaves them. `pick` may
also answer with a `bg` of its own: a road whose tone goes by its grain looks
patched until it says `bg: backing.behind(c.albedo, evenTone, c.light)`. Give the
small picture of `fried-fine` the same `backing`. The sky is yours: lay it where
`depth` is Infinity, in the big picture and the small one, in the sky's colour at
that height (one colour for the whole skyline leaves a strip). `veil` takes `backing` too. **Pixel art**:
`pixelsToCells(picture, { look, backing })` has a `bg`, and `paintCells` paints it.

**Bold.** Characters by themselves need more ink than characters on a colour:
at 4 x 8 pixels, on paper above all, this does more than any other step.
`renderer.setFont(renderer.font, backing.on ? 400 : 700)` for the near things;
it does nothing while the weight is the same.

**With `fried-shutter`**: a `ground` makes it brighten thin strokes, and a
picture with colours comes out twice as bright or more. While they are on:
`shutter.set({ ground: backing.on ? null : look.ground })`.

**The switch alone.** A game that lays its own colours can leave `apply` out and
read only `backing.on`. That is as good a way to use it: the setting is then the
same one in every game, and the colours are the ones you chose.

The addon needs nothing newer of `fried-grid` than an app has: it was run beside
the one of 0.46.0. An app that draws only when something changed puts `backing.on` into what it
compares. Taking the colours from 90 x 98 characters takes about 0.4 ms on a cloud
machine with flat colours, twice that where every cell has a shade of its own, guessing them 0.7, and a road from fried-mesh costs the same with
them as without; a phone takes longer. `examples/backing/` has a farmyard painted in colour and a road
drawn in characters, each with the switch (`node examples/backing/build.mjs`
makes it one HTML file). Types are in `addons/fried-backing.d.ts`.

## fried-smooth.js — optional setting for how smoothly a game moves

fried moves in steps, as an 8-bit machine did: that is where it starts. A game that wants more,
or that lets its player choose, makes one of these and gives it to its tools.

```js
import { createSmooth } from "./addons/fried-smooth.js";
import { createGrid } from "./addons/fried-grid.js";
import { createElements } from "./addons/fried-elements.js";
import { createCycle } from "./addons/fried-cycle.js";

const smooth = createSmooth({ value: 0.5 });             // 0 is 8-bit (as without it), 1 is smooth
const world = createElements(40, 20, { smooth }), sea = createCycle(40, 20, { palette: [0x0b2a5a, 0x1f5fa8, 0x6fb6ff], ranges: [{ from: 0, to: 2, rate: 6 }], smooth });
const grid = createGrid(40, 20);

// with fried-loop: createLoop({ step, update, render(alpha) { frame(loop.time + alpha * step); } })
function frame(time) {
  world.update(time);                                    // the rules: the same steps at any value
  if (!world.moved) return;                              // no other picture is due yet
  grid.clear();                                          // your ground: draw it by world.seen
  sea.apply(grid, time);
  world.draw(grid, { water: [0x1c5364, 0xa9e6ea], fire: [0x6e1c08, 0xffe08a] });
}
frame(0); frame(0.05);
smooth.value = 1;                                        // the player's slider, live
```

**The rules never hear of it.** What burns, how far a wave runs, when a step comes: the same at every
value, so a game plays the same for everyone. Between two steps the drawing shows pictures of the way
there, and with that everything is seen up to one step later than it is (a tenth of a second for a ground, an eighth for water): draw what
a finger holds yourself, at the finger.

- `createSmooth({ value })` -> the setting. `value` is 0 to 1 and may change at any time.
  `pictures` is how many pictures a second that asks for: 0 at 8-bit, where each tool shows its own steps; 20 at
  0.25; 30 at 0.5; 60 at 0.75; Infinity at 1, one for every frame of the screen. All tools
  share that clock, so what they draw falls into the same frames. Something that steps
  faster by itself (a fire takes 24 a second) keeps its own steps.
- Who takes it, as `smooth`: `createFire`, `createFlame`, `createSparks`, `createFluid`, `createElements`
  (which hands it to its own water, fire and light), `createCycle`, `createLighting`, and `fried-mesh`'s `stepAngle`. Sparks glide anyway: only their colours change.
  Each works without it, and none loads this file.
- Light: `createLighting(cols, rows, { smooth })` makes the steps of light in `paint` finer (1/32 at 8-bit, 1/128 at 1), and lets the
  shadow of a `mover` pass from one cell into the next instead of jumping. Lamps and the hour take any number:
  let them go in your steps, `hour: 6 + smooth.steps(time, 2) / 60`, and the sun jumps twice a second at 8-bit and glides at 1.
- When to draw: `fire`, `flame`, `fluid` and `elements` have `moved` after `update(time)`:
  whether there is another picture. Ask that, and not what `update` returns: that is the steps taken, as ever, and 0 for
  every picture between two steps, so a page that draws only on a step (`if (flame.update(t)) draw()`) stays 8-bit at any value.
  `elements.happened` is news only when it isn't 0. With a clock of your own: `step` or `tick`, then
  `between(part)`, from 0 (as it was before that step) to 1.
- A step of your own, `step(size)`: whole at 8-bit, half at 0.5, none at 1. For a flame that leans with the phone,
  `createUpright({ step: () => smooth.step(Math.PI / 12) })`; for `fried-fire`'s `stepAngle(target, current, smooth.step(Math.PI / 12))`; for sprites, whose
  `snap` counts parts of a cell, `snap: smooth.value < 1 ? 4 / (1 - smooth.value) : 0`.
- For things of your own: `steps(time, rate)` is how many steps something has taken, whole ones at
  8-bit and with part of the next one when smoother (`rolled: smooth.steps(time, 4)` for a sea);
  `part(time, last, rate)` how far on from the step at `last` the picture is, 1 at 8-bit;
  `frame(time, rate)` a number that changes when another picture is due (null: when your own step comes);
  `color(ramp, u)` a colour of a ramp, one of its own at 8-bit, between two of them otherwise.

**What it costs.** One picture costs about the same at any value, so the cost goes by how many there are. Measured in Node
at a phone's size (72 x 68, its canvas too), a second of play took, at 0, 0.5 and 1: a fire 35, 50 and 89 ms, a sea 27, 81
and 147, a ground with fire, water and light 38, 80 and 142, the waterfall of a colour cycle 24, 71 and 122; the sun and six
walkers' shadows (without the canvas) 0.2 to 0.4 ms a picture at any value. A phone takes several times that: half is a good stop there.

**Less motion.** A device can ask for it (`prefers-reduced-motion`), and that wins: it decides
whether things move at all, and `smooth` only how. Hand your tools no new time, and every picture stays as it is
at any value; nothing starts to move because of it. For what must still move then, 0 is the calmer choice for a turn or a
pan, 1 for something that blinks.

`examples/smooth/` has a fire, water, a waterfall of cycling colours and a turning model with one
slider for all four (`node examples/smooth/build.mjs` makes it one HTML file). Types are in `addons/fried-smooth.d.ts`.

## fried-cycle.js — optional colour cycling

```js
import { createCycle, cycleRamp, readIndexedPng, ditherToPalette } from "./addons/fried-cycle.js";
```

Colour cycling (palette cycling), the old pixel-art trick for water, fire
and stars: the drawing stays still and the colours flow through it. You
give a palette and ranges of it that cycle; each cell you mark takes one
palette entry, and every step of a range each entry in it takes the colour
of the entry before it (the last wraps round to the first), so a waterfall
painted with entries rising down the fall runs down. Steps are whole and
never blended: a range at 8 steps a second changes 8 times a second, all
at once. `fried-grid`'s renderer redraws only the cells whose colour or
glyph changed, so a cycling scene costs the cells that moved. Plain data,
runs in Node.

```js
const cyc = createCycle(cols, rows, {
  palette: [0x0b2a5a, 0x1f5fa8, 0x6fb6ff, 0xe8f6ff],
  glyphs: ["|", "¦", ":", "'"],               // optional: the shapes cycle too
  ranges: [{ from: 0, to: 3, rate: 10 }],     // entries 0..3, 10 steps a second
});
for (let y = 6; y < 26; y++) cyc.set(20, y, y % 4); // paint once
// each frame: paint the grid, then
cyc.apply(grid, loop.time);                   // before shade() or r.draw(grid)
```

- `createCycle(cols, rows, { palette, glyphs?, ranges?, smooth? })` -> a cycle.
  `palette` is a list of colours (at most 256); `glyphs`, if given, one per
  entry (a glyph, or `null` where the cell keeps its own); `ranges` a list
  of `{ from, to, rate, reverse? }`: entries `from..to` (inclusive) step
  `rate` times a second, forward or with `reverse` the other way. Ranges
  may not overlap; an entry in no range never changes. `smooth` is a
  `fried-smooth` setting: between two steps a colour is on its way to the next, a glyph
  changes half way, and an entry beside a see-through one fades into what lies under it.
  Mistakes (a range
  off the palette, overlapping ranges, a glyph list of the wrong length,
  an entry not in the palette, a grid of another size) throw and say which.
  The cycle has `set(x, y, index, ch?)` (the cell takes entry `index` from
  now on; `ch` is the glyph it keeps where its entry has none, left out the
  grid's own), `get(x, y)` (its entry, or -1), `unset(x, y)`, `clear()`,
  `size` (cells set), `apply(grid, time)` (writes each set cell's colour at
  `time` seconds into the grid's ink, and its glyph where it has one;
  returns how many cells changed), `shown(index, time)` (the entry that
  `index` shows then), `step(k, time)` (how many whole steps range `k` has
  taken), `setPalette(colours, glyphs?)` (another look's colours, same
  ranges and glyphs, from the next `apply`), `setRanges(ranges)`,
  `palette`, `ranges`.
- `cycleRamp(stops, n, { back? })` -> `n` colours in even steps through
  `stops`, the colours of one range; with `back: true` they come back down
  again without repeating either end (`2n - 2` colours in all), so the range glows and fades rather
  than jumping from its last colour to its first.
- A palette entry of `null` is see-through: a cell showing it is left as
  the grid has it, so the scene under it shows (and `palette` reads it back
  as `null`). Rain is a range of see-through entries with one bright one
  and a dimmer tail; a lighthouse beam is a fan of rays, ray `k` taking
  entry `k` of a range with one lit entry. Repaint what lies under a
  see-through cell every frame before `apply` (`grid.copyFrom(still)`), or
  the colour it last showed stays. Two cycles can be laid one over the
  other on one grid: apply the lower one first.
- `cycle.paint(picture, { x?, y?, ch? })` marks a cell for every pixel of
  `{ width, height, indices }` (an index of -1 marks nothing), its top
  left at cell `(x, y)`; `ch` is the glyph each keeps where its entry has
  none (`"█"` for solid pixels). Pixels off the grid are left out.
- `await readIndexedPng(bytes)` -> `{ width, height, palette, indices }`
  from a palette (indexed) PNG's bytes (`Uint8Array` or `ArrayBuffer`):
  its colours, with `null` for an entry its transparency marks as mostly
  see-through (alpha below 128), and each pixel's entry, a row at a time.
  1, 2, 4 and 8 bits a pixel; a truecolour, greyscale or interlaced file is
  refused with what to do instead. Needs `DecompressionStream` (any current
  browser, Node 18 or later).
- `ditherToPalette(picture, palette, { dither?, spread?, use? })` ->
  `{ width, height, indices }`: any picture as entries of `palette`, the
  nearest to each pixel. `picture` is `{ width, height, pixels }`
  (0xRRGGBB, -1 for nothing, as fried-look's `paletteRows` gives) or a
  canvas's `ImageData` (alpha below 128 is nothing). `dither` is
  `"bayer4"` (the default), `"bayer2"` or `"none"`: a fixed 4 x 4 or 2 x 2
  pattern of dots, `spread` levels wide (0..255, default 32), added before
  the nearest is picked, so a smooth sky comes out as bands stippled
  together and stays still while colours cycle through it. `use` limits
  the entries it may pick; see-through entries are never picked.

Call `apply` after painting the grid each frame and before `shade()` (so a
light still falls on what cycles) or `r.draw(grid)`. For a look, pass the
palette through the look's own `shine` or `drawn` (and `setPalette` again
when the look changes). Types for TypeScript consumers are in
`addons/fried-cycle.d.ts`. Where it would fit in each project that uses
FriedJS, and what to change there for speed: `docs/adopting-fried-cycle.md`.
`examples/palette-picture/` is a whole picture that moves this way: a
harbour at dusk in the rain (a dithered sky, the sea, a lighthouse lamp and
its beam, the rain as a second, see-through cycle over the first), or a
picture you open.

## fried-fire.js — optional fire, sparks, embers and smoke in character cells

```js
import { createFire, createFlame, createSparks, createUpright, floatingSources, FIRE_GLYPHS, FIRE_GLYPHS_THIN, PARTICLE_KINDS, seeded, stepAngle, upFrom, uprightAngle } from "./addons/fried-fire.js";
```

A fire that is alive: a field of heat over the grid, stepped a fixed
number of times a second. Fuel along a source row keeps it hot; each step
the heat rises a row, spreads a little sideways and cools by a pattern
that rises with it, so the fire breaks into tongues that lick up, part and
join. Drawing turns heat into characters: thin ones where it is thin
(dots, quotes and backticks), denser as it gets hotter (`^ * % #`), slanted ones along a
tongue's steep side (`/ \`), and a colour from a ramp, deep at the tips to
bright at the heart. Particles rise off it: sparks, embers and smoke that
slow, flutter, change glyph as they age and fade. Plain data, runs in Node;
ASCII only by default; the same seed gives the same fire.

```js
const back = createFire(cols, rows, { sources: [{ x: 26, y: 21, width: 28, power: 0.8 }], height: 18 });
const body = createFire(cols, rows, { sources: [{ x: 30, y: 21, width: 20 }], height: 14, seed: 2 });
const sparks = createSparks();
// each frame:
back.update(loop.time); body.update(loop.time);
grid.copyFrom(still);
back.draw(grid, { colors: dim, glyphs: FIRE_GLYPHS_THIN, edges: false });  // depth: behind
body.draw(grid, { colors: bright });                                         // over it
if (Math.random() < 0.3) sparks.emit(1, { x: 34, y: body.top(30, 49), w: 12, colors: [0xfff0a0, 0xffa020, 0x902010] });
sparks.update(loop.time);
renderer.draw(grid);
renderer.sprites(sparks.sprites());                                          // smooth, on the overlay
```

- `createFire(cols, rows, { sources?, height?, rate?, turbulence?, wind?, flicker?, seed?, warm? })`
  -> a fire. `sources` is a list of `{ x, y, width, power? }`: fuel along
  row `y` from column `x`, `width` wide, at `power` (0..1, hottest in its
  middle); the flames rise from that row and nothing burns below it.
  `height` is about how many rows a full flame reaches (default three
  quarters of `rows`), `rate` steps a second (default 24: more is
  livelier), `turbulence` 0..1 how ragged the tongues are (0.55), `wind`
  -1..1 how far they lean a row (0), `flicker` 0..1 how much the whole fire
  breathes (0.35),
  `warm` steps run at once so the first picture already burns (default
  48). The fire has `update(time)` (steps on to a loop's clock at `rate`, at
  most 6 at once so a page that slept wakes to a fire, not a fast-forward;
  returns the steps taken, 0 for a picture between two of them: with `smooth`, `moved` says when to draw), `tick(n)`, `draw(grid, { colors, glyphs?,
  min?, max?, edges?, x?, y?, bg?, backs? })` (cells at least `min` hot take a
  glyph from `glyphs`, a list of bands coolest first, a cell keeping its
  pick while the flame rises through it, and a colour from `colors`, deep
  to bright; colder cells are left as the grid has them, so fires drawn
  one after another lie in layers; `backs` is told below; returns the cells drawn), `moved` (whether the
  last `update` made another picture) and `between(part)`, both for the option `smooth`, a
  `fried-smooth` setting that draws the fire between its steps, `heat(x, y)`,
  `lift(x, y?)` (how hard its hot air lifts, below),
  `top(x0?, x1?, min?)` (the highest row that hot between two columns, for
  where sparks start; -1 for none), `setSources(list)`, `set({ height,
  rate, turbulence, wind, flicker })`, `resize(cols, rows)` (the size it has, or none yet, changes nothing), `clear()`,
  `cols`, `rows`, `ticks`, `sources`. `setBed(cells)` is fuel anywhere, for a
  ground that burns: one number a cell (0 none, 1 a full flame) in an array
  read again at every step, null for none; unlike a source's row it lets the
  heat of what burns below it pass, and `resize` lets go of it. `setWind(cells)` is
  a wind that differs from place to place: one number a cell, columns the flames lean a
  row there, added to `wind` (together -2..2) and read and let go of as a bed is, so two
  fires can lean two ways. A flame is blown by the cells it is in: lay the wind
  over all it will lean across, not over its fuel alone. Mistakes (no size, a source with no
  width, no colours) throw and say which.
- `createFlame(cols, rows, { x?, y?, radius?, wide?, up?, aspect?, height?, sway?, power?, rate?, turbulence?, flicker?, seed?, warm?, smooth? })`
  -> one flame off a round core, like a ball of fire, that burns any way up.
  `x`, `y` is the core's middle in cells (default the grid's), `radius` half
  its height in rows (an eighth of `rows`), `wide` how many times wider than
  tall it is (1.3), `up` the way it burns in radians, clockwise from the
  grid's top (0), `aspect` how many times taller than wide a cell is (2),
  `height` about how many rows it reaches past the core's middle (half of
  `rows`), `sway` 0..2 how far its tongues swing (0.6), and the rest as
  `createFire`. Change `up` with `set` while it burns and the root goes the new
  way at once while what's already burning bends round after it: nothing is
  rotated or snapped. It has `set({ x, y, radius, wide, up, height, sway, power,
  rate, turbulence, flicker })`, `update(time)`, `tick(n)`, `moved` and `between(part)` as a fire's, `heat(x, y)`,
  `tip(min?)` (the furthest cell along `up` at least `min` hot, as `{ x, y, reach }`, `reach` in rows from the core; null when it's out), `draw(grid, { colors, glyphs?, min?, max?, bg?, backs?, inside? })` (`inside(x, y)`
  says which cells it may draw in, for a flame in a glass), `clear()`, `cols`,
  `rows`, `ticks`, `up`.
- `FIRE_GLYPHS` -> the bands a fire is drawn in by default, coolest first;
  `FIRE_GLYPHS_THIN` -> thin all the way up, for a dim fire behind another.
- `createSparks({ max?, seed?, smooth? })` -> particles. `emit(n, { kind?, x, y,
  w?, h?, colors, ... })` throws `n` from cell `(x, y)` spread over `w` x
  `h` (none past `max`, default 240): `kind` is `"spark"` (quick, bright),
  `"ember"` (slow, drifting) or `"smoke"` (slow, thinning, not additive),
  and any of its settings can be given: `vx`, `vy` (cells a second, up is
  negative), `spread`, `life` (seconds, or `[least, most]`), `rise` (how
  hard they are carried up, rows a second each second; under 0 they fall), `gravity` (how
  hard they are pulled down, in place of the kind's own `rise`), `drag`, `flutter` (sideways wobble),
  `glyphs` and `colors` (by age, young first), `scale`, `add`. A setting it doesn't know is said on the
  console once. Then
  `update(time)`, `sprites(out?, { x, y, w, h }?)` (`{ x, y, ch, color, alpha, scale, add }`
  for fried-grid's `r.sprites`; with a list of yours they take the place of what is in it, the same
  objects each time, and `x`, `y` is the picture's corner in the world, so that sparks stay where they were
  thrown while a camera runs past; with `w` and `h` only those near the picture), `draw(grid, ground?)` (into the cells they are in, fading into
  `ground`, black unless you give the paper's colour),
  `clear()`, `count`. `set({ up, aspect? })` turns the way they rise and are
  thrown (radians, clockwise from the grid's top), for a `createFlame` that leans.
- `PARTICLE_KINDS` -> the settings of `spark`, `ember` and `smoke`.
- `seeded(seed)` -> a small seeded random number function (0..1), the
  one the fire and the particles use.
- `floatingSources({ x, y, width, depth?, power? })` -> the fuel for a
  fire that floats, like magic: a lens of rows, widest at `y` (from column
  `x`, `width` wide) and narrowing and weakening for `depth` rows under it
  (default 3), so the fire's underside is rounded and it hangs in the air
  with no flat bottom edge. Pass it as `sources`.
- `createUpright({ step?, smooth?, flat?, target? })` -> which way to turn
  a fire so it always burns up on a phone, however it's held. It follows
  the motion sensors (`deviceorientation` and `deviceorientationabsolute`;
  gravity alone, so no compass; where a phone sends no angles in them, and
  the browser doesn't ask first, gravity off `devicemotion` instead),
  allows for the screen having turned (`screen.orientation.angle`), smooths
  shaky readings (`smooth`, 0..1, default 0.25) and moves in whole steps
  (`step` radians, or a function that gives them, default a 24th of a turn, with a little hold so a shaky
  hand doesn't flick it). `angle()` is the turn in radians, clockwise on
  the screen, to give the fire's canvas (a CSS `rotate`). Lying flat there
  is no up on the screen, so it holds where it was; with no sensor or no
  permission it stays 0, the fire upright on the screen. `supported`,
  `needsPermission` (Safari on iPhone, and newer Chrome on Android, ask, and
  only from a tap), `start()` (listens at once, even where the browser asks
  first, so readings come if the sensors were allowed before), `waiting()`
  (the browser asks first and no reading has come: a tap should ask),
  `ask()` (call it from a tap: asks, again on each tap until a reading
  comes, then listens; resolves whether it is allowed), `onChange(fn)`
  (each step; returns a stop), `stop()`, `status()` (whether it's
  listening, how many readings have come, from `"orientation"` or
  `"motion"`, the last up and the angle: for showing someone whether the
  sensors work), `watch(fn)` (after every reading; returns a stop), and
  `feed({ beta, gamma })` / `feedMotion({ accelerationIncludingGravity })`
  for a reading by hand.
- `upFrom(beta, gamma)` -> up in the device's frame, `{ x, y, z }` (x to its
  right, y to its top, z out of its screen), from a reading's tilt in
  degrees; `uprightAngle(up, screenDeg?, flat?)` -> the turn for a fire
  (radians), or null when up is through the screen (lying flat);
  `stepAngle(target, current, step?, hold?)` -> the next stepped angle.

For depth, lay two or three fires over one another and draw the furthest
first: a wide dim one with `FIRE_GLYPHS_THIN` and `edges: false`, the
body, and a small hot heart with a high `min`. Draw the still scene (logs,
stones) first and the fire over it.

**On light paper** thin characters alone nearly vanish. `backs` is a second ramp, deep to bright by heat like `colors`, for
what lies behind them. An entry of null leaves the paper as it is, so the tips stay thin (with `bg` set, they get that one
colour); without `backs` nothing changes:

```js
import { createFire } from "./addons/fried-fire.js";
import { createGrid } from "./addons/fried-grid.js";

const grid = createGrid(60, 24), fire = createFire(60, 24, { sources: [{ x: 20, y: 23, width: 20 }], height: 8 });
grid.clear(32, 0, 0xf4ecd8);
fire.draw(grid, { colors: [0x8a2408, 0xb8340a, 0x7a2004, 0xfff4c0], backs: [null, 0xf6b06a, 0xf49038, 0xffb830] });
```

**Hot air** lifts what is over a fire seen from the side. `lift(x, y?)` is how hard, as a plain number: 0 not at all, about 1
over a wide flame at full power (0.3 at half power; and a fire much narrower than it is tall lifts less, 0.4 at 6 wide and 10 high). It is as strong as what burns under it at that moment, wider and weaker
the higher, gone three flames up, and leans with `wind`. `y` is a row and may lie above the grid; left out, it is right over
the flames. Times the newtons a thing is to feel, it is a push for `fried-body`, or for bodies of your own; the two modules
don't know each other:

```js
import { createFire } from "./addons/fried-fire.js";
import { createBodies } from "./addons/fried-body.js";

const fire = createFire(60, 24, { sources: [{ x: 20, y: 23, width: 20 }], height: 8 });
const world = createBodies({ ground: { height: () => 0 } }), paper = world.add({ x: 30, y: 12, mass: 0.05 });
fire.update(1);
// One row is one metre here. Rows count down and a body's y counts up, so the fire's row 23 is the ground.
paper.forceY = 1.2 * fire.lift(paper.x, 23 - paper.y);   // before each step: 1.2 N over a full flame, and it weighs 0.5
world.step();
```

**A push that never ends holds things up.** Over a fire that goes on burning, whatever the push can carry rises to where it
weighs as much as the push and hangs there for ever: right for paper and ash, wrong for somebody who should be thrown up and come
down. Letting the push fade with how fast the body rises already doesn't help, since what hangs doesn't rise. Two things do. Give the
hot air as wind and not as a push, and what is light for its size hangs while what is heavy falls through:

```js
import { createFire } from "./addons/fried-fire.js";
import { createBodies } from "./addons/fried-body.js";

const fire = createFire(60, 40, { sources: [{ x: 20, y: 39, width: 20 }], height: 10 });
const world = createBodies({ ground: { height: () => 0 }, place: (x, y) => ({ windY: 14 * fire.lift(x, 39 - y) }) });   // 14 m/s over a full flame
```

Or let the push end: so many seconds of it for each time a body comes over a fire, and new ones only once it has been out of it.

```js
import { createFire } from "./addons/fried-fire.js";
import { createBodies } from "./addons/fried-body.js";

const STEP = 1 / 60, HOLD = 0.5, fire = createFire(60, 40, { sources: [{ x: 20, y: 39, width: 20 }], height: 10 });
const world = createBodies({ step: STEP, ground: { height: () => 0 } }), ori = world.add({ x: 30, y: 12, mass: 10 });
let over = 0;                                            // how long it has been over the fire, in seconds
for (let k = 0; k < 60; k++) {
  const lift = fire.lift(ori.x, 39 - ori.y);
  over = lift > 0 ? over + STEP : 0;
  ori.forceY = over <= HOLD ? ori.mass * 30 * lift : 0;  // 3 g over a full flame, for half a second
  world.step();
}
```

It costs nothing until it is asked; then the heat is added up once a step of the fire, however many ask.

Types for TypeScript consumers are in `addons/fried-fire.d.ts`.

## fried-fluid.js — optional water engine, in character cells

```js
import { createFluid, BORDERS, FOLLOWS, INK_GLYPHS } from "./addons/fried-fluid.js";
```

A real fluid on a grid of characters, with a surface (the shallow water
equations). A push piles the water up ahead of it; the heap runs out as a
wave and takes the water it passes along; the water beside the push is
dragged with it, and eddies curl in its wake. Waves bounce off walls and
rocks. Ink is carried along, and so is the sea itself, character by
character. One square of water is two characters across and one down.
Nothing in the picture is random or, unless you ask (`smooth`), blended: an ink's colour steps down its
ramp as the ink thins, a wave lights its near side a shade or two, and where
the water runs, glints step downstream. Plain data, runs in Node; ASCII only
by default; the same pushes give the same water.

```js
const cyan = [0x06283a, 0x0f7a96, 0x8be4ea], coral = [0x3a1206, 0xc25a14, 0xffd27a];
const water = createFluid(grid.cols, grid.rows, { inks: 2, viscosity: 0.1, halfLife: 6 });
water.stir(20, 10, 40, 16, { dt: 0.1, ink: 0 });     // a finger went from here to there
water.splash(50, 12, { ink: 1 });                    // a drop
// each step, a few times a second:
water.step(1 / 8);
const sea = { colors: [0x07131c, 0x0a1a26, 0x0e2433, 0x143447, 0x1f5a70, 0x7cc4d6], rolled: 1 };
water.draw(grid, { inks: [cyan, coral], sea, glow: 0.5, pixel: 2 });
renderer.draw(grid);
```

- `createFluid(cols, rows, opts?)` -> water. `inks` is how many inks it
  can hold (1 to 8, default 3); the rest can change later with `set({ ... })`:
  `viscosity` 0 (water) .. 1 (honey), `speed` (how fast time runs in it),
  `halfLife` (seconds until half the ink has gone; `Infinity` keeps it),
  `stirLife` (the same for the movement), `swirl` 0..1 (how lively the
  eddies stay after a push), `waves` (how fast a wave runs, in rows a second,
  default 28), `waveLife` (seconds until half its height has gone),
  `borders` (one of `BORDERS`: `"walls"`, `"open"` or `"wrap"`),
  `maxSpeed` (rows a second), `current` (rows a second the sea runs by
  itself, default 0: it lies still) and `foam` 0..1 (how readily it breaks,
  default 0). A current wanders, so its course is never quite the same twice:
  inside walls it goes round in two turns with a stream between them, and with
  open or joined edges it runs on through. Its water parts round every rock,
  speeds up past its sides and leaves a wake.
- Moving it: `step(dt)` moves it on; steps are stable however long, so a slow phone
  takes fewer. `stir(x0, y0, x1, y1, { dt, ink, amount, radius, force })`
  drags it along a stroke and pours ink, `splash(x, y, { ink, amount,
  radius, power, jets, turn, wide, deep })` drops a blob that spreads, and
  heaves the water up `deep` high over `wide` rows: that runs out as a ring,
  a real wave that bounces off what it meets and is carried by the current.
  With `over` (seconds, 0.5 for a fingertip) none of that is there at once: the same water wells
  up over that time out of a `mouth` so many rows wide (default a third of `radius`), its ink with
  it, and whatever shows further out has run there. Use it for a tap, where all at once looks stuck on.
  `wipe(x0, y0, x1, y1, { radius, amount, ink })` is a rag: it takes the share
  `amount` (0..1, all of it unless you say) of the ink along a stroke, of one `ink` or of
  every one (-1, the default), and moves no water; for a rag that drags it too, `stir` with `ink: -1`.
  `calm` is true once it has settled, when it needn't be stepped; with a
  `current` it never is, and `idle` says that nothing else is stirring it, so
  a page can step it less often (4 times a second is plenty).
- Rocks: `setRocks([{ x, y, r, float, seed }])` puts solid things in it, each worn into
  a shape of its own by its `seed`. One with `float: true` is round, drifts on the
  current, bobs and rolls, and is shoved by each wave that reaches it. `rockAt(x, y, slack?)`
  finds the nearest there (-1 for none). For a finger: `holdRock(k)` takes hold,
  `moveRock(k, x, y, dt)` pushes it through the water and whatever is in the way, and
  `letGo(k)` lets it slide on (a rock soon stops) and settle with a ring.
  `addRock(rock, { splash })` drops one in and returns which it is; `removeRock(k)`
  sinks one. They knock into each other and the walls.
- Walls: `setWalls(cells)` takes one number for each character, 0 for none (null: no
  walls). Water, waves and ink stop at them, however thin or slanted they stand, and come
  through a gap. The page draws them: `draw` leaves their characters as the grid has them.
  They are copied, so call it again when they change; `resize` drops them. A rock or a
  float doesn't feel them.
- Time without a clock of your own: `update(time)` steps it on to a loop's clock, `rate` times a second (an option of
  `createFluid`, 8), and returns the steps it took; `moved` says whether there is another picture. With the option `smooth`, a `fried-smooth`
  setting, it is drawn between its steps; with `step` by hand, `between(part)` says how far on, and
  `seen(x, y)` is the ink in that picture.
- Readings: `ink(x, y, k?)`, `flow(x, y, out?)` (rows a second as `{ x, y }`; give it an
  object of yours to fill where you ask often, or it makes one each time), `height(x, y)`, `top`, `ticks`,
  `rocks` and `settings` say how it is; `resize(cols, rows)` starts the water
  again at another size with the rocks where they were, `clear()` empties it.
- Drawing it: `draw(grid, { inks, sea, ... })` returns how many characters it
  drew. `sea` (`{ colors, rolled }`) draws the open water as well: `colors` is
  four dark shades for the swell and then more for its waves, up to foam, and
  `rolled` counts the steps the swell has rolled on. Without a `sea` it draws
  over what the grid holds and leaves still clear water alone. `relief` 0..1
  is how strongly the waves are lit. `inks` is a
  ramp of colours for each ink, deep to bright; `follow` (one of `FOLLOWS`)
  is what a colour goes by: how thick the ink is, how fast the water runs or
  which way it spins; `glow` 0..1 tints the characters round bright ink;
  `pixel` is how many rows (and twice as many columns) take one shade and
  change together, like a game's big pixels, each character in them staying
  its own (0, the default: none do); `stream` colours clear water while it
  moves, when there is no `sea`; `rock` and `float` are ramps for the two kinds of rock; `glyphs` (bands as in `INK_GLYPHS`), `glint` and `min` are
  the rest.

**Whirlpools.** `whirlLife` (seconds until half of its turn has gone, default 0: none form) keeps
turning what was stirred round and round:

```js
import { createFluid } from "./addons/fried-fluid.js";

const pool = createFluid(80, 40, { whirlLife: 4, foam: 0.6 });
for (let q = 0, a = 0; q < 16; q++, a += 1) {
  pool.stir(40 + Math.cos(a) * 10, 20 + Math.sin(a) * 5, 40 + Math.cos(a + 1) * 10, 20 + Math.sin(a + 1) * 5, { dt: 1 / 8 });
  pool.step(1 / 8);
}
pool.whirls;   // [{ x, y, r, spin }]: where its eye is, how wide it is (rows), how fast it turns
```

Each `stir` must begin where the last one ended, as a finger's do. The whirl dips in the middle,
winds its foam and its ink into two arms, draws in floats, drifts on the current and breaks up on a rock. A stroke
that doesn't go round leaves the water exactly as it did. While one turns a step costs about a fifth more.

For an 8-bit look, step it 5 to 10 times a second and hold each picture.
**Gravity.** `gravityX` and `gravityY` (rows a second faster each second, right and
down) say which way is downhill and how steeply; change them with `set` as often as you
like, from a phone's tilt for one. `bed` (0..1, the share of its speed the ground takes
back for every row the water runs) keeps a river to about the square root of
gravity / `bed` rows a second:

```js
import { createFluid } from "./addons/fried-fluid.js";

const water = createFluid(60, 40);
water.set({ borders: "open", gravityY: 4, bed: 0.02 });   // a river, down the page
water.set({ gravityX: 3, gravityY: -2 });                 // tipped: it swings round to run that way
water.set({ gravityX: 0, gravityY: 0 });                  // level: it slows, and lies calm
```

With open (or joined) edges the water comes in at the high side and leaves at the low
one, and floats come round again. Between `walls` it piles up at the low side, sloshes
and settles; `height` then says how much deeper it stands there. Wakes, eddies and slack
water come of the flow itself, and the ground is uneven, so there is always some fast
water beside slow. `calm` turns true once it rests, and false as soon as gravity
changes. Leave `current` at 0 with it: that is a course of its own, laid over the rest.

A sea seen from the side needs no sheet of water: that is `fried-swell.js`, below. An open one in 3D is `fried-sea.js`.

Types for TypeScript consumers are in `addons/fried-fluid.d.ts`.

## fried-swell.js — optional: a sea seen from the side, as one row of water

A sea seen from the side needs one row of water and not a sheet of it. `createSwell(cols, opts?)` is the waves of
`fried-fluid` on a line, about fifty times cheaper than the smallest sheet as wide. It imports nothing, so a page that
has no other water leaves `fried-fluid.js` out:

```js
import { createSwell } from "./addons/fried-swell.js";

const swell = createSwell(192, { borders: "wrap", waveLife: 1.5 });
swell.splash(60, { wide: 4, deep: 0.8 });           // something fell in at column 60
swell.step(1 / 60);
const surface = (x) => 30 - swell.height(x) * 6;    // the row its top is on, where a whole heap stands 6 rows high
const tip = Math.atan(swell.slope(60) * 6 / 0.5);   // how a raft lies on it (a character is half as wide as it's tall)
```

Its options are `waves` (rows a second, default 28), `waveLife` (2.5) and `stirLife` (6), the seconds until half is gone, and
`borders`: `"walls"` (waves come back), `"open"` (they run off) or `"wrap"` (the ends are joined). `splash(x, { wide, deep })` heaves it up (below 0: draws it down), `stir(x0, x1, { dt, radius, force })` is
something that went along in it. `height(x)`, `slope(x)` (the rise from one character to the next) and `flow(x)` (rows a second, to
the right) take any x, also between two characters, and past the ends as well: with `"wrap"` they go round. `calm`, `ticks`,
`settings`, `set({ ... })` and `clear()` are as in `fried-fluid`. It draws nothing, and lying flat a step costs nothing. A slow swell of your
own that never rests goes on top: add it to `height`.

Types for TypeScript consumers are in `addons/fried-swell.d.ts`.

## fried-elements.js — optional: fire, water and light that act on each other

```js
import { createElements, ELEMENT_RULES, ELEMENT_FIELDS } from "./addons/fried-elements.js";
```

`fried-fire`, `fried-fluid` and `fried-light` each draw one thing and know nothing of the
others. This is the ground they share, seen from above. For every character it remembers
how `wet` it is, how much `fuel` there is, how hard it is burning (`burn`), whether it has burnt
(`ash`), how near it is to catching (`hot`) and how high a `wall` stands there, and it runs the three engines on that:

- fire spreads along what burns, burns it up and throws light;
- water wets the ground it lies on; wet ground goes out, and won't catch until it's dry;
- a fire beside it dries it sooner;
- a wall stops the fire and the water, and throws a shadow;
- a `firebreak` stops the fire alone and a `dam` the water alone; they lie flat, like a line of chalk.

```js
import { createGrid } from "./addons/fried-grid.js";
import { createLook, RAMPS, toneOf } from "./addons/fried-look.js";
import { createElements } from "./addons/fried-elements.js";

const grid = createGrid(60, 30), look = createLook(), world = createElements(60, 30);
world.paint("fuel", 4, 20, 55, 20, { radius: 1 });       // a trail of straw
world.paint("wall", 40, 8, 40, 16);                      // a wall
const candle = world.addWick({ x: 46, y: 10 });          // a flame that doesn't run out
world.ignite(5, 20);
world.pour(28, 18, 28, 22, { dt: 0.2 });                 // a finger went from here to there

function frame(time) {                                   // a loop's clock, in seconds
  world.update(time);
  if (!world.moved) return;                              // (ten pictures a second: nothing new yet)
  const L = world.relight({ ambient: 0.05 });
  for (let i = 0; i < world.n; i++) {                    // the ground is yours to draw
    const { ch, fg } = look.bare(world.wall[i] ? RAMPS.wall : RAMPS.floor, world.wet[i] > 0.25 ? 0x4a6470 : 0x8c7a68, toneOf(L.lum[i]), 0, [L.r[i], L.g[i], L.b[i]]);
    grid.ch[i] = ch; grid.fg[i] = fg;
  }
  world.draw(grid, { water: [0x1c5364, 0x2f8296, 0xa9e6ea], fire: [0x6e1c08, 0xe8640f, 0xffe08a] });
}
frame(0); frame(0.1);
```

- `createElements(cols, rows, opts?)` -> a ground. `opts` is any of `ELEMENT_RULES`, `rate`
  (steps a second, 10), `seed`, `water` (settings for its `createFluid`, or `false` for
  none), `fire` (settings for its `createFire`), `lighting: false` for no light and `smooth`, a
  `fried-smooth` setting that draws all of it between its steps. After a
  resize make another.
- `ELEMENT_RULES` -> how it all goes, and the defaults of `set({ ... })`: `burn` (seconds a full
  load of fuel lasts), `spread` (seconds a flame needs to light what is dry a row away), `ragged`
  (0..1, how uneven its front is), `soak` (how thick water lies to wet the ground through),
  `damp` (0..1, how wet is too wet to burn), `dry` and `boil` (seconds wet ground takes to dry by
  itself, and beside a flame: keep `boil` above `burn`, or fire creeps through the wet),
  `flame` (rows), and for the light `reach`, `lift` (rows above the ground: lower, longer
  shadows), `bright` (the most light that many flames together throw on one place), `lamps`
  (the most squares the ground is cut into, each one lamp when something in it burns; 0 for no
  light from fires), `shadows` (how many of those throw one), `glow`, `flicker`, `hold` (steps a
  flame's light keeps one strength before it jumps to the next) and `color`.
- `ELEMENT_FIELDS` -> the names of its fields: `wet`, `fuel`, `burn`, `ash`, `wall`, `hot`, `firebreak` and `dam`.

The fields are arrays, one number a character: read them to draw the ground, write into them
to change it; a page that rests on `calm` hears of it. `hot` cools a quarter a second by itself, and
what can burn lights at 1. The rest of what a ground has:

- Changing it: `paint(field, x0, y0, x1, y1, { radius, to })` lays a field along a line (`to: 0`
  takes it away; a wall is 2 rows high unless you say), `pour(x0, y0, x1, y1, { dt, radius,
  amount })` pours water along a stroke (in one place, it splashes), `wipe(x0, y0, x1, y1, { radius,
  amount })` takes it away again, and the wet it left, and `ignite(x, y, radius)` says how
  many characters and wicks it lit: 0 where all is bare, wet or wall.
- Something hot: `warm(x, y, { radius, power, size, dt, stop, even })` at every step while it stands there. What
  burns within `radius` rows of it (2) warms, the nearest most, dries first if it is wet, and catches
  by itself. `size` is how far the hot thing itself reaches, in rows (0): the warmth is counted from
  its rim. At `power` 1 the nearest takes as long as beside a flame; what warms slower than it cools
  never catches. Nothing is warmed from the other side of a wall or a firebreak. `stop` is a field of
  your own, one number a character, that stops this warmth too where it is over 0, and no flame: chalk
  that a fire runs across and a stone's heat doesn't. `even: true` goes by distance alone: on `ragged` ground
  some character near a hot thing is always dry straw and lights almost at once, however weak the heat; evenly
  warmed, `power` says how soon the first one does.
- Wicks (a candle, a torch, a pilot light): `addWick({ x, y, tall, power, reach, color, lit })`
  returns an id for `setWick(id, { ... })` and `removeWick(id)`. A wick lights what is beside it,
  goes out when water reaches its foot, and is lit again by fire once it's dry.
- Time: `update(time)` steps it on to a loop's clock and returns how many steps it took;
  `step(dt)` is one by hand. `happened` lists what the last one did: characters that `caught`,
  were `doused` or `burnt` out, and wicks `lit` or put `out`, for steam and words (`fried-sound`'s `soundElements` hears it).
  `calm` is true when nothing burns, runs, dries or cools, so a page can rest; `burning` counts.
  `moved` says whether the last `update` made another picture. For `smooth`: `seen` is `{ wet, burn, ash }` as they are in the
  picture now (the fields themselves at 8-bit), to draw the ground by, and `between(part)` is for steps taken by hand.
- Light: `relight({ ambient, lights, fields })` gives the finished `fried-light` lighting (`r`,
  `g`, `b`, `lum`), with your own `lights` added: a moon, a headlight. Heights of your own go
  into `lighting.height`. `lights()` is the list of lamps alone, for a lighting you already have.
  Every fire has its lamp, however many there are, and flames that stand close share `bright`
  among them, so forty torches light a hall and don't wash it out. Your own `lights` are added as
  they are: pass them through `fried-light`'s `shareLight` if there are many.
- Drawing: `draw(grid, { water, fire, least })` puts the lit water and then the flames over
  what the grid holds. Each is a ramp of colours or that engine's own `draw` options.
- The engines themselves are on it, as `water`, `fire` and `lighting`, for whatever isn't here: rain is
  `water.splash` here and there, a wind is `fire.set({ wind })` or `fire.setWind(cells)`, a slope `water.set({ gravityY })`.

At a phone's size (45 x 46) a step and its light take about a millisecond in Node, with one fire or thirty. A ground that
is only on fire can do without water (`water: false`), and saves that. `examples/elements/` is a
floor to play on: drag the candle, pour, light, lay straw, build. Types are in
`addons/fried-elements.d.ts`.

## fried-sound.js — optional sounds made in code, heard from a place

```js
import { createSound, createHearing, soundElements, soundWind, renderSound, SOUNDS, HEARING_RULES, ELEMENT_SOUNDS, WIND } from "./addons/fried-sound.js";
```

No sound files. A sound is a short list of parts (a wave or noise, its pitch, how long), worked
out once into samples and kept. Like everything drawn here it goes in steps: pitch and loudness
are held a sixtieth of a second, the samples are coarse.

```js
import { createSound, createHearing } from "./addons/fried-sound.js";

const sound = createSound({
  hearing: createHearing(60, 30, { x: 10, y: 5 }),              // a ground of characters, and who listens where
  sounds: { knock: { vol: 0.6, parts: [{ wave: "triangle", freq: 160, to: 60, dur: 0.12 }] } },
});
if (typeof window !== "undefined") sound.attach(window);        // it wakes at the first tap
sound.ready();                                                  // worked out from now on, in idle moments, not when first played
sound.play("knock");
sound.play("crackle", { x: 40, y: 8 });                         // from there: quieter, and to the right
const hum = sound.voice({ freq: 90, parts: { tone: { wave: "saw", vol: 0.6 }, air: { wave: "noise", cut: 900, vol: 0.4 } } });
hum.set({ volume: 0.5, freq: 120 });                            // as often as you like, every frame too
sound.set({ on: false });                                       // give the person a button for this
```

**What a browser does.** It lets no page sound before the first tap or key: `attach` waits for
that, and what is played before it is dropped, not saved up. (On a touch screen a tap counts when
the finger goes up.) A phone can take the sound away, for a call say; the next tap brings it
back. While the page is hidden it is silent. An iPhone's mute switch silences it as well.

- `createSound(opts?)` -> a player. `sounds` (your own, by name, beside `SOUNDS` or in their place),
  `hearing`, `on` (true), `volume` (0.8), `voices` (how many played once sound together at most,
  12), `least` (too faint to start, 0.01), `rest` (seconds of silence before the device sleeps, 20;
  0 for never), `latency` (how much the device keeps in reserve: `"interactive"`, the least, `"balanced"`, `"playback"` or
  seconds; see below), `seed`, `rate`, `hold`, `bits` and `frame` as in `renderSound`, `context` (makes the
  AudioContext: an `OfflineAudioContext`, to measure what comes out; `latency` is then yours to give it). Where there is no Web Audio, in
  Node or a test, every call does nothing.
- `SOUNDS` -> what it comes with: `crackle`, `pop`, `roar` (goes on), `hiss`, `flare`, `snuff`, `drip`
  and `tap`. Each is data: `vol`, `parts`, and if you like `pitch` (the range each playing is picked
  from), `takes` (how many different ones are made), `gap` (least seconds between two), `loop`.
- `renderSound(sound, { rate, hold, bits, frame, seed })` -> its samples, a `Float32Array` whose loudest
  is 1. A part: `wave` (`"sine"`, `"triangle"`, `"saw"`, `"square"`, `"noise"`), `freq`, `to`, `dur`,
  `at`, `vol`, `attack`, `low`, `flutter` (0..1, how unevenly a loop holds: a new level every six `frame`s, a tenth of a second unless you say, at once), `drift` (seconds
  from one such level to the next, eased, for what swells and doesn't crackle). `hold` and `bits` are the grain: 1 and 16 for none.

A player has:

- To wake it and to stop: `attach(target)`, `wake()` (what `attach` calls at a tap), `set({ on, volume })`, `close()`; `on`, `volume`, `awake` (would a sound be
  heard now), `sounding` (how many), `level` (how much of the whole is taken, 0..1), `names`.
- Once: `play(name, { volume, pitch, wait, x, y, dull, pan, over })`. True if it was started.
- All of it dull at once: `set({ dull })`, 0..1, as under water or behind a door. `sound.dull` says how much.
- A moment of quiet: `hush({ wait, long, deep, back })`. All goes down by `deep` (0..1, 1) for `long` seconds (0.08), and comes back over `back` (0.25), but for what is played with `over: true` (or a share of it: 0.5).
- One that is said too late: `play(name, { from })` leaves so many seconds of its beginning out, and comes up without a click.
- On a beat: `sound.time` is the device's clock in seconds (0 before the first tap), and `play(name, { at })` begins at that moment, to the sample. `wait` counts from now, `at` doesn't: it's one or the
  other. A moment that is past isn't played. What has an `at` takes room only while it sounds, so a hundred notes can be planned. `long`: seconds until it's let go. `group`: a name, and
  `cut({ group, at, ringing, soft })` takes back what of it is planned from `at` on (now), and lets go of what sounds unless `ringing` is false. `hush` takes `at` too.
- The clock stands still while the device sleeps, is off, or the page is out of view. Turned off, what was planned is gone. `const back = sound.keep()` keeps the device from falling asleep until `back()`.
- Samples of your own, once: `sounds: { crash: { samples, rate, vol, pitch, takes } }`. `samples` are numbers from -1 to 1, `[left, right]`, or a function that makes either (it's told which take), which
  `ready()` calls in an idle moment. They are as loud as they are; over 1 all are brought down.
- Sound of your own making: connect it to `sound.out` (an AudioNode, null before the first tap; `sound.out.context` is the device). It goes by the volume, `on`, a hush, `dull` and the ceiling. fried can't know how
  loud it is, so say how much of the whole it's to have: `set({ aside: 0.4 })`, and the rest share what is left.
- Beforehand: `ready(names?)`. A sound is worked out when it's first played, and a long one takes 3 to 15 ms on a cloud
  machine and more on a phone: a picture lost, on the very blow it goes with. `ready` does it one take at a time in the
  page's idle moments, all of them or those you name, also before the first tap. It answers a promise that is kept when they're
  done; one played before its turn comes is worked out at once, as ever. Call it while the page opens or a menu stands.
- One that lasts: `voice(what, first)`, below.

**It never clips.** A sound played once gets less than what is free of one whole, so a hundred at
once don't add up past it. Lasting voices leave room for those, and share what they have. If the sum
still goes over three quarters it's rounded off, never cut; under that nothing is touched. When `voices` sound, a louder one takes the faintest one's
place. What is too faint is never started, so what is far off costs nothing.

**When it breaks up.** A device works a little ahead of what is heard, on a phone some 5 to 20 thousandths of a second. If the
game keeps the processor busy for longer, there's a gap. `createSound({ latency: 0.04 })` asks for 40, and all sounds are heard
some 30 later. It's asked when the device is made and can't be changed after; the browser gives what it can.

### Voices that last

`sound.voice(what, first)`: `what` is the name of a sound that has `loop`, or parts stacked up,
`{ freq, vol, cut, drive, ease, parts: { name: part } }`. A part is a tone, noise (`wave: "noise"`) or
a `sound` that has `loop`:

- Its `wave`: one of the five, a list of how loud each whole multiple is (`[1, 0.5, 0.25]`), or a function
  of one turn, 0..1 in and about -1..1 out. Give the same function each time, not a new one.
- Or a loop of your own: `wave: { samples, rate, freq }`, a `Float32Array` of whatever length, worked out or
  recorded. `freq` is the pitch it has as it is, and it follows the voice from there; without one it is only
  looped, as rain would be. One turn drawn once repeats to the letter and buzzes: several turns that differ
  a little sound alive. Loops of one voice begin together and stay in step, at `vol: 0` too, so you
  can go over from one to the next. One at `vol: 0` isn't played but counted: it costs nothing, and comes back where it would have been.
  (`ready: true` beside `parts` keeps all of them running.) Noise at `vol: 0` rests too; a tone or a part with a beat goes on.
- Its pitch: `ratio` (times the voice's `freq`) or a `freq` of its own. Two parts of the same wave and ratio
  start together and stay together.
- Its share: `vol`, counted by power: 0.71 and 0.71 are 1, so one part can go over into another at equal
  power (`Math.cos` and `Math.sin` of a quarter turn) and stay as loud. Past 1 they're all turned down.
- What it's let through: `filter` (`"low"`, `"high"`, `"band"`), `cut` (Hz) and `q`. A narrow band is something that rings.
- A loop that holds several turns, each a little different, says so: `wave: { …, turns: 23 }`. Then it hops to another of them now and then, in step, and
  isn't heard over and over in the same order.
- `once: true` beside `wave: { samples, rate }` is a part that waits: `voice.hit(name, { vol, pitch, wait })` plays it, through all the voice goes through. False if the voice isn't heard.
- All of it can be heard through something, a cabin or a box: `shell: { vol, filters: [{ filter, cut, q, gain }] }` beside `parts`, with `filter`
  `"low"`, `"high"`, `"band"`, `"peak"` or `"shelf"` and `gain` in dB for the last two. `set({ shell: 1 })` puts it on and 0 takes it off, in about a tenth of a second.
- Its beat: `pulse: { ratio, rate, depth, shape }`, in time with the voice (`ratio`) or at `rate` a second.

`set({ volume, freq, pitch, cut, drive, x, y, dull, pan, ease, shell, parts: { name: { vol, freq, ratio, cut, q, rate, depth } } })`
changes any of it while it sounds, without a click: each value goes over within about three times `ease`
(0.012 seconds). Only what differs is sent on. `drive` pushes a voice until it grates, if it was made
with one, and is the way to have it louder. Say `pan`, `x` or `y` from the start if it will ever have a side. At `volume: 0` it's put away, and comes back by itself; `stop()` ends it. Voices
are counted by power too: one at 1 and another at 0.4 are 1.08, and only past 1 are all of them turned
down, alike. (Copies of one voice, begun at the same moment, add up twice as fast: give each its own `freq`.)

### Where it's heard from

- `createHearing(cols, rows, opts?)` -> who listens, on a ground seen from above. `moveTo(x, y)`,
  `setWalls(cells)` (one number a character, above 0 for a wall: `fried-elements`' `wall` as it is), `set(rules)`,
  `at(x, y)` -> `{ gain, dull, pan }`, `field` for the whole ground. It is worked out once when the
  listener or a wall has moved, and then costs nothing, however many things sound.
- `HEARING_RULES` -> `far` (rows away where it's silent, 40), `fade`, `through` (how much comes through
  a wall, 0.2), `bend` (rows of way round at which it's wholly dull), `wide` (rows to the side for
  all the way left or right), `levels` (steps of loudness, 16; make it 200 for a voice that moves
  smoothly).

Sound finds the shortest way round a wall. A little of it comes straight through, dull.

### Fire and water that are heard

- `soundElements(sound, world, opts?)` -> gives a ground of `fried-elements` its sounds: what burns roars
  and crackles, water that puts it out hisses, wicks catch and go out. Call `update(seconds)` after
  each `world.update` that took a step (nothing to do but that), and `stop()` when the ground is put
  away. It only reads the ground, and hands its walls to the hearing. A floor on fire is one roar
  and a few crackles a second, not a sound for each character.
- `ELEMENT_SOUNDS` -> its settings: `roar`, `crackles` (a second, at most), `crackle`, `pops`, `half` (how
  many burning characters are half of a big fire), `wick` (0 for a silent candle), `hiss`, `snuff`, `flare`.

```js
import { createElements } from "./addons/fried-elements.js";
import { createSound, createHearing, soundElements } from "./addons/fried-sound.js";

const world = createElements(60, 30), sound = createSound({ hearing: createHearing(60, 30) }), heard = soundElements(sound, world);
world.paint("fuel", 4, 20, 55, 20, { radius: 1 }); world.ignite(5, 20);
function frame(time) { const steps = world.update(time); if (steps) heard.update(steps / 10); }
frame(0); frame(0.1);
```

**When it breaks up.** A device works a little ahead of what is heard: on a phone about 5 to 20 thousandths of a second. If the page and
the game keep the processor busy for longer than that, there's a gap. `createSound({ latency: 0.04 })` asks for 40: a good start for a game
with an engine on a phone, and all sounds are heard some 30 later, which a hum hides and a tap on a button just shows. It's
asked when the device is made, and can't be changed after. The browser gives what it can; `voice` sets its changes as far ahead as
it says.

### The wind past something fast

```js
import { createSound, soundWind } from "./addons/fried-sound.js";

const sound = createSound(), wind = soundWind(sound, { full: 460 });          // 460 of the game's own units a second is as fast as it gets
wind.update({ speed: 210 }, 1 / 60);                                          // every frame; speed 0 once it lies still
```

- `soundWind(sound, opts?)` -> low soft noise that gets louder and fuller with the speed, and hardly higher. `update({ speed, volume, pan, dull, x, y }, seconds)`
  every frame, with `speed: 0` when it has landed: it dies away by itself, and then costs nothing. `stop()` ends it for good, `set(rules)` changes
  it while it sounds. `speed` 0..1 is what is heard now, `sounding`, `rules`.
- `WIND` -> its settings: `volume`, `full` (the speed at which it's as loud as it gets, in the game's measure, 1), `rise` (how steeply it gets there,
  1.2; 2 is as in the open air, which leaves half the speed 12 dB quieter), `tone` (how high all of it lies, 0.8, which is deep; 1 is lighter, 1.3 for something small; under 0.7 a phone's loudspeaker loses a good part of it), `gusts` (0..1, how far it
  drops now and then, 0.25), `flutter` (0..1, how it beats against the ears, 0.3), `swell` and `fade` (seconds to come up, 0.15, and to die away, 0.25).

Why it doesn't whine: a wind made of one noise whose pitch climbs with the speed is a narrow band that slides up, and an ear hears a tone in it. At an ear in moving air
the noise is about level up to 300 Hz and falls steeply above (26 dB an octave, measured at hearing aids), gets 12 dB louder each time the speed doubles, and reaches further up
as it does. So this is three noises, each let through from the bottom up to a place that stays where it is (240, 600 and 1,300 Hz, times `tone`); the speed only says how much there is of each. They're of
different lengths, so they don't come round together.

`examples/wind/` has a slider for the speed, a whole flight, and a wind of the other kind beside it. `examples/elements/` is heard from where its candle stands: drag it to the fire, or build a wall
between. What it costs, on a desktop's kind of processor: half a millisecond a step with a whole phone's
screen on fire, far less for one fire; a lasting voice of five parts, changed every frame, 0.03 ms a frame and
about 1.5% of one core's audio. Types are in `addons/fried-sound.d.ts`.

## fried-riff.js — optional music, written down as text

```js
import { createBand } from "./addons/fried-riff.js";
import { createSound } from "./addons/fried-sound.js";

const sound = createSound({ sounds: {                                            // instruments: a bass is an E here, so a line's 0 is one
  kick: { parts: [{ wave: "sine", freq: 190, to: 46, dur: 0.14 }] }, bass: { parts: [{ wave: "square", freq: 82.41, dur: 0.9 }] },
} });
const band = createBand(sound, {
  bpm: 150,
  layers: { kick: { sound: "kick", vol: 0.4 }, bass: { sound: "bass", vol: 0.3, one: true } },
  riffs: {
    calm:  { kick: "x... .... x... ....", bass: "0... .... 3... 5..." },
    storm: { kick: "x.x. x.x. x.x. x.xx", bass: "00.0 0.00 33.3 55.7" },
  },
});
band.start({ riff: "calm" });
band.update();                                                                   // every picture
band.set({ riff: "storm", bpm: 170 });                                           // from the next bar on
```

- `createBand(sound, { layers, riffs, bpm, beats, div, volume, ahead, group })` -> a band. `layers`: its players, each with the name of a `sound`, `vol`, `pan`, and `one` for one that holds a single note at a
  time (a bass, a tune): until the next one, or a `-`. `riffs`: for each, a line for every layer that plays in it; a shorter line goes round. `beats` to a bar (4), `div` steps to a beat (4).
  - A character is a step: `x` a hit, `X` a louder one, `0` to `9` and `a` to `w` a note, so many half tones over the sound as it is, `-` lets go, `.` nothing new. Blanks and `|` are for the eye. Give the
    sounds no `pitch` range, or they're out of tune.
  - `start({ riff, bpm, layers, volume, wait })` -> from the beginning, `wait` seconds from now (0.05). Before the first tap it waits for that.
  - `set({ riff, bpm, layers, volume }, when)` -> from the next `"bar"` on, or `"beat"` or `"step"`. `layers: { bass: 0 }` has one hold still, 0.5 plays half as loud. What isn't said stays.
  - `stop(when, { ring })` -> `"now"`, all of it, or at the next `"bar"`, `"beat"` or `"step"`. With `ring: true` what sounds may ring out.
  - `update()` -> every picture. It writes `ahead` seconds (0.5) down, so a picture that takes less than that isn't heard. A change takes back what was written past it.
  - `step`, `beat`, `bar` (gone by, with the fraction, under 0 before the first note), `into` (steps since the riff began), `riff`, `bpm`, `playing`: for what moves along with it.
  - `next("bar")` -> the moment the next one begins, for a sound of your own on it: `sound.play("crash", { at: band.next("bar") })`.

Its notes are sounds like any other. They share the room with the game's (give a full band `voices: 24`), a blow's hush goes over them, and so do `dull`, the volume and `on`. A faster tempo is only shorter
steps: nothing is played faster, so nothing is higher.

What it doesn't do: fills, swing, a player who does something else each time. That's a game's own, and with `play({ at })` it's this much:

```js
import { createSound } from "./addons/fried-sound.js";

const sound = createSound(), bpm = 120, notesOf = (n) => (n % 4 ? [] : [{ name: "tap", volume: 0.5 }]);
let next = 0, n = 0;                                                             // when the next step is due, and which it is
const back = sound.keep();
function update() {                                                              // every picture
  if (!sound.awake) return;
  if (next < sound.time) next = sound.time + 0.05;                               // (the first, and after a gap)
  for (; next < sound.time + 0.5; next += 60 / bpm / 4, n++) for (const note of notesOf(n)) sound.play(note.name, { at: next, group: "band", ...note });
}
function change(step, at) { sound.cut({ group: "band", at, ringing: false }); n = step; next = at; }
```

`examples/riff/` has three riffs, seven players to tap in and out, a tempo, and a blow over all of it.

## fried-board.js — optional: a clear sheet over a game's picture, for big letters

Think of a pane of glass laid over the picture: what is written on it can be wiped off without painting the picture again. It is a second canvas, so a game drawn by the processor and one drawn by the graphics card take it alike.
The letters are 5 by 7 dots and each dot is two small characters, cut once and then only copied. Nothing written: nothing is drawn, and the sheet is hidden.

```js
import { createBoard, createPins, createSigns } from "./addons/fried-board.js";

const canvas = document.createElement("canvas");                     // right over the game's canvas, `pointer-events: none`
const board = createBoard({ canvas }), signs = createSigns(board), pins = createPins(board);
const camera = { pos: [0, 30, 40], look: [0, 0, 0], fov: 50 };
board.resize(360, 400, 3);                                           // where the game sizes its own canvas: CSS pixels, and devicePixelRatio
// each picture
board.look(camera);                                                  // 3D. In 2D: board.flat(x, y, unit), the corner at the bottom left and CSS pixels a unit
signs.put("SUNK", 350, 8, 2, 0xffe08a, "right", 12);                 // on the glass: SUNK 12
pins.put(4, 9, -2);                                                  // over something in the world
board.draw(performance.now() / 1000);
```

- `createBoard({ canvas, smooth, calm, loud, edge, font, makeCanvas })`. `smooth` null: in steps, twelve a second, in whole dots; a `createSmooth` lets it glide, and can be put in at any time. `calm` false: for who asks for less motion, and then nothing jumps, grows or climbs: words stand still and fade. `loud` 1, 0 to 1: how much is said at all, for a slider.
  `edge`: the colour round the letters, which makes them readable on anything. `font`: of the small characters.
- `board.resize(width, height, dpr)`, `board.look(camera, { cols, rows, aspect })`: the camera of `fried-march`, `fried-mesh` and `fried-card`; the size only if the characters aren't drawn in their own shape. `board.flat(x, y, unit)`, for a 2D world with y up. `board.project(x, y, z)` -> `{ x, y, z, unit }` in the canvas's own pixels, or null behind the eye; with `z` null, x and y are CSS pixels on the board.
- `board.draw(time)`, once a picture, after the game's. `board.on`. `board.ready([["BOOM", 4, 0xffb020]])` cuts letters while the game loads, so that the first shot doesn't pay for them (0.1 to 0.3 ms a letter). `board.destroy()`.
- `createSigns(board)`: `put(text, x, y, size, color, align, number)`, each picture; a number is written without making a text of it. `createPins(board)`: `put(x, y, z, sign, color, size)`, a mark that bobs over its place.
- A piece of your own: `board.add({ draw(time) {} })`, and in it `board.letter`, `write`, `number`, `box`, `fade`, in the canvas's pixels, and `board.touch(x0, y0, x1, y1)`: what was written there, so that it is wiped. `spell(text)`, `wideOf(sign)`, `dotOf(board, size)`, `board.digits(n)` and `board.beat(time)` help with it; `STAGES` is in how many stages a letter falls apart, `BEATS` how many steps a second there are at 8-bit, `TIMES_SIGN` the sign in HIT ×12.
- Letters are the 26 of English, the digits and the usual signs; anything else is a question mark. Text that has to be read by a screen reader goes into the page: this is a picture.

**What it costs** (Node 22 with a pretended canvas, a cloud machine, no phone): nothing written 0.001 ms; each letter one `drawImage`. It keeps one sheet of 1024 x 1024 pixels (4 MB) for some 200 letters of a size and colour, and eight at most. `board.made` tells how many there are. Types are in `addons/fried-board.d.ts`.

## fried-pops.js — optional: words that jump out of what happens, and words that trail

BOOM, in big letters, where it happened, for a second. And BOOOOOM, drawn out behind what flies as a skywriter's plane draws smoke: the B stays where it set off, the M keeps close behind the ball, and there is an O for every letter's width in between. The game brings the words; for those that physics makes by itself there is `fried-comic`, below.

```js
import { createBoard } from "./addons/fried-board.js";
import { createPops, createTrails } from "./addons/fried-pops.js";

const board = createBoard({ canvas: document.createElement("canvas") }), trails = createTrails(board);
const pops = createPops(board, { words: { HIT: { color: 0xffffff }, DAMAGED: { size: 3, color: 0xff6a4a, way: "ring" } } });
pops.add("DAMAGED", 4, 6, -2);                                       // in the game's world
pops.add("LEVEL 2", 180, 200, null, { size: 4, long: 2 });           // z null: CSS pixels on the board
const id = trails.start("BOOM", 0, 3, 0, { stretch: "O", tall: 2 }); // a gun goes off,
trails.to(id, 8, 5, -9);                                             // each picture, where the ball is,
trails.end(id);                                                      // and when it has arrived
```

- `createPops(board, { words, most, near, within })`. `words`: what each of the game's words looks like, any part of `POP`: `size` 1 to 7, the same at any zoom; or `tall`, in the game's own metres, so that it grows as the eye comes nearer, isn't drawn where it is too small to read, and never fills the screen; `color`, `long` in seconds, `way`, `gather`.
  `pops.add(text, x, y, z, how, time)` -> whether it is shown. `pops.count`, `pops.clear()`, `pops.on`.
- How a word moves, `way` in the words above, is one of `POP_WAYS`: `hop`, `burst` (out of the middle, shaking), `ring` (to and fro, less and less), `splash` (thrown up and back), `rise` (as flames), `fall` (drops and lies there), `still`.
- **It can't bury the screen.** The same word again within `near` 64 CSS pixels and `within` 0.7 seconds counts up, HIT ×12, or is left out with `gather: "once"`; one that would lie over another stands above or below it, and where there is no place either, the one that came first may be read for a third of a second, unless the new one is a good deal bigger; there are `most` 24 at once, and where there is no room the smallest goes first. `board.loud` lowers all of that together, and 0 is silence.
- `createTrails(board, { most, letters, long })`: `start` -> a number, or 0 where there is no room or it couldn't be read. `stretch`: which letter comes again; by itself the first that stands twice. `most` 8 at once, `letters` 18 in one, `long` 0.5 s that it hangs there afterwards. It reads from the left or from the top, whichever way it flies. It lies along the way the ball went, so it works behind a slow arcade shot and a real one that is there in three pictures.

**What it costs** (as above): adding a word 0.0005 ms; 200 in one moment 0.1 ms; 24 words and eight trails on the screen 0.02 ms, one `drawImage` for each letter. Nothing is made anew for a word, apart from the first time it is spelled. Types are in `addons/fried-pops.d.ts`.

## fried-comic.js — optional: what physics does, written out as the sound it makes

A comic has no loudspeaker, so it draws the sound. This does it for a game: nobody writes the words into it, they follow from what happened, how hard, and what the things are made of, and fried's physics knows all three. Iron on oak is a THUNK or a CRACK, a hollow can CLANGs and gets smaller as it bounces, glass goes TINKLE or SMASH, fire CRACKLEs and water HISSSes on it.

```js
import { createBoard } from "./addons/fried-board.js";
import { createComic } from "./addons/fried-comic.js";
import { createSolids } from "./addons/fried-solid.js";
import { createBreaks } from "./addons/fried-break.js";

const board = createBoard({ canvas: document.createElement("canvas") }), solids = createSolids(), breaks = createBreaks(solids);
const comic = createComic(board, { words: { hit: { oak: ["thock", "crack"] }, roll: false } });   // the game's own for oak, and nothing that rolls is heard
// each step: fried's own physics says it by itself
solids.step(comic.touch); breaks.step(comic.broke); comic.moves(solids.list); comic.water(solids.list);
// a game with its own physics says it in a line, in joules
const ball = { x: 0, y: 3, z: 0 };
comic.shot(ball, ball.x, ball.y, ball.z, 180000);                    // a gun goes off,
comic.fly(ball, ball.x, ball.y, ball.z);                             // each picture, for as long as it flies,
comic.landed(ball);                                                  // it is there,
comic.happens("splash", ball.x, 0, ball.z, 60000);                   // and fell into the sea
```

- `createComic(board, { words, rules, materials, foley, pops, trails, most, trail })`. `most` 24 words and `trail` 8 trails at once. `materials`: a game's `createMaterials`, so that its driftwood sounds like wood. `pops`, `trails`: the game's, if it has them already.
- `comic.happens(what, x, y, z, energy, stuff, hard, mass)` -> whether the word is shown. `what` is one of `COMIC_KINDS`: `hit`, `break`, `splash`, `blast`, `burn`, `crackle`, `douse`, `roll`, `shot`, `fly`, `fall`; or something that only the game's own words have. `energy` in joules, half the mass times the speed twice. `stuff`: a name from `fried-materials`. `hard` (m/s) and `mass` (kg) are for the ear only.
- `comic.shot(key, x, y, z, energy)`, `comic.fly(key, x, y, z)`, `comic.landed(key)`: the word that flies along. `key` is the ball itself, or its number. One that isn't said to fly for a tenth of a second has arrived.
- For fried's own: `touch` for `solids.step` or as the `meet` of `fried-solid`; `broke` for `breaks.step`; `blast` as `onBlast` of `createBlasts`; `water(list, liquid)` after `push` of `fried-float`; `moves(list)` for what flies fast enough to be heard, or rolls; `fire(elements, place)` after `update` of `fried-elements`, where `place(x, y)` says where a character of it lies in the world.
  Of two things that touch, the weaker is heard, as the plank is under a hammer. Something hollow that rings says so on its part: `shapes: [{ points, stuff: "steel", rings: true }]`.
- With ships of `fried-hulls` and shot of `fried-shot`: a ball of `shots.list` that wasn't there before is a `comic.shot`, the others `comic.fly`, and nobody has to say that one has arrived. Of `hulls.events`, a `hit` is `comic.happens("hit", e.x, e.y, e.z, e.energy, e.kind)`, but it is told for every plank a ball goes through: give each ball its own `who`, and let only the first of each speak.
- **The game's own words**: `words`, or `comic.say(words)` at any time. Laid over `COMIC`, by what happens and then by material, by its kind (`wood`, `metal`, `stone`, `glass`, `ice`, `soft`) or `any`: a list from soft to loud, or `{ words, color, way, long }`, or false for silence. `from` and `to`: joules of the first word and of the last.
- **How big**: the letters of one joule are `tall` 0.14 m high and grow with the fourth root of the energy: sixteen times as much, twice as high. So a clink can be read from a few metres, a cannon from a few hundred, and from far off it is quiet. `big`: for a game that draws its things bigger than life. `comic.rules` (`COMIC_RULES`) has the rest, and can be changed while it runs: `quiet`, `slow`, `fast`, `air`, `lull`.
- **Word and sound are one event**: with a `foley` (`createFoley` of `fried-foley`) the same call is heard, at most once in `lull` 0.07 s for each kind. `comic.sound = false` is words only. So far that ear knows a thud, a splash, a boom, and a ring for metal and glass: wood that cracks is a thud to it.
- **Switches**: `comic.on`, `comic.pops.on`, `comic.trails.on`, each kind by `words`, all of it by `board.on`, and `board.loud` as the one dial.

**Nothing flickers**: with 200 ships firing at 8-bit no spot of the picture (30 x 30 CSS pixels) goes light and dark more than 1.5 times a second, and 2 when smooth; three is the limit for people who can't stand flashes. Calm has none.

**What is simplified**: how loud something is goes by its whole energy, and nothing is worked out of how a thing rings. Two dimensions or three: fried's 2D physics is put at z 0.

**What it costs** (Node 22 with a pretended canvas, a cloud machine, no phone), for 200 ships that all fire: 0.006 to 0.02 ms a picture, 0.07 to 0.15 in the worst twentieth, with 20 to 27 letters copied and wiped. 200 hits in one moment 0.1 to 0.13 ms. Switched off 0.0001. `examples/comic/` has all of it to set off by hand, near and far, and a button that measures it on the screen it is open on; `node examples/comic/build.mjs` makes it one HTML file. Types are in `addons/fried-comic.d.ts`.

## fried-rings.js — optional: a ring on the ground round what is chosen

Like a chalk circle round a piece on the board: it lies on the ground or rides the water, what stands in it hides its far side, and it is never thinner than a character, from anywhere. Rings are ordinary models, so `fried-mesh` and `fried-card` draw them with the rest.

```js
import { createRings } from "./addons/fried-rings.js";

const rings = createRings({ height: (x, z) => 0 });                  // how high the ground is there: or a sea's `level`
const camera = { pos: [0, 30, 40], look: [0, 0, 0], fov: 50 }, view = { cols: 90, rows: 50, aspect: 2 };
// each picture: what has a ring is said again, and what isn't, has none
rings.put("ship 7", 4, 0, -2, 9);                                    // who, where, how wide (metres from the middle)
rings.put("range", 4, 0, -2, 60, "reach");
const meshes = [...rings.draw(camera, view, performance.now() / 1000)];
```

- `createRings({ height, lift, kinds, smooth, calm, ramp, id })`. `lift` 0.15: metres above the ground. `smooth` and `calm` as on the board; calm, it stands still.
- `rings.put(key, x, y, z, r, kind, color)`, and `rings.draw(camera, { cols, rows, aspect }, time)` -> models for the scene, without light of their own needed.
- `RINGS`, the kinds: `select` (gold, turns, closes in on what has just been chosen), `target` (red, four pieces), `better` (green, widens: there is something to upgrade), `reach` (thin dashes, exactly as far as `r`). `kinds`: others, or changes to these: `color`, `dashes`, `share` (how much of it is drawn), `thin` (characters), `turns` (a second), `dark` (an edge to stand out on a bright ground), `grows`, `closes`.

**What it costs** (as above): 0.036 ms a ring; drawing it is `fried-mesh`'s work, some 200 small triangles. Types are in `addons/fried-rings.d.ts`.

## fried-foley.js — optional sounds of things that hit, by plain numbers

```js
import { BOOMS, createFoley, FOLEY, FOLEY_RULES, GROUNDS, GUSTS } from "./addons/fried-foley.js";
import { createSound } from "./addons/fried-sound.js";

const sound = createSound({ sounds: { ...FOLEY } });                             // recipes like any other: your own go beside them
sound.ready();
const foley = createFoley(sound, { heavy: 12, fast: 40 });                       // what is heavy and what is fast here, in the game's own measure
foley.swing({ weight: 4, speed: 30, wait: 0.12 });                               // the bat passes in 0.12 seconds
foley.hit({ weight: 4, speed: 30, wet: 1, wait: 0.12 });                         // and there it hits
```

A game knows what a thing weighs and how fast it comes, and says that. All calls take `weight`, `speed` (as above; left out, half of `heavy` and all of `fast`), `wait`
(seconds of the game's time until it happens), `volume`, and `x`, `y`, `pan`, `dull` as for `sound.play`. True if it's heard.

- `createFoley(sound, rules?)` -> what makes them, on a player of `fried-sound` that knows the `FOLEY`:
  - `hit({ …, wet, perfect, still })` -> a whole blow. First a hush: all that sounds drops for some hundredths of a second, longer and deeper before a hard blow. Then the thud, with a wet slap on it
    by `wet` (0..1). `perfect`: a longer hush, a deeper thud, and a ring. `still`: the real seconds that the game holds still for it, which stay quiet but for the blow.
    A blow that is said beforehand (`wait`) has its hush before it. One that isn't sounds at once, and the rest is quiet under it: it's never late for the hush.
  - `thud`, `slap`, `ring` -> each layer alone. A thud is deeper and longer by weight (from about 180 Hz to 65, from 0.1 seconds to 0.3), louder by speed.
  - `swing({ weight, speed, wait })` -> loudest at the moment it passes. Faster is louder, shorter and a little higher, heavier is lower and longer. It has a start before that: `lead({ weight, speed })`
    says how many seconds. Said later than that it begins in its middle, and still is loudest as it passes. Without `wait` all of it is heard, from now on. A hush leaves half of it (`through`).
  - `hush({ wait, long, deep, still })` -> the quiet alone.
  - `splash({ size, speed, wait })` -> into water: a smack, spray, the hole as it closes, and drops that fall back after it. Bigger is lower and longer with more drops (4 to 20, up to
    1.7 seconds in all). `size` is measured by the rule `big`.
  - `boom({ size, far, wet, wait })` -> something blows up: a crack, a low thump, a tail that rolls off, and bits that fall after it. Bigger (by the rule `blast`) is louder, lower and longer. `far`: how
    far off, and so later (340 a second, the rule `travels`), quieter (half as loud at `near`, 20) and duller; the crack goes first, the tail last. With `x` and `y` the sound's hearing says how
    loud and how dull, and `far` only how late. `wet` 0..1: how much of it is under water, where there's no crack but a bubble that falls shut and springs open again. A row of them shares one tail.
    Its sounds are a list of their own, so that a game in which nothing blows up has nothing to work out: `createSound({ sounds: { ...FOLEY, ...BOOMS } })`.
  - `rush({ size, far, long, past })` -> the air that comes back after a blast (`fried-pressure`): it swells for `long` seconds and falls shut with a low knock. Right under a loud bang there's no room for it, so call it a third of the way in, with `past` the
    seconds that are over: `rush({ long: wave.push + wave.dip, past: wave.age })`. Far off there's nothing of it. Its sounds are `GUSTS`, beside the `BOOMS`.
  - `roll()` -> something that rolls or slides, for as long as it does. Every frame `roll.update({ speed, weight, ground, slide }, dt)`, with `speed: 0` in the air or at rest: it dies away in a
    tenth of a second and then costs nothing. `ground` is a name of `GROUNDS` or `{ hard, rough }`, `slide` 0..1 how much of it slides and doesn't turn. `roll.stop()` ends it for good.
  - `combo({ step })` -> a row of good things: each step (0, 1, 2 ...) is one note up. For a multiplier that doubles that's `step: Math.log2(times)`: x1 is a D and x32 the D above it (past the 15th step it stays there). With
    `lost: true` it falls from that step to the first. It comes 0.09 seconds after the call (`wait`), so that a blow at that moment isn't in its way. Slow motion leaves it in tune.
  - `time` -> how fast the game's time goes. Set it every frame if the game has slow motion: `foley.time = loop.speed`. What begins then is deeper and longer, half as far as a tape would be
    (`slow`). At 0, while a game holds still for a blow, the blow sounds as it is.
- `FOLEY_RULES` -> its settings: `volume`, `heavy`, `fast`, `hush` (0.07 seconds; 0 for none; never more than the last third of `wait`), `deep` (0.85), `through` (0.5, how much of a swing is heard through it), `back` (seconds until all else is as loud as before, 0.25), `slow` (0.5), `big` (1, for `splash`), `blast` (1, for `boom`), `near` (20) and `travels` (340, 0 for at once) for how far off one is, `key` (293.66 Hz, the first step of a combo). `set(rules)` changes them.
- `FOLEY` -> the recipes: five thuds, three slaps, three swings, a ring, four splashes, six kinds of drops, two notes. What lies between two weights is the nearer one, bent. Render them beforehand with `sound.ready()`.

The hush is `fried-sound`'s own, for any sound of yours: `sound.hush({ wait, long, deep, back })`, and `sound.play(name, { over: true })` for what it isn't to touch. What is `over` gets the
room that the others left, so a blow is louder after a hush than over a full wind: that's what the hush is for.

- `GROUNDS` -> grass, sand, snow, earth, wood, tiles, stone, gravel, metal, ice: `hard` (0..1, how bright a knock on it is) and `rough` (0..1, how big its bumps are). Soft ones rustle, hard ones knock.

Under water: `sound.set({ dull: 0.8 })` when the ear goes under and `dull: 0` when it comes up. That's `fried-sound`'s, and takes in all there is, music and wind too.

`examples/foley/` has a light, a heavy and a perfect hit, each layer alone, what comes after a hit, a blast near, far and under water, wind behind it all, and slow motion.

## fried-engine.js — optional engine sounds, worked out from an engine's numbers

```js
import { createEngine, soundEngine, createRevs, renderEngine, enginePull, ENGINE, BODY, HANG, ENGINES, LIVELIER, ENGINE_SOUNDS, ENGINE_RULES } from "./addons/fried-engine.js";
```

An engine is a list of numbers: how many cylinders, how big, in which order they fire, how long its pipes
are, how worn it is. Its sound follows from them, with no recordings: one cylinder is followed through its two turns, the
gas goes down the pipes and echoes, and the intake, the block, the valves and the fan come on top. The
answer is some two dozen loops of a second, for one lasting voice of `fried-sound`. `docs/engine-sounds.md`
says why engines sound as they do and how to describe one of your own.

```js
import { createSound } from "./addons/fried-sound.js";
import { createEngine, soundEngine, ENGINES, ENGINE_SOUNDS } from "./addons/fried-engine.js";

const sound = createSound({ sounds: { ...ENGINE_SOUNDS } });
if (typeof window !== "undefined") sound.attach(window);                  // it wakes at the first tap
const heard = soundEngine(sound, createEngine({ ...ENGINES.minibus, limit: 5700 }));
// every frame, with what the game's car knows:
function frame(car, seconds) { heard.update({ revs: car.revs, load: car.load, burning: car.burning, starter: car.starter }, seconds); }
frame({ revs: 750, load: 0, burning: true, starter: false }, 1 / 60);
```

The model of the car stays with the game. `load` is how hard the engine pulls, 0..1, and not how fast it
goes: foot down in a high gear is 1 at any speed, rolling with the foot off is 0.

- `ENGINES` -> five to start from: `minibus` (2.7 petrol four), `hatch` (1.4 petrol four, light), `pickup` (3.0 turbo diesel four), `muscle` (5.7 V8), `thumper`
  (one cylinder of 400 cc). Spread one and change numbers.
- `LIVELIER` -> what to lay over each of them for a sound closer to a real one: `{ ...ENGINES.muscle, ...LIVELIER.muscle }`. The guide says what it changes.
- `ENGINE` -> every number there is, and what it is if you leave it out. A name that isn't there is refused.
  - The cylinders: `cylinders`, `order`, `gaps` (degrees between firings), `bore` and `stroke` (mm), `squeeze` (compression), `valves`,
    `opens`, `shuts`, `fuel` (`"petrol"` or `"diesel"`), `boost` (bar).
  - How it runs: `idle`, `limit`, `cut` (off the petrol nothing burns above these revs; `Infinity` for never).
  - The pipes, in metres `long` and millimetres `wide`: `runners` (one length for each cylinder) and `runner` (their width), `exhaust` and `intake`
    (pieces one after another; a silencer is a wide one, `wool` 0..1 in it), `banks` (which cylinders share an exhaust), `second`
    (how loud the other bank's is), `turbo`.
  - How alive it is, each 0..1 and 0 unless you say: `lively` (bangs that differ, loops that don't come round the same), `weight` (more of each bang, less hiss), `air`
    (what stands round it), `crackle` (how much petrol gets past it unburnt once the foot is off, for `pops()` below), and `afterfire` (when
    that petrol burns in the pipe: any of `AFTERFIRE`'s numbers, or `null`).
  - How its revs go, for `createRevs`: `inertia` (kg m², `null` by its size) and `hang` (`{ much, hold, close }`, any of `HANG`'s, or `null`).
  - Wear and noise: `wear`, `pops` (as `crackle`, but inside the loops, so they repeat), `fan`, `whine`, `teeth`; and what is heard: `exhaustLoud`, `intakeLoud`, `blockLoud`, and
    `rollLoud` (off the petrol, how loud beside pulling at the same revs: `[at rest, at the limit]`, so a change down is heard; `null`: as worked out).
  - What it sits in: `body`, any of `BODY`'s numbers, or `null`. `long` and `wide` (metres inside), `boom` (dB where its air swings along), `muffle` (dB
    off the top) round `from` (Hz), `rattle` (0..1), `rings` (`[{ hz, loud, q }]`, booms by hand); and where you
    sit in it: `exhaust` (how loud that still is), `behind` (metres it comes from further off) and `engine` (how loud that is close by). Heard only with `body: 1`, below.
- `createEngine(numbers?, { seed, steps })` -> an engine. It costs nothing until worked on.
  - Making it: `work(ms)` works for about that long and answers how far it is, 0..1 (`work(Infinity)`: all of it). `ready`, `progress`, `speeds`, `numbers`.
  - `voice()` -> what `sound.voice()` takes. Its `freq` is revs / 120.
  - `mix({ revs, load, burning, starter, body }, into?)` -> how loud each part is now, by name. `loudness(state, even?)` -> the whole, 0..1, by `rollLoud` off the petrol.
  - `pops(state, seconds)` -> the bangs in the pipe that begin in this frame, most often none: `{ name, vol, pitch, wait }` for `voice.hit(name, …)`. They come of what the engine does: it needs a pull before it to heat the pipe, then the foot off, revs, and petrol that isn't cut.
  - `pipe` -> what `pops` goes by: `heat` (°C), `fuel` in the pipe unburnt (0..1) and `why`, one of `"pop"` (it just did), `"soon"`, `"pulls"`, `"cold"`, `"dry"`, `"cut"`, `"clean"`, `"rest"`, `"off"`, `"diesel"`. The same object each time.
- `AFTERFIRE` -> when petrol burns in the exhaust: `lights` and `sure` (°C from which the pipe can light it, and does), `cool` and `hot` (°C it comes to at an easy pace, and flat out), `warms` and `cools` (seconds), `wet` and `dries` (seconds the intake's walls take to get wet with petrol and to lose it).
- `soundEngine(sound, engine, opts?)` -> does all of that: `update(state, seconds)` every frame, `set(rules)`, `ready`, `progress`,
  `stop()`. Silent until the loops are ready. The state also takes `body` (0 to 1: heard through what it sits in; change it any time, it doesn't click), `volume`, `pitch`, `pan`, `dull`, `x` and `y`.
- `ENGINE_RULES` -> its settings: `volume`, `even` (how near together quiet and loud are, 0.3; 1 is as real, too much for a game), `work` (ms a
  frame, 4), `foot` (seconds until the sound follows it), `body` (0: what `update` takes if it isn't told), `hunt` (how it wanders at rest), `kick` (dB louder for a moment as the foot goes down; `null` is 3 for an engine with all its `weight`), `pops` (how loud petrol that burns in the pipe is, 1; 0 for never), `stutter` (times a second the limiter cuts; 0 if
  your car's own limiter does).
- `createRevs(numbers?)` -> how the revs rise and fall by themselves. `update({ foot, revs, burning, starter, drag }, seconds)` answers `{ revs, load, burning, starter, torque, hanging }`, the same object each
  time, ready for `soundEngine`. Leave `revs` out in neutral or with the clutch in; give what the wheels make of it while it's out. `torque` is Nm at the crank now, `drag` Nm a slipping clutch asks.
  `pull(revs, foot?)` is what it gives once it runs evenly. `revs` and `hang` can be set at any time, `inertia` read.
- `ENGINE_SOUNDS` -> `engineClick`, `engineCatch`, `engineCough` and `engineShudder`, heard once each where they belong, if the player knows them.
- `enginePull(numbers, revs, load?)` -> `{ torque, power, hot }` (Nm, kW, kelvin in the exhaust), to check numbers against the maker's.
- `renderEngine(numbers, { revs, load, burning, seed })` -> one loop at once, `{ samples, rate, freq, loud, power }`, for a test or a worker.

```js
import { createRevs, ENGINES } from "./addons/fried-engine.js";

const turning = createRevs(ENGINES.minibus);
const alone = turning.update({ foot: 0.4, starter: true }, 1 / 60);            // in neutral: it decides itself
const driven = turning.update({ foot: 0.4, revs: 2400 }, 1 / 60);              // in gear: the wheels do, and torque says what they get
turning.hang = null;                                                           // its revs drop as soon as the foot is off
```

To mix it yourself, with a voice of your own:

```js
import { createEngine, ENGINES } from "./addons/fried-engine.js";

const engine = createEngine(ENGINES.thumper), vols = {};
while (engine.work(4) < 1);                       // (in a page: once a frame)
const voice = engine.voice(), parts = Object.fromEntries(Object.keys(voice.parts).map((name) => [name, { vol: 0 }]));
engine.mix({ revs: 3200, load: 0.6 }, vols);
for (const name in vols) parts[name].vol = vols[name];           // then: mine.set({ freq: 3200 / 120, volume: 0.6, parts }), and shell: 1 for its body
                                                                 // each frame: for (const p of engine.pops(state, seconds)) mine.hit(p.name, p)
```

What it costs, on one core of a cloud machine: 0.4 to 1.7 seconds of work to make an engine, in pieces of a few
milliseconds, 2.2 to 2.9 MB for its loops (up to 5.8 with a seat in its body), then under 0.001 ms a frame for the mix, and what `fried-sound` needs for some
22 loops, of which the 2 to 4 that are heard run. `examples/engines/` is a page to hear them all, with a petrol pedal, a drive
through three gears, pops on or off with a line that says why, and the old sound beside the new; `node examples/engines/build.mjs` makes it one HTML file. Types are in `addons/fried-engine.d.ts`.

## fried-terrain.js — optional ground with height, in character cells

```js
import { createGround, terrainView, drawTerrain, lattice, drape } from "./addons/fried-terrain.js";
```

A map of ground whose height is known only in places (round paths somebody
walked, under what a game has uncovered), seen from straight above or tilted,
and turned any way. What is known is drawn as height lines and shaded slopes;
the rest stays dark. Nothing is made up to fill a gap. x runs east, y north,
and a height is in the same unit.

- `createGround({ x, y, w, h, cell, most })`: the south-west corner, how far it
  runs and how fine its squares are (`most`, 400,000 of them: a bigger ground
  gets bigger squares).
  - `lay(points, { reach, soft, weight })` takes `[x, y, height]` points close
    together (a third of `soft` apart, or nearer). Ground within `reach` of one
    is known, less the further off; its height is the mean of the points round
    it, those within about `soft` counting most. Lay as many paths as there are,
    at any time: where they cross they are averaged.
  - `settle()` works the heights out once all is laid, and sets `low` and `high`.
  - `at(x, y, out)` fills `out.h` and `out.known` (0..1, 0 where it's dark).
- `terrainView({ cols, rows, aspect, x, y, unit, turn, tilt, lift, base })`: what
  is in the middle, how much ground a column is wide (`unit`), which way is up
  the picture (`turn`, degrees clockwise from north), how steeply it's looked at
  (`tilt`: 90 is a map from above, 30 is low over the hills), how many times
  taller than they are heights are drawn (`lift`), and the height the middle is
  at (`base`). There is no vanishing point: distances read the same all over.
  - `project(x, y, h, out)` gives `{ cx, cy, far }`; `ground(cx, cy)` the `{ x, y }`
    under a cell, for a finger; `snap()` the same view moved less than a cell, so
    that panning by whole cells draws the same characters and never shimmers.
- `drawTerrain(grid, ground, view, look)` draws what is known and leaves every
  other cell as it was. `look`: `ramp` (colours, low ground to high), `low` and
  `high` (the heights it runs over), `every` (the height between two lines, 0 for
  none), `slopes` (glyphs for bare ground, faint to dense), `lines` (the glyphs a
  height line leans in: `{ h, v, up, down }`), `dark` (the colour the
  edge fades to), `floor` (tilted, the ground's front edge gets a side going
  down towards this height, so it stands up solid out of the dark), `edge` (how
  well known ground must be to be drawn) and `cell(cell)`, to change a cell
  before it's written. Returns the land: `h`, `known`, `far`, `light` and `side`, a
  number a cell each.
- `lattice(land, view, height, every, put)`: spots `every` apart on flat ground, only
  where nothing is drawn. A few faint dots say how the dark lies.
- `drape(land, view, points, put)`: a line over the ground. `put(cx, cy, i, t, hidden)`
  for each cell it passes, `hidden` where a hill stands in front; a `null` among the
  points lifts the pen.

A phone's screen of cells takes a few milliseconds: draw when the view
changes, not every frame, and turn and tilt in steps. Types are in
`addons/fried-terrain.d.ts`.

## fried-atlas.js — optional: any map, drawn in as many ways as there are looks

```js
import { createAtlas, createMapView } from "./addons/fried-atlas.js";
import { plain, ink } from "./addons/fried-atlas-looks.js";
import { createGrid } from "./addons/fried-grid.js";

const map = {
  size: [0, 0, 200, 120], ground: { stuff: "grass" },
  areas: [{ name: "Lake", stuff: "water", at: [40, 80], r: 18 }],
  lines: [{ name: "Church Street", stuff: "tar", wide: 7, points: [[0, 40], [200, 60]] }],
  props: [{ kind: "house", x: 90, y: 70, w: 14, d: 10 }],
};
const grid = createGrid(60, 24), atlas = createAtlas(map, { look: plain() });
const view = createMapView({ box: atlas.box, cols: 60, rows: 24 });
atlas.draw(grid, view, { names: true, marks: [{ x: 90, y: 55, ch: "@", fg: 0xffffff }] });
view.zoom(2).pan(3, 0);          // closer, and along: then draw again
atlas.look = ink();              // the same map, in another look
atlas.draw(grid, view);
```

The map is the land and the atlas a painter who stands before it: it reads the
map, never changes it, and several can paint one land at once. Three things,
kept apart: the **map** (the game's), the **look** (what a street turns into,
see fried-atlas-looks.js) and the **view** (what is seen, how close, which way
up). x runs east and y north, in any unit; a turn is in degrees, 0 along x and
round to the left.

**The map** is any of three, and `mapSource(map, { as, kinds })` makes the same
questions of them all (`createAtlas` calls it itself; call it yourself only to
share one reading among several atlases):

- plain data: `size` ([x, y, x, y], or [width, height]), `ground`, `areas`,
  `lines`, `props` and `kinds`, as above. An area is a `box`, an `at` and `r`, or a `poly`;
- a world: an object with the map in `map` and its own `between` and `height`,
  which is asked piece by piece. Rules that fill a map in, mounds written as data
  and endless ground are a world's work: given the data alone, the painter draws
  what is written in it. `createWorld` in `fried-world.js` makes one; the other two
  kinds need no other file;
- a game's own: the same parts, with functions where it likes. `stuff(x, y)`
  says what the ground is (a map of squares needs nothing more) and
  `height(x, y)` how high. `stamp` is a number that goes up when the map
  changes; without one, call `atlas.fresh()`.

A map whose `form` is `"side"` is drawn from the side: x across, `up` upwards.

`SORTS` are the seventeen things a look knows, in the order they are drawn
over each other (`SORT_NAMES` has them as a list): void, sky, land, grass,
sand, field, rock, trees, water, floor, path, rail, road, main, wall, building,
thing. Common words are known already (tar, river, hut, forest). `as` says the
rest: `createAtlas(map, { look, as: { kraal: "wall", crumb: null } })`, and null
leaves a thing out. A name that nothing explains is said once in the console.

- `createAtlas(map, options)`:
  - `look`, `as`, `kinds` (how big each kind is, where the map doesn't say),
    `colors` (a colour of its own for a name);
  - `backing`: colours behind the characters or characters alone. True, false or
    a fried-backing setting, live; left out, it is as the look is meant;
  - `most`: tiles one draw may paint, for a slow phone. `draw` gives false while
    there are more to come: draw again with the next picture. `keep`: tiles kept.

  It gives `draw(grid, view, options)`, `box`, `look`, `backing`, `back` (colours
  are on), `last` (tiles `made` and `left`), `fresh()`, `named(view)` (the names
  there is room for, and where) and `cell(frame, i, j)` (one painted character,
  for a picture of another kind). `draw` takes:

  - `x`, `y`: where in the grid; `mask`: a number a character, 0 stays untouched;
  - `marks`: who stands on it, `{ x, y, ch, fg, bg, turn, blink }`. With a `turn`
    and no `ch` a mark is an arrow; `hidden: true` leaves it out;
  - `trails`: ways over it, `{ points, fg, ch, run }`, `run` moving along by `time`;
  - `names`: the map's own, and `places`, `[{ x, y, name }]`, a game's. None
    covers another, and a name keeps its spot while the map is pulled. `busy`,
    `[[x, y, wide, high]]`, is where none may go (under a minimap);
  - `time`: seconds, for what blinks and runs.

`createMapView({ box, cols, rows, x, y, unit, least, most, step, aspect, turn, smooth })`
is what is seen. `unit` is how much of the map one character is wide; left out,
all of it is in view, edges too, and that is the furthest it goes (`most`).
`pan(dx, dy)` in characters, `zoom(by, cx, cy)` round one
spot of the picture (two fingers), `zoomTo(unit)`, `look(x, y)`, `fit(box)`,
`size(cols, rows)` for a phone that is turned; `turn` can be set. `to(x, y)` is
where a spot is in the picture and `at(cx, cy)` what was tapped.
`smooth` is a game's own setting. At 0 the map moves by whole characters and
zooms in steps, as 8-bit games do. Above 0 it also says what lies between:
show the canvas `view.stretch` times as large and moved by `view.slide`
characters. The characters themselves stay on the same steps. With
fried-smooth it is `view.smooth = smooth.value`, and `view.zoom(1)` after a
change.

`arrowFor(turn, up)` is the one of the eight `ARROWS` for somebody who looks
that way, on a map whose top is `up`.

The ground is painted in tiles of 32 x 16 characters, once each. A phone's
screen anew (72 x 63) takes 2 to 4 ms, the same pulled along or standing still
0.05 to 0.15 (Node, a cloud machine). `examples/atlas/` is one town to walk in,
with every look. Types are in `addons/fried-atlas.d.ts`.

## fried-atlas-looks.js — optional: what a map is drawn in

```js
import { streets, MAP_LOOKS, mapSign } from "./addons/fried-atlas-looks.js";
import { createAtlas } from "./addons/fried-atlas.js";

const atlas = createAtlas({ size: [0, 0, 90, 60] }, { look: streets({ night: true }) });
atlas.look = MAP_LOOKS.radar();                                     // at any time
atlas.look = { ground: 0x101010, ink: 0xe0e0e0, cell(c) { c.ch = mapSign(c) || "."; c.fg = 0x80ff80; } };  // a game's own
```

Each is a function that gives a look, and takes `colors` (by the names of
`SORTS`) unless it says otherwise:

- `plain({ look })`: the look fried games are drawn in, `look` being
  fried-look's or its id, so that the map goes with the game round it;
- `streets({ night })`: a town plan in flat colours, by day or by night;
- `ink({ paper, ink })`: an old map on parchment, trees and hills drawn;
- `relief({ every, ramp })`: the land by its height, with a lit side and a height
  line `every` so many metres (left out: about twelve of them). It needs a map
  that has heights;
- `radar({ color, ground })`: one colour and fine dots, eight to a character, so a
  small minimap still shows streets. It takes no `colors`;
- `blocks()`: coloured squares, two to a character, as on an old console.

`MAP_LOOKS` has all six by name, for a menu. Only those a game imports by
themselves are in its bundle.

A look of your own is an object with `ground`, `ink` and `cell(c)`, which fills
in `c.ch`, `c.fg` and `c.bg`. It reads `c.sort` (what it is), `c.under` (what
lies below it), `c.same` and `c.roads` (which neighbours are the same, or streets:
1 left, 2 right, 4 up, 8 down), `c.way`, `c.grain` (a number from 0 to 1 that
stays with the spot), `c.color` (the map's own, or -1) and `c.back` (colours are
on). With `high: true` it gets `c.h`, `c.light` and `c.line` too; with
`sub: [2, 4]` each character in smaller parts, `c.subs`; with `thin: true` small
streets are one character wide.

Four parts to make one of: `roadSign(c, wide)` joins streets to their neighbours
(`─ ┐ ┼`, or `═ ╗ ╬`), `edgeSign(c)` outlines a house, `mapSign(c)` has a
character for anything, and `roundStep(high, parts)` is a round number for
height lines. Types are in `addons/fried-atlas-looks.d.ts`.

## fried-minimap.js — optional: the small map in the corner

```js
import { createMinimap } from "./addons/fried-minimap.js";
import { radar } from "./addons/fried-atlas-looks.js";
import { createGrid } from "./addons/fried-grid.js";

const map = { size: [0, 0, 200, 120], lines: [{ stuff: "tar", wide: 6, points: [[0, 40], [200, 60]] }] };
const grid = createGrid(60, 24), player = { x: 80, y: 48, turn: 90 };
const mini = createMinimap(map, { look: radar(), cols: 21, rows: 11, unit: 2, round: true, up: "ahead" });
if (mini.at(player.x, player.y, player.turn)) mini.draw(grid, grid.cols - 22, 1, { marks: [{ x: 190, y: 60, ch: "*", fg: 0xffd060, rim: true }] });
```

A window cut in a card that slides over the map.

- `createMinimap(map, options)` takes a map as createAtlas does, or an atlas
  there is already: its tiles are then shared, and so is its look.
  - `cols`, `rows`: how big, the rim included; `unit`: how much of the map one
    character is wide; `least` and `most`: how close and far `zoom(by)` goes;
  - `up`: `"north"`, or `"ahead"`: the map turns and who walks is always going up.
    It turns in `turns` steps to a round (16), and each new one is painted once;
  - `round`: a circle; `outside` fills its corners (fried-grid's TRANSPARENT, on a
    canvas of its own), or they stay as they were;
  - `rim`: false, or its characters; `north`: the letter on it, `""` for none;
  - `me`: the mark in the middle, null for none; `inside: true`: it stops at the
    map's edge and the mark walks to the side;
  - `tiles`: how many tiles one draw may paint (createAtlas's `most`), and
    `smooth`, `as`, `colors`, `backing` and the rest as createAtlas takes them.

`at(x, y, turn)` each step: true when anything would look different, and only
then is there something to draw. `draw(grid, x, y, { marks, trails, names, places, time })`:
a mark with `rim: true` that lies outside is pointed at from the rim (its `far`
says with which character). `hit(cx, cy)` is the spot of the map under a tap, null outside
it. `atlas`, `view`, `unit` and `up` are there to read, and to change.

With somebody walking, 33 x 17 takes under 0.1 ms; the first time at each new
turn 2 to 14 ms, once (`tiles` spreads it). Types are in `addons/fried-minimap.d.ts`.

## fried-atlas-tilt.js — optional: the map on a table

```js
import { drawTilted } from "./addons/fried-atlas-tilt.js";
import { createAtlas, createMapView } from "./addons/fried-atlas.js";
import { relief } from "./addons/fried-atlas-looks.js";
import { createGrid } from "./addons/fried-grid.js";

const map = { size: [0, 0, 200, 120], height: (x, y) => 10 + 8 * Math.sin(x / 30) * Math.cos(y / 25) };
const grid = createGrid(60, 24), atlas = createAtlas(map, { look: relief() }), view = createMapView({ box: atlas.box, cols: 60, rows: 24 });
const table = drawTilted(grid, atlas, view, { tilt: 45, lift: 2 });
const spot = table.at(30, 12);           // what was tapped: [x, y], or null beside the land
```

The same atlas, view and look, laid over the heights and tipped back. There is no
vanishing point: a street is as wide at the back as at the front.

`drawTilted(grid, atlas, view, options)` takes `tilt` (90 straight down, 30 low
over the land), `lift` (how many times taller than they are heights are drawn),
`light` (0 to 1, how strongly slopes are lit), `edge` (how deep the cut side of the
land is, 0 for none), and `x`, `y`, `marks`, `trails`, `names`, `places` and `time`
as `atlas.draw` does. What stands behind a hill is drawn dim. It gives
`at(cx, cy)`, `to(x, y)`, `left` (tiles still to paint) and `land`, fried-terrain's.

A map from the side can't be tilted, nor one without an end. It is worked out
anew each time, 2 ms for a phone's screen: draw it when the view changes. It uses
fried-terrain.js. Types are in `addons/fried-atlas-tilt.d.ts`.

## fried-ornate.js — optional worked metal, in character cells

```js
import { createRelief, paintRelief, scroll, curve, RELIEF_GLYPHS } from "./addons/fried-ornate.js";
import { createGrid } from "./addons/fried-grid.js";

const grid = createGrid(240, 8);
const r = createRelief(360, 24);                     // pixels
r.stroke([[0, 4], [180, 4]], { r: 3 });              // a bar along the top
r.stroke(scroll(40, 14, 9, 1, 1.5), { r: 2, to: 1 });
r.mirror();                                          // the right half is the left's mirror
paintRelief(grid, r.shade({ cell: [360 / grid.cols, 24 / grid.rows] }), [0x2a1c12, 0x9a6b3c, 0xd9a35b, 0xf6d9a0]);
```

The frame of an old game's screen: bars, ropes of pearls, scrolls, studs and
bevelled plates, lit from the top left. Shapes are laid on a sheet of height,
one number a pixel, and the light is read off its slopes, so a frame is worked
out for the box it is in and nothing in it stretches. Work it out once for each
size and draw it once, not on every frame: a header 360 x 114 takes a few
milliseconds.

- `createRelief(width, height)` -> the sheet. Everything on it is in pixels from
  the top left, and every shape gives the sheet back, to go on with. Where two
  meet, the higher stands.
  - `stroke(points, { r, to, high, cut })`: a rounded bar along points, `r` half
    its width, tapering to `to`; `high` stands it up more or less.
  - `dome(x, y, r, { high, cut })`: a stud. `ring(x, y, r, thick, { high, cut })`.
    `gem(x, y, rx, ry, { high })`: a stone with four faces.
  - `plate(x, y, w, h, { bevel, point, high })`: a plate with a sloping edge, its
    ends coming to a point. `hollow(x, y, w, h, { point, depth })` sinks its
    middle flat, for words.
  - `cut: true` digs a shape in instead of laying it on.
  - `clearCircle(x, y, r)`, `clearBox(x, y, w, h)`: back to nothing, to see through.
  - `mirror(down?)`: the left half copied over the right; `mirror(true)`: the top half over the foot.
  - `shade({ cell, light, inks, soft, contrast, glyphs })` -> `{ cols, rows,
    glyphs, inks }`: each cell's glyph and which ink it takes, 0 the darkest, -1
    where there is nothing. `cell` is a cell's size in pixels (1.5 x 3 is fine
    enough for scrollwork), `light` where the light comes from, `inks` how many.
    `cols` and `rows` give the number of cells, when a grid is there already; `open`
    is for a sheet whose metal goes on past its edge, so its end isn't lit as one.
- `paintRelief(grid, cells, inks, paper)`: puts them on a fried-grid grid.
  `paper` is one colour behind them, or one for each ink. Draw a fine one with
  `createGridRenderer({ fill: 1.3 })`.
- `scroll(x, y, r0, r1, turns, from)` and `curve(...points)`: points for `stroke`,
  a curl and a Bezier. `RELIEF_GLYPHS`: the glyphs, least ink to most.

Plain data, runs in Node. The types are in `addons/fried-ornate.d.ts`.

## fried-gilt.js — optional look for a UI, carved in characters

```js
import { ui } from "./fried.js";
import { createGilt, giltRules } from "./addons/fried-gilt.js";

const gilt = createGilt({
  inks: [0x201008, 0x402810, 0x604018, 0x805820, 0xa07028, 0xc08838, 0xe0a850, 0xffd890],  // dark to bright
  ground: 0x0a0806,
});
gilt.apply(".gilt");                 // the pictures, as custom properties on .gilt
const rules = document.createElement("style");
rules.textContent = giltRules(".gilt");
document.head.appendChild(rules);

ui("main", { class: "gilt" }, [
  ui("section", { "data-frame": "medium" }, ["A card"]),
  ui("button", { "data-frame": "plaque" }, ["Choose your outfit"]),
]);
```

The screen of an old role-playing game: every box in a worked frame, bars that fill
with liquid, marks cut like stones, and a faint wall of knotwork behind it. All of it is
characters. Each piece is drawn once, on a small picture, and CSS repeats it, so a page
of a hundred cards has no canvas in it, no box changes size, and scrolling draws nothing.

- `createGilt({ inks, lit, ground, solid, ornate, cell })` -> the look in one set of
  colours (`0xRRGGBB`). `lit` is the metal of what's picked, `solid` the colour of a
  filled button; `ornate: false` gives the plain frames.
  - `vars()`: the custom properties as text: `--frame-heavy`, `-medium`, `-light`,
    `-plaque`, `-tag`, `-seal`, `-lit`, `-solid` (each a `border-image`), `--foot-bar`, `--rule`, and
    `--mark-go`, `-more`, `-less`, `-x` (each a `background`). `""` where nothing can be drawn.
  - `apply(scope, id)`: puts them on the page; a new look with the same `id` replaces it.
    Returns whether anything was drawn: until it says so, keep a box's own line.
  - `wallPart(canvas, width, part, { strength, ratio })`: a strip of the wall,
    `GILT_WALL.tall` pixels of it; the `GILT_WALL.parts` strips follow on from one another.
    A strip takes 10 to 30 ms once, so draw them one at a time when the page is idle.
- `giltRules(scope, drawn)`: the rules for `[data-frame]` (`heavy`, `medium`, `light`,
  `lit`, `solid`, `plaque`, `tag`, `seal`) and `[data-mark]` (`go`, `more`, `less`, `x`). A mark holds
  its own characters (`[>]`) for a screen reader or a page with no look; under `drawn`
  they give way to the picture. `tag` (a word or two: a status, a count) and `seal` (a
  person's initials) take no border width, so they fit in a line of words; give them a
  few pixels of padding. Colour alone doesn't say how a thing is: put a sign with it.
- `drawGauge(canvas, { width, rows, cell, fill, ink, inks, ground })`: a bar filled to
  `fill` (0 to 1) with `ink`. `paintGauge(grid, look)` is the same on a grid of yours,
  with `tick` to move its surface.
- `letterMetal(text, { size, most, font })`: a name in raised letters, a sheet of metal;
  smaller if it would be wider than `most`, `null` if that would be too small to read.
- `drawMetal(canvas, metal, look)`, `metalPicture(metal, look)`: any sheet of
  `fried-ornate`'s, on a canvas or as a picture for CSS. `framePicture(weight, look,
  { ornate, solid })`: one frame as a `border-image`.
- The shapes, plain data: `frameMetal(weight, ornate)`, `barMetal`, `ruleMetal(width)`,
  `markMetal(kind)`, `wallMetal(width, part)`, and for knotwork of your own
  `weave(relief, strands)`, `plait(...)` and `knot(x, y, size, loops)`.
- Their sizes, in CSS pixels: `GILT_FRAMES` (each frame's `corner`, the `edge` that repeats,
  and how far `over` the box's edge it stands), `GILT_BAR`, `GILT_MARK` and `GILT_WALL`.

The types are in `addons/fried-gilt.d.ts`.

## fried-grid-ui.js — optional user interface drawn in character cells

```js
import { createGridUi, wrapText } from "./addons/fried-grid-ui.js";
```

When the whole screen is characters, the words, panels, menus and buttons
belong in the grid too, and the virtual DOM cannot draw into a cell buffer.
This is an immediate-mode UI: every frame you say what is on screen; each
call both draws into a `fried-grid` buffer and answers what happened to it.
Widgets are known by the id you pass.

- `createGridUi(theme?)` -> `{ begin, end, tap, wheel, key, over, nearest, attach, mute, modal,
  region, text, wrap, fill, box, button, row, slider, steps, tip, scroll,
  scrollTo, input, marks, theme, focus, hot, moving }`. Per frame: `begin(grid, { x, y, down }, now?)`
  (the pointer, in this grid's cells; `now` a clock of your own in seconds, for a test), the widgets, `end()`. From your
  handlers: `tap(x, y, button)`, `wheel(x, y, dy)`, `key(event)` (true when a text
  field took it), and `over(x, y)` to ask whether the UI is under a press
  before the game behind it uses it. A button is one row tall and a
  fingertip two or three: `nearest(x, y, { rows, cols })` gives the spot a
  tap was meant for (the same one when something is under it, else the
  nearest thing within 2 rows and 3 columns), to pass to `tap`. A finger that
  has lifted is still at its last place, and what it tapped stays lit: give
  `begin` the pointer only while it is there (`ptr.inside ? { ...ptr.at,
  down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false }`, with
  `fried-pointer`). `button(id, x, y, label)` returns
  true when clicked; `row(id, x, y, w, label, value)` returns -1 / +1 for
  a click on the left / right of its value; `slider(id, x, y, w, value, { h, fg, bg, label })` returns the new
  value, 0..1 (`h` rows take a finger: 1, and a thumb wants about 44 CSS pixels, so 3 of 16; from 2 on it has a knob through all of them); `scroll(id, x, y, w, h, total, { end, stick, drag, flick })` returns the first
  line to show (`drag: true` lets a finger pull the list, given a pointer
  with `down` true in `begin` while one is on the screen; with `flick: true` it also runs
  on when it's let go of in full swing, slower and slower, and a finger put on it stops it and presses
  nothing: go on drawing while `ui.moving` is true); `input(id, x, y, w, value, { h, placeholder, max })`
  returns the edited text. `mute(true)` makes the widgets that follow
  feel nothing (drawn, but no hover, click or wheel): mute what a modal
  covers, un-mute, then draw the modal, and the click reaches the modal.
  Or, in one call right after `begin`: `modal(id, x, y, w, h)` -> `{ outside,
  tap }`. For the rest of the frame only widgets wholly inside that
  rectangle feel the pointer, every tap and wheel turn outside it is taken
  (`outside` is true and `tap` is the tap when one landed there, so a click
  away can close it), and `over()` is true everywhere. `end()` lifts it;
  call it again each frame the modal is up.
  `steps(id, x, y, n, index, { glyphs, ink(i, on), arrows, live, bg })` is
  a setting that goes in steps: `◂ ▁▂▃▅▆▇█ ▸`, one cell a step, the steps up
  to `index` "on" (a gauge rising to the setting) and the rest still drawn
  dimmer, so the whole range and where it changes show; a click on a step
  chooses it, the arrows move one, the wheel a step a turn; it returns the
  new index and is `n + 4` wide (`live: false` draws it in `▕ ▏` and it
  feels nothing). `tip(x, y, w, { bounds, rise, bg, fg })` places a
  `w`-wide label `rise` rows over a point, inside `bounds`, fills it and
  draws a `▾` at the point, and returns where to write in it (`{ x, y }`).
  `marks(id, x, y, text, marks, { fg, bg, markFg(mark), markBg(mark) })`
  draws a line of text with spans in it that can be tapped (the names on a
  page of a book: `marks` are `[{ x, len, ... }]`, x from the line's start,
  as `fried-lexicon`'s `wrapMarked` gives them), each span in `markFg(mark)`
  (the accent by default) and on the select colour while the pointer is on
  it, and returns the mark tapped this frame (the object passed) or null.
  `scroll` takes no taps, so rows and buttons drawn inside it get theirs.
  `region(id, x, y, w, h, { taps? })` is what the widgets are made of: it answers
  `{ hot, clicked, wheel, turns, tap }` (`wheel` the wheel's movement
  added up, `turns` how many times it turned, each +1 or -1), `tap` being
  the tap that clicked it (`{ x, y, button }`) or null; with `taps: false`
  it feels the wheel and the pointer but leaves taps to what is inside it. The widgets themselves (`button`, `row`,
  `slider`, `input`) answer to the left button only; a region of your own
  hears every button and can tell which. A text field that was being typed in and
  is no longer drawn lets go of the keyboard at `end()`.
  The rest: `text(x, y, text, fg?, bg?)` (returns its width);
  `wrap(x, y, w, text, { fg, bg, max, from })` (returns the rows used);
  `fill(x, y, w, h, bg?, ch?, fg?)`; `box(x, y, w, h, { title, titleFg, border,
  fg, bg, id })`, a filled panel (`border: BOX_PLAIN` for ASCII, `null` for
  none); `button`'s last argument is `{ w, h, box, edge, fg, bg, on }`: `h` rows high (1; a thumb wants
  about 44 CSS pixels, so 3 of 16), `box: true` a border round it (or `BOX`, `BOX_PLAIN`; 3 rows, and 4 columns more than
  its words, unless you say), `edge` that border's ink; `row`'s `{ on, bg }`.
  `theme` holds the colours (`ink`, `dim`, `faint`, `accent`, `ground`,
  `select`; a look's `ui` is one); `ground` may be `fried-grid`'s `TRANSPARENT`.
- On a phone, and for Tab and screen readers: `ui.attach(canvas, changed?)`
  -> `detach()`. Call it once, on any page a
  phone will open. What is drawn in a canvas is a picture: a phone shows no
  keyboard for `input`, Tab finds no button and a screen reader reads
  nothing. This lays a real, unseen element over each widget, out of the
  pointer's way. Tapping a text field then opens the keyboard, and paste,
  autocorrect, dictation and Chinese or Japanese typing all work; Tab goes
  from widget to widget (drawn as if the pointer were on it), Enter or Space
  presses, the arrow keys move a `slider`, `steps`, `row` or `scroll`; a
  screen reader reads each by its label. Names come from what the widget
  shows; pass `label` in the options of `button` (for a sign: `"×"`, `{
  label: "Close" }`), `slider`, `steps`, `scroll` and `input`, or of a
  `region` of your own. `input` also takes `inputMode` (`"numeric"`,
  `"decimal"`, `"email"`: which keyboard). Two rules: call `ui.tap` inside
  the pointer's handler (`onTap`), not later in the frame, since a phone
  opens its keyboard only then; and if the app draws only when something
  changes, pass `changed`, which is called when it should draw again. Go on
  passing keys to `ui.key`: nothing is typed twice, and Enter still reaches
  you.

```js
const gui = createGridUi();
const ptr = createPointer({
  toLocal: (x, y) => { const p = renderer.cellAt(x, y); return { x: Math.floor(p.x), y: Math.floor(p.y) }; },
  onTap(p) { const at = gui.nearest(p.x, p.y); gui.tap(at.x, at.y); redraw(); },
});
gui.attach(canvas, redraw);
```

- `wrapText(text, width)` -> lines no wider than `width` cells.
- `BOX` and `BOX_PLAIN` -- border glyph sets for `box`.

## fried-minds.js — optional traits and turns for anything that decides for itself

Reach for it when a game has many who each decide for themselves: drivers
(`fried-drivers`, built on this), villagers, animals. It says who each of them
is and when it thinks. What they think is the game's.

```js
import { createMinds } from "./addons/fried-minds.js";

const minds = createMinds({ seed: 7, max: 100, traits: { patience: [6, 30], lazy: [0, 1, 3] } });
for (let id = 0; id < 100; id++) minds.add(id, 0);

function step(time) {                                    // in every step of the rules, always from the lowest id up
  for (let id = 0; id < 100; id++) if (minds.due(id, time)) {
    if (minds.roll(id) < minds.traits.lazy[id]) { /* leaves it for now */ }
    minds.again(id, time, id < 20 ? 0.1 : 0.5);          // those near think often, those far off seldom
  }
}
step(1 / 60);
```

- `createMinds({ seed, max, traits })`: `max` slots, numbered from 0. `traits`:
  a range for each, `[from, to]`, and a third number above 1 to have most of
  them near `from`. Rolled from the seed, the slot and the trait's name: one
  more trait changes none of the others.
- `minds.add(id, time, own)`: a mind in that slot, from `time` on; `own`
  (`{ patience: 40 }`) in place of what would be rolled. `minds.remove(id)`.
- `minds.due(id, time)` -> whether it is its turn; `minds.again(id, time, seconds)`:
  it has thought, and does so again after that long; `minds.since(id, time)`:
  how long ago that was. First turns lie spread over a tenth of a second, so
  they never all think in one step.
- `minds.roll(id)`: the next chance of that one, 0 up to 1. `minds.traits.lazy[id]`,
  `minds.on[id]`: lists, by slot.
- `dice(seed, id, k)`: a number from 0 up to 1, the same for the same three.

No clock and no `Math.random`: the same seed and steps, the same minds, on any
machine. Nothing is left behind to be cleared away. Types are in
`addons/fried-minds.d.ts`.

## fried-drivers.js — optional drivers who decide for themselves

Reach for it when a game has cars in it that nobody drives. The game keeps the
lanes, the lights, who is where, and moves the cars; a driver is told in
numbers what there is to see and answers in numbers what it wants. So the same
drivers work on any streets. They follow, stop, give way, take turns at a
stop street, change lane, look up late at a green light, get fed up, hoot,
hear a hoot, stand after a knock and let somebody in. Needs `fried-minds`.

```js
import { createCrossing, createDrivers, KIND, LIGHT, LIGHTS, LINE } from "./addons/fried-drivers.js";

const drivers = createDrivers({ seed: 7, max: 300 }), see = drivers.see(), wish = drivers.wish();
const car = { id: 0, v: 10, at: 0, pull: 0 };
drivers.add(car.id, 0);

function step(time, dt) {                                // one car, on its way to a red light 80 m on
  if (drivers.due(car.id, time)) {
    see.time = time; see.id = car.id; see.v = car.v; see.limit = 16.7;
    see.lineRoom = 80 - car.at; see.lineWhy = LINE.robot; see.light = LIGHT.red; see.lightFor = time;
    drivers.think(car.id, see, wish);
    car.pull = wish.pull;                                // kept until it thinks again
  }
  car.v = Math.max(0, car.v + car.pull * dt); car.at += car.v * dt;
}
for (let k = 1; k <= 1200; k++) step(k / 60, 1 / 60);    // it stands at the line now
```

- `createDrivers({ seed, max, traits })`. `drivers.add(id, time, own)`,
  `drivers.remove(id)`, `drivers.due(id, time)`: as in `fried-minds`. Ask `due`
  in every step, from the lowest id up. They think every 0.1 s, those with
  `see.far` over 150 m every 0.2, over 400 m every 0.4, and keep more room for it.
- `drivers.see()`, `drivers.wish()`: the two objects, made once, filled in anew
  for every thought. `drivers.think(id, see, wish)`: reads one, fills in the other.
- `drivers.stand(id, time, seconds)`: it stands where it is with its hazards on;
  a hoot from behind cuts that short, 0 ends it. `drivers.mood[id]`: 0 calm to 1 fed up.
- `TRAITS`: what there is and from where to where: `pace` (times the limit),
  `push` (m/s² pulling away), `gap` (seconds behind the one ahead), `patience`
  (seconds until it is fed up), `wake` (seconds until it notices a green
  light), `stubborn` (how often it ignores a hoot), `kind` (how soon it lets
  somebody in), `temper`.

**What it sees** (metres, seconds, `Infinity` for nothing there; room is from
bumper to bumper, or bumper to line):

- itself: `time`, `far` (to the nearest player), `v`, `pull` and `brake` (the
  most its body can do), `still` (how long it has stood);
- its lane: `limit`, `bend` and `bendRoom` (the speed for the next bend, and how
  far off), `laneLeft`, `next` (-1 it turns left at the end, 1 right), `changing`;
- ahead: `aheadRoom`, `aheadV`, `aheadStill`, `aheadHazards`, `aheadKind`
  (`KIND`: car, player, rival, thing), through the crossing too, and one that
  has turned off for as long as its tail is in the way;
- the next line: `lineRoom`, `lineWhy` (`LINE`: free, robot, stop, yield),
  `light` (`LIGHT`: green, amber, red, off) and `lightFor`, `clear` and `need`
  (seconds until somebody with right of way is there, and until this one would
  be through), `mine` (its turn at a stop street), `full` (no room for it past
  the crossing), `taken`, `waiting` (how long somebody has waited for it to let
  them in);
- a crossing it has been given: `gotRoom` (to its line, `Infinity` once over
  it) and `gotLight`;
- the lanes beside, `left` and `right`: `is`, `good` (1 leads where it wants to
  go, -1 only that one does), `aheadRoom`, `aheadV`, `backRoom`, `backV`;
- what it hears and feels: `hootAgo`, `hootRoom`, `hootFrom` (-1 behind), `hootKind`; `hitAgo`, `hitBy`, `hitHard`.

**What it wants**: `pull` (m/s², below 0 the brake; the body never rolls
backwards), `go` (1: asks for the crossing, 0: gives it back), `lane` (-1, 1),
`side` (-1 to 1, where in its lane), `hoot`, `lights` (`LIGHTS`: none, hazards,
flash; -1 and 1 the indicators), `mood`, `turn` (1: its way is full, give it
another) and `doing`, a number for `DOING`, which has it in words.

**`go` is asking.** Two drivers can see the same gap in the same moment, so a
crossing is given to one at a time, whole. `createCrossing(crosses)` keeps
that book; `crosses[line]` lists the lines whose ways it crosses or runs into:

```js
import { createCrossing } from "./addons/fried-drivers.js";

const crossing = createCrossing([[1], [0]]);             // two ways through, that cross
crossing.came(0, 7, 12.5);                               // car 7 stands at line 0 since 12.5 s
crossing.first(1, 9);                                    // false: car 7 came before (for `mine`)
crossing.ask(0, 7);                                      // true: it has it
crossing.taken(1);                                       // true: nobody gets line 1 meanwhile
crossing.leave(0, 7);                                    // its tail is out
```

`crossing.first(line, id, can)` passes over those for whom `can(line, id)` is
false; `crossing.has(line, id)`, `crossing.inside(line)`: who has it. Rules a
game has to keep around it, or it jams for good: ask only for the first car at
its line, or for one whose car ahead has *that* crossing; only when there is
room past it for all who have it and this one; and when the car ahead gives it
back, the one behind gives it back too.

What makes it safe is not care. A driver keeps so far back that it can stop
whatever the one ahead does, and a crossing has one owner. Moods and hoots
change only how soon, how close and how patient. So a hoot never sends anybody
through a red light, into a taken crossing or into the one ahead.

A thought takes about 0.0001 ms and leaves nothing behind. `examples/traffic/`
is a town of 80 to 300 of them with a hoot button; its `town.js` is all a game
has to bring along, in one file: `node examples/traffic/build.mjs` makes the
page one HTML file. Not in it: finding the way to an address, passing one that
stands in the only lane (they wait and hoot), rivals. Types are in
`addons/fried-drivers.d.ts`.

## fried-body.js — optional weight, bounce, grip and air for things that move

Reach for it when something in a game has to fall, bounce, roll, slide, stick,
be hit, knock into others, or be pushed along a road: a ball, a slime, stones on a desk, a cart. Each of
those is one plain number of the body that can be changed at any time, so an
upgrade is `body.bounce += 0.05`. Rules only: the game keeps the world and
draws. For cars with drivers in them there is `fried-drivers`; for sparks,
`createSparks` in `fried-fire`.

```js
import { createBodies } from "./addons/fried-body.js";
import { createLoop } from "./addons/fried-loop.js";

const tar = { id: "tar" }, mud = { bounce: 0.3, grip: 1.2, stick: 2, id: "mud" }, moon = { gravity: 1.62, air: 0 };
const bodies = createBodies({
  ground: { surface: (x) => (x < 200 ? tar : mud) },
  place: (x) => (x > 4000 ? moon : null),
});
const ball = bodies.add({ y: 1, mass: 4, bounce: 0.6, soft: 1 });
bodies.hit(ball, { mass: 2, length: 0.9, sweet: 0.65 }, { speed: 38, at: 0.6, dirX: 1, dirY: 0.7 });

const crate = { x: 30, y: 1, w: 2, h: 2 }, at = {}, seen = {};
const loop = createLoop({
  step: bodies.stepTime, maxSteps: 10,
  update() {
    bodies.step();
    if (ball.landed > 4) { /* a thud, as loud as ball.landed, on ball.surface.id */ }
    if (bodies.crosses(ball, crate, at)) bodies.strike(ball, at);
  },
  render(alpha) { bodies.at(ball, alpha, seen); /* draw it from its foot, seen.y - ball.radius, 2 * ball.radius * seen.tall high */ },
});
for (let i = 0; i < 600; i++) loop.tick((i * 1000) / 60);     // (`loop.start()` in a page)
```

**Units**: metres, seconds, kilograms, newtons, radians. y runs up; angles and
spin run anticlockwise, so rolling right is a negative `spin`. A game that
counts in units of its own gives `gravity`, radius and speeds in those, and
`air` as 1.2 divided by (units in a metre)³.

- `createBodies({ view, step, gravity, air, windX, windY, ground, place, rest })`.
  `view`: `"side"` (x right, y up, it falls) or `"top"` (from above: it lies on
  the ground and its weight presses). `step`: seconds in one step, 1 / 120.
  `gravity` 9.81, down; `air` 1.2 kg/m³, 0 for none, 1000 for water; these and
  the wind can be set on the result at any time.
- The ground, `ground`: from the side `height(x)` (missing: flat at 0; `-Infinity`: a
  hole; `ground: false`: none at all), `slope(x)`, metres up a metre (missing:
  measured), `surface(x, body)`. From above: `slope(x, y)` -> `[per metre x, per metre y]`,
  `surface(x, y, body)`.
- A surface is multipliers, missing is 1: `{ bounce, grip, roll, stick }`, and
  `vx` for one that moves, a belt; `tack` is m/s of stickiness of its own, for what isn't sticky itself. However high its `bounce`, no more than all the speed
  comes back: a trampoline is `strike` with a `vy` for what is hit. As it lands, `body.vx` and `body.vy` are still what it comes in with.
- The air and the pull: `place(x, y, body)` -> `{ gravity, air, windX, windY }` or nothing, asked at
  every step. Also `forceX`, `forceY`, a push in N beside the body's own (warm air that carries: wind hardly moves what is heavy; a push that never ends holds things up for ever, so let it fall off with `body.vy`), and `water`, see "Water, mud and sleep". Hand back the same objects, make none; and call nothing of
  `bodies` in there or in `surface`.
- `bodies.add({ ... })` -> the body, a plain object. A name it doesn't know is
  an error. `bodies.remove(body)`, `bodies.list`, `bodies.time`, `bodies.stepTime`.
- `bodies.step()`: one step for all. `bodies.at(body, alpha, out)`: x, y,
  angle, wide, tall and slant between the last two steps.

**What a body is made of.** `BODY` has the same list as
`[normal, least, most]`; beyond those a number counts as the nearest, and what
is no number as the normal one, so no upgrade breaks it.

| name | what | normal |
|---|---|---|
| `mass`, `radius` | kg, m | 1, 0.5 |
| `rim` | how far out its weight lies: 0.4 a ball, 1 a hoop, `Infinity` it slides and never rolls | 0.4 |
| `bounce` | share of its speed that comes back | 0.5 |
| `grip` | hold on the ground, as a share of what presses it down | 0.6 |
| `roll` | what going along the ground costs, same share | 0.02 |
| `stick` | m/s: a bounce slower than this stays, a faster one gets away with less; it hangs on walls too, with enough grip | 0 |
| `drag` | 0.47 a ball, 0.05 a drop, 1.2 a parachute; or a function, see "What flies" | 0.47 |
| `lift` | how much the air holds it up while it flies, whichever way; or a function | 0 |
| `curl` | how much spin bends its flight | 0 |
| `float` | how much of what it pushes aside carries it: 1 as in life | 0 |
| `pull` | gravity times this | 1 |
| `soft`, `wobble`, `settle` | how much of its squash shows; swings a second (low: looser and flatter); how soon that dies | 0, 3, 0.25 |
| `forceX`, `forceY`, `twist` | N, N and N·m for as long as they are set | 0 |
| `sides` | 0 is round; 4 a crate, 2 a plank: it tumbles over its corners and lies down on a side | 0 |
| `lies` | the `angle` at which it lies on a side: 1.57 for a plank drawn upright | 0 |
| `held` | the rules leave it alone | false |
| `data` | the game's own: `add` takes it, `split` hands the same one on | null |
| `tail`, `trim` | how firmly the air turns its nose to `trim` radians above its way; below 0 it turns itself across the air, as a plate does | 0, 0 |
| `whirl`, `fades` | radians a second of a spin out of the picture, a disc's: it holds how it lies; seconds until a third of it is left | 0, 8 |
| `push`, `brake` | N along its nose (`angle`), from above | 0 |
| `wheels`, `side` | from above: it rolls along its nose and holds across it, `side` times as hard | false, 1 |

**What it says after a step**: `on` (it touches something), `landed` (m/s it
hit something with, 0 when it didn't), `surface` (your own object), `slip` (m/s
it scrapes along), `wide`, `tall`, `slant` for the art (`wide` x `tall` is 1), `flattest` (0, but in the one
step it is flattest after a blow: how wide it is then, against a wall how tall; for holding the picture there),
`wasX`, `wasY`, `wasAngle`, `asleep`, `wet` (how much of it is under water, 0 to 1).

- `bodies.shove(body, jx, jy)`: a kick in N·s, 8 on 4 kg is 2 m/s.
- `bodies.hit(body, bat, swing)` -> m/s it gained, 0 for a miss. `bat`:
  `mass`, `length`, `sweet` (metres from the hands to the sweet spot), and
  `bounce`, `grip` as a surface. `swing`: `speed` at the sweet spot, `at`
  (metres from the hands where it caught), `dirX`, `dirY`, and `faceX`,
  `faceY` where the face looks another way: that gives spin. A `speed` in `bat` counts
  where `swing` has none. A fourth argument, `out`, is filled with what became of the bat: `speed` along
  the swing, below 0 when it springs back, `vx`, `vy`, `hard` (m/s they met at), `kick` (N·s) and
  `share`, how much of the blow stayed in the bat: near 0 when it hit something light, near 1 for a rock.
- `bodies.dent(body, hard, nx, ny)`: the squash that a landing at `hard` m/s on something
  that looks (`nx`, `ny`) its way gives, for a blow the game deals itself; up if left out. Its speed stays.
- `bodies.weigh(body, mass, moving)`: another weight, and the radius with it, by the
  square root. Its speed stays, as if what came or went flew along. With `moving`, `{ vx, vy }`, that is the speed of what came on
  or went off, and momentum is kept: `{ vx: 0, vy: 0 }` for goo that lay still, which slows it; goo squirted out backwards drives it on.
- `bodies.crosses(body, box, out)`: whether it touched the box (`x`, `y` its
  middle, `w`, `h`) anywhere on its way in the last step, however fast.
  `bodies.strike(body, out, surface)` -> how hard: bounces it off there. `out`
  may have `vx`, `vy` and `mass` of its own: something that moves. What the game writes into `out` stays there for the next box too. Said of the box,
  `{ x, y, w, h, vx, mass }`, `crosses` writes them, and takes them off at the next box that has none.
- `bodies.split(body, { share, apart, dirX, dirY })` -> the new one, with
  `share` of the weight. `bodies.join(body, other)`: `other` goes into `body`.
  The radius goes with the square root of the weight; `size: false` leaves it.
- `bodies.meet(a, b, out)` -> how hard, 0 if they don't: two of them that touched on their way in the last step
  each get their share of the blow by weight, bounce (between the two of theirs), grip, spin and
  squash, and neither is left inside the other. `out`: `x`, `y`, `nx`, `ny` (off `a`), `hard`, `kick`. Called after every step, it lets one
  go on pushing. One that is `held` is as heavy as can be, and hits with the speed it is carried at.
- `bodies.meetAll(each, may)` -> how many met: the same for all of them, once after
  `step()`. `may(a, b)`, a second argument, is asked first about two that are near each other: what it says no to pass
  through each other, a stone over a cloth: `meetAll(null, (a, b) => a !== cloth && b !== cloth)`. `each(a, b, out)` hears of every two that met, `a` the one further left; in a heap also of those that lie on
  each other, with a small `hard`. It takes the pairs from left to right, so a
  heap can settle otherwise than with a game's own loop over them. Adding, removing, splitting or joining inside `each` ends it for that step: note them down, and do it after.
  `meet` also takes two bodies of different worlds. A game that doesn't call it pays nothing.
- While it is `held` the game may move it by `x` and `y` before each step; `at` draws it
  smoothly, and it leaves with the `vx`, `vy` it has when `held` goes false.
- `bodies.place(body, x, y, angle)`: it is there now and came from nowhere. Written into `x` and `y`, a held
  one has flown there within a step, and what it meets is hit that hard: a hand moved 1 m while the game made no steps hits at 120 m/s.
  So `place` it while nothing steps, when it is picked up and when it jumps. Where a picture has several steps, share the hand's way out over them.
  What it is put on is moved aside, not hit. Its speed stays.
- What pushes for as long as it lasts goes into `forceX` and `forceY`, or a kick at every step. The same push given in one
  kick a picture makes a heap tremble (measured: 6 times as much at two steps a picture, 13 at four), as each kick is a small blow.
- `bodies.carries(body)`: how much of its weight the air could hold now, at the best angle its lift has: 1 is all of it.
- `bodies.energy(body)`: joules. `slowed(v, by)`: `v` with `by` taken off,
  never past 0: what a brake or a tyre does.

**What to hit it with.** `HITTERS` has a few in real weights and speeds, to copy and
change: `{ ...HITTERS.bat, mass: 1.4 }`. A bat and a hammer are swung; the others are bodies, and a foot is one that goes on pushing.

| name | what | as |
|---|---|---|
| `bat` | 1 kg, 0.85 m, 33 m/s | `hit(ball, HITTERS.bat, { dirX: 1, dirY: 0.7 }, out)` |
| `hammer` | 5 kg, 0.9 m, 16 m/s | the same |
| `boot` | 3.5 kg, 20 m/s, and 1200 N of leg behind it | `add({ ...HITTERS.boot, x, y })`, `meet` at every step; take it away when the leg is stretched |
| `cannonball` | 5.4 kg, 11 cm, 300 m/s | `add({ ...HITTERS.cannonball, x, y })`, `meetAll` |
| `car` | 1200 kg, 14 m/s, its nose as round as 1.4 m | the same; `grip: 0.6` brakes it |

On 65 kg the bat gives 0.8 m/s and springs back at 19; the car gives 18 and drives on at 13.

**What flies.** For a disc, a glider, or anything whose way depends on how it lies, `lift` and `drag` take a function
`(tilt, speed, body)` in place of a number. `tilt` is how far its nose (`angle`) is above the way it goes through the air, from
-π to π; `speed` is m/s through the air. `wing(shape)` makes both, with a stall, and asks your object every time, so an upgrade
changes a number in it; `FLYERS` has a `disc` (175 g) and a `glider` (50 g) in real weights:

```js
import { createBodies, wing, FLYERS } from "./addons/fried-body.js";

const bodies = createBodies();
const disc = bodies.add({ ...FLYERS.disc, y: 1.5, vx: 20, vy: 2.8, angle: 0.19 });      // 40 m; with `whirl: 0` it tumbles down after 9
const ears = { most: 1.2, stall: 0.5, drag: 0.05, cost: 0.08 };
const flyer = bodies.add({ mass: 0.2, radius: 0.2, y: 3, vx: 9, ...wing(ears), tail: 0.4, trim: 0.15 });
bodies.step(); ears.most += 0.1;                                                        // longer ears
if (bodies.carries(flyer) > 1) { /* fast enough for the air to hold it */ }
```

- A `shape`: `most`, the lift at the best angle; `stall`, that angle, past which the air lets go; `bulge`, the angle's worth of lift it has
  lying flat; `drag` edge on; `cost`, what lift costs, times lift squared; `broad`, its drag across the air. Area is that of its circle.
- Something has to turn it. `tail` above 0 holds its nose at `trim` above its way: a glider then finds its own speed, swoops, and
  loops when it is thrown hard. The stiffer, the quicker: 4 kg with a radius of 1 m at 20 m/s comes round in 0.2 s with a `tail` of 1, in 0.08 with 10. To come round as
  quickly at any speed, set `tail` at each step to a number divided by the speed squared. Below 0 the air turns it over, and a `whirl` keeps it from that: 50 is 8 turns a second. `twist` turns it by hand,
  slowly while it whirls. For a finger that says where the nose is, write `angle` at each step and leave `tail` at 0.
- Whether a glide is one at all: `carries` over 1 for 0.12 s and it is, under 0.8 for 0.2 s and it is over. So it doesn't flicker.
- What is up as it sets out is its top until it touches something or is put somewhere with `place`, whichever way its nose looks: thrown to the left it has an `angle` near
  π. Lift from a function is towards the top, tail first too, so it can turn a loop, and what tumbles is lifted up and down by turns; a plain number always lifts up.
- Whatever a function says, in still air it gains nothing: lift only turns its way, drag only slows it, and the turning by a tail is paid for out of its
  speed. What is no number counts as the normal one. So does `body.drag += 0.1` on what `wing` made, as nothing can be added to a function: the console says so. Change its shape, `ears.drag += 0.1`. Wind does give: who finds one that goes up stays up, so let the wings tire.
- For the same path on every machine a function of your own may use plus, minus, times, divide and `Math.sqrt`, and no `Math.sin`. It is called once a step: make
  nothing in it and change nothing of the body.
- Real: the shape of the lift and its stall, drag that goes with lift squared, weights, sizes, how far a disc flies. Simplified: a real disc that is
  turned over leans to the side, out of the picture, and curves; here it tips slowly in the picture and flies straight. The air doesn't slow
  the whirl more when it is fast, the ground doesn't carry what flies low, and for the ground a wing or a disc is as round as a ball: it rolls.

`examples/glide/` has a brick, a ball, a disc and a glider to throw.

**Water, mud and sleep.** All of it is off until a game asks for it.

```js
import { createBodies } from "./addons/fried-body.js";

const mud = { tack: 6 }, pond = { water: 0, thick: 1000, flowX: 0.5 };
const bodies = createBodies({
  rest: 0.5,
  ground: { height: (x) => (x > 5 && x < 12 ? -3 : 0), surface: (x) => (x < 5 ? mud : null) },
  place: (x) => (x > 5 && x < 12 ? pond : null),
});
const crate = bodies.add({ x: 8, y: 4, radius: 0.4, mass: 134, float: 1, sides: 4, data: { id: "crate" } });
bodies.step(); bodies.meetAll();
if (crate.asleep) { /* nothing about it has changed since it fell asleep */ }
```

- **Water**, from the side: `place` says how high it stands, `water`; how thick it is, `thick` (kg/m³, 1000); how fast it goes, `flowX`, `flowY`. A body with `float: 1` comes to lie
  as deep as it is heavy, half as heavy as water half under, and stays there. A ball as heavy as water weighs 524 kg at a radius of 0.5 m, 4.2 at 0.1. The first step with
  `wet` above 0 is a splash. For waves say another `water` at each `x`. What has `sides` comes round to the nearest of them on top of the water, in a second or two. Simplified: the water is flat for one body, and doesn't move with what falls in.
- **Mud**: the surface's `tack` is added to what the body's own `stick` makes there. What comes in slower than that stays, and a kick has to be harder to get it off.
- **Sleep**: `rest` is how many seconds something has to lie still, on the ground or on something that lies, until it sleeps. `step` then leaves it out, `meet` leaves out two that both sleep,
  and awake again it is the same object. 12 that lie still take 0.0002 to 0.0003 ms a step in place of 0.003, `meetAll` included. A blow, a kick, a force, a new place or speed wakes it, and so does
  whoever moves and touches it, with the blow it would have had awake. What floats doesn't sleep.
- When the world changes under sleepers (the ground, the water, what `surface` or `place` says), call `bodies.wake()`. `bodies.wake(body)` wakes one.
- `bodies.sleep(body)` puts one to sleep now, wherever it is, in the air too: it stops there until something happens to it. Without `rest` nothing else falls asleep, and whatever
  touches it wakes it.
- Still is: not a fiftieth of its radius away from its place in that time, or 3 hundredths where it touches others, and there it may turn by up to 2 radians a second. So what creeps or
  turns more slowly is stopped. A heap that rolls about first takes its time: 15 things 14 s, 40 half a minute. Piled deep in a pit, 40 go on stirring and most stay awake.
- **Sides**: with `sides` it loses speed at every corner it goes over, turns onto its nearest side once it can't get over the next, and slides from then on. For all else it stays as round as
  before: `radius` is half a crate's width, its corners dip into the ground while it tumbles, and two crates touch as balls do. Something long lies on its long sides with `sides: 2`: a log
  drawn lying as it is, one drawn upright with `lies: 1.57`.

`examples/pond/` has mud, a pond and grass to drop things on.

**A car or cart** (`view: "top"`, `wheels: true`; from the side these do nothing, and `add` says so once): set `push`, `brake` and
`spin`, and it slides out when a turn asks more than its tyres have. Tyres,
weight and hills come to the same numbers as the rules of the taxi game it grew from.

The same start and calls give the same path at any frame rate and in any
browser: only plus, minus, times, divide and the square root are used. A body
is a plain object: `JSON` puts it away, `add` takes it back and it goes on as
it would have (`surface`, `rim: Infinity` and functions for `lift` and `drag` aside: hand those in again). A step takes 0.0003 ms for
one body and 0.011 for 36 (Node 22, a cloud machine, no phone); `meetAll` adds 0.001 for 40
that lie touching and 0.004 for 40 that fly about.

**Drawing it**: from its foot, `seen.y - radius` up, and not round its middle: it is
flattest a few pictures after it touched, when it is on its way up again. So the pancake hangs in the air, unless its
foot comes from `bodies.foot(body, alpha)`: that stays on what it landed on until it is flattest, 0.15 s at most, and
lets go over 0.1 s; a `shove`, a `hit` or a `dent` ends the wait at once. For drawing only: nothing of the body changes, and a stiff one is never held.
It lets go only while `step()` runs: a game that moves the body itself after its last step calls `place()` first, or its foot stays behind.

**Not in it**: boxes that touch each other with corners and sides, towers that bear weight, joints, ropes. A dozen round things in a heap lie
still; forty sink into each other by up to a tenth and still stir a little. A blow goes down a tight row by one or more of them a step. Every
body is round, and touches the ground straight below its middle: so make walls
boxes, and not steps in `height`, or it goes in up to its middle. A ridge
narrower than its radius can be jumped at more than 32 radii a step, but it
never ends up in the ground. Air slows its flight, and its spin only where it has a `tail`. No engine,
gears or steering. `examples/body/` is one to hit. Types are in
`addons/fried-body.d.ts`.

## fried-materials.js — optional: what things are made of, in real numbers

Reach for it whenever something has a weight, floats, breaks or carries: take the number from here and two games can't disagree about what oak weighs. Numbers only: nothing is drawn or moved, and nothing in it is 2D or 3D.

```js
import { createMaterials, MATERIALS } from "./addons/fried-materials.js";
import { createSolids } from "./addons/fried-solid.js";

const stuff = createMaterials({ driftwood: { like: "pine", density: 430 } });        // fried's table, and one of the game's own
const solids = createSolids();
solids.add({ w: 2, h: 0.2, ...stuff.part("oak") });                                  // weight, grip, bounce and what it costs to break
solids.add({ x: 5, ...stuff.ball("cast iron", 0.056), vx: 300 });
stuff.lies("oak", "sea water");                                                      // 0.69 of it is under water; over 1 it sinks
stuff.carries("oak", { long: 3, wide: 0.3, thick: 0.05 });                           // 1770 kg in its middle, then it snaps
stuff.names("wood").length;                                                          // balsa, cork, pine, cedar, oak, live oak, lignum vitae, driftwood
MATERIALS.oak.strong;                                                                // 105 MPa, in Pa
```

**How it works.** A builder's merchant's price list, with real properties in place of prices. Everybody who builds something looks there, and a game with a wood of its own pins its own line under the list.

- **There are** (`MATERIALS`, frozen): the woods `balsa`, `cork`, `pine`, `cedar`, `oak`, `live oak`, `lignum vitae`; the metals `cast iron`, `wrought iron`, `steel`, `bronze`, `lead`, `silver`, `gold`; of stone `granite`, `limestone`, `brick`, `glass`, `ice`; soft `rubber`, `canvas`; liquid `fresh water`, `sea water`, `olive oil`, `honey`, `mercury`, `air`.
- **Each has** `kind`, `density` (kg/m³), and but for the liquids `strong` (Pa, until it gives), `tough` (J/m², `fried-break`'s), `grip`, `bounce` (0 to 1, what a ball of it keeps); the woods `soaked` (kg/m³, full of water); and where something is known of it `stops` (J/m³ of hole, for round shot).
- `createMaterials(own)` -> a library. `own`: name -> everything, or only what is different: `{ like: "oak", density: 800 }`, or `{ oak: { tough: 4000 } }` for another idea of fried's. It is that library's alone. `stuff.set(name, rules)` does the same later; what was made before stays as it was. Anything else a game wants to know of a material (a colour, a price) can go in beside the numbers.
- `stuff.get(name)`, `stuff.has(name)`, `stuff.names(kind)`. A name that isn't there is an error that says which are. Wherever a name goes, a material itself goes too.
- **Into the other modules**: `stuff.part(name, { wet })` -> `density`, `grip`, `bounce`, `tough` and `stuff`, its name, for `solids.add` or one of its `shapes`. `stuff.ball(name, radius)` the same for a ball, which stays whole whatever it hits. `stuff.body(name, radius)` -> `mass`, `radius`, `bounce`, `grip` for `fried-body`.
  `createFloat({ thick: stuff.get("sea water").density })`. What `fried-blast` throws goes by its weight, and with `fried-break` by its toughness.
- **Sums**: `stuff.lies(name, liquid, wet)` how much of it is under; `stuff.carries(name, { long, wide, thick, wet })` kg in the middle of a plank held at both ends; `stuff.breaks(name, { wide, thick })` J to break one across; `stuff.pierced(name, { mass, radius, speed })` m a round shot goes in, NaN where nothing is known. `stuff.density(name, wet)`: `wet` 0 to 1, how much of the water it can hold is in it. Every wood here but cork sinks when it is soaked through.

**How to choose between `strong` and `tough`.** `strong` is how much quiet load it takes, `tough` what a blow costs. Glass is strong and not tough: it carries a cupboard, and a pebble breaks it. Cast iron snaps where wrought iron bends: cannon are of one, anchors of the other.

**Simplified**: one number for each, where real ones vary (oak from 600 to 900); wood is as strong along the grain as its table says and no weaker across it; nothing gets weaker by heat, rot or rust. A part's `bounce` is a ball's to the fourth, since a thing with corners lands on them one after the other.
`fried-break` puts the whole of a blow into cracks, so brittle things (glass, stone, cast iron) break of a smaller fall than real ones: give a gun or a statue `tough: 0` after `...part`, if it is to stay whole. `TOUGH`, `SOLID` and `SEA` keep their round numbers for games that use them.

It costs nothing while a game runs: the numbers are copied out once. Types are in `addons/fried-materials.d.ts`.

## fried-materials-facts.js — optional: where the numbers of fried-materials come from

```js
import { FACTS, SOURCES } from "./addons/fried-materials-facts.js";

const fact = FACTS.oak.density;                                                       // { how: "measured", low: 600, high: 900, from: ["gabarro", "woods"], note: "..." }
fact.from.map((id) => SOURCES[id].title);                                            // and SOURCES[id].url
```

- `FACTS[name][property]`: `how` is `"measured"`, `"worked out"` (of measured ones) or `"estimate"` (no source was found, and `note` says what it was guessed from); `low` and `high` are how far real ones lie apart, NaN where there is one figure only.
- `SOURCES[id]`: `title` and `url`.

For a page that shows them, or for whoever wants to put a better number in. A game that only plays needn't load it. Types are in `addons/fried-materials-facts.d.ts`.

## fried-solid.js — optional things with corners: they stack, slide, tip and are hit

Reach for it when things lie on each other, lean, or hit with an edge: crates, planks, a wall, a hull. What is round and
alone (a ball, a slime, a car with tyres) is better off with `fried-body`, which knows squash, air and tyres. Rules only:
the game keeps the world and draws.

```js
import { box, createSolids, measure, SOLID } from "./addons/fried-solid.js";

const solids = createSolids({ ground: { height: (x) => 0 } });
const crate = solids.add({ x: 0, y: 3, w: 1, h: 1, density: 300, data: { id: "crate" } });
const ball = solids.add({ x: -9, y: 1, radius: 0.1, density: 7200, vx: 90 });
const raft = solids.add({ x: 20, y: 1, shapes: [0, 1, 2].map((i) => ({ points: box(1, 0.2, i, 0), deep: 2 })) });

for (let i = 0; i < 120; i++) solids.step((a, b, at) => { if (at.hard > 2) { /* a thud, as loud as at.hard */ } });
const seen = solids.at(crate, 0.5);                                   // where to draw it: seen.x, seen.y, seen.angle
const corner = solids.spot(raft, 2.5, 0.1);                           // a point of the raft's own drawing, in the world
measure(raft.shapes[0]).area * SOLID.density;                         // kg for each metre of depth
```

**How it works.** Think of a doorman with three questions. Who stands near whom? All of them are kept in a row from left to right, which hardly changes
from one step to the next. Do the boxes round them touch? That throws out most of what is left. Only then are corners held against edges. What
touches pushes back like a very stiff spring with a good damper, in four small pieces of a step, and starts from what it pushed with a step ago: that is what keeps a tower still.

**Units**: metres, seconds, kilograms, newtons, radians; y up, angles and spin anticlockwise. The picture is a slice, so a thing has a
depth, `deep`, and weighs its area times `deep` times `density`.

- `createSolids({ step, slices, gravity, rest, ground, meet })`. `step` 1 / 60 s; `slices` 4, more for very heavy things on very light ones; `gravity` 9.81, and 0 for a
  world seen from above; `rest` 0.5, seconds of lying still until things sleep, 0 for never; `ground`: `height(x)`, `slope(x)` (missing: measured), `surface(x, body)` -> `{ grip, bounce, vx }`,
  multipliers, and `vx` for a belt. Without `ground` there is none. `meet`: see below.
- `solids.add({ ... })` -> the thing, a plain object. Its shape: `w` and `h`; or `radius`, a ball; or `points`, x, y, x, y, ... without an inward corner, 16 at most; or `shapes`, several of those, each with
  `density`, `deep`, `grip`, `bounce` and whatever the game wants to find on it again. `SOLID` has what is normal: 600 kg/m³ (wood), 1 m, 0.5, 0.1. With `stuff` (what `fried-materials`' `part` gives) a thing of one part keeps it, and its `tough`, on that part, for `fried-break`. A ball is as deep as a ball. `x`, `y` is the middle of its weight;
  `vx`, `vy`, `angle`, `spin`, `forceX`, `forceY` and `twist` (N and N·m while they are set), `pull` (gravity times this), `held` (carried by the game: move `x` and `y` before a step), `data`.
- What it says: `mass`, `turns` (how hard it is to turn, kg·m²), `radius` (to its furthest corner), `x0`, `y0`, `x1`, `y1` (the box round it), `asleep`, `on` (it touched something), `landed` (m/s it was hit with).
- `solids.step(each)`: `each(a, b, at)` hears of every two that begin to touch: `at.x`, `at.y`, `at.nx`, `at.ny` (from `a` to `b`), `at.hard` (m/s), `at.kick` (N·s), `at.energy` (J), `at.partA`, `at.partB`. `a` is null where it is the ground.
- `solids.meet = (a, b, at) => ...` is asked just before two touch for the first time: false, and they pass through each other until they are apart. `fried-break` has one ready.
- `solids.part(body, pieces)` -> the things it is now, the biggest first and still the same object. Each goes on as its place in the whole did; not while a step runs. `solids.remove(body)`, `solids.list`.
- `solids.shove(body, jx, jy, x, y)`: a kick in N·s, at a point of the world or through its middle. `solids.place(body, x, y, angle)`: it is there now and came from nowhere.
- `solids.pick(x, y)` -> what is there. `solids.ray(x0, y0, x1, y1, out)` -> the first thing on the way, with `x`, `y`, `nx`, `ny`, `far`, `part` in `out`. `solids.spot(body, x, y)` and `solids.back(body, x, y)`: from its own drawing to the world and back.
- For blasts: `solids.shields(x0, y0, x1, y1, body)` -> 1 where nothing stands between, else 0; `solids.facing(body, x, y)` -> m² it turns to a point.
- `solids.wake()` after the ground has changed, `solids.wake(body)` for one. A touch, a shove, a force, a new place or speed wakes by itself, and the whole heap with it.
- `box(w, h, x, y)` -> the points of a box. `measure(shape)` -> `area`, `x`, `y`, `turns`.

What flies further in a step than it is big is looked for along its way, so a cannonball at 300 m/s doesn't jump a plank. Crates slide over the seams of a deck without catching on them: an edge that lies against a neighbour is never touched.
The same calls give the same path in any browser. `JSON` puts a thing away and `add` takes it back.

**What it costs** (Node 22, a cloud machine, no phone), ms a step of 1 / 60 s: 12 things in a heap 0.02, 50 0.11, 200 0.63; asleep 0.001, 0.005 and 0.02.

**Simplified**: nothing bends; air does nothing (`fried-body` has that); the ground is asked under the corners of a thing, so a sharp peak can poke into the middle of a long plank: make peaks things that are `held`. A thing seen from above
(`gravity: 0`) meets and turns as it should, and nothing rubs on the ground under it yet. In 3D all of it needs another solver: a corner then has three ways to go, and a thing three ways to turn. Types are in `addons/fried-solid.d.ts`.

## fried-break.js — optional breaking: things come apart where they are hit

Reach for it when a blow should leave something in pieces: a hull, a wall, a crate. Rules only, and repeatable: the same seed and the same blows break it the same way.

```js
import { createBreaks, cut, TOUGH } from "./addons/fried-break.js";
import { box, createSolids } from "./addons/fried-solid.js";

const solids = createSolids({ ground: { height: () => 0 } }), breaks = createBreaks(solids, { seed: 7 });
const bricks = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) bricks.push({ points: box(0.5, 0.25, x * 0.5, y * 0.25), density: 2000, deep: 0.3, tough: TOUGH.stone });
const wall = solids.add({ y: 0.75, shapes: bricks });
solids.meet = breaks.meet;                                            // what flies into it breaks it
solids.add({ x: -5, y: 1, radius: 0.1, density: 7200, vx: 40 });
for (let i = 0; i < 60; i++) { solids.step(); breaks.step((pieces, at) => { /* a crash, as loud as at.hard */ }); }
const now = breaks.hit(wall, { x: wall.x, y: wall.y, kick: 900 });    // or a blow of the game's own: null if it held
cut(box(2, 1), 0, 0, 0.3, 1).length;                                  // a shape in two
```

**How it works.** A bar of chocolate breaks at its grooves. A thing here is made of parts, and the grooves are the seams where two parts lie against each other. Tearing costs work, so many joules for every square metre torn open, and a blow brings so much work and no more.
The nearest crack is offered all of it, those further off less and less of what is left. A crack that gets what it costs goes right through; one that gets a tenth of it or more has begun, and the next blow finds it there. What no longer hangs together is a thing of its own, with its own weight, and floats or sinks by itself.

- `createBreaks(world, { seed, hole, shards, crumb, reach })`. `world`: what `createSolids` gives. `reach` 0.5: how far a blow spreads, m. `shards` 4: the most pieces a part that is hit through breaks into, and `crumb` 0.003: smaller than so many m² they are gone. `hole` 0.3: how far into the picture a shot goes, for the water.
- **Toughness**: `tough` on a part says what it costs, J/m², and only parts that have it break. `TOUGH`: `glass` 10, `ice` 5, `stone` 120, `wood` 8000, `iron` 150000, real ones, roundly. For a game that wants more splinters, take less. No two seams are quite as good: a third more or less, by the seed.
- `breaks.hit(body, { x, y, kick, energy, reach })` -> null, or the things it is now, the biggest first and still the same object, so a game's `ship` stays its ship. `kick` in N·s (it does kick² / (2 × mass) of work), or `energy` in J. They keep the speed they had: a push is the game's to give. Not while `solids.step()` runs.
- `solids.meet = breaks.meet` and `breaks.step(each)` after every step: what is hit hard enough comes apart, and what hit it goes on through the hole with the work that is left. Half of its push goes into the splinters. `each(pieces, at)` hears of it. A game with a `meet` of its own calls this one in it.
- `breaks.frame(body)` finds the seams, and the gaps in its `rooms`, before the first blow does: for a hull without a deck. `breaks.worn(body)` -> 0 to 1, how cracked it is. `breaks.spent`: J that the last blow used up.
- **Rooms**, `rooms` (see `fried-float`), go with the piece that has most of their walls. A wall that was shot away leaves a gap `hole` metres deep, one that tore off along its seams leaves the whole side open, and a wall between two rooms lets one run into the other.
- `cut(points, x, y, dx, dy)` -> the shape in two, along that line.

**With a blast** (`fried-blast`): in its `onReach(hit)` call `breaks.hit(hit.body, { x: hit.x, y: hit.y, energy: hit.energy, reach: 1.5 })` and don't return false. Take `energy`, not `kick`: the planks that caught it get all the work, and a kick on the whole of a heavy ship is little. The pieces are in the world then, and the blast pushes each by its size. A wooden ship of 24 t stays whole at a `power` of 600 and of 2000, gets holes at 6000 from a metre or so off, and breaks up at 12000 under her keel.

**Simplified**: a thing at rest never breaks under its own weight, however long and thin, so a ship doesn't break her back on a rock unless she hits it; cracks run along seams and across the part that was hit, and not through the middle of a part next to it; nothing bends or dents.

**What it costs** (Node 22, a cloud machine, no phone): nothing until a blow falls. The seams once 0.06 ms for 12 parts, 0.8 for 48, 1.9 for 200; a blow that breaks it 0.3, 0.7 and 3.4. Types are in `addons/fried-break.d.ts`.

## fried-float.js — optional buoyancy: what the water does to things, and to a hull with a hole in it

Reach for it when things have to float, drift, tilt with their load, fill and sink. Rules only: `fried-fluid` draws water,
this says what it does to what lies in it. It works on `fried-solid`'s things and on any object with the same few fields.

```js
import { createFloat, SEA } from "./addons/fried-float.js";

const sea = createFloat({ level: (x) => 0.2 * Math.sin(x), flow: (x, y, out) => { out.x = 0.5; out.y = 0; } }), dt = 1 / 60;
// A box of wood, 4 m long, 1 m high and hollow, that weighs 1200 kg: with fried-solid `solids.add` makes one, here it is made by hand.
const plank = (x0, y0, x1, y1) => ({ points: [x0, y0, x1, y0, x1, y1, x0, y1], deep: 2 });
const hull = { x: 0, y: 1, angle: 0, vx: 0, vy: 0, spin: 0, mass: 1200, turns: 2400, cx: 0, cy: 0.3, shapes: [plank(-2, 0, 2, 0.2), plank(-2, 0.2, -1.8, 1), plank(1.8, 0.2, 2, 1)], rooms: [{ ...plank(-1.8, 0.2, 1.8, 1), water: 0, gaps: [] }] };
sea.hole(hull.rooms[0], 1, 0.2, 0.3);                                  // 0.3 m wide, in her bottom
for (let i = 0; i < 600; i++) {
  sea.push([hull], dt);                                                // with fried-solid: sea.push(solids.list, solids.stepTime); solids.step();
  if (!hull.borne) hull.vy -= SEA.gravity * dt; hull.borne = false;
  hull.x += hull.vx * dt; hull.y += hull.vy * dt; hull.angle += hull.spin * dt;
}
hull.inside;                                                          // kg of water in her
```

**How it works.** A bath that is full to the brim runs over when you get in, by as much as you are big. Water pushes up with the weight of what ran over, and that is all there is to it: a thing goes down until what it
pushes aside weighs as much as it does. So each part is cut off at the waterline, and what lies under it is pushed up at its own middle: that is why a hull tilts with its load, a plank lies flat, and a square beam half as heavy as water lies on its corner (real ones do).
A hull is mostly air, so it pushes aside much more than it weighs. Let the sea into that air and it no longer does.

- `createFloat({ level, flow, ... })`. `level`: how high the water stands, a number or a function of x, so waves are yours to choose (two sines, a tide, or `fried-swell`: `(x) => 5 * swell.height(x * 4)` at four characters a metre). `flow(x, y, out)`: how it goes, m/s (`fried-current`'s `at`). All can be changed at any time.
- `SEA` has the other settings and what is normal: `thick` 1000 kg/m³ (1025 for the sea, 1400 for honey), `gravity`, `front` 1 and `back` 0.3 (what a face that goes through the water costs, before it and behind it), `skin` 0.02 (along it), `ripple` 0.25 (what bobs sends waves out and comes to rest),
  `along` 0.5 (water that has to move with it), `leak` 0.6 (how much of the water that could come in by a hole does).
- `sea.push(solids.list, dt)` before every step. What sleeps is left out: after the water has risen call `solids.wake()`. Afterwards each thing has `wet` (0 to 1) and `wasWet` (a splash: the first step over 0), and `inside`, kg of water in its rooms.
- **Rooms**: `rooms` on a thing are its hollow places: `{ points, deep, water, gaps }`, `water` in m³, which a pump may take out. `gaps` are where there is no wall: `{ x0, y0, x1, y1, deep, to }` in the thing's own coordinates; `to` is the number of the room behind it, or the sea.
  Water comes in as fast as the height of the sea over the hole sends it, runs level in there however the hull lies, and weighs where it is. `fried-break` finds the gaps of a broken hull by itself.
- `sea.hole(room, x, y, long, deep)` -> a gap, there. `sea.air(body)` -> m³ of air left. `sea.at(x)` -> how high the water stands. `sea.lies(density)` -> how much of such a thing is under water; over 1 it goes down.

**Without `fried-solid`** a thing needs `x`, `y`, `angle`, `vx`, `vy`, `spin`, `mass`, `turns`, `cx`, `cy` (the middle of its weight in its own coordinates) and `shapes` with `points` and `deep`. Where `borne` is true after `push`, its weight is in its speed already: add no gravity in that step, and set it to false.

**What is real**: what floats lies within a millimetre of where the sum says, and water comes in by a hole as in the school book (Torricelli, times `leak`). **Simplified**: the sea doesn't feel the ship, so no wake; air never stays caught in a room, so a diving bell fills; water in a room is always level and never sloshes;
the faces of the parts are all there is, so a hull that isn't smooth in the picture isn't smooth in the water either. From above a ship is always in the water: give her a drag of her own there. 3D would need the same cuts through a solid, by a plane in place of a line.

**What it costs** (Node 22, a cloud machine, no phone): 0.005 ms a step for 12 things in waves, 0.02 for 50, 0.08 for 200. Types are in `addons/fried-float.d.ts`.

## fried-sea.js — optional: a sea in three dimensions, one sum that everything asks

Reach for it when something sails, swims or splashes in an open sea seen in 3D. Think of a tablecloth that one hand shakes: whoever puts a cup on it and
whoever paints it look at the same cloth. Here the picture, the hull, the shot and the swimmer all ask one function how high the water stands, so nothing rides a wave
that isn't there. Rules only; `fried-sea-mesh` draws it.

```js
import { blown, createSea, waveSpeed } from "./addons/fried-sea.js";
import { createFloat } from "./addons/fried-float.js";
import { MATERIALS } from "./addons/fried-materials.js";

const sea = createSea({ ...blown(9, { toward: 30 }), water: MATERIALS["sea water"] });   // what 9 m/s of wind makes, running 30 degrees off x
for (let i = 0; i < 60; i++) sea.step(1 / 60);
const high = sea.level(12, -40), rising = sea.up(12, -40);                               // m, and m/s
const spot = sea.at(12, -40), drift = sea.moves(12, high - 2, -40);                      // which way it faces and if it foams; how the water goes two metres down
sea.set(blown(20), 30);                                                                  // it blows up, over half a minute
createFloat(sea.slice(0)).at(12);                                                        // fried-float, which is seen from the side, rides the same sea
waveSpeed(24);                                                                           // 6.1 m/s
const bay = createSea({ waves: [{ long: 24, high: 0.8, toward: 15 }, { long: 9, high: 0.2, toward: 60 }], depth: 6, tide: 0.5 });
const ground = (x, z) => Math.max(-15, (x - 80) * 0.06);                                 // a beach, as the game has it: metres, under 0 it is the bed of the sea
const shore = createSea({ ...blown(9), coast: { bed: ground, from: [-300, -300], to: [300, 300] } });
shore.deep(40, 0);                                                                       // 2.4 m of water there; below 0 it is land
```

Metres, seconds, y up. `toward` is degrees on the ground: 0 is where x grows, 90 where z grows.

- `createSea({ waves, white, tide, depth, gravity, sharp, water, flow, coast })`. `waves`: up to 32 of `{ long, high, toward, at }`, metres from crest to crest and from trough to crest, `at` 0 to 1 how far on it starts. `white`: the share of foam.
  `tide` 0: how high it stands without waves. `depth` Infinity: metres to the ground. `gravity` 9.81. `sharp` 1: crests sharper than troughs, as they are; 0 for plain sines. `water`: a material of `fried-materials`, or `{ density }`. `flow(x, z, out)`: a current, `fried-current`'s `at` seen from above.
- `blown(wind, { toward, fetch, many, spread, depth, gravity })` -> `{ waves, white }`: the sea that so many m/s of wind make. `fetch` 300,000: metres of open water it has blown over; 2,000 for a lake. `many` 8: how many waves; 5 are enough on a slow phone. `spread` 30: degrees to either side of the wind.
- `sea.level(x, z, fine)`: how high it stands. With `x` alone it is what `fried-float` asks for. `sea.up(x, z)`: how fast it rises. `sea.at(x, z, out)`: `y`, `up`, `nx`, `ny`, `nz`, `white` in one go.
- `sea.line(x, z, dx, dz, many, y, fine, foam, deep)`: the heights of a row of spots, in a quarter of the time for each (and into `deep`, a list, what `sea.deep` says of each). For a hull with hundreds of points, and for the drawing. For a picture say `[x, z]`, the way to the next row, in place of `fine`: a wave that turns too far from one spot to the next
  would come out as another one, longer and false, as two fences do that are seen through each other, and is left out. `foam`: a list that gets numbers above 0 where it is white.
- The last thing `level`, `up`, `at` and `line` take is `fine`, metres: leave out the waves shorter than this, gently from twice that on. A long ship hardly feels the ripples, and `sea.level(x, z, 5)` is quicker. Whatever is small and near should ride them all.
- `sea.moves(x, y, z, out)`: how the water itself goes, m/s, at any depth: in circles under the waves, smaller the deeper, and with the current. It is what drag is measured against, and it carries flotsam slowly the way the waves run.
- `sea.step(dt)`. `sea.time` can be set as well: the sea of any moment, at once. Two players with the same waves and the same `time` have the same sea, to the last digit: it uses no browser's sine.
- `sea.set(next, seconds)` changes any option. With `seconds` the old waves go and the new ones come little by little, and nothing jumps, also when a slider is dragged.
- `sea.slice(z)`: for `createFloat`. Also: `sea.waves` (with the `speed` of each), `sea.high` (the mean of the highest third, as sailors say it), `sea.most` (it never stands further from the tide), `sea.tide`, `sea.depth`, `sea.gravity`, `sea.sharp`, `sea.white`, `sea.thick` (kg/m³), `sea.changing`, `sea.version`.
- `waveSpeed(long, { depth, gravity })`: m/s.
- `createGusts({ toward, speed, size, share })` -> `at(x, z, time)`, 0 to 1: where the wind is stronger for a while. `fried-sea-mesh` draws them as broad dark patches, and a game's sails can ask the same. `size` 70 metres across, `speed` 8 m/s, `share` 0.3 of the sea; `share` can be changed at any time, 0 for none. `line(x, z, dx, dz, many, out, time)`: the same for a row of spots.

**Off a coast.** `coast: { bed, from, to, cells }`: `bed(x, z)` is one question that the game answers, how high the ground is there, and nothing else has to be said: a harbour of its own, `fried-terrain`'s heights or a map of `fried-world`, where it is `(x, z) => world.floor(x, -z)`.
`from` and `to`: two corners `[x, z]` of the place to ask it for; past them it goes on as it is at the edge. `cells` 96: into how many squares the longer side is cut, so 600 m are asked every 6 m; a bar or a pier narrower than two of them gets lost. `null` takes it away. Then, in the picture and under a hull alike:
- a wave slows down in the shallows, gets shorter and higher, and turns towards the beach; its beat stays. Where it is higher than six tenths of the depth it breaks: it gets no higher, it is white, and what broke on a bar is gone behind it.
- there are no waves on land, and behind an island it is calmer; they come round its corners a little, and far behind it they are back.
- `sea.deep(x, z)`: metres of water without waves, below 0 on land. On land `level` says the `tide`, which is below the ground: ask `deep` whether there is water at all. `sea.moves` follows the bed too, so flotsam is washed up on the beach.
- Another `tide`, other waves or another `coast` have it worked out again, at once, and the sea may stand a little differently the next moment: let a tide rise in steps of a few centimetres, minutes apart. A wind that rises keeps the waves it has, and only the new ones are worked out.

**What is real**: long waves run faster than short ones, and all of them slower over shallow ground; a wave steeper than one in seven falls over, so there are none; the waves of a wind are as high as was measured in the North Sea (JONSWAP), within a quarter of the Beaufort table from 3 to 31 m/s; 1% of it is white at 10 m/s, 9% at 19.
Off a coast: the beat, length, height (Green's law) and turning (Snell's law) of a wave are within 4 in a hundred and 2.5 degrees of the sums for a plain beach, and at the edge of a shadow two thirds of its height are left, as for a real sea.
**What is simplified**: waves pass through each other; no crest tips over, no wake, and nothing that falls in makes rings. A hull pushes no water aside for the next one. Without a coast they go round nothing. With one, they don't run up the beach and back, nothing is thrown back by a wall, each runs one way over the place and none turns round, and they drive no current along the shore: a tide in a channel is for `flow`.

**What it costs** (Node 22, a cloud machine, no phone): with 8 waves `level` 0.00014 ms, `up` 0.0002, `at` 0.0004, `moves` 0.0007, `line` 0.00004 a spot; with 5 a third less. So 1000 heights in a row take 0.04 ms.
Off a coast `level` 0.0004, `up` 0.0005, `at` 0.0006, `moves` 0.0018, `line` 0.0002 a spot; to work it out takes 70 to 90 ms the first time, when the game loads, and about 10 for a new tide (on a phone 65 to 130, so not in every picture; on an open sea it costs nothing), and it keeps about 5 MB at 130 `cells`. An open sea costs what it did. Types are in `addons/fried-sea.d.ts`.

## fried-sea-mesh.js — optional: draws a fried-sea, for fried-mesh and fried-card

A cloth of triangles over the water that the picture shows, each about six characters wide: small near the eye, large far off, from low over the water, from straight above and through a spyglass. Its corners are asked of the sea itself, and its colours and its foam are cut along the heights where they change,
so that no square or diamond of the cloth shows. Waves too small for the characters at a spot are left out there, in the picture only: what floats rides them all.
It is a handful of ordinary models, so light, looks, reflections and the graphics card take it like any other. It stands beside `fried.flow`, since it needs `fried-march`.

```js
import { createGrid } from "./addons/fried-grid.js";
import { sceneLight } from "./addons/fried-light.js";
import { createMeshRenderer } from "./addons/fried-mesh.js";
import { blown, createSea } from "./addons/fried-sea.js";
import { createSeaMesh } from "./addons/fried-sea-mesh.js";

const sea = createSea(blown(9)), grid = createGrid(90, 40), renderer = createMeshRenderer(), ships = [];
const cloth = createSeaMesh(sea, { colors: [0x14677f, 0x1b7f97, 0x2497ab, 0x4db9bf], foam: 0xe9fbff });
const camera = { pos: [0, 4, 14], look: [0, 0, 0], fov: 50 };
// each picture
cloth.draw(camera, { cols: grid.cols, rows: grid.rows, aspect: 2 });
renderer.render(grid.clear(), { camera, meshes: [...cloth.meshes, ...ships], ...sceneLight(10) }, { aspect: 2 });
```

- `createSeaMesh(sea, { colors, foam, grain, near, far, span, relief, skip, shallows, clear, under, gusts, dark, id, ... })`. `colors`: from the troughs to the crests, as many as you like. `foam`: null for none. `grain`: how many characters wide each piece is; by itself 6, and in a picture wider than 192 characters a 32nd of it, off a coast 4 or a 40th; 4 is finer, 12 quicker. `near` 0.4: metres, no corners closer together than this. `far` 4000: up to where there are waves at most.
  `span`: metres from the first colour to the last; by itself as high as the sea goes. `relief` 2: how much steeper than they are the waves take the light, since characters can't show a real sea's glitter; 1 is as they are. `skip(x, z)`: true where no water is to be drawn, inside an open hull. What else you say (`reflect`, `ripple`, `ramp`, `shadow`) goes to its models.
- `cloth.draw(camera, { cols, rows, aspect, time })` before each picture -> false if nothing has changed. Only what the eye sees is worked out, so a second eye takes a cloth of its own. `time`: another moment than `sea.time`, in between two steps for a smooth picture or held back for one in steps: the sea itself stays as it is.
- `cloth.meshes`: always the same list. `cloth.triangles`. `cloth.skip`, `cloth.span`, `cloth.relief`, `cloth.grain`, `cloth.near` and `cloth.far` can be changed at any time.
- **Off a coast** (the sea's `coast`) the water ends at the land by itself. `shallows`: colours from the waterline out, as many steps as you like (more are smoother), for a bed that shines through down to `clear` metres (12); the edges of the steps follow the ground. None: the same colour everywhere.
  `under` 0.5: so far, in metres of height, it goes on under the land, and no gap shows beside a ground that is drawn a little differently; 0 ends it at the waterline, for a game that draws no ground. The ground itself is the game's to draw, from the same function.
- **Gusts**: `gusts` is `createGusts()` of `fried-sea`, or anything with an `at(x, z, time)` from 0 to 1, and `dark` 0.22: how much darker. They work on an open sea too. They move with `time`, so who holds the sea still for less motion holds them as well.
- From far up small waves are gone and large ones stay: a light wind seen from 160 m is flat, a gale isn't.
- For the 8-bit look lay it fifteen times a second, and for smooth in every picture.

**What it costs** (Node 22, a cloud machine, no phone), ms: about 0.2 a picture of 72 x 50 characters, 0.3 in a storm seen from low down; 0.5 to 0.7 for 320 x 90; from straight above the same. Fewer colours, fewer waves or a larger `grain` cost less.
Off a coast 0.3 for 72 x 50, 1 for 120 x 124 and 0.55 for 400 x 113, all from above, and a fifth more with gusts; `grain: 6` halves the first two. Drawing those characters is `fried-mesh`'s work, about 1 and 7. `examples/sea/` has a raft, casks, ice and a cannon on it, an island, a beach and a bar to put in, the wind from calm to hurricane, and a button that
measures it on the screen it is open on; `node examples/sea/build.mjs` makes it one HTML file. Types are in `addons/fried-sea-mesh.d.ts`.

## fried-hulls.js — optional: ships of planks in three dimensions, which float, flood, break and sink

Reach for it when a thing in 3D is made of parts and should behave so: a ship, a raft, a wharf, a wall, and the pieces of all of them. Think of a model ship glued together from matchsticks and set in a bath: knock one out low in her side and the water
comes in there, break enough of them and she comes apart where you broke her. Nobody tells her to heel, to fill or to capsize; it comes out of what she is made of. Rules only, no picture: `fried-hulls-mesh` draws it, `fried-shipyard` makes a ship from a list, `fried-shot` fires at her. For things seen from the side there are `fried-solid`, `fried-float` and `fried-break`.

```js
import { blown, createSea } from "./addons/fried-sea.js";
import { createHulls, FEELS, HULLS, matter, rehearse } from "./addons/fried-hulls.js";
import { readShip } from "./addons/fried-shipyard.js";

const raft = readShip({ name: "raft", parts: [0, 1, 2, 3].map((k) => ({ name: `log ${k}`, stuff: "pine", beam: [[0, 0, k * 0.5], [5, 0, k * 0.5]], wide: 0.5, high: 0.5 })) });
const sea = createSea(blown(8)), hulls = createHulls({ sea, ground: -18 });   // the sea is the game's to step
rehearse(raft, { sea, times: 1 });                                             // while the game is loading
const ship = hulls.launch(raft, { x: 4, z: 0, toward: 30 });
for (let i = 0; i < 60; i++) { sea.step(1 / 60); hulls.step(); }               // in every step
const crate = hulls.add({ stuff: "oak", at: [0, 4, 0], half: [0.4, 0.4, 0.4] });
const bow = hulls.spot(ship, 5, 0.3, 0.75);                                    // a place on her, in the world
hulls.blast(bow.x, bow.y, bow.z, { powder: 10 });                              // kg of black powder
hulls.step();
for (const e of hulls.events) console.log(e.what, e.x, e.y, e.z);              // for the eye and the ear
hulls.events.length = 0;
hulls.set(FEELS.arcade);                                                       // or { haste: 4 }
```

Metres, seconds, kilograms, y up. `toward` is degrees on the ground: 0 along x, 90 along z.

- `createHulls({ sea, ground, step, rounds, most, batch, seed, stuff, bodies, parts, feel })`. `sea`: what `createSea` gives, or null for dry land. `ground` null: how high the ground or the sea bed is, a number or `(x, z) => y`. `step` 1/60: seconds. `rounds` 6: how often what touches is settled.
  `most` 70: no more loose pieces than this; what lies on the bottom goes first, then the smallest and oldest. `batch` 48: no more parts of a blast than this in one step. `stuff`: a game's own `createMaterials()`. `bodies` 160, `parts` 4096: room for so many.
- `hulls.launch(plan, { x, y, z, toward, v })` -> a ship, or null when there is no room. She is laid on the water as deep as she floats, and goes with it unless `v` says otherwise. A list with `fixed` parts stands where its own y = 0 is at `y`.
  `ship.inside`: kg of water in her. `ship.hull`: the body that is most of her, -1 when nothing of her holds air. `ship.strain`: how near she is to breaking her back, 1 is there. `ship.holes`, `ship.rooms`, `ship.plan`.
- `hulls.add({ stuff, at, half, axes, mass, v, w, color })` -> a body: one loose thing. `hulls.drop(body)` takes one away.
- `hulls.step()`: one step. The game steps its sea and its shots itself.
- `hulls.blast(x, y, z, { powder, energy, gas, speed, reach })`: its front goes outwards at `speed` 340 m/s, and each part takes the share of it that its face catches. First what breaks in a step breaks, then each part is pushed as what it hangs on by then: a plank that came off flies, one that held shoves the ship.
- `hulls.hurt(part, x, y, z, dx, dy, dz, energy)`: a blow in J, for a ram or an axe: it wears the part and the seams about it. `hulls.hole(part, x, y, z, area)`: a hole in her side, m². `hulls.kick(body, jx, jy, jz, x, y, z)`: N·s.
- `hulls.meet(x, y, z, dx, dy, dz)` -> the first part on that way, `{ part, body, share, past, thick }`, or null: for a ball, a tap on the picture, the eye's line of sight. It is the same object every time.
- `hulls.tie(a, from, b, to, { long, strong, hinge })`: a rope between places on two parts, -1 for the world: a mooring, a tow, a stay. It parts when it is pulled harder than `strong` N for long enough. `hinge: true`: a joint. `hulls.untie(tie)`.
- `hulls.spot(ship, x, y, z)`: a place in her own frame, in the world; `hulls.back` the other way; `hulls.placeOf(body, x, y, z, out)` for any body. `hulls.partOf(ship, i)`: the part that was number `i` of her list, -1 when it is gone.
- `hulls.pump(ship, kg)`, `hulls.mend(ship)` (holes stopped, pumped dry; what is gone stays gone), `hulls.shed(parts)` (off for good, as with an axe).
- `hulls.dry(x, z)`: is that inside a hull that is dry there? `createSeaMesh(sea, { skip: hulls.dry })`, and no sea is seen in an open hold.
- `hulls.set(feel)`, at any time: `haste` how many times faster water runs, `tough` how much more everything bears, `fling` how much further a blast throws, `hinge` a seam holds like a hinge once this much of it is left (0: it snaps), `ram` how much a bump damages. `FEELS.real` is as life is, a shot ship takes a quarter of an hour to go; `FEELS.arcade` as in a film, half a minute.
- `hulls.events`, which the game empties: `fire`, `hit`, `smash` (beaten to bits), `snap` (a spar goes through), `torn` (a large piece comes off), `back` (she breaks her back), `parted` (a hinge gives), `rope`, `bump`, `blast`, `splash`, `dust`. Each has `x`, `y`, `z`.
- `rehearse(plan, { times, ...options })`: a battle nobody sees, 0.2 s, for while the game is loading. A browser runs code slowly the first few times, and the first blast of a game would stutter.
- `matter(name, stuff)`: what the sums use of a stuff in `fried-materials`. `HULLS`: what holds for all ships, and which of it was tuned.
- For who draws or plays with the numbers, by body: `hulls.on`, `pos`, `quat` (x, y, z, w), `vel`, `spin`, `rot`, `wet`, `parts`; by part: `hulls.of`, `half`, `mark`, `made`, `hp`, and `at`, `ax`, `box`, which are fresh after `hulls.spread(body)`.

**How it goes.** A body is what moves as one: a whole ship of two hundred parts is one until something breaks, and costs as one. Seams hold part to part, each worth so many joules. What hangs together by nothing any more is a body of its own; what hangs by a few fibres swings on a hinge, so a mast goes over the side before it parts and a broken ship folds first.
Her hollow is cut into cells, and each pushes up by what of it lies under the waves, less the water in it; water comes in by every hole, by its depth, and lies level in each room however she leans.

**What is real**: weights, buoyancy, water through a hole (Torricelli, times 0.6), how deep shot goes into oak, what wood bears. A hull floats within a few centimetres of her sum. **Tuned**, without a source: how much of powder's work breaks things, how strong seams and a built hull are, so that whole ships carry any sea and shot ones sink in the time real ones did.
**Simplified**: the sea doesn't feel her, so no wake, and two hulls don't pull at each other; water in a room never sloshes; seams don't leak before they part; there is no wind on sails, that is the game's, with `hulls.kick`. Left alone she turns her side to the waves, as real ones do, and drifts with them.

**What it costs** (Node 22, a cloud machine, no phone), ms a step: a ship of 195 parts 0.02, 3 ships 0.1, 12 ships 0.4; six under fire 0.3, 1 for one step in twenty; 70 loose pieces in the water 0.2, 140 0.6; what lies still on land sleeps and costs nothing. A blast of 45 kg in a ship 2.5 in its worst step, 360 kg 4 to 8 after `rehearse`, and up to 16 without it. A smaller `batch` makes that shorter, and the blast a few hundredths of a second longer.
`examples/hulls/` has a ketch to fire at, blow up and moor to a wharf, and a button that measures it on the screen it is open on; `node examples/hulls/build.mjs` makes it one HTML file. Types are in `addons/fried-hulls.d.ts`.

## fried-shipyard.js — optional: a ship as a list of parts, for fried-hulls

A ship is data: a list of planks, beams and boxes, each of a stuff. What she weighs, what holds to what, her hollow, her rooms, where the sea could get in, how deep she lies, all of it is worked out from the list, as a cook's shopping list says what the cake will weigh. So a builder in a game edits the list, and a level can keep it as JSON.

```js
import { bothSides, checkShip, readShip, shapeOf, YARD } from "./addons/fried-shipyard.js";

const skiff = { name: "skiff", format: 1, parts: [
  { name: "keel", role: "keel", stuff: "oak", beam: [[0, 0, 0], [4, 0, 0]], wide: 0.12, high: 0.16 },
  { name: "starboard bottom", role: "skin", stuff: "pine", mirror: true, panel: [[0, 0, 0], [4, 0, 0], [4, 0.1, 0.8], [0, 0.1, 0.8]], thick: 0.04 },
  { name: "starboard side", role: "skin", stuff: "pine", mirror: true, panel: [[0, 0.1, 0.8], [4, 0.1, 0.8], [4, 0.8, 0.9], [0, 0.8, 0.9]], thick: 0.04 },
  { name: "stern", role: "skin", stuff: "pine", panel: [[0, 0, -0.8], [0, 0, 0.8], [0, 0.8, 0.9], [0, 0.8, -0.9]], thick: 0.04 },
  { name: "bow", role: "skin", stuff: "pine", panel: [[4, 0, -0.8], [4, 0, 0.8], [4, 0.8, 0.9], [4, 0.8, -0.9]], thick: 0.04 },
  { name: "starboard deck", role: "deck", stuff: "pine", mirror: true, panel: [[0, 0.8, 0], [4, 0.8, 0], [4, 0.8, 0.9], [0, 0.8, 0.9]], thick: 0.03 },
] };
for (const fault of checkShip(skiff)) console.log(fault.says);   // nothing: she is sound
const plan = readShip(skiff);                                   // once; then hulls.launch(plan) as often as you like
console.log(plan.mass, plan.floats, plan.sinks);                // kg; how far up from y = 0 the water stands on her; false
checkShip({ ...skiff, parts: skiff.parts.filter((p) => p.name !== "bow") })[0].says;   // She is open to the sea at the bow, ...
bothSides(skiff.parts).length;                                  // 9
shapeOf(skiff.parts[0]).half;                                   // as a box: half its size each way
```

Her own frame: metres, x from stern to bow, y up, z to starboard.

- A part is `{ name, group, role, stuff }` and one shape. `panel`: four corners on the outside, round about, with `thick`, and `fill`, how much of that thickness is wood where frames have gaps between them. `beam`: two ends, `wide`, `high`, and `tip`, how wide it is at the far end. `block`: its middle, and `size` along x, up and across.
- A part's `role`: "skin" keeps the sea out, "deck" closes her above, "wall" stands between two rooms, "keel" holds her together. Anything else ("mast", "sail", "load", "rail", "crew") she only carries. Without a skin and a deck there is no hollow: a raft floats by its wood alone.
- `mirror: true`: the same again on the other side, with "port" and "starboard" changing places in its name. `mass` and `bulk`: kg and m³ where it isn't a plain box of its stuff. `held`: J to get it loose. `lean`: it breaks loose when her mast points less than this upwards, as guns did. `drifts`: it floats out of a flooded hold. `light`: nothing bumps into it. `thin`: shot flies by. `fixed`: it stands on the ground. `color`.
- A list can have `hatches` (`{ at, area }`, always open), `ropes` (`{ from, to, strong, long }`), `long`, `sections` (one for each 2 m otherwise) and `seep`.
- `readShip(list, { stuff })` -> the plan. It throws, in words, at the first part that can't be one. 50 ms for 195 parts, once.
- `checkShip(list, { stuff })` -> `[{ says, part, at }]`, empty for a sound ship. In plain words, for a builder in a game: a part of nothing known, one that touches nothing, where she is open to the sea, a hatch or a deck under water, more weight than she carries, a top so heavy that she falls over. 130 ms for 195 parts: when somebody stops dragging, not in every picture.
- `bothSides(parts)`: the list with both sides written out; `part` in a fault, `mark` in `fried-hulls` and `hulls.partOf` are places in it. `shapeOf(part)`: a part as a box with its corners. `YARD`: how strong a seam and a built hull are, tuned.

Two parts hold to each other where they come within 6 cm, and a seam is as strong as it is long. Types are in `addons/fried-shipyard.d.ts`.

## fried-shot.js — optional: round shot, for fried-hulls

A ball in flight and what it does when it gets there. It is slowed by the air, drops, skips off the water when it comes in flat, and goes through what it can, paying for each plank with its speed. A game without guns doesn't load it.

```js
import { createHulls } from "./addons/fried-hulls.js";
import { BALL, ballDrag, createShots, SHOT } from "./addons/fried-shot.js";

const hulls = createHulls({ ground: 0 }), shots = createShots(hulls), gun = [0, 2, 0];
hulls.add({ stuff: "oak", at: [200, 1, 0], half: [0.2, 1, 1] });
shots.fire({ at: gun, v: shots.aim(gun, [200, 1, 0], { ...SHOT[12], speed: 440 }), ...SHOT[12], who: 1 });
for (let i = 0; i < 60; i++) { shots.step(); hulls.step(); }     // in every step, shots first
const hits = hulls.events.filter((e) => e.what === "hit");      // { x, y, z, part, kind, energy, who }
```

- `SHOT[4]`, `6`, `9`, `12`, `18`, `24`: round shot by its weight in pounds, as `{ mass, radius }`, with the widths British guns of the early 1700s fired.
- `createShots(hulls, { most, gravity, pace })`. `most` 200: balls in the air at once.
- **`pace`**, and `shots.pace` while they fly: how fast the eye sees shot go, a number above 0 up to 1. A true ball is over a hundred metres in a quarter of a second and nobody sees it. `PACE.real` is 1, `PACE.arcade` 0.1: the same way through the same planks with the same damage, in ten times the time. Close by, smaller still: `examples/hulls/` fires from 20 metres at 0.025, and a ball takes over a second. What is fired at moves on meanwhile, so lead it, or go without.
- `shots.fire({ at, v, mass, radius, who })`: `v` in m/s along x, y and z. `who` comes back with its events.
- `shots.aim(from, to, { speed, mass, radius })` -> the `v` that brings it down there, drop and air counted in, within half a metre at 400 m. Add the gunner's own error to it.
- `shots.step()`, before `hulls.step()`. `shots.list`: those in the air, `{ x, y, z, vx, vy, vz, mass, radius, who, age, straight }`, for who draws them or hangs a word on them. The eye sees one go at `vx * shots.pace`; `straight` is how many metres of its way lie straight behind it.
- Each shot fired is also in `hulls.events`, as `{ what: "fire" }` with `x, y, z, dx, dy, dz, much, who`, where the shot leaves and which way, for a flash, smoke and a bang.
- `ballDrag(speed)`: how hard the air holds a ball. `BALL`: how large holes are and what a spar or a sail suffers, tuned.

Oak springs back behind a ball: the hole it goes in by is half its size, the one it comes out by all of it. Ten balls in the air take 0.01 ms. Left out: bar shot, grape and shells; `hulls.blast` does for the last. Types are in `addons/fried-shot.d.ts`.

## fried-hulls-mesh.js — optional: draws fried-hulls, for fried-mesh and fried-card

Every part with the very corners it was given, so what is seen is what floats and what is hit. All the planks of all the ships are a handful of models, one for each colour, made once: each picture only writes corners into them. Any look, light, shadow, reflection and the graphics card take them like other models.

```js
import { createHulls } from "./addons/fried-hulls.js";
import { createHullMesh, createShotMesh } from "./addons/fried-hulls-mesh.js";

const hulls = createHulls({ ground: 0 }); hulls.add({ stuff: "oak", at: [0, 1, 0], half: [0.5, 0.5, 0.5] });
const wood = createHullMesh(hulls, { colors: { oak: 0x8a5a32, canvas: 0xe9dfc4 }, paint: (part, h) => (h.ship[h.of[part]] === 2 ? 0x223344 : null) });   // ship 2 is painted dark
hulls.step();
wood.draw(1);                                    // in each picture; then { meshes: [...cloth.meshes, ...wood.meshes] } in the scene
console.log(wood.triangles);                     // 12
```

- `createHullMesh(hulls, { colors, paint, ropes, thick, id, ...own })`. A part's `color` in its list goes first, then the colour of its stuff in `colors`; `paint(part, hulls)` goes before both, and is asked once for each part, until `repaint`. `ropes`: the colour of what `hulls.tie` holds, null for not drawn. Anything else, as `ramp` or `shadow`, goes on to its models.
- `wood.draw(alpha, only)`: `alpha` 1 for the last step, less for a picture between two steps. 8-bit: always 1, fifteen times a second. `only(body)`: false leaves one out.
- `wood.thick` 0.1 m: how thick ropes are drawn. Thinner than a character they come out as a row of dots, so set it in each picture to how wide a character is where the ropes are.
- `wood.repaint()`: asks for every colour again, for a light that changes or a ship that is being built.
- `tie.hidden = true` on what `hulls.tie` gives: holds, and isn't drawn.
- `createShotMesh(shots, { color, trail, big, least, long, ...own })`: the balls of `fried-shot`, larger than life and with a trail, or nobody would see one. `big` 3: times as wide as it is; `least` 1.8: and never lower than so many rows of characters, however far off; `long` 7 m of `trail`, two colours from the ball back, null for none. `balls.draw(eye, { rows }, alpha)` in each picture, then `...balls.meshes` in the scene.

0.03 ms for a ship, 12 triangles a part. Types are in `addons/fried-hulls-mesh.d.ts`.

## fried-current.js — optional currents: water or air that goes somewhere

Reach for it when things should drift: a river, a whirlpool, a tide, a wind over a field. A few plain pieces that add up, to ask at any point and to draw. For water that is stirred and has waves of its own there is `fried-fluid`.

```js
import { arrow, createCurrent, KINDS } from "./addons/fried-current.js";

const current = createCurrent({ parts: [{ kind: "stream", y: -1, flowX: 1.2, wide: 6 }, { kind: "tide", flowX: 0.8, period: 60, high: 0.5 }] });
const whirl = current.add({ kind: "swirl", x: 30, y: -4, speed: 3, radius: 2, pull: 0.5 });
current.step(1 / 60);
const w = current.at(31, -4);                                          // m/s: w.x, w.y
arrow(w.x, w.y);                                                       // the arrow for a chart
current.drift([{ x: 1, y: -1 }], 1 / 60);                              // a leaf goes along
KINDS.length;                                                          // stream, swirl, tide
```

- `createCurrent({ parts, bed, top })`. `KINDS` has the three kinds of pieces there are. They are plain objects in `current.parts`, and every number in them can be changed at any time:
  - `stream`: `x`, `y` a point in its middle, `flowX`, `flowY` m/s there, `wide` from bank to bank (everywhere if left out). Fastest in the middle and nothing at the banks.
  - `swirl`: `x`, `y`, `speed` m/s at `radius`, where it is fastest (below 0 it goes round clockwise), `pull` m/s towards its middle there, `reach`, where nothing is left of it. Inside it turns like a wheel, outside ever more slowly.
  - `tide`: `flowX`, `flowY` at its strongest, `period` s from flood to flood, `high` m it rises and falls, `from` s it is ahead. It runs fastest at half height and stands still when it turns.
- `current.at(x, y, out)` -> `out.x`, `out.y`. It can be handed on by itself: `createFloat({ flow: current.at })`. `current.high`: how high the tides stand now, to add to the water's level.
- **The bottom**: `bed` (a number or a function of x) and `top`: from the side, the water goes slower the nearer the bottom it is. `current.strength`: all of it times this.
- `current.add(part)`, `current.remove(part)`, `current.step(dt)`, `current.time`, which can be set.
- `current.drift(points, dt)` moves `{ x, y }` along: foam or leaves that show how it goes. `arrow(x, y, least)` -> one of eight arrows, or a dot.

It is the same field from the side and from above: a swirl is a whirlpool from above, and water that turns over from the side. **Simplified**: the pieces don't know of each other, of rocks or of the shore, and nothing that swims stirs them. In 3D a swirl would need an axis, the rest stays.
1000 questions to three pieces take 0.05 ms (Node 22, a cloud machine, no phone). Types are in `addons/fried-current.d.ts`.

## fried-blast.js — optional: something goes off and throws things about

Reach for it when a bomb, a barrel or a shell goes off among the bodies of `fried-body`. Rules only: the picture is
`fried-burst`, and either goes without the other.

```js
import { createBlasts, BLAST } from "./addons/fried-blast.js";
import { createBodies } from "./addons/fried-body.js";

const bodies = createBodies(), blasts = createBlasts(bodies, { onBlast: (blast) => { /* a picture and a bang at blast.x, blast.y */ } });
const crate = bodies.add({ x: 2, y: 0.4, radius: 0.4, mass: 25 }), barrel = bodies.add({ x: 4, y: 0.4, radius: 0.4, mass: 50 });
blasts.arm(barrel, { power: 1800 });                                // goes off once something reaches it
blasts.set({ x: 0, y: 0.2, power: BLAST.power * 3, reach: 12 });    // goes off now
bodies.step(); bodies.meetAll(); blasts.step();                     // at every step, after the bodies
```

Each thing gets a kick by how big it is, so what is big and light flies far and what is small and heavy stays. It falls off as one over the
distance, and to nothing over the last half of its reach. The front takes its time: what is near goes first.

- `createBlasts(bodies, options)`. `BLAST` has what is normal, and any of it in `options` is normal for all of them:

| name | what | normal |
|---|---|---|
| `power` | the kick at 1 m, N·s for each m² turned to it | 600 |
| `reach` | m, where nothing is left of it | 12 |
| `speed` | m/s of its front; 40 to see it go by. It throws nothing faster than it goes itself | 340 |
| `up` | how much the ground turns it upwards; seen from above 0 | 0.3 |
| `twirl` | how much of it spins what it hits | 0.5 |
| `near` | m: nearer than this counts as this | 0.5 |
| `wait` | seconds until it goes off | 0 |

- `blasts.set({ x, y, data, ... })` -> the blast: `age`, `front` (m it has gone), `gone` (it went off), `over`, `body` (the armed one that it was), `data`, the game's own.
- `blasts.step()` -> how many were reached. After every `bodies.step()`; with nothing on its way it costs nothing.
- `blasts.arm(body, { from, wait, data, ... })`: it goes off by itself once at least `from` comes by it, in the measure of `power`, after `wait` seconds
  (between 0.05 and 0.15 if left out), where it is by then, and is taken out of `bodies`. Each goes off once, so a chain always ends. Armed again the last counts; `null` disarms it.
  `light(body, wait)` sets one off by hand, `isArmed(body)` and `isLit(body)` (its fuse burns) say how it is.
- Option `onReach(hit)`: each thing as the front gets to it, before it is pushed: `body`, `blast`, `kick` (N·s), `hard` (m/s it gains), `x`, `y` (where it is caught), `nx`, `ny` (the way it is pushed), `far`,
  and `energy` (J), the work it does to the thing's parts, for what breaks.
  One object, used again for the next. Return false and it isn't pushed. **What breaks** is the game's to say here, by `kick`: take the body out, add its
  pieces where it was, and they are pushed in the same step, each by its own size. Four pieces of half the radius get together what the whole one would have.
  If the thing itself stays and is only smaller now, go on without returning false: it is measured again and gets what is its own.
  Pieces that come about later, behind the front, aren't pushed: they had their push as a whole.
- Option `onBlast(blast)`: as one goes off, for its picture and sound: with `fried-foley`, `foley.boom({ size: blast.power, far })`, `far` the metres to who hears it.
- Option `shields(x0, y0, x1, y1, body)` -> 0 to 1: how much gets past what stands between. Without it nothing shields.
- `blasts.felt(x, y)`, after `step`: what came by there in that step, in the measure of `power`, and 0 if nothing did. For the hit stop, the shake and the game's hero:
  `if (blasts.felt(me.x, me.y) > 200) loop.impact(IMPACTS.heavy)`. In a chain it tells only of what is harder than what came in the last `lull` seconds (1), so twenty barrels don't stop the game twenty times.
- `blasts.level(blast, far)`: what it would be at so many metres. `blasts.list`, `blasts.clear()`.

**Things with corners** (`fried-solid`'s `createSolids`) go in just as bodies do: `createBlasts(solids, { shields: solids.shields, onReach })`. Where a world has `facing`, `spot` and `back`, a thing is pushed part by part:
each by how near and how broad it is, and together no more than what the whole thing turns to the blast. So a flat hull isn't taken for a ball as big as she is long, and a bomb under her bow lifts her bow. Seen from above set `up: 0`.
What breaks by `fried-break` is one line in `onReach`. **Don't return false after it**: the pieces are in the world by then, and the biggest is the same object as before.
`onReach: (hit) => { breaks.hit(hit.body, { x: hit.x, y: hit.y, energy: hit.energy, reach: 1.5 }); }`
Take `energy`, not `kick`: a kick on the whole of a heavy ship is little work, and the planks that caught it get it all. A wooden ship of 24 t holds at 600 a few metres off, gets a hole at ten times that close by and can break up at twenty.

It uses `shove`, so what sticks comes loose, and what is `held` stays. Which way things spin and how long a fuse burns comes from `seed`: the same calls give the same path.

**What is real**: for a kilogram of TNT on the ground the kick on a wall, times its distance, was measured between 580 and 625 N·s for a m² from 5 to 15 m (Rigby and others, 2014), which is one over the distance, and `power: 600`.
Times eight in weight is times four in `power`. Simplified: closer than that a real one is harder, nothing is sucked back after it (`fried-pressure` does that), walls throw nothing back unless `shields` says so, and every body of `fried-body` is round; under water it is as in air.

A whole blast takes 0.003 ms with one thing, 0.011 with 40 and 0.015 with 40 crates; a ship of 30 parts 0.003 (Node 22, a cloud machine, no phone). `examples/blast/` has crates, barrels and a chain. Types are in `addons/fried-blast.d.ts`.

## fried-pressure.js — optional: the air after a blast, which pulls back

Reach for it when a blast of `fried-blast` should be felt and not only push: the air jumps, falls below normal and comes back, and everything is
pushed and then pulled. Rules only. `bursts.drawAir` of `fried-burst` draws it, `foley.rush` of `fried-foley` is its sound, and each goes without the others.

```js
import { createPressure, PRESSURE } from "./addons/fried-pressure.js";
import { createBlasts } from "./addons/fried-blast.js";
import { createBodies } from "./addons/fried-body.js";

const bodies = createBodies(), blasts = createBlasts(bodies), air = createPressure(bodies, blasts, { slow: 0.6 });
blasts.set({ x: 20, y: 0, speed: air.speed });                              // its front goes as slowly as the rest
bodies.step(); bodies.meetAll(); blasts.step(); air.step();                 // at every step, after the blasts
```

**One setting, `slow`**, from life (0) to slow and heavy (1). It can be changed at any time (`air.slow = 1`), and what goes off from then on goes by it.

| | front | the pull, 3 m from a kilogram | how strong it pulls |
|---|---|---|---|
| `slow: 0`, as in life | 340 m/s | over in 0.014 s | 1, as measured |
| `slow: 0.5` | 82 m/s | 0.07 s | 2 |
| `slow: 1` | 20 m/s | 0.36 s | 4 |

Three times the `power` makes it 1.7 times as long. `PRESSURE.life` and `PRESSURE.slow` are the two ends, and `speed`, `pull` and `long` set one of them by itself, whatever `slow` says:
`{ slow: 1, pull: 0 }` is a slow wave that only blows, `{ pull: 3 }` one as fast as in life that drags. Arm barrels with `speed: air.speed` too, and again when `slow` changes.

- `createPressure(bodies, blasts, { slow, speed, pull, long, back, shields, max })` -> the air. It reads the blasts of `createBlasts` and changes nothing in them.
- `air.step()` -> how many things were pulled. Once after every `blasts.step()`; with no blast about it costs nothing.
- `air.at(x, y)` -> kPa over what is normal, or under it. The same at any `slow`, so a pane that gives way at -3 does so at all of them, and falls outwards: `if (air.at(x, y) < -3) breakPane("out")`.
- `air.wind(x, y, out?)` -> `{ x, y }` in m/s: outwards, and back in. For smoke, grass, flames, rain and dust. Don't give it to `bodies` as wind too: what has weight is pulled by `step`.
- `air.sway(x, y, out?)` -> -1 to 1 each way: the camera thrown back and drawn in, in place of a shake. Leave it out for who asks for less motion.
- `air.ears(x, y)` -> 0 to 1, how dull the ears are where the game listens, for `sound.set({ dull: 0.75 * air.ears(x, y) })`. Once after every `step`. Clear again after `back` seconds (2.5).
- `air.list`: the waves on their way, each with `x`, `y`, `front`, `behind` (m from there back to where the air is normal), `push` and `dip` (seconds), `blast`. `air.press(wave, far)` in kPa. `air.clear()`.
- Options besides: `shields`, as the one of `createBlasts` (0 for a thing and it isn't pulled), `max` (24 waves at once, the oldest goes first).

Things with corners (`fried-solid`) are pulled by what they turn to the blast, and through their middle: it turns nothing. Pieces that `fried-break` made are pulled by their own size. What is `held` stays.
A light thing is pulled no faster than brings it back to the middle a while after the pull has let go, or a ball would shoot out at the other side.

**What is real**: the shape in time (a cubic, hardest after a third), the lowest pressure from it, and that the pull is a small part of the push close by and nearly all of it far off: 0.3 kg of TNT at 4, 6, 8 and 10 m, within 17 %
(Rigby and others, 2014). `slow` keeps every strength and only takes longer, but for the pull, which gets heavier. Simplified: the push is a straight slope, so close by a real one is higher and shorter; no second shock, nothing thrown back by walls or the ground,
no water.

A step takes 0.003 ms with one thing, 0.007 with 40 crates, 0.02 with 40 crates and 20 waves, 0.009 with three hulls of 30 parts and 40 boxes (Node 22, a cloud machine, no phone).
It breaks nothing by itself, so it adds nothing to the long step in which a blast breaks a ship. `examples/blast/` has it, on and off. Types are in `addons/fried-pressure.d.ts`.

## fried-burst.js — optional: what an explosion looks like, in characters

```js
import { createBursts, BURST_COLORS, BURST_SMOKE } from "./addons/fried-burst.js";
import { createGrid } from "./addons/fried-grid.js";

const bursts = createBursts(), grid = createGrid(98, 60);
const view = { x: 0, y: -1.5, unit: 0.1, aspect: 2, floor: (x) => 0 };     // metres at the left and bottom edge, metres a character is wide
bursts.add({ x: 5, y: 0.4, size: 1.8 }, 3.2);                               // at 3.2 seconds
bursts.drawBurnt(grid, 3.4, view);                                          // after the ground, before what stands on it
bursts.draw(grid, 3.4, view);                                               // over all of it
```

A ball of fire that swells and breaks up, sparks that fall, smoke that rises and thins out, a glow on what is near, and a burnt patch that stays. What it looks like follows from its
age alone: nothing has to be stepped, a pause holds it still (give it `loop.now`), and the same `seed` gives the same picture.

- `createBursts({ max, burnt, burns, smooth, calm, seed, colors, smoke })`: how many at once (32, the oldest goes first) and how many patches stay (24); `colors` from the coolest to the hottest and `smoke`, its dark
  and its light side, as in `BURST_COLORS` and `BURST_SMOKE`. `smooth` and `calm` can be set on the result at any time.
- `bursts.add({ x, y, size, breath, slow }, time)` -> the burst. `breath` (0 to 1): the fire and the smoke swell further, are drawn in and rise again, as the air does with them. `slow`: how many times as long all of it takes. `size` is how far its fire goes from its middle, in the units of `view`. For a blast of `fried-blast` about `0.16 * Math.cbrt(power)` metres looks right.
- A `view`: `x` and `y` are its left and its bottom edge, y upwards, `unit` how wide a character is, `aspect` how much taller than wide, `floor(x)` how high the ground is. Without `floor` it is seen from above, and goes out all round.
- `bursts.draw(grid, time, view)` -> how many can be seen. `bursts.drawBurnt(grid, time, view)`. `bursts.drawFront(grid, x, y, r, view, much)`: the front of a blast as it goes by, a bright ring.
- `bursts.drawAir(grid, air, time, view, { bend, mist })`: the waves of `createPressure`, last of all, over everything: the picture bends outwards and then inwards by up to `bend` characters (3), and a mist hangs in the pull (`mist`, 0 to 1, normally 0.5).
  -> how many were drawn, the four youngest at most. One takes 0.3 ms on a phone's 6,700 characters, now and then 0.8, four together 0.6 to 1.4, and on a PC's 21,000 characters 0.9 and 2.1 (Node 22, a cloud machine). With `calm` it draws nothing.
- `bursts.bed(cells, cols, rows, time, view)`: what still burns on the ground, for `burns` seconds (3), written into your array as fuel for `fire.setBed`. -> whether any does.
- Option `smooth`: 0 goes in 12 pictures a second and a few shades, 1 as finely as the screen shows.
- **Flashes**: no more than two in a second light up the picture, however many go off, no more than two mists, and none of either with `calm: true`. Set that from `matchMedia("(prefers-reduced-motion: reduce)")`, and don't flash the page yourself beside it.
- `bursts.list`, `bursts.clear()`. A burst takes 0.2 ms a picture at its biggest on a phone's 98 x 80 characters, and 20 on top of each other 3 (Node 22, a cloud machine). Types are in `addons/fried-burst.d.ts`.

## fried-epub.js — optional: an EPUB book read into plain paragraphs

```js
import { readEpub, unzip, xhtmlBlocks, decodeEntities, joinPath, firstStoryChapter } from "./addons/fried-epub.js";
```

A reader drawn in characters wants a book's words, not its HTML: a title,
an author and, for each section, a title and its paragraphs as plain text,
to wrap at whatever width the grid has. No dependencies: the zip is read
here, deflate goes through the platform's `DecompressionStream` (every
current browser, Node 18 and later), and the XHTML through a small tag
reader, not a DOM, so it runs in Node. No CSS, no pictures (a picture's alt
text is kept as `[picture: ...]`, or `[picture]` when it only says
"Illustration"), and nothing in the book is run. What the look would have said
is said in characters: a scene break (`<hr>` between two paragraphs) is a
paragraph `* * *`, a list item starts with `• ` or its number, a table's row
is one paragraph with ` · ` between its cells, and a footnote's number is
raised (`the king¹`) so it doesn't run into the word.

- `readEpub(bytes)` -> a promise of `{ title, author, language, chapters:
  [{ id, href, title, kind, linear, paragraphs }] }` (an `ArrayBuffer` or
  `Uint8Array`, EPUB 2 or 3): one chapter per spine item with any words, in
  reading order, or several where the contents name several places in one
  file, as Project Gutenberg's and many converted books do (the `href` and
  `id` of those after the first end in `#` and the place). A section inside
  a chapter doesn't cut it. A chapter's `title` comes from the table of
  contents (the EPUB 3 nav or EPUB 2 `toc.ncx`), else its first heading, else
  "Section n", or "... (continued)" for the rest of a chapter that a
  converter cut in two;
  the heading is not repeated in `paragraphs`. A `<br>` stays as `"\n"` in
  a paragraph (verse; also the lines of a `<pre>`); zero-width joiners, soft
  hyphens and direction marks are dropped, and an accent written apart from
  its letter is joined to it, so that a character is a cell.
  `kind` is the `epub:type` of its section or body (`"chapter"`,
  `"titlepage"`, ...), `"bodymatter"` where the book's landmarks or guide say
  the story starts, or `""`.
- `firstStoryChapter(book)` -> the index of the first chapter whose `kind`
  says it is the story (`bodymatter` or `chapter`), else the first titled as
  a first chapter ("Chapter I", "Part One", "Prologue"), else 0: where to open
  a book that starts with a title page, an imprint and a dedication.
- `unzip(bytes)` -> `{ names, has(name), bytes(name), text(name) }` (the
  last two promises; an entry is unpacked only when asked for). Stored and
  deflated entries; an encrypted one, or another method, throws.
- `xhtmlBlocks(source)` -> one page's blocks of text in order: `[{ text,
  heading, kind }]`. `decodeEntities(s)` and `joinPath(base, href)` (an
  href inside the zip, against the file it is in) are the small pieces.

## fried-lexicon.js — optional: names in a text, each with one entry

```js
import { createLexicon, scanMentions, findCandidates, wrapMarked, comparePos } from "./addons/fried-lexicon.js";
```

For a reader that lights up the people, places and things in a book and
opens a note on one when it is tapped. One entry serves every place its
name, or any of its other names, appears. A position is `[chapter,
paragraph]`, optionally with a third number, the character in it. Plain
data, runs in Node.

- `createLexicon(entries?)` -> `{ add, get, has, remove, all, size, idFor,
  find, notesUpTo, toJSON }`. An entry is `{ id, name, kind, aliases, notes,
  source, caseless }` and anything else you keep on it; `add` makes an id
  from the name when there is none and replaces an entry with the same id.
  `find(text)` -> every place a name stands as a whole word, longest name
  first, never overlapping: `[{ start, end, id, term }]` (UTF-16 offsets).
  A footnote's raised number after a name ("Queen²") doesn't hide it.
  Case matters unless the entry is `caseless`; straight and curly
  apostrophes match each other. `idFor(term)` -> the id a name finds, or
  null. `notes` are `[{ at, text }]`: `notesUpTo(id, pos)` gives the ones
  whose `at` is at or before `pos` (or that have none), so a note written
  for chapter nine is not shown on chapter two.
- `scanMentions(lex, chapters)` -> `{ first(id), count(id, upTo?), places(id),
  ids() }`: where each entry is named in a book (`chapters`: `[{ paragraphs
  }]`). `count` with a position counts up to it (a whole paragraph when it
  has no third number).
- `findCandidates(chapters, { lexicon?, min = 3, max = 60 })` -> `[{ name,
  count, first }]`: the names a book keeps using that have no entry (in
  `lexicon`): runs of up to three capitalised words, with "of", "of the"
  and the like inside ("Witch of the West"), found at least `min` times
  away from the start of a sentence (a line of verse starts one, "Mr." doesn't
  end one), leaving out words only capitalised for that reason, words in
  capitals throughout, days, months and nationalities, a single word the book
  uses more often in lower case, and German nouns (ones that keep following
  an article).
- `wrapMarked(paragraphs, width, find?, { indent = 2, gap = 0 })` -> lines
  `[{ text, para, first, end, marks: [{ x, len, id }] }]`: paragraphs wrapped to
  `width` cells with what `find(text)` marks (as `find` above) still marked
  on each line, a name broken over two lines on both. `end` is how far into
  the paragraph the line goes (a UTF-16 offset): what has been read when the
  page ends there, the third number of a position for `notesUpTo` and
  `count`. A `"\n"` in a
  paragraph starts a new line; a word longer than the width is cut. Hand a
  line to `fried-grid-ui`'s `marks` to draw it with its names tappable.
- `comparePos(a, b)` -> negative, 0 or positive.

## fried-march.js — optional 3D scenes drawn in character cells

```js
import { createMarcher, createCamera, ellipsoid, capsule, box, cylinder, plane, distance, local, pickLit, lightOf, tint } from "./addons/fried-march.js";
```

`fried-raster` draws flat figures and `fried-light` lights a height field:
a picture seen from straight above. A camera that looks across a table,
low along it or round a thing needs the scene in three dimensions. This
keeps it as signed distance shapes and marches a ray from the camera
through every character until it meets one, so depth is never drawing
order: the nearest surface along the ray is what the character shows,
from any angle. Then it is lit, fades with distance, is outlined where one
thing stands in front of another, and becomes a glyph and an ink. Plain
data and arithmetic: runs in Node.

For a whole page, take the one under `fried-light` and put this in place of
everything from `STONES` to the end of `draw` (importing `createMarcher`,
`box`, `cylinder` and `ellipsoid` instead of `createLighting`):

```js
let grid;
const camera = { pos: [0, 0.5, 1.1], look: [0, 0.06, 0], fov: 40 };                 // metres; y is up
const table = box([0, -0.03, 0], [0.6, 0.03, 0.4], { color: 0x8a5a30, ramp: RAMPS.wood });
const cup = cylinder([-0.15, 0, 0], 0.06, 0.12, { color: 0xb0c4d8, ramp: RAMPS.metal });
const apple = ellipsoid([0.12, 0.05, 0.05], [0.055, 0.05, 0.055], { color: 0xc04030, ramp: RAMPS.dense });
const marcher = createMarcher();

function size() {
  const w = innerWidth, h = innerHeight, cols = Math.min(90, Math.floor(w / 6)), rows = Math.max(12, Math.floor(h / (w / cols * 2)));
  camera.fov = w < h ? 68 : 40;                                                    // it is the angle from top to bottom: a tall phone needs more
  grid = createGrid(cols, rows);
  renderer.resize(cols, rows, w, h, devicePixelRatio);
}
function draw(time) {
  const lamp = { p: [0.5 * Math.sin(time), 0.45, 0.3], col: 0xffd8a0, power: 2.5, r: 0.5, shadows: true };
  marcher.render(grid, { camera, shapes: [table, cup, apple], lights: [lamp] }, { look, aspect: renderer.cell.h / renderer.cell.w });
  renderer.draw(grid);
}
```

- `ellipsoid(c, [rx, ry, rz], data?)`, `capsule(a, b, r, data?)`,
  `box(c, [hx, hy, hz], data?)`, `cylinder(base, r, h, data?)` -> a shape.
  `data` is kept on it and handed back on a hit (`material`, a mark to
  draw on it...). Read from it: `color` and `ramp` (what it is drawn in when
  the scene has no `surface`), `yaw` (ellipsoid, box) turns it about the
  vertical, `pitch` (box) tips it about its own x (a lid on a hinge),
  `round` rounds a box's edges; `id` (a number or a name): shapes sharing
  one are one thing to the outlines (the parts of a hand); `shadow: false` for something that
  shines and must not darken what it lights (a flame).
- `plane(n, offset, data?)` -> an endless flat surface `n . p = offset`
  facing along `n` (a wall, a floor).
  Units are yours, with things about 0.01 to 100 of them in size: metres for
  a table or a room, not millimetres (a ray stops 0.0003 short of a surface).
- `distance(shape, x, y, z)` -> how far the point is from its surface
  (negative inside). `local(shape, p)` -> the point in the shape's own
  frame (its middle at 0, its yaw and pitch undone): to find a mark on it.
- `createCamera(camera, { cols, rows, aspect })` -> `{ project, unproject,
  ray, scaleAt, pos, fw, rt, up, focal }`: render()'s camera (`{ pos, look,
  fov }`) as plain arithmetic, both ways, for a picture drawn some other way
  that must still be seen from one eye (a flat room drawn cell by cell).
  `project(p)` -> `[x, y, depth]` in continuous cells (cell `(i, j)` spans
  `[i, i+1)`; its ray goes through its middle, exactly as render() sends it),
  or null behind the eye. `unproject(x, y, plane)` -> where that cell's line
  of sight meets `plane` (`{ n, offset }`, as `plane()` makes), or null.
  `ray(x, y)` -> the unit direction. `scaleAt(p)` -> cells across per unit
  at `p` (farther is smaller). `aspect` defaults to render()'s 2.1.
- `createMarcher(defaults?)` -> `{ render, project, visible, loose, depth,
  ids }`. `render(grid, scene, { top, rows, aspect, look, fade, pick,
  edgeInk, ground, grain, steps, shadowSteps, maxT, backing })` draws rows `top..top+rows`
  of `grid` and returns `{ cells, hits }` (defaults: `aspect` 2.1, `fov`
  40 degrees, `steps` 72, `shadowSteps` 16). `scene` is `{ camera: { pos,
  look, fov }, shapes, planes, top, lights, sun, ambient, fog, vignette,
  outline, surface }` (only `camera` is a must): `look` (a `createLook`)
  draws in that look on its ground, as fried-mesh does; `aspect` is a cell's
  height over its width (`renderer.cell.h / renderer.cell.w`); a ray gives up
  `maxT` (100) away. `lights` are points `{ p, col, power, r, wrap, shadows }`
  (`p` is where; `col` `[r, g, b]` or `0xRRGGBB`, white if left out; `power`
  and `r`, about how far it reaches, 1 if left out; `wrap` lets light reach a little round the side;
  `shadows` gives soft shadows), `sun` a distant light `{ dir, col,
  power }`, `fog` `{ from, k }` (farther than `from`, fainter by `k`),
  `vignette` how much the picture's edges darken, `top` an optional flat
  top `{ shape, y, x0, x1, z0, z1 }` (a table: met where a ray crosses its
  plane instead of in ever smaller steps when a low camera skims it).
  `surface(hit)` says what a surface looks like (left out, the `color` and
  `ramp` on the shape or plane): `hit = { p, n, shape,
  plane, t, x, y }`; return `{ ramp, color }` (a ramp of glyphs from dark
  to dense, one of fried-look's `RAMPS`, a string or code points, and the
  thing's colour), `{ ch, color }` (a
  fixed glyph, lit), or `{ ch, emit }` (it shines: drawn as bright as it
  is); `own: k` mixes k of its own colour into its lit ink. `pick(cell)`
  replaces how a glyph and ink are chosen (cell: `{ x, y, tone, light,
  albedo, ramp, ch, emit, own, fade, grain }`; return `{ ch, fg }`, and a `bg` if
  you like where `backing`, a `fried-backing` setting, is on) and
  `edgeInk(fg, albedo, fade)` an outline's ink: for a look of your own.
  `project(p)` -> `[column, row, distance]` of a point in the picture last
  rendered (null behind the camera); `visible(x, y, distance)` -> whether
  it is in front of what the picture shows there; `loose(grid, dots,
  ground?)` draws `{ p, ch, color }` glyphs (sparks, smoke) where they
  fall unless something nearer hides them, and returns how many it drew.
  `depth` (the distance each character's ray went; Infinity for nothing)
  and `ids` (which thing it shows) are the last render's, row by row.
  A ray only looks at the shapes whose bounding spheres it passes, and a
  soft shadow is shared by neighbouring characters on one thing. Measured in
  Node, two shadowed lights and 25 shapes: 60 x 40 characters in about 6 ms,
  90 x 60 in about 12. A phone takes several times that: draw it twelve times
  a second, not sixty.
- `lightOf(light, i)`, `tint(col)` -> a light with its left-out parts filled
  in, and a colour as `[r, g, b]`: what `render` does to yours (fried-mesh
  uses them too).
- `pickLit(cell)` -> the default `pick`: light picked out of a dark
  ground in the light's own colour, grain only where there is light.

## fried-mesh.js — optional 3D models (STL files) drawn in character cells

```js
import { readStl, writeStl, createMesh, meshInfo, orbitCamera, stepAngle, groundGrain, createMeshRenderer } from "./addons/fried-mesh.js";
```

`fried-march` builds a scene from signed distance shapes. A model made in a
modelling program or exported by a slicer is something else: a list of
triangles in an STL file, often tens of thousands. This reads one and draws
it the way fried draws everything: each character takes the glyph for how
much light falls on the face it shows, lines run round the model's rim and
along its sharp folds, and it turns a step at a time. Units are the file's
own (millimetres for a print). Plain data and arithmetic: runs in Node.

- `readStl(bytes, { up })` -> a mesh `{ name, triangles, positions,
  normals, min, max }` from a binary or text STL (`Uint8Array`,
  `ArrayBuffer` or a view). `positions` holds nine numbers a triangle,
  `normals` three, worked out from the corners (files often leave theirs
  at zero). `up: "z"` (the default) is how printers write files: the
  file's Z becomes Y here, a quarter turn that keeps the winding; `"y"`
  leaves the corners as they are. A binary file is known by its size
  (84 bytes plus 50 a triangle), so one whose header starts `solid` still
  reads. Anything else throws an `Error` saying why; a text file with no
  `endsolid` at its end is read, with a warning that it may be cut short.
- `writeStl(mesh, { up, name })` -> a binary STL as a `Uint8Array`, back
  to Z up unless `up: "y"`. The name in its header is kept to plain letters
  and never starts `solid`, which many programs take for the text kind.
- `createMesh(positions, { name, uv })` -> a mesh from nine numbers a triangle,
  already Y up: a model made in code. `uv`: where its corners lie in a picture (`fried-maps`).
- `meshInfo(mesh)` -> `{ triangles, min, max, size, centre, radius,
  volume, area, closed }`: its box, the distance from its middle to its
  farthest corner, its volume and surface area in the file's units
  (cubic and square millimetres for a print) and whether it is closed
  (every edge shared by exactly two triangles, corners matched to a
  millionth of its size). The volume is only right for a closed model.
  The closed check is skipped (false) above 1,000,000 triangles. Measured
  in Node: 400,000 triangles in about 0.15 seconds.
- `orbitCamera(info, { yaw, pitch, fov, margin, cols, rows, aspect })` ->
  a camera `{ pos, look, fov }` circling the model's middle: `yaw` degrees
  round it (0 from the front, +Z; 90 from the right, +X), `pitch` degrees
  above it (25; kept within 85), `fov` 35, far enough back that the whole model fits a
  `cols` x `rows` picture from every side with `margin` (1.06) to spare.
- `stepAngle(seconds, { step, fps, smooth })` -> the angle reached after `seconds`
  turning `step` degrees (15) a step, `fps` steps (4) a second, within
  360. fried turns things a jump at a time; with `smooth`, a `fried-smooth` setting, in smaller
  parts and as fast round.
- `groundGrain(x, y, z, away, high)` -> grain that lies on the ground, 0 to 1, for a `grain` or `pick` of a game's own:
  patches of 45 cm close by, twice as large from 13 on, and again at 52, 104, 208 and so on. Each patch changes at a distance of its own round those, so a beach
  seen straight down keeps its grain while the camera drifts. `high`: other grain that many times upwards. `fried-card`'s `rules` have the same, so a game that shows
  both ways of drawing takes this one.
- `createMeshRenderer(defaults?)` -> `{ render, depth, ids }`.
  `render(grid, scene, { top, rows, aspect, look, pick, edgeInk, ground,
  grain, cull, fade, part, only, backing, maps, steps })` draws rows `top..top+rows` of `grid` and returns
  `{ cells, hits, triangles }` (characters, characters showing a model,
  triangles showing in at least one). `scene` is `{ camera, meshes, sun,
  lights, ambient, outline, creases }`: `camera` as fried-march takes it
  (`orbitCamera` makes one); `meshes` a list of `{ mesh, color, ramp, id,
  emit }` (`id` for `ids`, default its place plus one; `emit` draws it as
  shining); `sun` `{ dir, col, power }` (default: from the viewer's upper
  left), `lights` points `{ p, col, power, r }` as fried-march takes them, `ambient` `[r, g, b]`;
  `outline: false` draws no lines; `creases` the angle in degrees between
  two faces that makes their fold a line (40; 0 for none), its glyph
  picked by which way the fold runs on screen. An entry's `maps` and `rest`, and the options `maps` and `steps`: see `fried-maps`. `shadow: false` on an entry, and the option `shadows`: see `fried-shadows`. `reflect` and `ripple` on an entry, and the option `reflections`: see `fried-reflections`. Every triangle goes onto
  the characters whose middles it covers, the nearest kept (exactly, under
  perspective; one that runs past the eye is cut off there, so a camera can
  stand inside a model); a face is lit as one (facets) and from either side, so a
  model wound the wrong way still shows. `cull: true` skips faces turned
  away from the eye. `look` (a `createLook`) picks glyphs, inks and the
  ground in that look; without it, `pick` and `edgeInk` work as
  fried-march's do (default `pickLit`). `backing` (a `fried-backing` setting): while it is on,
  some of each surface's own colour lies behind its characters. `depth` (how far along the line of
  sight each character's surface lies; Infinity for nothing) and `ids`
  (which model it shows; 0 for nothing) are the last render's, row by
  row. Measured in Node at 90 x 60: 20,000 triangles in about 2 ms, 400,000
  in about 18; draw only when the angle or the model changes.
  `part: { x, y, cols, rows }` says that the grid is a part of a picture of
  `cols` x `rows` characters, its corner at (x, y): what is drawn is that part,
  character for character (no line is ruled where only the part ends).
  `only`, a number for each character of the grid, works out those that
  aren't 0 and leaves the others as they are; they still stand in the way
  (`depth` and `ids` then hold for those and the ones beside them only).
  With both, `pick` and `grain` get the grid's own columns and rows.
  `before`, the `depth` of a whole picture another renderer drew with the same
  camera: only what is nearer than that is drawn, ending where the other begins,
  and every other character is left empty and TRANSPARENT. For models on a layer
  of their own, a car that stays sharp while the road smears; with `part` that
  layer's grid may be a piece of the picture. `depth` is then the two together.
- `hideBehind(grid, at, depth, slack)` empties the characters of a grid that
  something stands before: `at[i]` says how far off character i is, `depth` how
  far off the picture is there. For words and smoke that hang in the world, on a
  grid of their own. Returns how many it emptied.
  **What a picture throws away** a phone has to stop and clear, so a renderer keeps
  what it works with: about 0.1 MB a picture, where it was 3 to 9 until 0.48.0.
  `pick` is handed one cell, every field of it set anew for each character: write
  to them as you like (`light` may be swapped for a list of your own), and copy what
  you want to keep. `Math.hypot` leaves boxes too, `Math.sqrt` doesn't. What your own `grain` and `pick` make comes on top: a new
  `{ ch, fg }` or `[r, g, b]` for each character, or a number with a fraction that
  is kept outside the function or handed on. Answer in one object of your own
  (`look.cell(cell, out)` fills it), and keep such numbers in a `Float64Array`.

`examples/mesh-viewer/` is a page that uses it: three models made in code
(`samples.js`), or an STL you open, turned in steps by a button or a drag,
in any look. `node examples/mesh-viewer/build.mjs` makes it one HTML file,
in its own `dist` folder (or at a path you give it).

## fried-world.js — optional maps: a map as plain data, and the world made of it

A map is JSON that a person, an editor or an AI can write; `createWorld` turns it into a world that answers questions. Five small files:

- `fried-world.js`: ground, things, streets, filling in, real data that stays as it is, endless ground.
- `fried-zones.js`: who is in which zone, and what happens there and when.
- `fried-world-edit.js`: place, move, take away, undo, text, differences.
- `fried-world-mesh.js`: the same world as models for `fried-mesh`, `fried-far` and `fried-card`.
- `fried-shape.js`: the shapes and the dice the others stand on.

Nothing here draws, keeps time or asks `Math.random`. (Not `fried-maps`: pictures on models.)

### One way of measuring for 2D and 3D
- Three ways: `x` runs along (east), `y` runs away from you (north), `up` is the height above the ground. Turns are in degrees, 0 looks along x, and they go round to the left.
- From the side you look along `y`: x across, up upwards, and `y` says how far back something stands (0: in the row where the game is played).
- From above: x across, y up the screen. In fried-mesh's space a spot is `[x, height + up, -y]`.
- The unit is the game's own (`unit` is only for people): metres, characters, a quarter of a metre.
- `form: "side"` is a map that is a line: ground, filling in and endless ground go along x only. `form: "land"` has both ways.

### A map
All of it is JSON. Only `fried` is needed; what is left out is empty or off.

| part | what |
|---|---|
| `fried: "map 1"` | the format's number |
| `name`, `unit`, `form`, `seed` | the same data and the same seed always give the same world, in whatever order it is looked at |
| `size` | what is made: `[x0, y0, x1, y1]`, from the side `[x0, x1]`. Past it is nothing, or endless ground |
| `high` | how high the sky goes, in the same unit. `world.high` |
| `kinds` | `{ tree: { w, d, h, keep } }`: how big each kind is, and how much is kept free round it. How it looks is the game's: `createWorld(map, { kinds })` |
| `ground` | `{ stuff, base, hills: [[high, long]], waves: [[high, long]], points: [[x, h]], grid: [x0, y0, nx, ny, step], h: [..], mounds: [{ at, r, high }] }`: added together. `points` is a side map's own line (the curve never goes over or under them), `hills` are never twice the same, `waves` always are, `grid` measured heights from the south (`times: 0.01` and `steps: true` if each is in cm and the step from the one before) |
| `areas` | `[{ id, stuff, SHAPE, level, soft, deep, shore }]`: other ground (grass, tar, water). With `level` the ground is brought to that height there, over `soft` round it. With `deep` (a depth, not a colour) it is water: `height` is the water's own, `world.floor(x)` what lies under it. What else you write on an area stays on it, so a `surface` for `fried-body` can stand there: `world.on(x).surface`. The last one wins |
| `lines` | `[{ id, kind, name, wide, keep, points: [[x, y], ..] }]`: streets, rivers, fences. `keep`: how much beside them stays free (a verge) |
| `layers` | `[{ id: "hills", depth: 0.25 }, { id: "front", depth: 1.8 }]`: what stands behind and before, going by at a quarter of the speed or faster than the road. A thing or a rule goes there with `layer: "front"`, and then every length of it is that layer's own (`depth` left out is 1, the road's own speed): its x, and the shapes of `in` and `not`. A layer is filled as far as it is seen, the map's size times its `depth` and a screen's width more at either end: of 520 to 1280 the hills at 0.25 show 130 to 320 and a screen. `size: [x0, x1]` on a layer says it outright |
| `view` | how wide the screen is, in the same unit, for the layers. Left out, there is room for a wide one |
| `props` | `[{ id, kind, x, y, up, turn, size, keep, .. }]`: placed by hand. `keep`: nothing is filled in within so much of it. Whatever else you write on one stays on it |
| `zones` | where something can happen: see `fried-zones.js` |
| `rules` | how the rest is filled in, see below |
| `without` | `["trees:12:5"]`: filled-in things taken away by hand |
| `locked` | `{ streets: { covers: SHAPE, ground, areas, lines, props } }`: data from outside. Nothing in fried changes it |
| `endless` | `{ on: false, needs, rules, roads }`, see below |

**SHAPE** is one of these, written straight into the area, zone or rule. `up: [lo, hi]` can go with any of them: a band of heights.
- `at: [x, y], r`: round. `at: [x, y, up], r`: a ball in the air. From the side `at: [x], r` or `at: [x, 0, up], r`
- `box: [x0, y0, x1, y1]`, with `turn` if it stands at an angle. From the side `box: [x0, x1]`
- `x: [from, to]`, `y: [from, to]`, or both: a stretch
- `poly: [[x, y], ..]`: drawn with a finger. From the side the points are `[x, up]`
- `along: "church-street", from, to, wide`: a stretch of a line
- nothing of these: everywhere

#### Who wins
Locked data, then what was placed by hand, then the rules in the order they stand. What comes later keeps clear of all that came before. Moving one thing by hand changes only what is close by.

#### `rules`: filling in
`{ id, kind, every }` is enough: one `kind` for every `every` by `every` of ground (from the side: every `every`). `kind` can be a choice with weights, `[["tree", 3], ["bush", 1]]`.

| option | what |
|---|---|
| `in`, `not` | a SHAPE, or the id of an area or zone; a list means any of them |
| `on` | the ground it takes: `["grass"]` |
| `odds` | how many of the spots are used, 0 to 1 |
| `keep` | how much is kept free round it, more than its size |
| `stray` | how far from its even spot it may stand, 0 (a row) to 1. 0.9, beside a street 0 |
| `layer`, `data` | the layer it belongs to; whatever the game wants to find on each |
| `apart` | at least that far from its own kind |
| `beside` | `{ line: "street", from, to }`: along streets of that kind, so far from the kerb, one each `every`, on both sides (`side: "left"`), turned to the street. Lamps, houses, walls. Or `{ kind: "roof", from }`: one by each such thing that real data or a hand put there, on the side where the street is: gates |
| `y`, `up`, `turn`, `size` | a number, or `[from, to]`. `turn: "any"` |
| `zone` | in place of `kind`: lays zones and not things, so that endless ground has them too |

#### `endless`: off at the start
`{ "on": true, "needs": "streets-loaded", "rules": ["trees"], "roads": { "kind": "street", "wide": 7, "every": 120, "wander": 25, "odds": 0.8 } }`

Past `size` the ground goes on by the map's own hills and rules (those without an `in`, or the ones you list). `needs` is the second setting: nothing grows until that fact is true. `roads` lets streets grow too, from the ends of those there are. It comes and goes in pieces round the player. What was placed stays as it is, and when real data for a spot turns up (`world.lock(id, data)`), it takes the place of what had grown there.

### In a game

`createWorld(map, options)` makes the world. `checkMap(map, options)` is the list of plain sentences by itself, without making one. `FORMAT` is the format's number (`"map 1"`). `way(x, y)` is the way something points, in degrees, the same on every machine.

```js
import { createWorld } from "./addons/fried-world.js";
const map = { fried: "map 1", form: "side", seed: 7, size: [0, 600], kinds: { taxi: { w: 58, h: 28 }, bin: { w: 18, h: 26 } },
  ground: { stuff: "tar", points: [[0, 0], [300, 12], [600, 0]] }, props: [{ id: "taxi-1", kind: "taxi", x: 200 }], rules: [{ id: "bins", kind: "bin", every: 80 }] };
const world = createWorld(map, { kinds: { taxi: { draw: () => {} } } });      // your own looks, by name: a drawing, a model, an STL
world.problems;                                    // plain sentences: a kind that isn't there, two things in one place, a zone nobody can reach
world.height(40);  world.slope(40, 0, [0, 0]);  world.floor(40);  world.stuff(40);  world.on(40);      // for the rules, the picture and the shadows alike
world.between(100, 400);                           // things from left to right: { id, kind, x, y, up, ground, w, h, by: "real" | "hand" | "rule" }; the same list each time
world.between(100, 400, { layer: "front" });       // in that layer's own lengths: from camera x * depth on, a screen wide
world.lines();  world.areas();  world.zones();       // for a painter: real data's too, each with `by`; of two areas over each other the later one shows
world.walker({ reach: 400, layer: "front" });       // the pieces of a layer, told where the player is on the road; the road's own pieces hold nothing of the layers

const walk = world.walker({ reach: 400, most: 2 });      // for big or endless maps: the pieces round the player
const { came, went } = walk.move(40, 0);                 // { props, parts (of streets), zones }, no more than `most` made in one go
world.facts.add("streets-loaded");                       // what `needs` asks for
world.lock("parked", { props: [{ id: "taxi-9", kind: "taxi", x: 480 }] });      // real data that turned up later
```

### A whole map, from the side

```json
{
  "fried": "map 1", "name": "Church Street", "unit": "a quarter of a metre", "form": "side", "seed": 7,
  "size": [520, 1280],
  "kinds": {
    "church": { "w": 74, "h": 132 }, "taxi": { "w": 58, "h": 28 }, "skateboard": { "w": 26, "h": 8 }, "bin": { "w": 18, "h": 26 },
    "hydrant": { "w": 14, "h": 18 }, "robot": { "w": 10, "h": 62 }, "cones": { "w": 30, "h": 14 }, "house": { "w": 60, "h": 54 },
    "crumb": { "w": 14, "h": 14 }, "hadeda": { "w": 32, "h": 16 }, "eagle": { "w": 44, "h": 20 }
  },
  "ground": { "stuff": "tar", "points": [[520, 0], [640, 4], [760, 12], [800, 0], [920, 0], [1010, 10], [1120, 3], [1280, 0]] },
  "areas": [{ "id": "zebra", "stuff": "zebra", "box": [968, 1000] }],
  "props": [
    { "id": "church", "kind": "church", "x": 860 },
    { "id": "taxi-1", "kind": "taxi", "x": 660 }, { "id": "taxi-2", "kind": "taxi", "x": 734 },
    { "id": "bin-1", "kind": "bin", "x": 786 }, { "id": "hydrant", "kind": "hydrant", "x": 940 },
    { "id": "robot", "kind": "robot", "x": 1006 }, { "id": "cones", "kind": "cones", "x": 1070 },
    { "id": "board", "kind": "skateboard", "x": 1130 }, { "id": "taxi-3", "kind": "taxi", "x": 1200 }
  ],
  "zones": [
    { "id": "tower-eagle", "at": [860, 0, 190], "r": 90, "holds": "eagle", "when": "arrive", "odds": 0.6, "most": 1, "rest": 20, "edge": 30, "spot": "ahead" },
    { "id": "wires", "box": [600, 1240], "up": [90, 160], "holds": "hadeda", "when": "start", "count": [2, 4] },
    { "id": "church-door", "at": [860], "r": 40, "up": [0, 30] }
  ],
  "rules": [
    { "id": "houses", "kind": "house", "every": 90, "y": [30, 40], "odds": 0.8 },
    { "id": "crumbs", "kind": "crumb", "every": 70, "up": [16, 120], "odds": 0.7 }
  ],
  "endless": { "on": false }
}
```

### What it costs, ms (Node 22, a cloud machine)
| | |
|---|---|
| `height`, from the side / with measured ground | 0.00003 / 0.0002 |
| `between` / `zones.step` with 3 zones / with 50 | 0.0004 / 0.00015 / 0.0009 |
| one piece of 64 x 64 m, about 45 things, made for the first time | 0.8, and 0.4 more as models |
| the page on a phone, one picture: above, side, 3D | 1.8, 2.4, 1.4 (endless 1.7, 2.5, 2.1; the worst 14) |
| the page on a desk, 1280 wide: above, side, 3D | 1.1, 4.5, 2.7 |
| one thing put down, the whole picture made anew | 15 |

To draw it from above, or as a small map in the corner, hand the world to `createAtlas(world)` or `createMinimap(world)`
(`fried-atlas.js`, `fried-minimap.js`): what rules put down, endless ground and every change show by themselves. One difference to know of: where a
street crosses an area, `on` and `stuff` give the area (a zebra on the road) and `world.road(x, y, 0)` the street, and the atlas draws the street on top.

`world.change(map)` (every edit) makes all pieces anew when they are asked for: show a thing that is being dragged by itself, and change the map when the finger lets go, as the page does.

`examples/map-maker/` is a page to make a map on with a finger: one village from above, from the side and in 3D, zones to draw and to walk into (`node examples/map-maker/build.mjs` makes it one HTML file). Types are in `addons/fried-world.d.ts`.

Not checked: a real phone, Safari, Firefox, a whole game with it.

## fried-zones.js — optional places where something can happen

An eagle when somebody comes near, washing on its line once in three visits, a word when they walk through a door. `createZones(world, options)` watches the zones of a `fried-world`, or a list of zones by itself. It says that something happens; the game does it.

```js
import { createWorld } from "./addons/fried-world.js";
import { createZones } from "./addons/fried-zones.js";
const world = createWorld({ fried: "map 1", form: "side", size: [0, 2000], zones: [{ id: "tower-eagle", at: [860, 0, 190], r: 90, holds: "eagle", odds: 0.6, most: 1 }] });
let justBought = true; const flying = [];
const zones = createZones(world, { odds: (zone) => (zone.id === "tower-eagle" && justBought ? 1 : undefined) });      // undefined: what the zone says
for (const e of zones.step(1 / 60, { x: 850, up: 180 })) {      // { type: "in" | "come" | "gone" | "out", zone, kind, x, y, up, id }
  if (e.type === "come" && e.kind === "eagle") flying.push(e.id);
}
zones.done(flying[0]);                             // that eagle is dealt with: there is room for another
zones.run();                                       // the next flight: nothing has come yet, limits count from 0. run(3): flight 3, always the same
zones.load(zones.save());
```

| option | what |
|---|---|
| `id`, SHAPE | |
| `holds` | `"eagle"`, or `[["eagle", 1], ["hadeda", 3]]`. Left out: it only tells you who comes in and goes out |
| `when` | `"start"`: made with the map, in the same spots each time. `"arrive"`: when the player comes in |
| `odds` | the chance each time, 0 to 1 |
| `count` | how many at a time: `1`, or `[1, 3]` |
| `most` | how many of its things there may be at once. `zones.done(id)` frees a place |
| `total` | how many in one run |
| `props` | things with a spot of their own that come when it fires: the washing on its line |
| `every` | while the player stays: again after so many seconds |
| `rest` | after they have left: so many seconds before it can happen again |
| `edge` | how far out they have to be to count as gone, so standing on the edge does not set it off again and again |
| `leave` | `"stay"`, or `"go"`: what came is taken back when they leave |
| `needs` | a fact that has to be true first: `"met-the-chief"` |
| `spot` | where in the zone: `"any"`, `"middle"`, `"player"`, `"ahead"` of them. Or `{ where: "ahead", up: [60, 90] }`: higher than the zone itself. Or one of a few places, `{ at: [290, 388, 590] }` from the side, `{ at: [[4, 9], [12, 30]] }` on a land, a third number for `up` |

What a zone holds need not be a thing. Wind, load shedding, a song: give it a name in `kinds` with nothing in it, `kinds: { wind: {} }`, and what the game wants to know in the zone's `data`, `{ up: 74 }`. It comes as anything else does, as `e.kind` and `e.zone.data`, with the same odds and limits; a `"start"` zone has it there from the beginning.

Every throw belongs to the seed, the zone's id, the number of the visit and the run. One more zone changes no other.

Somebody who goes through a zone between two steps, however fast, has still been in it. Without a world: `createZones(list, { seed: 7 })`. Types are in `addons/fried-zones.d.ts`.

## fried-world-edit.js — optional changing of a map, by finger, by script or by an AI

```js
import { createWorld } from "./addons/fried-world.js";
import { createEdit, toText, fromText, joinFaults, emptyStretches } from "./addons/fried-world-edit.js";
const map = { fried: "map 1", form: "side", size: [0, 1000], kinds: { taxi: { w: 58, h: 28 } }, ground: { stuff: "tar", points: [[0, 0], [1000, 3]] } };
const world = createWorld(map), edit = createEdit(map, { world });
const id = edit.place("taxi", { x: 700 });  edit.move(id, { x: 720 });  edit.take(id);  edit.undo();  edit.redo();
edit.zone({ at: [860, 0, 190], r: 90, holds: "eagle" });
edit.begin();  edit.end();                         // a finger that drags is one step back
fromText(toText(edit.map));                        // one thing on each line; { map, problems }
joinFaults(world, createWorld({ ...map, size: [1000, 1400], ground: { stuff: "tar" } }));      // "The ground ends at 3 and goes on at 0."
emptyStretches(world, 300);                        // "There is nothing from 256 to 1000."
```

- `createEdit(map, { world, undo, changed })`: each change is a new map, the one before stays as it was. What is locked can't be moved or taken, and a filled-in thing that is moved by hand becomes the hand's own.
- `toText(map)`, `fromText(text)`: a map to send, keep or paste. Text that can't be read gives sentences, never an error.
- `diffMaps(a, b)`, `applyDiff(map, changes)`: what differs, as data, so that two people's work can be put together.
- `joinFaults(a, b, { step, steep })`: what one would trip over where world b comes after world a. `emptyStretches(world, most)`: where there is nothing to do for too long.

Types are in `addons/fried-world-edit.d.ts`.

## fried-world-mesh.js — optional models for a fried-world, in 3D

```js
import { createWorld } from "./addons/fried-world.js";
import { createModels, block, roof, cone } from "./addons/fried-world-mesh.js";
const world = createWorld({ fried: "map 1", seed: 7, size: [-60, -60, 60, 60], kinds: { tree: { w: 4, h: 7, keep: 3 }, house: { w: 9, d: 7, h: 7 } },
  lines: [{ id: "church-street", kind: "street", wide: 7, points: [[-60, 0], [60, 4]] }], props: [{ id: "home", kind: "house", x: 10, y: 20 }], rules: [{ id: "trees", kind: "tree", every: 12 }] });
const models = createModels(world, { step: 8, lift: 1, stuff: { grass: { color: 0x6a9a48 },
  street: { color: 0x6c6e74, dashes: { color: 0xe8e2cc, every: 7, long: 3, wide: 0.45 }, edge: { color: 0xa8a294, wide: 0.5 } } } });
world.use("tree", { model: cone(4, 7), fit: true });      // anybody's model, by name, such as readStl(bytes), made to fit that kind's size. Without one: a box
world.use("house", { model: [{ mesh: block(9, 4, 7), color: [0xe6d7b8, 0xd9c7a0] }, { mesh: roof(10, 3, 8, 4), color: 0xc8603c }] });      // each house has one of the colours, always the same one
for (const p of world.walker({ reach: 60, most: 99 }).move(0, 0).came) models.piece(p).meshes;      // for fried-mesh, and as a piece for fried-far and fried-card
models.thing(world.thing("home"));                 // one thing alone
models.spot(10, 20, 2);                            // a spot as fried-mesh has it: [x, height + up, -y]
models.hit([0, 20, 0], [0, -1, -1]);               // the spot on the ground under a finger, from an eye and a ray: { x, y }
```

`step: 0` makes no ground, for a game that draws its own; `height: (x, y) => ..` says how high things stand then. `lift: 2` draws hills twice as steep.

- `createModels(world, options)`: pieces, single things and the ground under a finger. What was made is kept until the map changes.
- `block(w, h, d, at)`, `roof(w, h, d, at, hip)`, `cone(w, h, { at, sides, top })`: three plain solids to make houses, trees and poles of, standing on the ground, `at` so much above it.

Types are in `addons/fried-world-mesh.d.ts`.

## fried-shape.js — optional shapes as plain data, and dice that always fall the same way

What `fried-world` and `fried-zones` stand on, and of use without them: a shape in JSON, and chance that depends on nothing but what one puts in.

```js
import { createShape, roll, dice, code } from "./addons/fried-shape.js";
const shape = createShape({ box: [0, 0, 20, 8], turn: 30 });
shape.has(4, 3);                                   // is it in there?
roll(code("church"), 12, 5);                       // 0 to 1, always the same for these three
const next = dice(7);  next();  next();            // a row of them from one seed
```

- `createShape(data, { form, line })`: any SHAPE of a `fried-world` map. `shapeFault(data, side)`: what is wrong with one, as a sentence, or nothing.
- `roll(a, b, c, d)`: a number from 0 up to 1 out of up to four others. `code(..parts)`: words and numbers made into one number for it. `dice(seed)`: one throw after another.
- `sin(degrees)`, `cos(degrees)`: the same last digit in every browser, which `Math.sin` doesn't promise.

Types are in `addons/fried-shape.d.ts`.

## fried-maps.js — optional pictures on a fried-mesh model: colour, normal, roughness, light

A wall is two triangles. What makes it a brick wall is a set of pictures, the
kind that is found ready made: what colour each spot has, which way it faces,
how rough it is, what light lies on it. This lays them on a model, any one of
them or all, and the light falls on bricks: which character is drawn, how
bright, in what ink. A model without them is drawn as it always was, to the last
character and as fast, and a game that doesn't import this file has nothing of it.

```js
import { createMeshRenderer } from "./addons/fried-mesh.js";
import { loadMaps } from "./addons/fried-maps.js";
import { sceneLight } from "./addons/fried-light.js";

async function createWall(mesh, look) {
  const maps = await loadMaps(["brick_color.jpg", "brick_normal.jpg", "brick_roughness.jpg"], { size: 2 }), renderer = createMeshRenderer();
  return (grid, camera, hour) => renderer.render(grid, { camera, meshes: [{ mesh, maps }], ...sceneLight(hour) }, { look });
}
```

- `createMaps({ color, normal, rough, light, shade, size, ... })` -> what an entry of
  `meshes` takes as `maps`. Each picture is plain data, `{ width, height, data }`, 4, 3 or
  1 numbers from 0 to 255 a pixel, its top row first (a browser's `ImageData` is one; so is what a
  loop fills in code). Any one of them works alone:
  - `color`: what colour each spot has, in place of the model's own.
  - `normal`: which way each spot faces, the bluish picture. `flip: true` for one that was made the other way up ("DX" in its name).
  - `rough`: black shines, white doesn't. Without it a model with a `normal` picture is fairly dull.
  - `light`: light that lies on it, whatever else shines there: lit windows, a lamp's pool.
  - `shade`: how much light gets there ("AO"); black is a corner that none reaches.
- How they lie: `size` is how much of the world one picture covers, in the model's own units (1), or `[across, up]`; it repeats
  beyond that. `turn`: degrees. `tint`: a colour `color` is multiplied by. How much of each, 1 for all and 0 for none: `bump` (of `normal`), `shine`,
  `glow` (of `light`), `dim` (of `shade`), `contrast` (of the light and dark in `color`). `most`: the pixels a side that are kept (256).
  All of these are fields of what `createMaps` returns and may change at any time; a picture that was written to needs another `stamp`.
- **Where a picture lies.** fried's models have no coordinates for pictures (an STL file can't hold any), so it is laid on along
  the axes: flat on the ground, upright on walls, up the slope of a roof. A mesh with coordinates of its own is laid by
  those: `createMesh(positions, { uv })`, two numbers a corner, or `readObj`. `by: "axes"` leaves them aside.
- **What moves** is a new mesh in each picture, and would slide along under its pictures: say how it was made, `{ mesh: moved, rest: mesh, maps }`.
  With `rest` on the entry from the start, a `{ ...entry, mesh: moved }` has it already.
- `loadMaps(sources, options)` -> a promise of the same, in a browser. `sources` is a list, sorted by the names that downloaded
  files have (`Bricks_1K_NormalGL.jpg`, `wood_rough_1k.png`, `stone_arm.jpg`, which is three in one), or `{ color, normal, ... }`. Each is an address, a
  `File` from an `<input type="file">` or a drop (it stays on the device), an image, a canvas or a picture as above. A set with only heights
  gets its normals from those. An address on another site works only if that site allows it: keep the files beside the page.
  `read: async (source, most) => picture` takes the browser's place in Node. `kindOf(name)` says what a name says.
- `normalFrom({ width, height, data }, { deep })` -> a normal picture from heights (white is high): for a set made in code, one height a pixel is
  all there is to write. `examples/maps/pictures.js` makes bricks, cobbles, boards, tiles, iron and windows that way.
- `readObj(text, { up })` -> `[{ name, mesh }]`, one for each material the file names, their coordinates with them.
- In `render`'s options: `maps: false` draws every model without; `steps` is how many shades light has (10 on models with maps; 0 is smooth;
  given, it holds for the bare ones too). From a setting `v` between 0 (8-bit) and 1 (smooth): `steps: v < 1 ? Math.round(10 / (1 - v)) : 0`. `pick` works as ever: `tone`, `light` and `albedo` are the spot's own. `grain` is 0.5 on a model with maps unless
  the page brings its own, since the usual one would hide what the pictures show.

**One light for everything.** Maps are lit by the scene's own `sun`, `lights` and `ambient`. `sceneLight(hour)` in `fried-light` gives a scene the sun and sky that
`paint({ hour })` gives a map. Nothing throws shadows on a model yet; the share of the sun and of each lamp that reaches a spot has its place (`maps.out`, from 2 on).

**Far away** a picture is averaged: the wall gets its mean colour and shade, and bumps too small to see turn into roughness. Without that a wall 60 off changed 40 in 100 of
its characters as one walked past; now it is 2.

**What it costs.** A yard where nearly every character shows a model with maps, ms to work a picture out (Node 22, one core of a cloud machine, a fast desktop is quicker):

| characters | no maps | colour | all four | all four, two lamps |
| --- | --- | --- | --- | --- |
| 4,550 (a phone, 6 x 12) | 0.7 | 1.5 | 1.8 | 2.1 |
| 11,830 (1095 x 784, 6 x 12) | 1.5 | 4.0 | 5.1 | 6.1 |
| 47,450 (1095 x 784, 3 x 6) | 5.9 | 15 | 19 | 23 |

On the graphics card (`fried-card`) they cost a fraction of that: on Mesa's software card, where the card's work is done by a processor, the yard with all four took between a twentieth
and a quarter longer than without, where today's way took twice as long. `examples/maps/` has a button that times both ways on the screen it is open on.

A set of four at 256 pixels takes about 3.5 MB. On a phone start with `maps: false` and let the player switch them on: a phone is several times slower than this, and at 6 x 12
a brick is two or three characters. A map shows best where a character covers less than its bricks do: small characters, large patterns.

**Pictures one may use.** Read on their own pages on 29 December 2026: [Poly Haven](https://polyhaven.com/license) and
[ambientCG](https://docs.ambientcg.com/license) give theirs under CC0: for any use, sold or not, handed on in a game or a repository, without credit (both like
to be named). [cgbookcase](https://www.cgbookcase.com/textures) marks its textures cc0. [ShareTextures](https://www.sharetextures.com/p/license) calls its licence CC0 but forbids handing the files on
in plugins or collections: fine in a game, not in a public repository. Elsewhere look for the licence on the picture's own page: CC0 or public domain is free, CC BY wants the maker named,
and "free download", "personal use", NC or no word at all is not free. A photograph of somebody's sign or artwork isn't made free by a free photograph.

`examples/maps/` is a yard to try it in: each map on a switch, the hour, a lamp that walks round, how fine the characters and the light are, and pictures of one's own from the device.
On a wide screen CARD draws it on the graphics card, and TIME BOTH times both ways without and with the maps.
`node examples/maps/build.mjs` makes it one HTML file. Types are in `addons/fried-maps.d.ts`.

## fried-shadows.js — optional shadows that the models of a fried-mesh scene throw

By itself a model is lit by the way its faces look, and nothing stands in anything's light. With this file models throw shadows, on each other, on
themselves and on the ground, from the very sun and lamps that the scene has:

```js
import { createMeshRenderer } from "./addons/fried-mesh.js";
import { sceneLight } from "./addons/fried-light.js";
import { createShadows } from "./addons/fried-shadows.js";

const mesh = createMeshRenderer(), shadows = createShadows({ lamps: 1 });
const drawTown = (grid, camera, meshes, lights, hour, look) => mesh.render(grid, { camera, meshes, lights, ...sceneLight(hour) }, { look, shadows });
```

The hour moves the sun and the shadows go along: long in the evening, gone with the sun, the moon's at night. On the graphics card it is the same
object: `card.render(scene, { look, shadows })`. No other module imports this file, and without it everything is drawn as before, as fast.

`createShadows(options)` gives what both take as `shadows`:

| setting | what it is | as it comes |
| --- | --- | --- |
| `on` | false: no shadows, and no time spent on them | true |
| `sun` | whether the scene's `sun` throws any (a scene that names none has a light that goes with the eye: that never does) | true |
| `lamps` | how many of the scene's `lights` do, at most | 2 |
| `soft` | how wide the lights are: 0 a hard edge, 1 the softest | 0 |
| `dark` | how much of a light a shadow takes away. What lies in one still has the `ambient` | 1 |
| `also` | models that throw shadows and aren't in the picture, `[{ mesh }]` | null |

All of them may be changed at any time.

- **Which lamps**: those that say so, `{ p, col, power, r, shadows: true }`, up to `lamps` of them. Where none says so, the first ones in the list; put the
  nearest first. Every lamp costs, so choose: the car's own two lights, the lamp that somebody walks under.
- **What throws none**: a model that shines (`emit`), since a bulb round its lamp would keep in all of its light, and one with `shadow: false`: the glass
  around a lamp, a ghost, the ground of a large scene where nothing lies under it (that saves its triangles).
- **`also`** is for a game that hands over only what is in sight. A tower behind the eye throws its shadow into the picture; without it here
  the shadow would vanish as one turns round.
- **8-bit to smooth**: with `soft: 0` one line goes from each character to each light, and an edge steps as the characters do. From there up the lights have a width:
  four lines to 0.5, eight above, and an edge gets softer the farther away the thing is that throws it. It is the number of `fried-smooth`: `shadows.soft = smooth.value`. At most
  16 lines in all: 16 lights with a hard edge, 4 with four lines, 2 with eight; the lamps that no longer fit throw none.
- Models with `maps` too: bumps and highlights go dark with the light that makes them.

**No picture of the scene as the light sees it.** That is the usual way, and what goes wrong with shadows mostly comes from it: edges in blocks that crawl as anything moves,
stripes on lit walls, light under a door. Here each character asks the triangles themselves. An edge lies where it should at every size of
character, shadows begin at the very foot of things, and while the sun moves a character turns dark once and stays so. Thin things (a wire, a far
fence) throw shadows as thin as they are, and those are missed between two characters just as the thing itself is.

**What it costs**, ms a picture in today's way (Node 22, one core of a cloud machine), a courtyard of 1,300 triangles and a road of 13,000:

| characters | without | sun | sun, soft 0.5 | sun and a lamp | both soft |
| --- | --- | --- | --- | --- | --- |
| courtyard, 4,550 (a phone, 6 x 12) | 0.8 | 1.6 | 3.7 | 2.5 | 7.4 |
| courtyard, 11,700 (1080 x 780, 6 x 12) | 2.2 | 3.8 | 7.6 | 5.7 | 15 |
| courtyard, 46,800 (3 x 6) | 8.2 | 13 | 24 | 19 | 44 |
| road, 4,550 | 1.5 | 3.5 | 9.0 | 4.1 | 11 |
| road, 11,700 | 3.1 | 5.7 | 13 | 9.8 | 27 |

A phone is several times slower than this. On a phone keep `soft: 0`, let only the sun throw shadows (`lamps: 0`), and in a scene of more than a few thousand triangles start with
`on: false` and let the player switch them on. On the graphics card the processor has next to nothing to do; `examples/shadows/` has a button that times both ways.

`examples/shadows/` is a courtyard to try it in: a pergola, a tree, a fence, a lamp, somebody who walks through, the hour, and how soft the edge is.
`node examples/shadows/build.mjs` makes it one HTML file. Types are in `addons/fried-shadows.d.ts`.

## fried-reflections.js — optional reflections for a fried-mesh scene: wet ground, water, windows, polished things

With this file what is wet or smooth shows what is round it:

```js
import { createMeshRenderer } from "./addons/fried-mesh.js";
import { createReflections } from "./addons/fried-reflections.js";

const mesh = createMeshRenderer(), reflections = createReflections({ rain: 0.6 });
const drawStreet = (grid, camera, meshes, lights, seconds, look) => { reflections.time = seconds; return mesh.render(grid, { camera, meshes, lights }, { look, reflections }); };
```

On the graphics card it is the same object: `card.render(scene, { look, reflections })`. No other module imports this file, and without it everything is
drawn as before, as fast. With it, a scene in which nothing reflects costs nothing more either.

**How much a thing reflects** is said by the thing:

- `{ mesh, reflect: 0.8 }`: one number, 0 to 1. A shop window 0.9, a car's body 0.8, still water 0.85, a mirror 1. Below 1 it shows more the flatter one looks along it, and what it shows is darker
  and paler than the thing itself.
- `{ mesh, maps }` with a `rough` picture (`fried-maps`): that says it for every spot, times the maps' `shine` (and times `reflect`, if the model has that too). A picture with nothing smooth in it, bricks say, is left alone.
- `{ mesh, reflect, ripple: 0.5 }`: water. Waves tilt what it shows and shift it to the side.
- `{ mesh, reflect: false }`: never, not in the rain either. For what stands under a roof, and leaves.
- **Rain** is one number for the scene, `reflections.rain`, 0 to 1. What faces up gets a film of water and darker, and from about 0.3 puddles lie in it, always in the same places, that grow as the number does. Each ends in a pale rim.

`createReflections(options)` gives what both take as `reflections`:

| setting | what it is | as it comes |
| --- | --- | --- |
| `on` | false: none, and no time spent on them | true |
| `rain` | 0 dry, 1 a downpour | 0 |
| `mirrors` | the flat things that reflect exactly, `[{ at, up }]`: a spot on each, and the way it faces. Four at most | the ground at 0 |
| `sky` | `{ top, low }`, the colours of a game's own sky overhead and at the horizon | from the scene's light |
| `time` | seconds, for water that moves | 0 |
| `soft` | from 8-bit (0) to smooth (1): the number of `fried-smooth` | 0 |
| `much` | all of it, times this | 1 |
| `size` | how large puddles are, in the world's units | 2.4 |
| `shadows` | whether what is seen in a mirror has its shadows too | false |
| `also` | models that show in it and aren't in the picture, `[{ mesh }]` | null |
| `glows` | lamps that lay a streak on wet ground and light nothing, `[{ p, col, power, r, way }]`, sixteen at most | null |

All of them may be changed at any time.

- **Mirrors.** For each one the models are drawn once more, seen from behind it. What lies flat in it (within 0.02) takes from that exactly what belongs there. Everything else that reflects looks into the
  **first** mirror the way its own face points: a road over a hill, the bonnet of a car, a steel ball. So put the ground first. Where the road climbs, move it along: `at` a spot of the road some way ahead, `up` the way the road faces there.
  Water that lies higher and a row of windows want one of their own. One that nothing in the picture lies in costs nothing.
- **Lamps** lay a long streak on wet ground, broken into bars, from the lamp's foot toward the eye. That comes from the lamp alone, the scene's `lights` and `glows`, so it needs no mirror. `glows` are for what
  shines and lights nothing much: headlights, tail lights, a neon sign, a lit window. `way` is where it shines: a headlight's streak is seen by who comes toward it, and not from behind.
  Only the first sixteen of the list count. A game with more hands over the nearest, and **fades them in and out itself**, or a streak is suddenly there or gone as a car drives by: lower `power`
  to 0 as a lamp's distance nears that of the first one left out, and as it nears the end of your own reach. A streak is as bright as the square root of `power`, so to fade evenly multiply by the square: `power * part * part`, `part` from 1 to 0.
- **8-bit to smooth.** With `soft: 0` water moves eight times a second, by whole characters, and a puddle ends where a character does. The tone of what is mirrored goes in the same steps as all else (`steps`).
- **A layer of its own** (a car that stays sharp): on the card its models show in the puddles by themselves. In today's way it is a second `render`: hand the scene's the car in `also`, and the layer's the street.

**What it doesn't show**: in the side of a car, what stands behind the one who looks (that is not in the mirror's view: the sky is there instead); a mirror in a mirror; what stands before a lamp's streak in `glows` doesn't cut it off, unless a
model lies over it in the picture. On what is curved or hilly the place of things is near, not exact.

**What it costs**, ms a picture in today's way (Node 22, one core of a cloud machine): the example's street (2,000 triangles, three lamps, eight glows, half of the picture wet), and a hilly road of 36,000 by dusk:

| characters | without | rain, no mirror | rain, the ground | all three mirrors | shadows alone | shadows and all three |
| --- | --- | --- | --- | --- | --- | --- |
| street, 4,550 (a phone, 6 x 12) | 2.0 | 3.9 | 5.1 | 5.6 | 3.9 | 7.6 |
| street, 11,700 (1080 x 780, 6 x 12) | 4.5 | 9.3 | 12 | 13 | 8.0 | 17 |
| street, 46,800 (3 x 6) | 17 | 36 | 46 | 49 | 28 | 61 |
| hilly road, 4,550 | 2.0 | 3.5 | 5.5 | | | |
| hilly road, 11,700 | 3.1 | 7.0 | 11 | | | |

A phone is several times slower than this. On a phone start with `mirrors: []`: the sky, the puddles' shapes and the lamps' streaks are still there, and it is the streaks that say "wet road at night". Leave `shadows` off; in a puddle hardly anybody misses them.
On the graphics card the processor has next to nothing to do; `examples/reflections/` has a button that times both ways.

`examples/reflections/` is a street corner to try it in: a wet road, puddles, shop windows, a taxi with its lights on, a basin of water, a neon sign; the hour, the rain, a camera that walks, and the shadows example's courtyard as a second place.
`node examples/reflections/build.mjs` makes it one HTML file. Types are in `addons/fried-reflections.d.ts`.

## fried-far.js — optional far view for a big fried-mesh scene

A character shows the more of the world the farther off it looks: a kilometre
away it is metres wide. What is smaller than that can't be seen there, only
flicker, and costs as much to work out as something near. This keeps a world
made of pieces (tiles about 50 m across, say) and hands `fried-mesh` only
what is in sight, each piece plainer the farther off it stands: faces that
are a small part of a character go, floors that lie on in one plane are one
piece, and what has to be seen however far (`keep: true`: the edge of a road,
lamps, the lights of a car) is never smaller than a character.

```js
import { createFar, veil } from "./addons/fried-far.js";
import { createCamera } from "./addons/fried-march.js";
import { createMesh, createMeshRenderer } from "./addons/fried-mesh.js";

const wall = createMesh([0, 0, 0, 50, 0, 0, 50, 3, 0, 0, 0, 0, 50, 3, 0, 0, 3, 0]), lamp = createMesh([20, 5, 1, 21, 5, 1, 21, 6, 1]);
const tiles = [{ meshes: [{ mesh: wall, color: 0xd8c8a4 }, { mesh: lamp, color: 0xffd08a, emit: true, keep: true }] }];   // and so on, a piece each 50 m
const far = createFar(tiles);        // once
const r = createMeshRenderer();
function draw(grid, camera) {
  const eye = createCamera(camera, { cols: grid.cols, rows: grid.rows, aspect: 2 });
  r.render(grid, { camera, meshes: far.view(eye, { reach: 1000 }) }, { aspect: 2 });
  veil(grid, r.depth, { from: 800, to: 1000 });        // the world's end fades into the ground's colour
}
```

- `createFar(pieces, options)`. A piece is `{ meshes }`, its meshes in their
  place in the world, as `fried-mesh` takes them. It finds each piece's ball
  itself. `far.view(eye, { reach })` -> the list for `render`'s `meshes`; put
  what moves behind it. `eye` is `fried-march`'s `createCamera` of the camera
  you draw with.
- **How plain** goes by how wide a character is where the piece's nearest
  point stands, so a finer grid sees farther by itself. It changes in steps,
  and a piece that has taken one keeps it until it is `slack` nearer again, so
  nothing flips to and fro. Up close a piece is drawn exactly as you gave it.
- Settings, given at the start or with `far.set({ ... })`: `on` (false: every
  piece whole, only what is out of sight left out), `reach` (how far is drawn
  at all), `from` (1: plainer where a character is a unit wide or more; units
  are the scene's), `times` (1.5: and plainer still each time that is this much
  wider), `small` (0.3: a face under this much of a character goes), `tiny`
  (1.5: the same in `fried-fine`'s picture of small characters), `slack`
  (0.15), `flat` (0.02: how much higher or lower a floor made one piece may
  lie; **less than half of what lies between it and what is painted on it**, or
  the ground comes up through the road far off) and `even` (0.1: the same,
  sideways), `aspect` (2), `budget` (1.5).
- **Getting ready**: a piece is sorted once, the first time it is seen from
  afar, as many in each picture as fit in `budget` ms and always one; until
  then it is drawn whole. Better do it while the page loads: `far.ready()`
  does all of them, `far.ready(8)` as many as fit in 8 ms and returns how many
  are left, so a loading screen can go on moving (0.9 ms for a piece of 400
  triangles on a cloud machine, several times that on a phone).
  `far.stats` is `{ pieces, triangles, waiting }` of the last picture.
- **What moves**: `const car = far.piece(meshes)` once, its meshes round (0, 0,
  0); each picture `far.of(car, distance, eye.focal)` gives the meshes to turn
  and put in place, plainer with distance like the rest. `far.sees(eye, at,
  radius, reach?)` -> whether a ball can be in the picture.
- `keep: true` grows each face round its own middle to a character and up to
  half more. Give it to few things, and in meshes of their own: a wood kept
  whole is a wall of leaves.
- `veil(grid, depth, { from, to, color, steps, top, backing })` takes the ink of what
  lies past `from` to `color` (its own paper if left out) at `to`, in `steps`
  (6), and with a `fried-backing` setting that is on the colours behind it too. The sky, where no model shows, is left alone.
- With `fried-fine`: `view(eye, { reach, from, part })` gives only what is at
  least `from` off and can show in that part, `of(car, distance, focal, true)`
  and `sees(eye, at, radius, reach, part)` the same for what moves. The small
  picture's steps are its own.
- For `fried-card`: a plainer copy of a mesh that has a `stamp` when the copy is made gets a
  stamp of its own, so the card doesn't look at its corners in every picture. The copy is a new
  model with a new mesh: whatever else a game keeps on a model is copied with it, a mark that it
  "was done already" too, so keep such a mark on the mesh.
- `sorted(mesh, { flat, even })` is what it does to a mesh, by itself: floors
  joined, biggest faces first, `over(size)` how many triangles are left.

**What far things cost, and what they don't.** A street of houses, trees and
walls, camera 4.5 m up, Node 22 on one core of a cloud machine, ms to work a
picture out:

| in view | 86 x 80, whole | with this | 326 x 96, whole | with this |
| --- | --- | --- | --- | --- |
| 300 m | 1.9 | 1.9 | 6.0 | 6.1 |
| 1,000 m | 3.2 | 2.6 | 7.5 | 7.0 |
| 2,000 m | 4.8 | 3.0 | 9.3 | 7.7 |
| 4,000 m | 7.8 | 3.4 | 12.2 | 8.1 |

Most of the rest is by the character, not by the distance. And from low down
the distance is a small part of the picture: on this street everything past
100 m shows in about 1 character of 90. To see more of it, put the camera
higher, narrow its lens, or use smaller characters where the far things are
(`fried-fine`); `keep` is for what must be seen all the same.

`examples/far-road/` is a road to drive, from 100 to 4,000 m in view, with
this and `fried-fine` on or off, and what a picture costs on the screen it runs on; `node
examples/far-road/build.mjs` makes it one HTML file. Types are in
`addons/fried-far.d.ts`.

## fried-fine.js — optional smaller characters for what is far off

A road a kilometre away is a character or none, however far one can see. On a
phone a character is a dozen pixels wide, and a small one can do with four. So
where a character shows something far off, 3 x 3 small ones stand in its
place and show nine times as much of it; what is near stays as it is. Sizes
change where the distance does, along the edge of a house or across the
ground, a whole character at a time.

```js
import { createFine } from "./addons/fried-fine.js";
import { createFar } from "./addons/fried-far.js";
import { createGridRenderer } from "./addons/fried-grid.js";
import { createCamera } from "./addons/fried-march.js";
import { createMeshRenderer } from "./addons/fried-mesh.js";

function createView(canvas, tiles) {
  const renderer = createGridRenderer({ canvas, pixels: true }), far = createFar(tiles), big = createMeshRenderer(), little = createMeshRenderer();
  const fine = createFine({ per: 3, from: 100 });
  return {
    resize(cols, rows, w, h, ratio) { renderer.resize(cols, rows, w, h, ratio); fine.fit(renderer.cell.w * ratio); },
    draw(grid, camera, look) {
      const eye = createCamera(camera, { cols: grid.cols, rows: grid.rows, aspect: 2 });
      big.render(grid.clear(" ", 0, look.ground), { camera, meshes: far.view(eye) }, { look, aspect: 2 });
      fine.draw(grid, big.depth, ({ grid: small, part, only, from }) => {
        const eye2 = createCamera(camera, { cols: part.cols, rows: part.rows, aspect: 2 });
        little.render(small, { camera, meshes: far.view(eye2, { part, from }) }, { look, aspect: 2, part, only });
      });
      renderer.draw(grid, { small: fine });          // words written over the grid before this cover small characters too
    },
  };
}
```

- `createFine({ per, from, least, on })`: `per` (3) small ones side by side,
  `from` (100) how far off a thing has to be, in the scene's units, `least`
  (4) the fewest screen pixels a small one may be wide. `fine.set({ ... })`
  changes them at once.
- `fine.fit(pixels)` after every resize, with a character's width in the
  screen's own pixels: 13 has room for three, 8 for two, 6 for none, and then
  nothing is split or drawn twice. It returns how many. A desktop screen with
  small characters has no room; a phone nearly always has.
- `fine.draw(grid, depth, paint, { top, columns })`, once the big characters
  are in the grid and before anything is written over them. `paint` gets
  `{ grid, part, only, from }`: a small grid, cleared to the picture's own ground,
  the part of the picture it is, which characters of it will show, and
  `from`. Draw the scene again in it, with a renderer of its own, and what you
  do to the big one afterwards (`veil`, light) to it too, by its own `depth`.
  A `pick` or `grain` that works out where a character lies has to add
  `part.x` and `part.y`, and count from `part.cols` and `part.rows`. A
  character of sky right over something far is split too, if anything reaches up
  into it. `columns: [from, to]` keeps it to a strip.
- `renderer.draw(grid, { small: fine })` draws them, into the same canvas, so
  `fried-shutter` and all else that takes the canvas works as it did. It needs
  `pixels: true`. By hand: a cell whose glyph is `SMALL` (exported by
  `fried-grid`) shows `per` x `per` characters of `small.grid`, whose corner is
  cell (`small.x`, `small.y`). Anything written into the cell covers them.
- **It does not flash**: on `examples/far-road` at 100 km/h 6 characters in a
  picture of 86 x 80 change size (27 at most), where the driving itself changes
  1,560; one in five pictures has one that changes and goes straight back.
  Standing still, none.

What it gives and costs on that road, camera 4.5 m up, the horizon a quarter of
the way down; the server of the tables above, ms to work a picture out:

| | characters of road past 100 m | past 300 m | 1,000 m in view | 4,000 m in view |
| --- | --- | --- | --- | --- |
| 86 x 80, as it was | 7 | 0.1 | 3.0 | 3.8 |
| half size | 22 | 1.6 | 5.1 | 6.7 |
| a third | 52 | 4.2 | 6.3 | 8.5 |
| a third, from 200 m on | 16 | 2.8 | 5.0 | 7.2 |
| 126 x 140, as it was | 21 | 0.7 | 5.7 | 7.3 |
| half size | 75 | 6.5 | 9.5 | 12.3 |

Putting it on the canvas takes 0.2 to 0.6 ms more. Nearly all of the cost is the far
triangles, worked out a second time: half size saves 1 to 2 ms of them, a strip of
the middle columns (`columns`) as much. **What no size of
character gives** is the surface of a flat road past a kilometre: from 4.5 m up it
is seen so nearly edge on that all of it is less than one small character high. What
shows there is what stands up beside it, and a road that climbs.

Types are in `addons/fried-fine.d.ts`.

## fried-card.js — optional graphics card drawing of a fried-mesh scene

`fried-mesh` works a picture out on one core of the processor, one character
after another, and `fried-grid` paints it on a 2D canvas. Both take time by the
character: a desktop window in characters of 4 x 8 pixels has a hundred
thousand of them. Here the graphics card does both, from the same models,
camera, look and `backing`, and the picture is the same.

It needs WebGL2, which phones have too. For a few thousand characters the
processor is the quicker one on a phone, for tens of thousands the card is; where they cross is
different on every machine, so `fried-painter` (below) times both and picks. A game that does it by hand
keeps `fried-mesh` and `fried-grid` for browsers without, and a canvas for each way: a
canvas gives either a 2D picture or a card's, never first one and then the other.

```js
import { createCardRenderer } from "./addons/fried-card.js";
import { createGridRenderer } from "./addons/fried-grid.js";
import { createMeshRenderer } from "./addons/fried-mesh.js";

function createView(cardCanvas, canvas) {
  const card = createCardRenderer({ canvas: cardCanvas }), painter = createGridRenderer({ canvas, pixels: true }), mesh = createMeshRenderer();
  return {
    resize(...size) { if (card) card.resize(...size); painter.resize(...size); },
    draw(grid, scene, look) {
      const byCard = card && card.render(scene, { look, small: { per: 3, from: 100 } });
      if (!byCard) { mesh.render(grid.clear(" ", 0, look.ground), scene, { look, aspect: painter.cell.h / painter.cell.w }); painter.draw(grid); }
      cardCanvas.style.visibility = byCard ? "visible" : "hidden"; canvas.style.visibility = byCard ? "hidden" : "visible";
    },
  };
}
```

- `createCardRenderer({ canvas, font, weight, fill, pick, sky, makeCanvas, changed, fonts })`:
  null where there is no WebGL2. `font`, `weight` and `fill` as `fried-grid`'s
  renderer. `changed()` is called when the card's memory is lost or back (a
  driver that restarted) and when a font has arrived: draw again then.
- `card.resize(cols, rows, cssWidth, cssHeight, devicePixelRatio)`, as `fried-grid`'s.
- `card.render(scene, options)`: `scene` is `fried-mesh`'s (`camera`, `meshes`,
  `sun`, `lights`, up to 32, `ambient`, `outline`, `creases`). false when this picture wasn't
  drawn: draw it the other way, and ask again at the next one. What is no use to ask again is thrown. A model object that is handed in again stays
  in the card's memory; one made anew each picture is sent each picture, and so is
  one whose `positions` are written over where they stand. That is seen by a look at
  24 of its corners each picture. A mesh with a `stamp` (`mesh.stamp = 1`) is not looked at, which saves most of the processor's time in a scene of
  hundreds of models: 460 took 0.17 ms with the look and 0.04 without. **A stamped mesh has to get another stamp whenever its corners change**, or
  the card goes on showing the old ones. Give one to what never changes, and to a model of which you move only a few corners.
  Another `color`, `ramp`, `id` or `emit` on a model that is kept is written into its place at once (one that gets another in every picture is sent with the picture).
  Of two faces at the same depth the first model of `meshes` shows, kept or not, as in `fried-mesh`. Put what moves together at the end of the list: each row of moving models among still ones is a call more.
- options: `look` (always), `backing`, `ground`, `cull` and `fade` as `fried-mesh`'s, and
  - `small: { per, from, to, more, outline, creases }`: `per` x `per` small characters where a thing
    is at least `from` and at most `to` off; `more` is the tone of the characters, times that (the ground
    behind them stays as bright as elsewhere); `outline: false` leaves out their lines and `creases` says
    which folds get one (both as the scene's when left out). It needs no `fried-fine`. Any size of character will do, 13 pixels are split in 4, 4 and 5.
  - `behind`: a grid as wide as the picture, from its top row down, seen where no
    model is: a sky. A small character shows only its colour.
  - `layer: { meshes, blur }`: models by themselves, hidden by the scene where that is
    nearer. The scene's `blur` leaves them sharp; a `blur` of their own, written the same way, smears them alone.
  - `over`: a grid as large as the picture, laid over it all; or `{ grid, at }`, where
    `at` (a Float32Array) says how far off each character is, along the line of
    sight, and the card hides those that something stands before, in the same picture. Clear it to
    `TRANSPARENT`; a character on TRANSPARENT stands on what is there, and one whose
    ink is TRANSPARENT takes the ink of what is there.
  - `blur`: speed. `{ at: [x, y], grow }` runs out from a spot, `{ by: [dx, dy], at }`
    along a way; sharp up to `clear` from there, all smear from `full` on; `much` (1) of
    it; `ground`, on one flat ground: its colour, so that thin strokes don't go
    dim. In CSS pixels.
  - `ask`: true to be told what lies where (below).
  - `rules`, for what a `pick` says in `fried-mesh`.
- On the canvas they come in this order: scene, `blur`, `layer`, `over`.
- `card.draw(grid, { small, blur, over })` paints characters that were worked out
  elsewhere: a game that can't do without its own `pick` gets at least that.
- `card.again()` paints the last picture once more. A browser forgets a card's
  picture once it is on the screen, so call it before copying the canvas at any
  other moment than right after drawing.

**`rules`**, each of which does nothing when left out. `from`: ids below it have grain
and what follows (all). `evenly`: the tone of flat ground's colour, times this. `high`: grain
that changes with the height too, so many times a metre (`groundGrain` of `fried-mesh` is the same for the processor). `air: { from, over, keep }`:
tone goes down to `keep` with the distance. `veil: { from, to }`: far things fade into `ground`.
`beam: { at, way, reach, wide, spread, under, times }`: headlights, from `[x, z]`, that way.
`height: { at, over }`: warm above that height, blue below. `lift: { from, to, least, times }`: the tone of these ids is
`least + times * tone`. `band: { ramp, from, over, lit, times }`: ground of that ramp turns into one pale band
far off, or nobody could see where a road goes. `breath: { from, to, within }`: these ids stand on some of their
own ink, and read as one solid thing. `lift` and `breath` may be lists of up to four.

What is left a game writes in the card's own language, GLSL:

```js
import { createCardRenderer } from "./addons/fried-card.js";

const mist = `
uniform float thick, sea;
void pick(inout Cell c) {
  c.haze = vec4(58., 34., 48., 1. - exp(-c.depth * thick * exp(-max(0., c.at.y - sea) * .1)));
  if (c.facing.x > .5) c.light *= vec3(1.3, 1.1, .8);
}`;
const createMistCard = (canvas) => createCardRenderer({ canvas, pick: mist });
const drawMist = (card, scene, look) => card.render(scene, { look, rules: { own: { thick: 0.01, sea: 20 } } });
```

- A `Cell` to read and write: `tone`, `light` (r, g, b), `colour` (0 to 255), `grain` (0 to
  1), `ramp`, `ground` (takes its characters from its grain), `haze` (a colour, 0 to 255, and how much
  of it, over ink and ground, last of all), `glyph` (-1: as the ramp says). To read: `depth`,
  `at` (in the world), `facing`, `id`, `small`, `shines`, and `sunned`: how much of the sun
  gets here past what `shadows` throws, 1 all of it, 0 none of it (never less than the shadows' `dark` leaves; 1 without shadows or a sun, and on
  what faces away from it or shines itself). `light` has it in it already; it is for a game that draws its own shadows.
- `card.glyph("=")` and `card.ramp(list)` give the numbers that glyphs and ramps have there.
- The sky goes the same way: `void sky(inout Sky s)`, called where no model is. `way` (a direction in the
  world), `ground` and `ink` (0 to 255), `glyph`, `small`.
- `rules.own` sets the uniforms, whatever kind they are; a list for an array.
- A `sampler2D` takes a picture as plain data: `{ width, height, data }`, `data` a `Uint8Array` (0 to 255, read as 0 to 1) or a
  `Float32Array`, one to four numbers a point, its first row first; `smooth: true` for the mean of the points around,
  `repeat: true` to run on beyond its edge. It is sent once. After writing to `data`, `card.put(picture, x, y, width, height)` sends
  that part, another `picture.stamp` all of it, and when the card's memory was lost it is sent again by itself. Up to seven at a time;
  the card finds each a place, and one that a number in `own` names is left alone.
- A mistake in either throws at the first picture, with the card's own words.

**What lies where** is on the card, and asking it then and there holds the page up
until it has finished. With `ask: true` the answer comes by itself, a picture or two
later. `card.last` is null, or `{ cols, rows, depth, ids, fg, bg, eye, picture }`: `depth` and `ids` as
`fried-mesh`'s, `eye` the camera that picture was seen by (`eye.project(p)`), `fg` and `bg` only
with `ask: "colours"`. `card.hides([x, y, z], slack)` says from it whether something stands before a spot; false
while nothing is known. `card.picture` counts pictures. Ids have to be numbers.

**When something goes wrong** a page has three answers. false: this picture not, the next one can go well; a browser takes a card away for a
moment, or the card refuses something once. Thrown: it won't be done, whoever asks (a step that the card doesn't take, or three pictures in a row
refused). And `card.trouble`, null or `{ say, more, times }`: `say` is a sentence for the page, `more` has what there is to know in lines to copy
(why, which card and browser, the size, what each step took to make), `times` how often in a row it was this. What is thrown has `say` and `more` too.

An extra (`reflections`, `shadows`, `maps`) that the card doesn't do is left out, in the same picture, and the rest is drawn: `card.without` is then `["maps"]`, and `card.trouble.say`
has the sentence for it. So is one that had just come when the browser took the card away. `card.retry()` tries them once more; `createCardRenderer({ spare: false })` throws instead.

```js
function drawRoad(page, scene, options) {
  let done = false;
  try { done = !!page.card && page.card.render(scene, options); } catch (e) { page.card = null; page.say(e.say || "The graphics card can't draw this.", e.more || e.message); }
  if (!done) page.drawTheOtherWay(scene, options);          // this picture only, unless it was thrown
}
```

- `card.lost`: the card's memory is gone for now; it mends itself. `card.name`: what
  the browser calls the card. `card.stats`: `{ triangles, calls, moving, held }`. `card.finish()` waits
  until the card is done, for timing only. `card.destroy()` gives its memory back.
- At most 2,046 different glyphs, and 256 different ramps of up to 32 glyphs. A ramp is known by what is in it.

**Maps on models** (`fried-maps`) work here as in `fried-mesh`, from the same objects: `maps` and `rest` on a model, `maps: false` and `steps` in
the options. There is nothing else to write:

```js
import { createCardRenderer } from "./addons/fried-card.js";
import { createMaps } from "./addons/fried-maps.js";

const brick = (color, normal) => createMaps({ color, normal, size: 2 });
const drawWall = (card, camera, look, mesh, maps) => card.render({ camera, meshes: [{ mesh, color: 0xa04020, maps }] }, { look, steps: 10 });
```

Each set of pictures goes to the card once, however many models show it; its settings (`bump`, `glow`, `tint`, `size`) may change every picture and send nothing. This file
doesn't import `fried-maps`, and a scene where no model has maps runs the step it always ran, at the same speed. The first model with maps has a longer step made, which holds
up that one picture. A model that moves and has `rest` or `uv` sends how its pictures lie along with its corners: 2,000 such triangles, half a millisecond to one of the
processor's. All sets lie on sheets as large as the largest picture among them: half a MB for each set where that is 128 pixels, 2 MB at 256, with room for as many again. Beside
maps there is place for four pictures of the game's own.

**Shadows** (`fried-shadows`) too: `card.render(scene, { look, shadows })`, the same object as `fried-mesh` takes. The models of `layer` and of the
scene throw them on each other, and small characters get their own. They take one of the places for the game's own pictures.

**Reflections** (`fried-reflections`) as well: `card.render(scene, { look, reflections })`. The models of `layer` show in the scene's puddles and reflect it in turn. It takes one
more of the card's places for pictures, so a game has one less for its own `rules.own`, and a card that can't draw into pictures of fractions (`EXT_color_buffer_float`) shows the sky and the lamps' streaks without the mirrored view.

The same sums stand in two places, so a change to how `fried-mesh`, `fried-look`, `fried-maps`, `fried-shadows`, `fried-reflections` or
`fried-backing` choose a character is made here too. `node tests/helpers/card-compare.mjs` draws some sixty-seven
scenes both ways and compares them to the pixel, on Mesa's software card (Linux
with gcc, Xvfb and Mesa); `npm test` runs it where that is there.

`examples/graphics-card/` is one road drawn both ways, with a slider for how fine it is and
a button that times both on the screen it is open on; `node examples/graphics-card/build.mjs` makes it one HTML
file. Types are in `addons/fried-card.d.ts`.

## fried-painter.js — optional: the processor or the graphics card, whichever is quicker here

`fried-mesh` with `fried-grid` draws a scene on the processor, `fried-card` on the graphics card, and the picture is the same. Which one is
quicker depends on how many characters there are and on the machine, and no game can know it beforehand. One phone (Mali-G57, What Floats'
battle): at 72 x 34 characters a picture took 7.5 ms on the processor and 12 by the card; at 180 x 165 they came 98 to 112 ms apart from the
processor and 32 to 39 from the card. This tries both for a moment, on the real scene, and keeps the better one.

```js
import { createPainter } from "./addons/fried-painter.js";

function createScreen(canvas, cardCanvas, look, kept, keep) {
  const painter = createPainter({ canvas, cardCanvas, start: kept, found: keep });
  return {
    resize: painter.resize,                                            // cols, rows, cssWidth, cssHeight, devicePixelRatio
    draw: (scene) => painter.render(scene, { look, card: { small: { per: 3, from: 100 } } }),
    choose: (way) => { painter.way = way; },                           // "auto", "card" or "processor", for a settings menu
  };
}
```

- It starts on the processor. While a picture takes the page no more than `few` milliseconds (6) there it stays, and the card is never made.
  Then the two draw by turns: the card, the processor, the card, the processor, thirteen pictures each, of which the first three don't count (the card's very first six, as a browser makes its programs then).
  The way whose pictures come at least `sooner` (0.15, a part) sooner goes on; where neither does, the one that leaves the page more of its time. Each turn is
  held against the one beside it, so a phone that changes its pace in the middle doesn't spoil the answer. One that is two and a half times slower is left after 11 pictures or after one turn of each. So a choice takes
  one to two seconds, and goes by what reaches the screen, not by how long a call took, which says nothing about a card.
- What holds now need not hold in a minute. The same phone brought pictures 43 ms apart by the processor and 34 by the card, and twenty-five minutes later 18 and 30, in the same battle at 120 x 110 characters.
  So while pictures come more than `smooth` milliseconds apart (20), the choice is looked at again: after five seconds at the least if they come a third slower than they ever did with this answer, otherwise after twenty seconds.
  Each time the answer stays the same both times get three times as long, up to ten minutes, since a full battle's pace goes up and down all the time; a few seconds of smooth pictures begin that anew. Where they come smoothly nothing is ever tried.
- `createPainter({ canvas, cardCanvas, way, start, few, sooner, smooth, found, changed, font, weight, fill, pick, sky, spare, makeCanvas, fonts })`. Two canvases in the same place,
  one over the other: it shows the one that was drawn and hides the other (`visibility`). Without `cardCanvas` the processor draws everything.
  `found(way)` is told the choice; hand it back as `start` at the next visit, and the trial at the beginning is left out.
- `painter.render(scene, options)`: the scene and options of both, and under `card` what only the card knows (`rules`, `small`, `behind`, `layer`, `over`, `blur`).
  `then(grid, mesh)` is called when the processor draws, between the models and the screen, for what a game writes over them itself; the same things go to the card as `over`.
  Returns `"card"` or `"processor"`, the way this picture was drawn. One the card couldn't draw is drawn by the processor, and the card is asked again at the next.
- `painter.way` is what was asked for, `now` what draws, `settled` whether `auto` has chosen, `known` what was found (`{ processor: { apart, took }, card: { apart, took } }`, ms), `trouble` why there is no card.
  `grid`, `mesh`, `plain` and `card` are the renderers themselves. `mesh.depth` and `mesh.ids` hold for pictures the processor drew only.
- It weighs anew when the characters become half as many again, or that many fewer. `painter.weigh()` does it at once: for a scene that has become another one altogether.
- A `pick` in JavaScript runs on the processor alone. A game with one gives the card the same in `card: { rules }` or in `pick`, or the two pictures differ.
- Call `render` once for each picture the browser shows (`fried-loop`). A game that draws every second picture is timed at that pace, and both ways look alike.

Types are in `addons/fried-painter.d.ts`.

## fried-layer.js — optional sheets of characters that slide under a camera

Reach for it when a camera runs over a world of characters: a side-scroller, a
map, hills that go by slower than the ground. A camera seldom stands on a whole
character, and drawing between two of them blurs every glyph. So each sheet is
drawn one character bigger than the view, for the whole character the camera has
reached, and its canvas slides by the rest, rounded to a pixel of the screen.

```js
import { createGrid, createGridRenderer } from "./addons/fried-grid.js";
import { createLayer } from "./addons/fried-layer.js";

const view = document.body;                                                   // whatever clips them: position: fixed; inset: 0; overflow: hidden
const make = (speed, alpha) => {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position: absolute; left: 0; top: 0";
  view.append(canvas);
  return { layer: createLayer({ renderer: createGridRenderer({ canvas, pixels: true, alpha }), canvas, speed }), grid: null };
};
const hills = make(0.25, false), ground = make(1, true);                      // the first lies at the back

function fit() {
  for (const s of [hills, ground]) {
    s.layer.fit(innerWidth, innerHeight, 6, 12, devicePixelRatio || 1);        // characters of about 6 x 12 CSS pixels
    s.grid = createGrid(s.layer.cols, s.layer.rows);
  }
}

function draw(s, cam, paint) {                                                // each picture; cam in characters of the world
  if (!s.layer.at(cam.x, cam.y)) return;                                      // it slid, and that was all
  paint(s.grid, s.layer.x, s.layer.y);                                        // the world from (layer.x, layer.y) on
  s.layer.renderer.draw(s.grid);
}
```

- `createLayer({ renderer, canvas, speed })`: `canvas` is what slides, the
  renderer's canvas or a list of it and its overlay. `speed` (1) is how far the
  sheet goes for each character of the camera, 0.25 for hills far off, 0 for a
  sky that stands still; `[across, down]` for one of each.
- `layer.fit(width, height, cellWidth, cellHeight, screen, sharp)` sizes the
  renderer to cover a view in CSS pixels, and says in `cols` and `rows` how big
  its grid has to be. `screen` is `devicePixelRatio`. `sharp`: the pixels to a CSS
  pixel the picture is drawn in, if they're to be fewer on a slow phone; it still
  slides by the screen's own.
- `layer.at(x, y)`: the camera's top left corner, in characters of the world,
  with fractions. Slides the canvas there, and answers `true` when a new sheet is
  due: paint the world from `layer.x`, `layer.y` on and draw it in the same
  picture. It has told the renderer how far the sheet moved (`scroll`), so that
  costs what came in. If something in the world moved by itself, paint and draw as
  well: only what changed is drawn.
- `layer.x`, `layer.y` (the world's character in the sheet's corner) turn places
  around: a sprite of the world goes at `x - layer.x`, a tap at
  `renderer.cellAt(...)` is at `x + layer.x`. `layer.left`, `layer.top` are where
  the canvas lies now, in CSS pixels, for a picture that is put together by hand.

Round the camera nowhere else: two roundings that disagree are where judder comes
from. What moves with the camera (a hero in the middle) goes on a canvas of its own.
Types are in `addons/fried-layer.d.ts`.

## fried-shutter.js — optional speed blur over a finished picture

Reach for it when the whole picture runs over the screen and should feel
fast: a road, a runner, a fall. It lays the picture's own smear over it, on a
canvas of its own, as a camera with its shutter open would photograph it. The
picture is never touched and no character is picked anew, so nothing flickers.

```js
import { createShutter } from "./addons/fried-shutter.js";

// <div style="position: relative"><canvas id="game"></canvas><canvas id="smear" style="position: absolute; left: 0; top: 0"></canvas></div>
const OPEN = 0.05;                                       // seconds the shutter is open
const shutter = createShutter({
  canvas: document.querySelector("#smear"), from: document.querySelector("#game"),
  ground: 0x070605, clear: 60, full: 160,                // sharp within 60 px of the way ahead, all smear from 160 on
});

function drawn(car) {                                    // each frame, after the picture is drawn
  shutter.draw({ dx: -car.vx * OPEN, dy: -car.vy * OPEN, at: [car.x, car.y] });   // pixels a second over the screen, and where the car is on it
}
```

- `createShutter({ canvas, from, ...settings })`: `from` is the canvas the
  picture is on, `canvas` an empty one of its own right over it. It takes the
  picture's size by itself, also when that changes; placing it is up to the
  page (and clipping it, if the picture is). Taps go through it.
- `shutter.draw({ dx, dy, at, keep })` -> true when there is a smear.
  - `dx`, `dy`: how far the picture runs over the screen while the shutter is
    open: its speed times that many seconds. Take the speed from the game: a
    camera that stands on whole characters moves none or one from frame to
    frame, and such a smear would come and go.
  - `at` (the middle): `[x, y]`, the point the clear way goes through.
  - `keep`: `[[x, y, wide, high], ...]`, what stays sharp wherever it is: words.
- Every length is in CSS pixels, so it looks the same on any screen. The
  settings, given here, with `shutter.set({ ... })`, or set on it straight:
  - `on` (true): false hides it.
  - `amount` (1): times `dx` and `dy`; the one number to turn for more or less.
  - `ground` (null): the picture's own background, as `0xrrggbb`, dark or
    light. Give it: a thin stroke spread over 50 pixels has a fiftieth of its
    strength, an eye would not see it so, and only with the background known
    can the ink get it back and the background stay as it is. (On a middling
    grey with ink both darker and lighter than it, leave it out. So too where things have
    colours behind their characters: they would come out twice as bright.)
  - `alpha` (false): the picture has nothing in it in places, because it is a
    sheet over another one (a renderer with `alpha: true`). Its smear is then as
    see-through as it should be; without this it comes out as solid bars, and says so once on the
    console. **Use it** where the sheet itself is hidden while it smears, so with a smear
    everywhere (`clear` and `full` 0): `sheet.style.visibility = shutter.shown ? "hidden" :
    "visible"` (a hidden canvas can still be read). What lies behind stays sharp, as it
    should where only the sheet moves. **Don't use it** where the sharp sheet stays in view
    under its smear, as with a clear way ahead, or where what is behind it rushes past too:
    the sharp edge of a roof shows through the smear wherever that is thin. There, draw the
    sheets together on one full canvas and blur that, without `alpha`. Not needed with a `ground`.
  - `bright` (1): how much of their strength strokes keep; 0 none of it.
  - `clear` (0), `full` (0): sharp within `clear` of the way ahead, more and
    more smear from there, all of it from `full` on. Both 0: smear everywhere.
  - `middle` (0): how much of the smear the clear part gets all the same, 0 to 1.
  - `start` ([1.5, 4]): no smear shorter than the first, all of it from the
    second on, so it never pops.
  - `fine` (0.5): how many pixels to a CSS pixel it is worked out in. The first
    thing to turn down on a slow machine; 1 is finer and costs four times as much.
  - `moments` (125): how many moments at most lie over one another. Fewer cost
    a little less and leave ghosts in a long smear.
- `shutter.shown`: whether there is a smear on the screen now.

At rest, off, or with a picture of no size its canvas is hidden and nothing is
drawn. Otherwise it costs about 20 drawings of a picture half as wide and high
in CSS pixels, however long the smear; the browser's own canvas does them.

All of the picture runs the same way and as far, so it fits a camera that looks
down on things from some way off. It doesn't fit one near the ground, where
the verge runs further than the hills, or one that looks where it goes, where
everything runs outwards: that needs the depth of each character, and so a
blur worked out inside `fried-mesh` (tried, not part of fried: entry 70 in
`evolution/EVOLUTION.md`). A thing that should stay sharp away from the clear
way goes on a canvas above this one, or in `keep`.

How much at which speed is the game's to say. What felt right in a taxi game,
seen from above, with the car on a canvas over the smear (`v` in metres a
second, lengths in metres, to be turned into pixels):

```js
const clamp = (v) => Math.max(0, Math.min(1, v));
function atSpeed(v) {
  const fast = clamp((v - 18) / 40);                     // from 65 km/h on, all of it at 210
  return {
    open: 0.03 * clamp((v - 7) / 14) * (1 + 1.5 * fast), // seconds: none at walking pace; dx, dy = the picture's speed times this
    clear: 5.2 - 3.2 * fast, full: 17 - 8 * fast, middle: 0.55 * fast * fast,   // the sharp part closes in, and smears a little too
  };
}
```

Twice as long (0.06) was too much there. `examples/shutter/` is a street from 5
to 220 km/h with this in it, and buttons for a short blur, none and a long one; `node examples/shutter/build.mjs` makes it one HTML
file. Types are in `addons/fried-shutter.d.ts`.

## fried-forge.js — optional: the Forge, a site builder

```js
import { defineSection, createForge, html, raw, esc, contrast, memoryCommit, gitHubCommit } from "./addons/fried-forge.js";

const forge = createForge({
  sections: [
    defineSection({
      type: "menu", name: "Menu", shared: true,          // the same on every page
      settings: [{ id: "shop", type: "text", label: "Shop name", default: "My shop" }],
      blocks: { max: 6, types: { link: { name: "Link", settings: [
        { id: "label", type: "text", label: "Label" }, { id: "url", type: "url", label: "Link" },
      ] } } },
      css: ".forge-menu a{padding:9px}",
      render: (s, ctx) => html`<a href="${ctx.href("/")}">${s.shop}</a>
        ${ctx.blocks.map((b) => html`<a${b.attrs} href="${b.settings.url}">${b.settings.label}</a>`)}`,
    }),
    defineSection({
      type: "words", name: "Words",
      settings: [{ id: "heading", type: "text", label: "Heading", default: "Hello" }],
      render: (s) => html`<div class="forge-wrap"><h1>${s.heading}</h1></div>`,
    }),
  ],
});
let site = forge.newSite({ name: "Two Dice", pages: [
  { title: "Home", slug: "", sections: [{ type: "menu", blocks: [{ type: "link", settings: { label: "About", url: "/about/" } }] }, "words"] },
  { title: "About", sections: ["menu", { type: "words", settings: { heading: "About us" } }] },
] });
let page = site.pages[0];
page = forge.setSetting(page, page.sections[1].id, "heading", "Painted by hand");
site = forge.putPage(site, page);
const { files, problems } = forge.exportSite(site);      // files["index.html"], files["about/index.html"], ...
```

A site builder in the spirit of a shop theme editor: a site is plain data
(pages, each a list of sections, each section a type with settings and,
where its type takes them, blocks), and the Forge turns it into an
ordinary website, HTML and CSS with nothing of fried in it. Every edit
returns a new object and leaves the old one as it was, so a `state`
holding the site re-renders on reassignment and Undo is the old value.
Settings are cleaned whenever they are stored or read, so a render
function never sees a colour that isn't `#rrggbb` or a `javascript:`
link. Plain data: runs in Node and the browser.

- `defineSection(def)` -> the section type, checked. `def` is `{ type,
  name, settings, blocks?, preset?, css?, render }`: `settings` a list of
  `{ id, type, label, default, info?, ... }` (types in `SETTING_TYPES`;
  `select` takes `options: [{ value, label }]`, `range` and `number`
  take `min`, `max`, `step` and `unit`; `{ type: "header", label }`
  holds no value, a heading an editor shows between groups; `info` is a
  line of help shown under a setting; a `colour` that is the text on
  another one names it in `on`, an id or a list of them, so that `check`
  can warn when it can't be read; with no `label` the id is shown); `description` a line an editor
  shows when adding the section; `blocks` `{ types: { kind: {
  name, settings } }, max }`; `preset` `{ settings, blocks: [{ type,
  settings }] }`, what a new section starts with; `shared: true` for a
  header or footer, which `putPage` keeps the same on the
  pages where it is the same; `css`
  added to a page that uses the section (its wrapper is `<section
  class="forge-section forge-TYPE">`; `.forge-wrap` holds the page's
  width); `render(settings, ctx)` returns `html`, not a plain string
  (that is shown as text) and not a promise, with `ctx` `{ blocks,
  snippet(name, props), href(link), site, page, section, theme, html,
  esc, raw }` (each block `{ id, type, settings, attrs }`: put `attrs` on
  the block's element so an editor can find it). A `url` setting that
  leads to a page of the site (`"/about/"`) reaches `render` relative to the
  page (`"../about/"`), so the site works in a folder; put a link of your
  own through `ctx.href`. Throws on a bad type, a repeated or bad setting
  id, a select without `{ value, label }` options, `blocks` without
  `types`, or a preset block it doesn't have; warns once in the console
  about a preset setting it doesn't have or a default its setting can't
  hold.
- `createForge({ sections, snippets, themeSettings, css, lang })` -> a
  forge. `snippets` are `(props, ctx) => html` pieces sections share;
  `themeSettings` (default `THEME_SETTINGS`) become CSS variables on
  `:root` (`colour_accent` is `--colour-accent`; a `select` option's
  `css`; a range with `unit: "px"`). On the forge: `newSection(type,
  settings?, blocks?)` (`blocks` in place of the preset's),
  `newBlock(type, kind, settings?)`, `newPage({ title, slug, description,
  sections })` (each section a type, or `{ type, settings, blocks }`),
  `newSite({ name, url, icon, picture, pages, theme })` and
  `loadSite(json)` (cleaned; unknown sections and blocks dropped; throws
  when it isn't a site); edits, each giving back the very same object when
  nothing changed: `addSection(page, type, at?, settings?, blocks?)`,
  `removeSection`, `moveSection(page, id, by)`, `duplicateSection`,
  `setHidden`, `setSetting(page, sectionId, key, value)`, `addBlock`
  (refused past the type's `max`), `removeBlock`, `moveBlock`,
  `duplicateBlock(page, sectionId, blockId)` (the same limit),
  `setBlockSetting(page, sectionId, blockId, key, value)`,
  `putPage(site, page)` (a `shared` section changed on it changes on
  every page that has the same one, unless it is hidden; one that is new on
  it starts as the site has it), `sharedWith(site, sectionId)` (the pages
  such a change goes to),
  `removePage(site, pageId)`, `setPageInfo(page, { title, slug,
  description })` (an address that comes out empty isn't taken: only the home page has an
  empty one, and a title such as "О нас" gives a new page an address made
  from its id), `setPageAddress(site, pageId, slug)` (the address, and
  every link to it), `setSiteInfo(site, { name, url, icon, picture })`
  (`url` is where it will be live, which the picture of a shared link
  needs; `picture` is that picture, else the first photo on the page;
  `icon` the browser tab's, else the name's first letter), `setTheme(site,
  key, value)`; `check(site)` (`{ level, message }`: errors for
  no home page, two pages at one address, a page in the site's own forge
  folder; warnings for no sections or title, for links to pages that don't
  exist and for colours that can't be read); `sectionTypes()` (what an editor's Add menu lists) and
  `sectionType(type)` (one of them; an unknown type throws); `checkLink(site, page, url)` (what is wrong with one link, or "");
  `renderSection(site, page, section, { preview })`;
  `renderPage(site, pageId, { preview, extraHead })` (a whole document;
  `preview` keeps hidden sections, hidden, and marks sections and blocks
  with `data-forge-section` / `data-forge-block` and their names with
  `data-forge-name`, and shows an error in a `render` in its place, where
  otherwise it is thrown with the section's name); `pageHref`;
  `exportSite(site)` (`{ files, problems }`: `index.html`,
  `<slug>/index.html`, `"404.html"` (the page with the address `404`, else a
  plain one between the home page's shared sections), each photo once in
  forge/pictures/ as `{ base64 }` where the other files are text, and the
  site's data as forge/site.json; all of it is public, so a hidden section
  isn't in any of it, only its id);
  `openPublished(data, ...copies)` (forge/site.json opened again, with the
  hidden sections put back from sites this editor has, such as its draft:
  `{ site, missing }`, `missing` counting hidden sections none of them has);
  `diffSites(before, after)` (what a visitor could notice: pages added,
  removed or changed, sections added, removed, edited, hidden or shown,
  moved, the theme); `describeChanges(diff)` (a commit
  message); `publish(site, published, { commit, message, force, base })`
  (async: refuses with `{ ok: false, reason }` on a check error, no change
  or, with reason `"stale"` and a `message`, when someone else published
  since; else calls `commit({ files, message, deleted, base })` and returns
  `{ ok: true, commit, diff, files, message, deleted, base }`). Keep the
  `base` it returns beside your copy of the published site and pass it to
  the next publish; left out, it is worked out from `published`.
- `html` -> a tagged template that escapes every value put into it;
  arrays are joined, `null`, `undefined` and booleans put in nothing, and
  `html` or `raw` goes in as it is.
- `raw(text)` -> HTML to put in unescaped. Only for HTML you wrote.
- `esc(value)` -> text escaped for an element or a quoted attribute.
- `safeUrl(value, fallback)` -> http(s), mailto, tel or a path on the
  site; `www.example.com` gets `https://` and `me@example.com` gets
  `mailto:`; anything else (`javascript:`, `data:`, `//host`) gives
  `fallback`.
- `safeImage(value, fallback)` -> what `safeUrl` allows (not mailto or
  tel) plus `data:image/...`.
- `safeColour(value, fallback)` -> `#rrggbb`, from `#rgb` too.
- `contrast(a, b)` -> how well one `#rrggbb` reads on another, 1 to 21;
  text needs 4.5.
- `slugify(text)` -> a page address: lower case, dashes, `/` between parts.
- `cleanSetting(def, value)` and `cleanSettings(defs, values)` -> values
  cleaned to their settings (a missing or bad one takes the default).
- `SETTING_TYPES`, `THEME_SETTINGS` -> the setting types, and the theme a
  forge has when given none.
- `publishedMark(text)` -> the short mark of a published forge/site.json
  that `base` holds, for an editor that opens the live one.
- `memoryCommit({ now, files })` -> a commit function that keeps commits in
  memory (`.log`, `.files`; `files` is what it starts with) and sends
  nothing: for tests and a pretend Publish.
- `gitHubCommit({ owner, repo, branch, token, fetch, api, author })` -> a
  commit function that makes one commit on `branch` through GitHub's REST
  API (ref, the photos that aren't there yet, tree with the files and
  deletions, commit, ref moved). Given a
  `base`, it first compares the branch's own forge/site.json with it and
  throws an error whose `code` is `"stale"` when another version is there
  (a server in the middle must pass that on, for `publish` to report). The
  token must never reach a page: run it on a small server (or a Netlify
  function) the editor calls. Netlify, watching the repo, then builds the
  site.

`examples/forge-editor/` is the editor: a made-up miniatures shop (nine
section types in `sections.js`), the settings drawn in fried's character
look, the real site beside them on a computer and above them on a phone,
updated a section at a time as you type; a tap on a section in the
preview opens it and frames it there with its name. On a phone the
preview stays at the top while the settings scroll under it. Sections are
added below the one you are on or above the footer, moved in a Move mode,
copied, hidden and removed; Undo and Redo cover every edit, one action at
a time. The header, footer and announcement are the same on every page; a
new page starts with them, its address follows its title until it is live,
and a button puts it in the menu. A link is picked from the site's pages
or typed, and follows when a page's address changes. The Site tab has the
name, colours and type, what search engines and shared links show, the
whole site saved to a file or opened from one, and an empty site to start
from. A photo is made smaller in the browser (1600 px on the long side).
Save draft keeps the draft, pictures and all, in the browser's IndexedDB
(or localStorage, with less room, where there is none), says so when it
can't, and asks when another tab has saved a different draft since. Inside
a sandboxed frame, where the browser keeps the preview's page apart, the
two talk by message instead. Publish lists what changed and asks before it commits (with
`memoryCommit`: it only pretends). Hidden sections stay in that browser:
they come back when the site is opened there, and nobody else gets them.
`node examples/forge-editor/build.mjs`
makes it one HTML file, in its own `dist` folder (or at a path you give
it).

## fried-brain.js — optional work log across projects, read back by an AI

```js
import { createBrain, brainTools, readBrainLog, brainLine, brainProblem, brainId, projectTitle, estimateTokens, slugify, BRAIN_TYPES } from "./addons/fried-brain.js";
```

A record of what's happening across projects that a new AI session reads
instead of re-reading a codebase: where each project stands (a handoff),
what's open (tasks), why things are the way they are (decisions and
gotchas), what was done (sessions, the work log) and notes. Reads are
synchronous, from fried-db collections in memory, so a fried page
re-renders on every change. Every write is also handed to `onWrite`
listeners as the whole new record, which is all an append-only log on disk
needs: a session can read a file, not a browser's IndexedDB.
`examples/brain/` keeps one in a JSONL file and serves it to a page, over
HTTP and as an MCP server. Plain data: runs in the browser or Node.

- `createBrain({ db, name, now, source, around })` -> a brain. `db` is a fried-db
  database with `projects` and `entries` collections (one named `name` is
  made when left out; call `brain.init()` in a browser to load and keep it
  in IndexedDB). `now` is the clock, for tests; `source` is written on
  entries that don't name one. Times only move forward within one brain.
  Every write runs inside `around(write)`: a store that shares its file takes
  a lock there and reads what others wrote first.
  - `project(ref, { name, aliases, paths })` registers or changes a
    project (its id is a slug); aliases and folder path suffixes are added
    to those it has. A project first named by a whole folder path is called
    by its last folder. `findProject(ref)` by slug, name or alias;
    `projectFor(cwd)` by the longest registered path a working folder ends
    in or sits under; `need(ref)` by any of these, and throws, naming the
    projects there are, when there is none. A folder nobody registered
    stands for the project of the same name when that one has no paths. `projects()` lists each with its entry count, open
    tasks, latest handoff and last activity, most recently active first.
    `overview({ days = 30, maxChars = 3000 })` is one line a project
    active in that time.
  - `add({ type, project, title, body, tags, status, source, ts, id })`
    -> the entry. An unknown project is registered on the way; a task
    starts `open` (`open`, `doing`, `done`, `dropped`); tags go lower case,
    once each. `log`, `handoff`, `task`, `decide`, `note` are
    `(project, title, body, extra)` shortcuts for each type.
  - `get(ref)` by id or by the start of one (throws when more than one id
    starts that way); `update(ref, { title, body, tags, status, project })`
    (anything else throws; null when there is no such entry); `done(ref)`;
    `remove(ref)`.
  - `list({ project, type, status, tag, since, limit = 50 })` newest first;
    `status: "active"` is open or doing. `project` also takes a folder.
  - `search(query, { project, type, status, limit = 10 })` -> `[{ id,
    type, project, title, status, ts, score, snippet, partial? }]`. Every
    term must be found: words match the start of a word, stemmed (so
    "handoffs" finds "handoff"), joined words also by their parts
    ("fried-db" by "db"), and a "quoted phrase" as written. Title hits
    count most, then tags, then the body; a word that few entries have
    counts more than a common one; newer entries edge ahead. When nothing
    has every term, those with the most and rarest of them come back marked
    `partial`, so a question in whole sentences works too.
  - `context(ref, { maxChars = 6000, sessions = 8, notes = 5, tools })` ->
    `{ project, text, ids, chars, tokens, truncated }`: the briefing to read
    before starting on a project, in markdown: the latest handoff, the titles
    of others from the two days before it (sessions side by side), open tasks
    (doing first), decisions and gotchas, work since the handoff, notes. The
    handoff may take half the room and the others have a share each; what one
    leaves goes to the rest in that order, so nothing is crowded out and no
    room is wasted. A handoff too long for it keeps its start and its end
    (put what's next last). When all of it fits, more of each text is shown.
    What is left out is counted with the call that reads it, or in a "No room
    for" line when a whole part is; `text` is never longer than `maxChars`
    (400 at least). Those calls are the functions here, or the tools
    (`brain_show { id }`) with `tools: true`; `overview` takes it too.
    `ref` may be a working folder.
  - `changesSince(cursor)` -> `{ entries, projects, cursor }`: what came
    into this brain after the cursor, oldest first: changes made here, and
    merged records, which carry the time they were `taken` beside their own
    times. Pass the cursor back next time.
  - `load({ projects, entries })` replaces everything (no listeners told;
    tags written as one text or a time as a number are put right);
    `merge({ projects, entries })` takes each record that is new here or
    later than ours and tells the listeners, returning how many; when one
    has something wrong with it, it throws and takes none;
    `toJSONL()` is every record, one line each (a compacted log).
  - `onWrite(fn)` -> a function that stops it; `fn({ kind, record })` for
    every write, `kind` `"project"` or `"entry"`. A removal is `{ id,
    removed: true }`; a project record carries `kind: "project"`.
  - `entries` and `projectList` are the live arrays; `db` the database.
- `brainTools(brain, { write = true })` -> tools `{ description, input,
  run }` for fried-tools' `createToolRegistry`: `brain_projects`,
  `brain_overview`, `brain_context` (a project or `cwd`, `max_chars`),
  `brain_search`, `brain_list`, `brain_show`, `brain_changes`, and unless
  `write` is false `brain_add`, `brain_update`, `brain_project`. Their
  answers are kept short: bodies over 300 characters are cut in lists
  (`brain_show` has them whole), `brain_changes` gives 50 at a time (`more`
  says how many are left for the next cursor). An argument a tool doesn't
  take, or a project there is none of, is an error that says what to send.
- `readBrainLog(text, before?)` -> `{ projects, entries, bad, badLines,
  lines }`: an append-only log read back (`before`: what it gave for the
  lines ahead of these, to read only what was added); the last line for an id wins, a removal takes
  it away, and a line that is not a record (a write cut short) is counted
  in `bad`, kept in `badLines` and skipped. `brainLine(record)` is one record
  as a line. `brainProblem(record)` is what is wrong with a record from
  elsewhere (no id, no title, no project, an unknown type), or `""`.
- `brainId(type, now)`: `"<s|h|t|d|n>-<base-36 time><4 random>"`.
  `estimateTokens(text)`: a quarter of its characters, rounded up.
  `slugify(text)`: lower case letters (of any script, accents dropped) and
  digits joined by hyphens; over 48 characters it is cut and ends in a short
  hash of the whole. `projectTitle(project)`: its name, or the last folder of
  a name that is a whole path.
  `BRAIN_TYPES`: `["session", "handoff", "task", "decision", "note"]`.

## fried-reel.js — optional runs of timed shots

```js
import { createReel } from "./addons/fried-reel.js";
```

A cut scene, a title sequence, a tutorial that plays itself: moments that
each last so long, things that happen at points in them, played once,
skippable, saying when they are over. It draws nothing and owns no clock;
step it from your loop and ask it where it is. Plain data: runs in Node.

- `createReel(shots, { onCue, tail })` -> `{ play, skip, step, at,
  playing, time, length }`. `shots` are `{ dur, cues: [[u, name], ...] }`
  (anything else on a shot is yours): `dur` in seconds, a must; a cue at `u`
  (0..1) of the way through its shot. `play(onDone?)` starts from the beginning; `step(dt)` moves it on,
  firing `onCue(name, shot, index)` once for every cue it passes, in
  order, and ends it `tail` seconds after the last shot; `skip()` ends it
  now; `onDone` runs once either way. `at(time?)` -> `{ index, shot, u,
  local, start }`: which shot, how far through it (0..1), how many seconds
  into it, and when it starts. (Once it is over, or before it has begun,
  `at()` is the first shot's start: draw it only while `playing`.)

## fried-tape.js — optional grid frames recorded once, played back cheaply

```js
import { createTapeWriter, readTape, gzip, gunzip } from "./addons/fried-tape.js";
```

Some pictures cost more to work out than a frame allows (a `fried-march`
scene at a fineness no machine draws thirty times a second). If the
picture is the same every time, record it once, offline, at whatever
fineness and frame rate you like, and play the recording: a frame is the
cells that changed, written into a `fried-grid` buffer, and the renderer
draws only those. Plain data: runs in Node.

- `createTapeWriter({ cols, rows, fps = 30, bits = 5, keyEvery = 30 })` ->
  `{ add, finish, frames }`. `add(grid, x?, y?)` records the `cols` x `rows`
  region of a buffer whose top left is at (x, y) as the next frame (cells
  past the buffer's edge are blank); `finish()` returns the tape as bytes.
  Each cell's glyph and ink are kept (not its paper), inks to `bits` a
  channel (5 by default: what fried-grid's renderer keys on; 8 for the
  picture to the last bit). Between whole frames (the first, every
  `keyEvery`, and any frame that is smaller whole, a cut) only the cells
  that changed are kept, runs of the same cell as one.
- `readTape(bytes)` -> `{ cols, rows, fps, frames, seconds, frameAt,
  draw }`. `frameAt(seconds)` is the frame shown then; `draw(frame, grid,
  x?, y?, paper?)` writes that frame with its top left at (x, y), on the
  paper given (or leaving each cell's), going on from the frame drawn last
  or from the nearest whole frame at or before it. It throws on bytes
  that are not a tape, a tape cut short or still gzipped, or another version.
- `gzip(bytes)`, `gunzip(bytes)` -> promises of bytes, over the
  CompressionStream every browser and Node 18+ has: a tape for the wire.
  `gunzip` gives bytes that are not gzipped back as they are (a server may
  have had the browser unpack a `.gz` file on the way).

## Server addons (addons/server/) -- Node only

Four optional modules for a small local Node server, the half of an app
that isn't in the browser: state on disk, an HTTP server, a tool registry
an AI can call, and child processes. Node built-ins only, no npm
dependencies, ES modules. They were extracted from Orchestra's composer
with its behaviour unchanged (see `docs/MERGE.md`). `npm run build`
doesn't type-check them (`jsconfig.json` has no Node types; they're in its
`exclude`), and none of them imports `fried.js`. A consumer copies them
with `tooling/fried-sync.mjs`: a `targets` entry with `"flat": true` in
the consumer's fried.json puts `addons/server/fried-score.js` at
`<dest>/fried-score.js`.

All of them together, a page and an AI working on the same notes
(`server.mjs`):

```js
import { createScore, token } from "./addons/server/fried-score.js";
import { createAppServer, createSseHandler } from "./addons/server/fried-serve.js";
import { createToolRegistry, createToolHttpHandlers, str, obj } from "./addons/server/fried-tools.js";

const score = createScore({ dir: "state", initialState: () => ({ notes: [] }) });
const agent = {
  add_note: {
    description: "Write a note down.",
    input: obj({ text: str("the note") }, ["text"]),
    run: ({ text }) => { score.state.notes.push(text); return score.emit("note", text); },
  },
};
const tools = createToolHttpHandlers(createToolRegistry("notes", { agent }));

const key = process.env.NOTES_TOKEN || token();
const app = createAppServer({
  port: 7777,
  auth: (sent) => (sent === key ? { role: "agent" } : null), // a role the registry has
  staticDirs: [{ prefix: "/", dir: "public" }],              // open to anyone who can reach the port
  routes: {                                                  // all under /api/, so all need the token
    "GET /api/tools": tools.handleList,
    "POST /api/call": tools.handleCall,
    "GET /api/events": createSseHandler(score),              // new EventSource("/api/events?token=...")
  },
});
const { url } = await app.listen();
console.log(`${url}/?token=${key}`);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { score.flush(); process.exit(); });
```

and the same tools for an MCP client, a second file the client starts
itself (`claude mcp add notes -- node mcp.mjs`), with the same token:

```js
import { createMcpStdioServer } from "./addons/server/fried-tools.js";
createMcpStdioServer({ url: "http://127.0.0.1:7777", token: process.env.NOTES_TOKEN, serverInfo: { name: "notes", version: "1.0.0" } });
```

## fried-score.js — one JSON file of state plus an event log

```js
import { createScore, id, token } from "./addons/server/fried-score.js";
```

- `createScore(dirOrOptions)` -> `{ state, save, flush, emit, taskLog,
  readTaskLog, since, subscribe }`. Pass a state folder, or `{ dir,
  scoreFile = "score.json", eventsFile = "events.jsonl", logsDir = "logs",
  ringSize = 3000, debounceMs = 150, skipLogTypes = ["log"], initialState }`.
  Reads score.json back on start (or calls `initialState()`) and reloads
  the newest `ringSize` events, skipping a corrupt line. It throws, naming
  the file, when score.json can't be read; it never starts over by itself.
  - `state`: the live object; mutate it, then call `save()` (`emit` saves
    too). `score.state = other` works, but a `state` taken out before then
    is the old object.
  - `save()` writes it after `debounceMs` (one write for many changes);
    `flush()` writes it now: call it before `process.exit()`, or the last
    changes are lost. Both write a `.tmp` file and rename it, so a crash
    never leaves half a file.
  - `emit(type, text, extra?)` -> the event `{ seq, at, type, text,
    ...extra }`: appended to the events file (unless its type is in
    `skipLogTypes`), kept in the ring, passed to every subscriber. An event
    that can't be JSON throws and is not kept; a subscriber that throws is
    printed, and the others still get theirs.
  - `since(seq)` -> the ring's events after `seq`; `subscribe(fn)` -> an
    unsubscribe function.
  - `taskLog(id, line)` / `readTaskLog(id, tail = 200)`: one text log per id
    under `logsDir`.
  - One process may use a folder. A second one loses the first's changes, and
    is told so once on the console.
  - events.jsonl is never cut: only its end is read at the start, so its size
    costs disk space, not time. Move it away while the process is stopped.
- `id(prefix)` -> `"<prefix>-<base-36 time><4 hex>"`, never twice the same
  from one process.
- `token(bytes = 24)` -> a random hex string (48 characters by default).

## fried-serve.js — a localhost HTTP server with routes, auth and SSE

```js
import { createAppServer, serveStaticDir, createSseHandler, readJsonBody } from "./addons/server/fried-serve.js";
```

- `createAppServer({ host = "127.0.0.1", port = 7777, allowedHosts, routes,
  staticFiles, staticDirs, auth, unauthError, maxBodyBytes, notFound })` -> `{ server,
  listen, close, send, readJsonBody }`. A request whose `Host` header isn't
  allowed gets 403 (a DNS-rebinding guard): localhost, 127.0.0.1 and `host`
  itself are, on this port, unless `allowedHosts` names others instead
  (`"my-pc.local"`, or with a port `"my-pc.local:7777"`). To open it on a
  phone, use `host: "0.0.0.0"` and put this computer's address on the
  network, which is what the phone asks for, in `allowedHosts`, beside
  "localhost" if that should go on working. The token
  comes from `Authorization: Bearer ...` or `?token=` (`null` when none was
  sent); `auth(token, req, url)` returns the caller (`who`, an object whose
  `role` the routes and tools go by) or nothing. `routes` keys are `"GET /api/state"` or a
  bare `"/api/health"`; a value is a handler or `{ handler, auth, role,
  unauthError }`. Paths starting with "/api/" need a caller unless `auth: false`
  (401), other paths only with `auth: true`, and `role` limits a route to
  those roles (403). A route that needs no caller can be posted to by any
  website open in the same browser: keep what changes something behind the
  token. A handler gets
  `{ req, res, url, path, query, who, body, send }` (`await body()` parses
  the JSON body) and must answer: return a value to send as JSON with 200,
  call `send`, or write to `res`. A thrown error is a 400 with its message (a
  `TypeError` or `ReferenceError` is printed on the console as well, with its
  place). `listen()` resolves `{ port, url }` (port 0 picks a free port) and
  rejects when the port is taken.
  - `staticFiles` is `{ "/app.js": { file, type?, transform? } }`, one file
    an address; `transform(text)` changes it on the way out. `staticDirs` is
    a list of `serveStaticDir` options, below. Both are open to anyone who
    can reach the port, with no token. A route or a file declared at an
    address wins over a folder that covers it, so a folder may be served at
    "/" beside the routes.
  - `ctx.send` is bound to the request's response (0.5.0):
    `send(code, data, type?, headers?)`, which is the `ctx.send(code,
    data)` that `createToolHttpHandlers` calls, so its handlers plug
    straight into `routes`. The older `send(res, code, data, type?,
    headers?)` form still works: a first argument that is a response is
    used as the target.
  - `notFound` (0.5.0) is a route spec, a handler or `{ handler, auth,
    role, unauthError }`, used when no route matches, after static files
    and folders. It goes through the same auth and role checks as a
    route, so `{ auth: true, handler: () => ... }` answers 401 to an
    unknown path without a token and runs the handler with one. Without
    it an unknown path is a 404 `{ error: "not found" }`, as before.
- `serveStaticDir({ prefix, dir, types, cacheControl })` -> `(req, res,
  pathname) => boolean`: serves files under `dir` for GET/HEAD (index.html
  for an address that ends in "/"), only with an extension listed in `types`
  (`{ ".html": "text/html; charset=utf-8" }`; left out, the usual page,
  script, style, picture and font files, but not .json), and answers 404 for anything that
  escapes `dir` (`..`, encoded slashes, symlinks out). A raw URL that
  starts with `prefix` but whose dot segments normalise out of it (a
  request for `/ui/../api/health` under the prefix "/ui/") is an escape too and
  gets the 404 (0.5.0); before, it returned `false` and the normalised
  path reached the routes.
- `createSseHandler({ since, subscribe, pingMs = 20000 })` -> a route
  handler streaming server-sent events: first every event after `?since=`
  (or after the last one the browser got, when it reconnects), then live
  ones. `subscribe(fn)` must return a function that unsubscribes. Plugs
  straight into a `createScore` store. A page that has read nothing for 30
  seconds is let go; it reconnects by itself and gets what it missed, as far
  back as the store's ring goes.
- `readJsonBody(req, maxBytes)` -> the parsed body (`{}` when empty);
  throws past `maxBytes` (6,000,000 by default; `maxBodyBytes` in
  `createAppServer`).

## fried-tools.js — one tool declaration for HTTP, MCP and docs

```js
import { createToolRegistry, createToolHttpHandlers, createMcpStdioServer, str, num, bool, arr, obj } from "./addons/server/fried-tools.js";
```

A tool is `{ description, input, run }` (`input` is a JSON schema of type
"object", so `obj({...})`, not the bare properties; `run(args, caller)` may
be async). `input` tells the AI what to send; nothing checks it, so `run`
must cope with an argument that is missing or of another type. When it fails
on a missing required one, the error names it. An answer goes over MCP as
JSON; for one that is words to read, add `asText: (result) => result.text`
and the AI gets them as they are, without `\n` and quotes. Declare tools grouped by role, as plain object
literals (`const master = { roll_call: { ... } }`), so `npm run map` lists
them and `addTool`/`setToolDescription`/`setToolInput` (Patch API below)
can edit them by name.

- `createToolRegistry(name, tools, { wrapForCaller, fallbackRole }?)` -> `{ name,
  forRole, listForRole, call, register, unregister, replace, roles,
  toMarkdown }`. `tools` is a role map (`{ master: {...}, musician: {...}
  }`), a flat map whose tools may list `roles`, or an array of `{ name,
  ... }`. A tool without a string `description` and a `run` function is
  refused when declared; a missing `input` becomes `obj({})`.
  - `forRole(role, callerOrTask)`: the role's tools with `run` bound to
    that caller; `listForRole` gives `{ name, description, inputSchema }`.
  - `call(role, tool, args, caller)`: runs one; an unknown tool throws an
    error with `status` 404 and `code` `"ENOTOOL"`.
  - `register`/`unregister`/`replace` change tools at runtime, without new
    HTTP handlers or a restart; `toMarkdown()` renders the reference.
  - `fallbackRole` (0.5.0): a role with no tools of its own gets this
    role's tools in `forRole`, `listForRole` and `call`, instead of only
    the shared ones (e.g. `fallbackRole: "musician"` gives every
    non-master caller the musician tools). The caller keeps its own role;
    `wrapForCaller` is given the fallback role. It must name a role that
    has tools, or `createToolRegistry` and `replace` throw a `TypeError`.
    Roles that have tools are unaffected, and without the option nothing
    changes.
- `createToolHttpHandlers(registry)` -> `{ handleList, handleCall }`,
  route handlers for `GET /api/tools` and `POST /api/call` (`{ tool, args
  }`): 200, 404 for an unknown tool, 400 when it throws, 401 without a
  caller.
- `createMcpStdioServer({ url, token, serverInfo, instructions, ... })`
  -> `{ handleMessage, close }`: an MCP server over stdio (newline JSON-RPC)
  that answers `tools/list` and `tools/call` by asking that HTTP server,
  so it holds no tool logic and always shows the current tools. Nothing else
  in that process may print to stdout: log with `console.error`. When that
  server is down, the list holds one tool, `composer_status`, whose
  description says why, and the client is told to ask again once it is up.
- `str(description)`, `num(description)`, `bool(description)`,
  `arr(description, items?)`, `obj(properties, required?)`: JSON-schema
  shorthands for `input`.

## fried-proc.js — child processes for AI CLIs and checks

```js
import { spawnLineProcess, killTree, lineReader, limitHit, resetTime, sanitizeOutput, tailOutput, RATE_LIMIT, RESUME_FAILED, sessionIdOk } from "./addons/server/fried-proc.js";
```

- `spawnLineProcess({ command, args, cwd, env, adapter, resumeId,
  onRawLine, onParsedLine, onSession, onSpoke, onLimit, onResumeFailed,
  onClose })` -> `{ child, kill, state }`: spawns a CLI and reads stdout and
  stderr line by line (`{`-lines parsed as JSON). A usage-limit line, or a
  failed resume when `resumeId` is set, calls its callback and kills the
  process tree. `onClose` gets `{ code, limit, resumeFailed, badResume,
  startError, spoke, sessionId, finalText }`. A callback that throws never
  breaks the run; its error is printed once.
  - `env` replaces the child's environment, PATH included: pass
    `{ ...process.env, MINE: "1" }`. There is no time limit; set your own:
    `setTimeout(run.kill, 60_000)`. `kill()` asks the child to end, and makes
    it end 10 seconds later.
  - `onParsedLine(line, stream, { flushed })`: the adapter parser's
    non-blank lines as they stream, with `{ flushed: false }`, then on
    close whatever `parser.flush()` returns, unfiltered, with `{ flushed:
    true }` (the third argument is new in 0.5.0, so a caller can cap
    streamed lines without also capping the flushed ones; two-argument
    callbacks keep working).
- `killTree(child, { sync, signal }?)`: ends a child and, on Windows,
  everything it started (`taskkill /T /F`). `sync: true` blocks there until
  it's done; elsewhere it sends SIGKILL to the child's process group, which
  is everything it started when it was spawned with `detached: true`.
- `lineReader(stream, onLine)`: UTF-8 lines, keeping a partial line until
  its newline arrives (or the stream ends).
- `limitHit(adapter, line, obj, stream)` -> `true` when an output line
  reports a usage limit (an adapter may supply its own test); `RATE_LIMIT`
  is the default pattern.
- `resetTime(line, now?, defaultMinutes = 30)` -> a `Date`: when that
  limit resets, read from the error text ("try again in 3h 20m", "resets
  at 14:30", "retry-after: 90", a full date), else `defaultMinutes` from now.
- `sanitizeOutput(text)` strips ANSI/OSC sequences, `\r` redraws and
  control characters; `tailOutput(text, { maxLines = 60, maxBytes = 4096
  }?)` -> the sanitized last lines.
- `RESUME_FAILED`: the pattern for "that conversation doesn't exist";
  `sessionIdOk(id)` -> `id` when it's a safe session id, else `null`.

## Patch API (tooling/patcher.js), for making a small change afterward

- `setProp(source, key, propName, newValueSource, within?)` -- set or add a
  prop on the `ui(...)` call with this `key`. `propName` may be a plain
  identifier (`class`) or a hyphenated attribute name (`data-testid`,
  `aria-label`) -- both are quoted correctly in the output either way.
  `newValueSource` is raw JS **source text**, not a data value -- a string
  prop needs `JSON.stringify(value)` passed in (`'"task-toolbar"'`, not
  `"task-toolbar"`), or the plain string gets spliced in unquoted and
  produces syntactically-valid-but-wrong JS (you get a warning, see
  Diagnostics below, but the edit is made; see also
  `docs/known-limitations.md`). Use `setProp` directly only when the
  value genuinely needs to be source (an arrow function, a `cssVar(...)`
  call, any other non-literal expression) -- for a plain data value, use
  `setPropValue` instead.
- `setPropValue(source, key, propName, dataValue, within?)` -- same
  addressing as `setProp`, but takes a plain JS **data value** (a string,
  number, boolean, `null`, `undefined`, a plain object/array) and
  serializes it correctly itself, sidestepping the raw-source-text
  landmine above entirely. Throws a `PatchError` immediately if
  `dataValue` is a function, `BigInt`, or `Symbol` -- those have no safe
  data serialization, so this refuses rather than producing something
  misleading; pass their source text to `setProp` instead.
- `setChildText(source, key, oldText, newText, within?)` -- replace a
  text child of the `ui(...)` call with this `key`: in its children array
  (`["Add Task"]`), on its own (`"Add Task"`), or on one side of a
  condition (`[busy ? "Saving" : "Save"]`). The quotes stay as they were.
- `addChild(source, key, newChildSource, place?)` -- add a child
  (given as JS source text) to the `ui(...)` call with this `key`: last, or
  where `place` says, `{ before: "save" }` or `{ after: "title" }` (a child
  named as `removeChild` names one, below). `place` may also be a plain
  `within` string, or `{ within, before }`. Works
  whether the children argument is an inline array literal (inserted into
  directly, `[...].filter(Boolean)` too) or a reference to a
  `.map()`/variable/condition (rewritten in place as `[...(expr),
  newChild]` without touching wherever that expression was originally
  built).
- `removeChild(source, key, matcher, within?)` -- remove one child from the
  `ui(...)` call with this `key`. `matcher` is, tried in this order: the
  exact value of a text child; the `key` of a nested `ui(...)` child; a
  string handed to a helper call (`"save"` finds `btn("save", "Save",
  save)`); or the child's own source text (`"footer()"`). A child behind a
  condition (`more ? ui("button", { key: "more" }) : null`) goes with its
  condition; when the other side of the condition is another element, that
  stays and this side becomes `null`.
- `replaceChild(source, key, matcher, newChildSource, within?)` -- same
  lookup as `removeChild`, but overwrites the matched child with new
  source text, any expression. **To wrap a child**, pass a function: it is
  given the child's source and returns the new one:
  `replaceChild(src, "page", "list", (old) => \`ui("section", { key: "box" }, [${old}])\`)`.
  A condition round the child stays.
- `moveChild(source, key, matcher, { before | after, within? })` -- reorder:
  `moveChild(src, "bar", "save", { before: "undo" })`. The child's own
  comments move with it.

  **`within` (all the ops above, optional):** where to look when a key is on
  more than one element: the name of a function, or the key of an element
  round the one you mean. Such a key is completely normal (two `.map()`
  templates each with a `"label"`, a form whose fields each have an
  `"input"`). Without `within`, `setChildText`, `removeChild`,
  `replaceChild` and `moveChild` take the one that has the child you named;
  otherwise the patch goes to the *last* one in the file, and says so with
  a `console.warn` that gives the lines and what to pass:
  `setProp(source, "label", "class", '"bold"', "renderCategory")`. `npm
  run map` lists every such key (see below).
- `addStatementAfter(source, afterName, newStatementSource)` -- insert
  a new statement right after the one that declares `afterName`: a
  `const`, a function, a class, or an imported name (then after the last
  import).
- `removeStatement(source, name)` -- remove a `const <name> = ...` or
  `function <name>(...) {}`, `export`ed or not, with the comment right
  above it. The delete-counterpart to `addStatementAfter`. Warns when the
  file still uses the name.
- `setConst(source, name, newValueSource)` -- give a `const` (or `let`) a
  new value in place: `setConst(src, "BUDGETS", "[1000, 4000]")`. Source
  text, like `setProp`'s value.
- `addImport(source, names, from)` -- add names to the file's import from
  `from`, or a new import after the last one:
  `addImport(src, ["css", "uid"], "./fried.js")`. `"a as b"` works; a name
  that is already imported from there is left alone.

  These four (and the function ops below) look at the top of the file
  first, then inside its functions: a name declared in one function only is
  found there too, so an app built by one `createApp(...)` function can be
  patched like any other. A name declared in several functions is refused,
  with the lines.
- `replaceFunction(source, name, newFunctionSource, within?)` -- overwrite a
  whole function with new source text, signature and body both, whatever
  shape the file has it in. `name` finds `function send() {}`, `const send =
  () => {}`, `const send = action("send", () => {})` (by the const's name
  or the action's), `{ setTab: action("appSetTab", ...) }` (by either), a
  tool (its `run`) and a route (`"GET /api/state"`, its handler). Pass the
  function alone: `function send(e) { ... }` for a declaration, `(e) => {
  ... }` for the others; what stands round it (`export`, `const send =`,
  `action("send", ...)`) stays. `within` names the function to look in when
  the name is used more than once. Coarser than the other ops on purpose:
  for a function whose internals change substantially, "just give me the
  whole new function" is the clean way to say it.
- `addTemplateChild(source, fnName, newChildSource, place?)` -- add a child
  to the `ui(...)` call a render function returns, found by
  the *function's* name rather than a `key` -- e.g. "add a
  delete button to every row" -- since a `.map()` template's own wrapper key is
  necessarily dynamic (`key: "item-" + it.id`, needed by the runtime to
  track per-item identity) and therefore never reachable by `key`, the way
  every other op above addresses its target. Requires the template to be
  a named function (`function fnName(item) { return ui(...); }` or `const
  fnName = (item) => ui(...)`), not an inline arrow in the `.map()` -- see
  CLAUDE.md's "Named render templates" convention.
  `place` and the children's shapes are as in `addChild`. Only
  recognizes a function whose last own `return` is a bare `ui(...)`
  call; anything built up across several statements first throws a
  specific error rather than guessing -- use `replaceFunction` or edit it
  directly for those. A function that also returns another element early
  (a closed row, say) gets a warning that names that line.
- `setTemplateProp(source, fnName, propName, newValueSource)` -- same
  addressing as `addTemplateChild`, but sets a prop on the template's own
  wrapper instead of adding a child -- e.g. "give every card a `class`".
  Refuses to touch `propName === "key"`: that expression is load-bearing
  for the runtime's identity tracking, not a cosmetic prop, so this
  refuses rather than risk silently breaking reconciliation.
  `newValueSource` is raw source text, same caveat as `setProp` above.
- `setTemplatePropValue(source, fnName, propName, dataValue)` -- the
  `setPropValue` counterpart for template wrapper props: same addressing
  as `setTemplateProp`, but takes a plain data value instead of source
  text, with the same serialization and refusal rules as `setPropValue`.
- A template nesting another named template inside its own body (a
  category template that renders `cat.items.map(renderItem)`) needs no
  special handling here -- `addTemplateChild`/`setTemplateProp` (and their
  `...Value` counterparts) address the outer and inner template
  independently by their own function names regardless of nesting, since
  the addressing scheme is flat, not tree-shaped. `tooling/fried-map.mjs`'s
  `T:` line reports nesting when it's present, purely for visibility.
- `setCssRule(source, varName, ruleName, declText)` -- set or add one
  rule's declaration on a `const <varName> = css({...})` call.
  `declText` is a plain CSS declaration **string** (`"padding: 8px
  16px;"`), what goes between the braces, not source text;
  passing a non-string throws immediately.
- `removeCssRule(source, varName, ruleName)` -- remove one named rule from
  a `const <varName> = css({...})` call. Delete-counterpart to
  `setCssRule`.
- `renameSymbol(source, oldName, newName, within?)` -- rename a
  variable/action/function: its declaration and every place that reads it.
  The one renamed is the file's own (top-level or imported) name; a
  parameter or local that happens to be called the same is another variable
  and stays. When only functions have the name, all of those are renamed
  (with a warning when that is more than one variable); `within` keeps to
  one function. Leaves identically-spelled property
  access (`obj.oldName`) and object-literal keys (`{ oldName: 1 }`) alone --
  those aren't the variable. A shorthand property or destructured binding
  (`{ oldName }`, `{ oldName = 0 }`) is expanded to `{ oldName: newName }`
  so the property name it reads/writes doesn't change, only the local
  variable does. Refuses a new name that already means something else where
  the old one is used (the two would become one), and any of fried.js's own
  API names (`state`, `action`, `ui`, ...). Warns when the name is
  `export`ed: other files import it by the old one.
- `addTool(source, group, toolName, toolDefSource)` -- add a tool to a
  tool group in a server file (see fried-tools.js above): `group` is the
  name the group object is known by (`const musician = {...}`, a
  `musician: {...}` property, or the name given to
  `createToolRegistry("name", {...})`). `toolDefSource` is raw source text
  for an object literal with `description`, `input` (or `inputSchema`) and
  `run` -- checked before anything is written. Refuses a name already in
  that group, and a group that doesn't exist (with a `-- nearest:`
  suggestion).
- `removeTool(source, toolName, withinGroup?)` -- remove a tool. (Its `run`
  is changed with `replaceFunction(source, toolName, ...)`.)
- `setToolDescription(source, toolName, newDescription, withinGroup?)` --
  replace a tool's description. `newDescription` is a plain **string**,
  quoted for you (like `setCssRule`'s `declText`).
- `setToolInput(source, toolName, newInputSource, withinGroup?)` --
  replace a tool's `input` (or `inputSchema`) with raw source text for one
  expression (`'obj({ id: str("Task id") }, ["id"])'`); refuses text that
  doesn't parse as exactly one expression.

  **`withinGroup` (the three ops above):** a tool is found by name across every
  group in the file. When the name is in more than one group (Orchestra's
  `fried_friction` is in both `master` and `musician`) the op refuses and
  names the groups, instead of editing whichever comes last -- pass the
  group to say which one you mean. A tool name in one group needs none.
- `addRoute(source, route, handlerSource)` -- add a route to fried-serve's
  route table (`routes: { ... }` or `const routes = {...}`):
  `addRoute(src, "POST /api/say", "async ({ body }) => ({ ok: true })")`.
  Refuses one that is there: `replaceFunction(source, "POST /api/say", ...)`
  changes its handler.
- `removeRoute(source, route)` -- remove a route from that table.
- `addRosterAgent(source, agent)` -- append an agent to a roster's
  `agents` array: a JSON roster (`{ "agents": [...] }`, kept valid JSON
  and indented like its items) or a JS module (`agents: [...]` or `const
  agents = [...]`). `agent` is a plain object or object-literal source
  text; it needs string `id`, `name` and `kind`. Refuses a duplicate `id`
  (listing the existing ones) and a `handoff` entry naming an agent that
  isn't in the roster (with a `-- nearest:` suggestion). In a JS roster,
  source text is inserted as written; a JSON roster only takes literal
  values.
- `patch(source, ops)` -- applies a list of `{ op, args }` steps in
  sequence (e.g. `patch(source, [{ op: "setProp", args: [...] }, { op:
  "removeChild", args: [...] }])`), useful when several edits are being
  made in one pass. Each step is one of the functions above, called by
  name; fails on the first step that throws (the error names the step
  number and op), and always validates the final result before returning
  it. Warns when the result uses a name nothing declares.
- `validate(source)` -- re-parses the result; never trust a patch without
  calling this first (`patch(...)` already does this for you). Returns
  `{ ok: true }` on success, or `{ ok: false, error, line, column, pos }`
  on a parse failure -- `error` is the compact one-line message (acorn
  already bakes the position into it, e.g. `"Unexpected token (4:2)"`),
  `line`/`column`/`pos` are that same position as plain numbers, for
  anything that wants to act on where the problem is without parsing it
  back out of an English sentence. For a file with imports, a name that is
  used but neither imported, declared nor known to browsers or Node comes
  back as `undeclared: ["toast"]` beside `ok: true`: a missing import, a
  removed `const`, or text that lost its quotes.

What is around an edit stays as it was: the comma style, one item a line or
all on one, Windows line endings, a comment at the end of an item's line. A
piece of several lines is moved over to line up with where it goes.

### Diagnostics -- every lookup failure suggests what you probably meant

A piece of source text that isn't JavaScript on its own is refused before
anything is written, with where it goes wrong. One that parses but names
something the file doesn't have (`setProp(src, "card", "class",
"app-card")`: a subtraction) is written, with a `console.warn` that says
what to use instead.

Every "not found" error above (a missing key, a missing child, a missing
top-level name, a rename target with no references) is enriched with a
`-- nearest: "..."` suggestion, computed by edit distance against the
*actual* names that exist at that lookup's scope -- not the whole file
indiscriminately: `removeChild`/`replaceChild`'s suggestion only considers
that one `ui(...)` call's own children, `addStatementAfter`/
`removeStatement`'s only considers other top-level names, `renameSymbol`'s
considers every identifier actually declared or referenced in the file
(locals and parameters included, not just top-level ones). The suggestion
is left off entirely when nothing is close enough to be a plausible typo,
rather than always naming *something* and creating false confidence --
e.g. `setProp(src, "zzz", ...)` against a file with a `"saveBtn"` key
throws plain `no ui(...) call found with key "zzz"`, no guess attached.

```
no ui(...) call found with key "saevBtn" -- nearest: "saveBtn"
no child matching "Placeholde" found under key "row" -- nearest: "Placeholder"
no top-level const "cartItem" found -- nearest: "cartItems"
no reference to "usrname" found to rename -- nearest: "username"
unknown patch op "setPorp" (step 0) -- nearest: "setProp"
```

All of these operate on the real AST (via `acorn`) and rewrite only the
touched byte range (via `magic-string`), so everything else in the file --
comments, formatting, unrelated code -- is left exactly as it was.

Run `npm run check-keys -- path/to/app.js` to see which `ui(...)` call
sites in a file currently have a static, patcher-addressable `key`, and
which named functions currently qualify as `addTemplateChild`/
`setTemplateProp`-addressable templates.

## fried.map (tooling/fried-map.mjs) -- what to target before you patch

`npm run map -- path/to/app.js` prints a compact, machine-readable index
of everything in the file that a patch could address, instead of making
an AI read the whole file to find out. One line per category:

```
I: ./fried.js(mount state action ui css) ./addons/fried-db.js(createDatabase)
S: cartItems showPromo
A: removeItem insertItem(addItem)
K: root promo cartList checkoutBtn
C: TAX_RATE styles
F: formatPrice renderApp renderCartItem
T: renderCartItem
CSS: styles(button card)
(+ 1 dynamic-keyed list item, not individually patchable -- see check-keys)
```

`I` is what the file imports, by file. `S` is top-level `state(...)` declarations, `A` is `action(...)`
declarations (variable name, with `(label)` appended only when the
action's string label differs from its variable name -- worth noticing,
since CLAUDE.md's own convention is to keep them the same), `K` is every
static, patcher-addressable `ui(...)` key in the file in source order, `C`
is any other top-level `const` (including `css({...})` variables -- they're
still plain consts), and `F` is top-level function declarations. Since
0.5.0 `F` also lists exported ones, marked `(exported)`: `export function
createTools` and an exported arrow or function expression (`export const
run = () => ...`) both appear as `F: createTools(exported) run(exported)`;
the exported const is still on `C` as well. `buildFriedMap` returns them
in `funcs` and, the exported subset, in `exportedFuncs`. Files without
exports print the same `F` line as before. `T` is
the subset of `F` that's a named function passed by reference to `.map()`
-- addressable by `addTemplateChild`/`setTemplateProp`/`setTemplatePropValue`
even though its own wrapper's key is dynamic (see the Patch API section
above); an inline arrow passed to `.map()` isn't listed here, since it has
no name to address it by. When one listed template's own body contains
another listed template's `.map()` call, that's shown inline as
`outer(> inner)` (e.g. `T: renderItem renderCategory(> renderItem)`) --
purely informational, both are still addressed independently by name
either way (see the Patch API section above). `CSS:` lists each top-level
`css({...})` call by variable name with the rule names it currently
defines, addressable by `setCssRule`/`removeCssRule`. A trailing `(+ N
dynamic-keyed ...)` line notes list-item keys that exist but aren't
individually addressable (see `check-keys.mjs` for exactly where). An
`in createApp: S: ... | A: ... | F: ...` line lists what is inside a
top-level function that builds an app (or part of one): its states, its
actions by label, its declared functions and the ones that make elements,
all of which the patcher finds by name. A `! duplicate keys` line gives
each key that is on more than one element, with its lines: a patch goes to
the last of them (the patcher warns when that happens) unless `within`
names the function, or the key of the element, round the one you mean.

A server file (see the server addons above) gets up to three more lines:

```
REG: orchestra(master musician)
TOOLS: master(fried_friction roll_call status) musician(fried_friction my_task)
ROUTES: GET / GET /ui/* GET /api/health GET /api/state POST /api/call
```

`TOOLS:` lists every tool definition (an object literal with at least two
of `description`, `input`/`inputSchema` and `run`) by the group it's in,
in source order -- the names `addTool`/`setToolDescription`/`setToolInput`
take; a name shown in two groups needs `withinGroup`. Tools in an
unnamed object are listed last, without a group. `REG:` is each
`createToolRegistry("name", ...)` call with its groups, or, when a file
has two or more groups and no such call, one entry named after the
function holding them (`createTools(master musician)`). `ROUTES:` is
every route-table key (`routes: { "GET /api/state": ... }` or `const
routes = {...}`) and every inline `path === "/x"` test or
`path.startsWith("/ui/")` (shown as `/ui/*`) in source order, without
repeats; the method comes from a `req.method === "POST"` in the same `&&`
chain, and a test without one reads as `GET`. The three lines are
`registries`, `tools` and `routes` on `buildFriedMap`'s result; files
without any print nothing new.

`buildFriedMap(source)` and `formatFriedMap(map)` are also exported from
`tooling/fried-map.mjs` for programmatic use -- the CLI above is a thin
wrapper over them.

## Copying fried into an app (tooling/fried-sync.mjs)

An app keeps its own copy of the files it uses. Put a `fried.json` in the
app's folder, then run `node tooling/fried-sync.mjs ../my-app` from this repo,
the first time and whenever fried has a newer version:

```json
{ "dest": "src/vendor/fried",
  "needs": true,
  "files": ["fried.js", "addons/fried-mesh.js"],
  "targets": [{ "dest": "server/lib", "flat": true, "files": ["addons/server/fried-serve.js"] }],
  "test": "npm test" }
```

**`"needs": true` copies what the listed files import as well**, and what those
import: with `fried-mesh` come `fried-grid`, `fried-look`, `fried-raster` and `fried-march`, and
whatever it comes to need later. So list only what the app itself imports.
A file goes where the one that imports it looks for it, a `.d.ts` brings the
`.d.ts` files it names, and a file of the app's own that stands in the way is
not written over. `targets` (more folders; `"flat": true` drops `addons/server/`),
`needs` and `test` are optional. It runs the test afterwards and puts everything back when that
fails, and records the version, the commit and each file's hash in
the consumer's lock file (fried.lock.json). Without `needs` it warns when a copied file imports one that isn't in the
list, and the app opens as a blank page until it is there (`fried-grid-ui`, `fried-look`, `fried-backing`, `fried-cycle`, `fried-fire`, `fried-fluid`,
`fried-march`, `fried-fine` and `fried-smooth` need `fried-grid`; `fried-elements` needs grid, fire, fluid and light; `fried-mesh` needs grid, look, raster and
march, `fried-far` and `fried-maps` need `fried-mesh`, `fried-card` needs grid, look and march, `fried-painter` needs grid, mesh and card, `fried-reflections` needs `fried-march`; `fried-gilt` needs grid and ornate;
`fried-panel` needs grid, grid-ui, pointer, day and peek; `fried-drivers` needs `fried-minds`, `fried-world` and `fried-zones` need `fried-shape`,
`fried-world-edit` needs `fried-world`, `fried-world-mesh` needs shape and mesh, `fried-brain` needs `fried-db`). **A copy that was changed in the project is not written over**: it
stops, names the file and the command that shows the change, and writes
nothing. Make the change here and sync again, or pass `--overwrite` to drop
it. Also `--dry-run`, `--no-test` and `--force` (keep the new files even when
the test fails).

## Changed copies (tooling/fried-custom.mjs)

One app wants a module to be different, and the module is right for the others.
Settings come first: most things are a number the module takes. Where that
isn't enough the app gets a copy of its own, beside the main one:

```sh
node tooling/fried-custom.mjs make ../game ../game/vendor/addons/fried-body.js bouncy-fall "Heaps come apart faster."
node tooling/fried-custom.mjs why ../game bouncy-fall "A broom to hit with."     # each further change, in a few words
node tooling/fried-custom.mjs list ../game                                        # all of them: what was changed, and why
node tooling/fried-custom.mjs update ../game                                      # after a sync brought a newer fried
```

- `make` writes custom/bouncy-fall.js in the app. Change it as you like, and import
  it where the app wants it. What it imports itself are still the main copies. In fried nothing changes.
- **`--cover` for one function or list**: the new file is `export * from` the main
  copy, and what you write into it stands in place of the main one's, which you import
  under another name if you need it. It always has the newest fried. Prefer it to a whole copy.
- `fried.custom.json` in the app's folder is the list: what each is a copy of, the version it
  began from, the reasons. What was changed is worked out from that version, so a clone of fried made with `--depth` has to fetch the rest first.
- `update` joins fried's own changes to yours, line by line, and runs the app's `test` from its `fried.json`; when that fails
  the copy is put back. **Where both changed the same lines the copy stays as it was**, on its old version, and both are
  laid side by side in custom/bouncy-fall.js.clash: choose at each mark, take the marks out, and update again.
- `settings <app> '<line>' [name] ["why"]` makes one of what somebody set on an engine's front (fried-front.js): a cover that begins as set.
  The app needs the engine by its name, `addons/fried.fall.js`, in its `fried.json`.
- A sync that brings a newer file says which changed copies wait. If the app's test can't pass
  before they are joined: `fried-sync --no-test`, then `update`.
- A limit: fried's modules go on using the main ones. A changed `fried-fire` isn't the
  fire that `fried-elements` lights.

## Starting an app (create-fried-app.sh)

`./create-fried-app.sh my-app --db --router --ai` makes a folder with a
small working app, sized for a phone, and fried's files beside it: no build
step, nothing to install to run it. `--db`, `--virtual`, `--router`, `--ai`
(the patcher, the map and these docs), `--shopify`, or `--bare` for none;
with no option it asks. It never writes over an app that is there.

## Tests and checks

`npm test` runs `tests/test.js` and every `tests/*.test.js` file through
`node --test` (via `tests/run.mjs`), including the runtime and patcher
unit tests in `tests/test.js`, `tests/docs-truth.test.js` (every path,
npm script and API name these docs mention is real, every export is
documented, and every example runs)
and `tests/version.test.js`. `node stress.js` is the runtime's
correctness-at-scale suite and `node benchmark.js` the timing benchmark;
compare their numbers against `evolution/baseline.md`. Keep all of them
passing when touching `fried.js`, `tooling/patcher.js` or
`tooling/fried-map.mjs`, and add a case before trusting a new edge case.
`tests/fried-map.test.js` covers the map's server lines,
`tests/patcher-server.test.js` the tool and roster ops, and
`tests/fried-score.test.js`, `tests/fried-serve.test.js`,
`tests/fried-tools.test.js` and `tests/fried-proc.test.js` the server
addons. `tests/patcher-edits.test.js` holds ordinary edits on the example
apps, and `tests/create-fried-app.test.js` runs the installer with a
stand-in for `curl`.

## fried-front.js — optional front of an engine: settings a person turns, and versions of their own

```js
import { browserShelf, createFront, createFrontScreen, defineFront, memoryShelf } from "./addons/fried-front.js";
import { FALL_FRONT } from "./addons/fried.fall.front.js";

const front = createFront(FALL_FRONT, { shelf: memoryShelf() });            // the numbers; no page is needed
front.set("stuff", "oak"); front.set("bounce", 0.9); front.set("where", "Moon");
front.settle();                                                             // the slider was let go: undo comes back to here
front.says();                                                               // "made of oak, changed, weight 372 kg, bounce 90%, grip 50%, gravity 1.6, air none"
front.save("Moon ball");                                                    // fried's own stays as it is
const line = front.text();                                                  // one line, for tooling/fried-custom.mjs
```

fried's engines have two faces. The back is their files, which a game and an AI
work with. The front is for a person: the engine's settings as sliders and
choices in a worked frame, beside a small scene that shows at once what each
does, next to fried's own. What was set is saved by a name, and becomes a file
that a game imports in place of fried's. **No game loads this.**

**From a front to a game**: the "copy" under a front's versions gives a line of text.

```sh
node tooling/fried-custom.mjs settings ../game '{"front":"fried.fall","name":"Moon ball","set":{"gravity":1.62}}' "Moon ball" "For level 2."
```

writes custom/moon-ball.js in the game: everything of `fried.fall`, beginning as set. What the game says itself goes before it.
The same name again takes its place, and one that was changed by hand since is left alone. See "Changed copies".

**A front of another engine is a list and a scene**, in a file of its own, `fried.fall.front.js` for `fried.fall`:

```js
import { createFront, defineFront } from "./addons/fried-front.js";

const TINY = defineFront({ id: "tiny", of: "fried.tiny", thing: "flame", groups: [
  { id: "fire", label: "fire", settings: [
    { id: "heat", type: "range", label: "heat", min: 0, max: 10, default: 5, say: (v) => v.toFixed(1), info: "How hot it burns" },
    { id: "smoke", type: "checkbox", label: "smoke", default: true },
  ] },
] });
createFront(TINY).values;                                                   // { heat: 5, smoke: true }
```

- `defineFront({ id, of, thing, groups, sounds, scene, file })` checks the list, and says in words what is wrong with it. `groups` are the tabs on a
  phone; on a big screen all stand under each other. A setting is written as the Forge writes one: `{ id, type, label, default, info }` with
  `min`, `max` and `step` for a `range`, `options: [{ value, label }]` for a `select`, and `checkbox` for yes or no (the page draws ranges and selects; a checkbox isn't drawn yet). More: `say(value, values)`, how
  it reads; `times: true`, as far from 1 to 10 as from 10 to 100; `bend: 2`, more room at the low end; `idle(values)`, why it does nothing just
  now; `get(values)` and `set(values, value)` for one that stands for several (a planet: gravity and air).
- Its scene is a function, `scene({ front, sound, view })` -> `{ buttons, says, step, draw, resize, changed, again, down, drag, up, tap }`, all of them in `addons/fried-front.d.ts`. `file({ name, set, main, on, fried })` -> the text of the game's file.
- `createFront(def, { shelf })` -> `values`, `get`, `set`, `settle`, `undo`, `canUndo`, `restore`, `changed()` (only what isn't fried's own), `says()`, `show(id)`; versions: `open`, `edited`, `versions()`,
  `save(name)`, `load(id)` (`null`: fried's own), `remove(id)`, `free()` (a name nobody has); `text()` and `read(text)`; `listen(f)`.
- Where versions are kept is a shelf, `{ where, all, put, drop }`: `memoryShelf(list)`, `browserShelf(key)` (this browser, on this device), or your own. `save` says with `held` whether it will still be there tomorrow.
- `readFront(def, text)` -> `{ name, set }`, or an error in words. `fileName("Moon ball")` is `"moon-ball"`. `placeOf(setting, value)` and `valueAt(setting, place)`: to a slider's 0 to 1 and back.
- `createFrontScreen({ front, picture, metal, words, size, copy, after, look })` -> the page, on three canvases over each other: the scene, the metal
  (drawn only when something changes) and the words. `{ fit, loop, ptr, gui, sound, scene, view, tell, redraw, remove }`; put `ptr.props` on `words`, as `examples/fall-front/` does. `FRONT_LOOK` has its colours.
- On every front: fried's own beside yours, slow motion, smooth in place of 8-bit, sound, undo, save, and the versions behind the name at the top. These belong to looking, not to a version.

It fits from 280 CSS pixels up, standing or lying, and every control is 48 tall (47 on a phone that lies with the browser's bars on it). A picture takes 0.2 ms, and 0.8 with a slider in the hand
(Node, a cloud machine, without the canvas). Types are in `addons/fried-front.d.ts`.

## fried.fall.front.js — optional front of fried.fall: weight, bounce, and what it's made of

```js
import { FALL_FRONT, fallFile } from "./addons/fried.fall.front.js";

fallFile({ name: "Moon ball", set: { gravity: 1.62 }, main: "./addons/fried.fall.js" });    // the file a game gets, as text
```

A meadow with a pool, your ball, and fried's own as a pale one beside it. Drop it, hit it with a bat, let it fall into the
water, throw it with a finger; a tap lets it fall from there. Letting go of a slider does the last thing once more.

- **thing**: what it's made of (`fried-materials`: a tap sets weight, bounce and grip, and the sliders change them from there), weight, size, bounce, grip. A bigger ball of the same is heavier.
- **feel**: squish, wobble, sways for, sticky, rolls out, air drag. **world**: Earth, Moon, Mars, Jupiter, in space; gravity, air, wind.
- Each `id` is a property of `fried-body`'s, and begins where that begins.
- `FALL_FRONT` is the list and the scene, for `createFront`. `createFallScene({ front, sound, view })` the scene alone. `fallFile(...)`: the game's `createBodies` and `createSolids` begin as
  set; `WORLD`, `THING` and `STUFF` (for `createMaterials`) are exported beside them. `float` is 1 in it, so that where a game has water things float by their weight.
- It's for one round thing. What has corners takes its gravity and, by `STUFF`, what it's made of; joints, breaking and blasts aren't on this front.

`node examples/fall-front/build.mjs` makes the page one HTML file. Types are in `addons/fried.fall.front.d.ts`.

## fried-panel.js — optional panel for testing a game

```js
const { createPanel } = await addon("fried-panel.js"), { createLoop } = await addon("fried-loop.js"), { createBacking } = await addon("fried-backing.js");
let world = { seed: 7, at: 0 }, keeping = true, shadows = true;
const loop = createLoop({ update() { world.at++; }, render() {} }), backing = createBacking();

const panel = createPanel({
  name: "Village", version: "3", loop, backing,
  save: { copy: () => world, load: (o) => { if (!o.seed) return false; world = o; }, hold: (on) => { keeping = !on; } },
  groups: { Village: [
    { number: "Number", min: 1, max: 99999, get: () => world.seed, set: (v) => { world.seed = v; } },
    { button: "Start again with it", press: () => { world.at = 0; } },
    { switch: "Shadows", get: () => shadows, set: (v) => { shadows = v; }, time: true, hold: false },
  ] },
});
const text = panel.report();                       // what its "copy" button gives
panel.load(text);                                  // what "paste" does with it: now it is a try
panel.giveBack();                                  // the player's own again
```

One panel, the same in every game, for whoever makes it. In a page: `panel.listen()`,
and the `` ` `` key or three fingers held still for half a second opens it. It is made
shut: no canvas, no element, nothing that runs. Opened, it lies over the lower
part of a phone or down the right side of a wide screen, on a canvas of its
own, and what is done on it doesn't reach the game. Groups are under headings
that open; a single one stands open.

**Leave it out for players.** Make it only where the build says so, and a bundler
drops the module: `const panel = TESTING ? createPanel({ ... }) : null`, with
`esbuild --define:TESTING=false`.

- `createPanel({ name, version, theme, font, loop, speed, backing, fine, hour, smooth, peek, pictures, figures, timing, save, last, groups, changed, into, side })`
  -> `{ shown, says, tried, times, open, close, toggle, fold, add, listen, report, load, measure, giveBack, keep, again, remove }`.
  Everything may be left out, and the panel then lacks that part. `theme`: the
  game's `ui.theme`. `backing`: anything with `on`. `fine`: a slider without its
  words. `pictures()`: how many were really drawn so far, for a game that
  draws only when something changed. `figures()`: more to show and copy,
  `{ Characters: "92 x 104" }`. `changed(what)` is called after anything was set.
  `side`: "left" or "right" (that), or a function that says so: where it stands on a wide
  screen, for a game with a panel of its own there.
- **`hour: { get, set }`**: the time of day in the game, one number from 0 to 24, which is what `fried-light`'s `hour` and
  `dayAt(hour)` take. The panel makes a slider for it with the day's colours along it and dawn, noon, dusk and night
  under it. A game without one leaves it out, and there is none. More of a slider's own may be given (`stops`,
  `step`, `about`); see fried-day.js.
- **`smooth`**: how things move, from in steps (0, 8-bit) to smooth (1). Hand over the game's one setting, the very object
  its tools have (anything with a `value`), and there is a slider "Movement"; without one there is none.
  Where the setting has `pictures`, the slider says how many a second that is. At 1 the panel itself fades smoothly too.
  `{ get, set }` is taken as well.
- **A slider to look at the scene with**, `look: true`: while it is in the hand all of the panel fades but that
  slider, and comes back when it is let go. A tap or an arrow key shows the scene for 0.9 seconds. The hour and
  `smooth` have it; give it to fog, a hill, how far one sees. `peek: { least, steps, time, glance, reducedMotion }` are
  fried-peek.js's settings for that.
- **Controls**: the kind and the words in one. `{ switch, get, set }`;
  `{ choice, of: [[value, "words"], ...], get, set }`; `{ slider, min, max, step, get, set, say(v) }`;
  `{ number, min, max, step, get, set }`, typed in, `set` when the typing is done;
  `{ button, press }`; `{ figure, get }`, only shown. On any: `about` (a line under
  it), `hold: false` and `keep: false` (below). On a slider or a number, `real()`: what
  it comes to after all else has worked on it. A slider that may also be left alone:
  `unset: "its own"`. `get` gives null while it is, the words stand in place of a value, and a
  button at its end calls `set(null)`. Any slider may have `stops: [[6, "dawn"], ...]`, values with a word to press under
  it, and `tint(v)`, the colour (0xRRGGBB) of its line at that value. On a switch, `cost()`: ms a
  picture, where the game counts that. `panel.add("Heading", [controls])` adds
  some later and returns what takes them away. A pose to look at: a choice of
  them, with the time stopped.
- **Tries.** Whatever is changed from the panel begins a try (but the speed,
  and controls with `hold: false`): the panel copies the state, calls
  `save.hold(true)`, and the game stores nothing until `save.hold(false)`. So a page that is
  closed or reloaded halfway opens with the player's own. "put back" loads it again
  and sets every setting as it was, "keep" makes the try the player's own. While a try
  runs nothing else shuts the panel: ×, the key and the fingers ask "put back" or "keep" in its line
  (`close()` too, and returns false), and folded that line says that a try runs. `remove()` puts back. Have `hold(true)` store the game once before it stops.
- `save: { copy(), load(o), hold(on) }`: the whole state as one plain object
  (what JSON can carry). It is made a text at once and read anew for each load, so the
  game may go on changing the object it gave. `load` returns false or throws
  when it won't have it; then nothing is set.
- `last: { copy(), play(o), say(o) }`: the last throw or drive as one small object
  (power, angle, seed), and "same again" plays it.
- `speed: { list: [[0, "pause"], [1, "x1"], [3, "x3"]], get, set, step }`: a game with a
  clock of its own. Left out, the loop's `speed` and `once`.
- `panel.report()` -> text: figures, times, every setting, and a last line for
  `panel.load(text)`, which sets what it knows and says what it doesn't. A text cut off or
  changed on its way is refused, in words. Pasting goes through a real text box, so
  a phone's own long press works; where a page may not copy, the text stands there to be copied.
- **"what it costs"**, `measure()`: pictures back to back, forty or 0.4 s of them, and the
  watch runs until they are really on their canvases, from the same moment each time.
  As the game is now, then each of `timing.tries`, then each control with `time` (true:
  the other way round, every other one; or a list of values), and the first again,
  which tells how far such figures waver. It turns the loop by hand, or calls `timing.picture()`.
  Left out of the figure: laying the canvases on the screen, and a phone that gets warm.
- **"how smoothly"**, `measure({ smooth: true })`: the game runs in real time, `timing.warm` (1.5) seconds
  that don't count and `timing.take` (5) that do, as it is and for each of the tries: the usual gap
  between two pictures, the one 1 in 20 goes over, the longest, how many over 50 ms.
- `timing: { canvases(), picture(), finish(), start(mode), end(), again(), tries, during(t, name), parts(), warm, take }`.
  A try is `{ name, set: { "Shadows": false }, go() }`: controls by their words, and `go` for what no
  control does (put that back in `end`). `again()`: back to the start line, before each. `during`: the game's own hands on
  the wheel. `parts()`: `{ "worked out": 3.1, "put up": 2.2 }` of the last picture. `start` and `end`: mute the sounds, stop a
  game that makes itself coarser. The panel keeps the screen awake, stops when the page is hidden, and
  puts the speed, the settings and the state back.
- `panel.listen({ key: "`", fingers: 3, tab: false })` returns what stops it. `tab: true`: a small # at the left
  edge as well, for a page that is only for testing. When the third finger lands, the game gets a
  pointercancel for the others, and hears nothing of any of them until all are up. While two are
  down their moves are kept back until one has gone 8 px, so a tremble is no pinch, and then the
  game is told all of them in their order, so a pinch ends where it would without the panel. (A game that
  listens to touch events instead of pointer events isn't helped by this.)
- `createWait(makeCanvas?)` -> `wait(canvas)`, which returns when that canvas has really been drawn (null where the
  browser has no WebGL2), and `wait.destroy()`.

Not in it: a recording of what was pressed, and a strip of the last run over time.
`examples/panel/` is a road to test with it (`node examples/panel/build.mjs` makes it one HTML
file). Types are in `addons/fried-panel.d.ts`.

## fried-peek.js — optional menu that makes way for the scene

```js
const { createPeek } = await addon("fried-peek.js");
let t = 0, gone = 0; const peek = createPeek(null, { changed: (at) => { gone = at; }, clock: () => t, raf: null, reducedMotion: false });
peek.hold();                                       // a slider is being moved
for (; t <= 400; t += 16) peek.step(t);
gone;                                              // 1: the scene is free
peek.let();                                        // let go
```

A slider for the light, the fog or how far one sees stands in a menu, and the menu stands
before the very thing it changes. With this the menu fades while the slider is in the hand,
all of it but that slider, and is back when it is let go. In a page made of HTML:

    const peek = createPeek(menu);      // its outermost element, the one with the ground
    peek.watch(input, row);             // <input type="range">, and what stays: its row

`row` needs a ground of its own to be read over the scene. It works for a menu drawn on
a canvas too, as long as that canvas is not the scene's: hand it over as the menu.

- `peek.hold(what)` fades it until `peek.let()`. `what` stays: an element, `{ x, y, w, h }` in CSS px
  from the menu's corner, a function that gives one of these (a list may scroll under the
  finger), or null for nothing. `peek.glance(what)`: for a tap or a key, gone for a moment.
  `peek.end()`: back at once, as when the menu is closed.
- `peek.watch(input, what)` does all of that for one slider. It begins when the slider has
  really moved, so a finger that only pulls the page changes nothing. Returns what stops it.
- `peek.at`: how far it is gone, 0 to 1, and `changed(at)` tells of it. With null in place of
  the menu that is all it does, for a menu that is drawn into the scene's own picture.
- `createPeek(menu, { least, steps, time, glance, pad, reducedMotion, changed, clock, raf, caf })`: `least` (0) is
  what is left to see of the menu. `steps` (4): in how many steps it goes, `Infinity` smoothly;
  a function is asked each time. `time` (0.16) and `glance` (0.9) are seconds, `pad` (4) px round an
  element that stays. With reduced motion it is one step (null: as the device asks). `raf: null`:
  nothing runs by itself, and the menu calls `peek.step(ms)` in its own frame.
- It is a CSS mask: nothing is laid out anew, and the menu goes on getting every press, so a finger
  that strays lands on nothing of the game's. A mask the menu had is put back.

`examples/panel/menu.js` is a player's menu made with it. Types are in `addons/fried-peek.d.ts`.

## fried-day.js — optional words for the hour of a day

```js
const { DAY, clockOf, dayColor, dayControl, hourOf, partOfDay } = await addon("fried-day.js");
let hour = 18.75;
partOfDay(hour);                                   // "dusk"
clockOf(hour);                                     // "18:45"
const slider = dayControl({ get: () => hour, set: (h) => { hour = h; } });
slider.say(slider.get());                          // "18:45, dusk"
```

The hour is one plain number from 0 to 24, midnight to midnight, and that is all a game and
its tools need to agree on. It is what `fried-light`'s `paint({ hour })` and `dayAt(hour)` take. What an
hour looks like is the game's: nothing here draws.

- `DAY`: `[[6, "dawn"], [12, "noon"], [18.75, "dusk"], [22, "night"]]`, the words one can press.
- `partOfDay(h)`: night, dawn, morning, noon, afternoon or dusk. `clockOf(h)`: "18:45".
  `hourOf(h)`: any number as an hour (25 is 1). `dayColor(h)`: 0xRRGGBB, what the sky is like at a glance.
- `createDay({ hour, smooth, time, reducedMotion })` -> `{ hour, seen, update(dt), settle() }`, for a day that jumps or glides by the
  game's one setting. `day.hour` is what is chosen: put it on the slider, save it. `day.seen` is what to draw,
  and `day.update(dt)`, in seconds of the player's time, says whether there is another one: work the light out only then.
  With `smooth.value` at 0, or no `smooth`, `seen` is `hour` at once. Above 0 it glides there, the short way round the
  clock, in as many pictures a second as `smooth` asks for. `settle()`: there at once, for a game that was loaded. Less
  motion on the device: always at once. `smooth` is anything with a `value`; this file needs no other.
- `dayControl({ get, set, ... })`: the slider as plain data: `{ slider, min, max, step, stops, tint, look, say, get, set }`,
  as fried-panel takes one (its `hour` makes it by itself) and as a menu of your own can read it. What you give wins.

Types are in `addons/fried-day.d.ts`.

## fried-probe.js — optional tests with no screen

```js
import { createMouse, createTimers, gridText, findText, createRandom, series, watchErrors } from "./addons/fried-probe.js";
```

An app whose logic is plain functions and plain data needs no browser to
be tested. Give it a mouse that is not there and a clock you turn by hand,
read what it drew back as text, and a whole session of use runs in a few
milliseconds in Node: fast enough to run thousands of random ones on every
change. (The one consumer so far runs its whole game this way, panels
drawn and all: 400 random actions, with a check of the whole world after
each, take about a third of a second, and its 91 tests two and a half.)

- `createMouse(props, { target?, type?, id? })` -> a mouse (`type: "touch"` a
  finger, `"pen"` a pen; a second finger: `id: 2`) over an element's handlers
  (`createPointer().props`, or any object of `onpointerdown` and friends):
  `move([x, y])`, `down(button, [x, y]?)`, `up(button)`, `click([x, y],
  button)`, `drag(points, button, { hang, between })`, `wheel(deltaY,
  [x, y]?, more)`, `context()`, `leave()`, `cancel()`; `x`, `y`,
  `buttons`, `held(button)`, and `log` (every event sent). Positions are
  client pixels. It sends what a browser sends, which is not what one
  would guess: a move names no button (-1) and carries the mask of the
  buttons held; only the first button down is a pointerdown and only the
  last up is a pointerup; a second button pressed or released while one is
  held arrives as a pointermove naming it. A test that sends tidier events
  passes while the real hand fails.
- `createTimers()` -> `{ setTimer, clearTimer, now, advance(ms), flush(),
  size, forPointer }`. `advance` lets time go by and fires every timer
  that falls due, the earliest first, each at its own moment. Spread
  `forPointer` into `createPointer`'s options and a hold is `mouse.down(2);
  timers.advance(500); mouse.up(2);`.
- `gridText(grid, x0?, y0?, x1?, y1?)` -> a `fried-grid` buffer (or a part
  of it) as text, one line per row.
- `findText(grid, text, nth?)` -> `{ x, y }` of where that text is drawn,
  or null: find a button by its words, then click it.
- `createRandom(seed)` -> `rnd()`, 0..1 like `Math.random`, the same run
  of numbers for the same seed; `rnd.install()` puts it in `Math.random`'s
  place and returns the function that puts the real one back. An app that
  rolls dice is tested from a seed, so a test that passes passes every
  time and a failure can be run again.
- `series(values)` -> `{ n, min, max, mean, span, step, turns, drift }`:
  how a number moved over a run of readings. `step` is the most it
  changed between two readings next to each other (a jump shows there),
  `turns` how often it went from rising to falling or back (a flicker
  shows there). A still frame cannot tell a light that breathes from one
  that flickers, or a thing that drifts from one that jumps; stepping the
  clock and reading a value each step can.
- `watchErrors({ target?, quiet? })` -> `{ seen, stop() }`: every
  `console.error` and `console.warn`, and on a `target` that has events
  (the window) every uncaught error and unhandled rejection, kept as lines
  while a script drives the app; `stop()` puts everything back and returns
  them. For a whole session run through the real page, where nobody is
  reading the console.

For a simulation driven by `fried-loop`, call its `update` yourself (or
`loop.tick(ms)`) for as many steps as the test needs; nothing has to wait
for a frame.
