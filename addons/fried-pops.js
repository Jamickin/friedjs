// fried-pops.js -- optional addon: words that jump out of what happens, BOOM, and words that trail behind what flies, BOOOOOM.
//
//   const board = createBoard({ canvas });                                 // fried-board: the clear canvas over the game's
//   const pops = createPops(board, { words: { BOOM: { size: 4, color: 0xffb020, way: "burst" }, HIT: { color: 0xffffff } } });
//   pops.add("HIT", ship.x, 3, ship.z);                                    // in the game's world
//   pops.add("LEVEL 2", 180, 200, null, { size: 3, long: 2 });             // z null: CSS pixels on the board
//
//   const trails = createTrails(board);
//   const id = trails.start("BOOM", gun.x, gun.y, gun.z, { stretch: "O", tall: 2 });
//   trails.to(id, ball.x, ball.y, ball.z);  ...  trails.end(id);           // as it flies, and when it's there
//
// The game brings the words and says what they look like; for the words that
// physics itself makes, there is fried-comic, which uses these two.
//
// How big: `size` 1 to 7 is the same at any zoom (1 is the smallest that can be
// read, 14 CSS pixels high). `tall` is in the game's own measure (metres): then
// a word gets bigger as the eye comes nearer, fades where it is too small to
// read and isn't drawn beyond that.
//
// A battle can't bury the screen: the same word again close by counts up, "HIT
// ×12", one that would lie over another makes way, there are `most` at once, and
// when there is no room the smallest goes first. `board.loud` turns all that down.
import { BEATS, createBoard, STAGES, TIMES_SIGN, wideOf } from "./fried-board.js";

/** What a word is where nothing is said. long: seconds; gather: the same word again close by counts up (true), is left out ("once") or is another word (false). */
export const POP = Object.freeze({ size: 1, tall: 0, color: 0xfff0c0, long: 1, way: "hop", gather: true });
const HIGH = 7, READ = 2, LEAST = 1.2, HUGE = 5;          // (dots: what can be read, in CSS pixels a dot; what is gone; and no bigger than this)
const SLOTS = [0, -1, 1];

// How each letter moves, in dots: `i` of `n` letters, `t` seconds old, `b` the step it is in. Up is below 0.
const WAYS = {
  /** It stands there. */
  still() {},
  /** The letters hop, one after another. */
  hop(o, i, n, t, b) { if (b - 1 - i === 0 || b - 2 - i === 0) o.y = -1; },
  /** Out of the middle, and it shakes. */
  burst(o, i, n, t, b, g) { const m = i - (n - 1) / 2; if (b < 5) { o.x = m * (b < 1 ? -0.6 : 0.5) + ((b * 7 + i * 3 + g) % 3) - 1; o.y = ((b * 5 + i * 2 + g) % 3) - 1; } else o.x = m * 0.5; o.y += Math.abs(m) * 0.6; },
  /** It rings: to and fro, less and less. */
  ring(o, i, n, t, b) { const much = Math.max(0, 2.4 - t * 2.6); o.y = Math.round(Math.sin(i * 1.5 - b * 1.9) * much); },
  /** Thrown up, and falls back. */
  splash(o, i, n, t) { const m = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, v = 26 - 9 * m * m, s = Math.min(t, 0.55); o.y = -(v * s - 30 * s * s) * 0.8; o.x = m * 4 * Math.min(1, t * 2.2); },
  /** As flames: it climbs, and flickers. */
  rise(o, i, n, t, b, g) { o.y = -t * 7 + ((b + i * 2 + g) % 3 === 0 ? -1 : 0); },
  /** It drops to the ground and lies there, each letter a little later. */
  fall(o, i, n, t) { const s = Math.max(0, t - i * 0.04); o.y = -Math.max(0, 9 - 120 * s * s) + (s > 0.28 && s < 0.4 ? -1 : 0); },
};
/** The ways a word can move. */
export const POP_WAYS = Object.freeze(Object.keys(WAYS));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
// How big a dot is, in CSS pixels, for something of `size`, or `tall` where a metre is `unit` pixels: below LEAST it can't be read.
const cssOf = (board, size, tall, unit) => (tall > 0 && unit > 0 ? Math.min(HUGE, (tall * unit) / HIGH / board.ratio) : 1 + clamp(size, 1, 7));
const dotsOf = (board, css) => (css < LEAST ? 0 : board.dot(clamp(css, READ, 8)));

