/* Understanding a song: key, chords, form and what to listen for, in plain language. */

import { mod, clamp, CHORDS, tonicPc, sfOf, keyName, pcName, midiName, isDiatonic, scalePcs, chordName, romanNumeral, chordRole, accidental, INTERVALS } from './theory.js';
import { barAt, skyline, beatToSec, toSteps } from './song.js';

const pitchedParts = song => song.parts.filter(p => p.role !== 'drums');

/* --- key ------------------------------------------------------------------------ */

const MAJOR = [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4];             // Temperley's key profiles
const MINOR = [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4];
const center = a => { const m = a.reduce((x, y) => x + y) / 12, d = a.map(v => v - m), n = Math.hypot(...d) || 1; return d.map(v => v / n); };
const PROFILES = [center(MAJOR), center(MINOR)];

function keyFit(pcs) {
  const w = center(pcs), out = new Float64Array(24);
  for (let k = 0; k < 24; k++) for (let i = 0; i < 12; i++) out[k] += PROFILES[k >= 12 ? 1 : 0][i] * w[mod(k + i, 12)];
  return out;                                            // index = tonic, +12 for minor
}
const keyOf = k => ({ sf: sfOf(k % 12, k >= 12), minor: k >= 12 });

/** Best key for twelve pitch class weights. */
export function keyOfChroma(pcs) { const f = keyFit([...pcs]); return keyOf(f.reduce((a, v, i) => (v > f[a] ? i : a), 0)); }

/** Overall key from the notes, the opening and closing bass, and the key signature if there is one. */
export function detectKey(song) {
  const pcs = new Array(12).fill(0), all = pitchedParts(song).flatMap(p => p.notes);
  for (const n of all) pcs[mod(n.midi, 12)] += Math.min(n.dur, 4);
  const fit = keyFit(pcs);
  const last = Math.max(...all.map(n => n.beat + n.dur));
  const ending = all.filter(n => n.beat + n.dur > last - 0.6 || n.beat > last - 1.6), opening = all.filter(n => n.beat < all.reduce((m, x) => Math.min(m, x.beat), Infinity) + 3);
  const low = list => mod(list.reduce((a, b) => (b.midi < a.midi ? b : a)).midi, 12);
  const endBass = low(ending), startBass = low(opening), endSet = new Set(ending.map(n => mod(n.midi, 12)));
  const lastBar = all.filter(n => n.beat >= song.bars[barAt(song, last - 0.3)].beat - 0.01), lastBass = lastBar.length ? low(lastBar) : endBass;
  const endTop = mod(all.filter(n => n.beat + n.dur > last - 0.6).reduce((a, b) => (b.midi > a.midi ? b : a)).midi, 12);
  for (let k = 0; k < 24; k++) {
    const t = k % 12, minor = k >= 12;
    if (endBass === t) fit[k] += 0.14;
    if (lastBass === t) fit[k] += 0.14;
    if (endTop === t) fit[k] += 0.1;
    if (startBass === t) fit[k] += 0.08;
    if (endSet.has(mod(t + (minor ? 3 : 4), 12)) && endBass === t) fit[k] += 0.08;
    if (minor) fit[k] += pcs[mod(t + 11, 12)] > pcs[mod(t + 10, 12)] * 0.6 && pcs[mod(t + 11, 12)] > 0 ? 0.05 : 0;
    if (song.keys?.length) {
      const s = song.keys[0], key = keyOf(k), same = mod(s.sf - key.sf, 12) === 0;
      if (same) fit[k] += s.sf === 0 && !s.minor ? 0.05 : 0.16;            // files without a real key signature often say C major
      if (same && s.minor === key.minor && (s.sf || s.minor)) fit[k] += 0.05;
    }
  }
  const order = [...fit.keys()].sort((a, b) => fit[b] - fit[a]);
  return { ...keyOf(order[0]), sure: clamp((fit[order[0]] - fit[order[1]]) / 0.2, 0, 1), second: keyOf(order[1]) };
}

