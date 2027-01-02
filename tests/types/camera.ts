// A small consumer of fried.camera in TypeScript: compiled by tests/fried-camera.test.js, never run.
import { createGameCamera, createCameraHands, type GameCamera, type CameraHands } from "../../addons/fried.camera.js";
import { createSmooth } from "../../addons/fried-smooth.js";
import { createMeshRenderer } from "../../addons/fried-mesh.js";
import { createMapView } from "../../addons/fried-atlas.js";
const cam: GameCamera = createGameCamera({ x: 1, z: 2, near: 3, far: 300, tilt: 40, within: [0, 0, 9, 9], ground: (x, z) => x + z, pick: () => null, smooth: createSmooth() });
const ship = { x: 1, y: 2, z: 3, r: 9, yaw: 0.5 }; cam.size(360, 600); cam.go(ship, { away: 9, done: (there) => void there }).shake(1, { ...ship, reach: 30 }); cam.follow(() => ship, { yaw: () => ship.yaw, keep: true }); cam.frame([ship, ship], { pad: 9 }).room({ bottom: 90 });
if (cam.step(1 / 60)) createMeshRenderer().render({ cols: 1, rows: 1, set() {} }, { camera: cam.camera }); cam.near = 2; cam.calm = true; cam.back(); const v = cam.view(); cam.put(v, v);
const hands: CameraHands = createCameraHands(cam, { strength: 1.5, takes: (p) => p.y > 9, onTap(p) { cam.under(p.x, p.y)?.x.toFixed(); } }); hands.set.tilt = false; hands.attach({})();
const flat = createGameCamera({ flat: "up", x: 3, y: 4, unit: 2, near: 30, far: 1 }); flat.toMap(createMapView({ cols: 9, rows: 9, smooth: 1 })).turn.toFixed(); flat.edge().unit.toFixed();
// @ts-expect-error
createGameCamera({ nearest: 3 });
// @ts-expect-error
cam.away = 3;
