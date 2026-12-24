// Tabs that people paste: six lines with numbers become notes. Run with: node --test tests/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { together, tuneOf, fromTabs } from '../js/core/pluck.js';
import { readStrings, songFromTab } from '../js/core/tab.js';
import { TUNING, part } from '../js/core/guitar.js';
import { fromLibrary, skyline } from '../js/core/song.js';
import { analyse } from '../js/core/analysis.js';
import { ladderFor } from '../js/core/coach.js';
import { SONGS, TABS, GUITAR } from '../js/data/songs.js';

const file = id => JSON.parse(fs.readFileSync(new URL(`../songs/${id}.json`, import.meta.url)));
/** All guitar pieces, and the tune of every fourth song. */
const all = [...TABS.map(t => fromTabs({ ...t, ...file(t.id) })), ...SONGS.filter((s, i) => s.id in GUITAR && i % 4 === 0).map(d => { const s = fromLibrary({ ...d, ...file(d.id) }), tune = skyline(s.parts[0].notes); return tuneOf(s, tune, part(s, analyse(s).chords, tune)); })];

/** A piece as text: `w` signs for each of `slots` steps per beat, `pad` signs before the first; with `grow` two digits push the rest on. */
function write(song, { slots = 2, w = 2, pad = 1, grow = false, names = 'eBGDAE', per = 4, tail = '' }) {
  const steps = together(song.parts[0].notes.filter(n => !n.small)), out = [];
  for (let b = 0; b < song.bars.length; b += per) {
    const rows = [...names].map(c => c + '|');
    for (const bar of song.bars.slice(b, b + per)) {
      const width = pad + Math.round(bar.len * slots) * w, grid = rows.map(() => Array(width + 40).fill('-')); let more = 0;
      for (const s of steps.filter(s => s.beat > bar.beat - 1e-6 && s.beat < bar.beat + bar.len - 1e-6)) {
        const t = (s.beat - bar.beat) * slots, col = pad + Math.round(t) * w + more; if (Math.abs(t - Math.round(t)) > 0.02) return null;
        for (const n of s.notes) { if (/\d/.test(grid[5 - n.string][col - 1])) return null; [...String(n.fret)].forEach((c, i) => { grid[5 - n.string][col + i] = c; }); }
        if (grow && s.notes.some(n => n.fret > 9)) more++;
      }
      rows.forEach((_, i) => { rows[i] += grid[i].slice(0, width + more).join('') + '|'; });
    }
    out.push(rows.map((r, i) => r + (i === 2 ? tail : '')).join('\n'));
  }
  return out.join('\n\n');
}
const same = (lead, song, scale = 1) => { assert.deepEqual(lead.parts[0].notes.map(n => [n.string, n.fret, +n.beat.toFixed(2)]), song.parts[0].notes.filter(n => !n.small && !n.tie).map(n => [n.string, n.fret, +(n.beat * scale).toFixed(2)]), song.title); };

test('pieces survive being written down as text and read again', () => {
  const some = all.filter(s => s.parts[0].notes[0].beat < s.bars[0].len);      // empty bars at the start are left out
  for (const style of [{}, { grow: true }, { slots: 4, w: 2 }, { slots: 4, w: 1 }, { w: 4, per: 2 }, { w: 3, pad: 0 }, { slots: 4, w: 2, pad: 2 }, { slots: 1, w: 4 }, { names: 'EBGDAE', tail: '  x2' }]) {
    let n = 0;
    for (const s of some) {
      const text = write(s, style); if (!text) continue;
      const { lead } = songFromTab(`A song\n${s.times[0].num}/${s.times[0].den}\n${text}`); n++;
      same(lead, s); assert.ok(!lead.loose); assert.equal(lead.capo, 0); const last = s.bars.findLast(b => s.parts[0].notes.some(n => !n.tie && !n.small && n.beat >= b.beat - 1e-6 && n.beat < b.beat + b.len - 1e-6));      // a bar with nothing but a long note from before looks empty
      assert.equal(lead.end, last.beat + last.len, s.title);
    }
    assert.ok(n >= 5, JSON.stringify(style));
  }
});

test('the metre is found without being told, up to a factor', () => {
  let right = 0, n = 0;
  for (const s of all) { const text = write(s, {}); if (!text) continue; const { lead } = songFromTab(text), k = lead.bars.at(-1).len / s.bars.at(-1).len; n++; try { same(lead, s, k); right++; } catch { /* counted below */ } }
  assert.ok(n > 30 && right / n > 0.97, `${right} of ${n}`);
});

