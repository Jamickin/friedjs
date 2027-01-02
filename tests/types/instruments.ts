// A small consumer of fried-instruments with fried-riff in TypeScript: compiled by tests/fried-instruments.test.js, never run.
import { fiddle, footStamps, hurdyGurdy, naturalTrumpet, ropeDrum, spanishGuitar, together, TRUMPET_NOTES, type Instrument } from "../../addons/fried-instruments.js";
import { createBand } from "../../addons/fried-riff.js";
import { createSound } from "../../addons/fried-sound.js";
const second: Instrument<"second"> = fiddle({ name: "second", up: -5, vol: 0.1 }), crew = together(hurdyGurdy({ turn: 4, bits: 5, hold: 2 }), ropeDrum(), spanishGuitar({ chord: [0, 3, 7] }), second, footStamps(), naturalTrumpet());
const sound = createSound({ sounds: crew.sounds, voices: 24 }), layers = { ...crew.layers, buzz: { ...crew.layers.buzz, heat: [0.2, 0.4] as const } };
const band = createBand(sound, { layers, riffs: { deck: { gurdy: "0.3-", drone: "0", second: "7", trumpet: TRUMPET_NOTES } }, heat: 0.2 });
band.set({ heat: 0.5, layers: { second: 0.5 } }, "beat"); const now: number = band.heat; sound.play("drum", { long: now, slide: { pitch: 0.5, over: 0.1 } });
// @ts-expect-error there is no such layer
band.set({ layers: { tuba: 1 } });
// @ts-expect-error a drum has no pitch to move
ropeDrum({ up: 3 });