/** Where the music changes key: a path through the bars that prefers to stay. */
export function keyRegions(song, home) {
  const bars = song.bars, all = pitchedParts(song).flatMap(p => p.notes);
  if (bars.length < 12) return [{ from: 0, to: bars.length, ...home }];
  const hist = bars.map(() => new Array(12).fill(0));
  for (const n of all) {
    for (let i = barAt(song, n.beat); i < bars.length && bars[i].beat < n.beat + n.dur; i++) {
      hist[i][mod(n.midi, 12)] += Math.min(n.beat + n.dur, bars[i].beat + bars[i].len) - Math.max(n.beat, bars[i].beat);
    }
  }
  const homeK = tonicPc(home.sf, home.minor) + (home.minor ? 12 : 0);
  const fits = bars.map((_, i) => {
    const w = new Array(12).fill(0);
    for (let j = Math.max(0, i - 2); j <= Math.min(bars.length - 1, i + 2); j++) hist[j].forEach((v, p) => { w[p] += v / (1 + Math.abs(i - j) * 0.5); });
    return w.some(v => v) ? keyFit(w) : new Float64Array(24);
  });
  const path = viterbi(fits.map(f => Array.from(f, (v, k) => v + (k === homeK ? 0.12 : 0))), (i, a, b) => (a % 12 === b % 12 || sameSignature(a, b) ? 0.9 : 1.5));
  const out = [];
  path.forEach((state, i) => { const k = sameSignature(state, homeK) ? homeK : state, r = out[out.length - 1]; if (r && r.k === k) r.to = i + 1; else out.push({ from: i, to: i + 1, k }); });
  // Short excursions are colour, not a new key.
  for (let i = 0; i < out.length; i++) {
    if (out.length > 1 && out[i].to - out[i].from < 4) {
      const into = i ? out[i - 1] : out[i + 1];
      into.from = Math.min(into.from, out[i].from); into.to = Math.max(into.to, out[i].to);
      out.splice(i, 1); i = -1;
    } else if (i && out[i].k === out[i - 1].k) { out[i - 1].to = out[i].to; out.splice(i, 1); i = -1; }
  }
  if (out.length === 1) return [{ from: 0, to: bars.length, sf: home.sf, minor: home.minor }];
  return out.map(({ from, to, k }) => ({ from, to, ...keyOf(k) }));
}
const sameSignature = (a, b) => { const x = keyOf(a), y = keyOf(b); return x.sf === y.sf; };

function viterbi(scores, cost) {
  const n = scores[0].length, back = [];
  let cur = scores[0].slice();
  for (let i = 1; i < scores.length; i++) {
    let top = 0;
    for (let k = 1; k < n; k++) if (cur[k] > cur[top]) top = k;
    const next = new Array(n), from = new Int16Array(n);
    for (let k = 0; k < n; k++) {
      let best = cur[k], arg = k;
      const jump = cur[top] - cost(i, top, k);
      if (jump > best) { best = jump; arg = top; }
      next[k] = best + scores[i][k]; from[k] = arg;
    }
    back.push(from); cur = next;
  }
  let k = cur.indexOf(Math.max(...cur));
  const path = [k];
  for (let i = back.length - 1; i >= 0; i--) path.unshift(k = back[i][k]);
  return path;
}

/* --- chords ------------------------------------------------------------------------ */

const QUALITIES = ['', 'm', '7', 'maj7', 'm7', 'dim', 'dim7', 'm7b5', 'aug', 'sus4'];
const STATES = QUALITIES.flatMap(q => Array.from({ length: 12 }, (_, root) => ({ root, quality: q, pcs: CHORDS[q].pcs.map(p => (p + root) % 12) })));

