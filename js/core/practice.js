/* The rules of practising, without any sound or graphics: waiting for the right notes, or judging a run in time. */

import { toSteps } from './song.js';
import { clamp } from './theory.js';

/** Goes forward only when the notes of a step have been played. */
export class WaitSession {
  /** `octaves` accepts the right note in another octave, for small keyboards. */
  constructor(notes, { from, to, octaves = false } = {}) {
    this.steps = toSteps(notes, from, to).map(s => ({ ...s, got: new Set(), wrong: 0, first: 0, helped: false }));
    this.i = 0; this.octaves = octaves; this.wrong = 0;
  }
  get step() { return this.steps[this.i] || null; }
  get done() { return this.i >= this.steps.length; }
  pending() { return this.step ? this.step.notes.filter(n => !this.step.got.has(n)) : []; }

  /** Returns events: { type: 'hit' | 'wrong' | 'step' | 'done', ... } */
  input(midi, t, { soft = false } = {}) {
    const s = this.step, out = [];
    if (!s) return out;
    const fits = n => n.midi === midi || (this.octaves && (n.midi - midi) % 12 === 0);
    const n = s.notes.find(x => !s.got.has(x) && fits(x));
    if (n) {
      s.got.add(n); s.first ||= t; s.last = t;
      out.push({ type: 'hit', note: n, clean: !s.wrong });
      if (s.got.size === s.notes.length) out.push(...this.#advance(t));
    } else if (s.small.some(fits)) {
      out.push({ type: 'hit', note: s.small.find(fits), clean: !s.wrong });                       // grace notes are welcome, but nobody has to play them
    } else if (!s.notes.some(fits)) {
      // A microphone may still hear the previous step ringing, so it reports with `soft`.
      const before = this.steps[this.i - 1];
      if (soft && before?.notes.some(fits)) return out;
      s.wrong++; this.wrong++;
      out.push({ type: 'wrong', midi });
    }
    return out;
  }

  /** Call regularly with microphone input: accepts a chord when most of it was heard, since inner notes are easy to miss. */
  settle(t) {
    const s = this.step;
    if (!s || !s.got.size || s.notes.length < 2) return [];
    const share = s.got.size / s.notes.length, wait = t - s.first;
    if ((share >= 0.6 && wait > 0.18) || (share >= 0.5 && wait > 0.45)) return this.#advance(t);
    return [];
  }
  /** Skip a step on request. It does not count as played. */
  skip(t) { if (!this.step) return []; this.step.wrong++; this.step.helped = true; return this.#advance(t); }

  #advance(t) {
    const s = this.step, out = [{ type: 'step', step: s, index: this.i, next: this.steps[this.i + 1] || null }];
    s.at = t; this.i++;
    if (this.done) out.push({ type: 'done' });
    return out;
  }

  /** How fast the player goes compared with the score, in beats per second, from the last few steps. */
  pace() {
    const p = this.steps.slice(Math.max(0, this.i - 5), this.i).filter(s => !s.helped);
    if (p.length < 2) return null;
    const rates = p.slice(1).map((s, k) => (s.beat - p[k].beat) / Math.max(0.05, s.at - p[k].at)).sort((a, b) => a - b);
    return rates[rates.length >> 1];
  }

  result(barOf) {
    const played = this.steps.slice(0, this.i), bars = new Map();
    let clean = 0, total = 0;
    for (const s of played) {
      const n = s.notes.length, ok = s.wrong === 0 ? n : Math.max(0, n - s.wrong) * 0.5, b = barOf(s.beat);
      clean += ok; total += n;
      const e = bars.get(b) || { i: b, n: 0, miss: 0 };
      e.n += n; e.miss += n - ok; bars.set(b, e);
    }
    const rates = played.slice(1).map((s, k) => [(s.beat - played[k].beat), Math.max(0.03, s.at - played[k].at)]).filter(r => r[1] < 4);
    const pace = rates.length ? rates.reduce((a, r) => a + r[0], 0) / rates.reduce((a, r) => a + r[1], 0) : 0;
    return { score: total ? Math.round(100 * clean / total) : 0, notes: total, clean: total > 0 && this.wrong === 0 && !played.some(s => s.helped), wrong: this.wrong, bars: [...bars.values()], pace, timing: null };
  }
}

/** Judges a run against the clock. `timeOf(beat)` gives the moment a note should sound. */
export class PerformSession {
  constructor(notes, timeOf, { from, to, window = 0.2, octaves = false } = {}) {
    this.steps = toSteps(notes, from, to);
    this.notes = this.steps.flatMap((s, i) => s.notes.map(n => ({ note: n, t: timeOf(s.beat), step: i, state: null, err: null })));
    this.small = this.steps.flatMap(s => s.small.map(note => ({ note, t: timeOf(s.beat) })));
    this.window = window; this.octaves = octaves; this.wrong = []; this.lag = 0; this.errs = []; this.low = 0;
    // Fast passages get a tighter window, so a note cannot count for its neighbour.
    for (let i = 0; i < this.notes.length; i++) {
      const a = this.notes[i], twin = this.notes.find((b, k) => k > i && b.note.midi === a.note.midi && b.t > a.t);
      a.w = twin ? Math.min(window, (twin.t - a.t) * 0.5) : window;
    }
  }

