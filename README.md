# Fried.js 🍟

**Fried.js** is a small JavaScript UI framework with no build step, made for apps that AI sessions build and change. You write ordinary JavaScript and the browser runs it as it is: no Vite, no Webpack, nothing to install.

```js
import { mount, state, ui } from "./fried.js";

const count = state(0);
mount(() => ui("button", { onclick: () => { count.value++; } }, ["Pressed " + count.value]), document.getElementById("app"));
```

`docs/starters.md` has three whole programs to copy: an app that keeps its data, a game drawn in characters, and a local server with tools for an AI.

## Features
* **No build step:** import `fried.js` from a `<script type="module">`.
* **Changes only what differs:** a view describes the page and fried works out the difference, so a field keeps its focus and a list its elements. Several changes in one go draw once.
* **CSS beside the code:** `css({ btn: "color: red;", "btn:hover": "color: blue;" })` gives you class names.
* **Small edits by name:** `tooling/patcher.js` changes one prop, child, function or CSS rule in a file and leaves the rest as it was, so an AI doesn't rewrite the file.

## The Modules
`fried.js` is the whole core. Everything else is an add-on you copy only if you use it:
* `fried.band.js` (sound), `fried.fall.js` (physics), `fried.flow.js` (water), `fried.burn.js` (fire), `fried.drive.js` (cars), `fried.land.js` (maps), `fried.glow.js` (light), `fried.clay.js` (3D models): one import for a whole engine, when a game needs it. Each is a door to a few of the parts below, which go on working by their own files.
* `fried-db.js`: Data that survives a reload: collections read straight from memory and saved to IndexedDB in the background.
* `fried-virtual.js`: Long lists: only the rows on the screen are drawn.
* `fried-router.js`: Screens with addresses, with `:param` routes (`/plans/:id`) and query strings: `#/` addresses that work on any static server, or real ones.
* `fried-preload.js`: Loads every part of an app up front, with progress for a loading screen.
* `fried-raise.js`: A loading screen that is the page itself, laid from the top down by what has really arrived. It imports nothing, so it can be up before any other file.
* `fried-wash.js`: A wave of `fried-fluid`'s water that washes a loading screen, or anything else that lies over the page, off it. Nothing of it is left once it has gone.
* `fried-grid.js`: A character grid for real-time drawing: typed-array cells, per-cell light, Braille sub-cell dots, and a canvas renderer that redraws only the cells that changed.
* `fried-raster.js`: Shapes in character cells (lines, ellipses, polygons, fat lines), so a figure can be drawn at any grid resolution.
* `fried-light.js`: Lighting for a character grid: heights, normals, point lights that cast shadows, a glyph for a brightness, a kept light that works out again only what a moved thing changed, and `shareLight`, so that many lamps in one place don't add up to plain white. And depth for a picture seen from above: painted flat, it gets a sun for any hour, lit and dark sides, shadows that lengthen toward dusk and a little darkness where things meet the ground, from how high each thing stands. `examples/depth/` is a village with a switch between the two.
* `fried-look.js`: FriedJS's own look for a screen of characters (Scratchboard, Phosphor, Woodcut, Colour on paper): no cell backgrounds, brightness carried by which glyph a cell gets, glyph ramps per material, the type, and pixel art drawn as glyphs on a cut-out of the ground.
* `fried-cycle.js`: Colour cycling, the old pixel-art trick for water, fire and stars: the drawing stays still and the colours (and glyphs) flow through it, in whole steps. See-through entries for rain and beams, and whole palette pictures (palette PNGs read, other pictures stippled with ordered dithering).
* `fried-fire.js`: Fire that is alive, in character cells: a field of heat that rises from its fuel and breaks into tongues, drawn thin at the tips and dense at the heart, in layers for depth; and sparks, embers and smoke that rise off it, flutter and fade; a fire that floats, and one that always burns up on a phone, however it's held.
* `fried-burst.js`: An explosion in character cells: a ball of fire that swells and breaks up, sparks, smoke, a glow, and a burnt patch that stays. It follows from its age alone, and never flashes more than twice in a second.
* `fried-fluid.js`: A water engine, in character cells: a push drags the water beside it, sends a wave across the sea and leaves eddies in its wake; inks are carried round rocks; viscosity, waves, speed, half life, edges and glow are settings; drawn in 8-bit steps.
* `fried-swell.js`: A sea seen from the side, as one row of water: what falls in sends waves out to both sides, and what floats on it rises, tips and slides. By itself, and about fifty times cheaper than a sheet of water.
* `fried-elements.js`: Light, fire and water that act on each other, on one ground in character cells: fire throws light, water puts it out, walls stop fire, water and light, and what is wet doesn't burn until it's dry. Every rule is a setting. `examples/elements/` is a floor to play with it on.
* `fried-riff.js`: Music as lines of text, on the beat to the sample: riffs that change on the bar, players that come and go, a tempo that changes without changing the pitch. On top of `fried-sound`.
* `fried-foley.js`: The sounds of things that hit, by plain numbers: how heavy, how fast, how wet. A swing that is loudest as it passes, a hush, a thud, a slap, a splash, a roll, a combo that climbs in tune, and a blast, near, far or under water. On top of `fried-sound`.
* `fried-sound.js`: Sounds made in code, with no files: short ones, and voices that last and can be bent every frame. Heard from a place, quieter far off, duller behind a wall. A ground of `fried-elements` crackles and hisses by itself, and there's a wind for whatever flies. Off unless a page makes a player, silent until the first tap.
* `fried-engine.js`: The sound of an engine, worked out from its numbers (cylinders, firing order, size, pipes, silencer, wear) with no recordings: starting, at rest, pulling, off the petrol, at its limit, stalling and stopped, played by `fried-sound`; and how its revs rise and fall. A minibus, a small car, a turbo diesel, a V8 and a single cylinder to start from. `examples/engines/` lets you hear them; `docs/engine-sounds.md` says how engines sound, and why.
* `fried-terrain.js`: Ground with height, in character cells: a map that shows only what is known (round a walked path, say) and leaves the rest dark, with height lines and shaded slopes; seen from above or tilted, turned any way, with paths laid over the hills.
* `fried-atlas.js`: Any map, drawn from above in as many ways as there are looks: pan, zoom, turn, names, marks and ways over it. It reads the game's map and never changes it. `fried-atlas-looks.js` has six looks (characters, a town plan, ink on parchment, relief, radar, blocks) and the parts for a seventh; `fried-minimap.js` is the small map in the corner that goes along with the player, square or round, north up or the way one looks; `fried-atlas-tilt.js` lays the same map on a table with its hills standing up. `examples/atlas/` is one town to walk in, with all of them.
* `fried-ornate.js`: Worked metal, in character cells: the frames, scrolls, pearls, studs and bevelled plates of an old game's screen, lit from one side and worked out for the box they are in.
* `fried-gilt.js`: fried's own look for a UI, carved in characters: framed boxes, bars filled with liquid, cut marks, carved names and a faint wall of knotwork. Everything is drawn once onto small pictures that CSS repeats, so scrolling costs nothing.
* `fried-grid-ui.js`: An immediate-mode user interface drawn in the grid itself: panels, buttons, menus, scrolling text, text fields, lines of text with tappable names.
* `fried-epub.js`: An EPUB book read into plain paragraphs (title, author, chapters), with no dependencies, in the browser or Node.
* `fried-lexicon.js`: Names in a text, each with one entry: finds every place a person, place or thing is named, wraps paragraphs with those names still marked, and keeps notes from running ahead of the reader.
* `fried-march.js`: A 3D scene in characters: signed distance shapes, a camera, a ray per character, depth, soft shadows, outlines. For a camera that looks across a scene rather than down on it.
* `fried-forge.js`: The Forge, a site builder: pages made of sections with settings (text, pictures, colours, show or hide) and blocks, turned into an ordinary HTML and CSS site; a site's changes listed, and published through a commit function (pretend, or a GitHub repo for a builder such as Netlify). `examples/forge-editor/` is its editor, in fried's character look.
* `fried-mesh.js`: 3D models from STL files in characters: read and write STL, size and volume, lit faces, outlines along the rim and the sharp folds, a camera that circles the model and turns it a step at a time. `examples/mesh-viewer/` shows it.
* `fried-relief.js`: Light for a figure seen from the side: its outline blown up till it is round, a sun with a direction, lamps, tones in steps or smooth. A flat sprite gets a lit side and a dark side that stay where the sun is while it tumbles. `examples/relief/` shows one flat and round.
* `fried-maps.js`: Pictures on a `fried-mesh` model, for its light as much as its colour: colour, normal, roughness and light maps, each alone or together, on models that have no coordinates for them. Loads downloaded sets by their names. `examples/maps/` is a yard to try it in.
* `fried-shadows.js`: The models of a `fried-mesh` scene throw shadows, on each other and on the ground, from its own sun and lamps, in today's way and on the graphics card. As sharp as the characters are, at any size, or softer. `examples/shadows/` is a courtyard to try it in.
* `fried-reflections.js`: Wet roads, puddles, water, windows and polished things in a `fried-mesh` scene show what is round them, and lamps lay streaks on wet ground, in today's way and on the graphics card. Rain is one number. `examples/reflections/` is a street corner to try it in.
* `fried-far.js`: A big scene for `fried-mesh`, seen a long way: each piece plainer the farther off it stands, the edge of a road and its lamps never smaller than a character, the world's end faded out. 4 km in view costs about what 1 km did. `examples/far-road/` is a road to drive.
* `fried-world.js`: Maps as plain data, one format from the side, from above and in 3D. Placed by hand first, the rest filled in by rules that always give the same world; real map data stays as it is, models are swapped by name, endless ground is a switch. With `fried-zones.js` (an eagle when somebody comes near: shape, odds, limits), `fried-world-edit.js` (place, move, undo, as text, differences), `fried-world-mesh.js` (the same world as models) and `fried-shape.js` (shapes and dice). `examples/map-maker/` is a page to make a map on with a finger.
* `fried-fine.js`: Smaller characters where a picture shows what is far off: 3 x 3 in the place of one, on screens with the pixels for it, so that a road can be read a good way ahead on a phone.
* `fried-card.js`: A `fried-mesh` scene drawn in characters by the graphics card: tens of thousands of characters a picture and hardly any work for the processor. Sky, a layer of its own, words hidden by what stands before them and speed blur on the same canvas. Where there is no WebGL2 it says so, and the game draws as before.
* `fried-painter.js`: The same scene by the processor or by the graphics card, whichever is quicker where it is seen. It times both for a moment on the real scene and keeps the better one; a player can choose by hand.
* `fried-layer.js`: Sheets of characters that slide under a camera, by less than a character and by whole pixels of the screen, near and far ones at speeds of their own. With `fried-grid`'s `scroll`, a sheet that moves on by a character costs the column that came in.
* `fried-shutter.js`: Speed, for a picture that rushes past: the finished picture smears along the way it goes, as a camera on a pole would photograph it, clear along the way ahead. Works over any canvas; at rest nothing is drawn. `examples/shutter/` is a street to try it on, up to 220 km/h.
* `fried-brain.js`: A work log across projects for AI sessions: handoffs, tasks, decisions, work done and notes, keyword search, and a briefing cut to a size a model reads. Every write is one line for an append-only file. `examples/brain/` keeps one in a JSONL file, with a phone-first page, an HTTP server and an MCP server.
* `fried-tape.js`: Grid frames recorded once (offline, at any fineness) and played back for the cost of drawing them: a cut scene too dear to work out live.
* `fried-backing.js`: One switch for background colours, the same in every game and live: some of each thing's own colour behind its characters, or characters alone on one flat ground. The look a game's art is made in stays as it is; the other is worked out from the finished picture, so that a shape that was nothing but colour is still there. `fried-mesh` and `fried-march` lay a surface's own colour. `examples/backing/` has a farmyard and a road to switch.
* `fried-smooth.js`: One setting from 8-bit to smooth, for everything that moves: fire, water, light, colour cycles, sparks and turning models take it, live. The rules keep their steps at every value, so a game plays the same; only the drawing gets pictures in between. `examples/smooth/` has all of them with one slider.
* `fried-body.js`: Things with weight, for any game: they fall, bounce by what they land on, roll, slide, stick, squash, spin through the air, are hit by a bat or by each other, split and join, float half under in water, and fall asleep when they lie still, which costs next to nothing; or seen from above, are pushed and held by their tyres. Every property is a plain number that can change at any time, and no value breaks it. The same calls give the same path at any frame rate. 36 of them take 0.01 ms a step. `examples/body/` is one to hit, `examples/pond/` has mud and water.
* `fried-materials.js`: What things are made of, in one table of real numbers: how heavy oak is, what it costs to break, how much a plank of it carries, how it floats. 21 solids, six liquids, and any of a game's own.
* `fried-materials-facts.js`: Where each of those numbers comes from and how far real ones lie apart.
* `fried-solid.js`: Things with corners: crates, planks, walls, hulls made of many parts. They fall, stack, slide, tip over, are hit by a cannonball at any speed, and fall asleep once they lie still. 200 in a heap take 0.6 ms a step.
* `fried-break.js`: Things that come apart where they are hit: a blow brings work, a crack costs work, and what no longer hangs together goes its own way. The same seed breaks it the same way. A hull that is broken lets the sea in where its walls are gone. `examples/ship/` has one to shoot at, load and sink.
* `fried-blast.js`: Something goes off among the things of `fried-body` or `fried-solid`: a push that falls off with distance and reaches the near ones first, barrels that set each other off, and a place for a game to say what breaks. `examples/blast/` has both halves.
* `fried-pressure.js`: The air after a blast: it jumps, falls below normal and comes back, so what was thrown away is dragged back. One slider from real speed to slow and heavy. Ask it what the air does anywhere, for smoke, grass, windows, the camera and the ears. `examples/blast/` has it on and off.
* `fried-float.js`: What the water does to things, worked out from what they push aside: a plank lies flat, a hull tilts with its load and rides the waves, and with a hole in it fills, lists and goes down. 200 afloat take 0.08 ms a step.
* `fried-sea.js`: An open sea in 3D, from a wind in metres a second or from waves of your own: real speeds and heights, foam, calm to hurricane without a jump, and off a coast, waves that bend, rise and break over your own ground. What is drawn is what floats things. `fried-sea-mesh.js` draws it, without shapes that are not in the sea, from any height. `examples/sea/` has things that ride it.
* `fried-hulls.js`: Ships in 3D made of planks, on the sea of `fried-sea`: they float as deep as they weigh, heel, fill by every hole, lose their masts, break their backs and sink, and nobody tells them to. `fried-shipyard.js` makes one from a list of parts and says in plain words what is wrong with it, `fried-shot.js` fires at her, `fried-hulls-mesh.js` draws every plank. Twelve ships take 0.4 ms a step, and the largest blast is spread over several. `examples/hulls/` has one to sink.
* `fried-comic.js`: What physics does, written out as the sound it makes, as in a comic: BOOOOM behind a cannonball, SPLASH where it lands, CRACK on oak, CLANG from a can. It follows from what happened, how hard, and the material; a game can have its own words for any of it, or silence. Readable near by, gone from far off. 200 ships firing take 0.02 ms a picture. `examples/comic/` has it all to set off.
* `fried-board.js`, `fried-pops.js`: What that is written with, for any word of a game's own: a clear sheet over the picture, big letters made of characters, words that jump out (and count up, HIT ×12) and words that trail behind what flies.
* `fried-camera.js`, `fried-camera-hands.js`: A camera for a game, in 3D or on a flat map: pinch, pull, twist and tilt with what is under the fingers staying there, moves that glide, and calls to go to a place, follow, frame a group, make room for a panel, shake and come back. The same at any number of pictures a second, and free while it rests.
* `fried-rings.js`: A ring on the ground round what is chosen, a target, what can be upgraded, or how far a gun reaches. What stands in it hides its far side.
* `fried-current.js`: Streams, swirls and tides that add up, to ask at any point, to hand to what floats, and to draw.
* `fried-front.js`: The front of an engine, for a person: its settings as sliders in a gold frame beside a small scene, fried's own next to yours, and versions saved by a name that a game can import. `fried.fall.front.js` is the first, for physics.
* `fried-panel.js`: One panel for testing any game: stop the time, one step, slow, fast; the time of day; colours and fineness; what a picture costs and whether it runs smoothly on this very phone; copy the settings, the figures and the game's saved state as one text, and paste them in elsewhere. The game adds its own switches with a line each. The player's own save is kept out of it, and a public build leaves the panel out. `examples/panel/` is a road to try it on.
* `fried-peek.js`, `fried-day.js`: A menu that makes way: while a slider in it is moved, all of it fades but that slider, so that one sees what it does, and it is back when the slider is let go. For any HTML or canvas menu, two lines. And the hour of the day for it: one number from 0 to 24, with its words, its clock and its colours. `fried-panel` has both built in; `examples/panel/` is a road from dawn to night.
* `fried-minds.js`, `fried-drivers.js`: Drivers who decide for themselves: they follow, give way, change lane, dream at a green light, get fed up and hoot. The game keeps the streets and moves the cars. 300 of them, with a town around them, take 0.03 ms a step. `examples/traffic/` is that town, with a hoot button. `fried-minds` is the part that fits villagers as well: traits from a seed, and whose turn it is to think.
* `fried-reel.js`: A run of timed shots with cues, played once, skippable: a cut scene or a title sequence.
* `fried-probe.js`: Tests with no screen: a mouse that sends what a browser sends, a clock turned by hand, and a grid read back as text. A whole session of play runs in milliseconds, in Node.
* `fried-loop.js`: A frame loop with a fixed-step simulation tick that sits inside FriedJS's microtask batching (one virtual-DOM render per frame, at most). `loop.impact()` is a hit stop with slow motion, for a blow that is felt; `examples/impact/` has three.
* `fried-pointer.js`: Tap, hold and drag per mouse button, with pointer capture, for a canvas or any element.

