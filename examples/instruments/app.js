// A ship's band to listen to: seven players, each alone or all together, and one dial from a quiet evening to a battle.
// Everything on the screen is one fried-grid. Tap a player to hear them alone.
import { createBand } from "../../addons/fried-riff.js";
import { BOOMS, createFoley, FOLEY } from "../../addons/fried-foley.js";
import { createGrid, createGridRenderer } from "../../addons/fried-grid.js";
import { createGridUi, wrapText } from "../../addons/fried-grid-ui.js";
import { createLook } from "../../addons/fried-look.js";
import { createLoop } from "../../addons/fried-loop.js";
import { createPointer } from "../../addons/fried-pointer.js";
import { createSound } from "../../addons/fried-sound.js";
import { crewOf, HEAT, PLAYERS, RIFFS } from "./crew.js";

export const look = createLook("scratch");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SAYS = {
  gurdy: "hurdy gurdy: strings under a wheel, with a drone and a bridge that buzzes", fiddle: "fiddle", guitar: "Spanish guitar: plucked, then strummed", drum: "marching drum with ropes, and a roll",
  stamps: "boots on the deck", fife: "fife", trumpet: "trumpet with no valves",
};
const MOODS = [[0.15, "a quiet evening"], [0.4, "the crew joins in"], [0.65, "a sail in sight"], [0.85, "all hands"], [2, "battle"]];
/** The grain of an old console. */
const ROUGH = { bits: 5, hold: 2 };
const SLOW = 92, FAST = 120, BAR = 12;

/** The same crew once more with that grain, under names of its own, so that one tap goes over to it while the band plays on. */
function coarse() {
  const { sounds, layers } = crewOf(ROUGH), other = (n) => `rough ${n}`, named = (s) => (typeof s === "string" ? other(s) : Object.fromEntries(Object.entries(s).map(([up, n]) => [up, other(n)])));
  return { sounds: Object.fromEntries(Object.entries(sounds).map(([n, s]) => [other(n), s])), layers: Object.fromEntries(Object.entries(layers).map(([n, l]) => [n, { ...l, sound: named(l.sound), ...(l.hard ? { hard: other(l.hard) } : {}) }])) };
}

