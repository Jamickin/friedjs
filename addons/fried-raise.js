/**
 * fried-raise.js — a loading screen that is the page itself, built from the
 * top down as the page really arrives.
 *
 * You give it a drawing (an element that already shows the screen to come, or
 * a likeness of it) and what the page is made of, each part with its size:
 *
 *   const r = raise(drawing, { parts: { code: 900000, account: 40000, notes: 40000 } });
 *   await r.read("/assets/app.js", "code");   // counts its bytes as they come
 *   r.full("account");                        // a part that has no bytes to count
 *   await r.work("notes", readNotes);         // or one that is work: done, and then counted
 *   r.over(() => screen.remove());            // the real page is under it: hand over
 *
 * The drawing shows down to as far as the page has got, with an edge where
 * it's being laid. The edge is characters made of the very bytes that came
 * last, with the rows above it still filling in, or a plain line. It is never
 * ahead of what has arrived: with nothing arriving it stands where it is, and
 * after `stall` ms it says so (`data-stalled` on the edge, class `raise-edge`,
 * and in `say`, whose words have the class `raise-words`).
 *
 * What arrives comes in lumps, and the code that arrives keeps the page busy
 * as it starts. So that neither shows, the edge goes at a steady pace, in
 * small steps, towards what's here, `follow` ms behind it or so; and the
 * browser itself moves it (two transforms: a window over the drawing going
 * down, the drawing in it going up as far), so it goes on while the page's own
 * thread is taken.
 *
 * It has to be there before the app's own code is, so `raise` needs nothing
 * outside itself: put it in the page's own <script> with `raise.toString()`
 * when you build, or import it like any other module.
 *
 * Options:
 *   parts   { name: size }, in the order they come. Sizes are only compared
 *           with each other: bytes for files, a fair share for the rest.
 *   kept    the files are on the device already (false). They come all at
 *           once then, so their bytes say nothing of how long it takes, and
 *           what is left is the time each part needs:
 *   shares  { name: share }, in the order they come: used in place of `parts`
 *           when `kept`. Files are still counted by their bytes in `parts`,
 *           and a part with no share counts for nothing.
 *   row     how tall one row of the edge is (8 px).
 *   step    how far it moves at a time (half a row): steps, never a glide.
 *   follow  how long it takes to catch up with what has come (360 ms).
 *   edge    "characters", "line" (default) or "none".
 *   say     ({ part, percent, stalled }) => words on the edge, or "" for none.
 *   quiet   say nothing before this many ms (700): a quick open needs no words.
 *   stall   nothing has come for this long (2500 ms): it's held up.
 */
