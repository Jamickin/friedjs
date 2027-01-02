// The page examples/hulls: every button and bar whole and doing its work at every size, with a graphics card and without, and a ship that can be lost in every way there is.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../examples/hulls/app.js";
import { createFlakes } from "../examples/hulls/flakes.js";
import { createMouse } from "../addons/fried-probe.js";
import { createCamera } from "../addons/fried-march.js";

const none = () => {}, ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : k === "createImageData" || k === "getImageData" ? (a, b, c, d) => ({ width: c ?? a, height: d ?? b, data: new Uint8ClampedArray(Math.max(4, (c ?? a) * (d ?? b) * 4)) }) : none), set: (t, k, v) => ((t[k] = v), true) });
function page(w, h, makeCard = null, still = false) {
  const canvas = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ctx, getBoundingClientRect: () => ({ left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }), setPointerCapture: none, releasePointerCapture: none, addEventListener: none, removeEventListener: none }; return c; };
  const c = canvas(), over = canvas(), cardCanvas = makeCard ? canvas() : null; let ms = 0; const app = createApp({ canvas: c, cardCanvas, over, size: () => ({ w, h, dpr: 1 }), still, clock: () => (ms += 0.01), loopOptions: { raf: () => 0, caf: none }, makeCanvas: canvas, rendererOptions: { fonts: null, makeCanvas: canvas }, ...(makeCard ? { makeCard } : {}) }), mouse = createMouse(app.ptr.props, { target: over, type: "touch" });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) app.loop.tick((ms += 1000 / 60)); }, line = (y) => String.fromCodePoint(...Array.from(app.hud.ch.subarray(y * app.hud.cols, (y + 1) * app.hud.cols), (k) => k || 32)), all = () => Array.from({ length: app.hud.rows }, (_, y) => line(y)).join("\n");
  const spot = (x, y) => { const r = over.getBoundingClientRect(); return [r.left + (x * r.width) / app.hud.cols, r.top + (y * r.height) / app.hud.rows]; }, press = (name) => { for (let y = app.hud.rows - 1; y > 1; y--) { const x = line(y).indexOf(name); if (x >= 0) { mouse.click(spot(x + 1.5, y + 0.5)); run(0.5); assert.equal(line(1).trim(), app.says, "the whole line can be read"); return; } } assert.fail(`no ${name}`); };
  const bar = (id, t) => { const b = app.bars.find((o) => o.id === id); mouse.click(spot(b.x + 1 + t * (b.w - 3), b.y + 1.5)); run(0.5); }; run(0.6); return { app, c, over, cardCanvas, mouse, run, line, all, spot, press, bar };
}
for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) test(`the hulls' page at ${w} x ${h}: nothing spills over, and each button and bar does its work`, () => {
  const drawn = { on: 0, fail: false }, p = page(w, h, () => /** @type {any} */ ({ lost: false, resize: none, finish: none, render(scene, o) { if (drawn.fail) throw new Error("no such thing"); assert.ok(scene.meshes.length > 10 && scene.sun && o.rules.own.skyRows > 0); drawn.on++; return true; } })), { app } = p, r = p.over.getBoundingClientRect(), q = p.c.getBoundingClientRect();
  assert.ok(r.left >= 0 && r.left + r.width <= w && r.top + r.height <= h); assert.ok((3 * r.height) / app.hud.rows >= 40 && app.plan.each * (r.width / app.hud.cols) >= 44, "big enough for a finger"); assert.ok(app.grid.cols * app.grid.rows <= 27000); assert.ok((app.hud.rows - 2 - app.plan.foot) / app.hud.rows > 0.4, "room for the sea"); assert.ok(q.top >= (2 * r.height) / app.hud.rows - 1);
  const foot = Array.from({ length: app.plan.foot }, (_, y) => p.line(app.hud.rows - app.plan.foot + y)).join("\n"); for (const name of ["shoot", "blow up", "new ship", "from top", "harbour", "real", "smooth", "time it", "card", "Wind", "Blow up with", "Letter size"]) assert.equal(foot.split(name).length, 2, name); assert.match(p.line(0), /She is dry inside .*leans \d+°/);
  p.press("shoot"); assert.equal(app.says, "Fired! Follow the ball."); p.press("shoot"); p.press("shoot"); p.run(2); assert.ok(app.ship.holes.length > 0); p.press("blow up"); assert.ok(app.hulls.count > 3); p.run(1.5); assert.match(app.says, /of her is blown away|^Blown to pieces/); p.press("new ship"); assert.equal(app.ship.holes.length, 0); assert.equal(app.hulls.count, 2);
  p.press("from top"); assert.equal(app.set.view, "above"); assert.ok(app.eye.pos[1] > 18); p.press("on deck"); assert.equal(app.set.view, "on deck"); const e = app.hulls.back(app.ship, ...app.eye.pos); assert.ok(e.x > 0 && e.x < 16 && Math.abs(e.z) < 3, "the eye is on her"); p.press("outside"); assert.equal(app.set.view, "beside");
  p.press("harbour"); assert.equal(app.hulls.ties.length, 10, "her four stays, two ropes, and the four lines of the gun raft"); assert.equal(app.sea.depth, 9); p.run(1); p.press("to sea"); assert.equal(app.hulls.ties.length, 8); p.press("real"); assert.equal(app.hulls.feel.haste, 1); assert.equal(app.shots.pace, 1); p.press("arcade"); assert.equal(app.hulls.feel.haste, 20); assert.ok(app.shots.pace < 0.1); p.press("smooth"); assert.ok(p.all().includes("8-bit")); p.press("8-bit");
  p.press("card"); assert.ok(app.onCard && drawn.on > 0); assert.equal(p.c.style.visibility, "hidden"); assert.equal(p.cardCanvas.style.visibility, "visible"); drawn.fail = true; p.run(0.5); assert.ok(!app.onCard && p.c.style.visibility === "visible", "a card that can't is left"); drawn.fail = false;
  p.bar("wind", 1); assert.equal(app.set.wind, 24); p.bar("wind", 0); assert.equal(app.set.wind, 0); p.bar("powder", 1); assert.equal(app.set.powder, 200); p.bar("powder", 0); assert.equal(app.set.powder, 5); p.bar("width", 0.99); assert.ok(app.set.width <= 4); p.bar("width", 0.01); assert.equal(app.set.width, 12); p.bar("width", 0.7); p.press("new ship");
  // Dragging turns the eye, a tap on her sends a ball there, and one on the water does too.
  const { yaw } = app.set, k = app.shots.list.length, [x, y] = p.spot(app.hud.cols / 2, 8); p.mouse.drag([[x, y], [x + 30, y], [x + 60, y]]); p.run(0.1); assert.notEqual(app.set.yaw, yaw); assert.equal(app.shots.list.length, k); p.mouse.click(p.spot(app.hud.cols / 2, 2 + (app.hud.rows - 2 - app.plan.foot) * 0.55)); assert.equal(app.shots.list.length, k + 1); assert.equal(app.says, "Fired! Follow the ball.");
  p.press("time it"); for (let i = 0; i < 400 && app.busy; i++) p.run(0.05); assert.ok(!app.busy && app.told.length >= 10); p.run(0.5); for (const s of app.told) assert.ok(s.length <= app.hud.cols - 2 && !/NaN|undefined/.test(s), s); for (const s of ["one ship", "6 ships", "70 pieces", "a big blast", "by the card", "16.7"]) assert.ok(p.all().includes(s), s); p.mouse.click([w / 2, h / 3]); p.run(0.5); assert.equal(app.told, null);
});

