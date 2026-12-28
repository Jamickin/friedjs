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

export function createLoop({ update = null, render = null, step = 1 / 60, maxSteps = 5, raf = null, caf = null, now = null, doc = null } = {}) {
  // (A step of 0 never ends its first frame, and one of NaN never updates.)
  if (!(step > 0)) throw new RangeError(`createLoop: step is ${step}; it is how many seconds one update covers, more than 0: 1 / 60 for sixty updates a second, 1 / 8 for eight.`);
  if (step > 5) console.warn(`fried-loop: step is ${step} seconds between updates. For ${step} updates a second write step: 1 / ${step}.`);
  const requestFrame = raf || ((fn) => requestAnimationFrame(fn));
  const cancelFrame = caf || ((id) => cancelAnimationFrame(id));
  const clock = now || (() => performance.now());
  const page = doc || (typeof document !== "undefined" ? document : null);

  let running = false, handle = 0, last = 0, acc = 0, halted = false, owed = 0;
  const stats = { fps: 0, frameMs: 0, updateMs: 0, renderMs: 0, steps: 0, dropped: 0 };
  const loop = { time: 0, frame: 0, step, speed: 1, stats, start, stop, tick, once, get running() { return running; } };

  // One animation frame, given the clock's reading in milliseconds. Exposed so
  // a test (or a paused game stepping frame by frame) can drive it by hand.
  function tick(ms) {
    let dt = (ms - last) / 1000;
    last = ms;
    if (dt < 0) dt = 0;
    const cap = step * maxSteps;
    if (dt > cap) { stats.dropped += dt - cap; dt = cap; }
    // (The figures go by real time, the updates by the game's own.)
    const real = dt, speed = loop.speed > 0 ? loop.speed : 0, most = cap * Math.max(1, speed), extra = owed * step;
    dt *= speed; owed = 0;
    // (Never more than `most`, also after an update that threw left its time
    // behind: two seconds of throwing was followed by 121 steps in one frame.)
    acc = Math.min(acc + dt, most) + extra;
    halted = false;
    const t0 = clock();
    let steps = 0;
    while (!halted && acc >= step - 1e-9) {          // (stop() in an update: no more of them)
      if (update) update(step, loop.time);
      loop.time += step;
      acc -= step;
      steps++;
    }
    if (acc < 0) acc = 0;
    const t1 = clock();
    if (render) render(acc / step, dt + extra);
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

  function onVisibility() {
    if (!running) return;
    if (page.hidden) { cancelFrame(handle); handle = 0; }
    else if (!handle) { last = clock(); handle = requestFrame(frame); }
  }

  function start() {
    if (running) return loop;
    running = true;
    last = clock(); acc = 0;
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
