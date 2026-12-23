/* The singing voice: tracking pitch, scoring it against a melody, turning humming into notes. */

import { PitchDetector, halve, rms as loudness } from './dsp.js';
import { clamp, freqToMidi, mod } from './theory.js';

/** Turns microphone samples into a steady pitch line. */
export class VoiceTracker {
  constructor(sampleRate) {
    this.halvings = sampleRate > 70000 ? 2 : sampleRate > 30000 ? 1 : 0;
    this.rate = sampleRate / 2 ** this.halvings;
    this.size = 1536;
    this.need = (this.size + 8) * 2 ** this.halvings;    // raw samples wanted per call
    this.det = new PitchDetector(this.rate, { size: this.size, minFreq: 62, maxFreq: 1250 });
    this.a = new Float64Array(this.size + 4); this.b = new Float64Array(this.size);
    this.reset();
  }
  reset() { this.floor = 0.004; this.last = []; this.on = false; }

  /**
   * `x`: the newest samples (at least `need`). Returns { t, midi, clarity, level }; midi is null without a clear voice, level is the loudness of the last 20 ms.
   * `want`: the note that should be sung, if a guitar sounds as well. Then the loudest pitch may be a string, so only the surroundings of that note count.
   */
  push(x, t, want = null) {
    const { size, halvings } = this;
    let y;
    if (halvings === 2) y = halve(halve(x, new Float64Array(2 * size + 4)), this.b);
    else if (halvings === 1) y = halve(x, this.b);
    else y = x.subarray(x.length - size);
    const { freq, clarity, rms } = this.det.detect(y), level = loudness(y, y.length - Math.round(this.rate * 0.02));
    if (want !== null) {
      const found = rms > 0.003 ? this.det.near(want) : null;
      if (!found) { this.last.length = 0; return { t, midi: null, clarity: 0, level }; }
      this.last.push(found.midi);
      if (this.last.length > 5) this.last.shift();
      return { t, midi: [...this.last].sort((a, b) => a - b)[this.last.length >> 1], clarity: found.clarity, level };
    }
    // The noise floor sinks quickly and rises slowly.
    this.floor = rms < this.floor ? this.floor * 0.7 + rms * 0.3 : Math.min(0.02, this.floor * 1.0015 + 1e-7);
    const open = Math.max(0.003, this.floor * (this.on ? 1.8 : 2.6));
    this.on = freq > 0 && rms > open && clarity > (this.on ? 0.72 : 0.84);
    if (!this.on) { this.last.length = 0; return { t, midi: null, clarity, level }; }
    const m = freqToMidi(freq);
    this.last.push(m);
    if (this.last.length > 5) this.last.shift();
    // A median over a few frames removes single octave slips without adding much delay.
    const sorted = this.last.slice(-3).sort((a, b) => a - b), mid = sorted[sorted.length >> 1];
    return { t, midi: Math.abs(m - mid) > 5 ? mid : m, clarity, level };
  }
}

/** Distance to a target in semitones, ignoring octaves: -6..6. */
export const foldError = (midi, target) => mod(midi - target + 6, 12) - 6;

/** Credit for one frame: full within a fifth of a semitone, nothing beyond a semitone and a bit. */
export const credit = err => clamp(1 - (Math.abs(err) - 0.22) / 0.9, 0, 1);

/** The word for a pitch. Without a wanted note (`free`, or no cents at all) nothing can be too high. */
export const pitchWord = (cents, free = false) => (cents === null ? '' : Math.abs(cents) <= 20 ? '✓' : free ? '' : cents > 0 ? 'too high' : 'too low');

/** Scores a sung line against target notes { t, dur, midi } in seconds. */
export class SingScorer {
  constructor(targets) {
    this.targets = targets;
    this.frames = [];
    this.lag = 0.12;
    this.cursor = 0;
  }

  /** The note that should be sounding in the microphone at `t`, as a key. */
  wanted(t) {
    const at = t - this.lag, { targets } = this;
    let i = Math.min(this.cursor, targets.length - 1);
    while (i > 0 && targets[i].t > at) i--;
    while (i + 1 < targets.length && targets[i + 1].t <= at) i++;
    return targets[i]?.midi ?? null;
  }

  /** Add a tracker frame. Returns the live state: { target, cents } or null between notes. */
  push(f) {
    this.frames.push(f);
    const at = f.t - this.lag, { targets } = this;
    while (this.cursor > 0 && targets[this.cursor].t > at) this.cursor--;
    while (this.cursor + 1 < targets.length && targets[this.cursor + 1].t <= at) this.cursor++;
    const n = targets[this.cursor];
    if (!n || at < n.t - 0.05 || at > n.t + n.dur + 0.05) return null;
    return { target: n, index: this.cursor, cents: f.midi === null ? null : 100 * foldError(f.midi, n.midi) };
  }

