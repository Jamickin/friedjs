// fried-blur.js -- optional addon: speed, as the edge of the eye sees it.
//
// A picture that rushes past is not a sharp picture moved along. While a
// shutter is open each spot of the world runs some way over the screen, and
// what a character shows is all that ran through it. This works that out for
// a scene drawn by fried-mesh, and it does so BEFORE the characters are
// chosen: how far each one's spot moves (from its own depth, so near things
// run further than far ones), then the light, the colour and the grain along
// that way, averaged. Only then is a glyph picked for them, in the scene's
// own look. The blur is part of the picture, not a coat over it.
//
//   import { createBlur } from "./fried-blur.js";
//   const blur = createBlur({ sides: [5, 18] });             // sharp within 5 of the way ahead, all of it from 18 on
//   // each frame, how far the camera goes in this world while the shutter is open:
//   blur.way = [vx * 0.1, 0, vz * 0.1];
//   mesh.render(grid, { camera, blur, meshes: [road, { mesh: car, blur: false }] }, { look });
//
// `way` comes from the game, which knows its speed, and not from comparing
// two frames: a camera that stands on whole characters moves none or one
// from frame to frame, and a blur made of that would come and go.
//
// What it is made of is a character long, never less: a spot that moves under
// two characters stays exactly as sharp as it was, so nothing stirs at walking
// pace. Longer ones grow a whole character at a time.
//
// Plain data and arithmetic: runs in Node. No other addon imports this one, and
// a scene without `blur` is drawn as if it did not exist.

import { edgeGlyph } from "./fried-raster.js";

// Strokes from nothing to dense, for each way a streak can run: what a long
// smear is drawn in with `streaks`, so its glyphs lie along the way and still say how much light there is.
export const STREAKS = {
  "|": [" ", ".", ":", "¦", "|", "‖"],
  "-": [" ", ".", "-", "~", "=", "≡"],
  "/": [" ", ".", ",", "/", "/"],
  "\\": [" ", ".", "`", "\\", "\\"],
};

const SETTINGS = ["on", "way", "amount", "most", "streaks", "grit", "sides", "share"];
const SLOPES = 8;          // a streak leans in eighths of a character a row, so neighbours run side by side

/**
 * @typedef {{ on?: boolean, way?: number[], amount?: number, most?: number, streaks?: number, grit?: number,
 *   sides?: number[] | null, share?: ((p: number[], x: number, y: number) => number) | null }} BlurSettings
 */
