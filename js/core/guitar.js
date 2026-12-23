/* The guitar: which finger goes where, how a chord is strummed, and which key is the easiest.
   Strings run from the low E to the high E. Frets: null = not played, 0 = open. Fingers: 1 index, 2 middle, 3 ring, 4 little. */

import { CHORDS, FL, SH, chordName, mod, sfOf, tonicPc } from './theory.js';
import { beatToSec } from './song.js';

export const TUNING = [40, 45, 50, 55, 59, 64];

/** Chords that only turn up in tabs. The fifth may be left out if there are more than three notes. */
const MORE = {
  5: [0, 7], add9: [0, 4, 7, 2], madd9: [0, 3, 7, 2], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 2], 9: [0, 4, 7, 10, 2], m9: [0, 3, 7, 10, 2], maj9: [0, 4, 7, 11, 2], 11: [0, 7, 10, 5], m11: [0, 3, 7, 10, 5], 13: [0, 4, 7, 10, 9],
  mmaj7: [0, 3, 7, 11], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 2], '7b5': [0, 4, 6, 10], '7#5': [0, 4, 8, 10], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3], b5: [0, 4, 6], maj7s4: [0, 5, 7, 11],
};
export const isKind = q => q in CHORDS || q in MORE;
export const kindPcs = q => CHORDS[q]?.pcs || MORE[q];
/** The notes of a chord as pitch classes, the root first. */
export const soundsOf = c => kindPcs(c.quality).map(p => mod(p + c.root, 12));

/* --- fingers ------------------------------------------------------------------------------ */

/** What everybody learns first: frets and fingers by root (C = 0) and kind of chord. */
const OPEN = {
  '': { 0: 'x32010 032010', 2: 'xx0232 000132', 4: '022100 023100', 5: 'xx3211 003211', 7: '320003 210003', 9: 'x02220 001230' },
  7: { 0: 'x32310 032410', 2: 'xx0212 000213', 4: '020100 020100', 7: '320001 320001', 9: 'x02020 002030', 11: 'x21202 021304' },
  m: { 2: 'xx0231 000231', 4: '022000 023000', 9: 'x02210 002310' },
  m7: { 2: 'xx0211 000211', 4: '020000 020000', 9: 'x02010 002010' },
  maj7: { 0: 'x32000 032000', 2: 'xx0222 000123', 4: '021100 031200', 5: 'xx3210 003210', 7: '320002 320001', 9: 'x02120 002130' },
  sus4: { 0: 'x33011 034011', 2: 'xx0233 000134', 4: '022200 023400', 7: '330013 230014', 9: 'x02230 001230' },
  sus2: { 2: 'xx0230 000130', 5: 'xx3011 003011', 7: '300033 200034', 9: 'x02200 001200' },
  6: { 0: 'x32210 042310', 2: 'xx0202 000102', 4: '022120 023140', 5: 'xx3231 003241', 7: '320000 320000', 9: 'x02222 001111' },
  dim: { 2: 'xx0131 000131', 9: 'x0121x 001320' },
  dim7: { 2: 'xx0101 000102' },
  m7b5: { 2: 'xx0111 000111', 9: 'x0101x 001020' },
  aug: { 0: 'x32110 032110', 1: 'x43221 043221', 2: 'xx0332 000231', 3: 'xx1003 001004', 4: '032110 032110', 5: 'xx3221 004231', 6: 'xx4332 004231', 7: '321003 321004', 8: '43211x 432110', 9: 'x03221 004231', 10: 'x10332 010342', 11: 'x21003 021004' },
  add9: { 0: 'x32033 021034', 7: '300203 200104' },
  5: { 2: 'xx023x 000130', 4: '022xxx 012000', 9: 'x022xx 001200' },
  '7sus4': { 2: 'xx0213 000213', 4: '020200 020300', 9: 'x02030 002030' },
  m9: { 4: '020002 010002' },
};
/** Shapes that move along the neck, written at fret 1. The number is the note of the open string that carries the root. */
const MOVE = {
  '': [[4, '133211 134211'], [9, 'x13331 012341'], [2, 'xx1343 001243']],
  7: [[4, '131211 131211'], [9, 'x13131 013141'], [2, 'xx1323 001324']],
  m: [[4, '133111 134111'], [9, 'x13321 013421'], [2, 'xx1342 001342']],
  m7: [[4, '131111 131111'], [9, 'x13121 013121'], [2, 'xx1322 001322']],
  maj7: [[4, '132211 142311'], [9, 'x13231 013241'], [2, 'xx1333 001333']],
  sus4: [[4, '133311 123411'], [9, 'x13341 012341'], [2, 'xx1344 001344']],
  sus2: [[9, 'x13311 013411'], [2, 'xx1341 001341']],
  6: [[9, 'x13333 013333'], [2, 'xx1313 001314']],
  dim: [[9, 'x1232x 012430'], [2, 'xx1242 001243']],
  dim7: [[2, 'xx1212 001324']],
  m7b5: [[9, 'x1212x 013240'], [2, 'xx1222 001234']],
  5: [[4, '133xxx 134000'], [9, 'x133xx 013400']],
};
const read = (text, up = 0) => { const [f, g] = text.split(' '); return { frets: [...f].map(c => (c === 'x' ? null : Number(c) + up)), fingers: [...g].map(Number) }; };

