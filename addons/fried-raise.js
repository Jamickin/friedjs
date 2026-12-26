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
 *   r.over(() => screen.remove());            // the real page is under it: hand over
 *
 * The drawing shows down to as far as the page has got, in whole rows, with an
 * edge where it's being laid. The edge is characters made of the very bytes
 * that came last, or a plain line. Nothing here runs on a clock: with nothing
 * arriving the edge stands where it is, and after `stall` ms it says so
 * (`data-stalled` on the edge, class `raise-edge`, and in `say`, whose words
 * have the class `raise-words`). It can run behind what has
 * arrived for a few frames, a step at a time, and never ahead of it.
 *
 * It has to be there before the app's own code is, so `raise` needs nothing
 * outside itself: put it in the page's own <script> with `raise.toString()`
 * when you build, or import it like any other module.
 *
 * Options:
 *   parts   { name: size }, in the order they come. Sizes are only compared
 *           with each other: bytes for files, a fair share for the rest.
 *   row     how tall one row is (8 px): everything moves in whole rows.
 *   edge    "characters", "line" (default) or "none".
 *   say     ({ part, percent, stalled }) => words on the edge, or "" for none.
 *   quiet   say nothing before this many ms (700): a quick open needs no words.
 *   stall   nothing has come for this long (2500 ms): it's held up.
 */
export function raise(drawing, options = {}) {
  const { parts = {}, row = 8, edge = "line", say = null, quiet = 700, stall = 2500 } = options;
  const names = Object.keys(parts);
  const whole = names.reduce((sum, name) => sum + Math.max(0, parts[name]), 0) || 1;
  const here = {};
  const began = performance.now();
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tall = () => drawing.clientHeight || window.innerHeight;
  let laid = 0; // px of the drawing on show
  let goal = 0;
  let last = began; // when something last came
  let stalled = false;
  let ended = false;
  let frame = 0;
  let stepped = 0;
  let timer = 0;
  let grain = "a loading screen, laid by hand"; // the characters of what came last

  const front = document.createElement("div");
  front.className = "raise-edge";
  front.setAttribute("aria-hidden", "true");
  front.style.cssText = `position:absolute;left:0;right:0;top:0;height:${row * 3}px;overflow:hidden;pointer-events:none`;
  const lines = [];
  const words = document.createElement("span");
  if (edge === "characters") {
    // Three rows: the one being laid, and two thinner ones it settles out of.
    [1, 0.55, 0.25].forEach((strength) => {
      const line = document.createElement("pre");
      line.style.cssText = `position:static;margin:0;font-family:ui-monospace,Consolas,"DejaVu Sans Mono",monospace;font-size:${row + 2}px;line-height:${row}px;height:${row}px;overflow:hidden;opacity:${strength}`;
      front.appendChild(line);
      lines.push(line);
    });
  } else if (edge === "line") {
    const line = document.createElement("div");
    line.style.cssText = "position:static;height:3px;background:currentColor";
    front.appendChild(line);
  }
  words.style.cssText = `display:none;position:absolute;left:50%;top:${edge === "line" ? 5 : row}px;transform:translateX(-50%);max-width:96%;overflow:hidden;white-space:nowrap;font-size:${row + 3}px;line-height:${row * 2}px;padding:0 6px`;
  words.className = "raise-words";
  front.appendChild(words);
  if (edge !== "none") drawing.parentNode.appendChild(front);

  const fraction = () => Math.min(1, names.reduce((sum, name) => sum + (here[name] || 0), 0) / whole);
  const now = () => names.find((name) => (here[name] || 0) < parts[name]) || null;

  function draw() {
    const h = tall();
    drawing.style.clipPath = laid >= h ? "none" : `inset(0 0 ${h - laid}px 0)`;
    if (edge === "none") return;
    front.style.display = laid >= h ? "none" : "";
    // Low down, the edge stays on the screen with its words.
    front.style.top = `${Math.max(0, Math.min(laid, h - row * 3))}px`;
    if (stalled) front.setAttribute("data-stalled", "");
    else front.removeAttribute("data-stalled");
    if (lines.length) {
      const wide = Math.ceil((drawing.clientWidth || window.innerWidth) / ((row + 2) * 0.6)) + 1;
      lines.forEach((line, n) => {
        let text = "";
        for (let i = 0; i < wide; i++) {
          const c = grain.charCodeAt((i * (n * 2 + 1) + n * 7) % grain.length);
          text += n === 0 ? "=*#%=+@="[c % 8] : n === 1 ? "+=-:. *-"[c % 8] : ".  :  ' "[c % 8];
        }
        line.textContent = text;
      });
    }
    const on = performance.now() - began >= quiet || stalled;
    const text = on && say ? say({ part: now(), percent: Math.floor(fraction() * 100), stalled }) : "";
    words.style.display = text ? "block" : "none";
    if (text) words.textContent = text;
  }

  function step(at) {
    frame = 0;
    if (ended) return;
    // A row or more at a time, 30 times a second at most: steps, never a glide.
    if (at - stepped >= 32 || still) {
      stepped = at;
      const behind = goal - laid;
      if (behind > 0) laid += still ? behind : Math.max(row, Math.ceil(behind / 5 / row) * row);
      laid = Math.min(laid, goal);
      draw();
    }
    if (laid < goal) ask();
  }
  function ask() {
    if (!frame && !ended) frame = requestAnimationFrame(step);
  }
  function moved() {
    if (ended) return;
    last = performance.now();
    stalled = false;
    const h = tall();
    const f = fraction();
    goal = f >= 1 ? h : Math.max(goal, Math.floor((f * h) / row) * row);
    ask();
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      draw();
    }, stall);
  }

  /** `n` more of a part is here; `bytes`, if there are any, become the edge's characters. */
  function got(name, n, bytes) {
    if (!(name in parts) || !(n > 0)) return;
    here[name] = Math.min(parts[name], (here[name] || 0) + n);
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
    const n = Math.min(1, Math.max(0, share)) * (parts[name] || 0) - (here[name] || 0);
    if (n > 0) got(name, n);
  }
  const full = (name) => reach(name, 1);

  /** Fetches a file and counts it as part of `name` while it comes. Rejects if it doesn't. */
  async function read(url, name, init) {
    const response = await fetch(url, init);
    if (!response.ok) {
      const gone = new Error(`${url} answered ${response.status}`);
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
   * The real page is under it. `done` is called when the last of the drawing has gone.
   * With `steps`, `cover` (the element over the page) goes row by row from the top, so the
   * drawing becomes the page in place; without, it goes at once.
   */
  function over(done, { cover = null, steps = 0 } = {}) {
    if (ended) return;
    ended = true;
    window.removeEventListener("resize", measure);
    clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    if (!cover || !steps || still) return done();
    const h = tall();
    let n = 0;
    let at = 0;
    front.style.display = "";
    words.style.display = "none";
    const go = (t) => {
      if (t - at >= 24) {
        at = t;
        if (++n > steps) return done();
        const y = Math.floor(((h * n) / steps) / row) * row;
        cover.style.clipPath = `inset(${y}px 0 0 0)`;
        front.style.top = `${y}px`;
      }
      requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }

  /** The window changed size: the same share of its new height, at once. */
  function measure() {
    laid = goal = 0;
    moved();
    laid = goal;
    draw();
  }
  window.addEventListener("resize", measure, { passive: true });
  draw();
  moved();
  return {
    got,
    reach,
    full,
    read,
    over,
    /** How far it has got: what's here (0 to 1), and how much of the drawing shows. */
    at: () => ({ fraction: fraction(), part: now(), laid, stalled, since: performance.now() - last }),
  };
}