export function raise(drawing, options = {}) {
  const { parts = {}, kept = false, shares = null, row = 8, step = row / 2, follow = 360, edge = "line", say = null, quiet = 700, stall = 2500 } = options;
  // What each part counts for, and how much of it there is to come (a part that has only a share is all of it at once).
  const weigh = (kept && shares) || parts;
  const names = Object.keys(weigh).filter((name) => weigh[name] > 0);
  const size = {};
  names.forEach((name) => (size[name] = parts[name] > 0 ? parts[name] : weigh[name]));
  const whole = names.reduce((sum, name) => sum + weigh[name], 0) || 1;
  const here = {};
  const began = performance.now();
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // (Measured once: asking again would have the page laid out while it's being built.)
  let h = drawing.clientHeight || window.innerHeight;
  let wide = drawing.clientWidth || window.innerWidth;
  /** Where the edge is going: from one place to another between two moments, and how fast (px a ms). */
  // (From the start the edge itself is on the screen, and nothing of the drawing.)
  const low = edge === "none" ? 0 : row * 3;
  let run = { from: low, to: low, start: began, end: began, pace: 0 };
  let goal = 0;
  let gap = 0; // how long there is between arrivals, more or less (ms)
  let last = began; // when something last came
  let stalled = false;
  let ended = false;
  let frame = 0;
  let timer = 0;
  let moves = []; // the browser's own animations of the two
  let grain = "a loading screen, laid by hand"; // the characters of what came last
  let drawn = "";

  // The window over the drawing: what's above its foot shows.
  const sheet = document.createElement("div");
  sheet.className = "raise-sheet";
  sheet.style.cssText = "position:absolute;inset:0;overflow:hidden;background:inherit;will-change:transform";
  const cover = drawing.parentNode;
  cover.appendChild(sheet);
  sheet.appendChild(drawing);
  drawing.style.willChange = "transform";

  const front = document.createElement("div");
  front.className = "raise-edge";
  front.setAttribute("aria-hidden", "true");
  front.style.cssText = `position:absolute;left:0;right:0;bottom:0;height:${row * 3}px;overflow:hidden;pointer-events:none`;
  const fade = document.createElement("div");
  const lines = [];
  const words = document.createElement("span");
  if (edge === "characters") {
    // Three rows: the one being laid, and two thinner ones ahead of it.
    [1, 0.55, 0.25].forEach((strength) => {
      const line = document.createElement("pre");
      line.style.cssText = `position:static;margin:0;font-family:ui-monospace,Consolas,"DejaVu Sans Mono",monospace;font-size:${row + 2}px;line-height:${row}px;height:${row}px;overflow:hidden;opacity:${strength}`;
      front.appendChild(line);
      lines.push(line);
    });
    // And over them the drawing fills in, a square of it at a time: fewer and fewer still to come.
    const holes = [1, 1, 2, 2, 3, 3];
    const mask = holes.map((n, i) => `linear-gradient(90deg,#000 ${n * 25}%,transparent 0) ${i % 2 ? step * 2 : 0}px ${i * step}px/${step * 4}px ${step}px repeat-x`).join(",");
    fade.style.cssText = `position:absolute;left:0;right:0;bottom:${row * 3}px;height:${holes.length * step}px;background:inherit;-webkit-mask:${mask};mask:${mask}`;
    sheet.appendChild(fade);
  } else if (edge === "line") {
    const line = document.createElement("div");
    line.style.cssText = "position:static;height:3px;background:currentColor";
    front.appendChild(line);
  }
  words.style.cssText = `display:none;position:absolute;left:50%;top:${edge === "line" ? 5 : row}px;transform:translateX(-50%);max-width:96%;overflow:hidden;white-space:nowrap;font-size:${row + 3}px;line-height:${row * 2}px;padding:0 6px`;
  words.className = "raise-words";
  front.appendChild(words);
  if (edge !== "none") sheet.appendChild(front);

  const now = () => names.find((name) => (here[name] || 0) < size[name]) || null;
  // (All of it is 1, and not a hair less for having been added up.)
  const fraction = () => (names.length && !now() ? 1 : Math.min(1, names.reduce((sum, name) => sum + ((here[name] || 0) / size[name]) * weigh[name], 0) / whole));
  /** How far down the edge is at a moment, in whole steps. */
  function laidAt(t) {
    if (t >= run.end) return run.to;
    return run.from + Math.floor(((run.to - run.from) * Math.max(0, t - run.start)) / (run.end - run.start) / step) * step;
  }
  const down = (laid) => `translateY(${laid - h}px)`;
  const up = (laid) => `translateY(${h - laid}px)`;

  /** Puts the two where the edge is, or has the browser take them along the way they're going. */
  function place(t) {
    const was = moves;
    const going = run.end > t && typeof sheet.animate === "function";
    const laid = going ? run.to : laidAt(t);
    sheet.style.transform = down(laid);
    drawing.style.transform = up(laid);
    moves = going
      ? [[sheet, down], [drawing, up]].map(([el, at]) => {
          const move = el.animate([{ transform: at(run.from) }, { transform: at(run.to) }], {
            duration: run.end - run.start,
            easing: `steps(${Math.max(1, Math.round((run.to - run.from) / step))},end)`,
          });
          // (The same moment for both: one a frame after the other would shake the drawing.)
          if (document.timeline) move.startTime = document.timeline.currentTime;
          return move;
        })
      : [];
    was.forEach((move) => move.cancel());
  }

  /** The edge's own look: its characters, its words, whether it's held up. */
  function dress() {
    if (edge === "none" || ended) return;
    front.style.display = fade.style.display = run.to >= h && performance.now() >= run.end ? "none" : "";
    if (stalled) front.setAttribute("data-stalled", "");
    else front.removeAttribute("data-stalled");
    if (lines.length && drawn !== grain) {
      drawn = grain;
      const across = Math.ceil(wide / ((row + 2) * 0.6)) + 1;
      lines.forEach((line, n) => {
        let text = "";
        for (let i = 0; i < across; i++) {
          const c = grain.charCodeAt((i * (n * 2 + 1) + n * 7) % grain.length);
          text += n === 0 ? "=*#%=+@="[c % 8] : n === 1 ? "+=-:. *-"[c % 8] : ".  :  ' "[c % 8];
        }
        line.textContent = text;
      });
    }
    const on = performance.now() - began >= quiet || stalled;
    const text = on && say ? say({ part: now(), percent: Math.floor(fraction() * 100), stalled }) : "";
    words.style.display = text ? "block" : "none";
    if (text && words.textContent !== text) words.textContent = text;
  }

  /** Sets off for what's here now, at a steady pace: no slower than it was going already. */
  function setOff(t) {
    const laid = laidAt(t);
    if (goal <= laid) return;
    const time = fraction() >= 1 ? follow / 2 : Math.min(900, Math.max(follow, gap * 1.5));
    const pace = Math.max((goal - laid) / time, t < run.end ? run.pace : 0);
    run = { from: laid, to: goal, start: t, end: still ? t : t + (goal - laid) / pace, pace };
    place(t);
  }
  function turn() {
    frame = 0;
    if (ended) return;
    const t = performance.now();
    if (goal > run.to) setOff(t);
    // (A browser that can't move them by itself has each step put here.)
    else if (!moves.length) place(t);
    dress();
    if (run.end > t && !moves.length) ask();
    else if (run.to >= h && run.end > t) setTimeout(dress, run.end - t);
  }
  function ask() {
    if (!frame && !ended) frame = requestAnimationFrame(turn);
  }
  function moved() {
    if (ended) return;
    const t = performance.now();
    stalled = false;
    const f = fraction();
    const to = f >= 1 ? h : Math.max(goal, Math.floor((f * h) / step) * step);
    if (to > goal) {
      gap = gap ? gap * 0.7 + Math.min(1500, t - last) * 0.3 : Math.min(1500, t - last);
      last = t;
      goal = to;
    }
    ask();
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      dress();
    }, stall);
  }

  /** `n` more of a part is here; `bytes`, if there are any, become the edge's characters. */
  function got(name, n, bytes) {
    if (!(size[name] > 0) || !(n > 0)) return;
    here[name] = Math.min(size[name], (here[name] || 0) + n);
    if (bytes && bytes.length) {
      let text = "";
      const skip = Math.max(1, Math.floor(bytes.length / 96));
      for (let i = 0; i < bytes.length && text.length < 96; i += skip) text += String.fromCharCode(33 + (bytes[i] % 90));
      grain = text;
    }
    moved();
  }
  /** `share` (0 to 1) of a part is here. It never goes back. */
  function reach(name, share) {
    const n = Math.min(1, Math.max(0, share)) * (size[name] || 0) - (here[name] || 0);
    if (n > 0) got(name, n);
  }
  const full = (name) => reach(name, 1);

  /** Fetches a file and counts it as part of `name` while it comes. Rejects if it doesn't. */
  async function read(url, name, init) {
    const response = await fetch(url, init);
    if (!response.ok) {
      /** @type {any} */ const gone = new Error(`${url} answered ${response.status}`);
      gone.status = response.status;
      throw gone;
    }
    if (!response.body) {
      got(name, (await response.arrayBuffer()).byteLength);
      return;
    }
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      got(name, value.length, value);
    }
  }

  /**
   * A part that is work and no file (a land to lay out, a first picture): lets the browser show
   * how far it has got, does the work, and counts it. Gives back what the work gave.
   */
  async function work(name, make) {
    // (A tab nobody is looking at gets no frames, and has nothing to show.)
    if (!document.hidden) {
      await new Promise((go) => {
        requestAnimationFrame(() => setTimeout(go, 0));
        setTimeout(go, 100);
      });
    }
    const made = await make();
    full(name);
    return made;
  }

  /**
   * The real page is under it: this is over, and `done` is called once the last of it has gone.
   * The page has every tap from now on, whatever still lies over it.
   * `by(cover, done)` may take the cover off in its own way (fried-wash's wave does), and then
   * calls `done`. If it answers false, not this time, or there's none, it goes the plain way:
   * with `ms`, `cover` (the element over the page) goes from the top down in that time, a step at
   * a time, so the drawing becomes the page in place; without, it goes at once.
   */
  function over(done, { by = null, cover: page = by ? cover : null, ms = 0 } = {}) {
    if (ended) return;
    // (What has just come still shows: the browser takes the edge there by itself.)
    if (goal > run.to) setOff(performance.now());
    ended = true;
    window.removeEventListener("resize", measure);
    clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    if (page) page.style.pointerEvents = "none";
    // (Once, however often a takeover calls it.)
    let once = false;
    const gone = () => {
      if (once) return;
      once = true;
      done();
    };
    if (by) {
      try {
        if (by(page, gone)) return;
      } catch (err) {
        console.error("fried-raise: what was to take the loading screen off failed, so it goes the plain way.", err);
      }
      if (once) return;
    }
    if (!page || !ms || still || document.hidden) return gone();
    words.style.display = fade.style.display = "none";
    front.style.display = "";
    front.style.bottom = "auto";
    if (edge !== "none") page.appendChild(front);
    let from = 0;
    const go = () => {
      const t = performance.now();
      from = from || t;
      const y = Math.floor((h * (t - from)) / ms / step) * step;
      if (y >= h) return gone();
      page.style.clipPath = `inset(${y}px 0 0 0)`;
      front.style.top = `${y}px`;
      requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }

  /** The window changed size: the same share of its new height, at once. */
  function measure() {
    h = drawing.clientHeight || window.innerHeight;
    wide = drawing.clientWidth || window.innerWidth;
    const f = fraction();
    goal = f >= 1 ? h : Math.floor((f * h) / step) * step;
    const t = performance.now();
    const laid = Math.max(low, goal);
    run = { from: laid, to: laid, start: t, end: t, pace: 0 };
    drawn = "";
    place(t);
    dress();
  }
  window.addEventListener("resize", measure, { passive: true });
  place(began);
  dress();
  moved();
  if (say) setTimeout(dress, quiet);
  return {
    got,
    reach,
    full,
    read,
    work,
    over,
    /** How far it has got: what's here (0 to 1), and how much of the drawing shows. */
    at: () => ({ fraction: fraction(), part: now(), laid: Math.min(goal, laidAt(performance.now())), stalled, since: performance.now() - last }),
  };
}
