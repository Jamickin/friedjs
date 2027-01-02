# Changelog

All notable changes to FriedJS are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). The top version must
equal `package.json`'s `version` and `fried.js`'s `VERSION` export
(`tests/version.test.js` checks it). Why each change was made is in
`evolution/EVOLUTION.md`.

## [Unreleased]

### Added
- `fried-plates` (new): worked metal under the words of a UI, as a setting that starts off. Gold frames one step finer, buttons that show whether they are chosen, off, under the mouse or where the Tab key is, and a stone to hold a slider by. `ui.skin = createPlates({ canvas })` puts it on any UI of `fried-grid-ui`.
- `fried-front`: `ornate: true`, and `screen.ornate` while it runs. `fried-panel`: `plates: createPlates` with `ornate: true`, and `panel.ornate` while it runs; a game that doesn't bring the metal loads nothing more.
- `fried-grid-ui`: `off` for a button that can't be pressed now, `mark` for a place on a slider with a skin, `fitText`, and `ui.say` to tell a screen reader what has just happened. A screen reader hears whether a button is chosen or off.
- `examples/ornate-look/`: a page with a switch for it.

### Changed
- `fried-grid-ui`: a button's label that is longer than its box ends in "…"; it was written over what stands beside it. Where the Tab key is, a mark stands before the words.
- `fried-front` takes its metal from `fried-plates`: an app with a copy of it needs that file too. The pictures are the same.

## [0.113.0] - 2027-01-02

### Added
- `fried-camera-hands`: `onTwice(p, press)`, for a game with an answer of its own to two quick taps, in place of going closer. Given back false, the camera goes closer after all.

### Fixed
- `fried-camera`: what is let go stands still in about half the time. It crept its last three pixels for a whole second, and a game that draws only when the camera moves went on drawing.
- `fried-camera-hands`: `turn: false` and `tilt: false` hold for the right mouse button, for Shift with the mouse or the arrows, and round a thing that is followed with `keep`. They held for two fingers only.

## [0.112.0] - 2027-01-02

### Fixed
- `fried-panel`: in a game with `save`, one control whose `get` throws stopped every other control from doing anything. Now only the broken one says so.
- `fried-panel`: a value longer than the panel is wide was drawn off its edge (`thy, b` at 280). A figure's stands under its name in as many rows as it needs, a slider's is cut with "…".
- `fried-front`: two open tabs wrote over each other's saved versions. `browserShelf` takes in what another tab saved or removed before it writes.
- `fried-front`: at 280 wide the star for "changed" and the question before a version is removed were cut off beside a long name. What the mouse is over shows at once, and not when something else happens to draw.
- `fried-comic`: `words: { blast: ["krakoom"] }`, a list for all stuffs, was ignored without a word.
- `fried-pops`: a word added at a time that is no number stayed for ever and kept one of the places.
- `fried-board`: with its sheets full, letters were missing from a picture until the next one.

### Changed
- `fried-board`: a 64th colour had every letter made anew in every picture. There is room for 1,024 now, and a letter takes 21 boxes of the canvas in place of 99. The same pixels.
- `fried-rings`: a ring asks for the height under it less than half as often, which is what a ring on a sea costs: 0.063 to 0.029 ms. The same corners.
- `fried-front`: the metal is drawn again only when it changes, not with each number under the scene: 4 seconds after a throw took 169 ms at 1280 wide, now 61.

## [0.111.0] - 2027-01-02

### Fixed
- `fried-card`: of two faces that lie at the same depth, the scene's first model shows, as in `fried-mesh`, whether the card has kept it or gets it anew. What was kept used to be drawn first, so a sea that came to rest for a few pictures took the place of the sand over it, and gave it back. Costs at most one more call for each model or row of models that moves; models that move and stand together in the list, last of all, cost none.
- `fried-card`, `fried-reflections`: depth is written as the fourth root of nearness, from a number of fried's own. On a card that holds depth in 24 bits the far parts of a wide view are told apart some 60 times finer. Pictures are the same.

## [0.110.0] - 2027-01-02

### Added
- `fried-camera`: where a game is seen from, in 3D or on a flat map. Every move glides and is the same at any number of pictures a second, and what is asked for on the way is taken up at the speed it has. A zoom goes to what lies under it and stays where it was left, with soft ends near and far.
  A game calls `go`, `follow`, `frame`, `room` (for a panel), `shake`, `back`, `steer`. It stays over its map and above the land, says how much detail is due (`stage`), and works nothing out while it rests. 8-bit steps and less motion are settings.
- `fried-camera-hands`: fingers, mouse and keys for it. Two fingers zoom, turn and pull at once; two that slide up or down together tilt; two quick taps go closer, and a second that stays slides the zoom with one thumb.
- `fried.camera`: both by one name.
- `fried-pointer`: `onPinch` is also handed where the two fingers are; `onPinchStart` and `onPinchEnd`; `pinchToDrag`, so that the finger that stays down goes on.
- `examples/camera/`: a bay with seven ships, an island and a cat, to try it in.

Nothing that was there works otherwise, and no game loads any of it unless it asks.

## [0.109.0] - 2027-01-02

### Changed
- Less work and far less rubbish for the same water and fire.
  - `fried-sea-mesh`: a picture of the open sea throws away a fifteenth of what it did, one off a coast a quarter, and both are worked out a fifth to a third sooner.
  - `fried-sea`: another `tide` on an open sea costs next to nothing (0.5 ms before), and off a coast `level` and `moves` take a sixth to a fifth less time.
  - `fried-fluid`: with walls a step throws away a tenth of what it did.
  - `fried-fire`: a flame is worked out in a little over half the time.

### Added
- `fried-sea`: `sea.line` fills a list with the depths too, as its ninth argument; `line` of `createGusts` does a row of spots at once.

### Fixed
- `fried-fluid`: one `NaN` in `splash`, `stir` or `moveRock` spread through all of the water and left nothing of it, without a word. Such a call is left out now, and the console says so once.
- `fried-current`: a `step(NaN)` stopped all flow for good. `fried-sea`: a `step(Infinity)` is refused; it had turned every height into no number.
- `fried-sea`: off a coast `moves` used `Math.hypot`, which browsers may round differently, where the sea promises every player the same. In the last digit it now says something else than before.

## [0.108.0] - 2027-01-02

### Changed
- Less work and far less rubbish for the same physics, every number the same to the last bit.
  - `fried-solid`: a step throws away a third to a twentieth of what it did and takes about half the time. A ship in 300 pieces: 5 to 8 ms a step before, 1.4 now.
  - `fried-hulls`: about half the rubbish of a fleet.
  - `fried-break`, `fried-solid`: a wall of 200 bricks is taken in and broken for the first time in a third of the time.
  - `fried-shipyard`: `checkShip` takes a third of the time.
- `fried-solid`: a body has all its fields from the start (`wet`, `inside`, `rooms`, `joints` and others that `fried-float` and `fried-break` write), so listing its keys gives more of them.

### Fixed
- `fried-hulls`: a ship whose hull was taken away with `drop` took over the body of the next one that was launched: `spot`, `pump` and the water in her went by the new ship. Her `hull` is -1 now, as the docs say.
- `fried-solid` with `fried-float`: splinters of a plank that had lain in the water never counted as under it and so never came to rest. They do now, and lie still.
- `fried-hulls-mesh`: `repaint` left a model behind for every colour there ever was.
- `fried-hulls`: `rounds` or `batch` of 0 is refused with a message: things sank into the ground, and blasts never came. A stone without `strong` can't be broken, as meant, in place of having no strength that is a number.

## [0.107.0] - 2027-01-02

### Changed
- Less work and far less rubbish for the same picture, to the last pixel. A game changes nothing.
  - `fried-grid` with `pixels`: a picture where every cell has a colour of its own is drawn about twice as fast at 180 x 165 characters, dark ink on paper 1.4 times, one where a few cells change 1.4 times. `put` makes no list of a text's letters any more.
  - `fried-raster`: an outline throws away a hundredth of what it did and takes half the time.
  - `fried-burst`: a blast throws away a fiftieth of what it did.
  - `fried-reflections`: a third of the rubbish; one `createReflections` shared by pictures of two sizes (with `fried-fine`) no longer makes its sheets anew in each; with `only` it looks at no other characters.
  - `fried-mesh`, `fried-look`, `fried-march`: none for the light and the colour behind a character.
  - `fried-card`: a new colour of model sends the rows it is in and not the whole table (8 KB, not 512).

## [0.106.0] - 2027-01-02

### Fixed
- `fried-card`: ground that is seen straight down keeps its grain while the camera drifts. Its patches of grain get twice as large at 52, 104, 208 m and so on, and all of a flat beach crossed such a line at once: with the camera 2 cm higher a fifth to a third of all characters became others. Now patch by patch does, within a tenth of that distance on either side. A floor that lies exactly on a step of `high`, and a wall exactly on a line between patches, keep theirs too.
  Ground between those lines is drawn as before, but for one character in some hundreds.
- `fried-painter`: a phone whose pace goes up and down isn't asked at every dip. Once the answer was the same, the choice stands three times as long, up to ten minutes, and it is looked at sooner only where pictures come slower than they ever did with it. In a pretended battle of 9,000 pictures 10 to 18 changes of way, where there were 20 to 60.

### Added
- `fried-mesh`: `groundGrain(x, y, z, away, high)`, the card's grain for a game's own `grain` or `pick`, so that both ways of drawing show the same ground. A game that has written the old sum out itself should take this one.

## [0.105.0] - 2027-01-02

### Added
- `fried-comic`: what physics does, written out as the sound it makes. A shot drags BOOOOM behind it, and a hit, a break, a splash, a blast, a fire, what rolls and what flies each have words by material and by energy, in metres, so they are for near by.
  `fried-solid`, `fried-break`, `fried-float`, `fried-blast`, `fried-body` and `fried-elements` tell it by themselves; any other game says it in joules. A game's own words, or silence, for each kind and material. With `fried-foley` the word and the sound are one event.
- `fried-pops`: words that jump out of what happens, which count up and make way for each other, and words that trail behind what flies.
- `fried-board`: a clear canvas over a game's own, with big letters made of characters. It wipes only what it wrote, and is hidden when nothing is written.
- `fried-rings`: a ring on the ground round what is chosen, a target, what can be upgraded, how far a gun reaches.
- `examples/comic/`: a pier, a can, an oak plank, a pane, a crate to burn, and 200 ships.

All of it is new files: nothing that was there is changed, and no game loads any of it.

## [0.104.0] - 2027-01-02

### Added
- `fried-hulls`: ships, rafts, wharves, walls and the pieces of all of them in 3D, made of parts that hold to each other by seams. They float by their weight on the sea of `fried-sea`, heel, trim, flood by every hole and lie level in each room, lose their masts, break their backs over a wave, and sink. What a game sets, live: how fast water runs, how much it all bears, how far a blast throws, whether a seam gives like a hinge.
  A blast goes outwards over the steps, no more than `batch` parts in one. `rehearse` plays a battle nobody sees while the game loads, so that the first one doesn't stutter. Ropes and joints; `dry` for a sea that isn't seen in an open hold.
- `fried-shipyard`: a ship as plain data, a list of planks, beams and boxes. `readShip` works out the rest, `checkShip` says in plain words what is wrong with her: open to the sea at the bow, too heavy above, a part that touches nothing.
- `fried-shot`: round shot of 4 to 24 pounds, held back by the air, that skips, goes in on one side and out on the other, and `aim`.
  `pace` slows what the eye sees: `PACE.arcade` flies the same way through the same planks in ten times the time. Each shot fired is an event of its own, for a flash and a bang.
- `fried-hulls-mesh`: every plank of it as models for `fried-mesh` and `fried-card`, and its ropes. `createShotMesh`: the balls, large enough to be seen however far off, with a trail.
- `examples/hulls/`: a ketch to shoot at from a gun on a raft, blow up, sink and moor to a wharf, with words that say what was hit and whether she leaks, from beside her, above, or her own deck; it measures the screen it is on in several rounds.

All four stand beside `fried.fall`: no game loads any of it unless it asks.

## [0.103.0] - 2027-01-02

### Added
- `fried-painter`: a `fried-mesh` scene drawn by the processor or by the graphics card, whichever is quicker where it is seen. It starts on the processor, tries the card once pictures take longer than 6 ms, has the two draw by turns on the real scene for a second or two and keeps the better one. While pictures don't come smoothly it looks again now and then, as a phone's pace changes. `way` lets a player choose, `found` and `start` keep the answer for the next visit.

### Changed
- `fried-mesh`: about a fifth less time for a picture in the 8-bit look and a twentieth in the smooth one. The picture is the same to the last character. What holds for a whole face (ink, ground, how dense) is worked out once for it, tones in steps are looked up, and a grid of `createGrid` is filled directly. A game changes nothing. One with a `pick` or a `cell` of its own, a grid with a `set` of its own, models with pictures on them and reflections run as before.
- `fried-card`: the step that paints the screen does without divisions of whole numbers, for the cards of phones, and models that move go into a few rooms in turn instead of a new one in every picture. The same picture. It is no longer called a thing for desktops: on one phone it finished a picture of moving ships 8 to 12 ms sooner than before, and at 30,000 characters it was quicker than the processor each time it was measured, by a tenth on one occasion and by three times on another.

## [0.102.0] - 2027-01-02

### Added
- `fried-sea`: `coast: { bed, from, to, cells }`. The game answers one question, how high the ground is at (x, z), and the waves follow it: they slow down, bend towards the beach, rise, break white and stay small behind the bar they broke on; there are none on land, and it is calmer behind an island.
  The picture and whatever floats get the same answer, as before. `sea.deep(x, z)`: how much water there is, below 0 on land.
- `fried-sea`: `createGusts()`, patches of stronger wind that run over the water, for the picture and for sails.
- `fried-sea-mesh`: `shallows` and `clear`, paler water the shallower it is, in steps that follow the ground; no water on land (`under`); `gusts` and `dark`.
- `examples/sea/`: an island, a beach and a bar at the press of a button, things that are washed ashore, what the drawing's time is made of under "measure", and a sea that waits to be touched for who asks for less motion.

An open sea is as it was, to the last digit, and pays nothing for it.

## [0.101.0] - 2027-01-02

### Added
- `fried-pressure`: the air after a blast of `fried-blast`. It jumps, falls below normal and comes back, so what was pushed away is pulled back. `slow` is one setting from life (340 m/s) to slow and heavy (20 m/s, four times the pull).
  `at` (kPa), `wind`, `sway` (for the camera) and `ears` (for `sound.set({ dull })`) tell what it does at any place.
