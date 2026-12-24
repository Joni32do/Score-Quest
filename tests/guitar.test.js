import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TUNING, hold, kindPcs, soundsOf, easy, shapes, part, different, isHard, levelOf, strings, strum, capoFor, easyKey, lies } from '../js/core/guitar.js';
import { chordOf, readTab, readStrings, cutStrings, songFromTab } from '../js/core/tab.js';
import { ChordRun, wordLines, barRows, chordAt, hardest } from '../js/core/chart.js';
import { ChordCheck } from '../js/core/chordear.js';
import { PianoEar } from '../js/core/ear.js';
import { VoiceTracker, SingScorer } from '../js/core/voice.js';
import { fromLibrary, skyline, beatToSec } from '../js/core/song.js';
import { analyse } from '../js/core/analysis.js';
import { chordName, mod, scalePcs } from '../js/core/theory.js';
import { GUITAR_LADDER, recordPlay, recordChanges, bestOf } from '../js/core/coach.js';
import { Store, Files } from '../js/core/store.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { SONGS, GUITAR } from '../js/data/songs.js';

const songs = [...LIBRARY.map(d => getPiece(d.id)), ...SONGS.map(d => fromLibrary({ ...d, ...JSON.parse(fs.readFileSync(new URL(`../songs/${d.id}.json`, import.meta.url))) }))];
const tuneOf = s => skyline((s.parts.find(p => p.role === 'rh') || s.parts[0]).notes);
const chords = names => names.split(' ').map((n, i) => ({ beat: 4 * i, dur: 4, ...chordOf(n) }));

/* --- fingers ------------------------------------------------------------------------------------ */

/** What sounds is the chord, the lowest string has its bass, and a hand can do it. */
function playable({ root, quality, bass, hold: x }, name) {
  const { frets, fingers } = x, on = frets.map((f, i) => (f === null ? null : TUNING[i] + f)).filter(m => m !== null), pressed = frets.filter(f => f > 0);
  if (quality !== 'dim7') assert.equal(mod(on[0], 12), mod(bass, 12), `${name}: the lowest string has another note`);      // that one is the same every three frets
  for (const m of on) assert.ok(soundsOf({ root, quality }).includes(mod(m, 12)) || mod(m, 12) === mod(bass, 12), `${name}: ${m} does not belong to it`);
  for (const p of kindPcs(quality).map(k => mod(k + root, 12)).filter((_, i, l) => !(l.length > 3 && i === 2))) assert.ok(on.some(m => mod(m, 12) === p), `${name}: ${p} is missing in ${frets}`);
  assert.ok(on.length >= 3, name); assert.ok(!pressed.length || Math.max(...pressed) - Math.min(...pressed) <= 4, `${name}: ${frets} is too wide`);
  assert.equal(new Set(fingers.filter(Boolean)).size <= 4, true);
  frets.forEach((f, i) => assert.equal(f > 0, fingers[i] > 0, `${name}: fret ${f} and finger ${fingers[i]}`));
  for (const k of [1, 2, 3, 4]) { const d = lies(x, k); if (d) for (let i = d.from; i <= d.to; i++) assert.ok(frets[i] === null || frets[i] >= d.fret, `${name}: finger ${k} lies across an open string`); }
}

