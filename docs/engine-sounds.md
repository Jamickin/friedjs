# Engine sounds: how an engine makes them, and how to make your own

This is the guide behind `fried-engine` (its functions are in `docs/framework-api.md`). It says what each
part of an engine adds to the sound and why, how fried works that out, how to describe an engine of your
own, and which of it is measured, which is somebody's claim and which is a guess. Numbers in square
brackets are the sources at the end.

Think of an organ. The engine is the player, hitting one key over and over, faster as the revs climb. The
pipes are the organ. The same player on other pipes is another sound, and that is most of what tells one
car from another.

## What you hear, part by part

**The bangs, and how often they come.** A four-stroke cylinder fires once in two turns of the crank. Four
cylinders fire twice a turn, six three times, eight four times: that beat is the note you'd hum [1, 2]. At
rest, 750 revs in a four, it's 25 a second; at 5,500 it's 183. People who tune cars count sounds in
*orders*: the second order is what comes twice a turn, whatever the revs. A four's loudest are the 2nd and
its multiples (4th, 6th, 8th).

**Halves: the burble.** If all cylinders were alike, only those multiples would be there. They aren't. One
is worn more, its pipe is longer, or two on the same side fire one after the other. Whatever repeats only
once in two turns adds half orders (2½, 3½...), and an ear calls that a burble. Three things make it:

- pipes of unequal length from the cylinders [2];
- a V8 whose crank is a cross: over the whole engine it fires evenly, but each side fires unevenly, and each
  side has its own exhaust [2];
- wear, and at rest no two bangs being alike.

**The exhaust.** When the exhaust valve opens, the piston isn't down yet and the gas is still at several
bar (3.5 to 7, says [3]), so it rushes out in one sharp push: the blowdown. Then the piston shoves out the
rest, softly. The push runs down the pipe at the speed of sound in hot gas, which is 1½ to 2 times that in
air. Wherever the pipe gets wider or ends, part of it turns back. Those echoes make some notes louder and
others softer, and they stay where they are while the revs move through them. That is why a car changes its
voice as it pulls, and doesn't only rise in pitch.

**The silencer** is a wide piece of pipe. The step from narrow to wide and back sends sound back where it came
from. The wider it is beside the pipe, the more, except at lengths where a wave just fits [4, 5]. Wool in it
swallows the high notes. A sharp, tinny car has little wool or a hole.

**Rushing gas.** Under about 500 Hz an exhaust is pulses. Over that it's the hiss of gas past the end of the
pipe, and that counts from 3,000 to 4,500 revs on [6].

**The intake** breathes in the same beat, through a shorter way. Off the petrol the throttle is nearly shut
and lets no sound out [7]. Flat out it's open, and the intake growls: half of what "it's pulling" sounds like.

**The block** rings with each blow, at some hundreds to a few thousand Hz. In a petrol engine the pressure
rises gently, so it's a hum. In a diesel the first fuel waits, then goes off all at once: that is the knock.
It's strongest cold and at light load, and a turbo softens it at full load [8]. At the same revs a petrol engine is
some 15 dB quieter than a diesel with direct injection [8].

**Small things**: valves that tick as they close (more with wear), a chain, belts, the fan. A turbo whistles at
4 to 14 kHz [6], slows the pulses on their way out, and comes a moment after the foot.

**Load beside revs.** Revs set the pitch. Load, how hard it pulls, sets the colour: more gas, sharper pushes,
an open intake. At low revs load makes a lot of difference to the loudness, at high revs far less [6].

**Off the petrol.** Most engines with injection cut the fuel when you lift your foot at speed, and let it in
again near rest. Then nothing burns: the cylinders suck against a shut throttle, stand half empty when the
exhaust valve opens, and gas falls *back* into them. It sounds hollow. One that goes on getting petrol can pop: see "Why an engine pops".

