/* From beats to notation: which note values, rests, ties, beams and stems a staff needs. */

import { mod, keyAlterations } from './theory.js';
import { keyAt, spelled } from './song.js';

const EPS = 0.02;
const VALUES = [[4, 4, 0], [3, 2, 1], [2, 2, 0], [1.5, 1, 1], [1, 1, 0], [0.75, 0.5, 1], [0.5, 0.5, 0], [0.375, 0.25, 1], [0.25, 0.25, 0], [0.125, 0.125, 0]];   // [beats, base, dots]
const close = (a, b) => Math.abs(a - b) < EPS;
const onGrid = (x, g) => Math.abs(x / g - Math.round(x / g)) < EPS / g;

/** Snap a beat inside its beat window to sixteenths, triplets or finer, whichever fits the notes best. */
export function quantiser(notes) {
  const wins = new Map();
  for (const n of notes) { const w = Math.floor(n.beat + 0.06); if (!wins.has(w)) wins.set(w, []); wins.get(w).push(n.beat - w); }
  const grid = new Map();
  for (const [w, list] of wins) {
    let best = 0.25, cost = Infinity;
    for (const [g, extra] of [[0.5, 0], [0.25, 0.012], [1 / 3, 0.02], [1 / 6, 0.05], [0.125, 0.05]]) {
      const c = list.reduce((a, x) => a + Math.abs(x - Math.round(x / g) * g), 0) / list.length + extra + (new Set(list.map(x => Math.round(x / g))).size < new Set(list.map(x => Math.round(x / 0.09))).size ? 0.05 : 0);
      if (c < cost - 1e-9) { cost = c; best = g; }
    }
    grid.set(w, best);
  }
  const snap = beat => { const w = Math.floor(beat + 0.06), g = grid.get(w) || 0.25; return w + Math.round((beat - w) / g) * g; };
  snap.unit = beat => Math.max(1 / 6, grid.get(Math.floor(beat + 0.06)) || 0.25);
  return snap;
}

/** Split a length into printable values, starting at `pos` inside a bar. `unit` is the felt beat. */
export function pieces(pos, len, unit, barLen, rest = false) {
  const out = [];
  let guard = 0;
  while (len > EPS && guard++ < 40) {
    let v = null;
    const inBeat = mod(pos + 1e-6, 1) - 1e-6;
    if (!onGrid(pos, 0.125) || !onGrid(len, 0.125)) {
      // Triplets: stay inside the beat.
      const room = Math.min(len, onGrid(pos, 1) ? (len > 1 - EPS ? 1 : len) : 1 - inBeat);
      if (onGrid(pos, 1) && len >= 1 - EPS) v = [1, 1, 0, 0];
      else if (room > 2 / 3 - EPS) v = [2 / 3, 1, 0, 3];
      else if (room > 1 / 3 - EPS) v = [1 / 3, 0.5, 0, 3];
      else if (room > 1 / 6 - EPS) v = [1 / 6, 0.25, 0, 3];
      else break;
    } else {
      for (const [beats, base, dots] of VALUES) {
        if (beats > len + EPS) continue;
        if (unit === 1.5) {                                   // compound time: stay inside the dotted beat unless on it
          const p = mod(pos + 1e-6, 1.5) - 1e-6;
          if (p < EPS ? !(beats <= 1.5 || close(beats, 3)) || (close(beats, 0.75) && len > 1 - EPS && rest) : beats > 1.5 - p + EPS) continue;
        } else if (inBeat > EPS) {                            // off the beat: reach it first, except for simple syncopation
          if (beats > 1 - inBeat + EPS && !(close(inBeat, 0.5) && close(beats, 1) && close(len, 1) && !rest)) continue;
          if (close(inBeat, 0.25) && beats > 0.5 && !close(beats, 0.75)) continue;
        } else if (rest) {
          if (dots || (beats >= 2 && !onGrid(pos, 2)) || (beats > 1 && barLen === 3)) continue;
        } else if (beats === 3 && barLen === 4 && !(close(pos, 0) || close(pos, 1))) continue;
        v = [beats, base, dots, 0];
        break;
      }
    }
    if (!v) break;
    out.push({ dur: v[0], base: v[1], dots: v[2], tup: v[3] });
    pos += v[0]; len -= v[0];
  }
  return out;
}

export const CLEFS = {
  treble: { top: 38, mid: 34, glyph: '\u{1D11E}' },
  bass: { top: 26, mid: 22, glyph: '\u{1D122}' },
  guitar: { top: 31, mid: 27, glyph: '\u{1D11E}', low: true },                       // looks like the treble clef and sounds an octave lower
};

/**
 * Notate one staff. Returns one entry per bar: { elems, groups } with
 * elem = { beat, dur, base, dots, tup, rest, notes: [{ src, p, dia, acc, tieIn, tieOut }], small: [{ src, p, dia, acc }] }.
 */
