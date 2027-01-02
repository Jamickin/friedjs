// A courtyard with things that throw shadows: a pergola of beams, a tree, a fence, a table, a lamp on a post, somebody who walks through.
// Its models are plain shapes made here; two of the maps yard's pictures lie on the wall and the crates.
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { mixColor, quantize } from "../../addons/fried-grid.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createMaps } from "../../addons/fried-maps.js";
import { createShadows } from "../../addons/fried-shadows.js";
import { bricks, planks } from "../maps/pictures.js";

export const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
/** The triangles of a box: from its middle at the foot, turned by `a` about its foot. */
export function box(x, y, z, w, h, d, a = 0) {
  const c = Math.cos(a), s = Math.sin(a), at = (i, j, k) => { const p = i * w / 2, q = k * d / 2; return [x + p * c + q * s, y + j * h, z - p * s + q * c]; };
  const [A, B, C, D, E, F, G, H] = [at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1), at(-1, 0, -1), at(1, 0, -1), at(1, 1, -1), at(-1, 1, -1)];
  return [...quad(A, B, C, D), ...quad(F, E, H, G), ...quad(E, A, D, H), ...quad(B, F, G, C), ...quad(D, C, G, H), ...quad(E, F, B, A)];
}
export function ball(x, y, z, r, n = 10, flat = 1) {
  const all = [], at = (i, j) => { const a = i / n * 2 * Math.PI, b = (j / (n / 2) - 0.5) * Math.PI; return [x + r * Math.cos(b) * Math.sin(a), y + r * flat * Math.sin(b), z + r * Math.cos(b) * Math.cos(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n / 2; j++) all.push(...quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)));
  return all;
}
/** A round post, or a cone: r at the foot, q at the top. */
export function post(x, y, z, r, q, h, n = 8) {
  const all = [], at = (i, r, y) => [x + r * Math.sin(i / n * 2 * Math.PI), y, z + r * Math.cos(i / n * 2 * Math.PI)];
  for (let i = 0; i < n; i++) all.push(...quad(at(i, r, y), at(i + 1, r, y), at(i + 1, q, y + h), at(i, q, y + h)), ...at(i, q, y + h), ...at(i + 1, q, y + h), x, y + h, z);
  return all;
}
// The lamp hangs from an arm, or its own post would stand in most of its light.
const POST = [2.7, 0, 0.1], LAMP = [1.75, 2.5, 0.1];
/** Somebody who walks: where they are, and how far into a step. */
export function walker(x, z, way, step) {
  const c = Math.cos(way), s = Math.sin(way), swing = Math.sin(step) * 0.42, all = [];
  const limb = (side, from, to, wide, lean) => { const p = box(0, 0, 0, wide, from - to, wide); for (let i = 0; i < p.length; i += 3) { const down = from - to - p[i + 1], q = [p[i] + side, to + p[i + 1], p[i + 2] + Math.sin(lean) * down]; p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } all.push(...p); };
  limb(-0.11, 0.86, 0, 0.15, swing); limb(0.11, 0.86, 0, 0.15, -swing); limb(-0.29, 1.42, 0.78, 0.11, -swing); limb(0.29, 1.42, 0.78, 0.11, swing); all.push(...box(0, 0.84, 0, 0.44, 0.62, 0.26), ...ball(0, 1.64, 0, 0.15, 8));
  for (let i = 0; i < all.length; i += 3) { const p = all[i], q = all[i + 2]; all[i] = x + p * c + q * s; all[i + 2] = z - p * s + q * c; }
  return createMesh(all);
}

