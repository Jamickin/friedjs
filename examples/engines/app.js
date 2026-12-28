// Engines to listen to, made of numbers with fried-engine and played by fried-sound. Everything on the
// screen is one fried-grid. The picture is the sound itself over two turns of the crank. Press the petrol and
// let go: the revs rise and fall as the engine's own weight and rubbing say.
import { createEngine, createRevs, ENGINE_SOUNDS, ENGINES, HANG, LIVELIER, soundEngine } from "../../addons/fried-engine.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound } from "../../addons/fried-sound.js";

export const look = createLook("scratch");
/** `is`: its numbers; `was`: the same before it was made livelier, `wasLoud` brings that to the same loudness, by measurement. */
export const CARS = [
  { id: "minibus", says: "2.7 petrol four in a van, some years on it" },
  { id: "muscle", says: "5.7 V8, fires unevenly on each side", wasLoud: 0.82 },
  { id: "hatch", says: "1.4 petrol four in a small car: light, and its revs drop fast" },
  { id: "pickup", says: "3.0 turbo diesel four: it knocks" },
  { id: "thumper", says: "one big cylinder on two wheels", wasLoud: 0.9 },
].map((c) => ({ ...c, is: { ...ENGINES[c.id], ...LIVELIER[c.id] }, was: ENGINES[c.id] }));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Why it pops just now, or why not: `engine.pipe.why` in plain words. */
export const WHY = {
  pop: () => "POP: a cylinder didn't fire, its petrol burns in the hot pipe",
  soon: (c) => `the pipe is ${c} C: petrol that gets there can light`,
  pulls: (c) => `no pops: all the petrol burns in the cylinders. Pipe ${c} C`,
  cold: (c) => `no pops: the pipe is ${c} C, too cold to light petrol`,
  dry: () => "no pops: the petrol left in the intake is used up",
  cut: () => "no pops: foot off, so it gets no petrol",
  clean: () => "no pops: it burns all of its petrol",
  rest: () => "no pops: at rest too little gets through",
  diesel: () => "no pops: a diesel gets no fuel with the foot off",
  off: () => "",
};

/**
 * What happens after a button, `t` seconds on: the foot and the key, or null once it's over. With `revs` the wheels hold it there; without,
 * the engine is by itself. `n`: its numbers, `from`: the revs it began at.
 */
export const SCRIPTS = {
  start: (t) => (t < 0.9 ? { foot: 0, burning: t > 0.45, starter: true } : t < 1.15 ? { foot: 0.12 } : null),
  stall(t, n, from) {
    if (t < 0.8) return { revs: from + (0.42 * n.idle - from) * (t / 0.8), foot: 0.3 };
    return t < 1.6 ? { foot: 0, burning: false } : null;
  },
  blip: (t) => (t < 0.45 ? { foot: 1 } : t < 1.1 ? { foot: 0 } : t < 1.5 ? { foot: 1 } : t < 3.4 ? { foot: 0 } : null),
  // Changing down with the foot off, twice: the wheels drag the engine up, and nothing burns.
  shift(t, n, from) {
    const at = (share) => n.idle + share * (n.limit - n.idle), go = (a, b, t0, t1) => a + (b - a) * ((t - t0) / (t1 - t0));
    if (t < 1.2) return { revs: go(from, at(0.5), 0, 1.2), foot: 0.8 };
    if (t < 2.4) return { revs: go(at(0.5), at(0.42), 1.2, 2.4), foot: 0 };
    if (t < 2.65) return { revs: go(at(0.42), at(0.9), 2.4, 2.65), foot: 0 };
    if (t < 4.6) return { revs: go(at(0.9), at(0.55), 2.65, 4.6), foot: 0 };
    if (t < 4.85) return { revs: go(at(0.55), at(0.95), 4.6, 4.85), foot: 0 };
    return t < 7 ? { revs: go(at(0.95), at(0.3), 4.85, 7), foot: 0 } : null;
  },
  // Flat out in one gear until the pipe is hot, and then the foot off, all the way down.
  lift(t, n, from) {
    const at = (share) => n.idle + share * (n.limit - n.idle), low = Math.max(from, at(0.15));
    if (t < 0.3) return { revs: from + (low - from) * (t / 0.3), foot: 1 };
    if (t < 3.6) return { revs: low + (at(0.95) - low) * ((t - 0.3) / 3.3) ** 0.8, foot: 1 };
    return t < 7.2 ? { revs: at(0.95) + (at(0.12) - at(0.95)) * ((t - 3.6) / 3.6), foot: 0 } : null;
  },
  sweep(t, n) {
    if (t < 7) return { revs: n.idle + (n.limit - n.idle) * (t / 7), foot: 1 };
    return t < 8 ? { revs: n.limit, foot: 1 } : null;
  },
};

