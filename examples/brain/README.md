# fried brain

A work log across projects, kept so an AI session can pick up where the
last one stopped. Built on `addons/fried-brain.js`.

- `index.html`, `app.js`, `view.js`: the page, phone first. Pick a project
  along the top; **Briefing** is what a session reads before it starts
  (2,000, 6,000 or 12,000 characters), **Log** every entry newest first,
  **Find** a keyword search, **Add** a new entry. Export and import the log
  at the bottom.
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
`PORT` (4848) and `HOST` (127.0.0.1, this computer only) the address. The
token is made once and kept beside the file in `brain.token`, or set with
`BRAIN_TOKEN`.

## For Claude Code

```
claude mcp add brain -- node /path/to/friedjs/examples/brain/mcp.mjs
```

The session gets `brain_context` (pass the project or its working folder),
`brain_search`, `brain_list`, `brain_show`, `brain_overview`,
`brain_projects`, `brain_changes`, and `brain_add`, `brain_update`,
`brain_project` to write. `BRAIN_READ_ONLY=1` leaves out the three that
write. It reads the file again before each call when another process has
added to it, so the page's server and any number of sessions can share one
file.

## What it doesn't do yet

- The page served by `server.mjs` picks up what sessions wrote every 15
  seconds, but not an entry a session deleted until the page is reloaded.
- The page shows an entry's text as written; markdown isn't drawn.
- Pivot's brain (its `pivot_brain_*` tools) keeps the same five kinds of
  entry with the same fields, so a JSONL export of its entries should read
  in with Import log; that hasn't been tried on a real file. Nothing here
  syncs with Pivot.
