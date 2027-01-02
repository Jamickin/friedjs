// A small consumer of fried-hulls and what goes with it in TypeScript: compiled by tests/fried-hulls.test.js, never run.
import { createHulls, FEELS, matter, rehearse, type Hulls, type HullEvent, type Ship } from "../../addons/fried-hulls.js";
import { bothSides, checkShip, readShip, type ShipList, type ShipPlan } from "../../addons/fried-shipyard.js";
import { ballDrag, createShots, SHOT } from "../../addons/fried-shot.js";
import { createHullMesh, createShotMesh } from "../../addons/fried-hulls-mesh.js";
import { createSea } from "../../addons/fried-sea.js";
import { createSeaMesh } from "../../addons/fried-sea-mesh.js";
const list: ShipList = { name: "box", hatches: [{ at: [1, 1, 0], area: 0.2 }], parts: [{ name: "keel", role: "keel", stuff: "oak", beam: [[0, 0, 0], [4, 0, 0]], wide: 0.1, high: 0.15 }, { role: "skin", stuff: "pine", mirror: true, panel: [[0, 0, 0], [4, 0, 0], [4, 1, 1], [0, 1, 1]], thick: 0.03 }, { stuff: "cast iron", block: [2, 1, 0], size: [1, 0.4, 0.4], lean: 0.6, color: 0x222222 }] };
const faults: string[] = checkShip(list).map((f) => f.says), plan: ShipPlan = readShip(list), sea = createSea(), hulls: Hulls = createHulls({ sea, ground: (x, z) => x - z, feel: FEELS.arcade, batch: 24 }), ship: Ship | null = hulls.launch(plan, { x: 2, toward: 40 }); rehearse(plan, { sea, times: 1 });
const shots = createShots(hulls), at = [-50, 3, 0]; shots.fire({ at, v: shots.aim(at, [0, 1, 0], { speed: 400 }), ...SHOT[24] }); shots.pace = 0.1; createShotMesh(shots, { trail: null, ramp: "#" }).draw({ pos: [0, 2, 9], fov: 40 }, { rows: 20 }, 0.5); shots.step(); hulls.set({ haste: 4 }).step();
if (ship) { const q = hulls.spot(ship, 1, 1, 0); if (q) hulls.blast(q.x, q.y, q.z, { powder: 20 }); hulls.pump(ship, 100); hulls.mend(ship); const p = hulls.partOf(ship, 0), t = hulls.tie(p, [0, 1, 0], -1, [9, 2, 0], { strong: 9e4 }); hulls.untie(t); const tons: number = ship.inside / 1000 + ship.strain + plan.floats; void tons; }
hulls.events.forEach((e: HullEvent) => e.what === "bump" && e.energy); const met = hulls.meet(0, 0, 0, 1, 0, 0); if (met) hulls.hurt(met.part, 0, 0, 0, 1, 0, 0, 9e3); hulls.add({ stuff: "oak", at: [0, 9, 0], half: [0.4, 0.4, 0.4], v: [1, 0, 0] });
const wood = createHullMesh(hulls, { colors: { oak: 0x8a5a32 }, paint: (p, h) => (h.hp[p] < 0.5 ? 0x552211 : null), ramp: "#+" }); wood.draw(0.5, (b) => b > 0).repaint(); createSeaMesh(sea, { skip: hulls.dry }); const n: number = wood.triangles + ballDrag(300) + matter("oak").heavy + bothSides(list.parts).length + faults.length; void n;
// @ts-expect-error a part is made of something
readShip({ parts: [{ block: [0, 0, 0], size: [1, 1, 1] }] });
// @ts-expect-error a panel has a thickness
readShip({ parts: [{ stuff: "oak", panel: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }] });
// @ts-expect-error there is no such feeling
hulls.set({ speed: 2 });
// @ts-expect-error there is no such shot
SHOT[5];