/** Which finger goes where, one per fret from the thumb side to the thin strings, and how hard that is. Null if four fingers are not enough. */
function grip(frets) {
  const on = frets.flatMap((f, i) => (f === null ? [] : [{ f, i }])), down = on.filter(x => x.f > 0), base = Math.min(...down.map(x => x.f)), first = down.filter(x => x.f === base), from = first[0]?.i, to = first[first.length - 1]?.i;
  const barre = first.length > 1 && frets.slice(from, to + 1).every(f => f !== null && f >= base), used = down.length - (barre ? first.length - 1 : 0), reach = down.length ? Math.max(...down.map(x => x.f)) - base : 0;
  if (used > 4 || reach > 3 || on.length < 3) return null;
  const fingers = [0, 0, 0, 0, 0, 0], rest = (barre ? down.filter(x => x.f > base) : down).sort((a, b) => a.f - b.f || a.i - b.i);
  if (barre) for (const x of first) fingers[x.i] = 1;
  let next = barre ? 2 : 1;
  rest.forEach((x, k) => { const finger = Math.max(next, Math.min(x.f - base + 1, 4 - (rest.length - 1 - k))); fingers[x.i] = finger; next = finger + 1; });
  const gaps = frets.slice(on[0].i).filter(f => f === null).length;
  return { frets, fingers, cost: 0.6 * used + (barre ? 1 + 0.25 * (to - from) : 0) + 0.7 * Math.max(0, reach - 1) + 1.2 * gaps + 0.9 * (6 - on.length) + (down.length ? 0.5 * (base - 1) : 0) };
}
/** Does it sound right? The wanted bass is the lowest note and on the lowest string, nothing is wrong, and only a fifth may be missing. */
function sounds(frets, root, pcs, bass) {
  const notes = frets.flatMap((f, i) => (f === null ? [] : [TUNING[i] + f])), all = pcs.map(p => mod(p + root, 12)), heard = new Set(notes.map(m => m % 12)), low = Math.min(...notes);
  return low % 12 === bass && notes[0] === low && all.every((p, i) => heard.has(p) || (pcs[i] === 7 && pcs.length > 3)) && [...heard].every(p => p === bass || all.includes(p));
}
const better = (a, b) => (!b || (a && a.cost < b.cost - 1e-9) ? a || b : b);
/** The usual shape with another bass note below it, as in G/B. */
function withBass(shape, root, pcs, bass) {
  let best = null;
  for (let s = 0; s < 4; s++) for (let f = 0; f < 6; f++) {
    if ((TUNING[s] + f) % 12 !== bass) continue;
    const frets = shape.frets.map((x, i) => (i < s ? null : i === s ? f : x));
    if (sounds(frets, root, pcs, bass)) best = better(grip(frets), best);
  }
  return best;
}
/** Any shape in the first frets, for chords that are in no beginner's book. */
function search(root, pcs, bass) {
  const ok = new Set([bass, ...pcs.map(p => mod(p + root, 12))]), frets = [];
  let best = null;
  const pick = (base, i) => {
    if (i === 6) { if (sounds(frets, root, pcs, bass)) best = better(grip(frets.slice()), best); return; }
    for (const f of [null, 0, base, base + 1, base + 2, base + 3]) if (f === null || ok.has((TUNING[i] + f) % 12)) { frets.push(f); pick(base, i + 1); frets.pop(); }
  };
  for (let base = 1; base <= 8; base++) pick(base, 0);
  return best;
}

