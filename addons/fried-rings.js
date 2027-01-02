// fried-rings.js -- optional addon: a ring on the ground round what is chosen, round a target, and as far as something reaches.
//
//   const rings = createRings();
//   rings.put("chosen", ship.x, 0, ship.z, 14);                      // each picture, for as long as it is chosen
//   rings.put("reach", tower.x, 0, tower.z, 220, "reach");
//   scene.meshes.push(...rings.draw(scene.camera, { cols, rows, aspect }, time));
//
// The rings are models in the game's own scene, so fried-mesh and fried-card draw
// them alike: in the game's characters, lying in perspective, and a ship stands in
// front of the far side of its own. They shine by themselves, by day and by night.
//
// They can be read from anywhere. However far off the eye is, a ring is never
// thinner than a character, never smaller than a few characters across
// (a reach is, for that has to be true), and its dashes lie on a dark band, so that
// it shows on a white beach as on a black sea.
//
// What is chosen is caught: the ring comes from outside and closes round it, in
// three jumps, and its dashes go round, four steps a second. With `calm` it lies there.

/** How each sort looks. dashes: how many, share: how much of the way round they take, thin: characters, turns: steps a second, dark: a band under it, grows: characters it is across at least. */
export const RINGS = Object.freeze({
  select: Object.freeze({ color: 0xffe14a, dashes: 8, share: 0.66, thin: 1.2, turns: 4, dark: true, grows: 9, closes: true }),
  target: Object.freeze({ color: 0xff5a3c, dashes: 4, share: 0.7, thin: 1.2, turns: -4, dark: true, grows: 9, closes: true }),
  better: Object.freeze({ color: 0x7ee06a, dashes: 12, share: 0.5, thin: 1.1, turns: 2, dark: true, grows: 7, closes: false }),
  reach: Object.freeze({ color: 0xd8f0ff, dashes: 32, share: 0.5, thin: 1.1, turns: 0, dark: false, grows: 0, closes: false }),
});
const TAU = Math.PI * 2, PARTS = 48;

/**
 * height: how high the ground is at (x, z), where it isn't even (a sea's `level`); then y is how high over that. lift: how far above it a ring lies, in characters. kinds: the game's own sorts, or others of these: { select: { color: 0xffffff } }.
 * smooth: fried-smooth's setting. id: the number that `ids` of a picture has for a ring (0: none).
 */
