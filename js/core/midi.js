/* Standard MIDI files: reading and writing. */

import { finish, near } from './song.js';
import { clamp } from './theory.js';

const MAX_BEATS = 24000, MAX_NOTES = 60000, MAX_BARS = 4000;           // beyond that a file is damaged, or no song

const text = (b, p, n) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(p, p + n)); } catch { return new TextDecoder('latin1').decode(b.subarray(p, p + n)); } };

/** Low-level read: tracks with absolute times in beats. */
export function readMidi(buffer) {
  const b = new Uint8Array(buffer), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 0;
  if (text(b, 0, 4) === 'RIFF') p = 20;                          // .rmi wrapper
  if (b.length < p + 14 || text(b, p, 4) !== 'MThd') throw new Error('This is not a MIDI file.');
  const headLen = dv.getUint32(p + 4), count = dv.getUint16(p + 10), division = dv.getUint16(p + 12);
  p += 8 + headLen;
  if (division & 0x8000) throw new Error('This MIDI file uses film timecode instead of beats, which is not supported.');
  if (!division) throw new Error('This MIDI file has no valid timing.');
  const tempos = [], times = [], keys = [], tracks = [];
  let title = '';
  for (let ti = 0; ti < count && p + 8 <= b.length; ti++) {
    const id = text(b, p, 4), len = dv.getUint32(p + 4);
    p += 8;
    const end = Math.min(b.length, p + len);
    if (id !== 'MTrk') { p = end; ti--; continue; }
    const track = { name: '', notes: [], lyrics: [], programs: {} }, open = new Map();
    let tick = 0, status = 0;
    const vlq = () => { let v = 0; for (let i = 0; i < 4 && p < end; i++) { const c = b[p++]; v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) break; } return v; };
    while (p < end) {
      tick += vlq();
      const beat = tick / division;
      if (b[p] & 0x80) status = b[p++];
      if (status === 0xff) {
        const type = b[p++], n = vlq(), at = p;
        p += n;
        status = 0;
        if (type === 0x2f || p > end) break;
        if (type === 0x03) { const s = text(b, at, n).replace(/\0/g, '').trim(); if (!track.name) track.name = s; if (ti === 0 && !title) title = s; }
        else if ((type === 0x05 || type === 0x01) && n) track.lyrics.push({ beat, text: text(b, at, n), lyric: type === 0x05 });
        else if (type === 0x51 && n === 3) { const us = (b[at] << 16) | (b[at + 1] << 8) | b[at + 2]; if (us) tempos.push({ beat, bpm: clamp(6e7 / us, 5, 999) }); }
        else if (type === 0x58 && n >= 2 && b[at] && b[at] <= 64 && b[at + 1] <= 6) times.push({ beat, num: b[at], den: 2 ** b[at + 1] });
        else if (type === 0x59 && n >= 2) { const sf = b[at] << 24 >> 24; if (Math.abs(sf) <= 7) keys.push({ beat, sf, minor: b[at + 1] === 1 }); }
        continue;
      }
      if (status === 0xf0 || status === 0xf7) { p += vlq(); status = 0; continue; }
      if (status < 0x80) { p++; continue; }                      // stray data byte
      if (status > 0xf0) { status = 0; continue; }
      const kind = status & 0xf0, ch = status & 15, d1 = b[p++], d2 = kind === 0xc0 || kind === 0xd0 ? 0 : b[p++];
      if (p > end) break;
      if (d1 > 127 || d2 > 127) continue;                        // damaged
      if (kind === 0xc0) { if (!(ch in track.programs)) track.programs[ch] = d1; }
      else if (kind === 0x90 && d2 > 0) {
        const key = ch * 128 + d1;
        if (open.has(key)) close(open.get(key), beat, track);
        open.set(key, { beat, midi: d1, vel: d2, ch });
      } else if (kind === 0x80 || kind === 0x90) {
        const key = ch * 128 + d1;
        if (open.has(key)) { close(open.get(key), beat, track); open.delete(key); }
      }
    }
    for (const n of open.values()) close(n, n.beat + 1, track);
    p = end;
    tracks.push(track);
  }
  return { title, tempos, times, keys, tracks };
}
function close(n, beat, track) { n.dur = Math.max(1 / 64, beat - n.beat); track.notes.push(n); }

