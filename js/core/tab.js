/* Reads a tab as people write them down: chords above the words, chords in brackets (ChordPro), or six lines with numbers for the strings.
   Such a text does not say how long a chord lasts, so every chord gets one bar, or half of one if the next stands close to it.
   The six lines become notes; how long those last is guessed from the room between them. */

import { finish } from './song.js';
import { FL, SH, LETTER_PC, LETTERS, clamp, mod, scalePcs, tonicPc } from './theory.js';
import { TUNING, isKind } from './guitar.js';
import { onStrings } from './pluck.js';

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

const NAME = /^\s*[A-Ha-h][#b]?\s*(?=[|:\])[-–—])/, SIGNS = /^\s*[-–—|:()[\]<*\dx][-–—|:()[\]<>{}*\s\dxhpbrstvmo~/\\=.^+']*$/i, FILLER = /^(?:\||\|\||\|:|:\||\/|-+|–|%|N\.?C\.?|x\d+|\d+x|\(x?\d+x?\)|\.{2,}|\*+)$/i;
/** Lines that say nothing to the player: "no chord" and the usual tuning. */
const SILENT = /^\s*(?:N\.?\s?C\.?|(?:standard\s+)?tuning\b\W*(?:standard|(?:E\W*A\W*D\W*G\W*B\W*E))?\W*)$/i;
/** One of the six lines: a name, perhaps, and then dashes and numbers. Behind the last bar there may be a remark. */
const isString = line => { const own = line.replace(NAME, ''), cut = own.replace(/\|[^|]*$/, x => (/[-–—]{2}/.test(x) ? x : '|')); return SIGNS.test(cut) && (cut.match(/[-–—]/g) || []).length > 2 && !/[a-z]{4}/i.test(cut); };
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
const METRE = /(?:^|[^\d/])((?:[2-6]|9|12)\/[48]|[23]\/2)(?![\d/])/, TEMPO = /(?:tempo|bpm|♩)\D{0,8}(\d{2,3})|\b(\d{2,3})\s*bpm/i;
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
      if (n - i >= 6 || !(chordLine(row, german)?.length > 1)) {                                          // "E -- A -- B7" are chords
        for (; n - i >= 6; i += 6) out.lines.push({ strings: rows.slice(i, i + 6) });
        for (; i < n; i++) out.lines.push({ cells: [{ text: rows[i], chord: null }] });
        i--; continue;
      }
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
    const next = out.lines[1], about = next?.cells?.length === 1 && !next.cells[0].chord && (METRE.test(next.cells[0].text) || TEMPO.test(next.cells[0].text) || /tuning/i.test(next.cells[0].text));
    if (m || next?.gap || next?.head || next?.strings || about) { [out.title, out.artist] = m ? [m[1], out.artist || m[2]] : [first[0].text, out.artist]; out.lines.shift(); while (out.lines[0]?.gap) out.lines.shift(); }
  }
  return out;
}

/* --- six lines with numbers --------------------------------------------------------------------------- */

/**
 * The numbers of the six lines as moments { col, frets }, low string first. High frets have two digits.
 * Slides, hammer-ons and the like are left out: what counts is where the finger goes. `names`: the strings, if all are named.
 */
