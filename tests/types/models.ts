// Compiled by tests/types.test.js: a scene of models with everything that can be laid on it, as a page written in TypeScript has it.
import { createCardRenderer } from "../../addons/fried-card.js";
import { createFar } from "../../addons/fried-far.js";
import { sceneLight } from "../../addons/fried-light.js";
import { createLook } from "../../addons/fried-look.js";
import { createBacking } from "../../addons/fried-backing.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { createMaps, loadMaps, readObj } from "../../addons/fried-maps.js";
import { createMesh, createMeshRenderer, hideBehind, meshInfo, orbitCamera, readStl, stepAngle, writeStl, type Mesh, type MeshCell, type MeshModel, type MeshScene } from "../../addons/fried-mesh.js";
import { createPainter, type PainterWay } from "../../addons/fried-painter.js";
import { createReflections } from "../../addons/fried-reflections.js";
import { createShadows } from "../../addons/fried-shadows.js";

const set = (_x: number, _y: number, _ch: number, _fg: number, _bg: number) => {};
const grid = { cols: 8, rows: 4, n: 32, ch: new Uint32Array(32), fg: new Uint32Array(32), bg: new Uint32Array(32), set };
const own: Mesh = createMesh([0, 0, 0, 1, 0, 0, 0, 1, 0], { name: "a", uv: [0, 0, 1, 0, 0, 1] }), read: Mesh = readStl(writeStl(own), { up: "y" }), parts = readObj("").map((p): MeshModel => ({ mesh: p.mesh, id: p.name }));
const maps = createMaps({ size: 2 }), shadows = createShadows({ soft: 0.5 }), reflections = createReflections({ rain: 0.5 }), look = createLook("colour"), info = meshInfo(read), smooth = createSmooth();
const scene: MeshScene = { camera: orbitCamera(info, { yaw: stepAngle(2, { smooth }), cols: 8, rows: 4 }), meshes: [{ mesh: own, maps, color: 0xffffff, reflect: 0.5 }, { mesh: read, rest: own, ramp: ".:#", emit: { ch: "*" } }, ...parts], ...sceneLight(9), lights: [{ p: [0, 2, 0], col: 0xffb060, shadows: true }] };
const r = createMeshRenderer({ look, backing: createBacking() });
const shown: number = r.render(grid, scene, { shadows, reflections, steps: 0 }).hits;
createMeshRenderer({ pick: (c: MeshCell) => ({ ...look.cell({ ...c, ramp: [".", "#"] }), bg: 0 }) }).render(grid, scene, { before: r.depth, only: [1, 0] });
if (r.depth) hideBehind(grid, new Float32Array(32), r.depth, 0.1);
createFar([{ meshes: [{ mesh: own, color: 1 }] }]);
const card = createCardRenderer({ canvas: null });
card?.render({ camera: scene.camera, meshes: [{ mesh: own, maps }] }, { look, shadows, reflections });
void loadMaps(["brick_color.jpg"]).then((m) => m.ready());

// @ts-expect-error a picture isn't a fried-maps object
const wrong: MeshModel = { mesh: own, maps: { color: 1 } };
// @ts-expect-error nothing is drawn before the first picture
const early: Float32Array = r.depth;
// @ts-expect-error a scene needs a camera
r.render(grid, { meshes: [] });
void [shown, wrong, early];
const painter = createPainter({ canvas: null, cardCanvas: null, way: "auto", start: null, few: 8, found: (w) => w.length }), drawn: "card" | "processor" | "" = painter.render({ ...scene, meshes: [] }, { look, steps: 0, card: { small: { per: 3, from: 100 } }, then: (g) => g.set(0, 0, "a") }), ways: PainterWay[] = [painter.way, painter.now]; painter.resize(8, 4, 80, 40, 2); painter.way = "card"; void [drawn, ways, painter.known.card?.apart];
// @ts-expect-error there is no such way
painter.way = "gpu";
