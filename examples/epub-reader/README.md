# fried reader

An EPUB reader drawn entirely in characters, phone first, built on FriedJS:
an ASCII bookshelf to pick a book, paged reading, and the people, places and
things in the book lit up in colour. Tap one for its note. One note serves
every place the same thing is named, and a note only shows what is known by
the page you are on. Names the book keeps using that have no note yet are lit
more quietly: those are the ones an AI would write next. "names" at the top of
a page turns the highlights off.

The notes in the three sample books are written ahead of time
(`samples.js`); nothing calls an AI.

```
npm start                                   # then open http://localhost:3000/examples/epub-reader/
node examples/epub-reader/preview.mjs out   # a folder that can be served as it is
```

Uses `fried-epub.js` (reading the book), `fried-lexicon.js` (finding,
counting and wrapping the names), `fried-grid.js`, `fried-grid-ui.js`
(`marks` for the tappable names, `modal` for the notes), `fried-pointer.js`,
`fried-look.js` (Colour on paper, and the little pictures on each note) and
`fried-db.js` (your place in each book, and books you add, kept in this
browser).