const known = new Map();
/** The easiest way to hold a chord: { frets, fingers, barre, hard }. Null for a kind of chord nobody has heard of. `bass` only if it is not the root. */
export function hold({ root, quality, bass = root }) {
  root = mod(root, 12); bass = mod(bass, 12);
  const key = `${root} ${quality} ${bass}`;
  if (!known.has(key)) known.set(key, isKind(quality) ? find(root, quality, bass) : null);
  return known.get(key);
}
function find(root, quality, bass) {
  let best = null;
  if (bass !== root) best = withBass(hold({ root, quality }), root, kindPcs(quality), bass);
  else if (OPEN[quality]?.[root]) best = { ...read(OPEN[quality][root]), open: true };
  else if (quality === 'dim7') { const up = mod(root - 2, 3); best = up ? read(MOVE.dim7[0][1], up - 1) : read(OPEN.dim7[2]); }      // the same every three frets
  else for (const [string, text] of MOVE[quality] || []) { const fret = mod(root - string, 12); if (fret && (!best || fret < best.at)) best = { ...read(text, fret - 1), at: fret }; }
  best ||= search(root, kindPcs(quality), bass);
  if (!best) return null;
  const { frets, fingers } = best;
  let barre = null;
  for (const k of [1, 2, 3, 4]) { const s = fingers.flatMap((f, i) => (f === k ? [i] : [])); if (s.length > 1) barre = { fret: frets[s[0]], from: s[0], to: s[s.length - 1], finger: k }; }
  const wide = barre ? barre.to - barre.from : 0, plain = ['', '7', 'm'].includes(quality);
  return { frets, fingers, barre, hard: (wide > 2 ? 4 : wide ? 1 : 0) + (best.open ? 0 : 1) + (plain ? 0 : 0.5) };
}
/** Where a finger lies: { fret, from, to }, or null. */
export function lies({ frets, fingers }, finger) { const s = fingers.flatMap((f, i) => (f === finger ? [i] : [])); return s.length ? { fret: frets[s[0]], from: s[0], to: s[s.length - 1] } : null; }
/** The first fret of the picture. */
export const lowest = ({ frets }) => { const on = frets.filter(f => f > 0); return Math.max(...on, 0) <= 4 ? 1 : Math.min(...on); };

/* --- the easiest key ------------------------------------------------------------------------- */

