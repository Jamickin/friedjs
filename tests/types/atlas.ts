// A small consumer of fried-atlas in TypeScript: tests/fried-atlas.test.js has it compiled, it is never run.
import { createAtlas, createMapView, SORTS, type AtlasCell, type MapLook } from "../../addons/fried-atlas.js";
import { mapSign, plain, streets } from "../../addons/fried-atlas-looks.js";
import { drawTilted } from "../../addons/fried-atlas-tilt.js";
import { createMinimap } from "../../addons/fried-minimap.js";
const grid = { cols: 9, rows: 9, ch: new Uint32Array(81), fg: new Uint32Array(81), bg: new Uint32Array(81), set(x: number, y: number, ch: number | string, fg: number, bg?: number) {} };
const mine: MapLook = { ground: 0, ink: 0xffffff, cell(c: AtlasCell) { c.ch = mapSign(c) || "."; c.fg = c.sort === SORTS.water ? 0x4080ff : 0x808080; } };
const atlas = createAtlas({ size: [0, 0, 90, 90], stuff: (x, y) => (x > y ? "sea" : "lawn"), height: (x, y) => x + y }, { look: mine, as: { crumb: null, tarmac: "road" }, backing: { on: false } });
const view = createMapView({ box: atlas.box, cols: 9, rows: 9, smooth: true }); view.zoom(2).pan(1, 0); view.turn = 90;
const done: boolean = atlas.draw(grid, view, { marks: [{ x: 1, y: 2, turn: 90 }], names: true }); atlas.look = streets({ night: done, colors: { water: 0 } });
const mini = createMinimap(atlas, { cols: 9, rows: 9, round: true, up: "ahead" }); if (mini.at(1, 2, 90)) mini.draw(grid); createMinimap({ size: [0, 0, 1, 1] }, { look: plain(), tiles: 2 }).hit(1, 1)?.length;
drawTilted(grid, atlas, view, { tilt: 40 }).at(1, 1)?.length;
// @ts-expect-error
createAtlas({ size: [0, 0, 1, 1] }, { look: plain(), as: { tar: "raod" } });
// @ts-expect-error
createMinimap(atlas, { up: "south" });
