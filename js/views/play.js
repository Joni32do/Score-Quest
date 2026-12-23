/* Play: the library, own files, exercises, and the page of a piece with its ladder. */

import { h, put, clear, icon, iconButton, button, toast, ask, segmented, modal } from '../ui/dom.js';
import { app, store, songById, pickMidi, openStage, closeStage, analysisOf, removeFile, renameFile, recognise, catalogue } from '../app.js';
import { Files } from '../core/store.js';
import { LIBRARY } from '../data/library.js';
import { ladderFor, weakSpot, LADDER } from '../core/coach.js';
import { LEVEL_WORDS } from '../core/analysis.js';
import { fiveFinger, scale, arpeggio, cadence, sightReading } from '../data/exercises.js';
import { keyName } from '../core/theory.js';
import { Practice } from './practice.js';

const GROUPS = [[1, 1, 'First steps'], [2, 3, 'Easy'], [4, 4, 'Comfortable'], [5, 10, 'Challenges']];

export const stepDots = (id, n = LADDER.length) => { const p = store.state.pieces[id]; return p?.stage ? h('span', { class: 'steps', 'aria-label': `${p.stage} of ${p.steps || n} steps` }, [...Array(p.steps || n).keys()].map(i => h('i', { class: i < p.stage ? 'on' : '' }))) : null; };

export function playView(root) {
  const row = (id, title, sub, mark) => h('button', { type: 'button', class: 'item', onclick: () => openPiece(id) }, h('span', { class: 'badge-ico' + (finished(id) ? ' done' : '') }, mark), h('span', { class: 't' }, h('b', null, title), h('small', null, sub)), stepDots(id) || icon('next', 20));
  const finished = id => { const p = store.state.pieces[id]; return p?.steps && p.stage >= p.steps; };
  const own = h('section', { hidden: true });
  put(root, 
    h('header', { class: 'head' }, h('div', null, h('h1', null, 'Play'), h('p', null, 'Sheet music that listens to you.'))),
    h('div', { class: 'tiles lead' },
      h('button', { type: 'button', class: 'tile', onclick: () => sight() }, icon('book'), h('b', null, 'Read something new'), h('small', null, `Fresh music at reading level ${store.state.sight.level}`)),
      h('button', { type: 'button', class: 'tile', onclick: () => chooseWarmup() }, icon('flame'), h('b', null, 'Warm up'), h('small', null, 'Five fingers, scales, arpeggios, cadences')),
      h('button', { type: 'button', class: 'tile', onclick: async () => { const s = await pickMidi(); if (s) openPiece(s.id); } }, icon('upload'), h('b', null, 'Open a MIDI file'), h('small', null, 'Any song becomes sheet music and a band'))),
    own,
    GROUPS.map(([a, b, title]) => h('section', null, h('div', { class: 'sec' }, h('h2', null, title)), h('div', { class: 'list' }, LIBRARY.filter(p => p.level >= a && p.level <= b).map(p => row(p.id, p.title, p.composer, p.level))))));
  Files.all().then(list => { if (!list.length || !root.isConnected) return; own.hidden = false; put(own, h('div', { class: 'sec' }, h('h2', null, 'Your files')), h('div', { class: 'list' }, list.map(f => row(f.id, f.title, `MIDI file, level ${f.level || '?'}`, f.level || '♪')))); });
}

