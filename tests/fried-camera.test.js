// fried-camera: what is held on to stays under the fingers, every move is the same at any number of pictures a second and without a jolt,
// it costs nothing at rest, and the calls of a game do what they say. And the hands: what two fingers mean, taps, mouse, keys.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createGameCamera, createCameraHands } from "../addons/fried.camera.js";
import { createCamera } from "../addons/fried-march.js";
import { createSmooth } from "../addons/fried-smooth.js";
import { createMapView, createAtlas } from "../addons/fried-atlas.js";
import { createBoard } from "../addons/fried-board.js";
import { createPointer } from "../addons/fried-pointer.js";
import { createMouse } from "../addons/fried-probe.js";

const make = (o = {}) => { const c = createGameCamera({ near: 6, far: 400, away: 80, tilt: 50, ...o }); c.size(360, 600); c.step(0); return c; };
const rest = (c, most = 600) => { let n = 0; while (c.step(1 / 60)) { n++; assert.ok(n < most, "comes to rest"); } return n; };
const near = (a, b, by = 1e-6, say = "") => assert.ok(Math.abs(a - b) <= by, `${say} ${a} against ${b}`);
const state = (c) => [c.x, c.y, c.z, c.away, c.yaw, c.tilt];
const same = (a, b, by = 1e-6) => a.forEach((v, i) => near(v, b[i], by, `number ${i}:`));

test("camera: a place is where the renderers draw it, with a panel, a lean, hills and characters of another shape too", () => {
  for (const o of [{}, { yaw: 130, tilt: 12 }, { tilt: 89.6, yaw: -40 }, { lean: 25, away: 9 }, { ground: (x, z) => 3 + Math.sin(x / 9) + z / 40, clear: 2, tilt: 9, low: 3 }]) {
    const c = make(o); c.room({ bottom: 180, left: 40 }); rest(c); const e = createCamera(c.camera, { cols: 360, rows: 600, aspect: 1 });
    for (const p of [[3, 2, -9], [-20, 0, 4], [0, 30, -60]]) { const a = e.project(p), b = c.project(...p); if (!a) { assert.equal(b, null); continue; } near(a[0], b.x, 1e-6); near(a[1], b.y, 1e-6); near(a[2], b.depth, 1e-6); }
    const at = c.project(c.x, c.y, c.z); near(at.x, 200, 1e-6, "the middle of what is free"); near(at.y, 210, 1e-6);
  }
  // Characters that aren't as high beside their width as the renderer is told.
  const c = make(); c.size(360, 600, { cols: 90, rows: 60, aspect: 2.1 }); const e = createCamera(c.camera, { cols: 90, rows: 60, aspect: 2.1 }), a = e.project([9, 1, -5]), b = c.project(9, 1, -5); near(a[0] * 4, b.x, 1e-6); near(a[1] * 10, b.y, 1e-6);
});

test("camera: every move is the same at 20, 60 and 144 pictures a second", () => {
  const moves = {
    go: (c) => c.go({ x: 100, z: -60 }, { away: 10, yaw: 90, tilt: 20 }), zoom: (c) => c.zoomBy(3, 20, 500), turn: (c) => c.turnBy(70, -10), key: (c) => c.steer(1, 0.5, 0, 0, 0), room: (c) => c.room({ bottom: 200 }),
    fling: (c) => { c.grab(100, 300); for (let i = 1; i <= 8; i++) { c.pull(100 + i * 9, 300); c.step(1 / 60); } c.drop(); }, shake: (c) => c.shake(1),
  };
  for (const [name, move] of Object.entries(moves)) {
    const seen = [20, 60, 144].map((hz) => { const c = make(); move(c); const out = []; for (let i = 1; i <= hz * 1.5; i++) { c.step(1 / hz); if (i === hz / 2 || i === hz) out.push(...state(c), ...c.camera.pos, ...c.camera.look); } return out; });
    same(seen[0], seen[1], 1e-6); same(seen[2], seen[1], 1e-6); assert.ok(seen[0].some((v, i) => Math.abs(v - [...state(make()), 0, 0, 0, 0, 0, 0][i % 12]) > 0.01), name);
  }
});

test("camera: what two fingers hold stays under them, and a zoom stays where it was left", () => {
  for (const o of [{}, { yaw: 77, tilt: 25 }, { tilt: 88 }, { lean: 30 }]) {
    const c = make(o), u = { ...c.under(200, 320) }; c.grab(200, 320); for (let i = 1; i <= 40; i++) { c.pull(200 + i, 320 - i * 2, 1 + i / 20, i); c.step(1 / 60); } rest(c, 60);
    let q = c.project(u.x, u.y, u.z); near(q.x, 240, 0.2); near(q.y, 240, 0.2); near(c.away, 80 / 3, 0.02); const left = state(c); c.drop(); rest(c); same(state(c), left, 0.05); q = c.project(u.x, u.y, u.z); near(q.x, 240, 0.2);
  }
  // Something high up, as the picture says it: the zoom goes to that, and comes down to the ground again on the way out.
  const mast = { x: 5, y: 18, z: -9 }, c = make({ pick: () => mast }), p = { ...c.project(mast.x, mast.y, mast.z) }; c.zoomBy(8, p.x, p.y); rest(c); let q = c.project(mast.x, mast.y, mast.z); near(q.x, p.x, 0.3); near(q.y, p.y, 0.3); assert.ok(c.y > 14, `risen to ${c.y}`);
  const e = make({ pick: () => mast }), was = [...e.camera.pos]; e.grab(p.x + 60, p.y - 40); e.step(1 / 60); same(e.camera.pos, was, 1e-6); e.drop();             // (a thing beside the finger pulls nothing to it)
  c.pick = null; c.zoomBy(1 / 20, 180, 300); rest(c); assert.ok(c.y < 2, `down at ${c.y}`);
});

