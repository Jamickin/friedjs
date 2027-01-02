// fried-painter.js -- optional addon: a fried-mesh scene drawn whichever way is quicker where it is seen.
//
// fried has two ways to draw a scene of models in characters. fried-mesh with
// fried-grid works it out on the processor: nothing to wait for, and the
// quicker one for small pictures. fried-card hands it to the graphics card:
// hardly any work for the page, and the quicker one for many characters. Where
// the two cross is another place on every machine, and the same phone that is
// quicker without the card at 2,500 characters is three times as quick with it
// at 30,000. So no game can know it beforehand. This tries both for a moment,
// on the real scene, and keeps the better one.
//
//   import { createPainter } from "./fried-painter.js";
//   const painter = createPainter({ canvas, cardCanvas, fill: 1.1 });      // two canvases, one over the other: each can only ever be one kind
//   painter.resize(cols, rows, cssWidth, cssHeight, devicePixelRatio);
//   // each picture:
//   painter.render({ camera, meshes, sun, ambient }, { look, backing });
//   // and for a settings menu:
//   painter.way = "auto";                                                  // or "card", or "processor"
//
// It starts on the processor. As long as a picture is done in a few
// milliseconds there it stays, and the card is never asked for. Once pictures
// take longer, the card draws the next two dozen, and then whoever
// brings them sooner goes on. Where both keep up with the screen, the card
// is taken, since it leaves the page its time. Another number of characters
// (a phone that is turned, finer ones in the settings) is weighed anew when the
// time comes.
//
// The first picture on a card takes a while, as the browser makes its
// programs then. So keep what was found, and give it back at the next visit:
//
//   createPainter({ ..., start: saved, found: (way) => save(way) });

import { createCardRenderer } from "./fried-card.js";
import { createGrid, createGridRenderer } from "./fried-grid.js";
import { createMeshRenderer } from "./fried-mesh.js";

const WAYS = ["auto", "card", "processor"], FIRST = 6, ENOUGH = 20, EARLY = 8, IDLE = 250;
const middle = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

/**
 * canvas: what the processor draws on. cardCanvas: what the card draws on, in the same place (left out: no card). way: "auto", or one
 * of the two whatever it takes. start: the way `found` named on an earlier visit, which is kept without trying. few: how many
 * milliseconds a picture may take on the processor before the card is tried. sooner: how much sooner the other way's pictures have to
 * come to be worth changing to, as a part. found(way): told when it has settled on one. changed(): as fried-card's, when a picture
 * should be drawn again. The rest goes to both renderers (font, weight, fill, makeCanvas, fonts) or to the card's (pick, sky, spare).
 * @param {any} options
 */
