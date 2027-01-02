// A small consumer of fried-body in TypeScript: tests/fried-body.test.js has it compiled, it is never run.
import { createBodies, wing, BODY, FLYERS, HITTERS, slowed, type Flow, type WingShape, type Body, type Blow, type Seen, type Contact } from "../../addons/fried-body.js";
const mud = { bounce: 0.3, id: "mud" }, bodies = createBodies({ ground: { height: (x) => x * 0.1, surface: (x, b) => (b.vx > 3 ? mud : null) }, place: (x, y, b) => (x > 9 ? { gravity: 1.62, air: 0 } : null) });
const b: Body = bodies.add({ mass: 4, rim: Infinity, held: false }), seen: Partial<Seen> = {}, at: Partial<Contact> = {};
bodies.hit(b, { mass: 2 }, { speed: 30, dirX: 1, dirY: 1 }); bodies.step(); b.bounce += 0.05; const s = bodies.at(b, 0.5, seen); s.wide.toFixed();
if (bodies.crosses(b, { x: 1, y: 1, w: 2, h: 2 }, at)) bodies.strike(b, at as Contact, mud);
const c = bodies.split(b, { share: 0.4, size: false }); bodies.join(b, c); bodies.shove(b, 1, 2); slowed(BODY.mass[0], 1); createBodies({ ground: false });
const blow: Partial<Blow> = {}; bodies.hit(b, { ...HITTERS.bat, mass: 1.4 }, { dirX: 1 }, blow); const car = bodies.add({ ...HITTERS.car, x: -8 }); bodies.meet(car, b); bodies.meetAll((p, q, at) => p.landed + q.landed + at.kick); bodies.meetAll(null, (p, q) => p.mass + q.mass > 1); bodies.place(b, 1, 2).flattest.toFixed(); bodies.foot(b, 0.5).toFixed(); bodies.dent(b, 4); bodies.weigh(b, 6, { vx: 0 });
const ears: WingShape = { most: 1.2, stall: 0.5 }, flow: Flow = (tilt, speed, who) => tilt * speed * who.mass; const g = bodies.add({ ...FLYERS.glider, ...wing(ears), whirl: 0 }); ears.most! += 0.1; g.lift += 0.1; g.lift = flow; g.drag = 0.2; g.tail = 1; bodies.carries(g).toFixed(); bodies.add({ ...FLYERS.disc, y: 1.5 }).whirl -= 3; bodies.add(g);
const lake = createBodies({ rest: 0.5, ground: { surface: () => ({ tack: 3 }) }, place: () => ({ water: 2, thick: 900, flowX: 1, forceY: 5 }) }), crate = lake.add({ sides: 4, data: { id: 7 } }); lake.sleep(crate).lies = 1.57; if (crate.asleep) lake.wake(crate); lake.wake(); crate.wet.toFixed(); crate.data = 3; lake.crosses(crate, { x: 1, y: 1, w: 1, h: 1, vx: 2 }, at); blow.share?.toFixed();
createBodies({ view: "top", ground: { slope: (x, y) => [0, 0], surface: (x, y) => mud } });
// @ts-expect-error
bodies.add({ weight: 3 });
// @ts-expect-error
bodies.add({ lift: "much" });
// @ts-expect-error
createBodies({ view: "side", ground: { slope: (x, y) => [0, 0] } });
