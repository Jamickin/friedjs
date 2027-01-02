// A canvas with a WebGL2 context as fried-card uses it, over real OpenGL ES 3 calls (gl.c, built by card-compare.mjs). Of WebGL's own
// rules it checks the two that are easy to break and that plain OpenGL lets pass: every picture a step reads is there and of the kind
// the step expects, and no step reads what it is drawing on.
import { createRequire } from "node:module";

const K = {
  VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82, ACTIVE_UNIFORMS: 0x8b86, TEXTURE_2D: 0xde1, TEXTURE_MIN_FILTER: 0x2801, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803, NEAREST: 0x2600, LINEAR: 0x2601, CLAMP_TO_EDGE: 0x812f, TEXTURE0: 0x84c0,
  FRAMEBUFFER: 0x8d40, COLOR_ATTACHMENT0: 0x8ce0, COLOR_ATTACHMENT1: 0x8ce1, RENDERBUFFER: 0x8d41, DEPTH_COMPONENT32F: 0x8cac, DEPTH_ATTACHMENT: 0x8d00, FRAMEBUFFER_COMPLETE: 0x8cd5, R32UI: 0x8236, RGBA32UI: 0x8d70, RG32UI: 0x823c, RG_INTEGER: 0x8228, RGBA8UI: 0x8d7c, R8: 0x8229, RGBA8: 0x8058, R32F: 0x822e, RG8: 0x822b, RGB8: 0x8051, RG32F: 0x8230, RGB32F: 0x8815, RGBA32F: 0x8814, RG: 0x8227, RGB: 0x1907, REPEAT: 0x2901, UNPACK_ROW_LENGTH: 0xcf2, UNPACK_SKIP_ROWS: 0xcf3, UNPACK_SKIP_PIXELS: 0xcf4, UNPACK_ALIGNMENT: 0xcf5,
  BLEND: 0xbe2, CULL_FACE: 0xb44, DITHER: 0xbd0, DEPTH_TEST: 0xb71, GREATER: 0x204, FRONT: 0x404, SRC_ALPHA: 0x302, ONE_MINUS_SRC_ALPHA: 0x303, ZERO: 0, ONE: 1, ARRAY_BUFFER: 0x8892, COPY_READ_BUFFER: 0x8f36, PIXEL_PACK_BUFFER: 0x88eb, DYNAMIC_DRAW: 0x88e8, STREAM_DRAW: 0x88e0, STREAM_READ: 0x88e1, STATIC_DRAW: 0x88e4,
  FLOAT: 0x1406, INT: 0x1404, UNSIGNED_INT: 0x1405, UNSIGNED_BYTE: 0x1401, RED: 0x1903, RED_INTEGER: 0x8d94, RGBA: 0x1908, RGBA_INTEGER: 0x8d99, FLOAT_VEC2: 0x8b50, FLOAT_VEC3: 0x8b51, FLOAT_VEC4: 0x8b52, INT_VEC2: 0x8b53, INT_VEC3: 0x8b54, INT_VEC4: 0x8b55, BOOL: 0x8b56, BOOL_VEC2: 0x8b57, BOOL_VEC3: 0x8b58, BOOL_VEC4: 0x8b59, FLOAT_MAT3: 0x8b5b, FLOAT_MAT4: 0x8b5c,
  OUT_OF_MEMORY: 0x505, SAMPLER_2D: 0x8b5e, SCISSOR_TEST: 0xc11, TEXTURE_2D_ARRAY: 0x8c1a, MAX: 0x8008, FUNC_ADD: 0x8006, BACK: 0x405, RGBA16F: 0x881a, NEAREST_MIPMAP_NEAREST: 0x2700, MAX_ARRAY_TEXTURE_LAYERS: 0x88ff, TRIANGLES: 4, COLOR: 0x1800, DEPTH: 0x1801, RENDERER: 0x1f01, SYNC_GPU_COMMANDS_COMPLETE: 0x9117, ALREADY_SIGNALED: 0x911a, CONDITION_SATISFIED: 0x911c,
};
const SAMPLER = 0x8b5e, USAMPLER = 0x8dd2, ARRAY = 0x8dc1;
// Name: what it takes (i a whole number, f a fraction).
const PLAIN = {
  compileShader: "i", scissor: "iiii", generateMipmap: "i", attachShader: "ii", linkProgram: "i", useProgram: "i", uniform1i: "ii", bindTexture: "ii", texParameteri: "iii", texStorage2D: "iiiii", activeTexture: "i", framebufferTexture2D: "iiiii", bindRenderbuffer: "ii", renderbufferStorage: "iiii", framebufferRenderbuffer: "iiii", bindVertexArray: "i", bindBuffer: "ii", copyBufferSubData: "iiiii",
  enableVertexAttribArray: "i", vertexAttribPointer: "iiiiii", vertexAttribIPointer: "iiiii", pixelStorei: "ii", enable: "i", disable: "i", depthFunc: "i", depthMask: "i", viewport: "iiii", drawArrays: "iii", framebufferTextureLayer: "iiiii", blendEquation: "i", vertexAttribDivisor: "ii", drawArraysInstanced: "iiii", createProgram: "", createShader: "i", getError: "", checkFramebufferStatus: "i", cullFace: "i", blendFuncSeparate: "iiii", clientWaitSync: "iii", deleteSync: "i", flush: "",
};
const LISTS = { uniform1fv: [Float32Array, 1], uniform2fv: [Float32Array, 2], uniform3fv: [Float32Array, 3], uniform4fv: [Float32Array, 4], uniform1iv: [Int32Array, 1], uniform2iv: [Int32Array, 2], uniform3iv: [Int32Array, 3], uniform4iv: [Int32Array, 4], uniform1uiv: [Uint32Array, 1] };