- `fried-burst`: `drawAir` bends the picture as the wave goes by and hangs a mist in the pull; `breath` and `slow` of a burst have its fire and smoke swell, be drawn in and rise again. `calm` leaves out the bending and the mist.
- `fried-foley`: `rush`, the air as it comes back, with its sounds in `GUSTS`.
- `examples/blast/`: the air, on or off, `slow` as a slider in place of `front` (it sets the speed of the front with the air off too), dry leaves, grass that lies down, and a line that shows what the air does in the middle.

A blast without it is as it was, to the last bit, and no game loads any of it.

## [0.100.0] - 2027-01-02

### Added
- `fried-sea`: an open sea in 3D as one sum of waves that everything asks: `level(x, z)`, `up`, `at` (which way it faces, whether it foams), `moves` (how the water goes, deep down too), and `line` for many spots in a row.
  `blown(9)` is the sea that 9 m/s of wind makes; `set(blown(20), 30)` lets it blow up over half a minute. Long waves run faster than short ones, and its water weighs what `fried-materials` says. `createFloat(sea.slice())` puts `fried-float`'s things on it.
- `fried-sea-mesh`: draws it for `fried-mesh` and `fried-card`: in pieces a few characters wide from any eye, from the deck as from straight above, coloured by height, with foam. Waves too small for the picture are left out of it, so that they don't show as shapes that aren't there.
- `examples/sea/`: a raft, crates, casks, a buoy, ice and a cannon on it, from calm to hurricane, from beside, on board and above, with a button that measures it on the screen it is open on.
- `fried.flow` hands on `fried-sea` too; `fried-sea-mesh` stands beside that door, by its own file.

Nothing that was there changes.

## [0.99.0] - 2027-01-02

### Added
- `fried-front`: the front of an engine, for a person. Its settings as sliders and choices in a worked frame, beside a scene that shows at once what each does, with fried's own next to it; undo, and versions saved by a name. An engine's front is a list of settings and a scene.
- `fried.fall.front`: the first one, for physics: what a thing is made of (from `fried-materials`), weight, size, bounce, grip, squish, air, and the gravity and wind around it. Drop it, hit it, throw it, let it float.
- `tooling/fried-custom.mjs settings`: what was set on a front as a file in the game, which hands on all of the engine and begins as set. fried's own copy stays as it is.
- `examples/fall-front/`: the page.

Nothing that was there changes, and no game loads any of it.

## [0.98.1] - 2027-01-02

### Fixed
- `fried-atlas`: `fit()` and the furthest zoom show a map to its edges. Up to half a row could be cut off at the top or a side, and `view.unit` never quite reached `view.most`. The furthest step is now `most` itself.
- `fried-smooth`: the slider in its example was called with two numbers that `slider` doesn't take.

## [0.98.0] - 2027-01-02

### Added
- `fried-materials`: what things are made of, in real numbers: 21 solids from balsa to gold and six liquids. `createMaterials()`, then `part("oak")` for `fried-solid` and `fried-break`, `body("rubber", 0.1)` for `fried-body`,
  `lies("oak", "sea water")`, `carries("oak", { long, wide, thick })`, `pierced`. A game adds or changes materials of its own without touching the table.
- `fried-materials-facts`: where each of those numbers comes from, how far real ones lie apart, and which are estimates. Only for whoever wants to look.
- `examples/materials/`: three of them side by side, dropped in a jar, hit by an iron ball or loaded until they snap.
- `fried.fall` hands on `fried-materials` too; `fried-materials-facts` stands beside that door, by its own file.
- `fried-solid`: a thing of one part that says what `stuff` it is made of keeps that and its `tough` on the part, so that `fried-break` can break it.

`examples/ship/` takes oak, iron and shot from the library: she is a little heavier and a little harder to break. Nothing else that was there changes.

## [0.97.0] - 2027-01-02

### Added
- Names for fried's engines, one import for each: `fried.band` (sound), `fried.fall` (physics), `fried.flow` (water), `fried.burn` (fire), `fried.drive` (cars), `fried.land` (maps and ground),
  `fried.glow` (light) and `fried.clay` (3D models). Each is a file, `addons/fried.band.js` and so on, that hands on what its parts export. "The names" in `docs/framework-api.md` says what is behind which.

Nothing was moved or renamed: every part goes on working by its own file, and a game that doesn't ask for a name has nothing of it.

## [0.96.0] - 2027-01-02

### Added
- `fried-mesh`: types, `addons/fried-mesh.d.ts`, for models, scenes, cameras, options and what `pick` is handed.

### Fixed
- `fried-maps`: an app written in TypeScript with a strict check stopped at `fried-maps.d.ts`, because it leans on `fried-mesh`, which had no types.

## [0.95.0] - 2027-01-02

### Added
- `fried-world`: maps as plain data. `createWorld(map)` gives a world from one format, seen from the side, from above or in 3D: ground, things placed by hand, streets, rules that fill in the rest
  (the same map and seed are the same world from whichever side one comes), real map data that stays as it is, kinds by name, and endless ground as a setting, off at the start.
- `fried-zones`: places where something can happen, at the start or when somebody arrives, with odds, limits, a rest and an edge. It says that it happens; the game does it.
- `fried-world-edit`: place, move, take away, undo, a map as text and back, what differs between two, and what one would trip over where two are joined.
- `fried-world-mesh`: a world's pieces as models for `fried-mesh`, `fried-far` and `fried-card`, with anybody's STL in the place of a kind.
- `fried-shape`: shapes as plain data, and dice that fall the same way on any machine.
- `examples/map-maker/`: a village to change with a finger, from above, from the side and in 3D.

Nothing that was there changes.

## [0.94.0] - 2027-01-02

### Added
- `fried-blast`: something goes off among the bodies of `fried-body`. A push that falls off as one over the distance, near things first, as strong as in life or stronger; armed things
  that go off when something reaches them, in chains that always end; `onReach`, where a game says what breaks; things with corners (`fried-solid`) pushed part by part; `felt`, for the hit stop.
- `fried-burst`: what that looks like: a ball of fire, sparks, smoke, a glow, a burnt patch, and fuel for `fried-fire` where the grass goes on burning. 8-bit, or smooth if asked. Never more than two flashes in a second.
- `examples/blast/`: crates, barrels and balls to blow about, each bang heard from near by, from far off or as under water.

Nothing that was there changed.

## [0.93.0] - 2027-01-02

### Added
- `fried-foley`: `boom({ size, far, wet })`, something blows up: a crack, a low thump, a tail and bits that fall after it. Further off it's later, quieter and duller, under water there's no
  crack but a bubble that falls shut. Its sounds are a list of their own, `BOOMS`: a game without it has nothing more to work out. Rules `blast`, `near` and `travels`.
- `examples/foley/`: a button for it, further off at each press.

Without it every sound is what it was, to the last sample.

## [0.92.0] - 2027-01-02

### Added
- `examples/ship/`: a small ship sawn open, to shoot holes in, load, blow up and pump dry, in a swell or a storm, with all four of them.

Nothing that was there changes.

## [0.91.0] - 2027-01-02

### Added
- `fried-current`: streams, swirls and tides that add up. `createCurrent({ parts })`, `at(x, y)`, `drift(points, dt)` for foam that shows how it goes, `arrow` for a chart.

Nothing that was there changes.

## [0.90.0] - 2027-01-02

### Added
- `fried-break`: things that come apart where they are hit. `createBreaks(solids, { seed })`, `hit(body, { x, y, kick })` -> null or the pieces; `solids.meet = breaks.meet` for what flies into them. `TOUGH` has what a square metre of crack costs in glass,
  stone, wood and iron. A hull's rooms go with their walls and are open where those are gone.

Nothing that was there changes.

## [0.89.0] - 2027-01-02

### Added
- `fried-float`: what the water does to things. `createFloat({ level, flow }).push(list, dt)` before every step: each part is held up by what it pushes aside, so a plank lies flat and a hull tilts with its load. `rooms` with `gaps` fill, run into each
  other, and take a hull down.

Nothing that was there changes.

## [0.88.0] - 2027-01-02

### Added
- `fried-solid`: things with corners. `createSolids({ ground })`, `add({ w, h })`, `{ points }`, `{ radius }` or `{ shapes }`, a thing of many parts: they fall, stack, slide, tip over and sleep once they lie still. `step(each)` tells who hit
  whom and how hard, `meet` is asked before, `part` takes a thing apart. A cannonball doesn't jump a plank, however fast, and a crate doesn't catch on the seams of a deck.

Nothing that was there changes.

## [0.87.0] - 2027-01-02

### Added
- `fried-fluid`: whirlpools. With `whirlLife`, what `stir` takes round and round goes on turning by itself: one round whirl with a dip, two arms of foam and a pull on what
  floats, that drifts on the current, breaks on a rock and dies down by itself. `water.whirls` says where they are.
- `fried-fluid`: `splash({ over, mouth })`: the water wells up out of a small mouth over so many seconds and runs out from there, instead of standing there wide at once.

Without them water is drawn and moves as it did.

## [0.86.0] - 2027-01-02

### Added
- `fried-atlas`: any map drawn from above, in characters. It takes map data, a world made of it or a game's own functions, and only reads them. Pan, zoom round a finger, turn, names that keep out of
  each other's way, marks, ways over it, and what was tapped. By whole characters at first, as 8-bit games move, and smooth as a setting.
- `fried-atlas-looks`: six looks to swap at any time (plain, streets by day and night, ink, relief, radar, blocks), each by itself, and the parts to make another.
- `fried-minimap`: the small map in the corner that goes along with somebody: square or round, north up or the way they look, with what lies further off pointed at from its rim.
- `fried-atlas-tilt`: the same map on a table, tipped back, with its hills standing up.
- `examples/atlas/`: one town to walk in, seven ways to draw it.

Nothing that was there changes.

## [0.85.0] - 2027-01-02

### Added
- `tooling/fried-custom.mjs`: changed copies of fried's files for one app, beside the main ones, with a list of what was changed and why (`fried.custom.json`). `make`, `why`, `list`,
  and `update`, which joins a newer fried to the changes line by line, runs the app's test, and overwrites nothing where both changed the same lines. `make --cover` is for one function: the rest always comes from the main file.
- `tooling/fried-sync.mjs`: after a sync it names the changed copies that wait for an update, and where it stops for a copy that was changed by hand it says how to keep that.

## [0.84.0] - 2027-01-02

### Added
- `tooling/fried-sync.mjs`: `"needs": true` in a `fried.json` copies what the listed files import as well, and what those import, so the list holds only what the
  app itself uses and can't fall behind when a file of fried's comes to need another one. Types bring the types they name. A file of the app's own that stands in the way is not written over.

A `fried.json` without it does what it did.

## [0.83.0] - 2027-01-02

### Added
- `fried-body`: `createBodies({ rest })`, seconds of lying still until a body falls asleep and is left out of the steps; `asleep`, `wake()`, and `sleep()` for one the game wants to stop. It wakes as the same body.
- `fried-body`: `tack`, for ground that is sticky by itself. `water`, `thick`, `flowX` and `flowY` from `place`, for water with a level: things lie in it as deep as they are heavy; `wet`.
- `fried-body`: `forceX` and `forceY` from `place`, a push; `data`, a game's own mark on a body; `sides` and `lies`, for crates and planks that tumble, lie down, and come round in water; `share` in what `hit` says of the bat;
  `vx`, `vy` and `mass` of a box, which `crosses` hands on to `strike` and takes off again.
- `fried-body`: a warning, once a world, for `wheels`, `push`, `brake` and `side` seen from the side, and `tail` and `whirl` seen from above, which do nothing there.
- `examples/pond/`: mud, a pond and grass, and things to drop on them.

Everything that uses none of them gives the same results. A game that puts marks of its own on things now has new names to keep clear of: `tack` on a surface, and `water`, `thick`,
`flowX`, `flowY`, `forceX`, `forceY` on what `place` says.

## [0.82.0] - 2027-01-02

### Added
- `fried-body`: `lift` and `drag` take a function of how a body lies to the air and how fast it is, in place of a number. `wing(shape)` makes both, with a
  stall; `FLYERS` has a disc and a glider ready to throw.
- `fried-body`: `tail` and `trim`, for what the air turns by itself, the stiffer the quicker; `whirl` and `fades`, the spin of a disc out of the picture, which holds it as it was thrown.
- `fried-body`: `carries(body)`, how much of its weight the air can hold: whether a glide is one at all.
- `examples/glide/`: a brick, a ball, a disc and a glider to throw.

Everything that uses none of them gives the same results.

## [0.81.0] - 2027-01-02

### Added
- `fried-riff`: music written down as text that goes along with a game. `createBand(sound, { layers, riffs, bpm })`: riffs change on the bar, players come in and go on the beat, the tempo changes
  and no note is higher for it, and `stop()` is now. Each note begins on its very sample, however late the pictures come.
- `fried-sound`: `sound.time`, the device's clock, and `play(name, { at })`, a sound at a moment on it. What is planned takes room only while it sounds. `long` lets go of it, `group` and `cut({ group, at })` take it back.
- `fried-sound`: `sound.out`, a way in for sound of your own making, before the volume, the hush, the dull and the ceiling. `set({ aside })` keeps a part of the whole for it, `keep()` keeps the device awake.
- `fried-sound`: samples of your own as a sound that is played once, in stereo too: `sounds: { crash: { samples: [left, right], rate } }`, or a function that makes them.
- `examples/riff/`: three riffs, seven players, and a tempo, changed while they play.

### Changed
- `fried-sound`: a voice's part that is given another `wave` in `set` says that it can't be. It took it without a word and went on as before.

Without them every sound is what it was, to the last sample.

## [0.80.0] - 2027-01-02

### Added
- `fried-engine`: the sound of an engine, worked out from its numbers, with no recordings. `createEngine(numbers)`
  follows one cylinder through its two turns and its gas down the pipes, and makes loops for a lasting voice of
  `fried-sound`, a few milliseconds a frame. `soundEngine(sound, engine)` drives it by revs, load, whether it
  burns and the starter: starting, at rest, pulling, off the petrol, at the limit, stalling, stopped.
- Five to start from (`ENGINES`): a 2.7 petrol four in a van, a 1.4 in a small car, a 3.0 turbo diesel, a V8 and a single cylinder.
  `enginePull` says what an engine would pull, to check numbers against the maker's.
- `rollLoud` in an engine's numbers: how loud it is off the petrol, at low revs and at high, so a change down is heard.
- `docs/engine-sounds.md`: why engines sound as they do, with sources, and how to describe one of your own.
- `body` in an engine's numbers: what it sits in, a van's cabin, a cab or a helmet, which takes off the top, booms at some revs and rattles.
  `body: 1` in `update` puts it on, 0 (as it is unless you say) takes it off, while it plays.
