// Draws the same scenes by fried-mesh with fried-grid and by fried-card, and says how many characters came out the same, to the
// pixel. fried-card needs a graphics card: here that is Mesa's software one, reached by a small addon built on the spot (gl/gl.c).
// Where there is none of that (no gcc, no Mesa, another system) it says so and ends with code 77.
//
//   node tests/helpers/card-compare.mjs             every case, a line each
//   node tests/helpers/card-compare.mjs --json      the same for a test to read
//   node tests/helpers/card-compare.mjs lamps -v    one case, with the characters that differ
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBacking } from "../../addons/fried-backing.js";
import { createCardRenderer } from "../../addons/fried-card.js";
import { veil } from "../../addons/fried-far.js";
import { createFine } from "../../addons/fried-fine.js";
import { createGrid, createGridRenderer, mixColor, quantize, SMALL, TRANSPARENT } from "../../addons/fried-grid.js";
import { createLook, RAMPS } from "../../addons/fried-look.js";
import { createMaps } from "../../addons/fried-maps.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { createShadows } from "../../addons/fried-shadows.js";
import { bricks, cobbles, planks, plate, windows } from "../../examples/maps/pictures.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMesh, createMeshRenderer, groundGrain, hideBehind } from "../../addons/fried-mesh.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const nothing = (why) => { console.log("no software graphics card here: " + why); process.exit(77); };

// -- a card to draw on
async function openCard() {
  if (process.platform !== "linux" || process.arch !== "x64") nothing("this is " + process.platform + " " + process.arch);
  const source = path.join(here, "gl", "gl.c"), made = path.join(os.tmpdir(), `fried-gl-${process.versions.modules}-${Math.floor(fs.statSync(source).mtimeMs)}-${process.getuid()}.node`);
  if (!fs.existsSync(made)) {
    const inc = [path.join(path.dirname(process.execPath), "..", "include", "node"), "/usr/include/node", "/usr/local/include/node"].find((d) => fs.existsSync(path.join(d, "node_api.h")));
    if (!inc) nothing("Node's own headers aren't installed");
    try { execFileSync("gcc", ["-shared", "-fPIC", "-O1", "-I" + inc, source, "-o", made + "." + process.pid, "-lX11", "-ldl"], { stdio: "pipe" }); fs.renameSync(made + "." + process.pid, made); } catch (e) { nothing("the addon can't be built (" + String(e.stderr || e.message).trim().split("\n")[0] + ")"); }
  }
  let screen = null;
  if (!process.env.DISPLAY) {
    // (A screen nobody sees: Mesa asks for one. It picks a free number itself and says which.)
    screen = spawn("Xvfb", ["-displayfd", "3", "-screen", "0", "64x64x24"], { stdio: ["ignore", "ignore", "ignore", "pipe"] });
    process.on("exit", () => screen.kill());
    const n = await new Promise((done) => { screen.on("error", () => done(null)); screen.on("exit", () => done(null)); screen.stdio[3].once("data", (d) => done(String(d).trim())); setTimeout(() => done(null), 5000).unref(); });
    if (!n) nothing("no Xvfb");
    process.env.DISPLAY = ":" + n;
  }
  try { const { context } = await import("./gl/context.mjs"); return { ...context(made), close: () => { if (screen) screen.kill(); } }; } catch (e) { if (screen) screen.kill(); nothing(e.message); }
}

// -- a font for both: every glyph a pattern of its own, a little stronger for bright ink, so any wrong glyph, band or place shows.
function inkCanvas() {
  let shape = null, size = [1, 1], w = 1, h = 1, style = "";
  const ctx = {
    clearRect() { shape = null; }, save() {}, restore() {}, beginPath() {}, rect(x, y, a, b) { size = [a, b]; }, clip() {}, measureText: () => ({ width: 1 }),
    set fillStyle(v) { style = v; }, get fillStyle() { return style; }, fillText(s) { shape = s.codePointAt(0); }, fillRect() { shape ||= 1; },
    getImageData(x, y, a, b) {
      const data = new Uint8ClampedArray(a * b * 4), v = parseInt(String(style).slice(1, 3), 16) || 0;
      if (shape !== null) for (let i = 0; i < a * b; i++) { const u = i % a, r = Math.floor(i / a); if (u >= size[0] || r >= size[1]) continue; const n = Math.imul((shape * 7919 + u * 104729 + r * 15485863 + size[0] * 31) | 0, 2654435761) >>> 24; data[i * 4 + 3] = n < 110 ? 0 : Math.min(255, n * 0.8 + (v >> 5) * 6); }
      return { data, width: a, height: b };
    },
    createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
    putImageData(image) { ctx.image = image; },
  };
  return { style: {}, getContext: () => ctx, get width() { return w; }, set width(v) { w = v; }, get height() { return h; }, set height(v) { h = v; } };
}