/**
 * words: what the game's words look like, by word, each part of POP. most: how many at once. near: CSS pixels within which the same word is the same one. within: and seconds.
 * @param {ReturnType<typeof createBoard>} board
 */
export function createPops(board, { words = {}, most = 24, near = 64, within = 0.7 } = {}) {
  const list = Array.from({ length: most }, () => ({ live: false, word: null, x: 0, y: 0, z: null, size: 1, tall: 0, color: 0, long: 1, way: "hop", time: 0, born: 0, count: 1, slot: 0, seed: 0, px: 0, py: 0, k: 0, css: 0, half: 0 })), off = { x: 0, y: 0 };
  let now = 0, turn = 0, started = false;
  const room = () => Math.max(board.loud > 0 ? 1 : 0, Math.round(most * clamp(board.loud, 0, 1)));
  const wideOf_ = (p) => p.word.wide + (p.count > 1 ? 4 + wideOf(TIMES_SIGN) + board.digits(p.count) : 0);
  const pops = {
    on: true, words,
    /** How many there are. */
    get count() { let n = 0; for (const p of list) if (p.live) n++; return n; },
    /** A word, there, now: at the time of the last `board.draw`, or `time`. how: any of POP; left out, what `words` says of it. -> whether it is shown */
    add(text, x, y, z = null, how = null, time = now) {
      if (!pops.on || !board.on || !(board.loud > 0) || !(board.width > 0)) return false; const like = words[text] || POP, get = (k) => (how && how[k] !== undefined ? how[k] : like[k] !== undefined ? like[k] : POP[k]), size = get("size"), tall = get("tall"), at = board.project(x, y, z); if (!at) return false;
      const css = cssOf(board, size, tall, at.unit), k = dotsOf(board, css); if (!k) return false; const px = at.x, py = at.y, W = board.width * board.ratio, H = board.height * board.ratio; if (px < 0 || py < 0 || px > W || py > H) return false;
      const word = board.word(text), gather = get("gather"), reach = near * board.ratio * (1 + 2.5 * (1 - clamp(board.loud, 0, 1))); let free = null, least = null, n = 0, twin = null, best = reach * reach;
      for (const p of list) { if (!p.live) { free ||= p; continue; } n++; if (!least || p.css < least.css || (p.css === least.css && p.born < least.born)) least = p; if (gather && p.word === word && time - p.time < within && p.size === size) { const d = (p.px - px) ** 2 + (p.py - py) ** 2; if (d < best) { best = d; twin = p; } } }
      if (twin) { if (gather === "once") { twin.tall = Math.max(twin.tall, tall); return true; } if (twin.count < 9999) twin.count++; twin.time = time; return true; }
      let p = free; if (n >= room() || !p) { if (!least || least.css > css) return false; p = least; p.live = false; }
      // (where there is a word already, it goes above or below that; and where there is one on each side, those in its own place go, once they have been read, or if it is a good deal bigger: so words don't flicker in one place)
      const half = ((word.wide + 2) * k) / 2, tall_ = (HIGH + 3) * k, over = (q, Y) => q.live && Math.abs(q.px - px) < half + q.half && Math.abs(q.py - Y) < (tall_ + (HIGH + 3) * q.k) / 2; let slot = -1; for (let s = 0; s < SLOTS.length && slot < 0; s++) { let hit = false; for (const q of list) if (over(q, py + SLOTS[s] * tall_)) { hit = true; break; } if (!hit) slot = s; }
      if (slot < 0) { for (const q of list) if (q.css > css * 0.7 && time - q.born < 0.35 && over(q, py)) return false; for (const q of list) if (over(q, py)) q.live = false; slot = 0; }
      p.live = true; p.word = word; p.x = x; p.y = y; p.z = z; p.size = size; p.tall = tall; p.color = get("color"); p.long = get("long"); p.way = WAYS[get("way")] ? get("way") : "hop"; p.time = p.born = time; p.count = 1; p.slot = SLOTS[slot]; p.seed = turn++ % 7; p.px = px; p.py = py + p.slot * tall_; p.k = k; p.css = css; p.half = half; return true;
    },
    /** All of them gone. */
    clear() { for (const p of list) p.live = false; },
    draw(time) {
      if (started && time < now - 1) pops.clear(); started = true; now = time; const W = board.width * board.ratio, calm = board.calm, fine = !!board.smooth && board.smooth.value > 0; let over = -room(); for (const p of list) if (p.live) over++;
      for (const p of list) {
        if (!p.live) continue; if (over > 0) { let small = true; for (const q of list) if (q.live && q.css < p.css) { small = false; break; } if (small) { p.live = false; over--; continue; } }
        const t = Math.max(0, board.beat(time - p.time)), old = t / p.long; if (!(old < 1)) { p.live = false; continue; } const at = board.project(p.x, p.y, p.z); if (!at) { p.live = false; continue; }
        const css = cssOf(board, p.size, p.tall, at.unit); let k = dotsOf(board, css); p.css = css; if (!k) { p.live = false; continue; } const wide = wideOf_(p); while (k > 1 && (wide + 2) * k > W) k--;
        // (it comes in bigger than it is, and lands)
        if (!calm && p.way !== "still" && t < 2 / BEATS - 1e-6) { const grown = t < 1 / BEATS - 1e-6 ? k + Math.ceil(k * 0.4) : k + Math.ceil(k * 0.15); if ((wide + 2) * grown <= W) k = grown; }
        let x = at.x - (wide * k) / 2, y = at.y + p.slot * (HIGH + 3) * k - (HIGH * k) / 2; if (!calm && p.way === "hop") y -= old * HIGH * 0.8 * k; if (!fine) { x = Math.round(x / k) * k; y = Math.round(y / k) * k; } x = Math.round(clamp(x, k, Math.max(k, W - (wide + 1) * k))); y = Math.round(y); p.px = x + (wide * k) / 2; p.py = y + (HIGH * k) / 2; p.k = k; p.half = ((wide + 2) * k) / 2;
        const last = Math.min(0.3, p.long / 2) / p.long, going = (old - (1 - last)) / last, stage = calm || going < 0 ? 0 : Math.min(STAGES - 1, 1 + Math.floor(going * (STAGES - 1))); let seen = css < READ ? 0.4 + 0.6 * ((css - LEAST) / (READ - LEAST)) : 1; if (calm && going > 0) seen *= 1 - Math.floor(going * 4) / 4; if (seen < 1) board.fade(seen);
        const b = Math.floor(t * BEATS + 1e-6), move = WAYS[calm ? "still" : p.way], n = p.word.n; let X = x, x0 = x, x1 = x, y0 = y, y1 = y + (HIGH + 2) * k;
        for (let i = 0; i < n; i++) { off.x = off.y = 0; move(off, i, n, t, b, p.seed); const dx = Math.round(fine ? off.x * k : Math.round(off.x) * k), dy = Math.round(fine ? off.y * k : Math.round(off.y) * k), step = board.letter(p.word.signs[i], X + dx, y + dy, k, p.color, stage); if (X + dx < x0) x0 = X + dx; if (X + dx + step > x1) x1 = X + dx + step; if (y + dy < y0) y0 = y + dy; if (y + dy + (HIGH + 2) * k > y1) y1 = y + dy + (HIGH + 2) * k; X += step; }
        board.touch(x0 - k, y0 - k, x1 + k, y1); if (p.count > 1) { X += 3 * k; X += board.letter(TIMES_SIGN, X, y, k, 0xffffff, stage); board.number(p.count, X, y, k, 0xffffff, stage); board.touch(X - 7 * k, y - k, X, y1); } if (seen < 1) board.fade(1);
      }
    },
  };
  return board.add(pops);
}