/** How hard it is to play these chords `down` half steps lower. Every hard chord counts, long ones more. */
function effort(chords, down) {
  const all = chords.reduce((a, c) => a + c.dur, 0) || 1, kinds = new Map();
  for (const c of chords) { const k = `${c.root} ${c.quality} ${c.bass}`; kinds.set(k, { ...c, dur: (kinds.get(k)?.dur || 0) + c.dur }); }
  let sum = 0;
  for (const c of kinds.values()) sum += hold({ ...c, root: c.root - down, bass: (c.bass ?? c.root) - down }).hard * (0.35 + c.dur / all);
  return sum;
}
const easiest = (chords, from, to, price) => { let best = null; for (let n = from; n <= to; n++) { const cost = effort(chords, n) + price * Math.abs(n); if (!best || cost < best.cost - 1e-9) best = { n, cost }; } return best.n; };
/** The fret for a capo with which the song keeps its key and gets easy. */
export const capoFor = chords => easiest(chords, 0, 7, 0.12);
/** Half steps down (or up, if negative) to the easiest key without a capo. */
export const easyKey = chords => easiest(chords, -6, 5, 0.03);

const PLAIN = { maj7: '', 6: '', sus4: '', sus2: '', aug: '', add9: '', 69: '', maj9: '', b5: '', maj7s4: '', m7: 'm', m6: 'm', m9: 'm', m11: 'm', madd9: 'm', mmaj7: 'm' };
/** The chord everybody learns first in place of this one: major, minor or seventh. Null if it only colours the chord around it. */
function plain({ root, quality }, last, next) {
  if (quality === 'm7b5') return { root: root + 3, quality: 'm' };
  if (quality === 'dim' || quality === 'dim7') {                            // G♯°7 before Am is an E7 without its root
    const from = [0, 3, 6, 9].slice(0, quality === 'dim' ? 1 : 4).map(k => mod(root - 4 + k, 12)), goal = next && mod(next.root, 12);
    const to = from.find(r => mod(r + 5, 12) === goal);
    return to === undefined && last ? null : { root: to ?? from[0], quality: '7' };
  }
  return { root, quality: PLAIN[quality] ?? (['', 'm', '7'].includes(quality) ? quality : kindPcs(quality)?.includes(10) ? '7' : '') };
}
/**
 * The same song with easy chords, and with time to change them. Where they come faster than every `shortest` beats, the one that
 * fits best takes the whole bar or half of it. `tune`: the notes that are sung. `every` keeps the number of the chords, for tabs.
 */
export function easy(chords, { bars = [], tune = [], shortest = 1, every = false } = {}) {
  if (every) return chords.map((c, i) => { const p = plain(c, null, chords[i + 1]); return { beat: c.beat, dur: c.dur, ...p, root: mod(p.root, 12), bass: mod(p.root, 12) }; });
  const out = [], add = (beat, dur, c) => { const last = out[out.length - 1]; if (last && last.root === c.root && last.quality === c.quality) last.dur = beat + dur - last.beat; else out.push({ beat, dur, root: c.root, quality: c.quality, bass: c.root }); };
  const list = [];
  chords.forEach((c, i) => {
    const p = plain(c, list[list.length - 1], chords[i + 1]), last = list[list.length - 1];
    if (!p) last.dur += c.dur; else { p.root = mod(p.root, 12); if (last && last.root === p.root && last.quality === p.quality) last.dur = c.beat + c.dur - last.beat; else list.push({ ...p, beat: c.beat, dur: c.dur }); }
  });
  if (!list.some(c => c.dur < shortest - 1e-6) || !bars.length) { for (const c of list) add(c.beat, c.dur, c); return out; }
  for (const bar of bars) {
    const n = bar.num % 2 || bar.len / 2 < shortest - 1e-6 || bar.index === 0 ? 1 : 2, size = bar.len / n;
    for (let k = 0; k < n; k++) {
      const from = bar.beat + k * size, to = from + size, here = list.filter(c => c.beat < to - 1e-3 && c.beat + c.dur > from + 1e-3), part = c => Math.min(to, c.beat + c.dur) - Math.max(from, c.beat);
      if (!here.some(c => c.dur < shortest - 1e-6)) { for (const c of here) add(Math.max(from, c.beat), part(c), c); continue; }
      const sung = tune.filter(t => t.beat < to - 1e-3 && t.beat + t.dur > from + 1e-3), after = list.find(c => c.beat >= to - 1e-3), at = here[0];
      let best = null;
      for (const c of here) {
        const pcs = soundsOf(c), length = here.filter(x => x.root === c.root && x.quality === c.quality).reduce((a, x) => a + part(x), 0) / size;
        const fits = sung.reduce((a, t) => a + (pcs.includes(t.midi % 12) ? 1 : 0) * (Math.min(to, t.beat + t.dur) - Math.max(from, t.beat)) * (Math.abs(t.beat - from) < 1e-3 ? 1.5 : 1), 0) / size;
        const score = fits + 0.8 * length + (c === at ? 0.25 : 0) + (after && mod(c.root - after.root, 12) === 7 && c.quality !== 'm' ? 0.2 : 0);
        if (!best || score > best.score + 1e-9) best = { c, score };
      }
      add(from, size, best.c);
    }
  }
  return out;
}