const six = (...rows) => rows.map((r, i) => 'eBGDAE'[i] + '|' + r).join('\n');
test('signs in a tab are read as they are meant', () => {
  const lead = text => songFromTab(text).lead, at = l => together(l.parts[0].notes).map(x => [x.beat, ...x.notes.map(n => 'EADGBe'[n.string] + n.fret)].join(' '));
  // "10" above "9", wherever that stands; a bend and its return; hammer-ons; muted strings.
  assert.deepEqual(readStrings(['e|-10--|', 'B|--9--|', 'G|-9---|', 'D|-----|', 'A|-----|', 'E|-----|']).moments.map(m => m.frets), [[null, null, null, 9, 9, 10]]);
  assert.deepEqual(at(lead(six('-----------------|', '-----------------|', '-7b9---7b9r7-5h7-|'.slice(0, 17) + '|', '-----------------|', '-x---x-----------|', '-----------------|'))).map(x => x.split(' ')[1]), ['G7', 'G7', 'G5', 'G7']);
  // Titles, capo, speed and metre stand around the lines.
  const l = songFromTab(`Waltz - Me\nCapo 2, tempo: 120\n3/4\n${six('-----0---0---|', '-------------|', '-------------|', '-------------|', '-3-----------|', '-------------|')}`);
  assert.deepEqual([l.title, l.composer], ['Waltz', 'Me']); assert.deepEqual([l.lead.capo, l.lead.tempos[0].bpm, l.lead.times[0].num, l.lead.times[0].den], [2, 120, 3, 4]); assert.deepEqual(at(l.lead), ['0 A3', '1 e0', '2 e0']); assert.deepEqual(l.lead.parts[0].notes.map(n => n.midi), [50, 66, 66]);
  // Other tunings: by the names of the strings, by a line, and in words.
  const low = ['-0-3-|', '-----|', '-----|', '-----|', '-----|', '-0-3-|'], names = (n, head = '') => songFromTab(head + low.map((r, i) => n[i] + '|' + r).join('\n')).lead.tuning;
  assert.deepEqual(names(['e', 'B', 'G', 'D', 'A', 'E']), TUNING); assert.deepEqual(names(['e', 'B', 'G', 'D', 'A', 'D']), [38, 45, 50, 55, 59, 64]); assert.deepEqual(names(['Eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb']), TUNING.map(m => m - 1));
  assert.deepEqual(names(['e', 'H', 'G', 'D', 'A', 'E']), TUNING); assert.deepEqual(names(['e', 'B', 'G', 'D', 'A', 'E'], 'Tuning: DADGAD\n'), [38, 45, 50, 55, 57, 62]); assert.deepEqual(names(['e', 'B', 'G', 'D', 'A', 'E'], 'Drop D\n'), [38, 45, 50, 55, 59, 64]);
  // The low string on top, no names at all, and numbers right behind the bar line.
  assert.deepEqual(at(lead(['E|3-------|', 'A|--2-----|', 'D|----0---|', 'G|------0-|', 'B|--------|', 'e|--------|'].join('\n'))), ['0 E3', '1 A2', '2 D0', '3 G0']);
  assert.deepEqual(at(lead(['|0-1-3-1-|', '|--------|', '|--------|', '|--------|', '|--------|', '|--------|'].join('\n'))), ['0 e0', '1 e1', '2 e3', '3 e1']);
  assert.deepEqual(at(lead(['--0-------', '------1---', '----------', '----------', '--3-------', '----------'].join('\n'))).map(x => x.slice(x.indexOf(' ') + 1)), ['A3 e0', 'B1']);
});

test('chords above the lines and in the words are still chords', () => {
  const s = songFromTab(`My song\n\n   Am        C\n${six('-----0-----0-|', '---1-----1---|', '-2-----0-----|', '-------------|', '-0-----3-----|', '-------------|')}\n\n[G]Words to [D7]sing`);
  assert.deepEqual(s.chords.map(c => c.label), ['Am', 'C', 'G', 'D7']); assert.equal(s.lead.parts[0].notes.length, 8); assert.equal(s.lines.filter(l => l.strings).length, 1);
  assert.deepEqual(songFromTab('E -- A -- B7 -- E').chords.map(c => c.label), ['E', 'A', 'B7', 'E']);
  for (const text of ['G C D\nJust words', 'four lines\nG|--0--2--|\nD|--------|\nA|--------|\nE|--------|', six('------|', '------|', '------|', '------|', '------|', '------|')]) assert.equal(songFromTab(text).lead, null);
});

test('a tab without bar lines or with crooked ones is not judged by its rhythm', () => {
  const run = '-0--1---3-0--1---3--0---1---3----0-1---3--0---1--3-0---1---3---0--1----3---0--1---3-0-', dashes = '-'.repeat(run.length), { lead } = songFromTab([run, dashes, dashes, dashes, dashes, dashes].map((r, i) => 'eBGDAE'[i] + ' ' + r).map(r => r.slice(2)).join('\n'));
  assert.equal(lead.loose, true); assert.deepEqual(ladderFor(lead).map(s => s.id), ['listen', 'notes']);
  const beats = lead.parts[0].notes.map(n => n.beat); assert.ok(beats.every((b, i) => !i || b > beats[i - 1])); assert.equal(lead.end % 4, 0);
});

test('any text can be pasted', () => {
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n, signs = '--------0123456789|||hpb/\\~x()<>*: eBGDAEm#';
  for (let i = 0; i < 400; i++) {
    const rows = Array.from({ length: 4 + rnd(10) }, (_, k) => (rnd(3) ? 'eBGDAE'[k % 6] + '|' : '') + Array.from({ length: rnd(70) }, () => signs[rnd(signs.length)]).join('') + (rnd(2) ? '|' : ''));
    const s = songFromTab(rows.join('\n')); if (!s.lead) continue;
    const { notes } = s.lead.parts[0]; assert.ok(s.lead.end > 0 && Number.isFinite(s.lead.end)); assert.ok(notes.every(n => n.dur > 0 && Number.isFinite(n.beat) && n.beat >= 0 && n.string >= 0 && n.fret >= 0 && n.fret < 25 && (!n.fret || n.finger > 0)), rows.join('\n'));
  }
});