**Changing down.** With the foot off, a lower gear makes the wheels drag the engine up by a thousand or two
thousand revs in a moment. Nothing burns, and still it gets louder: all its strokes come that much faster, and at
high revs the load matters least [6]. `rollLoud` says how much of that is heard: two numbers, how loud it is off the
petrol beside pulling at the same revs, where it rests and at the limit. Left to itself the model is 6.5 dB
quieter off the petrol at 1,000 revs, 8.7 at 2,000, 6 at 4,000 and 5 at 5,000, brought nearer together for a game
by `even`. `minibus` has `[0.75, 1]`: a lift of the foot in town is a little quieter, and a change down at high revs
is as loud as pulling there. That is a choice for the game, louder than the model alone would have it, and no measurement.

**Starting.** A small motor with a cog of about ten teeth turns the big wheel (120 or so) at 200 to 250 revs.
You hear the teeth, dragged slower each time a cylinder is squeezed: *rr-rr-rr*. Then it catches, runs up,
and settles.

**The limiter** cuts the fuel or the spark a dozen times a second: a stutter.

**Stalling.** Under about half its resting speed a cylinder no longer carries the next one over the top. The
bangs come apart, some are missed, the body shakes, and it rocks back once as it stops.

## What it sits in

All of the above is heard from outside, near the car. In the driver's seat it's another sound, and `body` in an engine's numbers
is what makes it so. It's off until you say `body: 1`, and goes on and off while it plays.

**The panels take off the top.** A closed car let through 24 dB less at 500 Hz, 38 less at 1,000 and 45 less at 2,500. With the
driver's window open it was 4, 18 and 9 [12]. In 23 other cars it was 21 to 35 at 1,000 Hz [13]. Another was measured from 80 Hz up: hardly
anything below that, then more and more to about 34 dB at 1,000 Hz, and no more above [14]. That is for noise from outside. An engine also shakes the car
it hangs in: up to some 400 Hz that way in wins, above it the air [15]. So the lows come in whole and the highs don't.

**The cabin booms.** The air in it swings from end to end like the air in an organ pipe, where half a wave fits between, and again at twice
and three times that. In a small hatchback that was measured at 73 Hz lengthwise, 136 up or down and 142 for the second lengthwise [16]. In a
city bus, much longer, it's 14 Hz and then every 14 or so [17]. When the bangs come as often as that, the whole cabin hums: "booming". A four
bangs twice a turn, so 75 Hz is 2,250 revs. In one car with a four it lay at 3,500 to 4,200 revs [18].

**Panels rattle** at 200 to 2,000 Hz, shaken from below 100 Hz [19]. A loose one buzzes at some revs and is still at others.

**A helmet** does a little of the same: below 250 Hz it holds back nothing, and up to 400 it even makes things louder. Above
500 Hz it takes off 8 or 9 dB more with each octave, 30 at 8,000 Hz [20].

What `body` holds, and where its numbers come from (`hatch` has 2.1 by 1.35 m, guessed as well):

| | minibus | pickup | muscle | thumper | From |
| --- | --- | --- | --- | --- | --- |
| `long`, `wide` (metres inside) | 4.6, 1.7 | 1.9, 1.5 | 2.4, 1.4 | none | guesses; the van's from its outside, 5.38 by 1.88 [21] |
| Booms at (Hz) | 75, 101, 112 | 90, 114, 181 | 71, 123, 143 | 250, by hand | 343 m/s, there and back; what lies under 45 Hz is left out |
| `boom` (dB, the lowest) | 6 | 5 | 6 | 4 | a choice |
| `muffle` (dB off the top), round `from` (Hz) | 12, 500 | 16, 400 | 12, 500 | 14, 1,500 | a choice: a third to a half of what was measured |
| `rattle` | 0.35 | 0.15 | 0.1 | 0 | taste: a taxi |