/** Score every chord against a pitch-class histogram. `bass` is a pitch class or -1. */
export function chordFit(w, bass, prefer = null) {
  const sum = w.reduce((a, b) => a + b, 0);
  if (!sum) return new Array(STATES.length).fill(0);
  const v = w.map(x => x / sum), here = pc => Math.min(1, v[pc] / 0.12);
  return STATES.map(({ root, quality, pcs }) => {
    let s = 0;
    for (const p of pcs) s += v[p];
    s = s * 2.1 - 1.1;
    s += 0.14 * here(pcs[0]) + 0.16 * here(pcs[1]) + 0.05 * here(pcs[2]);
    if (pcs.length > 3) s -= 0.05 + 0.24 * (1 - here(pcs[3]));
    if (bass === root) s += 0.2; else if (bass === pcs[1]) s += 0.05; else if (bass === pcs[2]) s += 0.03; else if (bass >= 0 && !pcs.includes(bass)) s -= 0.12;
    if (quality === 'dim7' || quality === 'aug' || quality === 'm7b5' || quality === 'sus4') s -= 0.1;
    if (quality === 'dim') s -= 0.05;
    if (prefer) s += prefer[root * 16 + QUALITIES.indexOf(quality)] || 0;
    return s;
  });
}
function diatonicTable(sf, minor) {
  const t = {};
  const tonic = tonicPc(sf, minor), usual = { 0: 0.05, 7: 0.05, 5: 0.03 };
  for (const c of STATES) if (isDiatonic(c, sf, minor)) t[c.root * 16 + QUALITIES.indexOf(c.quality)] = 0.08 + (usual[mod(c.root - tonic, 12)] || 0);
  return t;
}
export const bestChord = (w, bass) => {
  const f = chordFit(w, bass);
  let i = 0;
  for (let k = 1; k < f.length; k++) if (f[k] > f[i]) i = k;
  return { root: STATES[i].root, quality: STATES[i].quality, bass: bass >= 0 && STATES[i].pcs.includes(bass) ? bass : STATES[i].root, score: f[i] };
};

export function detectChords(song, regions) {
  const slices = [];
  song.bars.forEach((bar, bi) => {
    const unit = bar.den === 8 && bar.num % 3 === 0 ? 1.5 : 1;
    for (let o = 0; o < bar.len - 1e-6; o += unit) {
      const mid = bar.num === 4 && Math.abs(o - bar.len / 2) < 1e-6;
      slices.push({ beat: bar.beat + o, dur: Math.min(unit, bar.len - o), bar: bi, change: o < 1e-6 ? 0.2 : mid || unit === 1.5 ? 0.42 : 0.7, w: new Array(12).fill(0), low: 128, at: 9 });
    }
  });
  const starts = slices.map(s => s.beat);
  const indexOf = beat => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= beat + 1e-4) lo = m; else hi = m - 1; } return lo; };
  for (const p of pitchedParts(song)) for (const n of p.notes) {
    for (let i = indexOf(n.beat); i < slices.length && slices[i].beat < n.beat + n.dur - 0.02; i++) {
      const s = slices[i], from = Math.max(s.beat, n.beat), o = Math.min(s.beat + s.dur, n.beat + n.dur) - from;
      if (o <= 0.02) continue;
      s.w[mod(n.midi, 12)] += o * (n.midi < 60 ? 1.2 : 1) * (from - s.beat < 0.05 ? 1.25 : 1);
      if (n.midi < s.low - 2 || (n.midi < s.low && from <= s.at + 0.3)) { s.low = n.midi; s.at = from; }
    }
  }
  // A bass note struck on the beat keeps carrying the chords above it (oom-pah, waltz, pedal).
  let held = null;
  for (const s of slices) {
    if (!held || held.bar !== s.bar) { held = s.low < 128 ? { bar: s.bar, low: s.low, n: 0 } : null; continue; }
    if (s.low < held.low + 8) { held.low = s.low; held.n = 0; continue; }
    if (++held.n > 3) continue;
    s.w[held.low % 12] += 0.45 * s.w.reduce((a, b) => a + b, 0) / held.n;
    s.low = held.low;
  }
  const tables = regions.map(r => diatonicTable(r.sf, r.minor));
  const table = bar => tables[Math.max(0, regions.findIndex(r => bar >= r.from && bar < r.to))];
  const path = viterbi(slices.map(s => chordFit(s.w, s.low < 128 ? s.low % 12 : -1, table(s.bar))), i => slices[i].change);
  const out = [];
  path.forEach((k, i) => {
    const s = slices[i], c = STATES[k], last = out[out.length - 1];
    if (!s.w.some(v => v) && !last) return;
    if (last && last.k === k) last.dur = s.beat + s.dur - last.beat;
    else out.push({ k, beat: s.beat, dur: s.dur, root: c.root, quality: c.quality, bass: s.low < 128 && c.pcs.includes(s.low % 12) ? s.low % 12 : c.root });
  });
  return out.map(({ k, ...c }) => (c.quality === 'm7' && c.bass === (c.root + 3) % 12 ? { ...c, root: c.bass, quality: '' } : c));     // Am7 over C is C with a sixth
}

/* --- form --------------------------------------------------------------------------- */

