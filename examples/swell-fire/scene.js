// A sea from the side and two fires over it, the left half on light paper, the right half on dark.
// Plain data in, characters out: runs in Node (tests/fried-swell.test.js).
import { createSwell } from "../../addons/fried-fluid.js";
import { createFire } from "../../addons/fried-fire.js";
import { createBodies } from "../../addons/fried-body.js";

export const LIGHT = 0xf4ecd8, DARK = 0x14110f, STEP = 1 / 120;
// Each paper its own colours: ink that shows on it, and what lies behind.
const PAPERS = [
  { paper: LIGHT, flame: [0x8a2408, 0xb8340a, 0x7a2004, 0xb04808, 0xfff4c0], behind: [null, 0xf6b06a, 0xf49038, 0xffb830, 0xe87818], sea: [0xa8dce4, 0x7cc4d4, 0x58a8c0, 0x3c88a8], foam: 0x1c5a78, ink: 0x2c6c8c, wood: 0x6a3c18, plank: 0xc08a50, ball: 0x4a4038, ballOn: 0xffffff, ground: 0x8a7050 },
  { paper: DARK, flame: [0xb8380c, 0xe0600c, 0xffa830, 0xffd860, 0xfff4c0], behind: [null, 0x3c1006, 0x6a1c06, 0x9c3408, 0xc85810], sea: [0x1c5468, 0x164454, 0x103442, 0x0c2632], foam: 0xc8ecf4, ink: 0x3c88a4, wood: 0xe0a868, plank: 0x5c3a1c, ball: 0xd8d0c0, ballOn: 0x4a443c, ground: 0x5a4838 },
];
const EDGE = ["_", ".", "-", "~", "'"];              // the top of the water, by how much of its character it fills: none of it to all
const grain = (x, y) => { let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 17, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** `cols` x `rows` characters: fires over, sea under. */
export function createScene(cols, rows) {
  const half = Math.floor(cols / 2), shore = Math.round(rows * 0.6), level = shore + Math.round((rows - shore) * 0.42) + 0.5, high = Math.max(5, (rows - shore) * 0.55);
  const swell = createSwell(cols, { borders: "walls", waveLife: 3 });
  // Fires are as wide as the page allows, and burn on a shelf at the water's side.
  const wide = Math.max(8, Math.round(half * 0.4)), tall = Math.max(6, (shore - 1) * 0.36);
  const fires = [0, 1].map((k) => createFire(half, shore, { sources: [{ x: Math.round((half - wide) / 2), y: shore - 2, width: wide }], height: tall, seed: 3 + k }));
  // Paper balls. One row is one metre here, up is up: a row r of the fire is at y = shore - 1 - r.
  const air = createBodies({ step: STEP, gravity: 14, ground: { height: () => 0 } }), balls = [], stones = [], seen = {};
  const PUSH = 0.05 * 14 * 2.4;                        // newtons where the air lifts at 1: a ball hangs where it lifts at 1 / 2.4
  const raft = { x: cols * 0.3, vx: 0 };
  let colours = true, now = 0, dropped = 0, touched = -99;

  function toss(k, x = half / 2, y = shore * 0.8) { if (balls.length > 11) air.remove(balls.shift().b); balls.push({ k, b: air.add({ x, y, mass: 0.05, radius: 0.5, bounce: 0.4 }) }); }
  for (const k of [0, 1]) for (const q of [-0.22, 0.06, 0.28]) toss(k, half / 2 + q * wide, shore * (0.55 + q));
  function drop(x, r = 0) { stones.push({ x, r, v: 0, deep: false }); }

  return {
    swell, fires, balls, raft, stones, shore, level, half,
    get colours() { return colours; }, set colours(v) { colours = !!v; },
    /** A finger at character (x, y). */
    touch(x, y) { touched = now; if (y >= shore) drop(x, shore); else toss(x < half ? 0 : 1, x < half ? x : x - half, Math.max(1, shore - 1 - y)); },
    step(dt) {
      now += dt;
      if (now - touched > 7 && now - dropped > 2.6) { dropped = now; drop(cols * (0.15 + 0.7 * grain(Math.floor(now), 5)), shore); }
      for (const f of fires) f.update(now);
      // The hot air pushes, the ball has its own weight and its own drag: neither addon knows the other.
      for (const { k, b } of balls) b.forceY = PUSH * fires[k].lift(b.x, shore - 1 - b.y);
      for (let q = 0; q < Math.round(dt / STEP); q++) air.step();
      for (const s of stones) {
        s.v += 60 * dt; if (s.deep) s.v = Math.min(s.v, 6);
        s.r += s.v * dt;
        if (!s.deep && s.r >= level - swell.height(s.x) * high) { s.deep = true; swell.splash(s.x, { wide: 4, deep: 0.75 }); }
      }
      while (stones.length && stones[0].r > rows) stones.shift();
      swell.step(dt);
      // The raft slides down whatever slope it lies on, and the water drags at it.
      raft.vx += (-swell.slope(raft.x) * high * 60 + (swell.flow(raft.x) * 2 - raft.vx) * 1.2) * dt;
      raft.x += raft.vx * dt;
      if (raft.x < 5 || raft.x > cols - 6) { raft.x = Math.max(5, Math.min(cols - 6, raft.x)); raft.vx *= -0.4; }
    },
    draw(grid) {
      for (let x = 0; x < cols; x++) {
        const P = PAPERS[x < half ? 0 : 1], top = level - swell.height(x + 0.5) * high, edge = Math.floor(top), lean = swell.slope(x + 0.5) * high;
        for (let y = 0; y < rows; y++) {
          if (y < edge || y < shore) { grid.set(x, y, y === shore - 1 ? "=" : " ", P.ground, P.paper); continue; }
          if (y === edge) { const full = 1 - (top - edge); grid.set(x, y, lean > 0.55 ? "/" : lean < -0.55 ? "\\" : EDGE[Math.min(4, Math.floor(full * 5))], P.foam, full > 0.5 ? P.sea[0] : P.paper); continue; }
          const down = Math.max(0, y - level) / (rows - level), n = grain(x, y), ripple = Math.sin(x * 0.35 + y * 1.7 + swell.height(x) * 9);
          grid.set(x, y, n < 0.12 + ripple * 0.1 ? "~" : n > 0.94 ? "-" : " ", P.ink, P.sea[Math.min(3, Math.floor(down * 4))]);
        }
      }
      fires.forEach((f, k) => f.draw(grid, { colors: PAPERS[k].flame, backs: colours ? PAPERS[k].behind : null, x: k * half, min: 0.1 }));
      for (const { k, b } of balls) {
        air.at(b, 1, seen);
        const P = PAPERS[k], x = Math.round(seen.x) + k * half, y = Math.round(shore - 1.5 - seen.y);
        if (y < 0 || y >= shore || x - 1 < k * half || x >= (k + 1) * half) continue;
        grid.set(x - 1, y, "(", P.ball, P.ballOn); grid.set(x, y, ")", P.ball, P.ballOn);
      }
      for (const s of stones) { const x = Math.floor(s.x), y = Math.floor(s.r); if (y >= 0 && y < rows && x > 0 && x < cols) { const P = PAPERS[x < half ? 0 : 1]; grid.put(x - 1, y, s.deep ? "o" : "@@", P.wood); } }
      // Each part of the raft at its own height, so it tips with the wave under it.
      const lean = swell.slope(raft.x) * high, mid = level - swell.height(raft.x) * high;
      for (let q = -4; q <= 4; q++) {
        const x = Math.round(raft.x) + q, y = Math.floor(mid - Math.max(-0.6, Math.min(0.6, lean)) * q), P = PAPERS[x < half ? 0 : 1];
        if (x >= 0 && x < cols && y >= 0 && y < rows) grid.set(x, y, q === -4 ? "[" : q === 4 ? "]" : "=", P.wood, P.plank);
        if (q === 0) for (let m = 1; m < 5; m++) if (y - m >= shore) { grid.put(x, y - m, m < 4 ? "|" : "+", P.wood); if (m > 1 && m < 4 && x + 1 < cols) grid.put(x + 1, y - m, m === 2 ? "==" : "=", P.foam); }
      }
      return grid;
    },
  };
}
