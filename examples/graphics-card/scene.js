// The far road at dusk, drawn two ways from the same models, camera and rules: by fried-mesh with a `pick` in JavaScript, and by
// fried-card with the same rules in numbers. What a `pick` decides here is what a driving game asks for: evening air, headlights,
// a height tint, grain on the ground, a road that stays in sight far off, fading into the sky. Over that lie the car, on a layer of
// its own, and the signs along the road, hidden by the houses before them.
import { createGrid, SMALL, TRANSPARENT } from "../../addons/fried-grid.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createFar, veil } from "../../addons/fried-far.js";
import { createFine } from "../../addons/fried-fine.js";
import { createLook } from "../../addons/fried-look.js";
import { createCamera } from "../../addons/fried-march.js";
import { createMeshRenderer, hideBehind } from "../../addons/fried-mesh.js";
import { buildRoad, headingAt, LONG, spot, STUFF } from "../far-road/road.js";
import { car, placed } from "../far-road/scene.js";

export const look = createLook("scratch"), DUSK = [0x3a2230, 0x2e1d30, 0x23192d, 0x1a1528, 0x131121, 0x0d0d19, 0x090a13], SKY = DUSK[0];
const PAVED = STUFF.road.ramp, MINE = 50, REACH = 1000, FULL = ["#", "#"], OUT = { ch: 0, fg: 0, bg: undefined }, LANE = -1.85;
const SUN = { dir: [0.5, -0.75, 0.42], col: [1, 0.96, 0.88], power: 1.15 }, AMBIENT = [0.2, 0.21, 0.25];

// The sky, by the way one looks: seven colours from the horizon up, and stars. In JavaScript for today's way, and again for the card.
const star = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 24 < 4; };
const skyAt = (x, y, z) => (y > 0.12 && star(Math.floor(Math.atan2(z, x) * 90), Math.floor(y * 90)) ? 0x2e : 32), duskAt = (y) => DUSK[Math.max(0, Math.min(6, Math.floor(y * 14)))], STAR = 0xd8d0f0;
/** The sky once more in the card's own language, for createCardRenderer. */
export const CARD_SKY = `
uniform vec3 dusk[7]; uniform bool tinted; uniform int star;
void sky(inout Sky s) {
  if (tinted) s.ground = dusk[clamp(int(floor(s.way.y * 14.)), 0, 6)];
  if (s.small || s.way.y <= .12) return;
  ivec2 q = ivec2(floor(vec2(atan(s.way.z, s.way.x), s.way.y) * 90.)); int h = q.x * 374761393 + q.y * 668265263; h = (h ^ int(uint(h) >> 13)) * 1274126177;
  if ((uint(h ^ int(uint(h) >> 16)) >> 24) < 4u) { s.glyph = star; s.ink = vec3(216., 208., 240.); }
}`;
const three = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255], SIGNS = ["[ R21 ]", "[ Pretoria 41 ]", "[ Olifantsfontein ]", "[ Kempton Park ]"];

