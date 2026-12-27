// fried-gilt.js -- optional addon: fried's own look for a UI, carved in characters.
//
// The screen of an old role-playing game: every box in a worked frame, bars that
// fill with liquid, marks cut like stones, and behind it all a faint wall of
// knotwork. All of it is characters: fried-ornate's shapes, shaded into glyphs
// and drawn once each onto a small picture. CSS then does the rest (a frame is a
// `border-image`), so a page of a hundred cards costs no canvas, nothing changes
// size, and scrolling draws nothing.
//
//   const gilt = createGilt({ inks, lit, ground });   // colours, 0xRRGGBB, dark to bright
//   gilt.apply();                                     // puts the pictures on the page
//   ui("section", { "data-frame": "medium" }, [...]);
//
// `giltRules()` are the rules that use them, for a stylesheet of yours: [data-frame]
// (heavy, medium, light, lit, solid, plaque, tag, seal) and [data-mark] (go, more, less, x).
// `gauge` draws a bar, `wallPart` the wall. The shapes themselves are plain data
// (`frameMetal`, `markMetal`, `wallMetal`...), worked out in Node as well.
import { createGrid, createGridRenderer, mixColor, TRANSPARENT } from "./fried-grid.js";
import { createRelief, curve, paintRelief, scroll } from "./fried-ornate.js";

// A frame's corner and the piece of edge that repeats between two of them, and how
// far it stands out over the box's own edge (CSS pixels).
export const GILT_FRAMES = {
  heavy: { corner: 24, edge: 14, over: 5 },     // what speaks, the big things
  medium: { corner: 18, edge: 12, over: 3 },    // cards and pop-ups
  light: { corner: 10, edge: 12, over: 1 },     // rows, buttons, fields
  plaque: { corner: 18, edge: 12, over: 2 },    // a plate with pointed ends, for the one thing to press
  tag: { corner: 6, edge: 8, over: 1 },         // a word or two: a status, a kind, a count
  seal: { corner: 8, edge: 8, over: 3 },        // a person's initials: rounded, as a signet ring's face
};

// A frame as small as it goes: four corners and one piece of each edge.
export function frameMetal(weight, ornate = true) {
  const { corner: c, edge } = GILT_FRAMES[weight], side = c * 2 + edge, mid = side / 2, m = createRelief(side, side);
  // A bar along the top and down the left side; the mirrors make the rest.
  const bar = (at, r, from = at) => {
    m.stroke([[from, at], [mid + 1, at]], { r });
    m.stroke([[at, from], [at, mid + 1]], { r });
  };
  if (weight === "tag") {
    // As thin as it can be and still be metal, a stone on each corner: small words sit in it.
    bar(2, 1.2);
    if (ornate) m.dome(2.6, 2.6, 2.8, { high: 1.6 });
  } else if (weight === "seal") {
    // Its corners are a quarter of a circle each, and a stud holds the middle of every side.
    m.stroke([[mid + 1, 2.4], [c + 2.4, 2.4], ...Array.from({ length: 7 }, (_, i) => {
      const a = Math.PI * (1.5 - i / 12), r = c;
      return /** @type {[number, number]} */ ([c + 2.4 + Math.cos(a) * r, c + 2.4 + Math.sin(a) * r]);
    }), [2.4, c + 2.4], [2.4, mid + 1]], { r: 1.9 });
    if (ornate) m.dome(mid, 2.4, 2.6, { high: 1.6 }).dome(2.4, mid, 2.6, { high: 1.6 });
  } else if (weight === "light") {
    bar(2, 1.7);
    if (ornate) m.dome(3.4, 3.4, 3.4).dome(3.4, 3.4, 1.5, { high: 1.9 });
  } else if (weight === "plaque") {
    // Its corners are cut off, with a stone in each cut.
    m.stroke([[2.5, mid + 1], [2.5, 13], [13, 2.5], [mid + 1, 2.5]], { r: 2.1 });
    m.stroke([[7, mid + 1], [7, 15], [15, 7], [mid + 1, 7]], { r: 0.9 });
    if (ornate) m.gem(6.5, 6.5, 6, 6, { high: 1.8 });
  } else if (weight === "medium") {
    bar(3, 2.1);
    if (ornate) {
      // A boss on the corner, a leaf curling off it along each side.
      m.stroke(curve([7, 4], [13, 3], [17, 6], [14, 9.5], [11.5, 7.5]), { r: 2, to: 1.1 });
      m.stroke(curve([4, 7], [3, 13], [6, 17], [9.5, 14], [7.5, 11.5]), { r: 2, to: 1.1 });
      m.dome(5.2, 5.2, 5.2).dome(5.2, 5.2, 3, { cut: true, high: 0.8 }).dome(5.2, 5.2, 2.2, { high: 1.9 });
    }
  } else {
    bar(4, 2.6);
    if (ornate) {
      // Pearls along the edge (seven pixels apart: two to a piece), a thin line inside.
      for (let x = mid - 3.5; x > 16; x -= 7) m.dome(x, 4, 3.1, { high: 1.6 }).dome(4, x, 3.1, { high: 1.6 });
      m.stroke(curve([9, 6], [17, 5], [23, 8], [21, 13.5], [16.5, 13], [16.5, 10]), { r: 2.5, to: 1.1 });
      m.stroke(curve([6, 9], [5, 17], [8, 23], [13.5, 21], [13, 16.5], [10, 16.5]), { r: 2.5, to: 1.1 });
      m.gem(7.2, 7.2, 7.4, 7.4, { high: 1.7 });
    }
  }
  return m.mirror().mirror(true);
}

