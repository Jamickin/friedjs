// A street that never ends, made of boxes in code, and a car on it. Plain data in, characters out, so all of it
// runs in Node (tests/fried-blur.test.js). Units are metres: x to the right, y up, the car drives towards -z.
import { createLook, RAMPS } from "../../addons/fried-look.js";
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createBlur } from "../../addons/fried-blur.js";

export const look = createLook("scratch");
export const VIEWS = ["above", "behind"];
/** How long the shutter is open, in seconds: longer than a camera's, a character is a coarse thing. */
export const SHUTTER = { above: 0.35, behind: 0.12 };
const SIDES = { above: [4, 16], behind: [2.5, 9] };
const TILE = 96, HALF = 4, WALK = 7.5;                   // the street repeats every 96 m; road and pavement, from its middle out
const STONE = 0xc9c0ae, TAR = 0x6f7480, PAINT = 0xf2ead2, DUST = 0xb08850, LAWN = 0x4f9a3c, LEAF = 0x3f8f45, LIME = 0x9cbf3a, WOOD = 0x8a6238;
const ROOFS = [0xc2542e, 0x9a6a4a, 0x5f7f8f, 0xb8863a], WALLS = [0xd8c8a4, 0xb9b2a4, 0xd9a878, 0x9fb4b0];
const GRASS = [" ", ".", " ", ".", ",", " ", "'", ",", "\"", ",", "v", "w"], ROAD = [" ", " ", " ", " ", ".", " ", ".", ":"], LEAVES = [" ", ".", "*", "%", "&", "@"];

