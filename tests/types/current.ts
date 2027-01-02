// A small consumer of fried-current in TypeScript: compiled by tests/fried-current.test.js, never run.
import { arrow, createCurrent, KINDS } from "../../addons/fried-current.js";
const current = createCurrent({ parts: [{ kind: "stream", flowX: 2 }, { kind: "tide", period: 30, high: 1 }], bed: (x) => -x }), whirl = current.add({ kind: "swirl", speed: 3 }), { at } = current;
const o = at(1, 2); arrow(o.x, o.y).length.toFixed(); current.step(0.1).drift([{ x: 1, y: 2, ch: "." }], 0.1)[0].ch.length.toFixed(); current.high.toFixed(); current.remove(whirl); KINDS.length.toFixed(); if (whirl.kind === "swirl") whirl.pull = 2;
// @ts-expect-error
current.add({ kind: "swirl", wide: 3 });
