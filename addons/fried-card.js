// fried-card.js -- optional addon: a scene of models drawn in characters by the graphics card.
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
//   // each picture; false where this one couldn't be drawn: draw it the other way, and ask again at the next one
//   card.render({ camera, meshes, sun, ambient }, { look, backing, rules, small: { per: 3, from: 100 }, behind: sky, layer: { meshes: car }, over: words });
//
// It is for desktops. Phones and machines without WebGL2 keep fried-mesh and
// fried-grid, so a game that uses this has both, and a canvas for each: one
// gives either a 2D picture or a card's, never first one and then the other.
//
// `camera`, `meshes`, `sun`, `lights` and `ambient` are fried-mesh's own. What a
// game decides for a character in `pick`, its own JavaScript, can't run on a
// card: `rules` says the usual things in numbers (see `render`), and what is
// left goes into a few lines in the card's own language:
//
//   createCardRenderer({ canvas, pick: `
//     uniform float haze;
//     void pick(inout Cell c) { c.haze = vec4(58., 34., 48., 1. - exp(-c.depth * haze)); }` });
//   card.render(scene, { look, rules: { own: { haze: 0.004 } } });
//
// Cell: tone, light (r, g, b), colour (0 to 255), grain (0 to 1), depth (along
// the line of sight), at (in the world), facing, id, ramp (card.ramp(list)
// gives a list's number), ground (one that takes its characters from its own
// grain), small, shines; and to write: haze (a colour, 0 to 255, and how much
// of it) and glyph (card.glyph("=") gives a character's number; -1 leaves it).
//
// Over the scene go, in this order: `blur` (speed, smeared), `layer` (models that
// stay sharp, hidden by what stands before them) and `over` (a fried-grid: words,
// smoke; with `at`, how far off each character is, the card hides the ones that
// something stands in front of). All on one canvas, nothing copied.
//
// What lies where is on the card, and to ask it holds the page up. With `ask:
// true` it comes by itself, a picture or two later: `card.last` holds depth and
// ids of a picture that was, with the eye it was seen by, and `card.hides([x, y,
// z])` says from it whether something stands before a spot.
//
// A browser may take a card away for a moment, and a card may refuse something.
// Then `render` gives false for that picture and goes on at the next one it can.
// It throws only where asking again is no use. `card.trouble` says what it was:
// `say`, a sentence for the page, and `more`, all there is to know, to copy.
//
// `card.draw(grid)` puts characters worked out elsewhere on the same canvas:
// only the painting is the card's then, and a game keeps its `pick`.

import { drawGlyph, inkBand, luma, SMALL, TRANSPARENT } from "./fried-grid.js";
import { createCamera, lightOf, tint } from "./fried-march.js";
import { RAMPS } from "./fried-look.js";

const cp = (c) => (typeof c === "number" ? c : c.codePointAt(0)), WIDE = 256, BANDS = 8, LONGEST = 32, LISTS = 256, FLOATS = 9, MOST = 32, ROW = 1024, GLYPHS = 2046, NOBODY = 0xffffffff;
const LINES = ["|", "-", "/", "\\", "_", "\u203e"], LOOK_FONT = "'JetBrains Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";
const said = new Set();
function warnOnce(text) { if (!said.has(text)) { said.add(text); console.warn("fried-card: " + text); } }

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

// A character as it is kept: two whole numbers, its ink and its ground, each red, green, blue and eight bits more (the glyph's number, and marks).
// (One picture of both and not two: a browser on Windows makes a step that draws on two pictures twice over.)
const PAIR = `
uvec4 apart4(uint v) { return uvec4(v & 255u, v >> 8 & 255u, v >> 16 & 255u, v >> 24); }
uint whole4(ivec3 c, uint a) { return uint(c.r) | uint(c.g) << 8 | uint(c.b) << 16 | a << 24; }`;

// Colours as fried-grid has them: whole numbers, 0 to 255, cut off and not rounded.
const COLOURS = `
ivec3 lit(ivec3 c, vec3 l) { return clamp(ivec3(vec3(c) * l + 1e-4), 0, 255); }
ivec3 mixed(ivec3 a, ivec3 b, float t) { return clamp(ivec3(vec3(a) * (1. - t) + vec3(b) * t + 1e-4), 0, 255); }
ivec3 even(ivec3 c) { return min(ivec3(252), (c + 2) & 252); }
ivec3 rgb(uint c) { return ivec3(int(c >> 16) & 255, int(c >> 8) & 255, int(c) & 255); }
float luma(ivec3 c) { return dot(vec3(c), vec3(.299, .587, .114)) / 255.; }
float top(vec3 l) { return max(max(l.r, l.g), max(l.b, 1e-3)); }
int band(ivec3 c) {
  float y = dot(pow(vec3(c) / 255., vec3(2.2)), vec3(.2126, .7152, .0722)); int b = 0;
  for (int k = 1; k < 8; k++) if (y >= pow((float(k) * 32. - .5) / 255., 2.2)) b = k;
  return b;
}`;

// The looks, fried-look's own sums. kind: 0 light on a dark ground, 1 one amber gun, 2 ink on paper, 3 colour on paper. (Written into the step, so that only the
// look in use is in it: a browser on Windows takes seconds over a long step, and twice the length takes it four times as long.)
const LOOK = (kind) => `
const int kind = ${kind}; uniform ivec3 pen; uniform float sheet; uniform ivec3 plain; uniform float behind;
ivec3 amber(float t) { return t < .5 ? mixed(ivec3(58, 28, 2), ivec3(255, 176, 0), max(0., t) * 2.) : mixed(ivec3(255, 176, 0), ivec3(255, 243, 208), min(1., (t - .5) * 2.)); }
ivec3 inked(ivec3 c, float t) {
  float m = float(c.r + c.g + c.b) / 3.; ivec3 s = clamp(ivec3(floor(m + (vec3(c) - m) * 1.3 + .5)), 0, 255);
  float l = luma(s), want = (.2 + .36 * clamp(t, 0., 1.)) * sheet; return (l > want ? lit(s, vec3(want / l)) : s) & 0xfc;
}
ivec3 surface(ivec3 c, float t, vec3 l) {
  if (kind == 3) return inked(lit(c, l / top(l)), t);
  if (kind == 2) return mixed(pen, lit(c, vec3(.5)), .55) & 0xf8;
  if (kind == 1) return amber(min(1., .12 + t * .8)) & 0xf8;
  return lit(c, l * ((.2 + 1.55 * t) / top(l))) & 0xf8;
}
int step_of(float t, float grain, int last) {
  if (kind == 3) return clamp(int(floor((.1 + (1. - t) * 1.45) * float(last) + grain * .95 + .5)), 1, last);
  return clamp(int(floor((kind == 2 ? 1. - t : t) * float(last) + .5 + grain * .95)), 0, last);
}
ivec3 drawn(ivec3 c) {
  if (kind == 3) return inked(c, .55);
  if (kind == 2) return mixed(pen, lit(c, vec3(.55)), .6) & 0xf8;
  if (kind == 1) return amber(min(1., .1 + .55 * luma(c) * 1.5)) & 0xf8;
  return lit(c, vec3(1.19)) & 0xf8;
}
ivec3 shining(ivec3 c) {
  if (kind == 3) return inked(c, .9);
  if (kind == 2) return (float(c.r) > float(c.b) * 1.25 ? ivec3(200, 64, 28) : ivec3(36, 52, 80)) & 0xf8;
  if (kind == 1) return amber(min(1., .55 + luma(c) * .6)) & 0xf8;
  return mixed(c, ivec3(255), .15) & 0xf8;
}
// What lies behind a character: fried-backing's own sum.
ivec3 backed(ivec3 c, float tone, vec3 light) {
  float t = floor(clamp(tone, 0., 1.) * 20. + .5) / 20.; light /= top(light);
  if (luma(plain) > .5) return even(mixed(plain, lit(c, light * (.5 + .5 * t)), behind));
  return even(mixed(plain, lit(c, light), min(1., behind * min(1.05, .16 + 1.3 * t))));
}`;

