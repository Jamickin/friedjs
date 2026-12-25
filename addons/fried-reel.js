// fried-reel.js -- optional addon: a run of timed shots (a cut scene, a title
// sequence, a tutorial that plays itself).
//
// A sequence of moments, each lasting so long, with things that happen at
// points within them (a sound, a line said), that plays once, can be skipped,
// and says when it is over: the same thirty lines in every app that has a
// cut scene. This is those lines. It draws nothing and owns no clock: you
// step it from your loop and ask it where it is.
//
//   const reel = createReel([
//     { id: "table", dur: 4 },
//     { id: "rings", dur: 4, cues: [[0.12, "chalk"], [0.5, "chalk"]] },   // at 12% and half way through
//   ], { onCue: (name, shot) => sfx.play(name), tail: 0.5 });
//   reel.play(() => game.begin());       // called once, when it ends or is skipped
//   // each step:  reel.step(dt);
//   // each frame: const { index, shot, u, local } = reel.at();   u: 0..1 through the shot
//   reel.skip();                          // ends it now (its onDone runs)
//
// `tail` is how long the last frame holds after the last shot before it ends.
// Plain data: runs in Node.

/**
 * @param {Array<{dur: number, cues?: Array<[number, any]>}>} shots
 * @param {{onCue?: (name: any, shot: any, index: number) => void, tail?: number}} [options]
 */
export function createReel(shots, options = {}) {
  const onCue = options.onCue || null, tail = options.tail || 0;
  const starts = [];
  let total = 0;
  for (const s of shots) { starts.push(total); total += s.dur; }
  let t = -1, done = null, fired = new Set();
  /** Where the reel is at time `time` (default: now): { index, shot, u (0..1 through it), local (seconds into it), start }. */
  function at(time = t) {
    const tt = Math.max(0, Math.min(time, total));
    let i = 0;
    while (i < shots.length - 1 && tt >= starts[i + 1]) i++;
    const local = tt - starts[i], dur = shots[i].dur || 1e-9;
    return { index: i, shot: shots[i], u: Math.max(0, Math.min(1, local / dur)), local, start: starts[i] };
  }
  const reel = {
    length: total,
    get playing() { return t >= 0; },
    get time() { return t; },
    at,
    /** Starts from the beginning; `onDone` runs once, when it ends or is skipped. */
    play(onDone) { t = 0; done = onDone || null; fired = new Set(); },
    /** Ends it now. */
    skip() { if (t < 0) return; t = -1; const d = done; done = null; if (d) d(); },
    /** Moves it on by dt seconds: every cue it passes fires once, in order; past the end (and the tail) it ends. */
    step(dt) {
      if (t < 0) return;
      t += dt;
      for (let i = 0; i < shots.length; i++) for (const [j, [u, name]] of (shots[i].cues || []).entries()) {
        const key = i + ":" + j;                    // (its place in the list: two cues may share a moment and a name)
        if (!fired.has(key) && t >= starts[i] + u * shots[i].dur) { fired.add(key); if (onCue) onCue(name, shots[i], i); }
      }
      if (t >= total + tail) reel.skip();
    },
  };
  return reel;
}
