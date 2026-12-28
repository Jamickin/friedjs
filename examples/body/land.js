// The world of the example: seven kinds of ground side by side, over and over. All a game has to tell fried-body is in `ground` and `place`.
const STRIP = [
  { id: "grass", name: "GRASS", long: 40, on: { bounce: 0.8, grip: 1, roll: 2 }, ink: [0x9fd35a, 0x7fb84a, 0x5f9038], under: [0x3f6a2a, 0x36521f, 0x5a4326, 0x4a3720], top: "\"';,", deep: ".:, " },
  { id: "ice", name: "ICE", long: 40, on: { bounce: 0.9, grip: 0.08, roll: 0.3 }, ink: [0xffffff, 0xd8f4ff, 0xa6dcf4], under: [0x8cc8e6, 0x6aaed4, 0x4c8cb8, 0x376f98], top: "-=_-", deep: "/ - " },
  { id: "mud", name: "MUD", long: 40, on: { bounce: 0.35, grip: 1.4, roll: 6, stick: 2 }, ink: [0xc08a52, 0xa06f3e, 0x845a30], under: [0x6a4524, 0x5a3a1e, 0x4a2f18, 0x3c2613], top: "~=~-", deep: "o. ~" },
  { id: "rubber", name: "RUBBER", long: 40, on: { bounce: 1.7, grip: 1.2 }, ink: [0xffd84a, 0xf4b52e, 0xd8921c], under: [0xb83a2c, 0x9a2d24, 0x7c231d, 0x5e1a17], top: "====", deep: "|X| " },
  { id: "hills", name: "HILLS", long: 60, on: { bounce: 1, grip: 1 }, ink: [0xe6d3a8, 0xc9b184, 0xa89066], under: [0x8a7350, 0x755f41, 0x604e35, 0x4c3e2a], top: "^.'^", deep: "#.: " },
  { id: "belt", name: "BELT", long: 40, on: { bounce: 0.8, grip: 1.3, vx: 6 }, ink: [0xdde4ea, 0x9aa7b2, 0x6d7a86], under: [0x3a434c, 0x2e363e, 0x242b32, 0x1b2127], top: ">>  ", deep: "O   " },
  { id: "moon", name: "THE MOON", long: 80, on: { bounce: 0.9, grip: 0.8, roll: 2 }, ink: [0xf2f0e6, 0xcfccc0, 0xa9a69b], under: [0x86837a, 0x6e6b63, 0x57554e, 0x43413c], top: ".-.o", deep: "o . " },
];
let far = 0; for (const z of STRIP) { z.on.zone = z; z.from = far; far += z.long; }
export const LONG = far, ZONES = STRIP, MOON = Object.freeze({ gravity: 1.62, air: 0 });

const within = (x) => (x < 0 ? 0 : x % LONG);
export function zoneAt(x) { const at = within(x); let i = STRIP.length - 1; while (i > 0 && at < STRIP[i].from) i--; return STRIP[i]; }
export const height = (x) => { const z = zoneAt(x); return z.id === "hills" ? 1.4 * (1 - Math.cos(((within(x) - z.from) * Math.PI) / 10)) : 0; };
export const surface = (x) => zoneAt(x).on;
export const place = (x) => (zoneAt(x).id === "moon" ? MOON : null);
