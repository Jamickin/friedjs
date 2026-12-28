// fried-card.js -- optional addon, a trial: a scene of models drawn in characters by the graphics card.
//
// fried-mesh works a picture out on one core of the processor, a character
// after another, and fried-grid puts it on a 2D canvas. Both take time by the
// character, so a big screen of small ones is slow. Here the card does all of
// it, in three steps: every triangle onto a picture with one point for each
// character (which face it shows, how far off), each of those points lit and
// turned into a character, its ink and its ground, and those painted.
//
//   import { createCardRenderer } from "./fried-card.js";
//   const card = createCardRenderer({ canvas });                    // null where there is no WebGL2: use fried-mesh and fried-grid
//   card.resize(cols, rows, cssWidth, cssHeight, devicePixelRatio); // as fried-grid's renderer
//   // each picture:
//   card.render({ camera, meshes, sun, ambient }, { look, backing, rules, small: { per: 3, from: 100 } });
//
// `camera`, `meshes`, `sun` and `ambient` are fried-mesh's own. What a game
// decides for a character in `pick`, its own JavaScript, can't run on a card:
// `rules` says it in numbers instead (see `render`). A canvas gives either a 2D
// picture or a card's, never first one and then the other, so the two
// renderers each need a canvas of their own.
//
// `card.draw(grid)` puts characters worked out elsewhere on the same canvas:
// only the painting is the card's then, and a game keeps its `pick`.
//
// So far: dark looks in colour (Scratchboard), no lamps, no `cull`, no emptied
// characters, no sprites.

import { drawGlyph, inkBand, SMALL } from "./fried-grid.js";
import { createCamera, tint } from "./fried-march.js";
import { RAMPS } from "./fried-look.js";

const cp = (c) => (typeof c === "number" ? c : c.codePointAt(0)), WIDE = 256, BANDS = 8, LONGEST = 32, FLOATS = 9;
const LINES = ["|", "-", "/", "\\", "_", "\u203e"];
const LOOK_FONT = "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";

// -- what the card runs ----------------------------------------------------------------------------------------

const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp usampler2D;\nprecision highp sampler2D;\n";
const WHOLE = HEAD + "void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }";

// 1. Which face each character shows. One point of this picture is one (small) character; row 0 is the top one.
const FACES = [HEAD + `
layout(location = 0) in vec3 at; layout(location = 1) in vec3 facing; layout(location = 2) in uvec3 who;
uniform vec3 eye, ahead, right, up; uniform vec3 lens;             // lens: across, down, and how near the eye things are cut off
flat out vec3 normal; flat out uvec3 what;
void main() {
  vec3 d = at - eye; float z = dot(d, ahead);
  gl_Position = facing == vec3(0.) ? vec4(2., 2., 2., 1.) : vec4(dot(d, right) * lens.x, -dot(d, up) * lens.y, z - 2. * lens.z, z);
  normal = dot(facing, d) > 0. ? -facing : facing;
  what = who;
}`, HEAD + `
flat in vec3 normal; flat in uvec3 what; uniform vec3 lens;
layout(location = 0) out uvec4 face; layout(location = 1) out uvec4 id;
void main() {
  gl_FragDepth = gl_FragCoord.w * lens.z;                          // (nearness, 1/z: what is far off keeps its order)
  face = uvec4(floatBitsToUint(normal), floatBitsToUint(1. / gl_FragCoord.w)); id = uvec4(what, 1u);
}`];

// Colours as fried-grid has them: whole numbers, 0 to 255, cut off and not rounded.
const COLOURS = `
ivec3 lit(ivec3 c, vec3 l) { return clamp(ivec3(vec3(c) * l + 1e-4), 0, 255); }
ivec3 mixed(ivec3 a, ivec3 b, float t) { return clamp(ivec3(vec3(a) * (1. - t) + vec3(b) * t + 1e-4), 0, 255); }
ivec3 even(ivec3 c) { return min(ivec3(252), (c + 2) & 252); }
int band(ivec3 c) {
  float y = dot(pow(vec3(c) / 255., vec3(2.2)), vec3(.2126, .7152, .0722)); int b = 0;
  for (int k = 1; k < 8; k++) if (y >= pow((float(k) * 32. - .5) / 255., 2.2)) b = k;
  return b;
}`;