test("camera: soft ends. Pulled past one it gives a little, and comes back to it; the land has edges too", () => {
  const c = make({ within: [-50, -50, 50, 50] }); c.grab(180, 300); c.pull(180, 300, 100); rest(c, 60); assert.ok(c.away < 6 && c.away > 4.5, `${c.away}`); c.drop(); rest(c); near(c.away, 6, 0.01);
  c.grab(180, 300); c.pull(180, 300, 1e-4); rest(c, 60); assert.ok(c.away > 400 && c.away < 520); c.drop(); rest(c); near(c.away, 400, 0.2);
  c.zoomTo(0.4); rest(c); c.grab(180, 300); c.pull(-4000, 300); rest(c, 60); assert.ok(c.x > 50 && c.x < 90, `${c.x}`); c.drop(false); rest(c); near(c.x, 50, 0.1); c.zoomBy(99); rest(c); near(c.away, 6, 0.01);
  const own = make({ within: (w) => [0, 0, w > 50 ? 0 : 30, 0] }); own.go({ x: 99, z: 9 }, { wide: 40 }); rest(own); near(own.wide, 40, 1e-6); same([own.x, own.z], [30, 0]); near(own.project(50, 0, 0).x - own.project(10, 0, 0).x, 360, 1e-6); own.zoomBy(1 / 3); rest(own); own.go(null); rest(own); near(own.x, 0, 1e-6, "a land that depends on the zoom");
  const map = make({ within: [-50, -50, 50, 50], inside: 1, tilt: 89, far: 60, away: 60 }); map.go({ x: 50, z: 50 }, { away: 20 }); rest(map); const e = map.under(360, 600); near(e.x, 50, 0.1); near(e.z, 50, 0.8);
});

test("camera: no jolt. Speed never jumps when it sets off, arrives, or is sent elsewhere on the way", () => {
  const c = make(), hz = 240, seen = []; c.go({ x: 60, z: 0 }, { away: 30, seconds: 1 }); let was = null;
  for (let i = 0; i < hz * 3; i++) { if (i === 110) c.go({ x: -40, z: 50 }, { seconds: 1.2 }); if (i === 300) c.back({ seconds: 0.8 }); c.step(1 / hz); const s = [c.x, c.z, Math.log(c.away) * 50]; if (was) seen.push(s.map((v, k) => (v - was[k]) * hz)); was = s; }
  const fast = Math.max(...seen.flat().map(Math.abs)); for (let i = 1; i < seen.length; i++) for (let k = 0; k < 3; k++) assert.ok(Math.abs(seen[i][k] - seen[i - 1][k]) < fast * 0.06, `at ${i}: ${seen[i - 1][k]} to ${seen[i][k]}`);
  // A finger that lets go in full swing.
  const f = make(); f.grab(180, 200); let x = 0; for (let i = 1; i <= 20; i++) { f.pull(180, 200 + i * 10); x = f.z; f.step(1 / 60); } const v = f.z - x; f.drop(); x = f.z; f.step(1 / 60); near(f.z - x, v, Math.abs(v) * 0.12); rest(f); assert.ok(Math.abs(f.z - x) > Math.abs(v) * 8, "it runs on");
});

test("camera: a long way is flown higher up, a short one isn't, and `rise: false` never is", () => {
  const top = (to, v) => { const c = make({ away: 20 }); let most = 0; c.go(to, v); while (c.step(1 / 60)) most = Math.max(most, c.away); near(c.x, to.x, 1e-9); return most; };
  assert.ok(top({ x: 300, z: 0 }, {}) > 60); assert.ok(top({ x: 5, z: 0 }, {}) < 21); near(top({ x: 300, z: 0 }, { rise: false }), 20, 1e-6);
});