// A bar that repeats along an edge (a footer's top), strung with pearls.
export const GILT_BAR = { wide: 14, tall: 8 };
export function barMetal(ornate = true) {
  const m = createRelief(GILT_BAR.wide, GILT_BAR.tall);
  m.stroke([[-4, 3], [GILT_BAR.wide + 4, 3]], { r: 2.6 });
  if (ornate) for (const x of [3.5, 10.5]) m.dome(x, 3, 3, { high: 1.5 });
  return m;
}

// A line under a heading: thin at its ends, a stone in its middle.
export function ruleMetal(width, tall = 9) {
  const m = createRelief(width, tall), y = tall / 2, mid = width / 2;
  m.stroke([[2, y], [mid, y]], { r: 0.8, to: 2 });
  m.dome(mid - 14, y, 2.6, { high: 1.5 }).stroke(curve([mid - 26, y], [mid - 22, y - 5], [mid - 16, y - 4], [mid - 12, y]), { r: 1.4 });
  return m.gem(mid, y, 8, y, { high: 1.6 }).mirror();
}

// The marks a row ends with, as cut stones: go (a chevron), more (a cross), less (a bar), x.
export const GILT_MARK = { wide: 22, tall: 24 };
export function markMetal(kind) {
  const { wide: w, tall: h } = GILT_MARK, m = createRelief(w, h), x = w / 2, y = h / 2;
  if (kind === "go") {
    // Two, the one behind thinner: it points the way.
    m.stroke([[5, 4], [10.5, y]], { r: 1.2, to: 1.8 }).stroke([[10.5, y], [5, h - 4]], { r: 1.8, to: 1.2 });
    m.stroke([[10, 2.5], [18, y]], { r: 2, to: 3.4 }).stroke([[18, y], [10, h - 2.5]], { r: 3.4, to: 2 });
    return m;
  }
  if (kind === "x") {
    m.stroke([[4, 5], [w - 4, h - 5]], { r: 2.6 }).stroke([[w - 4, 5], [4, h - 5]], { r: 2.6 });
    return m.dome(x, y, 3.6, { high: 1.4 });
  }
  m.gem(3, y, 3, 4.4, { high: 1.6 }).gem(w - 3, y, 3, 4.4, { high: 1.6 }).stroke([[3, y], [w - 3, y]], { r: 2.4 });
  if (kind === "more") m.gem(x, 3, 4, 3.4, { high: 1.6 }).gem(x, h - 3, 4, 3.4, { high: 1.6 }).stroke([[x, 3], [x, h - 3]], { r: 2.4 });
  return m.dome(x, y, 4.4, { high: 1.2 });
}

