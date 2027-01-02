// A band to listen to: three riffs, seven players, and a tempo, all of it changed while it plays. A blow, and all of it under water, to hear how it lives with a game's sounds.
// Everything on the screen is one fried-grid. Tap a player to have it hold still.
import { createBand } from "../../addons/fried-riff.js";
import { createFoley, FOLEY } from "../../addons/fried-foley.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound } from "../../addons/fried-sound.js";

export const look = createLook("scratch");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const noise = (freq, to, dur, more) => ({ wave: "noise", freq, to, dur, ...more }), tone = (wave, freq, to, dur, more) => ({ wave, freq, to, dur, ...more });

/** A cymbal in samples of its own, another noise for each ear: what a recipe can't do. Held for two samples each and in 32 levels, like the rest. */
function wide() {
  return [3, 8].map((seed) => {
    const a = new Float32Array(22050); let r = seed * 7919 + 1, was = 0;
    for (let i = 0; i < a.length; i += 2) { r = (r >> 1) ^ (r & 1 ? 0xb400 : 0); const v = r & 1 ? 1 : -1, hi = v - was; was = v; a[i] = a[i + 1] = Math.round(hi * 0.5 * Math.exp((-5 * i) / a.length) * 16) / 16; }
    return a;
  });
}
/** The instruments. The low ones are an E, so that a line's 0 is one. */
export const SOUNDS = {
  kick: { vol: 1, parts: [tone("sine", 190, 46, 0.14), noise(1600, 500, 0.012, { vol: 0.5 })] },
  snare: { vol: 1, takes: 3, parts: [noise(2600, 1500, 0.13), tone("triangle", 240, 170, 0.06, { vol: 0.6 })] },
  hat: { vol: 1, takes: 2, parts: [noise(8000, 7000, 0.035)] },
  crash: { vol: 1, samples: wide, rate: 22050 },
  bass: { vol: 1, parts: [tone("square", 82.41, 82.41, 0.9, { vol: 0.5 }), tone("triangle", 82.41, 82.41, 0.9)] },
  grind: { vol: 1, parts: [tone("square", 164.8, 164.8, 1.1), tone("saw", 247.2, 247.2, 1.1, { vol: 0.8 }), noise(1500, 1200, 0.03, { vol: 0.7 })] },
  pipe: { vol: 1, parts: [tone("square", 329.6, 329.6, 0.9, { vol: 0.6 }), tone("triangle", 659.3, 659.3, 0.5, { vol: 0.5 })] },
};
export const PLAYERS = {
  crash: { sound: "crash", vol: 0.16 }, hat: { sound: "hat", vol: 0.13, pan: 0.3 }, snare: { sound: "snare", vol: 0.32 }, kick: { sound: "kick", vol: 0.38 },
  bass: { sound: "bass", vol: 0.22, one: true }, grind: { sound: "grind", vol: 0.18, pan: -0.25, one: true }, pipe: { sound: "pipe", vol: 0.15, pan: 0.2, one: true },
};
/** Made up for this page. */
export const RIFFS = {
  walk: {
    kick: "x... .... x.x. ....", snare: ".... x... .... x...", hat: "x.x. x.x. x.x. x.xx",
    bass: "0... 0.7. 5... 3.2. | 0... 0.7. 8... 7.5.", pipe: "c... ..f. e... ...- | c... ..f. h..f ...-",
  },
  run: {
    kick: "x.x. ..x. x.x. ..x.", snare: ".... X... .... X..x", hat: "xxxx xxxx xxxx xxxx", crash: "x... .... .... .... | .... .... .... ....",
    bass: "0.00 3.00 5.00 6.5. | 0.00 3.00 8.77 5.3.", grind: "0.-. 3.-. 5... 6.5. | 0.-. 3.-. 8... 7.5.", pipe: ".... .... .... .... | c.e. f.h. j.h. f.e.",
  },
  storm: {
    kick: "xxxx xxxx xxxx xxxx", snare: "..X. ..X. ..X. ..X. | ..X. ..X. ..X. XXXX", hat: "x.x. x.x. x.x. x.x.", crash: "X... .... X... ....",
    bass: "0000 1111 0000 6655 | 0000 1111 8888 7711", grind: "0..- 1..- 0..- 6.5. | 0..- 1..- 8... 7.1.", pipe: "o... p... o... u.t. | o... p... w..w v.p.",
  },
};
const SAYS = { walk: "walk: a tune and a beat", run: "run: the guitar joins in", storm: "storm: no rest for anyone" };

