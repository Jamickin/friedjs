// The front of an engine (fried-front.js) and the first one, fried.fall's: its numbers, its versions, and every control at every size.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { browserShelf, createFront, createFrontScreen, defineFront, fileName, memoryShelf, placeOf, readFront, valueAt } from "../addons/fried-front.js";
import { FALL_FRONT } from "../addons/fried.fall.front.js";
import { createBodies } from "../addons/fried-body.js";
import { createMaterials } from "../addons/fried-materials.js";
import { createMouse } from "../addons/fried-probe.js";
import { TRANSPARENT } from "../addons/fried-grid.js";
import { pageShelf } from "../examples/fall-front/app.js";

const all = [...FALL_FRONT.all.values()];
test("fall's front: every setting begins as fried's own, is a property of its own name, and its numbers reach both ends", () => {
  const world = createBodies(), body = world.add(), front = createFront(FALL_FRONT);
  for (const s of all) if (s.type === "range") {
    assert.equal(s.default, s.id in body ? body[s.id] : world[s.id], s.id); assert.ok(s.id in body || ["gravity", "air", "windX"].includes(s.id), s.id);
    assert.equal(valueAt(s, 0), s.min); assert.equal(valueAt(s, 1), s.max); for (const t of [0, 0.13, 0.5, 0.91, 1]) assert.ok(Math.abs(placeOf(s, valueAt(s, t)) - t) < 0.02, `${s.id} at ${t}`);
    for (const t of [0, 0.3, 0.7, 1]) { front.set(s.id, valueAt(s, t)); assert.ok(front.show(s.id).length <= 9, `${s.label}: ${front.show(s.id)}`); } assert.ok(s.info, s.id);
  }
});

test("materials: the numbers are the library's, a bigger ball of the same is heavier, and what was changed says so", () => {
  const front = createFront(FALL_FRONT), stuff = createMaterials(), pick = FALL_FRONT.all.get("stuff");
  assert.deepEqual(pick.options.slice(1).map((o) => o.value).sort(), stuff.names().filter((n) => stuff.get(n).kind !== "liquid").sort());
  for (const { value } of pick.options.slice(1)) { front.set("stuff", value); const b = stuff.body(value, 0.5); assert.ok(Math.abs(front.values.mass / b.mass - 1) < 0.006, value); assert.equal(front.values.bounce, b.bounce); assert.equal(front.show("stuff"), value); front.set("radius", 1); assert.equal(front.show("stuff"), value, `${value}, bigger`); front.set("radius", 0.1); assert.equal(front.show("stuff"), value, `${value}, smaller`); front.set("radius", 0.5); }
  front.set("stuff", "oak"); front.set("bounce", 0.95); assert.equal(front.show("stuff"), "oak, changed"); front.set("stuff", ""); assert.deepEqual(front.changed(), {}); assert.equal(front.edited, false);
  front.set("where", "Moon"); assert.deepEqual(front.changed(), { gravity: 1.62, air: 0 }); assert.equal(front.get("where"), "Moon"); front.set("gravity", 2); assert.equal(front.show("where"), "your own");
});