const tidy = list => {
  const out = [];
  for (const e of list.sort((a, b) => a.beat - b.beat)) {
    const last = out[out.length - 1];
    if (last && near(last.beat, e.beat, 0.01)) out[out.length - 1] = e;
    else out.push(e);
  }
  return out;
};

/** Read a MIDI file into a song. `name` is the file name, used when the file carries no title. */
export function songFromMidi(buffer, name = 'MIDI file') {
  const m = readMidi(buffer);
  // One part per track and channel.
  const parts = [];
  m.tracks.forEach((t, ti) => {
    for (const ch of [...new Set(t.notes.map(n => n.ch))].sort((a, b) => a - b)) {
      const notes = t.notes.filter(n => n.ch === ch).map(({ beat, dur, midi, vel }) => ({ beat, dur, midi, vel }));
      const program = t.programs[ch] ?? m.tracks.find(o => ch in o.programs)?.programs[ch] ?? 0;
      parts.push({ name: t.name, role: ch === 9 ? 'drums' : 'other', program, notes, track: ti });
    }
  });
  if (!parts.some(p => p.role !== 'drums' && p.notes.length)) throw new Error('This MIDI file contains no notes.');
  const all = parts.flatMap(p => p.notes), last = all.reduce((a, n) => Math.max(a, n.beat + n.dur), 0);
  if (all.length > MAX_NOTES) throw new Error('This MIDI file has too many notes for this app.');
  if (last > MAX_BEATS) throw new Error('This MIDI file is damaged, or far too long.');
  const tempos = tidy(m.tempos), keys = tidy(m.keys);
  let times = tidy(m.times);
  if (times.reduce((a, t, i) => a + Math.max(0, (times[i + 1]?.beat ?? last) - t.beat) * t.den / t.num / 4, 0) > MAX_BARS) times = [];
  if (!tempos.length || tempos[0].beat > 0.01) tempos.unshift({ beat: 0, bpm: tempos[0]?.bpm ?? 120 });
  if (!times.length || times[0].beat > 0.01) times.unshift({ beat: 0, num: 4, den: 4 });
  // A short first bar written as its own time signature is a pickup.
  let pickup = 0;
  if (times.length > 1) {
    const a = times[0], b = times[1], full = b.num * 4 / b.den;
    if (near(b.beat, a.num * 4 / a.den, 0.02) && b.beat < full - 0.01) { pickup = b.beat; times.shift(); times[0] = { ...b, beat: 0 }; }
  }
  const generic = /^(untitled|track ?\d*|control track|piano.*|\d+|)$/i;
  const base = name.replace(/\.(midi?|kar|rmi)$/i, '').replace(/[_]+/g, ' ').trim();
  const unnamed = generic.test(m.title) || m.title.length > 60, song = {
    id: 'midi-' + hash(new Uint8Array(buffer)), title: unnamed ? base : m.title, unnamed, composer: '', source: 'midi',
    tempos, times, keys: keys.length ? keys : null, parts, chords: null,
  };
  const words = m.tracks.map(t => t.lyrics.filter(l => !/^[@%]/.test(l.text))).sort((a, b) => b.length - a.length)[0] || [];
  if (words.length > 8) song.lyrics = words.map(l => ({ beat: l.beat, text: l.text.replace(/[\r\n]+$/, ' ') }));
  if (!pickup && times.length === 1) pickup = findPickup(parts, times[0]);
  return assignHands(finish(song, pickup));
}
/**
 * Many files start with an upbeat but do not say so, which shifts every barline. Try each offset: at true barlines
 * the bass is struck, notes last long, and little rings across. Returns the upbeat in beats, 0 without clear evidence.
 */
