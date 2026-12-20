// Copies this example and the FriedJS files it uses into one folder that
// can be served or published as it is (its imports rewritten from
// "../../fried.js" to "./fried/fried.js"):  node examples/epub-reader/preview.mjs <out-dir>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../..");
const out = path.resolve(process.argv[2] || path.join(here, "preview"));
const FRIED = ["fried.js", "addons/fried-grid.js", "addons/fried-grid-ui.js", "addons/fried-pointer.js", "addons/fried-look.js", "addons/fried-db.js", "addons/fried-epub.js", "addons/fried-lexicon.js"];
fs.mkdirSync(path.join(out, "fried/addons"), { recursive: true });
fs.mkdirSync(path.join(out, "books"), { recursive: true });
for (const f of FRIED) fs.copyFileSync(path.join(root, f), path.join(out, "fried", f));
for (const f of ["index.html", "samples.js"]) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.writeFileSync(path.join(out, "reader.js"), fs.readFileSync(path.join(here, "reader.js"), "utf8").replaceAll('"../../', '"./fried/'));
for (const f of fs.readdirSync(path.join(here, "books"))) fs.copyFileSync(path.join(here, "books", f), path.join(out, "books", f));
console.log("preview written to " + out);