/** Melody of every bar on a fine grid, for comparing bars. */
function barPrints(song, melody) {
  const G = 24;
  return song.bars.map(b => {
    const g = new Int16Array(G).fill(-1);
    for (const n of melody) {
      if (n.beat + n.dur <= b.beat || n.beat >= b.beat + b.len) continue;
      const a = Math.max(0, Math.round((n.beat - b.beat) / b.len * G)), z = Math.min(G, Math.round((n.beat + n.dur - b.beat) / b.len * G));
      for (let i = a; i < z; i++) g[i] = n.midi;
    }
    return g;
  });
}
function alike(a, b) {
  let same = 0, used = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] < 0 && b[i] < 0) continue; used++; if (a[i] === b[i] || (a[i] > 0 && b[i] > 0 && (a[i] - b[i]) % 12 === 0)) same++; }
  return used ? same / used : 1;
}

export function detectForm(song, melody) {
  const first = song.pickup ? 1 : 0, n = song.bars.length - first;
  if (n < 4) return [];
  const prints = barPrints(song, melody);
  let best = null;
  for (const L of n > 40 ? [8, 16] : n >= 12 ? [4, 8] : n >= 8 ? [2, 4, 1] : [2, 1]) {
    const blocks = [];
    for (let b = first; b < song.bars.length; b += L) {
      const to = Math.min(song.bars.length, b + L);
      if (to - b < L / 2 && blocks.length) { blocks[blocks.length - 1].to = to; break; }
      blocks.push({ from: b, to });
    }
    let letters = 0, hits = 0;
    blocks.forEach((blk, i) => {
      let top = 0, twin = null;
      for (const o of blocks.slice(0, i)) {
        const len = Math.min(blk.to - blk.from, o.to - o.from);
        let s = 0;
        for (let k = 0; k < len; k++) s += alike(prints[blk.from + k], prints[o.from + k]);
        s /= len;
        if (s > top + 0.02) { top = s; twin = o; }
      }
      if (twin && top > 0.58) { blk.letter = twin.letter; blk.varied = top < 0.93 || twin.varied; hits += top; } else { blk.letter = String.fromCharCode(65 + Math.min(25, letters++)); blk.varied = false; }
    });
    const value = hits / blocks.length - letters / blocks.length * 0.1 - ({ 1: 0.35, 2: 0.2 }[L] || 0) - (blocks.length > 12 ? 0.2 : 0);
    if (!best || value > best.value + 0.05) best = { value, blocks };
  }
  return best.blocks;
}

/* --- harmony patterns ----------------------------------------------------------------- */

const LOOPS = [
  [[0, 7, 9, 5], 'I – V – vi – IV', 'the four-chord loop behind hundreds of pop songs'],
  [[9, 5, 0, 7], 'vi – IV – I – V', 'the four-chord pop loop, started on its sad chord'],
  [[0, 9, 5, 7], 'I – vi – IV – V', 'the doo-wop loop of the 1950s'],
  [[0, 7, 9, 4, 5, 0, 5, 7], 'I – V – vi – iii – IV – I – IV – V', 'the chain Pachelbel built his Canon on'],
  [[0, 10, 8, 7], 'i – ♭VII – ♭VI – V', 'a staircase down, known from flamenco'],
  [[0, 8, 3, 10], 'i – ♭VI – ♭III – ♭VII', 'the minor-key pop loop'],
  [[2, 7, 0], 'ii – V – I', 'the push that drives most jazz tunes'],
];

function findPatterns(song, a) {
  const out = [], tonic = tonicPc(a.key.sf, a.key.minor), seq = [];
  for (const c of a.chords) { const r = mod(c.root - tonic, 12); if (!seq.length || seq[seq.length - 1].r !== r) seq.push({ r, beat: c.beat, q: c.quality }); }
  const barsOf = beat => song.bars[barAt(song, beat)].index;
  for (const [loop, name, text] of LOOPS) {
    const hits = [];
    for (let i = 0; i + loop.length <= seq.length; i++) if (loop.every((r, k) => seq[i + k].r === r)) { hits.push(seq[i].beat); i += loop.length - 1; }
    if (hits.length && (loop.length > 3 || hits.length > 1)) out.push({ name, text, bars: hits.map(barsOf), beat: hits[0], count: hits.length });
  }
  const perBar = song.bars.filter(b => b.index > 0).map(b => { const c = a.chords.find(x => x.beat <= b.beat + 0.01 && x.beat + x.dur > b.beat + 0.01); return c ? mod(c.root - tonic, 12) : -1; });
  const blues = [[0], [0, 5], [0], [0], [5], [5], [0], [0], [7], [5, 7], [0], [0, 7]];
  for (let i = 0; i + 12 <= perBar.length; i += 12) if (blues.every((ok, k) => ok.includes(perBar[i + k]))) { out.unshift({ name: '12-bar blues', text: 'four bars at home, two away and two back, then the turnaround', bars: [i + 1], beat: song.bars[i].beat, count: 1 }); break; }
  let run = 1;
  for (let i = 1; i < seq.length; i++) {
    run = mod(seq[i - 1].r - seq[i].r, 12) === 7 ? run + 1 : 1;
    if (run === 5) { out.push({ name: 'falling fifths', text: 'every chord drops a fifth to the next one, like dominoes', bars: [barsOf(seq[i - 4].beat)], beat: seq[i - 4].beat, count: 1 }); break; }
  }
  return out;
}

