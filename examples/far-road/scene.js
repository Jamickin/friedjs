// The road seen from low behind a car, and the cars on it. Plain data in, characters out, so all of it runs in Node
// (tests/fried-far.test.js).
import { createLook, RAMPS } from "../../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createCamera } from "../../addons/fried-march.js";
import { createFar, veil } from "../../addons/fried-far.js";
import { createFine } from "../../addons/fried-fine.js";
import { SMALL } from "../../addons/fried-grid.js";
import { box, buildRoad, headingAt, LONG, spot, STUFF } from "./road.js";

export const look = createLook("scratch");
const FULL = ["#", "#"], OUT = { ch: 0, fg: 0, bg: undefined }, LANE = -1.85, ROADS = new Set(["road", "line", "kerb"].map((k) => 1 + Object.keys(STUFF).indexOf(k)));

// A car on (0, 0, 0), its nose along x. Its lamps are what shows of it far off.
export function car(paint) {
  const at = (t, x, y, z) => { for (let i = 0; i < t.length; i += 3) { t[i] += x; t[i + 1] += y; t[i + 2] += z; } return t; }, part = (tris, stuff) => ({ mesh: createMesh(Float32Array.from(tris)), id: 50, ...stuff });
  return [
    part(at(box(4.4, 0.75, 1.8), 0, 0.35, 0), { color: paint, ramp: RAMPS.dense }), part(at(box(2.4, 0.6, 1.6, 0.8), -0.3, 1.1, 0), { color: 0xd8e4e8, ramp: RAMPS.metal }), part([...at(box(0.7, 0.4, 1.9), 1.4, 0, 0), ...at(box(0.7, 0.4, 1.9), -1.4, 0, 0)], { color: 0x8a8a92, ramp: RAMPS.dense }),
    part([...at(box(0.06, 0.25, 0.4), -2.22, 0.7, 0.65), ...at(box(0.06, 0.25, 0.4), -2.22, 0.7, -0.65)], { color: 0xff5030, emit: { ch: "=" }, keep: true }), part([...at(box(0.06, 0.25, 0.4), 2.22, 0.6, 0.65), ...at(box(0.06, 0.25, 0.4), 2.22, 0.6, -0.65)], { color: 0xfff0c0, emit: { ch: "o" }, keep: true }),
  ];
}
// Its meshes at `at`, turned by `a`.
export function placed(meshes, at, a) {
  const c = Math.cos(a), n = Math.sin(a);
  return meshes.map((e) => { const P = e.mesh.positions, out = new Float32Array(e.mesh.triangles * 9); for (let i = 0; i < out.length; i += 3) { out[i] = P[i] * c - P[i + 2] * n + at[0]; out[i + 1] = P[i + 1] + at[1]; out[i + 2] = P[i] * n + P[i + 2] * c + at[2]; } return { ...e, mesh: createMesh(out) }; });
}

