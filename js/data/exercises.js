/* Generated practice material: warm-ups, scales, arpeggios, cadences and fresh sight-reading. */

import { finish, parseChords } from '../core/song.js';
import { tonicPc, keyName, scalePcs, mod, chordPcs, chordName } from '../core/theory.js';

function build({ id, title, about, time = [4, 4], sf = 0, minor = false, bpm = 80, rh = [], lh = [], chords = null, level = 1, style = 'none', kind, plain = false }) {
  const part = (role, name, notes) => ({ role, name, program: 0, notes: notes.map(([beat, dur, midi]) => ({ beat, dur, midi, vel: role === 'rh' ? 84 : 72 })) });
  const song = finish({
    id, title, composer: 'Warm-up', source: 'exercise', kind, level, style, about, plain,      // plain: finger work, chord names would only confuse
    tempos: [{ beat: 0, bpm }], times: [{ beat: 0, num: time[0], den: time[1] }], keys: [{ beat: 0, sf, minor }],
    parts: [part('rh', 'Right hand', rh), part('lh', 'Left hand', lh)], chords: null,
  });
  song.chords = chords ? parseChords(chords, time[0] * 4 / time[1]) : null;
  return song;
}
const tonicNear = (sf, minor, around) => { const pc = tonicPc(sf, minor); let m = around - mod(around - pc, 12); if (around - m > 6) m += 12; return m; };

/** Scale step `i` above a tonic MIDI note. */
export function scaleNote(tonic, sf, minor, i) {
  const pcs = scalePcs(sf, minor).map(p => mod(p - tonicPc(sf, minor), 12)).sort((a, b) => a - b);
  return tonic + 12 * Math.floor(i / 7) + pcs[mod(i, 7)];
}

const FIVE = [
  ['Five fingers up and down', [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0]],
  ['Skipping thirds', [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 1, 0]],
  ['Neighbours', [0, 1, 0, 2, 0, 3, 0, 4, 4, 3, 4, 2, 4, 1, 4, 2, 0]],
  ['Rolling hand', [0, 2, 4, 2, 1, 3, 4, 3, 0, 2, 4, 2, 1, 3, 1, 2, 0]],
];
export function fiveFinger(sf = 0, minor = false, variant = 0, bpm = 80) {
  const [name, steps] = FIVE[mod(variant, FIVE.length)], r = tonicNear(sf, minor, 60), l = r - 12;
  const line = t => steps.map((s, i) => [i * 0.5, i === steps.length - 1 ? 4 : 0.5, scaleNote(t, sf, minor, s)]);
  return build({ id: `five-${variant}-${sf}${minor ? 'm' : ''}`, title: name, about: `One finger per key, both hands together, in ${keyName(sf, minor)}. Even and relaxed.`, sf, minor, bpm, rh: line(r), lh: line(l), level: 2, kind: 'warmup', plain: true });
}

/** The very first lesson: four bars of the Ode to Joy for five keys and one hand. The app plays the other one. */
export function firstTune() {
  const tune = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60], long = [...Array(12).fill(1), 1.5, 0.5, 2], rh = [], lh = [[0, 4, [48, 55, 64]], [4, 4, [43, 55, 59]], [8, 4, [48, 55, 60]], [12, 2, [43, 53, 59]], [14, 2, [48, 52, 55]]].flatMap(([at, dur, chord]) => chord.map(m => [at, dur, m]));
  tune.reduce((at, m, i) => { rh.push([at, long[i], m]); return at + long[i]; }, 0);
  return { ...build({ id: 'first', title: 'Your first tune', about: 'Five keys, one finger each.', bpm: 88, rh, lh, level: 1, kind: 'first', plain: true }), praise: ['Your first tune!', 'That was the Ode to Joy.'] };
}

export function scale(sf = 0, minor = false, octaves = 1, bpm = 76) {
  const r = tonicNear(sf, minor, 60), l = r - 12, top = 7 * octaves, up = [...Array(top + 1).keys()], steps = [...up, ...up.slice(0, -1).reverse()];
  const line = t => steps.map((s, i) => {
    let m = scaleNote(t, sf, minor, s);
    if (minor && mod(s, 7) === 6) m++;                      // harmonic minor
    return [i * 0.5, i === steps.length - 1 ? (octaves % 2 ? 1 : 4) : 0.5, m];
  });
  return build({ id: `scale-${sf}${minor ? 'm' : ''}-${octaves}`, title: `${keyName(sf, minor)} scale`, about: 'Tuck the thumb under after the third finger going up in the right hand.', sf, minor, bpm, rh: line(r), lh: line(l), level: 3, kind: 'warmup', plain: true });
}

