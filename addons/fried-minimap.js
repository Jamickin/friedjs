// fried-minimap.js -- optional addon: the small map in the corner that goes along with somebody.
//
// A window cut in a card that slides over the map on the table: the map is
// fried-atlas's, in any of its looks, and this is the window. Round or
// square, north up or the way one looks up, with a rim on which what lies
// further off is still pointed at.
//
//   import { createMinimap } from "./fried-minimap.js";
//   import { radar } from "./fried-atlas-looks.js";
//   const mini = createMinimap(map, { look: radar(), cols: 21, rows: 11, unit: 4, round: true });
//   // each picture: where the player is, and which way they look (degrees, 0 along x, round to the left)
//   mini.at(player.x, player.y, player.turn);
//   mini.draw(grid, grid.cols - 22, 1, { marks: [{ x: 90, y: 40, ch: "*", fg: 0xffd060, rim: true }] });
//
// `at` says whether anything would look different: only then is a new picture
// due. Runs in Node.
import { mixColor } from "./fried-grid.js";
import { createAtlas, createMapView, arrowFor } from "./fried-atlas.js";

const RAD = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SQUARE = { h: "─", v: "│", a: "┌", b: "┐", c: "└", d: "┘" };

/**
 * map: what createAtlas takes, or an atlas there is already (its tiles are then shared). cols, rows: how big it is, its rim
 * included. unit: how much of the map one character is wide. up: "north", or "ahead": the map turns, and who looks is always looking up; it
 * turns in `turns` steps to a round. round: a circle in place of a box. rim: false for none, or its characters, { h, v, a, b, c, d }.
 * north: a letter on the rim, "" for none. me: the mark in the middle ({ ch, fg }; null for none). outside: what the corners of
 * a round one are filled with (fried-grid's TRANSPARENT, on a canvas of its own); left out, they stay as they were. inside: true
 * stops it at the map's edge, so that no part of it is empty, and `me` walks to the side. What else createAtlas takes, it takes too.
 * @param {any} map
 * @param {{ look?: any, cols?: number, rows?: number, unit?: number, up?: "north" | "ahead", turns?: number, round?: boolean, rim?: any, north?: string, me?: any, outside?: number | null, inside?: boolean, least?: number, most?: number, smooth?: number | boolean, aspect?: number, atlas?: any, [more: string]: any }} options
 */
