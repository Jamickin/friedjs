// fried-shutter.js -- optional addon: speed, as a camera on a pole would photograph it.
//
// While a shutter is open the finished picture slides on by some pixels, and a
// photograph is all those moments laid over one another. That is all this does.
// The picture itself is never touched and no character is picked anew, so
// nothing can flicker: a character stays the character it is and only smears,
// the way the world really goes. It is drawn on a canvas of its own, over the
// picture and as big, clear along the way ahead, where one looks.
//
//   import { createShutter } from "./fried-shutter.js";
//   const shutter = createShutter({ canvas: over, from: canvas, ground: look.ground, clear: 60, full: 180 });
//   // each frame, after the picture is drawn: how far it runs over the screen while the shutter is open
//   shutter.draw({ dx: vx * 0.3, dy: vy * 0.3, at: [carX, carY] });
//
// Every length is in CSS pixels, so it looks the same on any screen. Works over
// any canvas, fried's or not, and imports nothing. At rest, or with `on: false`,
// its canvas is hidden and nothing is drawn or worked out.

const SETTINGS = ["on", "amount", "alpha", "ground", "bright", "clear", "full", "middle", "start", "fine", "moments"];
const WAY = 5;             // a smear is laid in goes of at most five moments: three goes make 125 of them for the price of 15
const css = (c, k = 1) => `rgb(${[16, 8, 0].map((s) => Math.round(((c >> s) & 255) * k)).join()})`;

/**
 * @typedef {{ on?: boolean, amount?: number, alpha?: boolean, ground?: number | null, bright?: number, clear?: number, full?: number, middle?: number,
 *   start?: number[], fine?: number, moments?: number }} ShutterSettings
 */
