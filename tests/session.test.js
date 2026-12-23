import test from 'node:test';
import assert from 'node:assert/strict';
import { WaitSession, PerformSession, worstBar } from '../js/core/practice.js';
import { getPiece, LIBRARY } from '../js/data/library.js';
import { barAt, beatToSec, parseNotes } from '../js/core/song.js';
import { arrange, canonVoice, clickTrack, countIn, styleFor } from '../js/audio/band.js';
import { analyse } from '../js/core/analysis.js';

const ode = getPiece('ode'), rh = ode.parts[0].notes, all = ode.parts.flatMap(p => p.notes), barOf = b => barAt(ode, b);

test('waiting: right notes move on, wrong notes are remembered', () => {
  const s = new WaitSession(rh);
  let t = 0;
  for (const st of s.steps.slice()) {
    if (Math.abs(st.beat - 16) < 1e-6) assert.equal(s.input(61, t)[0].type, 'wrong');
    const ev = st.notes.flatMap(n => s.input(n.midi, t += 0.5));
    assert.ok(ev.some(e => e.type === 'step'));
  }
  assert.ok(s.done);
  const r = s.result(barOf);
  assert.equal(r.notes, 62); assert.equal(r.wrong, 1); assert.ok(!r.clean && r.score >= 98);
  assert.equal(worstBar(r.bars), 4);
  assert.ok(r.pace > 1.5 && r.pace < 2.6, `${r.pace}`);
});

test('waiting: chords need all notes, and the microphone may miss one', () => {
  const s = new WaitSession([{ beat: 0, dur: 1, midi: 60 }, { beat: 0, dur: 1, midi: 64 }, { beat: 0, dur: 1, midi: 67 }, { beat: 1, dur: 1, midi: 72 }]);
  assert.deepEqual(s.input(64, 1).map(e => e.type), ['hit']);
  assert.deepEqual(s.settle(1.5), []);
  assert.deepEqual(s.input(60, 1.05).map(e => e.type), ['hit']);
  assert.deepEqual(s.settle(1.1), []);
  assert.equal(s.settle(1.3)[0].type, 'step');
  assert.deepEqual(s.input(60, 1.5, { soft: true }), [], 'a ringing note of the last step is not a mistake');
  assert.deepEqual(s.input(72, 2).map(e => e.type), ['hit', 'step', 'done']);
});

const perform = (play) => {
  const timeOf = b => 10 + beatToSec(ode, b) / 0.8, s = new PerformSession(all, timeOf), ev = [];
  const inputs = play(s.notes.map(a => ({ midi: a.note.midi, t: a.t }))).sort((a, b) => a.t - b.t);
  let k = 0;
  for (let t = 9.5; t < timeOf(ode.end) + 1; t += 1 / 60) { while (k < inputs.length && inputs[k].t <= t) { ev.push(...s.input(inputs[k].midi, inputs[k].t)); k++; } ev.push(...s.tick(t)); }
  return { r: s.result(barOf), ev };
};
test('performing: accurate, late, sloppy and absent players', () => {
  const j = (i, a) => a * Math.sin(i * 12.9898) * 0.9;
  const tight = perform(n => n.map((x, i) => ({ ...x, t: x.t + j(i, 0.03) }))).r;
  const late = perform(n => n.map((x, i) => ({ ...x, t: x.t + 0.14 + j(i, 0.02) }))).r;
  const loose = perform(n => n.map((x, i) => ({ ...x, t: x.t + j(i, 0.16) }))).r;
  const gaps = perform(n => n.filter((_, i) => i % 4)).r;
  const none = perform(() => []).r;
  assert.ok(tight.score >= 98 && tight.clean, `tight ${tight.score}`);
  assert.ok(late.score >= 95, `a constant delay is forgiven ${late.score}`);
  assert.ok(loose.score < 93 && loose.score > 60, `loose ${loose.score}`);
  assert.ok(gaps.score > 68 && gaps.score < 80, `gaps ${gaps.score}`);
  assert.equal(none.score, 0);
});
test('performing: wrong notes cost points and missed notes are reported', () => {
  const { r, ev } = perform(n => n.map((x, i) => (i % 10 === 5 ? { ...x, midi: x.midi + 1 } : x)));
  const wrong = ev.filter(e => e.type === 'wrong').length, miss = ev.filter(e => e.type === 'miss').length;
  assert.ok(wrong >= 9 && miss >= 9, `${wrong} ${miss}`);
  assert.ok(r.score < 90 && r.score > 70, `${r.score}`);
});

test('grace notes may be played or left out', () => {
  const { notes } = parseNotes('c#4:0 d4:1 a4 | e5:0 f5:0 e5 g4 | c#4:0 d4:2'), kinds = ev => ev.map(e => e.type).join();
  const wait = (keys, range) => { const s = new WaitSession(notes, range); return [s, keys.map((m, i) => kinds(s.input(m, i * 0.5)))]; };
  const [all, said] = wait([61, 62, 69, 76, 67, 61, 62]), [plain] = wait([62, 69, 76, 67, 62]), [turn, turned] = wait([77, 76, 67], { from: 2, to: 4 });
  assert.deepEqual(said, ['hit', 'hit,step', 'hit,step', 'hit,step', 'hit,step', 'hit', 'hit,step,done']);
  for (const s of [all, plain]) assert.ok(s.done && s.result(() => 1).clean && s.result(() => 1).notes === 5);
  assert.deepEqual(turned, ['hit', 'hit,step', 'hit,step,done']); assert.equal(turn.steps.length, 2);      // a repeated bar has its own grace notes, not those of the next one
  assert.equal(kinds(new WaitSession(notes).input(60, 0)), 'wrong');
  const s = new PerformSession(notes, b => 10 + b * 0.5);
  for (const n of notes) s.input(n.midi, 10 + n.beat * 0.5);
  s.tick(20);
  assert.equal(s.wrong.length, 0); assert.ok(s.notes.length === 5 && s.notes.every(n => n.state === 'hit'));
});

test('the band fits every piece', () => {
  for (const d of LIBRARY) {
    const song = getPiece(d.id), a = analyse(song);
    for (const style of [styleFor(song, a), 'pop', 'waltz', 'swing', 'march', 'folk', 'lullaby', 'strings', 'ragtime']) {
      for (const e of arrange(song, a.chords, style)) {
        assert.ok(e.beat >= 0 && e.beat < song.end && e.dur > 0 && Number.isInteger(e.midi) && e.midi > 20 && e.midi < 100, `${d.id} ${style} ${JSON.stringify(e)}`);
      }
    }
    assert.ok(clickTrack(song).length > 4);
    const c = countIn(song, 0);
    assert.ok(c.beats >= 2 && c.beats <= 9, `${d.id} ${JSON.stringify(c)}`);
  }
  assert.ok(arrange(ode, ode.chords, 'march').length > 100);
  const round = canonVoice(getPiece('jacques'));
  assert.equal(round[0].beat, 8);
  assert.ok(round.length > 10);
});
