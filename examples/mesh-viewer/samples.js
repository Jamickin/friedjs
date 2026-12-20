// Three small models made in code, written out as binary STL files (Z up, in
// millimetres, as a slicer writes them) so the viewer reads them the same way
// it reads one of yours.
import { createMesh, writeStl } from "../../addons/fried-mesh.js";

// Triangles from a list of faces, each a list of [x, y, z] corners (Y up), fanned.
function fromFaces(faces) {
  const out = [];
  for (const f of faces) for (let k = 1; k + 1 < f.length; k++) out.push(...f[0], ...f[k], ...f[k + 1]);
  return createMesh(out);
}

/** A twenty-sided die, 22 mm across. */
export function d20() {
  const t = (1 + Math.sqrt(5)) / 2, s = 11 / Math.hypot(1, t);
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((c) => c * s));
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return writeStl(fromFaces(f.map((a) => a.map((i) => v[i].map((c, k) => (k === 1 ? c + 11 : c))))), { name: "d20" });
}

// A solid of revolution round Y from a profile of [radius, height] points (bottom to top), `sides` around.
function lathe(profile, sides) {
  const faces = [];
  const at = (r, h, a) => [r * Math.cos(a), h, -r * Math.sin(a)];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, h0] = profile[k], [r1, h1] = profile[k + 1];
      if (r0 === 0 && r1 === 0) continue;
      if (r0 === 0) faces.push([at(0, h0, 0), at(r1, h1, a0), at(r1, h1, a1)]);
      else if (r1 === 0) faces.push([at(r0, h0, a0), at(0, h1, 0), at(r0, h0, a1)]);
      else faces.push([at(r0, h0, a0), at(r1, h1, a0), at(r1, h1, a1), at(r0, h0, a1)]);
    }
  }
  return faces;
}

/** A chess rook, 40 mm tall, with four teeth on its crown. */
export function rook() {
  const faces = lathe([[0, 0], [12, 0], [12, 3], [10, 4.5], [8, 6], [6.5, 9], [6, 24], [8.5, 27], [8.5, 30], [9.5, 30], [9.5, 36], [0, 36]], 32);
  // The crown: four teeth standing on the top, each a closed block (a sector of the ring raised to 40 mm).
  for (let i = 0; i < 8; i++) {
    if (i % 2) continue;
    const a0 = (i / 8) * Math.PI * 2 + 0.12, a1 = ((i + 1) / 8) * Math.PI * 2 - 0.12, ri = 6.5, ro = 9.5, h0 = 36, h1 = 40;
    const p = (r, a, h) => [r * Math.cos(a), h, -r * Math.sin(a)];
    faces.push([p(ro, a0, h0), p(ro, a1, h0), p(ro, a1, h1), p(ro, a0, h1)]);       // outside
    faces.push([p(ri, a1, h0), p(ri, a0, h0), p(ri, a0, h1), p(ri, a1, h1)]);       // inside
    faces.push([p(ro, a0, h1), p(ro, a1, h1), p(ri, a1, h1), p(ri, a0, h1)]);       // top
    faces.push([p(ro, a1, h0), p(ro, a0, h0), p(ri, a0, h0), p(ri, a1, h0)]);       // bottom, so each tooth is closed
    faces.push([p(ri, a0, h0), p(ro, a0, h0), p(ro, a0, h1), p(ri, a0, h1)]);       // sides
    faces.push([p(ro, a1, h0), p(ri, a1, h0), p(ri, a1, h1), p(ro, a1, h1)]);
  }
  return writeStl(fromFaces(faces), { name: "rook" });
}

/** A ring, 40 mm across, low-poly so its faces show. */
export function torus() {
  const R = 14, r = 6, U = 28, V = 12, faces = [];
  const at = (u, v) => { const a = (u / U) * Math.PI * 2, b = (v / V) * Math.PI * 2; return [(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b) + r, -(R + r * Math.cos(b)) * Math.sin(a)]; };
  for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) faces.push([at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)]);
  return writeStl(fromFaces(faces), { name: "ring" });
}

export const SAMPLES = [{ id: "d20", name: "d20", make: d20 }, { id: "rook", name: "rook", make: rook }, { id: "ring", name: "ring", make: torus }];
