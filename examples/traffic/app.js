// A small town full of drivers who decide for themselves, seen from above: hoot at them, stand in their way, switch the robots off.
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi } from "../../addons/fried-grid-ui.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { DOING, LINE } from "../../addons/fried-drivers.js";
import { createScene, look, TRANSPARENT } from "./scene.js";
import { createTown, planTown } from "./town.js";

export const CARS = [80, 180, 300];
const STEP = 1 / 60, HEAD = 4, YOURS = { pace: 1.05, patience: 1000, wake: 0.3, stubborn: 0, kind: 0.3, temper: 0 };     // your own driver looks where it goes and leaves the hooting to you

/** `size()` says how big the page is (tests give their own); `clock` counts milliseconds. */
export function createApp({ canvas, over, size, loopOptions = {}, still = false, pointerOptions = {}, rendererOptions = {}, clock = () => performance.now(), seed = 7 }) {
  const streets = createGridRenderer({ canvas, pixels: true, fill: 1.1, ...rendererOptions }), words = createGridRenderer({ canvas: over, pixels: true, alpha: true, ...rendererOptions });
  const gui = createGridUi(look.ui), plan = planTown({ cols: 6, rows: 5 });
  let grid = null, hud = null, foot = 7, asleep = still, dirty = true, cw = 5, aspect = 2, many = 1, fast = 1, told = "", until = 0, town = null, scene = null;
  const cost = { ms: 0, worst: 0, sum: 0, steps: 0, most: 0, from: 0 };

  function open() {
    const robots = town ? town.robots : "on"; town = createTown({ seed, max: CARS[many], step: STEP, plan }); town.robots = robots; town.eye = 0;
    const at = plan.lanes.find((l) => l.right >= 0 && plan.lanes[l.next[0]].line >= 0 && plan.lines[plan.lanes[l.next[0]].line].why === LINE.robot && l.path[0][0] > 60 && l.path[0][0] < 500);
    town.add({ at: at.id, s: 20, speed: 8, long: 5, kind: 1, traits: YOURS }); town.fill(CARS[many]);
    // (they stand where the dice put them: half a minute later it is traffic)
    for (let i = 0; i < 30 / STEP; i++) town.step(); scene = createScene(town); Object.assign(cost, { ms: 0, worst: 0, sum: 0, steps: 0, most: 0, from: clock() }); dirty = true;
  }

  function fit() {
    const { w, h, dpr } = size(); if (!(w > 0 && h > 0)) return;
    const put = (el, x, y) => { el.style.left = Math.round(x * dpr) / dpr + "px"; el.style.top = Math.round(y * dpr) / dpr + "px"; };
    // The words: about 8 CSS pixels a character, whole screen pixels.
    const uw = Math.max(1, Math.round(8 * dpr)) / dpr, cols = Math.max(30, Math.floor(w / uw + 1e-6)), rows = Math.max(14, Math.floor(h / (uw * 2) + 1e-6));
    if (!hud || hud.cols !== cols || hud.rows !== rows) hud = createGrid(cols, rows);
    foot = cols >= 66 ? 3 : 6; words.resize(cols, rows, cols * uw, rows * uw * 2, dpr); put(over, (w - cols * uw) / 2, 0);
    // The streets: finer, and never more than 9,000 characters.
    const down = HEAD * uw * 2, high = (rows - HEAD - foot) * uw * 2; cw = Math.max(2, Math.round(Math.max(4.5, Math.sqrt((w * high) / 2 / 9000)) * dpr)) / dpr;
    const c = Math.ceil(w / cw), r = Math.max(6, Math.floor(high / (cw * 2)));
    if (!grid || grid.cols !== c || grid.rows !== r) grid = createGrid(c, r);
    streets.resize(c, r, c * cw, r * cw * 2, dpr); aspect = streets.cell ? streets.cell.h / streets.cell.w : 2; put(canvas, (w - c * cw) / 2, down); dirty = true;
  }

  const tell = (s) => { told = s; until = town.time + 3; };
  function hoot() { const id = scene.follow; for (let o = 0; o < town.on.length; o++) if (town.on[o] && o !== id) { const dx = town.x[o] - town.x[id], dy = town.y[o] - town.y[id], d = Math.hypot(dx, dy); if (d < 30 && dx * town.dx[id] + dy * town.dy[id] > d * 0.86 && town.dx[o] * town.dx[id] + town.dy[o] * town.dy[id] > 0.3) scene.heard[o] = town.time; } const n = town.hoot(id); scene.toot[id] = town.time; tell(n ? `${n} heard you` : "Nobody in front of you"); }

  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => words.cellAt(x, y),
    onTap(p) {
      const x = Math.floor(p.x), y = Math.floor(p.y); asleep = false; dirty = true;
      if (y >= HEAD && y < hud.rows - foot) { const { w, dpr } = size(), uw = Math.max(1, Math.round(8 * dpr)) / dpr, id = scene.pick(((p.x + 0) * uw + (w - hud.cols * uw) / 2 - (w - grid.cols * cw) / 2) / cw, ((p.y - HEAD) * uw * 2) / (cw * aspect)); if (id >= 0) scene.follow = id; return; }
      const at = gui.nearest(x, y, { rows: 1, cols: 1 }); gui.tap(at.x, at.y);
    },
  });

  function widgets() {
    const { cols, rows } = hud, theme = gui.theme, id = scene.follow, now = town.peek(id);
    hud.clear(" ", 0, TRANSPARENT); hud.fill(0, 0, cols, HEAD, " ", 0, look.ground); hud.fill(0, rows - foot, cols, foot, " ", 0, look.ground);
    gui.begin(hud, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const cut = (s) => (s.length > cols - 2 ? s.slice(0, cols - 3) + "." : s), near = now.near;
    // Who holds up the queue: the first one ahead that isn't only following.
    let head = near, room = now.room; for (let k = 0; k < 40 && head >= 0 && DOING[town.doing[head]] === "following"; k++) { const p = town.peek(head); if (p.near < 0 || p.room > 20) break; head = p.near; }
    const who = id ? "Car " + id : "Your taxi", what = DOING[town.doing[id]], long = `${who}, ${Math.round(town.v[id] * 3.6)} km/h: ${what}`;
    gui.text(1, 0, cut(asleep ? "Tap a button to start." : long.length > cols - 2 ? `${who}: ${what}` : long), theme.ink);          // (on a narrow phone the speed goes, not the words)
    gui.text(1, 1, cut(town.time < until ? told : near >= 0 && room < 40 ? `${head === near ? "Next" : "1st"}: ${DOING[town.doing[head]]}${town.still[head] > 3 ? `, ${Math.round(town.still[head])} s` : ""}` : "Nobody close ahead"), town.time < until ? theme.accent : theme.dim);
    gui.text(1, 2, cut(`${town.count} cars, ${cost.ms.toFixed(3)} ms a step`), theme.dim);
    gui.text(1, 3, cut(`Most in one picture: ${cost.worst.toFixed(1)} ms`), theme.dim);
    const buttons = [
      { id: "hoot", name: "HOOT", lit: true, label: "Hoot", go: hoot },
      { id: "load", name: "load", label: "Stop with hazards on for 20 seconds, to load people", go: () => { town.stand(id, 20); tell("Hazards on, 20 s"); } },
      { id: "robots", name: "robots", lit: town.robots === "on", label: "Switch the robots, the traffic lights, on or off", go: () => { town.robots = town.robots === "on" ? "out" : "on"; tell(town.robots === "on" ? "The robots work" : "Robots out: four-way stops"); } },
      { id: "cars", name: `${CARS[many]} cars`, label: "More cars or fewer", go: () => { many = (many + 1) % CARS.length; open(); } },
      { id: "speed", name: fast > 1 ? "4x speed" : "1x speed", label: "Four times as fast, or as it is", go: () => { fast = fast > 1 ? 1 : 4; } },
      { id: "taxi", name: id ? "my taxi" : "next car", label: "Look at another car, or back at your taxi", go: () => { scene.follow = id ? 0 : near >= 0 ? near : 1; } },
    ];
    const across = foot === 3 ? 6 : 3, wide = Math.min(16, Math.floor((cols - 1) / across)), left = Math.floor((cols - wide * across + 1) / 2); let pressed = false;
    buttons.forEach((b, k) => {
      const x = left + (k % across) * wide, y = rows - foot + Math.floor(k / across) * 3, w = wide - 1, name = b.name.slice(0, w - 2);
      const at = gui.region(b.id, x, y, w, 3, { label: b.label }), ink = b.lit ? theme.accent : at.hot ? theme.ink : theme.dim, edge = "+" + (b.lit ? "=" : "-").repeat(w - 2) + "+";
      hud.put(x, y, edge, ink); hud.put(x, y + 2, edge, ink); hud.put(x, y + 1, "|", ink); hud.put(x + w - 1, y + 1, "|", ink); gui.text(x + Math.floor((w - name.length) / 2), y + 1, name, ink);
      if (at.clicked) { asleep = false; b.go(); pressed = true; }
    });
    gui.end(); return pressed;
  }

  let spent = 0;
  const loop = createLoop({
    step: STEP, maxSteps: 4, ...loopOptions,
    update() {
      if (asleep) return; const t = clock();
      for (let k = 0; k < fast; k++) { town.step(); for (let i = 0; i < town.hoots; i++) scene.toot[town.hooted[i]] = town.time; }
      spent += clock() - t; cost.steps += fast;
    },
    render() {
      if (!grid || !(dirty || (loop.stats.steps && !asleep))) return; dirty = false;
      cost.sum += spent; cost.most = Math.max(cost.most, spent); spent = 0;
      if (cost.steps >= 60 * fast) { cost.ms = cost.sum / cost.steps; cost.worst = cost.most; cost.sum = cost.steps = cost.most = 0; }          // (over a second: a phone's clock only counts tenths of a millisecond, some whole ones)
      if (widgets()) widgets();
      scene.draw(grid, { cw, aspect }); streets.draw(grid); words.draw(hud);
    },
  });
  open(); fit();
  const detach = over.ownerDocument ? gui.attach(over, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, cost, detach, get town() { return town; }, get scene() { return scene; }, get grid() { return grid; }, get hud() { return hud; }, get fast() { return fast; }, get cw() { return cw; } };
}

if (typeof document !== "undefined" && document.getElementById("streets")) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("streets")), over = /** @type {HTMLCanvasElement} */ (document.getElementById("words")), stage = canvas.parentElement;
  const app = createApp({ canvas, over, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  for (const [name, fn] of Object.entries(app.ptr.props)) over.addEventListener(name.slice(2), fn);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
}