test("the hulls' page: she can be lost by powder and by balls, a new one comes, and it is said", () => {
  const p = page(360, 740), { app } = p; assert.equal(app.card, null); assert.ok(!/ card /.test(p.all())); p.bar("powder", 0.3); p.press("blow up"); for (let i = 0; i < 60 && !app.gone; i++) { p.run(1); if (i === 20) p.press("blow up"); } assert.ok(app.gone > 0); p.run(0.5); assert.match(p.line(0), /^ Lost in \d+:\d\d .*\d+ pieces $/); p.press("shoot"); assert.match(app.says, /new ship/); p.press("new ship"); assert.equal(app.gone, 0); assert.match(p.line(0), /She is dry/);
  let hits = 0, leaks = 0, n = 0; for (; n < 24 && !app.gone; n++) { p.press("shoot"); let hit = false; for (let k = 0; k < 30; k++) { p.run(0.1); if (!hit && /^Hit! Right in her [a-z ]+\.$/.test(app.says)) { hit = true; hits++; } if (k === 29 && /she leaks!$/.test(app.says)) leaks++; } } for (let i = 0; i < 120 && !app.gone; i++) p.run(1); assert.ok(app.gone > 0, `${app.ship.inside}`); assert.ok(hits >= n * 0.6 && leaks >= 3, `${hits} of ${n} hit and it is said, ${leaks} leaks`);
});

