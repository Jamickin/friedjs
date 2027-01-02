// fried-pointer.js -- optional addon: pointer and drag helpers.
//
// One press is one of three things: a tap (down and up without moving), a
// hold (down, kept still past holdMs) or a drag (moved past dragPx). Working
// that out from raw pointer events, per mouse button, with capture, is the
// same forty lines in every canvas app; this is those lines.
//
//   const ptr = createPointer({
//     toLocal: (clientX, clientY, el) => grid.cellAt(clientX, clientY),
//     onDown(p, press) {}, onMove(p) {}, onUp(p, press) {},
//     onTap(p, press) {}, onHold(p, press) {},
//     onDragStart(p, press) {}, onDrag(p, press) {}, onDragEnd(p, press) {},
//     onWheel(p, deltaY, event) {},
//     onPinch(p, by, event, turn, fingers) {},   // two fingers: zoom by `by` round p, and turn
//     onPinchStart(fingers, event) {}, onPinchEnd(event) {},
//   });
//   ui("canvas", { key: "view", style: "touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none", ...ptr.props })
//
// touch-action is what makes a drag work with a finger: without it the
// browser takes the touch for scrolling after a few pixels and cancels the
// press. "none" gives you every direction; "pan-y" lets the page still
// scroll up and down under a thing that is only dragged sideways. (The other
// three stop an iPhone selecting text or showing a menu on a long press.)
//
// One pointer at a time: while a finger is down, a second one is ignored, and
// so is a palm that lands while a pen draws. With onPinch given, a second
// finger ends the first one's press (no tap) and the two are a pinch until
// both are up: onPinch(p, by) with p midway between them and `by` how much
// further apart they are than at the last call (1.1: a tenth further), and
// `turn` how many degrees the line between them has turned since, clockwise. On a
// laptop's touchpad a pinch arrives as a wheel whose event.ctrlKey is true.
// `fingers` says where the two are themselves, fingers.x and fingers.y, two
// client pixels each: two that slide the same way are not a pinch but, on a
// map, a tilt (fried-camera-hands tells them apart). The same object until they
// lift. onPinchStart comes as the second one lands, onPinchEnd as the first lifts.
// pinchToDrag: true: the finger that stays down then goes on as a press of its
// own, with press.after true: it can drag, and is never a tap or a hold.
//
// Two thumbs, one that steers and one on a button: many: true. Each finger is
// then a press of its own, all at once, with taps, holds and drags of its own;
// press.id tells them apart (it is the event's pointerId, so onMove(p, event)
// can too). ptr.presses holds one for each finger that is down. Two fingers are
// then never a pinch: onPinch is not called.
//
// p is whatever toLocal returned (default: { x, y } in client pixels).
// press is { id, button, start, at, t0, pointerType, moved, held, dragging, after, data } -- `data` is
// yours: set it in onDown and read it in the later callbacks of that press.
//
// dragPx is how far a press may move before it is a drag: 4 for a mouse or a
// pen and 12 for a finger unless you say. It may be a function of the button: return Infinity for a button that
// never drags, and no amount of wobble will cost it its tap or its hold (a
// hand that only clicks and holds should not need a steady mouse). It is also
// given the press (dragPx(button, press)), with the `data` onDown set on it:
// a press that is meant to be held (a hand laid flat) can ask for a wider
// margin than one that is meant to be dragged (a line drawn).
//
// A hold is for a page that asks for it, by onHold or a holdMs of its own.
// Where neither is given a press may last as long as it likes: let go it is a
// tap, moved it is a drag (press.held still says it was a slow one).
//
// A hold is final by default: moved afterwards, it does not become a drag.
// dragAfterHold (true, or a function of the press) lets it: onHold has been
// called, and moving past dragPx then starts a drag as well (press.held stays
// true, so onDragStart can tell). For a thing that answers being held (it
// lights up) and can still be picked up and carried off once it has.
//
// A mouse reports only its FIRST button down and its LAST button up as
// pointerdown / pointerup; a second button pressed or let go in between
// arrives as a pointermove that names the button. Those are turned back into
// a down and an up here, so two buttons at once are two presses, each ended.
//
// The callbacks are plain functions, not actions: a pointermove fires far
// more often than the screen refreshes, and nothing here should schedule a
// FriedJS render. Set state() cells inside them when the UI must change.
// ptr.at is the latest position, ptr.inside whether the pointer is over the
// element, ptr.presses the presses in progress by button.

