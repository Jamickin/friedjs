import fs from 'fs';
import { globSync } from 'glob';
import path from 'path';
import { pathToFileURL } from 'url';

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const IGNORE_TAGS = new Set(['html', 'head', 'body', 'script', 'style', 'title']);

// Parts of a theme file that hold no HTML of the page: a "<" in a script, a
// section's schema or a comment is not a tag, and a key written there breaks it.
const NOT_HTML = /<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|\{%-?\s*(schema|javascript|stylesheet|style|comment|raw|doc)\b[\s\S]*?\{%-?\s*end\1\s*-?%\}|\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g;
// An opening tag. Liquid inside it ({% if a > 1 %}) and quoted values may hold a ">".
const TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|"(?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|[^"])*"|'(?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|[^'])*'|[^>"'])*?)(\/?)>/g;

/** One file's text with a data-ai-key on every tag that has none, and how many were added. */
export function injectInto(content, baseName) {
  // Keys go on from the highest there is, so a second run never gives one out twice.
  let counter = 0, added = 0;
  for (const m of content.matchAll(/data-ai-key="([^"]*?)-(\d+)"/g)) if (m[1] === baseName) counter = Math.max(counter, Number(m[2]));

  const skip = [...content.matchAll(NOT_HTML)].map((m) => [m.index, m.index + m[0].length]);
  let at = 0;
  const inside = (i) => { while (at < skip.length && skip[at][1] <= i) at++; return at < skip.length && skip[at][0] <= i; };

  const text = content.replace(TAG, (match, tag, attrs, selfClosing, index) => {
    const lowerTag = tag.toLowerCase();
    if (VOID_TAGS.has(lowerTag) || IGNORE_TAGS.has(lowerTag)) return match;
    if (attrs.includes('data-ai-key') || inside(index)) return match;
    added++;
    return `<${tag} data-ai-key="${baseName}-${++counter}"${attrs}${selfClosing}>`;
  });
  return { text, added };
}

export function injectKeys(dir) {
  const files = globSync('**/*.liquid', { cwd: dir, absolute: true, ignore: ['node_modules/**'] });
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
  const targetDir = process.argv[2] || process.cwd();
  injectKeys(targetDir);
}
