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
// (Each sweep overshoots by half.)
const OVER = 1.5;
let U = new Float32Array(0), D = new Int32Array(0);
// Colours already lit, for all pictures together: what colour, in what light, in which call, and what came of it. (A picture has some thirty colours and a thousand characters.)
const KNOWN = 1024, inkOf = new Uint32Array(KNOWN), lightOf = new Uint32Array(KNOWN), callOf = new Uint32Array(KNOWN), mixOf = new Uint16Array(KNOWN), litOf = new Uint32Array(KNOWN);
let call = 0;
const lum = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11, some = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/**
 * How round a picture is, from its outline. picture: a grid, or { cols, rows, ch, fg, bg, filled? }.
 *   filled   one number a character, not 0 where the thing is. Left out: picture.filled, or else whatever has ink or a colour behind it.
 *   flat     the one ground colour of a grid: a blank on it is no part of the thing
 *   rim      how far in from its outline it bends, in columns. 0: all the way, a ball. 4: the middle of a wide thing (a wall, a van) is flat
 *   aspect   how much higher than wide a character is
 *   sweeps   how often the skin is gone over (16)
 */
export function createRelief(picture, { filled = null, flat = -1, rim = 0, aspect = 2, sweeps = 16 } = {}) {
  const { cols, rows } = picture, n = cols * rows, normals = new Int8Array(n * 3), high = new Float32Array(n), own = new Uint8Array(n);
  // Whose the characters are that count, and where each has its place in the skin, which has an edge of nothing round it.
  const mine = new Int32Array(n), at = new Int32Array(n); let count = 0; for (let i = 0; i < n; i++) at[i] = i + cols + 3 + 2 * Math.floor(i / cols);
  /** @type {any} */
  const out = { n, fg: new Uint32Array(n), bg: new Uint32Array(n) };
  for (const k in picture) if (!(k in out) && typeof picture[k] !== "function") out[k] = picture[k];     // (a grid's own functions write into the grid, not in here)
  let key = "", known = null, held = null, chose = null, src = picture;

  // The skin: at rest it bends the same everywhere (its bends across and down add up to 4), and is 0 along the outline. For a circle that is
  // u = r^2 - d^2, and the root of it a ball. And r^2 - d^2 is how far it is to the outline on one side times how far on the other, across as well as
  // down: so a ball is there at the first look, and a long wall too (twice the shorter way). What is left for the sweeps is where an ear meets a head.
  function blow() {
    const W = cols + 2, size = W * (rows + 2), hold = src.filled || null, mask = filled || hold;
    if (U.length < size) { U = new Float32Array(size); D = new Int32Array(size); } else U.fill(0, 0, size);
    count = 0;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
      const c = src.ch[i], is = mask ? !!mask[i] : (src.bg[i] <= 0xffffff && src.bg[i] !== flat) || (c !== 32 && c !== 0 && c !== 0x2800);
      own[i] = is ? 1 : 0; if (is) mine[count++] = i; else { high[i] = 0; normals[i * 3] = normals[i * 3 + 1] = 0; normals[i * 3 + 2] = 127; }
    }
    if (!count) return;
    const down = 1 / (aspect * aspect), stiff = rim > 0 ? 1 / (rim * rim) : 0, k = 1 / (2 + 2 * down + stiff), tall = aspect * aspect;
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { if (!own[y * cols + x]) continue; const from = y; while (y < rows && own[y * cols + x]) y++; for (let q = from; q < y; q++) D[q * cols + x] = (q - from + 1) * (y - q); }
    for (let n = 0; n < count;) { const from = n; do n++; while (n < count && mine[n] === mine[n - 1] + 1 && mine[n] % cols); for (let q = from; q < n; q++) { const i = mine[q], A = (q - from + 1) * (n - q), B = D[i] * tall, u = 2 * A * B / (A + B); U[at[i]] = stiff ? 1 / (1 / u + stiff / 4) : u; } }
    for (let t = 0; t < sweeps; t++) for (let n = 0; n < count; n++) { const i = mine[n], j = at[i]; U[j] += OVER * ((U[j - 1] + U[j + 1] + (U[j - W] + U[j + W]) * down + 4) * k - U[j]); }
    for (let n = 0; n < count; n++) {
      // (The slope of a root, times the root: at the outline it is that of the thing and not of the cliff beside it.)
      const i = mine[n], j = at[i], u = U[j] > 0.01 ? U[j] : 0.01, nx = (U[j - 1] - U[j + 1]) * 0.25, ny = (U[j + W] - U[j - W]) * 0.25 / aspect, nz = Math.sqrt(u), l = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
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
    light({ sun = NOON, ambient = SKY, lamps = null, steps = 3, wrap = 0.35, strength = 1, hue = 1, tones = null, keep = null, pick = null, stamp = 0, to = null } = {}) {
      const made = to || out, a = tint(ambient), S = sun ? toward(sun.dir) : null, col = sun ? tint(sun.col) : WHITE, power = sun && sun.power !== undefined ? sun.power : 1;
      if (to && to.fg.length !== n) { warn("to", `light writes into a grid of the picture's size, ${cols} x ${rows}: left as it was`); return to; }
      let name = `${S} ${col} ${power} ${a} ${steps} ${wrap} ${strength} ${hue} ${stamp} ${tones && (tones.some((t) => t && t.to !== undefined) ? JSON.stringify(tones) : tones.join("|"))}`;
      const near = [];
      if (lamps) for (const q of lamps) {
        const c = tint(q.color), p = q.power === undefined ? 1 : q.power, T = q.dir ? toward(q.dir) : null, r = q.radius === undefined ? 20 : q.radius, h = q.h === undefined ? 6 : q.h;
        if (q.dir ? !T : !(r > 0 && Number.isFinite(q.x + q.y + h + p))) { if (!q.dir) warn("lamp", "a lamp has a dir, or numbers for x, y, h (rows towards us), radius and power: that lamp is left out"); continue; }
        near.push({ T, x: q.x, y: q.y, h, r, c: [c[0] * p, c[1] * p, c[2] * p], own: c[2] > c[1] * 1.15 || (c[2] > c[0] && c[1] > c[0]) ? 1 : 0 }); name += ` ${T || [q.x, q.y, h, r]} ${c} ${p}`;
      }
      if (name === key && made === known && keep === held && pick === chose) return made;
      key = name; known = made; held = keep; chose = pick;
      const { fg, bg } = src, soft = wrap > 0 ? wrap : 0, open = 1 / (1 + soft), last = tones ? tones.length - 1 : 0, leaves = (t) => (typeof t === "number" && t <= 4 ? [t, t, t] : tint(t)), shades = tones && tones.map((t) => leaves(t && t.to !== undefined ? t.of : t));
      // A tone may mix what it leaves toward a colour: { to, much, of }. What is mixed in where: between two tones, a part of each.
      const mixes = tones && tones.some((t) => t && t.to !== undefined) ? tones.map((t) => (t && t.to !== undefined ? { to: tint(t.to), much: some(t.much ?? 0.5) } : null)) : null, blends = mixes ? [null] : null;
      const mixAt = (tone) => { const at = Math.round(tone * last * 32); return 1 + at; };
      if (mixes) for (let n = 0; n <= last * 32; n++) { const k = Math.min(last, Math.floor(n / 32)), m = n / 32 - k, p = mixes[k], q = mixes[Math.min(last, k + 1)], a = p ? p.much * (1 - m) : 0, b = q ? q.much * m : 0, w = a + b; blends.push(w > 0 ? [0, 1, 2].map((j) => ((p ? p.to[j] * a : 0) + (q ? q.to[j] * b : 0)) / w * 255).concat(w) : null); }
      const by = tones && steps > 0 ? last : steps, lift = 1 - strength;
      // How much of a light a side gets: all of it where it looks into the light, none on the far side. (wrap: how far round it reaches.)
      const whole = by > 0, share = (d, z, most) => { if (lift) d = d * strength + z * lift; d = (d + soft) * open; d = (d <= 0 ? 0 : d >= 1 ? 1 : d) * most; return whole ? ((d * by + 0.5) | 0) / by : d; };
      // What the sun and the sky, or the game's own tones, give for a share of 0 to 1; in steps that is a handful, known beforehand.
      const R = [0, 0, 0], sunny = (tone) => {
        if (shades) { const t = tone * last, k = Math.min(last, Math.floor(t)), p = shades[k], q = shades[Math.min(last, k + 1)], m = t - k; for (let j = 0; j < 3; j++) R[j] = p[j] + (q[j] - p[j]) * m; }
        else for (let j = 0; j < 3; j++) R[j] = a[j] + col[j] * tone * power;
        return R;
      };
      const steady = by > 0 && by < 64, few = steady && !near.length, table = [], base = [], full = lum(...sunny(1)), rich = shades ? 0 : 0.5;
      // (In steps of a thirty-second, as fried-light's paint: a slow sun doesn't change every character at every picture. Three in one number.)
      const code = (r, g, b) => Math.min(1023, Math.round(r * 32)) | Math.min(1023, Math.round(g * 32)) << 10 | Math.min(1023, Math.round(b * 32)) << 20;
      if (steady) for (let k = 0; k <= by; k++) { sunny(S ? k / by : 0); base.push(R[0], R[1], R[2]); table.push(code(R[0], R[1], R[2])); }
      const light = [0, 0, 0];
      call = (call + 1) >>> 0 || 1;
      if (to) made.ch.set(src.ch);
      made.fg.set(fg); made.bg.set(bg);
      if (few && !pick) {
        // The usual case by itself, as it is the one that has to be quick: a sun in steps, and nobody asked.
        const k = S ? open * by : 0, kx = k ? k * strength * S[0] / 127 : 0, ky = k ? k * strength * S[1] / 127 : 0, kz = k ? k * strength * S[2] / 127 : 0, k0 = k ? k * (lift * S[2] + soft) + 0.5 : 0;
        let f0 = -1, b0 = -1, t0 = -1, f1 = 0, b1 = 0;
        for (let m = 0, lf = made.fg, lb = made.bg; m < count; m++) {
          const i = mine[m], j = i * 3; if (keep && keep[i]) continue;
          let t = (normals[j] * kx + normals[j + 1] * ky + normals[j + 2] * kz + k0) | 0; if (t < 0) t = 0; else if (t > by) t = by;
          const f = fg[i], b = bg[i], L = table[t], M = mixes ? mixAt(t / by) : 0;
          // (Its neighbour is often of the same colours.)
          if (t !== t0) { f0 = b0 = -1; t0 = t; }
          if (f !== f0) { f0 = f; f1 = f > 0xffffff ? f : shade(f, L, M); } if (b !== b0) { b0 = b; b1 = b > 0xffffff ? b : shade(b, L, M); }
          lf[i] = f1; lb[i] = b1;
        }
        return made;
      }
      for (let m = 0; m < count; m++) {
        const i = mine[m]; if (keep && keep[i]) continue;
        const nx = normals[i * 3] / 127, ny = normals[i * 3 + 1] / 127, nz = normals[i * 3 + 2] / 127, tone = S ? share(nx * S[0] + ny * S[1] + nz * S[2], S[2], 1) : 0; let L;
        if (few) L = table[(tone * by + 0.5) | 0];
        else {
          // (A blue lamp may make things blue, and a purple one purple, where it falls; the sky and the sun may not.)
          let r, g, b, free = 0; if (steady) { const k = ((tone * by + 0.5) | 0) * 3; r = base[k]; g = base[k + 1]; b = base[k + 2]; } else { sunny(tone); r = R[0]; g = R[1]; b = R[2]; }
          if (near.length) {
            const x = i % cols, y = (i - x) / cols;
            for (let k = 0; k < near.length; k++) {
              const q = near[k]; let s;
              if (q.T) s = share(nx * q.T[0] + ny * q.T[1] + nz * q.T[2], q.T[2], 1);
              else { const dx = (q.x - x - 0.5) / aspect, dy = y + 0.5 - q.y, d = dx * dx + dy * dy, w = d / (q.r * q.r); if (w >= 1) continue; const dz = q.h - high[i], l = 1 / (Math.sqrt(d + dz * dz) || 1); s = share((nx * dx + ny * dy + nz * dz) * l, dz * l, (1 - w) * (1 - w) * 1.25); }
              if (s > 0) free |= q.own; r += q.c[0] * s; g += q.c[1] * s; b += q.c[2] * s;
            }
          }
          L = code(r, g, b) | free << 30;
        }
        const f = fg[i], b = bg[i], M = mixes ? mixAt(tone) : 0;
        if (f <= 0xffffff) made.fg[i] = pick ? ask(f, L, tone, i, true, M) : shade(f, L, M);
        if (b <= 0xffffff) made.bg[i] = pick ? ask(b, L, tone, i, false, M) : shade(b, L, M);
      }
      return made;

      function ask(c, L, tone, i, ink, M) { light[0] = (L & 1023) / 32; light[1] = (L >> 10 & 1023) / 32; light[2] = (L >>> 20 & 1023) / 32; return pick(c, light, tone, shade(c, L, M), i, ink); }
      function shade(c, L, M) {
        const k = (Math.imul(c ^ Math.imul(L + M, 0x2c1b3c6d), 0x5bd1e995) >>> 22);
        if (callOf[k] === call && inkOf[k] === c && lightOf[k] === L >>> 0 && mixOf[k] === M) return litOf[k];
        callOf[k] = call; inkOf[k] = c; lightOf[k] = L; mixOf[k] = M; let w = litColor(c, (L & 1023) / 32, (L >> 10 & 1023) / 32, (L >>> 20 & 1023) / 32, full, L & 0x40000000 ? 0 : hue, rich);
        const t = M ? blends[M] : null; if (t) { const k = t[3], j = 1 - k; w = ((w >> 16 & 255) * j + t[0] * k) << 16 | ((w >> 8 & 255) * j + t[1] * k) << 8 | ((w & 255) * j + t[2] * k); }
        return (litOf[k] = w);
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
/**
 * A colour in a light. Plain multiplying has three faults on a figure, half of which is in the shade of a blue sky: cream goes slate, what is warm goes olive
 * or grey, and a red sun over a blue sky makes both lilac. hue (0 to 1) is how far that is put right: what is warm keeps its warmth, what is pale stays paler
 * in the shade, every colour stays as strong there, a night sky makes a green thing dark and not blue, and no colour gets more purple than it was painted. full: how bright it is where the sun falls.
 */
function litColor(c, r, g, b, full, hue, rich) {
  const R = c >> 16 & 255, G = c >> 8 & 255, B = c & 255;
  if (hue > 0) {
    const m = lum(r, g, b), warm = some((R - B + 16) / 32) * hue, pale = some((Math.min(R, G, B) - 152) / 24) * warm, dark = full > 0 ? 1 - some(m / full) : 0;
    if (warm > 0 && m > 0) {
      const to = m + (full * (1 - dark * 0.5) - m) * (dark > 0 ? pale : 0), up = to / m, cool = some((b / (r || 1e-3) - 0.8) / 0.3) * warm, day = some(full / 1.1);      // (By night warm is not yellow, only not blue.)
      r = r * up + (to * (1 + day * 0.05) - r * up) * cool; g = g * up + (to - g * up) * cool; b = b * up + (to * (1 - day * day * 0.13) - b * up) * cool;
    }
    let x = R * r, y = G * g, z = B * b;
    const more = dark * rich * hue * (1 - pale); if (more > 0) { const l = lum(x, y, z); x += (x - l) * more; y += (y - l) * more; z += (z - l) * more; if (x < 0) x = 0; if (y < 0) y = 0; if (z < 0) z = 0; }
    // How much red and how much blue may stand over its green: as much as it was painted with. Where both do, the one it wasn't painted with gives way.
    const red = y * Math.max(1, R / (G || 1)), blue = y * Math.max(1, B / (G || 1)); if (z > blue) z = blue + (z - blue) * (1 - hue * 0.7);
    if (x > y && z > y) { const px = Math.min(x - red, (z - y) * (B > R ? 4 : 1)), pz = Math.min(z - blue, (x - y) * (R > B ? 4 : 1)); if (px > 0) x -= px * hue; if (pz > 0) z -= pz * hue; }
    return full255(x) << 16 | full255(y) << 8 | full255(z);
  }
  return full255(R * r) << 16 | full255(G * g) << 8 | full255(B * b);
}
const full255 = (v) => (v > 255 ? 255 : v);
