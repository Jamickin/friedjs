// fried-lexicon.js -- optional addon: names in a text, each with one entry.
//
// A book reader that lights up the people, places and things in a book, and
// opens a note on one when it is tapped, needs three things: a list of
// entries (each a name, its other names and what is known of it), every
// place in a paragraph where one of those names stands, and the paragraph
// wrapped to the width of the screen with those places still marked. One
// entry serves every place its name (or any of its other names) appears:
// it is written once and found again wherever the same thing is called.
//
//   const lex = createLexicon([
//     { id: "rabbit", name: "White Rabbit", aliases: ["Rabbit"], kind: "person",
//       notes: [{ at: [5, 0], text: "A rabbit in a waistcoat, late for something." }] },
//   ]);
//   lex.find("the White Rabbit ran");        // [{ start: 4, end: 16, id: "rabbit", term: "White Rabbit" }]
//   const seen = scanMentions(lex, book.chapters);   // where each entry is named
//   seen.first("rabbit");                    // [5, 1]  (chapter, paragraph)
//   seen.count("rabbit", [7, 0]);            // how often, up to there
//   lex.notesUpTo("rabbit", [6, 3]);         // only what is known by there: no spoilers
//   const lines = wrapMarked(paragraphs, 40, (t) => lex.find(t));
//   // [{ text, para, marks: [{ x, len, id }] }, ...]
//
// A position is [chapter, paragraph] (and an optional third number, the
// character in it). `notes` grow as the book goes on: each has the position
// from which it may be shown, so a note written for chapter nine is not shown
// to someone on chapter two. `findCandidates` lists the names a book keeps
// using that have no entry yet: the ones worth writing an entry for.
// Plain data, runs in Node.

// What a name can't stand against: a letter, a digit, an accent. (Not a raised
// one: "Queen²" is the Queen, with a footnote.) The answers are kept, since a
// whole book is asked about, letter by letter.
const LETTER = /[\p{L}\p{M}\p{Nd}]/u, letters = new Map();
function isLetter(ch) {
  if (ch === undefined) return false;
  let is = letters.get(ch);
  if (is === undefined) letters.set(ch, (is = LETTER.test(ch)));
  return is;
}