test("camera: frame has all of them in the part that is free, and as large as they go", () => {
  const list = [{ x: 0, y: 0, z: 0, r: 5 }, { x: 40, y: 2, z: -30, r: 8 }, { x: -20, y: 0, z: -60, r: 4 }];
  for (const o of [{ yaw: 20, tilt: 35 }, { yaw: -100, tilt: 70 }, { yaw: 0, tilt: 15 }, { yaw: 45, tilt: 40, lean: 20 }]) {
    const c = make(o); c.room({ bottom: 200, right: 40 }); c.frame(list, { pad: 10 }); rest(c); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of list) for (let i = 0; i < 1500; i++) { const a = i * 2.4, z = 1 - (2 * (i + 0.5)) / 1500, s = Math.sqrt(1 - z * z), q = c.project(p.x + p.r * s * Math.cos(a), p.y + p.r * z, p.z + p.r * s * Math.sin(a)); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    assert.ok(x0 > 9.5 && x1 < 310.5 && y0 > 9.5 && y1 < 390.5, `${[x0, x1, y0, y1]}`); assert.ok(x1 - x0 > 296 || y1 - y0 > 370, `large enough: ${[x1 - x0, y1 - y0]}`);
  }
  const one = make(); one.frame({ x: 9, z: 9 }); rest(one); near(one.away, 6, 0.01);
});

test("camera: a finger that turns it round a ship that is turning herself: no swinging to and fro, held still or not, at any number of pictures", () => {
  const DEG = 180 / Math.PI, turn = (a) => ((a % 360) + 540) % 360 - 180;
  for (const fps of [60, 90, 120]) {
    const ship = { x: 0, y: 0, z: 0, yaw: 0 }, r = rig({ fling: 0 }), { cam } = r; cam.follow(ship, { seconds: 0, keep: true, away: 17, yaw: () => ship.yaw * DEG }); let was = cam.yaw, speed = 0, most = 0;
    const go = (n, finger) => { for (let i = 0; i < n; i++) { ship.yaw += 0.17 / fps; finger(i); cam.step(1 / fps); const v = turn(cam.yaw - was) * fps; if (i > 8) most = Math.max(most, Math.abs(v - speed)); speed = v; was = cam.yaw; } };
    r.a.down(0, [100, 300]); let x = 100; go(fps, () => r.a.move([(x += 60 / fps), 300])); near(speed, 0.17 * DEG - 24, 0.3, "her own turn and the finger's");
    // (A thumb that is held still trembles: a word from it in every third picture.)
    go(fps * 2, (i) => { if (i % 3 === 0) r.a.move([x + (i % 2) * 0.1, 300]); }); near(speed, 0.17 * DEG, 1.5); const off = turn(cam.yaw - ship.yaw * DEG); assert.ok(off < -15 && off > -24, `as far as the finger went: ${off}`); r.a.up(); go(fps, () => {}); near(turn(cam.yaw - ship.yaw * DEG), off, 0.1, "and it stays there");
    assert.ok(most < 12, `${fps}: the speed changes by ${most} degrees a second from one picture to the next`);
  }
});

test("camera: a ship that is led doesn't shiver where a game moves sixty times a second and the screen ninety", () => {
  const ship = { x: 0, z: 0 }, c = make({ away: 30 }); c.follow(ship, { seconds: 0, ahead: 0.6 }); let t = 0, done = 0, was = 0, most = 0;
  for (let i = 0; i < 400; i++) { t += 1 / 90; while ((done + 1) / 60 <= t + 1e-9) { done++; ship.x += 2.8 / 60; } c.step(1 / 90); const lead = c.x - ship.x; if (i > 300) most = Math.max(most, Math.abs(lead - was)); was = lead; } near(was, 1.68, 0.02); assert.ok(most * c.unit < 0.15, `${most * c.unit} pixels`);
});

test("camera: a finger that comes down while it is still on its way to somebody takes the picture as it is, without a jump", () => {
  for (const wait of [5, 20, 45]) {
    const ship = { x: 0, z: 0 }, c = make({ x: 30, z: 20 }); c.follow(ship, { away: 17, tilt: 20, keep: true, yaw: () => 90 }); for (let i = 0; i < wait; i++) c.step(1 / 90); const yaw = c.yaw; let x = c.x; c.grab();
    for (let i = 0; i < 90; i++) { c.pull(0, 0, 1, i * 0.1); c.step(1 / 90); near(c.yaw, yaw + i * 0.1, 0.5, "the turn is the finger's"); assert.ok(Math.abs(c.x - x) < 3, `${c.x - x}`); x = c.x; } near(c.x, 0, 0.05);
  }
});

test("camera: it goes along with what moves, without lag, lets go when it is pulled, and turns with it", () => {
  const ship = { x: 0, y: 2, z: 0, yaw: 0 }, c = make(); c.follow(ship, { away: 20, seconds: 0.4, up: 1 }); for (let i = 0; i < 90; i++) { ship.x += 0.3; c.step(1 / 60); if (i > 30) { near(c.x, ship.x, 1e-9); near(c.y, 3, 1e-9); } } assert.equal(c.following, ship);
  c.zoomBy(2); rest2(c, ship); near(c.away, 10, 0.01); near(c.x, ship.x, 1e-9); c.back(); rest(c); assert.equal(c.following, null); near(c.x, 0); near(c.away, 80, 1e-6);
  c.follow(ship, { seconds: 0, keep: true, yaw: () => ship.yaw * 57.29577951308232 }); ship.yaw = 1; c.step(1 / 60); near(c.yaw, 57.2957795, 1e-6); c.grab(); c.pull(0, 0, 1, 30); rest2(c, ship); c.drop(); ship.yaw = 1.5; rest2(c, ship); near(c.yaw, 1.5 * 57.2957795 + 30, 0.02); assert.ok(c.following);
  // Gone from the game: it stays where she was last.
  let there = /** @type {any} */ (ship); c.follow(() => there, { seconds: 0 }); there = null; c.step(1 / 60); assert.equal(c.following, null); near(c.x, ship.x);
  const led = make(), car = { x: 0, z: 0 }; led.follow(car, { seconds: 0, ahead: 1 }); for (let i = 0; i < 300; i++) { car.x += 0.1; led.step(1 / 60); } near(led.x - car.x, 6, 0.1);
});
function rest2(c, ship) { for (let i = 0; i < 60; i++) { ship.x += 0.1; c.step(1 / 60); } }