// ---- knotwork

// One strand of a knot, as points with a height (x, y, z): where z is over 0 it goes
// over what it crosses, and a little is taken out either side of it so the eye sees that.
export function weave(relief, strands, { r = 2.4, gap = 1.8, high = 1 } = {}) {
  const runs = [];
  for (const points of strands) {
    relief.stroke(points, { r, high });
    let run = [];
    for (const p of points) {
      if (p[2] > 0.25) run.push(p);
      else if (run.length) { runs.push(run); run = []; }
    }
    if (run.length) runs.push(run);
  }
  for (const run of runs) {
    if (run.length < 2) continue;
    const cut = Math.floor(run.length * 0.22);
    relief.stroke(run.slice(cut, run.length - cut), { r: r + gap, high: 40, cut: true });
    relief.stroke(run, { r, high });
  }
  return relief;
}

// A plait of `count` strands down from y0 to y1 round x, `wide` across, crossing every `turn` pixels.
export function plait(x, y0, y1, { wide = 9, turn = 26, count = 2 } = {}) {
  return Array.from({ length: count }, (_, k) => {
    const out = [], n = Math.ceil((y1 - y0) / 2.5);
    for (let i = 0; i <= n; i++) {
      const y = y0 + (y1 - y0) * i / n, a = Math.PI * (y / turn) + Math.PI * 2 * k / count;
      out.push([x + Math.sin(a) * wide, y, count === 2 ? Math.cos(a) : Math.sin(2 * a)]);
    }
    return out;
  });
}

// A knot in one endless strand round (x, y), `size` to its farthest: three loops or more.
export function knot(x, y, size, loops = 3) {
  const out = [], n = 60 * loops;
  if (loops === 3) {
    for (let i = 0; i <= n; i++) {
      const t = Math.PI * 2 * i / n;
      out.push([x + (Math.sin(t) + 2 * Math.sin(2 * t)) * size / 3, y - (Math.cos(t) - 2 * Math.cos(2 * t)) * size / 3, -Math.sin(3 * t)]);
    }
    return [out];
  }
  // (A ring plaited of itself: three times round, in and out `loops` times.)
  for (let i = 0; i <= n; i++) {
    const t = Math.PI * 6 * i / n + Math.PI / 2, q = loops * (t - Math.PI / 2) / 3;
    const far = size * (0.66 + 0.34 * Math.cos(q));
    out.push([x + Math.cos(t) * far, y - Math.sin(t) * far, Math.sin(q)]);
  }
  return [out];
}

