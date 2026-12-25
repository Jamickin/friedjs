#!/bin/bash

# ==============================================================================
# Fried.js Quick-Start Installer
#
#   ./create-fried-app.sh [project-name]              asks what to include
#   ./create-fried-app.sh my-app --db --router --ai   asks nothing
#
#   --db       what the app keeps survives a reload (IndexedDB)
#   --virtual  a list of thousands of rows that stays quick
#   --router   pages with addresses of their own
#   --ai       the patcher, the map and the API docs, for an AI session
#   --shopify  the tools for Shopify theme files
#   --bare     none of these
#
# Makes a small working app (a list to add to, tick and clear, sized for a
# phone) from fried's own files; no build step, nothing to install to run it.
# ==============================================================================

PROJECT_NAME=""
ASK=1
INC_DB=n; INC_VIRTUAL=n; INC_ROUTER=n; INC_AI=n; INC_SHOPIFY=n
for arg in "$@"; do
  case "$arg" in
    --db) INC_DB=y; ASK= ;;
    --virtual) INC_VIRTUAL=y; ASK= ;;
    --router) INC_ROUTER=y; ASK= ;;
    --ai) INC_AI=y; ASK= ;;
    --shopify) INC_SHOPIFY=y; ASK= ;;
    --bare) ASK= ;;
    -h|--help) sed -n '3,19p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "❌ $arg isn't an option. There are --db, --virtual, --router, --ai, --shopify and --bare."; exit 2 ;;
    *) if [ -n "$PROJECT_NAME" ]; then echo "❌ One project name, please: \"$PROJECT_NAME\" or \"$arg\"?"; exit 2; fi; PROJECT_NAME="$arg" ;;
  esac
done
PROJECT_NAME=${PROJECT_NAME:-"my-fried-app"}

# (Never over an app that is there: app.js and index.html would be written anew.)
for f in app.js index.html fried.js package.json; do
  if [ -e "$PROJECT_NAME/$f" ]; then
    echo "❌ \"$PROJECT_NAME\" already has $f. Pick another name, or move that folder away first. Nothing was changed."
    exit 1
  fi
done

if [ -n "$ASK" ]; then
  echo "📦 What should $PROJECT_NAME include?"
  read -r -p "Keep its data in the browser (database)? (y/n): " INC_DB
  read -r -p "A list of thousands of rows (virtual scroller)? (y/n): " INC_VIRTUAL
  read -r -p "Pages with addresses (hash router)? (y/n): " INC_ROUTER
  read -r -p "Tools for an AI session (patcher, map, docs)? (y/n): " INC_AI
  read -r -p "Shopify theme tools? (y/n): " INC_SHOPIFY
  echo ""
fi
yes() { [[ "$1" =~ ^[Yy] ]]; }

echo "🚀 Making $PROJECT_NAME..."
mkdir -p "$PROJECT_NAME" && cd "$PROJECT_NAME" || exit 1

# One file from FriedJS on GitHub. -f makes a missing file an error: without
# it the page saying "404: Not Found" was saved as the file.
fetch() {
  mkdir -p "$(dirname "$1")"
  if ! curl -fsSL "https://raw.githubusercontent.com/Jamickin/friedjs/main/$1" -o "$1"; then
    echo "❌ Could not download $1 (no connection, or FriedJS isn't public). The app isn't written yet; delete \"$PROJECT_NAME\" and try again."
    exit 1
  fi
}

# fried's files first: without them there is no app to write.
fetch fried.js
yes "$INC_DB" && fetch addons/fried-db.js
yes "$INC_VIRTUAL" && fetch addons/fried-virtual.js
yes "$INC_ROUTER" && fetch addons/fried-router.js
PACKAGES=""
if yes "$INC_AI"; then
  for f in CLAUDE.md docs/framework-api.md docs/known-limitations.md tooling/patcher.js tooling/friction-log.mjs tooling/check-keys.mjs tooling/fried-map.mjs; do fetch "$f"; done
  PACKAGES="\"acorn\": \"^8.11.0\", \"acorn-walk\": \"^8.3.5\", \"magic-string\": \"^0.30.0\","
fi
if yes "$INC_SHOPIFY"; then
  for f in shopify-injector.js shopify-patcher.js shopify-map.js ai-setup.js CLAUDE-SHOPIFY.md THEME-DB-TEMPLATE.md package.json; do fetch "addons/shopify/$f"; done
  cp addons/shopify/THEME-DB-TEMPLATE.md SHOPIFY-MASTER-KNOWLEDGE.md
  cat << 'KNOWLEDGE_EOF' >> SHOPIFY-MASTER-KNOWLEDGE.md

---
# 🧠 AI Agent Directives
**CRITICAL**: You must read this file before making any changes. Every time you learn a new convention about this Shopify theme, you MUST append it to this file so future agents (or your future self) retain the knowledge.
KNOWLEDGE_EOF
fi