- `LIVELIER`: the same engines closer to real ones, laid over `ENGINES`. `lively`, `weight`, `air` and `crackle` in an engine's numbers: bangs that differ, weight behind them, something round it, and pops
  with a cause: petrol that a shut throttle leaves unburnt, lit by a pipe that is hot from pulling. None at rest, with a cold pipe, once the petrol is cut, or in a diesel. `AFTERFIRE` has the numbers,
  `engine.pipe` says why it pops now or doesn't, and `pops: 0` in `soundEngine` turns them off. `exhaust`, `behind` and `engine` in `body`: where you sit in it. All are off unless told.
- `createRevs(numbers)`: how the revs rise and fall in neutral, with the clutch in, at the start and at a stall, by `inertia` and the engine's own rubbing, and `hang`, which holds them up for a moment.
- `fried-sound`: `shell` for a voice, a few filters it can be heard through or not. `turns` for a loop that hops between its turns, and `once` with `voice.hit()` for a part that is played now and then.
- `examples/engines/`: a page to hear them, with a petrol pedal, a drive through three gears, pops on and off with a line that says why, and the old sound beside the new.

### Changed
- `fried-sound`: a voice's loops and noise that are at `vol: 0` no longer run. A loop comes back in step, as if it had never
  stopped. An engine plays 2 to 4 loops at a time where it played 22. `ready: true` keeps all of a voice's parts running.
- `fried-sound`: a hearing whose listener moves is worked out again in 1.1 ms where it took 1.5 (126 x 126), and in 1.2 where it took 4.1 (646 x 186). The answers are the same.
- `fried-sound`: a loop's speed goes to a new value in a straight line of 18 ms, not along a curve, so where it is can be worked out. A
  stand-in for an AudioContext in a test needs `setValueAtTime`, `linearRampToValueAtTime` and `cancelScheduledValues` on its parameters.
- `fried-sound`: what a voice with loops of its own changes is set as far ahead as the device works, whether `latency` was asked for or not: its loops are kept in step by counting. All else changes as soon as it did.

Nothing else changes.

## [0.79.0] - 2027-01-02

### Added
- `fried-swell`, a file of its own that imports nothing: `createSwell(cols, opts)`: a sea seen from the side, as one row of water: `splash`, `stir`, `height`, `slope` and `flow` at any x.
  About fifty times cheaper than the four rows of the sheet of `fried-fluid` it stands in for, and it costs nothing while it lies flat.
- `fried-fluid`: `flow(x, y, out)` fills an object of yours, so asking often makes no garbage.
- `fried-fire`: `backs` in `draw`, for a fire and for a flame: a ramp of colours behind the characters, so it shows on light paper too.
- `fried-fire`: `fire.lift(x, y)`: how hard the hot air over a fire lifts, for whatever hangs in it. The docs say how to
  let it carry light things only, or for a moment only.
- `examples/swell-fire`: a sea with a raft, and two fires with paper balls over them, on light and on dark paper.

Without them every fire, flame and water is drawn and moves as it did.

## [0.78.0] - 2027-01-02

### Added
- `fried-smooth`: one setting for how smoothly a game moves, from 8-bit steps (0, as ever) to every picture the screen can show (1).
  An app makes one with `createSmooth({ value })`, gives it to its tools and may change it live, from a slider in its settings.
  The rules keep their steps at every value; only the drawing gets pictures in between.
- `fried-fire`, `fried-fluid`, `fried-elements`, `fried-cycle`, `fried-light`: the option `smooth`. `fried-mesh`: `stepAngle(seconds, { smooth })`.
  In `fried-light` it makes the steps of `paint` finer and lets the shadows of who walks about glide.
- `fried-fire`: `createUpright({ step })` takes a function too, and a `step` of 0 is no steps at all, there and in `stepAngle`.
- `fried-fire`, `fried-fluid`, `fried-elements`: `moved`, whether the last `update` made another picture, and `between(part)` for a
  clock of your own.
- `fried-fluid`: `update(time)` and the option `rate`, as fires have; `seen(x, y)`. `fried-elements`: `seen`, to draw the ground by.
- `fried-grid-ui`: `slider(..., { h })`: how many rows of it take a finger, with a knob through all of them. One row, as it was, without it.
- `examples/smooth`: a fire, water, a waterfall and a turning model with one slider.

Without `smooth`, and at 0, everything is drawn as it was, at the same speed.

## [0.77.0] - 2027-01-02

### Added
- `fried-relief`: light for a picture seen from the side. `createRelief(picture)` makes it round from its outline alone, `light({ sun, ambient, lamps, steps })` gives it a
  lit side and a dark side, in steps or smooth. Cream stays cream in the shade of a blue sky (`hue`), a tone may mix toward a colour. Kept: the same light again costs nothing. Imports nothing.
- `fried-light`: `sceneLight(hour, { front: true })`, the same sun for a scene seen from the side: as far to the left or right and as high, but on our side. `glow` brings a low sun's light round to the far side.
- `examples/relief`: a robin, flat and round, under a sun to be dragged.

Without them everything is drawn as it was.

## [0.76.0] - 2027-01-02

### Changed
- `fried-card`: the step that lights characters is a quarter to two fifths shorter, with the same picture to the pixel: each long part stands in it once, the look is written
  into it, and a character is kept in one picture in place of two. The first picture came a fifth to two fifths sooner on a software card. A game's own lines may now use
  eight pictures in place of seven.

## [0.75.0] - 2027-01-02

### Added
- `fried-reflections`: `createReflections({ rain, mirrors, sky, glows, ... })`, handed to `fried-mesh`'s `render` or `fried-card`'s as `reflections`: wet roads and puddles, water,
  windows and polished things show what is round them, from one more view of the models for each mirror. `reflect` and `ripple` on a model, its roughness picture where it has
  one, and rain as one number. Lamps lay long broken streaks on wet ground, without any mirror too. `examples/reflections` is a street corner in the rain.

Without it everything is drawn as it was.

## [0.74.0] - 2027-01-02

### Added
- `fried-shadows`: `createShadows({ sun, lamps, soft, dark, also })`, handed to `fried-mesh`'s `render` or `fried-card`'s as `shadows`: models throw shadows on each other and
  on the ground, from the scene's own sun and lamps. Each character asks the triangles themselves, so an edge is as sharp as the characters are and nothing crawls or
  leaks; `soft` gives the lights a width. `examples/shadows` is a courtyard to try it in.

Without it everything is drawn as it was.

## [0.73.0] - 2027-01-02

### Added
- `fried-card`: draws models with `maps` as `fried-mesh` does, from the same objects, with `maps: false` and `steps`. Without such a model it does what it did, at the same speed.
- `examples/maps`: on a wide screen both ways of drawing it, timed.
- `fried-card`: an extra that the card doesn't do is left out and the rest is drawn: `card.without`, `card.retry()`, `spare: false` to have it thrown.

Without them everything is drawn as it was.

## [0.72.0] - 2027-01-02

### Added
- `fried-maps`: colour, normal, roughness and light maps on `fried-mesh`'s models, each a plain picture and each alone or together, and `shade` for how much light
  gets there. Laid on along the axes where a model has no coordinates for them, by its own (`uv`) where it has, and by how it was made (`rest`) where it moves. Averaged
  far off, so nothing flickers. `loadMaps` takes downloaded files as they are named, `normalFrom` makes normals from heights, `readObj` reads a model with its coordinates.
- `fried-mesh`: an entry takes `maps` and `rest`, `createMesh` takes `uv`, `render` takes `maps: false` and `steps`, how many shades light has.
- `fried-light`: `sceneLight(hour)`, the light of an hour for a scene of models.
- `examples/maps`: a yard with each map on a switch, the sun on a slider, and room for pictures of one's own.

Without them everything is drawn as it was.

## [0.71.0] - 2027-01-02

### Added
- `fried-card`: `card.trouble`, null or `{ say, more, times }`: what went wrong last, as a sentence for the page and as lines to copy (why, which card
  and browser, the size, how long each step took to make). What `render` throws has `say` and `more` too.

### Changed
- `fried-card`: a picture that the card refuses gives false, and the next one is tried; the third in a row throws. Until now the first one threw.
- `fried-card`: whether the card took all it was told is asked again after a new step or another size, and not at the first picture alone.

### Fixed
- `fried-card`: a card that the browser takes away in the middle of a picture, most of all while it gets ready, threw at the next one, and a page gave it up for good. It
  costs that picture now, and the drawing goes on once the card is back.

## [0.70.0] - 2027-01-02