/** The page on a canvas: `size()` says how big it may be (tests give their own). */
export function createApp({ canvas, size, loopOptions = {}, pointerOptions = {}, rendererOptions = {}, soundOptions = {} }) {
  const renderer = createGridRenderer({ canvas, pixels: true, ...rendererOptions }), gui = createGridUi(look.ui), smooth = crewOf(), rough = coarse();
  const sound = createSound({ voices: 32, ...soundOptions, sounds: { ...FOLEY, ...BOOMS, ...smooth.sounds, ...rough.sounds } }), foley = createFoley(sound), players = Object.keys(PLAYERS);
  const tune = { bpm: SLOW, beats: 2, div: 6, riffs: RIFFS }, warm = (layers) => Object.fromEntries(Object.entries(layers).map(([n, l]) => [n, { ...l, heat: HEAT[n] }]));
  // All of them go by the dial; one alone is wholly there, and louder.
  const bands = [smooth, rough].map(({ layers }) => ({ all: createBand(sound, { ...tune, layers: warm(layers) }), alone: createBand(sound, { ...tune, layers, volume: 1.8, group: "alone" }) }));
  let grid = null, held = false, dirty = true, says = "tap a player to hear them alone, or play to hear them all", who = "", heat = 0, grain = 0, lit = -1, busy = false;
  const first = sound.ready([...Object.keys(smooth.sounds), ...Object.keys(BOOMS)]);

  const mood = () => MOODS.find(([to]) => heat < to)[1], band = () => bands[grain][who === "deck" ? "all" : "alone"], quicker = () => Math.round((SLOW + (FAST - SLOW) * heat) / 4) * 4;
  const hush = () => { for (const b of bands) { b.all.stop(); b.alone.stop(); } };
  function begin(name) { hush(); who = name; if (name) band().start({ riff: name, heat, bpm: name === "deck" ? quicker() : 104 }); }
  function press(name) {
    dirty = true;
    if (name === "play") { const on = who === "deck"; begin(on ? "" : "deck"); says = on ? "stopped" : mood(); return; }
    if (PLAYERS[name]) { const on = who === name; begin(on ? "" : name); says = on ? "stopped" : SAYS[name]; return; }
    if (name === "boom") { foley.boom({ size: 0.6, far: 30 }); says = "a gun: the band goes on under it"; return; }
    if (name === "8-bit" && !busy) {
      const to = 1 - grain, go = () => { const was = who; hush(); grain = to; begin(was); says = to ? "the grain of an old console" : "smooth again"; busy = false; dirty = true; };
      if (to) { busy = true; says = "one moment"; sound.ready(Object.keys(rough.sounds)).then(go); } else go();
    }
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

  // (On a low, wide screen the players stand in two rows.)
  const pairs = () => grid.cols >= 70, slider = () => ({ x: 1, y: grid.rows - 7, w: grid.cols - 2 });
  const over = (p) => p.y >= slider().y && p.y < slider().y + 3;
  const slide = (p) => {
    const s = slider(); heat = clamp((p.x - s.x - 1) / Math.max(1, s.w - 3), 0, 1); dirty = true;
    if (who !== "deck") { says = `${mood()}: press play to hear it`; return; }
    says = mood(); band().set({ heat }, "beat");
    if (quicker() !== pace) { pace = quicker(); band().set({ bpm: pace }, "bar"); }
  };
  let pace = SLOW;
  const ptr = createPointer({
    ...pointerOptions,
    toLocal: (x, y) => renderer.cellAt(x, y),
    onDown(p) { held = over(p); if (held) slide(p); },
    onMove(p) { if (held) slide(p); },
    onUp() { held = false; },
    onTap(p) { if (over(p)) return; const q = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(q.x, q.y); dirty = true; },
  });

  /** What a player does now: the layer of theirs there's most of, and how much, 0 to 1. Alone that's the first, and with the others what the dial says. */
  const does = (name) => {
    let best = { layer: PLAYERS[name][0], much: who === name ? 1 : 0 };
    if (who === "deck") for (const layer of PLAYERS[name]) {
      const [from, full, going = 2, gone = 3] = HEAT[layer] ?? [-1, 0], much = full > from ? Math.min(clamp((heat - from) / (full - from), 0, 1), clamp((gone - heat) / (gone - going), 0, 1)) : clamp((gone - heat) / (gone - going), 0, 1);
      if (much > best.much) best = { layer, much };
    }
    return best;
  };
  /** A player: a name to press, and the bar it plays with the step that is heard. */
  function player(name, x, y, w, h) {
    const theme = gui.theme, on = who === name, { layer, much } = does(name), spot = gui.region(name, x, y, w, h, { label: `${name}, ${on ? "stop" : "hear alone"}` }), now = band();
    const ink = on || spot.hot ? theme.accent : much > 0 || !who ? theme.ink : theme.dim, line = RIFFS.deck[layer].replace(/[ |]/g, "");
    const plays = now.playing && now.step >= 0 && much > 0, into = plays ? Math.floor(now.into) % line.length : 0, bar = into - (into % BAR);
    gui.text(x, y, (on ? "> " : "+ ") + name, ink);
    for (let k = 0; k < BAR; k++) {
      const c = line[(bar + k) % line.length], here = plays && into % BAR === k, px = x + 11 + k + Math.floor(k / 6);
      grid.put(px, y, here && c === "." ? ":" : c, here ? theme.accent : c === "." || !plays ? theme.faint : theme.dim);
    }
    // (How much of it there is.)
    const wide = Math.round(much * 13); if (who === "deck" && wide) grid.put(x + 11, y + 1, "=".repeat(wide), theme.faint);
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
    wrapText(says, cols - 9).slice(0, 3).forEach((l, k) => gui.text(1, k, l, theme.ink));
    const top = 3, room = rows - 7 - top, half = pairs() ? Math.ceil(players.length / 2) : players.length, tall = clamp(Math.floor(room / half), 2, 3), x0 = top + Math.max(0, (room - half * tall) >> 1);
    players.forEach((n, i) => { const all = pairs() ? 62 : 26; if (player(n, Math.max(1, (cols - all) >> 1) + Math.floor(i / half) * 36, x0 + (i % half) * tall, 25, tall)) pressed = true; });
    const s = slider(); gui.text(s.x, s.y, "calm", theme.ink); gui.text(s.x + s.w - 6, s.y, "battle", theme.ink); gui.slider("heat", s.x, s.y + 1, s.w, heat, { label: "from calm to battle", fg: theme.accent });
    const line = [{ id: "play", name: who === "deck" ? "stop" : "play", on: who === "deck" }, { id: "boom", on: false }, { id: "8-bit", on: grain === 1 }];
    const names = line.reduce((n, b) => n + (b.name ?? b.id).length, 0), pad = clamp(Math.floor((cols - 1 - names - line.length) / line.length), 2, 6), y = rows - 3;
    let x = Math.floor((cols - names - line.length * (pad + 1) + 1) / 2);
    for (const b of line) {
      const name = b.name ?? b.id, w = name.length + pad, spot = gui.region(b.id, x, y, w, 3, { label: name + (b.on ? ", chosen" : "") }), ink = b.on ? theme.accent : spot.hot ? theme.ink : theme.dim, edge = "+" + (b.on ? "=" : "-").repeat(w - 2) + "+";
      grid.put(x, y, edge, ink); grid.put(x, y + 2, edge, ink); grid.put(x, y + 1, "|", ink); grid.put(x + w - 1, y + 1, "|", ink); gui.text(x + (pad >> 1), y + 1, name, ink);
      if (spot.clicked) { press(b.id); pressed = true; }
      x += w + 1;
    }
    gui.end();
    return pressed;
  }

  const loop = createLoop({
    step: 1 / 60, maxSteps: 3, ...loopOptions,
    update() { if (held && !ptr.presses.size) held = false; },
    render() {
      const now = band().update(), at = now.playing ? Math.floor(now.step) : -1;
      if (at !== lit) { lit = at; dirty = true; }
      if (!grid || !dirty) return;
      dirty = false;
      if (widgets()) widgets();
      renderer.draw(grid);
    },
  });
  fit();
  widgets();
  const detach = canvas.ownerDocument ? gui.attach(canvas, () => { dirty = true; }) : () => {};
  return { fit, loop, ptr, gui, sound, detach, press, first, band, does, get who() { return who; }, get heat() { return heat; }, get grain() { return grain; }, get says() { return says; }, get grid() { return grid; } };
}

/** Puts the page on its canvas in a browser. */
export function open(options = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("instruments")), stage = canvas.parentElement;
  const app = createApp({ canvas, ...options, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }) });
  for (const [name, fn] of Object.entries(app.ptr.props)) canvas.addEventListener(name.slice(2), fn);
  app.sound.attach(window);
  new ResizeObserver(() => app.fit()).observe(stage);
  app.loop.start();
  return app;
}

if (typeof document !== "undefined" && document.getElementById("instruments")) open();