// 2. Each character: its light, what the rules say, its glyph and ink, the ground behind it, and the lines.
// (apart: for a layer, whose models are hidden by the scene's and end where those begin.)
// maps: the lines that lay pictures on models (fried-maps brings them; without a model that has some, this step is as it is without them).
// shadows: the lines that say how much of a light gets to a character (fried-shadows brings them, the same way). gleams: those that say what it
// reflects (fried-reflections). glass: in place of the characters themselves, the step that lights what is seen in a mirror.
const characters = (kind, own, sky, apart, maps = "", shadows = "", gleams = "", glass = "") => [WHOLE, HEAD + `
uniform int four, two; uniform usampler2D faces, ids, coarse, coarseIds, fineIds, materials, ramps, skyCells;       // coarse: of whole characters, fine: of small ones; the first two: this step's
uniform int step_, wide_; uniform vec3 eye, ahead, right, up; uniform vec4 view;      // view: focal length, the middle across and down, a character's height over its width
uniform vec3 sun, sunlight, shade; uniform ivec3 ground; uniform bool lines; uniform float crease, fade; uniform vec2 far; uniform int per, skies; uniform bool small;
uniform float evenly, more, high; uniform vec4 air, veil, height, strip; uniform ivec4 stripe; uniform vec4 beam[3], lift[4], breath[4]; uniform float from; uniform int line[6];
uniform vec4 lamps[${MOST * 2}]; uniform int lit_; uniform float steps, finely;
${glass ? "layout(location = 0) out vec4 shown; layout(location = 1) out vec4 reach;" : "layout(location = 0) out uvec2 made;"}
${COLOURS}${LOOK(kind)}${PAIR}
struct Spot { vec3 n; float z; uvec3 id; bool has, mine; };
struct Sky { vec3 way; int glyph; vec3 ink, ground; bool small; };
struct Cell { float tone; vec3 light, colour; float grain, depth; vec3 at, facing; int id, ramp; bool ground, small, shines; vec4 haze; int glyph; float sunned; };
${own || "void pick(inout Cell c) {}"}
${sky || "void sky(inout Sky s) {}"}
Spot spot(ivec2 p) {
  uvec4 f = texelFetch(faces, p, 0), i = texelFetch(ids, p, 0); Spot s = Spot(uintBitsToFloat(f.xyz), uintBitsToFloat(f.w), i.xyz, i.w != 0u, true);
  ${apart ? `ivec2 q = p * wide_ + wide_ / 2; uvec4 j = texelFetch(coarseIds, q, 0); if (j.w != 0u) { f = texelFetch(coarse, q, 0); float z = uintBitsToFloat(f.w); if (!s.has || z <= s.z) s = Spot(uintBitsToFloat(f.xyz), z, j.xyz, true, false); }` : ""}
  return s;
}
uvec4 material(uint k, int row) { return texelFetch(materials, ivec2(int(k) % ${WIDE}, int(k) / ${WIDE} * 2 + row), 0); }
int glyph(uint ramp, int k) { return int(texelFetch(ramps, ivec2(k, int(ramp)), 0).r); }
vec3 world(ivec2 p, float z) { vec2 s = (vec2(p) + .5 - view.yz) / view.x * z; return eye + ahead * z + right * s.x - up * s.y * view.w; }

// (Each of these has one way out, and stands once in the step that uses it: Direct3D's compiler writes a part out at every place that calls it. The loops
// run to a number that the step is given, or it would write them out too.)
// Whether b only lies farther because the flat face at a runs on away from the eye.
bool runsOn(Spot a, ivec2 p, Spot b, ivec2 q) {
  bool on = a.id.z == b.id.z;
  if (!on && !(dot(a.n, b.n) < .99)) {
    float f = dot(a.n, ahead) * view.x, r = dot(a.n, right), u = dot(a.n, up) * view.w;
    float x = f + r * (float(p.x) + .5 - view.y) + u * (view.z - float(p.y) - .5), y = f + r * (float(q.x) + .5 - view.y) + u * (view.z - float(q.y) - .5);
    on = abs(x / y * a.z - b.z) < b.z * .05;
  }
  return on;
}
bool farther(Spot a, ivec2 p, ivec2 q, ivec2 size) {
  bool so = true;
  if (q.x >= 0 && q.y >= 0 && q.x < size.x && q.y < size.y) {
    Spot b = spot(q);
    if (b.has) { float by = b.z - a.z; so = !(by <= a.z * .02); if (so) { uint i = material(a.id.x, 0).z, j = material(b.id.x, 0).z; so = i != j || (i == ${NOBODY}u && a.id.y != b.id.y) || (by > a.z * .12 && !runsOn(a, p, b, q)); } }
  }
  return so;
}
int fold(Spot a, ivec2 q, ivec2 size, int across) {
  int k = -1;
  if (q.x < size.x && q.y < size.y) {
    Spot b = spot(q);
    if (b.has && b.id.z != a.id.z && b.id.y == a.id.y && !(dot(a.n, b.n) >= crease)) {
      vec3 l = cross(a.n, b.n); vec2 d = vec2(dot(l, right), -dot(l, up));
      if (abs(d.x) + abs(d.y) / view.w < 1e-9) k = across;
      else { float w = abs(degrees(atan(d.y, d.x))); k = w < 22.5 || w > 157.5 ? 1 : w > 67.5 && w < 112.5 ? 0 : d.x * d.y > 0. ? 3 : 2; }
    }
  }
  return k;
}
int ruled(Spot a, ivec2 p, ivec2 size) {
  // (left, right, up, down: a bit each)
  int s = step_, ends = 0, k = -1; for (int j = 0; j < four; j++) if (farther(a, p, p + (j < 2 ? ivec2(j * 2 - 1, 0) : ivec2(0, j * 2 - 5)) * s, size)) ends |= 1 << j;
  if (ends != 0) { int x = (ends >> 1 & 1) - (ends & 1), y = (ends >> 3 & 1) - (ends >> 2 & 1); k = x != 0 && y != 0 ? (x * y > 0 ? 2 : 3) : x != 0 ? 0 : y > 0 ? 4 : y < 0 ? 5 : (ends & 3) == 3 ? 0 : 1; }
  else if (!(crease > .9999)) for (int j = 0; j < two && k < 0; j++) k = fold(a, p + (j == 0 ? ivec2(s, 0) : ivec2(0, s)), size, j);
  return k;
}
bool away(ivec2 c) { ivec2 q = c * wide_ + wide_ / 2; if (texelFetch(coarseIds, q, 0).w == 0u) return false; float z = uintBitsToFloat(texelFetch(coarse, q, 0).w); return z >= far.x && z <= far.y; }
${shadows || "#define gets(j) 1."}
// (What a spot's pictures say of it, for what it reflects: which way it faces, how smooth it is or -1. shades: how many of them light has here, 0 for as it falls.)
vec3 bent; float glossy = -1., shiny = 1., shades = 0.;
${maps}
${glass ? `void lay(ivec2 p) { ${shadows ? "marks(p);" : ""} }
void onto(int m, uint tri, vec3 n, float z, vec3 at, ivec2 p, inout vec3 colour, inout vec3 light, inout float tone) { ${maps ? "if (m > 0) tone = mapped(m - 1, tri, n, z, at, p, colour, light);" : ""} }
${glass}` : `${gleams}
void main() {
  ivec2 size = textureSize(faces, 0), me = ivec2(gl_FragCoord.xy), p = me * step_ + step_ / 2, big = small ? me / per : me;
  int flag = 0;
  if (per > 1) {
    // Whether the character here shows something far off, or is the bit of sky right over that, with something in it: then small ones stand in its place.
    bool none = texelFetch(coarseIds, big * wide_ + wide_ / 2, 0).w == 0u, split = away(big);
    if (none && (big.y + 1) * wide_ < textureSize(coarse, 0).y && away(big + ivec2(0, 1))) for (int k = 0; k < per * per; k++) if (texelFetch(fineIds, big * per + ivec2(k % per, k / per), 0).w != 0u) split = true;
    if (small && !split) discard;
    if (!small && split) flag = 128;
  }
  Spot a = spot(p);
  ivec3 fg = ground, bg = ground; int g = 0; bool still = false;       // (still: as it stands, without what comes after)
  ${apart ? "if (!a.has || !a.mine) { made = uvec2(0u); return; }" : `if (!a.has) {
    uvec4 i = uvec4(0u), s = uvec4(uvec3(ground), 0u); if (big.y < skies) { uvec2 v = texelFetch(skyCells, big, 0).rg; i = apart4(v.r); s = apart4(v.g); if ((s.a & 128u) == 0u) s.rgb = uvec3(ground); }
    int code = int(i.a | (s.a & 63u) << 8); Sky k = Sky(normalize(world(p, 1.) - eye), code / ${BANDS}, vec3(i.rgb), vec3(s.rgb), small); sky(k);
    fg = clamp(ivec3(k.ink), 0, 255); bg = clamp(ivec3(k.ground), 0, 255); g = small ? 0 : k.glyph; still = true;
  }`}
  if (!still) {
  uvec4 m = material(a.id.x, 0), m2 = material(a.id.x, 1); int last = int(m2.y) - 1;
  Cell c = Cell(1., vec3(1.), vec3(rgb(m.x)), .5, a.z, world(p, a.z), a.n, int(m.z), int(m2.x), (m2.z & 1u) != 0u, small, m.w != 0u, vec4(0.), -1, 1.);
  bool shines = m.w != 0u; float z = a.z, lamp = 0.;
  if (!shines) {
    ${shadows ? "marks(p); c.sunned = gets(0);" : ""}
    vec3 light = shade + sunlight * (max(0., -dot(a.n, sun)) * c.sunned); float id = float(m.z);
    for (int k = 0; k < lit_; k++) { vec3 v = lamps[k * 2].xyz - c.at; float d = max(1e-6, length(v)), n = dot(a.n, v) / d, r = d / lamps[k * 2 + 1].w; if (n > 0.) light += lamps[k * 2 + 1].rgb * (lamps[k * 2].w * n / (1. + r * r * 4.) * gets(k + 1)); }
    light *= fade; float lum = dot(light, vec3(.3, .59, .11)), tone = lum <= 0. ? 0. : 1. - exp(-lum * 1.85); shades = ${gleams ? "0." : "steps"}; if (shades > 0.) tone = floor(tone * shades + .5) / shades;
    ${maps ? "bool laid = m2.w > 0u; shades = " + (gleams ? "0." : "finely") + "; bent = a.n; if (laid) { tone = mapped(int(m2.w) - 1, a.id.z, a.n, a.z, c.at, p, c.colour, light); c.ground = false; }" : ""}
    ${gleams ? `bent = ${maps ? "laid ? bent : a.n" : "a.n"}; shades = ${maps ? "laid ? finely : steps" : "steps"}; float rough_ = gleam(m2.z >> 1, a.n, a.z, c.at, (vec2(p) + .5) * lensOf.y * 2. / float(size.x), c.colour, light, tone);` : ""}
    if (id < from) {
      // Grain that lies on the ground, in bigger patches farther off.
      float k = z < 13. ? 2.3 : 1.15 / exp2(max(0., floor(log2(z / 26.))));
      ivec2 q = ivec2(floor(c.at.xz * k)); int h = q.x * 374761393 + q.y * 668265263 + int(floor(c.at.y * high)) * 2147483; h = (h ^ int(uint(h) >> 13)) * 1274126177; c.grain = float(uint(h ^ int(uint(h) >> 16)) >> 8) / 16777216.; ${maps ? "if (laid) c.grain = .5;" : ""} ${gleams ? "c.grain = .5 + (c.grain - .5) * rough_;" : ""}
      if (beam[2].x > 0.) { vec2 d = c.at.xz - beam[0].xy; float f = dot(d, beam[0].zw), l = abs(d.x * beam[0].w - d.y * beam[0].z), open = beam[1].x + f * beam[1].y; if (f > 1. && f < beam[2].x && l < open && c.at.y < beam[1].z) lamp = (1. - f / beam[2].x) * min(1., (open - l) / (1. + f * .06)); }
      if (air.y > 0. && z > air.x) tone *= 1. - air.z + air.z * exp(-(z - air.x) / air.y);
      if (lamp > 0.) tone *= 1. + beam[2].y * lamp;
      if (height.y > 0.) {
        float h = clamp((c.at.y - height.x) / height.y, -1., 1.), over = max(0., h), under = max(0., -h);
        tone *= 1. + over * .5 - under * .1; light *= vec3(1. + over * .25 - under * .55, 1. + over * .05 - under * .2, 1. - over * .4 + under * .75);
      }
    }
    for (int k = 0; k < 4; k++) if (id >= lift[k].x && id < lift[k].y) { tone = lift[k].z + lift[k].w * tone; break; }
    c.tone = tone; c.light = light;
  }
  pick(c); ivec3 colour = ivec3(c.colour), own = colour; vec3 over = vec3(1.); float solid = .6;
  if (shines) { g = int(m.w); fg = shining(colour); if (kind == 1) own = fg; }
  else {
    // (more: for the characters alone: the ground behind small ones is as bright as behind whole ones, or a seam shows between them. ink_, under: the tone of the character and of what lies behind it.)
    float base = c.tone; solid = c.ground ? base * evenly : base; bool pale = false; c.tone *= more; float ink_ = c.tone, under = base;
    // Far off, or in the headlights, a road is drawn as one pale band, or nobody could see where it goes.
    if (stripe.x == c.ramp && (z > strip.x || lamp > .2)) {
      float k = min(1., max((z - strip.x) / strip.y, lamp * strip.z)), q = fract(c.grain * 7.13);
      if (q < k * .92) { pale = true; ink_ = min(1.5, ink_ * (1. + strip.w * k)); under = min(1.5, under * (1. + strip.w * k)); g = z > strip.x && q < k * .5 ? stripe.y : q < k * .7 ? stripe.z : stripe.w; }
    }
    if (!pale) {
      int n = 0; if (c.ground) { float u = .62 + .5 * fract(c.grain * 7.); ink_ *= u; under *= u; n = min(last, int(c.grain * float(last + 1))); } else n = step_of(ink_, c.grain - .5, last);
      g = glyph(uint(c.ramp), n);
    }
    fg = surface(colour, ink_, c.light); if (kind == 1) own = surface(colour, under, c.light); else over = c.light;
    if (c.glyph >= 0) g = c.glyph;
    if (lines) { int k = ruled(a, p, size); if (k >= 0) { g = line[k]; fg = drawn(rgb((m.y >> 24) != 0u ? m.y : m.x)); } }
  }
  if (behind > 0.) bg = backed(own, solid, over);
  // A breath of its own colour behind it, so that a thing that moves reads as one solid thing.
  for (int k = 0; k < 4; k++) if (float(m.z) >= breath[k].x && float(m.z) < breath[k].y && a.z < breath[k].z && g != 0) { int hi = max(fg.r, max(fg.g, fg.b)), lo = min(fg.r, min(fg.g, fg.b)); bg = ivec3(vec3(fg) * (hi - lo > 70 ? .42 : .2) + 4.); break; }
  if (veil.y > veil.x && a.z > veil.x) { float t = ceil(min(1., (a.z - veil.x) / (veil.y - veil.x)) * 6.) / 6.; fg = mixed(fg, ground, t) & 0xfc; if (behind > 0.) bg = mixed(bg, ground, t) & 0xfc; }
  if (c.haze.a > 0.) { fg = mixed(fg, ivec3(c.haze.rgb), min(1., c.haze.a)) & 0xfc; if (behind > 0.) bg = mixed(bg, ivec3(c.haze.rgb), min(1., c.haze.a)) & 0xfc; }
  }
  if (fg == bg) g = 0;
  int code = g == 0 ? 0 : g * ${BANDS} + band(fg);
  made = uvec2(whole4(fg, uint(code & 255)), whole4(bg, uint(code >> 8 | ${apart ? 128 : "flag"})));
}`}`];

// 3. The characters painted: of each point of the screen, which character it lies in, and how much ink the glyph has there.
const MIX = "ivec3 over(ivec3 b, ivec3 f, int a) { ivec3 d = f - b, up = b + (d * a + 127) / 255, less = b - max(ivec3(0), -d * a - 127) / 255; return ivec3(d.r < 0 ? less.r : up.r, d.g < 0 ? less.g : up.g, d.b < 0 ? less.b : up.b); }";
const PAINT = [WHOLE, HEAD + `
uniform usampler2D cells, smallCells; uniform sampler2D glyphs, smallGlyphs;
uniform ivec4 cell, little; uniform int per, kinds, down;   // cell: wide, high, glyphs in a row of their picture. little: the same of small ones, of which there are up to four sizes
out vec4 colour;
${PAIR}
${MIX}
int edge(int k, int of) { return (2 * k * of + per) / (2 * per); }
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), down - 1 - int(gl_FragCoord.y)), c = p / cell.xy, o = p - c * cell.xy;
  uvec2 v = texelFetch(cells, c, 0).rg; uvec4 f = apart4(v.r), b = apart4(v.g); float a = 0.; int code;
  if (b.a >= 128u) {
    int i = per - 1, j = per - 1; for (int k = per - 1; k > 0; k--) { if (o.x < edge(k, cell.x)) i = k - 1; if (o.y < edge(k, cell.y)) j = k - 1; }
    ivec2 e = ivec2(edge(i, cell.x), edge(j, cell.y)), q = o - e, s = c * per + ivec2(i, j); v = texelFetch(smallCells, s, 0).rg; f = apart4(v.r); b = apart4(v.g); code = int(f.a | (b.a & 63u) << 8);
    if (code > 0) { if (kinds > 1) code = code * 4 + (edge(i + 1, cell.x) - e.x > little.x ? 1 : 0) + (edge(j + 1, cell.y) - e.y > little.y ? 2 : 0); a = texelFetch(smallGlyphs, ivec2(code % little.z, code / little.z) * (little.xy + (kinds > 1 ? 1 : 0)) + q, 0).r; }
  } else { code = int(f.a | (b.a & 63u) << 8); if (code > 0) a = texelFetch(glyphs, ivec2(code % cell.z, code / cell.z) * cell.xy + o, 0).r; }
  colour = vec4(vec3(over(ivec3(b.rgb), ivec3(f.rgb), int(a * 255. + .5))) / 255., 1.);
}`];

