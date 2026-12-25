# Adopting colour cycling and the cheaper redraw in fried's users

Notes for each project known to use FriedJS, written when `addons/fried-cycle.js`
arrived (0.24.0) and brought up to date for 0.26.0 (see-through entries and
palette pictures). Each says where colour cycling would fit and what to
change so the screen costs only what moves. None of these projects has been changed;
each one picks this up in its own branch, after a `fried sync` that vendors
`fried-cycle.js` (and `fried-cycle.d.ts` for a TypeScript consumer).

## The two ideas, in short

- **Colour cycling** (`createCycle`): mark a cell once with a palette entry,
  and `apply(grid, time)` each frame moves the colours (and glyphs, if the
  entry has one) through it in whole steps. Anything that loops in place
  (water, fire, a glow, stars, a loading mark) can stop being worked out per
  frame. The steps are 8-bit by construction: nothing is blended.
- **Redraw only what changed**: `createGridRenderer` already skips every
  cell whose glyph, ink and paper are the same as last frame. That only pays
  if what is written into the grid is stable between frames. Three habits
  keep it stable: quantize colours (`quantize`, or `shade`'s `bits`) so a
  tiny flicker leaves a cell alone; let a cycle step a few times a second
  instead of recolouring every frame; and draw only when something changed
  (a frame loop for a game, a requested frame for a reader or a tool). For a
  big or fine grid, make the renderer with `pixels: true`.

`apply` works on anything with `cols`, `rows`, `ch` and `fg`, so it also
works on the cells `pixelsToCells` returns, before `paintCells` draws them.

Since 0.26.0 two more things help every project below:

- **See-through entries** (`null` in the palette): a cell showing one is left
  as the grid has it, so a cycle can run over a scene drawn some other way
  (rain over a room, a beam sweeping a map, a glint crossing a sprite), and
  one cycle can lie over another. Draw the scene, then `apply` the cycle.
- **Palette pictures**: `readIndexedPng` reads a palette (indexed) PNG made
  in any pixel-art editor into entries, `ditherToPalette` stipples any other
  picture into a palette, and `cycle.paint` marks a cycle's cells from
  either. A looping effect can then be drawn by hand in an editor instead of
  in code. `examples/palette-picture/` shows both.

## Spellcraft (`whmah-ascii`, "We have magic at home")

The biggest user of the grid: `src/shade.js` lights the room, `src/main.js`
already makes both renderers with `pixels: true`, and `src/film.js` plays a
recorded tape.

- **Where cycling fits:** candle flames (a range of flame colours and glyphs
  up the wick, instead of working out the flicker each frame; or a flame
  drawn as a palette picture and painted in with `cycle.paint`), the
  amethyst's and the stones' inner glow when lit, the moon field's
  shimmer on the desk, sparks when a spell takes. Call `apply` on the painted
  grid before `shade`, so the room's light still falls on what cycles; give
  flames their own palette entries and keep them out of `shade`'s emissive
  if the cycle already carries their brightness.
- **For speed:** a candle that cycles at 8 to 12 steps a second dirties its
  cells 8 to 12 times a second, not 60, so the quick light layer has less to
  redo. Keep `shade`'s `bits` at 6 or lower so lighting noise doesn't dirty
  cells the cycle leaves alone. The film's tape could store a cycling scene
  once and let the cycle move it, instead of recording every frame of a
  flame.

## Ori (`ori-bot`, the Tamagotchi screen)

`src/renderer/creature/PixelSprite.svelte` draws sprites through
`pixelsToCells` and `paintCells` on the Colour on paper look; there is no
`createGridRenderer` on the phone screen.

- **Where cycling fits:** idle life without new sprite frames, which suits
  the owner's "8-bit, nothing smooth": a blink or a mood glow on Ori, a
  bowl's water rippling, Zzz while asleep, a dirty patch fizzing until
  cleaned, a sparkle when happy (a sparkle or Zzz as see-through entries,
  so they pass over Ori without redrawing the sprite under them). Cycle the cells from `pixelsToCells`
  (`apply(cells, time)`), then `paintCells`. Map the palette through the
  look first (`look.drawn` or `look.shine`) so it reads on paper.
- **For speed:** `paintCells` draws every cell each time it is called. Call
  it only when the sprite or a cycle's step changes (`apply` returns 0 when
  nothing changed: skip the paint then), not on every animation frame. If
  the screen grows into a whole scene round Ori, draw it with
  `createGridRenderer` so only the changed cells are redrawn.

## The Bible family map (bible-study channel)

Built on fried, but its repository has not been read from here, so which
addons it uses is not known.

- **Where cycling fits:** the selected person and the line of descent being
  traced could glow by cycling, and covenant or lineage lines could flow
  from parent to child (ranges forward along the line, one entry per cell),
  so the eye follows a line without an animation library. With see-through
  entries between the pulses, a line can flow over the map without
  redrawing the names under it.
- **For speed:** if the map is drawn in a grid, draw it when the view or the
  selection changes, not every frame; a cycle at a few steps a second then
  costs only the highlighted cells. If it is drawn with `ui(...)` nodes,
  cycling does not apply; a large map would want `fried-virtual` or a grid.

## The EPUB reader (`examples/epub-reader/`, in FriedJS since 0.23.0)

Draws its shelf and pages with `createGridRenderer`, on demand (a requested
frame), clearing and repainting the grid each time.

- **Where cycling fits:** a marked name that is being looked up (its AI note
  on the way) could shimmer until the note arrives, in place of a spinner;
  the spine of the book being opened could glow on the shelf.
- **For speed:** it already redraws only changed cells and only when asked.
  While a cycle runs it needs a frame loop (or a timer at the cycle's step
  rate) only for as long as something cycles; stop it when nothing does.

## Orchestra and its dashboard

Use FriedJS's virtual DOM, router and server addons (`fried-serve`,
`fried-tools`, `fried-proc`), not the grid. Colour cycling does not apply
unless a character view is added (a status strip of running musicians could
pulse by cycling). Nothing to change for speed from this release.

## Pivot

Its repository has not been read from here, so whether it uses FriedJS's
grid is not known. If it has (or gets) a character view, the same two habits
apply.