// 2. Each character: its light, what the rules say, its glyph and ink, the ground behind it, and the lines.
const CHARACTERS = [WHOLE, HEAD + `
uniform usampler2D faces, ids, materials, ramps;
uniform int step_; uniform vec3 eye, ahead, right, up; uniform vec4 view;      // view: focal length, the middle across and down, a character's height over its width
uniform vec3 sun, sunlight, shade; uniform ivec3 ground, plain; uniform bool lines; uniform float crease, first; uniform int per; uniform bool small;
uniform float behind, evenly; uniform vec4 air; uniform vec4 veil; uniform vec4 beam[3]; uniform vec4 height; uniform uvec3 lift; uniform vec2 lifted; uniform float more; uniform int line[6];
layout(location = 0) out uvec4 ink; layout(location = 1) out uvec4 paper;
${COLOURS}
struct Spot { vec3 n; float z; uvec3 id; bool has; };
Spot spot(ivec2 p) { uvec4 f = texelFetch(faces, p, 0), i = texelFetch(ids, p, 0); return Spot(uintBitsToFloat(f.xyz), uintBitsToFloat(f.w), i.xyz, i.w != 0u); }
uvec4 material(uint k, int row) { return texelFetch(materials, ivec2(int(k) % ${WIDE}, int(k) / ${WIDE} * 2 + row), 0); }
ivec3 rgb(uint c) { return ivec3(int(c >> 16) & 255, int(c >> 8) & 255, int(c) & 255); }
int glyph(uint ramp, int k) { return int(texelFetch(ramps, ivec2(k, int(ramp)), 0).r); }
vec3 world(ivec2 p, float z) { vec2 s = (vec2(p) + .5 - view.yz) / view.x * z; return eye + ahead * z + right * s.x - up * s.y * view.w; }

// What lies behind a character: fried-backing's own sum.
ivec3 backed(ivec3 c, float tone, vec3 light) {
  if (behind == 0.) return ground;
  float t = floor(clamp(tone, 0., 1.) * 20. + .5) / 20., top = max(max(light.r, light.g), max(light.b, 1e-3));
  return even(mixed(plain, lit(c, light / top), min(1., behind * min(1.05, .16 + 1.3 * t))));
}
// Colour picked out of a dark ground: fried-look's own.
ivec3 shown(ivec3 c, float tone, vec3 light) { return lit(c, light * ((.2 + 1.55 * tone) / max(max(light.r, light.g), max(light.b, 1e-3)))) & 0xf8; }

// Whether b only lies farther because the flat face at a runs on away from the eye.
bool runsOn(Spot a, ivec2 p, Spot b, ivec2 q) {
  if (a.id.z == b.id.z) return true;
  if (dot(a.n, b.n) < .99) return false;
  float f = dot(a.n, ahead) * view.x, r = dot(a.n, right), u = dot(a.n, up) * view.w;
  float x = f + r * (float(p.x) + .5 - view.y) + u * (view.z - float(p.y) - .5), y = f + r * (float(q.x) + .5 - view.y) + u * (view.z - float(q.y) - .5);
  return abs(x / y * a.z - b.z) < b.z * .05;
}
bool farther(Spot a, ivec2 p, ivec2 way, ivec2 size) {
  ivec2 q = p + way; if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) return true;
  Spot b = spot(q); if (!b.has) return true;
  float by = b.z - a.z; if (by <= a.z * .02) return false;
  return material(b.id.x, 0).z != material(a.id.x, 0).z || (by > a.z * .12 && !runsOn(a, p, b, q));
}
int fold(Spot a, ivec2 q, ivec2 size, int across) {
  if (q.x >= size.x || q.y >= size.y) return -1;
  Spot b = spot(q); if (!b.has || b.id.z == a.id.z || b.id.y != a.id.y || dot(a.n, b.n) >= crease) return -1;
  vec3 l = cross(a.n, b.n); vec2 d = vec2(dot(l, right), -dot(l, up));
  if (abs(d.x) + abs(d.y) / view.w < 1e-9) return across;
  float w = abs(degrees(atan(d.y, d.x)));
  return w < 22.5 || w > 157.5 ? 1 : w > 67.5 && w < 112.5 ? 0 : d.x * d.y > 0. ? 3 : 2;
}
int ruled(Spot a, ivec2 p, ivec2 size) {
  int s = step_; bool l = farther(a, p, ivec2(-s, 0), size), r = farther(a, p, ivec2(s, 0), size), u = farther(a, p, ivec2(0, -s), size), d = farther(a, p, ivec2(0, s), size);
  if (l || r || u || d) { int x = int(r) - int(l), y = int(d) - int(u); return x != 0 && y != 0 ? (x * y > 0 ? 2 : 3) : x != 0 ? 0 : y > 0 ? 4 : y < 0 ? 5 : l && r ? 0 : 1; }
  if (crease > .9999) return -1;
  int k = fold(a, p + ivec2(s, 0), size, 0);
  return k >= 0 ? k : fold(a, p + ivec2(0, s), size, 1);
}

void main() {
  ivec2 size = textureSize(faces, 0), me = ivec2(gl_FragCoord.xy), p = me * step_ + step_ / 2;
  int flag = 0;
  if (per > 1) {
    // Whether the (big) character here shows something far off, or the bit of sky right over that: then small ones stand in its place.
    ivec2 big = small ? me / per * per + per / 2 : p; Spot b = spot(big); bool split = b.has && b.z >= first;
    if (!b.has && big.y + per < size.y) { b = spot(big + ivec2(0, per)); split = b.has && b.z >= first; }
    if (small && !split) discard;
    if (!small && split) flag = 128;
  }
  Spot a = spot(p);
  if (!a.has) { ink = uvec4(0u); paper = uvec4(uvec3(ground), uint(flag)); return; }
  uvec4 m = material(a.id.x, 0), m2 = material(a.id.x, 1); ivec3 colour = rgb(m.x), fg, bg; int g;
  if (m.w != 0u) { g = int(m.w); fg = mixed(colour, ivec3(255), .15) & 0xf8; bg = backed(colour, .6, vec3(1.)); }
  else {
    vec3 light = shade + sunlight * max(0., -dot(a.n, sun));
    float tone = 1. - exp(-dot(light, vec3(.3, .59, .11)) * 1.85), lamp = 0., grain = .5, z = a.z;
    bool mine = m.z >= lift.x && m.z < lift.y;
    if (m.z < lift.z) {
      // Grain that lies on the ground, in bigger patches farther off.
      vec3 w = world(p, z); float k = z < 13. ? 2.3 : 1.15 / exp2(max(0., floor(log2(z / 26.))));
      ivec2 c = ivec2(floor(w.xz * k)); int h = c.x * 374761393 + c.y * 668265263; h = (h ^ int(uint(h) >> 13)) * 1274126177; grain = float(uint(h ^ int(uint(h) >> 16)) >> 8) / 16777216.;
      if (beam[2].x > 0.) { vec2 d = w.xz - beam[0].xy; float f = dot(d, beam[0].zw), l = abs(d.x * beam[0].w - d.y * beam[0].z), wide = beam[1].x + f * beam[1].y; if (f > 1. && f < beam[2].x && l < wide && w.y < beam[1].z) lamp = (1. - f / beam[2].x) * min(1., (wide - l) / (1. + f * .06)); }
      if (air.y > 0. && z > air.x) tone *= 1. - air.z + air.z * exp(-(z - air.x) / air.y);
      if (lamp > 0.) tone *= 1. + beam[2].y * lamp;
      if (height.y > 0.) {
        float h = clamp((w.y - height.x) / height.y, -1., 1.), over = max(0., h), under = max(0., -h);
        tone *= 1. + over * .5 - under * .1; light *= vec3(1. + over * .25 - under * .55, 1. + over * .05 - under * .2, 1. - over * .4 + under * .75);
      }
    }
    if (mine) tone = lifted.x + lifted.y * tone;
    tone *= more;
    int last = int(m2.y) - 1;
    if (m2.z != 0u) {                                              // (ground: its characters come from its own grain)
      bg = backed(colour, tone * evenly, light); fg = shown(colour, tone * (.62 + .5 * fract(grain * 7.)), light); g = glyph(m2.x, min(last, int(grain * float(last + 1))));
    } else { bg = backed(colour, tone, light); fg = shown(colour, tone, light); g = glyph(m2.x, clamp(int(floor(tone * float(last) + .5 + (grain - .5) * .95)), 0, last)); }
    if (lines) { int k = ruled(a, p, size); if (k >= 0) { g = line[k]; fg = lit(colour, vec3(1.19)) & 0xf8; } }
  }
  if (veil.y > veil.x && a.z > veil.x) { float t = ceil(min(1., (a.z - veil.x) / (veil.y - veil.x)) * 6.) / 6.; fg = mixed(fg, ground, t) & 0xfc; bg = mixed(bg, ground, t) & 0xfc; }
  if (fg == bg) g = 0;
  int code = g == 0 ? 0 : g * ${BANDS} + band(fg);
  ink = uvec4(uvec3(fg), uint(code & 255)); paper = uvec4(uvec3(bg), uint(code >> 8 | flag));
}`];

