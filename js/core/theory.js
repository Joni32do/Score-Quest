/* Pitches, keys and chords. */

export const SH = '♯', FL = '♭';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mod = (a, n) => ((a % n) + n) % n;
export const LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'b'];
export const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export const midiToFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
export const freqToMidi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
export const isBlack = m => [1, 3, 6, 8, 10].includes(mod(m, 12));
export const accidental = a => (a > 0 ? SH.repeat(a) : FL.repeat(-a));

/* --- keys: `sf` counts sharps (positive) or flats (negative) --------------- */

const FIFTHS = ['f', 'c', 'g', 'd', 'a', 'e', 'b'];      // line of fifths, position -1 is F

export function keyAlterations(sf) {
  const alt = {};
  for (let i = 0; i < sf; i++) alt[FIFTHS[i]] = 1;
  for (let i = 0; i < -sf; i++) alt[FIFTHS[6 - i]] = -1;
  return alt;
}
export const tonicPc = (sf, minor) => mod(sf * 7 + (minor ? 9 : 0), 12);

/** Key signature for a tonic pitch class; six flats rather than six sharps, five flats rather than seven sharps. */
export function sfOf(tonic, minor) {
  const sf = mod((minor ? tonic + 3 : tonic) * 7, 12);
  return sf >= 6 ? sf - 12 : sf;
}

/** Name for a pitch class inside a key, chosen on the line of fifths: B flat in F major, A sharp in B minor. */
export function spellPc(pc, sf = 0, minor = false, lean = 0) {
  const low = minor ? sf - 2 : sf - 3;                   // chromatic notes: mostly b7 b3 / #4 #1 #5
  let pos = low + mod(pc * 7 - low, 12);
  const diatonic = pos >= sf - 1 && pos <= sf + 5;
  if (!diatonic && lean > 0 && pos < sf - 1) pos += 12;  // moving up: write a sharp
  if (!diatonic && lean < 0 && pos > sf + 5) pos -= 12;  // moving down: write a flat
  let alter = Math.floor((pos + 1) / 7);
  if (Math.abs(alter) > 1) { pos += alter > 0 ? -12 : 12; alter = Math.floor((pos + 1) / 7); }
  return { letter: FIFTHS[mod(pos + 1, 7)], alter };
}
export function pcName(pc, sf = 0, minor = false) {
  const { letter, alter } = spellPc(mod(pc, 12), sf, minor);
  return letter.toUpperCase() + accidental(alter);
}
export const keyName = (sf, minor) => pcName(tonicPc(sf, minor), sf, minor) + (minor ? ' minor' : ' major');

/** Full spelling of a MIDI note. `lean` is +1 / -1 when the melody moves up / down a half step from here. */
export function spell(midi, sf = 0, minor = false, lean = 0) {
  const { letter, alter } = spellPc(mod(midi, 12), sf, minor, lean);
  return pitch(letter, alter, Math.round((midi - alter - LETTER_PC[LETTERS.indexOf(letter)]) / 12) - 1);
}
/** `dia` counts staff steps: 7 per octave, C4 = 28. */
export function pitch(letter, alter, oct) {
  const li = LETTERS.indexOf(letter);
  return { letter, alter, oct, dia: oct * 7 + li, midi: (oct + 1) * 12 + LETTER_PC[li] + alter };
}
export const pitchName = (p, octave = true) => p.letter.toUpperCase() + accidental(p.alter) + (octave ? p.oct : '');
export const midiName = (m, sf = 0, minor = false, octave = true) => pitchName(spell(Math.round(m), sf, minor), octave);
/** Name of a key that was pressed or sung, not read: white keys are plain letters, so nobody meets an E sharp in A major. */
export const keyLabel = (m, sf = 0, minor = false, octave = true) => (isBlack(Math.round(m)) ? midiName(m, sf, minor, octave) : midiName(m, 0, false, octave));

export const INTERVALS = ['unison', 'minor second', 'major second', 'minor third', 'major third', 'perfect fourth', 'tritone',
  'perfect fifth', 'minor sixth', 'major sixth', 'minor seventh', 'major seventh', 'octave'];

/* --- chords ----------------------------------------------------------------- */

