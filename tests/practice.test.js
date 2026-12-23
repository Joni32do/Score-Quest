import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceTracker, SingScorer, segmentNotes, freeIntonation, fitToRange, foldError, voiceType, pitchWord } from '../js/core/voice.js';
import { fiveFinger, scale, arpeggio, cadence, sightReading, voiceWarmup, VOICE_WARMUPS } from '../js/data/exercises.js';
import { Store } from '../js/core/store.js';
import * as C from '../js/core/coach.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { RealFFT, PitchDetector } from '../js/core/dsp.js';
import { PianoEar } from '../js/core/ear.js';
import { analyse } from '../js/core/analysis.js';

const SR = 48000;
/** A voice-like tone: harmonics, vibrato, a little noise. `line(t)` gives the MIDI pitch or null. */
function sing(line, seconds, { noise = 0.002, vibrato = 0.15 } = {}) {
  const x = new Float32Array(Math.round(seconds * SR));
  let ph = 0, seed = 1;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, m = line(t);
    seed = (seed * 16807) % 2147483647;
    x[i] = noise * (seed / 1073741823.5 - 1);
    if (m === null) continue;
    ph += 2 * Math.PI * 440 * 2 ** ((m + vibrato * Math.sin(2 * Math.PI * 5.5 * t) - 69) / 12) / SR;
    for (let h = 1; h <= 7; h++) x[i] += 0.12 / h ** 1.2 * Math.sin(h * ph + h);
  }
  return x;
}
function track(x) {
  const v = new VoiceTracker(SR), out = [];
  for (let end = v.need; end <= x.length; end += 800) out.push(v.push(x.subarray(end - v.need, end), end / SR));
  return out;
}

test('FFT agrees with the definition', () => {
  const n = 64, x = Float64Array.from({ length: n }, (_, i) => Math.sin(i * 1.3) + 0.3 * Math.cos(i * i));
  const f = new RealFFT(n).forward(x);
  for (let k = 0; k <= n / 2; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { re += x[i] * Math.cos(2 * Math.PI * k * i / n); im -= x[i] * Math.sin(2 * Math.PI * k * i / n); }
    assert.ok(Math.hypot(re - f.re[k], im - f.im[k]) < 1e-9);
  }
});

test('pitch is measured within a few cents from bass to soprano', () => {
  const det = new PitchDetector(24000);
  for (let m = 38; m <= 84; m += 1.7) {
    const f = 440 * 2 ** ((m - 69) / 12), x = Float64Array.from({ length: 1536 }, (_, i) => [1, 2, 3, 4].reduce((a, h) => a + Math.sin(2 * Math.PI * f * h * i / 24000 + h) / h, 0));
    assert.ok(Math.abs(1200 * Math.log2(det.detect(x).freq / f)) < 4, `midi ${m}`);
  }
  assert.equal(det.detect(new Float64Array(1536)).freq, 0);
});

const melody = [60, 62, 64, 65, 67, 67, 64, 60].map((midi, i) => ({ t: 1 + i * 0.6, dur: 0.6, midi }));
const lineOf = (shift, late = 0.15) => t => { const n = melody.find(n => t - late >= n.t && t - late < n.t + n.dur - 0.05); return n ? n.midi + shift : null; };
const scoreOf = shift => { const s = new SingScorer(melody); for (const f of track(sing(lineOf(shift), 7))) s.push(f); return s.result(); };

test('singing in tune scores high, out of tune low, any octave counts', () => {
  const good = scoreOf(0), low = scoreOf(-12), sharp = scoreOf(0.35), wrong = scoreOf(3);
  assert.ok(good.score >= 93, `in tune ${good.score}`);
  assert.ok(low.score >= 90, `octave below ${low.score}`);
  assert.ok(sharp.score < good.score - 8 && sharp.score > 55, `35 cents sharp ${sharp.score}`);
  assert.ok(sharp.bias > 20 && sharp.bias < 50, `bias ${sharp.bias}`);
  assert.ok(wrong.score < 20, `wrong notes ${wrong.score}`);
  assert.ok(Math.abs(good.lag - 0.15) <= 0.09, `lag ${good.lag}`);
});

