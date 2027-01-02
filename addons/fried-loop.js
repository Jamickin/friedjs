// fried-loop.js -- optional addon: a frame loop with a fixed-step simulation.
//
// FriedJS renders when state changes, in a microtask. A game also has to move
// when nothing "changed": flames flicker, a pendulum swings. This is the loop
// for that side of an app:
//
//   const loop = createLoop({
//     update(dt, time) { ... },      // the simulation, always called with the
//                                    // same dt (1/60 s by default), 0..n times
//                                    // per frame, so it behaves the same at
//                                    // 30, 60 or 144 Hz
//     render(alpha, frameDt) { ... } // once per animation frame; alpha (0..1)
//                                    // is how far into the next step we are
//   });
//   loop.start();
//
// How it sits with FriedJS's batching: everything update() and render() do
// happens inside one animation-frame callback, and FriedJS flushes its
// render in the microtask right after that callback. So any state() cells
// they set are batched into at most ONE virtual-DOM render per frame, and
// that render lands before the browser paints the frame. Two rules keep it
// that way:
//   - drive the loop with plain functions, not action(): an action schedules
//     a render every time it is called, changed or not;
//   - set a state() cell only when its value really differs (state() already
//     ignores an identical value, so `hud.value = text` every frame is free
//     while the text is the same).
//
// The loop pauses while the page is hidden, and never tries to catch up more
// than `maxSteps` steps after a stall (it drops the time instead).
//
// For testing a game: `loop.speed` (1) is how fast its time goes: 0 stands
// still, 0.25 is slow, 4 is fast. An update always gets the same dt; there are
// only fewer or more of them a second, so the rules do what they did, sooner
// or later. `loop.once()` is one update at the next frame, also while it
// stands still. What goes by a clock of the app's own isn't slowed.
//
// For a blow that is felt: `loop.impact(IMPACTS.heavy)`, called where the bat
// meets the ball, holds the game's time still for a moment, lets it go on
// slowly and brings it back. The updates are the same ones as ever, only
// later, so the ball lands where it would have. Sparks, flames and colours
// that go by `loop.now` stand still with it; `loop.pace` is how fast time
// goes, for a sound to bend by.

// What a blow does to time, in seconds of the clock on the wall: `still`, then `hold` at the speed `slow`, then `back` to full speed, in
// `steps` jumps or, without them, smoothly.
/** Three to start from: `loop.impact({ ...IMPACTS.heavy, still: 0.14 })`. */
export const IMPACTS = Object.freeze({
  light: Object.freeze({ still: 0.05 }),
  heavy: Object.freeze({ still: 0.1, slow: 0.35, back: 0.2, steps: 3 }),
  perfect: Object.freeze({ still: 0.15, slow: 0.2, hold: 0.25, back: 0.45, steps: 4 }),
});

// How much of the game's time has passed `t` seconds after the blow. (Worked out, not added up picture by picture: so it is the same at 60 and
// at 144 of them a second. Before the blow time went at full speed.)
function passed(b, t) {
  if (t <= 0) return t;
  t -= b.still; if (t <= 0) return 0;
  if (t <= b.hold) return t * b.slow;
  t -= b.hold; const slowly = b.hold * b.slow;
  if (t >= b.back) return slowly + b.back * (1 + b.slow) / 2 + t - b.back;
  const u = t / b.back, n = b.steps, m = Math.floor(u * n), up = n ? (m * (m + 1) / 2 + (u * n - m) * (m + 1)) / ((n + 1) * n) : u * u * u * (1 - u / 2);
  return slowly + t * b.slow + (1 - b.slow) * up * b.back;
}
// How fast it goes just then.
function paceAt(b, t) {
  t = Math.max(0, t) - b.still; if (t < 0) return 0;
  t -= b.hold; if (t < 0) return b.slow; if (t >= b.back) return 1;
  const u = t / b.back, n = b.steps; return b.slow + (1 - b.slow) * (n ? (Math.floor(u * n) + 1) / (n + 1) : u * u * (3 - 2 * u));
}

