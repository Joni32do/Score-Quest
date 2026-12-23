import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { videoId } from '../js/core/links.js';
import { ChordEar } from '../js/core/chordear.js';
import { RangeProbe, phrasesOf, voiceType } from '../js/core/voice.js';
import { analyse, keyOfChroma } from '../js/core/analysis.js';
import { attachLyrics } from '../js/core/song.js';
import { notateStaff } from '../js/core/notation.js';
import { countIn } from '../js/audio/band.js';
import { getPiece, LIBRARY } from '../js/data/library.js';
import { sightReading } from '../js/data/exercises.js';
import { LADDER, ladderFor, recordPlay } from '../js/core/coach.js';
import { Store } from '../js/core/store.js';
import { chordName, midiToFreq } from '../js/core/theory.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');
const walk = d => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])).map(p => p.replaceAll('\\', '/'));
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

/* --- the parts that make it an app ------------------------------------------------------ */

test('the offline copy lists every file, and only files that exist', () => {
  const src = read('sw.js'), listed = new Function(src.slice(src.indexOf('const CODE'), src.indexOf("self.addEventListener('install'")) + 'return [...CODE, ...MEDIA];')();
  for (const f of listed) assert.ok(f === './' || existsSync(join(ROOT, f)), `${f} does not exist`);
  const needed = ['index.html', 'manifest.webmanifest', 'quest/index.html', ...walk('js'), ...walk('css'), ...walk('assets').filter(f => !f.endsWith('.txt'))];
  assert.deepEqual(needed.filter(f => !listed.includes(f)), []);
  assert.equal(new Set(listed).size, listed.length);
});

test('an update never mixes old and new files', () => {
  assert.ok(!read('index.html').includes('modulepreload'), 'Safari keeps preloaded modules across a reload');
  assert.ok(read('sw.js').includes("'cache-control': 'no-cache'"));
});