  /** Reaction time plus audio delay, found by trying shifts. Call now and then, and at the end. */
  findLag() {
    let best = -1, arg = this.lag;
    for (let lag = 0; lag <= 0.45; lag += 0.03) {
      let s = 0, k = 0;
      for (const f of this.frames) {
        const at = f.t - lag;
        while (k + 1 < this.targets.length && this.targets[k + 1].t <= at) k++;
        const n = this.targets[k];
        if (!n || at < n.t || at > n.t + n.dur) continue;
        if (f.midi !== null) s += credit(foldError(f.midi, n.midi)); 
      }
      s -= Math.abs(lag - 0.12) * this.frames.length * 0.02;
      if (s > best) { best = s; arg = lag; }
    }
    return (this.lag = arg);
  }

  noteScores() {
    const { targets, frames, lag } = this, out = targets.map(() => ({ sum: 0, n: 0, voiced: 0, errs: [] }));
    let k = 0;
    for (const f of frames) {
      const at = f.t - lag;
      while (k + 1 < targets.length && targets[k + 1].t <= at) k++;
      const n = targets[k];
      // Sliding into a note is normal, so its beginning does not count.
      if (!n || at < n.t + Math.min(0.12, n.dur * 0.3) || at > n.t + n.dur - Math.min(0.05, n.dur * 0.1)) continue;
      const o = out[k];
      o.n++;
      if (f.midi === null) continue;
      const e = foldError(f.midi, n.midi);
      o.voiced++; o.errs.push(e); o.sum += credit(e);
    }
    return out.map((o, i) => {
      const cover = o.n ? clamp(o.voiced / o.n / 0.6, 0, 1) : 0, errs = o.errs.sort((a, b) => a - b);
      return { index: i, score: o.voiced ? o.sum / o.voiced * cover : 0, cents: errs.length ? 100 * errs[errs.length >> 1] : null, seen: o.n > 0, sung: o.voiced > 0 };
    });
  }

  /** Final result. `phraseOf(i)` groups notes into phrases. */
  result(phraseOf = () => 0) {
    this.findLag();
    const notes = this.noteScores().filter(n => n.seen);
    if (!notes.length) return { score: 0, notes, phrases: [], bias: 0, spread: 0, sung: 0, lag: this.lag };
    const w = n => clamp(this.targets[n.index].dur, 0.15, 1.5);
    const mean = list => list.reduce((a, n) => a + n.score * w(n), 0) / Math.max(1e-9, list.reduce((a, n) => a + w(n), 0));
    const near = notes.filter(n => n.cents !== null && Math.abs(n.cents) < 130).map(n => n.cents).sort((a, b) => a - b);
    const bias = near.length ? near[near.length >> 1] : 0;
    const spread = near.length ? near.map(c => Math.abs(c - bias)).sort((a, b) => a - b)[near.length >> 1] : 0;
    const groups = new Map();
    for (const n of notes) { const p = phraseOf(n.index); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(n); }
    const phrases = [...groups].map(([id, list]) => ({ id, score: Math.round(100 * mean(list)), from: list[0].index, to: list[list.length - 1].index }));
    return { score: Math.round(100 * mean(notes)), notes, phrases, bias: Math.round(bias), spread: Math.round(spread), sung: notes.filter(n => n.sung).length / notes.length, lag: this.lag };
  }
}

/** Splits a pitch line into notes: { t, dur, midi }. Midi keeps its fraction. */
export function segmentNotes(frames, { minDur = 0.09 } = {}) {
  const notes = [];
  let cur = null, away = 0;
  const end = t => {
    if (!cur) return;
    const mid = cur.m.slice(Math.floor(cur.m.length * 0.2)).sort((a, b) => a - b);
    if (t - cur.t >= minDur && mid.length >= 3) notes.push({ t: cur.t, dur: t - cur.t, midi: mid[mid.length >> 1], level: Math.max(...cur.l) });
    cur = null;
  };
  let silent = 0;
  for (const f of frames) {
    if (f.midi === null) { if (++silent >= 3) end(f.t); continue; }
    silent = 0;
    if (cur) {
      const recent = cur.m.slice(-7).sort((a, b) => a - b), center = recent[recent.length >> 1];
      // The same pitch sung again shows as a dip in loudness followed by a rise.
      const l = cur.l, dip = l.length > 6 && f.level > 2 * Math.min(...l.slice(-6)) && Math.min(...l.slice(-6)) < 0.45 * Math.max(...l.slice(-14, -3));
      if (Math.abs(f.midi - center) > 0.65) { if (++away >= 3) { end(f.t - 0.04); away = 0; } } else away = 0;
      if (cur && dip) end(f.t);
    }
    if (!cur) { cur = { t: f.t, m: [], l: [] }; away = 0; }
    if (!away) cur.m.push(f.midi);
    cur.l.push(f.level);
  }
  if (frames.length) end(frames[frames.length - 1].t);
  // A short slide next to a longer neighbour belongs to that neighbour.
  return notes.filter((n, i) => !(n.dur < 0.14 && notes[i + 1] && notes[i + 1].t - n.t - n.dur < 0.05 && Math.abs(notes[i + 1].midi - n.midi) < 1.6 && notes[i + 1].dur > 0.2));
}

