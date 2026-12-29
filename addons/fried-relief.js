// fried-relief.js -- optional addon: a flat picture made round, for a scene seen from the side.
//
// fried-light looks down on a sheet of heights: a desk, a map. A figure seen from the side has no heights, only an outline. This
// blows the outline up, as soap does in a hoop: a circle becomes a ball, an ear a small one beside it, and every character knows
// which way it faces. Then a light falls on it: a sun, which has a direction and no place, and lamps, which have both.
//
//   const round = createRelief(picture);                        // once for each picture (a figure that tumbles: one for each turn)
//   const lit = round.light({ ...sceneLight(hour, { front: true }), steps: 3 });   // each frame; the same light again costs nothing
//
// It imports nothing and needs none of fried-light's sheets: eight bytes a character, kept with the picture, and its lit colours.
// Directions, as fried-mesh has them: x to the right, y up, z towards us; a light's `dir` is the way it goes, not the way to it.
// Places (x, y of a lamp) are characters of the picture, y down, as everywhere on a grid. Plain data, runs in Node.

const said = new Set();
function warn(kind, what) { if (said.has(kind)) return; said.add(kind); console.warn("fried-relief: " + what); }
const WHITE = [1, 1, 1];
function tint(c) {
  if (c === undefined || c === null) return WHITE;
  if (typeof c === "number") return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
  if (c.length >= 3 && Number.isFinite(c[0] + c[1] + c[2])) return c;
  warn("color", `a light's colour is [r, g, b] (1 is full) or 0xRRGGBB, not ${JSON.stringify(c)}: taken as white`);
  return WHITE;
}
// Toward a light: the other way than it goes, one long. (null: it goes nowhere.)
function toward(dir) { const l = dir && Math.hypot(dir[0], dir[1], dir[2]); if (l > 0 && l < Infinity) return [-dir[0] / l, -dir[1] / l, -dir[2] / l]; warn("dir", "a light's dir is [x, y, z], the way it goes, and not nothing: that light is left out"); return null; }
// Noon, from the upper left and from our side, for who gives no sun.
const NOON = { dir: [0.5, -0.65, -0.57], col: [0.5, 0.47, 0.4], power: Math.SQRT2 }, SKY = [0.5, 0.53, 0.6];
// The skin while it is being worked out, for all pictures together.
let U = new Float32Array(0);

/**
 * How round a picture is, from its outline. picture: a grid, or { cols, rows, ch, fg, bg, filled? }.
 *   filled   one number a character, not 0 where the thing is. Left out: picture.filled, or else whatever has ink or a colour behind it.
 *   flat     the one ground colour of a grid: a blank on it is no part of the thing
 *   rim      how far in from its outline it bends, in columns. 0: all the way, a ball. 4: the middle of a wide thing (a wall, a van) is flat
 *   aspect   how much higher than wide a character is
 *   sweeps   how often the skin is gone over; left out, as often as its size asks for
 */
