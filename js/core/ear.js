/* The piano ear: hears which keys are struck through a microphone.

   A phone browser has no MIDI, so this is how a real piano reaches the app. Every frame it
   compares the current spectrum with the one ~0.1 s earlier. Only newly struck notes grow, so
   ringing strings, hum and most of the accompaniment cancel out. The growth is then explained
   as a mix of harmonic templates, one set per key (non-negative matrix factorisation). */

import { RealFFT, rms } from './dsp.js';

const LO = 28, HI = 100;                 // keys with a template: E1 to E7
const BPS = 3;                           // spectrum bands per semitone
const B_LO = 27, B_HI = 111;             // band range in MIDI numbers, up to ~5 kHz
const BANDS = (B_HI - B_LO) * BPS;
const POW = 0.6;                         // compress magnitudes so weak partials still count
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const FLAVOURS = [[0.62, 0], [0.88, 0], [0.8, 1]];   // [partial decay, weak fundamental]

export class PianoEar {
  /** `strings`: it is a guitar, whose strings ring on while others are plucked. */
  constructor(sampleRate, { size = 4096, lag = 0.1, strings = false } = {}) {
    this.strings = strings;
    this.sampleRate = sampleRate;
    this.size = size;
    this.lag = lag;
    this.fft = new RealFFT(size);
    // The window peaks late, so a new note counts soon after it is struck.
    const peak = 0.72;
    this.win = Float64Array.from({ length: size }, (_, i) => {
      const x = (i + 0.5) / size;
      return x < peak ? 0.5 - 0.5 * Math.cos(Math.PI * x / peak) : 0.5 + 0.5 * Math.cos(Math.PI * (x - peak) / (1 - peak));
    });
    this.buf = new Float64Array(size);
    this.df = sampleRate / size;
    this.edges = Float64Array.from({ length: BANDS + 1 }, (_, b) => 440 * 2 ** ((B_LO + (b - 0.5) / BPS - 69) / 12) / this.df);
    this.keys = HI - LO + 1;
    this.nT = this.keys * FLAVOURS.length + 2;
    this.#buildTemplates();
    this.act = new Float64Array(this.nT);
    this.level = new Float64Array(this.keys);
    this.est = new Float64Array(BANDS);
    this.reset();
  }

  reset() {
    this.hist = [];
    this.total = this.sum = 0;
    this.expect([]);
    this.lastOn = new Map();          // key -> time it was last heard
    this.own = new Map();             // key -> time the app itself struck it
    this.quietAt = 0;                 // last moment without any attack
    this.hitAt = -9;                  // last moment when a key was heard
    this.wrong = { midi: 0, run: 0, quietUntil: 0 };
  }

  /** Tell the ear about a note the app is playing, so its echo is not mistaken for the player. */
  ownNote(midi, t) { this.own.set(midi, t); }

