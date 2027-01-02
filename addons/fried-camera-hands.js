// fried-camera-hands.js -- optional addon: fingers, mouse and keys for a fried-camera.
//
//   import { createGameCamera } from "./fried-camera.js";
//   import { createCameraHands } from "./fried-camera-hands.js";
//   const cam = createGameCamera({ near: 6, far: 400, away: 80 });
//   const hands = createCameraHands(cam, { onTap(p) { choose(cam.under(p.x, p.y)); } });
//   const off = hands.attach(canvas);                 // or spread hands.props onto it, and hand keys to hands.key
//
// One finger pulls the land along, and what is under it stays under it. Two
// fingers zoom, turn and pull at once, round the spot between them; two that
// slide up or down together tilt. Two quick taps go closer, and a second tap
// that stays down and slides zooms with one thumb. Let go, and the picture stays
// where it was left. With a mouse: pull, the wheel, and the right button (or
// Shift) to turn and tilt. Keys: arrows, + and -, and Shift with the arrows to turn and tilt.
//
// What the fingers mean is made out once a picture, in the camera's step, and
// not with every event: a phone sends two to four of those a picture, and
// those of two fingers come one after the other.
//
// A press that the game wants for itself (a ship to drag, a gun to lay):
// `takes: (p, press) => false`, and the camera leaves that one alone.
import { createPointer } from "./fried-pointer.js";

// How far, in CSS pixels, fingers go before it is clear what they mean, and how far they twist (degrees) before it is a turn.
const MEANT = 9, LATER = 28, TWIST = 9, TWIST_LATER = 15;
const QUICK = 300, NEARBY = 36;                         // a second tap: so soon after the first (ms), and so near it
const DRAG = 1, SPIN = 2, THUMB = 3;                    // what one press does

/**
 * cam: a fried-camera. turn, tilt: whether fingers, the mouse and the keys may. strength: how much zoom a pinch gives: 1 is as the fingers say, 1.5 goes further with each.
 * twice: how much closer two quick taps go (0: they are two taps, both for the game). onTwice(p, press): what
 * they do in the game, in place of going closer; if it gives back false the camera goes closer after all. wheel: how much a notch of it zooms. keys: whether `key` answers.
 * takes(p, press): false leaves a press to the game. onTap, onHold, onDown, onUp, onMove, onDragStart, onDrag, onDragEnd and the rest of createPointer's
 * options are the game's as ever, with p in CSS pixels of the picture, as the camera has them: { x, y }. toLocal: another way to work those out.
 * @param {any} cam
 * @param {any} [options]
 */