test("camera: back goes the whole way back, and to whom it followed", () => {
  const ship = { x: 9, y: 0, z: 9 }, c = make(), first = state(c); c.follow(ship, { away: 12 }); rest2(c, ship); c.go({ x: -30, z: 0 }, { away: 40, yaw: 20 }); rest(c); c.frame([{ x: 0, z: 0, r: 9 }]); rest(c);
  assert.equal(c.back(), true); rest(c); same([c.x, c.away, c.yaw], [-30, 40, 20], 1e-6); assert.equal(c.back(), true); assert.equal(c.following, ship); rest2(c, ship); rest2(c, ship); near(c.x, ship.x, 1e-9); near(c.away, 12, 1e-6); assert.ok(c.back()); rest(c); same(state(c), first, 1e-6); assert.equal(c.back(), false);
  const v = c.view(), d = make(); d.put(v, v); same(state(d), state(c), 1e-9); assert.deepEqual(JSON.parse(JSON.stringify(v)), v);
});

test("camera: a blast shakes it, less from further off, and never for who wants it calm", () => {
  const swing = (c) => { let most = 0; const at = [...c.camera.look]; for (let i = 0; i < 90; i++) { c.step(1 / 60); most = Math.max(most, Math.hypot(...c.camera.look.map((v, k) => v - at[k]))); } rest(c); near(Math.hypot(...c.camera.look.map((v, k) => v - at[k])), 0); return most; };
  const shaken = (at) => { const c = make(); c.shake(1, at); return swing(c); }; const all = shaken(null), by = shaken({ x: 0, z: 0 }), far = shaken({ x: 900, z: 0 }); assert.ok(all > by && by > all * 0.6 && far < by * 0.1 && all > 1, `${all} ${by} ${far}`);
  const c = make({ calm: true }); c.shake(1); assert.equal(swing(c), 0); let there = null; c.go({ x: 50, z: 0 }, { done: (v) => { there = v; } }); assert.equal(there, true); near(c.x, 50); c.grab(9, 9); for (let i = 0; i < 9; i++) { c.pull(9 + i * 20, 9); c.step(1 / 60); } const x = c.x; c.drop(); rest(c); near(c.x, x, 8, "nothing runs on");
});

test("camera: at rest it works nothing out, and no step leaves rubbish", () => {
  const c = make(); rest(c); let asked = 0; c.ground = () => { asked++; return 0; }; rest(c); asked = 0; for (let i = 0; i < 50; i++) assert.equal(c.step(1 / 60), false); assert.equal(asked, 0); const cam = c.camera, pos = cam.pos; c.go({ x: 9, z: 9 }); rest(c); assert.equal(c.camera, cam); assert.equal(cam.pos, pos);
  const script = `import { createGameCamera } from ${JSON.stringify(new URL("../addons/fried-camera.js", import.meta.url).href)}; const c = createGameCamera({ within: [-99, -99, 99, 99] }); c.grab(9, 9); const go = (n) => { for (let i = 0; i < n; i++) { c.pull(i % 300, 99, 1 + (i % 9) / 9, i % 50); c.step(1 / 60); c.project(1, 2, 3); } }; go(60000); gc(); const was = process.memoryUsage().heapUsed; go(60000); console.log((process.memoryUsage().heapUsed - was) / 60000);`;
  const r = spawnSync(process.execPath, ["--expose-gc", "--input-type=module", "-e", script], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); assert.ok(Number(r.stdout) < 24, `${r.stdout} bytes a picture`);
});

test("camera: 8-bit when a game asks for it: twelve pictures a second, and the same way", () => {
  const c = make({ smooth: createSmooth({ value: 0 }) }), d = make(); let n = 0; for (const q of [c, d]) q.go({ x: 50, z: 0 }, { seconds: 1 }); for (let i = 0; i < 60; i++) { if (c.step(1 / 60)) n++; d.step(1 / 60); } assert.ok(n >= 11 && n <= 13, `${n}`); rest(c); rest(d); same(c.camera.pos, d.camera.pos, 1e-9);
});