/** @param {BlurSettings} [settings] */
export function createBlur(settings = {}) {
  let n = 0, long = null, own = null, slope = null, across = null, lock = null, light = null, tint = null, rough = null, line = null, who = null;
  const blur = {
    on: true,
    way: [0, 0, 0],       // how far the camera goes while the shutter is open, in the scene's units
    amount: 1,            // times that; 0 is none
    most: 12,             // no smear longer than this many characters
    streaks: 0,           // 0: a smear is drawn in the thing's own glyphs. More: from this length on, in strokes that lie along it (STREAKS)
    grit: 0.45,           // how rough streaks lie beside each other: 0 even, 1 as rough as the sharp picture (and livelier)
    sides: null,          // [from, to]: sharp within `from` of the line ahead, all of the blur from `to` on
    share: null,          // (p, x, y) => 0..1: how much of it a place gets, for a rule of your own
    count: 0,             // how many characters the last picture had blurred
    /** @param {BlurSettings} s */
    set(s) { for (const k of SETTINGS) if (s[k] !== undefined) blur[k] = s[k]; return blur; },
    spread,
  };
  return blur.set(settings);

  /**
   * What fried-mesh calls between lighting and choosing glyphs. `pic` holds the picture as numbers, a place a
   * character; what is blurred is changed in place, and `pic.long` says how long each smear is (0: left alone).
   * Returns false when nothing moves far enough to blur.
   */
  function spread(pic) {
    blur.count = 0;
    const { W, H, aspect, cam, depth, mid, meshes } = pic, size = W * H, f = cam.focal, pos = cam.pos, fw = cam.fw, rt = cam.rt, up = cam.up;
    const amount = blur.on ? blur.amount : 0, most = Math.max(0, Math.min(250, blur.most | 0)), way = blur.way || NONE;
    if (!(amount > 0) || most < 2) return false;
    if (n !== size) {
      n = size; long = new Uint8Array(n); own = new Uint8Array(n); slope = new Int16Array(n); across = new Uint8Array(n); lock = new Uint8Array(n);
      light = new Float32Array(n * 3); tint = new Uint32Array(n); rough = new Float32Array(n); line = new Uint8Array(n); who = new Int32Array(n);
    }
    // The camera's travel, and each thing's own (`way` on it), as the camera sees them: across, up and away.
    const seen = meshes.map((m) => {
      if (m.blur === false || m.blur === 0) return null;
      const k = amount * (typeof m.blur === "number" ? m.blur : 1), o = m.way || NONE, x = (way[0] - o[0]) * k, y = (way[1] - o[1]) * k, z = (way[2] - o[2]) * k;
      return [x * rt[0] + y * rt[1] + z * rt[2], x * up[0] + y * up[1] + z * up[2], x * fw[0] + y * fw[1] + z * fw[2]];
    });
    // The line straight ahead, for `sides`: through what the camera looks at, along the way it goes.
    const { share, sides } = blur, l = Math.hypot(way[0], way[1], way[2]), at = pic.look, p = [0, 0, 0];
    const ax = l ? way[0] / l : 0, ay = l ? way[1] / l : 0, az = l ? way[2] / l : 0, wide = sides ? Math.max(1e-9, sides[1] - sides[0]) : 1;
    let some = false;
    // 1. How far each character's spot runs over the screen while the shutter is open, and which way.
    for (let y = 0, i = 0; y < H; y++) {
      const v = (H / 2 - y - 0.5) * aspect / f;
      for (let x = 0; x < W; x++, i++) {
        long[i] = own[i] = lock[i] = 0;
        if (mid[i] < 0) continue;
        const m = seen[mid[i]];
        if (!m) { lock[i] = 1; continue; }
        const z = depth[i], u = (x + 0.5 - W / 2) / f, k = f / z;
        let dx = k * (m[0] - u * m[2]), dy = -k / aspect * (m[1] - v * m[2]);
        if (dx > -1.5 && dx < 1.5 && dy > -1.5 && dy < 1.5) continue;
        if (share || sides) {
          p[0] = pos[0] + z * (fw[0] + rt[0] * u + up[0] * v); p[1] = pos[1] + z * (fw[1] + rt[1] * u + up[1] * v); p[2] = pos[2] + z * (fw[2] + rt[2] * u + up[2] * v);
          let part = 1;
          if (sides) {
            const qx = p[0] - at[0], qy = p[1] - at[1], qz = p[2] - at[2], a = qx * ax + qy * ay + qz * az;
            part = (Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - a * a)) - sides[0]) / wide;
          }
          if (share) part = Math.min(1, part) * share(p, x, y);
          if (!(part > 0)) continue;
          if (part < 1) { dx *= part; dy *= part; }
        }
        const ox = Math.abs(dx), oy = Math.abs(dy), flat = ox > oy, far = Math.min(most, Math.round(flat ? ox : oy));
        if (far < 2) continue;
        long[i] = own[i] = far; across[i] = flat ? 1 : 0; slope[i] = Math.round((flat ? dy / dx : dx / dy) * SLOPES);
        some = true;
      }
    }
    if (!some) return false;
    // 2. A near thing smears out over what lies behind it, and what lies behind has to know.
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const far = own[i];
      if (!far) continue;
      const half = far >> 1, s = slope[i], flat = across[i];
      for (let side = -1; side < 2; side += 2) for (let k = 1; k <= half; k++) {
        const j = step(x, y, k * side, s, flat, W, H);
        if (j < 0 || lock[j] || (mid[j] >= 0 && !(depth[j] > depth[i] * 1.03))) break;
        if (long[j] < far) { long[j] = far; slope[j] = s; across[j] = flat; }
      }
    }
    // 3. All that ran through each character: what is nearer than its own spot as far as that ran, what is farther as
    //    far as its own did.
    const { lit, alb, grain, mark, shine } = pic;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const far = long[i];
      if (!far) continue;
      const s = slope[i], flat = across[i], z = mid[i] < 0 ? Infinity : depth[i], from = -(far >> 1), mine = own[i] / 2;
      let r = 0, g = 0, b = 0, ar = 0, ag = 0, ab = 0, gr = 0, lines = 0, ran = 0, none = 0, shone = 0, first = Infinity, whose = mid[i];
      for (let k = from; k < from + far; k++) {
        const j = k ? step(x, y, k, s, flat, W, H) : i;
        if (j < 0 || lock[j]) continue;
        const reach = k < 0 ? -k : k;
        if (mid[j] < 0) { if (reach <= mine || z === Infinity) none++; continue; }
        if (!(reach <= own[j] / 2 || (depth[j] >= z * 0.97 && reach <= mine) || !k)) continue;
        const c = alb[j], w = shine[j] ? 3 : 1;
        r += lit[j * 3] * w; g += lit[j * 3 + 1] * w; b += lit[j * 3 + 2] * w; ar += ((c >> 16) & 255) * w; ag += ((c >> 8) & 255) * w; ab += (c & 255) * w;
        gr += grain[j]; ran += w; if (mark[j]) lines++; if (shine[j]) shone++;
        if (mid[i] < 0 && depth[j] < first) { first = depth[j]; whose = mid[j]; }
      }
      if (!ran) { long[i] = 0; continue; }
      const all = ran - shone * 2;
      light[i * 3] = r / ran; light[i * 3 + 1] = g / ran; light[i * 3 + 2] = b / ran;
      tint[i] = (Math.round(ar / ran) << 16) | (Math.round(ag / ran) << 8) | Math.round(ab / ran);
      // (An average of grain is hardly any grain: some of what was lost is put back, and it lies in streaks.)
      rough[i] = Math.max(0, Math.min(1, 0.5 + (gr / all - 0.5) * Math.sqrt(all) * blur.grit));
      line[i] = lines * 2 > all ? 1 : 0;         // (an edge that lies along the way is an edge still)
      who[i] = none > all * 3 ? -1 : whose;        // (hardly anything ran through it: left bare)
      blur.count++;
    }
    for (let i = 0; i < n; i++) if (long[i]) { lit[i * 3] = light[i * 3]; lit[i * 3 + 1] = light[i * 3 + 1]; lit[i * 3 + 2] = light[i * 3 + 2]; alb[i] = tint[i]; grain[i] = rough[i]; }
    pic.long = long; pic.line = line; pic.who = who;
    // Which stroke lies along a smear, and the ramp it is drawn in (null: the thing's own).
    pic.stroke = (i) => { const s = slope[i] / SLOPES; return across[i] ? edgeGlyph(1, s, aspect) : edgeGlyph(s, 1, aspect); };
    // (Strokes come in a lane at a time, more of them the longer the smear, so there is no rim where they begin, and
    // between them the thing still shows what it's made of.)
    pic.ramp = (i) => {
      const over = long[i] - blur.streaks;
      if (!blur.streaks || over < 0) return null;
      const x = i % W, y = (i - x) / W, lane = across[i] ? y - Math.floor(slope[i] * x / SLOPES) : x - Math.floor(slope[i] * y / SLOPES);
      return ((Math.imul(lane, 0x9e3779b1) >>> 16) & 7) < Math.min(6, 3 + over) ? STREAKS[pic.stroke(i)] : null;
    };
    return true;
  }
}
const NONE = [0, 0, 0];
// The character `k` further along a streak through (x, y): -1 off the picture. A streak is the same steps wherever on it
// one starts, so all of its characters see the same ones.
function step(x, y, k, s, flat, W, H) {
  if (flat) { y += Math.floor(s * (x + k) / SLOPES) - Math.floor(s * x / SLOPES); x += k; }
  else { x += Math.floor(s * (y + k) / SLOPES) - Math.floor(s * y / SLOPES); y += k; }
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
}
