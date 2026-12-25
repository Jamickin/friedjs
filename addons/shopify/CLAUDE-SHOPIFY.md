# Shopify AI Patcher Instructions

You are working in a Shopify theme that has been enhanced with the **Shopify AI Patching System**.
Do NOT attempt to rewrite entire `.liquid` files to make edits. Full rewrites break JSON schemas and Liquid formatting.

Instead, use the included `shopify-patcher.js` to make surgical edits.

## How it works

1. Every HTML element in the theme gets a static `data-ai-key` attribute. `node addons/shopify/ai-setup.js <theme folder>` puts them in, writes THEME-MAP.md, and starts the knowledge file below. Run it again after new markup was written by hand or copied: only what has no key of its own gets one.
2. `node addons/shopify/shopify-map.js <theme folder>` lists all files and their keys. `node addons/shopify/shopify-map.js <theme folder>/sections/header.liquid` says what each key of one file is on (`header-3 nav.navigation "Home"`): read that before you patch.
3. Target those keys using the patcher.

The tools need Node 20 and nothing installed.

## Patcher API (`shopify-patcher.js`)

- `setAttr(source, key, attrName, attrValue)`: sets an HTML attribute, or adds it. The value may hold Liquid; a `"` outside Liquid is written as `&quot;`.
- `setChildText(source, key, html)`: replaces everything inside the element, with text, HTML or Liquid as given.
- `addChild(source, key, html)`: puts HTML (or Liquid) at the end of the element.

All three take the file's text and return the new text. They throw a `PatchError` that says what is wrong when a key isn't there, is on two elements, or its closing tag isn't in the same file.

### Example

To add a new class to the header:
```javascript
import fs from 'fs';
import { setAttr } from './addons/shopify/shopify-patcher.js';

let code = fs.readFileSync('sections/header.liquid', 'utf8');
code = setAttr(code, 'header-1', 'class', 'site-header active');
fs.writeFileSync('sections/header.liquid', code);
```

## The Enrichment & Learning Phase

Every Shopify theme is different. Before making broad edits, you must understand the theme's specific conventions (CSS classes, snippet structures, JS state).

1. **Initialize the Database**: Copy `THEME-DB-TEMPLATE.md` to `SHOPIFY-MASTER-KNOWLEDGE.md` if it doesn't exist.
2. **Explore & Document**: Search the `assets/` directory (e.g., `base.css` or `theme.css`) and `snippets/` directory to learn how the theme does layouts, typography, and grids. Document these utility classes in `SHOPIFY-MASTER-KNOWLEDGE.md`.
3. **Continuous Learning**: As you patch files and run tests, if you encounter a "gotcha" (e.g., a specific tag breaks the theme's flexbox, or a section requires a specific wrapper), write it down in `SHOPIFY-MASTER-KNOWLEDGE.md` under "Agent Learnings & Gotchas".

Treat `SHOPIFY-MASTER-KNOWLEDGE.md` as your permanent brain for this theme. Read it at the start of every session to write better, more native code.