/** Rates free singing without a known melody: are the notes in tune with each other, and held steadily? */
export function freeIntonation(frames) {
  const notes = segmentNotes(frames, { minDur: 0.18 });
  if (notes.length < 4) return null;
  // The song may not be tuned to A = 440, so find the common offset first (circular mean).
  let sx = 0, sy = 0;
  for (const n of notes) { const a = 2 * Math.PI * n.midi; sx += Math.cos(a) * n.dur; sy += Math.sin(a) * n.dur; }
  const offset = Math.atan2(sy, sx) / (2 * Math.PI);
  let time = 0, err = 0, steady = 0;
  for (const n of notes) {
    const e = Math.abs(mod(n.midi - offset + 0.5, 1) - 0.5);
    time += n.dur; err += e * n.dur;
    const inside = frames.filter(f => f.midi !== null && f.t > n.t + 0.06 && f.t < n.t + n.dur - 0.04).map(f => f.midi);
    const m = inside.reduce((a, b) => a + b, 0) / Math.max(1, inside.length);
    steady += Math.sqrt(inside.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, inside.length)) * n.dur;
  }
  const cents = 100 * err / time, wobble = 100 * steady / time;
  // Random pitches would average 25 cents from the nearest semitone.
  return { score: Math.round(100 * clamp(1 - (cents - 5) / 19, 0, 1)), cents: Math.round(cents), wobble: Math.round(wobble), notes: notes.length, seconds: time, offset: Math.round(100 * offset) };
}

/** Splits a melody into singable phrases at breaths, long notes and after `max` notes. Returns a phrase number per note. */
export function phrasesOf(melody, max = 16) {
  const lens = melody.map(n => n.dur).sort((a, b) => a - b), mid = lens[lens.length >> 1] || 1, out = [];
  let id = 0, size = 0;
  melody.forEach((n, i) => {
    const p = melody[i - 1], gap = p ? n.beat - p.beat - p.dur : 0;
    if (p && size >= 4 && (gap > 0.7 || (p.dur >= 1.9 && p.dur >= 1.75 * mid) || size >= max)) { id++; size = 0; }
    out.push(id); size++;
  });
  if (size < 3 && id) for (let i = out.length - 1; i >= 0 && out[i] === id; i--) out[i]--;       // no tiny rest at the end
  return out;
}

/* --- range ------------------------------------------------------------------------- */

/** Finds the lowest (`dir` -1) or highest (1) note that is held steadily for half a second. */
export class RangeProbe {
  constructor(dir) { this.dir = dir; this.best = null; this.run = []; }
  push(f) {
    if (f.midi === null) { this.run = []; return this.best; }
    this.run.push(f);
    while (this.run.length && f.t - this.run[0].t > 0.55) this.run.shift();
    const m = this.run.map(x => x.midi).sort((a, b) => a - b);
    if (f.t - this.run[0].t > 0.45 && m[m.length - 1] - m[0] < 1.6) {
      const n = Math.round(m[m.length >> 1]);
      if (this.best === null || (n - this.best) * this.dir > 0) this.best = n;
    }
    return this.best;
  }
}

const VOICES = [['Bass', 40, 64], ['Baritone', 43, 67], ['Tenor', 48, 72], ['Alto', 53, 77], ['Mezzo-soprano', 57, 81], ['Soprano', 60, 84]];
export const voiceType = (low, high) => VOICES.slice().sort((a, b) => Math.abs(a[1] - low) + Math.abs(a[2] - high) - Math.abs(b[1] - low) - Math.abs(b[2] - high))[0][0];

/** Move a melody into a voice: `key` semitones for the accompaniment (-6..5) and whole octaves for the singer. */
export function fitToRange(melody, low, high) {
  const lo = Math.min(...melody.map(n => n.midi)), hi = Math.max(...melody.map(n => n.midi));
  let best = { cost: Infinity, key: 0, octave: 0 };
  for (let s = -30; s <= 30; s++) {
    const octave = Math.round(s / 12), key = s - 12 * octave;
    const out = Math.max(0, low + 1 - (lo + s)) + 1.5 * Math.max(0, hi + s - (high - 2));
    const cost = out * 10 + Math.abs(key) * 0.6 + Math.abs((lo + hi) / 2 + s - (low + high) / 2 + 1) * 0.15;
    if (cost < best.cost) best = { cost, key, octave };
  }
  return best;
}