// -- things to look at
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
function box(x, y, z, w, h, d) {
  const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
  return createMesh([...quad([a, c, g], [b, c, g], [b, e, g], [a, e, g]), ...quad([b, c, f], [a, c, f], [a, e, f], [b, e, f]), ...quad([a, c, f], [a, c, g], [a, e, g], [a, e, f]), ...quad([b, c, g], [b, c, f], [b, e, f], [b, e, g]), ...quad([a, e, g], [b, e, g], [b, e, f], [a, e, f]), ...quad([a, c, f], [b, c, f], [b, c, g], [a, c, g])]);
}
const ROAD = Object.assign([".", ":", ",", "-", "'", "="], { flat: true }), LAWN = Object.assign([",", "'", ";", "\"", "`"], { flat: true });
function street() {
  const floor = (x0, x1, y) => { const all = []; for (let z = 20; z > -400; z -= 20) all.push(...quad([x0, y, z], [x1, y, z], [x1, y, z - 20], [x0, y, z - 20])); return createMesh(all); };
  const meshes = [{ mesh: floor(-5, 5, 0.03), color: 0x8a8890, ramp: ROAD, id: 1 }, { mesh: floor(-90, -5, 0.1), color: 0x3f7a35, ramp: LAWN, id: 2 }, { mesh: floor(5, 90, 0.1), color: 0x4a8038, ramp: LAWN, id: 2 }];
  for (let k = 0; k < 14; k++) for (const s of [-1, 1]) meshes.push({ mesh: box(s * (11 + (k * 7) % 4), 0, -8 - k * 22, 7, 5 + (k * 5) % 7, 9), color: [0xb05a3c, 0xc0b090, 0x7a90a8, 0xa88040][(k + (s > 0 ? 1 : 0)) % 4], ramp: [RAMPS.wall, RAMPS.stone, RAMPS.wood][k % 3], id: 10 + k * 2 + (s > 0 ? 1 : 0) });
  meshes.push({ mesh: box(3, 4, -14, 0.8, 0.8, 0.8), color: 0xffd070, emit: { ch: "O" }, id: 60 }, { mesh: box(-2.5, 0.2, -30, 2, 1.5, 4.4), color: 0x4aa0c0, id: 70 }, { mesh: box(2.4, 0.2, -130, 2, 1.5, 4.4), color: 0xc85a4a, id: 71 });
  return meshes;
}
const CAR = [{ mesh: box(1.9, 0.3, -5, 1.9, 1.3, 4), color: 0xe0a020, id: 50 }, { mesh: box(1.9, 1.6, -5.4, 1.6, 0.8, 2), color: 0x304050, id: 51 }];
// The street with pictures on it: every kind, sets of several sizes, one twice as wide as high, some laid by coordinates of the model's own.
function laid() {
  const wide = planks({ size: 64 }), half = { width: 64, height: 32, data: wide.color.data.slice(0, 64 * 32 * 4) }, sets = [createMaps({ ...bricks({ size: 128 }), size: 2 }), createMaps({ ...windows({ size: 128 }), size: [7, 5], glow: 0.7 }), createMaps({ color: half, normal: wide.normal, size: 3, turn: 30, tint: 0xffd0a0, flip: true }), createMaps({ ...plate({ size: 32 }), shade: bricks({ size: 32 }).rough, size: 2, dim: 0.6, bump: 1.4 })], stone = createMaps({ ...cobbles({ size: 128 }), size: 2.4, contrast: 1.3 });
  return street().map((e, k) => {
    if (k < 3) return { ...e, maps: stone, ramp: k ? RAMPS.stone : e.ramp }; const out = { ...e, maps: sets[k % 4] };
    if (k % 5 === 0) { const P = e.mesh.positions; out.mesh = createMesh(P, { uv: Float32Array.from({ length: e.mesh.triangles * 6 }, (_, i) => P[Math.floor(i / 2) * 3 + (i % 2 ? 1 : 0)] * 0.3 + P[Math.floor(i / 2) * 3 + 2] * 0.2 * (i % 2)) }); }
    return out;
  });
}
const RUSTY = createMaps({ ...plate({ size: 64 }), size: 1.1 }), REST = [[0, 0, 0, 1.9, 1.3, 4], [0, 1.3, -0.4, 1.6, 0.8, 2]].map((b) => box(...b));
// A car that is put somewhere, turned a little: its pictures go with it.
const DRIVEN = REST.map((rest, i) => { const P = rest.positions, c = Math.cos(0.4), n = Math.sin(0.4), q = new Float32Array(P.length); for (let k = 0; k < P.length; k += 3) { q[k] = P[k] * c - P[k + 2] * n + 1.9; q[k + 1] = P[k + 1] + 0.3; q[k + 2] = P[k] * n + P[k + 2] * c - 5; } return { mesh: createMesh(q), rest, color: 0xe0a020, id: 50 + i, maps: RUSTY }; });
const LAMPS = [{ p: [-6, 5, -16], col: 0xffb060, power: 2.2, r: 6 }, { p: [6, 4, -40], col: [0.4, 0.7, 1], power: 3, r: 8 }];
const RULES = { from: 50, evenly: 0.87, high: 1.6, air: { from: 12, over: 150, keep: 0.55 }, beam: { at: [1.9, -7], way: [0, -1], reach: 130, wide: 1.6, spread: 0.2, under: 5, times: 1.3 }, height: { at: 0, over: 9 } };