// The wall: `width` wide, a strip `tall` (GILT_WALL) that follows on from the one before and
// into the one after. Left and right are each other's mirror. A plait climbs each
// side, a branch grows in from it, with leaves and a curl at its end, and where the two meet
// hangs a knot, another in each of the three strips. Meant to be drawn very faintly.
export const GILT_WALL = { tall: 336, parts: 3 };
export function wallMetal(width, part = 0) {
  const { tall } = GILT_WALL, m = createRelief(width, tall), mid = width / 2, x = 20, r = 3.8;
  // A leaf, from its stalk: a blade with a rib cut down it.
  const leaf = (px, py, a, long) => {
    const [dx, dy] = [Math.cos(a) * long, Math.sin(a) * long];
    m.stroke([[px, py], [px + dx * 0.45, py + dy * 0.45]], { r: 1.6, to: long * 0.2 });
    m.stroke([[px + dx * 0.45, py + dy * 0.45], [px + dx, py + dy]], { r: long * 0.2, to: 0.6 });
    m.stroke([[px + dx * 0.3, py + dy * 0.3], [px + dx * 0.8, py + dy * 0.8]], { r: 1.2, cut: true });
  };
  const along = (points, from, step, long) => {
    for (let i = from; i < points.length - 2; i += step) {
      const [px, py] = points[i], [qx, qy] = points[i + 1], a = Math.atan2(qy - py, qx - px);
      leaf(px, py, a - 0.95, long);
      leaf(px, py, a + 0.95, long * 0.85);
    }
  };
  // The great branch, up to the knot; a tendril over it, and one under, each ending in a curl.
  const stem = curve([x + 14, tall - 34], [mid * 0.62, tall - 34], [mid * 0.34, tall * 0.56], [mid * 0.7, tall * 0.44]);
  along(stem, 4, 4, 30);
  m.stroke(stem, { r: 4.8, to: 2.6 });
  const big = Math.min(30, mid * 0.2), [sx, sy] = [mid * 0.44, tall * 0.17];
  const up = curve([x + 12, tall * 0.62], [mid * 0.3, tall * 0.5], [mid * 0.1, tall * 0.26], [sx - big, sy]);
  along(up, 6, 6, 20);
  m.stroke(up, { r: 3.8, to: 3.2 }).stroke(scroll(sx, sy, big, 5, part % 2 ? 1.9 : 2.2, 0.5), { r: 3.4, to: 1.8 });
  m.dome(sx, sy, 5, { high: 1.4 });
  const [lx, ly, lr] = [mid * 0.7, tall * 0.78, big * 0.72];
  m.stroke(curve(stem[4], [mid * 0.5, tall * 0.98], [lx - lr, ly + 34], [lx - lr, ly]), { r: 3.4, to: 2.8 });
  m.stroke(scroll(lx, ly, lr, 4, 1.7, 0.5), { r: 3, to: 1.6 }).dome(lx, ly, 4, { high: 1.4 });
  // The plait at the side, over the ends of what grows from it. (28 pixels to a crossing, twelve
  // of them to a strip, so strips join.)
  m.clearBox(0, 0, x + 16, tall);
  weave(m, plait(x, -8, tall + 8, { wide: 11, turn: 28 }), { r, gap: 2.4 });
  m.mirror();
  // What's in the middle isn't mirrored: what goes over on one side goes under on the other.
  const size = Math.min(56, width * 0.155), y = tall * 0.4;
  m.clearCircle(mid, y, size + 16);
  weave(m, knot(mid, y, size, [3, 4, 5][part % 3]), { r: size > 48 ? 4.2 : 3.4, gap: 2.4 });
  m.ring(mid, y, size + 12, 3.2);
  // Two shoots that cross under it, into the next strip's knot.
  const arm = (way) => curve([mid + way * 30, tall * 0.93], [mid + way * 30, tall * 0.78], [mid - way * 34, tall * 0.82], [mid - way * 16, tall * 0.66]).map(([px, py]) => [px, py, way]);
  weave(m, [arm(-1), arm(1)], { r: 3, gap: 2.2 });
  for (const way of [-1, 1]) leaf(mid + way * 16, tall * 0.665, -Math.PI / 2 + way * 0.7, 24), leaf(mid + way * 30, tall * 0.93, Math.PI / 2 + way * 0.5, 20);
  return m;
}

// ---- drawing

const FONT = "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";

// Draws a sheet of metal on a canvas in `inks` (dark to bright), each on a dark of its own
// (`dark`: how much of the ink is in it; null for none). `cell` is a character's width in CSS
// pixels, half its height, and is whole pixels of the screen, so round things are round.
// `at`: how far down the canvas it goes (a tall picture drawn a part at a time).
// Returns { cell, ratio }, a cell's width and the ratio in pixels, or null with nothing to draw on.
export function drawMetal(canvas, metal, { inks, ground = 0, cell = 2, dark = 0.24, ratio = Math.min(3, globalThis.devicePixelRatio || 1), font = FONT, weight = "700", open = false }) {
  if (typeof canvas.getContext !== "function" || !canvas.getContext("2d")) return null;
  const cw = Math.max(2, Math.round(cell * ratio)), ch = cw * 2;
  const cols = Math.ceil(metal.width * ratio / cw - 1e-6), rows = Math.ceil(metal.height * ratio / ch - 1e-6);
  // (Exactly the cells that are drawn: the last ones may go a little past the sheet.)
  const cells = metal.shade({ cell: [cw / ratio, ch / ratio], inks: inks.length, cols, rows, open });
  const grid = createGrid(cols, rows);
  grid.clear(32, 0, TRANSPARENT);
  paintRelief(grid, cells, inks, dark === null ? undefined : inks.map((c) => mixColor(ground, c, dark)));
  const renderer = createGridRenderer({ canvas, font, weight, alpha: true, fill: 1.3 });
  renderer.resize(cols, rows, cols * cw / ratio, rows * ch / ratio, ratio);
  renderer.draw(grid);
  // (It's never drawn again at this size: nothing is kept for it.)
  renderer.destroy();
  return { cell: cw, ratio };
}