// The nearest thing at a character, layer or scene: how far off.
const NEAREST = `float reach(usampler2D f, usampler2D i, ivec2 p) { return texelFetch(i, p, 0).w == 0u ? 1e30 : uintBitsToFloat(texelFetch(f, p, 0).w); }
float nearest(ivec2 c) { ivec2 q = c * wide_ + wide_ / 2; float z = reach(coarse, coarseIds, q); return layered ? min(z, reach(layerFaces, layerIds, c)) : z; }`;

// 4. A sheet of characters laid over the picture: each on its own ground, or where that is TRANSPARENT on what is there.
const LAID = [WHOLE, HEAD + `
uniform usampler2D sheetCells, cells, coarse, coarseIds, layerFaces, layerIds; uniform sampler2D at, glyphs; uniform ivec4 cell; uniform ivec2 laid; uniform int down, wide_; uniform bool hiding, layered;
out vec4 colour;
${PAIR}
${MIX}${COLOURS}
${NEAREST}
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), down - 1 - int(gl_FragCoord.y)), c = p / cell.xy, o = p - c * cell.xy;
  if (c.y < laid.x || c.y >= laid.y) discard;
  uvec2 v = texelFetch(sheetCells, c, 0).rg; uvec4 f = apart4(v.r), b = apart4(v.g); int code = int(f.a | (b.a & 63u) << 8); if (code == 0 && b.a < 128u) discard;
  if (hiding && nearest(c) < texelFetch(at, c, 0).r) discard;
  ivec3 ink = ivec3(f.rgb); if ((b.a & 64u) != 0u) { ink = ivec3(apart4(texelFetch(cells, c, 0).r).rgb); code += band(ink); }
  float a = code < ${BANDS} ? 0. : texelFetch(glyphs, ivec2(code % cell.z, code / cell.z) * cell.xy + o, 0).r;
  colour = b.a >= 128u ? vec4(vec3(over(ivec3(b.rgb), ink, int(a * 255. + .5))) / 255., 1.) : vec4(vec3(ink) / 255., a);
}`];

// Speed: the picture laid over itself, each time a little bigger or a little further on, and nothing of that where one looks.
const SMEAR = [WHOLE, HEAD + `
uniform sampler2D picture; uniform vec2 at, by, clear; uniform vec3 lies; uniform float grow, gain, much, middle; uniform int taps;
out vec4 colour;
void main() {
  vec2 p = gl_FragCoord.xy, d = p - at, size = vec2(textureSize(picture, 0)); vec4 c = texelFetch(picture, ivec2(p), 0);
  bool straight = grow == 0.; float far = straight ? abs(d.x * by.y - d.y * by.x) / length(by) : length(d), k = clamp((far - clear.x) / (clear.y - clear.x), 0., 1.);
  if (straight) k = k < .45 ? mix(middle, .7, k / .45) : mix(.7, 1., (k - .45) / .55);
  k *= much; if (k <= 0.) { colour = c; return; }
  vec4 sum = vec4(0.); for (int i = 0; i < taps; i++) { float t = float(i) / float(taps - 1) - .5; sum += textureLod(picture, (at + d / (1. + t * grow) - by * t) / size, 0.); }
  sum /= float(taps); colour = mix(c, vec4(abs(min(vec3(1.), sum.rgb * gain) - lies), sum.a), k);
}`];

// What lies where, for `last`: how far off, whose, and if asked ink and ground of every character, one list after the other, four numbers to a point.
const TELL = [WHOLE, HEAD + `
uniform usampler2D coarse, coarseIds, layerFaces, layerIds, materials, cells; uniform ivec4 lay; uniform int wide_; uniform bool layered;      // lay: characters across, how many, points to a list
layout(location = 0) out uvec4 told;
${PAIR}
${NEAREST}
void main() {
  int at = int(gl_FragCoord.y) * ${ROW} + int(gl_FragCoord.x), list = at / lay.z; at = at % lay.z * 4;
  for (int k = 0; k < 4; k++) {
    int i = at + k; if (i >= lay.y) { told[k] = 0u; continue; }
    ivec2 c = ivec2(i % lay.x, i / lay.x), q = c * wide_ + wide_ / 2; float z = nearest(c);
    if (list == 0) told[k] = z >= 1e30 ? 0x7f800000u : floatBitsToUint(z);
    else if (list == 1) { uvec4 who = layered && reach(layerFaces, layerIds, c) < reach(coarse, coarseIds, q) ? texelFetch(layerIds, c, 0) : texelFetch(coarseIds, q, 0); uint n = texelFetch(materials, ivec2(int(who.x) % ${WIDE}, int(who.x) / ${WIDE} * 2), 0).z; told[k] = who.w == 0u ? 0u : n == ${NOBODY}u ? 0x200000u + who.y : n; }
    else { uvec2 w = texelFetch(cells, c, 0).rg; uvec4 v = apart4(list == 2 ? w.r : w.g); told[k] = v.r << 16 | v.g << 8 | v.b; }
  }
}`];

// -- the renderer ------------------------------------------------------------------------------------------------

/**
 * null where the browser gives no WebGL2 (`canvas` has not been drawn on then, and can still be a 2D one).
 * canvas: the canvas itself, not one that was ever 2D. font, weight, fill: as fried-grid's renderer. pick, sky: a game's own lines
 * for the card, `void pick(inout Cell c) { ... }` and `void sky(inout Sky s) { ... }`, with the uniforms they read. makeCanvas: for
 * glyphs (Node). changed(): called when the card's memory was lost or is back, so that the page can draw some other way meanwhile,
 * and when a font has arrived. fonts: the FontFaceSet to listen to (the document's own; null for none). spare: whether an extra that the
 * card doesn't do (reflections, shadows, maps) is left out and the rest drawn; false: it is thrown like anything else.
 * beside: true: the browser makes the card's steps beside the page, and nothing stands still meanwhile. Until they are there `render` says false, so
 * draw such a picture the other way (fried-mesh, or what was there). Where a browser can't, they are made at once, as without it.
 * @param {{ canvas: any, font?: string, weight?: any, fill?: number, pick?: string, sky?: string, makeCanvas?: (() => any) | null, changed?: (() => void) | null, fonts?: any, spare?: boolean, beside?: boolean }} options
 */
