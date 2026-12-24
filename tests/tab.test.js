// Single notes on the guitar: pieces in tabs, and the tune of every song on the neck. Run with: node --test tests/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layOut, together, tuneOf, fromTabs, tabLevel, slot, lookAt } from '../js/core/pluck.js';
import { chordOf } from '../js/core/tab.js';
import { TUNING, hold, part } from '../js/core/guitar.js';
import { fromLibrary, skyline, beatToSec } from '../js/core/song.js';
import { analyse } from '../js/core/analysis.js';
import { ladderFor, recordPlay, comment } from '../js/core/coach.js';
import { WaitSession } from '../js/core/practice.js';
import { Store } from '../js/core/store.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { SONGS, TABS, GUITAR } from '../js/data/songs.js';

const file = id => JSON.parse(fs.readFileSync(new URL(`../songs/${id}.json`, import.meta.url)));
const pieces = TABS.map(t => fromTabs({ ...t, ...file(t.id) }));
const songs = [...LIBRARY.map(d => getPiece(d.id)), ...SONGS.map(d => fromLibrary({ ...d, ...file(d.id) }))].filter(s => s.id in GUITAR);
const tunes = songs.map(s => { const tune = skyline((s.parts.find(p => p.role === 'rh') || s.parts[0]).notes); return [s, tune, tuneOf(s, tune, part(s, analyse(s).chords, tune))]; });

/** What a hand has to be able to do, at every moment of a piece. */
function playable(song, most = 15) {
  const { notes } = song.parts[0];
  for (const n of notes) {
    assert.ok(n.string >= 0 && n.string < 6 && n.fret >= 0 && n.fret <= most, `${song.title}: fret ${n.fret} on string ${n.string}`);
    assert.equal(song.tuning[n.string] + song.capo + n.fret, n.midi, `${song.title}: the wrong note at ${n.beat}`);
    assert.equal(n.fret > 0, n.finger > 0, `${song.title}: fret ${n.fret} with finger ${n.finger}`); assert.ok(n.finger <= 4);
  }
  for (const { beat, notes: now } of together(notes)) {
    assert.equal(new Set(now.map(n => n.string)).size, now.length, `${song.title}: one string twice at ${beat}`);
    for (const a of now) for (const b of now) if (a.finger && a.finger === b.finger) assert.equal(a.fret, b.fret, `${song.title}: finger ${a.finger} on two frets at ${beat}`);
    const down = now.filter(n => n.fret).map(n => n.fret); if (down.length) assert.ok(Math.max(...down) - Math.min(...down) < 5, `${song.title}: too wide at ${beat}`);
  }
}

test('every guitar piece can be played by two hands', () => {
  assert.ok(TABS.length >= 45);
  for (const s of pieces) {
    playable(s); assert.ok(s.tab && s.parts.length === 1 && s.end > 8 && beatToSec(s, s.end) < 120, s.title);
    assert.equal(file(s.id).tab.length, s.parts[0].notes.length, `${s.title}: one digit for each note`);
  }
  for (const t of TABS) assert.ok(t.group === 'tabs' && t.id.startsWith('tab-') && t.composer && t.level >= 1 && t.level <= 9 && t.level === tabLevel(fromTabs({ ...t, ...file(t.id) })), t.id);
  assert.deepEqual(TABS.map(t => t.level), TABS.map(t => t.level).sort((a, b) => a - b)); assert.ok(TABS[0].level === 1 && TABS.at(-1).level > 6);
});

