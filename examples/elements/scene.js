// The floor: where everything stands at the start, and how it is drawn. Plain
// data in, characters out, so all of it runs in Node (tests/fried-elements.test.js).
import { createElements } from "../../addons/fried-elements.js";
import { createSparks, FIRE_GLYPHS } from "../../addons/fried-fire.js";
import { createLook, toneOf } from "../../addons/fried-look.js";
import { litColor } from "../../addons/fried-grid.js";

export const look = createLook("scratch");
const FLOOR = 0x8c7a68, DAMP = 0x4a6470, STONE = 0xb9b2a4, STRAW = 0xe2b84a, ASH = 0x8b857c, WAX = 0xf0e4c4, BRASS = 0xc99a3c;
const FIRE = { colors: [0x6e1c08, 0xb2340c, 0xe8640f, 0xffa42a, 0xffe08a], glyphs: FIRE_GLYPHS, min: 0.1 };
const WATER = { inks: [[0x1c5364, 0x2f8296, 0x56b4c4, 0xa9e6ea]], relief: 0.9, min: 0.1 };
const STEAM = [0xd4dcdc, 0x98a4a6, 0x5c6668], EMBER = [0xffe08a, 0xff9a30, 0xa03010];
const WALL = " :=+%#@", STONES = " .,-=";
const STRAWS = ["/", "\\", "-", "~", "'", ",", "=", "_"];

/** A character's own number, -0.5..0.5, always the same. */
const grain = (x, y) => { let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 17, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };

/**
 * One candle, one spill, one flame. `floor` is the part of the grid they stand
 * on ({ y0, y1 }: the rows between the words above and the buttons below).
 * With `old`, another scene as wide, it takes over what stood there instead.
 */