export function createRelief(picture, { filled = null, flat = -1, rim = 0, aspect = 2, sweeps = 0 } = {}) {
  const { cols, rows } = picture, n = cols * rows, normals = new Int8Array(n * 3), high = new Float32Array(n), own = new Uint8Array(n);
  /** @type {any} */
  const out = { n, fg: new Uint32Array(n), bg: new Uint32Array(n) };
  for (const k in picture) if (!(k in out) && typeof picture[k] !== "function") out[k] = picture[k];     // (a grid's own functions write into the grid, not in here)
  let key = "", known = null, held = null, chose = null, src = picture;

  // The skin: at rest it bends the same everywhere (its bends across and down add up to 4), and is 0 along the outline. For a circle that is
  // u = r^2 - d^2, and the root of it a ball. Each sweep goes over the characters once and overshoots by as much as its size asks for.
  function blow() {
    const W = cols + 2, size = W * (rows + 2), hold = src.filled || null, mask = filled || hold;
    if (U.length < size) U = new Float32Array(size); else U.fill(0, 0, size);
    let x0 = cols, x1 = -1, y0 = rows, y1 = -1;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      const c = src.ch[i], is = mask ? !!mask[i] : (src.bg[i] <= 0xffffff && src.bg[i] !== flat) || (c !== 32 && c !== 0 && c !== 0x2800);
      own[i] = is ? 1 : 0; if (is) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } else { high[i] = 0; normals[i * 3] = normals[i * 3 + 1] = 0; normals[i * 3 + 2] = 127; }
    }
    if (x1 < 0) return;
    const down = 1 / (aspect * aspect), stiff = rim > 0 ? 1 / (rim * rim) : 0, k = 1 / (2 + 2 * down + stiff);
    const slow = (2 * Math.cos(Math.PI / (x1 - x0 + 2)) + 2 * down * Math.cos(Math.PI / (y1 - y0 + 2))) * k, over = 2 / (1 + Math.sqrt(Math.max(0, 1 - slow * slow)));
    const times = sweeps > 0 ? sweeps : Math.min(90, Math.max(4, Math.ceil(5 / -Math.log(Math.max(0.01, over - 1))) + 3));
    for (let t = 0; t < times; t++) for (let y = y0; y <= y1; y++) for (let x = x0, i = y * cols + x0, j = (y + 1) * W + x0 + 1; x <= x1; x++, i++, j++) if (own[i]) U[j] += over * ((U[j - 1] + U[j + 1] + (U[j - W] + U[j + W]) * down + 4) * k - U[j]);
    for (let y = y0; y <= y1; y++) for (let x = x0, i = y * cols + x0, j = (y + 1) * W + x0 + 1; x <= x1; x++, i++, j++) {
      if (!own[i]) continue;
      // (The slope of a root, times the root: at the outline it is that of the thing and not of the cliff beside it.)
      const u = U[j] > 0.01 ? U[j] : 0.01, nx = (U[j - 1] - U[j + 1]) * 0.25, ny = (U[j + W] - U[j - W]) * 0.25 / aspect, nz = Math.sqrt(u), l = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      normals[i * 3] = Math.round(nx * l); normals[i * 3 + 1] = Math.round(ny * l); normals[i * 3 + 2] = Math.round(nz * l); high[i] = nz / aspect;
    }
  }
  blow();

  const R = {
    cols, rows, n, normals, high, own,
    /** The picture has changed: its outline is read again. Another one of the same size may take its place. */
    update(next = src) {
      if (next.cols !== cols || next.rows !== rows) { warn("size", `update takes a picture of the same size, ${cols} x ${rows}, not ${next.cols} x ${next.rows}: left as it was`); return R; }
      src = next; if (next.ch) out.ch = next.ch; key = ""; blow(); return R;
    },
    /** The picture in a light, as { cols, rows, ch, fg, bg, ... }: written over by the next light(), and kept while nothing in it is another. */
    light({ sun = NOON, ambient = SKY, lamps = null, steps = 3, wrap = 0.35, strength = 1, tones = null, keep = null, pick = null, stamp = 0, to = null } = {}) {
      const made = to || out, a = tint(ambient), S = sun ? toward(sun.dir) : null, col = sun ? tint(sun.col) : WHITE, power = sun && sun.power !== undefined ? sun.power : 1;
      if (to && to.fg.length !== n) { warn("to", `light writes into a grid of the picture's size, ${cols} x ${rows}: left as it was`); return to; }
      let name = `${S} ${col} ${power} ${a} ${steps} ${wrap} ${strength} ${stamp} ${tones && tones.join("|")}`;
      const near = [];
      if (lamps) for (const q of lamps) {
        const c = tint(q.color), p = q.power === undefined ? 1 : q.power, T = q.dir ? toward(q.dir) : null, r = q.radius === undefined ? 20 : q.radius, h = q.h === undefined ? 6 : q.h;
        if (q.dir ? !T : !(r > 0 && Number.isFinite(q.x + q.y + h + p))) { if (!q.dir) warn("lamp", "a lamp has a dir, or numbers for x, y, h (rows towards us), radius and power: that lamp is left out"); continue; }
        near.push({ T, x: q.x, y: q.y, h, r, c: [c[0] * p, c[1] * p, c[2] * p] }); name += ` ${T || [q.x, q.y, h, r]} ${c} ${p}`;
      }
      if (name === key && made === known && keep === held && pick === chose) return made;
      key = name; known = made; held = keep; chose = pick;
      const { fg, bg } = src, open = 1 / (1 + (wrap > 0 ? wrap : 0)), soft = wrap > 0 ? wrap : 0, last = tones ? tones.length - 1 : 0, shades = tones && tones.map((t) => (typeof t === "number" && t <= 4 ? [t, t, t] : tint(t))), memo = pick ? new Map() : null;
      const by = tones && steps > 0 ? last : steps, lift = 1 - strength;
      if (to) { to.ch.set(src.ch); }
      for (let i = 0, y = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
        const f = fg[i], b = bg[i];
        if (!own[i] || (keep && keep[i])) { made.fg[i] = f; made.bg[i] = b; continue; }
        const nx = normals[i * 3] / 127, ny = normals[i * 3 + 1] / 127, nz = normals[i * 3 + 2] / 127;
        // How much of a light a side gets: all of it where it looks into the light, none on the far side. (wrap: how far round it reaches.)
        const share = (tx, ty, tz, most) => { let s = nx * tx + ny * ty + nz * tz; if (lift) s = s * strength + tz * lift; s = (s + soft) * open; s = (s <= 0 ? 0 : s >= 1 ? 1 : s) * most; return by > 0 ? Math.round(s * by) / by : s; };
        let r = a[0], g = a[1], v = a[2], tone = 0;
        if (S) tone = share(S[0], S[1], S[2], 1);
        if (shades) { const t = tone * last, k = Math.min(last, Math.floor(t)), p = shades[k], q = shades[Math.min(last, k + 1)], m = t - k; r = p[0] + (q[0] - p[0]) * m; g = p[1] + (q[1] - p[1]) * m; v = p[2] + (q[2] - p[2]) * m; }
        else { const s = tone * power; r += col[0] * s; g += col[1] * s; v += col[2] * s; }
        for (const q of near) {
          let s;
          if (q.T) s = share(q.T[0], q.T[1], q.T[2], 1);
          else { const dx = (q.x - x - 0.5) / aspect, dy = y + 0.5 - q.y, d = dx * dx + dy * dy, w = d / (q.r * q.r); if (w >= 1) continue; const dz = q.h - high[i], l = 1 / (Math.sqrt(d + dz * dz) || 1); s = share(dx * l, dy * l, dz * l, (1 - w) * (1 - w) * 1.25); }
          r += q.c[0] * s; g += q.c[1] * s; v += q.c[2] * s;
        }
        // (In steps of a thirty-second, as fried-light's paint: a slow sun doesn't change every character at every picture.)
        r = Math.round(r * 32) / 32; g = Math.round(g * 32) / 32; v = Math.round(v * 32) / 32;
        made.fg[i] = f > 0xffffff ? f : shade(f, r, g, v, tone); made.bg[i] = b > 0xffffff ? b : shade(b, r, g, v, tone);
      }
      return made;

      function shade(c, r, g, v, tone) {
        if (!memo) return times(c, r, g, v);
        const at = `${c} ${r} ${g} ${v} ${tone}`; let w = memo.get(at);
        if (w === undefined) memo.set(at, w = pick(c, [r, g, v], tone, times(c, r, g, v)));
        return w;
      }
    },
    /** Puts it into a sheet of fried-light with its left top corner at (x, y): heights, and normals that know their outline. Then L.point(lamp), not L.normals(). */
    into(L, x = 0, y = 0) {
      x = Math.round(x); y = Math.round(y);
      for (let v = 0, i = 0; v < rows; v++) for (let u = 0; u < cols; u++, i++) {
        const p = x + u, q = y + v; if (!own[i] || p < 0 || q < 0 || p >= L.cols || q >= L.rows) continue;
        const j = q * L.cols + p; L.height[j] = high[i]; L.nx[j] = normals[i * 3] / 127; L.ny[j] = -normals[i * 3 + 1] / 127; L.nz[j] = normals[i * 3 + 2] / 127;
      }
      return L;
    },
  };
  return R;
}
function times(c, r, g, b) { const x = (c >> 16 & 255) * r, y = (c >> 8 & 255) * g, z = (c & 255) * b; return (x > 255 ? 255 : x) << 16 | (y > 255 ? 255 : y) << 8 | (z > 255 ? 255 : z); }