/** The page of one piece. */
export async function openPiece(id, next = null) {
  const song = await songById(id).catch(() => null);
  if (!song) return toast('This piece could not be opened.');
  const a = analysisOf(song), body = h('div', { class: 'stage-body' });
  const page = h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }), h('span', { style: { width: '46px' } })), body);
  const p = store.state.pieces[id] || { stage: 0, best: {} }, steps = ladderFor(song), at = Math.min(p.stage, steps.length - 1), done = p.stage >= steps.length;
  const go = o => new Practice(song, { ...o, next });
  const weak = weakSpot(p), bestOf = s => p.best[s.mode + ':' + (song.parts.some(x => x.role === 'lh') ? s.hands : 'both')];
  const found = song.source === 'midi' ? recognise(song) : null;
  put(body, 
    h('header', { class: 'head' }, h('div', null, h('h1', null, song.title), h('p', null, [song.composer || (found ? (found.title === song.title ? found.composer : `${found.title} by ${found.composer}`) : 'Your file'), `level ${song.level}, ${LEVEL_WORDS[song.level].toLowerCase()}`].join(' · ')))),
    h('p', null, song.about || `${keyName(a.key.sf, a.key.minor)}, ${a.bpm} beats per minute, ${song.bars.length} bars.`),
    h('div', { style: { 'margin-block': '18px 22px', display: 'grid', gap: '10px' } },
      button(done ? 'Play it again with the band' : `${p.stage ? 'Continue' : 'Start'}: ${steps[at].title.toLowerCase()}`, () => go({ step: steps[at].id }), { cls: 'primary wide', ico: 'start' }),
      weak && button(`Fix bar${weak.to > weak.from ? `s ${weak.from}–${weak.to}` : ' ' + weak.from}`, () => go({ loop: barsAt(song, weak.from, weak.to), drill: true, mode: 'wait' }), { cls: 'wide', ico: 'target' })),
    h('div', { class: 'list ladder' }, steps.map((s, i) => h('button', { type: 'button', class: 'item' + (i === at && !done ? ' cur' : ''), onclick: () => go({ step: s.id }) }, h('span', { class: 'badge-ico' + (i < p.stage ? ' done' : '') }, i < p.stage ? icon('check', 22) : i + 1), h('span', { class: 't' }, h('b', null, s.title), h('small', { style: { 'white-space': 'normal' } }, s.text)), bestOf(s) ? h('span', { class: 'pill' }, bestOf(s) + '%') : null))),
    h('section', null, h('div', { class: 'tiles' },
      h('button', { type: 'button', class: 'tile', onclick: () => { closeStage(true); app.go('listen', { song: id }); } }, icon('listen'), h('b', null, 'Understand it'), h('small', null, `${a.chords.length ? 'Key, chords and form' : 'Key and form'}`)),
      h('button', { type: 'button', class: 'tile', onclick: () => { closeStage(true); app.go('sing', { song: id }); } }, icon('sing'), h('b', null, 'Sing it'), h('small', null, 'In your range, with live pitch')))));
  if (song.source === 'midi') put(body, h('section', null, h('div', { class: 'row' }, button('Rename', () => rename(song, () => { closeStage(true); openPiece(id, next); }), { cls: 'quiet' }), button('Delete this file', async () => { if (await ask('Delete this file?', `“${song.title}” and its practice results are removed from this device.`, 'Delete')) { await removeFile(id); closeStage(); toast('Deleted.'); } }, { cls: 'quiet danger', ico: 'trash' }))));
  openStage(page);
}
function rename(song, then) {
  const field = h('input', { class: 'field', value: song.title, 'aria-label': 'Title', maxlength: '80', onkeydown: e => { if (e.key === 'Enter') save(); } }), save = async () => { const t = field.value.trim(); if (t) await renameFile(song.id, t); m.close(); then(); };
  const m = modal(h('div', { class: 'ask', 'data-tone': 'play' }, h('h2', null, 'Rename'), field, button('Save', save, { cls: 'primary wide' })));
  field.focus(); field.select();
}
/** Printed bar numbers to positions in the song. */
export const barsAt = (song, from, to) => [from, to].map(n => Math.max(0, song.bars.findIndex(b => b.index === n)));

/* --- exercises ---------------------------------------------------------------------------- */

export function warmup({ exercise, sf = 0, minor = false, variant = 0 }) {
  return exercise === 'scale' ? scale(sf, minor) : exercise === 'arpeggio' ? arpeggio(sf, minor) : exercise === 'cadence' ? cadence(sf, minor) : fiveFinger(sf, minor, variant);
}
export function sight(next = null) {
  const song = sightReading(store.state.sight.level, (Date.now() ^ Math.random() * 1e9) >>> 0), p = new Practice(song, { mode: 'wait', next });
  p.onAnother = () => sight(next);
}
function chooseWarmup() {
  let kind = 'five', key = 0;
  const KEYS = [[0, false], [1, false], [-1, false], [2, false], [-2, false], [3, false], [-3, false], [0, true], [1, true], [-1, true]];
  const keys = h('div', { class: 'chips', role: 'group', 'aria-label': 'Key' });
  const draw = () => put(clear(keys), ...KEYS.map(([sf, minor], i) => h('button', { type: 'button', class: 'chip' + (i === key ? ' on' : ''), 'aria-pressed': String(i === key), onclick: () => { key = i; draw(); } }, keyName(sf, minor).replace(' major', '').replace(' minor', 'm'))));
  draw();
  const m = modal(h('div', { class: 'ask', 'data-tone': 'play' }, h('h2', null, 'Warm up'), segmented([['five', 'Fingers'], ['scale', 'Scale'], ['arpeggio', 'Arpeggio'], ['cadence', 'Chords']], kind, v => { kind = v; }, 'Exercise'), keys,
    button('Start', () => { m.close(); const [sf, minor] = KEYS[key]; new Practice(warmup({ exercise: kind, sf, minor, variant: store.state.warmups }), { mode: 'wait' }); }, { cls: 'primary wide', ico: 'start' })));
}
export { catalogue };