test("versions: saved, opened, changed, undone, removed; fried's own is always there", () => {
  const shelf = memoryShelf(), front = createFront(FALL_FRONT, { shelf, today: () => new Date(2027, 0, 2) }), heard = []; front.listen((w) => heard.push(w));
  front.set("gravity", 1.62); front.settle(); front.set("bounce", 0.9); front.settle(); assert.equal(front.undo(), true); assert.equal(front.values.bounce, 0.5); assert.equal(front.values.gravity, 1.62); front.set("bounce", 0.8);
  const v = front.save("  Moon   ball "); assert.deepEqual(v, { id: "fall-moon-ball", of: "fried.fall", name: "Moon ball", set: { bounce: 0.8, gravity: 1.62 }, on: "2027-01-02", held: true }); assert.equal(front.edited, false); assert.equal(front.open.name, "Moon ball");
  front.set("bounce", 0.1); assert.equal(front.edited, true); front.load(null); assert.deepEqual(front.changed(), {}); assert.equal(front.open, null); front.load("fall-moon-ball"); assert.equal(front.values.bounce, 0.8); assert.equal(front.says(), "bounce 80%, gravity 1.6");
  front.set("grip", 1); front.save(); assert.equal(front.versions().length, 1); assert.equal(front.versions()[0].set.grip, 1); assert.equal(front.free(), "my ball"); front.save("My ball"); assert.equal(front.free(), "my ball 2");
  const other = createFront(FALL_FRONT); other.read(front.text()); assert.deepEqual(other.changed(), front.changed()); assert.equal(other.open.name, "My ball");
  front.remove("fall-my-ball"); assert.equal(front.open, null); assert.equal(front.versions().length, 1); assert.throws(() => front.save("  !! "), /a letter/); assert.throws(() => front.load("nobody"), /no version/); assert.ok(heard.includes("save") && heard.includes("undo") && heard.includes("remove"));
  assert.throws(() => front.set("speed", 1), /no setting "speed"/); assert.throws(() => front.set("bounce", "high"), /can't be/); front.set("bounce", 7); assert.equal(front.values.bounce, 1);
  assert.throws(() => readFront(FALL_FRONT, "hello"), /saved version/); assert.throws(() => readFront(FALL_FRONT, '{"front":"fried.burn"}'), /not of fried\.fall/); assert.equal(fileName("Élan vital! 2"), "elan-vital-2"); assert.equal(fileName("3 balls"), "balls");
});

test("the browser's shelf: still there tomorrow, and a browser that keeps nothing says so", () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } }, a = createFront(FALL_FRONT, { shelf: browserShelf("fall", storage) }); a.set("bounce", 1); assert.equal(a.save("x").held, true);
  const b = createFront(FALL_FRONT, { shelf: browserShelf("fall", storage) }); assert.equal(b.versions()[0].set.bounce, 1); b.remove("fall-x"); assert.equal(browserShelf("fall", storage).all().length, 0);
  const shut = createFront(FALL_FRONT, { shelf: browserShelf("fall", { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } }) }); assert.equal(shut.save("y").held, false); assert.equal(shut.versions().length, 1); box.set("fried-front:fall", "{broken"); assert.deepEqual(browserShelf("fall", storage).all(), []);
});

const at = (id) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
test("the page's shelf: what was saved before the store came goes along, what is elsewhere appears, what is removed stays away", async () => {
  const docs = new Map([["versions/v" + at("fall-old"), { id: "fall-old", of: "fried.fall", name: "old", set: '{"bounce":1}', on: "" }]]); let hear = () => {}, give; const snap = () => ({ metadata: { fromCache: false }, docs: [...docs.values()].map((d) => ({ data: () => d })) });
  const db = { doc: (p) => ({ set: async (v) => { docs.set(p, v); hear(snap()); }, delete: async () => { docs.delete(p); hear(snap()); } }), collection: () => ({ onSnapshot: (f) => { hear = f; f(snap()); return () => {}; } }) };
  let news = 0; const shelf = pageShelf(memoryShelf(), new Promise((r) => { give = r; }), { changed: () => news++ }), front = createFront(FALL_FRONT, { shelf }), turn = () => new Promise((r) => setTimeout(r, 0));
  front.set("gravity", 3); front.save("early"); assert.equal(front.versions().length, 1); give(db); await turn(); assert.deepEqual(front.versions().map((v) => v.name), ["early", "old"]); const early = () => [...docs.values()].find((d) => d.id === "fall-early"); assert.equal(JSON.parse(early().set).gravity, 3); assert.ok(![...docs.keys()].some((k) => k.includes("early"))); assert.ok(news > 0); assert.equal(shelf.where, "this page");
  front.load("fall-old"); assert.equal(front.values.bounce, 1); front.remove("fall-old"); await turn(); assert.equal(docs.size, 1); assert.deepEqual(front.versions().map((v) => v.name), ["early"]);
  // On another device: what was removed here isn't brought back from there, and what it never told the store is.
  const there = memoryShelf([{ id: "fall-early", of: "fried.fall", name: "early", set: {}, on: "", sent: true }, { id: "fall-new", of: "fried.fall", name: "new", set: {}, on: "" }]); docs.clear(); const second = pageShelf(there, Promise.resolve(db)); await turn(); await turn(); assert.deepEqual(second.all().map((v) => v.name), ["new"]); assert.equal(docs.size, 1);
  const alone = pageShelf(memoryShelf(), Promise.resolve(null)); await turn(); alone.put({ id: "a", name: "a" }); assert.equal(alone.all().length, 1);
});

