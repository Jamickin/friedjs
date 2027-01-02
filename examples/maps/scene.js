// A yard to lay pictures on: a wall, a house, a crate, an iron ball, cobbles. The models are plain shapes without a coordinate for a
// picture among them; everything that looks like bricks or boards comes from the sets in pictures.js, or from a set of one's own.
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { mixColor, quantize } from "../../addons/fried-grid.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createMaps } from "../../addons/fried-maps.js";
import { bricks, cobbles, planks, plate, tiles, windows } from "./pictures.js";

export const KINDS = ["color", "normal", "rough", "light"];
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
function box(x, y, z, w, h, d) {
  const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
  return createMesh([...quad([a, c, g], [b, c, g], [b, e, g], [a, e, g]), ...quad([b, c, f], [a, c, f], [a, e, f], [b, e, f]), ...quad([a, c, f], [a, c, g], [a, e, g], [a, e, f]), ...quad([b, c, g], [b, c, f], [b, e, f], [b, e, g]), ...quad([a, e, g], [b, e, g], [b, e, f], [a, e, f])]);
}
function ball(x, y, z, r, n = 24) {
  const all = [], at = (i, j) => { const a = (i / n) * 2 * Math.PI, b = (j / (n / 2) - 0.5) * Math.PI; return [x + r * Math.cos(b) * Math.sin(a), y + r * Math.sin(b), z + r * Math.cos(b) * Math.cos(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n / 2; j++) all.push(...quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)));
  return createMesh(all);
}
const roof = (x0, x1, y, z0, z1, up) => createMesh([...quad([x0, y, z0], [x1, y, z0], [x1, y + up, (z0 + z1) / 2], [x0, y + up, (z0 + z1) / 2]), ...quad([x1, y, z1], [x0, y, z1], [x0, y + up, (z0 + z1) / 2], [x1, y + up, (z0 + z1) / 2])]);

// The same sky on the graphics card.
export const CARD_SKY = `
uniform vec3 skyTop, skyLow; uniform float skyRows;
void sky(inout Sky s) { s.ground = vec3(ivec3(mix(skyTop, skyLow, floor(floor(gl_FragCoord.y) / skyRows * 14.) / 8.)) & 0xf8); }`;

