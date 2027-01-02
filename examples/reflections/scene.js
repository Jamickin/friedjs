// A street corner in the rain: a road with puddles, shop windows, a parked car, a basin of water with a steel ball on it, a neon sign.
// Its models are plain shapes made here and in the shadows example; two of the maps yard's pictures lie on the wall and the pavement.
import { createMesh, createMeshRenderer } from "../../addons/fried-mesh.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { mixColor, quantize } from "../../addons/fried-grid.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createMaps } from "../../addons/fried-maps.js";
import { createShadows } from "../../addons/fried-shadows.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { bricks, cobbles } from "../maps/pictures.js";
import { ball, box, createCourt, post, quad, walker } from "../shadows/scene.js";

const WATER = 0.4, GLASS = -4.9, BASIN = [-3.9, 0.9], LAMPS = [[-2.2, 3.3, -1.9], [6.4, 3.3, -1.9]], CAR = [3.9, -0.95], TAXI = [-0.1, -0.55, -0.85];
/** A skin over a row of ribs, each a list of points from one side over the top to the other. */
function skin(ribs) {
  const all = []; for (let i = 0; i + 1 < ribs.length; i++) for (let k = 0; k + 1 < ribs[i].length; k++) all.push(...quad(ribs[i][k], ribs[i + 1][k], ribs[i + 1][k + 1], ribs[i][k + 1]));
  for (const [rib, back] of [[ribs[0], true], [ribs[ribs.length - 1], false]]) for (let k = 1; k + 1 < rib.length; k++) all.push(...(back ? [...rib[0], ...rib[k], ...rib[k + 1]] : [...rib[0], ...rib[k + 1], ...rib[k]]));
  return all;
}
/** A small car, side on: its body, its glass, its wheels, its lights. */
function car(x, z, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), made = (all) => { for (let i = 0; i < all.length; i += 3) { const p = all[i] - x, q = all[i + 2] - z; all[i] = x + p * c + q * s; all[i + 2] = z - p * s + q * c; } return createMesh(all); };
  const rib = ([l, low, high, half, round]) => [[1, 0], [1.02, 0.45], [0.98, 0.8], [0.84, 0.96], [0.45, 1], [-0.45, 1], [-0.84, 0.96], [-0.98, 0.8], [-1.02, 0.45], [-1, 0]].map(([a, b]) => [x + l, low + (high - low) * b * (1 - (round || 0) * Math.abs(a) * 0.2), z + half * a]);
  const body = [[-2, 0.42, 0.7, 0.7], [-1.94, 0.3, 0.82, 0.78], [-1.6, 0.24, 0.9, 0.82], [-1, 0.24, 0.96, 0.84], [0, 0.24, 0.96, 0.84], [0.75, 0.24, 0.96, 0.84], [1.3, 0.24, 0.9, 0.83], [1.8, 0.26, 0.8, 0.79], [1.97, 0.32, 0.68, 0.72], [2.02, 0.42, 0.6, 0.66]].map(rib);
  const cab = [[-1.72, 0.9, 0.96, 0.68], [-1.2, 0.92, 1.34, 0.66], [-0.95, 0.92, 1.42, 0.65], [0.15, 0.92, 1.42, 0.65], [0.95, 0.9, 0.96, 0.7]].map(([l, low, high, half]) => [[1.04, 0], [0.88, 0.86], [0.7, 1], [-0.7, 1], [-0.88, 0.86], [-1.04, 0]].map(([a, b]) => [x + l, low + (high - low) * b, z + half * a]));
  const wheel = (wx, wz) => { const all = [], n = 12, at = (i, r, d) => [x + wx + r * Math.cos(i / n * 2 * Math.PI), 0.3 + r * Math.sin(i / n * 2 * Math.PI), z + wz + d]; for (let i = 0; i < n; i++) { all.push(...at(i, 0.3, 0.09), ...at(i + 1, 0.3, 0.09), x + wx, 0.3, z + wz + 0.1, ...quad(at(i, 0.3, -0.09), at(i + 1, 0.3, -0.09), at(i + 1, 0.3, 0.09), at(i, 0.3, 0.09))); } return all; };
  return {
    body: made([...skin(body), ...skin([[-1.0, 1.4, 1.45, 0.52], [-0.6, 1.4, 1.48, 0.56], [0.2, 1.4, 1.45, 0.52]].map(([l, low, high, half]) => [[1, 0], [0.8, 1], [-0.8, 1], [-1, 0]].map(([a, b]) => [x + l, low + (high - low) * b, z + half * a]))), ...box(x - 0.42, 0.92, z, 0.09, 0.5, 1.28)]),
    glass: made(skin(cab)), wheels: made([[-1.25, 0.78], [1.25, 0.78], [-1.25, -0.78], [1.25, -0.78]].flatMap(([a, b]) => wheel(a, b))),
    front: made([...box(x + 1.94, 0.5, z + 0.5, 0.2, 0.2, 0.32), ...box(x + 1.94, 0.5, z - 0.5, 0.2, 0.2, 0.32)]), back: made([...box(x - 1.97, 0.6, z + 0.55, 0.08, 0.12, 0.26), ...box(x - 1.97, 0.6, z - 0.55, 0.08, 0.12, 0.26)]),
  };
}
// A word in lights, five by five to a letter.
const LETTERS = { F: "11111100001111010000 10000", R: "11110100011111010010 10001", I: "11111001000010000100 11111", E: "11111100001111010000 11111", D: "11110100011000110001 11110" };
function word(text, x, y, z, s) { const all = []; [...text].forEach((c, n) => { const dots = LETTERS[c].replace(" ", ""); for (let k = 0; k < 25; k++) if (dots[k] === "1") all.push(...box(x + (n * 6 + k % 5) * s, y - Math.floor(k / 5) * s, z, s, s, 0.06)); }); return createMesh(all); }