test("defineFront says in words what is wrong with a list", () => {
  const one = (s) => () => defineFront({ id: "x", groups: [{ id: "g", settings: [].concat(s) }] }), r = { id: "a", type: "range", min: 0, max: 1, default: 0 };
  assert.throws(one({ ...r, type: "dial" }), /type is "dial"; it is one of range/); assert.throws(one({ ...r, default: 2 }), /default between/); assert.throws(one([r, r]), /two of that id/); assert.throws(one({ ...r, times: true }), /over 0/); assert.throws(one({ id: "b", type: "select", options: ["x"] }), /\{ value, label \}/); assert.throws(one({ ...r, get: () => 1 }), /needs a set/); assert.throws(() => defineFront({ id: "Fall" }), /small letters/);
});

// ---- the page, with no browser
const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
function page(w, h, dpr = 1) {
  let ms = 0; const sheets = { picture: canvas(), metal: canvas(), words: canvas() }, front = createFront(FALL_FRONT), copied = [], s = createFrontScreen({ front, ...sheets, size: () => ({ w, h, dpr }), copy: (t) => { copied.push(t); }, clock: () => ms, loopOptions: { raf: () => 0, caf: none }, rendererOptions: { fonts: null, makeCanvas: canvas } });
  const mouse = createMouse(s.ptr.props, { target: sheets.words, type: "touch" }), run = (t) => { for (let i = 0; i < Math.round(t * 60); i++) s.loop.tick((ms += 1000 / 60)); }, px = (x, y) => { const r = sheets.words.getBoundingClientRect(); return [r.left + (x * r.width) / s.hud.cols, r.top + (y * r.height) / s.hud.rows]; };
  const line = (y) => String.fromCodePoint(...Array.from(s.hud.ch.subarray(y * s.hud.cols, (y + 1) * s.hud.cols), (k) => k || 32)), text = () => Array.from({ length: s.hud.rows }, (_, y) => line(y)).join("\n"), says = () => line(s.box.says.y).slice(0, s.box.scene.w).trim();
  const at = (b) => { mouse.click(px(b.x + b.w / 2, b.y + b.h / 2)); run(0.05); }, press = (word) => { for (let y = 0; y < s.hud.rows; y++) { const x = line(y).indexOf(word); if (x >= 0) { mouse.click(px(x + 0.5, y + 0.5)); run(0.05); return; } } assert.fail(`no ${word} in\n${text()}`); };
  const slide = (id, t) => { const c = s.box.list.find((o) => o.s?.id === id); assert.ok(c, id); const y = c.y + 1.5; mouse.drag([px(c.x + c.w / 2, y), px(c.x + 1 + t * (c.w - 2), y)]); run(0.05); };
  const tab = (id) => { const b = s.box.tabs.find((o) => o.id === id); if (b) at(b); }; run(0.1); return { s, front, mouse, run, px, line, text, says, at, press, slide, tab, copied, sheets };
}
const SIZES = [[280, 560], [280, 653], [320, 568], [360, 640], [390, 844], [412, 915], [653, 280], [740, 360], [844, 390], [1024, 768], [1280, 800], [1920, 1080]];
for (const [w, h] of SIZES) test(`fall's page at ${w} x ${h}: nothing spills over, everything can be read and tapped, and each control does its work`, () => {
  for (const dpr of w === 390 || h === 280 ? [1, 2, 2.625, 3] : [1]) { const p = page(w, h, dpr), { s } = p; for (const c of Object.values(p.sheets)) { const r = c.getBoundingClientRect(); assert.ok(r.left >= 0 && r.top >= 0 && r.left + r.width <= w + 0.5 && r.top + r.height <= h + 0.5, JSON.stringify([w, h, dpr, r])); } assert.equal(s.plate.cols % s.hud.cols, 0); }
  const p = page(w, h), { s, front } = p, B = () => s.box; assert.ok(B().scene.h >= 8 && B().scene.w >= 28, `the scene is ${B().scene.w} x ${B().scene.h}`); assert.ok(s.grid.n <= 24000); assert.ok(s.plate.n <= 300000);
  // Nothing lies over anything else, and all of it is big enough for a finger.
  const seen = new Map(); const check = (b, name) => { assert.ok(b.h * 16 >= 44 && b.w * 8 >= 44, `${name} is ${b.w} x ${b.h}`); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= s.hud.cols && b.y + b.h <= s.hud.rows, name); for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const k = y * 1000 + x; assert.ok(!seen.has(k), `${name} lies over ${seen.get(k)}`); seen.set(k, name); } };
  for (const g of ["thing", "feel", "world", "view"]) { p.tab(g); seen.clear(); for (const b of [B().scene, B().head, ...B().tabs, ...B().buttons]) check(b, b.label ?? "box"); for (const c of B().list) if (!c.head) check(c, c.s?.label ?? c.view[0]); assert.ok(!p.text().includes("…"), `a word is cut off:\n${p.text()}`); for (const c of B().list) { const want = c.s ? c.s.label : c.view ? c.view[1] : c.head.label; assert.ok(Array.from({ length: c.h }, (_, i) => p.line(c.y + i).slice(c.x, c.x + c.w)).join("").includes(want), want); } }
  // Every slider, to both ends; the ball in the scene has it at once.
  for (const g of FALL_FRONT.groups) { p.tab(g.id); for (const o of g.settings) if (o.type === "range") { p.slide(o.id, 0.97); assert.ok(placeOf(o, front.get(o.id)) > 0.9, `${o.id} ${front.get(o.id)}`); p.slide(o.id, 0.03); assert.ok(placeOf(o, front.get(o.id)) < 0.1, `${o.id} ${front.get(o.id)}`); const b = s.scene.mine; assert.equal(o.id in b.b ? b.b[o.id] : b.bodies[o.id], front.get(o.id), o.id); } }
  assert.equal(s.scene.frieds.b.mass, 1); assert.equal(s.scene.frieds.bodies.gravity, 9.81); p.press("undo"); assert.ok(front.values.windX > 20, "undo takes back one slider's turn, not all"); 
  // Every choice of both lists.
  for (const [g, id] of [["thing", "stuff"], ["world", "where"]]) for (const o of FALL_FRONT.all.get(id).options) { p.tab(g); p.at(B().list.find((c) => c.s?.id === id)); assert.equal(s.over, id); for (const q of FALL_FRONT.all.get(id).options) assert.ok(p.text().includes(q.label), q.label); const rows = p.text().split("\n"); let y = -1, x = -1; rows.forEach((l, i) => { const m = new RegExp(`(?<![a-zA-Z] ?)${o.label}(?! ?[a-zA-Z])`).exec(l.replace(/made of|what is it made of\?|where is it\?/g, (t) => " ".repeat(t.length))); if (m && i >= 2 && y < 0 && !(l.includes("fried") && i === 1)) { y = i; x = m.index; } }); p.mouse.click(p.px(x + 0.5, y + 0.5)); p.run(0.05); assert.equal(s.over, "", `${o.label} at ${x}, ${y}`); if (o.value !== "" || id === "stuff") assert.equal(front.get(id), o.value, o.label); }
  // What is only for looking.
  p.tab("view"); for (const c of B().list.filter((o) => o.view)) { const was = s.view[c.view[0]]; p.at(c); assert.equal(s.view[c.view[0]], !was); } assert.equal(s.loop.speed, 0.25); p.run(0.3); for (const c of B().list.filter((o) => o.view)) p.at(c); assert.equal(s.loop.speed, 1);
  // Saved, renamed, opened, copied, removed.
  p.tab("thing"); front.load(null); front.set("bounce", 0.9); p.run(0.1); p.press("save"); assert.equal(s.over, "name"); assert.ok(p.text().includes("my ball")); p.at(s.box.cols > 0 && { x: B().cols / 2 + 3, y: p.text().split("\n").findIndex((l) => l.includes("not now")) , w: 8, h: 1 }); assert.equal(s.over, ""); assert.equal(front.open?.name, "my ball"); assert.equal(p.says(), "saved: my ball");
  p.at(B().head); assert.equal(s.over, "versions"); assert.ok(p.text().includes("your versions") && p.text().includes("never changes")); p.press("copy"); assert.match(p.copied[0], /^\{"front":"fried\.fall","name":"my ball"/); p.at(B().head); p.press("save as"); assert.ok(p.text().includes("my ball 2")); p.press("not now"); assert.equal(front.versions().length, 1);
  p.at(B().head); p.press("never changes"); assert.equal(front.open, null); assert.deepEqual(front.changed(), {}); p.at(B().head); p.press("bounce 90%"); assert.equal(front.open.name, "my ball"); p.at(B().head); const x = () => { const y = p.text().split("\n").findIndex((l, i) => i > 1 && l.includes("my ball") && / x /.test(l)); p.mouse.click(p.px(p.line(y).lastIndexOf(" x ") + 1.5, y + 0.5)); p.run(0.05); }; x(); assert.ok(p.text().includes("tap x again")); assert.equal(front.versions().length, 1); x(); assert.equal(front.versions().length, 0); p.press("close"); assert.equal(s.over, "");
  // A tap beside what is open shuts it, and does nothing else.
  p.at(B().head); p.mouse.click(p.px(0.5, s.hud.rows - 0.5)); p.run(0.05); assert.equal(s.over, "");
});