function findCadences(song, a) {
  const out = [], { key } = a, tonic = tonicPc(key.sf, key.minor);
  for (const s of a.sections) {
    const end = song.bars[s.to - 1], stop = end.beat + end.len;
    const inside = a.chords.filter(c => c.beat < stop - 0.01 && c.beat + c.dur > song.bars[s.from].beat);
    if (inside.length < 2) continue;
    const [x, y] = inside.slice(-2), rx = mod(x.root - tonic, 12), ry = mod(y.root - tonic, 12);
    let kind = null;
    if (ry === 0 && (rx === 7 || rx === 11)) kind = 'full';
    else if (ry === 0 && rx === 5) kind = 'plagal';
    else if (ry === 7) kind = 'half';
    else if (rx === 7 && (ry === 9 || ry === 8)) kind = 'deceptive';
    if (kind) out.push({ kind, beat: y.beat, bar: end.index });
  }
  return out;
}
export const CADENCES = {
  full: ['Full stop', 'Tension (V) resolves home (I). It sounds finished.'],
  half: ['Question mark', 'The phrase stops on the tension chord (V) and wants to go on.'],
  plagal: ['Amen', 'IV to I: a soft landing, as at the end of a hymn.'],
  deceptive: ['Surprise', 'V promises home but lands on another chord.'],
};

/* --- texture, melody, difficulty ---------------------------------------------------------- */

function leftHandTexture(song) {
  const lh = song.parts.find(p => p.role === 'lh'), bar = song.bars[song.pickup ? 1 : 0];
  if (!lh || lh.notes.length < 6) return null;
  const steps = toSteps(lh.notes), beats = song.end, perBeat = steps.length / beats;
  const chordShare = steps.filter(s => s.notes.length > 1).length / steps.length;
  const jumps = steps.slice(1).map((s, i) => Math.abs(s.notes[0].midi - steps[i].notes[0].midi));
  const far = jumps.filter(j => j > 2).length / Math.max(1, jumps.length);
  const three = bar.num === 3 && bar.den === 4;
  const oom = steps.filter(s => s.notes.length > 1 && song.bars.some(b => Math.abs(b.beat - s.beat) < 0.05)).length / Math.max(1, steps.filter(s => s.notes.length > 1).length);
  if (chordShare > 0.3 && chordShare < 0.85 && oom < 0.25 && perBeat > 0.4) return three ? ['waltz bass', 'The left hand plays oom-pah-pah: a bass note, then two chords.'] : ['stride bass', 'The left hand jumps between a low bass note and a chord.'];
  if (chordShare < 0.3 && far > 0.65 && perBeat > 1.2) return ['broken chords', 'The left hand plays its chords one note at a time.'];
  if (chordShare > 0.7) return perBeat < 0.7 ? ['held chords', 'The left hand holds chords under the melody.'] : ['block chords', 'The left hand strikes whole chords.'];
  if (perBeat > 0.8 && far < 0.5) return ['walking bass', 'The left hand walks step by step.'];
  return ['bass line', 'The left hand plays single bass notes.'];
}