// A sheet of metal as a picture for CSS: { url, wide, tall, cell, ratio }, or null where
// nothing can be drawn (a test, a server).
export function metalPicture(metal, look) {
  try {
    const canvas = document.createElement("canvas"), drawn = drawMetal(canvas, metal, look);
    if (!drawn || !canvas.width || !canvas.toDataURL) return null;
    return { ...drawn, wide: canvas.width / drawn.ratio, tall: canvas.height / drawn.ratio, url: `url(${canvas.toDataURL()})` };
  } catch { return null; }
}

const FILL = "%#*#%*#%";
// The border-image of a frame, its corners whole characters. `solid`: [colour, ground] to
// fill the box too, with rows of characters.
export function framePicture(weight, look, { ornate = true, solid = null } = {}) {
  const { corner, over } = GILT_FRAMES[weight], metal = frameMetal(weight, ornate);
  try {
    const canvas = document.createElement("canvas"), pic = drawMetal(canvas, metal, look);
    if (!pic || !canvas.width || !canvas.toDataURL) return null;
    if (solid) {
      const c = canvas.getContext("2d"), cw = Math.round(5 * pic.ratio), ch = Math.round(9 * pic.ratio), inset = Math.round((over + 2) * pic.ratio);
      c.globalCompositeOperation = "destination-over";
      c.font = `700 ${Math.round(9 * pic.ratio)}px ${FONT}`;
      c.textAlign = "center"; c.textBaseline = "middle";
      const hex = (v) => "#" + v.toString(16).padStart(6, "0");
      c.save();
      c.beginPath(); c.rect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2); c.clip();
      for (let y = 0; y * ch < canvas.height; y++) for (let x = 0; x * cw < canvas.width; x++) {
        const k = (x * 3 + y * 5) % FILL.length;
        c.fillStyle = hex(mixColor(solid[1], solid[0], 0.86 + 0.14 * (k % 3) / 2));
        c.fillText(FILL[k], (x + 0.5) * cw, (y + 0.5) * ch);
      }
      c.fillStyle = hex(mixColor(solid[1], solid[0], 0.72));
      c.fillRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2);
      c.restore();
    }
    const across = Math.round(corner * pic.ratio / pic.cell) * pic.cell, down = Math.round(corner * pic.ratio / pic.cell / 2) * pic.cell * 2;
    return `url(${canvas.toDataURL()}) ${down} ${across}${solid ? " fill" : ""} / ${down / pic.ratio}px ${across / pic.ratio}px / ${over}px round`;
  } catch { return null; }
}