### Added
- `fried-panel`: the time of day. `hour: { get, set }`, one number from 0 to 24 (what `fried-light`'s `dayAt` takes), is a slider with the
  day's colours along it and dawn, noon, dusk and night to press. A game that hands over none has none.
- `fried-panel`: a slider with `look: true` is one to look at the scene with. While it is in the hand the panel fades, all of it but
  that slider, and comes back when it is let go; a tap or a key shows the scene for a moment. The hour is one.
- `fried-panel`: `stops` (values with a word to press) and `tint` (colours along the line) for any slider, and `smooth`, the game's one
  setting for how things move, from 8-bit to smooth. It is a slider with a game that hands one over, and nothing without.
- `fried-peek`: that fading for a menu of the game's own, HTML or canvas: `createPeek(menu).watch(slider, row)`.
- `fried-day`: the hour in words (`partOfDay`), on a clock (`clockOf`), as a colour (`dayColor`) and as a slider (`dayControl`); and
  `createDay`: the hour that is drawn jumps to the one that is chosen, or glides there, by that same setting.
- `examples/panel/`: the road has a day from dawn to night, and a player's menu to choose it in.

## [0.69.0] - 2027-01-02

### Added
- `fried-loop`: hit stop and slow motion. `loop.impact(IMPACTS.heavy)` where the bat meets the ball: the game's time stands still for a
  moment, goes on slowly and comes back, in steps or smoothly. The updates are the same ones, only later, and the same at any number of
  pictures a second. A stronger blow takes over a running one, a weaker one cuts nothing short, and where less motion is asked for nothing stands still.
- `fried-loop`: `loop.now`, the game's time for sparks, flames and colours, and `loop.pace`, how fast it goes just now, for a sound to bend by.
- `fried-loop`: types, `addons/fried-loop.d.ts`.
- `examples/impact/`: a light, a heavy and a perfect blow to feel, with and without.

### Changed
- `fried-panel`: "what it costs" leaves blows out while it times, or pictures that stand still would look cheap.

A loop that nobody calls `impact` on does what it did, to the last digit.

## [0.68.0] - 2027-01-02

### Added
- `fried-foley`: sounds by plain numbers, for things that hit. `foley.hit({ weight, speed, wet, perfect, wait })`: a short hush, a thud that is deeper and longer by weight,
  a wet slap on it, and a ring for a blow that is just right. `swing({ weight, speed, wait })` is loudest at the moment it passes. Each layer alone too, and `foley.time` for slow motion.
  `splash({ size, speed })`, with drops after it; `roll()`, which lasts as long as a thing rolls or slides, by speed, weight and ground (`GROUNDS`); `combo({ step })`, one note up a scale for each
  step, in tune, and down again with `lost`.
- `fried-sound`: `set({ dull })` takes the top off everything at once, as under water.
- `fried-sound`: `play(name, { from })` leaves so many seconds of its beginning out, softly, and `over` takes a share too (0..1).
- `fried-sound`: `hush({ wait, long, deep, back })`, all goes quiet for a moment but what is played with `over: true`, which gets the room the others left.
- `examples/foley/`: a light, a heavy and a perfect hit at one press each, each layer alone, and what comes after: splash, roll, combo, under water.

Without them every sound is what it was, to the last sample.

## [0.67.0] - 2027-01-02

### Added
- `fried-sound`: `soundWind(sound, rules)`, the wind past something that flies or falls. `update({ speed }, seconds)` every frame: faster is louder and
  fuller, and hardly higher. It swells, beats a little, starts and ends softly, and doesn't come round again. `WIND` has its settings: how loud, at what speed, how deep. It starts deep; `tone: 1` is lighter.
- `fried-sound`: `drift` for a part with `flutter`: seconds from one level to the next, eased. A loop can swell like a gust; without it the
  levels change in steps, every six frames, as they did.
- `examples/wind/`: a page to hear it, with a slider for the speed, a whole flight, and a wind whose pitch climbs beside it.

Without them every sound is what it was, to the last sample.

## [0.66.0] - 2026-12-29

### Added
- `fried-far`: a plainer copy of a mesh that has a `stamp` gets one of its own, so `fried-card` doesn't look at its corners in every picture.
- `fried-card`: a scene of `fried-mesh`'s drawn in characters by the graphics card (WebGL2), for desktops. `createCardRenderer({
  canvas })` gives null where there is none; `render(scene, { look, backing, rules, small, behind, layer, over, blur, ask })` draws
  what `fried-mesh` and `fried-grid` draw, in all four looks, with small characters far off, lamps, a sky, models on a layer of
  their own, characters hidden by depth and speed blur on one canvas. `rules` says in numbers what a `pick` would, and a game's own
  `pick` and `sky` may be written in the card's language, with pictures of its own as plain data. `last` and `hides` tell what lies where, a picture or two later.
- `fried-mesh`: `before`, the `depth` of another picture: only what is nearer is drawn, the rest left empty, for models on a layer.
  `hideBehind(grid, at, depth)` empties the characters that something stands before.
- `fried-grid`: `drawGlyph` and `inkBand`, how it draws a glyph and which of its eight brightnesses an ink takes.
- `fried-look`: a look says its `ink`.

Without them everything is drawn as it was.

## [0.65.0] - 2026-12-29

### Added
- `fried-light`: depth for a picture seen from above. `paint(grid, { hour, lamps, strength })` lights a picture that was painted flat,
  from how high each thing stands: a sun for the whole map, a lit side and a dark side, shadows that lengthen toward dusk, a little
  darkness where a wall or a tree meets the ground, and lamps by night. Characters and the colours behind them are lit together.
- `fried-light`: `stands(i, foot, deep, upright)`, for things drawn from the front: the shadow starts where the thing stands, and a lamp
  lights the wall before it and its side of a roof taller than it is.
- `fried-light`: `dayAt(hour)`, `daylight()` and its field `day`, `lightAt(x, y)`; `movers` (shadows for who walks about), `inset` (a view
  over a larger lit map), `haze`.
- `fried-light`: `slide(dx, dy)`, for a view that goes over a map without an edge: what was worked out goes with it, and only the new
  edge is worked out. `view` in `daylight` and `relight`: only the part that is seen.
- `examples/depth`: a village with a switch between flat and deep, the hour and the strength on sliders.
- `addons/fried-light.d.ts`: types for all of `fried-light`.

Without them everything is lit and drawn as it was.

## [0.64.0] - 2026-12-29

### Added
- `fried-elements`: `warm(x, y, { even: true })`: by distance alone, whatever `ragged` says, so that how strong it is says how soon it lights.
- `fried-backing`: two settings for the look without colours. `whole`: no rim where two shades of a `"far"` or an `"area"` sheet meet.
  `full`: denser characters for large things. Left out, every look is what it was.

### Fixed
- `fried-elements`: `calm` was true while ground was still warm, so a page that rests on it kept the warmth for ever. It turns true
  once the ground has cooled: up to 4 seconds later than before when a fire has gone out.

## [0.63.0] - 2026-12-29

### Added
- `fried-body`: `place(body, x, y, angle)`, for what is somewhere else now without having flown there: a held thing moved while the game
  made no steps threw everything beside it away.
- `fried-body`: `meetAll(each, may)`: `may(a, b)` says whether two count, a stone over a cloth.
- `fried-body`: `foot(body, alpha)`, for drawing: how high its foot is, held on what it landed on until it is flattest. Drawn where it is, the
  pancake hung in the air.
- `fried-body`: `body.flattest`, in the one step it is flattest after a blow how wide it is, 0 in every other.

Every earlier call gives the same results.

## [0.62.0] - 2026-12-29

### Added
- `fried-panel`: one panel for testing any game, over it and in its own colours. fried's tools: speed of time and one step, the
  colours switch, how fine the characters are, pictures a second, what a picture costs, whether it runs smoothly, the last try once
  more, copy and paste of the settings with the game's saved state. The game hands over its own switches, choices, sliders,
  numbers, buttons and figures. What is changed from it is a try: the player's own is kept, and put back or replaced by a button,
  and nothing else shuts the panel while a try runs.
  Shut, it is nothing on the page; left out of a build, nothing in the file.
- `fried-loop`: `loop.speed` (1), how fast the loop's time goes: 0 stands still, 0.25 is slow, 4 is fast, by fewer or more of the
  same updates. `loop.once(n)`: so many updates at the next frame, also while it stands still.
- `examples/panel/`: a road to test with it.

A loop nobody touches does what it did.

A note for who comes from before 0.53.0: since then a slow press (over 450 ms) counts as a tap in `fried-pointer`. A page that wants
slow presses left alone, as before, has to set `holdMs`.

## [0.61.0] - 2026-12-28

### Added
- `fried-elements`: `warm(x, y, { radius, power, size, stop })`, something hot that lights what stands near it, the nearest first, up to
  a wall, a firebreak or a field of the page's own; and its field `hot`, how near each character is to catching, to read and to write.
- `fried-elements`: two fields that stop only one of the two: `firebreak` the flames, `dam` the water.
- `fried-elements`, `fried-fluid`: `wipe`, a rag: takes water away along a stroke.
- `fried-fire`: `setWind(cells)`, a wind of its own for each place, so two fires can lean two ways.
- `fried-backing`: five settings for the look without colours, for a game that finds it pale: `away`, `stars`, `bright`, `vivid` and
  `pen`. Left out, every look is what it was.

### Fixed
- `fried-elements`: `calm` stayed true when a page wrote `burn` or `wet` into a ground at rest (or painted them), so one that waits
  for it never moved again.
- `fried-grid`: the round corners `╭╮╰╯` sat a pixel off the lines beside them, at some sizes with a gap below. They are drawn as
  shapes now, like the lines (since 0.33.0). A box with round corners looks a little different: its corners are rounder.

## [0.60.0] - 2026-12-28

### Added
- `fried-body`: things with weight, for any game. `createBodies()`, `add({ mass, bounce, grip, ... })`, `step()`: they fall, bounce by
  what they land on, roll or slide, stick, squash, are slowed, lifted and bent by the air, by gravity and air that change by place;
  `hit` by a bat with a weight and a sweet spot, `split` and `join`, `crosses` and `strike` for things in the way. Seen from above
  (`view: "top"`) they are pushed, braked and held by their tyres. Every property is a plain number that can change at any step.
- `fried-body`, what hits: `HITTERS`, a bat, a hammer, a boot, a cannonball and a car in real weights and speeds, to copy and change;
  `hit(..., out)` says what became of the bat; `meet(a, b)` and `meetAll(each)` for bodies that knock into each other, from the side and from above.
  `dent` squashes one by hand, `weigh` changes weight and size together.

Nothing else changed.

## [0.58.0] - 2026-12-28

### Added
- `fried-backing`: one switch for background colours, for every game: `createBacking({ own, on, flat })`, and `apply(grid)` between
  the scene and the words. `own` says whether the art has colours behind its characters; that look is left as it is, and the other
  is worked out from the finished picture. `apply` takes `keep`, `at`, `as` (`"plain"`, `"scene"`, `"thing"`, `"area"`, `"far"`: how it is read), `over` and `to`; `cell`,
  `seen` and `behind` do one cell or one colour, for what a game draws itself.
- `fried-mesh`, `fried-march`: `backing`, that setting: while it is on, each surface's own colour lies behind its characters. A
  `pick` may answer with a `bg`.
- `fried-look`: `pixelsToCells` takes `backing` and gives a `bg`, which `paintCells` paints.
- `fried-far`: `veil` takes `backing`, and fades those colours too.

Without them everything is drawn as it was.

(There is no 0.57.0 and no 0.59.0: the engine sounds, see 0.80.0, had those for a while.)

## [0.56.0] - 2026-12-28

### Added
- `fried-grid`: `sprites` take an `edge`, the colour of a line round the glyph (and `thick`), for big words over a busy picture.
- `fried-grid-ui`: `scroll(..., { flick: true })`. A list let go of in full swing runs on and slows down; a finger stops it.
  `ui.moving` says whether one still does.
- `fried-grid-ui`: `button` takes `h`, how many rows high it is, and `box`, a border round it.

Without them everything is drawn and answers as it did.

## [0.55.0] - 2026-12-28

### Added
- `fried-look`: a look of your own, begun from one of the four: `createLook({ from: "colour", ground, ink, ui })`.
- `fried-fire`: sparks take `gravity`, and fall. `sprites(out, { x, y, w, h })` fills a list of yours, less the camera's place, and
  leaves nothing to be cleared away (100 sparks: 15 KB a picture, now under 0.1).

### Changed
- `fried-look`: a look there isn't (`"color"` for `"colour"`) still gives Scratchboard, and says so on the console once.
- `fried-fire`: so does a setting `emit` doesn't know, which still does nothing.

Every look and every spark is what it was.

## [0.54.0] - 2026-12-28

### Added
- `fried-sound`: `sound.ready(names?)` works sounds out before they're wanted, one take at a time in the page's idle moments, also
  before the first tap. A first `play` of a long sound took 3 to 15 ms on a cloud machine; made ready, under 0.4.
- `fried-sound`: `createSound({ latency })`, how much the device keeps in reserve. What a voice changes is set at least that far
  ahead.

Without them everything sounds as it did, and when it did.

## [0.53.0] - 2026-12-28

### Fixed
- `fried-pointer`: a press longer than 450 ms was neither a tap nor a drag, also where nobody had asked for holds: it was
  dropped without a word, and older or careful hands press that long. **An app with `onTap` or `onDrag` and neither `onHold` nor
  `holdMs` now gets those presses.** With either of them given, nothing changed.

### Added
- `fried-pointer`: `many: true`, a press for each finger, all at once. One thumb steers while the other taps. `press.id` says
  whose press it is.

## [0.52.0] - 2026-12-28

### Added
- `fried-shutter`: `alpha: true`, for a picture that is see-through in places (a sheet over another one). Its smear came out as
  solid bars: a post 4 pixels wide run over 60 kept all its strength and got 6.6 times its ink. Now it is spread, 7 in 100 a
  pixel and as much ink as there was, up to the edges. For a sheet that is hidden while it smears; the docs say when not to use
  it. Without `alpha` every smear is what it was.
- `fried-shutter`: a see-through picture without `alpha` or `ground` is told of once on the console.

## [0.51.0] - 2026-12-28

### Added
- `fried-grid`: `renderer.scroll(dx, dy)`. The whole picture has moved by whole characters: the next draw takes what only moved
  from where it was, and draws what came in or changed. The same to the last pixel as drawing it anew, and no more of it goes up
  to the canvas. What it saves hangs on how full the sheet is. One character of travel, 92 x 52 on a phone's 3 pixels to one:
  5.1 ms, now 1.2, with ink in 60 of 100 characters; 2.8, now 0.9, with 15; 0.6, now 0.4, with 3; with 1 the same as before.
- `fried-layer`: sheets that slide under a camera. `createLayer({ renderer, canvas, speed })`, and each picture `layer.at(x, y)`:
  slides the canvas by less than a character, by whole pixels of the screen, and says when a new sheet is due.

Without them every picture is what it was, and takes as long.

## [0.50.0] - 2026-12-28

(There is no 0.49.0: the engine sounds had it in their pull request, and came in as 0.80.0.)

### Added
- `fried-drivers`: drivers who decide for themselves, for a game with cars in it. `drivers.think(id, see, wish)`: the game tells one
  what there is to see, in numbers, and it answers what it wants: pull away, brake, cross, change lane, hoot. Eight traits each, a
  mood, and ears for a hoot. `createCrossing` gives a crossing to one at a time, so that nobody meets in the middle.
- `fried-minds`: what any such mind needs: traits and chances from a seed, and turns to think, often for those near and seldom for
  those far off.
- `examples/traffic/`: a town of 80, 180 or 300 of them from above, with a hoot button, a taxi that stops to load, and robots (the
  traffic lights) that can go out. `town.js` in it is the game's side: lanes, crossings, what each one sees. 0.027 ms a step for 300 cars.

## [0.48.2] - 2026-12-28

### Changed
- `fried-mesh`: with `only`, a triangle that covers none of the characters asked for, nor one beside them, is passed over.
  What is asked for comes out the same; `depth` and `ids` farther from it than that say nothing now.
- `fried-far`: `tiny` (1.5), what `small` is in `fried-fine`'s picture: a face under that much of a small character goes. One
  small character in 50 to 75 is another one with it; `tiny: 0.3` is as before.
- Together `fried-fine` costs a fifth to a quarter less than in 0.48.1, and a third less than in 0.48.0: at 86 x 80 with 1,000 m
  in view 3.1 ms, it was 3.9 and 4.6; with 4,000 m 4.1, it was 5.6 and 7.2.
- `examples/far-road/`: how far apart the pictures really came on this screen (the middle one, and the slowest 5 in 100) beside
  the time each took to work out, for small characters on and off. Driven by the time that went by, not in sixtieths.

## [0.48.1] - 2026-12-28

### Changed
- `fried-mesh`, `fried-far`: a picture leaves next to nothing behind to be cleared away. `examples/far-road` at 86 x 80
  characters threw away 5.2 MB a picture, now 0.13; at 126 x 140 9.1 and 0.17. In a minute's drive the engine stopped 1,051
  times to clear it, now 23. The pictures are the same, and take about a sixth less time to work out.
- `fried-mesh`: `pick` is handed one cell, filled in anew for each character, where each used to be a new object. A `pick`
  that keeps the cell itself (or its `light`) for later has to copy what it wants of it. It may write to any of its fields,
  or put a list of its own in `light`'s place, as before: every field is set again for the next character.
- `fried-march`, `fried-raster`: lengths by `Math.sqrt` where `Math.hypot` ran for every character: a marched picture takes an
  eighth less time, a `strokePoly` a sixth. The pictures are the same.

### Added
- `fried-look`: `look.cell(cell, out)`, `bare` for a cell as `pick` gets it, answering in an object of yours. `fried-march`:
  `pickLit(cell, out)`, the same.

## [0.48.0] - 2026-12-27

### Added
- `fried-fine`: smaller characters where a picture shows what is far off. `createFine({ per: 3, from: 100 })` splits each
  character that shows something at least 100 units away into 3 x 3 small ones; what is near stays as it is. On a phone's
  86 x 80 characters a road past 100 m gets 52 of them where it had 7, for 4 ms more on the machine all of this is measured on.
  On a screen without the pixels for it, it stays off.
- `fried-mesh`: `render` takes `part` (the grid is a part of a larger picture) and `only` (work out these characters).
- `fried-grid`: `draw(grid, { small })` and the glyph `SMALL`: per x per small characters in the place of one, with `pixels: true`.
- `fried-far`: `view(eye, { from, part })`, for the same.
- `examples/far-road/`: small characters on or off, how many characters the road past 100, 300 and 1,000 m gets, 4,000 m in
  view, and on a tall screen the horizon a quarter of the way down.

Without these options every picture is what it was, to the last pixel.

## [0.47.0] - 2026-12-27

### Added
- `fried-far`: a big `fried-mesh` scene seen a long way. `createFar(pieces)` and each picture `view(eye, { reach })`:
  what is in sight, each piece plainer the farther off it stands (small faces gone, floors in one piece), in steps
  with slack, so nothing flips to and fro. `keep: true` on a mesh: never smaller than a character (the edge of a
  road, lamps, a car's lights). `piece` and `of` for what moves, `veil` to fade the world's end. A street with
  4,000 m in view takes 3.4 ms to work out at 86 x 80 characters, where drawn whole it takes 7.8.
- `examples/far-road/`: a road to drive with 100 to 2,000 m in view, with it on or off, and what a picture costs
  on the screen it runs on.

Nothing else changed: no other file of fried knows of it.

## [0.46.2] - 2026-12-27

### Changed
- `fried-mesh`: a fine picture is worked out about a sixth faster (646 x 186 characters: 31.7 ms, now 26.7; 326 x 96:
  9.6, now 8.8), and comes out the same, character for character. No line is looked for inside a face, and a face no
  lamp shines on gets its brightness worked out once.

## [0.46.1] - 2026-12-27

### Changed
- `fried-grid`, with `pixels: true`: a picture where every character changes is drawn in about a third of the
  time (326 x 96 characters of 6 x 12 pixels, each in a colour of its own: 17.7 ms, now 5.7), to the same pixels.
  Only the pixels a glyph inks are worked out; the paper round them is laid a whole row of characters at once.
  It no longer keeps up to 4 MB of finished cells.
- `fried-mesh`: a picture takes about a third less time where there are many characters (326 x 96: 12.8 ms, now
  8.7), and comes out the same, character for character. What holds for a whole face is worked out once a face.

## [0.46.0] - 2026-12-27

### Added
- `fried-shutter`: speed blur for a finished picture. `createShutter({ canvas, from })` lays the picture's own
  smear over it, along the way it runs over the screen (`draw({ dx, dy, at, keep })`): sharp along the way
  ahead (`clear`, `full`, `middle`), words kept, thin strokes as strong as an eye sees them (`ground`, `bright`).
  Works over any canvas, dark or light, in CSS pixels. No character is picked anew, so nothing flickers.
  At rest or off, nothing is drawn.
- `examples/shutter/`: a street rushing past, with buttons for a short blur, none, a long one, and the speed.

## [0.45.0] - 2026-12-27

### Added
- `fried-sound`: sounds made in code, no files. `createSound()` plays short ones (`play`) and voices
  that last and can be changed every frame without a click (`voice`: tones, a wave drawn by hand, a loop of
  your own samples, noise, filters, a beat). However many sound, together they never clip. Silent until the first tap, off
  with `set({ on: false })`, asleep while the page is hidden.
- `fried-sound`: `createHearing(cols, rows)`, where things are heard from: quieter further off, quieter
  and duller behind a wall, round the corner of one the shortest way.
- `fried-sound`: `soundElements(sound, world)` lets a ground of `fried-elements` be heard: fire roars and
  crackles, water that puts it out hisses.
- `examples/elements/` has its sound, heard from the candle, and a button that turns it off.

Nothing else changed: no other file of fried knows of it, and an app that doesn't use it has no sound.

## [0.44.0] - 2026-12-27

### Fixed
- `fried-elements`: with many fires the light leapt about and most of them burnt in the dark. All
  that burned was made into six lamps at most, the biggest fires first, so fires beyond the sixth
  threw no light, and two of about the same size took a lamp from each other over and over. Now
  every fire has its own, and one that crosses the ground neither flares nor dips.
- `fried-elements`: fires on either side of a wall no longer share one lamp, on one side of it.
- `fried-elements`: many flames together no longer add up to plain white with the shadows gone.

### Added
- `fried-light`: `shareLight(lights, { most })` turns lamps that crowd together down to what one
  place can take, for a game with many of its own. Off unless called.
- `fried-elements`: the rules `bright` (the most light many flames throw on one place, 1.6) and
  `hold` (steps a flame's light stays the same between jumps, 3).

### Changed
- **A ground made with `fried-elements` looks a little different**: a flame's light flickers about
  three times a second and not ten (`hold: 1` for the old way), which has far fewer characters drawn
  again, and a small fire lights further and more faintly. `lamps` is now how many squares the
  ground is cut into (96, was 6) and `shadows` how many of those throw one (96, was 4).
- `fried-light`: `relight` sweeps no rays for a lamp with nothing standing in its reach, and
  works out a lamp's rim only when it's wanted. The light is the same to the last bit; `rays` is
  0 for such a lamp.

## [0.43.0] - 2026-12-27

### Added
- `fried-elements`: light, fire and water that act on each other. `createElements(cols, rows)`
  is a ground that remembers how wet each character is, what there is to burn, what burns and
  where a wall stands, and it runs `fried-fire`, `fried-fluid` and `fried-light` on it: fire
  spreads along what burns and throws light, water puts it out, walls stop fire, water and
  light, and what is wet doesn't burn until it's dry. Candles and torches are `addWick`. Every
  rule is a setting (`ELEMENT_RULES`).
- `fried-fluid`: `setWalls(cells)`, walls a character at a time, which the page draws itself.
  Water, waves and ink stop at them, however thin or slanted, and come through a gap.
- `fried-fire`: `createFire(...).setBed(cells)`, fuel in any cell and not only along rows, for
  a ground that burns.
- `examples/elements/`: one candle, one spill, one flame, to play with on a phone.

With neither of the two new calls made, water and fire are what they were, to the last bit.

## [0.42.0] - 2026-12-27

### Fixed
- `npm run build` stopped on type errors in `fried-gilt` and `fried-ornate` (since 0.39.0) and
  one in `fried-pointer`. Nothing draws or behaves differently.

## [0.41.0] - 2026-12-27

### Fixed
- `css()`: on an element with two classes, the one written later wins, always. A class used to
  be shared with whichever file had used the same words first and stood in the sheet where that
  file had put it, so a `danger: "color: red"` lost to the `btn` above it as soon as any file
  read earlier had a `"color: red"` of its own. Every block now has classes of its own; the same
  block again still gives the same ones and adds nothing.

### Changed
- **Looks can change when an app takes this version**, where two classes on one element set the
  same thing and the wrong one was winning, or the right one was by luck. Put the one that
  should win lower in its block.
- `css()`: two names with the same words are two classes, so there are some more rules (Pivot:
  2,516 for 2,108). `onCss` hears of each.
- `css()`: the word of warning about a stylesheet that keeps growing comes at 1,000 different
  blocks instead of 3,000 rules, which a large app can have without anything being wrong.

## [0.40.0] - 2026-12-27

### Added
- `fried-gilt`: two frames small enough for a word. `tag`, a thin plate for a status, a kind or
  a count, and `seal`, rounded like a signet ring's face, for a person's initials. They take no
  room of their own (`giltRules` gives them no border width), so a word that gets one keeps its
  place in its line, and with nothing to draw on it is the words alone. `createGilt` hands CSS
  `--frame-tag` and `--frame-seal` beside the others.

## [0.39.0] - 2026-12-27

### Added
- `fried-gilt`: fried's own look for a UI, the screen of an old role-playing game carved in
  characters. Frames in four weights (and one lit, one filled), a plate for the one thing to
  press, bars that fill with liquid between carved rails, chevrons and crosses cut like
  stones, a name in raised letters, and a wall of mirrored knotwork for behind it all.
  `createGilt(colours)` draws each once onto a small picture and hands CSS the lot;
  `giltRules()` are the rules that use them.
- `fried-grid`: `squareGrid(side, cell, ratio)`, the columns, rows and size for a picture that
  has to be square or round.
- `fried-ornate`: `shade` takes `cols` and `rows`, to fill a grid that is already there, and
  `open`, for a sheet whose metal goes on past its edge.

### Fixed
- Round pictures were a little oval on screens with a density of 2.6 or 3: `resize` rounds a
  cell's width and its height down each by itself. `squareGrid` gives a size where neither
  needs it. `resize` itself does what it did.

## [0.38.0] - 2026-12-26

### Added
- `fried-ornate`: worked metal, in characters, for the frames of an old game's screen. Bars,
  rings, scrolls, studs, stones and bevelled plates are laid on a sheet of height and lit from
  one side, so a frame is worked out for the box it is in and nothing in it stretches.
- `onCss(fn)`: hears of every class `css()` has made and will make, with its declarations, so
  one place can dress a whole app (every box with an edge) and no component has to say so.
- `fried-grid`: `createGridRenderer` takes `fill`, how large a glyph is in its cell, for
  pictures of very small cells.

## [0.37.0] - 2026-12-26

### Added
- `fried-terrain`: ground with height, in characters. It draws only the ground that is
  known (round a path somebody walked, under what a game has uncovered) and leaves the rest
  dark: height lines, slopes shaded by the light, colour by height. Seen from straight above
  or tilted down to the hills, turned any way, with a solid edge where the known ground
  ends. `drape` lays a path over it, and says where a hill hides it.
- `fried-pointer`: `onPinch` is told how far the two fingers turned, after the event.

## [0.36.0] - 2026-12-26

### Added
- `fried-fluid`: gravity. `gravityX` and `gravityY` say which way is downhill and how
  steeply, and can change at every step (a phone's tilt). With open or joined edges the
  water is a river, in at the high side and out at the low one; between walls it is a
  tank, that piles up at the low side, sloshes and settles, with none lost. Wakes,
  eddies and slack water come of the flow itself: nothing about it is drawn in.
- `fried-fluid`: `bed`, how much the ground holds the water back, so a river keeps to a
  speed. It's uneven, so some of it runs fast beside some that is slow.

### Fixed
- `fried-fluid`: a float that has stopped, or come up against something, stops pushing
  the water beside it. It used to go on with the push it had when it was last drawn, so
  the water round a wedged float never came to rest.

Without gravity, a bed or a float, water does exactly what it did.

## [0.35.1] - 2026-12-26

### Fixed
- `fried-grid`: every renderer without `pixels: true` kept a sheet of glyphs of
  2048 x 2048 pixels, 16 MB, however small its grid. The sheet now starts at about a
  quarter of a megabyte and grows with what is drawn, so eleven small grids keep
  4.8 MB of sheets where they kept 171. The most it may hold is four times the grid's
  own picture, or 4 MB if that is more, and never more than before. What is drawn is
  the same, pixel for pixel.
- `fried-grid`: a sheet, or a picture kept through a change of size, gives its memory
  back as soon as it is done with (`destroy`, `resize`, `setFont`, a font arriving),
  without waiting for the browser to tidy up.

## [0.35.0] - 2026-12-26

### Added
- `fried-fluid`: water that runs by itself. `current` gives the sea a slow, wandering
  stream that parts round its rocks and leaves wakes; `foam` whitens it where it
  breaks; flecks ride it. `idle` says when nothing else stirs it.
- `fried-fluid`: rocks to play with: `holdRock`, `letGo`, `addRock`, `removeRock`, and
  `float: true` for one that drifts, bobs and is shoved by waves. Rocks knock into
  each other and the walls.
- `fried-fluid`: `splash` takes `wide` and `deep`, for the ring it sends out.

### Changed
- `fried-fluid`: a wave's crest is lit all the way round and its trough is darker, and
  rocks are rough, better lit and cast a shadow. `rockAt` finds the nearest rock, and
  `moveRock` pushes the water all along the way it came. A step takes a little less time.

## [0.34.0] - 2026-12-26

### Added
- `fried-fire`: `createFlame`, a flame off a round core whose way up can be any
  angle and can change while it burns. Nothing is rotated: the heat itself moves
  the new way, so the flame bends round and trails. Drawn in the same glyphs, in
  the same steps as `createFire`.
- `fried-fire`: `createSparks().set({ up, aspect })`, so sparks, embers and
  smoke rise the way the flame burns. Left alone, they rise as before.

## [0.33.1] - 2026-12-25

### Changed
- `fried-fire`: `wind` goes up to 2 columns a row either way (it stopped at 1, about
  27 degrees), so a fire can lean about 45 degrees, as a phone turned in the hand
  needs. Nothing changes for a wind between -1 and 1.

## [0.33.0] - 2026-12-25

Every part of fried gone over by someone using it for the first time: what
was slow, silent, or needed the source to understand.

### Changed
- Two differences to see on an existing screen: `fried-grid` draws borders
  and blocks as shapes that join, and a glyph too wide for its cell is shrunk
  to fit (a zero-width character takes no cell).
- `fried-grid-ui.js` imports `fried-grid.js` now: copy both.
- `fried-serve` counts a posted body in bytes, up to 6,000,000 (it was
  2,000,000 characters).
- `fried.js` is larger, 9.6 KB minified and gzipped, from 4.7. Most of the growth is messages.

### Added
- `fried.js`: a mistake is said once in the console, with what to write
  instead: `className`, `onChange`, directives, a style object, children as a
  prop, state made inside a view. An error names the view or island it came
  from. A clickable `div` answers Enter, Space and Tab.
- `fried-grid-ui`: `ui.attach(canvas, changed)` gives a canvas interface a
  phone's keyboard, paste, the Tab key and a screen reader. The epub reader
  uses it.
- `fried-grid`: `cellsOf`. `fried-pointer`: `onPinch`. `fried-light`:
  `lightOf`, `tint`. `fried-march`: a `look` option. `fried-db`: `saved()`,
  `onError` with the item.
- `fried-brain`: `need`, and search that takes a whole question.
- `fried-tools`: a tool's `asText` sends words over MCP as they are.
- The Forge: a header or footer that stays the same on the pages that share it, copying a block, page addresses,
  descriptions, a 404 page, the site's name, icon and shared picture, photos
  as files, and a warning for colours that can't be read.
- Patcher: `moveChild`, `setConst`, `addImport`, `addRoute`, `removeRoute`,
  `removeTool`.
- `docs/starters.md`: three whole programs to start from.

### Fixed
- `fried.js`: refs run after the whole draw; an island lets go when it is
  removed, and one that throws leaves only its own place empty; a row that
  moves keeps its focus and caret; `select multiple`.
- `fried-db`: two tabs keep each other's fields; one bad item no longer takes
  the rest with it; `init()` can be tried again.
- `fried-serve`: the names every object has (`constructor`) are no longer
  tokens; the server's own `host` is let in; a folder served at "/" no longer
  hides routes; a reader that stalls is dropped.
- `fried-score`: ids never repeat. `fried-proc`: `kill()` ends a program that
  ignores it, after ten seconds.
- `fried-grid`: the picture survives a wiped canvas, a late font and a new
  size. `fried-pointer`: a palm, a lost release, the click after a tap.
- `fried-light`: no light through diagonal walls. `fried-march`: floors reach
  the horizon. `fried-mesh`: triangles that pass the eye are drawn.
- The epub reader: real books as they are made, verse set as verse, places
  and notes that hold.
- The Forge: a site works from a folder, and an import can't do harm.
- The Forge and the brain: saving a file works in a hosted preview too.
- Patcher: an edit lands where it was meant and keeps comments and layout.
  `fried-sync` stops at a copy that was changed. `create-fried-app.sh` never
  writes over an app.

### Faster
- Drawing a character screen takes about half the time; fire steps 8 times,
  a mesh is checked 7 times, and marching runs twice as fast.
- 10,000 rows in Chromium: swapping, reversing and replacing are 12 to 20%
  quicker than 0.26.0.
- The brain searches 3,000 entries in 18 ms (62), imports 5,000 in 11 (186).
- A 292 MB score file opens in 10 ms (899); long lines from a program are
  read about 100 times faster.
- The epub reader opens a book in about half the time.

## [0.32.0] - 2026-12-25

### Added
- `addons/fried-brain.js`: a work log across projects that an AI session
  reads back instead of re-reading a codebase. Projects (slug, name,
  aliases, folder path suffixes) and entries of five kinds (session,
  handoff, task, decision, note) in fried-db collections; `search` by
  keywords (stemmed, joined words by their parts, quoted phrases, titles
  over tags over bodies, a partial fallback); `context` for the briefing
  a session reads first (latest handoff, open tasks, decisions, work
  since), never longer than `maxChars`, saying what it left out;
  `overview`, `changesSince`, `merge`, `toJSONL`, `onWrite` (each write as
  one record, for an append-only log), `readBrainLog`, and `brainTools`
  for fried-tools.
- `examples/brain/`: a phone-first page for the brain (briefing at three
  sizes, log, find, add, export and import), a JSONL file store that more
  than one process can share, a localhost server (page, log and tools
  behind a token) and an MCP server over stdio for Claude Code.
  `build.mjs` makes the page one HTML file.

### Fixed
In the brain above, before its first release:
- Nothing written is lost: a line cut short no longer swallows the next one,
  processes that share the file take turns (a lock file), compacting keeps
  what others wrote and moves lines it can't read beside the file, and an
  import takes everything or nothing.
- The page says "Saved" only when the server has it, keeps what was typed
  when it hasn't, sends only changed fields, and says so when someone changed
  the same one meanwhile.
- `changesSince` gives imported records and writes from other processes.
- Long folder names no longer end up as one project; slugs keep letters of
  every script; accents don't matter in a search; `projectFor` finds a folder
  name anywhere in the path.
- `context` never goes over `maxChars`, counts what is there, and names a
  section it had no room for.
- `HOST=0.0.0.0` works from a phone (this computer's own addresses only); a
  wrong or missing key asks for the right one; the samples stay deleted.

## [0.31.0] - 2026-12-25

### Added
- `addons/fried-forge.js` (new): the Forge, a site builder whose output is
  an ordinary website (HTML and CSS, nothing of fried in it). A site is
  plain data: pages, each a list of sections; a section is a type with
  settings (`text`, `textarea`, `url`, `image`, `colour`, `checkbox`,
  `select`, `range`, `number`), cleaned whenever they are read (a bad
  colour, a `javascript:` link or a number out of range takes the
  default), and blocks where its type takes them. `defineSection`,
  `createForge({ sections, snippets, themeSettings, css })`, and on the
  forge: making sections, pages and sites, `loadSite`, edits that return
  new objects (add, remove, move, copy, hide, set a setting; the same for
  blocks; pages and the theme), `check`, `renderSection`, `renderPage`
  (a whole document; `preview` marks sections for an editor), `exportSite`
  (`index.html`, `<slug>/index.html`, `forge/site.json`), `diffSites`,
  `describeChanges` and `publish(site, published, { commit })`, which
  checks, refuses no change and hands the files to a commit function.
  `html` (a tagged template that escapes every value), `raw`, `esc`,
  `safeUrl`, `safeImage`, `safeColour`, `slugify`, `cleanSetting`,
  `cleanSettings`. A `header` setting is a heading between groups of
  settings with no value; any setting may carry `info` (help) and a
  section `description`; the preview names each section and block with
  `data-forge-name`. `memoryCommit` (pretend commits, kept in memory) and
  `gitHubCommit` (one commit through GitHub's REST API, for a server that
  holds the token).
- `examples/forge-editor/`: the Forge's editor, drawn in fried's character
  look, with a made-up miniatures shop (nine section types). The site's
  preview sits beside the settings on a computer and above them on a
  phone (where it stays at the top while the settings scroll), changes as
  you type, and a tap on a section in it opens its settings and frames it
  with its name. Sections are added where you are, moved in a Move mode,
  copied, hidden and removed, with Undo and Redo. Save draft keeps the draft in the browser; Publish shows what
  changed and asks before it commits; here the commit only pretends.
  `build.mjs` makes it one HTML file.
- Fixed before release, after a review of the Forge. Publishing: `publish`
  passes a `base` and `gitHubCommit` / `memoryCommit` refuse (reason
  `"stale"`) when someone else published in between, instead of undoing
  it; hidden sections are no longer in the public `forge/site.json`, and
  `openPublished` puts them back for the one who hid them; what is edited
  while a publish runs isn't called live. Cleaning: no second home page
  from an emptied or non-Latin address; `www.` and e-mail addresses get
  `https://` and `mailto:`; `check` and `checkLink` warn about links to
  pages that don't exist; a range stops at its last step below `max`; a
  theme picture keeps the `;` of a `data:` address. Editor: drafts and
  photos are kept in IndexedDB and called saved only when they are; the
  published site opens before the demo; phone photos are made smaller
  instead of refused; the preview isn't rewritten at every letter; each
  tap is its own Undo step and Start over clears Redo; notes show at the
  bottom of the screen, and every button is at least 40 px.

