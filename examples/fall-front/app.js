// The front of fried.fall on a page of its own: see addons/fried-front.js and addons/fried.fall.front.js.
// Versions are kept in this browser, and, where the page has a store of its own (a claude.ai page does), there as well: so they
// are on every device, and whoever builds the game can read them.
import { browserShelf, createFront, createFrontScreen } from "../../addons/fried-front.js";
import { FALL_FRONT } from "../../addons/fried.fall.front.js";

/**
 * A shelf that goes on from the browser's to the page's own store once that is there. `db` is a promise of it, or of null.
 * What was saved before it came is brought along; what is removed is removed in both. `changed()` is called when the store has news.
 */
export function pageShelf(near, db, { changed = () => {}, failed = () => {} } = {}) {
  let far = /** @type {any} */ (null), all = new Map(near.all().map((v) => [v.id, v])), known = false; const gone = new Set();
  // (What the store has had once is marked: if it isn't there any more, it was removed on another device.)
  const waiting = new Set([...all.values()].filter((v) => !v.sent).map((v) => v.id)), plain = ({ sent, ...v }) => v, /** The store's own id says nothing of the name. */ place = (id) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.codePointAt(0), 16777619); return `versions/v${(h >>> 0).toString(36)}`; };
  const send = (v) => far.doc(place(v.id)).set({ ...plain(v), set: JSON.stringify(v.set) }).then(() => { if (all.get(v.id)?.on === v.on) { waiting.delete(v.id); near.put({ ...all.get(v.id), sent: true }); } }, () => { failed(v); });
  Promise.resolve(db).then((o) => {
    if (!o) return; far = o;
    far.collection("versions").onSnapshot((snap) => {
      const list = new Map(); for (const d of snap.docs) { const v = d.data(); try { list.set(v.id, { ...v, set: JSON.parse(v.set) }); } catch { /* (not one of ours) */ } }
      for (const id of gone) list.delete(id); for (const id of waiting) if (all.has(id)) list.set(id, all.get(id));
      if (!known && !snap.metadata?.fromCache) { known = true; for (const id of [...waiting]) if (all.has(id)) send(all.get(id)); }
      if (!known) { for (const v of near.all()) if (!list.has(v.id)) list.set(v.id, v); }        // (an answer from memory: the store itself hasn't spoken yet)
      else for (const v of near.all()) if (!list.has(v.id)) near.drop(v.id);
      for (const v of list.values()) near.put(waiting.has(v.id) ? v : { ...v, sent: true }); all = list; changed();
    }, () => { far = null; });
  }, () => {});
  return {
    get where() { return far ? "this page" : near.where; }, all: () => [...all.values()],
    put(v) { all.set(v.id, v); gone.delete(v.id); waiting.add(v.id); const held = near.put(v); if (far && known) { send(v); return true; } return held || !!far; },
    drop(id) { all.delete(id); waiting.delete(id); gone.add(id); near.drop(id); if (far) far.doc(place(id)).delete().catch(() => {}); return true; },
  };
}

if (typeof document !== "undefined" && document.getElementById("picture")) {
  const at = (id) => /** @type {HTMLCanvasElement} */ (document.getElementById(id)), words = at("words"), stage = words.parentElement, claude = /** @type {any} */ (window).claude;
  let screen = /** @type {any} */ (null), onClaude = false; const db = claude?.use ? claude.use("db").then((o) => { onClaude = !!o; return o; }, () => null) : null;
  const shelf = pageShelf(browserShelf("fall"), db, { changed: () => screen?.redraw(), failed: (v) => screen?.tell(`${v.name} is only in this browser: it wasn't saved`, 6) });
  // What was being turned when the page was left: back as it was.
  const LAST = "fried-front:fall:last", store = (v) => { try { localStorage.setItem(LAST, v); } catch { /* (nothing is kept here) */ } }, front = createFront(FALL_FRONT, { shelf });
  try { const o = JSON.parse(localStorage.getItem(LAST) ?? "null"); if (o) { const open = front.versions().find((v) => v.id === o.open); if (open) front.load(open); front.restore(o.values); } } catch { /* (then from the start) */ }
  front.listen((what) => { if (["settle", "load", "save", "undo", "remove"].includes(what)) store(JSON.stringify({ open: front.open?.id ?? null, values: front.values })); });
  screen = createFrontScreen({
    front, picture: at("picture"), metal: at("metal"), words, size: () => ({ w: stage.clientWidth, h: stage.clientHeight, dpr: window.devicePixelRatio || 1 }),
    copy: (text) => navigator.clipboard.writeText(text), after: (v) => { if (onClaude) screen.tell(`saved: ${v.name}. Tell Claude which game`, 7); },
  });
  for (const [name, fn] of Object.entries(screen.ptr.props)) words.addEventListener(name.slice(2), fn);
  addEventListener("keydown", (e) => { screen.gui.key(e); screen.redraw(); }); new ResizeObserver(() => screen.fit()).observe(stage);
  screen.sound.attach(window); screen.sound.ready(); screen.loop.start(); /** @type {any} */ (window).screenOf = screen;
}