/** The road and all that is drawn of it: `drive(dt)` moves it on, `draw(grid)` draws it. far: options for createFar. backing: a fried-backing setting. */
export function createScene({ length, far: options, fine: size, backing = null } = {}) {
  const mesh = createMeshRenderer(), mesh2 = createMeshRenderer(), fine = createFine(size), far = createFar(buildRoad(length), options), mine = car(0xe0a020), paints = [0x4aa0c0, 0xc85a4a, 0xb8b8b0, 0x6ab04a];
  const scene = {
    mesh, far, fine, last: null,
    /** Metres driven, metres a second, and how far one sees. */
    s: 60, speed: 0, reach: 1000,
    /** The colour behind everything, where nothing of the road shows. */
    sky: look.ground,
    /** The sun and what comes from everywhere: another hour of the day is another one of these. */
    light: { sun: { dir: [0.5, -0.75, 0.42], col: [1, 0.96, 0.88], power: 1.15 }, ambient: [0.2, 0.21, 0.25] },
    /** The other cars: how far ahead of this one, how fast (minus: coming towards it), and what they look like. */
    others: Array.from({ length: 14 }, (_, k) => ({ ahead: 40 + k * 137, speed: k % 2 ? -22 : 19, model: far.piece(car(paints[k % 4])) })),
    drive(dt) {
      scene.s = (scene.s + scene.speed * dt) % LONG;
      for (const o of scene.others) { o.ahead += (o.speed - scene.speed) * dt; if (o.ahead < -60) o.ahead += 1920; else if (o.ahead > 1860) o.ahead -= 1920; }
    },
    /** options: aspect, a cell's height over its width. Returns the renderer's counts. */
    draw(grid, { aspect = 2 } = {}) {
      const { cols, rows } = grid, fast = Math.min(1, scene.speed / 58), tall = cols < rows * aspect * 0.8, [l0, l1] = tall ? [66, 82] : [50, 66], a = headingAt(scene.s), here = spot(scene.s, LANE), back = 9.8 + (tall ? 2.4 : 0) + 1.8 * fast;
      const base = spot(scene.s - back, LANE), pos = [base[0], Math.max(base[1], here[1]) + 4.5, base[2]], next = spot(scene.s + 30, LANE), slope = (next[1] - here[1]) / 30;
      // (On a tall screen the horizon lies a quarter of the way down: the road fills the rest.)
      const fov = l0 + (l1 - l0) * fast, down = tall ? Math.tan(fov * Math.PI / 360) / 2 : 0.17, camera = { pos, look: [pos[0] + Math.cos(a) * 10, pos[1] + (slope - down) * 10, pos[2] + Math.sin(a) * 10], fov };
      // One picture, or a part of one that is larger: `part` of it, `only` some of its characters, `from` how far off.
      const paint = (mesh, out, part, only, from = 0) => {
        const w = part ? part.cols : cols, h = part ? part.rows : rows, mx = w / 2 - (part ? part.x : 0) - 0.5, my = h / 2 - (part ? part.y : 0) - 0.5, eye = createCamera(camera, { cols: w, rows: h, aspect }), meshes = far.view(eye, { reach: scene.reach, from, part });
        for (const o of scene.others) { const s = scene.s + o.ahead, p = spot(s, o.speed > 0 ? LANE : -LANE), d = Math.hypot(p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]); if (o.ahead > -30 && d + 3 > from && far.sees(eye, p, 3, scene.reach, part)) meshes.push(...placed(far.of(o.model, d - 3, eye.focal, !!part), p, headingAt(s) + (o.speed > 0 ? 0 : Math.PI))); }
        if (!from) meshes.push(...placed(mine, here, a));
        // Grain that lies on the ground and goes past with it, in bigger patches farther off, or it would only flicker.
        const [fx, , fz] = eye.fw, [rx, , rz] = eye.rt, [ux, , uz] = eye.up, D = () => mesh.depth, wide = out.cols;
        const grain = (cx, cy) => {
          const z = D()[cy * wide + cx], u = (cx - mx) / eye.focal * z, v = (my - cy) * aspect / eye.focal * z, k = z < 13 ? 2.3 : 1.15 / 2 ** Math.max(0, Math.floor(Math.log2(z / 26)));
          let g = (Math.floor((pos[0] + fx * z + rx * u + ux * v) * k) * 374761393 + Math.floor((pos[2] + fz * z + rz * u + uz * v) * k) * 668265263) | 0; g = Math.imul(g ^ (g >>> 13), 1274126177); return ((g ^ (g >>> 16)) >>> 0) / 4294967296;
        };
        const pick = (c) => {
          const ramp = c.ramp, g = c.grain;
          OUT.bg = undefined;
          if (ramp.flat !== true) return look.cell(c, OUT);
          // (The ground's grain is for its characters. The colour behind them, where there is one, stays even.)
          if (backing && backing.on) OUT.bg = backing.behind(c.albedo, c.tone * 0.87, c.light);
          c.ramp = FULL; c.tone *= 0.62 + 0.5 * ((g * 7) % 1); c.grain = 0.5; look.cell(c, OUT); OUT.ch = ramp[Math.min(ramp.length - 1, (g * ramp.length) | 0)];
          return OUT;
        };
        const seen = mesh.render(out, { camera, meshes, sun: scene.light.sun, ambient: scene.light.ambient }, { look, pick, grain, aspect, part, only, backing, ground: scene.sky });
        veil(out, mesh.depth, { from: scene.reach * 0.75, to: scene.reach, backing, color: backing && backing.on ? scene.sky : null });
        return seen;
      };
      scene.last = grid.clear(" ", 0, scene.sky);
      const seen = paint(mesh, grid, null, null);
      fine.draw(grid, mesh.depth, (small) => paint(mesh2, small.grid, small.part, small.only, small.from));
      return seen;
    },
    /** How many characters show the road from `from` metres on: { big, now }, with big ones alone and as it is drawn. */
    road(from) {
      const count = (r, ok) => { let n = 0; for (let i = 0; i < r.depth.length; i++) if (r.depth[i] >= from && r.depth[i] < Infinity && ROADS.has(r.ids[i]) && ok(i)) n++; return n; }, big = count(mesh, () => true);
      return { big, now: fine.stats.split ? count(mesh, (i) => scene.last.ch[i] !== SMALL) + count(mesh2, (i) => fine.only[i]) : big };
    },
  };
  return scene;
}
