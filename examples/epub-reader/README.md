# fried reader

An EPUB reader drawn entirely in characters, phone first, built on FriedJS:
an ASCII bookshelf to pick a book, paged reading, and the people, places and
things in the book lit up in colour. Tap one for its note. One note serves
every place the same thing is named, and a note only shows what is known by
the page you are on. "names" at the top of a page turns the highlights off.

Turn a page with a swipe, a tap at the left or right edge, ◂ ▸, the arrow
keys, the space bar or a mouse wheel. Your place is kept to the line, also
when the phone turns, and the book you read last is the one chosen when you
come back. Hebrew and Arabic books are drawn from right to left. Chinese,
Japanese and Korean are not readable yet: the grid's cells are too narrow for
their letters.

The three sample books come with notes written ahead of time (`samples.js`).
Every other name the book keeps using is lit more quietly: with an API key
set, Claude Haiku 5.5 writes its note when you tap it, from the sentences you
have already read that name it, and adds to it later (`✦ what's new`) once the
book has said more. Notes are kept and reused, in the browser and on the
server, so each is paid for once.

## Run it

```
cd examples/epub-reader
npm install
cp .env.example .env        # put your Anthropic API key in .env
npm start                   # http://localhost:8080
```

The key stays on the server: `server.mjs` hands it to the Anthropic SDK from
the environment and the page never sees it. With no key, the reader works
with the sample notes only. To host it elsewhere, set `ANTHROPIC_API_KEY`
(and, if you like, `NOTES_PER_DAY`, `HOST`, `PORT`) in that host's
environment settings and run `npm start`.

What a note costs, roughly: about 1,500 tokens in and 400 out (thinking
included) at Haiku 5.5's $0.10 / $0.50 per million, so about 0.035 US cents.
A book with 60 names, each written once and added to twice, comes to about 6
US cents. `NOTES_PER_DAY` (300 by default) caps a day at about 10 US cents.
The server logs each note's real token counts.

`npm test` checks the server against a stand-in for the API (no key, no cost).

## Without a server

```
node examples/epub-reader/preview.mjs out [--json]
```

writes a folder that any static host can serve (no AI notes). `--json`
writes the sample books already read, for a host that will not serve `.epub`
files; books added in the page are still read from their EPUB.

Uses `fried-epub.js` (reading the book), `fried-lexicon.js` (finding,
counting and wrapping the names), `fried-grid.js`, `fried-grid-ui.js`
(`marks` for the tappable names, `modal` for the notes), `fried-pointer.js`,
`fried-look.js` (Colour on paper, and the little pictures on each note) and
`fried-db.js` (your place in each book, books you add and notes written,
kept in this browser).