// -- the present way, with the rules as a game's own `pick` has them: what fried-card's numbers stand for
function today({ cols, rows, cell, camera, meshes, lights, look, backing, ground, small, behind, layer, over, rules, haze, spots, maps = true, steps, shadows, reflections, sun, ambient, cull, fade, outline, creases }) {
  const aspect = 2, grid = createGrid(cols, rows).clear(" ", 0, ground), mesh = createMeshRenderer(), mesh2 = createMeshRenderer(), mesh3 = createMeshRenderer(), four = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const paint = (mesh, out, list, part = null, only = null, more = 1, before = null, drawn = outline) => {
    const w = part ? part.cols : cols, h = part ? part.rows : rows, eye = createCamera(camera, { cols: w, rows: h, aspect }), { fw, rt, up, pos } = eye, { from = 1e9, high = 0, air, beam, height, band, evenly = 1 } = rules, OUT = { ch: 0, fg: 0, bg: undefined };
    const withMaps = new Set(maps ? list.filter((e) => e.maps && !e.emit).map((e) => e.id) : []);
    let id = 0, away = 0, lamp = 0, level = 0, east = 0, south = 0;
    const grain = (cx, cy) => {
      const i = cy * out.cols + cx; id = mesh.ids[i]; away = mesh.depth[i]; lamp = level = 0;
      const z = away, u = (cx + (part ? part.x : 0) + 0.5 - w / 2) / eye.focal * z, v = (h / 2 - cy - (part ? part.y : 0) - 0.5) * aspect / eye.focal * z, [x, y, q] = [0, 1, 2].map((k) => pos[k] + fw[k] * z + rt[k] * u + up[k] * v); east = x; south = q; if (id >= from) return 0.5;
      if (beam) { const dx = x - beam.at[0], dy = q - beam.at[1], f = dx * beam.way[0] + dy * beam.way[1], l = Math.abs(dx * beam.way[1] - dy * beam.way[0]), open = beam.wide + f * beam.spread; if (f > 1 && f < beam.reach && l < open && y < beam.under) lamp = (1 - f / beam.reach) * Math.min(1, (open - l) / (1 + f * 0.06)); }
      if (height) level = Math.max(-1, Math.min(1, (y - height.at) / height.over));
      if (withMaps.has(id)) return 0.5;
      return groundGrain(x, y, q, z, high);
    };
    const pick = (c) => {
      if (id < from) {
        if (air && away > air.from) c.tone *= air.keep + (1 - air.keep) * Math.exp(-(away - air.from) / air.over);
        if (lamp > 0) c.tone *= 1 + beam.times * lamp;
        if (height) { const o = Math.max(0, level), n = Math.max(0, -level), l = c.light; c.tone *= 1 + o * 0.5 - n * 0.1; l[0] *= 1 + o * 0.25 - n * 0.55; l[1] *= 1 + o * 0.05 - n * 0.2; l[2] *= 1 - o * 0.4 + n * 0.75; }
      }
      const lift = four(rules.lift).find((l) => id >= l.from && id < l.to); if (lift) c.tone = lift.least + lift.times * c.tone;
      if (spots) { const v = spots.data[(((Math.floor(south) % 8) + 8) % 8) * 8 + ((Math.floor(east) % 8) + 8) % 8] / 255; c.tone *= v; for (let k = 0; k < 3; k++) c.light[k] *= v; }
      // (`more` is for the characters: the ground behind them is as bright as behind whole ones, or there is a seam. A list has a method called flat, so `true` is asked for.)
      const ramp = c.ramp, g = c.grain, level_ = c.tone, t = c.tone *= more, flat = ramp.flat === true && !withMaps.has(id), plainly = flat ? level_ * evenly : level_; OUT.bg = backing.on && !look.mono ? backing.behind(c.albedo, plainly, c.light) : undefined;
      if (band && ramp === band.ramp && (away > 26 || lamp > 0.2)) { const k = Math.min(1, Math.max((away - 26) / 60, lamp * 0.75)), q = (g * 7.13) % 1; if (q < k * 0.92) { c.tone = Math.min(1.5, t * (1 + 0.9 * k)); c.ramp = ["#", "#"]; c.grain = 0.5; look.cell(c, OUT); OUT.ch = away > 26 && q < k * 0.5 ? "-" : q < k * 0.7 ? ":" : "."; return OUT; } }
      const mono = backing.on && look.mono, ground_ = (k) => { const was = c.tone; c.ramp = ["#", "#"]; c.tone = level_ * k; look.cell(c, OUT); c.tone = was; c.ramp = ramp; return backing.behind(OUT.fg, plainly); };
      if (!flat) { const bg = mono ? ground_(1) : OUT.bg; look.cell(c, OUT); OUT.bg = bg; return OUT; }
      c.ramp = ["#", "#"]; c.tone = t * (0.62 + 0.5 * ((g * 7) % 1)); c.grain = 0.5; look.cell(c, OUT); OUT.ch = ramp[Math.min(ramp.length - 1, (g * ramp.length) | 0)]; if (mono) { const { ch, fg } = OUT; OUT.bg = ground_(0.62 + 0.5 * ((g * 7) % 1)); OUT.ch = ch; OUT.fg = fg; } return OUT;
    };
    mesh.render(out, { camera, meshes: list, lights, sun, ambient, outline: drawn, creases }, { look, pick, grain, aspect, part, only, backing, ground, cull, fade, before, maps, steps, shadows: shadows ? createShadows({ ...shadows, also: [...(list === meshes ? (layer ? layer.meshes : []) : meshes), ...(shadows.also || [])] }) : null, reflections: reflections ? createReflections({ ...reflections, also: list === meshes ? (layer ? layer.meshes : []) : meshes }) : null });
    const mine = (i) => (before ? out.bg[i] !== TRANSPARENT : mesh.ids[i] !== 0);
    for (let i = 0; i < out.n; i++) if (mine(i) && out.ch[i] !== 32 && four(rules.breath).some((b) => mesh.ids[i] >= b.from && mesh.ids[i] < b.to && mesh.depth[i] < (b.within ?? Infinity))) { const c = out.fg[i], r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255, k = Math.max(r, g, b) - Math.min(r, g, b) > 70 ? 0.42 : 0.2; out.bg[i] = (r * k + 4) << 16 | (g * k + 4) << 8 | (b * k + 4); }
    if (rules.veil) veil(out, mesh.depth, { ...rules.veil, backing, color: ground });
    if (haze) for (let i = 0; i < out.n; i++) if (mine(i)) { const t = 1 - Math.exp(-mesh.depth[i] * haze.much); out.fg[i] = quantize(mixColor(out.fg[i], haze.colour, t), 6); if (backing.on) out.bg[i] = quantize(mixColor(out.bg[i], haze.colour, t), 6); }
  };
  paint(mesh, grid, meshes);
  let fine = null;
  if (small) {
    fine = createFine({ per: small.per, from: small.from, least: 1 }); fine.fit(cell);
    const within = mesh.depth.map((z) => (z > (small.to ?? Infinity) ? Infinity : z));
    fine.draw(grid, small.to ? within : mesh.depth, ({ grid: out, part, only }) => { paint(mesh2, out, meshes, part, only, small.more ?? 1, null, small.outline ?? outline); if (behind) for (let i = 0; i < out.n; i++) if (mesh2.depth[i] === Infinity) { const b = Math.floor((part.y + Math.floor(i / out.cols)) / small.per) * cols + Math.floor((part.x + i % out.cols) / small.per); if (b < behind.n && behind.bg[b] !== TRANSPARENT) out.bg[i] = behind.bg[b]; } });
  }
  if (behind) for (let i = 0; i < behind.n; i++) if (mesh.depth[i] === Infinity && grid.ch[i] !== SMALL) { grid.ch[i] = behind.ch[i]; grid.fg[i] = behind.fg[i]; if (behind.bg[i] !== TRANSPARENT) grid.bg[i] = behind.bg[i]; }
  let depth = mesh.depth, ids = mesh.ids, alone = null;
  if (layer) { const top = createGrid(cols, rows); paint(mesh3, top, layer.meshes, null, null, 1, mesh.depth); depth = mesh3.depth; ids = Int32Array.from(ids, (v, i) => (top.bg[i] !== TRANSPARENT ? mesh3.ids[i] : v)); if (layer.blur) alone = top; else for (let i = 0; i < grid.n; i++) if (top.bg[i] !== TRANSPARENT) { grid.ch[i] = top.ch[i]; grid.fg[i] = top.fg[i]; grid.bg[i] = top.bg[i]; } }
  const pixels = (g, alpha, small) => { const canvas = inkCanvas(), r = createGridRenderer({ canvas, pixels: true, alpha, makeCanvas: inkCanvas, fonts: null }); r.resize(cols, rows, cols * cell, rows * cell * 2, 1); r.draw(g, small ? { small } : {}); return canvas.getContext().image.data; };
  const image = pixels(grid, false, fine && fine.per > 1 ? fine : null);
  if (alone) {
    // (The layer smeared by itself along a row: the mean of so many spots of it, each between the two points it lies between, and that laid over the scene.)
    const top = pixels(alone, true), W = cols * cell, by = layer.blur.by[0], taps = Math.min(32, Math.ceil(by / 2) + 1);
    for (let i = 0; i < W * rows * cell * 2; i++) { const x = i % W, sum = [0, 0, 0, 0]; for (let t = 0; t < taps; t++) { const u = Math.max(0, Math.min(W - 1, x - by * (t / (taps - 1) - 0.5))), a = Math.floor(u), f = u - a; for (const [q, w] of [[a, 1 - f], [Math.min(W - 1, a + 1), f]]) { const o = (i - x + q) * 4, m = top[o + 3] / 255 * w / taps; for (let k = 0; k < 3; k++) sum[k] += top[o + k] * m; sum[3] += m; } } for (let k = 0; k < 3; k++) image[i * 4 + k] = Math.round(image[i * 4 + k] * (1 - sum[3]) + sum[k]); }
  }
  if (over) { const g = createGrid(cols, rows).copyFrom(over.grid); if (over.at) hideBehind(g, over.at, depth); for (let i = 0; i < g.n; i++) if (g.fg[i] === TRANSPARENT) g.fg[i] = grid.fg[i]; const top = pixels(g, true); for (let i = 0; i < image.length; i += 4) { const a = top[i + 3] / 255; for (let k = 0; k < 3; k++) image[i + k] = Math.round(image[i + k] * (1 - a) + top[i + k] * a); } }
  return { image, depth, ids, grid };
}

