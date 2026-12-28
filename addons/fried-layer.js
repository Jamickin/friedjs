// fried-layer.js -- optional addon: a sheet of characters that a camera runs over, smoothly.
//
// A camera seldom stands on a whole character. So a sheet is drawn one character
// bigger than the view, for the whole character the camera has reached, and its
// canvas is slid by the rest, rounded to a pixel of the screen. A new sheet is due
// only once the camera has gone a whole character on, and with fried-grid's
// scroll() that costs the characters that came in, not all of them.
//
//   import { createLayer } from "./fried-layer.js";
//   const near = createLayer({ renderer, canvas }), hills = createLayer({ renderer: r2, canvas: c2, speed: 0.25 });
//   near.fit(innerWidth, innerHeight, 8, 16, devicePixelRatio);     // then make its grid: createGrid(near.cols, near.rows)
//   // each picture: the camera's top left corner, in characters of the world
//   if (near.at(cam.x, cam.y) || somethingMoved) { paint(grid, near.x, near.y); near.renderer.draw(grid); }
//
// The page clips the sheet: its parent has overflow: hidden, and the canvas
// position: absolute; left: 0; top: 0. Imports nothing.

/**
 * renderer: a fried-grid renderer (or anything with resize and, if it can, scroll). canvas: what slides: its canvas, or a
 * list of them (its overlay too). speed: how far the sheet goes for each character of the camera: 1 the ground, 0.25
 * hills far off, 0 a sky that stands still; [across, down] for one of each.
 * @param {{ renderer: any, canvas: any, speed?: number | readonly number[] }} options
 */
export function createLayer({ renderer, canvas, speed = 1 }) {
  if (!renderer || typeof renderer.resize !== "function") throw new TypeError("createLayer({ renderer, canvas }): renderer must be one from createGridRenderer, and got " + (renderer === null ? "null" : typeof renderer));
  const canvases = Array.isArray(canvas) ? canvas : [canvas];
  if (!canvases.length || canvases.some((c) => !c || !c.style)) throw new TypeError("createLayer({ renderer, canvas }): canvas must be the <canvas> the renderer draws on, or a list of it and its overlay");
  let wide = 0, high = 0;                             // (a character, in the screen's own pixels)
  let ratio = 1, fresh = true, said = "";
  const layer = {
    renderer, speed,
    cols: 0, rows: 0,                                 // how big its grid has to be
    x: 0, y: 0,                                       // the world's character in the sheet's top left corner
    left: 0, top: 0,                                  // where the canvas lies now, in CSS pixels: 0 or less
    fit, at,
  };
  return layer;

  /**
   * For a view of `w` by `h` CSS pixels and characters of about `cw` by `ch`: sizes the renderer, and says in cols and rows
   * how big the grid has to be. ratio: the screen's pixels to a CSS pixel. sharp: the same for the picture, if it's to be
   * drawn in fewer (a slow phone); it still slides by the screen's own.
   */
  function fit(w, h, cw, ch, screen = 1, sharp = screen) {
    const pw = Math.max(2, Math.floor(cw * sharp + 1e-6)), ph = Math.max(2, Math.floor(ch * sharp + 1e-6));     // (as resize rounds them)
    ratio = screen; wide = pw * screen / sharp; high = ph * screen / sharp;
    layer.cols = Math.ceil(w / (pw / sharp) - 1e-6) + 1; layer.rows = Math.ceil(h / (ph / sharp) - 1e-6) + 1;
    renderer.resize(layer.cols, layer.rows, layer.cols * pw / sharp, layer.rows * ph / sharp, sharp);
    fresh = true;
    return layer;
  }

  /**
   * The camera's top left corner, in characters of the world. Slides the sheet there. True when a new one is due: paint the
   * world from (layer.x, layer.y) on and draw it, in the same picture.
   */
  function at(x, y = 0) {
    if (!wide) throw new Error("layer.at(): call layer.fit(width, height, cellWidth, cellHeight, devicePixelRatio) first");
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;                // (a camera that isn't there yet)
    const s = layer.speed, [sx, sy] = typeof s === "number" ? [s, s] : s;
    // Counted in the screen's pixels first: then no sheet ever stands between two, nor a whole character off.
    const px = Math.round(x * sx * wide), py = Math.round(y * sy * high), nx = Math.floor(px / wide + 1e-6), ny = Math.floor(py / high + 1e-6);
    const dx = layer.x - nx, dy = layer.y - ny, due = fresh || dx !== 0 || dy !== 0;
    if (!fresh && due && renderer.scroll) renderer.scroll(dx, dy);
    fresh = false; layer.x = nx; layer.y = ny;
    layer.left = -Math.max(0, Math.round(px - nx * wide)) / ratio || 0; layer.top = -Math.max(0, Math.round(py - ny * high)) / ratio || 0;
    const to = `translate3d(${layer.left}px, ${layer.top}px, 0)`;
    if (to !== said) { said = to; for (const c of canvases) c.style.transform = to; }
    return due;
  }
}