export function createPainter({ canvas, cardCanvas = null, way: way0 = "auto", start = null, few = 6, sooner = 0.15, found = null, changed = null, clock = () => performance.now(), makeCard = createCardRenderer, pick = "", sky = "", spare = true, ...both }) {
  const plain = createGridRenderer({ canvas, pixels: true, ...both }), mesh = createMeshRenderer();
  let asked = "auto", now = "processor", card = null, gone = !cardCanvas, size = null, grid = null, trouble = null;
  // What is known of each way at this number of characters: how far apart its pictures came, and how long the page was busy with each.
  let known = {}, apart = [], busy = [], seen = 0, was = 0, settled = false, weighed = 0;

  const check = (w) => { if (!WAYS.includes(w)) throw new TypeError(`fried-painter: there is no way ${JSON.stringify(w)}. They are ${WAYS.map((n) => JSON.stringify(n)).join(", ")}.`); return w; };
  function wipe() { apart = []; busy = []; seen = 0; was = 0; }
  function weigh() { known = {}; settled = false; weighed = size ? size.cols * size.rows : 0; wipe(); }
  const show = () => { if (canvas.style) canvas.style.visibility = now === "card" ? "hidden" : "visible"; if (cardCanvas && cardCanvas.style) cardCanvas.style.visibility = now === "card" ? "visible" : "hidden"; };
  function lose(e) { trouble = { say: (e && e.say) || "The graphics card can't draw this here.", more: (e && (e.more || e.message)) || String(e) }; if (card) try { card.destroy(); } catch { /* it is gone already */ } card = null; gone = true; if (now === "card") use("processor"); }
  // The card is made when it is first needed: a game that never does holds none of its memory.
  function open() {
    if (card || gone) return !!card;
    try { card = makeCard({ canvas: cardCanvas, pick, sky, spare, changed, ...both }); } catch (e) { lose(e); return false; }
    if (!card) { lose({ say: "This browser has no graphics card to draw with.", message: "no WebGL2" }); return false; }
    if (size) card.resize(size.cols, size.rows, size.w, size.h, size.dpr);
    return true;
  }
  function use(w) { if (w === "card" && !open()) w = "processor"; if (w !== now) { now = w; if (w === "processor") plain.invalidate(); } wipe(); show(); }
  function settle(w) { settled = true; use(w); if (found) found(now); }

  function resize(cols, rows, w, h, dpr = 1) {
    size = { cols, rows, w, h, dpr };
    if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
    plain.resize(cols, rows, w, h, dpr); if (card) card.resize(cols, rows, w, h, dpr);
    // (Half as many again, or that many fewer: what was found may no longer hold. A saved answer holds for the size it starts at.)
    const n = cols * rows; if (!weighed) weighed = n; else if (n > weighed * 1.5 || n * 1.5 < weighed) weigh(); else wipe();
  }

  // After each picture: is it time to try the other way, or to choose?
  function judge() {
    const n = busy.length, other = now === "card" ? "processor" : "card", rival = known[other];
    if (asked !== "auto" || settled || gone || n < EARLY) return;
    const mine = { apart: middle(apart), took: middle(busy) };
    // (Plainly slower than the other one: that is seen after a few, and nobody has to sit through the rest.)
    if (n < ENOUGH && !(rival && mine.apart > rival.apart * 1.5)) return;
    if (now === "processor" && !rival && mine.took <= few) { busy = []; apart = []; return; }       // (quick enough, and the card stays asleep)
    known[now] = mine;
    if (!rival) { use(other); return; }
    settle(mine.apart < rival.apart * (1 - sooner) ? now : rival.apart < mine.apart * (1 - sooner) ? other : mine.took < rival.took ? now : other);
  }

  /**
   * Draws `scene`. Returns the way it was drawn: "card", "processor", or "" when there is no size yet. Options as fried-mesh's and
   * fried-card's, which share most of them; `card`: more of them for the card alone (rules, behind, over, layer); `then(grid, mesh)`:
   * called between, when the processor draws, for what a game writes over the models itself.
   * @param {any} scene
   * @param {any} [options]
   */
  function render(scene, options = {}) {
    if (!size) return "";
    const { card: more = null, then = null, ...shared } = options, t = clock();
    let by = now;
    if (now === "card") {
      let ok = false; try { ok = card.render(scene, { ...shared, ...more }); } catch (e) { lose(e); }
      // (Not this picture: the processor draws it, and the card is asked again at the next.)
      if (!ok) { by = "processor"; if (canvas.style) canvas.style.visibility = "visible"; if (cardCanvas.style) cardCanvas.style.visibility = "hidden"; plain.invalidate(); } else show();
    }
    if (by === "processor") { mesh.render(grid, scene, { aspect: size.h / size.rows / (size.w / size.cols), ...shared }); if (then) then(grid, mesh); plain.draw(grid); }
    // (The first pictures of a way aren't counted: programs are made then, and everything is drawn. Nor is a time in which nothing was asked for.)
    if (by === now) { const end = clock(), gap = was ? t - was : 0; was = t; if (gap > IDLE) { /* the game rested */ } else if (++seen > FIRST) { apart.push(gap); busy.push(end - t); judge(); } }
    return by;
  }

  const painter = {
    resize, render,
    /** "auto", or the one way that was asked for. */
    get way() { return asked; },
    set way(w) { if (check(w) === asked) return; asked = w; if (w === "auto") weigh(); else use(w); },
    /** Which one draws now. */
    get now() { return now; },
    /** Whether `auto` has made its choice at this number of characters. */
    get settled() { return asked !== "auto" || settled || gone; },
    /** Tries again, at the next pictures: after a change in the scene that makes it another one altogether. */
    weigh,
    /** What was found, in milliseconds: { processor: { apart, took }, card: { apart, took } }. apart: from one picture to the next. took: of the page's own time. */
    get known() { return { ...known }; },
    /** Why there is no card, or null: { say, more }. */
    get trouble() { return trouble || (card ? card.trouble : null); },
    /** The renderers themselves. mesh: its `depth` and `ids` hold for pictures the processor drew. card: null until it is needed. */
    get grid() { return grid; }, get mesh() { return mesh; }, get plain() { return plain; }, get card() { return card; },
    destroy() { plain.destroy(); if (card) card.destroy(); card = null; gone = true; },
  };
  show();
  if (check(way0) !== "auto") painter.way = way0; else if (start === "card" || start === "processor") { settled = true; use(start); }
  return painter;
}