export function arpeggio(sf = 0, minor = false, bpm = 72) {
  const r = tonicNear(sf, minor, 60), l = r - 12, steps = [0, 2, 4, 7, 4, 2, 0];
  const bars = [0, 3, 4, 0], rh = [], lh = [];
  bars.forEach((root, b) => steps.forEach((s, i) => {
    const at = b * 4 + i * 0.5, dur = i === 6 ? 1 : 0.5;
    for (const [t, list] of [[r, rh], [l, lh]]) { let m = scaleNote(t, sf, minor, root - (root > 2 ? 7 : 0) + s); if (minor && mod(root + s, 7) === 6) m++; list.push([at, dur, m]); }
  }));
  return build({ id: `arp-${sf}${minor ? 'm' : ''}`, title: `Arpeggios in ${keyName(sf, minor)}`, about: 'Home, away, tension, home. Let the wrist follow the hand.', sf, minor, bpm, rh, lh, level: 4, kind: 'warmup' });
}

export function cadence(sf = 0, minor = false, bpm = 72) {
  const t = tonicPc(sf, minor), q = minor ? 'm' : '';
  const chords = [[t, q], [mod(t + 5, 12), q], [t, q], [mod(t + 7, 12), '7'], [t, q]].map(([root, quality]) => ({ root, quality, bass: root }));
  const rh = [], lh = [];
  let last = 64;
  chords.forEach((c, i) => {
    const pcs = chordPcs(c).filter((_, k) => !(c.quality === '7' && k === 2)), dur = i === 4 ? 4 : 2, beat = i * 2;
    // Closest position to the previous chord.
    let best = null;
    for (let base = 54; base <= 72; base++) {
      const set = pcs.map(p => base + mod(p - base, 12)).sort((a, b) => a - b), mid = set.reduce((a, b) => a + b, 0) / set.length;
      if (!best || Math.abs(mid - last) + (set[set.length - 1] - set[0]) * 0.1 < best.cost) best = { set, cost: Math.abs(mid - last) + (set[set.length - 1] - set[0]) * 0.1, mid };
    }
    last = best.mid * 0.5 + 32;
    for (const m of best.set) rh.push([beat, dur, m]);
    lh.push([beat, dur, 36 + mod(c.root - 36, 12) + (mod(c.root, 12) < 5 ? 12 : 0)]);
  });
  return build({ id: `cad-${sf}${minor ? 'm' : ''}`, title: `Cadence in ${keyName(sf, minor)}`, about: `${chords.map(c => chordName(c, sf, minor)).join(' – ')}. These chords carry most songs in this key.`, sf, minor, bpm, rh, lh, level: 3, kind: 'warmup' });
}

/** A small seeded random generator, so that an exercise can be repeated. */
export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const RHYTHMS = [
  [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2]],
  [[1, 1, 1, 1], [1, 0.5, 0.5, 1, 1], [1, 1, 0.5, 0.5, 1], [2, 1, 1], [1.5, 0.5, 2]],
  [[0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 1, 1], [1, 0.5, 0.5, 1.5, 0.5], [0.5, 1, 0.5, 1, 1], [1, 1, 0.5, 0.5, 0.5, 0.5]],
  [[0.5, 1, 1, 0.5, 1], [0.75, 0.25, 1, 0.75, 0.25, 1], [0.25, 0.25, 0.25, 0.25, 1, 1, 1], [1.5, 0.5, 0.5, 1, 0.5], [0.5, 0.5, 0.5, 0.5, 1, 0.5, 0.5]],
];
const KEYS_BY_LEVEL = [[0], [0, 1, -1], [0, 1, -1, 2, -2], [2, -2, 3, -3, 1, -1]];