/** The street: `draw(grid)` draws it, `onCard(card, cols, rows)` the same on the graphics card. set: what the page's switches and bars say. */
export function createStreet({ size = 128 } = {}) {
  const look = createLook("scratch"), backing = createBacking({ on: true, flat: look.ground }), renderer = createMeshRenderer(), shadows = createShadows({ lamps: 1 });
  const reflections = createReflections({ mirrors: [{ at: [0, 0, 0], up: [0, 1, 0] }, { at: [0, WATER, 0], up: [0, 1, 0] }, { at: [0, 0, GLASS], up: [0, 0, 1] }] });
  const set = { reflections: true, shadows: true, rain: 0.6, ripple: 0.5, hour: 18.6, lamp: true, walk: true, go: false, soft: 0, turn: 0, time: 0, steps: 10 };
  const brick = createMaps({ ...bricks({ size }), size: 1.7, contrast: 0.55, bump: 0.6 }), stone = createMaps({ ...cobbles({ size }), size: 1.8, contrast: 0.7, bump: 0.6 }), parts = car(...CAR), taxi = car(...TAXI), [bx, bz] = BASIN;
  const front = (x, w) => [...box(x - w / 2, 0.14, -4.95, 0.3, 2.6, 0.35), ...box(x, 0.14, -4.93, w, 0.42, 0.3), ...box(x, 2.5, -4.93, w, 0.24, 0.3), ...box(x, 0.5, -4.88, 0.07, 2, 0.1)];
  const shade = (x, w) => { const all = []; for (let k = 0; k < 8; k++) { const a = x - w / 2 + k * w / 8, b = a + w / 8; all.push([k % 2, quad([a, 2.42, -3.85], [b, 2.42, -3.85], [b, 2.82, -4.8], [a, 2.82, -4.8]), quad([a, 2.26, -3.85], [b, 2.26, -3.85], [b, 2.42, -3.85], [a, 2.42, -3.85])]); } return all; };
  const cloths = [...shade(-3.4, 4.2), ...shade(5.6, 4.2)], leaves = []; for (const [x, y, z, r] of [[0, 0, 0, 0.9], [0.7, 0.2, 0.2, 0.6], [-0.7, 0.1, 0.2, 0.62], [0.1, 0.75, -0.1, 0.65]]) leaves.push(...ball(-8.6 + x, 3.1 + y, -2.9 + z, r, 8, 0.85));
  const still = [
    { mesh: createMesh(quad([-40, 0, 14], [40, 0, 14], [40, 0, -2.4], [-40, 0, -2.4])), color: 0x74747e, id: 1 },
    { mesh: createMesh([...quad([-40, 0.14, -2.4], [40, 0.14, -2.4], [40, 0.14, -12], [-40, 0.14, -12]), ...quad([-40, 0, -2.4], [40, 0, -2.4], [40, 0.14, -2.4], [-40, 0.14, -2.4])]), color: 0x8a8890, id: 2, maps: stone },
    { mesh: createMesh([...box(1.1, 2.74, -5.1, 14, 2.1, 0.4), ...box(-5.95, 0.14, -5.1, 0.9, 2.6, 0.4), ...box(1.1, 0.14, -5.1, 4.3, 2.6, 0.38), ...box(8, 0.14, -5.1, 0.6, 2.6, 0.4)]), color: 0xa8523a, id: 3, maps: brick },
    { mesh: createMesh(box(1.1, 4.84, -5.05, 14.3, 0.16, 0.6)), color: 0xb8a890, id: 4 }, { mesh: createMesh([...front(-3.4, 4.2), ...front(5.6, 4.2)]), color: 0x3a6a5c, id: 5 },
    { mesh: createMesh([-3.4, 5.6].flatMap((x) => quad([x - 2, 0.5, GLASS], [x + 2, 0.5, GLASS], [x + 2, 2.5, GLASS], [x - 2, 2.5, GLASS]))), color: 0x32484e, id: 6, reflect: 0.9 },
    { mesh: createMesh([...box(1.1, 0.14, -4.88, 1, 2.1, 0.08)]), color: 0x7a4a2c, id: 7, reflect: 0.25 },
    { mesh: createMesh(cloths.filter((c) => !c[0]).flatMap((c) => [...c[1], ...c[2]])), color: 0xc8c0ac, id: 8, reflect: false }, { mesh: createMesh(cloths.filter((c) => c[0]).flatMap((c) => [...c[1], ...c[2]])), color: 0xb83a34, id: 8, reflect: false },
    { mesh: parts.body, color: 0xc83028, id: 9, reflect: 0.82 }, { mesh: parts.glass, color: 0x202a34, id: 10, reflect: 0.93 }, { mesh: parts.wheels, color: 0x30303a, id: 11, reflect: false },
    { mesh: taxi.body, color: 0xe0b428, id: 22, reflect: 0.8 }, { mesh: taxi.glass, color: 0x202a34, id: 23, reflect: 0.93 }, { mesh: taxi.wheels, color: 0x30303a, id: 24, reflect: false },
    { mesh: createMesh([...post(bx, 0, bz, 1.75, 1.75, 0.46, 14), ...post(bx, 0, bz, 0.16, 0.12, 0.95)].filter((_, i) => !(i % 252 >= 0 && i < 14 * 27 && i % 27 >= 18))), color: 0xa09a8c, id: 12 },
    { mesh: createMesh(Array.from({ length: 14 }, (_, i) => { const at = (k) => [bx + 1.62 * Math.sin(k / 14 * 2 * Math.PI), WATER, bz + 1.62 * Math.cos(k / 14 * 2 * Math.PI)]; return [...at(i), ...at(i + 1), bx, WATER, bz]; }).flat()), color: 0x2c5868, id: 13, reflect: 0.86, ripple: 0.5 },
    { mesh: createMesh(Array.from({ length: 14 }, (_, i) => { const at = (k, r, y) => [bx + r * Math.sin(k / 14 * 2 * Math.PI), y, bz + r * Math.cos(k / 14 * 2 * Math.PI)]; return [...quad(at(i, 1.75, 0.46), at(i + 1, 1.75, 0.46), at(i + 1, 1.62, 0.46), at(i, 1.62, 0.46)), ...quad(at(i + 1, 1.62, WATER - 0.1), at(i, 1.62, WATER - 0.1), at(i, 1.62, 0.46), at(i + 1, 1.62, 0.46))]; }).flat()), color: 0xb0aa9c, id: 12 },
    { mesh: createMesh(ball(bx, 1.36, bz, 0.46, 20)), color: 0xb8c0cc, id: 14, reflect: 0.92 },
    { mesh: createMesh(LAMPS.flatMap(([x, y, z]) => [...post(x, 0.14, z - 0.9, 0.07, 0.05, 3.5), ...box(x, 3.56, z - 0.42, 0.07, 0.07, 1), ...post(x, 3.46, z, 0.26, 0.05, 0.16)])), color: 0x50586a, id: 15 },
    { mesh: createMesh(post(-8.6, 0.14, -2.9, 0.18, 0.11, 2.4)), color: 0x7a5434, id: 16 }, { mesh: createMesh(leaves), color: 0x5e9440, id: 17, reflect: false },
  ];
  const water = still.find((e) => e.id === 13), bulbs = createMesh(LAMPS.flatMap((p) => ball(...p, 0.14, 8))), sign = word("FRIED", -1.84, 4.36, -4.8, 0.21);
  const lit = [{ mesh: bulbs, color: 0xffd890, id: 18, emit: { ch: "@" } }, { mesh: sign, color: 0xff5ca0, id: 19, emit: { ch: "#" } }, { mesh: parts.front, color: 0xfff0c0, id: 20, emit: { ch: "@" } }, { mesh: parts.back, color: 0xff3020, id: 21, emit: { ch: "#" } }, { mesh: taxi.front, color: 0xfff0c0, id: 25, emit: { ch: "@" } }, { mesh: taxi.back, color: 0xff3020, id: 26, emit: { ch: "#" } }];
  const unlit = [{ mesh: bulbs, color: 0xb0b8c0, id: 18, shadow: false }, { mesh: sign, color: 0x9a6a80, id: 19, shadow: false }, { mesh: parts.front, color: 0xd0d0c8, id: 20 }, { mesh: parts.back, color: 0x8a2820, id: 21 }, { mesh: taxi.front, color: 0xd0d0c8, id: 25 }, { mesh: taxi.back, color: 0x8a2820, id: 26 }];
  // The cars' lights leave streaks on the wet road, each only where it shines.
  const beam = ([x, z, turn = 0], p, q, col, power, back = 1) => { const c = Math.cos(turn), s = Math.sin(turn); return { p: [x + p * c + q * s, 0.62, z - p * s + q * c], col, power, r: 3, way: [c * back, 0, -s * back] }; };
  const glows = [CAR, TAXI].flatMap((at) => [-0.52, 0.52].flatMap((q) => [beam(at, 2.05, q, 0xfff0c0, 1.6), beam(at, -2.05, q, 0xff3020, 0.7, -1)]));
  const street = {
    set, look, backing, shadows, reflections, renderer, still,
    // (go: whoever looks walks up and down the street and nearer, to see what flickers.)
    camera(portrait = false) { const a = set.turn, t = set.go ? set.time : 0, r = (portrait ? 9.2 : 8.4) - 1.1 * (1 - Math.cos(t * 0.17)), at = [(portrait ? 0.9 : 0.2) + 2.2 * Math.sin(t * 0.23), portrait ? 1.1 : 1.25, -1.7]; return { pos: [at[0] + Math.sin(a) * r, (portrait ? 2.9 : 2.35) + 0.03 * Math.sin(t * 7), at[2] + Math.cos(a) * r], look: at, fov: portrait ? 56 : 46 }; },
    at(cols, rows, aspect) {
      const day = sceneLight(set.hour, { turn: 140 }), all = still.slice(), lights = [], t = set.time; water.ripple = set.ripple;
      if (set.walk) { const u = (t * 0.07 + 0.4) % 1, there = u < 0.5, x = -7 + 14 * (there ? u * 2 : 2 - u * 2); all.push({ mesh: walker(x, 1.9 + Math.sin(x * 0.7) * 0.3, there ? Math.PI / 2 : -Math.PI / 2, t * 5.2), color: 0x4a86c8, id: 30 }); }
      all.push(...(set.lamp ? lit : unlit)); if (set.lamp) lights.push({ p: LAMPS[0], col: 0xffb868, power: 2.2, r: 3 }, { p: LAMPS[1], col: 0xffb868, power: 2.2, r: 3 }, { p: [1.1, 3.7, -4.2], col: 0xff5ca0, power: 1.1, r: 1.8 });
      const grey = 1 - set.rain * 0.35, top = day.ambient.map((v) => v * 0.72 * grey), low = [0, 1, 2].map((k) => Math.min(1, day.ambient[k] * 0.9 + day.sun.col[k] * 0.3 * grey)), pack = (c) => (c[0] * 200 | 0) << 16 | (c[1] * 200 | 0) << 8 | (c[2] * 220 | 0), a = pack(top), b = pack(low);
      shadows.on = set.shadows; shadows.soft = reflections.soft = set.soft; reflections.on = set.reflections; reflections.rain = set.rain; reflections.time = t; reflections.sky = { top: a, low: b }; reflections.glows = set.lamp ? glows : null;
      return { scene: { camera: street.camera(cols < rows * aspect * 0.9), meshes: all, lights, ...day, sun: { ...day.sun, power: day.sun.power * (1 - set.rain * 0.55) } }, a, b };
    },
    draw(grid, aspect = 2) {
      const { scene, a, b } = street.at(grid.cols, grid.rows, aspect), out = renderer.render(grid.clear(" ", 0, look.ground), scene, { look, aspect, backing, steps: set.steps, shadows, reflections });
      for (let i = 0; i < grid.n; i++) if (renderer.depth[i] === Infinity) grid.bg[i] = quantize(mixColor(a, b, Math.floor(Math.floor(i / grid.cols) / grid.rows * 14) / 8), 5);
      return out;
    },
    onCard(card, cols, rows, aspect = 2) {
      const { scene, a, b } = street.at(cols, rows, aspect), three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255];
      return card.render(scene, { look, backing, steps: set.steps, shadows, reflections, rules: { own: { skyTop: three(a), skyLow: three(b), skyRows: rows } } });
    },
  };
  return street;
}
/** The shadows example's courtyard, in the rain. */
export function createYard(options = {}) {
  const reflections = createReflections(), court = createCourt({ ...options, more: { reflections } }), { set, at } = court, look = court.camera; Object.assign(set, { reflections: true, rain: 0.6, go: false, hour: 18.6, lamp: true });
  court.camera = (portrait) => { const c = look(portrait), t = set.go ? set.time : 0, x = 1.6 * Math.sin(t * 0.23), z = -0.9 * (1 - Math.cos(t * 0.17)); return { ...c, pos: [c.pos[0] + x, c.pos[1], c.pos[2] + z], look: [c.look[0] + x, c.look[1], c.look[2]] }; };
  court.at = (...all) => { reflections.on = set.reflections; reflections.rain = set.rain; reflections.time = set.time; reflections.soft = set.soft; const it = at(...all); reflections.sky = { top: it.a, low: it.b }; return it; };
  return { ...court, reflections, set };
}