/** 1 (first week) to 10 (concert pianist), from speed, texture, jumps, hand independence, range and key. */
export function difficulty(song) {
  const hands = song.parts.filter(p => p.role === 'rh' || p.role === 'lh');
  if (!hands.length) return 1;
  let speed = 0, thick = 0, jump = 0;
  const onsets = [];
  for (const h of hands) {
    const steps = toSteps(h.notes), secs = steps.map(s => beatToSec(song, s.beat));
    const rates = [];
    for (let i = 0; i + 4 < secs.length; i++) rates.push(4 / Math.max(0.05, secs[i + 4] - secs[i]));
    rates.sort((a, b) => a - b);
    speed += (rates[Math.floor(rates.length * 0.85)] || 1) * (h.role === 'lh' ? 1.15 : 1);
    thick += steps.reduce((a, s) => a + s.notes.length - 1, 0) / steps.length;
    const jumps = steps.slice(1).map((s, i) => Math.abs(s.notes[0].midi - steps[i].notes[0].midi)).sort((a, b) => a - b);
    jump = Math.max(jump, jumps[Math.floor(jumps.length * 0.85)] || 0);
    onsets.push(new Set(steps.map(s => Math.round(s.beat * 12))));
  }
  const apart = onsets.length > 1 ? 1 - [...onsets[0]].filter(o => onsets[1].has(o)).length / Math.max(1, Math.max(onsets[0].size, onsets[1].size)) : 0;
  const range = hands.flatMap(h => h.notes.map(n => n.midi)), span = Math.max(...range) - Math.min(...range);
  const sf = Math.abs(song.keys?.[0]?.sf ?? 0);
  // Weights fitted to the library and 16 graded classics.
  const x = 1.04 * Math.sqrt(speed) + 0.36 * Math.sqrt(thick) + 0.34 * Math.sqrt(jump) + 0.6 * apart + 0.084 * span + 0.14 * sf - 2.7;
  return Math.round(clamp(x, 1, 10));
}
export const LEVEL_WORDS = ['', 'First steps', 'Easy', 'Easy', 'Comfortable', 'Medium', 'Medium', 'Demanding', 'Hard', 'Hard', 'Concert level'];

const TEMPI = [[50, 'Largo', 'very slow'], [72, 'Adagio', 'slow'], [104, 'Andante', 'walking pace'], [120, 'Moderato', 'medium'], [168, 'Allegro', 'fast'], [999, 'Presto', 'very fast']];

/** Everything at once. */
export function analyse(song) {
  const melodySource = song.parts.find(p => p.role === 'rh') || pitchedParts(song)[0];
  const melody = skyline(melodySource.notes);
  const a = { melody, key: detectKey(song) };
  if (song.source === 'library') a.key = { ...song.keys[0], sure: 1 };
  a.regions = keyRegions(song, a.key);
  a.chords = (song.chords || detectChords(song, a.regions)).map(c => ({ ...c }));
  const regionAt = beat => { const b = barAt(song, beat); return a.regions.find(r => b >= r.from && b < r.to) || a.regions[0]; };
  a.chords.forEach((c, i) => {
    const r = regionAt(c.beat);
    c.roman = romanNumeral(c, r.sf, r.minor, a.chords[i + 1]);
    c.role = chordRole(c, r.sf, r.minor);
    c.name = chordName(c, r.sf, r.minor);
  });
  a.sections = detectForm(song, melody);
  a.patterns = findPatterns(song, a);
  a.blues = a.patterns.some(p => p.name === '12-bar blues');
  // In a blues every chord carries a seventh, also the one at home.
  if (a.blues) for (const c of a.chords) c.role = { 0: 'home', 5: 'away', 7: 'tension' }[mod(c.root - tonicPc(a.key.sf, a.key.minor), 12)] || c.role;
  a.cadences = findCadences(song, a);
  a.texture = leftHandTexture(song);
  a.level = song.level || difficulty(song);
  a.bpm = Math.round(song.tempos[0].bpm);
  a.seconds = beatToSec(song, song.end);
  a.moments = findMoments(song, a);
  a.cards = explain(song, a);
  return a;
}

function melodyFacts(song, a) {
  const m = a.melody;
  if (m.length < 3) return null;
  const iv = m.slice(1).map((n, i) => n.midi - m[i].midi), moves = iv.filter(x => x);
  const low = Math.min(...m.map(n => n.midi)), high = Math.max(...m.map(n => n.midi));
  let big = 0;
  iv.forEach((x, i) => { if (Math.abs(x) > Math.abs(iv[big]) && m[i + 1].beat - m[i].beat - m[i].dur < 0.6) big = i; });
  return { low, high, steps: moves.filter(x => Math.abs(x) <= 2).length / Math.max(1, moves.length), leap: iv[big], leapAt: m[big + 1], top: m.find(n => n.midi === high), topCount: m.filter(n => n.midi === high).length };
}

