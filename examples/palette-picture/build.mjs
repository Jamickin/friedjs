// Builds the page as one HTML file with every module inlined (for a preview
// that is a single page, opened anywhere): node examples/palette-picture/build.mjs [out.html]
// Each module becomes a function in a small registry; its imports read the
// exports of the modules it names. Only the shapes these modules use are
// handled: `import { a, b as c } from "./x.js"` and `export function` /
// `export const` / `export let` at the start of a line.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../..");
const out = process.argv[2] || resolve(here, "dist/index.html");
const mods = new Map();      // path -> transformed source, in dependency order

function load(path) {
  if (mods.has(path)) return;
  mods.set(path, null);
  let src = readFileSync(path, "utf8");
  if (/^export\s+(const|let)\s+[A-Za-z_$][\w$]*\s*=[^;\n]*,\s*[A-Za-z_$][\w$]*\s*=/m.test(src)) throw new Error("build: one name per `export const` line (a second name on the line would not be exported) in " + relative(root, path));
  const names = [];
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (_, list, spec) => {
    const dep = resolve(dirname(path), spec);
    load(dep);
    const binds = list.split(",").map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ": "));
    return `const { ${binds.join(", ")} } = __req(${JSON.stringify(relative(root, dep))});`;
  });
  src = src.replace(/^export\s+(async\s+function\*?|function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
  if (/^\s*export\s/m.test(src) || /^\s*import\s/m.test(src)) throw new Error("build: an import or export this builder doesn't handle in " + relative(root, path));
  mods.delete(path);
  mods.set(path, `__def(${JSON.stringify(relative(root, path))}, () => {\n${src}\nreturn { ${names.join(", ")} };\n});`);
}

load(resolve(here, "app.js"));
const entry = JSON.stringify(relative(root, resolve(here, "app.js")));
const js = `const __defs = new Map(), __done = new Map();
const __def = (k, f) => __defs.set(k, f);
const __req = (k) => { if (!__done.has(k)) __done.set(k, __defs.get(k)()); return __done.get(k); };
${[...mods.values()].join("\n")}
__req(${entry});`;
const html = readFileSync(resolve(here, "index.html"), "utf8").replace(/<script type="module" src="\.\/app\.js"><\/script>/, () => `<script type="module">\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>`);
import("node:fs").then(({ mkdirSync }) => { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log("wrote " + relative(process.cwd(), out) + " (" + Math.round(html.length / 1024) + " KB)"); });