export function readStrings(rows) {
  const lines = rows.map(r => { const m = /^\s*([A-Ha-h][#b]?)?\s*(?=[|:\])[-–—])/.exec(r); return { name: m?.[1], text: r.slice(m?.[0].length || 0).replace(/[–—]/g, '-') }; });
  const names = lines.map(l => l.name?.[0].toLowerCase()), upside = names[0] === 'e' && names[5] === 'e' ? names[1] === 'a' : false, list = upside ? lines : lines.slice().reverse(), width = Math.max(...list.map(l => l.text.length)), out = [], bars = [];
  for (let col = 0; col < width; col++) {
    if (list.filter(l => l.text[col] === '|').length > 3) { bars.push(col); continue; }
    // The number behind a "b" says how far to bend the string, and that behind an "r" where it comes back to: neither is struck.
    const frets = list.map(l => { const c = l.text[col]; return /\d/.test(c || '') && !/\d/.test(l.text[col - 1] || '') && !/\d[br]\(?$/i.test(l.text.slice(0, col)) ? parseInt(l.text.slice(col, col + 2), 10) : null; });
    if (frets.every(f => f === null)) continue;
    const now = frets.map(f => (f !== null && f > 24 ? Math.floor(f / 10) : f)), was = out[out.length - 1];
    // "10" above " 9" belong together, whichever digit they share.
    if (was?.col === col - 1 && was.frets.some(f => f > 9) && now.every((f, i) => f === null || was.frets[i] === null)) was.frets = was.frets.map((f, i) => f ?? now[i]); else out.push({ col, frets: now });
  }
  return { moments: out, bars, width, dashes: col => list.filter(l => l.text[col] === '-' || /\d/.test(l.text[col] || '')).length, names: list.every(l => l.name) ? list.map(l => l.name) : null };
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

/* --- the numbers as notes ------------------------------------------------------------------------------- */

/** Steps per beat, and how much a rhythm has to gain from them: eighth notes are the rule. */
const STEPS = [[2, 0], [1, 0.02], [4, 0.06], [3, 0.35]], BAD = 0.8;

/** The pitches of the open strings: from their names, or from a line like "Tuning: DADGBE". */
function tuningOf(names, text) {
  const read = list => list?.length === 6 && list.map((n, i) => { const pc = /^h/i.test(n) ? 11 : pcOf(n[0], n[1]), up = mod(pc - TUNING[i], 12); return TUNING[i] + (up > 5 ? up - 12 : up); });
  const own = read(names), line = /tun(?:ing|ed)\b[^\n]{0,20}?[:\s]\s*((?:[A-H][#b]?[\s,-]*){5}[A-Ha-h][#b]?)(?![\w#])/i.exec(text), said = line && read(line[1].match(/[A-Ha-h][#b]?/g));
  if (own && String(own) !== String(TUNING)) return own;
  return said || (/\bdrop(?:ped)?[\s-]*D\b/i.test(text) ? [38, ...TUNING.slice(1)] : TUNING);
}
/** Every grid that the numbers of a bar can stand on, as { key, cost, at }: `slots` per beat, `w` signs for each, and `pad` signs before the first. */
function grids({ cols, width, wide }, beats) {
  const out = [];
  for (const tight of wide.at(-1) ? [0, 1] : [0]) {                        // with "10" and "12" the signs behind them may have moved on, or not
    const xs = cols.map((c, i) => c - tight * wide[i]), long = width - tight * wide.at(-1);
    for (const [slots, dear] of STEPS) for (let w = 1; w <= 8; w++) for (let pad = 0; pad <= Math.min(3, xs[0]); pad++) {
      const n = beats * slots, over = long - pad - n * w;
      if (over < -1 || over >= Math.max(2, w)) continue;
      const at = xs.map(x => Math.round((x - pad) / w));
      if (at.at(-1) >= n || at.some((t, i) => i && t === at[i - 1])) continue;
      out.push({ key: `${slots} ${w} ${pad}`, at: at.map(t => t / slots), cost: dear + 0.01 * tight + (at[0] ? 0.05 : 0) + 0.03 * Math.abs(pad - 1) + 0.03 * Math.abs(over) + 2 * xs.reduce((a, x, i) => a + ((x - pad) / w - at[i]) ** 2, 0) / xs.length });
    }
  }
  return out;
}
/** Numbers without useful bar lines: the usual distance is half a beat. */
function freely({ cols }, beats) {
  const gaps = cols.slice(1).map((c, i) => c - cols[i]), count = new Map();
  for (const g of gaps) count.set(g, (count.get(g) || 0) + 1);
  const [unit] = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || [2], at = [0];
  for (const g of gaps) at.push(at[at.length - 1] + clamp(Math.round(g / unit), 1, 4) / 2);
  return { at, len: Math.ceil((at[at.length - 1] + 0.5) / beats) * beats };
}
/** The six lines of a tab as a piece for one guitar, or null if there are none. `loose`: its rhythm is anybody's guess, so nobody should be judged by it. */
export function leadOf(tab, source = '') {
  const blocks = tab.lines.filter(l => l.strings).map(l => readStrings(l.strings)), text = source.split('\n').filter(r => !isString(r)).join('\n'), bars = [];
  for (const { moments, bars: lines, width, dashes } of blocks) [-1, ...lines].forEach((from, i, all) => {
    const to = all[i + 1] ?? width, own = moments.filter(m => m.col > from && m.col < to);
    if (to - from < 4 || dashes(from + 1) + dashes(from + 2) < 7) return;                    // the edge, or a remark like "x2" behind the last bar
    let extra = 0;
    bars.push({ cols: own.map(m => m.col - from - 1), wide: [...own.map(m => { const was = extra; if (m.frets.some(f => f > 9)) extra++; return was; }), extra], width: to - from - 1, frets: own.map(m => m.frets) });
  });
  while (bars.length && !bars[0].cols.length) bars.shift();
  while (bars.length && !bars[bars.length - 1].cols.length) bars.pop();
  if (!bars.length) return null;
  const said = METRE.exec(text)?.[1].split('/').map(Number), full = bars.filter(b => b.cols.length);
  // The metre whose grids fit best, bar by bar and with one grid for all of them: people keep to one way of writing.
  const [beats, fits, keys] = (said ? [said[0] * 4 / said[1]] : [4, 3]).map(b => {
    const fits = full.map(x => grids(x, b)), keys = new Map();
    fits.forEach(l => { const best = new Map(); for (const g of l) best.set(g.key, Math.min(best.get(g.key) ?? BAD, g.cost)); for (const [k, c] of best) keys.set(k, (keys.get(k) || 0) + BAD - c); });
    return [b, fits, keys, fits.reduce((s, l) => s + Math.min(BAD, ...l.map(g => g.cost)), 0) - Math.max(0, ...keys.values()) + (b === 3 ? 0.05 * full.length : 0)];
  }).sort((a, b) => a[3] - b[3])[0];
  const usual = [...keys].sort((a, b) => b[1] - a[1])[0]?.[0], middle = full.map(b => b.width).sort((a, b) => a - b)[full.length >> 1], notes = [];
  let beat = 0, pickup = 0, wild = 0;
  bars.forEach((bar, i) => {
    let at = [], len = beats;
    if (bar.cols.length) {
      const [slots, w, pad] = (usual || '2 2 1').split(' ').map(Number), steps = Math.round((bar.width - pad) / w), own = bar.cols.map(c => (c - pad) / w);
      const best = fits[full.indexOf(bar)].slice().sort((a, b) => a.cost + (a.key === usual ? 0 : 0.1) - b.cost - (b.key === usual ? 0 : 0.1))[0];
      if (!i && bars.length > 1 && bar.width < 0.9 * middle && steps < beats * slots && own.every((t, k) => t >= 0 && Math.abs(t - Math.round(t)) < 0.01 && (!k || t > own[k - 1]))) { at = own.map(t => Math.round(t) / slots); len = pickup = steps / slots; }
      else if (best) at = best.at;
      else if (bar.cols.length > beats * 4 || bar.width > 90) { ({ at, len } = freely(bar, beats)); wild++; }
      else { const [c0] = bar.cols; wild++; for (const c of bar.cols) { const t = Math.round((c - c0) / (bar.width - c0) * beats * 4) / 4; at.push(at.length ? Math.max(t, at[at.length - 1] + 0.125) : t); } if (at[at.length - 1] >= beats) at = at.map((_, k) => k * beats / at.length); }
    }
    bar.frets.forEach((frets, k) => frets.forEach((f, string) => { if (f !== null) notes.push({ beat: beat + at[k], string, fret: f, end: beat + len }); }));
    beat += len;
  });
  const tuning = tuningOf(blocks[0].names, text), capo = tab.capo, bpm = TEMPO.exec(text), [num, den] = said || [beats, 4];
  for (const n of notes) { n.midi = tuning[n.string] + n.fret + capo; n.fixed = true; n.vel = 84; }
  // A note rings until its string is needed, or until its neighbour in the scale comes.
  for (const n of notes) n.dur = Math.min(n.end, ...notes.filter(x => x.beat > n.beat + 0.01 && x.beat < n.end && (x.string === n.string || Math.abs(x.midi - n.midi) < 3)).map(x => x.beat)) - n.beat;
  const song = finish({ id: null, title: tab.title, composer: tab.artist, source: 'lead', style: 'none', capo, tuning, loose: wild > full.length * 0.3, tempos: [{ beat: 0, bpm: clamp(Number(bpm?.[1] || bpm?.[2]) || 90, 40, 220) }], times: [{ beat: 0, num, den }], keys: [{ beat: 0, sf: 0, minor: false }], parts: [{ name: 'Guitar', role: 'rh', program: 24, notes }], chords: null }, pickup);
  return onStrings(song);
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
  song.lead = leadOf(tab, text);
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
