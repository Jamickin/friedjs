// Compiled by tests/types.test.js with tsc --strict: a small app written the
// way a TypeScript consumer (Pivot) uses fried, so the type files can't
// drift into something that doesn't type-check.
import { action, createRoot, css, effect, island, state, store, ui, type VNode } from "../../types/fried.js";
import { createLighting, dayAt, sceneLight, type Mover } from "../../addons/fried-light.js";
import { createRelief } from "../../addons/fried-relief.js";
import { currentRoute, href, matchRoute, navigate, routeByPath } from "../../types/fried-router.js";

const draft = state("");
const notes = store({ list: [] as string[] });
const add = action("add", (text: string) => { notes.list = [...notes.list, text]; });
const cls = css({ row: "display:flex", "row:hover": "opacity:.8" });

function list(): VNode {
  return ui("ul", { class: cls.row }, notes.list.map((n, i) => ui("li", { key: i }, [n])));
}
function page(): VNode {
  return ui("main", {}, [
    ui("input", { value: draft.value, oninput: (e: Event) => { draft.value = (e.target as HTMLInputElement).value; } }),
    ui("button", { onclick: () => add(draft.value) }, ["Add"]),
    island("list", list),
    ui("a", { href: href("/day/2026-12-21") }, ["Day"]),
  ]);
}
routeByPath({ base: "/f" });
const root = createRoot(page, document.body);
const stop = effect(() => { void currentRoute.value; });
const m = matchRoute({ "/day/:date": ({ params }) => ui("p", {}, [params.date]) }, "/day/2026-12-21");
if (m) navigate(m.path, { replace: true });
stop();
root.destroy();

const L = createLighting(4, 2, { aspect: 2 }), cells = { cols: 4, rows: 2, n: 8, ch: new Uint32Array(8), fg: new Uint32Array(8), bg: new Uint32Array(8), mine: true };
const walkers: Mover[] = [{ x: 1, foot: 1 }];
const same: boolean = L.stands(3, 1).paint(cells, { hour: 9, movers: walkers, lamps: [{ x: 1, y: 1, color: 0xffb060 }], keep: [0, 1], inset: [0, 0] }).mine;
const [red]: number[] = L.lightAt(0, 0);
L.paint(cells, { day: { ...dayAt(18), high: 0.3 } });
L.slide(2, 0).paint(cells, { inset: [0, 0] });
void [same, red, L.daylight({ ...dayAt(6), view: [0, 0, 9, 4] }).cells, L.day?.r[0]];

const R = createRelief({ ...cells, filled: new Uint8Array(8) }, { rim: 3 }), shone = R.light({ ...sceneLight(9, { front: true, glow: 1 }), steps: 0, tones: [0.5, [1, 1, 0.9], { to: 0xffffff, much: 0.35 }], lamps: [{ x: 1, y: 1 }, { dir: [0, 1, 0], color: 0xff7020 }], pick: (c, light, tone, lit) => (tone > 0.5 ? lit : c + light[0]) });
const own: boolean = shone.mine;
R.into(L, 1, 0).point({ x: 0, y: 0 });
void [own, shone.bg[0], R.update().own[0]];
import { createWorld, type MapData, type Piece } from "../../addons/fried-world.js";
import { createZones } from "../../addons/fried-zones.js";
import { createEdit, fromText, toText } from "../../addons/fried-world-edit.js";
const street: MapData = { fried: "map 1", form: "side", size: [0, 100], kinds: { taxi: { w: 9, h: 4 } }, props: [{ id: "a", kind: "taxi", x: 4 }], zones: [{ id: "z", at: [5, 0, 9], r: 4, holds: [["taxi", 1]], spot: { where: "ahead", up: [1, 2] } }] };
const world = createWorld(street, { kinds: { taxi: { draw: () => 1 } } }), edits = createEdit(street, { world }), zoned = createZones(world, { odds: (z, n) => (z.id === "z" && n > 1 ? 1 : undefined) });
const pieces: Piece[] = world.walker({ reach: 9 }).move(3).came, high: number = world.height(3) + world.between(0, 9)[0].ground;
for (const e of zoned.step(0.1, { x: 1 })) if (e.type === "come") zoned.done(e.id ?? "");
void [pieces, high, edits.place("taxi", { x: 9 }), fromText(toText(edits.map)).problems];
import { createNet, type Join } from "../../addons/fried-streets.js";
import { createBlocked, type Hit } from "../../addons/fried-blocked.js";
import { kerb, nearestOn } from "../../addons/fried-shape.js";
const town: MapData = { fried: "map 1", size: [0, 0, 9, 9], kinds: { house: { w: 3, h: 3, solid: true }, tree: { w: 1, solid: "round" } }, lines: [{ id: "m", wide: 2, verge: [1, 0], oneWay: true, level: 1, up: [0, 3], points: [[0, 0], [9, 0]] }, { id: "c", circle: { at: [4, 4], r: 2, way: "right" } }],
  props: [{ id: "h", kind: "house", poly: [[1, 4], [3, 4], [2, 6]], floors: 2 }, { id: "t", kind: "tree", along: "m", s: 3, side: "left", off: 1 }], areas: [{ id: "yard", box: [5, 5, 6, 6], open: true }],
  rules: [{ id: "d", path: { kind: "drive", wide: 1, gate: "gate" }, beside: { kind: "house", to: 9 } }], zones: [{ id: "stop", along: "m", from: 1, to: 4, holds: "tree", wake: 9, unseen: 3, spot: { where: "kerb", side: "near", off: 1 } }] };
const land = createWorld(town, { locked: { heights: { ground: { at: (x: number, y: number) => x + y } } } }), net = createNet(land, { within: 1 }), joins: Join[] = net.joins, hit: Hit | null = createBlocked(land, { solid: (k) => k.solid }).at(1, 2, 3);
void [joins[0]?.arms[0].line.name, hit?.deep, net.cross("m", 1)?.name.length, land.stand(1, 2, 3), land.road(1, 2, 3, null, 1)?.past, land.walker().move(1, 2, 0.5).left, kerb(town.lines![0] as any, 3)?.turn, nearestOn(net.joins[0]?.arms[0].line, 1, 2)?.left];
// fried-loop: a blow
import { createLoop, IMPACTS, type Impact, type Loop } from "../../addons/fried-loop.js";
const blow: Impact = { ...IMPACTS.heavy, still: 0.14 };
const looped: Loop = createLoop({ step: 1 / 60, reducedMotion: false, update(dt, time) { if (time > 1 && dt > 0) looped.impact(blow); }, render(alpha, frameDt) { alpha.toFixed(frameDt); } });
const felt: boolean = looped.start().once(2).impact(null) || looped.impact(); looped.now.toFixed(looped.pace); void felt;
// @ts-expect-error a name that isn't one
looped.impact({ stil: 1 });