export function createRings({ height = null, lift = 0.3, kinds = {}, smooth = null, calm = false, ramp = "#", id = 0 } = {}) {
  const live = new Map(), models = new Map(), out = []; let turn = 0;
  const kindOf = (name) => { const k = { ...(RINGS[name] || RINGS.select), ...kinds[name] }; if (!RINGS[name] && !kinds[name]) throw new Error(`fried-rings: there is no "${name}". There is ${Object.keys({ ...RINGS, ...kinds }).join(", ")}`); return k; }, known = new Map();
  const modelOf = (color) => { let m = models.get(color); if (!m) { const P = new Float32Array(9 * 128), N = new Float32Array(3 * 128); for (let i = 1; i < N.length; i += 3) N[i] = 1; models.set(color, m = { P, N, n: 0, used: false, entry: { mesh: { name: "ring", triangles: 0, positions: P, normals: N, stamp: 0 }, color, ramp, emit: { ch: ramp[0] }, shadow: false, reflect: false, ...(id ? { id } : {}) } }); } return m; };
  function grow(m) { const P = new Float32Array(m.P.length * 2), N = new Float32Array(m.N.length * 2); P.set(m.P); for (let i = 1; i < N.length; i += 3) N[i] = 1; m.P = P; m.N = N; m.entry.mesh.positions = P; m.entry.mesh.normals = N; }
  // Four corners on the ground, as (angle, radius): two triangles.
  const C = new Float64Array(12); let cx = 0, cy = 0, cz = 0, up = 0;
  const corner = (k, a, r) => { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; C[k * 3] = x; C[k * 3 + 1] = (height ? height(x, z) + cy : cy) + up; C[k * 3 + 2] = z; }, ORDER = [0, 1, 2, 0, 2, 3];
  const quad = (m) => { if ((m.n + 2) * 9 > m.P.length) grow(m); let o = m.n * 9; for (const c of ORDER) { m.P[o++] = C[c * 3]; m.P[o++] = C[c * 3 + 1]; m.P[o++] = C[c * 3 + 2]; } m.n += 2; };
  return {
    on: true, smooth, calm,
    get count() { return live.size; },
    /** A ring of radius `r` round (x, z). What isn't put again for the next picture is gone; `id` says which one it is, so that it closes only once. */
    put(id, x, y, z, r, kind = "select", color = null) { let q = live.get(id); if (!q || q.kind !== kind) live.set(id, q = { kind, x, y, z, r, color, since: -1, turn }); q.x = x; q.y = y; q.z = z; q.r = r; q.color = color; q.turn = turn; },
    /** The models for this picture, to go with the scene's. The list and what is in it are the same each time, written over. view: cols, rows and aspect of the game's picture, as its renderer has them. */
    draw(camera, { cols, rows, aspect = 2.1 }, time = 0) {
      for (const m of models.values()) { m.n = 0; m.used = false; } out.length = 0; if (!this.on) { live.clear(); turn++; return out; }
      const p = camera.pos, l = camera.look; let fx = l[0] - p[0], fy = l[1] - p[1], fz = l[2] - p[2]; const n = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= n; fy /= n; fz /= n; let hx = fx, hz = fz; const h = Math.sqrt(hx * hx + hz * hz); if (h > 1e-5) { hx /= h; hz /= h; } else { hx = 0; hz = -1; } const tilt = Math.max(0.12, Math.abs(fy)), focal = ((rows * aspect) / 2) / Math.tan(((camera.fov || 40) * Math.PI) / 360), still = this.calm, s = this.smooth, steps = (t, rate) => (s ? s.steps(t, rate) : Math.floor(t * rate + 1e-6));
      for (const [key, q] of live) {
        if (q.turn !== turn) { live.delete(key); continue; } if (q.since < 0 || q.since > time) q.since = time; let K = known.get(q.kind); if (!K) known.set(q.kind, K = kindOf(q.kind));
        const gx = q.x - p[0], gy = q.y - p[1], gz = q.z - p[2], far = gx * fx + gy * fy + gz * fz; if (!(far > 0)) continue; const cell = far / focal; let r = Math.max(q.r, (K.grows / 2) * cell); if (K.closes && !still) { const b = steps(time - q.since, 12); r *= 1 + 0.9 * Math.max(0, 1 - b / 3); }
        // (Round the edge of the picture and far outside it there is nothing to lay.)
        const ax = (gx * -hz + gz * hx) / cell; if (Math.abs(ax) > cols / 2 + r / cell) continue; cx = q.x; cy = q.y; cz = q.z; up = lift * cell; const bright = modelOf(q.color ?? K.color), dark = K.dark ? modelOf(0x14100c) : null, slots = K.dashes, each = TAU / slots, phase = still || !K.turns ? 0 : (steps(time, Math.abs(K.turns)) * Math.sign(K.turns) * each) / 4, parts = Math.max(1, Math.round(PARTS / slots));
        // How thick it has to be at an angle to be `thin` characters thick on the screen: lying away from the eye it is seen from the side, and a character is higher than wide.
        const thick = (a, thin) => { const u = Math.cos(a) * -hz + Math.sin(a) * hx, v = ((Math.cos(a) * hx + Math.sin(a) * hz) * tilt) / aspect; return Math.min(r * 0.5, (thin * cell) / Math.sqrt(u * u + v * v + 1e-6)); };
        const band = (m, a, b, i0, o0, i1, o1) => { corner(0, a, i0); corner(1, a, o0); corner(2, b, o1); corner(3, b, i1); quad(m); m.used = true; };
        for (let d = 0; d < slots; d++) { const from = d * each + phase, on = from + each * K.share, to = from + each;
          for (let k = 0; k < parts; k++) { const a = from + ((on - from) * k) / parts, b = from + ((on - from) * (k + 1)) / parts, ta = thick(a, K.thin), tb = thick(b, K.thin); band(bright, a, b, r, r + ta, r, r + tb); if (dark) { const da = ta * 0.6, db = tb * 0.6; band(dark, a, b, r - da, r, r - db, r); band(dark, a, b, r + ta, r + ta + da, r + tb, r + tb + db); } }
          if (dark) { const g = Math.max(1, Math.round(parts * 0.5)); for (let k = 0; k < g; k++) { const a = on + ((to - on) * k) / g, b = on + ((to - on) * (k + 1)) / g, ta = thick(a, K.thin), tb = thick(b, K.thin); band(dark, a, b, r - ta * 0.6, r + ta * 1.6, r - tb * 0.6, r + tb * 1.6); } } }
      }
      turn++; for (const m of models.values()) if (m.n) { m.entry.mesh.triangles = m.n; m.entry.mesh.stamp++; out.push(m.entry); } return out;
    },
  };
}
