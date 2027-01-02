// Four things that move, each on a grid of its own, all given the same setting.
// Plain data in, characters out: runs in Node (tests/fried-smooth.test.js).
import { createGrid } from "../../addons/fried-grid.js";
import { createFire, createSparks } from "../../addons/fried-fire.js";
import { createFluid } from "../../addons/fried-fluid.js";
import { createCycle, cycleRamp } from "../../addons/fried-cycle.js";
import { createMesh, createMeshRenderer, meshInfo, orbitCamera, stepAngle } from "../../addons/fried-mesh.js";
import { createLook } from "../../addons/fried-look.js";

export const GROUND = 0x0a0908;
const FIRE = [0x5a1606, 0x9c2c08, 0xd8560c, 0xff9a24, 0xffe08a], EMBER = [0xffe08a, 0xff8a20, 0x7a1c08];
const INK = [0x1c5364, 0x2f8296, 0x56b4c4, 0xa9e6ea], SEA = [0x0c1e2a, 0x112a3a, 0x173a4e, 0x204e66, 0x2f6e8c, 0x55a0bc, 0xb8e0ea];
const FALL = cycleRamp([0x1c4860, 0x3a86a8, 0xe4f6fa], 8, { back: true }), POOL = cycleRamp([0x123040, 0x2a6a84], 6, { back: true });
const look = createLook("scratch");

const grain = (x, y) => { let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 17, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function fire(cols, rows, smooth) {
  const wide = Math.round(cols * 0.5), left = Math.round((cols - wide) / 2);
  const flames = createFire(cols, rows, { sources: [{ x: left, y: rows - 2, width: wide }], height: rows * 0.75, turbulence: 0.55, smooth }), sparks = createSparks({ max: 40, smooth });
  let spat = 0;
  return {
    name: "fire", grid: createGrid(cols, rows),
    update(time) {
      flames.update(time); sparks.update(time);
      // (Sparks fly as often at every setting: they go by the clock, not by the picture.)
      while (time >= spat + 0.25) { spat += 0.25; if (spat < time - 1) spat = time; sparks.emit(1, { x: left + 2, w: wide - 4, y: rows * 0.6, colors: EMBER }); }
      return flames.moved;
    },
    draw(g) {
      g.clear(32, 0, GROUND);
      for (let x = left - 2; x < left + wide + 2; x++) g.set(x, rows - 1, "=-~="[Math.floor(grain(x, 3) * 4)], 0x6a4a34, GROUND);
      flames.draw(g, { colors: FIRE, min: 0.1 });
      sparks.draw(g, GROUND);
    },
  };
}

function water(cols, rows, smooth) {
  const sea = createFluid(cols, rows, { inks: 1, current: 2, foam: 0.3, halfLife: 5, smooth });
  let strokes = 0, stirred = -9;
  return {
    name: "water", grid: createGrid(cols, rows), sea,
    stir(x0, y0, x1, y1, dt, time) { stirred = time; sea.stir(x0, y0, x1, y1, { dt, ink: 0 }); },
    update(time) {
      // An oar through it now and then, until somebody stirs it.
      while (time >= (strokes + 1) * 1.5) { strokes++; if (strokes * 1.5 < time - 3) strokes = Math.floor(time / 1.5); if (time - stirred > 6) { const a = strokes * 2.1, x = cols * (0.5 + 0.28 * Math.cos(a)), y = rows * (0.5 + 0.28 * Math.sin(a)); sea.stir(x, y, x - Math.sin(a) * cols * 0.2, y + Math.cos(a) * rows * 0.2, { dt: 0.14, ink: 0 }); } }
      sea.update(time);
      return sea.moved;
    },
    draw(g, time) { g.bg.fill(GROUND); sea.draw(g, { inks: [INK], sea: { colors: SEA, rolled: smooth.steps(time, 3) } }); },
  };
}

function fall(cols, rows, smooth) {
  const cycle = createCycle(cols, rows, { palette: [...FALL, ...POOL], ranges: [{ from: 0, to: 7, rate: 8 }, { from: 8, to: 13, rate: 4 }], smooth });
  const still = createGrid(cols, rows), foot = Math.round(rows * 0.78), mid = cols / 2;
  still.clear(32, 0, GROUND);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const half = cols * (0.17 + 0.06 * Math.sin(y * 0.35) + 0.05 * (y / rows)), off = Math.abs(x + 0.5 - mid), n = grain(x, y);
    if (y >= foot) { if (off < cols * 0.46 - (y - foot) * 0.6) cycle.set(x, y, 8 + (Math.floor(off / 2 + (y - foot) * 1.5) % 6), n < 0.5 ? "~" : n < 0.8 ? "-" : "="); }
    else if (off < half) cycle.set(x, y, (y + Math.floor(grain(x, 99) * 8)) % 8, n < 0.55 ? "|" : n < 0.75 ? ":" : n < 0.9 ? "!" : "'");
    else { const lit = Math.max(0, 1 - (off - half) / (cols * 0.3)); still.set(x, y, "#%&@"[Math.floor(n * 4)], look.bare("floor", 0x8a7c6c, 0.25 + lit * 0.4 + (n - 0.5) * 0.2).fg, GROUND); }
  }
  let shown = null;
  return {
    name: "colour cycle", grid: createGrid(cols, rows),
    // It has no steps to take: only another picture when one is due.
    update(time) { const f = smooth.frame(time, 8) ?? cycle.step(0, time); if (f === shown) return false; shown = f; return true; },
    draw(g, time) { g.copyFrom(still); cycle.apply(g, time); },
  };
}