// The look: every picture in one set of colours, as custom properties on `scope`.
//   inks, lit: the metal, and the same metal lit (what's picked), dark to bright
//   ground: what's behind it; solid: the colour of a filled button
//   ornate: false for the plain frames
export function createGilt({ inks, lit = inks, ground = 0, solid = lit[Math.floor(lit.length / 2)], ornate = true, cell = 2 }) {
  const look = { inks, ground, cell }, litLook = { inks: lit, ground, cell };
  // The custom properties, as CSS declarations; "" where nothing can be drawn.
  function vars() {
    const out = [], put = (name, value) => { if (value) out.push(`--${name}:${value}`); };
    for (const weight of Object.keys(GILT_FRAMES)) put(`frame-${weight}`, framePicture(weight, look, { ornate }));
    put("frame-lit", framePicture("light", litLook, { ornate }));
    put("frame-solid", framePicture("light", litLook, { ornate, solid: [solid, ground] }));
    const bar = metalPicture(barMetal(ornate), look);
    if (bar) put("foot-bar", `${bar.url} 50% 0/${bar.wide}px auto repeat-x`);
    if (ornate) {
      for (const kind of ["go", "more", "less", "x"]) {
        const pic = metalPicture(markMetal(kind), { ...(kind === "go" ? litLook : look), cell: 1.5 });
        if (pic) put(`mark-${kind}`, `${pic.url} center/${pic.wide}px auto no-repeat`);
      }
      const rule = metalPicture(ruleMetal(132), look);
      if (rule) put("rule", `${rule.url} center/${rule.wide}px auto no-repeat`);
    }
    return out.join(";");
  }
  return {
    vars,
    // Puts them on the page, in one style element that a new set of colours replaces.
    // Returns whether anything could be drawn.
    apply(scope = ":root", id = "fried-gilt") {
      const text = vars();
      if (!text) return false;
      const el = document.getElementById(id) ?? document.createElement("style");
      el.id = id;
      el.textContent = `${scope}{${text}}`;
      document.head.appendChild(el);
      return true;
    },
    // One strip of the wall on a canvas (GILT_WALL.parts of them, one under another), very
    // faint: `strength` is how far from the ground its brightest ink is.
    wallPart(canvas, width, part, { strength = 0.36, ratio = Math.min(2, Math.ceil(globalThis.devicePixelRatio || 1)) } = {}) {
      // (A whole number of pixels to a character, and of characters to a strip: they join.)
      return drawMetal(canvas, wallMetal(width, part), { ground, ratio, dark: null, open: true, cell: 2, inks: inks.map((c, i) => mixColor(ground, c, strength * (0.35 + 0.65 * i / (inks.length - 1)))) });
    },
  };
}

// The rules that use the pictures. `scope` is where they hold, `drawn` where the marks have
// been drawn (put an attribute there once `apply` says so): until then, or with nothing to
// draw on, a box keeps a plain line and a mark its own characters.
export const giltRules = (scope = ".gilt", drawn = scope) => [
  `${scope} [data-frame]{border:1px solid var(--edge,currentColor);border-radius:0}`,
  ...["heavy", "medium", "light", "lit", "solid", "plaque", "tag", "seal"].map((w) => `${scope} [data-frame][data-frame=${w}]{border-image:var(--frame-${w},none)}`),
  // (A word's own frame takes no room in its line: without a drawing it's the words alone.)
  `${scope} :is([data-frame=tag],[data-frame=seal]){border-width:0}`,
  `${drawn} [data-mark]{flex:none;display:inline-block;width:${GILT_MARK.wide}px;height:${GILT_MARK.tall}px;font-size:0;background:var(--mark-go)}`,
  ...["more", "less", "x"].map((k) => `${drawn} [data-mark=${k}]{background:var(--mark-${k})}`),
].join("");

// ---- letters

// A name in worked metal: `text` in a bold letter with feet, raised and lit like the rest.
// size: the letters' height in CSS pixels; most: the widest it may be (they get smaller).
// Needs a browser (it asks a canvas for the letters' shape); null without one.
export function letterMetal(text, { size = 44, most = Infinity, font = "Georgia, 'Noto Serif', 'Times New Roman', serif", least = 20 } = {}) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"), c = canvas.getContext?.("2d", { willReadFrequently: true });
  if (!c || !text) return null;
  const face = (px) => `700 ${px}px ${font}`, pad = 4;
  let px = size;
  c.font = face(px);
  const wide = c.measureText(text).width;
  if (wide + pad * 2 > most) px = Math.floor(px * (most - pad * 2) / wide);
  if (px < least) return null;
  c.font = face(px);
  const w = Math.ceil(c.measureText(text).width) + pad * 2, h = Math.ceil(px * 1.3);
  canvas.width = w; canvas.height = h;
  c.font = face(px); c.textBaseline = "alphabetic"; c.fillStyle = "#fff";
  c.fillText(text, pad, Math.round(px * 0.98));
  const rgba = c.getImageData(0, 0, w, h).data, m = createRelief(w, h), z = m.z, ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = rgba[i * 4 + 3] > 110 ? 1 : 0;
  // Each pixel stands as high as it is far from the letter's edge, up to a flat top: a bevel.
  const top = Math.max(2, px * 0.075);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ink[y * w + x]) continue;
    let d = top;
    for (let v = -Math.ceil(top); v <= top; v++) for (let u = -Math.ceil(top); u <= top; u++) {
      const q = Math.hypot(u, v);
      if (q < d && !(ink[(y + v) * w + x + u] && x + u >= 0 && x + u < w && y + v >= 0 && y + v < h)) d = q;
    }
    z[y * w + x] = 0.6 + d * 1.1;
  }
  return m;
}