const HOMELY = { ['F' + FL]: 'E', ['C' + FL]: 'B', ['E' + SH]: 'F', ['B' + SH]: 'C' };
/** On the guitar E flat's neighbour is E, never F flat. */
const homely = name => name.replace(/[FC]♭|[EB]♯/g, x => HOMELY[x]);
/**
 * The chords of a song as they are held: neighbours that are the same become one. `down`: half steps between what is written and
 * what is held. `slash` keeps the bass notes, which are meant for the guitar only in tabs. `every` keeps each chord as it is written.
 */
export function shapes(chords, { sf = 0, minor = false, down = 0, slash = false, every = false } = {}) {
  const key = keyBelow(sf, minor, down), out = [];
  chords.forEach((c, i) => {
    const last = out[out.length - 1], known = isKind(c.quality), root = mod(c.root - down, 12), bass = slash ? mod((c.bass ?? c.root) - down, 12) : root;
    const name = !known ? null : !down && c.label ? c.label : homely(chordName({ root, bass, quality: c.quality }, key, minor));
    if (!every && (!known || last?.name === name)) { if (last) last.dur = c.beat + c.dur - last.beat; return; }
    out.push({ beat: c.beat, dur: c.dur, name, root, quality: c.quality, bass, hold: hold({ root, quality: c.quality, bass }), i });
  });
  return out;
}
/** The key signature `down` half steps lower. */
export const keyBelow = (sf, minor, down) => (mod(down, 12) ? sfOf(mod(tonicPc(sf, minor) - down, 12), minor) : sf);

/**
 * How a song is played on the guitar. `down`: half steps from what is written to what is held; `capo`: its fret, which lifts all that sounds.
 * Without `down` a song goes into the easiest key, and a tab stays as it is written. `all`: with all its chords instead of the easy ones.
 * `key`: it must sound that many half steps higher than written, because somebody sings it. Then a capo makes it easy.
 */
export function part(song, chords, tune = [], { down = null, capo = null, all = null, key = null } = {}) {
  const tab = song.source === 'tab', k = song.keys[0], bar = song.bars[song.pickup ? 1 : 0] || song.bars[0], secs = beatToSec(song, bar.beat + 1) - beatToSec(song, bar.beat);
  const list = all ?? tab ? chords : easy(chords, { every: tab, bars: song.bars, tune, shortest: Math.max(1, 0.9 / secs) });
  const known = list.filter(c => isKind(c.quality));
  if (key !== null) { capo ??= capoFor(known.map(c => ({ ...c, root: c.root + key, bass: (c.bass ?? c.root) + key }))); down = capo - key; }
  capo ??= tab ? song.capo : 0; down ??= tab ? 0 : easyKey(known);
  return { down, capo, key: capo - down, chords: list, shapes: shapes(list, { sf: k.sf, minor: k.minor, down, slash: tab, every: tab }), sf: keyBelow(k.sf, k.minor, down - capo), minor: k.minor };
}
/** The different chords, in the order in which they come. */
export const different = shapes => [...new Map(shapes.map(c => [c.name, c])).values()];
/** A full barre chord: all fingers at work, and the first one across the neck. */
export const isHard = c => c.hold.hard >= 4;
/** How hard a song is on the guitar, from 1 to about 10: the number of its chords, how hard they are to hold, and how fast they change. */
export function levelOf(shapes, seconds) {
  const all = different(shapes), rate = 60 * shapes.length / seconds;
  return Math.round(10 * (0.7 + 0.5 * all.length + 0.4 * all.reduce((a, c) => a + Math.max(0, c.hold.hard - 1), 0) + 0.07 * Math.max(0, rate - 20))) / 10;
}

