/* Reads a tab as people write them down: chords above the words, chords in brackets (ChordPro), or six lines with numbers for the strings.
   Such a text does not say how long a chord lasts, so every chord gets one bar, or half of one if the next stands close to it. */

import { finish } from './song.js';
import { FL, SH, LETTER_PC, LETTERS, mod, scalePcs, tonicPc } from './theory.js';
import { isKind } from './guitar.js';

/* --- chord names ------------------------------------------------------------------------------ */

const PLAIN = [[/^(?:maj|Maj|MAJ|major|dur|M)$/, ''], [/^(?:minor|moll|min|mi|-)$/, 'm'], [/^(?:sus|4|sus4)$/, 'sus4'], [/^(?:2|sus2)$/, 'sus2'], [/^(?:\+|aug|#5)$/, 'aug'], [/^(?:°|dim)$/, 'dim'], [/^(?:°7|o7)$/, 'dim7'], [/^(?:ø|ø7|m7-5|m7b5|min7b5|-7b5)$/, 'm7b5']];
/** The kind of chord behind the letter, or the nearest one that has a shape. Null if it is no chord at all. */
function kindOf(text) {
  let q = text.replace(/[()\s*]/g, '');
  if (isKind(q)) return q;
  for (const [re, kind] of PLAIN) if (re.test(q)) return kind;
  q = q.replace(/^(?:minor|min|mi|-)(?!n)/, 'm').replace(/Maj|MAJ|major|M(?=7|9|1[13])|[Δ△^]7?/, m => (/7$/.test(m) ? 'maj7' : 'maj')).replace(/^maj$/, 'maj7').replace(/^ma(?=\d)/, 'maj').replace(/^m(?:maj|\+)7?$/, 'mmaj7').replace('6/9', '69').replace('6add9', '69').replace(/^dom/, '').replace(/^7?sus(?:4)?7$/, '7sus4').replace(/^7sus$/, '7sus4').replace(/^9sus$/, '9sus4').replace(/^(?:\+7|aug7|7\+|7aug)$/, '7#5').replace(/^add2$/, 'add9').replace(/^m(?:add)?2$/, 'madd9').replace(/^(?:2|add)4$|^add11$/, 'sus4').replace(/^7-9$/, '7b9').replace(/-5/, 'b5').replace(/\+5/, '#5');
  if (isKind(q)) return q;
  const m = /^(m(?!aj)|)(maj|)(\d+|)((?:sus[24]?|add\d+|[b#]\d+|alt|\/\d+)*)$/.exec(q);
  if (!m || !(m[1] || m[2] || m[3] || m[4])) return null;
  const [, minor, major, number, extra] = m;                             // more signs than anybody plays at home: leave out the last ones
  if (/^sus/.test(extra) && !minor) return number ? '7sus4' : extra.startsWith('sus2') ? 'sus2' : 'sus4';
  return [minor + major + number, minor + major + (Number(number) > 7 ? '7' : number), minor].find(isKind) ?? null;
}
const pcOf = (letter, sign) => mod(LETTER_PC[LETTERS.indexOf(letter.toLowerCase())] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0), 12);
/** "F#m7/E" as { root, quality, bass, label }, or null. With `german` H is B, and B is B flat. */
export function chordOf(text, german = false) {
  const t = text.trim().replaceAll(SH, '#').replaceAll(FL, 'b').replace(/[.,:;]+$/, ''), m = /^\(?([A-H])(#|b)?(.*?)(?:\/([A-H])(#|b)?)?\)?$/.exec(t);
  if (!m) return null;
  const at = (letter, sign) => (letter === 'H' ? 11 : german && letter === 'B' && !sign ? 10 : pcOf(letter, sign)), quality = kindOf(m[3]);
  if (quality === null) return null;
  const root = at(m[1], m[2]);
  return { root, quality, bass: m[4] ? at(m[4], m[5]) : root, label: t.replace(/^\((.*)\)$/, '$1').replace(/^([A-H])b|\/([A-H])b/g, x => x.slice(0, -1) + FL).replace(/^([A-H])#|\/([A-H])#/g, x => x.slice(0, -1) + SH) };
}

/* --- lines --------------------------------------------------------------------------------------- */

const STRING = /^\s*(?:[A-Ha-h][#b]?\s*)?[|:\][)]?[-–—]{2,}.*$|^\s*[A-Ha-h][#b]?\s*[|:].*[-–—\d].*$/, FILLER = /^(?:\||\|\||\|:|:\||\/|-+|–|%|N\.?C\.?|x\d+|\d+x|\(x?\d+x?\)|\.{2,}|\*+)$/i;
/** Lines that say nothing to the player: "no chord" and the usual tuning. */
const SILENT = /^\s*(?:N\.?\s?C\.?|(?:standard\s+)?tuning\b\W*(?:standard|(?:E\W*A\W*D\W*G\W*B\W*E))?\W*)$/i;
const isString = line => STRING.test(line) && /[-–—]{2}/.test(line) && !/[a-z]{4}/i.test(line.replace(/^\s*[A-Ha-h][#b]?/, ''));
/** The chords of a line with their places, or null if there is anything else in it. */
function chordLine(line, german) {
  const words = [...line.matchAll(/\S+/g)], out = [];
  for (const w of words) {
    // "|C" and "G|" and "C-G" stand for chords with a bar line or a dash.
    for (const p of w[0].matchAll(/[^|]+|\|/g)) {
      if (FILLER.test(p[0])) continue;
      const c = chordOf(p[0], german), joined = c ? [c] : p[0].split('-').map(x => chordOf(x, german));
      if (joined.includes(null)) return null;
      joined.forEach((c, i) => out.push({ ...c, at: w.index + p.index + (i && p[0].split('-').slice(0, i).join('-').length + 1) }));
    }
  }
  return out.length ? out : null;
}
const HEAD = /^\s*[[({]?\s*((?:pre-?|post-?)?(?:intro|verse|chorus|bridge|solo|outro|interlude|instrumental|refrain|strophe|coda|ending|break|hook|riff|zwischenspiel|vorspiel|nachspiel)[^\])}|]*)[\])}]?\s*:?\s*$/i;

/** A ChordPro line: chords in brackets inside the words. */
function inside(line, german) {
  const cells = [];
  let text = '';
  const push = chord => { if (text || cells.length) { if (cells.length) cells[cells.length - 1].text = text; else cells.push({ text, chord: null }); } if (chord) cells.push({ text: '', chord }); text = ''; };
  let last = 0, any = false;
  for (const m of line.matchAll(/\[([^\]]+)\]/g)) {
    const c = chordOf(m[1], german);
    text += line.slice(last, m.index); last = m.index + m[0].length;
    if (c) { push(c); any = true; } else if (!FILLER.test(m[1].trim())) text += m[1].startsWith('*') ? m[1].slice(1) + ' ' : m[0];
  }
  text += line.slice(last);
  if (cells.length) cells[cells.length - 1].text = text; else cells.push({ text, chord: null });
  return any ? cells : null;
}
/** Words with the chords of the line above, cut where a chord begins. */
function under(chords, words) {
  const cells = [], long = words;
  for (const c of chords) if (c.at > 1 && /\S/.test(long[c.at] || ' ') && /\S/.test(long[c.at - 1] || ' ') && /\s/.test(long[c.at - 2])) c.at--;        // one letter too late: it means the whole word
  if (chords[0].at > 0 && long.slice(0, chords[0].at).trim()) cells.push({ text: long.slice(0, chords[0].at).trimStart(), chord: null });
  chords.forEach(({ at, ...chord }, i) => cells.push({ text: long.slice(at, chords[i + 1]?.at), chord }));
  return cells;
}

/**
 * The text of a tab as { title, artist, capo, lines }. A line is { head } or { cells: [{ text, chord }] } or { strings: [six lines] }.
 * What is neither a chord nor sung, such as greetings and links, stays in as words.
 */
export function readTab(source) {
  const rows = source.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/<\/?(?:tab|ch|b|i|pre)>|\[\/?(?:tab|ch)\]/gi, '').split('\n').map(r => r.replace(/\t/g, '        ').trimEnd()).filter(r => !SILENT.test(r));
  const german = rows.some(r => /(?:^|[\s[|(/])H(?:m|7|\b)/.test(r) && (inside(r, true) || chordLine(r, true))), out = { title: '', artist: '', capo: 0, lines: [] };
  const note = (name, value) => {
    if (/^(?:title|t)$/i.test(name)) out.title ||= value; else if (/^(?:artist|subtitle|st|composer|music)$/i.test(name)) out.artist ||= value;
    else if (/^capo$/i.test(name)) out.capo = Math.min(11, parseInt(value, 10) || 0);
    else if (/^(?:c|comment|ci)$/i.test(name)) out.lines.push({ head: value });
    else if (/^(?:soc|start_of_chorus)$/i.test(name)) out.lines.push({ head: value || 'Chorus' }); else if (/^(?:sov|start_of_verse)$/i.test(name) && value) out.lines.push({ head: value }); else if (/^(?:sob|start_of_bridge)$/i.test(name)) out.lines.push({ head: value || 'Bridge' });
  };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], sign = /^\s*\{\s*([^:}]+?)\s*(?::\s*(.*?)\s*)?\}\s*$/.exec(row);
    if (sign) { note(sign[1], sign[2] || ''); continue; }
    if (/^\s*#/.test(row) && !chordLine(row, german)) continue;                                             // a remark in ChordPro
    if (!row.trim()) { if (out.lines.length && !out.lines[out.lines.length - 1].gap) out.lines.push({ gap: true }); continue; }
    const capo = /\bcapo\b[^\d\n]{0,20}(\d{1,2})|\b(\d{1,2})(?:st|nd|rd|th|\.)?\s*(?:fret\s*)?capo\b/i.exec(row);
    if (capo && row.trim().length < 48) { out.capo = Math.min(11, Number(capo[1] || capo[2])); continue; }
    if (isString(row)) {
      let n = i;
      while (n < rows.length && isString(rows[n])) n++;
      for (; n - i >= 6; i += 6) out.lines.push({ strings: rows.slice(i, i + 6) });
      for (; i < n; i++) out.lines.push({ cells: [{ text: rows[i], chord: null }] });
      i--; continue;
    }
    const head = HEAD.exec(row);
    if (head && !(/\[/.test(row) && inside(row, german))) { out.lines.push({ head: head[1].replace(/[\s:]+$/, '') }); continue; }
    const own = /\[/.test(row) && inside(row, german);
    if (own) { out.lines.push({ cells: own }); continue; }
    const chords = chordLine(row, german), next = rows[i + 1];
    if (chords && next?.trim() && !chordLine(next, german) && !isString(next) && !HEAD.test(next) && !/^\s*\{/.test(next)) { out.lines.push({ cells: under(chords, next) }); i++; }
    else if (chords) out.lines.push({ cells: chords.map(({ at, ...chord }) => ({ text: '', chord })) });
    else out.lines.push({ cells: [{ text: row.trim(), chord: null }] });
  }
  while (out.lines[out.lines.length - 1]?.gap) out.lines.pop();
  // "Song - Artist" or a lone first line is a title, if nothing better is known.
  const first = out.lines[0]?.cells;
  if (!out.title && first?.length === 1 && !first[0].chord && first[0].text.length < 70) {
    const m = /^(.{2,}?)\s+(?:-|–|—|by|von)\s+(.{2,})$/i.exec(first[0].text);
    if (m || out.lines[1]?.gap || out.lines[1]?.head) { [out.title, out.artist] = m ? [m[1], out.artist || m[2]] : [first[0].text, out.artist]; out.lines.shift(); while (out.lines[0]?.gap) out.lines.shift(); }
  }
  return out;
}

/* --- six lines with numbers --------------------------------------------------------------------------- */

/**
 * The numbers of the six lines as moments { col, frets }, low string first. High frets have two digits.
 * Bends, slides and the like are left out: what counts is where the finger goes.
 */
export function readStrings(rows) {
  const lines = rows.map(r => { const m = /^\s*([A-Ha-h][#b]?)?\s*(?=[|:\])[-–—])/.exec(r); return { name: m?.[1], text: r.slice(m?.[0].length || 0).replace(/[–—]/g, '-') }; });
  const names = lines.map(l => l.name?.[0].toLowerCase()), upside = names[0] === 'e' && names[5] === 'e' ? names[1] === 'a' : false, list = upside ? lines : lines.slice().reverse(), width = Math.max(...list.map(l => l.text.length)), out = [], bars = [];
  for (let col = 0; col < width; col++) {
    if (list.filter(l => l.text[col] === '|').length > 3) { bars.push(col); continue; }
    const frets = list.map(l => { const c = l.text[col]; return /\d/.test(c || '') && !/\d/.test(l.text[col - 1] || '') ? parseInt(l.text.slice(col, col + 2), 10) : null; });
    if (frets.some(f => f !== null)) out.push({ col, frets: frets.map(f => (f !== null && f > 24 ? Math.floor(f / 10) : f)) });
  }
  return { moments: out, bars, width };
}
/** Cuts the six lines into pieces that fit the screen, at bar lines if possible. */
export function cutStrings(rows, most) {
  const long = Math.max(...rows.map(r => r.length)), all = rows.map(r => r.padEnd(long, ' ')), label = Math.max(...all.map(r => (/^\s*[A-Ha-h][#b]?\s*/.exec(r) || [''])[0].length)), room = Math.max(8, most - label), out = [];
  for (let from = label; from < long;) {
    let to = Math.min(long, from + room);
    if (to < long) { for (let c = to; c > from + room * 0.35; c--) if (all.filter(r => r[c - 1] === '|').length > 3) { to = c; break; } while (to > from + 4 && all.some(r => /\d/.test(r[to - 1]) && /\d/.test(r[to] || ''))) to--; }
    const part = all.map(r => r.slice(0, label) + r.slice(from, to));
    if (part.some(r => /\d/.test(r.slice(label))) || !out.length) out.push(part);
    from = to;
  }
  return out;
}

/* --- a song ---------------------------------------------------------------------------------------------- */

const BAR = 4;
/** Single words, each with the beat of the chord at or before it as `at`. The words themselves have no beat: a tab does not tell it. */
function wordsOf(cells) {
  const out = [];
  cells.forEach((c, i) => {
    const words = c.text.trim().split(/\s+/), next = cells[i + 1]?.text, open = next !== undefined && !!next && /\S$/.test(c.text) && /^\S/.test(next);
    if (/^\s/.test(c.text) && c.text.trim() && out.length) out[out.length - 1].more = false;
    words.forEach((text, k) => out.push({ at: c.at, text, more: open && k === words.length - 1, ...(k || c.chord === undefined ? {} : { chord: c.chord }) }));
  });
  return out;
}
/** A tab as a song that can be opened like any other: every chord has a bar, or half of one if there is hardly a word to sing on it. */
export function songFromTab(text, name = '') {
  const tab = readTab(text), chords = [], lines = [];
  let beat = 0;
  for (const line of tab.lines) {
    if (!line.cells) { lines.push(line); continue; }
    const own = line.cells.filter(c => c.chord), half = own.length > 3 && own.length % 2 === 0 && own.some(c => c.text.trim().length < 8);
    lines.push({ cells: wordsOf(line.cells.map(c => {
      if (!c.chord) return { text: c.text, at: beat };
      const dur = half ? BAR / 2 : BAR, at = beat, chord = chords.push({ beat, dur, ...c.chord }) - 1;
      beat += dur;
      return { text: c.text, at, chord };
    })) });
  }
  const song = finish({ id: null, title: tab.title || name.replace(/\.[^.]+$/, '') || 'Tab', composer: tab.artist, source: 'tab', capo: tab.capo, lines, tempos: [{ beat: 0, bpm: 84 }], times: [{ beat: 0, num: BAR, den: 4 }], keys: [{ beat: 0, ...keyOf(chords) }], parts: [], chords });
  song.end = Math.max(beat, BAR);
  song.bars = Array.from({ length: Math.ceil(song.end / BAR - 1e-6) }, (_, i) => ({ beat: i * BAR, len: BAR, num: BAR, den: 4, index: i + 1 }));
  return song;
}
/** The key that has most of the chords. It only serves the names of the chords when the song is moved to another key. */
function keyOf(chords) {
  let best = { sf: 0, minor: false, score: -Infinity };
  for (const minor of [false, true]) for (let sf = -6; sf <= 5; sf++) {
    const tonic = tonicPc(sf, minor), scale = scalePcs(sf, minor), ends = [0, chords.length - 1];
    const score = chords.reduce((a, c, i) => a + (scale.includes(c.root) ? 1 : 0) + (c.root === tonic && minor === /^m(?!aj)/.test(c.quality) ? (ends.includes(i) ? 1.4 : 0.6) : 0), 0) - Math.abs(sf) * 0.01;
    if (score > best.score) best = { sf, minor, score };
  }
  return { sf: best.sf, minor: best.minor };
}
