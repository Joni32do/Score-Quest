import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/core/theory.js';
import { parseNotes, parseChords, beatToSec, secToBeat, toSteps, skyline, fromLibrary } from '../js/core/song.js';
import { songToMidi, songFromMidi, readMidi } from '../js/core/midi.js';
import { notateStaff } from '../js/core/notation.js';
import { analyse, detectKey, detectChords, keyRegions, difficulty } from '../js/core/analysis.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { THEMES } from '../js/data/themes.js';
import { buildIndex, identifySong, identifyHum } from '../js/core/identify.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const libraryIndex = () => buildIndex([...THEMES, ...LIBRARY.map(d => [d.title, d.composer, skyline(getPiece(d.id).parts[0].notes).slice(0, 30), 'library', d.id])]);

test('a key that was pressed or sung has the name a beginner knows', () => {
  for (let sf = -7; sf <= 7; sf++) for (const minor of [false, true]) for (let m = 48; m < 60; m++)
    assert.equal(T.keyLabel(m, sf, minor), T.isBlack(m) ? T.midiName(m, sf, minor) : 'CCDDEFFGGAAB'[m % 12] + '3');
  assert.equal(T.midiName(65, 3), 'E♯4'); assert.equal(T.keyLabel(65, 3), 'F4');                  // written in A major, and pressed
  assert.equal(T.keyLabel(66, 3), 'F♯4'); assert.equal(T.keyLabel(66, -5, false, false), 'G♭');
});

test('notes are spelled the way musicians write them', () => {
  assert.equal(T.midiName(70, -1), 'B♭4');
  assert.equal(T.midiName(70, 2, true), 'A♯4');
  assert.equal(T.midiName(68, 0, true), 'G♯4');
  assert.equal(T.midiName(71, -6), 'C♭5');
  assert.equal(T.midiName(60, 7), 'B♯3');
  assert.equal(T.spell(61, 0, false, 1).letter, 'c');
  assert.equal(T.spell(61, 0, false, -1).letter, 'd');
  for (let sf = -7; sf <= 7; sf++) for (let m = 21; m <= 108; m++) assert.equal(T.spell(m, sf).midi, m);
});

test('key signatures', () => {
  assert.deepEqual(T.keyAlterations(2), { f: 1, c: 1 });
  assert.deepEqual(T.keyAlterations(-3), { b: -1, e: -1, a: -1 });
  for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) assert.equal(T.tonicPc(T.sfOf(pc, minor), minor), pc);
});

test('roman numerals', () => {
  const rn = (c, sf, minor, next) => T.romanNumeral(T.parseChord(c), sf, minor, next && T.parseChord(next));
  assert.equal(rn('G7', 0, false, 'C'), 'V7');
  assert.equal(rn('D7', 0, false, 'G'), 'V7/V');
  assert.equal(rn('Am', 0, false), 'vi');
  assert.equal(rn('E', 0, true, 'Am'), 'V');
  assert.equal(rn('Bdim', 0, false), 'vii°');
  assert.equal(rn('Ab', -3, true), 'VI');
});

test('notation parser', () => {
  const { notes, bars, end } = parseNotes('c4:1 [e4,g4]:0.5 r c5~:2 | c5:1 bb3');
  assert.deepEqual(bars, [4, 2]);
  assert.equal(end, 6);
  assert.deepEqual(notes.map(n => [n.midi, n.beat, n.dur]), [[60, 0, 1], [64, 1, 0.5], [67, 1, 0.5], [72, 2, 3], [58, 5, 1]]);
  assert.throws(() => parseNotes('h4:1'));
  assert.deepEqual(parseChords('C G7 | Am:3 F/C:1', 4).map(c => [c.beat, c.dur, c.root, c.bass]), [[0, 2, 0, 0], [2, 2, 7, 7], [4, 3, 9, 9], [7, 1, 5, 0]]);
});

test('grace notes stand before their note and take no time', () => {
  const src = 'a4:1 b4 | c#5:0 d5 e5:0 f5:0 e5 | d5:2', { notes, bars } = parseNotes(src), beat = m => notes.filter(n => n.midi === m).map(n => n.beat);
  assert.deepEqual(bars, [2, 2, 2]); assert.deepEqual(beat(73), [1.875]); assert.deepEqual(beat(76), [2.75, 3]); assert.deepEqual(beat(77), [2.875]);
  const song = fromLibrary({ time: [2, 4], key: { sf: 0 }, bpm: 90, rh: src }), staff = notateStaff(song, song.parts[0].notes);
  assert.deepEqual(staff.map(b => b.elems.map(e => [e.dur, e.small.map(n => [n.src.midi, n.acc])])), [[[1, []], [1, []]], [[1, [[73, 1]]], [1, [[76, null], [77, null]]]], [[2, []]]]);
});

test('time runs through tempo changes and back', () => {
  const s = { tempos: [{ beat: 0, bpm: 60 }, { beat: 4, bpm: 120 }] };
  near(beatToSec(s, 4), 4); near(beatToSec(s, 6), 5); near(secToBeat(s, 5), 6); near(secToBeat(s, 2.5), 2.5);
});

