/* Hears chords in any music: explains the spectrum as a mix of harmonic tones, collects them by pitch class,
   and matches chords. Slower and calmer than the piano ear, because it listens to what rings, not to what is struck. */

import { RealFFT, rms } from './dsp.js';
import { bestChord } from './analysis.js';
import { clamp, midiToFreq } from './theory.js';

const LO = 33, HI = 88, B0 = 32, B1 = 112, BANDS = (B1 - B0) * 3, DECAY = 0.72;
const weight = m => (m < 40 ? 0.8 : m > 76 ? 0.6 : 1);

export class ChordEar {
  constructor(sampleRate) {
    this.size = sampleRate > 70000 ? 16384 : 8192;             // long enough to tell low neighbours apart
    this.fft = new RealFFT(this.size); this.buf = new Float64Array(this.size);
    this.win = Float64Array.from({ length: this.size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / this.size));
    this.edges = Float64Array.from({ length: BANDS + 1 }, (_, b) => midiToFreq(B0 + (b - 0.5) / 3) * this.size / sampleRate);
    this.tones = [];
    for (let m = LO; m <= HI; m++) {
      const w = new Map();
      for (let h = 1; h <= 10; h++) {
        const at = Math.round((m + 12 * Math.log2(h) - B0) * 3);
        for (const [d, g] of [[0, 1], [-1, 0.35], [1, 0.35]]) if (at + d >= 0 && at + d < BANDS) w.set(at + d, Math.max(w.get(at + d) || 0, g * DECAY ** (h - 1)));
      }
      const sum = [...w.values()].reduce((a, b) => a + b);
      this.tones.push({ at: Int32Array.from(w.keys()), w: Float64Array.from([...w.values()].map(v => v / sum)) });
    }
    this.reset();
  }
  reset() { this.chroma = new Float64Array(12); this.bass = new Float64Array(12); this.all = new Float64Array(12); this.t = null; this.now = null; this.wish = null; this.votes = 0; this.quiet = 0; }

  /** Tone weights of the newest samples, one per key from A1 to E6, or null in silence. */
  sounding(x) {
    const { size, fft, buf, win, edges, tones } = this, v = new Float64Array(BANDS), flat = new Float64Array(BANDS);
    for (let i = 0; i < size; i++) buf[i] = x[x.length - size + i] * win[i];
    fft.forward(buf);
    const mag = k => Math.hypot(fft.re[k], fft.im[k]), at = f => { const k = Math.floor(f), r = f - k; return mag(k) * (1 - r) + mag(k + 1) * r; };
    for (let b = 0; b < BANDS; b++) {
      let m = Math.max(at(edges[b]), at(edges[b + 1]));
      for (let k = Math.ceil(edges[b]); k <= edges[b + 1]; k++) m = Math.max(m, mag(k));
      v[b] = Math.sqrt(m);
    }
    let total = 0;
    for (let b = 0; b < BANDS; b++) {                             // only what rises above its surroundings is a tone
      let s = 0, n = 0;
      for (let d = Math.max(0, b - 7); d <= Math.min(BANDS - 1, b + 7); d++) { s += v[d]; n++; }
      total += flat[b] = Math.max(0, v[b] - s / n);
    }
    if (total < 1e-6) return null;
    const act = new Float64Array(tones.length).fill(total / tones.length), est = new Float64Array(BANDS);
    for (let it = 0; it < 12; it++) {
      est.fill(1e-9);
      tones.forEach((t, k) => { const a = act[k]; if (a > total * 1e-5) for (let i = 0; i < t.at.length; i++) est[t.at[i]] += a * t.w[i]; });
      tones.forEach((t, k) => { if (act[k] <= total * 1e-5) return; let g = 0; for (let i = 0; i < t.at.length; i++) g += t.w[i] * flat[t.at[i]] / est[t.at[i]]; act[k] *= g; });
    }
    return act;
  }

