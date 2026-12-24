import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LIBRARY } from '../js/data/library.js';
import { SONGS, TABS } from '../js/data/songs.js';
import { THEMES } from '../js/data/themes.js';
import { parseNotes, layLyrics, fromLibrary } from '../js/core/song.js';
import { notateStaff } from '../js/core/notation.js';
import { chordPcs, mod } from '../js/core/theory.js';

const DIR = new URL('../songs/', import.meta.url), OWN = Object.keys(LIBRARY.reduce((o, d) => ({ ...o, [d.group]: 1 }), {}));
const loaded = SONGS.map(s => ({ ...s, ...JSON.parse(readFileSync(new URL(s.id + '.json', DIR), 'utf8')) }));

test('the list and the files in songs/ agree', () => {
  assert.deepEqual(readdirSync(DIR).sort(), [...SONGS, ...TABS].map(s => s.id + '.json').sort());
  const ids = [...LIBRARY, ...SONGS, ...TABS].map(s => s.id), titles = [...LIBRARY, ...SONGS].map(s => s.title);
  assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(titles).size, titles.length);
  for (const [i, s] of SONGS.entries()) {
    const d = loaded[i], [key] = [].concat(d.key);
    assert.ok(/^[a-z0-9-]+$/.test(s.id) && s.title && s.composer && OWN.includes(s.group) && s.level >= 1 && s.level <= 9, s.id);
    assert.ok(!SONGS[i].rh && key.sf === s.sf && !!key.minor === !!s.minor && !!d.lyrics === !!s.sing, `${s.id}: the list says something else than the file`);
    if (s.tune) assert.ok(parseNotes(s.tune).notes.length >= 10 && !THEMES.some(t => t[0].includes(s.title)), s.id);
  }
});

for (const d of [...LIBRARY, ...loaded]) {
  test(`${d.id}: every bar adds up`, () => {
    const full = d.time[0] * 4 / d.time[1], voices = [d.rh, d.lh].flat().map(v => parseNotes(v).bars), pickup = voices[0][0] < full - 1e-6 ? voices[0][0] : 0;
    for (const bars of voices) {
      assert.deepEqual(bars.map(b => b.toFixed(4)), voices[0].map(b => b.toFixed(4)), 'hands have different bars');
      bars.forEach((len, i) => {
        const ok = Math.abs(len - full) < 1e-6 || (i === 0 && pickup) || (i === bars.length - 1 && pickup && len <= full + 1e-6 && Math.abs(len - (full - pickup)) < 1e-6);
        assert.ok(ok, `bar ${i + (pickup ? 0 : 1)} has ${len} beats, expected ${full}`);
      });
    }
  });

  test(`${d.id}: printed values fill every bar`, () => {
    const s = fromLibrary(d);
    for (const p of s.parts) notateStaff(s, p.notes).forEach((b, i) => {
      let at = s.bars[i].beat;
      for (const e of b.elems) { assert.ok(Math.abs(e.beat - at) < 0.02, `${p.role} bar ${i}: gap at ${e.beat}`); at = e.beat + e.dur; }
      assert.ok(Math.abs(at - s.bars[i].beat - s.bars[i].len) < 0.02, `${p.role} bar ${i}: ends at ${at}`);
    });
  });

  if (d.chords) test(`${d.id}: chords fill the piece and fit the notes`, () => {
    const s = fromLibrary(d), last = s.chords[s.chords.length - 1];
    assert.ok(Math.abs(last.beat + last.dur - s.parts[0].barLens.reduce((a, b) => a + b, 0)) < 1e-6, `chords end at ${last.beat + last.dur}`);
    let inside = 0, total = 0;
    for (const p of s.parts) for (const n of p.notes) {
      for (const c of s.chords) {
        const o = Math.min(n.beat + n.dur, c.beat + c.dur) - Math.max(n.beat, c.beat);
        if (o > 0) { total += o; if (chordPcs(c).includes(mod(n.midi, 12)) || mod(n.midi, 12) === c.bass) inside += o; }
      }
    }
    assert.ok(inside / total > 0.72, `only ${(100 * inside / total).toFixed(0)}% of the notes belong to their chord`);
  });

  if (d.lyrics) test(`${d.id}: one syllable per note`, () => {
    const { notes } = parseNotes(d.rh);
    assert.equal(layLyrics(notes, d.lyrics), notes.length);
  });
}
