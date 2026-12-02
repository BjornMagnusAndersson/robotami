/* Measuring rendered music (tools/smoke.mjs, tools/music.mjs and the unit test tools/test/audio-check.test.mjs).
   Plain number crunching on Float32Arrays (one per channel), so it runs in the browser page that rendered the music
   and in Node alike:
     peak       the loudest sample
     loudness   integrated loudness in LUFS, as ITU-R BS.1770 (K-weighting, 400 ms blocks, gates at −70 LUFS and −10 LU)
     bands      how the energy splits between lows (< 250 Hz), mids (250 Hz – 2 kHz) and highs (> 2 kHz)
     onsets     when hits start (for checking that the kick lands on the grid)
     roughness  the biggest jump in the slope between samples (a click shows as a spike)
     wav        a 16-bit WAV file of the channels */

/** A biquad filter's coefficients { b0, b1, b2, a1, a2 } (a0 = 1) for the RBJ cookbook lowpass or highpass at f Hz. */
function cookbook(type, f, rate, q = Math.SQRT1_2) {
  const w = 2 * Math.PI * f / rate, alpha = Math.sin(w) / (2 * q), cos = Math.cos(w), a0 = 1 + alpha;
  const b1 = type === 'lowpass' ? 1 - cos : -(1 + cos), b0 = Math.abs(b1) / 2;
  return { b0: b0 / a0, b1: b1 / a0, b2: b0 / a0, a1: -2 * cos / a0, a2: (1 - alpha) / a0 };
}

/** The two K-weighting filters of BS.1770 for any sample rate (the same design libebur128 uses). */
function kWeighting(rate) {
  let K = Math.tan(Math.PI * 1681.974450955533 / rate);
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, Q = 0.7071752369554196;
  let a0 = 1 + K / Q + K * K;
  const shelf = { b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 };
  K = Math.tan(Math.PI * 38.13547087602444 / rate);
  const Q2 = 0.5003270373238773;
  a0 = 1 + K / Q2 + K * K;
  const high = { b0: 1, b1: -2, b2: 1, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q2 + K * K) / a0 };
  return [shelf, high];
}

/** Run a signal through filters one after another; returns a new Float32Array. */
function filtered(x, filters) {
  let y = Float32Array.from(x);
  for (const { b0, b1, b2, a1, a2 } of filters) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const out = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) {
      const v = b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = y[i]; y2 = y1; y1 = v; out[i] = v;
    }
    y = out;
  }
  return y;
}

/** The loudest sample of any channel. */
export function peak(channels) {
  let p = 0;
  for (const d of channels) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; }
  return p;
}

/** Integrated loudness in LUFS (BS.1770: K-weighted, gated); −Infinity for silence. */
export function loudness(channels, rate) {
  const weighted = channels.map(d => filtered(d, kWeighting(rate)));
  const block = Math.round(rate * 0.4), hop = Math.round(rate * 0.1), powers = [];
  for (let start = 0; start + block <= weighted[0].length; start += hop) {
    let z = 0;
    for (const w of weighted) { let s = 0; for (let i = start; i < start + block; i++) s += w[i] * w[i]; z += s / block; }
    powers.push(z);
  }
  /** Loudness of a mean power. */
  const lufs = z => -0.691 + 10 * Math.log10(z);
  /** The mean power of the blocks louder than a gate. */
  const meanAbove = gate => { const kept = powers.filter(z => lufs(z) > gate); return kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : 0; };
  const first = meanAbove(-70);
  if (!first) return -Infinity;
  return lufs(meanAbove(lufs(first) - 10));
}

/** Shares (0–1) of the energy below 250 Hz, from 250 Hz to 2 kHz and above 2 kHz, of the channels mixed to mono. */
export function bands(channels, rate) {
  const mono = new Float32Array(channels[0].length);
  for (const d of channels) for (let i = 0; i < d.length; i++) mono[i] += d[i] / channels.length;
  /** The energy of a filtered signal. */
  const energy = filters => filtered(mono, filters).reduce((a, v) => a + v * v, 0);
  const low = energy([cookbook('lowpass', 250, rate), cookbook('lowpass', 250, rate)]);
  const mid = energy([cookbook('highpass', 250, rate), cookbook('highpass', 250, rate), cookbook('lowpass', 2000, rate), cookbook('lowpass', 2000, rate)]);
  const high = energy([cookbook('highpass', 2000, rate), cookbook('highpass', 2000, rate)]);
  const all = low + mid + high;
  return { low: low / all, mid: mid / all, high: high / all };
}

/**
 * The times (seconds) where a hit starts in one channel: it rises above `on` after at least `gap` seconds below
 * `quiet`.
 */
export function onsets(d, rate, { on = 0.03, quiet = 0.004, gap = 0.03 } = {}) {
  const out = [], need = Math.round(gap * rate);
  let still = need;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > on && still >= need) out.push(i / rate);
    still = a < quiet ? still + 1 : a > on ? 0 : still;
  }
  return out;
}

/** The biggest jump in slope between neighbouring samples, |x[i+1] − 2x[i] + x[i−1]|, in any channel. */
export function roughness(channels) {
  let r = 0;
  for (const d of channels) for (let i = 1; i < d.length - 1; i++) { const j = Math.abs(d[i + 1] - 2 * d[i] + d[i - 1]); if (j > r) r = j; }
  return r;
}

/** A 16-bit PCM WAV file of the channels (Float32Arrays, −1…1) at this rate, as a Uint8Array. */
export function wav(channels, rate) {
  const n = channels[0].length, c = channels.length, bytes = new Uint8Array(44 + n * c * 2), v = new DataView(bytes.buffer);
  /** Write ASCII text at byte offset o. */
  const text = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * c * 2, true);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, channels[k][i])) * 32767, true);
  return bytes;
}