/** The yard: `draw(grid)` draws it, and `onCard(card, cols, rows)` the same on the graphics card. set: what is switched on, the hour, how finely light is stepped, the lamp. */
export function createYard({ size = 128 } = {}) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), renderer = createMeshRenderer();
  const set = { color: true, normal: true, rough: true, light: true, hour: 9, steps: 10, lamp: false, turn: 0, time: 0 };
  const made = (picture, options) => createMaps({ ...picture, ...options }), brick = bricks({ size }), stuff = { brick: made(brick, { size: 2 }), stone: made(cobbles({ size }), { size: 2.4 }), wood: made(planks({ size }), { size: 1.6 }), iron: made(plate({ size }), { size: 1.4 }), tile: made(tiles({ size }), { size: 2 }), house: made(windows({ size: size * 2 }), { size: [6, 6] }) };
  const whole = new Map(Object.values(stuff).map((m) => [m, Object.fromEntries(KINDS.map((k) => [k, m[k]]))]));
  const meshes = [
    { mesh: createMesh(quad([-40, 0, 14], [40, 0, 14], [40, 0, -70], [-40, 0, -70])), color: 0x7a7880, id: 1, maps: stuff.stone },
    { mesh: box(-4.6, 0, -4.4, 6.4, 3.4, 0.6), color: 0xa8523a, id: 2, maps: stuff.brick }, { mesh: box(-1.2, 0, -4.4, 0.9, 4, 0.9), color: 0xa8523a, id: 3, maps: stuff.brick },
    { mesh: box(7, 0, -13, 12, 6, 8), color: 0xc4b496, id: 4, maps: stuff.house }, { mesh: roof(0.6, 13.4, 6, -8.6, -17.4, 2.6), color: 0xb85634, id: 5, maps: stuff.tile },
    { mesh: box(2.1, 0, -2.6, 1.6, 1.6, 1.6), color: 0x966236, id: 6, maps: stuff.wood }, { mesh: box(3.5, 0, -3.5, 1.1, 1.1, 1.1), color: 0x966236, id: 7, maps: stuff.wood },
    { mesh: ball(-0.6, 0.9, -1.8, 0.9), color: 0x7e8692, id: 8, maps: stuff.iron },
    { mesh: box(-12, 0, -30, 12, 6, 8), color: 0xc4b496, id: 9, maps: stuff.house }, { mesh: roof(-18.4, -5.6, 6, -25.6, -34.4, 2.6), color: 0xb85634, id: 10, maps: stuff.tile },
    { mesh: box(-26, 0, -14, 12, 5, 7), color: 0xa8523a, id: 11, maps: stuff.brick }, { mesh: box(24, 0, -34, 14, 6, 8), color: 0xa8523a, id: 12, maps: stuff.brick },
  ];
  const bulb = ball(0, 0, 0, 0.12, 6), lampAt = () => { const a = set.time * 0.7; return [0.4 + Math.cos(a) * 3.1, 1.7 + Math.sin(a * 1.7) * 0.5, -1.2 + Math.sin(a) * 1.9]; };
  const yard = {
    set, look, backing, meshes, whole, renderer, shadows: null,
    /** Pictures of one's own for the wall and the ball, a createMaps or null for the yard's. */
    own(maps) {
      for (const [m, id] of [[maps || stuff.brick, 2], [maps || stuff.brick, 3], [maps || stuff.iron, 8]]) meshes.find((e) => e.id === id).maps = m;
      if (maps) whole.set(maps, Object.fromEntries(KINDS.map((k) => [k, maps[k]])));
    },
    camera(portrait = false) { const a = set.turn, r = portrait ? 8.4 : 6.8, at = [0.7, 1.7, -3.4]; return { pos: [at[0] + Math.sin(a) * r, 2.3, at[2] + Math.cos(a) * r], look: at, fov: portrait ? 58 : 50 }; },
    at(cols, rows, aspect) {
      for (const [maps, had] of whole) for (const k of KINDS) maps[k] = set[k] ? had[k] : null;
      const day = sceneLight(set.hour, { turn: 205 }), dark = Math.max(0, 1 - (day.ambient[1] - 0.3) * 6), camera = yard.camera(cols < rows * aspect * 0.9), lights = [], all = meshes.slice();
      for (const [maps] of whole) maps.glow = 0.25 + dark * 0.9;
      if (set.lamp) { const p = lampAt(), P = bulb.positions; all.push({ mesh: createMesh(Float32Array.from(P, (v, i) => v + p[i % 3])), color: 0xffd890, emit: { ch: "@" }, id: 90 }); lights.push({ p, col: 0xffb868, power: 1.6, r: 2.6 }); }
      // (The sky of that hour, in a few bands.)
      const top = day.ambient.map((v) => v * 0.72), low = [0, 1, 2].map((k) => Math.min(1, day.ambient[k] * 0.9 + day.sun.col[k] * 0.3)), pack = (c) => (c[0] * 200 | 0) << 16 | (c[1] * 200 | 0) << 8 | (c[2] * 220 | 0), a = pack(top), b = pack(low);
      return { scene: { camera, meshes: all, lights, ...day }, a, b };
    },
    draw(grid, aspect = 2) {
      const { scene, a, b } = yard.at(grid.cols, grid.rows, aspect), out = renderer.render(grid.clear(" ", 0, look.ground), scene, { look, aspect, backing, steps: set.steps, shadows: yard.shadows });
      for (let i = 0; i < grid.n; i++) if (renderer.depth[i] === Infinity) grid.bg[i] = quantize(mixColor(a, b, Math.floor(Math.floor(i / grid.cols) / grid.rows * 14) / 8), 5);
      return out;
    },
    onCard(card, cols, rows, aspect = 2) {
      const { scene, a, b } = yard.at(cols, rows, aspect), three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
      return card.render(scene, { look, backing, steps: set.steps, rules: { own: { skyTop: three(a), skyLow: three(b), skyRows: rows } } });
    },
  };
  return yard;
}