// -- the cases. Each is what differs from the first one.
const sky = (cols, rows) => { const g = createGrid(cols, rows); for (let i = 0; i < g.n; i++) { const y = Math.floor(i / cols), star = (i * 7919) % 23 === 0; g.ch[i] = star ? 0x2e : 32; g.fg[i] = 0xd0c8e0; g.bg[i] = [0x090a13, 0x131121, 0x23192d, 0x3a2230][Math.min(3, y >> 2)]; } return g; };
function words(cols, rows) {
  const grid = createGrid(cols, rows).clear(" ", 0, TRANSPARENT), at = new Float32Array(grid.n).fill(1); const put = (x, y, text, fg, bg, z) => { grid.put(x, y, text, fg, bg, true); for (let k = 0; k < text.length; k++) at[y * cols + x + k] = z; };
  put(4, 6, "[Main Road]", 0xffe37a, 0x101010, 12); put(2, 14, "a word behind a house, partly", 0xffffff, 0x203040, 26); put(30, 20, "smoke@o.", 0x9a938a, TRANSPARENT, 4); put(20, 10, "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~", 0x80c0ff, TRANSPARENT, 60); put(8, 24, "----------------------------------------", TRANSPARENT, TRANSPARENT, 0); put(30, 16, "==========", TRANSPARENT, 0x101820, 0); return { grid, at };
}
const PICK = "uniform float much; uniform vec3 hue;\nvoid pick(inout Cell c) { c.haze = vec4(hue, 1. - exp(-c.depth * much)); }", HAZE = { colour: 0x3a2230, much: 0.01 };
const SPOTS = { width: 8, height: 8, data: Uint8Array.from({ length: 64 }, (_, i) => 90 + (i * 53) % 166) }, SPOTTED = "uniform sampler2D spots;\nvoid pick(inout Cell c) { float v = texelFetch(spots, ivec2(mod(floor(c.at.xz), 8.)), 0).r; c.tone *= v; c.light *= v; }";
// (The sun's light worked out once more by a game, from the share of it that `sunned` says: the picture stays what it is.)
const SUNNED = "void pick(inout Cell c) { c.light = shade + sunlight * (max(0., -dot(c.facing, sun)) * c.sunned); c.tone = 1. - exp(-dot(c.light, vec3(.3, .59, .11)) * 1.85); }";
// (That share alone, as a colour: on a wet street it is the dry one's, though the light no longer is. `dry`: held against the card's own picture without reflections.)
const SHARE = "void pick(inout Cell c) { c.colour = vec3(255. * c.sunned); c.light = vec3(1.); c.tone = 1.; c.glyph = 0; }";
const LOW = { dir: [-0.6, -0.5, -0.62], col: [1, 0.95, 0.85], power: 1.1 }, MOON = { dir: [0.3, -0.5, -0.8], col: [0.5, 0.6, 1], power: 0.3 }, TOWER = { mesh: box(9, 0, 8, 3, 14, 3) };
const WET = { rain: 0.7, time: 2.3, sky: { top: 0x404858, low: 0x8890a0 } }, FLAT = [{ at: [0, 0.03, 0], up: [0, 1, 0] }, { at: [0, 0.1, 0], up: [0, 1, 0] }], GLOWS = [{ p: [1.4, 0.7, -8], col: 0xfff0d0, power: 1.5, r: 3, way: [0, 0, 1] }, { p: [3, 4, -14], col: 0xffd070, power: 1, r: 3 }], SHINY = CAR.map((e) => ({ ...e, reflect: 0.8 }));
export const CASES = {
  "plain, colours behind": {},
  "plain, one flat ground": { on: false },
  "a game's rules": { rules: { ...RULES, lift: { from: 50, to: 80, least: 0.56, times: 0.5 }, veil: { from: 120, to: 260 } } },
  "pale far band": { rules: { ...RULES, band: { ramp: ROAD } } },
  "tint on some": { rules: { ...RULES, lift: [{ from: 50, to: 52, least: 0.56, times: 0.5 }, { from: 70, to: 80, least: 0.3, times: 0.8 }], breath: { from: 70, to: 80, within: 100 } } },
  sky: { behind: true }, "sky, small characters by 3": { behind: true, small: { per: 3, from: 60, more: 2 }, cell: 9 }, "small characters by 2": { small: { per: 2, from: 40, more: 1.6 }, behind: true }, "small ones that don't fit evenly": { cell: 11, small: { per: 3, from: 40 } }, "by 2 in odd characters": { cell: 7, small: { per: 2, from: 40 } }, "small ones only up to 150 m": { small: { per: 3, from: 40, to: 150 }, cell: 9 },
  "a layer of its own": { layer: { meshes: CAR }, near: true, rules: { ...RULES, breath: { from: 50, to: 52 } } }, "a layer, one flat ground": { layer: { meshes: CAR }, near: true, on: false },
  "a layer smeared by itself": { layer: { meshes: CAR, blur: { by: [25, 0] } }, near: true },
  "words and smoke, some hidden": { over: true, layer: { meshes: CAR } },
  lamps: { lights: LAMPS }, "sides and brightness": { cull: true, fade: 0.7 }, "no lines": { outline: false }, "no folds": { creases: 0 }, "no sun given": { sun: undefined },
  phosphor: { look: "phosphor" }, "phosphor, colours behind": { look: "phosphor", on: true, lights: LAMPS }, woodcut: { look: "woodcut", on: false }, "woodcut, colours behind": { look: "woodcut" }, "colour on paper": { look: "colour", on: false, lights: LAMPS }, "colour on paper, colours behind": { look: "colour", rules: RULES }, "a look of one's own": { look: { from: "colour", ground: 0xd8c090, ink: 0x302010 } }, "woodcut in blue": { look: { from: "woodcut", ink: 0x102060 } },
  "a game's own lines": { haze: HAZE, rules: RULES }, "a picture of the game's own": { spots: SPOTS }, "its own picture, small ones by 2": { spots: SPOTS, small: { per: 2, from: 40 } },
  "a lamp with a breath": { rules: { evenly: 1, breath: { from: 60, to: 80, within: 100 } } }, "large ids, colours nearly the same": { large: true }, "small ones without lines": { small: { per: 3, from: 40, outline: false }, cell: 9 }, "brighter small ones, phosphor": { look: "phosphor", on: true, small: { per: 3, from: 40, more: 1.8 }, cell: 9 },
  maps: { maps: true }, "maps, by night and lamps": { maps: true, lights: LAMPS, sun: { dir: [0.3, -0.5, -0.8], col: [0.5, 0.6, 1], power: 0.3 } }, "maps, small characters by 3": { maps: true, cell: 9, small: { per: 3, from: 30 } }, "maps, small ones by 2, smooth": { maps: true, small: { per: 2, from: 20 }, steps: 0 },
  "maps with a game's rules": { maps: true, rules: { ...RULES, band: { ramp: ROAD }, lift: { from: 50, to: 80, least: 0.56, times: 0.5 }, breath: { from: 70, to: 80, within: 100 } } }, "maps, one flat ground": { maps: true, on: false }, "maps on paper, five shades": { maps: true, look: "colour", steps: 5 }, "a car that moves, with maps": { maps: true, near: true, layer: { meshes: DRIVEN } }, "maps switched off": { maps: true, off: true }, "six shades without maps": { steps: 6, lights: LAMPS },
  shadows: { shadows: {}, sun: LOW }, "shadows, the eye in one": { shadows: { also: [{ mesh: box(6, 0, 12, 14, 30, 2) }] }, sun: LOW }, "shadows toward the eye": { shadows: {}, sun: { ...LOW, dir: [0.7, -0.1, 0.7] } }, "shadows, one flat ground": { shadows: {}, sun: LOW, on: false }, "shadows of two lamps": { shadows: {}, lights: LAMPS, sun: MOON }, "shadows, a soft edge": { shadows: { soft: 0.4, dark: 0.8 }, sun: LOW }, "shadows, softer, a lamp too": { shadows: { soft: 1, lamps: 1 }, lights: LAMPS, sun: LOW }, "shadows, small characters by 3": { shadows: {}, sun: LOW, cell: 9, small: { per: 3, from: 30 } }, "shadows, small ones by 2, maps": { shadows: { soft: 0.3 }, maps: true, sun: LOW, lights: LAMPS, small: { per: 2, from: 20 } },
  "shadows of a car on a layer": { shadows: { also: [TOWER] }, maps: true, near: true, sun: LOW, layer: { meshes: DRIVEN } }, "shadows and a game's rules": { shadows: {}, sun: LOW, rules: { ...RULES, band: { ramp: ROAD }, lift: { from: 50, to: 80, least: 0.56, times: 0.5 } } }, "the sun's share, for a game": { shadows: { soft: 0.4 }, sun: LOW, pick: SUNNED }, "the sun's share without shadows": { sun: LOW, pick: SUNNED }, "shadows switched off": { shadows: { on: false }, sun: LOW },
  // (A wet street. Its ground is a hand's breadth from the mirror that lies at 0, as a road's often is: near enough to look into it, and drawn by the way its face points.)
  "a wet street": { reflections: WET, sun: LOW }, "a wet street, flat in the mirror": { reflections: { ...WET, mirrors: FLAT }, sun: LOW }, "a wet street by lamps": { reflections: { ...WET, mirrors: FLAT, glows: GLOWS }, lights: LAMPS, sun: MOON }, "wet, one flat ground, smoother": { reflections: { ...WET, mirrors: FLAT, soft: 0.5 }, sun: LOW, on: false },
  "wet, with maps and shadows": { reflections: { ...WET, mirrors: FLAT, shadows: true }, shadows: {}, maps: true, sun: LOW, lights: LAMPS }, "wet, small characters by 3": { reflections: { ...WET, mirrors: FLAT }, sun: LOW, cell: 9, small: { per: 3, from: 30 } }, "a shiny car on a layer, wet": { reflections: { ...WET, mirrors: FLAT }, near: true, sun: LOW, layer: { meshes: SHINY } },
  "water, and a wall of glass": { reflections: { mirrors: [...FLAT, { at: [-7.5, 0, 0], up: [1, 0, 0] }], time: 3 }, sun: LOW, shiny: true }, "wet without a mirror": { reflections: { ...WET, mirrors: [], glows: GLOWS }, lights: LAMPS, sun: MOON }, "the sun's share on a wet street": { reflections: { ...WET, mirrors: FLAT }, shadows: { soft: 0.4 }, sun: LOW, pick: SHARE, dry: true }, "reflections switched off": { reflections: { ...WET, on: false }, sun: LOW },
  "its own lines, small ones": { haze: HAZE, rules: RULES, small: { per: 3, from: 60 }, cell: 9 },
};