/** addon: the built gl.c. Returns { gl, canvasOf() }: one context, and canvases that all give it. gl.image() is what the last one shows, from its top row down. */
export function context(addon) {
  const G = createRequire(import.meta.url)(addon), at = {}, C = (n, kinds, ...a) => G.call(at[n] ??= G.fn("gl" + n), kinds, ...a), name = (n) => n[0].toUpperCase() + n.slice(1), num = (v) => (v === null || v === undefined ? 0 : typeof v === "boolean" ? +v : v);
  if (!G.open()) throw new Error("Mesa gives no OpenGL ES 3");
  let canvas = null, own = 0, tex = 0, w = 0, h = 0, unit = 0, program = 0, target = 0;
  const units = [], kinds = new Map(), programs = new Map(), sheets = new Map(), places = new Map(), gl = { ...K };
  for (const [n, k] of Object.entries(PLAIN)) gl[n] = (...a) => C(name(n), k, ...a.map(num));
  for (const [n, [T, size]] of Object.entries(LISTS)) gl[n] = (p, v) => C(name(n), "iip", p, v.length / size, T.from(v));
  for (const [n, many] of [["Texture", "Textures"], ["Framebuffer", "Framebuffers"], ["Renderbuffer", "Renderbuffers"], ["Buffer", "Buffers"], ["VertexArray", "VertexArrays"]]) {
    gl["create" + n] = () => { const o = new Uint32Array(1); C("Gen" + many, "ip", 1, o); return o[0]; };
    gl["delete" + n] = (x) => { if (x) C("Delete" + many, "ip", 1, Uint32Array.of(x)); };
  }
  const ask = (f, x, p) => { const o = new Int32Array(1); C(f, "iip", x, p, o); return o[0]; }, log = (f, x) => { const b = new Uint8Array(8000), l = new Int32Array(1); C(f, "iipp", x, 8000, l, b); return Buffer.from(b.subarray(0, l[0])).toString(); };
  Object.assign(gl, {
    shaderSource: (s, text) => G.source(s, text), getShaderParameter: (s, p) => ask("GetShaderiv", s, p), getProgramParameter: (p, q) => ask("GetProgramiv", p, q), getShaderInfoLog: (s) => log("GetShaderInfoLog", s), getProgramInfoLog: (p) => log("GetProgramInfoLog", p),
    getActiveUniform(p, i) { const b = new Uint8Array(200), l = new Int32Array(1), size = new Int32Array(1), type = new Uint32Array(1); C("GetActiveUniform", "iiipppp", p, i, 200, l, size, type, b); return { name: Buffer.from(b.subarray(0, l[0])).toString(), size: size[0], type: type[0] }; },
    getUniformLocation(p, n) { const l = C("GetUniformLocation", "is", p, n); if (l < 0) return null; const it = programs.get(p) || programs.set(p, { of: new Map(), units: new Map() }).get(p); for (let i = 0; i < gl.getProgramParameter(p, K.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(p, i); if (u.name === n && (u.type === SAMPLER || u.type === USAMPLER || u.type === ARRAY)) it.of.set(l, u); } return l; },
    useProgram(p) { program = p; C("UseProgram", "i", p); },
    uniform1i(l, v) { const it = programs.get(program); if (it && it.of.has(l)) it.units.set(l, v); C("Uniform1i", "ii", l, num(v)); },
    activeTexture(u) { unit = u - K.TEXTURE0; C("ActiveTexture", "i", u); }, bindTexture(t, x) { units[unit] = x; C("BindTexture", "ii", t, num(x)); },
    texStorage2D(t, levels, format, a, b) { kinds.set(units[unit], [K.R8, K.RG8, K.RGB8, K.RGBA8, K.R32F, K.RG32F, K.RGB32F, K.RGBA32F].includes(format) ? SAMPLER : USAMPLER); C("TexStorage2D", "iiiii", t, levels, format, a, b); },
    texStorage3D(t, levels, format, a, b, many) { kinds.set(units[unit], ARRAY); C("TexStorage3D", "iiiiii", t, levels, format, a, b, many); }, texSubImage3D(t, l, x, y, z, a, b, c, f, type, data) { if (data.length < a * b * c * 4) throw new Error("texSubImage3D: too little data"); C("TexSubImage3D", "iiiiiiiiiip", t, l, x, y, z, a, b, c, f, type, data); },
    texSubImage2D(t, l, x, y, a, b, f, type, data) { const size = { [K.RGBA_INTEGER]: 4, [K.RED_INTEGER]: 1, [K.RG_INTEGER]: 2, [K.RED]: 1, [K.RG]: 2, [K.RGB]: 3, [K.RGBA]: 4 }[f]; if (data.length < a * b * size) throw new Error("texSubImage2D: too little data"); C("TexSubImage2D", "iiiiiiiip", t, l, x, y, a, b, f, type, data); },
    framebufferTexture2D(t, a, kind, x, level) { (sheets.get(target) || sheets.set(target, new Set()).get(target)).add(x); C("FramebufferTexture2D", "iiiii", t, a, kind, num(x), level); },
    bindFramebuffer(t, f) { if (f === null) { fit(); f = own; } target = f; C("BindFramebuffer", "ii", t, f); },
    drawArrays(kind, first, count) {
      const it = programs.get(program);
      if (it) for (const [l, u] of it.of) { const x = units[it.units.get(l) ?? 0]; if (!it.units.has(l) || !x) throw new Error(`a step reads ${u.name}, and it was given nothing`); if (kinds.get(x) !== u.type) throw new Error(`a step reads ${u.name}, and was given a picture of another kind`); if (sheets.get(target)?.has(x)) throw new Error(`a step reads ${u.name} and draws on it`); }
      if (gl.checkFramebufferStatus(K.FRAMEBUFFER) !== K.FRAMEBUFFER_COMPLETE) throw new Error("a step draws on a picture that isn't whole");
      C("DrawArrays", "iii", kind, first, count);
    },
    drawBuffers: (a) => C("DrawBuffers", "ip", a.length, Uint32Array.from(a)), clearBufferuiv: (b, i, a) => C("ClearBufferuiv", "iip", b, i, Uint32Array.from(a)), clearBufferfv: (b, i, a) => C("ClearBufferfv", "iip", b, i, Float32Array.from(a)),
    bufferData: (t, d, use) => (typeof d === "number" ? C("BufferData", "iipi", t, d, null, use) : C("BufferData", "iipi", t, d.byteLength, d, use)), bufferSubData(t, o, d, s = 0, n = 0) { const v = s || n ? d.subarray(s, s + n) : d; C("BufferSubData", "iiip", t, o, v.byteLength, v); },
    fenceSync(a, b) { at.FenceSync ??= G.fn("glFenceSync"); G.long_(); return G.call(at.FenceSync, "ii", a, b); }, getBufferSubData: (t, o, d) => G.getsub(t, o, d),
    readPixels: (x, y, a, b, f, type, d) => C("ReadPixels", d === 0 ? "iiiiiii" : "iiiiiip", x, y, a, b, f, type, d),
    isContextLost: () => false, getExtension: (n) => (n === "EXT_color_buffer_float" ? {} : null), getParameter: (p) => (p === K.MAX_ARRAY_TEXTURE_LAYERS ? 256 : "Mesa's software card"),
    image() { gl.bindFramebuffer(K.FRAMEBUFFER, null); const d = new Uint8Array(w * h * 4), o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, K.RGBA, K.UNSIGNED_BYTE, d); for (let y = 0; y < h; y++) o.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return o; },
  });
  // The canvas's own picture: one to draw into, as large as the canvas is now.
  function fit() {
    if (w === canvas.width && h === canvas.height && own) return;
    w = canvas.width; h = canvas.height; own ||= gl.createFramebuffer(); if (tex) gl.deleteTexture(tex);
    const was = units[unit]; tex = gl.createTexture(); C("BindTexture", "ii", K.TEXTURE_2D, tex); C("TexStorage2D", "iiiii", K.TEXTURE_2D, 1, K.RGBA8, w, h); C("BindTexture", "ii", K.TEXTURE_2D, num(was)); C("BindFramebuffer", "ii", K.FRAMEBUFFER, own); C("FramebufferTexture2D", "iiiii", K.FRAMEBUFFER, K.COLOR_ATTACHMENT0, K.TEXTURE_2D, tex, 0);
  }
  return { gl, canvasOf() { const heard = {}; canvas = { width: 0, height: 0, style: {}, getContext: (kind) => (kind === "webgl2" ? gl : null), addEventListener: (n, f) => { heard[n] = f; }, removeEventListener: (n) => { delete heard[n]; }, fire: (n) => heard[n] && heard[n]({ preventDefault() {} }) }; return canvas; } };
}