test("the hulls' page: who asks for less motion gets a ship that waits, and no flashes; and nobody gets more than two a second", () => {
  const p = page(360, 740, null, true), { app } = p; assert.equal(app.sea.time, 0); p.press("shoot"); p.run(1); assert.ok(app.sea.time > 0.5);
  for (const calm of [false, true]) { const f = createFlakes({ calm }); let lit = 0; for (let i = 0; i < 300; i++) { if (i % 6 === 0) { const n = f.list.filter((q) => q.k === 2).length; f.see({ what: "blast", x: 0, y: 1, z: 0, much: 9, powder: 40 }); if (f.list.filter((q) => q.k === 2).length > n) lit++; f.see({ what: "smash", x: 1, y: 1, z: 0, dx: 1, dy: 0, dz: 0, kind: "oak" }); } f.step(1 / 60, () => 0); } assert.ok(calm ? lit === 0 : lit > 0 && lit <= 11, `${lit} flashes in five seconds`); }
});

test("the hulls' page: two minutes of everything at once, at every size of character, and its numbers hold", () => {
  const p = page(280, 653), { app } = p; p.bar("wind", 0.9); let n = 11; const r = () => (n = (n * 16807) % 2147483647) / 2147483647, names = ["shoot", "shoot", "shoot", "blow up", "new ship"];
  for (let i = 0; i < 120; i++) { const name = names[Math.floor(r() * 5)]; if (i % 4 === 0) p.press(name); app.tap(r(), r()); if (i % 17 === 0) p.press({ beside: "from top", above: "on deck", "on deck": "outside" }[app.set.view]); if (i % 23 === 0) p.press(app.set.moored ? "to sea" : "harbour"); if (i % 29 === 0) p.press(app.set.arcade ? "real" : "arcade"); if (i % 31 === 0) p.bar("width", r()); p.run(0.5); for (let b = 0; b < app.hulls.on.length; b++) if (app.hulls.on[b]) assert.ok(Number.isFinite(app.hulls.pos[b * 3 + 1]) && app.hulls.pos[b * 3 + 1] < 70); assert.ok(app.eye.pos.every(Number.isFinite)); assert.ok(app.hulls.count <= 100 && app.wood.triangles < 8000); }
});

