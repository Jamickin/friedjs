// A sound device in arithmetic, for tests: what Web Audio's rules make of a graph, 128 samples at a time, with no browser.
// It knows what `fried-sound` uses. Loop speeds are read once in 128 samples, as the standard has it.
// `burst`: how many such blocks the device takes at once, as phones do: the clock stands still in between.
export function offline({ rate = 48000, burst = 1, base } = {}) {
  const Q = 128, log = { calls: 0, starts: 0, live: 0, reads: 0 };
  let frame = 0;
  const param = (value, krate = false) => {
    let ev = [], v = value, prev = null, from = 0; // prev: event in force
    const out = new Float32Array(Q);
    const add = (e) => { log.calls++; e.t = Math.max(e.t, frame / rate); let i = ev.length; while (i && ev[i - 1].t > e.t) i--; ev.splice(i, 0, e); };
    const at = (f, step) => { const t = f / rate;
      while (ev.length && ev[0].t <= t + 1e-12) { const e = ev.shift(); if (e.k !== "target") { v = e.v; prev = e; } else { const d = t - e.t; v = e.v + (v - e.v) * Math.exp(-d / e.tau); prev = { ...e, fresh: true }; } }
      const n = ev[0];
      if (n?.k === "ramp") { const a = prev && prev.k !== "target" ? prev : (prev = { t, v }); return (v = a.v + ((n.v - a.v) * (t - a.t)) / (n.t - a.t)); }
      if (prev?.k === "target") { if (prev.fresh) prev.fresh = false; else v += (prev.v - v) * (1 - Math.exp(-step / rate / prev.tau)); }
      return v; };
    const p = { automationRate: "a-rate", get value() { return v; }, set value(x) { log.calls++; ev = []; prev = { t: frame / rate, v: x }; v = x; },
      setValueAtTime(x, t) { add({ k: "set", v: x, t }); }, linearRampToValueAtTime(x, t) { add({ k: "ramp", v: x, t }); }, setTargetAtTime(x, t, tau) { add({ k: "target", v: x, t, tau }); },
      cancelScheduledValues(t) { log.calls++; ev = ev.filter((e) => e.t < t); }, mod: null,
      run(f) { if (krate || p.automationRate === "k-rate") { out.fill(at(f, Q)); return out; } if (!ev.length && prev?.k !== "target") { out.fill(v); return out; } for (let i = 0; i < Q; i++) out[i] = at(f + i, 1); return out; } };
    return p;
  };
  const node = (work, more = {}) => { const o = { ins: [], outs: [], at: -1, buf: new Float32Array(Q), connect(q) { o.outs.push(q); (q.ins ?? (q.mod ??= [])).push(o); return q; }, disconnect() { for (const q of o.outs) { const l = q.ins ?? q.mod; l.splice(l.indexOf(o), 1); } o.outs = []; }, ...more };
    o.pull = (f) => { if (o.at !== f) { o.at = f; work(o, f, o.buf); } return o.buf; }; return o; };
  const sum = (o, f, a) => { a.fill(0); for (const q of o.ins) { const b = q.pull(f); for (let i = 0; i < Q; i++) a[i] += b[i]; } };
  const ctx = { state: "running", sampleRate: rate, baseLatency: base ?? (burst * Q) / rate, get currentTime() { return frame / rate; }, log, resume: async () => {}, suspend: async () => {},
    createGain() { const gain = param(1); return node((o, f, a) => { sum(o, f, a); const g = gain.run(f); for (let i = 0; i < Q; i++) a[i] *= g[i]; }, { gain }); },
    createWaveShaper() { return node((o, f, a) => { sum(o, f, a); const c = o.curve, n = c.length - 1; for (let i = 0; i < Q; i++) { const x = ((Math.max(-1, Math.min(1, a[i])) + 1) / 2) * n, j = Math.min(n - 1, x | 0); a[i] = c[j] + (c[j + 1] - c[j]) * (x - j); } }); },
    createBiquadFilter() { const frequency = param(350), Qp = param(1); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return node((o, f, a) => { sum(o, f, a); const w = (2 * Math.PI * Math.min(rate / 2, frequency.run(f)[0])) / rate, g = 10 ** (Qp.run(f)[0] / 20), al = Math.sin(w) / (2 * g), c = Math.cos(w), a0 = 1 + al;
      if (o.type !== "lowpass") throw new Error("only lowpass here: " + o.type); const b0 = (1 - c) / 2 / a0, b1 = (1 - c) / a0, d1 = (-2 * c) / a0, d2 = (1 - al) / a0; for (let i = 0; i < Q; i++) { const x = a[i], y = b0 * x + b1 * x1 + b0 * x2 - d1 * y1 - d2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y; } }, { frequency, Q: Qp }); },
    createBuffer(_, n, r) { const d = new Float32Array(n); return { length: n, sampleRate: r, duration: n / r, getChannelData: () => d }; },
    createPeriodicWave: () => ({}),
    createOscillator() { const frequency = param(440); let ph = 0, start = null, stop = Infinity; return node((o, f, a) => { a.fill(0); if (start === null || f < start || f >= stop) return; const w = frequency.run(f); log.live++; for (let i = 0; i < Q; i++) { a[i] = Math.sin(2 * Math.PI * ph); ph = (ph + w[i] / rate) % 1; } }, { frequency, start(t) { log.starts++; start = Math.max(frame, Math.ceil(t * rate / Q - 1e-6) * Q); }, stop(t) { stop = t * rate; } }); },
    createBufferSource() { const playbackRate = param(1, true); let start = null, stop = Infinity, idx = 0, on = false;
      const o = node((o, f, a) => { a.fill(0); if (start === null || f + Q <= start || f >= stop) { if (f >= stop && on) { on = false; o.onended?.(); } return; }
        const d = o.buffer.getChannelData(), n = d.length, r = (playbackRate.run(f)[0] * o.buffer.sampleRate) / rate; log.reads += r * Q; log.live++; for (let i = Math.max(0, start - f); i < Q && f + i < stop; i++) { const j = idx | 0, k = idx - j; a[i] = d[j] * (1 - k) + d[j + 1 === n ? 0 : j + 1] * k; idx += r; if (idx >= n) idx -= n; } }, { playbackRate, loop: false,
        start(t, off = 0) { log.starts++; on = true; start = Math.max(frame, Math.ceil(t * rate - 1e-6)); idx = off * o.buffer.sampleRate; }, stop(t) { stop = Math.max(frame, Math.ceil(t * rate - 1e-6)); } }); return o; } };
  ctx.destination = node((o, f, a) => sum(o, f, a));
  /** One burst on: its samples go into `out` from `at`. Answers where the next begins. */
  ctx.render = (out, at) => { for (let b = 0; b < burst; b++) { const a = ctx.destination.pull(frame); if (out) for (let i = 0; i < Q && at + b * Q + i < out.length; i++) out[at + b * Q + i] = a[i]; frame += Q; } return at + burst * Q; };
  return ctx;
}
