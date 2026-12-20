// Copies this example and the FriedJS files it uses into one folder that
// can be served or published as it is (its imports rewritten from
// "../../fried.js" to "./fried/fried.js"):  node examples/epub-reader/preview.mjs <out-dir> [--json]
// --json: the sample books go in already read (readEpub's result as .json),
// for a host that will not serve .epub files; books added in the page are
// still read from their EPUB.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readEpub } from "../../addons/fried-epub.js";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../..");
const args = process.argv.slice(2), json = args.includes("--json");
const out = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(here, "preview"));
const FRIED = ["fried.js", "addons/fried-grid.js", "addons/fried-grid-ui.js", "addons/fried-pointer.js", "addons/fried-look.js", "addons/fried-db.js", "addons/fried-epub.js", "addons/fried-lexicon.js"];
fs.mkdirSync(path.join(out, "fried/addons"), { recursive: true });
fs.mkdirSync(path.join(out, "books"), { recursive: true });
for (const f of FRIED) fs.copyFileSync(path.join(root, f), path.join(out, "fried", f));
fs.copyFileSync(path.join(here, "index.html"), path.join(out, "index.html"));
const samples = fs.readFileSync(path.join(here, "samples.js"), "utf8");
fs.writeFileSync(path.join(out, "samples.js"), json ? samples.replace(/(books\/[\w.-]+)\.epub"/g, '$1.json"') : samples);
fs.writeFileSync(path.join(out, "reader.js"), fs.readFileSync(path.join(here, "reader.js"), "utf8").replaceAll('"../../', '"./fried/'));
for (const f of fs.readdirSync(path.join(here, "books")).filter((f) => f.endsWith(".epub"))) {
  if (json) fs.writeFileSync(path.join(out, "books", f.replace(/\.epub$/, ".json")), JSON.stringify(await readEpub(fs.readFileSync(path.join(here, "books", f)))));
  else fs.copyFileSync(path.join(here, "books", f), path.join(out, "books", f));
}
console.log("preview written to " + out);