## [0.30.0] - 2026-12-25

A review of all of fried: every bug below was made to happen first, and has
a test.

### Added
- `fried-grid-ui.js`: `ui.nearest(x, y)` sends a finger's tap to the button
  it just missed, and `ui.scroll(..., { drag: true })` lets a finger pull a
  list.
- `fried-db.js`: `createDatabase(name, collections, { onError })` hears of a
  write the browser refused.
- `fried-grid.js`: `renderer.destroy()`. `fried-pointer.js`:
  `press.pointerType`.
- `HOST=0.0.0.0 npm start` opens the tester to your phone. Without it the
  server now answers this computer only.
- The tester's Showcase tab, whose code was there and never shown.

### Fixed
- `fried.js`: children that mix keyed and unkeyed ones come out in the right
  order (about one shuffle in six did not); a `key` of `0` or `""` counts; a
  field keeps its text and focus when a message appears above it; a handler
  taken off and put back runs once, not twice; a `select` shows its `value`
  and a range takes it whatever order its attributes come in; everything
  inside an `svg` is SVG; nested arrays, `true` and a bare string are fine
  as children.
- `fried-pointer.js`: a second finger no longer ends or pulls the first
  one's drag, and a finger may wobble 12 px and still tap.
- `fried-loop.js`: stopping inside a frame stops, and starting twice runs
  one loop.