// Numbers that look random and are the same every time.
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Triangles gathered by what they are made of.
function heap() {
  const bins = new Map();
  const quad = (key, a, b, c, d) => { let t = bins.get(key); if (!t) bins.set(key, (t = [])); t.push(...a, ...b, ...c, ...a, ...c, ...d); };
  return {
    bins, quad,
    box(key, x0, y0, z0, x1, y1, z1) {
      const c = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
      for (const [a, b, d, e] of [[0, 4, 6, 2], [1, 3, 7, 5], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) quad(key, c(a), c(b), c(d), c(e));
    },
    // A ball of `n` sides, a little flattened: a tree's leaves.
    ball(key, x, y, z, r, n = 7) {
      const at = (i, k) => { const a = (i / n) * Math.PI * 2, b = (k / 4) * Math.PI - Math.PI / 2; return [x + r * Math.cos(b) * Math.cos(a), y + r * 0.85 * Math.sin(b), z + r * Math.cos(b) * Math.sin(a)]; };
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) quad(key, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
    },
    // A roof with its ridge along z.
    roof(key, x0, x1, y, high, z0, z1) {
      const m = (x0 + x1) / 2;
      quad(key, [x0, y, z0], [x0, y, z1], [m, y + high, z1], [m, y + high, z0]); quad(key, [x1, y, z1], [x1, y, z0], [m, y + high, z0], [m, y + high, z1]);
      quad(key, [x0, y, z1], [x1, y, z1], [m, y + high, z1], [m, y + high, z1]);
    },
  };
}

// One 96 m of street, from z = 0 to -96.
function tile() {
  const h = heap(), r = random(11);
  h.quad("road", [-HALF, 0, 0], [HALF, 0, 0], [HALF, 0, -TILE], [-HALF, 0, -TILE]);
  for (let z = 0; z < TILE; z += 8) h.quad("paint", [-0.15, 0.02, -z], [0.15, 0.02, -z], [0.15, 0.02, -z - 3.5], [-0.15, 0.02, -z - 3.5]);
  for (const s of [-1, 1]) {
    const X = (v) => s * v;
    h.box("kerb", Math.min(X(HALF), X(HALF + 0.4)), 0, -TILE, Math.max(X(HALF), X(HALF + 0.4)), 0.15, 0);
    h.quad("walk", [X(HALF + 0.4), 0.1, 0], [X(WALK), 0.1, 0], [X(WALK), 0.1, -TILE], [X(HALF + 0.4), 0.1, -TILE]);
    h.quad("lawn", [X(WALK), 0, 0], [X(60), 0, 0], [X(60), 0, -TILE], [X(WALK), 0, -TILE]);
    for (let p = 0; p < 4; p++) {
      const z = -p * 24, w = Math.floor(r() * WALLS.length);
      // A garden wall with a gap for the gate, a lamp post, a house, trees.
      const wall = r() < 0.8 ? 1.5 : 0.6;
      h.box("wall" + (w % 2), Math.min(X(WALK), X(WALK + 0.4)), 0, z - 17, Math.max(X(WALK), X(WALK + 0.4)), wall, z - 0.5);
      h.box("wall" + (w % 2), Math.min(X(WALK), X(WALK + 0.4)), 0, z - 23.5, Math.max(X(WALK), X(WALK + 0.4)), wall, z - 21);
      if (p % 2 === (s > 0 ? 0 : 1)) { h.box("post", X(HALF + 1) - 0.12, 0, z - 9.12, X(HALF + 1) + 0.12, 5.2, z - 8.88); h.box("lamp", X(HALF + 0.5) - 0.45, 5, z - 9.3, X(HALF + 0.5) + 0.45, 5.35, z - 8.7); }
      const near = 12 + r() * 4, wide = 8 + r() * 5, z1 = z - 4 - r() * 3, z0 = z1 - 9 - r() * 5, x0 = Math.min(X(near), X(near + wide)), x1 = Math.max(X(near), X(near + wide));
      h.box("house" + w, x0, 0, z0, x1, 3, z1); h.roof("roof" + Math.floor(r() * ROOFS.length), x0 - 0.5, x1 + 0.5, 3, 2.4, z0 - 0.5, z1 + 0.5);
      for (let k = 0; k < 2; k++) { const tx = X(k ? 31 + r() * 9 : 10.5 + r() * 2), tz = z - 18 - r() * 4, big = 1.7 + r() * 1.2; h.box("trunk", tx - 0.2, 0, tz - 0.2, tx + 0.2, 2.6, tz + 0.2); h.ball(r() < 0.35 ? "lime" : "leaf", tx, 3 + big * 0.5, tz, big); }
    }
  }
  return h.bins;
}

const STUFF = {
  road: { color: TAR, ramp: ROAD }, paint: { color: PAINT, ramp: ["-", "=", "=", "#"] }, kerb: { color: STONE, ramp: RAMPS.wall }, walk: { color: DUST, ramp: [" ", ".", " ", ",", ".", " ", "-", "~"] },
  lawn: { color: LAWN, ramp: GRASS }, post: { color: STONE, ramp: RAMPS.metal }, lamp: { color: 0xffe08a, emit: { ch: "o" } }, trunk: { color: WOOD, ramp: RAMPS.wood },
  leaf: { color: LEAF, ramp: LEAVES }, lime: { color: LIME, ramp: LEAVES }, wall0: { color: 0xd8c8a4, ramp: RAMPS.wall }, wall1: { color: 0xc98a5a, ramp: RAMPS.wall },
};
WALLS.forEach((color, i) => { STUFF["house" + i] = { color, ramp: RAMPS.wall }; });
ROOFS.forEach((color, i) => { STUFF["roof" + i] = { color, ramp: RAMPS.wood }; });

// A car, its middle on (0, 0, 0), facing -z.
function carParts(paint) {
  const h = heap();
  h.box("body", -0.9, 0.35, -2.2, 0.9, 1, 2.1); h.box("cabin", -0.78, 1, -0.9, 0.78, 1.55, 1.5); h.box("tyre", -0.95, 0, -1.7, 0.95, 0.4, -1.1); h.box("tyre", -0.95, 0, 1, 0.95, 0.4, 1.6);
  h.box("tail", -0.85, 0.65, 2.1, -0.5, 0.88, 2.16); h.box("tail", 0.5, 0.65, 2.1, 0.85, 0.88, 2.16);
  const stuff = { body: { color: paint, ramp: RAMPS.dense }, cabin: { color: 0xd8e4e8, ramp: RAMPS.metal }, tyre: { color: 0x8a8a92, ramp: RAMPS.dense }, tail: { color: 0xff5030, emit: { ch: "=" } } };
  return [...h.bins].map(([key, positions]) => ({ positions, ...stuff[key] }));
}
const moved = (positions, x, z, turn = 1) => { const out = new Float32Array(positions.length); for (let i = 0; i < out.length; i += 3) { out[i] = positions[i] * turn + x; out[i + 1] = positions[i + 1]; out[i + 2] = positions[i + 2] * turn + z; } return out; };

/** The street and all that is drawn of it: `drive(dt)` moves it on, `draw(grid, options)` draws it. */
export function createScene() {
  const mesh = createMeshRenderer(), blur = createBlur(), parts = [...tile()], street = [];
  for (let k = -1; k < 4; k++) for (const [key, positions] of parts) street.push({ k, mesh: createMesh(moved(positions, 0, -k * TILE)), id: key.startsWith("lamp") || key === "post" ? 5 : 1, ...STUFF[key] });
  const own = carParts(0xe0a020), other = carParts(0x4aa0c0);
  const mine = own.map((p) => ({ ...p, mesh: createMesh(moved(p.positions, -2, 0)), id: 9, blur: false }));
  const scene = {
    /** Metres driven, and metres a second. */
    far: 40, speed: 0, blur, mesh,
    /** Cars coming the other way: where on the road, and how fast. */
    others: [{ at: 30, speed: 13 }, { at: 95, speed: 15 }, { at: 170, speed: 12 }],
    drive(dt) {
      scene.far += scene.speed * dt;
      for (const o of scene.others) { o.at -= (scene.speed + o.speed) * dt; if (o.at < -70) o.at += 260; }
    },
    /** options: view ("above", "behind"), aspect (a cell's height over its width), tall (a narrow screen). */
    draw(grid, { view = "above", aspect = 2, tall = grid.cols < grid.rows * aspect } = {}) {
      const low = view === "behind";
      // The camera only stands on whole steps: half a metre, or as much as a row of characters shows.
      const dist = 74, tip = 40 * Math.PI / 180, aside = 13 * Math.PI / 180, fov = low ? (tall ? 70 : 44) : tall ? 36 : 26;
      const row = low ? 0.5 : (2 * dist * Math.tan(fov * Math.PI / 360)) / grid.rows / Math.sin(tip), far = Math.round(scene.far / row) * row, z = -(far % TILE), s = Math.sin(aside), c = Math.cos(aside), flat = Math.cos(tip) * dist;
      const camera = low ? { pos: [-1, 3.6, z + 8.5], look: [-0.8, tall ? -1.2 : 0.8, z - 7], fov } : { pos: [-s * flat, Math.sin(tip) * dist + 1, z + c * flat - 5], look: [0, 1, z - 5], fov };
      const past = mine.map((p) => ({ ...p, mesh: { ...p.mesh, positions: moved(p.mesh.positions, 0, z) } }));
      const coming = scene.others.flatMap((o) => (o.at > 200 ? [] : other.map((p) => ({ ...p, mesh: createMesh(moved(p.positions, 2, z - Math.round(o.at / row) * row, -1)), id: 8, way: [0, 0, o.speed * SHUTTER[view]] }))));
      blur.set({ way: [0, 0, -scene.speed * SHUTTER[view]], sides: SIDES[view] });
      grid.clear(" ", 0, look.ground);
      // Grain that lies on the ground, not on the screen, so that it goes past too.
      const grain = (x, y, p) => { let g = (Math.floor(p[0] * 1.2) * 374761393 + Math.floor((((p[2] % TILE) + TILE) % TILE) * 1.2) * 668265263 + Math.floor(p[1] * 1.6) * 2147483) | 0; g = Math.imul(g ^ (g >>> 13), 1274126177); return ((g ^ (g >>> 16)) >>> 0) / 4294967296; };
      return mesh.render(grid, { camera, blur, meshes: [...street, ...coming, ...past], sun: { dir: [0.42, -0.78, -0.46], col: [1, 0.96, 0.88], power: 1.15 }, ambient: [0.2, 0.21, 0.25] }, { look, aspect, grain });
    },
  };
  return scene;
}
