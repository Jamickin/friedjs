// A small invented town between a hill and a lake, as plain data in the format of fried's maps: nothing here draws.
// 480 m from west to east, 640 m from south to north. x runs east, y north.
const W = 480, H = 640, STEP = 20;
const bump = (x, y, cx, cy, r, high) => { const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); return d < 1 ? high * (1 - d) * (1 - d) : 0; };
const land = (x, y) => 12 + bump(x, y, 120, 560, 260, 74) + bump(x, y, 330, 620, 190, 40) + bump(x, y, 470, 330, 150, 22) + bump(x, y, 20, 320, 150, 18) - bump(x, y, 330, 90, 210, 13);
const nx = W / STEP + 1, ny = H / STEP + 1, h = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h.push(Math.round(land(i * STEP, j * STEP) * 10));

const lines = [
  { id: "river", kind: "river", name: "Kingfisher", wide: 11, points: [[216, 640], [222, 566], [250, 500], [262, 430], [286, 372], [300, 300], [296, 226], [312, 168]] },
  { id: "valley", kind: "highway", name: "Valley Road", wide: 11, points: [[0, 262], [70, 268], [140, 284], [230, 290], [300, 288], [380, 274], [480, 282]] },
  { id: "church-street", kind: "street", name: "Church Street", wide: 7, points: [[88, 270], [92, 340], [96, 430], [112, 476]] },
  { id: "mill-street", kind: "street", name: "Mill Street", wide: 7, points: [[96, 408], [160, 404], [212, 400]] },
  { id: "school-street", kind: "street", name: "School Street", wide: 7, points: [[93, 346], [170, 348], [226, 352]] },
  { id: "station-street", kind: "street", name: "Station Street", wide: 7, points: [[160, 404], [166, 348], [162, 287], [158, 196]] },
  { id: "market-lane", kind: "street", name: "Market Lane", wide: 6, points: [[212, 400], [226, 352], [224, 290]] },
  { id: "lake-street", kind: "street", name: "Lake Street", wide: 7, points: [[392, 274], [388, 226], [372, 190]] },
  { id: "farm-street", kind: "street", name: "Farm Street", wide: 6, points: [[360, 278], [366, 350], [400, 410], [448, 424]] },
  { id: "rails", kind: "railway", wide: 4, points: [[0, 176], [90, 184], [180, 186], [224, 160], [230, 90], [204, 0]] },
  { id: "hill-path", kind: "path", wide: 2, points: [[112, 476], [150, 500], [128, 530], [84, 536], [100, 566], [130, 572]] },
  { id: "wood-path", kind: "path", wide: 2, points: [[212, 400], [244, 424], [262, 430], [300, 448], [330, 500], [318, 560], [336, 610]] },
  { id: "shore-path", kind: "path", wide: 2, points: [[158, 196], [200, 212], [262, 196], [296, 200], [312, 190], [372, 190], [424, 160], [440, 100]] },
];
const areas = [
  { id: "hill", stuff: "meadow", poly: [[0, 486], [60, 470], [150, 462], [220, 480], [250, 520], [224, 566], [216, 640], [0, 640]] },
  { id: "low", stuff: "meadow", poly: [[240, 0], [480, 0], [480, 256], [440, 250], [330, 232], [236, 176]] },
  { id: "lake", stuff: "lake", name: "Glass Lake", poly: [[262, 40], [300, 20], [370, 24], [418, 58], [424, 112], [396, 158], [346, 176], [300, 172], [262, 140], [250, 90]] },
  { id: "beach", stuff: "beach", poly: [[346, 176], [396, 158], [424, 112], [436, 118], [408, 172], [352, 188]] },
  { id: "north-wood", stuff: "forest", name: "Owl Wood", poly: [[290, 430], [350, 420], [392, 450], [420, 520], [404, 610], [350, 640], [280, 640], [262, 560], [270, 480]] },
  { id: "west-wood", stuff: "forest", poly: [[0, 420], [40, 410], [64, 450], [56, 520], [30, 560], [0, 566]] },
  { id: "south-wood", stuff: "forest", poly: [[0, 40], [60, 20], [120, 40], [130, 96], [80, 130], [20, 120], [0, 110]] },
  { id: "park", stuff: "park", name: "Green", box: [102, 292, 154, 340] },
  { id: "square", stuff: "square", box: [174, 358, 212, 392] },
  { id: "field-1", stuff: "field", box: [380, 300, 452, 352], turn: 4 }, { id: "field-2", stuff: "field", box: [390, 356, 470, 398], turn: 4 }, { id: "field-3", stuff: "field", box: [10, 200, 76, 246], turn: 3 },
  { id: "top", stuff: "rock", at: [122, 566], r: 24 },
];
// Houses by the streets, 17 m apart, where nothing else is.
const size = { house: { w: 11, d: 9, h: 5 }, church: { w: 24, d: 14, h: 22 }, mill: { w: 18, d: 16, h: 12 }, station: { w: 40, d: 11, h: 7 }, school: { w: 30, d: 14, h: 8 }, shop: { w: 16, d: 12, h: 6 }, farm: { w: 26, d: 14, h: 8 }, tree: { w: 5, d: 5, h: 7 }, bridge: { w: 1, d: 1, h: 1 } };
const props = [
  { id: "church", kind: "church", name: "Church", x: 74, y: 446, turn: 8 }, { id: "mill", kind: "mill", name: "Mill", x: 240, y: 396, turn: 20 }, { id: "station", kind: "station", name: "Station", x: 158, y: 172, turn: 0 },
  { id: "school", kind: "school", name: "School", x: 128, y: 374, turn: 0 }, { id: "shop", kind: "shop", name: "Shop", x: 194, y: 332, turn: 2 }, { id: "farm", kind: "farm", name: "Farm", x: 432, y: 444, turn: 10 },
];
const near = (x, y, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x0 - dx * t, y - y0 - dy * t); };
const free = (x, y) => lines.every((l) => l.points.every((p, i) => !i || near(x, y, ...l.points[i - 1], ...p) > l.wide / 2 + 7)) && props.every((p) => Math.hypot(p.x - x, p.y - y) > (size[p.kind].w + 15) / 2) && !(x > 100 && x < 156 && y > 290 && y < 342) && !(x > 172 && x < 214 && y > 356 && y < 394);
for (const l of lines) if (l.kind === "street") for (let i = 1; i < l.points.length; i++) {
  const [ax, ay] = l.points[i - 1], [bx, by] = l.points[i], long = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / long, uy = (by - ay) / long;
  for (let s = 12; s < long - 8; s += 17) for (const side of [-1, 1]) { const o = side * (l.wide / 2 + 9), x = ax + ux * s - uy * o, y = ay + uy * s + ux * o; if (free(x, y)) props.push({ id: `${l.id}-${i}-${s}-${side}`, kind: "house", x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, turn: Math.round(Math.atan2(uy, ux) * 180 / Math.PI) }); }
}
for (const [x, y] of [[112, 300], [122, 322], [140, 304], [146, 330], [108, 334], [132, 296], [436, 200], [452, 232], [60, 300], [36, 340], [52, 380], [240, 330], [330, 330], [340, 380], [300, 250], [420, 250], [250, 250], [60, 150], [180, 130], [200, 60], [150, 90]]) props.push({ id: `tree-${x}-${y}`, kind: "tree", x, y });