export function createCameraHands(cam, options = {}) {
  const { turn = true, tilt = true, strength = 1, twice = 2.2, wheel = 1, keys = true, takes = null, toLocal = null, now = undefined, ...game } = options;
  const set = { turn, tilt, strength, twice, wheel, keys, on: true };
  const clock = now || (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const local = toLocal || ((x, y, el) => { const b = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null; return b ? { x: x - b.left, y: y - b.top } : { x, y }; });
  const say = (name, ...args) => { if (game[name]) return game[name](...args); };

  // One press: what it does, where it began and where it is.
  let what = 0, px = 0, py = 0, x0 = 0, y0 = 0, due = false, tapAt = -1e9, tapX = 0, tapY = 0, thumb = false;
  // Two fingers: where they are and were (client pixels), what they have been taken to mean, and from where that is counted.
  let two = /** @type {any} */ (null), ox = 0, oy = 0; const was = new Float64Array(4), q = { d: 1, a: 0, d0: 1, a0: 0, x: 0, y: 0, y0: 0, zoom: false, turn: false, tilt: false, went: 0, last: 0, from: 1 };

  const ptr = createPointer({
    pinchToDrag: true, ...(now ? { now } : {}), ...game, toLocal: local,
    onDown(p, press, e) {
      press.camera = set.on && (!takes || takes(p, press) !== false);
      if (press.camera && !press.after) {
        // (A finger on it stops what runs on by itself; not where the game has sent it, until it is pulled.)
        if (!cam.going) cam.hold();
        thumb = (set.twice > 0 || !!game.onTwice) && press.button === 0 && clock() - tapAt < QUICK && Math.hypot(p.x - tapX, p.y - tapY) < NEARBY; press.second = thumb;
      }
      say("onDown", p, press, e);
    },
    onDragStart(p, press, e) { if (press.camera) begin(press, e); else say("onDragStart", p, press, e); },
    onDrag(p, press, e) { if (!press.camera) say("onDrag", p, press, e); else if (what) { px = p.x; py = p.y; due = true; } },
    onDragEnd(p, press, e) { if (!press.camera) say("onDragEnd", p, press, e); else if (what) { settle(); what = 0; cam.drop(); } },
    onTap(p, press, e) {
      if (press.camera && press.second) {
        tapAt = -1e9; if (game.onTwice && game.onTwice(p, press, e) !== false) return;
        if (set.twice > 0) { cam.zoomBy(set.twice, p.x, p.y, 0.16); return; }
      }
      if (press.camera && press.button === 0) { tapAt = clock(); tapX = p.x; tapY = p.y; }
      say("onTap", p, press, e);
    },
    onPinchStart(f, e) { two = set.on ? f : null; if (two) { cam.hold(); const el = e.currentTarget || e.target, m = local(f.x[0], f.y[0], el); ox = f.x[0] - m.x; oy = f.y[0] - m.y; meet(); q.zoom = q.turn = q.tilt = false; } say("onPinchStart", f, e); },
    onPinch(p, by, e, turned, f) { if (two) due = true; say("onPinch", p, by, e, turned, f); },
    onPinchEnd(e) { if (two) { settle(); two = null; cam.drop(false); } say("onPinchEnd", e); },
    onWheel(p, dy, e) {
      if (!set.on || !set.wheel) { say("onWheel", p, dy, e); return; }
      if (e && e.preventDefault) e.preventDefault();
      // (A touchpad's pinch comes as small steps with ctrlKey; some mice count in lines.)
      const lines = e && e.deltaMode === 1 ? 16 : e && e.deltaMode === 2 ? 400 : 1, d = Math.max(-240, Math.min(240, dy * lines));
      cam.zoomBy(Math.exp(-d * (e && e.ctrlKey ? 0.01 : 0.0018) * set.wheel), p.x, p.y); if (what) grabAgain();
      say("onWheel", p, dy, e);
    },
  });

  function begin(press, e) {
    const at = press.at; px = x0 = at.x; py = y0 = at.y;
    if (press.second && set.twice > 0 && press.pointerType === "touch") { what = THUMB; tapAt = -1e9; cam.grab(press.start.x, press.start.y); return; }
    what = press.button !== 0 || (e && e.shiftKey) || cam.keeps ? SPIN : DRAG;
    if (what === DRAG) { if (cam.following) cam.letGo(); cam.grab(px, py); } else cam.grab();
  }
  // (The wheel was turned while the button was down: the land is taken hold of anew.)
  function grabAgain() { x0 = px; y0 = py; if (what === DRAG) cam.grab(px, py); else if (what === SPIN) cam.grab(); else what = 0; }

  // Where the two fingers are, and how far apart and at what angle.
  function meet() { was[0] = two.x[0]; was[1] = two.y[0]; was[2] = two.x[1]; was[3] = two.y[1]; read(); q.d0 = q.d; q.a0 = q.a; q.went = 0; q.last = q.a; }
  function read() { const a = two.x[1] - two.x[0], b = two.y[1] - two.y[0]; q.d = Math.max(12, Math.sqrt(a * a + b * b)); q.a = Math.atan2(b, a) * 180 / Math.PI; q.x = (two.x[0] + two.x[1]) / 2 - ox; q.y = (two.y[0] + two.y[1]) / 2 - oy; }
  const around = (d) => ((d + 540) % 360) - 180;

  // What has happened since the last picture, handed to the camera. Runs in its step.
  function settle() {
    if (!due) return; due = false;
    if (two) pair();
    else if (what === DRAG) cam.pull(px, py);
    else if (what === SPIN) cam.pull(0, 0, 1, set.turn ? (x0 - px) * 0.4 : 0, set.tilt ? (y0 - py) * -0.3 : 0);
    else if (what === THUMB) cam.pull(tapX, tapY, Math.exp((py - y0) / 90 * set.strength));
  }
  function pair() {
    read(); q.went += around(q.a - q.last); q.last = q.a;                  // (added up, so that it can go round more than half)
    if (!q.zoom && !q.tilt) {
      // Nothing is settled yet: do they slide the same way up or down, or is it anything else?
      const v0 = two.y[0] - was[1], v1 = two.y[1] - was[3], h0 = two.x[0] - was[0], h1 = two.x[1] - was[2];
      const up = v0 * v1 > 0 ? Math.min(Math.abs(v0), Math.abs(v1)) : 0, over = h0 * h1 > 0 ? Math.min(Math.abs(h0), Math.abs(h1)) : 0, apart = Math.abs(q.d - q.d0), twist = Math.abs(q.went) * Math.PI / 180 * q.d / 2;
      if (set.tilt && !cam.flat && up > MEANT && up > over && up * 1.2 > apart && up * 1.2 > twist) q.tilt = true;
      else if (apart > MEANT || twist > MEANT || over > MEANT || ((cam.flat || !set.tilt) && up > MEANT)) q.zoom = true;
      else return;
      hold();
    } else if (!q.zoom && Math.abs(q.d - q.d0) > LATER) { q.zoom = true; q.d0 = q.d; }
    // (A turn has to be meant as well. It then starts from nothing and catches up with the fingers, so that it never jumps.)
    if (set.turn && !q.turn && Math.abs(q.went) > (q.tilt ? TWIST_LATER : TWIST)) { q.turn = true; q.from = q.went; }
    const by = q.zoom ? Math.pow(q.d / q.d0, set.strength) : 1;
    cam.pull(q.x, q.tilt ? q.y0 : q.y, by, q.turn ? turned() : 0, q.tilt ? (q.y - q.y0) * 0.3 : 0);
  }
  function turned() { const e = Math.abs(q.from), s = Math.sign(q.from), on = (q.went - q.from) * s; return s * (on > 0 ? on + e * (1 - Math.exp(-on / e)) : on); }
  function hold() { const went = q.went; meet(); q.went = went; q.y0 = q.y; cam.grab(q.x, q.y); }

  // ---- keys
  const down = new Set(), WAYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  const closer = (k) => (k === "+" || k === "=" ? 1 : k === "-" || k === "_" ? -1 : 0);
  let shift = false;
  /** A keydown or keyup, from wherever the game listens. True if it was for the camera: then the game leaves it. */
  function key(e) {
    const known = WAYS[e.key] || closer(e.key); if (e.key === "Shift" && down.size) { shift = e.type !== "keyup"; go(); return false; }
    if (!known || !set.on || !set.keys) return false;
    const t = e.target; if (e.type !== "keyup" && (e.ctrlKey || e.metaKey || e.altKey || (t && t.closest && t.closest("input, textarea, select, [contenteditable]")))) return false;
    shift = !!e.shiftKey && !closer(e.key); const name = closer(e.key) ? "zoom" + closer(e.key) : e.key;
    if (e.type === "keyup") { if (!down.delete(name)) return false; } else { down.add(name); if (e.preventDefault) e.preventDefault(); }
    go(); return true;
  }
  function go() {
    let a = 0, b = 0, c = 0; for (const k of down) { if (WAYS[k]) { a += WAYS[k][0]; b += WAYS[k][1]; } else c += k === "zoom1" ? 1 : -1; }
    if (shift || cam.keeps) cam.steer(0, 0, c, set.turn ? a : 0, set.tilt ? b : 0); else cam.steer(a, b, c);
  }
  /** Lets go of every key and finger: the page was left, a menu opened. */
  function release() { down.clear(); shift = false; cam.steer(); ptr.cancel(); }

  cam.before = settle;
  return {
    ptr, props: ptr.props, key, release,
    /** turn, tilt, strength, twice, wheel, keys as above, and `on`: false leaves everything to the game. */
    set,
    /** Whether a finger or button moves the camera now. */
    get busy() { return !!(what || two); },
    /** Listens on an element, and for keys on its window. Returns what stops it. */
    attach(el, win = el.ownerDocument && el.ownerDocument.defaultView) {
      const named = Object.entries(ptr.props).map(([n, fn]) => [n.slice(2), fn]); el.style.touchAction = "none"; el.style.userSelect = el.style.webkitUserSelect = "none";
      for (const [n, fn] of named) el.addEventListener(n, fn, { passive: false });
      if (win) { win.addEventListener("keydown", key); win.addEventListener("keyup", key); win.addEventListener("blur", release); }
      return () => { for (const [n, fn] of named) el.removeEventListener(n, fn); if (win) { win.removeEventListener("keydown", key); win.removeEventListener("keyup", key); win.removeEventListener("blur", release); } release(); };
    },
  };
}