// ---- a bar

// How a bar's liquid looks at a cell: brighter at its top and at its edge, uneven like water.
const DROPS = ".:-=+*%#@";
// A bar `cols` by `rows` characters filled to `fill` (0..1), as cells for a grid: end stones,
// a rail over and under, and between them liquid in `ink` (0xRRGGBB) up to where it's got to.
// `tick` moves its surface; leave it for one that's still.
export function paintGauge(grid, { fill, ink, inks, ground = 0, tick = 0 }) {
  const { cols, rows } = grid, n = Math.max(0, Math.min(1, fill)) * (cols - 4), metal = (i) => inks[Math.min(inks.length - 1, i)];
  grid.clear(32, 0, TRANSPARENT);
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
    const side = Math.min(x, cols - 1 - x), rail = y === 0 || y === rows - 1;
    if (side < 2) {
      // The end caps: a stone, its light from the top left.
      const d = Math.abs(y - (rows - 1) / 2) / (rows / 2) + (side ? 0 : 0.35);
      if (d < 1) grid.set(x, y, side ? "#" : "<>"[x ? 1 : 0], metal(Math.round((inks.length - 1) * Math.max(0.15, 1 - d * 0.7 - (x > 2 ? 0.25 : 0)))), mixColor(ground, metal(2), 0.3));
      else if (rail) grid.set(x, y, "+", metal(3), mixColor(ground, metal(2), 0.3));
      continue;
    }
    if (rail) { grid.set(x, y, x % 4 === 1 ? "*" : "=", metal(y ? (x % 4 === 1 ? 4 : 2) : (x % 4 === 1 ? 7 : 4)), mixColor(ground, metal(2), 0.24)); continue; }
    const i = x - 2, up = (rows - 1 - y) / Math.max(1, rows - 2);
    if (i < Math.ceil(n)) {
      const last = i >= Math.floor(n), wave = 0.5 + 0.5 * Math.sin(i * 0.9 + y * 2.1 + tick), v = Math.min(1, (last ? 0.62 : 0.34) + up * 0.4 + wave * 0.24);
      grid.set(x, y, DROPS[Math.min(DROPS.length - 1, Math.floor((0.45 + v * 0.55) * (DROPS.length - 1)))], v > 0.86 ? mixColor(ink, 0xffffff, 0.35) : mixColor(ground, ink, 0.45 + v * 0.55), mixColor(ground, ink, 0.2));
    } else grid.set(x, y, i % 3 ? " " : ".", mixColor(ground, metal(3), 0.5), mixColor(ground, 0, 0.35));
  }
  return grid;
}

// Draws a bar on a canvas `width` CSS pixels wide, `rows` characters tall.
export function drawGauge(canvas, { fill, ink, inks, ground, tick, width, rows = 4, cell = 3, ratio = Math.min(3, globalThis.devicePixelRatio || 1), font = FONT }) {
  if (typeof canvas.getContext !== "function" || !canvas.getContext("2d") || !(width > 0)) return false;
  const cw = Math.max(3, Math.round(cell * ratio)), cols = Math.max(8, Math.floor(width * ratio / cw)), grid = createGrid(cols, rows);
  paintGauge(grid, { fill, ink, inks, ground, tick });
  const renderer = createGridRenderer({ canvas, font, weight: "700", alpha: true, fill: 1.15 });
  renderer.resize(cols, rows, cols * cw / ratio, rows * cw * 2 / ratio, ratio);
  renderer.draw(grid);
  renderer.destroy();
  return true;
}