/**
 * Words that are drawn out behind what moves, along the way it went. The letter `stretch` comes again and again, one for every letter's width that it gets further; the first letters stand
 * where it set off and the last one comes close behind it, so that what flies is still seen. Read from left to right, or from the top down, whichever way it flies.
 * most: how many at once; letters: how many letters at most; long: seconds that the word hangs there once it has arrived.
 */
export function createTrails(board, { most = 8, letters = 18, long = 0.5 } = {}) {
  const DOTS = 24, list = Array.from({ length: most }, (_, i) => ({ live: false, id: i, word: null, head: 0, tail: 0, wide: 1, color: 0, tall: 0, size: 1, at: new Float64Array(DOTS * 3), n: 0, gap: 1, every: 0, since: 0, x: 0, y: 0, z: 0, flip: 0, done: -1, css: 1, hangs: 0.5 })), sx = new Float64Array(DOTS + 1), sy = new Float64Array(DOTS + 1), sl = new Float64Array(DOTS + 1);
  let now = 0, next = 1;
  const room = () => Math.round(most * clamp(board.loud, 0, 1)), find = (id) => { if (!(id > 0)) return null; const t = list[id % most]; return t.live && t.id === id ? t : null; };
  const trails = {
    on: true,
    get count() { let n = 0; for (const t of list) if (t.live) n++; return n; },
    /** Something sets off, at (x, y, z). how: `stretch` the letter that comes again (the first one that stands twice, or the middle one), `size` or `tall`, `color`, `long`. -> its number for `to` and `end`, or 0 where there is no room or it's too small to read. */
    start(text, x, y, z, how = null, time = now) {
      if (!trails.on || !board.on || !(board.width > 0) || !room()) return 0; const at = board.project(x, y, z), size = (how && how.size) || 1, tall = (how && how.tall) || 0; let css = at ? cssOf(board, size, tall, at.unit) : 0; if (css < LEAST) return 0; const W = board.width * board.ratio, H = board.height * board.ratio; if (at.x < -0.6 * W || at.y < -0.6 * H || at.x > 1.6 * W || at.y > 1.6 * H) return 0; if (at.x < 0 || at.y < 0 || at.x > W || at.y > H) css *= 0.5;
      let t = null, n = 0, least = null, much = 0; for (const q of list) if (!q.live) t ||= q; else { n++; const v = q.done >= 0 ? -1 : q.css; if (!least || v < much) { least = q; much = v; } } if (n >= room() || !t) { if (!least || much >= css) return 0; t = least; }
      const word = board.word(text); let head = -1; if (how && how.stretch) { const s = board.word(how.stretch).signs[0]; for (let i = 0; i < word.n && head < 0; i++) if (word.signs[i] === s) head = i; } for (let i = 1; i < word.n && head < 0; i++) if (word.signs[i] === word.signs[i - 1]) head = i; if (head < 0) head = word.n >> 1;
      const slot = list.indexOf(t); t.live = true; t.id = next++ * most + slot; t.word = word; t.head = head; t.color = (how && how.color) ?? 0xffc040; t.size = size; t.tall = tall; t.n = 1; t.at[0] = t.x = x; t.at[1] = t.y = y; t.at[2] = t.z = z; t.every = 0; t.since = 0; t.flip = 0; t.done = -1; t.css = css; t.hangs = (how && how.long) ?? long; return t.id;
    },
    /** It is here now. */
    to(id, x, y, z) {
      const t = find(id); if (!t || t.done >= 0) return; const d = Math.sqrt((x - t.x) ** 2 + (y - t.y) ** 2 + (z - t.z) ** 2); t.since += d; t.x = x; t.y = y; t.z = z; if (!(t.every > 0)) t.every = d;
      if (t.since >= t.every && d > 0) { if (t.n === DOTS) { for (let i = 1; i * 2 < DOTS; i++) for (let a = 0; a < 3; a++) t.at[i * 3 + a] = t.at[i * 6 + a]; t.n = DOTS >> 1; t.every *= 2; } t.at[t.n * 3] = x; t.at[t.n * 3 + 1] = y; t.at[t.n * 3 + 2] = z; t.n++; t.since = 0; }
    },
    /** It has arrived: the word hangs there for a moment, and falls apart from its beginning on. */
    end(id, time = now) { const t = find(id); if (t && t.done < 0) t.done = time; },
    clear() { for (const t of list) t.live = false; },
    draw(time) {
      if (time < now - 1) trails.clear(); now = time; const W = board.width * board.ratio, H = board.height * board.ratio, fine = !!board.smooth && board.smooth.value > 0, calm = board.calm;
      for (const t of list) {
        if (!t.live) continue; const gone = t.done >= 0 ? board.beat(time - t.done) / t.hangs : 0; if (gone >= 1) { t.live = false; continue; }
        // The way it went, on the board.
        let n = 0, ok = true, unit = 0; for (let i = 0; i <= t.n; i++) { const o = i * 3, p = i < t.n ? board.project(t.at[o], t.at[o + 1], t.z === null ? null : t.at[o + 2]) : board.project(t.x, t.y, t.z); if (!p) { ok = false; break; } if (i === t.n) unit = Math.max(unit, p.unit); else if (!i) unit = p.unit; if (n && p.x === sx[n - 1] && p.y === sy[n - 1]) continue; sx[n] = p.x; sy[n] = p.y; sl[n] = n ? sl[n - 1] + Math.sqrt((p.x - sx[n - 1]) ** 2 + (p.y - sy[n - 1]) ** 2) : 0; n++; }
        const css = ok ? cssOf(board, t.size, t.tall, unit) : 0, k = dotsOf(board, css); if (!k) { if (ok) t.live = false; continue; } t.css = css; if (n < 2) continue; const far = sl[n - 1], ex = (sx[n - 1] - sx[0]) / far, ey = (sy[n - 1] - sy[0]) / far, lean = Math.min(1, Math.abs(ey) / (Math.abs(ex) + 1e-6));
        if (!t.flip && far > 6 * k) t.flip = (Math.abs(ex) > Math.abs(ey) * 0.6 ? ex > 0 : ey > 0) ? 1 : -1; const one = (wideOf(t.word.signs[t.head]) + 1) * k, pace = Math.max(one * (1 - lean) + (HIGH + 3) * k * lean, one), word = t.word, reach = far - pace * (t.done >= 0 ? 0.6 : 1.3), fits = Math.floor(reach / pace); if (fits < 1) continue;
        const count = Math.min(fits + 1, Math.max(letters, word.n)), gap = fits + 1 > count ? reach / (count - 1) : pace; let j = 1, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; if (css < READ || (calm && gone > 0)) board.fade((css < READ ? 0.4 + 0.6 * ((css - LEAST) / (READ - LEAST)) : 1) * (calm ? 1 - Math.floor(gone * 4) / 4 : 1));
        // (i: from where it set off. The last one keeps to its heels, the others stay where they came up.)
        for (let i = 0; i < count; i++) {
          const q = t.flip < 0 ? count - 1 - i : i, sign = word.signs[count >= word.n ? (q < t.head ? q : q >= count - (word.n - 1 - t.head) ? word.n - (count - q) : t.head) : q], late = i === count - 1, d = late ? reach : Math.min(reach, i * gap); if (i && i === count - 2 && reach < (i + 0.6) * gap) continue;
          const stage = calm || !(gone > 0) ? 0 : Math.max(0, Math.min(STAGES, Math.floor((gone * 2 - (i / count)) * STAGES))); if (stage >= STAGES) continue; while (j < n - 1 && sl[j] < d) j++; const u = (d - sl[j - 1]) / (sl[j] - sl[j - 1] || 1), w = wideOf(sign); let x = sx[j - 1] + (sx[j] - sx[j - 1]) * u - (w * k) / 2, y = sy[j - 1] + (sy[j] - sy[j - 1]) * u - (HIGH * k) / 2; if (!fine) { x = Math.round(x / k) * k; y = Math.round(y / k) * k; } x = Math.round(x); y = Math.round(y);
          // (louder towards the end: the letters near it hop)
          if (!calm && !(gone > 0) && late === false && count - i < 4 && (Math.floor(time * BEATS) + i) % 3 === 0) y -= k; if (x < -w * k || y < -HIGH * k || x > W || y > H) continue; board.letter(sign, x, y, k, t.color, stage); if (x < x0) x0 = x; if (y < y0) y0 = y; if (x + w * k > x1) x1 = x + w * k; if (y + HIGH * k > y1) y1 = y + HIGH * k;
        }
        board.fade(1); if (x1 > x0) board.touch(x0 - k, y0 - 2 * k, x1 + 2 * k, y1 + 3 * k);
      }
    },
  };
  return board.add(trails);
}