/** @param {{ canvas: HTMLCanvasElement, from: HTMLCanvasElement } & ShutterSettings} options */
export function createShutter({ canvas, from, ...settings }) {
  for (const [name, c] of [["canvas", canvas], ["from", from]]) if (!c || typeof /** @type {any} */ (c).getContext !== "function") throw new TypeError(`createShutter({ canvas, from }): ${name} must be a <canvas> element, and got ${c === null ? "null" : typeof c}`);
  const ctx = canvas.getContext("2d");
  let half = null, pre = null, shown = false, looked = false;
  canvas.style.visibility = "hidden"; canvas.style.pointerEvents = "none";      // (what is under it is still there to be tapped)
  const shutter = {
    on: true,
    amount: 1,            // times how far the picture runs: the one number to turn for more or less
    alpha: false,         // the picture has nothing in it in places (a sheet over another one): its smear is as see-through as it should be
    ground: null,         // the picture's own background, 0xrrggbb: known, thin strokes can keep their strength when they are spread out
    bright: 1,            // how much of it they keep; 0: they go as dim as they would
    clear: 0,             // how far to each side of the way through `at` the picture stays sharp
    full: 0,              // from how far on it is all smear
    middle: 0,            // 0..1: how much of the smear the clear part gets all the same
    start: [1.5, 4],      // no smear shorter than the first; it comes in up to the second, so it never pops
    fine: 0.5,            // how many pixels to a CSS pixel it is worked out in, on any screen: a smear has no detail to lose
    moments: 125,         // how many moments at most lie over one another
    /** @param {ShutterSettings} s */
    set(s) { for (const k of SETTINGS) if (s[k] !== undefined) shutter[k] = s[k]; return shutter; },
    get shown() { return shown; },
    draw,
  };
  return shutter.set(settings);

  // One moment of a see-through picture, (x, y) on from the middle one: added, with what it leaves bare along the edges taken
  // from the middle one. Each pixel is given one time: the moment goes to whole pixels only, out of a part of one, since a
  // pixel that it covered in part and the edge again in full came out too bright. (And browsers differ in what they make of one.)
  function add(o, what, x, y, w, h) {
    const a = Math.min(w, Math.ceil(Math.abs(x))), b = Math.min(h, Math.ceil(Math.abs(y))), wide = w - a, high = h - b;
    const l = x > 0 ? a : 0, t = y > 0 ? b : 0;                    // (where it begins, and what is bare lies on the other side of that)
    if (wide > 0 && high > 0) o.drawImage(what, l - x, t - y, wide, high, l, t, wide, high);
    if (a > 0) { const x0 = x > 0 ? 0 : wide; o.drawImage(what, x0, 0, a, h, x0, 0, a, h); }
    if (b > 0 && wide > 0) { const y0 = y > 0 ? 0 : high; o.drawImage(what, l, y0, wide, b, l, y0, wide, b); }
  }

  function show(on) { if (on !== shown) { shown = on; canvas.style.visibility = on ? "visible" : "hidden"; } return on; }

  // Once: a picture with nothing in it in places, and nobody said so, comes out as bars and not as a smear.
  function look() {
    looked = true;
    const pen = /** @type {any} */ (from).getContext("2d"), way = pen?.getContextAttributes?.();
    if (!way || way.alpha === false || !pre.getImageData) return;        // (fried-grid's own pictures say no, unless made with alpha)
    const c = canvas.ownerDocument.createElement("canvas"), small = c.getContext("2d");
    c.width = c.height = 8; small.drawImage(from, 0, 0, 8, 8);
    const d = small.getImageData(0, 0, 8, 8).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { console.warn("fried-shutter: this picture is see-through in places, and comes out as solid bars. Say so: createShutter({ canvas, from, alpha: true }). Or give `ground`, the one colour that lies behind it."); break; }
    c.width = c.height = 0;
  }

  /**
   * dx, dy: how far the picture runs while the shutter is open. at: [x, y], the point the clear way goes through (the
   * middle when left out). keep: [[x, y, wide, high], ...], what stays sharp wherever it is: words. True when there is a smear.
   * @param {{ dx?: number, dy?: number, at?: number[] | null, keep?: number[][] }} [way]
   */
  function draw({ dx = 0, dy = 0, at = null, keep = [] } = {}) {
    dx *= shutter.amount; dy *= shutter.amount;
    const long = Math.hypot(dx, dy), [first, all] = shutter.start, { width, height } = from;
    if (!(shutter.on && long > first && width > 0 && height > 0)) return show(false);
    const wide = parseFloat(from.style.width) || from.clientWidth || width, k = Math.min(width / wide, Math.max(0.05, shutter.fine));   // (never finer than the picture)
    const w = Math.max(1, Math.round(wide * k)), h = Math.max(1, Math.round(w * height / width));
    if (!half) { half = canvas.ownerDocument.createElement("canvas"); pre = half.getContext("2d"); }
    for (const c of [canvas, half]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    for (const s of ["width", "height"]) if (canvas.style[s] !== from.style[s]) canvas.style[s] = from.style[s];
    const { ground } = shutter, lit = ground !== null && ground !== undefined, thin = shutter.alpha && !lit;
    if (!looked && !shutter.alpha && !lit) look();

    // How many goes, of how many moments each: about one moment every two pixels.
    const need = Math.max(3, Math.min(shutter.moments, Math.ceil(long * k / 2) + 1)), goes = [];
    let n = 1;
    while (n < need && goes.length < 6) { const m = need / n > 3 ? WAY : 3; goes.push(m); n *= m; }
    // Thin strokes spread out go dim, and an eye would not see them so.
    const gain = lit ? Math.min(4, goes[goes.length - 1], 1 + shutter.bright * (1.4 * Math.min(1, long / 24) + Math.max(0, long - 24) / 70)) : 1;

    // The picture, small, less its background: what is left is ink, on black.
    let c = goes.length % 2 ? pre : ctx, o = c === ctx ? pre : ctx;
    const fill = (c, how, ink) => { c.globalAlpha = 1; c.globalCompositeOperation = how; c.fillStyle = ink; c.fillRect(0, 0, w, h); };
    c.imageSmoothingEnabled = o.imageSmoothingEnabled = true;
    if (lit) { fill(c, "copy", css(ground)); c.globalCompositeOperation = "source-over"; } else { c.globalAlpha = 1; c.globalCompositeOperation = "copy"; }
    c.imageSmoothingQuality = "medium";                         // (a sharp screen's strokes are thinner than one of these pixels: none may fall between two)
    c.drawImage(from, 0, 0, w, h);
    c.imageSmoothingQuality = "low";
    if (lit) fill(c, "difference", css(ground));
    // Far apart first, close together last. In each go the middle one comes first: it covers all of the picture, so
    // where the others run off its edge there is no gap.
    // (One laid over another at a half, a third, a fourth is their average only where there is something in every pixel. Where
    // there may be nothing, each is added at its part of the whole. That is kept in whole steps of 1/255, so the close ones come
    // first there: a thin stroke is then wide and faint before it is taken apart, and next to none of it is rounded away.)
    let step = n;
    const gos = goes.map((m) => [m, step /= m]);
    if (thin) gos.reverse();
    gos.forEach(([m, step], g) => {
      const last = g === goes.length - 1 && lit, by = step / (n - 1) * k, what = c.canvas;
      if (thin) o.clearRect(0, 0, w, h);
      for (let i = 0; i < m; i++) {
        const t = (i & 1 ? 1 : -1) * ((i + 1) >> 1) * by, x = dx * t, y = dy * t;
        o.globalAlpha = last ? gain / m : thin ? 1 / m : 1 / (i + 1);
        o.globalCompositeOperation = thin || (i && last) ? "lighter" : i ? "source-over" : "copy";
        if (thin) add(o, what, x, y, w, h); else o.drawImage(what, x, y, w, h);
      }
      [c, o] = [o, c];
    });
    // The background again: added where it is dark, and where it is light the ink is taken from it.
    if (lit) fill(ctx, ((ground >> 16) & 255) * 0.3 + ((ground >> 8) & 255) * 0.59 + (ground & 255) * 0.11 < 128 ? "lighter" : "difference", css(ground));

    // Only what lies beside the way is kept, more the further out.
    const much = Math.min(1, (long - first) / Math.max(1e-6, all - first)), { clear, middle } = shutter, full = Math.max(shutter.full, clear + 1);
    /** @type {string | CanvasGradient} */
    let wash = `rgba(0,0,0,${much})`;
    if (clear > 0 || shutter.full > 0) {
      const x = (at ? at[0] : wide / 2) * k, y = (at ? at[1] : wide * height / width / 2) * k, ux = -dy / long * full * k, uy = dx / long * full * k, c = clear / full / 2, soft = (0.5 - c) * 0.55;
      const g = ctx.createLinearGradient(x - ux, y - uy, x + ux, y + uy);
      for (const [p, a] of [[0, 1], [soft, 0.7], [0.5 - c, middle], [0.5 + c, middle], [1 - soft, 0.7], [1, 1]]) g.addColorStop(p, `rgba(0,0,0,${much * a})`);
      wash = g;
    }
    if (much < 1 || typeof wash !== "string") fill(ctx, "destination-in", wash);
    ctx.globalCompositeOperation = "source-over";
    for (const [x, y, kw, kh] of keep) ctx.clearRect(x * k, y * k, kw * k, kh * k);
    return show(true);
  }
}
