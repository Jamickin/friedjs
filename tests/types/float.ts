// A small consumer of fried-float in TypeScript: compiled by tests/fried-float.test.js, never run.
import { createFloat, SEA, type Floats, type Room } from "../../addons/fried-float.js";
const sea = createFloat({ level: (x) => Math.sin(x), flow: (x, y, out) => { out.x = 1; out.y = 0; }, thick: 1025 }), room: Room = { points: [0, 0, 1, 0, 1, 1, 0, 1], deep: 2 };
const raft: Floats = { x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0, mass: 100, turns: 20, cx: 0, cy: 0, shapes: [{ points: [0, 0, 1, 0, 1, 1], deep: 1 }], rooms: [room] };
sea.push([raft], 1 / 60).at(3).toFixed(); sea.hole(room, 0.5, 0).x1.toFixed(); sea.air(raft).toFixed(); sea.level = 2; sea.lies(SEA.thick).toFixed(); if (raft.borne) raft.borne = false;
// @ts-expect-error
createFloat({ waves: 3 });