- `fried-grid.js`, `fried-raster.js`, `fried-look.js`, `fried-cycle.js`:
  see-through cells stay see-through when shaded, shapes that touch no
  longer overlap by a cell, and a palette too short for its ranges is
  refused.
- `fried-db.js`: writes made before the database is open are kept, items
  come back in the order they were added, and a second set of collections
  opens.
- `fried-virtual.js`: a list that gets shorter or changes size shows its
  rows.
- `fried-march.js`, `fried-mesh.js`, `fried-epub.js`, `fried-tape.js`,
  `fried-fire.js`: scenes with no backdrop, black things, damaged STL files,
  books in older encodings or locked with DRM, and a fire resized while it
  burns.
- `addons/server/`: letters with accents that arrive in two pieces are kept
  whole, a score is saved when the program stops, and a program that has
  gone is not waited for.
- `tooling/patcher.js`, `tooling/fried-sync.mjs`, `addons/shopify/`: patches
  keep comments and commas, `--dry-run` writes nothing, and the Shopify
  injector leaves scripts, schemas and comments alone.
- `create-fried-app.sh`: a file that can't be fetched stops it with a
  message, and the app it makes starts.
- The tester fits a 280 px phone, everything a finger presses is 44 px tall,
  and its own browser tests pass (four tested what `ui()` returned before
  0.2).
- `examples/epub-reader/`: turning the phone keeps your place, a phone on
  its side has room for the page, a full shelf scrolls, one trackpad swipe
  turns one page, and a book of pictures is refused instead of freezing. Its
  server gives out only the reader's own files and writes notes only for the
  reader's own page.
- `examples/palette-picture/` fits tall pictures, `examples/sprite-scaling/`
  keeps still when the device asks for less motion, and tapping a turning
  model in `examples/mesh-viewer/` stops it where it is.

## [0.29.0] - 2026-12-25

### Added
- `addons/fried-grid.js`: `spriteView({ x, y, w, h, grow, min, max,
  snap }, cols, rows)`: sprites given in units of their own (a game's
  base cells) and a window on them that the whole grid shows. `place`
  puts a sprite on the cell under it now and sizes its glyph with the
  zoom (`grow` 1 as much as the view, 0 one cell, `min` and `max` hold
  it); `back` turns a point in cells into the view's units, for a tap;
  `snap` puts sprites on whole steps of a cell, for 8-bit motion.
  `renderer.sprites(list, view)` takes the same object and does it
  itself, skipping sprites wholly off the grid, and `sprites()` now
  returns how many it drew.
- `examples/sprite-scaling/`: a phone-first pond at dusk, in Colour on
  paper, with fireflies, a frog, a dragonfly and a lantern as sprites in
  the pond's units: zoom in on any spot, make the cells finer or coarser,
  choose how the glyphs grow, 8-bit steps or smooth.

### Fixed
- `renderer.sprites`: a sprite with `scale: 0` isn't drawn. It popped back
  to full size on the last frame of shrinking away.

## [0.28.1] - 2026-12-25

### Changed
- `fried.js`: `ui()` lowers a tag only when it holds a capital (or a
  character past ASCII). Lowering every tag made a new string for every
  element on every render; it was most of what `ui()` itself left for the
  garbage collector, and Node v26 collects young garbage about twice as
  often as v24. Same result as before for every tag.

### Added
- `tooling/baseline.mjs` (`npm run baseline`): runs `stress.js` and
  `benchmark.js` four times each (`--runs N`) and prints the medians as
  the tables `evolution/baseline.md` holds, ready to paste, for when the
  machine or the Node version changes. It writes nothing.

## [0.28.0] - 2026-12-22

### Added
- `addons/fried-preload.js`: `preload(loaders, { concurrency, retries,
  onProgress })` loads every part of an app that loads on first use, a few
  at a time, with a reactive `progress` count (`loaded`, `failed`, `total`)
  to draw as a loading screen, and `done` once every part has loaded or
  failed. A part that fails is tried again, then counted and skipped, so one
  missing part never stops the app. `preloadFraction(progress)` gives 0 to 1
  for a bar. Types in `types/fried-preload.d.ts`. An error thrown by
  `onProgress` is logged, not counted as a part that failed.
- `addons/fried-fire.js`: a living fire drawn in stepped cells (`createFire`),
  with sparks, embers and smoke (`createSparks`), fuel for a
  fire that floats (`floatingSources`), and `createUpright`, which follows a
  phone's motion sensors so the fire always burns up. Types beside it in
  `addons/fried-fire.d.ts`.

## [0.27.0] - 2026-12-22

### Added
- Scoped roots in `fried.js`: `createRoot(fn, el)` draws into an element
  and redraws only when a `state` it read is set; `island(key, fn, props,
  tag)` puts such a root inside a parent's tree, which leaves its children
  alone (`own: true`); `effect(fn)` runs side effects on the states it
  reads, with cleanup. `mount()` is unchanged and still redraws on every
  state change and action.
- `addons/fried-router.js`: real addresses with `routeByPath({ base })`
  (back and forward, in-app link clicks taken over), `href(path)`,
  `linkRoute(...)`, and `navigate(path, { replace, keepScroll })`.
- TypeScript types in `types/`: `types/fried.d.ts` and
  `types/fried-router.d.ts`. `tests/types.test.js` checks they declare
  exactly what each module exports and that a small TypeScript app
  compiles against them.
- The test DOM in `tests/helpers/mini-dom.js` is now meant for apps on
  fried too: style sheets for `css()`, `installMiniWindow(url)` (an address
  and history for fried-router) and `findAll(node, test)`, with types in
  `types/mini-dom.d.ts`. Focus moves with `focus` and `blur` events, as in
  a browser, and a focused element taken off the page loses focus.

- `css()`: a key like `"bar@(min-width: 640px)"` changes a class at a
  width (any media query in the brackets), as a utility framework's `sm:`
  prefix does. A plain `@media` body couldn't name the generated classes.

### Changed
- Fields: a focused field now takes a value the app changes (cleared on
  send, a suggestion put in), keeping the cursor before unchanged text
  after it. It is still held back while the app is behind the typing (its
  value a non-empty start of what is typed), and now also while a phone
  keyboard is mid-word. Before, a focused field ignored every change, so a
  composer could not clear itself after sending.