export function findPickup(parts, time) {
  const len = time.num * 4 / time.den, unit = 0.5, n = Math.round(len / unit), notes = parts.filter(p => p.role !== 'drums').flatMap(p => p.notes);
  if (notes.length < 20 || Math.abs(n * unit - len) > 1e-6 || n < 3) return 0;
  const low = new Map(), long = new Map(), score = new Float64Array(n);
  for (const x of notes) {
    const k = x.beat / unit, at = Math.round(k);
    if (Math.abs(k - at) < 0.15) { low.set(at, Math.min(low.get(at) ?? 127, x.midi)); long.set(at, Math.max(long.get(at) ?? 0, Math.min(x.dur, len))); }
    for (let b = Math.floor(k + 0.2) + 1; b < (x.beat + x.dur) / unit - 0.2 && b < k + 2 * n; b++) score[b % n] -= 0.3;
  }
  for (const [k, m] of low) score[k % n] += Math.max(0, 64 - m) / 10 + 0.8 * long.get(k) ** 0.6;
  const max = Math.max(...score), spread = max - Math.min(...score), good = [...score.keys()].filter(o => score[o] > max - 0.13 * spread);
  const first = Math.min(...notes.map(x => x.beat)), best = good[0];
  return best && first < best * unit - 0.01 && score[best] - score[0] > 0.18 * spread ? best * unit : 0;
}
function hash(b) { let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return (h >>> 0).toString(36); }

/* --- hands --------------------------------------------------------------------- */

const isKeys = p => p.role !== 'drums' && (p.program ?? 0) < 8;
const mean = notes => notes.reduce((a, n) => a + n.midi, 0) / notes.length;

/** Decide what the right and the left hand play. */
export function assignHands(song) {
  const pitched = song.parts.filter(p => p.role !== 'drums' && p.notes.length);
  const keys = pitched.filter(isKeys);
  const byName = re => pitched.find(p => re.test(p.name));
  let rh = byName(/\b(right|rh|r\.h\.|rechts|droite|upper|treble)\b/i), lh = byName(/\b(left|lh|l\.h\.|links|gauche|lower|bass clef)\b/i);
  if ((!rh || !lh) && keys.length === 2 && Math.abs(mean(keys[0].notes) - mean(keys[1].notes)) > 5) {
    [rh, lh] = mean(keys[0].notes) > mean(keys[1].notes) ? keys : [keys[1], keys[0]];
  }
  if (rh && lh && rh !== lh) { rh.role = 'rh'; lh.role = 'lh'; return song; }
  if (pitched.length === 1 || (keys.length === 1 && pitched.length === 1)) {
    const [hi, lo] = splitHands(pitched[0].notes);
    const at = song.parts.indexOf(pitched[0]), base = pitched[0];
    const made = [];
    if (hi.length) made.push({ ...base, name: 'Right hand', role: 'rh', notes: hi });
    if (lo.length) made.push({ ...base, name: 'Left hand', role: hi.length ? 'lh' : 'rh', notes: lo });
    song.parts.splice(at, 1, ...made);
    return song;
  }
  melodyPart(song).role = 'rh';
  const bass = pitched.filter(p => p.role === 'other').sort((a, b) => mean(a.notes) - mean(b.notes))[0];
  if (bass && mean(bass.notes) < 57) bass.role = 'lh';
  return song;
}