test('writing and reading MIDI gives the same music', () => {
  for (const d of LIBRARY) {
    const a = getPiece(d.id), b = songFromMidi(songToMidi(a).buffer, 'x.mid');
    assert.equal(b.title, a.title);
    near(b.pickup, a.pickup, 0.01);
    assert.equal(b.bars.length, a.bars.length, d.id);
    assert.deepEqual([b.keys[0].sf, b.keys[0].minor], [a.keys[0].sf, a.keys[0].minor]);
    for (const role of ['rh', 'lh']) {
      const x = a.parts.find(p => p.role === role).notes, y = b.parts.find(p => p.role === role).notes;
      assert.equal(y.length, x.length, `${d.id} ${role}`);
      x.forEach((n, i) => { assert.equal(y[i].midi, n.midi); near(y[i].beat, n.beat, 0.01); near(y[i].dur, n.dur, 0.01); });
    }
  }
});

test('odd MIDI files', () => {
  assert.throws(() => readMidi(new Uint8Array([1, 2, 3, 4]).buffer), /not a MIDI file/);
  assert.throws(() => readMidi(new TextEncoder().encode('<!doctype html><html>').buffer), /not a MIDI file/);
  // running status, note-on with velocity 0, and a track that is cut off
  const track = [0, 0x90, 60, 90, 0x60, 60, 0, 0, 64, 90, 0x60, 64, 0];
  const bytes = [...'MThd'].map(c => c.charCodeAt(0)).concat([0, 0, 0, 6, 0, 0, 0, 1, 0, 96], [...'MTrk'].map(c => c.charCodeAt(0)), [0, 0, 0, 40], track);
  const m = readMidi(Uint8Array.from(bytes).buffer);
  assert.deepEqual(m.tracks[0].notes.map(n => [n.midi, n.beat, n.dur]), [[60, 0, 1], [64, 1, 1]]);
});

test('keys are recognised from the notes alone', () => {
  for (const d of LIBRARY) for (const shift of [0, 3, -4]) {
    const s = getPiece(d.id), moved = { ...s, keys: null, parts: s.parts.map(p => ({ ...p, notes: p.notes.map(n => ({ ...n, midi: n.midi + shift, p: undefined })) })) };
    const k = detectKey(moved);
    assert.equal(T.tonicPc(k.sf, k.minor), T.mod(T.tonicPc(s.keys[0].sf, s.keys[0].minor) + shift, 12), `${d.id} ${shift}`);
    assert.equal(k.minor, s.keys[0].minor, d.id);
  }
});

test('chords are recognised from the notes alone', () => {
  let same = 0, total = 0;
  for (const d of LIBRARY) {
    const s = getPiece(d.id), found = detectChords(s, keyRegions(s, s.keys[0]));
    for (const c of s.chords) for (const e of found) {
      const o = Math.min(c.beat + c.dur, e.beat + e.dur) - Math.max(c.beat, e.beat);
      if (o > 0) { total += o; if (c.root === e.root) same += o; }
    }
  }
  assert.ok(same / total > 0.85, `${(100 * same / total).toFixed(1)}%`);
});

test('analysis describes the pieces', () => {
  assert.equal(analyse(getPiece('ode')).sections.map(s => s.letter).join(''), 'AABA');
  assert.equal(analyse(getPiece('blues')).patterns[0].name, '12-bar blues');
  assert.ok(analyse(getPiece('canon')).patterns.some(p => p.name.startsWith('I – V – vi – iii')));
  for (const d of LIBRARY) {
    const a = analyse(getPiece(d.id));
    assert.ok(a.cards.length >= 4, d.id);
    for (const c of [...a.cards, ...a.moments]) assert.ok(!/undefined|NaN|null/.test(c.title + c.text), `${d.id}: ${c.title} ${c.text}`);
    const { level, ...rest } = getPiece(d.id);
    assert.ok(Math.abs(difficulty(rest) - level) <= 3, `${d.id} ${difficulty(rest)}`);
  }
});

test('tunes are recognised in any key, tempo and with extra parts', () => {
  const index = libraryIndex();
  for (const d of LIBRARY.filter(d => !['march', 'lantern', 'blues'].includes(d.id))) {
    const s = getPiece(d.id), moved = songFromMidi(songToMidi({ ...s, title: 'x', parts: s.parts.map(p => ({ ...p, notes: p.notes.map(n => ({ ...n, midi: n.midi + 5, beat: n.beat * 2, dur: n.dur * 2 })) })) }).buffer, 'x.mid');
    const [top] = identifySong(index, moved, 1);
    assert.equal(top.title, d.title);
    assert.ok(top.sure > 0.4, `${d.title} ${top.sure}`);
  }
});

test('humming is recognised', () => {
  const index = libraryIndex();
  let right = 0;
  index.forEach((th, k) => {
    const q = th.notes.slice(0, 11).map((n, i) => ({ t: n.beat * 0.6 + 0.03 * Math.sin(i * 7 + k), midi: n.midi - 7.3 + 0.25 * Math.sin(i * 3 + k) }));
    if (identifyHum(index, q)[0].title === th.title) right++;
  });
  assert.ok(right / index.length > 0.95, `${right} of ${index.length}`);
  assert.deepEqual(identifyHum(index, []), []);
});

test('steps and melody line', () => {
  const steps = toSteps(parseNotes('[c4,e4]:1 g4 [e4,c5]').notes);
  assert.deepEqual(steps.map(s => s.notes.length), [2, 1, 2]);
  assert.deepEqual(skyline(parseNotes('[c4,e4]:1 g4 [e4,c5]').notes).map(n => n.midi), [64, 67, 72]);
  assert.ok(fromLibrary(LIBRARY[0]).bars.length === 8);
});
