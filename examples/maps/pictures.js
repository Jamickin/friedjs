// Sets of pictures made in code: what a downloaded set holds, one picture each for the colour, the way each spot faces, how rough it is and the
// light on it. Every one is worked out from how high each spot stands, and runs on without a seam where it repeats.

// Numbers that look random, the same each time and the same again after `n` of them.
const hash = (x, y, s = 0) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const wrap = (v, n) => ((v % n) + n) % n, smooth = (t) => t * t * (3 - 2 * t), clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), mix = (a, b, t) => a + (b - a) * t;
/** Soft noise, 0 to 1, `n` lumps across and `m` up the picture. */
function noise(u, v, n, m = n, s = 0) { const x = u * n, y = v * m, a = Math.floor(x), b = Math.floor(y), p = smooth(x - a), q = smooth(y - b), at = (i, j) => hash(wrap(a + i, n), wrap(b + j, m), s); return mix(mix(at(0, 0), at(1, 0), p), mix(at(0, 1), at(1, 1), p), q); }
const grain = (u, v, n, s = 0) => noise(u, v, n, n, s) * 0.55 + noise(u, v, n * 2, n * 2, s + 1) * 0.3 + noise(u, v, n * 4, n * 4, s + 2) * 0.15;

/** A set from `at(u, v)`, which says of a spot how high it stands, its colour [r, g, b], how rough it is (0 to 1) and, if it has any, the light on it. deep: how much of the picture's width its height is. */
export function make(at, { size = 256, deep = 0.02 } = {}) {
  const pic = () => ({ width: size, height: size, data: new Uint8ClampedArray(size * size * 4).fill(255) }), color = pic(), normal = pic(), rough = pic(), light = pic(), high = new Float32Array(size * size); let lit = false;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const p = at((x + 0.5) / size, 1 - (y + 0.5) / size), o = i * 4; high[i] = p.high; for (let k = 0; k < 3; k++) { color.data[o + k] = p.color[k]; rough.data[o + k] = p.rough * 255; light.data[o + k] = p.light ? p.light[k] : 0; } if (p.light) lit = true;
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const h = (a, b) => high[wrap(y + b, size) * size + wrap(x + a, size)], dx = (h(1, 0) - h(-1, 0)) / 2 * deep * size, dy = (h(0, -1) - h(0, 1)) / 2 * deep * size, l = Math.hypot(dx, dy, 1), o = i * 4;
    normal.data[o] = (-dx / l + 1) * 127.5; normal.data[o + 1] = (-dy / l + 1) * 127.5; normal.data[o + 2] = (1 / l + 1) * 127.5;
  }
  return { color, normal, rough, ...(lit ? { light } : {}) };
}

/** Bricks in rows, each a little unlike the next, with mortar set back between them. */
export const bricks = ({ across = 4, rows = 8, color = [178, 84, 58], mortar = [150, 140, 126], size = 256 } = {}) => make((u, v) => {
  const row = Math.floor(v * rows), x = u * across + (row % 2) / 2, col = wrap(Math.floor(x), across), a = x - Math.floor(x), b = v * rows - row, gap = 0.09, side = Math.min(a, 1 - a) * (rows / across), end = Math.min(b, 1 - b), rim = clamp((Math.min(side, end) - gap / 2) / 0.12), n = grain(u, v, 16, row), own = hash(col, row, 5);
  const on = rim > 0, high = on ? 0.55 + smooth(rim) * 0.35 + n * 0.25 + own * 0.12 : n * 0.2, k = 0.62 + own * 0.6 + (n - 0.5) * 0.5;
  return { high, color: on ? color.map((c) => c * k) : mortar.map((c) => c * (0.6 + n * 0.5)), rough: on ? 0.75 + n * 0.25 : 1 };
}, { deep: 0.035, size });

/** Round stones set in earth: each spot belongs to the stone whose middle is nearest. */
export const cobbles = ({ across = 5, color = [128, 126, 134], size = 256 } = {}) => make((u, v) => {
  const x = u * across, y = v * across, a = Math.floor(x), b = Math.floor(y); let one = 9, two = 9, own = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = wrap(a + i, across), q = wrap(b + j, across), d = Math.hypot(a + i + 0.25 + hash(p, q, 1) * 0.5 - x, b + j + 0.25 + hash(p, q, 2) * 0.5 - y); if (d < one) { two = one; one = d; own = hash(p, q, 3); } else if (d < two) two = d; }
  const rim = clamp((two - one) / 0.45), n = grain(u, v, 14, 3), on = rim > 0.13, k = 0.6 + own * 0.6 + (n - 0.5) * 0.4;
  return { high: on ? 0.3 + Math.sqrt(rim) * 0.7 + n * 0.1 : n * 0.15, color: on ? color.map((c) => c * k) : [58, 48, 38], rough: on ? 0.38 + n * 0.3 : 1 };
}, { deep: 0.06, size });