// Ground seen straight down, and again with the camera a hand's breadth higher: how many characters of a hundred are others, at the distances where patches of grain get larger.
async function drift() {
  const { canvasOf, gl, close } = await openCard(), cols = 120, rows = 110, cell = 4, said = {}, look = createLook("scratch"), quad = (y) => createMesh([-2000, y, 2000, 2000, y, 2000, 2000, y, -2000, -2000, y, 2000, 2000, y, -2000, -2000, y, -2000]);
  const canvas = canvasOf(), card = createCardRenderer({ canvas, makeCanvas: inkCanvas, fonts: null }); card.resize(cols, rows, cols * cell, rows * cell * 2, 1);
  const shot = (mesh, camera) => { for (let k = 0; k < 3; k++) { card.render({ camera, meshes: [{ mesh, color: 0xd8c080, id: 1, ramp: RAMPS.dense }], sun: { dir: [0.3, -0.9, 0.2], power: 1 }, ambient: [0.2, 0.2, 0.2] }, { look, ask: "colours", rules: { high: 1.6 } }); card.finish(); } return new Uint32Array(gl.image().slice().buffer); };
  const other = (a, b) => { let n = 0; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let same = true; for (let v = 0; v < cell * 2; v++) for (let u = 0, p = (y * cell * 2 + v) * cols * cell + x * cell; u < cell; u++, p++) if (a[p] !== b[p]) same = false; if (!same) n++; } return +((n * 100) / cols / rows).toFixed(2); };
  for (const ground of [0, 1.25]) { const mesh = quad(ground); for (const line of [13, 52, 104, 208, 416, 832, 150, 300]) { const at = (d) => ({ pos: [10, ground + line + d, 20.001], look: [10, ground, 20], fov: 16 }); said[`${line} over ${ground}`] = other(shot(mesh, at(-0.01)), shot(mesh, at(0.01))); } }
  const wall = createMesh([0, -50, -50, 0, 50, -50, 0, 50, 50, 0, -50, -50, 0, 50, 50, 0, -50, 50]), by = (d) => ({ pos: [20 + d, 0.3, 0.2], look: [0, 0.1, 0], fov: 30 }); said["a wall at 0"] = other(shot(wall, by(0)), shot(wall, by(0.002)));
  console.log(JSON.stringify(said)); close(); process.exit(0);
}