test('typesetters who want to be named are named', () => {
  const by = TABS.filter(t => t.by); assert.ok(by.length > 15); for (const t of by) assert.equal(fromTabs({ ...t, ...file(t.id) }).by, t.by);
  const tool = fs.readFileSync(new URL('../tools/build_songs.mjs', import.meta.url), 'utf8');
  for (const [, name, rest] of tool.matchAll(/^ {2}\['((?:guitar-skole|giuliani)[^']*)'(.*)$/gm)) assert.match(rest, /by: (BOMMEL|RHEN)/, name);
});

test('the tune of every song lies near the nut', () => {
  for (const [song, tune, tab] of tunes) {
    playable(tab); const { notes } = tab.parts[0];
    assert.equal(notes.length, tune.length, `${song.title}: notes are missing`); assert.equal(tab.id, slot(song.id)); assert.notEqual(tab.id, song.id);
    const by = tune[0].midi - notes[0].midi; notes.forEach((n, i) => { assert.equal(tune[i].midi - n.midi, by, song.title); assert.equal(n.syl, tune[i].syl); });
    if (Math.max(...tune.map(n => n.midi)) - Math.min(...tune.map(n => n.midi)) <= 24) assert.ok(Math.max(...notes.map(n => n.fret)) <= 5, `${song.title} climbs to fret ${Math.max(...notes.map(n => n.fret))}`);
    assert.ok(song.parts.every(p => p.notes.every(n => n.string === undefined)), 'the song itself stays as it was');
  }
});

test('a tune fits the chords it is shown with', () => {
  // With a capo the names are those of the shapes, and what sounds is higher.
  for (const [song, tune, plain] of tunes.slice(0, 30)) for (const capo of [0, 3]) {
    const p = part(song, analyse(song).chords, tune, { capo }), tab = tuneOf(song, tune, p), by = tab.parts[0].notes[0].midi - tune[0].midi;
    playable(tab); assert.equal(tab.capo, capo); assert.deepEqual(tab.chords.map(c => c.name), p.shapes.map(c => c.name)); assert.equal(tab.parts[0].notes[0].fret + tab.tuning[tab.parts[0].notes[0].string], tab.parts[0].notes[0].midi - capo);
    for (const [i, c] of tab.chords.entries()) { assert.equal((chordOf(c.name).root + capo) % 12, c.root, c.name); assert.equal(((p.chords[i].root + by - c.root) % 12 + 12) % 12, 0, `${song.title}: tune and chords are in different keys`); }
    assert.equal(plain.chords.length, tab.chords.length);
  }
});

test('chords plucked string by string get the fingers of the chord book', () => {
  for (const name of 'C D E F A B Cm Dm Fm Gm Am C7 D7 E7 F7 G7 Am7 Dm7 Cmaj7 Fmaj7 Asus4 Bb Eb Ab C#m'.split(' ')) {
    const { frets, fingers } = hold(chordOf(name)), on = [0, 1, 2, 3, 4, 5].filter(s => frets[s] !== null), notes = on.map((s, i) => ({ beat: i / 2, dur: 4 - i / 2, midi: TUNING[s] + frets[s], string: s, fixed: true }));
    assert.deepEqual(layOut(notes), []); assert.deepEqual(notes.map(n => n.finger), on.map(s => fingers[s]), name);
  }
});

test('the part of the neck on the screen goes with the hand', () => {
  assert.deepEqual([lookAt([{ fret: 0 }], 5, 7), lookAt([{ fret: 3 }], 5, 7), lookAt([{ fret: 9 }, { fret: 11 }, { fret: 2 }], 5, 1), lookAt([{ fret: 8 }, { fret: 10 }], 5, 7), lookAt([{ fret: 12 }], 12, 1)], [7, 1, 9, 7, 1]);
  let steps = 0, moves = 0;
  for (const s of pieces) {
    let from = 1; const list = together(s.parts[0].notes);
    list.forEach((now, i) => {
      const next = list.slice(i).filter(x => x.beat < now.beat + 4).flatMap(x => x.notes), was = from; from = lookAt(next, 5, from); steps++; if (from !== was) moves++;
      for (const n of now.notes) if (n.fret) assert.ok(n.fret >= from && n.fret < from + 5, `${s.title} at ${now.beat}: fret ${n.fret} is not on the screen, which begins at ${from}`);
    });
  }
  assert.ok(moves < steps * 0.12, `${moves} moves in ${steps} steps`);
});

/* --- practice ------------------------------------------------------------------------------------------- */

test('a tab climbs its own ladder', () => {
  const { state } = new Store({ getItem: () => null, setItem: () => {} }), [, , tab] = tunes[0], steps = ladderFor(tab); assert.deepEqual(steps.map(s => s.id), ['listen', 'notes', 'time', 'band']);
  const run = (stage, score) => recordPlay(state, { id: tab.id, title: tab.title, kind: 'tab', stage, steps, hands: 'both', two: false, mode: steps.find(s => s.id === stage).mode, score, notes: 40, clean: false, seconds: 40, bars: [], whole: true });
  run('listen', 0); assert.equal(state.pieces[tab.id].stage, 1); run('notes', 60); assert.equal(state.pieces[tab.id].stage, 1); run('notes', null); assert.equal(state.pieces[tab.id].stage, 2, 'nobody listens, so nobody judges');
  assert.deepEqual([state.pieces[tab.id].kind, state.pieces[tab.id].steps, state.pieces[tunes[0][0].id]], ['tab', 4, undefined]); assert.equal(state.badges.hands, undefined, 'the badge for two hands belongs to the piano');
  assert.doesNotMatch(comment({ score: 30, previous: null, passed: false, whole: true, mode: 'wait', clean: false, worst: null, timing: null, tab: true }), /hand/);
});

test('waiting goes through a piece string by string', () => {
  const s = pieces.find(p => p.id === 'tab-waltz-in-c'), run = new WaitSession(s.parts[0].notes, { from: 0, to: s.end }); let t = 0, guard = 0;
  while (run.step && guard++ < 999) for (const n of run.pending()) run.input(n.midi, t += 0.2);
  assert.ok(run.done); assert.equal(run.result(() => 1).score, 100);
});