# What the AI tools need, for npm install (the app itself needs nothing).
if [ -n "$PACKAGES" ]; then
  cat << PKG_EOF > package.json
{
  "name": "$(basename "$PROJECT_NAME" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n-' '-' | sed 's/^-*//')",
  "private": true,
  "type": "module",
  "scripts": { "map": "node tooling/fried-map.mjs", "check-keys": "node tooling/check-keys.mjs" },
  "dependencies": { ${PACKAGES%,} }
}
PKG_EOF
  grep -qs "^/*node_modules" .gitignore || { [ -s .gitignore ] && echo >> .gitignore; echo "node_modules/" >> .gitignore; }
fi

cat << 'HTML_EOF' > index.html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Things to do</title>
    <style>
      :root { --ground: #0f1418; --ink: #ece7da; --dim: #9a9688; --line: #3a4149; --accent: #f2b33d; color-scheme: dark; }
      * { box-sizing: border-box; }
      html, body { margin: 0; background: var(--ground); color: var(--ink); }
      body { font: 16px/1.4 ui-monospace, Menlo, Consolas, monospace; }
      #app { max-width: 40rem; margin: 0 auto; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="./app.js"></script>
  </body>
</html>
HTML_EOF

# app.js, from the parts that were asked for.
{
  echo 'import { mount, state, action, ui, css'"$(yes "$INC_DB" || echo ', uid')$(yes "$INC_VIRTUAL" && echo ', onRender')"' } from "./fried.js";'
  yes "$INC_DB" && echo 'import { createDatabase } from "./addons/fried-db.js";'
  yes "$INC_VIRTUAL" && echo 'import { createVirtualList } from "./addons/fried-virtual.js";'
  yes "$INC_ROUTER" && echo 'import { router, currentRoute } from "./addons/fried-router.js";'
  cat << 'APP_EOF'

const s = css({
  page: "display:flex;flex-direction:column;gap:12px",
  title: "font-size:20px;margin:8px 0 0",
  form: "display:flex;gap:8px",
  box: "flex:1;min-width:0;min-height:44px;padding:0 10px;font:inherit;color:var(--ink);background:var(--ground);border:1px solid var(--accent);border-radius:0",
  btn: "min-height:44px;min-width:44px;padding:0 12px;font:inherit;color:var(--ink);background:none;border:1px solid var(--line);border-radius:0;cursor:pointer",
  main: "background:var(--accent);color:var(--ground);border-color:var(--accent);font-weight:700",
  list: "list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px",
  row: "display:flex;gap:6px",
  name: "flex:1;min-width:0;padding:10px 12px;text-align:left;overflow-wrap:anywhere",
  done: "color:var(--dim);text-decoration:line-through",
  hint: "color:var(--dim);margin:0;overflow-wrap:anywhere",
APP_EOF
  yes "$INC_ROUTER" && cat << 'APP_EOF'
  nav: "display:flex;gap:6px",
  link: "display:flex;align-items:center;min-height:44px;padding:0 12px;color:var(--ink);text-decoration:none;border:1px solid var(--line)",
  here: "border-color:var(--accent);color:var(--accent)",
APP_EOF
  yes "$INC_VIRTUAL" && cat << 'APP_EOF'
  long: "height:50vh;overflow:auto;border:1px solid var(--line)",
  line: "height:44px;padding:0 12px;display:flex;align-items:center",
APP_EOF
  echo '});'
  echo ''
  if yes "$INC_DB"; then cat << 'APP_EOF'
// What the list holds, kept in this browser. (Its changes redraw the page
// themselves; insert gives each thing an id.)
const db = createDatabase("things-to-do", ["things"], {
  onError: () => { problem.value = "This browser couldn't save that."; },
});
const things = db.collections.things;
const problem = state("");
const draft = state("");

const setDraft = action("setDraft", (text) => { draft.value = text; });
const addThing = action("addThing", (e) => {
  e.preventDefault();                             // (a form reloads the page otherwise)
  const text = draft.value.trim();
  if (!text) return;
  things.insert({ text, done: false });
  draft.value = "";
});
const toggleThing = action("toggleThing", (t) => { things.update(t.id, { done: !t.done }); });
const removeThing = action("removeThing", (t) => { things.remove(t.id); });
APP_EOF
  else cat << 'APP_EOF'
// What the list holds. State is changed by giving it a new value, never by
// changing the one it has: that is what redraws the page.
const things = state([]);
const draft = state("");

const setDraft = action("setDraft", (text) => { draft.value = text; });
const addThing = action("addThing", (e) => {
  e.preventDefault();                             // (a form reloads the page otherwise)
  const text = draft.value.trim();
  if (!text) return;
  things.value = [...things.value, { id: uid(), text, done: false }];
  draft.value = "";
});
const toggleThing = action("toggleThing", (t) => { things.value = things.value.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)); });
const removeThing = action("removeThing", (t) => { things.value = things.value.filter((x) => x.id !== t.id); });
APP_EOF
  fi
  cat << 'APP_EOF'

// One row. A named function with fixed keys inside, so a patch can find it.
function renderThing(t) {
  return ui("li", { key: t.id, class: s.row }, [
    ui("button", { key: "name", class: `${s.btn} ${s.name} ${t.done ? s.done : ""}`, "aria-pressed": t.done ? "true" : "false", onclick: () => toggleThing(t) }, [(t.done ? "[x] " : "[ ] ") + t.text]),
    ui("button", { key: "remove", class: s.btn, "aria-label": "Remove " + t.text, onclick: () => removeThing(t) }, ["×"]),
  ]);
}

function homePage() {
  const left = things.value.filter((t) => !t.done).length;
  return ui("main", { key: "home", class: s.page }, [
    ui("h1", { key: "title", class: s.title }, ["Things to do"]),
    ui("form", { key: "form", class: s.form, onsubmit: addThing }, [
      ui("input", { key: "box", class: s.box, value: draft.value, placeholder: "Something to do", "aria-label": "Something to do", enterkeyhint: "done", autocomplete: "off", oninput: (e) => setDraft(e.target.value) }),
      ui("button", { key: "add", class: `${s.btn} ${s.main}`, type: "submit" }, ["Add"]),
    ]),
    ui("p", { key: "count", class: s.hint }, [things.value.length ? `${left} of ${things.value.length} left` : "Nothing yet. Add the first one."]),
APP_EOF
  yes "$INC_DB" && echo '    problem.value ? ui("p", { key: "problem", class: s.hint, role: "alert" }, [problem.value]) : null,'
  cat << 'APP_EOF'
    ui("ul", { key: "list", class: s.list }, things.value.map(renderThing)),
APP_EOF
  yes "$INC_VIRTUAL" && ! yes "$INC_ROUTER" && echo '    longList(),'
  echo '  ]);'
  echo '}'
  yes "$INC_VIRTUAL" && cat << 'APP_EOF'

// Ten thousand rows, of which only those in view are on the page.
const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i, text: `Row ${i + 1}` }));
const windowed = createVirtualList({ itemHeight: 44 });
let longEl = null;
onRender(() => { if (longEl?.isConnected) windowed.attach(longEl); });

function renderLine(r) {
  return ui("div", { key: r.id, class: s.line }, [r.text]);
}

function longList() {
  const v = windowed.slice(rows);
  return ui("div", { key: "long", class: s.long, tabIndex: 0, "aria-label": "Ten thousand rows", ref: (el) => { longEl = el; } }, [
    ui("div", { key: "window", style: `padding-top:${v.top}px;padding-bottom:${v.bottom}px` }, v.rows.map(renderLine)),
  ]);
}
APP_EOF
  if yes "$INC_ROUTER"; then
    cat << 'APP_EOF'

function aboutPage() {
  return ui("main", { key: "about", class: s.page }, [
    ui("h1", { key: "title", class: s.title }, ["About"]),
    ui("p", { key: "text", class: s.hint }, ["A page of its own at #/about. Give a page an address by adding it to routes."]),
  ]);
}

function lostPage() {
  return ui("main", { key: "lost", class: s.page }, [
    ui("h1", { key: "title", class: s.title }, ["No page here"]),
  ]);
}

const routes = {
  "/": homePage,
APP_EOF
    yes "$INC_VIRTUAL" && echo '  "/rows": () => ui("main", { key: "rows", class: s.page }, [ui("h1", { key: "title", class: s.title }, ["Ten thousand rows"]), longList()]),'
    cat << 'APP_EOF'
  "/about": aboutPage,
  "*": lostPage,
};

function link(to, text) {
  const here = currentRoute.value === to;
  return ui("a", { key: "to-" + to, class: `${s.link} ${here ? s.here : ""}`, href: "#" + to, "aria-current": here ? "page" : null }, [text]);
}

function App() {
  return ui("div", { key: "page", class: s.page }, [
    ui("nav", { key: "nav", class: s.nav }, [
      link("/", "Home"),
APP_EOF
    yes "$INC_VIRTUAL" && echo '      link("/rows", "Rows"),'
    cat << 'APP_EOF'
      link("/about", "About"),
    ]),
    router(routes),
  ]);
}

mount(App, document.getElementById("app"));
APP_EOF
  else
    echo ''
    echo 'mount(homePage, document.getElementById("app"));'
  fi
  yes "$INC_DB" && echo 'db.init().catch(() => { problem.value = "This browser keeps nothing for this page: the list is gone when you close it."; });   // what was kept last time'
} > app.js

echo ""
echo "✅ Done. To run it:"
echo "   cd $PROJECT_NAME"
[ -n "$PACKAGES" ] && echo "   npm install                    (only for the AI tools)"
echo "   python3 -m http.server 8080    (or npx serve . -l 8080)"
echo "   then open http://localhost:8080, or on a phone on the same Wi-Fi"
echo "   this computer's address with :8080 after it."
yes "$INC_AI" && echo "   For an AI session: CLAUDE.md first, then docs/framework-api.md; npm run map -- app.js lists what is in the app."
yes "$INC_SHOPIFY" && echo "   Shopify: node addons/shopify/ai-setup.js <theme folder>, then addons/shopify/CLAUDE-SHOPIFY.md."
exit 0