/** The part most likely to carry the tune: high, busy, one note at a time, often named so. */
export function melodyPart(song) {
  let best = null, bestScore = -Infinity;
  for (const p of song.parts) {
    if (p.role === 'drums') continue;
    const onsets = new Set(p.notes.map(n => Math.round(n.beat * 24))).size;
    const mono = onsets / p.notes.length, avg = mean(p.notes);
    const sounding = Math.min(1, p.notes.reduce((a, n) => a + n.dur, 0) / Math.max(1, song.end));
    const score = (/melod|vocal|voice|lead|sing|sopran|gesang|stimme/i.test(p.name) ? 3 : 0) + (p.role === 'rh' ? 2 : 0) + 1.6 * mono + 1.2 * sounding
      - Math.abs(avg - 71) / 14 + Math.min(1, onsets / Math.max(8, song.end / 2)) - (p.program >= 32 && p.program < 40 ? 3 : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

/** Split one keyboard part into two hands: follow a moving split point, prefer big gaps and playable spans. */
export function splitHands(notes) {
  const hi = [], lo = [];
  let split = 60;
  const groups = new Map();
  for (const n of notes) { const k = Math.round(n.beat * 48); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
  let held = [];
  for (const k of [...groups.keys()].sort((a, b) => a - b)) {
    const g = groups.get(k), t = g[0].beat;
    held = held.filter(n => n.beat + n.dur > t + 0.05);
    const all = [...held, ...g].map(n => n.midi).sort((a, b) => a - b);
    let best = split, cost = Infinity;
    for (let s = 45; s <= 76; s++) {
      const low = all.filter(m => m < s), high = all.filter(m => m >= s);
      const span = a => (a.length ? Math.max(0, a[a.length - 1] - a[0] - 12) : 0);
      const gap = low.length && high.length ? high[0] - low[low.length - 1] : 6;
      const c = span(low) + span(high) + Math.abs(s - split) * 0.35 + Math.abs(s - 60) * 0.12 - Math.min(gap, 12) * 0.35 + Math.max(0, high.length - 5) * 4 + Math.max(0, low.length - 5) * 4;
      if (c < cost) { cost = c; best = s; }
    }
    split = split * 0.4 + best * 0.6;
    for (const n of g) (n.midi >= best ? hi : lo).push(n);
    held.push(...g);
  }
  return [hi, lo];
}

/* --- writing ------------------------------------------------------------------- */

const PPQ = 480;
const vlqBytes = n => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };

/** Write a song as a format 1 file. Returns a Uint8Array. */
export function songToMidi(song) {
  const meta = [];
  const push = (list, beat, order, bytes) => list.push({ tick: Math.round(beat * PPQ), order, bytes });
  const name = [...new TextEncoder().encode(song.title || 'Song')].slice(0, 100);
  push(meta, 0, 0, [0xff, 3, name.length, ...name]);
  song.tempos.forEach(t => { const us = Math.round(6e7 / t.bpm); push(meta, t.beat, 1, [0xff, 0x51, 3, us >> 16 & 255, us >> 8 & 255, us & 255]); });
  if (song.pickup) {
    const den = Number.isInteger(song.pickup) ? 4 : 8;
    push(meta, 0, 2, [0xff, 0x58, 4, song.pickup * den / 4, Math.log2(den), 24, 8]);
  }
  song.times.forEach(t => push(meta, t.beat || song.pickup || 0, 2, [0xff, 0x58, 4, t.num, Math.log2(t.den), 24, 8]));
  (song.keys || []).forEach(k => push(meta, k.beat, 3, [0xff, 0x59, 2, k.sf & 255, k.minor ? 1 : 0]));
  const tracks = [meta];
  let ch = 0;
  for (const p of song.parts) {
    const list = [], c = p.role === 'drums' ? 9 : (ch === 9 ? ++ch : ch);
    if (p.role !== 'drums') ch = (ch + 1) % 16;
    const nm = [...new TextEncoder().encode(p.name || '')].slice(0, 100);
    push(list, 0, 0, [0xff, 3, nm.length, ...nm]);
    push(list, 0, 1, [0xc0 | c, p.program || 0]);
    for (const n of p.notes) { push(list, n.beat, 5, [0x90 | c, n.midi, n.vel || 80]); push(list, n.beat + n.dur, 4, [0x80 | c, n.midi, 0]); }
    tracks.push(list);
  }
  const u32 = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255];
  const out = [0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255];
  for (const list of tracks) {
    list.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const body = [];
    let last = 0;
    for (const e of list) { body.push(...vlqBytes(e.tick - last), ...e.bytes); last = e.tick; }
    body.push(0, 0xff, 0x2f, 0);
    out.push(0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body);
  }
  return Uint8Array.from(out);
}
