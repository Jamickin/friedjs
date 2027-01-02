// fried-comic.js -- optional addon: what physics does, written out as the sound it makes.
//
// A comic has no loudspeaker, so it draws the sound. This does that for a game:
// a cannonball drags a BOOOOM behind it, the sea says SPLASH, an oak side
// CRACKs, a can that lands CLANGs and gets smaller as it bounces. Nobody writes
// those words into the game: they follow from what happened, how hard, and what
// the things are made of, which fried's physics knows already.
//
//   const board = createBoard({ canvas });                    // fried-board: the clear canvas over the game's
//   const comic = createComic(board);
//   solids.step(comic.touch); breaks.step(comic.broke);       // fried-solid and fried-break tell it themselves
//   comic.water(solids.list); comic.moves(solids.list);       // what fell in (after fried-float's push), and what flies or rolls
//   createBlasts(bodies, { onBlast: comic.blast });
//
// A game with its own physics says it in one line, in joules:
//
//   comic.happens("hit", x, y, z, 0.5 * mass * speed * speed, "oak");
//   comic.shot(ball, x, y, z, energy);                        // a gun goes off, and the word flies with the ball:
//   comic.fly(ball, ball.x, ball.y, ball.z);                  // each picture, for as long as it flies
//
// How loud, so how big: the letters grow with the fourth root of the energy, in
// metres, as if they stood there in the world. So they are for near by. From far
// off the small ones can't be read and aren't drawn, and only the big ones are left.
//
// Word and sound are one event: with a `fried-foley` it is heard as well.
import { createBoard } from "./fried-board.js";
import { createPops, createTrails } from "./fried-pops.js";
import { MATERIALS } from "./fried-materials.js";

const set = (words, color, way, long = 0.9) => Object.freeze({ words: Object.freeze(words), color, way, long });
/**
 * The words, by what happens and to what: a material of fried-materials by its name, or its kind, or `any`. Each list goes from soft to loud.
 * from, to: joules where the first word begins and the last one does.
 */
export const COMIC = Object.freeze({
  hit: Object.freeze({ from: 0.1, to: 3e4, wood: set(["tok", "knock", "thunk", "crack"], 0xf0bc6a, "burst"), metal: set(["tink", "clink", "clang", "klaaang"], 0xd4e6f4, "ring", 1.1), stone: set(["tick", "clack", "thud", "wham"], 0xe2d8c4, "fall"), glass: set(["tink", "ting", "clink"], 0xb8f4ff, "ring"), ice: set(["tick", "clack", "krak"], 0xc8f0ff, "burst"), soft: set(["pff", "flop", "whump"], 0xf4c8dc, "fall"), any: set(["tap", "bonk", "thud", "wham"], 0xfff0c0, "burst") }),
  break: Object.freeze({ from: 1, to: 3e4, wood: set(["snap", "crack", "krakk", "crrrunch"], 0xffc860, "burst", 1.1), metal: set(["snap", "crunch"], 0xd4e6f4, "burst"), stone: set(["krak", "crumble", "crash"], 0xe2d8c4, "fall", 1.1), glass: set(["tinkle", "crash", "smash"], 0xb8f4ff, "fall", 1.1), ice: set(["krik", "krak", "crash"], 0xc8f0ff, "fall"), soft: set(["rip", "rrrip"], 0xf4c8dc, "burst"), any: set(["crack", "crash"], 0xffc860, "burst") }),
  splash: Object.freeze({ from: 0.05, to: 2e4, honey: set(["blup", "glop"], 0xffc040, "fall"), any: set(["plip", "plop", "splash", "sploosh", "kersplash"], 0x5ccaff, "splash", 1) }),
  blast: Object.freeze({ from: 50, to: 3e7, any: set(["pop", "bang", "boom", "kaboom"], 0xffa028, "burst", 1.3) }),
  burn: Object.freeze({ from: 20, to: 2e4, any: set(["fsst", "fwoosh", "whoomph"], 0xff8a2a, "rise", 1.1) }),
  crackle: Object.freeze({ from: 1, to: 1e5, any: set(["crackle"], 0xffb050, "rise", 0.9) }),
  douse: Object.freeze({ from: 20, to: 1e4, any: set(["psst", "hisss", "fsssh"], 0xe4eef2, "rise", 1) }),
  roll: Object.freeze({ from: 0.05, to: 1e4, wood: set(["rumble"], 0xf0bc6a, "hop"), metal: set(["rattle", "clatter"], 0xd4e6f4, "hop"), any: set(["rumble"], 0xe2d8c4, "hop") }),
  shot: Object.freeze({ from: 1, to: 1e6, any: set(["bang", "boom"], 0xffb428, "burst", 0.5) }),
  fly: Object.freeze({ from: 0.5, to: 1e6, any: set(["whoosh"], 0xe8f4f8, "hop", 0.2) }),
  fall: Object.freeze({ from: 0.5, to: 1e6, any: set(["wheee"], 0xe8f4f8, "hop", 0.2) }),
});
/** What can happen. */
export const COMIC_KINDS = Object.freeze(Object.keys(COMIC));
/**
 * tall: how high the letters of one joule stand, in metres. big: how many times as high as that, for a game that draws its things bigger than they are. quiet: joules below which nothing is said.
 * slow: metres a second below which two that touch say nothing, however heavy (a block that is put down). fast: from how many on a thing that flies is heard, and air: how much of its energy that makes. lull: seconds in which the same kind is heard once (the sound, not the word).
 */
