// fried-panel.js -- optional addon: one panel for testing a game, the same in every game.
//
// Every game that is being made grows the same corner of switches: colours on or off, how fine the characters are, how many
// pictures a second, stop the time, one step, start again from number 4821, how fast is this phone. This is that corner. fried
// brings the tools that all games share; the game hands over its own switches, sliders and buttons.
//
//   import { createPanel } from "./fried-panel.js";
//   const panel = createPanel({
//     name: "Village", theme: ui.theme, loop, backing,
//     save: { copy: () => world, load: (o) => { world = o; }, hold: (on) => { keeping = !on; } },
//     groups: { Village: [
//       { number: "Number", min: 1, max: 99999, get: () => seed, set: (v) => { seed = v; } },
//       { button: "Start again with it", press: begin },
//       { switch: "Shadows", get: () => shadows, set: (v) => { shadows = v; }, time: true },
//     ] },
//     changed: () => { dirty = true; },
//   });
//   panel.listen();                    // the ` key, or three fingers held still, opens it
//
// It is made shut, and then there is nothing: no canvas, no element on the page, nothing that runs. Opened, it has a canvas of
// its own over the game's, in the game's colours; shut again it takes all of that away. For players, leave it out: make it only
// where the build says so (`TESTING ? createPanel(...) : null`) and a bundler drops the whole module.
//
// "copy" gives the settings, the figures and the game's saved state as one text; "paste" takes such a text in.
import { createGrid, createGridRenderer, TRANSPARENT } from "./fried-grid.js";
import { createGridUi, fitText, wrapText } from "./fried-grid-ui.js";
import { createPointer } from "./fried-pointer.js";
import { dayControl } from "./fried-day.js";
import { createPeek } from "./fried-peek.js";

const KINDS = ["switch", "choice", "slider", "number", "button", "figure"], HEAD = 3, MARK = "fried-panel 1";
const MANY = 40, LONG = 400, LATE = 50, WINDOW = 10000;             // pictures, and ms, that are timed at most; ms of a gap that shows; ms of gaps that are kept
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), part = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);
const ms = (v) => (v < 0.095 ? v.toFixed(2) : v < 99.5 ? v.toFixed(1) : String(Math.round(v))), why = (e) => String((e && e.message) || e).slice(0, 200);
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
// How things move, in words: fried-smooth's setting says how many pictures a second it asks for.
const paceOf = (v, pictures = 0) => (v <= 0 ? "8-bit" : v >= 1 ? "smooth" : pictures > 0 && pictures < Infinity ? `${Math.round(pictures)} a second` : `${Math.round(v * 100)}% smooth`);
const pairs = (list) => (list || []).map((q) => (Array.isArray(q) ? q : [q, String(q)]));

/**
 * Waits until a canvas has really been drawn. A browser may put that off, and a time taken before it is too good. The picture is handed to
 * a graphics card of its own, one point of which is asked back. `makeCanvas()` makes one. Returns `wait(canvas)`, or null in a browser that can't.
 */
export function createWait(makeCanvas = () => document.createElement("canvas")) {
  let gl = null; try { const c = makeCanvas(); c.width = c.height = 1; gl = c.getContext("webgl2"); } catch { /* none */ }
  if (!gl) return null;
  const t = gl.createTexture(), f = gl.createFramebuffer(), dot = new Uint8Array(4);
  const wait = (canvas) => {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
  /** Lets the card go: a phone has only a few to give. */
  wait.destroy = () => { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); };
  return wait;
}