test("fall's scene: the numbers do what they say, beside fried's own", () => {
  const p = page(390, 844), { s, front } = p, { mine, frieds } = s.scene; p.press("drop"); p.run(4); assert.ok(Math.abs(mine.top - frieds.top) < 0.05 && mine.top > 0.4, `${mine.top}`); front.set("bounce", 0.9); s.scene.changed(); p.press("drop"); p.run(6); assert.ok(mine.top > frieds.top * 2); assert.match(p.says(), /^back up \d\.\d m, fried's \d\.\d$/);
  front.set("stuff", "gold"); s.scene.changed(); p.press("float"); p.run(7); assert.match(p.says(), /^sinks, fried's \d+% under$/); front.set("stuff", "pine"); s.scene.changed(); p.press("float"); p.run(12); const under = Number(/^(\d+)% under/.exec(p.says())[1]); assert.ok(Math.abs(under - 51) <= 6, `pine lies ${under}% under`);
  p.press("hit"); p.run(0.5); assert.ok(mine.off < frieds.off / 20, `${mine.off}, ${frieds.off}`); front.load(null); front.set("where", "in space"); s.scene.changed(); p.press("drop"); p.run(3); assert.equal(p.says(), "nothing pulls it down");
});

test("fall's scene: a finger picks the ball up, throws it, and a tap lets it fall from there", () => {
  const p = page(390, 844), { s } = p, { mine, eye } = s.scene, spot = (x, y) => { const r = p.sheets.picture.getBoundingClientRect(); return [r.left + ((x - eye.x) / (s.grid.cols * eye.u)) * r.width, r.top + (1 - (y - eye.y) / (s.grid.rows * eye.v)) * r.height]; }; p.press("hit"); p.run(5); p.press("drop"); p.run(5);
  const [x, y] = spot(mine.b.x, mine.b.y), [x1, y1] = spot(3.5, 4); p.mouse.down(0, [x, y]); for (let i = 1; i <= 12; i++) { p.mouse.move([x + ((x1 - x) * i) / 12, y + ((y1 - y) * i) / 12]); p.run(1 / 60); } assert.equal(p.says(), "let go to throw it"); assert.ok(Math.abs(mine.b.y - 4) < 0.4, `${mine.b.y}`); p.mouse.up(0, [x1, y1]); p.run(0.05); assert.ok(mine.b.vy > 3, `${mine.b.vy}`); assert.equal(mine.b.held, false); p.run(4);
  p.mouse.click(spot(1.5, 5)); p.run(0.02); assert.ok(Math.abs(mine.b.x - 1.5) < 0.1 && mine.b.y > 4); p.run(3); assert.match(p.says(), /^back up/);
});

test("fall's scene: pounded for two minutes at the worst numbers, everything stays where it can be found", () => {
  const p = page(360, 640), { s, front } = p; let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) { for (const o of all) if (o.type === "range") front.set(o.id, valueAt(o, r() < 0.3 ? 0 : r() > 0.7 ? 1 : r())); if (i % 9 === 0) front.set("stuff", FALL_FRONT.all.get("stuff").options[Math.floor(r() * 22)].value); s.scene.changed(); p.press(["drop", "hit", "float"][i % 3]); p.run(1); const b = s.scene.mine.b; assert.ok(Number.isFinite(b.x + b.y + b.vx) && b.x > -1 && b.x < 9 && b.y > -4, `${b.x}, ${b.y} ${JSON.stringify(front.changed())}`); assert.ok(p.says().length > 0 && !p.says().includes("NaN") && !p.says().includes("…"), p.says()); }
});

test("the metal is drawn only when something changes", () => {
  const p = page(390, 844), s = p.s; p.run(6); const was = s.plate.ch.slice(); let draws = 0; const c = p.sheets.metal.getContext; p.sheets.metal.getContext = (...a) => { draws++; return c(...a); }; p.run(1); assert.deepEqual(s.plate.ch, was); assert.equal(s.plate.bg[Math.floor(s.plate.rows / 3) * s.plate.cols + (s.plate.cols >> 1)], TRANSPARENT, "the scene is seen through it"); s.remove();
});

test("a front in TypeScript", { skip: !existsSync(new URL("../node_modules/.bin/tsc", import.meta.url)) && "tsc not installed" }, () => {
  const r = spawnSync("node_modules/.bin/tsc", ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom,dom.iterable", "--allowJs", "false", "--skipLibCheck", "false", "tests/types/front.ts"], { cwd: new URL("..", import.meta.url), encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
