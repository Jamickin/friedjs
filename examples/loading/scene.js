// A ship at anchor on a night sea, seen from the side: what lies under the loading screen of this example.
import { createSwell } from "../../addons/fried-swell.js";
import { dice } from "../../addons/fried-shape.js";

export const NIGHT = 0x0b1119;
const SEA = [0x2f6f8a, 0x24566e, 0x1b4257, 0x143243, 0x0f2634], FOAM = 0xcfeaf0, WOOD = 0xb98a58, SAIL = 0xe6dcc0, ROPE = 0x7d7466, MOON = 0xf3e7bd, STAR = 0x8d9bb0, HILL = 0x22324a, LAMP = 0xffc05c;
const SHIP = [
  "           |>            ",
  "     |>    |     |>      ",
  "    _|_   _|___  _|_     ",
  "   /   )  )    ) )  )    ",
  "  /    ) )     ) )   )   ",
  "  )___ )  )____) )___)   ",
  "     |     |     |     _/",
  " ____|_____|_____|___=/  ",
  " \\_o__o__o__o__o__o__/   ",
  "  \\_________________/    ",
];

/** `cols` x `rows` characters; `foot` of them at the bottom are kept clear for the words. */
export function createScene(cols, rows, foot = 0) {
  const swell = createSwell(cols, { borders: "open", waveLife: 4 }), high = rows - foot, level = Math.round(high * 0.66), roll = dice(7);
  const stars = Array.from({ length: Math.round((cols * level) / 42) }, () => ({ x: Math.floor(roll() * cols), y: Math.floor(roll() * level * 0.8), ch: roll() < 0.2 ? "*" : "." }));
  const moon = { x: Math.round(cols * 0.78), y: Math.round(level * 0.24), r: Math.max(3, Math.min(6, cols / 14)) }, ship = { x: Math.round(cols * 0.45 - SHIP[0].length / 2), w: SHIP[0].length };
  let time = 0;
  const top = (x) => level - Math.round(swell.height(x) * 4 + 0.7 * Math.sin(x * 0.16 + time * 0.9) + 0.4 * Math.sin(x * 0.07 - time * 0.6));
  return {
    cols, rows, level,
    step(dt) { time += dt; swell.step(dt); },
    touch(x, y) { if (y > level - 4) swell.splash(Math.max(0, Math.min(cols - 1, x)), { wide: 2, deep: 0.9 }); },
    draw(grid) {
      grid.clear(32, 0, NIGHT);
      for (const s of stars) grid.set(s.x, s.y, s.ch, STAR, NIGHT);
      for (let y = Math.floor(moon.y - moon.r); y <= moon.y + moon.r; y++) for (let x = Math.floor(moon.x - moon.r * 2); x <= moon.x + moon.r * 2; x++) {
        const dx = (x - moon.x) / 2, dy = y - moon.y, d = Math.hypot(dx, dy);
        if (x >= 0 && x < cols && y >= 0 && d < moon.r) grid.set(x, y, Math.hypot(dx - moon.r * 0.4, dy + 1) < moon.r * 0.75 ? "." : d > moon.r - 1 ? "o" : "@", MOON, NIGHT);
      }
      for (let x = 0; x < cols; x++) {
        const h = Math.round(level - 2 - 2.5 * (1 + Math.sin(x * 0.09 + 2)) - 1.5 * Math.sin(x * 0.23));
        for (let y = h; y < level + 2; y++) grid.set(x, y, y === h ? "_" : ":", HILL, NIGHT);
      }
      // She rides on the sea under her middle.
      const at = Math.round((top(Math.max(0, ship.x + 6)) + top(Math.min(cols - 1, ship.x + 16))) / 2) - SHIP.length + 1;
      SHIP.forEach((line, j) => { for (let i = 0; i < line.length; i++) { const x = ship.x + i, ch = line[i]; if (ch !== " " && x >= 0 && x < cols && at + j >= 0) grid.set(x, at + j, ch, j >= 7 ? (ch === "o" ? LAMP : WOOD) : ch === "|" ? ROPE : ch === ">" ? 0xd8563f : SAIL, NIGHT); } });
      for (let x = 0; x < cols; x++) {
        const t = top(x);
        for (let y = Math.max(0, t); y < high; y++) {
          const deep = y - t, n = (x * 7 + y * 13 + Math.floor(time * 2 + y * 0.7) * 3) % 11, glint = Math.abs(x - moon.x) < 2 + deep * 0.35 && n < 4;
          grid.set(x, y, deep === 0 ? "~" : n < 3 ? "~" : n < 5 ? "-" : n < 7 ? "." : " ", deep === 0 ? FOAM : glint ? MOON : SEA[Math.min(SEA.length - 1, deep >> 2)], NIGHT);
        }
      }
      return grid;
    },
  };
}