export function createScene(cols, rows, floor, old = null) {
  const world = createElements(cols, rows, { seed: 4, reach: 13, lift: 3 });
  const steam = createSparks({ max: 120, seed: 5 });
  const h = floor.y1 - floor.y0, X = (k) => Math.round(k * (cols - 1)), Y = (k) => Math.round(floor.y0 + k * (h - 1));
  // What isn't floor is wall, so nothing runs in under the words and the buttons.
  for (let y = 0; y < rows; y++) if (y < floor.y0 || y >= floor.y1) for (let x = 0; x < cols; x++) world.wall[y * cols + x] = 0.01;
  let candle = 0;

  function begin() {
    for (const f of [world.wet, world.fuel, world.burn, world.ash]) f.fill(0);
    for (let i = floor.y0 * cols; i < floor.y1 * cols; i++) world.wall[i] = 0;
    for (const w of world.wicks) world.removeWick(w.id);
    world.water.clear(); world.fire.clear(); steam.clear();
    // The trail: along the bottom, through the spill, and up to the candle.
    const trail = [[0.1, 0.86], [0.42, 0.8], [0.86, 0.74], [0.84, 0.5], [0.62, 0.4]];
    for (let k = 1; k < trail.length; k++) world.paint("fuel", X(trail[k - 1][0]), Y(trail[k - 1][1]), X(trail[k][0]), Y(trail[k][1]), { radius: 1 });
    // Straw that a wall keeps the fire from.
    world.paint("fuel", X(0.14), Y(0.42), X(0.24), Y(0.42), { radius: 2 });
    world.paint("wall", X(0.08), Y(0.58), X(0.46), Y(0.58), { radius: 0.5 });
    world.paint("wall", X(0.46), Y(0.58), X(0.46), Y(0.36), { radius: 0.5 });
    candle = world.addWick({ x: X(0.62), y: Y(0.24), tall: 2, reach: Math.max(12, Math.round(h * 0.5)) });
    world.pour(X(0.6), Y(0.77), X(0.6), Y(0.77), { radius: Math.max(2, h * 0.07) });
    for (let k = 0; k < 6; k++) world.step();
    world.ignite(X(0.1), Y(0.86), 2);
  }
  begin();
  if (old) {
    const high = Math.min(floor.y1 - floor.y0, old.floor.y1 - old.floor.y0), from = old.floor.y0 * cols;
    for (const f of ["wet", "fuel", "burn", "ash", "wall"]) { world[f].fill(0, floor.y0 * cols, floor.y1 * cols); world[f].set(old.world[f].subarray(from, from + high * cols), floor.y0 * cols); }
    world.water.clear();
    world.setWick(candle, { x: old.candle.x, y: Math.min(old.candle.y - old.floor.y0 + floor.y0, floor.y1 - 1), lit: old.candle.lit });
  }

  /** Steam off what water put out, an ember off what burns. Call it after each step that was taken. */
  function rise(time) {
    const { doused, burnt } = world.happened, at = (i) => ({ x: i % cols, y: Math.floor(i / cols) });
    doused.forEach((i, k) => { if (k % 3 === 0) steam.emit(1, { ...at(i), kind: "smoke", colors: STEAM, life: [0.8, 1.8], vy: -5 }); });
    burnt.forEach((i, k) => { if (k % 5 === 0) steam.emit(1, { ...at(i), kind: "ember", colors: EMBER }); });
    for (const id of world.happened.out) { const w = world.wicks.find((q) => q.id === id); if (w) steam.emit(4, { x: w.x, y: w.y - w.tall, kind: "smoke", colors: STEAM }); }
    steam.update(time);
  }

  function draw(grid) {
    const L = world.relight({ ambient: 0.045 }), { wet, fuel, ash, wall, burn } = world, damp = world.rules.damp;
    const { r, g, b, lum } = L, light = [0, 0, 0];
    for (let y = floor.y0, i = y * cols; y < floor.y1; y++) for (let x = 0; x < cols; x++, i++) {
      const t = toneOf(lum[i]), own = grain(x, y);
      light[0] = r[i]; light[1] = g[i]; light[2] = b[i];
      let cell;
      if (wall[i] > 0) {
        // Dressed stones, a joint every sixth character, every other row shifted.
        const joint = (x + (y & 1) * 3) % 6 === 0;
        cell = joint ? { ch: "|", fg: look.drawn(STONE, t * 0.7 + 0.1, light) } : look.bare(WALL, STONE, Math.min(1, t * 1.1 + 0.22), own * 0.5, light);
      } else if (fuel[i] > 0 && own > -0.42) {
        // (What burns shows its own glow under the flames; what's nearly gone is thin and dark.)
        const ink = burn[i] > 0 ? 0xd8581a : wet[i] >= damp ? 0x8a8a4c : STRAW;
        cell = { ch: STRAWS[Math.floor((own + 0.5) * STRAWS.length)], fg: burn[i] > 0 ? ink : look.drawn(ink, Math.min(1, t + 0.06), light) };
      } else if (wet[i] >= damp) {
        // Wet stone is darker, and shines where the light is strong.
        const glint = own > 0.3 && t > 0.3;
        cell = glint ? { ch: own > 0.42 ? "=" : "~", fg: look.drawn(0xbfe6ee, t, light) } : look.bare(STONES, DAMP, t * 0.85, own, light);
      } else if (ash[i] > 0 && own < 0.2) {
        cell = { ch: own < -0.2 ? "." : own < 0 ? ":" : ",", fg: look.drawn(ASH, t * 0.7, light) };
      } else cell = look.bare(STONES, FLOOR, t * 0.9, own, light);
      grid.set(x, y, cell.ch, cell.fg, look.ground);
    }
    for (const w of world.wicks) {
      const x = Math.floor(w.x), y = Math.floor(w.y), k = y * cols + x, put = (dx, dy, ch, ink) => {
        if (y + dy < floor.y0 || x + dx < 0 || x + dx >= cols) return;
        const lit = w.lit ? 1 : Math.max(0.22, toneOf(lum[k]));
        grid.set(x + dx, y + dy, ch, litColor(ink, lit, lit, lit), look.ground);
      };
      put(-1, 0, "(", BRASS); put(0, 0, "#", BRASS); put(1, 0, ")", BRASS); put(0, -1, "|", WAX);
      if (!w.lit) put(0, -2, "'", ASH);
    }
    world.draw(grid, { water: WATER, fire: FIRE });
    steam.draw(grid, look.ground);
    // (Flames and steam reach up past the floor: the words are laid over them, by whoever draws those.)
    return L;
  }

  return { world, steam, floor, begin, rise, draw, get candle() { return world.wicks.find((w) => w.id === candle); }, moveCandle: (x, y) => world.setWick(candle, { x, y }) };
}