/** length: metres of road built. */
export function createScene({ length } = {}) {
  const far = createFar(buildRoad(length)), backing = createBacking({ own: true, flat: look.ground }), mesh = createMeshRenderer(), mesh2 = createMeshRenderer(), mesh3 = createMeshRenderer(), fine = createFine({ per: 3, from: 100, least: 3 });
  const mine = car(0xe0a020), paints = [0x4aa0c0, 0xc85a4a, 0xb8b8b0, 0x6ab04a];
  const others = Array.from({ length: 14 }, (_, k) => ({ ahead: 40 + k * 137, speed: k % 2 ? -22 : 19, model: far.piece(car(paints[k % 4]).map((e) => ({ ...e, id: 60 }))) }));
  // The rules, as fried-card takes them.
  const rules = { from: MINE, evenly: 0.87, air: { from: 12, over: 150, keep: 0.55 }, veil: { from: REACH * 0.75, to: REACH }, beam: { at: [0, 0], way: [1, 0], reach: 130, wide: 1.6, spread: 0.2, under: 0, times: 1.3 }, height: { at: 0, over: 9 }, lift: { from: MINE, to: MINE + 1, least: 0.56, times: 0.5 }, band: { ramp: PAVED }, breath: { from: 60, to: 61, within: 100 } };
  let top = null, words = null, at = null;

  // What there is to see from here in a picture of w x h characters. (`aspect`: a character's height over its width.)
  function seen(camera, w, h, aspect, a, here, { part = null, from = 0 } = {}) {
    const eye = createCamera(camera, { cols: w, rows: h, aspect }), meshes = far.view(eye, { reach: REACH, from, part });
    for (const o of others) { const s = scene.s + o.ahead, p = spot(s, o.speed > 0 ? LANE : -LANE), d = Math.hypot(p[0] - eye.pos[0], p[1] - eye.pos[1], p[2] - eye.pos[2]); if (o.ahead > -30 && d + 3 > from && far.sees(eye, p, 3, REACH, part)) meshes.push(...placed(far.of(o.model, d - 3, eye.focal, !!part), p, headingAt(s) + (o.speed > 0 ? 0 : Math.PI))); }
    return { eye, meshes };
  }
  // The signs, on a sheet as large as the picture, and how far off each of their characters is.
  function signs(cols, rows, aspect, camera) {
    if (!words || words.cols !== cols || words.rows !== rows) { words = createGrid(cols, rows); at = new Float32Array(cols * rows); }
    words.clear(" ", 0, TRANSPARENT); const eye = createCamera(camera, { cols, rows, aspect });
    for (let k = Math.ceil((scene.s + 12) / 90), n = 0; n < 3; k++, n++) {
      const p = spot(k * 90, 0), q = eye.project([p[0], p[1] + 6.5, p[2]]); if (!q || q[2] > 220) continue;
      const text = SIGNS[k % SIGNS.length], x = Math.round(q[0] - text.length / 2), y = Math.floor(q[1]); if (y < 0 || y >= rows) continue;
      words.put(x, y, text, 0xffe37a, scene.backing.on ? 0x102820 : TRANSPARENT, scene.backing.on); for (let c = Math.max(0, x); c < Math.min(cols, x + text.length); c++) at[y * cols + c] = q[2];
    }
    return { grid: words, at };
  }
  // Where the camera is, and the rules that move with the car.
  function stand(tall) {
    const s = scene.s, here = spot(s, LANE), a = headingAt(s), base = spot(s - (tall ? 12.2 : 9.8), LANE), pos = [base[0], Math.max(base[1], here[1]) + 4.5, base[2]], next = spot(s + 30, LANE), slope = (next[1] - here[1]) / 30, fov = tall ? 71 : 55, down = tall ? Math.tan(fov * Math.PI / 360) / 2 : 0.17;
    rules.beam.at[0] = here[0] + Math.cos(a) * 2.4; rules.beam.at[1] = here[2] + Math.sin(a) * 2.4; rules.beam.way[0] = Math.cos(a); rules.beam.way[1] = Math.sin(a); rules.beam.under = here[1] + 5; rules.height.at = here[1];
    return { here, a, camera: { pos, look: [pos[0] + Math.cos(a) * 10, pos[1] + (slope - down) * 10, pos[2] + Math.sin(a) * 10], fov } };
  }
  const scene = {
    /** Metres driven, metres a second; the setting for colours behind; how far off small characters begin (0: none). */
    s: 60, speed: 100 / 3.6, backing, small: 0, far, fine, mesh, rules,
    ready: (ms) => far.ready(ms),
    drive(dt) { scene.s = (scene.s + scene.speed * dt) % LONG; for (const o of others) { o.ahead += (o.speed - scene.speed) * dt; if (o.ahead < -60) o.ahead += 1920; else if (o.ahead > 1860) o.ahead -= 1920; } },

    /** Where everything is now: call what it gives to put it back there (the same drive, timed for each way of drawing). */
    mark() { const was = scene.s, ahead = others.map((o) => o.ahead); return () => { scene.s = was; others.forEach((o, k) => { o.ahead = ahead[k]; }); }; },

    /** The present way: every character worked out here. `fine` holds the small ones, for fried-grid's `draw`. cell: a character's width in the screen's own pixels. */
    present(grid, { aspect = 2, cell = 12 } = {}) {
      const { here, a, camera } = stand(grid.cols < grid.rows * aspect * 0.8);
      const paint = (mesh, out, part, only, from = 0, car = null) => {
        const w = part ? part.cols : out.cols, h = part ? part.rows : out.rows, mx = w / 2 - (part ? part.x : 0) - 0.5, my = h / 2 - (part ? part.y : 0) - 0.5, { eye, meshes } = car ? { eye: createCamera(camera, { cols: w, rows: h, aspect }), meshes: car } : seen(camera, w, h, aspect, a, here, { part, from }), wide = out.cols;
        const { fw, rt, up, pos } = eye, { air, beam, height } = rules; let away = 0, lamp = 0, high = 0, own = false, mine = false;
        const grain = (cx, cy) => {
          const i = cy * wide + cx, id = mesh.ids[i]; mine = id === MINE; own = id >= MINE; lamp = 0; if (own) return 0.5;
          const z = away = mesh.depth[i], u = (cx - mx) / eye.focal * z, v = (my - cy) * aspect / eye.focal * z, x = pos[0] + fw[0] * z + rt[0] * u + up[0] * v, y = pos[1] + fw[1] * z + rt[1] * u + up[1] * v, q = pos[2] + fw[2] * z + rt[2] * u + up[2] * v, k = z < 13 ? 2.3 : 1.15 / 2 ** Math.max(0, Math.floor(Math.log2(z / 26)));
          const dx = x - beam.at[0], dy = q - beam.at[1], f = dx * beam.way[0] + dy * beam.way[1], l = Math.abs(dx * beam.way[1] - dy * beam.way[0]), open = beam.wide + f * beam.spread;
          if (f > 1 && f < beam.reach && l < open && y < beam.under) lamp = (1 - f / beam.reach) * Math.min(1, (open - l) / (1 + f * 0.06));
          high = Math.max(-1, Math.min(1, (y - height.at) / height.over));
          let g = (Math.floor(x * k) * 374761393 + Math.floor(q * k) * 668265263) | 0; g = Math.imul(g ^ (g >>> 13), 1274126177); return ((g ^ (g >>> 16)) >>> 0) / 4294967296;
        };
        const pick = (c) => {
          if (mine) c.tone = 0.56 + 0.5 * c.tone;
          if (!own) {
            if (away > air.from) c.tone *= air.keep + (1 - air.keep) * Math.exp(-(away - air.from) / air.over);
            if (lamp > 0) c.tone *= 1 + beam.times * lamp;
            const over = Math.max(0, high), under = Math.max(0, -high), l = c.light; c.tone *= 1 + over * 0.5 - under * 0.1;
            l[0] *= 1 + over * 0.25 - under * 0.55; l[1] *= 1 + over * 0.05 - under * 0.2; l[2] *= 1 - over * 0.4 + under * 0.75;
          }
          const ramp = c.ramp, g = c.grain; OUT.bg = undefined;
          if (!ramp.flat) return look.cell(c, OUT);
          if (backing.on) OUT.bg = backing.behind(c.albedo, c.tone * rules.evenly, c.light);
          if (ramp === PAVED && (away > 26 || lamp > 0.2)) { const k = Math.min(1, Math.max((away - 26) / 60, lamp * 0.75)), q = (g * 7.13) % 1; if (q < k * 0.92) { c.ramp = FULL; c.tone = Math.min(1.5, c.tone * (1 + 0.9 * k)); c.grain = 0.5; look.cell(c, OUT); OUT.ch = away > 26 && q < k * 0.5 ? 0x2d : q < k * 0.7 ? 0x3a : 0x2e; return OUT; } }
          c.ramp = FULL; c.tone *= 0.62 + 0.5 * ((g * 7) % 1); c.grain = 0.5; look.cell(c, OUT); OUT.ch = ramp[Math.min(ramp.length - 1, (g * ramp.length) | 0)];
          return OUT;
        };
        const tally = mesh.render(out, { camera, meshes, sun: SUN, ambient: AMBIENT }, { look, pick, grain, aspect, part, only, backing, ground: ground(), before: car ? scene.mesh.depth : null });
        if (!car) for (let i = 0; i < out.n; i++) if (mesh.ids[i] === 60 && out.ch[i] !== 32 && mesh.depth[i] < 100) { const [r, g, b] = three(out.fg[i]), k = Math.max(r, g, b) - Math.min(r, g, b) > 70 ? 0.42 : 0.2; out.bg[i] = (r * k + 4) << 16 | (g * k + 4) << 8 | (b * k + 4); }
        if (!car) dusk(out, mesh.depth, eye, mx, my, aspect, !part);
        veil(out, mesh.depth, { ...rules.veil, backing, color: ground() });
        return tally;
      };
      grid.clear(" ", 0, ground());
      const tally = paint(mesh, grid, null, null);
      fine.set({ on: scene.small > 0, from: scene.small || 100 }); fine.fit(cell);
      fine.draw(grid, mesh.depth, (small) => paint(mesh2, small.grid, small.part, small.only, small.from));
      // The car, hidden by what stands before it, and the signs over all that.
      if (!top || top.cols !== grid.cols || top.rows !== grid.rows) top = createGrid(grid.cols, grid.rows);
      paint(mesh3, top, null, null, 0, placed(mine, here, a));
      const over = signs(grid.cols, grid.rows, aspect, camera); hideBehind(over.grid, over.at, mesh3.depth);
      for (const g of [top, over.grid]) for (let i = 0; i < grid.n; i++) if (g.bg[i] !== TRANSPARENT || g.ch[i] !== 32) { if (g.bg[i] !== TRANSPARENT) grid.bg[i] = g.bg[i]; else if (grid.ch[i] === SMALL) grid.bg[i] = ground(); grid.ch[i] = g.ch[i]; grid.fg[i] = g.fg[i]; }
      return tally;
    },
    /** The graphics card's way: which models, from where, and the rules. */
    onCard(card, cols, rows, { aspect = 2, per = 3, blur = 0 } = {}) {
      const { here, a, camera } = stand(cols < rows * aspect * 0.8), many = scene.small > 0 ? per : 1, { meshes } = seen(camera, cols * many, rows * many, aspect, a, here);
      // (Speed: all of it runs outward from the spot far down the road, by `blur` of its size. The car and the signs stay sharp.)
      const { w, h } = card.cell, run = blur > 0 ? smear(createCamera(camera, { cols, rows, aspect }), cols * w, rows * h, w, h, here, a, blur) : null;
      return card.render({ camera, meshes, sun: SUN, ambient: AMBIENT }, { look, backing, ground: ground(), small: many > 1 ? { per: many, from: scene.small } : null, layer: { meshes: placed(mine, here, a) }, over: signs(cols, rows, aspect, camera), blur: run, rules: { ...rules, own: { dusk: DUSK.map(three), tinted: backing.on, star: card.glyph(".") } } });
    },
  };
  function smear(eye, w, h, cw, ch, here, a, blur) { const p = eye.project([here[0] + Math.cos(a) * 200, here[1] + 1, here[2] + Math.sin(a) * 200]) || [eye.cols / 2, eye.rows / 2]; return { at: [p[0] * cw, p[1] * ch], grow: blur, clear: h * 0.1, full: h * 0.5, much: 0.9, ground: backing.on ? null : look.ground }; }
  // What no model covers is sky: a small character has only its colour.
  function dusk(out, depth, eye, mx, my, aspect, whole) {
    const { fw, rt, up, focal } = eye;
    for (let y = 0, i = 0; y < out.rows; y++) for (let x = 0; x < out.cols; x++, i++) {
      if (depth[i] !== Infinity) continue;
      const u = (x - mx) / focal, v = (my - y) * aspect / focal, a = fw[0] + rt[0] * u + up[0] * v, b = fw[1] + rt[1] * u + up[1] * v, c = fw[2] + rt[2] * u + up[2] * v, l = Math.hypot(a, b, c), e = b / l;
      if (backing.on) out.bg[i] = duskAt(e); if (whole && skyAt(a / l, e, c / l) !== 32) { out.ch[i] = 0x2e; out.fg[i] = STAR; }
    }
  }
  const ground = () => (backing.on ? SKY : look.ground);
  return scene;
}
