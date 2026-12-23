/* The song model. Time is measured in beats, always quarter notes.

   Song = { id, title, composer, tempos:[{beat,bpm}], times:[{beat,num,den}], keys:[{beat,sf,minor}],
            parts:[{ name, role, program, notes:[{beat,dur,midi,vel,p?,syl?}] }], chords:[{beat,dur,root,quality,bass}],
            bars:[{beat,len,num,den,index}], end }
   role: 'rh' | 'lh' | 'other' | 'drums' */

import { pitch, parseChord, spell } from './theory.js';

const EPS = 1e-4;
export const near = (a, b, e = EPS) => Math.abs(a - b) < e;

/* --- compact notation ---------------------------------------------------------
   "c4:1 d4 e4:0.5 | [c4,e4,g4]:2 r:1 a4~ | a4:3"
   Durations in beats (1.5 or 1/3), carried over until changed. ~ ties into the same pitch. c4:0 is a grace note. */

function parsePitch(tok) {
  const m = /^([a-g])(##|#|bb|b|n)?(-?\d)$/.exec(tok);
  if (!m) throw new Error(`bad pitch "${tok}"`);
  return pitch(m[1], { '#': 1, '##': 2, b: -1, bb: -2 }[m[2]] || 0, Number(m[3]));
}

/** Parse notes. Returns { notes, bars: [beats per bar], end }. */
export function parseNotes(src, vel = 80) {
  const notes = [], bars = [];
  let dur = 1, beat = 0, barStart = 0, tied = new Map(), small = [];
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === '|') { bars.push(beat - barStart); barStart = beat; continue; }
    const [body, d] = tok.split(':');
    if (d === '0') { const p = parsePitch(body); small.push({ beat, dur: 1 / 8, midi: p.midi, vel, p, small: true }); continue; }
    if (small.length) { small.forEach((n, i) => { n.beat -= (small.length - i) / 8; }); notes.push(...small); small = []; }      // just before the note they lead to
    if (d) { const [n, of = 1] = d.split('/'); dur = n / of; }
    if (!(dur > 0)) throw new Error(`bad duration in "${tok}"`);
    if (body !== 'r') {
      const tie = body.endsWith('~'), names = body.replace('~', '').replace(/^\[|\]$/g, '').split(',');
      const next = new Map();
      for (const name of names) {
        const p = parsePitch(name), held = tied.get(p.midi);
        let n = held;
        if (held) held.dur += dur;
        else notes.push(n = { beat, dur, midi: p.midi, vel, p });
        if (tie) next.set(p.midi, n);
      }
      tied = next;
    } else tied = new Map();
    beat += dur;
  }
  if (beat - barStart > EPS) bars.push(beat - barStart);
  return { notes, bars, end: beat };
}

/** "C | G7:2 C:2 | Am" -> chords. A bar without durations shares its length evenly. */
export function parseChords(src, barLen, pickup = 0) {
  const chords = [];
  let beat = pickup;
  for (const bar of src.split('|')) {
    const toks = bar.trim().split(/\s+/).filter(Boolean);
    let at = beat;
    for (const tok of toks) {
      const [name, d] = tok.split(':');
      const dur = d ? Number(d) : barLen / toks.length;
      const last = chords[chords.length - 1];
      if (name === '%' && last) last.dur += dur;
      else if (name !== '-') chords.push({ beat: at, dur, ...parseChord(name) });
      at += dur;
    }
    beat += barLen;
  }
  return chords;
}

/** Hyphens and spaces split syllables, "_" holds the previous one over another note. */
export function layLyrics(notes, text) {
  const syls = [];
  for (const word of text.trim().split(/\s+/)) {
    if (word === '_') { syls.push(null); continue; }
    word.split('-').forEach((s, i, all) => { if (s) syls.push(s + (i < all.length - 1 ? '-' : ' ')); });
  }
  syls.forEach((s, i) => { if (notes[i] && s) notes[i].syl = s; });
  return syls.length;
}

/** Lay karaoke text events [{ beat, text }] under the melody. A word that goes on ends in a hyphen, as in `layLyrics`. */
export function attachLyrics(notes, events) {
  let k = 0;
  events.forEach((e, i) => {
    const text = e.text.replace(/[\\/\r\n]+/g, ' '), next = events[i + 1]?.text;
    if (!text.trim()) return;
    while (k + 1 < notes.length && Math.abs(notes[k + 1].beat - e.beat) <= Math.abs(notes[k].beat - e.beat)) k++;
    const n = notes[k];
    if (!n || Math.abs(n.beat - e.beat) > 0.35) return;
    const more = next !== undefined && !/^[\s\\/]/.test(next) && !/[\s\-]$/.test(text);
    n.syl = (n.syl ? n.syl.trimEnd() + ' ' : '') + text.trim() + (more ? '-' : ' ');
  });
  return notes;
}

export function barLines(times, end, pickup = 0) {
  const bars = [];
  if (pickup > EPS) bars.push({ beat: 0, len: pickup, num: times[0].num, den: times[0].den, index: 0 });
  let index = 1;
  times.forEach((t, i) => {
    const len = t.num * 4 / t.den, from = i ? t.beat : pickup;
    const stop = i + 1 < times.length ? times[i + 1].beat : Math.max(end, from + len);
    for (let b = from; b < stop - EPS; b += len) bars.push({ beat: b, len: Math.min(len, i + 1 < times.length ? stop - b : len), num: t.num, den: t.den, index: index++ });
  });
  return bars;
}