test('“too high” and “too low” are said only when a note is wanted', () => {
  assert.deepEqual([5, -20, 35, -80].map(c => pitchWord(c)), ['✓', '✓', 'too high', 'too low']);
  assert.deepEqual([5, 35, -80, null].map(c => pitchWord(c, true)), ['✓', '', '', '']);          // singing freely
  assert.equal(pitchWord(null), '');                                                              // looking for the lowest note, or a rest
});

test('silence and noise are not a voice', () => {
  const s = new SingScorer(melody);
  for (const f of track(sing(() => null, 7, { noise: 0.02 }))) s.push(f);
  assert.ok(s.result().score <= 3);
});

test('a sung line becomes notes', () => {
  const notes = segmentNotes(track(sing(lineOf(-7), 7)));
  assert.deepEqual(notes.map(n => Math.round(n.midi)), melody.map(n => n.midi - 7));
  const free = freeIntonation(track(sing(t => (t % 0.7 < 0.6 ? 55.3 + [0, 2, 4, 5, 7, 9][Math.floor(t / 0.7) % 6] : null), 8)));
  assert.ok(free.score > 80, `in tune with itself ${free.score}`);
  assert.ok(Math.abs(free.offset - 30) < 8, `offset ${free.offset}`);
});

test('songs move into the singer\'s range', () => {
  const tune = [{ midi: 60 }, { midi: 72 }];
  for (const [low, high] of [[41, 62], [48, 69], [55, 76], [60, 81]]) {
    const f = fitToRange(tune, low, high), s = f.key + 12 * f.octave;
    assert.ok(60 + s >= low && 72 + s <= high, `${low}-${high}: ${JSON.stringify(f)}`);
    assert.ok(Math.abs(f.key) <= 6);
  }
  assert.equal(foldError(48.2, 60).toFixed(1), '0.2');
  assert.equal(voiceType(47, 71), 'Tenor');
});

test('exercises are playable music', () => {
  const songs = [];
  for (let sf = -5; sf <= 6; sf++) for (const minor of [false, true]) { for (let v = 0; v < 4; v++) songs.push(fiveFinger(sf, minor, v)); songs.push(scale(sf, minor), scale(sf, minor, 2), arpeggio(sf, minor), cadence(sf, minor)); }
  for (let l = 1; l <= 4; l++) for (let s = 0; s < 40; s++) songs.push(sightReading(l, s * 977 + l));
  for (const w of VOICE_WARMUPS) songs.push(voiceWarmup(w.id, 48, 67), voiceWarmup(w.id, 57, 74));
  for (const s of songs) {
    assert.ok(s.parts.length && s.bars.length, s.id);
    for (const p of s.parts) for (const n of p.notes) assert.ok(n.midi >= 28 && n.midi <= 96 && n.dur > 0, `${s.id}: ${n.midi}`);
    const last = s.bars[s.bars.length - 1];
    assert.ok(Math.abs(last.beat + last.len - s.end) < 1e-6, `${s.id} ends at ${s.end}`);
    for (const p of s.parts) for (const st of [p.notes]) st.forEach((n, i) => { if (st[i + 1] && st[i + 1].midi === n.midi) assert.ok(n.beat + n.dur <= st[i + 1].beat + 1e-6, s.id); });
  }
  assert.deepEqual(sightReading(2, 5).parts, sightReading(2, 5).parts);
  assert.ok(analyse(sightReading(3, 9)).cards.length);
});

const fakeStorage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const DAY = 864e5, noon = new Date(2026, 11, 1, 12).getTime();
const lib = LIBRARY.map(d => ({ id: d.id, title: d.title, level: d.level, sf: getPiece(d.id).keys[0].sf, minor: getPiece(d.id).keys[0].minor }));