// 3. The characters painted: of each point of the screen, which character it lies in, and how much ink the glyph has there.
const PAINT = [WHOLE, HEAD + `
uniform usampler2D inks, papers, smallInks, smallPapers; uniform sampler2D glyphs, smallGlyphs; uniform ivec4 cell, little; uniform int down;   // cell: wide, high, glyphs in a row of their picture
out vec4 colour;
ivec3 over(ivec3 b, ivec3 f, int a) { ivec3 d = f - b, up = b + (d * a + 127) / 255, less = b - max(ivec3(0), -d * a - 127) / 255; return ivec3(d.r < 0 ? less.r : up.r, d.g < 0 ? less.g : up.g, d.b < 0 ? less.b : up.b); }
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), down - 1 - int(gl_FragCoord.y)), c = p / cell.xy, o = p - c * cell.xy;
  uvec4 f = texelFetch(inks, c, 0), b = texelFetch(papers, c, 0); float a = 0.; int code;
  if (b.a >= 128u) { c = p / little.xy; o = p - c * little.xy; f = texelFetch(smallInks, c, 0); b = texelFetch(smallPapers, c, 0); code = int(f.a | (b.a & 127u) << 8); if (code > 0) a = texelFetch(smallGlyphs, ivec2(code % little.z, code / little.z) * little.xy + o, 0).r; }
  else { code = int(f.a | b.a << 8); if (code > 0) a = texelFetch(glyphs, ivec2(code % cell.z, code / cell.z) * cell.xy + o, 0).r; }
  colour = vec4(vec3(over(ivec3(b.rgb), ivec3(f.rgb), int(a * 255. + .5))) / 255., 1.);
}`];