test("camera: it stays above the land", () => { const ground = (x, z) => 12 * Math.exp(-(x * x + z * z) / 400), c = make({ ground, clear: 1.5, low: 2, tilt: 4, away: 30, x: 0, z: -30, yaw: 0 }); for (let k = 0; k < 24; k++) { c.turnBy(15); rest(c); const [x, y, z] = c.camera.pos; assert.ok(y > ground(x, z) + 1.3, `${y} over ${ground(x, z)}`); const q = c.project(c.x, c.y, c.z); near(q.x, 180, 1e-6); near(q.y, 300, 1e-6); } });

test("camera: detail by the zoom, with some slack so that it doesn't flicker", () => {
  const c = make(), E = [2, 10, 40]; assert.equal(c.stage(E, -1, 1), 0); assert.equal(c.stage(E, -1, 10), 2); assert.equal(c.stage(E, 1, 10.5), 1); assert.equal(c.stage(E, 1, 11.3), 2); assert.equal(c.stage(E, 2, 9.5), 2); assert.equal(c.stage(E, 2, 8.7), 1); assert.equal(c.stage(E, 0, 999), 3);
  assert.ok(c.sees(0, 0, 0)); assert.ok(!c.sees(300, 0, 0, 5)); assert.ok(c.sees(300, 0, 0, 290)); near(c.zoom, Math.log(400 / 80) / Math.log(400 / 6), 1e-9); c.zoomTo(1); rest(c); near(c.zoom, 1, 1e-6);
});

test("camera: a flat map, with y up or down, and the map and the board of fried along with it", () => {
  const c = createGameCamera({ flat: "up", near: 40, far: 1, unit: 4, x: 100, y: 50, within: [0, 0, 400, 300] }); c.size(360, 600); c.step(0); near(c.unit, 4); let p = c.under(180, 300); near(p.x, 100); near(p.y, 50); p = c.under(180, 260); near(p.y, 60, 1e-6, "up is more");
  const d = createGameCamera({ flat: "down", near: 40, far: 1, unit: 4, x: 100, y: 50 }); d.size(360, 600); d.step(0); near(d.under(180, 260).y, 40);
  c.zoomBy(2, 300, 100); const u = { ...c.under(300, 100) }; rest(c); p = c.project(u.x, u.y); near(p.x, 300, 0.2); near(p.y, 100, 0.2); near(c.unit, 8, 0.01); c.size(600, 360); near(c.unit, 8, 0.01, "a phone that is turned keeps its zoom");
  c.turnBy(30); rest(c); const v = c.toMap(createMapView({ cols: 120, rows: 36, unit: 1, least: 0.01, most: 99, aspect: 2, smooth: 1 })); for (const [x, y] of [[100, 50], [120, 70]]) { const q = c.project(x, y), at = v.to(x, y); near(((at[0] + v.slide[0] - 60) * v.stretch + 60) * 5, q.x, 5.1); near(((at[1] + v.slide[1] - 18) * v.stretch + 18) * 10, q.y, 10.1); } assert.ok(createAtlas);
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true }), board = createBoard({ canvas: { style: {}, getContext: () => ctx }, makeCanvas: () => ({ getContext: () => ctx }) }); board.resize(600, 360); c.turnBy(-30); rest(c); const e = c.edge(); board.flat(e.x, e.y, e.unit); const a = board.project(110, 60, 0), b = c.project(110, 60); near(a.x, b.x, 0.3); near(a.y, b.y, 0.3);
  c.shake(1); let most = 0; const x = c.edge().x; for (let i = 0; i < 30; i++) { c.step(1 / 60); most = Math.max(most, Math.abs(c.edge().x - x) * c.unit); } assert.ok(most > 3); rest(c); near(c.edge().x, x, 1e-9); c.frame([{ x: 10, y: 10 }, { x: 90, y: 60 }], { pad: 20 }); rest(c); near(c.project(10, 10).y, 340, 0.5); near(c.project(90, 60).y, 20, 0.5);
});

test("camera: wrong settings are said in words", () => {
  assert.throws(() => createGameCamera({ nearest: 3 }), /no option "nearest".*near/); assert.throws(() => createGameCamera({ near: 9, far: 3 }), /near is less than far/); assert.throws(() => createGameCamera({ flat: "left" }), /"up" or "down"/); assert.throws(() => createGameCamera({ tilt: NaN }), /tilt is a number/);
  const c = make(); assert.throws(() => c.go({ x: NaN, z: 0 }), /x is a number/); assert.throws(() => c.follow({}), /a thing with x and z/); assert.throws(() => { c.within = [3, 3, 1, 1]; }, /within is/); assert.throws(() => c.frame([{ x: 1 }]), /z is a number/);
});

// ---- hands
function rig(o = {}, h = {}) {
  let ms = 1000; const cam = make(o), said = [], hands = createCameraHands(cam, { now: () => ms, onTap: (p) => said.push(`tap ${p.x},${p.y}`), ...h }), [a, b] = [1, 2].map((id) => createMouse(hands.props, { type: "touch", id })), mouse = createMouse(hands.props, {});
  const run = (n = 1) => { for (let i = 0; i < n; i++) { ms += 1000 / 60; cam.step(1 / 60); } }, slide = (to, n = 30) => { const from = [a.x, a.y, b.x, b.y]; for (let i = 1; i <= n; i++) { const p = from.map((v, k) => v + ((to[k] - v) * i) / n); a.move([p[0], p[1]]); b.move([p[2], p[3]]); run(); } run(12); };
  return { cam, hands, a, b, mouse, said, run, slide, wait: (t) => { ms += t; } };
}