The minibus's engine is in with the people: in the model with this engine it's under the front seats. (When someone put a V12 in one, it
went behind them, as it didn't fit under them [22]. The next model has it further forward, ahead of them [23].) That is one reason to take off less than was
measured. The other is that with all of it an engine on a telephone's loudspeaker would be gone.

How it's done: four filters at most, one after another, on the whole engine. A boom stays at its pitch while the revs climb through it,
so it can't be part of a loop, whose pitches climb along. The rattle is one more loop, heard only near the revs where the bangs meet a boom. It's
as loud on as off, on average over the revs: single speeds are up to 5 dB louder or quieter, as that is what a boom is.

Which to use is the game's to say: off for a camera outside, on for one in the seat, or as the player likes.

**Where you sit in it** makes the rest: the exhaust ends metres behind you, so it comes a hundredth of a second later and with less left of
it, and the engine is close by. `exhaust`, `behind` and `engine` in `body` say how much, how far and how loud. They're left alone in `ENGINES` and used in `LIVELIER`
(0.5, 3.5 m and 1.8 for the minibus): choices, no measurements. The exhaust and the rest are made apart anyway, so a loop for inside comes from the same work. It takes twice the memory, a third more
time to make, and nothing more while it plays, as one hears either the loops for outside or those for inside.

## Why the first ones sounded made, and what is different in `LIVELIER`

To people who listened, the cars sounded fake, most of all the pops of the V8, and they had no punch. So
`muscle` was held beside five-second recordings of real V8s (the 1964 one, a 1951 one and a small-block at rest). Four things stood out.

| | Recorded V8s at rest | `muscle` | with `LIVELIER` |
| --- | --- | --- | --- |
| How much one round of two turns is like the next, 500 to 1,500 Hz (1 is the same again) | 0.15 to 0.28 | 0.66 | 0.36 |
| How much a bang differs from the last, 150 to 500 Hz | 0.12 to 0.38 | 0.06 | 0.28 |
| The octave round 1,000 Hz, beside all of it | 21 to 29 dB down | 11 down | 14 down |
| The same second again, 500 to 1,500 Hz | never | 0.90 alike, every 1.2 s | 0.30 |

1. **The pops were clicks.** Nearly all of one lay over 2,000 Hz and it was gone in a few thousandths of a second. They were part of the loop as well, so the same ones came round every second, with the foot off for ever or
   only a little on, for no reason. A bang in a real pipe is a push the whole exhaust answers, and it has a cause: see "Why an engine pops".
2. **Every bang was the same bang.** Real fires burn quicker or slower each time. `lively` lets each differ in strength, moment, softness and swirl, and the loops no longer play in order: now and then
   one hops to another of its rounds, in step, so no second comes back.
3. **Hiss where there should be weight.** Pulling, more than half of what the exhaust gave was rough noise at 1,000 to 2,000 Hz, and the intake honked up there too. `weight` takes three quarters of that noise out, lets
   the intake growl low, makes the front of each bang stand out over what rings after it, and gives it an edge at 400 to 1,500 Hz: a telephone plays nothing much lower, and an ear makes up the low note from what lies above it.
4. **No room round it.** `air` adds the ground, the underside of the car and what comes back from around, gone in a tenth of a second.

And two for the foot: with `rollLoud` lower at low revs, pressing the petrol is heard, and for a third of a second it's up to 3 dB louder than it will stay (`kick` in `ENGINE_RULES`). From rest to pulling
`muscle` went up 9 dB on a small loudspeaker (what lies over 450 Hz), and now goes up 13.

`ENGINES` is as it was, to the last sample. `{ ...ENGINES.muscle, ...LIVELIER.muscle }` is the new one.

**What this doesn't show.** All of it is held against engines at rest: no V8 that pulls, and no backfire, was at hand under a licence that allows it. The best set found, real recordings of 350 cars with their revs going up
and down (zenodo.org, 10.5281/zenodo.18777405, CC BY 4.0), couldn't be fetched where this was made. So the pops and the pull rest on how it works, and on taste.

## Why an engine pops

There are two kinds of pop, and they have nothing to do with each other.

**The beat: every firing.** The exhaust valve opens while the gas behind it is still under pressure, and it goes down the pipe as a push. Eight of those in two turns are the V8's own sound. Where each side has its own pipe,
a classic V8 sends its pushes down one side after 180, 90, 180 and 270 degrees [28], so they bunch and gap: the burble. That's in the loops, at rest too, and it needs nothing else.

**After the foot comes off: petrol that burns in the pipe.** It takes a chain of things, and every link has to be there.

1. **A cylinder doesn't fire.** With the plate shut there's little fresh air among much burnt gas, and the pull behind the plate sucks off the petrol that clung to the walls of the intake [29, 30]. For a second or so the mixture is too rich
   to light [30, 31]. Or the carburettor's little jet gives too little petrol for it to light [32]. Either way what should have burnt goes out of the exhaust valve as it came in.
2. **There's air with it.** The charge that didn't fire brings its own; leaks and air that is let in on purpose add some. Many motorcycles shut that air off with the foot off, just so that they don't pop [32].
3. **The pipe lights it.** Hot gas from the next firing or the hot metal does [30, 32]. Gas in the pipe is at some 450 to 710 °C in one petrol engine, by revs and load [33]. A cold pipe lights nothing.
4. **How much has gathered says how loud.** A little is a snap, a pipe full is a bang.

So it needs a hard pull before it (heat, and wet walls), a shut plate, and revs. And it doesn't happen where the computer cuts the petrol as the foot comes off [34], which most engines with injection do: those that pop on purpose
are told to go on injecting. Nor in a diesel, which has no plate and gets no fuel then.

`pops(state, seconds)` follows that chain every frame, for an engine with `crackle`:

| | What it goes by | Numbers |
| --- | --- | --- |
| Heat of the pipe | revs and load, slower to cool than to warm | `cool`, `hot`, `warms`, `cools` |
| Petrol on the walls | how hard and how long it pulled; used up in a second or so once the foot is off | `wet`, `dries` |
| Firings that don't light | a shut plate, times that petrol, times how high the revs are, times `crackle` | `crackle` |
| Petrol gathered in the pipe | what those leave; the gas that follows sweeps it out, sooner at high revs | |
| Whether it lights | nothing below `lights`, sure above `sure`, sooner the more there is | `lights`, `sure` |

The numbers in the last column are in `AFTERFIRE`; an engine can have its own: `afterfire: { lights: 300 }`. `cut` ends it a quarter of a second after the foot is off, and a diesel never does it. What burns decides the sound: five bangs from a snap to a boom, louder, lower
and longer with more in it, each through this engine's own pipes. `engine.pipe` says how hot the pipe is and why it pops just now or doesn't.

After four seconds flat out the V8 pops four to nine times, nearly all in the first second and a half; after one press on the petrol in neutral it doesn't, as its pipe is still cold; do that five times and it does. The single cylinder pops up to three times.
The van, the small car and the diesel have none.

**What is choice here.** The chain is from the sources. The rates aren't: no source at hand counts how many firings fail, or how loud a pop is beside the engine. A pipe of steel takes minutes to warm and cool; this one takes seconds, as a game has no
more. No recording of a pop was at hand under a licence that allows it, so their sound is worked out and judged by figures: in its first hundredth of a second one stands 8 to 13 dB over the V8 above 2,000 Hz and 3 to 8 at 450 to 2,000, where the clicks before stood up to 26 over it. Later the V8 was driven in a game
on a phone, and to its driver these pops are right. One person's ear, and one engine.

## How the revs rise and fall

`createRevs(numbers)` says what the revs do when nothing but the engine decides them: in neutral, with the clutch in, as it starts and as it dies. With the clutch out the wheels
decide, and that stays the game's.

**Why it isn't a straight line.** What slows an engine with the foot off is its own rubbing and the pumping of air past a shut plate. Rubbing grows with speed: in a common rule of thumb for petrol engines it's
0.97 + 0.15 n + 0.05 n² bar, spread over the stroke, with n in thousands of revs. So the revs fall fast from high up and slower lower down, dip a little under where they
rest, and settle. How fast altogether goes by `inertia`: how heavy the crank, the flywheel and the clutch are to turn. A light one drops quickly, and climbs quickly too.

**Why they don't rise at once.** The plate opens, the space behind it fills, and a cylinder has to draw that air in and burn it. At rest that takes a fifth of a second, at high revs almost nothing.

**Rev hang** is what some cars do on purpose. You lift your foot, and the revs stay up for a moment and then come down slowly, "as if there were some form of restriction" [24]. The plate in the intake isn't
tied to the pedal any more: a computer closes it, and does so gently, because a plate that snaps shut spoils the mixture for a moment and dirties the exhaust [24, 25]. It isn't new: an American patent of the 1980s lets in extra air
as long as the revs are high and less and less as they fall, so that fuel left on the walls still burns [26]. The petrol itself is cut later still: a maker of engine computers advises 0.2 to 0.5 seconds
at low revs and 2.5 to 3 at high ones, which leaves time to change gear [27]. For a quick change up it's a nuisance, as the next gear wants fewer revs. For a slow one it means that they aren't far off when the clutch comes up.

`hang: { much, hold, close }`: how much of what it takes to keep these revs it still gets (0.85), for how long (0.25 s), and how long it takes to let go (0.6 s). `null` is none.

| | `inertia` (kg m²) | `hang` | From near its limit to rest |
| --- | --- | --- | --- |
| minibus | 0.3 | 0.85, 0.2 s, 0.5 s | 3.1 s, without the hang 2.7 |
| hatch | 0.1 | none | 2.0 s |
| pickup | 0.42 | none: a diesel's fuel just stops | 3.3 s |
| muscle | 0.45 | none: a wire from the pedal to the plate | 2.2 s |
| thumper | 0.02 | none | 2.1 s |

These are guesses by size, with no maker's figure behind them. No source gave seconds for a hang; one says only that it's a small moment [24].

## The minibus: which engine it is

The taxi game's numbers are 2.7 litres, four cylinders, petrol, 111 kW at 4,800 and 241 Nm at 3,800, in a
16-seat minibus. They fit one engine exactly: Toyota's **2TR-FE**, as sold in the HiAce of 2005 to 2015 [9, 10].

| | | how it's known |
| --- | --- | --- |
| Size | 95 mm wide, 95 mm stroke, 2,693 cc | published [9, 11] |
| Compression | 9.6 to 1 (10.2 from 2015) | published [9, 11] |
| Fires | 1, 3, 4, 2 | published [9] |
| Valves | four a cylinder, driven by a chain | published [9, 11] |
| Two balancing shafts, at twice the crank | they take the *shake* out, not the sound | published [9] |
| Redline | 5,500 | one source says so [11] |
| Resting speed | 750 | a guess: common for its size |
| Exhaust | about 4 m from the engine under the front seats to the back, 50 mm wide, a catalyst and one silencer | a guess, from the length of the van |
| Pipes from the cylinders | 30 to 47 cm, not equal | a guess, taken over from the game |
| Wear | 0.45 of 1 | taste: a taxi |

What the model makes of it: 232 Nm at 3,850 revs and 108 kW at 4,785, 3 to 4% under the maker's figures. One
number, how much of the fuel's heat does work, was set to come near them. The rest followed.

## What recordings say

No recording of that engine was found under a licence that clearly allows reuse. These were close, and were
only measured: none is in fried. All are five-second pieces from the ESC-50 collection (Karol J. Piczak; the collection
as a whole is CC BY-NC), made from recordings on freesound.org, each under its own licence.

| Recording | By | Licence |
| --- | --- | --- |
| A small old four (1.3 petrol) at its tailpipe, freesound 106015 | tim.kahn (Corsica_S) | CC BY |
| The same at its engine, 106014 | tim.kahn (Corsica_S) | CC BY |
| A 1.4 petrol four under its bonnet, 141240 | lovretta | CC0 |
| A 1964 V8 at its exhaust, 240671 | lonemonk | CC BY |
| A small-block V8 from the 1970s, 61261 | Hybrid34 | CC Sampling+ |
| A diesel car driving, 243773 | fastson | CC0 |
| A diesel truck at rest, 128160 | ibirdfilm | CC0 |

Also measured, for the pitch and how it's spread, and not leaned on for a number here, as the engine isn't named, another
noise is over it or its beat couldn't be followed: a 1951 V8 (62565), a 1953 car at its silencer (201988) and a
1971 motorcycle starting (107228), all by lonemonk, CC BY; a sports car (232272) by wikusv, CC BY; a car engine (235507) by ceberation, CC BY; a
rattling diesel (259622) by Stevious42, CC BY; a car at rest (154758) by jpkweli, CC0; a motorbike at rest (119455) by
lmbubec, CC0; three of an engine at rest and running up (186936, made from a bulldozer's, 186962 and 186938) by ReadeOnly, CC0.

How loud each order is, in dB under the loudest of them, near 1,300 revs off the petrol:

| Order | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 10 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The small four, tailpipe | -8 | -20 | -1 | -13 | -6 | -16 | 0 | -7 | -16 |
| `minibus` | 0 | -13 | -1 | -19 | -3 | -14 | 0 | -9 | -16 |

- Three quarters or more of what has a pitch lies on the 2nd order and its multiples (76 to 89% in the small
  four). The rest is unevenness.
- At a tailpipe, what lies over 1 kHz is 20 dB down at rest. A synthetic engine that hisses at rest is wrong.
- The V8 at rest has its half orders 6½ and 7½ only 4 to 6 dB under the loudest. `muscle` has them 9 to 11 under.
- Beside the recordings of petrol fours at rest or near it, `minibus` is 4.4 dB off on average in seven bands from 63 Hz to
  4 kHz, and the sound the taxi had before 5.6. In the strength of the firing orders they are equal (5.5 and 5.6).

**What this doesn't show.** They are other engines, another microphone each, and none pulls hard. So how
`minibus` sounds flat out rests on the physics alone. Nobody's ear is in any of these numbers.

## How fried works it out

1. **One cylinder**, half a degree of the crank at a time through two turns: its volume, the gas in it, the heat of
   the fire, the walls that cool it, and what passes its valves, which goes by the pressure on either side. That
   gives the push into the exhaust, the breath from the intake and how suddenly the pressure rises. It's worked
   out burning and not burning. A weak bang lies between the two, a missed one is the second.
2. **The pipes**, sample by sample: each piece is a delay there and one back, and at each change of width part
   turns round. Loud pushes run a little faster than soft ones, which sharpens them, as in a real pipe.
3. **The rest**: the intake is another line of pipes with the throttle in it. The block is a few resonances struck by the
   rise in pressure. Ticks, fan and whine are added to those.
4. **Loops**: that is done at some ten speeds, on and off the petrol, for about a second each. In a game the revs
   lie between two loops and the load between two more. All start at the same moment of the crank, so they stay in
   step, and the mix knows how much each pair is alike, so nothing swells or dips on the way. Only those that are heard are played.

A page never waits for it: the work is cut into pieces of a few milliseconds.

## Make your own

Start from the nearest one and change what you know.

```js
import { createEngine, ENGINES, enginePull } from "./addons/fried-engine.js";

const van = { ...ENGINES.minibus, cylinders: 6, order: [1, 5, 3, 6, 2, 4], bore: 88, stroke: 82, limit: 6400, runners: [0.4, 0.36, 0.33, 0.33, 0.36, 0.4] };
const { torque, power } = enginePull(van, 4000);        // hold these beside the maker's figures
const engine = createEngine(van);
```

1. **Look up** the cylinders, firing order, bore, stroke, compression, idle and redline. These are nearly always published.
2. **Check it** with `enginePull` against the maker's torque. Within a tenth is good. Far off, look at `bore`, `stroke` and `boost`.
3. **Guess the exhaust**: the length of the car behind the engine, 40 to 60 mm wide for a car, one or two wide pieces.
4. **Say how it lives**: `wear`, `lively`, `weight`, `air`, `crackle`, `fan`, how much of the exhaust, intake and block is heard, and how loud it is off the petrol (`rollLoud`).
5. **Say what it sits in**, if it's to be heard from inside: `body: { long, wide, boom, muffle, from, rattle }`, and where you sit in it: `exhaust`, `behind`, `engine`.
6. **Listen**, on the page in `examples/engines/`: add it to `CARS`.

What to turn when it sounds wrong:

| It sounds | Turn |
| --- | --- |
| too thin | `exhaust`: longer pieces, a wider silencer |
| too sharp, tinny | more `wool`; less `blockLoud` |
| too dull, far away | less `wool`; more `intakeLoud` |
| like a sewing machine | more `wear`, unequal `runners` |
| like a broken one | less `wear` |
| like a diesel, and it isn't | less `blockLoud` |
| too tame off the petrol | `crackle` 0.3 to 1, `cut: Infinity`; `afterfire: { lights: 250, sure: 400 }` if it pops too late (`pops` are the old ones, inside the loops) |
| as if it popped all the time | less `crackle`, or a higher `lights` in `afterfire` |
| like the same second over and over | `lively` 0.5 to 1 |
| thin, or all hiss, when it pulls | `weight` 0.5 to 1 |
| as if it hung in empty space | `air` 0.2 to 0.6 |
| too quiet changing down, or too loud | `rollLoud`: its second number; the first is for low revs |
| like a fan | less `fan.loud` |
| in its body, like a blanket over it | `body`: less `muffle`, or a higher `from` |
| in its body, no different | more `muffle` and `boom` |
| buzzing at some revs | less `rattle` in `body` |
| a V8 without its burble | `banks` right, `second` lower |

Kinds of engine, in numbers:

- **Three**: `cylinders: 3, order: [1, 3, 2]`. Off-beat, as its loudest order is 1½.
- **Six in line**: `order: [1, 5, 3, 6, 2, 4]`, one bank. Smooth.
- **V twin**: `cylinders: 2, gaps: [270, 450]`. Two bangs and a wait.
- **Flat-crank V8**: `order: [1, 2, 3, 4, 5, 6, 7, 8]` with the odd ones in one bank. It screams where the other burbles.
- **Diesel**: `fuel: "diesel"`, `squeeze` 16 to 19, `blockLoud` 1. **Turbo**: `boost` in bar, and `turbo`.

## What's simplified

- The pipes don't act back on the cylinders, so an exhaust that is tuned for power changes the sound here and not the pull.
- One speed per loop: it doesn't know how quickly the revs change.
- `pops` repeat with their loop, about once a second at a steady speed off the petrol, whatever the cause. `crackle` doesn't.
- The whole exhaust has one heat and holds its petrol in one place, both sides of a V8 together. Pops from a limiter that cuts the spark, or from a tune that lights late, aren't made.
- A body is one way through for all of it: the exhaust is quieter and later inside, not duller than the engine. It all comes from one point: nothing is left, right or behind you.
- `createRevs` knows no heat: a cold engine rubs more and rests higher.
- Where the listener stands, the road and the walls are the game's to add (`dull`, `pan`, `x`, `y`).

## Sources

1. "An ode to Engine Orders", carnoise.substack.com/p/an-ode-to-engine-orders
2. Steve Balistreri, "Why does a V8 sound different than a V6?", The Autopian, 2025, theautopian.com
3. "Actual cycles", lecture slides, slideshare.net/slideshow/actualcycles/248371101
4. "Transmission loss (duct acoustics)", Wikipedia
5. "Muffler design", Vibro-Acoustics Consortium, University of Kentucky, vac.engr.uky.edu
6. "Noise source characteristics in the ISO 362 vehicle pass-by noise test: literature review", Loughborough University
7. Knutsson, Bodén and Lennblad, on the intake of a six-cylinder petrol engine as a source of sound, 12th International Congress on Sound and Vibration, core.ac.uk/download/357408124.pdf
8. D. Anderton, "I.C. engine combustion noise and methods for its reduction", Institute of Acoustics
9. "2TR-FE", australiancar.reviews/?p=52386
10. HiAce 2007, "Powertrain and performance", carexpert.com.au
11. "Toyota TR engine", Wikipedia
12. Simon Moore, "Wayside horn noise investigation", Proceedings of Acoustics 2012, Fremantle, table 8
13. Jones, Quindry and Rinkinen, "Summary report on emergency vehicle sirens", National Bureau of Standards, 1974
14. "CARLAcoustics: an open-source, modular approach to dynamic acoustic generation for the CARLA simulator", arXiv 2612.14923
15. Putra, Wong and Abdul Jalil, "Measurement of structure-borne noise from road input in a motor vehicle cabin", ASEAN Engineering Journal, 2014
16. F. R. Whear, "An investigation of the structurally induced acoustic field in a car passenger compartment", thesis, Oxford Brookes University, 1994, table 6.1
17. González González and Magnusson, "Impact of cavity modes on the acoustic environment of a bus cabin", thesis, Chalmers, 2022
18. Akın Oktav, "The effects of secondary components on the interior noise characteristics of automobiles", Journal of Vibroengineering, 2017
19. Shin, Cheong, Jung and Kang, on rattle and squeak in car interiors, Transactions of the Korean Society for Noise and Vibration Engineering, 2012
20. Özer, Terzioğlu and Öztürk, "Experimental evaluation on noise reduction performance of a motorcycle helmet", 2019, and Młyński and others as quoted there
21. "Toyota Hiace V (H200)", auto-data.net
22. "Toyota HiAce gets a V12 engine swap", motor1.com, 2022
23. "Toyota's new-generation HiAce hits the road", fullyloaded.com.au, 2019

24. "What is 'rev hang' and why do petrolheads hate it?", carthrottle.com
25. "Modern manual transmissions have a problem", motorauthority.com, on Jason Fenske of Engineering Explained
26. "Engine speed adaptive air bypass valve (dashpot) control", United States patent 4,453,514
27. "Decel (Elite)", Haltech's help pages, support.haltech.com
28. "Crossplane", Wikipedia
29. On what a plate that shuts at once does to the air and the petrol: United States patents 4,196,709 and 4,052,848
30. On the bang after the foot comes off, and what makes the mixture too rich to light: United States patent 4,098,241
31. On petrol that gathers on the walls of the intake: United States patent 3,795,230
32. "The air cut valve", on the Honda NTV650, rigacci.org
33. "Hydrocarbon oxidation in the exhaust port and runner of a spark ignition engine", thesis, Massachusetts Institute of Technology, dspace.mit.edu/handle/1721.1/35958
34. "Why do cars pop and bang? The science explained", engineerfix.com

The rule for rubbing is the one printed for petrol engines in many places, after J. B. Heywood's *Internal Combustion Engine Fundamentals*. The book itself wasn't opened for this. Here n is
taken at the speed of the pistons of an 86 mm stroke, so that a short engine that turns fast isn't charged too much; that step is this guide's own.

On making engine sounds in code: Baldan, Lachambre, Delle Monache and Boussard, "Physically informed car engine
sound synthesis for virtual and augmented environments", 2015 (core.ac.uk/download/53578982.pdf), whose pipes
that echo are the idea behind step 2; and Doerfler and Wyse, pulse trains through resonators, 2026 (arXiv 2603.09391).

That bangs should differ and the gas should hiss with them, not beside them, is also how Ange Yaghi's engine simulator (github.com/ange-yaghi/engine-sim, MIT) comes by its sound; it was read, and nothing was taken from it.

What stands here without a number (how a starter's teeth count, how a stall goes, that a fuel cut comes in off
the petrol) is common workshop knowledge, not looked up for this guide.