// How far a finger may wobble and still tap. A browser itself allows a
// finger about this much before it stops calling the touch a click.
const TOUCH_DRAG_PX = 12;

export function createPointer(opts = {}) {
  const {
    toLocal = (x, y) => ({ x, y }),
    holdMs = 450, many = false, dragPx = undefined, dragAfterHold = false,
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id),
    now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
    preventContextMenu = true, pinchToDrag = false,
  } = opts;
  const call = (name, ...args) => { const fn = opts[name]; if (fn) fn(...args); };
  const presses = new Map();
  const ptr = { at: null, inside: false, presses, props: {}, cancel };
  const slop = (press) => (typeof dragPx === "function" ? dragPx(press.button, press) : dragPx !== undefined ? dragPx : press.pointerType === "touch" ? TOUCH_DRAG_PX : 4);
  // The pointer (finger, pen, mouse) whose presses these are. Every finger
  // says it is button 0, so without this a second one (a thumb resting on the
  // screen) ended the first one's drag and then pulled it about.
  let owner, ownerType = "";
  const other = (e) => (many ? !finger(e) && [...presses.values()].some((q) => !q.finger) : presses.size > 0) && !!e && e.pointerId !== undefined && owner !== undefined && e.pointerId !== owner;
  // (many: a finger's press goes by the finger, any other by its button.)
  const finger = (e) => many && !!e && e.pointerType === "touch";
  const keyOf = (e) => (finger(e) ? "finger " + e.pointerId : e.button);
  const own = (e) => [...presses.values()].filter((q) => !many || (finger(e) ? q.finger && q.id === e.pointerId : !q.finger));
  // Whether anybody asked for holds. If not, a press that lasts is still a tap or a drag, and not lost.
  const final = (press) => press.held && (!!opts.onHold || opts.holdMs !== undefined);
  // (A palm comes down beside a pen, and each says it is the first of its kind.)
  // (A pen that has said nothing for three seconds has gone: its end was lost.)
  let penAt = 0;
  const palm = (e) => ownerType === "pen" && e.pointerType === "touch" && Date.now() - penAt < 3000;
  const drawing = () => [...presses.values()].some((q) => q.pointerType === "pen");
  let pinch = null;                                  // the two fingers of one: their ids, where each is, how far apart
  const lean = () => Math.atan2(pinch.y[1] - pinch.y[0], pinch.x[1] - pinch.x[0]) * 180 / Math.PI;
  const reach = () => Math.max(1, Math.hypot(pinch.x[0] - pinch.x[1], pinch.y[0] - pinch.y[1]));
  const afterHold = (press) => (typeof dragAfterHold === "function" ? !!dragAfterHold(press) : !!dragAfterHold);
  const BIT = [1, 4, 2, 8, 16];                     // e.button -> its bit in e.buttons
  // A press that is over, however it ended: no tap.
  function end(press, p, e) {
    clearTimer(press.timer);
    if (presses.get(press.key) === press) presses.delete(press.key);
    if (press.dragging) call("onDragEnd", p, press, e);
    call("onUp", p, press, e);
  }

  function local(e) { return toLocal(e.clientX, e.clientY, e.currentTarget || e.target); }

  // A press that starts on a control inside the element (a button laid over a
  // canvas, say) is the control's: capturing the pointer here would swallow
  // its click.
  const CONTROLS = "button, a, input, textarea, select, [data-pointer-free]";
  function onControl(e) {
    const t = e.target, el = e.currentTarget;
    return !!(t && el && t !== el && t.closest && t.closest(CONTROLS));
  }

  function capture(e) {
    const el = e.currentTarget || e.target;
    if (el && el.setPointerCapture && e.pointerId !== undefined) { try { el.setPointerCapture(e.pointerId); } catch (_) {} }
  }

  // After a finger's tap the browser sends a click to whatever is under it by
  // then: a page that the tap itself opened over this element had one of its
  // buttons pressed. That one click, when it is not for us, is dropped.
  function dropClick(e) {
    const el = e.currentTarget || e.target, win = el && el.ownerDocument && el.ownerDocument.defaultView;
    if (e.pointerType !== "touch" || !win) return;
    const done = (ev) => {
      if (ev.type === "click" && ev.detail === 0) return;          // (pressed from a keyboard)
      win.removeEventListener("click", done, true); win.removeEventListener("pointerdown", done, true);
      if (ev.type === "click" && !el.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); }
    };
    win.addEventListener("click", done, true); win.addEventListener("pointerdown", done, true);
  }

  // (after: it began as one finger of a pinch.)
  const pressOf = (e, key, one, p) => ({ id: e.pointerId, key, finger: one, button: e.button, start: p, at: p, px: e.clientX, py: e.clientY, cx: e.clientX, cy: e.clientY, t0: now(), pointerType: e.pointerType || "", moved: false, held: false, dragging: false, after: false, data: null, timer: 0 });

  function down(e) {
    if (onControl(e)) return;
    if (pinch) { if (!e.isPrimary) return; pinch = null; }
    if (finger(e)) {
      if (drawing() && palm(e)) return;
      if (e.isPrimary) for (const lost of [...presses.values()]) if (lost.finger) end(lost, lost.at, null);     // (the first finger down: the end of any other never reached us)
    } else if (other(e)) {
      const first = [...presses.values()][0];
      if (palm(e)) return;
      if (!e.isPrimary) {                           // a second finger: not ours, unless it makes a pinch
        if (!opts.onPinch || e.pointerType !== "touch" || first.pointerType !== "touch") return;
        capture(e);
        pinch = { ids: [owner, e.pointerId], x: [first.cx, e.clientX], y: [first.cy, e.clientY], d: 1, a: 0 };
        pinch.d = reach(); pinch.a = lean();
        cancel();
        call("onPinchStart", pinch, e);
        return;
      }
      for (const lost of own(e)) end(lost, lost.at, null);      // a new first finger: the old press's end never reached us
    }
    if (!finger(e)) { owner = e.pointerId; ownerType = e.pointerType || ""; penAt = Date.now(); }
    const p = local(e);
    ptr.at = p; ptr.inside = true;
    const key = keyOf(e), old = presses.get(key);
    if (old) end(old, old.at, null);                // its release never reached us: finish it first
    const press = pressOf(e, key, finger(e), p);
    presses.set(key, press);
    capture(e);
    call("onDown", p, press, e);
    press.timer = setTimer(() => {
      if (presses.get(press.key) !== press || press.moved) return;
      press.held = true;
      call("onHold", press.at, press);
    }, holdMs);
  }

  function move(e) {
    if (e.pointerType === "pen") penAt = Date.now();
    if (pinch) {
      const k = pinch.ids.indexOf(e.pointerId);
      if (k < 0 || pinch.over) return;
      pinch.x[k] = e.clientX; pinch.y[k] = e.clientY;
      const was = pinch.d, before = pinch.a;
      pinch.d = reach(); pinch.a = lean();
      call("onPinch", toLocal((pinch.x[0] + pinch.x[1]) / 2, (pinch.y[0] + pinch.y[1]) / 2, e.currentTarget || e.target), pinch.d / was, e, ((pinch.a - before + 540) % 360) - 180, pinch);
      return;
    }
    if (other(e)) return;
    // No button is down, yet a press is open: its release went elsewhere (a
    // dialog the press opened), and the thing dragged would stick to the mouse.
    if (e.buttons === 0 && e.button === -1 && presses.size && e.pointerType !== "touch") { const p0 = local(e); for (const press of own(e)) end(press, p0, e); }
    // Another button went down or came up while one was held. (A finger of many has one button only, and its press isn't kept by it.)
    if (!finger(e) && e.button >= 0 && e.buttons !== undefined && BIT[e.button]) {
      const isDown = (e.buttons & BIT[e.button]) !== 0;
      if (isDown && !presses.has(e.button)) return down(e);
      if (!isDown && presses.has(e.button)) return up(e);
    }
    const p = local(e);
    ptr.at = p; ptr.inside = true;
    for (const press of many ? own(e) : presses.values()) {
      press.at = p; press.cx = e.clientX; press.cy = e.clientY;
      if (!press.moved && Math.hypot(e.clientX - press.px, e.clientY - press.py) > slop(press)) {
        press.moved = true;
        clearTimer(press.timer);
        if (!final(press) || afterHold(press)) { press.dragging = true; call("onDragStart", press.start, press, e); }
      }
      if (press.dragging) call("onDrag", p, press, e);
    }
    call("onMove", p, e);
  }

  // A finger of a pinch lifted: the other one does nothing until it lifts too.
  function unpinch(e) {
    if (!pinch || !pinch.ids.includes(e.pointerId)) return false;
    if (pinch.over) { pinch = null; return true; }
    const k = pinch.ids[0] === e.pointerId ? 1 : 0, id = pinch.ids[k], x = pinch.x[k], y = pinch.y[k];
    pinch.over = true; pinch.ids = [id];
    call("onPinchEnd", e);
    if (!pinchToDrag) return true;
    pinch = null; owner = id;
    const p = toLocal(x, y, e.currentTarget || e.target), press = pressOf({ pointerId: id, button: 0, clientX: x, clientY: y, pointerType: "touch" }, 0, false, p);
    press.after = true; presses.set(0, press); ptr.at = p;
    call("onDown", p, press, e);
    return true;
  }

  function up(e) {
    if (unpinch(e) || other(e)) return;
    const p = local(e);
    ptr.at = p;
    const key = keyOf(e), press = presses.get(key);
    if (!press) return;
    presses.delete(key);
    clearTimer(press.timer);
    press.at = p;
    if (press.dragging) call("onDragEnd", p, press, e);
    else if (!final(press) && !press.moved && !press.after) { dropClick(e); call("onTap", p, press, e); }
    call("onUp", p, press, e);
    // No button is down any more: whatever press is still open missed its release.
    if (e.buttons === 0) for (const left of own(e)) end(left, p, e);
  }

  // The same for one pointer, when it is the only one it was taken from.
  function lose(e) { if (many) for (const press of own(e)) end(press, press.at, null); else cancel(); }

  // Every press ends without a tap (the pointer was taken away from us).
  function cancel() {
    for (const press of [...presses.values()]) end(press, press.at, null);
    presses.clear();
  }

  ptr.props = {
    onpointerdown: down,
    onpointermove: move,
    onpointerup: up,
    onpointercancel: (e) => { if (!unpinch(e) && !other(e)) lose(e); },
    onlostpointercapture: (e) => { if (!pinch && presses.size && !other(e)) lose(e); },
    onpointerleave: (e) => {
      if (finger(e) && presses.size > own(e).length) return;      // (another finger is still on it)
      ptr.inside = false; call("onLeave");
    },
    oncontextmenu: (e) => { if (preventContextMenu && e.preventDefault) e.preventDefault(); },
    onwheel: (e) => { call("onWheel", local(e), e.deltaY, e); },
  };
  return ptr;
}
