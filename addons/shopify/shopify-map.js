import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { liquidFiles } from './shopify-injector.js';
import { shortKeys } from './shopify-patcher.js';

const keysIn = (text) => [...text.matchAll(/data-ai-key="([^"]+)"/g)].map((m) => m[1]);

/** { "sections/header.liquid": ["header-1", ...] } for a theme folder. */
export function buildMap(dir) {
  const map = {};
  for (const file of liquidFiles(dir)) {
    const keys = keysIn(fs.readFileSync(file, 'utf8'));
    if (keys.length > 0) map[path.relative(dir, file).split(path.sep).join('/')] = keys;
  }
  return map;
}

export function formatMap(map) {
  let out = "Shopify Theme AI Map:\n";
  for (const [file, keys] of Object.entries(map)) {
    out += `\n[${file}]\n`;
    out += `Keys: ${shortKeys(keys)}\n`;
  }
  return out;
}

/** What each key of one file is on: a line a key, `header-3 nav.navigation "Home"`. */
export function outline(text) {
  return [...text.matchAll(/<([a-zA-Z][\w-]*)((?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|"[^"]*"|'[^']*'|[^>"'])*)>([^<{]*)/g)].flatMap(([, tag, attrs, words]) => {
    const key = keysIn(attrs)[0];
    if (!key) return [];
    const of = (name) => new RegExp(`\\s${name}=["']([^"'{]+)`).exec(attrs)?.[1].trim();
    const id = of('id'), cls = of('class')?.split(/\s+/).slice(0, 3).join('.'), said = words.replace(/\s+/g, ' ').trim();
    return [`${key} ${tag}${id ? '#' + id : ''}${cls ? '.' + cls : ''}${said ? ` "${said.slice(0, 40)}"` : ''}`];
  }).join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const target = process.argv[2] || process.cwd();
  if (!fs.existsSync(target)) { console.error(`No such file or folder: ${target}`); process.exit(1); }
  console.log(fs.statSync(target).isFile() ? outline(fs.readFileSync(target, 'utf8')) || `${target}: no keys` : formatMap(buildMap(target)));
}