/** Up through three gears: flat out, the clutch in and the foot off while it changes, and the next. Call it every frame; null once it's over. */
export function createDrive(turning, n) {
  const most = Math.max(...[0.4, 0.55, 0.7, 0.85].map((k) => turning.pull(k * n.limit))), slow = [1.5, 2.6, 4];
  let gear = 0, wheels = 0, wait = 0, t = 0, over = 0;
  return (dt) => {
    t += dt;
    if (over) { over += dt; wheels -= 0.12 * n.limit * dt; return over > 2.2 ? null : { revs: wheels, foot: 0 }; }
    if (wait > 0) {                                          // the clutch is in; it comes out over the last fifth of a second
      wait -= dt;
      const k = clamp(1 - wait / 0.2, 0, 1);
      return k > 0 ? { revs: turning.revs + (wheels - turning.revs) * Math.min(1, (dt / Math.max(dt, wait))), foot: 0.5 * k } : { foot: 0 };
    }
    if (!wheels) wheels = Math.max(turning.revs, 1.6 * n.idle);
    wheels += (n.limit - n.idle) / slow[gear] * Math.max(0.1, turning.pull(wheels) / most) * dt;
    if (wheels > 0.9 * n.limit) { if (gear === 2) over = 1e-6; else { gear++; wheels *= 0.62; wait = 0.55; } }
    return wait > 0 ? { foot: 0 } : { revs: t < 0.25 ? turning.revs + (wheels - turning.revs) * (t / 0.25) : wheels, foot: 1 };
  };
}