/* --- the right hand ------------------------------------------------------------------------------ */

/** Which strings sound, from low to high. */
export const strings = ({ frets }) => frets.flatMap((f, i) => (f === null ? [] : [i]));

/**
 * What the app plays on the guitar: a bass note and strums, or single strings one after the other for quiet songs.
 * `bars` as in the song, `capo` in frets. The events also carry the string, so that it can be seen to move.
 */
export function strum(bars, chords, { capo = 0, style = 'folk', end = Infinity } = {}) {
  const out = [], quiet = style === 'lullaby' || style === 'strings', chordAt = beat => chords.find(c => c.beat <= beat + 1e-4 && c.beat + c.dur > beat + 1e-4);
  const hit = (beat, dur, c, list, vel, gap = 0.012) => list.forEach((s, k) => out.push({ inst: 'guitar', bus: 'band', beat: beat + k * gap, dur, midi: TUNING[s] + capo + c.hold.frets[s], vel: Math.round(vel * (k ? 0.86 : 1)), string: s }));
  for (const [i, bar] of bars.entries()) {
    const six = bar.den === 8, step = six || quiet ? 0.5 : 1, last = i === bars.length - 1, full = bar.num * 4 / bar.den, skipped = full - bar.len;
    for (let at = 0; at < bar.len - 1e-3; at += step) {
      const beat = bar.beat + at, c = chordAt(beat);
      if (!c || beat >= end) continue;
      const on = strings(c.hold), [low] = on, high = on.slice(-3), fresh = Math.abs(c.beat - beat) < 1e-3, k = Math.round((at + (bar.index ? 0 : skipped)) / step);
      if (last && (at === 0 || fresh)) { hit(beat, Math.min(4, bar.beat + bar.len - beat), c, on, 78, 0.05); continue; }                       // the end rings
      if (last) continue;
      if (six || quiet) {
        const per = six ? 6 : bar.num * 2, turn = [null, 0, 1, 2, 1, 0, 1, 2][k % per % 8];
        if (k % per === 0 || fresh || turn === null) hit(beat, 2, c, [low], 84); else hit(beat, 1.4, c, [high[turn % high.length]], 62);
      } else {
        const b = k % bar.num;
        if (b === 0 || (bar.num === 4 && b === 2 && !fresh && style !== 'swing')) hit(beat, 1.6, c, [b && on[1] !== undefined ? on[1] : low], 86);
        else hit(beat, 0.95, c, fresh ? on : on.slice(1).slice(-4), b % 2 ? 64 : 58);
        if (bar.num === 4 && b % 2 === 1 && beat + 0.5 < bar.beat + bar.len - 1e-3 && (style === 'pop' || style === 'folk')) { const up = chordAt(beat + 0.5); if (up === c) hit(beat + 0.5, 0.45, c, high.slice().reverse(), 42, 0.008); }
      }
    }
  }
  // A string can only ring until it is touched again.
  const free = new Map();
  for (const e of out.sort((a, b) => b.beat - a.beat)) { const next = free.get(e.string); if (next !== undefined) e.dur = Math.min(e.dur, next - e.beat); free.set(e.string, e.beat); }
  return out.reverse();
}
