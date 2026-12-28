// Builds the page as one HTML file, for a preview opened anywhere:
//   node examples/graphics-card/build.mjs [out.html]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url)), out = process.argv[2] || resolve(here, "dist/index.html");
const { outputFiles } = await build({ entryPoints: [resolve(here, "app.js")], bundle: true, format: "esm", write: false, legalComments: "none" });
const tag = '<script type="module" src="./app.js"></script>', page = readFileSync(resolve(here, "index.html"), "utf8");
if (!page.includes(tag)) throw new Error("build: index.html no longer loads ./app.js as it did");
const html = page.replace(tag, () => `<script type="module">\n${outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB)`);
