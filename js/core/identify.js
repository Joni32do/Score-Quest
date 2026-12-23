/* Which tune is this? Melodies are compared by their intervals and rhythm ratios, so key and tempo do not matter. */

import { parseNotes, skyline } from './song.js';
import { clamp } from './theory.js';

/** Intervals in semitones and the time from note to note, from a list of { beat, midi } (or { t, midi }). */
export function contour(notes) {
  const iv = [], dt = [];
  for (let i = 1; i < notes.length; i++) {
    iv.push(notes[i].midi - notes[i - 1].midi);
    dt.push(Math.max(0.02, (notes[i].beat ?? notes[i].t) - (notes[i - 1].beat ?? notes[i - 1].t)));
  }
  return { iv, dt };
}

const lg = Math.log2;

/**
 * Align a theme with any stretch of the query. Score per theme interval, about 1 for a perfect match and 0 for chance.
 * `soft` accepts neighbouring semitones, for humming.
 */
export function align(theme, query, soft = false) {
  const T = theme.iv.length, Q = query.iv.length, W = Q + 1, GAP = soft ? 0.55 : 0.7, SKIP = 0.45, slack = soft ? 0.45 : 0.6;
  const S = new Float64Array(3 * W), R = new Float64Array(3 * W);       // score and tempo ratio, three rows in rotation
  const tdt = theme.dt.map(lg), qdt = query.dt.map(lg);
  const tdt2 = theme.dt.map((d, i) => (i ? lg(d + theme.dt[i - 1]) : 0)), qdt2 = query.dt.map((d, i) => (i ? lg(d + query.dt[i - 1]) : 0));
  const pitch = d => { d = Math.abs(d); if (d < 0.3) return 1; return soft ? (d < 0.7 ? 0.8 : d < 1.3 ? 0.35 : d < 2.3 ? -0.2 : -0.8) : (d < 1.3 ? -0.1 : d === 12 ? 0.3 : -0.8); };
  R.fill(NaN);
  let s = 0, r = 0;                                                       // best way into the current cell
  const step = (from, iv, ratio, cost) => {
    const was = R[from], drift = was === was ? Math.abs(ratio - was) - 0.12 : 0;
    const v = S[from] + pitch(iv) - (drift > 0 ? Math.min(0.9, drift * slack) : 0) - cost;
    if (v > s) { s = v; r = was === was ? was * 0.7 + ratio * 0.3 : ratio; }
  };
  for (let i = 1; i <= T; i++) {
    const cur = (i % 3) * W, prev = ((i + 2) % 3) * W, back = ((i + 1) % 3) * W;
    S[cur] = -GAP * i; R[cur] = NaN;
    for (let j = 1; j <= Q; j++) {
      s = -Infinity;
      step(prev + j - 1, query.iv[j - 1] - theme.iv[i - 1], qdt[j - 1] - tdt[i - 1], 0);
      // A note too many in the query (ornament) or in the theme (left out).
      if (j > 1) step(prev + j - 2, query.iv[j - 1] + query.iv[j - 2] - theme.iv[i - 1], qdt2[j - 1] - tdt[i - 1], SKIP);
      if (i > 1) step(back + j - 1, query.iv[j - 1] - theme.iv[i - 1] - theme.iv[i - 2], qdt[j - 1] - tdt2[i - 1], SKIP);
      if (S[prev + j] - GAP > s) { s = S[prev + j] - GAP; r = R[prev + j]; }
      if (S[cur + j - 1] - GAP > s) { s = S[cur + j - 1] - GAP; r = R[cur + j - 1]; }
      S[cur + j] = s; R[cur + j] = r;
    }
  }
  const last = (T % 3) * W;
  let end = 1;
  for (let j = 2; j <= Q; j++) if (S[last + j] > S[last + end]) end = j;
  return { score: S[last + end] / T, end };
}

/** How characteristic a theme is: many different intervals and rhythms make a match more convincing. */
const variety = c => clamp((new Set(c.iv).size + new Set(c.dt.slice(1).map((d, i) => Math.round(lg(d / c.dt[i]) * 2))).size) / 8, 0.6, 1);

/** Prepare an index from [title, composer, notation, ...] rows. */
export function buildIndex(rows) {
  return rows.map(([title, composer, src, tag, piece]) => {
    const notes = typeof src === 'string' ? parseNotes(src).notes : src;
    return { title, composer, tag, piece, notes, c: contour(notes) };
  });
}

/** Find themes inside a song. Returns the best matches, each with `score` 0..1 and the beat where it was found. */
export function identifySong(index, song, limit = 3) {
  const lines = [], parts = song.parts.filter(p => p.role !== 'drums');
  for (const p of parts.slice().sort((a, b) => (a.role === 'rh' ? -1 : 0) - (b.role === 'rh' ? -1 : 0)).slice(0, 5)) lines.push(skyline(p.notes));
  if (parts.length > 1) lines.push(skyline(parts.flatMap(p => p.notes)));
  const found = [];
  for (const th of index) {
    let top = { score: -1 };
    lines.forEach((line, li) => {
      if (line.length < 6 || (li && top.score > 0.95)) return;
      const part = line.slice(0, 420), q = contour(part);
      const m = align(th.c, q);
      if (m.score > top.score) top = { score: m.score, beat: part[Math.max(0, m.end - th.c.iv.length)].beat };
    });
    const size = clamp(th.c.iv.length / 14, 0.7, 1) * variety(th.c);
    found.push({ ...pick(th), score: clamp(top.score, 0, 1), sure: clamp((top.score - 0.55) / 0.3, 0, 1) * size, beat: top.beat });
  }
  return found.sort((a, b) => b.score * 0.7 + b.sure * 0.3 - a.score * 0.7 - a.sure * 0.3).slice(0, limit);
}
const pick = ({ title, composer, piece, tag, notes }) => ({ title, composer, piece, tag, notes });

/** Find what somebody hums: a short, imprecise query that may start anywhere in the theme. */
export function identifyHum(index, notes, limit = 5) {
  if (notes.length < 4) return [];
  const q = contour(notes);
  return index.map(th => {
    // Here the hummed notes are the pattern and the theme is searched.
    const a = align(q, th.c, true).score, spread = clamp(q.iv.length / 8, 0.6, 1);
    return { ...pick(th), score: clamp(a, 0, 1) * spread };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}
