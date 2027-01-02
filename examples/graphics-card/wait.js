// Waits until a 2D canvas has really been drawn: a browser may put that off, and a time taken before it is too good. The picture is
// handed to a card of its own, one point of which is asked back.
export function createWait(makeCanvas) {
  let gl = null; try { const c = makeCanvas(); c.width = c.height = 1; gl = c.getContext("webgl2"); } catch { /* none: the time is the processor's alone */ }
  if (!gl) return () => {};
  const t = gl.createTexture(), f = gl.createFramebuffer(), dot = new Uint8Array(4);
  return (canvas) => {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
}