  /** Band spectrum of the newest `size` samples: the peak magnitude per third of a semitone, compressed. */
  #bands(x, out) {
    const { size, win, buf, fft, edges } = this, off = x.length - size;
    for (let i = 0; i < size; i++) buf[i] = x[off + i] * win[i];
    fft.forward(buf);
    const { re, im } = fft, h = size / 2;
    const mag = k => (k < 0 || k > h ? 0 : Math.hypot(re[k], im[k]));
    for (let b = 0; b < BANDS; b++) {
      const lo = edges[b], hi = edges[b + 1];
      const at = f => { const k = Math.floor(f), r = f - k; return mag(k) * (1 - r) + mag(k + 1) * r; };
      let v = Math.max(at(lo), at(hi));
      for (let k = Math.ceil(lo); k <= hi; k++) { const m = mag(k); if (m > v) v = m; }
      out[b] = v ** POW;
    }
    return out;
  }

  #buildTemplates() {
    const { size, sampleRate, nT } = this;
    this.W = new Float64Array(nT * BANDS);
    const x = new Float64Array(size), col = new Float64Array(BANDS);
    for (let k = 0; k < this.keys; k++) {
      const midi = LO + k, f0 = 440 * 2 ** ((midi - 69) / 12);
      const stretch = 0.00008 * 2 ** (Math.max(0, midi - 40) / 11);      // string stiffness sharpens high partials
      FLAVOURS.forEach(([decay, weak], j) => {
        x.fill(0);
        for (let h = 1; h <= 14; h++) {
          const f = h * f0 * Math.sqrt(1 + stretch * h * h);
          if (f > 5200) break;
          let a = decay ** (h - 1);
          if (weak && h === 1) a *= 0.15;
          const w = 2 * Math.PI * f / sampleRate, ph = h * 1.7 + k;
          for (let i = 0; i < size; i++) x[i] += a * Math.sin(w * i + ph);
        }
        this.#setTemplate(k * FLAVOURS.length + j, this.#bands(x, col));
      });
    }
    // Two noise shapes soak up the thump of the hammers.
    for (let b = 0; b < BANDS; b++) col[b] = 1;
    this.#setTemplate(nT - 2, col);
    for (let b = 0; b < BANDS; b++) col[b] = Math.exp(-b / BANDS * 4);
    this.#setTemplate(nT - 1, col);
  }

  #setTemplate(t, col) {
    let s = 0;
    for (let b = 0; b < BANDS; b++) s += col[b];
    for (let b = 0; b < BANDS; b++) this.W[t * BANDS + b] = col[b] / s;
  }

  /** The keys to listen for next. Keys already struck for this step stay remembered until the next call. */
  expect(midis) {
    this.expected = [...new Set(midis)].filter(m => m >= LO && m <= HI);
    this.runs = new Map(this.expected.map(m => [m, 0]));
    this.peak = new Map();
    this.heard = new Set(); this.maybe = new Map();
  }

  /**
   * Feed the newest samples (at least `size`) once per frame, with the time in seconds.
   * Returns events: { type: 'hit' | 'wrong', midi, t } where t is the estimated moment of the strike.
   */
  push(x, t) {
    return this.listen(x, t) ? this.judge(t) : this.#sure(t);
  }

  /** Analyse one frame: fills level[], total and sum. False when there is nothing to judge. */
  listen(x, t) {
    const cur = this.#bands(x, new Float64Array(BANDS));
    this.hist.push({ t, s: cur });
    while (this.hist.length > 2 && this.hist[1].t <= t - this.lag) this.hist.shift();
    const ref = this.hist[0];
    this.rms = rms(x, x.length - 1024);
    this.level.fill(0);
    if (t - ref.t < this.lag * 0.6) return false;

    const v = this.flux = this.flux || new Float64Array(BANDS);
    let total = 0, sum = 0;
    for (let b = 0; b < BANDS; b++) {
      // Compare with the loudest neighbour, so a wavering partial does not look like a new note.
      const d = cur[b] - Math.max(ref.s[b], b ? ref.s[b - 1] : 0, b + 1 < BANDS ? ref.s[b + 1] : 0);
      v[b] = d > 0 ? d : 0;
      total += v[b]; sum += cur[b];
    }
    this.total = total; this.sum = sum; this.cur = cur;
    if (this.rms < 0.0015 || total < sum * 0.06) { this.quietAt = t; for (const m of this.expected) this.runs.set(m, 0); this.wrong.run = 0; return false; }
    this.#explain(v, total);
    return true;
  }

  /** How clearly the partials of a key stand out in the current sound, 0..1. */
  presence(midi) {
    const { cur } = this;
    let score = 0, weight = 0;
    for (let h = 1; h <= 6; h++) {
      const b = Math.round((midi + 12 * Math.log2(h) - B_LO) * BPS);
      if (b < 6 || b > BANDS - 7) continue;
      const peak = Math.max(cur[b - 1], cur[b], cur[b + 1]);
      const side = (cur[b - 5] + cur[b - 4] + cur[b + 4] + cur[b + 5]) / 4;
      const w = h <= 3 ? 1 : 0.6;
      weight += w;
      score += w * clamp((peak / (side + 1e-9) - 1.1) / 0.7, 0, 1);
    }
    return weight ? score / weight : 0;
  }

  /** Decide what the last analysed frame means for the expected keys. */
  judge(t) {
    const { level, total, sum, expected, heard, runs, wrong, own } = this, out = [];
    const raw = m => (m < LO || m > HI ? 0 : level[m - LO] / total);
    const struck = (m, within) => t - (own.get(m) ?? -9) < within;

    // Growth that comes from the app's own notes does not count for or against the player.
    let mine = 0;
    for (const [m, at] of own) {
      if (t - at > 3) own.delete(m);
      else if (t - at < 0.28 && !expected.includes(m)) mine += raw(m);
    }
    const left = Math.max(0.12, 1 - mine);
    const at = m => (struck(m, 0.28) && !expected.includes(m) ? 0 : raw(m) / left);

    const growth = total / sum, n = Math.max(1, expected.length);
    const need = 0.3 / n ** 0.8;
    if (growth < 0.1) this.quietAt = t;

    let top = LO, best = 0;
    for (let m = LO; m <= HI; m++) if (!expected.includes(m) && at(m) > best) { best = at(m); top = m; }

    // The strings of a guitar ring on. A new note grows mostly in the partials that nothing else sounds yet, and those look like higher notes.
    const { strings } = this, rings = k => strings && t - (this.lastOn.get(k) ?? -9) < 4;
    const upper = m => {
      const own = at(m) > 0.08, clear = growth > 0.1 && t - this.hitAt > 0.17 && this.presence(m) > 0.75;
      return 0.8 * [12, 19, 24, 28].reduce((sum, d) => sum + (!expected.includes(m + d) && (own ? clear || rings(m + d) : clear && d > 12 && !rings(m)) ? at(m + d) : 0), 0);
    };
    // Is it only the overtone of something lower that nobody asked for?
    const overtone = (m, share) => [12, 19, 24, 28].some(d => !expected.includes(m - d) && (at(m - d) > Math.max(0.06, share * 0.7) || (!rings(m - d) && this.presence(m - d) > 0.6)));

    for (const m of expected) {
      if (heard.has(m)) continue;
      const since = t - (this.lastOn.get(m) ?? -9);
      // Did the app strike this key, or one whose overtones land on it, a moment ago?
      const echo = [0, 12, 19, 24, 28].some(d => struck(m - d, 0.28));
      // The key must beat its neighbours and its octaves, unless the score asks for those too.
      let rival = 0;
      for (const d of [-2, -1, 1, 2, 12, -12]) if (!expected.includes(m + d) && !(Math.abs(d) === 12 && rings(m + d))) rival = Math.max(rival, at(m + d) * (Math.abs(d) === 12 ? 0.8 : 1));
      const company = heard.size / n;                       // how much of the chord has already been heard
      const share = at(m) + (strings ? upper(m) : 0);
      this.peak.set(m, Math.max(share, (this.peak.get(m) ?? 0) * 0.9));
      let ok = growth > 0.1 && share > need && share > rival && (mine < 0.1 || raw(m) > (echo ? 0.17 : 0.13));
      if (!ok && company >= 0.33 && growth > 0.08) {
        // Inner notes of a chord hide behind the others: ask for less growth, but clear partials.
        const peak = this.peak.get(m);
        ok = peak > need * 0.3 && peak > rival * 0.7 && (m < 46 || this.presence(m) > 0.45);
        // The upper note of an octave is all but inaudible inside the lower one.
        if (!ok && heard.has(m - 12)) ok = rival < need && this.presence(m) > 0.4;
      }
      // A repeated key is still ringing, so it hardly grows. A fresh attack that no other key explains will do.
      let faint = false;
      if (!ok && !echo && since > 0.13 && mine < 0.3 && this.quietAt > (this.lastOn.get(m) ?? 0) && this.presence(m) > 0.6) {
        if (!strings) ok = since < 6 && growth > 0.16 && best < 0.22;
        else ok = faint = growth > 0.12 && best < 0.22 && (since < 6 || !overtone(m, share));               // also a note that was missed at first
      }
      runs.set(m, ok ? runs.get(m) + 1 : 0);
      if (runs.get(m) >= 2 && since > (strings && this.quietAt < t - since ? 0.2 : 0.11)) { if (!faint) this.#hit(m, t, out); else if (!this.maybe.has(m)) this.maybe.set(m, t); }
      // Every attack begins like that. If another string was struck, it shows a moment later.
      if (this.maybe.has(m) && best > Math.max(0.25, share)) { this.maybe.delete(m); runs.set(m, 0); }
    }
    this.#sure(t, out);
    // A clear strike of something else.
    const related = [...expected, ...own.keys()].some(m => [12, 19, 24, 28].includes(Math.abs(m - top)));
    if (growth > 0.25 && best > 0.38 && raw(top) > 0.3 && !related && !struck(top, 0.4) && t > wrong.quietUntil) {
      wrong.run = wrong.midi === top ? wrong.run + 1 : 1;
      wrong.midi = top;
      if (wrong.run === 4) { out.push({ type: 'wrong', midi: top, t: t - 0.09 }); wrong.quietUntil = t + 0.25; }
    } else wrong.run = 0;
    return out;
  }

  #hit(m, t, out, late = 0) {
    this.heard.add(m); this.maybe.delete(m); this.lastOn.set(m, t); this.hitAt = t;
    out.push({ type: 'hit', midi: m, t: t - 0.055 - late });
    this.wrong.run = 0; this.wrong.quietUntil = t + 0.16;
  }
  /** Notes that were heard only faintly count when no other has turned up in the meantime. */
  #sure(t, out = []) {
    for (const [m, at] of this.maybe) if (t - at >= 0.045) this.#hit(m, t, out, t - at);
    return out;
  }

  #explain(v, total) {
    const { W, act, est, nT } = this;
    act.fill(total / nT);
    for (let it = 0; it < 24; it++) {
      est.fill(1e-9);
      for (let t = 0; t < nT; t++) {
        const a = act[t];
        if (a < total * 1e-5) continue;
        const o = t * BANDS;
        for (let b = 0; b < BANDS; b++) est[b] += a * W[o + b];
      }
      for (let b = 0; b < BANDS; b++) est[b] = v[b] / est[b];
      for (let t = 0; t < nT; t++) {
        if (act[t] < total * 1e-5) { act[t] = 0; continue; }
        const o = t * BANDS;
        let g = 0;
        for (let b = 0; b < BANDS; b++) g += W[o + b] * est[b];
        act[t] *= g;
      }
    }
    for (let k = 0; k < this.keys; k++) {
      let s = 0;
      for (let j = 0; j < FLAVOURS.length; j++) s += act[k * FLAVOURS.length + j];
      this.level[k] = s;
    }
  }
}