### Fixed
- Children: an unkeyed node that appears in front of a keyed one no longer
  takes the keyed node's place. It was matched by position and then
  removed again as an unused key, so a keyed button vanished when an
  unkeyed one was drawn before it (found by Pivot's composer).
- css(): a key like `"tab[aria-current=page]"` is a state of `tab`, the
  way `"tab:hover"` is. It used to make a class of its own that nothing
  used, so the "on" look of a pressed button or current tab was never
  drawn (found on Pivot's layout buttons).
- From the review of 25 Dec: a view or effect that keeps setting a state it
  reads stops after 100 passes with a message (it froze the page); one root
  that throws no longer stops the others drawing; a focused menu, slider or
  date field takes the app's value even when it is the start of the shown
  one. `types/fried.d.ts` no longer accepts `className` or a `style` object,
  which fried never drew.

## [0.26.0] - 2026-12-22

### Added
- `addons/fried-cycle.js`: a palette entry may be `null`, see-through: a
  cell showing it is left as the grid has it, so rain or a lighthouse
  beam can cycle over a scene, and one cycle can lie over another.
  `cycle.paint(picture, { x, y, ch })` marks a cell for every pixel of a
  picture. `readIndexedPng(bytes)` reads a palette (indexed) PNG, 1 to 8
  bits a pixel, into its palette (see-through entries from its
  transparency) and each pixel's entry. `ditherToPalette(picture,
  palette, { dither, spread, use })` turns any picture (pixels or a
  canvas's ImageData) into entries of a palette with ordered (Bayer)
  dithering, a fixed pattern that stays still while colours cycle.
- `examples/palette-picture/`: a phone-first harbour at dusk in the rain
  where only colours move (the sea, a lighthouse lamp and its sweeping
  beam, the rain), as solid pixels or as characters; open your own
  picture to cycle it. `build.mjs` makes it one HTML file.

## [0.25.0] - 2026-12-20

### Added
- `addons/fried-mesh.js` (new): 3D models made of triangles, drawn in
  character cells. `readStl` reads a binary or text STL (Z up in the
  file, as printers and slicers write it, becomes Y up here), `writeStl`
  writes one, `createMesh` makes one from a list of corners, and
  `meshInfo` gives its triangle count, box, size, volume, surface area and
  whether it is closed. `createMeshRenderer().render(grid, scene, opts)`
  draws models into a fried-grid: every triangle onto the characters
  whose middles it covers, the nearest kept, each face lit (facets, both
  sides), outlined where it stands in front of what is behind it and
  along folds sharper than `creases` degrees, in any fried-look `look`.
  It uses fried-march's camera, and keeps `depth` and `ids` as fried-march
  does. `orbitCamera` circles a model and keeps all of it in the picture;
  `stepAngle` turns it a step at a time, never smoothly.
- `examples/mesh-viewer/`: a phone-first page that shows a d20, a rook, a
  ring or your own STL, turned in 15 degree steps, in any look, with its
  size and volume; `build.mjs` makes it one HTML file.

## [0.24.0] - 2026-12-20

### Added
- `addons/fried-cycle.js`: colour cycling (palette cycling). `createCycle(cols,
  rows, { palette, glyphs?, ranges })`: cells marked with a palette entry
  take its colour, and ranges of the palette step `rate` times a second
  (forward, or `reverse`), in whole steps, never blended. A palette entry
  can carry a glyph so the shapes cycle with the colours. `apply(grid,
  time)` writes the colours (and glyphs) into a fried-grid grid and returns
  how many cells changed, so the renderer redraws only those.
  `setPalette` swaps the colours (another look) and keeps the ranges.
  `cycleRamp(stops, n, { back? })` makes a range's colours.
- `addons/fried-cycle.d.ts`: types for TypeScript consumers.
- `examples/colour-cycling/`: a waterfall, a pool, a fire and stars, all
  cycling, phone first; tap to switch between Scratchboard and Colour on
  paper.

## [0.23.0] - 2026-12-20

### Added
- `addons/fried-epub.js`: `readEpub(bytes)` -> `{ title, author, language,
  chapters: [{ id, href, title, kind, linear, paragraphs }] }` for EPUB 2
  and 3, with no dependencies (its own zip reader, the platform's
  `DecompressionStream`, a small tag reader, so it runs in Node);
  `firstStoryChapter`, `unzip`, `xhtmlBlocks`, `decodeEntities`, `joinPath`.
- `addons/fried-lexicon.js`: `createLexicon` (entries found by every one of
  their names, whole words, longest first; notes shown only from their
  place in the book), `scanMentions`, `findCandidates` (the names a book
  keeps using that have no entry), `wrapMarked` (paragraphs wrapped with
  their names still marked), `comparePos`.
- `addons/fried-grid-ui.js`: `marks(id, x, y, text, marks, opts)`: a line
  of text with tappable spans; returns the one tapped. `region(id, x, y, w,
  h, { taps: false })`: a region that leaves taps to what is inside it.
- `examples/epub-reader/`: an EPUB reader drawn in characters, phone first
  (a bookshelf, paged reading, tappable names with notes), with three
  public-domain books; `node examples/epub-reader/preview.mjs <dir>` makes
  a folder that can be served as it is.

- `examples/epub-reader/server.mjs`: a small Node server for the reader
  that writes notes for names with no note, with Claude Haiku 5.5, when
  `ANTHROPIC_API_KEY` is set (never sent to the page), from the sentences
  already read; a daily cap and a cache of every note written.

### Fixed
- `addons/fried-grid-ui.js`: `scroll` no longer takes the taps inside it,
  so rows and buttons drawn in a scrolling list get their clicks.
- `addons/fried-db.js`: two databases in one page each keep their own
  connection. One wrapper was shared, so every write went to whichever
  database was opened last, and failed where it had no such store.

## [0.22.0] - 2026-12-16

### Added
- `addons/fried-look.js`: a fourth look, `colour` ("Colour on paper"):
  an off-white paper ground (`#f4f0e6`) with each thing in its own colour,
  a little stronger than it is and darkened just enough to read on the
  paper; never left bare, and the darker a surface the denser its glyph.
  It is `lit`: `pixelsToCells` lights pixel art in it from the top left
  first, so the shadow side is darker and denser too.
- `shadePixels(pixels, { box? })`: that lighting on its own (0.6 to 1.22
  times each pixel's colour, by where it is in `box`, default the box
  round every filled pixel).
- `pixelsToCells` options `shade` (light it in any look, or not in a lit
  one) and `box` (light round the thing itself, not its props); `ramp` now
  defaults to `RAMPS.dense` in a lit look, `RAMPS.plain` otherwise.
- `RAMPS.dense`: ten glyphs, nothing to `@`.
- `LookInfo.lit` / `Look.lit`.

## [0.21.1] - 2026-12-14

### Fixed
- `benchmark.js` and `stress.js` drop `FRIED_FRICTION_LOG` for their own
  run. With it set (an Orchestra task sets it for every command), one
  benchmark run wrote about 600 "ok" lines into the task's friction log and
  its patcher timing read some 75% slow, a false gate failure. Each says
  so on its first line when it drops the variable.
- `tooling/fried-sync.mjs`: when every synced file is already the same but
  FriedJS is at a newer commit (one that changed only docs or tests),
  `fried.lock.json` now records that commit (and a new `syncedAt`) instead
  of keeping the old one: `already in sync; fried.lock.json now records
  commit <new> (was <old>)`, result `{ alreadyInSync: true, lockUpdated:
  true }`. No other file is written; `--dry-run` only names the move; a
  failing consumer test puts the old lock back unless `--force`. Outside a
  git checkout (no commit) nothing changes.

## [0.21.0] - 2026-12-13

### Added
- `addons/fried-look.js`: `pixelsToCells(pixels, { fine: true })`: each cell
  reads 2 x 4 pixels and takes its glyph from the shape its inked pixels make
  (`fineGlyph(mask)`), the ramp only for a solid cell; a cell of two clearly
  different tones inks the light part (the dark on paper), and a mostly inked
  cell round a small patch is `o`. For pixel art drawn without its ground,
  where the glyphs alone carry the outline. Without `fine` nothing changes.

## [0.20.0] - 2026-12-13

### Added
- `addons/fried-look.js` (and `fried-look.d.ts`): the look fried games are
  drawn in, taken from Spellcraft's "We Have Magic at Home". Three looks
  (`scratch` Scratchboard, the default; `phosphor`; `woodcut`) with
  `createLook(id)` (`bare`, `drawn`, `shine`, a `createGridUi` theme and CSS
  custom properties), the material `RAMPS`, the `FONTS`, `toneOf` and
  `amber`; and `pixelsToCells`, `paletteRows` and `paintCells`, to draw pixel
  art (a sprite, an icon) as glyphs in the look, on a cut-out of its ground.
- `addons/fried-db.js`: `.put(item)` on every collection: saves under the
  item's id, replacing the one with that id or adding the item when there is
  none (`.update` still does nothing for an id that is not there).
- `addons/fried-grid-ui.js`: `modal(id, x, y, w, h)` -> `{ outside, tap }`:
  for the rest of the frame only widgets inside it feel the pointer, taps
  and wheel turns outside it are taken and reported, `over()` is true
  everywhere. `mute()` stays.
- `addons/fried-raster.js`: `createSpace({ x, y, scale, angle, aspect })`:
  shapes in your own units, turned, with `toCell` and `toUnit`, `moved` and
  `turned` for a part that hangs from another.

### Changed
- `addons/fried-grid.js`: `createGridRenderer` with no `font` draws in the
  look's plain type (`'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu
  Sans Mono', monospace`) where it drew in `monospace`; it ends in
  `monospace`, so a machine with none of the others draws as before.

## [0.19.0] - 2026-11-29

### Added
- `addons/fried-raster.js`: `hull(points)`, the convex hull of points as a
  closed outline in order, for `fillPoly` and `strokePoly`. The solid swept
  between two outlines is the hull of both (a thing standing on a table seen
  from an eye looking down: its foot and its lifted top).

## [0.18.0] - 2026-11-29

### Added
- `addons/fried-march.js`: `createCamera(camera, { cols, rows, aspect })`,
  render()'s camera as plain arithmetic both ways: `project(p)` (where a
  point lands, in continuous cells), `unproject(x, y, plane)` (where a
  cell's line of sight meets a flat surface: a click finding the table),
  `ray(x, y)` and `scaleAt(p)`. For a picture drawn some other way than
  marching (a flat room drawn cell by cell) that must still be seen from
  one eye. The same arithmetic render() uses for its rays.

## [0.17.0] - 2026-11-28

### Added
- `addons/fried-pointer.js`: `dragPx` is called with the press as well as
  the button (`dragPx(button, press)`), the press carrying the `data` its
  `onDown` set. A press meant to be held (a hand laid flat) can ask for a
  wider margin before a wobble counts as a drag than one meant to be
  dragged (a line drawn), on the same button. A `dragPx(button)` that
  ignores the second argument works as before (`evolution/EVOLUTION.md`
  entry 37).

## [0.16.0] - 2026-11-28

### Added
- `addons/fried-tape.js` (new): grid frames recorded once and played back
  for the cost of drawing them. `createTapeWriter({ cols, rows, fps, bits,
  keyEvery })` records a region of a fried-grid buffer per frame;
  `readTape(bytes)` plays it (`draw(frame, grid, x, y, paper)`, `frameAt`),
  from the frame drawn last or the nearest whole frame. Glyph and ink per
  cell, inks to `bits` a channel, changed cells only between whole frames,
  runs and variable-length numbers; `gzip` / `gunzip` over the
  CompressionStream browsers and Node 18+ have (`evolution/EVOLUTION.md`
  entry 36).

## [0.15.0] - 2026-11-28

### Added
- `addons/fried-march.js` (new): a 3D scene drawn in character cells.
  Signed distance shapes (`ellipsoid`, `capsule`, `box`, `cylinder`,
  `plane`) and `createMarcher()`, whose `render(grid, scene, opts)` marches
  one ray per character from a camera: depth by the ray (the nearest
  surface is what a character shows, from any angle), point lights with
  soft shadows, a distant light, fog, a vignette, outlines where a thing
  stands in front of a different thing, and the glyph and ink from a
  `surface(hit)` callback and a replaceable `pick`; `project`, `visible`
  and `loose` put sparks and dust in the picture, hidden behind what is
  nearer; `depth` and `ids` are readable. A ray only tests the shapes whose
  bounding spheres it passes; a flat `top` is met analytically
  (`evolution/EVOLUTION.md` entry 33).
- `addons/fried-reel.js` (new): `createReel(shots, { onCue, tail })`, a
  run of timed shots with cues, `play` / `skip` / `step` / `at`
  (`evolution/EVOLUTION.md` entry 34).
- `addons/fried-grid-ui.js`: `steps()` (a setting in steps drawn as a
  rising gauge, one glyph and ink a step, arrows, a click on a step, the
  wheel a step a turn; `live: false` to draw it only), `tip()` (a label
  over a point with a pointer, kept inside bounds), and `region()` reports
  `turns` (how many times the wheel turned) as well as `wheel`
  (`evolution/EVOLUTION.md` entry 35).

## [0.14.0] - 2026-11-25

### Added
- `addons/fried-grid.js`: `createGridRenderer` returns `setFont(font,
  weight?)` and a `font` getter. The font was fixed when the renderer was
  made, so a consumer offering fonts in its settings had to throw the
  renderer away and make another (losing its canvases' state). `setFont`
  draws every glyph afresh in the new font and redraws the whole grid, in
  both ways of drawing (`evolution/EVOLUTION.md` entry 32).

## [0.13.0] - 2026-11-25

### Added
- `addons/fried-pointer.js`: `dragAfterHold` (`true`, or a function of the
  press). A press that had become a hold could never become a drag, so a
  thing that lights up while held could not then be carried off by moving
  the mouse; the player had to let go and press again, and the light went
  out between. With the option, moving past `dragPx` after the hold starts a
  drag too (`press.held` stays true). The default is unchanged
  (`evolution/EVOLUTION.md` entry 31).

## [0.12.1] - 2026-11-25

### Fixed
- `addons/fried-grid.js`: glyphs first drawn before their web font had
  loaded stayed in the stand-in font for good, beside later glyphs in the
  real one (a glyph is drawn once and kept, and `document.fonts.ready`
  resolves before a font that loads on first use has been asked for).
  `createGridRenderer` now listens for `loadingdone` on `document.fonts`
  (or the `fonts` passed to it) and draws every glyph afresh. Found by
  reading a canvas back after a whole session in the consumer's real page
  (`evolution/EVOLUTION.md` entry 30).

## [0.12.0] - 2026-11-25

A pass spent making the game hold up found the same three helpers written
by hand again and again in its tests (`evolution/EVOLUTION.md` entry 29).
Additive.

### Added
- `addons/fried-probe.js`: `createRandom(seed)` (chance from a seed, with
  `install()` to stand in for `Math.random`), `series(values)` (how a
  number moved over time: its span, its largest step, how often it
  turned), `watchErrors()` (what an app reports to the console and the
  window while a script drives it).

## [0.11.0] - 2026-11-25

The same day's second pass over the game's frame (`evolution/EVOLUTION.md`
entry 28). No new API.

### Changed
- `addons/fried-light.js`: `relight()` finds what changed in the heights row
  by row (the span of changed cells in each row), not as one box, and picks
  the rays to sweep again by the wedge of directions those spans lie in as
  each lamp sees them. An arm lying across a desk is a wide box and a
  narrow wedge: the game's hand costs a fifth fewer rays (803 to 632 a
  frame of 2,688), and a lamp is swept whole a fifth as often. The result
  is unchanged: still the light of a room lit from nothing, bit for bit.

## [0.10.0] - 2026-11-25

The game's player asked for "high performance high impact" at fine grids
(324 x 124 characters and finer). Measured first, in Node and then in the
browser, the two largest costs were both in FriedJS: a moving hand relit
the whole room, and the canvas paid two calls for every changed cell
(`evolution/EVOLUTION.md` entries 25-27). Additive.

### Added
- `addons/fried-light.js`: `relight({ ambient, fields, lights, refresh })`,
  the KEPT light. Each lamp's share is remembered; when heights change,
  only the rays that pass through the changed box are swept again, from
  where they enter it; a lamp that moved is worked out again by itself; a
  colour change is only added up again. The result is the light the same
  room would get lit from nothing, to the last bit (a property test moves
  random things under random lamps and compares). `restore()` puts the
  kept light (`kept`) in `r`, `g`, `b` for a frame's quick lights.
- `addons/fried-grid.js`: `createGridRenderer({ pixels: true })`. Glyphs
  are kept as masks, changed cells are written into one `ImageData`, and
  each band of changed rows is one `putImageData`. A frame costs the
  pixels that changed. Measured at 313 x 101 (3 x 6 pixel cells): 1,300
  changed cells 5.5 ms -> 0.5 ms; a full repaint 149 ms -> 5 ms.

### Changed
- `addons/fried-light.js`: `normals()` and the sweep inside `point()` are
  the same code `relight()` uses (no change in what they compute).

## [0.9.0] - 2026-11-24

The game's owner, on seeing 120,000 random actions tested in a minute:
"that can be a cool thing about fried, how fast tests can happen, because
they don't need screens". It can: the pieces the game's test harness had
grown are now an addon (`evolution/EVOLUTION.md` entry 24). Additive, with
one change of behaviour in `fried-grid-ui`.

### Added
- `addons/fried-probe.js`: `createMouse(props)` (a mouse that sends what a
  browser sends: a move names no button; only the first button down and
  the last up are down and up events, a chord in between arrives as moves),
  `createTimers()` (timers and a clock turned by hand, `forPointer` for
  `createPointer`), `gridText(grid)` and `findText(grid, text)`.

### Changed
- `addons/fried-grid-ui.js`: `button`, `row`, `slider` and `input` answer
  to the left button only (a right click used to press them). `region()`
  still reports every button's tap, with `tap.button`.

## [0.8.0] - 2026-11-24

The game's player came back from his first hour with it: a right-button
hold "doesn't work yet", turning a stone showed nothing, and "check the
fried tools if they can't be better". An independent review of the six
game addons followed (`evolution/EVOLUTION.md` entries 21-23). Additive,
with two defaults changed: cast shadows are now a sweep (`shadows: "walk"`
keeps the old ones), and `createGrid`'s `set` floors its coordinates
(`set(-0.5, 0)` used to land in column 0; it is off the grid now).

### Added
- `addons/fried-pointer.js`: `dragPx` may be a function of the button
  (`Infinity`: that button never drags, so a wobbling mouse keeps its tap
  and its hold); `onlostpointercapture` in `props`.
- `addons/fried-raster.js`: `strokePoly`, the rounded one-glyph-a-side
  outline of any closed shape, on the rim of what `fillPoly` covers.
- `addons/fried-light.js`: `spill(emissive, k, radius)`; `point({ shadows:
  "walk" })`.
- `addons/fried-grid.js`: `createDots().touch`; `blit` takes a plain
  function; `renderer.invalidate({ atlas: true })`.
- `addons/fried-grid-ui.js`: `tap(x, y, button)`; `region()` also returns
  the `tap` that clicked it.

### Changed
- `addons/fried-light.js`: `point()` casts shadows with a horizon sweep
  from the light instead of a walk from every cell: about a third of the
  cost (5.9 ms to 2.2 ms for three candles at 313 x 101), and a thing one
  cell wide now throws a whole shadow instead of a striped one.
- `addons/fried-grid.js`: `createDots` clears and blits only the bounds of
  what was set; `fill` clips once and fills by row; `set` floors.
- `addons/fried-raster.js`: `fillCapsule` compares squared distances.

### Fixed
- `addons/fried-pointer.js`: a second mouse button pressed or released
  while another is held (which a browser reports as a pointermove) is its
  own press with its own end; before, it was never seen and could leave
  the first press open for good. A new press on a button ends the one it
  replaces. When the last button comes up, any press still open is ended.
- `addons/fried-grid-ui.js`: a focused text field that stops being drawn
  no longer keeps every key; `input` with an undefined value and a
  `slider` narrower than two cells no longer throw; the caret follows a
  typed space; a `row`'s left half is where its value is drawn (it was
  one cell to the left).