function findMoments(song, a) {
  const out = [], f = melodyFacts(song, a), add = (beat, title, text) => out.push({ beat, bar: song.bars[barAt(song, beat)].index, title, text });
  const nm = (m, beat) => { const r = a.regions.find(x => barAt(song, beat) >= x.from && barAt(song, beat) < x.to) || a.key; return midiName(m, r.sf, r.minor); };
  if (f && Math.abs(f.leap) >= 7) add(f.leapAt.beat, 'The big jump', `The melody leaps ${f.leap > 0 ? 'up' : 'down'} ${Math.abs(f.leap) > 12 ? 'more than an octave' : /^[aeiou]/.test(INTERVALS[Math.abs(f.leap)]) ? 'an ' + INTERVALS[Math.abs(f.leap)] : 'a ' + INTERVALS[Math.abs(f.leap)]}.`);
  if (f && f.topCount <= 3) add(f.top.beat, 'The summit', `${nm(f.high, f.top.beat)} is the highest note of the melody.`);
  const colour = a.chords.find(c => c.role === 'colour' && c.dur >= 0.9);
  if (colour) add(colour.beat, 'A chord from outside', `${colour.name} does not belong to the key. ${/^V7?\//.test(colour.roman) ? 'It leans hard into the next chord.' : 'Hear how the light changes.'}`);
  for (const r of a.regions.slice(1, 4)) add(song.bars[r.from].beat, 'New key', `The music settles in ${keyName(r.sf, r.minor)}.`);
  const back = a.sections.find((s, i) => i > 1 && s.letter === 'A' && a.sections[i - 1].letter !== 'A');
  if (back) add(song.bars[back.from].beat, 'The return', `The opening tune comes back${back.varied ? ', slightly changed' : ''}.`);
  const trick = a.cadences.find(c => c.kind === 'deceptive') || a.cadences.find(c => c.kind === 'half');
  if (trick) add(trick.beat, CADENCES[trick.kind][0], CADENCES[trick.kind][1]);
  const full = a.cadences.filter(c => c.kind === 'full' || c.kind === 'plagal').pop();
  if (full) add(full.beat, CADENCES[full.kind][0], CADENCES[full.kind][1]);
  return out.sort((x, y) => x.beat - y.beat);
}

export function guessStyle(song, a) {
  const b = song.bars[song.pickup ? 1 : 0], bpm = a.bpm, tex = a.texture?.[0], drums = song.parts.some(p => p.role === 'drums');
  if (a.patterns.some(p => p.name === '12-bar blues')) return 'a 12-bar blues';
  if (b.num === 3 && b.den === 4 && (tex === 'waltz bass' || (bpm > 120 && !drums))) return 'a waltz';
  if (b.num === 3 && b.den === 4 && bpm > 80) return 'a piece in three, like a minuet or a waltz';
  if (tex === 'stride bass' && b.num !== 3) return bpm > 100 ? 'a march or rag' : bpm < 84 ? 'a slow piece over a striding bass' : 'a dance with a striding bass';
  if (drums) return a.patterns.length ? 'a pop song' : 'a band piece';
  if (b.den === 8 && b.num % 3 === 0 && bpm < 100) return 'a lullaby or barcarolle, rocking in threes';
  if (tex === 'broken chords') return 'a lyrical piece over broken chords';
  const onsets = toSteps(song.parts.flatMap(p => (p.role === 'drums' ? [] : p.notes)));
  if (onsets.length > 8 && onsets.filter(s => s.notes.length >= 4).length / onsets.length > 0.6) return 'a hymn or chorale: every note carries a full chord';
  return null;
}

