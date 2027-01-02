// A small consumer of fried-materials in TypeScript: compiled by tests/fried-materials.test.js, never run.
import { createMaterials, MATERIALS } from "../../addons/fried-materials.js";
import { FACTS, SOURCES } from "../../addons/fried-materials-facts.js";
const stuff = createMaterials({ driftwood: { like: "pine", density: 430, color: 0xaa9977 } }), part = stuff.part("oak", { wet: 0.5 });
(part.density + part.tough + stuff.ball("lead", 0.1).radius + stuff.body("rubber", 0.1).mass + stuff.lies("oak") + stuff.carries(MATERIALS.oak, { long: 2, wide: 0.3, thick: 0.05 })).toFixed(); stuff.names("wood").join().trim(); stuff.set("teak", { like: "oak" }).density.toFixed();
FACTS.oak.density.from.map((id) => SOURCES[id].title.trim()); MATERIALS["sea water"].density.toFixed();
// @ts-expect-error
MATERIALS.oak.density = 3;
// @ts-expect-error
stuff.carries("oak", { long: 2 });