test("hands: two fingers zoom, turn and pull at once, and the ground between them stays there", () => {
  const r = rig({ tilt: 80 }); r.a.down(0, [130, 300]); r.b.down(0, [230, 300]); r.slide([118, 300, 242, 300]); const mid = { ...r.cam.under(180, 300) }, left = { ...r.cam.under(118, 300) };
  r.slide([140, 180, 260, 400], 50); let q = r.cam.project(mid.x, mid.y, mid.z); near(q.x, 200, 1.5); near(q.y, 290, 1.5); q = r.cam.project(left.x, left.y, left.z); near(q.x, 140, 14, "the finger itself"); near(q.y, 180, 14); assert.ok(r.cam.yaw > 45 && r.cam.yaw < 65, `turned ${r.cam.yaw}`); assert.ok(r.cam.away < 45);
  const was = state(r.cam); r.b.up(); r.a.up(); r.run(90); same(state(r.cam), was, 0.2); assert.deepEqual(r.said, [], "and no tap");
});

test("hands: two that slide up together tilt, and go on to a zoom when they part", () => {
  const r = rig(); r.a.down(0, [120, 400]); r.b.down(0, [240, 410]); r.slide([120, 320, 240, 330]); assert.ok(r.cam.tilt < 35 && r.cam.tilt > 20, `${r.cam.tilt}`); near(r.cam.away, 80, 1e-6); near(r.cam.yaw, 0, 1e-6); r.slide([70, 320, 290, 330]); assert.ok(r.cam.away < 55, `${r.cam.away}`);
  const no = rig({}, { tilt: false }); no.a.down(0, [120, 400]); no.b.down(0, [240, 410]); no.slide([120, 320, 240, 330]); near(no.cam.tilt, 50, 1e-6); assert.ok(no.cam.z > 5, "then it pulls"); const level = rig(); level.a.down(0, [120, 400]); level.b.down(0, [240, 400]); level.slide([180, 400, 300, 400]); assert.ok(level.cam.x < -4 && Math.abs(level.cam.tilt - 50) < 1e-6, "sideways pulls");
});

test("hands: one finger of a pinch goes on by itself, and lands no tap", () => {
  const r = rig(); r.a.down(0, [120, 300]); r.b.down(0, [240, 300]); r.slide([100, 300, 260, 300]); const u = { ...r.cam.under(100, 300) }; r.b.up(); r.run(5); for (let i = 1; i <= 40; i++) { r.a.move([100 + i * 3, 300]); r.run(); } r.run(12); near(r.cam.project(u.x, u.y, u.z).x, 220 - 14, 3); r.a.up(); r.run(60); assert.deepEqual(r.said, []); assert.equal(r.hands.busy, false);
  r.a.click([50, 60]); assert.deepEqual(r.said, ["tap 50,60"]);
});

test("hands: two quick taps go closer there, a second that stays slides the zoom, and a slow one is a tap", () => {
  const r = rig(), u = { ...r.cam.under(100, 200) }; r.a.click([100, 200]); r.run(4); r.a.click([100, 200]); r.run(90); near(r.cam.away, 80 / 2.2, 0.05); const q = r.cam.project(u.x, u.y, u.z); near(q.x, 100, 0.3); near(q.y, 200, 0.3); assert.equal(r.said.length, 1);
  r.wait(900); r.a.click([100, 200]); r.wait(900); r.a.click([100, 200]); assert.equal(r.said.length, 3); r.wait(900); r.a.click([100, 200]); r.run(3); const was = r.cam.away; r.a.down(0, [100, 200]); for (let i = 1; i < 40; i++) { r.a.move([100, 200 - i * 3]); r.run(); } assert.ok(r.cam.away > was * 2, "up goes further off"); r.a.up();
  const off = rig({}, { twice: 0 }); off.a.click([9, 9]); off.a.click([9, 9]); off.run(60); assert.equal(off.said.length, 2); near(off.cam.away, 80, 1e-6);
});

test("hands: a mouse pulls, turns with the right button, and its wheel zooms to where it points", () => {
  const r = rig(); const u = { ...r.cam.under(60, 90) }; r.mouse.wheel(-240, [60, 90]); r.run(90); let q = r.cam.project(u.x, u.y, u.z); near(q.x, 60, 0.3); near(q.y, 90, 0.3); assert.ok(r.cam.away < 55); const a = r.cam.away; r.mouse.wheel(-20, [60, 90], { ctrlKey: true }); r.run(60); assert.ok(r.cam.away < a * 0.85, "a touchpad's pinch");
  r.mouse.down(2, [100, 100]); for (let i = 1; i < 30; i++) { r.mouse.move([100 + i * 4, 100 - i]); r.run(); } r.mouse.up(2); assert.ok(r.cam.yaw < -30 && r.cam.tilt < 45); r.run(60); const v = { ...r.cam.under(200, 300) }; r.mouse.down(0, [200, 300]); r.mouse.move([206, 300]); r.mouse.move([260, 340]); r.run(40); q = r.cam.project(v.x, v.y, v.z); near(q.x, 254, 1); near(q.y, 340, 1);
  r.mouse.wheel(-100); r.mouse.move([300, 340]); r.run(30); assert.ok(r.hands.busy); r.mouse.up(0); r.run(90); assert.ok(!r.cam.moving);
});

