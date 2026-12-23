/* The band: turns a chord chart into bass, chords and drums. */

import { chordPcs, mod } from '../core/theory.js';
import { barAt, activeAt } from '../core/song.js';

const near = (pc, around) => { let m = around - mod(around - pc, 12); if (around - m > 6) m += 12; return m; };

/** Close chord voicing around a register, moving as little as possible from the last one. */
function voicing(chord, around, last) {
  const pcs = chordPcs(chord).slice(0, 4);
  let best = null;
  for (let base = around - 7; base <= around + 5; base++) {
    const set = pcs.map(p => base + mod(p - base, 12)).sort((a, b) => a - b), mid = set.reduce((a, b) => a + b, 0) / set.length;
    const cost = Math.abs(mid - (last ?? around)) + Math.abs(mid - around) * 0.4 + (set[set.length - 1] - set[0]) * 0.05;
    if (!best || cost < best.cost) best = { set, mid, cost };
  }
  return best;
}

/** Pick a style for songs that do not name one. */
export function styleFor(song, analysis) {
  if (song.style) return song.style;
  const b = song.bars[song.pickup ? 1 : 0], bpm = song.tempos[0].bpm;
  if (analysis?.patterns?.some(p => p.name === '12-bar blues')) return 'swing';
  if (b.den === 8) return 'lullaby';
  if (b.num === 3) return bpm > 76 ? 'waltz' : 'lullaby';
  if (analysis?.level > 6) return 'none';
  return bpm > 130 ? 'march' : bpm < 70 ? 'strings' : 'pop';
}

