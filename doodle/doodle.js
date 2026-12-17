/* doodle.js — the spectrogram diary, run backwards.
   Draw on a canvas; every column becomes one STFT magnitude frame;
   overlap-add synthesis with phase accumulation turns it into sound.
   Same engine as doodle.py (python prototype); JS is the playable one.
   Canvas convention: y measured DOWN from the top; top of picture = high freq. */

const SR = 22050, WIN = 1024, HOP = 256, BINS = WIN / 2 + 1; // 513

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* canvas: CanvasRenderingContext2D already painted by the user.
   We read brightness of each pixel column/row via getImageData. */
function renderFromCanvas(ctx, canvasW, canvasH, seed, outSec) {
  const W = canvasW;                       // frames = canvas width
  const img = ctx.getImageData(0, 0, W, canvasH).data;
  const total = Math.round(outSec * SR);
  const phase = new Float64Array(BINS);
  const dphi = new Float64Array(BINS);
  for (let k = 0; k < BINS; k++) dphi[k] = 2 * Math.PI * k * HOP / WIN;
  const rng = mulberry32(seed);
  for (let k = 0; k < BINS; k++) phase[k] = rng() * 2 * Math.PI;
  const hann = new Float64Array(WIN);
  for (let n = 0; n < WIN; n++) hann[n] = 0.5 * (1 - Math.cos(2 * Math.PI * n / (WIN - 1)));
  const wnorm = new Float64Array(total);
  const out = new Float64Array(total);

  // read canvas: pixel (x, y), y down; brightness 0..255 -> amp 0..1
  // bin k gets brightness of row y = canvasH-1-k scaled into canvasH rows
  const scaleY = canvasH / BINS;           // rows per bin (canvas is shorter than 513 rows)
  for (let fi = 0; fi < W; fi++) {
    const off = fi * HOP;
    if (off >= total) break;
    for (let k = 0; k < BINS; k++) {
      // average a few canvas rows around this bin
      const yc = Math.round((BINS - 1 - k) * scaleY);   // y down; bin 0 (low) at bottom row
      let amp = 0;
      const yLo = Math.max(0, yc - 1), yHi = Math.min(canvasH - 1, yc + 1);
      let cnt = 0;
      for (let y = yLo; y <= yHi; y++) {
        const p = ((y * W) + fi) * 4;
        amp += img[p] / 255; cnt++;
      }
      amp /= cnt;
      if (amp <= 0.004) continue;
      for (let kk = Math.max(0, k - 1); kk <= Math.min(BINS - 1, k + 1); kk++) {
        const m = amp * (kk === k ? 1.0 : 0.5) * 0.9;
        for (let n = 0; n < WIN; n++) {
          const idx = off + n;
          if (idx >= total) break;
          out[idx] += m * hann[n] * Math.cos(2 * Math.PI * kk * n / WIN + phase[kk]);
        }
      }
      phase[k] = (phase[k] + dphi[k]) % (2 * Math.PI);
    }
  }
  for (let i = 0; i < total; i++) {
    const w = wnorm[i];
    let v = out[i] / (w > 1e-9 ? w : 1);
    out[i] = Math.max(-1, Math.min(1, v));
  }
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = peak > 0.9 ? 0.9 / peak : 1;
  for (let i = 0; i < total; i++) out[i] *= g;
  return out;
}
