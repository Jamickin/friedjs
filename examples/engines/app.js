// Four engines to listen to, made of numbers with fried-engine and played by fried-sound. Everything on the
// screen is one fried-grid. The picture is the sound itself over two turns of the crank.
import { createEngine, ENGINE_SOUNDS, ENGINES, soundEngine } from "../../addons/fried-engine.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound } from "../../addons/fried-sound.js";

export const look = createLook("scratch");
export const CARS = [
  { id: "minibus", says: "2.7 petrol four in a van, some years on it", make: () => createEngine(ENGINES.minibus) },
  { id: "pickup", says: "3.0 turbo diesel four: it knocks", make: () => createEngine(ENGINES.pickup) },
  { id: "muscle", says: "5.7 V8, fires unevenly on each side", make: () => createEngine(ENGINES.muscle) },
  { id: "thumper", says: "one big cylinder on two wheels", make: () => createEngine(ENGINES.thumper) },
];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const HEAD = 4;

/** What happens after a button, `t` seconds on: the engine's state, or null once it's over. `n`: its numbers, `from`: the revs it began at. */
export const SCRIPTS = {
  start(t, n) {
    if (t < 0.9) return { revs: 0.3 * n.idle * Math.min(1, t / 0.12), foot: 0, burning: false, starter: true };
    if (t < 1.25) return { revs: n.idle * (0.3 + 1.25 * ((t - 0.9) / 0.35)), foot: 0.45, burning: true };
    return t < 2.4 ? { revs: n.idle * (1 + 0.55 * (1 - (t - 1.25) / 1.15) ** 2), foot: 0, burning: true } : null;
  },
  stall(t, n, from) {
    if (t < 0.8) return { revs: from + (0.42 * n.idle - from) * (t / 0.8), foot: 0.6, burning: true };
    return t < 1.4 ? { revs: 0.42 * n.idle * (1 - (t - 0.8) / 0.6), foot: 0, burning: false } : null;
  },
  blip(t, n, from) {
    const top = 0.72 * n.limit;
    if (t < 0.45) return { revs: from + (top - from) * (t / 0.45) ** 1.4, foot: 1, burning: true };
    return t < 2 ? { revs: n.idle + (top - n.idle) * Math.exp(-(t - 0.45) / 0.42), foot: 0, burning: true } : null;
  },
  // Changing down with the foot off, twice: the wheels drag the engine up, and nothing burns.
  shift(t, n, from) {
    const at = (share) => n.idle + share * (n.limit - n.idle), go = (a, b, t0, t1) => a + (b - a) * ((t - t0) / (t1 - t0));
    if (t < 1.2) return { revs: go(from, at(0.5), 0, 1.2), foot: 0.8, burning: true };
    if (t < 2.4) return { revs: go(at(0.5), at(0.42), 1.2, 2.4), foot: 0, burning: true };
    if (t < 2.65) return { revs: go(at(0.42), at(0.9), 2.4, 2.65), foot: 0, burning: true };
    if (t < 4.6) return { revs: go(at(0.9), at(0.55), 2.65, 4.6), foot: 0, burning: true };
    if (t < 4.85) return { revs: go(at(0.55), at(0.95), 4.6, 4.85), foot: 0, burning: true };
    return t < 8 ? { revs: go(at(0.95), n.idle, 4.85, 8), foot: 0, burning: true } : null;
  },
  sweep(t, n) {
    if (t < 7) return { revs: n.idle + (n.limit - n.idle) * (t / 7), foot: 1, burning: true };
    if (t < 8) return { revs: n.limit, foot: 1, burning: true };
    return t < 13 ? { revs: n.limit + (n.idle - n.limit) * ((t - 8) / 5), foot: 0, burning: true } : null;
  },
};

