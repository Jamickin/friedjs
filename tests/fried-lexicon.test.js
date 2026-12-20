import test from "node:test";
import assert from "node:assert/strict";
import { createLexicon, scanMentions, findCandidates, wrapMarked, comparePos } from "../addons/fried-lexicon.js";

const entries = () => [
  { id: "rabbit", name: "White Rabbit", aliases: ["Rabbit"], kind: "person", notes: [{ at: [0, 0], text: "Late." }, { at: [2, 1], text: "Works for the Queen." }] },
  { name: "Queen of Hearts", aliases: ["Queen"], kind: "person" },
  { name: "Wonderland", kind: "place", caseless: true },
];

test("fried-lexicon: one entry is found by every one of its names, whole words only, longest first", () => {
  const lex = createLexicon(entries());
  assert.equal(lex.size, 3);
  assert.equal(lex.get("queen-of-hearts").kind, "person", "an id made from the name");
  const text = "The White Rabbit ran to the Queen’s garden; the Rabbit and the Queen of Hearts. Rabbits! QUEEN wonderland";
  const found = lex.find(text);
  assert.deepEqual(found.map((m) => [m.id, m.term]), [["rabbit", "White Rabbit"], ["queen-of-hearts", "Queen"], ["rabbit", "Rabbit"], ["queen-of-hearts", "Queen of Hearts"], ["wonderland", "wonderland"]]);
  assert.equal(text.slice(found[0].start, found[0].end), "White Rabbit");
  assert.equal(lex.idFor("rabbit"), null, "case matters unless the entry is caseless");
  assert.equal(lex.idFor("WONDERLAND"), "wonderland");
  assert.equal(lex.idFor("Queen’s".slice(0, 5)), "queen-of-hearts");
  lex.add({ id: "rabbit", name: "March Hare", kind: "person" });
  assert.deepEqual(lex.find("the Rabbit and the March Hare").map((m) => m.term), ["March Hare"], "adding an id that is there replaces it, and its names");
  assert.equal(lex.remove("rabbit"), true);
  assert.deepEqual(lex.find("March Hare"), []);
  assert.deepEqual(JSON.parse(JSON.stringify(lex)).map((e) => e.id), ["queen-of-hearts", "wonderland"]);
});

test("fried-lexicon: notes are shown only from where they may be, and mentions are counted up to a place", () => {
  const lex = createLexicon(entries());
  assert.deepEqual(lex.notesUpTo("rabbit", [1, 5]).map((n) => n.text), ["Late."]);
  assert.deepEqual(lex.notesUpTo("rabbit", [2, 1]).map((n) => n.text), ["Late.", "Works for the Queen."]);
  assert.deepEqual(lex.notesUpTo("nobody", [9, 9]), []);
  assert.ok(comparePos([1, 2], [1, 3]) < 0 && comparePos([2, 0], [1, 9]) > 0 && comparePos([1, 1, 0], [1, 1]) === 0);
  const chapters = [{ paragraphs: ["Nothing here.", "A Rabbit."] }, { paragraphs: [] }, { paragraphs: ["The Rabbit, the Rabbit.", "The Queen."] }];
  const seen = scanMentions(lex, chapters);
  assert.deepEqual(seen.first("rabbit"), [0, 1]);
  assert.equal(seen.count("rabbit"), 3);
  assert.equal(seen.count("rabbit", [0, 1]), 1);
  assert.equal(seen.count("rabbit", [2, 0]), 3, "a whole paragraph counts");
  assert.equal(seen.count("rabbit", [2, 0, 6]), 2, "or up to a character in it");
  assert.equal(seen.first("wonderland"), null);
  assert.deepEqual(seen.ids().sort(), ["queen-of-hearts", "rabbit"]);
});

test("fried-lexicon: findCandidates lists the names a book keeps using that have no entry", () => {
  const chapters = [{ paragraphs: [
    "Dorothy lived in Kansas with Toto. Then Dorothy met the Tin Woodman.",
    "“Oh,” said Dorothy to the Tin Woodman, and Toto barked. The Witch of the West watched Dorothy.",
    "In Kansas the Witch of the West was unknown; Toto slept, and Kansas was grey. Dorothy smiled at the Tin Woodman.",
  ] }];
  const all = findCandidates(chapters, { min: 2 });
  const names = all.map((c) => c.name);
  for (const n of ["Dorothy", "Toto", "Kansas", "Tin Woodman", "Witch of the West"]) assert.ok(names.includes(n), n);
  for (const n of ["Oh", "The", "Then", "In"]) assert.ok(!names.includes(n), n);
  assert.deepEqual(all.find((c) => c.name === "Dorothy"), { name: "Dorothy", count: 5, first: [0, 0] });
  const soup = findCandidates([{ paragraphs: ["Soup, said Ann. Ann ate the soup, Ann said: Soup! Soup is soup, and soup is good, and so is Soup."] }], { min: 2 });
  assert.deepEqual(soup.map((c) => c.name), ["Ann"], "a word used more often in lower case is not a name");
  const lex = createLexicon([{ name: "Dorothy" }]);
  assert.ok(!findCandidates(chapters, { min: 2, lexicon: lex }).some((c) => c.name === "Dorothy"), "a name with an entry is not a candidate");
});

test("fried-lexicon: wrapMarked wraps paragraphs with their names still marked, across a line break too", () => {
  const lex = createLexicon(entries());
  const lines = wrapMarked(["Then the White Rabbit came by.", "Rabbit!", "Roses are red,\nso is the Queen."], 16, (t) => lex.find(t));
  assert.deepEqual(lines.map((l) => l.text), ["  Then the White", "Rabbit came by.", "  Rabbit!", "  Roses are red,", "so is the Queen."]);
  assert.deepEqual(lines[0].marks, [{ x: 11, len: 5, id: "rabbit" }], "the name broken over the line is marked on both");
  assert.deepEqual(lines[1].marks, [{ x: 0, len: 6, id: "rabbit" }]);
  assert.deepEqual(lines[2].marks, [{ x: 2, len: 6, id: "rabbit" }], "the indent is counted");
  assert.deepEqual(lines[4].marks, [{ x: 10, len: 5, id: "queen-of-hearts" }]);
  assert.deepEqual(lines.map((l) => [l.para, l.first]), [[0, true], [0, false], [1, true], [2, true], [2, false]]);
  for (const l of lines) assert.ok([...l.text].length <= 16);
  const gap = wrapMarked(["a", "b"], 10, undefined, { indent: 0, gap: 1 });
  assert.deepEqual(gap.map((l) => l.text), ["a", "", "b"]);
  assert.deepEqual(wrapMarked(["abcdefghij"], 4, undefined, { indent: 0 }).map((l) => l.text), ["abcd", "efgh", "ij"], "a word too long is cut");
  assert.deepEqual(wrapMarked([""], 4).map((l) => l.text), ["  "], "an empty paragraph is still a line");
});