/** The page on a canvas: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), sound = createSound({ voices: 24, ...soundOptions, sounds: { ...FOLEY, ...SOUNDS } });
  const band = createBand(sound, { layers: PLAYERS, riffs: RIFFS, bpm: 132 }), foley = createFoley(sound), players = Object.keys(PLAYERS);
  const quiet = new Set();
  let grid = null, held = false, dirty = true, says = "press play, then change it while it goes on", riff = "walk", bpm = 132, under = false, lit = -1;
  sound.ready();

  const LOW = 80, HIGH = 220;
  function press(name) {
    dirty = true;
    if (name === "play") { if (band.playing) { band.stop(); says = "stopped: nothing rings on"; } else { band.start({ riff, bpm, layers: Object.fromEntries(players.map((n) => [n, quiet.has(n) ? 0 : 1])) }); says = SAYS[riff]; } return; }
    if (RIFFS[name]) { riff = name; says = SAYS[name] + (band.playing ? ", on the next bar" : ""); if (band.playing) band.set({ riff }); return; }
    if (PLAYERS[name]) { const off = !quiet.has(name); if (off) quiet.add(name); else quiet.delete(name); says = off ? `${name} holds still` : `${name} joins in`; if (band.playing) band.set({ layers: { [name]: off ? 0 : 1 } }, "beat"); return; }
    if (name === "blow") { foley.hit({ weight: 1, speed: 1, wet: 0.6, still: 0.1 }); says = "a blow: the band makes room for it"; return; }
    if (name === "under") { under = !under; sound.set({ dull: under ? 0.8 : 0 }); says = under ? "under water, the band too" : "above water again"; }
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

  // (On a wide screen the players stand in two rows and the buttons in one.)
  const wide = () => grid.cols >= 70, foot = () => (wide() ? 6 : 9), slider = () => ({ x: 1, y: grid.rows - foot(), w: grid.cols - 2 });
  const over = (p) => p.y >= slider().y && p.y < slider().y + 3;
  const slide = (p) => { const s = slider(); bpm = Math.round(LOW + clamp((p.x - s.x - 1) / Math.max(1, s.w - 3), 0, 1) * (HIGH - LOW)); if (band.playing) band.set({ bpm }, "step"); dirty = true; };
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = over(p); if (held) slide(p); },
    onMove(p) { if (held) slide(p); },
    onUp() { held = false; },
    onTap(p) { if (over(p)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  /** A player: its name, the bar it plays with the step that is heard, and a tap to have it hold still. */
  function player(name, x, y, w) {
    const theme = gui.theme, off = quiet.has(name), spot = gui.region(name, x, y, w, 3, { label: `${name}, ${off ? "holds still" : "plays"}` }), now = band.playing ? band.riff : riff, line = (RIFFS[now][name] ?? "................").replace(/[ |]/g, "");
    const at = band.playing && band.step >= 0 ? Math.floor(band.step) : -1, from = at >= 0 ? Math.floor(band.into) : 0, bar = from % line.length & ~15, ink = off ? theme.faint : spot.hot ? theme.accent : theme.ink;
    gui.text(x, y, (off ? "- " : "+ ") + name, ink);
    for (let k = 0; k < 16; k++) { const c = line[bar + k], here = at >= 0 && at % 16 === k, px = x + 8 + k + (k >> 2); grid.put(px, y, here && c === "." ? ":" : c, off ? theme.faint : here ? theme.accent : c === "." ? theme.faint : theme.dim); if (here && !off && c !== "." && c !== "-") grid.put(px, y + 1, "^", theme.accent); }
    if (spot.clicked) { press(name); return true; }
    return false;
  }

  function widgets() {
    const { cols, rows } = grid, theme = gui.theme;
    let pressed = false;
    grid.fill(0, 0, cols, rows, " ", 0, look.ground);
    gui.begin(grid, ptr.inside ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false });
    const ear = gui.region("sound", cols - 7, 0, 7, 3, { label: sound.on ? "Turn the sound off" : "Turn the sound on" });
    gui.text(cols - 6, 0, "sound", ear.hot ? theme.accent : theme.ink); gui.text(cols - 6, 1, sound.on ? "=on==" : "-off-", sound.on ? theme.accent : theme.dim);
    if (ear.clicked) { sound.set({ on: !sound.on }); dirty = true; }
    wrapText(says, cols - 9).slice(0, 2).forEach((l, k) => gui.text(1, k, l, theme.ink));
    const top = 3, room = rows - foot() - top, half = Math.ceil(players.length / 2), lines = wide() ? half : players.length, tall = 3, first = top + Math.max(0, (room - lines * tall) >> 1);
    players.forEach((n, i) => { const col = wide() ? Math.floor(i / half) : 0, all = wide() ? 66 : 28; if (player(n, Math.max(1, (cols - all) >> 1) + col * 38, first + (wide() ? i % half : i) * tall, 28)) pressed = true; });
    const s = slider(); gui.text(s.x, s.y, `tempo ${bpm}`, theme.ink); gui.slider("tempo", s.x, s.y + 1, s.w, (bpm - LOW) / (HIGH - LOW), { label: "tempo", fg: theme.accent });
    const songs = Object.keys(RIFFS).map((id) => ({ id, on: riff === id })), rest = [{ id: "play", name: band.playing ? "stop" : "play", on: band.playing }, { id: "blow", on: false }, { id: "under", on: under }], bars = wide() ? [[...songs, ...rest]] : [songs, rest];
    bars.forEach((line, r) => {
      const names = line.reduce((n, b) => n + (b.name ?? b.id).length, 0), pad = clamp(Math.floor((cols - 1 - names - line.length) / line.length), 2, 6);
      let x = Math.floor((cols - names - line.length * (pad + 1) + 1) / 2); const y = rows - 3 * (bars.length - r);
      for (const b of line) {
        const name = b.name ?? b.id, w = name.length + pad, spot = gui.region(b.id, x, y, w, 3, { label: name + (b.on ? ", chosen" : "") }), ink = b.on ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.on ? "=" : "-").repeat(w - 2) + "+";
        grid.put(x, y, edge, ink); grid.put(x, y + 2, edge, ink); grid.put(x, y + 1, "|", ink); grid.put(x + w - 1, y + 1, "|", ink); gui.text(x + (pad >> 1), y + 1, name, ink);
        if (spot.clicked) { press(b.id); pressed = true; }
        x += w + 1;
      }
    });
    gui.end();
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 3, ...loopOptions,
    update() { if (held && !ptr.presses.size) held = false; },
    render() {
      band.update();
      const now = band.playing ? Math.floor(band.step) : -1;
      if (now !== lit) { lit = now; dirty = true; }
      if (!grid || !dirty) return;
      dirty = false;
      if (widgets()) widgets();
      renderer.draw(grid);
    },
  });
  fit();
  widgets();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, sound, band, detach, press, quiet, get riff() { return riff; }, get bpm() { return bpm; }, get under() { return under; }, get grid() { return grid; } };
}

/** Puts the page on its canvas in a browser. */
export function open(options = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("band")), stage = canvas.parentElement;
  const app = createApp({ canvas, ...options, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  return app;
}

if (typeof document !== "undefined" && document.getElementById("band")) open();