// -- the renderer ------------------------------------------------------------------------------------------------

/**
 * null where the browser gives no WebGL2 (`canvas` has not been drawn on then, and can still be a 2D one).
 * canvas: the canvas itself, not one that was ever 2D. font, weight, fill: as fried-grid's renderer. makeCanvas: for glyphs
 * (Node). changed(): called when the card's memory was lost or is back, so that the page can draw some other way meanwhile, and when
 * a font has arrived. fonts: the FontFaceSet to listen to (the document's own; null for none).
 * @param {{ canvas: any, font?: string, weight?: string | number, fill?: number, makeCanvas?: (() => any) | null, changed?: (() => void) | null, fonts?: any }} options
 */
export function createCardRenderer({ canvas, font = LOOK_FONT, weight = "400", fill = 1, makeCanvas = null, changed = null, fonts = undefined }) {
  /** @type {WebGL2RenderingContext | null} */
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const newCanvas = makeCanvas || (() => document.createElement("canvas"));
  let cols = 0, rows = 0, cw = 0, ch = 0, dpr = 1, lost = false, on = null;
  const stats = { triangles: 0, calls: 0, moving: 0, held: 0 };

  function program([v, f], names) {
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("fried-card: " + gl.getShaderInfoLog(s)); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("fried-card: " + gl.getProgramInfoLog(p));
    const u = {}; for (const n of names) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }
  function texture() {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  // A picture of whole numbers to draw into, two of them side by side, and with `deep` one that keeps the nearest.
  function sheet(w, h, format, deep) {
    const a = texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); const b = texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const r = deep ? gl.createRenderbuffer() : null;
    if (r) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    return { a, b, f, r, w, h };
  }
  function fitSheet(old, w, h, format, deep = false) {
    if (old && old.w === w && old.h === h) return old;
    if (old) { gl.deleteTexture(old.a); gl.deleteTexture(old.b); gl.deleteFramebuffer(old.f); if (old.r) gl.deleteRenderbuffer(old.r); }
    return sheet(w, h, format, deep);
  }

  // Everything that lives in the card's memory: made at the start, and again after that memory was lost.
  function begin() {
    const C = {
      faces: program(FACES, ["eye", "ahead", "right", "up", "lens"]),
      chars: program(CHARACTERS, ["faces", "ids", "materials", "ramps", "step_", "eye", "ahead", "right", "up", "view", "sun", "sunlight", "shade", "ground", "plain", "lines", "crease", "first", "per", "small", "behind", "evenly", "air", "veil", "beam", "height", "lift", "lifted", "more", "line"]),
      paint: program(PAINT, ["inks", "papers", "smallInks", "smallPapers", "glyphs", "smallGlyphs", "cell", "little", "down"]),
      none: gl.createVertexArray(), slots: new Map([[32, 0], [0x2800, 0]]), listed: [], ramps: new Map(), rampTex: texture(), rampData: new Uint32Array(LONGEST * 64), rampDirty: true,
      mats: new Map(), matTex: texture(), matData: new Uint32Array(WIDE * 128 * 4), matCount: 0, matDirty: true,
      big: null, tiny: null, deep: null, cellsBig: null, cellsTiny: null,
      still: { vao: null, buf: null, room: 0, used: 0, serial: 0 }, moving: { vao: null, buf: null, room: 0, data: new Float32Array(0), ints: new Uint32Array(0) }, held: new WeakMap(), met: new WeakSet(),
    };
    gl.bindTexture(gl.TEXTURE_2D, C.rampTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32UI, LONGEST, 64);
    gl.bindTexture(gl.TEXTURE_2D, C.matTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, WIDE, 128);
    // (All three corners say the same, so any may speak for a triangle: on Windows the first one costs far less than the last.)
    const first = gl.getExtension("WEBGL_provoking_vertex"); if (first) first.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DITHER); gl.depthFunc(gl.GREATER);
    return C;
  }
  function buffer(room) {
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, room, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FLOATS * 4, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FLOATS * 4, 12); gl.vertexAttribIPointer(2, 3, gl.UNSIGNED_INT, FLOATS * 4, 24);
    return { vao, buf, room };
  }

  // -- glyphs: each once, in eight brightnesses, as fried-grid keeps them (a browser draws dark text thinner than light).
  function slotOf(c) { let s = on.slots.get(c); if (s === undefined) { on.slots.set(c, s = on.listed.push(c)); if (s > 4094) throw new Error("fried-card: more than 4,094 different glyphs"); } return s; }
  function atlas(old, w, h) {
    if (old && old.w === w && old.h === h && old.done === on.listed.length) return old;
    const row = Math.max(BANDS, Math.floor(2048 / w / BANDS) * BANDS), px = Math.max(4, Math.floor(Math.min(h * 0.86, w * 1.72) * fill)), high = Math.ceil((on.listed.length + 1) * BANDS / row) * h;
    let A = old;
    if (!A || A.w !== w || A.h !== h || A.high < high) { if (A) gl.deleteTexture(A.tex); A = { w, h, row, px, high: Math.max(high, h * 4), done: 0, tex: texture() }; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, row * w, A.high); }
    const c = newCanvas(); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }), much = new Uint8Array(w * h);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    for (; A.done < on.listed.length; A.done++) for (let b = 0; b < BANDS; b++) {
      const code = on.listed[A.done], shape = (code >= 0x2580 && code <= 0x2595) || (code >= 0x2800 && code <= 0x28ff) || (code >= 0x2500 && code < 0x2580), v = shape ? 255 : b << 5 | b << 2 | b >> 1;
      x.clearRect(0, 0, w, h); drawGlyph(x, code, 0, 0, v << 16 | v << 8 | v, { w, h, px, font, weight });
      const d = x.getImageData(0, 0, w, h).data; for (let i = 0; i < much.length; i++) much[i] = d[i * 4 + 3];
      const at = (A.done + 1) * BANDS + b; gl.texSubImage2D(gl.TEXTURE_2D, 0, at % row * w, Math.floor(at / row) * h, w, h, gl.RED, gl.UNSIGNED_BYTE, much);
    }
    c.width = c.height = 0;
    return A;
  }

  // -- what the models are made of
  function rampOf(r) {
    let k = on.ramps.get(r); if (k !== undefined) return k;
    k = on.ramps.size; if (k >= 64 || r.length > LONGEST) throw new Error(`fried-card: ${k >= 64 ? "more than 64 ramps" : "a ramp of more than " + LONGEST + " glyphs"}`);
    on.ramps.set(r, k); r.forEach((c, i) => { on.rampData[k * LONGEST + i] = slotOf(cp(c)); }); on.rampDirty = true;
    return k;
  }
  function materialOf(e) {
    const ramp = e.ramp || RAMPS.dense, lamp = e.emit ? cp((typeof e.emit === "object" && e.emit.ch) || "*") : 0, colour = e.color === undefined ? 0xb8b0a0 : e.color, id = typeof e.id === "number" ? e.id : 0;
    let same = on.mats.get(ramp); if (!same) on.mats.set(ramp, same = new Map());
    const key = (id * 0x200000 + lamp) * 0x1000000 + colour; let k = same.get(key); if (k !== undefined) return k;
    k = on.matCount++; if (k >= WIDE * 64) throw new Error("fried-card: too many different colours of model"); same.set(key, k);
    const o = (Math.floor(k / WIDE) * 2 * WIDE + k % WIDE) * 4, o2 = o + WIDE * 4; on.matData.set([colour, 0, id, lamp ? slotOf(lamp) : 0], o); on.matData.set([rampOf(ramp), ramp.length, ramp.flat ? 1 : 0, 0], o2); on.matDirty = true;
    return k;
  }
  // One model's triangles as the card reads them: for each corner its place, its facing, what it is made of, and which model and triangle it is of.
  function pack(e, F, U, at, number) {
    const { positions: P, normals: N } = e.mesh, n = P.length / 9, m = materialOf(e), serial = ++on.still.serial;
    for (let t = 0, o = at; t < n; t++) for (let k = 0, i = t * 9; k < 3; k++, i += 3, o += FLOATS) { F[o] = P[i]; F[o + 1] = P[i + 1]; F[o + 2] = P[i + 2]; F[o + 3] = N[t * 3]; F[o + 4] = N[t * 3 + 1]; F[o + 5] = N[t * 3 + 2]; U[o + 6] = m; U[o + 7] = serial; U[o + 8] = number + t; }
    return n * 3;
  }
  // A model seen in two pictures stays in the card's memory. One that is new each time (a car, put where it is now) goes over again.
  function keep(e) {
    const S = on.still, count = e.mesh.positions.length / 3, F = new Float32Array(count * FLOATS); pack(e, F, new Uint32Array(F.buffer), 0, S.used / 3);
    const size = FLOATS * 4, need = (S.used + count) * size;
    if (need > S.room) {
      const old = S.buf, b = buffer(Math.max(need, S.room * 2, 1 << 20));
      if (old) { gl.bindBuffer(gl.COPY_READ_BUFFER, old); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.ARRAY_BUFFER, 0, 0, S.used * size); gl.deleteBuffer(old); gl.deleteVertexArray(S.vao); }
      Object.assign(S, b);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, S.buf); gl.bufferSubData(gl.ARRAY_BUFFER, S.used * size, F);
    const at = { first: S.used, positions: e.mesh.positions }; S.used += count; on.held.set(e, at); stats.held = S.used / 3;
    return at;
  }
  const firsts = [], counts = [];
  function models(meshes) {
    firsts.length = counts.length = 0; let end = -1, tris = 0; const fresh = [];
    for (const e of meshes) {
      let at = on.held.get(e); tris += e.mesh.triangles;
      if (!at || at.positions !== e.mesh.positions) { if (!on.met.has(e)) { on.met.add(e); fresh.push(e); continue; } at = keep(e); }
      const n = e.mesh.triangles * 3; if (!n) continue;
      if (at.first === end) counts[counts.length - 1] += n; else { firsts.push(at.first); counts.push(n); }
      end = at.first + n;
    }
    let total = 0; for (const e of fresh) total += e.mesh.positions.length / 3;
    stats.triangles = tris; stats.moving = total / 3; stats.calls = firsts.length + (total ? 1 : 0);
    if (firsts.length) { gl.bindVertexArray(on.still.vao); for (let k = 0; k < firsts.length; k++) gl.drawArrays(gl.TRIANGLES, firsts[k], counts[k]); }
    if (total) {
      const M = on.moving; if (M.data.length < total * FLOATS) { M.data = new Float32Array(Math.ceil(total * 1.5) * FLOATS); M.ints = new Uint32Array(M.data.buffer); if (M.buf) { gl.deleteBuffer(M.buf); gl.deleteVertexArray(M.vao); } Object.assign(M, buffer(M.data.byteLength)); }
      let o = 0; for (const e of fresh) o += pack(e, M.data, M.ints, o * FLOATS, 0x80000000 + o / 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, M.buf); gl.bufferData(gl.ARRAY_BUFFER, M.data.byteLength, gl.STREAM_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, M.data, 0, total * FLOATS);
      gl.bindVertexArray(M.vao); gl.drawArrays(gl.TRIANGLES, 0, total);
    }
  }

  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const three = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

  /** The grid's size, as fried-grid's `resize`. */
  function resize(c, r, cssW, cssH, ratio = 1) {
    const w = Math.max(2, Math.floor(cssW * ratio / c + 1e-6)), h = Math.max(2, Math.floor(cssH * ratio / r + 1e-6));
    dpr = ratio;
    if (canvas.style) { canvas.style.width = (c * w / dpr) + "px"; canvas.style.height = (r * h / dpr) + "px"; }
    if (c === cols && r === rows && w === cw && h === ch) return false;
    cols = c; rows = r; cw = w; ch = h; canvas.width = c * w; canvas.height = r * h;
    return true;
  }

  // 3: the two sheets of characters onto the screen.
  function paint(per) {
    const { p, u } = on.paint;
    on.big = atlas(on.big, cw, ch); if (per > 1) on.tiny = atlas(on.tiny, cw / per, ch / per);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cols * cw, rows * ch); gl.useProgram(p); gl.bindVertexArray(on.none);
    const S = per > 1 ? on.cellsTiny : on.cellsBig, T = per > 1 ? on.tiny : on.big;
    [on.cellsBig.a, on.cellsBig.b, S.a, S.b, on.big.tex, T.tex].forEach((t, k) => bind(k, t));
    ["inks", "papers", "smallInks", "smallPapers", "glyphs", "smallGlyphs"].forEach((n, k) => gl.uniform1i(u[n], k));
    gl.uniform4i(u.cell, cw, ch, on.big.row, 0); gl.uniform4i(u.little, T.w, T.h, T.row, 0); gl.uniform1i(u.down, rows * ch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  /**
   * Draws a scene. Returns false where nothing could be drawn: the size isn't known yet, or the card's memory is lost.
   * scene: { camera, meshes, sun: { dir, col, power }, ambient, outline?, creases? }, as fried-mesh's.
   * options:
   *   look, backing   a dark look in colour, and the game's fried-backing setting
   *   ground          the colour behind everything (the look's)
   *   small           { per: 3, from: 100, more: 1 }: per x per small characters where a thing is at least that far off (per: odd,
   *                   and it has to divide a character's width and height); more: their tone, times this
   *   rules           what a `pick` would have said:
   *     from          ids below this have grain and what follows (all)
   *     evenly        the tone of flat ground's own colour behind its characters, times this (1)
   *     air           { from, over, keep }: evening air, tone down to `keep` with the distance
   *     veil          { from, to }: far things fade into `ground`
   *     beam          { at: [x, z], way: [x, z], reach, wide, spread, under, times }: headlights on what lies lower than `under`
   *     height        { at, over }: warm above the height `at`, blue below it, all of it at `over` metres
   *     lift          { from, to, least, times }: the tone of these ids is least + times * tone
   */
  function render(scene, { look, backing = null, ground = look.ground, small = null, rules = {} }) {
    if (lost || !cw) return false;
    if (!on) on = begin();
    const per = small && small.per > 1 && small.per % 2 && cw % small.per === 0 && ch % small.per === 0 ? small.per : 1, W = cols * per, H = rows * per, aspect = ch / cw;
    const cam = createCamera(scene.camera, { cols: W, rows: H, aspect }), near = Math.max(1e-6, Math.hypot(...scene.camera.look.map((v, i) => v - cam.pos[i])) * 1e-3);
    if (!on.lines) on.lines = LINES.map((c) => slotOf(cp(c)));
    on.deep = fitSheet(on.deep, W, H, gl.RGBA32UI, true); on.cellsBig = fitSheet(on.cellsBig, cols, rows, gl.RGBA8UI); if (per > 1) on.cellsTiny = fitSheet(on.cellsTiny, W, H, gl.RGBA8UI);
    const seen = (u) => { gl.uniform3fv(u.eye, cam.pos); gl.uniform3fv(u.ahead, cam.fw); gl.uniform3fv(u.right, cam.rt); gl.uniform3fv(u.up, cam.up); };
    // 1. Faces.
    gl.bindFramebuffer(gl.FRAMEBUFFER, on.deep.f); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferuiv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [0]);
    gl.useProgram(on.faces.p); seen(on.faces.u); gl.uniform3f(on.faces.u.lens, 2 * cam.focal / W, 2 * cam.focal / (H * aspect), near);
    models(scene.meshes);
    gl.disable(gl.DEPTH_TEST);
    // 2. Characters.
    if (on.matDirty) { on.matDirty = false; gl.bindTexture(gl.TEXTURE_2D, on.matTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, 128, gl.RGBA_INTEGER, gl.UNSIGNED_INT, on.matData); }
    if (on.rampDirty) { on.rampDirty = false; gl.bindTexture(gl.TEXTURE_2D, on.rampTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LONGEST, 64, gl.RED_INTEGER, gl.UNSIGNED_INT, on.rampData); }
    const { p, u } = on.chars, { sun = { dir: [0.38, -0.8, 0.46] }, ambient = [0.14, 0.14, 0.15] } = scene, { air, veil, beam, height, lift } = rules, power = sun.power === undefined ? 1 : sun.power;
    gl.useProgram(p); gl.bindVertexArray(on.none); seen(u);
    bind(0, on.deep.a); bind(1, on.deep.b); bind(2, on.matTex); bind(3, on.rampTex);
    gl.uniform1i(u.faces, 0); gl.uniform1i(u.ids, 1); gl.uniform1i(u.materials, 2); gl.uniform1i(u.ramps, 3);
    gl.uniform4f(u.view, cam.focal, W / 2, H / 2, aspect);
    gl.uniform3fv(u.sun, sun.dir); gl.uniform3fv(u.sunlight, tint(sun.col).map((v) => v * power)); gl.uniform3fv(u.shade, ambient);
    gl.uniform3iv(u.ground, three(ground)); gl.uniform3iv(u.plain, three(backing ? backing.flat : ground)); gl.uniform1i(u.lines, scene.outline === false ? 0 : 1); gl.uniform1f(u.crease, scene.creases === 0 ? 1 : Math.cos((scene.creases === undefined ? 40 : scene.creases) * Math.PI / 180));
    gl.uniform1f(u.behind, backing && backing.on ? backing.strength : 0); gl.uniform1f(u.evenly, rules.evenly === undefined ? 1 : rules.evenly);
    gl.uniform4f(u.air, air ? air.from : 0, air ? air.over : 0, air ? 1 - air.keep : 0, 0); gl.uniform4f(u.veil, veil ? veil.from : 0, veil ? veil.to : 0, 0, 0);
    gl.uniform4fv(u.beam, beam ? [...beam.at, ...beam.way, beam.wide, beam.spread, beam.under, 0, beam.reach, beam.times, 0, 0] : new Float32Array(12)); gl.uniform4f(u.height, height ? height.at : 0, height ? height.over : 0, 0, 0);
    gl.uniform3ui(u.lift, lift ? lift.from : 0, lift ? lift.to : 0, rules.from === undefined ? 0xffffffff : rules.from); gl.uniform2f(u.lifted, lift ? lift.least : 0, lift ? lift.times : 1);
    gl.uniform1i(u.per, per); gl.uniform1f(u.first, small ? small.from : 0); gl.uniform1iv(u.line, on.lines);
    for (const [S, step, tiny] of per > 1 ? [[on.cellsBig, per, 0], [on.cellsTiny, 1, 1]] : [[on.cellsBig, 1, 0]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.f); gl.viewport(0, 0, S.w, S.h); gl.uniform1i(u.step_, step); gl.uniform1i(u.small, tiny); gl.uniform1f(u.more, tiny && small.more ? small.more : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    paint(per);
    prove();
    return true;
  }
  // (Asked once: a card that refuses a step says so nowhere else, and the page would stay dark.)
  function prove() { if (on.proved) return; const e = gl.getError(); if (e && !gl.isContextLost()) throw new Error("fried-card: the card refused a step (0x" + e.toString(16) + ")"); on.proved = true; }

  // -- characters worked out elsewhere
  let bytes = [new Uint8Array(0), new Uint8Array(0)];
  function send(S, g, x, y, w, h, x0, y0) {
    const n = w * h * 4; if (bytes[0].length < n) bytes = [new Uint8Array(n), new Uint8Array(n)];
    const [A, B] = bytes, slots = on.slots; let was = -1, slot = 0, wasInk = -1, b = 0;
    for (let r = 0, o = 0; r < h; r++) for (let c = 0, i = (y + r) * g.cols + x; c < w; c++, i++, o += 4) {
      const k = g.ch[i], f = g.fg[i], p = g.bg[i];
      if (k === SMALL) { B[o + 3] = 128; continue; }
      if (k !== was) { was = k; slot = slots.get(k); if (slot === undefined) slot = slotOf(k); }
      if (f !== wasInk) { wasInk = f; b = inkBand(f); }
      const code = slot === 0 || f === p ? 0 : slot * BANDS + b;
      A[o] = f >> 16; A[o + 1] = f >> 8; A[o + 2] = f; A[o + 3] = code; B[o] = p >> 16; B[o + 1] = p >> 8; B[o + 2] = p; B[o + 3] = code >> 8;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, S.a); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, A); gl.bindTexture(gl.TEXTURE_2D, S.b); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, B);
  }
  /** Paints a fried-grid (as large as `resize` said), and with it fried-fine's small characters, as fried-grid's own renderer does. */
  function draw(grid, { small: fine = null } = {}) {
    if (lost || !cw || grid.cols !== cols || grid.rows !== rows) return false;
    if (!on) on = begin();
    const per = fine && fine.per > 1 && fine.grid && cw % fine.per === 0 && ch % fine.per === 0 ? fine.per : 1;
    on.cellsBig = fitSheet(on.cellsBig, cols, rows, gl.RGBA8UI); send(on.cellsBig, grid, 0, 0, cols, rows, 0, 0);
    if (per > 1) { on.cellsTiny = fitSheet(on.cellsTiny, cols * per, rows * per, gl.RGBA8UI); send(on.cellsTiny, fine.grid, 0, 0, fine.grid.cols, fine.grid.rows, fine.x * per, fine.y * per); }
    paint(per);
    return true;
  }

  const dot = new Uint8Array(4);
  const gone = (e) => { e.preventDefault(); lost = true; on = null; if (changed) changed(); }, back = () => { lost = false; if (changed) changed(); };
  if (canvas.addEventListener) { canvas.addEventListener("webglcontextlost", gone); canvas.addEventListener("webglcontextrestored", back); }

  // (A web font arrives after the first glyphs were drawn in whatever stood in for it: all of them once more.)
  const fontSet = fonts === undefined ? (typeof document !== "undefined" ? document.fonts : null) : fonts;
  const afresh = () => { if (on) for (const k of ["big", "tiny"]) { if (on[k]) gl.deleteTexture(on[k].tex); on[k] = null; } if (changed) changed(); };
  if (fontSet && fontSet.addEventListener) fontSet.addEventListener("loadingdone", afresh);

  return {
    resize, render, draw, stats,
    /** The card's memory is gone for now (a driver that restarted, a phone short of memory). It mends itself. */
    get lost() { return lost; },
    get cell() { return { w: cw / dpr, h: ch / dpr }; },
    /** Waits until the card has done all it was told, by asking for one point of the picture: for timing only, it holds the page up. */
    finish() { if (!lost) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); return dot; },
    /** Done with it: gives the card's memory back. */
    destroy() { if (canvas.removeEventListener) { canvas.removeEventListener("webglcontextlost", gone); canvas.removeEventListener("webglcontextrestored", back); } if (fontSet && fontSet.removeEventListener) fontSet.removeEventListener("loadingdone", afresh); on = null; lost = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); },
    /** What the browser calls the card. */
    get name() { const x = lost ? null : gl.getExtension("WEBGL_debug_renderer_info"); return lost ? "" : String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); },
  };
}