/** A small van, of boxes: a model made in code, in three parts. */
export function van() {
  let out = [];
  const part = (name) => { const m = createMesh(out, { name }); out = []; return m; };
  const box = (x0, y0, z0, x1, y1, z1, lean = 0) => {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0 + lean], [x0, y1, z0 + lean], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1 - lean * 2], [x0, y1, z1 - lean * 2]];
    for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) out.push(...p[a], ...p[b], ...p[c], ...p[a], ...p[c], ...p[d]);
  };
  const wheel = (x, z) => { const r = 0.62, n = 10; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, P = (q, s) => [x + s * 0.22, 0.62 + Math.cos(q) * r, z + Math.sin(q) * r]; out.push(...P(a, -1), ...P(b, -1), ...P(b, 1), ...P(a, -1), ...P(b, 1), ...P(a, 1)); for (const s of [-1, 1]) out.push(x + s * 0.22, 0.62, z, ...P(a, s), ...P(b, s)); } };
  box(-1.3, 0.6, -3.2, 1.3, 1.9, 3.2); box(-1.2, 2.8, -3, 1.2, 3.1, 2);
  const body = part("body");
  box(-1.2, 1.9, -3.1, 1.2, 2.8, 2.3, 0.1);
  const glass = part("glass");
  for (const x of [-1.25, 1.25]) for (const z of [-2, 2]) wheel(x, z);
  return { body, glass, wheels: part("wheels") };
}

function model(cols, rows, smooth) {
  const { body, glass, wheels } = van(), info = { ...meshInfo(body), centre: [0, 1.55, 0], radius: 3.6 }, draw = createMeshRenderer();
  let yaw = null;
  return {
    name: "model", grid: createGrid(cols, rows),
    update(time) {
      const f = smooth.frame(time, 4), now = stepAngle(f === null || smooth.pictures === Infinity ? time : f / smooth.pictures, { smooth });
      if (now === yaw) return false;
      yaw = now;
      return true;
    },
    draw(g) { draw.render(g, { camera: orbitCamera(info, { yaw, pitch: 22, cols, rows, margin: 1.02 }), meshes: [{ mesh: body, color: 0xe0a840 }, { mesh: glass, color: 0x7fc4d8 }, { mesh: wheels, color: 0x9a9088 }], creases: 30, ambient: [0.3, 0.3, 0.3] }, { look, aspect: 2 }); },
  };
}

/** The four of them, each `cols` x `rows` characters. */
export const createScene = (cols, rows, smooth) => [fire, water, fall, model].map((make) => make(cols, rows, smooth));