export function createCardRenderer({ canvas, font = LOOK_FONT, weight = "400", fill = 1, pick = "", sky = "", makeCanvas = null, changed = null, fonts = undefined, spare = true, beside = false }) {
  if (!canvas || typeof canvas.getContext !== "function") throw new TypeError(`createCardRenderer({ canvas }): canvas must be the <canvas> element itself, and got ${canvas === null ? "null" : typeof canvas}.`);
  /** @type {WebGL2RenderingContext | null} */
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const newCanvas = makeCanvas || (() => document.createElement("canvas"));
  let cols = 0, rows = 0, cw = 0, ch = 0, dpr = 1, lost = false, on = null, shown = null, pictures = 0;
  const stats = { triangles: 0, calls: 0, moving: 0, held: 0 };
  // What has a number on the card: glyphs, ramps, what models are made of. The numbers stay when the card's memory is lost.
  const slots = new Map([[32, 0], [0x2800, 0]]), listed = [], ramps = new Map(), rampData = new Uint32Array(LONGEST * LISTS), rampOnes = new WeakMap(), mats = new Map(), matData = new Uint32Array(WIDE * 128 * 4);
  let matCount = 0, matDirty = true, rampDirty = true;

  // -- what goes wrong
  // proved: whether the card was asked if it took all it was told. made: its steps, and how long each took to make. tries: pictures in a row that it refused.
  let proved = false, making = "", made = [], tries = 0, called = "", trouble = null;
  // asking: the steps that are being made beside the page, by what is written in them (`beside`).
  const asking = new Map();
  const clock = () => (typeof performance === "undefined" ? 0 : performance.now());
  function note(say, why) {
    const more = [say, "Why: " + why, "Card: " + called, ...(typeof navigator === "undefined" ? [] : ["Browser: " + navigator.userAgent]), `Picture ${pictures}: ${cols} x ${rows} characters of ${cw} x ${ch} points`, "Steps made: " + (made.join(", ") || "none")].join("\n");
    trouble = { say, more, times: trouble && trouble.say === say ? trouble.times + 1 : 1 };
  }
  // The card's memory is gone, whoever says so first: the browser's own word for it comes a little later, and what is asked of a card that is gone comes back empty.
  function away(why = "") {
    if (!lost) {
      // (So soon after an extra came that it is most likely the reason: a browser that loses a card again and again gives the page none any more.)
      const some = spare ? inUse.filter((k) => pictures - came.get(k) < SOON) : []; for (const k of some) leftOut.add(k); came.clear(); inUse = [];
      lost = true; on = shown = last = null; proved = false; asking.clear(); note(`The browser took the graphics card away${some.length ? ` as the ${listed_(some)} came on, so they are left out` : making ? " while it was getting ready" : ""}.`, (why || "the browser gave no reason") + (making ? `; it was making ${making}` : "")); making = ""; made = [];
    }
    return false;
  }
  // One picture. false: not this one, ask again at the next. What is no use to ask again is thrown, with the words for it.
  function one(f) {
    if (lost || !cw) return false;
    if (gl.isContextLost()) return away();
    try { const ok = f(); if (gl.isContextLost()) return away(); tries = 0; return ok; } catch (e) {
      if (gl.isContextLost()) return away();
      // (A step is still being made: an extra comes with the first picture that has it, not with the ones that waited for it.)
      if (e === WAITING) { for (const k of inUse) if (came.get(k) === pictures) came.delete(k); making = ""; if (on) settle(); return false; }
      if (!(e instanceof Refused)) throw e;
      note(e.say, e.message); making = ""; e.more = trouble.more; if (on) settle();
      if (e.again && ++tries < TRIES) return false;
      tries = 0; throw e;
    }
  }

  // -- extras: what a picture can do without, each with what `render` is told to do without it. inUse: those in the picture in hand, the last one first; came: since which picture.
  const leftOut = new Set(), came = new Map(); let inUse = [];
  const uses = (k) => { inUse.unshift(k); if (!came.has(k)) came.set(k, pictures); };
  const without = (options, some) => { const o = { ...options }; for (const k of some) o[k] = EXTRAS[k].none; return o; };
  const listed_ = (some) => [...some].map((k) => EXTRAS[k].name).join(" and the ");

  // -- the card's things
  /** @param {string[]} two @param {string} name what it does, for whoever reads that it failed */
  function program(two, name) {
    const [v, f] = two, key = v + f, its = asking.get(key) || { p: gl.createProgram(), began: clock(), parts: [], why: null }, { p } = its; if (its.done) return its.done; if (its.why) throw its.why;
    if (!its.parts.length) {
      proved = false;
      for (const [kind, text] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]])) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); its.parts.push(s); }
      gl.linkProgram(p); if (side()) asking.set(key, its);
    }
    // (Any other question makes the page wait for the answer.)
    if (side() && !gl.getProgramParameter(p, COMPLETION)) throw WAITING;
    making = name;
    // (Only once it doesn't fit together is each part asked what is wrong. Without a word of why it is the card that is going: the browser says so a moment later, and then it is made anew.)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const own = f.includes(pick || sky || "\n\n\n\n"), log = its.parts.map((s) => (gl.getShaderParameter(s, gl.COMPILE_STATUS) ? "" : gl.getShaderInfoLog(s))).join("") || gl.getProgramInfoLog(p);
      const no = new Refused(`fried-card: the card doesn't take its instructions${own ? " (with your `pick` or `sky` among them)" : ""}, ${name}: ${log || "no reason given"}`, "The graphics card doesn't take one of the steps it was given.", !log); if (log) its.why = no; else asking.delete(key); throw no;
    }
    made.push(`${name} ${Math.round(clock() - its.began)} ms${side() ? " beside the page" : ""}`); making = "";
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let k = 0; k < n; k++) { const a = gl.getActiveUniform(p, k); if (a) u[a.name.replace(/\[0\]$/, "")] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    return (its.done = { p, u });
  }
  // Many runs of corners: in one order where the browser has one for it (WEBGL_multi_draw), which spares it a check and a hand-over for each.
  let many = new Int32Array(0);
  function runs(firsts, counts) {
    const n = firsts.length, all = n > 1 ? gl.getExtension("WEBGL_multi_draw") : null; if (!all) { for (let k = 0; k < n; k++) gl.drawArrays(gl.TRIANGLES, firsts[k], counts[k]); return; }
    if (many.length < n * 2) many = new Int32Array(n * 3); many.set(firsts); many.set(counts, n); all.multiDrawArraysWEBGL(gl.TRIANGLES, many, 0, many, n, n);
  }
  const laid_ = () => (on.laid ||= program(LAID, "what lies over the picture")), smear_ = () => (on.smear ||= program(SMEAR, "the speed blur"));
  // Several steps at once, so that none waits for another: all are begun, and only then is it told that one isn't there yet.
  function together(list) { let wait = false; const all = list.map((f) => { if (f) try { return f(); } catch (e) { if (e !== WAITING) throw e; wait = true; } return null; }); if (wait) throw WAITING; return all; }
  let way; const side = () => beside && (way === undefined ? (way = !!gl.getExtension("KHR_parallel_shader_compile")) : way);
  // A uniform by its name, whatever kind it was declared as. One that the card found no use for isn't there, and that's fine.
  function set(u, name, v) {
    const it = u[name]; if (!it) return false;
    const list = typeof v === "number" || typeof v === "boolean" ? [+v] : ArrayBuffer.isView(v) ? v : v.flat ? v.flat(2).map(Number) : v, at = it.at;
    switch (it.type) {
      case gl.FLOAT: gl.uniform1fv(at, list); break; case gl.FLOAT_VEC2: gl.uniform2fv(at, list); break; case gl.FLOAT_VEC3: gl.uniform3fv(at, list); break; case gl.FLOAT_VEC4: gl.uniform4fv(at, list); break;
      case gl.INT_VEC2: case gl.BOOL_VEC2: gl.uniform2iv(at, list); break; case gl.INT_VEC3: case gl.BOOL_VEC3: gl.uniform3iv(at, list); break; case gl.INT_VEC4: case gl.BOOL_VEC4: gl.uniform4iv(at, list); break;
      case gl.UNSIGNED_INT: gl.uniform1uiv(at, list); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(at, false, list); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(at, false, list); break;
      default: gl.uniform1iv(at, list);
    }
    return true;
  }
  const sets = (u, all) => { for (const k in all) set(u, k, all[k]); };
  function texture(smooth = false) {
    const t = gl.createTexture(), f = smooth ? gl.LINEAR : gl.NEAREST; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  // A picture to draw into, under the name `k`: two of whole numbers side by side (or `one`), and with `deep` one that keeps the nearest. As large as asked, made anew only when that changes.
  function sheet(k, w, h, format, { deep = false, one = false, smooth = false } = {}) {
    const old = on.sheets[k]; if (old && old.w === w && old.h === h) return old;
    drop(k); proved = false;
    const a = texture(smooth); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); let b = null; if (!one) { b = texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); }
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); if (b) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
    gl.drawBuffers(b ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
    const r = deep ? gl.createRenderbuffer() : null;
    if (r) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    return (on.sheets[k] = { a, b, f, r, w, h });
  }
  function drop(k) { const old = on.sheets[k]; if (!old) return; gl.deleteTexture(old.a); if (old.b) gl.deleteTexture(old.b); gl.deleteFramebuffer(old.f); if (old.r) gl.deleteRenderbuffer(old.r); on.sheets[k] = null; }

  // Everything that lives in the card's memory: made at the start, and again after that memory was lost.
  function begin() {
    const x = gl.getExtension("WEBGL_debug_renderer_info"); called = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getError();
    way = undefined; const [first_, last_] = together([() => program(FACES, "which face each character shows"), () => program(PAINT, "the painting")]), C = {
      faces: first_, steps: {}, glass: {}, behind: null, mirrors: null, paint: last_, throws: null, cuts: {}, wedges: {},
      // (list: every createMaps in use, and at: its place there. sets: which sheet of `tex` a set of pictures begins at. frames: kept ones first, then this picture's.)
      maps: { list: [], asked: [], seen: 0, at: new WeakMap(), numbers: new Float32Array(0), listTex: null, rows: 0, tex: null, side: 0, room: 0, used: 0, sets: new WeakMap(), frames: new Float32Array(0), frameTex: null, frameRows: 0, kept: 0, end: 0, from: 0 }, laid: null, smear: null, tell: null,
      none: gl.createVertexArray(), rampTex: texture(), matTex: texture(), empty: texture(), sheets: {}, atlases: {}, asked: [],
      still: { vao: null, buf: null, room: 0, used: 0, serial: 0 }, moving: { vao: null, buf: null, room: 0, data: new Float32Array(0), ints: new Uint32Array(0) }, held: new WeakMap(), met: new WeakSet(), pictures: new WeakMap(),
    };
    matDirty = rampDirty = true;
    gl.bindTexture(gl.TEXTURE_2D, C.rampTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32UI, LONGEST, LISTS);
    gl.bindTexture(gl.TEXTURE_2D, C.matTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, WIDE, 128);
    gl.bindTexture(gl.TEXTURE_2D, C.empty); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, 1, 1);
    // (All three corners say the same, so any may speak for a triangle: on Windows the first one costs far less than the last.)
    const first = gl.getExtension("WEBGL_provoking_vertex"); if (first) first.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
    settle();
    return C;
  }
  // How the card stands between two pictures, also after one that broke off in the middle.
  function settle() {
    for (const n of [gl.BLEND, gl.CULL_FACE, gl.DITHER, gl.DEPTH_TEST, gl.SCISSOR_TEST]) gl.disable(n);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); for (const n of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(n, 0);
    gl.depthFunc(gl.GREATER); gl.cullFace(gl.FRONT); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }
  function buffer(room) {
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, room, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FLOATS * 4, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FLOATS * 4, 12); gl.vertexAttribIPointer(2, 3, gl.UNSIGNED_INT, FLOATS * 4, 24);
    return { vao, buf, room };
  }

  // -- glyphs: each once, in eight brightnesses, as fried-grid keeps them (a browser draws dark text thinner than light).
  function slotOf(c) { let s = slots.get(c); if (s === undefined) { s = listed.length + 1; if (s > GLYPHS) throw new Error(`fried-card: more than ${GLYPHS} different glyphs`); listed.push(c); slots.set(c, s); } return s; }
  // The glyphs in every size they are painted in (sizes: whole characters have one, small ones up to four), each in a box of w x h.
  function atlas(k, w, h, sizes) {
    const many = sizes.length, last = on.atlases[k];
    if (last && last.w === w && last.h === h && last.many === many && last.done === listed.length) return last;
    const each = BANDS * many, row = Math.max(each, Math.floor(2048 / w / each) * each), high = Math.ceil((listed.length + 1) * each / row) * h;
    let A = last;
    if (!A || A.w !== w || A.h !== h || A.many !== many || A.high < high) { if (A) gl.deleteTexture(A.tex); A = on.atlases[k] = { w, h, many, row, high: Math.max(high, h * 4), done: 0, tex: texture() }; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, row * w, A.high); }
    const c = newCanvas(); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }), much = new Uint8Array(w * h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex);
    for (; A.done < listed.length; A.done++) for (let b = 0; b < BANDS; b++) for (let s = 0; s < many; s++) {
      const [gw, gh] = sizes[s], px = Math.max(4, Math.floor(Math.min(gh * 0.86, gw * 1.72) * fill)), code = listed[A.done], shape = (code >= 0x2580 && code <= 0x2595) || (code >= 0x2800 && code <= 0x28ff) || (code >= 0x2500 && code < 0x2580), v = shape ? 255 : b << 5 | b << 2 | b >> 1;
      x.clearRect(0, 0, w, h); drawGlyph(x, code, 0, 0, v << 16 | v << 8 | v, { w: gw, h: gh, px, font, weight });
      const d = x.getImageData(0, 0, w, h).data; for (let i = 0; i < much.length; i++) much[i] = d[i * 4 + 3];
      const at = ((A.done + 1) * BANDS + b) * many + s; gl.texSubImage2D(gl.TEXTURE_2D, 0, at % row * w, Math.floor(at / row) * h, w, h, gl.RED, gl.UNSIGNED_BYTE, much);
    }
    c.width = c.height = 0;
    return A;
  }
  const whole = () => atlas("big", cw, ch, [[cw, ch]]);
  function little(per) { const w = Math.floor(cw / per), h = Math.floor(ch / per); return cw % per || ch % per ? atlas("tiny", w + 1, h + 1, [[w, h], [w + 1, h], [w, h + 1], [w + 1, h + 1]]) : atlas("tiny", w, h, [[w, h]]); }

  // -- what the models are made of
  // (A list is known by what is in it: many games make theirs anew for every model.)
  function rampOf(r) {
    const one = typeof r === "object"; let k = one ? rampOnes.get(r) : undefined; if (k !== undefined) return k;
    const list = Array.from({ length: r.length }, (_, i) => cp(r[i])), text = (r.flat === true ? "flat " : "") + list; k = ramps.get(text);
    if (k === undefined) {
      k = ramps.size; if (k >= LISTS || list.length > LONGEST) throw new Error(`fried-card: ${k >= LISTS ? `more than ${LISTS} different ramps` : `a ramp of more than ${LONGEST} glyphs`}`);
      ramps.set(text, k); list.forEach((c, i) => { rampData[k * LONGEST + i] = slotOf(c); }); rampDirty = true;
    }
    if (one) rampOnes.set(r, k);
    return k;
  }
  const lampOf = (e) => (e.emit ? cp((typeof e.emit === "object" && e.emit.ch) || "*") : 0), idOf = (e) => (typeof e.id === "number" ? e.id : -1), colourOf = (e) => (e.color === undefined ? 0xb8b0a0 : e.color);
  // Which maps a model has, as a number from 1, or 0: a set is on the card once, however many models show it.
  let laying = false, lines = "";
  function mapsOf(e) {
    const it = e.maps; if (!it || !laying || e.emit) return 0;
    if (typeof it.ready !== "function" || !it.card) throw new TypeError("fried-card: a model's maps come from fried-maps: { mesh, maps: createMaps({ color, normal, rough, size: 2 }) }");
    const M = on.maps; let k = M.at.get(it); if (k === undefined) { it.ready(); M.at.set(it, k = M.list.push(it) - 1); lines = it.card.lines; M.asked[k] = pictures; } else if (M.asked[k] !== pictures) { M.asked[k] = pictures; it.ready(); }
    if (!it.card.set) return 0; M.seen = pictures; return k + 1;
  }
  // (What it reflects and how it ripples goes there too, once a picture has reflections: fried-reflections says it as one number, 0 for most.)
  let gleaming = null; const gleamOf = (e) => (gleaming ? gleaming.card.mark(e) : 0);
  function materialOf(e, maps = mapsOf(e)) {
    const list = e.ramp || RAMPS.dense, ramp = rampOf(list), lamp = lampOf(e), colour = colourOf(e), id = idOf(e), gleam = gleamOf(e);
    // (In two steps: ramp, id, character and colour don't fit in one exact number.)
    const mean = maps ? e.maps.mean : 0, who = gleam ? `${id} ${ramp} ${maps} ${gleam}` : (id * LISTS + ramp) * 4096 + maps; let same = mats.get(who); if (!same) mats.set(who, same = new Map());
    const key = mean ? -(mean * 0x1000000 + colour) - 1 : lamp * 0x1000000 + colour; let k = same.get(key); if (k !== undefined) return k;
    k = matCount++; if (k >= WIDE * 64) throw new Error("fried-card: more than 16,384 different colours of model in one picture"); same.set(key, k);
    const o = (Math.floor(k / WIDE) * 2 * WIDE + k % WIDE) * 4, o2 = o + WIDE * 4; matData.set([colour, mean ? (mean | 0x1000000) >>> 0 : 0, id, lamp ? slotOf(lamp) : 0], o); matData.set([ramp, list.length, (list.flat === true ? 1 : 0) | gleam << 1, maps], o2); matDirty = true;
    return k;
  }
  // How pictures lie on a model's triangles where they have coordinates of their own for it, or move: eight numbers each, from place `at` on. Returns how many it wrote.
  const ownWay = (e) => !!(e.mesh.uv || (e.rest && e.rest !== e.mesh));
  function framed(e, at) {
    const M = on.maps, n = e.mesh.triangles; if ((at + n) * 8 > M.frames.length) { const more = new Float32Array(Math.max(4096 * 8, (at + n) * 12)); more.set(M.frames); M.frames = more; }
    for (let t = 0; t < n; t++) if (!e.maps.card.frame(e, t, M.frames, (at + t) * 8)) return 0;
    M.from = Math.min(M.from, at); return n;
  }
  // What the card needs to know of the maps in use: the pictures themselves, the settings, and how they lie on what has its own way.
  function layMaps() {
    const M = on.maps, { list } = M, inUse = list.filter((m) => m.card.set), A = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0);
    const fresh = new Set(inUse.map((m) => m.card.set).filter((x) => !M.sets.has(x))), big = Math.max(1, ...inUse.map((m) => m.card.set.big));
    if (fresh.size && (big > M.side || M.used + fresh.size * 3 > M.room)) {
      // (Room for twice as many, and all that are still in use go over again.)
      const all = new Set(inUse.map((m) => m.card.set)), most = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) || 256; if (all.size * 3 > most) throw new Error(`fried-card: ${all.size} sets of pictures, and this card takes ${Math.floor(most / 3)}`);
      if (M.tex) gl.deleteTexture(M.tex); M.sets = new WeakMap(); M.used = 0; M.side = big; M.room = Math.min(most, all.size * 6); fresh.clear(); all.forEach((x) => fresh.add(x));
      M.tex = gl.createTexture(); gl.bindTexture(A, M.tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, k, v);
      gl.texStorage3D(A, Math.log2(M.side) + 1, gl.RGBA16F, M.side, M.side, M.room);
    }
    if (fresh.size) { gl.bindTexture(A, M.tex); for (const m of inUse) { const { card } = m, x = card.set; if (!fresh.delete(x)) continue; const down = Math.log2(M.side / x.big); M.sets.set(x, M.used); x.list.forEach((p, level) => { for (let k = 0; k < 3; k++) gl.texSubImage3D(A, down + level, 0, 0, M.used + k, p.w, p.h, 1, gl.RGBA, gl.FLOAT, card.sheet(level, k)); }); M.used += 3; } }
    if (M.rows < list.length) { M.rows = Math.max(16, list.length * 2); if (M.listTex) gl.deleteTexture(M.listTex); M.listTex = texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 5, M.rows); M.numbers = new Float32Array(M.rows * 20); }
    list.forEach((m, k) => { if (m.card.set) m.card.numbers(M.numbers, k * 20, M.sets.get(m.card.set)); });
    gl.bindTexture(gl.TEXTURE_2D, M.listTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 5, list.length, gl.RGBA, gl.FLOAT, M.numbers);
    const rows = Math.max(1, Math.ceil(M.end / 512)); let from = Math.floor(Math.min(M.from, M.end) / 512);
    if (rows > M.frameRows) { M.frameRows = rows * 2; if (M.frameTex) gl.deleteTexture(M.frameTex); M.frameTex = texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1024, M.frameRows); from = 0; }
    if (M.end > from * 512) { const need = rows * 4096; if (M.frames.length < need) { const more = new Float32Array(need); more.set(M.frames); M.frames = more; } gl.bindTexture(gl.TEXTURE_2D, M.frameTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, 1024, rows - from, gl.RGBA, gl.FLOAT, M.frames.subarray(from * 4096, need)); }
    M.from = Infinity;
  }
  // One model's triangles as the card reads them: for each corner its place, its facing, what it is made of, and which model and triangle it is of.
  function pack(e, F, U, at, number, frames = -1) {
    const { positions: P, normals: N } = e.mesh, n = e.mesh.triangles, m = materialOf(e), serial = on.still.serial = on.still.serial % 0x1fffff + 1;
    for (let t = 0, o = at; t < n; t++) for (let k = 0, i = t * 9; k < 3; k++, i += 3, o += FLOATS) { F[o] = P[i]; F[o + 1] = P[i + 1]; F[o + 2] = P[i + 2]; F[o + 3] = N[t * 3]; F[o + 4] = N[t * 3 + 1]; F[o + 5] = N[t * 3 + 2]; U[o + 6] = m; U[o + 7] = serial; U[o + 8] = (frames < 0 ? number : 0x40000000 + frames) + t; }
    return n * 3;
  }
  // A model seen in two pictures stays in the card's memory. One that is new each time (a car, put where it is now) goes over again,
  // and so does one that was changed where it stands: another colour, or its corners moved. Those are told by looking at a few of them,
  // which every move and turn of the whole model changes; who moves a single corner gives the mesh a `stamp`.
  // A mesh that has a stamp is not looked at: its stamp alone says whether it was changed (with some 460 models the look takes a millisecond).
  const LOOKS = 24;
  // What of a model isn't as it was: 0 nothing, 1 what it is made of, 2 its corners. (Asked of every model in every picture, so first by what is quickest told: whether it is the same list, the same number.)
  function changed_(at, e) {
    const { mesh } = e, P = mesh.positions, n = mesh.triangles, list = e.ramp || RAMPS.dense, lamp = e.emit ? lampOf(e) : 0, maps = e.maps ? mapsOf(e) : 0, mean = maps ? e.maps.mean : 0, gleam = gleamOf(e); let other = 0;
    if (at.list !== list) { at.list = list; const ramp = rampOf(list); if (at.ramp !== ramp) { at.ramp = ramp; other = 1; } }
    if (at.colour !== e.color || at.id !== e.id || at.lamp !== lamp || at.maps !== maps || at.mean !== mean || at.gleam !== gleam) { other = 1; at.colour = e.color; at.id = e.id; at.lamp = lamp; at.maps = maps; at.mean = mean; at.gleam = gleam; }
    if (at.positions !== P || at.n !== n || at.stamp !== mesh.stamp) { other = 2; at.positions = P; at.n = n; at.stamp = mesh.stamp; }
    if (mesh.stamp === undefined || mesh.stamp === null) { const N = mesh.normals; for (let k = 0; k < LOOKS; k++) { const t = Math.floor(k * n / LOOKS), i = t * 9 + k % 9, a = P[i], b = N[t * 3 + k % 3]; if (at.looks[k * 2] !== a || at.looks[k * 2 + 1] !== b) { other = 2; at.looks[k * 2] = a; at.looks[k * 2 + 1] = b; } } }
    return other;
  }
  function keep(e, at) {
    const S = on.still, count = e.mesh.triangles * 3, F = new Float32Array(count * FLOATS), size = FLOATS * 4;
    // (Where it lay before, if it still fits there.)
    if (at.first < 0 || at.room !== count) { at.first = S.used; at.room = count; S.used += count; }
    // (The same for how its pictures lie, if they have a way of their own.)
    let frames = -1; if (at.maps && ownWay(e)) { const M = on.maps; if (at.frames < 0 || at.framed !== e.mesh.triangles) { at.frames = M.kept; at.framed = e.mesh.triangles; M.kept += at.framed; } if (framed(e, at.frames)) frames = at.frames; }
    pack(e, F, new Uint32Array(F.buffer), 0, at.first / 3, frames);
    if (S.used * size > S.room) {
      const old = S.buf, was = S.vao, had = S.room; Object.assign(S, buffer(Math.max(S.used * size, S.room * 2, 1 << 20))); on.wedges.still = null;
      if (old) { gl.bindBuffer(gl.COPY_READ_BUFFER, old); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.ARRAY_BUFFER, 0, 0, Math.min(had, at.first * size)); gl.deleteBuffer(old); gl.deleteVertexArray(was); }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, S.buf); gl.bufferSubData(gl.ARRAY_BUFFER, at.first * size, F);
    at.kept = true; stats.held = S.used / 3;
  }
  // Which triangles of `meshes` there are to draw: those the card holds, in runs, and those that go over now (by `send_`, once all of a picture are sorted).
  // throwing: the same of those that throw shadows, their first triangles and how many, for those that are kept and for those that go over.
  function gather(meshes) {
    const firsts = [], counts = [], fresh = [], throwing = { kept: [], sent: [] }; let end = -1, tris = 0, total = 0;
    for (const e of meshes) {
      let at = on.held.get(e); const n = e.mesh.triangles * 3; if (!n) continue; tris += n / 3;
      if (!at) {
        if (!on.met.has(e)) { on.met.add(e); fresh.push(e); total += n; continue; }
        on.held.set(e, at = { first: -1, room: 0, kept: false, calm: 0, wait: 1, since: pictures, often: 0, positions: null, n: 0, list: null, colour: 0, id: 0, ramp: -1, lamp: 0, stamp: undefined, maps: 0, mean: 0, gleam: 0, frames: -1, framed: 0, looks: new Float32Array(LOOKS * 2) }); changed_(at, e); keep(e, at);
      } else {
        const what = changed_(at, e);
        // (The more often it changed of late, the longer it has to stand still before it is kept again. One that only got another colour or ramp is written anew where it lies,
        // unless it does that all the time: what is kept is drawn before what goes over, and of two faces in one plane the first one shows.)
        if (what) {
          const since = pictures - at.since; at.since = pictures; at.often = since < 4 ? at.often + 1 : 0;
          if (what === 1 && at.kept && at.often < 8) keep(e, at); else { at.kept = false; at.calm = 0; at.wait = since > 60 ? 2 : Math.min(32, at.wait * 2); }
        }
        else if (!at.kept && ++at.calm * 2 >= at.wait) keep(e, at);
      }
      if (!at.kept) { fresh.push(e); total += n; continue; }
      if (at.first === end) counts[counts.length - 1] += n; else { firsts.push(at.first); counts.push(n); }
      end = at.first + n; if (cutting && !e.emit && e.shadow !== false) run(throwing.kept, at.first / 3, n / 3);
    }
    stats.triangles += tris; stats.moving += total / 3;
    return { firsts, counts, total, fresh, start: 0, throwing };
  }
  const run = (list, first, n) => { const k = list.length; if (k && list[k - 2] + list[k - 1] === first) list[k - 1] += n; else list.push(first, n); };
  // (All in one go: the scene's, the layer's, and those that only throw shadows. Each list counts its triangles from a number of its own.)
  function send_(lists) {
    let total = 0; for (const it of lists) { it.start = total; total += it.total; }
    if (!total) return;
    const M = on.moving; if (M.data.length < total * FLOATS) { M.data = new Float32Array(Math.ceil(total * 1.5) * FLOATS); M.ints = new Uint32Array(M.data.buffer); if (M.buf) { gl.deleteBuffer(M.buf); gl.deleteVertexArray(M.vao); } Object.assign(M, buffer(M.data.byteLength)); on.wedges.moving = null; }
    lists.forEach((it, k) => { let o = it.start; for (const e of it.fresh) { let frames = -1; if (mapsOf(e) && ownWay(e)) { const n = framed(e, on.maps.end); if (n) { frames = on.maps.end; on.maps.end += n; } } if (cutting && !e.emit && e.shadow !== false) run(it.throwing.sent, o / 3, e.mesh.triangles); o += pack(e, M.data, M.ints, o * FLOATS, 0x80000000 + k * 0x10000000 + (o - it.start) / 3, frames); } });
    // (Room for these, in steps, not for the most there ever were: the first picture of a game sends all it has.)
    gl.bindBuffer(gl.ARRAY_BUFFER, M.buf); gl.bufferData(gl.ARRAY_BUFFER, 2 ** Math.ceil(Math.log2(total * FLOATS * 4)), gl.STREAM_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, M.data, 0, total * FLOATS);
  }
  // The step that lights characters, in as many kinds as were asked for: for the layer or not, with maps, with shadows, with reflections. Each is made when it is first needed.
  const lighting = (kind, apart, maps, gets, gleams = "") => (on.steps[kind * 16 + (gleams ? 8 : 0) + (apart ? 4 : 0) + (maps ? 2 : 0) + (gets ? 1 : 0)] ||= program(characters(kind, pick, apart ? "" : sky, apart, maps, gets, gleams), `the light on the ${apart ? "layer" : "scene"}${withWhat({ maps, shadows: gets, reflections: gleams })}`));
  const withWhat = (parts) => Object.keys(parts).filter((k) => parts[k]).map((v, k) => (k ? " and " : ", with ") + v).join("");
  let cutting = false;
  // Shadows, onto a sheet as large as S: of each character which lines to which lights something stands in. One sheet to four lines, one on the other in one texture.
  // (flipped: seen from behind a mirror, where what went one way round goes the other.)
  function throwOnto(k, S, all, sets_, shadows, cam, flipped = false) {
    const n = Math.ceil(all.length / 4); let D = on.cuts[k];
    if (!D || D.w !== S.w || D.h !== S.h || D.n < n) {
      if (D) { gl.deleteTexture(D.tex); gl.deleteFramebuffer(D.f); }
      D = on.cuts[k] = { w: S.w, h: S.h, n, tex: gl.createTexture(), f: gl.createFramebuffer() }; const A = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(A, D.tex);
      for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, q, v); gl.texStorage3D(A, 1, gl.RGBA8, D.w, D.h, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, D.f); for (let q = 0; q < n; q++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + q, D.tex, 0, q);
    }
    const { p, u } = on.throws, size = FLOATS * 4;
    gl.bindFramebuffer(gl.FRAMEBUFFER, D.f); gl.drawBuffers(Array.from({ length: D.n }, (_, q) => gl.COLOR_ATTACHMENT0 + q)); gl.viewport(0, 0, D.w, D.h); for (let q = 0; q < D.n; q++) gl.clearBufferfv(gl.COLOR, q, [0, 0, 0, 0]);
    gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.a); const m = S.w / cols, aspect = ch / cw;
    sets(u, { eye: cam.pos, ahead: cam.fw, right: cam.rt, up: cam.up, lens: [2 * cam.focal / cols, 2 * cam.focal / (rows * aspect), 0], view: [cam.focal * m, S.w / 2, S.h / 2, aspect] }); if (u.faces) gl.uniform1i(u.faces.at, 0);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.enable(gl.CULL_FACE); gl.cullFace(flipped ? gl.FRONT : gl.BACK);
    all.forEach((l, k) => {
      sets(u, { line: l.w ? [l.x - cam.pos[0], l.y - cam.pos[1], l.z - cam.pos[2], 1] : [l.x, l.y, l.z, 0], reach: l.w ? l.reach : 0, mark: k });
      for (const which of ["still", "moving"]) for (const it of sets_) {
        const runs = it.throwing[which === "still" ? "kept" : "sent"]; if (!runs.length) continue;
        // (Three corners at once to each wedge, from where they lie one after the other already.)
        let vao = on.wedges[which]; if (!vao) { vao = on.wedges[which] = gl.createVertexArray(); gl.bindVertexArray(vao); for (let q = 0; q < 3; q++) { gl.enableVertexAttribArray(q); gl.vertexAttribDivisor(q, 1); } } else gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, on[which].buf);
        for (let r = 0; r < runs.length; r += 2) { for (let q = 0; q < 3; q++) gl.vertexAttribPointer(q, 3, gl.FLOAT, false, size * 3, runs[r] * size * 3 + q * size); gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, runs[r + 1]); stats.calls++; }
      }
    });
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
  }
  const letGo = () => { on.held = new WeakMap(); on.still.used = 0; on.maps.kept = 0; };
  // The picture that the mirrors' views go into: two sheets for each, what is seen and how far off, and those averaged down. Its sides end on a whole block of the coarsest.
  function mirrorsOf(most, levels) {
    const block = 1 << levels - 1, w = Math.ceil(cols / block) * block, h = Math.ceil(rows / block) * block; let G = on.mirrors; if (G && G.w === w && G.h === h) return G;
    if (G) { gl.deleteTexture(G.tex); G.f.forEach((f) => gl.deleteFramebuffer(f)); }
    G = on.mirrors = { w, h, tex: gl.createTexture(), f: [] }; const A = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(A, G.tex);
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, q, v); gl.texStorage3D(A, levels, gl.RGBA16F, w, h, most * 2);
    for (let k = 0; k < most; k++) { const f = gl.createFramebuffer(); G.f.push(f); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let q = 0; q < 2; q++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + q, G.tex, 0, k * 2 + q); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
    return G;
  }
  // 1. Faces, onto the sheet S. (step: another program that does it, and what that wants to know beside.)
  function faces(S, all, cam, near, focal, aspect, cull, step = on.faces, also = null) {
    const { p, u } = step;
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.f); gl.viewport(0, 0, S.w, S.h); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); if (cull) gl.enable(gl.CULL_FACE);
    gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferuiv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [0]);
    gl.useProgram(p); sets(u, { eye: cam.pos, ahead: cam.fw, right: cam.rt, up: cam.up, lens: [2 * focal / cols, 2 * focal / (rows * aspect), near] }); if (also) sets(u, also);
    for (const them of Array.isArray(all) ? all : [all]) { const { firsts, counts, total } = them; stats.calls += firsts.length + (total ? 1 : 0);
    if (firsts.length) { gl.bindVertexArray(on.still.vao); runs(firsts, counts); }
    if (total) { gl.bindVertexArray(on.moving.vao); gl.drawArrays(gl.TRIANGLES, them.start, total); } }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  }

  const bind = (u, all) => { let k = 0; for (const n in all) if (u[n]) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, all[n] || on.empty); gl.uniform1i(u[n].at, k++); } };
  // A picture of the game's own, { width, height, data }, as the card has it: sent when it is new, or has another `stamp`, and after `put` what was changed in it.
  function pictureOf(v, name) {
    const { width: w, height: h, data } = v, many = data.length / (w * h), whole_ = !(data instanceof Float32Array), k = [1, 2, 3, 4].indexOf(many);
    if (k < 0 || !(w > 0 && h > 0) || (whole_ && data.BYTES_PER_ELEMENT !== 1)) throw new TypeError(`fried-card: rules.own.${name}: a picture is { width, height, data }, data a Uint8Array or a Float32Array with 1 to 4 numbers a point; got ${w} x ${h} and ${data.length} numbers`);
    let it = on.pictures.get(v); const shape = w + " " + h + " " + many + whole_ + !!v.smooth + !!v.repeat, form = [gl.RED, gl.RG, gl.RGB, gl.RGBA][k], type = whole_ ? gl.UNSIGNED_BYTE : gl.FLOAT, marks = changes.get(v);
    if (it && it.shape === shape && it.stamp === v.stamp && !marks) return it.tex;
    if (!it || it.shape !== shape) {
      if (it) gl.deleteTexture(it.tex);
      let smooth = !!v.smooth; if (smooth && !whole_ && !gl.getExtension("OES_texture_float_linear")) { smooth = false; warnOnce(`rules.own.${name}: this card can't draw a picture of fractions smooth; it is drawn point by point.`); }
      it = { tex: texture(smooth), shape, stamp: v.stamp }; on.pictures.set(v, it); if (v.repeat) for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.REPEAT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, (whole_ ? [gl.R8, gl.RG8, gl.RGB8, gl.RGBA8] : [gl.R32F, gl.RG32F, gl.RGB32F, gl.RGBA32F])[k], w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, form, type, data);
    } else {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, it.tex);
      if (it.stamp !== v.stamp) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, form, type, data);
      else { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w); for (const [x, y, a, b] of marks) { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, a, b, form, type, data); } for (const n of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(n, 0); }
      it.stamp = v.stamp;
    }
    changes.delete(v); return it.tex;
  }
  const changes = new WeakMap();
  /** Part of a picture of the game's own was written to: x, y, w, h of it go to the card with the next scene that uses it. */
  function put(picture, x = 0, y = 0, w = picture.width - x, h = picture.height - y) {
    const a = Math.max(0, x), b = Math.max(0, y), c = Math.min(picture.width, x + w) - a, d = Math.min(picture.height, y + h) - b; if (!(c > 0 && d > 0)) return;
    const list = changes.get(picture) || changes.set(picture, []).get(picture); if (list.length > 63) list.splice(0, 64, [0, 0, picture.width, picture.height]); else list.push([a, b, c, d]);
  }
  const three = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  function go({ p }, S, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, S ? S.f : null); gl.viewport(0, 0, w, h); gl.useProgram(p); gl.bindVertexArray(on.none); }
  const fire = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  /** The grid's size, as fried-grid's `resize`. */
  function resize(c, r, cssW, cssH, ratio = 1) {
    const w = Math.max(2, Math.floor(cssW * ratio / c + 1e-6)), h = Math.max(2, Math.floor(cssH * ratio / r + 1e-6));
    dpr = ratio;
    if (canvas.style) { canvas.style.width = (c * w / dpr) + "px"; canvas.style.height = (r * h / dpr) + "px"; }
    if (c === cols && r === rows && w === cw && h === ch) return false;
    cols = c; rows = r; cw = w; ch = h; canvas.width = c * w; canvas.height = r * h; shown = null;
    return true;
  }

  // 3 and on: the sheets of characters onto the screen, smeared if they are to be, and what goes over them.
  function paint({ per, blur, along = null, layered, laid, hiding, wide }) {
    const W = cols * cw, H = rows * ch, big = whole(), S = on.sheets, smear = blur && smearOf(blur);
    {
      const { u } = on.paint, tiny = per > 1 ? little(per) : big, small = per > 1 ? S.small : S.big, off = tiny.many > 1 ? 1 : 0;
      go(on.paint, smear ? sheet("picture", W, H, gl.RGBA8, { one: true, smooth: true }) : null, W, H);
      bind(u, { cells: S.big.a, smallCells: small.a, glyphs: big.tex, smallGlyphs: tiny.tex });
      sets(u, { cell: [cw, ch, big.row, 0], little: [tiny.w - off, tiny.h - off, tiny.row, 0], per, kinds: tiny.many, down: H }); fire();
    }
    if (smear) { smear_(); go(on.smear, null, W, H); bind(on.smear.u, { picture: S.picture.a }); sets(on.smear.u, smear); fire(); }
    if (layered || laid) {
      const { u } = laid_(); go(on.laid, null, W, H); gl.enable(gl.BLEND);
      const lay = (sheet, from, to, at) => { bind(u, { sheetCells: sheet.a, cells: S.big.a, coarse: at && wide.a, coarseIds: at && wide.b, layerFaces: at && layered && S.layer.a, layerIds: at && layered && S.layer.b, at: at || big.tex, glyphs: big.tex }); sets(u, { cell: [cw, ch, big.row, 0], laid: [from, to], down: H, wide_: wide ? wide.w / cols : 1, hiding: !!at, layered: !!(at && layered) }); fire(); };
      // (A layer smeared by itself: first onto a picture of its own, clear where nothing of it is, and that laid over.)
      const own = layered && along && smearOf({ ...along, ground: null });
      if (own) {
        const T = sheet("alone", W, H, gl.RGBA8, { one: true, smooth: true }); go(on.laid, T, W, H); gl.disable(gl.BLEND); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); lay(S.layerCells, 0, rows, null);
        smear_(); go(on.smear, null, W, H); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); bind(on.smear.u, { picture: T.a }); sets(on.smear.u, own); fire(); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); if (laid) go(on.laid, null, W, H);
      } else if (layered) lay(S.layerCells, 0, rows, null);
      if (laid) lay(S.over, laid[0], laid[1], hiding ? S.at.a : null);
      gl.disable(gl.BLEND);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  // How the picture is smeared, from what a game says in CSS pixels; null where it is too little to see.
  function smearOf({ at = null, by = [0, 0], grow = 0, clear = 0, full = 0, much = 1, middle = 0, ground = null, gain = null, taps = 32 }) {
    const w = cols * cw / dpr, h = rows * ch / dpr, [x, y] = at || [w / 2, h / 2], run = Math.hypot(by[0], by[1]), long = grow ? Math.abs(grow) * Math.max(x, w - x, h - y, y) : run;
    const k = grow ? 1 : Math.min(1, Math.max(0, (long - 1.5) / 2.5)) * much, way = grow ? much : k;
    if (!(long > 1.5) || !(way > 0) || (grow && Math.abs(grow) < 0.004)) return null;
    // (Thin strokes on one flat ground go dim when they are spread out, and an eye would not see them so.)
    const l = grow ? long / 2 : long, more = gain !== null ? gain : ground === null ? 1 : grow ? Math.min(3.4, 1 + 1.4 * Math.min(1, l / 24) + Math.max(0, l - 24) / 60) : Math.min(4, 1 + 1.4 * Math.min(1, l / 24) + Math.max(0, l - 24) / 70), flat = ground === null ? [0, 0, 0] : three(ground);
    return { at: [x * dpr, rows * ch - y * dpr], by: [by[0] * dpr, -by[1] * dpr], grow, clear: full > clear ? [clear * dpr, full * dpr] : [-2, -1], much: way, middle, gain: more, lies: flat.map((c) => c / 255 * (more - 1)), taps: Math.max(4, Math.min(taps, Math.ceil(long * dpr / 2) + 1)) };
  }

  /**
   * Draws a scene. Returns false where nothing could be drawn: the size isn't known yet, or the card's memory is lost.
   * scene: { camera, meshes, sun, lights, ambient, outline?, creases? }, as fried-mesh's.
   * options:
   *   look, backing   a look of fried-look's, and the game's fried-backing setting
   *   ground          the colour behind everything (the look's)
   *   cull, fade      as fried-mesh's
   *   small           { per: 3, from: 100, to, more: 1, outline, creases }: per x per small characters where a thing is at least `from`
   *                   off and at most `to`; more: the characters' tone, times this; outline, creases: as the scene's, for these alone
   *   behind          a fried-grid as wide as the picture, from its top row down: what shows where no model is (a sky)
   *   layer           { meshes, blur }: models on a layer of their own, hidden by the scene's where those are nearer, sharp unless they
   *                   have a blur of their own
   *   over            a fried-grid as large as the picture, laid over it all: a cell without a character on TRANSPARENT is nothing, a
   *                   character on TRANSPARENT stands on what is there, one whose ink is TRANSPARENT takes the ink of what is there. Or
   *                   { grid, at }: at, how far off each of its characters is, along the line of sight; hidden where something is nearer
   *   blur            speed: { at: [x, y], grow } out from a spot, or { by: [dx, dy], at } along a way; clear, full: how far from there
   *                   it is sharp, and all smear; much: how much of it (1); ground: the one flat ground, whose thin strokes are kept from
   *                   going dim (null: colours behind them). CSS pixels
   *   ask             true: what lies where comes back in `last`, a picture or two later. "colours": the inks and grounds too
   *   maps            false: every model without its maps (fried-maps)
   *   shadows         what fried-shadows' createShadows gave: models throw shadows, on each other and on the layer's
   *   reflections     what fried-reflections' createReflections gave: wet ground, water, windows and polished things show what is round them
   *   steps           how many shades light has (10 on models with maps, as it falls on the others; 0: smooth)
   *   rules           what a `pick` would have said:
   *     from          ids below this have grain and what follows (all)
   *     evenly        the tone of flat ground's own colour behind its characters, times this (1)
   *     high          grain changes with the height too, this many times a metre (0)
   *     air           { from, over, keep }: evening air, tone down to `keep` with the distance
   *     veil          { from, to }: far things fade into `ground`
   *     beam          { at: [x, z], way: [x, z], reach, wide, spread, under, times }: headlights on what lies lower than `under`
   *     height        { at, over }: warm above the height `at`, blue below it, all of it at `over` metres
   *     lift          { from, to, least, times }, or up to four: the tone of these ids is least + times * tone
   *     band          { ramp, from: 26, over: 60, lit: 0.75, times: 0.9 }: ground of this ramp turns into one pale band far off and in the beam
   *     breath        { from, to, within }, or up to four: these ids stand on a little of their own ink, up to `within` metres off
   *     own           { name: number, list or picture }: the uniforms of the game's own `pick` and `sky`; a picture is { width, height, data }
   * @param {any} scene
   * @param {any} options
   */
  // (An extra that the card doesn't do is found by leaving one out after the other, then two, then all: the picture that comes of it is the one that is seen.)
  const render = (scene, options) => one(() => {
    const o = without(options, leftOut);
    try { return picture(scene, o); } catch (e) {
      const had = Object.keys(EXTRAS).filter((k) => inUse.includes(k)), ways = []; if (!spare || !had.length || !(e instanceof Refused) || (e.again && tries + 1 < TRIES) || gl.isContextLost()) throw e;
      for (let bits = 1; bits < 1 << had.length; bits++) ways.push(had.filter((_, k) => bits >> k & 1)); ways.sort((a, b) => a.length - b.length);
      for (const some of ways) {
        settle(); let ok; try { ok = picture(scene, without(o, some)); } catch (q) { if (!(q instanceof Refused) || gl.isContextLost()) throw q; continue; }
        for (const k of some) leftOut.add(k); note(`The graphics card doesn't do the ${listed_(some)}, so they are left out.`, e.message); return ok;
      }
      throw e;
    }
  });
  /** @param {any} scene @param {any} options */
  function picture(scene, { look, backing = null, ground = look && look.ground, cull = false, fade = 1, small = null, behind = null, layer = null, over = null, blur = null, ask = false, rules = {}, maps = true, steps, shadows = null, reflections = null } = {}) {
    if (!look) throw new TypeError("fried-card: render(scene, { look }): it takes its characters and inks from a look, createLook(\"scratch\") say.");
    if (!on) on = begin();
    // (A game that shows ever new places or colours: once most of what is kept is no longer drawn, it is let go of, and what is still there goes over anew.)
    if (matCount > 12000) { mats.clear(); matCount = 0; letGo(); } else if (on.maps.list.length > 4000) { mats.clear(); matCount = 0; letGo(); on.maps.list = []; on.maps.asked = []; on.maps.at = new WeakMap(); } else if (on.still.used > 3e6 && on.still.used > stats.triangles * 24) letGo();
    laying = maps !== false; inUse = [];
    collect(); pictures++; stats.triangles = stats.moving = stats.calls = 0;
    const per = small && small.per > 1 ? Math.max(1, Math.min(Math.floor(small.per), Math.floor(cw / 2))) : 1, W = cols * per, H = rows * per, aspect = ch / cw;
    const cam = createCamera(scene.camera, { cols, rows, aspect }), near = Math.max(1e-6, Math.hypot(...scene.camera.look.map((v, i) => v - cam.pos[i])) * 1e-3), odd = per % 2 === 1;
    if (!on.lines) on.lines = LINES.map((c) => slotOf(cp(c)));
    const sun = scene.sun ? { ...scene.sun, col: tint(scene.sun.col) } : { dir: norm([0, 1, 2].map((k) => cam.rt[k] * 0.55 - cam.up[k] * 0.75 + cam.fw[k] * 0.4)), col: [1, 0.97, 0.92], power: 1.05 }, power = sun.power === undefined ? 1 : sun.power, lamps = (scene.lights || []).map(lightOf);
    if (lamps.length > MOST) { warnOnce(`${lamps.length} lights, and a picture takes ${MOST}: the nearest are used.`); const far = (l) => Math.hypot(...l.p.map((v, k) => v - cam.pos[k])); lamps.sort((a, b) => far(a) - far(b)); lamps.length = MOST; }
    // (Shadows: which lines there are to which lights, and whether any at all.)
    if (shadows && (typeof shadows.lines !== "function" || !shadows.card)) throw new TypeError("fried-card: shadows come from fried-shadows: card.render(scene, { look, shadows: createShadows() })");
    const cut = shadows ? shadows.lines(scene.sun ? sun : null, lamps) : []; cutting = cut.length > 0; if (cutting) uses("shadows");
    // (Reflections: a view from behind each mirror. A card that can't keep pictures of fractions draws none, and what reflects shows the sky and the lamps.)
    if (reflections && (typeof reflections.cast !== "function" || !reflections.card)) throw new TypeError("fried-card: reflections come from fried-reflections: card.render(scene, { look, reflections: createReflections() })");
    const seen = reflections ? reflections.card.start([...(scene.meshes || []), ...(layer && layer.meshes || [])], cam, scene.ambient || [0.14, 0.14, 0.15], sun, cols, rows, !!gl.getExtension("EXT_color_buffer_float")) : null; gleaming = seen ? reflections : null; if (seen) uses("reflections");
    // 1. Faces. (What a whole character shows is what its middle one of 3 x 3 shows. With 2 x 2 none lies in the middle: once more, for those.)
    const F = sheet("faces", W, H, gl.RGBA32UI, { deep: true }), C = odd ? F : sheet("coarse", cols, rows, gl.RGBA32UI, { deep: true }), them = gather(scene.meshes || []), top = layer && layer.meshes && layer.meshes.length ? gather(layer.meshes) : null, also = cutting && shadows.also && shadows.also.length ? gather(shadows.also) : null, beside = seen && reflections.also && reflections.also.length ? gather(reflections.also) : null; on.maps.end = on.maps.kept; send_([them, ...(top ? [top] : []), ...(also ? [also] : []), ...(beside ? [beside] : [])]);
    // (With maps on some model the characters are lit by a longer step, made when the first one comes. All the steps of the picture are asked for here, before anything is drawn.)
    const laid = on.maps.seen === pictures; if (laid) { uses("maps"); layMaps(); }
    const kind = look.lit ? 3 : look.paper ? 2 : look.mono ? 1 : 0, lit = (apart) => lighting(kind, apart, laid ? lines : "", cutting ? shadows.card.gets : "", seen ? reflections.card.lines : ""), dark = cutting && !!reflections && reflections.shadows, [chars, above, glass] = together([() => lit(false), top && (() => lit(true)),
      seen && seen.views.length && (() => (on.glass[(laid ? 2 : 0) + (dark ? 1 : 0)] ||= program(characters(0, "", "", false, laid ? lines : "", dark ? shadows.card.gets : "", "", reflections.card.glass), `the light in the mirrors${withWhat({ maps: laid, shadows: dark })}`))), seen && seen.views.length && (() => (on.behind ||= program(reflections.card.faces.map((text) => HEAD + text), "which face each character of a mirror shows"))),
      cutting && (() => (on.throws ||= program(shadows.card.throws.map((text) => HEAD + text), "where shadows fall"))), side() && (over || top) && laid_, side() && (blur || (top && layer.blur)) && smear_, ask && (() => (on.tell ||= program(TELL, "what lies where")))]);
    faces(F, them, cam, near, cam.focal, aspect, cull); if (!odd) faces(C, them, cam, near, cam.focal, aspect, cull);
    if (top) { faces(sheet("layer", cols, rows, gl.RGBA32UI, { deep: true }), top, cam, near, cam.focal, aspect, cull); } else layer = null;
    if (cutting) { const list = [them, ...(top ? [top] : []), ...(also ? [also] : [])]; throwOnto("faces", F, cut, list, shadows, cam); if (!odd) throwOnto("coarse", C, cut, list, shadows, cam); if (top) throwOnto("layer", on.sheets.layer, cut, list, shadows, cam); }
    // 2. Characters.
    const lampList = new Float32Array(MOST * 8); lamps.forEach((l, k) => lampList.set([...l.p, l.power, ...l.col, l.r], k * 8));
    const { air, veil, beam, height, band, own } = rules, four = (v, make) => { const list = Array.isArray(v) ? v : v ? [v] : []; if (list.length > 4) warnOnce("lift and breath take four ranges of ids at most."); return [0, 1, 2, 3].flatMap((k) => (list[k] ? make(list[k]) : [0, -1, 0, 0])); };
    let skies = 0; if (behind) { if (behind.cols !== cols) throw new RangeError(`fried-card: behind is ${behind.cols} characters wide and the picture ${cols}`); skies = Math.min(rows, behind.rows); send(sheet("behind", cols, rows, gl.RG32UI, { one: true }), behind, 0, 0, cols, skies, 0, 0, true); }
    const coloured = backing && backing.on, flat = coloured ? backing.flat : ground, common = {
      eye: cam.pos, ahead: cam.fw, right: cam.rt, up: cam.up, wide_: C.w / cols, sun: sun.dir, sunlight: sun.col.map((c) => c * power), shade: scene.ambient || [0.14, 0.14, 0.15], ground: three(ground), plain: three(flat), behind: coloured ? backing.strength : 0,
      four: 4, two: 2, pen: three(look.ink ?? 0x241810), sheet: look.lit ? Math.min(1, luma(look.ground) / luma(0xf4f0e6)) : 1, fade,
      lines: scene.outline !== false, crease: foldAt(scene.creases), far: small && per > 1 ? [small.from === undefined ? 100 : small.from, small.to === undefined ? 1e30 : small.to] : [1e30, 1e30], skies,
      from: rules.from === undefined ? 1e9 : rules.from, evenly: rules.evenly === undefined ? 1 : rules.evenly, high: rules.high || 0, air: air ? [air.from || 0, air.over, air.keep === undefined ? 1 : 1 - air.keep, 0] : [0, 0, 0, 0], veil: veil ? [veil.from, veil.to, 0, 0] : [0, 0, 0, 0],
      beam: beam && beam.reach > 0 ? [...beam.at, ...beam.way, beam.wide, beam.spread, beam.under === undefined ? 1e9 : beam.under, 0, beam.reach, beam.times, 0, 0] : new Float32Array(12), height: height ? [height.at, height.over, 0, 0] : [0, 0, 0, 0],
      lift: four(rules.lift, (l) => [l.from, l.to, l.least, l.times]), breath: four(rules.breath, (l) => [l.from, l.to === undefined ? 1e9 : l.to, l.within === undefined ? 1e30 : l.within, 0]),
      strip: band ? [band.from === undefined ? 26 : band.from, band.over || 60, band.lit === undefined ? 0.75 : band.lit, band.times === undefined ? 0.9 : band.times] : [0, 1, 0, 0], stripe: band ? [rampOf(band.ramp), slotOf(45), slotOf(58), slotOf(46)] : [-1, 0, 0, 0],
      line: on.lines, lamps: lampList, lit_: lamps.length, steps: steps || 0, finely: steps === undefined ? 10 : steps, mapSide: on.maps.side,
      ...(cutting ? { darkness: shadows.dark, sheets: Math.ceil(cut.length / 4), linesOf: Array.from({ length: 33 }, (_, j) => [shadows.out.first[j], cut.filter((l) => l.light === j).length]) } : {}),
      ...(seen ? seen.numbers : {}),
    };
    // What is the game's own: numbers as they are, pictures each on a unit of its own (from the last one down; one that a number names is left to whoever named it).
    const mine = [], taken = new Set(); if (own) for (const n in own) { const v = own[n]; if (v && v.data && v.width) mine.push([n, pictureOf(v, n)]); else { common[n] = v; const u = chars.u[n]; if (u && u.type === gl.SAMPLER_2D) taken.add(v); } }
    if (matDirty) { matDirty = false; gl.bindTexture(gl.TEXTURE_2D, on.matTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, 128, gl.RGBA_INTEGER, gl.UNSIGNED_INT, matData); }
    if (rampDirty) { rampDirty = false; gl.bindTexture(gl.TEXTURE_2D, on.rampTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LONGEST, LISTS, gl.RED_INTEGER, gl.UNSIGNED_INT, rampData); }
    if (own && !on.told) { on.told = true; for (const n in own) if (!chars.u[n]) warnOnce(`rules.own.${n}: neither pick nor sky has a uniform of that name that it uses.`); }
    // (Shadows take the first place that the game has not named for itself.)
    const least = laid ? 11 : 8; let shade = least; while (cutting && taken.has(shade)) shade++; let mirror = cutting ? shade + 1 : least; while (seen && taken.has(mirror)) mirror++; if (shade > 15 || (seen && mirror > 15)) throw new Error("fried-card: no place left for the shadows and reflections among the game's own pictures");
    // S: which faces, D: onto what. step: how many of S's points a character of D is wide.
    // (view: another camera than the picture's own, that of a mirror.)
    const work = (what, S, D, step, part, view = cam, cutsOf = S === on.sheets.layer ? "layer" : S === F ? "faces" : "coarse") => {
      go(what, D, D.w, D.h); const m = S.w / cols;
      bind(what.u, { faces: S.a, ids: S.b, coarse: C.a, coarseIds: C.b, fineIds: F.b, materials: on.matTex, ramps: on.rampTex, skyCells: skies ? on.sheets.behind.a : null });
      if (laid) for (const [n, tex, at, kind] of [["mapPictures", on.maps.tex, 8, gl.TEXTURE_2D_ARRAY], ["mapList", on.maps.listTex, 9, gl.TEXTURE_2D], ["mapFrames", on.maps.frameTex, 10, gl.TEXTURE_2D]]) if (what.u[n]) { gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(kind, tex); gl.uniform1i(what.u[n].at, at); }
      if (cutting && what.u.cuts) { gl.activeTexture(gl.TEXTURE0 + shade); gl.bindTexture(gl.TEXTURE_2D_ARRAY, on.cuts[cutsOf].tex); gl.uniform1i(what.u.cuts.at, shade); }
      if (seen && what.u.glass) { gl.activeTexture(gl.TEXTURE0 + mirror); gl.bindTexture(gl.TEXTURE_2D_ARRAY, on.mirrors ? on.mirrors.tex : null); gl.uniform1i(what.u.glass.at, mirror); }
      sets(what.u, common); let unit = 16; for (const [n, tex] of mine) if (what.u[n]) { do unit--; while (taken.has(unit) || (cutting && unit === shade) || (seen && unit === mirror)); if (unit < least) throw new Error(`fried-card: a scene takes up to eight pictures of the game's own, five beside maps, one less with shadows and one less with reflections`); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(what.u[n].at, unit); }
      const tiny = D === on.sheets.small; sets(what.u, { step_: step, view: [cam.focal * m, S.w / 2, S.h / 2, aspect], per: part ? 1 : per, small: tiny, more: tiny && small.more !== undefined ? small.more : 1 });
      if (tiny && small.outline !== undefined) set(what.u, "lines", small.outline); if (tiny && small.creases !== undefined) set(what.u, "crease", foldAt(small.creases)); if (view !== cam) sets(what.u, { eye: view.pos, ahead: view.fw, right: view.rt, up: view.up }); fire();
    };
    // What the mirrors show: the same models once more for each, and lit as they are here.
    if (seen && seen.views.length) {
      const { card } = reflections, G = mirrorsOf(card.most, card.levels), S = sheet("behindGlass", cols, rows, gl.RGBA32UI, { deep: true }), all = [them, ...(top ? [top] : []), ...(beside ? [beside] : [])], throwing = [...all, ...(also ? [also] : [])];
      for (const { k, eye, up, part: [x0, y0, x1, y1], floor } of seen.views) {
        const w = Math.min(G.w, Math.ceil(x1 / 32) * 32) - x0, h = Math.min(G.h, Math.ceil(y1 / 32) * 32) - y0, whole = x1 - x0 === cols && y1 - y0 === rows; if (!whole) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h); }
        faces(S, all, eye, near, cam.focal, aspect, false, on.behind, { glassUp: up, floor_: floor, middle: [cols / 2, rows / 2] });
        if (dark) throwOnto("glass", S, cut, throwing, shadows, eye, true);
        work(glass, S, { f: G.f[k], w: G.w, h: G.h }, 1, true, eye, "glass"); if (!whole) gl.disable(gl.SCISSOR_TEST);
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, G.tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    } else if (seen) mirrorsOf(reflections.card.most, reflections.card.levels);
    work(chars, C, sheet("big", cols, rows, gl.RG32UI, { one: true }), C.w / cols, false);
    if (per > 1) work(chars, F, sheet("small", W, H, gl.RG32UI, { one: true }), 1, false);
    if (layer) work(above, on.sheets.layer, sheet("layerCells", cols, rows, gl.RG32UI, { one: true }), 1, true);
    if (ask) tell(C, !!layer, ask === "colours", cam);
    shown = { per, blur, along: layer && layer.blur, layered: !!layer, wide: C, ...cover(over) };
    paint(shown); prove();
    for (const k of came.keys()) if (!inUse.includes(k)) came.delete(k);
    return true;
  }
  // (Asked once, and again after a new step or another size: a card that refuses something says so nowhere else, and the page would stay dark. Asking holds the page up, so not at every picture.)
  function prove() {
    if (proved) return; const e = gl.getError(); if (!e) { proved = true; return; }
    for (let k = 0; k < 8 && gl.getError(); k++);
    if (!gl.isContextLost()) throw new Refused(`fried-card: the card refused a step (0x${e.toString(16)})`, e === gl.OUT_OF_MEMORY ? "The graphics card has no memory left for this." : "The graphics card refused to draw.", true);
  }

  // -- characters worked out elsewhere
  let pairs = new Uint32Array(0);
  // `laid`: a sheet that shows what is under it: bit 7 says that a cell has a ground of its own, bit 6 that its ink is what is there.
  function send(S, g, x, y, w, h, x0, y0, laid = false) {
    const n = w * h * 2; if (pairs.length < n) pairs = new Uint32Array(n);
    const A = pairs, turn = (c) => (c & 255) << 16 | c & 0xff00 | c >> 16 & 255, bare = laid ? 128 : 0; let was = -1, slot = 0, wasInk = -1, b = 0;
    for (let r = 0, o = 0; r < h; r++) for (let c = 0, i = (y + r) * g.cols + x; c < w; c++, i++, o += 2) {
      const k = g.ch[i], f = g.fg[i], p = g.bg[i];
      if (k === SMALL) { A[o] = 0; A[o + 1] = laid ? 0 : 0x80000000; continue; }
      if (k !== was) { was = k; slot = slots.get(k); if (slot === undefined) slot = slotOf(k); }
      if (f !== wasInk) { wasInk = f; b = f === TRANSPARENT ? 0 : inkBand(f); }
      const code = slot === 0 || (f === p && f !== TRANSPARENT) ? 0 : slot * BANDS + b;
      A[o] = turn(f) | (code & 255) << 24; A[o + 1] = turn(p) | (code >> 8 | (p === TRANSPARENT ? 0 : bare) | (laid && f === TRANSPARENT && code ? 64 : 0)) << 24;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, S.a); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RG_INTEGER, gl.UNSIGNED_INT, A);
  }
  // The sheet that goes over it all: only the rows that hold something.
  function cover(over) {
    const g = over && (over.grid || over), at = over && over.grid ? over.at : null; if (!g) return { laid: null, hiding: false };
    if (g.cols !== cols || g.rows !== rows) throw new RangeError(`fried-card: over is ${g.cols} x ${g.rows} characters and the picture ${cols} x ${rows}`);
    let first = 0, last = g.n - 1; const none = (i) => g.bg[i] === TRANSPARENT && (g.ch[i] === 32 || g.ch[i] === 0x2800);
    while (first <= last && none(first)) first++; if (first > last) return { laid: null, hiding: false }; while (none(last)) last--;
    const a = Math.floor(first / cols), b = Math.floor(last / cols) + 1; send(sheet("over", cols, rows, gl.RG32UI, { one: true }), g, 0, a, cols, b - a, 0, a, true);
    if (at) { const S = sheet("at", cols, rows, gl.R32F, { one: true }); gl.bindTexture(gl.TEXTURE_2D, S.a); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, cols, b - a, gl.RED, gl.FLOAT, at.subarray(a * cols, b * cols)); }
    return { laid: [a, b], hiding: !!at };
  }
  /** Paints a fried-grid (as large as `resize` said), and with it fried-fine's small characters, as fried-grid's own renderer does. blur, over: as render's (what was drawn elsewhere hides nothing by itself: only the game knows how far off it is). */
  const draw = (grid, options = undefined) => one(() => laidOut(grid, options));
  /** @param {any} grid @param {any} options */
  function laidOut(grid, { small: fine = null, blur = null, over = null } = {}) {
    if (grid.cols !== cols || grid.rows !== rows) return false;
    if (!on) on = begin();
    collect();
    const per = fine && fine.per > 1 && fine.grid ? fine.per : 1;
    send(sheet("big", cols, rows, gl.RG32UI, { one: true }), grid, 0, 0, cols, rows, 0, 0);
    if (per > 1) send(sheet("small", cols * per, rows * per, gl.RG32UI, { one: true }), fine.grid, 0, 0, fine.grid.cols, fine.grid.rows, fine.x * per, fine.y * per);
    shown = { per, blur, layered: false, wide: null, ...cover(over && over.grid ? over.grid : over) };
    paint(shown); prove();
    return true;
  }
  /** The last picture once more, just as it was: a browser forgets a card's picture once it is on the screen, so call this right before copying the canvas at any other moment than after drawing. */
  function again() { return !!on && !!shown && one(() => { paint(shown); return true; }); }

  // -- asking what lies where
  // The card writes it out, into memory of its own, and says when that is done. Nobody waits: it is fetched at the next picture that finds it done.
  let last = null;
  function tell(C, layered, colours, cam) {
    if (on.asked.length > 2) return;                               // (three on the way already: this picture isn't asked about)
    on.tell ||= program(TELL, "what lies where");
    const lists = colours ? 4 : 2, n = cols * rows, points = Math.ceil(n / 4), h = Math.ceil(points * lists / ROW), S = sheet("told", ROW, h, gl.RGBA32UI, { one: true }), { u } = on.tell, buf = gl.createBuffer(), big = on.sheets.big, L = on.sheets.layer;
    go(on.tell, S, ROW, h); bind(u, { coarse: C.a, coarseIds: C.b, layerFaces: layered && L.a, layerIds: layered && L.b, materials: on.matTex, cells: big.a });
    sets(u, { lay: [cols, n, points, 0], wide_: C.w / cols, layered }); fire();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, ROW * h * 16, gl.STREAM_READ); gl.readPixels(0, 0, ROW, h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!done) { gl.deleteBuffer(buf); return; }       // (the card is going)
    on.asked.push({ buf, done, cols, rows, n, points, colours, eye: cam, picture: pictures }); gl.flush();
  }
  function collect() {
    let got = null;
    while (on.asked.length) {
      const a = on.asked[0], s = gl.clientWaitSync(a.done, 0, 0); if (s !== gl.ALREADY_SIGNALED && s !== gl.CONDITION_SATISFIED) break;
      on.asked.shift(); gl.deleteSync(a.done); if (got) gl.deleteBuffer(got.buf); got = a;       // (two done at once: the newer one)
    }
    if (!got) return;
    const { n, points, buf } = got, size = points * 4;
    if (!last || last.room !== size || !!last.fg !== got.colours) { const all = new ArrayBuffer(size * 4 * (got.colours ? 4 : 2)); last = { room: size, all: new Uint32Array(all), depth: new Float32Array(all, 0, n), ids: new Int32Array(all, size * 4, n), fg: got.colours ? new Uint32Array(all, size * 8, n) : null, bg: got.colours ? new Uint32Array(all, size * 12, n) : null, cols: 0, rows: 0, eye: null, picture: 0 }; }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, last.all); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buf);
    last.cols = got.cols; last.rows = got.rows; last.eye = got.eye; last.picture = got.picture;
  }
  /** Whether something stands before p, a spot in the world: by at least `slack`, in the last picture the card told of. false for a spot outside that picture, and while nothing is known. */
  function hides(p, slack = 0) {
    if (!last) return false;
    const q = last.eye.project(p); if (!q) return false; const x = Math.floor(q[0]), y = Math.floor(q[1]);
    return x >= 0 && y >= 0 && x < last.cols && y < last.rows && last.depth[y * last.cols + x] < q[2] - slack;
  }

  const dot = new Uint8Array(4);
  const gone = (e) => { e.preventDefault(); away(e.statusMessage); if (changed) changed(); }, back = () => { lost = false; if (changed) changed(); };
  if (canvas.addEventListener) { canvas.addEventListener("webglcontextlost", gone); canvas.addEventListener("webglcontextrestored", back); }

  // (A web font arrives after the first glyphs were drawn in whatever stood in for it: all of them once more.)
  const fontSet = fonts === undefined ? (typeof document !== "undefined" ? document.fonts : null) : fonts;
  const afresh = () => { if (on) for (const k of Object.keys(on.atlases)) { gl.deleteTexture(on.atlases[k].tex); delete on.atlases[k]; } if (changed) changed(); };
  if (fontSet && fontSet.addEventListener) fontSet.addEventListener("loadingdone", afresh);

  return {
    resize, render, draw, again, hides, put, stats,
    /** What lay where in a picture that was (render's `ask`), or null: { cols, rows, depth, ids, fg, bg, eye, picture }. depth and ids as fried-mesh's, row by row (Infinity and 0: nothing); eye: the camera it was seen by, with `project`. Filled in anew when the next one comes. */
    get last() { return last; },
    /** How many pictures `render` has drawn: less `last.picture`, how old `last` is. */
    get picture() { return pictures; },
    /** The number a glyph, or a ramp (a list of glyphs), has on the card: for a game's own `pick` and `sky`. */
    glyph: (c) => slotOf(cp(c)), ramp: (list) => rampOf(list),
    /** The card's memory is gone for now (a driver that restarted, a phone short of memory). It mends itself. */
    get lost() { return lost; },
    /** What went wrong last, or null: { say, more, times }. say: a sentence for the page; more: what there is to know, in lines to copy; times: how often in a row it was this. */
    get trouble() { return trouble; },
    /** Which extras (`render`'s options) the card did not do and are left out of every picture since: `["maps"]`. */
    get without() { return [...leftOut]; },
    /** Tries those that were left out once more, from the next picture on. */
    retry() { leftOut.clear(); came.clear(); tries = 0; },
    get cell() { return { w: cw / dpr, h: ch / dpr }; },
    /** Waits until the card has done all it was told, by asking for one point of the picture: for timing only, it holds the page up. */
    finish() { if (!lost) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); } return dot; },
    /** Done with it: gives the card's memory back. */
    destroy() { if (canvas.removeEventListener) { canvas.removeEventListener("webglcontextlost", gone); canvas.removeEventListener("webglcontextrestored", back); } if (fontSet && fontSet.removeEventListener) fontSet.removeEventListener("loadingdone", afresh); on = shown = last = null; lost = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); },
    /** What the browser calls the card. */
    get name() { const x = lost ? null : gl.getExtension("WEBGL_debug_renderer_info"); return lost ? "" : String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); },
  };
}
// (KHR_parallel_shader_compile: the one question about a step that is answered at once.)
const TRIES = 3, SOON = 20, COMPLETION = 0x91b1;
// Thrown where a step isn't made yet: the picture is none, and the next one asks again.
const WAITING = new Error("fried-card: a step is still being made");
// What a scene can do without: what `render` is told then, and how a page calls it.
const EXTRAS = { reflections: { none: null, name: "reflections" }, shadows: { none: null, name: "shadows" }, maps: { none: false, name: "pictures on models" } };
/** The card doesn't do it. say: that in words for a page. again: whether the next picture may go better. */
class Refused extends Error { constructor(text, say, again) { super(text); this.say = say; this.again = again; this.more = ""; } }
const foldAt = (c) => (c === 0 ? 1 : Math.cos((c === undefined ? 40 : c) * Math.PI / 180));
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
