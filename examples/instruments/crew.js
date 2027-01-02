// The crew of the page and what they play: a tune in six eighths, made up for this page, that grows from a quiet evening to a battle.
import { fiddle, fife, footStamps, hurdyGurdy, naturalTrumpet, ropeDrum, spanishGuitar, together } from "../../addons/fried-instruments.js";

/** All of them. `grain`: `{ bits, hold }` for how an old console would have had them. */
export const crewOf = (grain = {}) => together(hurdyGurdy(grain), fiddle(grain), fife(grain), ropeDrum(grain), spanishGuitar(grain), naturalTrumpet(grain), footStamps(grain));
/** Who is who, and which layers are theirs. */
export const PLAYERS = {
  gurdy: ["gurdy", "drone", "buzz"], fiddle: ["fiddle"], guitar: ["guitar", "strum"], drum: ["drum", "roll"], stamps: ["stamp"], fife: ["fife"], trumpet: ["trumpet"],
};
/** From which heat on each layer is there. What isn't named always is. */
export const HEAT = { guitar: [0, 0, 0.6, 0.75], buzz: [0.1, 0.25], stamp: [0.2, 0.3], fiddle: [0.25, 0.4], strum: [0.35, 0.45], drum: [0.45, 0.6], fife: [0.6, 0.75], roll: [0.75, 0.9], trumpet: [0.8, 0.95] };

// (Twelve steps to a bar. A line in eighths is easier on the eye, so each of its characters is given a second step.)
const eighths = (line) => line.replace(/[^ |]/g, "$&.");
// (What stands first finds its room first when all of them play: the drum is missed soonest.)
const LINES = {
  drum: "X...x. x.x.x. | X...x. x...xx | X...x. x.x.x. | X.x.x. X.xxxx",
  roll: "...... ...... | ...... ...... | ...... ...... | x..... x....- ",
  stamp: eighths("X.. x.. | X.. x.."),
  gurdy: eighths("7.7 5.3 | 0.2 3.5 | 7.a 9.7 | 5.. 2.. | 7.7 5.3 | 0.2 3.5 | 7.5 3.2 | 0.. ..- | c.c a.9 | 7.9 a.7 | 9.7 5.3 | 5.. 7.. | c.e f.e | c.a 9.7 | 5.7 3.2 | 0.. ..-"),
  drone: "0",
  buzz: eighths("x.. x.. | x.. x.x | x.. x.. | X.x x.x"),
  fiddle: eighths("jmj hfh | cef hfh | jmo ljl | hjh ehe | jmj hfh | cef hfh | jhj fef | c-c c.- | olo jlj | mlj hjl | ljh fhj | hjh efe | olo jlj | mlm ljl | hjh fec | c-c c.-"),
  guitar: eighths("07c fc7 | 07c fc7 | 5ch lhc | 7ej eje | 07c fc7 | 07c fc7 | aeh jhe | 07c fc7"),
  strum: eighths("X.x x.x | X.. x.x | X.x x.x | X.x X.x"),
  fife: eighths("0.- 0.3 | 5.3 2.0 | 7.5 3.5 | 2.. ..- | 0.- 0.3 | 5.3 2.0 | 5.3 2.3 | 0.. ..- | c.c a.9 | 7.9 a.7 | 9.7 5.3 | 5.. 7.- | c.e f.e | c.a 9.7 | 5.7 3.2 | 0.. ..-"),
  trumpet: "0...0. 7..... | 7...7. c..... | c...e. c...7. | 7..... .....- | 0...0. 7..... | 7...7. c..... | e...c. 7...7. | 0..... .....-",
};
/** `deck` is all of them; each player has a riff of its own, by its name, to be heard alone. */
export const RIFFS = {
  deck: LINES,
  ...Object.fromEntries(Object.entries(PLAYERS).map(([who, own]) => [who, Object.fromEntries(own.map((n) => [n, LINES[n]]))])),
};
