import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { VOID_TAGS, notHtml } from './shopify-patcher.js';

const IGNORE_TAGS = new Set(['html', 'head', 'body', 'script', 'style', 'title']);

// An opening tag. Liquid inside it ({% if a > 1 %}) and quoted values may hold a ">".
const TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|"(?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|[^"])*"|'(?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|[^'])*'|[^>"'])*?)(\/?)>/g;

/** Every .liquid file under a folder, as full paths. */
export function liquidFiles(dir) {
  return fs.readdirSync(dir, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.liquid') && !/(^|[\\/])(node_modules|\.git)[\\/]/.test(f)).sort().map((f) => path.resolve(dir, f));
}

/** One file's text with a data-ai-key on every tag that has none (or has one
 * that an element before it has: a copied piece), and how many were added. */
export function injectInto(content, baseName) {
  // Keys go on from the highest there is, so a second run never gives one out twice.
  let counter = 0, added = 0;
  for (const m of content.matchAll(/data-ai-key="([^"]*?)-(\d+)"/g)) if (m[1] === baseName) counter = Math.max(counter, Number(m[2]));

  // A drawing gets one key, not one on every line of it.
  const drawings = [...content.matchAll(/<svg\b[\s\S]*?<\/svg\s*>/gi)].map((m) => [m.index + 1, m.index + m[0].length]);
  const skip = [...notHtml(content), ...drawings], seen = new Set();
  const inside = (i) => skip.some(([a, b]) => a <= i && i < b);

  const text = content.replace(TAG, (match, tag, attrs, selfClosing, index) => {
    const lowerTag = tag.toLowerCase();
    if (VOID_TAGS.has(lowerTag) || IGNORE_TAGS.has(lowerTag) || inside(index)) return match;
    const had = /data-ai-key="([^"]*)"/.exec(attrs);
    if (had && !seen.has(had[1])) { seen.add(had[1]); return match; }
    if (!had && attrs.includes('data-ai-key')) return match;
    added++;
    const key = `data-ai-key="${baseName}-${++counter}"`;
    return had ? match.replace(had[0], key) : `<${tag} ${key}${attrs}${selfClosing}>`;
  });
  return { text, added };
}

export function injectKeys(dir) {
  const files = liquidFiles(dir);
  let totalInjected = 0;

  for (const file of files) {
    const baseName = path.basename(file, '.liquid').replace(/[^a-zA-Z0-9-]/g, '-');
    const { text, added } = injectInto(fs.readFileSync(file, 'utf8'), baseName);
    if (!added) continue;
    totalInjected += added;
    fs.writeFileSync(file, text, 'utf8');
    console.log(`Injected ${added} keys into ${path.relative(dir, file)}`);
  }

  console.log(`\n✅ Injection complete. Injected ${totalInjected} keys across ${files.length} files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  injectKeys(process.argv[2] || process.cwd());
}
