// What flies about when something is hit, for the page examples/hulls: splinters, spray, smoke and the glow of a blast, as flakes that face the eye.
// Only for the eye: nothing in fried-hulls knows of them. They move in steps, no more than two flashes light up in a second, and with `calm` none does.
const KINDS = { splinter: [0xc79a5e, 0.1, 1.1, 9.8, 0.3], spray: [0xe9fbff, 0.28, 1.2, 9.8, 0.4], fire: [0xffb347, 0.9, 0.5, -2, 2.2], smoke: [0x6b6763, 0.6, 2.6, -0.9, 1.6], haze: [0x9a958e, 0.7, 3.2, -0.7, 1.4] }; // colour, size (m), how long (s), how it falls (m/s²), how the air holds it
export function createFlakes({ most = 420, calm = false, seed = 5 } = {}) {
  const names = Object.keys(KINDS), list = [], fills = names.map((name, i) => { const P = new Float32Array(most * 18), N = new Float32Array(most * 6); return { name, n: 0, P, N, entry: { mesh: { name, triangles: 0, positions: P, normals: N, stamp: 0 }, color: KINDS[name][0], id: 60 + i, shadow: false, ...(name === "fire" ? { emit: true } : null) } }; }), flashes = []; let dice = seed, time = 0;
  const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647, side = () => roll() * 2 - 1;
  function throwUp(name, x, y, z, many, vx, vy, vz, wild, big = 1) { for (let i = 0; i < many; i++) { if (list.length >= most) list.shift(); const k = KINDS[name]; list.push({ k: names.indexOf(name), x, y, z, vx: vx + side() * wild, vy: vy + side() * wild, vz: vz + side() * wild, size: k[1] * big * (0.6 + 0.8 * roll()), age: -roll() * 0.08, long: k[2] * (0.6 + 0.7 * roll()) }); } }
  return {
    meshes: fills.map((f) => f.entry), list, set calm(v) { calm = v; },
    /** One event of fried-hulls. */
    see(e) {
      if (e.what === "hit") throwUp("splinter", e.x, e.y, e.z, 7, -e.dx * 4, 2.5, -e.dz * 4, 3); else if (e.what === "smash" || e.what === "snap") throwUp("splinter", e.x, e.y, e.z, 5, 0, 3, 0, 4, 1.4); else if (e.what === "splash") throwUp("spray", e.x, e.y, e.z, 16, 0, 7, 0, 1.6, 1.3); else if (e.what === "bump" || e.what === "back") throwUp("splinter", e.x, e.y, e.z, 9, 0, 2.5, 0, 2.5, 1.3);
      else if (e.what === "blast") { const big = Math.cbrt(Math.max(1, e.powder)) * 0.42; while (flashes.length && flashes[0] < time - 1) flashes.shift(); if (!calm && flashes.length < 2) { flashes.push(time); throwUp("fire", e.x, e.y + 1.5, e.z, 34, 0, 6, 0, 5 * big, big); } throwUp("smoke", e.x, e.y + 1.5, e.z, 60, 0, 5, 0, 4 * big, big); throwUp("haze", e.x, e.y + 1.5, e.z, 44, 0, 3, 0, 5.5 * big, big); throwUp("splinter", e.x, e.y, e.z, 30, 0, 9, 0, 8); }
    },
    step(dt, floor) { time += dt; for (let i = list.length - 1; i >= 0; i--) { const f = list[i], k = KINDS[names[f.k]], hold = 1 / (1 + dt * k[4]); f.age += dt; f.vx *= hold; f.vy = (f.vy - k[3] * dt) * hold; f.vz *= hold; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.age > f.long || (k[3] > 0 && f.age > 0.3 && f.y < floor(f.x, f.z) - 0.3)) list.splice(i, 1); } },
    clear() { list.length = flashes.length = 0; },
    /** `cam`: fried-march's createCamera. Nothing closer than three metres is drawn: one flake would fill the picture. */
    draw(cam) {
      for (const f of fills) f.n = 0; const { rt, up, fw, pos } = cam;
      for (const q of list) { if (q.age < 0) continue; const dx = q.x - pos[0], dy = q.y - pos[1], dz = q.z - pos[2]; if (dx * fw[0] + dy * fw[1] + dz * fw[2] < 3) continue; const f = fills[q.k], t = q.age / q.long, grows = q.k > 1 ? 0.5 + 1.3 * t : 1, s = q.size * grows * (t > 0.7 ? (1 - t) / 0.3 : 1) * 0.5, P = f.P; let o = f.n * 9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P[o++] = q.x + (rt[0] * a + up[0] * b) * s; P[o++] = q.y + (rt[1] * a + up[1] * b) * s; P[o++] = q.z + (rt[2] * a + up[2] * b) * s; } for (let i = f.n * 3; i < f.n * 3 + 6; i += 3) { f.N[i] = -fw[0] * 0.4; f.N[i + 1] = 0.9; f.N[i + 2] = -fw[2] * 0.4; } f.n += 2; }
      for (const f of fills) { f.entry.mesh.triangles = f.n; f.entry.mesh.stamp++; }
    },
  };
}
