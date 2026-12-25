#!/bin/bash

# ==============================================================================
# 🍟 Fried.js Quick-Start Interactive Installer
# Usage: ./create-fried-app.sh [project-name]
# ==============================================================================

PROJECT_NAME=${1:-"my-fried-app"}

echo "🚀 Creating new Fried.js app in $PROJECT_NAME..."
mkdir -p "$PROJECT_NAME/addons" "$PROJECT_NAME/tooling"
cd "$PROJECT_NAME" || exit 1

# One file from FriedJS on GitHub. -f makes a missing file an error: without
# it the page saying "404: Not Found" was saved as the file.
fetch() {
  if ! curl -fsSL "https://raw.githubusercontent.com/Jamickin/friedjs/main/$1" -o "$1"; then
    echo "❌ Could not download $1 (no connection, or FriedJS isn't public). Nothing else was done; \"$PROJECT_NAME\" is not finished."
    exit 1
  fi
}

echo ""
echo "📦 Customize your framework:"
read -p "Include local IndexedDB Database? (y/n): " INC_DB
read -p "Include Virtual Scroller (for 100k+ lists)? (y/n): " INC_VIRTUAL
read -p "Include Hash Router? (y/n): " INC_ROUTER
read -p "Include AI Patcher tooling? (y/n): " INC_AI
read -p "Include Shopify Theme AI tooling? (y/n): " INC_SHOPIFY
echo ""