// Two sheets in one plane, one of which changes every 20 pictures: in how many of 120 pictures is anything else shown than in the one before, and whose is it? (What was asked comes back a picture or two later: the first ones don't count.) And two
// that are a hand's breadth apart, 5 km off, the further one first: on how many characters of a hundred does the nearer one show?
async function planes() {
  const { canvasOf, close } = await openCard(), cols = 48, rows = 24, look = createLook("scratch"), sheet = (y, id, color) => ({ mesh: createMesh([-9000, y, 9000, 9000, y, 9000, 9000, y, -9000, -9000, y, 9000, 9000, y, -9000, -9000, y, -9000]), color, id, ramp: RAMPS.dense }), said = { changed: [], whose: [], apart: 0 };
  const card = createCardRenderer({ canvas: canvasOf(), makeCanvas: inkCanvas, fonts: null }), camera = { pos: [0, 5000, 10], look: [0, 0, 0], fov: 12 }; card.resize(cols, rows, cols * 4, rows * 8, 1);
  const ids = (meshes) => { for (let k = 0; k < 2; k++) { if (k === 0 || !card.last) card.render({ camera, meshes }, { look, ask: "ids" }); card.finish(); } return card.last.ids.slice(); };
  for (const turned of [false, true]) {
    const sand = sheet(0, 1, 0xd8c080), sea = sheet(0, 2, 0x40a0c0), list = turned ? [sea, sand] : [sand, sea]; let was = null, n = 0;
    for (let k = 0; k < 120; k++) { if (k % 20 === 0) sea.mesh.stamp = k + 1; const now = ids(list); if (k > 3 && now.some((v, i) => v !== was[i])) n++; was = now; }
    said.changed.push(n); said.whose.push(was[0]);
  }
  const near = ids([sheet(0, 1, 0xd8c080), sheet(0.1, 2, 0x40a0c0)]); said.apart = near.filter((v) => v === 2).length / near.length * 100; console.log(JSON.stringify(said)); close(); process.exit(0);
}

