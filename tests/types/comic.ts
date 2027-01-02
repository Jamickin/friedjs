// A small consumer of fried-board, fried-pops, fried-comic and fried-rings in TypeScript: compiled by tests/fried-comic.test.js, never run.
import { createBoard, createPins, createSigns, type Board } from "../../addons/fried-board.js";
import { createPops, createTrails } from "../../addons/fried-pops.js";
import { createComic, type OwnWords } from "../../addons/fried-comic.js";
import { createRings } from "../../addons/fried-rings.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { createSolids } from "../../addons/fried-solid.js";
import { createBreaks } from "../../addons/fried-break.js";
import { createElements } from "../../addons/fried-elements.js";
import { createMaterials } from "../../addons/fried-materials.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
const board: Board = createBoard({ canvas: {}, smooth: createSmooth(), loud: 0.5 }), camera = { pos: [0, 4, 9], look: [0, 0, 0] }, words: OwnWords = { hit: { oak: ["thock"], wood: { color: 0xffffff } }, splash: false };
const comic = createComic(board, { words, rules: { big: 3 }, materials: createMaterials() }), solids = createSolids(), breaks = createBreaks(solids), fire = createElements(8, 8);
solids.step(comic.touch); breaks.step(comic.broke); comic.moves(solids.list); comic.water(solids.list, "honey"); comic.fire(fire, (x, y) => ({ x, y: -y })); const shown: boolean = comic.happens("hit", 0, 0, 0, 40, "oak"); comic.shot(solids, 0, 0, 0, 1e5); comic.fly(solids, 1, 0, 0);
const pops = createPops(board, { words: { HIT: { color: 1, way: "ring" } } }), id: number = createTrails(board).start("BOOM", 0, 0, null, { stretch: "O", size: 2 }); pops.add("HIT", 1, 2, 3, { size: shown ? id : 2 }); createPins(board).put(0, 1, 2); createSigns(board).put("SCORE", 4, 4, 1, 0xffffff, "right", 120);
const rings = createRings({ kinds: { mine: { dashes: 3 } } }); rings.put("a", 0, 0, 0, 4, "mine"); board.look(camera); board.draw(1); createMeshRenderer().render({ cols: 8, rows: 4, set() {} }, { camera, meshes: rings.draw(camera, { cols: 8, rows: 4 }, 1) });
// @ts-expect-error there is no such way to move
pops.add("HIT", 1, 2, 3, { way: "spin" });
// @ts-expect-error its width is the picture's
board.width = 4;