For the Node side of a small local app, `addons/server/` has four more, with no npm dependencies:
* `fried-score.js`: state in one atomically written JSON file, plus an event log, a ring buffer and subscribers.
* `fried-serve.js`: a localhost HTTP server with a Host guard, token auth, route tables, safe static folders and server-sent events.
* `fried-tools.js`: declare a tool once and serve it over HTTP, as an MCP server over stdio, and as docs.
* `fried-proc.js`: run an AI CLI or a check line by line, kill its whole process tree, spot usage limits.

## Development & Benchmarks
This repository contains the core framework source, the test suite, and the telemetry dashboard.

```bash
# Run the unit, docs-truth and version tests (tests/)
npm test

# Run the high-scale correctness stress tests, and the timing benchmark
node stress.js
node benchmark.js
# ...and print fresh tables for evolution/baseline.md (new machine or Node)
npm run baseline

# Print what an app file exposes to the patcher (server files also get
# REG:/TOOLS:/ROUTES: lines)
npm run map -- app.js
npm run check-keys -- app.js

# Record friction (evolution/README.md), and rank what's been recorded
npm run friction -- --want "..." --tried "..." --error "..."
npm run digest -- --since 7d

# Run the Telemetry Dashboard server (http://localhost:3000)
npm start
```

The add-ons live in `addons/`, the AI tooling in `tooling/`. See
`CLAUDE.md` for how an AI session should work here, `docs/framework-api.md`
for the API, `CHANGELOG.md` for versions and `evolution/EVOLUTION.md` for
why things changed.