export function createMinimap(map, { look, cols = 21, rows = 11, unit = 1, up = "north", turns = 16, round = false, rim = true, north = "N", me = {}, outside = null, inside = false, least = unit / 8, most = unit * 8, smooth = 0, aspect = 2, tiles, ...rest } = /** @type {any} */ ({})) {
  if (!(Number.isInteger(cols) && Number.isInteger(rows) && cols > 4 && rows > 4)) throw new RangeError(`createMinimap({ cols, rows }): whole numbers of characters, 5 or more, and got ${cols} and ${rows}.`);
  if (up !== "north" && up !== "ahead") throw new RangeError(`createMinimap({ up }): "north" or "ahead", and got ${JSON.stringify(up)}.`);
  const atlas = map && typeof map.draw === "function" && map.source ? map : createAtlas(map, { look, aspect, most: tiles, ...rest }), edge = rim ? 1 : 0;
  const view = createMapView({ box: inside ? atlas.box : null, cols: cols - edge * 2, rows: rows - edge * 2, unit, least, most, aspect, smooth }), W = view.cols, H = view.rows;
  // What of it is map (1), and where its rim runs, each with the character for it.
  const mask = round ? new Uint8Array(W * H) : null, ring = [];
  if (mask) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5 - W / 2) / (W / 2), v = (y + 0.5 - H / 2) / (H / 2); mask[y * W + x] = u * u + v * v <= 1 ? 1 : 0; }
  const isMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (!mask || mask[y * W + x] === 1), K = typeof rim === "object" && rim ? { ...SQUARE, ...rim } : SQUARE;
  if (rim) for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    if (isMap(x, y)) continue; const l = isMap(x - 1, y), r = isMap(x + 1, y), a = isMap(x, y - 1), b = isMap(x, y + 1);
    if (!round) ring.push([x, y, y === -1 ? (x === -1 ? K.a : x === W ? K.b : K.h) : y === H ? (x === -1 ? K.c : x === W ? K.d : K.h) : K.v]);
    // (A round rim is half a character above and below the map and a whole one at its sides: as thick all round.)
    else if (l || r || a || b) ring.push([x, y, l || r ? "█" : a ? "▀" : "▄"]);
  }
  const rimInk = (L) => (round ? mixColor(L.ground, L.ink, 0.72) : L.ink);
  let heading = 0, looks = false, said = "", X = 0, Y = 0;
  const frame = { i: 0, j: 0, unit: 1, rx: 1, ry: 0, fx: 0, fy: 1 };
  const M = { atlas, view, cols, rows, at, draw, hit, zoom, get unit() { return view.unit; }, set unit(u) { view.zoomTo(u); said = ""; }, get up() { return up; }, set up(v) { up = v === "ahead" ? "ahead" : "north"; face(); } };
  return M;

  function face() { const step = 360 / Math.max(4, turns); view.turn = up === "ahead" ? Math.round((90 - heading) / step) * step : 0; }
  /**
   * Who it goes with is here now, and looks that way (left out: it shows no way). True when the picture would be another:
   * then draw it. Marks that move by themselves are the game's to know of.
   */
  function at(x, y = 0, turn = undefined) {
    if (!Number.isFinite(x + y)) return false; X = x; Y = y; looks = Number.isFinite(turn); if (looks) heading = turn; face(); view.look(x, y); view.frame(frame);
    const now = `${frame.i}:${frame.j}:${frame.unit}:${view.turn}:${looks ? arrowFor(heading, view.turn) : ""}:${atlas.source.stamp}`, due = now !== said || atlas.last.left > 0; said = now; return due;
  }
  /** `by` times closer: 2 is twice as large. */
  function zoom(by) { view.zoom(by); said = ""; return M; }
  /**
   * Draws it with its top left corner at (x, y). marks, trails, names, places, time: as atlas.draw takes them; a mark with
   * `rim: true` that lies outside is pointed at from the rim. Returns false while there are tiles to come.
   */
  function draw(grid, x = 0, y = 0, { marks = null, trails = null, names = false, places = null, time = 0 } = {}) {
    const L = atlas.look, all = marks ? marks.slice() : [], x0 = x + edge, y0 = y + edge;
    if (me) all.push({ x: X, y: Y, up: Y, turn: looks ? heading : undefined, ch: looks ? undefined : "●", ...me });
    if (round && outside !== null) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (!isMap(i - edge, j - edge)) grid.set(x + i, y + j, " ", 0, outside);
    const done = atlas.draw(grid, view, { x: x0, y: y0, mask, marks: all, trails, names, places, time });
    const ground = round && outside !== null ? outside : L.ground;
    for (const [i, j, ch] of ring) grid.set(x0 + i, y0 + j, ch, rimInk(L), round ? (outside ?? undefined) : ground);
    if (!rim) return done;
    if (north && !atlas.source.side) { const a = (90 + view.turn) * RAD; on(grid, x0, y0, Math.cos(a), Math.sin(a), north, L.mark ?? L.ink, ground); }
    if (marks) for (const m of marks) {
      if (!m?.rim || m.hidden || !Number.isFinite(m.x)) continue; const [cx, cy] = view.to(m.x, atlas.source.side ? m.up ?? 0 : m.y ?? 0); if (isMap(Math.floor(cx), Math.floor(cy))) continue;
      const dx = cx - W / 2, dy = -(cy - H / 2) * aspect; on(grid, x0, y0, dx, dy, m.far ?? arrowFor(Math.atan2(dy, dx) / RAD), m.fg ?? L.mark ?? L.ink, ground);
    }
    return done;
  }
  // A character on the rim, where it is crossed on the way from the middle to (dx, dy), up being more.
  function on(grid, x0, y0, dx, dy, ch, fg, bg) {
    dy /= aspect; const w = W / 2 + 0.5, h = H / 2 + 0.5, k = round ? 1 / Math.sqrt((dx / w) ** 2 + (dy / h) ** 2) : Math.min(w / Math.abs(dx || 1e-9), h / Math.abs(dy || 1e-9)); if (!Number.isFinite(k)) return;
    const px = W / 2 + dx * k - 0.5, py = H / 2 - dy * k - 0.5; let best = null, least = Infinity; for (const q of ring) { const d = (q[0] - px) ** 2 + ((q[1] - py) * aspect) ** 2; if (d < least) { least = d; best = q; } }
    if (best) grid.set(x0 + best[0], y0 + best[1], ch, round ? atlas.look.ground : fg, round ? fg : bg);
  }
  /** Which spot of the map lies under a character of it, counted from its corner: [x, y], or null beside it. */
  function hit(cx, cy) { const i = Math.floor(cx) - edge, j = Math.floor(cy) - edge; return isMap(i, j) ? view.at(clamp(cx - edge, 0, W), clamp(cy - edge, 0, H)) : null; }
}