export function notateStaff(song, notes) {
  const free = song.source === 'midi', q = free ? quantiser(notes) : x => x, bars = song.bars;
  // Chords: notes with the same (snapped) start.
  const at = new Map();
  for (const n of notes) { const b = q(n.beat), k = Math.round(b * 192); if (!at.has(k)) at.set(k, { beat: b, notes: [] }); const c = at.get(k); if (!c.notes.some(x => x.midi === n.midi)) c.notes.push(n); }
  const all = [...at.values()].sort((a, b) => a.beat - b.beat), spelling = new Map(), flat = all.flatMap(c => c.notes);
  flat.forEach((n, i) => spelling.set(n, spelled(n, keyAt(song, n.beat), flat[i + 1])));
  // Grace notes take no time. They stand before the chord they lead to.
  const chords = [];
  let small = [];
  for (const c of all) if (c.notes[0].small) small.push(...c.notes); else { chords.push(c); c.small = small; small = []; }
  chords.forEach((c, i) => {
    const next = chords[i + 1]?.beat ?? Infinity, held = Math.max(...c.notes.map(n => n.beat + n.dur));
    let end = Math.min(next, held);
    if (free) {
      const gap = next - held, ioi = next - c.beat;
      if (gap > 0 && (gap < 0.3 || gap < ioi * 0.35)) end = next;                     // detached notes still fill their beat
      else if (end !== next) end = Math.min(next, Math.max(c.beat + q.unit(c.beat), q(end)));
      if (end === Infinity) end = Math.max(c.beat + q.unit(c.beat), q(held));
    }
    c.end = end;
  });

  const out = bars.map(() => ({ elems: [], groups: [] }));
  bars.forEach((bar, bi) => {
    const { elems } = out[bi], stop = bar.beat + bar.len, full = bar.num * 4 / bar.den;
    const unit = bar.den === 8 && bar.num % 3 === 0 ? 1.5 : 1, shift = full - bar.len > EPS && bi === 0 ? full - bar.len : 0;
    const addRest = (from, to) => {
      if (to - from < 0.1) return;
      if (close(from, bar.beat) && close(to, stop) && !shift && !(bar.len < full - EPS)) { elems.push({ beat: from, dur: bar.len, base: 4, dots: 0, tup: 0, rest: true, whole: true, notes: [] }); return; }
      let b = from;
      for (const p of pieces(from - bar.beat + shift, to - from, unit, full, true)) { elems.push({ beat: b, ...p, rest: true, notes: [] }); b += p.dur; }
    };
    let pos = bar.beat;
    for (const c of chords) {
      if (c.end <= bar.beat + EPS) continue;
      if (c.beat >= stop - EPS) break;
      const from = Math.max(c.beat, bar.beat), to = Math.min(c.end, stop);
      if (from > pos + EPS) addRest(pos, from);
      let b = from;
      const parts = pieces(from - bar.beat + shift, to - from, unit, full);
      parts.forEach((p, k) => {
        const first = k === 0 && c.beat >= bar.beat - EPS, last = k === parts.length - 1 && c.end <= stop + EPS;
        elems.push({ beat: b, ...p, rest: false, notes: c.notes.map(n => { const s = spelling.get(n); return { src: n, p: s, dia: s.dia, tieIn: !first, tieOut: !last }; }).sort((x, y) => x.dia - y.dia || x.p.alter - y.p.alter), small: first ? c.small.map(n => ({ src: n, p: spelling.get(n), dia: spelling.get(n).dia })) : [] });
        b += p.dur;
      });
      pos = Math.max(pos, to);
    }
    if (pos < stop - EPS) addRest(pos, stop);
    beamBar(out[bi], bar, unit, full, shift);
  });
  // Accidentals: shown when they differ from the key and from what this bar already said.
  bars.forEach((bar, bi) => {
    const key = keyAt(song, bar.beat), alt = keyAlterations(key.sf), state = new Map();
    for (const e of out[bi].elems) for (const n of [...(e.small || []), ...e.notes]) {
      const cur = state.has(n.dia) ? state.get(n.dia) : alt[n.p.letter] || 0;
      n.acc = n.p.alter !== cur && !n.tieIn ? n.p.alter : null;
      if (!n.tieIn) state.set(n.dia, n.p.alter);
    }
  });
  return out;
}

function beamBar(bar, b, unit, full, shift) {
  const { elems, groups } = bar, pos = e => e.beat - b.beat + shift;
  const plain = (from, to) => { const l = elems.filter(e => pos(e) >= from - EPS && pos(e) < to - EPS); return l.length > 2 && l.every(e => !e.rest && e.base === 0.5 && !e.dots && !e.tup); };
  let run = null;
  const flush = () => { if (run && run.length > 1) groups.push(run); run = null; };
  let runId = null;
  for (const e of elems) {
    if (e.rest || e.base > 0.5) { flush(); continue; }
    const p = pos(e);
    let id;
    if (unit === 1.5) id = Math.floor(p / 1.5 + 1e-4);
    else if (full === 4 && plain(p < 2 - EPS ? 0 : 2, p < 2 - EPS ? 2 : 4)) id = 'h' + (p < 2 - EPS ? 0 : 1);
    else if ((full === 3 || full === 2) && plain(0, full)) id = 'w';
    else id = Math.floor(p + 1e-4);
    if (run && id === runId) run.push(e); else { flush(); run = [e]; runId = id; }
  }
  flush();
  groups.forEach(g => g.forEach(e => { e.group = g; }));
  // Triplet brackets: runs of tuplet values that fill a beat.
  bar.tuplets = [];
  let t = null;
  for (const e of elems) {
    if (!e.tup) { t = null; continue; }
    const beat = Math.floor(pos(e) + 1e-4);
    if (t && t.beat === beat) t.elems.push(e); else bar.tuplets.push(t = { beat, elems: [e] });
  }
}