/** Boards side by side, their grain along them, a nail at each end. */
export const planks = ({ across = 5, color = [150, 98, 54], size = 256 } = {}) => make((u, v) => {
  const x = u * across, col = Math.floor(x), a = x - col, own = hash(col, 0, 7), rim = clamp(Math.min(a, 1 - a) / 0.07), n = noise(u, v, across * 9, 4, col + 9) * 0.6 + noise(u, v, across * 18, 7, col + 19) * 0.4, y = wrap(v + own, 1), nail = Math.hypot((a - 0.5) * 0.2, y - 0.08) < 0.014, k = 0.65 + own * 0.45 + (n - 0.5) * 0.75;
  return { high: nail ? 1 : rim * 0.7 + n * 0.22, color: nail ? [70, 70, 76] : rim < 0.4 ? [40, 26, 16] : color.map((c) => c * k), rough: nail ? 0.2 : 0.55 + n * 0.4 };
}, { deep: 0.03, size });

/** Roof tiles, each row lying over the one below. */
export const tiles = ({ across = 5, rows = 6, color = [192, 88, 52], size = 256 } = {}) => make((u, v) => {
  const row = Math.floor(v * rows), x = u * across + (row % 2) / 2, col = wrap(Math.floor(x), across), a = (x - Math.floor(x)) * 2 - 1, b = v * rows - row, n = grain(u, v, 16, 4), own = hash(col, row, 6), arch = Math.sqrt(Math.max(0, 1 - a * a)), k = (0.6 + own * 0.45 + (n - 0.5) * 0.35) * (0.55 + 0.45 * clamp((1 - b) * 4));
  return { high: arch * 0.55 + (1 - b) * 0.45 + n * 0.06, color: color.map((c) => c * k), rough: 0.55 + n * 0.3 };
}, { deep: 0.07, size });

/** Iron plate with a raised pattern, worn bright on top. */
export const plate = ({ across = 6, color = [126, 134, 146], size = 256 } = {}) => make((u, v) => {
  const x = u * across, y = v * across, a = Math.floor(x), b = Math.floor(y), p = x - a - 0.5, q = y - b - 0.5, way = (a + b) % 2 ? 1 : -1, s = (p + q * way) * 0.7071, t = (p - q * way) * 0.7071, bump = clamp((1 - Math.hypot(s / 0.42, t / 0.13)) * 3), n = grain(u, v, 12, 8), rust = clamp((noise(u, v, 5, 5, 11) - 0.62) * 5) * (1 - bump);
  return { high: smooth(bump) * 0.8 + n * 0.08, color: color.map((c, k) => mix(c * (0.7 + n * 0.4 + bump * 0.25), [120, 62, 30][k], rust)), rough: clamp(0.34 + n * 0.25 - bump * 0.2 + rust * 0.7) };
}, { deep: 0.03, size });

/** A house front with windows, some of them lit. */
export const windows = ({ across = 3, rows = 2, color = [196, 180, 150], lamp = [255, 190, 96], size = 256 } = {}) => make((u, v) => {
  const x = u * across, y = v * rows, a = x - Math.floor(x), b = y - Math.floor(y), n = grain(u, v, 20, 12), on = a > 0.28 && a < 0.72 && b > 0.28 && b < 0.8, bar = on && (Math.abs(a - 0.5) < 0.025 || Math.abs(b - 0.56) < 0.02), frame = !on && a > 0.22 && a < 0.78 && b > 0.22 && b < 0.86, lit = hash(Math.floor(x), Math.floor(y), 13) > 0.45, glass = on && !bar;
  return { high: glass ? 0 : frame || bar ? 1 : 0.6 + n * 0.12, color: glass ? (lit ? [210, 160, 90] : [38, 46, 62]) : frame || bar ? [92, 70, 52] : color.map((c) => c * (0.78 + n * 0.4)), rough: glass ? 0.08 : 0.9, light: glass && lit ? lamp : [0, 0, 0] };
}, { deep: 0.02, size });