/** Cards with a heading and one or two plain sentences. */
function explain(song, a) {
  const cards = [], { key } = a, bar = song.bars[song.pickup ? 1 : 0], n = Math.abs(key.sf);
  const tempo = TEMPI.find(t => a.bpm < t[0]);
  const FEEL = { '4/4': 'Count to four. The first beat is the strongest.', '3/4': 'Count ONE-two-three, like a waltz.', '2/4': 'Count in twos, like marching.', '2/2': 'Two broad beats in a bar.', '6/8': 'Two beats that each split into three: it rocks.', '3/8': 'Quick threes, one swing per bar.', '12/8': 'Four beats that each split into three.', '9/8': 'Three beats that each split into three.' };
  const flats = ['B', 'E', 'A', 'D', 'G', 'C'], sharps = ['F', 'C', 'G', 'D', 'A', 'E'];
  const list = (key.sf < 0 ? flats : sharps).slice(0, n).map(l => l + accidental(Math.sign(key.sf)));
  const scale = scalePcs(key.sf, key.minor).map(p => pcName(p, key.sf, key.minor)).join(' ');
  cards.push({ id: 'key', title: keyName(key.sf, key.minor), kicker: 'Key', text: `${n ? `Black keys needed: ${list.join(', ')}.` : key.minor ? 'White keys, except the raised G♯ that leads home.' : 'White keys only.'} The home note is ${pcName(tonicPc(key.sf, key.minor), key.sf, key.minor)}. Scale: ${scale}.${key.sure < 0.25 && song.source !== 'library' ? ` It could also be heard in ${keyName(key.second.sf, key.second.minor)}.` : ''}` });
  cards.push({ id: 'time', title: `${bar.num}/${bar.den} at ${a.bpm}`, kicker: 'Pulse', text: `${FEEL[`${bar.num}/${bar.den}`] || `${bar.num} beats in every bar.`} ${tempo[1]}: ${tempo[2]}.` });
  const names = [...new Set(a.chords.map(c => c.name.replace(/\/.*/, '')))], share = a.chords.filter(c => c.role !== 'colour').length / Math.max(1, a.chords.length);
  const count = new Map();
  for (const c of a.chords) { const k = c.name.replace(/\/.*/, ''); count.set(k, (count.get(k) || 0) + c.dur); }
  const main = [...count].sort((x, y) => y[1] - x[1]).slice(0, 4).map(x => x[0]);
  if (names.length) cards.push({ id: 'harmony', title: names.length <= 4 ? `${names.length === 1 ? 'One chord' : ['', '', 'Two', 'Three', 'Four'][names.length] + ' chords'}` : `${names.length} different chords`, kicker: 'Harmony', text: `${main.length > 1 ? 'Most of the time you hear ' + main.slice(0, -1).join(', ') + ' and ' + main[main.length - 1] + '.' : ''} ${a.blues ? 'Sevenths on every chord, even at home: that is the colour of the blues.' : share > 0.97 ? 'Every chord belongs to the key.' : share > 0.75 ? 'A few chords are borrowed from outside the key.' : 'Many chords come from outside the key.'}` });
  for (const p of a.patterns.slice(0, 2)) cards.push({ id: 'pattern', title: p.name, kicker: 'Pattern', text: `From bar ${p.bars[0]}${p.count > 1 ? `, ${p.count} times` : ''}: ${p.text}.`, beat: p.beat });
  if (a.sections.length > 1) {
    const form = a.sections.map(s => s.letter + (s.varied ? '′' : '')).join(' '), letters = new Set(a.sections.map(s => s.letter)).size;
    cards.push({ id: 'form', title: form.length > 40 ? form.slice(0, 40) + '…' : form, kicker: 'Form', text: letters === a.sections.length ? 'Every section brings something new.' : `${letters === 1 ? 'One idea, repeated.' : `${letters} ideas.`} Same letter means same tune${a.sections.some(s => s.varied) ? ', ′ means slightly changed' : ''}. Learn a section once and you know its repeats.` });
  }
  const f = melodyFacts(song, a);
  if (f) cards.push({ id: 'melody', title: `${midiName(f.low, key.sf, key.minor)} to ${midiName(f.high, key.sf, key.minor)}`, kicker: 'Melody', text: `${f.steps > 0.7 ? 'Mostly moves in steps, so it is easy to sing.' : f.steps > 0.45 ? 'A mix of steps and jumps.' : 'Mostly jumps, built from broken chords.'} ${f.high - f.low <= 12 ? 'It fits inside one octave.' : f.high - f.low <= 19 ? 'It spans about an octave and a half.' : 'It covers a wide range.'}` });
  if (a.texture) cards.push({ id: 'texture', title: a.texture[0][0].toUpperCase() + a.texture[0].slice(1), kicker: 'Left hand', text: a.texture[1] });
  return cards;
}