/** The page on a canvas: `size()` says how big it may be (tests give their own), `cars` which engines there are. */
export function createApp({ canvas, size, cars = CARS, make = createEngine, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ ...soundOptions, sounds: { ...ENGINE_SOUNDS } });
  const engines = cars.map(() => [null, null]), now = { revs: 0, load: 0, foot: 0, burning: false, starter: false };
  let grid = null, car = 0, heard = null, turning = null, drive = null, script = null, began = 0, from = 0, held = null, want = 0, drawn = -1, dirty = true, rested = false, foot = 0, trace = null, old = 0, body = 0, hang = 1, pops = 1, popped = -9;

  const engine = (which = old) => engines[car][which] ?? (engines[car][which] = make(which ? cars[car].was : cars[car].is));
  const hasOld = () => !!cars[car].was;
  function hear() { heard?.stop(); heard = soundEngine(sound, engine(), { volume: (old && cars[car].wasLoud) || 1, pops }); trace = null; dirty = true; }
  function setHang() { turning.hang = hang ? engine().numbers.hang ?? HANG : null; }
  function choose(k) {
    const last = turning && engine().numbers;
    car = k; if (!hasOld()) old = 0;
    hear();
    // (At the same share of its revs, to hold one against another.)
    const n = engine().numbers, revs = last && now.burning ? n.idle + clamp((now.revs - last.idle) / (last.limit - last.idle), 0, 1) * (n.limit - n.idle) : now.burning ? n.idle : 0;
    turning = createRevs(n); turning.revs = revs; hang = n.hang ? 1 : 0; setHang(); script = null; drive = null; held = null;
  }
  function run(name) {
    if ((name === "start") === now.burning || (name === "start" && now.starter)) return;      // (a dead one can only be started)
    script = name; began = loop.time; from = now.revs; drive = name === "drive" ? createDrive(turning, engine().numbers) : null; dirty = true;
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

  // The petrol is a pedal: it comes back up when the finger goes. A finger on the revs holds them there while it pulls.
  const sliders = () => { const y = grid.rows - foot, wide = grid.cols >= 60; return [{ id: "petrol", x: 1, y, w: wide ? (grid.cols >> 1) - 2 : grid.cols - 2 }, { id: "revs", x: wide ? (grid.cols >> 1) + 1 : 1, y: wide ? y : y + 3, w: wide ? (grid.cols >> 1) - 2 : grid.cols - 2 }]; };
  function slide(id, v) {
    if (!now.burning) return;
    const n = engine().numbers; script = null; dirty = true;
    if (id === "revs") want = n.idle + clamp(v, 0, 1) * (n.limit - n.idle); else want = clamp(v, 0, 1);
  }
  const at = (s, p) => (p.x - s.x - 1) / Math.max(1, s.w - 3);
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = now.burning ? sliders().find((s) => p.y >= s.y && p.y < s.y + 3 && p.x >= s.x - 1 && p.x <= s.x + s.w) ?? null : null; if (held) slide(held.id, at(held, p)); },
    onMove(p) { if (held) slide(held.id, at(held, p)); },
    onUp() { held = null; },
    onTap(p) { if (held || sliders().some((s) => p.y >= s.y && p.y < s.y + 3)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  // Two turns of the crank as they sound now: the loops that are heard, laid over one another.
  function shape(cols) {
    if (!engine().ready) return null;
    if (!trace) trace = Object.entries(engine().voice().parts).filter(([, p]) => p.wave.samples && p.wave.freq).map(([name, p]) => ({ name, a: p.wave.samples, round: p.wave.samples.length / Math.round(p.wave.freq * p.wave.samples.length / p.wave.rate) }));
    const vols = engine().mix({ revs: Math.max(60, now.revs), load: now.load, burning: now.burning, starter: now.starter }), out = new Float32Array(cols * 2), lap = Math.floor(loop.time * 5) % 3;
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
    if (script === "stall") return "it's dying";
    if (script === "lift" && !now.foot) return "foot off, rolling down in gear";
    if (now.revs < n.idle * 1.2 && now.foot < 0.1) return "at rest";
    if (now.hanging) return "foot off, the revs still hang";
    return now.foot > 0.66 ? "pulling hard" : now.foot > 0.1 ? "pulling" : now.revs >= n.cut ? "rolling, nothing burnt" : "rolling, foot off";
  };

  const popping = () => loop.time - popped < 0.6 && now.foot < 0.1;
  const why = () => {
    if (!heard.ready || !now.burning || now.starter) return "";
    if (old) return "the old pops: part of the sound itself, nothing makes them";
    const { why: w, heat } = engine().pipe;
    if (!pops && ["pop", "soon"].includes(w)) return "pops are switched off";
    return WHY[popping() ? "pop" : w](Math.round(heat / 10) * 10);
  };

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme, n = engine().numbers, wide = cols >= 60;
    const acts = ["start", "stall", "lift", "blip", "drive", "shift", "sweep"].map((id) => ({ id, on: script === id, off: id === "start" ? now.burning : !now.burning, go: () => run(id) }));
    const picks = cars.map((c, k) => ({ id: c.id, on: k === car, off: false, go: () => choose(k) }));
    const split = (list, least) => (cols >= least * list.length + 1 ? [list] : [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))]);
    const named = (b) => b.says ?? b.id, room = (list) => list.reduce((sum, b) => sum + named(b).length + 3, 0);             // (a name, its frame and a gap)
    const lines = cols >= room([...acts, ...picks]) + 1 ? [[...acts, ...picks]] : [...split(acts, 8), ...split(picks, 11)];
    // The sound as it was before at one press, through what it sits in or not, and whether the revs hang
    const flips = [
      { id: "version", says: !hasOld() ? "one sound" : old ? "old sound" : "new sound", short: old ? "old" : "new", on: !old, off: !hasOld(), go: () => { old = old ? 0 : 1; hear(); } },
      { id: "body", says: body ? "body on" : "body off", on: !!body, off: !n.body, go: () => { body = body ? 0 : 1; } },
      { id: "pops", says: pops ? "pops on" : "pops off", on: !!pops && !old && !!engine().numbers.crackle, off: !!old || !engine().numbers.crackle, go: () => { pops = pops ? 0 : 1; heard.set({ pops }); } },
      { id: "hang", says: hang ? "hang on" : "hang off", on: !!hang, off: false, go: () => { hang = hang ? 0 : 1; setHang(); } },
    ];
    // (On a narrow screen their names alone: the frame and the colour say which are on.)
    const longest = (/** @type {any[]} */ list) => room(list) + list.filter((b) => / on$/.test(b.says)).length;
    if (longest(flips) + 1 > cols) flips[0].says = flips[0].short;
    if (longest(flips) + 1 > cols) for (const b of flips.slice(1)) b.says = b.id;
    lines.push(flips);
    foot = (wide ? 3 : 6) + 3 * lines.length;
    grid.fill(0, 0, cols, rows, " ", 0, look.ground);

    // The picture: one push after another
    const top = cols >= 64 ? 4 : 5, high = rows - foot - top - 1, mid = top + (high >> 1), wave = shape(cols - 2);
    if (high >= 3) {
      for (let x = 1; x < cols - 1; x++) grid.put(x, mid, "-", theme.faint);
      const loud = wave && now.revs > 20 ? clamp(0.35 + 0.65 * engine().loudness({ revs: now.revs, load: now.load, burning: now.burning }), 0, 1) : 0;
      if (wave && loud) for (let x = 0; x < cols - 2; x++) {
        const half = (high - 1) / 2, a = Math.round(clamp(wave[x * 2] * 1.5 * loud, -1, 1) * half), b = Math.round(clamp(wave[x * 2 + 1] * 1.5 * loud, -1, 1) * half);
        for (let y = b; y <= a; y++) grid.put(x + 1, mid - y, Math.abs(y) > half * 0.66 ? "#" : Math.abs(y) > half * 0.33 ? "+" : ":", now.burning ? (now.load > 0.5 ? theme.accent : theme.ink) : theme.dim);
      }
      grid.put(1, top + high, "two turns of the crank", theme.dim);
    }

    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const noise = gui.region("sound", cols - 7, 0, 7, 3, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 6, 0, "sound", noise.hot ? theme.accent : theme.ink); gui.text(cols - 6, 1, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (noise.clicked) { sound.set({ on: !sound.on }); dirty = true; }
    wrapText(`${cars[car].id}: ${cars[car].says}`, cols - 9).slice(0, 2).forEach((l, k) => gui.text(1, k, l, theme.ink));
    gui.text(1, 2, saying().slice(0, cols - 2), theme.accent);

    wrapText(why(), cols - 2).slice(0, 2).forEach((l, k) => gui.text(1, 3 + k, l, pops && !old && popping() ? theme.accent : theme.ink));

    const values = { revs: clamp((now.revs - n.idle) / (n.limit - n.idle), 0, 1), petrol: now.foot }, says = { revs: `revs ${Math.round(now.revs / 10) * 10}`, petrol: now.foot || !now.burning ? `petrol ${Math.round(now.foot * 100)}%` : "petrol: press, then let go" };
    for (const s of sliders()) {
      gui.text(s.x, s.y, says[s.id], now.burning ? theme.ink : theme.dim);
      const v = gui.slider(s.id, s.x, s.y + 1, s.w, values[s.id], { label: s.id, fg: now.burning ? theme.accent : theme.faint });
      void v;                                              // (a finger is followed by itself: see onDown)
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
      if (held && !ptr.presses.size) held = null;            // (a finger the browser took away)
      let s = script && (drive ? drive(dt) : SCRIPTS[script](time - began, engine().numbers, from));
      if (script && !s) { script = null; drive = null; }
      // (A finger on the revs: the engine gets there as an engine does, not at once.)
      if (!s && held?.id === "revs") s = { revs: now.revs + clamp(want - now.revs, -9000 * dt, 9000 * dt), foot: 0.8 };
      s ??= { foot: held?.id === "petrol" ? want : 0 };
      Object.assign(now, turning.update({ burning: now.burning || (script === "start"), starter: false, ...s }, dt), { foot: now.burning || now.starter ? s.foot : 0 });
      heard.update({ revs: now.revs, load: now.load, burning: now.burning, starter: now.starter, body: engine().numbers.body ? body : 0 }, dt);
      if (pops && !old && engine().pipe.why === "pop") popped = time;
      // The other sound of it gets made meanwhile, so that it's there at a press
      if (heard.ready && hasOld()) engine(old ? 0 : 1).work(2);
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
  return { fit, loop, ptr, gui, sound, detach, run, choose, slide, now, get heard() { return heard; }, get engine() { return engine(); }, get body() { return body; }, get car() { return cars[car].id; }, get script() { return script; }, get old() { return !!old; }, get hang() { return !!hang; }, get pops() { return !!pops; }, get grid() { return grid; } };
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