test('it can be installed from a sub-folder such as github.io/Score-Quest/', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  for (const p of [m.start_url, m.scope, m.id, ...m.icons.map(i => i.src)]) assert.ok(!p.startsWith('/') && !p.includes('://'), p);
  for (const i of m.icons) {
    const png = readFileSync(join(ROOT, i.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
  for (const page of ['index.html', 'quest/index.html']) {
    const html = read(page), links = [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map(x => x[1]).filter(u => !/^(https?:|data:)/.test(u));
    assert.ok(links.length > 3 && html.includes('viewport-fit=cover') && html.includes('apple-mobile-web-app-capable'));
    for (const u of links) assert.ok(!u.startsWith('/') && existsSync(join(ROOT, dirname(page), u)), `${page}: ${u}`);
  }
  assert.ok(existsSync(join(ROOT, '.nojekyll')));
});

test('modules only import what is there', () => {
  for (const f of walk('js')) {
    for (const [, names, from] of read(f).matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
      const target = relative(ROOT, join(ROOT, dirname(f), from)), text = read(target);
      for (const n of names.split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        assert.ok(new RegExp(`export (?:async )?(?:const|let|function\\*?|class) (?:[^;\\n]*[,\\s])?${n}\\b|export \\{[^}]*\\b${n}\\b`).test(text), `${f} imports ${n} from ${target}`);
      }
    }
  }
});

test('the reading game compiles', () => {
  const scripts = [...read('quest/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2);
  for (const [, code] of scripts) assert.doesNotThrow(() => new Script(code));
});

/* --- light and dark ------------------------------------------------------------------------ */

const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const colours = (css, sel) => Object.fromEntries([...css.slice(css.indexOf(sel + ' {'), css.indexOf('}', css.indexOf(sel + ' {'))).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6}|rgba?\([^)]*\))/gi)].map(x => [x[1], x[2]]));

test('text is readable in both modes', () => {
  for (const [page, inks, papers, buttons] of [
    ['css/app.css', ['text', 'soft', 'muted', 'blue', 'amber', 'green', 'violet', 'red'], ['bg', 'panel', 'panel2'], [['on-blue', 'blue'], ['on-amber', 'amber'], ['on-green', 'green'], ['on-violet', 'violet'], ['on-toast', 'toast'], ['on-finger', 'finger'], ['text', 'yes'], ['text', 'no']]],
    ['quest/index.html', ['text', 'soft', 'muted', 'accent', 'good', 'warn', 'bad'], ['bg', 'panel', 'panel2'], [['on-accent', 'accent']]],
  ]) {
    const dark = colours(read(page), ':root'), light = colours(read(page), ':root[data-theme=light]');
    assert.ok(Object.keys(dark).length > 10); assert.deepEqual(Object.keys(dark).filter(k => !light[k]), [], `${page}: no light colour`);
    for (const [mode, c] of Object.entries({ dark, light })) {
      for (const [ink, paper] of [...inks.flatMap(i => papers.map(p => [i, p])), ...buttons]) assert.ok(contrast(c[ink], c[paper]) >= 4.5, `${page}, ${mode}: ${ink} on ${paper} has only ${contrast(c[ink], c[paper]).toFixed(2)}`);
    }
  }
});

test('the mode is known before the first picture', () => {
  for (const [page, style] of [['index.html', 'rel="stylesheet"'], ['quest/index.html', '<style>']]) {
    const html = read(page), at = html.indexOf('dataset.theme =');
    assert.ok(at > 0 && at < html.indexOf(style) && html.includes("'scoreQuest.theme'"), page);
  }
  assert.ok(read('js/ui/theme.js').includes("'scoreQuest.theme'"));
});

test('YouTube links in all their forms', () => {
  const id = 'jNQXAC9IVRw';
  for (const s of [id, `https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?si=xyz`, `https://music.youtube.com/watch?v=${id}&list=RDAMVM`, `youtube.com/shorts/${id}`,
    `https://m.youtube.com/watch?app=desktop&v=${id}`, `https://www.youtube.com/embed/${id}`, `Listen to this! https://youtu.be/${id}`]) assert.equal(videoId(s), id, s);
  for (const s of ['', null, 'hello', 'https://vimeo.com/12345678901', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/playlist?list=PL123', `https://youtube.com.evil.example/watch?v=${id}`]) assert.equal(videoId(s), null, String(s));
});

/* --- listening ---------------------------------------------------------------------------- */

const tones = (midis, sr, len) => Float32Array.from({ length: len }, (_, i) => midis.reduce((s, m) => { for (let h = 1; h < 8; h++) s += Math.sin(2 * Math.PI * midiToFreq(m) * h * i / sr + m * h) * 0.05 * 0.62 ** (h - 1); return s; }, 0));

test('chords are heard in sound', () => {
  const sr = 48000;
  for (const [midis, name] of [[[48, 60, 64, 67], 'C'], [[45, 60, 64, 69], 'Am'], [[43, 59, 62, 65], 'G7'], [[50, 57, 62, 66], 'D'], [[41, 56, 60, 65], 'Fm']]) {
    const ear = new ChordEar(sr), x = tones(midis, sr, sr * 2);
    let got = null;
    for (let i = 8192; i < x.length; i += 2400) got = ear.push(x.subarray(i - 8192, i), i / sr) || got;
    assert.ok(got, name); assert.equal(chordName({ ...got, bass: got.root }), name);
  }
  const ear = new ChordEar(sr);
  for (let i = 0; i < 40; i++) assert.equal(ear.push(new Float32Array(8192), i / 20), null);
});

test('the key follows from what was heard', () => {
  const weights = pcs => Array.from({ length: 12 }, (_, i) => pcs[i] || 0);
  assert.deepEqual([keyOfChroma(weights([5, 0, 3, 0, 4, 3, 0, 5, 0, 2, 0, 2]))].map(k => [k.sf, k.minor])[0], [0, false]);
  assert.deepEqual([keyOfChroma(weights([3, 0, 2, 0, 4, 2, 0, 0, 2, 6, 0, 2]))].map(k => [k.sf, k.minor])[0], [0, true]);
});

test('sevenths are at home in a blues', () => {
  const a = analyse(getPiece('blues'));
  assert.ok(a.blues);
  assert.deepEqual([...new Set(a.chords.map(c => c.role))].sort(), ['away', 'home', 'tension']);
  assert.ok(!analyse(getPiece('ode')).blues);
});

/* --- singing ------------------------------------------------------------------------------- */

test('songs fall into phrases', () => {
  const ph = phrasesOf(getPiece('ode').parts[0].notes);
  assert.equal(ph.at(-1) + 1, 4);
  for (const d of LIBRARY.filter(x => x.sing)) {
    const mel = getPiece(d.id).parts[0].notes, p = phrasesOf(mel), sizes = Object.values(p.reduce((o, i) => ({ ...o, [i]: (o[i] || 0) + 1 }), {}));
    assert.equal(p.length, mel.length); assert.ok(p.every((v, i) => !i || v === p[i - 1] || v === p[i - 1] + 1));
    assert.ok(Math.max(...sizes) <= 19 && Math.min(...sizes) >= 3, `${d.id}: ${sizes}`);
  }
});

test('the range is what was held, not what was brushed', () => {
  const probe = new RangeProbe(-1), hold = (midi, from, sec) => { for (let t = from; t < from + sec; t += 1 / 60) probe.push({ t, midi: midi === null ? null : midi + Math.sin(t * 30) * 0.3 }); };
  hold(50, 0, 0.8); hold(null, 0.8, 0.2); hold(41, 1, 0.2); hold(null, 1.2, 0.2);
  assert.equal(probe.best, 50);
  hold(45, 1.4, 0.8); hold(null, 2.2, 0.2); hold(52, 2.4, 0.8);
  assert.equal(probe.best, 45);
  assert.equal(voiceType(44, 67), 'Baritone'); assert.equal(voiceType(60, 84), 'Soprano');
});

test('words from karaoke files land on their notes', () => {
  const notes = [0, 1, 2, 3].map(beat => ({ beat, dur: 1, midi: 60 }));
  attachLyrics(notes, [{ beat: 0, text: '/Hel' }, { beat: 1.05, text: 'lo ' }, { beat: 2, text: 'world' }, { beat: 3.6, text: ' lost' }]);
  assert.deepEqual(notes.map(n => n.syl?.trim()), ['Hel-', 'lo', 'world', undefined]);
});

/* --- time and notation ----------------------------------------------------------------------- */

test('the count-in fits the metre', () => {
  const song = (num, den, pickup = 0) => ({ bars: [...(pickup ? [{ beat: 0, len: pickup, num, den, index: 0 }] : []), { beat: pickup, len: num * 4 / den, num, den, index: 1 }] });
  assert.deepEqual(countIn(song(4, 4), 0), { unit: 1, per: 4, beats: 4 });
  assert.deepEqual(countIn(song(3, 4), 0), { unit: 1, per: 3, beats: 3 });
  assert.deepEqual(countIn(song(6, 8), 0), { unit: 1.5, per: 2, beats: 4 });
  assert.deepEqual(countIn(song(4, 4, 1), 0), { unit: 1, per: 4, beats: 7 });      // one bar, then the silent part of the upbeat bar
});

test('printed values fill every bar', () => {
  const songs = Array.from({ length: 24 }, (_, i) => sightReading(1 + (i % 4), 1000 + i));                 // the pieces: see library.test.js
  for (const s of songs) for (const role of ['rh', 'lh']) {
    const notes = s.parts.filter(p => p.role === role).flatMap(p => p.notes);
    if (!notes.length) continue;
    notateStaff(s, notes).forEach((b, i) => {
      let at = s.bars[i].beat;
      for (const e of b.elems) { assert.ok(Math.abs(e.beat - at) < 0.02, `${s.id} ${role} bar ${i}: gap at ${e.beat}`); at = e.beat + e.dur; }
      assert.ok(Math.abs(at - s.bars[i].beat - s.bars[i].len) < 0.02, `${s.id} ${role} bar ${i}: ends at ${at}`);
    });
  }
});

/* --- progress ---------------------------------------------------------------------------------- */

test('listening counts once, playing counts every time', () => {
  const { state } = new Store(memory()), steps = ladderFor(getPiece('ode')), run = extra => recordPlay(state, { id: 'ode', title: 'Ode', kind: 'piece', steps, stage: 'listen', hands: 'both', mode: 'listen', speed: 1, score: 100, notes: 0, clean: false, seconds: 30, bars: [], whole: true, ...extra });
  assert.equal(run().xp, 10); assert.equal(run().xp, 2); assert.equal(run().ahead, false);
  const first = run({ stage: 'rh', hands: 'rh', mode: 'wait', notes: 62, clean: true });
  assert.ok(first.passed && first.ahead && first.xp > 50 && first.badges.some(b => b[0] === 'clean'));
  assert.equal(state.pieces.ode.stage, 2);
  assert.equal(LADDER[0].id, 'listen');
});
