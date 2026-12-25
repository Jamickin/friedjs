// addons/shopify: keys put into theme files, the map of them, and edits by
// key. Theme files mix HTML with Liquid, scripts and JSON, which is where
// these went wrong.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setAttr, setChildText, addChild, PatchError } from "../addons/shopify/shopify-patcher.js";
import { injectInto, injectKeys } from "../addons/shopify/shopify-injector.js";
import { buildMap, formatMap, outline } from "../addons/shopify/shopify-map.js";

const HEADER = fs.readFileSync(new URL("../addons/shopify/sections/header.liquid", import.meta.url), "utf8");
const SECTION = `{% if section.settings.full %}
  <div class="wide" data-ai-key="s-1">
{% else %}
  <div class="page-width" data-ai-key="s-2">
{% endif %}
    <p data-ai-key="s-3" class='lead' hidden>Hello <b data-ai-key="s-4">you</b></p>
    <script>const x = "<div>";</script>
    {% comment %}<div>{% endcomment %}
  </div>
<p data-ai-key="s-9">after</p>
`;

test("shopify-patcher: the closing tag is found past scripts, comments and Liquid branches", () => {
  for (const key of ["s-1", "s-2"]) assert.equal(addChild(SECTION, key, "<i>new</i>"), SECTION.replace("\n  </div>", "\n    <i>new</i>\n  </div>"), key);
  assert.equal(setChildText("<div data-ai-key=\"k\">{% if a > 1 %}<div>{% endif %}x</div></div>", "k", "y").slice(0, 25), '<div data-ai-key="k">y</d');
  const cases = '<ul data-ai-key="u">{% case a %}{% when 1 %}<li>{% when 2 %}<li class="b">{% endcase %}x</li></ul>';
  assert.equal(setChildText(cases, "u", ""), '<ul data-ai-key="u"></ul>');
  assert.throws(() => addChild('<div data-ai-key="k">', "k", "x"), /closing <\/div> for key "k".*another file/);
});

test("shopify-patcher: an attribute is changed however it was written, and a quote doesn't end it", () => {
  const line = (out) => out.split("\n")[5];
  assert.equal(line(setAttr(SECTION, "s-3", "class", "big")), line(SECTION).replace("class='lead'", 'class="big"'));
  assert.equal(line(setAttr(SECTION, "s-3", "hidden", "until-found")), line(SECTION).replace(" hidden", ' hidden="until-found"'));
  assert.equal(line(setAttr(SECTION, "s-3", "title", 'say "hi" {{ "a" | t }}')), line(SECTION).replace(" hidden", ' hidden title="say &quot;hi&quot; {{ "a" | t }}"'));
  assert.equal(setAttr('<img data-ai-key="k" width=40 src="a.png" />', "k", "width", "80"), '<img data-ai-key="k" width="80" src="a.png" />');
  assert.equal(setAttr('<a data-ai-key="k" href="{{ url }}">x</a>', "k", "href", "/b"), '<a data-ai-key="k" href="/b">x</a>');
  const said = [], was = console.warn;
  console.warn = (m) => said.push(m);
  try { assert.equal(setAttr('<p data-ai-key="k" {% if a %}class="b"{% endif %}>x</p>', "k", "class", "c"), '<p data-ai-key="k" {% if a %}class="c"{% endif %}>x</p>'); } finally { console.warn = was; }
  assert.match(said.join(), /inside a Liquid condition/);
});

test("shopify-patcher: a new child lines up, and adds no space inside a line of text", () => {
  assert.equal(addChild(SECTION, "s-4", "<i>!</i>"), SECTION.replace("you</b>", "you<i>!</i></b>"));
  assert.equal(addChild(HEADER, "header-4", '<li><a href="/sale">Sale</a></li>'), HEADER.replace("\n    </ul>", '\n      <li><a href="/sale">Sale</a></li>\n    </ul>'));
});

test("shopify-patcher: errors say what to do", () => {
  assert.throws(() => setAttr(HEADER, "header-33", "id", "x"), (e) => e instanceof PatchError && /This file has header-1\.\.8\./.test(e.message));
  assert.throws(() => setAttr("<p>x</p>", "a", "id", "x"), /no keys: run shopify-injector\.js/);
  assert.throws(() => setAttr(HEADER + HEADER, "header-1", "id", "x"), /on 2 elements .* run shopify-injector\.js again/);
  assert.throws(() => setChildText('<img data-ai-key="k">', "k", "x"), /can't hold anything/);
});

test("shopify-injector: a copied piece gets keys of its own, a drawing one key, scripts and schema none", () => {
  assert.deepEqual(injectInto(HEADER, "header"), { text: HEADER, added: 0 });
  const twice = injectInto('<p data-ai-key="a-1">x</p><p data-ai-key="a-1">y</p>', "a");
  assert.deepEqual(twice, { text: '<p data-ai-key="a-1">x</p><p data-ai-key="a-2">y</p>', added: 1 });
  const { text } = injectInto('<svg viewBox="0 0 1 1"><path d="M0 0"/><g><path/></g></svg><script>a("<b>")</script>{% schema %}{"a":"<i>"}{% endschema %}<p>z</p>', "a");
  assert.equal(text.match(/data-ai-key/g).length, 2);
  assert.match(text, /<svg data-ai-key="a-1".*<p data-ai-key="a-2">z/);
});

test("shopify tools on a folder: nothing to install, keys in, a short map out", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fried-theme-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "sections"));
  fs.writeFileSync(path.join(dir, "sections", "hero.liquid"), '<section>\n  <h1 class="big">Hi there</h1>\n  <p>{{ x }}</p>\n</section>\n');
  const was = console.log;
  console.log = () => {};
  try { injectKeys(dir); } finally { console.log = was; }
  assert.deepEqual(buildMap(dir), { "sections/hero.liquid": ["hero-1", "hero-2", "hero-3"] });
  assert.match(formatMap(buildMap(dir)), /\[sections\/hero\.liquid\]\nKeys: hero-1\.\.3\n/);
  assert.equal(outline(fs.readFileSync(path.join(dir, "sections", "hero.liquid"), "utf8")), 'hero-1 section\nhero-2 h1.big "Hi there"\nhero-3 p');
});
