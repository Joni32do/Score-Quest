import test from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { parseNotes, layLyrics } from '../js/core/song.js';
import { chordPcs, mod } from '../js/core/theory.js';

for (const d of LIBRARY) {
  test(`${d.id}: every bar adds up`, () => {
    const full = d.time[0] * 4 / d.time[1];
    for (const hand of ['rh', 'lh']) {
      const { bars } = parseNotes(d[hand]);
      const pickup = bars[0] < full - 1e-6 ? bars[0] : 0;
      bars.forEach((len, i) => {
        const ok = Math.abs(len - full) < 1e-6 || (i === 0 && pickup) || (i === bars.length - 1 && pickup && len <= full + 1e-6 && Math.abs(len - (full - pickup)) < 1e-6);
        assert.ok(ok, `${hand} bar ${i + (pickup ? 0 : 1)} has ${len} beats, expected ${full}`);
      });
    }
    const r = parseNotes(d.rh), l = parseNotes(d.lh);
    assert.deepEqual(r.bars, l.bars, 'hands have different bars');
  });

  test(`${d.id}: chords fill the piece and fit the notes`, () => {
    const s = getPiece(d.id), last = s.chords[s.chords.length - 1];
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