/** The courtyard: `draw(grid)` draws it, `onCard(card, cols, rows)` the same on the graphics card. set: what the page's switches and bars say. more: what else it is rendered with (the reflections example's rain). */
export function createCourt({ size = 128, more = {} } = {}) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), renderer = createMeshRenderer(), shadows = createShadows({ lamps: 1 });
  const set = { shadows: true, soft: 0, hour: 10, lamp: false, maps: true, walk: true, turn: 0, time: 0, steps: 10 };
  const wall = createMaps({ ...bricks({ size }), size: 1.7, contrast: 0.55, bump: 0.6 }), wood = createMaps({ ...planks({ size }), size: 1.3, contrast: 0.6 });
  const beams = [], fence = [], leaves = []; for (let k = 0; k < 7; k++) beams.push(...box(-3.7 + k * 0.62, 2.72, -2.3, 0.13, 0.17, 2.9)); for (let k = 0; k < 12; k++) fence.push(...box(3.05 + k * 0.34, 0, -2.45, 0.2, 1.25 + (k % 2) * 0.12, 0.05));
  fence.push(...box(4.9, 0.3, -2.5, 4.1, 0.1, 0.05), ...box(4.9, 0.9, -2.5, 4.1, 0.1, 0.05)); for (const [x, y, z, r] of [[0, 0, 0, 0.75], [0.62, 0.22, 0.2, 0.5], [-0.6, 0.1, 0.25, 0.52], [0.1, 0.62, -0.1, 0.55], [0.2, 0.05, -0.6, 0.5], [-0.35, -0.25, 0.55, 0.36]]) leaves.push(...ball(4.3 + x, 2.75 + y, -0.9 + z, r, 8, 0.85));
  const still = [
    { mesh: createMesh(quad([-30, 0, 12], [30, 0, 12], [30, 0, -40], [-30, 0, -40])), color: 0xa8a292, id: 1 },
    { mesh: createMesh([...box(-3.6, 0, -3.95, 5.2, 3.1, 0.3), ...box(3.1, 0, -3.95, 5.6, 3.1, 0.3), ...box(-0.35, 2.3, -3.95, 1.4, 0.8, 0.3)]), color: 0xa8523a, id: 2, maps: wall },
    { mesh: createMesh([...box(-3.6, 3.1, -3.95, 5.4, 0.12, 0.44), ...box(2.35, 3.1, -3.95, 7.3, 0.12, 0.44)]), color: 0xb8a890, id: 3 },
    { mesh: createMesh(beams), color: 0x9a6a3c, id: 4 }, { mesh: createMesh([...box(-1.85, 2.55, -0.95, 4.2, 0.17, 0.14), ...box(-3.75, 0, -0.95, 0.16, 2.55, 0.16), ...box(0.05, 0, -0.95, 0.16, 2.55, 0.16)]), color: 0x8a5a30, id: 5 },
    { mesh: createMesh(fence), color: 0xc8c0ac, id: 6 }, { mesh: createMesh(post(4.3, 0, -0.9, 0.17, 0.1, 2.3)), color: 0x7a5434, id: 7 }, { mesh: createMesh(leaves), color: 0x5e9440, id: 8, reflect: false },
    { mesh: createMesh([...box(-1.9, 0.74, -2.3, 1.7, 0.07, 0.8), ...[[-2.65, -2.6], [-1.15, -2.6], [-2.65, -2], [-1.15, -2]].flatMap(([x, z]) => box(x, 0, z, 0.08, 0.74, 0.08))]), color: 0xa87848, id: 9 },
    { mesh: createMesh(box(-2.35, 0.81, -2.35, 0.34, 0.3, 0.34, 0.5)), color: 0xc86a30, id: 10 }, { mesh: createMesh(ball(-1.55, 0.98, -2.25, 0.17, 12)), color: 0xd8b040, id: 11 },
    { mesh: createMesh(box(1.35, 0, -1.9, 0.95, 0.95, 0.95, 0.35)), color: 0x966236, id: 12, maps: wood }, { mesh: createMesh(box(1.5, 0.95, -1.95, 0.55, 0.55, 0.55, -0.3)), color: 0x966236, id: 13, maps: wood },
    { mesh: createMesh([...post(...POST, 0.07, 0.05, 2.95), ...post(...POST, 0.16, 0.09, 0.18), ...box((POST[0] + LAMP[0]) / 2 - 0.05, 2.86, LAMP[2], POST[0] - LAMP[0] + 0.1, 0.07, 0.07), ...post(LAMP[0], 2.68, LAMP[2], 0.24, 0.03, 0.18)]), color: 0x50586a, id: 14 },
  ];
  const bulb = createMesh(ball(...LAMP, 0.13, 8)), glass = { off: { mesh: bulb, color: 0xb0b8c0, id: 15, shadow: false }, on: { mesh: bulb, color: 0xffd890, id: 15, emit: { ch: "@" } } }, bare = still.map((e) => ({ ...e, maps: null }));
  const court = {
    set, look, backing, shadows, renderer, still,
    camera(portrait = false) { const a = set.turn, r = portrait ? 10.4 : 7.4, at = [portrait ? 1.4 : 0.5, portrait ? 1 : 1.35, -1.9]; return { pos: [at[0] + Math.sin(a) * r, portrait ? 3.6 : 2.9, at[2] + Math.cos(a) * r], look: at, fov: portrait ? 50 : 48 }; },
    at(cols, rows, aspect) {
      const day = sceneLight(set.hour, { turn: 140 }), all = (set.maps ? still : bare).slice(), lights = [], t = set.time;
      if (set.walk) { const u = (t * 0.09 + 0.36) % 1, there = u < 0.5, x = -5.6 + 11.2 * (there ? u * 2 : 2 - u * 2); all.push({ mesh: walker(x, 0.45 + Math.sin(x * 0.7) * 0.3, there ? Math.PI / 2 : -Math.PI / 2, t * 5.2), color: 0x4a7ab8, id: 20 }); }
      all.push(set.lamp ? glass.on : glass.off); if (set.lamp) lights.push({ p: LAMP, col: 0xffb868, power: 2.4, r: 3 });
      const top = day.ambient.map((v) => v * 0.72), low = [0, 1, 2].map((k) => Math.min(1, day.ambient[k] * 0.9 + day.sun.col[k] * 0.3)), pack = (c) => (c[0] * 200 | 0) << 16 | (c[1] * 200 | 0) << 8 | (c[2] * 220 | 0);
      shadows.on = set.shadows; shadows.soft = set.soft;
      return { scene: { camera: court.camera(cols < rows * aspect * 0.9), meshes: all, lights, ...day }, a: pack(top), b: pack(low) };
    },
    draw(grid, aspect = 2) {
      const { scene, a, b } = court.at(grid.cols, grid.rows, aspect), out = renderer.render(grid.clear(" ", 0, look.ground), scene, { look, aspect, backing, steps: set.steps, shadows, ...more });
      for (let i = 0; i < grid.n; i++) if (renderer.depth[i] === Infinity) grid.bg[i] = quantize(mixColor(a, b, Math.floor(Math.floor(i / grid.cols) / grid.rows * 14) / 8), 5);
      return out;
    },
    onCard(card, cols, rows, aspect = 2) {
      const { scene, a, b } = court.at(cols, rows, aspect), three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
      return card.render(scene, { look, backing, steps: set.steps, shadows, ...more, rules: { own: { skyTop: three(a), skyLow: three(b), skyRows: rows } } });
    },
  };
  return court;
}