async function main() {
  if (process.argv.includes("--drift")) return drift();
  if (process.argv.includes("--planes")) return planes();
  const args = process.argv.slice(2), json = args.includes("--json"), told = args.includes("-v"), only = args.find((a) => !a.startsWith("-")), said = [], { canvasOf, gl, close } = await openCard();
  for (const [name, o] of Object.entries(CASES)) {
    if (only && !name.includes(only)) continue;
    const cols = 96, rows = 34, cell = o.cell || 8, look = createLook(o.look || "scratch"), backing = createBacking({ on: o.on ?? true, flat: look.ground }), ground = look.ground;
    const all = { cols, rows, cell, camera: o.near ? { pos: [1, 3, 9], look: [0.4, 1.4, -10], fov: 50 } : { pos: [1, 4.2, 6], look: [0.6, 3, -10], fov: 55 }, meshes: o.large ? street().map((e, k) => ({ ...e, id: 1e5 + k, color: 0x40a000 + (k * 61) % 256 })) : o.maps ? laid() : o.shiny ? street().map((e, k) => (k < 3 ? { ...e, reflect: 0.8, ripple: 0.6 } : k % 2 ? { ...e, reflect: 0.9 } : e)) : street(), maps: !o.off, steps: o.steps, shadows: o.shadows, reflections: o.reflections, lights: o.lights || [], look, backing, ground, small: o.small, behind: o.behind ? sky(cols, 20) : null, layer: o.layer, over: o.over ? words(cols, rows) : null, rules: o.rules || { evenly: 1 }, haze: o.haze, spots: o.spots, right: o.spots && o.spots.data.slice(), sun: "sun" in o ? o.sun : { dir: [0.5, -0.75, 0.42], col: [1, 0.96, 0.88], power: 1.15 }, ambient: [0.2, 0.21, 0.25], cull: !!o.cull, fade: o.fade ?? 1, outline: o.outline, creases: o.creases };
    const A = today(all), canvas = canvasOf(), card = createCardRenderer({ canvas, makeCanvas: inkCanvas, fonts: null, pick: o.pick || (o.haze ? PICK : o.spots ? SPOTTED : "") });
    card.resize(cols, rows, cols * cell, rows * cell * 2, 1); const { camera, meshes, lights, sun, ambient, outline, creases, haze, spots, rules, right, ...rest } = all;
    // (Three pictures: the second is drawn from what the card kept of the first, the third brings back what was asked of them.)
    const how = { ...rest, shadows: rest.shadows ? createShadows(rest.shadows) : null, reflections: rest.reflections ? createReflections(rest.reflections) : null, ask: "colours", rules: { ...rules, own: spots ? { spots } : haze && { much: haze.much, hue: [haze.colour >> 16, haze.colour >> 8 & 255, haze.colour & 255] } } };
    if (spots) spots.data.fill(255, 18, 22);
    if (o.dry) { card.render({ camera, meshes, lights, sun, ambient, outline, creases }, { ...how, reflections: null }); card.finish(); A.image = gl.image().slice(); }
    for (let k = 0; k < 3; k++) { if (k === 1 && spots) { spots.data.set(all.right.subarray(18, 22), 18); card.put(spots, 2, 2, 4, 1); } if (!card.render({ camera, meshes, lights, sun, ambient, outline, creases }, how)) throw new Error("nothing drawn"); card.finish(); }
    const B = gl.image(), L = card.last, W = cols * cell; let same = 0, near = 0, deep = 0, whose = 0;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      let d = 0; for (let v = 0; v < cell * 2; v++) for (let u = 0, p = ((y * cell * 2 + v) * W + x * cell) * 4; u < cell; u++, p += 4) d = Math.max(d, Math.abs(A.image[p] - B[p]), Math.abs(A.image[p + 1] - B[p + 1]), Math.abs(A.image[p + 2] - B[p + 2]));
      if (d <= 1) same++; if (d <= 24) near++; if (A.depth[i] === L.depth[i] || Math.abs(A.depth[i] - L.depth[i]) < A.depth[i] * 1e-3) deep++; if (A.ids[i] === L.ids[i]) whose++;
      if (told && d > 1) console.log(`  ${x},${y} by ${d}: ${String.fromCodePoint(A.grid.ch[i])} ink ${A.grid.fg[i].toString(16)}/${L.fg[i].toString(16)} ground ${A.grid.bg[i].toString(16)}/${L.bg[i].toString(16)} off ${A.depth[i].toFixed(2)}/${L.depth[i].toFixed(2)} id ${A.ids[i]}/${L.ids[i]}`);
    }
    const n = cols * rows / 100, row = { name, same: +(same / n).toFixed(2), near: +(near / n).toFixed(2), depth: +(deep / n).toFixed(2), ids: +(whose / n).toFixed(2), error: gl.getError() }; said.push(row);
    if (!json) console.log(`${name.padEnd(36)} same ${row.same}%  about the same ${row.near}%  how far ${row.depth}%  whose ${row.ids}%${row.error ? "  GL error " + row.error : ""}`);
    card.destroy();
  }
  if (json) console.log(JSON.stringify(said));
  close(); process.exit(0);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