/** The page on a canvas: `size()` says how big it may be (tests give their own), `cars` which engines there are, `compare` a switch for how many of their loops run. */
export function createApp({ canvas, size, cars = CARS, compare = false, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ ...soundOptions, sounds: { ...ENGINE_SOUNDS } });
  const engines = cars.map(() => null), now = { revs: 0, foot: 0, burning: false, starter: false };
  let grid = null, car = 0, heard = null, script = null, began = 0, from = 0, held = null, want = 0, drawn = -1, dirty = true, rested = false, foot = 0, trace = null, every = false, body = 0;

  const engine = () => engines[car] ?? (engines[car] = cars[car].make());
  // (All its loops all the time, heard or not, or only those that are: they should sound alike, and one costs a tenth.)
  function hear() { heard?.stop(); const e = engine(); heard = soundEngine(sound, every ? Object.create(e, { voice: { value: () => ({ ...e.voice(), ready: true }) } }) : e); dirty = true; }
  function choose(k) {
    const last = engines[car]?.numbers;
    car = k; hear(); trace = null;
    // (At the same share of its revs, to hold one against another.)
    const n = engine().numbers;
    if (last && now.burning) { const share = clamp((now.revs - last.idle) / (last.limit - last.idle), 0, 1); now.revs = want = n.idle + share * (n.limit - n.idle); }
    dirty = true;
  }
  function run(name) {
    if ((name === "start") === now.burning || (name === "start" && now.starter)) return;      // (a dead one can only be started)
    script = name; began = loop.time; from = now.revs; dirty = true;
  }

  function fit() {
    const { w, h, dpr } = size();
    if (!(w > 0 && h > 0)) return;
    const cw = Math.max(1, Math.round((w < 700 ? 8 : 9) * dpr)) / dpr, cols = Math.max(30, Math.floor(w / cw + 1e-6)), rows = Math.max(16, Math.floor(h / (cw * 2) + 1e-6));
    if (!grid || grid.cols !== cols || grid.rows !== rows) grid = createGrid(cols, rows);
    renderer.resize(cols, rows, cols * cw, rows * cw * 2, dpr);
    canvas.style.left = Math.round(((w - cols * cw) / 2) * dpr) / dpr + "px";
    canvas.style.top = Math.max(0, Math.round((h - rows * cw * 2) * dpr) / dpr) + "px";
    dirty = true;
  }

  // The two sliders: where each lies, and what a finger on it says.
  const sliders = () => { const y = grid.rows - foot, wide = grid.cols >= 60; return [{ id: "revs", x: 1, y, w: wide ? (grid.cols >> 1) - 2 : grid.cols - 2 }, { id: "petrol", x: wide ? (grid.cols >> 1) + 1 : 1, y: wide ? y : y + 3, w: wide ? (grid.cols >> 1) - 2 : grid.cols - 2 }]; };
  function slide(id, v) {
    if (!now.burning) return;
    const n = engine().numbers; script = null; dirty = true;
    if (id === "revs") want = n.idle + clamp(v, 0, 1) * (n.limit - n.idle); else { now.foot = clamp(v, 0, 1); want = now.revs; }
  }
  const at = (s, p) => (p.x - s.x - 1) / Math.max(1, s.w - 3);
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = sliders().find((s) => p.y >= s.y && p.y < s.y + 3 && p.x >= s.x - 1 && p.x <= s.x + s.w) ?? null; if (held) slide(held.id, at(held, p)); },
    onMove(p) { if (held) slide(held.id, at(held, p)); },
    onUp() { held = null; },
    onTap(p) { if (held || sliders().some((s) => p.y >= s.y && p.y < s.y + 3)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  // Two turns of the crank as they sound now: the loops that are heard, laid over one another.
  function shape(cols) {
    if (!engine().ready) return null;
    if (!trace) trace = Object.entries(engine().voice().parts).filter(([, p]) => p.wave.samples).map(([name, p]) => ({ name, a: p.wave.samples, round: p.wave.samples.length / Math.round(p.wave.freq * p.wave.samples.length / p.wave.rate) }));
    const vols = engine().mix({ revs: Math.max(60, now.revs), load: now.foot, burning: now.burning, starter: now.starter }), out = new Float32Array(cols * 2), lap = Math.floor(loop.time * 5) % 3;
    for (const l of trace) { const v = vols[l.name]; if (v > 0.01) for (let x = 0; x < cols; x++) {
      // (the most and the least within each column)
      let hi = -1, lo = 1; const i0 = Math.floor((lap + x / cols) * l.round), i1 = Math.floor((lap + (x + 1) / cols) * l.round);
      for (let i = i0; i <= i1; i += 2) { const s = l.a[i % l.a.length]; if (s > hi) hi = s; if (s < lo) lo = s; }
      out[x * 2] += hi * v; out[x * 2 + 1] += lo * v;
    } }
    return out;
  }

  const saying = () => {
    const n = engine().numbers;
    if (!heard.ready) return `making its sound: ${Math.floor(heard.progress * 100)}%`;
    if (now.starter) return "the starter turns it";
    if (!now.burning) return now.revs > 0 ? "it has stalled" : "Off. Press start.";
    if (now.revs >= n.limit && now.foot > 0.15) return "at its limit: the petrol comes and goes";
    if (script === "shift" && !now.foot) return "changing down, foot off";
    if (now.revs < n.idle * 0.9) return "it's dying";
    if (now.revs < n.idle * 1.15 && now.foot < 0.1) return "at rest";
    return now.foot > 0.66 ? "pulling hard" : now.foot > 0.1 ? "pulling" : now.revs >= n.cut ? "rolling, nothing burnt" : "rolling, foot off";
  };

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme, n = engine().numbers, wide = cols >= 60;
    const acts = Object.keys(SCRIPTS).map((id) => ({ id, on: script === id, off: id === "start" ? now.burning : !now.burning, go: () => run(id) }));
    const picks = cars.map((c, k) => ({ id: c.id, on: k === car, off: false, go: () => choose(k) }));
    const split = (list, least) => (cols >= least * list.length + 1 ? [list] : [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))]);
    const named = (b) => b.says ?? b.id, room = (list) => list.reduce((sum, b) => sum + named(b).length + 3, 0);             // (a name, its frame and a gap)
    const lines = cols >= room([...acts, ...picks]) + 1 ? [[...acts, ...picks]] : [...split(acts, 8), ...split(picks, 11)];
    // Through what it sits in or not, and beside it, on a page that compares, how many loops run
    const last = [{ id: "body", says: body ? "body on" : "body off", on: !!body, off: !n.body, go: () => { body = body ? 0 : 1; } }, ...(compare ? [["only heard", false], ["all loops", true]] : []).map(([id, all]) => ({ id, on: every === all, off: false, go: () => { if (every !== all) { every = all; hear(); } } }))];
    if (room(last) + 5 > cols) last[0].says = "body";
    lines.push(last);
    foot = (wide ? 3 : 6) + 3 * lines.length;
    grid.fill(0, 0, cols, rows, " ", 0, look.ground);

    // The picture: one push after another
    const top = HEAD, high = rows - foot - HEAD - 1, mid = top + (high >> 1), wave = shape(cols - 2);
    if (high >= 3) {
      for (let x = 1; x < cols - 1; x++) grid.put(x, mid, "-", theme.faint);
      const loud = wave && now.revs > 20 ? clamp(0.35 + 0.65 * engine().loudness({ revs: now.revs, load: now.foot, burning: now.burning }), 0, 1) : 0;
      if (wave && loud) for (let x = 0; x < cols - 2; x++) {
        const half = (high - 1) / 2, a = Math.round(clamp(wave[x * 2] * 1.5 * loud, -1, 1) * half), b = Math.round(clamp(wave[x * 2 + 1] * 1.5 * loud, -1, 1) * half);
        for (let y = b; y <= a; y++) grid.put(x + 1, mid - y, Math.abs(y) > half * 0.66 ? "#" : Math.abs(y) > half * 0.33 ? "+" : ":", now.burning ? (now.foot > 0.5 ? theme.accent : theme.ink) : theme.dim);
      }
      grid.put(1, top + high, "two turns of the crank", theme.dim);
    }

    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const noise = gui.region("sound", cols - 7, 0, 7, 3, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 6, 0, "sound", noise.hot ? theme.accent : theme.ink); gui.text(cols - 6, 1, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (noise.clicked) { sound.set({ on: !sound.on }); dirty = true; }
    wrapText(`${cars[car].id}: ${cars[car].says}`, cols - 9).slice(0, 2).forEach((l, k) => gui.text(1, k, l, theme.ink));
    gui.text(1, 2, saying().slice(0, cols - 2), theme.accent);

    const values = { revs: clamp((now.revs - n.idle) / (n.limit - n.idle), 0, 1), petrol: now.foot }, says = { revs: `revs ${Math.round(now.revs / 10) * 10}`, petrol: `petrol ${Math.round(now.foot * 100)}%` };
    for (const s of sliders()) {
      gui.text(s.x, s.y, says[s.id], now.burning ? theme.ink : theme.dim);
      const v = gui.slider(s.id, s.x, s.y + 1, s.w, values[s.id], { label: s.id, fg: now.burning ? theme.accent : theme.faint });
      if (!held && Math.abs(v - values[s.id]) > 0.004) slide(s.id, v);
    }
    let pressed = false;
    lines.forEach((line, r) => {
      const even = Math.min(14, Math.floor((cols - 1) / line.length)), tight = line.some((b) => named(b).length + 3 > even);       // as wide as one another, if every name fits
      let x = Math.floor((cols - (tight ? room(line) : even * line.length) + 1) / 2); const y = rows - 3 * (lines.length - r);
      line.forEach((b) => {
        const w = tight ? named(b).length + 3 : even, spot = gui.region(b.id, x, y, w - 1, 3, { label: b.id + (b.on ? ", chosen" : "") }), ink = b.off ? theme.faint : b.on ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.on ? "=" : "-").repeat(w - 3) + "+";
        grid.put(x, y, edge, ink); grid.put(x, y + 2, edge, ink); grid.put(x, y + 1, "|", ink); grid.put(x + w - 2, y + 1, "|", ink);
        gui.text(x + Math.max(0, Math.floor((w - 1 - named(b).length) / 2)), y + 1, named(b), ink);
        if (spot.clicked && !b.off) { b.go(); pressed = true; }
        x += w;
      });
    });
    gui.end();
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 3, ...loopOptions,
    update(dt, time) {
      const s = script && SCRIPTS[script](time - began, engine().numbers, from);
      if (s) Object.assign(now, { starter: false }, s);
      else if (script) { now.starter = false; if (script === "stall") { now.revs = 0; now.burning = false; } else now.revs = engine().numbers.idle; now.foot = 0; want = now.revs; script = null; }
      // (A slider is where it should go: the engine gets there as an engine does, not at once.)
      else if (now.burning) now.revs += clamp(want - now.revs, -9000 * dt, 9000 * dt);
      heard.update({ revs: now.revs, load: now.foot, burning: now.burning, starter: now.starter, body: engine().numbers.body ? body : 0 }, dt);
    },
    render() {
      const tick = Math.floor(loop.time * 15);
      if (!grid || (!dirty && tick === drawn)) return;
      // (Off and drawn as off: the picture stands.)
      const off = !now.revs && heard.ready;
      if (!dirty && off && rested) return;
      rested = off; drawn = tick; dirty = false;
      if (widgets()) widgets();
      renderer.draw(grid);
    },
  });
  fit();
  choose(0);
  widgets();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, sound, detach, run, choose, slide, now, get heard() { return heard; }, get engine() { return engine(); }, get body() { return body; }, get car() { return cars[car].id; }, get script() { return script; }, get grid() { return grid; } };
}

/** Puts the page on its canvas in a browser. */
export function open(cars = CARS, options = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("engines")), stage = canvas.parentElement;
  const app = createApp({ canvas, cars, ...options, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  return app;
}

// (A page with engines of its own says `data-own` on the canvas, and calls `open` itself.)
if (typeof document !== "undefined" && document.getElementById("engines") && document.getElementById("engines").dataset.own === undefined) open();