/** Accompaniment events for a whole song. */
export function arrange(song, chords, style) {
  const out = [], add = (inst, beat, dur, midi, vel) => out.push({ inst, beat, dur, midi, vel, bus: 'band' });
  if (style === 'none' || !chords?.length) return out;
  let lastMid = null;
  const at = beat => chords.find(c => c.beat <= beat + 1e-4 && c.beat + c.dur > beat + 1e-4);
  song.bars.forEach((bar, bi) => {
    const half = bar.len / 2, lastBar = bi === song.bars.length - 1, pickup = song.pickup && bi === 0;
    const full = bar.num * 4 / bar.den;
    const chord = (beat, dur, inst, vel, around = 60, spread = 0) => {
      const c = at(beat); if (!c) return;
      const v = voicing(c, around, lastMid); lastMid = v.mid;
      v.set.forEach((m, i) => add(inst, beat + i * spread, dur, m, vel));
    };
    const bass = (beat, dur, vel, fifth = false, inst = 'bass') => { const c = at(beat); if (c) add(inst, beat, dur, near(fifth ? c.root + 7 : c.bass, 38), vel); };
    const drum = (beat, key, vel) => { if (beat < bar.beat + bar.len - 1e-6) add('drums', beat, 0.3, key, vel); };
    if (pickup) return;
    const b = bar.beat;
    if (lastBar) {                                                     // a common ending: one ringing chord
      const c = at(b);
      if (c && style !== 'swing') { bass(b, bar.len, 74, false, style === 'strings' ? 'strings' : 'bass'); chord(b, bar.len, style === 'strings' || style === 'lullaby' ? 'strings' : 'guitar', 58, 60, 0.03); if (['pop', 'march', 'ragtime'].includes(style)) { drum(b, 36, 80); drum(b, 49, 56); } return; }
    }
    switch (style) {
      case 'waltz':
        bass(b, 0.9, 74);
        for (let i = 1; i < bar.num; i++) { chord(b + i, 0.5, 'guitar', 46, 62, 0.01); drum(b + i, 42, 38); }
        drum(b, 36, 52);
        break;
      case 'march':
        for (let i = 0; i < full; i++) {
          if (i % 2 === 0) { bass(b + i, 0.8, 74, i % 4 === 2 && at(b + i) === at(b)); drum(b + i, 36, 72); } else { chord(b + i, 0.4, 'guitar', 48, 62, 0.01); drum(b + i, 38, 46); }
          drum(b + i, 42, 30); drum(b + i + 0.5, 42, 22);
        }
        break;
      case 'folk':
        for (let i = 0; i < full; i++) {
          if (i % 2 === 0) bass(b + i, 1.6, 68, i % 4 === 2 && at(b + i) === at(b));
          chord(b + i, 0.9, 'guitar', i % 2 ? 44 : 34, 62, 0.02);
          drum(b + i, 70, 34); drum(b + i + 0.5, 70, 24);
        }
        break;
      case 'ragtime':
        for (let i = 0; i < full; i++) { if (i % 2 === 0) bass(b + i, 0.8, 74, i % 4 === 2); drum(b + i, i % 2 ? 38 : 36, i % 2 ? 36 : 58); drum(b + i + 0.5, 42, 22); }
        break;
      case 'swing': {
        const c = at(b), root = near(c?.root ?? 0, 40), pcs = c ? chordPcs(c) : [0], walk = [root, root + mod(pcs[1] - pcs[0], 12), root + mod((pcs[2] ?? pcs[0]) - pcs[0], 12), root + 9];
        for (let i = 0; i < full; i++) {
          if (c) add('bass', b + i, 0.92, walk[i % 4], 76);
          drum(b + i, 51, i % 2 ? 58 : 48);
          if (i % 2) { drum(b + i + 2 / 3, 51, 36); drum(b + i, 44, 50); chord(b + i, 0.3, 'guitar', 46, 60, 0.008); }
        }
        break;
      }
      case 'lullaby': {
        const c = at(b);
        chord(b, bar.len, 'strings', 44, 60);
        bass(b, bar.len, 56);
        if (c) { const v = voicing(c, 72, 72).set, n = Math.round(bar.len / 0.5); for (let i = 0; i < n; i++) { const now = at(b + i * 0.5); if (now) { const w = now === c ? v : voicing(now, 72, 72).set; add('mallet', b + i * 0.5, 1, w[[0, 1, 2, 1][i % 4] % w.length], i % 3 ? 26 : 34); } } }
        break;
      }
      case 'strings':
        for (let i = 0; i < full; i++) { const c = at(b + i); if (c && Math.abs(c.beat - b - i) < 1e-4) { const len = Math.min(c.dur, bar.beat + bar.len - b - i) * 0.98; chord(b + i, len, 'strings', 50, 60); add('strings', b + i, len, near(c.bass, 40), 62); } else if (c && i === 0) chord(b, Math.min(bar.len, c.beat + c.dur - b), 'strings', 46, 60); }
        break;
      default:                                                          // pop
        for (let i = 0; i < full; i++) {
          const fresh = i === 0 || at(b + i) !== at(b + i - 1);
          if (fresh || i === half) bass(b + i, 1.4, 76);
          if (i % 2 === 0) { drum(b + i, 36, i ? 66 : 78); if (i === 2) drum(b + 2.5, 36, 48); } else drum(b + i, 38, 62);
          drum(b + i, 42, 34); drum(b + i + 0.5, 42, 24);
          chord(b + i, 0.8, 'guitar', i % 2 ? 40 : 48, 62, 0.012);
          if (i % 2 === 0) chord(b + i + 0.5, 0.4, 'guitar', 32, 62, 0.008);
        }
        if (at(b)) chord(b, Math.min(bar.len, at(b).beat + at(b).dur - b), 'strings', 36, 64);
        if (bi && bi % 8 === (song.pickup ? 1 : 0)) drum(b, 49, 46);
    }
  });
  return out.sort((x, y) => x.beat - y.beat);
}

/** A round: the melody again, some bars later and in another register. */
export function canonVoice(song) {
  if (!song.canon) return [];
  const { delay, shift } = song.canon;
  return song.parts[0].notes.filter(n => n.beat + delay + n.dur <= song.end + 1e-6).map(n => ({ inst: 'flute', beat: n.beat + delay, dur: n.dur, midi: n.midi + shift, vel: 58, bus: 'band' }));
}

/** Metronome ticks for every beat of the song. */
export function clickTrack(song) {
  const out = [];
  for (const b of song.bars) {
    const unit = b.den === 8 && b.num % 3 === 0 ? 1.5 : b.den === 8 ? 0.5 : 4 / b.den, off = song.pickup && b.index === 0 ? activeAt(song.times, 0).num * 4 / b.den - b.len : 0;
    for (let o = 0; o < b.len - 1e-6; o += unit) out.push({ beat: b.beat + o, strong: o === 0 && !off });
  }
  return out;
}
/** Ticks to count in (`beats`), their length in quarter notes and how many make a bar. */
export function countIn(song, beat) {
  const b = song.bars[barAt(song, beat)], unit = b.den === 8 && b.num % 3 === 0 ? 1.5 : b.den === 8 ? 0.5 : 4 / b.den, full = b.num * 4 / b.den;
  const n = Math.round(full / unit), lead = b.len < full - 1e-6 ? Math.round((full - b.len) / unit) : 0;
  return { unit, per: n, beats: n < 3 ? n * 2 + (lead % n) : n + lead };
}
