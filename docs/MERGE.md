# This runtime is a merge of two independently-evolved iterations

Two separate sessions took fried.js in different directions on the same
day. This project (`fried.js new`) combines the stronger parts of both,
verified against the full existing test suite, new regression tests
written specifically for this merge, and real-browser checks (Playwright)
including re-running all three of the token-efficiency benchmark's actual
apps (small/medium/large) end to end against the merged runtime with zero
changes to those apps.

> **Paths in this file are historical.** The merge was done in a layout
> with `src/`, `scripts/` and a larger `tests/` folder. In this repo,
> `src/fried.js` is `fried.js`, `src/patcher.js` is `tooling/patcher.js`,
> `src/fried-db.js` and `src/fried-virtual.js` are in `addons/`, and
> `scripts/*.mjs` are in `tooling/`. The test files named in "How this was
> verified" (`tests/patcher.test.js`, `tests/merge-regressions.test.js`,
> `tests/browser-verify.mjs` and the rest) were not brought into this
> repo. The tests that exist here are listed in `docs/framework-api.md`'s
> "Tests and checks" section.

## Where each half came from

**`src/fried.js`** (the runtime) is based on the **vnode-based rewrite**
(internally referred to during comparison as "friedjs-lib"). `ui(...)`
returns a lightweight virtual-node object instead of a real DOM element
immediately, so a render pass only pays real DOM-creation cost for the
parts of the tree that are genuinely new, not for subtrees that end up
reused. That iteration also brought:

- SVG support (`svg`/`path`/`circle`/`g`/`rect`/`line`/`polygon`/
  `polyline`/`text` created via `createElementNS`).
- Two small auto-accessibility/UX defaults: `loading: "lazy", decoding:
  "async"` on `<img>`, and `role: "button", tabIndex: 0` on a non-button
  element with an `onclick`.
- A two-ended prefix/suffix trim in the list reconciler, resolving a pure
  append/prepend/truncate with zero `Map` allocation before ever falling
  back to the keyed-Map algorithm.