- `addons/fried-grid.js`: a light of radius 0 no longer writes NaN; the
  renderer's `resize` no longer loses a pixel to rounding; sprites with
  no alpha are skipped; `cssColor`'s cache is bounded.
- `addons/fried-raster.js`: a shape with a coordinate that is not finite
  draws nothing instead of looping for ever.
- `addons/fried-loop.js`: a frame that throws no longer leaves a loop
  that says it is running and is not.

## [0.7.0] - 2026-11-24

The game's second pass: its player asked for a screen that is ONLY
characters (no styled HTML panels, no coloured cell backgrounds), a
resolution he can turn up, and "a system" for the lighting. Each needed
something FriedJS did not have (`evolution/friction.jsonl`, consumer
`whmah-ascii`; `evolution/EVOLUTION.md` entries 17-20). All additive.

### Added
- `addons/fried-raster.js`: shapes into cells at any resolution
  (`strokeLine`, `strokePath`, `strokeEllipse`, `fillEllipse`, `fillPoly`,
  `fillRect`, `fillCapsule`, `edgeGlyph`).
- `addons/fried-light.js`: `createLighting` (a height per cell, normals,
  ambient, point lights with cast shadows, added fields) and `toneGlyph`
  (a glyph for a brightness).
- `addons/fried-grid-ui.js`: `createGridUi`, an immediate-mode UI drawn
  in a cell buffer (box, button, row, slider, scrolling list, text field,
  `mute` for what a modal covers), and `wrapText`.
- `addons/fried-grid.js`: `TRANSPARENT` and `createGridRenderer({ alpha })`,
  so one grid can be laid over another.

## [0.6.0] - 2026-11-24

FriedJS carries a real-time game for the first time ("We Have Magic at
Home", an ASCII magic sandbox: a 136 x 42 character grid lit per cell,
redrawn every frame, with a FriedJS HUD round it). Everything here came
from friction building it (`evolution/friction.jsonl`, consumer
`whmah-ascii`); see `evolution/EVOLUTION.md` entries 13-16. All additive.

### Added
- `addons/fried-grid.js`: a typed-array cell buffer (`createGrid`), a
  per-cell RGB light field (`createLight`, `shade`), a 2 x 4 sub-cell dot
  layer written out as Braille (`createDots`), colour helpers, and
  `createGridRenderer`, a canvas renderer with a per-cell keyed diff, a
  tinted-glyph atlas and a sprite overlay for sub-cell motion.
- `addons/fried-loop.js`: `createLoop`, a fixed-step simulation tick with
  one render per animation frame, paused while the page is hidden.
- `addons/fried-pointer.js`: `createPointer`, tap / hold / drag per mouse
  button with pointer capture, leaving presses on controls inside the
  element to those controls.
- `fried.js` `css()`: keys of the form `"name:hover"` / `"name::after"`
  (a state or pseudo-element of a class in the same call) and
  `"@keyframes x"` / `"@media (...)"` (an at-rule, inserted once).

## [0.5.0] - 2026-10-22

Friction batch: four additive changes to the server addons and the map,
each from lines in `evolution/friction.jsonl` written while Orchestra
moved onto them (phase F4b). No existing call changes behaviour except
the static-folder escape below, which now answers 404 instead of
reaching a route. `fried.js` gained only `VERSION = "0.5.0"`. See
`evolution/EVOLUTION.md` entries 9-12.

### Added
- `addons/server/fried-serve.js`: a handler's `ctx.send` is bound to its
  response, `send(code, data, type?, headers?)`, so
  `createToolHttpHandlers` handlers work directly as routes; the older
  `send(res, code, data, ...)` form still works.
- `addons/server/fried-serve.js`: `createAppServer({ notFound })`, a route
  spec (with the usual `auth`/`role` checks) for paths no route matches.
- `addons/server/fried-tools.js`: `createToolRegistry(name, tools, {
  fallbackRole })`, so a role without tools of its own gets that role's
  tools; an unknown `fallbackRole` throws when declared or replaced.
- `addons/server/fried-proc.js`: `onParsedLine` gets a third argument `{
  flushed }`, `true` for the lines `parser.flush()` returned on close.
- `npm run map`: exported top-level functions and exported function-valued
  consts appear on `F:`, marked `(exported)`; `buildFriedMap` returns
  `exportedFuncs`.
- Tests: 4 in `tests/fried-serve.test.js`, 2 in `tests/fried-tools.test.js`,
  1 in `tests/fried-map.test.js`, and `tests/fried-proc.test.js` checks the
  `{ flushed }` argument.

### Fixed
- `serveStaticDir`: a raw URL under the prefix whose dot segments
  normalise out of it (`/ui/../api/health`) now gets the static folder's
  404 instead of falling through to the routes by its normalised path.

## [0.4.0] - 2026-10-22

Phase F4, friedjs half: four Node-only server addons extracted from
Orchestra's composer with its behaviour unchanged, plus the AI tooling to
read and patch server files, and multi-target sync. Additive: no browser
module changed (`fried.js` gained only `VERSION = "0.4.0"`), and every
existing export, patch op, map line and fried.json keeps working. See
`evolution/EVOLUTION.md` entries 4-8.

### Added
- `addons/server/fried-score.js`: `createScore`, `id`, `token`. One JSON
  state file written atomically (debounced), an append-only events file,
  an in-memory ring buffer, subscribers and per-id text logs.
- `addons/server/fried-serve.js`: `createAppServer`, `serveStaticDir`,
  `createSseHandler`, `readJsonBody`. Localhost HTTP server with a Host
  guard, bearer/query token auth, route tables with per-route auth and
  roles, hardened static folders and server-sent events with replay.
- `addons/server/fried-tools.js`: `createToolRegistry`,
  `createToolHttpHandlers`, `createMcpStdioServer` and the schema
  shorthands `str`, `num`, `bool`, `arr`, `obj`. One tool declaration
  serves HTTP, an MCP stdio shim and generated docs; tools can be
  replaced at runtime.
- `addons/server/fried-proc.js`: `spawnLineProcess`, `killTree`,
  `lineReader`, `limitHit`, `resetTime`, `sanitizeOutput`, `tailOutput`,
  `RATE_LIMIT`, `RESUME_FAILED`, `sessionIdOk`. Line-by-line child
  processes, Windows process-tree kill, usage-limit and reset-time
  parsing.
- Patch ops `addTool`, `setToolDescription`, `setToolInput` (a tool by
  name, refused when the name is in more than one group and no group is
  given) and `addRosterAgent` (JSON or JS rosters; refuses duplicate ids
  and unknown hand-offs). All four are instrumented like the others and
  work as `patch()` steps.
- `npm run map` prints `REG:` (tool registries), `TOOLS:` (tools by group)
  and `ROUTES:` (route tables and inline `path === "/x"` tests) for server
  files; `buildFriedMap` returns `registries`, `tools` and `routes`.
- `tooling/fried-sync.mjs`: fried.json may have `targets: [{ dest, files,
  flat? }]` next to (or instead of) the top-level `dest`/`files`; `flat:
  true` copies to `<dest>/<file name>`. All targets share one lock and are
  restored together when a copy or the consumer's test fails.
- Tests: `tests/fried-score.test.js`, `tests/fried-serve.test.js`,
  `tests/fried-tools.test.js`, `tests/fried-proc.test.js`,
  `tests/patcher-server.test.js`, `tests/fried-map.test.js`, 7 new cases in
  `tests/fried-sync.test.js`, one in `tests/patcher-instrumentation.test.js`.

### Changed
- `jsconfig.json` excludes `addons/server` (no Node types in the browser
  type check), so `npm run build` passes with the new addons in place.
- `tests/docs-truth.test.js` checks the four server addon sections of
  `docs/framework-api.md`, and that every export of the addons is
  documented.
- `tooling/fried-sync.mjs` now refuses a fried.json whose `flat` is not
  `true`/`false`, and two files that would land on the same path.

## [0.3.0] - 2026-10-22

Phase F3a: `addons/fried-router.js` matches `:param` routes and a query
string, from the first real friction line (`evolution/friction.jsonl`
line 1). Additive: every exact-path route and the `"*"` fallback resolve
as before. See `evolution/EVOLUTION.md` entry 3. This release also ships
the phase F2 tooling listed below it, which was waiting under Unreleased
for a version bump.

### Added
- `router(routes)` route keys may contain `:name` segments
  (`"/musicians/:id"`, `"/plans/:id/tasks/:taskId"`), matched segment by
  segment (no regex built from pattern text). More literal segments win;
  ties go to the route declared first. Trailing slashes are tolerated.
- The view is called with one argument, `{ params, query, path }`: params
  and query values are URL-decoded (a bad escape is kept as written), the
  query's first value wins, `path` has no query. Views that take no
  argument keep working.
- `matchRoute(routes, path)` -> `{ view, params, query, path, pattern }`
  or `null`: the matcher on its own, usable outside rendering.
- `parseRoute(path)` -> `{ path, query }`.
- `tests/router-params.test.js` (11 tests).

### Changed
- A path with a query string (`"/done?x=1"`) or a trailing slash
  (`"/about/"`) now resolves to its route (`"/done"`, `"/about"`) instead of
  `"*"`. A route key equal to the whole path, query included, still wins
  first, so existing tables resolve exactly as before.
- The `"*"` view now also receives `{ params: {}, query, path }`.

## [Unreleased, shipped in 0.3.0]

Phase F2 (friedjs half): FriedJS records what makes AIs struggle with it.
Intended as 0.2.1; kept under Unreleased because the version stamp lives in
`fried.js`, which that phase did not touch. No runtime behaviour changed.
See `evolution/EVOLUTION.md` entry 2.

### Added
- `tooling/friction-log.mjs`: validated, capped, append-only writer for
  `evolution/friction.jsonl` (`validateLine`, `appendFriction`,
  `readFriction`), rotation past 2 MB to `friction.<date>.jsonl`, and a CLI
  (`npm run friction`).
- `tooling/friction-digest.mjs`: deterministic ranked markdown report of
  the friction files, with a patcher op health table (`npm run digest`,
  `--write` saves `evolution/digests/<date>.md`).
- Patcher instrumentation: with `FRIED_FRICTION_LOG` set, every exported
  `tooling/patcher.js` op appends one line per call (op, outcome
  ok/failed/nearest-used, error, argument shape; never source or values).
  `FRIED_CONSUMER` / `FRIED_AGENT` name the caller. Unset: unchanged.
- Optional friction line fields `source` and `outcome`.
- Tests: `tests/friction-log.test.js`, `tests/friction-digest.test.js`,
  `tests/patcher-instrumentation.test.js`.

### Changed
- `tooling/patcher.js` exports each op through a thin wrapper (same names,
  arity, return values and errors). Ops called by other ops run unwrapped.

## [0.2.0] - 2026-10-21

Phase F0: make FriedJS trustworthy for AI sessions. No runtime behaviour
changed. See `evolution/EVOLUTION.md` entry 1.

### Added
- `export const VERSION` in `fried.js`.
- `tests/docs-truth.test.js`: fails when `CLAUDE.md`, `README.md`,
  `docs/framework-api.md` or `docs/known-limitations.md` name a path, npm
  script, patcher op or API name that doesn't exist, or when `fried.js` or
  `tooling/patcher.js` export something the API reference never mentions.
- `tests/version.test.js`: `VERSION`, `package.json` and this file agree.
- `tests/run.mjs`: `npm test` now runs `tests/test.js` plus every
  `tests/*.test.js`.
- npm scripts `map` (`tooling/fried-map.mjs`) and `check-keys`
  (`tooling/check-keys.mjs`), which the docs already told readers to run.
- `evolution/`: `EVOLUTION.md` (why FriedJS changes), `baseline.md`
  (stress and benchmark numbers, 25% tolerance), `friction.jsonl` and its
  format in `README.md`.
- API docs for exports that were there but undocumented: `store`,
  `derived`, `render`, the `ref` prop, and `addons/fried-router.js`.

### Changed
- `patcher.js` moved to `tooling/patcher.js` and `test.js` to
  `tests/test.js`, matching what `CLAUDE.md` already said. The root
  `patcher.js` is now a re-export stub, so `import ... from "./patcher.js"`
  still works.
- `create-fried-app.sh` downloads the patcher from `tooling/patcher.js`.

### Fixed
- `npm run build` failed at 0.1.0: its type check (`tsc -p jsconfig.json`)
  reported 17 errors, all in the Node-only `addons/shopify` scripts.
  `jsconfig.json` now excludes `addons/shopify` and `tests`, and
  `build.js` runs the project's own `node_modules/typescript` instead of
  `npx tsc` (which, without typescript installed, fetched an unrelated
  `tsc` package), with a clear "run npm install" error when it's missing.
- Docs: replaced dead `src/`, `scripts/` and missing-test-file paths with
  the real ones, fixed `npm run serve` (no such script) to `npm start`,
  and corrected the claim that the repo has no app in it.

## [0.1.0]

The state before versioning: the merged vnode runtime (`fried.js`), the
AST patcher, `fried-db`, `fried-virtual`, `fried-router`, the Shopify
add-on, `tooling/check-keys.mjs`, `tooling/fried-map.mjs`, `stress.js`,
`benchmark.js` and the telemetry dashboard (`app.js`).