  input(midi, t) {
    let best = null;
    for (let i = this.low; i < this.notes.length; i++) {
      const a = this.notes[i], e = t - this.lag - a.t;
      if (e < -this.window - 0.05) break;
      if (a.state || (a.note.midi !== midi && !(this.octaves && (a.note.midi - midi) % 12 === 0))) continue;
      if (Math.abs(e) <= a.w + 0.03 && (!best || Math.abs(e) < Math.abs(best.e))) best = { a, e };
    }
    if (best) {
      best.a.state = 'hit'; best.a.err = t - best.a.t;
      this.errs.push(best.a.err);
      // A steady delay comes from the loudspeaker, the microphone or habit, so it is learned and removed.
      const recent = this.errs.slice(-12).sort((x, y) => x - y);
      if (recent.length >= 4) this.lag = clamp(recent[recent.length >> 1], -0.2, 0.3) * 0.8;
      return [{ type: 'hit', note: best.a.note, early: best.e < -0.07, late: best.e > 0.07 }];
    }
    const small = this.small.find(x => Math.abs(t - this.lag - x.t) < 0.4 && (x.note.midi === midi || (this.octaves && (x.note.midi - midi) % 12 === 0)));
    if (small) return [{ type: 'hit', note: small.note }];
    this.wrong.push({ midi, t });
    return [{ type: 'wrong', midi }];
  }

  /** Marks notes whose moment has passed. */
  tick(t) {
    const out = [];
    while (this.low < this.notes.length && (this.notes[this.low].state || t - this.lag > this.notes[this.low].t + this.window + 0.05)) {
      const a = this.notes[this.low++];
      if (!a.state) { a.state = 'miss'; out.push({ type: 'miss', note: a.note }); }
    }
    return out;
  }
  /** The notes to listen for at time `t`: the step nearest to now that still lacks notes. */
  expected(t) {
    let best = null;
    for (let i = this.low; i < this.notes.length; i++) {
      const a = this.notes[i], e = t - this.lag - a.t;
      if (e < -this.window) break;
      if (!a.state && (!best || Math.abs(e) < Math.abs(best.e))) best = { step: a.step, e };
    }
    return best ? { step: best.step, midis: this.notes.filter(a => a.step === best.step && !a.state).map(a => a.note.midi) } : null;
  }

  result(barOf) {
    for (const a of this.notes) if (!a.state) a.state = 'miss';
    const n = this.notes.length, hit = this.notes.filter(a => a.state === 'hit'), bars = new Map();
    const errs = hit.map(a => a.err).sort((x, y) => x - y), lag = errs.length ? errs[errs.length >> 1] : 0;
    const timing = hit.length ? hit.reduce((s, a) => s + clamp(1 - (Math.abs(a.err - lag) - 0.045) / 0.15, 0, 1), 0) / hit.length : 0;
    for (const a of this.notes) {
      const b = barOf(a.note.beat), e = bars.get(b) || { i: b, n: 0, miss: 0 };
      e.n++; if (a.state === 'miss') e.miss++; else if (Math.abs(a.err - lag) > 0.12) e.miss += 0.4;
      bars.set(b, e);
    }
    const rate = n ? hit.length / n : 0, extra = Math.min(0.2, this.wrong.length / Math.max(8, n) * 0.5);
    // Rushing or dragging: does the error grow through the piece?
    let drift = 0;
    if (hit.length > 7) { const third = Math.floor(hit.length / 3), mean = l => l.reduce((s, a) => s + a.err, 0) / l.length; drift = Math.round(1000 * (mean(hit.slice(-third)) - mean(hit.slice(0, third)))); }
    return { score: Math.round(100 * clamp(rate * (0.7 + 0.3 * timing) - extra, 0, 1)), notes: n, hit: hit.length, clean: rate === 1 && !this.wrong.length, wrong: this.wrong.length, bars: [...bars.values()], timing: drift, steady: Math.round(100 * timing), lag };
  }
}

export const worstBar = bars => { const b = bars.filter(x => x.miss / x.n > 0.15).sort((x, y) => y.miss / y.n - x.miss / x.n || y.miss - x.miss)[0]; return b ? b.i : null; };