/** Compare two positions ([chapter, paragraph, char?]): negative, 0 or positive. */
export function comparePos(a, b) {
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "entry";
// Straight and curly apostrophes are one character for matching ("Queen's" and "Queen’s").
const fold = (s) => s.replace(/[’‘`]/g, "'");
// Lower case, letter for letter: a few letters grow when they are lowered ("İ"), which would move every place after them.
const lowered = (s) => { const low = s.toLowerCase(); return low.length === s.length ? low : s.replace(/[^]/g, (c) => { const l = c.toLowerCase(); return l.length === 1 ? l : c; }); };

/**
 * A set of entries and the names that find them. Each entry:
 * { id, name, kind ("person", "place", "thing", or your own), aliases
 * (other names: "Rabbit", "Mr. Rabbit"), notes ([{ at, text }]), source
 * (who wrote it: "sample", "ai", "you"), caseless (match its names in any
 * case; off by default, so "Hatter" is not found in "hatter") }, plus
 * anything else you keep on it. Methods: add(entry) (returns it, with an id
 * made from its name if it had none; adding an id that is there replaces
 * it), get(id), has(id), remove(id), all(), size, idFor(term), find(text),
 * notesUpTo(id, pos), toJSON().
 */
export function createLexicon(entries = []) {
  const byId = new Map();
  let terms = null;                         // built on first find after a change: [{ term, folded, id, caseless }] longest first
  let starts = null, lows = null;           // the same, by their first letter: those whose case matters, and those whose doesn't

  function build() {
    terms = [];
    for (const e of byId.values()) {
      for (const t of [e.name, ...(e.aliases || [])]) {
        if (!t || !String(t).trim()) continue;
        const term = String(t).trim();
        terms.push({ term, folded: e.caseless ? lowered(fold(term)) : fold(term), id: e.id, caseless: !!e.caseless });
      }
    }
    terms.sort((a, b) => b.term.length - a.term.length);
    starts = new Map(); lows = new Map();
    for (const t of terms) { const m = t.caseless ? lows : starts, k = t.folded[0], l = m.get(k); if (l) l.push(t); else m.set(k, [t]); }
  }

  const lex = {
    add(entry) {
      const e = { kind: "thing", aliases: [], notes: [], ...entry };
      if (!e.id) { let id = slug(e.name || ""), n = 1; while (byId.has(id)) id = slug(e.name || "") + "-" + ++n; e.id = id; }
      byId.set(e.id, e);
      terms = null;
      return e;
    },
    get: (id) => byId.get(id),
    has: (id) => byId.has(id),
    remove(id) { const had = byId.delete(id); if (had) terms = null; return had; },
    all: () => [...byId.values()],
    get size() { return byId.size; },
    /** The id of the entry a name finds, or null. */
    idFor(term) {
      if (!terms) build();
      const f = fold(String(term).trim());
      for (const t of terms) if ((t.caseless ? lowered(f) : f) === t.folded) return t.id;
      return null;
    },
    /**
     * Every place in `text` where a name stands as a whole word (not inside
     * a longer word), longest name first, never overlapping:
     * [{ start, end, id, term }] in order (UTF-16 offsets, as String.slice).
     */
    find(text) {
      if (!terms) build();
      const out = [];
      if (!terms.length || !text) return out;
      const src = fold(String(text)), low = lows.size ? lowered(src) : src;
      const fits = (t, i, hay) => hay.startsWith(t.folded, i) && !(isLetter(src[i + t.folded.length]) && isLetter(src[i + t.folded.length - 1]));
      for (let i = 0; i < src.length; i++) {
        const a = starts.get(src[i]), b = lows.size ? lows.get(low[i]) : undefined;
        if ((!a && !b) || (isLetter(src[i]) && isLetter(src[i - 1]))) continue;      // a name starts a word
        const x = a && a.find((t) => fits(t, i, src)), y = b && b.find((t) => fits(t, i, low));
        const t = x && y ? (y.term.length > x.term.length ? y : x) : x || y;
        if (!t) continue;
        out.push({ start: i, end: i + t.folded.length, id: t.id, term: String(text).slice(i, i + t.folded.length) });
        i += t.folded.length - 1;
      }
      return out;
    },
    /** The notes of an entry that may be shown at `pos` (each note's `at` at or before it; a note with no `at` always). */
    notesUpTo(id, pos) {
      const e = byId.get(id);
      if (!e) return [];
      return (e.notes || []).filter((n) => !n.at || !pos || comparePos(n.at, pos) <= 0);
    },
    toJSON: () => [...byId.values()],
  };
  for (const e of entries) lex.add(e);
  return lex;
}

/**
 * Where each entry of `lex` is named in a book (`chapters`: [{ paragraphs }]):
 * { first(id) (the first [chapter, paragraph], or null), count(id, upTo?)
 * (how many times, up to and including a position if given), places(id)
 * ([[chapter, paragraph, char], ...]), ids() (the entries named at all) }.
 */
export function scanMentions(lex, chapters) {
  const at = new Map();
  chapters.forEach((ch, c) => (ch.paragraphs || []).forEach((p, i) => {
    for (const m of lex.find(p)) { let a = at.get(m.id); if (!a) at.set(m.id, (a = [])); a.push([c, i, m.start]); }
  }));
  return {
    first: (id) => (at.has(id) ? at.get(id)[0].slice(0, 2) : null),
    count(id, upTo) {
      const a = at.get(id);
      if (!a) return 0;
      if (!upTo) return a.length;
      let n = 0;
      const lim = upTo.length > 2 ? upTo : [upTo[0], upTo[1], Infinity];
      for (const p of a) { if (comparePos(p, lim) <= 0) n++; else break; }
      return n;
    },
    places: (id) => at.get(id) || [],
    ids: () => [...at.keys()],
  };
}

const GLUE = /^(of|the|de|van|von|le|la|du|di)$/;

// Words that begin with a capital for reasons other than being a name.
const NOT_NAMES = new Set(("I I'm I'll I've I'd A An The This That These Those There Then Than They Them Their Theirs He She It We You Your Yours My Mine Our His Her Hers Its " +
  "And But Or Nor For So Yet If When Where What Who Whom Whose Why How Which While Whilst Though Although As At By In On Of To Up From With Without Into Upon Over Under After Before " +
  "Oh O Ah Ay Aye Yes No Nay Not Well Now Here Just Only Even Still Why Do Does Did Don't Can Can't Could Would Should Shall Will Won't May Might Must Is Was Were Are Am Be Been Have Has Had " +
  "Let Come Go Look See Sir Madam Mr Mrs Miss Ms Dr St Chapter Part Book Section Volume Contents Illustration Picture One Two Three Four Five Six Seven Eight Nine Ten All Some Any Every Each No None Much Many More Most " +
  "Christmas Easter English French German Dutch Italian Spanish Russian Greek Roman Latin Irish Scotch Scottish Welsh American European African Christian Jewish " +
  "Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April June July August September October November December God Lord Lady Majesty Highness Excellency").split(/\s+/));

// "Mr. Bennet": this full stop ends no sentence. (Nor does one after an initial: "J. Silver".)
const SHORT = /^(Mr|Mrs|Ms|Mme|Mlle|Dr|St|Messrs|Prof|Rev|Hon|Capt|Cap’n|Col|Gen|Lt|Lieut|Sgt|Maj|\p{Lu})$/u;
// In German every noun has a capital, so a word that keeps having an article before it is no name there.
const ARTICLE = /^(der|die|das|dem|den|ein|eine|einen|einem|einer|eines|des|zum|zur)$/;
// A word all in capitals is shouted, or a heading, or a number ("XIV"); two or three letters can still be a name ("Oz" as "OZ").
const SHOUT = /^(?:\p{Lu}[\p{Lu}'’-]{3,}|[IVXLC]{2,})$/u;

/**
 * The names a book keeps using that `lex` has no entry for: runs of one to
 * three capitalised words (with "of", "of the" and the like between them:
 * "Queen of Hearts", "Witch of the West") found at least `min` times (3) somewhere other than the start of a
 * sentence, and not a common word that is only capitalised for that reason
 * (one in the list of such words, a word in capitals throughout, a single
 * word the book uses more often in lower case, or one that keeps following a
 * German article). A line of verse starts like a sentence.
 * Returns [{ name, count, first }] (count: every time it is found; first:
 * [chapter, paragraph]), most named first, at most `max` (60). A name that is
 * part of a longer one counts only where it stands alone.
 */
export function findCandidates(chapters, { lexicon = null, min = 3, max = 60 } = {}) {
  const seen = new Map(), lower = new Map();
  const isCap = (w) => !!w && /^\p{Lu}/u.test(w) && !SHOUT.test(w);
  const names = (w) => NOT_NAMES.has(w.replace(/’/g, "'"));
  chapters.forEach((ch, c) => (ch.paragraphs || []).forEach((para, p) => {
    const toks = para.match(/[\p{L}\p{M}'’-]+|\n|[^\s\p{L}\p{M}'’-]+/gu) || [];
    let start = true;                                      // the next word starts a sentence
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (!/\p{L}/u.test(t)) { start = start || (/[!?…“"‘(«„‹\n]/.test(t) || (t.includes(".") && !(t === "." && i > 0 && SHORT.test(toks[i - 1])))); continue; }
      if (!isCap(t)) { if (t === t.toLowerCase()) lower.set(t, (lower.get(t) || 0) + 1); start = false; continue; }
      // a run of capitalised words, allowing "of", "the" (or both) inside
      const run = [t.replace(/['’]s$/, "")];
      let j = i + 1, caps = 1;
      while (j < toks.length && caps < 3) {
        let k = j;
        const glue = [];
        while (k < toks.length && glue.length < 2 && GLUE.test(toks[k])) glue.push(toks[k++]);
        if (glue.length === 1 && glue[0] === "the") break;     // "Kansas the Witch" is two names
        if (isCap(toks[k]) && !names(toks[k])) { run.push(...glue, toks[k].replace(/['’]s$/, "")); caps++; j = k + 1; continue; }
        break;
      }
      let lead = false;
      while (run.length && names(run[0])) { run.shift(); lead = true; }
      while (run.length && GLUE.test(run[0])) run.shift();
      if (lead) start = false;                             // "The Witch": the name itself is not where the sentence starts
      const name = run.join(" ").replace(/^[-'’]+|[-'’]+$/g, "");
      if (name && name.length > 1 && !names(name)) {
        let s = seen.get(name);
        if (!s) seen.set(name, (s = { name, count: 0, mid: 0, article: 0, first: [c, p] }));
        s.count++;
        if (i > 0 && ARTICLE.test(toks[i - 1])) s.article++;
        if (!start) s.mid++;
      }
      start = false;
      i = j - 1;
    }
  }));
  const known = (n) => lexicon && lexicon.idFor(n) !== null;
  return [...seen.values()]
    // a single word used more often in lower case ("Soup", "Time") is an ordinary word, capitalised for effect
    .filter((s) => s.mid >= min && !known(s.name) && (s.name.includes(" ") || ((lower.get(s.name.toLowerCase()) || 0) < s.mid && s.article * 4 < s.count)))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, max)
    .map(({ name, count, first }) => ({ name, count, first }));
}

/**
 * Wrap paragraphs to `width` cells, keeping the names marked. `find(text)`
 * returns marks for one paragraph ([{ start, end, id }], as lexicon.find).
 * Returns lines: [{ text, para, first (the paragraph's first line), end (how
 * far into the paragraph the line goes: a UTF-16 offset), marks:
 * [{ x, len, id }] }]; a name broken over two lines is marked on both, with
 * the same id. opts: { indent (2: the first line of a paragraph is pushed in),
 * gap (0: blank lines between paragraphs) }. A "\n" inside a paragraph (a
 * line of verse) starts a new line. A word longer than the width is cut.
 */
export function wrapMarked(paragraphs, width, find = (_text) => [], { indent = 2, gap = 0 } = {}) {
  const lines = [];
  const W = Math.max(1, width | 0);
  // A character is a cell, so one written as two units (an emoji) counts once.
  const pairs = /[\ud800-\udfff]/;
  const cells = (s) => (pairs.test(s) ? [...s].length : s.length);
  paragraphs.forEach((para, pi) => {
    if (pi > 0) for (let g = 0; g < gap; g++) lines.push({ text: "", para: pi, first: false, end: 0, marks: [] });
    const marks = find(para) || [];
    let lead = Math.min(indent, W - 1), first = true;
    let text = " ".repeat(lead), col = lead, bits = [];         // the line so far; its words: { t, at (in the paragraph), x (its cell) }
    let end = 0;
    const push = () => {
      const out = [];
      if (bits.length) for (const m of marks) {
        if (m.end <= bits[0].at || m.start >= end) continue;
        let x0 = -1, x1 = -1;
        for (const b of bits) {
          const s = Math.max(m.start, b.at) - b.at, e = Math.min(m.end, b.at + b.t.length) - b.at;
          if (s >= e) continue;
          const x = b.x + cells(b.t.slice(0, s));
          if (x0 < 0) x0 = x;
          x1 = x + cells(b.t.slice(s, e));
        }
        if (x0 >= 0) out.push({ x: x0, len: x1 - x0, id: m.id });
      }
      lines.push({ text, para: pi, first, end, marks: out });
      text = ""; col = lead = 0; bits = []; first = false;
    };
    const add = (t, at) => { bits.push({ t, at, x: col }); text += t; col += cells(t); end = at + t.length; };
    for (const m of para.matchAll(/\n|\S+/g)) {
      let t = m[0], at = m.index;
      if (t === "\n") { end = at + 1; push(); continue; }
      const n = cells(t);
      if (bits.length && col + 1 + n > W) push();
      if (bits.length) { text += " "; col++; }
      while (cells(t) > W - col) {                              // a word too long for any line
        const fit = [...t].slice(0, Math.max(1, W - col)).join("");
        add(fit, at); at += fit.length; t = t.slice(fit.length); push();
      }
      if (t) add(t, at);
    }
    if (bits.length || first) push();
  });
  return lines;
}
