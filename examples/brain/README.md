# fried brain

A work log across projects, kept so an AI session can pick up where the
last one stopped. Built on `addons/fried-brain.js`.

- `index.html`, `app.js`, `view.js`: the page, phone first. Pick a project
  along the top; **Briefing** is what a session reads before it starts
  (2,000, 6,000 or 12,000 characters), **Log** every entry newest first,
  **Find** a keyword search, **Add** a new entry. Export and import the log
  at the bottom.
- `remote.js`: the page's side of the server: nothing shows as saved until
  the server says it is in the file.
- `samples.js`: what the page starts with when it has no brain of its own.
- `store.mjs`: the brain in one append-only JSONL file (Node).
- `server.mjs`: serves the page and the brain from that file on this
  computer, behind a token.
- `mcp.mjs`: the brain's tools as an MCP server over stdio, on the same
  file, for Claude Code or any MCP client.
- `build.mjs`: the page as one HTML file (`dist/index.html`), for a preview.

## Where the brain lives

Opened anywhere on its own, the page keeps its brain in that browser
(IndexedDB) and starts from the sample. Served by `server.mjs` and opened
with its token, it reads and writes the file the sessions use:

```
node examples/brain/server.mjs       # prints the address to open, with its token
```

`BRAIN_FILE` sets the file (`~/.fried-brain/brain.jsonl` by default),
`PORT` (4848) and `HOST` (127.0.0.1, this computer only) the address. With
`HOST=0.0.0.0` a phone on the same Wi-Fi can open it too, at the addresses it
prints; the token is still needed, but it travels unencrypted, so only do
that on a network you trust. The token is made once and kept beside the file in `brain.token`, or set with
`BRAIN_TOKEN`; opened without it, or with a wrong one, the page asks for it.

## What keeps the file safe

- Opening and reading never write to it. If the file goes away while a
  session or the server has it open, the next write puts all of it back.
- A write takes a lock (`brain.jsonl.lock`), reads what others added, then
  adds its lines in one go. A lock whose process has gone, or older than 30
  seconds, is taken over. Copies of `store.mjs` from before this don't take
  the lock: restart every session and server that uses the file.
- A line cut short by a crash is counted and skipped, the page and the
  sessions are told, and the next write starts on a new line. Compacting moves such lines to `brain.jsonl.unreadable`.
- The page sends only the fields it changed. When someone changed the same
  one meanwhile, nothing is overwritten: the page says so and shows theirs.
- An import with one bad record takes nothing, and says which.

## For Claude Code

```
claude mcp add brain -- node /path/to/friedjs/examples/brain/mcp.mjs
```

A session only writes when it is told to. A line in the project's CLAUDE.md
does it: "Call brain_context with this folder before you start, and
brain_add a session and a handoff before you stop."

The session gets `brain_context` (pass the project or its working folder),
`brain_search`, `brain_list`, `brain_show`, `brain_overview`,
`brain_projects`, `brain_changes`, and `brain_add`, `brain_update`,
`brain_project` to write. `BRAIN_READ_ONLY=1` leaves out the three that
write. A project first logged from its folder is found from that folder; to
have it found from others (another computer, a folder inside it), register
the end of the path once: `brain_project { project: "barter", paths:
["GitHub/barter"] }`. What another process has added to the file is read
before each call, so the page's server and any number of sessions can share
one file. With 100,000 lines in it a session starts in about 0.4 seconds
and a call after someone else's write takes less than a tenth of one.

## What it doesn't do yet

- The page served by `server.mjs` picks up what others wrote every 15
  seconds, not at once.
- The page shows an entry's text as written; markdown isn't drawn.
- Pivot's brain (its `pivot_brain_*` tools) keeps the same five kinds of
  entry with the same fields, so a JSONL export of its entries should read
  in with Import log; that hasn't been tried on a real file. Nothing here
  syncs with Pivot.