/** Fresh music to read: level 1..4. A tune over simple chords that begins and ends at home. */
export function sightReading(level = 1, seed = Date.now()) {
  const rnd = random(seed), pick = a => a[Math.floor(rnd() * a.length)], L = Math.min(3, Math.max(0, level - 1));
  const sf = pick(KEYS_BY_LEVEL[L]), minor = L > 0 && rnd() < 0.3, prog = pick([[0, 3, 4, 0], [0, 5, 3, 4, 0, 3, 4, 0], [0, 4, 5, 3, 0, 3, 4, 0], [0, 0, 3, 4, 0, 5, 4, 0]]);
  const r = tonicNear(sf, minor, 62), l = r - 12, rh = [], lh = [], reach = L === 0 ? 4 : L === 1 ? 7 : 9;
  let step = pick([0, 2, 4]);
  prog.forEach((root, b) => {
    const rhythm = b === prog.length - 1 ? pick([[4], [2, 2], [1, 1, 2]]) : pick(RHYTHMS[L]);
    let at = b * 4;
    rhythm.forEach((dur, i) => {
      const strong = Number.isInteger(at) && (at - b * 4) % 2 === 0;
      if (b === prog.length - 1 && i === rhythm.length - 1) step = step > 3 ? 7 * (reach > 6 ? 1 : 0) : 0;
      else if (strong || dur >= 2) {                         // land on a chord tone nearby
        const tones = [...Array(reach + 1).keys()].filter(s => [0, 2, 4].includes(mod(s - root, 7)) && s !== step), near = tones.sort((x, y) => Math.abs(x - step) - Math.abs(y - step));
        if (b + i) step = near[rnd() < 0.7 ? 0 : Math.min(1, near.length - 1)] ?? step;
      } else step = Math.max(0, Math.min(reach, step + (rnd() < 0.5 ? 1 : -1) * (rnd() < 0.85 || L === 0 ? 1 : 2)));
      let m = scaleNote(r, sf, minor, step);
      if (minor && mod(step, 7) === 6) m++;
      rh.push([at, dur, m]); at += dur;
    });
    const bass = scaleNote(l, sf, minor, root > 3 ? root - 7 : root);
    if (L === 0) lh.push([b * 4, 4, bass]);
    else if (L < 3 || b === prog.length - 1) lh.push([b * 4, 2, bass], [b * 4 + 2, 2, bass + 7 - (mod(root, 7) === 6 ? 1 : 0)]);
    else for (let i = 0; i < 4; i++) lh.push([b * 4 + i, 1, scaleNote(l, sf, minor, (root > 3 ? root - 7 : root) + [0, 4, 2, 4][i])]);
  });
  return build({ id: `read-${level}-${seed}`, title: 'Fresh music', about: 'You have never seen this. Look at the key and the rhythm first, then play.', sf, minor, bpm: [66, 72, 76, 80][L], rh, lh, level: L + 1, kind: 'sight' });
}

/* --- singing ------------------------------------------------------------------- */

/** Vocal warm-ups as lists of [scale step or semitone, beats], sung on rising keys. */
export const VOICE_WARMUPS = [
  { id: 'five', title: 'Five steps', about: 'On “noo”, light and easy', syl: 'noo', line: [[0, 0.5], [2, 0.5], [4, 0.5], [5, 0.5], [7, 0.5], [5, 0.5], [4, 0.5], [2, 0.5], [0, 1.5]], rest: 0.5, bpm: 96 },
  { id: 'arp', title: 'Broken chord', about: 'On “mee”, up to the octave', syl: 'mee', line: [[0, 0.5], [4, 0.5], [7, 0.5], [12, 1], [7, 0.5], [4, 0.5], [0, 1.5]], rest: 1, bpm: 92 },
  { id: 'hold', title: 'Long notes', about: 'On “ah”, keep the line flat', syl: 'ah', line: [[0, 4], [2, 4], [4, 4]], rest: 2, bpm: 76 },
  { id: 'thirds', title: 'Thirds', about: 'On “la”, small clean jumps', syl: 'la', line: [[0, 0.5], [4, 0.5], [2, 0.5], [5, 0.5], [4, 0.5], [7, 0.5], [5, 0.5], [2, 0.5], [0, 2]], rest: 0, bpm: 88 },
];

/** A warm-up as a song, for a voice from `low` to `high`. */
export function voiceWarmup(id, low, high) {
  const w = VOICE_WARMUPS.find(x => x.id === id) || VOICE_WARMUPS[0], span = Math.max(...w.line.map(x => x[0])), len = w.line.reduce((a, x) => a + x[1], 0) + w.rest;
  const from = low + 3, rounds = Math.max(3, Math.min(id === 'hold' ? 3 : 7, high - 3 - span - from + 1)), notes = [], chords = [];
  const barLen = Math.ceil(len / 4) * 4;
  for (let r = 0; r < rounds; r++) {
    const root = from + (id === 'hold' ? r * 3 : r), start = 4 + r * (barLen + 4);
    chords.push({ beat: start - 4, dur: barLen + 4, root: mod(root, 12), quality: '', bass: mod(root, 12) });
    let at = start;
    for (const [s, d] of w.line) { notes.push({ beat: at, dur: d, midi: root + s, vel: 80, syl: w.syl + ' ' }); at += d; }
  }
  const song = finish({ id: 'voice-' + w.id, title: w.title, composer: 'Vocal warm-up', source: 'exercise', kind: 'voice', about: w.about, tempos: [{ beat: 0, bpm: w.bpm }], times: [{ beat: 0, num: 4, den: 4 }], keys: [{ beat: 0, sf: 0, minor: false }], parts: [{ role: 'rh', name: 'Voice', program: 0, notes }], chords });
  song.phraseBeats = barLen + 4;
  return song;
}