test('streaks, freezes and the daily goal', () => {
  const { state } = new Store(fakeStorage());
  for (let d = 0; d < 7; d++) C.log(state, { kind: 'play', seconds: 300, xp: 10, done: 1 }, noon + d * DAY);
  assert.equal(C.streak(state, noon + 6 * DAY), 7);
  assert.equal(state.freezes, 2);
  assert.equal(C.streak(state, noon + 7 * DAY), 7, 'today is still open');
  assert.equal(C.settle(state, noon + 8 * DAY), 1, 'one missed day is bridged');
  assert.equal(C.streak(state, noon + 8 * DAY), 7);
  assert.equal(C.streak(state, noon + 12 * DAY), 0);
  assert.ok(state.badges.days7);
  const r = C.log(state, { kind: 'play', seconds: 700 }, noon + 20 * DAY);
  assert.equal(r.goalReached, true);
});

test('the ladder advances and weak bars come back', () => {
  const { state } = new Store(fakeStorage()), song = getPiece('ode'), steps = C.ladderFor(song);
  const run = (stage, score, bars) => C.recordPlay(state, { id: 'ode', title: 'Ode', stage, steps, hands: 'rh', mode: stage === 'listen' ? 'listen' : 'wait', score, notes: 62, seconds: 90, bars, whole: true }, noon);
  assert.equal(run('listen', 100, []).passed, true);
  assert.equal(run('rh', 60, [{ i: 4, n: 4, miss: 3 }, { i: 5, n: 4, miss: 0 }]).passed, false);
  assert.equal(state.pieces.ode.stage, 1);
  assert.deepEqual([C.weakSpot(state.pieces.ode).from, C.weakSpot(state.pieces.ode).to], [4, 5]);
  const plan = C.todaysPlan(state, lib, noon + DAY);
  assert.ok(plan.items.some(i => i.kind === 'repair' && i.go.id === 'ode'));
  assert.ok(plan.items.some(i => i.kind === 'piece' && i.id === 'ode'));
  const better = run('rh', 95, [{ i: 4, n: 4, miss: 0 }]);
  assert.ok(better.passed && better.improved && better.xp > 20);
  assert.equal(state.pieces.ode.stage, 2);
  assert.ok(C.todaysPlan(new Store(fakeStorage()).state, lib, noon).items.length >= 4, 'a first day has a plan too');
});

test('backup and restore', () => {
  const a = new Store(fakeStorage()), b = new Store(fakeStorage());
  a.state.xp = 321; a.save();
  b.importText(a.exportText());
  assert.equal(b.state.xp, 321);
  assert.throws(() => b.importText('{"x":1}'));
});

test('the piano ear hears plucked harmonics and rejects a wrong key', () => {
  const tone = (list, seconds) => {
    const x = new Float32Array(seconds * SR);
    for (const [at, midi] of list) for (let h = 1; h <= 8; h++) {
      const f = 440 * 2 ** ((midi - 69) / 12) * h * Math.sqrt(1 + 0.0003 * h * h), a = 0.12 * 0.72 ** (h - 1);
      if (f > 8000) break;
      for (let i = Math.round(at * SR); i < x.length; i++) { const t = i / SR - at; x[i] += a * Math.min(1, t * 400) * Math.exp(-t * (1.5 + 0.4 * h)) * Math.sin(2 * Math.PI * f * t + h); }
    }
    return x;
  };
  const listen = (x, expected) => { const ear = new PianoEar(SR), hits = []; ear.expect(expected); for (let end = ear.size; end <= x.length; end += 800) for (const e of ear.push(x.subarray(end - ear.size, end), end / SR)) hits.push(e); return hits; };
  for (const m of [43, 52, 60, 67, 76, 84]) {
    const hit = listen(tone([[0.4, m]], 1), [m]).find(e => e.type === 'hit');
    assert.ok(hit && Math.abs(hit.t - 0.4) < 0.12, `${m}: ${JSON.stringify(hit)}`);
    assert.ok(!listen(tone([[0.4, m + 1]], 1), [m]).some(e => e.type === 'hit'), `${m + 1} instead of ${m}`);
  }
  const chord = listen(tone([[0.4, 60], [0.4, 64], [0.4, 67]], 1.2), [60, 64, 67]).filter(e => e.type === 'hit').map(e => e.midi).sort();
  assert.deepEqual(chord, [60, 64, 67]);
});
