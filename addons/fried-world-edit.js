// fried-world-edit.js -- optional addon: changing a map for fried-world by hand, by a script or by an AI.
//
//   import { createEdit, toText, fromText } from "./fried-world-edit.js";
//   const edit = createEdit(map, { world });            // world: kept up with every change, if given
//   const id = edit.place("tree", { x: 12, y: 4 });
//   edit.move(id, { x: 14 }); edit.take(id); edit.undo();
//   edit.zone({ at: [40, 0, 90], r: 30, holds: "eagle" });
//   toText(edit.map);                                   // one thing on each line: easy to read, and to compare in git
//
// A map is never changed in place: each step gives a new one that shares what
// stayed the same, which is what makes undo cheap. Real data (`locked`) can't be
// changed here. What a rule put down can: moved, it becomes a thing placed by
// hand; taken away, its spot stays empty. Plain functions: runs in Node.

import { checkMap } from "./fried-world.js";

const PARTS = ["props", "zones", "areas", "lines", "rules", "layers"], real = (o) => !!o && typeof o === "object" && !Array.isArray(o), list = (v) => (Array.isArray(v) ? v : []);
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** A thing as a map writes it: without what the world worked out, and without what goes without saying. */
const plain = (t) => { const { ground, w, d, h, by, from, r, luck, keeps, base, row, layer, ...p } = t; if (layer) p.layer = layer; for (const k of ["up", "turn", "y"]) if (p[k] === 0 && k !== "y") delete p[k]; if (p.size === 1) delete p.size; if (p.keep === 0 || by === "rule") delete p.keep; for (const k of ["x", "y", "up", "turn"]) if (typeof p[k] === "number") p[k] = Math.round(p[k] * 100) / 100; return p; };

/**
 * @param {any} start
 * @param {{ world?: any, undo?: number, changed?: ((map: any) => void) | null }} [options]
 */
export function createEdit(start, { world = null, undo: deep = 200, changed = null } = {}) {
  let map = start, open = null; const back = [], forth = [];
  function set(next) { if (next === map) return; if (!open) { back.push(map); if (back.length > deep) back.shift(); } forth.length = 0; map = next; world?.change(map); changed?.(map); }
  const find = (id) => { for (const part of PARTS) { const i = list(map[part]).findIndex((q) => q?.id === id); if (i >= 0) return [part, i]; } return null; };
  const put = (part, i, q) => { const l = list(map[part]).slice(); if (q === null) l.splice(i, 1); else l[i] = q; set({ ...map, [part]: l }); };
  // (Real data may be kept beside the map: the world knows its names.)
  const taken = (id) => !!find(id) || !!world?.thing(id) || !!world?.line?.(id) || Object.values(real(map.locked) ? map.locked : {}).some((d) => PARTS.some((p) => list(d?.[p]).some((q) => q?.id === id)));
  const name = (stem) => { let n = 1; while (taken(`${stem}-${n}`)) n++; return `${stem}-${n}`; };
  const add = (part, stem, q) => { const id = typeof q.id === "string" && q.id && !taken(q.id) ? q.id : name(stem); set({ ...map, [part]: [...list(map[part]), { ...q, id }] }); return id; };
  const isReal = (q) => q?.by === "real" || (typeof q === "string" && !find(q) && (world?.thing(q)?.by === "real" || Object.values(real(map.locked) ? map.locked : {}).some((d) => PARTS.some((p) => list(d?.[p]).some((o) => o?.id === q)))));
  const without = (id) => [...new Set([...list(map.without), id])];

  const edit = {
    get map() { return map; },
    get canUndo() { return back.length > 0; }, get canRedo() { return forth.length > 0; },
    /** A thing of a kind, at { x, y, up, turn, .. }. Returns its id. */
    place: (kind, at) => add("props", kind, { kind, ...at }),
    zone: (q) => add("zones", "zone", q), area: (q) => add("areas", "area", q), line: (q) => add("lines", q.kind || "line", q), rule: (q) => add("rules", typeof q.kind === "string" ? `${q.kind}s` : "rule", q),
    /**
     * Writes values into whatever has this id; undefined takes one out. `what`: an id, or a thing from a world's piece:
     * one that a rule put down becomes a thing placed by hand. Returns the id it has now, or null: real data, or nothing there.
     */
    move(what, values) {
      if (isReal(what)) return null; const id = typeof what === "string" ? what : what.id, at = find(id), clean = (q) => { for (const k of Object.keys(q)) if (q[k] === undefined) delete q[k]; return q; };
      if (at) { const was = map[at[0]][at[1]], next = clean({ ...was, ...values, id }); if (!same(was, next)) put(at[0], at[1], next); return id; }
      if (typeof what === "string" || what.by !== "rule") return null;
      const { id: old, ...p } = plain(what), own = name(what.kind); set({ ...map, props: [...list(map.props), clean({ ...p, ...values, id: own })], without: without(old) }); return own;
    },
    /** Takes something away. What a rule put down stays away: its id goes into the map's `without`. */
    take(what) {
      if (isReal(what)) return false; const id = typeof what === "string" ? what : what.id, at = find(id); if (at) { put(at[0], at[1], null); return true; }
      if (typeof what !== "string" && what.by === "rule") { set({ ...map, without: without(id) }); return true; } return false;
    },
    /** Anything else of the map: `edit.set({ seed: 8 })`. */
    set(values) { set({ ...map, ...values }); },
    /** Everything from here to `end()` is one step back: a finger that drags. */
    begin() { if (!open) open = { map }; },
    end() { if (open && open.map !== map) { back.push(open.map); if (back.length > deep) back.shift(); } open = null; },
    undo() { if (!back.length) return false; forth.push(map); map = back.pop(); world?.change(map); changed?.(map); return true; },
    redo() { if (!forth.length) return false; back.push(map); map = forth.pop(); world?.change(map); changed?.(map); return true; },
    /** Another map altogether; the old one is one step back. */
    open(next) { set(next); },
  };
  return edit;
}

