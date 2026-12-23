/* Signal processing shared by the piano ear and the voice tracker. No Web Audio here, so it runs in Node too. */

/** FFT of a real signal with a fixed power-of-two length. */
export class RealFFT {
  constructor(n) {
    this.n = n;
    const h = this.h = n / 2;
    this.re = new Float64Array(h + 1);
    this.im = new Float64Array(h + 1);
    this.cos = new Float64Array(h);
    this.sin = new Float64Array(h);
    for (let i = 0; i < h; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = Math.sin(2 * Math.PI * i / n); }
    this.rev = new Uint32Array(h);
    const bits = Math.log2(h);
    for (let i = 0; i < h; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      this.rev[i] = r;
    }
  }

  /** Transform `x` (length n). Results land in this.re / this.im, bins 0..n/2. */
  forward(x) {
    const { h, re, im, cos, sin, rev } = this;
    for (let i = 0; i < h; i++) { const j = rev[i]; re[j] = x[2 * i]; im[j] = x[2 * i + 1]; }
    for (let size = 2; size <= h; size *= 2) {
      const half = size / 2, step = this.n / size;
      for (let start = 0; start < h; start += size) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const a = start + k, b = a + half;
          const wr = cos[t], wi = -sin[t];
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
    // Unpack the half-length complex transform into the real one.
    re[h] = re[0]; im[h] = im[0];
    for (let k = 0; k <= h / 2; k++) {
      const m = h - k;
      const er = (re[k] + re[m]) / 2, ei = (im[k] - im[m]) / 2;
      const or = (im[k] + im[m]) / 2, oi = (re[m] - re[k]) / 2;
      const c = k === h ? -1 : cos[k], s = k === h ? 0 : sin[k];
      const tr = or * c + oi * s, ti = oi * c - or * s;
      re[k] = er + tr; im[k] = ei + ti;
      re[m] = er - tr; im[m] = ti - ei;
    }
    return this;
  }
}

export const rms = (x, from = 0, to = x.length) => {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, to - from));
};

/** Low-pass and halve the sample rate. Returns a view of the last `n` output samples. */
export function halve(x, out) {
  const n = out.length, start = x.length - 2 * n;
  const at = i => x[i < 0 ? 0 : i >= x.length ? x.length - 1 : i];
  for (let i = 0; i < n; i++) {
    const c = start + 2 * i;
    out[i] = (at(c - 2) + 4 * at(c - 1) + 6 * at(c) + 4 * at(c + 1) + at(c + 2)) / 16;
  }
  return out;
}

/**
 * Monophonic pitch by the McLeod pitch method (normalised square difference function).
 * Good for one voice, a whistle or a single instrument line.
 */
export class PitchDetector {
  constructor(sampleRate, { size = 1536, minFreq = 60, maxFreq = 1400, pick = 0.9 } = {}) {
    Object.assign(this, { sampleRate, size, minFreq, maxFreq, pick });
    let n = 1;
    while (n < size * 2) n *= 2;
    this.fft = new RealFFT(n);
    this.buf = new Float64Array(n);
    this.nsdf = new Float64Array(size);
  }

  /** `x` holds exactly `size` samples. Returns { freq, clarity, rms }; freq is 0 without a pitch. */
  detect(x) {
    const { size, fft, buf, nsdf, sampleRate } = this;
    let mean = 0;
    for (let i = 0; i < size; i++) mean += x[i];
    mean /= size;
    buf.fill(0);
    let energy = 0;
    for (let i = 0; i < size; i++) { const v = x[i] - mean; buf[i] = v; energy += v * v; }
    const level = Math.sqrt(energy / size);
    if (level < 1e-5) return { freq: 0, clarity: 0, rms: level };
    const raw = Float64Array.from(buf.subarray(0, size));
    fft.forward(buf);
    // The power spectrum is real and even, so a second forward transform gives the autocorrelation.
    const n = fft.n, h = n / 2;
    for (let k = 0; k <= h; k++) { const p = fft.re[k] * fft.re[k] + fft.im[k] * fft.im[k]; buf[k] = p; if (k && k < h) buf[n - k] = p; }
    fft.forward(buf);
    const maxLag = this.maxLag = Math.min(size - 2, Math.ceil(sampleRate / this.minFreq));
    const minLag = Math.max(2, Math.floor(sampleRate / this.maxFreq));
    let m = 2 * energy;
    for (let t = 0; t <= maxLag; t++) {
      if (t > 0) m -= raw[t - 1] * raw[t - 1] + raw[size - t] * raw[size - t];
      nsdf[t] = m > 1e-12 ? 2 * (fft.re[t <= h ? t : n - t] / n) / m : 0;
    }
    // Key maxima: the highest point of every positive hump after the first dip below zero.
    let t = 1, best = 0;
    while (t < maxLag && nsdf[t] > 0) t++;
    const peaks = [];
    while (t < maxLag) {
      while (t < maxLag && nsdf[t] <= 0) t++;
      let top = -1, topV = 0;
      while (t < maxLag && nsdf[t] > 0) {
        if (nsdf[t] > topV && nsdf[t] >= nsdf[t - 1] && nsdf[t] >= nsdf[t + 1]) { top = t; topV = nsdf[t]; }
        t++;
      }
      if (top >= minLag) { peaks.push(top); if (topV > best) best = topV; }
    }
    if (!peaks.length || best < 0.3) return { freq: 0, clarity: best, rms: level };
    const p = peaks.find(q => nsdf[q] >= this.pick * best);
    const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1], den = a - 2 * b + c;
    const shift = Math.abs(den) > 1e-12 ? 0.5 * (a - c) / den : 0;
    return { freq: sampleRate / (p + shift), clarity: Math.min(1, b - 0.25 * (a - c) * shift), rms: level };
  }

  /** In the samples of the last `detect`: the clearest pitch within 2.6 half steps of a key, or of the one an octave below. Null if there is none. */
  near(midi, least = 0.36) {
    const { nsdf, sampleRate, maxLag } = this, wide = 2.6;
    let best = null;
    for (const [shift, price] of [[0, 0], [-12, 0.08]]) for (let c = -wide; c <= wide; c += 0.05) {
      const lag = sampleRate / (440 * 2 ** ((midi + shift + c - 69) / 12)), i = Math.floor(lag), v = nsdf[i] + (nsdf[i + 1] - nsdf[i]) * (lag - i) - price;
      if (i < maxLag && (!best || v > best.v)) best = { v, c, midi: midi + shift + c };
    }
    return best && best.v > least && Math.abs(best.c) < wide - 0.15 ? { midi: best.midi, clarity: best.v } : null;          // at the edge it is the slope of something else
  }
}