test('every chord has a shape that a hand can hold', () => {
  for (const quality of ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', 'dim7', 'aug', '6', 'm6', 'add9', 'm7b5']) for (let root = 0; root < 12; root++) playable({ root, quality, bass: root, hold: hold({ root, quality }) }, root + quality);
  for (const [name, frets] of Object.entries({ C: 'x32010', G: '320003', D: 'xx0232', A: 'x02220', E: '022100', Am: 'x02210', Em: '022000', Dm: 'xx0231', F: 'xx3211', G7: '320001', B7: 'x21202', D7: 'xx0212' })) assert.equal(hold(chordOf(name)).frets.map(f => f ?? 'x').join(''), frets, name);
});

test('all songs can be played, in the easiest key and in that of any singer', () => {
  for (const s of songs) {
    const a = analyse(s), tune = tuneOf(s), p = part(s, a.chords, tune);
    for (const c of p.shapes) playable(c, `${s.title}, ${c.name}`);
    for (const key of [-5, 2, 6]) {
      const q = part(s, a.chords, tune, { key }), bare = part(s, a.chords, tune, { key, capo: 0 }), hard = l => l.reduce((n, c) => n + (isHard(c) ? c.dur : 0), 0);
      assert.ok(q.capo >= 0 && q.capo <= 7, `${s.title}: capo ${q.capo}`); assert.ok(hard(q.shapes) <= hard(bare.shapes) + 1e-6, `${s.title}: the capo makes it harder`);
      q.shapes.forEach((c, i) => { const w = q.chords.find(x => x.beat <= c.beat + 1e-6 && x.beat + x.dur > c.beat + 1e-6); assert.equal(mod(c.root + q.capo, 12), mod(w.root + key, 12), `${s.title}: chord ${i} sounds in another key`); });
    }
  }
});

test('the list of guitar songs is what the app shows', () => {
  for (const [id, [level, names]] of Object.entries(GUITAR)) {
    const s = songs.find(x => x.id === id), p = part(s, analyse(s).chords, tuneOf(s));
    assert.equal(names, different(p.shapes).map(c => c.name).join(' '), id); assert.equal(level, levelOf(p.shapes, beatToSec(s, s.end)), id);
  }
  const easiest = Object.values(GUITAR).filter(g => g[0] < 3).length; assert.ok(easiest >= 8, `only ${easiest} songs for the first steps`);
});

test('chords are written as musicians write them', () => {
  const name = (text, sf) => chordName(chordOf(text), sf, false);
  assert.equal(name('Eb', 1), 'E♭'); assert.equal(name('Bb', 0), 'B♭'); assert.equal(name('F#m', 2), 'F♯m'); assert.equal(name('C#7', 1), 'C♯7'); assert.equal(name('Ab', 0), 'A♭');
  for (const s of songs) { const a = analyse(s), p = part(s, a.chords, tuneOf(s)); for (const c of p.shapes) assert.ok(!/[FC]♭|[EB]♯|𝄪|𝄫/.test(c.name), `${s.title}: ${c.name}`); }
});

test('the key signatures fit the notes', () => {
  for (const s of songs) {
    let own = 0, all = 0;
    for (const n of tuneOf(s)) { const k = s.keys.filter(k => k.beat <= n.beat + 1e-6).pop() || s.keys[0], pcs = scalePcs(k.sf, false); all += n.dur; if (pcs.includes(mod(n.midi, 12))) own += n.dur; }
    assert.ok(own / all > 0.7, `${s.title}: only ${Math.round(100 * own / all)} % of the tune is in the key`);
  }
});

test('easy chords leave time to change and stay close to the tune', () => {
  const bars = Array.from({ length: 2 }, (_, i) => ({ beat: 4 * i, len: 4, num: 4, index: i + 1 }));
  const list = [['Cmaj7', 0, 0.5], ['Am7', 0.5, 0.5], ['Dm7', 1, 1], ['G7', 2, 2], ['C6', 4, 4]].map(([n, beat, dur]) => ({ beat, dur, ...chordOf(n) }));
  const e = easy(list, { bars, shortest: 1.5 });
  assert.ok(e.every(c => c.dur >= 1.5 - 1e-6)); assert.deepEqual(e.map(c => c.quality).filter(q => !['', 'm', '7'].includes(q)), []); assert.ok(Math.abs(e.reduce((a, c) => a + c.dur, 0) - 8) < 1e-6);
  assert.equal(capoFor(chords('Eb Ab Bb Eb')) > 0, true); assert.equal(easyKey(chords('G C D7 G')), 0);
});

test('the right hand plays only strings that are held', () => {
  for (const style of ['folk', 'waltz', 'lullaby', 'swing', 'march', 'strings']) {
    const s = getPiece('amazing'), p = part(s, analyse(s).chords, tuneOf(s)), ev = strum(s.bars, p.shapes, { capo: 2, style, end: s.end });
    assert.ok(ev.length > 30, style);
    for (const e of ev) { const c = p.shapes[chordAt(p.shapes, e.beat)]; assert.ok(strings(c.hold).includes(e.string), `${style}: string ${e.string} at ${e.beat}`); assert.equal(e.midi, TUNING[e.string] + c.hold.frets[e.string] + 2); assert.ok(e.beat < s.end); }
  }
});

/* --- words, bars and runs -------------------------------------------------------------------------- */

test('words and chords stand in lines, and nothing is lost', () => {
  for (const s of songs) {
    const tune = tuneOf(s); if (tune.filter(n => n.syl).length < 8) continue;
    const { shapes: list } = part(s, analyse(s).chords, tune), lines = wordLines(tune, list), cells = lines.flatMap(l => l.cells);
    assert.equal(cells.map(c => c.text).join('').replace(/[\s-]/g, ''), tune.map(n => (n.syl || '').trim()).join('').replace(/[\s-]/g, ''), s.title);
    assert.deepEqual(cells.filter(c => c.chord !== undefined).map(c => c.chord), list.map((_, i) => i), `${s.title}: chords`);
    for (const l of lines) assert.ok(l.cells.map(c => c.text).join('').length < 60, `${s.title}: a line is too long`);
  }
  const rows = barRows(getPiece('elise'), part(getPiece('elise'), analyse(getPiece('elise')).chords).shapes);
  assert.ok(rows[0].bars[0].cells.length, 'the first box is empty');
});

test('a run waits for each chord, or goes on in time', () => {
  const list = shapes(chords('G C G D7 G')), secs = b => b / 2, wait = new ChordRun(list, secs, { wait: true, to: 20, beatLen: 0.5 });
  assert.equal(wait.limit, 0); assert.equal(wait.due(0).beat, 0); wait.heard(0.1); assert.ok(wait.limit > 4 && wait.limit < 8, 'the music goes on into the next chord'); assert.equal(wait.due(0.5), null, 'too early');
  wait.heard(2); wait.heard(9, true); wait.skip(); wait.heard(8.1); assert.ok(wait.done);
  const r = wait.result(); assert.deepEqual([r.score, r.hit, r.late, r.missed, r.clean], [80, 3, 1, 1, false]); assert.deepEqual(hardest(wait, list), [2, 3]);
  const time = new ChordRun(list, secs, { to: 20, beatLen: 0.5 }); time.due(0); time.heard(0.2); time.due(2); time.heard(3.6); time.due(6.4); assert.equal(time.next.beat, 12); time.due(6.5); time.heard(6.5); time.due(8.1); time.heard(8.1);
  const t = time.result(); assert.deepEqual([t.hit, t.late, t.missed, t.score], [3, 1, 1, 72]);
  assert.equal(new ChordRun(shapes(chords('G G C')), secs, { to: 12 }).list.length, 2, 'the same chord again is no change');
});

test('progress on the guitar is kept apart, and only what was heard is judged', () => {
  const store = new Store({ getItem: () => null, setItem: () => {}, removeItem: () => {} }), s = store.state, base = { id: 'gtr:amazing', title: 'Amazing Grace', kind: 'guitar', steps: GUITAR_LADDER, hands: 'guitar', notes: 7, bars: [], seconds: 40, whole: true };
  const heard = recordPlay(s, { ...base, stage: 'wait', mode: 'wait', score: 86 }), deaf = recordPlay(s, { ...base, stage: 'time', mode: 'perform', score: null });
  assert.ok(heard.passed && deaf.passed); assert.equal(s.pieces['gtr:amazing'].stage, 3); assert.equal(bestOf(s.pieces['gtr:amazing'], GUITAR_LADDER[1]), 86); assert.equal(bestOf(s.pieces['gtr:amazing'], GUITAR_LADDER[2]), null); assert.equal(s.pieces.amazing, undefined);
  assert.equal(recordPlay(s, { ...base, stage: 'band', mode: 'perform', score: 40 }).passed, false);
  assert.equal(recordChanges(s, { pair: ['G', 'C'], n: 20, seconds: 60 }).previous, null); assert.equal(recordChanges(s, { pair: ['C', 'G'], n: 15, seconds: 60 }).previous, 20); assert.equal(s.changes['C G'], 20);
});

/* --- tabs --------------------------------------------------------------------------------------------- */

test('names of chords in all spellings', () => {
  const is = (text, root, quality, bass = root, german) => { const c = chordOf(text, german); assert.ok(c, text); assert.deepEqual([c.root, c.quality, c.bass], [root, quality, bass], text); };
  is('G', 7, ''); is('F#m7/E', 6, 'm7', 4); is('Bb', 10, ''); is('Hm', 11, 'm', 11, true); is('B', 10, '', 10, true); is('Dsus', 2, 'sus4'); is('Cmaj7', 0, 'maj7'); is('CM7', 0, 'maj7'); is('Am(add9)', 9, 'madd9'); is('E7#9', 4, '7#9'); is('A-7', 9, 'm7'); is('Gmin', 7, 'm'); is('C°', 0, 'dim'); is('D/F♯', 2, '', 6);
  for (const no of ['Hello', 'Amen', 'Das', 'Baby', 'A lot', 'Dear', 'Go', 'x2', '', 'Ende', 'Chorus']) assert.equal(chordOf(no), null, no);
});

test('chords above the words', () => {
  const t = readTab('Mein Lied - Ich\n\nTuning: E A D G B E\nCapo 2\n\n[Verse 1]\nG           Em\nHallo du schöne Welt\nN.C.\nohne Akkord\n\nChorus:\n| G  D/F# | Em  C |\n\n  Am\nDas ist es\n');
  assert.deepEqual([t.title, t.artist, t.capo], ['Mein Lied', 'Ich', 2]);
  const lines = t.lines.filter(l => !l.gap); assert.equal(lines[0].head, 'Verse 1'); assert.deepEqual(lines[1].cells.map(c => [c.chord.label, c.text]), [['G', 'Hallo du sch'], ['Em', 'öne Welt']]);
  assert.equal(lines[2].cells[0].text, 'ohne Akkord'); assert.equal(lines[3].head, 'Chorus'); assert.deepEqual(lines[4].cells.map(c => c.chord.label), ['G', 'D/F♯', 'Em', 'C']);
  assert.deepEqual(lines[5].cells.map(c => c.text), ['Da', 's ist es']);
  assert.deepEqual(readTab('C\nN.C.\nLa la').lines, [{ cells: [{ text: 'La la', chord: { ...chordOf('C') } }] }]);
});

test('ChordPro, German names and six lines with numbers', () => {
  const t = readTab('{title: Stille Nacht}\n{artist: Gruber}\n{capo: 3}\n# a remark\n{soc}\n[G]Stille Nacht, [D7]heilige Nacht\n{eoc}');
  assert.deepEqual([t.title, t.artist, t.capo], ['Stille Nacht', 'Gruber', 3]); assert.deepEqual(t.lines.find(l => l.cells).cells.map(c => [c.chord.label, c.text]), [['G', 'Stille Nacht, '], ['D7', 'heilige Nacht']]);
  assert.deepEqual(readTab('E   A   H7\nDer Mond ist aufgegangen').lines[0].cells.map(c => c.chord.root), [4, 9, 11]);
  const rows = ['e|-----0-|-3-|', 'B|---1---|---|', 'G|-0-----|---|', 'D|-------|---|', 'A|-------|---|', 'E|3------|-3-|'], s = readStrings(rows);
  assert.deepEqual(s.moments.map(m => m.frets), [[3, null, null, null, null, null], [null, null, null, 0, null, null], [null, null, null, null, 1, null], [null, null, null, null, null, 0], [3, null, null, null, null, 3]]);
  const long = rows.map(r => r[0] + r.slice(1).repeat(9)); for (const part of cutStrings(long, 40)) { assert.equal(part.length, 6); assert.ok(part.every(r => r.length <= 40)); }
});

test('a tab becomes a song that the app can open', () => {
  const s = songFromTab('G C G D7\n\nG        C\nHello my friend\nD7       G\nhow are you now');
  assert.equal(s.source, 'tab'); assert.equal(s.chords.length, 8); assert.equal(s.end, s.chords[7].beat + s.chords[7].dur); assert.equal(s.bars.length * 4, s.end); assert.deepEqual([s.keys[0].sf, s.keys[0].minor], [1, false]);
  const p = part(s, s.chords); assert.deepEqual(p.shapes.map(c => c.name), ['G', 'C', 'G', 'D7', 'G', 'C', 'D7', 'G']); assert.deepEqual([p.down, p.capo], [0, 0]);
  const up = part(s, s.chords, [], { down: 7 }); assert.deepEqual(up.shapes.slice(0, 2).map(c => c.name), ['C', 'F']);
  assert.deepEqual(songFromTab('no chords here\nat all').chords, []); for (const junk of ['', '\n\n', '{', '[', '|||', 'e|', '[[G]]', 'x'.repeat(5000), 'G '.repeat(3000)]) assert.ok(songFromTab(junk).end > 0);
});

test('own files of both kinds are kept apart', async () => {
  await Files.put({ id: 'm1', title: 'Midi', kind: 'midi', added: 1 }); await Files.put({ id: 't1', title: 'Tab', kind: 'tab', data: 'G', added: 2 });
  assert.deepEqual((await Files.all('tab')).map(f => f.id), ['t1']); assert.deepEqual((await Files.all('midi')).map(f => f.id), ['m1']);
  await Files.remove('m1'); await Files.remove('t1');
});

/* --- hearing a guitar ------------------------------------------------------------------------------------ */

const SR = 44100, plucked = new Map();
/** A plucked string after Karplus and Strong. */
function string(midi) {
  if (plucked.has(midi)) return plucked.get(midi);
  const f = 440 * 2 ** ((midi - 69) / 12), y = new Float32Array(Math.round(SR * 1.6)), loop = SR / f, M = Math.floor(loop - 0.62), rest = loop - 0.42 - M, C = (1 - rest) / (1 + rest), loss = 10 ** (-3 / (f * 7)), pick = new Float32Array(M + 2);
  let s = Math.round(7919 * midi), low = 0, v1 = 0, w1 = 0;
  for (let i = 0; i < pick.length; i++) { s = s * 16807 % 2147483647; low += (s / 1073741823.5 - 1 - low) * 0.5; pick[i] = low; }
  const mean = pick.reduce((a, b) => a + b, 0) / pick.length, at = Math.round(M * 0.19);
  for (let i = 0; i < pick.length; i++) y[i] = pick[i] - mean - 0.85 * (pick[(i - at + pick.length) % pick.length] - mean);
  for (let i = M + 2; i < y.length; i++) { const v = 0.58 * y[i - M] + 0.42 * y[i - M - 1], w = C * v + v1 - C * w1; v1 = v; w1 = w; y[i] = loss * w; }
  const top = y.reduce((a, v) => Math.max(a, Math.abs(v)), 0); for (let i = 0; i < y.length; i++) y[i] *= 0.9 / top;
  plucked.set(midi, y); return y;
}
/** Strums `names` one after the other, one every second. */
function guitar(names, { cents = 0, loud = 0.13 } = {}) {
  const x = new Float32Array(Math.round((names.length + 0.4) * SR)); let s = 3;
  for (let i = 0; i < x.length; i++) { s = s * 16807 % 2147483647; x[i] = (s / 1073741823.5 - 1) * 0.0008; }
  names.forEach((n, i) => { let k = 0; hold(chordOf(n)).frets.forEach((f, j) => { if (f === null) return; const y = string(TUNING[j] + f + cents / 100), t = Math.round((i + 0.2 + 0.014 * k++) * SR), end = i + 1 < names.length ? Math.round((i + 1.2) * SR) : x.length; for (let q = 0; q < y.length && t + q < end; q++) x[t + q] += y[q] * loud * Math.min(1, (end - t - q) / 800); }); });
  return x;
}
/** Seconds after the last strum at which `want` is heard, or null. */
function heard(names, want, how) {
  const x = guitar(names, how), ear = new ChordCheck(SR), at = names.length - 0.8, before = names.length > 1 ? soundsOf(chordOf(names[names.length - 2])) : []; let asked = false;
  for (let e = 8192; e <= x.length; e += 1470) { if (!asked && e / SR > at - 0.15) { ear.expect(soundsOf(chordOf(want)), before); asked = true; } if (ear.hear(x.subarray(e - 8192, e), e / SR)) return e / SR - at; }
  return null;
}

test('the ear hears one strum of the right chord, also from a guitar out of tune', () => {
  for (const cents of [0, 14, -14]) for (const pair of ['C G', 'G C', 'G D', 'D A', 'A E', 'C Am', 'Am F', 'G Em', 'Em D', 'C G7', 'D A7', 'E B7', 'Dm C']) { const [a, b] = pair.split(' '), t = heard([a, b], b, { cents }); assert.ok(t !== null && t > 0.1 && t < 1.1, `${pair}, ${cents} cents: ${t}`); }
});

/** Plucks single strings, [seconds, midi, seconds until it stops], and tells what is heard for `wants`, [seconds, midis]: a list of [midi, seconds]. */
function picked(plucks, wants) {
  const x = new Float32Array(Math.round((Math.max(...plucks.map(p => p[0])) + 0.7) * SR)), ear = new PianoEar(SR, { strings: true }), out = []; let s = 5, i = 0;
  for (let j = 0; j < x.length; j++) { s = s * 16807 % 2147483647; x[j] = (s / 1073741823.5 - 1) * 0.0008; }
  for (const [at, midi, stop = 9] of plucks) { const y = string(midi), t = Math.round(at * SR), end = Math.min(x.length, Math.round(stop * SR)); for (let q = 0; q < y.length && t + q < end; q++) x[t + q] += y[q] * 0.2 * Math.min(1, (end - t - q) / 800); }
  for (let e = 8192; e <= x.length; e += 735) { while (i < wants.length && e / SR >= wants[i][0]) ear.expect(wants[i++][1]); for (const h of ear.push(x.subarray(e - 8192, e), e / SR)) if (h.type === 'hit') out.push([h.midi, h.t]); }
  return out;
}

test('the ear follows one string while others ring on', () => {
  for (const below of [12, 19, 24, 7]) for (const m of [52, 57, 60, 64, 67]) { if (m - below < 40) continue; const hit = picked([[0.3, m - below], [1.1, m]], [[0, [m - below]], [0.9, [m]]]).filter(h => h[0] === m); assert.ok(hit.length === 1 && Math.abs(hit[0][1] - 1.1) < 0.15, `${m} over ${m - below}: ${JSON.stringify(hit)}`); }
  // The next fret of the same string, and the same note again.
  for (const m of [45, 52, 60, 69]) for (const by of [1, -1, 0]) { const hit = picked([[0.3, m, 1.1], [1.1, m + by]], [[0, [m]], [0.9, [m + by]]]).filter(h => h[1] > 0.9); assert.ok(hit.length === 1 && Math.abs(hit[0][1] - 1.1) < 0.15, `${m + by} after ${m}: ${JSON.stringify(hit)}`); }
});

test('what the ear has missed can be struck again', () => {
  for (const grip of [[38, 45, 50], [40, 47, 52], [40, 47], [45, 52, 57, 60], [48], [55, 60, 64]]) {
    const again = picked([...grip.map(m => [0.3, m, 1.1]), ...grip.map(m => [1.1, m])], [[0.8, grip]]).filter(h => h[1] > 0.95 && h[1] < 1.6); assert.ok(again.length / grip.length >= 0.6, `${grip}: heard ${JSON.stringify(again)}`);
  }
});

test('the same note twice: the second time it must be struck again, and nothing else', () => {
  for (const m of [45, 52, 57, 64]) {
    const again = picked([[0.3, m, 0.87], [0.9, m]], [[0, [m]], [0.7, [m]]]); assert.ok(again.length === 2 && Math.abs(again[1][1] - 0.9) < 0.12, `${m} twice: ${JSON.stringify(again)}`);
    for (const by of [-7, -5, -2, 2, 3, 4, 5, 7]) { if (m + by < 40) continue; const hit = picked([[0.3, m], [0.9, m + by]], [[0, [m]], [0.7, [m]]]); assert.equal(hit.length, 1, `${m + by} counts as a second ${m}: ${JSON.stringify(hit)}`); }
  }
});

test('the ear refuses other notes on the guitar, also an octave below', () => {
  for (const m of [52, 59, 64]) for (const by of [-12, -7, -5, -3, -2, -1, 1, 2, 3, 5, 7]) { if (m + by < 40) continue; const hit = picked([[0.3, m + by, 1.1], [1.1, m + by]], [[0, [m]]]); assert.deepEqual(hit, [], `${m + by} instead of ${m}`); }
});

test('the ear refuses other chords, silence and the last chord', () => {
  for (const [played, want] of [['C', 'G'], ['G', 'D'], ['Am', 'C'], ['C', 'Am'], ['Em', 'G'], ['C', 'Em'], ['F', 'Dm'], ['E', 'Em'], ['D', 'Dm'], ['A', 'Am'], ['D7', 'G'], ['G', 'C']]) { const t = heard(['E7', played], want); assert.equal(t, null, `${played} counts as ${want} after ${t} s`); }
  const x = guitar(['C', 'C']), ear = new ChordCheck(SR); let early = null;                                  // still strumming C while G is asked for
  for (let e = 8192; e <= x.length; e += 1470) { if (e === 8192) ear.expect(soundsOf(chordOf('G')), soundsOf(chordOf('C'))); if (ear.hear(x.subarray(e - 8192, e), e / SR)) early = e / SR; }
  assert.equal(early, null); const quiet = new ChordCheck(SR); quiet.expect([0, 4, 7]); for (let i = 0; i < 30; i++) assert.equal(quiet.hear(new Float32Array(8192), i / 30), false);
});

test('a voice is found next to a guitar that is just as loud', () => {
  const tune = [55, 59, 62, 60, 59, 57, 55], x = guitar(['G', 'G', 'C', 'G', 'D', 'G', 'G'], { loud: 0.24 }), targets = tune.map((midi, i) => ({ t: i + 0.2, dur: 0.95, midi }));
  const sung = off => { const y = Float32Array.from(x); let ph = 0; for (let i = 0; i < y.length; i++) { const t = i / SR, k = Math.floor(t - 0.24); if (k < 0 || k >= tune.length || t - 0.24 - k > 0.9) continue; ph += 2 * Math.PI * 440 * 2 ** ((tune[k] + off(k) + 0.18 * Math.sin(2 * Math.PI * 5.4 * t) - 69) / 12) / SR; for (let h = 1; h <= 9; h++) y[i] += 0.1 / h ** 0.8 * Math.sin(h * ph + h); } return y; };
  const score = (y, near) => { const v = new VoiceTracker(SR), s = new SingScorer(targets); for (let e = v.need; e <= y.length; e += 735) { const t = e / SR; s.push(v.push(y.subarray(e - v.need, e), t, near ? s.wanted(t) : null)); } return s.result().score; };
  const power = y => Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length), only = sung(() => 0).map((v, i) => v - x[i]); assert.ok(power(x) > 0.7 * power(only), `guitar ${power(x)}, voice ${power(only)}`);
  const right = sung(() => 0), wrong = sung(k => (k % 2 ? 1.2 : -1.2)), [a, b, c] = [score(right, true), score(wrong, true), score(right, false)];
  assert.ok(a >= 85, `sung right: ${a}`); assert.ok(b <= 45, `sung wrong: ${b}`); assert.ok(a > c, `looking near the note helps: ${a}, without ${c}`);
});