export const CHORDS = {
  '':     { pcs: [0, 4, 7], word: 'major' },
  m:      { pcs: [0, 3, 7], word: 'minor' },
  7:      { pcs: [0, 4, 7, 10], word: 'dominant seventh' },
  maj7:   { pcs: [0, 4, 7, 11], word: 'major seventh' },
  m7:     { pcs: [0, 3, 7, 10], word: 'minor seventh' },
  dim:    { pcs: [0, 3, 6], word: 'diminished' },
  dim7:   { pcs: [0, 3, 6, 9], word: 'diminished seventh' },
  m7b5:   { pcs: [0, 3, 6, 10], word: 'half-diminished' },
  aug:    { pcs: [0, 4, 8], word: 'augmented' },
  sus4:   { pcs: [0, 5, 7], word: 'suspended' },
  sus2:   { pcs: [0, 2, 7], word: 'suspended' },
  6:      { pcs: [0, 4, 7, 9], word: 'added sixth' },
};
export const chordPcs = c => CHORDS[c.quality].pcs.map(p => mod(p + c.root, 12));

export function parseChord(text) {
  const m = /^([A-G])(#|b)?([^/]*)(?:\/([A-G])(#|b)?)?$/.exec(text);
  if (!m || !(m[3] in CHORDS)) throw new Error('bad chord ' + text);
  const pc = (l, a) => mod(LETTER_PC[LETTERS.indexOf(l.toLowerCase())] + (a === '#' ? 1 : a === 'b' ? -1 : 0), 12);
  const root = pc(m[1], m[2]);
  return { root, quality: m[3], bass: m[4] ? pc(m[4], m[5]) : root };
}
/** Major chords from outside the key are written with a flat, such as E flat in G major, except on the raised fourth. */
const chordRoot = ({ root, quality }, sf, minor) => { const { letter, alter } = spellPc(mod(root, 12), sf, minor, /^(?:m(?!aj)|dim)/.test(quality) || mod(root - sf * 7, 12) === 6 ? 0 : -1); return letter.toUpperCase() + accidental(alter); };
export function chordName(c, sf = 0, minor = false) {
  if (!c) return '';
  const q = c.quality.replace('b5', FL + '5').replace(/^dim$/, '°').replace(/^dim7$/, '°7').replace(/^aug$/, '+');
  const slash = c.bass !== undefined && c.bass !== c.root ? '/' + pcName(c.bass, sf, minor) : '';
  return chordRoot(c, sf, minor) + q + slash;
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJOR_DEGREES = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const MINOR_DEGREES = [[0, 0], [1, -1], [1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [4, 0], [5, 0], [5, 1], [6, 0], [6, 1]];

/** Roman numeral of a chord in a key. `next` helps to recognise secondary dominants such as V7/V. */
export function romanNumeral(c, sf, minor, next = null) {
  const tonic = tonicPc(sf, minor), rel = mod(c.root - tonic, 12);
  const dominantish = c.quality === '7' || (c.quality === '' && next);
  if (dominantish && next && rel !== 7 && mod(c.root - next.root, 12) === 7 && next.root !== tonic && !(isDiatonic(c, sf, minor) && c.quality !== '7')) {
    const target = romanNumeral({ ...next, bass: next.root }, sf, minor).replace(/[^ivIV♯♭]/g, '');
    return 'V' + (c.quality === '7' ? '7' : '') + '/' + target;
  }
  const [deg, alt] = (minor ? MINOR_DEGREES : MAJOR_DEGREES)[rel];
  const small = ['m', 'm7', 'dim', 'dim7', 'm7b5'].includes(c.quality);
  let s = accidental(minor && deg === 6 && alt === 1 && small ? 0 : alt) + (small ? NUMERALS[deg].toLowerCase() : NUMERALS[deg]);
  s += { 7: '7', maj7: 'maj7', m7: '7', dim: '°', dim7: '°7', m7b5: 'ø7', aug: '+', sus4: 'sus4', sus2: 'sus2', 6: '6' }[c.quality] || '';
  return s;
}
export function scalePcs(sf, minor) {
  const t = tonicPc(sf, minor);
  return (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map(p => mod(p + t, 12));
}
export function isDiatonic(c, sf, minor) {
  const scale = scalePcs(sf, minor);
  if (minor) scale.push(mod(tonicPc(sf, minor) + 11, 12));   // the raised 7th is normal in minor
  return chordPcs(c).every(p => scale.includes(p));
}
/** What a chord does in its key: home, away (prepares), tension (wants home) or colour (from outside). */
export function chordRole(c, sf, minor) {
  if (!isDiatonic(c, sf, minor)) return 'colour';
  const rel = mod(c.root - tonicPc(sf, minor), 12);
  if (rel === 7 || rel === 11) return minor && c.quality === 'm' ? 'away' : 'tension';
  if (rel === 0) return 'home';
  return 'away';
}