export const COMIC_RULES = Object.freeze({ tall: 0.14, big: 1, quiet: 0.1, slow: 0.4, fast: 4, air: 0.003, lull: 0.07 });

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v), fourth = (e) => Math.sqrt(Math.sqrt(e));

/**
 * words: the game's own, laid over COMIC: { hit: { oak: ["thock"], wood: { words: ["tock"], color: 0xffffff } }, splash: false }. A list is only its words; false is silence.
 * foley: a createFoley of fried-foley, to hear it as well. Its rules `heavy` (kg), `fast` (m/s), and `big` and `blast`, which measure the letters, in metres.
 * materials: a game's createMaterials, or a table like MATERIALS. pops, trails: those of the game, if it has them already.
 * @param {ReturnType<typeof createBoard>} board
 */
export function createComic(board, { words = null, rules = null, materials = null, foley = null, pops = null, trails = null, most = 24, trail = 8 } = {}) {
  const R = { ...COMIC_RULES, ...rules }, said = new Map(), how = { tall: 0, color: 0, way: "hop", long: 1, gather: "once" }, drag = { stretch: "", tall: 0, color: 0, long: 0.5 }, flying = new Map(), heard = {}; let now = 0, rolled = -9, at = { x: 0, y: 0, z: 0 }, lit = -9, cracked = -9, hot = false, ticks = -1;
  trails ||= createTrails(board, { most: trail }); pops ||= createPops(board, { most });
  const kindOf = (stuff) => { const m = materials && materials.get ? (materials.has(stuff) ? materials.get(stuff) : null) : (materials || MATERIALS)[stuff]; return m ? m.kind : stuff; };
  // What is said of this: found once for each stuff, and kept.
  function entry(what, stuff) {
    let row = said.get(what); if (!row) said.set(what, row = new Map()); let e = row.get(stuff); if (e !== undefined) return e; const base = COMIC[what], mine = words ? words[what] : undefined; if (!base && !mine) throw new Error(`fried-comic: nothing happens that is called "${what}". There is ${COMIC_KINDS.join(", ")}, and what the game's own words have`);
    e = null; if (mine !== false) { const kind = stuff ? kindOf(stuff) : "any", own = Array.isArray(mine) || typeof mine === "string" ? { any: mine } : mine || {}, old = base || { from: 1, to: 1e4 }; let like = null, o; for (const k of [stuff, kind, "any"]) { like ||= (k && old[k] && old[k].words ? old[k] : null); if (o === undefined && k && own[k] !== undefined) o = own[k]; } like ||= COMIC.hit.any; if (o !== false) { const made = { ...like, ...(Array.isArray(o) || typeof o === "string" ? { words: [].concat(o) } : o || {}) }, lo = Math.log(own.from ?? old.from), hi = Math.log(own.to ?? old.to); e = { list: made.words.map(String), color: made.color, way: made.way, long: made.long, stretch: made.stretch || "", lo, wide: Math.max(1e-6, hi - lo) }; } }
    row.set(stuff, e); return e;
  }
  const pick = (e, energy) => e.list[clamp(Math.floor(((Math.log(energy) - e.lo) / e.wide) * (e.list.length - 1) + 0.5), 0, e.list.length - 1)], tallOf = (energy) => R.tall * R.big * fourth(energy);

  function sound(what, x, y, z, energy, stuff, hard, mass) {
    if (now - (heard[what] ?? -9) < R.lull && now >= heard[what]) return; const p = board.project(x, y, z); if (!p) return; heard[what] = now; const far = p.z, pan = board.width > 0 ? clamp((p.x / (board.width * board.ratio)) * 2 - 1, -1, 1) * 0.7 : 0, rule = foley.rules, near = 1 / (1 + far / (4 * rule.near)); hard ||= rule.fast / 2; mass ||= (2 * energy) / (hard * hard);
    if (what === "splash") foley.splash({ size: tallOf(energy), speed: hard, volume: near, pan }); else if (what === "blast" || what === "shot") foley.boom({ size: tallOf(energy), far, pan }); else if (what === "hit" || what === "break") { foley.thud({ weight: mass, speed: hard, volume: near, pan }); const kind = stuff && kindOf(stuff); if (kind === "metal" || stuff === "glass") foley.ring({ volume: near * clamp(hard / rule.fast, 0.1, 1), pan }); }
  }

  const comic = board.add({
    on: true, pops, trails, rules: R,
    /** Whether `foley` is heard. */
    sound: true,
    /**
     * Something happened: one of COMIC_KINDS, at (x, y, z), with so many joules, to something made of `stuff`. hard: how fast they met, m/s, and mass: kg, both for the ear only. -> whether the word is shown.
     */
    happens(what, x, y, z, energy, stuff = null, hard = 0, mass = 0) {
      if (!comic.on || !(energy >= R.quiet)) return false; const e = entry(what, stuff); if (!e) return false; if (foley && comic.sound) sound(what, x, y, z, energy, stuff, hard, mass);
      how.tall = tallOf(energy); how.color = e.color; how.way = e.way; how.long = e.long; return pops.add(pick(e, energy), x, y, z, how, now);
    },
    /** A gun goes off: the word flies with what it shot, `key` (the ball itself, or its number), from here. Then `fly` each picture. */
    shot(key, x, y, z, energy, what = "shot") {
      if (!comic.on || !(energy >= R.quiet)) return false; const e = entry(what, null); if (!e) return false; if (foley && comic.sound && what === "shot") sound(what, x, y, z, energy, null, 0, 0); drag.tall = tallOf(energy); drag.color = e.color; drag.stretch = e.stretch; drag.long = e.long; const id = trails.start(pick(e, energy), x, y, z, drag, now); if (!id) return false; flying.set(key, { id, last: now }); return true;
    },
    /** It flies, and is here. Once that isn't said any more (for a tenth of a second), it has arrived; `landed` says so at once. What was never said to set off is nothing. */
    fly(key, x, y, z) { const f = flying.get(key); if (!f) return; f.last = now; if (f.id) trails.to(f.id, x, y, z); },
    landed(key) { const f = flying.get(key); if (f) { if (f.id) trails.end(f.id, now); flying.delete(key); } },
    /** For `solids.step(comic.touch)`, and for the `meet` of fried-solid. Of the two the weaker one is heard, as the plank is under a hammer; a part with `rings: true` (one of the `shapes` of a can, a bell: what is hollow) is heard before any other. */
    touch(a, b, hit) { if (!(hit.energy >= R.quiet && hit.hard >= R.slow)) return; const p = hit.partA, q = hit.partB; comic.happens("hit", hit.x, hit.y, 0, hit.energy, voice(p, q), hit.hard, 0); },
    /** For `breaks.step(comic.broke)` of fried-break. */
    broke(pieces, hit) { let m = 0; for (const p of pieces) m += p.mass; const s = pieces.length && pieces[0].shapes ? pieces[0].shapes[0] : null; comic.happens("break", hit.x, hit.y, 0, Math.max(1, 0.5 * m * hit.hard * hit.hard), s && s.stuff ? s.stuff : null, hit.hard, m); },
    /** For `onBlast` of fried-blast. */
    blast(b) { comic.happens("blast", b.x, b.y, 0, (b.power / 600) * 4.2e6); },
    /** What fell into the water in this step: after `push` of fried-float, with the same list. */
    water(list, liquid = null) { if (!comic.on) return; for (const b of list) if (b.wet > 0.001 && !(b.wasWet > 0.001)) { const v = b.vx * b.vx + b.vy * b.vy; if (b.vy < 0) comic.happens("splash", b.x, b.y0 ?? b.y, 0, 0.5 * b.mass * v, liquid, Math.sqrt(v), b.mass); } },
    /** What flies fast enough to be heard, and what rolls: the things of fried-solid and fried-body, each step. */
    moves(list) {
      if (!comic.on) return;
      for (const b of list) {
        const v = b.vx * b.vx + b.vy * b.vy, e = 0.5 * b.mass * v, f = flying.get(b); if (f) { if (v > R.fast * R.fast * 0.3 && !b.on && !(b.wet > 0.2)) { f.last = now; if (f.id) trails.to(f.id, b.x, b.y, 0); } continue; } if (b.held || b.asleep || b.wet > 0) continue;
        if (b.on) { if (v > 0.6 && now - rolled > 0.7 && round(b)) { rolled = now; comic.happens("roll", b.x, b.y, 0, e, stuffOf(b)); } } else if (v > R.fast * R.fast && e * R.air >= R.quiet && !comic.shot(b, b.x, b.y, 0, e * R.air, b.vy < -Math.abs(b.vx) ? "fall" : "fly")) flying.set(b, { id: 0, last: now });
      }
    },
    /** A fire of fried-elements, after its `update`. place(x, y): where that character of it is, { x, y, z }. */
    fire(world, place) {
      if (!comic.on || world.ticks === ticks) return; ticks = world.ticks; const H = world.happened, mean = (list) => { let x = 0, y = 0; for (const i of list) { x += i % world.cols; y += (i / world.cols) | 0; } return place(x / list.length, y / list.length); };
      if (H.caught.length) { const p = mean(H.caught); at.x = p.x; at.y = p.y; at.z = p.z ?? 0; hot = true; if (now - lit > 1.1) { lit = now; comic.happens("burn", at.x, at.y, at.z, 20 * Math.max(4, world.burning)); } } if (H.doused.length) { const p = mean(H.doused); comic.happens("douse", p.x, p.y, p.z ?? 0, 20 * H.doused.length); } if (!world.burning) hot = false; if (hot && now - lit > 0.9 && now - cracked > 1.3) { cracked = now; comic.happens("crackle", at.x, at.y, at.z, 10 * Math.max(2, world.burning)); }
    },
    /** The game's own words from now on: as the option `words`. */
    say(next) { words = next; said.clear(); },
    clear() { flying.clear(); pops.clear(); trails.clear(); },
    draw(time) { if (time < now - 1) { flying.clear(); rolled = lit = cracked = -9; for (const k in heard) heard[k] = -9; } now = time; for (const [key, f] of flying) if (time - f.last > 0.1) { if (f.id) trails.end(f.id, time); flying.delete(key); } },
  });
  const strongOf = (name) => { const t = materials && materials.get ? (materials.has(name) ? materials.get(name) : null) : (materials || MATERIALS)[name]; return t && t.strong > 0 ? t.strong : 1e9; };
  function voice(p, q) { const a = p && p.stuff ? p.stuff : null, b = q && q.stuff ? q.stuff : null; if (p && p.rings) return a; if (q && q.rings) return b; if (!a || !b) return b || a; return strongOf(a) < strongOf(b) ? a : b; }
  const stuffOf = (b) => (b.shapes && b.shapes[0] && b.shapes[0].stuff) || b.stuff || null, round = (b) => (b.shapes ? b.shapes.length === 1 && b.shapes[0].radius > 0 : b.radius > 0);
  return comic;
}