/* ---- as text ---- */
/** A map as JSON, one thing on each line. `fromText` reads it back to the same map. */
export function toText(map) {
  const out = [], flat = (v) => JSON.stringify(v) ?? "null";
  for (const [k, v] of Object.entries(map)) {
    if (v === undefined) continue;
    if (Array.isArray(v) && v.length && v.some((q) => typeof q === "object")) out.push(`${flat(k)}: [\n    ${v.map(flat).join(",\n    ")}\n  ]`);
    else if (k === "kinds" && real(v) && Object.keys(v).length) out.push(`${flat(k)}: {\n    ${Object.entries(v).map(([n, q]) => `${flat(n)}: ${flat(q)}`).join(",\n    ")}\n  }`);
    else out.push(`${flat(k)}: ${flat(v)}`);
  }
  return `{\n  ${out.join(",\n  ")}\n}\n`;
}
/** Reads a map from text: { map, problems }. `map` is null where the text can't be read at all. Never throws. */
export function fromText(text, options) {
  let map; try { map = JSON.parse(text); } catch (e) { const at = /position (\d+)/.exec(e.message), line = at ? text.slice(0, +at[1]).split("\n").length : 0; return { map: null, problems: [`This text can't be read${line ? `: something is wrong in line ${line}` : ""}.`] }; }
  if (!real(map)) return { map: null, problems: ["A map has to be an object."] };
  return { map, problems: checkMap(map, options) };
}

/* ---- what differs ---- */
/** What has to be done to `a` to have `b`: [{ part, id?, was?, now? }], by name and not by place in the list. */
export function diffMaps(a, b) {
  const out = [];
  for (const part of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[part], b[part])) continue; const named = (l) => Array.isArray(l) && l.every((q) => real(q) && typeof q.id === "string");
    if (PARTS.includes(part) && named(a[part] ?? []) && named(b[part] ?? [])) { const A = new Map(list(a[part]).map((q) => [q.id, q])), B = new Map(list(b[part]).map((q) => [q.id, q])); for (const [id, was] of A) if (!B.has(id)) out.push({ part, id, was }); for (const [id, now] of B) { const was = A.get(id); if (!was) out.push({ part, id, now }); else if (!same(was, now)) out.push({ part, id, was, now }); } }
    else out.push({ part, was: a[part], now: b[part] });
  }
  return out;
}
/** Does to a map what `diffMaps` found. Two people's changes to one map go together where they are about different things; the later one wins where they aren't. */
export function applyDiff(map, changes) {
  const next = { ...map };
  for (const c of changes) { if (c.id === undefined) { if (c.now === undefined) delete next[c.part]; else next[c.part] = c.now; continue; } const l = list(next[c.part]).slice(), i = l.findIndex((q) => q?.id === c.id); if (c.now === undefined) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) l[i] = c.now; else l.push(c.now); next[c.part] = l; }
  return next;
}

/** What one would trip over where two worlds of a side view are joined, the right end of `a` to the left end of `b`: sentences, empty if they fit. */
export function joinFaults(a, b, { step = 0.5, steep = 0.1 } = {}) {
  const xa = a.size[2], xb = b.size[0], ha = a.height(xa), hb = b.height(xb), e = a.piece / 64, sa = (ha - a.height(xa - e)) / e, sb = (b.height(xb + e) - hb) / e, out = [], n = (v) => Math.round(v * 100) / 100;
  if (Math.abs(ha - hb) > step) out.push(`The ground ends at ${n(ha)} and goes on at ${n(hb)}.`); if (Math.abs(sa - sb) > steep) out.push(`The ground bends where they meet: from ${n(sa)} to ${n(sb)} up for each one along.`); return out;
}

/** The longest stretches of a side view with nothing on the ground or in the air, longer than `most`: sentences for whoever makes the map. */
export function emptyStretches(world, most) {
  const out = [], [x0, , x1] = world.size, n = (v) => Math.round(v); let from = x0;
  for (const t of [...world.between(x0, x1), null]) { const to = t ? t.x - t.w / 2 : x1; if (to - from > most) out.push(`There is nothing from ${n(from)} to ${n(to)}.`); if (t) from = Math.max(from, t.x + t.w / 2); } return out;
}