/** Fill in everything that can be derived. */
export function finish(song, pickup = 0) {
  for (const p of song.parts) p.notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  song.parts = song.parts.filter(p => p.notes.length);
  const last = song.parts.reduce((m, p) => p.notes.reduce((k, n) => Math.max(k, n.beat + n.dur), m), 0);
  song.bars = barLines(song.times, Math.max(last - 0.02, 0.5), pickup);
  const b = song.bars[song.bars.length - 1];
  song.end = Math.max(last, b.beat + b.len);
  song.pickup = pickup;
  return song;
}

/** Build a song from a library entry (see data/library.js). A hand with several voices is a list of them. */
export function fromLibrary(d) {
  const barLen = d.time[0] * 4 / d.time[1];
  const parts = [];
  let pickup = 0;
  for (const [role, name] of [['rh', 'Right hand'], ['lh', 'Left hand']]) {
    if (!d[role]) continue;
    const voices = [].concat(d[role]).map(v => parseNotes(v, role === 'rh' ? 86 : 66)), barLens = voices[0].bars;
    if (role === 'rh') pickup = barLens[0] < barLen - EPS ? barLens[0] : 0;
    parts.push({ name, role, program: 0, notes: voices.flatMap(v => v.notes), barLens });
  }
  if (d.lyrics) layLyrics(parts[0].notes, d.lyrics);
  return finish({
    id: d.id, title: d.title, composer: d.composer, level: d.level, source: 'library', style: d.style, about: d.about, sing: !!d.sing, canon: d.canon, lang: d.lang,
    tempos: [{ beat: 0, bpm: d.bpm }], times: [{ beat: 0, num: d.time[0], den: d.time[1] }],
    keys: (Array.isArray(d.key) ? d.key : [d.key]).map(k => ({ beat: k.bar ? pickup + (k.bar - 1) * barLen : 0, sf: k.sf, minor: !!k.minor })),
    parts, chords: d.chords ? parseChords(d.chords, barLen, pickup) : null,
  }, pickup);
}

/* --- lookups ------------------------------------------------------------------ */

export function activeAt(list, beat) {
  let cur = list[0];
  for (const e of list) { if (e.beat <= beat + EPS) cur = e; else break; }
  return cur;
}
export const keyAt = (song, beat) => activeAt(song.keys, beat);
export function barAt(song, beat) {
  const { bars } = song;
  let lo = 0, hi = bars.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].beat <= beat + EPS) lo = m; else hi = m - 1; }
  return lo;
}

/** Seconds from the start for a beat at normal speed, and back. */
export function beatToSec(song, beat) {
  let t = 0;
  const T = song.tempos;
  for (let i = 0; i < T.length; i++) {
    const from = i ? T[i].beat : 0, to = i + 1 < T.length ? T[i + 1].beat : Infinity;
    if (beat <= to || to === Infinity) return t + (beat - from) * 60 / T[i].bpm;
    t += (to - from) * 60 / T[i].bpm;
  }
  return t;
}
export function secToBeat(song, sec) {
  let t = 0;
  const T = song.tempos;
  for (let i = 0; i < T.length; i++) {
    const from = i ? T[i].beat : 0, to = i + 1 < T.length ? T[i + 1].beat : Infinity;
    const span = (to - from) * 60 / T[i].bpm;
    if (sec < t + span) return from + (sec - t) * T[i].bpm / 60;
    t += span;
  }
  return 0;
}

/** Notes of the practised parts grouped into the moments at which the player acts. Grace notes go into `small` of the moment they lead to. */
export function toSteps(notes, from = -Infinity, to = Infinity) {
  const steps = [];
  let small = [];
  for (const n of notes.slice().sort((a, b) => a.beat - b.beat || a.midi - b.midi)) {
    if (n.small) { small.push(n); continue; }
    if (n.beat < from - EPS || n.beat >= to - EPS) continue;
    const s = steps[steps.length - 1];
    if (s && n.beat - s.beat < 0.06) { if (!s.notes.some(x => x.midi === n.midi)) s.notes.push(n); }
    else { steps.push({ beat: n.beat, notes: [n], small: small.filter(x => n.beat - x.beat < 0.5) }); small = []; }
  }
  return steps;
}

/** The singable line: the top note at every moment, with overlaps cut. */
export function skyline(notes) {
  const out = [];
  for (const s of toSteps(notes)) {
    const n = s.notes.reduce((a, b) => (b.midi > a.midi ? b : a));
    const prev = out[out.length - 1];
    if (prev && prev.beat + prev.dur > n.beat + EPS) {
      if (prev.midi > n.midi + 2 && prev.beat + prev.dur > n.beat + n.dur + EPS) continue;     // held melody over moving inner notes
      prev.dur = n.beat - prev.beat;
    }
    out.push({ ...n });
  }
  return out;
}

export function spelled(n, key, next) {
  if (n.p) return n.p;
  const d = next ? next.midi - n.midi : 0;
  return spell(n.midi, key.sf, key.minor, d === 1 ? 1 : d === -1 ? -1 : 0);
}