- Correct handling of an event handler added to an *already-existing,
  reused* element on a later render (a handler type that wasn't present
  when the element was first created). The other iteration's `ui()`
  attached DOM listeners only once, at element creation, for whichever
  handler props existed *then* -- a handler type added later updated the
  internal handler map but never actually called `addEventListener`, so
  the click (or whatever event) silently did nothing forever. Confirmed
  with a real Playwright test against both versions before merging: the
  other iteration reproduces this bug, this merge (via the vnode
  iteration's re-attach guard) does not.

Two real, independently-verified fixes from the **other iteration**
(referred to during comparison as "fried-app-copy" -- this project's own
prior state) were folded into that base, because the vnode iteration
never received either fix on its own branch:

1. **`hydrateAttrs` updating `_friedKey`/`data-fried-key` on prop
   change.** The vnode iteration still explicitly skipped the `key` prop
   in both the set and remove loops (`k === "key"` always `continue`s),
   so a node's key went stale forever once reused across a render where
   the key itself changed (most visibly: a slot flipping between a keyed
   and an unkeyed `ui(...)` call at the same list position). See
   `known-limitations.md`'s entry on this for the original writeup.
2. **The keyed-reconciliation fallback walking by object reference
   (`cur`, advanced via `cur.nextSibling`) instead of indexing the live
   `childNodes` list by position every iteration.** The vnode iteration's
   fallback still read `op.childNodes[i]` inside the same loop that calls
   `insertBefore` on that same list every iteration -- degrading toward
   O(n²) at list scale (measured elsewhere at 36s for a 50,000-row
   rebuild before this class of fix, well under a second after). Ported
   in as a straight adaptation of the already-proven fix, not a redesign
   -- see the comment at its call site in `src/fried.js` for one
   deliberate departure from a naive scoped port (the keyed fallback
   reconciles the *full* list, not just the untrimmed middle span the
   trim optimization above found, because scoping it to just the middle
   would leave the trimmed suffix sitting untouched at the tail while
   stale leftover nodes end up positioned *before* it -- breaking the
   "extra nodes end up at the very end" invariant the final truncate step
   relies on).

**`src/patcher.js`** is the other iteration's version essentially as-is
(`setProp`, `setChildText`, `addChild`, `addStatementAfter`, `removeChild`,
`replaceChild`, `removeStatement`, `renameSymbol`, `patch`, `validate`) --
it's the fuller of the two patchers: the vnode iteration's patcher never
had `replaceChild`, a general `renameSymbol` (only a narrower
`renameAction`), or `patch()` (batch-apply several ops in one call, with
one shared validation at the end) at all. One op was ported the other
direction: **`replaceFunction`** (whole top-level function replacement),
which the vnode iteration's patcher had and this one didn't, filling a
real gap none of the finer-grained ops cover cleanly (a function whose
internals change substantially). Registered in `patch()`'s op table like
every other function here.

`src/fried-db.js` and `src/fried-virtual.js`, `scripts/check-keys.mjs` and
`scripts/fried-map.mjs`, and the whole `tests/` and `docs/` structure
carried over unchanged from the fried-app-copy iteration, since that's
where all of it already lived -- the vnode iteration had none of this
tooling.

## What's still an open gap either way

Neither iteration had fixed these before the merge, and neither is fixed
here -- see `known-limitations.md` for the full writeup of each:

- `setChildText` requires an inline array-literal children argument; a
  bare string child throws.
- `setProp`'s value argument is raw JS source text, not a data value, and
  a wrong (unquoted) value can produce output that's syntactically valid
  JS and passes `validate()` silently, only failing at runtime.
- `renameSymbol` refuses a shorthand destructured property with a default
  value (`{ oldName = 0 }`) rather than guessing which of two different
  edits was meant.

## How this was verified before shipping

- All 53 pre-existing tests (`tests/patcher.test.js`,
  `tests/realistic.test.js`, `tests/fried-map.test.js`,
  `tests/diagnostics.test.js`) pass unchanged against the merged
  `patcher.js`.
- `tests/merge-regressions.test.js` (new): structural checks that both
  ported-in fixes and both kept capabilities are actually present in
  `src/fried.js`'s source, plus behavioral tests for the new
  `replaceFunction` op (bare and exported function, unknown-name error
  with a nearest-match suggestion, registered in `patch()`).
- `tests/browser-verify.mjs` (new, real headless Chromium via
  Playwright): the late-added-handler fix, the hydrateAttrs key fix
  (including that the stale `data-fried-key` is actually gone from the
  DOM, not just overwritten), an 8,000-item full-shuffle reconciliation
  (all items present afterward, correct final order, completed in
  ~60ms -- an O(n²) implementation would take many seconds at this
  scale), and SVG element creation in the correct namespace.
- All three of the token-efficiency benchmark's actual apps
  (`small`/`medium`/`large` -- real task-manager and Kanban-board apps,
  283 to 1,139 lines, with live search, IndexedDB persistence, undo/redo,
  virtualized dense rendering) were re-run through their own existing
  Playwright verification scripts with **only** `src/fried.js` swapped
  for this merged version, no changes to the apps themselves: 8/8, 10/10,
  and 16/16 checks passing, including focus preservation during live
  typing and IndexedDB persistence for the small/medium apps and
  undo/redo + virtualization for the large one.

## 0.2.0 (phase F0): docs match the repo -- what changed, how verified

No runtime behaviour changed. Why: `evolution/EVOLUTION.md` entry 1.

**What changed.** `patcher.js` moved to `tooling/patcher.js` (the root
`patcher.js` is now `export * from "./tooling/patcher.js"`, so existing
`./patcher.js` imports such as `benchmark.js` keep working) and `test.js`
to `tests/test.js`. `npm test` runs `tests/run.mjs`, which runs
`tests/test.js` plus every `tests/*.test.js`. New npm scripts `map` and
`check-keys`. `fried.js` gained only `export const VERSION = "0.2.0"`.
New tests: `tests/docs-truth.test.js` and `tests/version.test.js`. Every
dead path and npm script in `CLAUDE.md`, `README.md`,
`docs/framework-api.md` and `docs/known-limitations.md` was fixed, and the
exports `store`, `derived`, `render`, the `ref` prop and
`addons/fried-router.js` were documented.

**How it was verified.**

- `tests/docs-truth.test.js` run against the untouched docs (from `git
  archive` of commit `0864320`) reported 25 dead references: 15 paths
  (`src/fried.js`, `src/fried-virtual.js`, `scripts/check-keys.mjs` x2,
  `scripts/fried-map.mjs` x5, `tests/fried-map.test.js` x2,
  `tests/realistic.test.js`, `tests/diagnostics.test.js`,
  `merge-regressions.test.js`, `browser-verify.mjs`) and 10 npm scripts
  (`map` x6, `check-keys` x3, `serve`). On the final tree it passes, along
  with the rest of `npm test` (17 tests, 0 failures).
- `node stress.js`: 43 passed, 0 failed, before and after.
- `node benchmark.js` and the stress timing, 3 runs after vs. the
  `evolution/baseline.md` medians (25% tolerance), all within 3%: 1,000
  cards 2.23-2.29 ms (baseline 2.27); 5,000 cards 8.41-8.53 (8.24);
  20,000 cards 24.3-24.5 (24.7); 50,000 cards 61.0-63.2 (61.6); 100,000
  state updates 23.2-23.7 (25.2); 600 patcher cycles 300.8-303.8 (309.5);
  stress create 10,000 rows 4.00-4.15 (4.3); append 1,000 2.10-2.18 (2.2).
- `npm run map -- app.js` and `npm run check-keys -- app.js` print the
  index and addressability report for the dashboard app.
- `npm run build` was already failing at commit `0864320`: `tsc -p
  jsconfig.json` reported 17 errors, all in the Node-only `addons/shopify`
  scripts. With `addons/shopify` excluded in `jsconfig.json` and `build.js`
  calling `node_modules/typescript/bin/tsc` directly, the full build
  passes (type check clean, JS bundle 37.50 KB / 13.10 KB gzip) in a copy
  of this tree with typescript installed. In an install without the
  typescript devDependency it now stops with "run npm install" instead of
  npx's unrelated-package error.

## Unreleased (phase F2, friedjs half): friction gets recorded -- what changed, how verified

**What changed.** New `tooling/friction-log.mjs` (validated, capped,
append-only writer for `evolution/friction.jsonl`, rotation past 2 MB,
`readFriction`, CLI as `npm run friction`) and `tooling/friction-digest.mjs`
(deterministic ranked markdown report, `npm run digest`). In
`tooling/patcher.js` the 17 ops are now plain functions, exported through
`instrument(op, impl)` wrappers under the same names and arity: with
`FRIED_FRICTION_LOG` unset the wrapper reads that env var and calls the op
(nothing else runs); set, it also appends one line per public call. Ops
calling ops internally (`patch`'s steps, `setPropValue` -> `setProp`,
`patch` -> `validate`) use the unwrapped functions. `friction-log.mjs` has
no static `node:` imports (it uses `process.getBuiltinModule` when it
writes), so importing the patcher pulls in no new Node built-ins.
`fried.js` was not touched; the CHANGELOG entry is under Unreleased so the
version stamp stays 0.2.0.

**How it was verified.**

- `npm test`: 51 tests, 0 failures (28 before, plus 12 friction-log, 5
  patcher-instrumentation, 6 digest), `tests/docs-truth.test.js` included.
- `tests/patcher-instrumentation.test.js` runs 11 real calls (ok and
  failing, including `patch` and `validate`) with the env var unset, then
  set, and asserts identical return values, error messages and error
  classes; that no file is written when unset; one line per call when set;
  and that the log contains neither a marker string planted in the source
  nor one planted in an argument value.
- `node stress.js` x3: 43/43 each; create 10,000 rows median 4.04 ms
  (baseline 4.3), append 1,000 median 1.99 ms (range 1.96-2.24; 2.2).
- `node benchmark.js` x3, medians (baseline): 1,000 cards 2.34 ms (2.27);
  5,000 8.27 (8.24); 20,000 25.12 (24.7); 50,000 65.18 (61.6); 100,000
  state updates 23.02 (25.2); 600 patcher cycles 320.00 (309.5, +3%;
  this is the gate for the wrapper's cost). All within 25%.

## 0.3.0 (phase F3a): fried-router `:param` routes and query strings -- what changed, how verified

**What changed.** Only `addons/fried-router.js` changed in the runtime
side; `fried.js` gained nothing but `VERSION = "0.3.0"`. `router(routes)`
now resolves through the new `matchRoute(routes, path)` and calls the
view with `{ params, query, path }`; `parseRoute(path)` is exported too.
The first lookup is the old one (`routes[wholePath]`), so any table that
resolved before resolves to the same view now; the only paths that
change are those that fell to `"*"` because of a query string or a
trailing slash. Pattern keys are matched segment by segment, never
compiled into a regex. Why: `evolution/EVOLUTION.md` entry 3.

**How it was verified.**

- `tests/router-params.test.js` (11 tests) imports the real addon under
  Node with a 4-line `window` shim, and drives `router`, `navigate`,
  `matchRoute` and `parseRoute`: exact routes, `"*"` and a no-argument
  view behave as before; params, query, decoding, bad escapes,
  specificity, ties, trailing slashes; pattern text with regex
  metacharacters matches literally; 60 matches against 50,000-segment
  and 200,000-character paths finish in about 60 ms.
- `npm test`: 62 tests, 0 failures, `tests/docs-truth.test.js` and
  `tests/version.test.js` (0.3.0 in all three places) included.
- `node stress.js` x3: 43/43 each; create 10,000 rows median 4.07 ms
  (baseline 4.3), append 1,000 median 2.10 ms (2.2).
- `node benchmark.js` x3, medians (baseline): 1,000 cards 2.34 ms (2.27);
  5,000 8.38 (8.24); 20,000 23.99 (24.7); 50,000 61.01 (61.6); 100,000
  state updates 22.77 (25.2); 600 patcher cycles 308.94 (309.5). All
  within 25%. Run with `FRIED_FRICTION_LOG` unset: with it set, the
  patcher instrumentation logs every benchmark cycle and the patcher
  number reads +76%.
- `npm run build` passes (type check clean, bundle 37.50 KB / 13.10 KB
  gzip).

## 0.4.0 (phase F4, friedjs half): server addons and server-aware tooling -- what changed, how verified

**What changed.** Four new Node-only modules in `addons/server/`
(`fried-score.js`, `fried-serve.js`, `fried-tools.js`, `fried-proc.js`),
extracted from Orchestra's composer with its behaviour unchanged; none
imports `fried.js`, and nothing on the browser side imports them.
`tooling/fried-map.mjs` gained `REG:`/`TOOLS:`/`ROUTES:` lines,
`tooling/patcher.js` gained `addTool`, `setToolDescription`,
`setToolInput` and `addRosterAgent`, and `tooling/fried-sync.mjs` gained
optional `targets` with `flat`. `fried.js` changed only its `VERSION`.
`jsconfig.json` excludes `addons/server`, since the browser type check has
no Node types. Why: `evolution/EVOLUTION.md` entries 4-8.

**How it was verified.**

- Each addon was built in its own task against the design (Orchestra
  `docs/fried-f4-design.md` section 2), with its own tests:
  `tests/fried-score.test.js` (12), `tests/fried-serve.test.js` (5, real
  servers on port 0), `tests/fried-tools.test.js` (15),
  `tests/fried-proc.test.js` (14, including a real process tree killed
  within 2 s).
- The tooling: `tests/patcher-server.test.js` (12) on a fixture shaped like
  Orchestra's `composer/tools.mjs` (one tool name in two groups) and on JSON
  and JS rosters; `tests/fried-map.test.js` (7) on fixtures shaped like
  `composer/tools.mjs` and `composer/server.mjs`;
  `tests/fried-sync.test.js` (+7) for targets;
  `tests/patcher-instrumentation.test.js` checks that all 21 ops keep their
  names, that the root `patcher.js` re-exports them, and that the new ones
  log no source text or values.
- Run read-only against Orchestra's real files (in memory, nothing
  written): the map lists the 34 tools by role and the 10 routes of
  `composer/server.mjs`; the unscoped `fried_friction` edit is refused;
  `addTool` and `addRosterAgent` output parses.
- `npm test`: 135 tests, 0 failures, including `tests/docs-truth.test.js`
  (now also checking the addon sections, and that every addon export is
  documented) and `tests/version.test.js` (0.4.0 in all three places).
- `node stress.js` x3: 43/43 each; create 10,000 rows median 3.98 ms
  (baseline 4.3), append 1,000 median 2.17 ms (2.2).
- `node benchmark.js` x3, medians (baseline): 1,000 cards 2.34 ms (2.27);
  5,000 8.15 (8.24); 20,000 24.47 (24.7); 50,000 60.92 (61.6); 100,000
  state updates 23.91 (25.2); 600 patcher cycles 307.26 (309.5). All
  within 25%, with `FRIED_FRICTION_LOG` unset.
- `npm run build` passes (type check clean, bundle 37.50 KB / 13.10 KB
  gzip); before the `jsconfig.json` exclude it failed on the addons.

## 0.5.0 (friction batch): four additive fixes from Orchestra's F4b friction -- what changed, how verified

**What changed.** Four small changes, each answering lines Orchestra
wrote to `evolution/friction.jsonl` while it moved onto the server addons:
`addons/server/fried-serve.js` binds a handler's `ctx.send` to its
response (the old `send(res, ...)` form still works), takes a `notFound`
route spec, and answers 404 when a raw URL's dot segments normalise out
of a static prefix; `addons/server/fried-tools.js` takes `fallbackRole`;
`addons/server/fried-proc.js` passes `{ flushed }` as `onParsedLine`'s
third argument; `tooling/fried-map.mjs` lists exported functions on `F:`
as `name(exported)`. `fried.js` changed only its `VERSION`. Why:
`evolution/EVOLUTION.md` entries 9-12.

**How it was verified.**

- Each change was made in its own task with its own tests, then merged:
  `tests/fried-serve.test.js` (+4, now 9, real servers on port 0),
  `tests/fried-tools.test.js` (+2, now 17), `tests/fried-proc.test.js`
  (the existing `spawnLineProcess` test now also checks `{ flushed }`),
  `tests/fried-map.test.js` (+1, now 8). The new fried-serve tests include
  the case from the friction line: `createToolHttpHandlers` handlers
  passed straight in as routes, with no ctx wrapper.
- Backward compatibility: the pre-existing tests of all four modules pass
  unchanged, including fried-serve's static-folder escape test and the
  map's "browser-only files keep their existing lines" test. The one
  behaviour difference (a dot-segment escape now 404s rather than reaching
  a route) is the behaviour Orchestra already forced with a request
  listener.
- `npm test`: 142 tests, 0 failures (135 at 0.4.0), including
  `tests/docs-truth.test.js` and `tests/version.test.js` (0.5.0 in all
  three places).
- `node stress.js` x3: 43/43 each; create 10,000 rows median 4.80 ms
  (baseline 4.3), append 1,000 median 2.12 ms (2.2).
- `node benchmark.js` x3, medians (baseline): 1,000 cards 2.37 ms (2.27);
  5,000 8.27 (8.24); 20,000 25.24 (24.7); 50,000 66.01 (61.6); 100,000
  state updates 24.23 (25.2); 600 patcher cycles 316.12 (309.5). All
  within 25%, with `FRIED_FRICTION_LOG` unset.
- `npm run build` passes (type check clean, bundle 37.50 KB / 13.10 KB
  gzip).

## 0.6.0 (the game batch): fried-grid, fried-loop, fried-pointer, css() states -- what changed, how verified

FriedJS carried a real-time game for the first time (the ASCII version of
"We Have Magic at Home", `fried-ascii/` in the spellcraft repo). Three
addons and one small core change came out of it; `evolution/EVOLUTION.md`
entries 13-16 have the friction lines.

- New: `addons/fried-grid.js`, `addons/fried-loop.js`,
  `addons/fried-pointer.js`, each with a test file. Core: `css()` accepts
  `"name:state"` and `"@rule"` keys; nothing else in `fried.js` changed
  but `VERSION`.
- `npm test` 167 pass, 0 fail (142 at 0.5.0, +25: grid 7, loop 6, pointer 7, css 5), docs-truth and version (0.6.0) green. `npm run build` passes (type check clean with the three addons included; bundle 37.95 KB / 13.27 KB gzip). `node stress.js` x3: 43/43 each; create 10,000 rows median 2.92 ms (baseline 4.3); append 1,000 median 2.92 ms (runs 2.83, 3.19, 2.92; baseline 2.2, +33%). That append figure is NOT from this change: the untouched `main` checkout measured 2.87, 2.92, 3.48 on the same machine in the same minute. Node is v26.13.0 here and the baseline was recorded on v24.11.0, so `evolution/baseline.md` needs re-recording (left alone; flagged to James). `node benchmark.js` x3, medians vs baseline: 1,000 cards 2.03 ms (2.27); 5,000 7.29 (8.24); 20,000 20.11 (24.7); 50,000 54.57 (61.6); 100,000 state updates 10.5 (25.2); 600 patcher cycles 306 to 309 (309.5). All within 25%.
- In a browser (the game itself, driven by real pointer events): chalk
  drawn, rings and workings read, the journal reader opened, three render
  modes switched. Frame cost measured by running 600 frames back to back
  through `loop.tick()`: 2.5 to 3.5 ms a frame (simulate, paint, light,
  draw) at 5,712 cells, 600 to 1,300 of them redrawn per frame. The
  embedded preview pane throttles animation frames, so a live 60 fps
  reading was not taken there.

## 0.15.0: fried-march, fried-reel, fried-grid-ui steps and tip -- what changed, how verified

An intro film for the same game (eight shots, cameras at any angle, all
characters) and a clearer gauge for one of its settings. `evolution/EVOLUTION.md`
entries 33-35 have the friction lines and the gates.

- New: `addons/fried-march.js`, `addons/fried-reel.js`, each with a test
  file. `addons/fried-grid-ui.js`: `steps`, `tip`, and `region()`'s
  `turns`. `fried.js` changed only in `VERSION`.
- `npm test` 239 pass, 0 fail (227 at 0.14.0, +12); docs-truth (both new
  sections mapped) and version (0.15.0) green. `npm run build` passes.
  `node stress.js` 43/43 (timings in entry 35: they swing on this machine
  with or without the change). `node benchmark.js` exit 0.
- In the consumer: its film moved onto fried-march and fried-reel and was
  compared frame by frame with itself before the move (48 frames: the same
  glyphs in all but one cell of one frame); its gauge moved onto `steps`
  and `tip`; `fried sync` ran its 620 tests green (rules and game).

## 0.16.0: fried-tape -- what changed, how verified

The intro film of 0.15.0, recorded once and played back (`evolution/EVOLUTION.md` entry 36).

- New: `addons/fried-tape.js` with `tests/fried-tape.test.js`. `fried.js` changed only in `VERSION`.
- `npm test` 244 pass, 0 fail (+5); docs-truth (the new section mapped) and version (0.16.0) green.
  `npm run build` passes. `node stress.js` 43/43. `node benchmark.js` exit 0.
- In the consumer: its 901-frame recording plays in its page at 1.7 ms a frame (1440 x 900), its tests
  compare the recording with the film drawn live, and `fried sync` ran its tests green.

## 0.17.0: fried-pointer dragPx per press -- what changed, how verified

`evolution/EVOLUTION.md` entry 37. `addons/fried-pointer.js` asks `dragPx(button, press)`; `fried.js`
changed only in `VERSION`. `npm test`, `npm run build`, `node stress.js` (43/43) and `node benchmark.js`
pass (numbers in the commit); the consumer's tests ran green in `fried sync`.

## 0.21.1: the gates write no friction, fried-sync's lock follows the commit -- what changed, how verified

`evolution/EVOLUTION.md` entry 42. `benchmark.js` and `stress.js` drop `FRIED_FRICTION_LOG` for their own run;
`tooling/fried-sync.mjs` records a newer FriedJS commit in `fried.lock.json` when the files are already the same.
`fried.js` changed only in `VERSION`. `npm test` 264 pass (+6, `tests/gates-friction.test.js` and four lock tests in
`tests/fried-sync.test.js`), `npm run build`, `node stress.js` (43/43) and `node benchmark.js` pass; a by-hand sync
across a docs-only commit moved the lock and no file.

## 0.25.0: fried-mesh -- what changed, how verified

`evolution/EVOLUTION.md` entry 46. New `addons/fried-mesh.js` with `tests/fried-mesh.test.js` and
`examples/mesh-viewer/`; `fried.js` changed only in `VERSION`. `npm test`: every test that needs no
`magic-string` passes, docs-truth and version (0.25.0) included; `node stress.js` 43/43; the build's type check passes with a
global TypeScript. Numbers and what was not run are in the entry.