test("the hulls' page: on her deck some of her is always in the picture, whichever way one looks", () => {
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) {
    const { app, press, run } = page(w, h); app.set.yaw = 2.6; press("from top"); press("on deck"); assert.equal(app.set.view, "on deck"); assert.equal(app.set.yaw, 0.75, "it begins with a look ahead");
    for (let k = 0; k < 12; k++) for (const pitch of [0.04, 0.24, 1.35]) {
      app.set.yaw = 0.75 + (k * Math.PI) / 6; app.set.pitch = pitch; run(0.2); const { eye, grid, hulls } = app, cam = createCamera(eye, { cols: grid.cols, rows: grid.rows, aspect: 2 }), [a, b, c] = eye.pos, f = cam.fw; let hers = 0;
      for (let y = 0.5; y < 20; y++) for (let x = 0.5; x < 16; x++) { const q = cam.unproject((x / 16) * grid.cols, (y / 20) * grid.rows, { n: f, offset: f[0] * (a + f[0] * 10) + f[1] * (b + f[1] * 10) + f[2] * (c + f[2] * 10) }), met = hulls.meet(a, b, c, (q[0] - a) * 4, (q[1] - b) * 4, (q[2] - c) * 4); if (met && hulls.ship[met.body] === 0) hers++; }
      assert.ok(hers / 320 > 0.15, `${w} x ${h}, turned ${k * 30}: ${hers / 3.2} in a hundred`);
    }
    app.set.yaw = 1; press("outside"); assert.equal(app.set.yaw, 2.6, "and beside her it looks from where it did");
  }
});

test("the hulls' page: a shot can be followed from the gun to the hole, in the picture itself, at every size", () => {
  for (const [w, h] of [[280, 653], [360, 740], [390, 844], [740, 360], [1280, 800]]) {
    const { app, over, mouse, line, run, spot: at } = page(w, h), spot = (q) => { const c = createCamera(app.eye, { cols: app.grid.cols, rows: app.grid.rows, aspect: 2 }), v = q.map((a, k) => a - app.eye.pos[k]), d = (n) => v[0] * n[0] + v[1] * n[1] + v[2] * n[2], k = d(c.fw), t = Math.tan((app.eye.fov * Math.PI) / 360); return [(d(c.rt) / k / t / (app.grid.cols / (app.grid.rows * 2)) + 1) / 2, (1 - d(c.up) / k / t) / 2]; }, inside = ([x, y]) => x > 0 && x < 1 && y > 0 && y < 1;
    run(0.5); const m = app.hulls.spot(app.hulls.ships[1], 6.6, 2.8, 0); assert.ok(inside(spot([m.x, m.y, m.z])), `${w}: the gun's muzzle is in the picture`); over.getBoundingClientRect(); for (let y = app.hud.rows - 1; y > 1; y--) { const x = line(y).indexOf("shoot"); if (x >= 0) { mouse.click(at(x + 1.5, y + 0.5)); break; } } const way = [], seen = []; let lit = 0;
    for (let i = 0; i < 24 && !lit; i++) { run(1 / 15); const b = app.shots.list[0]; if (b) { way.push(spot([b.x, b.y, b.z])); seen.push(app.last.scene.meshes.filter((q) => q.mesh.name === "shot" && q.mesh.triangles > 0).length); } lit = app.flakes.list.filter((q) => q.k === 5).length; }
    assert.ok(way.length >= 7, `${w}: ${way.length} pictures of it`); assert.ok(way.every(inside) && seen.every((n) => n === 1)); const first = way[0], end = way[way.length - 1]; assert.ok(Math.hypot((end[0] - first[0]) * app.grid.cols, (end[1] - first[1]) * app.grid.rows * 2) > 7, `${w}: it goes a good way across the picture`);
    for (let i = 1; i < way.length; i++) assert.ok(Math.hypot((way[i][0] - way[i - 1][0]) * app.grid.cols, (way[i][1] - way[i - 1][1]) * app.grid.rows) < 8 * (w > 700 ? 2 : 1), "no leaps from one picture to the next"); assert.equal(lit, 1, "the spot lights up"); assert.match(app.says, /^Hit! Right in her side/); run(1.2); assert.match(app.says, /^Holed/); assert.ok(app.ship.holes.length > 0 && app.flakes.meshes[7].mesh.triangles > 0, "and the hole stays to be seen");
  }
});
