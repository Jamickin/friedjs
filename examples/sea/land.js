// The coast of the page examples/sea: one question, how high the ground is at (x, z), and the ground that is drawn from the same answer.
// A beach where x grows, an island up the wind from the raft, a bar of sand between, and fourteen metres of water in the channel.
const clip = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), EDGE = 260;
/** How high the ground is there, in metres: under 0 it is the bed of the sea. */
export function ground(x, z) {
  const shore = 92 + 16 * Math.sin(z / 47) + 7 * Math.sin(z / 19 + 1), in_ = x - shore, beach = in_ < 0 ? in_ * 0.075 : in_ < 22 ? in_ * 0.07 : Math.min(15, 1.54 + (in_ - 22) * (0.16 + 0.07 * Math.sin(z / 31)));
  const ix = x + 62, iz = z + 74, r = Math.hypot(ix * 1.15, iz) + 5 * Math.sin(Math.atan2(iz, ix) * 3 + 0.6), isle = r < 30 ? 11 - r * r * 0.0105 : (30 - r) * (0.11 + 0.1 * clip(-ix / 40, 0, 1)) + 1.55;
  const bx = x - 52 - 8 * Math.sin(z / 40), bar = -1.1 - bx * bx * 0.02 - Math.max(0, Math.abs(z - 42) - 30) ** 2 * 0.006;
  return Math.max(-14, beach, isle, bar);
}
/** What fried-sea takes as its `coast`. */
export const COAST = { bed: ground, from: [-EDGE, -EDGE], to: [EDGE, EDGE], cells: 130 };
/** What floats on it can be seen to rest on: sand up to 1.6 m, then grass, then rock where it is steep or high. */
export function createLand({ step = 7, sand = 0xe2cb92, grass = 0x6f9a4a, rock = 0x8d8272 } = {}) {
  const at = [-2400]; for (let v = -EDGE; v < EDGE; v += step) at.push(v); at.push(EDGE, 2400); const n = at.length, high = (x, z) => ground(clip(x, -EDGE, EDGE), clip(z, -EDGE, EDGE)), H = at.map((x) => at.map((z) => high(x, z)));
  const kinds = [[sand, []], [grass, []], [rock, []]], tri = (a, b, c) => {
    if (Math.max(a[1], b[1], c[1]) < -1) return; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), mean = (a[1] + b[1] + c[1]) / 3;
    kinds[mean < 1.6 ? 0 : ny / l < 0.965 || mean > 9.6 ? 2 : 1][1].push([...a, ...b, ...c, nx / l, ny / l, nz / l]);
  };
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) { const p = (a, b) => [at[a], H[a][b], at[b]], a = p(i, j), b = p(i, j + 1), c = p(i + 1, j + 1), d = p(i + 1, j); if ((i + j) & 1) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); } }
  return kinds.map(([color, list]) => ({ mesh: { name: "land", triangles: list.length, positions: Float32Array.from(list.flatMap((t) => t.slice(0, 9))), normals: Float32Array.from(list.flatMap((t) => t.slice(9))) }, color, id: 9 }));
}