export function createLoop({ update = null, render = null, step = 1 / 60, maxSteps = 5, reducedMotion = null, raf = null, caf = null, now = null, doc = null } = {}) {
  // (A step of 0 never ends its first frame, and one of NaN never updates.)
  if (!(step > 0)) throw new RangeError(`createLoop: step is ${step}; it is how many seconds one update covers, more than 0: 1 / 60 for sixty updates a second, 1 / 8 for eight.`);
  if (step > 5) console.warn(`fried-loop: step is ${step} seconds between updates. For ${step} updates a second write step: 1 / ${step}.`);
  const requestFrame = raf || ((fn) => requestAnimationFrame(fn));
  const cancelFrame = caf || ((id) => cancelAnimationFrame(id));
  const clock = now || (() => performance.now());
  const page = doc || (typeof document !== "undefined" ? document : null);

  let running = false, handle = 0, last = 0, acc = 0, halted = false, owed = 0, more = 0;
  /** @type {any} */ let blow = null;                 // the one that is felt now: its lengths, and its `age` at the last frame
  let part = "", out = 0, ago = -1;                    // for a blow within an update: which sort of update, how long the frame is, how long ago it was
  const stats = { fps: 0, frameMs: 0, updateMs: 0, renderMs: 0, steps: 0, dropped: 0 };
  const loop = {
    time: 0, frame: 0, step, speed: 1, stats, reducedMotion, start, stop, tick, once, impact, get running() { return running; },
    get pace() { return (loop.speed > 0 ? loop.speed : 0) * (blow ? paceAt(blow, blow.age) : 1); },
    get now() { return loop.time + Math.max(0, Math.min(acc, step)); },
  };

  // One animation frame, given the clock's reading in milliseconds. Exposed so
  // a test (or a paused game stepping frame by frame) can drive it by hand.
  function tick(ms) {
    let dt = (ms - last) / 1000;
    last = ms;
    if (dt < 0) dt = 0;
    const cap = step * maxSteps, whole = dt;
    if (dt > cap) { if (!blow) stats.dropped += dt - cap; dt = cap; }
    // (The figures go by real time, the updates by the game's own.)
    const real = dt, speed = loop.speed > 0 ? loop.speed : 0, most = cap * Math.max(1, speed);
    dt *= speed;
    // (A blow goes by the clock, stall or no stall, and stands still where the game does: the whole of it is played at `speed`.)
    if (blow) {
      const was = blow.age, bent = passed(blow, (blow.age = was + whole * speed)) - passed(blow, was);
      if (bent > dt) stats.dropped += (bent - dt) / speed; else dt = bent;
    }
    more += owed; owed = 0; const extra = more * step;
    // (Never more than `most`, also after an update that threw left its time
    // behind: two seconds of throwing was followed by 121 steps in one frame.)
    const had = blow, from = loop.time + acc;
    acc = Math.min(acc + dt, most);
    halted = false; out = whole * speed;
    const t0 = clock();
    let steps = 0;
    try {
      while (!halted && (acc >= step - 1e-9 || more > 0)) {     // (stop() in an update: no more of them)
        part = acc >= step - 1e-9 ? "own" : "extra"; ago = -1;
        if (update) update(step, loop.time);
        loop.time += step;
        if (part === "own") acc -= step; else more--;
        steps++;
      }
    } finally { part = ""; }
    if (acc < 0) acc = 0;
    // (Where a blow took hold in this very frame, less has passed than the frame had.)
    const went = blow === had ? dt + extra : loop.time + acc - from;
    if (blow && blow.age >= blow.long) blow = null;
    const t1 = clock();
    if (render) render(acc / step, went);
    const t2 = clock();
    loop.frame++;
    stats.steps = steps;
    stats.updateMs += ((t1 - t0) - stats.updateMs) * 0.1;
    stats.renderMs += ((t2 - t1) - stats.renderMs) * 0.1;
    if (real > 0) { stats.frameMs += (real * 1000 - stats.frameMs) * 0.1; stats.fps = 1000 / stats.frameMs; }
    return steps;
  }

  function frame(ms) {
    if (!running) return;
    // (The next frame is asked for whatever happens in this one: an update
    // that throws once must not leave a loop that says it is running and is not.)
    handle = 0;
    try { tick(ms === undefined ? clock() : ms); }
    // (stop() then start() in an update has asked for one already.)
    finally { if (running && !handle) handle = requestFrame(frame); }
  }

  // `n` updates more at the next frame, whatever the speed.
  function once(n = 1) { if (n > 0) owed += Math.floor(n); return loop; }

  /**
   * A blow: time stands still, goes on slowly and comes back. Returns whether it took hold: not where less motion is asked for, and not
   * while another one still has more to hold back than this one. (So a stronger one takes over, and a weaker one cuts nothing short.)
   * `null` ends the one that runs.
   */
  function impact(what = IMPACTS.light) {
    if (!what) { blow = null; return false; }
    const { still = 0, slow = 1, hold = 0, back = 0, steps = 0 } = /** @type {any} */ (what);
    for (const [name, v] of Object.entries({ still, slow, hold, back, steps })) if (!(v >= 0 && v < Infinity)) throw new RangeError(`impact: ${name} is ${v}; still, hold and back are seconds, slow a speed from 0 to 1, and steps how many jumps back to full speed.`);
    if (loop.reducedMotion ?? (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return false;
    const b = { still, slow: Math.min(1, slow), hold, back, steps: Math.floor(steps), long: still + hold + back, takes: 0, age: 0 };
    b.takes = still + (hold + back / 2) * (1 - b.slow); if (!(b.takes > 0)) return false;
    // When it was: in an update, as long ago as what is left of this frame is long. Between two frames, since the last one.
    if (part) { if (ago < 0) ago = part === "own" ? since(acc - step) : 0; } else ago = running ? -Math.max(0, clock() - last) / 1000 * Math.max(0, loop.speed) : 0;
    if (blow) { const t = blow.age - ago, left = blow.takes - (t - passed(blow, t)); if (b.takes <= left + 1e-9) return false; }
    blow = b; b.age = ago;
    // What was left of the frame is bent as well. And the picture that stands still is of the blow, not of the moment before it: the next
    // update is all but due, so `alpha` is 1, and it comes as soon as time goes on. (Not where one update is longer than all of `still`:
    // it would come sooner than without a blow.)
    if (part) { const due = still >= step ? step - 1e-8 : 0; if (part === "own") acc = step + due + passed(b, ago); else if (due) acc = due; }
    return true;
  }
  // How long ago it was that only `left` of this frame's time was still to come.
  function since(left) {
    if (!(left > 0)) return 0; if (!blow) return Math.min(left, out);
    let lo = 0, hi = out; const end = passed(blow, blow.age); for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (end - passed(blow, blow.age - mid) < left) lo = mid; else hi = mid; }
    return hi;
  }

  function onVisibility() {
    if (!running) return;
    if (page.hidden) { cancelFrame(handle); handle = 0; }
    else if (!handle) { last = clock(); handle = requestFrame(frame); }
  }

  function start() {
    if (running) return loop;
    running = true;
    last = clock(); acc = more = 0;
    if (page && page.addEventListener) page.addEventListener("visibilitychange", onVisibility);
    handle = requestFrame(frame);
    return loop;
  }

  function stop() {
    running = false; halted = true;
    if (handle) cancelFrame(handle);
    handle = 0;
    if (page && page.removeEventListener) page.removeEventListener("visibilitychange", onVisibility);
    return loop;
  }

  return loop;
}