export const TOWN = {
  fried: "map 1", name: "Kingfisher Falls", unit: "m", form: "land", size: [0, 0, W, H], kinds: size,
  ground: { stuff: "earth", grid: [0, 0, nx, ny, STEP], h, times: 0.1 }, areas, lines, props,
};
/** What this map's own words mean to fried-atlas, where it doesn't know them. */
export const WORDS = { bridge: null, farm: "building", shop: "building" };

// Whoever walks goes by this: squares of 8 m, where a street is the quickest and water can't be crossed but by a street or a path.
const CELL = 8, NX = W / CELL, NY = H / CELL;
export function createWays(atlasSort) {
  const cost = new Uint8Array(NX * NY); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) cost[j * NX + i] = atlasSort((i + 0.5) * CELL, (j + 0.5) * CELL);
  const cell = (x, y) => { let i = Math.max(0, Math.min(NX - 1, Math.floor(x / CELL))), j = Math.max(0, Math.min(NY - 1, Math.floor(y / CELL))); for (let r = 0; r < 20; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r && i + a >= 0 && j + b >= 0 && i + a < NX && j + b < NY && cost[(j + b) * NX + i + a]) return (j + b) * NX + i + a; return j * NX + i; };
  return function way(x0, y0, x1, y1) {
    const from = cell(x0, y0), to = cell(x1, y1), best = new Int32Array(NX * NY).fill(1e9), back = new Int32Array(NX * NY).fill(-1), line = [[to]]; best[to] = 0;
    for (let d = 0; d < line.length; d++) for (const k of line[d] ?? []) {
      if (best[k] !== d) continue; if (k === from) { d = line.length; break; } const x = k % NX, y = (k / NX) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = x + a, v = y + b, q = v * NX + u; if ((!a && !b) || u < 0 || v < 0 || u >= NX || v >= NY || !cost[q]) continue; const e = d + cost[q] * (a && b ? 7 : 5); if (e < best[q]) { best[q] = e; back[q] = k; (line[e] ??= []).push(q); } }
    }
    if (best[from] === 1e9) return []; const out = [[x0, y0]]; for (let k = back[from]; k >= 0; k = back[k]) out.push([(k % NX + 0.5) * CELL, (((k / NX) | 0) + 0.5) * CELL]); return out;
  };
}
/** How hard ground is to cross, by its sort's name: 0 not at all. */
export const COST = { water: 0, building: 0, wall: 0, road: 1, main: 1, path: 1, rail: 3, trees: 5 };
