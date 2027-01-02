# How FriedJS evolves

Every change to FriedJS goes around one loop, and leaves an entry here.

1. **Friction.** An AI session or person using FriedJS hits something in the way. They append a line to `evolution/friction.jsonl` (format in `evolution/README.md`).
2. **Digest.** Repeated or serious friction is grouped by op and goal into one concrete problem, with the lines that prove it.
3. **Plan.** A change is proposed against that evidence: additive by default. Changing or removing behaviour needs a deprecation entry in `docs/known-limitations.md` and a migration patch for every consumer.
4. **Gates.** It ships only when all pass: `npm test` (including `tests/docs-truth.test.js`), `node stress.js` and `node benchmark.js` within 25% of `evolution/baseline.md`, every consumer's tests, this entry, and a verification note in `docs/MERGE.md`.
5. **Sync.** The pinned FriedJS is copied into each consumer (`fried sync <consumer>`), its version recorded, its tests run, and rolled back on failure.
6. Evidence over taste: an entry without friction evidence is not a reason to change anything.

## Entry format

```
## <id>. <title>
- id: <number, never reused>
- date: <YYYY-MM-DD>
- friction evidence: <friction.jsonl lines, or the defect found, with exact paths/errors>
- change: <what changed, files touched>
- tests: <tests added or changed>
- gates run: <each gate and its result, numbers vs baseline.md>
- consumers migrated: <each consumer and how, or "none needed: no behaviour change">
```

## 1. Docs match the repo (phase F0)
- id: 1
- date: 2026-10-21
- friction evidence: a fresh AI session following `CLAUDE.md` hit dead ends. Found by `tests/docs-truth.test.js` run against the untouched docs:
  - `CLAUDE.md` named `tooling/patcher.js` (it was `patcher.js` at the root), `tests/` with `merge-regressions.test.js` and `browser-verify.mjs` (neither exists), `npm run map` and `npm run check-keys` (no such scripts), and `npm run serve` on port 8080 (no such script; the server is `npm start` on 3000). It also said the repo has no app in it (`app.js` is the dashboard).
  - `docs/framework-api.md` named `src/patcher.js`, `scripts/fried-map.mjs` (3 times), and `tests/patcher.test.js`, `tests/realistic.test.js`, `tests/fried-map.test.js`, `tests/diagnostics.test.js` (none exist), and never mentioned the exports `store`, `derived`, `render` or the `ref` prop.
  - `docs/known-limitations.md` named `src/fried.js`, `src/fried-virtual.js`, `scripts/check-keys.mjs` (2) and `scripts/fried-map.mjs` (4).
  - `test.js` sat at the root, and `npm test` ran only that one file.
- change: moved `patcher.js` -> `tooling/patcher.js` (root `patcher.js` is now a re-export stub) and `test.js` -> `tests/test.js`; `npm test` runs `tests/run.mjs` (`tests/test.js` plus every `tests/*.test.js`); added npm scripts `map` and `check-keys`; fixed every dead path and script in the docs, documented `store`/`derived`/`render`/`ref`/`VERSION`/`addons/fried-router.js`, and marked the pre-merge verification scripts in `docs/known-limitations.md` as historical; `create-fried-app.sh` downloads `tooling/patcher.js`; added `VERSION` to `fried.js`, `CHANGELOG.md`, version 0.2.0; created this folder and `evolution/baseline.md`.
- tests: `tests/docs-truth.test.js` (paths, npm scripts, patcher ops, API exports, undocumented exports), `tests/version.test.js`.
- gates run: `npm test` passes; `node stress.js` 43/43 and `node benchmark.js` within 25% of `evolution/baseline.md` (baseline recorded before any change; numbers in the F0 note in `docs/MERGE.md`). No consumer tests run: no behaviour changed.
- consumers migrated: none needed: no behaviour change. The root `patcher.js` stub keeps `./patcher.js` imports (e.g. `benchmark.js`) working.

## 2. Friction gets recorded (phase F2, friedjs half)
- id: 2
- date: 2026-10-21
- friction evidence:
  - F0 finding: `evolution/friction.jsonl` existed with a documented format, but nothing wrote to it and nothing read it. An AI session that hit friction had no tool to report it, so the loop above had no step 1: the file was still empty (0 bytes) when this phase started.
  - The first real friction line was written by hand, outside this repo, in the Orchestra dashboard's `dashboard/FRICTION.jsonl`: `{"at":"2026-10-21T20:00:00.000Z","agent":"codex","want":"Match parameter routes such as /musicians/:id and /plans/:id","tried":"Used fried-router router() route table","error":"fried-router matches exact paths only","workaround":"Use its currentRoute and navigate state, with route pattern compilation/matching in dashboard/lib/routes.js","file":"dashboard/lib/routes.js","op":"route matching"}`. It had no `consumer`, a free-text `op`, and landed in a consumer's own file instead of FriedJS's: proof that without a writer, lines drift from the format and from the place the digest reads. (The router limitation itself is not addressed here; it is the first candidate for a later entry once the digest ranks it.)
  - Patcher failures (the most common retry, per the comment above `nearestMatches` in `tooling/patcher.js`) left no trace at all, so how often each op fails, and whether its `nearest:` suggestion helps, was unknowable.
- change: added `tooling/friction-log.mjs` (validated, capped, append-only writer, rotation past 2 MB, `readFriction`, CLI) and `tooling/friction-digest.mjs` (deterministic ranked report, patcher op health, `--write` to `evolution/digests/`); `tooling/patcher.js` exports every op through a wrapper that, only when `FRIED_FRICTION_LOG` is set, logs op / outcome (ok, failed, nearest-used) / error / argument shape; optional fields `source` and `outcome` in `evolution/README.md`; npm scripts `friction` and `digest`; "Friction" section in `CLAUDE.md`; `README.md`, `CHANGELOG.md` (Unreleased: `fried.js` and its `VERSION` untouched), this entry, the F2 note in `docs/MERGE.md`.
- tests: `tests/friction-log.test.js` (12: validation, caps, control chars, path-only `file`, enums, never-throws, rotation, `readFriction`, CLI), `tests/patcher-instrumentation.test.js` (5: names/arity/root stub, identical results and errors with the env unset vs set, no file when unset, line fields, no source text or values in the log, nearest-used, broken log path), `tests/friction-digest.test.js` (6: normalising, grouping, deterministic order and ties, `--since`, rendering, CLI `--write`). `tests/docs-truth.test.js` still green.
- gates run: `npm test` 51 pass, 0 fail. `node stress.js` 3 runs: 43/43 each; create 10,000 rows median 4.04 ms (runs 4.14, 4.04, 3.99; baseline 4.3), append 1,000 median 1.99 ms (range 1.96-2.24; baseline 2.2). `node benchmark.js` 3 runs, medians vs baseline: 1,000 cards 2.34 ms (2.27, +3%); 5,000 cards 8.27 (8.24, +0.4%); 20,000 cards 25.12 (24.7, +2%); 50,000 cards 65.18 (61.6, +6%); 100,000 state updates 23.02 (25.2, -9%); 600 patcher cycles 320.00 (309.5, +3%; runs 306.69, 320.00, 322.25); final AST VALID. All within 25%.
- consumers migrated: none needed: no behaviour change. With `FRIED_FRICTION_LOG` unset the patcher writes nothing and returns/throws exactly as before; export names and arity are unchanged and the root `patcher.js` stub re-exports the same functions.

## 3. fried-router matches :param routes and a query string (phase F3a)
- id: 3
- date: 2026-10-22
- friction evidence: `evolution/friction.jsonl` line 1 (consumer `orchestra-dashboard`, agent `codex`, op `route matching`): want "Match parameter routes such as /musicians/:id and /plans/:id", tried "Used fried-router router() route table", error "fried-router matches exact paths only", workaround "Use its currentRoute and navigate state, with route pattern compilation/matching in dashboard/lib/routes.js". That workaround is 3,566 bytes / 85 lines in the Orchestra repo, of which about 45 lines (`compile`, `buildTable`'s specificity sort, `parseQuery`, `match` with decoding and fallback) re-implement routing; the rest is the dashboard's tab table and keyboard shortcuts. Entry 2 named this line as the first candidate for a change.
- change: `addons/fried-router.js` only (plus the version stamp). `router(routes)` resolves through the new `matchRoute(routes, path)`: (1) a key equal to the whole path, query included, exactly as before; (2) the key equal to the path without its query; (3) `:name` patterns compared segment by segment (no regex built from pattern text), most literal segments wins, ties by declaration order, trailing slash ignored, params URL-decoded and kept raw on a bad escape; (4) `"*"`. The view is called with one argument `{ params, query, path }` (views with no parameters are unaffected). New export `parseRoute(path)` -> `{ path, query }` (decoded, `+` is a space, first value wins, own-property writes so `__proto__` is just a key). `navigate` is unchanged and already accepted a query string. Behaviour difference, documented: a path that used to fall to `"*"` only because of a query string or a trailing slash now reaches its route. Version 0.3.0 (`fried.js` `VERSION`, `package.json`, `CHANGELOG.md`, which also ships the F2 tooling that was under Unreleased). Docs: `docs/framework-api.md` (router section, both exports, example), `docs/known-limitations.md` (entry marked FIXED in 0.3.0), the router lines in `CLAUDE.md` and `README.md`, the 0.3.0 note in `docs/MERGE.md`.
- tests: `tests/router-params.test.js` (11, with a 4-line `window` shim): exact routes and `"*"` unchanged, a no-argument view, an exact key containing `?`, params and query via `router`, `navigate` with a query, `parseRoute` (repeats, bare flags, `%2F`, bad `%`, `__proto__`), param decoding (`%2F`, bad escape, UTF-8), empty segment and segment-count mismatch -> `null`, the result shape, specificity and ties, trailing slashes, `"*"` last with its query, regex metacharacters in a pattern matched literally, and 60 hostile/long-path matches (50,000 segments, 200,000 `%`) under 2 s (about 60 ms here).
- gates run (all with `FRIED_FRICTION_LOG` unset; see the note below): `npm test` 62 pass, 0 fail (51 before + 11), docs-truth green. `node stress.js` x3: 43/43 each; create 10,000 rows median 4.07 ms (runs 4.04, 4.07, 5.23; baseline 4.3, -5%), append 1,000 median 2.10 ms (2.16, 1.84, 2.10; 2.2, -5%). `node benchmark.js` x3, medians vs baseline: 1,000 cards 2.34 ms (2.27, +3%); 5,000 8.38 (8.24, +2%); 20,000 23.99 (24.7, -3%); 50,000 61.01 (61.6, -1%); 100,000 state updates 22.77 (25.2, -10%); 600 patcher cycles 308.94 (309.5, -0.2%); final AST VALID. All within 25%. `npm run build` passes (type check clean, JS bundle 37.50 KB / 13.10 KB gzip; `dist` restored afterwards). Note: inside an Orchestra task the composer sets `FRIED_FRICTION_LOG`, and with it set the benchmark's 600 patcher cycles each log a line: the first three benchmark runs measured 544-558 ms (+76%) and wrote ~1,800 non-friction lines to the task's harvest log (deleted before harvest; reported with `fried_friction`). Gate runs must unset it.
- consumers migrated: DONE 22 Oct 2026. Orchestra dashboard synced to 0.3.0; its routes.js now matches through matchRoute (121 tests pass incl. the browser test of every route). Brain UI synced (brain commit 300c22c), tests pass.

## 4. fried-score: server state as one JSON file plus an event log (phase F4)
- id: 4
- date: 2026-10-22
- friction evidence: no line in `evolution/friction.jsonl` asks for server code; this is the extraction James decided on for phase F4 (Orchestra `docs/fried-plan.md`, open question 1: "full stack (F4 included)"), designed in Orchestra `docs/fried-f4-design.md` section 2. The evidence is duplication and hand edits in Orchestra's composer: `composer/store.mjs` (80 lines) is the only state layer, and the brain server and the planned Pivot helpers would each need the same score-file, event-log and subscriber code again.
- change: added `addons/server/fried-score.js` (`createScore`, `id`, `token`), a line-for-line generalisation of `composer/store.mjs`: `createScore(stateDir)` behaves exactly like `createStore(stateDir)`; an options object can rename the files and the logs folder and set the ring size (3000), the debounce (150 ms), the event types kept out of the events file (`["log"]`) and the initial state. Additions: `state.seq ??= 0` on a fresh `initialState()`, a clear error when no folder is given, `token(bytes)`.
- tests: `tests/fried-score.test.js` (12): fresh folder, `emit` and persistence, `extra` spreading last, `log` events kept out of the events file, configurable `skipLogTypes`, ring cap and reload past corrupt and truncated lines, the 3000 default, `since`/`subscribe`/unsubscribe, debounced atomic save and restart, `flush` cancelling a pending save, task logs, file options, `id`/`token` formats.
- gates run: see entry 8 (all F4 gates ran once, on the merged result).
- consumers migrated: none yet. Orchestra's composer moves onto it in phase F4b (`composer/store.mjs` becomes a re-export); nothing else imports it.

## 5. fried-serve: a localhost HTTP server with routes, auth and SSE (phase F4)
- id: 5
- date: 2026-10-22
- friction evidence: no line in `evolution/friction.jsonl` asks for server code; this is the extraction James decided on for phase F4 (Orchestra `docs/fried-plan.md`, open question 1: "full stack (F4 included)"), designed in Orchestra `docs/fried-f4-design.md` section 2. The evidence is duplication and hand edits in Orchestra's composer: `composer/server.mjs` (273 lines, 11 commits) hand-rolls the Host check, token extraction, the JSON body limit, a path-traversal-safe `/ui/` folder, SSE replay and an `if (req.method === ... && path === ...)` chain of 10 routes, including the same `/api/quota-history` test twice (design section 7, risk 3).
- change: added `addons/server/fried-serve.js` (`createAppServer`, `serveStaticDir`, `createSseHandler`, `readJsonBody`): Host guard (403), bearer or `?token=` auth through an `auth` callback, route tables keyed `"METHOD /path"` or `"/path"` with per-route `auth`, `role` and `unauthError` (the quota-history 401 text), `/api/` requiring a caller by default, bounded JSON bodies, a static-folder handler that refuses `..`, encoded separators, symlinks out and unknown extensions, and an SSE handler that replays `since(seq)` then streams.
- tests: `tests/fried-serve.test.js` (5, real servers on port 0): host guard, auth and roles, body limits and errors, static-folder escapes, SSE replay plus live events.
- gates run: see entry 8.
- consumers migrated: none yet; Orchestra's `composer/server.mjs` in phase F4b.

## 6. fried-tools: one tool declaration for HTTP, MCP and docs (phase F4)
- id: 6
- date: 2026-10-22
- friction evidence: no line in `evolution/friction.jsonl` asks for server code; this is the extraction James decided on for phase F4 (Orchestra `docs/fried-plan.md`, open question 1: "full stack (F4 included)"), designed in Orchestra `docs/fried-f4-design.md` section 2. The evidence is duplication and hand edits in Orchestra's composer: `composer/tools.mjs` (652 lines, 11 commits) declares 34 tools for two roles by hand, `mcp/orchestra-mcp.mjs` re-implements the JSON-RPC side, and `fried_friction` is declared twice (master and musician). Plan F5 (agents propose tools, reloaded without a restart) needs tools that are data in a registry, not code paths.
- change: added `addons/server/fried-tools.js`: `createToolRegistry(name, tools, { wrapForCaller })` (role map, flat map or array; `forRole`, `listForRole`, `call` with a 404 `ENOTOOL` error, `register`/`unregister`/`replace` at runtime, `roles`, deterministic `toMarkdown`), `createToolHttpHandlers` (list and call routes that read the registry per request), `createMcpStdioServer` (a stateless stdio shim forwarding `tools/list` and `tools/call`; chunked and split-UTF-8 input) and the schema helpers `str`, `num`, `bool`, `arr`, `obj`.
- tests: `tests/fried-tools.test.js` (15): the three registry shapes, caller binding, wrapping, hot replace keeping the handlers, markdown, HTTP status codes, the MCP shim's protocol answers and fallbacks.
- gates run: see entry 8.
- consumers migrated: none yet; Orchestra's `composer/tools.mjs` and `mcp/orchestra-mcp.mjs` in phase F4b.

## 7. fried-proc: child processes for AI CLIs and checks (phase F4)
- id: 7
- date: 2026-10-22
- friction evidence: no line in `evolution/friction.jsonl` asks for server code; this is the extraction James decided on for phase F4 (Orchestra `docs/fried-plan.md`, open question 1: "full stack (F4 included)"), designed in Orchestra `docs/fried-f4-design.md` section 2. The evidence is duplication and hand edits in Orchestra's composer: line splitting, tree kill, usage-limit detection, reset-time parsing and output sanitising live in `composer/conductor.mjs` (810 lines, 15 commits), `composer/adapters.mjs` and `composer/checker.mjs`, with two different tree-kill variants (design section 7, risk 2).
- change: added `addons/server/fried-proc.js` (`spawnLineProcess`, `killTree`, `lineReader`, `limitHit`, `resetTime`, `sanitizeOutput`, `tailOutput`, `RATE_LIMIT`, `RESUME_FAILED`, `sessionIdOk`), each copied from the composer with behaviour unchanged; `killTree(child)` is the conductor's async variant and `killTree(child, { sync: true })` the checker's.
- tests: `tests/fried-proc.test.js` (14): line buffering and UTF-8, limit detection per stream and adapter, reset times, sanitising and tails, session ids, a real process tree killed within 2 s, `spawnLineProcess` callbacks, limits and failed resumes.
- gates run: see entry 8.
- consumers migrated: none yet; Orchestra's conductor, adapters and checker in phase F4b.

## 8. The AI tooling reads and patches server files; sync delivers to several folders; 0.4.0 (phase F4)
- id: 8
- date: 2026-10-22
- friction evidence: Orchestra's tool and roster files are edited by hand, and often (`composer/tools.mjs` 11 commits, `roster.json` 7), and none of it was addressable: `npm run map` printed only `C:` for `composer/tools.mjs` (34 tools invisible) and nothing about `composer/server.mjs`'s routes, and no patch op could touch a tool or an agent, so plan F5 ("a musician implements it with `addTool`") had nothing to call. Delivering the addons needs a second destination (`composer/vendor/`) next to `dashboard/vendor/`, which one `dest` couldn't express. `npm run build` failed type-checking the four addons (no Node types: `node:path`, `process`, `NodeJS`). No `friction.jsonl` line yet: this is the tooling half of the F4 decision.
- change: `tooling/fried-map.mjs`: `REG:`, `TOOLS:`, `ROUTES:` lines (`registries`, `tools`, `routes` on `buildFriedMap`), browser lines untouched. `tooling/patcher.js`: `addTool`, `setToolDescription`, `setToolInput` (a tool by name; a name in more than one group is refused without `withinGroup`, so Orchestra's two `fried_friction` tools can't be mixed up) and `addRosterAgent` (a JSON roster kept valid, or a JS module; duplicate ids and unknown hand-offs refused, with `-- nearest:`), all in `OPS`, `FRICTION_PARAMS` and the instrumented exports. `tooling/fried-sync.mjs`: optional `targets: [{ dest, files, flat }]`, one lock, every target backed up and restored together; existing fried.json files work unchanged. `jsconfig.json` excludes `addons/server`. Docs: `docs/framework-api.md` (four addon sections, four ops, the map lines, tests), `CLAUDE.md`, `README.md`, `tests/docs-truth.test.js` (addon sections mapped; every addon export must be documented), `CHANGELOG.md`, the F4 note in `docs/MERGE.md`. Version 0.4.0 (`fried.js` `VERSION`, `package.json`, `CHANGELOG.md`).
- tests: `tests/patcher-server.test.js` (12), `tests/fried-map.test.js` (7), `tests/fried-sync.test.js` (+7: flat and nested targets, one source in two targets, rollback of every target on a failed test and on a failed copy, refusals, dry run), `tests/patcher-instrumentation.test.js` (+1: the new ops log their shape only; the op list now has 21 names). Also checked read-only, in memory, on Orchestra's real `composer/tools.mjs`, `composer/server.mjs` and `roster.json`: the map prints all 34 tools by role and the 10 routes, `setToolDescription(..., "fried_friction", ...)` is refused naming both groups, and `addTool` and `addRosterAgent` produce source that parses (and JSON that `JSON.parse` reads).
- gates run (this entry and entries 4-7, on the merged result): `npm test` 135 pass, 0 fail (108 with the four addons merged, + 27 in this step), docs-truth and version (0.4.0) green. `node stress.js` x3: 43/43 each; create 10,000 rows median 3.98 ms (runs 4.18, 3.51, 3.98; baseline 4.3), append 1,000 median 2.17 ms (2.19, 2.17, 1.84; 2.2). `node benchmark.js` x3, medians vs baseline: 1,000 cards 2.34 ms (2.27, +3%); 5,000 8.15 (8.24, -1%); 20,000 24.47 (24.7, -1%); 50,000 60.92 (61.6, -1%); 100,000 state updates 23.91 (25.2, -5%); 600 patcher cycles 307.26 (309.5, -1%; runs 307.26, 300.94, 308.37); final AST VALID. All within 25%. `npm run build` passes (type check clean, JS bundle 37.50 KB / 13.10 KB gzip; `dist` restored afterwards). All run with `FRIED_FRICTION_LOG` unset (entry 3's note).
- consumers migrated: none needed for 0.4.0 itself: every existing export, op, map line and fried.json keeps working. Orchestra adopts the addons in phase F4b (its fried.json gains a `composer/vendor` target with `flat: true`).

## 9. fried-serve: a bound ctx.send, a notFound route, and dot-segment escapes from a static prefix (friction batch, 0.5.0)
- id: 9
- date: 2026-10-22
- friction evidence: three `evolution/friction.jsonl` lines written while Orchestra's `composer/server.mjs` moved onto `createAppServer` (phase F4b):
  - line 6 (consumer `orchestra`, agent `claude-b`, op `createAppServer routes`): want "createAppServer to accept a fallback/notFound route so unknown paths can require auth (Orchestra answers 401 without a token, 404 with one)", workaround "routes wrapped in a Proxy that returns a NOT_FOUND spec (auth: true) for any unknown path-only key".
  - line 7 (op `createToolHttpHandlers + createAppServer ctx.send`): want "fried-tools createToolHttpHandlers to work directly as fried-serve route handlers", error "fried-tools calls ctx.send(code, data) but fried-serve's ctx.send is send(res, code, data)", workaround "wrap ctx: { ...ctx, send: (code, data) => ctx.send(ctx.res, code, data) }".
  - line 8: want "a raw request URL under a staticDirs prefix whose dot segments normalise out of the prefix (e.g. /ui/../package.json) to be answered 404 by the static dir, not routed by the normalised path"; tried "serveStaticDir returns false when the pathname left the prefix, so the request fell through to routes (/ui/../api/health served health, unknown paths 401)"; workaround "server.prependListener('request') rewrites such req.url to /ui/ so it 404s as before".
- change: `addons/server/fried-serve.js` only. A handler's `ctx.send` is bound to its response, `send(code, data, type?, headers?)`; a first argument that is a `ServerResponse` keeps the old `send(res, code, data, ...)` form working. `createAppServer({ notFound })`: a route spec used when no route matches, through the same auth and role checks. `serveStaticDir`: when the normalised pathname has left the prefix but the raw URL starts with it, answer 404 instead of returning `false`. Docs: `docs/framework-api.md` fried-serve section, `CHANGELOG.md` 0.5.0.
- tests: `tests/fried-serve.test.js` (+4, now 9): bound `ctx.send` plus the old form; `createToolHttpHandlers` handlers used directly as routes; a `notFound` spec with auth and the default 404 without it; raw dot segments out of a static prefix answered 404, not routed.
- gates run: see entry 12.
- consumers migrated: none needed. Additive, except that the dot-segment request now gets the static folder's 404 instead of reaching a route by its normalised path, which is what Orchestra already forces by hand. Orchestra drops its Proxy, ctx wrapper and request listener in a follow-up.

## 10. fried-tools: fallbackRole for roles without tools of their own (friction batch, 0.5.0)
- id: 10
- date: 2026-10-22
- friction evidence: `evolution/friction.jsonl` line 4 (consumer `orchestra`, agent `claude-b`, op `createToolRegistry.forRole`, file `composer/tools.mjs`): want "createToolRegistry to let unknown roles fall back to a default role set (Orchestra gives every non-master caller the musician tools)", tried "registry.forRole(role, task) directly; an unknown role returns no tools", workaround "Orchestra's forRole maps role !== 'master' to 'musician' before calling registry.forRole".
- change: `addons/server/fried-tools.js` only: `createToolRegistry(name, tools, { fallbackRole })`. A role not in the role map gets `fallbackRole`'s tools in `forRole`, `listForRole` and `call`; the caller keeps its own role and `wrapForCaller` is given the fallback role. A `fallbackRole` that is not a non-empty string, or names a role with no tools, throws a `TypeError` from `createToolRegistry` and from `replace`. Without the option nothing changes. Docs: `docs/framework-api.md` fried-tools section, `CHANGELOG.md` 0.5.0.
- tests: `tests/fried-tools.test.js` (+2, now 17): unknown roles get the fallback role's tools while known roles are unaffected; without the option unknown roles get nothing, and a missing fallback role is refused.
- gates run: see entry 12.
- consumers migrated: none needed: no behaviour change without the option. Orchestra can pass `fallbackRole: "musician"` and drop its role mapping in a follow-up.

## 11. fried-proc: onParsedLine tells flushed lines apart (friction batch, 0.5.0)
- id: 11
- date: 2026-10-22
- friction evidence: `evolution/friction.jsonl` line 5 (consumer `orchestra`, agent `claude-g`): want "A way to tell parser.flush() lines apart from streamed parsed lines (e.g. a third arg {flushed:true} or a separate onFlushLine), so a caller can cap streamed log lines without also capping the flushed ones.", tried "Passing the adapter's parser straight through; Orchestra caps streamed log lines at 2000 chars but never capped flushed lines, and onParsedLine gets both the same way ('out')."; workaround: `composer/conductor.mjs` hands `spawnLineProcess` a wrapper parser whose `flush()` emits the lines itself.
- change: `addons/server/fried-proc.js` only: `onParsedLine(line, stream, { flushed })`, `{ flushed: false }` for streamed lines and `{ flushed: true }` for what `parser.flush()` returns on close. Two-argument callbacks are unaffected. Docs: `docs/framework-api.md` fried-proc section, `CHANGELOG.md` 0.5.0.
- tests: `tests/fried-proc.test.js` (still 14): the `spawnLineProcess` usage-limit test also asserts the third argument of each line (two streamed, one flushed).
- gates run: see entry 12.
- consumers migrated: none needed: an extra argument only. Orchestra can drop its wrapper parser in a follow-up.

## 12. fried-map lists exported functions on F:; 0.5.0 (friction batch)
- id: 12
- date: 2026-10-22
- friction evidence: `evolution/friction.jsonl` line 3 (consumer `friedjs`, agent `claude-b`, op `map`): want "See exported top-level functions (export function createTools) on fried-map's F: line", tried "node tooling/fried-map.mjs on a server module whose functions are all exported", error "F: line is missing: buildFriedMap only reads bare FunctionDeclaration/VariableDeclaration at top level and skips ExportNamedDeclaration (the design doc's expected output shows F: createTools)", workaround "None in F4a; REG: names the enclosing function instead. Left F: unchanged to keep browser lines byte-identical".
- change: `tooling/fried-map.mjs` only: top-level `export function` declarations and exported consts whose value is an arrow or function expression are listed on `F:` with `(exported)` appended; `buildFriedMap` returns them in `funcs` and in a new `exportedFuncs`. Files without exports print exactly what they did. An exported function-valued const also stays on `C:`, as every const did. Version 0.5.0 (`fried.js` `VERSION`, `package.json`, `CHANGELOG.md`). Docs: `docs/framework-api.md` (the four changes), `CHANGELOG.md`, entries 9-12, the 0.5.0 note in `docs/MERGE.md`.
- tests: `tests/fried-map.test.js` (+1, now 8): exported declarations and arrow and function-expression consts marked `(exported)` next to a plain local function; `funcs` and `exportedFuncs`.
- gates run (this entry and entries 9-11, on the merged result, with `FRIED_FRICTION_LOG` unset): `npm test` 142 pass, 0 fail (135 + 7), docs-truth and version (0.5.0) green. `node stress.js` x3: 43/43 each; create 10,000 rows median 4.80 ms (runs 4.06, 4.80, 4.94; baseline 4.3, +12%), append 1,000 median 2.12 ms (2.12, 2.57, 2.10; 2.2, -4%). `node benchmark.js` x3, medians vs baseline: 1,000 cards 2.37 ms (2.27, +4%); 5,000 8.27 (8.24, +0.4%); 20,000 25.24 (24.7, +2%); 50,000 66.01 (61.6, +7%); 100,000 state updates 24.23 (25.2, -4%); 600 patcher cycles 316.12 (309.5, +2%; runs 316.12, 315.40, 330.96); final AST VALID. All within 25%. `npm run build` passes (type check clean, JS bundle 37.50 KB / 13.10 KB gzip; `dist` restored afterwards).
- consumers migrated: none needed: every existing export, option, callback and map line keeps working. Orchestra adopts 0.5.0 (and drops the four workarounds above) in a follow-up.

## 13. fried-grid: a character grid the virtual DOM does not have to carry (0.6.0)
- id: 13
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, agent `claude-fable`, op `ui / hydrateChildren`): want "draw a 136x42 character grid that changes every frame", error "5,712 vnodes built and diffed sixty times a second just to recolour text; the VDOM has no notion of a region it should leave alone". The consumer is the ASCII version of "We Have Magic at Home" (spellcraft repo, `fried-ascii/`): a desk lit per cell by flickering candles, so most cells change colour most frames.
- change: new `addons/fried-grid.js`, nothing in core. `createGrid` (typed-array cells), `createLight` + `shade` (per-cell RGB light, quantized so a small flicker leaves a cell's key unchanged), `createDots` (2 x 4 sub-cell dots written out as Braille), colour helpers, and `createGridRenderer` (canvas; a per-cell keyed diff; each glyph in each colour drawn once into an atlas; a sprite overlay for motion between cells). The canvas is an ordinary `ui("canvas", { ref })` node. A WebGL back end was considered and left out: the 2D canvas measured 2.5 to 3.5 ms a frame for simulate + paint + light + draw at 5,712 cells, with 600 to 1,300 cells redrawn per frame.
- tests: `tests/fried-grid.test.js` (7): colour arithmetic, grid writes and clipping, light falloff and aspect, quad and blur, shading and quantization, Braille blit, and the renderer against a counting fake canvas (first frame draws all, an unchanged grid draws none, a two-cell change draws two, one atlas slot per glyph and colour).
- gates run: see entry 16.
- consumers migrated: none needed: additive. `whmah-ascii` vendors it through `fried sync`.

## 14. fried-loop: a fixed-step frame loop that sits inside the microtask batch (0.6.0)
- id: 14
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `action`): want "run a simulation every frame without a virtual-DOM render every frame", error "action() schedules a render on every call, changed or not, and there is no frame clock or fixed step in FriedJS".
- change: new `addons/fried-loop.js`: `createLoop({ update, render, step, maxSteps })`. `update` always gets the same `dt`; `render` runs once per animation frame; the loop pauses while the page is hidden and drops time after a stall instead of spiralling. Its header says how it sits with FriedJS: one animation-frame callback, then FriedJS's microtask render, so any number of `state()` writes in a frame make at most one VDOM render; use plain functions, not `action()`, in the loop. Core is unchanged: `action()` still always schedules a render (changing that would alter existing apps).
- tests: `tests/fried-loop.test.js` (6): fixed step at 60, 30 and 120 Hz frames, time dropped after a stall, stop and resume without a jump, pause while hidden, `tick()` by hand, and seven `state()` writes in one frame making one FriedJS render.
- gates run: see entry 16.
- consumers migrated: none needed: additive.

## 15. fried-pointer: tap, hold and drag, and controls inside the element keep their clicks (0.6.0)
- id: 15
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createPointer`): the first version captured the pointer on every press, so a title-screen button drawn inside the same element never got its click ("pointerdown bubbled to the stage, which called setPointerCapture, so the click went to the stage"). Found by running the game in a browser, not by a unit test.
- change: new `addons/fried-pointer.js`: `createPointer(options)` returns `props` to spread onto an element. Per mouse button a press becomes a tap, a hold (after `holdMs`) or a drag (past `dragPx`); `toLocal` converts coordinates once; the callbacks are plain functions. A press that starts on a `button`, `a`, `input`, `textarea`, `select` or `[data-pointer-free]` inside the element is ignored and not captured.
- tests: `tests/fried-pointer.test.js` (7): tap, hold, drag, one press per button, `toLocal` and `press.data`, a press on an inner button left alone, cancel / context menu / wheel.
- gates run: see entry 16.
- consumers migrated: none needed: additive.

## 16. css() takes states, pseudo-elements and at-rules; 0.6.0
- id: 16
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `css`): want "a hover colour and a blinking caret for the game's HUD", error "css() only accepted plain class rules: no pseudo-classes, pseudo-elements or at-rules, so every hover state needed a hand-written <style> tag". A fifth line from the same consumer (op `createDatabase update`, "save one document under a fixed id, creating it the first time") is recorded and NOT acted on here: `fried-db` has no put/upsert, and one consumer's two-line workaround is not enough evidence yet.
- change: `fried.js` `css()` only. Keys of the form `"name:hover"`, `"name::after"`, `"name:not(...)"` attach a rule to the class of the plain key before the first colon in the same call; that class then gets a name of its own instead of a content-deduped one, so the state cannot leak onto another name with the same declarations. Keys starting with `@` are at-rules inserted once, verbatim. Neither adds a key to the returned map; a state whose class is not in the call is ignored. Plain rules behave exactly as before. `VERSION` 0.6.0, `package.json`, `CHANGELOG.md`; docs in `docs/framework-api.md`, `README.md`, `CLAUDE.md`; `tests/docs-truth.test.js` maps the three new addon sections to their modules.
- tests: `tests/css-states.test.js` (5): plain dedupe unchanged, state and pseudo-element rules, the own-class rule, at-rules inserted once, an orphan state ignored.
- gates run (this entry and entries 13-15, `FRIED_FRICTION_LOG` unset): `npm test` 167 pass, 0 fail (142 at 0.5.0, +25: grid 7, loop 6, pointer 7, css 5), docs-truth and version (0.6.0) green. `npm run build` passes (type check clean with the three addons included; bundle 37.95 KB / 13.27 KB gzip). `node stress.js` x3: 43/43 each; create 10,000 rows median 2.92 ms (baseline 4.3); append 1,000 median 2.92 ms (runs 2.83, 3.19, 2.92; baseline 2.2, +33%). That append figure is NOT from this change: the untouched `main` checkout measured 2.87, 2.92, 3.48 on the same machine in the same minute. Node is v26.13.0 here and the baseline was recorded on v24.11.0, so `evolution/baseline.md` needs re-recording (left alone; flagged to James). `node benchmark.js` x3, medians vs baseline: 1,000 cards 2.03 ms (2.27); 5,000 7.29 (8.24); 20,000 20.11 (24.7); 50,000 54.57 (61.6); 100,000 state updates 10.5 (25.2); 600 patcher cycles 306 to 309 (309.5). All within 25%.
- consumers migrated: none needed: every existing export and call keeps its behaviour. `whmah-ascii` (spellcraft `fried-ascii/`, branch `fable/ascii-fried`) vendors 0.6.0 through `tooling/fried-sync.mjs`; its own 303 rule tests ran green on sync.

## 17. fried-raster: figures are shapes, so the grid can be any resolution (0.7.0)
- id: 17
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createGrid`): want "a setting that makes the ASCII finer and finer", error "every figure in the game was hand-placed glyphs, a fixed number of cells big, so the grid could only ever be 136 x 42".
- change: new `addons/fried-raster.js`: `strokeLine`, `strokePath`, `strokeEllipse`, `fillEllipse`, `fillPoly`, `fillRect`, `fillCapsule`, `edgeGlyph`, `EDGE`, `ROUND`. Each takes a `put` callback and fractional cell coordinates, so the same call draws into a glyph buffer or a height field at any size. `strokeEllipse` picks one glyph per side per row by where the cell sits on the curve (a first version chose by the tangent and came out lopsided: caught by its test).
- tests: `tests/fried-raster.test.js` (5): edge glyphs by direction and aspect, lines and paths, the 9 x 3 ellipse character for character and its symmetry at other sizes, fills (ellipse u/v, polygon, rect), a capsule's t and d.
- gates run: see entry 20.
- consumers migrated: none needed: additive. `whmah-ascii` now draws every figure with it.

## 18. fried-light: heights, normals, cast shadows, and a glyph for a brightness (0.7.0)
- id: 18
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createLight shade`): the player's words, "our lighting is off, and needs a system for it", and "I don't know if I'm a fan of using the background drops for colour, I'd rather have only ascii". `createLight` is a flat field (no heights, so no lit sides and no shadows; the game had faked shadows as dark quads) and `shade()` carries brightness on each cell's background.
- change: new `addons/fried-light.js`: `createLighting(cols, rows, { aspect })` with a height per cell, `normals()`, `ambient()`, `addField()`, `point()` (falloff, facing, and a shadow walk through the height field of at most 24 steps a cell, bounded by the tallest thing in the scene), `finish()`; and `toneGlyph(chars, t, jitter, bands)`. `fried-grid`'s `createLight` and `shade` are unchanged (a precomputed field such as moonlight is still made with `createLight` and added with `addField`).
- tests: `tests/fried-light.test.js` (5): normals of a slope, falloff with distance and facing, a tall thing shadowing what is behind it and not what is in front, `addField` and `finish`, `toneGlyph` bands and jitter.
- gates run: see entry 20.
- consumers migrated: none needed: additive.

## 19. fried-grid-ui: when the whole screen is characters, the UI is too (0.7.0)
- id: 19
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `ui css`): the player's rule, "I want ONLY ascii in this game, so we might have to redo the ui and journal, all elements ASCII". The virtual DOM cannot draw into a cell buffer; a second line (op `createGridUi region`): a journal drawn over a log panel never got its clicks, because the panel underneath was declared first and consumed the tap.
- change: new `addons/fried-grid-ui.js`: `createGridUi(theme)` (immediate mode: `begin`, widgets, `end`; `tap`, `wheel`, `key`, `over` from the app's handlers; `region`, `text`, `wrap`, `fill`, `box`, `button`, `row`, `slider`, `scroll`, `input`), `wrapText`, `BOX`, `BOX_PLAIN`. `mute(on)` makes the widgets that follow feel nothing, so what a modal covers can be drawn first and the modal still gets the click; `begin()` un-mutes. `addons/fried-grid.js` gains `TRANSPARENT` (a background value) and `createGridRenderer({ alpha })`, so the UI's grid is its own canvas over the room's, at its own cell size.
- tests: `tests/fried-grid-ui.test.js` (8): wrapping, box and button, row halves, slider by click and wheel, scroll that sticks to the end, text field (typing, backspace, Enter, focus lost by a click elsewhere), `over`, a transparent cell clearing the canvas, and mute.
- gates run: see entry 20.
- consumers migrated: none needed: additive. `whmah-ascii` dropped its whole VDOM HUD (`hud.js`) for it; FriedJS core now only mounts the stage and its three canvases there.

## 20. 0.7.0: what the second pass says about FriedJS
- id: 20
- date: 2026-11-24
- friction evidence: the four `whmah-ascii` lines behind entries 17-19. The `fried-db` put/upsert line from 0.6.0 is still one consumer's evidence and still not acted on.
- change: `VERSION` 0.7.0, `package.json`, `CHANGELOG.md`; docs in `docs/framework-api.md` (three new sections; `TRANSPARENT` and `alpha` in the fried-grid section), `README.md`, `CLAUDE.md`; `tests/docs-truth.test.js` maps the three new sections to their modules (and tests `fried-grid-ui.js` before `fried-grid.js`, since one heading starts with the other). Honest note for whoever reads this next: in this consumer the core (state, ui, mount, css) now does almost nothing: the app is a frame loop writing typed arrays. That is the right split, not a failure of the core, but it means the game stops being evidence about the VDOM. The addons are where its friction lands.
- tests: 19 new (raster 5, light 5, grid-ui 8, plus the fried-grid transparent case inside grid-ui).
- gates run: (`FRIED_FRICTION_LOG` unset) `npm test` 186 pass, 0 fail (167 at 0.6.0, +19). The first run failed docs-truth twice: a double-backtick code span in the new fried-raster section threw off the test's backtick pairing for the rest of the file; reworded, green. `npm run build` passes (exit 0, type check with the new addons included). `node stress.js`: 43/43; create 10,000 rows median 3.36 ms (baseline 4.3); append 1,000 median 2.96 ms (baseline 2.2, the same +33% recorded in entry 16 on untouched `main`: Node v26.13.0 against a baseline taken on v24.11.0, still to be re-recorded). `node benchmark.js` once, exit 0: 100,000 state updates 18.44 ms (25.2); 600 patcher cycles 315.97 ms (309.5). Each of these was run once this time, not three times.
- consumers migrated: none needed: every existing export keeps its behaviour. `whmah-ascii` (spellcraft `fried-ascii/`, branch `fable/ascii-fried`) vendors 0.7.0 through `tooling/fried-sync.mjs`; its 391 rule tests ran green.

## 21. fried-pointer: two buttons at once, and a hold that survives a shaky hand (0.8.0)
- id: 21
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createPointer`): the player's report after an hour of play, "right click hold stone doesn't work yet" and "lost a rock when right clicked". The hold itself worked by script; with a real mouse, four pixels of wobble turned the press into a drag, and the game gives the right button no drag, so nothing happened at all. A second line, found by an independent read of the addon against the Pointer Events spec: a mouse sends `pointerdown` only for its first button and `pointerup` only for its last, so in a game with a hand on each button the second press was never seen and the first could be left open (a chalk stroke that never ends).
- change: `addons/fried-pointer.js`: `dragPx` may be a function of the button; a `pointermove` that names a button and whose `buttons` bit disagrees with the presses in progress is turned into a down or an up; a new press on a button ends the old one (`onDragEnd`, `onUp`); when `buttons` is 0 on an up, any press still open is ended; `onlostpointercapture` cancels. The existing test "each button is its own press" stays (two `pointerdown`s, which a browser does not send for a mouse but a pen or a test can).
- tests: `tests/fried-pointer.test.js` +5 (12): a chord as a browser reports it, a press that missed its release, a press replaced, `dragPx` by button (hold and tap through wobble; the other button still drags), lost capture.
- gates run: see entry 23.
- consumers migrated: `whmah-ascii` passes `dragPx: (button) => (button === 2 ? Infinity : 4)`; its test driver now sends moves the way a mouse does (`button: -1`, the held `buttons`).

## 22. fried-light and fried-grid: the same picture for a third of the cost (0.8.0)
- id: 22
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createLighting point`): the game lit every second or third frame by hand at fine grids, because lighting was most of a 20 ms frame at 313 x 101; and the reviewer measured the shadow of a one-cell post as `#.#.#.#.#.###.#...` (the walk's stride is a row of distance, 2.1 cells across, so it steps over thin things: fingers, a quill). A second line (op `createLight blur`): the glow of what shines was a whole-field clear and blur every frame, 1.9 ms at 313 x 101 and growing with the cube of the scale, for a few hundred shining cells. A third (op `createDots`): a stone's own marks, about a hundred cells, cost a clear and a blit of the whole grid each.
- change: `addons/fried-light.js`: `point()` sweeps outward from the light along a ray to every cell on the rim of its clipped box, keeping the least slope met (the horizon); a cell steeper than the horizon is shadowed by as much as the horizon's thing stands above the ray (the same soft 0.08 to 0.45 as before). `shadows: "walk"` keeps the old code. New `spill(emissive, k, radius)`: a normalised kernel added only round the cells that shine. `addons/fried-grid.js`: `createDots` tracks the bounds of what was set (`touch` for direct writes) and `blit` takes a function; `fill` clips once; `set` floors; `point` with no radius returns. `addons/fried-raster.js`: `fillCapsule` without `Math.hypot`; non-finite shapes draw nothing.
- tests: `tests/fried-light.test.js` +3 (8): no lit cell behind a one-cell post with the sweep (and some with the walk), lights at the edge / off the grid / of no reach, `spill` (conserves `k`, nearest most, clipped at a corner). `tests/fried-grid.test.js` +3 (10): `fill` clipping and `set` flooring, dot bounds and `touch`, a light of radius 0. The existing shadow test (block shadow, untouched in front and to the side, longer for a lower light) passes unchanged on the sweep.
- gates run: see entry 23.
- consumers migrated: `whmah-ascii`: `shade.js` calls `L.spill` instead of clear / convert / blur / addField, and its light decimation now starts at 45,000 cells instead of 18,000. Measured in its own perf line at 210 x 69: light 3.7 ms before, 1.8 ms after.

## 23. 0.8.0: an outline for any shape, and what an independent review found
- id: 23
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `strokeEllipse`): the player turned a stone with the wheel and saw nothing ("rotation isn't in"), because a stone was an axis-aligned ellipse: `strokeEllipse` cannot be turned, and `strokePath`'s outline is all `-|/\`. The rest of this entry is from the review asked for in the player's words, "check the fried tools if they can't be better": a second agent read the six addons and the game with no brief but that, and its findings 1 to 6, 9, 11, 14 and 15 are what entries 21 to 23 act on.
- change: `addons/fried-raster.js`: `strokePoly(put, points, { aspect, glyphs, smallBelow })`. Its first version put outline cells at sharp tips outside the fill; the test that says "every outline cell is a cell the fill covers" caught it, and it now steps further in until the cell's centre is inside. `addons/fried-grid-ui.js`: focus released when its field is not drawn, `input(undefined)`, a narrow `slider`, the caret after a space, `tap(x, y, button)` and `region().tap`, the `row` zone, `wrapText` counting once. `addons/fried-grid.js`: `invalidate({ atlas: true })`, the resize epsilon, sprites of no alpha, a bounded `cssColor` cache. `addons/fried-loop.js`: try / finally round a frame. `VERSION` 0.8.0, `package.json`, `CHANGELOG.md`, `docs/framework-api.md`.
- NOT done from the review, and why: a rim-per-row `strokeEllipse` (finding 10: it would change the look of every outline in a game whose player has just called the look phenomenal; `strokePoly` is the new path instead); a `createSpace` for world units and rotation (12), `ui.modal` (8), sprite scaling in the renderer (13): each is an API with one consumer's evidence, logged in `friction.jsonl` and left for a second.
- tests: `tests/fried-raster.test.js` +2 (7), `tests/fried-grid-ui.test.js` +3 (11), `tests/fried-loop.test.js` +1 (7). 17 new in all (pointer 5, light 3, grid 3, raster 2, grid-ui 3, loop 1).
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 203 pass, 0 fail (186 at 0.7.0, +17). On the way: `strokePoly`'s own test failed first (outline cells outside the fill at a tip: a real defect, fixed), then docs-truth (a method listed as an API bullet: reworded), then the build's type check (`shadows === "walk"` against a boolean default: `String(shadows)`). `npm run build` exit 0. `node stress.js` 43/43; create 10,000 rows median 3.20 ms (baseline 4.3); append 1,000 median 3.01 ms (baseline 2.2: the same Node v26.13.0 against a v24.11.0 baseline as entries 16 and 20, still to be re-recorded). `node benchmark.js` exit 0. Seven friction lines written (five acted on, two recorded as open: `createSpace`, `ui.modal`).
- consumers migrated: `whmah-ascii` (spellcraft `fried-ascii/`, branch `fable/ascii-fried`) vendors 0.8.0 through `tooling/fried-sync.mjs`: stones, the rag and folded cloths are `strokePoly` shapes; `invalidate({ atlas: true })` replaces a resize-to-nothing trick; `dots.blit` gets a function.

## 24. fried-probe: tests with no screen (0.9.0)
- id: 24
- date: 2026-11-24
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createPointer test`): to test the game's two hands end to end, its harness had to rebuild by hand what a browser's mouse really sends (0.8.0's chord fix exists because the first fake events were tidier than real ones, so scripted tests passed while the player's hand failed), a hold timer fired by hand, and a way to read a cell buffer back as text and click words on it. The player's own words on the result: "that can be a cool thing about fried, how fast tests can happen, because they don't need screens". A second line (op `createGridUi button`): a right click pressed every button in the grid UI, "Start again" included.
- change: new `addons/fried-probe.js`: `createMouse`, `createTimers`, `gridText`, `findText`. `addons/fried-grid-ui.js`: `button`, `row`, `slider`, `input` answer to the left button only; `region()` unchanged. `VERSION` 0.9.0, `package.json`, `CHANGELOG.md`, `docs/framework-api.md` (a new section, mapped in `tests/docs-truth.test.js`), `README.md`, `CLAUDE.md`.
- tests: `tests/fried-probe.test.js` (6): timers in order with a timer set by a timer; the mouse's event sequence for a chord, character for character; the mouse with `createPointer` (hold, tap, drag, a right click inside a left press, cancel); wheel / context menu / leave; `gridText` and `findText` (an astral character is one cell; the nth match); a button found by its words, clicked, and reported once. `tests/fried-grid-ui.test.js` +1 (12): the left-button rule.
- also in 0.9.0, found by profiling the consumer with no browser (its renderer runs in Node too): `addons/fried-raster.js` `strokeEllipse` and `strokePoly` keyed their per-outline bookkeeping by a string per cell, every outline, every frame; the keys are numbers now. The larger finding was the consumer's own and is recorded there: a candle whose whole light flickered recoloured a tenth to a third of the screen a dozen times a second.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 210 pass, 0 fail (203 at 0.8.0, +7). `npm run build` exit 0. `node stress.js` 43/43; create 10,000 rows median 3.04 ms (baseline 4.3); append 1,000 median 2.86 ms (baseline 2.2: Node v26.13.0 against a v24.11.0 baseline, as in entries 16, 20 and 23). `node benchmark.js` exit 0. Measured in the consumer: one seeded session of 400 random actions through `createMouse`, with the panels drawn and a save loaded every 40, 366 ms; its 91 tests, 2.5 s.
- consumers migrated: `whmah-ascii` rebuilt its test harness on it (and tests its panels the same way): 91 tests of its hands, panels and sound and a seeded random player, all in Node.

## 25. fried-light: a kept light, because most of a room stands still (0.10.0)
- id: 25
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createLighting point`): the player asked for "high performance high impact" at fine grids. Profiled in Node at 324 x 124 (40,176 cells) with a hand moving: 8.1 ms a frame, and the consumer was already relighting only every second frame above 30,000 cells and every third above 70,000, so the frames that relit cost 12 ms and the hand's shadow trailed the hand. Entry 22's sweep made a whole relight cheaper; nothing made it rarer. A hand is a few hundred cells of forty thousand.
- change: `addons/fried-light.js`: `relight({ ambient, fields, lights, refresh })` and `restore()`, with `kept`. It keeps a copy of the heights and, per lamp, its visibility and its share (colour and power left out). On the next call: one box round the cells whose height changed; normals again inside it (plus one cell); for each lamp whose own numbers did not change, the rays to its rim that cross that box widened by two cells are found (a slab test per ray), the cells they reach from where they first enter the box have their visibility set back to 1 (first pass), those rays are swept again (second pass), and the share is worked out again only on the rows and spans touched. Cells whose share really changed are marked and added up one by one; a lamp that moved, a new ambient or a lamp gone is a box added up row by row. Why two cells: two rays that land in one cell at some distance are less than a cell apart everywhere nearer the lamp, so a ray that shares a reset cell with a ray through the box passes within a cell of the box; without the margin the property test fails (checked by taking it out). The existing `normals()` and `point()` now call the same `normalsIn`, `ray` and `sweep`.
- tests: `tests/fried-light-relight.test.js` (6): the first call agrees with `ambient` + `addField` + `point` to rounding; nothing changed, nothing done; eight seeds of an arm and hand moved 40 times under four lamps, the kept light equal to a fresh one BIT FOR BIT each step, mostly wedges, and fewer rays than whole sweeps; six seeds of lamps moving, changing colour, coming and going and things appearing and vanishing, equal each step, and no share left behind when every lamp is gone; a colour change sweeps nothing, fields are steady until the list changes or `refresh`, a new `shade` works the lamps out again; the ground going flat and rising switches the sweep off and on. Two mutations were tried and both fail the suite: no margin round the box, and no reset of visibility.
- gates run: see entry 27.
- consumers migrated: `whmah-ascii` `src/shade.js` calls `relight` for its steady layer (ambient, moon field, candles) and `restore` before its quick layer; its every-second-frame thinning is gone. Measured there in Node, hand moving: 324 x 124, 8.1 ms a frame (p95 12.5, light at 30 Hz) to 5.2 (p95 6.4, light at 60 Hz); 533 x 170, 13.7 (p95 22.0, light at 20 Hz) to 9.0 (p95 10.9, 60 Hz). About 800 of 2,688 rays a frame. Its picture was compared cell for cell with the old shader over eight scenarios of 200 frames: at most one cell's colour differs in a frame.

## 26. fried-grid: a renderer that writes pixels (0.10.0)
- id: 26
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createGridRenderer draw`). After entry 25 the lighting was no longer the largest cost, and Node could not see what was: measured in the browser (the consumer's `?probe`, timing each stage of a frame) at 313 x 101 with a hand moving, `draw` was 5.5 ms of a 10 ms frame for about 1,300 changed cells: 4.7 microseconds a cell with no new glyphs at all, and a full repaint of 31,613 cells took 149 ms (a look change, a resize, the first frame). A candle carried across the desk changes five to nine thousand cells a frame.
- change: `addons/fried-grid.js`: `createGridRenderer({ pixels: true })`. One `ImageData` the size of the canvas, viewed as 32-bit words; `maskOf(glyph, ink)` draws a glyph once on a cell-sized canvas (`willReadFrequently`) and keeps its alpha; a changed cell is paper where the mask is 0, ink where it is 255, a blend between; over a `TRANSPARENT` paper the ink keeps its own alpha. Changed cells are tracked by row, and each run of changed rows is one `putImageData` of its bounding columns. The first version used one mask a glyph and was visibly not the same picture: 18% of bytes differed by more than 8 levels from the old renderer, the worst by 65. The cause, measured: a browser gives dark text less ink than light text (a five-pixel glyph in white has twice the coverage it has in black; Skia's mask gamma). So a glyph drawn as text has eight masks, one per band of ink brightness (luminance in linear light, brought back), each drawn in a grey of that band; Braille and block characters, which are rectangles, have one. After: 0.2% to 0.6% of bytes differ by more than 8, the worst by 22, total light within 2%.
- tests: `tests/fried-grid-pixels.test.js` (4), on a fake canvas that has pixels and no font: a cell is paper with ink laid over it by the mask (all, half, none), one mask for a glyph and for colours about as bright, a new mask for dark ink, white and blue, each drawn in its band's grey, one mask for a shape whatever the ink; only changed cells are written and each band of changed rows is one put with the right rectangle; over nothing, ink keeps its alpha and paper is clear, and a full block inks its cell; it counts the same changed cells as the canvas-call renderer over 30 random frames.
- gates run: see entry 27.
- consumers migrated: `whmah-ascii` `src/main.js` makes both its renderers with `pixels` (`?canvascalls` in the address goes back, to compare). Measured in its page at 313 x 101: `draw` with a hand moving 5.5 ms to 0.5 ms; a full repaint 149 ms to 5 ms; a whole frame with a hand moving 10.2 ms to 4.9 ms.

## 27. 0.10.0: measure where the frame goes before believing where it goes
- id: 27
- date: 2026-11-25
- friction evidence: the two `whmah-ascii` lines behind entries 25 and 26. The lead handed over from the last session was "the hand relights the steady layer every frame". The first profile said the largest cost was the consumer's own glyph picking (32%, every cell re-picked whenever anything changed; fixed there, not here), then the sweep (25%); the browser then said the canvas cost more than either. Each of the three was found by measuring, and none by reading.
- change: `VERSION` 0.10.0, `package.json`, `CHANGELOG.md`; `docs/framework-api.md` (the kept light in the fried-light section, `pixels` in the fried-grid section), `README.md`.
- NOT done, and why: a WebGL renderer (one draw call, no cost per changed cell at all) was weighed against `pixels` and left: it cannot be tested in Node, it needs a fallback anyway, and `pixels` already takes the canvas from the largest cost to a twentieth of the frame. A banded changed region for `relight` (several boxes hugging a diagonal arm, for fewer rays) is the next step if rays matter again: they are 1.5 ms of a 9 ms frame at 533 x 170. `createSpace` and `ui.modal` (entry 23) are still one consumer's evidence.
- tests: 10 new (relight 6, pixels 4).
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 220 pass, 0 fail (210 at 0.9.0, +10). `npm run build` exit 0 (type check passed first time). `node stress.js` 43/43; create 10,000 rows median 2.81 ms (baseline 4.3); append 1,000 median 2.64 ms (baseline 2.2: Node v26.13.0 against a v24.11.0 baseline, as in entries 16, 20, 23 and 24). `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` (spellcraft `fried-ascii/`, branch `fable/ascii-fried`) vendors 0.10.0 through `tooling/fried-sync.mjs`; its 391 rule tests and its game tests ran green in the sync.

## 28. fried-light: what changed is a shape, not a box (0.11.0)
- id: 28
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createLighting relight`): entry 27 left "a banded changed region for `relight`" as the next step if rays mattered again. They did the same afternoon: with a lit candle carried at 533 x 170 the consumer measured 2,185 of 4,218 rays a frame and the two lamps that stood still swept whole about every second frame, because what changed (a hand, and an arm running from it to the edge of the grid) is a thin diagonal strip whose one box is a quarter of the room, and a lamp near the arm's root saw that box as most of its view.
- change: `addons/fried-light.js` `relight()`: the height comparison now records, for each row, the first and last changed cell (`dlo`, `dhi`) as well as the one box. For a lamp that did not move, the rays to sweep again are chosen by direction: for each changed row, the four corners of the box round its span, two cells wider all round, give angles as the lamp sees them (measured from the direction of the middle of what changed, so they do not wrap); every rim ray whose own direction lies between the least and the most is swept again. Each lamp keeps the direction of each of its rim rays (`rimA`, filled when the lamp is swept whole). A lamp that stands inside one of those boxes, or sees them more than 0.9 pi wide, is swept whole. The first pass resets a ray's cells from its first sample inside a changed SPAN (it was: inside the box). Where a slope may differ (for the share, not the shadow) is each changed row's span and a cell more, with the rows above and below. The `crosses` helper is gone; `enters` remains (where a ray's walk may start).
- tests: `tests/fried-light-relight.test.js` +1 (7): an arm three cells wide running away from a lamp nearly along its line of sight, moved twelve times: in part every time, bit for bit the light from nothing every time, and 68 rays a step of 620 on the rim (the box round the arm is about half the lamp's view). The eight-seed and six-seed property tests of entry 25 pass unchanged. Mutation tried: the two-cell margin taken off the row boxes fails two of them.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 221 pass, 0 fail (220 at 0.10.0, +1). `npm run build` exit 0. `node stress.js` 43/43; create 10,000 rows median 2.38 ms (baseline 4.3); append 1,000 median 2.45 ms (baseline 2.2: Node v26.13.0 against a v24.11.0 baseline, as in entries 16 to 27). `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` vendors 0.11.0. Measured there: a hand moving, 803 to 632 rays a frame at 324 x 124 and 967 to 776 at 533 x 170; lamps swept whole per frame 0.20 to 0.04. The larger change of the same pass is the consumer's own and worth recording here because it is about what this addon is for: the consumer found that carrying a lamp costs every cell whatever is kept, and now works the light out on a grid of its own (one cell to two by two of the room's past 340 columns) and smooths it up; it measured the price too (things' tops come out a little brighter, 0.024 mean difference in tone), which is why it does not do so below 340.

## 29. fried-probe: chance, time and trouble (0.12.0)
- id: 29
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-probe`): by its eighth pass the consumer had written the same seeded stand-in for `Math.random` six times (its test harness, three over-time tests, a whole-session script for the real page, a script that makes saves with old versions of itself), and this repo's own relight tests a seventh; it had worked out "did this value drift or jump, breathe or flicker" by hand in two tests (a largest step, a count of turns), after a pass in which things that move were judged from still screenshots and one of them was wrong (dust that popped at an edge); and it had hooked `console.error`, `console.warn` and the window's error events by hand twice to run a session through the real page with nobody reading the console.
- change: `addons/fried-probe.js`: `createRandom(seed)` (the generator the consumer was already using, so its seeds give the same runs; `install()` returns the restore), `series(values)`, `watchErrors({ target, quiet })`. Nothing existing changes.
- tests: `tests/fried-probe.test.js` +3 (9): the same seed gives the same numbers and can stand in for `Math.random` and be put back; `series` on a breath against a flicker of the same span and on a drift against a jump of the same length, a pause at the top counted as one turn, the empty and the single reading; `watchErrors` keeps a console error with an Error in it, a warning with an object, an uncaught error and an unhandled rejection, and puts the console and the listeners back.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 224 pass, 0 fail (221 at 0.11.0, +3). `npm run build` exit 0. `node stress.js` 43/43; create 10,000 rows median 2.47 ms (baseline 4.3); append 1,000 median 3.45 ms (baseline 2.2). That append figure is the worst yet recorded here (2.25 to 3.0 in entries 16 to 28): the consumer's 900-session random player was running on the same machine at the time, and nothing in this change is on that path (it adds three functions to a test addon), but it was run once and this is what it said. `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii`: `test/harness.mjs` and `test/alive.test.mjs` use `createRandom`; `test/alive.test.mjs` uses `series` for the flame's breathing; `tools/session.js` (the whole-session script for the real page) uses `createRandom` and `watchErrors`.

## 30. fried-grid: a font that arrives late (0.12.1)
- id: 30
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createGridRenderer draw`): the consumer's whole-session script for its real page ends by reading the canvas back and comparing it with a fresh full draw of the same grid. At its usual window they were the same to the byte. In a small window, on a load where the fonts were not yet in, 92,926 bytes of 629,000 differed, and still did after a forced full redraw; they were the same again only after `invalidate({ atlas: true })`. So it was not the cell diff: the kept glyphs were not the glyphs a fresh renderer drew. `document.fonts.status` was still `loading`, with 12 faces. The consumer already did the documented thing (`document.fonts.ready.then(() => invalidate({ atlas: true }))`), and that had run: `ready` resolves when nothing is loading, which is true before the first `fillText` has asked for a face that loads on demand.
- change: `addons/fried-grid.js`: `createGridRenderer` takes `fonts` (default `document.fonts` where there is a document, `null` for none) and on its `loadingdone` event rebuilds the atlas (or, with `pixels`, the masks and the picture) and marks everything for redrawing. Both ways of drawing had the fault; both are fixed by the one listener.
- tests: `tests/fried-grid-pixels.test.js` +1 (5), for both ways of drawing: a font set that can be told a font has arrived; before the renderer has a size the event does nothing; after it, an unchanged grid is drawn again in full and every glyph is made again (with `pixels`, each mask is drawn a second time); with `fonts: null` it simply draws.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) `npm test` 225 pass, 0 fail (224 at 0.12.0, +1). `npm run build` exit 0. `node stress.js` 43/43; create 10,000 rows median 4.47 ms (baseline 4.3, the slowest recorded in these entries; within the 25%); append 1,000 median 2.76 ms (baseline 2.2: the Node v26.13.0 against v24.11.0 difference of entries 16 to 29). `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` vendors 0.12.1 and needs no change (its own `fonts.ready` line stays, harmless). Verified in its page: the same small window, the canvas read back after the fonts were in, 0 bytes differ.

## 31. fried-pointer: a hold that may still be carried off (0.13.0)
- id: 31
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createPointer move`): the consumer's owner, playing, held the left button on a live stone (it lights while touched), then moved to carry it off: nothing happened, and he had to let go and press again, losing the light. In `move()` a press that had been held could never start a drag (`if (!press.held) ...`), so every hold was final, by design and with no way out.
- change: `addons/fried-pointer.js`: `createPointer` takes `dragAfterHold` (`false` by default; `true`, or a function of the press so it can read the `data` set in `onDown`). When it says so, a held press moved past `dragPx` starts a drag as well; `press.held` stays true for `onDragStart` to read. Nothing changes for anyone who does not pass it.
- tests: `tests/fried-pointer.test.js` +1: by default a held press moved is neither drag nor tap (as before); with `true` it becomes a drag after its hold, and not within `dragPx`; as a function, only where the press's data says so, and `press.held` is true at `onDragStart`; a press moved before its hold is a plain drag with no hold, either way.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) see the commit: `npm test`, `npm run build`, `node stress.js`, `node benchmark.js`.
- consumers migrated: `whmah-ascii` passes `dragAfterHold: (press) => press.button === 0 && press.data && press.data.kind === "stone"`: a stone held (and lit, if live) can be carried off without letting go.

## 32. fried-grid: another font, while running (0.14.0)
- id: 32
- date: 2026-11-25
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createGridRenderer font`): the consumer's owner asked for font choices in the game's settings ("gimme some more immersive font options in game in settings ill choose"). `createGridRenderer` took `font` once, at creation, into a closure; the only way to change it was a new renderer, with new canvases and a fresh atlas, and the consumer's own code holding the old one.
- change: `addons/fried-grid.js`: the font and weight are kept in variables; `setFont(font, weight?)` changes them, rebuilds the atlas (or, with `pixels`, the masks) when the renderer has a size, and marks every cell to be drawn again. A `font` getter says which font it draws in. Same font again: nothing happens and it returns false.
- tests: `tests/fried-grid-pixels.test.js` +1: in both ways of drawing, the first draw is in the first font; after `setFont` the whole grid is drawn again and the canvas is given the new font; the same font again draws nothing; before a size it only remembers the font.
- gates run: (`FRIED_FRICTION_LOG` unset; each run ONCE) see the commit: `npm test`, `npm run build`, `node stress.js`, `node benchmark.js`.
- consumers migrated: `whmah-ascii` offers fonts in its settings menu and calls `setFont` on both of its renderers, then refits.

## 33. fried-march: a camera that looks across, not down (0.15.0)
- id: 33
- date: 2026-11-28
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-raster/fried-light`): the consumer's owner asked for an intro film, "a very immersive kind of cinematic camera angle ... six to eight different scenes, different camera angles, all ASCII". `fried-raster` draws flat figures and `fried-light` lights a height field: both are a picture seen from straight above, and neither can say "a camera low along the desk", "the hand hides the stone from this side" or "the sparks behind her hand are hidden". The consumer wrote its own ray marcher into `src/film.js` (signed distance shapes, a camera, a depth buffer, soft shadows, fog, outlines from a depth and thing buffer, glyph from light: about 350 lines of the film's 629). The owner, on the next turn: "any functionality that we build, we kind of have to use Fried, and if we can't, we have to build it into Fried".
- change: new `addons/fried-march.js`: `ellipsoid`, `capsule`, `box` (with `yaw`, `pitch`, `round`), `cylinder`, `plane`, `distance`, `local`, `pickLit` and `createMarcher()` with `render(grid, scene, opts)`, `project`, `visible`, `loose`, `depth`, `ids`. What it took from the consumer and made general: the per-ray candidate list (the shapes whose bounding spheres a ray passes, found once per ray: in the consumer this took the slowest shot from 620 ms to 37 ms a frame); `top`, a flat top met where the ray crosses its plane (a low camera skimming a table otherwise creeps toward it in ever smaller steps); soft shadows shared by neighbouring characters on one thing; outlines where a thing stands in front of a different thing farther off (by thing, not by depth alone: by depth alone a table's own receding top drew false lines across itself, which the consumer saw in screenshots); `shadow: false` for a shape that shines (a flame); the surface callback (the consumer's chalk, a mark on a stone's top, a window, a seal) and a `pick` hook (its three looks: light on dark, one amber gun, ink on paper). What changed in moving it: the shadow-sharing key is the thing, not the material (two stones side by side no longer share a shadow); `maxT` defaults to 100, not the film's 3 (a test scene four units deep met nothing past three).
- tests: `tests/fried-march.test.js` (7): each shape's distance and frame (a yawed egg, a lid pitched on its hinge, a cylinder's top and side); the nearest surface wins at the middle whatever order two balls are listed in, the same picture either way, and a shape no ray comes near changes nothing (the candidate culling); outlines on the ball's rim against the wall and nowhere inside it, none where it sits on the floor, none with `outline: false`; the side toward a light brighter, the floor under a ball darker than beside it under a light above, and no shadow from a `shadow: false` ball; a flat top met analytically agrees with one marched to (what each character shows, 98%; how far, 97% within 1%); `project` lands on the shape it shows, `loose` draws the spark in front of a ball and hides the one behind it; a shining surface drawn in its own colour in the dark, the default pick blank in the dark and dense in the light, and a pale mark (`own`) holding its glyph in the dark.
- gates run: see entry 35.
- consumers migrated: `whmah-ascii` `src/film.js` renders on it (629 lines to 439; what is left is the film: the room, her hands, what each surface looks like, the looks, the captions, the title). Its 48 reference frames (eight shots, three moments each, two looks, 128 x 40) drawn before and after: the glyphs are the same in every frame but one, where one cell of 5,120 differs; 4.2% of cells keep their glyph and differ in ink (the shadow-sharing key). A frame at 144 x 43, median by shot, 12 to 34 ms, as before.

## 34. fried-reel: a run of timed shots (0.15.0)
- id: 34
- date: 2026-11-28
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-loop`): the same film needed eight shots of set lengths, sounds at moments within them, each sound once however the frames fall, a skip, and a call when it is over; the consumer wrote the clock, the cue table and the skip by hand, and a `shotAt(t)` to find which shot and how far through.
- change: new `addons/fried-reel.js`: `createReel(shots, { onCue, tail })` -> `{ play, skip, step, at, playing, time, length }`. It draws nothing and owns no clock: stepped from the app's loop.
- tests: `tests/fried-reel.test.js` (3): `at` at the start, a boundary, half way, past the end and before the start; each cue once and in order even when one step passes several, the end after the tail and only once, a second play firing the cues again; `skip` ends it at once with one `onDone`, a stopped reel's `skip` does nothing, a reel with no `onDone` simply ends.
- gates run: see entry 35.
- consumers migrated: `whmah-ascii` `createFilm` is a reel with the game's sounds as cues (tail 0.6 s); `filmFrame` asks the reel which shot and how far through.

## 35. fried-grid-ui: a setting in steps, and a label over a point (0.15.0)
- id: 35
- date: 2026-11-28
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createGridUi slider`): the consumer's owner asked for the wheel's setting ("how much my touch gives", seven steps) to be "very clear with visual markers". `slider` is one colour, `[===---]`, 0 to 1, a twentieth a wheel frame: it cannot show steps, a colour per step (blue only fills a stone, gold lights it, red floods the rings) or the range not reached. The consumer drew the gauge cell by cell with `grid.set` and two buttons, and placed two labels over a point by hand (the name of what the pointer rests on; the same gauge over the hand when the setting changes), each clamping to the view and drawing its own `▾`.
- change: `addons/fried-grid-ui.js`: `steps(id, x, y, n, index, { glyphs, ink, arrows, live, bg })` returns the new index (a click on a step chooses it, the arrows one step, the wheel a step a turn); `tip(x, y, w, { bounds, rise, bg, fg })` returns where to write; `region()` reports `turns` beside `wheel` (a step a turn needs the count, and `wheel` is the movement added up: a browser's 100 a notch would be one step for any number of notches in a frame). Nothing existing changes.
- tests: `tests/fried-grid-ui.test.js` +2 (16): steps drawn `◂ ▁▂▃▅▆▇█ ▸`, on up to the index and off above in the given inks, a click on a step, both arrows and their ends, the wheel up and down a step a turn, a right click doing nothing, drawn only (`▕ ▏`, deaf, not part of the UI under the pointer), its own glyphs without arrows; a tip centred three rows over its point with its pointer and its bar filled, kept inside bounds at a corner and inside the grid on the right.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v22.23.5) `npm test` 239 pass, 0 fail (227 at 0.14.0, +12: march 7, reel 3, grid-ui 2). `npm run build` exit 0 (type check clean with both new addons; the two needed a typedef for the marcher's options; bundle 37.95 KB / 13.27 KB gzip, the dashboard's, unchanged). `node stress.js` 43/43. Its timings swing in this container: four runs of 0.15.0 gave create 10,000 rows 6.91, 8.29, 7.38, 7.22 ms and append 1,000 6.11, 7.40, 2.62, 3.14 ms; 0.14.0 unchanged, run the same way between them, 8.61 and 3.31 ms, and before any change 6.04 and 2.07 ms. Nothing on that path changed (`fried.js` differs only in `VERSION`), so these are the machine; against `evolution/baseline.md` (4.3 / 2.2, Node v24.11.0) create is outside the 25% here for 0.14.0 as well. `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii`: the gauge in its hands' panel is `steps` (a click on a bar now goes straight to that setting, which it could not before), the gauge over the hand when it changes is `steps` drawn only inside a `tip`, and the name of what the pointer rests on is a `tip`. Its `fried.json` lists the two new addons and its test command became `node test/run.mjs` (a list of files, like this repo's `tests/run.mjs`: `node --test test/` fails on Node 22, which made `fried sync`'s test step fail and roll back here).

## 36. fried-tape: what is the same every time is worked out once (0.16.0)
- id: 36
- date: 2026-11-28
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-march render`): the owner watched the intro film entry 33 made and found it coarse and choppy: "maybe it could just be a little bit higher ... ASCII density. It's a little bit choppy as well ... use the renderer first ... get the final version done of what we like, and then ... make a movie, so it doesn't actually take any strain". Live, fried-march drew it at 144 columns in about 21 ms a frame (median, Chromium), at most 30 times a second and fewer on a slow machine; finer costs more than a frame. The film is the same every time it plays.
- change: new `addons/fried-tape.js`: `createTapeWriter({ cols, rows, fps, bits, keyEvery })` (`add(grid, x, y)`, `finish()`), `readTape(bytes)` (`draw(frame, grid, x, y, paper)`, `frameAt(seconds)`), `gzip`, `gunzip`. A tape keeps each cell's glyph and ink (not paper) as indices into tables of the glyphs and inks met, inks to `bits` a channel; a frame is whole (the first, every `keyEvery`, or when that is smaller: a cut) or the runs of cells that changed; numbers are LEB128. Reading indexes every frame's place once, keeps the state of the frame drawn last, and goes on from it or from the nearest whole frame. No dependency: gzip is the CompressionStream browsers and Node 18+ have. Why not a video file: a video of the picture is fixed to one size and blurs when scaled; a tape is characters, drawn by the same renderer at any size (the consumer's 901 frames of 240 x 49 cells are 3.0 MB gzipped, where their glyphs and inks as 32-bit numbers would be 85 MB).
- tests: `tests/fried-tape.test.js` (5): forty frames of a moving picture with a cut played back exactly (inks to 8 bits); frames drawn out of order (back, ahead, the same twice) equal to the frames recorded, and `frameAt` at the ends; inks kept to 5 bits and nothing below them, ten unchanged frames costing a few bytes in all, a tape across a cut smaller than one of whole frames and right after the cut; a region of a bigger grid recorded and played into a region of another on the paper given, cells past either edge blank or skipped; gzip and back, and a tape that is not one, cut short, or of another version refused.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v22.23.5; each run once) `npm test` 244 pass, 0 fail (239 at 0.15.0, +5). `npm run build` exit 0 (type check clean). `node stress.js` 43/43; create 10,000 rows median 5.89 ms, append 1,000 median 3.36 ms (this machine swings: entry 35). `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` records its film with `tools/bake-film.mjs` (240 x 49 at 30 frames a second, 901 frames, 46 s in Node; 7.3 MB of tape, 3.0 MB gzipped) to `media/her-film.tape.gz`, fetches it while the title is up and plays it; until it is there (or with `?livefilm`) the film is worked out live as before. Measured in its page: a frame from the tape 1.7 ms median (p95 3.7) at 1440 x 900, 2.4 (p95 5.5) at 1920 x 1080, against about 21 ms live at 144 columns. Its tests check the recording against the film drawn now (three frames, glyph and ink), so a change to the film without recording it again fails.

## 37. fried-pointer: the margin before a drag, per press (0.17.0)
- id: 37
- date: 2026-11-28
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `createPointer dragPx`): the owner asked for the right hand (left button) to work a chalk ring with no stone by being held still on the desk, "otherwise if using chalk it rubs out the chalk, which doesn't feel right ... Rather if left click hold and drag then it rubs chalk". The same button draws lines and carries things (a 4 px margin) and, with an empty hand on the desk, rubs chalk out when dragged; a hold with an ordinary unsteady hand passed 4 px before the hold came and became a drag that rubbed out the very ring the hand was laid in. `dragPx` could only be a function of the button, so a wider margin there would have made every line and carry start late.
- change: `addons/fried-pointer.js`: the margin is asked for with the press (`dragPx(button, press)`), after `onDown` has set `press.data`. Nothing else changes; a `dragPx(button)` ignores the second argument.
- tests: `tests/fried-pointer.test.js` +1 (14): a press marked in `onDown` as one to hold keeps its hold through ten pixels of wobble and becomes a drag at twenty, and a press not marked keeps the narrow margin.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v22.23.5; each run once) see the commit: `npm test`, `npm run build`, `node stress.js`, `node benchmark.js`.
- consumers migrated: `whmah-ascii` `src/input.js`: `dragPx: (button, press) => button === 2 ? Infinity : press.data.flat ? 14 : 4`, `flat` set in `onDown` for an empty right hand pressed on the bare desk. Held, that hand now lies flat and works a ring as the left hand does; dragged, it rubs. Its test `test/bothhands.test.mjs` holds a shaky hand by the ring's chalk and counts the chalk (it fails with the old 4 px margin).

## 38. fried-march: the camera both ways, for a room drawn flat (0.18.0)
- id: 38
- date: 2026-11-29
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-march camera`): the owner asked for the whole room to be drawn from ONE eye, "sitting at the desk, looking down at it", with every element adapting and "clicks land where things are drawn". The room is a flat top-down picture drawn cell by cell (fried-raster, fried-light), not marched; it needs where a point lands on the grid and where a cell's sight meets the table, the wall or the floor. fried-march already had exactly that camera, but only inside render() (its basis built inline) and project() tied to a marcher after a render.
- change: `addons/fried-march.js` exports `createCamera(camera, { cols, rows, aspect })` -> `{ project, unproject, ray, scaleAt, pos, fw, rt, up, focal }`, the same arithmetic render() uses (its rays go through each cell's middle; `project` returns continuous cells, so `floor` is the cell). render() itself is unchanged.
- tests: `tests/fried-march.test.js` +1: points on a table projected and unprojected back to within 1e-9; a ball rendered by render() is shown in the very cell createCamera projects its centre to, the marcher's own project agrees, and that cell's ray points straight at it; farther is smaller; behind the eye and a sight that never meets the plane are null.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v26.13.0; each run once) `npm test` 246 pass, 0 fail. `npm run build` exit 0 (type check clean). `node stress.js` 43/43. `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` `src/world.js` sees its room from one camera (`createCamera`): `toCell` projects a point of the desk, the wall or the floor, `toWorld` unprojects a cell onto whichever of them its sight meets first, so the desk recedes, the wall stands up from its back edge and a click lands where the thing is drawn.

## 39. fried-raster: the hull, for a thing standing up from one eye (0.19.0)
- id: 39
- date: 2026-11-29
- friction evidence: `evolution/friction.jsonl` (consumer `whmah-ascii`, op `fried-raster fillPoly`): ONE EYE's third piece, "things show a sliver of their front". The consumer draws a standing thing's top lifted by its height through the camera and its foot under it in a darker tone. Where the top moves farther than the thing is wide (a candle at the back corner of the desk, 1.6 rows up and 2.3 columns aside at the coarsest grid), the two come apart and the top floats above its foot. The solid between two outlines is their convex hull; fried-raster could fill and outline any polygon but had nothing that makes one.
- change: `addons/fried-raster.js` exports `hull(points)` (Andrew's monotone chain): the convex hull as a closed outline in order, points that are not finite left out, fewer than three given back as they are. Nothing else changes.
- tests: `tests/fried-raster.test.js` +1: a square's inner points and a point on its edge are not corners; the hull of two ellipses with a gap between them fills the cell half way between, covers both, and strokePoly outlines it on its own rim; a point that is not finite is left out.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v22.23.5; each run once) `npm test` 247 pass, 0 fail. `npm run build` exit 0 (type check clean). `node stress.js` 43/43. `node benchmark.js` exit 0.
- consumers migrated: `whmah-ascii` `src/scene.js`: every standing thing (a stone, a candle, her journal, the tools, the music box, the amethyst, my pack) is drawn as the hull of its foot and its lifted top in a darker tone, then its top over it: the strip that shows is its front, or off to one side the side that faces me.

## 40. fried-look: the look is FriedJS's own, and four asks closed (0.20.0)
- id: 40
- date: 2026-12-13
- friction evidence: the owner asked (2026-12-13, for Ori's tamagotchi overhaul) that the ASCII style of Spellcraft's game "become fried game engine's default style", and that changes other agents had found for fried be made. `evolution/friction.jsonl`: consumer `ori-bot`, op `fried-look pixelsToCells` (the look lived only in Spellcraft's `shade.js` and `world.js`; nothing turned pixel art into glyphs). Asks open since 2026-11-24, consumer `whmah-ascii`: op `createDatabase update` (`update()` does nothing for a new id, so its save checks `.value.some` and calls `insert` the first time); op `createGridUi mute` (modality spread over three places; a `ui.modal` proposed in review); op `fillEllipse strokePath` (every scene helper exists only to turn metres into cells, rotation hand-rolled; a `createSpace` proposed in review). Entry 23 and 27 left these as "one consumer's evidence"; Ori is the second.
- change: new `addons/fried-look.js` and `addons/fried-look.d.ts` (types, for TypeScript consumers): `LOOKS`, `DEFAULT_LOOK`, `createLook` (`bare`, `drawn`, `shine`, `ui`, `css`), `RAMPS`, `FONTS`, `toneOf`, `amber`, `pixelsToCells`, `paletteRows`, `paintCells`. The ink rules are Spellcraft's `shade.js` per look, the ramps and fonts its `world.js`. `addons/fried-db.js`: `.put(item)`. `addons/fried-grid-ui.js`: `modal(id, x, y, w, h)`. `addons/fried-raster.js`: `createSpace`. `addons/fried-grid.js`: `createGridRenderer`'s default `font` is the look's plain type (ending in `monospace`) instead of `monospace`. `createGridUi`'s default theme was already Spellcraft's colours; a test now holds it equal to the default look's.
- tests: new `tests/fried-look.test.js` (5): the three looks, the default and its theme; bare surfaces dense in light and inked in the dark on paper, amber whatever the colour, fire red on paper; pixel art to cells (edges, soft top and bottom, a dark eye sparser than the body and never a hole, the cut-out); paintCells' runs and glyphs on a fake context; the renderer's default font. New `tests/fried-db.test.js` (2): put adds then replaces whole, in place, makes an id; update still ignores a missing id. `tests/fried-grid-ui.test.js` +1: a modal takes taps and the wheel outside it and reports a click away, a button inside it works though a region under it was declared first, `over()` everywhere, all lifted when it is not called. `tests/fried-raster.test.js` +1: createSpace's circle covers what fillEllipse's does, a quarter turn stands a bar up, toCell and toUnit round-trip, a part turned at its joint keeps the joint, (u, v) stay within the ellipse turned. `tests/docs-truth.test.js` checks the fried-look section.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v22.23.5; a cloud container, not the baseline machine) `npm test` 256 pass, 0 fail (247 at 0.19.0, +9). `npm run build` exit 0 (type check clean; payload 15.73 KB). `node stress.js` 43/43; create 10,000 rows 11.37 and 8.36 ms, append 1,000 4.80 and 5.01 ms; `origin/main` run the same way between them, 7.89 and 8.66 ms, 5.84 and 3.91 ms. `node benchmark.js` exit 0 (1,000 cards 6.58 ms against main's 4.26; 50,000 cards 70.51 against 77.53; 100,000 updates 14.73 against 17.81). `fried.js` differs only in `VERSION`; the swings are this machine (entry 35). `evolution/baseline.md` (Node v24.11.0, James's box) not re-recorded from here.
- consumers migrated: `ori-bot` (new consumer, its own pull request): `fried.json` vendors `fried-grid.js`, `fried-look.js` and `fried-look.d.ts`; its `PixelSprite.svelte` draws every sprite through `pixelsToCells` and `paintCells`. `whmah-ascii` (Spellcraft) needs nothing: nothing it uses changed behaviour, it passes its own font, and moving its save to `put`, its journal to `modal` and its scene helpers to `createSpace` is left for its own change.

## 41. fried-look: fine pixel art, the glyph by its shape (0.21.0)
- id: 41
- date: 2026-12-13
- friction evidence: `evolution/friction.jsonl` (consumer `ori-bot`, op `fried-look pixelsToCells`): the owner asked for Ori's sprites to be drawn with "no backgrounds ... rather have the ascii be more fine and achieve greater detail". Without the ground cut-out behind them the glyphs alone must carry the outline, and pixelsToCells only knew a cell's top half from its bottom half: every other glyph came from brightness. Ori also had to average its sprites 2 x 2 (`shrink`) before them so a glyph stays at least 6 device pixels wide, which lost small features such as an eye.
- change: `addons/fried-look.js`: `pixelsToCells(pixels, { fine: true })` reads 2 x 4 pixels a cell and takes the glyph nearest (fewest differing pixels) to the shape its inked pixels make, from a table of shapes, each glyph for the edge its ink makes (ink in a cell's right column is the shape's left edge, `(`) (`' " ^ - _ . / \ ( ) | = : v`); a solid cell takes the ramp as before, or with nothing beside it `(` or `)` as in the plain mode. On the picture's edge the glyph follows the silhouette (every filled pixel) and the ink only gives the colour, so a dark outline (woodcut's ink) and a light body (scratch's) make the same edge. A cell of two clearly different tones (luma range over 0.22) inks the light part (the dark on paper) and a solid cell mostly inked round a small patch is `o` (on an edge the other tone is an outline, so the ink keeps its shape). `fineGlyph(mask)` exported. Without `fine` nothing changes.
- tests: `tests/fried-look.test.js` +2 (7, the second also checks a solid cell at either side): a face with dark eyes in fine mode: soft corners, the slants, the eyes kept as rings, the legs; the bottom row and left column masks; plain mode unchanged; on paper the eye is the ink. And a dark-outlined bar: the same left and right edge glyphs in scratch and woodcut.
- gates run: (`FRIED_FRICTION_LOG` unset; Node v26.13.0; Windows, James's PC; each run once) `npm test` 258 pass, 0 fail (+2). `npm run build` exit 0 (payload 15.73 KB). `node stress.js` 43/43. `node benchmark.js` exit 0.
- consumers migrated: `ori-bot` (branch `claude/ascii-look`): `PixelSprite.svelte` draws with `fine: true` and no ground, so a sprite at 3 device pixels or more a pixel is never shrunk.

## 42. The gates write no friction, and a lock follows a docs-only commit (0.21.1)
- id: 42
- date: 2026-12-14
- friction evidence: `evolution/friction.jsonl`, the two lines still open after entry 41, which the owner asked to fix (2026-12-14). Consumer `friedjs`, op `benchmark gate` (2026-10-21): inside an Orchestra task, where the composer sets `FRIED_FRICTION_LOG` for every command, `node benchmark.js` logged about 1,800 patcher "ok" lines over three runs into the task's harvest log and its patcher number read +76% (545 ms against 309.5), a false gate failure; the line suggested the scripts unset the variable themselves. Since then only `docs/MERGE.md` and each entry's "gates run" said to run them with it unset. Reproduced here: one run with it set wrote 601 lines (Node v22.23.5 in a cloud container; the timing did not swing on this machine, 250 ms with it set). Consumer `ori-bot`, op `fried-sync lock` (2026-12-13): after a FriedJS commit that changed only docs and tests, `node tooling/fried-sync.mjs <consumer> --no-test --force` said "Already in sync" and `fried.lock.json` kept the older commit, set by hand. `main`'s `tooling/fried-sync.mjs` is the same file, so the defect was on `main` too: the in-sync check compares the version and file hashes only, and returns before the lock is written.
- change: `benchmark.js` and `stress.js` delete `process.env.FRIED_FRICTION_LOG` before anything runs and print one line saying so. The patcher reads the variable at each call (`instrument` in `tooling/patcher.js`), so that is enough; `stress.js` calls no patcher op today and drops it so nothing it calls later can log. `tooling/fried-sync.mjs`: when the files and the lock's version and hashes match but `git rev-parse HEAD` differs from the lock's `commit`, the lock is rewritten (same shape: version, commit, a new `syncedAt`, files) and no other file is touched; the line reads `already in sync; fried.lock.json now records commit <new> (was <old>)` and the result adds `lockUpdated: true`. `--dry-run` names the move and writes nothing. If the consumer's test then fails, the old lock is put back unless `--force`, as a full sync rolls back. With no commit (FriedJS not a git checkout) nothing changes. `sync()` takes `deps.commit` so tests can set the commit. `CLAUDE.md` (Friction) says the gates drop the variable. No API of `fried.js` or any addon changed.
- tests: new `tests/gates-friction.test.js` (2): `benchmark.js` and `stress.js` each run with `FRIED_FRICTION_LOG` pointing at a temporary file, exit 0, say they dropped it, and the file is never made. `tests/fried-sync.test.js` +4 (22): same files at a newer commit record the commit and `syncedAt`, run the test, leave the copied file byte for byte, and the next run is plain "already in sync"; the same commit, or none, leaves the lock byte for byte; `--dry-run` names the move and writes nothing; a failing test puts the old lock back, `--force` keeps the new one. Without the fix, the benchmark test and three of the four lock tests fail. Checked by hand as well: a consumer synced from a clone of this branch, then a commit to README only, then a sync: the lock moved to the new commit, the files did not change.
- gates run: (Node v22.23.5; a cloud container, not the baseline machine; each run twice) `npm test` 264 pass, 0 fail (258 at 0.21.0, +6). `npm run build` exit 0 (payload 15.73 KB). `node stress.js` 43/43 both runs; create 10,000 rows 9.58 and 9.84 ms, append 1,000 3.12 and 3.61 ms. `node benchmark.js` exit 0: 1,000 cards 4.67 and 5.35 ms, 100,000 updates 15.77 and 14.73 ms, 600 patcher cycles 290.94 and 297.74 ms; the 0.21.0 tip the same way, 3.99 and 4.82, 15.01 and 13.48, 262.65 and 266.22. `fried.js` differs only in `VERSION` and `benchmark.js` only in the lines above its first test; the swings are this machine (entries 35 and 40). `evolution/baseline.md` (Node v24.11.0, James's box) not re-recorded from here.
- consumers migrated: none needed: no API changed. A consumer whose lock names an older commit gets it moved on its next `fried sync`.

## 43. fried-look: Colour on paper, a lit look (0.22.0)
- id: 43
- date: 2026-12-16
- friction evidence: the owner asked (2026-12-16, for Ori's one-screen phone Tamagotchi) for "colour on paper" to become a proper FriedJS look: "Ori could have colours, shaded shadows and colours asciid. Interactions will then be clear." A standalone preview (an artifact, not a repo) had to carry its own copy of the look's rules to do it: every look but Phosphor inks in one colour on paper, so a yellow sponge on Woodcut's off-white could hardly be seen, and nothing in fried-look shaded a sprite by where the light falls.
- change: `addons/fried-look.js`: a fourth look, `colour` ("Colour on paper"): the paper ground, each surface in its own colour with the saturation raised and darkened until it reads on paper, more so in the shade (`inkOnPaper`); a surface is never left bare, and its glyph is denser the darker it is. `LookInfo.lit` and `Look.lit` say a look is lit. `RAMPS.dense` (ten steps). New `shadePixels(picture, { box })`: lit from the top left over the picture's filled box, or a box given so props don't move the light, 0.6 to 1.22 of each colour. `pixelsToCells` takes `shade` (default: the look's `lit`) and `box`, and a lit look's ramp defaults to `dense`. The other three looks are unchanged. `addons/fried-look.d.ts`, `docs/framework-api.md`, `README.md`, `CLAUDE.md`.
- tests: `tests/fried-look.test.js` +2 (9), the first test now four looks: Colour on paper never bare, the densest glyph in the dark and a sparse one in the light, a yellow darkened to read on paper and still yellow, drawn lines and shine keep their hue; shadePixels lighter top left and darker bottom right but never below 0.6, a box keeps the light put, an empty pixel stays empty, and through pixelsToCells the shadow side takes denser glyphs, `shade: false` one tone, and Scratchboard is not lit.
- gates run: (Node v22; a cloud container with no `node_modules`, since installing the repo's dependencies waits on the owner's yes) `node --test` over every test file that imports no package: 204 pass, 0 fail; `tests/fried-look.test.js` 9 pass. Not run here: `docs-truth`, `fried-map`, `gates-friction`, `friction-*` and `patcher-*` (they import `acorn` or the patcher), `npm run build` (it needs esbuild); the build's type check alone (`tsc -p jsconfig.json`, a global TypeScript) exit 0, and `addons/fried-look.d.ts` checks strict. `node stress.js` and `node benchmark.js` not run.
- consumers migrated: `ori-bot` (its own pull request, branch `claude/phone-tamagotchi`): vendors this and draws the phone's one-screen Tamagotchi in `colour`. `whmah-ascii` needs nothing: no default changed.

## 44. fried-epub and fried-lexicon: a book reader, and names that open notes (0.23.0)
- id: 44
- date: 2026-12-20
- friction evidence: the owner asked (2026-12-20) for his old EPUB reader (a page in the `chata` repo, February 2025: epub.js in an iframe, select a word, send "Who/What is X? I'm on page N" to a self-hosted model) to be rebuilt "in fried, adding unto fried": highlighted characters, places and things that open a modal with extra information, written by AI and reused wherever the same thing is named, optional, phone first, a bookshelf to pick from, ASCII as graphics. FriedJS had no way to read a book and nothing for text with marked spans: `wrapText` loses where a name stood, and a grid-ui line could only be a button as a whole. Building the contents list also hit `evolution/friction.jsonl` op `createGridUi scroll` (this session): rows drawn in a `scroll` window never got a click, because the window's own region took every tap inside it first. Keeping AI-written notes in a second database hit op `createDatabase` (this session): every write failed with "One of the specified object stores was not found", because `fried-db` kept one IndexedDB connection for the whole module and the second `createDatabase` took it over.
- change: new `addons/fried-epub.js` (`readEpub`, `firstStoryChapter`, `unzip`, `xhtmlBlocks`, `decodeEntities`, `joinPath`): its own zip reader, deflate through `DecompressionStream`, a small tag reader, EPUB 2 and 3 titles from the nav or `toc.ncx`. New `addons/fried-lexicon.js` (`createLexicon`, `scanMentions`, `findCandidates`, `wrapMarked`, `comparePos`): one entry found by every one of its names; notes carry the place from which they may be shown, so nothing runs ahead of the reader. `addons/fried-grid-ui.js`: `marks` (a line with tappable spans), `region(..., { taps: false })`, and `scroll` now leaves taps to what is drawn in it. `addons/fried-db.js`: each `createDatabase` opens its own connection. New `examples/epub-reader/` (with `preview.mjs`), the first app on them.
- tests: new `tests/fried-epub.test.js` (4, books zipped in the test with `node:zlib`: stored and deflated entries, EPUB 3 nav titles, an hgroup, a `<br>`, a script dropped, a picture's alt, EPUB 2 `toc.ncx`), new `tests/fried-lexicon.test.js` (4), `tests/fried-grid-ui.test.js` +2 (marks; a scroll window leaves taps to its rows). `tests/fried-db.test.js` +1 (two databases with a stand-in IndexedDB; fails without the fix). `examples/epub-reader/server.test.mjs` (4, against a stand-in for the Anthropic API: a note written and cached, no key, a refusal, the daily cap, a refused key, bad asks, only the reader's files served). The example was driven in headless Chromium at 360 x 740, 390 x 844 (both at 3x) and 1280 x 800: shelf, opening a book, a note, the contents, a chapter jump, a later note appearing only once its chapter is read, an EPUB added from a file and removed.
- gates run: (Node v22.24.0; a cloud container with no `node_modules`: `acorn` and `acorn-walk` linked in from the machine's own tools, `magic-string` absent) `node --test` over every test file: 247 pass, 4 fail; the 4 are the files that import the patcher (`magic-string`), and fail the same way on `main` here (244 pass, 4 fail). `tests/docs-truth.test.js` and `tests/fried-map.test.js` pass. `node stress.js` 43/43. `tsc -p jsconfig.json` exit 0. `examples/epub-reader`: `npm test` 4 pass (with `@anthropic-ai/sdk` 1.23.0 installed there); the reader driven against `server.mjs` with a stand-in API wrote, showed and added to notes at 360 and 390 wide. Not run here: `npm run build` (esbuild), `node benchmark.js` (the patcher). `fried.js` differs only in `VERSION`.
- consumers migrated: none. One behaviour changed: a `scroll` window no longer swallows a tap that nothing inside it takes, so such a tap now reaches whatever is declared after it. `whmah-ascii` and `ori-bot` were not checked for that from here.

## 45. fried-cycle: colour cycling (0.24.0)
- id: 45
- date: 2026-12-20
- friction evidence: the owner asked (2026-12-20) for colour cycling in fried's rendering ("Color shifting is sick, want to incorporate it into fried graphics rendering engine", and, asked whether he meant colours flowing through a still drawing or a hue drift, "the former"). Nothing in fried moved colour without repainting: a waterfall or fire meant working out every cell's glyph and colour each frame by hand. His standing ask for Ori holds here too: animation stepped and 8-bit, nothing smooth.
- change: new `addons/fried-cycle.js` and `addons/fried-cycle.d.ts`: `createCycle(cols, rows, { palette, glyphs?, ranges })` with `set`, `get`, `unset`, `clear`, `apply(grid, time)`, `shown`, `step`, `setPalette`, `setRanges`, `size`; `cycleRamp(stops, n, { back })`. Ranges step in whole steps (`Math.floor(time * rate)`), never blended; forward means each entry takes the colour of the one before it, as Deluxe Paint cycled. A palette entry may carry a glyph, so in characters the shapes cycle too. `apply` writes only marked cells and counts only real changes, so `createGridRenderer` redraws only them (the example scene: 379 cycling cells, about 50 redrawn a frame). Ranges may not overlap; mistakes throw with what was wrong. It lives beside `fried-grid` rather than in it, as `fried-light` and `fried-look` do. New `examples/colour-cycling/` (`scene.js`, `index.html`): a night waterfall, foam, a pool's ripples, a camp fire, embers and stars, phone first, tap to switch Scratchboard and Colour on paper. `docs/framework-api.md`, `README.md`, `CLAUDE.md`, `CHANGELOG.md`. Version 0.24.0, after the EPUB reader's 0.23.0 (entry 44; this entry was 44 on its branch and became 45 when both merged).
- tests: new `tests/fried-cycle.test.js` (9): whole steps and wrap, reverse, entries outside ranges still, glyphs cycling with their colours and a cell's own glyph kept, only changed cells counted (and `countDirty` agrees), unset and clear and the stale list compacted, a new palette keeps glyphs, every mistake named, `cycleRamp` there and back, and the example scene: cycles in both looks, changes nothing but its cycling cells, fits 360 x 640, 390 x 844 and 1280 x 800.
- gates run: (Node v22.24.0; a cloud container with no `npm install`, since installing the repo's dependencies waits on the owner's yes; `acorn` and `acorn-walk` linked from the machine's own tools) `node tests/run.mjs` 245 pass, 4 fail, the same 4 as `main` here: `tests/test.js`, `patcher-instrumentation`, `patcher-server` and the benchmark gate all need `magic-string` through the patcher. `docs-truth` and `version` pass. `tsc -p jsconfig.json` (TypeScript 6.0.2, the machine's) exit 0; `addons/fried-cycle.d.ts` checks strict. `node stress.js` 43/43. `npm run build` and `node benchmark.js` not run (esbuild, magic-string). The example was checked by drawing its grid with the renderer's cell sizes at 360, 390 and 1280 wide into pictures, not in a real browser.
- consumers migrated: none needed: nothing existing changed. `docs/adopting-fried-cycle.md` notes, for Spellcraft, Ori, the Bible family map, the EPUB reader, Orchestra and Pivot, where cycling would fit and what to change for speed, for each to pick up in its own branch.

## 46. fried-mesh: STL models drawn in characters (0.25.0)
- id: 46
- date: 2026-12-20
- friction evidence: the owner asked (2026-12-20) for fried to do what a model viewer and a slicer do, for the STL and 3MF models his printing business keeps, and picked a mesh reader and viewer as the first step of the plan written for it ("fried: visuals and 3D tools plan"). Nothing in FriedJS read a model file or drew a triangle: `fried-march` draws only signed distance shapes it is given as primitives, so a model exported by a modelling program or a slicer could not be shown at all. No friction.jsonl line: an owner's ask, as in entries 41 and 43.
- change: new `addons/fried-mesh.js`: `readStl` (binary by its size, else text; Z up in the file to Y up, a rotation that keeps winding), `writeStl`, `createMesh`, `meshInfo` (box, radius from the middle, volume, area, closed by matching corners to a millionth of the size), `orbitCamera` (fits the model's sphere in the narrower of the two fields of view), `stepAngle`, and `createMeshRenderer` (triangles onto cell middles with edge functions, nearest kept by interpolated 1/depth, flat faces lit from either side, silhouette lines as fried-march draws them plus fold lines whose glyph is fried-raster's `edgeGlyph` for the fold's direction on screen; `look` for any fried-look). It reuses fried-march's `createCamera`, so a model and a marched scene from one camera line up, and keeps `depth` and `ids` the same way. `examples/mesh-viewer/` (index.html, app.js, samples.js, build.mjs). Docs: `docs/framework-api.md`, `README.md`, `CLAUDE.md`; `tests/docs-truth.test.js` maps the new section. A WebGL renderer was not added (entries 17 and 27): 200,000 triangles draw at 140 x 60 in about 10 ms on the CPU, and the viewer draws only when the angle changes, four times a second at most.
- tests: new `tests/fried-mesh.test.js` (9): a box made in code (normals outward, box, volume 24, area, closed, an open one not); text and binary STL read the same, round trip, a binary header starting `solid`, `up: "y"`, a view into a larger buffer; bad files refused with a reason, an empty solid empty; stepAngle in whole steps; orbitCamera keeps all eight corners of a tall box in the picture at three sizes, eight yaws and five pitches; a box drawn: rim lines, a solid inside, the nearest of two boxes shown whatever their order, `ids` and `depth`; the lit face brighter, an inside-out model drawn the same, `cull`, folds on and off, `outline: false`, a look's ground; a model behind the camera and a triangle with no area skipped; 200,000 triangles read, measured (closed at a seam worked out twice in floats, volume within 1%) and drawn within 5 s (about 0.7 s here).
- gates run: (Node v22, a cloud container; no `npm install`, since installing the repo's dependencies waits on the owner's yes; `acorn` and `typescript` from a global install, no `magic-string`) `npm test`: 245 pass, 4 fail (untouched `main` here: 236 pass, the same 4 fail) (`tests/test.js`, `patcher-instrumentation`, `patcher-server` and the benchmark gate test: all import the patcher, which needs `magic-string`). docs-truth and version (0.25.0) green; `tests/fried-mesh.test.js` 9 pass. The build's type check (`tsc -p jsconfig.json`, a global TypeScript 6.0.2, not the repo's 7) exit 0; `npm run build` itself not run (esbuild). `node stress.js` 43/43. `node benchmark.js` not run (it needs the patcher; nothing here touches `fried.js` but `VERSION`, or the patcher). The viewer's pictures were drawn in Node through `createGridRenderer` on a real 2D canvas (`@napi-rs/canvas`, DejaVu Sans Mono) at the stage sizes a 360 and a 390 wide phone and a desktop leave it; the page itself was not opened in a browser (none could be started here). Its built single file was run in Node against a small stand-in DOM with that real canvas: start, turning, Stop, each model, each look, the step and tilt buttons, a drag, a bad file, an STL and a 3MF; that run found the stage's hand-added canvas being removed on the next render, fixed by making the canvas fried's own `ui("canvas")` node.
- consumers migrated: none needed: a new addon; nothing existing changed.

## 47. fried-cycle: see-through entries and palette pictures (0.26.0)
- id: 47
- date: 2026-12-22
- friction evidence: the owner sent a Short on Mark Ferrari's colour-cycled pixel art (2026-12-20) and asked what fried's colour cycling still lacked. Read against entry 45: whole scenes painted as one palette picture, with dithered skies, and entries that let what is behind show (the Short's creator pointed to Ferrari's "Living Worlds"; a viewer thanked him for covering transparency). A day-to-night palette fade was the third gap; the owner declined it ("I don't care for day night") and said to keep working, so these two were built. No friction.jsonl line: an owner's ask, as in entries 41, 43 and 46.
- change: `addons/fried-cycle.js`: a palette entry may be `null` (see-through: `apply` leaves such a cell alone, counts it unchanged, and `palette` reads it back as `null`; any other non-colour throws). `cycle.paint(picture, { x, y, ch })`. `readIndexedPng(bytes)` (async; PNG chunks, `DecompressionStream("deflate")` for the picture data, all five row filters, 1/2/4/8-bit palette pixels, `tRNS` alpha below 128 to `null`; truecolour, greyscale, interlaced, palette-less or out-of-range files refused with a reason). `ditherToPalette(picture, palette, { dither, spread, use })` (nearest by weighted RGB distance after a Bayer 4 x 4 or 2 x 2 offset; takes `{ pixels }` or an ImageData's `{ data }`; never picks a see-through entry). Kept stepped: ordered dithering rather than error diffusion, so the stipple is the same every frame and only cycled colours move. `addons/fried-cycle.d.ts`. New `examples/palette-picture/` (`index.html`, `app.js`, `scene.js`, `build.mjs`): a 48 x 60 harbour at dusk in the rain in blocks or characters (sky dithered into six still colours, sea, lamp and a twelve-ray beam in one cycle, rain as a second see-through cycle over it), and opening a picture: a palette PNG with its own palette, cycling its last 4, 8 or 16 colours, any other picture stippled into the harbour's palette with its sea range cycling. Docs: `docs/framework-api.md`, `README.md`, `CLAUDE.md`, `CHANGELOG.md`.
- tests: `tests/fried-cycle.test.js` +6 (15): a see-through entry (the scene's colour and glyph show, a rain drop moves a cell a step, bad entries named); `readIndexedPng` on PNGs written in the test at 2, 4 and 8 bits with every row filter and a `tRNS`, at 1 bit with a row not a whole number of bytes, from an ArrayBuffer, then painted into a cycle and clipped; every refusal; `ditherToPalette` nearest, a mid grey stippled about half and half in a pattern that repeats every 4 pixels, no spread no stipple, ImageData alpha, `use`, see-through never picked, mistakes; `paint` marks, skips -1 and keeps its glyph; the example scene in both modes (both cycles move some cells and not most, every unmarked cell stays the still picture, it fits 280, 360 and 390 wide).
- gates run: (Node v22.24.0, a cloud container; no `npm install`, since installing the repo's dependencies waits on the owner's yes; `acorn` and `acorn-walk` linked from the machine's own tools) `npm test` 271 pass, 4 fail; untouched `main` here 265 pass and the same 4 fail (`tests/test.js`, `patcher-instrumentation`, `patcher-server` and the benchmark gate: the patcher needs `magic-string`). docs-truth and version (0.26.0) green. `tsc -p jsconfig.json` (the machine's TypeScript 6.0.2) exit 0. `node stress.js` 43/43. `npm run build` and `node benchmark.js` not run (esbuild, magic-string); nothing here touches `fried.js` but `VERSION`, or the patcher. The example was drawn in Node through `createGridRenderer` (pixels mode) on a real 2D canvas (`@napi-rs/canvas`) at the sizes 280, 360 and 390 wide phones leave it, and its page run against a small stand-in DOM: blocks and characters, resize, opening a palette PNG with a see-through entry, the cycle button, a file that is no picture, and back. No real browser could be started here.
- consumers migrated: none needed: a `null` palette entry was an error before, so no existing palette changes meaning; everything else is new.

## 48. Scoped roots, real addresses, steadier fields (0.27.0)
- id: 48
- date: 2026-12-21
- friction evidence: the owner decided (2026-12-21) to rebuild Pivot, his SvelteKit app of about 114,000 lines, on fried, "fried all the way, and whatever other framework offers is what we build into fried". The plan ("Pivot on fried: plan", phase 0) names the gaps that block even its first screen: `mount()` has one root and redraws the whole tree on every change (known-limitations' whole-tree entry), so Pivot's composer would rebuild a day of notes, the header clock and the sidebar on every keystroke; `fried-router` reads only `#/` hashes, while Pivot's addresses (/day/2026-12-20, the connector's sign-in page) must keep working; and a focused field ignored every value the app set, so a composer could not clear itself after sending.
- change: `fried.js`: `createRoot(fn, el)`, `island(key, fn, props, tag)` and `effect(fn)`. A scoped root records the states read while it runs (`state`'s getter adds the running root to that state's subscribers) and is marked dirty when one is set; one microtask flush draws the `mount()` root (still on every change and action, as before) and then the dirty scoped roots, at most 100 passes. An island is an element the parent marks `own: true` (its children are skipped by `createDom` and `hydrateChildren`) with a stable `ref` per key that starts its root; a root whose element was on the page and has left it is stopped at the next flush. Fields: `writeValue` writes a focused field when the app changed its value, keeps the cursor before unchanged trailing text, and holds back while composing (`compositionstart`/`compositionend` listeners on inputs and textareas) or while the app's value is a non-empty start of what is typed. `addons/fried-router.js`: `routeByPath({ base })` (popstate, `pushState`/`replaceState`, a document click handler using the pure `linkRoute`), `href`, and `navigate(path, { replace, keepScroll })`; hash routes stay the default. Types: `types/fried.d.ts` and `types/fried-router.d.ts` (and `"types"` in package.json; kept out from beside the code because `jsconfig.json`'s check would then read the declarations instead of the JavaScript and fail on fried's own loosely typed files), since the plan picked TypeScript bundled by Vite for Pivot on fried.
- tests: new `tests/fried-roots.test.js` (12) on a small test DOM (`tests/helpers/mini-dom.js`): a root redraws only on what it read, follows what it reads now, batches, stops on destroy; `mount()` still redraws on everything; an island survives its parent's redraws with its contents, redraws alone, and stops once its element is gone; effect runs, cleans up and stops; fields keep the cursor while typing, clear while focused, put a suggestion in with the cursor after it, ignore an app behind the typing, wait out composition, and always write when not focused. New `tests/router-path.test.js` (6): the route under base with its query, push and replace, back and forward, which clicks are taken and which are left, and a click changing the route. New `tests/types.test.js` (3): each type file declares exactly what its module exports, and `tests/types/probe.ts` (a small app as Pivot would write it) compiles with `tsc --strict`; checked that it fails on a wrong type. `tests/helpers/mini-dom.js` gained style sheets, `installMiniWindow` and `findAll` so Pivot can test its fried screens in Node; `tests/mini-dom.test.js` (3) covers them.
- gates run: (Node v22.24.0; a cloud container with no `npm install`: `acorn` and `acorn-walk` linked from the machine's tools, no `magic-string`, TypeScript 6.0.2 from the machine) `node tests/run.mjs`: 283 pass, 4 fail; the 4 are the same as `main` here (`tests/test.js`, `patcher-instrumentation`, `patcher-server` and the benchmark gate, which all need `magic-string`). `tsc -p jsconfig.json` passes. `node stress.js` 43/43; create 10,000 rows 8 to 10 ms and append 1,000 between 2.6 and 9 ms on both this branch and `main` over eight runs each (the append time is bimodal on this machine for both, so no change is visible). `examples/roots/` driven in the test DOM: five keystrokes drew the composer five times and the list never; sending drew the list once and cleared the focused field.
- consumers migrated: none needed: `mount()`, `state`, `action` and hash routes behave as before, except one deliberate change to fields: a focused field now takes a value the app changes (unless the app is behind the typing or a keyboard is mid-word). An app that set a different value on a focused field and relied on it being ignored would now see it written; `ori-bot`, `whmah-ascii` and Spellcraft were not checked for that from here.
- review, 2026-12-25 (the owner: "ultra review"): run in a real headless Chromium for the first time. `effect(() => { n.value++ })` froze the tab: the 100-pass limit sat inside `flush`, but every pass also queued a new microtask flush, so the limit was never what stopped it; `pendingRender` now stays true through the whole flush. A root that threw left the rest of its batch undrawn until the next change; each root now runs guarded and the first error is thrown at the end. The "app is behind the typing" rule caught a focused `select` and range input. Tests +3 in `tests/fried-roots.test.js`.

## 49. fried-preload: every part of an app, up front (0.28.0)
- id: 49
- date: 2026-12-22
- friction evidence: Pivot on fried loads each screen on first use (`import()` per screen) so its notes page opens on 289 KB instead of 471 KB, but the first tap on every other tab then waits on the network and shows "Opening…". The owner asked (2026-12-22) for "a loading state that loads all of pivot", built into fried if fried couldn't do it. fried had no way to load a set of parts with a count to draw.
- change: new `addons/fried-preload.js`: `preload(loaders, { concurrency, retries, onProgress })` runs the loaders a few at a time with a reactive `progress` state `{ loaded, failed, total }` and a `done` promise; a loader that throws is tried again, then counted as failed and skipped. `preloadFraction(progress)` for a bar. Types in `types/fried-preload.d.ts`.
- tests: new `tests/fried-preload.test.js` (5): every part loads and is counted in order, never more than `concurrency` at once, a failing part is retried and then skipped without stopping the rest, an empty list is done, the fraction counts failed parts.
- gates run: `node tests/run.mjs` 336 pass, 0 fail; `tsc -p jsconfig.json` passes.
- consumers migrated: none needed (a new addon); Pivot on fried uses it for its loading screen.

## 50. ui() lowers a tag only when it must, and why Node v26 reads slower (0.28.1)
- id: 50
- date: 2026-12-23
- friction evidence: every gate run on Node v26.13.0 since entry 16 (entries 16, 20, 23, 24, 27, 28, 30) read "append 1,000 onto 10,000" at 2.45 to 3.01 ms against the 2.2 ms of `evolution/baseline.md`, recorded on Node v24.11.0, and left it "still to be re-recorded"; the owner asked (2026-12-23) to find out whether that was FriedJS or Node, fix what is FriedJS's, and refresh the baseline. Measured in a cloud container with the official Node v24.11.0 and v26.13.0 builds side by side, on the same `fried.js`, with the stress test's own append loop run alone: (1) the CPU work is the same: the fastest of 110 runs of 11,000 `ui()` calls is 0.39 against 0.41 ms; (2) the collector is not: for the same 65 rounds of create and append, v24 ran 32 young-generation collections (187 ms in all), v26 ran 63 (330 ms); v26 started with `--max-semi-space-size=64` ran 31 (194 ms), v24's figure. Node v26's V8 (14.6) keeps a smaller young generation, so garbage costs more there. (3) Of what `ui()` itself throws away, almost all was `tag.toLowerCase()`, which makes a new string on every call even when nothing changes: 3,000,000 calls cost 86 collections on v24 and 88 on v26, and 11 and 12 without it.
- change: `fried.js`: `ui()` lowers its tag through `lowerTag`, which hands the tag back as it is unless it holds `A` to `Z` or anything past ASCII, and then calls `toLowerCase` as before, so every tag comes out exactly as it did. New `tooling/baseline.mjs` (`npm run baseline`, `--runs N`): runs `stress.js` and `benchmark.js` (with `FRIED_FRICTION_LOG` dropped) and prints the medians as the two tables of `evolution/baseline.md`, with the date, Node version and machine. `evolution/baseline.md` says why v26 reads slower and how to re-record. `CLAUDE.md`, `README.md`, `CHANGELOG.md` (Unreleased). The baseline's numbers are not re-recorded here: in this container the same script swings up to twice as slow from one run to the next (append 2.62 to 4.45 ms in eight runs of untouched `main`, four on each Node), useless against a 25% gate; they belong on the machine they were taken on.
- tests: new `tests/speed-baseline.test.js` (3): `ui()` gives every tag exactly as `toLowerCase` does (lower, mixed, capital, custom element, `foreignObject`, a tag past ASCII); the baseline tool reads `stress.js` and `benchmark.js` output, refuses output it does not know, and prints the tables.
- gates run: see the pull request.
- consumers migrated: none needed: no behaviour change.

## 51. fried-grid: sprites in a space of their own (0.29.0)
- id: 51
- date: 2026-12-23
- friction evidence: entry 23 left "sprite scaling in the renderer" (the review's finding 13) for a second consumer: Spellcraft (`fried-ascii/src/main.js`) keeps its particles in base cells and, every frame, moves each one through the window the phone sees and grows it by hand (`kx = G.cols / VIEW.w`, `ky = G.rows / VIEW.h`, `big = Math.min(2.2, Math.max(1, Math.pow(G.scale, 0.7)))`, then `s.x = (s.x - VIEW.x + 0.5) * kx - 0.5` and `s.scale *= big` for every sprite), and finds a tap's place by the same sums backwards. Ori, the Bible family map and Pivot now run on fried's grid too, and the owner asked (2026-12-23) for it to be built.
- change: `addons/fried-grid.js`: `spriteView(view, cols, rows)` -> `{ kx, ky, size, place, back }`: Spellcraft's sums, with `grow`, `min`, `max` as its rule's 0.7, 1 and 2.2, and `snap` (a sprite on a step of 1/n of a cell, its size on a quarter step) for the stepped motion the owner asks of fried's animation. `renderer.sprites(list, view)` places and sizes through it, skips a sprite that lies wholly off the grid as far as its glyph reaches, and returns how many it drew (it returned nothing before; called with no view it draws exactly as it did). A glyph's `glow` stays in CSS pixels, as before. New `examples/sprite-scaling/` (`index.html`, `app.js`, `scene.js`, `build.mjs`): a pond drawn cell by cell through the same view, so a closer view is a finer drawing, with eleven fireflies, a frog that hops between lily pads, a dragonfly that crosses off the edges and a lantern as sprites; zoom on the place tapped, finer or coarser cells, three ways to grow, 8-bit steps or smooth; a tap on a firefly scares it, found through `back`. Docs: `docs/framework-api.md`, `CLAUDE.md`, `CHANGELOG.md` (Unreleased).
- tests: new `tests/fried-sprites.test.js` (4): place and back undo each other; the whole view at its own size changes nothing; grow 0, 1 and between, Spellcraft's own rule to the last digit, min and max, a bad window refused; snap on whole and half cells, a size never snapped to nothing; the renderer with a recording canvas: no view as before, a view's place and font size, two sprites off the grid and an invisible one not drawn, one whose middle is off the grid but whose glyph reaches in drawn, no overlay draws nothing.
- gates run: see the pull request.
- consumers migrated: none needed: `sprites(list)` draws as before. Spellcraft can drop its own loop for `renderer.sprites(sprites, { x: VIEW.x, y: VIEW.y, w: VIEW.w, h: VIEW.h, grow: 0.7, min: 1, max: 2.2 })` and its tap sums for `spriteView(...).back`, in its own change.

## 52. A review of all of fried, and what it found (0.30.0)
- id: 52
- date: 2026-12-25
- friction evidence: the owner asked (2026-12-25) for an "ultra review": all of fried read through, the bugs fixed, and every screen checked on a phone. Four reads (core; grid and touch; data, books and 3D; servers and tools) each had to make a bug happen before it counted. The core one that matters most: children mixing keyed and unkeyed nodes came out in the wrong order in about 16% of random shuffles in Chromium. `stress.js` never saw it because its stand-in DOM had no `nextSibling`, so the reconciler's walk was never run there; it has one now.
- change: `fried.js` (the reconciler's fallback keeps its spare nodes by key and by kind; `listen` remembers what is attached; `value` is set after the options and limits it depends on; an SVG context that holds all the way down), the grid, data, 3D and server add-ons, `tooling/patcher.js`, `fried-sync`, the Shopify tools and `create-fried-app.sh`, as the changelog lists. New `tooling/dev-server.mjs`, what `server.js` and `server-prod.js` had each written for themselves; both now listen on this computer only unless `HOST` says otherwise. `examples/epub-reader/`, `mesh-viewer/`, `palette-picture/`, `sprite-scaling/`, `roots/` and the tester fixed on screen at 280, 360, 390, 740x360 and 1280 px. What was found and left alone is in `docs/known-limitations.md`.
- tests: new `tests/fried-core.test.js` (12), `tests/fried-grid-review.test.js` (13), `tests/fried-data-review.test.js` (16) and `tests/fried-server-review.test.js` (8), one for each bug as it was made to happen on 0.29.0. Two more in `examples/epub-reader/server.test.mjs`.
- gates run: see the pull request. Render speed in Chromium is as it was (create, append, update, swap and clear of 1,000 and 10,000 rows, old and new side by side).
- consumers migrated: none needed. Two things an app might notice: `server.js` no longer answers other computers without `HOST=0.0.0.0`, and a finger has to move 12 px, not 4, before a tap becomes a drag (`dragPx` still sets it).

## 53. fried-forge: the Forge, a site builder whose output is a plain website (0.31.0)
- id: 53
- date: 2026-12-22
- friction evidence: the owner asked (2026-12-22, on a voice call relayed from his main chat) for "the Forge", a module of Fried for building websites the way a shop theme editor does, so he and his business partner can change a site quickly without code: sections with settings, snippets, pages saved as lists of sections, an editor with the site beside its settings, a live preview, the editor in fried's character look ("let's prototype the ASCII look") but "what actually comes out is normal websites", and "a very explicit button with a confirmation modal for saving and then pushing it live", publishing back to Git for Netlify to build. Nothing in FriedJS described a page as data or wrote HTML for anyone but fried itself. No friction.jsonl line: an owner's ask, as in entries 41, 43, 46 and 47.
- change: new `addons/fried-forge.js`: `defineSection` (checked setting definitions), `createForge` with immutable edits (pages, sections, blocks, theme), `loadSite` (cleans what it reads), `check`, `renderSection` / `renderPage` (whole documents; theme settings become CSS variables; a section's CSS only where it is used; `preview` adds `data-forge-*` marks and keeps hidden sections, hidden), `exportSite` (a folder a page, plus `forge/site.json`), `diffSites`, `describeChanges`, `publish` (check, refuse no change, commit function); `html` escapes every value put into it (the only way a section writes markup), `safeUrl` / `safeImage` / `safeColour` keep settings safe whatever is stored; `memoryCommit` and `gitHubCommit` (REST: ref, commit, tree with `base_tree` and deletions as `sha: null`, commit, ref). New `examples/forge-editor/` (index.html, app.js, sections.js, build.mjs): fried's `mount`/`state`/`ui` for the editor; the preview is an iframe written once per page or shape change and then patched a section at a time (a section whose object is unchanged is not redrawn), so typing doesn't reload it; taps in it select the section or block. Save draft (localStorage), Publish with a confirm box that lists the changes and the files, a commit note, then a pretend commit; a Live view of what was published. Docs: `docs/framework-api.md`, `README.md`, `CLAUDE.md`, `CHANGELOG.md`; `tests/docs-truth.test.js` maps the new section.
- tests: new `tests/fried-forge.test.js` (17): escaping (text, attributes, arrays, raw), unsafe links, pictures and colours; settings cleaned by type; bad section definitions refused; defaults and presets; edits leave the old page as it was and share untouched sections; blocks and their limit; a rendered page (theme variables, section CSS, an injected tag escaped, a hidden section left out, nothing of the editor in it; the preview's marks); a missing snippet named; `check`; export and `loadSite` round trip; `loadSite` cleaning; `diffSites` and the commit message; `publish` (first, unchanged, a removed page deleted, refused on an error); `gitHubCommit` against a fake API; the demo shop renders every page with no script; a `header` setting holds no value and needs a label, `info` and `description` pass through, the preview names sections.
- gates run: (Node v22.24.0, a cloud container; no `npm install`, which waits on the owner's yes; `acorn` and `acorn-walk` linked from the machine's own tools) `npm test` 288 pass, 4 fail; `main` here was 271 pass with the same 4 fail (`tests/test.js`, `patcher-instrumentation`, `patcher-server` and the benchmark gate: the patcher needs `magic-string`). docs-truth and version (0.28.0) green. `tsc -p jsconfig.json` (the machine's TypeScript 6.0.2) exit 0. `node stress.js` 43/43. `npm run build` and `node benchmark.js` not run (esbuild, magic-string); nothing here touches `fried.js` but `VERSION`. The editor's built single file was opened in a headless Chromium (an npm-packaged build, outside the repo; web fonts blocked, so a stand-in monospace) at 280 x 640, 360 x 740, 390 x 844 and 1280 x 800 and driven through: tap the hero in the preview, type a heading (the preview keeps up), pick a picture, Move mode (hero down one), Add below the product grid (questions land right under it), Undo, the Theme tab, Publish, the Live view (no editor marks). No page wider than its window, no page errors. The first run found the top bar crowded at 280, the preview width buttons showing on phones (a later `.seg` rule won), and the frame round the chosen section hidden under the section's own backgrounds; all three fixed before this commit. Not tried on a real phone.
- consumers migrated: none needed: a new addon; nothing existing changed.

## 54. fried-brain: a work log across projects, read back by an AI (0.32.0)
- id: 54
- date: 2026-12-23
- friction evidence: the owner asked (2026-12-23, "Do it all", covering "the brain work-log DB on fried") for the brain he described earlier: a database of what's happening across his projects, built with FriedJS, that Claude retrieves from for handoffs so a session doesn't spend its context rediscovering things. A brain already exists inside Pivot (its MCP tools: projects, handoffs, tasks, decisions, sessions, notes, a 6,000-character briefing); it was read, not changed, for its shape. Its own recorded decision: the source of truth is a file on disk, since no session can read a browser's IndexedDB. Nothing in FriedJS kept such a log or cut a briefing to a size. No friction.jsonl line: an owner's ask, as in entries 41, 43, 46 and 47.
- change: new `addons/fried-brain.js` on fried-db: `createBrain` (projects by slug, name, alias or working folder; entries of five types with ids by type; `search` stemmed, all terms, phrases, partial fallback; `context` within `maxChars`, sections giving way in order and saying what was left out; `overview`; `changesSince` with times that only move forward; `merge`/`load`/`toJSONL`; `onWrite` with each write as a whole record), `readBrainLog`, `brainLine`, `brainTools` (for fried-tools). Kept free of Node imports so it runs in a page too. New `examples/brain/` (page, samples, JSONL store shared by processes through `refresh()`, localhost server behind a token, MCP server over stdio that answers in-process through fried-tools' `createMcpStdioServer` with a local fetch, `build.mjs`). Docs: `docs/framework-api.md`, `README.md`, `CLAUDE.md`, `CHANGELOG.md` (Unreleased); `tests/docs-truth.test.js` maps the new section. `fried.js`, fried-db and the patcher unchanged.
- tests: new `tests/fried-brain.test.js` (14) and `tests/fried-brain-example.test.js` (8): projects and folders, each type, get by id start, update rules, list filters, search weights, stems, phrases, partial, recency, context contents, order and budget at four sizes with 300 tasks, overview, changes in one millisecond, the log read back (a line cut short, removals, last line wins), merge, the tools through a registry, 5,000 entries searched and briefed under 500 ms; the file store, two processes on one file, the server's routes and token, the MCP server over JSON-RPC, and the page as virtual nodes (briefing sizes, filters, done, delete after asking, find, add, export, copy, import).
- gates run: (Node v22.24.0, a cloud container; `npm install` from the repo's lockfile was run there for the build and the patcher) `npm test` 323 pass, 0 fail. `tsc -p jsconfig.json` exit 0; `npm run build` passes; `node stress.js` 43/43; `node benchmark.js` runs (nothing here touches `fried.js` or the patcher). The page was opened in headless Chromium (`@sparticuz/chromium`, outside the repo) at 280, 360, 390 and 1280 wide, eleven states each (briefing for all and one project, log, an entry open, tasks open only, delete asked, find, a partial find, the add form's error, a saved long title, the largest briefing), checked for anything wider than the screen or cut off: none after widening the tabs' room at 280. The served page was also run against `server.mjs`: it read the file and wrote an entry to it, and an MCP call through `mcp.mjs` over a real pipe wrote one the server then read. Not checked: a real phone.
- consumers migrated: none needed: a new addon and example. Pivot's brain and its UI are untouched.

## 55. Every part of fried used by someone who had never seen it (0.33.0)
- id: 55
- date: 2026-12-25
- friction evidence: the owner asked (2026-12-25): "Swarm and fix, make sure fried is great and glorious, it's your tool, so it's as good as you can make it." Nine reads by area (core; data; server; grid; 3D and light; the epub reader; the Forge; tooling; docs), each by a session that first tried to build something with only the docs, wrote down where it had to open the source, and made each fault happen before changing it. The same kind of thing kept coming up: fried did nothing, or something else, and said nothing. A habit from another framework (`onChange`, `className`) was ignored without a word; an answer over MCP came as JSON inside JSON.
- change: as the changelog lists, area by area. Rules kept throughout: improve what is there, add no module, and leave alone whatever would change how an app that runs on fried behaves. Those are listed under "What still holds" in `docs/known-limitations.md` or below.
- left for the owner, since an app might notice: `fried-pointer`'s `nearest`, and `fried-grid`'s `dpr` and `pixels`, having better defaults; `fried-db` showing another tab's changes at once, and saving on `collection.value = [...]`; `fried-serve` refusing a post from another site when there is no token (it warns); `fried-tools` checking arguments against `input`.
- tests: new `tests/fried-habits.test.js`, `tests/fried-grid-polish.test.js`, `tests/fried-server-polish.test.js` and others by area; `tests/docs-truth.test.js` now also fails on an export or a module the reference doesn't name, an import path that isn't there, and an example that doesn't run. The tests of 0.26.0 run against this code too: 292 pass and 3 differ, all in wording or in how often an element is cleared.
- gates run: see the pull request.
- consumers migrated: none needed. An app that copies `fried-grid-ui.js` must copy `fried-grid.js` with it (`fried-sync` does).

## 56. fried-fire leans further (0.33.1)
- id: 56
- date: 2026-12-25
- friction evidence: Pivot's HUD (the owner's app on fried) bends its fire toward real up as the phone turns. The owner asked (2026-12-25): "When gyro don't just step the flame around, its flames need to dynamically shift". A flame leaning by `wind` reached at most about 27 degrees (1 column a row, characters twice as tall as wide), less than a phone turned in the hand.
- change: `wind` clamps to -2..2 in `createFire` and `set`. Its doc says how far each leans and that a change climbs the flame a row a step. Nothing else.
- tests: a new test in `tests/fried-fire.test.js`: 1 leans, 2 leans further, 5 no further than 2, -2 the other way, and after a change the base leans before the tips.
- gates run: see the pull request.
- consumers migrated: Pivot carries the same change in its own copy (pivot PR 35); Orchestra doesn't use `wind` past 1.

## 57. fried-fire burns any way up (0.34.0)
- id: 57
- date: 2026-12-26
- friction evidence: Pivot's HUD leans its fire with the phone. With `createFire` heat only rises a row at a time straight up, so a lean past about 45 degrees had to be made by turning the whole canvas in quarter turns. The owner, testing on his phone (2026-12-26): "fire just locks into 90 degree angles doesn't dynamically change like I want it", then "maybe never snap the fire around".
- change: new `createFlame` in `addons/fried-fire.js` (and its types): a round core whose heat moves along `up`, any angle, in whole cells with the part of a cell carried on to the next step; the cooling pattern rides in the flame's own frame. `createSparks` takes `set({ up, aspect })`. `createFire` is unchanged, to the last cell (its same-seed test still passes).
- tests: `tests/fried-fire.test.js`: it reaches along its own up at every ten degrees and hardly under the core; turned while it burns it moves a little each step and settles as one that always burned that way; it stays inside a shape it is given and in ASCII; the same seed is the same flame; settings that aren't numbers don't put it out; sparks rise along `up`.
- gates run: see the pull request.
- consumers migrated: none needed: both are new. Pivot carries the same code in its own copy.

## 58. fried-fluid runs by itself, and its rocks can be played with (0.35.0)
- id: 58
- date: 2026-12-26
- friction evidence: the owner, of Dynamix in Pivot (2026-12-26): "Obstacles in dynamic need better interaction, maybe starting with idle and water flowing around them, everything about dynamic must be tip top shape", and "Even tapping on dynamic seems the radial doesn't interact with obstacles or current". The water lay still until it was touched, a rock could only be placed and moved, and Pivot drew a tap's ring over the picture itself, so it went through everything.
- change: `current` (a stream function, so as much flows in as out, wandering slowly; movement dies away to it instead of to nothing), `foam` (made where a wave is steep and at the foot of rocks, carried along), flecks on the stream, `idle`. Rocks: a shape of their own, better light, a shadow, `float`, `holdRock`, `letGo`, `addRock`, `removeRock`, knocks. `splash` takes `wide` and `deep`. A wave's crest is lit for its height. With `current` and `foam` at 0, the defaults, water behaves as before.
- cost (Node, 125 x 106, a step of 1/8 s and its picture): stirred 3.1 ms before, 2.9 after; with a current, foam, a rock and two floats 3.6; left alone with all of those about 2.1, and 4 pictures a second are enough for it.
- tests: six new in `tests/fried-fluid.test.js` (a current in each kind of border, a ring against a rock and a float, holding and throwing, dropping in and sinking, minutes of drifting, the drawing).
- gates run: see the pull request.
- consumers migrated: Pivot carries the same file in its own copy; its calls from before still work.

## 59. fried-fluid has gravity (0.36.0)
- id: 59
- date: 2026-12-26
- friction evidence: the owner, of Dynamix in Pivot (2026-12-26): "Maybe the dynamic current can work with gyro too, when flat phone is calm water, holding up normally down current etc. Currents then creat currents, real water physics, built into fried". `current` is a course worked out beforehand (a stream function): it bends round a rock, but it can't be pointed, and nothing comes of it that wasn't in it.
- change: `gravityX`, `gravityY` and `bed`. Gravity goes into the same small steps as the slope of the surface, so water at rest on a slope is exactly at rest. An open edge lets in what the same water would do with nothing in its way, and still lets waves out. `bed` is quadratic drag, uneven from place to place. On a slope the water is left thinner (0.3 for 1.5), which is what lets a wake sway: at 1.5 it stood still. What has piled up downhill is told apart from the waves on it, for the drawing, the foam and the floats, and isn't damped away with them; none is lost.
- tried and dropped: letting the pile be carried along by the flow, as the waves are: a tank at rest slowly set itself moving again. Carrying only what is left of the pile, rocks' lee and all: a river ran dry within minutes.
- coming to rest: three things kept thin water going, found when a test on another machine never settled. Steps over 0.2 s feed it, so on a slope none is longer than 0.15; a float laid once with a push kept pushing after it had stopped (true without gravity too, and fixed there); and what is left dies away the longer the water is let be, in a tank or lying flat. 405 mixes of size, borders, wave, viscosity and step: 404 come to rest, half within 22 s; the other is left moving at an eighth of a row a second.
- cost (Node, 98 x 100, a step of 1/8 s and its picture, three rocks, foam): a current of its own 1.4 ms, a river 2.0; stirred 2.3 and 2.7; settled 0.24. Without gravity the pictures are the same to the character (720 compared, with no float in them).
- tests: five new in `tests/fried-fluid.test.js` (water that always comes to rest, rivers four ways, a wake that sways, a tank that settles with none lost, gravity swinging about in every kind of border). Beside them, 108,000 steps at the ends of every setting Pivot has gave no bad value.
- gates run: see the pull request.
- consumers migrated: Pivot carries the same file in its own copy.

## 60. A character screen keeps only the glyphs it draws (0.35.1)
- id: 60
- date: 2026-12-26
- friction evidence: Pivot's home (the owner's app on fried) has about eleven small grids, and the thread that made it open faster read that each `createGridRenderer` without `pixels: true` made a 2048 x 2048 glyph sheet; it went round it with `pixels: true`. The owner (2026-12-26): "Check and fix it". True on 0.35.0: 15.7 MB asked for a grid of 20 x 10 cells that shows 32 glyphs, 171 MB for eleven. And `destroy` only dropped its canvases, for the garbage collector to free some time.
- change: `addons/fried-grid.js`: a draw first gives each new glyph its place, then makes the sheet tall enough for all of them at once (`atlasFor`), then draws them. A row holds the same number of glyphs whatever the height, so growing is one copy and no glyph moves. It starts at about 256 x 256 pixels and at least doubles. Its limit is four times the grid's cells, or a million pixels of glyphs if that is more, never past the old one. Canvases done with are set to no size, which frees them at once.
- why not one sheet shared between grids: grids on a page mostly differ in cell size, so few would share; one grid's new glyph makes the browser copy a sheet another has just drawn from; and it needs counting who still uses it. Sized to need, eleven sheets come to less than one shared sheet of the old size.
- the limit, tried on seven kinds of picture (1,500 frames each): fires, text, a lit room, colour cycling and the pond need 18 to 169 glyphs in all and never reach it. A grid whose every cell takes a new colour each frame draws 238 glyphs a frame with it and 234 with the old limit. What could be slower: a small grid that goes round and round through more pairs of glyph and colour than the limit (some 900 at 24 x 48 pixels) but fewer than the old one; none was found.
- cost (Node with Skia on the processor, no graphics card; 40 frames, median of 7): a frame after the first takes 0.59 ms where it took 0.81 (fire), 2.8 for 4.1 (lit room), 2.9 for 3.1 (colour cycling), 5.3 for 6.5 (all new colours): a browser copies a sheet that is written to after it was drawn from, and there is less to copy. The first frame is the same.
- tests: `tests/fried-grid-memory.test.js` (5): eleven small grids under 6 MB; every glyph right while the sheet grows; the limit, at six sizes of cell; everything given back; a cell that is no character. Four fail on 0.35.0.
- gates run: see the pull request.
- consumers migrated: none needed, no call changes. Pivot can leave `pixels: true` out again: for small grids it now takes more memory (a second copy of the picture, and finished cells) than the plain way.

## 61. Ground with height, known only in places (0.37.0)
- id: 61
- date: 2026-12-26
- friction evidence: the owner, of his Garmin walks in Pivot (2026-12-26): "Can you read gwrmins maps of how I walked? Wondering if there's something I cna do with it", then "Start the map" (a map that is dark until a path lights it) and "If the data is there, can the height be simulated and shown". Nothing in fried drew ground: `fried-light` lights a height field seen from straight above and expects all of it; `fried-march` could tilt it, at a ray a cell through a shape made of thousands of parts.
- change: `addons/fried-terrain.js`. Heights are laid from points along paths into squares, each with how well it is known. The picture is found a column at a time, front to back (what stands higher in the picture than all before it shows), so tilting, turning and hiding cost no more than a flat map. Height lines are found on the picture, where the height passes a step between two cells, so they are one character thin at any zoom.
- what isn't known isn't drawn: the ground fades over its reach, spot by spot from above, with a solid side when tilted. No height is filled in between paths further apart than that.
- `snap`: a view moved to whole cells, so that panning draws the same characters a place over. Without it every height line shimmered as a finger dragged.
- `fried-pointer`: `onPinch` gets the turn of the two fingers as a fourth argument; callers with three are as they were.
- cost (Node, 97 x 75 cells, a place of 2 walks and 940 points): 2.7 ms a picture with its paths, tilted or not; laying the ground 5 to 12 ms, once.
- tests: `tests/fried-terrain.test.js` (8).
- gates run: see the pull request.
- consumers migrated: Pivot's walk map (draft).

## 62. Worked metal (0.38.0)
- id: 62
- date: 2026-12-26
- friction evidence: the owner, of the header of Pivot's game layout (2026-12-26): "I like ornamental design, like gaudy shapes and borders like the rpg of old". `fried-raster` draws an outline one character thick; a frame of the old kind is a relief, and what makes it read is the light on it.
- change: `addons/fried-ornate.js`. Shapes are laid on a sheet of height, a number a pixel, the higher one standing, and each character cell takes its glyph and ink from how the slopes under it face the light. Bars and pearls keep their size at any width and only their number changes. `mirror` halves the work of a frame that is the same on both sides.
- `fried-grid`: `fill`. Cells 1.5 by 3 pixels are needed for scrollwork, and at that size the margin the renderer leaves round each glyph took half the light out of the picture.
- cost (Node): a header 360 x 114 is worked out in 12 to 18 ms the first time and 5 to 9 ms after, once for each width; nothing is drawn again as it scrolls.
- tests: `tests/fried-ornate.test.js` (8).
- gates run: see the pull request.
- consumers migrated: Pivot's header (draft).

## 63. A look of fried's own (0.39.0)
- id: 63
- date: 2026-12-27
- friction evidence: the owner, of the frames `fried-ornate` made for Pivot (2026-12-27): "This will then be Fried's new kind of posture when it comes to UI. It'll be a native way to render a UI in this very ornate high fantasy style", "still keeping their ASCII form", and of the bars beside them: "That's still using just colors". `fried-ornate` had the metal, and Pivot had written the frames, the marks and the way onto the page by itself; the next app would have again.
- change: `addons/fried-gilt.js`. The shapes (frames, marks, a rule, a wall, letters, a bar) are plain data; `createGilt` draws each once in one set of colours and gives CSS a `border-image` or a background for it. Pivot's own copies of them went.
- why pictures and not a canvas for each box: a page of a hundred cards has no canvas in it, nothing is drawn as it scrolls, and a box that has the look keeps its size to the pixel. What a picture can't do is move, so what moves (the bar, if an app wants its liquid to) is a grid.
- the knotwork: a strand is a run of points with a height. Where it is high it is laid again over what it crosses, with a little cut out either side, which is all an eye needs to see over and under. A trefoil is one curve; its crossings came of themselves.
- the oval: the owner saw that a round fire "isn't completely round" on a phone with three screen pixels to a CSS pixel. A 2.2-pixel cell there is 6.6 by 13.2 screen pixels, and `resize` rounded each down by itself, to 6 by 13. Such a picture is now asked for in whole pixels (`squareGrid`); a grid that fills a box, and may be any shape, is as it was.
- the size of a character: the frames were characters from the start, at 1.5 pixels, and read as noise. They are 2 now, on a dark of their own colour, and a glyph can be told from the next on a phone.
- cost (Node): all the frames and marks, 2 to 11 ms; a strip of wall 360 x 336, 14 to 26 ms, once for each width, and an app can draw the three strips one at a time when it is idle.
- tests: `tests/fried-gilt.test.js` (9), one more in `tests/fried-ornate.test.js`, one more in `tests/fried-grid.test.js`.
- gates run: see the pull request.
- consumers migrated: Pivot's game layout.

## 64. Frames for a word (0.40.0)
- id: 64
- date: 2026-12-27
- friction evidence: the owner, of the status tags and contact badges in Pivot, the last things there still a plain block of colour (2026-12-27): "Carve the tags too", and his standing rule that "ascii is entire style". The four frames of 0.39.0 start at 10 pixels a corner: round a word of 10 pixels they are all corner.
- change: `addons/fried-gilt.js`. `tag`, a corner of 6 pixels, and `seal`, a corner of 8 that is a quarter of a circle.
- no room of their own: a tag sits in a line with other words. A border would push them apart, and a page that swaps a coloured tag for a carved one would move. The picture is laid over the box's own edge and a little past it instead.
- what isn't in fried: which colour means what, and its sign (Pivot's are x, !, + and -). That is an app's own.
- cost (Node): two more pictures of 20 and 24 pixels a side, drawn once.
- tests: `tests/fried-gilt.test.js` (10; the ones over every frame take these too).
- gates run: see the pull request.
- consumers migrated: Pivot's game layout.

## 65. The class written later wins (0.41.0)
- id: 65
- date: 2026-12-27
- friction evidence: Pivot's walk map (its PR 54): the place's name was hidden under the header, because `css()` gave the bar's `top` the class another page had already made for the same words, and that stood above `root` in the sheet. Worked around there with an inline `top`. The owner: "Check and fix it".
- how far it went: read out of Pivot's own bundle (104 `css()` calls, 2,516 names, 408 of them sharing), 13 pairs of classes that are put on one element had the wrong winner for that reason: Delete buttons and error words in the ordinary colour, headings of number columns to the left, done items not greyed. One was right by luck (the board's `note` with `warn`, which is written above it) and has to be swapped when Pivot takes this. It depends on which file is read first, so an edit in one screen could change another.
- change: `fried.js` `css()`. What is remembered is the whole block, not each declaration. The same block gives the same classes; anything else gets new ones, in the order written. The rule that a class with states isn't shared (entry 16) isn't needed any more and went, with the key it was kept under; `onCss` has a list instead of taking the cache's keys apart.
- why not only share when it's safe: whether a rule in between sets the same thing means knowing every shorthand, and a component that calls `css()` on each draw would find its own later rules in between and add new ones for ever.
- why not tell files apart by the call's place in the stack: it would also separate two files with one and the same block (`docs/known-limitations.md`), but it costs a stack on every call, in a row template too, and each browser writes one its own way. No app has such a pair: 0 of Pivot's 104 blocks, 0 of Orchestra's.
- cost: a rule for each name, 19% more in Pivot. A block with one changing value in it is new as a whole; none of the owner's apps has one.
- tests: `tests/css-states.test.js` (3 more, 2 changed), one line in `tests/fried-habits.test.js`.
- gates run: see the pull request.
- consumers migrated: none; each takes it when it next copies fried.

## 66. The build's type check passes again (0.42.0)
- id: 66
- date: 2026-12-27
- friction evidence: the friedjs channel, on main at 0.40.0: `npm run build` stops at its type check, five errors in `addons/fried-gilt.js` and two in `addons/fried-ornate.js`, both new in 0.38.0 to 0.40.0. Those releases were tested with `npm test` alone, which checks no types.
- change: types only. `shade` takes its options from `fried-ornate.d.ts`; a curve's points are said to be pairs; `drawGauge` names what it hands to `paintGauge`; grids are cleared with a space's code, not a string; a pinch starts with its angle (0, set on the next line).
- tests: none new; the gate is the build itself.
- gates run: see the pull request.

## 67. Fire, water and light on one ground (0.43.0)
- id: 67
- date: 2026-12-27
- friction evidence: the owner, of the three engines (2026-12-27): "Should we make a whole lighting engine? Is water and fire engines atm? Do we need more? Does this help gamedev?", and, told that they exist but never touch: "I'd like them to link, I want to build stuff for fried." None of the three imports or mentions another. His game Spellcraft had written the rules between its own fire, water, walls and light by hand (`MATTER`, `ELEMENT_ON`, `matterStep`); the next game would have again.
- change: `addons/fried-elements.js`. What the engines share is the ground, so that is what it is: five numbers a character (wet, fuel, burn, ash, wall). Each step it reads where `fried-fluid`'s water lies, works out what burns, spreads, goes out and dries, and hands the result back: walls to the water, a bed of fuel to `fried-fire`, lamps and heights to `fried-light`. The names are plain (a wick, not a candle; fuel, not straw), and the numbers are settings.
- `fried-fluid`: `setWalls`. Its only solid things were round rocks, which push each other apart, so a row of them can't be a wall. A thin wall needs more than solid squares: water is carried by looking back to where it came from, and a quick stream looks right over one. Every such look, and every push, now stops at a wall.
- `fried-fire`: `setBed`. A source's row is emptied beside its fuel each step, which is right for a hearth and wrong for a floor: the fire nearest the bottom of the screen was cut off by every row above it.
- why a fire is a few lamps: a lamp for each burning character would be hundreds of shadow sweeps. The ground is cut into squares of 12 x 6 and each gets one, in the middle of what burns there; it stays put until the fire has moved on, so the kept light is worked out again only then. The rest of the glow is `spill`.
- why wet is kept by the ground and not read from the water: water runs off and thins, and what it wetted stays wet.
- found on the way: with `boil` under `burn`, a fire dried its way straight through a puddle, one character lighting the next. The defaults are the other way round, and the docs say why.
- cost (Node 22): 45 x 46, a step 0.5 ms and its light 0.7 ms (medians, a floor on fire); 142 x 44, 1.0 and 0.4 ms. 3.9 KB gzipped, over the three engines it needs. `fried-fluid` grew 0.6 KB and `fried-fire` 0.15 KB.
- not changed: with neither new call made, old and new water and fire were compared over 112,800 values (three kinds of edges, currents, gravity, rocks, inks, glow; fires with rows and floating) and none differ.
- tests: `tests/fried-elements.test.js` (13, four of them the example's page at 280, 360, 390 and 800 wide), one more in `tests/fried-fluid.test.js` and in `tests/fried-fire.test.js`.
- gates run: see the pull request.
- consumers migrated: none needed: no behaviour change.

## 68. Many lights at once (0.44.0)
- id: 68
- date: 2026-12-27
- friction evidence: the owner, with `examples/elements/` on his phone (2026-12-27): "Just some lighting issues when there's lots of sources, opportunity for optimization.", and, asked whether it looked wrong or got slow: "Looked wrong".
- measured first (Node, the example's floor at 360 x 740, N fires spread over it, 6 seconds; tone is `toneOf`, 0..1). With 16 fires, 4.4% of the ground leapt by more than 0.15 of the whole range at each step, by up to 0.60, and a third of the fires had less than half the light round them that the brightest had. With 32 torches half the ground was above 0.96, with no shadows left to see.
- cause: `lights()` sorted the squares that burn by size and kept six. Which six changed whenever two fires were about as big; a fire's reach grew in steps of 3 rows, and which four threw shadows went by the same order.
- change, `addons/fried-elements.js`: a lamp for every square that burns, and bigger squares on a bigger ground, so nothing is ever left out or traded. The reach is one number. How bright: all that burns round about is weighed, and each square gives its part of that, so what matters is how much burns and not how the squares happen to cut it. Squares are cut at walls too: a lamp stands on something that burns, on its own side.
- change, `addons/fried-light.js`: `shareLight`. The other way, squeezing each character's brightness after it's added up, was left: it flattens a shadow and the light beside it toward each other. Turned down lamp by lamp, both go down alike.
- `hold`: every flame jumping at every step had the ground redrawn ten times a second. Each now holds three steps, in its own time.
- after, the same runs: nothing leaps by more than 0.15 with any number of fires (the most, 0.09 with separate fires and 0.13 on a floor that burns all over), and no fire has less than half the light of the brightest. With 32 torches the tones run from 0.73 to 0.91.
- characters drawn again at each step, of 2,070: 2 fires 484, now 267; 8 fires 1,080, now 700; 32 fires 1,345, now 1,259.
- cost of the light at 45 x 46 (medians, Node 22): 1 fire 0.24 ms, now 0.38; 8 fires 0.44, now 0.28; 32 fires 0.54, now 0.32, with up to five times the lamps: a lamp that only changes its strength is added up again, never swept. When a whole floor catches at once, one step takes 2 to 3 ms.
- not changed: `relight` old and new gave the same light in 30 million values (60 rooms, lamps that move, come and go, things put up and taken away).
- not checked: a real phone or browser before the owner's.
- tests: 8 more in `tests/fried-elements.test.js` (five of them fail on 0.43.0), 2 in `tests/fried-light-relight.test.js`.
- gates run: see the pull request.
- consumers migrated: none: `fried-elements` is in no app yet, and `fried-light` lights as it did.

## 69. Sounds (0.45.0)
- id: 69
- date: 2026-12-27
- friction evidence: the owner (2026-12-27): "friedjs sound engine?", and on the offer of a player, placed sound and reactions: "Draft fried's sound". fried had no sound at all. His game Spellcraft has a player of its own (`fried-ascii/src/sfx.js`: 23 recipes and a music box), and his next one, still a sketch, needs sounds that last and are bent while they sound; each would have written the same waking, muting and mixing.
- change: `addons/fried-sound.js` (and its types). The two shapes of tone and noise come from Spellcraft's player; its names, its room (a reverb: dear on a phone) and its music stay there.
- why samples and not a graph of nodes for the short ones: worked out once, a crackle is one node to play, and it can be held in steps, which a browser's own oscillators can't. The samples are held by hand (`hold`), since a browser smooths between those of a low rate.
- why no limiter at the end: a browser's compressor also turns everything up, and it pumps. Instead each sound gets less than what is free (`play`), and lasting voices share one gain.
- and why a ceiling after all: the first draft let nothing add up past 1, counted as if every peak fell together. They don't, and the taxi came out at a quarter of its own player's loudness, dipping 2 to 3 dB in the middle of each crossing from loop to loop, and quieter while anything else lasted. Parts and voices are now counted by power (the root of the sum of squares), and the rare sum over three quarters is rounded off by a fixed curve that leaves everything under it alone. A voice at 1 is 9 dB louder, a crossing keeps its loudness to 0.3 dB, and a second voice at 0.4 costs the first 0.6 dB instead of 2.9. The example's page is the same as before to one part in a million.
- no priority for a voice: with that, one hardly turns another down, and a game that wants it can set `volume`.
- why a field for places: the shortest way from the listener is worked out for every character at once and kept. A thousand things that sound cost a look-up each, and a wall with a door in it sounds like one.
- why values go over with `setTargetAtTime`, a hundredth of a second ahead: a ramp has to be cancelled in the middle, and then starts from a value that has to be guessed; that guess is the click. One target after another begins wherever the last had got to.
- why fire is one roar and a few crackles: the owner's last complaint of this page was many lights at once. Everything that burns is summed by how loud it is from here, and the crackles are drawn from it, 14 a second at most.
- a loop of a game's own samples (`wave: { samples, rate, freq }`) came from the first game to try it, the owner's taxi: one drawn turn repeats to the letter and buzzes, and it needed several that differ, crossing over in step. 14 such loops in one voice, bent every frame: 0.1 ms a frame, 5% of one core.
- left out: a reverb, music, groups with a volume each, pink noise, more than one filter a part.
- measured, through a real Web Audio engine in Node (`node-web-audio-api`, not part of fried): a voice whose loudness, pitch or filter jumps at random 60 times a second makes at most 0.0003 above 3 kHz, where a hard jump makes 0.04. The page's floor on fire all over: peak 0.47, never clipped, 8 sounds at most, no louder than one fire close by. A wall between is 10 to 12 dB less. Eight lasting voices of five parts: 0.2 ms a frame, 9% of one core.
- not checked: how any of it sounds to an ear; a real browser, phone or iPhone.
- cost: 8 KB gzipped. Nothing for an app that doesn't import it: no other module does.
- tests: `tests/fried-sound.test.js` (36, four of them the example's page at 280, 360, 390 and 800 wide).
- gates run: see the pull request.
- consumers migrated: none needed: nothing else changed.

## 70. Speed, as a photograph (0.46.0)
- id: 70
- date: 2026-12-27
- friction evidence: the owner (2026-12-27), about his taxi game, passed on by its session: "need to have better feeling of speed, maybe fried lets the world start blurring on the sides". Of the game's own smear of the finished picture: "Looks and feels much btter", "the car can go up to 200km/h if not 220, blur can go alot on high speeds, must feel fast", and of its two lengths: "blur on default looks great, the one up is too much". This is that smear, made for any game, and the example starts on that default.
- change: `addons/fried-shutter.js` and its types, `examples/shutter/`. Nothing else in fried changed.
- why the finished picture: the first try (draft pull request 36, `fried-blur`) averaged light, colour and grain inside `fried-mesh` and picked glyphs from what came out. Small things turned to mush, and a camera that zooms picks every character anew at each step, blurred or not, so the whole picture boiled. A smear of pixels leaves each character what it is.
- when the other kind would fit all the same: a camera near the ground, or one that looks where it goes. There each spot runs its own way, and only the renderer knows its depth. It is in that pull request if a game needs it.
- why goes of five: laying 125 moments over one another one by one is 125 drawings, and each weighs less than an 8-bit colour can tell. Five far apart, that result five times closer together, and that five times closer still, make the same 125 in 15. The taxi's version had two goes and 36 moments, which left ghosts in a long smear on a sharp screen.
- why the background is taken off first: a thin stroke spread out goes dim, and making the picture brighter to answer that lifts the background too. The taxi's version brightened all of it and took the background off after, which only works on a dark one and makes the rounding brighter as well. Less its background, a picture is ink on black: it can be made stronger without anything else moving, and put back on a dark background or taken from a light one.
- why CSS pixels everywhere: the taxi's lengths were pixels of the picture, so each game had to work out for itself what a screen with three to a CSS pixel needs. Now a length means the same on any screen, and a phone's picture of 1110 x 1890 is worked out in 185 x 315.
- why how much at which speed isn't in it: that is the game's to say, and the taxi's answer is a few lines (`atSpeed` in the example and in the docs).
- why the shrinking is done well (`imageSmoothingQuality`): at three pixels to one, plain shrinking steps over strokes or hits them by chance. The same street came out 40% too bright.
- why the middle moment is laid first: the others run off the edge of the picture and would leave it thinner there.
- not made: blur outwards from a point, for a camera that looks ahead; a smear for each thing. Nobody asked yet.
- measured in Node 22 with `@napi-rs/canvas` (Skia, which Chrome draws with too, here on one core of a cloud machine's Xeon at 2.1 GHz and no graphics chip; not part of fried), the example's picture at 220 km/h with the short blur, medians: 1.8 ms at 280 wide, 2.6 at 360, 6.1 at 390 (all three pixels to a CSS pixel), 11 at 1280 x 800, 26 at 1920 x 1080. The taxi's own version on the same pictures: 2.5, 3.5, 10.6, 9 and 22. Off or at rest: 0.001 ms.
- not checked: a real browser, phone or graphics chip. The numbers above say what it costs where the browser draws canvases without one.
- cost: 3.4 KB gzipped, comments and all; nothing for an app that doesn't import it: no other module does.
- tests: `tests/fried-shutter.test.js` (14), on a canvas in arithmetic: the background stays as it is, dark and light, ink spreads along the way and nowhere else, three kinds of screen, a picture that changes size, and nothing drawn at rest; the example's page at 280, 360, 390 and 800 wide.
- gates run: see the pull request.
- consumers migrated: none. The taxi has its own; its lengths need turning into CSS pixels.

## 71. A picture that changes all over (0.46.1)
- id: 71
- date: 2026-12-27
- friction evidence: the owner's taxi game, passed on by its session (2026-12-27): with a low camera nearly every character changes in every picture, and at 1920 x 1080 on a cloud machine working the picture out took about 11 ms and drawing the characters about 17. For sixty a second both together have to stay under 16.7. The owner: "need to be able to draw a LOT further away".
- measured first (Node 22, one core of a cloud machine; a street of houses, walls, trees and lamps made in code, camera 3.7 m up, 326 x 96 characters). 300 m of view: 12.8 ms to work out. 1,000 m: 15.3. So most of the time goes by the character and not by the distance, and had to be won there first.
- cause, `fried-grid`: a cell was worked out pixel by pixel, 72 of them at 6 x 12, where a glyph inks a dozen or two; and the store of finished cells only helps where the same glyph in the same colours comes again, which light, haze and distance see to it that it doesn't.
- change, `addons/fried-grid.js`: a mask is the list of the pixels that get ink. A row's changed cells get their paper first, a run of one colour at a time, and then their ink. The store of finished cells is gone: slower than this wherever a glyph is not nearly all ink, and up to 4 MB. An ink's band of brightness is found by comparing, not by a power.
- red and blue in one sum: two products of 8 by 8 bits fit side by side in 32. Only where no channel of the ink is darker than its paper; the rest go one by one, as before.
- change, `addons/fried-mesh.js`: light, normal, side and id are worked out when the face changes, not at every character. The places characters show are only worked out where there are lamps. A row of a triangle begins where it enters it. Arrays are kept from one picture to the next.
- why the pictures are the same to the last bit, and not nearly: a glyph picked anew somewhere is a flicker somewhere. Every sum that decides something is the one that was there, in the same order.
- checked against 0.46.0: 20,000 pictures of random boxes, loose triangles and the street (names, lamps, looks, culling, fade, cameras inside models), 70 million characters, no difference in glyph, ink, paper, depth or id; and after sixty full redraws of random glyphs at four sizes of cell, in few colours and in many, no difference in any pixel.
- after, medians in ms, without what the browser itself takes to put the picture up. Characters, each in a colour of its own: 82 x 90 of 5 x 10 pixels 3.3, now 1.1; of 15 x 30 pixels 15.8, now 4.4; 326 x 96 of 6 x 12 17.7, now 5.7; of 12 x 24 45, now 13. In five colours in all, where the store helped most: 1.1 and 1.0, 9.3 and 4.2, 7.3 and 5.3, 25 and 12. The street, 300 m of it, worked out: 326 x 96 12.8, now 8.7; 82 x 90 3.7, now 2.7.
- no WebGL: it wasn't needed for this.
- not checked: a real browser or phone. `putImageData` is the browser's own and is not made faster by this.
- tests: one in `tests/fried-grid-pixels.test.js` (every pixel of eight pictures against the sum, on dark, light and no paper), one in `tests/fried-mesh.test.js` (twelve pictures against what 0.46.0 drew).
- gates run: see the pull request.
- consumers migrated: none needed: no name, setting or picture changed.

## 72. Inside a face there is nothing to look for (0.46.2)
- id: 72
- date: 2026-12-27
- friction evidence: the owner wants his taxi game's picture twice as fine (its session, 2026-12-27). At 646 x 186 characters it took 30.7 ms to work out there, after entry 71; for sixty a second there are 16.7 for everything.
- measured first (Node 22, one core of a cloud machine, a street of 28,800 triangles, 82,000 characters showing one, with a copy of the game's own `grain` and `pick`): triangles 5.3 ms, light and choosing the character 19 (about 8 of them the game's own), lines 5.4, handing it over 1.4.
- cause: every character looked at its four neighbours for a line. In a fine picture most have the same face on all four sides, where no line or fold can be. And a face's brightness, the same all over where there are no lamps, went through an `exp` at every character.
- change, `addons/fried-mesh.js`, nine lines: both are skipped or done once a face.
- after, medians: 646 x 186 31.7 and now 26.7; with fried's own pick 23.2 and 19.1; 326 x 96 9.6 and 8.8; 86 x 80 no difference that can be told from noise (about 2.6).
- the picture is the same: against 0.46.0, 50,000 pictures of random boxes, loose triangles and a street (names, lamps, looks, culling, fade), 179 million characters, no difference in glyph, ink, paper, depth, id or answer.
- left out: one object handed to `pick` over and over and the grid's arrays written straight, about 2.5 ms more: a `pick` that keeps the object it was given would break.
- not checked: a real browser or phone.
- tests: the twelve pictures of `tests/fried-mesh.test.js` stand for it.
- gates run: see the pull request.
- consumers migrated: none needed: no name, setting or picture changed.

## 73. Far things (0.47.0)
- id: 73
- date: 2026-12-27
- friction evidence: the owner (2026-12-27), about his taxi game, passed on by its session: "need to be able to draw a LOT further away, so fried needs a LOD feature of some sort. cant drive if i cant see". Its low camera does up to 220 km/h, 61 m a second, and saw 300 m.
- change: `addons/fried-far.js` and its types, `examples/far-road/`. Nothing else in fried changed.
- where it comes from: the taxi's own answer of the same evening (`far.js`: plainer copies at four distances, thin stripes widened, level fields made one piece, blocks of 16 tiles in one). Kept: small faces go, floors join, what must be seen is widened, made when first wanted.
- not copies but one list: a piece's faces are sorted once by size, and a plainer piece is that list cut off sooner. So a step costs nothing to make, there can be many small ones, and there is one mesh a piece more in memory and not one a level. Only what is to be kept has a copy a step, of a few faces.
- floors join along any straight run, sloped or turned, not only level squares on the axes, within 2 cm by default: a floor out by 4 cm shifted the grain on it, at 40 m, under a hundred characters at once.
- no blocks: far tiles were cut to a face or two each, and leaving out a tile out of sight won more than drawing sixteen in one go.
- against the taxi's version, on the example's kind of street, 4,000 m, 326 x 96: 30,000 triangles for 84,000, 9.8 ms for 12.0; the longest pause while driving off 3 to 11 ms for 230. (His test ground, all level squares, suits his version better than this street does.)
- does it flash? One camera, drawn with the last picture's steps and with this one's, 240 pictures at 220 km/h, 1,000 m: 0.7 characters differ on average at 82 x 90, 18 at most; 0.6 and 13 at 326 x 96. The driving itself changes several thousand. Standing still, none. The taxi's hard distances did much the same (0.3 to 0.4, 25 at most) on a road driven one way; slack is for standing on the edge of one.
- why `from` is 1: with 0.25 each step near the camera changed up to 117 characters and saved next to nothing.
- why 0.3 of a character: a face smaller than that shows by chance, now and then. 0.15 left a fifth more triangles, 0.6 took a fifth away, and neither changed how many characters flicker.
- measured, ms to work a picture out, whole and with this: see the docs. At 86 x 80, the grid the owner's phone draws, 1,000 m with this takes 2.6 ms where 0.46.0 took 2.7 for 300 m, and 4,000 m takes 3.4 where it took 9.8. At 326 x 96: 7.0 and 9.7, 8.1 and 16.9.
- what it doesn't do: from 4 m up, all that lies past 100 m of this street is 1 character in 90. No drawing of far things changes that; a higher camera, a narrower lens or smaller characters do. That is why `keep` matters more than reach: a row of lamps shows where the road goes at 1,000 m, in characters that would else show a roof.
- left out: far rows worked out less often (they are one or two rows: nothing to win), one wide picture kept for the distance (it would have to be picked anew at every turn), WebGL (not needed).
- not checked: a real browser, phone or graphics chip; the look in motion.
- cost: 5 KB gzipped, comments and all; nothing for an app that doesn't import it.
- tests: `tests/fried-far.test.js` (17, five of them the example's page at 280, 360, 390, 800 and 1920 wide).
- gates run: see the pull request.
- consumers migrated: none. The taxi has its own.

## 74. Small characters for the distance (0.48.0)
- id: 74
- date: 2026-12-27
- friction evidence: the owner, driving his taxi game on his phone (2026-12-27, passed on by its session): "On mobile seems like Horizon is drawn into middle and ascii size doest change, maybe fried to adjust by drawing ascii smaller so 4km is actually seeable. If not performant then we find a way".
- why he couldn't: entry 73 made 1,000 m cheap to draw, but at 86 x 80 the road past 100 m had 7 characters, and past 300 m none.
- change: `addons/fried-fine.js` and its types; `part` and `only` in `fried-mesh`; `small` in `fried-grid`'s draw; `from` and `part` in `fried-far`; the page.
- by distance, not a strip: the taxi's session suggested a second, finer grid in a strip round the horizon. A strip has an edge ruled across the picture that would have to be hidden, and it splits a near wall that happens to stand in it: 4,600 small characters at 86 x 80 where 1,100 show something far. Splitting the characters that show something far has its edges where the picture has them already, follows hills, bends and a tipping camera by itself, and costs a little less.
- in the cell, not on a second canvas: the small characters are written into the same picture, so the browser is asked for nothing more, the shutter takes the canvas as it did, and whatever is written into a cell afterwards covers them.
- one size: 1, then a third. Half sizes in between would need a third drawing of the scene (2 to 3 ms), and what is near is big enough for the step not to show in the stills. Not judged in motion.
- a third of a character on the owner's phone is 4 x 8 pixels, and still a character. Smaller isn't: hence `least`, and the 126 x 140 the taxi moved to the same evening gets halves.
- a quarter (3 x 6 pixels) would give 1.8 times as many, for 1.3 ms more; left out for that reason.
- does it flash? 900 pictures at 60 a second: at 100 km/h 5.7 cells change size in a picture, 27 at most, of the 1,560 that change anyway; 0.2 change and go straight back. At 220 km/h 10, 31 and 0.8. Standing still, none.
- what it costs is the far triangles worked out a second time: 26,000 of them for 1,000 small characters. Pieces nearer than `from`, and pieces that stand behind what the big picture shows, are left out; in 1.7 million small characters that changed 32. Drawing far faces plainer than elsewhere saved little and made the lamps too big.
- found on the way: a mask's rows were counted by the small character's width instead of the picture's, and all far things were a haze of loose dots. Seen in the first still, not in a test; the test that small characters are the pixels of a grid as fine all over came after it.
- what it can't do: a flat road past a kilometre, seen from 4.5 m up, is less than one small character high.
- old pictures: 68 million characters against 0.46.0 and 436 million pixels, no difference without the new options.
- not checked: a real browser, phone or graphics chip; the look in motion.
- tests: `tests/fried-fine.test.js` (9), the page's at five sizes in `tests/fried-far.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 75. What a picture leaves behind (0.48.1)
- id: 75
- date: 2026-12-28
- friction evidence: the owner's taxi game jumped on his phone (2026-12-27, passed on by its session: "everything jumps"). Its thread measured that `fried-mesh` left 3.3 MB to be cleared away in each picture, 200 MB a second. A phone stops to clear it. A suspect: not measured on the phone.
- measured first (Node 22, heap sampling, and the heap before and after four pictures with room enough that nothing is cleared meanwhile). `examples/far-road`, 1,000 m, 86 x 80: 5.2 MB a picture, 2.9 without the small characters; 126 x 140: 9.1. By function, 86 x 80: `render` 4.1 MB, `look.bare` 0.25, `far.sees` 0.18, the example's grain 0.11, `runsOn` 0.05, `far.view` 0.05, putting it on the canvas 0.006.
- cause: not the arrays (kept since entry 71) but numbers. The engine keeps a number with a fraction in a box of its own whenever it is handed to a function it doesn't fold in, or lies in a variable that a closure can see; `render` was one function of 200 lines with closures in it, so nearly every sum of every triangle was boxed. And each character got a new object with a new `light`.
- change, `addons/fried-mesh.js`: placing, cutting off, lighting and ruling are functions of their own at the top of the file; what they share goes in one `Float64Array`; `pick` gets one cell, filled in anew. `addons/fried-far.js`: a piece's distance lies on the piece; no small arrays; the list as long as last time's from the start. `addons/fried-look.js`: `cell(c, out)`.
- the one change to behaviour: a `pick` that keeps the cell it was handed sees it change. None in this repository does. Entry 72 left this out for that reason, when all it won was time.
- after: 0.13 MB at 86 x 80 and 0.17 at 126 x 140, about half of it the example's own cars, moved each picture. A minute's drive (3,600 pictures, canvas too): 1,051 stops of 943 ms in all, now 23 of 83 ms; at 126 x 140 1,824 of 1,428 ms, now 27 of 92. Stops are of 2 to 5 ms on this machine, before and after: there are fewer, not shorter ones. The worst picture went from 104 ms to 45, and 140 to 49.
- faster with it: 86 x 80 8.0 ms to 6.7, without small characters 3.8 to 2.9; 126 x 140 11.4 to 9.2.
- a game's own share: with a copy of the taxi's `grain` and `pick` as they were, 3.5 MB a picture at 86 x 96, now 0.40 with nothing changed in the game; 0.11 with its numbers in a `Float64Array` and its answer in one object through `look.cell`.
- the pictures are the same: 105 million characters against 0.46.0 (boxes, loose triangles, a street, lamps, names, looks), and 57 million big and small ones of the example's drive against 0.48.0, twelve times over: none differ, nor any depth. (With pieces got ready by count. By the clock, `budget`, a drive can differ from itself by a few characters, and did in 0.48.0: how plain a far car is then depends on how many ms there were for it.)
- a fault of the first go, found by the taxi's session: its `pick` puts a list of its own in `c.light`'s place, which was safe while each character had a new cell. The mesh went on writing to its first list and handed the next character the game's, and the picture came out red. `ch`, `emit`, `own` and `fade` had the same trap: set once a picture. Every field is set for every character now, and the list the mesh writes to is its own. It costs nothing that can be measured (86 x 96, every character a model's: 1.62 ms before, 1.63 after; 126 x 140 3.40 and 3.38; 646 x 186 24.2 and 24.2).
- `Math.hypot`, 570 KB of what the taxi's own model placing left: in fried it ran for every character in `fried-march` (each ray) and for every step along an outline in `strokePoly`. With `Math.sqrt` 80 x 40 marched takes 1.37 ms for 1.57, an outline 26 us for 32; 960,000 characters and 20,000 outlines (a third of them with whole corners, a third with halves) are the same. Left as they are, since they run once a picture or less, or only when something is loaded or moved: `fried-mesh`, `fried-terrain`, `fried-shutter`, `fried-far`, `fried-gilt`, `fried-ornate`, `fried-fluid`, `fried-pointer`, `fried-fire`; and `fried-sound`, which is being worked on elsewhere: its `hearing` takes one for each character of the map each time the listener moves.
- left: the rest of `fried-march`, `fried-raster` and the others was not looked at for what it throws away.
- not checked: a real phone or browser, whose engines box and clear in ways of their own.
- tests: `tests/fried-waste.test.js` (5): a picture may leave 400 KB at most, `pick`'s cell, whatever a pick does to it, `look.cell`.
- gates run: see the pull request.
- consumers migrated: none.

## 76. The far triangles, a second time and cheaper (0.48.2)
- id: 76
- date: 2026-12-28
- friction evidence: `fried-fine` (entry 74) nearly doubles what a picture costs, all of it the far triangles worked out again. The owner, 2026-12-27, passed on by the taxi's session: "If not performant then we find a way".
- measured first: the small picture of 86 x 80 with 1,000 m in view gets 26,000 faces, of which 450 to 1,040 show; 4.3 ms, of them 1.7 filling characters, 1.5 placing corners, 0.55 lighting. At 4,000 m 43,000 faces.
- tried, and left out:
  - only the models that the big picture showed (with up to 120 pictures' memory): 1.3 to 2 ms less, but 4 to 18 small characters in 100 are other ones. What a small character is for is what the big one missed.
  - the corners that two halves of a face share worked out once: 1 to 7% slower.
  - a model's box looked up in what is drawn already, before its faces: as long as it saves. Nearest models first: no better.
  - drawing the far part every other picture: it would go in jerks.
- change 1, `addons/fried-mesh.js`: with `only`, a table of how many characters are asked for up to each. Four of its numbers tell whether a triangle's box holds one, or one beside one (the lines look at those); if not, it is passed over. What is asked for is the same.
- change 2, `addons/fried-far.js`: `tiny`, 1.5, where `small` is 0.3. A tenth of the faces fewer at 1,000 m, a quarter to 40% at 4,000. Of the small characters 1.3 in 100 and 1.9 are other ones; the drive itself changes 9 in 100 from picture to picture, with it as without.
- after, `fried-fine`'s cost, taken in turn with 0.48.0 and 0.48.1 (Node 22): 86 x 80, 1,000 m 4.6 ms, 3.9, now 3.1; 4,000 m 7.2, 5.6, 4.1; 126 x 140 in halves 5.4, 4.4, 3.7; 7.4, 6.2, 4.8.
- the page: `examples/far-road/` shows how far apart pictures came on this screen, the middle one and the slowest 5 in 100, next to the work, for small characters on and off. What a page works out in 8 ms can still come late, and only the device knows.
- found on the way: `fried-loop` with a step of a sixtieth moves a scene unevenly on a screen that isn't at exactly 60. At 90 Hz one picture in three shows no step, at 120 one in two; at 60 with a clock in whole milliseconds a third show none and a third two. A page that draws without `alpha` jumps then. The page drives by the time that went by; `fried-loop` is as it was.
- checked: 28 million characters of any scenes against 0.46.0, and with `tiny: 0.3` 25 million of the drive, big and small, against 0.48.0: none differ.
- not checked: a real phone or browser.
- tests: `tests/fried-fine.test.js` (2 more, one changed: with `only`, `depth` holds for what is asked for), `tests/fried-far.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 78. Drivers who decide for themselves (0.50.0)
- id: 78 (77 is the engine sounds, in a pull request of their own)
- date: 2026-12-28
- friction evidence: the owner, for his taxi game: "Fried needs also an AI system" for other cars and rival taxis (2026-12-27, passed on by its session), and "hooting which calls passengers closer, and eventually signals cars to move. Start the cars and AI for it in parallel with fried" (2026-12-28).
- the split: the game keeps lanes, lights, bodies and who is where; fried decides. Drafted by the taxi's session as `mind.think(see, wish, dt)` and taken over, changed where running it showed a need. A first shape, fried running all the traffic on lanes handed to it, was written down and withdrawn: the taxi has its own streets and bodies, and a driver that knows only numbers fits any.
- change: `addons/fried-minds.js`, `addons/fried-drivers.js`, their types, `examples/traffic/`. Nothing else in fried changed.
- what makes it safe: (1) the pull it asks for is never more than lets it stop behind something that brakes with 9 m/s² the moment it looks away, for as long as it doesn't look (0.1, 0.2 or 0.4 s); (2) a crossing has one owner. Everything with a mood in it lies on top of that.
- found by running it, in the order it came up:
  - `go` as a decision isn't enough: two see the same gap. It became a question, `createCrossing` the answer.
  - traffic slowed to nothing over ten minutes: a car could get a crossing while the one before it, which hadn't, still had its tail in the last one. It stood behind that one with the crossing its own, for ever. The rule in the docs, "one whose car ahead has *that* crossing", and giving it back in a chain, cured it.
  - a crossing given couldn't be given back at amber: the driver no longer saw its line. `gotRoom` and `gotLight`.
  - a circle ran one car at a time while "room past it" counted a car that rolls on as one that stands.
  - somebody who stood with a crossing nearly reached gave it back and rolled over the line: now only if it can stop before it.
  - behind a car with its hazards on they stood too close to steer out: 8 m now, where there is a lane beside.
- measured (Node 22, not a phone): a thought 0.0001 ms and 5 bytes; a step of the whole town at 60 a second 0.005 ms with 50 cars and 0.026 with 300, at 120 a second 0.003 and 0.020; 0.2 KB and 1.5 KB a step thrown away, all of it the example's.
- ran, with the code as it is: 56 towns of 32 to 300 cars for 200 s each with hoots, knocks and cars that stand, corners compared ten times a second: no two touched. 200 and 220 cars, near as many as fit, for 40 minutes, robots on and out: no slower at the end than after 5 (before the last changes to what `doing` says).
- not checked: a real phone or browser; right-hand traffic (the drivers don't know which side they drive on, the example keeps left); streets as a real map has them.
- tests: `tests/fried-drivers.test.js`.
- gates run: see the pull request.
- consumers migrated: none; the taxi game builds against it.

## 79. A sheet that slides (0.51.0)
- id: 79 (77 and 78 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, a game seen from the side, built on 0.48.2. Its findings 8 and 9: every character of a sheet that moves on by one is "changed", because each is somewhere else, and that was the dearest thing in the game; and the taxi game and this one each wrote the same sliding by hand. The owner, 2026-12-28, passed on by his main chat: "Go all out, test fried and make sure it improves".
- checked first, on unmodified 0.48.2: holds. 92 x 101 characters of 12 x 24 pixels: all 8,772 that show anything new are drawn for one character of travel, 4.3 to 6.1 ms; 194 x 110 of 10 x 20: 20,174, 9.3 ms (Node 22, Xeon at 2.1 GHz; their machine 2.5 and 6.5).
- change 1, `addons/fried-grid.js`: `scroll(dx, dy)`. It only notes the move; the next draw carries it out. A cell that shows what it should is left alone; one that is due what lay (dx, dy) further back is copied from there, a run of cells at a time (`copyWithin` on the picture's own words); the others are drawn. Small characters too. Without `pixels` the canvas is drawn onto itself. As the move is noted and not done, a font that arrives in between finds a picture and a memory that agree.
- why a wrong move can't spoil the picture: a cell is copied only where what lay there is what is due, and every other is compared as always.
- the first try moved the whole picture and put the whole of it on the canvas each time. The game tried it on its own sheets, which are mostly bare: a usual picture on a phone went from 0.84 ms to 1.15, and twice as much was put on the canvas (1.31 sheets a picture, before 0.64). The figures given with that try, 4.3 to 1.2 ms, were of a sheet with ink in 60 of 100 characters and left the upload out, so they said nothing about such a sheet. The game's own mend, to scroll only where it saves a fourth of the characters, gave the phone its time back and took a part of the desktop's gain. Now what is put is what changed, to the pixel the same as without `scroll`, and whether to copy or draw is settled a run of cells at a time.
- three places where it gives up early, so that it never costs what it doesn't save: a sheet of which less than 1 in 32 cells changed at the last move is drawn as ever; so is a row with a character or two to draw; and where less than an eighth of the first eighth of the sheet was found again (every cell lit anew each time, or a move said wrongly) the rest is drawn.
- change 2, `addons/fried-layer.js`: `createLayer`. The camera is counted in pixels of the screen first and split into characters after, so a sheet never stands between two pixels, nor a whole character off.
- after, a character of travel sideways, in turn with 0.48.2 (middle of 120):

  | ink in | phone, 92 x 52 at 3 | desktop, 242 x 70 at 1 | desktop, 194 x 110 at 2 |
  | --- | --- | --- | --- |
  | 1 in 100 | 0.27, now 0.27 | 0.40, now 0.41 | 1.0, now 1.0 |
  | 3 in 100 | 0.61, now 0.43 | 0.81, now 0.72 | 2.0, now 2.0 |
  | 15 in 100 | 2.8, now 0.9 | 2.2, now 1.0 | 6.5, now 4.0 |
  | 60 in 100 | 5.1, now 1.2 | 5.9, now 1.4 | 13.1, now 3.9 |
  | all | 4.7, now 1.2 | 7.1, now 1.4 | 16.4, now 3.9 |
  | sky, trees, ground | 1.22, now 0.25 | 1.96, now 0.42 | 4.6, now 1.3 |

- downwards and slantwise the same picture. At worst it is 0.02 ms behind (a sheet with ink in 1 of 100, over several runs); said wrongly it costs 1 to 8 in 100 of the draw. Never asked for, a whole picture takes as long as it did (5.29 ms and 5.33, 9.25 and 9.21, taken in turn).
- checked: 2,160 pictures, on full sheets and nearly bare ones, on a real canvas (Skia, `@napi-rs/canvas`), with and without `pixels`, with see-through paper, small characters, at 1, 1.5 and 3 pixels to one, moves said twice, wrongly, not at all and past the edge, against 0.48.2 drawing each anew: none differ in any byte.
- not checked: a real browser or phone. How long the way without `pixels` takes: the canvas in Node keeps the memory of every call, and the process ran out of it. The upload of the picture (`putImageData`) is in none of the figures; how much is put was counted, and is the same.
- tests: `tests/fried-layer.test.js` (7; five of them fail without `scroll`, and two with the first try).
- gates run: see the pull request.
- consumers migrated: none.

## 80. A smear of a sheet that is see-through (0.52.0)
- id: 80 (77 to 79 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, finding 1. Its ground is a see-through sheet over the hills, and what stood on it grew fatter along the way it moved.
- checked first, on unmodified 0.48.2: holds, to the figure. A white post 4 pixels wide run over 60: strongest 100 in 100 where 7 are due, and 26.6 pixels of ink where 4 went in. Over an opaque ground 7.5 and 4.2.
- why: the moments lie over one another at 1, a half, a third. That is their average only where every pixel is full: what is empty takes nothing away from what lies under it.
- change, `addons/fried-shutter.js`: with `alpha`, each moment is added at its part of the whole (`lighter`), the close ones first and the far ones last, and what a moment leaves bare along an edge comes from the middle one, so that a ground that runs to the edge smears to the edge.
- the finding's own way (added, far ones first) had 2.8 of the 4 pixels of ink left and put it down to rounding. Most of it was the canvas it was measured on: `@napi-rs/canvas` takes `globalAlpha` twice with `copy` (0.2 comes out as 0.04). Cleared first and then added it is 4.6; with the close ones first 4.2.
- found by the game when it tried the draft: a sheet of one colour came out up to 45 of 255 too bright near the two edges it came in by. A moment stood at part of a pixel, and the strip taken from the middle one was rounded up to whole ones, so one pixel of each moment was counted twice. The game's cure, whole steps, gives the right colour and flickers: a run of 12 or 60 pixels and one a fiftieth longer were up to 46 of 255 apart, where a full picture's smears are 5 apart. So a moment is still taken from part of a pixel but laid on whole ones, and the strip begins where it ends. No pixel is off, and the two runs are 4 to 11 apart (22 to 29 at 150 pixels, where a full picture has 6 to 9). It takes as long as it did.
- why it is asked for and not found out: a plain canvas says it can be see-through even when all of it is painted, and today's way is the better one for such a picture. What is found out, once, by looking at 8 by 8 pixels of it, is whether to say something.
- checked: 24 smears without `alpha` against 0.48.2, full and see-through pictures, with and without a ground, on a real canvas (Skia): the same bytes. A full picture with `alpha` keeps every pixel full, to the edges.
- not checked: a real browser or phone.
- tests: `tests/fried-shutter.test.js` (3 more; they fail without the change, the third with whole steps too).
- gates run: see the pull request.
- consumers migrated: none.

## 81. A slow tap, and two thumbs (0.53.0)
- id: 81 (77 to 80 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, findings 4 and 7. A slow press on something to buy bought nothing. And in the air one thumb steers while the other works a button, which the game had to hear by itself, beside `fried-pointer`.
- checked first, on unmodified 0.48.2: both hold. `createPointer({ onTap })` with a press of 600 ms says nothing at all, and neither does one that rests half a second and then drags. A second finger is ignored, as its notes say.
- change 1, `addons/fried-pointer.js`: a hold ends a press's chance to be a tap or a drag only where somebody asked for holds: by `onHold`, or by a `holdMs` of its own. `press.held` still says that it was a slow one, for whoever looks at the press by itself.
- why not only `onHold`, as the finding has it: an app that gives `holdMs` and no `onHold` has set how long a tap may be.
- what an app sees: with neither given, presses over 450 ms that came to nothing now arrive as taps and drags. In fried's own examples `elements`, `far-road` and `shutter` a slow press on a button now works too; `epub-reader` has an `onHold` and is as it was.
- change 2: `many`. Each finger has a press by its own id, a mouse and a pen keep theirs by button. A palm beside a pen is still no finger. A finger the browser takes away takes no other with it.
- not checked: a real phone, and what each browser says when the third or fourth finger comes down.
- found by the game when it tried the draft: with `many`, a move whose event says `button: 0` was taken for a new press, since a finger's press is not kept by its button. Browsers say -1; only a test or a script that makes its own events met it. A finger's moves are no longer asked for buttons.
- tests: `tests/fried-pointer.test.js` (3 more; two fail without the change, the third without that last mend).
- gates run: see the pull request.
- consumers migrated: none.

## 82. Sounds that are ready (0.54.0)
- id: 82 (77 to 81 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, findings 5 and 6. Each of its 47 sounds is worked out inside its first `play`, on the very picture in which the broom hits. It got round that by playing each once, too softly to hear. And it made its own AudioContext, for a little sound in reserve; the taxi game needed the same.
- checked first, on unmodified 0.48.2: both hold. Six of its long sounds take 3.9 to 13.5 ms each at their first play (Node 22, Xeon at 2.1 GHz; their machine 3 to 6). There's no setting for the device.
- change 1, `addons/fried-sound.js`: `ready(names?)`. Working a sound out needs no device, only laying it into a buffer does, so the two are apart now, and `ready` can run before the first tap. One take each time the browser has nothing to do, or a sixtieth of a second apart where it doesn't say so (Safari).
- left as it is: a take is worked out in one piece. The longest here takes 14 ms, on a phone more, so even an idle moment can cost a picture; the docs say to call it while the page opens.
- change 2: `latency`, by the name and with the meaning it has in the engine draft (entry 77), so that both can go in. One difference: a value goes over to a new one that much later only where `latency` was asked for. There it does so for everyone, by about 3 thousandths of a second.
- after: the same six sounds, made ready: 0.03 to 0.32 ms at their first play. All 19 takes were ready after half a second.
- checked: the same samples, and the same takes in the same order, with it as without.
- not checked: a real sound device, a browser or a phone.
- tests: `tests/fried-sound.test.js` (3 more; all fail without the change).
- gates run: see the pull request.
- consumers migrated: none.

## 83. What does nothing says so, and sparks of a world (0.55.0)
- id: 83 (77 to 82 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, findings 2, 3 and 10. `createLook("color")` came out black on black paper and nobody said why; the game wanted a paper of its own for each of ten places and worked them out by hand. `emit(1, { gravity: 40 })` rose. Behind a moving camera each spark had to be shifted by hand, and every picture made an object for each.
- checked first, on unmodified 0.48.2: all three hold. 100 sparks leave 15 KB a picture.
- change 1, `addons/fried-look.js`: an unknown id still gives Scratchboard, as the docs have always said, and warns once. An object makes a look of your own. The words' `dim`, `faint` and `select` lie as far between ground and ink as they do in the four. In a lit look on a darker paper the most brightness a thing may have goes down with the paper's.
- change 2, `addons/fried-fire.js`: `gravity`, which leaves the kind's own `rise` out; a warning for a setting there isn't; `sprites(out, from)`. The list's old contents are replaced and not added to, or a game that forgot to empty it would draw more each picture.
- after: 0.07 KB a picture of 100 sparks into a list; without one, as before.
- checked: 720,000 inks in the four looks, and 1,200 steps of sparks of all three kinds, against 0.48.2: the same.
- not checked: how a look of one's own reads to an eye.
- tests: `tests/fried-look.test.js` (1 more), `tests/fried-fire.test.js` (2 more); all fail without the change.
- gates run: see the pull request.
- consumers migrated: none.

## 84. Edges, flicks, and buttons for a thumb (0.56.0)
- id: 84 (77 to 83 are drafts of their own)
- date: 2026-12-28
- friction evidence: Bat That Rat, findings 11 and 12. A comic shout over a busy picture was 54 sprites for nine letters, six for each. A list flicked with a finger stood still the moment it lifted, and `button` with `h: 3` was one row, 16 pixels where a thumb wants 44, so the game drew its own.
- checked first, on unmodified 0.48.2: all three hold.
- change 1, `addons/fried-grid.js`: `edge` and `thick`. Sprites next to each other with the same edge are taken for one word: all their edges first, then all their letters, or each letter's edge would lie over the one before it.
- change 2, `addons/fried-grid-ui.js`: `flick`. The speed is that of the last tenth of a second, so a finger that stood still before it lifted throws nothing. It goes by time and not by pictures, which `begin` takes from the page's clock unless told. A finger on a list that runs stops it, and the tap that comes of it presses nothing: nobody meant the row that happened to run by.
- change 3: `h` and `box` for `button`. `box` draws its border with the same few lines as the panel's.
- after: the shout is 9 sprites and 2.7 ms for 3.2 (on the processor, Node 22), so the gain is in the code, as the finding says.
- checked: drawn at 280, 360 and 390 pixels wide on a real canvas (Skia) and looked at: words with a light and a dark edge, a list after a flick, three boxed buttons, one of them lit. Nothing runs out of the picture, and the bottom row of a button presses it.
- not checked: a real browser or phone, and how the slowing down feels to a thumb.
- tests: `tests/fried-sprites.test.js` (1 more), `tests/fried-grid-ui.test.js` (2 more); all fail without the change.
- gates run: see the pull request.
- consumers migrated: none.

## 85. Colours behind the characters, on and off (0.58.0)
- id: 85 (77 is the engine draft, 0.57.0)
- date: 2026-12-28
- friction evidence: James, in his manager sim: "I just feel like drawing background colour's with ascii on top like rat game and village looks better. I want toggle settings as I think some games look better with background colour's drawn in and others not. So rat game, village, all of fried games graphics have this setting". The rat game and the village each colour their cells by hand; the taxi draws characters on black.
- checked first: `fried-look` says "characters only", `fried-mesh` writes one ground under every character, and nothing in fried turns one look into the other.
- change 1, `addons/fried-backing.js`: the setting, and a pass over a finished grid. A pass, and not a flag in the renderer: words and buttons are often painted on the same grid and have to keep their ground, and only the game knows where the scene ends.
- change 2: whoever knows the surface lays the colour itself: `fried-mesh`, `fried-march` (`backing`, and `bg` from `pick`), `pixelsToCells`, `veil`.
- `own`: the same switch goes opposite ways in different games, so the setting is told which look the art is made in. That one is never touched, so a game that takes the setting on looks as before until somebody turns it.
- tried and changed: with a character as dense as its ground was bright everywhere, a sky was as loud as the clouds in it: wide stretches get fewer and fainter ones now. Colours cut to five bits a channel, as inks are, turned a grey road green and violet: they are rounded to six, and the light goes in steps. A stone in a field got a bright box of its own: a speck unlike all round it takes their colour. White characters on a white wall couldn't be read: the ground stops getting brighter before they do.
- mended after two games tried a first version (6bdfec3), 28 Dec. The village: its night had no dark left (ink never under 120; now `least`, 80, and a game may say 58), a red cross on a bandage turned white (the brightest channel is compared now, not the luma), an axe head came out in three characters (`cell` gives a block one), and its outlines had to be brightened by a function of its own (`seen` is handed out). The rat game, whose own switch works by day on paper: white things and pale colours were nearly gone there, so inks on paper are darker and stronger in hue, rims are dark and the density counts colour too; three ways of reading a sheet (`as`); woven areas; bold; colours that keep their ground (`keep`); and what a colour turns into is remembered. Its shutter hint was in the docs already.
- mended after the rat game measured further, 28 Dec: 0.8% of the characters changed at every step of a camera that slid, because each cell asked round itself whether it lay in a wide stretch, and what was off the screen was not there to ask. A colour gets one answer for the whole picture now, by how far it reaches across it, and keeps it (0.00% in the same world but for the first column, which has no neighbour to the left; it is also faster, and a sky comes out even). A wash with dots on it lost its colour: the ground is read now, not the dot. In a thing by itself (`as: "thing"`) every shade gives way and only lines stay, the row of characters is denser (`8` and `0` lay down more ink than `#`) and a dark line keeps the colour it stood on: the red of an open mouth, the game's cue to swing, had been 2 characters open or shut. Only there, because the village had said yes to the other reading: its `cell` answers as it did, compared on 1.6 million cells. `over` closes the cells round a sheet that lies over another.
- mended after A[Hi] tried it, 28 Dec: the addon stopped beside its fried-grid (0.46.0), which had no `SMALL`; it goes by the number now. A guess laid a letter made of `#` three times as strong at its crossbar as above it, with the gap filled: a stroke has one strength now, and only a cell with ink on all four sides is a hole. Round thin drawings it left 17 to 36 loose specks: a patch of under 12 cells gets nothing.
- mended after the village looked at the third version (be4e86a), 28 Dec, and took its yes back: the search for wide stretches is right for flat colours only. The village mixes a shade for every cell, so its roofs and trees went along with some grass and lost a quarter of their brightness, colours near the limit came and went as the map slid, and lamp-lit dots on its night paths gave way to dark brown. The search is a reading of its own now, `"scene"`, for a picture in flat colours; what a game gets when it says nothing is `"plain"`, asked for and tried by the village: the art's own characters stay, and a cell is read with nothing but its four neighbours. The tests had only flat scenes; three have a shade for every cell now.
- the rat game's last wishes for `"thing"`, 28 Dec: no rims between two colours of one thing (the bands of light on a dress came out as rows of `-`), and hues half as strong again on a dark ground, as on paper. By its own measure of colour in the ink, tried in its copy: 7.4 by day where it had 6.0, 6.4 at night where it had 4.6, its own switch 7.4 and 8.7. Every other reading, `cell` and `seen` answer as before, compared cell for cell. `over` asks from the closed cells outward now.
- a wrong figure of mine: "0.6 ms where it took 1.1" held for flat colours. Where nearly every cell has a shade of its own, as in the village, the table never finds anything and the second version worked out more than it used: 1.25 ms where the first took 0.91 (98 x 46). What isn't asked isn't worked out now, and the versions are timed turn about in one process: 0.73 there, 0.40 for the farmyard (0.87 the first, 0.58 the second).
- found on the way: `fried-shutter` with a `ground` makes a picture with colours 2.3 to 2.8 times as bright. Nothing to mend: the ground isn't one colour then, and without it the smear is the plain mean. The docs say so.
- what it costs: at 90 x 98 characters 0.4 ms to take the colours away with flat colours, twice that with a shade for every cell, 0.7 to guess them, nothing in the art's own look; the far road made and drawn the same (Node 22, Xeon).
- checked: drawn at 280, 360, 390 and 1280 wide on a real canvas (Skia) and looked at, both pictures both ways, on black and on paper; the village's way of drawing five heads, by day and night.
- not checked: a real browser or phone, and the games themselves with this version: the village ran the first one, 28 frames of its own look the same to the last pixel.
- left to a game: a face five characters wide or less is better outlined by hand; two colours in one cell become one character; a light that lies in the ground needs characters.
- tests: `tests/fried-backing.test.js` (40, all new).
- gates run: see the pull request.
- consumers migrated: none.

## 86. Things with weight (0.60.0)
- id: 86 (77 is the engine draft, 0.59.0)
- date: 2026-12-28
- friction evidence: James, in Bat That Rat: "i feel this is opportunity for fried to expand its already building system around taxis, weight, intertia, traction etc, and can weigh in here, and we pivot completely to something else, bat that slime, and the upgrades change the slime itself". The taxi has its weight and tyres in its own car.js, the rat its flight in its own flight.js: nothing of either can be used by the next game.
- checked first: fried had a loop with a fixed step, minds, drivers that answer in numbers, and sparks; nothing with a mass.
- change, `addons/fried-body.js`: `createBodies`. One round body to the rules, seen from the side or from above; every property a plain number read anew at each step, since the upgrades are these numbers. The names were settled with the slime's build before the module was written (`join`, a radius that follows the weight, the body handed to `place` and `surface`, carried bodies and `twist` are its wishes).
- what keeps it whole: the way through the air is the exact parabola and the moment of landing is looked for within the step, so a perfect bounce keeps its height for an hour (1e-11 lost) and nothing tunnels at 1,000 m/s; drag is the exact answer for one step (`v / (1 + c v t)`), so no amount of it turns a body round; lift and spin turn the flight by a rotation that can't make it faster; and what energy the arithmetic makes on the ground comes off again. A bounce gives back at most all, whatever the surface says.
- sine and cosine are its own, out of plus and times, because browsers differ in the last digit and a path has to be the same everywhere.
- tried and changed: numbers kept as variables of the module left 6 KB a step behind for one body, 120 bytes in one object that is written over. Spin that bends the flight grew without end at low speed (a ball hung in the air for 19 s): it takes hold as spin does on real balls now, never more than its flight. What sticks was first a force only, and a ball that had stuck slid off a wall at once: it is a speed now, that a bounce has to beat.
- the taxi: its whole road half (brakes, locked wheels, handbrake, steering, wet tar, hills, 0, 8 and 15 people, both kinds of taxi) driven beside a body for 48 minutes and 13.5 km: never further than 1e-11 m apart. The taxi itself is untouched and isn't asked to move over: what is fried's is the part that isn't about cars. A shorter version of it is in the tests.
- what it costs: 0.3 µs a step for one body, 11 for 36, 0.1 KB thrown away a body (Node 22, Xeon at 2.6 GHz).
- left out on purpose: boxes that tumble, towers that bear weight, joints. No game asked, and each costs a solver that has to be tuned.
- what hits, 28 Dec: James on the first page: "i wonder if the weight doesnt feel odd, a 65kg thing wont budge if hit with a bat. maybe the other thing to then consider is the object hitting the thing to hit, another angle we havent considered". The page's bat was a fixed 14 kg at 30 m/s and never said so: 65 kg went at 9 m/s. A real one gives it 0.8. So the hitter is a thing with a weight, a speed and a size of its own (`HITTERS`), and what the blow does to it is told (`hit`'s `out`).
- two that meet, 28 Dec: first left out as a big step, then asked for by three at once (a cannonball and a car as hitters, a boot that goes on pushing, stones that knock stones on Spellcraft's desk). It was a small one: the swept way of two circles, one impulse shared by weight, and the energy guard for the pair. A push that lasts needs nothing of its own: a body with a force, met at every step. `meetAll` keeps them sorted from left to right and looks at neighbours only.
- tried and changed there: only pushing apart what still goes further in let a heap sink into itself over 20 s (up to all the way); what lies in another is taken out of it now also at rest, four tenths of the way in a step. All of what that lifts them was owed at first: then a heap lay like stone, and a thing kicked out of it couldn't get going, as it owed 480 J a kilo. And one round thing took 24 s to roll off another it stood on 2 cm beside the middle. Now a thing may rise by what it fell in that step, and past that at most 1 J a kilo is owed: 2.5 s. A dozen in a pit lie still; 36 sink into each other by up to a tenth and still stir a little. No energy comes of it: 3,000 worlds of 2 to 6 bodies, 29,000 meetings, never more than at the start.
- from the slime's trial of 8002f6c: `dent` and `weigh` are its wishes, and so is the line on drawing from the foot. Its honey went 17% further here. The two mean different things by `stick`: its own file takes a fixed 0.35 of `stick` off the speed of each bounce, and the whole cost of rolling at the landing where it stays; here a bounce pays the same energy each time (half its weight times `stick` squared), which is what coming off glue costs however fast it goes. With its rules put in one at a time those two make 2 to 5% on hills and level ground, a body without `stick` differs by 1 to 3%, and the rest is other things met on a longer way. It stays as it is.
- results as before: 240,000 steps with every old call, bit for bit the same as 8002f6c.
- not checked: a real browser or phone, and the slime with it.
- the page, `examples/body/`: one round thing with a face, five things to hit it with, ten sliders (on a short phone four stay and two by turns), seven kinds of ground, a button that drops 35 more, which all knock into each other. Its two grids were drawn to pictures and looked at in 280, 360, 390 and 1280 wide.
- weight that is felt, on the page only: a blow holds the picture for up to 0.13 s and makes it jump by a character or two, by its kick; dust and a thud, deeper with more weight, by weight and speed of the landing; a heavy thing sways slower, is darker and full of ink; the bat springs back or goes through as `out` says. A light bat squashed a heavy thing as a wall would (`hit` gives the whole of it, and still does): the page takes the rest off with `dent`.
- tests: `tests/fried-body.test.js` (30, all new).
- gates run: see the pull request.
- consumers migrated: none.

## 90. Heat, chalk, a rag and two winds (0.61.0)
- id: 90 (86 to 89 are left to the drafts before it)
- date: 2026-12-28
- friction evidence: James, in his magic game: "make sure magic is using fried most updated and its fire and fluid physics, most of them really". Moving Spellcraft onto `fried-elements` left five things the game had to do beside it. Each was made small first, on 0.58.0, and all five were so; the second was worse than told: `paint("burn")` and `paint("wet")` went unheard by `calm` too.
- 1, heat: `hot` was private, so the warmth round a stone was a table of the game's own. The field is handed out, and `warm` puts heat into it: from the rim of the hot thing outward, dying off with distance, stopped by what stops fire. It goes the way a flame's own warmth goes, so what is wet dries first and each character takes its own time. Spellcraft tried it and its chalk has to stop a stone's heat and let a flame run across, so `warm` takes a field of the page's own as `stop`: one for the warmth it is given to, and not a ninth field for every ground.
- 2, `calm`: it counts from the last step, and what a page writes comes after it. It now looks at the fields once everything else says rest: 13 microseconds at 45 x 46 where it took 5, and only while nothing happens.
- 3, chalk: one `wall` for flames, water and light. Two more fields, not flags inside `wall`: `wall` is a height, which a game writes and draws. They lie flat, so the light knows nothing of them. A wick's flame reaches three columns to each side; it doesn't reach over a firebreak. (It still does over a wall one or two characters thick, as it always has: left alone here, since it would change games that have one.)
- 4, a rag: `wipe`. Each character loses by how near the stroke came to it, once: worked out splat by splat, as `stir` pours, a slow stroke would take more than a quick one.
- 5, wind: `setWind(cells)`, an array like the bed. A wind to each source was the other way: a ground has no sources, and a flame that has left its fuel should bend with the air it is in.
- not changed: with none of it used, old and new were compared over 4.1 million values (60 worlds: burn, wet, fuel, light, characters, colours, `calm`; fires with rows and wind) and none differ.
- cost, old and new turn about (Node 22, a cloud machine, medians): a step at 45 x 46 0.55 and 0.57 ms, at 136 x 36 1.32 and 1.32; a fire's step 0.16 and 0.17 at 136 x 36, 0.14 with `setWind`.
- checked: drawn on a real canvas (Skia) and looked at: a ring of each kind round a fire and round poured water, a place warmed until it catches, a wiped streak, two fires leaning apart and together.
- not checked: a real browser or phone, and Spellcraft itself with it.
- tests: 4 more in `tests/fried-elements.test.js`, one in `tests/fried-fire.test.js` and in `tests/fried-fluid.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 91. Round corners that meet their lines (0.61.0)
- id: 91
- date: 2026-12-28
- friction evidence: the magic game: the corners of its boxes sit one device pixel off their lines (cells of 15 x 32, DejaVu Sans Mono).
- so, and worse: since 0.33.0 the light lines and the square corners are drawn as shapes, and the four round ones were left to the font. At 15 x 32 and 22 x 46 there was a gap under the top corners as well, at 9 x 18 the corner was two pale pixels wide beside a line of one.
- change: `addons/fried-grid.js`: a quarter circle as large as the cell allows, whose two ends are the ends of the lines beside it, of their thickness and paleness.
- a picture changes: boxes with round corners, and nothing else. Before and after at six sizes were looked at side by side.
- tests: one in `tests/fried-grid-polish.test.js`, at five sizes.
- gates run: see the pull request.

## 92. A stronger look without colours, for who asks (0.61.0)
- id: 92
- date: 2026-12-28
- friction evidence: the rat game, on 0.58.0, kept its own switch: with colours off, clouds and fences by day faded into the paper, the open mouth at night (its cue to swing) was a dull red, the grass grey and the stars dim. The figures it had gone by said "a little paler"; the frames said more. It tried five changes in a copy and liked them.
- change: `addons/fried-backing.js`: those five, each a setting: `away`, `stars`, `bright`, `vivid`, `pen`. Not new defaults, though they are better by the rat game's eye: the village and the taxi had said yes to the look as it is.
- why `bright` beside `least`: `least` goes by the strongest channel, which keeps a hue whole and lets a red pass that looks as dark as a dim grey. `bright` goes by luma, and a red as strong as it gets is let be there.
- not changed: with none set, compared with 0.58.0 on 5.4 million cells (three grounds, three values of `least`, flat colours and a shade for every cell, each `as`, colours guessed), and `cell` and `seen` on 648,000 colours: none differ. With all five set, compared with the rat game's own trial on 2.7 million cells as `"thing"`, `"area"` and `"far"`: none differ. No slower (70 x 60: 0.2 ms, `"far"` 0.5).
- checked: a head with an open mouth, a cloud, a fence, grass and stars, by day and night, drawn on a real canvas (Skia) with none and with all, and looked at.
- not checked: the rat game with this version, a real browser or phone.
- tests: 2 more in `tests/fried-backing.test.js`.
- gates run: see the pull request.

## 93. One panel for testing any game (0.62.0)
- id: 93
- date: 2026-12-28
- friction evidence: James, in his manager sim: "i suppose frieds testing sutie can be dev tools and settings, send that to fried channel so that it knows, many games would need the same tools". The taxi has a panel of its own with fineness, "Measure this phone" and parts on and off; the rat game keeps pictures a second and time a picture; the village has a speed of time and a number to start from.
- checked first: `fried-grid-ui` has the widgets, `fried-loop` counts the milliseconds, `fried-backing` is the colours switch, the graphics card draft times pictures by waiting for them. No loop could be slowed or stepped without the game's help, and nothing was shared.
- change 1, `addons/fried-panel.js`: a panel on a canvas of its own, in a `<dialog>`: `fried-grid-ui` puts its fields and its buttons for a screen reader in the dialog round a canvas, so what is typed there stops there and never steers the game.
- change 2, `addons/fried-loop.js`: `speed` and `once`. The updates keep their `dt`; the first idea, a longer `dt`, would have made the rules do something else at x4.
- why the game's own clock goes first: the village makes a spoken line last longer in steps at x3, so a speed put on from outside would test a game nobody plays.
- a try: the village and the slime both save by themselves, and asked for the same thing first: testing must not write over the player's own. A page closed in the middle was the hard part, and it needs no code: while the game holds, what is stored stays the player's.
- the state is a text from the moment it is copied: the village's world is one object that every step changes.
- two questions, two buttons: what a picture costs (back to back, until it is on the canvas) and whether a drive is smooth (the gaps, in real time). The taxi found the judder on a phone with the second, and the first would never have shown it.
- tried and changed: with the first try counted, whatever came first was the slowest (8.4 ms, then 6.5 with characters just as fine), because a browser was still learning the code: one run is thrown away now, and the first is timed again at the end. "put back" stood above the list and pushed every row down under the finger that had begun the try: it is beside copy and paste now, and no row is added. Taller while a number is typed, the panel had moved before the tap was read, and the tap opened another group.
- checked: used in a real browser (Chromium 158, headless, no graphics card) with touch at 280, 360 and 390 and a mouse at 1280, and looked at; a saved state of 67,000 characters pasted in at 280; a text cut off, changed and wrapped.
- the village tried it on a copy and found: shut with a try running, it left a game that saved nothing and said so nowhere (it asks now, and only an answer shuts it); three fingers that tremble by 1 to 3 px moved the map 4 to 26 px, because two of them are a pinch before the third lands (the first moves are held back, and the presses called off; when it is a pinch after all they are handed on one by one, since one large first step left the map 2 to 6 px to the side); on a wide screen it lay over the village's own panel (`side`); the hour of the light needed a switch beside its slider to say "its own" (`unset`); a sentence stood over three lines at 280 for six seconds.
- not checked: a real phone, Safari, Firefox, a phone's own keyboard and its Paste, a screen reader.
- left out: a recording of what was pressed; a strip of the last run over time, two laid over each other.
- tests: `tests/fried-panel.test.js` (27, all new).
- gates run: see the pull request.
- consumers migrated: none.

## 94. Depth for pictures seen from above (0.65.0)
- id: 94
- date: 2026-12-28
- friction evidence: James, looking at his painted village: "needs some depth, know what i mean, how can we systematically allow fried to have it too, cuase i dont think our lighting engine is fully developed".
- checked first: `fried-light` had heights, slopes, lamps, swept shadows and a light kept between pictures. It had no light without a place (the village's sun was a lamp far off, with a reach of 400 rows), nothing dark where things meet the ground, and nothing that carried its light onto cells with ink and a ground: `toneOf` bends bright light together, so half the sun gone was a sixth of the tone.
- change, all in `addons/fried-light.js`: `daylight` (one light for the map, kept), `paint` (the picture times the light), `dayAt`, `stands`, `movers`, `inset`, `lightAt`. No new module and nothing changed in `fried-backing`: a lit picture goes through `apply` both ways as any other does.
- the light is said against open level ground, which is 1 at noon. So a game's colours stay its own, and strength 0 is the flat picture.
- shadows: from each cell a walk toward the sun, the same steps for all cells, each taking in the two cells it passes between. A sweep down the sun's lines is cheaper, but its lines jump from cell to cell as the sun turns; here a shadow's edge slides. In a test an afternoon goes by in 120 steps and under 0.5% of the cells go to and fro.
- a cell leans only toward what is lower beside it. With the usual slope the ground in front of a wall leaned too, and shone.
- tried and changed: the first darkness at the ground (0.5) drew black outlines round everything; 0.3, less of it behind a thing than before it, and less in a shadow, or a wood had black holes. A dusk with a strong orange sun turned grass to olive: half as orange. The sun stood too high at noon to throw a shadow worth seeing. Its way over the picture passes above the middle after noon and not at noon, or the hour most games are played at has no lit side.
- after the village's own trial (its files village-trial/depth): its things are seen from above but drawn from the front, and one height a cell laid a tree's shadow all the way up beside it, as if it had been felled. `stands` puts a thing down where it stands, and the walk starts from there. Side by side it is plainly better, so the example says it; heights alone still work. Its other points: front walls were black at midday in its first version (here the walk starts behind the thing, and `upright` takes 40% of the sun off), shadows popped in at the edge (`inset`), people needed shadows of their own (`movers`). It ran the first version beside its own and missed a fire's light on a roof: a cell higher than a lamp gets nothing (`dz > 0.05`), which is right for a thing that lies where it is drawn. A cell that stands is asked by where it stands and which way it faces instead, and lamps throw their shadows from the ground. Cells that say nothing answer as before, to the last bit.
- kept light is checked against light worked out from nothing in 158,000 random scenes (heights up and down to infinity, feet, people, suns from everywhere, lamps). That found four slips, all in how far from a change it is worked out again.
- the village's second trial (39807a6, its files village-trial/depth-fried-2): the picture was at least as good as its own everywhere, but a view that slid close up took 47 ms on its machine against its own 2. Every cell of the sheet with its rim, 34,580, was worked out for a view of 4,508, and all of them anew at every step, since every height had moved. Two changes: only what is seen is worked out (the rim is heights and nothing else), and `slide(dx, dy)` moves what is kept along with the view. A map-sized lighting was the answer before; the village's valley has no edge.
- what makes a slid light exact: the shadow of a cell can only have altered if its way to the sun crosses an edge that came in or went out, so the edges are taken for changes as any other, as tall as the tallest thing. With a rim as wide as the longest shadow that reaches a few columns of the view at most.
- a lamp that the sheet's edge cuts off is worked out again at each step, but only the rays that come through the view. Those rays go to the rim of the lamp's own reach now, not to the edge of the sheet: that had sent other rays at each step, and 0.35 cells in 100 flickered with the fire in the middle of the view. Now none do. What stands beyond the rim, between a fire and the view, is still not known.
- found on the way: who walked was laid on the ground by scanning the whole sheet; it is a few cells now. A height that went from not a number to 0 was no change to the light but one to the ground under a thing (3 scenes in 70,000).
- ms a picture before and after, 98 x 46 seen, close up (Node 22, Xeon): sliding by day 23 to 27 and 1.0 to 1.2, by night 24 to 29 and 1.3 to 1.6, the sun a step on 4.7 and 0.9, six people walking 2.4 and 0.9, by night with a fire 3.4 and 1.2, a fire that flickers 1.8 and 0.6. As large as life: sliding 7.4 and 0.5.
- compared: slid and kept against worked out from nothing in 250,000 random scenes, every number of what is seen the same; against 39807a6 in 67,000, the same; and `relight`, `normals` and `point` of a game that uses none of this against main in 237,000, the same.
- from the village's trial of 11d74d2: when the view slides, a game has to paint only the new edge itself too. Painting its own sheet afresh cost the village 11 to 13 ms a picture close up, more than the light.
- decided against: a second height for the air under a treetop. With `stands` the shadow starts at the trunk, and that was what looked wrong.
- the taxi has real shapes with sides of their own, and its road is seen from behind the car: it gains nothing from this.
- what it costs, 100 x 90 characters: people walking 0.5 ms, at night with four lamps 1.0, a sun that moves at every picture 3 to 4 (Node 22, Xeon). Nothing is made for it until it is first asked for.
- checked: the example's grids drawn at 280, 360, 390 and 1280 wide and looked at, flat and deep, at morning, noon, dusk and night, in colours and in ink alone; heights three times as large.
- not checked: a real browser or phone, Safari, Firefox; no game has it yet.
- tests: `tests/fried-light-day.test.js` (35, all new).
- gates run: see the pull request.
- consumers migrated: none.

## 95. Five wishes from two games on fried-body (0.63.0)
- id: 95 (94 is left for the depth draft)
- date: 2026-12-28
- friction evidence: Spellcraft and the slime, both on 0.61.0. Spellcraft: its page steps only while something moves, and a held stone moved in between flung everything near it; it got round that by writing `endX`, `endY`, which are inside numbers. Its kicks once a picture made a heap tremble, and a stone had to pass over a cloth. The slime holds its picture at the flattest moment and had to look for it itself.
- shown first: a hand moved 1.35 m between two steps beside eight stones sends the nearest off at 250 m/s, one added at 0, 0 and moved after at 65. Nothing in the sums is wrong: a held body came from where it was after the last step, so that is the way it has flown.
- change, `addons/fried-body.js`: `place(body, x, y, angle)`. Tried in thought and left: a held body that never hits hard (a paddle has to), and a limit on how fast it may be carried (a number to tune, and results would change).
- `meetAll(each, may)`: asked only of pairs that are near each other both ways, so forty on a desk ask little. A mask of bits as other engines have it was left out: a function says the same and more.
- `flattest`: the way it is struck is kept with the blow, and it is said in the step in which it stops giving way that way. At a landing of the slime 10 steps after the touch, 5 pictures, as it measured. What only lies on something is no blow.
- `foot(body, alpha)`, the slime's next one: it is flattest when it is 0.3 m up again, so the pancake hangs in the air, and the slime held its foot down by itself. First tried as `flattest` and three lines in a game's own drawing. That does for a soft one on level ground, but a stiff one, which never says `flattest`, lay on the ground for a whole bounce (0.7 s), one that sways at 0.5 a second for half a second. So it is a call: it knows whether there is a blow to wait for, waits 0.15 s at most, holds by as much as the body is `soft`, goes along a slope, and stands on a box too. It reads and changes nothing the rules read. Drawn both ways and looked at. The slime then took it in place of its own hold (48 landings, never under the ground), and asked that a `dent` end the wait too: sent off again by hand right after a landing, the foot trailed 0.8 m; now 0.4, about as after a `shove`.
- the trembling heap: 20 round things pulled to one point, seen from above, move at 0.005 m/s with the pull in `forceX` and `forceY`, 0.028 with it given as one kick every second step, 0.063 every fourth. A kick is a blow, and a blow bounces. Nothing to mend; the docs say so.
- results as before: 270,000 steps with 5,500 meetings and every earlier call, the same to the last bit as 0.61.0.
- tried: Spellcraft and the slime each ran a copy with the draft and want it in; the last touch, `dent`, came after. Spellcraft found that a heap settles otherwise by `meetAll` than by its own loop, as the pairs are taken left to right; the docs say so.
- not checked: a real phone, Safari, Firefox, and the two games with the last touch.
- tests: 5 more in `tests/fried-body.test.js` (35).

## 96. Warm ground that never cooled (0.64.0)
- id: 96
- date: 2026-12-28
- friction evidence: Spellcraft, on 0.61.0: a page that writes 0.5 into `hot` and rests while `calm` is true keeps that warmth for ever.
- reproduced first: a test that failed with 0 steps. It was worse than told: what a fire that had gone out left warm was kept too, so the next one ran through it sooner; and 0.61.0 had a test that said this was right.
- change: `addons/fried-elements.js`: `calm` is false while any `hot` is over 0. It needs no flag for `warm` any more, and says what it promises: a step would change nothing. The other way, to tell a page's warmth from a flame's leavings, would have kept the second fault.
- a game notices: after a fire has gone out `calm` turns true up to 4 seconds later (a quarter cools a second).
- not changed: compared with 0.61.0 over 4.1 million values (40 worlds: burn, wet, fuel, light, characters, colours; 20 fires), all but `calm` itself: none differ. `calm` takes 9 microseconds at 45 x 46 where it took 13.
- tests: one more in `tests/fried-elements.test.js`, and one of 0.61.0's says the opposite now.
- gates run: see the pull request.

## 97. Heat that goes by distance alone (0.64.0)
- id: 97
- date: 2026-12-28
- friction evidence: Spellcraft: at its `ragged` of 0.9 some bit of straw near a stone is alight in 0.9 s however weak its flow is, so the flow can't be the player's to set.
- so: `ragged` gives each character 0.19 to 1.81 times its time, and near a stone of three rows there is always one of 0.2.
- change: `warm(..., { even: true })` leaves `ragged` out, for this warmth only; flames still run raggedly from there. Off unless asked.
- tests: one more in `tests/fried-elements.test.js`.

## 98. Hills with no lines inside, and fuller ground (0.64.0)
- id: 98
- date: 2026-12-28
- friction evidence: the rat game, on 0.61.0 with its five settings: by day it still needed three rows of characters of its own (ground, things at night, hills), and had to read its hills as a `"thing"`, because `"far"` drew a dark line wherever two shades of one hill met. The slime, apart from it: wide ground on light paper is paler than its own.
- change: `addons/fried-backing.js`: `whole`, the wish as told, and for an `"area"` as well, where the same lines run between two rows of grass or tiles; `full`, those rows in one setting, near to the rat game's.
- not new defaults: the taxi and the village said yes to the look as it is.
- after the two games had tried it (they said yes, by scene), `full` changed: a `"far"` sheet at night has a row of its own as well. The one the rat game sent helped, but jumps from `:` to `x`, and a tower's wall came out with loose crosses in it; a row in smaller steps gives an even wall, lit windows and a volcano that is one hill. Drawn on the slime's own towers, pillars and volcano, made with its own shapes. On paper ground has a fourth blank, so a cream wall stays bare and its pattern shows, and reaches its `o` sooner. Dropped: a heavier row for hills by day. It made mushrooms speckled with two characters and a volcano darker than either game's own.
- found by looking, not by figures: the first `full` had a field at night quite bare, since its row begins with blanks; on a dark ground it now gets at least its thinnest character.
- not changed: with neither set, compared with 0.61.0 on 5.4 million cells (three grounds, three values of `least`, flat colours and a shade for every cell, each `as`, colours guessed), and with the five set on 2.7 million more: none differ. No slower with both (70 x 60: 0.2 ms).
- checked: a hill, a house with a tiled roof, a tower in stripes, clouds, grass, sand, water, a tiled floor and a round face, on two papers and at night, drawn on a real canvas (Skia) beside 0.61.0 and beside the way the rat game reads its own today, and looked at.
- the rat game, the slime and Spellcraft tried the first version on copies and said yes. Not checked: the games with the rows as they are now, a real browser or phone.
- tests: 2 more in `tests/fried-backing.test.js`.
- gates run: see the pull request.

## 99. A wind that gets fuller, not higher (0.67.0)
- id: 99
- date: 2026-12-29
- friction evidence: James, of the wind in Bat That Slime, passed on by its session: "The wind is too high pitched, check fried for other sounds." fried had none, so the game took a looped noise at 900 Hz and turned its pitch from 0.7 to 2.2 with the speed.
- measured: rebuilt from those numbers, half of that wind lies over 1,300 Hz at a tenth of the speed and over 3,100 at full speed. One narrow band that slides up is heard as a tone.
- change: `soundWind` in `addons/fried-sound.js`, on top of `sound.voice`. No other line of it is touched, since the engines' draft (pull request 39) has changed the voices.
- why three noises let through from below and nothing that lets a band through: such a filter has no peak, so there's nothing that can whistle, whatever the speed. Their places stay, only their shares move.
- from sources: at a microphone in wind the noise is level to about 300 Hz, falls 26 dB an octave above, and gains 12 dB for each doubling of the speed; under motorcycle helmets 15.5 dB were measured. Here a doubling gives 8 to 10: with all of it a game has no wind at half its speed. Choice, not measurement (`rise`).
- why the noise is its own and not the device's: `sound.voice`'s noise is three seconds long, and low noise lets an ear hear that it comes round. These are 5, 6 and 7 seconds and share no measure.
- why a lull is a lower speed and not a lower volume: then loudness and fullness go together, as they do when the speed itself changes.
- how deep it starts, changed on 29 Dec: James, asked whether this wind, the hit stop and the hits may go in: "Deeper is better", read as being about the wind. `tone` was 1 and is 0.8. At full speed half of it now lies under 339 Hz
  (398 before; the slime's own has 328). Over 450 Hz, which is what a small phone's loudspeaker has of it, it's 2 dB quieter at full speed, as loud as the slime's own there. 0.7 would lose 4 dB and 0.6 6, at low speeds more: that's why it stops at 0.8.
- cost: 12 ms of a cloud core for each second of sound in the test's device, 5 for the old wind; 0.6 MB for the noise, made once when the first wind is.
- heard: by the owner, on its page, first the lighter one, then this; asked whether it sounds right and may go in, he said yes. Not checked: what a real phone makes of it, in figures; the game with it.
- change 2, `drift`: the slime's session found that a loop's `flutter` rattles in a wind: it takes a new level in hard steps (every sixth `frame`: 10 a second as it comes, 20 in the slime, which asks for 120 of them). For a fire that's what crackling is, so the roar stays, and who wants gusts says how slowly.
- not changed: all of `SOUNDS` and the page's old wind, three seeds each, compared with 0.65.0: the same to the last sample.
- tests: 12 more in `tests/fried-sound.test.js`, most by rendering it (`tests/helpers/offline-audio.js`, which the engines' draft has as well, the same file).
- gates run: see the pull request.
- consumers migrated: none. The slime's session made a wind of its own meanwhile: a loop at 320 Hz with a quarter more pitch at full speed. It's on the preview page beside this one.

## 100. Blows by plain numbers (0.68.0)
- id: 100
- date: 2026-12-29
- friction evidence: James, of the bats in Bat That Slime, passed on by its session: "also also, hitstop and slowmo built and from fried to give the bats more oompf". Its sounds are one recipe for each thing, as loud and as deep whatever hits.
- change 1: `addons/fried-foley.js`. A module of its own, as it only picks among recipes: nothing in `fried-sound` has to know what a thud is.
- why by weight and speed: those a game has. A name for each strength is a list the game would have to keep.
- why five thuds made beforehand and not one worked out at each blow: a second of samples takes some milliseconds, on the very picture of the blow. Between two weights the nearer one is bent, by a sixth at most.
- why square waves in a deep thud: a telephone's loudspeaker has nothing under some 300 Hz, and an ear makes up the low note from what lies above it. The heavy thud has 5 dB more over 450 Hz than the slime's own.
- change 2: `sound.hush` and `over`. Measured first: over a full wind a heavy blow stood only 2 dB over the moment before it, since each sound gets a part of what is free and the wind had taken most. With the hush the wind drops 12 dB for 0.07 seconds, and the blow then stands 5 dB over it and 14 over the moment before (18 while the swing was hushed like the rest). Measured again over the deeper wind it starts with since entry 99's change: still 14, and 2 without the hush.
- why said beforehand (`wait`): a hush before a blow that nobody told of could only make the blow late. A game that swings knows when it will hit. Without `wait` the blow comes at once.
- change 3: what comes after a hit. `splash` by size, `roll` by speed and ground, `combo` by step, and `sound.set({ dull })` for all at once.
- why a ground is two numbers: a list of grounds is never long enough. The names are examples of the two.
- why knocks in a loop that is played faster: ground that goes by faster is just that, and one loop costs less than a sound for each bump, forty a second.
- why five notes to an octave: no two of them rub, so a step may still ring under the next. x1 to x32 is then exactly an octave, ending on the D that a perfect blow rings with.
- why one filter behind everything for under water, and not a `dull` for each sound: what already sounds goes under too. It isn't there until it's asked for, so nothing changes for a game that has no water.
- found by the slime's trial, of all three drafts in one copy: its swing lasts 0.092 seconds, a heavy bat's sound takes 0.148 to get to its loudest, so it passed after its blow. Now what is said
  too late begins in its middle (`from`). And the hush took the loudest part of every swing with it, 7 dB of it, the long ones too. So it is never more than a third of `wait`, and half of a swing goes past it (`through`).
- fits the hit stop of draft 61: `still` keeps the quiet while the game stands, `foley.time` takes `loop.pace`. The page calls `loop.impact` where the loop has it.
- not changed: without a hush every sound that was there is the same to the last sample.
- not checked: how any of it sounds; a real browser or phone. (The slime ran with it in a copy, without a fault.) Whether its ranks double (x1, x2, x4 ... x32) is taken from the words "x1 to x32". All strengths, lengths and shares are choices.
- tests: `tests/fried-foley.test.js`, and one in `tests/fried-sound.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 101. A blow that is felt (0.69.0)
- id: 101 (99 and 100 are left to the wind and the hit sounds)
- date: 2026-12-29
- friction evidence: James, in the slime game: "also also, hitstop and slowmo built and from fried to give the bats more oompf". `examples/body` had a hold of its own that counted updates down; nothing slowed, and its dust went on by itself.
- checked first: `loop.speed` can stand still, but a game that sets it to 0 and back by hand does so at the next picture, up to 33 ms late and by another amount at each number of pictures a second, and takes away what a pause or the panel has set there.
- change: `addons/fried-loop.js`: `impact`, `now`, `pace`, `IMPACTS`. In the loop and not beside it, since only the loop knows how much of a picture's time was left when the blow fell.
- how it stays the same at any number of pictures a second: how much of the game's time has passed so many seconds after the blow is one formula and not a sum over pictures, and the blow is dated back to where in the frame its update fell due. The same to 0.000001 s at 30, 60, 72, 90, 120, 144 and 240, also with five blows on top of each other.
- the picture that stands: with the next update a whole step away `alpha` is 0, which draws the moment before the blow: the bat half a metre from the ball, for 0.15 s. So the next update is made all but due: `alpha` is 1, and it comes as soon as time goes on.
- which of two wins: no strength to give. What each still has to hold back is compared, so nothing is ever cut short and a stronger one always gets through.
- `speed` plays the blow as well: a pause in the middle of one keeps the rest of it, and slowed on the panel all of it can be looked at.
- less motion: nothing stands still. It could be argued that a stop is less motion; but shake and flash hang on it, and one answer for all of them is easier to keep to.
- not changed: a loop without a blow compared with 0.65.0 over 300 loops with stalls, clocks that go back, updates that throw or stop it and changes of speed (1.1 million values): none differ.
- checked: `examples/impact` in a real browser (Chromium 158, headless) by touch at 280, 360 and 390 and by mouse at 1280, and looked at; a press while it stood still; asked for less motion.
- not checked: a real phone, Safari, Firefox, how it feels to a hand, and the slime with it.
- tests: 7 more in `tests/fried-loop.test.js`, one in `tests/fried-panel.test.js`, and a consumer in `tests/types/probe.ts`.

## 102. A scene drawn by the graphics card (0.66.0)
- id: 102
- date: 2026-12-28
- friction evidence: James, of the taxi with its background colours on: "AWESOME! now, im on desktop, can we cater for desktop little more and have the farther parts be settingsable where it can be finer as to where it feels 3d and not painted? i wanna push this engine as far as it can go." Finer characters cost by the character: at 2560 x 1440 in 4 x 8 pixels a picture took 41 ms on the server (26 the scene, 15 the painting), and 63 in 3 x 6.
- change, `addons/fried-card.js`: the three steps of today's way on the card. Triangles onto a picture with a point for each character; each point lit, given its character, ink, ground and lines by `fried-mesh`'s, `fried-look`'s and `fried-backing`'s own sums; the characters painted with `fried-grid`'s own glyphs, bands and rounding.
- not a flag in `fried-mesh`: `pick` is JavaScript and can't run there. What the taxi's says is in `rules`, as numbers, and what is left a game writes in the card's language. A canvas is 2D or the card's for good, so a game has one for each.
- measured on James's desktop (GTX 1660 Ti, his browser, 1095 x 784, colours on), the first version, ms a picture, today and card: 6 x 12 9.1 and 0.5; 4 x 8 12 and 0.9; 3 x 6 17 and 0.5.
- what the taxi reads back from a picture (the taxi's own session wrote the list): depth at a few points, for words, smoke, dashes, trails. Asking a card holds the page up until it is done, so the question goes to the card with the character (`over`, `at`), and what a game has to know by itself comes back later (`ask`, `last`, `hides`).
- the taxi lifted its own characters out of the finished picture by id, which can't be done here: `layer` draws those models by themselves, hidden by the scene. `fried-mesh` got the same (`before`), so a game keeps one way of doing it.
- the blur went onto the card too. Smeared by a 2D canvas on top, all that lies on the card's one canvas would smear, words and car included.
- the character is chosen in two places now, which is what this costs. `tests/helpers/card-compare.mjs` draws 36 scenes both ways and compares every pixel, on Mesa's software card through an addon built on the spot (`tests/helpers/gl/`): 99.85% to 100% of the characters are the same, 98.2% for a woodcut in an ink of its own (the rest one step of colour off). The test skips itself where there is no gcc, Xvfb or Mesa.
- found on the way: a keep of 0.55 handed on as 0.45 changed one character in twenty and looked right to the eye. The comparison found it at once.
- 29 Dec, eight faults found by the taxi, which had it running on its page. All eight were real, each with a test that failed first. The worst: `ramp.flat` is true for every list, since lists have a method of that name, so all surfaces took their characters from their grain and not from the light. The comparison had missed it because its own "today" asked the same wrong way: one character in four was wrong in both. It asks for `true` now, as do the two road examples, whose walls and cars show their light again.
- the other seven: one key for ramp, id, lamp and colour was more than a number holds exactly from id 255 on (nearly equal colours mixed); a model rewritten where it stood stayed as it was (a few of its corners are looked at now, `mesh.stamp` for a single one); a ramp was known by which list it was, not by what is in it; `more` brightened the ground of small characters too, a seam; a game's own pictures had no way in but the raw card (`rules.own` takes `{ width, height, data }` now, `put` sends a part: the same plain picture that maps on models are to use); no smear for a layer, no breath for what shines; small characters took the scene's lines.
- the taxi tried it with those mended and all its workarounds came out. The look at corners cost it: from 1.9 to 2.9 ms a picture of the processor's time with 460 models. A mesh with a `stamp` goes by that alone now: 460 models 0.17 ms with the look, 0.04 stamped (Node, everything else of a picture left out), as it was before the look.
- looking for a street lamp's dot in the taxi that was another one after a switch (it was the taxi's own), this turned up: a model that only got another colour was sent with the picture until it had stood still for up to 16 pictures, and was drawn after all that is kept; of two faces in one plane the first drawn shows, so another one did. Now it is written anew where it lies, in the same picture, and only one that changes in every picture goes over with it
- what goes over with each picture was given as much room on the card as the most that ever went over at once, and that is a game's first picture, with everything in it: 6.4 MB twice a picture where 0.5 was needed, 1.2 ms a picture of the processor's time in a scene like the taxi's (Mesa's software card), 0.1 now
- the taxi's 460 models were 2,400 with `fried-far`'s plainer copies, and those had no `stamp`, so 1,660 were looked at in every picture. A copy of a stamped mesh gets a stamp of its own now (`addons/fried-far.js`)
- measured again on James's desktop after the fixes, the example in his browser at 1095 x 784, ms a picture, today and card: 6 x 12 15 and 0.9; 4 x 8 14 and 0.7; 3 x 6 21 and 0.8. It runs on the taxi's page too.
- not checked: what a layer, words, blur and asking back cost on a real card, each by itself; another desktop than his; Safari, Firefox.
- tests: `tests/fried-card.test.js` (16), one more in `tests/fried-far.test.js`, three more in `tests/fried-mesh.test.js`, one line in `tests/fried-look.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 110. A menu that makes way (0.70.0)
- id: 110
- date: 2026-12-29
- friction evidence: James, in the taxi's channel: "time of day picker in fried tools and here to slect time of day which fades menu so you can see outside". A panel along the bottom of a phone hides the road that its sliders change.
- change: `addons/fried-panel.js`: `hour`, one number from 0 to 24, and `smooth`, a place for how things move; on any slider `look`, `stops`, `tint`. Two small addons that it uses and a game can use alone: `addons/fried-peek.js` (the fading) and `addons/fried-day.js` (the hour's words, clock, colours).
- a mask, not `opacity`: what stays stays inside the menu, so nothing is moved or drawn twice, and the menu still gets every press while it can't be seen. All of it goes, since a dark menu left at a tenth would dim the very light that is being chosen.
- it begins when the slider moves, not when it is touched: a finger that starts on a slider may be pulling the list. A tap or a key shows the scene for 0.9 seconds.
- in four steps, 8-bit; one with reduced motion; smoothly where `smooth` is at 1.
- the hour glides: a slider in quarters of an hour moves the light in jumps, right at 8-bit. `createDay` in `fried-day` goes there evenly when the game's `smooth` is above 0. Neither file imports the setting: anything with a `value` will do, so this and that one can go in in either order.
- a new light only when there is one: `update` says so, and it asks for no more pictures a second than the setting.
- not changed: a panel with neither `hour` nor `smooth` nor a slider marked `look` has the same rows as in 0.65.0. The far road and all else that draws it keep their light (`scene.light` has the numbers it had).
- checked: Chromium at 280, 360 and 390 wide by touch and 1280 by mouse and arrow key: dragged, let go, tapped, put back, reduced motion, the player's menu; looked at. With the draft of `fried-smooth` in one copy as well. Not checked: a real phone, Safari, Firefox; the taxi with it.
- tests: `tests/fried-peek.test.js` (6), 2 more in `tests/fried-panel.test.js`.
- gates run: see the pull request.

## 121. A card that is taken away for a moment (0.71.0)
- id: 121 (103 to 120 are drafts beside it)
- date: 2027-01-02
- friction evidence: James, in his notes, of the taxi: "Swapping to GPU got message Graphics card gave up." The taxi says that one sentence for three different things, and why it was stood in the console alone.
- looked for it in the files the taxi carries, on Mesa's software card with a browser's rules laid on top (pictures a step, numbers, corners past the end of a buffer, things used after they were thrown away, an error asked for after each call): eight mixes of shadows, wet roads and maps, each with a switch from the processor, and 100 changes at random on the road. None failed. What can't be run here is the compiler for Direct3D, which a browser on Windows hands the card's steps to.
- found on the way: a browser can take a card away in the middle of a picture and says so only after it. Until then `fenceSync` gives null, and asking about null throws; the page took that for the end. Made up in a test (`fried-card: a card that goes away in the middle of a picture`), at the first step, at the last and while it draws: the old file throws in the picture after it, this one misses pictures until the card is back. Whether that is what James met isn't known.
- change, `addons/fried-card.js`: every picture goes through `one`, which asks first whether the card is there, takes what breaks off while it is going for a picture missed, and puts the card's settings back in order after one that broke off. `card.trouble` and what is thrown say why, in a sentence and in lines to copy.
- asked again after a new step or another size (`getError`): a refusal there left the page dark and nobody was told. Not at every picture, because asking holds the page up.
- a step refused without a word of why is a card that is going, so the next picture tries it again; with a word of why it is thrown at once.
- not changed: the pictures, the steps themselves and how often the card is asked in a game that runs.
- not checked: a real card that is taken away; Windows; Safari, Firefox.
- tests: two more in `tests/fried-card.test.js`, and more in the one on mistakes in a game's own lines.
- gates run: see the pull request.
- consumers migrated: `examples/graphics-card`.

## 112. Maps on models (0.72.0)
- id: 112 (103 to 120 are drafts beside it)
- date: 2026-12-29
- friction evidence: James, in the taxi's channel: "fried addition: able to stick normal maps, light maps and rough maps etc on top of the fried models very easily, fried allows this and thus one can find maps and make the game look like they want it to look like fairly easily. still fried, still ai first, jsut additionally."
- checked first: `fried-mesh` gives every triangle one colour and one brightness, and hands `pick` nothing that says where on it a character lies. A game that wants bricks has to work that out for itself, for each character.
- change, `addons/fried-maps.js`: `createMaps`. `fried-mesh` asks it for the spot of one character, on models that have maps, and knows nothing else of it; the file isn't imported there.
- laid along the axes, since an STL file has no coordinates and most of fried's models are made in code. `rest` for what moves: the first idea, coordinates kept with each model, had to be carried through every place that puts a model somewhere; the unmoved mesh is there already.
- what a map has to do at this size: change the character and not only its colour. So the light and dark in the colour picture count as light; the bumps are given back what averaging takes (1.7 times), and a slope sees less of the world than a top does, or a wall lit from the front was flat with its normal map alone.
- the four pictures lie woven together, so one look-up finds all that is known of a spot; powers by squaring. The first version took 37 ms for 34,000 characters where no maps take 8 (the picture sent to James), this one 14.
- averaged down: colours by their squares, directions as arrows, whose lost length turns into roughness. A wall 60 off, walked past: 2% of its characters change a picture, 40% without.
- not changed: with no maps in the scene, compared with 0.65.0 on 1.3 million characters (a street, four looks, colours behind on and off, with and without a lamp and a sun of its own): none differ, and it takes as long.
- `steps`: how finely light is stepped, 10 shades where there are maps, 0 for smooth, so that the setting from 8-bit to smooth has something to turn. `maps.out` has a place for how much of the sun and of each lamp reaches a spot: shadows, when they come, need no other way in.
- left out on purpose: shadows, reflections, volumetric light (each its own module, later); the pattern blended where two axes meet on a round thing (three look-ups for one); textures from GLB files. The graphics card's part comes on top of its own draft.
- not checked: a real browser or phone; a real downloaded set (its names were, from the sites' own lists, and pictures made in code); Safari, Firefox, Windows.
- tests: `tests/fried-maps.test.js` (17).
- gates run: see the pull request.
- consumers migrated: none.

## 104. Maps on the graphics card (0.73.0)
- id: 104
- date: 2026-12-29
- friction evidence: the taxi, for which James asked for maps, draws on the card (102), and 103 knew only today's way. James: "remember: modularity and performance."
- change: `fried-card` draws a model's `maps`. The sums in the card's language stand in `fried-maps.js` beside the same sums in JavaScript, and `fried-card` takes them from the maps object it is given: neither file imports the other, and a page without maps ships none of it.
- a longer step only where it is needed: the step that lights characters is made a second time with maps in it when the first model with maps comes. Left in one step behind a switch, every scene would pay for it. Without maps, timed against 102 on Mesa's software card: the same.
- the pictures lie on one list of sheets, three to a set, a smaller set beginning at a smaller size of it. One texture for each picture would have been simpler and runs out: a card promises sixteen at a time, and a street has more kinds of wall than that.
- how pictures lie on a triangle is worked out in the card from its facing where they are laid along the axes, so nothing more goes over for most models. What moves or has coordinates of its own sends eight numbers a triangle.
- compared both ways, ten scenes with maps (every kind of map, sets of 32 to 128, one twice as wide as high, by the axes, by coordinates, by `rest`, lamps, small characters by 2 and 3, a game's rules, paper, a layer): 97.7% to 99.3% of the characters the same to the bit, at least 99.75% the same or one step of a colour off. Lower than without maps, since many more colours lie near the border of two steps.
- measured, `examples/maps`, 1280 x 800 in 4 x 8, without and with maps: today 8.8 and 17.7 ms, Mesa's software card 7.5 and 9.2. The page's TIME BOTH gives the figures of the screen it is on.
- not checked: a real card or browser with maps on it; Windows, Safari, Firefox.
- tests: two more in `tests/fried-card.test.js`, one in `tests/fried-maps.test.js`, ten scenes in `tests/helpers/card-compare.mjs`.
- gates run: see the pull request.
- consumers migrated: none.

## 105. Shadows that models throw (0.74.0)
- id: 105
- date: 2026-12-29
- friction evidence: James: "remember: modularity and performance. also remember shadow engine or lighting engine and all the other stuff." Nothing in `fried-mesh` stood in anything's light; `fried-light` throws shadows on maps seen from above, `fried-march` in scenes of formulas.
- change, `addons/fried-shadows.js`: `createShadows`. `fried-mesh` asks it once a picture which light gets to which character, `fried-card` takes its lines in the card's language, and neither imports it.
- how, and why not the usual way: a picture of depth as the light sees it needs a size, and with it come blocks that crawl, stripes, and gaps at the foot of things, each with a number to turn that is wrong somewhere else. A picture here has some ten to fifty thousand characters. That is few enough to ask the triangles themselves, one line from each character to each light.
- today's way: the spots are sorted into bins as the light sees them (narrow ones near the eye, where most spots are; for a lamp six pictures, as on a die), and a triangle asks only in the bins it could cover. On the card: the wedge behind each triangle is drawn onto the picture of faces, and each character in it asks the same question. The two came out the same at the first try and in all twelve scenes compared.
- soft edges: more lines to a light with a width, always to the same places on it. Scattering them anew for each character would need fewer, and swarms.
- which lamps: `shadows: true` on a light, as `fried-march` has it.
- measured, today's way: about 1.6 ms for the sun at 11,700 characters in the example (1,300 triangles), 2.6 in a road of 13,000; a lamp about 2; four lines about four times that. First tries that didn't help: finer bins for lamps.
- checked: every character of three scenes against every triangle asked one by one, 0.1% may differ and none did in the sun; half an hour of sun in 60 steps, at 12, 6, 4 and 3 pixels a character: 0.02% at most changed more than twice; without shadows 1.3 million characters the same as in 0.65.0, in the same time.
- costs: on the card 24 corners for each triangle and line. Mesa's software card takes ten times as long with them in the road; what a real one takes isn't known yet, the example's TIME BOTH says it.
- a game's own `pick` on the card is told the sun's share of a spot (`sunned`): the taxi read it out of the shadows' own text, since its wet roads change the light. Nothing more is worked out for it.
- not checked: a real card or browser; Windows, Safari, Firefox; the taxi's scene.
- tests: `tests/fried-shadows.test.js` (8), one more in `tests/fried-card.test.js`, fourteen scenes in `tests/helpers/card-compare.mjs`.
- gates run: see the pull request.
- consumers migrated: none.

## 106. Reflections: wet ground, water, windows, polished things (0.75.0)
- id: 106
- date: 2026-12-29
- friction evidence: James, on maps for models: "its the next big step, then reflections, volumetric lighting and other post processing to bring this into somehting it can be, but doent always have to be."
- change, `addons/fried-reflections.js`: `createReflections`. `fried-mesh` hands it each character that a wet or smooth model shows, `fried-card` takes its lines in the card's language, and neither imports it. `fried-maps` now says how smooth a spot is and which way it faces.
- three ways weighed. The picture itself, looked up along the reflected line: cheapest, but what isn't in the picture isn't there, and in a puddle that is most of a house; it comes and goes as one looks up. Only the sky and the lamps: cheap and steady, and no house at all. A view from behind the mirror: one more drawing of the models, exact for flat things and steady while the eye moves. The third, with the second wherever it has nothing to say, and as the cheap way for phones.
- what isn't flat looks into the same view: from its spot along its own reflected line to about where the view has something, twice. That gave hills, car bodies and a steel ball for the price of the ground.
- the first picture was a true mirror and didn't read as wet: a puddle was as bright as the wall in it. What says "wet" is what a mirror doesn't do: darker, paler, weak where one looks down and strong far off, a rim, rows shifted by whole characters, and at night long broken streaks under the lamps, which come from the lamps and not from the view.
- the tone of a reflected character goes in steps, its colour doesn't: with both in steps characters jumped to and fro between two of them while one walked.
- measured, today's way at 11,700 characters: the street 4.5 ms without, 9.3 in the rain without a mirror, 13 with three; a hilly road of 36,000 triangles 3.1, 7.0, 11.
- checked: a mirror against the same model made upside down, each character; both ways in ten scenes, 99.7% or more about the same; walking in the rain fewer than 1 character in 1,000 jumps there and back from one picture to the next; without reflections 1.4 million characters the same as before, in the same time.
- costs: on Mesa's software card, 11,700 characters: 7.5 ms without, 17 with three mirrors, 21 with shadows, 33 with both. What a real card takes isn't known yet, the example's TIME BOTH says it.
- from the taxi's first wet drive: sixteen `glows` picked anew in every picture make streaks pop, so the docs say how to fade them. That stays the game's: only it knows its lamps and its reach.
- not checked: a real card, browser or phone; Windows, Safari, Firefox; the taxi's scene.
- tests: `tests/fried-reflections.test.js` (9), one more in `tests/fried-card.test.js`, ten scenes in `tests/helpers/card-compare.mjs`.
- gates run: see the pull request.
- consumers migrated: none.

## 127. The same picture from shorter steps for the card (0.76.0)
- date: 2027-01-02
- friction evidence: James, of the taxi: "Swapping to GPU got message Graphics card gave up", and then asked for research on "optimized ways of browser performance" and that fried follows it.
- read: a browser on Windows turns each step into Direct3D's own instructions with a compiler that writes a part out at every place that calls it and writes loops of a known length out too. Others measured its time growing with the square of the length (0.1 s at 158 lines, 5.3 s at 4,171, 64 s at 9,671), early ways out making it far worse, and steps that draw on two pictures being made a second time at the first draw. A browser takes the card away when its own process stands still for about 10 s.
- measured, every call written out: the light on the scene was 2,589 operations with nothing on and 4,211 with shadows, wet roads and maps, and the game's own `pick` was in it twice, a tone's colour six times.
- change, `addons/fried-card.js`: `pick`, the lines along edges, the ground behind a character and its brightness each stand once in the step; a tone's colour twice; the four looks around one become a loop to a number the step is given, so that it isn't written out; one way out of each part; the kind of look is written into the step; a character is two whole numbers in one picture (`RG32UI`) in place of four bytes in each of two.
- result: 1,527 operations with nothing on (41% fewer), 3,149 with everything (25% fewer), 16 early ways out in place of 58. First two pictures of `examples/reflections` on Mesa with its own store of steps off, middle of five: 743 to 463 ms dry, 859 to 573 ms with shadows, 1,433 to 1,123 ms wet with both. A picture after that: the same or 2% sooner.
- the same picture: 71 pictures of `card-compare.mjs` byte for byte.
- not checked: Windows, where the time is lost. The card test page times both there.
- tests: one more in `tests/fried-card.test.js`.
- gates run: see the pull request.
- consumers migrated: none needed.

## 109. A figure seen from the side, made round (0.77.0)
- id: 109
- date: 2026-12-29
- friction evidence: James, in the rat game's channel: "needs fried depth too for slime to properly show it", and of Bat That Ori: "make sure frieds physics and depth and next udpates go with it". That game tried `fried-light` 0.65.0 on its round cat and wrote what it lacks (bat-engine/for-fried/light-from-the-side.md), and made a light.js of its own meanwhile.
- checked first, each of its points: a sprite has no heights, true. `normals()` takes the air beside an outline for a cliff: on a disc of 191 characters 21 come out steeper than 70 degrees, on a robin 22 to 26 of 320; here none. `point()` gives 0.35 of itself to a side turned right away, true, and `daylight()` leans only toward lower cells, so a ball has a lit rim and a flat middle, true.
- change: a module of its own, `addons/fried-relief.js` (17 KB, half of it words), and not four options in `fried-light` (74 KB): a game seen from the side needs none of the sweeps, the day or the kept lamps, and a sprite none of the sheets. It imports nothing. `fried-light` gets one thing, `front` in `sceneLight`, since a sun belongs to all of a game: a map's sun always comes from the picture's upper half, which from the side is from behind.
- the outline blown up is the game's idea, and a good one: a skin over a hoop has u = r^2 - d^2 over a circle, whose root is a ball. Its figures fitted one size (26 sweeps, 1.78 too far each time); how far to overshoot and how often follow from the size now, and any shape of character will do. On a disc the normals are 2 to 7 degrees off a ball's in the mean.
- words: `steps`, `sun`, `ambient`, `col`, `dir` as `fried-mesh` and `fried-maps` have them, `strength` and `keep` as in `paint`, lamps as `relight` takes them. Its `soft` for how far in a thing bends is `rim` here, since `soft` is a shadow's edge in `fried-shadows`.
- steps are of how much light a side gets, not of the colours, so a slow sun moves the edges between tones and leaves the tones.
- left out on purpose. The shadow under somebody in the air (its 8): that is drawn on a ground, whose rows and slope only the game knows, and no light goes into it. Shadows of one part on another: at 20 characters across there is no room for them. A floor under `point()`'s dark side (its 5) isn't taken out: every desk and map lit by lamps would change; here a far side is dark from the start.
- not changed: `fried-light` for who uses it today (`sceneLight` compared in 11,520 lights, none differ; no other line of it was touched).
- 2 January, after that game tried it and kept its own light (bat-engine/for-fried/ori-trial.md): its cream belly went slate at noon and lilac in the evening, its mint grey. That was this module's fault and not a matter of taste, as the first round had it: half of a figure gets only the sky, the sky is blue, and a red sun on top makes lilac. `hue` (1, 0 is the old way): what is warm keeps its warmth, what is pale stays paler in the shade, colours stay as strong there, green is not blue by night, and of red and blue over green the one it wasn't painted with gives way. Painted snow stays bluish; a blue lamp is blue where it falls. Seen in five sets of colours in eight lights, before and after.
- the same game's second look: on a beach at six its mint was a dark grey. That is what light from the side does, so it stays; `glow` in `sceneLight` (0) moves up to half of a low sun's light to the far side, and the lit side keeps its brightness. And a tone may mix toward a colour (`{ to, much, of }`), for a lit side that bleaches. Who asks for neither gets what he got: 9,600 lights and 1,350,000 colours compared, none differ.
- `pick` is told which character it is and whether it is its ink, for eyes that shine by night. So it is asked for each and not once for each colour.
- faster: how far it is to the outline on one side times how far on the other is r^2 - d^2 for a circle, across and down alike, so the skin begins as a ball and 16 sweeps do for any size (they were up to 90): 1.1 degrees from rest in the mean on a cat of 1,500 characters. Colours in a light are kept in a small table for the length of a call, and a sun in steps has a loop of its own. A test holds the quick way against the long one.
- what it costs (Node 22, a cloud machine): 206 characters 0.04 ms once for the outline (0.06 before), 0.01 a sun (0.02), 0.03 with a fire; 2,700 characters 0.7 (2.4), 0.07 (0.18) and 0.27 (0.32); the same light again 0.002. 16 bytes a character where a sheet of `createLighting` has 32 and more.
- checked: the page's grids drawn at 280, 360, 390 and 1280 wide and looked at: morning, afternoon, night with a fire, tumbling, in steps and smooth, in ink alone.
- not checked: a real browser or phone, Safari, Firefox, and the game itself with it.
- tests: `tests/fried-relief.test.js` (27).
- gates run: see the pull request.
- consumers migrated: none.

## 103. One setting from 8-bit to smooth (0.78.0)
- id: 103 (99 to 102 are left to the four drafts that were open: wind, blows, hit stop, time of day)
- date: 2026-12-29
- friction evidence: James: "to recieve ability and send to all tools in game, to step up stepping from 8-bit, slideer to smooth, if the game wants it, then there should be a setting for it. building this fframework into a corner isnt good".
- looked first: every place in fried that steps or holds. Three kinds: rules (drivers, minds, the loop), which keep their step; things that glide already (bodies, shutter, layers, places of sparks); and drawings of the last step, held until the next: fire, water, elements, colour cycles, `stepAngle`. The last kind is what this changes. The 15 degree steps of `stepAngle(target)` and `createUpright` in fried-fire and `snap` in fried-grid's `spriteView` are the game's own numbers: `step(size)` makes them smaller. A far model changing for a plainer one needs a fade with both drawn. fried-sound's sixtieths are how it sounds: left alone.
- change: `addons/fried-smooth.js`, one number from 0 to 1 that says how many pictures a second there are at most (20, 30, 60, then every frame). An app hands the same one to its tools, as with fried-backing, so all of them draw in the same frames. No tool imports it, and each works without.
- why not more steps a second: a fire that takes 60 steps where it took 24 burns, leans and goes out otherwise, and a game would play differently for whoever moved the slider. So the rules keep their steps, and a tool remembers what the last one began with and draws between the two. The price is that everything is seen up to a step later. Guessing ahead instead would show flames that then don't come.
- blended before the characters are chosen, not after: the heat, the ink, the height and the speed of the water lie between two steps, and glyphs and colours are picked from that. So a glyph changes when its cell has come that far, each in its own time. A finished picture faded into the next would have changed them all at once.
- a sea needed more than that: its shade is a sum of rounded numbers (face, height, speed), and with only the fields blended it still went in jumps. With `smooth` nothing is rounded before the colour.
- lamps in fried-elements: each goes by where it stands, so one that moves on goes out there and comes up here, and neither has its shadows worked out twice.
- light: James again, the same day: "remember: modularity and performance. also remember shadow engine or lighting engine and all the other stuff". Lamps and the hour glide already if the game lets them. What stepped was `paint`'s 1/32 and the shadow of a walker, a cell at a time: 56 of 255 from one frame to the next with six walking (95 frames of 100 change less), 14 at 1. A walker between two cells stands in both, by the root of how much of them is there; straight, the shadow is a third thinner half way and throbs, and full in both it still jumps.
- `moved` is new, beside what `update` returns: a page that draws when steps were taken would draw only those. A part of a step as the answer of `update` was tried on paper and dropped: `happened` would have been read twice.
- `calm` in fried-elements waits until the picture has caught up, or a page that rests on it would stop on half a flame.
- the same rules: elements, four kinds of water, a fire, a flame and a cycle for 5 to 20 seconds at 0, 0.25, 0.5 and 1 beside 0.65.0: every reading the same. Without the option, and at 0, every picture the same to the last cell.
- how even it is, at 72 x 68, as the largest change from one frame to the next (95 of 100 are smaller): fire 2.65 at 8-bit, 1.08 at 1; a sea 33.7 and 8.8; a cycle 32.4 and 8.0; elements 2.2 and 0.64.
- cost: a picture costs what it did, so it goes by how many there are; at 8-bit nothing is kept and nothing is slower. Figures in docs/framework-api.md.
- reduced motion wins over it: it says how a thing moves, never whether. With the time standing still no picture changes at any value (a test).
- checked by looking: pictures between two steps of a fire, a sea with a rock, and a burning trail with water and a wall; eight in a row, a thirtieth apart, of the example at 0, 0.5 and 1; the example at 280, 360, 390 and 1280 wide. On a canvas in Node (Skia), not in a browser.
- not checked: a real browser, a real phone, the games.
- tests: `tests/fried-smooth.test.js`, 20.
- gates run: see the pull request.
- after Bat That Ori had tried it: `update` answers the steps taken, 0 for a picture between two of them, so a page that drew only on a step stood still at smooth; the docs say it where `update` is told. And `gui.slider` takes `h`, as `button` does: one row is 16 px on a phone, a finger wants 44. With it a knob is drawn through all its rows; without it every slider is as it was. The page's own slider uses it in place of its trick with the rows beside it.
- found while it was tried with Pivot's whirls: at any setting above 8-bit all thin foam on a sea went out together and came back, every three steps, 0 to 500 flecks of it. Each fleck was given its own time to change so that they wouldn't, but by the same number that says when it is its turn, so they did. Its time goes by another number now; 8-bit never had it.

## 108. A sea from the side, a fire on light paper, and hot air (0.79.0)
- id: 108
- date: 2026-12-29
- friction evidence: Bat That Ori, on 0.65.0: its sea is seen from the side, but the least `createFluid` takes is four rows, so three quarters of the work was thrown away, on every step of a phone; `flow` made an object at each call; its vents laid their colours behind the fire by hand, from `heat`, since on light paper the characters alone nearly vanish; and its creatures had to guess how hard a fire lifts them.
- change: `createSwell` in `addons/fried-swell.js`, a file and a line of its own and not a mode of the sheet: the sheet has eddies, ink, rocks and walls that a line has none of, and every one of them would have had to ask whether there is a second row. `flow` takes an object to fill. `backs` in `addons/fried-fire.js`, by heat like `colors`; null is the paper. `lift`, a plain number and no force: what it weighs is the page's to say, and `fried-body` needn't know of fires.
- after the game had tried it: the swell moved out of `fried-fluid.js`, since a page with no other water carried 89 KB of sheet for 8 of line. `fried-fluid` doesn't pass it on: no version ever had it there, and it would then need a second file in every copy.
- and `lift` as a push held its creature over the fire for ever. Repeated: 70 kg and 0.05 kg, three strengths, all still up after 60 s. The cure the game wished for, a push that fades with the speed of the rise, was tried and holds them just the same: what hangs doesn't rise. What works is in the docs with its code: as wind (70 kg is down in 4.5 s, 0.05 kg hangs) or for so many seconds a fire (all down within 10 s). `lift` stays the plain number it was.
- why `lift` is added up and not guessed from `height`: it goes with the flames as they are, so a fire that is dying lets go. Asked at a height it counts what burns under a width that grows with it, and fades from one flame up to three.
- measured (Node 22, 192 wide, the game's settings): the sheet of four rows 77 to 91 microseconds a step, the line 1.6 to 1.9 for the same tenth of a second and 1.2 at 60 steps a second. The same drop runs out much alike in both: 87 characters in 1.2 s on the line and 94 on the sheet, 0.21 and 0.25 high. `lift` 6 microseconds a step of the fire with 12 asking.
- not changed: fires, flames, water and elements without any of it, compared with 0.65.0 on 2.1 million cells and 10,560 numbers: none differ.
- tests: `tests/fried-swell.test.js`.
- gates run: see the pull request.

## 111. Engines, from their numbers (0.80.0)
- id: 111
- date: 2026-12-27
- friction evidence: the owner (2026-12-27), about his taxi game, passed on by its session: "have it create profile for engines or the like, and do deep research on how an engine works, why it works, what sounds it makes because of its mechanics", "digitise the sounds even if none found, from all evidence and understanding", "we use it and create workeable templates from whichwe and eventually many others will use". The game had one engine, drawn by hand in code (`motor.js`), with nothing in it to change for another car.
- change: `addons/fried-engine.js` and its types, `docs/engine-sounds.md`, `examples/engines/`. Nothing else in fried changed.
- why the cylinder is worked out and not drawn: a drawn push has to be drawn again for each engine, speed and load. With the gas followed (one volume, valves, heat, half a degree at a time) a diesel's knock, the hollow sound off the petrol, where gas falls back into the cylinders, and a dying engine come out of the same lines. It can also be checked: the minibus pulls 233 Nm and 108 kW where the maker says 241 and 111.
- why loops, and not an engine that runs live: `fried-sound` plays loops and changes them without a click, for little. Live would need an AudioWorklet, a file of its own that a page has to load, and a phone would work at it all the time.
- why the pipes are fixed for each loop: the notes of a pipe stay where they are while the revs move. Loops a third apart in speed bend them by a sixth at most.
- why the loops begin at the moment the push comes out of the pipe: that way takes as long at any speed, which is more of a turn the faster it goes. Without it neighbours pull against each other as they cross.
- why a loop's pitch is worked out from its length: rounded to the revs asked for, as the taxi's were, two neighbours drift apart by a turn in some minutes, and their crossing begins to beat.
- why the mix knows how alike two loops are: at equal power two that are alike add up to 3 dB more in the middle. With it, revs up and down on any load keep within 3 dB (the taxi's within 4.5).
- why the pull and the roll are compared evenly (`even`): flat out it's some 20 dB louder than at rest, as measured in the model; a game with that has no engine at rest.
- why how loud it is off the petrol is a number (`rollLoud`): the owner of the taxi, of its present sound: "When downshifting and revs are high, cant hear it, revs are high if petrol or not, then must make the appropriate amount of noise". Worked out, it's 5 to 9 dB quieter than pulling. The minibus closes that gap as the revs climb: 2.6 dB under pulling at 1,000 as it's heard in a game, 0.3 at 5,000, and dragged up from 2,700 to 4,900 it gains 3.
- why only the loops that are heard run: the owner, driving on his phone with this in the taxi (passed on by its session): "Getting some juttering, don't know what it is. Seems everything jumps. Sound breaks on high speed and revs." All 22 loops ran at once, 18 to 20 of them silent, the slowest read ten times as fast as made. Now 2 to 4 do. It's done in `fried-sound`, for every voice. A browser won't say where a loop is, so it's worked out: the device reads a loop's speed once in 128 samples, and a speed that changes in straight lines makes that a plain sum. Along a curve, as before, browsers differ by up to such a block in where it begins.
- why it may not be the whole cause: the arithmetic of 22 loops is 6 to 9% of a cloud machine's core, and 2 to 3% now. A phone that is drawing a game has 5 to 20 ms of sound in reserve, and any longer pause is heard. So `latency` as well, which the game picks (0.54.0 has it from the rat game, by the same name).
- why it's made livelier (2026-12-28): the owner: "the cars still sound very fake, especially the pop of the v8 engine", and that it lacks oomph. Held beside recorded V8s at rest: each bang was the last one again, the pops were clicks with nothing under 2,000 Hz that came round with their loop every second, and more than half of what the exhaust gave when pulling was hiss at 1,000 to 2,000 Hz.
- why the pops are played by themselves: inside a loop they repeat, however long it is. So a voice of `fried-sound` can hold parts that wait for a `hit`, and they go through the body as all of it does.
- why the pops have a cause (2026-12-28): the owner, of the livelier V8: "New ones better, but now I'm missing the pop, methinks keep it if it makes sense, the pops being systematically understood vs what actually happens in the engine and why there is a pop in the first place." By figures: the first V8 had some 20 clicks at each lift of the foot that stood 9 to 26 dB over it above 2,000 Hz, the livelier one none: they were there, and the engine drowned them. They were also dealt out by the clock of the loop. Now a pop needs a pipe that is hot from pulling, petrol that a shut plate left unburnt, revs, and enough of it in one place; without one of those it's quiet, and `engine.pipe.why` says which.
- why their numbers are settings (`AFTERFIRE`): the chain comes from sources, its rates don't. No recording of a pop could be used.
- why loops of your own look further ahead than the rest: 0.54.0 sets a change 10 ms ahead unless `latency` was asked for. A loop that is counted has to know the moment a change begins, or it comes back beside the others, and a device that works 21 ms at a time has 10 ms behind it already. So those voices go by what the device says, and a tap, a hiss or a tone changes as soon as it did.
- why a loop hops and isn't made longer: twice as long is twice the memory and the time to make it, and it still comes round. Hopping costs a tenth more loops running.
- why beside the first ones (`LIVELIER`) and not in their place: he said "The new is sick!" of the first, and nobody had heard these then.
- why the revs: the owner: "the revs drop too linearly, real cars feel like some have a built in thing to keep revs going so shifting isn't weird, my opel corsa revs drop fast". So `createRevs`, with the hang as a setting of its own, on in the van and off in the small car.
- why the revs are worked out from air that passes the plate at so much a second: then an engine finds its own resting speed, and a half pressed pedal its own revs, without a rule for either.
- why the exhaust from behind is a second loop after all: the exhaust and the rest are made apart, so a loop for inside comes from the same work. One hears either set, so a phone has no more to do while it plays. It's twice the memory (5 MB).
- why a body: the owner, of this: "Add to engine profile, the engine sits inside a body, so sound will be different. Toggle able". Off is the same to the last bit, as he had just said "The new is sick!" of it, and it's off unless told.
- why filters on the whole engine and not a second set of loops: a boom stays at its pitch while the revs climb, a loop's pitches climb along. Four filters cost 12 to 16 ms for each second of sound in the test's device, where the loops now cost about 22 and cost 60 to 90 before.
- why it takes off less than was measured in cars (12 to 16 dB where they have 24 to 45): the engine is in with the people in a van like that, and a telephone's loudspeaker has nothing below 300 Hz to be left with.
- how it was checked without a browser: `tests/helpers/offline-audio.js` renders the graph by the standard's rules (held beside Chromium's source, by eye). All loops running beside only the heard ones, over a sweep, two changes down, a stall and the limiter, in blocks of 1, 3 and 8: 43 dB or more apart. Beside 0.46's player: within 0.1 dB in seven bands, within 0.3 dB in loudness, but for the last turns of a stall.
- left out: pipes that act back on the cylinders, blow-off valves, gears; and recordings: none of this engine was found under a clear licence, and he asked for code.
- measured against recordings of other engines (named in the guide): at rest and near it, seven bands are 4.4 dB off on average (the taxi's own sound 5.6), the firing orders 5.5 (5.6). None of an engine that pulls was at hand.
- heard since: the owner, of the livelier sounds (2026-12-28): "New ones better". And of the V8's pops (2026-12-29), after riding it in the taxi on his phone, asked whether they were right, too soft or too much, passed on by its session: "Pops are right". So `AFTERFIRE` and the V8's `crackle` stay as they are.
- not checked: the single cylinder's pops to an ear; what it costs on a phone, in figures.
- cost: 24 KB gzipped, comments and all; nothing for an app that doesn't import it: no other module does.
- tests: `tests/fried-engine.test.js` (50, seven of them the example's page at 280, 360, 390 and 800 wide), and six more in `tests/fried-sound.test.js`.
- gates run: see the pull request.
- consumers migrated: none. The taxi can put it in the place of its `motor.js`: the guide's numbers are its engine's.

## 120. A clock, a way in, and a band (0.81.0)
- id: 120
- date: 2026-12-29
- friction evidence: the session of Bat That Ori, whose flights have music, wrote down nine things that `fried-sound` lacks for it, each with a line that shows it. It had to build a mixing desk and a clock beside fried, and to
  keep the device awake with a voice of zeros. Seven were run again here, on draft 62, and two read in the code: all nine hold.
- change 1: `sound.time`, `play({ at })`, `sound.out`, and samples of a game's own played once, in stereo: the three it needs most.
- why `at` counts room in another way than `wait`: sixteen taps planned a tenth of a second apart got 0.35, 0.35, 0.21, 0.06, 0.02 and then nothing, as each counted from the moment it was planned. With `at` it counts while it sounds,
  and whatever begins later has to find the room it was given. `wait` stays as it was, or games that have it would sound different.
- why `out` lies before the hush: the hush, the dull, the volume, on and off and the ceiling then hold for it as for all else. One way in, no copies of any of them.
- why `aside` and no measuring: what comes in there is known only as it sounds, which is too late to make room for.
- change 2: `addons/fried-riff.js`, 150 lines. A module of its own: a game without music doesn't load it, and `fried-sound` knows nothing of bars.
- why `fried-riff` and not `fried-band`, as it was called at first: `fried.band` is the owner's name for all of sound, and two names one sign apart get mixed up. What it makes is still a band (`createBand`).
- why at all, when a clock and `at` make a sequencer of thirty lines: the thirty are easy and the rest isn't. What was written has to be taken back when something changes, two changes that wait for different moments must not undo
  each other, the tempo has to keep its place, a picture may come late, and the sound may be turned off in between. Each has a test. Fills, swing and players with a will of their own are not in it; for those the thirty lines are
  in the docs, and Bat That Ori keeps its own.
- why lines of text: it's how fried's people and models read and write everything else, and a riff can be seen to be right.
- not done, of the nine: `at` for a voice's layers and another loop for a part (notes on a clock do both), and `drive` for each part (two voices, or a shaper of one's own before `out`). The second now says that it can't.
- not changed: every sound that was there is the same to the last sample. Without `at` the room is worked out by the same lines as before.
- not checked: how any of it sounds; a real browser or phone; Bat That Ori on it.
- tests: `tests/fried-riff.test.js`, and seven in `tests/fried-sound.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 107. Things that fly by how they lie (0.82.0)
- id: 107 (99 to 106 are taken by open drafts)
- date: 2026-12-29
- friction evidence: the batting game with a flat, long-eared thing in it. fried-body took lift as one number and nothing steadied a disc, so the game worked both out beside it and wrote them into the body before every step: `u * (3 - u * u) / 2` up to the stall and 0.55 of it past that, and a disc that lies as it was thrown while its spin lasts.
- change, `addons/fried-body.js`: a function for `lift` and `drag`; `wing(shape)` is that game's own rule, tested against it number for number in the range it uses, and carried on all the way round (nothing left across the air, backwards as well as forwards); `FLYERS`, a disc and a glider in real weights.
- the limits hold for any function: lift only turns the way (at most 44 degrees a step, as before), drag only slows it, what is no number is the normal one. 400 throws with functions that say a billion, noise or nothing, in air and in water: nothing gained in still air.
- not asked for and needed: `tail`. A spin that holds a lie has nothing to hold against unless the air turns the thing. Below 0 it is a plate that turns across the air. The turning is worked out as if it knew where it will be, so that a tail of 1000 doesn't swing past; what it takes is paid for out of the speed.
- `whirl`: first as a real top gives way, by its turning force over its spin. In life that is a lean to the side, out of the picture, and the lie in the picture hardly changes; in the picture the disc had turned over after 10 m. So it holds 8 times as firmly, and thrown at 20 m/s with 8 turns a second it goes 40 m in 3.4 s, about what a good throw does. Without whirl it tumbles down after 9.
- what is up is decided as it sets out and stays until it touches something. First it went by the side it flew to, as the plain number does: a glider thrown hard stood in the air on its tail, because past the upright its lift turned round. Seen in a picture of the page, by no test. Now it loops, and there is a test.
- own arc tangent: `Math.atan2` isn't promised to be the same everywhere. A guess by three products, put right once by sine and cosine of its own.
- `carries`: the test for a glide, with the game's own times and limits in the docs. (Over 1 rather than its 0.74: here it is the whole weight.)
- results as before: 270,000 steps with 5,500 meetings the same to the last bit as 0.65.0, and as fast; a disc takes twice to three times as long as a ball.
- the page, `examples/glide/`: a window shows from close by how it lies to the air, as on the field it is three characters thick. Looked at as pictures drawn from its grids at 280, 360, 390, 740 by 360 and 1280.
- the line on `foot()`: it lets go only while `step()` runs.
- not checked: a real browser or phone, Safari, Firefox, and the game with it.
- 2 Jan, tried by the batting game. It took the rest and kept its own glide, and found two faults, both repeated first. Lift from a function went by the side the nose was on: a thing with its `angle` at 0 thrown to the left was pulled down. It is towards its top now, also tail first, and `wing` with it. And `body.drag += 0.1` on what `wing` made is a string, which counted as the normal number without a word: it is said now.
- why it kept its own: a nose took 9.2 radii of way to come round, however stiff the tail, as the air that slows the turning grew with the tail. Now a stiff one is slowed no more than keeps it from swinging past. What the turning needs comes out of the way, and a tail of 1000 used up all of it, so it turns no faster than a tenth of that is enough for. The disc and the glider fly as before, to the last bit.
- tests: 13 more in `tests/fried-body.test.js` (48).
- gates run: see the pull request.

## 113. Things that lie still, stick and float (0.83.0)
- id: 113 (108 to 112 are taken by open drafts)
- date: 2026-12-29
- friction evidence: a batting game used fried-body hard and wrote down 15 things; 1 to 11 are about the rules. It froze and woke bodies by hand (a new body each time), added a stickiness of its own to every body on sticky ground, held things at the water's top because they trembled there, and kept a map from bodies to what they are.
- change, `addons/fried-body.js`: `rest` and `wake()`, a surface's `tack`, water with a level from `place`, a push from `place`, `data`, `sides`, `share` in what `hit` says, the speed of a box said of the box itself.
- all of it off unless asked for: 270,000 steps with 5,500 meetings are the same to the last bit as 0.65.0.
- sleep: still is a place left by less than a fiftieth of a radius, not a speed: with a limit on speed no heap ever slept, as round things in one stir for good. A blow used to wake a whole heap, link by link; now who is woken by a neighbour that was still itself starts half way to sleep again. What lay on something that went away is woken with it, so nothing is left hanging.
- 12 lying still, `meetAll` included, Node 22 on a cloud machine: 0.0029 ms a step before, 0.0029 with sleep off, 0.00016 asleep and apart, 0.00027 asleep and touching. 36 that move: 0.007 to 0.009 before and after.
- water: the first try let the push jump from nothing to all at the top, which is the trembling. It goes by the share of the ball that is under, and the step looks at where the body will be, so a thing comes to rest.
- `crosses` keeps what a game wrote into `out`: the docs promise that, and the games lean on it. So it isn't wiped; a box says its own speed, and that is taken off again.
- `sides` stayed small, as the ground alone knows of them. Two crates that touch by their corners would be another kind of meeting, by faces and edges, for every pair: not in it.
- lines in the docs for the rest: no joining or removing inside `each`, a trampoline is `strike`, `meet` across two worlds; and a warning for tyres seen from the side.
- known: a light thing held down in the water by a heavy one doesn't sleep, nor does the one on it. 40 piled deep in a pit go on stirring and most stay awake.
- 2 Jan, tried by the batting game, which takes it for all that lies about. Two faults, both repeated first. A ball wedged on two others never slept: it was asked to be held from below by more than half; held by both at a slant counts now. And `glue` was a mark that game already had on its mud, so it stuck twice, unasked: it is `tack`, and the changelog says which names are new. What `place` says of `water` counts only as a number, for the same reason.
- looked at over a hundred heaps then: most that stayed awake only turned on the spot, one against the other, for ever. Under 2 radians a second that is still now, and in a heap 3 hundredths of a radius is, not 2. Left awake after 40 s, 15 on the flat: 59 of 300 before, 4 now; 40 on the flat: 632 of 800 before, 20 now. With 5 hundredths nearly all slept, but some in mid roll: woken, they went on by up to two radii.
- its wishes: `sleep()`, for the thirteenth that moves; what has sides comes round on top of the water, which no step did as nothing there turns it; `lies`, the angle at which a long thing drawn upright lies. All small, and off.
- the page, `examples/pond/`. Looked at as pictures drawn from its grids at 280, 360, 390, 740 by 360 and 1280. The first time two crates lay on each other on their corners: something with sides now lies down on what it lies on, not only on the ground.
- not checked: a real browser or phone, Safari, Firefox, and the game with it.
- tests: 18 more in `tests/fried-body.test.js` (66).
- gates run: see the pull request.

## 114. An app's list of files can't fall behind (0.84.0)
- id: 114
- date: 2027-01-02
- friction evidence: James wants names for fried's engines, each imported as it's needed. A name will be a file that hands on its parts. Tried in a scratch copy: when such a file, or any other, comes to import one more, an app that lists its files by hand gets a warning from the sync and then a blank page (`ERR_MODULE_NOT_FOUND`). 23 of the 49 files in `addons/` need others today, `fried-far` five of them.
- change, `tooling/fried-sync.mjs`: `"needs": true`. What a copied file imports by a path is copied too, and what that imports. It goes where the importing file looks for it, which in a flat target can be a folder up. A `.d.ts` brings the `.d.ts` files it names.
- off unless asked for: an app that has its own stand-in for a file, or a bundler that finds it elsewhere, must go on getting its warning and no more.
- not a list of what each module needs, kept by hand: the docs have such a sentence, and it is what fell behind.
- two things it refuses: to write outside the app's folder, and over a file that nobody listed and no sync put there (`--overwrite` does it).
- not followed: `import()` with a path. fried's files have none.
- tests: 7 more in `tests/fried-sync.test.js`. One copies every file of `addons/` by its name alone and opens it.
- gates run: see the pull request.
- consumers migrated: none. A `fried.json` without `needs` gives the same files.

## 115. Changed copies with a list (0.85.0)
- id: 115
- date: 2027-01-02
- friction evidence: James asked for "fried.custom": components or modules that were changed, that deviate from the main one and can be used, without changing the system. Until now an app that changed a copy of fried's got stuck: the sync stops at it, and the only ways on were to change fried for everybody or to drop the change.
- change, `tooling/fried-custom.mjs`: a file of the app's own in custom/, and a list beside it: what it is a copy of, the version and commit it began from, and why it was changed.
- what was changed isn't written down by anybody. It is worked out from the main file of that commit, so it can't be wrong. Only the reason is a person's.
- kept in the app and not in fried: one source of truth, and a change that turns out to be good for all is made in fried, by hand, as ever.
- an update is a three-way join by lines (`git merge-file`), with the file it began from as the middle. Tried on the real `fried-body`: a changed constant and a new hitter on 0.60.0 were joined to 0.63.0 without help. To draft 73, where new lines stand right beside the constant, they weren't: the copy stayed on 0.63.0 and worked, and both stood side by side.
- a join without a clash isn't yet a working file, so the app's own test runs on it, and the copy is put back when it fails.
- `--cover` came out of trying: most of what an app wants different is one function or one list, and `export * from` with an export of the same name beside it is plain JavaScript. It has nothing to join.
- not done: settings saved as a changed copy (for a front screen), a changed copy that the other modules use too, and types for one.
- `tooling/fried-sync.mjs` exports `runCommand` for it, and names the copies that wait.
- tests: `tests/fried-custom.test.js` (12), on a small fried with a history of its own.
- gates run: see the pull request.
- consumers migrated: none.

## 130. One map, drawn many ways (0.86.0)
- id: 130
- date: 2027-01-02
- friction evidence: James: "Maps and minimaps to become fried modules too for rendering in different ways a map". The taxi draws its city map and its little map itself, each tied to its own list of streets, and the village draws its own again. Another look meant writing the map anew.
- change: `addons/fried-atlas.js`, `addons/fried-atlas-looks.js`, `addons/fried-minimap.js` and `addons/fried-atlas-tilt.js`. Three things are kept apart: the map (the game's, only read), the look (what a street turns into) and the view (what is seen of it). A look never sees the map, only one character at a time with what lies there and beside it, so a new one is a page long and works for every map.
- not one of `fried-terrain`'s drawings: that uncovers ground whose heights are known in places. The table uses it for its hills.
- a word list in the middle: a map says "jacaranda-row", a look knows seventeen sorts. `as` joins them, and a word nobody explains is said once in the console.
- the ground is painted in tiles of 32 x 16 characters. The first way painted the whole window at each step: 2 to 4 ms a picture while somebody walks, now 0.01 to 0.09 for a minimap. The smallest thing on the screen is always the same for one spot of the map, so nothing shimmers when it is pulled.
- zoom goes in steps of the square root of two and by whole characters; `smooth` tells the canvas what lies between and draws nothing of its own. So 8-bit is the start and smooth a setting.
- found on the way: houses of one size came out in three sizes by where they fell between characters (they are set on whole ones now); streets thinner than a character had gaps when one ran exactly between two rows, which a test at five turns and five distances found; where a thin street moved over by a row its line broke (`─` above `─`), so it takes the corner too now (`─┐`, `└─`); a contour that ran level looked like a street.
- works with `fried-world` (a draft of its own, 76) but doesn't need it. What waits for 76: rules that fill a map in, mounds written as data, and endless ground.
- measured (Node 22, a cloud machine, 72 x 63 characters): a screen anew 2.1 to 4.2 ms, pulled 0.04 to 0.13, still with names 0.05 to 0.16, tilted 2.2. Minified and packed: the atlas 11.4 KB, all six looks 3.7, the minimap 1.9, the table 2.4.
- left out: finding the way from here to there (a game hands in the line), fog over what nobody has seen yet, several floors of one house.
- not checked: a real browser or phone, Safari, Firefox, a screen reader, two fingers on glass, a whole game with it.
- tests: `tests/fried-atlas.test.js` (19) and a consumer in `tests/types/atlas.ts`.
- gates run: see the pull request.
- consumers migrated: none.

## 126. A whirl that stays, and a splash that starts small (0.87.0)
- id: 126
- date: 2027-01-02
- friction evidence: James, of Pivot's Dynamix: "Clicking immediately makes effect, isntead of simulating from its source." and "Why doesn't vortex appear? When swirling".
- found, the splash: `splash` puts a dome six rows wide, a disc of ink and its jets down in one go, before the first step: at eight pictures a second the first one already showed a ring eleven rows out.
- found, the whirl: the water did turn, 22 rows a second round a circle of five. But carrying speeds along a grid rounds them off a little at every step, `swirl` feeds an eddy at its middle and so draws it in, and all of it slows by `stirLife`: after 1 s it was a speck two rows wide, after 2 s half as fast, in a river gone in 1 s. And nothing in the picture showed that water turned.
- change: `whirl` and `watch` in `addons/fried-fluid.js`. What a stroke sets turning is noted at the corners of the squares, goes with the water and is forgotten by `whirlLife`; where the water turns slower than is noted it is turned on, as a stream function, so it heaps up nowhere. Each whirl has an eye, that gathers what was stirred raggedly into one round hill of turning and drains a little, which makes the dip.
- what counts as a whirl: first any push whose water turned more than it sheared. Every plain stroke then left four or five of them, its eddies kept alive. How strong or wide they are doesn't tell them apart; where the stroke went does: it has to have gone round, more than a third of a turn lately and always the same way (`goesRound`), each stroke taken up where the last one ended, so two fingers don't mix.
- the arms: foam carried round by the water winds itself into a plain disc within two turns. So it is drawn under sooner inside a whirl, and shed afresh along two arms that go round at about half the speed of the water.
- ink: seen on the page, a small swirl was one bright disc of ink with the whirl unseen under it. So `draw` shows the ink of a whirl along the same two arms (`wound`), with open water between them and in the eye. How much ink there is doesn't change by it.
- floats: near a whirl they were thrown out, since the rim stands high and a crest shoves a float on up to five times as fast. In a whirl they aren't shoved but held on their round, and drawn in.
- `splash({ over, mouth })`: as much water as the dome holds, through a small mouth, gently, then hard, then gently. No jets.
- measured (Node 22, 98 x 100, four rocks, a step and a picture): idle 1.26 ms before and 1.27 after; while whirls turn 1.68 and 2.02, in a river 1.98 and 2.29; splashes 1.81 and 1.83. Round the eye: before 13 rows a second after 1 s and 3 after 6 s, now 14 after 3 s and 9 after 6 s (`whirlLife: 6`).
- not changed: water without `whirlLife` and `over`, 720 pictures compared with the version before, every character: none differ. A plain stroke with `whirlLife` on is the same too.
- hardened: 140,000 steps of swirls and splashes with any settings, sizes, edges, rocks, walls and gravity: no number that isn't one, no character outside ASCII, nothing faster than the limits allow. Left alone it comes to rest as often as it did (30 of 280 waters still moved a little after 200 s, and 30 before).
- tests: 7 more in `tests/fried-fluid.test.js`.

## 145. Things with corners (0.88.0)
- id: 145
- date: 2027-01-02
- friction evidence: James, 2 Jan: "I'd also like fried to have collision, destruction, buoyancy, currents. This will come in, handy in "what floats" a pirate game". `fried-body` is round in every meeting, and its docs say so: "Not in it: boxes that tumble on their corners, towers that bear weight".
- change: `addons/fried-solid.js`, a module of its own and not a flag in `fried-body`: round things that touch in one point can be worked out exactly, one after the other; corners in a stack push on each other all at once and need to be solved together.
- how: soft contacts in four slices of a step, warm started, as Box2D's third version does it. Tried on a tower of 12 and a pyramid of 105: both asleep within a second.
- found on the way: a crate that slid over a deck of planks turned a somersault at every seam. Leaving out the covered edges of the deck wasn't enough: the crate's own front edge met them. Now an edge isn't touched either way where it would meet a covered one.
- found on the way: what rouses a sleeping heap in the middle of a step had its contacts left out for that step, so it dropped by 3 mm each time.
- what is fast goes to where it is first stopped, and not further in that step: it loses a sixtieth of a second and never a wall.
- not checked: a real phone, Safari, Firefox, any game with it.
- tests: `tests/fried-solid.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 146. What floats (0.89.0)
- id: 146
- date: 2027-01-02
- friction evidence: the same words of James (entry 145). `fried-body`'s water (0.83.0) carries a ball by how deep it lies; a ship has a length, a list and an inside.
- change: `addons/fried-float.js`. It needs nothing of `fried-solid`: any object with a shape and a weight will do, and its test has one of its own.
- why all forces go into one small sum (three by three) solved at once: pushed by what was true before the step, a light box on water jumps off it, and the more so the larger the step. As it is, 1 kg/m³ stays down at 10 steps a second.
- why it takes gravity over (`borne`): what floats has to move water as well as itself. Gravity added for the thing alone, a slice of the step at a time, left it with a speed of 6 cm/s in its numbers while it lay still, and half a centimetre off.
- why what bobs sends out waves (`ripple`): drag goes with the square of the speed, so a small bob would never end.
- measured: draught within a millimetre of what Archimedes says, a beam half as heavy as water on its corner at 45 degrees, water through a hole as Torricelli has it.
- not checked: a real phone, Safari, Firefox, any game with it.
- tests: `tests/fried-float.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 147. What comes apart (0.90.0)
- id: 147
- date: 2027-01-02
- friction evidence: the same words of James (entry 145). `fried-body` can split a ball in two and nothing else breaks.
- change: `addons/fried-break.js`. In joules for a square metre of crack, since those are known for glass, stone and wood; a strength of our own would have to be guessed anew for every thing.
- the first way gave every crack near a blow its share at once: 60 J on a wall spread over 40 seams and broke none, and 900 J broke nearly all of 48 bricks apart. Now the nearest is offered all of it and the next what is left: a ball makes a hole.
- why `meet` slows the ball by what the cracks cost: otherwise a ball that has broken a plank bounces off the splinters, which weigh ten times as much.
- rooms and gaps: found from where the walls lie, so no game has to list which plank keeps which room dry.
- for `fried-blast`: `hit` takes the place and the energy its `onReach` tells.
- not checked: a real phone, Safari, Firefox, any game with it.
- tests: `tests/fried-break.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 148. Water that goes somewhere (0.91.0)
- id: 148
- date: 2027-01-02
- friction evidence: the same words of James (entry 145). `fried-fluid` has a current for the water it draws; a thing off that picture had none to ask.
- change: `addons/fried-current.js`. Plain pieces that add up and no grid, so it reaches as far as the world does and costs nothing where nobody asks.
- why a swirl that turns like a wheel inside and ever more slowly outside: that is how real ones go (Kaufmann, 1962), and nothing in its middle is infinitely fast.
- why the tide stands still at its highest: in a bay it does, and it gives a game its turn of the tide.
- not checked: a real phone, Safari, Firefox, any game with it.
- tests: `tests/fried-current.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 149. A ship to break (0.92.0)
- id: 149
- date: 2027-01-02
- friction evidence: four modules that were never used together. Each had its own tests and all of them passed.
- change: `examples/ship/`, a ship of 35 parts with three rooms, and `tests/helpers/hull-cost.mjs`, which times all four.
- found by it in the modules: things that touched each other afloat on a calm sea fell asleep there and stayed behind when the sea rose. What swims doesn't sleep now; what lies on the bottom does.
- found by it: cargo dropped from 4 m goes through the deck. That is right, 1 t from there brings 40 kJ and a plank holds 7; so the page lets it down from just over what lies there.
- not checked: a real phone, Safari, Firefox, how it sounds.
- tests: `tests/ship-page.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 140. A blast, near and far (0.93.0)
- id: 140
- date: 2027-01-02
- friction evidence: the owner asked for explosions in his games, and the plan for them (the draft of `fried-blast`) found no sound for one: the biggest thud there is, is a bat's, and over in half a second.
- change: `boom({ size, far, wet })` in `addons/fried-foley.js`, and `BOOMS`, its recipes. Nothing in `fried-sound` changed.
- why in `fried-foley`: it's a thing that happens, told in plain numbers, and it uses what is there: the hush, slow motion, the splash and its drops.
- why a list of recipes of its own: they are 31 seconds of sound, 2.7 MB and some 35 ms of a cloud core to work out, which a game about a bat shouldn't carry.
- why pieces and not one sound for each distance: what changes with distance is their shares. The crack goes as the square of the loudness, the tail slowest, so far off it's nearly all tail, as thunder is.
- from sources: a blast's peak falls about 25 dB for ten times the distance (Sorrell, Gee and others, blast tests of 30 and 120 lb of C4, Proc. Meetings on Acoustics 46, 040004). Here it's half at `near` (20 m) and 20 dB for ten times from there on: with more a game hears none of them.
- from sources, under water: the gas blows a bubble that falls shut and opens again, each time weaker and sooner; 42 thousandths of a second for a charge of 31 g at 18 m, a quarter of a second for 4.7 kg at about 10 m
  (Dall'Osto, Dahl and Chapman, Acoustics Today 19, 1, 2023). Here 0.07 to 0.27 by size, three times.
- measured, rendered by `tests/helpers/offline-audio.js`: half of it lies under 620, 230 and 50 Hz for the smallest, a middle and the biggest; 2.4 seconds until the biggest is 40 dB down. On a small phone's loudspeaker (over 450 Hz) the biggest is 5 dB under what it is on a good one, since noise and a square wave go along with what is too low for it.
- a row of them: every sound gets a share of the room that is left, so tails would eat up the next blast. One that goes off within the first third of another's tail has none of its own, unless it's half as loud again. Twelve, 0.2 seconds apart, then each stand 6 dB and more over the moment before. Forty at once stay under the whole.
- not checked: how it sounds to an ear; a real phone; with the blasts themselves. How loud the pieces are beside each other is choice.
- tests: 4 more in `tests/fried-foley.test.js`, and the button on its page.
- gates run: see the pull request.
- consumers migrated: none.

## 116. Something goes off (0.94.0)
- id: 116 (107 to 115 are taken by open drafts)
- date: 2027-01-02
- friction evidence: James, in his notes of 31 December, wants explosions next, after the physics.
- change: `addons/fried-blast.js`, a module of its own on top of `fried-body`, which didn't change: it uses `shove`, `dent` and `remove` and nothing hidden. No blast, no difference, tested to the last digit.
- the fall-off is real. Measured kicks on a wall for 5 to 15 m from a charge (Rigby and others, 2014, table 2), times the distance, are the same within 7%: one over the distance. So `power` 600 is about a kilogram of TNT on the ground, and a game that wants more than life says more. Closer in a real one is harder; `near` keeps that from being without end.
- a ball of 0.6 kg got 1,000 m/s out of three times that. Nothing is carried faster than what carries it, so the front's speed is the most a thing gains.
- the kick goes by the area turned to it, so four pieces of half the radius get together what the whole one would have. What breaks is not decided here: `onReach` tells of each thing before it is pushed, and what it adds is pushed in the same step.
- a chain is a list of fuses, each taken off as it is lit, so it can't go round. With 40 barrels on the page it ends.
- `felt` remembers for a second, or a chain of twenty stops the game twenty times.
- tried with the drafts for ships (`fried-solid`, `fried-break`). A flat hull 9 m long was taken for a ball of 130 m² and flew off at 5 m/s. Where a world says with `facing` how much a thing turns to a point, that is taken, part by part, and the distance is to its side and not to the circle round it.
- trying it showed three more. The biggest piece of what broke got the push of the whole ship: 565 m/s. It is measured again now. What came apart in a crash while the front was still on its way was pushed afresh at every step: 1,038 m/s, 450 now. And without the false size a ship hardly broke, as the kick on a whole ship is little work: `hit.energy` adds up what each part gets.
- not in it: walls that throw it back, the pull after the push, blasts under water.
- tests: `tests/fried-blast.test.js` (14, one of them with `fried-solid` and `fried-break`).
- gates run: see the pull request.

## 117. What an explosion looks like (0.94.0)
- id: 117
- date: 2027-01-02
- friction evidence: as 116. `fried-fire` has flames that rise from fuel and sparks, and nothing that swells, breaks up and turns to smoke.
- change: `addons/fried-burst.js`. All of a burst follows from its age: no state to step, so a hit stop holds it still and the same seed gives the same picture at any number of pictures a second. 12 a second as it comes, `smooth` up to as fine as the screen shows.
- flashes: three in a second over a quarter of the view is where it becomes dangerous to some (WCAG 2.3.1). However many go off, two in a second light up the picture, and none with `calm`.
- heard by `fried-foley`'s `boom`, in the example from near by, from 200 m off and as under water. Its sounds are `{ ...FOLEY, ...BOOMS }`: with `BOOMS` alone a blast under water has no splash to play, and says so.
- seen in pictures and mended: the fire had corners, as far from its middle a heat below 0 times a distance below 0 came out hot; the smoke fell to bits too early; at 280 the slider's words ran into each other.
- cost: twenty glows on top of each other took as long as twenty balls of fire, and nobody sees more than four.
- the page, `examples/blast/`. Looked at as pictures drawn from its grids at 280, 360, 390, 740 by 360 and 1280.
- not checked: a real browser or phone, Safari, Firefox, how the bang sounds, and any game with it.
- tests: `tests/fried-burst.test.js` (13, the page at six sizes among them).
- gates run: see the pull request.

## 125. Maps somebody makes (0.95.0)

- the ask: James, for Bat That Ori and his taxi game: a curated map, in 2D and 3D, with zones where something can happen, models anybody can bring, and ground that goes on where the data ends. "As a setting of course."
- looked at first: the slime game's road (places, things laid by dice, clearances by hand), the village's list of places, the taxi's streets (real lines and heights, all else invented by rule), `fried-terrain`, `fried-far`, `fried-drivers`, `fried-forge`. All three games had written the same thing three times: dice by spot, room round things, pieces that come and go. None could be edited.
- one way of measuring for all: x along, y away, `up` over the ground. A side view looks along y, a map from above looks down, 3D is both. That is why one map can be all three.
- what a rule puts down is a function of the seed, its own name and the spot. No list is walked through in order, so a piece is the same from whichever side one comes, and moving a house shakes no tree a street further on. Two of its own that stand too close are settled by a number each has: the luckier one stays, if it stands at all. That needs to look only at the neighbours.
- who wins is one sentence: real data, the hand, rules in their order. The thing says which it is (`by`).
- `Math.cos` differs in its last digit between browsers, so sine, cosine and the way a line points are the piece's own.
- found on the way: water has two heights, its own and its floor's; a clearance belongs to a thing as often as to its kind; a word that nothing reads (`room` for `keep`) has to be said, or an AI's map looks right and isn't.
- kerbs went across every crossing that grew. A strip asks now whether another street lies there.
- 2 January, tried in Bat That Ori: a rule on a layer filled the road's length, so hills at a quarter of the speed stood from 520 to 1280 where 130 to 320 is seen, and nothing said so. A layer has its own stretch now (`size` times `depth`, and a screen, `view`), its own pieces and its own walker: those round the player held the layer's things at the road's place, the same slip. `in` and `not` of a rule on a layer were not read at all; they are, in its lengths. A zone's step: the state by the hand, the box first, no words put together: 0.42 us to 0.15 for three, 4.2 to 0.9 for fifty, the same events over 120,000 chance steps.
- then a whole street made by hand (2.4 km, 295 things, 11 zones) flew on it, the same to the last bit as with the game's own reader, and its first part is in the tests. `on(x)` is asked several times a step and looked through every area each time: from the side the ends of the areas are in order now and the last stretch is remembered, 0.20 us to 0.03 with 15 areas, the same answers over 240,000 questions, right at the ends too.
- left out: lanes on streets that grew, plots, walking round things, a zone's events over a network, and any look: how a tree is drawn is the game's.
- not checked: a real browser or phone, Safari, Firefox, a whole game with it, map data as big as the taxi's.
- drawn by `fried-atlas` and `fried-minimap`, which went in before it with a stand-in of a world: 25,000 spots of three maps the same as the world says but for edges, and where a street crosses an area (`on` gives the area, the atlas draws the street; the docs say so).
- tests: `tests/fried-world.test.js` (30), `tests/map-maker-example.test.js` (5).
- gates run: see the pull request.
- consumers migrated: none.

## 135. Types for fried-mesh (0.96.0)
- id: 135
- date: 2027-01-02
- friction evidence: a strict check run straight on fried's type files stops at `addons/fried-maps.d.ts(2,27)`: no declaration for `./fried-mesh.js` (TS7016). Every app written in TypeScript that imports the maps, and checks strictly, meets it. fried's own types test didn't, since it never used the maps.
- change: `addons/fried-mesh.d.ts`. It imports nothing, so it can't lean on a file without types in its turn: the looks, maps, shadows and reflections it takes are told by the parts of them that it calls.
- `depth` and `ids` are null before the first picture, and the types say so.
- not changed: any JavaScript.
- tests: `tests/types/models.ts`, a scene with maps, shadows, reflections, a look, backing and the card, with three mistakes that have to be found; the names in `fried-mesh.d.ts` and `fried-maps.d.ts` are those the files export; and every type file beside an addon is checked strictly by itself, so the next one that leans on a file without types is found here.
- gates run: see the pull request.
- consumers migrated: none needed.

## 141. Names for the engines (0.97.0)
- id: 141
- date: 2027-01-02
- friction evidence: James wants fried more modular, with a name for each engine that a game imports as it needs it: band, fall, flow, burn, drive, and, agreed on 2 January, land, glow and clay. Sixty files in `addons/` say what each does, and not which belong together.
- change: eight files, `addons/fried.band.js` and so on, each nothing but `export * from` its parts, with types where the parts have them. No part moved, so every app and its copies go on as they are.
- what stands behind a door is what nearly everybody who wants the name uses. With everything that belongs to it `fried.glow` would weigh 88 KB packed in place of 36, and `fried.clay` 116 in place of 62. A part can come in later, but never go out again. The ship parts, blasts, bursts, currents and the map parts that came in while this was a draft are behind their doors; `fried-world-mesh` stands beside `fried.land`, as it brings the 3D renderer (37 KB more, served as files).
- not one list of all names, loaded by a function of fried's: tried in a scratch copy, a bundler stops at the first name an app hasn't copied, and with a path put together while running it packs them all. The browser's own `import()` does it, and asked twice it fetches once.
- not `import "fried.band"`: neither Node nor a bundler finds it without settings of the app's own.
- `export *` drops a word that two parts share, without a sound. `BODY`, `box`, `dice`, `stepAngle`, `slugify` and `createRelief` are each in two files of fried's today, none behind one door. Types can clash as well: `Flow` is in `fried-body` and in `fried-float`, so `fried.fall` keeps the body's and calls the water's `WaterFlow`. The type check stops at the next such pair. A test watches it, and that no part imports a door.
- `fried-riff` was going to be `fried-band`, one sign away from the door. It was called something else before it came in.
- measured for one thing out of each name, by its part's own file and by the door (`esbuild`, minified, packed; start-up cold in Node): 0 to 1.7 KB more in a built page (3.9 KB for all eight, on 73), and 0 to 3.5 ms (2 ms for all eight, on 27). `esbuild` leaves out what isn't used, but not the tables that are made as a file starts.
- measured on 27 of fried's own example pages, built with every import that could go through a door going through it: all build, 0 to 6% heavier, `examples/traffic` 9%, as it takes drivers and gets the engine.
- files served as they are cost more: everything behind the door, and one more trip, 0.07 to 0.5 s a name on a slow line, 0.8 s for all eight (150 ms there and back, 200 KB a second), worked out. Hence the advice to take a part's own file where kilobytes count.
- not checked: a real browser or phone.
- tests: `tests/fried-names.test.js` (5), a consumer in `tests/types/names.ts`; `tests/docs-truth.test.js` follows `export *`, `tests/fried-sync.test.js` copies each name with `needs`, and three tests that no module knows of `fried-engine`, `fried-far` and `fried-shadows` leave the doors out: they look at who would bring them unasked.
- gates run: see the pull request.
- consumers migrated: none.

## 155. What things are made of (0.98.0)
- id: 155
- date: 2027-01-02
- friction evidence: James: "like a library of materials would be really cool, because then it has its own set of rules, like its strength, its buoyancy, its weight, that kind of thing. So it would actually make sense to have different materials." Four modules and two games each had a number of their own for wood: 600, 720 and 330 kg/m³, 8000 and 3000 for what it costs to break.
- change: `addons/fried-materials.js`, `addons/fried-materials-facts.js`, `examples/materials/`; `examples/ship/` reads from it.
- why other modules don't import it: a game without it would load the table for nothing. It hands out plain fields that `fried-solid`, `fried-break`, `fried-float` and `fried-body` read already.
- why the sources are a file of their own: they are bigger than the numbers, and only who doubts one needs them. The test ties the two together: each number has its line there and lies in its own range.
- why buoyancy is no number: it follows from the weight and the liquid. A second number could only disagree.
- found on the way: `tough` on a thing of one part was dropped by `solids.add`, so a single plank never broke. With `stuff` beside it it is kept; without, all is as it was, since crates that games drop today would begin to break.
- found on the way: two that can both break share a blow half and half, so an iron ball with a toughness of its own burst on a wooden deck. `ball` gives none.
- behind `fried.fall`, since a game with things in it has use for what they are made of. Measured with `esbuild`, minified, packed: a game that takes `createBodies` by that name gets 11,695 bytes, as before, because the table is marked pure; unmarked it was 12,329. Files served as they are: 3.7 KB more on 54. The facts stand beside the door.
- estimates: 42 of 130 numbers, each marked. Most are grip and bounce of soft metals and stone, and toughness of woods, scaled by weight from pitch pine's.
- not checked: a real browser, a real phone, how it sounds, any game with it.
- tests: `tests/fried-materials.test.js`, `tests/materials-page.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 156. A map to its edges (0.98.1)
- id: 156
- date: 2027-01-02
- friction evidence: the village, when it took up 0.97.0: a map of 720 by 720 in 56 x 22 characters, fitted, left the top 16 out, and a button that greys out at `unit >= most` never did.
- two faults in one. The distance at which all of a map is in view is hardly ever one of the steps, and the nearest step may be closer. And a picture begins at a whole character, so even at the right distance it may lie half a row off: with the village's map that didn't show, with one that begins at -360 and 23 rows it did.
- change, `createMapView`: `most` is the last step itself and takes the place of one that lies close to it, so no press of a button does next to nothing. `whole` keeps one character free only where the picture would be off. `fit` of a part of a map goes a step further out until all of it is in view.
- tried at random: 40,000 maps, sizes and turns, each fitted, zoomed out and fitted to a part. Before, nearly all lost some of an edge somewhere (a sliver counted); now none.
- not changed: a map pulled to its edge may still have up to half a character of it outside, as the picture moves by whole ones.
- `fried-minimap` had the second half of it (its `most` was never reached) and has the mend by itself.
- `fried-smooth`'s example called `slider` with a lowest and a highest, which it doesn't take; no other call in the docs or examples does.
- tests: one in `tests/fried-atlas.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 157. The first front (0.99.0)
- id: 157
- date: 2027-01-02
- friction evidence: James wants two faces for fried: the back, pre-built parts that an AI uses, and a front that a person uses. Until now each engine had a page to try things on, made by hand, and nothing set there could be kept.
- change: `addons/fried-front.js` (a front's numbers, its versions and its page), `addons/fried.fall.front.js` (physics: a list and a scene), `settings` in `tooling/fried-custom.mjs`, `examples/fall-front/`.
- a front is a list and a scene, so the next one is a file of data and a picture, and not another page. The list is written as the Forge writes settings, so that the Forge can show it one day.
- what is saved is only what isn't fried's own. When fried's own gets better, a version gets that too.
- the game's file is a cover (`export * from` the main one), and not a changed copy: nothing has to be joined when fried is updated.
- `float` is 1 in the game's file and in the scene. `fried-body` begins at 0, where everything sinks, and then the weight would say nothing in water.
- all on three canvases of characters, in the look of `fried-ornate`. Not `fried-gilt`'s pictures for CSS: then it could only be looked at in a browser, and a drawn picture of every size was wanted.
- found on the way: two sliders do nothing until there is squish, and two nothing where there's no air. They say so when they're turned.
- measured: a picture 0.2 ms, 0.8 with a slider in the hand, 13 to lay out the page anew (Node, 390 x 844 at three pixels to one; the canvas itself isn't in it). The page is 87 KB packed.
- not checked: a real browser, a real phone, a screen reader, how it sounds, any game with such a file.
- tests: `tests/fried-front.test.js`: every control pressed at twelve sizes; one more in `tests/fried-custom.test.js`.

## 158. A sea that is drawn and ridden by the same sum (0.100.0)
- id: 158
- date: 2027-01-02
- friction evidence: James, for What Floats: "We want to try and find a way to use Fried to always have it very performant and optimized. The 3D element, the camera that moves, the flotsam, debris, collision, destructibility, the waves, the currents [...] everything." Second on that game's list of needs, after the materials: one `level(x, z)` for the drawn sheet and for the force that floats a hull. Its own trial had two sines, as fast as the game liked.
- change: `addons/fried-sea.js`, `addons/fried-sea-mesh.js`, `examples/sea/`; `fried.flow` hands on the first.
- why a sum of waves and not a simulation: it can be asked anywhere, at any moment, by anybody, at the same cost, and two players get the same answer. A sheet that is worked out step by step (`fried-fluid`) has an edge, a size and a past.
- why corners don't move sideways (Gerstner): then the height at (x, z) is no longer one sum but a search, and hull and picture would differ by what the search misses. Crests are sharpened by a second wave of half the length instead, as Stokes worked it out.
- why two files: a game that only reckons, or a server, needs no camera. `fried-sea` imports nothing.
- why its own sine, powers and logarithm: browsers differ in the last digit, and after an hour so would two seas.
- why the waves of a wind sit at fixed paces: then a rising wind makes the same waves grow, and a slider of winds needs no more than two or three extra ones at a time.
- found on the way: water worked out by depth under the surface as it stands now doesn't carry anything along. Measured from the longer waves that each one rides on, a leaf goes round and a little forward, as real ones do.
- found on the way: with light as steep as the real slopes the sea looked like a floor. `relief` 2 tilts it for the light alone.
- numbers: heights after JONSWAP (Hasselmann 1973), shape after Bretschneider, foam after Monahan and O'Muircheartaigh (1980); checked against the Met Office's Beaufort table.
- found before it went in: James, of What Floats' own sea on his phone: "Faraway rendering of the ascii makes this shape. We need to avoid that." This one had it too, worst from above: squares and diamonds, up to a fifth of a phone's picture wide. Three causes. Its triangles were laid in rings round the eye without asking how large they come out on the screen; each triangle and each patch of foam had one colour, so its own outline showed; and waves of less than three corners were drawn as longer ones that aren't there.
- mended by laying it in rows of the picture (each row of characters meets the water in a line, along which a character is as many metres wide throughout, so a row of spots is still one `line`), by cutting triangles where the colour or the foam changes, and by leaving out of a row each wave that turns more than a third between two spots or two rows. Rings that stay where they are in the world looked safer against shimmer; measured, a gliding eye sees less of it than before from four of five places and as little from the fifth, the spyglass.
- measured against the same picture drawn five times finer and averaged, phone size: in a storm from above it was 39 off (of 255) and is 20, from low down 29 and 9, and what is left is mostly foam too small to show.
- limits asked for, a picture: 0.8 ms on a phone, 0.2 on a PC. Measured in Node on a cloud machine: 0.2 for a phone's picture and 0.3 in a storm from low down, 0.5 to 0.7 for 320 x 90 characters. Taken times five for a phone that is 1 to 1.5.
- not checked: a real browser, a real phone, the graphics card, Safari, Firefox, any game with it.
- tests: `tests/fried-sea.test.js`, `tests/sea-page.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 159. The air after a blast (0.101.0)
- id: 159
- date: 2027-01-02
- friction evidence: James: "Make sure there's air pressure changes on explosions for that extra oomph, customizable to be more slow so it's more arcady". `fried-blast`'s own docs said "nothing is sucked back after it".
- change: `addons/fried-pressure.js`; `drawAir`, `breath` and `slow` in `fried-burst`; `rush` in `fried-foley`; `examples/blast/`.
- why a module of its own: it reads `blasts.list` and uses `shove`, and `fried-blast` didn't change by a letter. So a game that has blasts today can't get another path from it. It stands beside the door `fried.fall`, as few want it.
- why `slow` is one number: a wave has a length. Slow its front and everything in it takes longer by itself, so speed is enough to say how slow. Only the pull and how long it lasts are helped along besides, as a pull as weak as in life is hardly seen.
- why kPa stay as in life at any `slow`: a game sets once at what pressure a window goes, and then plays with the slider.
- the pull is asked anew at every step from where a thing is then, and nothing is kept for each thing: no rubbish, and pieces that come about meanwhile are pulled as well. How much of it is through is known exactly at any moment, so the length of a step doesn't matter.
- real: the cubic in time and the ratio of pull to push, `z / (z + 1.6)`, from four measured distances (Rigby and others, 2014, table 1).
- tried and given up: no limit on how fast it pulls. A ball of 0.6 kg went in at 20 m/s and out at the other side.
- found on the way: a sound that begins right under a full bang isn't played at all, since the bang has taken all the room. So `rush` is called once it is a third of the way in.
- flashes: counted by luma in blocks of 10 x 5 characters over a chain of three, with the air and without: blocks over three flashes in a second 0 to 3.4 % against 1.7 to 6 %.
- left out: water (a blast on or under it), things with corners turning in the pull, walls that throw it back, a front for it (`fried.fall.front`).
- not checked: a real browser, a real phone, how it sounds, any game with it.
- tests: `tests/fried-pressure.test.js`, and more in `tests/fried-burst.test.js`, `tests/fried-foley.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 160. A coast for the sea (0.102.0)
- id: 160
- date: 2027-01-02
- friction evidence: James: "Yes, the coast". What Floats keeps a sea of its own for its harbour: "a depth tint (pale over sand, dark in the channel), no water where there is land, and gusts as broad darker patches" (its fried-needs.md). `fried-sea`'s docs said "behind an island it is as rough as before it; no surf on a beach".
- change: `coast` and `deep` in `fried-sea`, `createGusts`; `shallows`, `clear`, `under`, `gusts` and `dark` in `fried-sea-mesh`; `examples/sea/land.js` and a button.
- why one question: a height at (x, z) is what a harbour written by hand, `fried-terrain` and `fried-world`'s `floor` all have. So the sea imports none of them.
- how: a net for each wave, laid along its way. Row by row as it runs in: how many turns it lags behind the same wave at sea, how much of its height it has, how sharp and how short it is, and the least room it has had for its height. At a spot the same sum as before reads the net. Nothing is kept from one step to the next, so any moment can be asked at once and two players see the same.
- why the net keeps the lag and not the wave: a 5 m wave would need a net of half metres. What the ground does to it changes slowly, and fits in squares of 4 to 12 m.
- real: height by Green's law, turning by Snell's, breaking at six tenths of the depth. At the edge of a shadow 0.65 to 0.7 of the height, as in Goda's tables for a real sea.
- tried and given up: to cap the height by the depth at the spot alone. Behind a bar, and behind an island with a shelf round it, the waves that had broken were all back. Foam as a yes or no at each corner, and by how many times too high a wave is: both gave white squares. It goes by the depth now, so its edge follows the ground.
- kept apart: no coast, no cost. One test at the top of each question, and the old sum below it, unchanged.
- left out, and what it would cost: water that runs up the beach and back (about as much again as the foam, and a moving waterline for the drawn land to agree with); waves thrown back by a wall (a second net for each wave, twice the time near it); a current that the surf drives along the shore.
- measured: in Node on a cloud machine, see the docs. 72 x 50 characters 0.3 ms against 0.055 for the open sea from the same eye, `level` 0.0004 against 0.00007.
- not checked: a real browser, a real phone, the graphics card, Safari, Firefox, the battle on this coast.
- tests: `tests/fried-sea.test.js`, `tests/sea-page.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 161. Cheaper characters, and the quicker of two ways (0.103.0)
- id: 161
- date: 2027-01-02
- friction evidence: James, on making characters cheaper to draw in fried so that every game gets it: "Yes, speed it up". What Floats' battle on his phone (Mali-G57): 75 to 95 ms a picture at 180 x 165 characters, of which the models' drawing 54; by the card pictures came 28 to 50 ms apart.
- change: `fried-mesh` works out a face once and not for each of its characters; `fried-painter` picks the processor or the card by timing both; `fried-card` paints without divisions of whole numbers, and writes what moves into four rooms in turn.
- a guess that was wrong: that sending changed rows to the canvas in many pieces was what took the time. On his phone it takes 1 to 2 ms, in one piece or in fourteen. Working out the characters is what takes it.
- why by timing and not by a rule: at 72 x 34 characters his phone is quicker without the card, at 180 x 165 it was three times as quick with it at 4 PM and a tenth quicker at 4:50 PM. A number that holds for that phone holds for no other.
- why by the time between pictures: a call to the card comes back before the card has begun. Only the next picture's coming says when it was done.
- why it looks again: in the same battle at 120 x 110 characters his phone brought pictures 43 ms apart by the processor and 34 by the card at 4:25 PM, and 18 and 30 at 4:50 PM. One timing at the start would have been wrong for half of that. So the two draw by turns, each turn is held against the one beside it, and while pictures don't come smoothly the question is asked again, less often the longer the answer stays.
- a test that flattered the card: the first drawing test handed the card a new object for the same model in each of its twelve pictures, so the card kept them all and was sent nothing. It brought pictures 17 ms apart at every size, and the battle 28 to 57. The battle sends some 24,000 triangles anew in every picture, 2.2 MB, and each time into a new room of 4 MB, which a browser fills with nothing first: 6.2 MB in all. With rooms in turn it is the 2.2.
- why the card wins a tie: both keep up with the screen then, and the card leaves the page its time for the game.
- kept the same: old and new drew 90 pictures of the battle, 1.1 million characters, in every look, with lamps, shadows and mirrors. None differed. A game's own `cell`, `pick` or `set` is still asked for each character.
- measured, his phone, 50 ships, before / after: 72 x 66 6.3 / 5.6 ms, 120 x 110 12 / 11, 155 x 141 19 / 16, 180 x 165 24 / 19. Cloud machine, sun alone: 72 x 66 1.4 / 1.2, 180 x 165 5.4 / 4.1; with two lamps 8.0 / 6.1.
- measured, the card on his phone, 50 moving ships in the smooth look, ms until a picture is finished, before / after: 72 x 66 28 / 20, 120 x 110 29 / 17, 180 x 165 33 / 21. Pictures came 17 ms apart both before and after; at 180 x 165 the slowest one in twenty went from 34 to 17. The painter chose the card at all three sizes, after 75 pictures.
- still open: why the battle brought pictures 39 ms apart by the card on his phone. The sending is part of it, not all: in the test the card of before was sent the ships too, and kept 17.
- not checked: any other phone or graphics card (Mesa's software card draws the same picture to the pixel); Safari, Firefox; any game on it.
- tests: `tests/fried-painter.test.js`, `tests/fried-mesh.test.js`, `tests/fried-card.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 162. Hulls in 3D (0.104.0)
- id: 162
- date: 2027-01-02
- friction evidence: James: "I'd also like fried to have collision, destruction, buoyancy, currents. This will come in, handy in "what floats" a pirate game", and "Yes, the hulls" to ships built from parts that flood, heel and break, shared by any game. `fried-solid`, `fried-float` and `fried-break` are seen from the side; What Floats had built its own in 3D (its fried-needs.md, systems 3 to 5) and holds up a version of it that any game could use.
- change: `fried-hulls`, `fried-shipyard`, `fried-shot`, `fried-hulls-mesh`, `examples/hulls/`.
- start: What Floats' own working version. Kept of it: parts and seams in joules, hinges where a seam is nearly worn through, cells and rooms, a list of parts as plain data. Nothing in fried knows what a pirate is: a list names its stuff by `fried-materials`, and there is no second table.
- why one body for a whole ship: two hundred boxes held by joints would cost a hundred times as much and never lie still. So a ship is one thing until a seam goes, and only then are its parts looked at.
- different from it, on purpose:
  - a blast goes outwards over the steps, `batch` parts in each (360 kg in a sloop: 28 ms in one step there, 4 to 8 in the worst here);
  - cargo in a dry hold takes up room in it and isn't pushed up a second time, so a sloop lies 25 cm deeper, as her weight says;
  - a ball goes on from where it comes out: where two planks lie over each other it met them in turns, up to 17 holes from one ball, and ships went down three times too fast;
  - bending is what is left when all of her speeds up together, so that a wave that only lifts her strains nothing;
  - where the parts of a body are is worked out only for who asks: twelve ships at sea cost what three did.
- found by the tests, and mended: (1) crates in a heap trembled and fell over in ten seconds. Contacts start from what held a step ago now, a face that lies all but flat bears on its four corners, and what sleeps holds what lies on it; (2) a joint worked its three directions out one by one and pumped a light spar up to 60 m/s: all three at once now; (3) the same for the water on the end of something long and light; (4) a thing that woke in the middle of a step was pushed as if it weighed nothing. After these 200 battles of 25 seconds with nothing flying off.
- found by James, on the first page: "I struggle still to see the cannonballs, and methinks the test is weird doesn't know what fire does". Every test passed: a ball was in the numbers and in no picture, and the button said a word that only its maker understood. So: `pace`, for a ball that can be followed and does the same damage; `createShotMesh`, never smaller than a character or two; a gun on a raft in the picture; the spot that is hit lights up and its hole stays dark; a line of words that says what was hit and whether water comes in. One test now follows a shot from the gun to the hole through the picture itself, at five sizes. The rule to keep: test that a person can see what a button did, not only that it did it.
- tuned, without a source: how much of powder's work breaks things, seams, how much of its wood's strength a built hull has, splinters. Set so that whole ships carry any sea, and shot ones take the quarter of an hour that real ones did.
- left out: wind on sails (a game's own, by `kick`), seams that leak before they part, water that sloshes, a wake, ships pushing water at each other, far ships drawn plainer, saving a ship that is half sunk.
- measured: in Node on a cloud machine, see the docs.
- not checked: a real browser, a real phone, the graphics card, Safari, Firefox, What Floats' battle on it.
- tests: `tests/fried-hulls.test.js`, `tests/hulls-page.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 163. Physics says what it sounds like (0.105.0)
- id: 163
- date: 2027-01-02
- friction evidence: James: "whenever anything were to use physics like burning, fluids, collision, destruction, stuff like that, we would build a arcade kind of thing to it", "behind every cannonball flies the word boom, kind of like a trail", "Instead of showing those lines, it actually just generates the word", and "always keep performance as the main aim of the game". Before it: "circle to show selected things".
- change: new addons `fried-board`, `fried-pops`, `fried-comic`, `fried-rings`; `examples/comic/`. Nothing else is touched.
- why four: a game can want big words without physics, or a ring without words. `fried-comic` knows physics and no game; `fried-pops` knows words and no physics; `fried-board` only letters.
- why one event: what, where, how hard and of what are known where a thing is hit. From those four come the word, its size and colour, and what `fried-foley` is told. The material is asked of `fried-materials`; there is no second table.
- why a second canvas: a word in the game's own characters would be as coarse as they are (72 x 39 on a phone), and have to be drawn by both renderers. Over it, it is one way for both, and the picture isn't drawn again for it.
- how big: the fourth root of the energy, in metres. A clink and a broadside are eight powers of ten apart; the fourth root makes that a hundred. Metres, so that near and far take care of themselves.
- tried and given up: letters drawn by the text outline of `fried-grid`'s sprites (slow in a browser, and not made of characters); what flies heard at a fiftieth of its energy (WHEEE filled the screen; it is three thousandths); a thick dark ring (it hid the ship); a dark cannonball (not to be seen on a dark sea, so in the example it glows).
- left out: health bars, arrows at the edge, scores and combos: the next draft. An ear by material: `fried-foley` has a thud, a splash, a boom and one ring, and no crack or tinkle; `fried-materials` doesn't say whether a thing is hollow, so a part says `rings: true`.
- measured: in Node on a cloud machine with a pretended canvas, see the docs.
- flashes: counted by luminance in blocks of 30 x 30 CSS pixels over eight seconds of the battle: 1.5 a second at most with the words, 1 without.
- not checked: a real browser, a real phone, the graphics card, Safari, Firefox, how word and sound go together, the battle of What Floats.
- tests: `tests/fried-comic.test.js`, `tests/comic-page.test.js`, `tests/types/comic.ts`.
- gates run: see the pull request.
- consumers migrated: none.

## 166. A camera of fried's own (0.110.0)
- id: 166
- date: 2027-01-02
- friction evidence: James: "I'd also love fried to have a stronger zoom capability by itself, the fried.camera,and have smooth non snap camera, close and not too far, but alot of functionality offered". Six examples and What Floats each had a camera of their own: a pinch that forgot where the fingers were, three fixed zooms that it snapped to, and a tilt by two fingers written by hand twice.
- change: new addons `fried-camera` (where the eye is), `fried-camera-hands` (fingers, mouse, keys), the door `fried.camera`; `fried-pointer` says where the two fingers of a pinch are, when it begins and ends, and can let the finger that stays go on; `examples/camera/`.
- why two files: a cut scene, a gun camera or a game with a pad wants the eye without the hands. All the geometry is in the eye (`grab`, `pull`, `drop`), so a game with a pointer of its own can have the same feel.
- why what is held is a spot of the world and not a movement of the screen: added up movement drifts, and with a tilted camera a pixel at the top is further than one at the foot. So the spot under the fingers is remembered, and in every picture the eye is put where that spot lies under them.
- why time and not pictures: each move is a sum of the time that has passed (nearer by a share of what is left, or a way of so many seconds), so 20 and 144 pictures a second agree to a millionth.
- why smooth from the start, where the rest of fried starts at 8-bit: he asked for that in so many words. `smooth` takes a fried-smooth setting for who wants the steps.
- a zoom doesn't run on when it is let go, a pull does: fingers that lift from a pinch never lift together, and what they did last says nothing.
- a long way is flown higher up and down again, by the shortest way between two views (van Wijk and Nuij, 2003), eased at both ends.
- found on the way: a zoom to a ship went to the water behind her, so `pick` says what the picture itself has there; and two fingers that are read one event at a time look like a pinch when they slide together, so they are read once a picture.
- found by James on his phone, the same evening: "Sail with her drag and hold causes camera stutter". With a camera that turns with a ship, each word from the finger set the turn back to where it was when she was taken hold of, and the step after it added all that she had turned since, once more each time: up to 18 degrees to and fro at 90 pictures a second. The test had a ship that stood still while she was pulled. Found beside it: a shiver of one or two pixels where the game goes sixty times a second and the screen ninety, and a jump when a finger comes down while the camera is still on its way.
- left out: walls between the eye and what it looks at, rolling the picture, two cameras in one, a path of many places.
- measured: in Node on a cloud machine, see the docs.
- not checked: a real browser on a computer, the graphics card, a touchpad, Safari, Firefox, What Floats on it.
- tests: `tests/fried-camera.test.js`, `tests/camera-page.test.js`, `tests/types/camera.ts`.
- gates run: see the pull request.
- consumers migrated: none.

## 172. The same pictures for less (0.107.0)
- id: 172
- date: 2027-01-02
- friction evidence: James: "Then I'd like you to do a optimization, performance, clarity, usability, modularity, a esthetic, ui, all modules pass please", and "always keep performance as the main aim of the game". What Floats named rubbish made in busy loops as the likeliest cause of its hitches.
- change: `fried-grid`, `fried-raster`, `fried-burst`, `fried-reflections`, `fried-mesh`, `fried-look`, `fried-march`, `fried-backing`, `fried-card`. No option, no name and no picture changes.
- found by running every example page without a browser and counting what each function throws away. Three causes made nearly all of it:
  - a number with a fraction handed to a function that the engine doesn't fold into its caller, given back by one, or kept in a variable that a closure shares, is a small object of its own (16 bytes). A hundred thousand characters a second make that megabytes. Such numbers now go by way of one shared `Float64Array`.
  - a function for every cell (`box(..., (i, dx, dy) => ...)`). The one who draws now goes through the cells himself.
  - object literals that begin with the same key and hold another kind of value in it: `{ at: 0.5 }` here and `{ at: [..] }` in a game made the engine box ours. The keys that are numbers no longer stand first.
- and time: `fill` on a typed array costs more than it saves below some forty pixels, and a picture of coloured cells is all such strips. Pixels in full ink are now first in a glyph's mask and are written without a sum.
- tried and dropped: passing over blanks whose ink alone changed (a third of the changed cells of a street, and no time saved).
- measured: in Node on a cloud machine with a pretended canvas. Pages, KB a picture, before and after: blast 891 and 57, reflections 482 and 153, panel 343 and 178, far-road 153 and 100.
- not checked: a real browser, a real phone, a real card. What sending the picture to the screen costs is the browser's and is as it was.
- tests: `tests/fried-same-picture.test.js` (pictures of 0.105.0 boiled down to a number each, and a limit on rubbish).
- gates run: see the pull request.
- consumers migrated: none.

## 173. Ground that keeps still under a drifting camera (0.106.0)
- id: 173
- date: 2027-01-02
- friction evidence: James saw the sand flicker in the battle of What Floats on his phone, with the graphics card and not with the processor. The game found the line: one flat square from 207.99 m and again from 208.01 m, and 88.9 % of the characters had other grain. It also counted 16 to 29 changes of way by `fried-painter` in 9,000 pictures at 28 to 60 ms.
- change: `fried-card` (the grain of `rules`), `fried-painter` (when it looks again), new `groundGrain` in `fried-mesh`.
- why it flickered: a patch of grain is twice as large from each of 13, 52, 104, 208 m on. Seen from the side that is a line far off that nobody notices. Seen straight down all ground is equally far, so all of it crossed the line together, to and fro with every sway.
- why dice and not a memory: each patch has its own distance at which it changes, a tenth or so on either side of the line, thrown from where it lies. So nothing has to be kept from picture to picture, both ways of drawing agree, and a drift of 2 cm changes one patch in a thousand.
- also: a floor at a whole number of steps of `high` and a wall at a whole number of patches were rounded up in one picture and down in the next. They are 0.02 and 0.002 to one side now.
- why the sum is public: it stood in three places outside the card, in examples and games that draw both ways.
- the painter: it held every window of 20 pictures against the pace at its last choice, and a phone's pace swings by half. Now against the slowest it came with the same answer, and the waits grow threefold.
- measured: on Mesa's software card, 120 x 110 characters, the camera 2 cm higher: 19 to 35 % of the characters changed at the six lines before, none now but at 13 m, where a dozen patches are in the picture and one changed. 71 scenes drawn by both ways agree as before.
- not checked: a real card, his phone, the battle itself.
- tests: `tests/fried-card.test.js`, `tests/fried-mesh.test.js`, `tests/fried-painter.test.js`.
- gates run: see the pull request.
- consumers migrated: none. The taxi's own twin of the old sum still matches the card but for patches near those lines, until it takes `groundGrain`.

## 174. The same physics for less (0.108.0)
- id: 174
- date: 2027-01-02
- friction evidence: James: "Then I'd like you to do a optimization, performance, clarity, usability, modularity, a esthetic, ui, all modules pass please". What Floats named rubbish made in busy loops as the likeliest cause of its hitches.
- change: `fried-solid`, `fried-hulls`, `fried-hulls-mesh`, `fried-break`, `fried-shipyard`. No sum changes.
- why a body cost so much to read: `fried-float` and `fried-break` hang notes of their own on bodies, in whatever order things happen, so a scene had up to fourteen makes of body. Reading a number with a fraction off such a mixture makes a small object each time, and the solver reads a dozen of them for each of some thousand contacts, eight times a step. Now every body has one make from the start, and while the slices run what moves is a row in one `Float64Array`. Nobody outside looks at a body in that time.
- the same in `fried-hulls`: numbers that the functions of one closure share are boxed when they are written. They are fields of one object now.
- found on the way, by trying each setting at 0, NaN and twice: see the changelog's "Fixed".
- looked at and left: `turnTo` stands letter for letter in `fried-solid`, `fried-float` and `fried-current`. A file for it would break every game that copies one of them by hand.
- not done: two hundred ships still cost 9 to 13 ms a step and picture on this machine, more than a phone has. That needs far ships that are stepped and drawn less often, as an option.
- measured: in Node on a cloud machine.
- not checked: a phone, What Floats' battle.
- tests: `tests/fried-same-sums.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 175. The same water for less (0.109.0)
- id: 175
- date: 2027-01-02
- friction evidence: James: "Then I'd like you to do a optimization, performance, clarity, usability, modularity, a esthetic, ui, all modules pass please". His pirate game draws `fried-sea` in every picture on a phone.
- change: `fried-sea`, `fried-sea-mesh`, `fried-fluid`, `fried-fire`, `fried-current`.
- why the cloth of the sea cost so much: each triangle went from function to function as twelve numbers, and each of those is a small object to clear away. The corners lie in one list now and the functions are told where in it.
- a flame is mostly cold cells, and a cold cell has nothing to cool. A fluid asks about walls only for what is carried out of its own character.
- why a warning and not an error for `NaN`: a game that has such a number somewhere plays on today until the water is gone. An error would stop it at a place where nothing could be seen before.
- cheaper still, and up to a game since it changes the picture: off a coast `grain: 8` halves the cloth's time, and with five waves it is less than half again.
- measured: in Node on a cloud machine.
- not checked: a phone, a browser, What Floats.
- tests: `tests/fried-same-water.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 176. The scene's order on the card (0.111.0)
- id: 176
- date: 2027-01-02
- friction evidence: on James's phone half the sand of What Floats turned to foam for about 33 ms, several times a second, only with the graphics card. The game's channel rebuilt it: the sea is laid anew every 0.2 s, comes to rest for three pictures at 90 a second, and is kept then.
- change: `fried-card` `gather` and `faces` go through the models in the scene's order, in runs of what is kept and what goes over; `fried-card` and `fried-reflections` write depth from a varying of their own, as `sqrt(sqrt(near / z))`.
- why the order: what was kept was drawn first. Of two faces that the depth can't tell apart the first one drawn shows, so which one that was changed with what was kept.
- why the fourth root: nearness alone uses a thousandth of the range at the place that is looked at, and less beyond. Held in 24 whole steps that is 13 bits at 5 km, with the root it is 19. In a 32 bit float both are finer than the corners are.
- why not `gl_FragCoord.w`: nothing promises how exact it is for this. The distance that the light step works with comes from the same number now.
- left alone: what throws shadows is drawn by kind as before, since the strongest counts there and not the first.
- measured: in Node on Mesa's software card. 400 models of which every other one moves: 400 calls for 201, 1.3 ms for 1.1. With 40 that move: 81 for 42, 0.95 for 0.87. All still: the same.
- measured on James's phone (Mali-G57, 2 January 2027), on a wall straight ahead and on land seen aslant, 5 km off: `gl_FragCoord.w` is good to 13 bits there, and depth made from it told 11 apart. A varying is good to 24 and 16, and depth told 20 and 16 apart. 60 layers of 360 x 330: 16.8 to 17.4 ms before, 17.6 to 18.9 now. The depth that the card works out by itself took 4.8 to 6.2 ms, at 13 bits: worth a look of its own.
- not checked: What Floats with this fried.
- tests: `tests/fried-card.test.js` (the order of the draws, and sand and sea in one plane, where either stands first).
- gates run: see the pull request.
- consumers migrated: none.

## 177. The panels' own faults (0.112.0)
- id: 177
- date: 2027-01-02
- friction evidence: James: "optimization, performance, clarity, usability, modularity, a esthetic, ui, all modules pass please", and of settings in December: "there's a lot of overflow. You really need to check everything, please." The settings screen and the tester's panel were read line by line and drawn at 280, 360, 390 and 1280 wide.
- change: `fried-front`, `fried-panel`, `fried-comic`, `fried-pops`, `fried-board`, `fried-rings`. Faults, and the same pictures for less. What a button looks like when it is chosen, off or under the mouse comes in a step of its own, for all panels and pages at once.
- why a long value goes under its name and isn't cut: a tester's figure is there to be read, and a cut one says nothing.
- why a tab reads the store before it writes, and doesn't listen for the others: a front that changed its list while somebody looks at it would move what they are about to press.
- measured: in Node on a cloud machine, canvases pretended.
- not checked: a phone, a browser, a screen reader.
- tests: `tests/fried-panels-mends.test.js`, `tests/fried-panel.test.js` (+2). All six new ones fail without the mends.
- gates run: see the pull request.
- consumers migrated: none.

## 178. Three faults of the camera, found by What Floats (0.113.0)
- id: 178
- date: 2027-01-02
- friction evidence: What Floats took `fried-camera` the evening it went in and measured it against its own. A flick crept for about 2.4 seconds, and the game stopped it by hand under 10 pixels a second; `turn: false` still turned with the right button and with Shift and the arrows; and there was no word for a double tap, so it used `twice: 1` and `onUp` with `press.second`.
- change: `fried-camera` (what runs on), `fried-camera-hands` (`turn`, `tilt`, new `onTwice`).
- why it crept: nearer by a share of what is left never arrives, and the last three pixels took a second. Now something holds it back by a steady 20 pixels a second as well, as a thing that slides is, so it has an end. The end is known from the start, so it is still the same at any number of pictures a second, and a land's edge still stops it.
- why not simply cut off under 10 pixels a second: that is a small jolt, and where it ends would hang on the picture rate.
- a flick goes some 20 to 30 pixels less far than before.
- why `onTwice` can give back false: a game often wants it for one place only (home again when close, closer when not).
- `turn: false` now also holds round a thing that is followed with `keep`: one finger then only tilts.
- measured: in Node, a flick of 1,080 pixels a second stands still after 1.26 s, where it took 2.46.
- not checked: a real browser, a phone, What Floats on it.
- tests: `tests/fried-camera.test.js`.
- gates run: see the pull request.
- consumers migrated: none.

## 179. The ornate look for a UI, as a setting (unreleased)
- id: 179
- date: 2027-01-02
- friction evidence: James, in Pivot, of its gold frames: "This will then be Fried's new kind of posture when it comes to UI. It'll be a native way to render a UI in this very ornate high fantasy style". In fried only the settings screen had it, drawn by code of its own; the tester's panel and a game's buttons were plain lines. He saw a picture of the panel in it, and said yes to taking it on.
- change: new `fried-plates`; `fried-grid-ui` (`ui.skin`, `off`, `fitText`, `ui.say`), `fried-panel` (`plates`, `ornate`), `fried-front` (`ornate`; its metal is `fried-plates`' now), `examples/ornate-look`.
- why it is a skin and not a new UI: a game's buttons stay where and what they are, and one line puts the metal on or takes it off while it runs.
- why the panel is handed the metal and doesn't import it: five games carry a copy of the panel. None of them needs a new file, and none loads more.
- why the words are brighter than in the picture he saw: on a button that isn't chosen they were darker than today's. They are at 11.7 to 1 now, today's at 10.9.
- why one picture for all lengths of a button: the panel took twice as long to open, for carving every button anew. A page of thirty carves two or three, and keeps them while the panel is shut.
- measured: in Node on a cloud machine with real canvases, 360 x 780 at 3.00: first opening 50 to 65 ms, 25 to 30 without; the next time 10 in both; a list that scrolls 9 ms a picture, 2.4 without; the settings screen with a slider in the hand the same in both.
- not checked: a phone, a browser, a screen reader.
- tests: `tests/fried-plates.test.js` (8). With the look off every picture is the same as before: the settings screen at five sizes (22 pictures), the panel at 280, 360 and 390.
- gates run: see the pull request.
- consumers migrated: none needed: the look starts off.