// A short sum of a text, so that one that was changed or cut on its way is noticed.
function sumOf(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, "0"); }
const pack = (o) => { const t = JSON.stringify(o).replace(/[\x7f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")); return `${MARK} ${t.length} ${sumOf(t)} ${t}`; };
function unpack(text) {
  const m = /fried-panel 1 (\d+) ([0-9a-f]{8}) /.exec(String(text).replace(/[\r\n]+/g, (c, i, all) => (all.slice(0, i).lastIndexOf(MARK) < 0 ? "\n" : "")));
  if (!m) throw new Error(/fried-panel/.test(text) ? "The text is cut off: its last line isn't whole." : "This isn't a text that the panel copied.");
  const all = m.input.slice(m.index + m[0].length), long = +m[1], t = all.slice(0, long);
  if (t.length < long) throw new Error(`The text is cut off: ${thousands(t.length)} of ${thousands(long)} characters came through.`);
  if (sumOf(t) !== m[2]) throw new Error("The text was changed on its way here, so nothing was set.");
  return JSON.parse(t);
}

/**
 * See docs/framework-api.md, "fried-panel.js", for the options. The last row of them is for tests, which bring a page of their own.
 * @param {any} [options]
 */
export function createPanel({
  name = "", version = "", theme = null, plates: metals = null, ornate = false, font = null, loop = null, speed = null, backing = null, fine = null, hour = null, smooth = null, peek = {}, pictures = null, figures = null, timing = {}, save = null, last = null, groups = {}, changed = () => {}, into = null, side = "right",
  size = null, clock = () => performance.now(), raf = (fn) => requestAnimationFrame(fn), caf = (id) => cancelAnimationFrame(id), makeCanvas = () => document.createElement("canvas"), rendererOptions = {}, pointerOptions = {}, wait: waits = undefined,
} = /** @type {any} */ ({})) {
  const gui = createGridUi(theme || {}); if (!(gui.theme.ground >= 0 && gui.theme.ground < TRANSPARENT)) gui.theme.ground = 0x0b0908;
  // (A chosen button is told by its ink and its edge. A ground of its own would stick out round the edge, which runs through the middle of its characters.)
  const T = gui.theme, plain = { ...T, select: T.ground }; let field = T.select, paper = T.ground, metal = /** @type {any} */ (null); const well = field; T.select = T.ground;
  // Worked metal in place of lines, if the game brings fried-plates: the words lie over that, on a canvas that is see-through.
  // (Brought and not imported, so that a game without it has nothing more to load.) What was carved stays while the panel is
  // shut, a few small pictures: opened again, it is there at once.
  function wear(on) {
    if (on && !metals) throw new TypeError("createPanel: the ornate look needs plates: createPlates, from fried-plates.js");
    const open = shown; if (open !== "no") { closeSheet(); shut(true); } if (plates) plates.destroy(); under = plates = gui.skin = null;
    if (on) { under = makeCanvas(); under.setAttribute("aria-hidden", "true"); under.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;"; plates = gui.skin = metals({ canvas: under, makeCanvas, rendererOptions }); }
    metal = plates && plates.look; if (!metal) { Object.assign(T, plain); field = well; paper = plain.ground; } else { Object.assign(T, plates.theme); field = metal.pressed; paper = metal.ground; }
    if (open !== "no") { build(); shown = open; was = 0; mark = null; gaps.length = 0; handle = raf(frame); dirty = true; draw(); }
  }
  const own = [], added = [], typed = new Map(), sliders = new Map(), gaps = [];
  let shown = "no", dialog = null, canvas = null, under = null, plates = null, sheet = null, renderer = null, grid = null, ptr = null, handle = 0, detach = null, off = [], cols = 0, placed = "";
  /** @type {any} */ let job = null;
  let dirty = false, drawn = 0, was = 0, mark = null, rate = 0, cost = 0, told = "", until = 0, grab = null, mine = null, table = null, asked = [], redo = false, looking = null, veil = null, tall = false, unfolded = null, before = "open", awake = null, asking = false;

  // -- the controls: fried's own are made as a game's are ----------------------------------------------------------
  const kindOf = (c) => KINDS.find((k) => c && c[k] !== undefined);
  function check(c, group) {
    const kind = kindOf(c); if (!kind) throw new Error(`fried-panel: a control starts with its kind and its words, { switch: "Shadows", ... }, and the kinds are ${KINDS.join(", ")}. Got ${JSON.stringify(c)}.`);
    const need = kind === "button" ? ["press"] : kind === "figure" ? ["get"] : ["get", "set"], lack = need.filter((k) => typeof c[k] !== "function"); if (kind === "choice" && !Array.isArray(c.of)) lack.push("of"); if (kind === "slider") for (const k of ["min", "max"]) if (!Number.isFinite(c[k])) lack.push(k);
    if (lack.length) throw new Error(`fried-panel: ${kind} "${c[kind]}" lacks ${lack.join(", ")}.`);
    return { ...c, c, kind, words: String(c[kind]), key: (group ? group + "/" : "") + c[kind] };
  }
  if (!speed && loop && "speed" in loop) speed = { list: [[0, "pause"], [0.25, "slow"], [1, "x1"], [4, "x4"]], get: () => loop.speed, set: (v) => { loop.speed = v; }, step: () => loop.once() };
  const paces = speed ? pairs(speed.list) : [], stopped = paces.find((q) => +q[0] === 0), usual = paces.find((q) => +q[0] === 1) || paces.find((q) => +q[0] !== 0);
  if (speed) own.push(check({ choice: "Speed of time", of: paces, get: speed.get, set: speed.set, bare: true, step: speed.step, hold: false }, ""));
  if (hour) own.push(check(dayControl(hour), ""));
  // (How smoothly things move, from in steps as on an old machine to every picture its own. One sees it only in the scene.)
  if (smooth && !smooth.get) { const its = smooth; smooth = { get: () => its.value, set: (v) => { its.value = v; }, say: (v) => paceOf(v, v === its.value ? its.pictures : 0) }; }
  if (smooth) own.push(check({ slider: "Movement", min: 0, max: 1, step: 0.05, look: true, stops: [[0, "8-bit"], [1, "smooth"]], say: paceOf, ...smooth }, ""));
  if (backing) own.push(check({ switch: "Background colours", get: () => !!backing.on, set: (v) => { backing.on = v; }, time: true }, ""));
  if (fine) own.push(check({ slider: "Finer characters", ...fine }, ""));
  /** More controls under a heading. Returns the function that takes them away. */
  function add(group, controls) { const g = { group, list: controls.map((c) => check(c, group)) }; added.push(g); dirty = true; return () => { const i = added.indexOf(g); if (i >= 0) added.splice(i, 1); dirty = true; }; }
  for (const [group, list] of Object.entries(groups)) add(group, list);
  const every = () => [...own, ...added.flatMap((g) => g.list)], settable = () => every().filter((c) => c.set);
  const say = (text, long = 4) => { told = text; until = clock() + long * 1000; dirty = true; };
  // Anything the game is asked to do: what goes wrong in it is said, and the panel goes on.
  function act(c, fn) { try { if (c && c.hold !== false) aside(); fn(); changed(c ? c.words : ""); return true; } catch (e) { say(`The game stopped at that: ${why(e)}`, 8); return false; } finally { dirty = true; } }
  // (A slider that may also be left alone gives null while it is, and has words for that.)
  const alone = (c, v) => c.kind === "slider" && !!c.unset && !Number.isFinite(v);
  const written = (c, v = c.get()) => (alone(c, v) ? String(c.unset) : c.kind === "switch" ? (v ? "on" : "off") : c.kind === "choice" ? (pairs(c.of).find((q) => q[0] === v) || [0, String(v)])[1] : c.say ? c.say(v) : String(v));

  // -- the game's state, out and in -----------------------------------------------------------------------------------
  // It is a text from the moment it is copied, read anew for every load: a game may go on changing the very object it gave.
  const copied = () => JSON.stringify(save.copy()), putIn = (text) => { if (save.load(JSON.parse(text)) === false) throw new Error("the game says no to it"); };
  // Before the first thing that is changed from here, the player's own is kept, and the game is told to stop saving over it: what is
  // tried on this panel stays a try until somebody presses "keep this". A page that is closed meanwhile opens with the player's own.
  function aside() { if (!save || mine !== null) return; mine = { state: copied(), was: settable().filter((c) => !c.bare).flatMap((c) => { try { return [[c, c.get()]]; } catch { return []; } }) };          // (one that is broken doesn't stop the others)
    if (save.hold) save.hold(true); say(save.hold ? "A try: yours is kept." : "It may save over yours.", 6); }
  function giveBack() { if (mine === null) return true; try { putIn(mine.state); for (const [c, v] of mine.was) if (c.get() !== v) c.set(v); } catch (e) { say(`Yours could not be put back: ${why(e)}. Reload the page.`, 12); return false; } settle(); return true; }
  /** The try becomes the player's own: the game saves again. */
  function settle() { if (mine === null) return; mine = null; if (save.hold) save.hold(false); changed("save"); dirty = true; }
  // The game's last try (a throw, a drive) once more: the one a text brought, until the game has made a newer one.
  let brought = null; const lastText = () => { const o = last && last.copy(); return o == null ? null : JSON.stringify(o); };
  function again() { const now = lastText(); if (brought && now !== brought.seen && now !== brought.text) brought = null; const text = brought ? brought.text : now; if (text === null) { say("There is no last try yet."); return; } act(last, () => last.play(JSON.parse(text))); }

  /** Everything as one text: for a person, and in its last line for `load`. */
  function report() {
    const v = view(), nav = typeof navigator !== "undefined" ? navigator : null, d = new Date(), two = (n) => String(n).padStart(2, "0"), out = [`${name || "A game on fried"}${version ? " " + version : ""}`, `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}, screen ${Math.round(v.W)} x ${Math.round(v.H)} at ${+v.dpr.toFixed(2)}`];
    if (nav && nav.userAgent) out.push(nav.userAgent);
    out.push("", "Figures"); for (const [a, b] of lately()) out.push(`  ${a}: ${b}`);
    if (table && table.done) { out.push("", table.smooth ? "How it runs, ms from one picture to the next" : "What a picture costs, ms, drawn back to back"); for (const r of table.rows) out.push(`  ${r.name}: ${table.smooth ? `usual ${ms(r.gap)}, 1 in 20 over ${ms(r.slow)}, longest ${ms(r.longest)}, over 50 ms: ${r.late}${Object.entries(r.parts).map(([k, v]) => `, ${k} ${ms(v)}`).join("")}` : `${ms(r.ms)}, ${ms(r.own)} of it the processor's`}`); for (const t of table.notes) out.push(`  (${t})`); }
    const settings = {}; let group = null;
    for (const c of settable()) { const g = c.key.includes("/") ? c.key.slice(0, c.key.length - c.words.length - 1) : "Settings"; if (g !== group) { group = g; out.push("", g); } let v; try { v = c.get(); } catch (e) { out.push(`  ${c.words}: ${why(e)}`); continue; } out.push(`  ${c.words}: ${written(c, v)}`); if (c.keep !== false) settings[c.key] = alone(c, v) ? null : v; }
    const o = /** @type {any} */ ({ name, settings }), tried = brought ? brought.text : lastText(); if (tried !== null) { o.last = JSON.parse(tried); if (last.say) out.push("", `The last try: ${last.say(o.last)}`); } if (save) try { o.save = JSON.parse(copied()); } catch (e) { out.push("", `The saved state could not be copied: ${why(e)}`); }
    return out.join("\n") + "\n\n" + pack(o) + "\n";
  }
  /** Takes in a text of `report`: the saved state first, and when the game says no to that, nothing else. Returns { set, not, save }: how many settings, the names of those it doesn't have, whether there was a state. Throws an Error that says what is wrong with the text. */
  function load(text) {
    const o = unpack(text); if (name && o.name && o.name !== name) throw new Error(`That text is from ${o.name}, and this is ${name}.`);
    const done = { set: 0, not: [], save: false }, all = settable();
    if (o.save !== undefined && save) {
      const first = mine === null; aside();
      try { putIn(JSON.stringify(o.save)); done.save = true; } catch (e) { if (first) giveBack(); throw new Error(`The saved state was not loaded: ${why(e)}. Nothing was set.`); }
    }
    if (o.last !== undefined && last) brought = { text: JSON.stringify(o.last), seen: lastText() };
    if (Object.keys(o.settings || {}).length) aside();
    for (const [key, v] of Object.entries(o.settings || {})) {
      const c = all.find((q) => q.key === key), fits = c && c.keep !== false && (c.kind === "switch" ? typeof v === "boolean" : c.kind === "choice" ? pairs(c.of).some((q) => q[0] === v) : Number.isFinite(v) || (v === null && alone(c, v)));
      if (!fits) { done.not.push(key); continue; }
      if (c.get() !== v) c.set(c.kind === "switch" || c.kind === "choice" || v === null ? v : clamp(v, c.min ?? -Infinity, c.max ?? Infinity));
      done.set++;
    }
    changed("load"); dirty = true; return done;
  }

  // -- figures ------------------------------------------------------------------------------------------------------
  const count = () => (pictures ? pictures() : loop ? loop.frame : drawn);
  function pace(t) {
    if (!mark) { mark = { t, n: count() }; rate = 0; } else if (t - mark.t >= 1000) { rate = ((count() - mark.n) / (t - mark.t)) * 1000; mark = { t, n: count() }; dirty = true; }
  }
  const worked = () => (loop ? loop.stats.updateMs + loop.stats.renderMs : 0);
  function lately(all = true) {
    const out = [], g = gaps.map((q) => q[1]).sort((a, b) => a - b);
    if (rate) out.push(["Pictures a second", String(Math.round(rate))]); if (loop) out.push(["Worked out in", ms(worked()) + " ms"]);
    if (g.length > 20) out.push(["Between two pictures", ms(part(g, 0.5)) + " ms"], ["1 in 20 takes over", ms(part(g, 0.95)) + " ms"], ["The longest", ms(g[g.length - 1]) + " ms"], ["Over 50 ms", `${g.filter((v) => v > LATE).length} of ${g.length}`], ["This panel itself", ms(cost) + " ms"]);
    if (figures) try { for (const [a, b] of Object.entries(figures() || {})) out.push([a, String(b)]); } catch (e) { out.push(["The game's own", why(e)]); }
    if (all) for (const c of every()) if (c.kind === "figure") try { out.push([c.words, String(c.get())]); } catch (e) { out.push([c.words, why(e)]); }
    return out;
  }

  // -- timing: what a picture costs, and whether it runs smoothly ----------------------------------------------------------
  // The first draws back to back, and its watch runs until the pictures are really there. The second lets the game run as it does, in
  // real time, and looks at the gaps between two pictures. Both take the game as it is now, then as each try sets it, and put all of it back.
  const find = (key) => settable().find((c) => c.key === key) || settable().find((c) => c.words === key);
  function planned(smooth) {
    const plan = [{ name: "as it is now", set: [], go: null }];
    for (const t of timing.tries || []) plan.push({ name: t.name, go: t.go || null, set: Object.entries(t.set || {}).map(([key, v]) => { const c = find(key); if (!c) throw new Error(`the try "${t.name}" sets "${key}", and no control is called that`); return [c, v]; }) });
    if (!smooth) for (const c of settable()) { const now = c.get(); for (const v of c.kind === "switch" ? (c.time ? [!now] : []) : c.time === true ? pairs(c.of).map((q) => q[0]) : Array.isArray(c.time) ? c.time : []) if (v !== now) plan.push({ name: c.kind === "switch" ? `${v ? "with" : "without"} ${c.words}` : `${c.words}: ${written(c, v)}`, go: null, set: [[c, v]] }); }
    return plan;
  }
  function* timed(smooth) {
    const plan = planned(smooth), rows = [], notes = [], kept = save ? copied() : null, held = mine !== null, going = loop && loop.running, stats = loop ? { ...loop.stats } : null, at = speed ? speed.get() : 0, calm = loop ? loop.reducedMotion : null, shapes = [];
    const wait = smooth || timing.finish ? null : waits !== undefined ? waits : createWait(makeCanvas), canvases = () => (timing.canvases ? [].concat(timing.canvases()).filter(Boolean) : []), undo = [];
    const end = () => { if (timing.finish) timing.finish(); else if (wait) for (const c of canvases()) wait(c); };
    let fake = clock(), start = null; const turn = timing.picture || (loop ? () => { fake += 1000 / 60; loop.tick(fake); } : null); if (!smooth && !turn) throw new Error("it needs the loop, or timing.picture");
    const anew = () => { if (start !== null) putIn(start); if (timing.again) timing.again(); }, restore = () => { while (undo.length) { const [c, v] = undo.pop(); c.set(v); } };
    table = { smooth, rows, notes, of: plan.length, done: false };
    try {
      if (save && save.hold && !held) save.hold(true);
      if (timing.start) timing.start(smooth ? "smooth" : "cost"); if (going && !smooth) loop.stop(); if (loop && loop.impact && !smooth) { loop.impact(null); loop.reducedMotion = true; }          // (time that stands still after a blow would look cheap)
      if (speed && stopped && at === stopped[0] && usual) speed.set(usual[0]);
      if (save) start = copied();                                          // (where `start` has put the game is where every try begins)
      // (The first of all is thrown away, or it would be the slowest: a browser is still learning the code. The last is the first again, and
      // tells how far such figures waver by themselves.)
      if (!smooth) { yield; back(plan[0], [], { turn, end, anew }); plan.push({ ...plan[0], name: "as it is now, again" }); table.of++; }
      for (const p of plan) {
        yield; restore(); for (const [c, v] of p.set) { undo.push([c, c.get()]); c.set(v); } if (p.go) p.go(); changed("timing");
        if (smooth) yield* run(p, rows, anew); else back(p, rows, { turn, end, anew });
        if (p === plan[0]) shapes.push(...canvases().map((c) => `${c.width} x ${c.height}`));
        if (!rows[rows.length - 1].n) notes.push(`${p.name}: no picture was drawn.${smooth ? "" : " Give the panel timing.picture."}`);
      }
      table.done = true;
      if (shapes.length) notes.push(`On ${[...new Set(shapes)].map((t) => { const n = shapes.filter((q) => q === t).length; return n === 1 ? `a canvas of ${t}` : `${n} canvases of ${t}`; }).join(" and ")}.`);
      if (!smooth) notes.push(timing.finish || (wait && shapes.length) ? `Timed until they are on the canvas; of the first, ${ms(rows[0].own)} is the processor's. Left out: laying the canvases on the screen, and a phone slowing down when it's warm.` : `The processor's part alone: ${wait || timing.finish ? "the game names no canvas" : "this browser can't tell when a canvas is drawn"}.`);
    } finally {
      const tidy = [() => { if (loop && loop.impact) loop.reducedMotion = calm; }, restore, () => timing.end && timing.end(), () => kept !== null && putIn(kept), () => speed && speed.get() !== at && speed.set(at), () => stats && !smooth && Object.assign(loop.stats, stats), () => going && !loop.running && loop.start(), () => save && save.hold && !held && save.hold(false), () => wait && wait.destroy && wait.destroy(), () => changed("timing")];
      let bad = null; for (const f of tidy) try { f(); } catch (e) { bad = bad || e; }
      gaps.length = 0; was = 0; mark = null; dirty = true; if (bad) throw bad;
    }
  }
  // Back to back: once to get going, once that counts, both from the same moment.
  function back(p, rows, { turn, end, anew }) {
    let n = 0, t = 0, own = 0;
    for (const counts of [false, true]) {
      anew(); for (let k = 0; k < 3; k++) turn(); end(); t = clock(); n = 0; const from = pictures ? pictures() : 0;
      for (let k = 0; k < MANY * 4 && n < (counts ? MANY : 12) && clock() - t < (counts ? LONG : 80); k++) { turn(); n = pictures ? pictures() - from : k + 1; }
      own = clock() - t; end();
    }
    rows.push({ name: p.name, ms: n ? (clock() - t) / n : 0, own: n ? own / n : 0, n });
  }
  // As it runs: driving in, not counted, because the first pictures are slow anywhere, and then counted.
  function* run(p, rows, anew) {
    anew(); const t0 = clock(), warm = (timing.warm ?? 1.5) * 1000, take = (timing.take ?? 5) * 1000, g = [], parts = {}; let last = 0, from = count(), begun = false;
    for (;;) {
      if (timing.during) timing.during((clock() - t0) / 1000, p.name); yield;
      const t = clock(), gap = t - last; last = t; if (t - t0 < warm) continue;
      if (!begun) { begun = true; from = count(); continue; }
      g.push(gap); if (timing.parts) for (const [k, v] of Object.entries(timing.parts() || {})) (parts[k] = parts[k] || []).push(+v);
      if (t - t0 >= warm + take) break;
    }
    g.sort((a, b) => a - b); const half = {}; if (timing.parts) for (const k in parts) half[k] = part(parts[k].sort((a, b) => a - b), 0.5); else if (loop) half["worked out"] = worked();
    rows.push({ name: p.name, gap: part(g, 0.5), slow: part(g, 0.95), longest: g[g.length - 1], late: g.filter((v) => v > LATE).length, n: count() - from, parts: half });
  }
  /** What a picture costs, or with `smooth` how the game runs. Returns a promise of the rows. */
  function measure({ smooth = false } = {}) {
    if (shown === "no") open();
    if (!job) { before = shown; asking = false; closeSheet(); looking = null; veil.end(); job = timed(smooth); shown = "line"; dirty = true; try { const w = typeof navigator !== "undefined" && /** @type {any} */ (navigator).wakeLock; awake = w ? w.request("screen").catch(() => null) : null; } catch { awake = null; } }
    return new Promise((ok, no) => { asked.push([ok, no]); });
  }
  function over(e = null) {
    job = null; shown = before; dirty = true; if (awake) awake.then((l) => l && l.release()).catch(() => {}); awake = null;
    if (e) { table = null; say(`Timing stopped: ${why(e)}`, 8); for (const [, no] of asked.splice(0)) no(e); return; }
    shown = "open"; const rows = table.rows.map((r) => ({ ...r })); for (const [ok] of asked.splice(0)) ok(rows); toTimes = true;
  }
  let toTimes = false;
  function step() { const n = table ? table.rows.length : -1; try { if (job.next().done) over(); else if (table.rows.length !== n) dirty = true; } catch (e) { over(e); } }
  function stopTiming(text = "") { if (!job) return; let bad = null; const j = job; try { j.return(); } catch (e) { bad = e; } over(bad || new Error(text || "you stopped it")); }

  // -- the page: a dialog, so that what fried-grid-ui lays over a canvas (its fields and buttons) goes in it, and keys stop there ----
  function view() {
    if (size) { const v = size(); return { x: 0, y: 0, W: v.w, H: v.h, ...v }; }
    const win = window, root = document.documentElement, W = root.clientWidth || win.innerWidth, H = root.clientHeight || win.innerHeight, q = win.visualViewport, dpr = win.devicePixelRatio || 1;
    // (What a phone's keyboard leaves of the screen. Pinched larger, the page is the page.)
    return q && Math.abs(q.scale - 1) < 0.01 ? { x: q.offsetLeft, y: q.offsetTop, w: Math.min(W, q.width), h: q.height, W, H, dpr } : { x: 0, y: 0, w: W, h: H, W, H, dpr };
  }
  const css = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
  function build() {
    const doc = document; dialog = doc.createElement("dialog"); canvas = makeCanvas();
    dialog.setAttribute("open", ""); dialog.setAttribute("aria-label", "Panel for testing");
    dialog.style.cssText = `display:block;position:fixed;inset:auto;margin:0;padding:0;border:0;max-width:none;max-height:none;overflow:hidden;z-index:2147483000;background:${css(paper)};box-shadow:0 0 0 1px ${css(T.dim)};`;
    canvas.style.cssText = "display:block;position:static;transform:none;margin:0 auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;";
    if (metal) {
      const both = doc.createElement("div"); both.style.cssText = "position:relative;width:max-content;margin:0 auto;"; canvas.style.position = "relative"; both.append(under, canvas); dialog.append(both);
    } else dialog.append(canvas);
    (into || doc.body).append(dialog);
    renderer = createGridRenderer({ canvas, pixels: true, alpha: !!metal, ...(font ? { font } : {}), ...rendererOptions });
    ptr = createPointer({
      ...pointerOptions, toLocal: (x, y) => renderer.cellAt(x, y),
      onDown() { dirty = true; }, onMove() { dirty = true; }, onUp() { dirty = true; }, onLeave() { dirty = true; },
      onTap(p) { const at = gui.nearest(Math.floor(p.x), Math.floor(p.y), { rows: 1, cols: 1 }); gui.tap(at.x, at.y); draw(); },          // (at once: a page may only copy while the tap is being handled)
      // Sideways on a slider moves it; up and down pulls the list.
      onDragStart(p, press) { for (const [key, b] of sliders) if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h && Math.abs(press.cx - press.px) > Math.abs(press.cy - press.py)) { grab = key; look(key); } },
      onDragEnd() { grab = null; }, onWheel(p, dy, e) { if (e && e.preventDefault) e.preventDefault(); wheel(p.x, p.y, dy); dirty = true; },
    });
    const listen = (el, type, fn, how) => { el.addEventListener(type, fn, how); off.push(() => el.removeEventListener(type, fn, how)); };
    for (const [type, fn] of Object.entries(ptr.props)) listen(canvas, type.slice(2), fn, type === "onwheel" ? { passive: false } : undefined);
    // What is done on the panel is not for the game behind it.
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "mousemove", "mouseup", "click", "touchstart", "touchmove", "touchend", "wheel", "contextmenu", "keydown", "keyup"]) listen(dialog, type, (e) => e.stopPropagation());
    const moved = () => { dirty = true; }; if (typeof window !== "undefined") { listen(window, "resize", moved); if (window.visualViewport) for (const t of ["resize", "scroll"]) listen(window.visualViewport, t, moved); }
    listen(doc, "visibilitychange", () => { was = 0; mark = null; if (doc.hidden) stopTiming("the page was hidden"); });
    detach = gui.attach(canvas, () => { dirty = true; }); placed = "";
    veil = createPeek(dialog, { steps: () => (smooth && smooth.get() >= 1 ? Infinity : 4), ...peek, glance: 0, clock, raf: null });
  }
  // The arrow keys on a slider come as a turn of the wheel on it; the wheel itself is the list's.
  const wheel = gui.wheel; gui.wheel = (x, y, dy) => { for (const [key, b] of sliders) if (b.x === x && b.y === y) { const c = every().find((q) => q.key === key); if (c) { const v = c.get(); slide(c, (alone(c, v) ? (c.real ? c.real() : c.min) : v) - Math.sign(dy) * stepOf(c)); } return; } wheel(x, y, dy); };
  const stepOf = (c) => c.step || (c.max - c.min) / 20;
  function slide(c, v) { const s = stepOf(c), to = clamp(+(c.min + Math.round((v - c.min) / s) * s).toFixed(6), c.min, c.max); if (to !== c.get()) { act(c, () => c.set(to)); if (grab !== c.key) look(c.key); } }
  // A slider with `look` is moved to see what it does: while it is in the hand all of the panel fades but that one. After a tap or a key,
  // for a moment. (Found by its key: the controls are the game's, and may have been taken away.)
  function look(key) { const c = every().find((q) => q.key === key); if (!c || !c.look || job || sheet) return; looking = { key, until: clock() + 1000 * (peek.glance ?? 0.9) }; dirty = true; }
  const seen = (t) => { if (looking && grab !== looking.key && t >= looking.until) { looking = null; veil.let(); } if (veil.on) veil.step(t); };

  function open() { if (shown === "no") { build(); was = 0; mark = null; gaps.length = 0; handle = raf(frame); } shown = "open"; asking = false; dirty = true; draw(); }
  function fold(on = true) { if (shown === "no") open(); shown = on ? "line" : "open"; asking = false; closeSheet(); dirty = true; draw(); }
  /**
   * Shut, unless a try runs: then its line asks whether to put back or keep, and only an answer shuts it. (Shut with the try going on, the
   * game would save nothing, and nothing on the screen would say so.) Returns whether it is shut.
   */
  function close() {
    if (shown === "no") return true; stopTiming(); closeSheet(); if (mine === null) { shut(); return true; }
    asking = true; shown = "line"; told = ""; dirty = true; draw(); return false;
  }
  // Time that stood still goes on, or the game would look broken.
  function shut(again = false) {
    if (shown === "no") return; shown = "no"; asking = false; if (handle) caf(handle); handle = 0;
    if (!again && speed && stopped && usual && speed.get() === stopped[0]) act(null, () => speed.set(usual[0]));
    detach(); for (const f of off.splice(0)) f(); renderer.destroy(); veil.end(); looking = null; dialog.remove(); dialog = veil = canvas = renderer = grid = ptr = detach = null; grab = null; told = ""; gui.focus = null; typed.clear();
  }
  const toggle = () => { if (shown === "no") open(); else close(); };

  function frame(t) {
    if (shown === "no") return; handle = raf(frame);
    const now = clock(); drawn++; seen(now);
    if (job) { step(); if (dirty) draw(); return; }
    if (was) { gaps.push([now, now - was]); while (gaps.length && now - gaps[0][0] > WINDOW) gaps.shift(); }
    was = now; pace(now); if (told && now > until) { told = ""; dirty = true; }
    if (dirty || gui.moving) draw();
  }

  // Its size and place: along the bottom of a phone, down the side of a wide screen. As high as it has to be, and no higher than that.
  function fit(total) {
    const v = view(), u = Math.max(1, Math.round(8 * v.dpr)) / v.dpr, wide = v.w >= 640, left = (typeof side === "function" ? side() : side) === "left", c = wide ? Math.min(46, Math.floor(v.w / 2 / u)) : Math.max(20, Math.floor(v.w / u + 1e-6));
    const most = Math.max(HEAD + 4, Math.floor((v.h * (wide || sheet || tall ? 1 : 0.62)) / (u * 2) + 1e-6)), rows = shown === "line" ? HEAD : sheet ? most : Math.min(most, HEAD + total);
    if (!grid || grid.cols !== c || grid.rows !== rows) grid = createGrid(c, rows);
    const key = [c, rows, u, v.x, v.y, v.w, v.h, v.W, v.H, v.dpr, left].join(" "); if (key === placed) return; placed = key;
    renderer.resize(c, rows, c * u, rows * u * 2, v.dpr); if (plates) plates.resize(c, rows, u, v.dpr); const px = (n) => Math.round(n * v.dpr) / v.dpr + "px";
    Object.assign(dialog.style, wide ? { left: left ? px(v.x) : "auto", right: left ? "auto" : px(v.W - v.x - v.w), top: px(v.y), bottom: "auto", width: px(c * u), paddingTop: "env(safe-area-inset-top)", paddingBottom: "0" } : { left: px(v.x), right: "auto", top: "auto", bottom: px(Math.max(0, v.H - v.y - v.h)), width: px(v.w), paddingTop: "0", paddingBottom: "env(safe-area-inset-bottom)" });
  }
  const columns = () => { const v = view(), u = Math.max(1, Math.round(8 * v.dpr)) / v.dpr; return v.w >= 640 ? Math.min(46, Math.floor(v.w / 2 / u)) : Math.max(20, Math.floor(v.w / u + 1e-6)); };

  // -- what is on it: rows, each with a height, that scroll ------------------------------------------------------------------
  function buttons(list, w) {
    // As many to a row as fit, spread over it. [{ id, text, label, on, go }]
    // (Where all of them fit but for the room between them, they stand close.)
    const rows = []; for (const b of list) b.w = Math.min(w, Math.max(5, b.text.length + 2)); const gap = list.reduce((n, b) => n + b.w, 0) <= w && list.reduce((n, b) => n + b.w + 1, -1) > w ? 0 : 1;
    let row = [], used = 0; for (const b of list) { if (row.length && used + gap + b.w > w) { rows.push(row); row = []; used = 0; } used += (row.length ? gap : 0) + b.w; row.push(b); } if (row.length) rows.push(row);
    return rows.map((row) => ({ h: 3, draw(x, y) {
      let spare = w - row.reduce((n, b) => n + b.w, gap * (row.length - 1)), at = x;
      row.forEach((b, k) => { const more = Math.floor(spare / (row.length - k)), W = b.w + more; spare -= more; if (gui.button(b.id, at, y, fitText(b.text, W - 2), { w: W, h: 3, box: true, on: b.on, edge: T.faint, label: b.label || b.text }) && !job) { b.go(); redo = true; } at += W + gap; });
    } }));
  }
  const lines = (text, w, ink = T.dim) => wrapText(text, w).map((t) => ({ h: 1, draw: (x, y) => { gui.text(x, y, t, ink); } }));
  function control(c, w) {
    const out = /** @type {any} */ ([]), value = c.kind === "button" ? null : c.get();
    if (c.kind === "switch") {
      const words = wrapText(c.words, w - 8).slice(0, 3);
      out.push({ h: 3, draw(x, y) { words.forEach((t, k) => gui.text(x, y + (words.length < 3 ? 1 : 0) + k, t, T.ink)); if (gui.button(c.key, x + w - 7, y, value ? "on" : "off", { w: 7, h: 3, box: true, on: value, edge: T.faint, label: `${c.words}: ${value ? "on" : "off"}` }) && !job) { act(c, () => c.set(!value)); redo = true; } } });
    } else if (c.kind === "choice") {
      if (!c.bare) out.push(...lines(c.words, w, T.ink));
      const list = pairs(c.of).map(([v, text]) => ({ id: `${c.key}:${text}`, text, label: `${c.words}: ${text}`, on: v === value, go: () => act(c, () => c.set(v)) }));
      if (c.step) list.splice(stopped ? paces.indexOf(stopped) + 1 : 0, 0, { id: c.key + ":step", text: "step", label: "One step", on: false, go: () => act(c, () => { if (stopped && c.get() !== stopped[0]) c.set(stopped[0]); c.step(); }) });
      out.push(...buttons(list, w));
    } else if (c.kind === "slider") {
      // (One that may be left alone has a button for that at its end, and no mark on it while it is.)
      const all = written(c, value), side = Math.min(c.words.length, w >> 1), text = all.length > w - 1 - Math.min(c.words.length, 4) ? all.slice(0, Math.max(1, w - side - 2)) + "…" : all, none = c.unset ? String(c.unset).slice(0, (w >> 1) - 2) : "", more = none ? none.length + 2 : 0, W = none ? w - more - 1 : w, place = (v) => (alone(c, v) ? -1 : clamp((v - c.min) / (c.max - c.min || 1), 0, 1));
      out.push({ h: 4, draw(x, y) {
        gui.text(x, y, c.words.slice(0, w - text.length - 1), T.ink); gui.text(x + w - text.length, y, text, T.accent);
        const r = gui.region(c.key, x, y + 1, W, 3, { label: `${c.words}: ${all}`, role: "slider", now: Math.round(Math.max(0, place(value)) * 100), most: 100 }), long = W - 4, q = job ? null : r.clicked && r.tap ? r.tap.x : grab === c.key && ptr.at ? ptr.at.x : null;
        sliders.set(c.key, { x, y: y + 1, w: W, h: 3 }); if (q !== null) { slide(c, c.min + clamp((q - x - 2) / (long - 1), 0, 1) * (c.max - c.min)); if (r.clicked) redo = true; }
        if (none && gui.button(c.key + ":unset", x + W + 1, y + 1, none, { w: more, h: 3, box: true, on: alone(c, c.get()), edge: T.faint, label: `${c.words}: ${c.unset}` }) && !job) { if (!alone(c, c.get())) act(c, () => c.set(null)); redo = true; }
        const at = place(c.get()), spot = at < 0 ? -1 : Math.round(at * (long - 1)), edge = r.hot || grab === c.key ? T.accent : T.faint;
        if (plates) { plates.slider(x, y + 2, W, at, { state: grab === c.key ? "held" : r.hot ? "hot" : "", tint: c.tint ? Array.from({ length: 48 }, (_, k) => c.tint(c.min + (k / 47) * (c.max - c.min))) : null }); return; }
        gui.box(x, y + 1, W, 3, { fg: edge }); for (let k = 0; k < long; k++) grid.set(x + 2 + k, y + 2, k === spot ? "█" : c.tint || k < spot ? "━" : "─", k === spot ? T.accent : c.tint ? c.tint(c.min + (k / (long - 1)) * (c.max - c.min)) : k < spot ? T.accent : T.faint);
      } });
      if (c.stops) out.push(...buttons(pairs(c.stops).map(([v, text]) => ({ id: `${c.key}:${text}`, text, label: `${c.words}: ${text}`, on: v === value, go: () => { if (v !== c.get()) act(c, () => c.set(v)); if (c.look) look(c.key); } })), w));
    } else if (c.kind === "number") {
      const to = (v) => { const n = clamp(c.step && c.step % 1 ? v : Math.round(v), c.min ?? -Infinity, c.max ?? Infinity); if (Number.isFinite(n) && n !== c.get()) act(c, () => c.set(n)); };
      out.push(...lines(c.words, w, T.ink), { h: 3, key: c.key, draw(x, y) {
        if (gui.button(c.key + "-", x, y, "-", { w: 5, h: 3, box: true, edge: T.faint, label: c.words + ": less" }) && !job) { to(c.get() - (c.step || 1)); redo = true; }
        if (gui.button(c.key + "+", x + w - 5, y, "+", { w: 5, h: 3, box: true, edge: T.faint, label: c.words + ": more" }) && !job) { to(c.get() + (c.step || 1)); redo = true; }
        // Typed in, and taken when the field is left. It begins empty, the number as it is standing there faintly.
        const now = String(c.get()), typing = gui.focus === c.key; gui.box(x + 6, y, w - 12, 3, { fg: typing ? T.accent : T.faint, plate: "slim", state: typing ? "on" : "" });
        const t = gui.input(c.key, x + 8, y + 1, w - 16, typing ? typed.get(c.key) ?? "" : typed.get(c.key) ?? now, { max: 16, placeholder: now, label: c.words, inputMode: (c.min ?? 0) < 0 ? undefined : c.step && c.step % 1 ? "decimal" : "numeric", bg: T.ground });
        if (gui.focus === c.key) { if (!typing) { redo = true; typed.set(c.key, ""); } else typed.set(c.key, t); } else if (typed.has(c.key)) { const v = parseFloat(typed.get(c.key) !== t && typing ? t : t.replace(",", ".")); typed.delete(c.key); if (Number.isFinite(v)) to(v); redo = true; }
      } });
    }
    let about = [c.real ? `Really ${c.say ? c.say(c.real()) : c.real()}.` : "", c.about].filter(Boolean).join(" "); if (c.cost && (c.kind !== "switch" || value)) try { about += `${about ? " " : ""}${ms(+c.cost())} ms a picture.`; } catch { /* it has none now */ }
    for (const it of out) it.of = c.key;
    if (about) out.push(...lines(about, w)); out.noted = !!about;
    return out;
  }
  function controls(list, w) {
    const out = []; let run = [], noted = false; const flush = () => { if (run.length) out.push(...buttons(run, w)); run = []; };
    for (const c of list) try {
      if (c.kind === "figure") { flush(); noted = false; out.push(...rowsOf(c.words, String(c.get()), w)); continue; }
      if (c.kind === "button") { noted = false; run.push({ id: c.key, text: c.words, on: false, go: () => act(c, () => c.press()) }); if (c.about) { flush(); out.push(...lines(String(c.about), w)); } continue; }
      // (Words under one control, and words over the next: a row between them.)
      flush(); const its = control(c, w); if (noted && c.kind !== "switch") out.push({ h: 1, draw() {} }); out.push(...its); noted = its.noted;
    } catch (e) { out.push(...lines(`${c.words}: ${why(e)}`, w, T.accent)); }
    flush(); return out;
  }
  const row = (a, b, w, ink = T.ink) => ({ h: 1, draw(x, y) { const room = w - b.length - 1; gui.text(x, y, a.length > room ? a.slice(0, Math.max(0, room - 1)) + "." : a, T.dim); gui.text(x + w - b.length, y, b.slice(0, w), ink); } });
  // (A figure may be a whole sentence: then it stands under its name, in as many rows as it needs.)
  const rowsOf = (a, b, w) => (w - b.length - 1 >= Math.min(a.length, 4) ? [row(a, b, w)] : [...lines(a, w), ...lines(b, w, T.ink)]);
  function list(w) {
    const out = [], gap = { h: 1, draw() {} }, head = (t) => out.push(gap, ...lines(t, w, T.accent));
    out.push(...controls(own, w));
    const acts = []; if (loop || timing.picture) acts.push({ id: "cost", text: "what it costs", label: "Time what a picture costs on this machine", go: () => { measure().catch(() => {}); } }); acts.push({ id: "smooth", text: "how smoothly", label: "Let the game run, and see whether it runs smoothly", go: () => { measure({ smooth: true }).catch(() => {}); } });
    if (last) acts.push({ id: "again", text: "same again", label: "The last try once more, just as it was", go: again });
    // (Always as many rows, so that nothing jumps under a finger when a try begins.)
    out.push(...buttons(acts.splice(0), w)); acts.push({ id: "copy", text: "copy", label: "Copy the settings, the figures and the saved state", go: copy }, { id: "paste", text: "paste", label: "Paste what was copied", go: () => openSheet(null) }); if (mine !== null) acts.push({ id: "back", text: "put back", label: "Put mine back", on: true, go: () => { if (giveBack()) say("Yours is back."); } }, { id: "keep", text: "keep", label: "Keep this try as mine", on: true, go: () => { settle(); say("This is yours now."); } });
    out.push(...buttons(acts, w));
    if (table && table.done) times(out, w);
    // Every group under a heading that opens it: thirty controls are found by their headings, not by scrolling. One group alone stands open.
    const seen = added.filter((g) => g.list.length); if (!unfolded && added.length) unfolded = new Set(seen.length === 1 ? [seen[0].group] : []);
    const fig = lately(false); for (const g of [...seen, { group: "Figures", list: null }]) {
      const on = unfolded && unfolded.has(g.group), key = "group/" + g.group, count = (g.list || fig).length;
      out.push({ h: 3, key, draw(x, y) { const r = gui.region(key, x, y, w, 3, { label: `${g.group}, ${on ? "open" : "shut"}` }), ink = r.hot || on ? T.accent : T.ink, n = String(count), by = plates ? 2 : 0; if (plates) plates.plate("slim", x, y, w, 3, on ? "on" : r.hot ? "hot" : ""); gui.text(x + by, y + 1, on ? "▾" : "▸", T.accent); gui.text(x + 2 + by, y + 1, fitText(g.group, w - 6 - 2 * by), ink); if (!plates) for (let k = Math.min(w - 5, g.group.length) + 3; k < w - n.length - 1; k++) grid.set(x + k, y + 1, "─", T.faint); gui.text(x + w - n.length - by, y + 1, n, T.dim); if (r.clicked && !job) { unfolded = unfolded || new Set(); if (on) unfolded.delete(g.group); else { unfolded.add(g.group); goTo = key; } redo = true; } } });
      if (on) { if (g.list) out.push(...controls(g.list, w)); else for (const [a, b] of fig) out.push(...rowsOf(a, b, w)); }
    }
    return out;
  }
  let goTo = "";
  // What was timed, in a table that fits in one screenshot.
  function times(out, w) {
    const { rows, notes, smooth } = table, first = rows[0]; out.push({ h: 1, key: "times", draw() {} });
    if (smooth) {
      const cell = (v, n) => String(v).padStart(n); out.push(...lines("Milliseconds from one picture to the next", w, T.accent), { h: 1, draw: (x, y) => { gui.text(x, y, `${cell("usual", 6)}${cell("1 in 20", 9)}${cell("longest", 9)}${cell("late", 6)}`, T.dim); } });
      for (const r of rows) { const p = Object.entries(r.parts).map(([k, v]) => `${k} ${ms(v)}`).join(", "); out.push(...lines(r.name, w, T.ink), { h: 1, draw: (x, y) => { gui.text(x, y, `${cell(ms(r.gap), 6)}${cell(ms(r.slow), 9)}${cell(ms(r.longest), 9)}${cell(r.late, 6)}`, r === first ? T.accent : T.ink); } }); if (p) out.push(...lines(p, w)); }
      out.push(...lines("16.7 is 60 a second. Late: more than 50 ms, which is seen as a jerk.", w, T.ink));
    } else {
      out.push(...lines("Milliseconds a picture takes", w, T.accent)); for (const r of rows) { const d = r.ms - first.ms, text = r === first ? ms(r.ms) : `${d < 0 ? "-" : "+"}${ms(Math.abs(d))} = ${ms(r.ms)}`, fits = r.name.length + 1 + text.length <= w; if (!fits) out.push(...lines(r.name, w)); out.push(row(fits ? r.name : "", text, w)); }
      out.push(...lines("Under 16.7 can run at 60 a second.", w, T.ink));
    }
    for (const t of notes) out.push(...lines(t, w)); out.push(...buttons([{ id: "times", text: "put this away", on: false, go: () => { table = null; } }], w));
  }
  function status() {
    if (job) return table ? `Timing ${Math.min(table.rows.length + 1, table.of)} of ${table.of}. Leave it alone.` : "Timing";
    if (asking) return "Shut it and:"; if (told) return told; const still = loop && !loop.running ? "stopped" : speed && stopped && speed.get() === stopped[0] ? "paused" : "";
    return `${still ? still + ", " : ""}${rate ? Math.round(rate) + " a second" : "counting"}${loop && !still ? `, ${ms(worked())} ms` : ""}`;
  }

  /** @returns {any} */
  function widgets() {
    const now = clock(), c = columns(), w = c - 3, items = shown === "open" && !sheet ? list(w) : []; let total = 1; for (const it of items) { it.y = total - 1; total += it.h; }
    redo = false; fit(total); sliders.clear(); grid.clear(" ", T.ink, T.ground);
    if (plates) plates.begin();
    gui.begin(grid, ptr.inside && ptr.at ? { x: Math.floor(ptr.at.x), y: Math.floor(ptr.at.y), down: ptr.presses.size > 0 } : { x: -1, y: -1, down: false }, now / 1000);
    if (looking && !items.length) { looking = null; veil.end(); }
    // The line at the top comes first, so that it is what a tap on it means; what runs by under it is drawn over again.
    const line = shown === "line";
    if (mine === null) asking = false; const ask = asking, apart = plates ? 1 : 0, wide = ask ? 22 : 12 + apart;
    if (ask) {
      if (gui.button("ask/back", c - 21, 0, "put back", { w: 10, h: 3, box: true, on: true, edge: T.faint, label: "Put mine back, and close" })) { if (giveBack()) return "close"; asking = false; redo = true; }
      if (gui.button("ask/keep", c - 11, 0, "keep", { w: 6, h: 3, box: true, on: true, edge: T.faint, label: "Keep this try as mine, and close" })) { settle(); return "close"; }
      if (gui.button("ask/on", c - 5, 0, "▴", { w: 5, h: 3, box: true, edge: T.faint, label: "Go on with the try" })) { asking = false; shown = "open"; redo = true; }
    } else if (gui.button("close", c - 5, 0, "×", { w: 5, h: 3, box: true, edge: T.faint, label: "Close" })) { redo = true; if (job) stopTiming(); else return "close"; }
    if (!job && !ask && gui.button("fold", c - 10 - apart, 0, line ? "▴" : "▾", { w: 5, h: 3, box: true, edge: T.faint, label: line ? "Show the panel" : "Only this line" })) { shown = line ? "open" : "line"; redo = true; }
    // (While a try runs, the lowest of its three rows says so; folded, always.)
    const all = wrapText(status(), c - wide), says = mine !== null && !ask && !job && (shown === "line" || (!told && all.length < 3)), text = all.slice(0, says ? 2 : 3); text.forEach((t, k) => gui.text(1, (text.length > 1 || says ? 0 : 1) + k, t, told || ask ? T.accent : T.ink));
    if (says) gui.text(1, 2, (save.hold ? "a try runs, not saved" : "a try is running").slice(0, c - wide), T.accent);
    if (items.length) {
      const n = c * HEAD, top = [grid.ch, grid.fg, grid.bg].map((a) => a.slice(0, n)), H = grid.rows - HEAD, at = gui.scroll("list", 0, HEAD, c, H, total, { flick: !grab, drag: !grab, label: "More of the panel" });
      if (toTimes || goTo) { const it = items.find((q) => q.key === (toTimes ? "times" : goTo)); if (it) { gui.scrollTo("list", it.y); redo = true; } toTimes = false; goTo = ""; }
      if (tall) { const it = items.find((q) => q.key === gui.focus); if (it) gui.scrollTo("list", it.y); }
      if (plates) plates.within(HEAD, grid.rows); if (job) gui.mute(true); for (const it of items) { const y = HEAD + it.y - at; if (y + it.h > HEAD && y < grid.rows) it.draw(1, y); } gui.mute(false); if (plates) plates.within();
      if (looking) {
        // What stays: that control's own rows, as far as they are in sight.
        const its = items.filter((q) => q.of === looking.key), y0 = its.length ? Math.max(HEAD, HEAD + its[0].y - at) : 0, y1 = its.length ? Math.min(grid.rows, HEAD + its[its.length - 1].y + its[its.length - 1].h - at) : 0, tallness = renderer.cell ? renderer.cell.h : 16;
        veil.hold(y1 > y0 ? { x: 0, y: (canvas.offsetTop || 0) + y0 * tallness, w: dialog.offsetWidth || cols * 8, h: (y1 - y0) * tallness } : null);
      }
      top.forEach((a, k) => [grid.ch, grid.fg, grid.bg][k].set(a));
    }
    // (Taller while something is typed, from the next picture on: a tap means what lay there when it came.)
    gui.end(); if (tall !== (gui.focus !== null)) { tall = !tall; redo = true; } return redo;
  }
  function draw() {
    if (shown === "no" || !canvas) return; dirty = false; const t = clock(); let more = /** @type {any} */ (true);
    for (let k = 0; more && k < 4 && shown !== "no"; k++) { more = widgets(); if (more === "close") { close(); return; } }
    if (shown === "no") return; renderer.draw(grid); if (plates) plates.end(); cost += (clock() - t - cost) * (cost ? 0.2 : 1);
  }

  // -- text, out and in ----------------------------------------------------------------------------------------------------
  function copy() {
    let text; try { text = report(); } catch (e) { say(why(e), 8); return; } const done = () => say(`Copied, ${thousands(text.length)} characters.`);
    const clip = typeof navigator !== "undefined" && navigator.clipboard; let sent = null; try { sent = clip && clip.writeText ? clip.writeText(text) : null; } catch { sent = null; }
    if (sent && sent.then) sent.then(done, () => openSheet(text)); else openSheet(text);
  }
  // A real field, over the panel: a finger's own long press, Select all and Paste work in it, whatever the page is allowed to do.
  function openSheet(text) {
    if (shown === "no") return; if (shown === "line") shown = "open"; asking = false; closeSheet(); const doc = document, make = (tag, words, style) => { const e = doc.createElement(tag); if (words) e.textContent = words; e.style.cssText = style; return e; }, f = `font:16px ${font || "ui-monospace,'JetBrains Mono',Menlo,Consolas,'DejaVu Sans Mono',monospace"};`;
    sheet = make("div", "", `position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;gap:8px;padding:8px;box-sizing:border-box;background:${css(paper)};color:${css(T.ink)};${f}font-size:14px;line-height:1.35;`);
    const finger = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
    const line = make("div", text === null ? (finger ? "Hold your finger in the box and choose Paste. Then press Use it." : "Paste it into the box, then press Use it.") : `This page may not copy by itself. ${finger ? "Hold your finger on the text, then Select all and Copy." : "The text is chosen: copy it from here."}`, "flex:none;"), box = make("textarea", "", `flex:1 1 auto;min-height:60px;width:100%;box-sizing:border-box;margin:0;padding:8px;resize:none;border:1px solid ${css(T.dim)};border-radius:0;background:${css(field)};color:${css(T.ink)};${f}`), low = make("div", "", "flex:none;display:flex;gap:8px;");
    box.setAttribute("aria-label", text === null ? "What was copied" : "The text to copy"); box.setAttribute("spellcheck", "false"); box.setAttribute("autocomplete", "off"); box.setAttribute("autocapitalize", "off");
    const button = (words, go) => { const b = make("button", words, `flex:1 1 0;min-width:0;min-height:44px;border:1px solid ${css(T.dim)};border-radius:0;background:${css(paper)};color:${css(T.accent)};${f}`); b.setAttribute("type", "button"); b.addEventListener("click", go); low.append(b); return b; };
    if (text === null) button("Use it", () => { try { const r = load(box.value); closeSheet(); say(`${r.save ? "The saved state is loaded, and " : ""}${r.set} settings ${r.save ? "are" : "were"} set.${r.not.length ? ` Not here: ${r.not.join(", ")}.` : ""}`, 6); draw(); } catch (e) { line.textContent = why(e); line.style.color = css(T.accent); } });
    else { box.value = text; }
    button(text === null ? "Leave it" : "Done", () => { closeSheet(); draw(); });
    sheet.append(line, box, low); dialog.append(sheet); draw(); box.focus();
    if (text !== null) { if (box.select) box.select(); let ok = false; try { ok = !!doc.execCommand && doc.execCommand("copy"); } catch { ok = false; } if (ok) { closeSheet(); say(`Copied, ${thousands(text.length)} characters.`); } }
  }
  function closeSheet() { if (!sheet) return; sheet.remove(); sheet = null; dirty = true; }

  // -- how it is opened --------------------------------------------------------------------------------------------------------
  /** Waits for a key, or for so many fingers held still for half a second; `tab` puts a small # at the left edge, for a page that is for testing. Returns the function that stops it. */
  function listen({ key = "`", fingers = 3, tab = false } = {}) {
    const win = window, down = new Map(), out = []; let timer = 0;
    const on = (type, fn) => { win.addEventListener(type, fn, { capture: true, passive: true }); out.push(() => win.removeEventListener(type, fn, { capture: true })); }, forget = () => { clearTimeout(timer); timer = 0; };
    if (key) on("keydown", (e) => { const t = e.target && e.target.tagName; if (e.key === key && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && t !== "INPUT" && t !== "TEXTAREA") toggle(); });
    if (fingers > 1) {
      // The game has felt the first fingers before the last one lands, and takes two of them for a pinch. So while two are down, their moves
      // are kept back until one of them has really gone somewhere, and then the game is told all of them, one by one, as if nothing had
      // been. When the last finger lands instead, the game's presses are called off: these fingers are the panel's, until all of them are up.
      let ours = false, telling = false, held = []; const hush = (e) => { if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }, touch = (e) => e.pointerType === "touch" && !telling;
      const tell = (type, id, x, y) => {
        const p = down.get(id); if (!p || !p.target || !p.target.dispatchEvent) return; const how = { pointerId: id, pointerType: "touch", isPrimary: p.first, clientX: x, clientY: y }, all = { ...how, bubbles: true, composed: true, cancelable: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointermove" ? 1 : 0 };
        telling = true; try { p.target.dispatchEvent(typeof PointerEvent !== "undefined" ? new PointerEvent(type, all) : Object.assign(new Event(type, all), how)); } finally { telling = false; }
      };
      const letGo = () => { for (const q of held.splice(0)) tell("pointermove", ...q); };
      on("pointerdown", (e) => {
        if (!touch(e)) return; if (e.isPrimary) { down.clear(); ours = false; held = []; }
        down.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, far: 0, first: !!e.isPrimary, target: e.target }); forget(); if (ours) { hush(e); return; }
        if (down.size !== fingers || [...down.values()].some((p) => p.far > 20)) { if (down.size >= fingers) letGo(); return; }
        ours = true; held = []; hush(e); for (const [id, p] of [...down]) if (id !== e.pointerId) tell("pointercancel", id, p.x, p.y);
        timer = setTimeout(() => { timer = 0; toggle(); }, 500);
      });
      on("pointermove", (e) => {
        const p = touch(e) && down.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0));
        if (ours) { if (p.far > 20) forget(); hush(e); } else if (down.size > 1 && down.size < fingers && [...down.values()].every((q) => q.far <= 8)) { held.push([e.pointerId, p.x, p.y]); if (held.length > 300) held.shift(); hush(e); } else letGo();
      });
      for (const type of ["pointerup", "pointercancel"]) on(type, (e) => { if (!touch(e) || !down.has(e.pointerId)) return; forget(); if (ours) hush(e); else letGo(); down.delete(e.pointerId); if (!down.size) ours = false; });
    }
    if (tab) {
      const b = document.createElement("button"); b.setAttribute("type", "button"); b.setAttribute("aria-label", "Panel for testing"); b.textContent = "#";
      b.style.cssText = `position:fixed;left:0;top:50%;z-index:2147482999;width:44px;height:44px;margin:0;padding:0;border:1px solid ${css(T.dim)};border-left:0;border-radius:0;background:${css(paper)};color:${css(T.accent)};font:18px ${font || "ui-monospace,monospace"};touch-action:manipulation;cursor:pointer;`;
      if (typeof tab === "string") b.style.cssText += tab; b.addEventListener("click", toggle); for (const type of ["pointerdown", "pointerup"]) b.addEventListener(type, (e) => e.stopPropagation()); (into || document.body).append(b); out.push(() => b.remove());
    }
    const stop = () => { forget(); for (const f of out.splice(0)) f(); }; listening.push(stop); return stop;
  }
  const listening = []; if (ornate) wear(true);

  return {
    get shown() { return shown; }, get theme() { return T; }, get grid() { return grid; }, get gui() { return gui; }, get canvas() { return canvas; }, get pointer() { return ptr; }, get times() { return table && table.done ? table.rows : null; }, get tried() { return mine !== null; }, get says() { return status(); },
    /** The ornate look, on or off while it runs. */
    get ornate() { return !!metal; }, set ornate(on) { if (!!on !== !!metal) wear(!!on); },
    open, close, toggle, fold, add, listen, report, load, measure, giveBack, keep: settle, again, draw,
    /** All of it away, and nothing waits for a key any more. A try that still runs is put back. */
    remove() { stopTiming(); closeSheet(); giveBack(); shut(); if (plates) wear(false); for (const f of listening.splice(0)) f(); },
  };
}
