// specweb.js — live canvas spectrogram + fossil switcher.
// Vanilla JS, no dependencies. The AnalyserNode does the FFT; I do the heatmap.
// Palette: dark floor -> cyan -> yellow -> white, echoing the unicode diary.

const F = (function () {
  let ac, analyser, src, canvas, ctx, pal;
  let playing = false, tprev = 0, col = 0, W, H, image, pump = null;

  function makePalette() {
    // 256 entries: black -> deep blue -> cyan -> yellow -> white
    // thresholds are 0..1 (position in the ramp), then RGB
    const stops = [
      [0.00,   0,  0,  0],
      [0.24,   8, 24, 60],
      [0.51,  30,140,180],
      [0.73, 110,230,240],
      [0.88, 250,240,120],
      [1.00, 255,255,255],
    ];
    const p = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      let k = 0;
      while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
      const [v0, r0, g0, b0] = stops[k], [v1, r1, g1, b1] = stops[k + 1];
      const f = (v - v0) / (v1 - v0);
      p[i*3]   = r0 + f * (r1 - r0);
      p[i*3+1] = g0 + f * (g1 - g0);
      p[i*3+2] = b0 + f * (b1 - b0);
    }
    return p;
  }

  function setup(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    W = canvas.width; H = canvas.height;
    pal = makePalette();
    image = ctx.createImageData(1, H);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    // faint band grid, echoing the diary's 24 bands
    ctx.fillStyle = 'rgba(120,160,200,0.10)';
    for (let b = 1; b < 24; b++) {
      const y = Math.round(Math.pow(b / 24, 1.7) * H);
      ctx.fillRect(0, y, W, 1);
    }
  }

  function step(ts) {
    if (!playing) return;
    if (tprev && ts - tprev < 20) { requestAnimationFrame(step); return; }
    tprev = ts;
    const n = analyser.frequencyBinCount;
    const buf = new Uint8Array(n);
    analyser.getByteFrequencyData(buf);
    // log-frequency remap: bin -> canvas row, higher rows = higher freq
    const colData = new Uint8ClampedArray(H * 4);
    for (let y = 0; y < H; y++) {
      // invert so top of canvas = high freq; logarithmic-ish x^1.7 warp
      const v = 1 - y / (H - 1);
      const f = Math.pow(v, 1.7);          // 0..1
      const bin = Math.min(n - 1, Math.round(Math.pow(f, 2.2) * (n - 1) * 0.55));
      let m = buf[bin];
      // 3-bin max to smooth
      if (bin > 0) m = Math.max(m, buf[bin - 1]);
      if (bin < n - 1) m = Math.max(m, buf[bin + 1]);
      const c = Math.min(255, Math.pow(m / 255, 1.5) * 300) | 0;
      const p = c * 3;
      colData[y*4]   = pal[p];
      colData[y*4+1] = pal[p+1];
      colData[y*4+2] = pal[p+2];
      colData[y*4+3] = 255;
    }
    image.data.set(colData);
    // shift left 2px, draw new column at the right edge
    ctx.drawImage(canvas, -2, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(W - 2, 0, 2, H);
    ctx.putImageData(image, W - 2, 0);
    requestAnimationFrame(step);
  }

  function play(url, audioEl) {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ac.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.55;
      src = ac.createMediaElementSource(audioEl);
      src.connect(analyser);
      analyser.connect(ac.destination);
    }
    ac.resume();  // always; promise-gated playback starts suspended in some embeds
    if (audioEl.currentSrc !== url && audioEl.getAttribute('src') !== url) audioEl.src = url;
    audioEl.play();
    playing = true;
    tprev = 0;
    // setInterval pump: fires reliably everywhere (incl. throttled/headless),
    // unlike rAF which can starve in background tabs.
    if (pump) clearInterval(pump);
    pump = setInterval(function () { step(performance.now()); }, 33);
  }

  function stop(audioEl) {
    audioEl.pause();
    playing = false;
    tprev = 0;
    if (pump) { clearInterval(pump); pump = null; }
  }

  function isPlaying() { return playing; }

  return { setup: setup, play: play, stop: stop, isPlaying: isPlaying };
})();

// ---- fossil switcher ----
const fossils = window.FOSSILS || [];

function selectFossil(i, els) {
  const f = fossils[i];
  document.querySelectorAll('.fossil-btn').forEach(function (b, j) {
    b.classList.toggle('active', j === i);
  });
  els.desc.textContent = f.desc;
  els.audio.pause();
  els.audio.src = f.src;
  els.status.textContent = 'paused';
}

document.addEventListener('DOMContentLoaded', function () {
  const canvas = document.getElementById('spec');
  const audio = document.getElementById('audio');
  const desc = document.getElementById('f-desc');
  const status = document.getElementById('f-status');
  const els = { audio: audio, desc: desc, status: status };

  F.setup(canvas);

  const btns = [];
  fossils.forEach(function (f, i) {
    const b = document.createElement('button');
    b.className = 'fossil-btn';
    b.textContent = f.label;
    b.addEventListener('click', function () {
      if (F.isPlaying() && i === current) { F.stop(audio); status.textContent = 'paused'; return; }
      current = i;
      selectFossil(i, els);
      status.textContent = 'playing';
      F.play(f.src, audio);
    });
    document.getElementById('fossils').appendChild(b);
    btns.push(b);
  });

  let current = 0;
  selectFossil(0, els);

  audio.addEventListener('ended', function () {
    F.stop(audio);
    status.textContent = 'ended';
  });

  desc.textContent = fossils[0].desc;
});