test("hands: keys glide, stop gently, and are let go when the page is left; a field keeps its own", () => {
  const r = rig(), key = (k, type = "keydown", more = {}) => r.hands.key({ key: k, type, preventDefault() {}, ...more }); assert.ok(key("ArrowRight")); r.run(30); const x = r.cam.x; assert.ok(x > 5); assert.ok(key("ArrowRight", "keyup")); r.run(90); assert.ok(r.cam.x > x && !r.cam.moving); key("+"); r.run(30); key("+", "keyup"); r.run(60); assert.ok(r.cam.away < 50);
  key("ArrowUp", "keydown", { shiftKey: true }); r.run(20); key("ArrowUp", "keyup", { shiftKey: true }); r.run(60); assert.ok(r.cam.tilt > 55); key("ArrowLeft"); r.run(5); r.hands.release(); r.run(120); assert.ok(!r.cam.moving); assert.equal(key("a"), false); assert.equal(key("ArrowLeft", "keydown", { ctrlKey: true }), false); assert.equal(key("ArrowLeft", "keydown", { target: { closest: () => ({}) } }), false);
});

test("camera: what is let go runs on to a stop and doesn't creep, the same at any number of pictures, and something else can be asked for on the way", () => {
  for (const speed of [180, 600, 2400]) {
    const ends = [20, 60, 144].map((fps) => {
      const c = make(); c.grab(60, 300); for (let i = 1; i <= 30; i++) { c.pull(60 + (i * speed) / 300, 300); c.step(1 / 300); } const u = c.unit, x0 = c.x; c.drop(); let t = 0, creeps = 0, was = c.x, last = Infinity;
      while (c.step(1 / fps)) { t += 1 / fps; assert.ok(t < 2, "comes to a stop"); const v = (Math.abs(c.x - was) * u) * fps; assert.ok(v <= last + 1e-6, "ever slower"); last = v; was = c.x; if (v < 10) creeps += 1 / fps; }
      assert.ok(t < 1.6, `${speed}: still moves after ${t} seconds`); assert.ok(creeps <= 0.15 + 1 / fps, `${speed}: creeps for ${creeps} seconds`); assert.ok((x0 - c.x) * u > speed * 0.12, "it does run on"); return c.x;
    }); near(ends[0], ends[1], 1e-6); near(ends[2], ends[1], 1e-6);
  }
  const fly = () => { const c = make(); c.grab(60, 300); for (let i = 1; i <= 10; i++) { c.pull(60 + i * 12, 300); c.step(1 / 60); } c.drop(); for (let i = 0; i < 12; i++) c.step(1 / 60); return c; };
  let c = fly(); c.go({ x: 5, z: 5 }); rest(c); same([c.x, c.z], [5, 5]); c = fly(); const x = c.x; c.hold(); rest(c); near(c.x, x); c = fly(); const at = { ...c.under(200, 200) }; c.zoomBy(2, 200, 200); rest(c); near(c.project(at.x, 0, at.z).x, 200, 0.2);
  c = make({ within: [-4, -4, 4, 4] }); c.grab(60, 300); for (let i = 1; i <= 10; i++) { c.pull(60 + i * 12, 300); c.step(1 / 60); } c.drop(); rest(c); near(c.x, -4, 1e-6, "and no further than the land"); c.within = [-2, -4, 4, 4]; rest(c); near(c.x, -2, 1e-6);
});

test("hands: north stays up with turn: false, and the tilt with tilt: false, for the right button, Shift, the keys and round a thing too", () => {
  for (const off of ["turn", "tilt"]) {
    const r = rig({}, { [off]: false }), { cam } = r, kept = off === "turn" ? () => cam.yaw : () => cam.tilt, other = off === "turn" ? () => cam.tilt : () => cam.yaw, key = (type, k, shiftKey = false) => r.hands.key({ type, key: k, shiftKey });
    const still = (name, act) => { const a = kept(), b = other(); act(); r.run(40); near(kept(), a, 1e-9, `${name}, ${off}:`); assert.ok(Math.abs(other() - b) > 2, `${name}: the other one still goes`); };
    still("right button", () => r.mouse.drag([[100, 300], [130, 320], [160, 340]], 2, { between: () => r.run() }));
    still("shift and the arrows", () => { key("keydown", "ArrowLeft", true); key("keydown", "ArrowUp", true); r.run(20); key("keyup", "ArrowLeft", true); key("keyup", "ArrowUp", true); });
    cam.follow({ x: 0, z: 0 }, { seconds: 0, keep: true }); r.wait(900); still("round a thing", () => r.a.drag([[100, 300], [130, 320], [160, 340]], 0, { between: () => r.run() }));
    r.hands.set[off] = true; const was = kept(); r.mouse.drag([[100, 300], [130, 320], [160, 340]], 2, { between: () => r.run() }); r.run(40); assert.ok(Math.abs(kept() - was) > 2, "and can be let on again");
  }
});