echo "📄 Generating index.html..."
cat << 'HTMLEOF' > index.html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Fried.js App</title>
  <style>body { font-family: system-ui, sans-serif; padding: 2rem; background: #0f172a; color: #f8fafc; line-height: 1.6; } button { padding: 8px 16px; margin: 4px; cursor: pointer; background: #3b82f6; color: white; border: none; border-radius: 4px; } button:hover { background: #2563eb; } a { color: #60a5fa; text-decoration: none; margin-right: 12px; font-weight: bold; } a:hover { text-decoration: underline; }</style>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="./app.js"></script>
</body>
</html>
HTMLEOF

echo "📄 Generating app.js..."

# Start building app.js based on selections
echo 'import { mount, state, action, ui } from "./fried.js";' > app.js

if [[ "$INC_ROUTER" =~ ^[Yy]$ ]]; then
    echo 'import { router, navigate, currentRoute } from "./addons/fried-router.js";' >> app.js
fi
if [[ "$INC_DB" =~ ^[Yy]$ ]]; then
    echo 'import { createDatabase } from "./addons/fried-db.js";' >> app.js
fi

cat << 'APP_EOF' >> app.js

const count = state(0);
const increment = action("increment", () => { count.value++; });

APP_EOF

if [[ "$INC_DB" =~ ^[Yy]$ ]]; then
cat << 'APP_EOF' >> app.js
// Example DB setup
const db = createDatabase("FriedAppDB", ["users"]);
const users = db.collections.users;
db.init(); // reads what was saved on the last visit
const addUser = action("addUser", () => { 
  users.insert({ id: Date.now().toString(), name: "User " + Math.floor(Math.random() * 100) });
});
APP_EOF
fi

if [[ "$INC_ROUTER" =~ ^[Yy]$ ]]; then
cat << 'APP_EOF' >> app.js
// Setup Routes
const routes = {
  "/": () => ui("div", { key: "home" }, [
    ui("h2", { key: "title" }, "🏠 Home Page"),
    ui("p", { key: "desc" }, "Welcome to your new SPA!"),
    ui("button", { key: "btn", onclick: increment }, `Counter: ${count.value}`),
  ]),
  "/about": () => ui("div", { key: "about" }, [
    ui("h2", { key: "title" }, "📖 About Page"),
    ui("p", { key: "desc" }, "This page was rendered perfectly without hitting a server.")
  ]),
  "*": () => ui("div", { key: "404" }, "404 - Not Found")
};

mount(() => {
  return ui("div", { key: "root" }, [
    ui("h1", { key: "title" }, "Fried.js 🍟"),
    ui("nav", { key: "nav", style: "margin-bottom: 2rem; padding-bottom: 1rem; border-bottom: 1px solid #334155;" }, [
      ui("a", { key: "link-home", href: "#/", onclick: (e) => { e.preventDefault(); navigate("/"); } }, "Home"),
      ui("a", { key: "link-about", href: "#/about", onclick: (e) => { e.preventDefault(); navigate("/about"); } }, "About")
    ]),
    router(routes)
  ]);
}, document.getElementById("app"));
APP_EOF
else
cat << 'APP_EOF' >> app.js
mount(() => {
  return ui("div", { key: "root" }, [
    ui("h1", { key: "title" }, "Welcome to Fried.js 🍟"),
    ui("button", { key: "btn", onclick: increment }, `Count: ${count.value}`)
  ]);
}, document.getElementById("app"));
APP_EOF
fi

echo "📥 Fetching core framework from GitHub..."
fetch fried.js

if [[ "$INC_DB" =~ ^[Yy]$ ]]; then
    echo "➕ Downloading Database module..."
    fetch addons/fried-db.js
fi

if [[ "$INC_VIRTUAL" =~ ^[Yy]$ ]]; then
    echo "➕ Downloading Virtual Scroller module..."
    fetch addons/fried-virtual.js
fi

if [[ "$INC_ROUTER" =~ ^[Yy]$ ]]; then
    echo "➕ Downloading Hash Router module..."
    fetch addons/fried-router.js
fi

if [[ "$INC_AI" =~ ^[Yy]$ ]]; then
    echo "➕ Downloading AI Tooling..."
    fetch tooling/patcher.js
    fetch tooling/friction-log.mjs
    
    echo "📄 Downloading AI Instructions and scripts..."
    fetch CLAUDE.md
    fetch tooling/check-keys.mjs
    fetch tooling/fried-map.mjs
    PACKAGES="$PACKAGES \"acorn\": \"^8.11.0\", \"acorn-walk\": \"^8.3.5\", \"magic-string\": \"^0.30.0\","
fi

if [[ "$INC_SHOPIFY" =~ ^[Yy]$ ]]; then
    echo "🛍️ Downloading Shopify AI Tooling..."
    mkdir -p addons/shopify
    fetch addons/shopify/shopify-injector.js
    fetch addons/shopify/shopify-patcher.js
    fetch addons/shopify/shopify-map.js
    fetch addons/shopify/CLAUDE-SHOPIFY.md
    fetch addons/shopify/THEME-DB-TEMPLATE.md
    fetch addons/shopify/ai-setup.js
    PACKAGES="$PACKAGES \"glob\": \"^13.0.6\","
    
    echo "📄 Generating Master AI Knowledge Database..."
    cp addons/shopify/THEME-DB-TEMPLATE.md SHOPIFY-MASTER-KNOWLEDGE.md
    
    # Append instructions for the AI
    cat << 'KNOWLEDGE_EOF' >> SHOPIFY-MASTER-KNOWLEDGE.md

---
# 🧠 AI Agent Directives
**CRITICAL**: You must read this file before making any changes. Every time you learn a new convention about this Shopify theme, you MUST append it to this file so future agents (or your future self) retain the knowledge.
KNOWLEDGE_EOF
fi

# What the AI tools need, for npm install (the app itself needs nothing).
if [ -n "$PACKAGES" ]; then
    echo "{ \"name\": \"my-fried-app\", \"private\": true, \"type\": \"module\", \"dependencies\": {${PACKAGES%,} } }" > package.json
fi

# Clean up empty directories if modules weren't included
rmdir addons 2>/dev/null
rmdir tooling 2>/dev/null

echo ""
echo "✅ Done! Your app is ready."
echo "cd $PROJECT_NAME"
[ -n "$PACKAGES" ] && echo "npm install     (for the AI tools)"
echo "npx serve .  (or python3 -m http.server 8080)"
