// A small consumer of fried-raise and fried-wash in TypeScript: compiled by tests/fried-wash.test.js, never run.
import { raise, type Raise, type RaiseState, type Takeover } from "../../addons/fried-raise.js";
import { createWash, createWave, WASH_LOOK, type Wash } from "../../addons/fried-wash.js";
import { createSmooth } from "../../addons/fried-smooth.js";
declare const cover: HTMLElement;
const r: Raise = raise(cover, { parts: { code: 9 }, kept: true, shares: { code: 1, land: 2 }, say: (at: RaiseState) => `${at.percent} ${at.part ?? ""}` });
const wash: Wash = createWash({ ms: 500, from: { x: 1, y: 0 }, ink: [1, 2, 3], smooth: createSmooth(), still: () => false, paper: WASH_LOOK.paper });
r.work("land", async () => 3).then((n) => n.toFixed()); r.work("wave", () => wash.ready(cover)); r.over(() => cover.remove(), { by: wash.over, ms: 320 });
const fade: Takeover = (el, done) => { setTimeout(done, 100); return el.isConnected; }; r.over(() => {}, { by: fade }); wash.end(); wash.last?.slowest.toFixed();
const g = { cols: 9, rows: 9, ch: new Uint32Array(81), fg: new Uint32Array(81), bg: new Uint32Array(81) }, wave = createWave(9, 9, { pictures: 16, arrives: 0.5, leaves: 0.5 }); wave.step(0).draw(g, 0).cols.toFixed(); wave.edges(0).front.toFixed();
// @ts-expect-error
createWash({ colour: 3 });
// @ts-expect-error
r.over(() => {}, { by: () => "yes" });