  /** Call about 20 times per second. Returns the current chord { root, quality, bass } or null. */
  push(x, t) {
    if (rms(x, x.length - 2048) < 0.002) { if (++this.quiet > 8) { this.now = null; this.chroma.fill(0); this.bass.fill(0); } return this.now; }
    this.quiet = 0;
    const act = this.sounding(x);
    if (!act) return this.now;
    const fade = Math.exp(-Math.min(1, t - (this.t ?? t)) / 0.35), c = new Float64Array(12);
    this.t = t;
    let low = -1;
    const max = act.reduce((a, b) => Math.max(a, b));
    act.forEach((a, k) => { const m = LO + k; c[m % 12] += a * weight(m); if (low < 0 && m < 60 && a > max * 0.35) low = m; });
    const sum = c.reduce((a, b) => a + b) || 1;
    for (let i = 0; i < 12; i++) { this.chroma[i] = this.chroma[i] * fade + c[i] / sum; this.bass[i] *= fade; this.all[i] += c[i] / sum; }
    if (low >= 0) this.bass[low % 12]++;
    const b = this.bass.reduce((a, v, i, l) => (v > l[a] ? i : a), 0), got = bestChord([...this.chroma], this.bass[b] > 0 ? b : -1), id = got.root + got.quality;
    // A new chord must hold for a moment before it replaces the old one.
    if (this.now && id === this.now.root + this.now.quality) { this.votes = 0; this.now = { ...this.now, bass: got.bass }; }
    else if (id === this.wish) { if (++this.votes >= 3) { this.now = { root: got.root, quality: got.quality, bass: got.bass }; this.votes = 0; } }
    else { this.wish = id; this.votes = 1; }
    return this.now;
  }
}

/**
 * Is this the chord that should come now? Surer and faster than naming an unknown one. Tried on strummed guitar chords of six
 * different sounds, also out of tune, with noise and with somebody humming.
 */
export class ChordCheck extends ChordEar {
  reset() { super.reset(); this.mean = new Float64Array(12); this.level = 0; this.expect(null); }
  /** `pcs`: the notes of the chord, the root first. `before`: those of the last one, which may still ring. If the new chord brings hardly a note of its own, what only the old one had must be gone. */
  expect(pcs, before = []) {
    const fresh = pcs ? pcs.filter(p => !before.includes(p)).length : 2;
    this.want = pcs; this.gone = fresh < 2 ? before.filter(p => !pcs.includes(p)) : []; this.trace = fresh ? 0.4 : 0.22; this.good = 0; this.since = null;
  }
  /** Call about 30 times per second. True once, when the chord has been there for three looks in a row. */
  hear(x, t) {
    const loud = rms(x, x.length - 1470), dt = clamp(t - (this.t ?? t), 0, 0.5);
    this.t = t;
    if (loud > Math.max(0.004, this.level * 1.25) && this.want) this.since ??= t;           // struck after it was asked for
    this.level = Math.max(loud, this.level * Math.exp(-dt / 0.15)); this.loud = loud;
    const act = loud < 0.002 ? null : this.sounding(x);
    if (!act) { this.mean.fill(0); this.good = 0; return false; }
    const c = new Float64Array(12), fade = Math.exp(-dt / 0.12);
    act.forEach((a, k) => { c[(LO + k) % 12] += a * weight(LO + k); });
    const sum = c.reduce((a, b) => a + b) || 1;
    for (let i = 0; i < 12; i++) this.mean[i] = this.mean[i] * fade + c[i] / sum * (1 - fade);
    if (!this.want || this.since === null) return false;
    this.good = this.#fits(t - this.since) ? this.good + 1 : 0;
    if (this.good < 3) return false;
    this.want = null;
    return true;
  }
  /**
   * Most of the sound belongs to the chord, no note of it is missing, and no other is loud. Two kinds of others may be louder:
   * overtones of the chord's own notes, and the half step next to a loud one, which rings along on a guitar out of tune.
   * After a second it is less strict.
   */
  #fits(t) {
    const { mean, want } = this, k = clamp((t - 1) / 0.8, 0, 1), four = want.length > 3, has = p => want.includes(p % 12), loud = p => (has(p) ? mean[p % 12] : 0);
    let all = 0, on = 0;
    for (let p = 0; p < 12; p++) { all += mean[p]; if (has(p)) on += mean[p]; }
    const part = on / want.length;
    if (on / all < 0.66 - 0.04 * k || this.gone.some(p => mean[p] / part > this.trace)) return false;
    for (let i = 0; i < want.length; i++) if (!(four && i === 2) && mean[want[i]] / part < (i === 3 ? 0.42 - 0.14 * k : 0.33 - 0.05 * k)) return false;   // the fifth of a chord with four notes may be missing
    for (let p = 0; p < 12; p++) {
      const most = 0.75 + 0.2 * k;
      if (!has(p) && mean[p] / part > (has(p + 5) || has(p + 8) ? most : Math.min(most, Math.max(0.4 + 0.15 * k, 0.8 * Math.max(loud(p + 1), loud(p + 11)) / part)))) return false;
    }
    return true;
  }
}