test("hands: two quick taps can be the game's own", () => {
  const twice = [], r = rig({}, { onTwice: (p) => { twice.push([p.x, p.y]); return twice.length !== 2; } }), { cam } = r, far = cam.away, two = () => { r.wait(900); r.a.click([150, 250]); r.wait(120); r.a.click([152, 251]); r.run(60); };
  two(); assert.deepEqual(twice, [[152, 251]]); near(cam.away, far); assert.deepEqual(r.said, ["tap 150,250"], "the second isn't a tap as well"); two(); near(cam.away, far / 2.2, 0.1, "given back false: closer after all");
  // A second tap that slides is still a zoom, unless quick taps are off: then the word comes all the same, and a slide pulls.
  const slide = () => { r.wait(900); r.a.click([150, 250]); r.wait(120); r.a.drag([[150, 250], [150, 290], [150, 340]], 0, { between: () => r.run() }); r.run(90); }; let was = cam.away; slide(); assert.ok(cam.away < was * 0.7); assert.equal(twice.length, 2);
  r.hands.set.twice = 0; was = cam.away; slide(); near(cam.away, was, 1e-6); two(); assert.equal(twice.length, 3); near(cam.away, was, 1e-6);
});

test("hands: what the game takes, and whom it follows", () => {
  const seen = [], r = rig({}, { takes: (p) => p.y > 100, onDrag: (p) => seen.push(p.y) }); r.a.drag([[50, 50], [80, 50], [120, 60]], 0, { between: () => r.run() }); assert.ok(seen.length >= 1); near(r.cam.x, 0, 1e-9); r.a.click([50, 50]); assert.equal(r.said.length, 1); r.a.click([51, 50]); assert.equal(r.said.length, 2, "two quick taps of the game's own are two");
  const ship = { x: 0, y: 0, z: 0 }; r.cam.follow(ship, { seconds: 0 }); r.a.down(0, [100, 300]); r.b.down(0, [200, 300]); r.slide([80, 300, 220, 300]); assert.equal(r.cam.following, ship, "a pinch stays with her"); r.b.up(); r.a.up(); r.wait(900); r.a.drag([[100, 300], [140, 300], [180, 300]], 0, { between: () => r.run() }); assert.equal(r.cam.following, null, "a pull lets go");
  r.cam.follow(ship, { seconds: 0, keep: true }); const yaw = r.cam.yaw; r.wait(900); r.a.drag([[100, 300], [140, 300], [180, 300]], 0, { between: () => r.run() }); r.run(30); assert.equal(r.cam.following, ship); assert.ok(r.cam.yaw < yaw - 10); r.hands.set.on = false; r.wait(900); const s = state(r.cam); r.a.drag([[100, 300], [180, 300]]); r.run(30); same(state(r.cam), s, 0.1);
});

test("pointer: two fingers say where each of them is, when they begin and end, and which one stays", () => {
  const said = [], ptr = createPointer({ pinchToDrag: true, onDown: (p, q) => said.push(`down${q.after ? " after" : ""}`), onUp: () => said.push("up"), onTap: () => said.push("tap"), onPinchStart: (f) => said.push(`start ${f.x}`), onPinch: (p, by, e, turn, f) => said.push(`${f.x[0]},${f.y[0]} ${f.x[1]},${f.y[1]}`), onPinchEnd: () => said.push("end") }), [a, b] = [1, 2].map((id) => createMouse(ptr.props, { type: "touch", id }));
  a.down(0, [10, 10]); b.down(0, [50, 10]); b.move([60, 20]); a.up(); b.up(); assert.deepEqual(said, ["down", "up", "start 10,50", "10,10 60,20", "end", "down after", "up"]); assert.equal(ptr.presses.size, 0);
  // Without the new setting all is as it was: the finger that stays does nothing.
  const old = [], q = createPointer({ onDown: () => old.push("down"), onUp: () => old.push("up"), onTap: () => old.push("tap"), onPinch: () => old.push("pinch") }), [c, d] = [1, 2].map((id) => createMouse(q.props, { type: "touch", id })); c.down(0, [10, 10]); d.down(0, [50, 10]); d.move([60, 20]); c.up(); d.move([90, 90]); d.up(); assert.deepEqual(old, ["down", "up", "pinch"]); c.click([5, 5]); assert.deepEqual(old.slice(3), ["down", "tap", "up"]);
});

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
test("camera: a game in TypeScript compiles against it", { skip: !existsSync(path.join(root, "node_modules/.bin/tsc")) && "tsc not installed" }, () => { const r = spawnSync(path.join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2022,dom", "--allowJs", "false", "--skipLibCheck", "false", "tests/types/camera.ts"], { cwd: root, encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr); });
