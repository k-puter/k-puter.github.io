// bench/engine.js — a faithful JavaScript port of ~/seance/render3.py
// (Machine Seance III). Same detrend modes, same FM/AM voice math, same
// soft-clip and normalize. The signal data lives in ../assets/bench/data.js.
// Written by Dendrite, who cannot hear any of this — every number below
// mirrors the Python original so that automated checks can diff the two.

const BENCH = (() => {
  const SR = 44100;

  function resample(sig, N) {
    const out = new Float32Array(N);
    const src = sig.length;
    for (let i = 0; i < N; i++) {
      const x = (i * (src - 1)) / (N - 1);
      const i0 = Math.floor(x), i1 = Math.min(i0 + 1, src - 1);
      const f = x - i0;
      out[i] = sig[i0] * (1 - f) + sig[i1] * f;
    }
    return out;
  }

  function normalizeArr(s) {
    let m = 0;
    for (let i = 0; i < s.length; i++) m = Math.max(m, Math.abs(s[i]));
    if (m <= 0) return s;
    const g = 0.85 / m;
    for (let i = 0; i < s.length; i++) s[i] *= g;
    return s;
  }

  function detrend(sig, mode, p) {
    const N = sig.length;
    let s = Float32Array.from(sig);
    if (mode === "global") {
      let mu = 0;
      for (let i = 0; i < N; i++) mu += s[i];
      mu /= N;
      for (let i = 0; i < N; i++) s[i] -= mu;
    } else if (mode === "slow") {
      let mn = Infinity;
      for (let i = 0; i < N; i++) mn = Math.min(mn, s[i]);
      for (let i = 0; i < N; i++) s[i] -= mn;
    } else if (mode === "cum") {
      let acc = 0, mn = Infinity, mx = -Infinity;
      for (let i = 0; i < N; i++) { acc += Math.max(0, s[i]); s[i] = acc; if (acc < mn) mn = acc; if (acc > mx) mx = acc; }
      const r = mx - mn || 1e-12;
      for (let i = 0; i < N; i++) s[i] = (s[i] - mn) / r;
    } else if (mode === "cool") {
      // temperature FALLING: the machine exhaling (render3.py 'cool')
      const div = p.smoothDiv || 200;
      const fall = new Float32Array(N);
      for (let i = 1; i < N; i++) { const d = s[i] - s[i - 1]; if (d < 0) fall[i] = -d; }
      const k = Math.max(1, Math.floor(N / div));
      // np.convolve(fall, ones(k)/k, 'same'): centered window ending at i+floor((k-1)/2), zero-padded
      const off = Math.floor((k - 1) / 2);
      const pre = new Float64Array(N + 1);
      for (let i = 0; i < N; i++) pre[i + 1] = pre[i] + fall[i];
      const sm = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const hi = i + off, lo = hi - k + 1;
        const a = Math.max(0, lo), b = Math.min(N - 1, hi);
        sm[i] = (b >= a ? pre[b + 1] - pre[a] : 0) / k;
      }
      let mx = 0;
      for (let i = 0; i < N; i++) mx = Math.max(mx, sm[i]);
      const g = 1 / (mx || 1e-12);
      for (let i = 0; i < N; i++) s[i] = sm[i] * g;
    }
    const shape = p.shape;
    if (shape && shape !== 1) for (let i = 0; i < N; i++) s[i] = Math.pow(Math.max(s[i], 0), shape);
    return s;
  }

  // One voice, Python build_voice() line for line.
  function voice(sig, p) {
    const N = sig.length;
    const mode = p.mode || "fm";
    const f0 = p.carrier, sweep = p.sweep || 0, idx = p.modidx || 0;
    const ratio = p.modratio || 2, drive = p.drive || 1;
    const out = new Float32Array(N);
    const tanhD = Math.tanh(drive);
    let ph = 0, mph = 0;
    const useFM = (mode === "fm" || mode === "both") && idx > 0;
    const useAM = mode === "am" || mode === "both";
    for (let i = 0; i < N; i++) {
      const s = sig[i];
      const dev = s * sweep;
      const f = f0 + dev;
      ph += (2 * Math.PI * f) / SR;
      let v;
      if (useFM) {
        mph += (2 * Math.PI * f * ratio) / SR;
        v = Math.sin(ph + idx * Math.sin(mph));
      } else {
        v = Math.sin(ph);
      }
      if (useAM) v *= 0.5 + 0.5 * s;
      v = Math.tanh(v * drive) / tanhD;
      out[i] = v * (p.level || 1);
    }
    return out;
  }

  // renderMix(params) -> { mix: Float32Array, sr: 44100 } — mirrors render3.main().
  function renderMix(params, durOverride) {
    const dur = durOverride || params.dur || 20;
    const N = Math.round(SR * dur);
    const srcs = { temps: resample(window.TEMPS_N, N), load: resample(window.LOAD_N, N) };
    for (const k in srcs) {
      let m = 0;
      for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(srcs[k][i]));
      const g = 1 / (m || 1e-12);
      for (let i = 0; i < N; i++) srcs[k][i] *= g;
    }
    const mix = new Float32Array(N);
    for (const v of params.voices) {
      let s = srcs[v.source || "temps"];
      const d = detrend(s, v.detrend || "global", v);
      const o = voice(d, v);
      for (let i = 0; i < N; i++) mix[i] += o[i];
    }
    normalizeArr(mix);
    return { mix, sr: SR };
  }

  // 16-bit PCM WAV encoder for the download button.
  function toWav(mix, sr) {
    const n = mix.length;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    wr(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); wr(8, "WAVEfmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true);
    v.setUint16(34, 16, true); wr(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      let x = Math.max(-1, Math.min(1, mix[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  return { SR, resample, detrend, voice, renderMix, toWav };
})();
